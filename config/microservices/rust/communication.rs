use myscoutee_base::{
    common::bootstrap::{Databases, Error},
    domain::{accounts, chat, email, localization, notifications},
};
use std::sync::Arc;

pub const DEFAULT_APK: i32 = 0;

pub async fn register(db: &Databases) -> Result<super::Assembly, Error> {
    notifications::config::ensure_rules(&db.real).await?;
    chat::config::ensure_media_indexes(&db.real).await?;
    if !db.shared {
        notifications::config::ensure_rules(&db.demo).await?;
        chat::config::ensure_media_indexes(&db.demo).await?;
    }
    let login = Arc::new(accounts::AccountLogin::start(db).await?);
    let (localized, labels) = localization::routes_with_caches(db).await?;
    let chat_state = chat::controller::chats::ChatState::new(&login, Default::default());
    let connected = chat_state.clone();
    notifications::service::notification_outbox_worker::start(
        &notifications::service::scheduled_jobs(db, false),
        &login,
        Arc::new(move |demo, chat, user| connected.connected(demo, chat, user)),
    );
    let app = localized
        .merge(email::controller::routes(login.clone(), labels))
        .merge(chat::transport::chat_privacy::routes(db)?)
        .merge(notifications::transport::notification_privacy::routes(db)?)
        .merge(chat::controller::chat_devices::routes(login.clone()))
        .merge(chat::controller::chats::routes(login.clone(), chat_state))
        .merge(notifications::controller::user_notifications::remote_routes(login, false)?);
    Ok((app, None))
}
