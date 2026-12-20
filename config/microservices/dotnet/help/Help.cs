using MyScoutee;

internal static class Help
{
    public static void Register(WebApplication app)
    {
        app.MapDocuments();
        app.MapConsents();
    }
}
