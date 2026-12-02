// Scooby the Scuba Diver: on the shore of the pond, selling scuba gear, and
// every now and then off across it, face down just under the water, his
// snorkel sticking up out of it: his wetsuit and tank a dark shape below the
// surface, his flippers kicking up a little white water behind, a V of a wake
// spreading out, rings round the snorkel, and now and then a puff of spray
// out of it as he breathes out. He wades in at one side and climbs out at the
// other; where he is comes from the wall clock alone, so everyone sees him in
// the same place.

import type { EntityInfo } from "../net/protocol.gen";
import { Sprite, Texture } from "pixi.js";
import { SCUBA_KIT_CODE, TILE, styleFor } from "./art";
import { Avatar } from "./avatars";
import { encodeLook } from "./look";
import { type ZoneMap, nearestWalkable, walkable } from "./map";
import type { TileXY } from "./motion";
import { type Pond, pondsOf } from "./ponds";
import type { Scene } from "./scene";

export const SCOOBY_ID = 0xfffffff3;
const NAME = "Scooby the Scuba Diver 🤿";
/** A blue wetsuit; always in his scuba kit (mask, snorkel, tank: the `scuba_mask` he sells). */
const LOOK = encodeLook({ hue: 150, skin: 1, hair: 3, hat: 0, hatHue: 0, style: 0, accessory: 0, outfit: 3 });
const STYLE = styleFor("accessory", SCUBA_KIT_CODE);

/** His day, in seconds round: on one shore, in, across, out, on the other, in, back, out. */
const STAND = 34;
const WADE = 3;
const SWIM = 26;
const CYCLE = 2 * (STAND + WADE + SWIM + WADE);
/** How big he's drawn in the water (his picture's small: seen from above, under the surface). */
const SIZE = 1.5;

const HELLOS = ["*blub* Oh! Hello up there!", "Fancy a dive? I've got the gear!", "The water's lovely. Mostly."];
const TIPS = [
  "Double-click any pond once you've got a kit. Down you go!",
  "Better kit, more air. More air, more time with the good stuff.",
  "The deeper it gets, the rarer the finds. And the darker.",
  "If you see two little lights in the dark… don't wait to find out.",
  "A harpoon in its head hurts it most. Just saying.",
  "The little pond's safe enough. The big ones… have a resident.",
  "Running low on air? Up. Now. Don't be a hero.",
];

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): Texture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = Texture.from(c);
  t.source.scaleMode = "nearest";
  return t;
}

/** Him from above, face down, facing right: `kick` (0–3) his flippers' stroke. */
function swimmerTexture(kick: number): Texture {
  return canvas(34, 14, (g) => {
    const px = (c: string, x: number, y: number, w = 1, h = 1) => {
      g.fillStyle = c;
      g.fillRect(x, y, w, h);
    };
    const k = [0, 1, 0, -1][kick];
    // Flippers, out behind, one up as the other's down.
    px("#1a2a5a", 1, 3 + k, 6, 3);
    px("#1a2a5a", 1, 8 - k, 6, 3);
    px("#2a4ab0", 2, 4 + k, 4, 1);
    px("#2a4ab0", 2, 9 - k, 4, 1);
    // Legs.
    px("#14161c", 7, 4 + Math.round(k / 2), 6, 2);
    px("#14161c", 7, 8 - Math.round(k / 2), 6, 2);
    // His back, in the wetsuit; the tank on it; a blue stripe.
    px("#14161c", 12, 3, 12, 8);
    px("#e8c33a", 14, 5, 8, 4);
    px("#fff0a0", 14, 5, 8, 1);
    px("#2a6fd6", 12, 3, 12, 1);
    px("#2a6fd6", 12, 10, 12, 1);
    // Arms, along his sides, hands forward.
    px("#14161c", 22, 1, 6, 2);
    px("#14161c", 22, 11, 6, 2);
    px("#c99a7a", 28, 1, 2, 2);
    px("#c99a7a", 28, 11, 2, 2);
    // His head in its hood, the mask strap round the back.
    px("#14161c", 24, 4, 7, 6);
    px("#c94a2a", 24, 6, 7, 1);
  });
}

