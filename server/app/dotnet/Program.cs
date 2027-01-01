using MyScoutee;
using MyScoutee.Template;
using static MyScoutee.Bootstrap;

var app = TemplateServer.Build(TemplateServer.Configure(args));
app.Run();

public static class TemplateServer
{
    public static WebApplicationBuilder Configure(string[] args)
    {
        var builder = WebApplication.CreateBuilder(args);
        builder.WebHost.ConfigureKestrel(options => options.AddServerHeader = false);
        builder.Logging.AddFilter("Microsoft.AspNetCore", LogLevel.Warning);
        Register(builder);
        builder.Services.AddSingleton(sp =>
        {
            var catalog = sp.GetRequiredService<Catalog>();
            return new Dictionary<string, Job>
            {
                ["account-purge"] = Purge.Accounts,
                ["notification-outbox"] = Delivery.Run,
                ["integration-webhooks"] = Events.Deliver,
                ["account-deletion-warning"] = (db, demo, now) => Warning.Run(db, demo, now, catalog),
                ["media-deletion"] = Assets.DeleteBatch
            };
        });
        builder.Services.AddHostedService<Jobs>();
        return builder;
    }

    public static WebApplication Build(WebApplicationBuilder builder)
    {
        var app = builder.Build();
        app.UseServer();
        app.MapConfiguration();
        app.MapTls();
        app.MapUpdates();
        app.MapEmailSecrets();
        app.MapLocation();
        app.MapSessions();
        app.MapEditor();
        app.MapLifecycle();
        app.MapRealtime();
        app.MapClients();
        app.MapCards();
        Catalog.Map(app);
        app.MapInbox();
        app.MapChats();
        app.MapMessages();
        app.MapSocket();
        app.MapDevices();
        app.MapMail();
        app.MapDocuments();
        app.MapConsents();
        app.MapAssets();
        app.Urls.Add("http://" + Env("SERVER_ADDRESS", "0.0.0.0") + ":" + Env("SERVER_PORT", "8080"));
        return app;
    }
}
