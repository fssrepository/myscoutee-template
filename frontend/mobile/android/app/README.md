# Android application inputs

Put native extensions under `src/main/java` and app-specific resource overrides
under `src/main/res`. The default launcher comes from the web manifest artwork.
Keep the application’s own `google-services.json` and release keystore here.
Use `../keystore.properties` to configure the signing key. These files are ignored.
