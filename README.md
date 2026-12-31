# MyScoutee Template

Build an Angular or React app with authentication, profiles, chat, calls and
notifications. Choose from seven server implementations.

**[Try the local UI on GitHub Pages](https://fssrepository.github.io/myscoutee-template/)**
· [Frontend source](frontend)

The demo runs entirely in your browser. To work with the frontend and server
locally, clone the template.

```sh
git clone https://github.com/fssrepository/myscoutee-template.git
```

[Local setup](frontend/README.md#run-locally) ·
[Server build](server/app/README.md#building-from-the-template-root) ·
[Releases](https://github.com/fssrepository/myscoutee-template/releases) ·
[Guides](guides/README.md)

## Downloads

| Package | Links |
| --- | --- |
| Debian installer | [Signed 1.5.0 installer](https://github.com/fssrepository/myscoutee-template/releases/tag/v1.5.0) |
| Update guides | [1.5.1](guides/releases/v1.5.1.md) · [1.5.2](guides/releases/v1.5.2.md) · [1.6.0](guides/releases/v1.6.0.md) · [1.6.1](guides/releases/v1.6.1.md) · [1.6.2](guides/releases/v1.6.2.md) |

### Documentation

| Document | Links |
| --- | --- |
| Template guide | [Getting Started (PDF)](guides/publication/manuals/MyScoutee_Template_Getting_Started_EN.pdf) |
| Laboratory access | [Laboratory Access Manual (PDF)](guides/publication/manuals/MyScoutee_Laboratory_Access_Manual_EN.pdf) |
| Guide sources | [HTML source](guides/publication/manuals/template-getting-started-en.html) · [Build instructions](guides/publication/manuals/README.md) |
| Shared components | [MyScoutee Components Guide (PDF)](https://github.com/fssrepository/myscoutee-components/blob/master/guides/manuals/MyScoutee_Components_Guide_EN.pdf) |
| Frontend | [Sample Card application](frontend) · [Live demo](https://fssrepository.github.io/myscoutee-template/) |
| Native nginx | [Implementation and tests](https://github.com/fssrepository/myscoutee-nginx) · [Guide (PDF)](https://github.com/fssrepository/myscoutee-nginx/blob/master/output/pdf/MyScoutee_Nginx_Guide.pdf) |
| Releases | [1.5.0 release notes](guides/development/reference/release-1.5.0.md) · [Build and signing guide](guides/development/reference/release-building.md) |
| Project | [GitHub Project](https://github.com/users/fssrepository/projects/6) · [Roadmap](https://github.com/fssrepository/myscoutee-roadmap) |
| Implementation | [Implementation checklist](tests/qa/QA_MATRIX.csv) |

## Server implementations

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

## Docker Compose

| Mode | Compose file | Server / MCP image suffix | Automatic restart |
| --- | --- | --- | --- |
| Dev | `server/docker-compose-dev.yml` | `-dev` | Disabled |
| E2E | `server/docker-compose.e2e.yml` | `-e2e` | Disabled |
| Prod | `server/docker-compose-prod.yml` | `-prod` | `unless-stopped` |

[CC BY 4.0](LICENSE) © 2026 MyScoutee (fssrepository) · [Branding](BRANDING.md)
