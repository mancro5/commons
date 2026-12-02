//! The Commons wire protocol (spec §5).
//!
//! Messages are defined once here; `cargo run -p commons-protocol --bin gen-ts`
//! regenerates the client's TypeScript codec from the same definitions.
//!
//! Units: tile coordinates are u16, entity ids are u32 per instance, times are
//! u32 milliseconds since the instance epoch.

pub mod schema;
pub mod ts;
pub mod wire;

pub use wire::{DecodeError, Wire, push_framed, split_frame};

/// Bumped on any incompatible message change.
pub const PROTOCOL_VERSION: u16 = 67;

/// Spatial-hash cell size in tiles (spec §3).
pub const CELL_TILES: u16 = 16;

records! {
    Tile { x: u16, y: u16 }

    /// A pool ball still on the table (`n`: 0 cue, 1–7 solids, 8, 9–15
    /// stripes) at whole table units.
    PoolBall { n: u8, x: u16, y: u16 }

    /// A gladiator on the arena's sand (`commons_sim::arena`): where (arena
    /// tiles ×100) and aiming where (a fraction of a full turn), health,
    /// stamina and rage (0–100), what they're doing (`arena::act`) and for
    /// how long (ms), how charged a heavy blow is (0–100), `flags`
    /// (`arena::flag`), what they're holding (`arena::gift`), and `fix`:
    /// bumped when the server puts them somewhere (the client takes its word);
    /// their class (`arena::kit`, with `kit::PICKED` once picked this round).
    ArenaFighter { id: u32, x: u16, y: u16, aim: u16, hp: u16, stamina: u8, rage: u8, act: u8, act_ms: u16, charge: u8, flags: u8, holding: u8, fix: u8, kit: u8, buffs: u8 }

    /// A lion on the sand (`commons_sim::arena::lion`): where (arena tiles ×100),
    /// which way it faces, its health, what it's doing and for how long (ms),
    /// and where its pounce comes down.
    /// (`kind`: 0 a lion, 1 the scorpion.)
    ArenaLion { id: u8, kind: u8, x: u16, y: u16, aim: u16, hp: u8, act: u8, act_ms: u16, to_x: u16, to_y: u16, item: u8 }

    /// An acid cloud over the sand: where (arena tiles ×100, x from `arena::ACID_OFF` off the west edge).
    ArenaCloud { id: u8, x: u16, y: u16 }

    /// A gift the crowd threw in (`commons_sim::arena::gift`): where (arena tiles ×100), and how long till it lands (ms).
    ArenaGift { kind: u8, x: u16, y: u16, lands_ms: u16 }

    /// A gladiator's round (`ArenaStats`): fighters knocked down, damage
    /// dealt (hits and wall slams), blows landed, damage taken and times
    /// downed; and over the whole match so far, knockdowns and damage.
    ArenaStat { id: u32, kills: u8, damage: u16, hits: u16, taken: u16, downs: u8, match_kills: u16, match_damage: u32 }

    /// Someone on the paintball field (`commons_sim::paintball`): where
    /// (field tiles ×100), aiming where (a fraction of a full turn), paint
    /// left (`hp`) and balls in the hopper, `flags` (`paintball::flag`),
    /// their power-up and how long it has left, how long till they're back
    /// in (when out), till their roll is ready and their reload done (ms),
    /// their outs, times out and streak, and `fix`: bumped when the server
    /// puts them somewhere (the client then takes its word for where).
    PbPlayer { id: u32, team: u8, x: u16, y: u16, aim: u16, hp: u8, ammo: u8, flags: u8, power: u8, power_ms: u16, respawn_ms: u16, dash_ms: u16, reload_ms: u16, kills: u8, deaths: u8, streak: u8, fix: u8, class: u8 }

    /// A paintball team's flag (Capture the Flag; by team): where it is (field tiles ×100),
    /// who has it (0: nobody), and whether it's on its stand.
    PbFlag { x: u16, y: u16, carrier: u32, home: bool }

    /// A paintball control point (Control Point): its middle (field tiles ×100), its ring
    /// (tiles ×10), what it scores a second (×10), whose it is (2: nobody's) and how far
    /// it's taken (0 all Blue's, 100 nobody's, 200 all Red's).
    PbPoint { x: u16, y: u16, r: u8, value: u8, owner: u8, progress: u8 }

    /// A paintball power-up waiting on its pad (field tiles ×100).
    PbPickup { kind: u8, x: u16, y: u16 }

    /// A line on the skatepark's board (`SkateBoard`): who, and their score.
    SkateEntry { name: String, points: u32 }

    /// A ball in a mini golf 1v1 (`GolfDuel`): where it is on the hole (px,
    /// from its cell's top left) and `golf::*` (at rest, holed).
    GolfDuelBall { x: u16, y: u16, state: u8 }

    /// Someone in the zone, for the map (`MapDots`): where they stand, their name, and whether a bot.
    MapDot { id: u32, x: u16, y: u16, name: String, bot: bool }

    /// Everything a client needs to render another avatar, including any
    /// walk in progress so it can be simulated locally, and what it signals
    /// to others (`mood::*`). `style` is what they wear from the mall (v7):
    /// outfit, hat, accessory and skin codes, a byte each, 0 for none.
    /// `pet` is the pet out on a walk with them (v8): the pet's code, 0 for
    /// none. `vehicle` is what they're riding (v9; `commons_sim::vehicles`
    /// codes), 0 when on foot. `tool` is the rod (low four bits) and watering
    /// can (high four) they use (v10; 0: the plain ones).
    EntityInfo {
        id: u32,
        name: String,
        look: u32,
        style: u32,
        pet: u32,
        vehicle: u8,
        tool: u8,
        x: u16,
        y: u16,
        state: u8,
        speed_x10: u8,
        t0: u32,
        // sprint_in: the walk breaks into a sprint this many ms after t0 (0: never).
        sprint_in: u16,
        path: Vec<Tile>,
        mood: u8,
        // away: away from the keyboard (see `Away`), shown dozing on their feet.
        away: bool,
        // reading: the library book open in their hands (v18; 0: none).
        reading: u32,
        // calling: on a phone call, phone at their ear (v19).
        calling: bool,
        // bot: a bot playing as a player (botswarm's, Davidd): shown with a badge.
        bot: bool,
    }
}

