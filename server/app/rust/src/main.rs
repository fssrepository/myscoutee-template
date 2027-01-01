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
    start(Databases::open().await, bootstrap::run).await
}

async fn start(
    db: Result<Databases, Error>,
    serve: impl AsyncFnOnce(Databases, axum::Router, i32) -> Result<(), Error>,
) -> Result<(), Error> {
    let Ok(db) = db else {
        return Err("invalid database configuration".into());
    };
    let routes = application(&db).await?;
    serve(db, routes, 0).await
}

fn chat_presence(state: chat::controller::chats::ChatState) -> impl Fn(bool, &str, &str) -> bool {
    move |demo, chat, user| state.connected(demo, chat, user)
}

async fn application(db: &Databases) -> Result<axum::Router, Error> {
    initialize_database(db).await?;
    let (localized, labels) = localization::routes_with_caches(db)
        .await
        .map_err(|_| "cannot load localization")?;
    let documents = help::Config {
        languages: &[("en", "English"), ("hu", "Magyar")],
        groups: &[],
        landing: &[],
    };
    let login = std::sync::Arc::new(accounts::AccountLogin::start(db).await?);
    let registries = notifications::service::scheduled_jobs(db, false);
    let integration_config = Default::default();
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
    notifications::service::notification_outbox_worker::start(
        &registries,
        &login,
        std::sync::Arc::new(chat_presence(chat_state.clone())),
    );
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
        .merge(help::routes(db, documents))
        .merge(platform::routes(db, None))
        .merge(accounts::routes(db, None, labels));
    Ok(routes)
}

#[cfg(test)]
mod startup_tests {
    use super::*;
    use crate::mongo_test::{Mongo, cursor};
    use axum::{body::Body, http::{Request, StatusCode}};
    use futures_util::FutureExt;
    use mongodb::bson::{Document, doc};
    use tower::ServiceExt;

    fn databases(real: &Mongo, demo: &Mongo, shared: bool) -> Databases {
        Databases {
            real: real.db.clone(), demo: demo.db.clone(), shared,
            changes: Default::default(), demo_changes: Default::default(),
            redis: myscoutee_base::common::redis::Client::new("127.0.0.1:0").unwrap(),
        }
    }

    #[tokio::test]
    async fn outbox_treats_absent_chat_sessions_as_offline() {
        let mongo = Mongo::new(vec![
            cursor("deploymentConfigurations", vec![]),
            cursor("appSettings", vec![]),
        ]).await;
        let db = databases(&mongo, &mongo, true);
        let login = accounts::AccountLogin::start(&db).await.unwrap();
        let state = chat::controller::chats::ChatState::new(&login, Default::default());
        let connected = chat_presence(state);
        assert!(!connected(false, "chat", "user"));
        assert!(!connected(true, "chat", "user"));
        assert_eq!(mongo.commands().len(), 2);
    }

    fn startup_replies(demo: bool) -> Vec<Document> {
        let mut replies = index_replies();
        replies.push(cursor("i18n_bundles", vec![]));
        replies.push(cursor("i18n_messages", vec![]));
        if !demo {
            replies.push(cursor("deploymentConfigurations", vec![]));
        }
        replies.push(cursor("appSettings", vec![]));
        replies.push(doc! {"ok": 1});
        replies
    }

    async fn assert_routes(db: Databases, routes: axum::Router, apk: i32) -> Result<(), Error> {
        assert_eq!(apk, 0);
        assert_eq!(db.real.name(), "test");
        for (method, path, status) in [
            ("GET", "/showcase/cards", StatusCode::UNAUTHORIZED),
            ("POST", "/auth/me/realtime/long-poll", StatusCode::UNAUTHORIZED),
            ("GET", "/operator/updates", StatusCode::UNAUTHORIZED),
            ("GET", "/navigator/chat-access", StatusCode::UNAUTHORIZED),
            ("PUT", "/navigator/chat-access/peer", StatusCode::UNAUTHORIZED),
            ("GET", "/navigator/contacts", StatusCode::NOT_FOUND),
            ("GET", "/payment-methods", StatusCode::NOT_FOUND),
        ] {
            let req = Request::builder().method(method).uri(path).body(Body::empty()).unwrap();
            let response = routes.clone().oneshot(req).now_or_never()
                .expect("anonymous requests must not depend on external I/O").unwrap();
            assert_eq!(response.status(), status, "{method} {path}");
        }
        Err("mock server stopped".into())
    }

