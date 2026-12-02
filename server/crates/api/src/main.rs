//! HTTP API (spec §4.1): auth, the economy service (inventory, album, market,
//! daily gift) and internal endpoints for zone servers. Postgres-backed;
//! migrations in `server/migrations` run on startup.

use axum::Router;
use axum::serve::ListenerExt;
use commons_api::economy::Catalog;
use commons_api::{
    AppState, auth, bottles, devtools, economy, goods, gov, internal, library, loans, mall, pets,
    play, prizes, reading, store, town, vehicles, welcome,
};
use commons_common::{config, telemetry};
use std::sync::Arc;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let prom = telemetry::init("api");
    let bind = config::env_str("API_BIND", "0.0.0.0:8080");
    let db_url = config::env_str(
        "DATABASE_URL",
        "postgres://commons:commons@localhost:5432/commons",
    );
    let db = commons_api::connect(&db_url, config::env_or("DATABASE_POOL", 20)).await?;
    let catalog = Arc::new(Catalog::load(&db).await?);
    tracing::info!(items = catalog.items.len(), "catalogue loaded");

    let mailer = commons_api::mail::Mailer::from_env()?;
    match &mailer {
        Some(m) => match m.check().await {
            Ok(()) => tracing::info!("mailer ready"),
            Err(e) => {
                tracing::error!(error = %e, "mailer check failed; sign-in emails may not arrive")
            }
        },
        None if !config::dev_mode() => {
            tracing::error!("SMTP_URL is not set: nobody can sign in outside dev mode")
        }
        None => {}
    }
    let state = Arc::new(AppState {
        secret: config::secret(),
        dev: config::dev_mode(),
        client_url: config::env_str("COMMONS_CLIENT_URL", "http://localhost:5173"),
        store: store::Store::new(db.clone()),
        db,
        catalog,
        stage_ms: config::growth_stage_ms(),
        mailer,
    });
    if state.dev {
        tracing::warn!(
            "dev mode: magic links are returned in responses and /auth/dev-login is enabled"
        );
    }

    gov::spawn_ticker(state.db.clone());
    commons_api::stocking::spawn(state.db.clone());
    commons_api::fridge::spawn_sweep(state.clone());
    let app = Router::new()
        .nest(
            "/api",
            auth::routes()
                .merge(economy::routes())
                .merge(town::routes())
                .merge(play::routes())
                .merge(gov::routes())
                .merge(welcome::routes())
                .merge(bottles::routes())
                .merge(mall::routes())
                .merge(commons_api::homelife::routes())
                .merge(commons_api::leaderboards::routes())
                .merge(commons_api::fishquest::routes())
                .merge(commons_api::fridge::routes())
                .merge(commons_api::daily::routes())
                .merge(commons_api::dailycrate::routes())
                .merge(commons_api::labyrinth::routes())
                .merge(pets::routes())
                .merge(commons_api::scuba::routes())
                .merge(vehicles::routes())
                .merge(goods::routes())
                .merge(prizes::routes())
                .merge(library::routes())
                .merge(reading::routes())
                .merge(loans::routes())
                .merge(devtools::routes()),
        )
        .nest("/internal", internal::routes())
        .with_state(state)
        .merge(telemetry::routes(prom));
    // (Small messages go out at once, not held back to be sent together.)
    let listener = tokio::net::TcpListener::bind(&bind).await?.tap_io(|tcp| {
        let _ = tcp.set_nodelay(true);
    });
    tracing::info!(%bind, "api listening");
    axum::serve(listener, app).await?;
    Ok(())
}
