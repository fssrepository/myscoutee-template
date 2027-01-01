using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using MyScoutee.Tests;

namespace MyScoutee.Template.Tests;

[TestClass]
public sealed class StartupTest
{
    [TestMethod]
    public async Task MapsTemplateRoutesAndRegistersBackgroundJobs()
    {
        var builder = TemplateServer.Configure([]);
        using var catalog = new Catalog(null);
        builder.Services.AddSingleton(catalog);
        await using var app = TemplateServer.Build(builder);
        var jobs = app.Services.GetRequiredService<Dictionary<string, Job>>();
        CollectionAssert.AreEquivalent(new[] {
            "account-purge", "notification-outbox", "integration-webhooks", "account-deletion-warning", "media-deletion"
        }, jobs.Keys.ToArray());
        var routes = ((IEndpointRouteBuilder)app).DataSources.SelectMany(s => s.Endpoints)
            .OfType<RouteEndpoint>().Select(e => e.RoutePattern.RawText).ToArray();
        CollectionAssert.DoesNotContain(routes, "/navigator/contacts");
        CollectionAssert.DoesNotContain(routes, "/payment-methods");
        var db = new MongoRead.Script("userSessionStates");
        foreach (var (method, path) in new[] {
            ("GET", "/showcase/cards"), ("GET", "/navigator/chat-access"), ("PUT", "/navigator/chat-access/{userId}"),
            ("POST", "/auth/me/realtime/long-poll"), ("GET", "/operator/updates")
        })
        {
            try
            {
                var ctx = await db.Request(app, method, path, prepare: req => req.Request.RouteValues["userId"] = "peer");
                Assert.AreEqual(401, ctx.Response.StatusCode, path);
            }
            catch (BadHttpRequestException error) { Assert.AreEqual(401, error.StatusCode, path); }
        }
        Assert.AreEqual(0, db.Finds);
    }
}
