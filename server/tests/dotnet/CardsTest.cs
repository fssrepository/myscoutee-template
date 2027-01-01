using System.Collections.Generic;
using System.Text.Json;
using System.Threading.Tasks;
using MongoDB.Bson;
using MongoDB.Driver;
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

    static IQueryCollection Query(string raw)
    {
        var ctx = new DefaultHttpContext();
        ctx.Request.QueryString = new QueryString(raw);
        return ctx.Request.Query;
    }

    static readonly BsonDocument Member = new("userId", "member");
    static readonly BsonDocument Row = new() { { "_id", "a" }, { "title", " Third " }, { "private", true }, { "description", BsonNull.Value } };

    [TestMethod]
    public async Task InvalidRequestsNeverReadCards()
    {
        foreach (var (user, raw, expected) in new[] {
            (new BsonDocument("userId", " "), "?page=bad", 401),
            (Member, "?page=-1", 400), (Member, "?page=1.5", 400),
            (Member, "?pageSize=4294967297", 400), (Member, "?pageSize=0", 400)
        })
        {
            var error = await Assert.ThrowsExactlyAsync<BadHttpRequestException>(() =>
                Cards.ReadPage(user, Query(raw), (_, _) => throw new AssertFailedException(), () => throw new AssertFailedException()));
            Assert.AreEqual(expected, error.StatusCode);
        }
    }

    [TestMethod]
    public async Task ReadOnlyTheRequestedPage()
    {
        foreach (var (raw, skip, size, hasRow, total, counts) in new[] {
            ("", 0, 12, false, 0, 0),
            ("?page=%20&pageSize=%20", 0, 12, false, 0, 0),
            ("?page=1&page=4&pageSize=2", 2, 2, true, 3, 0),
            ("?page=1&pageSize=1", 1, 1, true, 10, 1),
            ("?page=1000&pageSize=50", 50000, 50, false, 7, 1)
        })
        {
            var finds = 0;
            var counted = 0;
            var result = await Cards.ReadPage(Member, Query(raw), (offset, limit) => {
                Assert.AreEqual(skip, offset);
                Assert.AreEqual(size, limit);
                finds++;
                return Task.FromResult<List<BsonDocument>>(hasRow ? [Row] : []);
            }, () => {
                counted++;
                return Task.FromResult((long)total);
            });
            Assert.AreEqual(1, finds);
            Assert.AreEqual(counts, counted);
            var body = JsonSerializer.SerializeToElement(((IValueHttpResult)result).Value);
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
        foreach (var failure in new[] { "find", "count", "document" })
        {
            var error = await Assert.ThrowsExactlyAsync<BadHttpRequestException>(() =>
                Cards.ReadPage(Member, Query("?pageSize=1"), (_, _) => {
                    if (failure == "find") throw new MongoException("find");
                    var item = Row.DeepClone().AsBsonDocument;
                    if (failure == "document") item["title"] = new BsonDocument();
                    return Task.FromResult<List<BsonDocument>>([item]);
                }, () => failure == "count" ? throw new MongoException("count") : throw new AssertFailedException()));
            Assert.AreEqual(503, error.StatusCode);
        }
    }
}
