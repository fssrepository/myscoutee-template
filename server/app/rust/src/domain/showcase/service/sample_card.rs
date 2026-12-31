use crate::domain::showcase::dto::sample_card_dtos::{Card, Page};
use axum::http::StatusCode;
use futures_util::TryStreamExt;
use mongodb::{Database, bson::doc};

fn page_offset(page: i32, size: i32) -> Result<u64, StatusCode> {
    if !(0..=1000).contains(&page) || !(1..=50).contains(&size) {
        return Err(StatusCode::BAD_REQUEST);
    }
    Ok((page * size) as u64)
}

pub async fn query(db: &Database, page: i32, size: i32) -> Result<Page, StatusCode> {
    let start = page_offset(page, size)?;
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn card_query_bounds() {
        for (page, size) in [(-1, 12), (1001, 12), (0, 0), (0, 51)] {
            assert_eq!(page_offset(page, size), Err(StatusCode::BAD_REQUEST));
        }
        assert_eq!(page_offset(0, 1), Ok(0));
        assert_eq!(page_offset(1000, 50), Ok(50000));
    }
}
