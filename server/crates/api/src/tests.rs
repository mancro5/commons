//! Integration tests against a real Postgres (`TEST_DATABASE_URL`, default
//! the local `commons_test` database). Skipped with a note when unreachable.

use crate::economy::{Catalog, EconError, Op, WELCOME, apply, apply_tx};
use crate::{AppState, internal, store};
use axum::body::Body;
use axum::http::{Request, StatusCode};
use commons_common::token::{self, ServiceClaims};
use sqlx::PgPool;
use std::sync::Arc;
use tower::ServiceExt;
use uuid::Uuid;

async fn db() -> Option<PgPool> {
    let url = std::env::var("TEST_DATABASE_URL")
        .unwrap_or_else(|_| "postgres://commons:commons@localhost:5432/commons_test".into());
    let pool = match PgPool::connect(&url).await {
        Ok(p) => p,
        Err(e) => {
            eprintln!("skipping database test: {e}");
            return None;
        }
    };
    sqlx::migrate!("../../migrations")
        .run(&pool)
        .await
        .expect("migrations");
    Some(pool)
}

async fn state(db: PgPool, stage_ms: i64) -> Arc<AppState> {
    let catalog = Arc::new(Catalog::load(&db).await.unwrap());
    Arc::new(AppState {
        secret: b"test-secret".to_vec(),
        dev: true,
        client_url: String::new(),
        store: store::Store::new(db.clone()),
        db,
        catalog,
        stage_ms,
        mailer: None,
    })
}

/// A fresh player with the welcome package.
async fn player(state: &AppState) -> Uuid {
    let name = format!("t{}", &Uuid::new_v4().simple().to_string()[..12]);
    let catalog = state.catalog.clone();
    let p = state
        .store
        .create_player(
            &format!("{name}@test.local"),
            &name,
            1990,
            7,
            move |conn, id| {
                Box::pin(async move {
                    let ops: Vec<Op> = WELCOME
                        .iter()
                        .map(|&(item, delta)| Op { item, delta })
                        .collect();
                    apply(
                        conn,
                        &catalog,
                        id,
                        &ops,
                        "welcome",
                        &format!("welcome:{id}"),
                    )
                    .await?;
                    Ok(())
                })
            },
        )
        .await
        .unwrap()
        .unwrap();
    Uuid::parse_str(&p.id).unwrap()
}

async fn ledger_rows(db: &PgPool, key: &str) -> i64 {
    sqlx::query_scalar("SELECT count(*) FROM economy_ledger WHERE idempotency_key LIKE $1")
        .bind(format!("{key}#%"))
        .fetch_one(db)
        .await
        .unwrap()
}

#[tokio::test]
async fn trades_are_idempotent_and_atomic() {
    let Some(db) = db().await else { return };
    let s = state(db.clone(), 1000).await;
    let p = player(&s).await;
    let buy_chair = [
        Op {
            item: 1,
            delta: -60,
        },
        Op {
            item: 400,
            delta: 1,
        },
    ];

    let first = apply_tx(
        &s.db,
        &s.catalog,
        p,
        &buy_chair,
        "test",
        &format!("t:{p}:a"),
    )
    .await
    .unwrap();
    assert!(!first.duplicate);
    assert_eq!(first.totals, vec![(1, 40), (400, 1)]);
    let again = apply_tx(
        &s.db,
        &s.catalog,
        p,
        &buy_chair,
        "test",
        &format!("t:{p}:a"),
    )
    .await
    .unwrap();
    assert!(again.duplicate);
    assert_eq!(
        again.totals,
        vec![(1, 40), (400, 1)],
        "a retry changes nothing"
    );

    // 40 coins can't buy another chair; nothing of the attempt remains.
    let poor = apply_tx(
        &s.db,
        &s.catalog,
        p,
        &buy_chair,
        "test",
        &format!("t:{p}:b"),
    )
    .await;
    assert!(matches!(poor, Err(EconError::Insufficient(1))));
    assert_eq!(ledger_rows(&db, &format!("t:{p}:b")).await, 0);

    // Album: first catch is "first", the second isn't.
    let c1 = apply_tx(
        &s.db,
        &s.catalog,
        p,
        &[Op {
            item: 105,
            delta: 1,
        }],
        "test",
        &format!("t:{p}:c"),
    )
    .await
    .unwrap();
    let c2 = apply_tx(
        &s.db,
        &s.catalog,
        p,
        &[Op {
            item: 105,
            delta: 1,
        }],
        "test",
        &format!("t:{p}:d"),
    )
    .await
    .unwrap();
    assert_eq!((c1.firsts, c2.firsts), (vec![105], vec![]));
}

#[tokio::test]
async fn concurrent_duplicates_grant_once() {
    let Some(db) = db().await else { return };
    let s = state(db.clone(), 1000).await;
    let p = player(&s).await;
    let key = format!("t:{p}:race");
    let tasks: Vec<_> = (0..8)
        .map(|_| {
            let (s, key) = (s.clone(), key.clone());
            tokio::spawn(async move {
                apply_tx(
                    &s.db,
                    &s.catalog,
                    p,
                    &[Op { item: 1, delta: 10 }],
                    "test",
                    &key,
                )
                .await
            })
        })
        .collect();
    let mut fresh = 0;
    for t in tasks {
        if !t.await.unwrap().unwrap().duplicate {
            fresh += 1;
        }
    }
    assert_eq!(fresh, 1);
    let coins: i32 =
        sqlx::query_scalar("SELECT qty FROM inventory WHERE player_id = $1 AND item_id = 1")
            .bind(p)
            .fetch_one(&db)
            .await
            .unwrap();
    assert_eq!(coins, 110);
}

async fn call(
    s: &Arc<AppState>,
    path: &str,
    body: serde_json::Value,
) -> (StatusCode, serde_json::Value) {
    let auth = token::sign(&s.secret, &ServiceClaims { svc: "test".into() }, 60);
    let req = Request::post(path)
        .header("content-type", "application/json")
        .header("authorization", format!("Bearer {auth}"))
        .body(Body::from(body.to_string()))
        .unwrap();
    let resp = internal::routes()
        .with_state(s.clone())
        .oneshot(req)
        .await
        .unwrap();
    let status = resp.status();
    let bytes = axum::body::to_bytes(resp.into_body(), 1 << 20)
        .await
        .unwrap();
    (
        status,
        serde_json::from_slice(&bytes).unwrap_or(serde_json::Value::Null),
    )
}

#[tokio::test]
async fn garden_plant_water_harvest() {
    let Some(db) = db().await else { return };
    let s = state(db.clone(), 20).await; // 20 ms per stage
    let p = player(&s).await;
    let space = format!("test:{p}");
    let plot = |extra: serde_json::Value| {
        let mut v = serde_json::json!({ "space": space, "x": 1, "y": 1, "player": p.to_string() });
        v.as_object_mut()
            .unwrap()
            .extend(extra.as_object().unwrap().clone());
        v
    };

    let (st, r) = call(
        &s,
        "/plots/plant",
        plot(serde_json::json!({ "seed": 200, "key": format!("{p}:plant") })),
    )
    .await;
    assert_eq!(st, StatusCode::OK, "{r}");
    assert_eq!(
        r["applied"]["totals"][0],
        serde_json::json!([200, 2]),
        "one of three seeds used"
    );
    let (st, _) = call(
        &s,
        "/plots/plant",
        plot(serde_json::json!({ "seed": 200, "key": format!("{p}:plant2") })),
    )
    .await;
    assert_eq!(st, StatusCode::CONFLICT, "plot is occupied");

    let (st, _) = call(
        &s,
        "/plots/harvest",
        plot(serde_json::json!({ "key": format!("{p}:h0") })),
    )
    .await;
    assert_eq!(st, StatusCode::CONFLICT, "not ripe yet");
    // Three stages, each needing water.
    for _ in 0..3 {
        let (st, r) = call(&s, "/plots/water", plot(serde_json::json!({}))).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        tokio::time::sleep(std::time::Duration::from_millis(40)).await;
    }
    let key = format!("{p}:h1");
    let (st, r) = call(
        &s,
        "/plots/harvest",
        plot(serde_json::json!({ "key": key })),
    )
    .await;
    assert_eq!(st, StatusCode::OK, "{r}");
    let tulips = r["applied"]["added"][0].clone();
    assert_eq!(tulips[0], 300);
    assert!((2..=3).contains(&tulips[1].as_i64().unwrap()));
    assert_eq!(r["applied"]["firsts"][0], 300, "a new album entry");
    let (st, r) = call(
        &s,
        "/plots/harvest",
        plot(serde_json::json!({ "key": key })),
    )
    .await;
    assert_eq!(
        (st, r["applied"]["duplicate"].clone()),
        (StatusCode::OK, serde_json::json!(true))
    );
}

#[tokio::test]
async fn home_place_and_pickup() {
    let Some(db) = db().await else { return };
    let s = state(db.clone(), 1000).await;
    let p = player(&s).await;
    let owner = p.to_string();
    let (st, r) = call(&s, "/home/place", serde_json::json!({ "owner": owner, "item": 400, "x": 3, "y": 3, "key": format!("{p}:p0") })).await;
    assert_eq!(
        (st, r["error"].as_str()),
        (StatusCode::CONFLICT, Some("no_home"))
    );
    // A Cottage (on a made-up plot, so real houses aren't used up).
    sqlx::query("INSERT INTO leases (kind, plot, player_id, tier, paid_until) VALUES ('home', $1, $2, 1, now() + interval '7 days')")
        .bind(format!("test:{p}"))
        .bind(p)
        .execute(&s.db)
        .await
        .unwrap();
    let (st, _) = call(&s, "/home/place", serde_json::json!({ "owner": owner, "item": 400, "x": 3, "y": 3, "key": format!("{p}:p0b") })).await;
    assert_eq!(st, StatusCode::CONFLICT, "no chair owned yet");
    apply_tx(
        &s.db,
        &s.catalog,
        p,
        &[Op {
            item: 400,
            delta: 1,
        }],
        "test",
        &format!("{p}:give"),
    )
    .await
    .unwrap();
    let (st, r) = call(&s, "/home/place", serde_json::json!({ "owner": owner, "item": 400, "x": 3, "y": 3, "key": format!("{p}:p1") })).await;
    assert_eq!(st, StatusCode::OK, "{r}");
    assert_eq!(r["totals"][0], serde_json::json!([400, 0]));
    let (st, r) = call(
        &s,
        "/home/pickup",
        serde_json::json!({ "owner": owner, "x": 3, "y": 3, "key": format!("{p}:u1") }),
    )
    .await;
    assert_eq!(st, StatusCode::OK, "{r}");
    assert_eq!(r["totals"][0], serde_json::json!([400, 1]));
    // A Cottage holds a hundred pieces.
    for i in 0..100 {
        sqlx::query("INSERT INTO home_objects (owner_id, x, y, item_id) VALUES ($1, $2, 9, 400)")
            .bind(p)
            .bind(i as i16)
            .execute(&s.db)
            .await
            .unwrap();
    }
    let (st, r) = call(&s, "/home/place", serde_json::json!({ "owner": owner, "item": 400, "x": 3, "y": 3, "key": format!("{p}:p2") })).await;
    assert_eq!(
        (st, r["error"].as_str()),
        (StatusCode::CONFLICT, Some("home_full"))
    );
    sqlx::query("DELETE FROM leases WHERE player_id = $1")
        .bind(p)
        .execute(&s.db)
        .await
        .unwrap();
}

#[tokio::test]
async fn fish_go_in_a_tank_and_back_out() {
    let Some(db) = db().await else { return };
    let s = state(db.clone(), 1000).await;
    let p = player(&s).await;
    let owner = p.to_string();
    sqlx::query("INSERT INTO leases (kind, plot, player_id, tier, paid_until) VALUES ('home', $1, $2, 1, now() + interval '7 days')")
        .bind(format!("test:{p}"))
        .bind(p)
        .execute(&s.db)
        .await
        .unwrap();
    // A round fish bowl (it holds three), and four fish.
    apply_tx(
        &s.db,
        &s.catalog,
        p,
        &[
            Op {
                item: 444,
                delta: 1,
            },
            Op {
                item: 100,
                delta: 4,
            },
        ],
        "test",
        &format!("{p}:give"),
    )
    .await
    .unwrap();
    let (st, r) = call(&s, "/home/place", serde_json::json!({ "owner": owner, "item": 444, "x": 2, "y": 2, "key": format!("{p}:bowl") })).await;
    assert_eq!(st, StatusCode::OK, "{r}");
    for i in 0..3 {
        let (st, r) = call(&s, "/home/tank/put", serde_json::json!({ "owner": owner, "x": 2, "y": 2, "fish": 100, "key": format!("{p}:in{i}") })).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        assert_eq!(r["fish"].as_array().unwrap().len(), i + 1);
    }
    let (st, r) = call(&s, "/home/tank/put", serde_json::json!({ "owner": owner, "x": 2, "y": 2, "fish": 100, "key": format!("{p}:in3") })).await;
    assert_eq!(
        (st, r["error"].as_str()),
        (StatusCode::CONFLICT, Some("tank_full"))
    );
    // Not picked up with fish in it.
    let (st, r) = call(
        &s,
        "/home/pickup",
        serde_json::json!({ "owner": owner, "x": 2, "y": 2, "key": format!("{p}:up") }),
    )
    .await;
    assert_eq!(
        (st, r["error"].as_str()),
        (StatusCode::CONFLICT, Some("tank_full"))
    );
    let (st, r) = call(&s, "/home/tank/take", serde_json::json!({ "owner": owner, "x": 2, "y": 2, "index": 0, "key": format!("{p}:out") })).await;
    assert_eq!(st, StatusCode::OK, "{r}");
    assert_eq!(r["fish"], serde_json::json!([100, 100]));
    assert_eq!(r["applied"]["totals"][0], serde_json::json!([100, 2]));
    let fish: Vec<i32> =
        sqlx::query_scalar("SELECT fish FROM home_objects WHERE owner_id = $1 AND x = 2 AND y = 2")
            .bind(p)
            .fetch_one(&s.db)
            .await
            .unwrap();
    assert_eq!(fish, vec![100, 100]);
    sqlx::query("DELETE FROM leases WHERE player_id = $1")
        .bind(p)
        .execute(&s.db)
        .await
        .unwrap();
}

// ---- town life ------------------------------------------------------------------

mod town_life {
    use super::*;
    use crate::town::{self, STREET_AUTHORS};
    use axum::Router;
    use serde_json::{Value, json};

    fn app(s: Arc<AppState>) -> Router {
        Router::new().nest("/api", town::routes()).with_state(s)
    }

    pub(super) fn bearer_for(s: &AppState, id: Uuid, name: &str) -> String {
        let claims = token::AccessClaims {
            sub: id.to_string(),
            name: name.into(),
            look: 1,
            style: 0,
            tier: token::TrustTier::Newcomer,
            minor: false,
            muted_until: 0,
        };
        format!(
            "Bearer {}",
            token::sign(&s.secret, &claims, token::ACCESS_TTL_SECS)
        )
    }

    pub(super) async fn call(
        app: &Router,
        auth: &str,
        method: &str,
        uri: &str,
        body: Value,
    ) -> (StatusCode, Value) {
        let req = Request::builder()
            .method(method)
            .uri(uri)
            .header("authorization", auth)
            .header("content-type", "application/json")
            .body(if method == "GET" {
                Body::empty()
            } else {
                Body::from(body.to_string())
            })
            .unwrap();
        let res = app.clone().oneshot(req).await.unwrap();
        let status = res.status();
        let bytes = axum::body::to_bytes(res.into_body(), 1 << 20)
            .await
            .unwrap();
        (
            status,
            serde_json::from_slice(&bytes).unwrap_or(Value::Null),
        )
    }

    #[test]
    fn hashtags_are_normalised_and_capped() {
        assert_eq!(
            town::hashtags("Ride on Sunday? #Cycling #gravel, #cycling #x #mtb-trails #four"),
            vec!["cycling", "gravel", "mtb-trails"]
        );
        assert!(town::hashtags("no tags # here").is_empty());
        assert_eq!(
            town::clean_post("  hello\n\n  park  ").as_deref(),
            Some("hello park")
        );
        assert_eq!(town::clean_post("   "), None);
    }

    #[tokio::test]
    async fn quarters_boards_and_streets() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let app = app(s.clone());
        let p = player(&s).await;
        let me = bearer_for(&s, p, "Ada");

        // Join two quarters at once; leave one.
        for q in ["sports", "art"] {
            let uri = format!("/api/town/quarters/{q}/join");
            let (st, _) = call(&app, &me, "POST", &uri, json!({})).await;
            assert_eq!(st, StatusCode::OK);
        }
        call(&app, &me, "POST", "/api/town/quarters/art/leave", json!({})).await;
        let (_, qs) = call(&app, &me, "GET", "/api/town/quarters", Value::Null).await;
        let joined: Vec<&str> = qs
            .as_array()
            .unwrap()
            .iter()
            .filter(|q| q["joined"] == true)
            .map(|q| q["slug"].as_str().unwrap())
            .collect();
        assert_eq!(joined, vec!["sports"]);
        let (st, _) = call(&app, &me, "POST", "/api/town/quarters/nope/join", json!({})).await;
        assert_eq!(st, StatusCode::NOT_FOUND);

