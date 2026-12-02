// Ties the zone connection, world rendering, avatars, input and HUD together.

import { ShineFx } from "./world/shinefx";
import { skyAt } from "./world/cinesky";
import { Labyrinth } from "./labyrinth";
import { plainName } from "./ui/pixicons";
import { type Application, type FederatedPointerEvent, Graphics, Sprite, Text } from "pixi.js";
import { Ball } from "./activities/ball";
import { ChessPanel, type GameStateMsg } from "./activities/chess";
import { EaselDisplays, type EaselPanel } from "./activities/easel";
import { JamPanel, beatTime, playNote } from "./activities/jam";
import type { WordPanel } from "./activities/word";
import { Cat } from "./ambient/cat";
import { Caretaker } from "./ambient/caretaker";
import { ATTENDANT, BARTENDER, CROUPIER, Clerk, FISHERMAN, LIBRARIAN, SHOE_GUY } from "./ambient/clerk";
import { FRANCY_ID, Francy } from "./ambient/francy";
import { ArcadePanel, BEAT_MS, BOT as ARCADE_BOT, PLAYING as ARCADE_PLAYING } from "./activities/arcade";
import { PrizePanel } from "./ui/prizes";
import { PoolPanel } from "./activities/pool";
import { PoolLive } from "./world/poolview";
import type { TradePanel } from "./ui/trade";
import { BOT as BOWL_BOT, BowlingPanel, scoreSoFar } from "./activities/bowling";
import { ArenaShow } from "./activities/arena";
import { SkatePark } from "./activities/skate";
import { GOLF_BOT, MiniGolf } from "./activities/minigolf";
import { SkateShop } from "./activities/skateshop";
import { SkateTrainer } from "./activities/skatetrainer";
import { SkateShopPanel } from "./ui/skateshop";
import { PaintballShow, PB_VIEW } from "./activities/paintball";
import { CANCELLED, CHOOSING, RpsPicker, beats, pickIcon } from "./activities/rps";
import { Sky } from "./ambient/sky";
import { Campfire } from "./activities/campfire";
import { BOAT, FOLLOW, GOLF, type MoodPicker, type OfferCard, PET_BOUNCE, PET_DUO, STOP_FOLLOW, TOGETHER } from "./activities/together";
import { PetBouncePanel } from "./activities/petbounce";
import { PetDuoPanel } from "./activities/petduo";
import type { BottlesPanel, WishPanel } from "./ui/dream";
import type { WardrobePanel } from "./ui/wardrobe";
import { Critters } from "./ambient/critters";
import type { Soundscape } from "./ambient/sound";
import * as salvagefx from "./ambient/salvagesfx";
import * as sfx from "./ambient/sfx";
import { Weather } from "./ambient/weather";
import { BigScreen } from "./activities/screen";
import { Ambient } from "./ambient/ambient";
import { DayNight } from "./ambient/daynight";
import { COIN, type Economy, type Item } from "./economy";
import type { MapDot, ServerMsg } from "./net/protocol.gen";
import { isBotName, type Other } from "./ui/citymap";
import type { Social } from "./social";
import type { Gov } from "./gov";
import type { Town } from "./town";
import type { FriendsPanel } from "./ui/social";
import type { ReportPanel, StoryPanel, TownHallPanel } from "./ui/gov";
import type { GoalPanel, QuarterPanel, RequestsPanel } from "./ui/town";
import { type FoundersPanel, STAGES, type WelcomePanel } from "./ui/welcome";
import { type Welcome, happeningNow } from "./welcome";
import { Grove } from "./world/grove";
import { tier } from "./ui/rarity";
import { CatchShows } from "./world/catchfx";
import { type PetGain, PetGains } from "./world/petgains";
import { FlopShows } from "./world/flopfx";
import { FountainFx } from "./world/fountainfx";
import { PondFx } from "./world/pondfx";
import { Docks } from "./world/docks";
import { LuckyCrate } from "./world/luckyfx";
import { LURE, LureShows } from "./world/lurefx";
import { LaneBalls } from "./world/bowlfx";
import { BOWL_RELEASE_MS, type PlayKind } from "./world/avatars";
import { type CloseReason, ZoneSocket } from "./net/socket";
import type { Homes } from "./homes";
import type { Pets } from "./pets";
import { type Rides, SKATEBOARD } from "./rides";
import type { Goods } from "./goods";
import type { DecoratePanel } from "./ui/exterior";
import { HouseFronts } from "./world/housefronts";
import { CARDS, wrappedTexture } from "./world/goods";
import { EMOTES } from "./world/avatars";
import { BOAT_SEATS, BOAT_SPEED_X10, VESPA, isBoat, rideSpeed } from "./world/vehicles";
import { itemIconUrl } from "./world/items";
import { PetLife, petSound, petTitle } from "./ambient/petlife";
import type { PetGamePanel } from "./activities/petgames";
import type { PetMakerPanel } from "./ui/petmaker";
import type { PetPanel } from "./ui/petpanel";
import { describe as describePet, decodeDesign } from "./world/petlook";
import { type PetSprite, TRICK_KEYS } from "./world/pets";
import { CARE_EMOTE, CARE_KINDS, type CareKind, CareScene } from "./world/petcare";
import * as psfx from "./ambient/petsfx";
import { speciesOfCode } from "./world/petlook";
import { SKILLS, type SkillKey, TRICKS, TRICK_EMOTE, knows, levelOf } from "./pets";
import type { Rent } from "./rent";
import type { ApartmentsPanel, PostOfficePanel, StallPanel } from "./ui/homes";
import type { Hud } from "./ui/hud";
import type { DirectoryPanel, ShopPanel } from "./ui/mall";
import type { Minimap } from "./ui/minimap";
import type { FridgePanel } from "./ui/fridge";
import type { DailyPanel } from "./ui/daily";
import { type ActionMenu, type BagPanel, FishermanPanel, GOLD_LURE_ITEM, GOLD_MAGNET_LURE_ITEM, LURE_ITEM, MAGNET_ITEM, MAGNET_LURE_ITEM, type MarketPanel, Panel, ROD_ITEM, type PlaceBanner, type PlotMenu, type ReelGame, button, isTyping } from "./ui/panels";
import { CORNER, inCorner } from "./ui/corner";
import { Avatar, CAST_SWING_MS, PUMP_MS } from "./world/avatars";
import { Furniture } from "./world/furniture";
import type { HomeLife, Look } from "./homelife";
import type { DronePanel, RoomPanel } from "./ui/homelife";
import { Drones } from "./world/drone";
import { WorldFx } from "./world/worldfx";
import { PLAIN_SKIN, setRoomSkin } from "./world/roomskin";
import { type MapObject, type ZoneMap, groundAt, nearestWalkable, spot, stepTarget, walkable } from "./world/map";
import { isRamped, posAt, type TileXY, VESPA_SPEED_X10, WALK_SPEED_X10, endT, glideTiles, headingAt, retimed, routeAhead, skateRampAt, rideTopSpeed, speedAt, splice, sprintProfile, sprintingAt, timeToCover, TURN_EARLY } from "./world/motion";
import { compress, findPath, route } from "./world/path";
import { Props } from "./world/props";
import { giftBoxTexture } from "./world/items";
import { SCUBA_KIT_CODE, TILE } from "./world/art";
import { encodeLook } from "./world/look";
import { Milestones } from "./world/milestones";
import { Scene } from "./world/scene";
import { HALL, type Library, NEW, type Place as BookPlace, wingOfZone, wingZone } from "./library";
import type { BookCardPanel, CataloguePanel, ReaderPanel, ShelfPanel } from "./ui/library";
import type { Calls } from "./calls";
import type { PhonePanel } from "./ui/phone";
import { LibraryRoom } from "./world/libraryroom";
import type { Clubs } from "./clubs";
import type { ClubsPanel } from "./ui/clubs";
import type { Concert } from "./concert";
import type { YardPanel } from "./ui/homes";
import type { MetroPanel } from "./ui/metro";
import type { BlackjackPanel, Casino, CagePanel, RoulettePanel, SlotsPanel, Tables } from "./ui/casino";
import type { MegaSlotsPanel, RacePanel } from "./ui/casinogames";
import { RouletteFx } from "./world/roulettefx";
import { JukeboxMusic, JukeboxPanel } from "./activities/jukebox";
import { PET_SPOTS, SEATS, TANKS, TOGGLES, WALK_OVER } from "./world/housewares";
import { WALLS } from "./world/cozyart";
import type { SalvageGame } from "./ui/salvage";
import type { Dived, ScubaGame, Thing } from "./ui/scuba";
import { ScubaShopPanel, tierOf } from "./ui/scubashop";
import { revealHaul } from "./ui/haulreveal";
import { Scooby } from "./world/scooby";
import { type Pond, pondAt } from "./world/ponds";
import * as scubafx from "./ambient/scubasfx";
import { FLIPPERS, HARPOONS, SCUBA_KITS, type ScubaDive, WELS_CATFISH } from "./economy";
import { settings } from "./settings";
import type { LeaderboardPanel } from "./ui/leaderboard";
import { LeaderSigns } from "./world/leadersigns";
import { leaderKind } from "./world/art";
import type { Museum } from "./museum";
import type { ArtCard, ArtCataloguePanel, DeskPanel, NaturePanel, StudioPanel } from "./ui/museum";
import { MuseumFx } from "./world/museumfx";
import { NET_ITEM, type Nature, type Out } from "./nature";
import type { JournalPanel, NetGame } from "./ui/nature";
import { NatureFx } from "./world/naturefx";
import { YardStands } from "./world/yardstands";
import type { ConcertPanel } from "./ui/concert";
import type { Consent, Lounge } from "./lounge";
import { CAFE_WARNING, LoungeBar, cafeChoices } from "./ui/lounge";

/** Error codes from server/crates/protocol (error_code). */
const ERR = { NO_PATH: 4, RATE_LIMITED: 5, REPLACED: 6, UNAUTHORIZED: 2, VERSION_MISMATCH: 3 };
/** Errors worth showing to the player as-is. */
const TOAST_CODES = new Set([ERR.RATE_LIMITED, 9, 10, 11, 12, 13]);
const FISHING = 2;
/** The Dance Off's AI bot dancer (not a server avatar): an id clear of real ones, and a party look. */
const DANCE_BOT_ID = 0xfffffff7;
/** The skatepark's bot (in a 1v1 with it): its id (as `skate.ts` BOT_ID) and look. */
const SKATE_BOT_ID = 0xfffffff6;
const SKATE_BOT_LOOK = encodeLook({ hue: 30, skin: 2, hair: 2, hat: 0, hatHue: 0, style: 4, accessory: 0, outfit: 4 });
const DANCE_BOT_LOOK = encodeLook({ hue: 200, skin: 0, hair: 4, hat: 0, hatHue: 0, style: 5, accessory: 2, outfit: 6 });

/** Protocol `drink::*`. */
const BEER = 1;
const WATER = 2;
const FISH = { CAST: 0, BITE: 1, CAUGHT: 2, ESCAPED: 3, FLOP: 4, HIT: 5, LURE: 6, SALVAGE: 7, HAUL: 8, PET_PULL: 9, PET_FLOP: 10, PET_HIT: 11, PET_CAUGHT: 12, PET_ESCAPED: 13 };
/** The flopping catch of avatar `id`'s pet, among the anglers' own (`FlopShows` goes by number). */
const petFlop = (id: number) => -id;
/** How far ahead of you (tiles) your pet runs when it's leading the way, and how long it keeps at it (ms). */
const LEAD_AHEAD = 3.5;
const LEAD_MS = 4 * 60_000;
/** How far (tiles) you may wander from the water before your pet stops fishing and follows (server `fishing::PET_STAY`). */
const PET_STAY = 6;
/** `pet_goal` (protocol): why a pet's off from its walker's heels. */
const PET_GOAL = { NONE: 0, FISHING: 1, LEADING: 2 };
/** protocol `fish_event::FLOP_MS`; and the treasure chest (opened for coins). */
const FLOP_MS = 4500;
const TREASURE_ITEM = 113;
/** Casts reach this far from where you stand (server: CAST_RANGE). */
const CAST_RANGE = 4;
/** Lures are thrown this far (server: LURE_RANGE). */
const LURE_RANGE = 10;
/** Matches the server's bite window minus a little latency headroom. */
const REEL_WINDOW_MS = 2300;

/** UI shared across zones (created once in main). */
export interface Ui {
  hud: Hud;
  minimap: Minimap;
  homes: Homes;
  rent: Rent;
  pets: Pets;
  /** Your pet, the Breeder's studio, and your pet's games. */
  petPanel: PetPanel;
  petMaker: PetMakerPanel;
  petGame: PetGamePanel;
  rides: Rides;
  goods: Goods;
  decorate: DecoratePanel;
  postOffice: PostOfficePanel;
  apartments: ApartmentsPanel;
  stall: StallPanel;
  directory: DirectoryPanel;
  shop: ShopPanel;
  eco: Economy;
  bag: BagPanel;
  album: JournalPanel;
  /** Bugs and mushrooms (ADR 0019): what's out, and the net game. */
  forage: Nature;
  net: NetGame;
  market: MarketPanel;
  fridge: FridgePanel;
  daily: DailyPanel;
  plot: PlotMenu;
  reel: ReelGame;
  salvage: SalvageGame;
  scuba: ScubaGame;
  place: PlaceBanner;
  menu: ActionMenu;
  life: HomeLife;
  room: RoomPanel;
  drone: DronePanel;
  social: Social;
  /** Trading face to face with someone you tap. */
  trade: TradePanel;
  friends: FriendsPanel;
  town: Town;
  quarter: QuarterPanel;
  requests: RequestsPanel;
  goal: GoalPanel;
  easel: EaselPanel;
  word: WordPanel;
  sound: Soundscape;
  gov: Gov;
  townhall: TownHallPanel;
  story: StoryPanel;
  report: ReportPanel;
  welcome: Welcome;
  welcomePanel: WelcomePanel;
  founders: FoundersPanel;
  bottles: BottlesPanel;
  wish: WishPanel;
  offer: OfferCard;
  mood: MoodPicker;
  wardrobe: WardrobePanel;
  library: Library;
  catalogue: CataloguePanel;
  shelf: ShelfPanel;
  bookCard: BookCardPanel;
  reader: ReaderPanel;
  calls: Calls;
  phone: PhonePanel;
  clubs: Clubs;
  clubsPanel: ClubsPanel;
  concert: Concert;
  concertPanel: ConcertPanel;
  /** The café's open voice (ADR 0021). */
  lounge: Lounge;
  yard: YardPanel;
  metro: MetroPanel;
  casino: Casino;
  leaders: LeaderboardPanel;
  slots: SlotsPanel;
  mega: MegaSlotsPanel;
  race: RacePanel;
  roulette: RoulettePanel;
  blackjack: BlackjackPanel;
  /** The casino's shared tables, live from the server. */
  tables: Tables;
  /** The Museum & Gallery (ADR 0018). */
  museum: Museum;
  studio: StudioPanel;
  artCard: ArtCard;
  artCatalogue: ArtCataloguePanel;
  desk: DeskPanel;
  nature: NaturePanel;
  cage: CagePanel;
}

/** What the Caretaker lets slip about the park's secret places. */
const SECRET_HINTS = [
  "They say the willows in the meadow keep a secret. Try walking right through them.",
  "Ever counted the pines in the Woods? One of them isn't quite a pine.",
  "Those stepping stones by the pier lead somewhere quiet.",
  "Whatever's said at the heart of the maze stays there.",
  "Lie on a picnic blanket after dark and watch for shooting stars.",
  "If you've something kind to say to a stranger, the bottles at the pier will carry it.",
  "Sit by the campfire on the west field. There's always a question to talk about.",
];

/** Secret places: discovery keys by nook name. */
const NOOKS: Record<string, string> = {
  "The Willow Hideaway": "nook_willow",
  "The Moss Grotto": "nook_grotto",
  "The Little Island": "nook_island",
  "The Heart of the Maze": "nook_maze",
};

/** Things to find in the park; remembered per browser. */
const DISCOVERIES: Record<string, string> = {
  old_oak: "The Old Oak. They say it was here long before the town.",
  well: "You make a wish at the well.",
  maze_heart: "You found the heart of the maze 🌿",
  tiny_door: "You knock on the tiny door. Someone very small giggles inside.",
  fairy_ring: "A ring of mushrooms in a hidden clearing. It feels like a secret.",
  nook_willow: "🤫 The Willow Hideaway. The branches close behind you; only people in here can hear you.",
  nook_grotto: "🤫 The Moss Grotto. One of those pines wasn't a pine at all. Only people in here can hear you.",
  nook_island: "🤫 The Little Island. The pond keeps your secrets: only people here can hear you.",
  nook_maze: "🤫 The Heart of the Maze. Whatever you say here stays here.",
};
const WISHES = [
  "The water ripples. Somewhere, something nice is on its way.",
  "A coin glints at the bottom. Someone else wished here too.",
  "The echo says your wish back, a little softer.",
  "A frog surfaces, considers you, and approves.",
  "You feel lighter. Wishes are like that.",
];
const PURRS = [
  "Biscuit purrs and headbutts your hand.",
  "Biscuit rolls over. It's a trap, but a nice one.",
  "Biscuit blinks slowly at you. That's cat for ‘friend’.",
  "Biscuit purrs like a tiny engine.",
];
const FOUND_KEY = "commons.discoveries";
function found(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(FOUND_KEY) ?? "[]"));
  } catch {
    return new Set();
  }
}

/** Where this Game is: label for the HUD and, for homes, whose. */
export interface Place {
  label: string;
  owner: string | null;
  /** Watching on a TV (unseen in the city, in the middle of what's on): `back`, whose home to go back to; `channel`, 0 the arena, 1 paintball. */
  watch?: { back: string | null; channel?: number };
}


/** Tiles in front of the cottage door where gifts are left (home map). */
const DOORSTEP: TileXY[] = [
  { x: 8, y: 12 },
  { x: 11, y: 12 },
  { x: 7, y: 12 },
  { x: 12, y: 12 },
  { x: 6, y: 12 },
  { x: 13, y: 12 },
];

/** Invisible map objects (areas and named places): never what you tapped. */
const MARKERS = new Set(["spot", "dept", "nook", "grove_slot"]);
/** Objects whose art reaches only a tile above them (rows of bookcases, an aisle apart). */
const LOW_REACH = new Set(["bookcase", "stack_sign"]);
/** Map objects that are ground to ride over, not things to tap (a yard, the arena's bowl and carpet, paintball's spawns). */
const OPEN_AREAS = new Set(["arena", "yard", "arena_bowl", "arena_carpet", "pb_spawn"]);

const cheb = (a: TileXY, b: TileXY) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const SITTING = 1;
const SEAT_GROUND = 0xffffffff;
/**
 * The lake rowboats go on (server: `boats::Lake`): the water inside the map's
 * `boat_lake` bounds, open; everything else blocked. Null with no lake.
 */
function waterMapOf(map: ZoneMap): ZoneMap | null {
  const area = map.objects.find((o) => o.kind === "boat_lake");
  const water = map.ground_legend.indexOf("water");
  if (!area || water < 0) return null;
  const collision = map.collision.map((_, i) => {
    const x = i % map.width;
    const y = Math.floor(i / map.width);
    const inside = x >= area.x && x < area.x + area.w && y >= area.y && y < area.y + area.h;
    return inside && map.ground[i] === water ? 0 : 1;
  });
  return { ...map, collision, streets: undefined };
}

/** Whether `a` comes before `b`, element by element. */
function lexLess(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

/** The open tile of `m` nearest `p` within `radius` (mirror of the server's `boats::nearest`). */
function nearestWater(m: ZoneMap, p: TileXY, radius: number): TileXY | null {
  let best: { key: number[]; t: TileXY } | null = null;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (!walkable(m, p.x + dx, p.y + dy)) continue;
      const key = [Math.max(Math.abs(dx), Math.abs(dy)), Math.abs(dx) + Math.abs(dy), dy, dx];
      if (!best || lexLess(key, best.key)) best = { key, t: { x: p.x + dx, y: p.y + dy } };
    }
  }
  return best?.t ?? null;
}

/** Spectators further than this from a table stop following its game. */
const WATCH_RANGE = 12;
/** Names are drawn for the nearest few avatars only, to keep crowds readable. */
const MAX_NAMES = 25;
/** How far ahead a held arrow key plans the walk (twice that on a board). */
const KEY_STEPS = 6;
/** Keyboard look-ahead on a skateboard: past the longest glide (top speed), with room to spare. */
const SKATE_KEY_STEPS = 20;
/** How long a diagonal's other key gets to come up too (ms). */
const KEY_RELEASE_GRACE_MS = 90;
/** No input for this long and you're away from the keyboard (you doze off). */
const AWAY_AFTER_MS = 5 * 60_000;
/** Map objects that are game machines (the server numbers them in map order, as here). */
const CABINET_KINDS = ["arcade_cabinet", "dance_machine", "pinball"];
const KEY_RESEND_MS = 180;
/**
 * Following through doors: each zone is a new Game, so this is kept here. The
 * person we followed in (to find again inside), and the people who followed
 * us in (to let follow on without asking again).
 */
const carried = {
  // `left`: the place they went from. Its Game runs a moment longer as we go,
  // and mustn't look for them there (it would offer to the old place's ids).
  leader: null as { name: string; until: number; left: object } | null,
  followers: new Map<string, number>(),
};
/** How long after going through a door the two find each other again. */
const CARRY_MS = 20_000;
/**
 * What you said at the café's door (ADR 0021): kept for the walk in, so
 * the café's Game joins its voice the way you chose. Anyone arriving
 * without it (joining a friend, a reload) is asked inside before anything
 * is heard.
 */
let cafeConsent: { c: Consent; until: number } | null = null;
/** Further behind than this (tiles), a follower runs to catch up. */
const FOLLOW_CATCH_UP = 5;
/** Two key presses or taps closer together than this ask for a sprint. */
const SPRINT_ASK_MS = 350;
/** Two taps on the water closer together than this: a double tap. */
const DOUBLE_TAP_MS = 400;

const KEY_DIRS: Record<string, TileXY> = {
  ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
};

/** A chunky pixel gold coin (cached as an image URL). */
let coinUrl = "";
function coinIcon(): string {
  if (coinUrl) return coinUrl;
  const c = document.createElement("canvas");
  c.width = c.height = 12;
  const x = c.getContext("2d")!;
  const p = (col: string, px: number, py: number, w = 1, h = 1) => {
    x.fillStyle = col;
    x.fillRect(px, py, w, h);
  };
  p("#7a4a0a", 3, 0, 6, 12);
  p("#7a4a0a", 1, 2, 10, 8);
  p("#7a4a0a", 2, 1, 8, 10);
  p("#f6c343", 3, 1, 6, 10);
  p("#f6c343", 2, 2, 8, 8);
  p("#ffe58a", 3, 2, 3, 1);
  p("#ffe58a", 2, 3, 1, 3);
  p("#d99a1a", 4, 4, 4, 1);
  p("#d99a1a", 5, 4, 2, 4);
  p("#d99a1a", 4, 8, 4, 1);
  p("#c27a12", 8, 7, 2, 2);
  coinUrl = c.toDataURL();
  return coinUrl;
}

export class Game {
  readonly scene: Scene;
  /** The fairy ring's clearing, found by walking into it. */
  private fairyRing: TileXY | null;
  private socket: ZoneSocket | null = null;
  private avatars = new Map<number, Avatar>();
  private selfId = 0;
  private keys = new Set<string>();
  private lastKeyDir = "";
  /** When a held direction key last came up (letting go of a diagonal, see keyboardMove). */
  private keyUpAt = -Infinity;
  private lastKeySend = 0;
  /** Walks we've predicted and sent, oldest first, awaiting the server's echo. */
  private sentMoves: { x: number; y: number; at: number }[] = [];
  /** The rowboat we're in (as the server says: `BoatState`), and the lake's water to row on. */
  private boat: { captain: number; until: number; seats: number[] } | null = null;
  private waterMap: ZoneMap | null = null;
  private boatChipAt = 0;
  private boatNagAt = 0;
  /** The roulette table in the room: chips, the ball, the croupier's calls. */
  private rouletteFx: RouletteFx | null = null;
  /** The casino's jukebox: its music (yours, while you're in), and its window. */
  private jukebox: { music: JukeboxMusic; panel: JukeboxPanel } | null = null;
  /** The Museum & Gallery's paintings and fish, in the room. */
  private museumFx: MuseumFx | null = null;
  /** The bugs and mushrooms out in the city (ADR 0019), and when to ask again what's out. */
  private natureFx: NatureFx | null = null;
  private natureLoadAt = 0;
  /** Creeping up on a bug or a mushroom: what, and whether we set off at a run. */
  private stalking: { o: Out; ran: boolean; since: number } | null = null;

  /** A fish given to the museum: its tank fills (if it's the first), and the bag. */
  fishGiven() {
    void this.museumFx?.refreshTanks();
    void this.ui.eco.load().catch(() => {});
  }
  /**
   * Sprinting (outdoors): a direction key pressed twice in quick succession,
   * a tile tapped twice, or tiles tapped one after another quickly. It lasts
   * while the keys are held, or until the walk ends.
   */
  private sprint = false;
  private sprintAt = 0;
  private lastTapAt = 0;
  private keyPressAt: Record<string, number> = {};
  /** The last tap on the water (a second one quickly after offers a lure). */
  private waterTap: { t: TileXY; at: number } | null = null;
  /** A single tap's cast, waiting to see if a second tap comes (see the water's taps). */
  private castLater = 0;
  /** Where we stood when the lure's menu came up (walking off closes it). */
  private lureMenuFrom: TileXY | null = null;
  /** Our line in is the magnet (its bite is the salvage game). */
  private magnetDown = false;
  /** The leaderboard signs here (their top fives), and when they were last refreshed. */
  private leaderSigns: LeaderSigns | null = null;
  private leadersAt = 0;
  /** The pointer over the game canvas (css px), for the placing preview. */
  private hover: { x: number; y: number } | null = null;
  /** Where on the screen the last tap was (furniture goes to the half tile under it). */
  private tapPoint: { x: number; y: number } | null = null;
  /** The other junk about what the magnet found (the server's, for the greedy). */
  private salvageJunk: number[] = [];
  private disposers: (() => void)[] = [];
  private furniture: Furniture;
  /** When we last saw our own avatar (or the game began). */
  private selfSeen = performance.now();
  /** When each swinger sat down (to build up to a full swing). */
  private swingers = new Map<number, number>();
  /** Swings in use, last frame (to bring to rest when they're left). */
  private swinging = new Set<string>();

  /** Whoever sits on a swing swings: higher and higher, to a steady swing. */
  private swingAll(wallNow: number) {
    const now = new Set<string>();
    for (const [id, a] of this.avatars) {
      const t = a.destination;
      if (a.state !== SITTING || a.moving || !this.scene.isSwing(t.x, t.y)) {
        this.swingers.delete(id);
        a.seatDy = 0;
        continue;
      }
      const since = wallNow - (this.swingers.get(id) ?? (this.swingers.set(id, wallNow), wallNow));
      const amp = 0.55 * Math.min(1, since / 2500);
      a.seatDy = this.scene.setSwing(t.x, t.y, amp * Math.sin(since / 380));
      now.add(`${t.x},${t.y}`);
    }
    for (const k of this.swinging) {
      if (now.has(k)) continue;
      const [x, y] = k.split(",").map(Number);
      this.scene.setSwing(x, y, 0);
    }
    this.swinging = now;
  }

  /** Whether `t` is in your own front yard. */
  private inMyYard: (t: TileXY) => boolean = () => false;
  /** The advanced shaders' shadows and reflections (⚙️ settings). */
  private worldFx: WorldFx | null = null;
  /** Your deliveries, in the city. */
  private drones: Drones | null = null;
  private games = new Map<number, GameStateMsg>();
  private chess: ChessPanel;
  private screen: BigScreen | null = null;
  readonly props: Props;
  private hud: Hud;
  private ambient: Ambient;
  private daynight: DayNight;
  readonly milestones: Milestones;
  /** Corner activities, where the map has them. */
  private jam: JamPanel | null = null;
  easels: EaselDisplays | null = null;
  private ball: Ball | null = null;
  private weather: Weather;
  private critters: Critters;
  private cat: Cat | null = null;
  private caretaker: Caretaker | null = null;
  private petLife: PetLife;
  /** Out under the sky (not in a building, a home or underground). */
  outdoors = true;
  /** When the pet button next checks what your pet wants. */
  private petButtonAt = 0;
  private endingTest = false;
  private houseFronts: HouseFronts | null = null;
  /** The yard stands by the houses' front doors. */
  private yardStands: YardStands | null = null;
  /** Garden plots, watered or not, as last seen (to show a can being used). */
  private wateredSeen = new Map<string, boolean>();
  private clerk: Clerk | null = null;
  /** Scooby the Scuba Diver, by the pond (the city), and his shop. */
  private scooby: Scooby | null = null;
  private scubaShop: ScubaShopPanel | null = null;
  /**
   * A dive under way: walking to the shore, wading in, under (the dive
   * itself, `ui.scuba`), and coming back out. `dive`: what the server set
   * down for it, once it's said.
   */
  private diving: { phase: "walk" | "suit" | "wade" | "under" | "emerge"; spot: TileXY; water: TileXY; pond: Pond; at: number; dive: ScubaDive | null; failed: boolean; splashed: boolean; style0: number | null } | null = null;
  /** In the Library's hall or one of its wings. */
  private libraryRoom: LibraryRoom | null = null;
  /** Your three hands while a rock paper scissors match waits on your pick. */
  private rpsPicker = new RpsPicker((pick) => this.socket?.send({ t: "RpsPick", pick }));
  /** The bar's pool table, where the map has one. */
  private pool: PoolPanel | null = null;
  /** The game on the pool table as the room sees it: the balls, the players round it, their cues. */
  private poolLive: PoolLive | null = null;
  /** The bowling alley's lanes. */
  private bowling: BowlingPanel | null = null;
  /** The gladiator arena out in the park. */
  private arena: ArenaShow | null = null;
  /** Paintball at the Splat Yard. */
  private paintball: PaintballShow | null = null;
  /** The skatepark, if this map has one, and its shop truck's seller. */
  private skate: SkatePark | null = null;
  /** The Fairground's mini golf course, if the map has one. */
  private golf: MiniGolf | null = null;
  /** A walk golf's asked for (to your ball, the next tee): let through while you're playing. */
  private golfWalk = false;
  private skateShop: SkateShop | null = null;
  /** The Skate Trainer by the park's gate, and a lesson waiting for you to get into the park to start. */
  private trainer: SkateTrainer | null = null;
  private rideWhenIn: "free" | "run" | "line" | null = null;
  /** Dusty's van: building your board. */
  private skateShopPanel: SkateShopPanel | null = null;
  /** Shoes from the alley's counter (just for fun: the shoe man remembers). */
  private rentedShoes = false;
  /** When we last reminded a bowler they can't walk off mid-game. */
  private bowlNagAt = 0;
  /** The arcade's cabinets and its prize counter, where the map has them. */
  private arcade: ArcadePanel | null = null;
  /** When who's playing at which table was last worked out. */
  private playingCheckAt = 0;
  /** Fish just landed, held up above their anglers. */
  private catches: CatchShows;
  private namesAt = 0;
  /** What looking after your pet did for it, over its head. */
  private petGains: PetGains;
  /** A catch just announced (and what it brings in): the plain "+1 …" for it would only cover it up. */
  private richToast: { item: number; text: string; until: number } | null = null;
  /** The lucky crate sitting somewhere in the park, if any. */
  private lucky: LuckyCrate;
  /** The Glowroot Labyrinth's lanterns, glimmers and lights (in it only). */
  private lab: Labyrinth | null = null;
  /** The Market fountain's running water, where the map has one. */
  private fountain: FountainFx | null = null;
  /** Rare fish flopping on the bank, to be hit; and where each angler's line went in. */
  private flops: FlopShows;
  /** Your pet leading the way (a skill): to what, since when, and the way there (worked out now and then). */
  private petLeading: { skill: SkillKey; since: number; target: TileXY; path: TileXY[]; pathAt: number } | null = null;
  /**
   * Your pet at the water with you (a fishing skill): from your first cast
   * there till you wander off further than `PET_STAY` (the server's
   * `fishing::PET_STAY`), line in or not.
   */
  private petFishing: { water: TileXY; spot: TileXY } | null = null;
  /** What we last told everyone of where our pet's off to (`PetGoal`): why, where, when. */
  private goalSent = { kind: 0, x: -1, y: -1, at: 0 };
  /** Treat Catch, with someone and your pets (made the first time). */
  private petDuo: PetDuoPanel | null = null;
  private petBounce: PetBouncePanel | null = null;
  private petPlayBtn: HTMLButtonElement | null = null;
  private petPlayWith = { id: 0, at: 0 };
  /** Pets sent to the water's edge for a catch (by their walker): till when. */
  private petAtWater = new Map<number, number>();
  /** Glimmer lures in the water. */
  private lures: LureShows;
  /** Bowling balls rolling up the alley's lanes. */
  private laneBalls: LaneBalls;
  private castAt = new Map<number, TileXY>();
  /** The fisherman on the pier, who buys your catch. */
  private fisherman: FishermanPanel | null = null;
  /** Fisherman Franci on his dock by the little pond. */
  private francy: Francy | null = null;
  /** The stones round Franci's pond, and its frogs. */
  private pond: PondFx | null = null;
  private docks: Docks | null = null;
  /** Others down diving (when last heard of): hidden from the bank. */
  private underwater = new Map<number, number>();
  private shineFx: ShineFx | null = null;
  /** Which fisherman the shop was opened from (they answer when you buy or sell). */
  private shopFrom: "pier" | "franci" = "pier";
  private prizes: PrizePanel | null = null;
  /** The Dance Off machine: its number, the light-up floor and the scoreboard over it. */
  private dance: { cab: number; floor: MapObject; lights: Graphics; board: Text } | null = null;
  /** Dancing next to you when you take on the AI bot at the Dance Off. */
  private danceBot: Avatar | null = null;
  /** A building we're walking to the door of, to go in once we get there. */
  /** Walking up to a door, to go through it (into `club`'s room, for a clubhouse). */
  private entering: { door: TileXY; zone: string; club?: string; arrive?: string } | null = null;
  /** Walking to the way out (the leave button): the exit, and where we stand to use it. */
  private leaving: { exit: MapObject; spot: TileXY } | null = null;
  /** Where the last tap on the world landed, in world pixels (for things that need a precise hit). */
  private lastTapWorld: { x: number; y: number } | null = null;
  /** What we last ordered that isn't beer (☕, 🫖 or 💧), shown as we sip it. */
  private sip = "💧";
  /** When your own wooziness wears off. */
  private soberTimer = 0;
  private grove: Grove | null = null;
  private caretakerTalkAt = 0;
  private sky: Sky;
  private campfire: Campfire | null = null;
  /** For each tile, the nook it's in (0: none), and their names. */
  private nookOf: Uint8Array;
  private nookNames: string[] = [];
  private inNook = 0;
  /** Whom we walk after, and who walks after us. */
  private following: number | null = null;
  /** Everyone in the zone as the server last told it (for the maps), and when. */
  private mapDots: MapDot[] = [];
  private mapDotsAt = 0;
  private followers = new Set<number>();
  private followGoal = "";
  private followCheckAt = 0;
  /** The mood we show others, kept across zones and visits. */
  private mood = loadMood();
  private ringCheckAt = 0;

