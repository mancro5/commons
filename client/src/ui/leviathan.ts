// The Abyssal: what lives at the bottom of the lake. Not a fish: something
// older and much bigger than anything else down there. A body like a
// sea-serpent's, longer than three screens, its flesh dark and half see-through,
// ringed in pale bands, a row of cold lights down each flank; a crown of long
// arms spreading from behind its head, each lit along its length; thin
// feelers trailing from its jaws, their tips glowing; a pale, bony, eyeless-
// looking skull, a cluster of small eyes sunk in it you can hardly make out.
//
// It's seldom close. Mostly it's out in the fog behind everything, far off,
// small with distance and faded nearly to nothing: a slow line of lights going
// by. Then it passes again, nearer. Then nearer still, and it turns its head
// toward you. If it hasn't lost you (stay dark, stay quiet), it comes into the
// water you're in, and circles, its lights just out past your lamp. Then the
// lights go out, all at once, and it comes.
//
// Avoidable, just: in the dark and silent it loses you; a flare in its face
// makes it think again; a vent's column turns it. In a fight it all but can't
// lose: harpoons barely mark it, and when it has you, very few get free.

import * as fx from "../ambient/scubasfx";

/** What it needs to know of the dive, each frame. */
export interface LevHost {
  t: number;
  W: number;
  VW: number;
  VH: number;
  you: { x: number; y: number; vx: number; vy: number };
  cam: { x: number; y: number };
  sight: number;
  noise: number;
  lampOn: boolean;
  holding: boolean;
  playing: boolean;
  flares: { x: number; y: number; life: number }[];
  vents: { x: number; until: number }[];
  deepLine: number;
  maxBed: number;
  bedAt(x: number): number;
  depth(y: number): number;
  /** The water's colour at world y (rgb, 0–255), as you'd see it. */
  water(y: number): number[];
  say(text: string, ms?: number): void;
  shake(k: number): void;
  /** It has you. */
  taken(): void;
  /** How many others are diving close round you (within ~350 px): a group it's warier of. */
  crowd: number;
}

type LevState = "wait" | "far" | "pass" | "near" | "stalk" | "tell" | "strike" | "hold" | "recoil" | "leave" | "dead";

const N = 64;
/** How long it is (world px), nose to the tip of its tail. */
const LEN = 1500;
const SEG = LEN / (N - 1);
const ARMS = 7;
const ARM_N = 16;
/** Hits to its eyes, as it shows them, to drive it off. */
const EYE_HITS = 4;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const turn = (a: number, b: number, max: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + clamp(d, -max, max);
};

/** What the others need of it to show it as it is. */
const LEV_SYNC = ["state", "timer", "x", "y", "z", "zWant", "heading", "v", "aware", "lights", "eyes", "mouth", "spread", "hp", "eyeHits", "goal", "side", "orbit", "aim", "appear", "told"] as const;

interface Geom {
  s: number;
  pts: { x: number; y: number; a: number; r: number; f: number }[];
  arms: { x: number; y: number; r: number }[][];
  whips: { x: number; y: number }[][];
  head: { x: number; y: number; a: number };
}

export class Leviathan {
  state: LevState = "wait";
  timer = 6;
  x = 0;
  y = 0;
  /** How far back in the water it is (0: right here, where you are; 3: far off in the fog). */
  z = 3;
  private zWant = 3;
  heading = 0;
  private v = 0;
  private spine: { x: number; y: number }[] = [];
  /** How much it knows where you are (0–1). */
  aware = 0;
  /** Its lights (down its flanks, along its arms), its eyes, its jaws open, its arms spread. */
  lights = 0.5;
  eyes = 0.05;
  mouth = 0;
  private spread = 0;
  private wave = 0;
  hp = 320;
  readonly max = 320;
  eyeHits = 0;
  private goal = { x: 0, y: 0 };
  private side = 1;
  private orbit = 0;
  private aim = { x: 0, y: 0 };
  /** Fading in as it first comes out of the dark. */
  private appear = 0;
  /** Fading out into the fog, before what comes next (gone a while, or round again from somewhere else). */
  private fadeTo: (() => void) | null = null;
  private nextCall = 4;
  private nextClick = 0;
  private told = { first: false, stalk: false };
  private layer = document.createElement("canvas");
  private g: Geom | null = null;
  private geomAt = -1;

  constructor(private rand: () => number) {}

  get gone(): boolean {
    return this.state === "wait";
  }

  /** In your water, close enough to bite: harpoons can reach it. */
  get here(): boolean {
    return this.z < 0.3 && this.state !== "wait";
  }

  // ---- diving together: one diver's game runs it, the others' follow ----

  /** Where the game that runs it last said it was, and how it looked (eased toward, never snapped to). */
  private to = { x: 0, y: 0, z: 3, heading: 0, lights: 0.5, eyes: 0.05, mouth: 0, spread: 0, appear: 0 };
  /** Dead this long (s): it goes still, rolls belly up, and its colour drains. */
  private deadT = 0;
  /** Dead with its back up (swimming rightward, as it's drawn): it rolls over, belly up. (Leftward, it's already back down.) */
  private rollOver: boolean | null = null;

  /** In the middle of something (coming for someone, fading off): stays with whoever's game runs it. */
  get busy(): boolean {
    return !!this.fadeTo || this.state === "tell" || this.state === "strike" || this.state === "hold";
  }

  /** How it is, for the others. */
  snap(): Record<string, unknown> {
    const o: Record<string, unknown> = {};
    for (const k of LEV_SYNC) o[k] = (this as unknown as Record<string, unknown>)[k];
    return o;
  }

