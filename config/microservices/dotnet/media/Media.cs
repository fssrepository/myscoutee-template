using MyScoutee;

internal static class Media
{
    public static Action<WebApplication> Configure(IServiceCollection services)
    {
        services.AddSingleton(new Dictionary<string, Job> { ["media-deletion"] = Assets.DeleteBatch });
        services.AddHostedService<Jobs>();
        return Register;
    }

    private static void Register(WebApplication app)
    {
        app.MapAssets();
    }
}
