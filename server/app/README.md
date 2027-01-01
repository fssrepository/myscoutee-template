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

## Running one SampleCard unit test

Each implementation checks the pagination code used by `GET /showcase/cards`.
The four invalid inputs cover both ends of the page and page size ranges.
The tests expect HTTP 400 before any database query. No running stack or
MongoDB fixture is needed.

For Java, run the JUnit example from the Template root with the Base Maven
repository configured as above.

```sh
(cd server/app/java && ./gradlew standardTest --tests '*.SampleCardTest.invalidPagesNeverReachMongo')
```

For the other languages, choose one of `go`, `rust`, `python`, `nodejs`,
`dotnet` or `php`. The separate Docker target reuses the server dependencies.
The normal artifact and runtime targets skip the tests.

```sh
lang=python
docker buildx build --progress plain --target unit-test \
  --no-cache-filter unit-test,test-go,test-rust \
  --build-arg SERVER_LANGUAGE="$lang" \
  --build-context server-base="../myscoutee-base/server/$lang" \
  -f "server/docker/images/server/$lang/e2e/Dockerfile" server
```

| Language | Example |
| --- | --- |
| Go | [TestCardQueryBounds](go/domain/showcase/service/sample_card_test.go) |
| Java | [SampleCardTest](java/src/test/java/com/raxim/myscoutee/domain/showcase/SampleCardTest.java) |
| Rust | [card_query_bounds](rust/src/domain/showcase/service/sample_card.rs) |
| Python | [unittest](../tests/python/test_cards.py) |
| Node.js | [node:test](../tests/nodejs/cards.test.mjs) |
| .NET | [MSTest](../tests/dotnet/CardsTest.cs) |
| PHP | [CLI test](../tests/php/CardsTest.php) |

## Focused Base tests

To check the public deployment response without a running database, use the
same Docker command above with `--target base-test` for `nodejs`, `python`,
`php` or `dotnet`. The stage reads the tests from the matching Base checkout.
The application and runtime stages do not include these tests.

For Rust, keep `--target unit-test` and add
`--build-arg RUST_TEST_PACKAGE=myscoutee-base --build-arg RUST_TEST_FILTER=deployment::tests`.
To test the Base page counter, use the same package with
`--build-arg RUST_INTEGRATION_TEST=page_total --build-arg RUST_TEST_FILTER=page_total`.
For the Template, use `--build-arg RUST_TEST_FILTER=card_query` alone to exercise
query parsing, bounds and reads. The Rust database tests use a loopback mock.
The test stage reuses compiled dependencies and skips optimization of the two
local packages. The release build keeps its original optimization settings.

For Java, run the focused controller test directly in Base.

```sh
(cd ../myscoutee-base/server/java && ./gradlew :monolith-defaults:test --tests '*DeploymentConfigurationControllerTest')
```
