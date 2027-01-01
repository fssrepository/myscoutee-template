mod domain;
#[cfg(test)]
#[path = "../../../myscoutee-base/server/rust/tests/support/mod.rs"]
mod mongo_test;
use myscoutee_base::{
    common::bootstrap::{self, Databases, Error},
    domain::{accounts, chat, email, help, localization, media, notifications, platform},
};

#[tokio::main(flavor = "multi_thread")]
async fn main() -> Result<(), Error> {
    let db = Databases::open()
        .await
        .map_err(|_| "invalid database configuration")?;
    notifications::config::ensure_rules(&db.real).await?;
    chat::config::ensure_media_indexes(&db.real).await?;
    if !db.shared {
        notifications::config::ensure_rules(&db.demo).await?;
        chat::config::ensure_media_indexes(&db.demo).await?;
    }
    let documents = help::Config {
        languages: &[("en", "English"), ("hu", "Magyar")],
        groups: &[],
        landing: &[],
    };
    let login = std::sync::Arc::new(accounts::AccountLogin::start(&db).await?);
    let registries = notifications::service::scheduled_jobs(&db, false);
    let integration_config =
        myscoutee_base::domain::integrations::controller::integration_settings::Config {
            product: None,
            webhook: None,
            event_ownership: None,
            capabilities: None,
            admin_statistics: None,
            summaries: None,
            workspace: None,
            disable_webhooks: None,
        };
    for worker in myscoutee_base::domain::integrations::controller::integration_webhook::workers(
        &login,
        &registries,
        integration_config,
    ) {
        let stream = if worker.registry.demo {
            &db.demo_changes
        } else {
            &db.changes
        };
        worker.watch(stream, None);
    }
    let store = media::S3Store::from_env()?.map(std::sync::Arc::new);
    media::service::start_deletion_workers(&registries, store.clone(), false).await?;
    use accounts::service::deleted_account_purge;
    deleted_account_purge::start(
        &registries,
        store.clone(),
        deleted_account_purge::AccountPurge,
        false,
    );
    let chat_state = chat::controller::chats::ChatState::new(&login, Default::default());
    let connected = chat_state.clone();
    notifications::service::notification_outbox_worker::start(
        &registries,
        &login,
        std::sync::Arc::new(move |demo, chat, user| connected.connected(demo, chat, user)),
    );
    let (localized, labels) = localization::routes_with_caches(&db)
        .await
        .map_err(|_| "cannot load localization")?;
    accounts::service::deleted_account_warning::start(
        &registries,
        labels.clone(),
        deleted_account_purge::AccountPurge,
    );
    let routes = localized
        .merge(
            myscoutee_base::domain::integrations::controller::integration_settings::routes(
                login.clone(),
                integration_config,
                chat_state.clone(),
            ),
        )
        .merge(email::controller::routes(login.clone(), labels.clone()))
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
        .merge(accounts::realtime::routes(login.clone()))
        .merge(accounts::profile::routes(login.clone()))
        .merge(accounts::lifecycle::routes(
            login.clone(),
            None,
            labels.clone(),
        ))
        .merge(accounts::auth::routes(login.clone(), None, labels.clone()))
        .merge(chat::controller::chat_devices::routes(login.clone()))
        .merge(media::controller::routes(
            login.clone(),
            chat_state.clone(),
            None,
            store,
        ))
        .merge(chat::controller::chats::routes(login.clone(), chat_state))
        .merge(notifications::controller::routes(login.clone(), false))
        .merge(help::privacy_consent::routes(login.clone()))
        .merge(help::routes(&db, documents))
        .merge(platform::routes(&db, None))
        .merge(accounts::routes(&db, None, labels));
    bootstrap::run(db, routes, 0).await
}