message_enum! {
    /// Client → server.
    ClientMsg {
        /// `device`: a random number this browser keeps, telling a second tab
        /// of yours (which takes over) from someone else using your name.
        1 Hello { join_token: String, version: u16, view_w: u8, view_h: u8, device: u32 }
        /// `sprint`: run there (outdoors; asked for by a double tap or double key press).
        2 MoveTo { x: u16, y: u16, sprint: bool }
        3 Emote { emote: u8 }
        4 ChatSay { text: String }
        5 Ping { client_t: u32 }
        /// Sit on a seat (a bench tile index, `y * width + x`) or on the
        /// ground with [`SEAT_GROUND`]. Sent while walking to an adjacent
        /// tile, it takes effect on arrival.
        6 Sit { seat: u32 }
        7 Stand {}
        /// A table-game move in UCI notation (`e2e4`, `e7e8q`), or the
        /// actions `new` (rematch after a finished game) and `resign`.
        8 GameMove { table: u32, uci: String }
        /// Cast a line at water tile (x, y), standing within 2 tiles of it.
        9 FishCast { x: u16, y: u16, magnet: bool }
        /// Reel in after a bite; `quality` 0–1000 is the timing mini-game score.
        10 FishReel { quality: u16 }
        /// Garden plot action (`plot_action::*`); `item` is the seed to plant.
        11 PlotAction { x: u16, y: u16, action: u8, item: u32 }
        /// Place a furniture item at (x, y) in your home or front yard, turned
        /// `rot`: the way it faces in its low two bits (0 toward you, 1 right,
        /// 2 away, 3 left); bit 2 sets it half a tile right of the tile, bit 3
        /// half a tile down (placed finer than whole tiles; it still stands on
        /// the tile).
        12 Place { item: u32, x: u16, y: u16, rot: u8 }
        /// Pick up the furniture at (x, y) in your home.
        13 Pickup { x: u16, y: u16 }
        /// Play a note at the bandstand (`instrument::*`, `pitch` 0–7 of a
        /// pentatonic scale) on shared beat `beat` (server time / `BEAT_MS`).
        14 JamNote { instrument: u8, pitch: u8, beat: u32 }
        /// Paint one cell (`y * EASEL_SIZE + x`) of an easel's canvas with a
        /// palette colour (0 erases). Saving goes through the API; this is
        /// the live relay to people nearby.
        15 Paint { easel: u8, cell: u16, color: u8 }
        /// Show others how you'd like company (`mood::*`; 0 clears).
        16 SetMood { mood: u8 }
        /// Offer avatar `to` something done together (`together::*`).
        17 Offer { to: u32, kind: u8 }
        /// Accept `from`'s offer.
        18 Accept { from: u32, kind: u8 }
        /// Release a sky lantern carrying a short wish.
        19 SkyLantern { text: String }
        /// You changed clothes (saved through the API); show it to people nearby.
        20 SetLook { look: u32 }
        /// Your pick in a rock paper scissors match (`rps::ROCK`…).
        22 RpsPick { pick: u8 }
        /// Order at the bar (`drink::*`): a beer (coins) or a glass of water.
        23 Drink { kind: u8 }
        /// Take a cue at the pool table: against the bar's bot, or wait for
        /// someone to play you.
        24 PoolJoin { vs_bot: bool }
        /// Put the cue down (forfeits a game in progress).
        25 PoolLeave {}
        /// Your shot: direction as a fraction of a full turn (0–65535) and
        /// power 0–1000.
        26 PoolShoot { angle: u16, power: u16 }
        /// Play the arcade cabinet `cab` (its index among the map's
        /// cabinets): against its bot, or wait for someone to join.
        27 ArcadeJoin { cab: u8, vs_bot: bool }
        /// Step away from cabinet `cab` (forfeits a game in progress).
        28 ArcadeLeave { cab: u8 }
        /// A move or control at cabinet `cab` (`arcade::*` says what
        /// `value` means for each game).
        29 ArcadeInput { cab: u8, value: u16 }
        /// Where you are aiming while it is your shot at the pool table
        /// (`angle` as `PoolShoot`) and how far the cue is drawn back
        /// (`pull` 0–1000), so the people watching see you line it up.
        30 PoolAim { angle: u16, pull: u16 }
        /// You've been away from the keyboard a while (no input for a
        /// minute), or you're back. Others see you doze off on your feet.
        31 Away { away: bool }
        /// A smack at your fish flopping on the bank (`fish_event::FLOP`).
        32 FishHit {}
        /// You opened a library book (its Gutenberg number), or closed it (0).
        /// Others see it in your hands and can open the same one.
        33 Reading { book: u32 }
        /// You're on a phone call (true) or hung up; others see the phone at your ear.
        34 Calling { on: bool }
        // Going through a door to `zone` (arriving by `arrive`, a building or ""),
        // so whoever follows you comes along.
        35 Going { zone: String, arrive: String }
        /// Throw one of your glimmer lures into the water at (`x`, `y`).
        36 ThrowLure { x: u16, y: u16, kind: u8 }
        /// Step up to bowling lane `lane` (0-based, in map order): take on the
        /// bot, or wait for someone (or join whoever is waiting).
        37 BowlJoin { lane: u8, vs_bot: bool }
        38 BowlLeave { lane: u8 }
        /// Bowl: where the ball meets the pins (`aim` 0–2000, 1000 the
        /// middle) and how hard (`power` 0–1000).
        39 BowlRoll { lane: u8, aim: u16, power: u16 }
        /// The arena: take one of the four places (mid-match, a bot's).
        40 ArenaJoin {}
        /// Give up your place (a bot takes it mid-match).
        41 ArenaLeave {}
        /// Where you are on the sand (arena tiles ×100) and aim, a few times a
        /// second; `reach`: how far off the mouse is (as `ArenaAct`).
        42 ArenaMove { x: u16, y: u16, aim: u16, reach: u16 }
        /// A move (`commons_sim::arena::input`), aimed (or, a roll, headed) at
        /// `aim`; `reach`: how far off the mouse is (hundredths of a tile, 0:
        /// unknown), the furthest the Goliath's stomp will leap.
        43 ArenaAct { act: u8, aim: u16, reach: u16 }
        /// Open a lucky crate from your bag.
        44 OpenCrate {}
        /// The Lake's rowboats (`boat::*` op): rent one at the boat hire, or
        /// get out (the captain takes everyone ashore; a passenger hops off).
        45 Boat { op: u8 }
        /// Paintball: take a place on a team (0 Blue, 1 Red, 2 either). In a
        /// match, you take a bot's place.
        46 PbJoin { team: u8 }
        /// Give up your place (a bot takes it mid-match).
        47 PbLeave {}
        /// Start the match (you have a place): `bots` fill the empty ones.
        48 PbStart { bots: bool }
        /// Where you are on the field (tiles ×100) and aim, a few times a second.
        49 PbMove { x: u16, y: u16, aim: u16 }
        /// You fired shot `shot` (your own count) from (x, y) toward `aim`.
        50 PbFire { shot: u16, x: u16, y: u16, aim: u16 }
        /// A dodge roll.
        51 PbDash {}
        /// Reload now.
        52 PbReload {}
        /// Start the arena's match (you have a place): `bots` fill the empty ones.
        53 ArenaStart { bots: bool }
        /// In the arena's lobby: a bot in place `slot` (`on`), or taken out.
        54 ArenaBot { slot: u8, on: bool }
        /// In the arena's lobby: how good the bots are (0 easy, 1 medium, 2 hard).
        55 ArenaLevel { level: u8 }
        /// In the Splat Yard's lobby: a bot in place `slot` (`on`), or taken out.
        56 PbBot { slot: u8, on: bool }
        /// In the Splat Yard's lobby: how good the bots are (0 easy, 1 medium, 2 hard).
        57 PbLevel { level: u8 }
        /// In the arena's lobby: the kind of match (0 classic, 1 Goliath) and,
        /// for Goliath mode, whose place is the Goliath's.
        58 ArenaMode { mode: u8, goliath: u8 }
        /// In the arena's lobby: classes on or off (each round begins with a choice of one).
        59 ArenaKits { on: bool }
        /// Your class for the round (`arena::kit`), while they're being chosen.
        60 ArenaKit { kit: u8 }
        /// The arena's sign opened: the bots' own match (if one's on) is called off.
        61 ArenaLobby {}
        /// In the arena's lobby: the wheel of classes on or off (it picks everyone's at the match's start).
        62 ArenaWheel { on: bool }
        /// Watching a round: which disaster you'd have Caesar send (`arena::disaster`).
        67 ArenaVote { kind: u8 }
        /// In the arena's lobby: the round's disasters (and the stone wheel) on or off.
        68 ArenaDisasters { on: bool }
        /// A spectator's bet on the round (`arena::Match::side_of`).
        69 ArenaBet { pick: u8 }
        /// In the lobby: to place `slot`, if it's empty or a bot's.
        70 ArenaSwitch { slot: u8 }
        /// The salvage game done: whether the glinting thing came up, and
        /// which of the other junk (bit `i`: `SalvageJunk.items[i]`) came with it.
        63 SalvageReel { target: bool, extras: u8 }
        /// At home: turn the piece at (x, y) on or off (a lamp, the TV…).
        64 UseObject { x: u16, y: u16 }
        /// At home: a fish from your bag into the tank at (x, y), or the
        /// `index`th one back out.
        65 TankPut { x: u16, y: u16, fish: u32 }
        66 TankTake { x: u16, y: u16, index: u8 }
        /// At home: a pinch of fish food for the tank at (x, y).
        71 TankFeed { x: u16, y: u16 }
        /// The skatepark (`skate`): on a board (true) or off it.
        /// `kit`: how your board's built, as others see it (the client's
        /// own packing: deck, wheels, trail…); sent again on a board to change it.
        72 SkateOn { on: bool, kit: u32 }
        /// Where you are on your board, as you skate (map tiles ×100, the
        /// height off the ground in px, which way you're headed as a fraction
        /// of a full turn), your pose (`skate::pose`) and the trick you're
        /// doing (the client's own numbering, shown to others as it is).
        /// `sent`: when you sent it (your clock, ms, wrapping), so others play
        /// your moves back evenly however the network bunches them; `kit`: as
        /// `SkateOn` (a move from someone the park's lost puts them back on).
        73 SkateMove { x: u16, y: u16, z: u8, dir: u16, pose: u8, trick: u8, spin: u16, sent: u16, kit: u32 }
        /// A combo landed (or a bail, or a timed run over: `skate::score`),
        /// what it was worth, and its name ("Kickflip + 50-50 Grind").
        74 SkateScore { kind: u8, points: u32, label: String }
        /// Dusty's daily quests: quest `slot` (0 the easy one, 1, 2 the hard
        /// one) of `day` (days since 1970, UTC) done, its coins to be paid
        /// (`skate::QUEST_COINS`; once a day each).
        75 SkateQuest { day: u32, slot: u8 }
        /// A 1v1 (two skaters, a 60-second run each, the higher score wins):
        /// looking for someone to take on (`bot`: the park's bot, at once),
        /// or (`join` false) not any more, or giving one up. `grinds`: only
        /// grinds count (paired only with someone else after the same).
        76 SkateDuel { join: bool, bot: bool, grinds: bool }
        /// Your score in the 1v1 so far (passed on to whoever you're up
        /// against); `done`: your minute's up, that's your score.
        77 SkateDuelScore { points: u32, done: bool }
        /// Watching the outdoor paintball's bot match: a bet on a team (0 Blue, 1 Red).
        78 PbBet { pick: u8 }
        /// Paintball: the class you play as (0 Assault, 1 Sniper, 2 Shotgun, 3 Machine Gun),
        /// at once in the lobby, from your next life in a match.
        79 PbClass { class: u8 }
        /// Paintball, in the lobby: the mode (0 Team Splat, 1 Capture the Flag, 2 Control Point,
        /// 3 Goliath, 4 Free-for-all).
        80 PbMode { mode: u8 }
        /// Mini golf (the Fairground's course; played client side): your ball's
        /// where it is (world px), at which hole, how many strokes you're on,
        /// and `golf::*` (at rest, rolling, holed; or none: stopped playing).
        81 GolfBall { hole: u8, x: u16, y: u16, strokes: u8, state: u8 }
        /// A round played out: your strokes at each of the nine holes.
        82 GolfCard { strokes: Vec<u8> }
        /// Today's best rounds, please (a `GolfBoard`).
        83 GolfBoardAsk {}
        /// A mini golf 1v1, your turn: both balls as your putt leaves them
        /// (yours first; it can knock theirs), now and then as they roll and
        /// (`done`) once they've stopped; `penalty`: strokes on (in the water).
        84 GolfDuelShot { balls: Vec<GolfDuelBall>, done: bool, penalty: u8 }
        /// Out of your 1v1 (it's theirs).
        85 GolfDuelLeave {}
        /// A 1v1 against the golf bot (`golf::BOT`), there at the course: you
        /// and it turn about as with a person, your client putting for it.
        86 GolfDuelBot {}
        /// A 1v1 against whoever comes (`on`; false: not waiting any more):
        /// with someone already waiting at the course, straight into it with
        /// them (them first); else you wait there till someone does.
        87 GolfDuelSeek { on: bool }
        /// A smack at the fish your pet pulled out, flopping on the bank
        /// (`fish_event::PET_FLOP`), as `FishHit` is at your own.
        88 PetFishHit {}
        /// Where your pet's off to on its own (tiles ×10), and why (`pet_goal`):
        /// told when it changes (and now and then while it lasts), so everyone
        /// sees it there. (At your heels, its spot is everyone's own reckoning.)
        89 PetGoal { x: u16, y: u16, kind: u8 }
        /// Treat Catch (`PetDuo`): your pet's across the lawn at `x` (0–1000),
        /// for your partner to see; and you caught treat `treat`.
        90 PetDuoMove { x: u16 }
        91 PetDuoCatch { treat: u16 }
        /// Bounce Buddies (`PetBounce`): your press for landing `n`, how close to
        /// it you were (`pet_bounce`: 0 missed, 1 good, 2 great, 3 perfect; `OFF`: not on the plank).
        92 PetBounceTap { n: u16, q: u8 }
        /// Your pet's across at `x` (0–1000), up there; caught star `k` of flight `n`.
        93 PetBounceAt { x: u16 }
        94 PetBounceStar { n: u16, k: u8 }
        /// You'd like another game (`on`), or you're done with it.
        95 PetBounceAgain { on: bool }
        /// Scuba diving (played client side): where you are in the dive (world
        /// px of the dive's own picture), in which pond (the client's key for
        /// it), your pose (which way, and your kick), how you're tilted
        /// (0–255 round a half turn), and `state` (1 down there, 0 come up).
        96 ScubaMove { pond: u32, x: u16, y: u16, pose: u8, tilt: u8, state: u8 }
        /// Scuba diving together: what your dive has to tell the others in pond
        /// `pond` (a short JSON, the client's own): the creatures you're running
        /// for everyone (where they are, what they're doing), your harpoon and
        /// grapple line, your shots into a creature someone else is running.
        97 ScubaSync { pond: u32, data: String }
    }
}

