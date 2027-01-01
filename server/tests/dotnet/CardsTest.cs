using Microsoft.AspNetCore.Builder;
using MyScoutee.Tests;
using System.Text.Json;
using System.Threading.Tasks;
using MongoDB.Bson;
using Microsoft.AspNetCore.Http;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace MyScoutee.Template.Tests;

[TestClass]
public sealed class CardsTest
{
    [TestMethod]
    public void CardQueryBounds()
    {
        foreach (var (page, size) in new[] { (-1, 12), (1001, 12), (0, 0), (0, 51) })
        {
            var error = Assert.ThrowsExactly<BadHttpRequestException>(() => Cards.PageOffset(page, size));
            Assert.AreEqual(400, error.StatusCode);
        }
        Assert.AreEqual(0, Cards.PageOffset(0, 1));
        Assert.AreEqual(50000, Cards.PageOffset(1000, 50));
    }

    static WebApplication Application()
    {
        var app = WebApplication.CreateSlimBuilder().Build();
        app.MapCards();
        return app;
    }

    const string Path = "/showcase/cards";

    static readonly BsonDocument Member = new("userId", "member");
    static readonly BsonDocument Row = new() { { "_id", "a" }, { "title", " Third " }, { "private", true }, { "description", BsonNull.Value } };

    [TestMethod]
    public async Task InvalidRequestsNeverReadCards()
    {
        await using var app = Application();
        foreach (var (user, raw, expected) in new[] {
            (new BsonDocument("userId", " "), "?page=bad", 401),
            (Member, "?page=-1", 400), (Member, "?page=1.5", 400),
            (Member, "?pageSize=4294967297", 400), (Member, "?pageSize=0", 400)
        })
        {
            var mock = new MongoRead.Script("sampleCards");
            var error = await Assert.ThrowsExactlyAsync<BadHttpRequestException>(() => mock.Get(app, Path, raw, user));
            Assert.AreEqual(expected, error.StatusCode);
            Assert.AreEqual(0, mock.Finds);
            Assert.AreEqual(0, mock.Counts);
        }
    }

    [TestMethod]
    public async Task ReadOnlyTheRequestedPage()
    {
        await using var app = Application();
        foreach (var (raw, skip, size, hasRow, total, counts) in new[] {
            ("", 0, 12, false, 0, 0),
            ("?page=%20&pageSize=%20", 0, 12, false, 0, 0),
            ("?page=1&page=4&pageSize=2", 2, 2, true, 3, 0),
            ("?page=1&pageSize=1", 1, 1, true, 10, 1),
            ("?page=1000&pageSize=50", 50000, 50, false, 7, 1)
        })
        {
            var mock = new MongoRead.Script("sampleCards") { Rows = hasRow ? [Row] : [], Total = total };
            var ctx = await mock.Get(app, Path, raw, Member);
            Assert.AreEqual(200, ctx.Response.StatusCode);
            Assert.AreEqual(1, mock.Finds);
            Assert.AreEqual(counts, mock.Counts);
            Assert.AreEqual(new BsonDocument(), mock.Filter);
            Assert.AreEqual(skip, mock.Options.Skip);
            Assert.AreEqual(size, mock.Options.Limit);
            Assert.AreEqual(new BsonDocument("_id", 1), mock.Options.Sort.Render(mock.Render));
            var body = await JsonSerializer.DeserializeAsync<JsonElement>(ctx.Response.Body);
            Assert.AreEqual(total, body.GetProperty("total").GetInt32());
            var items = body.GetProperty("items");
            Assert.AreEqual(hasRow ? 1 : 0, items.GetArrayLength());
            if (!hasRow) continue;
            var item = items[0];
            Assert.AreEqual(7, item.GetPropertyCount());
            Assert.AreEqual("a", item.GetProperty("id").GetString());
            Assert.AreEqual(" Third ", item.GetProperty("title").GetString());
            foreach (var key in new[] { "description", "imageUrl", "palette", "dateIso", "endDateIso" })
                Assert.AreEqual(JsonValueKind.Null, item.GetProperty(key).ValueKind);
        }
    }

    [TestMethod]
    public async Task ReadFailureReturnsNoPartialData()
    {
        await using var app = Application();
        foreach (var failure in new[] { "find", "count", "document" })
        {
            var item = Row.DeepClone().AsBsonDocument;
            if (failure == "document") item["title"] = new BsonDocument();
            var mock = new MongoRead.Script("sampleCards") { Rows = [item], Failure = failure };
            var error = await Assert.ThrowsExactlyAsync<BadHttpRequestException>(() => mock.Get(app, Path, "?pageSize=1", Member));
            Assert.AreEqual(503, error.StatusCode);
            Assert.AreEqual(failure == "count" ? 1 : 0, mock.Counts);
        }
    }
}
