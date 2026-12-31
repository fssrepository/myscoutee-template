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

    public static void MapCards(this WebApplication app)
    {
        app.MapGet("/showcase/cards", async (HttpContext ctx) =>
        {
            await Session.Identify(ctx);
            var page = ctx.Number("page", 0);
            var size = ctx.Number("pageSize", 12);
            var offset = PageOffset(page, size);
            var cards = ctx.Db().Table("sampleCards");
            var rows = await cards.Find(new BsonDocument()).Sort(new BsonDocument("_id", 1)).Skip(offset).Limit(size).ToListAsync(ctx.RequestAborted);
            var total = rows.Count < size && (offset == 0 || rows.Count > 0) ? offset + rows.Count : await cards.CountDocumentsAsync(new BsonDocument(), cancellationToken: ctx.RequestAborted);
            var items = rows.Select(row =>
            {
                var card = row.Strings("title description imageUrl palette dateIso endDateIso");
                card["id"] = row.Id();
                return card;
            });
            return Results.Json(new { items, total });
        });
    }
}
