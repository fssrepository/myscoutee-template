use myscoutee_base::{
    common::bootstrap::{Databases, Error},
    domain::{
        accounts::{self, service::deleted_account_purge},
        chat,
        integrations::controller::{integration_settings, integration_webhook},
        localization, media, notifications, platform,
    },
};
use product::domain;
use std::sync::Arc;

pub const DEFAULT_APK: i32 = 0;

pub async fn register(db: &Databases) -> Result<super::Assembly, Error> {
    let login = Arc::new(accounts::AccountLogin::start(db).await?);
    let labels = localization::controller::caches(db).await?;
    let registries = notifications::service::scheduled_jobs(db, false);
    let integration = integration_settings::Config {
        product: None,
        webhook: None,
        event_ownership: None,
        capabilities: None,
        admin_statistics: None,
        summaries: None,
        workspace: None,
        disable_webhooks: None,
    };
    for worker in integration_webhook::workers(&login, &registries, integration) {
        let stream = if worker.registry.demo {
            &db.demo_changes
        } else {
            &db.changes
        };
        worker.watch(stream, None);
    }
    let store = media::S3Store::from_env()?.map(Arc::new);
    deleted_account_purge::start_remote(
        &registries,
        store,
        deleted_account_purge::AccountPurge,
        false,
    )?;
    accounts::service::deleted_account_warning::start(
        &registries,
        labels.clone(),
        deleted_account_purge::AccountPurge,
    );
    let state = chat::controller::chats::ChatState::client(&login, Default::default());
    let app = accounts::transport::account_consents::routes(db)?
        .merge(accounts::transport::account_devices::routes(db)?)
        .merge(accounts::transport::account_notifications::routes(db)?)
        .merge(integration_settings::routes(
            login.clone(),
            integration,
            state,
        ))
        .merge(platform::controller::operator_update::routes(
            login.clone(),
            "myscoutee-template",
        )?)
        .merge(platform::controller::operator_configuration::routes(
            login.clone(),
            None,
            None,
            labels.clone(),
        ))
        .merge(platform::controller::operator_tls::routes(
            login.clone(),
            "/var/lib/myscoutee-template/tls",
        ))
        .merge(domain::showcase::controller::sample_card::routes(
            login.clone(),
        ))
        .merge(domain::accounts::controller::auth::routes(login.clone()))
        .merge(accounts::profile::routes(login.clone()))
        .merge(accounts::lifecycle::routes(
            login.clone(),
            None,
            labels.clone(),
        ))
        .merge(accounts::auth::routes(login.clone(), None, labels.clone()))
        .merge(platform::routes(db, None))
        .merge(accounts::routes(db, None, labels));
    Ok((app, Some(login)))
}
