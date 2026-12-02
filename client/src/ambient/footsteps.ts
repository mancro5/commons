// Footsteps, in the spirit of foley (a foot on the ground, recorded): nothing but
// noise, shaped. No notes, no ringing, nothing tuned. Each ground is noise cut
// to its own band, given its own texture (a crackle of tiny bursts for the
// crunchy ones, smooth for the soft ones) and its own length: a crunchy
// rustle on grass, a short gritty scuff on stone and concrete, a long dense
// crunch on gravel, a soft hush on sand, a dull knock on planks, a slosh in
// the shallows, next to nothing on carpet. Six takes of each, played a little
// higher or lower each time, panned to where the walker is and softer the
// further off they are.

import { at, pick, play, render } from "./sfx";

type Kind = "grass" | "stone" | "path" | "wood" | "sand" | "water" | "soft" | "carpet";

/** Which sound a ground type (the map's name for it) makes. */
const GROUND: Record<string, Kind> = {
  grass: "grass",
  grass_dark: "grass",
  flowers: "grass",
  moss: "grass",
  plaza: "stone",
  brick: "stone",
  curb: "stone",
  road: "stone",
  skate: "stone",
  skate_road: "stone",
  floor: "stone",
  casino_marble: "stone",
  path: "path",
  soil: "path",
  sand: "sand",
  bridge: "wood",
  tavern_floor: "wood",
  straw: "soft",
  carpet: "carpet",
  arcade_carpet: "carpet",
  casino_carpet: "carpet",
  theatre_carpet: "carpet",
  theatre_aisle: "carpet",
  water: "water",
};