        // Posting picks up tags and joins the quarter; posting again at once
        // is too soon.
        let tag = format!("t{}", &Uuid::new_v4().simple().to_string()[..8]);
        let board = "/api/town/quarters/music/board";
        // Earlier runs' tags would crowd the top eight (test database only).
        sqlx::query("UPDATE board_posts SET hidden = true WHERE quarter = 'music'")
            .execute(&db)
            .await
            .unwrap();
        let (st, r) = call(
            &app,
            &me,
            "POST",
            board,
            json!({ "body": format!("open mic tonight? #{tag}") }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        assert_eq!(r["tags"], json!([tag]));
        let (st, _) = call(&app, &me, "POST", board, json!({ "body": "again" })).await;
        assert_eq!(st, StatusCode::TOO_MANY_REQUESTS);

        // Enough different people using the tag: a street is forming.
        for i in 1..STREET_AUTHORS {
            let other = player(&s).await;
            let auth = bearer_for(&s, other, &format!("P{i}"));
            let (st, _) = call(
                &app,
                &auth,
                "POST",
                board,
                json!({ "body": format!("me too #{tag}") }),
            )
            .await;
            assert_eq!(st, StatusCode::OK);
        }
        let (_, b) = call(&app, &me, "GET", &format!("{board}?tag={tag}"), Value::Null).await;
        assert_eq!(b["posts"].as_array().unwrap().len() as i64, STREET_AUTHORS);
        let t = b["tags"]
            .as_array()
            .unwrap()
            .iter()
            .find(|t| t["tag"] == tag.as_str())
            .unwrap();
        assert_eq!(t["authors"], STREET_AUTHORS);
        assert_eq!(t["forming"], true);
    }

    #[tokio::test]
    async fn donations_fill_a_goal_exactly_once() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let p = player(&s).await; // 100 coins
        let key = format!("test_{}", Uuid::new_v4().simple());
        let goal: i32 = sqlx::query_scalar(
            "INSERT INTO town_goals (key, title, blurb, target, seq)
             VALUES ($1, 'Test', 'Test', 50, (SELECT coalesce(max(seq), 0) + 100 FROM town_goals)) RETURNING id",
        )
        .bind(&key)
        .fetch_one(&db)
        .await
        .unwrap();

        let d = town::donate_to(&s, goal, p, 30, "a").await.unwrap();
        assert_eq!(
            d,
            town::Donated {
                accepted: 30,
                completed: false
            }
        );
        // A retry of the same press changes nothing.
        let again = town::donate_to(&s, goal, p, 30, "a").await.unwrap();
        assert_eq!(again.accepted, 0);
        // Only the 20 still needed are taken, and the goal completes.
        let d = town::donate_to(&s, goal, p, 40, "b").await.unwrap();
        assert_eq!(
            d,
            town::Donated {
                accepted: 20,
                completed: true
            }
        );
        let mut conn = db.acquire().await.unwrap();
        let coins = crate::economy::totals(&mut conn, p, &[1]).await.unwrap();
        assert_eq!(coins, vec![(1, 50)]);
        assert!(
            town::donate_to(&s, goal, p, 5, "c").await.is_err(),
            "a reached goal takes nothing"
        );
        sqlx::query("DELETE FROM town_goals WHERE id = $1")
            .bind(goal)
            .execute(&db)
            .await
            .unwrap();
    }

    #[tokio::test]
    async fn daily_requests_are_stable_and_done_once() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let a = town::requests_for(&s.catalog, "2026-10-12");
        assert_eq!(a.len(), town::REQUESTS_PER_DAY);
        assert_eq!(
            a,
            town::requests_for(&s.catalog, "2026-10-12"),
            "same day, same requests"
        );
        assert_ne!(a, town::requests_for(&s.catalog, "2026-10-13"));
        let mut items: Vec<i32> = a.iter().map(|r| r.item).collect();
        items.sort();
        items.dedup();
        assert_eq!(items.len(), a.len(), "no repeats within a day");

        // Delivering: without the goods it fails; with them it pays, once.
        let app = app(s.clone());
        let p = player(&s).await;
        let me = bearer_for(&s, p, "Bo");
        let (_, list) = call(&app, &me, "GET", "/api/town/requests", Value::Null).await;
        let r = list["requests"][0].clone();
        assert_eq!(r["done"], false);
        let deliver = "/api/town/requests/0/deliver";
        let (st, _) = call(&app, &me, "POST", deliver, json!({})).await;
        assert_eq!(st, StatusCode::CONFLICT, "nothing to deliver yet");
        let item = r["item"].as_i64().unwrap() as i32;
        let qty = r["qty"].as_i64().unwrap() as i32;
        apply_tx(
            &s.db,
            &s.catalog,
            p,
            &[Op { item, delta: qty }],
            "test",
            &format!("t:{p}:goods"),
        )
        .await
        .unwrap();
        let (st, applied) = call(&app, &me, "POST", deliver, json!({})).await;
        assert_eq!(st, StatusCode::OK);
        let coins = applied["totals"]
            .as_array()
            .unwrap()
            .iter()
            .find(|t| t[0] == 1)
            .unwrap()[1]
            .as_i64()
            .unwrap();
        assert_eq!(coins, 100 + r["reward"].as_i64().unwrap());
        let (st, _) = call(&app, &me, "POST", deliver, json!({})).await;
        assert_eq!(st, StatusCode::CONFLICT, "only once a day");
        let (_, list) = call(&app, &me, "GET", "/api/town/requests", Value::Null).await;
        assert_eq!(list["requests"][0]["done"], true);
    }
}

// ---- corner activities: easels, gallery, town word ----------------------------------

mod corner_play {
    use super::*;
    use crate::play;
    use axum::Router;
    use serde_json::{Value, json};

    fn app(s: Arc<AppState>) -> Router {
        Router::new().nest("/api", play::routes()).with_state(s)
    }

    fn bearer_for(s: &AppState, id: Uuid, name: &str) -> String {
        let claims = token::AccessClaims {
            sub: id.to_string(),
            name: name.into(),
            look: 1,
            style: 0,
            tier: token::TrustTier::Newcomer,
            minor: false,
            muted_until: 0,
        };
        format!(
            "Bearer {}",
            token::sign(&s.secret, &claims, token::ACCESS_TTL_SECS)
        )
    }

    async fn call(
        app: &Router,
        auth: &str,
        method: &str,
        uri: &str,
        body: Value,
    ) -> (StatusCode, Value) {
        let req = Request::builder()
            .method(method)
            .uri(uri)
            .header("authorization", auth)
            .header("content-type", "application/json")
            .body(if method == "GET" {
                Body::empty()
            } else {
                Body::from(body.to_string())
            })
            .unwrap();
        let res = app.clone().oneshot(req).await.unwrap();
        let status = res.status();
        let bytes = axum::body::to_bytes(res.into_body(), 1 << 20)
            .await
            .unwrap();
        (
            status,
            serde_json::from_slice(&bytes).unwrap_or(Value::Null),
        )
    }

    #[test]
    fn word_marks_follow_the_classic_rules() {
        assert_eq!(play::marks("bench", "bench"), "ggggg");
        assert_eq!(play::marks("bench", "chess"), "yyy..");
        // A repeated letter only counts as often as it's in the word.
        assert_eq!(play::marks("apple", "paper"), "yygy.");
        assert_eq!(play::marks("lemon", "level"), "gg...");
        for w in play::WORDS {
            assert!(
                w.len() == 5 && w.bytes().all(|b| b.is_ascii_lowercase()),
                "{w}"
            );
        }
        assert_eq!(play::word_for("2026-10-12"), play::word_for("2026-10-12"));
    }

    #[tokio::test]
    async fn painting_together_and_hanging_it() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let app = app(s.clone());
        let (a, b) = (player(&s).await, player(&s).await);
        let (ta, tb) = (bearer_for(&s, a, "Ana"), bearer_for(&s, b, "Ben"));
        let easel = "/api/play/easels/2";
        // Start from a clean easel (other tests and people share it).
        sqlx::query("UPDATE easels SET cells = decode(repeat('00', 256), 'hex') WHERE id = 2")
            .execute(&db)
            .await
            .unwrap();
        sqlx::query("DELETE FROM easel_painters WHERE easel = 2")
            .execute(&db)
            .await
            .unwrap();

        let stroke = |from: u16, color: u8| json!({ "cells": (from..from + 16).map(|c| (c, color)).collect::<Vec<_>>() });
        let (st, _) = call(&app, &ta, "POST", &format!("{easel}/paint"), stroke(0, 3)).await;
        assert_eq!(st, StatusCode::OK);
        let (st, _) = call(
            &app,
            &ta,
            "POST",
            "/api/play/easels/2/hang",
            json!({ "title": "Too soon" }),
        )
        .await;
        assert_eq!(st, StatusCode::CONFLICT, "16 cells aren't enough to hang");
        call(&app, &tb, "POST", &format!("{easel}/paint"), stroke(16, 5)).await;
        let (st, _) = call(
            &app,
            &tb,
            "POST",
            &format!("{easel}/paint"),
            json!({ "cells": [[300, 1]] }),
        )
        .await;
        assert_eq!(st, StatusCode::BAD_REQUEST);

        let (_, e) = call(&app, &ta, "GET", easel, Value::Null).await;
        assert_eq!(e["cells"][0], 3);
        assert_eq!(e["cells"][16], 5);
        assert_eq!(e["painters"], json!(["Ana", "Ben"]));

        let title = format!("Sunrise {}", &Uuid::new_v4().simple().to_string()[..6]);
        let (st, r) = call(
            &app,
            &tb,
            "POST",
            &format!("{easel}/hang"),
            json!({ "title": title }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        assert_eq!(r["painters"], json!(["Ana", "Ben"]));
        let (_, e) = call(&app, &ta, "GET", easel, Value::Null).await;
        assert!(
            e["cells"].as_array().unwrap().iter().all(|c| c == 0),
            "wiped for the next painting"
        );
        let (_, g) = call(&app, &ta, "GET", "/api/play/gallery", Value::Null).await;
        let hung = g
            .as_array()
            .unwrap()
            .iter()
            .find(|p| p["title"] == title.as_str())
            .unwrap();
        assert_eq!(hung["hung_by"], "Ben");
        assert_eq!(hung["cells"][16], 5);
    }

    #[tokio::test]
    async fn the_town_solves_the_word_together() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let app = app(s.clone());
        sqlx::query("DELETE FROM word_guesses WHERE day = (now() AT TIME ZONE 'utc')::date")
            .execute(&db)
            .await
            .unwrap();
        let answer = play::word_for(&chrono::Utc::now().date_naive().to_string());
        let wrong = if answer == "zebra" { "apple" } else { "zebra" };
        let (a, b) = (player(&s).await, player(&s).await);
        let (ta, tb) = (bearer_for(&s, a, "Ana"), bearer_for(&s, b, "Ben"));

        let (st, r) = call(
            &app,
            &ta,
            "POST",
            "/api/play/word/guess",
            json!({ "guess": wrong }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        assert_eq!(r["won"], false);
        assert_eq!(r["marks"], json!(play::marks(answer, wrong)));
        let (st, _) = call(
            &app,
            &ta,
            "POST",
            "/api/play/word/guess",
            json!({ "guess": "abcd" }),
        )
        .await;
        assert_eq!(st, StatusCode::BAD_REQUEST);
        let (st, _) = call(
            &app,
            &ta,
            "POST",
            "/api/play/word/guess",
            json!({ "guess": wrong }),
        )
        .await;
        assert_eq!(
            st,
            StatusCode::TOO_MANY_REQUESTS,
            "a moment between guesses"
        );

        // Ben sees Ana's guess, then solves it: both are rewarded.
        let (_, v) = call(&app, &tb, "GET", "/api/play/word", Value::Null).await;
        assert_eq!(v["guesses"][0]["name"], "Ana");
        assert_eq!(v["answer"], Value::Null, "not revealed while unsolved");
        let (st, r) = call(
            &app,
            &tb,
            "POST",
            "/api/play/word/guess",
            json!({ "guess": answer.to_uppercase() }),
        )
        .await;
        assert_eq!(st, StatusCode::OK);
        assert_eq!(r["won"], true);
        assert_eq!(r["solved_by"], "Ben");
        assert_eq!(r["answer"], answer);
        let mut conn = db.acquire().await.unwrap();
        let ana = crate::economy::totals(&mut conn, a, &[1]).await.unwrap();
        assert_eq!(ana, vec![(1, 100 + play::HELPER_REWARD)]);
        let ben = crate::economy::totals(&mut conn, b, &[1]).await.unwrap();
        assert_eq!(
            ben,
            vec![(1, 100 + play::HELPER_REWARD + play::SOLVER_REWARD)]
        );
        let (st, _) = call(
            &app,
            &ta,
            "POST",
            "/api/play/word/guess",
            json!({ "guess": "zzzzz" }),
        )
        .await;
        assert_eq!(st, StatusCode::CONFLICT, "solved for today");
    }
}

// ---- governance -------------------------------------------------------------------------

mod governance {
    use super::*;
    use crate::gov;
    use axum::Router;
    use serde_json::{Value, json};

    fn app(s: Arc<AppState>) -> Router {
        Router::new()
            .nest("/api", gov::routes())
            .nest("/internal", internal::routes())
            .with_state(s)
    }

    fn bearer_for(s: &AppState, id: Uuid, name: &str) -> String {
        let claims = token::AccessClaims {
            sub: id.to_string(),
            name: name.into(),
            look: 1,
            style: 0,
            tier: token::TrustTier::Newcomer,
            minor: false,
            muted_until: 0,
        };
        format!(
            "Bearer {}",
            token::sign(&s.secret, &claims, token::ACCESS_TTL_SECS)
        )
    }

    async fn call(
        app: &Router,
        auth: &str,
        method: &str,
        uri: &str,
        body: Value,
    ) -> (StatusCode, Value) {
        let req = Request::builder()
            .method(method)
            .uri(uri)
            .header("authorization", auth)
            .header("content-type", "application/json")
            .body(if method == "GET" {
                Body::empty()
            } else {
                Body::from(body.to_string())
            })
            .unwrap();
        let res = app.clone().oneshot(req).await.unwrap();
        let status = res.status();
        let bytes = axum::body::to_bytes(res.into_body(), 1 << 20)
            .await
            .unwrap();
        (
            status,
            serde_json::from_slice(&bytes).unwrap_or(Value::Null),
        )
    }

    /// Gives a player `n` active days (in the past, so today stays clear).
    async fn active(db: &PgPool, p: Uuid, n: i64) {
        sqlx::query(
            "INSERT INTO activity_days (player_id, day, seconds, interactions)
             SELECT $1, (now() AT TIME ZONE 'utc')::date - g, 900, 5 FROM generate_series(1, $2) g
             ON CONFLICT DO NOTHING",
        )
        .bind(p)
        .bind(n as i32)
        .execute(db)
        .await
        .unwrap();
    }

    /// The dev Caretaker account (`caretaker@dev.commons.local`).
    async fn caretaker(s: &AppState) -> Uuid {
        let existing: Option<Uuid> = sqlx::query_scalar(
            "SELECT p.id FROM players p JOIN accounts a ON a.id = p.account_id WHERE a.email = 'caretaker@dev.commons.local'",
        )
        .fetch_optional(&s.db)
        .await
        .unwrap();
        if let Some(id) = existing {
            return id;
        }
        let name = format!("Caretaker{}", &Uuid::new_v4().simple().to_string()[..6]);
        let made = s
            .store
            .create_player("caretaker@dev.commons.local", &name, 1980, 7, |_, _| {
                Box::pin(async { Ok(()) })
            })
            .await;
        match made {
            Ok(Ok(p)) => Uuid::parse_str(&p.id).unwrap(),
            // Another test made it at the same moment.
            _ => sqlx::query_scalar(
                "SELECT p.id FROM players p JOIN accounts a ON a.id = p.account_id WHERE a.email = 'caretaker@dev.commons.local'",
            )
            .fetch_one(&s.db)
            .await
            .unwrap(),
        }
    }

    /// Ends the proposal's current stage (Caretaker tool) and checks status.
    async fn advance(app: &Router, ct: &str, id: i64, expect: &str) -> Value {
        let (st, r) = call(
            app,
            ct,
            "POST",
            &format!("/api/gov/proposals/{id}/advance"),
            json!({}),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        let (_, d) = call(
            app,
            ct,
            "GET",
            &format!("/api/gov/proposals/{id}"),
            Value::Null,
        )
        .await;
        assert_eq!(d["status"], expect, "{d}");
        d
    }

    /// Open proposals left by earlier runs would otherwise linger.
    async fn no_quorum(db: &PgPool, id: i64) {
        sqlx::query("UPDATE proposals SET quorum = 0 WHERE id = $1")
            .bind(id)
            .execute(db)
            .await
            .unwrap();
    }

    #[tokio::test]
    async fn activity_becomes_tiers_and_zone_reports_add_up() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let app = app(s.clone());
        let p = player(&s).await;
        assert_eq!(
            gov::refresh_tier(&db, p).await.unwrap(),
            token::TrustTier::Visitor
        );
        // Short visits don't make active days.
        sqlx::query("INSERT INTO activity_days (player_id, day, seconds, interactions) VALUES ($1, current_date - 30, 120, 9)")
            .bind(p)
            .execute(&db)
            .await
            .unwrap();
        active(&db, p, 7).await;
        assert_eq!(
            gov::refresh_tier(&db, p).await.unwrap(),
            token::TrustTier::Resident
        );

        // A zone server reports a minute and two interactions.
        let svc = format!(
            "Bearer {}",
            token::sign(&s.secret, &ServiceClaims { svc: "zone".into() }, 60)
        );
        for _ in 0..2 {
            let (st, _) = call(
                &app,
                &svc,
                "POST",
                "/internal/activity",
                json!({ "rows": [{ "player": p.to_string(), "secs": 60, "interactions": 2 }] }),
            )
            .await;
            assert_eq!(st, StatusCode::OK);
        }
        let (secs, n): (i32, i32) = sqlx::query_as(
            "SELECT seconds, interactions FROM activity_days WHERE player_id = $1 AND day = (now() AT TIME ZONE 'utc')::date",
        )
        .bind(p)
        .fetch_one(&db)
        .await
        .unwrap();
        assert_eq!((secs, n), (120, 4));
        let player_auth = bearer_for(&s, p, "P");
        let (st, _) = call(
            &app,
            &player_auth,
            "POST",
            "/internal/activity",
            json!({ "rows": [] }),
        )
        .await;
        assert_eq!(
            st,
            StatusCode::UNAUTHORIZED,
            "players can't report activity"
        );
    }

    #[tokio::test]
    async fn the_founders_name_the_town_by_ranked_choice() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let app = app(s.clone());
        let ct = bearer_for(&s, caretaker(&s).await, "Caretaker");
        let mut founders = vec![];
        for i in 0..4 {
            let p = player(&s).await;
            active(&db, p, 3).await;
            founders.push((p, bearer_for(&s, p, &format!("F{i}"))));
        }
        let fresh = player(&s).await;
        let fresh_auth = bearer_for(&s, fresh, "New");

        // Only the Caretaker opens founding votes.
        let (st, _) = call(
            &app,
            &founders[0].1,
            "POST",
            "/api/gov/proposals",
            json!({ "kind": "town_name", "title": "Name the town", "collect": true }),
        )
        .await;
        assert_eq!(st, StatusCode::FORBIDDEN);
        let (st, r) = call(&app, &ct, "POST", "/api/gov/proposals", json!({ "kind": "town_name", "title": "Name the town", "body": "What should we be called?", "collect": true })).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        let id = r["id"].as_i64().unwrap();
        no_quorum(&db, id).await;

        // Suggestions: founders suggest and support; a newcomer can't.
        let tag = &Uuid::new_v4().simple().to_string()[..5];
        let names = [
            format!("Willowmere{tag}"),
            format!("Lanternfield{tag}"),
            format!("Brookhaven{tag}"),
        ];
        let mut sids = vec![];
        for (k, name) in names.iter().enumerate() {
            let (st, r) = call(
                &app,
                &founders[k].1,
                "POST",
                &format!("/api/gov/proposals/{id}/suggest"),
                json!({ "text": name }),
            )
            .await;
            assert_eq!(st, StatusCode::OK, "{r}");
            sids.push(r["id"].as_i64().unwrap());
        }
        let (st, _) = call(
            &app,
            &founders[0].1,
            "POST",
            &format!("/api/gov/proposals/{id}/suggest"),
            json!({ "text": "Another" }),
        )
        .await;
        assert_eq!(st, StatusCode::CONFLICT, "one suggestion each");
        let (st, _) = call(
            &app,
            &fresh_auth,
            "POST",
            &format!("/api/gov/proposals/{id}/suggest"),
            json!({ "text": "Newtown" }),
        )
        .await;
        assert_eq!(st, StatusCode::FORBIDDEN, "founding votes need active days");
        call(
            &app,
            &founders[3].1,
            "POST",
            &format!("/api/gov/proposals/{id}/support/{}", sids[1]),
            json!({}),
        )
        .await;

        // Voting: the best-supported suggestion is listed first.
        let d = advance(&app, &ct, id, "voting").await;
        let options: Vec<String> = serde_json::from_value(d["options"].clone()).unwrap();
        assert_eq!(options[0], names[1]);
        let idx = |n: &str| options.iter().position(|o| o == n).unwrap();
        let (w, l, b) = (idx(&names[0]), idx(&names[1]), idx(&names[2]));
        // First preferences: W 2, L 1, B 1. B's voter ranks L second, and
        // so does one W voter... but W keeps its 2, L gets 2: tie broken by
        // order. Make it decisive: B's voter → L, giving L 2 vs W 2 after
        // B goes; then the fourth ballot decides.
        let ballots = [vec![l, w], vec![w, l], vec![b, l], vec![l]];
        for ((_, auth), ranking) in founders.iter().zip(ballots.iter()) {
            let (st, r) = call(
                &app,
                auth,
                "POST",
                &format!("/api/gov/proposals/{id}/vote"),
                json!({ "ranking": ranking }),
            )
            .await;
            assert_eq!(st, StatusCode::OK, "{r}");
        }
        let (st, _) = call(
            &app,
            &founders[0].1,
            "POST",
            &format!("/api/gov/proposals/{id}/vote"),
            json!({ "ranking": [w] }),
        )
        .await;
        assert_eq!(st, StatusCode::CONFLICT, "one vote each");
        let (st, _) = call(
            &app,
            &fresh_auth,
            "POST",
            &format!("/api/gov/proposals/{id}/vote"),
            json!({ "ranking": [w] }),
        )
        .await;
        assert_eq!(st, StatusCode::FORBIDDEN);
        let (st, _) = call(
            &app,
            &ct,
            "POST",
            &format!("/api/gov/proposals/{id}/vote"),
            json!({ "ranking": [w, w] }),
        )
        .await;
        assert!(
            st == StatusCode::BAD_REQUEST || st == StatusCode::FORBIDDEN,
            "repeated options are refused"
        );

        // Ballots are secret: nothing links a ballot to its voter.
        let cols: Vec<String> = sqlx::query_scalar("SELECT column_name::text FROM information_schema.columns WHERE table_name = 'proposal_ballots'")
            .fetch_all(&db)
            .await
            .unwrap();
        assert!(!cols.iter().any(|c| c.contains("voter")), "{cols:?}");

        let d = advance(&app, &ct, id, "passed").await;
        assert_eq!(d["result"]["winner_text"], names[1].as_str(), "{d}");
        let (_, story) = call(&app, &fresh_auth, "GET", "/api/gov/story", Value::Null).await;
        assert_eq!(story["name"], names[1].as_str());
        assert_eq!(story["me"]["can_vote_founding"], false);
        let (_, ledger) = call(&app, &fresh_auth, "GET", "/api/gov/ledger", Value::Null).await;
        assert!(
            ledger
                .as_array()
                .unwrap()
                .iter()
                .any(|e| e["summary"].as_str().unwrap().contains(&names[1]))
        );

        // The ledger can't be rewritten.
        let r = sqlx::query("UPDATE governance_ledger SET summary = 'nothing happened' WHERE id = (SELECT max(id) FROM governance_ledger)")
            .execute(&db)
            .await;
        assert!(r.is_err(), "append-only");
    }

    #[tokio::test]
    async fn rules_need_sixty_percent_and_the_bridge_opens_a_pool() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let app = app(s.clone());
        let ct = bearer_for(&s, caretaker(&s).await, "Caretaker");
        let mut voters = vec![];
        for i in 0..5 {
            let p = player(&s).await;
            active(&db, p, 8).await;
            voters.push(bearer_for(&s, p, &format!("V{i}")));
        }
        // In the founding phase residents can't propose yet.
        let (st, _) = call(
            &app,
            &voters[0],
            "POST",
            "/api/gov/proposals",
            json!({ "kind": "town_rule", "title": "No running on the plaza" }),
        )
        .await;
        assert_eq!(st, StatusCode::FORBIDDEN);

        // A town rule at exactly 60% passes; at 40% it doesn't.
        for (yes, expect) in [(3, "passed"), (2, "failed")] {
            let (_, r) = call(&app, &ct, "POST", "/api/gov/proposals", json!({ "kind": "town_rule", "title": "Quiet hours after midnight", "body": "Be gentle." })).await;
            let id = r["id"].as_i64().unwrap();
            no_quorum(&db, id).await;
            advance(&app, &ct, id, "voting").await;
            for (k, auth) in voters.iter().enumerate() {
                let choice = if k < yes { 0 } else { 1 };
                call(
                    &app,
                    auth,
                    "POST",
                    &format!("/api/gov/proposals/{id}/vote"),
                    json!({ "ranking": [choice] }),
                )
                .await;
            }
            let d = advance(&app, &ct, id, expect).await;
            assert!(
                (d["result"]["detail"]["share"].as_f64().unwrap() - yes as f64 / 5.0).abs() < 1e-6
            );
        }

        // Beyond the bridge: the winner opens a construction pool.
        let (_, r) = call(
            &app,
            &ct,
            "POST",
            "/api/gov/proposals",
            json!({
                "kind": "bridge", "title": "What lies beyond the bridge?",
                "options": ["A lakeside village", "A wild forest", "A market street"],
            }),
        )
        .await;
        let id = r["id"].as_i64().unwrap();
        no_quorum(&db, id).await;
        advance(&app, &ct, id, "voting").await;
        for auth in &voters {
            call(
                &app,
                auth,
                "POST",
                &format!("/api/gov/proposals/{id}/vote"),
                json!({ "ranking": [1, 0] }),
            )
            .await;
        }
        let d = advance(&app, &ct, id, "passed").await;
        assert_eq!(d["result"]["winner_text"], "A wild forest");
        let title: String = sqlx::query_scalar("SELECT title FROM town_goals WHERE key = $1")
            .bind(format!("bridge_{id}"))
            .fetch_one(&db)
            .await
            .unwrap();
        assert_eq!(title, "Build beyond the bridge: A wild forest");
        sqlx::query("DELETE FROM town_goals WHERE key = $1")
            .bind(format!("bridge_{id}"))
            .execute(&db)
            .await
            .unwrap();
    }