let made: { swim: Texture[]; snorkel: Texture; ring: Texture; wake: Texture; drop: Texture } | null = null;
function art() {
  if (made) return made;
  made = {
    swim: [0, 1, 2, 3].map(swimmerTexture),
    // The snorkel: an orange tube up out of the water, its black mouth on top.
    snorkel: canvas(4, 12, (g) => {
      g.fillStyle = "#14161c";
      g.fillRect(0, 0, 4, 2);
      g.fillStyle = "#ff8a1a";
      g.fillRect(1, 2, 3, 10);
      g.fillStyle = "#ffc27a";
      g.fillRect(1, 2, 1, 10);
      g.fillStyle = "#c95a0a";
      g.fillRect(3, 2, 1, 10);
    }),
    ring: canvas(20, 8, (g) => {
      g.strokeStyle = "rgba(235,250,255,0.9)";
      g.lineWidth = 1;
      g.beginPath();
      g.ellipse(10, 4, 9, 3, 0, 0, Math.PI * 2);
      g.stroke();
    }),
    // The wake behind him: two lines of white water spreading back from his head.
    wake: canvas(48, 20, (g) => {
      g.strokeStyle = "rgba(235,250,255,0.8)";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(48, 10);
      g.lineTo(0, 1);
      g.moveTo(48, 10);
      g.lineTo(0, 19);
      g.stroke();
    }),
    drop: canvas(2, 2, (g) => {
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, 2, 2);
    }),
  };
  return made;
}

interface Bit {
  s: Sprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  life: number;
  max: number;
}

export class Scooby {
  readonly avatar: Avatar;
  /** The row he swims along, from its west end to its east; the shore at each end. */
  private lane: { y: number; x0: number; x1: number };
  private shore: [TileXY, TileXY];
  private body: Sprite;
  private snorkel: Sprite;
  private wake: Sprite;
  private rings: { s: Sprite; age: number }[] = [];
  private drops: Bit[] = [];
  private nextRing = 0;
  private nextPuff = 0;
  private tip = 0;
  private wasIn = false;
  private last = 0;
  /** Where his snorkel is (world px), while he's swimming. */
  private at: { x: number; y: number } | null = null;

  static on(map: ZoneMap, scene: Scene, labels: HTMLElement): Scooby | null {
    const pond = pondsOf(map, "medium")[0];
    return pond ? new Scooby(map, pond, scene, labels) : null;
  }

  private constructor(
    map: ZoneMap,
    pond: Pond,
    private scene: Scene,
    labels: HTMLElement,
  ) {
    // His lane: the longest straight run of open water across the pond's middle rows.
    let best = { y: pond.y0, x0: pond.x0, x1: pond.x0 };
    for (let y = pond.y0 + 2; y <= pond.y1 - 2; y++) {
      let x = pond.x0;
      while (x <= pond.x1) {
        if (!pond.has(x, y) || !pond.has(x, y - 1) || !pond.has(x, y + 1)) {
          x++;
          continue;
        }
        let e = x;
        while (e + 1 <= pond.x1 && pond.has(e + 1, y) && pond.has(e + 1, y - 1) && pond.has(e + 1, y + 1)) e++;
        if (e - x > best.x1 - best.x0) best = { y, x0: x, x1: e };
        x = e + 1;
      }
    }
    this.lane = best;
    const land = (x: number, dir: number): TileXY => {
      for (let k = 1; k < 6; k++) if (walkable(map, x + dir * k, best.y)) return { x: x + dir * k, y: best.y };
      return nearestWalkable(map, x + dir, best.y, 4) ?? { x: x + dir, y: best.y };
    };
    this.shore = [land(best.x0, -1), land(best.x1, 1)];
    const info: EntityInfo = { id: SCOOBY_ID, name: NAME, look: LOOK, x: this.shore[0].x, y: this.shore[0].y, state: 0, speedX10: 0, t0: 0, sprintIn: 0, path: [], mood: 0, away: false, reading: 0, calling: false, bot: false, style: STYLE, pet: 0, vehicle: 0, tool: 0 };
    this.avatar = new Avatar(info, scene, labels, false, Date.now());
    this.avatar.markNpc();
    const a = art();
    this.body = new Sprite(a.swim[0]);
    this.body.anchor.set(0.5);
    this.body.alpha = 0.8;
    this.body.tint = 0x8fb4c0;
    this.wake = new Sprite(a.wake);
    this.wake.anchor.set(1, 0.5);
    this.wake.alpha = 0.6;
    this.snorkel = new Sprite(a.snorkel);
    this.snorkel.anchor.set(0.5, 1);
    for (const s of [this.body, this.wake]) {
      scene.layOnGround(s);
      scene.skipFx(s);
      scene.sorted.addChild(s);
    }
    scene.skipFx(this.snorkel);
    scene.sorted.addChild(this.snorkel);
  }

