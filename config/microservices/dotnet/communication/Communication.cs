using MyScoutee;

internal static class Communication
{
    public static void Register(WebApplication app)
    {
        Catalog.Map(app);
        app.MapInbox();
        app.MapChats();
        app.MapMessages();
        app.MapSocket();
        app.MapDevices();
        app.MapMail();
    }
}