    #[tokio::test]
    async fn reports_reach_the_caretaker_and_mutes_hold() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let app = app(s.clone());
        let ct = bearer_for(&s, caretaker(&s).await, "Caretaker");
        let (a, b) = (player(&s).await, player(&s).await);
        active(&db, b, 2).await;
        let (aa, ba) = (bearer_for(&s, a, "Ann"), bearer_for(&s, b, "Bob"));
        let (st, _) = call(&app, &aa, "POST", "/api/gov/report", json!({ "target_id": b.to_string(), "target_name": "Bob", "reason": "harassment", "context": "said mean things" })).await;
        assert_eq!(st, StatusCode::OK);
        let (st, _) = call(&app, &aa, "GET", "/api/gov/reports", Value::Null).await;
        assert_eq!(st, StatusCode::FORBIDDEN, "only the Caretaker sees reports");
        let (_, list) = call(&app, &ct, "GET", "/api/gov/reports", Value::Null).await;
        let rep = list
            .as_array()
            .unwrap()
            .iter()
            .find(|r| r["target_id"] == b.to_string().as_str())
            .unwrap()
            .clone();
        assert_eq!(rep["reason"], "harassment");
        let rid = rep["id"].as_i64().unwrap();
        let (st, _) = call(
            &app,
            &ct,
            "POST",
            &format!("/api/gov/reports/{rid}/resolve"),
            json!({ "action": "mute_1h" }),
        )
        .await;
        assert_eq!(st, StatusCode::OK);
        assert!(gov::muted_until(&db, b).await.unwrap() > 0);
        // Muted: no comments or proposals for now; votes still count.
        let (_, r) = call(
            &app,
            &ct,
            "POST",
            "/api/gov/proposals",
            json!({ "kind": "event", "title": "Chess night on Fridays" }),
        )
        .await;
        let id = r["id"].as_i64().unwrap();
        let (st, _) = call(
            &app,
            &ba,
            "POST",
            &format!("/api/gov/proposals/{id}/comment"),
            json!({ "text": "yes please" }),
        )
        .await;
        assert_eq!(st, StatusCode::FORBIDDEN);
        let (st, _) = call(
            &app,
            &aa,
            "POST",
            &format!("/api/gov/proposals/{id}/comment"),
            json!({ "text": "yes please" }),
        )
        .await;
        assert_eq!(st, StatusCode::FORBIDDEN, "commenting needs an active day");
        // Resolving twice is refused; the ledger mentions no names.
        let (st, _) = call(
            &app,
            &ct,
            "POST",
            &format!("/api/gov/reports/{rid}/resolve"),
            json!({ "action": "dismiss" }),
        )
        .await;
        assert_eq!(st, StatusCode::CONFLICT);
        let (_, ledger) = call(&app, &aa, "GET", "/api/gov/ledger", Value::Null).await;
        let m = ledger
            .as_array()
            .unwrap()
            .iter()
            .find(|e| e["kind"] == "moderation")
            .unwrap();
        assert!(!m["summary"].as_str().unwrap().contains("Bob"));
        sqlx::query("UPDATE proposals SET status = 'withdrawn' WHERE id = $1")
            .bind(id)
            .execute(&db)
            .await
            .unwrap();
    }
}

mod founding {
    use super::*;
    use crate::welcome;
    use axum::Router;
    use serde_json::{Value, json};

    fn app(s: Arc<AppState>) -> Router {
        Router::new()
            .nest("/api", welcome::routes())
            .nest("/internal", internal::routes())
            .with_state(s)
    }

    async fn call(
        app: &Router,
        auth: &str,
        method: &str,
        uri: &str,
        body: Value,
    ) -> (StatusCode, Value) {
        let req = Request::builder()
            .method(method)
            .uri(uri)
            .header("authorization", auth)
            .header("content-type", "application/json")
            .body(if method == "GET" {
                Body::empty()
            } else {
                Body::from(body.to_string())
            })
            .unwrap();
        let res = app.clone().oneshot(req).await.unwrap();
        let status = res.status();
        let bytes = axum::body::to_bytes(res.into_body(), 1 << 20)
            .await
            .unwrap();
        (
            status,
            serde_json::from_slice(&bytes).unwrap_or(Value::Null),
        )
    }

    fn bearer_for(s: &AppState, id: Uuid, name: &str) -> String {
        let claims = token::AccessClaims {
            sub: id.to_string(),
            name: name.into(),
            look: 1,
            style: 0,
            tier: token::TrustTier::Newcomer,
            minor: false,
            muted_until: 0,
        };
        format!(
            "Bearer {}",
            token::sign(&s.secret, &claims, token::ACCESS_TTL_SECS)
        )
    }

    #[tokio::test]
    async fn three_first_tasks_make_a_founder_with_a_seedling() {
        let Some(db) = db().await else { return };
        // A fresh grove for this test (test database only).
        sqlx::query("DELETE FROM founders")
            .execute(&db)
            .await
            .unwrap();
        let s = state(db.clone(), 1000).await;
        let app = app(s.clone());
        let p = player(&s).await;
        let name: String = sqlx::query_scalar("SELECT display_name FROM players WHERE id = $1")
            .bind(p)
            .fetch_one(&db)
            .await
            .unwrap();
        let me = bearer_for(&s, p, &name);
        let svc = format!(
            "Bearer {}",
            token::sign(&s.secret, &ServiceClaims { svc: "zone".into() }, 60)
        );

        let (st, w) = call(&app, &me, "GET", "/api/welcome", json!({})).await;
        assert_eq!(st, StatusCode::OK);
        assert_eq!(
            w["tasks"],
            json!({ "fish": false, "plant": false, "sit": false })
        );
        assert!(w["founder"].is_null());
        assert_eq!(w["season"]["open"], true);
        let (st, e) = call(&app, &me, "POST", "/api/welcome/plant", json!({})).await;
        assert_eq!(st, StatusCode::CONFLICT, "{e}");
        assert_eq!(e["error"], "tasks_left");

        // A fish (the album), a seed planted (through the zone's endpoint),
        // and sitting with someone (reported with activity).
        sqlx::query("INSERT INTO collection (player_id, item_id, total) VALUES ($1, 100, 1)")
            .bind(p)
            .execute(&db)
            .await
            .unwrap();
        let (st, r) = call(
            &app,
            &svc,
            "POST",
            "/internal/plots/plant",
            json!({ "space": format!("test:{p}"), "x": 1, "y": 1, "player": p.to_string(), "seed": 200, "key": format!("plant:{p}") }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        // The zone can ask what a player holds (the fisherman's rod, say).
        let (st, r) = call(
            &app,
            &svc,
            "GET",
            &format!("/internal/has?player={p}&item=1"),
            json!({}),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        assert!(r["qty"].as_i64().unwrap() > 0, "coins: {r}");
        let (_, r) = call(
            &app,
            &svc,
            "GET",
            &format!("/internal/has?player={p}&item=112"),
            json!({}),
        )
        .await;
        assert_eq!(r["qty"], 0, "no rod yet");
        let (st, _) = call(
            &app,
            &svc,
            "POST",
            "/internal/activity",
            json!({ "rows": [{ "player": p.to_string(), "secs": 30, "interactions": 1, "sat_together": true }] }),
        )
        .await;
        assert_eq!(st, StatusCode::OK);
        let (_, w) = call(&app, &me, "GET", "/api/welcome", json!({})).await;
        assert_eq!(
            w["tasks"],
            json!({ "fish": true, "plant": true, "sit": true })
        );

        let (st, r) = call(&app, &me, "POST", "/api/welcome/plant", json!({})).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        assert_eq!(r["founder"]["no"], 1);
        assert_eq!(
            r["founder"]["slot"], 0,
            "the first seedling goes next to the stone"
        );
        assert_eq!(r["founder"]["stage"], 0);
        assert_eq!(r["founder"]["name"], name.as_str());
        let lanterns: i32 =
            sqlx::query_scalar("SELECT qty FROM inventory WHERE player_id = $1 AND item_id = $2")
                .bind(p)
                .bind(welcome::LANTERN)
                .fetch_one(&db)
                .await
                .unwrap();
        assert_eq!(lanterns, 1, "a Founder's Lantern");

        // Planting twice changes nothing.
        let (st, r) = call(&app, &me, "POST", "/api/welcome/plant", json!({})).await;
        assert_eq!(st, StatusCode::OK);
        assert_eq!(r["already"], true);
        assert_eq!(r["founder"]["no"], 1);

        // Everyone can see the founders (no sign-in).
        let (st, f) = call(&app, "", "GET", "/api/founders", json!({})).await;
        assert_eq!(st, StatusCode::OK);
        assert_eq!(f["founders"].as_array().unwrap().len(), 1);
        assert_eq!(f["season"]["left"], commons_sim::GROVE_SLOTS as i64 - 1);
    }
}

mod bottles {
    use super::*;
    use axum::Router;
    use serde_json::{Value, json};

    fn app(s: Arc<AppState>) -> Router {
        Router::new()
            .nest("/api", crate::bottles::routes())
            .with_state(s)
    }

    async fn call(app: &Router, auth: &str, uri: &str, body: Value) -> (StatusCode, Value) {
        let req = Request::builder()
            .method("POST")
            .uri(uri)
            .header("authorization", auth)
            .header("content-type", "application/json")
            .body(Body::from(body.to_string()))
            .unwrap();
        let res = app.clone().oneshot(req).await.unwrap();
        let status = res.status();
        let bytes = axum::body::to_bytes(res.into_body(), 1 << 20)
            .await
            .unwrap();
        (
            status,
            serde_json::from_slice(&bytes).unwrap_or(Value::Null),
        )
    }

    fn bearer_for(s: &AppState, id: Uuid) -> String {
        let claims = token::AccessClaims {
            sub: id.to_string(),
            name: "t".into(),
            look: 1,
            style: 0,
            tier: token::TrustTier::Newcomer,
            minor: false,
            muted_until: 0,
        };
        format!(
            "Bearer {}",
            token::sign(&s.secret, &claims, token::ACCESS_TTL_SECS)
        )
    }

    #[tokio::test]
    async fn a_bottle_reaches_a_stranger_who_can_say_thanks() {
        let Some(db) = db().await else { return };
        // Only this test's bottles are adrift (test database only).
        sqlx::query("UPDATE bottles SET hidden = true WHERE found_by IS NULL")
            .execute(&db)
            .await
            .unwrap();
        let s = state(db.clone(), 1000).await;
        let app = app(s.clone());
        let (writer, finder) = (player(&s).await, player(&s).await);
        let (w, f) = (bearer_for(&s, writer), bearer_for(&s, finder));

        let (st, r) = call(
            &app,
            &w,
            "/api/bottles",
            json!({ "text": "You're doing better than you think." }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        // You never find your own.
        let (_, r) = call(&app, &w, "/api/bottles/find", json!({})).await;
        assert_eq!(r["found"], false);
        let (_, r) = call(&app, &f, "/api/bottles/find", json!({})).await;
        assert_eq!(r["found"], true, "{r}");
        assert_eq!(r["bottle"]["text"], "You're doing better than you think.");
        let id = r["bottle"]["id"].as_i64().unwrap();
        // One find an hour.
        let (_, r) = call(&app, &f, "/api/bottles/find", json!({})).await;
        assert_eq!(r["found"], false);
        assert!(r["wait_min"].as_i64().unwrap() > 0);

        let (st, _) = call(&app, &w, &format!("/api/bottles/{id}/thanks"), json!({})).await;
        assert_eq!(st, StatusCode::CONFLICT, "only the finder can thank");
        let (st, _) = call(&app, &f, &format!("/api/bottles/{id}/thanks"), json!({})).await;
        assert_eq!(st, StatusCode::OK);
        let notes: i64 = sqlx::query_scalar(
            "SELECT count(*) FROM notifications WHERE player_id = $1 AND kind = 'bottle_thanks'",
        )
        .bind(writer)
        .fetch_one(&db)
        .await
        .unwrap();
        assert_eq!(notes, 1);

        // Three a day.
        for _ in 0..2 {
            let (st, _) = call(&app, &w, "/api/bottles", json!({ "text": "hello there" })).await;
            assert_eq!(st, StatusCode::OK);
        }
        let (st, r) = call(&app, &w, "/api/bottles", json!({ "text": "one more" })).await;
        assert_eq!(st, StatusCode::CONFLICT, "{r}");
    }
}

mod changing_room {
    use super::*;
    use axum::Router;
    use serde_json::{Value, json};

    #[tokio::test]
    async fn a_new_look_is_saved_and_carried_by_the_fresh_session() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let app: Router = Router::new()
            .nest("/api", crate::auth::routes())
            .with_state(s.clone());
        let p = player(&s).await;
        let claims = token::AccessClaims {
            sub: p.to_string(),
            name: "t".into(),
            look: 1,
            style: 0,
            tier: token::TrustTier::Newcomer,
            minor: false,
            muted_until: 0,
        };
        let auth = format!(
            "Bearer {}",
            token::sign(&s.secret, &claims, token::ACCESS_TTL_SECS)
        );
        let post = |body: Value| {
            Request::post("/api/me/look")
                .header("authorization", auth.clone())
                .header("content-type", "application/json")
                .body(Body::from(body.to_string()))
                .unwrap()
        };
        let res = app
            .clone()
            .oneshot(post(json!({ "look": 0xC800_1234u32 })))
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        let bytes = axum::body::to_bytes(res.into_body(), 1 << 20)
            .await
            .unwrap();
        let session: Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(session["player"]["look"], 0xC800_1234u32);
        let token = session["access_token"].as_str().unwrap();
        let c: token::AccessClaims = token::verify(&s.secret, token).unwrap();
        assert_eq!(c.look, 0xC800_1234, "the new token carries it");

        let res = app
            .oneshot(post(json!({ "look": 0xffff_fff1u32 })))
            .await
            .unwrap();
        assert_eq!(
            res.status(),
            StatusCode::BAD_REQUEST,
            "nobody dresses as the Caretaker"
        );
    }
}

// ---- the arcade's prize counter ----------------------------------------------------

mod prize_counter {
    use super::*;
    use axum::Router;
    use serde_json::{Value, json};

    async fn call(
        app: &Router,
        auth: &str,
        method: &str,
        path: &str,
        body: Value,
    ) -> (StatusCode, Value) {
        let req = Request::builder()
            .method(method)
            .uri(path)
            .header("authorization", auth)
            .header("content-type", "application/json")
            .body(if method == "GET" {
                Body::empty()
            } else {
                Body::from(body.to_string())
            })
            .unwrap();
        let res = app.clone().oneshot(req).await.unwrap();
        let status = res.status();
        let bytes = axum::body::to_bytes(res.into_body(), 1 << 20)
            .await
            .unwrap();
        (
            status,
            serde_json::from_slice(&bytes).unwrap_or(Value::Null),
        )
    }

    #[tokio::test]
    async fn tickets_buy_prizes_and_keepsakes_once() {
        let Some(db) = db().await else { return };
        let s = state(db, 1000).await;
        let app: Router = Router::new()
            .nest("/api", crate::prizes::routes())
            .with_state(s.clone());
        let p = player(&s).await;
        let claims = token::AccessClaims {
            sub: p.to_string(),
            name: "t".into(),
            look: 1,
            style: 0,
            tier: token::TrustTier::Newcomer,
            minor: false,
            muted_until: 0,
        };
        let auth = format!(
            "Bearer {}",
            token::sign(&s.secret, &claims, token::ACCESS_TTL_SECS)
        );
        let qty = |item: i32| {
            let db = s.db.clone();
            async move {
                sqlx::query_scalar::<_, i32>(
                    "SELECT COALESCE((SELECT qty FROM inventory WHERE player_id = $1 AND item_id = $2), 0)",
                )
                .bind(p)
                .bind(item)
                .fetch_one(&db)
                .await
                .unwrap()
            }
        };
        let (_, shelf) = call(&app, &auth, "GET", "/api/arcade/prizes", json!({})).await;
        let price = |key: &str| {
            let id = s.catalog.by_key(key).unwrap().id;
            let p = shelf["prizes"]
                .as_array()
                .unwrap()
                .iter()
                .find(|x| x["item"] == id)
                .unwrap();
            (id, p["tickets"].as_i64().unwrap() as i32)
        };
        let (yoyo, cost) = price("yo_yo");
        let redeem = |item: i32| json!({ "item": item, "key": Uuid::new_v4().to_string() });
        let (st, r) = call(&app, &auth, "POST", "/api/arcade/redeem", redeem(yoyo)).await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("not_enough_tickets"))
        );
        let ticket = crate::prizes::TICKET;
        apply_tx(
            &s.db,
            &s.catalog,
            p,
            &[Op {
                item: ticket,
                delta: cost + 30,
            }],
            "test",
            &Uuid::new_v4().to_string(),
        )
        .await
        .unwrap();
        let (st, r) = call(&app, &auth, "POST", "/api/arcade/redeem", redeem(yoyo)).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        assert_eq!((qty(ticket).await, qty(yoyo).await), (30, 1));
        // A toy is kept for good: won once.
        let (st, r) = call(&app, &auth, "POST", "/api/arcade/redeem", redeem(yoyo)).await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("owned"))
        );
        // Wrapping paper is used up, so it can be won again and again.
        let (wrap, wcost) = price("polka_wrap");
        for _ in 0..2 {
            let (st, r) = call(&app, &auth, "POST", "/api/arcade/redeem", redeem(wrap)).await;
            assert_eq!(st, StatusCode::OK, "{r}");
        }
        assert_eq!((qty(ticket).await, qty(wrap).await), (30 - 2 * wcost, 2));
        let (st, _) = call(&app, &auth, "POST", "/api/arcade/redeem", redeem(1)).await;
        assert_eq!(st, StatusCode::BAD_REQUEST, "coins aren't a prize");
    }
}