  /** Which part of his day it is (`t`: seconds into it): standing, wading, swimming, climbing out; and how far through. */
  private part(t: number): { what: "stand" | "in" | "swim" | "out"; side: 0 | 1; k: number } {
    const half = CYCLE / 2;
    const side = (t < half ? 0 : 1) as 0 | 1;
    let u = t % half;
    if (u < STAND) return { what: "stand", side, k: u / STAND };
    u -= STAND;
    if (u < WADE) return { what: "in", side, k: u / WADE };
    u -= WADE;
    if (u < SWIM) return { what: "swim", side, k: u / SWIM };
    u -= SWIM;
    return { what: "out", side: (1 - side) as 0 | 1, k: u / WADE };
  }

  update(serverNow: number, wallNow: number) {
    const dt = this.last ? Math.min(0.1, (wallNow - this.last) / 1000) : 0;
    this.last = wallNow;
    const t = (Date.now() / 1000) % CYCLE;
    const p = this.part(t);
    const L = this.lane;
    const ly = L.y + 0.5;
    // Swimming from his side to the other (west to east, or back).
    const from = p.side === 0 ? L.x0 + 0.5 : L.x1 + 0.5;
    const to = p.side === 0 ? L.x1 + 0.5 : L.x0 + 0.5;
    const facing = (to > from ? 1 : -1) as 1 | -1;
    const a = art();
    let swimming = false;
    if (p.what === "stand") {
      // On his shore, looking out over the water.
      const s = this.shore[p.side];
      this.avatar.setArena({ x: s.x, y: s.y, facing, frame: null, walking: false, hurt: false });
      this.avatar.setFade(1);
    } else if (p.what === "in") {
      // Wading in, sinking as he goes, then under with a splash.
      const s = this.shore[p.side];
      const x = s.x + (from - 0.5 - s.x) * p.k;
      this.avatar.setArena({ x, y: s.y + (L.y - s.y) * p.k, facing, frame: null, walking: true, hurt: false, lift: -10 * p.k * p.k });
      this.avatar.setFade(1 - smooth(0.5, 1, p.k));
      if (p.k > 0.85 && !this.wasIn) {
        this.wasIn = true;
        this.splash(from * TILE, ly * TILE, 10);
      }
    } else if (p.what === "out") {
      // Up out of the water at the far side, and onto the shore.
      const s = this.shore[p.side];
      // (The end of the lane on his side: he swam here.)
      const end = p.side === 0 ? L.x0 + 0.5 : L.x1 + 0.5;
      const ex = end + (s.x - (end - 0.5)) * p.k - 0.5;
      this.avatar.setArena({ x: ex, y: L.y + (s.y - L.y) * p.k, facing: (s.x > end ? 1 : -1) as 1 | -1, frame: null, walking: true, hurt: false, lift: -10 * (1 - p.k) * (1 - p.k) });
      this.avatar.setFade(smooth(0, 0.5, p.k));
      if (this.wasIn) {
        this.wasIn = false;
        this.splash(end * TILE, ly * TILE, 8);
      }
    } else {
      swimming = true;
      this.wasIn = true;
      // Across, steady, with a gentle wander and bob.
      const x = (from + (to - from) * p.k) * TILE;
      const y = ly * TILE + Math.sin(p.k * Math.PI * 3) * 3;
      const bob = Math.sin(wallNow / 380);
      this.at = { x: x + facing * 15, y: y - 1 };
      // His name rides along over the snorkel (hidden, his standing self).
      this.avatar.setArena({ x: x / TILE - 0.5 + facing * 0.6, y: y / TILE - 1 + 0.2, facing, frame: null, walking: false, hurt: false, hide: true });
      this.avatar.setFade(1);
      const kick = Math.floor(wallNow / 130) % 4;
      this.body.texture = a.swim[kick];
      this.body.position.set(x, y + 3);
      this.body.scale.set(facing * SIZE, SIZE);
      this.body.zIndex = y + 3;
      this.wake.position.set(x + facing * 18, y + 3);
      this.wake.scale.set(facing * SIZE * (0.9 + 0.1 * Math.sin(wallNow / 200)), SIZE * (1 + 0.15 * Math.sin(wallNow / 260)));
      this.wake.zIndex = y + 2;
      this.snorkel.position.set(this.at.x, y + 4 + bob);
      this.snorkel.zIndex = y + 4;
      // Rings spreading from the snorkel, and white water off his flippers.
      this.nextRing -= dt;
      if (this.nextRing <= 0) {
        this.nextRing = 0.55;
        this.ring(this.at.x, y + 4);
      }
      if (Math.random() < dt * 16) this.drop(x - facing * 24, y + 3, -facing * (10 + Math.random() * 20), 0.25);
      // Breathing out: a puff of spray up out of the snorkel.
      this.nextPuff -= dt;
      if (this.nextPuff <= 0) {
        this.nextPuff = 2.6 + Math.random() * 1.2;
        for (let i = 0; i < 6; i++) this.drop(this.at.x, y - 7, (Math.random() - 0.5) * 18, 0.5, 18 + Math.random() * 14);
      }
    }
    for (const s of [this.body, this.wake, this.snorkel]) s.visible = swimming;
    if (!swimming) this.at = null;
    this.stepBits(dt);
    this.avatar.update(serverNow, wallNow);
  }

