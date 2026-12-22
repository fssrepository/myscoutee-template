use crate::domain::showcase::{dto::sample_card_dtos::Page, service::sample_card};
use axum::{Json, Router, extract::Query, http::StatusCode, routing::get};
use myscoutee_base::domain::accounts::{AccountLogin, auth::Authenticated};
use serde::Deserialize;
use std::sync::Arc;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CardQuery {
    page: Option<i32>,
    page_size: Option<i32>,
}

pub fn routes(login: Arc<AccountLogin>) -> Router {
    Router::new()
        .route("/showcase/cards", get(cards))
        .with_state(login)
}

async fn cards(a: Authenticated, Query(q): Query<CardQuery>) -> Result<Json<Page>, StatusCode> {
    a.selected_id().ok_or(StatusCode::UNAUTHORIZED)?;
    sample_card::query(&a.db, q.page.unwrap_or(0), q.page_size.unwrap_or(12))
        .await
        .map(Json)
}
