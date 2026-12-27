# MyScoutee Template

An Angular and React template with seven server implementations, authentication,
profiles, chat, calls, notifications and reusable UI components.

## Building a 1.6.0 server

All seven server implementations live in [server/app](server/app) and are
versioned with the template, including the [frontend](#source-checkout).
Keep private runtime files in `server/secrets`.

Set `SERVER_LANGUAGE` in `server/.env` or the shell before building.

| Value | Template server |
| --- | --- |
| `go` (default) | Go with net/http |
| `java` | Java 25 with Spring Boot |
| `rust` | Rust with Axum |
| `python` | Python 3.13 with Starlette and Uvicorn |
| `nodejs` | Node.js 24 with Fastify |
| `dotnet` | ASP.NET Core on .NET 11 |
| `php` | PHP 8.4 with Workerman |

Java resolves the versioned Base libraries from Maven. The other six builds
need the matching
[`myscoutee-base`](https://github.com/fssrepository/myscoutee-base)
checkout alongside this repository. Compose passes the selected language's
directory to Docker as a build context.

```sh
export MYSCOUTEE_VERSION=1.6.0
docker compose -f server/docker-compose.e2e.yml build server
```

The default build creates only `myscoutee-template-server:1.6.0-go-e2e`. Each image includes only the
selected server runtime. To change languages, build or pull the selected image and
recreate the `server` service.

The Rust release build uses Cargo and LLD by default. On Linux amd64 the
native E2E Dockerfile accepts `--build-arg RUST_BUILDER=kache` to reuse
compiled crates across builds on a persistent builder.
A Template build with Cargo took 197.8 seconds with no compiled crates.
Kache with LLD took 230.1 seconds with an empty store and 23.6 seconds
with a populated store and a fresh Cargo target. For a Template-only edit,
Kache reused Base and reduced Cargo time from 89 to 27.7 seconds. Both
builders still clean the two local packages to handle backdated files.

For local development, install the locked dependencies in `config/packaging`
before the first dev build, or set `MYSCOUTEE_PACKAGING_SOURCE` to the absolute
path of a matching `myscoutee-packaging` checkout. The `mongodb-sync` image
uses its migration runner with this project's migrations. It upgrades retained
demo databases after the initial seed import and before the API starts.

Start the development stack with
`docker compose -f server/docker-compose-dev.yml up -d --build`.
Stop the active stack before starting another profile or running an independent
frontend build.

When reusing a Java checkout from 1.5.2, run
`(cd server/app/java && ./gradlew clean)` once before the local build.
The ownership check rejects stale classes moved to Base. For unpublished
Base builds, set `MYSCOUTEE_BASE_REPOSITORY` to the local Maven repository
URI for Gradle. The [E2E launcher](tests/e2e/README.md#disposable-e2e-stack) also accepts this override.

The 1.6.0 Debian package and server image include the selected language.
The other Compose services share image tags across languages. For the
[KVM lab](https://github.com/fssrepository/myscoutee-microservices#rebuild-a-deployment),
export `SERVER_LANGUAGE` in the shell before building and deploying the
four service images. Each language has a separate image lock.
The [server benchmarks](https://github.com/fssrepository/myscoutee-backend/blob/master/guides/development/reference/server-performance-1.6.0.md)
cover both products.

Keep server messages in `server/docker/conf/mongodb/server-i18n.json`.
The Mongo importer loads them alongside each generated UI catalog into
`i18n_messages`. Use a unique key per language across both inputs.
The frontend seed generator owns the per-database JSON files.

For a partial update of the 1.5.0 Debian installation, use the signed 1.5.2
client tools. Select `server` followed by `nginx`. The client preserves the
installed Compose service name and rollback state. Production nginx resolves
the API by its stable container name. A full install uses the new service name.

## Downloads

[1.5.2 Java server and web update](guides/releases/v1.5.2.md)

[1.5.1 partial update and mobile setup](guides/releases/v1.5.1.md)

### Installer

[Download the signed 1.5.0 Debian installer](https://github.com/fssrepository/myscoutee-template/releases/tag/v1.5.0).
It includes the client tools under `/usr/share/myscoutee-template/`.

### Documentation

| Document | Links |
| --- | --- |
| Template guide | [Getting Started (PDF)](guides/publication/manuals/MyScoutee_Template_Getting_Started_EN.pdf) |
| Guide sources | [HTML source](guides/publication/manuals/template-getting-started-en.html) · [Build instructions](guides/publication/manuals/README.md) |
| Shared components | [MyScoutee Components Guide (PDF)](https://github.com/fssrepository/myscoutee-components/blob/master/guides/publication/manuals/MyScoutee_Components_Guide_EN.pdf) |
| Frontend | [Sample Card application](frontend) · [Live demo](https://fssrepository.github.io/myscoutee-template-frontend/) |
| Native nginx | [Implementation and tests](https://github.com/fssrepository/myscoutee-nginx) · [Guide (PDF)](https://github.com/fssrepository/myscoutee-nginx/blob/master/output/pdf/MyScoutee_Nginx_Guide.pdf) |
| Releases | [Release notes](guides/development/reference/release-1.5.0.md) · [Build and signing guide](guides/development/reference/release-building.md) |
| Project | [GitHub Project](https://github.com/users/fssrepository/projects/6) · [Roadmap](https://github.com/fssrepository/myscoutee-roadmap) |
| Implementation | [Implementation checklist](tests/qa/QA_MATRIX.csv) |

## Source checkout

The template contains no Git submodules. Select the web client with
`FRONTEND_FRAMEWORK`. The default is `angular`. For snapshot dependencies, prepare both archives from the Template root before
installing the selected frontend. The source commit comes from
`config/ci/project.json` and npm checks both archive digests. Tagged releases
require published packages.

```sh
FRONTEND_FRAMEWORK=react python3 ../myscoutee-ci/scripts/frontend.py snapshot
```

```sh
FRONTEND_FRAMEWORK=react make -C frontend web
```

The [Angular entry](frontend/angular/src/main.ts) and
[React entry](frontend/react/src/main.jsx) supply deployment settings and
register Sample Card. Remove the showcase import and spread from the selected
entry to run the default Base application. The two hosts use
[common](frontend/common) for deployment inputs, sample data and paging.
Each workspace owns its framework-specific entry, page and adapters. See the [frontend guide](frontend/README.md).

E2E helpers are also
versioned npm dependencies. nginx and MCP use released GHCR images, with no
source submodules or C/C++/Go compilation in this application. Project-specific
nginx files live in `config/nginx/`; MCP identity and API schemas stay in
`config/mcp/product.json` and `config/mcp/contract.json`. Common code and nginx
startup scripts are maintained in their separate source repositories.
The source revision and adaptation inventory is `config/upstream-sources.json`.

## Shared release dependencies

The shared Java modules, components, packaging helpers, E2E and QA helpers use
release **1.5.0**. Maven/npm versions and lockfiles are committed; nginx and MCP
base images are pinned to the released 1.5.0 digests. Application installer
releases have their own version history.

Java dependencies come from
[MyScoutee Base GitHub Packages](https://github.com/fssrepository/myscoutee-base/packages/3338318?version=1.5.0),
including the compatible `com.raxim.myscoutee.base:platform:1.5.0` BOM. Put `gpr.user` and
`gpr.key` in your private `~/.gradle/gradle.properties`; the token needs
`read:packages`. CI can instead provide `GITHUB_ACTOR` and `GITHUB_TOKEN`.
The optional `MYSCOUTEE_BASE_REPOSITORY` override selects an explicit Maven
repository for development.

The versioned `.npmrc` files select `https://npm.pkg.github.com` for
`@fssrepository`. Keep the registry token in your private `~/.npmrc`, then use
`npm ci` in each package directory. Credentials never belong in the repository.
Dev Compose mounts the private Gradle properties read-only. Docker builds use
the `github-packages` BuildKit secret; `MYSCOUTEE_GITHUB_PACKAGES_PROPERTIES`
selects a different private credentials file when needed.

## Optional local analysis

[SonarQube](https://github.com/fssrepository/myscoutee-sonarqube) scans backend,
frontend, components and microservices independently of application startup,
builds and tests. This repository retains only [analysis configuration](config/sonarqube/project.json);
shared tooling lives in the `myscoutee-sonarqube` sibling repository.

## License

[CC BY 4.0](LICENSE). Credit **MyScoutee (fssrepository)**, retain notices and
indicate changes. Copyright © 2026, fssrepository.
Use your own name and logo; see [Branding](BRANDING.md).