  /** How it is, from the game that runs it (`jump`: right there now; else eased toward). */
  adopt(o: Record<string, unknown>, jump: boolean) {
    const me = this as unknown as Record<string, unknown>;
    const to = this.to as unknown as Record<string, number>;
    const x = Number(o.x);
    const y = Number(o.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    for (const k of LEV_SYNC) {
      if (!(k in o) || k === "x" || k === "y") continue;
      // (How it looks and which way it faces: eased toward, so it never jumps; the rest as it is.)
      if (k in to && !jump) to[k] = Number(o[k]);
      else me[k] = o[k];
    }
    this.to.x = x;
    this.to.y = y;
    if (jump) Object.assign(this.to, { z: this.z, heading: this.heading, lights: this.lights, eyes: this.eyes, mouth: this.mouth, spread: this.spread, appear: this.appear });
    // (Only if it's nowhere near where it should be: there at once. Never on a handover: it'd jump back.)
    if (!this.spine.length || Math.hypot(x - this.x, y - this.y) > 400) {
      this.z = this.to.z;
      this.heading = this.to.heading;
      this.place(x, y, this.heading);
    }
  }

  /** Taken over from another diver's game, part way through: whoever it was going for isn't yours, so it gives that up. */
  takeover(h: LevHost) {
    if (this.state === "hold" || this.state === "strike" || this.state === "tell") this.release(h);
  }

  /** Someone else's game runs it: eased toward where it was last said to be (and on as it was going), its body after. */
  shadow(dt: number, h: LevHost) {
    if (!this.spine.length) return;
    const to = this.to;
    this.lights = lerp(this.lights, to.lights, Math.min(1, dt * 3));
    this.eyes = lerp(this.eyes, to.eyes, Math.min(1, dt * 3));
    this.mouth = lerp(this.mouth, to.mouth, Math.min(1, dt * 4));
    this.spread = lerp(this.spread, to.spread, Math.min(1, dt * 2));
    this.appear = lerp(this.appear, to.appear, Math.min(1, dt * 2));
    // Dead: it sinks here as it does there (each bit of it settling on the bottom).
    if (this.state === "dead") return this.sink(dt, h);
    to.x += Math.cos(to.heading) * this.v * dt;
    to.y += Math.sin(to.heading) * this.v * dt;
    const k = Math.min(1, dt * 5);
    this.x = lerp(this.x, to.x, k);
    this.y = lerp(this.y, to.y, k);
    this.z = lerp(this.z, to.z, Math.min(1, dt * 2));
    this.heading = turn(this.heading, to.heading, dt * 3);
    this.wave += dt * (0.8 + this.v / 220);
    this.follow();
  }

  /** Dead: still, sinking to the bottom, each bit of it settling where it comes to rest. */
  private sink(dt: number, h: LevHost) {
    this.deadT += dt;
    this.v = lerp(this.v, 0, Math.min(1, dt * 2));
    this.y = Math.min(this.y + dt * 42, h.bedAt(this.x) - 20);
    for (const p of this.spine) p.y = Math.min(p.y + dt * 38, h.bedAt(p.x) - 14);
    this.ease(dt, 0, 0, 0.5, 0);
  }

  /** How dead it looks (0 alive … 1 still, belly up, grey), over the first few seconds. */
  private get deadK(): number {
    return this.state === "dead" ? smooth(0, 2.6, this.deadT) : 0;
  }

  /** How close it is to you, felt (0 nowhere … 1 on top of you). */
  closeness(h: LevHost): number {
    if (this.state === "wait" || this.state === "dead" || this.z > 1.4) return 0;
    let d = Infinity;
    for (let i = 0; i < N; i += 4) d = Math.min(d, Math.hypot(this.spine[i].x - h.you.x, this.spine[i].y - h.you.y));
    return clamp(1 - (d - 50) / 520, 0, 1) * clamp(1 - this.z / 1.4, 0, 1);
  }

  /** Its body, as points (for the plankton to light up along it). */
  movers(): { x: number; y: number; r: number }[] {
    if (this.z > 0.4 || this.state === "wait") return [];
    const out: { x: number; y: number; r: number }[] = [];
    for (let i = 0; i < N; i += 3) out.push({ x: this.spine[i].x, y: this.spine[i].y, r: this.width(i / (N - 1)) * 0.6 + 14 });
    return out;
  }

  /** The sonar's ping, or a shot it heard. */
  alert(k: number) {
    this.aware = Math.min(1, this.aware + k);
  }

  private width(f: number): number {
    if (f < 0.03) return lerp(22, 30, f / 0.03);
    if (f < 0.1) return lerp(30, 22, (f - 0.03) / 0.07);
    if (f < 0.4) return lerp(22, 46, (f - 0.1) / 0.3);
    return lerp(46, 5, Math.pow((f - 0.4) / 0.6, 1.1));
  }

  private place(x: number, y: number, heading: number) {
    this.x = x;
    this.y = y;
    this.heading = heading;
    this.spine = Array.from({ length: N }, (_, i) => ({ x: x - Math.cos(heading) * i * SEG, y: y - Math.sin(heading) * i * SEG }));
  }

  /** Off out of sight to one side, `dist` away, at depth `y`, to cross over to the other. */
  private crossing(h: LevHost, dist: number, y: number) {
    this.side = this.rand() < 0.5 ? -1 : 1;
    this.place(h.you.x - this.side * dist, y, this.side > 0 ? 0 : Math.PI);
    this.goal = { x: h.you.x + this.side * (dist + 300), y: y + (this.rand() - 0.5) * 120 };
  }

  // ---- each frame ----

  step(dt: number, h: LevHost) {
    this.timer -= dt;
    this.wave += dt * (0.8 + this.v / 220);
    const R = this.rand;
    const you = h.you;
    const deep = h.depth(you.y) > 0.35;
    // What it makes of you: noise, your lamp; in the dark and silent it loses you.
    const sensed = h.noise + (h.lampOn ? 0.25 : 0) - (h.holding ? 0.15 : 0);
    const near = this.z < 1 ? 1.6 : 0.6;
    // (It doesn't give up easily: dark and silent, it takes it a good while to lose you.)
    this.aware = clamp(this.aware + dt * (Math.max(0, sensed - 0.1) * 0.22 * near - 0.025) - (sensed < 0.15 ? dt * 0.075 : 0), 0, 1);
    let speedWant = 0;
    let turnRate = 0.5;
    let lightsWant = 0.55;
    let eyesWant = 0.06;
    let mouthWant = 0;
    let spreadWant = 0.2;
    const toYou = Math.hypot(you.x - this.x, you.y - this.y);
    switch (this.state) {
      case "wait": {
        // Gone, for now; it'll come again once you're deep.
        if (this.timer <= 0 && deep && h.playing) {
          this.state = "far";
          this.zWant = 2.7;
          this.z = 2.9;
          this.appear = 0;
          this.crossing(h, 1300, lerp(h.deepLine, h.maxBed, 0.3 + R() * 0.5));
          this.timer = 40;
          if (!this.told.first) {
            this.told.first = true;
            window.setTimeout(() => h.say("Something vast is moving out there in the dark…", 3600), 2500);
          }
        }
        return;
      }
      case "far":
      case "pass": {
        // Crossing, slowly, far off (or less far) in the fog: a long line of lights going by.
        speedWant = this.state === "far" ? 75 : 95;
        turnRate = 0.35;
        lightsWant = 0.6;
        if (!this.fadeTo && (Math.abs(this.x - this.goal.x) < 160 || this.timer <= 0)) {
          const next: LevState = this.state === "far" ? (this.aware > 0.15 || R() < 0.6 ? "pass" : "far") : this.aware > 0.3 ? "near" : R() < 0.5 ? "pass" : "far";
          this.state = next;
          this.zWant = next === "far" ? 2.7 : next === "pass" ? 1.4 : 0.55;
          this.timer = next === "near" ? 9 : 40;
          if (next === "near") {
            this.goal = { x: you.x + this.side * 280, y: you.y + 30 };
          } else {
            // (Round again from somewhere else: first it fades off into the fog, never just gone.)
            const y = lerp(h.deepLine, h.maxBed, 0.3 + R() * 0.5);
            const dist = next === "pass" ? 1000 : 1300;
            this.goal = { x: this.x + Math.cos(this.heading) * 800, y: this.y };
            this.fadeTo = () => this.crossing(h, dist, y);
          }
        }
        break;
      }
      case "near": {
        // Close behind the water you're in: it turns its head to you, its arms opening. Looking.
        speedWant = 40;
        turnRate = 0.8;
        spreadWant = 0.7;
        eyesWant = 0.25;
        this.orbit += dt * 0.25;
        this.goal = { x: you.x + Math.cos(this.orbit) * 320, y: you.y + Math.sin(this.orbit * 0.7) * 60 + 40 };
        if (this.timer <= 0) {
          if (this.aware > 0.4) {
            this.state = "stalk";
            this.zWant = 0;
            this.timer = 16 - this.aware * 6;
            if (!this.told.stalk) {
              this.told.stalk = true;
              h.say("It's found you.", 2600);
            }
          } else this.leave(h, "It hasn't seen you… it's turning away.");
        }
        break;
      }
      case "stalk": {
        // In your water: round you, just past your lamp, its lights there in the dark.
        speedWant = 70;
        turnRate = 1;
        spreadWant = 0.5;
        eyesWant = 0.12;
        this.orbit += dt * 0.22 * this.side;
        // (A group of you: it keeps further off, and takes its time; it'd sooner find one alone.)
        if (h.crowd > 0) this.timer += dt * Math.min(0.6, 0.35 * h.crowd);
        const r = Math.max(h.sight * 1.4, 280) * (1 + 0.25 * Math.min(2, h.crowd));
        this.goal = { x: you.x + Math.cos(this.orbit) * r, y: clamp(you.y + Math.sin(this.orbit) * r * 0.35, h.deepLine, h.bedAt(this.x) - 30) };
        this.nextClick -= dt;
        if (this.nextClick <= 0 && toYou < 520) {
          this.nextClick = 1.4 + R() * 2.2;
          fx.levClick(clamp(1 - toYou / 520, 0.2, 1));
        }
        if (this.aware < 0.12) this.leave(h, "It's lost you… for now.");
        else if (this.timer <= 0) this.tell(1.3);
        break;
      }
      case "tell": {
        // The lights go out. The eyes. The jaws open; the arms spread forward; it draws back.
        speedWant = 0;
        turnRate = 2.5;
        lightsWant = 0;
        eyesWant = 1;
        mouthWant = 1;
        spreadWant = 1;
        this.goal = { x: this.x - Math.cos(this.heading) * 60, y: this.y - Math.sin(this.heading) * 60 };
        this.heading = turn(this.heading, Math.atan2(you.y - this.y, you.x - this.x), dt * 3);
        // (A flare in its face: it thinks again.)
        for (const f of h.flares) if (f.life > 1 && Math.hypot(f.x - this.x, f.y - this.y) < 170) return this.recoil(h, "The flare stops it… for a moment.");
        if (this.timer <= 0) {
          this.state = "strike";
          this.timer = 0.8;
          this.aim = { x: you.x + you.vx * 0.5, y: you.y + you.vy * 0.5 };
          this.v = 0;
          fx.roar();
          h.shake(1.4);
        }
        return this.move(dt, h, 0, 2.5, lightsWant, eyesWant, mouthWant, spreadWant);
      }
      case "strike": {
        speedWant = 820;
        turnRate = 4;
        lightsWant = 0;
        eyesWant = 1;
        mouthWant = 1;
        spreadWant = 1;
        this.goal = { x: this.aim.x + (this.aim.x - this.x) * 0.6, y: this.aim.y + (this.aim.y - this.y) * 0.6 };
        // (Not through a vent's column.)
        for (const v of h.vents) if (v.until > 0 && Math.abs(this.x - v.x) < 40) return this.recoil(h, "");
        if (h.playing && toYou < 38) {
          this.state = "hold";
          this.timer = 99;
          h.taken();
          return;
        }
        if (this.timer <= 0) this.recoil(h, "");
        break;
      }
      case "hold": {
        // Its arms round you, its jaws on you.
        speedWant = 0;
        lightsWant = 0.2;
        eyesWant = 1;
        mouthWant = 0.8;
        spreadWant = 1.2;
        this.x = lerp(this.x, you.x - Math.cos(this.heading) * 30, Math.min(1, dt * 8));
        this.y = lerp(this.y, you.y - Math.sin(this.heading) * 30, Math.min(1, dt * 8));
        this.follow();
        this.ease(dt, lightsWant, eyesWant, mouthWant, spreadWant);
        return;
      }
      case "recoil": {
        speedWant = 180;
        turnRate = 1.6;
        lightsWant = 0.4;
        this.goal = { x: this.x + (this.x - you.x), y: this.y + 120 };
        if (this.timer <= 0) this.leave(h, "");
        break;
      }
      case "leave": {
        // Back off into the fog, and gone a while.
        speedWant = 110;
        turnRate = 0.6;
        this.goal = { x: this.x + Math.cos(this.heading) * 600, y: this.y + 60 };
        if (this.z > 1.9 && !this.fadeTo) {
          this.fadeTo = () => {
            this.state = "wait";
            this.timer = 18 + R() * 20;
          };
        }
        break;
      }
      case "dead": {
        this.sink(dt, h);
        return;
      }
    }
    // (Further back than it'll go: not into the shallows, in your water.)
    if (this.z < 0.5) this.goal.y = clamp(this.goal.y, h.deepLine, h.bedAt(this.goal.x) - 30);
    this.move(dt, h, speedWant, turnRate, lightsWant, eyesWant, mouthWant, spreadWant);
    // Its calls, far off.
    this.nextCall -= dt;
    if (this.nextCall <= 0 && this.z > 0.4) {
      this.nextCall = 12 + R() * 14;
      fx.call(3, 0);
    }
  }

  private tell(len: number) {
    this.state = "tell";
    this.timer = len;
    fx.lightsOut();
  }

  private recoil(h: LevHost, msg: string) {
    this.state = "recoil";
    this.timer = 2;
    this.zWant = 0;
    if (msg) h.say(msg, 2000);
  }

  private leave(h: LevHost, msg: string) {
    this.state = "leave";
    this.zWant = 2.9;
    if (msg) h.say(msg, 2400);
  }

  /** It has you no more (you fought free, or a flare burned it): off it goes. */
  release(h: LevHost) {
    this.recoil(h, "");
    this.aware = Math.max(0.3, this.aware - 0.3);
  }

  private move(dt: number, h: LevHost, speedWant: number, turnRate: number, lightsWant: number, eyesWant: number, mouthWant: number, spreadWant: number) {
    this.z = lerp(this.z, this.zWant, Math.min(1, dt * (this.zWant < this.z ? 0.35 : 0.25)));
    if (this.fadeTo) {
      // Slowly lost in the fog.
      this.appear = Math.max(0, this.appear - dt * 0.3);
      if (this.appear <= 0.01) {
        const then = this.fadeTo;
        this.fadeTo = null;
        then();
      }
    } else this.appear = Math.min(1, this.appear + dt * 0.25);
    const want = Math.atan2(this.goal.y - this.y, this.goal.x - this.x);
    this.heading = turn(this.heading, want + Math.sin(h.t * 0.5) * 0.12, dt * turnRate);
    this.v = lerp(this.v, speedWant, Math.min(1, dt * (speedWant > this.v ? 1.8 : 1.2)));
    this.x += Math.cos(this.heading) * this.v * dt;
    this.y += Math.sin(this.heading) * this.v * dt;
    if (this.z < 0.5) this.y = clamp(this.y, h.deepLine * 0.8, h.bedAt(this.x) - 24);
    this.follow();
    this.ease(dt, lightsWant, eyesWant, mouthWant, spreadWant);
  }

  private follow() {
    this.spine[0].x = this.x;
    this.spine[0].y = this.y;
    for (let i = 1; i < N; i++) {
      const a = this.spine[i - 1];
      const b = this.spine[i];
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      b.x = a.x + ((b.x - a.x) / d) * SEG;
      b.y = a.y + ((b.y - a.y) / d) * SEG;
    }
  }

  private ease(dt: number, lights: number, eyes: number, mouth: number, spread: number) {
    // (The lights go out fast; come back slowly.)
    this.lights = lerp(this.lights, lights, Math.min(1, dt * (lights < this.lights ? 6 : 0.8)));
    this.eyes = lerp(this.eyes, eyes, Math.min(1, dt * 3));
    this.mouth = lerp(this.mouth, mouth, Math.min(1, dt * 4));
    this.spread = lerp(this.spread, spread, Math.min(1, dt * 2));
  }

  // ---- harpoons ----

  /** What a harpoon at (x, y) hits of it, if anything: its head, or its body. */
  hitTest(x: number, y: number): "head" | "body" | null {
    if (!this.here || this.state === "dead") return null;
    if (Math.hypot(x - this.x, y - this.y) < 30) return "head";
    for (let i = 2; i < N - 4; i += 2) if (Math.hypot(x - this.spine[i].x, y - this.spine[i].y) < this.width(i / (N - 1)) * 0.55 + 3) return "body";
    return null;
  }

  /** Struck. Its eyes, as it shows them: that counts. Anything else it hardly notices, or it's angered. */
  hit(where: "head" | "body", damage: number, h: LevHost) {
    this.hp -= damage * (where === "head" ? 2 : 0.4);
    this.aware = 1;
    if (this.hp <= 0) {
      this.state = "dead";
      h.say("…it's dead. You killed it.", 4000);
      fx.welsDies();
      return;
    }
    if (where === "head" && this.state === "hold") {
      // (Someone's got their harpoon into its eyes while it has you: it lets go.)
      this.eyeHits++;
      h.shake(0.6);
      fx.thrash();
      if (this.eyeHits >= 2) {
        this.eyeHits = 0;
        h.say("Its eyes! It let go!", 1800);
        this.release(h);
        return;
      }
      h.say("Its eyes! Again!", 1000);
      return;
    }
    if (where === "head" && (this.state === "tell" || this.state === "strike")) {
      this.eyeHits++;
      h.shake(0.8);
      fx.thrash();
      if (this.eyeHits >= EYE_HITS) {
        this.eyeHits = 0;
        this.leave(h, "It recoils… and sinks back into the deep.");
        this.state = "leave";
        return;
      }
      h.say(`Its eyes! (${this.eyeHits}/${EYE_HITS})`, 1200);
      return;
    }
    // (It barely felt that: or it's made it come now.)
    if (this.state === "stalk" && this.rand() < 0.35) {
      h.say("You've drawn it in…", 1600);
      this.tell(0.9);
    } else h.say("It barely noticed.", 1200);
  }

  // ---- drawing ----

  private geom(h: LevHost): Geom {
    if (this.g && this.geomAt === h.t) return this.g;
    const s = 1 / (1 + this.z);
    const ox = h.VW / 2;
    const oy = h.VH / 2;
    const P = (wx: number, wy: number) => ({ x: ox + (wx - h.cam.x - ox) * s, y: oy + (wy - h.cam.y - oy) * s });
    const pts = this.spine.map((p, i) => {
      const f = i / (N - 1);
      const n = this.spine[Math.max(0, i - 1)];
      const m = this.spine[Math.min(N - 1, i + 1)];
      const a = Math.atan2(n.y - m.y, n.x - m.x);
      const lat = Math.sin(this.wave * 1.3 - f * 10) * (0.15 + 0.85 * f) * 30 * (1 - this.deadK);
      const q = P(p.x - Math.sin(a) * lat, p.y + Math.cos(a) * lat);
      return { x: q.x, y: q.y, a, r: this.width(f) * s, f };
    });
    const head = { x: pts[0].x, y: pts[0].y, a: pts[0].a };
    // The arms: from the back of its head, a crown of them, each curling its own way.
    const base = pts[3];
    const back = base.a + Math.PI;
    const you = P(h.you.x, h.you.y);
    const toYou = Math.atan2(you.y - base.y, you.x - base.x);
    const arms = Array.from({ length: ARMS }, (_, i) => {
      const len = (190 + (i % 3) * 45) * s;
      const spreadA = (i - (ARMS - 1) / 2) * (0.32 + this.spread * 0.36);
      const curl = (i % 2 ? 1 : -1) * (0.7 + 0.3 * Math.sin(i * 1.9));
      let a = back + spreadA;
      // (Holding you, they reach round you.)
      if (this.state === "hold") a = turn(a, toYou, 1.2);
      let x = base.x;
      let y = base.y;
      const out: { x: number; y: number; r: number }[] = [];
      for (let j = 0; j < ARM_N; j++) {
        const u = j / (ARM_N - 1);
        out.push({ x, y, r: lerp(8, 1, u) * s });
        a += (Math.sin(h.t * (0.7 + i * 0.07) + i * 1.7 - j * 0.35) * 0.16 * (1 - 0.9 * this.deadK) + curl * 0.06 * u) * (this.state === "hold" ? 0.4 : 1);
        x += Math.cos(a) * (len / ARM_N);
        y += Math.sin(a) * (len / ARM_N);
      }
      return out;
    });
    // Its feelers: four, thin, long, from its jaws, trailing back and feeling about.
    const whips = Array.from({ length: 4 }, (_, i) => {
      let a = head.a + Math.PI + (i - 1.5) * 0.9;
      let x = head.x + Math.cos(head.a) * 30 * s;
      let y = head.y + Math.sin(head.a) * 30 * s;
      const out: { x: number; y: number }[] = [];
      for (let j = 0; j < 12; j++) {
        out.push({ x, y });
        a += Math.sin(h.t * 1.3 + i * 2.3 - j * 0.5) * 0.18 * (1 - 0.9 * this.deadK);
        x += Math.cos(a) * 16 * s;
        y += Math.sin(a) * 16 * s;
      }
      return out;
    });
    this.g = { s, pts, arms, whips, head };
    this.geomAt = h.t;
    return this.g;
  }

  /** How lost in the fog it is (0 clear … ~0.9 nearly gone). */
  private fog(h: LevHost): number {
    const far = clamp(this.z / 2.4, 0, 1) * 0.93;
    const off = this.z < 0.5 ? smooth(140, h.sight * 4, Math.hypot(this.x - h.you.x, this.y - h.you.y)) * 0.55 : 0;
    return Math.min(0.93, Math.max(far, off));
  }

  /** Its body, onto its own layer, then into the water as far off as it is. */
  draw(g: CanvasRenderingContext2D, h: LevHost) {
    if (this.state === "wait") return;
    const G = this.geom(h);
    const { s, pts } = G;
    if (this.layer.width !== h.VW || this.layer.height !== h.VH) {
      this.layer.width = h.VW;
      this.layer.height = h.VH;
    }
    const L = this.layer.getContext("2d")!;
    L.clearRect(0, 0, h.VW, h.VH);
    L.lineCap = "round";
    L.lineJoin = "round";
    // (Dead: rolled over, belly up, about the middle of it: flattening, then upside down.)
    const dk = this.deadK;
    L.save();
    if (this.state !== "dead") this.rollOver = null;
    else if (this.rollOver === null) this.rollOver = Math.cos(G.head.a) >= 0;
    if (dk > 0 && this.rollOver) {
      let cy = 0;
      for (const p of pts) cy += p.y;
      cy /= pts.length;
      L.translate(0, cy);
      L.scale(1, Math.cos(Math.PI * dk));
      L.translate(0, -cy);
    }
    // Its arms, behind it.
    for (const arm of G.arms) {
      const top: number[][] = [];
      const bot: number[][] = [];
      for (let j = 0; j < arm.length; j++) {
        const p = arm[j];
        const q = arm[Math.min(arm.length - 1, j + 1)];
        const pr = arm[Math.max(0, j - 1)];
        const a = Math.atan2(q.y - pr.y, q.x - pr.x);
        top.push([p.x - Math.sin(a) * p.r, p.y + Math.cos(a) * p.r]);
        bot.push([p.x + Math.sin(a) * p.r, p.y - Math.cos(a) * p.r]);
      }
      L.fillStyle = "#2c34a6";
      L.beginPath();
      top.forEach((p, i) => (i ? L.lineTo(p[0], p[1]) : L.moveTo(p[0], p[1])));
      for (let i = bot.length - 1; i >= 0; i--) L.lineTo(bot[i][0], bot[i][1]);
      L.closePath();
      L.fill();
      L.strokeStyle = "rgba(120,130,240,0.45)";
      L.lineWidth = 1;
      L.beginPath();
      top.forEach((p, i) => (i ? L.lineTo(p[0], p[1]) : L.moveTo(p[0], p[1])));
      L.stroke();
    }
    // Its feelers.
    L.strokeStyle = "rgba(60,64,140,0.9)";
    L.lineWidth = Math.max(1, 1.5 * s);
    for (const w of G.whips) {
      L.beginPath();
      w.forEach((p, i) => (i ? L.lineTo(p.x, p.y) : L.moveTo(p.x, p.y)));
      L.stroke();
    }
    // The body: dark, half see-through, ringed.
    const top: number[][] = [];
    const bot: number[][] = [];
    for (const p of pts) {
      const nx = -Math.sin(p.a);
      const ny = Math.cos(p.a);
      top.push([p.x - nx * p.r * 0.5, p.y - ny * p.r * 0.5]);
      bot.push([p.x + nx * p.r * 0.5, p.y + ny * p.r * 0.5]);
    }
    L.fillStyle = "rgba(40,44,140,0.94)";
    L.beginPath();
    top.forEach((p, i) => (i ? L.lineTo(p[0], p[1]) : L.moveTo(p[0], p[1])));
    for (let i = bot.length - 1; i >= 0; i--) L.lineTo(bot[i][0], bot[i][1]);
    L.closePath();
    L.fill();
    // (The inside of it, paler, seen through its skin.)
    L.strokeStyle = "rgba(78,86,200,0.55)";
    for (let i = 1; i < N - 1; i++) {
      const p = pts[i];
      L.lineWidth = p.r * 0.55;
      L.beginPath();
      L.moveTo(pts[i - 1].x, pts[i - 1].y);
      L.lineTo(p.x, p.y);
      L.stroke();
    }
    // Its rings.
    L.strokeStyle = "rgba(160,168,255,0.42)";
    L.lineWidth = Math.max(1, 2.4 * s);
    for (let i = 3; i < N - 2; i += 2) {
      L.beginPath();
      L.moveTo(top[i][0], top[i][1]);
      L.lineTo(bot[i][0], bot[i][1]);
      L.stroke();
    }
    // A pale edge along its back; a crest of small dark spines.
    L.strokeStyle = "rgba(150,160,255,0.3)";
    L.lineWidth = 1;
    L.beginPath();
    top.slice(2).forEach((p, i) => (i ? L.lineTo(p[0], p[1]) : L.moveTo(p[0], p[1])));
    L.stroke();
    L.fillStyle = "#0d0f30";
    for (let i = 4; i < N - 8; i += 3) {
      const p = pts[i];
      const nx = -Math.sin(p.a);
      const ny = Math.cos(p.a);
      const bx = top[i][0];
      const by = top[i][1];
      const hgt = p.r * 0.35;
      L.beginPath();
      L.moveTo(bx + Math.cos(p.a) * p.r * 0.2, by + Math.sin(p.a) * p.r * 0.2);
      L.lineTo(bx - nx * hgt - Math.cos(p.a) * p.r * 0.3, by - ny * hgt - Math.sin(p.a) * p.r * 0.3);
      L.lineTo(bx - Math.cos(p.a) * p.r * 0.3, by - Math.sin(p.a) * p.r * 0.3);
      L.fill();
    }
    // Its tail: a long, fine, see-through fan.
    const tl = pts[N - 1];
    const tp = pts[N - 6];
    const ta = Math.atan2(tl.y - tp.y, tl.x - tp.x);
    L.fillStyle = "rgba(70,150,200,0.28)";
    L.beginPath();
    L.moveTo(tp.x, tp.y);
    L.lineTo(tl.x + Math.cos(ta + 0.5) * 50 * s, tl.y + Math.sin(ta + 0.5) * 50 * s);
    L.lineTo(tl.x + Math.cos(ta - 0.5) * 50 * s, tl.y + Math.sin(ta - 0.5) * 50 * s);
    L.closePath();
    L.fill();
    L.strokeStyle = "rgba(110,200,240,0.3)";
    for (let k = -3; k <= 3; k++) {
      L.beginPath();
      L.moveTo(tp.x, tp.y);
      L.lineTo(tl.x + Math.cos(ta + k * 0.15) * 50 * s, tl.y + Math.sin(ta + k * 0.15) * 50 * s);
      L.stroke();
    }
    this.drawHead(L, G);
    L.restore();
    // Lost in the water between, as far as it is.
    const fog = this.fog(h);
    if (fog > 0.02) {
      const c = h.water(this.y);
      L.globalCompositeOperation = "source-atop";
      L.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${fog * 0.55})`;
      L.fillRect(0, 0, h.VW, h.VH);
      L.globalCompositeOperation = "destination-out";
      L.fillStyle = `rgba(0,0,0,${fog * 0.88})`;
      L.fillRect(0, 0, h.VW, h.VH);
      L.globalCompositeOperation = "source-over";
    }
    g.save();
    g.globalAlpha = this.appear;
    // (Dead: its colour drained, grey and dull.)
    if (dk > 0) g.filter = `grayscale(${0.85 * dk}) sepia(${0.2 * dk}) brightness(${1 - 0.3 * dk})`;
    g.drawImage(this.layer, 0, 0);
    g.restore();
  }

  /** The skull: long, pale, plated; jaws of needles; a cluster of small eye-sockets sunk in its brow. */
  private drawHead(L: CanvasRenderingContext2D, G: Geom) {
    const { s, head } = G;
    L.save();
    L.translate(head.x, head.y);
    L.rotate(head.a);
    L.scale(s, s);
    const open = this.mouth * 0.75;
    // The throat, between the jaws.
    if (this.mouth > 0.05) {
      L.fillStyle = "#08030a";
      L.beginPath();
      L.moveTo(-4, 2);
      L.lineTo(56, 0);
      L.lineTo(Math.cos(open) * 50, Math.sin(open) * 50 + 6);
      L.closePath();
      L.fill();
    }
    // The lower jaw, hinging down.
    L.save();
    L.translate(-2, 4);
    L.rotate(open);
    L.fillStyle = "#7d879e";
    L.beginPath();
    for (const [px, py] of [[-2, 0], [22, 2], [46, 3], [56, 1], [52, 7], [26, 10], [0, 9], [-10, 6]]) L.lineTo(px, py);
    L.closePath();
    L.fill();
    L.fillStyle = "#eef0e6";
    for (let x = 14; x < 54; x += 4) {
      const l = 4 + ((x * 7) % 5);
      L.beginPath();
      L.moveTo(x - 1.2, 1);
      L.lineTo(x + 1.2, 1);
      L.lineTo(x + 0.5, 1 - l);
      L.fill();
    }
    L.restore();
    // The skull.
    L.fillStyle = "#a3aec4";
    L.beginPath();
    for (const [px, py] of [[-22, -12], [6, -19], [28, -15], [48, -8], [62, -3], [58, 2], [30, 1], [0, 3], [-22, 8]]) L.lineTo(px, py);
    L.closePath();
    L.fill();
    // Its plates, cracked; the ridge over its brow.
    L.strokeStyle = "#5f6880";
    L.lineWidth = 1;
    for (const [a, b, c, d] of [[-14, -10, -6, 4], [4, -16, 10, 0], [22, -14, 26, 0], [38, -10, 40, -1]]) {
      L.beginPath();
      L.moveTo(a, b);
      L.lineTo(c, d);
      L.stroke();
    }
    L.fillStyle = "#c8d0de";
    L.beginPath();
    for (const [px, py] of [[2, -18], [30, -15], [24, -12], [4, -14]]) L.lineTo(px, py);
    L.fill();
    // The upper teeth, long, hooked.
    L.fillStyle = "#f4f4ea";
    for (let x = 12; x < 60; x += 3.5) {
      const l = 5 + ((x * 13) % 6);
      L.beginPath();
      L.moveTo(x - 1.2, 1);
      L.lineTo(x + 1.2, 1);
      L.lineTo(x - 0.5, 1 + l);
      L.fill();
    }
    // Its eye-sockets: four, small, deep, in a row up its brow.
    L.fillStyle = "#0a0a12";
    for (const [ex, ey, r] of EYES) {
      L.beginPath();
      L.arc(ex, ey, r, 0, Math.PI * 2);
      L.fill();
    }
    L.restore();
  }

  /** Over the dark: its lights (dimmed by the fog), its eyes (barely), the glow in its throat, its feelers' tips. */
  drawGlow(g: CanvasRenderingContext2D, h: LevHost) {
    if (this.state === "wait") return;
    const G = this.geom(h);
    const { s, pts } = G;
    const fog = this.fog(h);
    const vis = (1 - fog * 0.8) * this.appear;
    g.save();
    if (this.z > 0.35) {
      // (Far back: behind the bottom you're over, not in front of it.)
      g.beginPath();
      g.moveTo(0, 0);
      for (let x = 0; x <= h.VW + 4; x += 4) g.lineTo(x, h.bedAt(h.cam.x + x) - h.cam.y);
      g.lineTo(h.VW, 0);
      g.closePath();
      g.clip();
    }
    g.globalCompositeOperation = "lighter";
    // Its own glow, through the dark: the whole vast length of it, faint (when its lights go out, hardly anything).
    const lit = clamp((0.14 + this.lights * 0.42 + (this.state === "hold" ? 0.35 : 0)) * (1 - fog * 0.72), 0, 0.75) * this.appear * (1 - this.deadK) + 0.3 * this.deadK * this.appear;
    if (lit > 0.02 && this.layer.width === h.VW) {
      g.globalAlpha = lit;
      // (Dead: a faint pale grey, so it can be seen lying there, no more of its cold blue.)
      const dk = this.deadK;
      if (dk > 0) g.filter = `grayscale(${dk}) brightness(${1 + 0.2 * dk})`;
      g.drawImage(this.layer, 0, 0);
      g.filter = "none";
      g.globalAlpha = 1;
    }
    // Down each flank, a row of cold lights, a pulse running along them.
    const L = this.lights * vis;
    if (L > 0.02) {
      const dot = Math.max(1, Math.round(3 * s));
      for (let i = 2; i < N - 3; i++) {
        const p = pts[i];
        const nx = -Math.sin(p.a);
        const ny = Math.cos(p.a);
        const pulse = Math.pow(Math.max(0, Math.sin(h.t * 2.2 - i * 0.22)), 2);
        // (One light in every few dark, the rest lit: dotted, as in a string.)
        if (i % 2 === 1 && pulse < 0.5) continue;
        const a = Math.min(1, L * (0.5 + 0.7 * pulse));
        for (const side of [-1, 1]) {
          const x = p.x + nx * side * (p.r * 0.5 + 6 * s);
          const y = p.y + ny * side * (p.r * 0.5 + 6 * s);
          if (i % 6 === 0 && a > 0.3) {
            const hl = g.createRadialGradient(x, y, 0, x, y, 7 * s + 2);
            hl.addColorStop(0, `rgba(140,190,255,${0.35 * a})`);
            hl.addColorStop(1, "rgba(140,190,255,0)");
            g.fillStyle = hl;
            g.fillRect(x - 10, y - 10, 20, 20);
          }
          g.fillStyle = `rgba(200,225,255,${a})`;
          g.fillRect(Math.round(x), Math.round(y), dot, dot);
        }
      }
      // Along its arms, dashes of light.
      g.strokeStyle = `rgba(230,235,255,${0.5 * L})`;
      g.lineWidth = 1;
      for (const arm of G.arms) {
        for (let j = 1; j < arm.length - 2; j += 2) {
          g.beginPath();
          g.moveTo(arm[j].x, arm[j].y);
          g.lineTo((arm[j].x + arm[j + 1].x) / 2, (arm[j].y + arm[j + 1].y) / 2);
          g.stroke();
        }
      }
      // The feelers: faint dashes down them, their tips glowing.
      g.strokeStyle = `rgba(230,235,255,${0.35 * L})`;
      for (const w of G.whips) {
        for (let j = 1; j < w.length - 1; j += 2) {
          g.beginPath();
          g.moveTo(w[j].x, w[j].y);
          g.lineTo((w[j].x + w[j + 1].x) / 2, (w[j].y + w[j + 1].y) / 2);
          g.stroke();
        }
      }
      for (const w of G.whips) {
        const tip = w[w.length - 1];
        const hl = g.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, 3 * s + 1.5);
        hl.addColorStop(0, `rgba(255,60,170,${0.6 * L})`);
        hl.addColorStop(1, "rgba(255,60,170,0)");
        g.fillStyle = hl;
        g.fillRect(tip.x - 8, tip.y - 8, 16, 16);
      }
    }
    // The glow down its throat.
    if (this.mouth > 0.2) {
      const hx = G.head.x + Math.cos(G.head.a) * 22 * s;
      const hy = G.head.y + Math.sin(G.head.a) * 22 * s + 4 * s;
      const hl = g.createRadialGradient(hx, hy, 0, hx, hy, 18 * s);
      hl.addColorStop(0, `rgba(80,210,255,${0.6 * this.mouth * vis})`);
      hl.addColorStop(1, "rgba(80,210,255,0)");
      g.fillStyle = hl;
      g.fillRect(hx - 20 * s, hy - 20 * s, 40 * s, 40 * s);
    }
    // Its eyes: hardly there, till it comes for you.
    const E = this.eyes * (1 - fog * 0.85) * this.appear;
    if (E > 0.01) {
      const ca = Math.cos(G.head.a);
      const sa = Math.sin(G.head.a);
      for (const [ex, ey, r] of EYES) {
        const x = G.head.x + (ex * ca - ey * sa) * s;
        const y = G.head.y + (ex * sa + ey * ca) * s;
        if (E > 0.4) {
          const hl = g.createRadialGradient(x, y, 0, x, y, (r + 4) * s * 1.5);
          hl.addColorStop(0, `rgba(255,230,90,${0.45 * E})`);
          hl.addColorStop(1, "rgba(255,230,90,0)");
          g.fillStyle = hl;
          g.fillRect(x - 12, y - 12, 24, 24);
        }
        g.fillStyle = `rgba(255,236,120,${E})`;
        g.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
    }
    g.restore();
  }

  /** As the sonar finds it: its whole length, outlined. */
  drawPing(g: CanvasRenderingContext2D, h: LevHost, k: number) {
    if (this.state === "wait") return;
    const G = this.geom(h);
    g.strokeStyle = `rgba(255,70,70,${0.7 * k})`;
    g.lineWidth = 2;
    g.beginPath();
    G.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    g.stroke();
  }
}

/** Its eyes, on its skull (x, y, how big). */
const EYES: [number, number, number][] = [
  [16, -11, 2.4],
  [23, -12, 2],
  [30, -10, 1.6],
  [36, -8, 1.2],
];