message_enum! {
    /// Server → client.
    ServerMsg {
        1 Welcome { zone: String, instance: u16, self_id: u32, server_t: u32 }
        2 CellEnter { cell: u16, entities: Vec<EntityInfo> }
        /// `ids` lists the entities in the cell, so the client can drop them
        /// without tracking cell membership itself.
        3 CellLeave { cell: u16, ids: Vec<u32> }
        4 Spawn { entity: EntityInfo }
        5 Despawn { id: u32 }
        /// `path` holds corner waypoints only; the avatar walks straight
        /// lines between them, starting at `path[0]` at time `t0`.
        6 MoveStart { id: u32, speed_x10: u8, t0: u32, sprint_in: u16, path: Vec<Tile> }
        7 Snap { id: u32, x: u16, y: u16 }
        8 EmoteShown { id: u32, emote: u8 }
        9 ChatBubble { id: u32, text: String }
        10 Pong { client_t: u32, server_t: u32 }
        11 Error { code: u16, message: String }
        /// Posture change (`state::*`); `x`/`y` is where the avatar now is.
        12 StateChange { id: u32, state: u8, x: u16, y: u16 }
        /// Full state of a table game. `white`/`black` are entity ids (0 =
        /// empty seat); `legal` lists the side to move's UCI moves.
        13 GameState {
            table: u32,
            status: u8,
            white: u32,
            black: u32,
            fen: String,
            last: String,
            legal: Vec<String>,
        }
        /// What the big screen is showing. Clients play `source` from
        /// `(now - started_t)` so everyone sees the same moment.
        14 ScreenState { screen: u32, title: String, source: String, started_t: u32, duration_ms: u32 }
        /// Fishing progress (`fish_event::*`) for avatar `id`; `item` is the catch.
        15 FishEvent { id: u32, kind: u8, x: u16, y: u16, item: u32 }
        /// A garden plot; `plant` 0 means empty. `stage_ms` is how long each
        /// stage takes and `stage_left_ms` the time left in the current one
        /// (meaningful only while `watered`).
        16 PlotState {
            x: u16,
            y: u16,
            plant: u32,
            stage: u8,
            watered: bool,
            owner: String,
            stage_left_ms: u32,
        }
        /// Furniture at (x, y); `item` 0 means removed.
        17 ObjectUpdate { x: u16, y: u16, item: u32, rot: u8 }
        /// Your inventory changed: `added` received now, `total` held, and
        /// whether it's a first-ever find for the album.
        18 Granted { item: u32, added: u16, total: u32, first: bool }
        /// Someone nearby played a note; play it on `beat`.
        19 JamNote { id: u32, instrument: u8, pitch: u8, beat: u32 }
        /// Someone painted an easel cell.
        20 Painted { id: u32, easel: u8, cell: u16, color: u8 }
        /// The pitch's ball: at (`x`, `y`) at time `t0`, moving at (`vx`,
        /// `vy`) and slowing by `BALL_FRICTION`. Positions are in
        /// 1/`BALL_UNITS` tiles; velocities in 1/`BALL_UNITS` tiles per
        /// second, offset by `BALL_V_OFFSET` (they can be negative). `left`
        /// and `right` are the goals scored at each end.
        21 Ball { x: u16, y: u16, vx: u16, vy: u16, t0: u32, left: u8, right: u8 }
        /// Avatar `id` changed its mood.
        22 MoodShown { id: u32, mood: u8 }
        /// `from` offers you something together; answer with `Accept`.
        23 Offered { from: u32, kind: u8 }
        /// `a` and `b` do something together (a hug, a high five, a dance).
        24 Together { a: u32, b: u32, kind: u8 }
        /// Someone nearby released a sky lantern from (x, y).
        25 LanternRise { id: u32, x: u16, y: u16, text: String }
        /// Avatar `id` changed its look (and what it wears from the mall),
        /// took its pet out or home, got on or off something to ride, or
        /// picked up another rod or watering can.
        26 LookChanged { id: u32, look: u32, style: u32, pet: u32, vehicle: u8, tool: u8 }
        /// A rock paper scissors match between `a` and `b` (`rps::*` phase).
        /// While choosing, picks are hidden (0) and `ends_t` is the deadline;
        /// at the reveal they show what each chose (0: didn't choose in time).
        27 Rps { a: u32, b: u32, phase: u8, a_pick: u8, b_pick: u8, ends_t: u32 }
        /// Avatar `id` is a little woozy for `ms` (0: sober again).
        28 Woozy { id: u32, ms: u32 }
        /// The pool table: players `a` and `b` (0: empty; `pool::BOT`: the
        /// bar's bot), whose `turn` (0 a, 1 b), `groups` (0 open, or a's
        /// group: `pool::SOLIDS`/`STRIPES`), `status` (`pool::*`) and the
        /// balls. `shot` counts shots, so clients can match it to `PoolShot`.
        /// `hole`: the pocket (0–5: top left, top middle, top right, then
        /// the bottom row) whoever's shot it is must sink the 8 in, once
        /// they've cleared their group (where their last ball went); 255 until then.
        29 PoolState { a: u32, b: u32, turn: u8, groups: u8, status: u8, shot: u32, hole: u8, balls: Vec<PoolBall> }
        /// `by` played shot number `shot`: the cue ball leaves at (`vx`,
        /// `vy`) units/s, each offset by `pool::V_OFFSET`. Clients replay it from the last state with the
        /// shared physics; the next `PoolState` is where everything stopped.
        30 PoolShot { by: u32, vx: u16, vy: u16, shot: u32 }
        /// Arcade cabinet `cab` running game `kind`: players `a` and `b`
        /// (0: empty; `arcade::BOT`), `status` (`arcade::*`), whose `turn`
        /// (0 a, 1 b) and the game's own `data` (see `arcade`). `t0` is the
        /// server time `data` describes (Pong's ball).
        31 ArcadeState { cab: u8, kind: u8, a: u32, b: u32, status: u8, turn: u8, t0: u32, data: Vec<u16> }
        /// `by` (a player, or `pool::BOT`) lining up their shot: the cue at
        /// `angle`, drawn back `pull` (as `PoolAim`).
        32 PoolAim { by: u32, angle: u16, pull: u16 }
        /// Avatar `id` went away from the keyboard, or came back (as `Away`).
        33 AwayChanged { id: u32, away: bool }
        /// Avatar `id` opened library book `book`, or closed it (0).
        34 ReadingShown { id: u32, book: u32 }
        /// Avatar `id` is on a phone call, or hung up.
        35 CallingShown { id: u32, on: bool }
        // Avatar `id` went through a door to `zone` (as `Going`): their followers come after them.
        36 Went { id: u32, zone: String, arrive: String }
        /// A glimmer lure in the water at (`x`, `y`) until instance time `ends`:
        /// lines cast into the circle round it bite rarer fish.
        37 LureShown { x: u16, y: u16, ends: u32, kind: u8 }
        /// How a bowling lane stands (`bowl::*` status): who's playing, whose
        /// frame and ball, the pins up, and every roll so far (pins each).
        38 BowlState { lane: u8, a: u32, b: u32, status: u8, turn: u8, frame: u8, ball: u8, standing: u16, shot: u32, rolls_a: Vec<u8>, rolls_b: Vec<u8> }
        /// A roll: the ball goes down the lane to `aim` at `power` (as
        /// `BowlRoll`) and the pins in `knocked` (a mask) fall; the next
        /// `BowlState` follows.
        39 BowlRolled { lane: u8, by: u32, aim: u16, power: u16, knocked: u16, shot: u32 }
        /// How the arena stands (`commons_sim::arena` status): the time left in
        /// this phase, the round, how far the ring of fire has closed (×1000 of
        /// the ring; 1150 is not at all), each spike plate (0 down, 1 rattling,
        /// 2 up), who has each place (0 free) and their crowns, the fighters,
        /// the gifts, and the round's (or match's) winner; the bots' level, the kind of
        /// match, classes on, and how long left to pick one. Every tick of a match.
        40 ArenaState { status: u8, now: u32, phase_ms: u32, round: u8, fire: u16, spikes: Vec<u8>, slots: Vec<u32>, crowns: Vec<u8>, fighters: Vec<ArenaFighter>, gifts: Vec<ArenaGift>, winner: u32, level: u8, mode: u8, goliath: u8, kits: bool, choose_ms: u16, exhibition: bool, wheel: bool, disaster: u8, disaster_stage: u8, disaster_ms: u16, disaster_votes: Vec<u8>, disaster_pool: u8, lava: u16, lions: Vec<ArenaLion>, disasters: bool, clouds: Vec<ArenaCloud>, bet_ms: u16, bets: Vec<u8>, bet_pay: u16 }
        /// Something happened (`commons_sim::arena::ev`): `a`, `b`, `n`, `m` as
        /// each says, at (x, y) (arena tiles ×100), and a knock (`vx`, `vy`:
        /// tiles a second ×100, + 32768).
        41 ArenaEvent { kind: u8, a: u32, b: u32, x: u16, y: u16, n: u16, m: u16, vx: u16, vy: u16 }
        /// A lucky crate sits at (`x`, `y`) till instance time `moves` (then it
        /// turns up somewhere else): walk up to it to pick it up.
        42 LuckyShown { x: u16, y: u16, moves: u32 }
        /// Avatar `id` picked up the lucky crate at (`x`, `y`) (it's gone).
        43 LuckyFound { id: u32, x: u16, y: u16 }
        /// Your lucky crate held `coins`.
        44 LuckyOpened { coins: u16 }
        /// The boat you're in (sent to everyone aboard): its captain, who
        /// sits where (`seats`, front to back), and the instance time the
        /// hire runs out. `captain` 0: you're ashore again.
        45 BoatState { captain: u32, until: u32, seats: Vec<u32> }
        /// The paintball match (`commons_sim::paintball` status): the time
        /// left in this phase, the score, who has each place (Blue's three,
        /// then Red's; 0 free), everyone on the field, the pads' power-ups,
        /// and (when it's over) the winners (0 Blue, 1 Red, 2 a draw). Out in
        /// the city, when nobody's playing the bots put on a match of their
        /// own (`exhibit`, its `round`): bets on a team are open `bet_ms` more
        /// (stakes on each so far, `bets`; a winning one pays `bet_pay`).
        /// `classes`: the class each place plays as (picked, or a bot's). `mode`
        /// (`paintball::mode`) and the score that wins it; Capture the Flag's
        /// flags; Control Point's points; Free-for-all's winner (0: none, or a
        /// draw); Goliath's giant (0: none).
        46 PbState { status: u8, now: u32, phase_ms: u32, blue: u8, red: u8, winner: u8, slots: Vec<u32>, players: Vec<PbPlayer>, pickups: Vec<PbPickup>, level: u8, round: u32, exhibit: bool, bet_ms: u16, bets: Vec<u16>, bet_pay: u16, classes: Vec<u8>, mode: u8, to_win: u8, flags: Vec<PbFlag>, points: Vec<PbPoint>, winner_id: u32, giant: u32 }
        /// A shot fired: bit 0 of `kind` bouncing, bit 1 a Spread power-up's, bits 2–3 the
        /// shooter's class (`paintball::pellets` says the balls).
        47 PbShot { by: u32, shot: u16, x: u16, y: u16, aim: u16, kind: u8 }
        /// Something happened (`paintball::ev`): `a` and `b` as each says, at (x, y), `n` the ball or a count.
        48 PbEvent { kind: u8, a: u32, b: u32, x: u16, y: u16, n: u16 }
        /// To the one with the magnet down, as it finds something: the other
        /// junk lying about it on the bottom (theirs too, if they grab it).
        49 SalvageJunk { items: Vec<u32> }
        /// A piece of furniture at (x, y) turned on or off.
        50 ObjectOn { x: u16, y: u16, on: bool }
        /// What a fish tank at (x, y) holds (fish item ids).
        51 TankFish { x: u16, y: u16, fish: Vec<u32> }
        /// When the tank at (x, y) was last fed (unix seconds).
        59 TankFed { x: u16, y: u16, fed: u32 }
        /// What stands on the table at (x, y) (0: nothing).
        52 ObjectTop { x: u16, y: u16, item: u32, rot: u8 }
        /// The Glowroot Labyrinth, for a newcomer: which lanterns are lit and
        /// which gates are open (their numbers), which glimmers you've found
        /// and which heartstones you're attuned to (a bit each), how many found
        /// the way up today, and whether you have.
        53 LabState { lit: Vec<u8>, gates: Vec<u8>, found: u8, attuned: u8, finishers: u16, out: bool }
        /// Something happened in the labyrinth (`lab::*`): `id` lit lantern `n`,
        /// found glimmer `n` or was attuned to heartstone `n` (those two to them
        /// alone), found the way up (`n`th today), or was caught by a wisp; gate
        /// `n` opened or shut.
        54 LabEvent { kind: u8, id: u32, n: u16 }
        /// Your bet's down (`pick`, paying `pays` if it's good).
        55 ArenaBetPlaced { pick: u8, pays: u16 }
        /// How your bet came out: `coins` back (0: lost), the stake only if
        /// `refund` (the round came to nothing).
        56 ArenaBetSettled { coins: u16, refund: bool }
        /// Nobody started the match: you've been stood down from your place.
        57 ArenaStoodDown {}
        /// Someone got on a board at the skatepark (or off it).
        60 Skating { id: u32, on: bool }
        /// A skater where they are now (as `SkateMove`).
        61 Skater { id: u32, x: u16, y: u16, z: u8, dir: u16, pose: u8, trick: u8, spin: u16, sent: u16, kit: u32 }
        /// A skater's combo landed, bail or run over (as `SkateScore`).
        62 SkateEvent { id: u32, kind: u8, points: u32, label: String }
        /// The skatepark's board: today's best timed runs and best combos.
        63 SkateBoard { runs: Vec<SkateEntry>, combos: Vec<SkateEntry> }
        /// A daily quest's coins paid (`already`: it was, before).
        64 SkateQuestPaid { day: u32, slot: u8, coins: u16, already: bool }
        /// Your 1v1: `phase` (`skate::duel`), who you're up against (0: the
        /// bot) and their name, (starting) how long till it goes (ms), and
        /// whether only grinds count.
        65 SkateDuelState { phase: u8, opp: u32, name: String, start_in: u16, grinds: bool }
        /// The other skater's score in your 1v1 so far.
        66 SkateDuelScore { points: u32 }
        /// Your 1v1's over: both scores, and how it went (`skate::duel` results).
        67 SkateDuelEnd { mine: u32, theirs: u32, result: u8 }
        /// Your bet on the outdoor paintball's bot match is taken (`pick`: the team), and what it pays.
        68 PbBetPlaced { pick: u8, pays: u16 }
        /// The bot match is decided: what your bet won (0: lost), or (`refund`) your stake back.
        69 PbBetSettled { coins: u16, refund: bool }
        /// Everyone in the zone, for the map (every couple of seconds; nearby
        /// avatars still come as entities): so people out of view, across
        /// town, stay on the map.
        70 MapDots { dots: Vec<MapDot> }
        /// Someone's mini golf ball (as `ClientMsg::GolfBall`).
        71 GolfBall { id: u32, hole: u8, x: u16, y: u16, strokes: u8, state: u8 }
        /// Today's best mini golf rounds (`points`: strokes for the nine, fewest first).
        72 GolfBoard { rounds: Vec<SkateEntry> }
        /// Your mini golf 1v1 (`a` the one who asked, red; `b` blue): the
        /// hole (1–9), whose turn, both balls (`a`'s first), the strokes so
        /// far (`a`'s nine then `b`'s), and `over` (`winner` 0: a draw).
        73 GolfDuel { a: u32, b: u32, hole: u8, turn: u32, balls: Vec<GolfDuelBall>, strokes: Vec<u8>, over: bool, winner: u32 }
        /// The other player's putt rolling (both balls, as `GolfDuelShot`).
        74 GolfDuelRoll { balls: Vec<GolfDuelBall> }
        /// Who's waiting at the mini golf for someone to take them on in a 1v1
        /// (`GolfDuelSeek`; 0: nobody): to everyone at the course as it changes.
        75 GolfSeeking { id: u32 }
        /// Avatar `id`'s pet (`pet_skill::DIG`) dug up `coins` at (x, y) out on a walk.
        76 PetDug { id: u32, x: u16, y: u16, coins: u16 }
        /// A gladiator round's over (round `round`, won by `winner`, 0 for
        /// nobody; `over`: the match too): how each fighter did.
        77 ArenaStats { round: u8, winner: u32, over: bool, rows: Vec<ArenaStat> }
        /// Avatar `id`'s pet is off to (x, y) (tiles ×10) on its own (`pet_goal`; `NONE`: back at heel).
        78 PetGoal { id: u32, x: u16, y: u16, kind: u8 }
        /// A game of Treat Catch (`together::PET_DUO`), `a` and `b` and their pets:
        /// its treats from `seed`, falling from instance time `start` for `ms`.
        79 PetDuo { a: u32, b: u32, seed: u32, start: u32, ms: u32 }
        /// Your partner's pet moved (`PetDuoMove`), or caught a treat.
        80 PetDuoMove { id: u32, x: u16 }
        81 PetDuoCatch { id: u32, treat: u16 }
        /// The game's over: the two of you caught `score`; your pets are friends
        /// to `friendship` (level `level`); `counted`: today's games still grow it.
        82 PetDuoOver { score: u16, friendship: u16, level: u8, counted: bool, xp: u16 }
        /// A game of Bounce Buddies (`together::PET_BOUNCE`), `a` and `b` and their
        /// pets (`a`'s flies first): its stars from `seed`, from instance time
        /// `start`; `best` is their best score together.
        83 PetBounce { a: u32, b: u32, seed: u32, start: u32, best: u32 }
        /// Your partner's press, steering and star (`PetBounceTap` and so on; `hearts`: left now).
        84 PetBounceTap { id: u32, n: u16, q: u8 }
        85 PetBounceAt { id: u32, x: u16 }
        86 PetBounceStar { id: u32, n: u16, k: u8, hearts: u8 }
        /// Landing `n`, the two presses put together: how high the next flight
        /// goes, and how the game stands.
        87 PetBounceBeat { n: u16, height: u16, hearts: u8, combo: u16, score: u32 }
        /// It's over: `record` if it beat their best together (`best`, now).
        88 PetBounceOver { score: u32, bounces: u16, height: u16, best: u32, record: bool, friendship: u16, level: u8, counted: bool, xp: u16 }
        /// Your partner would like another game, or (`on` not) they're done.
        89 PetBounceAgain { id: u32, on: bool }
        /// Someone diving nearby (as `ClientMsg::ScubaMove`).
        90 Diver { id: u32, pond: u32, x: u16, y: u16, pose: u8, tilt: u8, state: u8 }
        /// Someone diving nearby: what their dive has to tell yours (as `ClientMsg::ScubaSync`).
        91 DiverSync { id: u32, pond: u32, data: String }
    }
}