  private ring(x: number, y: number) {
    let r = this.rings.find((q) => q.age >= 1);
    if (!r) {
      const s = new Sprite(art().ring);
      s.anchor.set(0.5);
      this.scene.layOnGround(s);
      this.scene.skipFx(s);
      this.scene.sorted.addChild(s);
      r = { s, age: 1 };
      this.rings.push(r);
    }
    r.age = 0;
    r.s.position.set(x, y);
    r.s.zIndex = y - 1;
  }

  private drop(x: number, y: number, vx: number, life: number, up = 6) {
    let b = this.drops.find((q) => q.life <= 0);
    if (!b) {
      const s = new Sprite(art().drop);
      s.anchor.set(0.5, 1);
      this.scene.skipFx(s);
      this.scene.sorted.addChild(s);
      b = { s, x, y, vx, vy: 0, z: 0, life: 0, max: 1 };
      this.drops.push(b);
    }
    Object.assign(b, { x, y, vx, vy: up, z: 0, life, max: life });
  }

  /** Water thrown up at (x, y) (world px): someone wading in, or climbing out. */
  splash(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) this.drop(x + (Math.random() - 0.5) * 10, y, (Math.random() - 0.5) * 40, 0.6, 20 + Math.random() * 30);
    this.ring(x, y);
  }

  private stepBits(dt: number) {
    for (const r of this.rings) {
      if (r.age >= 1) {
        r.s.visible = false;
        continue;
      }
      r.age = Math.min(1, r.age + dt / 1.3);
      r.s.visible = true;
      r.s.scale.set(0.4 + r.age * 1.6);
      r.s.alpha = 0.7 * (1 - r.age);
    }
    for (const b of this.drops) {
      if (b.life <= 0) {
        b.s.visible = false;
        continue;
      }
      b.life -= dt;
      b.vy -= 80 * dt;
      b.z = Math.max(0, b.z + b.vy * dt);
      b.x += b.vx * dt;
      b.s.visible = b.life > 0;
      // (Up off the water by `z`: standing at its spot on the water in the tilted views.)
      b.s.position.set(b.x, b.y - b.z);
      b.s.zIndex = b.y + 1;
      b.s.alpha = Math.min(1, b.life / b.max + 0.3);
    }
  }

  /** Whether a tap at tile coordinates (fractional) hits him (on the shore, or his snorkel out in the water). */
  hit(tx: number, ty: number): boolean {
    if (this.at) return Math.hypot(tx - this.at.x / TILE, ty - this.at.y / TILE) < 1.6;
    const p = this.avatar.pos;
    return Math.abs(tx - (p.x + 0.5)) < 0.7 && ty > p.y - 0.4 && ty < p.y + 1.1;
  }

  /** Where to go to talk to him: the shore he's on (or the nearer one, while he's out swimming). */
  meetAt(from: TileXY): TileXY {
    const p = this.part((Date.now() / 1000) % CYCLE);
    if (p.what === "stand") return this.shore[p.side];
    const [a, b] = this.shore;
    return Math.hypot(a.x - from.x, a.y - from.y) < Math.hypot(b.x - from.x, b.y - from.y) ? a : b;
  }

  /** Out in the water just now. */
  get swimming(): boolean {
    return !!this.at;
  }

  hello() {
    this.avatar.say(HELLOS[Math.floor(Math.random() * HELLOS.length)]);
  }

  say(text: string) {
    this.avatar.say(text);
  }

  chat() {
    this.avatar.say(this.swimming ? "*blub blub* (He waves from the water. Meet him on the shore!)" : TIPS[this.tip++ % TIPS.length]);
  }

  destroy() {
    this.avatar.destroy();
    for (const s of [this.body, this.wake, this.snorkel]) s.destroy();
    for (const r of this.rings) r.s.destroy();
    for (const b of this.drops) b.s.destroy();
  }
}

function smooth(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
