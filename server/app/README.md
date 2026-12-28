# Template server

The template owns all seven implementations in `server/app`. Customize the
SampleCard example in the selected language's `domain/showcase` package.
The Java project includes its test in `java/src/test`.

## Building from the template root

For Java, use JDK 25. Gradle downloads MyScoutee Base from GitHub Packages.
Set `gpr.user` and `gpr.key` in your private `~/.gradle/gradle.properties`
or point `MYSCOUTEE_BASE_REPOSITORY` at a local Maven repository.

```sh
(cd server/app/java && ./gradlew standardTest && ./gradlew bootJar)
```

For Go, Rust, Python, Node.js, .NET and PHP, check out the matching
[MyScoutee Base](https://github.com/fssrepository/myscoutee-base) in
`../myscoutee-base`. Compose passes the selected sources to Docker through
the `server-base` build context. Select the [server implementation](../../README.md#server-implementations)
with `SERVER_LANGUAGE`.

```sh
SERVER_LANGUAGE=dotnet docker compose -f server/docker-compose.e2e.yml build server
```

Each entry point registers the template routes for the monolith or the
selected KVM service. The corresponding Base directory holds the common
handlers. The image includes the template's
`resources/` for notification text, email layouts, update validation,
account cleanup, chat scripts and MCP events. Deployment secrets remain
outside the image.
