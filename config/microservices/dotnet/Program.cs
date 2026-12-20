using MyScoutee;
using static MyScoutee.Bootstrap;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.ConfigureKestrel(options => options.AddServerHeader = false);
builder.Logging.AddFilter("Microsoft.AspNetCore", LogLevel.Warning);
Register(builder);
var service = Env("MYSCOUTEE_ASSEMBLY");
Action<WebApplication> register = service switch
{
    "identity" => Identity.Configure(builder.Services),
    "communication" => Communication.Register,
    "media" => Media.Configure(builder.Services),
    "help" => Help.Register,
    _ => throw new InvalidOperationException("Unknown service")
};
var app = builder.Build();
app.UseServer();
app.UseManagement();
app.UseDelegation(service);
register(app);
app.Urls.Add("http://" + Env("SERVER_ADDRESS", "0.0.0.0") + ":" + Env("SERVER_PORT", "8080"));
app.Urls.Add("http://" + Env("MANAGEMENT_SERVER_ADDRESS", "0.0.0.0") + ":" + Env("MANAGEMENT_SERVER_PORT", "8081"));
app.Run();
