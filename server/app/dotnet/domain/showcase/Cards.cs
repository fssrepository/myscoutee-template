using MongoDB.Bson;
using MongoDB.Driver;
using static MyScoutee.Bootstrap;
namespace MyScoutee.Template;

public static class Cards
{
    public static int PageOffset(int page, int size)
    {
        if (page is < 0 or > 1000 || size is < 1 or > 50) throw Reject(400);
        return page * size;
    }

    static int Number(string? value, int fallback)
    {
        if (string.IsNullOrWhiteSpace(value)) return fallback;
        return int.TryParse(value, out var n) ? n : throw Reject(400);
    }

    static Dictionary<string, string?> Project(BsonDocument row)
    {
        var card = new Dictionary<string, string?> { ["id"] = row.Id() };
        foreach (var name in Fields)
        {
            card[name] = row.GetValue(name, BsonNull.Value) switch
            {
                BsonString text => text.Value,
                BsonNull => null,
                _ => throw Reject(503)
            };
        }
        return card;
    }

    static readonly string[] Fields = ["title", "description", "imageUrl", "palette", "dateIso", "endDateIso"];

    public static async Task<IResult> ReadPage(BsonDocument user, IQueryCollection query,
        Func<int, int, Task<List<BsonDocument>>> find, Func<Task<long>> count)
    {
        if (user.Text("userId") == "") throw Reject(401);
        var page = Number(query["page"].FirstOrDefault(), 0);
        var size = Number(query["pageSize"].FirstOrDefault(), 12);
        var offset = PageOffset(page, size);
        try
        {
            var rows = await find(offset, size);
            var items = rows.Select(Project).ToArray();
            var total = items.Length < size && (offset == 0 || items.Length > 0) ? offset + items.Length : await count();
            return Results.Json(new { items, total });
        }
        catch (MongoException) { throw Reject(503); }
    }

    public static void MapCards(this WebApplication app)
    {
        app.MapGet("/showcase/cards", async (HttpContext ctx) =>
        {
            var user = await Session.Identify(ctx);
            var cards = ctx.Db().Table("sampleCards");
            return await ReadPage(user, ctx.Request.Query,
                (offset, size) => cards.Find(new BsonDocument()).Sort(new BsonDocument("_id", 1))
                    .Skip(offset).Limit(size).ToListAsync(ctx.RequestAborted),
                () => cards.CountDocumentsAsync(new BsonDocument(), cancellationToken: ctx.RequestAborted));
        });
    }
}
