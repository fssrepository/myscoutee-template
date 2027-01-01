using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Threading;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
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
    sealed class Observer<T>(Action<T> receive) : IObserver<T>
    {
        public void OnNext(T value) => receive(value);
        public void OnCompleted() { }
        public void OnError(Exception error) => throw error;
    }

    sealed class MockHost(IHostApplicationLifetime lifetime) : IHostedService
    {
        public bool Stopped { get; private set; }

        public Task StartAsync(CancellationToken token)
        {
            lifetime.ApplicationStarted.Register(lifetime.StopApplication);
            return Task.CompletedTask;
        }

        public Task StopAsync(CancellationToken token)
        {
            Stopped = true;
            return Task.CompletedTask;
        }
    }

    [TestMethod]
    [DoNotParallelize]
    public void EntryPointRunsAndStopsHost()
    {
        MockHost host = null;
        IDisposable events = null;
        using var listeners = DiagnosticListener.AllListeners.Subscribe(new Observer<DiagnosticListener>(listener =>
        {
            if (listener.Name != "Microsoft.Extensions.Hosting") return;
            events = listener.Subscribe(new Observer<KeyValuePair<string, object>>(evt =>
            {
                if (evt.Key != "HostBuilding" || evt.Value is not IHostBuilder builder) return;
                // Replace the listener and every background worker before the host starts.
                builder.ConfigureServices((_, services) =>
                {
                    services.RemoveAll<IHostedService>();
                    services.AddSingleton<Bootstrap.Store>(_ => throw new AssertFailedException("Unexpected database connection"));
                    services.AddSingleton<IHostedService>(sp => host = new MockHost(sp.GetRequiredService<IHostApplicationLifetime>()));
                });
            }));
        }));
        try
        {
            typeof(TemplateServer).Assembly.EntryPoint.Invoke(null, new object[] { Array.Empty<string>() });
            Assert.IsNotNull(host);
            Assert.IsTrue(host.Stopped);
        }
        finally { events?.Dispose(); }
    }

    [TestMethod]
    public async Task InitializesEachDistinctDatabaseBeforeJobs()
    {
        foreach (bool separate in new[] { false, true })
        {
            using var real = new IndexDatabase();
            using var demo = new IndexDatabase("migrated");
            var database = real.Database();
            using var services = RedisFixture.Services(null, database, separate ? demo.Database() : database);
            var builder = TemplateServer.Configure([]);
            builder.Services.AddSingleton(services.GetRequiredService<Bootstrap.Store>());
            await using var app = TemplateServer.Build(builder);
            var workers = app.Services.GetServices<IHostedService>().ToList();
            var init = workers.OfType<DatabaseInitializer>().Single();
            Assert.IsTrue(workers.IndexOf(init) < workers.IndexOf(workers.OfType<Jobs>().Single()));
            await init.StartAsync(default);
            await init.StopAsync(default);
            CollectionAssert.AreEqual(new[] { "CreateOneAsync", "ListAsync", "DropOneAsync", "CreateManyAsync" }, real.Calls);
            CollectionAssert.AreEqual(separate ? new[] { "CreateOneAsync", "ListAsync", "CreateManyAsync" } : Array.Empty<string>(), demo.Calls);
        }
    }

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
        var email = new MongoRead.Script("operatorEmailConfigurations");
        Assert.AreEqual(0, await jobs["account-deletion-warning"](email.Database(), false, DateTime.UnixEpoch));
        Assert.AreEqual(1, email.Finds);
        Assert.IsTrue(email.Filter["enabled"].AsBoolean);
        Assert.AreEqual("sendgrid", email.Filter["providerId"].AsString);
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
