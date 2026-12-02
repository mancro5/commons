//! Scuba diving (Scooby the Scuba Diver's gear): down into a pond with your
//! air on your back, for what's on the bottom and the fish about.
//!
//! The server sets each dive down before it starts (`POST /api/scuba/start`):
//! the scrap on the bottom and the fish swimming there (more, and rarer, the
//! bigger the pond), whether the Wels catfish lurks in it (every pond but the
//! smallest), and how long the air lasts (the kit's tier). Coming up
//! (`POST /api/scuba/finish`), the diver says which of those they got; the
//! server pays out only what it set down, once, and only in a time a diver
//! could have got it in (and none if they stayed down past their air).

use crate::AppState;
use crate::economy::{Applied, COIN, Catalog, Op, apply_tx, bearer_player, totals};
use crate::error::{ApiError, ApiResult};
use crate::store::db_err;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use axum::routing::post;
use axum::{Json, Router};
use rand::Rng;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet};
use std::sync::Arc;
use uuid::Uuid;

type S = State<Arc<AppState>>;

/// The scuba kits, worst to best, and how long each one's air lasts (s).
pub const KITS: [(i32, u32); 3] = [(1400, 45), (1401, 75), (1402, 110)];
/// The Wels catfish: what a diver who kills one brings up.
pub const WELS: i32 = 1409;
/// The Lantern Angler: down at the bottom of the bigger ponds only, now and then (how often, by pond).
pub const ANGLER: i32 = 1411;
/// Long enough to have surfaced after the air ran out (the walk out, the network).
const GRACE_SECS: f64 = 45.0;
/// At the least, to get down to the bottom; and to get to each thing.
const MIN_SECS: f64 = 3.0;
const PER_THING_SECS: f64 = 0.8;
/// To have found and killed the catfish.
const WELS_MIN_SECS: f64 = 10.0;
/// To have got down to the chest on the bottom and picked its lock.
const CHEST_MIN_SECS: f64 = 8.0;
/// The catfish's sizes (plain, orange-eyed, red-eyed): the coins on top of it for killing a bigger one.
const WELS_BONUS: [i32; 4] = [0, 150, 400, 1500];
/// The coins in a treasure chest: between these (where in between, by the pond).
const CHEST_COINS: (i32, i32) = (50, 300);

pub fn routes() -> Router<Arc<AppState>> {
    Router::new()
        .route("/scuba/start", post(start))
        .route("/scuba/finish", post(finish))
}

/// A pond's dive: how much is down there and how rare (`boost`: each step of rarity that much likelier).
struct Pond {
    junk: usize,
    fish: usize,
    fish_rarity: i16,
    boost: f64,
    wels: bool,
    /// How likely a Lantern Angler is down there.
    angler: f64,
    /// How likely each size of catfish is (plain, orange-eyed, red-eyed, the Abyssal).
    sizes: [f64; 4],
    /// How likely a treasure chest is on the bottom, and how its coins lean (50 to 300: the higher
    /// this, the nearer 50 they keep; under 1, they lean toward the top).
    chest: f64,
    chest_skew: f64,
}

fn pond(name: &str) -> Option<Pond> {
    Some(match name {
        "small" => Pond {
            junk: 5,
            fish: 6,
            fish_rarity: 1,
            boost: 1.0,
            wels: false,
            angler: 0.0,
            sizes: [1.0, 0.0, 0.0, 0.0],
            chest: 0.15,
            chest_skew: 4.0,
        },
        "medium" => Pond {
            junk: 8,
            fish: 9,
            fish_rarity: 3,
            boost: 1.08,
            wels: true,
            angler: 0.35,
            sizes: [0.55, 0.33, 0.12, 0.0],
            chest: 0.6,
            chest_skew: 1.3,
        },
        "large" => Pond {
            junk: 18,
            fish: 18,
            fish_rarity: 5,
            boost: 1.15,
            wels: true,
            angler: 0.6,
            sizes: [0.25, 0.3, 0.2, 0.25],
            chest: 1.0,
            chest_skew: 0.45,
        },
        _ => return None,
    })
}

