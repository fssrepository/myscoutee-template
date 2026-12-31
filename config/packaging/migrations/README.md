# MongoDB release migrations

The initial import includes the complete 1.5.2 baseline. The scripts and
inputs for older installations are archived at the v1.5.2 Git tag.

Each later release that changes the database has one `X.Y.Z/migrate.js` file
and immutable inputs under `X.Y.Z/seeds/`. Keep its changes in the fresh
MongoDB import as well. A fresh database declares its current release in
`deploymentConfigurations.schemaVersion` and skips earlier steps.

The shared runner recognizes the previous numeric value 5 as 1.5.2.
It records the release and checksums in `schemaMigrations` after the
step succeeds, then advances the configuration. Preserve existing receipts.
Make each operation safe to retry after an interrupted release.

The 1.6.0 step adds list indexes and missing server translations. Existing
messages for the same key and language keep their text.

The 1.6.2 step normalizes current and pre-deletion visibility for accounts
and workspace profiles. It preserves lifecycle states and uses public
visibility when the old host marker held no separate visibility.

The guide field delta uses the Template's 1.6.1 profile and chat fields.
It preserves locally edited rows. The Template's explanations and server
captions did not change between 1.6.1 and 1.6.2.