/// `LabEvent` kinds.
pub mod lab {
    pub const LIT: u8 = 1;
    pub const GLIMMER: u8 = 2;
    pub const OUT: u8 = 3;
    pub const ATTUNED: u8 = 4;
    pub const GATE_OPEN: u8 = 5;
    pub const GATE_SHUT: u8 = 6;
    pub const CAUGHT: u8 = 7;
}

/// Emote ids for `Emote` / `EmoteShown` (spec §7).
pub mod emote {
    pub const WAVE: u8 = 1;
    pub const LAUGH: u8 = 2;
    pub const CLAP: u8 = 3;
    pub const DANCE: u8 = 4;
    pub const SLEEP: u8 = 5;
    pub const CHEER: u8 = 6;
    pub const HEART: u8 = 7;
    /// The robot: a stiff, poppy dance.
    pub const ROBOT: u8 = 8;
    /// Free to everyone.
    pub const MAX: u8 = ROBOT;
    /// Playing with a toy from the mall (only with the toy: its `code`).
    pub const BUBBLES: u8 = 9;
    pub const KITE: u8 = 10;
    pub const YO_YO: u8 = 11;
    pub const PINWHEEL: u8 = 12;
    pub const TOYS: std::ops::RangeInclusive<u8> = BUBBLES..=PINWHEEL;
    /// The pet out with you does a trick it has learnt (the API's
    /// `pets::TRICKS`, in order: sit, spin, beg, roll, high five, play dead,
    /// dance, backflip, zoomies, bow). Only with a pet out.
    pub const PET_TRICKS: std::ops::RangeInclusive<u8> = 40..=49;
    /// Looking after the pet out with you, for all to see: a hug, a brush, a bath, a meal.
    pub const PET_CARE: std::ops::RangeInclusive<u8> = 50..=53;
}