// ---- the mall ---------------------------------------------------------------------

mod mall_shop {
    use super::town_life::{bearer_for, call};
    use super::*;
    use crate::economy::{self, COIN};
    use crate::mall::{self, DEPARTMENTS, EVENTS, PLAYER_MADE};
    use axum::Router;
    use commons_common::token::{self, ServiceClaims};
    use serde_json::json;

    fn app(s: Arc<AppState>) -> Router {
        Router::new().nest("/api", mall::routes()).with_state(s)
    }

    #[tokio::test]
    async fn the_mall_sells_only_shop_goods() {
        let Some(db) = db().await else { return };
        let s = state(db, 1000).await;
        for d in &DEPARTMENTS.departments {
            for c in &d.catalog {
                let item = s
                    .catalog
                    .by_key(&c.item)
                    .unwrap_or_else(|| panic!("{}: no item {}", d.key, c.item));
                assert!(
                    !PLAYER_MADE.contains(&item.kind.as_str()),
                    "{} sells {}, which players make",
                    d.key,
                    c.item
                );
                // Only things to wear, ride, keep as a pet, put on a house or
                // call with (a phone isn't a gift: it goes with the age rules
                // of whoever buys it) are bound to whoever buys them (toys,
                // tools and the gift shop's goods can be given).
                assert_eq!(
                    item.account_bound(),
                    crate::cosmetics::is_cosmetic(&item.kind)
                        || crate::pets::is_pet(&item.kind)
                        || crate::vehicles::is_vehicle(&item.kind)
                        || item.kind == "exterior"
                        || item.kind == "gadget"
                );
            }
        }
        for e in &EVENTS.events {
            for c in &e.items {
                let item = s
                    .catalog
                    .by_key(&c.item)
                    .unwrap_or_else(|| panic!("{}: no item {}", e.key, c.item));
                assert!(!PLAYER_MADE.contains(&item.kind.as_str()));
            }
        }
    }

    #[tokio::test]
    async fn phones_are_for_16_and_over_for_now() {
        let Some(db) = db().await else { return };
        let s = state(db, 1000).await;
        let app = app(s.clone());
        let p = player(&s).await;
        let (st, stock) = call(
            &app,
            &bearer_for(&s, p, "Teen"),
            "GET",
            "/api/mall/stock",
            json!({}),
        )
        .await;
        assert_eq!(st, StatusCode::OK);
        let tools = stock["departments"]
            .as_array()
            .unwrap()
            .iter()
            .find(|d| d["key"] == "tools")
            .unwrap()
            .clone();
        let phone = s.catalog.by_key("phone").unwrap().id as i64;
        let slot = tools["shelves"]
            .as_array()
            .unwrap()
            .iter()
            .find(|sh| sh["item"] == phone)
            .expect("the phone is on a Tools & Gadgets shelf")["slot"]
            .clone();
        let claims = token::AccessClaims {
            sub: p.to_string(),
            name: "Teen".into(),
            look: 1,
            style: 0,
            tier: token::TrustTier::Newcomer,
            minor: true,
            muted_until: 0,
        };
        let teen = format!(
            "Bearer {}",
            token::sign(&s.secret, &claims, token::ACCESS_TTL_SECS)
        );
        let (st, r) = call(
            &app,
            &teen,
            "POST",
            "/api/mall/buy",
            json!({ "dept": "tools", "slot": slot, "key": "ph1" }),
        )
        .await;
        assert_eq!(st, StatusCode::FORBIDDEN, "{r}");
        assert_eq!(r["error"], "not_yet");
        // Adults can.
        sqlx::query("UPDATE inventory SET qty = qty + 1000 WHERE player_id = $1 AND item_id = 1")
            .bind(p)
            .execute(&s.db)
            .await
            .unwrap();
        let (st, r) = call(
            &app,
            &bearer_for(&s, p, "Grown"),
            "POST",
            "/api/mall/buy",
            json!({ "dept": "tools", "slot": slot, "key": "ph2" }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
    }

    #[tokio::test]
    async fn buying_off_a_display_charges_its_price_once() {
        let Some(db) = db().await else { return };
        let s = state(db, 1000).await;
        let app = app(s.clone());
        let p = player(&s).await;
        let auth = bearer_for(&s, p, "Shopper");
        let (st, stock) = call(&app, &auth, "GET", "/api/mall/stock", json!({})).await;
        assert_eq!(st, StatusCode::OK);
        let seeds = stock["departments"]
            .as_array()
            .unwrap()
            .iter()
            .find(|d| d["key"] == "seeds")
            .unwrap()
            .clone();
        let shelf = &seeds["shelves"][0];
        let (item, price) = (
            shelf["item"].as_i64().unwrap() as i32,
            shelf["price"].as_i64().unwrap() as i32,
        );
        let before = economy::totals(&mut s.db.acquire().await.unwrap(), p, &[COIN, item])
            .await
            .unwrap();
        for _ in 0..2 {
            let (st, r) = call(
                &app,
                &auth,
                "POST",
                "/api/mall/buy",
                json!({ "dept": "seeds", "slot": 0, "key": "k1" }),
            )
            .await;
            assert_eq!(st, StatusCode::OK, "{r}");
        }
        let after = economy::totals(&mut s.db.acquire().await.unwrap(), p, &[COIN, item])
            .await
            .unwrap();
        assert_eq!(after[0].1, before[0].1 - price, "charged once");
        assert_eq!(after[1].1, before[1].1 + 1);
        // Shops that don't exist and empty displays sell nothing.
        let (st, _) = call(
            &app,
            &auth,
            "POST",
            "/api/mall/buy",
            json!({ "dept": "nowhere", "slot": 0, "key": "k2" }),
        )
        .await;
        assert_eq!(st, StatusCode::BAD_REQUEST);
        let (st, _) = call(
            &app,
            &auth,
            "POST",
            "/api/mall/buy",
            json!({ "dept": "seeds", "slot": 99, "key": "k3" }),
        )
        .await;
        assert_eq!(st, StatusCode::BAD_REQUEST);
    }

    #[tokio::test]
    async fn limited_items_run_out_for_everyone() {
        let Some(db) = db().await else { return };
        let s = state(db, 1000).await;
        let app = app(s.clone());
        let (a, b) = (player(&s).await, player(&s).await);
        let (auth_a, auth_b) = (bearer_for(&s, a, "A"), bearer_for(&s, b, "B"));
        // Every season has a limited item at the pop-up.
        let (_, stock) = call(&app, &auth_a, "GET", "/api/mall/stock", json!({})).await;
        let popup = stock["departments"]
            .as_array()
            .unwrap()
            .iter()
            .find(|d| d["key"] == "popup")
            .unwrap()
            .clone();
        assert_eq!(popup["open"], true);
        assert!(popup["event"]["name"].is_string());
        let shelf = popup["shelves"]
            .as_array()
            .unwrap()
            .iter()
            .find(|x| x["limited"].is_number())
            .unwrap()
            .clone();
        assert!(shelf["new"].is_boolean() && shelf["left"].is_number());
        let (item, slot) = (
            shelf["item"].as_i64().unwrap() as i32,
            shelf["slot"].as_i64().unwrap(),
        );
        // Pretend the rest have gone: one left this rotation.
        sqlx::query(
            "INSERT INTO mall_stock (rotation, dept, item_id, remaining) VALUES ($1, 'popup', $2, 1)
             ON CONFLICT (rotation, dept, item_id) DO UPDATE SET remaining = 1",
        )
        .bind(stock["rotation"].as_i64().unwrap())
        .bind(item)
        .execute(&s.db)
        .await
        .unwrap();
        // Both can afford it; the welcome coins aren't enough for every price.
        for p in [a, b] {
            apply_tx(
                &s.db,
                &s.catalog,
                p,
                &[Op {
                    item: COIN,
                    delta: 500,
                }],
                "test",
                &format!("{p}:coins"),
            )
            .await
            .unwrap();
        }
        let buy = json!({ "dept": "popup", "slot": slot, "key": "last" });
        let (st, r) = call(&app, &auth_a, "POST", "/api/mall/buy", buy.clone()).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        let (st, r) = call(&app, &auth_b, "POST", "/api/mall/buy", buy).await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("sold_out"))
        );
        // B wasn't charged for nothing.
        let coins_b = economy::totals(&mut s.db.acquire().await.unwrap(), b, &[COIN])
            .await
            .unwrap()[0]
            .1;
        assert_eq!(coins_b, 600);
        let (_, stock) = call(&app, &auth_a, "GET", "/api/mall/stock", json!({})).await;
        let left = stock["departments"]
            .as_array()
            .unwrap()
            .iter()
            .find(|d| d["key"] == "popup")
            .unwrap()["shelves"]
            .as_array()
            .unwrap()
            .iter()
            .find(|x| x["item"] == item)
            .unwrap()["left"]
            .clone();
        assert_eq!(left, 0);
        // Put this week's real stock back (the test database is shared).
        sqlx::query(
            "DELETE FROM mall_stock WHERE rotation = $1 AND dept = 'popup' AND item_id = $2",
        )
        .bind(stock["rotation"].as_i64().unwrap())
        .bind(item)
        .execute(&s.db)
        .await
        .unwrap();
    }