  constructor(
    private app: Application,
    map: ZoneMap,
    readonly zoneId: string,
    readonly place: Place,
    private ui: Ui,
    private labels: HTMLElement,
    private events: {
      onWelcome(): void;
      onDisconnect(reason: CloseReason): void;
      /** Through a door to `zone`; `arrive` where to come out, if the door says (a metro station). */
      onTravel(zone: string, arrive?: string): void;
      /** Knock on someone's home: visit them if they've invited you. */
      onVisit(owner: string): void;
      /** Watch on a TV (`owner`: whose home the TV's in, to come back to; `channel`: 0 the arena, 1 paintball), or (null) stop and go back. */
      onWatch(owner: string | null, stop?: boolean, channel?: number): void;
      /** Something to pop up a notification for (a parcel landed…), seen only here. */
      onNote?(kind: string, body: Record<string, unknown>): void;
    },
  ) {
    this.hud = ui.hud;
    setRoomSkin(zoneId === "home" ? PLAIN_SKIN : null);
    this.scene = new Scene(app, map);
    // Hidden till we're in it: the camera starts at the map's corner (on the
    // city's houses), and showing that for a frame or two flashes a stranger's street.
    this.scene.world.visible = false;
    this.waterMap = waterMapOf(map);
    // (No minimap in the labyrinth: that would give the way away.)
    ui.minimap.setMap(zoneId === "labyrinth" ? null : map);
    // Inside somewhere with a way out: the leave button in the corner.
    ui.hud.setExit(map.objects.some((o) => o.kind.endsWith("_exit")) ? "Leave" : null);
    this.fairyRing = spot(map, "fairy_ring");
    this.props = new Props(this.scene, map, ui.eco);
    // Your own home, or your club's room (decorated together, ADR 0014 C2).
    // And outdoors, your own front yard.
    const mine = ui.homes.mine;
    const yard = zoneId === "city" && mine ? map.objects.find((o) => o.kind === "yard" && o.label === mine) : undefined;
    ui.bag.placeable = (zoneId === "home" && place.owner === ui.social.selfId) || zoneId === "clubroom" || !!yard;
    ui.bag.anywhere = zoneId === "city";
    if (zoneId === "city") {
      this.inMyYard = (t) => !!yard && t.x >= yard.x && t.x < yard.x + yard.w && t.y >= yard.y && t.y < yard.y + yard.h;
      this.props.yardRule = (x, y) => this.inMyYard({ x, y }) && groundAt(map, x, y) !== "path" && groundAt(map, x, y) !== "water";
      const from = spot(map, "mall") ?? { x: 0, y: 0 };
      const doorOf = (plot: string) => spot(map, plot.startsWith("apt:") ? "apartments" : `door:${plot}`);
      this.drones = new Drones(this.scene, ui.life, from, () => (mine ? doorOf(mine) : null), (text) => this.hud.toast(text, 4000), doorOf);
      // Your parcel's landed: a notification pops up (with a chime), as a knock at the door does.
      if (this.events.onNote) this.drones.onLanded = () => this.events.onNote?.("parcel", {});
    }
    this.furniture = new Furniture(map);
    const screenObj = map.objects.find((o) => o.kind === "big_screen");
    if (screenObj) {
      this.screen = new BigScreen(screenObj);
      this.scene.sorted.addChild(this.screen.sprite);
    }
    // Indoors (the mall, the bar, the arcade, the library): the lights are
    // on, no weather, no birds, no wheels, no sprinting; the arcade and the
    // bowling alley are lit by neon.
    const indoors = zoneId === "mall" || zoneId === "bar" || zoneId === "arcade" || zoneId.startsWith("library") || zoneId.startsWith("club") || zoneId === "bowling" || zoneId === "concert_hall" || zoneId === "casino" || zoneId === "museum" || zoneId === "paintball";
    // Under the hedge maze, the labyrinth: always dusk, no weather, no birds.
    const underground = zoneId === "labyrinth";
    this.outdoors = !indoors && !underground && zoneId !== "home";
    this.ambient = new Ambient(this.scene, map, indoors || underground || zoneId === "home");
    this.daynight = new DayNight(app, this.scene, map, indoors, zoneId === "arcade" || zoneId === "bowling" || zoneId === "casino" || zoneId === "concert_hall", underground ? 22.5 : null);
    this.milestones = new Milestones(this.scene, map, (x, y, s, foot) => this.daynight.addLight(x, y, s, foot), app.stage);
    // Lamps really light things, in a home and in a front yard.
    this.props.lightUp = {
      add: (x, y, color, scale, key) => this.daynight.roomGlow(x, y, color, scale, scale, key),
      lit: (n) => (this.daynight.roomLit = n),
    };
    if (zoneId === "home") {
      const windows = map.decor.flatMap((d, i) => (map.decor_legend[d] === "home_window" ? [{ x: ((i % map.width) + 0.5) * TILE, y: (Math.floor(i / map.width) + 3) * TILE }] : []));
      this.daynight.enterRoom(windows);
      const hearth = map.objects.find((o) => o.kind === "fireplace");
      if (hearth) this.daynight.roomGlow((hearth.x + hearth.w / 2) * TILE, (hearth.y + 1.5) * TILE, 0xff9a4a, 3.4);
      if (place.owner) void ui.life.look(place.owner).then((l) => this.applyLook(l)).catch(() => {});
    }
    if (zoneId === "city") {
      ui.town
        .loadGoal()
        .then((g) => this.milestones.apply(g.reached))
        .catch(() => {});
    }
    this.setupCorners(map);
    this.weather = new Weather(app, this.scene, map, indoors || underground || zoneId === "home");
    this.catches = new CatchShows(this.scene);
    this.petGains = new PetGains(this.scene);
    this.lucky = new LuckyCrate(this.scene);
    if (underground) {
      this.scene.closeView = true;
      this.scene.zoomSnap();
      this.scene.resize();
      this.lab = new Labyrinth(this.scene, map, this.daynight, {
        toast: (t, ms) => this.hud.toast(t, ms),
        selfId: () => this.selfId,
        nameOf: (id) => this.avatars.get(id)?.info.name ?? "Someone",
        selfTile: () => {
          const p = this.self?.pos;
          return p ? { x: Math.round(p.x), y: Math.round(p.y) } : null;
        },
        people: () =>
          [...this.avatars.values()].map((a) => ({ id: a.info.id, x: a.sprite.position.x, y: a.sprite.position.y, tile: { x: Math.round(a.pos.x), y: Math.round(a.pos.y) } })),
        goUp: () => this.goTo("city"),
      });
    }
    const fountain = map.objects.find((o) => o.kind === "fountain");
    if (fountain) this.fountain = new FountainFx(this.scene, fountain);
    this.flops = new FlopShows(this.scene);
    this.lures = new LureShows(this.scene, map, (x, y, color) => this.daynight.addGlow(x, y, 3.4, 2.9, color, 0.55));
    this.laneBalls = new LaneBalls(this.scene);
    this.critters = new Critters(app, this.scene, map);
    if (zoneId === "city") {
      this.cat = new Cat(map);
      if (this.cat.active) this.scene.sorted.addChild(this.cat.sprite);
      const grove = new Grove(map, this.scene.sorted);
      if (grove.active) this.grove = grove;
      if (map.objects.some((o) => o.kind === "founders_stone")) this.caretaker = new Caretaker(map, this.scene, labels);
    }
    this.petLife = new PetLife(
      this.scene,
      map,
      ui.pets,
      {
        self: () => this.self,
        avatars: () => this.avatars.values(),
        toast: (t, ms) => this.hud.toast(t, ms),
        refreshLook: () => this.refreshLook(),
        petSpots: () => this.props.petSpots(),
      },
      zoneId === "city",
      zoneId === "home" ? (place.owner ?? null) : null,
    );
    // Fresh pets everywhere (who's out, who's home, how they are).
    void ui.pets.load().catch(() => {});
    this.showPetButton();
    // Through a door, you get off what you ride (it waits for you outside);
    // a test ride ends when you leave the mall.
    const rides = ui.rides;
    if ((zoneId !== "city" && rides.riding) || (zoneId !== "mall" && rides.testRide)) {
      const was = rides.riding ? rides.item(rides.ride)?.name : null;
      void rides
        .set(0)
        .then(() => {
          this.refreshLook();
          if (was) this.hud.toast(`You hop off the ${was.toLowerCase()} at the door. It'll be waiting when you're back outside.`, 4000);
        })
        .catch(() => {});
    }
    this.showRideButton();
    this.showToys();
    if (zoneId === "city") {
      this.houseFronts = new HouseFronts(this.scene, map, ui.goods);
      this.yardStands = new YardStands(this.scene, map, ui.rent, ui.eco);
      void ui.goods.loadHouses().catch(() => {});
    }
    // In through your own front door: a pet out with you is home.
    if (zoneId === "home" && place.owner === ui.social.selfId && ui.pets.mine?.out) void this.petLife.bringHome().catch(() => {});
    // The leaderboard signs: their top five, written on (and kept fresh).
    const signs = new LeaderSigns(this.scene, map.objects);
    if (signs.any) {
      this.leaderSigns = signs;
      void ui.leaders.load().then(() => signs.update(ui.leaders.data)).catch(() => {});
    }
    // Docks and bridges, up off the ground: decks you step up onto.
    this.docks = new Docks(this.scene, map);
    const docks = this.docks;
    this.scene.standHeight = (x, y) => docks.heightAt(x, y);
    // Fisherman Franci, fishing off his dock on the little pond by the Apartments
    // (his catches leap out of the water to him, as yours do).
    const francySpot = map.objects.find((o) => o.kind === "francy");
    if (francySpot) {
      this.francy = new Francy(francySpot, this.scene, labels, this.props, (from, head) => {
        const pool = ui.eco.ofKind("fish", "junk").filter((i) => (i.rarity ?? 0) <= 2);
        const it = pool[Math.floor(Math.random() * pool.length)];
        if (!it) return null;
        this.catches.start(from, head, it.key, it.name, it.rarity ?? 0, it.kind);
        return it;
      });
      const pond = new PondFx(
        this.scene,
        map,
        francySpot,
        () => this.self?.pos ?? null,
        () => [...this.avatars.values()].map((a) => a.pos),
      );
      if (pond.active) {
        this.pond = pond;
        this.scene.setPool(pond.pool());
        // (Lures in it stay on its water, off its stones.)
        this.lures.wet = (x, y) => pond.wetAt(x, y);
        this.lures.over = () => pond.edgeLayer;
      }
    }
    // Scooby the Scuba Diver, on the pond's shore (and now and then swimming across it).
    if (zoneId === "city") {
      this.scooby = Scooby.on(map, this.scene, labels);
      if (this.scooby) this.scubaShop = new ScubaShopPanel(ui.eco, (name) => this.scooby?.say(name ? `The ${name}! Oh, you'll love it down there.` : "Lovely!"));
    }
    // The fisherman stands still on his spot (a one-tile "counter" just below it).
    const fisher = map.objects.find((o) => o.kind === "fisherman");
    if (fisher) this.clerk = new Clerk(map, { ...fisher, x: fisher.x - 1, y: fisher.y + 1, w: 3, h: 1 }, this.scene, labels, FISHERMAN);
    // Either fisherman buys your catch and sells the rod and lures (whoever
    // you asked does the talking).
    if (fisher || francySpot) {
      const say = (text: string) => (this.shopFrom === "franci" ? this.francy?.say(text) : this.clerk?.say(text));
      this.fisherman = new FishermanPanel(ui.eco, (coins, best) => {
        say(coins >= 8 ? `Now that's a catch! ${coins} coins for you.` : `${coins} coins, as promised. Thanks!`);
        this.hud.toast(`🎣 Sold to the fisherman: +${coins} coins (best: ${best.name})`, 3500);
      }, () => {
        say("She's a beauty. Fish'll practically jump onto that hook!");
        this.hud.toast("🎣 You bought the Angler's Rod! Fish bite sooner and you get an extra swing.", 4500);
      }, () => {
        say("Toss that in where you fish. They can't resist the shine!");
        this.hud.toast("✨ A Glimmer Lure! Tap the water and choose to throw it in.", 4500);
      });
      this.fisherman.onQuestDone = (magnet) => {
        say(magnet ? "That's the whole magnet order! What a haul." : "That's my whole order! You're a proper angler.");
        this.hud.toast(`${magnet ? "🧲 The fisherman's magnet order" : "📜 The fisherman's daily order"} is done! A new one comes in 20 hours.`, 5000);
        sfx.cash(1, 100);
      };
    }
    const bar = map.objects.find((o) => o.kind === "bar_counter");
    if (bar) this.clerk = new Clerk(map, bar, this.scene, labels, BARTENDER);
    // The Casino's croupier, behind the roulette table, calls the game for
    // everyone; the chips and the ball show on the table itself.
    if (map.objects.some((o) => o.kind === "casino_jukebox")) {
      const music = new JukeboxMusic();
      this.jukebox = { music, panel: new JukeboxPanel(music) };
    }
    const wheel = map.objects.find((o) => o.kind === "roulette_table");
    if (wheel) {
      this.clerk = new Clerk(map, wheel, this.scene, labels, CROUPIER);
      const fx = new RouletteFx(this.scene, wheel, ui.tables, {
        say: (t) => this.clerk?.say(t),
        cheer: (name) => {
          for (const a of this.avatars.values()) if (a.info.name === name) a.flash("🎉");
        },
      });
      this.rouletteFx = fx;
      void ui.tables.load().catch(() => {});
      this.disposers.push(() => fx.destroy());
    }
    // What you read shows in your hands; books stay in the library unless
    // they're borrowed.
    // On a call: the phone at your ear, for everyone to see.
    ui.calls.onCalling = (on) => {
      this.socket?.send({ t: "Calling", on });
      this.self?.setCalling(on);
    };
    ui.reader.onRead = (b) => {
      this.socket?.send({ t: "Reading", book: b?.id ?? 0 });
      this.self?.setReading(b?.id ?? 0);
    };
    if (!zoneId.startsWith("library") && ui.reader.open && !ui.library.isBorrowed(ui.reader.bookId)) {
      ui.reader.hide();
      this.hud.toast("📚 Library books stay in the library unless you borrow them. Tap Borrow on a book's card to take it with you.", 6000);
    }
    if (zoneId === HALL || wingOfZone(zoneId)) {
      this.libraryRoom = new LibraryRoom(this.scene, map, zoneId, ui.library);
      const desk = map.objects.find((o) => o.kind === "circulation_desk");
      if (desk) this.clerk = new Clerk(map, desk, this.scene, labels, LIBRARIAN);
    }
    const prizeCounter = map.objects.find((o) => o.kind === "prize_counter");
    if (prizeCounter) {
      this.clerk = new Clerk(map, prizeCounter, this.scene, labels, ATTENDANT);
      this.prizes = new PrizePanel(ui.eco, (name) => {
        this.clerk?.say(`One ${name}, all yours! Looks great.`);
        this.hud.toast(`🎟️ You got the ${name}! It's in your bag.`, 4000);
      });
    }
    const cabinets = map.objects.filter((o) => CABINET_KINDS.includes(o.kind));
    if (cabinets.length) {
      this.arcade = new ArcadePanel(
        cabinets.map((o) => o.label ?? "Arcade"),
        () => this.selfId,
        (id) => this.avatars.get(id)?.info.name ?? "someone",
        (m) => this.socket?.send(m),
        () => this.socket?.clock.now() ?? 0,
        () => ui.sound.muted,
      );
      const machine = map.objects.find((o) => o.kind === "dance_machine");
      const floor = map.objects.find((o) => o.kind === "dance_floor");
      if (machine && floor) {
        const lights = new Graphics();
        lights.zIndex = floor.y * TILE + 2;
        this.scene.sorted.addChild(lights);
        this.scene.lieFlat(lights);
        const board = new Text({ text: "", style: { fontFamily: "ui-monospace, monospace", fontSize: 9, fontWeight: "bold", fill: 0xfff1b0, stroke: { color: 0x05030c, width: 3 }, align: "center" } });
        board.anchor.set(0.5, 1);
        board.resolution = 4;
        board.position.set((machine.x + machine.w / 2) * TILE, machine.y * TILE - 50);
        board.zIndex = 1e6;
        this.scene.sorted.addChild(board);
        this.scene.standOn(board, (machine.y + machine.h) * TILE);
        this.dance = { cab: cabinets.indexOf(machine), floor, lights, board };
      }
    }
    if (map.objects.some((o) => o.kind === "bowling_lane")) {
      this.bowling = new BowlingPanel(
        () => this.selfId,
        (id) => this.avatars.get(id)?.info.name ?? "someone",
        (m) => this.socket?.send(m),
      );
    }
    if (map.objects.some((o) => o.kind === "arena")) {
      this.arena = new ArenaShow(
        this.scene,
        map,
        labels,
        app.canvas,
        () => this.selfId,
        (id) => this.avatars.get(id),
        (id) => this.avatars.get(id)?.info.name ?? "someone",
        () => this.socket?.clock.now() ?? 0,
        (m) => {
          // (Into the games: on foot, off your board or ride, at once.)
          if (m.t === "ArenaJoin" || m.t === "ArenaStart") this.leaveRide();
          this.socket?.send(m);
        },
        (x, y) => this.daynight.addGlow(x, y, 3.4, 2.9, 0xff6a20, 0.55),
        () => this.avatars.values(),
      );
    }
    if (map.objects.some((o) => o.kind === "sk_shop")) this.skateShop = new SkateShop(map, this.scene, labels);
    if (map.objects.some((o) => o.kind === "minigolf")) {
      this.golf = new MiniGolf(
        this.scene,
        map,
        app.canvas,
        () => this.selfId,
        (id) => this.avatars.get(id),
        (m) => this.socket?.send(m),
        () => this.socket?.clock.now() ?? performance.now(),
        (t) => {
          this.golfWalk = true;
          try {
            this.moveTo(t, false);
          } finally {
            this.golfWalk = false;
          }
        },
        (x, y, scale) => this.daynight.addLight(x, y, scale),
        // The golf bot golfer (a 1v1 against it): a sporty look, a visor.
        (at) => {
          const info = { id: GOLF_BOT, name: "Golf Bot 🤖", look: SKATE_BOT_LOOK, x: at.x, y: at.y, state: 0, speedX10: 0, t0: 0, sprintIn: 0, path: [], mood: 0, away: false, style: 0, pet: 0, vehicle: 0, tool: 0, reading: 0, calling: false, bot: true };
          const a = new Avatar(info, this.scene, labels, false, this.socket?.clock.now() ?? performance.now());
          a.markNpc();
          return a;
        },
      );
    }
    if (map.objects.some((o) => o.kind === "sk_park")) {
      this.skate = new SkatePark(
        this.scene,
        map,
        labels,
        app.canvas,
        () => this.selfId,
        (id) => this.avatars.get(id),
        (id) => this.avatars.get(id)?.info.name ?? "someone",
        (m) => this.socket?.send(m),
        (text, ms) => this.hud.toast(text, ms ?? 3000),
        ui.eco,
        this.daynight.lightLayer,
        // The bot you take on in a 1v1: a skater of its own, beside you.
        (x, y) => {
          const info = { id: SKATE_BOT_ID, name: "Skate bot 🤖", look: SKATE_BOT_LOOK, x, y, state: 0, speedX10: 0, t0: 0, sprintIn: 0, path: [], mood: 0, away: false, style: 0, pet: 0, vehicle: 0, tool: 0, reading: 0, calling: false, bot: false };
          const bot = new Avatar(info, this.scene, this.labels, false, 0);
          bot.markNpc();
          return bot;
        },
        // Riding out of the park (through a gate, onto the street): no stop, no
        // getting off: out of the park's skating and onto your everyday
        // skateboard, rolling on the way you were going.
        (tx, ty, dx, dy) => {
          const self = this.self;
          if (!self || !walkable(map, tx, ty)) return false;
          this.leftParkAt = performance.now();
          // (Off the board onto the tile you're on, drawn on from where you were: no jump.)
          this.skate?.stop();
          // (Your everyday board is already under you: put there as you started skating.)
          const rides = this.ui.rides;
          const board = rides.owned().find((v) => v.meta.code === SKATEBOARD);
          if (board && !rides.riding) void this.rideOn(board, true);
          // As far on as the way goes (up to eight tiles), so you keep rolling.
          let far = { x: tx, y: ty };
          for (let k = 1; k <= 8; k++) {
            const p = { x: Math.round(tx + dx * k), y: Math.round(ty + dy * k) };
            if (!walkable(map, p.x, p.y)) break;
            far = p;
          }
          this.moveTo(far, false);
          return true;
        },
      );
      const skate = this.skate;
      // The Skate Trainer: lessons, tried on a board (in the park, walked in first if you're not).
      if (zoneId === "city") {
        this.trainer = new SkateTrainer(this.scene, labels, (mode) => {
          const self = this.self;
          if (!self) return false;
          if ((skate.capturing && !skate.street) || skate.inPark(self.pos.x, self.pos.y)) {
            skate.start(mode);
            return skate.capturing;
          }
          const gate = { x: 88, y: 217 };
          this.moveTo(nearestWalkable(map, gate.x, gate.y, 3) ?? gate, true);
          this.rideWhenIn = mode;
          return true;
        });
        skate.watch = (e, me) => this.trainer?.watch(e, me);
        // Today's skate quests, for the daily missions.
        ui.daily.skateQuests = () => skate.quests.today();
        // Off your board out on the streets: off your everyday board too (walking).
        skate.onStreetOff = () => void this.rideOn(null, true);
      }
      this.skateShopPanel = new SkateShopPanel(ui.eco, () => skate.board, (k) => skate.setKit(k), skate.quests, (day, slot) => this.socket?.send({ t: "SkateQuest", day, slot }));
      const panel = this.skateShopPanel;
      skate.questsChanged = () => {
        if (panel.open) panel.render();
        if (ui.daily.open) void ui.daily.refresh();
      };
      // Claimed from the daily missions too, anywhere in the city (not just at the van).
      const claimSkate = (slot: number) => this.socket?.send({ t: "SkateQuest", day: skate.quests.day, slot });
      ui.daily.claimSkate = claimSkate;
      this.disposers.push(() => {
        if (ui.daily.claimSkate === claimSkate) ui.daily.claimSkate = null;
      });
    }
    if (map.objects.some((o) => o.kind === "pb_field")) {
      this.paintball = new PaintballShow(
        this.scene,
        map,
        labels,
        app.canvas,
        () => this.selfId,
        (id) => this.avatars.get(id),
        (id) => this.avatars.get(id)?.info.name ?? "someone",
        () => this.socket?.clock.now() ?? 0,
        (m) => {
          // (Into a match: on foot, off your board or ride, at once.)
          if (m.t === "PbJoin") this.leaveRide();
          this.socket?.send(m);
        },
        zoneId !== "paintball",
        (x, y) => this.daynight.addGlow(x, y, 3.4, 2.9, 0xffffff, 0.55),
      );
    }
    const shoes = map.objects.find((o) => o.kind === "shoe_counter");
    if (shoes) this.clerk = new Clerk(map, shoes, this.scene, labels, SHOE_GUY);
    // (At home and in a club room, a pool table may be put up: one to play on.)
    if (map.objects.some((o) => o.kind === "pool_table") || zoneId === "home" || zoneId === "clubroom") {
      this.pool = new PoolPanel(
        () => this.selfId,
        (id) => this.avatars.get(id)?.info.name ?? "someone",
        (m) => this.socket?.send(m),
      );
      const pool = this.pool;
      this.poolLive = new PoolLive(
        this.scene,
        () => map.objects.find((o) => o.kind === "pool_table") ?? this.props.poolTable,
        (id) => this.avatars.get(id),
        () => this.selfId,
        () => pool.myAim,
      );
    }
    this.sky = new Sky(app, this.scene, () => this.onShootingStar());
    const fire = map.objects.find((o) => o.kind === "campfire");
    if (fire) {
      this.campfire = new Campfire({ x: fire.x, y: fire.y });
      this.sky.glowLayer.addChild(this.campfire.flames);
      this.scene.standOn(this.campfire.flames, (fire.y + 1) * TILE);
    }
    this.nookOf = new Uint8Array(map.width * map.height);
    map.objects
      .filter((o) => o.kind === "nook")
      .forEach((o, i) => {
        this.nookNames.push(o.label ?? "");
        for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) this.nookOf[y * map.width + x] = i + 1;
      });
    // Founders: trees in the grove and a leaf by their names.
    this.disposers.push(ui.welcome.onChange(() => this.applyFounders()));
    // Money in, from anywhere (a sale, a prize, a win): a coin over your head
    // and a cha-ching. (Not for the balance first arriving as the game loads.)
    let lastCoins = ui.eco.coins;
    let coinsKnown = ui.eco.items.size > 0;
    this.disposers.push(
      ui.eco.onChange(() => {
        const now = ui.eco.coins;
        if (coinsKnown && now > lastCoins) this.coinPop(now - lastCoins);
        lastCoins = now;
        coinsKnown ||= ui.eco.items.size > 0;
      }),
    );
    this.applyFounders();
    void ui.welcome.loadFounders().catch(() => {});
    // Club crests by names (asked afresh in each place).
    ui.clubs.forgetBadges();
    // Bugs and mushrooms out in the green places (ADR 0019).
    if (zoneId === "city") {
      const fx = new NatureFx(this.scene, ui.forage);
      this.natureFx = fx;
      this.natureLoadAt = 0;
      this.disposers.push(() => {
        fx.destroy();
        this.natureFx = null;
        this.stalking = null;
      });
    }
    // The Museum & Gallery (ADR 0018): the paintings on the stands, the fish in the tanks.
    if (zoneId === "museum") {
      const fx = new MuseumFx(this.scene, ui.museum);
      this.museumFx = fx;
      this.disposers.push(() => fx.destroy());
    }
    // The Casino (ADR 0017): after half an hour's play, a gentle reminder.
    if (zoneId === "casino") {
      const since = performance.now();
      const timer = window.setInterval(() => {
        const mins = Math.round((performance.now() - since) / 60_000);
        void ui.casino
          .load()
          .then((s) => this.hud.toast(`🕰️ You've been in the casino ${mins} minutes. Today: ${s.today.net >= 0 ? "+" : ""}${s.today.net} coins. Time for a stretch?`, 8000))
          .catch(() => {});
      }, 30 * 60_000);
      this.disposers.push(() => window.clearInterval(timer));
    }
    // The Concert Hall (ADR 0015): hear whoever's on stage; 🎤 by their name.
    if (zoneId === "concert_hall") {
      void ui.concert.enterHall().catch(() => {});
      this.disposers.push(ui.concert.onChange(() => this.showStage()));
      this.disposers.push(() => void ui.concert.leaveHall());
    }
    // The café (ADR 0021): everyone hears everyone, once you've said yes.
    if (zoneId === "bar") this.openCafeVoice();
    // The clubhouses on the club lots, as they change (C3).
    if (zoneId === "city") {
      this.dressLots(ui.clubs.lots);
      this.disposers.push(ui.clubs.onLots((lots) => this.dressLots(lots)));
    }
    this.disposers.push(ui.clubs.onBadges(() => this.applyClubBadges()));
    this.chess = new ChessPanel(document.body, () => this.selfId, {
      move: (table, uci) => this.socket?.send({ t: "GameMove", table, uci }),
      close: () => this.chess.hide(),
      nameOf: (id) => this.avatars.get(id)?.info.name ?? "someone",
    });
    this.bindInput();
    const tick = () => this.update();
    app.ticker.add(tick);
    this.disposers.push(() => app.ticker.remove(tick));
  }

  connect(serverUrl: string, joinToken: string) {
    // One connection at a time: a second would show you twice, and the zone
    // would then drop the first as "signed in elsewhere".
    this.socket?.close();
    this.clearAvatars();
    this.socket = new ZoneSocket(serverUrl, joinToken, this.scene.viewTiles(), (m) => this.handle(m), (r) => {
      this.socket = null;
      this.events.onDisconnect(r);
    });
  }

  /** The player's tile, rounded (null before the welcome). */
  get position(): TileXY | null {
    const a = this.self;
    return a ? { x: Math.round(a.pos.x), y: Math.round(a.pos.y) } : null;
  }

  /** Which way the player last faced, walking (radians, 0 = east; south to start). */
  private headingAngle = Math.PI / 2;

  /** Which way the player faces (radians): the way they're walking, or last walked. */
  get heading(): number {
    const m = this.self?.currentMotion;
    const now = this.socket?.clock.now();
    const h = m && now !== undefined ? headingAt(m, now) : null;
    if (h) this.headingAngle = Math.atan2(h.y, h.x);
    return this.headingAngle;
  }

  /** Where everyone else in view is (tiles), for the maps. */
  get others(): Other[] {
    const { social } = this.ui;
    const near = [...this.avatars.values()].filter((a) => a.info.id !== this.selfId && a.info.id > 0);
    const out: Other[] = near.map((a) => ({ ...a.pos, name: a.info.name, bot: a.info.bot || isBotName(a.info.name), friend: !!social.friendByName(a.info.name) }));
    // Out of view (across town): where the server last said, while that's fresh.
    if (performance.now() - this.mapDotsAt < 6000) {
      for (const d of this.mapDots) {
        if (d.id === this.selfId || this.avatars.has(d.id) || social.isBlockedName(d.name)) continue;
        out.push({ x: d.x, y: d.y, name: d.name, bot: d.bot || isBotName(d.name), friend: !!social.friendByName(d.name) });
      }
    }
    return out;
  }

  /** The rest of the player's walk (where they are, then each turn ahead), or null standing still. */
  get route(): TileXY[] | null {
    const m = this.self?.currentMotion;
    const now = this.socket?.clock.now();
    if (!m || now === undefined) return null;
    const r = routeAhead(m, now);
    return r.length >= 2 ? r : null;
  }

  private get self(): Avatar | undefined {
    return this.avatars.get(this.selfId);
  }

  private clearAvatars() {
    for (const a of this.avatars.values()) a.destroy();
    this.avatars.clear();
    this.selfId = 0;
  }

  private upsert(info: Extract<ServerMsg, { t: "Spawn" }>["entity"], now: number) {
    const existing = this.avatars.get(info.id);
    // Our own avatar is predicted locally; server snapshots of it (e.g. in a
    // CellEnter after crossing a cell) would only pull it back in time.
    if (existing && info.id === this.selfId) return;
    if (existing) existing.apply(info, now);
    else {
      const a = new Avatar(info, this.scene, this.labels, info.id === this.selfId, now);
      a.setAway(info.away);
      a.setFounder(this.ui.welcome.founderNamed(info.name)?.no ?? null);
      a.setClub(this.ui.clubs.badgeOf(info.name));
      if (this.zoneId === "concert_hall") a.setPerforming(this.ui.concert.stage?.name === info.name);
      if (this.zoneId === "bar") a.setPerforming(this.ui.lounge.speaking.has(info.name), "🗣️");
      this.avatars.set(info.id, a);
    }
  }

  private applyFounders() {
    this.grove?.setFounders(this.ui.welcome.founders);
    for (const a of this.avatars.values()) a.setFounder(this.ui.welcome.founderNamed(a.info.name)?.no ?? null);
  }

  /**
   * The café's voice: joined the way you chose at the door, or asked now if
   * you came in another way; the bar along the top while you're in, 🗣️ by
   * whoever's talking, and out of the voice as you leave.
   */
  private openCafeVoice() {
    const lounge = this.ui.lounge;
    const join = (c: Consent) =>
      void lounge.join(c).catch((e) => this.hud.toast(`🎙️ ${e instanceof Error ? e.message : "The café's voice isn't answering."}`, 4500));
    const ask = () =>
      this.ui.menu.showWith("☕ Café voice", CAFE_WARNING, [
        ["🎙️ Join, microphone on", () => join("mic")],
        ["🔇 Join, muted (just listen)", () => join("muted")],
        ["Not now", () => this.hud.toast("☕ No voice for you, then. Tap “Join voice” up top if you change your mind.", 4000)],
      ]);
    const bar = new LoungeBar(lounge, ask);
    const said = cafeConsent && performance.now() < cafeConsent.until ? cafeConsent.c : null;
    cafeConsent = null;
    if (said) join(said);
    else {
      const t = window.setTimeout(ask, 900);
      this.disposers.push(() => window.clearTimeout(t));
    }
    this.disposers.push(lounge.onChange(() => this.showSpeakers()));
    this.disposers.push(() => {
      bar.destroy();
      void lounge.leave();
    });
  }

  /** 🗣️ by the names of whoever's talking in the café. */
  private showSpeakers() {
    const talking = this.ui.lounge.speaking;
    for (const a of this.avatars.values()) a.setPerforming(talking.has(a.info.name), "🗣️");
  }

  /** Lights the stage with the performer's name, and 🎤 by theirs. */
  private showStage() {
    const s = this.ui.concert.stage;
    for (const o of this.scene.map.objects) {
      if (o.kind !== "concert_stage" && o.kind !== "concert_curtain") continue;
      if ((o.title ?? null) === (s?.name ?? null)) continue;
      o.title = s?.name;
      this.scene.redraw(o);
    }
    for (const a of this.avatars.values()) a.setPerforming(!!s && a.info.name === s.name);
  }

  /** Puts each club's house (crest, colour, name) on the lot it rents. */
  private dressLots(lots: import("./clubs").Lot[]) {
    for (const o of this.scene.map.objects) {
      if (o.kind !== "club_house") continue;
      const c = lots.find((l) => l.lot === o.label)?.club ?? null;
      if ((o.club ?? null) === (c?.id ?? null)) continue;
      o.club = c?.id;
      o.title = c?.name;
      o.sign = c?.crest;
      o.color = c?.color;
      this.scene.redraw(o);
    }
  }

  private applyClubBadges() {
    for (const a of this.avatars.values()) a.setClub(this.ui.clubs.badgeOf(a.info.name));
  }

  /** Ties `panel` to a place: it closes once you walk away from it. */
  private near<P extends Panel>(panel: P, at: { x: number; y: number }, range = 5): P {
    panel.anchor = { x: at.x, y: at.y, range };
    return panel;
  }

  /** Closes a place's panel when you've walked off (not while walking there). */
  private closeIfWalkedAway() {
    const p = Panel.open;
    const self = this.self;
    if (!p?.anchor || !self) return;
    const a = p.anchor;
    const here = { x: Math.round(self.pos.x), y: Math.round(self.pos.y) };
    // On your board: where it's headed (it doesn't walk to a destination).
    const dest = this.skate?.street ? (this.boardDest ?? here) : self.destination;
    // (Opened from further off: open till you go further off than that.)
    a.reach ??= Math.max(a.range, Math.min(cheb(here, a), cheb(dest, a)));
    if (cheb(dest, a) > a.reach && cheb(here, a) > a.reach) p.hide();
  }

  /** A house's door: yours (go in), someone's (knock), or free (move in). */
  private tapHouse(lot: string) {
    const self = this.self;
    const door = spot(this.scene.map, `door:${lot}`);
    if (!self || !door) return;
    if (cheb(this.standing ?? self.destination, door) > 3) this.moveTo(door, true);
    const homes = this.ui.homes;
    const r = homes.resident(lot);
    const menu = this.near(this.ui.menu, door, 6);
    if (homes.mine === lot) {
      const pet = this.ui.pets.mine;
      const actions: [string, () => void][] = [["Go inside", () => this.goTo("home")]];
      actions.push(["Decorate outside 🎨", () => this.near(this.ui.decorate, door, 6).show()]);
      actions.push(["Your yard stand 🧺", () => this.near(this.ui.yard, door, 6).openFor(lot)]);
      if (pet?.out) actions.push([`Bring ${pet.name} home`, () => void this.petLife.bringHome().catch(() => {})]);
      else if (pet) actions.push([`Take ${pet.name} for a walk 🐾`, () => void this.petLife.takeOut().catch(() => {})]);
      menu.showWith("Your home", "", actions);
    } else if (r) {
      // A friend who lets you drop by: straight in. Anyone else: a knock (in if they've invited you).
      if (this.ui.social.canDropIn(r.owner)) menu.showWith(`${r.name}'s home`, "Friends are welcome any time.", [["Go in", () => this.visit(r.owner)]]);
      else menu.showWith(`${r.name}'s home`, "Friends can come in when they're invited.", [["Knock", () => this.visit(r.owner)]]);
    } else if (homes.mine) {
      menu.showWith("A free house", "Someone new could make it their home.", []);
    } else {
      const t = homes.cottage;
      const price = t ? `A ${t.name}, ${t.rent} coins a week (you can move up to a bigger house later).` : "";
      menu.showWith("A free house", `A garden, a postbox and a front door of your own. ${price}`, [
        [
          "Move in 🏡",
          () =>
            void homes
              .claim(lot)
              .then(() => void this.ui.rent.load().catch(() => {}))
              .then(() => this.hud.toast("🏡 Welcome home! Tap your door to go inside. It's on your map now.", 6000))
              .catch((e) => this.hud.toast(e instanceof Error ? e.message : "That didn't work.", 4000)),
        ],
      ]);
    }
  }

  /** Walks to the nearest free house's door; false if none is free. */
  findHome(): boolean {
    const self = this.self;
    if (!self) return false;
    let best: { lot: string; d: number } | null = null;
    for (const o of this.scene.map.objects) {
      if (o.kind !== "house" || !o.label || this.ui.homes.resident(o.label)) continue;
      const d = Math.hypot(o.x - self.pos.x, o.y - self.pos.y);
      if (!best || d < best.d) best = { lot: o.label, d };
    }
    if (!best) return false;
    return this.walkToSpot(`door:${best.lot}`);
  }

  /** Walks to a named place on this map ("pier", "grove"…); false if it isn't here. */
  walkToSpot(key: string): boolean {
    const t = spot(this.scene.map, key);
    if (!t) return false;
    this.walkTo(t);
    return true;
  }

  /** Walks to (near) `t`, e.g. where the Caretaker's tasks point. */
  walkTo(t: TileXY) {
    const spot = nearestWalkable(this.scene.map, t.x, t.y, 3);
    if (spot) this.moveTo(spot, true);
  }

  /** Tapping the Caretaker opens their panel. */
  /** The Skate Trainer: over to him, a hello, and his lessons. */
  private tapTrainer(sx: number, sy: number): boolean {
    const t = this.trainer;
    if (!t) return false;
    const w = this.scene.screenToWorld(sx, sy);
    if (!t.hit(w.x / TILE, w.y / TILE)) return false;
    const at = { x: Math.round(t.pos.x), y: Math.round(t.pos.y) };
    const self = this.self;
    if (self && cheb(this.standing ?? self.destination, at) > 2) {
      const spot = nearestWalkable(this.scene.map, at.x - 1, at.y, 2);
      if (spot) this.moveTo(spot, true);
    }
    t.greet();
    this.near(t.panel, at, 7).show();
    return true;
  }

  /**
   * Off your board and whatever you ride, on foot: for a game that needs you
   * walking (a fight in the arena, the Splat Yard, the bowling). Quiet, and
   * safe to call any time (nothing to get off: nothing happens).
   */
  leaveRide() {
    this.boardGoal = null;
    if (this.skate?.capturing) this.skate.stop();
    if (this.ui.rides.riding && !this.dismounting) void this.rideOn(null, true);
  }

  /**
   * Each frame: in a game (the arena, the Splat Yard, the bowling), off any
   * board or ride; doing something on the spot (fishing, sitting) or in a
   * rowboat, off the board's physics (your board waits under you, and you're back on it after).
   */
  private offRideForGames() {
    const self = this.self;
    if (this.inAGame()) {
      if (this.skate?.capturing || this.ui.rides.riding) this.leaveRide();
      return;
    }
    if (this.skate?.street && ((self && self.state !== 0) || this.boat)) {
      this.boardGoal = null;
      this.skate.stop();
    }
  }

  /** A game that has you now (fighting, playing paintball, bowling): no board, no ride. */
  private inAGame(): boolean {
    return !!this.arena?.capturing || !!this.paintball?.capturing || this.bowlingNow();
  }

  /** Riding your board somewhere (a tap's walk-up, a door): where to, and what then, once there. */
  private boardGoal: { t: TileXY; then?: () => void; at: number } | null = null;
  /** Where your board was last sent (a tap's walk-up, or the ground tapped): a menu by it stays open. */
  private boardDest: TileXY | null = null;
  /** Getting off your board just now (its ride put away): not straight back on it. */
  private dismounting = false;

  /** On your everyday skateboard, in the city: it's always the board's own riding (the park's physics). */
  private get onBoard(): boolean {
    return !!this.skate && this.zoneId === "city" && this.ui.rides.riding && this.ui.rides.ride === SKATEBOARD;
  }

  /**
   * Where you are, for going somewhere: on your board, the tile you're riding
   * over; else where you're walking to.
   */
  private get standing(): TileXY | null {
    const self = this.self;
    if (!self) return null;
    if (this.skate?.street) return { x: Math.floor(self.pos.x + 0.5), y: Math.floor(self.pos.y + 0.875) };
    return self.destination;
  }

  /** On your board: onto its physics (if not on already), from where you are, toward `toward` (world px). */
  private boardOn(toward?: { x: number; y: number }): boolean {
    const sk = this.skate;
    const self = this.self;
    if (!sk || !self) return false;
    if (sk.capturing) return sk.street;
    // (The zone's to know you're on it first, or it won't have you skating out here.)
    if (self.info.vehicle !== SKATEBOARD) return false;
    const m = self.currentMotion;
    const rolling = m && this.socket ? speedAt(m, this.socket.clock.now()) : 0;
    const fx = self.pos.x * TILE + TILE / 2;
    const fy = self.pos.y * TILE + TILE - 4;
    const heading = toward ? Math.atan2(toward.y - fy, toward.x - fx) : Math.PI / 2;
    sk.startStreet(heading, (rolling / 10) * TILE, []);
    return sk.street;
  }

  /** On your board, ride to tile `t` (and `then`, once there): false if the board can't (walk there as ever). */
  private boardTo(t: TileXY, then?: () => void): boolean {
    const w = { x: t.x * TILE + TILE / 2, y: t.y * TILE + TILE - 4 };
    if (!this.boardOn(w)) return false;
    this.skate!.steerTo(w.x, w.y);
    this.boardGoal = { t, then, at: performance.now() };
    this.boardDest = t;
    return true;
  }

  /** Got where your board was headed (or as near as it'll get): what was to happen there, does. */
  private boardArrive() {
    const g = this.boardGoal;
    const sk = this.skate;
    const self = this.self;
    if (!g) return;
    if (!sk?.street || !self || performance.now() - g.at > 20_000) {
      this.boardGoal = null;
      return;
    }
    const d = Math.hypot(self.pos.x - g.t.x, self.pos.y - g.t.y);
    const settled = !sk.aiming && sk.speed < 12;
    if (d > 0.9 && !(settled && d < 2.5)) {
      // (Stopped short of it, a way off: given up on.)
      if (settled && !sk.aiming && sk.speed < 1) this.boardGoal = null;
      return;
    }
    this.boardGoal = null;
    g.then?.();
  }

  /**
   * Your everyday board, under you in the city: always ridden as the park's
   * board (its physics, your deck, your trail), standing still too; never the
   * old tile-by-tile ride. Not while you're sat down, or getting off it.
   */
  private boardAlways() {
    const sk = this.skate;
    const self = this.self;
    if (!sk || !self || sk.capturing || !this.onBoard || this.dismounting || this.place.watch || this.boat) return;
    // (Sitting, fishing, anything but standing about; or in a game: it waits.)
    if (self.state !== 0 || self.moving || this.inAGame() || performance.now() - sk.stoppedAt < 900) return;
    this.boardOn();
  }

  /**
   * The open ground (a tile) under screen point (sx, sy): somewhere just to
   * ride to, nothing and nobody there to tap on (no one, no door or sign,
   * none of your things, no water). Null if there's something there.
   */
  private openGround(sx: number, sy: number): TileXY | null {
    const map = this.scene.map;
    const w = this.scene.screenToWorld(sx, sy);
    const x = w.x / TILE;
    const y = w.y / TILE;
    let t = { x: Math.floor(x), y: Math.floor(y) };
    if ((this.cat?.active && this.cat.hit(x, y)) || this.caretaker?.hit(x, y) || this.clerk?.hit(x, y) || this.francy?.hit(x, y) || this.trainer?.hit(x, y)) return null;
    if (this.petLife.homePetAt(x, y) || this.petLife.showPetAt(x, y) !== null) return null;
    for (const a of this.avatars.values()) {
      if (a.info.id === this.selfId) continue;
      const b = this.scene.screenBounds(a.sprite);
      if (sx >= b.minX && sx <= b.maxX && sy >= b.minY && sy <= b.maxY) return null;
    }
    // (A thing's picture reaches a tile or two above where it stands.)
    const thing = map.objects.some((o) => !MARKERS.has(o.kind) && !OPEN_AREAS.has(o.kind) && !o.kind.startsWith("sk_") && t.x >= o.x && t.x < o.x + o.w && t.y >= o.y - (LOW_REACH.has(o.kind) ? 1 : 2) && t.y < o.y + o.h);
    if (thing) return null;
    const p = this.props;
    if (p.objectAt(t.x, t.y) !== null || p.topAt(t.x, t.y) !== null || p.plotAt(t.x, t.y) || p.pondAt(t.x, t.y) || p.wideAt(t.x, t.y)) return null;
    if (this.drones?.at(t) || this.grove?.at(t)) return null;
    // Nothing there, but nowhere to stand (a tree, a wall, a hedge): the nearest spot that is.
    if (!walkable(map, t.x, t.y)) {
      const near = nearestWalkable(map, t.x, t.y, 3);
      if (!near) return null;
      t = near;
    }
    return t;
  }

  /** Tapped on your board: the Skate Trainer's lessons, there and then (you ride on; it's open while you're nearby). */
  private trainerOnBoard(sx: number, sy: number): boolean {
    const t = this.trainer;
    if (!t) return false;
    const w = this.scene.screenToWorld(sx, sy);
    if (!t.hit(w.x / TILE, w.y / TILE)) return false;
    t.greet();
    this.near(t.panel, { x: Math.round(t.pos.x), y: Math.round(t.pos.y) }, 14).show();
    return true;
  }

  private tapCaretaker(sx: number, sy: number): boolean {
    if (!this.caretaker) return false;
    const w = this.scene.screenToWorld(sx, sy);
    const x = w.x / TILE;
    const y = w.y / TILE;
    if (!this.caretaker.hit(x, y)) return false;
    const self = this.self;
    if (self && cheb(this.standing ?? self.destination, this.caretaker.pos) > 3) this.walkTo(this.caretaker.avatar.destination);
    // Anchored where they stand now: their walks can be long.
    const at = this.caretaker.pos;
    this.near(this.ui.welcomePanel, { x: Math.round(at.x), y: Math.round(at.y) }, 6).show();
    return true;
  }

  // ---- the library ----------------------------------------------------------

  /** The Library's doors, desk, bookcases and signs. */
  private tapLibrary(obj: MapObject): boolean {
    const self = this.self;
    const ui = this.ui;
    if (!self) return false;
    const front = { x: obj.x + Math.floor(obj.w / 2), y: obj.y + obj.h };
    switch (obj.kind) {
      case "library":
        this.enter(front, HALL);
        return true;
      case "library_exit":
      case "home_exit":
        this.goTo("city");
        return true;
      case "wing_exit":
        this.goTo(HALL);
        return true;
      case "wing_door":
        if (obj.label) this.enter({ x: obj.x + 1, y: obj.y + 1 }, obj.label);
        return true;
      case "circulation_desk":
      case "card_catalogue": {
        if (cheb(this.standing ?? self.destination, front) > 2) this.walkTo(front);
        if (obj.kind === "circulation_desk") this.clerk?.chat();
        this.near(ui.catalogue, front, 8).show();
        return true;
      }
      case "new_arrivals":
        if (cheb(this.standing ?? self.destination, front) > 2) this.walkTo(front);
        this.near(ui.shelf, front, 5).openCase(NEW, 0);
        return true;
      case "bookcase": {
        const room = this.libraryRoom;
        if (!room?.wing) return false;
        this.openBookcase(room.wing, Number(obj.label), null);
        return true;
      }
      case "stack_sign": {
        const text = this.libraryRoom?.signText(obj);
        this.hud.toast(`🔖 ${text ?? "Reading the sign…"}`, 5000);
        return true;
      }
    }
    return false;
  }

  // ---- the club hall --------------------------------------------------------

  /** The Club Hall's doors, desk, directory and stairs; a club room's board and banner. */
  private tapClubs(obj: MapObject): boolean {
    const self = this.self;
    const ui = this.ui;
    if (!self) return false;
    const front = { x: obj.x + Math.floor(obj.w / 2), y: obj.y + obj.h };
    const walkUp = () => {
      if (cheb(this.standing ?? self.destination, front) > 2) this.walkTo(front);
    };
    switch (obj.kind) {
      case "club_hall":
        this.enter(front, "club_hall");
        return true;
      case "clubhall_exit":
        this.goTo("city");
        return true;
      case "clubroom_exit":
        this.goTo("club_hall");
        return true;
      case "club_desk":
        walkUp();
        this.near(ui.clubsPanel, front, 8).showList();
        return true;
      case "club_directory":
        walkUp();
        this.near(ui.clubsPanel, front, 8).showDirectory();
        return true;
      case "club_leaderboard":
        walkUp();
        this.near(ui.clubsPanel, front, 8).showLeaderboard();
        return true;
      case "club_events":
        walkUp();
        this.near(ui.clubsPanel, front, 8).showEvents();
        return true;
      // The Casino (ADR 0017): in through its doors (16 and over); inside,
      // the slot machines, the shared tables (roulette, blackjack) and the cashier.
      case "casino":
        this.enter(front, "casino");
        return true;
      // The Museum & Gallery (ADR 0018): one building, a door on each block.
      // In by the Gallery's, you're in the Salon; by the Museum's, the Grand Hall.
      case "museum":
        this.enter(front, "museum");
        return true;
      case "gallery":
        this.enter(front, "museum", "place:gallery");
        return true;
      case "museum_exit":
        this.goTo("city", "place:museum");
        return true;
      case "gallery_exit":
        this.goTo("city", "place:gallery");
        return true;
      case "salon_s":
      case "salon_m":
      case "salon_l":
      case "fame_stand": {
        walkUp();
        const art = this.museumFx?.onStand.get(obj);
        if (art) this.near(ui.artCard, front, 6).showArt(art);
        else this.hud.toast(obj.kind === "fame_stand" ? "🏆 This stand waits for a Hall of Fame winner: the week's most-loved paintings go up here." : "🖼 This frame's empty this hour. Paint something at a Studio easel and hang it!", 4000);
        return true;
      }
      case "studio_easel":
        walkUp();
        this.near(ui.studio, front, 6).show();
        return true;
      case "art_catalogue":
        walkUp();
        this.near(ui.artCatalogue, front, 8).show();
        return true;
      case "museum_desk":
        walkUp();
        this.near(ui.desk, front, 8).show();
        return true;
      case "fish_tank":
        walkUp();
        this.near(ui.nature, front, 8).showRoom("fish");
        return true;
      case "bug_case":
      case "shroom_case":
        walkUp();
        this.near(ui.nature, front, 8).showRoom(obj.kind === "bug_case" ? "bugs" : "shrooms");
        return true;
      case "casino_exit":
        this.goTo("city");
        return true;
      case "slot_machine":
        walkUp();
        this.near(ui.slots, front, 4).show();
        return true;
      case "mega_slot":
        walkUp();
        this.near(ui.mega, front, 4).show();
        return true;
      case "horse_race":
        walkUp();
        this.near(ui.race, front, 5).show();
        return true;
      case "roulette_table":
        walkUp();
        this.near(ui.roulette, front, 6).show();
        return true;
      case "blackjack_table": {
        // Tables are numbered from the left, as the server numbers them.
        const n = this.scene.map.objects
          .filter((o) => o.kind === "blackjack_table")
          .sort((a, b) => a.x - b.x)
          .indexOf(obj);
        walkUp();
        this.near(ui.blackjack.at(Math.max(0, n)), front, 6).show();
        return true;
      }
      case "casino_cage":
        walkUp();
        this.near(ui.cage, front, 5).show();
        return true;
      case "casino_jukebox":
        if (!this.jukebox) return false;
        walkUp();
        this.near(this.jukebox.panel, front, 5).show();
        return true;
      // A metro station (ADR 0016): down the stairs, and the map of the lines.
      case "metro_entrance": {
        const key = this.scene.map.objects
          .filter((s) => s.kind === "spot" && s.label?.startsWith("metro_"))
          .sort((a, b) => Math.hypot(a.x - obj.x, a.y - obj.y) - Math.hypot(b.x - obj.x, b.y - obj.y))[0]?.label;
        if (!key) return true;
        const at = { x: obj.x + obj.w, y: obj.y };
        if (cheb(this.standing ?? self.destination, at) > 2) this.walkTo(at);
        this.near(ui.metro, at, 4).openAt(key);
        return true;
      }
      // The Concert Hall (ADR 0015): in through its doors; inside, the stage.
      case "concert_hall":
        this.enter(front, "concert_hall");
        return true;
      case "concert_exit":
        this.goTo("city");
        return true;
      case "concert_mic":
      case "concert_curtain":
        if (cheb(this.standing ?? self.destination, front) > 3 && obj.kind === "concert_mic") this.walkTo(front);
        this.near(ui.concertPanel, { x: 14, y: 6 }, 9).show();
        return true;
      case "club_house": {
        // A club's house on its lot (C3): members go in; others are told whose it is.
        const club = obj.club ? ui.clubs.club(obj.club) : null;
        if (club) {
          this.enterClubRoom({ x: obj.x + Math.floor(obj.w / 2), y: obj.y + obj.h }, club.id);
        } else if (obj.club) {
          this.hud.toast(`🏠 ${obj.sign ?? ""} ${obj.title}'s clubhouse: members only. Their events are on the What's on board at the Club Hall.`, 5000);
        } else {
          this.hud.toast("🏗️ A club lot, free to rent: a club can build its clubhouse here (a Clubhouse, at the Club Hall's desk).", 5000);
        }
        return true;
      }
      case "club_stairs":
        walkUp();
        this.near(ui.clubsPanel, front, 8).showRooms();
        return true;
      case "club_board":
        walkUp();
        if (this.place.owner) this.near(ui.clubsPanel, front, 8).showClub(this.place.owner);
        return true;
      case "club_banner": {
        const c = this.place.owner ? ui.clubs.club(this.place.owner) : null;
        this.hud.toast(c ? `${c.crest} ${c.name}: ${c.members} member${c.members === 1 ? "" : "s"}.` : "The club's banner.", 4000);
        return true;
      }
    }
    return false;
  }

  /** Walks up to bookcase `n` of this wing and looks at it close up. */
  private openBookcase(wing: string, n: number, mark: number | null) {
    const room = this.libraryRoom;
    const o = room?.caseObj(n);
    const self = this.self;
    if (!room || !o || !self) return;
    const at = room.front(o, self.destination);
    if (cheb(this.standing ?? self.destination, at) > 0) this.walkTo(at);
    this.near(this.ui.shelf, at, 3).openCase(wing, n, mark);
  }

  /** Browsing along a row from the shelf panel. */
  libraryBrowse(wing: string, n: number) {
    if (this.libraryRoom?.wing !== wing) return;
    this.openBookcase(wing, n, null);
  }

  /** How many bookcases a wing has (here: as on the map). */
  libraryCases(wing: string): number {
    return this.libraryRoom?.wing === wing ? this.libraryRoom.caseCount : 0;
  }

  /** "Show me": to the book's wing, up to its bookcase, the spine glowing. */
  libraryShowMe(at: BookPlace, id: number, title: string) {
    const lib = this.ui.library;
    const zone = at.wing === NEW ? HALL : wingZone(at.wing);
    lib.showing = { ...at, id, title };
    if (zone !== this.zoneId) {
      // Through the hall's door for that wing (the hall's own, from a wing).
      this.goTo(zone);
      return;
    }
    this.libraryArrived();
  }

  /** Carries out a "Show me" once we're in the right room and standing. */
  private libraryArrived() {
    const lib = this.ui.library;
    const s = lib.showing;
    const room = this.libraryRoom;
    if (!s || !room || !this.self) return;
    const zone = s.wing === NEW ? HALL : wingZone(s.wing);
    if (zone !== this.zoneId) return;
    lib.showing = null;
    if (s.wing === NEW) {
      const shelf = this.scene.map.objects.find((o) => o.kind === "new_arrivals");
      if (!shelf) return;
      const front = { x: shelf.x + Math.floor(shelf.w / 2), y: shelf.y + shelf.h };
      this.walkTo(front);
      this.near(this.ui.shelf, front, 5).openCase(NEW, 0);
      return;
    }
    if (s.slot === null) return; // just going to the wing
    this.openBookcase(s.wing, s.case, s.slot);
    room.glowAt(s.case, s.slot);
    this.hud.toast(`📍 ${s.title}: bookcase ${s.case + 1}, shelf ${Math.floor(s.slot / 20) + 1}`, 5000);
  }

  /** Tapping the clerk: a word of help, and the racks open. */
  /** A gold coin spinning up over your head, "+N coins", and a cha-ching. */
  private coinPop(amount: number) {
    sfx.cash(1, amount);
    const self = this.self;
    if (!self) return;
    const at = this.scene.headToScreen(self.pos.x + 0.5, self.pos.y + 1, 1);
    const el = document.createElement("div");
    el.className = "coin-pop";
    el.style.left = `${Math.round(at.x)}px`;
    el.style.top = `${Math.round(at.y - 52)}px`; // above the name tag
    const coin = document.createElement("img");
    coin.src = coinIcon();
    coin.alt = "";
    const label = document.createElement("span");
    label.textContent = `+${amount.toLocaleString()}`;
    el.append(coin, label);
    document.body.appendChild(el);
    window.setTimeout(() => el.remove(), 1700);
  }

  /** Tapping Scooby (on the shore, or his snorkel out on the water): a word from him, and his shop. */
  private tapScooby(sx: number, sy: number): boolean {
    if (!this.scooby) return false;
    const w = this.scene.screenToWorld(sx, sy);
    if (!this.scooby.hit(w.x / TILE, w.y / TILE)) return false;
    this.scooby.chat();
    const self = this.self;
    const meet = this.scooby.meetAt(self?.destination ?? { x: 0, y: 0 });
    if (self && cheb(this.standing ?? self.destination, meet) > 2) {
      const near = nearestWalkable(this.scene.map, meet.x, meet.y, 2);
      if (near) this.moveTo(near, true);
    }
    if (this.scubaShop) this.near(this.scubaShop, meet, 6).show();
    return true;
  }

  /** Tapping Fisherman Franci: a word from him, and his shop (sell fish, buy the rod and lures). */
  private tapFrancy(sx: number, sy: number): boolean {
    if (!this.francy) return false;
    const w = this.scene.screenToWorld(sx, sy);
    const x = w.x / TILE;
    const y = w.y / TILE;
    if (!this.francy.hit(x, y)) return false;
    this.francy.chat();
    const at = this.francy.tile;
    const self = this.self;
    if (self && cheb(this.standing ?? self.destination, at) > 2) {
      const near = nearestWalkable(this.scene.map, at.x + 1, at.y, 2);
      if (near) this.moveTo(near, true);
    }
    if (this.fisherman) {
      this.shopFrom = "franci";
      void this.ui.eco.loadAlbum().catch(() => {});
      this.near(this.fisherman, at, 5).show();
    }
    return true;
  }

  private tapClerk(sx: number, sy: number): boolean {
    if (!this.clerk) return false;
    const w = this.scene.screenToWorld(sx, sy);
    const x = w.x / TILE;
    const y = w.y / TILE;
    if (!this.clerk.hit(x, y)) return false;
    this.clerk.chat();
    const map = this.scene.map;
    const bar = map.objects.find((o) => o.kind === "bar_counter");
    if (bar) this.openBar(bar);
    const prizes = map.objects.find((o) => o.kind === "prize_counter");
    if (prizes && this.prizes) this.near(this.prizes, { x: prizes.x + Math.floor(prizes.w / 2), y: prizes.y + prizes.h }, 6).show();
    const fisher = map.objects.find((o) => o.kind === "fisherman");
    if (fisher && this.fisherman) this.openFisherman(fisher);
    const desk = map.objects.find((o) => o.kind === "circulation_desk");
    if (desk) this.near(this.ui.catalogue, { x: desk.x + Math.floor(desk.w / 2), y: desk.y + desk.h }, 8).show();
    const wheel = map.objects.find((o) => o.kind === "roulette_table");
    if (wheel) this.near(this.ui.roulette, { x: wheel.x + Math.floor(wheel.w / 2), y: wheel.y + wheel.h }, 8).show();
    return true;
  }

  /**
   * Everyone in a game at a cabinet or the pool table faces it and looks
   * busy at it (and doesn't doze off, however long they think).
   */
  private markPlayers() {
    const at = new Map<number, { x: number; y: number; kind: PlayKind }>();
    const map = this.scene.map;
    if (this.arcade) {
      map.objects
        .filter((o) => CABINET_KINDS.includes(o.kind))
        .forEach((o, cab) => {
          const st = this.arcade?.stateOf(cab);
          if (st?.status !== ARCADE_PLAYING) return;
          for (const id of [st.a, st.b]) at.set(id, { x: o.x + o.w / 2 - 0.5, y: o.y + o.h / 2, kind: "arcade" });
        });
    }
    const table = map.objects.find((o) => o.kind === "pool_table") ?? this.props.poolTable;
    if (table && this.pool) for (const id of this.pool.players) at.set(id, { x: table.x + table.w / 2 - 0.5, y: table.y + table.h / 2, kind: "pool" });
    // Bowlers stand at the foot of their lane, facing up it.
    if (this.bowling) {
      map.objects
        .filter((o) => o.kind === "bowling_lane")
        .forEach((o, lane) => {
          const up = this.bowling?.upOn(lane) ?? 0;
          for (const id of this.bowling?.players(lane) ?? []) at.set(id, { x: o.x + o.w / 2 - 0.5, y: o.y, kind: id === up ? "bowl-up" : "bowl" });
        });
    }
    for (const [id, a] of this.avatars) a.setPlaying(at.get(id) ?? null);
  }

  /** The lines on a lane's screen: its name when it's free; else who's bowling and their scores, the one up in yellow. */
  private laneBoard(m: Extract<ServerMsg, { t: "BowlState" }>, name: string): { text: string; color: string }[] {
    const who = (id: number) => (id === BOWL_BOT ? "Bot" : (this.avatars.get(id)?.info.name ?? "Bowler"));
    const total = scoreSoFar;
    if (m.status === 0) return [{ text: name, color: "#3fe0ff" }];
    if (m.status === 4) return [{ text: who(m.a), color: "#3fe0ff" }, { text: "waiting...", color: "#ff9a4f" }];
    const playing = m.status === 1;
    const winner = m.status === 2 ? 0 : m.status === 3 ? 1 : -1;
    return [
      [0, m.a, m.rollsA],
      [1, m.b, m.rollsB],
    ].map(([p, id, rolls]) => ({
      text: `${winner === p ? "! " : ""}${who(id as number)} ${total(rolls as number[])}`,
      color: (playing && m.turn === p) || winner === p ? "#ffe14f" : "#3fe0ff",
    }));
  }

  /** Whether we're bowling in a game on one of the lanes now. */
  private bowlingNow(): boolean {
    if (!this.bowling) return false;
    const lanes = this.scene.map.objects.filter((o) => o.kind === "bowling_lane").length;
    for (let i = 0; i < lanes; i++) if (this.bowling.players(i).includes(this.selfId)) return true;
    return false;
  }

  /** Whether someone else is standing on tile `t`, or on their way to it. */
  private occupied(t: TileXY): boolean {
    for (const a of this.avatars.values()) {
      if (a.info.id === this.selfId) continue;
      const d = a.destination;
      if (d.x === t.x && d.y === t.y) return true;
      if (!a.moving && Math.round(a.pos.x) === t.x && Math.round(a.pos.y) === t.y) return true;
    }
    return false;
  }

  /** A free tile right next to `t`, the one nearest us (null if it's hemmed in). */
  private besideOf(t: TileXY): TileXY | null {
    const self = this.self;
    if (!self) return null;
    let best: TileXY | null = null;
    let bestD = Infinity;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const c = { x: t.x + dx, y: t.y + dy };
        if (!walkable(this.scene.map, c.x, c.y) || this.occupied(c)) continue;
        // Nearest us; straight sides before corners when it's a tie.
        const d = Math.hypot(c.x - self.pos.x, c.y - self.pos.y) + (dx && dy ? 0.01 : 0);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
    }
    return best;
  }

  /** The shoe man on which lanes are free. */
  private freeLaneHint(): string {
    const lanes = this.scene.map.objects.filter((o) => o.kind === "bowling_lane");
    const free = lanes.map((o, i) => [o, this.bowling?.statusOf(i) ?? 0] as const).filter(([, st]) => st !== 1);
    if (!free.length) return "All lanes are busy! Grab a seat and watch a frame or two.";
    const waiting = free.find(([, st]) => st === 4);
    if (waiting) return `Someone's waiting for a partner on ${waiting[0].label}! Go say hi.`;
    return `${free.map(([o]) => o.label).join(", ")} ${free.length === 1 ? "is" : "are"} free. Take your pick!`;
  }

  /** Walk up to the fisherman and see what he'll give for your catch. */
  private openFisherman(spot: MapObject) {
    this.shopFrom = "pier";
    const self = this.self;
    const at = { x: spot.x, y: spot.y };
    if (self && cheb(this.standing ?? self.destination, at) > 2) {
      const near = nearestWalkable(this.scene.map, at.x + 1, at.y, 2);
      if (near) this.moveTo(near, true);
    }
    void this.ui.eco.loadAlbum().catch(() => {});
    this.near(this.fisherman!, at, 5).show();
  }

  /** The bartender's menu: a beer, or a glass of water to sober up. */
  private openBar(counter: MapObject) {
    const self = this.self;
    const front = { x: counter.x + Math.floor(counter.w / 2), y: counter.y + counter.h };
    if (self && cheb(this.standing ?? self.destination, front) > 3) {
      const spot = nearestWalkable(this.scene.map, front.x, front.y, 2);
      if (spot) this.moveTo(spot, true);
    }
    const order = (kind: number, line: string, sip = "💧") => {
      this.sip = sip;
      this.socket?.send({ t: "Drink", kind });
      this.clerk?.say(line);
    };
    this.near(this.ui.menu, front, 6).showWith("Barista ☕", "The Cozy Cup", [
      ["☕ A coffee · free", () => order(WATER, "One flat white. Careful, it's hot!", "☕")],
      ["🫖 A pot of tea · free", () => order(WATER, "Mint tea, from the garden.", "🫖")],
      ["🍺 A beer · 5 coins", () => order(BEER, "One cold one, coming up!")],
      ["💧 A glass of water · free", () => order(WATER, "Here you go. Sip slowly.")],
    ]);
  }

  /** A drink took effect: `ms` of wooziness (0: sober again). */
  private onWoozy(id: number, ms: number) {
    const a = this.avatars.get(id);
    a?.setWoozy(ms);
    a?.flash(ms ? "🍺" : id === this.selfId ? this.sip : "💧");
    if (id !== this.selfId) return;
    window.clearTimeout(this.soberTimer);
    document.body.classList.toggle("woozy", ms > 0);
    if (ms) {
      this.hud.toast("🍺 Cheers! The room's gone a little wobbly…", 4000);
      this.soberTimer = window.setTimeout(() => document.body.classList.remove("woozy"), ms);
    } else {
      this.hud.toast("💧 Ahh. Much better.", 2500);
    }
  }

  /** Walks to a building's door and goes in on arrival (or at once if already there). */
  /** Rides the metro to station `key` (`metro_lake`): followers come too. */
  rideMetro(key: string) {
    this.goTo("city", `place:${key}`);
  }

  /** Into a club's room through its clubhouse's door on the lot (C3). */
  private enterClubRoom(door: TileXY, club: string) {
    const self = this.self;
    if (!self) return;
    if (cheb(this.standing ?? self.destination, door) <= 1 && !self.moving && !this.skate?.aiming) return this.ui.clubsPanel.goToRoom(club);
    const spot = nearestWalkable(this.scene.map, door.x, door.y, 2);
    if (!spot) return;
    this.moveTo(spot, true);
    if (this.onArrival(spot, () => this.ui.clubsPanel.goToRoom(club))) return;
    this.entering = { door: spot, zone: "clubroom", club };
  }

  private enter(door: TileXY, zone: string, arrive?: string) {
    const self = this.self;
    if (!self) return;
    if (cheb(this.standing ?? self.destination, door) <= 1 && !self.moving && !this.skate?.aiming) {
      this.goTo(zone, arrive);
      return;
    }
    const spot = nearestWalkable(this.scene.map, door.x, door.y, 2);
    if (!spot) return;
    this.moveTo(spot, true);
    if (this.onArrival(spot, () => this.goTo(zone, arrive))) return;
    this.entering = { door: spot, zone, arrive };
  }

  /** Riding your board up to `spot` (just asked): `go` once there, off the board's physics first. */
  private onArrival(spot: TileXY, go: () => void): boolean {
    const g = this.boardGoal;
    if (!g || g.t !== spot) return false;
    g.then = () => {
      this.skate?.stop();
      // (Stopped a little short: the last step on foot, and then.)
      const self = this.self;
      if (self && (self.destination.x !== spot.x || self.destination.y !== spot.y)) this.socket?.send({ t: "MoveTo", x: spot.x, y: spot.y, sprint: false });
      go();
    };
    return true;
  }

  /** The leave button: walk up to the way out, and out we go on arrival. */
  leaveBuilding() {
    const self = this.self;
    const exit = this.scene.map.objects.find((o) => o.kind.endsWith("_exit"));
    if (!self || !exit) return;
    const door = { x: exit.x + Math.floor(exit.w / 2), y: exit.y };
    const spot = nearestWalkable(this.scene.map, door.x, door.y - 1, 3) ?? nearestWalkable(this.scene.map, door.x, door.y, 3);
    if (!spot) return void this.tapCollect(door);
    if (this.following !== null) this.stopFollowing(true);
    this.leaving = { exit, spot };
    this.hud.toast("🚪 Heading for the door…", 1500);
    if (cheb(this.standing ?? self.destination, spot) === 0 && !self.moving) return;
    this.moveTo(spot, true);
  }

  /** Out through the door once we've walked up to it (the leave button). */
  private checkLeaving() {
    const l = this.leaving;
    const self = this.self;
    if (!l || !self) return;
    if (self.destination.x !== l.spot.x || self.destination.y !== l.spot.y) {
      this.leaving = null; // walked somewhere else instead
      return;
    }
    if (self.moving) return;
    this.leaving = null;
    this.tapCollect({ x: l.exit.x + Math.floor(l.exit.w / 2), y: l.exit.y });
  }

  /** Goes in once we've walked up to the door we're entering. */
  private checkEntering() {
    const e = this.entering;
    const self = this.self;
    if (!e || !self) return;
    if (self.destination.x !== e.door.x || self.destination.y !== e.door.y) {
      this.entering = null; // walked somewhere else instead
      return;
    }
    if (self.moving) return;
    this.entering = null;
    if (e.club) this.ui.clubsPanel.goToRoom(e.club);
    else this.goTo(e.zone, e.arrive);
  }

  /** The Caretaker says something now and then when you're close by. */
  private caretakerChat(now: number) {
    const self = this.self;
    const c = this.caretaker;
    if (!self || !c || now < this.caretakerTalkAt) return;
    if (Math.hypot(self.pos.x - c.pos.x, self.pos.y - c.pos.y) > 3.5) return;
    this.caretakerTalkAt = now + 40_000;
    const w = this.ui.welcome;
    const s = w.status;
    const gathering = happeningNow(Date.now());
    let lines: string[];
    if (gathering) lines = [`${gathering.title}! Stay a while.`, "It's nice when everyone comes by, isn't it?"];
    else if (!s) lines = ["Hello! Lovely day for it."];
    else if (s.founder) lines = [`Your ${STAGES[s.founder.stage]} is doing nicely, Founder #${s.founder.no}.`, "The grove fills up a little every day.", "Have you met Biscuit? Mind the tail.", "Lovely day for the garden."];
    else if (w.done === 3 && s.season.open) lines = ["You've done all three! Tap me and we'll plant your seedling."];
    else if (!s.tasks.fish) lines = ["Hello there! Tap me if you'd like a little something to do.", "The fish are biting by the pier today."];
    else if (!s.tasks.plant) lines = ["The garden could use a seed or two. You've got some in your bag!"];
    else lines = ["A bench is nicer with two. Or try a game of chess: the Park Elder is always up for one."];
    // Now and then, a hint about the park's secrets instead.
    if (s && (s.founder || w.done === 3) && Math.random() < 0.5) lines = SECRET_HINTS;
    c.say(lines[Math.floor(Math.random() * lines.length)]);
  }

  /** Re-checks the Caretaker's tasks soon after something that may finish one. */
  private taskMaybeDone(delay = 1200) {
    const w = this.ui.welcome;
    if (w.status?.founder || (w.status && w.done === 3)) return;
    window.setTimeout(() => void w.load().catch(() => {}), delay);
  }

  // ---- following -------------------------------------------------------------

  /** Through a door to `zone`: anyone following us is told, so they come too. */
  private goTo(zone: string, arrive?: string) {
    // The café's voice is open: say so at the door, before anyone's heard.
    if (zone === "bar" && this.zoneId !== "bar" && !(cafeConsent && performance.now() < cafeConsent.until)) {
      const d = this.self?.destination;
      const go = (c: Consent) => {
        cafeConsent = { c, until: performance.now() + 60_000 };
        this.goTo(zone, arrive);
      };
      const menu = d ? this.near(this.ui.menu, { x: Math.round(d.x), y: Math.round(d.y) }, 4) : this.ui.menu;
      menu.showWith("☕ The Cozy Cup", CAFE_WARNING, cafeChoices(go, () => this.hud.toast("☕ Another time, then.", 2000)));
      return;
    }
    const until = performance.now() + CARRY_MS;
    for (const id of this.followers) {
      const name = this.avatars.get(id)?.info.name;
      if (name) carried.followers.set(name, until);
    }
    // (Into your home: whose it is, so whoever's following can come in as a visitor would.)
    const mine = this.ui.homes.mine ? this.ui.homes.resident(this.ui.homes.mine)?.owner : undefined;
    const going = zone === "home" ? (mine ?? "") : (arrive ?? "");
    if (this.followers.size) this.socket?.send({ t: "Going", zone, arrive: going });
    this.events.onTravel(zone, arrive);
  }

  /** Into someone's home (a friend's, or a knock): anyone following us comes too, if they may. */
  private visit(owner: string) {
    const until = performance.now() + CARRY_MS;
    for (const id of this.followers) {
      const name = this.avatars.get(id)?.info.name;
      if (name) carried.followers.set(name, until);
    }
    if (this.followers.size) this.socket?.send({ t: "Going", zone: "home", arrive: owner });
    this.events.onVisit(owner);
  }

  /** Who we followed in through a door: once they're here too, follow on. */
  private findLeader() {
    const l = carried.leader;
    if (!l || this.following !== null || l.left === this) return;
    if (performance.now() > l.until) {
      carried.leader = null;
      return;
    }
    const them = [...this.avatars.values()].find((a) => a.info.id !== this.selfId && a.info.name === l.name);
    if (!them) return;
    carried.leader = null;
    this.askToFollow(them.info.id, l.name, true);
  }

  /** Friends: start right away (their client accepts). Others: they're asked. */
  private askToFollow(id: number, name: string, friend: boolean) {
    this.socket?.send({ t: "Offer", to: id, kind: FOLLOW });
    this.hud.toast(friend ? `👣 Following ${name}…` : `👣 You asked ${name} if you can follow them.`, 3000);
  }

  private followStarted(a: number, b: number) {
    const name = (id: number) => this.avatars.get(id)?.info.name ?? "someone";
    if (a === this.selfId || b === this.selfId) sfx.follow();
    if (a === this.selfId) {
      this.following = b;
      this.followGoal = "";
      this.hud.setFollow(`👣 Following ${name(b)}`, "Stop", () => this.stopFollowing(true));
      this.hud.toast(`👣 You're following ${name(b)}. Walk anywhere yourself to stop.`, 4000);
    } else if (b === this.selfId) {
      this.followers.add(a);
      this.showFollowers();
      this.hud.toast(`👣 ${name(a)} is following you`, 3500);
    }
  }

  /** The other side stopped (they let go, or stopped following us). */
  private followEnded(from: number, name: string) {
    if (this.following === from) {
      this.following = null;
      this.hud.setFollow(null);
      this.showFollowers();
      this.hud.toast(`👣 ${name} let you go off on your own.`, 3000);
    }
    if (this.followers.delete(from)) {
      this.showFollowers();
      this.hud.toast(`👣 ${name} stopped following you.`, 3000);
    }
  }

  /** Stops following; `tell` lets the other person know. */
  private stopFollowing(tell: boolean) {
    const id = this.following;
    if (id === null) return;
    this.following = null;
    this.hud.setFollow(null);
    this.showFollowers();
    if (tell) this.socket?.send({ t: "Offer", to: id, kind: STOP_FOLLOW });
  }

  /** "Ana follows you · Let go", when nobody's being followed by us. */
  private showFollowers() {
    if (this.following !== null) return;
    const names = [...this.followers].map((id) => this.avatars.get(id)?.info.name).filter(Boolean);
    if (!names.length) return this.hud.setFollow(null);
    const who = names.length === 1 ? `${names[0]} is` : `${names.length} people are`;
    this.hud.setFollow(`👣 ${who} following you`, "Let go", () => {
      for (const id of this.followers) this.socket?.send({ t: "Offer", to: id, kind: STOP_FOLLOW });
      this.followers.clear();
      this.hud.setFollow(null);
    });
  }

  /** Walks after the person we follow; sits beside them when they sit. */
  private followStep() {
    const self = this.self;
    const them = this.following === null ? undefined : this.avatars.get(this.following);
    if (!self || !them) {
      const name = them?.info.name;
      this.stopFollowing(false);
      this.hud.toast(name ? `👣 You lost sight of ${name}.` : "👣 You lost sight of them.", 3000);
      return;
    }
    // Out on the lake (them, or us): wait on the bank till they're back.
    if (this.boat || isBoat(them.info.vehicle ?? 0)) return;
    // Steering your own board: that's going your own way.
    if (this.skate?.street && this.skate.steering) {
      this.stopFollowing(true);
      return;
    }
    // Where they're headed: on a board (theirs drawn where it's rolled, not walked), where they are now.
    const goal = this.skate?.skating(them.info.id) ? { x: Math.floor(them.pos.x + 0.5), y: Math.floor(them.pos.y + 0.875) } : them.destination;
    const here = this.standing ?? self.destination;
    // Keep up: run when they run, or when we've fallen behind.
    const now = this.socket?.clock.now() ?? 0;
    const motion = them.currentMotion;
    const run = (!!motion && them.moving && sprintingAt(motion, now)) || Math.hypot(them.pos.x - self.pos.x, them.pos.y - self.pos.y) > FOLLOW_CATCH_UP;
    if (run !== this.sprint) {
      this.sprint = run;
      this.sprintAt = performance.now();
      // Already on our way: change pace now, toward the same spot.
      if (self.moving) this.moveTo(self.destination, false);
    } else if (run) {
      this.sprintAt = performance.now();
    }
    if (them.state === SITTING && !them.moving) {
      // Already sitting beside them: stay put.
      if (self.state === SITTING && cheb(here, goal) <= 1) return;
      // Sit next to them if there's a free seat beside theirs.
      const taken = new Set([...this.avatars.values()].filter((a) => a.state === SITTING).map((a) => `${a.destination.x},${a.destination.y}`));
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const seat = this.furniture.seats.get(this.furniture.idAt({ x: goal.x + dx, y: goal.y + dy }));
        if (!seat || taken.has(`${seat.tile.x},${seat.tile.y}`) || self.state === SITTING) continue;
        const key = `sit:${seat.id}`;
        if (this.followGoal !== key) {
          this.followGoal = key;
          this.sitAt(seat.id);
        }
        return;
      }
    }
    // Otherwise stand right beside where they're going, on the side nearest us.
    if (cheb(here, goal) <= 1 && this.followGoal !== "") return;
    let best: TileXY | null = null;
    let bestD = Infinity;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const t = { x: goal.x + dx, y: goal.y + dy };
        if (!walkable(this.scene.map, t.x, t.y)) continue;
        const d = Math.hypot(t.x - self.pos.x, t.y - self.pos.y);
        if (d < bestD) {
          bestD = d;
          best = t;
        }
      }
    }
    if (!best) return;
    const key = `${best.x},${best.y}`;
    // (Already on the way there, walking or on the board.)
    if (key === this.followGoal && (self.moving || !!this.skate?.aiming)) return;
    if (best.x === here.x && best.y === here.y) return;
    this.followGoal = key;
    this.moveTo(best, false);
  }

  // ---- being together -------------------------------------------------------

  /** Shows others how you'd like company (`mood::*`); remembered. */
  setMood(mood: number) {
    this.mood = mood;
    try {
      localStorage.setItem("commons.mood", String(mood));
    } catch {
      // storage unavailable
    }
    this.socket?.send({ t: "SetMood", mood });
    this.self?.setMood(mood);
  }

  get currentMood() {
    return this.mood;
  }

  private offer(to: number, kind: number, name: string) {
    const self = this.self;
    const them = this.avatars.get(to);
    if (!self || !them || !this.socket) return;
    if (cheb(this.standing ?? self.destination, { x: Math.round(them.pos.x), y: Math.round(them.pos.y) }) > 2) {
      const spot = nearestWalkable(this.scene.map, Math.round(them.pos.x) + 1, Math.round(them.pos.y), 2);
      if (spot) this.moveTo(spot, true);
      // Offer once we're there.
      window.setTimeout(() => this.socket?.send({ t: "Offer", to, kind }), 1800);
    } else {
      this.socket.send({ t: "Offer", to, kind });
    }
    this.hud.toast(`${TOGETHER[kind].icon} You offered ${name} ${TOGETHER[kind].verb}…`, 3000);
  }

  private together(a: number, b: number, kind: number) {
    if (kind === FOLLOW) return this.followStarted(a, b);
    if (kind === BOAT) {
      this.avatars.get(a)?.flash("🚣");
      this.avatars.get(b)?.flash("🚣");
      return;
    }
    const t = TOGETHER[kind];
    if (!t) return;
    const pa = this.avatars.get(a);
    const pb = this.avatars.get(b);
    for (const p of [pa, pb]) {
      if (!p) continue;
      if (kind === 3) p.emote(4);
      else p.flash(t.icon);
    }
    // They turn to each other and really hug, or slap hands.
    if (pa && pb && (kind === 1 || kind === 2)) {
      const how = kind === 1 ? "hug" : "five";
      pa.together(how, () => (this.avatars.has(b) ? pb.pos : null));
      pb.together(how, () => (this.avatars.has(a) ? pa.pos : null));
    }
    const vol = Math.max(this.nearbyVolume(a), this.nearbyVolume(b));
    if (kind === 1) sfx.hug(vol);
    else if (kind === 2) sfx.highFive(vol, 450);
    else if (kind === 3) sfx.danceRiff(vol);
    if (kind === 1) window.setTimeout(() => [pa, pb].forEach((p) => p?.flash("💞")), 900);
    const other = a === this.selfId ? pb : b === this.selfId ? pa : null;
    if (other) this.hud.toast(`${t.icon} You and ${other.info.name} ${t.done}${kind === 1 ? " 💞" : "!"}`, 3500);
  }

  /**
   * Rock paper scissors: while choosing, the two face each other and the
   * players get their picker; at the reveal everyone nearby sees them pump
   * their fists three times, show their hands, and who won.
   */
  private onRps(m: Extract<ServerMsg, { t: "Rps" }>) {
    const pa = this.avatars.get(m.a);
    const pb = this.avatars.get(m.b);
    const mine = m.a === this.selfId || m.b === this.selfId;
    if (pa && pb) {
      pa.faceToward(pb.pos.x);
      pb.faceToward(pa.pos.x);
    }
    if (m.phase === CHOOSING) {
      for (const p of [pa, pb]) p?.flash("🤔");
      const other = m.a === this.selfId ? pb : pa;
      if (mine) this.rpsPicker.show(other?.info.name ?? "someone", () => m.endsT - (this.socket?.clock.now() ?? m.endsT));
      return;
    }
    if (mine) this.rpsPicker.hide();
    if (m.phase === CANCELLED) {
      if (mine) this.hud.toast("✊ The game was called off.");
      return;
    }
    const now = performance.now();
    pa?.pumpFist(now);
    pb?.pumpFist(now);
    // "Rock… paper… scissors!": a thump with each pump.
    const rpsVol = mine ? 1 : Math.max(this.nearbyVolume(m.a), this.nearbyVolume(m.b));
    for (let i = 0; i < 3; i++) sfx.fistPump(rpsVol, (PUMP_MS / 3) * i);
    window.setTimeout(() => {
      this.avatars.get(m.a)?.flash(pickIcon(m.aPick));
      this.avatars.get(m.b)?.flash(pickIcon(m.bPick));
    }, PUMP_MS);
    window.setTimeout(() => {
      const winner = beats(m.aPick, m.bPick) ? m.a : beats(m.bPick, m.aPick) ? m.b : 0;
      if (winner) this.avatars.get(winner)?.say("🏆 Wins!");
      if (!mine) return;
      sfx.rpsResult(winner === this.selfId ? "win" : winner ? "lose" : "draw");
      const [me, them] = m.a === this.selfId ? [m.aPick, m.bPick] : [m.bPick, m.aPick];
      const text =
        !me && !them
          ? "🤷 Nobody picked in time."
          : winner === this.selfId
            ? `🏆 You win! ${pickIcon(me)} beats ${pickIcon(them)}`
            : winner
              ? `You lose: ${pickIcon(them)} beats ${pickIcon(me)}`
              : `A draw: ${pickIcon(me)} and ${pickIcon(them)}`;
      this.hud.toast(text, 4000);
    }, PUMP_MS + 900);
  }

  /**
   * The Dance Off, as seen from the room: while a dance is on, the floor in
   * front of the machine lights up on the beat (brighter under whoever just
   * scored), the dancers dance, and a scoreboard over the machine shows who's
   * ahead; after, who won.
   */
  private danceFloor(serverNow: number) {
    const d = this.dance;
    if (!d || !this.arcade) return;
    const st = this.arcade.stateOf(d.cab);
    const g = d.lights.clear();
    // (Canvas text: no pixel robot to show there, so a bot's name goes without it.)
    const name = (id: number) => (id === ARCADE_BOT ? "AI bot" : plainName(this.avatars.get(id)?.info.name ?? "someone"));
    // The AI bot dances on the floor beside you while you take it on.
    const botDancing = st?.status === ARCADE_PLAYING && st.b === ARCADE_BOT;
    if (botDancing && !this.danceBot && st) {
      // On the second pad, beside yours (the server puts you on the first).
      const you = this.avatars.get(st.a);
      const x = d.floor.x + 2;
      const info = { id: DANCE_BOT_ID, name: "AI bot 🤖", look: DANCE_BOT_LOOK, x, y: d.floor.y, state: 0, speedX10: 0, t0: 0, sprintIn: 0, path: [], mood: 0, away: false, style: 0, pet: 0, vehicle: 0, tool: 0, reading: 0, calling: false, bot: false };
      this.danceBot = new Avatar(info, this.scene, this.labels, false, serverNow);
      this.danceBot.markNpc();
      if (you) this.danceBot.faceToward(you.pos.x);
    } else if (!botDancing && this.danceBot) {
      this.danceBot.destroy();
      this.danceBot = null;
    }
    if (this.danceBot) {
      this.danceBot.keepDancing(300);
      this.danceBot.update(serverNow, performance.now());
    }
    if (!st || st.status === 0 || st.status === 4) {
      d.board.text = "";
      return;
    }
    const data = st.data;
    const [sa, sb] = [data[5], data[6]];
    if (st.status !== ARCADE_PLAYING) {
      const winner = st.status === 2 ? st.a : st.status === 3 ? st.b : 0;
      d.board.text = winner ? `🏆 ${name(winner)} won the Dance Off!\n${sa} – ${sb}` : `A draw! ${sa} – ${sb}`;
      return;
    }
    const start = data[1] * 65536 + data[2];
    const beat = (serverNow - start) / BEAT_MS;
    const crown = (mine: number, theirs: number) => (mine > theirs ? "👑 " : "");
    d.board.text = beat < 0 ? `💃 Dance Off starting… ${Math.ceil(-beat * BEAT_MS / 1000)}` : `${crown(sa, sb)}${name(st.a)} ${sa}  –  ${sb} ${name(st.b)}${sb > sa ? " 👑" : ""}`;
    if (beat < 0) return;
    // The floor: each tile its own colour, changing on every beat, pulsing.
    const pulse = Math.max(0, 1 - (beat - Math.floor(beat)) * 2);
    const colors = [0xff4fa3, 0x3fe0ff, 0xffe14f, 0x5fe08a, 0xb07bff];
    for (let i = 0; i < d.floor.w; i++) {
      const c = colors[(i + Math.floor(beat)) % colors.length];
      const x = (d.floor.x + i) * TILE;
      const y = d.floor.y * TILE;
      g.rect(x + 2, y + 2, TILE - 4, TILE - 4).fill({ color: c, alpha: 0.25 + pulse * 0.45 });
      g.rect(x + 8, y + 8, TILE - 16, TILE - 16).fill({ color: 0xffffff, alpha: pulse * 0.25 });
    }
    for (const id of [st.a, st.b]) this.avatars.get(id)?.keepDancing(300);
  }

  /** New clothes (saved already): show them, and tell the zone to show them to everyone. */
  changeLook(look: number, style: number) {
    const self = this.self;
    if (self) {
      self.info = { ...self.info, look, style };
      self.flash("✨");
    }
    this.socket?.send({ t: "SetLook", look });
  }

  /** How fast we'll go on `path` (the server decides; this is its rule). */
  private predictSpeed(path: TileXY[]): number {
    const v = this.self?.info.vehicle ?? 0;
    // (Your skateboard's ridden on its physics, never tile by tile: a walk with it is a walk, as the server has it.)
    const speed = v === SKATEBOARD ? 0 : rideSpeed(v);
    if (!speed) return WALK_SPEED_X10;
    if (this.zoneId === "city") return speed;
    const map = this.scene.map;
    const track = map.ground_legend.indexOf("track");
    return track >= 0 && path.slice(1).every((t) => map.ground[t.y * map.width + t.x] === track) ? speed : WALK_SPEED_X10;
  }

  /** The toys button on the bar, if you own any. */
  showToys() {
    const toys = this.ui.goods.owned("toy");
    this.hud.setToys(toys.length ? itemIconUrl(toys[0].key, toys[0].kind) : null);
  }

  /** Pick a toy to play with (everyone nearby sees). */
  pickToy() {
    const toys = this.ui.goods.owned("toy");
    if (toys.length === 1) return this.emote(toys[0].meta.code ?? 0);
    const at = this.self?.destination ?? { x: 0, y: 0 };
    this.near(this.ui.menu, at, 6).showWith(
      "Play",
      "",
      toys.map((it) => [`${EMOTES[it.meta.code ?? 0]?.icon ?? ""} ${it.name}`, () => this.emote(it.meta.code ?? 0)] as [string, () => void]),
    );
  }

  /** What else the bag offers for an item: use a tool, play a toy, where things go. */
  bagExtra(it: Item): HTMLElement | null {
    const tip = (t: string) => {
      const s = document.createElement("span");
      s.className = "hint";
      s.textContent = t;
      return s;
    };
    const btn = (label: string, run: () => void) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "small";
      b.textContent = label;
      b.onclick = run;
      return b;
    };
    if (it.key === "shovel") {
      if (!this.ui.bag.placeable || this.zoneId !== "city") return tip("Use it in your front yard");
      return btn("Dig", () => (this.ui.bag.hide(), this.ui.place.showDig()));
    }
    switch (it.kind) {
      case "tool": {
        // The Angler's Rod works on its own (fish bite sooner); the others are looks.
        if (!it.meta.tool) return tip("Fish bite sooner with it");
        const tool = this.self?.info.tool ?? 0;
        const code = it.meta.code ?? 0;
        const using = it.meta.tool === "can" ? tool >> 4 === code : (tool & 0xf) === code;
        return btn(using ? "Put away" : "Use", () =>
          void this.ui.goods
            .useTool(it, using)
            .then(() => {
              this.refreshLook();
              this.ui.bag.hide();
              this.hud.toast(using ? `Back to the plain ${it.meta.tool === "can" ? "watering can" : "rod"}.` : `${it.name}: in your hands when you ${it.meta.tool === "can" ? "water" : "fish"}.`, 3500);
            })
            .catch((e) => this.hud.toast(e instanceof Error ? e.message : "That didn't work.", 3500)),
        );
      }
      case "toy":
        return btn("Play", () => {
          this.ui.bag.hide();
          this.emote(it.meta.code ?? 0);
        });
      case "instrument":
        return tip("Play it at the bandstand");
      case "wrap":
      case "card":
        return tip("Choose it when you give a gift");
      case "exterior":
        return tip("Put it up at your front door");
    }
    return null;
  }

  /** The ride button: in the city, if you own something to ride. */
  showRideButton() {
    const rides = this.ui.rides;
    const owned = rides.owned();
    if (this.zoneId !== "city" || !owned.length) return this.hud.setRide(null);
    const it = rides.picked() ?? owned[owned.length - 1];
    this.hud.setRide({ icon: itemIconUrl(it.key, it.kind), name: it.name.toLowerCase(), on: rides.riding });
  }

  /** The ride button: off what you're on, or on the ride you've picked (its ⚙ picks another). */
  toggleRide() {
    const rides = this.ui.rides;
    if (rides.riding) return void this.rideOn(null);
    const it = rides.picked();
    if (it) void this.rideOn(it);
  }

  /** The ride button's ⚙: your rides, to pick which it gets you on (and on it, there and then). */
  ridePicker() {
    const rides = this.ui.rides;
    const owned = rides.owned();
    if (!owned.length) return;
    const picked = rides.picked();
    const on = rides.riding ? rides.item(rides.ride) : undefined;
    this.hud.showRidePicker(
      owned.map((it) => ({ icon: itemIconUrl(it.key, it.kind), name: it.name, picked: it === picked, on: it === on })),
      (i) => {
        const it = owned[i];
        rides.pick(it);
        this.showRideButton();
        if (it !== on) void this.rideOn(it);
      },
      owned.length === 1 ? "More rides at the Vehicles shop, in the mall." : "",
    );
  }

  /** Gets on something of yours (outdoors only), or off with null. */
  async rideOn(it: Item | null, quiet = false) {
    // (Off your board altogether: off its physics first, out on the streets or skating the park.)
    if (!it && this.skate?.capturing) this.skate.stop();
    if (it && this.zoneId !== "city") return this.hud.toast("Vehicles are for outdoors: ride once you're back outside.", 3500);
    this.boardGoal = null;
    if (!it) this.dismounting = true;
    try {
      await this.ui.rides.set(it?.id ?? 0);
      this.refreshLook();
      this.showRideButton();
      if (it && !quiet) this.hud.toast(`${it.name}: off you go! Zip anywhere outdoors; you'll hop off at doors.`, 3500);
    } catch (e) {
      this.hud.toast(e instanceof Error ? e.message : "That didn't work.", 3500);
    } finally {
      this.dismounting = false;
    }
  }

  /** A test ride round the Vehicles shop's track. */
  async testRide(item: number) {
    try {
      await this.ui.rides.set(item, true);
      this.refreshLook();
      this.walkToSpot("track");
      this.hud.toast(`🛼 Test ride! Tap along the track to go round. Walk off it to hand the ${this.ui.eco.name(item).toLowerCase()} back.`, 5000);
    } catch (e) {
      this.hud.toast(e instanceof Error ? e.message : "That didn't work.", 3500);
    }
  }

  /** A test ride ends when you leave the Vehicles shop. */
  private checkTestRide() {
    const self = this.self;
    if (!self || this.zoneId !== "mall" || !this.ui.rides.testRide || this.endingTest) return;
    const shop = this.scene.map.objects.find((o) => o.kind === "dept" && o.label === "vehicles");
    const p = self.pos;
    if (shop && p.x >= shop.x && p.x < shop.x + shop.w && p.y >= shop.y && p.y < shop.y + shop.h) return;
    this.endingTest = true;
    void this.ui.rides
      .set(0)
      .then(() => {
        this.refreshLook();
        this.hud.toast("You hand the test ride back. Like it? It's on the display by the door.", 3500);
      })
      .catch(() => {})
      .finally(() => (this.endingTest = false));
  }

  /** Asks the zone to show us as saved (after taking a pet out or home). */
  refreshLook() {
    const self = this.self;
    if (self) this.socket?.send({ t: "SetLook", look: self.info.look });
  }

  /** Tapping a pet: yours (its panel), someone else's (a pat), or one of the Breeder's. */
  private tapPet(sx: number, sy: number): boolean {
    const w = this.scene.screenToWorld(sx, sy);
    const x = w.x / TILE;
    const y = w.y / TILE;
    const ui = this.ui;
    const self = this.self;
    const show = this.petLife.showPetAt(x, y);
    if (show !== null) {
      psfx.voice(speciesOfCode(show), "happy", 0.8);
      this.petLife.patShow(show);
      sfx.highFive(0.4);
      this.hud.toast(`🐾 A ${describePet(decodeDesign(show)).toLowerCase()} from the Breeder. ${petSound(show)} Design your own at the studio!`, 4000);
      return true;
    }
    const home = this.petLife.homePetAt(x, y);
    if (home) {
      const mine = home.owner === ui.social.selfId;
      this.petLife.homeSprite?.greet(performance.now());
      psfx.voice(speciesOfCode(home.code), this.ui.pets.sad(home) ? "sad" : "happy", 0.9);
      if (!mine) {
        sfx.highFive(0.4);
        this.hud.toast(`🐾 You pat ${petTitle(ui.eco, home, false)}. ${petSound(home.code)}`, 3500);
        return true;
      }
      const at = { x: Math.floor(x), y: Math.floor(y) };
      if (self && cheb(this.standing ?? self.destination, at) > 2) this.walkTo(at);
      this.near(ui.petPanel, at, 8).show();
      return true;
    }
    const walker = this.petLife.walkerAt(x, y);
    if (!walker?.pet) return false;
    const pet = ui.pets.ofName(walker.info.name);
    walker.pet.greet(performance.now());
    psfx.voice(walker.pet.species, walker.pet.sad ? "sad" : "happy", 0.9);
    if (walker !== self) {
      const mine = self?.pet;
      const me = ui.pets.mine;
      if (mine && me?.out && Math.hypot(mine.pos.x - walker.pet.pos.x, mine.pos.y - walker.pet.pos.y) < 4) {
        // A playdate: the two of them romp round together.
        const now = performance.now();
        walker.pet.trick("zoomies", now);
        mine.trick("zoomies", now);
        window.setTimeout(() => (walker.pet?.greet(performance.now()), mine.greet(performance.now())), 2000);
        this.socket?.send({ t: "Emote", emote: TRICK_EMOTE + TRICK_KEYS.indexOf("zoomies") });
        const other = pet?.name ?? "their pet";
        void ui.pets
          .care("playdate")
          .then((counted) => this.hud.toast(counted ? `🐾 Playdate! ${me.name} and ${other} chase each other round and round. Best friends!` : `🐾 ${me.name} and ${other} romp about again (they had a proper playdate just now).`, 4500))
          .catch(() => {});
        return true;
      }
      this.hud.toast(`🐾 You pat ${pet ? petTitle(ui.eco, pet, false) : "the pet"}. ${petSound(walker.pet.code)}`, 3500);
      // A heart for its walker to see.
      this.socket?.send({ t: "Emote", emote: 7 });
      return true;
    }
    this.near(ui.petPanel, walker.destination, 8).show();
    return true;
  }

  /** The pet button on the bar: shown while you have a pet (marked when it wants something). */
  showPetButton() {
    const p = this.ui.pets.mine;
    this.hud.setPet(p ? { code: p.code, name: p.name, wants: this.ui.pets.wish(p) !== null || this.ui.pets.sad(p) } : null);
  }

  /** Opens your pet's panel. */
  openPet() {
    this.ui.petPanel.show();
  }

  /** Your pet's minigame. */
  playWithPet() {
    const p = this.ui.pets.mine;
    if (p) this.ui.petGame.openFor(p);
  }

  /** Your pet does a trick it's learnt: everyone nearby sees it, out on a walk. */
  async petTrick(key: string) {
    const ui = this.ui;
    const p = ui.pets.mine;
    const t = TRICKS.find((x) => x.key === key);
    if (!p || !t) return;
    if (levelOf(p.xp ?? 0) < t.level) return void this.hud.toast(`${p.name} learns "${t.name}" at level ${t.level}.`, 3500);
    const here = p.out ? this.self?.pet : this.petLife.homeSprite;
    if (!here) return void this.hud.toast(`${p.name} is at home: go in (or take them for a walk) to see the trick.`, 4000);
    if (p.out) this.socket?.send({ t: "Emote", emote: TRICK_EMOTE + TRICK_KEYS.indexOf(key) });
    else if (this.petLife.homeTrick(key)) psfx.trick(speciesOfCode(p.code), key, 1);
    try {
      await ui.pets.trick(key);
    } catch (e) {
      this.hud.toast(e instanceof Error ? e.message : "That didn't work.", 3500);
    }
  }

  /** Pets being looked after just now (scenes in the world). */
  private careScenes: CareScene[] = [];

  private startCare(who: Avatar, pet: PetSprite, kind: CareKind, vol: number) {
    // (One at a time for a pet: a new one replaces it.)
    for (const c of this.careScenes) if (c.pet === pet) c.end();
    this.careScenes = this.careScenes.filter((c) => !c.done);
    this.careScenes.push(new CareScene(this.scene, who, pet, kind, vol));
  }

  /**
   * Looking after your pet in person: it comes to you and you hug it, brush
   * it, bath it, or set its bowl down. Out on a walk everyone nearby sees;
   * at home, here. Elsewhere (it's at home and you're not) there's nothing
   * to see.
   */
  petCare(kind: CareKind): boolean {
    const p = this.ui.pets.mine;
    const self = this.self;
    if (!p || !self) return false;
    if (p.out && self.pet) {
      this.socket?.send({ t: "Emote", emote: CARE_EMOTE + CARE_KINDS.indexOf(kind) });
      return true;
    }
    const home = this.petLife.homeSprite;
    if (home && Math.hypot(home.pos.x - self.pos.x, home.pos.y - self.pos.y) < 12) {
      this.startCare(self, home, kind, 1);
      return true;
    }
    return false;
  }

  /**
   * Your pet leads the way (`Skill.lead`): it sniffs out the lucky crate,
   * the nearest player or home, and runs on ahead, looking back for you,
   * till you're there.
   */
  petLead(skill: SkillKey) {
    const p = this.ui.pets.mine;
    const self = this.self;
    const k = SKILLS.find((x) => x.key === skill);
    if (!p || !self || !k || !knows(p, skill)) return;
    if (!p.out || !self.pet) return void this.hud.toast(`Take ${p.name} for a walk first: they lead the way from your side.`, 4000);
    const target = this.leadTarget(skill);
    if (!target) {
      const why: Record<string, string> = {
        treasure: "There's no lucky crate about just now: one turns up somewhere in the park every so often. Try again in a bit!",
        friend: "Nobody else is out here right now to find.",
        home: this.zoneId === "city" ? "You don't have a house yet to go home to." : "Homeward works out in town: step outside first.",
      };
      psfx.sniff(1);
      return void this.hud.toast(`${k.emoji} ${p.name} sniffs about… ${why[skill] ?? "Nothing to find."}`, 4500);
    }
    this.petLeading = { skill, since: performance.now(), target, path: [], pathAt: 0 };
    psfx.sniff(1);
    psfx.voice(speciesOfCode(p.code), "excited", 1, 350);
    const where: Record<string, string> = { treasure: "the lucky crate", friend: "someone", home: "home" };
    this.hud.toast(`${k.emoji} ${p.name} has the scent of ${where[skill]}! Follow them!`, 4000);
  }

  /** Where your pet would lead you for `skill` just now (null: nowhere to go). */
  private leadTarget(skill: SkillKey): TileXY | null {
    const self = this.self;
    if (!self) return null;
    if (skill === "treasure") return this.lucky.at;
    if (skill === "home") {
      const mine = this.ui.homes.mine;
      if (this.zoneId !== "city" || !mine) return null;
      return spot(this.scene.map, mine.startsWith("apt:") ? "apartments" : `door:${mine}`);
    }
    // The nearest other player: on the map (across town), or in view.
    let best: TileXY | null = null;
    let bestD = Infinity;
    const consider = (x: number, y: number) => {
      const d = Math.hypot(x - self.pos.x, y - self.pos.y);
      if (d < bestD && d > 1.5) {
        bestD = d;
        best = { x: Math.round(x), y: Math.round(y) };
      }
    };
    if (performance.now() - this.mapDotsAt < 6000) for (const d of this.mapDots) if (!d.bot && d.id !== this.selfId) consider(d.x, d.y);
    for (const [id, a] of this.avatars) if (id !== this.selfId && !a.info.bot && !a.isNpc) consider(a.pos.x, a.pos.y);
    return best;
  }

  /** The water tile nearest `at` (within 3 tiles), if any. */
  private nearestWater(at: TileXY): TileXY | null {
    const map = this.scene.map;
    let best: TileXY | null = null;
    let bestD = Infinity;
    for (let y = Math.round(at.y) - 3; y <= Math.round(at.y) + 3; y++)
      for (let x = Math.round(at.x) - 3; x <= Math.round(at.x) + 3; x++) {
        if (groundAt(map, x, y) !== "water") continue;
        const d = Math.hypot(x - at.x, y - at.y);
        if (d < bestD) {
          bestD = d;
          best = { x, y };
        }
      }
    return best;
  }

  /**
   * Where your pet fishes from: a bit of bank right by the water, near you
   * (not where you stand) and where you cast, up at the water's edge. None
   * (no bank to be had): it doesn't fish, it stays with you.
   */
  private petBank(at: TileXY, water: TileXY): TileXY | null {
    const map = this.scene.map;
    const wet = (x: number, y: number) => groundAt(map, x, y) === "water";
    const me = { x: Math.round(at.x), y: Math.round(at.y) };
    let best: { x: number; y: number; wx: number; wy: number } | null = null;
    let bestD = Infinity;
    // (Round you and round where you cast, and between: you may cast from well back.)
    const w = { x: Math.round(water.x), y: Math.round(water.y) };
    for (let y = Math.min(me.y, w.y) - 3; y <= Math.max(me.y, w.y) + 3; y++) {
      for (let x = Math.min(me.x, w.x) - 3; x <= Math.max(me.x, w.x) + 3; x++) {
        if ((x === me.x && y === me.y) || wet(x, y) || !walkable(map, x, y)) continue;
        for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
          if (!wet(x + dx, y + dy)) continue;
          // (Near you, and toward where you cast.)
          const d = Math.hypot(x - at.x, y - at.y) + 0.35 * Math.hypot(x - water.x, y - water.y);
          if (d < bestD) {
            bestD = d;
            best = { x, y, wx: dx, wy: dy };
          }
        }
      }
    }
    return best ? { x: best.x + best.wx * 0.3, y: best.y + best.wy * 0.3 } : null;
  }

  /** Pets at work: leading you on, and sitting by the water while you fish (and bringing up a catch). */
  private updatePetWays(now: number) {
    const self = this.self;
    // Pets sent to the water's edge: back to heel once the catch is out.
    for (const [id, until] of this.petAtWater) {
      if (now < until) continue;
      this.petAtWater.delete(id);
      const a = this.avatars.get(id);
      if (a && !(id === this.selfId && this.petLeading)) a.petGoal = a.sharedPetGoal ? { x: a.sharedPetGoal.x, y: a.sharedPetGoal.y } : null;
    }
    // Others' pets, fishing where they've told us: watching, pouncing in, as ours.
    for (const [id, a] of this.avatars) {
      if (id === this.selfId || !a.pet) continue;
      const g = a.sharedPetGoal;
      const wet = g && g.kind === PET_GOAL.FISHING ? this.nearestWater(a.pet.pos) : null;
      const there = !!g && !!wet && Math.hypot(wet.x - a.pet.pos.x, wet.y - a.pet.pos.y) < 1.8 && Math.hypot(a.pet.pos.x - g.x, a.pet.pos.y - g.y) < 0.6;
      if (there && !a.pet.fishing) {
        const near = wet!;
        const dx = near.x - a.pet.pos.x;
        const dy = near.y - a.pet.pos.y;
        const d = Math.hypot(dx, dy) || 1;
        a.pet.fishing = { ux: dx / d, uy: dy / d, since: now };
      } else if (!there && a.pet.fishing) a.pet.fishing = null;
    }
    if (!self) return;
    const p = this.ui.pets.mine;
    this.sharePetGoal(now);
    // Fishing with a fishing buddy: it sits at the water's edge beside you
    // (line in or not) till you wander off from the water.
    const water = this.petFishing?.water;
    if (water && (!p?.out || Math.max(Math.abs(self.pos.x - water.x), Math.abs(self.pos.y - water.y)) > PET_STAY)) this.petFishing = null;
    const fishingBuddy = !!this.petFishing;
    if (fishingBuddy && !this.petAtWater.has(this.selfId)) self.petGoal = this.petFishing!.spot;
    // At its spot by the water: fishing (watching, pouncing in); its bubble a fish.
    const pet = self.pet;
    if (pet && !pet.onLand) {
      // Down off a ramp after us: a scuff of its wheels, and off a big one, how it feels about it.
      let last = 0;
      pet.onLand = (px) => {
        const t = performance.now();
        if (px > 14) psfx.hop(Math.min(0.5, px / 120), 0);
        if (px > 46 && t - last > 5000) {
          last = t;
          psfx.voice(pet.species, "excited", 0.5, 120);
        }
      };
    }
    if (pet) {
      const pf = this.petFishing;
      // (Only with the water right there: never on dry land.)
      const wet = pf ? this.nearestWater(pet.pos) : null;
      const there = !!pf && !!wet && Math.hypot(wet.x - pet.pos.x, wet.y - pet.pos.y) < 1.8 && Math.hypot(pet.pos.x - pf.spot.x, pet.pos.y - pf.spot.y) < 0.6;
      if (there && !pet.fishing) {
        // (Toward the nearest water to it: it's right at the edge.)
        const near = wet!;
        const dx = near.x - pet.pos.x;
        const dy = near.y - pet.pos.y;
        const d = Math.hypot(dx, dy) || 1;
        pet.fishing = { ux: dx / d, uy: dy / d, since: now };
      } else if (!there && pet.fishing) pet.fishing = null;
    }
    // (Done fishing, not leading, nothing being fetched: back at heel.)
    if (!fishingBuddy && !this.petLeading && !this.petAtWater.has(this.selfId) && self.petGoal) self.petGoal = null;
    const L = this.petLeading;
    if (!L) return;
    const stop = (text: string | null) => {
      this.petLeading = null;
      self.petGoal = null;
      if (text) this.hud.toast(text, 4500);
    };
    if (!p?.out || !self.pet) return stop(null);
    if (now - L.since > LEAD_MS) return stop(`🐾 ${p.name} lost the scent. Try again later!`);
    if (now - L.pathAt > 1500) {
      const t = this.leadTarget(L.skill);
      if (!t) return stop(L.skill === "treasure" ? `📦 Someone else got to the lucky crate first!` : `🐾 ${p.name} lost the scent.`);
      L.target = t;
      L.pathAt = now;
      const from = { x: Math.round(self.pos.x), y: Math.round(self.pos.y) };
      L.path = findPath(this.scene.map, from, t, 20000) ?? [from, t];
    }
    // There: a happy hop, and what it found.
    if (Math.hypot(self.pos.x - L.target.x, self.pos.y - L.target.y) < 2.6) {
      self.pet.hop(now, 3);
      self.pet.greet(now);
      psfx.welcome(1);
      const found: Record<string, string> = {
        treasure: `📦 ${p.name} found the lucky crate! Walk onto it to open it.`,
        friend: `👥 ${p.name} found someone! Say hi.`,
        home: `🏠 Home sweet home! ${p.name} knew the way.`,
      };
      return stop(found[L.skill] ?? null);
    }
    // Run on ahead along the way and wait there, looking back.
    const path = L.path;
    let near = 0;
    let nearD = Infinity;
    path.forEach((t, i) => {
      const d = Math.hypot(t.x - self.pos.x, t.y - self.pos.y);
      if (d < nearD) {
        nearD = d;
        near = i;
      }
    });
    let left = LEAD_AHEAD;
    let at = { x: self.pos.x, y: self.pos.y };
    for (let i = near + 1; i < path.length && left > 0; i++) {
      const seg = Math.hypot(path[i].x - at.x, path[i].y - at.y);
      if (seg >= left) {
        at = { x: at.x + ((path[i].x - at.x) * left) / seg, y: at.y + ((path[i].y - at.y) * left) / seg };
        left = 0;
      } else {
        at = { x: path[i].x, y: path[i].y };
        left -= seg;
      }
    }
    self.petGoal = at;
  }

  /**
   * Where our pet's off to, told to everyone about (`PetGoal`): when it
   * changes (leading the way, only once it's moved on a tile, at most once
   * a second), and every 10 s while it lasts (for those who've just come
   * along). At our heels, nothing's sent: everyone works that spot out alike.
   */
  private sharePetGoal(now: number) {
    const self = this.self;
    if (!self?.pet || !this.socket) return;
    const kind = this.petFishing ? PET_GOAL.FISHING : this.petLeading && self.petGoal ? PET_GOAL.LEADING : PET_GOAL.NONE;
    const g = kind === PET_GOAL.NONE ? null : self.petGoal;
    const x = g ? Math.round(g.x * 10) : 0;
    const y = g ? Math.round(g.y * 10) : 0;
    const s = this.goalSent;
    const changed = kind !== s.kind || (kind !== PET_GOAL.NONE && Math.hypot(x - s.x, y - s.y) >= (kind === PET_GOAL.LEADING ? 10 : 3));
    const due = changed ? now - s.at > (kind === s.kind && kind === PET_GOAL.LEADING ? 1000 : 0) : kind !== PET_GOAL.NONE && now - s.at > 10_000;
    if (!due) return;
    this.goalSent = { kind, x, y, at: now };
    this.socket.send({ t: "PetGoal", x: Math.max(0, x), y: Math.max(0, y), kind });
  }

  /** Someone's pet's off somewhere (or back at heel), as they've told us. */
  private onPetGoal(m: Extract<ServerMsg, { t: "PetGoal" }>) {
    const a = this.avatars.get(m.id);
    if (!a || m.id === this.selfId) return;
    a.sharedPetGoal = m.kind === PET_GOAL.NONE ? null : { x: m.x / 10, y: m.y / 10, kind: m.kind };
    if (!this.petAtWater.has(m.id)) a.petGoal = a.sharedPetGoal ? { x: a.sharedPetGoal.x, y: a.sharedPetGoal.y } : null;
  }

  /** Treat Catch's window (made the first time it's needed). */
  private duoPanel(): PetDuoPanel {
    this.petDuo ??= new PetDuoPanel({
      selfId: () => this.selfId,
      serverNow: () => this.socket?.clock.now() ?? 0,
      nameOf: (id) => this.avatars.get(id)?.info.name ?? "your friend",
      petOf: (id) => this.avatars.get(id)?.info.pet ?? 1,
      send: (m) => this.socket?.send(m),
    });
    return this.petDuo;
  }

  /** Bounce Buddies' window (made the first time it's needed). */
  private bouncePanel(): PetBouncePanel {
    this.petBounce ??= new PetBouncePanel({
      selfId: () => this.selfId,
      serverNow: () => this.socket?.clock.now() ?? 0,
      nameOf: (id) => this.avatars.get(id)?.info.name ?? "your friend",
      petOf: (id) => this.avatars.get(id)?.info.pet || 1,
      send: (m) => this.socket?.send(m),
    });
    return this.petBounce;
  }

  /** Someone close by with their pet out too: a button in the corner to play with them. */
  private updatePetPlay(now: number) {
    if (now - this.petPlayWith.at < 250) return;
    this.petPlayWith.at = now;
    const self = this.self;
    let who = null as Avatar | null;
    if (self?.info.pet && this.socket && (!this.skate?.capturing || this.skate.street) && !this.petBounce?.open && !this.petDuo?.open) {
      let best = 3.6;
      for (const a of this.avatars.values()) {
        if (a === self || !a.info.pet || isBotName(a.info.name) || this.ui.social.isBlockedName(a.info.name)) continue;
        const d = Math.hypot(a.pos.x - self.pos.x, a.pos.y - self.pos.y) - (a.info.id === this.petPlayWith.id ? 0.8 : 0);
        if (d < best) {
          best = d;
          who = a;
        }
      }
    }
    if (!who) {
      this.petPlayWith.id = 0;
      if (this.petPlayBtn) this.petPlayBtn.hidden = true;
      return;
    }
    if (!this.petPlayBtn) {
      this.petPlayBtn = button("", () => {
        const a = this.avatars.get(this.petPlayWith.id);
        if (a) this.offer(a.info.id, PET_BOUNCE, a.info.name);
      }, "pet-play");
      inCorner(this.petPlayBtn, CORNER.PLAY);
    }
    if (this.petPlayWith.id !== who.info.id || this.petPlayBtn.hidden) {
      this.petPlayWith.id = who.info.id;
      this.petPlayBtn.textContent = `🐾 Bounce with ${who.info.name}`;
      this.petPlayBtn.hidden = false;
    }
  }

  /** A catch by someone's pet (`pet_skill::FISH`, `MAGNET`): out of the water by their pet, or flopping on the bank. */
  private onPetFish(m: Extract<ServerMsg, { t: "FishEvent" }>, isSelf: boolean, vol: number) {
    const a = this.avatars.get(m.id);
    const pet = a?.pet;
    const it = this.ui.eco.items.get(m.item);
    const petName = isSelf ? (this.ui.pets.mine?.name ?? "Your pet") : "Their pet";
    // (To the water's edge for it, a moment, then back to heel.)
    const toWater = () => {
      if (!a) return;
      a.petGoal = { x: m.x, y: m.y };
      this.petAtWater.set(m.id, performance.now() + 1800);
    };
    switch (m.kind) {
      case FISH.PET_PULL: {
        toWater();
        // (It stays at the water's edge while it hauls it in and it flaps about on the bank.)
        this.petAtWater.set(m.id, performance.now() + 3000);
        // The yank: a lunge in, a heave back, and over onto the bank it comes.
        const at = pet && Math.hypot(pet.pos.x - m.x, pet.pos.y - m.y) < 1.5 ? pet.pos : { x: m.x, y: m.y };
        const water = this.nearestWater(at) ?? { x: Math.round(at.x), y: Math.round(at.y) - 1 };
        const wx = water.x - at.x;
        const wy = water.y - at.y;
        const wd = Math.hypot(wx, wy) || 1;
        const [ux, uy] = [wx / wd, wy / wd];
        pet?.yank(performance.now(), ux, uy);
        sfx.splash(vol, 200);
        if (pet) psfx.voice(pet.species, "excited", vol * 0.8, 450);
        // (Landing behind it on the bank, off to the side away from its walker, not at their feet.)
        // (Along the bank the way that's away from them; no telling, then down the screen: they stand up tall.)
        let [sx, sy] = [-uy, ux];
        const toThem = a ? sx * (a.pos.x - at.x) + sy * (a.pos.y - at.y) : 0;
        if (toThem > 0.2 || (Math.abs(toThem) <= 0.2 && sy < 0)) [sx, sy] = [-sx, -sy];
        const land = {
          x: (at.x - ux * 0.4 + sx * 0.9) * TILE + TILE / 2,
          y: (at.y - uy * 0.4 + sy * 0.9) * TILE + TILE - 4,
        };
        window.setTimeout(() => sfx.flop(vol * 0.7), 300 + 480);
        window.setTimeout(() => {
          this.catches.start(
            { x: water.x, y: water.y },
            () => {
              const p = this.avatars.get(m.id)?.pet;
              return p ? { x: p.pos.x * TILE + TILE / 2, y: p.pos.y * TILE + TILE - 4 - 26 } : null;
            },
            it?.key ?? "minnow",
            it?.name ?? "A fish",
            it?.rarity ?? 0,
            it?.kind ?? "fish",
            undefined,
            m.id,
            land,
          );
        }, 300);
        // (Held up once it's done flapping.)
        window.setTimeout(() => sfx.landed(vol, it?.rarity ?? 0), 300 + 480 + 1000 + 500);
        if (isSelf) this.hud.toast(`🐾 ${petName} pulled out ${it?.kind === "scrap" ? "some salvage" : "a fish"}: ${this.ui.eco.name(m.item)}! It's yours.`, 3500);
        break;
      }
      case FISH.PET_FLOP: {
        toWater();
        pet?.hop(performance.now(), 3);
        const water = this.castAt.get(m.id) ?? { x: m.x, y: m.y };
        const need = [3, 3, 3, 4, 5, 5][it?.rarity ?? 2] ?? 5;
        this.flops.start(petFlop(m.id), water, { x: m.x, y: m.y }, it?.key ?? "minnow", it?.rarity ?? 2, FLOP_MS, isSelf, need);
        sfx.flop(vol);
        if (pet) psfx.voice(pet.species, "excited", vol, 200);
        if (isSelf) this.hud.toast(`🐾 ${petName} hauled out something rare and it's flopping on the bank! Tap it ${need} times quick!`, 4500);
        break;
      }
      case FISH.PET_HIT:
        this.flops.hit(petFlop(m.id), m.item, { x: m.x, y: m.y });
        sfx.whack(vol, m.item);
        break;
      case FISH.PET_CAUGHT: {
        this.flops.remove(petFlop(m.id));
        const rarity = it?.rarity ?? 0;
        sfx.landed(vol, rarity);
        this.catches.start(
          { x: m.x, y: m.y },
          () => {
            const p = this.avatars.get(m.id);
            return p ? { x: p.pos.x * TILE + TILE / 2, y: p.pos.y * TILE + TILE - 4 - 34 } : null;
          },
          it?.key ?? "minnow",
          it?.name ?? "A fish",
          rarity,
          it?.kind ?? "fish",
          undefined,
          m.id,
        );
        pet?.greet(performance.now());
        if (isSelf) {
          const t = tier(rarity);
          this.hud.toast(`✨ You and ${petName} landed it: ${t.name} ${this.ui.eco.name(m.item)}! (worth ${it?.meta.sell ?? 0} coins to the fisherman)`, 5000);
        }
        break;
      }
      case FISH.PET_ESCAPED:
        this.flops.escape(petFlop(m.id));
        sfx.splash(vol, 450);
        if (isSelf) this.hud.toast(`It wriggled back into the water… ${petName} looks at you, ears down.`, 3500);
        break;
    }
  }

  /** Someone's pet (`pet_skill::DIG`) dug up a few coins out walking. */
  private onPetDug(m: Extract<ServerMsg, { t: "PetDug" }>) {
    const a = this.avatars.get(m.id);
    const pet = a?.pet;
    const isSelf = m.id === this.selfId;
    const vol = this.nearbyVolume(m.id);
    if (pet) {
      pet.hop(performance.now(), 3);
      psfx.sniff(vol);
      psfx.thump(vol, 250);
      psfx.voice(pet.species, "excited", vol, 500);
    }
    if (isSelf) {
      sfx.cash(1, m.coins);
      this.hud.toast(`⛏️ ${this.ui.pets.mine?.name ?? "Your pet"} dug something up: ${m.coins} coins!`, 3500);
    }
  }

  /**
   * What something did for your pet (`+12 ♥ Fun`, `+6 ✦ XP`), over its head:
   * out with you, or at home with you there. Whether it was there to show it on.
   */
  showPetGain(gain: PetGain): boolean {
    const self = this.self;
    const out = this.ui.pets.mine?.out ? self?.pet : null;
    const home = this.petLife.homeSprite;
    const near = home && self && Math.hypot(home.pos.x - self.pos.x, home.pos.y - self.pos.y) < 12 ? home : null;
    const sprite = out ?? near;
    return !!sprite && this.petGains.show(sprite, gain);
  }

  /** Hearts on your pet (wherever it is). */
  cheerPet(n = 2) {
    this.petLife.cheer(n);
  }

  /** Takes your pet out, or brings it home. */
  walkPet(out: boolean) {
    const fail = (e: unknown) => this.hud.toast(e instanceof Error ? e.message : "That didn't work.", 4000);
    if (out) void this.petLife.takeOut().catch(fail);
    else void this.petLife.bringHome().catch(fail);
  }

  /** Sends a wish up on a sky lantern. */
  releaseLantern(text: string) {
    this.socket?.send({ t: "SkyLantern", text });
  }

  private onShootingStar() {
    const self = this.self;
    if (!self) return;
    // Noticed when you're looking up: lying on a blanket, sitting out, or in a nook.
    if (self.state === SITTING || this.inNook) this.hud.toast("🌠 A shooting star! Make a wish.", 4000);
  }

  /** Entering or leaving a nook: chat stays inside it. */
  private checkNook(pos: TileXY) {
    const map = this.scene.map;
    const n = this.nookOf[Math.round(pos.y) * map.width + Math.round(pos.x)] ?? 0;
    if (n === this.inNook) return;
    this.inNook = n;
    document.body.classList.toggle("in-nook", n > 0);
    if (!n) {
      this.hud.setChatHint(null);
      return;
    }
    const name = this.nookNames[n - 1];
    this.hud.setChatHint(`🤫 ${name}: only people here can hear you`);
    const key = NOOKS[name];
    if (key && !found().has(key)) this.discover(key, DISCOVERIES[key]);
    else this.hud.toast(`🤫 ${name}`, 2500);
  }

  private remove(id: number) {
    if (id === this.selfId) return;
    this.skate?.forget(id);
    if (this.followers.delete(id)) this.showFollowers();
    // Their bobber and any fish of theirs on the bank go with them (or they
    // stay in the pond for good, whatever happens out of sight).
    this.props.reelIn(id);
    this.flops.remove(id);
    this.avatars.get(id)?.destroy();
    this.avatars.delete(id);
  }

  private handle(m: ServerMsg) {
    const now = this.socket?.clock.now() ?? 0;
    switch (m.t) {
      case "Welcome":
        this.selfId = m.selfId;
        this.hud.setPlace(this.place.label || this.scene.map.name, m.instance);
        if (this.isOwnHome) void this.loadGifts();
        if (this.mood) this.socket?.send({ t: "SetMood", mood: this.mood });
        this.clerk?.hello();
        // Still reading as you came through the door.
        if (this.ui.reader.bookId) this.socket?.send({ t: "Reading", book: this.ui.reader.bookId });
        if (this.ui.calls.live) this.socket?.send({ t: "Calling", on: true });
        this.events.onWelcome();
        break;
      case "CellEnter":
        for (const e of m.entities) this.upsert(e, now);
        break;
      case "CellLeave":
        for (const id of m.ids) this.remove(id);
        break;
      case "Spawn":
        this.upsert(m.entity, now);
        break;
      case "Despawn":
        this.remove(m.id);
        break;
      case "MoveStart": {
        const a = this.avatars.get(m.id);
        if (!a) break;
        if (m.id === this.selfId) {
          // The server confirming a walk we predicted: keep the local timing
          // (unless it says we go at another pace: on wheels, or keeping up).
          // Held arrow keys send a new stretch before the last one's echo is
          // back, so match any walk still in flight, not just the latest one
          // (taking an older echo as a correction snapped us back and forth).
          const end = m.path[m.path.length - 1];
          // (Same speed, and both breaking into a sprint or neither: a sprint's start
          // can differ by a few ms without anyone seeing it.)
          // Already there and standing (we often arrive before the echo does):
          // there's no pace to differ, and taking it would pull us back a step.
          const cur = a.currentMotion;
          const samePace = !cur || (cur.speedX10 === m.speedX10 && !(cur.sprintIn ?? 0) === !m.sprintIn);
          const i = this.sentMoves.findIndex((s) => s.x === end.x && s.y === end.y);
          if (i >= 0) {
            // An echo of a walk we've since replaced (a newer one of ours is
            // already on its way) is old news, whatever its pace.
            const stale = i < this.sentMoves.length - 1;
            this.sentMoves.splice(0, i + 1);
            if (samePace || stale) break;
            // Our walk, at another pace (breaking into a sprint, on wheels):
            // we're drawn a little ahead of the server (we set off the moment
            // the key went down), so keep our route and spot and just change
            // pace from here, rather than jumping back to where it has us.
            const re = cur ? retimed(cur, now, m.speedX10, m.sprintIn) : null;
            if (re) {
              a.setMotion(re, now);
              break;
            }
          }
          const dest = a.destination;
          if (end.x === dest.x && end.y === dest.y && samePace) break;
        }
        a.setMotion({ path: m.path, t0: m.t0, speedX10: m.speedX10, sprintIn: m.sprintIn }, now);
        break;
      }
      case "Snap":
        // (On a board, you're where your own skating says: the server's word would only drag you back;
        // and just out of the park, rolling on, its step off the board would only stop you.)
        if (m.id === this.selfId && (this.skate?.capturing || performance.now() - Math.max(this.leftParkAt, this.skate?.stoppedAt ?? -Infinity) < 1500)) break;
        this.avatars.get(m.id)?.snap({ x: m.x, y: m.y });
        break;
      case "AwayChanged":
        this.avatars.get(m.id)?.setAway(m.away);
        break;
      case "ReadingShown":
        this.avatars.get(m.id)?.setReading(m.book);
        break;
      case "CallingShown":
        this.avatars.get(m.id)?.setCalling(m.on);
        break;
      case "EmoteShown": {
        const a = this.avatars.get(m.id);
        // A walker's pet doing a trick.
        if (m.emote >= TRICK_EMOTE && m.emote < TRICK_EMOTE + TRICK_KEYS.length) {
          const kind = TRICK_KEYS[m.emote - TRICK_EMOTE];
          if (a?.pet) {
            a.pet.trick(kind, performance.now());
            psfx.trick(a.pet.species, kind, this.nearbyVolume(m.id));
          }
          break;
        }
        // A walker looking after their pet: a hug, a brush, a bath, a meal.
        if (m.emote >= CARE_EMOTE && m.emote < CARE_EMOTE + CARE_KINDS.length) {
          if (a?.pet) this.startCare(a, a.pet, CARE_KINDS[m.emote - CARE_EMOTE], this.nearbyVolume(m.id));
          break;
        }
        a?.emote(m.emote);
        sfx.emoteSound(m.emote, this.emoteVolume(m.id));
        // Pets join in: with their walker, and the one at home with whoever's in.
        const now = performance.now();
        const home = this.petLife.homeSprite;
        const pets = [a?.pet, a && home && Math.hypot(home.pos.x - a.pos.x, home.pos.y - a.pos.y) < 6 ? home : null];
        for (const pet of pets) {
          if (!pet || pet.tricking) continue;
          if (m.emote === 4 || m.emote === 8) pet.trick("dance", now);
          else if (m.emote === 2) pet.trick("spin", now);
          else if (m.emote === 1 || m.emote === 3 || m.emote === 6) pet.hop(now, 2);
          else if (m.emote === 7) pet.greet(now);
        }
        break;
      }
      case "ChatBubble": {
        const a = this.avatars.get(m.id);
        if (!a || this.ui.social.isBlockedName(a.info.name)) break;
        a.say(m.text);
        this.hud.addChat(a.info.name, m.text, m.id === this.selfId);
        break;
      }
      case "StateChange": {
        const a = this.avatars.get(m.id);
        if (!a) break;
        // Up from a seat or the water to walk somewhere: we set off already
        // (the walk is ours, in flight), so the posture changes but we don't
        // snap back to where we stood: that left us frozen here while the
        // server walked us on, and jumping there later.
        const walkingOff = m.id === this.selfId && m.state === 0 && (a.moving || this.sentMoves.length > 0);
        a.setState(m.state, { x: m.x, y: m.y }, walkingOff);
        // Sat on a chair turned or put half a tile over: on it, facing its way.
        if (m.state === SITTING) {
          const seat = this.props.seatAt(m.x, m.y);
          a.sitOn(seat.dx, seat.dy, seat.face);
        }
        // Walking off mid-cast ends fishing without a FishEvent.
        if (m.state !== FISHING) this.props.reelIn(m.id);
        if (m.id === this.selfId) this.onSelfState(m.state, { x: m.x, y: m.y });
        break;
      }
      case "GameState":
        this.games.set(m.table, m);
        if (this.chess.open) this.chess.update(m);
        break;
      case "ScreenState":
        this.screen?.setState(m);
        break;
      case "SalvageJunk":
        // (Just before the magnet finds its thing: the junk lying about it.)
        this.salvageJunk = m.items;
        break;
      case "LureShown":
        this.lures.show({ x: m.x, y: m.y }, m.ends, m.kind);
        break;
      case "LabState":
      case "LabEvent":
        this.lab?.handle(m);
        break;
      case "PetDug":
        this.onPetDug(m);
        break;
      case "LuckyShown":
        this.lucky.show({ x: m.x, y: m.y }, m.moves);
        break;
      case "LuckyFound": {
        this.lucky.hide();
        const isSelf = m.id === this.selfId;
        const finder = m.id;
        // Up it goes, over the finder's head, in legendary style, for all to see.
        this.catches.start(
          { x: m.x, y: m.y },
          () => {
            const a = this.avatars.get(finder);
            return a ? { x: a.pos.x * TILE + TILE / 2, y: a.pos.y * TILE + TILE - 4 - 34 } : null;
          },
          "lucky_crate",
          "Lucky Crate",
          4,
          "crate",
          "Legendary\nLucky Crate Found!",
        );
        sfx.landed(isSelf ? 1 : 0.4, 4);
        if (isSelf) {
          const flash = document.createElement("div");
          flash.className = "catch-flash tier-4";
          flash.style.setProperty("--tier", tier(4).color);
          document.body.appendChild(flash);
          window.setTimeout(() => flash.remove(), 2600);
          this.hud.toast("🍀 Legendary Lucky Crate found! Open it from your bag.", 5000);
        }
        break;
      }
      case "LuckyOpened":
        sfx.landed(1, 3);
        this.hud.toast(`🍀 You open the Lucky Crate… $${m.coins} coins inside!`, 4500);
        break;
      case "FishEvent":
        this.onFish(m);
        break;
      case "PlotState": {
        const info = { plant: m.plant, stage: m.stage, watered: m.watered, owner: m.owner, stageLeftMs: m.stageLeftMs };
        // Just watered: whoever's next to it is holding their can.
        const key = `${m.x},${m.y}`;
        if (m.watered && this.wateredSeen.get(key) === false) {
          let best: Avatar | null = null;
          let bd = 1.8;
          for (const a of this.avatars.values()) {
            const d = Math.hypot(a.pos.x - m.x, a.pos.y - m.y);
            if (d < bd) [best, bd] = [a, d];
          }
          best?.showCan(performance.now());
        }
        this.wateredSeen.set(key, m.watered);
        this.props.setPlot(m.x, m.y, info);
        this.ui.plot.update(m.x, m.y, info);
        break;
      }
      case "ObjectUpdate": {
        // (A double sofa's other half: a seat of its own, gone with it.)
        const wasWide = this.props.wideTile(m.x, m.y);
        this.props.setObject(m.x, m.y, m.item, m.rot);
        // A chair or sofa is a seat like any bench.
        const seat = SEATS.has(this.ui.eco.items.get(m.item)?.key ?? "");
        this.furniture.placed({ x: m.x, y: m.y }, seat);
        if (wasWide) this.furniture.placed(wasWide, false);
        const wide = this.props.wideTile(m.x, m.y);
        if (wide) this.furniture.placed(wide, seat);
        break;
      }
      case "ObjectTop":
        this.props.setTop(m.x, m.y, m.item, m.rot);
        break;
      case "TankFed":
        this.props.setFed(m.x, m.y, m.fed);
        break;
      case "ObjectOn":
        this.props.setOn(m.x, m.y, m.on);
        break;
      case "TankFish":
        this.props.setTank(m.x, m.y, m.fish);
        break;
      case "Granted":
        this.ui.eco.setTotal(m.item, m.total, m.first);
        if (m.added > 0 && this.richToast && this.richToast.item === m.item && performance.now() < this.richToast.until) {
          // Already announced: just add the album news to it, if any.
          if (m.first) this.hud.toast(`${this.richToast.text} · new in your album!`, 5000);
          this.richToast = null;
        } else if (m.added > 0) {
          const name = this.ui.eco.name(m.item);
          this.hud.toast(`+${m.added} ${name}${m.first ? " · new in your album!" : ""}`, 3500);
        }
        break;
      case "BoatState":
        this.boatState(m.captain, m.until, m.seats);
        break;
      case "Error":
        if (m.code === ERR.NO_PATH) this.hud.toast(this.boat ? "Can't row there: try nearer the water." : "Can't get there from here.");
        else if (TOAST_CODES.has(m.code)) this.hud.toast(m.message.charAt(0).toUpperCase() + m.message.slice(1) + ".");
        else if (m.code !== ERR.REPLACED && m.code !== ERR.UNAUTHORIZED && m.code !== ERR.VERSION_MISMATCH) {
          console.warn("server error", m.code, m.message);
        }
        break;
      case "Pong":
        break;
      case "JamNote": {
        const self = this.self;
        const who = this.avatars.get(m.id);
        if (!self || !who || !this.socket) break;
        const when = beatTime(m.beat, this.socket.clock.now());
        const vol = Math.max(0, 1 - Math.hypot(who.pos.x - self.pos.x, who.pos.y - self.pos.y) / 14);
        if (when !== null) playNote(m.instrument, m.pitch, when, vol);
        who.flash(m.instrument === 2 ? "🥁" : "♪");
        break;
      }
      case "Painted":
        this.ui.easel.remote(m.easel, m.cell, m.color);
        break;
      case "MoodShown":
        this.avatars.get(m.id)?.setMood(m.mood);
        break;
      case "LookChanged": {
        const a = this.avatars.get(m.id);
        if (!a) break;
        const clothes = a.info.look !== m.look || a.info.style !== m.style;
        // Our own clothes are shown already; a pet coming along is news.
        if (m.id === this.selfId) {
          a.info = { ...a.info, pet: m.pet, vehicle: m.vehicle, tool: m.tool };
          break;
        }
        a.info = { ...a.info, look: m.look, style: m.style, pet: m.pet, vehicle: m.vehicle, tool: m.tool };
        if (clothes) a.flash("✨");
        // Someone took a pet out: know its name.
        if (m.pet && !this.ui.pets.ofName(a.info.name)?.out) void this.ui.pets.load().catch(() => {});
        break;
      }
      case "Offered": {
        const from = this.avatars.get(m.from);
        if (!from || this.ui.social.isBlockedName(from.info.name)) break;
        if (m.kind === STOP_FOLLOW) {
          this.followEnded(m.from, from.info.name);
          break;
        }
        // Friends may follow you without asking, and so may whoever just
        // followed you in through a door.
        const cameAlong = (carried.followers.get(from.info.name) ?? 0) > performance.now();
        if (m.kind === FOLLOW && (cameAlong || this.ui.social.friendByName(from.info.name))) {
          carried.followers.delete(from.info.name);
          this.socket?.send({ t: "Accept", from: m.from, kind: m.kind });
          break;
        }
        sfx.asked();
        this.ui.offer.show(from.info.name, m.kind, () => this.socket?.send({ t: "Accept", from: m.from, kind: m.kind }));
        break;
      }
      case "Together":
        this.together(m.a, m.b, m.kind);
        break;
      case "PetGoal":
        this.onPetGoal(m);
        break;
      case "PetDuo":
        if (m.a === this.selfId || m.b === this.selfId) this.duoPanel().start(m);
        break;
      case "PetDuoMove":
        this.petDuo?.onMove(m);
        break;
      case "PetDuoCatch":
        this.petDuo?.onCatch(m);
        break;
      case "PetDuoOver":
        this.petDuo?.onOver(m);
        break;
      case "PetBounce":
        if (m.a !== this.selfId && m.b !== this.selfId) break;
        // (On a board, the keys would be the board's.)
        if (this.skate?.capturing) this.skate.getOff();
        this.bouncePanel().start(m);
        break;
      case "PetBounceTap":
        this.petBounce?.onTap(m);
        break;
      case "PetBounceAt":
        this.petBounce?.onAt(m);
        break;
      case "PetBounceStar":
        this.petBounce?.onStar(m);
        break;
      case "PetBounceBeat":
        this.petBounce?.onBeat(m);
        break;
      case "PetBounceAgain":
        this.petBounce?.onAgain(m);
        break;
      case "PetBounceOver":
        this.petBounce?.onOver(m);
        break;
      case "MapDots":
        this.mapDots = m.dots;
        this.mapDotsAt = performance.now();
        break;
      case "Went": {
        // The one we follow went through a door: after them.
        if (m.id !== this.following) break;
        const name = this.avatars.get(m.id)?.info.name;
        this.stopFollowing(false);
        if (!name) break;
        carried.leader = { name, until: performance.now() + CARRY_MS, left: this };
        this.hud.toast(`👣 After ${name}…`, 2500);
        // Into a home: as a visitor would (in if they let friends drop by, or you're invited).
        if (m.zone === "home") {
          if (m.arrive) this.visit(m.arrive);
          break;
        }
        this.goTo(m.zone, m.arrive || undefined);
        break;
      }
      case "Rps":
        this.onRps(m);
        break;
      case "Woozy":
        this.onWoozy(m.id, m.ms);
        break;
      case "BowlState": {
        this.bowling?.onState(m);
        // The pins on the lane in the alley, as they stand.
        const lane = this.scene.map.objects.filter((o) => o.kind === "bowling_lane")[m.lane];
        if (lane) {
          this.laneBalls.setStanding(lane, m.status === 1 ? m.standing : 0x3ff);
          this.laneBalls.setBoard(lane, this.laneBoard(m, lane.label ?? `Lane ${m.lane + 1}`));
        }
        break;
      }
      case "ArenaState":
        this.arena?.onState(m);
        break;
      case "Diver": {
        // (Down there, not standing on the bank: their figure on land fades out till they're back up.)
        const who = this.avatars.get(m.id);
        if (who) {
          who.setFade(m.state ? 0 : 1);
          if (m.state) this.underwater.set(m.id, performance.now());
          else this.underwater.delete(m.id);
        }
        // Someone diving: shown if they're down in the pond you're in.
        const d = this.diving;
        if (!d || d.phase !== "under" || !this.ui.scuba.open || m.pond !== d.pond.x0 * 1000 + d.pond.y0) break;
        const a = this.avatars.get(m.id);
        this.ui.scuba.diver(m.id, m.x, m.y - 64, m.pose, m.tilt, m.state, a?.info.look ?? 0, a?.info.style ?? 0, a?.info.name ?? "Diver");
        break;
      }
      case "DiverSync": {
        // What someone diving in your pond has to tell your dive.
        const d = this.diving;
        if (d && d.phase === "under" && this.ui.scuba.open && m.pond === d.pond.x0 * 1000 + d.pond.y0) this.ui.scuba.sync(m.id, m.data);
        break;
      }
      case "GolfBall":
      case "GolfBoard":
      case "GolfDuel":
      case "GolfDuelRoll":
      case "GolfSeeking":
        this.golf?.onMsg(m);
        break;
      case "Skating":
      case "Skater":
      case "SkateEvent":
      case "SkateBoard":
      case "SkateQuestPaid":
      case "SkateDuelState":
      case "SkateDuelScore":
      case "SkateDuelEnd":
        this.skate?.onMsg(m);
        break;
      case "PbState":
        this.paintball?.onState(m);
        break;
      case "PbShot":
        this.paintball?.onShot(m);
        break;
      case "PbEvent":
        this.paintball?.onEvent(m);
        break;
      case "ArenaEvent":
        this.arena?.onEvent(m);
        break;
      case "ArenaStats":
        this.arena?.onStats(m);
        break;
      case "ArenaStoodDown":
        this.hud.toast("Nobody started the match, so you've stepped out of the games.", 4000);
        break;
      case "ArenaBetPlaced":
        this.arena?.onBetPlaced(m.pick, m.pays);
        break;
      case "ArenaBetSettled":
        this.arena?.onBetSettled(m.coins, m.refund);
        break;
      case "PbBetPlaced":
        this.paintball?.onBetPlaced(m.pick, m.pays);
        break;
      case "PbBetSettled":
        this.paintball?.onBetSettled(m.coins, m.refund);
        break;
      case "BowlRolled": {
        this.bowling?.onRolled(m);
        // The bowler picks up a ball, swings and lets go; it rolls up the lane.
        const wall = performance.now();
        this.avatars.get(m.by)?.bowl(wall);
        const lane = this.scene.map.objects.filter((o) => o.kind === "bowling_lane")[m.lane];
        if (lane) this.laneBalls.roll(lane, (m.aim - 1000) / 1000, m.knocked, wall + BOWL_RELEASE_MS, m.power / 1000);
        break;
      }
      case "PoolState":
        this.pool?.onState(m);
        this.poolLive?.onState(m);
        break;
      case "PoolShot":
        this.pool?.onShot(m.by, m.vx, m.vy, m.shot);
        this.poolLive?.onShot(m.by, m.vx, m.vy, m.shot);
        break;
      case "PoolAim":
        this.pool?.onAim(m.by, m.angle, m.pull);
        this.poolLive?.onAim(m.by, m.angle, m.pull);
        break;
      case "ArcadeState":
        this.arcade?.onState(m);
        break;
      case "LanternRise": {
        const who = this.avatars.get(m.id);
        if (who && this.ui.social.isBlockedName(who.info.name)) break;
        this.sky.release(m.x, m.y, performance.now());
        who?.say(`🏮 ${m.text}`);
        break;
      }
      case "Ball": {
        const scored = this.ball?.apply(m);
        const self = this.self;
        if (scored && self && this.ball && Math.abs(this.ball.at(this.socket?.clock.now() ?? 0).x - self.pos.x) < 24) {
          this.hud.toast(`⚽ Goal! West ${this.ball.left} – ${this.ball.right} East`, 3000);
        }
        break;
      }
    }
  }

  // ---- corner activities ---------------------------------------------------

  private setupCorners(map: ZoneMap) {
    if (map.objects.some((o) => o.kind === "bandstand")) {
      this.jam = new JamPanel({
        serverNow: () => this.socket?.clock.now() ?? 0,
        send: (instrument, pitch, beat) => this.socket?.send({ t: "JamNote", instrument, pitch, beat }),
        sparkle: () => this.self?.flash("♪"),
        owned: () => this.ui.goods.instruments(),
      });
      this.disposers.push(() => this.jam?.destroy());
    }
    const easels = map.objects.find((o) => o.kind === "easels");
    if (easels) {
      // Each easel's canvas sits at (i * 32 + 8, 6) in the easels' texture,
      // which starts 30px above the footprint.
      this.easels = new EaselDisplays(easels.w, (i, s) => {
        s.position.set(easels.x * TILE + i * 32 + 8, easels.y * TILE - 30 + 6);
        s.zIndex = (easels.y + easels.h) * TILE - 0.5;
        this.scene.sorted.addChild(s);
      });
      for (let i = 0; i < easels.w; i++) {
        this.ui.town
          .easel(i)
          .then((e) => this.easels?.set(i, e.cells))
          .catch(() => {});
      }
    }
    if (map.objects.filter((o) => o.kind === "goal").length === 2) {
      this.ball = new Ball();
      this.scene.sorted.addChild(this.ball.sprite);
    }
  }

  /** Shows a discovery; the first time, counts it. */
  private discover(key: string, text: string) {
    const f = found();
    const fresh = !f.has(key);
    f.add(key);
    try {
      localStorage.setItem(FOUND_KEY, JSON.stringify([...f]));
    } catch {
      // storage unavailable
    }
    const total = Object.keys(DISCOVERIES).length;
    this.hud.toast(fresh ? `✨ ${text} (Discovery ${f.size} of ${total})` : text, 5500);
  }

  /** Petting Biscuit. */
  private tapCat(sx: number, sy: number): boolean {
    if (!this.cat?.active) return false;
    const w = this.scene.screenToWorld(sx, sy);
    const x = w.x / TILE;
    const y = w.y / TILE;
    if (!this.cat.hit(x, y)) return false;
    this.cat.hearts = performance.now() + 1500;
    this.hud.toast(`🐈 ${PURRS[Math.floor(Math.random() * PURRS.length)]}`, 3500);
    return true;
  }

  /** Live easel stroke to people nearby. */
  sendPaint(easel: number, cell: number, color: number) {
    this.socket?.send({ t: "Paint", easel, cell, color });
  }

  /** Tapping the ball: run through it, which kicks it on. */
  private tapBall(sx: number, sy: number): boolean {
    const self = this.self;
    if (!this.ball?.seen || !self || !this.socket) return false;
    const b = this.ball.at(this.socket.clock.now());
    const p = this.scene.tileToScreen(b.x, b.y);
    if (Math.hypot(p.x - sx, p.y - (sy + 6)) > 22) return false;
    const fx = self.pos.x + 0.5;
    const fy = self.pos.y + 0.5;
    const len = Math.hypot(b.x - fx, b.y - fy) || 1;
    const tx = Math.floor(b.x + ((b.x - fx) / len) * 2);
    const ty = Math.floor(b.y + ((b.y - fy) / len) * 2);
    const target = nearestWalkable(this.scene.map, tx, ty, 2);
    if (target) this.moveTo(target, true);
    return true;
  }

  // ---- input -------------------------------------------------------------

  /**
   * Starts walking immediately using the same pathfinding and splice rules as
   * the server, then tells the server. Its MoveStart echo is ignored when it
   * agrees with the prediction.
   */
  /** Dusty's van (`van`, its front or back): over to its hatch, he says hello, and his shop opens. */
  private openSkateShop(van: MapObject) {
    const self = this.self;
    if (!self || !this.skateShop) return;
    const truck = van.kind === "sk_shop" ? van : { ...van, y: van.y + 1 };
    const front = { x: truck.x + 3, y: truck.y + truck.h };
    if (!(this.skate?.capturing && !this.skate.street) && cheb(this.standing ?? self.destination, front) > 2) {
      const at = nearestWalkable(this.scene.map, front.x, front.y, 2);
      if (at) this.moveTo(at, true);
    }
    this.skateShop.greet(truck);
    if (this.skateShopPanel) this.near(this.skateShopPanel, front, 6).show();
  }

  private moveTo(t: TileXY, marker: boolean) {
    // (Watching on a TV: you're not really there to walk about.)
    if (this.place.watch) return;
    const self = this.self;
    if (!this.socket || !self) return;
    // In a rowboat: the captain rows; passengers go where the boat goes.
    if (this.boat) {
      if (this.boat.captain === this.selfId) return this.rowTo(t, marker);
      const wall = performance.now();
      if (wall - this.boatNagAt > 2500) {
        this.boatNagAt = wall;
        const who = this.avatars.get(this.boat.captain)?.info.name ?? "The captain";
        this.hud.toast(`🚣 ${who}'s rowing. Tap "Hop off" when you're by the bank.`, 3000);
      }
      return;
    }
    // Playing mini golf: you walk to your ball (golf sees to it), not off about the course.
    if (this.golf?.capturing && !this.golfWalk) return;
    // Mid-game at a bowling lane (or mid-fight in the arena, or skating the park) you stay put until you leave it.
    if (this.paintball?.capturing || this.arena?.capturing || (this.skate?.capturing && !this.skate.street)) return;
    if (this.bowlingNow()) {
      const wall = performance.now();
      if (wall - this.bowlNagAt > 2500) {
        this.bowlNagAt = wall;
        this.hud.toast("🎳 You're in a game! Tap your lane and press 'Leave game' to walk away.", 3000);
      }
      return;
    }
    // A little woozy: now and then you end up a step off where you meant.
    if (self.woozy && Math.random() < 0.5) {
      const off = { x: t.x + Math.round(Math.random() * 2 - 1), y: t.y + Math.round(Math.random() * 2 - 1) };
      if (walkable(this.scene.map, off.x, off.y)) t = off;
    }
    // On your everyday board: ridden there, on the board (never the old tile-by-tile ride).
    if (this.onBoard || this.skate?.street) {
      if (self.state === SITTING) {
        this.socket.send({ t: "Stand" });
        self.setState(0, self.standTile ?? self.destination);
        this.hud.setSitting(false);
      }
      if (this.boardTo(t)) return;
      if (this.skate?.street) return;
    }
    const now = this.socket.clock.now();
    // Walking off stands us up; the server does the same on MoveTo.
    if (self.state === SITTING) {
      self.setState(0, self.standTile ?? self.destination);
      this.hud.setSitting(false);
    }
    const cur = self.currentMotion;
    const sp = cur ? splice(cur, now) : null;
    const walkingOn = !!cur && now < endT(cur);
    // A fresh walk from standing still is a walk again, unless it was just asked to be a sprint.
    if (!walkingOn && performance.now() - this.sprintAt > SPRINT_ASK_MS) this.sprint = false;
    let start: TileXY;
    let t0 = now;
    // Barely into a step and turning off it: turn from the tile just left,
    // now, rather than walking on into the next first (the server does the
    // same; the half-step back blends away as we go).
    let early = false;
    if (sp && sp.into < TURN_EARLY) {
      const back = route(this.scene.map, sp.prev, t);
      early = !!back && back.length > 1 && (back[1].x !== sp.next.x || back[1].y !== sp.next.y);
    }
    const cont = sp && !early ? sp : null;
    if (early) {
      start = sp!.prev;
    } else if (sp) {
      start = sp.next;
      t0 = sp.tPrev;
    } else {
      start = cur && now <= cur.t0 ? cur.path[0] : self.destination;
    }
    const full = route(this.scene.map, start, t);
    if (!full) {
      this.hud.toast("Can't get there from here.");
      return;
    }
    if (cont) full.unshift(cont.prev);
    // (Turning early keeps the pace we had, as joining the walk would.)
    const going = cont || early;
    // On wheels where they apply; on foot (indoors too), a sprint if asked
    // for (the server works it out the same way).
    const ridden = this.predictSpeed(full);
    const pace =
      isRamped(ridden)
        ? // A skate (or a Vespa) keeps the speed it has built up (as the server works it out).
          { speedX10: ridden, sprintIn: going ? skateRampAt(cur, t0) : 0 }
        : ridden !== WALK_SPEED_X10
          ? { speedX10: ridden, sprintIn: 0 }
          : this.sprint
            ? sprintProfile(going ? cur : null, t0, now)
            : { speedX10: WALK_SPEED_X10, sprintIn: 0 };
    if (full.length >= 2) {
      const m = { path: compress(full), t0, ...pace };
      // Turning early, the new walk starts from the tile just left; but as
      // far as we'd already come the new way, we're on it already (start
      // that far along, set off that much earlier). Only the sideways part is
      // left to blend out: no sliding back against the keys held, letting go
      // of one of a diagonal's or turning.
      if (early && cur) {
        const at = posAt(cur, now);
        const a = full[0];
        const dx = full[1].x - a.x;
        const dy = full[1].y - a.y;
        const along = Math.max(0, Math.min(0.9, ((at.x - a.x) * dx + (at.y - a.y) * dy) / (dx * dx + dy * dy)));
        if (along > 0) m.t0 = now - timeToCover(m, along * Math.hypot(dx, dy));
      }
      self.setMotion(m, now);
    }
    const wall = performance.now();
    this.sentMoves = this.sentMoves.filter((s) => wall - s.at < 3000);
    this.sentMoves.push({ x: t.x, y: t.y, at: wall });
    this.socket.send({ t: "MoveTo", x: t.x, y: t.y, sprint: this.sprint });
    if (marker) this.scene.showTarget(t);
  }

  // ---- the Lake's rowboats ---------------------------------------------------------

  /** The boat hire: a rowboat for a while, for a few coins. */
  private boatMenu(at: TileXY) {
    if (this.boat) return void this.hud.toast("🚣 You're out in a boat already.", 3000);
    this.near(this.ui.menu, at, 6).showWith("🚣 Boat hire", "A rowboat for 15 minutes, 10 coins. Invite up to 3 friends aboard and row them round the lake.", [
      ["Hire a rowboat (10 coins)", () => this.socket?.send({ t: "Boat", op: 1 })],
    ]);
  }

  /** Rows (as captain) toward `t`, or the water nearest it; the server does the same. */
  private rowTo(t: TileXY, marker: boolean) {
    const self = this.self;
    const water = this.waterMap;
    if (!self || !this.socket || !water) return;
    const goal = nearestWater(water, t, 4);
    if (!goal) return void this.hud.toast("🚣 Row up to the bank, then tap \"Go ashore\".", 3000);
    const now = this.socket.clock.now();
    const cur = self.currentMotion;
    const sp = cur ? splice(cur, now) : null;
    let start: TileXY;
    let t0 = now;
    if (sp) {
      start = sp.next;
      t0 = sp.tPrev;
    } else {
      start = cur && now <= cur.t0 ? cur.path[0] : self.destination;
    }
    const full = route(water, start, goal);
    if (!full) return void this.hud.toast("Can't row there.", 2500);
    if (sp) full.unshift(sp.prev);
    if (full.length >= 2) self.setMotion({ path: compress(full), t0, speedX10: BOAT_SPEED_X10, sprintIn: 0 }, now);
    const wall = performance.now();
    this.sentMoves = this.sentMoves.filter((s) => wall - s.at < 3000);
    this.sentMoves.push({ x: goal.x, y: goal.y, at: wall });
    this.socket.send({ t: "MoveTo", x: t.x, y: t.y, sprint: false });
    if (marker) this.scene.showTarget(goal);
  }

  /** The server says which boat we're in (captain 0: none). */
  private boatState(captain: number, until: number, seats: number[]) {
    const was = this.boat;
    this.boat = captain ? { captain, until, seats } : null;
    if (this.boat && !was) {
      if (this.following !== null) this.stopFollowing(false);
      const who = this.avatars.get(captain)?.info.name ?? "their";
      this.hud.toast(captain === this.selfId ? "🚣 Your rowboat! Tap the water to row, and tap a friend to ask them aboard." : `🚣 You're aboard ${who}'s boat. Enjoy the ride!`, 5000);
    } else if (this.boat && was && captain === this.selfId && seats.length > was.seats.length) {
      const name = this.avatars.get(seats[seats.length - 1])?.info.name;
      if (name) this.hud.toast(`🚣 ${name} climbed aboard.`, 3000);
    }
    if (!this.boat && was) this.hud.toast("🚣 Back on dry land.", 3000);
    this.showBoatChip();
  }

  private showBoatChip() {
    const b = this.boat;
    if (!b) return this.hud.setBoat(null);
    const mins = Math.max(0, Math.ceil((b.until - (this.socket?.clock.now() ?? 0)) / 60_000));
    const out = () => this.socket?.send({ t: "Boat", op: 2 });
    if (b.captain === this.selfId) this.hud.setBoat(`🚣 Your rowboat · ${b.seats.length}/${BOAT_SEATS} aboard · ${mins} min left`, "Go ashore", out);
    else this.hud.setBoat(`🚣 In ${this.avatars.get(b.captain)?.info.name ?? "a"}'s boat · ${mins} min left`, "Hop off", out);
  }

  private bindInput() {
    // Away from the keyboard: five minutes with no key, click, touch, scroll,
    // mouse move or getting anywhere (walking, riding, skating) and everyone
    // sees you doze off. (Tabbed out counts.)
    let lastInput = performance.now();
    let lastAt = "";
    let away = false;
    const active = () => {
      lastInput = performance.now();
      if (away) {
        away = false;
        this.socket?.send({ t: "Away", away: false });
      }
    };
    const awayCheck = window.setInterval(() => {
      // On the move (however: a key held down, a board rolling on): not away.
      const p = this.self?.pos;
      const at = p ? `${p.x.toFixed(2)},${p.y.toFixed(2)}` : "";
      if (at !== lastAt) {
        lastAt = at;
        if (p) active();
      }
      if (!away && performance.now() - lastInput > AWAY_AFTER_MS) {
        away = true;
        this.socket?.send({ t: "Away", away: true });
      }
    }, 2000);
    // (Heard first, before anything takes a key for itself: skating keeps its keys from the rest of the page.)
    const inputs = ["keydown", "keyup", "pointerdown", "pointerup", "pointermove", "wheel", "touchstart"];
    for (const ev of inputs) window.addEventListener(ev, active, { passive: true, capture: true });
    this.disposers.push(() => {
      window.clearInterval(awayCheck);
      for (const ev of inputs) window.removeEventListener(ev, active, { capture: true });
    });

    // Two fingers pinch the world to zoom.
    const touches = new Map<number, { x: number; y: number }>();
    let pinch: { dist: number; from: number } | null = null;
    let pinchedAt = 0;
    const spread = () => {
      const [a, b] = [...touches.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const touchDown = (e: PointerEvent) => {
      // (On the paintball field the thumbs are on the sticks: no pinching.)
      if (e.pointerType !== "touch" || this.paintball?.capturing || this.arena?.capturing || this.skate?.capturing) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) pinch = { dist: Math.max(20, spread()), from: this.scene.zoomLevel };
    };
    const touchMove = (e: PointerEvent) => {
      const t = touches.get(e.pointerId);
      if (!t) return;
      t.x = e.clientX;
      t.y = e.clientY;
      if (pinch && touches.size >= 2) {
        this.scene.pinch(pinch.from, spread() / pinch.dist);
        pinchedAt = performance.now();
      }
    };
    const touchUp = (e: PointerEvent) => {
      if (!touches.delete(e.pointerId)) return;
      if (pinch && touches.size < 2) {
        pinch = null;
        pinchedAt = performance.now();
        this.scene.pinchEnd();
      }
    };
    const surface = this.app.canvas;
    // Where the pointer is over the game (placing furniture: its preview follows it).
    const hover = (e: PointerEvent) => {
      const r = surface.getBoundingClientRect();
      this.hover = { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    window.addEventListener("pointermove", hover);
    this.disposers.push(() => window.removeEventListener("pointermove", hover));
    surface.addEventListener("pointerdown", touchDown);
    window.addEventListener("pointermove", touchMove);
    window.addEventListener("pointerup", touchUp);
    window.addEventListener("pointercancel", touchUp);
    // And on touch screens, zoom buttons too.
    const zoomPad = document.createElement("div");
    zoomPad.className = "zoom-pad";
    for (const [label, dir, name] of [["+", 1, "Zoom in"], ["−", -1, "Zoom out"]] as [string, number, string][]) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.setAttribute("aria-label", name);
      b.onclick = () => this.scene.zoomBy(dir);
      zoomPad.append(b);
    }
    document.body.append(zoomPad);
    this.disposers.push(() => {
      surface.removeEventListener("pointerdown", touchDown);
      window.removeEventListener("pointermove", touchMove);
      window.removeEventListener("pointerup", touchUp);
      window.removeEventListener("pointercancel", touchUp);
      zoomPad.remove();
    });

    const stage = this.app.stage;
    stage.eventMode = "static";
    // (It listens for the whole screen: nothing under it to look through at every move of the mouse.)
    stage.interactiveChildren = false;
    stage.hitArea = this.app.screen;
    const tap = (e: FederatedPointerEvent) => {
      if (this.place.watch) return;
      // Playing mini golf: the pointer aims (pull back, let go); it doesn't walk you.
      if (this.golf?.capturing) return;
      // A pinch isn't a tap.
      if (touches.size > 1 || performance.now() - pinchedAt < 350) return;
      // Out on the paintball field: the mouse aims and shoots, it doesn't walk.
      if (this.paintball?.capturing || this.arena?.capturing) return;
      // On your skateboard in the city (out on the streets, or about to be): a
      // tap on open ground is where to ride to, on the park's board (your deck,
      // your trail, your bearings); a tap on something (a door, someone, a
      // stall) is tapped on as ever, and any going up to it is ridden too.
      const sk = this.skate;
      const myBoard = this.zoneId === "city" && this.ui.rides.riding && this.ui.rides.ride === SKATEBOARD;
      if (sk && (sk.street || (!sk.capturing && myBoard))) {
        const spot = this.openGround(e.global.x, e.global.y);
        const self = this.self;
        if (spot && self) {
          if (Panel.dismissOnWorldTap()) return;
          this.boardGoal = null;
          if (this.following !== null) this.stopFollowing(true);
          // (Somewhere you can't stand, a tree, a wall, a hedge: as near it as you can get.)
          const raw = this.scene.screenToWorld(e.global.x, e.global.y);
          const clicked = Math.floor(raw.x / TILE) === spot.x && Math.floor(raw.y / TILE) === spot.y;
          const w = clicked ? raw : { x: spot.x * TILE + TILE / 2, y: spot.y * TILE + TILE / 2 };
          if (!sk.capturing) {
            const m = self.currentMotion;
            const rolling = m && this.socket ? speedAt(m, this.socket.clock.now()) : 0;
            const heading = Math.atan2(w.y - (self.pos.y * TILE + TILE - 4), w.x - (self.pos.x * TILE + TILE / 2));
            sk.startStreet(heading, (rolling / 10) * TILE, []);
          }
          if (sk.capturing) {
            sk.steerTo(w.x, w.y);
            this.boardDest = { x: Math.floor(w.x / TILE), y: Math.floor(w.y / TILE) };
            return;
          }
        }
        // (Something to tap on, a door, someone, a stall: tapped on as ever, at
        // once, wherever you are; any walking up to it is ridden, on the board.)
      }
      if (this.skate?.capturing && !this.skate.street) {
        if (this.trainerOnBoard(e.global.x, e.global.y)) return;
        const t = this.scene.screenToTile(e.global.x, e.global.y);
        const van = this.scene.map.objects.find((o) => (o.kind === "sk_shop" || o.kind === "sk_shop_back") && t.x >= o.x && t.x < o.x + o.w && t.y >= o.y - 2 && t.y < o.y + o.h);
        if (van) {
          this.skate.stop();
          this.openSkateShop(van);
        }
        return;
      }
      // A menu or shop open: a tap on the world closes it, and that's all.
      if (Panel.dismissOnWorldTap()) return;
      // Tapping anywhere else puts the lure back in the bag: its menu and highlight go.
      this.closeLureMenu();
      // Your fish flopping on the bank: hit it.
      const { x: wx, y: wy } = this.scene.screenToWorld(e.global.x, e.global.y);
      this.lastTapWorld = { x: wx, y: wy };
      if (this.flops.hits(this.selfId, wx, wy)) {
        this.socket?.send({ t: "FishHit" });
        return;
      }
      if (this.flops.hits(petFlop(this.selfId), wx, wy)) {
        this.socket?.send({ t: "PetFishHit" });
        return;
      }
      // Catching a fish (reeling in, or your catch flopping on the bank): a
      // tap that misses doesn't walk you off, which would end the fishing.
      if (this.flops.has(this.selfId) || this.flops.has(petFlop(this.selfId)) || this.ui.reel.active || this.ui.net.active) return;
      // A bug or a mushroom: creep up on it.
      if (this.tapNature(wx, wy)) return;
      const t = this.scene.screenToTile(e.global.x, e.global.y);
      if (this.tapBall(e.global.x, e.global.y)) return;
      if (this.tapPet(e.global.x, e.global.y)) return;
      if (this.tapCat(e.global.x, e.global.y)) return;
      if (this.tapCaretaker(e.global.x, e.global.y)) return;
      if (this.tapTrainer(e.global.x, e.global.y)) return;
      if (this.tapClerk(e.global.x, e.global.y)) return;
      if (this.tapScooby(e.global.x, e.global.y)) return;
      if (this.tapFrancy(e.global.x, e.global.y)) return;
      if (this.tapAvatar(e.global.x, e.global.y)) return;
      // In a rowboat, a tap is where to row (rowTo finds the water by it).
      if (this.boat) return this.moveTo(t, true);
      // Taking your own steps ends following someone.
      if (this.following !== null) this.stopFollowing(true);
      if (this.tapGift(t)) return;
      this.tapPoint = { x: e.global.x, y: e.global.y };
      if (this.tapCollect(t)) return;
      const id = this.furniture.idAt(t);
      const seat = this.furniture.seats.get(id);
      if (seat) return this.sitAt(seat.id);
      const table = this.furniture.tables.get(id);
      if (table) return this.watchTable(table.id);
      // Someone already there: stand beside them instead, on the free side nearest us.
      const spot = nearestWalkable(this.scene.map, t.x, t.y, 2);
      const target = spot && this.occupied(spot) ? (this.besideOf(spot) ?? spot) : spot;
      // Fishing: with a fish on the line, the ground isn't what you meant; a tap
      // right beside you is a slip; further off, you mean to go: rod away, off
      // you walk (never staying put now to jump there later).
      const me = this.self;
      if (me && me.state === FISHING && target) {
        if (this.ui.reel.active || this.flops.has(this.selfId)) return;
        if (cheb(me.destination, target) <= 1) return;
        this.ui.reel.stop();
        me.setState(0, me.destination, true);
        this.props.reelIn(this.selfId);
      }
      // Tapping twice, or tile after tile in quick succession: sprint there.
      const wall = performance.now();
      if (wall - this.lastTapAt < SPRINT_ASK_MS) this.askSprint();
      this.lastTapAt = wall;
      if (target) this.moveTo(target, true);
    };
    stage.on("pointertap", tap);

    this.disposers.push(() => stage.off("pointertap", tap));

    const down = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (this.jam?.open) this.jam.hide();
        else if (!Panel.closeCurrent()) this.ui.place.hide();
        return;
      }
      if (isTyping(e)) return;
      // The salvage game has the keys (A D / arrows steer, Space / W / Enter hold): no walking off.
      if (this.ui.salvage.open || this.ui.scuba.open) return;
      if (e.key === "Enter") {
        e.preventDefault();
        this.hud.focusChat();
        return;
      }
      if (/^[1-8]$/.test(e.key)) {
        this.emote(Number(e.key));
        return;
      }
      if (e.code === "KeyR" && this.ui.place.item && !isTyping(e)) this.ui.place.turn(1);
      if (KEY_DIRS[e.code]) {
        e.preventDefault();
        // The same way twice in quick succession: sprint.
        if (!e.repeat) {
          const d = KEY_DIRS[e.code];
          const way = `${d.x},${d.y}`;
          const wall = performance.now();
          if (wall - (this.keyPressAt[way] ?? -Infinity) < SPRINT_ASK_MS) {
            this.askSprint();
            this.lastKeyDir = ""; // re-plan the walk at once, at a run
          }
          this.keyPressAt[way] = wall;
        }
        this.keys.add(e.code);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (this.keys.delete(e.code)) this.keyUpAt = performance.now();
    };
    const blur = () => this.keys.clear();
    const resize = () => this.scene.resize();
    // The mouse wheel zooms, in fine (quarter) steps (a trackpad's many
    // small scrolls add up to one). Watching the arena from the stands, it
    // may go a little closer still.
    let wheel = 0;
    const zoom = (e: WheelEvent) => {
      e.preventDefault();
      wheel += e.deltaY;
      if (Math.abs(wheel) < 30) return;
      // Placing something, the wheel turns it.
      if (this.ui.place.item) {
        this.ui.place.turn(wheel < 0 ? 1 : -1);
        wheel = 0;
        return;
      }
      const watching = !!this.arena?.watchingNow || !!this.paintball?.spectatingNow;
      this.scene.zoomFine(wheel < 0 ? 1 : -1, watching, !watching);
      wheel = 0;
    };
    const canvas = this.app.canvas;
    canvas.addEventListener("wheel", zoom, { passive: false });
    this.disposers.push(() => canvas.removeEventListener("wheel", zoom));
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    window.addEventListener("resize", resize);
    this.disposers.push(() => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      window.removeEventListener("resize", resize);
    });
  }

  // ---- people & gifts ---------------------------------------------------------

  /** A placed piece tapped: use it (turn it on, feed the tank…), or pick it up. */
  private furnitureMenu(t: TileXY, item: number, tapped: TileXY = t) {
    const ui = this.ui;
    const key = ui.eco.items.get(item)?.key ?? "";
    // (What's out in a yard is dug up with the shovel.)
    const mine = this.isOwnHome || this.zoneId === "clubroom";
    const actions: [string, () => void][] = [];
    let note = "";
    const walkUp = () => {
      const self = this.self;
      if (self && cheb(this.standing ?? self.destination, t) > 2) {
        const spot = nearestWalkable(this.scene.map, t.x, t.y + 1, 2);
        if (spot) this.moveTo(spot, true);
      }
    };
    const seat = this.furniture.seats.get(this.furniture.idAt(tapped));
    if (seat) actions.push(["🪑 Sit down", () => this.sitAt(seat.id)]);
    // Things you can use: the games, the drone, what's growing.
    if ((key === "laptop" || key === "arcade_cabinet") && this.arcade) {
      const arcade = this.arcade;
      const games = this.scene.map.objects.filter((o) => o.kind === "arcade_cabinet");
      actions.push(["🕹️ Play a game", () => this.near(ui.menu, t, 6).showWith("🕹️ Games", "The arcade's cabinets, right here.", games.map((g, i) => [g.label ?? "Arcade", () => this.near(arcade, t, 6).openCab(i)]))]);
    }
    if (key === "laptop" && this.isOwnHome) actions.push(["🚁 Drone delivery", () => this.near(ui.drone, t, 6).show()]);
    // A pool table: 8-ball, with whoever's here (or the bot).
    if (key === "pool_table" && this.pool) {
      const pool = this.pool;
      const front = { x: t.x + 1, y: t.y + 2 };
      actions.push(["🎱 Play pool", () => {
        const self = this.self;
        if (self && cheb(this.standing ?? self.destination, front) > 2) {
          const spot = nearestWalkable(this.scene.map, front.x, front.y, 2);
          if (spot) this.moveTo(spot, true);
        }
        this.near(pool, front, 7).show();
      }]);
    }
    // (Out in the city a lawn chair is anyone's to sit on; whoever set it up folds it away.)
    if (key === "lawn_chair" && this.zoneId === "city") actions.push(["🪑 Fold it up", () => this.socket?.send({ t: "Pickup", x: t.x, y: t.y })]);
    if (key === "planter_pot" && this.isOwnHome) {
      const growing = this.props.plotAt(t.x, t.y);
      note = growing ? `${ui.eco.name(growing.plant)}${ui.eco.items.get(this.props.objectAt(t.x, t.y - 1) ?? 0)?.key === "uv_light" ? " · ☀️ under a UV light" : ""}` : "Plant any seed here. Put a UV light on the tile above and it grows much faster.";
      actions.push([growing ? "🌱 Tend it" : "🌱 Plant something", () => this.near(ui.plot, t, 4).showFor(t.x, t.y, growing)]);
    }
    // The mini fridge: fish keep in it (a week out of it, they go off).
    if (key === "mini_fridge" && this.isOwnHome) actions.push(["🧊 Open the fridge", () => (walkUp(), this.near(ui.fridge, t, 4), void ui.fridge.openUp())]);
    // A TV: the arena's fights or the paintball yard's matches, live (watched from here, unseen).
    if (key === "retro_tv") {
      actions.push(["📺 Watch the arena", () => this.events.onWatch(this.place.owner, false, 0)]);
      actions.push(["📺 Watch paintball", () => this.events.onWatch(this.place.owner, false, 1)]);
    }
    if (TOGGLES.has(key)) {
      const on = this.props.isOn(t.x, t.y);
      actions.push([on ? "🔌 Turn it off" : "✨ Turn it on", () => (walkUp(), this.socket?.send({ t: "UseObject", x: t.x, y: t.y }))]);
    }
    const holds = TANKS[key];
    if (key === "display_shelf") {
      const inside = this.props.tankAt(t.x, t.y);
      note = inside.length ? `On show: ${inside.map((f) => ui.eco.name(f)).join(", ")}` : `Empty: it shows ${holds} things.`;
      if (this.isOwnHome && inside.length < holds) {
        actions.push(["🏺 Display something…", () => {
          const things = [...ui.eco.items.values()].filter((i) => ui.eco.qty(i.id) > 0 && i.kind !== "currency" && i.kind !== "ticket" && !i.meta.account_bound).sort((a, b) => (b.rarity ?? 0) - (a.rarity ?? 0)).slice(0, 24);
          if (!things.length) return this.hud.toast("Your bag is empty.", 3000);
          this.near(ui.menu, t).showWith("🏺 What goes on show?", "It leaves your bag while it's up here.", things.map((f) => [`${f.name} (${ui.eco.qty(f.id)})`, () => this.socket?.send({ t: "TankPut", x: t.x, y: t.y, fish: f.id })]));
        }]);
      }
      if (this.isOwnHome && inside.length) {
        actions.push(["🫴 Take something back…", () => {
          this.near(ui.menu, t).showWith("🫴 Which one?", "Back into your bag.", inside.map((f, i) => [ui.eco.name(f), () => this.socket?.send({ t: "TankTake", x: t.x, y: t.y, index: i })]));
        }]);
      }
    } else if (holds) {
      const inside = this.props.tankAt(t.x, t.y);
      note = inside.length ? `${inside.length} of ${holds} fish: ${inside.map((f) => ui.eco.name(f)).join(", ")}` : `Empty: it holds ${holds} fish.`;
      if (inside.length && this.props.hungry(t.x, t.y)) note += " They look sluggish: they haven't eaten in days.";
      if (this.isOwnHome && inside.length) {
        // (Fish food is free: there's always a pinch to hand.)
        actions.push(["🍤 Feed them", () => {
          walkUp();
          this.socket?.send({ t: "TankFeed", x: t.x, y: t.y });
          this.hud.toast("🍤 The fish dart up for it!", 2500);
        }]);
      }
      if (this.isOwnHome && inside.length < holds) {
        actions.push(["🐟 Put a fish in…", () => {
          // Your fish, rarest first (one of each).
          const fish = ui.eco.ofKind("fish").filter((f) => ui.eco.qty(f.id) > 0).sort((a, b) => (b.rarity ?? 0) - (a.rarity ?? 0)).slice(0, 8);
          if (!fish.length) return this.hud.toast("🎣 No fish in your bag: go catch some!", 3000);
          this.near(ui.menu, t).showWith("🐟 Which fish?", "It swims about in the tank (take it out any time).", fish.map((f) => [`${f.name} (${ui.eco.qty(f.id)})`, () => this.socket?.send({ t: "TankPut", x: t.x, y: t.y, fish: f.id })]));
        }]);
      }
      if (this.isOwnHome && inside.length) {
        actions.push(["🫴 Take a fish out…", () => {
          this.near(ui.menu, t).showWith("🫴 Which one?", "Back into your bag.", inside.map((f, i) => [ui.eco.name(f), () => this.socket?.send({ t: "TankTake", x: t.x, y: t.y, index: i })]));
        }]);
      }
    }
    if (PET_SPOTS.has(key)) {
      const pet = ui.pets.mine;
      note = this.isOwnHome && pet ? `💤 ${pet.name}'s favourite spot: they nap and eat here.` : "For a pet: yours naps on it, or eats from it, when they're home.";
      if (this.isOwnHome && pet) actions.push([`🐾 Look after ${pet.name}`, () => this.near(ui.petPanel, t, 8).show()]);
    }
    if (mine) actions.push(["Pick up", () => this.socket?.send({ t: "Pickup", x: t.x, y: t.y })]);
    if (!actions.length) return;
    // Over to it (from across the room, the menu would close at once: it
    // stays only near what it's for).
    walkUp();
    this.near(ui.menu, t, 6).showWith(ui.eco.name(item), note, actions);
  }

  /** A word on screen, from outside the game. */
  say(text: string) {
    this.hud.toast(text, 4000);
  }

  /** Shows a room's wallpaper and flooring. */
  private applyLook(l: Look) {
    const pattern = (id: number, fallback: string) => (this.ui.eco.items.get(id)?.meta as { pattern?: string } | undefined)?.pattern ?? fallback;
    const color = (c: number, fallback: string) => (c < 0 ? fallback : `#${c.toString(16).padStart(6, "0")}`);
    setRoomSkin({ wall: pattern(l.wall, PLAIN_SKIN.wall), wallColor: color(l.wall_color, PLAIN_SKIN.wallColor), floor: pattern(l.floor, PLAIN_SKIN.floor), floorColor: color(l.floor_color, PLAIN_SKIN.floorColor) });
    this.scene.repaint();
  }

  private get isOwnHome(): boolean {
    return this.zoneId === "home" && this.place.owner === this.ui.social.selfId;
  }

  /** Tapping another avatar: befriend, message or block them. */
  private tapAvatar(sx: number, sy: number): boolean {
    for (const a of this.avatars.values()) {
      if (a.info.id === this.selfId) continue;
      const b = this.scene.screenBounds(a.sprite);
      if (sx < b.minX || sx > b.maxX || sy < b.minY || sy > b.maxY) continue;
      const social = this.ui.social;
      const name = a.info.name;
      const friend = social.friendByName(name);
      const say = (p: Promise<string | void>) => p.then((t) => t && this.hud.toast(t)).catch((e) => this.hud.toast(e?.message ?? "That didn't work."));
      const actions: [string, () => void][] = friend
        ? [["Message", () => this.ui.friends.chatWith(friend)]]
        : [["Add friend", () => void say(social.request(name))]];
      const them = a.info.id;
      // Reading something: see what, and open the same book.
      if (a.reading) actions.unshift(["📖 What are they reading?", () => this.ui.bookCard.showBook(a.reading, null)]);
      // Our rowboat has a free seat: ask them aboard.
      if (this.boat?.captain === this.selfId && this.boat.seats.length < BOAT_SEATS && !isBoat(a.info.vehicle ?? 0)) {
        actions.unshift([
          "🚣 Invite aboard",
          () => {
            this.socket?.send({ t: "Offer", to: them, kind: BOAT });
            this.hud.toast(`🚣 You invited ${name} aboard…`, 3000);
          },
        ]);
      }
      if (this.following === them) actions.unshift(["👣 Stop following", () => this.stopFollowing(true)]);
      else actions.unshift([friend ? "👣 Follow" : "👣 Ask to follow", () => this.askToFollow(them, name, !!friend)]);
      // Trade with them (or just give them something), face to face. (Not the town's bots.)
      if (!isBotName(name)) actions.push(["🤝 Trade", () => void this.ui.trade.start(name)]);
      for (const [kind, t] of Object.entries(TOGETHER)) {
        // (A golf 1v1: only with you both there at the course.)
        if (Number(kind) === GOLF) {
          const me = this.self;
          if (!this.golf || !me || this.golf.inDuel || !this.golf.onCourse(me.pos.x, me.pos.y) || !this.golf.onCourse(a.pos.x, a.pos.y)) continue;
        }
        // (Pet games: only with both your pets out on a walk.)
        if ((Number(kind) === PET_DUO || Number(kind) === PET_BOUNCE) && (!a.info.pet || !this.self?.info.pet)) continue;
        actions.push([`${t.icon} ${t.offer}`, () => this.offer(a.info.id, Number(kind), name)]);
      }
      actions.push(["Report", () => this.ui.report.openFor(name)]);
      actions.push(["Block", () => confirm(`Block ${name}? You won't see their chat, and they can't contact you.`) && void say(social.block(name).then(() => (this.ui.lounge.block(name), `Blocked ${name}.`)))]);
      this.near(this.ui.menu, this.self?.destination ?? { x: 0, y: 0 }, 6).showWith(name, friend ? (friend.level >= 2 ? "Close friend" : "Friend") : "", actions);
      return true;
    }
    return false;
  }

  private gifts = new Map<string, { sprite: Sprite; tile: TileXY; id: string; card: number; note: string; from: string }>();

  /** Gifts waiting on your doorstep (spec §8.1). */
  private async loadGifts() {
    const gifts = await this.ui.social.gifts().catch(() => []);
    for (const g of this.gifts.values()) g.sprite.destroy();
    this.gifts.clear();
    gifts.slice(0, DOORSTEP.length).forEach((g, i) => {
      const tile = DOORSTEP[i];
      const sprite = new Sprite(g.wrap ? wrappedTexture(g.wrap) : giftBoxTexture());
      sprite.anchor.set(0.5, 1);
      sprite.position.set(tile.x * TILE + TILE / 2, tile.y * TILE + TILE - 2);
      sprite.zIndex = tile.y * TILE + TILE - 2;
      this.scene.sorted.addChild(sprite);
      this.gifts.set(`${tile.x},${tile.y}`, { sprite, tile, id: g.id, card: g.card, note: g.note, from: g.from_name });
    });
    if (gifts.length) this.hud.toast(`${gifts.length === 1 ? "A gift is" : `${gifts.length} gifts are`} waiting on your doorstep 🎁`, 4000);
  }

  private tapGift(t: TileXY): boolean {
    const g = this.gifts.get(`${t.x},${t.y}`);
    if (!g) return false;
    this.ui.social
      .openGift(g.id)
      .then((r) => {
        const [item, qty] = r.applied.added[0] ?? [0, 0];
        this.hud.toast(`🎁 ${qty} ${this.ui.eco.name(item)} from ${r.from_name}`, 4000);
        // A card with it: read it.
        const card = CARDS[g.card];
        if (card || g.note) {
          const title = card ? `${card.icon} ${card.title} from ${g.from}` : `A note from ${g.from}`;
          this.near(this.ui.menu, g.tile, 6).showWith(title, g.note ? `“${g.note}”` : "No words needed.", []);
        }
        return this.ui.eco.load();
      })
      .catch((e) => this.hud.toast(e?.message ?? "That didn't work."))
      .finally(() => void this.loadGifts());
    return true;
  }

  // ---- collecting: fishing, gardens, market, homes ---------------------------

  /** Handles taps on M3 things; returns true if the tap was used. */
  /**
   * Whether the last tap landed on the fountain itself (its basin or the
   * pedestal, as drawn), not just near it: it opens a panel, so a tap beside
   * it walks you instead.
   */
  private onFountain(o: MapObject): boolean {
    const p = this.lastTapWorld;
    if (!p) return false;
    const cx = (o.x + o.w / 2) * TILE;
    // The basin, as art.ts draws it (rim and wall), and the pedestal above.
    const cy = o.y * TILE + (o.h * TILE) / 2 - 4 + 3;
    const rx = (o.w * TILE) / 2 - 4;
    const ry = rx * 0.72 + 5;
    const inBasin = ((p.x - cx) / rx) ** 2 + ((p.y - cy) / ry) ** 2 <= 1;
    const inPedestal = Math.abs(p.x - cx) < 13 && p.y > cy - 66 && p.y <= cy;
    return inBasin || inPedestal;
  }

  private tapCollect(t: TileXY): boolean {
    const map = this.scene.map;
    const self = this.self;
    if (!self) return false;
    const ui = this.ui;
    if (ui.place.digging) {
      const at = this.props.pondAt(t.x, t.y) ?? t;
      if (!this.props.objectAt(at.x, at.y) || !this.inMyYard(at)) this.hud.toast("🪏 Nothing of yours to dig up there.", 2500);
      else this.socket?.send({ t: "Pickup", x: at.x, y: at.y });
      return true;
    }
    if (ui.place.item) {
      // (Where it can't go, say why instead of trying.)
      const key = ui.place.item.key;
      const p = this.tapPoint ? this.scene.screenToWorld(this.tapPoint.x, this.tapPoint.y) : { x: t.x * TILE + TILE / 2, y: t.y * TILE + TILE / 2 };
      const spot = this.props.spotFor(p.x, p.y, key, ui.place.rot);
      if (!this.props.placeCheck(spot.x, spot.y, key, spot.rot).ok) {
        this.hud.toast(this.zoneId === "city" || key === "round_pond" ? "🏡 That goes in your own front yard (a pond needs 2×2 free tiles)." : WALLS.has(key) ? "🖼 Hang it on a wall: turn it to face the room." : "There's no room there.", 2500);
        return true;
      }
      this.socket?.send({ t: "Place", item: ui.place.item.id, x: spot.x, y: spot.y, rot: spot.rot });
      ui.place.hide();
      this.props.hideGhost();
      return true;
    }
    // (What's on a table is what you tap.)
    const parcel = this.drones?.at(t);
    if (parcel) {
      if (cheb(this.standing ?? self.destination, t) > 2) {
        this.moveTo(t, true);
        this.hud.toast("📦 Walk up and tap the parcel to pick it up.", 2500);
        return true;
      }
      this.drones!.claim(parcel)
        .then(() => (sfx.highFive(0.5), this.hud.toast(`📦 ${parcel.qty} × ${ui.eco.name(parcel.item)}: into your bag!`, 3500)))
        .catch(() => this.hud.toast("That parcel can't be picked up yet.", 2500));
      return true;
    }
    // (A pool table: any of its tiles is it, at its top left.)
    const poolAt = this.props.poolAt(t.x, t.y);
    if (poolAt) t = poolAt;
    // (A double sofa: either half is it; each half's a seat of its own.)
    const tapped = t;
    const wideAt = this.props.wideAt(t.x, t.y);
    if (wideAt) t = wideAt;
    const placed = this.props.topAt(t.x, t.y) ?? this.props.objectAt(t.x, t.y);
    // A house's yard stand, when there's something on it (or it's yours).
    const stand = map.objects.find((o) => o.kind === "yard_stand" && t.x >= o.x && t.x < o.x + o.w && t.y >= o.y - 1 && t.y <= o.y);
    const yard = stand?.label ? this.yardStands?.yardAt(stand.label) : null;
    if (stand?.label && yard && (yard.goods.length || yard.mine)) {
      if (cheb(this.standing ?? self.destination, { x: stand.x, y: stand.y }) > 2) {
        const spot = nearestWalkable(map, stand.x, stand.y + 1, 2);
        if (spot) this.moveTo(spot, true);
      }
      this.near(ui.yard, stand, 4).openFor(stand.label);
      return true;
    }
    // A garden pond's plain water, to fish, whoever's it is.
    const pond = this.props.pondAt(t.x, t.y);
    // (A rug's walked on: its menu is for when you're standing on it.)
    const onRug = !pond && placed !== null && WALK_OVER.has(ui.eco.items.get(placed)?.key ?? "") && cheb(this.standing ?? self.destination, t) > 0;
    if (placed && !pond && !onRug && (this.zoneId === "home" || this.zoneId === "clubroom" || this.zoneId === "city")) {
      this.furnitureMenu(t, placed, tapped);
      return true;
    }
    const tree = this.grove?.at(t);
    if (tree) {
      const f = tree.founder;
      this.hud.toast(f ? `🌳 ${f.name}'s ${STAGES[f.stage]} · Founder #${f.no} · planted ${new Date(f.planted_at * 1000).toLocaleDateString()}` : "🌱 A spot waiting for a founder's seedling. Ask the Caretaker.", 5000);
      return true;
    }
    // Map objects: the drawn art reaches a couple of tiles above the footprint.
    // (Not the arena's ring: you walk about inside it; its sign is what you tap.)
    // (Not on a tap at the sky: that's only clamped to the far ground, not on anything there.)
    const sky = !!this.tapPoint && this.scene.inSky(this.tapPoint.x, this.tapPoint.y);
    const obj = sky ? undefined : map.objects.find((o) => !MARKERS.has(o.kind) && o.kind !== "arena" && t.x >= o.x && t.x < o.x + o.w && t.y >= o.y - (LOW_REACH.has(o.kind) ? 1 : 2) && t.y < o.y + o.h && (o.kind !== "fountain" || this.onFountain(o)));
    if (obj?.kind === "leaderboard") {
      if (cheb(this.standing ?? self.destination, { x: obj.x, y: obj.y }) > 3) {
        const spot = nearestWalkable(map, obj.x, obj.y + 1, 2);
        if (spot) this.moveTo(spot, true);
      }
      this.near(ui.leaders, obj, 6).openOn(leaderKind(obj.label ?? ""));
      return true;
    }
    if (obj?.kind === "market_cart") {
      const spot = this.furniture.approach({ x: obj.x, y: obj.y + 1 }, self.destination) ?? { x: obj.x, y: obj.y + 1 };
      if (cheb(this.standing ?? self.destination, { x: obj.x, y: obj.y }) > 3) this.moveTo(spot, true);
      this.near(ui.market, obj).show();
      return true;
    }
    if (obj && (obj.kind === "town_hall" || obj.kind === "story_board")) {
      if (cheb(this.standing ?? self.destination, { x: obj.x, y: obj.y }) > 3) {
        const spot = nearestWalkable(map, obj.x + Math.floor(obj.w / 2), obj.y + obj.h, 2);
        if (spot) this.moveTo(spot, true);
      }
      const at = { x: obj.x + Math.floor(obj.w / 2), y: obj.y + obj.h };
      if (obj.kind === "town_hall") void this.near(ui.townhall, at, 8).openAt({ kind: "list" });
      else this.near(ui.story, at).show();
      return true;
    }
    // The boat hire on the Lake (and the boats tied up by the pier).
    if (obj && (obj.kind === "boat_hire" || obj.kind === "boat_moored")) {
      const front = obj.kind === "boat_hire" ? { x: obj.x + 1, y: obj.y + obj.h } : (spot(map, "boat_dock") ?? { x: obj.x, y: obj.y });
      if (cheb(this.standing ?? self.destination, front) > 3) {
        const at = nearestWalkable(map, front.x, front.y, 2);
        if (at) this.moveTo(at, true);
      }
      this.boatMenu(front);
      return true;
    }
    if (obj && (obj.kind === "lantern_stand" || obj.kind === "bottles" || obj.kind === "campfire")) {
      if (cheb(this.standing ?? self.destination, { x: obj.x, y: obj.y }) > 2) {
        const spot = nearestWalkable(map, obj.x, obj.y + 1, 2);
        if (spot) this.moveTo(spot, true);
      }
      if (obj.kind === "lantern_stand") this.near(ui.wish, obj).show();
      else if (obj.kind === "bottles") this.near(ui.bottles, obj).show();
      else this.hud.toast("🔥 Sit on a log to join the circle. There's always something to talk about.", 4500);
      return true;
    }
    if (obj && (obj.kind === "tailor" || obj.kind === "wardrobe")) {
      if (cheb(this.standing ?? self.destination, { x: obj.x, y: obj.y }) > 2) {
        const spot = nearestWalkable(map, obj.x + Math.floor(obj.w / 2), obj.y + obj.h, 2);
        if (spot) this.moveTo(spot, true);
      }
      this.near(ui.wardrobe, { x: obj.x + Math.floor(obj.w / 2), y: obj.y + obj.h }).openAs(obj.label ?? "Changing room");
      return true;
    }
    // The bar: in through the door; inside, the counter, the pool table, the fire.
    if (obj?.kind === "bar") {
      this.enter({ x: obj.x + Math.floor(obj.w / 2), y: obj.y + obj.h }, "bar");
      return true;
    }
    if (obj?.kind === "bar_exit") {
      this.goTo("city");
      return true;
    }
    if (obj?.kind === "menu_board") {
      this.hud.toast("☕ Today: flat white · mint tea · strawberry cake · croissants · and the voice is open, so say hello!", 5000);
      return true;
    }
    if (obj && (obj.kind === "bar_counter" || obj.kind === "bottle_shelf")) {
      this.clerk?.chat();
      const counter = map.objects.find((o) => o.kind === "bar_counter");
      if (counter) this.openBar(counter);
      return true;
    }
    if (obj?.kind === "pool_table" && this.pool) {
      const front = { x: obj.x + Math.floor(obj.w / 2), y: obj.y + obj.h };
      if (cheb(this.standing ?? self.destination, front) > 3) {
        const spot = nearestWalkable(map, front.x, front.y, 2);
        if (spot) this.moveTo(spot, true);
      }
      this.near(this.pool, front, 7).show();
      return true;
    }
    // The arcade: in through the doors; inside, the cabinets and the prizes.
    if (obj?.kind === "arcade_hall") {
      this.enter({ x: obj.x + Math.floor(obj.w / 2), y: obj.y + obj.h }, "arcade");
      return true;
    }
    // The arena's sign by the gate: fight the bot, fight a player, or watch.
    // Caesar (or his guard, or the grand entrance): walk up to him, and his games.
    if ((obj?.kind === "arena_court" || obj?.kind === "arena_gate") && this.arena) {
      const front = spot(map, "caesar") ?? { x: obj.x + Math.floor(obj.w / 2), y: obj.y + obj.h };
      if (cheb(this.standing ?? self.destination, front) > 2) this.moveTo(nearestWalkable(map, front.x, front.y, 2) ?? front, true);
      this.arena.openSign();
      return true;
    }
    if (obj?.kind === "arena_sign" && this.arena) {
      const front = { x: obj.x, y: obj.y + obj.h };
      if (cheb(this.standing ?? self.destination, front) > 3) {
        const spot = nearestWalkable(map, front.x, front.y, 2);
        if (spot) this.moveTo(spot, true);
      }
      this.arena.openSign();
      return true;
    }
    // The skatepark's van: Dusty says hello, and you build your board.
    if ((obj?.kind === "sk_shop" || obj?.kind === "sk_shop_back") && this.skateShop) {
      this.openSkateShop(obj);
      return true;
    }
    // The skatepark's board by its gate: get on a board (free skate, a run, a line), and today's best.
    if (obj?.kind === "sk_board" && this.skate) {
      const front = { x: obj.x + 1, y: obj.y + obj.h };
      if (!(this.skate.capturing && !this.skate.street) && cheb(this.standing ?? self.destination, front) > 2) {
        const at = nearestWalkable(map, front.x, front.y, 2);
        if (at) this.moveTo(at, true);
      }
      this.near(this.skate.boardPanel, front, 8).show();
      return true;
    }
    // The Splat Yard: in to the paintball; out again (not mid-match).
    if (obj?.kind === "paintball_hall") {
      this.enter({ x: obj.x + Math.floor(obj.w / 2), y: obj.y + obj.h }, "paintball");
      return true;
    }
    if (obj?.kind === "pb_exit") {
      if (this.paintball?.capturing) {
        this.hud.toast("🎯 You're mid-match! Leave it from the lobby first.", 3000);
        return true;
      }
      this.goTo("city");
      return true;
    }
    if (obj?.kind === "pb_desk" || obj?.kind === "pb_field") {
      this.hud.toast("🎯 Pick a team in the Splat Yard panel, then hit Play!", 2500);
      return true;
    }
    // The bowling alley: in through the doors; inside, the lanes and the shoe counter.
    if (obj?.kind === "bowling_alley") {
      this.enter({ x: obj.x + Math.floor(obj.w / 2), y: obj.y + obj.h }, "bowling");
      return true;
    }
    if (obj?.kind === "bowling_exit") {
      if (this.bowlingNow()) {
        this.hud.toast("🎳 Finish (or leave) your game first: tap your lane and press 'Leave game'.", 3000);
        return true;
      }
      this.goTo("city");
      return true;
    }
    if (obj?.kind === "bowling_lane" && this.bowling) {
      const lane = map.objects.filter((o) => o.kind === "bowling_lane").indexOf(obj);
      // Step up to the foot of the lane.
      const foot = { x: obj.x + Math.floor(obj.w / 2), y: obj.y + obj.h };
      if (cheb(this.standing ?? self.destination, foot) > 1) {
        const spot = nearestWalkable(map, foot.x, foot.y, 2);
        if (spot) this.moveTo(spot, true);
      }
      this.near(this.bowling, foot, 5).openLane(lane, obj.label ?? `Lane ${lane + 1}`);
      return true;
    }
    if (obj && (obj.kind === "shoe_counter" || obj.kind === "shoe_rack")) {
      const counter = map.objects.find((o) => o.kind === "shoe_counter") ?? obj;
      const front = { x: counter.x + Math.floor(counter.w / 2), y: counter.y + counter.h };
      if (cheb(this.standing ?? self.destination, front) > 2) {
        const spot = nearestWalkable(map, front.x, front.y, 2);
        if (spot) this.moveTo(spot, true);
      }
      this.clerk?.chat();
      this.near(ui.menu, front, 5).showWith("Shoe rental 👟", "Commons Lanes", [
        [
          "👟 Rent some bowling shoes",
          () => {
            this.clerk?.say(this.rentedShoes ? "Those still fit? Good, good." : "Here you go, size 'just right'. Have fun out there!");
            this.rentedShoes = true;
            this.hud.toast("👟 Bowling shoes on! Tap a lane to bowl.", 3000);
          },
        ],
        ["🎳 Which lane's free?", () => this.clerk?.say(this.freeLaneHint())],
      ]);
      return true;
    }
    if (obj && this.tapLibrary(obj)) return true;
    if (obj && this.tapClubs(obj)) return true;
    if (obj?.kind === "arcade_exit") {
      this.goTo("city");
      return true;
    }
    if (obj?.kind === "dance_floor" && this.arcade && this.dance) {
      this.moveTo({ x: t.x, y: t.y }, true);
      this.near(this.arcade, t, 5).openCab(this.dance.cab);
      return true;
    }
    if (obj && CABINET_KINDS.includes(obj.kind) && this.arcade) {
      const cab = map.objects.filter((o) => CABINET_KINDS.includes(o.kind)).indexOf(obj);
      // Cabinets are played from the front; the pinball machine from its left end.
      const front = obj.kind === "pinball" ? { x: obj.x - 1, y: obj.y + Math.floor(obj.h / 2) } : { x: obj.x + Math.floor(obj.w / 2), y: obj.y + obj.h };
      if (cheb(this.standing ?? self.destination, front) > 1) {
        const spot = nearestWalkable(map, front.x, front.y, 2);
        if (spot) this.moveTo(spot, true);
      }
      this.near(this.arcade, front, 5).openCab(cab);
      return true;
    }
    if (obj?.kind === "prize_counter" && this.prizes) {
      this.clerk?.chat();
      const front = { x: obj.x + Math.floor(obj.w / 2), y: obj.y + obj.h };
      if (cheb(this.standing ?? self.destination, front) > 3) {
        const spot = nearestWalkable(map, front.x, front.y, 2);
        if (spot) this.moveTo(spot, true);
      }
      this.near(this.prizes, front, 6).show();
      return true;
    }
    if (obj?.kind === "claw_machine") {
      const lines = ["🧸 The claw grabs a plushie… and drops it. So close!", "🧸 The claw wobbles over the duck… nope.", "🧸 Almost had the frog that time."];
      this.hud.toast(lines[Math.floor(Math.random() * lines.length)], 3000);
      return true;
    }
    if (obj?.kind === "fireplace") {
      this.hud.toast("🔥 The fire crackles. It's warm and smells of pine.", 3500);
      return true;
    }
    if (obj?.kind === "founders_stone") {
      if (cheb(this.standing ?? self.destination, { x: obj.x, y: obj.y }) > 3) {
        const spot = nearestWalkable(map, obj.x + 1, obj.y + 1, 2);
        if (spot) this.moveTo(spot, true);
      }
      this.near(ui.founders, obj).show();
      return true;
    }
    if (obj && obj.kind === "signpost") {
      this.hud.toast(`🪧 ${obj.label ?? ""}`, 6000);
      return true;
    }
    // The heart of the hedge maze: a mossy stair under the sundial, down to today's labyrinth.
    if (obj?.kind === "maze_heart") {
      if (cheb(this.standing ?? self.destination, { x: obj.x, y: obj.y }) > 2) {
        this.hud.toast("🌿 Find your way to the heart of the maze: there's something under the sundial.", 3500);
        return true;
      }
      this.discover("maze_heart", DISCOVERIES.maze_heart);
      this.hud.toast("🕯️ A mossy stair winds down under the sundial, into today's labyrinth…", 2500);
      this.goTo("labyrinth");
      return true;
    }
    // In the labyrinth: the stair back up, and the Glowroot (stepped into, not tapped).
    if (obj?.kind === "lab_exit") {
      this.goTo("city");
      return true;
    }
    if (obj?.kind === "lab_heart") {
      this.hud.toast("🌟 The Glowroot. Step into its light to go back up.", 3000);
      if (cheb(this.standing ?? self.destination, { x: obj.x, y: obj.y }) > 3) {
        const spot = nearestWalkable(map, obj.x, obj.y, 2);
        if (spot) this.moveTo(spot, true);
      }
      return true;
    }
    if (obj && obj.kind in DISCOVERIES) {
      if (cheb(this.standing ?? self.destination, { x: obj.x, y: obj.y }) > 3) {
        const spot = nearestWalkable(map, obj.x + Math.floor(obj.w / 2), obj.y + obj.h, 2);
        if (spot) this.moveTo(spot, true);
      }
      const extra = obj.kind === "well" ? ` ${WISHES[Math.floor(Math.random() * WISHES.length)]}` : "";
      this.discover(obj.kind, DISCOVERIES[obj.kind] + extra);
      // Testing (dev servers only): the well grants 10,000 coins.
      if (obj.kind === "well") {
        void ui.eco.devWish().then((ok) => ok && this.hud.toast("🪙 The well grants you 10,000 coins (testing).", 4000));
      }
      return true;
    }
    if (obj && ["bandstand", "easels", "arcade"].includes(obj.kind)) {
      // Walk up to it (you need to be close to play), and open it.
      if (cheb(this.standing ?? self.destination, { x: obj.x, y: obj.y }) > 2) {
        const spot = nearestWalkable(map, Math.min(Math.max(t.x, obj.x), obj.x + obj.w - 1), obj.y + obj.h, 2);
        if (spot) this.moveTo(spot, true);
      }
      if (obj.kind === "bandstand") this.jam?.show();
      else if (obj.kind === "easels") void this.near(ui.easel, obj).openFor(Math.min(obj.w - 1, Math.max(0, t.x - obj.x)));
      else this.near(ui.word, obj).show();
      return true;
    }
    if (obj && (obj.kind.startsWith("board_") || obj.kind === "notice_board" || obj.kind === "fountain")) {
      // Walk over if it's far, and open its panel straight away.
      if (cheb(this.standing ?? self.destination, { x: obj.x, y: obj.y }) > 4) {
        const spot = nearestWalkable(map, obj.x + Math.floor(obj.w / 2), obj.y + obj.h, 2);
        if (spot) this.moveTo(spot, true);
      }
      if (obj.kind === "notice_board") this.near(ui.requests, obj).show();
      else if (obj.kind === "fountain") this.near(ui.goal, obj, 7).show();
      else void this.near(ui.quarter, obj).openFor(obj.kind.slice("board_".length));
      return true;
    }
    if (obj && (obj.kind === "house" || obj.kind === "postbox") && obj.label) {
      this.tapHouse(obj.label);
      return true;
    }
    if (obj && (obj.kind === "apartments" || obj.kind === "stall")) {
      const front = spot(map, obj.kind === "stall" ? (obj.label ?? "") : "apartments");
      if (front && cheb(this.standing ?? self.destination, front) > 3) this.moveTo(front, true);
      const at = front ?? { x: obj.x, y: obj.y };
      if (obj.kind === "stall" && obj.label) this.near(ui.stall, at, 6).openFor(obj.label);
      else this.near(ui.apartments, at, 8).show();
      return true;
    }
    // The mall: in by the Market Hall's door, out the same way.
    if (obj?.kind === "mall_entrance") {
      this.goTo("mall");
      return true;
    }
    if (obj?.kind === "mall_exit") {
      this.goTo("city");
      return true;
    }
    if (obj?.kind === "mall_directory") {
      if (cheb(this.standing ?? self.destination, { x: obj.x, y: obj.y }) > 3) {
        const spot = nearestWalkable(map, obj.x, obj.y + 1, 2);
        if (spot) this.moveTo(spot, true);
      }
      this.near(ui.directory, { x: obj.x, y: obj.y + 1 }, 8).show();
      return true;
    }
    if (obj && (obj.kind === "fitting_room" || obj.kind === "mirror") && obj.label) {
      // Try things on before buying (only you see it until you wear it out).
      if (cheb(this.standing ?? self.destination, { x: obj.x, y: obj.y }) > 2) {
        const spot = nearestWalkable(map, obj.x + 1, obj.y + obj.h, 2);
        if (spot) this.moveTo(spot, true);
      }
      this.near(ui.wardrobe, { x: obj.x + 1, y: obj.y + obj.h }, 6).openFitting(obj.label, obj.kind === "mirror" ? "The mirror" : "Fitting room");
      return true;
    }
    if (obj && (obj.kind === "display" || obj.kind === "shelf" || obj.kind === "mannequin" || obj.kind === "pet_pen") && obj.label) {
      // Walk up to it and look: what it is, what it costs, buy it.
      if (cheb(this.standing ?? self.destination, { x: obj.x, y: obj.y }) > 2) {
        const spot = nearestWalkable(map, obj.x, obj.y + 1, 2);
        if (spot) this.moveTo(spot, true);
      }
      const [dept, slot] = obj.label.split(":");
      this.near(ui.shop, { x: obj.x, y: obj.y }, 5).openItem(dept, Number(slot));
      return true;
    }
    const shopAt = obj?.kind === "counter" ? map.objects.find((d) => d.kind === "dept" && obj.x >= d.x && obj.x < d.x + d.w && obj.y >= d.y && obj.y < d.y + d.h) : undefined;
    if (obj && (obj.kind === "pet_studio" || shopAt?.label === "breeder")) {
      // The Breeder's studio: design a pet (or restyle yours).
      if (cheb(this.standing ?? self.destination, { x: obj.x, y: obj.y }) > 2) {
        const spot = nearestWalkable(map, obj.x + 1, obj.y + obj.h, 2);
        if (spot) this.moveTo(spot, true);
      }
      this.near(ui.petMaker, { x: obj.x + 1, y: obj.y + obj.h }, 8).openStudio();
      return true;
    }
    if (obj && shopAt?.label && ui.shop.isOpen(shopAt.label)) {
      if (cheb(this.standing ?? self.destination, { x: obj.x, y: obj.y }) > 2) {
        const spot = nearestWalkable(map, obj.x + 1, obj.y + 1, 2);
        if (spot) this.moveTo(spot, true);
      }
      this.near(ui.shop, { x: obj.x + 1, y: obj.y }, 6).openDept(shopAt.label);
      return true;
    }
    if (obj?.kind === "popup") {
      // The pop-up stand: this season's things.
      if (cheb(this.standing ?? self.destination, { x: obj.x, y: obj.y }) > 3) {
        const spot = nearestWalkable(map, obj.x + 2, obj.y + obj.h + 1, 2);
        if (spot) this.moveTo(spot, true);
      }
      this.near(ui.shop, { x: obj.x + 2, y: obj.y + obj.h }, 7).openDept("popup");
      return true;
    }
    if (obj && (obj.kind === "counter" || obj.kind === "shopfront")) {
      this.hud.toast(`🛍️ ${obj.label ?? ""}`, 4000);
      return true;
    }
    if (obj?.kind === "post_office") {
      const door = spot(map, "post_office");
      if (door && cheb(this.standing ?? self.destination, door) > 3) this.moveTo(door, true);
      this.near(ui.postOffice, door ?? { x: obj.x, y: obj.y }, 8).show();
      return true;
    }
    if (obj?.kind === "homes_gate") {
      this.goTo("home");
      return true;
    }
    if (obj?.kind === "city_gate") {
      this.goTo("city");
      return true;
    }
    if (obj?.kind === "room_paint" && this.isOwnHome) {
      ui.room.onLook = (l) => this.applyLook(l);
      void ui.life.look(this.place.owner!).then((l) => this.near(ui.room, t, 8).openWith(l));
      return true;
    }
    const ground = groundAt(map, t.x, t.y);
    if (ground === "water") {
      // Tapped twice, with a glimmer lure in the bag: throw one in here?
      const wall = performance.now();
      const twice = !!this.waterTap && wall - this.waterTap.at < DOUBLE_TAP_MS && cheb(this.waterTap.t, t) <= 1;
      this.waterTap = twice ? null : { t, at: wall };
      // (The second tap of two: the first one's cast, held back in case of this, doesn't happen.)
      if (twice) window.clearTimeout(this.castLater);
      const lures = ui.eco.qty(LURE_ITEM);
      const golds = ui.eco.qty(GOLD_LURE_ITEM);
      const metals = ui.eco.qty(MAGNET_LURE_ITEM);
      const legends = ui.eco.qty(GOLD_MAGNET_LURE_ITEM);
      const magnet = ui.eco.qty(MAGNET_ITEM) > 0;
      // Tapped twice with a scuba kit, on a pond big enough: a dive (and whatever else there is to do here).
      const pond = pondAt(map, t.x, t.y);
      const kit = tierOf(ui.eco, SCUBA_KITS);
      if (twice && pond && kit >= 0 && this.zoneId === "city") {
        if (lures + golds + metals + legends > 0) {
          this.lures.previewAt(t);
          this.lureMenuFrom = this.self ? { ...this.self.destination } : null;
        }
        const name = pond.size === "large" ? "the Lake" : pond.size === "medium" ? "the Pond" : "the little pond";
        const opts: [string, () => void][] = [[`🤿 Scuba dive into ${name}`, () => this.startDive(t, pond)]];
        if (magnet) opts.push(["🧲 Drop the magnet", () => this.fish(t, true)]);
        if (legends > 0) opts.push([`👑 Throw a Legendary Magnet Lure (${legends} left)`, () => this.throwLure(t, LURE.GOLD_MAGNET)]);
        if (metals > 0) opts.push([`🧲 Throw a Glimmering Magnet Lure (${metals} left)`, () => this.throwLure(t, LURE.MAGNET)]);
        if (golds > 0) opts.push([`🌟 Throw a Legendary Lure (${golds} left)`, () => this.throwLure(t, LURE.GOLD)]);
        if (lures > 0) opts.push([`✨ Throw a Glimmer Lure (${lures} left)`, () => this.throwLure(t, LURE.GLIMMER)]);
        const air = [45, 75, 110][kit];
        this.near(ui.menu, t, 6).showWith(
          "🤿 Scuba dive",
          pond.size === "small" ? `A shallow little pond: ${air}s of air, and easy finds.` : pond.size === "medium" ? `The Pond, 12 m deep: ${air}s of air. Better finds… and something lives on the bottom.` : `The Lake, 26 m and black at the bottom: ${air}s of air. The best finds, and the biggest thing down there.`,
          opts,
        );
        return true;
      }
      // Tapped twice with only the magnet: just the magnet on offer.
      if (twice && magnet && lures + golds + metals + legends === 0) {
        this.near(ui.menu, t, 6).showWith("🧲 Salvage Magnet", "Scrap off the bottom: it takes a while to find something.", [["🧲 Drop the magnet", () => this.fish(t, true)]]);
        return true;
      }
      if (twice && lures + golds + metals + legends > 0) {
        this.lures.previewAt(t);
        this.lureMenuFrom = this.self ? { ...this.self.destination } : null;
        const opts: [string, () => void][] = [];
        if (magnet) opts.push(["🧲 Drop the magnet", () => this.fish(t, true)]);
        if (legends > 0) opts.push([`👑 Throw a Legendary Magnet Lure (${legends} left)`, () => this.throwLure(t, LURE.GOLD_MAGNET)]);
        if (metals > 0) opts.push([`🧲 Throw a Glimmering Magnet Lure (${metals} left)`, () => this.throwLure(t, LURE.MAGNET)]);
        if (golds > 0) opts.push([`🌟 Throw a Legendary Lure (${golds} left)`, () => this.throwLure(t, LURE.GOLD)]);
        if (lures > 0) opts.push([`✨ Throw a Glimmer Lure (${lures} left)`, () => this.throwLure(t, LURE.GLIMMER)]);
        this.near(ui.menu, t, 6).showWith(
          golds + legends > 0 ? "🌟 Lures" : metals > 0 && !lures ? "🧲 Magnet Lure" : metals > 0 ? "✨ Lures" : "✨ Glimmer Lure",
          this.lures.covers(t, this.socket?.clock.now() ?? 0)
            ? "This water's already lured."
            : legends > 0
              ? "Legendary magnet: the water turns rose-gold for 3 minutes, epic metals and up only, found sooner."
            : metals > 0 && !golds && !lures
              ? "Attracts rare metals to the area of your magnet, for 5 minutes."
            : metals > 0
              ? "Magnet lure: rare metals for a magnet, 5 minutes. The others draw rarer fish."
            : golds > 0
              ? "Legendary: the water turns gold for 3 minutes, epic fish and up only. Glimmer: rarer fish for 5 minutes."
              : "Rarer fish bite round it for 5 minutes, for anyone fishing there.",
          opts,
        );
        return true;
      }
      // One tap casts the line. With something a second tap would offer (a dive, the magnet, lures),
      // it waits that long first: two taps are for those, and mustn't cast as well.
      const offers = magnet || lures + golds + metals + legends > 0 || (!!pond && kit >= 0 && this.zoneId === "city");
      window.clearTimeout(this.castLater);
      if (offers && !twice) this.castLater = window.setTimeout(() => this.fish(t), DOUBLE_TAP_MS);
      else this.fish(t);
      return true;
    }
    if (ground === "soil") {
      this.near(ui.plot, t, 4).showFor(t.x, t.y, this.props.plotAt(t.x, t.y));
      return true;
    }
    return false;
  }

  /** Down into `pond` at `water`: to the shore, in, and under. */
  private startDive(water: TileXY, pond: Pond) {
    const self = this.self;
    if (!self || this.diving || this.ui.scuba.open) return;
    if (self.state === FISHING) return this.hud.toast("Reel in first.", 2500);
    const spot = this.castSpot(water, self.destination);
    if (!spot) return this.hud.toast("Find a spot on the shore.");
    if (cheb(this.standing ?? self.destination, spot) > 0) this.moveTo(spot, true);
    // The water nearest that bit of shore, to wade into.
    let into = water;
    let best = Infinity;
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const x = spot.x + dx;
        const y = spot.y + dy;
        const d = Math.hypot(dx, dy);
        if (pond.has(x, y) && d < best) {
          best = d;
          into = { x, y };
        }
      }
    const d: NonNullable<Game["diving"]> = { phase: "walk", spot, water: into, pond, at: performance.now(), dive: null, failed: false, splashed: false, style0: null };
    this.diving = d;
    this.ui.eco
      .scubaStart(pond.size)
      .then((r) => {
        if (this.diving === d) d.dive = r;
      })
      .catch((e) => {
        if (this.diving !== d) return;
        d.failed = true;
        this.hud.toast(e instanceof Error ? e.message : "The water's not having you just now.", 3500);
      });
  }

  /** Each frame of a dive's walk, wade, and coming back out. */
  private stepDive(wallNow: number) {
    const d = this.diving;
    const self = this.self;
    if (!d || !self) return;
    const smooth = (e0: number, e1: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };
    const facing = (d.water.x >= d.spot.x ? 1 : -1) as 1 | -1;
    if (d.phase === "walk") {
      // (Walked off somewhere else, or never got there.)
      if (d.failed || wallNow - d.at > 15000 || (!self.moving && cheb(self.destination, d.spot) > 0)) {
        this.diving = null;
        return;
      }
      if (!self.moving && Math.abs(self.pos.x - d.spot.x) < 0.05 && Math.abs(self.pos.y - d.spot.y) < 0.05) {
        d.phase = "suit";
        d.at = wallNow;
        scubafx.suitUp();
        this.hud.toast("🤿 Suiting up…", 1800);
      }
      return;
    }
    if (d.phase === "suit") {
      // Suiting up on the bank: a hop, the tank on, the mask down, a thumbs up at the water.
      const k = Math.min(1, (wallNow - d.at) / 2000);
      if (k > 0.35 && d.style0 === null) {
        d.style0 = self.info.style;
        self.info.style = ((self.info.style & ~(0xff << 16)) | (SCUBA_KIT_CODE << 16)) >>> 0;
        this.scooby?.splash((d.spot.x + 0.5) * TILE, (d.spot.y + 0.6) * TILE, 6);
      }
      const hop = k < 0.35 ? Math.sin((k / 0.35) * Math.PI) * 6 : k < 0.55 ? Math.sin(((k - 0.35) / 0.2) * Math.PI) * 3 : 0;
      self.setArena({ x: d.spot.x, y: d.spot.y, facing, frame: null, walking: false, hurt: false, lift: hop });
      if (d.failed) {
        this.suitOff(d);
        self.setArena(null);
        this.diving = null;
        return;
      }
      if (k >= 1) {
        d.phase = "wade";
        d.at = wallNow;
      }
      return;
    }
    if (d.phase === "wade") {
      // Into the water, sinking as you go; a splash as you go under.
      const k = Math.min(1, (wallNow - d.at) / 1800);
      const x = d.spot.x + (d.water.x - d.spot.x) * k;
      const y = d.spot.y + (d.water.y - d.spot.y) * k;
      self.setArena({ x, y, facing, frame: null, walking: k < 1, hurt: false, lift: -14 * k * k });
      self.setFade(1 - smooth(0.5, 1, k));
      if (k > 0.7 && !d.splashed) {
        d.splashed = true;
        sfx.splash(0.8);
        this.scooby?.splash((x + 0.5) * TILE, (y + 0.8) * TILE, 12);
      }
      if (d.failed) {
        self.setArena(null);
        self.setFade(1);
        this.suitOff(d);
        this.diving = null;
        return;
      }
      if (k >= 1 && d.dive) {
        d.phase = "under";
        const dive = d.dive;
        const eco = this.ui.eco;
        const thing = (id: number): Thing => {
          const it = eco.items.get(id);
          return { id, key: it?.key ?? "rusty_can", kind: it?.kind ?? "scrap", name: it?.name ?? "something", rarity: it?.rarity ?? 0 };
        };
        void this.ui.scuba.cover().then(() => {
          if (this.diving !== d) return;
          // (Passed on to anyone else down in the same pond.)
          const key = d.pond.x0 * 1000 + d.pond.y0;
          this.ui.scuba.onMove = (x, y, pose, tilt, state) => this.socket?.send({ t: "ScubaMove", pond: key, x, y, pose, tilt, state });
          // (And what your dive tells theirs: the creatures your game runs for everyone, your harpoon line.)
          this.ui.scuba.me = this.selfId;
          this.ui.scuba.onSync = (data) => this.socket?.send({ t: "ScubaSync", pond: key, data });
          this.ui.scuba.play(
            {
              dive,
              pond: d.pond.size,
              junk: dive.junk.map(thing),
              fish: dive.fish.map(thing),
              chest: dive.chest ? { coins: dive.chest.coins, items: dive.chest.items.map(thing) } : null,
              wels: dive.wels ? thing(WELS_CATFISH) : null,
              harpoon: tierOf(eco, HARPOONS),
              flippers: tierOf(eco, FLIPPERS),
              kit: Math.max(0, tierOf(eco, SCUBA_KITS)),
              look: self.info.look,
              style: self.info.style,
              dark: this.daynight.outdoors ? this.daynight.dark : 0,
              hour: this.daynight.hour(),
            },
            (r) => this.diveDone(d, dive, r),
          );
        });
      }
      return;
    }
    if (d.phase === "emerge") {
      // Up out of the water, and back onto the shore.
      const k = Math.min(1, (wallNow - d.at) / 1600);
      const x = d.water.x + (d.spot.x - d.water.x) * k;
      const y = d.water.y + (d.spot.y - d.water.y) * k;
      self.setArena({ x, y, facing: (-facing) as 1 | -1, frame: null, walking: k < 1, hurt: false, lift: -14 * (1 - k) * (1 - k) });
      self.setFade(smooth(0, 0.5, k));
      if (k >= 1) {
        self.setArena(null);
        self.setFade(1);
        this.suitOff(d);
        this.diving = null;
      }
    }
  }

  /** Out of the scuba kit again: back as you were dressed. */
  private suitOff(d: NonNullable<Game["diving"]>) {
    if (d.style0 === null || !this.self) return;
    this.self.info.style = d.style0;
    d.style0 = null;
  }

  /** Back up from a dive: what came up with you (none, if you blacked out down there). */
  private diveDone(d: NonNullable<Game["diving"]>, dive: ScubaDive, r: Dived) {
    d.phase = "emerge";
    d.at = performance.now();
    scubafx.surface();
    this.scooby?.splash((d.water.x + 0.5) * TILE, (d.water.y + 0.8) * TILE, 10);
    const eco = this.ui.eco;
    if (r.lost) {
      void eco.scubaFinish(dive.dive, [], [], false).catch(() => {});
      this.hud.toast("😵 You blacked out down there… Scooby fished you out. Everything you found sank back to the bottom.", 5000);
      this.scooby?.say("You gave me a fright! Watch that air gauge!");
      return;
    }
    // How it went down there.
    const st = r.stats;
    const mm = st ? `${Math.floor(st.time / 60)}:${String(Math.floor(st.time % 60)).padStart(2, "0")}` : "";
    const summary = st ? [`⏱ ${mm}`, `▼ ${st.depth.toFixed(1)} m`, st.hits ? `🎯 ${st.hits} hits` : "", st.closeCalls ? `💨 ${st.closeCalls} near misses` : "", st.escapes ? `🛡 ${st.escapes} escapes` : "", st.slain ? `☠ ${st.slain} slain` : ""].filter(Boolean).join("  ·  ") : "";
    if (!r.junk.length && !r.fish.length && !r.wels && !r.chest) {
      void eco.scubaFinish(dive.dive, [], [], false).catch(() => {});
      revealHaul("🤿 Back up, empty-handed this time", [], 0, summary);
      return;
    }
    void eco
      .scubaFinish(dive.dive, r.junk, r.fish, r.wels, r.chest)
      .then((a) => {
        // What came up, one thing at a time: the commonest first, the rarest last.
        const coins = a.added.filter(([id]) => id === COIN).reduce((t, [, n]) => t + n, 0);
        const things = a.added
          .filter(([id]) => id !== COIN)
          .map(([id, n]) => {
            const it = eco.items.get(id);
            return { key: it?.key ?? "rusty_can", kind: it?.kind ?? "scrap", name: it?.name ?? eco.name(id), rarity: it?.rarity ?? 0, n };
          });
        revealHaul("🤿 Back up with…", things, coins, summary);
        if (a.firsts.length) this.hud.toast("📖 New in your album!", 3000);
        if (r.wels) this.scooby?.say((dive.size ?? 0) >= 2 ? "THE RED-EYED ONE?! Nobody's ever... you're mad!" : "You got the big fella?! I don't believe it!");
        else if (r.chest) this.scooby?.say("A treasure chest! I've dived that pond for years and never cracked one!");
      })
      .catch((e) => this.hud.toast(e instanceof Error ? e.message : "Your haul slipped away.", 4000));
  }

  /** Walks within reach of the water if needed, then casts. */
  private fish(target: TileXY, magnet = false) {
    const self = this.self;
    if (!self || !this.socket) return;
    // (Fishing already: only the magnet, swapped in for the line, goes in.)
    if (self.state === FISHING && (!magnet || this.magnetDown)) return;
    if (cheb(this.standing ?? self.destination, target) > CAST_RANGE || !walkable(this.scene.map, self.destination.x, self.destination.y)) {
      const spot = this.castSpot(target, self.destination);
      if (!spot) return this.hud.toast("Find a spot on the shore.");
      this.moveTo(spot, true);
    }
    this.magnetDown = magnet;
    if (magnet) this.hud.toast("🧲 Down goes the magnet… it'll take a while to find something.", 3500);
    this.socket.send({ t: "FishCast", x: target.x, y: target.y, magnet });
  }

  /** Closes the glimmer lure's menu and its highlight, if they're up. */
  private closeLureMenu() {
    if (!this.lures.previewing) return;
    this.lures.endPreview();
    this.lureMenuFrom = null;
    if (this.ui.menu.open) this.ui.menu.hide();
  }

  /** Throws a glimmer lure into the water at `target`, walking up to the shore first if need be. */
  private throwLure(target: TileXY, kind = LURE.GLIMMER) {
    const self = this.self;
    if (!self || !this.socket) return;
    if (cheb(this.standing ?? self.destination, target) > LURE_RANGE || !walkable(this.scene.map, self.destination.x, self.destination.y)) {
      const spot = this.castSpot(target, self.destination);
      if (!spot) return this.hud.toast("Find a spot on the shore.");
      this.moveTo(spot, true);
    }
    self.faceToward(target.x);
    this.socket.send({ t: "ThrowLure", x: target.x, y: target.y, kind });
  }

  /** The walkable tile within casting range of `target` nearest to `from`. */
  private castSpot(target: TileXY, from: TileXY): TileXY | null {
    let best: TileXY | null = null;
    let bestD = Infinity;
    for (let dy = -CAST_RANGE; dy <= CAST_RANGE; dy++) {
      for (let dx = -CAST_RANGE; dx <= CAST_RANGE; dx++) {
        const c = { x: target.x + dx, y: target.y + dy };
        if (!walkable(this.scene.map, c.x, c.y)) continue;
        const d = Math.hypot(c.x - from.x, c.y - from.y);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
    }
    return best;
  }

  private onFish(m: Extract<ServerMsg, { t: "FishEvent" }>) {
    const isSelf = m.id === this.selfId;
    const vol = this.nearbyVolume(m.id);
    switch (m.kind) {
      case FISH.CAST: {
        this.castAt.set(m.id, { x: m.x, y: m.y });
        // Your pet sets to work by the water with you (if it's learnt how).
        const p = this.ui.pets.mine;
        const me = this.self;
        if (isSelf && me && p?.out && knows(p, m.item === MAGNET_ITEM ? "magnet" : "fish")) {
          const spot = this.petBank(me.pos, { x: m.x, y: m.y });
          if (spot) this.petFishing = { water: { x: m.x, y: m.y }, spot };
        }
        this.props.cast(m.id, { x: m.x, y: m.y }, m.item === MAGNET_ITEM);
        this.avatars.get(m.id)?.castLine({ x: m.x, y: m.y }, performance.now());
        // (The magnet's heavy iron, not a little bobber.)
        if (m.item === MAGNET_ITEM) salvagefx.plunge(vol, CAST_SWING_MS);
        else sfx.splash(vol, CAST_SWING_MS);
        break;
      }
      case FISH.LURE: {
        // A lure thrown: the rod swung out, the lure arcing from the hand
        // over the water, a splash as it goes in.
        const a = this.avatars.get(m.id);
        if (a) {
          const wasFishing = a.state === FISHING;
          if (!wasFishing) {
            a.castLine({ x: m.x, y: m.y }, performance.now());
            window.setTimeout(() => a.state !== FISHING && a.reelIn(performance.now()), 700);
          }
          this.lures.toss({ x: a.pos.x * TILE + TILE / 2 + (m.x > a.pos.x ? 10 : -10), y: a.pos.y * TILE - 6 }, { x: m.x, y: m.y }, m.item === GOLD_LURE_ITEM ? LURE.GOLD : m.item === GOLD_MAGNET_LURE_ITEM ? LURE.GOLD_MAGNET : m.item === MAGNET_LURE_ITEM ? LURE.MAGNET : LURE.GLIMMER);
        }
        if (m.item === MAGNET_LURE_ITEM || m.item === GOLD_MAGNET_LURE_ITEM) salvagefx.magnetLure(vol, 650);
        else sfx.splash(vol, 650);
        break;
      }
      case FISH.BITE:
        this.props.bite(m.id);
        this.avatars.get(m.id)?.bite(performance.now());
        if (isSelf && this.magnetDown) {
          // The magnet's found something: the reel game says how much of it comes up.
          salvagefx.found();
          const found = this.ui.eco.items.get(m.item)?.rarity ?? 0;
          this.ui.reel.playMagnet(found, (quality) => {
            // (`quality`: `MAGNET_BEST` the middle, less the band a rarity down, 0 a miss.)
            if (!quality) salvagefx.reelMiss();
            else salvagefx.reelHit(quality >= 1000 ? found : found - 1, quality >= 1000);
            this.socket?.send({ t: "FishReel", quality });
          });
        } else if (isSelf) {
          sfx.nibble();
          // How hard the fight is depends on what's on the hook.
          const rarity = this.ui.eco.items.get(m.item)?.rarity ?? 0;
          const rod = this.ui.eco.qty(ROD_ITEM) > 0;
          this.ui.reel.play(REEL_WINDOW_MS, (quality) => this.socket?.send({ t: "FishReel", quality }), rarity, rod);
        }
        break;
      case FISH.SALVAGE: {
        // The reel game's won: down the magnet goes for the best that's on offer now.
        if (isSelf) {
          const it = this.ui.eco.items.get(m.item);
          const junk = this.salvageJunk.map((id) => this.ui.eco.items.get(id)).map((j) => ({ key: j?.key ?? "rusty_can", name: j?.name ?? "junk", rarity: j?.rarity ?? 0 }));
          // The game has the keys now: nothing's left held for the walk.
          this.keys.clear();
          this.ui.salvage.play(it?.key ?? "rusty_can", it?.rarity ?? 0, it?.name ?? "something", junk, (r) => this.socket?.send({ t: "SalvageReel", target: r.target, extras: r.extras }), [...this.ui.eco.items.values()].filter((i) => i.kind === "fish").map((i) => ({ key: i.key, rarity: i.rarity, weight: i.meta.weight ?? 1 })));
        }
        break;
      }
      case FISH.FLOP: {
        // Out it comes, onto the bank beside the angler, flopping: hit it!
        this.props.reelIn(m.id);
        this.avatars.get(m.id)?.reelIn(performance.now());
        const fish = this.ui.eco.items.get(m.item);
        const water = this.castAt.get(m.id) ?? { x: m.x, y: m.y };
        // Rare: 3 hits; epic: 4; legendary and mythical: 5 (the server's flop_toughness).
        const need = [3, 3, 3, 4, 5, 5][fish?.rarity ?? 2] ?? 5;
        this.flops.start(m.id, water, { x: m.x, y: m.y }, fish?.key ?? "minnow", fish?.rarity ?? 2, FLOP_MS, isSelf, need);
        // It stays on the line (rod up) till it lands or gets away.
        this.avatars.get(m.id)?.hook(FLOP_MS + 1500);
        sfx.flop(vol);
        if (isSelf) {
          this.ui.reel.stop();
          this.hud.toast(`🐟 It's out, and flopping! Tap it ${need} times in 4.5 seconds (it hops away each time) or it jumps back in!`, 4000);
        }
        break;
      }
      case FISH.HIT:
        this.flops.hit(m.id, m.item, { x: m.x, y: m.y });
        sfx.whack(vol, m.item);
        break;
      case FISH.CAUGHT: {
        this.flops.remove(m.id);
        this.avatars.get(m.id)?.hook(0);
        this.props.reelIn(m.id);
        this.avatars.get(m.id)?.reelIn(performance.now());
        const caught = this.ui.eco.items.get(m.item);
        const rarity = caught?.rarity ?? 0;
        const t = tier(rarity);
        // (Your own magnet's haul already had its fanfare, breaking the surface.)
        if (!(isSelf && this.magnetDown)) sfx.landed(vol, rarity);
        // Out of the water and up above the angler's head, for all to see.
        const angler = m.id;
        this.catches.start(
          { x: m.x, y: m.y },
          () => {
            const a = this.avatars.get(angler);
            return a ? { x: a.pos.x * TILE + TILE / 2, y: a.pos.y * TILE + TILE - 4 - 34 } : null;
          },
          caught?.key ?? "minnow",
          caught?.name ?? "A fish",
          rarity,
          caught?.kind ?? "fish",
          undefined,
          angler,
        );
        if (isSelf && rarity >= 4) {
          // A legendary or mythical catch lights up the whole screen.
          const flash = document.createElement("div");
          flash.className = `catch-flash tier-${rarity}`;
          flash.style.setProperty("--tier", t.color);
          document.body.appendChild(flash);
          window.setTimeout(() => flash.remove(), 2600);
        }
        const sparkle = (caught?.rarity ?? 0) >= 3 ? "✨" : "🎣";
        if (isSelf) {
          this.ui.reel.stop();
          this.taskMaybeDone();
          const text =
            m.item === TREASURE_ITEM
              ? "💰 A treasure chest! You prise it open: +50 coins!"
              : `${sparkle} ${t.name} catch: ${this.ui.eco.name(m.item)}! (worth ${caught?.meta.sell ?? 0} coins to the fisherman)`;
          this.hud.toast(text, m.item === TREASURE_ITEM || (caught?.rarity ?? 0) >= 3 ? 5000 : 3000);
          this.richToast = { item: m.item === TREASURE_ITEM ? COIN : m.item, text, until: performance.now() + 4000 };
        }
        break;
      }
      case FISH.HAUL: {
        // More of the magnet's haul: held up beside what it came up with.
        const it = this.ui.eco.items.get(m.item);
        const angler = m.id;
        this.catches.start(
          { x: m.x, y: m.y },
          () => {
            const a = this.avatars.get(angler);
            return a ? { x: a.pos.x * TILE + TILE / 2, y: a.pos.y * TILE + TILE - 4 - 34 } : null;
          },
          it?.key ?? "rusty_can",
          it?.name ?? "Something",
          it?.rarity ?? 0,
          it?.kind ?? "scrap",
          undefined,
          angler,
        );
        break;
      }
      case FISH.PET_PULL:
      case FISH.PET_FLOP:
      case FISH.PET_HIT:
      case FISH.PET_CAUGHT:
      case FISH.PET_ESCAPED:
        this.onPetFish(m, isSelf, vol);
        break;
      case FISH.ESCAPED:
        if (isSelf && this.ui.salvage.open) this.ui.salvage.stop();
        if (this.flops.has(m.id)) {
          // Back into the water it goes.
          this.flops.escape(m.id);
          sfx.splash(vol, 450);
        }
        this.avatars.get(m.id)?.hook(0);
        this.props.reelIn(m.id);
        this.avatars.get(m.id)?.reelIn(performance.now());
        if (isSelf) {
          sfx.gotAway();
          this.ui.reel.stop();
          this.hud.toast("It got away…");
        }
        break;
    }
  }

  /** How loud someone's sounds are to you: full for your own, fading out over a dozen tiles. */
  /** When each avatar's emote last made a sound, and any of them did (others', so a crowd doesn't make a racket). */
  private emoteHeard = new Map<number, number>();
  private emoteHeardAny = -1e9;

  /**
   * How loud someone else's emote is heard: yours always. Bots' (the
   * filler crowd, emoting all the time) not at all: you see them, but they
   * don't make noise. A real person's, only close by (fading out by 8
   * tiles), at most once every 8 seconds each, and one of anyone's every 3.
   */
  private emoteVolume(id: number): number {
    if (id === this.selfId) return 1;
    const a = this.avatars.get(id);
    const self = this.self;
    if (!a || !self || a.info.bot) return 0;
    const d = Math.hypot(a.pos.x - self.pos.x, a.pos.y - self.pos.y);
    if (d >= 8) return 0;
    const now = performance.now();
    if (now - (this.emoteHeard.get(id) ?? -1e9) < 8_000 || now - this.emoteHeardAny < 3_000) return 0;
    this.emoteHeard.set(id, now);
    this.emoteHeardAny = now;
    if (this.emoteHeard.size > 200) this.emoteHeard.clear();
    return (1 - d / 8) * 0.5;
  }

  private nearbyVolume(id: number): number {
    if (id === this.selfId) return 1;
    const a = this.avatars.get(id);
    const self = this.self;
    if (!a || !self) return 0;
    const d = Math.hypot(a.pos.x - self.pos.x, a.pos.y - self.pos.y);
    return Math.max(0, 1 - d / 12) * 0.6;
  }

  /** Garden action from the plot menu: walk next to the plot, then act. */
  /** Opens a lucky crate from the bag. */
  openCrate() {
    this.socket?.send({ t: "OpenCrate" });
  }

  plotAction(x: number, y: number, action: number, item: number) {
    const self = this.self;
    if (!self || !this.socket) return;
    if (cheb(this.standing ?? self.destination, { x, y }) > 1) {
      const spot = this.furniture.approach({ x, y }, self.destination) ?? { x, y };
      this.moveTo(spot, true);
    }
    this.socket.send({ t: "PlotAction", x, y, action, item });
    this.taskMaybeDone(3000);
  }

  // ---- sitting & tables ---------------------------------------------------

  /** Walks next to a bench and sits on it (the server applies Sit on arrival). */
  private sitAt(seatId: number) {
    const self = this.self;
    const seat = this.furniture.seats.get(seatId);
    if (!self || !seat || !this.socket) return;
    if (self.state === SITTING && self.destination.x === seat.tile.x && self.destination.y === seat.tile.y) return;
    const from = self.state === SITTING ? (self.standTile ?? self.destination) : (this.standing ?? self.destination);
    const spot = this.furniture.approach(seat.tile, from);
    if (!spot) return;
    if (spot.x !== from.x || spot.y !== from.y || self.state === SITTING) this.moveTo(spot, true);
    // (On your board: sat down once you've ridden up to it, stepping off.)
    if (this.onArrival(spot, () => this.socket?.send({ t: "Sit", seat: seatId }))) return;
    this.socket.send({ t: "Sit", seat: seatId });
    if (seat.table) this.chess.show(seat.table.id, this.games.get(seat.table.id));
  }

  private watchTable(tableId: number) {
    const table = this.furniture.tables.get(tableId)!;
    const self = this.self;
    if (self && Math.hypot(self.pos.x - table.tile.x, self.pos.y - table.tile.y) > WATCH_RANGE) {
      this.hud.toast("Walk closer to watch the game.");
      return;
    }
    this.chess.show(tableId, this.games.get(tableId));
  }

  private onSelfState(state: number, at: TileXY) {
    this.hud.setSitting(state === SITTING);
    const seat = this.furniture.seats.get(this.furniture.idAt(at));
    if (state === SITTING && seat?.table) this.chess.show(seat.table.id, this.games.get(seat.table.id));
  }

  toggleSit() {
    const self = this.self;
    if (!self || !this.socket) return;
    if (self.state === SITTING) this.socket.send({ t: "Stand" });
    else if (this.skate?.street) {
      // (On your board: off it, and down where you are.)
      this.boardGoal = null;
      this.skate.stop();
      this.socket.send({ t: "Sit", seat: SEAT_GROUND });
    } else if (!self.moving) this.socket.send({ t: "Sit", seat: SEAT_GROUND });
  }

  // ---- bugs and mushrooms (ADR 0019) -------------------------------------------------------

  /** Tapped a bug or a mushroom: walk up to it (a bug needs a net, and a quiet approach). */
  private tapNature(wx: number, wy: number): boolean {
    const o = this.natureFx?.at(wx, wy);
    const self = this.self;
    if (!o || !self) return false;
    if (!o.shroom && this.ui.eco.qty(NET_ITEM) < 1) {
      this.hud.toast(`🦋 ${this.known(o) ? `A ${this.ui.eco.name(o.item)}` : "A bug"}! You'll need a bug net to catch it: the Museum's curator sells them.`, 4500);
      return true;
    }
    if (!o.shroom && this.ui.rides.riding) {
      this.hud.toast("🦗 It would hear your wheels coming: hop off and creep up on foot.", 4000);
      return true;
    }
    // Stop a tile short, on the side we're coming from (a mushroom: right by it).
    const here = { x: Math.round(self.pos.x), y: Math.round(self.pos.y) };
    let best: TileXY | null = null;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const t = { x: o.x + dx, y: o.y + dy };
        if ((dx || dy) && walkable(this.scene.map, t.x, t.y) && (!best || cheb(t, here) < cheb(best, here))) best = t;
      }
    }
    best ??= nearestWalkable(this.scene.map, o.x, o.y, 2);
    if (!best) return true;
    if (this.following !== null) this.stopFollowing(true);
    this.stalking = { o, ran: false, since: performance.now() };
    if (cheb(here, o) > 1) this.moveTo(best, true);
    return true;
  }

  /** Whether you've found one of these before (so it has a name to you). */
  private known(o: Out): boolean {
    return this.ui.eco.album.has(o.item);
  }

  /** Creeping up: once beside it, catch or pick it. A bug hears you running and may be off. */
  private checkStalk(wallNow: number) {
    const st = this.stalking;
    const self = this.self;
    if (!st || !self) return;
    if (self.moving && this.sprint) st.ran = true;
    // Give the walk a moment to begin.
    if (self.moving || wallNow - st.since < 150) return;
    this.stalking = null;
    const o = st.o;
    const here = { x: Math.round(self.pos.x), y: Math.round(self.pos.y) };
    if (cheb(here, o) > 1 || wallNow - st.since > 60_000) return;
    if (!this.ui.forage.out.some((x) => x.spot === o.spot && x.slot === o.slot)) {
      this.hud.toast("It's gone.", 2500);
      return;
    }
    if (o.shroom) return void this.takeNature(o);
    const name = this.known(o) ? this.ui.eco.name(o.item) : "bug";
    // Bugs that can fly or hop don't wait for someone who comes running.
    const skittish = !o.key.endsWith("_snail") && o.rarity >= 1;
    if (st.ran && skittish && Math.random() < 0.6) {
      this.ui.forage.scare(o);
      this.hud.toast(`💨 The ${name} heard you running and was off! Walk up slowly next time.`, 4000);
      return;
    }
    this.ui.net.play(o.key, this.known(o) ? this.ui.eco.name(o.item) : "A bug", o.rarity, (ok) => {
      if (ok) return void this.takeNature(o);
      this.ui.forage.scare(o);
      this.hud.toast(`💨 Missed! The ${name} got away.`, 3000);
    });
  }

  /** The catch, or the pick: into the bag (and the journal). */
  private async takeNature(o: Out) {
    try {
      const r = await this.ui.forage.catch(o);
      const a = /^[aeiou]/i.test(r.name) ? "an" : "a";
      this.hud.toast(`${o.shroom ? "🍄 You picked" : "🦋 You caught"} ${a} ${r.name}!${r.first ? " New in your journal 📔" : ""}`, 4000);
      if (r.first && r.rarity >= 3) this.emote(6);
      if (r.woozy) this.wooze(r.key);
    } catch (e) {
      this.hud.toast(e instanceof Error ? e.message : "It got away.", 3500);
      this.ui.forage.scare(o);
    }
  }

  /** A whiff of spores from a funny mushroom: giggles (or a wobbly dance), and the world sways a while. */
  private wooze(key: string) {
    const giggle = key === "giggle_cap";
    this.hud.toast(giggle ? "🤭 Its spores tickle your nose… you can't stop giggling!" : "🌀 Whoa… a puff of spores, and the world's all wobbly!", 4500);
    this.emote(giggle ? 2 : 4);
    const c = this.app.canvas;
    c.classList.remove("woozy");
    void c.offsetWidth;
    c.classList.add("woozy");
    window.setTimeout(() => c.classList.remove("woozy"), 20_000);
  }

  emote(id: number) {
    this.socket?.send({ t: "Emote", emote: id });
    this.hud.usedEmote(id);
  }

  chat(text: string) {
    this.socket?.send({ t: "ChatSay", text });
  }

  /** A double tap or key press: sprint from here (outdoors, on foot). */
  private askSprint() {
    this.sprint = true;
    this.sprintAt = performance.now();
  }

  /** Keyboard walking: short segments ahead, re-sent while keys are held. */
  private keyboardMove(wallNow: number) {
    const self = this.self;
    if (this.keys.size > 0 && this.following !== null) this.stopFollowing(true);
    // On your everyday skateboard in the city, steering by the keys: the real board
    // (pushing, gliding, ollies, kickflips, manuals), from where you are, as you were going.
    if (self && this.keys.size > 0 && this.skate && !this.skate.capturing && this.ui.rides.riding && this.ui.rides.ride === SKATEBOARD) {
      let dx = 0;
      let dy = 0;
      for (const k of this.keys) {
        dx += KEY_DIRS[k]?.x ?? 0;
        dy += KEY_DIRS[k]?.y ?? 0;
      }
      if (dx || dy) {
        const m = self.currentMotion;
        const rolling = m && this.socket ? speedAt(m, this.socket.clock.now()) : 0;
        this.skate.startStreet(Math.atan2(dy, dx), (rolling / 10) * TILE, this.keys);
        if (this.skate.capturing) return;
      }
    }
    if (!self || this.keys.size === 0) {
      // Keys released: stop at the tile we're walking into instead of
      // finishing the look-ahead segment.
      if (self && this.lastKeyDir && this.socket) {
        const m = self.currentMotion;
        const now = this.socket.clock.now();
        const sp = m ? splice(m, now) : null;
        if (sp && m) {
          // On a skateboard you can't stop dead: you glide on the way you were
          // going, further the faster you were (braking all the way).
          let to = sp.next;
          if (isRamped(m.speedX10)) {
            const [gx, gy] = this.lastKeyDir.split(",").map(Number);
            const glide = Math.round(glideTiles(speedAt(m, now), m.speedX10));
            if (glide > 0) to = stepTarget(this.scene.map, sp.next, gx, gy, glide) ?? sp.next;
          }
          this.moveTo(to, false);
        }
        this.sprint = false;
      }
      this.lastKeyDir = "";
      return;
    }
    let dx = 0;
    let dy = 0;
    for (const k of this.keys) {
      dx += KEY_DIRS[k].x;
      dy += KEY_DIRS[k].y;
    }
    dx = Math.sign(dx);
    dy = Math.sign(dy);
    if (dx === 0 && dy === 0) return;
    const dirKey = `${dx},${dy}`;
    const dest = self.destination;
    const remaining = Math.hypot(dest.x - self.pos.x, dest.y - self.pos.y);
    // On wheels we cover ground faster, so plan further ahead; on a
    // skateboard far enough that the stretch never runs short (it would
    // start braking for its end).
    const curM = self.currentMotion;
    const skating = isRamped(curM?.speedX10);
    const steps = skating ? SKATE_KEY_STEPS : self.info.vehicle ? KEY_STEPS * 2 : KEY_STEPS;
    const brakeRoom = skating && curM && this.socket ? glideTiles(speedAt(curM, this.socket.clock.now()), curM.speedX10) + 6 : 0;
    // Turning answers at once; going straight, the next stretch is planned
    // well before this one runs out, so the walk never eases off.
    const turned = dirKey !== this.lastKeyDir;
    // Letting go of a diagonal: the two keys never come up at quite the same
    // moment, and the one still held for those few milliseconds isn't a turn
    // (it made the walk jerk aside and back). Give the other key a moment.
    const [ldx, ldy] = this.lastKeyDir.split(",").map(Number);
    const easing = turned && ldx !== 0 && ldy !== 0 && (dx === 0 || dy === 0) && (dx === ldx || dy === ldy);
    if (easing && wallNow - this.keyUpAt < KEY_RELEASE_GRACE_MS) return;
    const due = turned || remaining < Math.max(steps / 2, brakeRoom);
    if (!due || (!turned && wallNow - this.lastKeySend < KEY_RESEND_MS)) return;
    // Plan from exactly where the new stretch will start (the tile we're
    // stepping into, as moveTo splices it), so the walk goes dead straight
    // the way the keys point instead of cutting back toward another line.
    const now = this.socket?.clock.now() ?? 0;
    const cur = self.currentMotion;
    const sp = cur ? splice(cur, now) : null;
    // (Turning barely into a step, from the tile just left: moveTo turns there.)
    const from = sp ? (turned && sp.into < TURN_EARLY ? sp.prev : sp.next) : cur && now <= cur.t0 ? cur.path[0] : self.destination;
    // Rowing, the keys steer over the water.
    const ground = this.boat?.captain === this.selfId && this.waterMap ? this.waterMap : this.scene.map;
    const target =
      stepTarget(ground, from, dx, dy, steps) ??
      (dx && dy ? stepTarget(ground, from, dx, 0, steps) ?? stepTarget(ground, from, 0, dy, steps) : null);
    if (!target) return;
    // Already headed there (up against something, the stretch can't reach
    // further): asking again would only re-plan the same walk and nudge it.
    if (!turned && target.x === self.destination.x && target.y === self.destination.y) return;
    this.lastKeyDir = dirKey;
    this.lastKeySend = wallNow;
    this.moveTo(target, false);
  }

  // ---- frame -------------------------------------------------------------

  /** Watching the arena on a TV: the banner over it, and the way back home. */
  private watchBanner: HTMLElement | null = null;
  /** When you last rode out of the skatepark (its board, straight onto your own). */
  private leftParkAt = -Infinity;
  /** Skating in the park last frame, and whether you were riding your own board before it. */
  private skatingWas = false;
  private rodeBefore = false;

  /**
   * Your everyday skateboard, ready under you while you skate the park (so
   * riding out of it is instant: no wait for it): on as you start; off again
   * if you stop in the park and weren't riding before.
   */
  private boardReady() {
    const on = !!this.skate?.capturing;
    if (on === this.skatingWas) return;
    this.skatingWas = on;
    // (On or off a board, nothing's still held: a key from before doesn't carry on steering after.)
    this.keys.clear();
    this.lastKeyDir = "";
    const rides = this.ui.rides;
    if (on) {
      this.rodeBefore = rides.riding;
      const board = rides.owned().find((v) => v.meta.code === SKATEBOARD);
      if (board && !rides.riding) void this.rideOn(board, true);
    } else if (performance.now() - this.leftParkAt > 1500 && !this.rodeBefore && rides.riding) void this.rideOn(null, true);
  }

  /** On a TV, the view held: the arena's whole ring (paintball's held by the match itself). */
  private tvView(): { w: number; h: number } | null {
    return this.place.watch && this.place.watch.channel !== 1 ? (this.arena?.tvView() ?? { w: 26, h: 19 }) : null;
  }

  private watching() {
    if (!this.place.watch) return;
    if (this.self) this.self.ghost = true;
    // The whole ring in view, whatever the screen (the arena's 22 × 15, and its walls).
    this.scene.lockView(this.tvView());
    if (this.watchBanner) return;
    const b = document.createElement("div");
    b.className = "place-banner watch-banner";
    const back = document.createElement("button");
    back.className = "small";
    back.textContent = "🏠 Back home";
    back.onclick = () => this.events.onWatch(this.place.watch?.back ?? null, true);
    b.append(this.place.watch.channel === 1 ? "📺 Paintball, live from the Splat Yard. " : "📺 Watching the arena, live. ", back);
    if (this.place.watch.channel === 1) this.paintball?.setTv(true);
    else this.arena?.setTv(true);
    document.body.appendChild(b);
    // (Nobody there to hear you, nowhere to walk: the chat and the emotes are put away.)
    document.body.classList.add("watching-tv");
    this.watchBanner = b;
  }

  private update() {
    const wallNow = performance.now();
    const serverNow = this.socket?.clock.now() ?? 0;
    this.watching();
    this.boardReady();
    this.offRideForGames();
    this.boardAlways();
    this.boardArrive();
    this.keyboardMove(wallNow);
    // The arena first: it places the fighters, so they're drawn (and the camera follows) where their gear is.
    this.arena?.update(serverNow, wallNow);
    this.paintball?.update(serverNow, wallNow);
    // The skatepark: skaters on their boards (yours, and everyone's).
    this.skate?.update(wallNow);
    this.golf?.update(wallNow);
    if (this.paintball) {
      // Out on the field, everyone sees the same stretch of it, whatever their screen.
      // (Watching on a TV: what's on, all of it in view.)
      this.scene.lockView(this.paintball.capturing ? PB_VIEW : (this.paintball.spectateView() ?? this.tvView()));
      this.paintball.frameView(this.scene.lockedPx);
    }

    // Move the camera first so every label is placed against this frame's view.
    const self = this.self;
    if (self) {
      self.update(serverNow, wallNow);
      // (Following where we're drawn, not the walk's own spot: that jumps a
      // little when a turn re-plans it, and the drawing blends it out.)
      // (In the city there's the arena and the paintball yard both: the yard's
      // camera only while you're playing or spectating it, else the arena's.)
      const pb = this.paintball && (this.paintball.capturing || this.paintball.spectatingNow) ? this.paintball : null;
      this.scene.follow(pb ? pb.camera(self.shown) : this.arena ? this.arena.camera(self.shown) : self.shown);
      this.scene.world.visible = true;
      this.selfSeen = wallNow;
      this.ui.minimap.update(self.pos, self.moving ? this.route : null, wallNow, this.heading, this.others);
    }
    // (Connected, but our own avatar never came: show the place anyway, and say so.)
    if (!self && !this.scene.world.visible && wallNow - this.selfSeen > 5000) {
      console.warn("no avatar of ours from the server after 5 s: showing the world anyway");
      this.scene.world.visible = true;
    }
    this.swingAll(wallNow);
    for (const a of this.avatars.values()) a.update(serverNow, wallNow);

    // (Which names show, ten times a second: plenty.)
    if (self && wallNow - this.namesAt > 100) {
      this.namesAt = wallNow;
      const others = [...this.avatars.values()].filter((a) => a !== self && !a.nameOff);
      others.sort((a, b) => dist2(a.pos, self.pos) - dist2(b.pos, self.pos));
      // Nearest first; a name that would overlap a nearer one waits its turn.
      const shown = [self.nameBox()];
      others.forEach((a, i) => {
        const box = a.nameBox();
        a.showName = i < MAX_NAMES && !shown.some((b) => Math.abs(b.y - box.y) < 15 && b.x0 < box.x1 + 4 && box.x0 < b.x1 + 4);
        if (a.showName) shown.push(box);
      });
      this.hud.setNearby(this.avatars.size);
    }
    this.scene.update();
    // Placing furniture: a see-through preview of it where it would go.
    const placing = this.ui.place.item;
    if (placing && this.hover) {
      const p = this.scene.screenToWorld(this.hover.x, this.hover.y);
      const spot = this.props.spotFor(p.x, p.y, placing.key, this.ui.place.rot);
      this.props.ghostAt(spot.x, spot.y, placing.key, spot.rot);
    } else this.props.hideGhost();
    // The leaderboards, fresh every minute while their signs are about.
    if (this.leaderSigns && wallNow - this.leadersAt > 60_000) {
      this.leadersAt = wallNow;
      const signs = this.leaderSigns;
      void this.ui.leaders.load(30_000).then(() => signs.update(this.ui.leaders.data)).catch(() => {});
    }
    this.drones?.update(wallNow);
    this.props.update(wallNow, (id) => (id === FRANCY_ID ? this.francy?.rodTip : this.avatars.get(id)?.rodTip) ?? null);
    this.ambient.update(this.app.ticker.deltaMS, wallNow);
    // The settings: night falling or not, the weather, the colour grade, name tags.
    this.daynight.alwaysDay = !settings.daynight;
    this.daynight.setGraded(settings.quality === "high" || settings.vibrant || settings.shaders === "vibrant");
    // The shaders (real shadows) and water reflections: each its own setting.
    const shaded = settings.shaders !== "off";
    const fx = shaded || settings.reflections;
    if (fx && !this.worldFx) this.worldFx = new WorldFx(this.scene, this.scene.map);
    if (this.worldFx) {
      // (In a home, shadows from its lights that are on.)
      this.worldFx.roomLights = this.zoneId === "home" ? () => this.props.lightsOn() : null;
      this.worldFx.shade = shaded && settings.shadows;
      this.worldFx.hazeOn = shaded;
      this.worldFx.quality = settings.shadowQuality;
      this.worldFx.reflect = settings.reflections;
    }
    if (!fx && this.worldFx) {
      this.worldFx.destroy();
      this.worldFx = null;
    }
    this.worldFx?.update(wallNow, this.daynight.hour(), this.daynight.outdoors ? this.daynight.dark : 0, this.daynight.outdoors);
    // Shine: the sky in the windows, the chrome glinting.
    if (settings.shine && !this.shineFx) this.shineFx = new ShineFx(this.scene);
    if (!settings.shine && this.shineFx) {
      this.shineFx.destroy();
      this.shineFx = null;
    }
    if (this.shineFx) {
      const hour = this.daynight.hour();
      const sky = skyAt(hour, this.scene.airKind);
      const rgb = (c: number): [number, number, number] => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
      const out = this.daynight.outdoors;
      this.shineFx.update({ top: out ? rgb(sky.horizon) : [0.9, 0.86, 0.78], low: out ? rgb(sky.mid) : [0.6, 0.55, 0.5] }, out ? 1 - this.daynight.dark * 0.7 : 0.55, (this.self?.pos.x ?? 0) * TILE, wallNow / 1000);
    }
    // Realistic water: its own setting.
    this.scene.waterOn(settings.water, this.daynight.hour(), this.daynight.outdoors ? this.daynight.dark : 0, wallNow);
    this.pond?.setRealWater(settings.water);
    this.weather.enabled = settings.weather;
    this.labels.style.visibility = settings.names ? "" : "hidden";
    this.daynight.update();
    this.milestones.update(wallNow, this.daynight.dark);
    this.ball?.update(serverNow);
    this.weather.update(wallNow, this.daynight.clockHour());
    this.scene.setAir(this.daynight.hour(), this.daynight.dark, this.weather.kind, this.daynight.tint);
    this.critters.update(wallNow, this.daynight.dark);
    if (this.natureFx) {
      this.natureFx.update(wallNow, this.daynight.dark);
      if (wallNow > this.natureLoadAt) {
        // What's out changes every ten minutes (bugs) or two hours (mushrooms): look now and then.
        this.natureLoadAt = wallNow + 45_000;
        void this.ui.forage.load().catch(() => {});
      }
      this.checkStalk(wallNow);
    }
    this.cat?.update(Date.now());
    this.petLife.update(wallNow);
    if (this.careScenes.length) this.careScenes = this.careScenes.filter((c) => c.update(wallNow));
    if (wallNow > this.petButtonAt) {
      this.petButtonAt = wallNow + 4000;
      this.showPetButton();
    }
    if (this.caretaker) {
      this.caretaker.update(Date.now(), wallNow);
      this.caretakerChat(wallNow);
    }
    this.clerk?.update(Date.now(), wallNow);
    this.scooby?.update(Date.now(), wallNow);
    this.stepDive(wallNow);
    this.skateShop?.update(Date.now(), wallNow);
    this.trainer?.update(Date.now(), wallNow);
    // A lesson waiting: into the park, and on your board.
    const me = this.self;
    if (this.rideWhenIn && me && this.skate && (!this.skate.capturing || this.skate.street) && this.skate.inPark(me.pos.x, me.pos.y)) {
      this.skate.start(this.rideWhenIn);
      this.rideWhenIn = null;
    }
    this.rouletteFx?.update();
    this.francy?.update(Date.now(), wallNow);
    if (this.libraryRoom) {
      this.libraryRoom.update(performance.now());
      this.libraryArrived();
    }
    this.danceFloor(serverNow);
    this.checkEntering();
    this.checkLeaving();
    this.sky.update(wallNow, this.daynight.dark > 0.5);
    if (this.boat && wallNow > this.boatChipAt) {
      this.boatChipAt = wallNow + 5000;
      this.showBoatChip();
    }
    if (this.following !== null && wallNow > this.followCheckAt) {
      this.followCheckAt = wallNow + 350;
      this.followStep();
    } else if (carried.leader && carried.leader.left !== this && wallNow > this.followCheckAt) {
      this.followCheckAt = wallNow + 350;
      this.findLeader();
    }
    if (this.campfire) {
      const at = this.campfire.at;
      this.campfire.update(wallNow, !!self && self.state === SITTING && Math.hypot(self.pos.x - at.x, self.pos.y - at.y) <= 3);
    }
    if (wallNow > this.ringCheckAt) {
      this.ringCheckAt = wallNow + 400;
      // The fairy ring is found by walking into the hidden clearing.
      if (self && this.fairyRing && Math.hypot(self.pos.x - this.fairyRing.x, self.pos.y - this.fairyRing.y) < 1.6 && !found().has("fairy_ring")) {
        this.discover("fairy_ring", DISCOVERIES.fairy_ring);
      }
      if (self) this.checkNook(self.pos);
      this.checkTestRide();
      this.closeIfWalkedAway();
    }
    this.ui.sound.update(wallNow, { dark: this.daynight.dark, weather: this.weather.kind });
    this.catches.update(wallNow);
    this.petGains.update(wallNow);
    this.flops.update(wallNow, (id) => this.avatars.get(id)?.rodTip ?? null);
    // The lure's preview goes once its menu does (thrown, or closed), and
    // both go as soon as we walk off somewhere (keys, or a walk elsewhere).
    if (this.lures.previewing) {
      const from = this.lureMenuFrom;
      const walked = !!self && !!from && (this.keys.size > 0 || self.destination.x !== from.x || self.destination.y !== from.y);
      if (!this.ui.menu.open || walked) this.closeLureMenu();
    }
    this.lures.update(serverNow, wallNow);
    this.lucky.update(serverNow, wallNow);
    this.updatePetWays(wallNow);
    this.updatePetPlay(wallNow);
    this.lab?.update(wallNow, serverNow);
    this.fountain?.update(wallNow);
    this.pond?.update(performance.now());
    // (Divers not heard from in a while: back in sight.)
    for (const [id, at] of this.underwater) {
      if (performance.now() - at < 4000) continue;
      this.avatars.get(id)?.setFade(1);
      this.underwater.delete(id);
    }
    this.laneBalls.update(wallNow);
    this.poolLive?.update(performance.now());
    if (wallNow > this.playingCheckAt) {
      this.playingCheckAt = wallNow + 300;
      this.markPlayers();
    }
    // (The Vespa has an engine; a board, its wheels' rumble.)
    const onVespa = self?.info.vehicle === VESPA;
    sfx.skate.update(!!self?.riding && !onVespa, wallNow);
    // (Its engine follows how fast it's going, and whether that's rising or falling.)
    const ride = onVespa ? self?.currentMotion : null;
    sfx.vespa.update(onVespa, ride ? speedAt(ride, serverNow) / rideTopSpeed(VESPA_SPEED_X10) : 0, wallNow);
    // The jam pads go away when you walk off from the bandstand.
    if (this.jam?.open && self) {
      const b = this.scene.map.objects.find((o) => o.kind === "bandstand");
      if (b && cheb({ x: Math.round(self.pos.x), y: Math.round(self.pos.y) }, { x: b.x + 2, y: b.y + 1 }) > 7) this.jam.hide();
    }
    if (this.screen && self) {
      const c = this.screen.center;
      this.screen.update(serverNow, Math.abs(c.x - self.pos.x) < 30 && Math.abs(c.y - self.pos.y) < 20);
    }
    // Stop following a game once we've wandered off.
    if (this.chess.open && self) {
      const t = this.furniture.tables.get(this.chess.table);
      if (t && Math.hypot(self.pos.x - t.tile.x, self.pos.y - t.tile.y) > WATCH_RANGE) this.chess.hide();
    }
  }

  destroy() {
    this.watchBanner?.remove();
    document.body.classList.remove("watching-tv");
    this.drones?.destroy();
    this.worldFx?.destroy();
    this.socket?.close();
    this.clearAvatars();
    for (const d of this.disposers) d();
    this.chess.el.remove();
    this.daynight.destroy();
    this.milestones.destroy();
    this.weather.destroy();
    this.critters.destroy();
    this.caretaker?.destroy();
    for (const c of this.careScenes) c.end();
    this.careScenes = [];
    this.petLife.destroy();
    this.houseFronts?.destroy();
    this.yardStands?.destroy();
    this.ui.decorate.hide();
    this.clerk?.destroy();
    this.scooby?.destroy();
    this.scooby = null;
    this.scubaShop?.hide();
    this.scubaShop?.el.remove();
    this.scubaShop = null;
    if (this.ui.scuba.open) this.ui.scuba.stop();
    this.diving = null;
    this.libraryRoom?.destroy();
    this.ui.shelf.hide();
    this.ui.bookCard.hide();
    this.ui.catalogue.hide();
    this.rpsPicker.destroy();
    this.pool?.destroy();
    this.jukebox?.music.stop();
    this.jukebox?.panel.destroy();
    this.poolLive?.destroy();
    this.bowling?.destroy();
    this.arena?.destroy();
    this.paintball?.destroy();
    this.skate?.destroy();
    this.golf?.destroy();
    this.skateShop?.destroy();
    this.trainer?.destroy();
    this.skateShopPanel?.hide();
    this.skateShopPanel?.el.remove();
    this.arcade?.destroy();
    this.fisherman?.destroy();
    this.francy?.destroy();
    this.pond?.destroy();
    this.docks?.destroy();
    this.docks = null;
    this.scene.standHeight = () => 0;
    this.leaderSigns?.destroy();
    this.leaderSigns = null;
    this.pond = null;
    this.catches.destroy();
    this.petGains.destroy();
    this.flops.destroy();
    this.lures.destroy();
    this.lucky.destroy();
    this.lab?.destroy();
    this.fountain?.destroy();
    this.laneBalls.destroy();
    this.danceBot?.destroy();
    this.prizes?.destroy();
    document.body.classList.remove("woozy");
    window.clearTimeout(this.soberTimer);
    this.campfire?.destroy();
    this.sky.destroy();
    this.ui.offer.hide();
    this.hud.setBoat(null);
    this.hud.setFollow(null);
    document.body.classList.remove("in-nook");
    this.hud.setChatHint(null);
    for (const p of [this.ui.bottles, this.ui.wish]) p.hide();
    for (const p of [this.ui.welcomePanel, this.ui.founders]) p.hide();
    for (const p of [this.ui.plot, this.ui.menu, this.ui.market, this.ui.easel, this.ui.word, this.ui.townhall, this.ui.story]) p.hide();
    this.ui.reel.stop();
    this.ui.place.hide();
    this.ui.minimap.setMap(null);
    this.ui.hud.setExit(null);
    this.app.stage.removeChild(this.scene.world);
    this.scene.destroy();
  }
}

function dist2(a: TileXY, b: TileXY) {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

function loadMood(): number {
  try {
    return Number(localStorage.getItem("commons.mood") ?? 0) || 0;
  } catch {
    return 0;
  }
}