/// The skatepark: what `SkateMove.pose` and `SkateScore.kind` mean.
pub mod skate {
    /// `pose`: rolling along, crouched to pop, in the air, grinding,
    /// on a manual, off the board (a bail), and powersliding (the board
    /// kicked out sideways: how far, in `spin`).
    pub mod pose {
        pub const ROLL: u8 = 0;
        pub const CROUCH: u8 = 1;
        pub const AIR: u8 = 2;
        pub const GRIND: u8 = 3;
        pub const MANUAL: u8 = 4;
        pub const BAIL: u8 = 5;
        pub const SLIDE: u8 = 6;
        pub const MAX: u8 = SLIDE;
    }
    /// `kind`: a combo landed, a bail, a timed run's final score.
    pub mod score {
        pub const COMBO: u8 = 0;
        pub const BAIL: u8 = 1;
        pub const RUN: u8 = 2;
    }
    /// The most a combo (or run) can be worth: anything more is a lie.
    pub const MAX_POINTS: u32 = 5_000_000;
    /// How many lines each of the board's lists holds.
    pub const BOARD_LINES: usize = 8;
    /// The coins a daily quest pays, by its slot (easy, medium, hard).
    pub const QUEST_COINS: [u16; 3] = [20, 35, 50];
    /// A 1v1: `SkateDuelState.phase`, `SkateDuelEnd.result`, its countdown and length (ms).
    pub mod duel {
        pub const NONE: u8 = 0;
        pub const WAITING: u8 = 1;
        pub const STARTING: u8 = 2;
        pub const LOST: u8 = 0;
        pub const WON: u8 = 1;
        pub const DRAW: u8 = 2;
        /// The other skater left (or got off their board): yours.
        pub const WALKOVER: u8 = 3;
        pub const COUNT_MS: u32 = 3_500;
        pub const RUN_MS: u32 = 60_000;
    }
}

