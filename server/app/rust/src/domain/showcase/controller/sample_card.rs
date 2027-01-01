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

    #[tokio::test]
    async fn card_query_handler_requires_a_selected_member() {
        use crate::mongo_test::{Mongo, cursor};
        use mongodb::bson::doc;
        use myscoutee_base::domain::accounts::{AuthenticatedActor, Principal};

        let mongo = Mongo::new(vec![
            cursor("sampleCards", vec![doc! {"_id": "third", "title": "Third"}]),
            doc! {"ok": 0, "code": 2, "errmsg": "failed"},
        ]).await;
        let actor = |member: Option<&str>| Authenticated {
            db: mongo.db.clone(),
            principal: Principal {
                workspace: None,
                actor: AuthenticatedActor {
                    user_id: "account".into(), email: String::new(), authorities: vec![],
                    identity: None, account_credential: false,
                },
                user: member.map(|id| doc! {"userId": id}),
                session_id: "session".into(), provider: "demo".into(),
                admin: false, operator: false, verified: true,
            },
            optional: false, demo: true,
            redis: myscoutee_base::common::redis::Client::new("127.0.0.1:0").unwrap(),
        };
        let invalid = || Query(vec![("page".into(), "invalid".into())]);
        for member in [None, Some("  ")] {
            assert_eq!(cards(actor(member), invalid()).await.err(), Some(StatusCode::UNAUTHORIZED));
        }
        let member = || actor(Some("member"));
        assert_eq!(cards(member(), invalid()).await.err(), Some(StatusCode::BAD_REQUEST));
        let params = Query(vec![("page".into(), "1".into()), ("pageSize".into(), "2".into())]);
        let Json(page) = cards(member(), params).await.unwrap();
        assert_eq!(page.total, 3);
        assert_eq!(page.items[0].id, "third");
        assert_eq!(cards(member(), Query(vec![])).await.err(), Some(StatusCode::SERVICE_UNAVAILABLE));
        let reads = mongo.commands();
        assert_eq!(reads.len(), 2);
        assert_eq!(reads[0].get_i64("skip").unwrap(), 2);
        assert_eq!(reads[1].get_i64("limit").unwrap(), 12);
    }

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
