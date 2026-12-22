use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Card {
    #[serde(
        rename(deserialize = "_id"),
        deserialize_with = "myscoutee_base::common::mongo_id::deserialize"
    )]
    pub id: String,
    pub title: Option<String>,
    pub description: Option<String>,
    pub image_url: Option<String>,
    pub palette: Option<String>,
    pub date_iso: Option<String>,
    pub end_date_iso: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Page {
    pub items: Vec<Card>,
    pub total: u64,
}