/// Looks reserved for non-player characters (the Caretaker).
pub const NPC_LOOKS: [u32; 1] = [0xffff_fff1];

/// `SetMood.mood` / `EntityInfo.mood`.
pub mod mood {
    pub const NONE: u8 = 0;
    /// Happy to chat with anyone: come say hi.
    pub const OPEN: u8 = 1;
    /// Quiet company: sit with me, no need to talk.
    pub const QUIET: u8 = 2;
    /// Up for a game.
    pub const PLAY: u8 = 3;
    pub const MAX: u8 = PLAY;
}

/// `Offer.kind` / `Together.kind`.
pub mod together {
    pub const HUG: u8 = 1;
    pub const HIGH_FIVE: u8 = 2;
    pub const DANCE: u8 = 3;
    /// Walk after someone wherever they go (friends accept on their own).
    pub const FOLLOW: u8 = 4;
    /// Either side ends a follow; just a notice, nothing to accept.
    pub const STOP_FOLLOW: u8 = 5;
    /// A game of rock paper scissors (see `rps`); anyone may be asked.
    pub const RPS: u8 = 6;
    /// Come aboard my boat (`boat`): only from a captain with a free seat.
    pub const BOAT: u8 = 7;
    /// A 1v1 round of mini golf (`GolfDuel`), turn about: on the course only.
    pub const GOLF: u8 = 8;
    /// Treat Catch, the two of you and your pets out on a walk (`PetDuo`).
    pub const PET_DUO: u8 = 9;
    /// Bounce Buddies, the two of you and your pets on a seesaw (`PetBounce`).
    pub const PET_BOUNCE: u8 = 10;
    pub const MAX: u8 = PET_BOUNCE;
}

/// The Lake's rowboats: hired at the boat hire by the pier, rowed by their
/// captain with up to `SEATS` passengers aboard.
pub mod boat {
    /// `Boat.op`.
    pub const RENT: u8 = 1;
    pub const ASHORE: u8 = 2;
    /// What a hire costs, and how long it lasts.
    pub const PRICE: i32 = 10;
    pub const HIRE_MS: u32 = 15 * 60_000;
    /// Passengers, besides the captain.
    pub const SEATS: usize = 3;
    /// Rowing speed, in tenths of a tile a second.
    pub const SPEED_X10: u8 = 64;
    /// `EntityInfo.vehicle` of the captain (the boat drawn under them), and of
    /// the passenger in seat `n` (`PASSENGER + n`, front to back from 0).
    pub const CAPTAIN: u8 = 6;
    pub const PASSENGER: u8 = 7;

    /// Whether `vehicle` is a place in a boat (the Vespa's code comes after them).
    pub fn aboard(vehicle: u8) -> bool {
        (CAPTAIN..PASSENGER + SEATS as u8).contains(&vehicle)
    }
}

/// `ThrowLure.kind`, `LureShown.kind`.
pub mod lure {
    /// Rarer fish, in blue water.
    pub const GLIMMER: u8 = 0;
    /// Epic fish and up, in gold water.
    pub const GOLD: u8 = 1;
    /// Rarer metals for a magnet, in purple water.
    pub const MAGNET: u8 = 2;
    /// Epic metals and up for a magnet, in rose-gold water.
    pub const GOLD_MAGNET: u8 = 3;
}

/// `Drink.kind`.
pub mod drink {
    pub const BEER: u8 = 1;
    pub const WATER: u8 = 2;
    /// What a beer costs, in coins.
    pub const BEER_PRICE: i32 = 5;
    /// How long a beer makes you woozy.
    pub const WOOZY_MS: u32 = 60_000;
}

/// The bar's pool table (`PoolState`); the game itself is `commons_sim::pool`.
/// The bowling alley's lanes (`BowlState`); the game itself is `commons_sim::bowling`.
pub mod bowl {
    /// `BowlState.status`: as `pool::*`, and a tie.
    pub const EMPTY: u8 = 0;
    pub const WAITING: u8 = 4;
    pub const PLAYING: u8 = 1;
    pub const A_WON: u8 = 2;
    pub const B_WON: u8 = 3;
    pub const DRAW: u8 = 5;
    /// The alley's bot, as a player id.
    pub const BOT: u32 = 0xffff_fff8;
    /// `BowlRoll.aim`: the middle of the lane.
    pub const AIM_MIDDLE: u16 = 1000;
}

pub mod pool {
    /// `PoolState.status`: nobody at the table, one player waiting for an
    /// opponent, a game on, or won.
    pub const EMPTY: u8 = 0;
    pub const WAITING: u8 = 4;
    pub const PLAYING: u8 = 1;
    pub const A_WON: u8 = 2;
    pub const B_WON: u8 = 3;
    pub const SOLIDS: u8 = 1;
    pub const STRIPES: u8 = 2;
    /// The bar's bot, as a player id.
    pub const BOT: u32 = 0xffff_fff3;
    /// Added to `PoolShot` velocities so they fit a u16.
    pub const V_OFFSET: i32 = 32_768;
}

/// The arcade's cabinets (`ArcadeState`).
pub mod arcade {
    /// Games, by cabinet label.
    pub const PONG: u8 = 1;
    pub const CYCLES: u8 = 2;
    pub const CONNECT4: u8 = 3;
    pub const MEMORY: u8 = 5;
    pub const CATCH: u8 = 7;
    pub const RACER: u8 = 8;
    pub const DANCE: u8 = 9;
    pub const TANKS: u8 = 10;
    /// Pinball 1v1 (the bar): flippers either end, first to `PINBALL_WIN`.
    pub const PINBALL: u8 = 11;
    pub const PINBALL_WIN: u16 = 10;
    /// Pinball controls, as bits of `ArcadeInput.value`: your top and bottom flipper.
    pub const FLIP_TOP: u16 = 1;
    pub const FLIP_BOTTOM: u16 = 2;
    /// Contests (catch, racer, dance) and tanks count down this long first.
    pub const COUNTDOWN_MS: u32 = 3_000;
    /// Basket catch lasts this long.
    pub const CATCH_MS: u32 = 45_000;
    /// The race is this many units long, run within `RACE_MS`.
    pub const RACE_GOAL: u16 = 3_000;
    pub const RACE_MS: u32 = 90_000;
    /// The racer's top speed, units per second.
    pub const RACE_TOP_SPEED: u32 = 120;
    /// Dance off: a beat every `BEAT_MS`, for `DANCE_BEATS` beats (40 s). The
    /// chart starts easy and gets busier (see `dance_notes`).
    pub const BEAT_MS: u32 = 500;
    pub const DANCE_BEATS: u32 = 80;
    /// A tank duel lasts at most this long.
    pub const TANK_MS: u32 = 90_000;
    /// Contest reports at or above this are scores (less it); below, positions.
    pub const SCORE_FLAG: u16 = 0x8000;
    /// Tank controls, as bits of `ArcadeInput.value`.
    pub const KEY_FORWARD: u16 = 1;
    pub const KEY_BACK: u16 = 2;
    pub const KEY_LEFT: u16 = 4;
    pub const KEY_RIGHT: u16 = 8;
    pub const KEY_FIRE: u16 = 16;
    /// `status`: as at the pool table, plus a draw.
    pub const EMPTY: u8 = 0;
    pub const PLAYING: u8 = 1;
    pub const A_WON: u8 = 2;
    pub const B_WON: u8 = 3;
    pub const WAITING: u8 = 4;
    pub const DRAW: u8 = 5;
    /// The arcade's bot, as a player id.
    pub const BOT: u32 = 0xffff_fff5;
    /// Tickets for winning a game, against a person or the bot (nothing for
    /// a draw or a loss).
    pub const TICKETS_WIN: i32 = 10;
    pub const TICKETS_WIN_BOT: i32 = 5;

