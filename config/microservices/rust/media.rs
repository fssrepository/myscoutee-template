use myscoutee_base::{
    common::bootstrap::{Databases, Error},
    domain::{accounts, chat, media, notifications},
};
use std::sync::Arc;

pub const DEFAULT_APK: i32 = 0;

pub async fn register(db: &Databases) -> Result<super::Assembly, Error> {
    let login = Arc::new(accounts::AccountLogin::start(db).await?);
    let state = chat::controller::chats::ChatState::client(&login, Default::default());
    let store = media::S3Store::from_env()?.map(Arc::new);
    media::service::start_deletion_workers(
        &notifications::service::scheduled_jobs(db, false),
        store.clone(),
        false,
    )
    .await?;
    Ok((media::controller::routes(login, state, None, store), None))
}
