// Scuba diving (Scooby the Scuba Diver's gear): down into a pond, side on.
// You start at the shallow end, on the left, and the pond goes on to the
// right and down: the scrap the magnet would bring up lies half sunk in the
// mud along the bottom (click it to take it), fish wander about (harpoon
// them), and your air runs down all the while. Come up (anywhere at the
// surface) with what you've got, or black out down there and lose the lot.
//
// The deeper, the worse. The light from above thins to nothing; the water
// goes from green to black and closes in round your lamp; things drift past
// in it. And in every pond bigger than the little ones, the Wels catfish
// lives on the bottom: it lurks out in the dark, comes to look at you from
// just past where your lamp reaches (its eyes, sometimes, catching the
// light), circles, stops dead, darts in and turns away, and, when it's
// ready, its eyes flare, its mouth opens and it comes for you. A harpoon in
// it sends it thrashing off into the dark; enough of them and it's yours.
//
// The server set the dive down (what's on the bottom, the fish, the air);
// this only says which of them you came back up with.

import * as fx from "../ambient/scubasfx";
import type { ScubaDive } from "../economy";
import { bigFishCanvas } from "../world/fish";
import { itemIconUrl } from "../world/items";
import { SCUBA_KIT_CODE, avatarCanvas } from "../world/art";
import { el, isTyping } from "./panels";
import { PondLife } from "./scubalife";
import { type LevHost, Leviathan } from "./leviathan";

/** The view: this many px high (its width follows the screen), drawn big, pixel for pixel. */
const VH = 270;
/** How the ponds differ: how far across, how deep the bottom gets (px, and in metres), and how dark it can go. */
const PONDS = {
  small: { w: 1100, base: 210, metres: 5, dark: 0.55, name: "The Little Pond" },
  medium: { w: 1900, base: 420, metres: 12, dark: 0.9, name: "The Pond" },
  large: { w: 5200, base: 820, metres: 48, dark: 0.98, name: "The Lake" },
} as const;
export type PondSize = keyof typeof PONDS;
/** The harpoons by tier: how fast it flies (px/s), how far, how hard it hits, how long to reload (s). */
const HARPOON = [
  { speed: 240, range: 170, damage: 1, reload: 1.1 },
  { speed: 310, range: 210, damage: 2, reload: 0.85 },
  { speed: 400, range: 255, damage: 3, reload: 0.6 },
];
/** How fast you swim (px/s) in your flippers (none, then by tier). */
const SWIM = [43, 52, 63, 75];
/** How long (s) of steady swimming to get up to full speed, and how much a turn costs you of it. */
const STRIDE_UP = 4.2;
/** The tools' cooldowns (s). */
const DASH_CD = 12;
/** The harpoon as a grapple: how fast it reels you in at full pull (px/s), and how quickly it gets there. */
const GRAPPLE_SPEED = 300;
const GRAPPLE_RAMP = 560;
const SONAR_CD = 26;
/** Your hearts: a bite from the plain catfish takes one, the orange-eyed two, the red-eyed all three. */

/** How near (px) a thing on the bottom has to be to take it. */
const REACH = 46;
/** The Wels catfish: its health (medium pond, the lake), how long, and what a bite costs (s of air). */
const WELS_HP = { medium: 18, large: 26 };
const WELS_LEN = { medium: 180, large: 236 };
const BITE_AIR = 12;
/**
 * Its sizes (the server says which): the plain one; an orange-eyed one, bigger
 * and bolder; and the red-eyed one, huge, and hardly afraid of anything.
 * How much longer and tougher, how aggressive (sooner back, quicker in, less
 * warning, bites harder, hides less), and its eyes.
 */
const WELS_SIZES = [
  { scale: 1, hp: 3, aggr: 1, bite: 1, eye: [235, 250, 190], halo: [200, 230, 140] },
  { scale: 1.3, hp: 4.05, aggr: 1.45, bite: 1.3, eye: [255, 186, 80], halo: [255, 130, 30] },
  { scale: 1.72, hp: 5.4, aggr: 2, bite: 1.65, eye: [255, 70, 52], halo: [255, 24, 12] },
  // The Abyssal: only in the lake, seldom; a different thing altogether, enormous, eel-long, cold-eyed.
  { scale: 3.3, hp: 3.2, aggr: 1.7, bite: 2, eye: [215, 245, 255], halo: [110, 200, 255] },
] as const;
/** What it's called, by size (shown over its health as it comes for you). */
const WELS_NAMES = ["Wels Catfish", "Ember-Eye", "The Red Maw", "THE ABYSSAL"];
/** The treasure chest's lock: how many pins to set, how fast the pick goes round (rad/s) each, half the sweet spot (rad), and your bobby pins. */
const LOCK_PINS = 2;
const LOCK_SPEED = [3.4, 4.2];
const LOCK_SWEET = 0.11;
const BOBBY_PINS = 3;
/** Rarity colours (as the game's): white, green, blue, purple, gold, red. */
const RARITY = ["#ffffff", "#5fe07a", "#4fa8ff", "#b46bff", "#ffd23f", "#ff3b3b"];

/** What's in the pond, as the game knows it (item art and names). */
export interface Thing {
  id: number;
  key: string;
  kind: string;
  name: string;
  rarity: number;
}

export interface Dived {
  /** Which of the dive's junk and fish came up (by their place in its lists); the catfish. */
  junk: number[];
  fish: number[];
  wels: boolean;
  /** The treasure chest, picked open. */
  chest: boolean;
  /** Blacked out down there: none of it came up. */
  lost: boolean;
  /** How the dive went, for the summary. */
  stats?: { time: number; depth: number; closeCalls: number; escapes: number; hits: number; flares: number; slain: string | null };
}

export interface DiveSetup {
  dive: ScubaDive;
  pond: PondSize;
  junk: Thing[];
  fish: Thing[];
  wels: Thing | null;
  /** A treasure chest on the bottom (its coins, and what else is in it), if there's one. */
  chest?: { coins: number; items: Thing[] } | null;
  /** -1: none; else 0–2. */
  harpoon: number;
  flippers: number;
  kit: number;
  /** Who's diving: their look and what they wear (they dive as themselves, in the scuba kit). */
  look: number;
  style: number;
  /** The time outside: how dark it is (0 day, 1 night), and the hour (for the sun low, at either end of the day). */
  dark: number;
  hour: number;
}

/** What glows in the deep of each pond: the little ponds' algae yellowish, the Pond's green, the Lake's pale blue. */
const GLOW = { small: [255, 226, 110], medium: [120, 255, 140], large: [130, 220, 255] } as const;

/** How each kind of fish gets about: in shoals, nosing up to you, hunting the fry, or grubbing along the bottom. */
type Way = "shoal" | "curious" | "hunter" | "bottom" | "drift" | "angler";
const WAYS: Record<string, Way> = {
  minnow: "shoal",
  perch: "shoal",
  bluegill: "shoal",
  rainbow_trout: "shoal",
  carp: "curious",
  golden_koi: "curious",
  moonfish: "curious",
  arowana: "curious",
  pike: "hunter",
  bass: "hunter",
  electric_eel: "hunter",
  catfish: "bottom",
  sturgeon: "bottom",
};

/** A diver as they are, in the scuba kit (mask, snorkel, tank): each frame of a kick (still, then the two kicks). */
function diverFrames(look: number, style0: number): HTMLCanvasElement[] {
  const style = (style0 & ~(0xff << 16)) | (SCUBA_KIT_CODE << 16);
  return ([1, 0, 2] as const).map((frame) => {
    // (Over a full-body suit too: `avatarCanvas` puts the kit on over it.)
    return avatarCanvas(look, frame, style >>> 0);
  });
}

/** A bobby pin, in pixels (7 by 16): two dark steel prongs, the wavy one and the straight, a bright bend at the top. */
let pinUrl = "";
function bobbyPin(): string {
  if (pinUrl) return pinUrl;
  const rows = [
    "..oo...",
    ".oWWo..",
    "oW..Wo.",
    "oS..So.",
    "oS..So.",
    ".oSoSo.",
    "oS.oSo.",
    ".oSoSo.",
    "oS.oSo.",
    ".oSoSo.",
    "oS.oSo.",
    ".oSoSo.",
    "oS.oSo.",
    ".o.oSo.",
    "...oSo.",
    "....o..",
  ];
  const col: Record<string, string> = { o: "#1c1f26", S: "#7f8a99", W: "#d8e0ea" };
  const c = document.createElement("canvas");
  c.width = 7;
  c.height = 16;
  const g = c.getContext("2d")!;
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (!col[ch]) return;
    g.fillStyle = col[ch];
    g.fillRect(x, y, 1, 1);
  }));
  pinUrl = c.toDataURL();
  return pinUrl;
}

// ---- seeded randomness, so a dive's pond is the same all through it ----

function rng(seed: string): () => number {
  let h = 1779033703;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const mixRgb = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(lerp(v, b[i], t)));
const rgb = (c: number[], a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const angleTo = (a: number, b: number, k: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
};

/** The water's colour at depth `d` (0 the surface, 1 the deepest): sunlit teal, green murk, black. */
const WATER = [
  [0, [104, 184, 170]],
  [0.18, [56, 132, 120]],
  [0.45, [22, 58, 54]],
  [0.7, [7, 22, 22]],
  [0.88, [2, 8, 9]],
  [1, [0, 2, 3]],
] as const;
function waterAt(d: number): number[] {
  for (let i = 1; i < WATER.length; i++) {
    if (d <= WATER[i][0]) {
      const [d0, c0] = WATER[i - 1];
      const [d1, c1] = WATER[i];
      return mixRgb([...c0], [...c1], (d - d0) / (d1 - d0));
    }
  }
  return [...WATER[WATER.length - 1][1]];
}

// ---- what's down there ----

interface Junk {
  index: number;
  thing: Thing;
  img: HTMLImageElement;
  x: number;
  y: number;
  /** How far sunk (0–1); taken (flying to you), or got. */
  sunk: number;
  taken: number;
  got: boolean;
  /** Bitten out of your bag: drifting down to the bottom again. */
  falling: boolean;
  vy: number;
  /** The grass it's hidden in (its place in `weeds`), if any. */
  hide?: number;
  /** Found by your sonar: marked a while (s). */
  ping?: number;
}

interface Fish {
  index: number;
  thing: Thing;
  img: HTMLImageElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  speed: number;
  /** Where it likes to be (y), and where it's wandering to. */
  band: [number, number];
  goal: { x: number; y: number };
  dead: number;
  got: boolean;
  scared: number;
  way: Way;
  /** What it's doing (looking at you, resting, after a fry), and for how long yet. */
  mood: "wander" | "inspect" | "rest" | "hunt" | "nibble";
  moodT: number;
  /** A rare one's home in the deep (it keeps near it, low by the bottom); null: anywhere at its depth. */
  home: number | null;
}

/** Little fish about, for life: not to be caught. */
/** What a stand of weed is: short grass, tall ribbon weed, feathery fern, reeds (the shallows), glowing algae (the deep). */
type WeedKind = "grass" | "ribbon" | "fern" | "reed" | "glow";

interface Weed {
  kind: WeedKind;
  x: number;
  y: number;
  /** Its blades: where across, how tall, their sway's phase, their shade. */
  blades: { dx: number; h: number; ph: number; shade: number }[];
  /** How far it's parted (springing: 0 standing, 1 swept aside), and how fast that's changing. */
  part: number;
  pv: number;
  /** Down in the deep, glowing; in front of you as you swim through it. */
  glow: boolean;
  front: boolean;
}

interface Rock {
  x: number;
  y: number;
  r: number;
  shade: number;
}

interface Prop {
  kind: "log" | "tire" | "cart" | "boat" | "anchor" | "bones" | "diver";
  x: number;
  y: number;
  tilt: number;
}

interface Mote {
  x: number;
  y: number;
  vy: number;
  size: number;
  life: number;
}

interface Bubble {
  x: number;
  y: number;
  r: number;
  vy: number;
  wob: number;
}

interface Puff {
  x: number;
  y: number;
  r: number;
  life: number;
  max: number;
  color: number[];
}

type WelsState = "away" | "lurk" | "stalk" | "sneak" | "still" | "feint" | "windup" | "lunge" | "retreat" | "hide" | "ambush" | "charge" | "grab" | "dead";

/** The Wels catfish: a head that moves, and a spine that follows it. */
interface Wels {
  state: WelsState;
  timer: number;
  hp: number;
  max: number;
  len: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  /** Its spine, head first: each point a fixed spacing behind the last. */
  spine: { x: number; y: number }[];
  /** How bright its eyes are (0–1), how open its mouth, how visible it is at all. */
  eyes: number;
  mouth: number;
  seen: number;
  /** Which way round it circles you, the angle it's at, how far off. */
  orbit: number;
  angle: number;
  /** Where the lunge is aimed. */
  aim: { x: number; y: number };
  /** Struck: shaking. */
  shake: number;
  wave: number;
  nextGroan: number;
  /** How much of it's come out of the murk (0: only its eyes; 1: all of it, nose to tail), and how long you've had your lamp on it. */
  reveal: number;
  watched: number;
  /** Hit you this lunge already. */
  bit: boolean;
  got: boolean;
  /** Which size it is (`WELS_SIZES`), and whether you've had your first good look at it this time round. */
  size: number;
  spotted: boolean;
  /** How long yet it only watches you (s) before it'll come for you, this time round. */
  calm: number;
  /** Just came for you: how long (s) before it may again. */
  rest: number;
  /** Its eyes flaring as it looks at you (s left): the moment a shot will scare it off. */
  glare: number;
  nextGlare: number;
  /** Coming for you: shots taken, and how many it'll take to drive it off. */
  hitsTaken: number;
  hitsNeed: number;
  /** (The Abyssal) its eye, opening in the dark near you: where, and how long yet. */

  /** The attack it's making (a lunge from in front, a charge across from the dark, up from under you); whether it's given itself away yet; how near it came; lit by your sonar (s). */
  attack: "lunge" | "charge" | "ambush";
  /** Harpoons left in it (where along it, which side), and when it was last struck. */
  stuck: { i: number; side: number; a: number }[];
  lastHit: number;
  told: boolean;
  closest: number;
  pinged: number;
  /** Enraged (0 not … 1 beside itself), fading slowly: far more aggressive, blood-red eyes. */
  rage: number;
}

/** The chest on the bottom: where, the lid (0 shut, 1 open), and whether it's yours, or jammed for good. */
interface Chest {
  x: number;
  y: number;
  lid: number;
  got: boolean;
  jammed: boolean;
  pins: number;
}

/** Picking the chest's lock: the pick going round, where the sweet spot is, how many pins are set. */
interface Lock {
  a: number;
  dir: number;
  zone: number;
  set: number;
  flash: number;
  bad: number;
}

/** One pass of something enormous, far off in the murk behind everything. */
/** What one diver's game runs for everyone: the fish, the catfish, the Abyssal, the gloom fish. */
type Run = "f" | "w" | "l" | "g";
const RUNS: Run[] = ["f", "w", "l", "g"];

interface Ghost {
  x: number;
  y: number;
  dir: number;
  life: number;
  max: number;
  scale: number;
}

interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  out: number;
  back: boolean;
  stuck: number;
  hit: boolean;
}

export class ScubaGame {
  private el = el("div", "scuba");
  private canvas = el("canvas", "scuba-view");
  private ctx = this.canvas.getContext("2d")!;
  private dark = document.createElement("canvas");
  private dctx = this.dark.getContext("2d")!;
  // The HUD, over it.
  private airBar = el("div", "scuba-air-fill");
  private airText = el("span", "scuba-air-text");
  private o2 = el("div", "scuba-o2");
  private count = el("div", "scuba-count");
  private lastCount = -1;
  /** The pond's life, beyond what's to be taken; who you are, drawn swimming (by kick frame). */
  private life: PondLife | null = null;
  private diverArt: HTMLCanvasElement[] = [];
  /** How deep you've been this dive (for coming back up to mean getting out). */
  private deepest = 0;
  private amb: { set: (shallow: number, deep: number) => void; stop: () => void } | null = null;
  private depthText = el("div", "scuba-depth");
  private haulText = el("div", "scuba-haul");
  // Its health, over the screen while it's on you.
  private bossEl = el("div", "scuba-boss");
  private bossName = el("div", "scuba-boss-name");
  private bossFill = el("div", "scuba-boss-fill");
  private bossPips = el("div", "scuba-boss-pips");
  /** The dive so far, for the summary at the end. */
  private stats = { closeCalls: 0, escapes: 0, hits: 0, flares: 0, slain: null as string | null };
  /** (The lake's) the wreck on the bottom, round the chest. */
  private wreck: { x: number; y: number } | null = null;
  /** The Abyssal, in the lake (now and then, instead of the catfish), and what it's told of the dive this frame. */
  private lev: Leviathan | null = null;
  private lh: LevHost | null = null;
  /** How close it is, as you'd feel it (0–1); found by your sonar (s); its body taken. */
  private levClose = 0;
  private levPing = 0;
  private levGot = false;
  /** Whose grip you're in. */
  private grabBy: "wels" | "lev" = "wels";
  private reloadBar = el("div", "scuba-reload-fill");
  private msg = el("div", "scuba-msg");
  private card = el("div", "scuba-card");
  private veil = el("div", "scuba-veil");
  private raf = 0;
  private VW = 480;

  private setup: DiveSetup | null = null;
  private done: ((r: Dived) => void) | null = null;
  private rand: () => number = Math.random;
  private W = 1000;
  private bed: Float32Array = new Float32Array(1);
  private maxBed = 400;
  private pondDark = 0.9;
  private metres = 10;

  private t = 0;
  private last = 0;
  private air = 60;
  private airMax = 60;
  private phase: "intro" | "play" | "out" | "blackout" | "gone" = "gone";
  private phaseT = 0;

  // You.
  private x = 40;
  private y = 20;
  private vx = 0;
  private vy = 0;
  private facing = 1;
  private tilt = 0;
  private kick = 0;
  private keys = { l: false, r: false, u: false, d: false };
  private mouse = { x: 0, y: 0, on: false };
  private hold = false;
  private reload = 0;
  private shot: Shot | null = null;
  private hurt = 0;
  private shake = 0;
  private bag: { kind: "junk" | "fish" | "wels" | "chest"; index: number }[] = [];
  /** Others down in the same pond: where they are (and are heading), their pose, their pictures, when last heard of. */
  private others = new Map<number, { x: number; y: number; tx: number; ty: number; pose: number; tilt: number; seen: number; art: HTMLCanvasElement[]; name: string; shot: number[] | null; sx: number; sy: number; t0: number; synced: boolean; noise: number; lamp: boolean; held: boolean }>();
  /**
   * Diving together: who you are (your player id, set by the game), and what
   * your dive tells the others' (`onSync`, a few times a second). Each
   * creature is run by one diver's game for everyone (`own`: the fish, the
   * catfish, the Abyssal, the gloom fish), the others' following it; the
   * catfish, the Abyssal and the gloom fish go over to whoever they're nearest
   * (while they're not in the middle of something), so they come for anyone.
   */
  me = 0;
  onSync: ((data: string) => void) | null = null;
  private syncAt = 0;
  private t0 = 0;
  private own: Record<Run, number> = { f: 0, w: 0, l: 0, g: 0 };
  /** The last word on what someone else runs: each fish, the catfish, the gloom fish (where it was, when that was heard). */
  private farFish = new Map<number, { x: number; y: number; vx: number; vy: number; h: number }>();
  private farW: { x: number; y: number; heading: number; eyes: number; mouth: number; seen: number; reveal: number } | null = null;
  /** When each last changed hands (so nothing's passed back and forth), and whether you've been told it has someone. */
  private ownAt: Record<Run, number> = { f: 0, w: 0, l: 0, g: 0 };
  private toldHeld = false;
  private farG: { x: number; y: number } | null = null;
  /** Your shots into what someone else runs, to go with the next sync. */
  private outbox: { hw: number[][]; hl: [string, number][]; hg: number } = { hw: [], hl: [], hg: 0 };
  /** Where you are, to be passed on to the others (x, y, pose, tilt, state: 0 you've come up). */
  onMove: ((x: number, y: number, pose: number, tilt: number, state: number) => void) | null = null;
  private sendAt = 0;
  private heartsEl = el("div", "scuba-hearts");
  private banner = el("div", "scuba-banner");
  /** The bubble plants (swim up through their stream: a burst of speed), and how long the burst lasts yet (s). */
  private boosts: { x: number; y: number; next: number; hue: number }[] = [];
  private boostT = 0;
  /** The gloom fish: wherever it goes, the light goes out of everything but it. */
  private gloom: { x: number; y: number; vx: number; vy: number; heading: number; wave: number; fled: number; home: number; near: boolean; spine: { x: number; y: number }[] } | null = null;
  private gloomK = 0;
  /** The treasure opening: its light, its gold flying. */
  private burst: { t: number; x: number; y: number; coins: { x: number; y: number; vx: number; vy: number; life: number }[] } | null = null;

  private junk: Junk[] = [];
  private fish: Fish[] = [];
  private weeds: Weed[] = [];
  private rocks: Rock[] = [];
  private props: Prop[] = [];
  private pads: { x: number; r: number }[] = [];
  private vents: { x: number; next: number; erupt: number; warn: number; until: number }[] = [];
  // Stealth: how much noise you're making (0–1: it hears you), your lamp on or off, holding your breath (and how much breath you've got held).
  private noise = 0;
  private lampOn = true;
  private holdKey = false;
  private holding = false;
  private breath = 1;
  /** Bioluminescent plankton in the deep (in order across): flaring where anything moves through them. */
  private plankton: { x: number; y: number; lit: number; ph: number }[] = [];
  /** A storm up above: lightning flashing down through the water (how bright now; when the next strikes; the strike's flickers). */
  private storm = false;
  private flash = 0;
  private nextStrike = 20;
  private strike: { t: number } | null = null;
  /** Silt kicked up off the bottom: thick brown clouds hanging in the water. */
  private silt: { x: number; y: number; r: number; life: number; max: number }[] = [];
  private noiseEl = el("div", "scuba-noise");
  private noiseFill = el("div", "scuba-noise-fill");
  private breathEl = el("div", "scuba-breath");
  private breathFill = el("div", "scuba-breath-fill");
  private lampBtn = el("button", "scuba-tool");
  private holdBtn = el("button", "scuba-tool");
  private motes: Mote[] = [];
  private bubbles: Bubble[] = [];
  private puffs: Puff[] = [];
  private wels: Wels | null = null;
  private ghost: Ghost | null = null;
  private nextGhost = 0;
  private welsGotBody: { x: number; y: number } | null = null;
  private chest: Chest | null = null;
  private lock: Lock | null = null;
  private lockEl = el("div", "scuba-lock");
  private lockCanvas = el("canvas", "scuba-lock-dial");
  private lockPins = el("div", "scuba-lock-pins");
  private lockMsg = el("div", "scuba-lock-msg");
  /** Your lamp: how bright (0–1), stuttering, or dead for a while (s); when it next might. */
  private lamp = 1;
  private lampFlick = 0;
  private lampOff = 0;
  private nextGlitch = 20;
  /** A first good look at something huge: the world tightening round you (s). */
  private dread = 0;
  /** A jump scare's flash, fading (1 → 0). */
  private scare = 0;
  /** Bitten once: bleeding (s left of it); a second bite and you're dead. */
  private wounded = 0;
  /** How far into your stride you are (0 just started … 1 full speed), and which way you're going. */
  private stride = 0;
  /** The fire button held down (the left button, or Space/E): keep it held as the harpoon bites the bottom, and it's a grapple. */
  private lmb = false;
  private fireHeld = false;
  /** Grappling: where the harpoon's bitten in, how long you've been reeling, the reel's ticking. Then the glide after you let go. */
  private grapple: { x: number; y: number; t: number; tick: number } | null = null;
  private zipT = 0;
  private strideDir = 0;
  /** Hurt (0 fine … 1 badly): slows you, makes you limp; heals slowly. The limp's own rhythm. */
  private injury = 0;
  private limp = 0;
  private nextWince = 0;
  private injuryEl = el("div", "scuba-breath scuba-injury");
  private injuryFill = el("div", "scuba-injury-fill");
  private bites = 0;
  /** Frightened off: how long it keeps away (s), once it's gone. */
  private scaredOff = 0;
  // Your tools: a dash (its cooldown, and how long it's carrying you), flares (left, and those burning), the sonar (its cooldown, its ring).
  private dashCd = 0;
  private dashT = 0;
  private flareCount = 2;
  private flares: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
  private sonarCd = 0;
  private sonar: { r: number } | null = null;
  /** Air trapped under ledges down there: swim in for a breath. */
  private pockets: { x: number; y: number; used: boolean }[] = [];
  /** In its jaws: how long before it bites down, and how hard you've fought so far / need to. */
  private grab: { t: number; n: number; need: number } | null = null;
  /** A near miss: the world slowed (s left). */
  private slow = 0;
  /** It's about to come: everything goes quiet (0–1). */
  private hush = 0;
  private tools = el("div", "scuba-tools");
  private dashBtn = el("button", "scuba-tool");
  private flareBtn = el("button", "scuba-tool");
  private sonarBtn = el("button", "scuba-tool");
  private grabEl = el("div", "scuba-grab");
  private grabFill = el("div", "scuba-grab-fill");
  /** Its roar's red flash, fading. */
  private rageFlash = 0;
  /** A jump scare's picture tearing (s left). */
  private tear = 0;
  /** (Where it's drawn before only some of it's shown.) */
  private welsLayer = document.createElement("canvas");
  private welsDrawn = false;

  // Sound.
  private nextBreath = 0;
  private nextBeat = 0;
  private nextAlarm = 0;
  private nextCreak = 0;
  private fear = 0;

  private onKey = (e: KeyboardEvent, down: boolean) => {
    if (this.el.hidden || isTyping(e)) return;
    const k = e.code;
    if (k === "ArrowLeft" || k === "KeyA") this.keys.l = down;
    else if (k === "ArrowRight" || k === "KeyD") this.keys.r = down;
    else if (k === "ArrowUp" || k === "KeyW") this.keys.u = down;
    else if (k === "ArrowDown" || k === "KeyS") this.keys.d = down;
    else if (k === "KeyE" || k === "Space") {
      this.fireHeld = down;
      if (down && !e.repeat) this.useKey();
    } else if (k === "ShiftLeft" || k === "ShiftRight") {
      if (down && !e.repeat) this.dash();
    } else if (k === "KeyF") {
      if (down && !e.repeat) this.throwFlare();
    } else if (k === "KeyQ") {
      if (down && !e.repeat) this.ping();
    } else if (k === "KeyC") {
      this.holdKey = down;
    } else if (k === "KeyL") {
      if (down && !e.repeat) this.toggleLamp();
    } else return;
    e.preventDefault();
    if (down) e.stopPropagation();
  };

