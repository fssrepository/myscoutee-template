use crate::domain::showcase::{dto::sample_card_dtos::Page, service::sample_card};
use axum::{Json, Router, extract::Query, http::StatusCode, routing::get};
use myscoutee_base::domain::accounts::{AccountLogin, auth::Authenticated};
use std::sync::Arc;

fn pagination(selected: Option<&str>, params: &[(String, String)]) -> Result<(i32, i32), StatusCode> {
    selected.ok_or(StatusCode::UNAUTHORIZED)?;
    let number = |name: &str, fallback| {
        match params.iter().find(|(key, _)| key == name).map(|(_, v)| v.trim()) {
            None | Some("") => Ok(fallback),
            Some(value) => value.parse::<i32>().map_err(|_| StatusCode::BAD_REQUEST),
        }
    };
    Ok((number("page", 0)?, number("pageSize", 12)?))
}

pub fn routes(login: Arc<AccountLogin>) -> Router {
    Router::new()
        .route("/showcase/cards", get(cards))
        .with_state(login)
}

async fn cards(
    a: Authenticated,
    Query(params): Query<Vec<(String, String)>>,
) -> Result<Json<Page>, StatusCode> {
    let (page, size) = pagination(a.selected_id(), &params)?;
    sample_card::query(&a.db, page, size).await.map(Json)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn card_query_parameters() {
        let read = |selected, query: &str| {
            let uri = format!("/showcase/cards?{query}").parse().unwrap();
            let Query(params) = Query::<Vec<(String, String)>>::try_from_uri(&uri).unwrap();
            pagination(selected, &params)
        };
        let member = Some("member");
        assert_eq!(read(None, "page=bad"), Err(StatusCode::UNAUTHORIZED));
        for query in ["", "page=%20&pageSize=%20", "other=x"] {
            assert_eq!(read(member, query), Ok((0, 12)));
        }
        assert_eq!(read(member, "page=1&pageSize=2&page=4"), Ok((1, 2)));
        assert_eq!(read(member, "page=%201000&pageSize=50"), Ok((1000, 50)));
        for query in ["page=1.5", "pageSize=4294967297", "page=invalid"] {
            assert_eq!(read(member, query), Err(StatusCode::BAD_REQUEST));
        }
    }
}
