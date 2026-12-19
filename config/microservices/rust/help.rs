use myscoutee_base::{
    common::bootstrap::{Databases, Error},
    domain::help,
};

pub const DEFAULT_APK: i32 = 0;

pub async fn register(db: &Databases) -> Result<super::Assembly, Error> {
    Ok((
        help::transport::routes(
            db,
            help::Config {
                languages: &[("en", "English"), ("hu", "Magyar")],
                groups: &[],
                landing: &[],
            },
        )
        .await?,
        None,
    ))
}
