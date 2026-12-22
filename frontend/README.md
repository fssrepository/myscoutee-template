# MyScoutee Template Frontend

A minimal Angular application built from MyScoutee's reusable foundations:
member, administrator and operator screens, profiles, consent, SmartList,
chat and video calls. Shared components, localization, notifications and guides
keep the original application's behavior.

| Explore | Link |
| --- | --- |
| Live demo | [Open the browser-local demo](https://fssrepository.github.io/myscoutee-template-frontend/) |
| Production web image | [`ghcr.io/fssrepository/myscoutee-template-nginx:1.5.1-prod`](https://github.com/users/fssrepository/packages/container/myscoutee-template-nginx) |
| Full project and backend | [MyScoutee Template](https://github.com/fssrepository/myscoutee-template) |
| Developer and operator guide | [PDF](https://github.com/fssrepository/myscoutee-template/blob/master/guides/manuals/MyScoutee_Template_Getting_Started_EN.pdf) |
| Shared UI library | [MyScoutee Components](https://github.com/fssrepository/myscoutee-components) |

## Independent frontend build

Run `make web` in this directory to build the selected web application.
`FRONTEND_FRAMEWORK` defaults to `angular` when unset or empty. The same
selection applies to Compose, GitHub Actions and GitLab CI. Use
`FRONTEND_FRAMEWORK=react make web` for the Base React and Vite example.
It has a local hike signup button and no accounts, server data or dependency
on MyScoutee Components. Export the variable before running Compose too.

Use `make android` or `make huawei` to build and verify a local debug APK.
Use `make ios` to prepare an Xcode project with the same web assets and
the app's 1024 px `mobile/ios/AppIcon.png` when the web build has no icon
of that size. The default release still targets web and Android.

Run these commands from the frontend root with registry access, Node from
`angular/.nvmrc` and an Android SDK. The first two commands build web alone.
The APK embeds the same `angular/prod` output. No server checkout is needed.

```sh
npm --prefix angular ci
npm --prefix angular run build:prod
npm --prefix mobile ci
npm --prefix mobile run android -- testProdDebugUnitTest assembleProdDebug
npm --prefix mobile run verify:apk -- android/app/build/outputs/apk/prod/debug/app-prod-debug.apk
```

Set `MYSCOUTEE_VERSION` once for both builds. Keep platform settings and
native extensions in `mobile/<platform>/`. Set the application's own origins
in `mobile/android/.env.*`. Never distribute a debug build.

The web and Android release share a version. The GitHub Actions repository
variable and GitLab CI/CD variable `ANDROID_SIGN` default to `false`.
This produces `frontend-<version>-android-unsigned.apk` without signing
credentials. Sign it locally before installing it or offering it as an update.
GitHub uses the variable on version tag pushes. Branch checks stay unsigned.
For a trusted signing runner, set `ANDROID_SIGN=true` and supply
`ANDROID_KEYSTORE_BASE64` and `ANDROID_PROPERTIES_BASE64` as secrets.
The properties must point to `app/release.keystore`. Missing required
inputs fail a signed build.

The optional CI secret `ANDROID_GOOGLE_SERVICES_BASE64` supplies the Firebase
client configuration independently of signing. GitHub only passes it on a
version tag push. Use the Android app's own `google-services.json`. Its client
identifiers are visible in the APK. Keep server credentials off the device.

For a local signed build, place the application's own ignored files in
`mobile/android/` and run the following after building web.

```sh
ANDROID_SIGN=true npm --prefix mobile run android -- assembleProdRelease
npm --prefix mobile run verify:apk -- android/app/build/outputs/apk/prod/release/app-prod-release.apk
```

## Run locally

```sh
git clone https://github.com/fssrepository/myscoutee-template.git
cd myscoutee-template/frontend/angular
npm ci
npm start
```

Open `http://localhost:4200`. The local mode uses seeded IndexedDB data and
needs no backend. Live messaging and calls require the backend deployment.
For the complete development stack, follow the parent project's guide.

## Develop and build

| Command | Purpose |
| --- | --- |
| `npm run start:dev` | Frontend with the development HTTP backend |
| `npm test -- --watch=false` | Angular tests |
| `npm run build:prod` | Production HTTP application in `prod/` |
| `npm run build:github` | Browser-local Pages application in `docs/` |

The versioned Base and components packages come from npm. The default application
lives in MyScoutee Base under `frontend/angular`. This directory owns deployment
inputs and the [removable example](src/app/showcase.ts).

## GitHub Pages

The standalone build retains the existing `/myscoutee-template-frontend/` base
path and deep-link redirects. Generated files stay in the ignored `docs/` folder.

## License

Based on [MyScoutee](https://github.com/fssrepository/myscoutee)
by MyScoutee (fssrepository). Copyright © 2026, fssrepository.
Licensed under [CC BY 4.0](LICENSE); see [BRANDING.md](BRANDING.md)
for logo restrictions.