export function kindOf(ground: string | null | undefined): Kind {
  return (ground && GROUND[ground]) || "stone";
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** A two-pole filter (the usual "cookbook" biquad): low-pass, high-pass or band-pass at `hz`. */
function biquad(type: "lp" | "hp" | "bp", hz: number, q: number, sr: number) {
  const w = (2 * Math.PI * Math.min(hz, sr * 0.45)) / sr;
  const al = Math.sin(w) / (2 * q);
  const c = Math.cos(w);
  const [b0, b1, b2] = type === "lp" ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : type === "hp" ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [al, 0, -al];
  const a0 = 1 + al;
  const a1 = -2 * c;
  const a2 = 1 - al;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return (x: number) => {
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}

/**
 * One layer of a step: white noise cut to `lo`…`hi` Hz (or a band round
 * `band` Hz), swelling in over `attack` s and dying away with `decay`. Its
 * texture: `grains` tiny bursts (each `grainTau` s) scattered over `spread` s
 * make it crackle; `smooth` 1 is plain noise, 0 nothing but the crackle.
 */
interface Layer {
  t0?: number;
  lo?: number;
  hi?: number;
  band?: number;
  q?: number;
  attack: number;
  decay: number;
  amp: number;
  grains?: number;
  grainTau?: number;
  spread?: number;
  smooth?: number;
}

function layer(d: Float32Array, sr: number, l: Layer) {
  const s = Math.floor((l.t0 ?? 0) * sr);
  const n = d.length - s;
  if (n <= 0) return;
  // The crackle: an envelope of little bursts.
  const g = new Float32Array(n);
  const grains = l.grains ?? 0;
  const tau = (l.grainTau ?? 0.002) * sr;
  for (let k = 0; k < grains; k++) {
    const at0 = Math.floor(Math.pow(Math.random(), 1.6) * (l.spread ?? 0.1) * sr);
    const a = rnd(0.3, 1);
    const tt = tau * rnd(0.6, 1.5);
    for (let i = at0; i < Math.min(n, at0 + tt * 6); i++) g[i] += a * Math.exp(-(i - at0) / tt);
  }
  const smooth = grains ? l.smooth ?? 0.3 : 1;
  const f1 = l.band ? biquad("bp", l.band, l.q ?? 1.5, sr) : biquad("hp", l.lo ?? 40, 0.7, sr);
  const f2 = l.band ? biquad("lp", l.band * 3, 0.7, sr) : biquad("lp", l.hi ?? 8000, 0.7, sr);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const env = Math.min(1, t / l.attack) * Math.exp(-t / l.decay);
    const tex = smooth + (1 - smooth) * Math.min(1.5, g[i]);
    d[s + i] += f2(f1(Math.random() * 2 - 1)) * env * tex * l.amp;
  }
}

/** A step on `kind`, rendered (`run`: harder, quicker). */
function make(kind: Kind, run: boolean): AudioBuffer {
  const v = rnd(0.85, 1.15);
  const k = run ? 0.85 : 1;
  return render(0.32, (d, sr) => {
    switch (kind) {
      case "grass":
        // A crunchy rustle: the blades crushed underfoot.
        layer(d, sr, { lo: 600 * v, hi: 3600 * v, attack: 0.007, decay: 0.065 * k, amp: 1, grains: 60, grainTau: 0.0018, spread: 0.17 * k, smooth: 0.2 });
        layer(d, sr, { lo: 60, hi: 500, attack: 0.004, decay: 0.035, amp: 0.7 });
        break;
      case "stone":
        // A short gritty scuff: a sole on concrete.
        layer(d, sr, { lo: 450 * v, hi: 2800 * v, attack: 0.003, decay: 0.028 * k, amp: 1, grains: 25, grainTau: 0.0012, spread: 0.06, smooth: 0.4 });
        layer(d, sr, { lo: 60, hi: 600, attack: 0.002, decay: 0.022, amp: 0.75 });
        break;
      case "path":
        // Gravel: a long dense crunch.
        layer(d, sr, { lo: 800 * v, hi: 4200 * v, attack: 0.005, decay: 0.075 * k, amp: 1, grains: 90, grainTau: 0.0012, spread: 0.2 * k, smooth: 0.12 });
        layer(d, sr, { lo: 60, hi: 450, attack: 0.004, decay: 0.035, amp: 0.65 });
        break;
      case "sand":
        // A soft hushing crunch.
        layer(d, sr, { lo: 250 * v, hi: 2400 * v, attack: 0.01, decay: 0.09 * k, amp: 1, grains: 80, grainTau: 0.003, spread: 0.2 * k, smooth: 0.5 });
        layer(d, sr, { lo: 50, hi: 350, attack: 0.006, decay: 0.035, amp: 0.4 });
        break;
      case "wood":
        // A dull knock on the planks, a little scuff with it.
        layer(d, sr, { band: 520 * v, q: 1.8, attack: 0.002, decay: 0.045 * k, amp: 1 });
        layer(d, sr, { lo: 1200, hi: 5000, attack: 0.001, decay: 0.008, amp: 0.35 });
        layer(d, sr, { lo: 60, hi: 400, attack: 0.002, decay: 0.025, amp: 0.45 });
        break;
      case "water":
        // A slosh.
        layer(d, sr, { lo: 300 * v, hi: 2400 * v, attack: 0.012, decay: 0.12 * k, amp: 1, grains: 40, grainTau: 0.006, spread: 0.22, smooth: 0.3 });
        layer(d, sr, { lo: 60, hi: 450, attack: 0.008, decay: 0.05, amp: 0.5 });
        break;
      case "carpet":
        // Next to nothing: a muffled pat.
        layer(d, sr, { lo: 80, hi: 900 * v, attack: 0.004, decay: 0.04 * k, amp: 1, grains: 20, grainTau: 0.004, spread: 0.06, smooth: 0.6 });
        break;
      case "soft":
        // Straw: a dry, bright crunch.
        layer(d, sr, { lo: 1000 * v, hi: 4600 * v, attack: 0.005, decay: 0.07 * k, amp: 1, grains: 75, grainTau: 0.001, spread: 0.18 * k, smooth: 0.15 });
        layer(d, sr, { lo: 60, hi: 450, attack: 0.004, decay: 0.025, amp: 0.4 });
        break;
    }
  });
}

/** How loud each ground's step sits. */
const LEVEL: Record<Kind, number> = { grass: 0.12, stone: 0.11, path: 0.11, wood: 0.14, sand: 0.12, water: 0.13, carpet: 0.13, soft: 0.11 };

/** The footsteps slider (0–1): 1 as loud as they were made, 0 none. */
let vol = 0.6;
export function setStepVolume(v: number) {
  vol = Math.max(0, Math.min(1, v));
}

/**
 * One footstep: `kind` of ground, which foot (0/1), `run` for a sprint,
 * `pan` -1…1 and `near` 0…1 (how close: 1 right here).
 */
export function step(kind: Kind, foot: number, run = false, pan = 0, near = 1) {
  const buf = pick(`step-${kind}-${run ? 1 : 0}`, () => make(kind, run), 8);
  const level = vol * LEVEL[kind] * (run ? 1.12 : 1) * (0.85 + Math.random() * 0.3) * Math.max(0, near);
  if (level < 0.004) return;
  // (Each a little higher or lower; the left foot a hair lower.)
  play(buf, at(0), level, { pan, rate: (foot ? 0.95 : 1) * (0.9 + Math.random() * 0.2), lowpass: near < 0.5 ? 2400 : undefined });
}

/** The first step as someone sets off (a little heavier). */
export function setOff(kind: Kind, pan = 0, near = 1) {
  step(kind, 0, false, pan, near * 1.15);
}
