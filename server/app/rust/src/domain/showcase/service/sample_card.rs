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
    #[tokio::test]
    async fn card_query_reads_only_the_requested_page() {
        use crate::mongo_test::{Mongo, cursor};
        use serde_json::json;

        let row = doc! {"_id": "a", "title": " Third ", "description": null, "private": true};
        let batch = |rows| cursor("sampleCards", rows);
        let count = |n: i64| batch(vec![doc! {"n": n}]);
        let failed = doc! {"ok": 0, "code": 2, "errmsg": "read failed"};
        for (page, size, replies, expected) in [
            (0, 12, vec![batch(vec![])], Some((0, 0))),
            (1, 2, vec![batch(vec![row.clone()])], Some((1, 3))),
            (1, 1, vec![batch(vec![row.clone()]), count(10)], Some((1, 10))),
            (1000, 50, vec![batch(vec![]), count(7)], Some((0, 7))),
            (1, 2, vec![failed.clone()], None),
            (1, 1, vec![batch(vec![row.clone()]), failed], None),
            (0, 2, vec![batch(vec![doc! {"_id":"a", "title":{}}])], None),
        ] {
            let reads = replies.len();
            let mongo = Mongo::new(replies).await;
            let response = query(&mongo.db, page, size).await;
            let commands = mongo.commands();
            assert_eq!(commands.len(), reads);
            let find = &commands[0];
            assert_eq!(find.get_str("find").unwrap(), "sampleCards");
            assert_eq!(find.get_document("sort").unwrap(), &doc! {"_id": 1});
            assert_eq!(find.get_i64("skip").unwrap_or(0), i64::from(page * size));
            assert_eq!(find.get_i64("limit").unwrap(), i64::from(size));
            if reads == 2 {
                assert_eq!(commands[1].get_str("aggregate").unwrap(), "sampleCards");
            }
            if let Some((length, total)) = expected {
                let page = response.unwrap();
                assert_eq!(page.total, total);
                assert_eq!(page.items.len(), length);
                if length > 0 {
                    assert_eq!(json!(page.items[0]), json!({
                        "id": "a", "title": " Third ", "description": null,
                        "imageUrl": null, "palette": null, "dateIso": null, "endDateIso": null
                    }));
                }
            } else {
                assert_eq!(response.err(), Some(StatusCode::SERVICE_UNAVAILABLE));
            }
        }
    }
}
