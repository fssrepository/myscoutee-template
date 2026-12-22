use crate::domain::showcase::dto::sample_card_dtos::{Card, Page};
use axum::http::StatusCode;
use futures_util::TryStreamExt;
use mongodb::{Database, bson::doc};

pub async fn query(db: &Database, page: i32, size: i32) -> Result<Page, StatusCode> {
    if !(0..=1000).contains(&page) || !(1..=50).contains(&size) {
        return Err(StatusCode::BAD_REQUEST);
    }
    let start = (page * size) as u64;
    let cards = db.collection::<Card>("sampleCards");
    let items: Vec<_> = cards
        .find(doc! {})
        .sort(doc! {"_id":1})
        .skip(start)
        .limit(i64::from(size))
        .await
        .map_err(|_| StatusCode::SERVICE_UNAVAILABLE)?
        .try_collect()
        .await
        .map_err(|_| StatusCode::SERVICE_UNAVAILABLE)?;
    let total =
        myscoutee_base::common::page_total(&cards, doc! {}, start, i64::from(size), items.len())
            .await
            .map_err(|_| StatusCode::SERVICE_UNAVAILABLE)?;
    Ok(Page { items, total })
}