    /// How many arrows the dance has on beat `b` (from its start), not
    /// counting a possible extra half-beat arrow (`dance_half`): none in
    /// the two-beat count-in, one every other beat for the first 12 s, then
    /// one every beat. Clients build the chart from this, the bot dances to it.
    pub fn dance_notes(b: u32) -> u32 {
        match b {
            0..=1 => 0,
            2..=23 => b.is_multiple_of(2) as u32,
            _ => (b < DANCE_BEATS - 1) as u32,
        }
    }

    /// Whether beat `b` may also have an arrow half a beat after it (the last 14 s).
    pub fn dance_half(b: u32) -> bool {
        (52..DANCE_BEATS - 2).contains(&b)
    }
    /// The ticket's item id.
    pub const TICKET: u32 = 900;
}

/// Rock paper scissors: picks for `RpsPick` / `Rps`, and `Rps.phase`.
pub mod rps {
    pub const ROCK: u8 = 1;
    pub const PAPER: u8 = 2;
    pub const SCISSORS: u8 = 3;
    /// Both choose within `CHOOSE_MS`.
    pub const CHOOSING: u8 = 0;
    pub const REVEAL: u8 = 1;
    /// Someone left before the reveal.
    pub const CANCELLED: u8 = 2;
    pub const CHOOSE_MS: u32 = 10_000;

    /// Whether pick `a` beats pick `b` (not choosing loses to any pick).
    pub fn beats(a: u8, b: u8) -> bool {
        matches!((a, b), (ROCK, SCISSORS) | (PAPER, ROCK) | (SCISSORS, PAPER)) || (a != 0 && b == 0)
    }
}

/// Codes for `Error`.
pub mod error_code {
    pub const BAD_MESSAGE: u16 = 1;
    pub const UNAUTHORIZED: u16 = 2;
    pub const VERSION_MISMATCH: u16 = 3;
    pub const NO_PATH: u16 = 4;
    pub const RATE_LIMITED: u16 = 5;
    pub const REPLACED: u16 = 6;
    pub const UNKNOWN_ZONE: u16 = 7;
    pub const SLOW_CONSUMER: u16 = 8;
    pub const SEAT_TAKEN: u16 = 9;
    pub const TOO_FAR: u16 = 10;
    pub const ILLEGAL_MOVE: u16 = 11;
    pub const NOT_ALLOWED: u16 = 12;
    /// A backing service (economy) is unavailable; try again shortly.
    pub const UNAVAILABLE: u16 = 13;
    /// Someone else is already playing under this name (from another device).
    pub const NAME_TAKEN: u16 = 14;
}

/// `PlotAction.action`.
pub mod plot_action {
    pub const PLANT: u8 = 1;
    pub const WATER: u8 = 2;
    pub const HARVEST: u8 = 3;
}

/// `FishEvent.kind`.
pub mod fish_event {
    pub const CAST: u8 = 0;
    pub const BITE: u8 = 1;
    pub const CAUGHT: u8 = 2;
    pub const ESCAPED: u8 = 3;
    /// A rare (or rarer) fish landed on the bank beside its angler, at
    /// (x, y): it flops about until hit enough times (`FishHit`: 3 for a
    /// rare fish, 4 epic, 5 legendary or mythical, which hops two tiles), or
    /// jumps back in `FLOP_MS` after landing (ESCAPED), however many hits it took.
    pub const FLOP: u8 = 4;
    /// The flopping fish was hit and flopped off to (x, y); `item` is how
    /// many hits so far.
    pub const HIT: u8 = 5;
    /// A lure thrown into the water at (x, y) (`item`: which lure): the arm, the arc, the splash.
    pub const LURE: u8 = 6;
    /// The magnet's reel game won: down it goes for `item` (sent to the angler
    /// alone, after `SalvageJunk`): the salvage game starts.
    pub const SALVAGE: u8 = 7;
    /// Something more out of the salvage game, with the `CAUGHT` one: held up
    /// beside it over the angler's head.
    pub const HAUL: u8 = 8;
    /// The angler's pet (`pet_skill::FISH`, or `MAGNET` at the magnet)
    /// pulled `item` out of the water at (x, y): a common or uncommon one,
    /// theirs at once.
    pub const PET_PULL: u8 = 9;
    /// What the pet pulled out is rare or better: it flops on the bank at
    /// (x, y) till hit enough (`PetFishHit`), as the angler's own does.
    pub const PET_FLOP: u8 = 10;
    /// The pet's flopping catch was hit and flopped off to (x, y); `item`: hits so far.
    pub const PET_HIT: u8 = 11;
    /// The pet's flopping catch is landed (`item`), at (x, y).
    pub const PET_CAUGHT: u8 = 12;
    /// The pet's flopping catch jumped back in.
    pub const PET_ESCAPED: u8 = 13;
    pub const FLOP_MS: u32 = 4_500;
}

/// `PetGoal.kind`: why a pet's off from its walker's heels.
pub mod pet_goal {
    pub const NONE: u8 = 0;
    /// Fishing by the water (its spot on the bank).
    pub const FISHING: u8 = 1;
    /// Leading the way (a skill): a little ahead of them.
    pub const LEADING: u8 = 2;
    pub const MAX: u8 = LEADING;
}

/// Treat Catch (`together::PET_DUO`): how long a game lasts, how long till
/// the first treat lands, and between one and the next (ms); every
/// `HEART_EVERY`th is a heart, worth `HEART_PTS` (only caught with both pets
/// close: the client's judge); a catch counts this close to when it lands (ms).
pub mod pet_duo {
    pub const MS: u32 = 40_000;
    pub const LEAD_MS: u32 = 1_600;
    pub const GAP_MS: u32 = 700;
    pub const HEART_EVERY: u16 = 4;
    pub const HEART_PTS: u16 = 3;
    pub const WINDOW_MS: u32 = 1_200;
    /// How many treats there are in a game.
    pub const TREATS: u16 = ((MS - LEAD_MS) / GAP_MS) as u16;
}

/// Bounce Buddies (`together::PET_BOUNCE`): how long till the first flight,
/// how long that lasts (ms), each after it `QUICKER_MS` quicker down to
/// `FLIGHT_MIN_MS`; how high the pets go to start with, and at most (a
/// tenth of a metre each).
pub mod pet_bounce {
    pub const LEAD_MS: u32 = 4_000;
    pub const FLIGHT_MS: u32 = 1_500;
    pub const QUICKER_MS: u32 = 12;
    pub const FLIGHT_MIN_MS: u32 = 900;
    pub const HEIGHT0: u16 = 70;
    pub const HEIGHT_MAX: u16 = 9_990;
    pub const HEARTS: u8 = 3;
    /// Every so many great landings on end, the points count once more over, up to this.
    pub const COMBO_STEP: u16 = 4;
    pub const TIMES_MAX: u16 = 5;
    /// The stars of a flight, what each is worth; every so many flights, one's a heart.
    pub const STARS: u8 = 3;
    pub const STAR_PTS: u16 = 2;
    pub const HEART_EVERY: u16 = 10;
    /// `PetBounceTap.q`: came down beside the plank.
    pub const OFF: u8 = 9;
    /// A press may come this long before its landing, and is waited for this
    /// long after; a star counts this far out of its flight (ms).
    pub const EARLY_MS: u32 = 600;
    pub const LATE_MS: u32 = 650;
    pub const SLACK_MS: u32 = 500;
    /// How long another game can be asked for after one (ms); the most landings in one.
    pub const AGAIN_MS: u32 = 60_000;
    pub const BOUNCES_MAX: u16 = 2_000;
}