    #[tokio::test]
    async fn you_can_only_wear_what_you_bought() {
        let Some(db) = db().await else { return };
        let s = state(db, 1000).await;
        let app = Router::new()
            .nest("/api", mall::routes().merge(crate::auth::routes()))
            .nest("/internal", crate::internal::routes())
            .with_state(s.clone());
        let p = player(&s).await;
        let auth = bearer_for(&s, p, "Wearer");
        apply_tx(
            &s.db,
            &s.catalog,
            p,
            &[Op {
                item: COIN,
                delta: 1000,
            }],
            "test",
            &format!("{p}:coins"),
        )
        .await
        .unwrap();
        // Something to wear in Clothing this week.
        let (_, stock) = call(&app, &auth, "GET", "/api/mall/stock", json!({})).await;
        let clothing = stock["departments"]
            .as_array()
            .unwrap()
            .iter()
            .find(|d| d["key"] == "clothing")
            .unwrap()
            .clone();
        let shelf = clothing["shelves"]
            .as_array()
            .unwrap()
            .iter()
            .find(|x| x["limited"].is_null())
            .unwrap()
            .clone();
        let item = s
            .catalog
            .get(shelf["item"].as_i64().unwrap() as i32)
            .unwrap();
        let slot = crate::cosmetics::SLOTS
            .iter()
            .position(|&k| k == item.kind)
            .unwrap();
        let style = (item.meta["code"].as_u64().unwrap() as u32) << (8 * slot);
        // Not bought yet: can't wear it.
        let (st, r) = call(
            &app,
            &auth,
            "POST",
            "/api/me/look",
            json!({ "look": 5, "style": style }),
        )
        .await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("not_yours"))
        );
        let buy = json!({ "dept": "clothing", "slot": shelf["slot"], "key": "w1" });
        let (st, r) = call(&app, &auth, "POST", "/api/mall/buy", buy.clone()).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        // Pressing again is the same purchase; buying it again isn't allowed.
        let (st, r) = call(&app, &auth, "POST", "/api/mall/buy", buy).await;
        assert_eq!((st, r["duplicate"].as_bool()), (StatusCode::OK, Some(true)));
        let (st, r) = call(
            &app,
            &auth,
            "POST",
            "/api/mall/buy",
            json!({ "dept": "clothing", "slot": shelf["slot"], "key": "w2" }),
        )
        .await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("have_it"))
        );
        // Now it can be worn; the session and the zone both see it.
        let (st, r) = call(
            &app,
            &auth,
            "POST",
            "/api/me/look",
            json!({ "look": 5, "style": style }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        assert_eq!(r["player"]["style"], style);
        let svc = format!(
            "Bearer {}",
            token::sign(&s.secret, &ServiceClaims { svc: "zone".into() }, 60)
        );
        let (st, r) = call(&app, &svc, "GET", &format!("/internal/look/{p}"), json!({})).await;
        assert_eq!(
            (st, r["look"].as_u64(), r["style"].as_u64()),
            (StatusCode::OK, Some(5), Some(style as u64))
        );
        // Made-up codes don't exist; things to wear can't be given away.
        let (st, _) = call(
            &app,
            &auth,
            "POST",
            "/api/me/look",
            json!({ "look": 5, "style": 0x00ee_0000u32 }),
        )
        .await;
        assert_eq!(st, StatusCode::BAD_REQUEST);
        assert!(item.account_bound());
    }

    #[tokio::test]
    async fn two_pets_playing_treat_catch_grow_fond_of_each_other_a_few_games_a_day() {
        let Some(db) = db().await else { return };
        let s = state(db, 1000).await;
        let app = Router::new()
            .nest("/api", crate::pets::routes())
            .nest("/internal", crate::internal::routes())
            .with_state(s.clone());
        let svc = format!(
            "Bearer {}",
            token::sign(&s.secret, &ServiceClaims { svc: "zone".into() }, 60)
        );
        let (a, b) = (player(&s).await, player(&s).await);
        for (p, name) in [(a, "Rex"), (b, "Mittens")] {
            sqlx::query("INSERT INTO pets (owner, item_id, name) VALUES ($1, 600, $2)")
                .bind(p)
                .bind(name)
                .execute(&s.db)
                .await
                .unwrap();
        }
        let play = |score: i32| json!({ "a": a.to_string(), "b": b.to_string(), "score": score });
        let (st, r) = call(&app, &svc, "POST", "/internal/pets/duo", play(24)).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        assert_eq!(
            (
                r["counted"].as_bool(),
                r["friendship"].as_i64(),
                r["level"].as_i64()
            ),
            (Some(true), Some(4), Some(1))
        );
        assert_eq!(r["xp"].as_i64(), Some(18));
        let xp: i32 = sqlx::query_scalar("SELECT xp FROM pets WHERE owner = $1")
            .bind(b)
            .fetch_one(&s.db)
            .await
            .unwrap();
        assert_eq!(xp, 18);
        // Up to the day's few: then just for fun.
        for _ in 0..4 {
            call(&app, &svc, "POST", "/internal/pets/duo", play(40)).await;
        }
        let (_, r) = call(&app, &svc, "POST", "/internal/pets/duo", play(40)).await;
        assert_eq!(
            (r["counted"].as_bool(), r["xp"].as_i64()),
            (Some(false), Some(0))
        );
        let level = r["level"].as_i64().unwrap();
        assert!(level >= 3, "{r}");
        // Bounce Buddies: their best together's kept, whichever of them's asked about first.
        for (score, best) in [(320, 320), (90, 320), (0, 320), (500, 500)] {
            let (st, r) = call(&app, &svc, "POST", "/internal/pets/bounce", play(score)).await;
            assert_eq!(
                (st, r["best"].as_i64()),
                (StatusCode::OK, Some(best)),
                "{r}"
            );
        }
        let round = json!({ "a": b.to_string(), "b": a.to_string(), "score": 0 });
        let (_, r) = call(&app, &svc, "POST", "/internal/pets/bounce/best", round).await;
        assert_eq!(r["best"].as_i64(), Some(500), "{r}");
        // Each sees the other's pet among its friends.
        let auth = bearer_for(&s, a, "A");
        let (_, r) = call(&app, &auth, "GET", "/api/me/pet/friends", json!({})).await;
        assert_eq!(r["friends"][0]["pet"], "Mittens", "{r}");
        for q in [
            "DELETE FROM pet_friends WHERE a = $1 OR b = $1",
            "DELETE FROM pets WHERE owner = $1",
        ] {
            for p in [a, b] {
                sqlx::query(q).bind(p).execute(&s.db).await.unwrap();
            }
        }
    }

    #[tokio::test]
    async fn a_pet_needs_a_house_and_a_daily_walk() {
        let Some(db) = db().await else { return };
        let s = state(db, 1000).await;
        let app = Router::new()
            .nest("/api", mall::routes().merge(crate::pets::routes()))
            .nest("/internal", crate::internal::routes())
            .with_state(s.clone());
        let p = player(&s).await;
        let auth = bearer_for(&s, p, "Walker");
        apply_tx(
            &s.db,
            &s.catalog,
            p,
            &[Op {
                item: COIN,
                delta: 1000,
            }],
            "test",
            &format!("{p}:coins"),
        )
        .await
        .unwrap();
        let (_, stock) = call(&app, &auth, "GET", "/api/mall/stock", json!({})).await;
        let pets = stock["departments"]
            .as_array()
            .unwrap()
            .iter()
            .find(|d| d["key"] == "pets")
            .unwrap()
            .clone();
        let shelf = pets["shelves"]
            .as_array()
            .unwrap()
            .iter()
            .find(|x| x["limited"].is_null())
            .unwrap()
            .clone();
        let (item, price) = (
            shelf["item"].as_i64().unwrap() as i32,
            shelf["price"].as_i64().unwrap() as i32,
        );
        let adopt = |key: &str, name: &str| json!({ "dept": "pets", "slot": shelf["slot"], "key": key, "name": name });
        // No house yet (and a name is needed).
        let (st, r) = call(&app, &auth, "POST", "/api/mall/buy", adopt("a0", "B")).await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::BAD_REQUEST, Some("invalid_name"))
        );
        let (st, r) = call(&app, &auth, "POST", "/api/mall/buy", adopt("a1", "Biscuit")).await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("no_house"))
        );
        sqlx::query(
            "INSERT INTO leases (kind, plot, player_id, tier, paid_until) VALUES ('home', $1, $2, 1, now() + interval '7 days')",
        )
        .bind(format!("test:{p}"))
        .bind(p)
        .execute(&s.db)
        .await
        .unwrap();
        let before = economy::totals(&mut s.db.acquire().await.unwrap(), p, &[COIN, item])
            .await
            .unwrap();
        for _ in 0..2 {
            let (st, r) = call(&app, &auth, "POST", "/api/mall/buy", adopt("a2", "Biscuit")).await;
            assert_eq!(st, StatusCode::OK, "{r}");
        }
        let after = economy::totals(&mut s.db.acquire().await.unwrap(), p, &[COIN, item])
            .await
            .unwrap();
        assert_eq!(after[0].1, before[0].1 - price, "paid once");
        assert_eq!(after[1].1, 0, "a pet isn't put in the bag");
        let (st, r) = call(&app, &auth, "POST", "/api/mall/buy", adopt("a3", "Mochi")).await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("have_pet"))
        );

        // At home, in the yard, hoping for a walk.
        let mine = |r: &serde_json::Value| {
            r["pets"]
                .as_array()
                .unwrap()
                .iter()
                .find(|x| x["owner"] == p.to_string())
                .cloned()
                .unwrap()
        };
        let (_, r) = call(&app, &auth, "GET", "/api/pets", json!({})).await;
        let pet = mine(&r);
        assert_eq!(pet["name"], "Biscuit");
        assert_eq!(pet["plot"], format!("test:{p}"));
        assert_eq!(
            (pet["out"].as_bool(), pet["walked_today"].as_bool()),
            (Some(false), Some(false))
        );

        // Out: the zone draws it at your heels.
        let svc = format!(
            "Bearer {}",
            token::sign(&s.secret, &ServiceClaims { svc: "zone".into() }, 60)
        );
        let code = s.catalog.get(item).unwrap().meta["code"].as_u64().unwrap();
        let walk = |out: bool| json!({ "out": out });
        let (st, r) = call(&app, &auth, "POST", "/api/me/pet/walk", walk(true)).await;
        assert_eq!(
            (st, r["pet"]["out"].as_bool()),
            (StatusCode::OK, Some(true))
        );
        let (_, r) = call(&app, &svc, "GET", &format!("/internal/look/{p}"), json!({})).await;
        assert_eq!(r["pet"].as_u64(), Some(code));
        // Straight back in: too short to count.
        let (_, r) = call(&app, &auth, "POST", "/api/me/pet/walk", walk(false)).await;
        assert_eq!(
            (r["walked"].as_bool(), r["pet"]["walks"].as_i64()),
            (Some(false), Some(0))
        );
        let (_, r) = call(&app, &svc, "GET", &format!("/internal/look/{p}"), json!({})).await;
        assert_eq!(r["pet"].as_u64(), Some(0));
        // A proper walk counts, once a day.
        for expect in [true, false] {
            call(&app, &auth, "POST", "/api/me/pet/walk", walk(true)).await;
            sqlx::query(
                "UPDATE pets SET out_since = now() - interval '10 minutes' WHERE owner = $1",
            )
            .bind(p)
            .execute(&s.db)
            .await
            .unwrap();
            let (_, r) = call(&app, &auth, "POST", "/api/me/pet/walk", walk(false)).await;
            assert_eq!(r["walked"].as_bool(), Some(expect));
            assert_eq!(r["pet"]["walks"].as_i64(), Some(1));
            assert_eq!(r["pet"]["walked_today"].as_bool(), Some(true));
        }
        // Forgotten out for hours: home again on its own.
        sqlx::query("UPDATE pets SET out_since = now() - interval '5 hours' WHERE owner = $1")
            .bind(p)
            .execute(&s.db)
            .await
            .unwrap();
        let (_, r) = call(&app, &svc, "GET", &format!("/internal/look/{p}"), json!({})).await;
        assert_eq!(r["pet"].as_u64(), Some(0));

        // The skill tree: one point at level 1, spent on a skill at the root
        // (not one that grows from another not learnt yet); more as it grows.
        let skill = |k: &str| json!({ "skill": k });
        let learn = |k: &'static str| call(&app, &auth, "POST", "/api/me/pet/skill", skill(k));
        let (st, r) = learn("magnet").await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("not_yet"))
        );
        let (st, r) = learn("fish").await;
        assert_eq!(
            (st, r["pet"]["skills"].as_i64()),
            (StatusCode::OK, Some(1)),
            "{r}"
        );
        let (st, r) = learn("treasure").await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("no_points"))
        );
        sqlx::query("UPDATE pets SET xp = $2 WHERE owner = $1")
            .bind(p)
            .bind(crate::pets::xp_for(8))
            .execute(&s.db)
            .await
            .unwrap();
        let (st, r) = learn("magnet").await;
        assert_eq!(
            (st, r["pet"]["skills"].as_i64()),
            (StatusCode::OK, Some(3)),
            "{r}"
        );
        let (st, r) = learn("fish").await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("learnt"))
        );
        let (st, _) = learn("flying").await;
        assert_eq!(st, StatusCode::BAD_REQUEST);
        // Out walking, the zone knows what it can do.
        call(&app, &auth, "POST", "/api/me/pet/walk", walk(true)).await;
        let (_, r) = call(&app, &svc, "GET", &format!("/internal/look/{p}"), json!({})).await;
        assert_eq!(r["pet_skills"].as_u64(), Some(3));
        for q in [
            "DELETE FROM pets WHERE owner = $1",
            "DELETE FROM leases WHERE player_id = $1",
        ] {
            sqlx::query(q).bind(p).execute(&s.db).await.unwrap();
        }
    }

    #[tokio::test]
    async fn ride_what_you_own_or_test_ride_whats_on_show() {
        let Some(db) = db().await else { return };
        let s = state(db, 1000).await;
        let app = Router::new()
            .nest("/api", mall::routes().merge(crate::vehicles::routes()))
            .nest("/internal", crate::internal::routes())
            .with_state(s.clone());
        let p = player(&s).await;
        let auth = bearer_for(&s, p, "Rider");
        apply_tx(
            &s.db,
            &s.catalog,
            p,
            &[Op {
                item: COIN,
                delta: 1000,
            }],
            "test",
            &format!("{p}:coins"),
        )
        .await
        .unwrap();
        let svc = format!(
            "Bearer {}",
            token::sign(&s.secret, &ServiceClaims { svc: "zone".into() }, 60)
        );
        let bike = s.catalog.by_key("city_bike").unwrap().clone();
        let code = bike.meta["code"].as_u64().unwrap();
        let ride = |item: i32, test: bool| json!({ "item": item, "test": test });
        // Not yours: no riding it in the street, but a test ride is fine.
        let (st, r) = call(&app, &auth, "POST", "/api/me/ride", ride(bike.id, false)).await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("not_yours"))
        );
        let (st, r) = call(&app, &auth, "POST", "/api/me/ride", ride(bike.id, true)).await;
        assert_eq!(
            (st, r["ride"].as_u64()),
            (StatusCode::OK, Some(code | 0x80))
        );
        let (_, r) = call(&app, &svc, "GET", &format!("/internal/look/{p}"), json!({})).await;
        assert_eq!(r["vehicle"].as_u64(), Some(code | 0x80));
        // The skateboard is everyone's: no need to buy it.
        let board = s.catalog.by_key("skateboard").unwrap().id;
        let (st, r) = call(&app, &auth, "POST", "/api/me/ride", ride(board, false)).await;
        assert_eq!((st, r["ride"].as_u64()), (StatusCode::OK, Some(5)));
        // Something that isn't for riding.
        let seed = s
            .catalog
            .items
            .iter()
            .find(|i| i.kind == "seed")
            .unwrap()
            .id;
        let (st, _) = call(&app, &auth, "POST", "/api/me/ride", ride(seed, true)).await;
        assert_eq!(st, StatusCode::BAD_REQUEST);
        // Bought: off you go.
        let (_, stock) = call(&app, &auth, "GET", "/api/mall/stock", json!({})).await;
        let shelf = stock["departments"]
            .as_array()
            .unwrap()
            .iter()
            .find(|d| d["key"] == "vehicles")
            .unwrap()["shelves"]
            .as_array()
            .unwrap()
            .iter()
            .find(|x| x["key"] == "city_bike")
            .unwrap()
            .clone();
        let (st, r) = call(
            &app,
            &auth,
            "POST",
            "/api/mall/buy",
            json!({ "dept": "vehicles", "slot": shelf["slot"], "key": "v1" }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        let (st, r) = call(&app, &auth, "POST", "/api/me/ride", ride(bike.id, false)).await;
        assert_eq!((st, r["ride"].as_u64()), (StatusCode::OK, Some(code)));
        let (_, r) = call(&app, &auth, "GET", "/api/me/ride", json!({})).await;
        assert_eq!(r["ride"].as_u64(), Some(code));
        // Bought once and kept.
        let (st, r) = call(
            &app,
            &auth,
            "POST",
            "/api/mall/buy",
            json!({ "dept": "vehicles", "slot": shelf["slot"], "key": "v2" }),
        )
        .await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("have_it"))
        );
        let (_, r) = call(&app, &auth, "POST", "/api/me/ride", ride(0, false)).await;
        assert_eq!(r["ride"].as_u64(), Some(0));
        let (_, r) = call(&app, &svc, "GET", &format!("/internal/look/{p}"), json!({})).await;
        assert_eq!(r["vehicle"].as_u64(), Some(0));
    }

    #[tokio::test]
    async fn tools_toys_and_a_done_up_house() {
        let Some(db) = db().await else { return };
        let s = state(db, 1000).await;
        let app = Router::new()
            .nest("/api", mall::routes().merge(crate::goods::routes()))
            .nest("/internal", crate::internal::routes())
            .with_state(s.clone());
        let p = player(&s).await;
        let auth = bearer_for(&s, p, "Maker");
        apply_tx(
            &s.db,
            &s.catalog,
            p,
            &[Op {
                item: COIN,
                delta: 2000,
            }],
            "test",
            &format!("{p}:coins"),
        )
        .await
        .unwrap();
        let svc = format!(
            "Bearer {}",
            token::sign(&s.secret, &ServiceClaims { svc: "zone".into() }, 60)
        );
        let (_, stock) = call(&app, &auth, "GET", "/api/mall/stock", json!({})).await;
        let buy = |dept: &str, key: &str| {
            let shelf = stock["departments"]
                .as_array()
                .unwrap()
                .iter()
                .find(|d| d["key"] == dept)
                .unwrap()["shelves"]
                .as_array()
                .unwrap()
                .iter()
                .find(|x| x["key"] == key)
                .unwrap()
                .clone();
            json!({ "dept": dept, "slot": shelf["slot"], "key": format!("{key}-k") })
        };
        let item = |key: &str| s.catalog.by_key(key).unwrap().clone();
        // A rod: not before it's bought.
        let rod = item("carbon_rod");
        let (st, r) = call(
            &app,
            &auth,
            "POST",
            "/api/me/tool",
            json!({ "hand": "rod", "item": rod.id }),
        )
        .await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("not_yours"))
        );
        for (dept, key) in [
            ("tools", "carbon_rod"),
            ("tools", "copper_can"),
            ("toys", "kite"),
            ("toys", "ukulele"),
            ("exterior", "picket_fence"),
        ] {
            let (st, r) = call(&app, &auth, "POST", "/api/mall/buy", buy(dept, key)).await;
            assert_eq!(st, StatusCode::OK, "{key}: {r}");
        }
        // Bought once.
        let mut again = buy("toys", "kite");
        again["key"] = json!("again");
        let (st, r) = call(&app, &auth, "POST", "/api/mall/buy", again).await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("have_it"))
        );
        // Rod and can in use: the zone hears of both, and of the kite and ukulele.
        let can = item("copper_can");
        call(
            &app,
            &auth,
            "POST",
            "/api/me/tool",
            json!({ "hand": "rod", "item": rod.id }),
        )
        .await;
        let (_, r) = call(
            &app,
            &auth,
            "POST",
            "/api/me/tool",
            json!({ "hand": "can", "item": can.id }),
        )
        .await;
        assert_eq!(r["tool"].as_u64(), Some(2 | 1 << 4));
        let (_, r) = call(&app, &svc, "GET", &format!("/internal/look/{p}"), json!({})).await;
        assert_eq!(r["tool"].as_u64(), Some(2 | 1 << 4));
        let kite = item("kite").meta["code"].as_u64().unwrap();
        let uke = item("ukulele").meta["code"].as_u64().unwrap();
        assert_eq!(r["kit"].as_u64(), Some(1 << kite | 1 << uke));
        // The fence goes on a house: without one, nowhere.
        let fence = item("picket_fence");
        let put = json!({ "slot": "fence", "item": fence.id });
        let (st, r) = call(&app, &auth, "POST", "/api/me/exterior", put.clone()).await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("no_house"))
        );
        sqlx::query(
            "INSERT INTO leases (kind, plot, player_id, tier, paid_until) VALUES ('home', $1, $2, 1, now() + interval '7 days')",
        )
        .bind(format!("test:{p}"))
        .bind(p)
        .execute(&s.db)
        .await
        .unwrap();
        let (st, r) = call(
            &app,
            &auth,
            "POST",
            "/api/me/exterior",
            json!({ "slot": "yard", "item": fence.id }),
        )
        .await;
        assert_eq!(st, StatusCode::BAD_REQUEST, "a fence isn't yard decor: {r}");
        let (st, r) = call(&app, &auth, "POST", "/api/me/exterior", put).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        assert_eq!(r["house"]["looks"]["fence"], fence.meta["code"]);
        let (_, r) = call(&app, &auth, "GET", "/api/exteriors", json!({})).await;
        let mine = r["houses"]
            .as_array()
            .unwrap()
            .iter()
            .find(|h| h["plot"] == format!("test:{p}"))
            .cloned()
            .unwrap();
        assert_eq!(mine["looks"]["fence"], fence.meta["code"]);
        for q in [
            "DELETE FROM home_exterior WHERE owner = $1",
            "DELETE FROM leases WHERE player_id = $1",
        ] {
            sqlx::query(q).bind(p).execute(&s.db).await.unwrap();
        }
    }
}