  constructor() {
    // The air, big, at the top in the middle; how deep, what you've got and the harpoon's reload, to the side.
    const hud = el("div", "scuba-hud");
    const fill = el("div", "scuba-air-bar");
    fill.append(this.airBar, this.airText);
    this.o2.append(el("span", "scuba-air-label", "AIR"), fill);
    const reload = el("div", "scuba-reload");
    reload.append(this.reloadBar);
    hud.append(this.heartsEl, this.depthText, this.haulText, reload);
    // Your tools, along the bottom: a dash, flares, the sonar (their keys, and how soon each is ready).
    const tool = (b: HTMLButtonElement, icon: string, name: string, key: string, go: () => void) => {
      b.type = "button";
      b.append(el("span", "scuba-tool-icon", icon), el("span", "scuba-tool-name", name), el("span", "scuba-tool-key", key), el("span", "scuba-tool-cd"));
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        go();
      });
      this.tools.append(b);
    };
    tool(this.dashBtn, "💨", "Dash", "Shift", () => this.dash());
    tool(this.flareBtn, "🔥", "Flare", "F", () => this.throwFlare());
    tool(this.sonarBtn, "📡", "Sonar", "Q", () => this.ping());
    tool(this.lampBtn, "🔦", "Lamp", "L", () => this.toggleLamp());
    tool(this.holdBtn, "🫧", "Hold breath", "C (hold)", () => (this.holdKey = true));
    this.holdBtn.addEventListener("pointerup", () => (this.holdKey = false));
    this.holdBtn.addEventListener("pointerleave", () => (this.holdKey = false));
    // How much noise you're making (it listens), and your held breath.
    this.noiseEl.append(el("span", "scuba-noise-label", "NOISE"), (() => {
      const b = el("div", "scuba-noise-bar");
      b.append(this.noiseFill);
      return b;
    })());
    this.breathEl.append(el("span", "scuba-noise-label", "BREATH"), (() => {
      const b = el("div", "scuba-noise-bar");
      b.append(this.breathFill);
      return b;
    })());
    this.breathEl.hidden = true;
    this.injuryEl.append(el("span", "scuba-noise-label scuba-injury-label", "WOUNDED"), (() => {
      const b = el("div", "scuba-noise-bar");
      b.append(this.injuryFill);
      return b;
    })());
    this.injuryEl.hidden = true;
    hud.append(this.noiseEl, this.breathEl, this.injuryEl);
    const bar = el("div", "scuba-grab-bar");
    bar.append(this.grabFill);
    this.grabEl.append(el("div", "scuba-grab-title", "IT'S GOT YOU!"), el("div", "scuba-grab-hint", "Mash SPACE or click to break free!"), bar);
    this.grabEl.hidden = true;
    const lockTitle = el("div", "scuba-lock-title", "🔒 Pick the lock");
    const lockHint = el("div", "scuba-lock-hint", "Click or Space when the pick's in the gold · swim away to leave it");
    this.lockEl.append(lockTitle, this.lockCanvas, this.lockPins, this.lockMsg, lockHint);
    this.lockEl.hidden = true;
    this.lockCanvas.width = 64;
    this.lockCanvas.height = 64;
    const bossBar = el("div", "scuba-boss-bar");
    bossBar.append(this.bossFill);
    this.bossEl.append(this.bossName, bossBar, this.bossPips);
    this.bossEl.hidden = true;
    this.el.append(this.canvas, this.o2, hud, this.tools, this.count, this.msg, this.banner, this.grabEl, this.lockEl, this.card, this.veil);
    this.el.append(this.bossEl);
    this.card.hidden = true;
    this.el.hidden = true;
    document.body.append(this.el);
    window.addEventListener("keydown", (e) => this.onKey(e, true), true);
    window.addEventListener("keyup", (e) => this.onKey(e, false), true);
    window.addEventListener("resize", () => this.size());
    const at = (e: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * this.VW;
      this.mouse.y = ((e.clientY - r.top) / r.height) * VH;
      this.mouse.on = true;
    };
    this.canvas.addEventListener("pointermove", at);
    this.canvas.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      at(e);
      if (e.button === 2 || e.pointerType !== "mouse") this.hold = true;
      if (e.button === 0) {
        this.lmb = true;
        this.click();
      }
    });
    window.addEventListener("pointerup", (e) => {
      this.hold = false;
      if (e.button === 0 || e.pointerType !== "mouse") this.lmb = false;
    });
    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  /** The world fading into murky water (before a dive): over the screen, done in `ms`. */
  cover(ms = 900): Promise<void> {
    this.el.hidden = false;
    this.el.classList.add("covering");
    this.veil.classList.remove("black");
    this.veil.style.opacity = "0";
    requestAnimationFrame(() => requestAnimationFrame(() => (this.veil.style.opacity = "1")));
    return new Promise((r) => window.setTimeout(r, ms));
  }

  private size() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.VW = Math.round(clamp(VH * aspect, 380, 640));
    this.canvas.width = this.VW;
    this.canvas.height = VH;
    this.dark.width = this.VW;
    this.dark.height = VH;
    this.ctx.imageSmoothingEnabled = false;
  }

  /** Down into `setup`'s pond: calls `done` once, with what came up. */
  play(setup: DiveSetup, done: (r: Dived) => void) {
    this.stop();
    this.setup = setup;
    this.done = done;
    this.size();
    this.build(setup);
    this.el.hidden = false;
    this.el.classList.remove("covering");
    this.veil.style.opacity = "1";
    requestAnimationFrame(() => (this.veil.style.opacity = "0"));
    this.card.hidden = true;
    this.phase = "intro";
    this.phaseT = 0;
    this.t = 0;
    this.last = performance.now();
    this.amb = fx.ambience();
    fx.goUnder();
    this.el.classList.remove("critical");
    this.el.style.setProperty("--crit", "0");
    this.lastCount = -1;
    this.count.textContent = "";
    this.say(`${PONDS[setup.pond].name} · ${PONDS[setup.pond].metres} m`, 2600);
    window.setTimeout(() => this.phase === "play" && this.say("Swim back up to the surface to climb out.", 3000), 3000);
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.step(dt);
      this.draw();
      if (!this.el.hidden) this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  /** Put away at once (no result). */
  stop() {
    cancelAnimationFrame(this.raf);
    this.lock = null;
    this.lockEl.hidden = true;
    this.amb?.stop();
    this.amb = null;
    this.el.hidden = true;
    this.phase = "gone";
  }

  // ---- building the pond ----

  private build(s: DiveSetup) {
    const p = PONDS[s.pond];
    // (Laid out by the pond's shared seed: diving it together, everyone's is the same pond, everything in the same place.)
    this.rand = rng(s.dive.seed || s.dive.dive);
    const R = this.rand;
    this.W = p.w;
    this.metres = p.metres;
    this.pondDark = p.dark;
    this.airMax = this.air = s.dive.air;
    // The bottom: the shallow shore on the left, falling away, rolling, up again at the far end.
    const bed = new Float32Array(p.w + 1);
    const ph = [R() * 6, R() * 6, R() * 6];
    for (let x = 0; x <= p.w; x++) {
      const f = x / p.w;
      let y = lerp(26, p.base, smooth(0, 0.2, f)) * (1 - smooth(0.9, 1, f)) + 30 * smooth(0.9, 1, f);
      y += (Math.sin(x / 97 + ph[0]) * 18 + Math.sin(x / 41 + ph[1]) * 7 + Math.sin(x / 233 + ph[2]) * 30) * smooth(0.08, 0.25, f) * (1 - smooth(0.88, 1, f));
      // The medium pond's hollow, and the lake's trench: where it lives, and the dark goes on down.
      if (s.pond === "medium") y += 150 * smooth(0.5, 0.58, f) * (1 - smooth(0.7, 0.78, f));
      if (s.pond === "large") y += 430 * smooth(0.46, 0.52, f) * (1 - smooth(0.72, 0.79, f));
      bed[x] = y;
    }
    this.bed = bed;
    this.maxBed = Math.max(...bed);
    // Water grass: patches of short blades along the bottom, flowing in the current (in the deep, glowing).
    this.growWeeds(R);
    this.rocks = [];
    for (let i = 0; i < p.w / 34; i++) {
      const x = 30 + R() * (p.w - 60);
      this.rocks.push({ x, y: this.bedAt(x), r: 4 + R() * 14, shade: R() });
    }
    // What people have lost in it over the years.
    this.props = [];
    const prop = (kind: Prop["kind"], f: number) => {
      const x = f * p.w;
      this.props.push({ kind, x, y: this.bedAt(x), tilt: (R() - 0.5) * 0.4 });
    };
    prop("log", 0.3 + R() * 0.1);
    prop("tire", 0.18 + R() * 0.5);
    if (s.pond !== "small") {
      prop("cart", 0.42 + R() * 0.1);
      prop("bones", 0.6 + R() * 0.08);
    }
    if (s.pond === "large") {
      prop("boat", 0.82 + R() * 0.05);
      prop("anchor", 0.6 + R() * 0.08);
    }
    this.pads = [];
    // (Lily pads where it's shallow enough for them to root, near the shores.)
    for (let x = 30; x < p.w - 30; x += 14 + R() * 40) if (this.bedAt(x) < 150) this.pads.push({ x, r: 6 + R() * 7 });
    this.vents = [];
    for (let i = 0; i < 3; i++) this.vents.push({ x: (0.3 + R() * 0.6) * p.w, next: 0, erupt: 14 + R() * 22, warn: 0, until: 0 });
    // The deepest of the bottom (deepest first): where the rare things end up.
    const deepSpots: number[] = [];
    for (let x = 30; x < p.w - 30; x += 8) deepSpots.push(x);
    deepSpots.sort((a, b) => this.bedAt(b) - this.bedAt(a));
    deepSpots.length = Math.max(4, Math.floor(deepSpots.length * 0.15));
    // The junk, half sunk along the bottom: the commoner along the way, the rare down in the deepest
    // spots (the rarer, the deeper: the very rarest right at the bottom).
    const order = s.junk.map((t, i) => ({ t, i })).sort((a, b) => a.t.rarity - b.t.rarity);
    this.junk = order.map(({ t, i }, k) => {
      const f = lerp(0.16, 0.96, (k + 0.3 + R() * 0.4) / order.length);
      let x = f * p.w;
      if (t.rarity >= 2) {
        const reach = t.rarity >= 4 ? 0.25 : t.rarity >= 3 ? 0.55 : 1;
        x = clamp(deepSpots[Math.floor(R() * reach * deepSpots.length)] + (R() - 0.5) * 14, 30, p.w - 30);
      }
      const img = new Image();
      img.src = itemIconUrl(t.key, t.kind);
      return { index: i, thing: t, img, x, y: this.bedAt(x), sunk: 0.35 + R() * 0.3, taken: 0, got: false, falling: false, vy: 0 };
    });
    for (const j of this.junk) {
      if (R() < 0.45) {
        const w = this.grass(j.x, 22, 18, 10, 18, R, "grass");
        w.front = false;
        j.hide = this.weeds.length;
        this.weeds.push(w);
      }
    }
    // The fish: the commoner ones at their own depths; the rare ones down in the deepest spots, keeping to them
    // (the rarer, the deeper).
    this.fish = s.fish.map((t, i) => {
      const img = new Image();
      img.src = itemIconUrl(t.key, "fish");
      const deep = t.rarity >= 2 || t.key === "lantern_angler";
      const reach = t.rarity >= 4 ? 0.3 : t.rarity >= 3 ? 0.6 : 1;
      const x = deep ? deepSpots[Math.floor(R() * reach * deepSpots.length)] : lerp(0.15, 0.95, R()) * p.w;
      const lo = clamp(0.12 + t.rarity * 0.13, 0.1, 0.8);
      const band: [number, number] = [lo, Math.min(0.95, lo + 0.35)];
      const y = deep ? this.bedAt(x) - 10 - R() * 24 : this.bandY(x, band, R());
      const way = t.key === "lantern_angler" ? "angler" : (WAYS[t.key] ?? "drift");
      return { index: i, thing: t, img, x, y, vx: 0, vy: 0, heading: R() * 6, speed: way === "angler" ? 6 : 14 + R() * 10, band, goal: { x, y }, dead: 0, got: false, scared: 0, way, mood: "wander" as const, moodT: R() * 3, home: deep ? x : null };
    });
    this.life = new PondLife(R, p.w, this.maxBed, (x) => this.bedAt(x), s.pond);
    this.deepest = 0;
    // You, as you are, in the scuba kit (mask, snorkel, tank), each frame of a kick.
    this.diverArt = diverFrames(s.look, s.style);
    this.others.clear();
    this.sendAt = 0;
    this.syncAt = 0;
    this.t0 = Date.now();
    this.own = { f: this.me, w: this.me, l: this.me, g: this.me };
    this.ownAt = { f: 0, w: 0, l: 0, g: 0 };
    this.toldHeld = false;
    this.farFish.clear();
    this.farW = null;
    this.farG = null;
    this.outbox = { hw: [], hl: [], hg: 0 };
    this.wounded = 0;
    this.stride = 0;
    this.strideDir = 0;
    this.grapple = null;
    this.zipT = 0;
    this.lmb = false;
    this.fireHeld = false;
    this.injury = 0;
    this.limp = 0;
    this.injuryEl.hidden = true;
    this.bites = 0;
    this.scaredOff = 0;
    this.scare = 0;
    this.heartsEl.hidden = true;
    this.boostT = 0;
    this.burst = null;
    this.banner.classList.remove("show");
    // Bubble plants here and there along the bottom, each streaming bubbles up.
    this.boosts = [];
    const nBoost = s.pond === "small" ? 3 : s.pond === "medium" ? 5 : 7;
    for (let i = 0; i < nBoost; i++) {
      const x = lerp(0.12, 0.92, (i + 0.2 + R() * 0.6) / nBoost) * p.w;
      this.boosts.push({ x, y: this.bedAt(x), next: R(), hue: R() });
    }
    // The gloom fish: in the deep of the bigger ponds.
    this.gloomK = 0;
    this.gloom = null;
    if (s.pond !== "small") {
      const hx = deepSpots[Math.floor(deepSpots.length * (0.3 + R() * 0.5))];
      this.gloom = { x: hx, y: this.bedAt(hx) - 40, vx: 0, vy: 0, heading: 0, wave: 0, fled: 0, home: hx, near: false, spine: Array.from({ length: 22 }, (_, i) => ({ x: hx - i * 3, y: this.bedAt(hx) - 40 })) };
    }
    // Air trapped under ledges, in the deep: a breath each.
    this.pockets = [];
    const nPockets = s.pond === "small" ? 1 : s.pond === "medium" ? 2 : 5;
    for (let i = 0; i < nPockets; i++) {
      const x = deepSpots[Math.min(deepSpots.length - 1, Math.floor(((i + 0.6) / nPockets) * deepSpots.length * 0.95))];
      if (Math.abs(x - deepSpots[0]) < 40) continue;
      this.pockets.push({ x, y: this.bedAt(x) - 36, used: false });
    }
    // Someone who dived here before you, and never came up: lamp still flickering.
    if (s.pond !== "small") {
      const x = deepSpots[Math.floor(deepSpots.length * 0.45)];
      this.props.push({ kind: "diver", x, y: this.bedAt(x), tilt: -0.15 });
    }
    this.flareCount = s.kit >= 2 ? 3 : 2;
    this.flares = [];
    this.sonar = null;
    this.sonarCd = 0;
    this.dashCd = 0;
    this.dashT = 0;
    this.grab = null;
    this.grabEl.hidden = true;
    this.slow = 0;
    this.hush = 0;
    this.stats = { closeCalls: 0, escapes: 0, hits: 0, flares: 0, slain: null };
    this.bossEl.hidden = true;
    this.noise = 0;
    this.lampOn = true;
    this.holdKey = false;
    this.holding = false;
    this.breath = 1;
    this.silt = [];
    this.flash = 0;
    this.strike = null;
    // A storm up there, now and then (likelier by night).
    this.storm = R() < ((s.dark ?? 0) > 0.3 ? 0.6 : 0.22);
    this.nextStrike = 8 + R() * 14;
    // Plankton, in the deep water only: a scatter of it, thicker in places.
    this.plankton = [];
    for (let x = 20; x < p.w - 20; x += 3 + R() * 5) {
      const bed = this.bedAt(x);
      const top = Math.max(this.maxBed * 0.42, 40);
      if (bed - top < 30) continue;
      const clump = 0.5 + 0.5 * Math.sin(x * 0.013 + 1.7) * Math.sin(x * 0.031);
      const n = R() < clump ? 2 : 1;
      for (let k = 0; k < n; k++) this.plankton.push({ x: x + R() * 3, y: lerp(top, bed - 8, R()), lit: 0, ph: R() * 6 });
    }
    // The lake: a wreck on the bottom, broken open at the deepest point (the chest in it, if there is one).
    this.wreck = s.pond === "large" ? { x: deepSpots[0], y: this.bedAt(deepSpots[0]) } : null;
    // The treasure chest, if there's one: right at the very bottom.
    this.chest = s.chest ? { x: deepSpots[0], y: this.bedAt(deepSpots[0]), lid: 0, got: false, jammed: false, pins: BOBBY_PINS } : null;
    // (Clear mud round it: nothing growing over it, so it's seen.)
    const ch = this.chest;
    if (ch) for (const w of this.weeds) if (Math.abs(w.x - ch.x) < 22) w.blades = w.blades.filter((b) => b.h < 10);
    this.lock = null;
    this.lockEl.hidden = true;
    this.lamp = 1;
    this.lampFlick = 0;
    this.lampOff = 0;
    this.nextGlitch = 18 + R() * 12;
    this.dread = 0;
    // It: only in the bigger ponds (as big as the server says).
    this.wels = null;
    // The lake, now and then: not the catfish. The Abyssal.
    const giant = s.pond === "large" && !!s.wels && (s.dive.size ?? 0) >= 3;
    this.lev = giant ? new Leviathan(this.rand) : null;
    this.lh = null;
    this.levClose = 0;
    this.levPing = 0;
    this.levGot = false;
    if (s.wels && s.pond !== "small" && !giant) {
      const size = clamp(Math.round(s.dive.size ?? 0), 0, 2);
      const len = Math.round(WELS_LEN[s.pond] * WELS_SIZES[size].scale);
      const hp = Math.round(WELS_HP[s.pond] * WELS_SIZES[size].hp);
      const x = 0.62 * p.w;
      const y = this.bedAt(x) - 20;
      this.wels = {
        state: "away",
        timer: 2 + R() * 3,
        hp,
        max: hp,
        len,
        x,
        y,
        vx: 0,
        vy: 0,
        heading: Math.PI,
        spine: Array.from({ length: 30 }, (_, i) => ({ x: x + (i * len) / 29, y })),
        eyes: 0,
        mouth: 0,
        seen: 0,
        orbit: R() < 0.5 ? 1 : -1,
        angle: 0,
        aim: { x: 0, y: 0 },
        shake: 0,
        wave: 0,
        nextGroan: 4,
        reveal: 0,
        watched: 0,
        bit: false,
        got: false,
        size,
        spotted: false,
        calm: 40,
        rest: 0,
        glare: 0,
        nextGlare: 3,
        hitsTaken: 0,
        hitsNeed: 2,

        attack: "lunge",
        stuck: [],
        lastHit: -99,
        told: false,
        closest: 999,
        pinged: 0,
        rage: 0,
      };
    }
    this.welsGotBody = null;
    this.ghost = null;
    this.nextGhost = 14 + R() * 20;
    this.motes = [];
    this.bubbles = [];
    this.puffs = [];
    this.bag = [];
    this.shot = null;
    this.reload = 0;
    this.hurt = 0;
    this.shake = 0;
    this.x = 34;
    this.y = -10;
    this.vx = 18;
    this.vy = 40;
    this.facing = 1;
    this.nextBreath = 1.5;
    this.nextBeat = 0;
    this.nextAlarm = 0;
    this.nextCreak = 10;
    this.keys = { l: false, r: false, u: false, d: false };
  }

  /** A clump of `kind` weed at `x`, `w` across, `n` blades between `lo` and `hi` px tall. */
  private grass(x: number, w: number, n: number, lo: number, hi: number, R: () => number, kind: WeedKind = "grass"): Weed {
    const blades = Array.from({ length: n }, () => ({ dx: (R() - 0.5) * w, h: lo + R() * (hi - lo), ph: R() * 6, shade: R() }));
    return { kind, x, y: this.bedAt(x), blades, part: 0, pv: 0, glow: kind === "glow", front: R() < 0.15 };
  }

  /**
   * The weed, grown in stands as it would: along the bottom one stretch after
   * another, each of its own kind for where it is (reeds in the shallows,
   * meadows of short grass, tall ribbon weed swaying, feathery ferns, the
   * glowing algae down in the deep, and bare mud between), thick in the
   * middle of each and thinning out at its edges, tallest in its middle.
   */
  private growWeeds(R: () => number) {
    this.weeds = [];
    let last: WeedKind | null = null;
    const pick = (d: number): WeedKind | null => {
      for (let tries = 0; tries < 4; tries++) {
        const roll = R();
        const k: WeedKind | null =
          d < 0.22 ? (roll < 0.3 ? "reed" : roll < 0.75 ? "grass" : roll < 0.92 ? "fern" : null)
          : d < 0.52 ? (roll < 0.38 ? "grass" : roll < 0.68 ? "ribbon" : roll < 0.9 ? "fern" : null)
          : roll < 0.28 ? "glow" : roll < 0.58 ? "ribbon" : roll < 0.85 ? "grass" : roll < 0.93 ? "fern" : null;
        if (k === null || k !== last) return (last = k);
      }
      return (last = null);
    };
    // Each kind: how far apart its clumps, how many blades, how tall (px, low and high), how wide a clump.
    const SPEC: Record<WeedKind, { gap: number; n: [number, number]; h: [number, number]; w: number }> = {
      grass: { gap: 3, n: [5, 11], h: [5, 15], w: 9 },
      ribbon: { gap: 5, n: [2, 5], h: [26, 84], w: 7 },
      fern: { gap: 6, n: [1, 3], h: [12, 32], w: 6 },
      reed: { gap: 4, n: [2, 4], h: [22, 50], w: 5 },
      glow: { gap: 4, n: [3, 8], h: [8, 36], w: 9 },
    };
    let x = 14;
    while (x < this.W - 14) {
      let len = 40 + R() * 110;
      const kind = pick(this.bedAt(x + len / 2) / this.maxBed);
      // (The glow grows in patches, and the bare mud's just a gap.)
      if (kind === "glow") len *= 0.7;
      if (kind === null) len *= 0.4;
      if (kind) {
        const sp = SPEC[kind];
        for (let u = 0; u < len; u += sp.gap * (0.7 + R() * 0.6)) {
          const at = x + u;
          if (at > this.W - 14) break;
          // (Thick and tall in the middle of a stand, thin and short at its edges.)
          const mid = Math.sin((u / len) * Math.PI);
          if (R() > 0.25 + mid * 0.85) continue;
          const n = Math.round(sp.n[0] + (sp.n[1] - sp.n[0]) * (0.4 + mid * 0.6) * R());
          const hi = sp.h[0] + (sp.h[1] - sp.h[0]) * (0.35 + 0.65 * mid);
          this.weeds.push(this.grass(at, sp.w, Math.max(1, n), sp.h[0], hi, R, kind));
        }
      }
      // (Stands run into each other, a short tuft of grass at the seam now and then.)
      if (R() < 0.5) this.weeds.push(this.grass(x + len + 3, 6, 3 + Math.floor(R() * 4), 4, 9, R, "grass"));
      x += len + R() * 8;
    }
  }

  private bedAt(x: number): number {
    const i = clamp(Math.floor(x), 0, this.W - 1);
    const f = clamp(x - i, 0, 1);
    return lerp(this.bed[i], this.bed[i + 1], f);
  }

  private bandY(x: number, band: [number, number], r: number): number {
    const floor = this.bedAt(x) - 14;
    return clamp(lerp(band[0], band[1], r) * this.maxBed, 16, Math.max(16, floor));
  }

  /** How deep (0 the surface, 1 the very bottom of the pond) a point is. */
  private depth(y: number): number {
    return clamp(y / this.maxBed, 0, 1);
  }

  // ---- what you do ----

  private say(text: string, ms = 2200) {
    this.msg.textContent = text;
    this.msg.classList.remove("show");
    void this.msg.offsetWidth;
    this.msg.classList.add("show");
    window.clearTimeout((this.msg as unknown as { t?: number }).t);
    (this.msg as unknown as { t?: number }).t = window.setTimeout(() => this.msg.classList.remove("show"), ms);
  }

  private camera(): { x: number; y: number } {
    const x = clamp(this.x - this.VW * 0.42, 0, this.W - this.VW);
    const y = clamp(this.y - VH * 0.45, -34, this.maxBed + 30 - VH);
    return { x, y };
  }

  /** Where the pointer is in the pond. */
  private aim(): { x: number; y: number } {
    const c = this.camera();
    return { x: c.x + this.mouse.x, y: c.y + this.mouse.y };
  }

  private click() {
    if (this.phase !== "play") return;
    if (this.grab) return this.struggle(1);
    if (this.lock) return this.pick();
    const a = this.aim();
    const c = this.chest;
    if (c && !c.got && Math.hypot(a.x - c.x, a.y - (c.y - 7)) < 16) {
      if (c.jammed) return this.say("The lock's jammed solid. No getting into that one.", 1600);
      if (Math.hypot(c.x - this.x, c.y - 7 - this.y) > REACH) return this.say("Swim closer to the chest.", 1200);
      return this.openLock();
    }
    // A thing on the bottom (or the catfish, killed) under the pointer, in reach: taken.
    const j = this.junkNear(a.x, a.y, 12);
    if (j && Math.hypot(j.x - this.x, j.y - this.y) <= REACH) return this.take(j);
    if (j) return this.say("Swim closer to take it.", 1200);
    if (this.lev && this.lev.state === "dead" && !this.levGot && Math.hypot(this.lev.x - this.x, this.lev.y - this.y) < 80) {
      this.levGot = true;
      this.bag.push({ kind: "wels", index: 0 });
      fx.collect(5);
      return this.say("☠ The Abyssal is yours.", 3000);
    }
    if (this.welsGotBody && Math.hypot(a.x - this.welsGotBody.x, a.y - this.welsGotBody.y) < 30) {
      if (Math.hypot(this.welsGotBody.x - this.x, this.welsGotBody.y - this.y) > REACH + 30) return this.say("Swim closer to take it.", 1200);
      return this.takeWels();
    }
    this.fire(a.x, a.y);
  }

  /** E / Space: the nearest thing in reach; at the surface, out. */
  private useKey() {
    if (this.phase !== "play") return;
    if (this.grab) return this.struggle(1);
    if (this.lock) return this.pick();
    const c = this.chest;
    if (c && !c.got && !c.jammed && Math.hypot(c.x - this.x, c.y - 7 - this.y) <= REACH) return this.openLock();
    let best: Junk | null = null;
    for (const j of this.junk) {
      if (j.got || j.taken || j.falling) continue;
      const d = Math.hypot(j.x - this.x, j.y - this.y);
      if (d <= REACH && (!best || d < Math.hypot(best.x - this.x, best.y - this.y))) best = j;
    }
    if (best) return this.take(best);
    if (this.welsGotBody && Math.hypot(this.welsGotBody.x - this.x, this.welsGotBody.y - this.y) <= REACH + 30) return this.takeWels();
    const a = this.aim();
    this.fire(a.x, a.y);
  }

  private junkNear(x: number, y: number, r: number): Junk | null {
    let best: Junk | null = null;
    let bd = r;
    for (const j of this.junk) {
      if (j.got || j.taken || j.falling) continue;
      const d = Math.hypot(j.x - x, j.y - 4 - y);
      if (d < bd) {
        bd = d;
        best = j;
      }
    }
    return best;
  }

  private take(j: Junk) {
    j.taken = 0.001;
    this.share(2, j.index);
    this.puff(j.x, j.y, 10, [70, 60, 44], 0.9);
    fx.collect(j.thing.rarity);
  }

  /** Down at the chest: the lock's dial up, the pick going round. */
  private openLock() {
    const c = this.chest;
    if (!c || c.got || c.jammed || this.lock) return;
    this.lock = { a: this.rand() * Math.PI * 2, dir: 1, zone: this.rand() * Math.PI * 2, set: 0, flash: 0, bad: 0 };
    this.lockEl.hidden = false;
    this.lockMsg.textContent = "";
    this.drawPins();
    fx.pinTick(false);
  }

  /** Left it (swum off, or done): the dial away, the pins set fall back. */
  private closeLock() {
    this.lock = null;
    this.lockEl.hidden = true;
  }

  private drawPins() {
    const c = this.chest;
    this.lockPins.replaceChildren();
    for (let i = 0; i < BOBBY_PINS; i++) {
      const p = document.createElement("img");
      p.src = bobbyPin();
      p.alt = "";
      p.className = c && i < c.pins ? "pin" : "pin gone";
      this.lockPins.append(p);
    }
  }

  /** The pick, now: in the sweet spot it sets a pin; out of it, a bobby pin snaps. */
  private pick() {
    const l = this.lock;
    const c = this.chest;
    if (!l || !c) return;
    let off = Math.abs(((l.a - l.zone) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
    off = Math.min(off, Math.PI * 2 - off);
    if (off <= LOCK_SWEET + 0.02) {
      l.set++;
      l.flash = 1;
      fx.pinTick(true);
      if (l.set >= LOCK_PINS) return this.unlock();
      // The next pin: the other way round, quicker, somewhere else.
      l.dir *= -1;
      l.zone = l.a + Math.PI * (0.6 + this.rand() * 0.8);
      this.lockMsg.textContent = "Click! One more…";
      return;
    }
    c.pins--;
    l.bad = 1;
    this.shake = Math.max(this.shake, 0.25);
    fx.pinBreak();
    this.drawPins();
    if (c.pins <= 0) {
      c.jammed = true;
      this.closeLock();
      return this.say("Your last bobby pin snapped off in the lock. It's jammed for good.", 3000);
    }
    this.lockMsg.textContent = c.pins === 1 ? "Snap! Last pin…" : "Snap! A pin gone.";
  }

  private unlock() {
    const c = this.chest!;
    this.closeLock();
    c.got = true;
    this.share(4, 0);
    this.bag.push({ kind: "chest", index: 0 });
    fx.chestOpen();
    fx.chestFanfare();
    this.puff(c.x, c.y - 10, 18, [255, 214, 120], 1.4);
    this.bubbleBurst(c.x, c.y - 10, 26);
    this.shake = Math.max(this.shake, 0.5);
    this.burst = { t: 0, x: c.x, y: c.y - 10, coins: Array.from({ length: 46 }, () => ({ x: c.x + (Math.random() - 0.5) * 10, y: c.y - 12, vx: (Math.random() - 0.5) * 120, vy: -60 - Math.random() * 110, life: 2.5 + Math.random() * 2 })) };
    this.banner.textContent = "✨ TREASURE ✨";
    this.banner.classList.remove("show");
    void this.banner.offsetWidth;
    this.banner.classList.add("show");
    const ch = this.setup?.chest;
    const what = ch ? [`🪙 ${ch.coins}`, ...ch.items.map((t) => t.name)].join(", ") : "treasure";
    this.say(`✨ Treasure! ${what}`, 4200);
  }

  /** Each frame at the lock: the pick round; swum off, and it's left. */
  private stepLock(dt: number) {
    const l = this.lock;
    const c = this.chest;
    if (!l || !c) return;
    if (this.phase !== "play" || Math.hypot(c.x - this.x, c.y - 7 - this.y) > REACH + 26) {
      this.closeLock();
      if (this.phase === "play") this.say("You left the lock. The pins you'd set dropped back.", 1800);
      return;
    }
    l.a += dt * LOCK_SPEED[Math.min(l.set, LOCK_SPEED.length - 1)] * l.dir;
    l.flash = Math.max(0, l.flash - dt * 3);
    l.bad = Math.max(0, l.bad - dt * 3);
    this.drawLock();
  }

  /**
   * The lock, in pixels (64 a side, shown big and sharp): a worn brass face,
   * shaded from the light; the dark track the pick runs round; the sweet spot
   * in it, gold and pulsing; the keyhole; the pins set so far, lit green; the
   * pick itself, a steel line out from the keyhole, its tip bright.
   */
  private drawLock() {
    const l = this.lock!;
    const g = this.lockCanvas.getContext("2d")!;
    const S = 64;
    const C = 31.5;
    const img = g.createImageData(S, S);
    const d = img.data;
    const put = (x: number, y: number, c: readonly number[]) => {
      if (x < 0 || y < 0 || x >= S || y >= S) return;
      const i = (y * S + x) * 4;
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = 255;
    };
    const BRASS = [[92, 62, 22], [140, 100, 40], [190, 146, 64], [228, 190, 110], [250, 226, 160]] as const;
    const OUT = [34, 22, 10];
    const TRACK = [44, 30, 14];
    const TRACK_IN = [62, 44, 20];
    const flash = l.flash > 0;
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 8);
    const GOLD = flash ? [255, 255, 230] : pulse > 0.5 ? [255, 214, 70] : [236, 180, 40];
    const off = (l.zone % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const dx = x - C;
        const dy = y - C;
        const r = Math.hypot(dx, dy);
        if (r > 30.5) continue;
        if (r > 28.6) {
          put(x, y, OUT);
          continue;
        }
        // The track the pick runs round, and the gold where the pin will set.
        if (r > 19.5 && r < 24.5) {
          let a = Math.atan2(dy, dx) - off;
          a = Math.abs(((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI);
          if (a <= LOCK_SWEET + 0.02) put(x, y, r > 20.5 && r < 23.5 ? GOLD : [170, 110, 20]);
          else put(x, y, r < 20.6 || r > 23.4 ? TRACK : TRACK_IN);
          continue;
        }
        // Brass, lit from the top left; a bevel at the rim; worn spots.
        let t = 2 - (dx + dy) / 26;
        if (r > 26.5) t += dx + dy < 0 ? 1 : -1;
        if (((x * 7 + y * 13) % 23) === 0) t -= 1;
        put(x, y, BRASS[Math.max(0, Math.min(4, Math.round(t)))]);
      }
    // Rivets round the rim.
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const x = Math.round(C + Math.cos(a) * 26.5);
      const y = Math.round(C + Math.sin(a) * 26.5);
      put(x, y, BRASS[4]);
      put(x + 1, y + 1, BRASS[0]);
    }
    // The keyhole.
    const KEY = [20, 12, 6];
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (x * x + y * y <= 13) put(Math.round(C + x), Math.round(C - 4 + y), KEY);
    for (let y = 0; y <= 9; y++) for (let x = -2 - Math.floor(y / 4); x <= 2 + Math.floor(y / 4); x++) put(Math.round(C + x), Math.round(C + y), KEY);
    // The pins set so far, under it: lit green, or dark.
    for (let i = 0; i < LOCK_PINS; i++) {
      const px = Math.round(C - 4 + i * 6);
      const lit = i < l.set;
      for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) put(px + x, 46 + y, lit ? (y === 0 ? [200, 255, 210] : [80, 220, 110]) : [40, 26, 12]);
    }
    // The pick: from the keyhole out across the track, steel, its tip white.
    const bad = l.bad > 0;
    const steel = bad ? [255, 90, 70] : [200, 210, 220];
    const ex = C + Math.cos(l.a) * 23;
    const ey = C - 4 + Math.sin(l.a) * 23;
    const n = 26;
    for (let k = 0; k <= n; k++) {
      const x = Math.round(lerp(C, ex, k / n));
      const y = Math.round(lerp(C - 4, ey, k / n));
      put(x, y, steel);
      if (k > n - 4) put(x + 1, y, steel);
    }
    put(Math.round(ex), Math.round(ey), [255, 255, 255]);
    put(Math.round(ex) + 1, Math.round(ey) + 1, bad ? [200, 40, 30] : [120, 130, 140]);
    // A snapped pin: the whole face flushed red a moment.
    if (bad) {
      for (let i = 0; i < d.length; i += 4) {
        if (!d[i + 3]) continue;
        d[i] = Math.min(255, d[i] + 90 * l.bad);
        d[i + 1] *= 1 - 0.4 * l.bad;
        d[i + 2] *= 1 - 0.4 * l.bad;
      }
    }
    g.putImageData(img, 0, 0);
  }

  private takeWels() {
    if (!this.welsGotBody || !this.wels) return;
    this.wels.got = true;
    this.welsGotBody = null;
    this.share(5, 0);
    this.bag.push({ kind: "wels", index: 0 });
    fx.collect(5);
    this.say("🐟 The Wels catfish is yours.", 2600);
  }

  private fire(x: number, y: number) {
    const h = this.setup?.harpoon ?? -1;
    if (h < 0) return this.say("No harpoon: Scooby sells them.", 1400);
    if (this.shot || this.reload > 0) return;
    const spec = HARPOON[h];
    const a = Math.atan2(y - this.y, x - this.x);
    this.facing = Math.cos(a) >= 0 ? 1 : -1;
    this.shot = { x: this.x + Math.cos(a) * 10, y: this.y + Math.sin(a) * 10, vx: Math.cos(a) * spec.speed, vy: Math.sin(a) * spec.speed, out: 0, back: false, stuck: 0, hit: false };
    this.reload = spec.reload;
    this.vx -= Math.cos(a) * 14;
    this.vy -= Math.sin(a) * 14;
    fx.harpoon(h);
    this.noise = Math.min(1, this.noise + 0.45);
    this.bubbleBurst(this.x + Math.cos(a) * 12, this.y + Math.sin(a) * 12, 6);
    // (It hears that.)
    if (this.wels && this.wels.state === "away") this.wels.timer = Math.min(this.wels.timer, 2.5 + this.rand() * 3);
  }

  private surfaceNow() {
    if (this.phase !== "play" || this.y > 18) return;
    this.phase = "out";
    this.phaseT = 0;
    fx.surface();
    this.veil.style.opacity = "1";
  }

  // ---- each frame ----

  private step(dt: number) {
    // (A near miss: the world slows, a moment.)
    if (this.slow > 0) {
      this.slow = Math.max(0, this.slow - dt);
      dt *= 0.3;
    }
    this.t += dt;
    this.phaseT += dt;
    const s = this.setup!;
    if (this.phase === "intro") {
      // Sinking in from the surface, bubbles streaming up.
      this.vy = lerp(this.vy, 10, dt * 2);
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.vx *= 1 - dt * 1.5;
      if (Math.random() < dt * 30) this.bubbleBurst(this.x, this.y - 4, 1);
      if (this.phaseT > 1.6) this.phase = "play";
    } else if (this.phase === "play") {
      this.swim(dt, s);
      // Back up at the surface after a dive: out you come.
      this.deepest = Math.max(this.deepest, this.y);
      if (this.t > 3 && this.deepest > 36 && this.y <= 9) this.surfaceNow();
      // (Holding your breath, the air lasts; frightened, you gulp it.)
      this.air -= dt * (this.holding ? 0.55 : 1 + this.fear * 0.35);
      if (this.air <= 0) {
        this.air = 0;
        this.phase = "blackout";
        this.phaseT = 0;
        this.say("Out of air…", 3000);
        this.veil.classList.add("black");
        this.veil.style.opacity = "1";
      }
    } else if (this.phase === "out" && this.phaseT > 0.9) {
      return this.end(false);
    } else if (this.phase === "blackout") {
      this.vy = lerp(this.vy, 8, dt);
      this.y = Math.min(this.y + this.vy * dt, this.bedAt(this.x) - 6);
      if (this.phaseT > 2.8) return this.end(true);
    }
    this.reload = Math.max(0, this.reload - dt);
    this.hurt = Math.max(0, this.hurt - dt);
    this.shake = Math.max(0, this.shake - dt * 2.5);
    this.stepShot(dt);
    this.stepJunk(dt);
    this.stepGrass(dt);
    this.stepFish(dt);
    this.life?.step(dt, this.t, { x: this.x, y: this.y, vx: this.vx, vy: this.vy });
    if (this.wels && this.wels.seen > 0.3) this.life?.scare(this.wels.x, this.wels.y, 90);
    this.stepOthers(dt);
    this.stepWels(dt);
    this.stepLev(dt);
    this.stepTools(dt);
    this.stepBoosts(dt);
    this.stepGloom(dt);
    this.stepBurst(dt);
    this.stepLamp(dt);
    this.stepLock(dt);
    this.dread = Math.max(0, this.dread - dt * 0.5);
    this.scare = Math.max(0, this.scare - dt * 2.2);
    this.rageFlash = Math.max(0, this.rageFlash - dt * 1.2);
    this.tear = Math.max(0, this.tear - dt);
    this.wounded = Math.max(0, this.wounded - dt);
    // (Coming for you: the picture tightens.)
    const w0 = this.wels;
    this.el.classList.toggle("attack", !!w0 && (w0.state === "windup" || w0.state === "lunge") && Math.hypot(w0.x - this.x, w0.y - this.y) < 200);
    if (this.chest && !this.chest.got) this.chest.lid = 0;
    else if (this.chest) this.chest.lid = Math.min(1, this.chest.lid + dt * 1.5);
    this.stepGhost(dt);
    this.stepBits(dt);
    this.stepSound(dt);
    this.hud();
  }

  private swim(dt: number, s: DiveSetup) {
    let ax = (this.keys.r ? 1 : 0) - (this.keys.l ? 1 : 0);
    let ay = (this.keys.d ? 1 : 0) - (this.keys.u ? 1 : 0);
    // (Held down on the water, a finger or the right button: swim toward it.)
    if (this.hold && this.mouse.on) {
      const a = this.aim();
      const dx = a.x - this.x;
      const dy = a.y - this.y;
      const d = Math.hypot(dx, dy);
      if (d > 8) {
        ax = dx / d;
        ay = dy / d;
      }
    }
    const n = Math.hypot(ax, ay);
    // Grappling: reeled in toward where the harpoon bit, faster and faster; let go (or get there) and you glide on.
    this.zipT = Math.max(0, this.zipT - dt);
    const gr = this.grapple;
    if (gr) {
      const dx = gr.x - this.x;
      const dy = gr.y - 8 - this.y;
      const d = Math.hypot(dx, dy) || 1;
      if (!(this.lmb || this.fireHeld) || d < 14 || this.grab || this.phase !== "play") this.letGo(d < 14);
      else {
        gr.t += dt;
        const sp = Math.min(GRAPPLE_SPEED * (1 - this.injury * 0.35), 70 + gr.t * GRAPPLE_RAMP) * smooth(0, 40, d);
        const want = Math.max(sp, 90);
        this.vx = lerp(this.vx, (dx / d) * want, Math.min(1, dt * 7));
        this.vy = lerp(this.vy, (dy / d) * want, Math.min(1, dt * 7));
        this.stride = 1;
        this.noise = Math.max(this.noise, 0.45);
        this.kick += dt * 14;
        // The reel ticking, faster as it winds; bubbles streaming off you.
        gr.tick -= dt;
        if (gr.tick <= 0) {
          gr.tick = lerp(0.11, 0.045, Math.min(1, gr.t / 0.6));
          fx.reelTick();
        }
        if (Math.random() < dt * 40) this.bubbleBurst(this.x - (dx / d) * 8, this.y - (dy / d) * 8, 1);
        if (this.y > this.bedAt(this.x) - 16 && Math.random() < dt * 14) this.kickSilt(this.x, this.bedAt(this.x) - 4, 8);
      }
    }
    // (In its jaws: dragged down, shaken, nothing you can do but fight.)
    if (this.grab) {
      this.vy = lerp(this.vy, 42, Math.min(1, dt * 4));
      this.vx *= Math.exp(-dt * 4);
      this.x = clamp(this.x + this.vx * dt + Math.sin(this.t * 40) * 0.6, 10, this.W - 10);
      this.y = Math.min(this.y + this.vy * dt, this.bedAt(this.x) - 7);
      return;
    }
    // Your stride: from a standing start you build up to full speed over a few seconds of steady kicking;
    // a sharp turn costs you some of it; stop, and it ebbs away.
    if (n > 0) {
      const dir = Math.atan2(ay, ax);
      let turnBy = Math.abs(dir - this.strideDir);
      if (turnBy > Math.PI) turnBy = Math.PI * 2 - turnBy;
      if (turnBy > 0.6) this.stride *= 1 - Math.min(0.5, (turnBy - 0.6) * 0.35);
      this.strideDir = dir;
      this.stride = Math.min(1, this.stride + dt / STRIDE_UP * (1 - this.injury * 0.4));
    } else this.stride = Math.max(0, this.stride - dt / 1.6);
    const build = 0.4 + 0.6 * Math.pow(this.stride, 0.85);
    // Hurt: slower, and limping: a strong kick, then the bad leg dragging (the speed comes and goes with it).
    this.limp += dt * (n > 0 ? 3.2 : 1);
    const lame = this.injury > 0 ? 1 - this.injury * (0.38 + 0.22 * (0.5 + 0.5 * Math.sin(this.limp))) : 1;
    const top = SWIM[s.flippers + 1] * build * lame * (this.hurt > 0 ? 0.75 : 1) * (1 + 0.55 * Math.min(1, this.boostT)) * (this.dashT > 0 ? 3 : 1);
    if (n > 0 && !this.grapple) {
      // (Push in time with the kick: each stroke a surge, then the glide.)
      const surge = 0.75 + 0.5 * Math.max(0, Math.sin(this.kick * 2));
      this.vx += (ax / n) * top * 3.2 * surge * dt;
      this.vy += (ay / n) * top * 3.2 * surge * dt;
      this.kick += dt * (3 + (top / 20) * (0.6 + 0.4 * this.stride)) * (1 - this.injury * 0.35);
    } else this.kick += dt * 1.2;
    // Hurt, you sink a little, and bleed.
    if (this.injury > 0) {
      this.vy += this.injury * 5 * dt;
      if (Math.random() < dt * 4 * this.injury) this.puff(this.x - this.facing * 4, this.y + 3, 3 + Math.random() * 3, [120, 10, 14], 1.8);
    }
    // Water holds you back; idle, you drift a little toward the bottom. (Reeling in, or gliding on after, it holds you back less.)
    const zipping = !!this.grapple || this.zipT > 0;
    const drag = Math.exp(-dt * (this.grapple ? 0 : zipping ? 1.1 : 2.6));
    this.vx *= drag;
    this.vy = this.vy * drag + (n > 0 || this.grapple ? 0 : 4 * dt);
    const sp = Math.hypot(this.vx, this.vy);
    // (Over your top speed: eased back down to it, never snapped.)
    if (!this.grapple && sp > top * 1.25) {
      const k = lerp(1, (top * 1.25) / sp, Math.min(1, dt * (zipping ? 1.2 : 8)));
      this.vx *= k;
      this.vy *= k;
    }
    this.x = clamp(this.x + this.vx * dt, 10, this.W - 10);
    this.y += this.vy * dt;
    if (this.y < 7) {
      this.y = 7;
      this.vy = Math.max(0, this.vy);
    }
    const floor = this.bedAt(this.x) - 7;
    if (this.y > floor) {
      this.y = floor;
      this.vy = Math.min(0, this.vy) * 0.3;
      if (sp > 20 && Math.random() < dt * 8) this.puff(this.x, floor + 6, 6, [80, 70, 52], 0.6);
    }
    // Facing where you aim (or, not aiming, where you're going).
    if (this.mouse.on) this.facing = this.aim().x >= this.x ? 1 : -1;
    else if (Math.abs(this.vx) > 4) this.facing = this.vx > 0 ? 1 : -1;
    // (Aiming: turned the way the lamp points, at the pointer. Not: the way you're swimming.)
    const aimAt = this.mouse.on && !this.grapple ? this.aim() : null;
    if (this.grapple && Math.abs(this.vx) > 4) this.facing = this.vx > 0 ? 1 : -1;
    const want = aimAt ? clamp(Math.atan2(aimAt.y - this.y, Math.abs(aimAt.x - this.x) + 1), -1.25, 1.25) : clamp(Math.atan2(this.vy, Math.abs(this.vx) + 6), -0.9, 0.9);
    this.tilt = lerp(this.tilt, want, dt * 5);
  }

  private stepShot(dt: number) {
    const sh = this.shot;
    if (!sh) return;
    // (Grappling: it stays where it bit, till you let go.)
    if (this.grapple) return;
    const spec = HARPOON[Math.max(0, this.setup?.harpoon ?? 0)];
    if (sh.stuck > 0) {
      sh.stuck -= dt;
      if (sh.stuck <= 0) {
        sh.back = true;
        fx.reel();
      }
      return;
    }
    if (sh.back) {
      const dx = this.x - sh.x;
      const dy = this.y - sh.y;
      const d = Math.hypot(dx, dy);
      if (d < 10) {
        this.shot = null;
        return;
      }
      const v = spec.speed * 1.3;
      sh.x += (dx / d) * v * dt;
      sh.y += (dy / d) * v * dt;
      return;
    }
    const step = Math.hypot(sh.vx, sh.vy) * dt;
    sh.x += sh.vx * dt;
    sh.y += sh.vy * dt;
    sh.out += step;
    // A fish?
    for (const f of this.fish) {
      if (f.dead || f.got) continue;
      if (Math.hypot(f.x - sh.x, f.y - sh.y) < 9 + f.thing.rarity) {
        f.dead = 0.001;
        sh.hit = true;
        sh.back = true;
        fx.thunk(true);
        this.puff(f.x, f.y, 8, [120, 40, 40], 0.5);
        return;
      }
    }
    // The Abyssal (in your water).
    if (this.lev && this.lh) {
      const where = this.lev.hitTest(sh.x, sh.y);
      if (where) {
        sh.hit = true;
        sh.stuck = 0.25;
        this.stats.hits++;
        fx.thunk(true);
        this.puff(sh.x, sh.y, 12, [40, 30, 90], 1.2);
        if (this.runs("l")) this.lev.hit(where, spec.damage, this.lh);
        else this.outbox.hl.push([where, spec.damage]);
        if (this.lev.state === "dead") this.stats.slain = "THE ABYSSAL";
        return;
      }
    }
    // The gloom fish: struck, it bursts away into the dark, and the light comes back.
    const gl = this.gloom;
    if (gl && gl.fled <= 0 && Math.hypot(gl.x - sh.x, gl.y - sh.y) < 12) {
      sh.hit = true;
      sh.stuck = 0.2;
      gl.fled = 14;
      if (!this.runs("g")) this.outbox.hg = 1;
      fx.thunk(true);
      this.puff(gl.x, gl.y, 22, [20, 10, 30], 1.4);
      this.say("It fled, and took the dark with it.", 1800);
      return;
    }
    // It?
    const w = this.wels;
    if (w && w.state !== "away" && w.state !== "dead" && w.seen > 0.2) {
      for (let i = 0; i < w.spine.length - 3; i++) {
        const p = w.spine[i];
        const r = this.welsWidth(i / (w.spine.length - 1)) * 0.6 + 3;
        if (Math.hypot(p.x - sh.x, p.y - sh.y) < r) {
          sh.hit = true;
          sh.stuck = 0.25;
          const strike = i === 0 ? 1.5 : 1;
          const side = Math.sign((sh.x - p.x) * -Math.sin(Math.atan2(w.spine[Math.max(0, i - 1)].y - p.y, w.spine[Math.max(0, i - 1)].x - p.x)) + (sh.y - p.y) * Math.cos(Math.atan2(w.spine[Math.max(0, i - 1)].y - p.y, w.spine[Math.max(0, i - 1)].x - p.x))) || 1;
          if (!this.runs("w")) {
            // Someone else runs it: your hit goes to them (it's theirs to work out); here, the blow and the blood.
            this.outbox.hw.push([spec.damage, strike, i, side]);
            this.stats.hits++;
            fx.thunk(true);
            w.shake = 1;
            this.puff(p.x, p.y, 14, [120, 10, 14], 1.6);
            return;
          }
          this.strikeWels(spec.damage, strike, i, side);
          return;
        }
      }
    }
    // The bottom, the surface, or as far as the line goes.
    if (sh.y > this.bedAt(sh.x) - 1) {
      sh.y = this.bedAt(sh.x) - 1;
      this.puff(sh.x, sh.y, 9, [80, 70, 52], 0.8);
      if ((this.lmb || this.fireHeld) && !this.grab && this.phase === "play") {
        // Bitten in, and you're still holding on: the line snaps taut, and it reels you in.
        sh.stuck = 999;
        this.grapple = { x: sh.x, y: sh.y, t: 0, tick: 0 };
        fx.grappleLatch();
        this.shake = Math.max(this.shake, 0.25);
        this.kickSilt(sh.x, sh.y - 3, 12);
        this.bubbleBurst(sh.x, sh.y - 4, 8);
        return;
      }
      sh.stuck = 0.35;
      fx.thunk(false);
      return;
    }
    if (sh.out > spec.range || sh.y < 2 || sh.x < 0 || sh.x > this.W) {
      sh.back = true;
      fx.reel();
    }
  }

  private stepGrass(dt: number) {
    const c = this.camera();
    for (const w of this.weeds) {
      if (w.x < c.x - 60 || w.x > c.x + this.VW + 60) continue;
      // Pushed aside while you're in it (or just over it), springing back after.
      const tall = w.blades.reduce((m, b) => Math.max(m, b.h), 0);
      const inIt = Math.abs(this.x - w.x) < 26 && this.y > w.y - tall - 10 && this.y < w.y + 4;
      const target = inIt ? 1 - Math.abs(this.x - w.x) / 40 : 0;
      w.pv += (target - w.part) * 40 * dt;
      w.pv *= Math.exp(-dt * 7);
      w.part = clamp(w.part + w.pv * dt, -0.2, 1.2);
    }
  }

  private stepJunk(dt: number) {
    for (const j of this.junk) {
      if (j.falling) {
        j.vy = Math.min(40, j.vy + 30 * dt);
        j.y += j.vy * dt;
        j.x += Math.sin(this.t * 3 + j.index) * 6 * dt;
        const floor = this.bedAt(j.x);
        if (j.y >= floor) {
          j.y = floor;
          j.falling = false;
          j.sunk = 0.25;
          this.puff(j.x, j.y, 8, [80, 70, 52], 0.6);
        }
        continue;
      }
      if (j.taken > 0 && !j.got) {
        j.taken += dt * 2.2;
        j.x = lerp(j.x, this.x, Math.min(1, dt * 8));
        j.y = lerp(j.y, this.y, Math.min(1, dt * 8));
        if (j.taken >= 1) {
          j.got = true;
          this.bag.push({ kind: "junk", index: j.index });
          this.say(`+ ${j.thing.name}`, 1400);
        }
      }
    }
  }

  private stepFish(dt: number) {
    const R = this.rand;
    for (const f of this.fish) {
      if (f.got) continue;
      if (f.dead > 0) {
        // Struck: drawn in on the line to you.
        f.dead += dt;
        f.x = lerp(f.x, this.x, Math.min(1, dt * 3));
        f.y = lerp(f.y, this.y, Math.min(1, dt * 3));
        if (f.dead > 0.6 && Math.hypot(f.x - this.x, f.y - this.y) < 12) {
          f.got = true;
          this.share(3, f.index);
          this.bag.push({ kind: "fish", index: f.index });
          fx.collect(f.thing.rarity);
          this.say(`+ ${f.thing.name}`, 1400);
        }
        continue;
      }
      if (!this.runs("f")) {
        // Someone else runs the fish: each eased to where they say it is.
        const to = this.farFish.get(f.index);
        if (to) {
          this.ease(f, to, to.vx, to.vy, dt);
          f.vx = to.vx;
          f.vy = to.vy;
          f.heading = angleTo(f.heading, to.h, Math.min(1, dt * 6));
        }
        continue;
      }
      this.fishWay(f, dt, R);
      f.x = clamp(f.x + f.vx * dt, 20, this.W - 20);
      f.y = clamp(f.y + f.vy * dt, 12, this.bedAt(f.x) - 8);
    }
  }

  /** One fish, getting about its own way (see `Way`); everything darts off from you if you rush it, or from it. */
  private fishWay(f: Fish, dt: number, R: () => number) {
    const dx = this.x - f.x;
    const dy = this.y - f.y;
    const near = Math.hypot(dx, dy);
    const yourSpeed = Math.hypot(this.vx, this.vy);
    if (near < (yourSpeed > 45 ? 70 : 34) && f.way !== "angler") f.scared = 1.2;
    const w = this.wels;
    if (w && w.seen > 0.3 && Math.hypot(w.x - f.x, w.y - f.y) < 110) f.scared = 1.8;
    f.scared = Math.max(0, f.scared - dt);
    f.moodT -= dt;
    let speed = f.speed;
    let turn = 1.5;
    let goal = f.goal;
    if (f.scared > 0) {
      // Away, fast, jinking.
      const a = Math.atan2(-dy, -dx) + Math.sin(this.t * 7 + f.index) * 0.6;
      goal = { x: f.x + Math.cos(a) * 60, y: f.y + Math.sin(a) * 40 };
      speed *= 3.6;
      turn = 7;
      f.mood = "wander";
    } else if (f.way === "shoal") {
      // With the rest of its kind: toward where they are, the way they're going.
      let n = 0;
      let mx = 0;
      let my = 0;
      let vx = 0;
      let vy = 0;
      for (const o of this.fish) {
        if (o === f || o.got || o.dead || o.thing.key !== f.thing.key || Math.hypot(o.x - f.x, o.y - f.y) > 120) continue;
        n++;
        mx += o.x;
        my += o.y;
        vx += o.vx;
        vy += o.vy;
      }
      if (n) goal = { x: lerp(f.goal.x, mx / n + vx / n, 0.6), y: lerp(f.goal.y, my / n + vy / n, 0.6) };
      speed *= 1.3;
    } else if (f.way === "curious") {
      // Seeing you still, it comes to look: a while at your mask, nibbling at the bubbles, then off.
      if (f.mood !== "inspect" && near < 130 && yourSpeed < 18 && f.moodT <= 0 && R() < dt * 0.6) {
        f.mood = "inspect";
        f.moodT = 3 + R() * 4;
      }
      if (f.mood === "inspect") {
        goal = { x: this.x + this.facing * 20 + Math.sin(this.t * 1.3 + f.index) * 4, y: this.y - 4 + Math.cos(this.t * 1.7) * 3 };
        speed *= near > 40 ? 1.4 : 0.35;
        if (f.moodT <= 0 || yourSpeed > 30) {
          f.mood = "wander";
          f.moodT = 4 + R() * 6;
          f.scared = yourSpeed > 30 ? 0.8 : 0;
        }
      }
    } else if (f.way === "hunter") {
      // Still by the weed or the bottom, waiting; then a rush at a fry.
      const prey = this.life?.prey(f.x, f.y, 90) ?? null;
      if (f.mood !== "hunt" && prey && f.moodT <= 0) {
        f.mood = "hunt";
        f.moodT = 1.6;
      }
      if (f.mood === "hunt" && prey) {
        goal = { x: prey.x, y: prey.y };
        speed *= 6;
        turn = 9;
        this.life?.scare(f.x, f.y, 40);
        if (Math.hypot(prey.x - f.x, prey.y - f.y) < 5) {
          prey.eaten = true;
          this.puff(f.x, f.y, 4, [160, 170, 160], 0.4);
          f.mood = "rest";
          f.moodT = 6 + R() * 8;
        }
        if (f.moodT <= 0) {
          f.mood = "rest";
          f.moodT = 4 + R() * 6;
        }
      } else if (f.mood !== "wander" || R() < dt * 0.05) {
        // Holding still, just its fins going.
        f.mood = f.moodT > 0 ? "rest" : "wander";
        if (f.mood === "rest") speed *= 0.1;
      }
    } else if (f.way === "bottom") {
      // Along the bottom, grubbing in the mud (a puff of silt where it noses in).
      goal = { x: f.goal.x, y: this.bedAt(f.goal.x) - 7 };
      speed *= 0.6;
      if (f.mood !== "nibble" && R() < dt * 0.25) {
        f.mood = "nibble";
        f.moodT = 1.2;
      }
      if (f.mood === "nibble") {
        speed *= 0.1;
        if (R() < dt * 6) this.puff(f.x + (f.vx >= 0 ? 6 : -6), this.bedAt(f.x) - 1, 3, [90, 78, 58], 0.6);
        if (f.moodT <= 0) f.mood = "wander";
      }
    }
    // Somewhere new to go, now and then (or got there).
    if (Math.hypot(f.goal.x - f.x, f.goal.y - f.y) < 12 || R() < dt * 0.08) {
      if (f.home !== null) {
        const gx = clamp(f.home + (R() - 0.5) * 170, 30, this.W - 30);
        f.goal = { x: gx, y: this.bedAt(gx) - 8 - R() * (f.way === "angler" ? 10 : 28) };
      } else {
        const gx = clamp(f.x + (R() - 0.5) * 260, 30, this.W - 30);
        f.goal = { x: gx, y: this.bandY(gx, f.band, R()) };
      }
    }
    const want = Math.atan2(goal.y - f.y, goal.x - f.x);
    f.heading = angleTo(f.heading, want, Math.min(1, dt * turn));
    const v = speed * (0.8 + 0.2 * Math.sin(this.t * 2 + f.index));
    f.vx = lerp(f.vx, Math.cos(f.heading) * v, Math.min(1, dt * 3));
    f.vy = lerp(f.vy, Math.sin(f.heading) * v * 0.6, Math.min(1, dt * 3));
  }

  // ---- it ----

  private welsWidth(f: number): number {
    // Head broad and flat, the body long, tapering to an eel's tail.
    const wl = this.wels!;
    const w = wl.len / 128;
    return (f < 0.1 ? lerp(20, 26, f / 0.1) : lerp(26, 3, Math.pow((f - 0.1) / 0.9, 1.3))) * w;
  }

  /** Where it'd be, out of sight in the murk round you: as far off as your lamp doesn't reach, and down. */
  private murkPoint(dist: number): { x: number; y: number } | null {
    // Out past the edge of what you can see (never in view), on whichever side the water's deep enough for it.
    const far = Math.max(dist, this.VW * 0.65);
    const first = this.rand() < 0.5 ? -1 : 1;
    for (const side of [first, -first]) {
      const x = clamp(this.x + side * far, 40, this.W - 40);
      if (Math.abs(x - this.x) < this.VW * 0.55 || this.bedAt(x) < this.deepLine() + 20) continue;
      return { x, y: clamp(Math.max(this.y + 30, this.bedAt(x) - 30), this.deepLine(), this.bedAt(x) - 12) };
    }
    return null;
  }

  /** As shallow as the catfish will come (world px). */
  private deepLine(): number {
    return this.maxBed * 0.36;
  }

  private sight(): number {
    // How far you can see round you (px): far near the surface, a lamp's length in the deep.
    // (At night the lamp's all there is, even near the top.)
    const d = Math.max(this.depth(this.y) * this.pondDark, (this.setup?.dark ?? 0) * 0.75);
    return lerp(300, 58, smooth(0.08, 0.85, d));
  }

  private stepWels(dt: number) {
    const w = this.wels;
    if (!w) return;
    if (!this.runs("w")) return this.followWels(w, dt);
    const R = this.rand;
    w.timer -= dt;
    w.shake = Math.max(0, w.shake - dt * 3);
    const toYou = Math.hypot(this.x - w.x, this.y - w.y);
    const sight = this.sight();
    const deepEnough = this.depth(this.y) > 0.4;
    // (You've gone up into the shallows: it won't follow you there. Back into the deep it goes.)
    if (!deepEnough && w.state !== "away" && w.state !== "retreat" && w.state !== "dead" && w.state !== "lunge") {
      w.state = "retreat";
      w.timer = 4;
    }
    // How visible it is: in your light, or its eyes in the dark.
    let seenWant = 0;
    let eyesWant = 0.15;
    let mouthWant = 0;
    let speed = 0;
    let goal = { x: w.x, y: w.y };
    const big = WELS_SIZES[w.size];
    // (Angrier the longer you're down there.)
    const heat = this.heat();
    w.rage = Math.max(0, w.rage - dt / 45);
    const aggr = big.aggr * (0.75 + heat) * (1 + w.rage * 1.4);
    // (In a rage: no more watching you; it comes.)
    if (w.rage > 0.3) w.calm = Math.min(w.calm, 4);
    w.calm = Math.max(0, w.calm - dt);
    w.rest = Math.max(0, w.rest - dt);
    if (w.state !== "lunge") w.closest = 999;
    if (w.state !== "away" && w.state !== "dead" && w.hp < w.max && Math.hypot(w.vx, w.vy) > 15 && R() < dt * 6 * (1 - w.hp / w.max)) {
      const p = w.spine[Math.floor(R() * w.spine.length * 0.7)];
      this.puff(p.x, p.y, 5 + R() * 6, [110, 8, 12], 2.5);
    }
    w.pinged = Math.max(0, w.pinged - dt);
    // Watching you, now and then its eyes flare (a beat, then dim again): your moment.
    const watching = w.state === "stalk" || w.state === "still" || w.state === "lurk";
    w.glare = Math.max(0, w.glare - dt);
    if (watching) {
      w.nextGlare -= dt;
      if (w.nextGlare <= 0 && w.glare <= 0) {
        w.glare = 0.75;
        w.nextGlare = 3 + R() * 4;
        fx.glare(clamp((w.x - this.x) / 200, -1, 1));
      }
    } else w.glare = 0;
    if (w.state === "away") w.hitsTaken = 0;
    // (With your lamp out, it comes in close.)
    const dark = this.lamp < 0.4;
    switch (w.state) {
      case "away": {
        // Gone: somewhere out in the dark. Comes back when it will (sooner the deeper you are).
        seenWant = 0;
        eyesWant = 0;
        if (w.timer <= 0) {
          if (!deepEnough) {
            w.timer = 1.5 + R() * 2;
            break;
          }
          const p = this.murkPoint(sight + 140 + R() * 120);
          if (!p) {
            w.timer = 3 + R() * 3;
            break;
          }
          w.x = p.x;
          w.y = p.y;
          w.seen = 0;
          w.reveal = 0;
          w.eyes = 0;
          for (const s of w.spine) {
            s.x = w.x + (this.x < w.x ? 1 : -1) * 0;
            s.y = w.y;
          }
          w.calm = lerp(40, 14, Math.min(1, this.heat() / 1.4));
          // (Worked up enough, it may come straight for your back, unseen.)
          w.state = deepEnough && this.heat() > 0.6 && R() < 0.3 ? "sneak" : "lurk";
          // (Heard before it's seen: a long call through the water, from the side it's on.)
          fx.call(w.size, clamp((w.x - this.x) / 300, -1, 1));
          w.timer = (3 + R() * 5) / Math.sqrt(aggr);
          w.spotted = false;
        }
        break;
      }
      case "lurk": {
        // Out in the dark, low by the bottom, drifting closer: now and then its eyes catch the light.
        seenWant = 0.05;
        eyesWant = w.glare > 0 ? 1 : 0.06;
        speed = 18;
        const side = Math.sign(w.x - this.x) || 1;
        goal = { x: this.x + side * (sight + 90), y: Math.min(this.bedAt(w.x) - 18, this.y + 60) };
        if (w.timer <= 0) {
          w.state = deepEnough ? "stalk" : "retreat";
          w.timer = deepEnough ? 4 + R() * 5 : 3;
          w.angle = Math.atan2(w.y - this.y, w.x - this.x);
        }
        break;
      }
      case "stalk": {
        // Creeping round behind you, just past your light: sometimes stopping dead, sometimes darting in.
        seenWant = 0.32;
        eyesWant = w.glare > 0 ? 1 : 0.3;
        speed = 46 * Math.sqrt(aggr);
        const behind = this.facing > 0 ? Math.PI : 0;
        w.angle = angleTo(w.angle, behind + Math.sin(this.t * 0.4 + w.max) * 0.7, Math.min(1, dt * 0.5 * aggr));
        const r = (dark ? sight * 0.45 : sight + 18) + Math.sin(this.t * 0.9) * 14;
        goal = { x: this.x + Math.cos(w.angle) * r, y: clamp(this.y + Math.sin(w.angle) * r * 0.6 + 20, 30, this.bedAt(w.x) - 12) };
        // Passing close, worked up: its tail lashes round at you.
        if (toYou < 70 && w.rest <= 0 && w.calm <= 0 && this.heat() > 0.3 && R() < dt * 0.9) this.tailWhip(w);
        if (R() < dt * 0.25) w.orbit *= -1;
        if (w.timer <= 0) {
          // (The more worked up, the likelier it's coming for you; but only once it's watched you a while.)
          const roll = 1 - Math.pow(1 - R(), aggr);
          if (!deepEnough) {
            w.state = "retreat";
            w.timer = 3;
          } else if (w.calm > 0) {
            // Still only watching: circling, coming close to look (eyes alight), stopping dead, a bluff.
            const r2 = R();
            if (r2 < 0.45) {
              w.state = "still";
              w.timer = 1.8 + R() * 2.4;
            } else if (r2 < 0.65) {
              w.state = "feint";
              w.timer = 0.9;
              w.aim = { x: this.x, y: this.y };
              fx.lunge();
            } else w.timer = 2 + R() * 3;
          } else if (roll < 0.3 && this.heat() > 0.6) {
            // Gone dark: round behind you, to come up on you unseen.
            w.state = "sneak";
            w.timer = 12;
          } else if (roll < 0.4) {
            w.state = "still";
            w.timer = 1.2 + R() * 2.2;
          } else if (roll < 0.5) {
            w.state = "feint";
            w.timer = 0.9;
            w.aim = { x: this.x, y: this.y };
            fx.lunge();
          } else if (roll < 0.53) {
            // Gone, as suddenly as it came.
            w.state = "retreat";
            w.timer = 2;
          } else this.comeFor(w);
        }
        break;
      }
      case "sneak": {
        // Eyes shut, dark, low and slow, round to your back; right up behind you, it strikes.
        seenWant = 0.12;
        eyesWant = 0;
        speed = 40 * Math.sqrt(aggr);
        const back = -this.facing;
        goal = { x: this.x + back * 34, y: this.y + 8 };
        const behind = Math.sign(w.x - this.x) === back;
        // (A creak in the dark behind you, when it's close: turn round.)
        if (toYou < 110 && w.nextGroan > 1.5) {
          w.nextGroan = 1.5;
          fx.creak();
        }
        if (w.rest <= 0 && ((behind && toYou < 44) || toYou < 26 || w.timer <= 0)) this.jumpScare(w, false);
        else if (w.rest > 0 && w.timer <= 0) {
          w.state = "stalk";
          w.timer = 3;
        }
        break;
      }
      case "hide": {
        // Seen: back into the murk, out of your light, and a while before it comes again.
        seenWant = 0.3;
        eyesWant = 0.25;
        speed = 70;
        const side = Math.sign(w.x - this.x) || 1;
        goal = { x: this.x + side * (sight + 150), y: Math.min(this.bedAt(w.x) - 14, this.y + 50) };
        if (w.timer <= 0) {
          w.state = "lurk";
          w.timer = 3 + R() * 4;
        }
        break;
      }
      case "still": {
        // Curious: drifting in close to look at you, eyes alight, then dead still. (Now's the time to shoot it.)
        seenWant = 0.5;
        eyesWant = w.glare > 0 ? 1 : 0.35;
        speed = toYou > 75 ? 22 : 0;
        goal = toYou > 75 ? { x: this.x + Math.sign(w.x - this.x) * 70, y: this.y + 6 } : { x: w.x, y: w.y };
        if (w.timer <= 0) {
          if (w.calm <= 0 && R() < 0.3 + 0.25 * Math.min(1, this.heat())) this.comeFor(w);
          else {
            w.state = "stalk";
            w.timer = 3 + R() * 3;
          }
        }
        break;
      }
      case "feint": {
        // In, fast, and away again at the last.
        seenWant = 0.8;
        eyesWant = 1;
        mouthWant = 0.4;
        speed = 230;
        goal = w.timer > 0.45 ? w.aim : { x: w.x + (w.x - this.x), y: w.y + 40 };
        if (w.timer <= 0) {
          w.state = "stalk";
          w.timer = 2 + R() * 4;
        }
        break;
      }
      case "windup": {
        // Still. The eyes flare, the mouth opens. (Your moment to get out of the way, or shoot.)
        seenWant = 0.7;
        eyesWant = 1;
        mouthWant = 1;
        speed = 6;
        goal = { x: w.x - Math.cos(w.heading) * 12, y: w.y - Math.sin(w.heading) * 12 };
        w.heading = angleTo(w.heading, Math.atan2(this.y - w.y, this.x - w.x), Math.min(1, dt * 6));
        if (w.timer <= 0) {
          w.state = "lunge";
          w.timer = 0.95;
          w.bit = false;
          // (Where you'll be: it reads you.)
          w.aim = { x: this.x + this.vx * 0.45, y: this.y + this.vy * 0.45 };
          fx.lunge();
          this.shake = Math.max(this.shake, 0.3);
        }
        break;
      }
      case "lunge": {
        seenWant = 1;
        eyesWant = 1;
        mouthWant = 1;
        speed = 380 * (0.8 + 0.2 * aggr) * (w.attack === "charge" ? 1.6 : w.attack === "ambush" ? 1.15 : 1);
        w.closest = Math.min(w.closest, toYou);
        const ax = w.aim.x + (w.aim.x - w.x) * 0.4;
        const ay = w.aim.y + (w.aim.y - w.y) * 0.4;
        goal = { x: ax, y: ay };
        if (!w.bit && this.phase === "play" && Math.hypot(this.x - w.x, this.y - w.y) < 14 + w.len * 0.06) {
          w.bit = true;
          // (A third of the time it doesn't just bite: it takes hold.)
          if (R() < 0.33 + 0.1 * w.size && this.bites < 1) this.startGrab(w);
          else this.bitten();
        }
        if (w.state === "lunge" && w.timer <= 0) {
          if (!w.bit && w.closest < 14 + w.len * 0.06 + 30 && this.phase === "play") this.nearMiss();
          else if (!w.bit && this.phase === "play") this.stats.escapes++;
          w.state = "retreat";
          w.timer = 2.4;
          w.rest = 6 + R() * 3;
        }
        break;
      }
      case "ambush": {
        // Under you, in the mud, unseen; moving as you move. Then the bottom stirs (your one warning) and up it comes.
        seenWant = 0;
        eyesWant = 0;
        speed = 0;
        const bx = clamp(this.x + this.vx * 0.25, 30, this.W - 30);
        w.x = bx;
        w.y = this.bedAt(bx) - 5;
        goal = { x: w.x, y: w.y };
        const seg = w.len / (w.spine.length - 1);
        for (let i = 0; i < w.spine.length; i++) {
          const sx = clamp(bx + (i * seg) * (w.orbit || 1), 10, this.W - 10);
          w.spine[i].x = sx;
          w.spine[i].y = this.bedAt(sx) - 3;
        }
        if (w.timer < 0.95) {
          if (!w.told) {
            w.told = true;
            fx.stir();
          }
          this.shake = Math.max(this.shake, 0.15);
          if (R() < dt * 30) this.puff(bx + (R() - 0.5) * 40, this.bedAt(bx) - 2, 7 + R() * 8, [60, 50, 36], 1.4);
          if (R() < dt * 20) this.bubbleBurst(bx + (R() - 0.5) * 30, this.bedAt(bx) - 4, 2);
        }
        if (w.timer <= 0) {
          w.state = "lunge";
          w.timer = 0.9;
          w.bit = false;
          w.heading = -Math.PI / 2;
          w.aim = { x: this.x, y: this.y - 30 };
          w.seen = 1;
          w.reveal = 1;
          w.eyes = 1;
          fx.lunge();
          fx.jumpScare();
          this.shake = Math.max(this.shake, 1);
          for (let i = 0; i < 6; i++) this.puff(bx + (R() - 0.5) * 60, this.bedAt(bx) - 4, 14 + R() * 10, [60, 50, 36], 2);
        }
        break;
      }
      case "charge": {
        // Off in the dark to one side, gathering; the water there going red at the edge of sight. Then across.
        seenWant = 0;
        eyesWant = 0;
        speed = 0;
        const side = w.aim.x || 1;
        w.x = clamp(this.x + side * this.VW * 0.72, 20, this.W - 20);
        w.y = clamp(this.y, this.deepLine(), this.bedAt(w.x) - 8);
        goal = { x: w.x, y: w.y };
        const seg = w.len / (w.spine.length - 1);
        for (let i = 0; i < w.spine.length; i++) {
          w.spine[i].x = w.x + side * i * seg;
          w.spine[i].y = w.y;
        }
        if (w.timer <= 0) {
          w.state = "lunge";
          w.timer = 1.6;
          w.bit = false;
          w.heading = side > 0 ? Math.PI : 0;
          w.aim = { x: this.x - side * 260, y: this.y + this.vy * 0.3 };
          w.seen = 0.9;
          w.reveal = 1;
          w.eyes = 1;
          fx.lunge();
        }
        break;
      }
      case "grab": {
        // Its jaws round you, shaking you, dragging you down.
        seenWant = 1;
        eyesWant = 1;
        mouthWant = 0.55;
        speed = 0;
        w.x = this.x - Math.cos(w.heading) * 8;
        w.y = this.y - Math.sin(w.heading) * 8;
        w.heading += Math.sin(this.t * 14) * 0.05;
        goal = { x: w.x, y: w.y };
        if (!this.grab) {
          w.state = "retreat";
          w.timer = 2;
        }
        break;
      }
      case "retreat": {
        // Away into the dark, and gone.
        seenWant = 0.2;
        eyesWant = 0.3;
        speed = 120;
        const side = Math.sign(w.x - this.x) || 1;
        goal = { x: w.x + side * 200, y: this.bedAt(w.x) - 10 };
        if ((w.timer <= 0 || toYou > sight + 260) && this.scaredOff <= 0 && deepEnough && R() < 0.22) {
          // (It isn't gone.)
          w.state = "sneak";
          w.timer = 7;
        } else if (w.timer <= 0 || toYou > sight + 260) {
          w.state = "away";
          // (Frightened off: a good while before it comes again.)
          w.timer = this.scaredOff > 0 ? this.scaredOff : Math.max(w.rest, (6 + R() * 9) / aggr);
          this.scaredOff = 0;
        }
        break;
      }
      case "dead": {
        // Belly up, sinking slowly, eyes gone dull.
        seenWant = 1;
        eyesWant = 0;
        mouthWant = 0.6;
        speed = 0;
        w.vy = lerp(w.vy, 10, dt);
        w.y = Math.min(w.y + w.vy * dt, this.bedAt(w.x) - 8);
        if (!w.got) this.welsGotBody = { x: w.x, y: w.y };
        break;
      }
    }
    if (w.state !== "dead") {
      const dx = goal.x - w.x;
      const dy = goal.y - w.y;
      const d = Math.hypot(dx, dy);
      const want = d > 1 ? Math.atan2(dy, dx) : w.heading;
      if (w.state !== "windup") w.heading = angleTo(w.heading, want, Math.min(1, dt * (w.state === "lunge" ? 4 : 1.8)));
      const v = d > 2 ? Math.min(speed, d * 3) : 0;
      w.vx = lerp(w.vx, Math.cos(w.heading) * v, Math.min(1, dt * (w.state === "lunge" ? 6 : 2)));
      w.vy = lerp(w.vy, Math.sin(w.heading) * v, Math.min(1, dt * (w.state === "lunge" ? 6 : 2)));
      // (Never up into the shallows: blocked where the bottom rises, and kept below the deep line.)
      const nxp = clamp(w.x + w.vx * dt, 20, this.W - 20);
      if (this.bedAt(nxp) >= this.deepLine() + 14) w.x = nxp;
      w.y = clamp(w.y + w.vy * dt, this.deepLine(), this.bedAt(w.x) - 6);
    }
    // Its spine following its head, each joint its own length behind the last.
    const seg = w.len / (w.spine.length - 1);
    w.spine[0].x = w.x;
    w.spine[0].y = w.y;
    for (let i = 1; i < w.spine.length; i++) {
      const a = w.spine[i - 1];
      const b = w.spine[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      b.x = a.x + (dx / d) * seg;
      b.y = a.y + (dy / d) * seg;
    }
    const sp = Math.hypot(w.vx, w.vy);
    w.wave += dt * (1.6 + sp / 30);
    const lampA = this.mouse.on ? Math.atan2(this.aim().y - this.y, this.aim().x - this.x) : this.facing > 0 ? this.tilt : Math.PI - this.tilt;
    const toIt = Math.atan2(w.y - this.y, w.x - this.x);
    let off = Math.abs(toIt - lampA);
    if (off > Math.PI) off = Math.PI * 2 - off;
    const inLamp = this.lampOn && this.lamp > 0.5 && off < 0.5 && toYou < sight * 2.2;
    w.watched = inLamp ? w.watched + dt : Math.max(0, w.watched - dt * 0.5);
    // (Caught in your lamp while creeping up on you: it comes for you there and then.)
    if (w.state === "sneak" && w.watched > 0.25) this.jumpScare(w, true);
    if ((w.state === "stalk" || w.state === "lurk" || w.state === "still") && w.watched > 0.7 * aggr) {
      w.watched = 0;
      // (The red-eyed one, as often as not, doesn't hide: it just stops, and looks back at you.)
      if (w.size === 2 && w.state !== "still" && R() < 0.5) {
        w.state = "still";
        w.timer = 1.6 + R() * 1.4;
      } else {
        w.state = "hide";
        w.timer = (2.5 + R() * 2.5) / Math.sqrt(aggr);
      }
    }
    // How much of it comes out of the murk: none while it lurks or hides; creeping out bit by bit
    // while it's behind you unseen (now and then more, then sinking back); all of it as it comes for you.
    const pulse = Math.max(0, Math.sin(this.t * 0.35 + w.max));
    const revealWant =
      w.state === "stalk" ? 0.12 + 0.4 * pulse * pulse
      : w.state === "still" ? 0.6
      : w.state === "feint" ? 0.8
      : w.state === "windup" || w.state === "lunge" || w.state === "dead" ? 1
      : 0;
    w.reveal = lerp(w.reveal, Math.min(1, revealWant + (dark && revealWant > 0 ? 0.2 : 0)), Math.min(1, dt * (revealWant > w.reveal ? 0.45 : 1.2)));
    // The first good look at it, each time round: the world closes in, and something far below hearing swells.
    if (!w.spotted && w.reveal > 0.45 && w.seen > 0.35 && toYou < sight * 2.4) {
      w.spotted = true;
      fx.dread(w.size);
      this.dread = Math.max(this.dread, 0.7 + w.size * 0.25);
    }
    w.seen = lerp(w.seen, seenWant, Math.min(1, dt * (seenWant > w.seen ? 1.4 : 0.8)));
    w.eyes = lerp(w.eyes, eyesWant, Math.min(1, dt * 3));
    w.mouth = lerp(w.mouth, mouthWant, Math.min(1, dt * 4));
    // Its groans, somewhere out there.
    w.nextGroan -= dt;
    if (w.nextGroan <= 0 && w.state !== "away" && w.state !== "dead") {
      w.nextGroan = 7 + R() * 9;
      fx.groan(clamp(1 - toYou / 500, 0, 1), clamp((w.x - this.x) / 200, -1, 1));
    }
    // (Fear: how near it is, as you'd feel it.)
    const near = w.state === "away" || w.state === "dead" ? 0 : clamp(1 - (toYou - 40) / 320, 0, 1);
    this.fear = lerp(this.fear, Math.max(near, w.state === "lunge" || w.state === "windup" ? 1 : 0), Math.min(1, dt * 2));
  }

  /**
   * How worked up the catfish is (0 calm … about 1.6): a little the longer
   * you're down there (most of it after three minutes), and more for every
   * rare thing you've taken out of the deep (the rarer, the more).
   */
  private heat(): number {
    const time = Math.min(1, this.t / 180) * 0.6;
    let loot = 0;
    for (const b of this.bag) {
      const r = b.kind === "junk" ? this.junk.find((j) => j.index === b.index)?.thing.rarity ?? 0 : b.kind === "fish" ? this.fish[b.index]?.thing.rarity ?? 0 : b.kind === "chest" ? 5 : 0;
      if (r >= 2) loot += (r - 1) * 0.12;
    }
    return time + Math.min(1, loot);
  }

  /**
   * It's coming for you. Nearly always it shows you first: dead still, eyes
   * flaring, mouth gaping, its fangs bared, for a couple of seconds (shoot it
   * then and it's off); but now and then (8%) it simply comes.
   */
  private comeFor(w: Wels) {
    // (It's only just come for you: not again yet. It circles.)
    if (w.rest > 0) {
      w.state = "stalk";
      w.timer = Math.max(2, w.rest);
      return;
    }
    w.hitsNeed = 2 + (this.rand() < 0.5 ? 1 : 0);
    w.told = false;
    const r = this.rand();
    const under = this.bedAt(this.x) - this.y;
    if (r < 0.08) {
      // (No warning at all.)
      w.attack = "lunge";
      w.state = "lunge";
      w.timer = 0.95;
      w.bit = false;
      w.aim = { x: this.x + this.vx * 0.45, y: this.y + this.vy * 0.45 };
      fx.lunge();
      this.shake = Math.max(this.shake, 0.3);
      return;
    }
    if (r < 0.33 && under > 30 && under < 230) {
      // Down into the mud beneath you, gone; then up.
      w.attack = "ambush";
      w.state = "ambush";
      w.timer = 2.4 + this.rand() * 1.2;
      w.seen = 0;
      w.reveal = 0;
      return;
    }
    if (r < 0.52) {
      // Away into the dark to one side, and then across, straight at you, from out of it.
      w.attack = "charge";
      w.state = "charge";
      w.timer = 1.5;
      w.aim = { x: this.rand() < 0.5 ? -1 : 1, y: 0 };
      w.seen = 0;
      w.reveal = 0;
      fx.charge();
      return;
    }
    w.attack = "lunge";
    w.state = "windup";
    w.timer = 0.55 + this.rand() * 0.15;
    fx.groan(0.95, clamp((w.x - this.x) / 200, -1, 1));
  }

  /** In its jaws: fight, or it bites down. */
  private startGrab(w: Wels) {
    if (this.lock) this.closeLock();
    w.state = "grab";
    w.heading = Math.atan2(this.y - w.y, this.x - w.x);
    this.grab = { t: 2.3 - w.size * 0.2, n: 0, need: 9 + w.size * 2 };
    this.grabEl.hidden = false;
    fx.bite();
    this.shake = Math.max(this.shake, 1.2);
    this.hurt = 1.4;
    this.puff(this.x, this.y, 18, [80, 10, 10], 1.4);
  }

  /** Fighting it off: a kick, an elbow, a jab with the harpoon. */
  private struggle(n: number) {
    const g = this.grab;
    if (!g) return;
    g.n += n;
    this.shake = Math.max(this.shake, 0.4);
    this.bubbleBurst(this.x, this.y, 4);
    fx.thunk(true);
    if (g.n < g.need) return;
    // Free!
    this.grab = null;
    this.grabEl.hidden = true;
    if (this.grabBy === "lev") {
      this.grabBy = "wels";
      if (this.lev && this.lh) this.lev.release(this.lh);
      fx.thrash();
      this.slow = 0.6;
      this.stats.escapes++;
      this.hurtBy(1);
      return this.say("You tore free! GO!", 2000);
    }
    const w = this.wels;
    if (w) {
      w.state = "retreat";
      w.timer = 2;
      w.rest = 7;
      w.shake = 1;
      const a = Math.atan2(this.y - w.y, this.x - w.x);
      this.vx += Math.cos(a) * 200;
      this.vy += Math.sin(a) * 200;
    }
    fx.thrash();
    this.slow = 0.5;
    this.say("You broke free!", 1800);
    this.hurtBy(0.7);
    this.stats.escapes++;
  }

  /** Its tail, lashing round: knocked spinning, your lamp out, air knocked out of you. */
  /** Hurt (by `k`, 0–1): wounded, slowed, limping; your stride knocked out of you. */
  private hurtBy(k: number) {
    this.injury = Math.min(1, Math.max(this.injury, k));
    this.stride = 0;
    this.nextWince = 0.6;
  }

  private tailWhip(w: Wels) {
    this.hurtBy(0.55);
    w.rest = 4;
    const tail = w.spine[w.spine.length - 1];
    const a = Math.atan2(this.y - tail.y, this.x - tail.x);
    this.vx += Math.cos(a) * 190;
    this.vy += Math.sin(a) * 190;
    this.air = Math.max(1, this.air - 6);
    this.shake = Math.max(this.shake, 0.9);
    this.hurt = 0.8;
    this.lampFlick = 0;
    this.lampOff = 1.6;
    fx.whip();
    this.bubbleBurst(this.x, this.y, 14);
    this.say("Its tail struck you! Your lamp's out!", 2000);
  }

  /** It went right past you, its teeth an inch from you: the world slows a beat. */
  private nearMiss() {
    this.stats.closeCalls++;
    this.slow = 0.75;
    this.scare = Math.max(this.scare, 0.35);
    fx.heartbeat(1);
    this.say("NEAR MISS!", 1400);
  }

  /** Shift: a burst of kicks, the way you're aiming (a little air spent). */
  private dash() {
    if (this.phase !== "play") return;
    if (this.grab) return this.struggle(3);
    if (this.dashCd > 0) return;
    const a = this.mouse.on ? this.aim() : { x: this.x + this.facing * 10, y: this.y };
    const dx = a.x - this.x;
    const dy = a.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    this.vx += (dx / d) * 240;
    this.vy += (dy / d) * 240;
    this.dashT = 0.4;
    this.dashCd = DASH_CD;
    this.air = Math.max(1, this.air - 2);
    fx.boost();
    this.bubbleBurst(this.x - (dx / d) * 8, this.y - (dy / d) * 8, 14);
  }

  /** F: a flare, thrown where you aim: red light a good while, and it can't abide it. */
  private throwFlare() {
    if (this.phase !== "play") return;
    if (this.grab && this.grabBy === "lev" && this.flareCount > 0 && this.lev && this.lh) {
      this.flareCount--;
      this.stats.flares++;
      this.grab = null;
      this.grabEl.hidden = true;
      this.grabBy = "wels";
      this.flares.push({ x: this.x, y: this.y, vx: 0, vy: 0, life: 10 });
      this.lev.release(this.lh);
      fx.flare();
      this.slow = 0.6;
      return this.say("The flare burned it! It let go!", 2000);
    }
    if (this.grab) return;
    if (this.flareCount <= 0) return this.say("No flares left.", 1200);
    this.flareCount--;
    this.stats.flares++;
    const a = this.mouse.on ? this.aim() : { x: this.x + this.facing * 40, y: this.y };
    const dx = a.x - this.x;
    const dy = a.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    this.flares.push({ x: this.x, y: this.y, vx: (dx / d) * 170, vy: (dy / d) * 170, life: 16 });
    fx.flare();
    this.noise = Math.min(1, this.noise + 0.25);
  }

  /** Q: a sonar ping: a ring out round you, finding what's on the bottom, and it. (It hears it too.) */
  private ping() {
    if (this.phase !== "play" || this.grab) return;
    if (this.sonarCd > 0) return;
    this.sonarCd = SONAR_CD;
    this.sonar = { r: 0 };
    this.noise = 1;
    this.lev?.alert(0.35);
    fx.sonar();
    const w = this.wels;
    if (w && w.state !== "dead") {
      w.calm = Math.max(0, w.calm - 8);
      if (w.state === "away") w.timer = Math.min(w.timer, 2.5);
    }
  }

  /** What the Abyssal knows of the dive, this frame. */
  private levHost(): LevHost {
    const c = this.camera();
    return {
      t: this.t,
      W: this.W,
      VW: this.VW,
      VH,
      you: { x: this.x, y: this.y, vx: this.vx, vy: this.vy },
      cam: c,
      sight: this.sight(),
      noise: this.noise,
      lampOn: this.lampOn,
      holding: this.holding,
      playing: this.phase === "play",
      flares: this.flares,
      vents: this.vents,
      deepLine: this.deepLine(),
      maxBed: this.maxBed,
      bedAt: (x) => this.bedAt(x),
      depth: (y) => this.depth(y),
      water: (y) => this.daylight(waterAt(Math.min(1, this.depth(y) * this.pondDark + 0.12)), this.depth(y)),
      say: (t, ms) => this.say(t, ms),
      shake: (k) => (this.shake = Math.max(this.shake, k)),
      taken: () => this.levTaken(),
      crowd: [...this.others.values()].filter((o) => Math.hypot(o.x - this.x, o.y - this.y) < 350).length,
    };
  }

  /** The Abyssal, each frame; and what being near it does to everything else down there. */
  /** Someone else runs the catfish: eased to where they say it is, its body after its head. */
  private followWels(w: Wels, dt: number) {
    const f = this.farW;
    if (f) {
      this.ease(w, f, w.vx, w.vy, dt);
      w.heading = angleTo(w.heading, f.heading, Math.min(1, dt * 6));
      w.eyes = lerp(w.eyes, f.eyes, Math.min(1, dt * 5));
      w.mouth = lerp(w.mouth, f.mouth, Math.min(1, dt * 5));
      w.seen = lerp(w.seen, f.seen, Math.min(1, dt * 4));
      w.reveal = lerp(w.reveal, f.reveal, Math.min(1, dt * 4));
    }
    w.shake = Math.max(0, w.shake - dt * 3);
    const seg = w.len / (w.spine.length - 1);
    w.spine[0].x = w.x;
    w.spine[0].y = w.y;
    for (let i = 1; i < w.spine.length; i++) {
      const a = w.spine[i - 1];
      const b = w.spine[i];
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      b.x = a.x + ((b.x - a.x) / d) * seg;
      b.y = a.y + ((b.y - a.y) / d) * seg;
    }
    w.wave += dt * (1.6 + Math.hypot(w.vx, w.vy) / 30);
    if (w.state === "dead" && !w.got) this.welsGotBody = { x: w.x, y: w.y };
  }

  private stepLev(dt: number) {
    const L = this.lev;
    if (!L) return;
    this.lh = this.levHost();
    if (this.runs("l")) {
      L.step(dt, this.lh);
      // (It let go of you: a friend's harpoon in its eyes, or anything else that made it.)
      if (this.grab && this.grabBy === "lev" && L.state !== "hold") {
        this.grab = null;
        this.grabEl.hidden = true;
        this.grabBy = "wels";
        this.slow = 0.6;
        this.stats.escapes++;
        fx.thrash();
        this.say("It let go of you! GO!", 2000);
      }
      this.toldHeld = false;
    } else {
      L.shadow(dt, this.lh);
      // It has one of the others: tell everyone else how to get them free.
      if (L.state === "hold" && !this.toldHeld) {
        this.toldHeld = true;
        const who = this.others.get(this.own.l)?.name ?? "someone";
        this.say(`It's got ${who}! Harpoon its eyes!`, 2600);
      } else if (L.state !== "hold") this.toldHeld = false;
    }
    this.levPing = Math.max(0, this.levPing - dt);
    const c = L.closeness(this.lh);
    this.levClose = c;
    this.fear = lerp(this.fear, c, Math.min(1, dt * 2));
    if (c > 0.15) {
      // Everything alive gets out of its way.
      this.life?.scare(L.x, L.y, 420);
      for (const f of this.fish) if (!f.got && Math.hypot(f.x - L.x, f.y - L.y) < 420) f.scared = Math.max(f.scared, 1.5);
    }
  }

  /** Its arms round you, its jaws on you. Almost nobody gets free. */
  private levTaken() {
    if (this.lock) this.closeLock();
    this.grabBy = "lev";
    // (Others near: a little longer before it's too late, for them to get you free.)
    this.grab = { t: this.others.size && this.lh?.crowd ? 4 : 2.6, n: 0, need: 30 };
    this.grabEl.hidden = false;
    fx.bite();
    fx.jumpScare();
    this.shake = Math.max(this.shake, 1.6);
    this.hurt = 1.4;
    this.scare = 1;
  }

  /** L: your lamp off (it can't see you; you can hardly see) or on. */
  private toggleLamp() {
    if (this.phase !== "play") return;
    this.lampOn = !this.lampOn;
    fx.click();
    this.say(this.lampOn ? "Lamp on." : "Lamp off. It can't see you… and you can hardly see.", 1600);
  }

  /** How much noise you make (and what it hears); holding your breath; running out of it. */
  private stepStealth(dt: number) {
    const sp = Math.hypot(this.vx, this.vy);
    const want = clamp(sp / 130, 0, 0.55) + (this.dashT > 0 ? 0.45 : 0) + (this.holding ? 0 : 0.1) + (this.grab ? 1 : 0);
    this.noise = Math.max(want, this.noise - dt * 0.35);
    // Holding your breath: no bubbles, no sound; it runs out, and then you gasp.
    const could = this.holdKey && this.phase === "play" && this.breath > 0.02 && !this.grab;
    if (could && !this.holding) fx.holdBreath();
    this.holding = could;
    if (this.holding) {
      this.breath = Math.max(0, this.breath - dt / 9);
      if (this.breath <= 0.02) {
        this.holding = false;
        this.holdKey = false;
        this.noise = 1;
        fx.breathe(1);
        this.bubbleBurst(this.x + this.facing * 6, this.y - 5, 22);
        this.say("You gasp for air!", 1400);
      }
    } else this.breath = Math.min(1, this.breath + dt / 6);
    // What it makes of you: noisy and lit, it comes; dark and silent, it loses you.
    const w = this.wels;
    if (!w || w.state === "dead") return;
    const sensed = this.noise + (this.lampOn ? 0.3 : 0) - (this.holding ? 0.2 : 0);
    if (w.state === "stalk" || w.state === "lurk" || w.state === "still") {
      if (sensed < 0.18) {
        // (It's lost you: back off into the murk it goes, unsure.)
        w.calm = Math.min(60, w.calm + dt * 3);
        if (w.state === "stalk" && this.rand() < dt * 0.15) {
          w.state = "lurk";
          w.timer = 4 + this.rand() * 4;
        }
      } else if (sensed > 0.6) w.calm = Math.max(0, w.calm - dt * (sensed - 0.4) * 2);
    } else if (w.state === "away" && sensed > 0.7) w.timer -= dt * (sensed - 0.5) * 2;
  }

  /** The plankton: where anything moves through, it flares blue-green, and fades. You'll see it light up as something comes. */
  private stepPlankton(dt: number) {
    if (!this.plankton.length) return;
    const c = this.camera();
    const movers: { x: number; y: number; r: number }[] = [];
    if (Math.hypot(this.vx, this.vy) > 10) movers.push({ x: this.x, y: this.y, r: 18 + Math.hypot(this.vx, this.vy) * 0.08 });
    const w = this.wels;
    if (w && w.state !== "away" && w.state !== "dead" && w.state !== "charge" && Math.hypot(w.vx, w.vy) > 8) {
      for (let i = 0; i < w.spine.length; i += 3) movers.push({ x: w.spine[i].x, y: w.spine[i].y, r: this.welsWidth(i / (w.spine.length - 1)) * 0.6 + 10 });
    }
    for (const f of this.fish) if (!f.got && !f.dead && Math.hypot(f.vx, f.vy) > 20) movers.push({ x: f.x, y: f.y, r: 8 });
    if (this.lev) movers.push(...this.lev.movers());
    let lo = 0;
    let hi = this.plankton.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (this.plankton[m].x < c.x - 30) lo = m + 1;
      else hi = m;
    }
    for (let i = lo; i < this.plankton.length; i++) {
      const p = this.plankton[i];
      if (p.x > c.x + this.VW + 30) break;
      p.lit = Math.max(0, p.lit - dt * 0.6);
      for (const m of movers) {
        const dx = p.x - m.x;
        const dy = p.y - m.y;
        if (dx * dx + dy * dy < m.r * m.r) p.lit = 1;
      }
    }
  }

  /** The storm: now and then lightning, flickering down through the water, lighting everything at once. */
  private stepStorm(dt: number) {
    this.flash = 0;
    if (!this.storm || this.phase !== "play") return;
    if (this.strike) {
      const st = this.strike;
      st.t += dt;
      const k = (a: number, b: number) => (st.t > a && st.t < b ? 1 - (st.t - a) / (b - a) : 0);
      this.flash = Math.max(k(0, 0.14), k(0.22, 0.3) * 0.7, k(0.42, 0.62));
      if (st.t > 0.7) this.strike = null;
      return;
    }
    this.nextStrike -= dt;
    if (this.nextStrike <= 0) {
      this.nextStrike = 14 + this.rand() * 22;
      this.strike = { t: 0 };
      // (The thunder after, muffled through the water.)
      window.setTimeout(() => this.phase === "play" && fx.thunder(), 900 + this.rand() * 1800);
    }
  }

  /** Silt: kicked up off the bottom (by you, by it), thick, hanging, slowly settling. */
  private stepSilt(dt: number) {
    const sp = Math.hypot(this.vx, this.vy);
    const bed = this.bedAt(this.x);
    if (this.phase === "play" && this.y > bed - 18 && sp > 35 && Math.random() < dt * (sp / 18)) this.kickSilt(this.x - this.facing * 6, bed - 4, 10 + sp * 0.08);
    const w = this.wels;
    if (w && w.state !== "away" && w.state !== "dead" && Math.hypot(w.vx, w.vy) > 60) {
      const tail = w.spine[w.spine.length - 1];
      if (tail.y > this.bedAt(tail.x) - 22 && Math.random() < dt * 8) this.kickSilt(tail.x, this.bedAt(tail.x) - 4, 18);
    }
    for (const c of this.silt) {
      c.life -= dt;
      c.r += dt * (6 + c.r * 0.04);
      c.y += dt * 1.5;
    }
    this.silt = this.silt.filter((c) => c.life > 0);
  }

  private kickSilt(x: number, y: number, r: number) {
    if (this.silt.length > 60) this.silt.shift();
    const life = 7 + Math.random() * 6;
    this.silt.push({ x: x + (Math.random() - 0.5) * 10, y: y - Math.random() * 6, r: r * 1.4, life, max: life });
  }

  /** The vents: now and then one rumbles, and erupts: a column of boiling bubbles that carries anything in it up. */
  private stepVents(dt: number) {
    for (const v of this.vents) {
      const bed = this.bedAt(v.x);
      const near = Math.abs(this.x - v.x) < this.VW * 0.6;
      if (v.until > 0) {
        v.until -= dt;
        for (let i = 0; i < 4; i++) if (Math.random() < dt * 60) this.bubbles.push({ x: v.x + (Math.random() - 0.5) * 18, y: bed - 4, r: 1 + Math.random() * 3, vy: -90 - Math.random() * 80, wob: Math.random() * 6 });
        if (Math.random() < dt * 6) this.kickSilt(v.x, bed - 6, 14);
        // Caught in it: carried up.
        if (Math.abs(this.x - v.x) < 22 && this.y > bed - 260 && this.y < bed) {
          this.vy -= 380 * dt;
          this.vx += (v.x - this.x) * dt * 2;
        }
        // (It won't go through it.)
        const w = this.wels;
        if (w && Math.abs(w.x - v.x) < 26 && (w.state === "lunge" || w.state === "windup" || w.state === "stalk")) {
          w.state = "retreat";
          w.timer = 2;
        }
        if (near) this.shake = Math.max(this.shake, 0.12);
        continue;
      }
      if (v.warn > 0) {
        v.warn -= dt;
        if (Math.random() < dt * 20) this.bubbles.push({ x: v.x + (Math.random() - 0.5) * 8, y: bed - 3, r: 0.8 + Math.random() * 1.5, vy: -30, wob: Math.random() * 6 });
        if (near) this.shake = Math.max(this.shake, 0.06);
        if (v.warn <= 0) {
          v.until = 2.6;
          if (near) fx.erupt();
        }
        continue;
      }
      v.erupt -= dt;
      if (v.erupt <= 0) {
        v.erupt = 22 + Math.random() * 26;
        v.warn = 1.6;
        if (near) fx.stir();
      }
    }
  }

  /** The tools each frame; the flares burning, the sonar's ring, the air pockets, the grab. */
  private stepTools(dt: number) {
    // Healing, slowly (about a minute from the worst); a wince now and then while it hurts.
    if (this.injury > 0) {
      this.injury = Math.max(0, this.injury - dt / 70);
      this.nextWince -= dt;
      if (this.nextWince <= 0 && this.phase === "play") {
        this.nextWince = 4 + Math.random() * 6;
        fx.wince(this.injury);
        this.bubbleBurst(this.x + this.facing * 6, this.y - 4, 4);
      }
    }
    this.stepStealth(dt);
    this.stepPlankton(dt);
    this.stepStorm(dt);
    this.stepSilt(dt);
    this.stepVents(dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.dashT = Math.max(0, this.dashT - dt);
    this.sonarCd = Math.max(0, this.sonarCd - dt);
    if (this.dashT > 0 && Math.random() < dt * 40) this.bubbleBurst(this.x - this.facing * 8, this.y, 1);
    const w = this.wels;
    for (const f of this.flares) {
      f.life -= dt;
      f.vx *= Math.exp(-dt * 2.2);
      f.vy = f.vy * Math.exp(-dt * 2.2) + 22 * dt;
      f.x = clamp(f.x + f.vx * dt, 5, this.W - 5);
      f.y = Math.min(f.y + f.vy * dt, this.bedAt(f.x) - 2);
      if (Math.random() < dt * 12) this.bubbles.push({ x: f.x, y: f.y - 2, r: 0.6 + Math.random(), vy: -20, wob: Math.random() * 6 });
      // It can't stand it: near a burning flare it won't come in; caught coming for you, it breaks off.
      if (w && f.life > 1.5 && w.state !== "dead" && w.state !== "away") {
        const d = Math.hypot(w.x - f.x, w.y - f.y);
        if (d < 120 && (w.state === "windup" || w.state === "lunge" || w.state === "sneak" || w.state === "charge" || w.state === "ambush")) {
          w.state = "retreat";
          w.timer = 3;
          w.rest = 8;
          this.scaredOff = Math.max(this.scaredOff, 12);
          fx.thrash();
          this.say("The flare drove it off!", 1800);
        } else if (d < 100 && (w.state === "stalk" || w.state === "still" || w.state === "lurk")) {
          w.x += ((w.x - f.x) / (d || 1)) * 60 * dt;
          w.y += ((w.y - f.y) / (d || 1)) * 60 * dt;
        }
      }
    }
    this.flares = this.flares.filter((f) => f.life > 0);
    if (this.sonar) {
      const prev = this.sonar.r;
      this.sonar.r += 340 * dt;
      const r = this.sonar.r;
      for (const j of this.junk) {
        if (j.got || j.taken) continue;
        const d = Math.hypot(j.x - this.x, j.y - this.y);
        if (d >= prev && d < r) j.ping = 4;
      }
      if (w && w.state !== "away" && w.state !== "dead") {
        const d = Math.hypot(w.x - this.x, w.y - this.y);
        if (d >= prev && d < r) {
          w.pinged = 1.6;
          fx.glare(0);
        }
      }
      if (this.lev && this.lev.z < 1.5) {
        const d = Math.hypot(this.lev.x - this.x, this.lev.y - this.y) / (1 + this.lev.z);
        if (d >= prev && d < r) {
          this.levPing = 2.2;
          fx.glare(0);
        }
      }
      if (r > 420) this.sonar = null;
    }
    for (const j of this.junk) if (j.ping) j.ping = Math.max(0, j.ping - dt);
    for (const p of this.pockets) {
      if (p.used || this.phase !== "play") continue;
      if (Math.hypot(this.x - p.x, this.y - p.y) < 16) {
        p.used = true;
        this.air = Math.min(this.airMax, this.air + 20);
        fx.gulp();
        this.bubbleBurst(p.x, p.y, 24);
        this.say("An air pocket! +20 s of air", 1800);
      }
    }
    const g = this.grab;
    if (g) {
      g.t -= dt;
      this.shake = Math.max(this.shake, 0.3);
      if (g.t <= 0 && this.grabBy === "lev") {
        // Taken.
        this.grab = null;
        this.grabEl.hidden = true;
        this.grabBy = "wels";
        this.phase = "blackout";
        this.phaseT = 0;
        fx.bite();
        this.say("The Abyssal took you down into the dark…", 3600);
        this.veil.classList.add("black");
        this.veil.style.opacity = "1";
      } else if (g.t <= 0) {
        this.grab = null;
        this.grabEl.hidden = true;
        if (w) {
          w.state = "retreat";
          w.timer = 2;
          w.rest = 7;
        }
        this.bitten();
      }
    }
    // (Quiet before it comes: the pond's sounds fall away.)
    const coming = (!!this.lev && (["tell", "strike", "hold"].includes(this.lev.state) || this.levClose > 0.5)) || (!!w && (w.state === "windup" || w.state === "ambush" || w.state === "charge" || w.state === "grab" || (w.state === "sneak" && Math.hypot(w.x - this.x, w.y - this.y) < 160)));
    this.hush = lerp(this.hush, coming ? 1 : 0, Math.min(1, dt * (coming ? 3 : 0.8)));
  }

  /** Out of nowhere: right there, all of it at once, eyes blazing, mouth wide, and coming. */
  private jumpScare(w: Wels, caught: boolean) {
    if (this.phase !== "play") return;
    // (Caught in your lamp: it's right there, and as startled as you; it bolts. Not caught: it's coming, and you've a moment.)
    w.state = caught ? "retreat" : "windup";
    w.timer = caught ? 3 : 0.6;
    this.el.classList.remove("jolt");
    void this.el.offsetWidth;
    this.el.classList.add("jolt");
    this.tear = 0.3;
    if (caught) w.rest = Math.max(w.rest, 6);
    w.reveal = 1;
    w.seen = 1;
    w.eyes = 1;
    w.mouth = 0.8;
    w.spotted = true;
    w.heading = Math.atan2(this.y - w.y, this.x - w.x);
    fx.jumpScare();
    this.shake = Math.max(this.shake, 1.3);
    this.scare = 1;
    this.dread = Math.max(this.dread, 1.2);
  }

  private strikeWels(damage: number, mult: number, at = 0, side = 1) {
    const w = this.wels!;
    w.hp -= damage * mult;
    w.shake = 1;
    w.lastHit = this.t;
    this.stats.hits++;
    fx.thunk(true);
    // The harpoon stays in it, its line trailing; and it bleeds.
    w.stuck.push({ i: Math.max(1, at), side, a: (this.rand() - 0.5) * 0.8 });
    if (w.stuck.length > 7) w.stuck.shift();
    const hp = w.spine[Math.min(w.spine.length - 1, at)];
    this.puff(hp.x, hp.y, 14, [120, 10, 14], 1.6);
    this.puff(w.x, w.y, 16, [40, 30, 26], 1);
    if (w.hp <= 0) {
      w.state = "dead";
      w.vy = 0;
      fx.welsDies();
      // Its last: the world slowing, a great cloud of blood, the thrashing stopping.
      this.slow = 1.8;
      this.shake = Math.max(this.shake, 1.2);
      for (let k = 0; k < 10; k++) {
        const p = w.spine[Math.floor(this.rand() * w.spine.length)];
        this.puff(p.x + (this.rand() - 0.5) * 20, p.y + (this.rand() - 0.5) * 20, 18 + this.rand() * 18, [110, 8, 12], 3 + this.rand() * 2);
      }
      this.bubbleBurst(w.x, w.y, 40);
      const name = WELS_NAMES[w.size];
      this.stats.slain = name;
      this.banner.textContent = w.size === 3 ? "THE ABYSSAL HAS FALLEN" : `${name.toUpperCase()} IS SLAIN`;
      this.banner.classList.remove("show");
      void this.banner.offsetWidth;
      this.banner.classList.add("show");
      this.say("It's dead. Swim to it and take it.", 3000);
      return;
    }
    fx.thrash();
    // Shot while it's close and curious (eyes alight), or as it winds up to come for you: frightened off, for a good while.
    const curious = (w.state === "still" || w.state === "stalk" || w.state === "lurk") && w.glare > 0;
    const attacking = w.state === "windup" || w.state === "lunge" || w.state === "feint" || w.rage > 0.3;
    let off = curious && !attacking;
    if (attacking) {
      // Coming for you: it takes two or three to drive it off.
      w.hitsTaken++;
      if (w.hitsTaken < w.hitsNeed) {
        this.shake = Math.max(this.shake, 0.6);
        fx.groan(1, clamp((w.x - this.x) / 200, -1, 1));
        this.say(`It's still coming! (${w.hitsNeed - w.hitsTaken} more)`, 1200);
        return;
      }
      off = true;
      w.rage = 0;
    }
    if (off) {
      w.hitsTaken = 0;
      w.state = "retreat";
      w.timer = 3;
      w.calm = 20;
      w.nextGroan = 6;
      this.scaredOff = 25 + this.rand() * 15;
      this.say(w.hp <= w.max / 3 ? "It's weakening… it's fled into the dark." : "You scared it off! It's fled into the dark.", 2200);
      return;
    }
    // Hit at the wrong time: hurt, it's off; or, worked up, only angrier: straight back at you.
    if (this.rand() < 0.35 + 0.15 * w.size) return this.enrage(w);
    w.state = "retreat";
    w.timer = 2;
    this.say(w.hp <= w.max / 3 ? "It's weakening…" : "Hit! It's gone off into the dark.", 1600);
  }

  /** Triggered: a roar that shakes the water, its eyes gone blood red, and it's coming. */
  private enrage(w: Wels) {
    w.rage = Math.min(1, w.rage + 0.6);
    w.calm = 0;
    w.rest = Math.min(w.rest, 1.2);
    w.state = "windup";
    w.timer = 1.4;
    w.eyes = 1;
    w.reveal = 1;
    w.seen = 1;
    fx.roar();
    this.shake = Math.max(this.shake, 1.6);
    this.rageFlash = 1;
    this.say("You've made it angry…", 2400);
  }

  private bitten() {
    const size = this.wels?.size ?? 0;
    const biteAir = Math.round(BITE_AIR * 0.5 * WELS_SIZES[size].bite);
    this.air = Math.max(1, this.air - biteAir);
    if (this.lock) this.closeLock();
    this.bites++;
    this.wounded = 30;
    this.hurtBy(1);
    if (this.bites >= 2 && this.phase === "play") {
      // Taken: dragged down into the dark, and that's the dive over (and all you found with it).
      fx.bite();
      this.hurt = 1.4;
      this.shake = 1.2;
      this.phase = "blackout";
      this.phaseT = 0;
      this.say("It dragged you down into the dark…", 3200);
      this.veil.classList.add("black");
      this.veil.style.opacity = "1";
      return;
    }
    this.hurt = 1.4;
    this.shake = 1;
    fx.bite();
    const w = this.wels!;
    const a = Math.atan2(this.y - w.y, this.x - w.x);
    this.vx += Math.cos(a) * 160;
    this.vy += Math.sin(a) * 160;
    this.puff(this.x, this.y, 22, [30, 26, 22], 1.2);
    this.bubbleBurst(this.x, this.y, 20);
    // It tore the last thing you got out of your bag: it sinks back to the bottom.
    const lost = this.bag.length ? this.bag[this.bag.length - 1] : null;
    if (lost && lost.kind === "junk") {
      this.bag.pop();
      const j = this.junk.find((q) => q.index === lost.index)!;
      j.got = false;
      j.taken = 0;
      j.falling = true;
      j.vy = -20;
      j.x = this.x;
      j.y = this.y;
      this.say(`It bit you! −${biteAir}s of air, and the ${j.thing.name} fell out of your bag.`, 3000);
    } else if (lost && lost.kind === "fish") {
      this.bag.pop();
      this.say(`It bit you! −${biteAir}s of air, and it took your ${this.fish[lost.index].thing.name}.`, 3000);
    } else this.say(`It bit you! You're bleeding… once more and you're done.`, 3200);
  }

  /**
   * Your lamp, with something big about: it stutters now and then, and
   * sometimes dies outright for a few seconds (the bigger it is, the more).
   */
  private stepLamp(dt: number) {
    const w = this.wels;
    const levNear = !!this.lev && this.levClose > 0.3;
    const near = levNear || (w && w.size > 0 && w.state !== "away" && w.state !== "dead" && w.state !== "retreat" && this.depth(this.y) > 0.3 && Math.hypot(w.x - this.x, w.y - this.y) < this.sight() * 2.6);
    if (this.lampOff > 0) {
      this.lampOff -= dt;
      this.lamp = 0.04 + (Math.random() < 0.03 ? 0.3 : 0);
      if (this.lampOff <= 0) {
        this.lampFlick = 0.5;
        fx.lampOn();
      }
      return;
    }
    if (this.lampFlick > 0) {
      this.lampFlick -= dt;
      // (On, off, half: a dying contact.)
      const k = Math.sin(this.t * 53) * Math.sin(this.t * 17.3 + 1);
      this.lamp = k > 0.1 ? 1 : k > -0.4 ? 0.35 : 0.05;
      if (this.lampFlick <= 0) this.lamp = 1;
      return;
    }
    this.lamp = 1;
    if (!near || this.phase !== "play") return;
    this.nextGlitch -= dt * (levNear ? 2.5 : w ? w.size : 0);
    if (this.nextGlitch <= 0) {
      this.nextGlitch = 12 + this.rand() * 14;
      this.lampFlick = 0.7 + this.rand() * 0.6;
      fx.lampFlicker();
      if (this.rand() < 0.35 + 0.3 * (levNear ? 1.5 : w ? w.size : 0)) {
        window.setTimeout(() => {
          if (this.phase !== "play") return;
          this.lampFlick = 0;
          this.lampOff = 2 + this.rand() * 2;
          fx.lampOut();
        }, 700);
      }
    }
  }

  /** Someone else diving here: where they are now (`state` 0: they've come up). */
  diver(id: number, x: number, y: number, pose: number, tilt: number, state: number, look: number, style: number, name: string) {
    if (state >= 2) return this.theyTook(state, x, name);
    if (!state) {
      this.others.delete(id);
      this.reown();
      return;
    }
    let o = this.others.get(id);
    if (!o) {
      o = { x, y, tx: x, ty: y, pose, tilt, seen: this.t, art: diverFrames(look, style), name, shot: null, sx: x, sy: y, t0: Infinity, synced: false, noise: 0, lamp: true, held: false };
      this.others.set(id, o);
      this.say(`🤿 ${name} is diving here too`, 2000);
    }
    o.tx = x;
    o.ty = y;
    o.pose = pose;
    o.tilt = tilt;
    o.seen = this.t;
  }

  /** Off the line: there (it pulls free as you pass), or let go on the way (it reels back in); you glide on. */
  private letGo(arrived: boolean) {
    const gr = this.grapple;
    this.grapple = null;
    this.zipT = 0.7;
    const sh = this.shot;
    if (arrived) {
      this.shot = null;
      this.reload = Math.min(this.reload, 0.25);
      fx.thunk(false);
      if (gr) {
        this.kickSilt(gr.x, gr.y - 3, 14);
        this.bubbleBurst(gr.x, gr.y - 4, 10);
      }
    } else if (sh) {
      sh.stuck = 0;
      sh.back = true;
      fx.reel();
    }
  }

  /** Something you've taken, passed on to the others in the pond (2 a thing off the bottom, 3 a fish, 4 the chest, 5 the catfish), so it's gone for them too. */
  private share(what: number, index: number) {
    this.onMove?.(index, 0, 0, 0, what);
  }

  /** Someone else down here took something: gone from your pond too. */
  private theyTook(what: number, index: number, name: string) {
    if (what === 2) {
      const j = this.junk.find((q) => q.index === index);
      if (!j || j.got || j.taken) return;
      j.got = true;
      this.puff(j.x, j.y, 10, [70, 60, 44], 0.9);
      if (Math.hypot(j.x - this.x, j.y - this.y) < this.VW) this.say(`${name} took the ${j.thing.name}`, 1400);
    } else if (what === 3) {
      const f = this.fish.find((q) => q.index === index);
      if (!f || f.got) return;
      f.got = true;
      if (Math.hypot(f.x - this.x, f.y - this.y) < this.VW) this.say(`${name} got the ${f.thing.name}`, 1400);
    } else if (what === 5 && this.wels && !this.wels.got) {
      this.wels.got = true;
      this.welsGotBody = null;
      this.say(`${name} took the catfish`, 2200);
    } else if (what === 4 && this.chest && !this.chest.got) {
      this.chest.got = true;
      this.chest.jammed = true;
      if (this.lock) this.closeLock();
      this.say(`${name} opened the treasure chest!`, 2200);
    }
  }

  /** You, passed on (a few times a second); and the others, eased toward where they were last heard of. */
  private stepOthers(dt: number) {
    this.sendAt -= dt;
    if (this.onMove && this.phase === "play" && this.sendAt <= 0) {
      this.sendAt = 0.12;
      const k = Math.sin(this.kick * 2);
      const frame = Math.hypot(this.vx, this.vy) > 8 ? (k > 0 ? 1 : 2) : 0;
      this.onMove(clamp(Math.round(this.x), 0, 65535), clamp(Math.round(this.y + 64), 0, 65535), (this.facing > 0 ? 1 : 0) | (frame << 1), clamp(Math.round(((this.tilt + 1.6) / 3.2) * 255), 0, 255), 1);
    }
    for (const [id, o] of this.others) {
      if (this.t - o.seen > 3) {
        this.others.delete(id);
        this.reown();
        continue;
      }
      o.x = lerp(o.x, o.tx, Math.min(1, dt * 8));
      o.y = lerp(o.y, o.ty, Math.min(1, dt * 8));
      // (Their harpoon: eased along after where it was last heard of; snapped to a new shot.)
      if (o.shot) {
        if (Math.hypot(o.shot[0] - o.sx, o.shot[1] - o.sy) > 90) {
          o.sx = o.shot[0];
          o.sy = o.shot[1];
        } else {
          o.sx = lerp(o.sx, o.shot[0], Math.min(1, dt * 12));
          o.sy = lerp(o.sy, o.shot[1], Math.min(1, dt * 12));
        }
      }
    }
    this.sendSync(dt);
  }

  // ---- diving together ----

  /** Your game runs `k` for everyone. */
  private runs(k: Run): boolean {
    return this.own[k] === this.me;
  }

  /** Who's been down longest (yours to run, what nobody else is running): earliest in, then the lowest id. */
  private host(): number {
    let best = this.me;
    let bt = this.t0;
    for (const [id, o] of this.others) if (o.t0 < bt || (o.t0 === bt && id < best)) [best, bt] = [id, o.t0];
    return best;
  }

  /** Someone's gone: what they ran goes to whoever's been down longest (carrying on from where it was last heard of). */
  private reown() {
    for (const k of RUNS)
      if (this.own[k] !== this.me && !this.others.has(this.own[k])) {
        this.own[k] = this.host();
        if (this.own[k] === this.me) this.tookOver(k);
      }
  }

  /** `k` as it is now, for the others. */
  private stateOf(k: Run): unknown {
    if (k === "w" && this.wels) {
      // (Its spine they work out for themselves, from where its head goes.)
      const { spine, ...rest } = this.wels;
      return rest;
    }
    if (k === "l" && this.lev) return this.lev.snap();
    if (k === "g" && this.gloom) {
      const g = this.gloom;
      return { x: g.x, y: g.y, vx: g.vx, vy: g.vy, heading: g.heading, fled: g.fled, home: g.home };
    }
    if (k === "f") {
      const a: number[] = [];
      for (const f of this.fish) if (!f.got && f.dead <= 0) a.push(f.index, f.x, f.y, f.vx, f.vy, f.heading);
      return a;
    }
    return null;
  }

  /** Where `k` is (to hand it to whoever's nearest), and whether it's in the middle of something (then it stays with you). */
  private whereIs(k: Run): { x: number; y: number; busy: boolean } | null {
    if (k === "w" && this.wels) {
      const w = this.wels;
      return { x: w.x, y: w.y, busy: !["away", "lurk", "stalk", "hide", "retreat", "dead"].includes(w.state) || !!this.grab };
    }
    if (k === "l" && this.lev) return { x: this.lev.x, y: this.lev.y, busy: this.lev.busy || !!this.grab };
    if (k === "g" && this.gloom) return { x: this.gloom.x, y: this.gloom.y, busy: false };
    return null;
  }

  /**
   * Who `k` would go for of all of you down here: whoever it hears and sees
   * most (noise, a lamp on), nearest, and best of all on their own (a
   * straggler away from the rest); the gloom fish, simply whoever's nearest.
   * Yours unless someone else is clearly more to its taste.
   */
  private prey(k: Run, at: { x: number; y: number }): number {
    const divers = [{ id: this.me, x: this.x, y: this.y, noise: this.noise, lamp: this.lampOn, held: !!this.grab }];
    for (const [id, o] of this.others) if (o.synced) divers.push({ id, x: o.x, y: o.y, noise: o.noise, lamp: o.lamp, held: o.held });
    if (divers.length < 2) return this.me;
    const score = (d: (typeof divers)[number]) => {
      const dist = Math.hypot(d.x - at.x, d.y - at.y);
      if (k === "g") return 1 / (dist + 80);
      let alone = Infinity;
      for (const e of divers) if (e !== d) alone = Math.min(alone, Math.hypot(e.x - d.x, e.y - d.y));
      return ((0.2 + d.noise + (d.lamp ? 0.25 : 0)) * (1 + 0.6 * clamp(alone / 250, 0, 1)) * (d.held ? 0.2 : 1)) / (dist + 150);
    };
    const mine = score(divers[0]);
    let best = divers[0];
    let bs = mine * 1.35;
    for (const d of divers.slice(1)) {
      const sc = score(d);
      if (sc > bs) [best, bs] = [d, sc];
    }
    return best.id;
  }

  /** The catfish as it looks (where, which way, its eyes and mouth, how much of it shows): what the others ease toward. */
  private welsLook(w: Wels) {
    return { x: w.x, y: w.y, heading: w.heading, eyes: w.eyes, mouth: w.mouth, seen: w.seen, reveal: w.reveal };
  }

  /** It's yours now, part way through something: whoever it was going for isn't you, so it gives that up. */
  private tookOver(k: Run) {
    this.ownAt[k] = this.t;
    const w = this.wels;
    if (k === "w" && w && ["windup", "lunge", "grab", "charge", "feint", "ambush"].includes(w.state)) {
      w.state = "retreat";
      w.timer = 3;
    }
    if (k === "l" && this.lev) {
      this.lh = this.lh ?? this.levHost();
      this.lev.takeover(this.lh);
    }
  }

  /** What your dive tells the others: your harpoon, what you run (and who it's going to), your shots into theirs. */
  private sendSync(dt: number) {
    this.syncAt -= dt;
    const shots = this.outbox.hw.length + this.outbox.hl.length + this.outbox.hg;
    if (!this.onSync || this.phase !== "play" || !this.others.size || (this.syncAt > 0 && !shots)) return;
    this.syncAt = 0.15;
    const sh = this.shot;
    const p: Record<string, unknown> = { t0: this.t0, sh: sh ? [sh.x, sh.y, this.grapple ? 1 : 0] : 0, n: this.noise, lp: this.lampOn ? 1 : 0, gr: this.grab ? 1 : 0 };
    for (const k of RUNS) {
      if (!this.runs(k)) continue;
      // Not in the middle of something, and it'd sooner go for someone else: theirs to run now (so it comes for them).
      const at = this.whereIs(k);
      if (at && !at.busy && this.t - this.ownAt[k] > 3) {
        const to = this.prey(k, at);
        if (to !== this.me) {
          this.own[k] = to;
          this.ownAt[k] = this.t;
          if (k === "w" && this.wels) this.farW = this.welsLook(this.wels);
          if (k === "g") this.farG = { x: at.x, y: at.y };
        }
      }
      const st = this.stateOf(k);
      if (st) p[k] = [this.own[k], st];
    }
    if (this.outbox.hw.length) p.hw = this.outbox.hw;
    if (this.outbox.hl.length) p.hl = this.outbox.hl;
    if (this.outbox.hg) p.hg = 1;
    this.outbox = { hw: [], hl: [], hg: 0 };
    const round = (_k: string, v: unknown) => (typeof v === "number" ? Math.round(v * 100) / 100 : v);
    let data = JSON.stringify(p, round);
    if (data.length > 2900) {
      delete p.f;
      data = JSON.stringify(p, round);
    }
    if (data.length <= 2900) this.onSync(data);
  }

  /** What someone else's dive told yours. */
  sync(id: number, data: string) {
    let p: Record<string, unknown>;
    try {
      p = JSON.parse(data);
    } catch {
      return;
    }
    const o = this.others.get(id);
    if (o) {
      const was = o.shot?.[2];
      o.shot = Array.isArray(p.sh) ? (p.sh as number[]) : null;
      if (typeof p.t0 === "number") o.t0 = p.t0;
      o.noise = typeof p.n === "number" ? p.n : 0;
      o.lamp = p.lp !== 0;
      o.held = p.gr === 1;
      o.synced = true;
      // (Their grapple biting in, near you: you hear it.)
      if (o.shot && o.shot[2] && !was && Math.hypot(o.shot[0] - this.x, o.shot[1] - this.y) < this.VW * 0.6) fx.grappleLatch();
    }
    for (const k of RUNS) {
      const v = p[k];
      // (When they went down: from this very message, as their arrival may not have reached you yet.)
      if (Array.isArray(v)) this.heard(k, id, v[0] as number, v[1], typeof p.t0 === "number" ? p.t0 : (o?.t0 ?? Infinity));
    }
    // Their shots into what you run: as if they were yours.
    if (Array.isArray(p.hw) && this.wels && this.runs("w")) for (const h of p.hw as number[][]) if (this.wels.state !== "dead") this.strikeWels(h[0], h[1], h[2], h[3]);
    if (Array.isArray(p.hl) && this.lev && this.lh && this.runs("l")) for (const h of p.hl as [string, number][]) this.lev.hit(h[0] === "head" ? "head" : "body", h[1], this.lh);
    if (p.hg && this.gloom && this.runs("g") && this.gloom.fled <= 0) {
      this.gloom.fled = 14;
      this.puff(this.gloom.x, this.gloom.y, 22, [20, 10, 30], 1.4);
    }
  }

  /** `from` says `owner` runs `k`, and how it is. */
  private heard(k: Run, from: number, owner: number, st: unknown, theirT0: number) {
    const mine = this.runs(k);
    if (owner === this.me) {
      // Handed to you: yours from here, right where it is.
      if (!mine) {
        this.own[k] = this.me;
        this.takeOn(k, st, true);
        this.ownAt[k] = this.t;
      }
      return;
    }
    // Both of you running it (you'd each been down alone): whoever's been down longer keeps it.
    if (mine && (theirT0 > this.t0 || (theirT0 === this.t0 && from > this.me))) return;
    if (this.own[k] !== owner) this.ownAt[k] = this.t;
    this.own[k] = owner;
    this.takeOn(k, st, false);
  }

  /** How `k` is, from whoever runs it (`jump`: right there now, else eased toward). */
  private takeOn(k: Run, st: unknown, jump: boolean) {
    if (k === "f" && Array.isArray(st)) {
      const a = st as number[];
      for (let i = 0; i + 5 < a.length; i += 6) this.farFish.set(a[i], { x: a[i + 1], y: a[i + 2], vx: a[i + 3], vy: a[i + 4], h: a[i + 5] });
    } else if (k === "w" && this.wels && st && typeof st === "object") {
      const w = this.wels;
      // (Its look eased toward, not jumped to, seven times a second; the swimming wave its own here.)
      const { x, y, got, heading, eyes, mouth, seen, reveal, ...rest } = st as Wels;
      delete (rest as Partial<Wels>).wave;
      Object.assign(w, rest);
      w.got = w.got || got;
      this.farW = { x, y, heading, eyes, mouth, seen, reveal };
      if (jump) Object.assign(w, { heading, eyes, mouth, seen, reveal });
      if (Math.hypot(x - w.x, y - w.y) > 260) {
        w.x = x;
        w.y = y;
      }
      if (jump) this.tookOver("w");
    } else if (k === "l" && this.lev && st && typeof st === "object") {
      this.lev.adopt(st as Record<string, unknown>, jump);
      if (jump) this.tookOver("l");
    }
    else if (k === "g" && this.gloom && st && typeof st === "object") {
      const g = this.gloom;
      const { x, y, ...rest } = st as { x: number; y: number; vx: number; vy: number; heading: number; fled: number; home: number };
      Object.assign(g, rest);
      this.farG = { x, y };
      if (Math.hypot(x - g.x, y - g.y) > 260) {
        g.x = x;
        g.y = y;
      }
    }
  }

  /** Someone else runs it: `at` eased toward where it was last heard of (and on as it was going). */
  private ease(at: { x: number; y: number }, to: { x: number; y: number }, vx: number, vy: number, dt: number) {
    const k = Math.min(1, dt * 7);
    // (Where it'll be by now: on a little way as it was going.)
    to.x += vx * dt;
    to.y += vy * dt;
    at.x = lerp(at.x, to.x, k);
    at.y = lerp(at.y, to.y, k);
  }

  private drawOthers(g: CanvasRenderingContext2D, cx: number, cy: number) {
    for (const o of this.others.values()) {
      const x = o.x - cx;
      const y = o.y - cy;
      // Their harpoon out on its line (taut and humming as it reels them in, slack otherwise).
      if (o.shot) {
        const gx = x + (o.pose & 1 ? 8 : -8);
        const hx = o.sx - cx;
        const hy = o.sy - cy;
        const taut = !!o.shot[2];
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(gx, y);
        if (taut) {
          const hum = Math.sin(this.t * 70) * 0.8;
          const a = Math.atan2(hy - y, hx - gx);
          g.strokeStyle = "rgba(245,245,230,0.9)";
          g.lineTo((gx + hx) / 2 - Math.sin(a) * hum, (y + hy) / 2 + Math.cos(a) * hum);
          g.lineTo(hx, hy);
        } else {
          g.strokeStyle = "rgba(220,220,200,0.55)";
          g.quadraticCurveTo((gx + hx) / 2, (y + hy) / 2 + Math.min(10, Math.hypot(hx - gx, hy - y) * 0.05), hx, hy);
        }
        g.stroke();
        // The spear, along the line.
        const a = Math.atan2(hy - y, hx - gx);
        g.strokeStyle = "#cfd6dc";
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(hx - Math.cos(a) * 7, hy - Math.sin(a) * 7);
        g.lineTo(hx, hy);
        g.stroke();
      }
      if (x < -40 || x > this.VW + 40 || y < -40 || y > VH + 40) continue;
      const art = o.art[(o.pose >> 1) % 3];
      const facing = o.pose & 1 ? 1 : -1;
      const tilt = (o.tilt / 255) * 3.2 - 1.6;
      g.save();
      g.translate(Math.round(x), Math.round(y));
      g.scale(facing, 1);
      g.rotate(tilt + Math.PI / 2);
      g.fillStyle = "#2a5bd0";
      g.fillRect(-6, 12, 5, 9);
      g.fillRect(1, 12, 5, 9);
      if (art) g.drawImage(art, -12, -19);
      g.restore();
      // Their name over them, small.
      g.font = "7px monospace";
      g.textAlign = "center";
      g.fillStyle = "rgba(0,0,0,0.5)";
      g.fillText(o.name, Math.round(x) + 1, Math.round(y) - 15);
      g.fillStyle = "#e8fbff";
      g.fillText(o.name, Math.round(x), Math.round(y) - 16);
    }
  }

  /** The bubble plants: streams of bubbles up from each; swim up through one and it carries you. */
  private stepBoosts(dt: number) {
    this.boostT = Math.max(0, this.boostT - dt);
    const c = this.camera();
    for (const b of this.boosts) {
      const near = b.x > c.x - 40 && b.x < c.x + this.VW + 40;
      b.next -= dt;
      if (near && b.next <= 0) {
        b.next = 0.05 + Math.random() * 0.06;
        this.bubbles.push({ x: b.x + (Math.random() - 0.5) * 6, y: b.y - 10, r: 0.8 + Math.random() * 1.6, vy: -50 - Math.random() * 40, wob: Math.random() * 6 });
      }
      if (this.phase === "play" && Math.abs(this.x - b.x) < 11 && this.y < b.y - 4 && this.y > b.y - 120) {
        if (this.boostT < 0.5) {
          fx.boost();
          this.bubbleBurst(this.x, this.y, 12);
        }
        this.boostT = 2.4;
        this.vy -= 30 * dt * 10;
      }
    }
    // (A wake of bubbles while it carries you.)
    if (this.boostT > 0 && Math.random() < dt * 30) this.bubbleBurst(this.x - this.facing * 8, this.y, 1);
  }

  /**
   * The gloom fish: down in the deep it comes looking for you, and wherever
   * it is, the light goes out of everything round it: your lamp, the glowing
   * weed, the anglers' lures, all of it. Only it can be seen, pale at its
   * edges. A harpoon in it sends it off, and the light back.
   */
  private stepGloom(dt: number) {
    const g = this.gloom;
    if (!g) return;
    g.wave += dt * 3;
    g.fled = Math.max(0, g.fled - dt);
    const d = Math.hypot(this.x - g.x, this.y - g.y);
    if (!this.runs("g")) {
      // Someone else runs it: eased to where they say it is.
      if (this.farG) this.ease(g, this.farG, g.vx, g.vy, dt);
      g.wave += dt * 3;
    } else {
      let goal: { x: number; y: number };
      let speed = 22;
      if (g.fled > 0) {
        goal = { x: g.x + (g.x - this.x), y: this.bedAt(g.x) - 20 };
        speed = 90;
      } else if (this.depth(this.y) > 0.35 && d < 300) {
        // Round you, close: just out of reach, drifting about you.
        const a = this.t * 0.5;
        goal = { x: this.x + Math.cos(a) * 55, y: this.y + Math.sin(a * 1.3) * 30 };
        speed = 30;
      } else goal = { x: g.home + Math.sin(this.t * 0.2) * 80, y: this.bedAt(g.home) - 40 + Math.sin(this.t * 0.3) * 20 };
      const dx = goal.x - g.x;
      const dy = goal.y - g.y;
      const dd = Math.hypot(dx, dy) || 1;
      g.heading = angleTo(g.heading, Math.atan2(dy, dx), Math.min(1, dt * 1.5));
      const v = Math.min(speed, dd * 2);
      g.vx = lerp(g.vx, Math.cos(g.heading) * v, Math.min(1, dt * 2));
      g.vy = lerp(g.vy, Math.sin(g.heading) * v, Math.min(1, dt * 2));
      // (Slithering: the head weaving side to side as it goes, the body following it, as a snake's does.)
      const sway = Math.sin(g.wave * 1.4) * 0.9;
      g.x = clamp(g.x + (g.vx - Math.sin(g.heading) * sway * 14) * dt, 20, this.W - 20);
      g.y = clamp(g.y + (g.vy + Math.cos(g.heading) * sway * 14) * dt, 20, this.bedAt(g.x) - 8);
    }
    g.spine[0].x = g.x;
    g.spine[0].y = g.y;
    for (let i = 1; i < g.spine.length; i++) {
      const a = g.spine[i - 1];
      const b = g.spine[i];
      const dd = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      b.x = a.x + ((b.x - a.x) / dd) * 3;
      b.y = a.y + ((b.y - a.y) / dd) * 3;
    }
    const want = g.fled > 0 ? 0 : clamp(1 - (d - 60) / 180, 0, 1);
    this.gloomK = lerp(this.gloomK, want, Math.min(1, dt * (want > this.gloomK ? 0.7 : 2)));
    if (want > 0.5 && !g.near) {
      g.near = true;
      fx.gloom();
      this.say("Everything's going dark…", 1800);
    } else if (want < 0.2) g.near = false;
  }

  /** The treasure's opening: its gold flying out and falling back, its light going round. */
  private stepBurst(dt: number) {
    const b = this.burst;
    if (!b) return;
    b.t += dt;
    for (const c of b.coins) {
      c.life -= dt;
      c.vy += 70 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.y > this.bedAt(c.x) - 2) {
        c.y = this.bedAt(c.x) - 2;
        c.vy *= -0.3;
        c.vx *= 0.6;
      }
    }
    b.coins = b.coins.filter((c) => c.life > 0);
    if (b.t > 4.5 && !b.coins.length) this.burst = null;
  }

  /** Far off behind everything: something huge passing, there and gone. */
  private stepGhost(dt: number) {
    if (!this.wels || this.wels.state === "dead") return;
    if (this.ghost) {
      const g = this.ghost;
      g.life += dt;
      g.x += g.dir * 22 * dt;
      if (g.life > g.max) this.ghost = null;
      return;
    }
    this.nextGhost -= dt;
    if (this.nextGhost <= 0 && this.depth(this.y) > 0.25 && this.wels.state === "away") {
      const dir = this.rand() < 0.5 ? 1 : -1;
      const giant = this.wels.size === 3;
      this.ghost = { x: this.x - dir * this.VW * 0.7, y: this.y + 30 + this.rand() * 60, dir, life: 0, max: giant ? 20 : 14, scale: giant ? 4 + this.rand() : 1.8 + this.rand() * 0.8 };
      this.nextGhost = giant ? 16 + this.rand() * 14 : 30 + this.rand() * 40;
      fx.groan(0.2, -dir);
    }
  }

  private stepBits(dt: number) {
    const c = this.camera();
    const d = this.depth(this.y);
    // Things drifting in the water (more, deeper): settling silt, specks.
    const want = 40 + d * 110;
    while (this.motes.length < want) this.motes.push({ x: c.x + Math.random() * this.VW, y: c.y + Math.random() * VH, vy: 2 + Math.random() * 6, size: Math.random() < 0.15 ? 2 : 1, life: 4 + Math.random() * 8 });
    for (const m of this.motes) {
      m.life -= dt;
      m.y += m.vy * dt;
      m.x += Math.sin(this.t * 0.6 + m.y * 0.05) * 3 * dt;
      if (m.x < c.x - 20 || m.x > c.x + this.VW + 20 || m.y < c.y - 20 || m.y > c.y + VH + 20) m.life = 0;
    }
    this.motes = this.motes.filter((m) => m.life > 0);
    for (const b of this.bubbles) {
      b.vy = Math.max(-60, b.vy - 40 * dt);
      b.y += b.vy * dt;
      b.wob += dt * 8;
      b.x += Math.sin(b.wob) * 8 * dt;
    }
    this.bubbles = this.bubbles.filter((b) => b.y > 2);
    for (const p of this.puffs) {
      p.life -= dt;
      p.r += dt * 8;
    }
    this.puffs = this.puffs.filter((p) => p.life > 0);
    for (const v of this.vents) {
      v.next -= dt;
      if (v.next <= 0) {
        v.next = 0.3 + Math.random() * 1.6;
        this.bubbles.push({ x: v.x + (Math.random() - 0.5) * 4, y: this.bedAt(v.x) - 2, r: 1 + Math.random() * 1.5, vy: -10, wob: Math.random() * 6 });
      }
    }
  }

  private stepSound(dt: number) {
    if (this.phase !== "play" && this.phase !== "intro") return;
    const d = this.depth(this.y);
    const low = this.air / this.airMax;
    const fear = clamp(Math.max(this.fear, d * 0.45, low < 0.25 ? 0.7 : 0), 0, 1);
    this.nextBreath -= dt;
    if (this.holding) this.nextBreath = Math.max(this.nextBreath, 0.4);
    if (this.nextBreath <= 0) {
      this.nextBreath = lerp(3.6, 1.5, fear);
      fx.breathe(fear);
      // (Out go the bubbles, past your face.)
      window.setTimeout(() => this.bubbleBurst(this.x + this.facing * 6, this.y - 5, 7), (1050 - fear * 400) | 0);
    }
    // Your heart, when it's near, or deep down, or the air's going.
    const beat = Math.max(this.fear, d > 0.6 ? (d - 0.6) * 1.2 : 0, low < 0.25 ? 0.6 : 0, this.air <= 10 ? 1 : 0, this.wounded > 0 ? 0.55 + 0.4 * (this.wounded / 30) : 0, this.gloomK * 0.9, this.scare);
    if (beat > 0.12) {
      this.nextBeat -= dt;
      if (this.nextBeat <= 0) {
        this.nextBeat = lerp(1.2, 0.42, beat);
        fx.heartbeat(beat);
      }
    }
    // The shallows' bright lapping giving way to the deep's murmur.
    const quiet = 1 - 0.92 * this.hush;
    this.amb?.set((1 - smooth(0.08, 0.45, d * this.pondDark + 0.05)) * quiet, smooth(0.12, 0.6, d) * quiet);
    if (low < 0.25 || this.air <= 10) {
      this.nextAlarm -= dt;
      if (this.nextAlarm <= 0) {
        // (Faster and faster, the last ten seconds.)
        const crit = this.air <= 10 ? 1 - this.air / 10 : 0;
        this.nextAlarm = crit > 0 ? lerp(0.8, 0.2, crit) : low < 0.1 ? 0.6 : 1.4;
        fx.lowAir();
      }
    }
    this.nextCreak -= dt;
    if (this.nextCreak <= 0) {
      this.nextCreak = 12 + Math.random() * 18 - d * 8;
      if (d > 0.3) fx.creak();
    }
    if (Math.random() < dt * 0.6) fx.bubble(0.3);
  }

  private bubbleBurst(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) this.bubbles.push({ x: x + (Math.random() - 0.5) * 5, y: y + (Math.random() - 0.5) * 4, r: 0.6 + Math.random() * 1.8, vy: -10 - Math.random() * 20, wob: Math.random() * 6 });
  }

  private puff(x: number, y: number, r: number, color: number[], life: number) {
    this.puffs.push({ x, y, r, life, max: life, color });
  }

  private hud() {
    const lv = this.lev;
    const levOn = !!lv && ["stalk", "tell", "strike", "hold"].includes(lv.state) && this.phase === "play";
    const wb = levOn ? null : this.wels;
    const on = !!wb && wb.state !== "away" && wb.state !== "dead" && this.phase === "play" && (["windup", "lunge", "charge", "ambush", "grab", "feint"].includes(wb.state) || this.t - wb.lastHit < 8 || wb.rage > 0.3 || (wb.seen > 0.5 && Math.hypot(wb.x - this.x, wb.y - this.y) < 170));
    this.bossEl.hidden = !on;
    if (on && wb) {
      this.bossName.textContent = WELS_NAMES[wb.size] + (wb.rage > 0.3 ? " · ENRAGED" : "");
      this.bossEl.classList.toggle("enraged", wb.rage > 0.3);
      this.bossEl.classList.toggle("abyssal", wb.size === 3);
      this.bossFill.style.width = `${Math.max(0, (wb.hp / wb.max) * 100)}%`;
      const attacking = ["windup", "lunge", "charge", "ambush", "feint"].includes(wb.state) || wb.rage > 0.3;
      this.bossPips.textContent = attacking ? `Drive it off: ${"●".repeat(Math.min(wb.hitsTaken, wb.hitsNeed))}${"○".repeat(Math.max(0, wb.hitsNeed - wb.hitsTaken))}` : wb.glare > 0 ? "Its eyes are lit: SHOOT NOW" : "";
    }
    if (levOn && lv) {
      this.bossEl.hidden = false;
      this.bossEl.classList.add("abyssal");
      this.bossEl.classList.remove("enraged");
      this.bossName.textContent = "THE ABYSSAL";
      this.bossFill.style.width = `${Math.max(0, (lv.hp / lv.max) * 100)}%`;
      this.bossPips.textContent = lv.state === "tell" || lv.state === "strike" ? `ITS EYES! Shoot them (${lv.eyeHits}/4)` : lv.state === "hold" ? "" : "Stay dark. Stay quiet. Don't let it find you.";
    }
    this.noiseFill.style.width = `${Math.round(this.noise * 100)}%`;
    this.noiseFill.classList.toggle("loud", this.noise > 0.6);
    this.breathEl.hidden = this.breath > 0.99 && !this.holding;
    this.injuryEl.hidden = this.injury < 0.02;
    this.injuryFill.style.width = `${Math.round(this.injury * 100)}%`;
    this.breathFill.style.width = `${Math.round(this.breath * 100)}%`;
    this.lampBtn.classList.toggle("off", !this.lampOn);
    this.holdBtn.classList.toggle("on", this.holding);
    this.dashBtn.style.setProperty("--cd", (this.dashCd / DASH_CD).toFixed(3));
    this.sonarBtn.style.setProperty("--cd", (this.sonarCd / SONAR_CD).toFixed(3));
    this.flareBtn.style.setProperty("--cd", this.flareCount > 0 ? "0" : "1");
    (this.flareBtn.querySelector(".scuba-tool-name") as HTMLElement).textContent = `Flare ×${this.flareCount}`;
    if (this.grab) this.grabFill.style.width = `${Math.min(100, (this.grab.n / this.grab.need) * 100)}%`;
    const k = this.air / this.airMax;
    this.airBar.style.width = `${Math.max(0, k * 100)}%`;
    this.airBar.classList.toggle("low", k < 0.25);
    this.airText.textContent = `${Math.ceil(this.air)}s`;
    this.depthText.textContent = `▼ ${(this.depth(this.y) * this.metres).toFixed(1)} m`;
    const junk = this.bag.filter((b) => b.kind === "junk").length;
    const fish = this.bag.filter((b) => b.kind === "fish").length;
    const wels = this.bag.some((b) => b.kind === "wels");
    this.haulText.textContent = `🧲 ${junk}  🐟 ${fish}${wels ? "  👁 1" : ""}${this.chest?.got ? "  💰 1" : ""}`;
    const h = this.setup?.harpoon ?? -1;
    this.reloadBar.parentElement!.hidden = h < 0;
    if (h >= 0) this.reloadBar.style.width = `${(1 - this.reload / HARPOON[h].reload) * 100}%`;
    // The last ten seconds: the gauge shaking red, the seconds counted down big in the middle, warnings.
    const left = this.air;
    const critical = this.phase === "play" && left <= 10;
    this.el.classList.toggle("critical", critical);
    this.el.style.setProperty("--crit", critical ? (1 - left / 10).toFixed(3) : "0");
    const n = critical ? Math.ceil(left) : -1;
    if (n !== this.lastCount) {
      this.lastCount = n;
      this.count.textContent = n > 0 ? String(n) : "";
      this.count.classList.remove("tick");
      void this.count.offsetWidth;
      if (n > 0) this.count.classList.add("tick");
      if (n === 10) this.say("⚠ 10 SECONDS OF AIR! Get to the surface!", 2500);
      else if (n === 5) this.say("‼ SURFACE NOW ‼", 2000);
      else if (n === 2) this.say("…can't… breathe…", 1600);
    }
  }

  private end(lost: boolean) {
    this.grab = null;
    this.grabEl.hidden = true;
    this.onMove?.(0, 0, 0, 0, 0);
    this.onMove = null;
    this.others.clear();
    const done = this.done;
    this.done = null;
    const r: Dived = {
      junk: lost ? [] : this.bag.filter((b) => b.kind === "junk").map((b) => b.index),
      fish: lost ? [] : this.bag.filter((b) => b.kind === "fish").map((b) => b.index),
      wels: !lost && this.bag.some((b) => b.kind === "wels"),
      chest: !lost && this.bag.some((b) => b.kind === "chest"),
      lost,
      stats: { time: this.t, depth: (this.deepest > 0 ? this.depth(this.deepest) : 0) * this.metres, closeCalls: this.stats.closeCalls, escapes: this.stats.escapes, hits: this.stats.hits, flares: this.stats.flares, slain: this.stats.slain },
    };
    this.stop();
    this.veil.classList.remove("black");
    done?.(r);
  }

  // ---- drawing ----

  private draw() {
    const g = this.ctx;
    const VW = this.VW;
    let { x: cx, y: cy } = this.camera();
    if (this.shake > 0) {
      cx += (Math.random() - 0.5) * this.shake * 6;
      cy += (Math.random() - 0.5) * this.shake * 6;
    }
    const t = this.t;
    const youD = this.depth(this.y) * this.pondDark;
    // The water: by depth, row by row (in bands).
    for (let sy = 0; sy < VH; sy += 6) {
      const wy = cy + sy;
      if (wy < 0) {
        // Above the surface: the bright, wobbling sky seen from under it.
        g.fillStyle = rgb(this.daylight(mixRgb([190, 230, 225], [130, 200, 205], (wy + 40) / 40), 0));
      } else g.fillStyle = rgb(this.daylight(waterAt(this.depth(wy) * this.pondDark), this.depth(wy)));
      g.fillRect(0, sy, VW, 6);
    }
    // Far off: the pond's far reaches, layer behind layer, each further back the more lost in the murk.
    this.drawFar(g, cx, cy);
    this.drawGhost(g, cx, cy);
    // The Abyssal, far back in the fog.
    if (this.lev && this.lh && this.lev.z > 0.35) this.lev.draw(g, this.lh);
    // Shafts of light from the surface, fading with depth.
    const shine = (1 - smooth(0, 0.5, youD)) * (1 - (this.setup?.dark ?? 0) * 0.8);
    if (shine > 0.02 && cy < 220) {
      g.save();
      g.globalCompositeOperation = "lighter";
      for (let i = 0; i < 7; i++) {
        const sx = ((i * 97 + t * 6 + i * i * 13) % (VW + 160)) - 80;
        const w = 14 + (i % 3) * 9;
        const a = (0.05 + 0.03 * Math.sin(t * 0.7 + i)) * shine;
        const grad = g.createLinearGradient(0, -cy, 0, -cy + 220);
        grad.addColorStop(0, `rgba(200,240,220,${a})`);
        grad.addColorStop(1, "rgba(200,240,220,0)");
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(sx, -cy);
        g.lineTo(sx + w, -cy);
        g.lineTo(sx + w + 70, -cy + 220);
        g.lineTo(sx + 70, -cy + 220);
        g.fill();
      }
      g.restore();
    }
    this.drawSurface(g, cx, cy);
    // (The ducks are asleep on the bank by night.)
    if ((this.setup?.dark ?? 0) < 0.6) this.life?.drawSurface(g, cx, cy, VW, this.t);
    this.drawBed(g, cx, cy);

    this.drawWreck(g, cx, cy);
    this.drawProps(g, cx, cy);
    this.drawChest(g, cx, cy);
    this.drawJunk(g, cx, cy);
    this.drawWeeds(g, cx, cy, false);
    this.drawBoosts(g, cx, cy);
    this.drawFry(g, cx, cy);
    this.drawFish(g, cx, cy);
    this.drawWels(g, cx, cy, false);
    // …or here, in your water.
    if (this.lev && this.lh && this.lev.z <= 0.35) this.lev.draw(g, this.lh);
    this.drawShot(g, cx, cy);
    this.drawPockets(g, cx, cy);
    this.drawFlares(g, cx, cy);
    this.drawOthers(g, cx, cy);
    this.drawDiver(g, cx, cy);
    this.drawWeeds(g, cx, cy, true);
    this.drawBits(g, cx, cy);
    this.drawSilt(g, cx, cy);
    this.drawNear(g, cx, cy, youD);
    this.drawDark(g, cx, cy, youD);
    // Over the dark: what glows in it.
    this.drawBeam(g, cx, cy, youD);
    this.drawPlankton(g, cx, cy);
    this.drawLightning(g, cx, cy);
    this.drawLights(g, cx, cy);
    this.life?.drawGlow(g, cx, cy, VW, VH, this.t);
    this.drawWels(g, cx, cy, true);
    if (this.lev && this.lh) this.lev.drawGlow(g, this.lh);
    this.drawGlints(g, cx, cy);
    this.drawChestShine(g, cx, cy);
    this.drawSonar(g, cx, cy);
    // A charge gathering off to one side: the dark at that edge going red, throbbing, closer and closer.
    const wc = this.wels;
    if (wc && wc.state === "charge") {
      const k = clamp(1 - wc.timer / 1.5, 0, 1);
      const side = wc.aim.x || 1;
      const ex = side > 0 ? VW : 0;
      const pulse = 0.6 + 0.4 * Math.sin(t * (10 + 20 * k));
      const gr = g.createLinearGradient(ex, 0, ex - side * VW * 0.35, 0);
      gr.addColorStop(0, `rgba(170,0,0,${0.55 * k * pulse})`);
      gr.addColorStop(1, "rgba(170,0,0,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, VW, VH);
    }
    // In its jaws: the world red and shaking, closing in.
    if (this.grab) {
      const v = g.createRadialGradient(VW / 2, VH / 2, VH * 0.15, VW / 2, VH / 2, VW * 0.55);
      v.addColorStop(0, "rgba(90,0,0,0)");
      v.addColorStop(1, `rgba(90,0,0,${0.75 + 0.2 * Math.sin(t * 20)})`);
      g.fillStyle = v;
      g.fillRect(0, 0, VW, VH);
    }
    // Slowed: a pale rim, the moment stretched.
    if (this.slow > 0) {
      g.strokeStyle = `rgba(230,245,255,${0.35 * Math.min(1, this.slow / 0.3)})`;
      g.lineWidth = 6;
      g.strokeRect(3, 3, VW - 6, VH - 6);
    }
    this.drawBurst(g, cx, cy);
    this.drawGloom(g, cx, cy);
    // (The gold flash of the treasure.)
    if (this.burst && this.burst.t < 0.6) {
      g.fillStyle = `rgba(255,226,140,${0.55 * (1 - this.burst.t / 0.6)})`;
      g.fillRect(0, 0, VW, VH);
    }
    // Bleeding: the edges red, thick and dark, beating with your heart; drips running down from the top.
    if (this.wounded > 0) {
      const k = Math.min(1, this.wounded / 30) * 0.7 + 0.3 * (this.wounded > 0 ? 1 : 0);
      const beat = Math.pow(Math.max(0, Math.sin(t * 7.5)), 4);
      const v = g.createRadialGradient(VW / 2, VH / 2, VH * 0.22, VW / 2, VH / 2, VW * 0.6);
      v.addColorStop(0, "rgba(120,0,0,0)");
      v.addColorStop(0.6, `rgba(110,0,0,${0.25 * k})`);
      v.addColorStop(1, `rgba(90,0,0,${(0.75 + 0.15 * beat) * k})`);
      g.fillStyle = v;
      g.fillRect(0, 0, VW, VH);
      g.fillStyle = `rgba(130,0,0,${0.12 * k * (0.5 + beat)})`;
      g.fillRect(0, 0, VW, VH);
      const R = rng("blood");
      for (let i = 0; i < 22; i++) {
        const bx = R() * VW;
        const len = (12 + R() * 60) * k * Math.min(1, (30 - this.wounded) * 0.6 + 0.3);
        const w = 1 + Math.floor(R() * 3);
        g.fillStyle = `rgba(${100 + Math.floor(R() * 50)},0,0,${0.75 * k})`;
        g.fillRect(Math.round(bx), 0, w, Math.round(len));
        g.fillRect(Math.round(bx) - 1, Math.round(len) - 2, w + 2, 3);
      }
    }
    // It, close: the world bends and darkens round the edges, pulsing (worse in a rage).
    const wn = this.wels;
    if (wn && wn.state !== "away" && wn.state !== "dead" && wn.seen > 0.2) {
      const dn = Math.hypot(wn.x - this.x, wn.y - this.y);
      const k = clamp(1 - (dn - 40) / 200, 0, 1) * Math.min(1, wn.seen * 1.4) * (1 + wn.rage * 0.6);
      if (k > 0.02) {
        const pulse = 0.5 + 0.5 * Math.sin(t * (3 + 5 * k));
        const v = g.createRadialGradient(VW / 2, VH / 2, VH * lerp(0.55, 0.2, k), VW / 2, VH / 2, VW * 0.6);
        v.addColorStop(0, "rgba(0,0,0,0)");
        v.addColorStop(1, `rgba(${Math.round(30 + 60 * wn.rage)},0,${Math.round(8 * (1 - wn.rage))},${Math.min(0.85, (0.45 + 0.2 * pulse) * k)})`);
        g.fillStyle = v;
        g.fillRect(0, 0, VW, VH);
        // (A shimmer: the picture's edges slipping a pixel or two, as if the water itself shivered.)
        if (k > 0.4) {
          const off = Math.round((k - 0.4) * 4 * pulse);
          if (off > 0) {
            g.globalAlpha = 0.18 * k;
            g.drawImage(this.canvas, off, 0, VW, VH, 0, 0, VW, VH);
            g.drawImage(this.canvas, -off, 0, VW, VH, 0, 0, VW, VH);
            g.globalAlpha = 1;
          }
        }
      }
      // Silt churned up behind it as it goes.
      if (Math.hypot(wn.vx, wn.vy) > 40 && Math.random() < 0.5) {
        const tail = wn.spine[wn.spine.length - 1];
        this.puff(tail.x, tail.y, 8 + Math.random() * 6, [40, 36, 28], 1.6);
      }
    }
    // A jump scare: the picture tearing, bands of it slipping sideways.
    if (this.tear > 0) {
      const k = this.tear / 0.3;
      for (let i = 0; i < 7; i++) {
        const y0 = Math.floor(Math.random() * VH);
        const h = 3 + Math.floor(Math.random() * 14);
        const off = Math.round((Math.random() - 0.5) * 26 * k);
        g.drawImage(this.canvas, 0, y0, VW, h, off, y0, VW, h);
      }
      g.fillStyle = `rgba(255,255,255,${0.08 * k})`;
      for (let y = 0; y < VH; y += 3) g.fillRect(0, y, VW, 1);
    }
    // It, near: the water itself bending as it moves past, the world dimming and pulling in round you.
    if (this.lev && this.levClose > 0.04) {
      const k = this.levClose;
      const amp = k * 3.2;
      for (let y = 0; y < VH; y += 6) {
        const off = Math.round(Math.sin(y * 0.045 + t * 2.4) * amp);
        if (off) g.drawImage(this.canvas, 0, y, VW, 6, off, y, VW, 6);
      }
      const v = g.createRadialGradient(VW / 2, VH / 2, VH * lerp(0.6, 0.18, k), VW / 2, VH / 2, VW * 0.62);
      v.addColorStop(0, "rgba(0,0,0,0)");
      v.addColorStop(1, `rgba(0,0,8,${Math.min(0.88, 0.25 + 0.6 * k)})`);
      g.fillStyle = v;
      g.fillRect(0, 0, VW, VH);
    }
    // Its roar: the water flashing red.
    if (this.rageFlash > 0) {
      g.fillStyle = `rgba(160,0,0,${0.45 * this.rageFlash * this.rageFlash})`;
      g.fillRect(0, 0, VW, VH);
    }
    // A jump scare: a white-red flash.
    if (this.scare > 0) {
      g.fillStyle = `rgba(255,220,220,${0.55 * this.scare * this.scare})`;
      g.fillRect(0, 0, VW, VH);
    }
    // A first good look at it: the edges of the world closing in, a beat.
    if (this.dread > 0.01) {
      const k = Math.min(1, this.dread);
      const v = g.createRadialGradient(VW / 2, VH / 2, VH * lerp(0.6, 0.25, k), VW / 2, VH / 2, VW * 0.62);
      v.addColorStop(0, "rgba(0,0,0,0)");
      v.addColorStop(1, `rgba(0,0,0,${0.75 * k})`);
      g.fillStyle = v;
      g.fillRect(0, 0, VW, VH);
    }
    // The last ten seconds of air: the world closing in round you, red pulsing at the edges faster and faster.
    if (this.air <= 10 && (this.phase === "play" || this.phase === "blackout")) {
      const c = 1 - this.air / 10;
      const r = lerp(VW * 0.62, VW * 0.16, c * c);
      const tunnel = g.createRadialGradient(VW / 2, VH / 2, r * 0.55, VW / 2, VH / 2, r * 1.35);
      tunnel.addColorStop(0, "rgba(0,0,0,0)");
      tunnel.addColorStop(1, `rgba(0,0,0,${0.45 + 0.5 * c})`);
      g.fillStyle = tunnel;
      g.fillRect(0, 0, VW, VH);
      const beat = Math.pow(Math.max(0, Math.sin(t * (5 + 12 * c))), 6);
      g.fillStyle = `rgba(150,0,0,${(0.08 + 0.3 * c) * beat})`;
      g.fillRect(0, 0, VW, VH);
      this.shake = Math.max(this.shake, 0.08 + 0.3 * c * beat);
    }
    // Hurt, or the air going: the edges go red.
    const low = this.air / this.airMax;
    const red = Math.max(this.hurt / 1.4, low < 0.2 ? (0.2 - low) * 3 * (0.6 + 0.4 * Math.sin(t * 6)) : 0);
    if (red > 0.01) {
      const v = g.createRadialGradient(VW / 2, VH / 2, VH * 0.3, VW / 2, VH / 2, VW * 0.65);
      v.addColorStop(0, "rgba(120,0,0,0)");
      v.addColorStop(1, `rgba(140,0,0,${Math.min(0.6, red * 0.6)})`);
      g.fillStyle = v;
      g.fillRect(0, 0, VW, VH);
    }
    // The aim: a ring where you'd shoot (or a hand, over something to take).
    if (this.mouse.on && this.phase === "play") {
      const a = this.aim();
      const j = this.junkNear(a.x, a.y, 12);
      const sx = Math.round(this.mouse.x);
      const sy = Math.round(this.mouse.y);
      g.strokeStyle = j ? (Math.hypot(j.x - this.x, j.y - this.y) <= REACH ? "#9dffb0" : "#ffd27a") : "rgba(220,255,250,0.7)";
      g.lineWidth = 1;
      g.beginPath();
      if (j) g.arc(sx + 0.5, sy + 0.5, 6, 0, Math.PI * 2);
      else {
        g.moveTo(sx - 5, sy + 0.5);
        g.lineTo(sx - 2, sy + 0.5);
        g.moveTo(sx + 3, sy + 0.5);
        g.lineTo(sx + 6, sy + 0.5);
        g.moveTo(sx + 0.5, sy - 5);
        g.lineTo(sx + 0.5, sy - 2);
        g.moveTo(sx + 0.5, sy + 3);
        g.lineTo(sx + 0.5, sy + 6);
      }
      g.stroke();
    }
  }

  /**
   * The pond going on and on behind: three layers of it, each further back
   * moving slower and sunk deeper in the murk (ridges of the bottom, rock
   * spires, kelp standing up into the dark), with banks of fog drifting
   * between them.
   */
  private drawFar(g: CanvasRenderingContext2D, cx: number, cy: number) {
    const VW = this.VW;
    const LAYERS = [
      { k: 0.2, fog: 0.88, seed: "far0", n: 22, lift: 0.62 },
      { k: 0.4, fog: 0.7, seed: "far1", n: 26, lift: 0.5 },
      { k: 0.64, fog: 0.48, seed: "far2", n: 30, lift: 0.38 },
    ];
    for (const L of LAYERS) {
      const R = rng(L.seed);
      const px = cx * L.k;
      // (Screen y of a world y, for this layer: further back, the less it moves.)
      const sy = (wy: number) => (wy - cy) * L.k + VH * (1 - L.k) * L.lift;
      const tint = (wy: number) => {
        const d = this.depth(wy) * this.pondDark;
        return this.daylight(mixRgb(waterAt(d), [0, 0, 0], (1 - L.fog) * 0.55), this.depth(wy));
      };
      // The bottom's ridge, rolling along.
      const floorAt = (x: number) => this.maxBed * 0.92 + Math.sin((x + px) * 0.006 + L.k * 9) * 40 + Math.sin((x + px) * 0.017 + L.k * 3) * 14;
      g.fillStyle = rgb(tint(cy + VH * 0.8));
      g.beginPath();
      g.moveTo(0, VH);
      for (let x = 0; x <= VW + 8; x += 8) g.lineTo(x, sy(floorAt(x)));
      g.lineTo(VW, VH);
      g.fill();
      const span = this.W * L.k + VW + 240;
      for (let i = 0; i < L.n; i++) {
        const wx = R() * span;
        const kind = R();
        const h = 40 + R() * 170;
        const wd = 10 + R() * 30;
        const ph = R() * 6;
        const x = wx - px - 120;
        if (x < -80 || x > VW + 80) continue;
        const base = sy(floorAt(x)) + 4;
        // (As dark as the water round it at that height, a little darker the nearer the layer.)
        g.fillStyle = rgb(tint(cy + base - h * 0.5));
        if (kind < 0.5) {
          // A spire of rock, jagged.
          g.beginPath();
          g.moveTo(x - wd, base);
          g.lineTo(x - wd * 0.4, base - h * 0.55);
          g.lineTo(x - wd * 0.1, base - h);
          g.lineTo(x + wd * 0.25, base - h * 0.7);
          g.lineTo(x + wd * 0.5, base - h * 0.78);
          g.lineTo(x + wd, base);
          g.fill();
        } else if (kind < 0.85) {
          // Kelp, standing up into the dark, swaying slow.
          g.strokeStyle = g.fillStyle as string;
          g.lineWidth = Math.max(1, wd * 0.12 * (L.k + 0.4));
          for (let s2 = 0; s2 < 3; s2++) {
            g.beginPath();
            g.moveTo(x + s2 * 4, base);
            const sw = Math.sin(this.t * 0.35 + ph + s2) * 10 * L.k;
            g.bezierCurveTo(x + s2 * 4 + sw, base - h * 0.4, x + s2 * 3 - sw, base - h * 0.75, x + s2 * 4 + sw * 1.4, base - h * (0.8 + s2 * 0.1));
            g.stroke();
          }
        } else {
          // A sunk boulder.
          g.beginPath();
          g.ellipse(x, base, wd * 1.3, wd * 0.8, 0, Math.PI, 0);
          g.fill();
        }
      }
      // Fog drifting between this layer and the next: soft banks, the water's own colour, paler.
      const fogC = this.daylight(mixRgb(waterAt(this.depth(cy + VH * 0.5) * this.pondDark), [140, 190, 180], 0.12), this.depth(cy + VH * 0.5));
      for (let b = 0; b < 3; b++) {
        const bx = (((b * 271 + this.t * (4 + b * 2) * L.k - px * 0.3) % (VW + 300)) + VW + 300) % (VW + 300) - 150;
        const by = VH * (0.35 + 0.25 * Math.sin(b * 2.1 + L.k * 7)) + Math.sin(this.t * 0.2 + b) * 8;
        const r = 110 + b * 30;
        const fog = g.createRadialGradient(bx, by, 0, bx, by, r);
        fog.addColorStop(0, rgb(fogC, 0.22 * L.fog));
        fog.addColorStop(1, rgb(fogC, 0));
        g.fillStyle = fog;
        g.fillRect(bx - r, by - r, r * 2, r * 2);
      }
    }
  }

  /**
   * Right up close, between you and the view: weed and rock drifting past
   * the bottom of it, out of focus, quicker than everything else (it's near).
   */
  private drawNear(g: CanvasRenderingContext2D, cx: number, cy: number, youD: number) {
    const VW = this.VW;
    const k = 1.45;
    const R = rng("near");
    const span = this.W * k + VW;
    const c = this.daylight(mixRgb(waterAt(Math.min(1, youD + 0.2)), [0, 0, 0], 0.3), this.depth(cy + VH));
    g.save();
    g.filter = "blur(2px)";
    g.fillStyle = rgb(c, 0.62);
    g.strokeStyle = rgb(c, 0.62);
    // (Only once you're down near the bottom, and it's there below you.)
    const low = clamp((cy + VH - this.bedAt(cx + VW / 2)) / 60, 0, 1);
    for (let i = 0; i < 34 && low > 0; i++) {
      const wx = R() * span;
      const h = 30 + R() * 70;
      const rock = R() < 0.35;
      const ph = R() * 6;
      const x = wx - cx * k;
      if (x < -60 || x > VW + 60) continue;
      const base = VH + 18 - low * 10;
      if (rock) {
        g.beginPath();
        g.ellipse(x, base, 16 + h * 0.2, 10 + h * 0.12 * low, 0, Math.PI, 0);
        g.fill();
      } else {
        g.lineWidth = 3;
        for (let b = 0; b < 4; b++) {
          const sw = Math.sin(this.t * 0.9 + ph + b) * 9;
          g.beginPath();
          g.moveTo(x + b * 5, base);
          g.quadraticCurveTo(x + b * 5 + sw, base - h * 0.5 * low, x + b * 5 + sw * 1.6, base - h * low);
          g.stroke();
        }
      }
    }
    g.restore();
  }

  /**
   * The wreck: a small sailing ship gone down long ago, lying over on its side
   * at the bottom of the lake, broken open amidships: its ribs standing bare,
   * its mast fallen across, rags of sail still moving in the current.
   */
  private drawWreck(g: CanvasRenderingContext2D, cx: number, cy: number) {
    const wr = this.wreck;
    if (!wr) return;
    const x = wr.x - cx;
    const y = wr.y - cy;
    if (x < -260 || x > this.VW + 260 || y < -200 || y > VH + 60) return;
    const d = smooth(0, 0.9, this.depth(wr.y) * this.pondDark);
    const dim = (c: number[], a = 1) => rgb(mixRgb(this.daylight(c, this.depth(wr.y)), [6, 10, 10], d * 0.7), a);
    g.save();
    g.translate(Math.round(x), Math.round(y) + 4);
    g.rotate(-0.06);
    // The hull's far side, dark, curving up to the bow and stern.
    g.fillStyle = dim([46, 34, 24]);
    g.beginPath();
    g.moveTo(-190, -10);
    g.quadraticCurveTo(-200, -70, -150, -96);
    g.lineTo(-70, -84);
    g.lineTo(-40, -60);
    g.lineTo(40, -64);
    g.lineTo(70, -90);
    g.lineTo(150, -100);
    g.quadraticCurveTo(205, -80, 196, -12);
    g.quadraticCurveTo(0, 10, -190, -10);
    g.fill();
    // Its planks.
    g.strokeStyle = dim([30, 22, 16]);
    g.lineWidth = 1;
    for (let k = 1; k < 6; k++) {
      g.beginPath();
      g.moveTo(-188, -10 - k * 14);
      g.quadraticCurveTo(0, -4 - k * 13, 192, -14 - k * 15);
      g.stroke();
    }
    // The near side, broken away amidships: what's left of it at either end.
    g.fillStyle = dim([70, 52, 34]);
    for (const [x0, x1, top] of [[-195, -60, -50], [55, 200, -56]] as const) {
      g.beginPath();
      g.moveTo(x0, -6);
      g.quadraticCurveTo((x0 + x1) / 2, 4, x1, -4);
      g.lineTo(x1 - 6, top + 14);
      g.lineTo(x1 - 18, top + 4);
      g.lineTo(x1 - 30, top + 20);
      g.lineTo(x0 + 20, top);
      g.quadraticCurveTo(x0 - 8, top + 20, x0, -6);
      g.fill();
    }
    // The ribs, standing bare over the gap.
    g.strokeStyle = dim([88, 66, 44]);
    g.lineWidth = 4;
    for (let k = -50; k <= 50; k += 20) {
      g.beginPath();
      g.moveTo(k, -4);
      g.quadraticCurveTo(k - 6, -46, k + 4 + (k % 40 === 0 ? 0 : 6), -78 + Math.abs(k) * 0.2);
      g.stroke();
    }
    // Portholes, a bell, barnacles.
    g.fillStyle = dim([20, 26, 28]);
    for (const px of [-150, -110, 110, 150]) {
      g.beginPath();
      g.arc(px, -30, 5, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = dim([120, 100, 50]);
    g.lineWidth = 1;
    for (const px of [-150, -110, 110, 150]) {
      g.beginPath();
      g.arc(px, -30, 6, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = dim([140, 110, 50]);
    g.beginPath();
    g.moveTo(-130, -78);
    g.lineTo(-124, -66);
    g.lineTo(-136, -66);
    g.fill();
    g.fillStyle = dim([160, 160, 140]);
    for (let k = 0; k < 26; k++) g.fillRect(-180 + ((k * 53) % 360), -8 - ((k * 31) % 40), 1, 1);
    // The mast, fallen across, its yard and a rag of sail moving in the current.
    g.strokeStyle = dim([64, 48, 30]);
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(-20, -60);
    g.lineTo(130, -190);
    g.stroke();
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(70, -160);
    g.lineTo(120, -120);
    g.stroke();
    const sway = Math.sin(this.t * 0.8) * 6;
    // A lantern still hanging from the stern rail, swinging, somehow lit.
    const swing = Math.sin(this.t * 0.9) * 0.25;
    g.strokeStyle = dim([60, 50, 40]);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(170, -98);
    g.lineTo(170 + Math.sin(swing) * 14, -98 + Math.cos(swing) * 14);
    g.stroke();
    g.fillStyle = "#ffd890";
    g.fillRect(Math.round(167 + Math.sin(swing) * 14), Math.round(-86 + Math.cos(swing) * 2), 6, 7);
    g.fillStyle = dim([60, 50, 40]);
    g.fillRect(Math.round(166 + Math.sin(swing) * 14), Math.round(-87 + Math.cos(swing) * 2), 8, 1);
    g.fillStyle = dim([150, 140, 110], 0.55);
    g.beginPath();
    g.moveTo(80, -150);
    g.quadraticCurveTo(100 + sway, -120, 96 + sway * 1.4, -96);
    g.lineTo(116, -126);
    g.closePath();
    g.fill();
    g.restore();
  }

  /** The silt: brown, soft, thick at the middle; lit only where the light falls on it. */
  private drawSilt(g: CanvasRenderingContext2D, cx: number, cy: number) {
    for (const c of this.silt) {
      const x = c.x - cx;
      const y = c.y - cy;
      if (x < -c.r || x > this.VW + c.r || y < -c.r || y > VH + c.r) continue;
      const k = Math.min(1, c.life / 2) * Math.min(1, (c.max - c.life) * 3);
      const col = this.daylight([78, 66, 46], this.depth(c.y));
      const gr = g.createRadialGradient(x, y, 0, x, y, c.r);
      gr.addColorStop(0, rgb(col, 0.82 * k));
      gr.addColorStop(0.6, rgb(col, 0.45 * k));
      gr.addColorStop(1, rgb(col, 0));
      g.fillStyle = gr;
      g.fillRect(x - c.r, y - c.r, c.r * 2, c.r * 2);
    }
  }

  /** Your lamp's beam, seen in the water: a faint haze down the cone, the specks in it catching the light. */
  private drawBeam(g: CanvasRenderingContext2D, cx: number, cy: number, youD: number) {
    const k = smooth(0.15, 0.6, youD) * this.lamp * (this.lampOn ? 1 : 0) * (1 - this.gloomK);
    if (k < 0.02 || this.phase === "gone") return;
    const x = this.x - cx;
    const y = this.y - cy;
    const a = this.mouse.on ? Math.atan2(this.aim().y - this.y, this.aim().x - this.x) : this.facing > 0 ? this.tilt : Math.PI - this.tilt;
    const reach = this.sight() * 2.1;
    const spread = 0.4;
    g.save();
    g.globalCompositeOperation = "lighter";
    const haze = g.createRadialGradient(x, y, 4, x, y, reach);
    haze.addColorStop(0, `rgba(150,170,150,${0.13 * k})`);
    haze.addColorStop(0.5, `rgba(110,130,110,${0.05 * k})`);
    haze.addColorStop(1, "rgba(100,120,100,0)");
    g.fillStyle = haze;
    g.beginPath();
    g.moveTo(x, y);
    g.arc(x, y, reach, a - spread, a + spread);
    g.closePath();
    g.fill();
    // The specks in the beam, glinting.
    for (const m of this.motes) {
      const dx = m.x - this.x;
      const dy = m.y - this.y;
      const d = Math.hypot(dx, dy);
      if (d > reach || d < 6) continue;
      let off = Math.abs(Math.atan2(dy, dx) - a);
      if (off > Math.PI) off = Math.PI * 2 - off;
      if (off > spread) continue;
      const b = (1 - d / reach) * (1 - off / spread) * k;
      g.fillStyle = `rgba(255,250,220,${0.9 * b})`;
      g.fillRect(Math.round(m.x - cx), Math.round(m.y - cy), m.size, m.size);
    }
    g.restore();
  }

  /** Over the dark: the plankton, flaring blue-green where something's gone through it. */
  private drawPlankton(g: CanvasRenderingContext2D, cx: number, cy: number) {
    if (!this.plankton.length) return;
    let lo = 0;
    let hi = this.plankton.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (this.plankton[m].x < cx - 10) lo = m + 1;
      else hi = m;
    }
    g.save();
    g.globalCompositeOperation = "lighter";
    for (let i = lo; i < this.plankton.length; i++) {
      const p = this.plankton[i];
      if (p.x > cx + this.VW + 10) break;
      const y = p.y - cy;
      if (y < -4 || y > VH + 4) continue;
      const x = p.x - cx + Math.sin(this.t * 0.7 + p.ph) * 1.5;
      const tw = 0.05 + 0.04 * Math.sin(this.t * 2 + p.ph * 3);
      const a = Math.max(tw, p.lit);
      if (p.lit > 0.25) {
        const hl = g.createRadialGradient(x, y, 0, x, y, 5);
        hl.addColorStop(0, `rgba(80,255,210,${0.35 * p.lit})`);
        hl.addColorStop(1, "rgba(80,255,210,0)");
        g.fillStyle = hl;
        g.fillRect(x - 5, y - 5, 10, 10);
      }
      g.fillStyle = `rgba(140,255,230,${a})`;
      g.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
    g.restore();
  }

  /** Lightning, through the water from above: a cold flash, shafts of it wavering down, fading with depth. */
  private drawLightning(g: CanvasRenderingContext2D, _cx: number, cy: number) {
    if (this.flash < 0.02) return;
    const f = this.flash * (1 - this.depth(this.y) * 0.5);
    g.save();
    g.globalCompositeOperation = "lighter";
    g.fillStyle = `rgba(170,200,230,${0.22 * f})`;
    g.fillRect(0, 0, this.VW, VH);
    for (let i = 0; i < 5; i++) {
      const sx = ((i * 131 + Math.floor(this.t * 3) * 37) % (this.VW + 100)) - 50;
      const gr = g.createLinearGradient(0, -cy, 0, -cy + 420);
      gr.addColorStop(0, `rgba(220,235,255,${0.3 * f})`);
      gr.addColorStop(1, "rgba(220,235,255,0)");
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(sx, -cy);
      g.lineTo(sx + 26, -cy);
      g.lineTo(sx + 90, -cy + 420);
      g.lineTo(sx + 40, -cy + 420);
      g.fill();
    }
    g.restore();
  }

  /** Air trapped under a ledge: a quivering silver dome under an overhang of rock. */
  private drawPockets(g: CanvasRenderingContext2D, cx: number, cy: number) {
    for (const p of this.pockets) {
      const x = p.x - cx;
      const y = p.y - cy;
      if (x < -40 || x > this.VW + 40 || y < -40 || y > VH + 40) continue;
      // The rock it's under: a pillar up off the bottom, overhanging.
      const bed = this.bedAt(p.x) - cy;
      g.fillStyle = "#22221f";
      g.beginPath();
      g.moveTo(x - 6, y - 6);
      g.lineTo(x - 12, bed - (bed - y) * 0.45);
      g.lineTo(x - 18, bed + 2);
      g.lineTo(x + 20, bed + 2);
      g.lineTo(x + 14, bed - (bed - y) * 0.55);
      g.lineTo(x + 18, y - 8);
      g.closePath();
      g.fill();
      g.fillStyle = "#2e2e2a";
      g.fillRect(Math.round(x + 6), Math.round(y + 8), 3, Math.max(0, Math.round(bed - y - 10)));
      // The ledge.
      g.fillStyle = "#2a2a26";
      g.beginPath();
      g.moveTo(x - 24, y - 4);
      g.lineTo(x - 14, y - 14);
      g.lineTo(x + 10, y - 16);
      g.lineTo(x + 26, y - 6);
      g.lineTo(x + 18, y - 2);
      g.lineTo(x - 18, y - 1);
      g.closePath();
      g.fill();
      g.fillStyle = "#3a3a34";
      g.fillRect(Math.round(x - 12), Math.round(y - 14), 20, 2);
      if (p.used) continue;
      // The air: a wobbling silver dome under it.
      const wob = Math.sin(this.t * 3 + p.x) * 1.2;
      g.fillStyle = "rgba(210,235,245,0.55)";
      g.beginPath();
      g.ellipse(x, y, 14 + wob, 6 - wob * 0.3, 0, 0, Math.PI);
      g.fill();
      g.fillStyle = "rgba(255,255,255,0.8)";
      g.fillRect(Math.round(x - 8), Math.round(y + 1), 6, 1);
    }
  }

  /** The flares: a red stick, a white-hot tip, sparks. */
  private drawFlares(g: CanvasRenderingContext2D, cx: number, cy: number) {
    for (const f of this.flares) {
      const x = Math.round(f.x - cx);
      const y = Math.round(f.y - cy);
      g.fillStyle = "#a01818";
      g.fillRect(x - 3, y, 6, 2);
      g.fillStyle = "#fff4e0";
      g.fillRect(x + 2, y - 1, 2, 2);
      if (Math.random() < 0.6) {
        g.fillStyle = "rgba(255,200,120,0.9)";
        g.fillRect(x + 2 + Math.round((Math.random() - 0.5) * 6), y - 1 - Math.round(Math.random() * 5), 1, 1);
      }
    }
  }

  /** Over the dark: the sonar's ring going out, and what it found, marked; and it, an outline in the dark. */
  private drawSonar(g: CanvasRenderingContext2D, cx: number, cy: number) {
    if (this.sonar) {
      const r = this.sonar.r;
      const a = Math.max(0, 1 - r / 420);
      g.strokeStyle = `rgba(120,255,220,${0.55 * a})`;
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(this.x - cx, this.y - cy, r, r * 0.8, 0, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = `rgba(120,255,220,${0.2 * a})`;
      g.lineWidth = 6;
      g.stroke();
    }
    for (const j of this.junk) {
      if (!j.ping || j.got || j.taken) continue;
      const k = Math.min(1, j.ping / 1.5);
      const x = j.x - cx;
      const y = j.y - cy - 5;
      g.strokeStyle = `rgba(${j.thing.rarity >= 3 ? "255,210,90" : "120,255,220"},${0.85 * k})`;
      g.lineWidth = 1;
      g.beginPath();
      g.arc(x, y, 5 + (1 - k) * 4 + Math.sin(this.t * 6) * 1, 0, Math.PI * 2);
      g.stroke();
    }
    const w = this.wels;
    if (this.lev && this.lh && this.levPing > 0) this.lev.drawPing(g, this.lh, Math.min(1, this.levPing / 0.8));
    if (w && w.pinged > 0 && w.state !== "dead") {
      const k = Math.min(1, w.pinged / 0.8);
      g.strokeStyle = `rgba(255,80,80,${0.75 * k})`;
      g.lineWidth = 2;
      g.beginPath();
      w.spine.forEach((p, i) => (i ? g.lineTo(p.x - cx, p.y - cy) : g.moveTo(p.x - cx, p.y - cy)));
      g.stroke();
    }
  }

  /** The bubble plants: a bulb on a stalk, its mouth aglow, bubbles pouring up out of it. */
  private drawBoosts(g: CanvasRenderingContext2D, cx: number, cy: number) {
    for (const b of this.boosts) {
      const x = Math.round(b.x - cx);
      const y = Math.round(b.y - cy);
      if (x < -20 || x > this.VW + 20 || y < -40 || y > VH + 20) continue;
      const d = smooth(0, 1, this.depth(b.y) * this.pondDark);
      const body = mixRgb(b.hue < 0.5 ? [70, 150, 150] : [150, 90, 150], [20, 30, 34], d * 0.5);
      const sway = Math.sin(this.t * 1.3 + b.x) * 1.5;
      g.fillStyle = rgb(mixRgb(body, [10, 20, 20], 0.35));
      g.fillRect(x - 1, y - 8, 2, 8);
      g.fillStyle = rgb(body);
      g.fillRect(Math.round(x - 4 + sway), y - 15, 8, 7);
      g.fillRect(Math.round(x - 3 + sway), y - 17, 6, 2);
      const pulse = 0.6 + 0.4 * Math.sin(this.t * 4 + b.x);
      g.fillStyle = `rgba(200,255,250,${0.7 * pulse})`;
      g.fillRect(Math.round(x - 1 + sway), y - 18, 2, 2);
      // (Its stream, faint, up through the water.)
      const col = g.createLinearGradient(0, y - 120, 0, y - 16);
      col.addColorStop(0, "rgba(200,240,255,0)");
      col.addColorStop(1, `rgba(200,240,255,${0.1 * pulse})`);
      g.fillStyle = col;
      g.fillRect(x - 5, y - 120, 10, 104);
    }
  }

  /** Over the dark: the gloom fish, the one thing you can see by it: a long black serpent, a frill rippling down its back, rimmed in pale violet. */
  private drawGloom(g: CanvasRenderingContext2D, cx: number, cy: number) {
    const f = this.gloom;
    if (!f) return;
    const x = f.x - cx;
    const y = f.y - cy;
    if (x < -90 || x > this.VW + 90 || y < -60 || y > VH + 60) return;
    const show = Math.max(0.25, this.gloomK);
    const halo = g.createRadialGradient(x, y, 2, x, y, 44);
    halo.addColorStop(0, `rgba(150,110,230,${0.2 * show})`);
    halo.addColorStop(1, "rgba(150,110,230,0)");
    g.fillStyle = halo;
    g.fillRect(x - 44, y - 44, 88, 88);
    const n = f.spine.length;
    const top: [number, number][] = [];
    const bot: [number, number][] = [];
    const frill: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const p = f.spine[i];
      const q = f.spine[Math.min(n - 1, i + 1)];
      const r0 = f.spine[Math.max(0, i - 1)];
      const a = Math.atan2(r0.y - q.y, r0.x - q.x);
      const u = i / (n - 1);
      const r = u < 0.08 ? lerp(2.5, 4, u / 0.08) : lerp(4, 0.4, Math.pow((u - 0.08) / 0.92, 0.8));
      const nx = -Math.sin(a);
      const ny = Math.cos(a);
      const px = p.x - cx;
      const py = p.y - cy;
      top.push([px - nx * r, py - ny * r]);
      bot.push([px + nx * r, py + ny * r]);
      const fr = r + 2.5 + Math.sin(f.wave * 3 - i * 0.7) * 1.8 * (u > 0.1 ? 1 : 0);
      frill.push([px - nx * fr, py - ny * fr]);
    }
    // The frill: a ribbon of fin rippling down its back.
    g.fillStyle = `rgba(60,30,90,${0.6 * show})`;
    g.beginPath();
    frill.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    for (let i = n - 1; i >= 0; i--) g.lineTo(top[i][0], top[i][1]);
    g.fill();
    g.beginPath();
    g.moveTo(top[0][0], top[0][1]);
    for (const p of top) g.lineTo(p[0], p[1]);
    for (let i = n - 1; i >= 0; i--) g.lineTo(bot[i][0], bot[i][1]);
    g.closePath();
    g.fillStyle = "#04020a";
    g.fill();
    g.strokeStyle = `rgba(190,160,255,${0.7 * show})`;
    g.lineWidth = 1;
    g.stroke();
    // A faint glow running down its length now and then.
    const run = (f.wave * 0.6) % 1;
    const ri = Math.floor(run * n);
    if (ri < n) {
      const p = f.spine[ri];
      g.fillStyle = `rgba(210,190,255,${0.5 * show})`;
      g.fillRect(Math.round(p.x - cx), Math.round(p.y - cy), 1, 1);
    }
    // Its eyes: two cold points either side of its head.
    const h = f.spine[0];
    const h1 = f.spine[1];
    const ha = Math.atan2(h.y - h1.y, h.x - h1.x);
    g.fillStyle = `rgba(240,230,255,${0.95 * show})`;
    g.fillRect(Math.round(h.x - cx + Math.cos(ha) * 1 - Math.sin(ha) * 2), Math.round(h.y - cy + Math.sin(ha) * 1 + Math.cos(ha) * 2), 1, 1);
    g.fillRect(Math.round(h.x - cx + Math.cos(ha) * 1 + Math.sin(ha) * 2), Math.round(h.y - cy + Math.sin(ha) * 1 - Math.cos(ha) * 2), 1, 1);
  }

  /** The treasure's light going round and its gold flying, over everything. */
  private drawBurst(g: CanvasRenderingContext2D, cx: number, cy: number) {
    const b = this.burst;
    if (!b) return;
    const x = b.x - cx;
    const y = b.y - cy;
    const k = Math.max(0, 1 - b.t / 4.5);
    g.save();
    g.globalCompositeOperation = "lighter";
    // Rays turning slowly out of it.
    if (k > 0) {
      g.translate(x, y);
      g.rotate(b.t * 0.6);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const len = 160 * Math.min(1, b.t * 3);
        g.fillStyle = `rgba(255,215,120,${0.16 * k})`;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(Math.cos(a - 0.08) * len, Math.sin(a - 0.08) * len);
        g.lineTo(Math.cos(a + 0.08) * len, Math.sin(a + 0.08) * len);
        g.fill();
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      const core = g.createRadialGradient(x, y, 0, x, y, 60);
      core.addColorStop(0, `rgba(255,240,180,${0.6 * k})`);
      core.addColorStop(1, "rgba(255,200,90,0)");
      g.fillStyle = core;
      g.fillRect(x - 60, y - 60, 120, 120);
    }
    g.restore();
    // The coins: gold, glinting as they turn.
    for (const c of b.coins) {
      const sx = Math.round(c.x - cx);
      const sy = Math.round(c.y - cy);
      const turn = Math.abs(Math.sin(this.t * 9 + c.vx));
      g.fillStyle = turn > 0.5 ? "#ffd23f" : "#c9952a";
      g.fillRect(sx - (turn > 0.5 ? 1 : 0), sy - 1, turn > 0.5 ? 3 : 1, 3);
      if (turn > 0.92) {
        g.fillStyle = "#fffbe0";
        g.fillRect(sx, sy - 1, 1, 1);
      }
    }
  }

  /** The treasure chest, half sunk at the very bottom: dark wood, gold bands, the lock; open, gold heaped inside. */
  private drawChest(g: CanvasRenderingContext2D, cx: number, cy: number) {
    const c = this.chest;
    if (!c) return;
    const x = Math.round(c.x - cx);
    const y = Math.round(c.y - cy) + 3;
    if (x < -30 || x > this.VW + 30 || y < -30 || y > VH + 30) return;
    g.save();
    g.translate(x, y);
    g.rotate(-0.08);
    // Body.
    g.fillStyle = "#4a2c16";
    g.fillRect(-11, -10, 22, 10);
    g.fillStyle = "#5e3a1e";
    g.fillRect(-11, -10, 22, 2);
    g.fillStyle = "#d9a733";
    g.fillRect(-11, -10, 2, 10);
    g.fillRect(9, -10, 2, 10);
    g.fillRect(-2, -10, 4, 10);
    g.fillStyle = "#ffe28a";
    g.fillRect(-11, -10, 1, 10);
    g.fillRect(9, -10, 1, 10);
    // Gold heaped inside, once it's open.
    if (c.lid > 0) {
      g.fillStyle = "#ffd23f";
      g.fillRect(-9, -12, 18, 3);
      g.fillStyle = "#fff3b0";
      for (let i = -8; i < 9; i += 3) g.fillRect(i, -13 + ((i * 7) & 1), 1, 1);
    }
    // The lid: shut, or swung back.
    g.save();
    g.translate(-11, -10);
    g.rotate(-c.lid * 1.9);
    g.fillStyle = "#56331a";
    g.fillRect(0, -6, 22, 6);
    g.fillStyle = "#6b4224";
    g.fillRect(1, -7, 20, 2);
    g.fillStyle = "#d9a733";
    g.fillRect(0, -6, 2, 6);
    g.fillRect(20, -6, 2, 6);
    g.fillRect(9, -7, 4, 7);
    g.restore();
    // The lock plate (jammed: a pin's end sticking out of it).
    if (!c.got) {
      g.fillStyle = "#ffe28a";
      g.fillRect(-2, -8, 4, 4);
      g.fillStyle = "#2a1808";
      g.fillRect(-1, -7, 2, 2);
      if (c.jammed) {
        g.fillStyle = "#c0c6cc";
        g.fillRect(1, -7, 4, 1);
      }
    }
    g.restore();
    // (Sunk in the mud along its foot.)
    g.fillStyle = "rgba(40,30,20,0.9)";
    g.fillRect(x - 13, y - 2, 26, 3);
  }

  /** Over the dark: the chest's glitter, a star at a time; open, a column of gold light going up. */
  private drawChestShine(g: CanvasRenderingContext2D, cx: number, cy: number) {
    const c = this.chest;
    if (!c || c.jammed) return;
    const x = c.x - cx;
    const y = c.y - cy - 8;
    if (x < -60 || x > this.VW + 60 || y < -80 || y > VH + 40) return;
    g.save();
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 7; i++) {
      const ph = this.t * (1.3 + i * 0.21) + i * 2.4;
      const tw = Math.sin(ph);
      if (tw < 0.4) continue;
      const a = (tw - 0.4) / 0.6;
      const sx = Math.round(x + Math.sin(i * 12.9) * 13);
      const sy = Math.round(y + Math.cos(i * 7.3) * 6 - 2);
      const l = 1 + Math.round(a * 3);
      g.fillStyle = `rgba(255,236,160,${a})`;
      g.fillRect(sx - l, sy, l * 2 + 1, 1);
      g.fillRect(sx, sy - l, 1, l * 2 + 1);
      g.fillStyle = `rgba(255,255,255,${a})`;
      g.fillRect(sx, sy, 1, 1);
    }
    if (c.got) {
      const beam = g.createLinearGradient(0, y - 120, 0, y);
      beam.addColorStop(0, "rgba(255,210,110,0)");
      beam.addColorStop(1, `rgba(255,210,110,${0.22 * c.lid})`);
      g.fillStyle = beam;
      g.fillRect(x - 9, y - 120, 18, 120);
    }
    g.restore();
  }

  private drawGhost(g: CanvasRenderingContext2D, cx: number, cy: number) {
    const gh = this.ghost;
    if (!gh) return;
    // Huge, dim, slow: a shape in the murk behind everything (and two pale points, once).
    const k = Math.sin((gh.life / gh.max) * Math.PI);
    const x = (gh.x - cx) * 0.6 + this.VW * 0.2;
    const y = (gh.y - cy) * 0.6 + 30;
    g.save();
    g.globalAlpha = 0.28 * k;
    g.fillStyle = "#020606";
    g.translate(x, y);
    g.scale(gh.dir * gh.scale, gh.scale);
    g.beginPath();
    g.moveTo(-60, 0);
    g.quadraticCurveTo(-30, -14, 10, -10);
    g.quadraticCurveTo(40, -6, 70, 0);
    g.quadraticCurveTo(40, 8, 10, 10);
    g.quadraticCurveTo(-30, 12, -60, 0);
    g.fill();
    g.restore();
    if (gh.life > gh.max * 0.4 && gh.life < gh.max * 0.48) {
      g.fillStyle = `rgba(210,230,170,${0.5 * k})`;
      const ex = x + gh.dir * 70 * gh.scale * 0.85;
      g.fillRect(Math.round(ex), Math.round(y - 4), 1, 1);
      g.fillRect(Math.round(ex - gh.dir * 3), Math.round(y - 3), 1, 1);
    }
  }

  private drawSurface(g: CanvasRenderingContext2D, cx: number, cy: number) {
    const sy = -cy;
    // The lily pads' stems, down from the surface to the bottom (seen however far down you are).
    g.strokeStyle = "rgba(40,80,45,0.6)";
    g.lineWidth = 1;
    for (const p of this.pads) {
      const x = p.x - cx;
      const bot = this.bedAt(p.x) - cy;
      if (x < -30 || x > this.VW + 30 || bot < 0 || sy > VH) continue;
      g.beginPath();
      g.moveTo(x, sy + 3);
      g.bezierCurveTo(x + Math.sin(this.t + p.x) * 6, sy + 30, x - 4, bot - 20, x + 2, bot);
      g.stroke();
    }
    if (sy < -10 || sy > VH + 4) return;
    // The underside of the surface: a bright, wavering line, its light rippling.
    for (let x = 0; x < this.VW; x += 2) {
      const wx = cx + x;
      const wave = Math.sin(wx * 0.07 + this.t * 2.2) * 1.2 + Math.sin(wx * 0.19 - this.t * 3.1) * 0.6;
      const y = Math.round(sy + wave);
      g.fillStyle = "rgba(225,255,245,0.85)";
      g.fillRect(x, y, 2, 1);
      g.fillStyle = "rgba(160,220,215,0.4)";
      g.fillRect(x, y + 1, 2, 2);
    }
    // Lily pads from below: dark discs on the surface, their stems going down.
    for (const p of this.pads) {
      const x = p.x - cx;
      if (x < -20 || x > this.VW + 20) continue;
      g.fillStyle = "rgba(20,50,30,0.85)";
      g.fillRect(Math.round(x - p.r), Math.round(sy + 1), Math.round(p.r * 2), 2);
    }
  }

  private drawBed(g: CanvasRenderingContext2D, cx: number, cy: number) {
    // The bottom: mud, darker the deeper, a lighter rim along its top.
    const x0 = Math.floor(cx);
    for (let x = 0; x < this.VW; x += 2) {
      const wx = x0 + x;
      const by = this.bedAt(wx);
      const sy = by - cy;
      if (sy > VH) continue;
      const d = this.depth(by) * this.pondDark;
      const mud = mixRgb([128, 110, 76], [24, 22, 18], smooth(0, 0.9, d));
      g.fillStyle = rgb(mud);
      g.fillRect(x, Math.round(sy), 2, VH - Math.round(sy) + 2);
      g.fillStyle = rgb(mixRgb(mud, [200, 190, 150], 0.25));
      g.fillRect(x, Math.round(sy), 2, 1);
      // (Pebbles and dark patches in the mud.)
      const n = (Math.sin(wx * 12.9898) * 43758.5453) % 1;
      if (n > 0.86) {
        g.fillStyle = rgb(mixRgb(mud, [0, 0, 0], 0.35));
        g.fillRect(x, Math.round(sy + 3 + n * 6), 2, 1);
      }
    }
    for (const r of this.rocks) {
      const x = r.x - cx;
      const y = r.y - cy;
      if (x < -30 || x > this.VW + 30 || y > VH + 20) continue;
      const d = this.depth(r.y) * this.pondDark;
      const c = mixRgb(mixRgb([110, 108, 100], [70, 72, 70], r.shade), [10, 12, 12], smooth(0, 0.9, d));
      g.fillStyle = rgb(c);
      g.beginPath();
      g.ellipse(x, y, r.r, r.r * 0.6, 0, Math.PI, 0);
      g.fill();
      g.fillStyle = rgb(mixRgb(c, [255, 255, 255], 0.12));
      g.fillRect(Math.round(x - r.r * 0.4), Math.round(y - r.r * 0.5), Math.round(r.r * 0.5), 1);
    }
  }

  /** How far a blade leans (radians): flowing in the current, and swept aside from you. */
  private lean(w: Weed, b: Weed["blades"][number]): number {
    const tall = w.kind === "ribbon" || w.kind === "reed" ? 1.4 : 1;
    const flow = (Math.sin(this.t * 1.1 + (w.x + b.dx) * 0.05 + b.ph) * 0.22 + Math.sin(this.t * 0.55 + w.x * 0.011) * 0.14) * tall;
    const away = Math.sign(w.x + b.dx - this.x) || 1;
    return flow + w.part * away * 1.2 * (0.75 + b.shade * 0.4);
  }

  private drawWeeds(g: CanvasRenderingContext2D, cx: number, cy: number, front: boolean) {
    const glow = GLOW[this.setup?.pond ?? "medium"];
    for (const w of this.weeds) {
      if (w.front !== front) continue;
      const x0 = w.x - cx;
      // (Tall ribbon weed reaches well up from its roots, and leans: kept till all of it's gone by.)
      if (x0 < -110 || x0 > this.VW + 110) continue;
      if (w.y - cy < -20 || w.y - cy > VH + 130) continue;
      const d = this.depth(w.y) * this.pondDark;
      const fade = smooth(0, 1.1, d) * 0.62;
      for (const b of w.blades) {
        // Rooted: its foot down in the mud right where it stands, whatever the slope.
        const fx = x0 + b.dx;
        const fy = this.bedAt(w.x + b.dx) - cy + 1;
        const lean = this.lean(w, b);
        const base =
          w.kind === "reed" ? mixRgb([128, 140, 70], [96, 110, 56], b.shade)
          : w.kind === "ribbon" ? mixRgb([70, 120, 66], [52, 96, 60], b.shade)
          : w.kind === "fern" ? mixRgb([84, 140, 84], [60, 112, 72], b.shade)
          : w.kind === "glow" ? mixRgb(mixRgb([60, 100, 80], [40, 80, 70], b.shade), [...glow], 0.22)
          : mixRgb([98, 152, 72], [62, 112, 64], b.shade);
        const col = mixRgb(base, [10, 30, 30], fade);
        g.strokeStyle = rgb(col, front ? 0.85 : 1);
        g.lineWidth = w.kind === "ribbon" ? 2 : 1;
        const segs = w.kind === "ribbon" ? 7 : w.kind === "reed" || w.kind === "fern" ? 4 : 3;
        let px = fx;
        let py = fy;
        g.beginPath();
        g.moveTo(Math.round(px) + 0.5, Math.round(py));
        const joints: [number, number, number][] = [];
        for (let k = 1; k <= segs; k++) {
          // (Ribbon weed ripples along its length; the rest bends more toward the tip.)
          const wave = w.kind === "ribbon" ? Math.sin(this.t * 1.6 - k * 0.7 + b.ph) * 0.18 * (k / segs) : 0;
          const a = -Math.PI / 2 + lean * Math.pow(k / segs, 1.3) * 1.15 + wave;
          px += Math.cos(a) * (b.h / segs);
          py += Math.sin(a) * (b.h / segs);
          joints.push([px, py, a]);
          g.lineTo(Math.round(px) + 0.5, Math.round(py) + 0.5);
        }
        g.stroke();
        if (w.kind === "fern") {
          // Its fronds, off each side of the stem, smaller toward the tip.
          g.lineWidth = 1;
          g.beginPath();
          joints.forEach(([jx, jy, a], k) => {
            const l = 5 - k;
            for (const side of [-1, 1]) {
              g.moveTo(Math.round(jx), Math.round(jy));
              g.lineTo(Math.round(jx + Math.cos(a + side * 1.1) * l), Math.round(jy + Math.sin(a + side * 1.1) * l));
            }
          });
          g.stroke();
        } else if (w.kind === "reed" && joints.length) {
          // A cattail's brown head at the top.
          const [tx, ty] = joints[joints.length - 1];
          g.fillStyle = rgb(mixRgb([110, 70, 40], [10, 30, 30], fade));
          g.fillRect(Math.round(tx) - 1, Math.round(ty) - 1, 2, 5);
        } else if (w.kind === "ribbon" && joints.length > 2) {
          // A lighter edge catching the light along one side.
          g.strokeStyle = rgb(mixRgb(col, [180, 220, 150], 0.2 * (1 - fade)), 0.6);
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(Math.round(fx) + 1.5, Math.round(fy));
          for (const [jx, jy] of joints) g.lineTo(Math.round(jx) + 1.5, Math.round(jy) + 0.5);
          g.stroke();
        }
      }
    }
  }

  private drawProps(g: CanvasRenderingContext2D, cx: number, cy: number) {
    for (const p of this.props) {
      const x = p.x - cx;
      const y = p.y - cy;
      if (x < -80 || x > this.VW + 80 || y < -40 || y > VH + 40) continue;
      const d = this.depth(p.y) * this.pondDark;
      const dim = (c: number[]) => rgb(mixRgb(c, [6, 10, 10], smooth(0, 0.9, d)));
      g.save();
      g.translate(Math.round(x), Math.round(y));
      g.rotate(p.tilt);
      if (p.kind === "diver") {
        // Slumped against the bottom: an old brass helmet, its glass cracked, ribs showing, an air tank, a lamp in the mud.
        g.fillStyle = dim([60, 70, 60]);
        g.fillRect(-14, -6, 22, 6);
        g.fillStyle = dim([150, 110, 50]);
        g.beginPath();
        g.arc(-14, -9, 6, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = dim([20, 30, 30]);
        g.beginPath();
        g.arc(-13, -9, 3, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = dim([200, 210, 200]);
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(-15, -11);
        g.lineTo(-12, -8);
        g.stroke();
        g.strokeStyle = dim([210, 205, 185]);
        for (let i = 0; i < 4; i++) {
          g.beginPath();
          g.moveTo(-6 + i * 3, -6);
          g.lineTo(-5 + i * 3, -1);
          g.stroke();
        }
        g.fillStyle = dim([110, 110, 120]);
        g.fillRect(-4, -11, 10, 4);
        g.fillStyle = dim([240, 220, 150]);
        g.fillRect(9, -4, 3, 3);
      } else if (p.kind === "log") {
        g.fillStyle = dim([90, 66, 40]);
        g.fillRect(-36, -9, 72, 9);
        g.fillStyle = dim([120, 92, 60]);
        g.fillRect(-36, -9, 72, 2);
        g.fillStyle = dim([60, 42, 26]);
        g.fillRect(30, -12, 4, 6);
        g.fillRect(-10, -14, 3, 6);
      } else if (p.kind === "tire") {
        g.strokeStyle = dim([30, 30, 32]);
        g.lineWidth = 4;
        g.beginPath();
        g.ellipse(0, -7, 11, 7, 0, 0, Math.PI * 2);
        g.stroke();
      } else if (p.kind === "cart") {
        g.strokeStyle = dim([140, 140, 150]);
        g.lineWidth = 1;
        for (let k = -14; k <= 14; k += 4) {
          g.beginPath();
          g.moveTo(k, -22);
          g.lineTo(k * 0.8, -4);
          g.stroke();
        }
        g.strokeRect(-15, -23, 30, 19);
        g.fillStyle = dim([30, 30, 30]);
        g.fillRect(-13, -4, 4, 4);
        g.fillRect(9, -4, 4, 4);
      } else if (p.kind === "boat") {
        // A rowboat, sunk long ago, keel up on its side.
        g.fillStyle = dim([70, 50, 34]);
        g.beginPath();
        g.moveTo(-50, -4);
        g.quadraticCurveTo(0, -38, 50, -6);
        g.lineTo(44, 0);
        g.lineTo(-44, 0);
        g.fill();
        g.fillStyle = dim([50, 34, 22]);
        for (let k = -40; k < 40; k += 10) g.fillRect(k, -18 + Math.abs(k) * 0.25, 8, 1);
        g.fillStyle = dim([8, 8, 8]);
        g.fillRect(-6, -14, 10, 6);
      } else if (p.kind === "anchor") {
        g.strokeStyle = dim([90, 86, 80]);
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(0, -28);
        g.lineTo(0, -2);
        g.moveTo(-10, -8);
        g.quadraticCurveTo(0, 2, 10, -8);
        g.moveTo(-6, -24);
        g.lineTo(6, -24);
        g.stroke();
        g.beginPath();
        g.arc(0, -31, 3, 0, Math.PI * 2);
        g.stroke();
      } else if (p.kind === "bones") {
        // Something's leavings: a big fish's bones in the mud.
        g.strokeStyle = dim([200, 196, 180]);
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(-26, -3);
        g.lineTo(20, -3);
        for (let k = -22; k < 16; k += 4) {
          g.moveTo(k, -3);
          g.lineTo(k + 2, -9);
          g.moveTo(k, -3);
          g.lineTo(k + 2, 1);
        }
        g.stroke();
        g.fillStyle = dim([200, 196, 180]);
        g.beginPath();
        g.ellipse(24, -4, 6, 4, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = dim([20, 20, 20]);
        g.fillRect(25, -6, 2, 2);
      }
      g.restore();
    }
  }

  private drawJunk(g: CanvasRenderingContext2D, cx: number, cy: number) {
    for (const j of this.junk) {
      if (j.got) continue;
      const x = Math.round(j.x - cx);
      const y = Math.round(j.y - cy);
      if (x < -20 || x > this.VW + 20 || y < -20 || y > VH + 20) continue;
      // (At their art's own pixel size: crisp.)
      const sz = 16;
      if (!j.img.complete) continue;
      const lying = j.taken === 0 && !j.falling;
      const show = lying ? 1 - j.sunk : 1;
      // Half sunk: only its top shows above the mud.
      g.save();
      if (lying) {
        g.beginPath();
        g.rect(x - sz, y - sz - 4, sz * 2, sz + 4);
        g.clip();
      }
      g.drawImage(j.img, x - sz / 2, y - sz * show, sz, sz);
      g.restore();
    }
  }

  private drawFry(g: CanvasRenderingContext2D, cx: number, cy: number) {
    this.life?.draw(g, cx, cy, this.VW, VH, this.t, (y) => this.depth(y) * this.pondDark);
  }

  private drawFish(g: CanvasRenderingContext2D, cx: number, cy: number) {
    for (const f of this.fish) {
      if (f.got || !f.img.complete) continue;
      const x = f.x - cx;
      const y = f.y - cy;
      if (x < -20 || x > this.VW + 20 || y < -20 || y > VH + 20) continue;
      const big = bigFishCanvas(f.thing.key);
      if (big) {
        g.save();
        g.translate(Math.round(f.x - cx), Math.round(f.y - cy));
        g.scale(f.dead > 0 || f.vx > 0 ? -1 : 1, f.dead > 0 ? -1 : 1);
        g.drawImage(big, -Math.floor(big.width / 2), -Math.floor(big.height / 2));
        g.restore();
        continue;
      }
      // (At their art's own pixel size, or twice it for the big rare ones: crisp, never blurred.)
      const sz = f.thing.rarity >= 4 || f.way === "angler" ? 32 : 16;
      g.save();
      g.translate(Math.round(x), Math.round(y + (Math.sin(this.t * 6 + f.index) > 0 ? 0 : 1)));
      // (The art faces left.)
      const right = f.dead > 0 ? 1 : f.vx > 0 ? 1 : -1;
      g.scale(-right, f.dead > 0 ? -1 : 1);
      // (A slope only when it's really climbing or diving: level, it stays pixel-sharp.)
      const lean = clamp(f.vy / 40, -0.4, 0.4);
      if (!f.dead && Math.abs(lean) > 0.15) g.rotate(lean * right * -1);
      g.drawImage(f.img, -sz / 2, -sz / 2, sz, sz);
      g.restore();
    }
  }

  private drawWels(g: CanvasRenderingContext2D, cx: number, cy: number, glow: boolean) {
    const w = this.wels;
    if (!w || w.got || (w.state === "away" && w.seen < 0.02)) return;
    const n = w.spine.length;
    const sh = w.shake > 0 ? Math.sin(this.t * 60) * w.shake * 2 : 0;
    // Each joint, pushed out sideways by the wave running down it (more toward the tail).
    const pts = w.spine.map((p, i) => {
      const a = i < n - 1 ? Math.atan2(w.spine[i].y - w.spine[i + 1].y, w.spine[i].x - w.spine[i + 1].x) : Math.atan2(w.spine[i - 1].y - p.y, w.spine[i - 1].x - p.x);
      const f = i / (n - 1);
      // (A slither: the wave runs from the head right down to the tail, growing as it goes.)
      const lat = Math.sin(w.wave * 2.2 - f * 7.5) * (0.15 + 0.85 * f) * (w.len * 0.06) + (i < 3 ? sh : 0);
      return { x: p.x - cx - Math.sin(a) * lat, y: p.y - cy + Math.cos(a) * lat, a, f };
    });
    const head = pts[0];
    const ha = head.a;
    const nx = -Math.sin(ha);
    const ny = Math.cos(ha);
    const dead = w.state === "dead";
    if (!glow) {
      // The body: dark, mottled, a paler belly; drawn on a layer of its own, then shown only as
      // far back from its head as it's come out of the murk, the rest lost in it.
      const out = g;
      if (w.reveal < 0.02 && !dead && this.flash < 0.2) return;
      if (this.welsLayer.width !== this.VW || this.welsLayer.height !== VH) {
        this.welsLayer.width = this.VW;
        this.welsLayer.height = VH;
      }
      g = this.welsLayer.getContext("2d")!;
      g.clearRect(0, 0, this.VW, VH);
      g.save();
      const top: number[][] = [];
      const bot: number[][] = [];
      for (const p of pts) {
        const r = this.welsWidth(p.f);
        const pnx = -Math.sin(p.a);
        const pny = Math.cos(p.a);
        // (Flat-headed: its back side a little more than its belly; dead, it's rolled over.)
        const up = dead ? -1 : 1;
        top.push([p.x - pnx * r * 0.55 * up, p.y - pny * r * 0.55 * up]);
        bot.push([p.x + pnx * r * 0.45 * up, p.y + pny * r * 0.45 * up]);
      }
      // Its long fin along the belly, rippling, to the tail.
      g.fillStyle = dead ? "#2c2a22" : "#1d221a";
      g.beginPath();
      for (let i = 5; i < n; i++) {
        const p = pts[i];
        const r = this.welsWidth(p.f);
        const rip = 2 + Math.sin(w.wave * 4 - i) * 1.5;
        g.lineTo(p.x - Math.sin(p.a) * (r * 0.45 + rip) * (dead ? -1 : 1), p.y + Math.cos(p.a) * (r * 0.45 + rip) * (dead ? -1 : 1));
      }
      for (let i = n - 1; i >= 5; i--) g.lineTo(bot[i][0], bot[i][1]);
      g.fill();
      const abyss = w.size === 3;
      g.fillStyle = dead ? "#5a5648" : abyss ? "#161c28" : "#2b3326";
      g.beginPath();
      g.moveTo(top[0][0], top[0][1]);
      for (const p of top) g.lineTo(p[0], p[1]);
      for (let i = bot.length - 1; i >= 0; i--) g.lineTo(bot[i][0], bot[i][1]);
      g.closePath();
      g.fill();
      // The belly, paler, along the underside.
      g.strokeStyle = dead ? "#a9a48c" : "#5b5f48";
      g.lineWidth = 1;
      g.beginPath();
      bot.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
      g.stroke();
      // Its fins: the pectorals, paddling; the tail, a long ripple; and a wet sheen down its back.
      const fin = (i: number, side: number, len: number, ph: number) => {
        const p = pts[i];
        const r = this.welsWidth(p.f) * 0.5;
        const ox = -Math.sin(p.a) * side * r;
        const oy = Math.cos(p.a) * side * r;
        const sw = Math.sin(this.t * 4 + ph) * 0.5;
        const a = p.a + Math.PI + side * (1.1 + sw);
        g.beginPath();
        g.moveTo(p.x + ox, p.y + oy);
        g.lineTo(p.x + ox + Math.cos(a) * len, p.y + oy + Math.sin(a) * len);
        g.lineTo(p.x + ox + Math.cos(p.a + Math.PI) * len * 0.6, p.y + oy + Math.sin(p.a + Math.PI) * len * 0.6);
        g.fill();
      };
      const sc = w.len / 128;
      g.fillStyle = dead ? "#3a3830" : "#1f261c";
      const pec = Math.round(n * 0.13);
      fin(pec, 1, 9 * sc, 0);
      fin(pec, -1, 9 * sc, 2);
      const tl = pts[n - 1];
      const tw = Math.sin(w.wave * 2.4) * 5 * sc;
      g.beginPath();
      g.moveTo(pts[n - 3].x, pts[n - 3].y);
      g.lineTo(tl.x - Math.cos(tl.a) * 8 * sc - Math.sin(tl.a) * (6 * sc + tw), tl.y - Math.sin(tl.a) * 8 * sc + Math.cos(tl.a) * (6 * sc + tw));
      g.lineTo(tl.x - Math.cos(tl.a) * 8 * sc + Math.sin(tl.a) * (6 * sc - tw), tl.y - Math.sin(tl.a) * 8 * sc - Math.cos(tl.a) * (6 * sc - tw));
      g.fill();
      if (!dead) {
        g.strokeStyle = "rgba(150,170,130,0.28)";
        g.beginPath();
        top.slice(1, n - 3).forEach((p, i) => (i ? g.lineTo(p[0], p[1] + 1) : g.moveTo(p[0], p[1] + 1)));
        g.stroke();
        // Its gill, a dark curve behind the head.
        const gp = pts[Math.round(n * 0.1)];
        g.strokeStyle = "#0b0e0a";
        g.beginPath();
        g.arc(gp.x, gp.y, this.welsWidth(gp.f) * 0.32, gp.a - 1.2, gp.a + 1.2);
        g.stroke();
      }
      // A crest of spines down its back, bony and hooked; on the Abyssal, plates of armour and pale bands round it.
      if (!dead) {
        g.fillStyle = abyss ? "#0a0e16" : "#121710";
        const every = abyss ? 1 : 2;
        for (let i = 2; i < n - 4; i += every) {
          const p = pts[i];
          const r = this.welsWidth(p.f);
          const pnx = -Math.sin(p.a);
          const pny = Math.cos(p.a);
          const bx = p.x - pnx * r * 0.52;
          const by = p.y - pny * r * 0.52;
          const hgt = r * (abyss ? 0.55 : 0.4) * (1 - p.f * 0.6) * (0.8 + 0.2 * Math.sin(i * 1.7));
          const back = r * 0.35;
          g.beginPath();
          g.moveTo(bx + Math.cos(p.a) * back * 0.5, by + Math.sin(p.a) * back * 0.5);
          g.lineTo(bx - pnx * hgt - Math.cos(p.a) * back * 0.7, by - pny * hgt - Math.sin(p.a) * back * 0.7);
          g.lineTo(bx - Math.cos(p.a) * back * 0.6, by - Math.sin(p.a) * back * 0.6);
          g.fill();
        }
        if (abyss) {
          g.strokeStyle = "rgba(150,170,200,0.12)";
          for (let i = 3; i < n - 3; i += 3) {
            const p = pts[i];
            const r = this.welsWidth(p.f);
            g.lineWidth = Math.max(1, r * 0.12);
            g.beginPath();
            g.moveTo(top[i][0], top[i][1]);
            g.lineTo(bot[i][0], bot[i][1]);
            g.stroke();
          }
          // Old scars across its head and flank.
          g.strokeStyle = "rgba(190,200,210,0.35)";
          g.lineWidth = 1;
          for (const [i, a, l] of [[2, 0.7, 0.6], [4, -0.5, 0.8], [9, 0.4, 0.7]] as const) {
            const p = pts[Math.min(n - 1, i)];
            const r = this.welsWidth(p.f);
            g.beginPath();
            g.moveTo(p.x - Math.cos(p.a + a) * r * l * 0.5, p.y - Math.sin(p.a + a) * r * l * 0.5);
            g.lineTo(p.x + Math.cos(p.a + a) * r * l * 0.5, p.y + Math.sin(p.a + a) * r * l * 0.5);
            g.stroke();
          }
        }
      }
      // Its scales: rows of them down the whole length, each a little crescent turned to the tail;
      // a sheen running down them as it bends, so you see it slither.
      if (!dead) {
        g.lineWidth = 1;
        for (let i = 2; i < n - 2; i++) {
          const p = pts[i];
          const r = this.welsWidth(p.f);
          if (r < 2.5) continue;
          const pnx = -Math.sin(p.a);
          const pny = Math.cos(p.a);
          const glint = Math.max(0, Math.sin(w.wave * 1.6 - i * 0.45));
          const rows = r > 9 ? 3 : r > 5 ? 2 : 1;
          for (let k = -rows; k <= rows; k++) {
            const off = (k + (i % 2 ? 0.5 : 0)) * (r * 0.42) / rows;
            if (Math.abs(off) > r * 0.45) continue;
            const sx = p.x + pnx * off;
            const sy = p.y + pny * off;
            const lit = glint * glint * (k < 0 ? 0.55 : 0.25);
            g.strokeStyle = `rgba(${Math.round(70 + 90 * lit)},${Math.round(88 + 90 * lit)},${Math.round(64 + 70 * lit)},${0.32 + lit})`;
            g.beginPath();
            g.arc(sx, sy, Math.max(1.2, r * 0.17), p.a + Math.PI - 1.1, p.a + Math.PI + 1.1);
            g.stroke();
          }
        }
      }
      // The harpoons still in it, their lines trailing off behind.
      for (const st of w.stuck) {
        const p = pts[Math.min(n - 1, st.i)];
        const r = this.welsWidth(p.f);
        const pnx = -Math.sin(p.a);
        const pny = Math.cos(p.a);
        const bx = p.x + pnx * st.side * r * 0.3;
        const by = p.y + pny * st.side * r * 0.3;
        const a = p.a + Math.PI / 2 * st.side + st.a;
        g.strokeStyle = "#b8c0c8";
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(bx, by);
        g.lineTo(bx + Math.cos(a) * 11, by + Math.sin(a) * 11);
        g.stroke();
        g.fillStyle = "#e4e8ee";
        g.fillRect(Math.round(bx + Math.cos(a) * 11) - 1, Math.round(by + Math.sin(a) * 11) - 1, 2, 2);
        g.strokeStyle = "rgba(220,215,190,0.45)";
        g.beginPath();
        g.moveTo(bx + Math.cos(a) * 11, by + Math.sin(a) * 11);
        g.quadraticCurveTo(bx + Math.cos(a) * 18 - Math.cos(p.a) * 10, by + Math.sin(a) * 18 - Math.sin(p.a) * 10 + 6, bx + Math.cos(a) * 14 - Math.cos(p.a) * 26, by + Math.sin(a) * 14 - Math.sin(p.a) * 26 + 10 + Math.sin(this.t * 2 + st.i) * 3);
        g.stroke();
        g.fillStyle = "rgba(120,10,14,0.85)";
        g.fillRect(Math.round(bx) - 1, Math.round(by) - 1, 3, 2);
      }
      // Mottling down its back.
      g.fillStyle = "#151912";
      for (let i = 1; i < n - 2; i += 1) {
        const p = pts[i];
        if ((i * 7) % 3 === 0) g.fillRect(Math.round(p.x - Math.sin(p.a) * -2), Math.round(p.y - Math.cos(p.a) * 2), 2, 2);
      }
      // The mouth: a wide, flat gape, opening.
      const mw = this.welsWidth(0) * 0.5;
      const fx = head.x + Math.cos(ha) * 4;
      const fy = head.y + Math.sin(ha) * 4;
      if (w.mouth > 0.05) this.drawJaws(g, fx, fy, ha, nx, ny, mw, w.mouth, false);
      if (abyss && !dead) {
        g.fillStyle = "rgba(40,50,70,0.85)";
        for (let k = 0; k < 6; k++) {
          const p = pts[2];
          const r = this.welsWidth(p.f);
          const a = p.a + Math.PI + (k - 2.5) * 0.45 + Math.sin(this.t * 2 + k) * 0.12;
          const l = r * (0.9 + 0.3 * Math.sin(k * 2.1));
          g.beginPath();
          g.moveTo(p.x + Math.cos(a + 1.4) * r * 0.3, p.y + Math.sin(a + 1.4) * r * 0.3);
          g.lineTo(p.x + Math.cos(a) * l, p.y + Math.sin(a) * l);
          g.lineTo(p.x + Math.cos(a - 1.4) * r * 0.3, p.y + Math.sin(a - 1.4) * r * 0.3);
          g.fill();
        }
      }
      // Its barbels: two long whiskers from the top of the mouth, feeling about; four short underneath.
      g.strokeStyle = abyss ? "rgba(0,0,0,0)" : "#3a3f30";
      g.lineWidth = 1;
      const len = (w.len / 128) * 26;
      for (const side of [-1, 1]) {
        const bx = fx - nx * side * mw * 0.6;
        const by = fy - ny * side * mw * 0.6;
        const sway = Math.sin(this.t * 1.7 + side) * 0.5 + (dead ? 0.8 : 0);
        const a1 = ha + side * (0.9 + sway * 0.3);
        const a2 = ha + side * (1.6 + Math.sin(this.t * 2.3 + side * 2) * 0.6);
        g.beginPath();
        g.moveTo(bx, by);
        g.quadraticCurveTo(bx + Math.cos(a1) * len * 0.6, by + Math.sin(a1) * len * 0.6, bx + Math.cos(a2) * len, by + Math.sin(a2) * len + 4);
        g.stroke();
        for (const k of [0.3, 0.6]) {
          const a = ha + side * (1.9 + k + Math.sin(this.t * 3 + k * 5) * 0.2);
          g.beginPath();
          g.moveTo(fx + nx * side * mw * k, fy + ny * side * mw * k);
          g.lineTo(fx + nx * side * mw * k + Math.cos(a) * 6, fy + ny * side * mw * k + Math.sin(a) * 6 + 2);
          g.stroke();
        }
      }
      g.restore();
      // Only as much as has come out, head first, its edge soft; and that through the murk, dim as it's seen.
      const tail = pts[pts.length - 1];
      const mask = g.createLinearGradient(head.x, head.y, tail.x, tail.y);
      const rv = dead ? 1 : clamp(Math.max(w.reveal, this.flash), 0, 1);
      mask.addColorStop(0, "rgba(0,0,0,1)");
      mask.addColorStop(clamp(rv * 0.85, 0, 0.99), `rgba(0,0,0,${0.85})`);
      mask.addColorStop(clamp(rv * 0.85 + 0.25, 0.01, 1), "rgba(0,0,0,0)");
      g.globalCompositeOperation = "destination-in";
      g.fillStyle = mask;
      g.fillRect(0, 0, this.VW, VH);
      // (The water between: the further off it is, the more it's lost in it, its shape only.)
      const far = dead ? 0 : smooth(45, this.sight() * 1.9, Math.hypot(w.x - this.x, w.y - this.y));
      if (far > 0.02) {
        g.globalCompositeOperation = "source-atop";
        g.fillStyle = rgb(this.daylight(waterAt(Math.min(1, this.depth(w.y) * this.pondDark + 0.1)), this.depth(w.y)), 0.85 * far * (1 - this.flash * 0.8));
        g.fillRect(0, 0, this.VW, VH);
      }
      g.globalCompositeOperation = "source-over";
      out.save();
      out.globalAlpha = Math.max(clamp(w.seen, 0, 1) * (dead ? 1 : 0.35 + 0.65 * rv), w.state === "away" ? 0 : this.flash * 0.9);
      out.drawImage(this.welsLayer, 0, 0);
      this.welsDrawn = true;
      out.restore();
      return;
    }
    // Over the dark: its eyes, small and pale, glowing as they look at you.
    // Through the dark: the shape of it, only just, a deeper black moving in the black; lit a little round the head by its own eyes.
    if (this.welsDrawn && !dead) {
      const rv = clamp(w.reveal, 0, 1);
      g.save();
      const angry = w.state === "windup" || w.state === "lunge" || w.state === "feint";
      // (Lightning: for an instant, all of it, black against the flash.)
      g.globalAlpha = Math.max(clamp(w.seen, 0, 1) * rv * (angry ? 0.8 : 0.28 + 0.12 * w.size), w.state === "away" ? 0 : this.flash * 0.85);
      g.drawImage(this.welsLayer, 0, 0);
      g.globalCompositeOperation = "lighter";
      const [hr, hg, hb] = WELS_SIZES[w.size].halo;
      const rim = g.createRadialGradient(head.x, head.y, 0, head.x, head.y, w.len * 0.35);
      rim.addColorStop(0, `rgba(${hr},${hg},${hb},${(angry ? 0.32 : 0.1) * w.eyes})`);
      rim.addColorStop(1, `rgba(${hr},${hg},${hb},0)`);
      g.globalAlpha = 1;
      g.fillStyle = rim;
      g.fillRect(head.x - w.len * 0.35, head.y - w.len * 0.35, w.len * 0.7, w.len * 0.7);
      g.restore();
    }
    this.welsDrawn = false;
    // Coming for you: its gape and its teeth, white in the dark.
    if (!dead && w.mouth > 0.12) {
      const mw = this.welsWidth(0) * 0.5;
      this.drawJaws(g, head.x + Math.cos(ha) * 4, head.y + Math.sin(ha) * 4, ha, nx, ny, mw, w.mouth, true);
    }
    if (dead || w.eyes < 0.03) return;
    const er = this.welsWidth(0) * 0.17;
    const ex = head.x - Math.cos(ha) * 3;
    const ey = head.y - Math.sin(ha) * 3;
    const big = WELS_SIZES[w.size];
    const rg = clamp(w.rage * 1.5, 0, 1);
    const [hr, hg, hb] = mixRgb([...big.halo], [255, 0, 0], rg);
    const [er0, eg0, eb0] = mixRgb([...big.eye], [255, 30, 20], rg);
    const px = w.size >= 2 ? 2 : w.len > 140 ? 2 : 1;
    for (const side of [-1, 1]) {
      const x = Math.round(ex + nx * side * er);
      const y = Math.round(ey + ny * side * er - 1);
      const a = clamp(w.eyes, 0, 1) * (w.state === "windup" ? 0.85 + 0.15 * Math.sin(this.t * 30) : 1);
      const hr2 = (3 + a * 3) * (1 + w.size * 0.6);
      const halo = g.createRadialGradient(x + 0.5, y + 0.5, 0, x + 0.5, y + 0.5, hr2);
      halo.addColorStop(0, `rgba(${hr},${hg},${hb},${(0.22 + w.size * 0.08) * a})`);
      halo.addColorStop(1, `rgba(${hr},${hg},${hb},0)`);
      g.fillStyle = halo;
      g.fillRect(x - hr2, y - hr2, hr2 * 2 + 1, hr2 * 2 + 1);
      // Coming for you: the eyes swell and burn, a black slit down each, a ridge of brow hunched over them.
      const mad = w.state === "windup" || w.state === "lunge" || w.state === "feint" ? 1 : 0;
      const ep = px + mad * 2;
      g.fillStyle = `rgba(${er0},${eg0},${eb0},${a})`;
      g.fillRect(x - mad, y - mad, ep, (w.size >= 2 ? 2 : 1) + mad * 2);
      if (mad) {
        g.fillStyle = `rgba(10,0,0,${a})`;
        g.fillRect(x - mad + Math.floor(ep / 2), y - mad, 1, (w.size >= 2 ? 2 : 1) + mad * 2);
        g.strokeStyle = `rgba(${hr},${hg},${hb},${0.8 * a})`;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x - 3 - Math.cos(ha) * 3, y - 3 + side * 0);
        g.lineTo(x + 3 + Math.cos(ha) * 1, y - 1);
        g.stroke();
      } else if (w.size >= 2 && a > 0.5) {
        // (The red one's: a pale-hot pupil in each.)
        g.fillStyle = `rgba(255,220,200,${a})`;
        g.fillRect(x + (side > 0 ? 1 : 0), y, 1, 1);
      }
    }
  }

  /**
   * Its jaws, open `open` (0–1) at (fx, fy), facing `ha`: a gaping mouth,
   * red-dark inside, the upper and lower jaws lined with needle teeth.
   * (`lit`: drawn over the dark, its teeth and throat catching what light there is.)
   */
  private drawJaws(g: CanvasRenderingContext2D, fx: number, fy: number, ha: number, nx: number, ny: number, mw: number, open: number, lit: boolean) {
    // A round maw, opening like a funnel toward you: a thick lip, rings of hooked teeth
    // one inside the next all pointing in (turning slowly, each ring against the last), a throat going black.
    const ax = Math.cos(ha);
    const ay = Math.sin(ha);
    const R = mw * (0.4 + open * 1.15);
    const ox = fx + ax * mw * (0.15 + open * 0.35);
    const oy = fy + ay * mw * (0.15 + open * 0.35);
    // (A point on the maw's rim at angle th, `k` of the way out: seen side on, squashed along the way it faces.)
    const at = (th: number, k: number): [number, number] => [ox + ax * Math.cos(th) * R * k * 0.5 + nx * Math.sin(th) * R * k, oy + ay * Math.cos(th) * R * k * 0.5 + ny * Math.sin(th) * R * k];
    const ring = (k: number) => {
      g.beginPath();
      for (let i = 0; i <= 32; i++) {
        const [x, y] = at((i / 32) * Math.PI * 2, k);
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.closePath();
    };
    g.save();
    if (lit) g.globalAlpha = Math.min(1, open * 1.2);
    // The lip: thick, wet, dark flesh round it.
    ring(1.12);
    g.fillStyle = lit ? "rgba(60,30,30,0.9)" : "#221512";
    g.fill();
    // The inside: raw red, going to black down the throat.
    ring(1);
    const th = g.createRadialGradient(ox, oy, 0, ox, oy, R);
    th.addColorStop(0, lit ? "rgba(0,0,0,1)" : "#000");
    th.addColorStop(0.35, lit ? "rgba(40,0,4,0.95)" : "#1a0203");
    th.addColorStop(0.75, lit ? "rgba(120,14,18,0.9)" : "#4a0909");
    th.addColorStop(1, lit ? "rgba(170,40,40,0.9)" : "#6a1414");
    g.fillStyle = th;
    g.fill();
    // Ridges of gum, ring by ring.
    g.strokeStyle = lit ? "rgba(200,50,50,0.55)" : "rgba(120,20,20,0.8)";
    g.lineWidth = 1;
    for (const k of [0.82, 0.6, 0.4]) {
      ring(k);
      g.stroke();
    }
    // The teeth: three rings, hooked in toward the throat, turning; the outer long, the inner small and many.
    const rings: [number, number, number, number][] = [
      [0.95, 14, 0.34, 1],
      [0.72, 12, 0.26, -1],
      [0.5, 10, 0.2, 1],
      [0.32, 8, 0.14, -1],
    ];
    rings.forEach(([k, count, len, dir], ri) => {
      const spin = this.t * 0.6 * dir * (0.3 + open);
      g.fillStyle = lit ? (ri === 0 ? "rgba(255,252,238,1)" : "rgba(235,225,205,0.95)") : ri === 0 ? "#f2eedc" : "#cfc7b0";
      for (let i = 0; i < count; i++) {
        const h = Math.abs(Math.sin(i * 12.9898 + ri * 78.233) * 43758.5453) % 1;
        if (h < 0.1) continue;
        const a0 = (i / count) * Math.PI * 2 + spin;
        const half = (Math.PI / count) * 0.55;
        const [b1x, b1y] = at(a0 - half, k);
        const [b2x, b2y] = at(a0 + half, k);
        // (Toward the middle, hooked a little round.)
        const [tx, ty] = at(a0 + half * 0.8 * dir, Math.max(0, k - len * (0.75 + h * 0.6) * (0.5 + open * 0.5)));
        g.beginPath();
        g.moveTo(b1x, b1y);
        g.lineTo(b2x, b2y);
        g.lineTo(tx, ty);
        g.closePath();
        g.fill();
      }
    });
    // Strings of slime across the gape.
    if (open > 0.35) {
      g.strokeStyle = lit ? `rgba(210,220,200,${0.35 * open})` : `rgba(160,170,150,${0.45 * open})`;
      g.lineWidth = 1;
      for (const [a1, a2] of [[0.6, 3.4], [1.4, 4.6], [2.2, 5.5]]) {
        const [x1, y1] = at(a1 + this.t * 0.2, 0.9);
        const [x2, y2] = at(a2 + this.t * 0.2, 0.9);
        g.beginPath();
        g.moveTo(x1, y1);
        g.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + R * 0.25, x2, y2);
        g.stroke();
      }
    }
    g.restore();
  }

  private drawShot(g: CanvasRenderingContext2D, cx: number, cy: number) {
    const sh = this.shot;
    if (!sh) return;
    // The line, back to the gun; the spear, pointing the way it flies (or back along the line).
    const gr = this.grapple;
    const gx = this.x - cx + this.facing * 8;
    const gy = this.y - cy;
    if (gr) {
      // Taut: straight, bright, humming (a shiver down it), the water streaming past you.
      const mx = (gx + sh.x - cx) / 2;
      const my = (gy + sh.y - cy) / 2;
      const a = Math.atan2(sh.y - cy - gy, sh.x - cx - gx);
      const hum = Math.sin(this.t * 70) * 0.8;
      g.strokeStyle = "rgba(245,245,230,0.95)";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(gx, gy);
      g.lineTo(mx - Math.sin(a) * hum, my + Math.cos(a) * hum);
      g.lineTo(sh.x - cx, sh.y - cy);
      g.stroke();
      const sp = Math.hypot(this.vx, this.vy);
      if (sp > 120) {
        const k = Math.min(1, (sp - 120) / 160);
        g.strokeStyle = `rgba(220,245,255,${0.35 * k})`;
        for (let i = 0; i < 5; i++) {
          const o = (i - 2) * 4 + Math.sin(this.t * 30 + i) * 1.5;
          const sx = this.x - cx - (this.vx / sp) * (10 + i * 3) - Math.sin(a) * o;
          const sy = this.y - cy - (this.vy / sp) * (10 + i * 3) + Math.cos(a) * o;
          g.beginPath();
          g.moveTo(sx, sy);
          g.lineTo(sx - (this.vx / sp) * 14 * k, sy - (this.vy / sp) * 14 * k);
          g.stroke();
        }
      }
    } else {
      // Slack: a little sag in it.
      const mx = (gx + sh.x - cx) / 2;
      const my = (gy + sh.y - cy) / 2 + Math.min(10, Math.hypot(sh.x - this.x, sh.y - this.y) * 0.05);
      g.strokeStyle = "rgba(220,220,200,0.6)";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(gx, gy);
      g.quadraticCurveTo(mx, my, sh.x - cx, sh.y - cy);
      g.stroke();
    }
    const a = sh.back ? Math.atan2(sh.y - this.y, sh.x - this.x) : Math.atan2(sh.vy, sh.vx);
    g.save();
    g.translate(sh.x - cx, sh.y - cy);
    g.rotate(a);
    g.fillStyle = "#c8ccd4";
    g.fillRect(-12, 0, 12, 1);
    g.fillStyle = "#eef0f4";
    g.beginPath();
    g.moveTo(0, -2);
    g.lineTo(4, 0.5);
    g.lineTo(0, 3);
    g.fill();
    g.restore();
  }

  private drawDiver(g: CanvasRenderingContext2D, cx: number, cy: number) {
    const s = this.setup!;
    const x = this.x - cx;
    const y = this.y - cy;
    // You, as you are (on your front, head first, face down), in the kit: the picture laid along the way you swim.
    const k = Math.sin(this.kick * 2);
    const moving = Math.hypot(this.vx, this.vy) > 8;
    const art = this.diverArt[moving ? (k > 0 ? 1 : 2) : 0];
    g.save();
    g.translate(Math.round(x), Math.round(y));
    g.scale(this.facing, 1);
    g.rotate(this.tilt + Math.PI / 2);
    if (this.hurt > 0 && Math.floor(this.t * 20) % 2 === 0) g.globalAlpha = 0.6;
    // (Its own frame: head up at -y, feet down at +y, front at +x: centred on the middle of the body.)
    const ox = -12;
    const oy = -19;
    // Flippers (by tier) on the feet, kicking.
    if (s.flippers >= 0) {
      const fin = ["#1c1c22", "#2a5bd0", "#ff7a1a"][s.flippers];
      const rib = ["#3a3a44", "#7aa8ff", "#ffd27a"][s.flippers];
      const len = 8 + s.flippers * 2;
      const hurt = this.injury;
      for (const [fx0, ph, bad] of [[ox + 6, k, false], [ox + 13, -k, true]] as const) {
        // (Hurt: the bad leg trails, barely kicking, hanging off to one side.)
        const kickAmt = bad ? 1 - hurt * 0.85 : 1;
        const sway = Math.round(ph * 2 * kickAmt + (bad ? hurt * 2 : 0));
        g.save();
        if (bad && hurt > 0.05) {
          g.translate(fx0 + 2, oy + 31);
          g.rotate(hurt * 0.35);
          g.translate(-(fx0 + 2), -(oy + 31));
        }
        g.fillStyle = fin;
        g.fillRect(fx0 + sway, oy + 31, 5, len);
        g.fillStyle = rib;
        g.fillRect(fx0 + 2 + sway, oy + 32, 1, len - 2);
        g.restore();
      }
    }
    if (art) g.drawImage(art, ox, oy);
    // The harpoon gun, in your hands out in front of you (pointing the way you swim).
    if (s.harpoon >= 0) {
      g.fillStyle = ["#7a7f8a", "#4a5060", "#c0c6d2"][s.harpoon];
      g.fillRect(ox + 19, oy + 4, 3, 14);
      g.fillStyle = "#2a2d34";
      g.fillRect(ox + 21, oy + 14, 2, 3);
      if (!this.shot) {
        g.fillStyle = "#d8dce4";
        g.fillRect(ox + 20, oy - 4, 1, 8);
        g.fillStyle = "#ffffff";
        g.fillRect(ox + 20, oy - 5, 1, 1);
      }
    }
    g.restore();
  }

  private drawBits(g: CanvasRenderingContext2D, cx: number, cy: number) {
    for (const m of this.motes) {
      const x = Math.round(m.x - cx);
      const y = Math.round(m.y - cy);
      const d = this.depth(m.y);
      g.fillStyle = `rgba(${d > 0.5 ? "150,160,130" : "210,230,210"},${0.25 + Math.min(1, m.life) * 0.2})`;
      g.fillRect(x, y, m.size, m.size);
    }
    for (const b of this.bubbles) {
      const x = b.x - cx;
      const y = b.y - cy;
      if (x < -4 || x > this.VW + 4 || y < -4 || y > VH + 4) continue;
      g.strokeStyle = "rgba(220,250,255,0.7)";
      g.lineWidth = 1;
      g.beginPath();
      g.arc(Math.round(x) + 0.5, Math.round(y) + 0.5, b.r, 0, Math.PI * 2);
      g.stroke();
    }
    for (const p of this.puffs) {
      const k = p.life / p.max;
      g.fillStyle = rgb(p.color, 0.35 * k);
      g.beginPath();
      g.arc(p.x - cx, p.y - cy, p.r, 0, Math.PI * 2);
      g.fill();
    }
  }

  /** The dark, closing in with depth; your lamp cutting a cone out of it, a little light round you. */
  private drawDark(g: CanvasRenderingContext2D, cx: number, cy: number, youD: number) {
    const night = this.setup?.dark ?? 0;
    // (Lightning: for an instant the dark's lifted, less the deeper you are.)
    const amount = Math.max(smooth(0.08, 0.72, youD) * 0.995, night * 0.8, this.gloomK * 0.995) * (1 - this.flash * (0.9 - youD * 0.45));
    if (amount < 0.02) return;
    const d = this.dctx;
    const VW = this.VW;
    d.globalCompositeOperation = "source-over";
    d.clearRect(0, 0, VW, VH);
    d.fillStyle = `rgba(1,5,5,${amount})`;
    d.fillRect(0, 0, VW, VH);
    d.globalCompositeOperation = "destination-out";
    const x = this.x - cx;
    const y = this.y - cy;
    const sight = this.sight();
    const lamp = this.lamp * (1 - this.gloomK * 0.88) * (this.lampOn ? 1 : 0);
    const round = d.createRadialGradient(x, y, 4, x, y, sight * lerp(0.3, 0.75, lamp));
    round.addColorStop(0, "rgba(0,0,0,1)");
    round.addColorStop(0.5, "rgba(0,0,0,0.75)");
    round.addColorStop(1, "rgba(0,0,0,0)");
    d.fillStyle = round;
    d.fillRect(0, 0, VW, VH);
    // The lamp, where you're looking.
    const a = this.mouse.on ? Math.atan2(this.aim().y - this.y, this.aim().x - this.x) : this.facing > 0 ? this.tilt : Math.PI - this.tilt;
    const reach = sight * 2.1;
    const spread = 0.42 + 0.04 * Math.sin(this.t * 3);
    const cone = d.createRadialGradient(x, y, 6, x, y, reach);
    cone.addColorStop(0, `rgba(0,0,0,${0.95 * lamp})`);
    cone.addColorStop(0.6, `rgba(0,0,0,${0.55 * lamp})`);
    cone.addColorStop(1, "rgba(0,0,0,0)");
    d.fillStyle = cone;
    d.beginPath();
    d.moveTo(x, y);
    d.arc(x, y, reach, a - spread, a + spread);
    d.closePath();
    d.fill();
    // The others' lamps, round them.
    for (const o of this.others.values()) {
      const ox = o.x - cx;
      const oy = o.y - cy;
      const r = d.createRadialGradient(ox, oy, 2, ox, oy, 46);
      r.addColorStop(0, `rgba(0,0,0,${0.85 * (1 - this.gloomK * 0.9)})`);
      r.addColorStop(1, "rgba(0,0,0,0)");
      d.fillStyle = r;
      d.fillRect(ox - 46, oy - 46, 92, 92);
    }
    // Round each light down there, the dark's lifted.
    for (const l of this.lights()) {
      const lx = l.x - cx;
      const ly = l.y - cy;
      const r = d.createRadialGradient(lx, ly, 0, lx, ly, l.r * 1.4);
      const gk = 1 - this.gloomK * 0.9;
      r.addColorStop(0, `rgba(0,0,0,${(l.r > 40 ? 0.95 : 0.7) * Math.min(1, l.a) * gk})`);
      r.addColorStop(0.5, `rgba(0,0,0,${(l.r > 40 ? 0.6 : 0.3) * Math.min(1, l.a) * gk})`);
      r.addColorStop(1, "rgba(0,0,0,0)");
      d.fillStyle = r;
      d.fillRect(lx - l.r * 1.4, ly - l.r * 1.4, l.r * 2.8, l.r * 2.8);
    }
    // (A faint glow off the junk's glints, down in the dark: where to look.)
    for (const j of this.junk) {
      if (j.got || j.taken) continue;
      const jx = j.x - cx;
      const jy = j.y - cy;
      if (jx < -20 || jx > VW + 20 || jy < -20 || jy > VH + 20) continue;
      const pulse = 0.5 + 0.5 * Math.sin(this.t * 2 + j.index);
      const r = d.createRadialGradient(jx, jy - 4, 0, jx, jy - 4, 10 + j.thing.rarity * 2);
      r.addColorStop(0, `rgba(0,0,0,${0.25 + 0.2 * pulse})`);
      r.addColorStop(1, "rgba(0,0,0,0)");
      d.fillStyle = r;
      d.fillRect(jx - 20, jy - 24, 40, 40);
    }
    g.drawImage(this.dark, 0, 0);
    // In the light: a warm tint where the lamp falls.
    g.save();
    g.globalCompositeOperation = "lighter";
    const warm = g.createRadialGradient(x, y, 4, x, y, reach * 0.8);
    warm.addColorStop(0, `rgba(60,55,30,${0.18 * amount})`);
    warm.addColorStop(1, "rgba(60,55,30,0)");
    g.fillStyle = warm;
    g.beginPath();
    g.moveTo(x, y);
    g.arc(x, y, reach * 0.8, a - spread, a + spread);
    g.closePath();
    g.fill();
    g.restore();
  }

  /** `c` (the water's colour at depth `d`) as the light outside has it: dimmed and blued by night, warmed by a low sun near the top. */
  private daylight(c: number[], d: number): number[] {
    const s = this.setup;
    if (!s) return c;
    const h = s.hour;
    const golden = Math.max(0, 1 - Math.min(Math.abs(h - 18.6), Math.abs(h - 6.6)) / 1.6) * (1 - s.dark);
    let out = c;
    if (golden > 0) out = mixRgb(out, [255, 160, 100], golden * 0.4 * (1 - d * 0.8));
    if (s.dark > 0) out = mixRgb(out.map((v) => v * (1 - 0.72 * s.dark)), [10, 18, 48], s.dark * 0.35);
    return out;
  }

  /** The lights down there (world px): the glowing algae's patches, and the anglers' lamps; how bright, how far. */
  private lights(): { x: number; y: number; r: number; a: number; color: readonly number[]; soft?: boolean }[] {
    const out: { x: number; y: number; r: number; a: number; color: readonly number[]; soft?: boolean }[] = [];
    const c = this.camera();
    const glow = GLOW[this.setup?.pond ?? "medium"];
    const night = this.setup?.dark ?? 0;
    for (const w of this.weeds) {
      if (!w.glow || w.x < c.x - 40 || w.x > c.x + this.VW + 40 || w.y < c.y - 40 || w.y > c.y + VH + 40) continue;
      out.push({ x: w.x, y: w.y - 6, r: 16, a: (0.45 + 0.15 * Math.sin(this.t * 1.1 + w.x)) * (1 + night * 0.4), color: glow });
    }
    const ch = this.chest;
    if (ch && !ch.jammed) {
      // The chest's gold, gleaming (open: blazing).
      const k = ch.got ? 1.3 : 0.75 + 0.25 * Math.sin(this.t * 2.2);
      out.push({ x: ch.x, y: ch.y - 14, r: ch.got ? 80 : 58, a: k * 0.8, color: [255, 210, 110], soft: true });
    }
    for (const f of this.flares) {
      const k = Math.min(1, f.life / 2) * (0.85 + 0.15 * Math.sin(this.t * 23 + f.x) * Math.sin(this.t * 9));
      out.push({ x: f.x, y: f.y, r: 100, a: k, color: [255, 80, 55] });
    }
    const wr = this.wreck;
    if (wr) out.push({ x: wr.x + 172, y: wr.y - 74, r: 60, a: 0.75 + 0.2 * Math.sin(this.t * 7) * Math.sin(this.t * 2.3), color: [255, 200, 120] });
    for (const p of this.pockets) if (!p.used) out.push({ x: p.x, y: p.y, r: 30, a: 0.5 + 0.2 * Math.sin(this.t * 2 + p.x), color: [200, 230, 255], soft: true });
    for (const p of this.props) {
      if (p.kind !== "diver") continue;
      const fl = Math.sin(this.t * 13) * Math.sin(this.t * 3.7 + 1) > -0.2 ? 0.7 : 0.05;
      out.push({ x: p.x + 10, y: p.y - 8, r: 40, a: fl, color: [255, 230, 170], soft: true });
    }
    for (const f of this.fish) {
      if (f.got || f.way !== "angler") continue;
      const dir = f.dead > 0 ? 1 : f.vx > 0 ? 1 : -1;
      const flick = f.dead > 0 ? 0 : 0.85 + 0.15 * Math.sin(this.t * 7 + f.index) * Math.sin(this.t * 2.3);
      out.push({ x: f.x + dir * 13, y: f.y - 9 + Math.sin(this.t * 2) * 1.5, r: 120, a: flick, color: [210, 255, 150] });
    }
    return out;
  }

  /** The lights' own glow, over the dark: soft halos, the algae's tips lit, the lamp's bright point. */
  private drawLights(g: CanvasRenderingContext2D, cx: number, cy: number) {
    g.save();
    g.globalCompositeOperation = "lighter";
    // (The gloom fish near: every light but it dies down.)
    g.globalAlpha = 1 - this.gloomK * 0.85;
    for (const l of this.lights()) {
      if (l.a < 0.02) continue;
      const x = l.x - cx;
      const y = l.y - cy;
      const [r0, g0, b0] = l.color;
      const halo = g.createRadialGradient(x, y, 0, x, y, l.r);
      halo.addColorStop(0, `rgba(${r0},${g0},${b0},${(l.soft ? 0.14 : l.r > 40 ? 0.42 : 0.35) * l.a})`);
      halo.addColorStop(0.35, `rgba(${r0},${g0},${b0},${(l.r > 40 ? 0.17 : 0.1) * l.a})`);
      if (l.r > 40) halo.addColorStop(0.7, `rgba(${r0},${g0},${b0},${0.05 * l.a})`);
      halo.addColorStop(1, `rgba(${r0},${g0},${b0},0)`);
      g.fillStyle = halo;
      g.fillRect(x - l.r, y - l.r, l.r * 2, l.r * 2);
      if (l.soft) continue;
      if (l.r > 40) {
        const core = g.createRadialGradient(x, y, 0, x, y, 7);
        core.addColorStop(0, `rgba(255,255,230,${0.9 * l.a})`);
        core.addColorStop(1, `rgba(${r0},${g0},${b0},0)`);
        g.fillStyle = core;
        g.fillRect(x - 7, y - 7, 14, 14);
      }
      g.fillStyle = `rgba(${r0},${g0},${b0},${Math.min(1, l.a * 1.2)})`;
      g.fillRect(Math.round(x), Math.round(y), l.r > 20 ? 2 : 1, l.r > 20 ? 2 : 1);
    }
    // The glowing algae's blade tips, each its own pulse.
    const glow = GLOW[this.setup?.pond ?? "medium"];
    for (const w of this.weeds) {
      if (!w.glow) continue;
      const x0 = w.x - cx;
      const by = w.y - cy;
      if (x0 < -110 || x0 > this.VW + 110 || by < -20 || by > VH + 130) continue;
      for (const b of w.blades) {
        const lean = this.lean(w, b) * 0.8;
        const tx = x0 + b.dx + Math.sin(lean) * b.h;
        const ty = this.bedAt(w.x + b.dx) - cy + 1 - Math.cos(lean) * b.h;
        const a = 0.5 + 0.5 * Math.sin(this.t * 2 + b.ph * 3);
        g.fillStyle = `rgba(${glow[0]},${glow[1]},${glow[2]},${0.55 * a})`;
        g.fillRect(Math.round(tx), Math.round(ty), 1, 1);
      }
    }
    g.restore();
  }

  private drawGlints(g: CanvasRenderingContext2D, cx: number, cy: number) {
    // Each thing on the bottom sparkling now and then, in its rarity's colour.
    for (const j of this.junk) {
      if (j.got || j.taken) continue;
      const x = Math.round(j.x - cx);
      const y = Math.round(j.y - cy) - 5;
      if (x < -10 || x > this.VW + 10 || y < -10 || y > VH + 10) continue;
      const tw = Math.sin(this.t * 3 + j.index * 1.7);
      if (tw < 0.6) continue;
      if (j.hide !== undefined && !j.falling && this.weeds[j.hide].part < 0.45) continue;
      g.fillStyle = RARITY[clamp(j.thing.rarity, 0, 5)];
      g.globalAlpha = (tw - 0.6) * 2.5;
      g.fillRect(x - 1, y, 3, 1);
      g.fillRect(x, y - 1, 1, 3);
      g.globalAlpha = 1;
    }
    // The catfish, killed, glinting where it lies (to be found).
    if (this.welsGotBody) {
      const x = Math.round(this.welsGotBody.x - cx);
      const y = Math.round(this.welsGotBody.y - cy);
      if (Math.sin(this.t * 4) > 0.3) {
        g.fillStyle = RARITY[5];
        g.fillRect(x - 1, y - 8, 3, 1);
        g.fillRect(x, y - 9, 1, 3);
      }
    }
  }
}