/// A pet's skills (`pets.skills`, the API's `pets::SKILLS`), a bit each:
/// the walker's `SavedLook.pet_skills` while it's out with them.
pub mod pet_skill {
    /// Fishing buddy: pulls a fish out now and then while you fish (tier I:
    /// up to rare ones; `FISH2`, tier II, epic too; `FISH3`, tier III, legendary).
    pub const FISH: u32 = 1 << 0;
    pub const FISH2: u32 = 1 << 6;
    pub const FISH3: u32 = 1 << 7;
    /// Scrap hound: pulls something up now and then at the magnet (after `FISH`).
    pub const MAGNET: u32 = 1 << 1;
    /// Treasure nose: leads you to the lucky crate (the client's).
    pub const TREASURE: u32 = 1 << 2;
    /// Coin digger: digs up a few coins now and then out walking (after `TREASURE`).
    pub const DIG: u32 = 1 << 3;
    /// Friend finder: leads you to the nearest player (the client's).
    pub const FRIEND: u32 = 1 << 4;
    /// Homeward: leads you home (the client's; after `FRIEND`).
    pub const HOME: u32 = 1 << 5;
}

/// Shared jam beat length (a sixteenth note at 120 bpm).
pub const BEAT_MS: u32 = 125;

/// `JamNote.instrument`.
pub mod instrument {
    pub const BELLS: u8 = 0;
    pub const BASS: u8 = 1;
    pub const DRUMS: u8 = 2;
    /// Everyone can play these; the rest need the instrument (its `code`).
    pub const FREE_MAX: u8 = DRUMS;
    pub const UKULELE: u8 = 3;
    pub const KALIMBA: u8 = 4;
    pub const FLUTE: u8 = 5;
    pub const MAX: u8 = FLUTE;
}

/// Easel canvases are `EASEL_SIZE`² cells; colours index a shared palette of
/// `EASEL_COLORS` (0 = blank).
pub const EASEL_SIZE: u16 = 16;
pub const EASEL_COLORS: u8 = 16;

/// Ball units: positions and velocities are sent in 1/64 tile.
pub const BALL_UNITS: f64 = 64.0;
pub const BALL_V_OFFSET: u16 = 32768;
/// Deceleration in tiles/s².
pub const BALL_FRICTION: f64 = 3.5;

/// `Sit.seat` value for sitting on the ground where you stand.
pub const SEAT_GROUND: u32 = u32::MAX;

/// `GameState.white`/`black` when the Park Elder (the computer opponent) has
/// that side. Players ask for it with `GameMove { uci: "elder" }` while
/// sitting alone at a table.
pub const ELDER_ID: u32 = u32::MAX - 1;

/// `GameState.status`.
pub mod game_status {
    pub const WAITING: u8 = 0;
    pub const PLAYING: u8 = 1;
    pub const WHITE_WON: u8 = 2;
    pub const BLACK_WON: u8 = 3;
    pub const DRAW: u8 = 4;
}

/// Avatar states for `EntityInfo.state`.
/// Mini golf: `GolfBall.state`.
pub mod golf {
    pub const NONE: u8 = 0;
    pub const REST: u8 = 1;
    pub const ROLLING: u8 = 2;
    pub const HOLED: u8 = 3;
    /// Holes on the course, and the most strokes a hole counts for.
    pub const HOLES: usize = 9;
    pub const MAX_STROKES: u8 = 7;
    /// The golf bot in a 1v1 (`GolfDuel.b`): its putts come from its opponent's client.
    pub const BOT: u32 = 0xffff_ffed;
}

pub mod state {
    pub const IDLE: u8 = 0;
    pub const SITTING: u8 = 1;
    pub const FISHING: u8 = 2;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip_all_server_messages() {
        let info = EntityInfo {
            id: 7,
            name: "Ana ✿".into(),
            look: 0xdead_beef,
            style: 0x0102_0304,
            pet: 0x0201,
            vehicle: 3,
            tool: 0x21,
            x: 3,
            y: 4,
            state: 0,
            speed_x10: 40,
            t0: 1234,
            sprint_in: 0,
            path: vec![Tile { x: 3, y: 4 }, Tile { x: 9, y: 4 }],
            mood: 2,
            away: false,
            reading: 1342,
            calling: true,
            bot: true,
        };
        let msgs = vec![
            ServerMsg::Welcome {
                zone: "founders_park".into(),
                instance: 1,
                self_id: 7,
                server_t: 99,
            },
            ServerMsg::CellEnter {
                cell: 5,
                entities: vec![info.clone(), info.clone()],
            },
            ServerMsg::CellLeave {
                cell: 5,
                ids: vec![1, 2, 3],
            },
            ServerMsg::Spawn { entity: info },
            ServerMsg::Despawn { id: 3 },
            ServerMsg::MoveStart {
                id: 1,
                speed_x10: 40,
                t0: 5,
                sprint_in: 300,
                path: vec![Tile { x: 1, y: 1 }],
            },
            ServerMsg::Snap { id: 1, x: 2, y: 3 },
            ServerMsg::EmoteShown {
                id: 1,
                emote: emote::HEART,
            },
            ServerMsg::ChatBubble {
                id: 1,
                text: "hi".into(),
            },
            ServerMsg::StateChange {
                id: 1,
                state: state::SITTING,
                x: 4,
                y: 5,
            },
            ServerMsg::GameState {
                table: 99,
                status: game_status::PLAYING,
                white: 1,
                black: 2,
                fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1".into(),
                last: "".into(),
                legal: vec!["e2e4".into(), "g1f3".into()],
            },
            ServerMsg::ScreenState {
                screen: 1,
                title: "Aquarium".into(),
                source: "scene:aquarium".into(),
                started_t: 10,
                duration_ms: 180_000,
            },
            ServerMsg::Pong {
                client_t: 1,
                server_t: 2,
            },
            ServerMsg::Error {
                code: error_code::NO_PATH,
                message: "no".into(),
            },
        ];
        let mut frame = Vec::new();
        for m in &msgs {
            push_framed(&mut frame, &m.to_bytes());
        }
        let back: Vec<ServerMsg> = split_frame(&frame)
            .map(|b| ServerMsg::decode(b.unwrap()).unwrap())
            .collect();
        assert_eq!(back, msgs);
    }

    #[test]
    fn move_start_fits_budget() {
        // Spec §5.3: ≤ 24 bytes for a MoveStart with a short path, plus 2 for
        // when it breaks into a sprint.
        let m = ServerMsg::MoveStart {
            id: 1,
            speed_x10: 40,
            t0: 1,
            sprint_in: 0,
            path: vec![
                Tile { x: 1, y: 1 },
                Tile { x: 5, y: 1 },
                Tile { x: 9, y: 5 },
            ],
        };
        assert!(m.to_bytes().len() <= 26, "{} bytes", m.to_bytes().len());
    }

    #[test]
    fn rejects_garbage() {
        assert_eq!(ClientMsg::decode(&[]), Err(DecodeError::Eof));
        assert_eq!(ClientMsg::decode(&[200]), Err(DecodeError::UnknownTag(200)));
        assert_eq!(ClientMsg::decode(&[3, 1, 0]), Err(DecodeError::Trailing(1)));
        // Vec length larger than remaining bytes.
        assert_eq!(
            ServerMsg::decode(&[3, 0, 0, 0xff, 0xff]),
            Err(DecodeError::Eof)
        );
        assert_eq!(
            ClientMsg::decode(&[4, 2, 0, 0xff, 0xfe]),
            Err(DecodeError::Utf8)
        );
        let truncated: Vec<_> = split_frame(&[5, 0, 1]).collect();
        assert_eq!(truncated, vec![Err(DecodeError::Eof)]);
    }

    #[test]
    fn generated_typescript_is_up_to_date() {
        let path = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../../client/src/net/protocol.gen.ts"
        );
        let on_disk = std::fs::read_to_string(path)
            .unwrap_or_default()
            .replace("\r\n", "\n");
        assert!(
            on_disk == ts::generate(),
            "client/src/net/protocol.gen.ts is stale: run `cargo run -p commons-protocol --bin gen-ts`"
        );
    }
}