// ---- the library's catalogue -------------------------------------------------

mod library {
    use super::*;
    use crate::library::{Record, reshelve, upsert};
    use axum::Router;
    use serde_json::Value;

    async fn get(app: &Router, auth: &str, path: &str) -> (StatusCode, Value) {
        let req = Request::builder()
            .uri(path)
            .header("authorization", auth)
            .body(Body::empty())
            .unwrap();
        let res = app.clone().oneshot(req).await.unwrap();
        let status = res.status();
        let bytes = axum::body::to_bytes(res.into_body(), 1 << 22)
            .await
            .unwrap();
        (
            status,
            serde_json::from_slice(&bytes).unwrap_or(Value::Null),
        )
    }

    #[tokio::test]
    async fn borrow_up_to_five_and_their_places_show_gaps() {
        let Some(db) = db().await else { return };
        let s = state(db, 1000).await;
        let app: Router = Router::new()
            .nest(
                "/api",
                crate::library::routes().merge(crate::loans::routes()),
            )
            .with_state(s.clone());
        let p = player(&s).await;
        let claims = token::AccessClaims {
            sub: p.to_string(),
            name: "t".into(),
            look: 1,
            style: 0,
            tier: token::TrustTier::Newcomer,
            minor: false,
            muted_until: 0,
        };
        let auth = format!(
            "Bearer {}",
            token::sign(&s.secret, &claims, token::ACCESS_TTL_SECS)
        );
        let books: Vec<(i32, String, i32)> = sqlx::query_as(
            "SELECT id, wing, shelf_index FROM books WHERE shelf_index IS NOT NULL ORDER BY id LIMIT 6",
        )
        .fetch_all(&s.db)
        .await
        .unwrap();
        if books.len() < 6 {
            eprintln!("skipping: the test library isn't stocked");
            return;
        }
        let post = |path: &'static str, book: i32| {
            let app = app.clone();
            let auth = auth.clone();
            async move {
                let req = Request::builder()
                    .method("POST")
                    .uri(path)
                    .header("authorization", auth)
                    .header("content-type", "application/json")
                    .body(Body::from(format!(r#"{{"book":{book}}}"#)))
                    .unwrap();
                let res = app.oneshot(req).await.unwrap();
                let st = res.status();
                let bytes = axum::body::to_bytes(res.into_body(), 1 << 20)
                    .await
                    .unwrap();
                (
                    st,
                    serde_json::from_slice::<Value>(&bytes).unwrap_or(Value::Null),
                )
            }
        };
        for &(id, ..) in &books[..5] {
            let (st, b) = post("/api/library/borrow", id).await;
            assert_eq!(st, StatusCode::OK, "{b}");
            assert_eq!(b["renewed"], false);
        }
        let (st, b) = post("/api/library/borrow", books[5].0).await;
        assert_eq!(st, StatusCode::CONFLICT, "a sixth: {b}");
        assert_eq!(b["error"], "too_many");
        let (st, b) = post("/api/library/borrow", books[0].0).await;
        assert_eq!(st, StatusCode::OK, "renewing is fine: {b}");
        assert_eq!(b["renewed"], true);
        let (_, mine) = get(&app, &auth, "/api/library/loans").await;
        assert_eq!(mine["books"].as_array().unwrap().len(), 5);
        // The gap on the shelf, the count on the card and the spine.
        let (id, wing, place) = &books[0];
        let (_, out) = get(&app, &auth, &format!("/api/library/out/{wing}")).await;
        assert!(
            out["out"]
                .as_array()
                .unwrap()
                .contains(&Value::from(*place))
        );
        let (_, card) = get(&app, &auth, &format!("/api/library/books/{id}")).await;
        assert!(card["out"].as_i64().unwrap() >= 1);
        let (_, case) = get(
            &app,
            &auth,
            &format!("/api/library/case/{wing}/{}", place / 100),
        )
        .await;
        let spine = case["books"]
            .as_array()
            .unwrap()
            .iter()
            .find(|b| b["id"] == *id)
            .unwrap();
        assert!(spine["out"].as_i64().unwrap() >= 1);
        // Bring one back; now there's room for the sixth.
        let (st, _) = post("/api/library/return", books[1].0).await;
        assert_eq!(st, StatusCode::NO_CONTENT);
        let (st, _) = post("/api/library/borrow", books[5].0).await;
        assert_eq!(st, StatusCode::OK);
        sqlx::query("DELETE FROM loans WHERE player_id = $1")
            .bind(p)
            .execute(&s.db)
            .await
            .unwrap();
    }

    #[tokio::test]
    async fn books_arrive_get_shelved_and_are_found() {
        let Some(db) = db().await else { return };
        let s = state(db, 1000).await;
        let app: Router = Router::new()
            .nest("/api", crate::library::routes())
            .with_state(s.clone());
        let p = player(&s).await;
        let claims = token::AccessClaims {
            sub: p.to_string(),
            name: "t".into(),
            look: 1,
            style: 0,
            tier: token::TrustTier::Newcomer,
            minor: false,
            muted_until: 0,
        };
        let auth = format!(
            "Bearer {}",
            token::sign(&s.secret, &claims, token::ACCESS_TTL_SECS)
        );
        let book = |id: i32, title: &str, languages: &str, locc: &str| Record {
            id,
            title: title.into(),
            authors: "Quillfeather, Ottoline, 1801-1888".into(),
            languages: languages.into(),
            subjects: "Testing -- Fiction".into(),
            locc: locc.into(),
            bookshelves: "Category: Novels".into(),
            issued: "2026-10-22".into(),
        };
        let ours = [9_900_001, 9_900_002];
        sqlx::query("DELETE FROM books WHERE id = ANY($1)")
            .bind(&ours[..])
            .execute(&s.db)
            .await
            .unwrap();
        let records = [
            book(ours[0], "The Zorblewick Affair", "en", "PR"),
            book(ours[1], "Le Zorblewick", "fr", "PQ"),
        ];
        assert_eq!(upsert(&s.db, &records).await.unwrap(), 2);
        assert_eq!(upsert(&s.db, &records).await.unwrap(), 0, "nothing new");

        // New arrivals wait on their own case in the hall, newest first.
        let (st, case) = get(&app, &auth, "/api/library/case/new/0").await;
        assert_eq!(st, StatusCode::OK);
        assert_eq!(case["books"][0]["id"], ours[1]);
        let (st, found) = get(&app, &auth, "/api/library/search?q=zorblew").await;
        assert_eq!(st, StatusCode::OK);
        assert_eq!(found["books"].as_array().unwrap().len(), 2);
        assert_eq!(found["books"][0]["at"]["wing"], "new");
        let (_, fr) = get(&app, &auth, "/api/library/search?q=zorblewick&lang=fr").await;
        assert_eq!(fr["books"].as_array().unwrap().len(), 1);
        assert_eq!(fr["books"][0]["id"], ours[1]);
        let (st, _) = get(&app, "", "/api/library/search?q=zorblewick").await;
        assert_eq!(st, StatusCode::UNAUTHORIZED);

        // Re-shelved: each in its wing, its bookcase holding it at its slot.
        reshelve(&s.db).await.unwrap();
        let (st, card) = get(&app, &auth, &format!("/api/library/books/{}", ours[1])).await;
        assert_eq!(st, StatusCode::OK);
        assert_eq!(card["at"]["wing"], "world");
        assert_eq!(card["languages"][0]["name"], "French");
        assert_eq!(card["bookshelves"][0], "Novels");
        let (n, slot) = (&card["at"]["case"], &card["at"]["slot"]);
        let (_, case) = get(&app, &auth, &format!("/api/library/case/world/{n}")).await;
        let here = case["books"]
            .as_array()
            .unwrap()
            .iter()
            .find(|b| b["id"] == ours[1])
            .expect("on its bookcase");
        assert_eq!(&here["slot"], slot);
        let (_, wings) = get(&app, &auth, "/api/library/wings").await;
        assert_eq!(wings["arrivals"], 0);
        let (_, wing) = get(&app, &auth, "/api/library/wing/world").await;
        let lit = wings["wings"]
            .as_array()
            .unwrap()
            .iter()
            .find(|w| w["key"] == "world")
            .unwrap();
        assert_eq!(wing["count"], lit["count"]);
        assert_eq!(wing["cases"][0][0]["l"], "French");
        let (st, _) = get(&app, &auth, "/api/library/case/world/9999").await;
        assert_eq!(st, StatusCode::NOT_FOUND);

        // Reading: a text already in the stacks (no fetching in tests),
        // a page at a time, your place kept; a book with no text says so.
        let raw = format!(
            "Header
*** START OF THE PROJECT GUTENBERG EBOOK X ***

CHAPTER I

{}

CHAPTER II

The end.
*** END OF THE PROJECT GUTENBERG EBOOK X ***
Footer",
            "A long paragraph of the story goes on here. ".repeat(120)
        );
        let pages = crate::reading::store(&s.db, ours[0], &raw).await.unwrap();
        assert!(pages >= 3, "{pages} pages");
        let reading: Router = Router::new()
            .nest("/api", crate::reading::routes())
            .with_state(s.clone());
        let (st, first) = get(
            &reading,
            &auth,
            &format!("/api/library/books/{}/text", ours[0]),
        )
        .await;
        assert_eq!(st, StatusCode::OK);
        assert_eq!(first["page"], 0);
        assert_eq!(first["pages"], pages);
        assert!(first["body"].as_str().unwrap().starts_with("CHAPTER I"));
        assert!(!first["body"].as_str().unwrap().contains("Header"));
        assert_eq!(first["contents"][1]["title"], "CHAPTER II");
        let req = Request::builder()
            .method("POST")
            .uri("/api/library/reading")
            .header("authorization", &auth)
            .header("content-type", "application/json")
            .body(Body::from(format!(r#"{{"book":{},"page":2}}"#, ours[0])))
            .unwrap();
        assert_eq!(
            reading.clone().oneshot(req).await.unwrap().status(),
            StatusCode::NO_CONTENT
        );
        let (_, back) = get(
            &reading,
            &auth,
            &format!("/api/library/books/{}/text", ours[0]),
        )
        .await;
        assert_eq!(back["page"], 2, "opens where you left off");
        let (_, p1) = get(
            &reading,
            &auth,
            &format!("/api/library/books/{}/text?page=1", ours[0]),
        )
        .await;
        assert_eq!(p1["page"], 1);
        assert!(p1.get("contents").is_none());
        let (_, recent) = get(&reading, &auth, "/api/library/reading").await;
        assert_eq!(recent["books"][0]["id"], ours[0]);
        assert_eq!(recent["books"][0]["page"], 2);
        sqlx::query("INSERT INTO book_texts (book_id, status, version) VALUES ($1, 'missing', $2)")
            .bind(ours[1])
            .bind(crate::reading::TEXT_VERSION)
            .execute(&s.db)
            .await
            .unwrap();
        let (st, _) = get(
            &reading,
            &auth,
            &format!("/api/library/books/{}/text", ours[1]),
        )
        .await;
        assert_eq!(st, StatusCode::NOT_FOUND);
        let (st, _) = get(
            &reading,
            "",
            &format!("/api/library/books/{}/text", ours[0]),
        )
        .await;
        assert_eq!(st, StatusCode::UNAUTHORIZED);

        // A changed record is updated, not added; then put things back.
        let renamed = [book(ours[0], "The Zorblewick Affair, Revised", "en", "PR")];
        assert_eq!(upsert(&s.db, &renamed).await.unwrap(), 0);
        sqlx::query("DELETE FROM books WHERE id = ANY($1)")
            .bind(&ours[..])
            .execute(&s.db)
            .await
            .unwrap();
        reshelve(&s.db).await.unwrap();
    }
}

// ---- testing helpers (dev mode only) ----------------------------------------------

mod devtools {
    use super::*;
    use axum::Router;

    #[tokio::test]
    async fn the_well_grants_coins_only_on_dev_servers() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let p = player(&s).await;
        let claims = token::AccessClaims {
            sub: p.to_string(),
            name: "Wisher".into(),
            look: 1,
            style: 0,
            tier: token::TrustTier::Newcomer,
            minor: false,
            muted_until: 0,
        };
        let auth = format!(
            "Bearer {}",
            token::sign(&s.secret, &claims, token::ACCESS_TTL_SECS)
        );
        let wish = |s: Arc<AppState>| {
            let auth = auth.clone();
            async move {
                let app: Router = Router::new()
                    .nest("/api", crate::devtools::routes())
                    .with_state(s);
                let req = Request::builder()
                    .method("POST")
                    .uri("/api/dev/well")
                    .header("authorization", auth)
                    .header("content-type", "application/json")
                    .body(Body::from("{}"))
                    .unwrap();
                app.oneshot(req).await.unwrap().status()
            }
        };
        let coins = || {
            let db = db.clone();
            async move {
                sqlx::query_scalar::<_, i32>(
                    "SELECT qty FROM inventory WHERE player_id = $1 AND item_id = 1",
                )
                .bind(p)
                .fetch_one(&db)
                .await
                .unwrap()
            }
        };
        let before = coins().await;
        // One tap, or four: nothing. Five quick taps: a wish granted.
        for _ in 0..4 {
            assert_eq!(wish(s.clone()).await, StatusCode::OK);
        }
        assert_eq!(coins().await, before, "not till the fifth tap");
        assert_eq!(wish(s.clone()).await, StatusCode::OK);
        assert_eq!(coins().await, before + crate::devtools::WELL_COINS);
        // And it starts counting again.
        assert_eq!(wish(s.clone()).await, StatusCode::OK);
        assert_eq!(coins().await, before + crate::devtools::WELL_COINS);
        // A real server: no such thing.
        let real = Arc::new(AppState {
            secret: s.secret.clone(),
            dev: false,
            client_url: String::new(),
            store: store::Store::new(db.clone()),
            db: db.clone(),
            catalog: s.catalog.clone(),
            stage_ms: 1000,
            mailer: None,
        });
        assert_eq!(wish(real).await, StatusCode::NOT_FOUND);
        assert_eq!(coins().await, before + crate::devtools::WELL_COINS);
    }
}

#[tokio::test]
async fn club_rooms_are_arranged_by_members_and_pieces_go_back_to_their_placers() {
    let Some(db) = db().await else { return };
    let s = state(db.clone(), 1000).await;
    let (owner, p, q, outsider) = (
        player(&s).await,
        player(&s).await,
        player(&s).await,
        player(&s).await,
    );
    let club: Uuid = sqlx::query_scalar(
        "INSERT INTO clubs (name, crest, color, founded_by) VALUES ($1, '🌻', '#e9b949', $2) RETURNING id",
    )
    .bind(format!("Room test {}", &p.simple().to_string()[..8]))
    .bind(owner)
    .fetch_one(&db)
    .await
    .unwrap();
    for (who, role) in [(owner, "owner"), (p, "member"), (q, "member")] {
        sqlx::query("INSERT INTO club_members (club_id, player_id, role) VALUES ($1, $2, $3)")
            .bind(club)
            .bind(who)
            .bind(role)
            .execute(&db)
            .await
            .unwrap();
    }
    let chairs = |who: Uuid| {
        let db = db.clone();
        async move {
            sqlx::query_scalar::<_, i32>("SELECT coalesce(sum(qty), 0)::int FROM inventory WHERE player_id = $1 AND item_id = 400")
                .bind(who)
                .fetch_one(&db)
                .await
                .unwrap()
        }
    };
    {
        let mut tx = db.begin().await.unwrap();
        apply(
            &mut tx,
            &s.catalog,
            p,
            &[Op {
                item: 400,
                delta: 2,
            }],
            "test",
            &format!("{p}:chairs"),
        )
        .await
        .unwrap();
        tx.commit().await.unwrap();
    }
    let place = |who: Uuid, x: i16, key: &str| serde_json::json!({ "club": club.to_string(), "player": who.to_string(), "item": 400, "x": x, "y": 3, "key": format!("{who}:{key}") });
    let (st, r) = call(&s, "/club/place", place(p, 3, "a")).await;
    assert_eq!(
        (st, r["error"].as_str()),
        (StatusCode::CONFLICT, Some("no_room")),
        "no room rented"
    );
    sqlx::query(
        "INSERT INTO leases (kind, plot, player_id, club_id, tier, periods_paid, paid_until) VALUES ('club_room', $1, $2, $3, 1, 1, now() + interval '7 days')",
    )
    .bind(format!("clubroom:{club}"))
    .bind(owner)
    .bind(club)
    .execute(&db)
    .await
    .unwrap();
    let (st, r) = call(&s, "/club/place", place(outsider, 3, "b")).await;
    assert_eq!(
        (st, r["error"].as_str()),
        (StatusCode::CONFLICT, Some("not_member"))
    );
    let before = chairs(p).await;
    let (st, r) = call(&s, "/club/place", place(p, 3, "c")).await;
    assert_eq!(st, StatusCode::OK, "{r}");
    assert_eq!(chairs(p).await, before - 1, "out of the placer's bag");
    let (st, _) = call(&s, "/club/place", place(p, 3, "d")).await;
    assert_eq!(st, StatusCode::CONFLICT, "something's there");
    let pick = |who: Uuid, key: &str| serde_json::json!({ "club": club.to_string(), "player": who.to_string(), "x": 3, "y": 3, "key": format!("{who}:{key}") });
    let (st, r) = call(&s, "/club/pickup", pick(q, "e")).await;
    assert_eq!(
        (st, r["error"].as_str()),
        (StatusCode::CONFLICT, Some("not_yours"))
    );
    let (st, r) = call(&s, "/club/pickup", pick(owner, "f")).await;
    assert_eq!(st, StatusCode::OK, "{r}");
    assert_eq!(r["to"], p.to_string(), "back to whoever placed it");
    assert_eq!(chairs(p).await, before);
    assert_eq!(chairs(owner).await, 0);
    // A Club room holds 16 pieces.
    for x in 0..16i16 {
        sqlx::query("INSERT INTO club_objects (club_id, x, y, item_id, placed_by) VALUES ($1, $2, 9, 400, $3)")
            .bind(club)
            .bind(x)
            .bind(owner)
            .execute(&db)
            .await
            .unwrap();
    }
    let (st, r) = call(&s, "/club/place", place(p, 4, "g")).await;
    assert_eq!(
        (st, r["error"].as_str()),
        (StatusCode::CONFLICT, Some("room_full"))
    );
}

mod leaderboards {
    use super::town_life::{bearer_for, call};
    use super::*;
    use crate::economy::COIN;
    use axum::Router;
    use commons_common::token::{self, ServiceClaims};
    use serde_json::json;

    #[tokio::test]
    async fn the_boards_rank_coins_and_wins_and_say_where_you_stand() {
        let Some(db) = db().await else { return };
        let s = state(db, 1000).await;
        let app = Router::new()
            .nest("/api", crate::leaderboards::routes())
            .nest("/internal", crate::internal::routes())
            .with_state(s.clone());
        let (a, b) = (player(&s).await, player(&s).await);
        // A good deal richer than anyone a test made before.
        for (p, n) in [(a, 9_000_000), (b, 8_000_000)] {
            apply_tx(
                &s.db,
                &s.catalog,
                p,
                &[Op {
                    item: COIN,
                    delta: n,
                }],
                "test",
                &format!("{p}:rich"),
            )
            .await
            .unwrap();
        }
        let svc = format!(
            "Bearer {}",
            token::sign(&s.secret, &ServiceClaims { svc: "zone".into() }, 60)
        );
        for _ in 0..2 {
            let (st, r) = call(
                &app,
                &svc,
                "POST",
                "/internal/stats/add",
                json!({ "player": b.to_string(), "stat": "arena_wins" }),
            )
            .await;
            assert_eq!(st, StatusCode::OK, "{r}");
        }
        let (st, _) = call(
            &app,
            &svc,
            "POST",
            "/internal/stats/add",
            json!({ "player": b.to_string(), "stat": "made_up" }),
        )
        .await;
        assert_eq!(st, StatusCode::BAD_REQUEST, "only the known tallies");
        // A swarm bot, richer than anyone: never on the boards.
        let bot = player(&s).await;
        let bot_name = format!("Bot {}", bot.as_u128() % 1_000_000_000);
        sqlx::query("UPDATE players SET display_name = $2 WHERE id = $1")
            .bind(bot)
            .bind(&bot_name)
            .execute(&s.db)
            .await
            .unwrap();
        apply_tx(
            &s.db,
            &s.catalog,
            bot,
            &[Op {
                item: COIN,
                delta: 50_000_000,
            }],
            "test",
            &format!("{bot}:rich"),
        )
        .await
        .unwrap();
        let me = bearer_for(&s, b, "b");
        let (st, r) = call(&app, &me, "GET", "/api/leaderboards", json!({})).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        let coins = r["coins"]["top"].as_array().unwrap();
        // (Everyone starts with 100.)
        let ia = coins
            .iter()
            .position(|x| x["value"].as_i64() == Some(9_000_100))
            .unwrap();
        let ib = coins
            .iter()
            .position(|x| x["value"].as_i64() == Some(8_000_100))
            .unwrap();
        assert!(ia < ib, "the richer first");
        assert!(
            coins.iter().all(|x| x["name"] != bot_name.as_str()),
            "no bots"
        );
        assert_eq!(r["coins"]["me"]["value"], 8_000_100);
        assert_eq!(r["arena"]["me"]["value"], 2);
        for k in ["fish", "paintball"] {
            assert!(r[k]["top"].is_array(), "{k}");
        }
    }
}

mod fish_quest {
    use super::town_life::{bearer_for, call};
    use super::*;
    use axum::Router;
    use serde_json::json;

    #[tokio::test]
    async fn the_fisherman_orders_three_fish_and_pays_triple_for_them() {
        let Some(db) = db().await else { return };
        let s = state(db, 1000).await;
        let app = Router::new()
            .nest("/api", crate::fishquest::routes())
            .with_state(s.clone());
        let p = player(&s).await;
        let me = bearer_for(&s, p, "angler");
        let (st, q) = call(&app, &me, "GET", "/api/fisherman/quest", json!({})).await;
        assert_eq!(st, StatusCode::OK, "{q}");
        let items = q["items"].as_array().unwrap().clone();
        assert_eq!(items.len(), 3, "three fish: {q}");
        let ids: Vec<i64> = items.iter().map(|i| i["item"].as_i64().unwrap()).collect();
        assert!(
            ids[0] != ids[1] && ids[1] != ids[2] && ids[0] != ids[2],
            "all different"
        );
        // The same order all period.
        let (_, again) = call(&app, &me, "GET", "/api/fisherman/quest", json!({})).await;
        assert_eq!(again["items"], q["items"]);
        // Plenty of the fish he wants; hand them all in (he takes only what he asked).
        let ops: Vec<Op> = items
            .iter()
            .map(|i| Op {
                item: i["item"].as_i64().unwrap() as i32,
                delta: 9,
            })
            .collect();
        apply_tx(&s.db, &s.catalog, p, &ops, "test", &format!("{p}:fish"))
            .await
            .unwrap();
        let first = &items[0];
        let (item, need) = (
            first["item"].as_i64().unwrap() as i32,
            first["need"].as_i64().unwrap() as i32,
        );
        let sell = s.catalog.get(item).unwrap().sell().unwrap();
        let (st, r) = call(
            &app,
            &me,
            "POST",
            "/api/fisherman/quest/deliver",
            json!({ "item": item, "qty": 99, "key": "a" }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        let coins = r["applied"]["totals"]
            .as_array()
            .unwrap()
            .iter()
            .find(|t| t[0] == 1)
            .unwrap()[1]
            .as_i64()
            .unwrap();
        assert_eq!(
            coins,
            100 + sell * crate::fishquest::PAY_TIMES * need as i64,
            "five times over, for as many as he asked"
        );
        assert_eq!(r["quest"]["items"][0]["given"], need);
        let (st, _) = call(
            &app,
            &me,
            "POST",
            "/api/fisherman/quest/deliver",
            json!({ "item": item, "qty": 1, "key": "b" }),
        )
        .await;
        assert_eq!(st, StatusCode::CONFLICT, "no more of that one");
        for (i, it) in items.iter().enumerate().skip(1) {
            let (st, r) = call(
                &app,
                &me,
                "POST",
                "/api/fisherman/quest/deliver",
                json!({ "item": it["item"], "qty": 99, "key": format!("k{i}") }),
            )
            .await;
            assert_eq!(st, StatusCode::OK, "{r}");
        }
        let (_, q) = call(&app, &me, "GET", "/api/fisherman/quest", json!({})).await;
        assert_eq!(q["done"], true, "{q}");
    }

    #[tokio::test]
    async fn the_magnet_order_is_kept_apart_from_the_fish_one() {
        let Some(db) = db().await else { return };
        let s = state(db, 1000).await;
        let app = Router::new()
            .nest("/api", crate::fishquest::routes())
            .with_state(s.clone());
        let p = player(&s).await;
        let me = bearer_for(&s, p, "salvager");
        let (st, q) = call(&app, &me, "GET", "/api/fisherman/magnet-quest", json!({})).await;
        assert_eq!(st, StatusCode::OK, "{q}");
        let items = q["items"].as_array().unwrap().clone();
        assert_eq!(items.len(), 3, "three things: {q}");
        for it in &items {
            let item = s.catalog.get(it["item"].as_i64().unwrap() as i32).unwrap();
            assert_eq!(item.kind, "scrap", "from the magnet: {q}");
        }
        // A fish order's item is no good here.
        let (_, fish) = call(&app, &me, "GET", "/api/fisherman/quest", json!({})).await;
        let (st, _) = call(
            &app,
            &me,
            "POST",
            "/api/fisherman/magnet-quest/deliver",
            json!({ "item": fish["items"][0]["item"], "qty": 1, "key": "x" }),
        )
        .await;
        assert_eq!(st, StatusCode::CONFLICT);
        // Filling it leaves the fish order as it was.
        let ops: Vec<Op> = items
            .iter()
            .map(|i| Op {
                item: i["item"].as_i64().unwrap() as i32,
                delta: 10,
            })
            .collect();
        let mut tx = s.db.begin().await.unwrap();
        apply(
            &mut tx,
            &s.catalog,
            p,
            &ops,
            "test",
            &format!("magnet-grant-{p}"),
        )
        .await
        .unwrap();
        tx.commit().await.unwrap();
        for (i, it) in items.iter().enumerate() {
            let (st, r) = call(
                &app,
                &me,
                "POST",
                "/api/fisherman/magnet-quest/deliver",
                json!({ "item": it["item"], "qty": 99, "key": format!("m{i}") }),
            )
            .await;
            assert_eq!(st, StatusCode::OK, "{r}");
        }
        let (_, q) = call(&app, &me, "GET", "/api/fisherman/magnet-quest", json!({})).await;
        assert_eq!(q["done"], true, "{q}");
        let (_, fish) = call(&app, &me, "GET", "/api/fisherman/quest", json!({})).await;
        assert_eq!(fish["given"], 0, "{fish}");
    }
}

mod home_life {
    use super::town_life::{bearer_for, call as api};
    use super::*;
    use crate::economy::COIN;
    use crate::homelife::{self, DRONE_FEE};
    use axum::Router;
    use serde_json::json;

    async fn give(s: &AppState, p: Uuid, ops: &[Op]) {
        let key = format!("{p}:give:{}", ops[0].item);
        apply_tx(&s.db, &s.catalog, p, ops, "test", &key)
            .await
            .unwrap();
    }

    async fn lease(s: &AppState, p: Uuid) -> String {
        let plot = format!("test:{p}");
        sqlx::query("INSERT INTO leases (kind, plot, player_id, tier, paid_until) VALUES ('home', $1, $2, 1, now() + interval '7 days')")
            .bind(&plot)
            .bind(p)
            .execute(&s.db)
            .await
            .unwrap();
        plot
    }

    #[tokio::test]
    async fn a_light_left_on_is_on_when_you_come_back() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let p = player(&s).await;
        let owner = p.to_string();
        lease(&s, p).await;
        let lamp = s.catalog.by_key("floor_lamp").unwrap().id;
        give(
            &s,
            p,
            &[Op {
                item: lamp,
                delta: 1,
            }],
        )
        .await;
        let (st, r) = call(
            &s,
            "/home/place",
            json!({ "owner": owner, "item": lamp, "x": 5, "y": 4, "key": format!("{p}:lamp") }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        let (st, r) = call(
            &s,
            "/home/light",
            json!({ "owner": owner, "x": 5, "y": 4, "on": true }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        // Back later: the home's pieces load with it still on.
        let req = Request::get(format!("/home/{owner}/objects"))
            .header(
                "authorization",
                format!(
                    "Bearer {}",
                    token::sign(&s.secret, &ServiceClaims { svc: "test".into() }, 60)
                ),
            )
            .body(Body::empty())
            .unwrap();
        let resp = internal::routes()
            .with_state(s.clone())
            .oneshot(req)
            .await
            .unwrap();
        let bytes = axum::body::to_bytes(resp.into_body(), 1 << 20)
            .await
            .unwrap();
        let objects: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(objects[0]["on"], true, "{objects}");
        // And off again, off.
        call(
            &s,
            "/home/light",
            json!({ "owner": owner, "x": 5, "y": 4, "on": false }),
        )
        .await;
        let lit: bool = sqlx::query_scalar("SELECT lit FROM home_objects WHERE owner_id = $1")
            .bind(p)
            .fetch_one(&s.db)
            .await
            .unwrap();
        assert!(!lit);
    }

    #[tokio::test]
    async fn shelves_show_anything_and_fish_get_fed() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let p = player(&s).await;
        let owner = p.to_string();
        lease(&s, p).await;
        let food = s.catalog.by_key("fish_food").unwrap().id;
        let shelf = s.catalog.by_key("display_shelf").unwrap().id;
        let ops =
            [(444, 2), (shelf, 1), (100, 1), (food, 1)].map(|(item, delta)| Op { item, delta });
        give(&s, p, &ops).await;
        let (st, r) = call(&s, "/home/place", json!({ "owner": owner, "item": shelf, "x": 3, "y": 3, "rot": 1 | 4 | 8, "key": format!("{p}:s") })).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        // Facing right, and half a tile right and down: all of it kept.
        let rot: i16 = sqlx::query_scalar("SELECT rot FROM home_objects WHERE owner_id = $1")
            .bind(p)
            .fetch_one(&s.db)
            .await
            .unwrap();
        assert_eq!(rot, 13);
        // A bowl on a shelf; never money.
        let (st, r) = call(
            &s,
            "/home/tank/put",
            json!({ "owner": owner, "x": 3, "y": 3, "fish": 444, "key": format!("{p}:show") }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        let (st, _) = call(
            &s,
            "/home/tank/put",
            json!({ "owner": owner, "x": 3, "y": 3, "fish": COIN, "key": format!("{p}:coin") }),
        )
        .await;
        assert_eq!(st, StatusCode::BAD_REQUEST);
        let (st, r) = call(
            &s,
            "/home/place",
            json!({ "owner": owner, "item": 444, "x": 4, "y": 3, "key": format!("{p}:b") }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        let (st, r) = call(
            &s,
            "/home/tank/put",
            json!({ "owner": owner, "x": 4, "y": 3, "fish": 100, "key": format!("{p}:f") }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        sqlx::query(
            "UPDATE home_objects SET fed_at = now() - interval '4 days' WHERE owner_id = $1",
        )
        .bind(p)
        .execute(&s.db)
        .await
        .unwrap();
        let (st, r) = call(
            &s,
            "/home/tank/feed",
            json!({ "owner": owner, "x": 4, "y": 3, "key": format!("{p}:eat") }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        assert!(r["fed"].as_i64().unwrap() > chrono::Utc::now().timestamp() - 60);
        let (st, r) = call(
            &s,
            "/home/tank/feed",
            json!({ "owner": owner, "x": 4, "y": 3, "key": format!("{p}:eat2") }),
        )
        .await;
        // Fish food is free: feeding again takes nothing from the bag.
        assert_eq!(st, StatusCode::OK, "{r}");
        assert_eq!(r["applied"]["totals"], json!([]));
    }

    #[tokio::test]
    async fn yards_are_their_owners_and_apart_from_indoors() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let p = player(&s).await;
        let owner = p.to_string();
        let lot = lease(&s, p).await;
        give(
            &s,
            p,
            &[Op {
                item: 444,
                delta: 2,
            }],
        )
        .await;
        let (st, _) = call(&s, "/home/place", json!({ "owner": owner, "item": 444, "x": 5, "y": 5, "lot": "someone:else", "key": format!("{p}:no") })).await;
        assert_eq!(st, StatusCode::CONFLICT);
        // The same x, y indoors and out.
        let (st, r) = call(&s, "/home/place", json!({ "owner": owner, "item": 444, "x": 5, "y": 5, "lot": lot, "key": format!("{p}:out") })).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        let (st, r) = call(
            &s,
            "/home/place",
            json!({ "owner": owner, "item": 444, "x": 5, "y": 5, "key": format!("{p}:in") }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        let shovel = s.catalog.by_key("shovel").unwrap().id;
        give(
            &s,
            p,
            &[Op {
                item: shovel,
                delta: 1,
            }],
        )
        .await;
        let (st, r) = call(
            &s,
            "/home/pickup",
            json!({ "owner": owner, "x": 5, "y": 5, "yard": true, "key": format!("{p}:up") }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        let left: Vec<bool> =
            sqlx::query_scalar("SELECT yard FROM home_objects WHERE owner_id = $1")
                .bind(p)
                .fetch_all(&s.db)
                .await
                .unwrap();
        assert_eq!(left, [false]);
    }

    #[tokio::test]
    async fn a_uv_light_shines_on_the_tile_below() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let p = player(&s).await;
        let owner = p.to_string();
        lease(&s, p).await;
        let uv = s.catalog.by_key("uv_light").unwrap().id;
        give(
            &s,
            p,
            &[
                Op { item: uv, delta: 1 },
                Op {
                    item: 200,
                    delta: 2,
                },
            ],
        )
        .await;
        let (st, r) = call(
            &s,
            "/home/place",
            json!({ "owner": owner, "item": uv, "x": 6, "y": 5, "key": format!("{p}:uv") }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        for (x, y, lit) in [(6, 6, true), (7, 6, false)] {
            let (st, r) = call(&s, "/plots/plant", json!({ "space": format!("home:{p}"), "x": x, "y": y, "player": owner, "seed": 200, "key": format!("{p}:seed{x}") })).await;
            assert_eq!(st, StatusCode::OK, "{r}");
            assert_eq!(r["plot"]["uv"], json!(lit));
        }
    }

    #[tokio::test]
    async fn a_daily_crate_opens_into_coins_and_two_home_pieces() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let app = Router::new()
            .nest("/api", crate::dailycrate::routes())
            .with_state(s.clone());
        let p = player(&s).await;
        let auth = bearer_for(&s, p, "Crate");
        let qty = |item: i32| {
            let db = s.db.clone();
            async move {
                sqlx::query_scalar::<_, i32>(
                    "SELECT qty FROM inventory WHERE player_id = $1 AND item_id = $2",
                )
                .bind(p)
                .bind(item)
                .fetch_optional(&db)
                .await
                .unwrap()
                .unwrap_or(0)
            }
        };
        // No crate yet: nothing to open.
        let (st, r) = api(
            &app,
            &auth,
            "POST",
            "/api/crate/open",
            json!({ "key": "k0" }),
        )
        .await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("no_crate")),
            "{r}"
        );
        // Today's crate.
        let (st, r) = api(&app, &auth, "POST", "/api/crate/daily", json!({})).await;
        assert_eq!(
            (st, r["granted"].clone()),
            (StatusCode::OK, json!(true)),
            "{r}"
        );
        assert_eq!(qty(crate::dailycrate::DAILY_CRATE).await, 1);
        // Asked again straight away: none (the next is 18 hours on).
        let (st, again) = api(&app, &auth, "POST", "/api/crate/daily", json!({})).await;
        assert_eq!(
            (st, again["granted"].clone()),
            (StatusCode::OK, json!(false)),
            "{again}"
        );
        assert_eq!(qty(crate::dailycrate::DAILY_CRATE).await, 1);
        // Someone whose last crate came 17 hours ago: none yet; 18 hours ago: the next.
        // (The ledger only takes new rows: their last grant's written as of then.)
        for (hours, granted) in [(17, false), (18, true)] {
            let q = player(&s).await;
            sqlx::query("INSERT INTO economy_ledger (player_id, item_id, delta, reason, idempotency_key, at) VALUES ($1, $2, 1, 'daily_crate', $3, now() - make_interval(hours => $4))")
                .bind(q)
                .bind(crate::dailycrate::DAILY_CRATE)
                .bind(format!("daily_crate:{q}:test"))
                .bind(hours)
                .execute(&s.db)
                .await
                .unwrap();
            let (_, r) = api(
                &app,
                &bearer_for(&s, q, "Later"),
                "POST",
                "/api/crate/daily",
                json!({}),
            )
            .await;
            assert_eq!(r["granted"], json!(granted), "{hours}h: {r}");
        }
        let coins = qty(COIN).await;
        let (st, r) = api(
            &app,
            &auth,
            "POST",
            "/api/crate/open",
            json!({ "key": "k1" }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        let slots = r["slots"].as_array().unwrap().clone();
        assert_eq!(slots.len(), 3, "{r}");
        // Coins first, 30–300; then two pieces for a home or its outside.
        assert_eq!(slots[0]["item"], json!(COIN));
        let got = slots[0]["qty"].as_i64().unwrap() as i32;
        assert!((30..=300).contains(&got), "{got}");
        assert_eq!(qty(COIN).await, coins + got);
        for sl in &slots[1..] {
            let it = s.catalog.get(sl["item"].as_i64().unwrap() as i32).unwrap();
            assert!(
                ["furniture", "exterior"].contains(&it.kind.as_str()),
                "{}",
                it.key
            );
            assert_eq!(sl["rarity"].as_i64().unwrap(), it.rarity as i64);
        }
        assert_eq!(
            r["best"].as_i64().unwrap(),
            slots
                .iter()
                .map(|x| x["rarity"].as_i64().unwrap())
                .max()
                .unwrap()
        );
        assert_eq!(qty(crate::dailycrate::DAILY_CRATE).await, 0);
        // The same open again (a retry): the same three things, paid once.
        let (st, again) = api(
            &app,
            &auth,
            "POST",
            "/api/crate/open",
            json!({ "key": "k1" }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{again}");
        assert_eq!(again["slots"], r["slots"]);
        assert_eq!(qty(COIN).await, coins + got);
        // The odds: coins mostly common, legendary (241–300) rare; every tier turns up.
        let mut tiers = [0u32; 5];
        for k in 0..4000 {
            let roll = crate::dailycrate::roll(&s, p, &format!("odds{k}"));
            tiers[roll[0].2] += 1;
            assert_eq!(roll.len(), 3);
        }
        assert!(
            tiers[0] > 1800 && tiers[4] < 150 && tiers[4] > 10,
            "{tiers:?}"
        );
    }

    #[tokio::test]
    async fn every_mission_done_pays_a_daily_bonus_once() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let app = Router::new()
            .nest("/api", crate::daily::routes())
            .nest("/internal", crate::daily::internal_routes())
            .with_state(s.clone());
        let p = player(&s).await;
        let auth = bearer_for(&s, p, "Daily");
        let svc = format!(
            "Bearer {}",
            token::sign(&s.secret, &ServiceClaims { svc: "zone".into() }, 60)
        );
        // Nothing done: no bonus.
        let (st, r) = api(&app, &auth, "POST", "/api/daily/bonus", json!({})).await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("not_done"))
        );
        // One skate quest paid (as the zone pays them: any one will do), both orders filled.
        let day = chrono::Utc::now().timestamp().div_euclid(86_400);
        for slot in [1] {
            apply_tx(
                &s.db,
                &s.catalog,
                p,
                &[Op {
                    item: COIN,
                    delta: 20,
                }],
                "skate_quest",
                &format!("skate_quest:{p}:{day}:{slot}"),
            )
            .await
            .unwrap();
        }
        let period = crate::fishquest::period_at(chrono::Utc::now().timestamp());
        for board in [
            crate::fishquest::Board::Fish,
            crate::fishquest::Board::Magnet,
        ] {
            for (item, need, _) in crate::fishquest::state_of(&s, board, p, period)
                .await
                .unwrap()
            {
                sqlx::query("INSERT INTO fish_quests (player_id, period, item_id, delivered) VALUES ($1, $2, $3, $4) ON CONFLICT (player_id, period, item_id) DO UPDATE SET delivered = EXCLUDED.delivered")
                    .bind(p)
                    .bind(period)
                    .bind(item)
                    .bind(need)
                    .execute(&s.db)
                    .await
                    .unwrap();
            }
        }
        // The gladiator mission: a win as another class doesn't count; as the
        // day's class, it pays (by the class), once.
        let (_, r) = api(&app, &auth, "GET", "/api/daily", json!({})).await;
        assert_eq!(r["all_done"], json!(false), "{r}");
        let class = r["arena"]["class"].as_u64().unwrap() as u8;
        let reward = r["arena"]["reward"].as_i64().unwrap() as i32;
        assert!((30..=50).contains(&reward));
        let won = |kit: u8| json!({ "player": p.to_string(), "kit": kit });
        let (_, r) = api(
            &app,
            &svc,
            "POST",
            "/internal/daily/arena",
            won((class + 1) % 5),
        )
        .await;
        assert_eq!(r["paid"], false, "{r}");
        let (_, r) = api(&app, &svc, "POST", "/internal/daily/arena", won(class)).await;
        assert_eq!(
            (r["paid"].clone(), r["reward"].as_i64()),
            (json!(true), Some(reward as i64)),
            "{r}"
        );
        let (_, r) = api(&app, &svc, "POST", "/internal/daily/arena", won(class)).await;
        assert_eq!(r["paid"], false, "once a day");
        let (_, r) = api(&app, &auth, "GET", "/api/daily", json!({})).await;
        assert_eq!(
            (
                r["all_done"].clone(),
                r["claimed"].clone(),
                r["arena"]["done"].clone()
            ),
            (json!(true), json!(false), json!(true)),
            "{r}"
        );
        let coins = || async {
            sqlx::query_scalar::<_, i32>(
                "SELECT qty FROM inventory WHERE player_id = $1 AND item_id = 1",
            )
            .bind(p)
            .fetch_one(&s.db)
            .await
            .unwrap()
        };
        let before = coins().await;
        let (st, r) = api(&app, &auth, "POST", "/api/daily/bonus", json!({})).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        assert_eq!(coins().await, before + crate::daily::DAILY_BONUS);
        // Once a day.
        let (_, r) = api(&app, &auth, "POST", "/api/daily/bonus", json!({})).await;
        assert_eq!(r["duplicate"], true);
        assert_eq!(coins().await, before + crate::daily::DAILY_BONUS);
    }

    #[tokio::test]
    async fn fish_go_off_in_a_week_but_keep_in_the_fridge() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let app = Router::new()
            .nest("/api", crate::fridge::routes())
            .with_state(s.clone());
        let p = player(&s).await;
        let auth = bearer_for(&s, p, "Fisher");
        let fish = s.catalog.of_kind("fish").next().unwrap().id;
        let rotten = s.catalog.by_key("rotten_fish").unwrap().id;
        give(
            &s,
            p,
            &[Op {
                item: fish,
                delta: 5,
            }],
        )
        .await;
        // No fridge yet: nowhere to put them.
        let put = |qty: i32, key: &str| json!({ "item": fish, "qty": qty, "key": key });
        let (st, r) = api(&app, &auth, "POST", "/api/fridge/put", put(2, "a")).await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("no_fridge"))
        );
        lease(&s, p).await;
        let fridge = s.catalog.by_key("mini_fridge").unwrap().id;
        sqlx::query("INSERT INTO home_objects (owner_id, x, y, item_id) VALUES ($1, 2, 2, $2)")
            .bind(p)
            .bind(fridge)
            .execute(&s.db)
            .await
            .unwrap();
        let (st, r) = api(&app, &auth, "POST", "/api/fridge/put", put(2, "a")).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        assert_eq!(r["fish"], json!([{ "item": fish, "qty": 2 }]));
        // The same press again: put in once.
        let (_, r) = api(&app, &auth, "POST", "/api/fridge/put", put(2, "a")).await;
        assert_eq!(r["fish"], json!([{ "item": fish, "qty": 2 }]));
        // Eight days on: the three in the bag have gone off; the fridge's haven't.
        sqlx::query("UPDATE fish_lots SET since = now() - interval '8 days' WHERE player_id = $1")
            .bind(p)
            .execute(&s.db)
            .await
            .unwrap();
        let (st, r) = api(&app, &auth, "GET", "/api/fridge", json!({})).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        assert_eq!(r["went_off"], 3);
        assert_eq!(r["room"], crate::fridge::PER_FRIDGE);
        let mut conn = s.db.acquire().await.unwrap();
        let have = crate::economy::totals(&mut conn, p, &[fish, rotten])
            .await
            .unwrap();
        assert_eq!(have, vec![(fish, 0), (rotten, 3)]);
        // Out of the fridge: a fresh week from now.
        let (st, r) = api(&app, &auth, "POST", "/api/fridge/take", put(2, "b")).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        assert_eq!(r["fish"], json!([]));
        let (_, r) = api(&app, &auth, "GET", "/api/fridge", json!({})).await;
        assert_eq!(r["went_off"], 0);
        let have = crate::economy::totals(&mut conn, p, &[fish]).await.unwrap();
        assert_eq!(have, vec![(fish, 2)]);
        // Only so much room.
        // (A second lot of the same fish: its own key, not a repeat of the first.)
        apply_tx(
            &s.db,
            &s.catalog,
            p,
            &[Op {
                item: fish,
                delta: 60,
            }],
            "test",
            &format!("{p}:more"),
        )
        .await
        .unwrap();
        let (st, r) = api(&app, &auth, "POST", "/api/fridge/put", put(50, "c")).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        let (st, r) = api(&app, &auth, "POST", "/api/fridge/put", put(1, "d")).await;
        assert_eq!(
            (st, r["error"].as_str()),
            (StatusCode::CONFLICT, Some("fridge_full"))
        );
    }

    #[tokio::test]
    async fn a_drone_charges_its_fee_and_leaves_a_parcel() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let app = Router::new()
            .nest("/api", homelife::routes())
            .with_state(s.clone());
        let p = player(&s).await;
        let auth = bearer_for(&s, p, "Orderer");
        // (Something the market sells: what's ordered.)
        let food = s.catalog.by_key("planter_pot").unwrap();
        let price = food.buy().unwrap() as i32;
        give(
            &s,
            p,
            &[Op {
                item: COIN,
                delta: 500,
            }],
        )
        .await;
        let (st, r) = api(&app, &auth, "GET", "/api/drone/catalog", json!({})).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        assert!(
            r["items"].as_array().unwrap().len() > 20,
            "the whole market"
        );
        let order = json!({ "item": food.id, "qty": 3, "key": "one" });
        let (st, r) = api(&app, &auth, "POST", "/api/drone/order", order.clone()).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        assert_eq!(r["totals"][0], json!([COIN, 600 - price * 3 - DRONE_FEE]));
        // The same press again: one parcel, paid once.
        let (st, _) = api(&app, &auth, "POST", "/api/drone/order", order).await;
        assert_eq!(st, StatusCode::OK);
        let (_, r) = api(&app, &auth, "GET", "/api/drone/parcels", json!({})).await;
        assert_eq!(r["parcels"].as_array().unwrap().len(), 1);
        let id = r["parcels"][0]["id"].clone();
        // Not before it's landed.
        let (st, _) = api(&app, &auth, "POST", "/api/drone/claim", json!({ "id": id })).await;
        assert_eq!(st, StatusCode::CONFLICT);
        sqlx::query("UPDATE drone_parcels SET ready_at = now() WHERE owner_id = $1")
            .bind(p)
            .execute(&s.db)
            .await
            .unwrap();
        let (st, r) = api(&app, &auth, "POST", "/api/drone/claim", json!({ "id": id })).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        assert_eq!(r["totals"][0], json!([food.id, 3]));
        let (st, _) = api(&app, &auth, "POST", "/api/drone/claim", json!({ "id": id })).await;
        assert_eq!(st, StatusCode::CONFLICT, "only once");
    }

    #[tokio::test]
    async fn only_skins_you_have_go_on_the_walls() {
        let Some(db) = db().await else { return };
        let s = state(db.clone(), 1000).await;
        let app = Router::new()
            .nest("/api", homelife::routes())
            .with_state(s.clone());
        let p = player(&s).await;
        let auth = bearer_for(&s, p, "Painter");
        let paper = s.catalog.by_key("wall_stars").unwrap().id;
        let look = json!({ "wall": paper, "wall_color": 0x223344, "floor": 0, "floor_color": -1 });
        let (st, _) = api(&app, &auth, "POST", "/api/home/look", look.clone()).await;
        assert_eq!(st, StatusCode::CONFLICT);
        give(
            &s,
            p,
            &[Op {
                item: paper,
                delta: 1,
            }],
        )
        .await;
        let (st, r) = api(&app, &auth, "POST", "/api/home/look", look).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        let (_, r) = api(
            &app,
            &auth,
            "GET",
            &format!("/api/home/look/{p}"),
            json!({}),
        )
        .await;
        assert_eq!(r["wall"], json!(paper));
        assert_eq!(r["wall_color"], json!(0x223344));
        // Flooring doesn't go on walls.
        let floor = s.catalog.by_key("floor_tile").unwrap().id;
        let bad = json!({ "wall": floor, "wall_color": -1, "floor": 0, "floor_color": -1 });
        let (st, _) = api(&app, &auth, "POST", "/api/home/look", bad).await;
        assert_eq!(st, StatusCode::BAD_REQUEST);
    }
}

// ---- scuba diving -------------------------------------------------------------------

mod scuba {
    use super::town_life::{bearer_for, call};
    use super::*;
    use axum::Router;
    use serde_json::json;

    #[tokio::test]
    async fn gear_comes_in_order_and_a_dive_pays_only_what_it_set_down_once() {
        let Some(db) = db().await else { return };
        let s = state(db, 1000).await;
        let app = Router::new()
            .nest(
                "/api",
                crate::economy::routes().merge(crate::scuba::routes()),
            )
            .with_state(s.clone());
        let p = player(&s).await;
        let me = bearer_for(&s, p, "diver");
        apply_tx(
            &s.db,
            &s.catalog,
            p,
            &[Op {
                item: 1,
                delta: 5000,
            }],
            "test",
            &format!("scuba-coins:{p}"),
        )
        .await
        .unwrap();
        let buy = |item: i32| json!({ "item": item, "qty": 1, "key": Uuid::new_v4().to_string() });
        // No kit, no dive.
        let (st, _) = call(
            &app,
            &me,
            "POST",
            "/api/scuba/start",
            json!({ "pond": "medium" }),
        )
        .await;
        assert_eq!(st, StatusCode::CONFLICT);
        // The Mk II needs the kit first; the kit once only.
        let (st, _) = call(&app, &me, "POST", "/api/market/buy", buy(1401)).await;
        assert_eq!(st, StatusCode::BAD_REQUEST);
        let (st, r) = call(&app, &me, "POST", "/api/market/buy", buy(1400)).await;
        assert_eq!(st, StatusCode::OK, "{r}");
        let (st, _) = call(&app, &me, "POST", "/api/market/buy", buy(1400)).await;
        assert_eq!(st, StatusCode::BAD_REQUEST);
        // A dive in the pond: the kit's air, junk and fish down there, and it lives on the bottom.
        let (st, d) = call(
            &app,
            &me,
            "POST",
            "/api/scuba/start",
            json!({ "pond": "medium" }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{d}");
        assert_eq!(d["air"], json!(45));
        assert_eq!(d["junk"].as_array().unwrap().len(), 8);
        assert_eq!(d["wels"], json!(true));
        // Everything at once, the moment it started: nobody's that quick.
        let dive = d["dive"].clone();
        let (st, _) = call(
            &app,
            &me,
            "POST",
            "/api/scuba/finish",
            json!({ "dive": dive, "junk": [0, 1, 2, 3, 4, 5, 6, 7] }),
        )
        .await;
        assert_eq!(st, StatusCode::BAD_REQUEST);
        // (And that dive's spent.) A fresh one, back-dated as if it had gone on a while.
        let (_, d) = call(
            &app,
            &me,
            "POST",
            "/api/scuba/start",
            json!({ "pond": "small" }),
        )
        .await;
        assert_eq!(d["wels"], json!(false));
        let junk0 = d["junk"][0].as_i64().unwrap() as i32;
        let id = Uuid::parse_str(d["dive"].as_str().unwrap()).unwrap();
        sqlx::query(
            "UPDATE scuba_dives SET started_at = now() - interval '20 seconds' WHERE id = $1",
        )
        .bind(id)
        .execute(&s.db)
        .await
        .unwrap();
        let before: i32 = sqlx::query_scalar(
            "SELECT COALESCE((SELECT qty FROM inventory WHERE player_id = $1 AND item_id = $2), 0)",
        )
        .bind(p)
        .bind(junk0)
        .fetch_one(&s.db)
        .await
        .unwrap();
        // The catfish isn't in the little pond, and one thing twice is one thing.
        let (st, r) = call(
            &app,
            &me,
            "POST",
            "/api/scuba/finish",
            json!({ "dive": id, "junk": [0, 0], "wels": true }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        let after: i32 =
            sqlx::query_scalar("SELECT qty FROM inventory WHERE player_id = $1 AND item_id = $2")
                .bind(p)
                .bind(junk0)
                .fetch_one(&s.db)
                .await
                .unwrap();
        assert_eq!(after, before + 1);
        let wels: Option<i32> =
            sqlx::query_scalar("SELECT qty FROM inventory WHERE player_id = $1 AND item_id = 1409")
                .bind(p)
                .fetch_optional(&s.db)
                .await
                .unwrap();
        assert_eq!(wels, None);
        // Paid once.
        let (st, _) = call(
            &app,
            &me,
            "POST",
            "/api/scuba/finish",
            json!({ "dive": id, "junk": [1] }),
        )
        .await;
        assert_eq!(st, StatusCode::CONFLICT);
        // The lake: always a chest at the bottom, and a catfish of some size. Picked open, its coins and things are paid.
        let (_, d) = call(
            &app,
            &me,
            "POST",
            "/api/scuba/start",
            json!({ "pond": "large" }),
        )
        .await;
        assert!(d["size"].as_u64().unwrap() <= 2, "{d}");
        let coins = d["chest"]["coins"].as_i64().expect("the lake always has a chest");
        assert_eq!(d["chest"]["items"].as_array().unwrap().len(), 2);
        let id = Uuid::parse_str(d["dive"].as_str().unwrap()).unwrap();
        sqlx::query(
            "UPDATE scuba_dives SET started_at = now() - interval '30 seconds' WHERE id = $1",
        )
        .bind(id)
        .execute(&s.db)
        .await
        .unwrap();
        let (st, r) = call(
            &app,
            &me,
            "POST",
            "/api/scuba/finish",
            json!({ "dive": id, "chest": true }),
        )
        .await;
        assert_eq!(st, StatusCode::OK, "{r}");
        let got = r["added"]
            .as_array()
            .unwrap()
            .iter()
            .find(|a| a[0] == json!(1))
            .map(|a| a[1].as_i64().unwrap());
        assert_eq!(got, Some(coins));
    }
}
