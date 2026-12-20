using MyScoutee;
using MyScoutee.Template;

internal static class Identity
{
    public static Action<WebApplication> Configure(IServiceCollection services)
    {
        services.AddSingleton(sp =>
        {
            var catalog = sp.GetRequiredService<Catalog>();
            return new Dictionary<string, Job>
            {
                ["account-purge"] = Purge.Accounts,
                ["notification-outbox"] = Delivery.Run,
                ["integration-webhooks"] = Events.Deliver,
                ["account-deletion-warning"] = (db, demo, now) => Warning.Run(db, demo, now, catalog),
            };
        });
        services.AddHostedService<Jobs>();
        return Register;
    }

    private static void Register(WebApplication app)
    {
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
    }
}