    async fn check_startup(shared: bool) {
        let real = Mongo::new(startup_replies(false)).await;
        let demo = Mongo::new(if shared { vec![] } else { startup_replies(true) }).await;
        let db = databases(&real, &demo, shared);
        let err = start(Ok(db), assert_routes).await.unwrap_err();
        assert_eq!(err.to_string(), "mock server stopped");
        for (mongo, demo_db) in [(&real, false), (&demo, true)] {
            let commands = mongo.commands();
            if demo_db && shared {
                assert!(commands.is_empty());
                continue;
            }
            assert_indexes(&commands[..3]);
            let reads: Vec<_> = commands.iter().filter_map(|cmd| cmd.get_str("find").ok()).collect();
            let mut expected = vec!["i18n_bundles", "i18n_messages"];
            if !demo_db {
                expected.push("deploymentConfigurations");
            }
            expected.push("appSettings");
            assert_eq!(reads, expected);
            assert_eq!(commands.last().unwrap().get_str("createIndexes").unwrap(), "mediaDeletions");
        }
    }

    #[tokio::test]
    async fn registers_routes_for_shared_database() {
        check_startup(true).await;
    }

    #[tokio::test]
    async fn registers_routes_for_separate_databases() {
        check_startup(false).await;
    }

    #[tokio::test]
    async fn startup_rejects_missing_translations_and_media_indexes() {
        for failure in [3, 4, 7] {
            let mut replies = startup_replies(false);
            replies.truncate(failure);
            replies.push(doc! {"ok": 0, "code": 2, "errmsg": "unavailable"});
            let real = Mongo::new(replies).await;
            let db = databases(&real, &real, true);
            let err = start(Ok(db), assert_routes).await.unwrap_err().to_string();
            assert!(err.contains(if failure == 7 { "unavailable" } else { "cannot load localization" }), "{err}");
            assert_eq!(real.commands().len(), failure + 1);
        }
    }

    #[test]
    fn rejects_invalid_startup_configuration() {
        // Keep process-wide configuration isolated from concurrent tests.
        let key = "TEMPLATE_STARTUP_CASE";
        if let Ok(case) = std::env::var(key) {
            if case == "database" {
                assert_eq!(main().unwrap_err().to_string(), "invalid database configuration");
                return;
            }
            tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap().block_on(async {
                let mut replies = startup_replies(false);
                if case == "session" {
                    replies.truncate(5);
                }
                let mongo = Mongo::new(replies).await;
                let db = databases(&mongo, &mongo, true);
                let error = start(Ok(db), assert_routes).await.unwrap_err();
                let expected = if case == "session" { "invalid max-active-sessions" } else { "invalid update timeout" };
                assert_eq!(error.to_string(), expected);
                mongo.commands();
            });
            return;
        }
        for (case, name, value) in [
            ("database", "SPRING_MONGODB_URI", "invalid://"),
            ("session", "AUTH_MAX_ACTIVE_SESSIONS", "0"),
            ("timeout", "OPERATOR_UPDATE_DOWNLOAD_TIMEOUT", "0s"),
        ] {
            let result = std::process::Command::new(std::env::current_exe().unwrap())
                .args(["--exact", "startup_tests::rejects_invalid_startup_configuration"])
                .env(key, case).env(name, value).output().unwrap();
            assert!(result.status.success(), "{}", String::from_utf8_lossy(&result.stdout));
        }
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