/// `n` picks from `pool` by each one's odds (its `weight`, the rarer boosted).
fn pick(catalog: &Catalog, pool: &[i32], n: usize, boost: f64) -> Vec<i32> {
    let odds: Vec<f64> = pool
        .iter()
        .map(|&id| {
            let it = catalog.get(id).unwrap();
            let w = it
                .meta
                .get("weight")
                .and_then(|v| v.as_f64())
                .unwrap_or(1.0);
            // (A dive turns up a couple of dozen things, so the legendary and mythical are held back
            // well below a cast's odds: over a dive, near what fishing as long would bring, a little better.)
            let held = match it.rarity {
                4 => 0.35,
                5 => 0.15,
                _ => 1.0,
            };
            w * held * boost.powi(it.rarity as i32)
        })
        .collect();
    let total: f64 = odds.iter().sum();
    let mut rng = rand::rng();
    (0..n)
        .filter_map(|_| {
            if total <= 0.0 {
                return None;
            }
            let mut x = rng.random_range(0.0..total);
            for (i, w) in odds.iter().enumerate() {
                x -= w;
                if x <= 0.0 {
                    return Some(pool[i]);
                }
            }
            pool.last().copied()
        })
        .collect()
}

#[derive(Deserialize)]
struct StartReq {
    pond: String,
}

#[derive(Serialize, Deserialize)]
struct Plan {
    air: u32,
    junk: Vec<i32>,
    fish: Vec<i32>,
    wels: bool,
    /// The catfish's size: 0 plain, 1 orange-eyed and bigger, 2 red-eyed and huge, 3 the Abyssal (the lake only).
    #[serde(default)]
    size: u8,
    /// The treasure chest on the bottom, if there's one: its coins and what else is in it.
    #[serde(default)]
    chest: Option<Chest>,
    /// What the pond's laid out by (its bottom, its weed, where each thing lies): the same for
    /// everyone diving it together.
    #[serde(default)]
    seed: String,
}

#[derive(Serialize, Deserialize)]
struct Chest {
    coins: i32,
    items: Vec<i32>,
}

#[derive(Serialize)]
struct StartRes {
    dive: Uuid,
    #[serde(flatten)]
    plan: Plan,
}

async fn start(
    State(state): S,
    headers: HeaderMap,
    Json(req): Json<StartReq>,
) -> ApiResult<Json<StartRes>> {
    let player = bearer_player(&state, &headers)?;
    let p = pond(&req.pond)
        .ok_or_else(|| ApiError::bad_request("bad_pond", "There's no such pond."))?;
    let mut conn = state.db.acquire().await.map_err(db_err)?;
    let kits: Vec<i32> = KITS.iter().map(|k| k.0).collect();
    let have = totals(&mut conn, player, &kits).await.map_err(db_err)?;
    let air = KITS
        .iter()
        .rev()
        .find(|(id, _)| have.iter().any(|(i, q)| i == id && *q > 0))
        .map(|k| k.1)
        .ok_or_else(|| {
            ApiError::new(
                StatusCode::CONFLICT,
                "no_kit",
                "You need a scuba kit: Scooby by the pond sells them.",
            )
        })?;
    let scrap: Vec<i32> = state.catalog.of_kind("scrap").map(|i| i.id).collect();
    let fish: Vec<i32> = state
        .catalog
        .of_kind("fish")
        .filter(|i| {
            i.rarity <= p.fish_rarity
                && i.meta.get("weight").and_then(|v| v.as_f64()).unwrap_or(1.0) > 0.0
        })
        .map(|i| i.id)
        .collect();
    let mut fish = pick(&state.catalog, &fish, p.fish, p.boost);
    if state.catalog.get(ANGLER).is_some() && rand::rng().random_bool(p.angler) {
        fish.push(ANGLER);
    }
    // (Its own scope: the rng isn't to be held over an await.)
    let (size, chest) = {
        let mut rng = rand::rng();
        let roll: f64 = rng.random_range(0.0..1.0);
        let size = if roll < p.sizes[0] {
            0
        } else if roll < p.sizes[0] + p.sizes[1] {
            1
        } else if roll < p.sizes[0] + p.sizes[1] + p.sizes[2] {
            2
        } else {
            3
        };
        // (A chest's things: the scrap again, but the rare far likelier.)
        let chest = rng.random_bool(p.chest).then(|| Chest {
            coins: CHEST_COINS.0 + ((CHEST_COINS.1 - CHEST_COINS.0) as f64 * rng.random_range(0.0f64..1.0).powf(p.chest_skew)).round() as i32,
            items: pick(&state.catalog, &scrap, 2, p.boost * 1.15),
        });
        (size, chest)
    };
    let dive = Uuid::new_v4();
    // Someone else down in this pond right now: the same pond for you (its bottom, its things, what
    // lives there), your own air. (Each is paid for what they themselves bring up.)
    let shared: Option<(serde_json::Value,)> = sqlx::query_as(
        "SELECT plan FROM scuba_dives WHERE pond = $1 AND player_id <> $2 AND claimed_at IS NULL
         AND started_at > now() - interval '10 minutes' ORDER BY started_at DESC LIMIT 1",
    )
    .bind(&req.pond)
    .bind(player)
    .fetch_optional(&mut *conn)
    .await
    .map_err(db_err)?;
    let plan = match shared.and_then(|(v,)| serde_json::from_value::<Plan>(v).ok()) {
        Some(other) => Plan { air, seed: if other.seed.is_empty() { dive.to_string() } else { other.seed }, ..other },
        None => Plan {
            air,
            junk: pick(&state.catalog, &scrap, p.junk, p.boost),
            fish,
            wels: p.wels,
            size: if p.wels { size } else { 0 },
            chest,
            seed: dive.to_string(),
        },
    };
    // (One dive at a time: one left unfinished is let go.)
    sqlx::query(
        "UPDATE scuba_dives SET claimed_at = now() WHERE player_id = $1 AND claimed_at IS NULL",
    )
    .bind(player)
    .execute(&mut *conn)
    .await
    .map_err(db_err)?;
    sqlx::query("INSERT INTO scuba_dives (id, player_id, pond, plan) VALUES ($1, $2, $3, $4)")
        .bind(dive)
        .bind(player)
        .bind(&req.pond)
        .bind(serde_json::to_value(&plan).unwrap())
        .execute(&mut *conn)
        .await
        .map_err(db_err)?;
    Ok(Json(StartRes { dive, plan }))
}

