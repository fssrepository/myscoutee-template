mod domain;
#[cfg(test)]
#[path = "../../../myscoutee-base/server/rust/tests/support/mod.rs"]
mod mongo_test;
use myscoutee_base::{
    common::bootstrap::{self, Databases, Error},
    domain::{accounts, chat, email, help, localization, media, notifications, platform},
};

async fn initialize_database(db: &Databases) -> Result<(), Error> {
    notifications::config::ensure_rules(&db.real).await?;
    chat::config::ensure_media_indexes(&db.real).await?;
    if !db.shared {
        notifications::config::ensure_rules(&db.demo).await?;
        chat::config::ensure_media_indexes(&db.demo).await?;
    }
    Ok(())
}

#[tokio::main(flavor = "multi_thread")]
async fn main() -> Result<(), Error> {
    let db = Databases::open()
        .await
        .map_err(|_| "invalid database configuration")?;
    initialize_database(&db).await?;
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

#[cfg(test)]
mod startup_tests {
    use super::*;
    use crate::mongo_test::{Mongo, cursor};
    use mongodb::bson::{Document, doc};

    fn databases(real: &Mongo, demo: &Mongo, shared: bool) -> Databases {
        Databases {
            real: real.db.clone(), demo: demo.db.clone(), shared,
            changes: Default::default(), demo_changes: Default::default(),
            redis: myscoutee_base::common::redis::Client::new("127.0.0.1:0").unwrap(),
        }
    }

    #[tokio::test]
    async fn registers_showcase_routes_with_shared_login() {
        let mongo = Mongo::new(vec![
            cursor("deploymentConfigurations", vec![]),
            cursor("appSettings", vec![]),
        ]).await;
        let db = databases(&mongo, &mongo, true);
        let login = accounts::AccountLogin::start(&db).await.unwrap();
        let routes = domain::showcase::controller::sample_card::routes(std::sync::Arc::new(login));
        assert!(routes.has_routes());
        let reads = mongo.commands();
        assert_eq!(reads.len(), 2);
        assert_eq!(reads[0].get_str("find").unwrap(), "deploymentConfigurations");
        assert_eq!(reads[1].get_str("find").unwrap(), "appSettings");
    }

    fn index_replies() -> Vec<Document> {
        vec![
            doc! {"ok": 1},
            cursor("notificationRuleConfigs", vec![]),
            doc! {"ok": 1},
        ]
    }

    fn assert_indexes(commands: &[Document]) {
        assert_eq!(commands.len(), 3);
        assert_eq!(commands[0].get_str("createIndexes").unwrap(), "notificationRuleConfigs");
        assert_eq!(commands[1].get_str("listIndexes").unwrap(), "notificationRuleConfigs");
        assert_eq!(commands[2].get_str("createIndexes").unwrap(), "chatMessages");
        let indexes = commands[2].get_array("indexes").unwrap();
        assert_eq!(indexes.len(), 2);
        for name in ["media_attachments_url", "media_attachments_previewUrl"] {
            assert!(indexes.iter().any(|entry| {
                entry.as_document().and_then(|item| item.get_str("name").ok()) == Some(name)
            }));
        }
    }

    #[tokio::test]
    async fn indexes_each_distinct_database_once() {
        for shared in [true, false] {
            let real = Mongo::new(index_replies()).await;
            let demo = Mongo::new(if shared { vec![] } else { index_replies() }).await;
            let db = databases(&real, &demo, shared);
            initialize_database(&db).await.unwrap();
            assert_indexes(&real.commands());
            if shared {
                assert!(demo.commands().is_empty());
            } else {
                assert_indexes(&demo.commands());
            }
        }
    }

    #[tokio::test]
    async fn index_failure_stops_startup() {
        for fail_at in 0..6 {
            let mut replies = index_replies();
            replies.extend(index_replies());
            replies.truncate(fail_at);
            replies.push(doc! {"ok": 0, "code": 2, "errmsg": "index unavailable"});
            let demo = Mongo::new(replies.split_off(replies.len().min(3))).await;
            let real = Mongo::new(replies).await;
            let db = databases(&real, &demo, false);
            assert!(initialize_database(&db).await.is_err());
            assert_eq!(real.commands().len() + demo.commands().len(), fail_at + 1);
        }
    }
}