#[derive(Deserialize)]
struct FinishReq {
    dive: Uuid,
    /// Which of the dive's junk and fish they got (by their place in its lists).
    #[serde(default)]
    junk: Vec<usize>,
    #[serde(default)]
    fish: Vec<usize>,
    #[serde(default)]
    wels: bool,
    #[serde(default)]
    chest: bool,
}

async fn finish(
    State(state): S,
    headers: HeaderMap,
    Json(req): Json<FinishReq>,
) -> ApiResult<Json<Applied>> {
    let player = bearer_player(&state, &headers)?;
    // Taken (once): what was set down, and how long ago it started.
    let row: Option<(serde_json::Value, f64)> = sqlx::query_as(
        "UPDATE scuba_dives SET claimed_at = now()
         WHERE id = $1 AND player_id = $2 AND claimed_at IS NULL
         RETURNING plan, EXTRACT(EPOCH FROM (now() - started_at))::float8",
    )
    .bind(req.dive)
    .bind(player)
    .fetch_optional(&state.db)
    .await
    .map_err(db_err)?;
    let (plan, secs) =
        row.ok_or_else(|| ApiError::new(StatusCode::CONFLICT, "no_dive", "That dive's over."))?;
    let plan: Plan = serde_json::from_value(plan)
        .map_err(|_| ApiError::bad_request("bad_dive", "That dive's over."))?;
    // Down past the air: nothing came up with them.
    if secs > plan.air as f64 + GRACE_SECS {
        return Ok(Json(Applied::default()));
    }
    let junk: HashSet<usize> = req
        .junk
        .iter()
        .copied()
        .filter(|&i| i < plan.junk.len())
        .collect();
    let fish: HashSet<usize> = req
        .fish
        .iter()
        .copied()
        .filter(|&i| i < plan.fish.len())
        .collect();
    let wels = req.wels && plan.wels && secs >= WELS_MIN_SECS;
    let chest = req.chest && secs >= CHEST_MIN_SECS;
    let things = junk.len() + fish.len() + wels as usize + chest as usize;
    if secs < MIN_SECS + PER_THING_SECS * things as f64 {
        return Err(ApiError::bad_request(
            "too_fast",
            "Nobody gathers that much that fast.",
        ));
    }
    let mut counts: BTreeMap<i32, i32> = BTreeMap::new();
    for &i in &junk {
        *counts.entry(plan.junk[i]).or_default() += 1;
    }
    for &i in &fish {
        *counts.entry(plan.fish[i]).or_default() += 1;
    }
    if wels {
        *counts.entry(WELS).or_default() += 1;
        let bonus = WELS_BONUS[(plan.size as usize).min(3)];
        if bonus > 0 {
            *counts.entry(COIN).or_default() += bonus;
        }
    }
    if let (true, Some(c)) = (chest, &plan.chest) {
        *counts.entry(COIN).or_default() += c.coins;
        for &i in &c.items {
            *counts.entry(i).or_default() += 1;
        }
    }
    if counts.is_empty() {
        return Ok(Json(Applied::default()));
    }
    let ops: Vec<Op> = counts
        .into_iter()
        .map(|(item, delta)| Op { item, delta })
        .collect();
    let key = format!("scuba:{}", req.dive);
    Ok(Json(
        apply_tx(&state.db, &state.catalog, player, &ops, "scuba", &key).await?,
    ))
}
