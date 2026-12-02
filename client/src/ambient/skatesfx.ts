// The skatepark's sounds, synthesised like the rest: urethane wheels
// rumbling over concrete (a joint clacking by now and then), the tail's
// snap of a pop, the board whooshing round in a flip, the slap and clack of
// a landing, the long scrape of a grind (ringing steel on a rail, gritty on a
// ledge's coping), a bail's thud and clatter, and the little chimes that
// count a combo up and the bigger ones that bank it.

import { audio } from "../activities/jam";
import { at, burst, crowdRoar, mode, pick, play, render, ring, sfxNoise, sfxOut, sfxScale, tone } from "./sfx";

/** A loop of filtered noise whose loudness and colour follow something (the wheels, a grind). */
class NoiseLoop {
  private src: AudioBufferSourceNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private gain: GainNode | null = null;
  private ring: OscillatorNode[] = [];
  private ringGain: GainNode | null = null;

  constructor(
    private type: BiquadFilterType,
    private q: number,
    /** Steel ringing under it (a rail): its partials (Hz). */
    private partials: number[] = [],
  ) {}

  /** Every frame: how loud (0 off) and how bright (Hz). */
  set(level: number, hz: number) {
    if (level <= 0.001) return this.stop();
    const out = sfxOut();
    if (!out) return this.stop();
    const a = audio();
    if (!this.src) {
      const src = a.createBufferSource();
      src.buffer = sfxNoise();
      src.loop = true;
      const f = a.createBiquadFilter();
      f.type = this.type;
      f.Q.value = this.q;
      f.frequency.value = hz;
      const g = a.createGain();
      g.gain.value = 0.0001;
      src.connect(f).connect(g).connect(out);
      src.start(a.currentTime, Math.random() * 0.8);
      this.src = src;
      this.filter = f;
      this.gain = g;
      if (this.partials.length) {
        const rg = a.createGain();
        rg.gain.value = 0.0001;
        rg.connect(out);
        this.ringGain = rg;
        this.ring = this.partials.map((p) => {
          const o = a.createOscillator();
          o.type = "sine";
          o.frequency.value = p;
          o.connect(rg);
          o.start();
          return o;
        });
      }
    }
    const t = a.currentTime;
    this.filter!.frequency.setTargetAtTime(hz, t, 0.04);
    this.gain!.gain.setTargetAtTime(level * sfxScale(), t, 0.05);
    // The rail's ring wavers as it's scraped.
    this.ringGain?.gain.setTargetAtTime(level * 0.18 * (0.7 + Math.random() * 0.6) * sfxScale(), t, 0.03);
  }

  stop() {
    if (!this.src || !this.gain) return;
    const t = audio().currentTime;
    this.gain.gain.cancelScheduledValues(t);
    this.gain.gain.setValueAtTime(Math.max(0.0001, this.gain.gain.value), t);
    this.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    this.src.stop(t + 0.15);
    if (this.ringGain) {
      this.ringGain.gain.cancelScheduledValues(t);
      this.ringGain.gain.setValueAtTime(Math.max(0.0001, this.ringGain.gain.value), t);
      this.ringGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      for (const o of this.ring) o.stop(t + 0.4);
    }
    this.src = null;
    this.filter = null;
    this.gain = null;
    this.ring = [];
    this.ringGain = null;
  }
}

const wheels = new NoiseLoop("lowpass", 0.5);
const wheelsLow = new NoiseLoop("lowpass", 0.6);
const railGrind = new NoiseLoop("bandpass", 3.2, [740, 1110, 1480]);
const ledgeGrind = new NoiseLoop("bandpass", 1.1);
/** Urethane sliding sideways over concrete: a hiss with a squeal in it. */
const powerSlide = new NoiseLoop("bandpass", 1.4, [880, 1320]);
let jointAt = 0;

/**
 * Every frame for the skater you are: how fast you're rolling (px/s, 0 in
 * the air or down), whether you're grinding (and what), how far you've come
 * (for the joints in the concrete clacking by).
 */
export function rolling(speed: number, grinding: "" | "rail" | "ledge", travelled: number, slide = 0) {
  const s = Math.min(1, speed / 420);
  // A held powerslide (`slide` 0–1: how fast still): the wheels screech across the concrete, the roll under it.
  if (slide > 0) powerSlide.set(0.06 + slide * 0.09, 800 + slide * 700 + Math.random() * 60);
  else powerSlide.set(0, 0);
  if (speed > 8 && !grinding) {
    // A warm rumble (low, round) that rises in pitch with speed; quiet.
    wheels.set((0.025 + s * 0.05) * (slide > 0 ? 0.5 : 1), 170 + s * 520);
    wheelsLow.set(0.05 + s * 0.07, 90 + s * 120);
    // The odd soft thup as the trucks cross a joint in the concrete: far apart, and just the one.
    if (travelled - jointAt > 192) {
      jointAt = travelled;
      tick(at(0), 0.4 + s * 0.4);
    }
  } else {
    wheels.set(0, 0);
    wheelsLow.set(0, 0);
  }
    if (grinding === "rail") railGrind.set(0.1 + s * 0.08, 1500 + s * 900);
  else railGrind.set(0, 0);
  if (grinding === "ledge") ledgeGrind.set(0.12 + s * 0.07, 600 + s * 450);
  else ledgeGrind.set(0, 0);
}

export function quiet() {
  powerSlide.stop();
  wheels.stop();
  wheelsLow.stop();
  railGrind.stop();
  ledgeGrind.stop();
}

function tick(t: number, k: number) {
  tone(t, 0.08, 0.035 * k, "sine", 130, 70);
  burst(t, 0.04, 0.02 * k, "lowpass", 700, 300, 0.7);
}

/** Kicked out into a powerslide: the board swung round, the wheels biting, a soft low whump. */
export function slideKick(k: number) {
  const t = at(0);
  burst(t, 0.14, 0.06 + k * 0.04, "bandpass", 700, 1500, 1.1);
  tone(t, 0.12, 0.05 + k * 0.03, "sine", 150, 80);
}

/**
 * Out of a powerslide: the board snapping straight (a clack and a chirp of
 * the wheels catching), and, held long enough to shoot out of it (`boost`
 * px/s), a rising whoosh away, bigger the longer it was held.
 */
export function slideOut(boost: number, held: number) {
  const t = at(0);
  tone(t, 0.07, 0.07, "sine", 210, 120);
  burst(t, 0.04, 0.05, "bandpass", 1500, 1200, 1);
  if (boost <= 0) return;
  // The shot out of it: a smooth rising whoosh, a bright little lift on top.
  const k = Math.min(1, held / 2);
  burst(t + 0.03, 0.34 + k * 0.15, 0.05 + k * 0.04, "bandpass", 400, 1800 + k * 900, 1.1);
  ring(t + 0.04, 0.26, 0.03 + k * 0.02, "sine", 520, 880 + k * 300, 0, 0.3, 0.02);
}

/** A push off: the back foot's soft scuff and a rolling thup. */
export function push() {
  const t = at(0);
  burst(t, 0.14, 0.035, "bandpass", 500, 320, 0.7);
  tone(t, 0.07, 0.03, "sine", 120, 80);
}

/** The tail snapping on the concrete, and the board leaving it: a crisp pop (a clean snap, a round knock under it). Harder, the more you crouched. */
export function pop(power: number) {
  const t = at(0);
  burst(t, 0.018, 0.14 + power * 0.06, "highpass", 2800, 2000, 0.8);
  tone(t, 0.09, 0.12 + power * 0.04, "sine", 210 + power * 50, 95);
  tone(t, 0.025, 0.05, "triangle", 900, 420);
  // The board lifting away, a breath of air.
  burst(t + 0.015, 0.07, 0.025, "bandpass", 1500, 700, 1);
}

// ---- flips: each its own sound ----

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Grip tape scraped: a dense little rasp of crisp grains (`lo`…`hi` Hz) over `len` s from `t0`. */
function rasp(d: Float32Array, sr: number, t0: number, len: number, n: number, lo: number, hi: number, amp: number) {
  for (let i = 0; i < n; i++) {
    const u = Math.random();
    mode(d, sr, t0 + u * len, rnd(lo, hi), rnd(0.0006, 0.0014), amp * (1 - u * 0.6) * rnd(0.4, 1));
  }
}

/**
 * The board cutting the air as it turns: noise through a resonant band whose
 * centre runs `hz(t)`, swelling once each time it turns broadside
 * (`whups` of them, over `len` s, from `t0`): the fwip-fwip-fwip.
 */
function whup(d: Float32Array, sr: number, t0: number, len: number, whups: number, hz: (u: number) => number, q: number, amp: number) {
  let lp = 0;
  let bp = 0;
  const s = Math.floor(t0 * sr);
  const e = Math.min(d.length, s + Math.floor(len * sr));
  for (let i = s; i < e; i++) {
    const u = (i - s) / (e - s);
    // (A state-variable filter: `bp` the band round `hz`.)
    const f = 2 * Math.sin((Math.PI * hz(u)) / sr);
    const hp = Math.random() * 2 - 1 - lp - q * bp;
    bp += f * hp;
    lp += f * bp;
    const beat = Math.pow(Math.abs(Math.sin(u * Math.PI * whups)), 3);
    const env = Math.min(1, u * 12) * (1 - u * 0.45);
    d[i] += bp * amp * beat * env;
  }
}

/** A flip's sound, rendered (`kind` as the sim's: 1 kick, 2 heel, 3 varial, 4 hard, 5 shove-it, 0 the whole body over). */
function flipBuf(kind: number): AudioBuffer {
  switch (kind) {
    case 2:
      // Heelflip: a heel's duller scuff off the nose, the board turning the other way (the whups falling).
      return render(0.4, (d, sr) => {
        rasp(d, sr, 0, 0.03, 26, 1200, 3400, 0.16);
        mode(d, sr, 0, 190, 0.02, 0.35);
        whup(d, sr, 0.02, 0.32, 3, (u) => 1500 - u * 750, 0.35, 0.55);
      });
    case 3:
      // Varial: the flick, then the board whirring round as it spins and flips, its note swirling.
      return render(0.46, (d, sr) => {
        rasp(d, sr, 0, 0.028, 30, 2200, 5200, 0.16);
        whup(d, sr, 0.015, 0.4, 4, (u) => 900 + Math.sin(u * Math.PI * 2.5) * 380 + u * 300, 0.25, 0.6);
        mode(d, sr, 0.33, 1500, 0.03, 0.05);
      });
    case 4:
      // Hardflip: a sharp snap of the foot, and the board whipping up past your legs, quick and bright.
      return render(0.42, (d, sr) => {
        rasp(d, sr, 0, 0.02, 24, 2600, 6000, 0.22);
        mode(d, sr, 0, 260, 0.015, 0.4);
        whup(d, sr, 0.01, 0.36, 4, (u) => 1100 + Math.sin(u * Math.PI) * 900, 0.22, 0.6);
      });
    case 5:
      // Pop shove-it: the tail scooped round, the board turning flat under you in one broad low swoosh.
      return render(0.36, (d, sr) => {
        rasp(d, sr, 0, 0.04, 22, 700, 2200, 0.16);
        mode(d, sr, 0, 150, 0.03, 0.35);
        whup(d, sr, 0.01, 0.32, 1, (u) => 380 + u * 620, 0.6, 0.6);
      });
    case 0:
      // Head over heels: a big deep whoosh of the whole body, the clothes fluttering.
      return render(0.75, (d, sr) => {
        whup(d, sr, 0, 0.72, 1, (u) => 260 + Math.sin(u * Math.PI) * 420, 0.7, 0.7);
        whup(d, sr, 0.08, 0.6, 9, (u) => 1400 + u * 300, 0.5, 0.12);
      });
    default:
      // Kickflip: a crisp flick of the toe off the grip tape, the board fwip-fwip-fwipping round, rising.
      return render(0.4, (d, sr) => {
        rasp(d, sr, 0, 0.022, 26, 2400, 5600, 0.2);
        whup(d, sr, 0.012, 0.33, 3, (u) => 750 + u * 800, 0.3, 0.55);
      });
  }
}

/** The board flipping (or the whole skater, `kind` 0); `again` the second turn of a double (a touch higher). */
export function flip(kind: number, again = false) {
  const buf = pick(`flip-${kind}`, () => flipBuf(kind), 4);
  play(buf, at(0), kind === 0 ? 0.2 : 0.17, { rate: (again ? 1.15 : 1) * rnd(0.97, 1.03), wet: 0.15 });
}

/** The feet catching the board after a flip: a crisp, satisfying tchk of shoes on grip tape, a knock of the deck. */
export function catchBoard(double = false) {
  const buf = pick("catch", () =>
    render(0.14, (d, sr) => {
      rasp(d, sr, 0, 0.012, 22, 2000, 5200, 0.3);
      mode(d, sr, 0, 240 * rnd(0.95, 1.05), 0.022, 0.6);
      mode(d, sr, 0, 620, 0.012, 0.25);
      rasp(d, sr, 0.03, 0.01, 12, 2000, 5000, 0.18);
      mode(d, sr, 0.03, 260, 0.015, 0.3);
    }), 4);
  const t = at(0);
  play(buf, t, 0.22, { rate: rnd(0.96, 1.04), wet: 0.1 });
  // (A double: a bright little ding on top, a reward.)
  if (double) ring(t, 0.3, 0.035, "sine", 1568, 1568, 0, 0.3, 0.003);
}

/** Wheels back down: a clack and a satisfying low thunk (the bigger the drop, the deeper). */
export function land(fall: number) {
  const k = Math.min(1, fall / 600);
  const t = at(0);
  tone(t, 0.16, 0.1 + k * 0.1, "sine", 120 - k * 30, 52);
  burst(t, 0.03, 0.09 + k * 0.06, "highpass", 2400, 1800, 0.8);
  burst(t + 0.012, 0.06, 0.07 + k * 0.05, "bandpass", 900, 500, 1.2);
  // (The trucks settling: a tiny second clack.)
  burst(t + 0.05, 0.025, 0.04 + k * 0.03, "bandpass", 1900, 1300, 2);
}

/** Onto a rail (a warm ringing clink) or a ledge (a soft scrape). */
export function grindOn(kind: "rail" | "ledge") {
  const t = at(0);
  if (kind === "rail") {
    ring(t, 0.45, 0.07, "sine", 740, 735, 0, 0.35, 0.002);
    ring(t, 0.3, 0.04, "sine", 1110, 1105, 0, 0.35, 0.002);
    burst(t, 0.03, 0.1, "highpass", 2500, 2000, 1);
  } else {
    burst(t, 0.1, 0.09, "bandpass", 800, 500, 1);
    tone(t, 0.07, 0.05, "sine", 140, 90);
  }
}

/** Into a wall: a thud. */
export function wall(speed: number) {
  const t = at(0);
  tone(t, 0.14, Math.min(0.2, 0.05 + speed / 1500), "sine", 90, 40);
  burst(t, 0.08, 0.1, "lowpass", 600, 200, 0.7);
}

/** A bail: a body hitting the ground, the board clattering off on its own. */
export function bail() {
  const t = at(0);
  tone(t, 0.25, 0.2, "sine", 120, 40);
  burst(t, 0.2, 0.16, "lowpass", 800, 150, 0.7);
  for (let i = 0; i < 4; i++) {
    const tt = t + 0.12 + i * (0.09 + Math.random() * 0.06);
    burst(tt, 0.04, 0.09 / (i + 1), "bandpass", 1800 - i * 200, 1200, 2);
    tone(tt, 0.05, 0.04 / (i + 1), "triangle", 300 - i * 30, 180);
  }
  // "Oof."
  tone(t + 0.02, 0.18, 0.05, "sawtooth", 210, 120);
}

/** A trick added to the combo: a soft round pluck that climbs a scale as the combo grows. */
export function counted(n: number) {
  const t = at(0);
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  const semi = SCALE[Math.min(SCALE.length - 1, n - 1)] ?? 24;
  const hz = 523 * Math.pow(2, semi / 12);
  ring(t, 0.22, 0.06, "sine", hz, hz, 0, 0.25, 0.004);
  ring(t, 0.12, 0.02, "triangle", hz * 2, hz * 2, 0, 0.25, 0.004);
}

/** A combo banked: a bright little run of chime notes, longer for a bigger combo; a roar for a huge one. */
export function banked(pts: number, count: number) {
  const t = at(0);
  const notes = count >= 6 ? [523, 659, 784, 1046, 1318, 1568] : count >= 3 ? [523, 659, 784, 1046] : [659, 784];
  notes.forEach((hz, i) => {
    ring(t + i * 0.065, i === notes.length - 1 ? 0.6 : 0.2, 0.055, "sine", hz, hz, 0, 0.35, 0.004);
    ring(t + i * 0.065, 0.2, 0.015, "triangle", hz * 2, hz * 2, 0, 0.3, 0.004);
  });
  if (pts >= 5000) crowdRoar(Math.min(1, pts / 20000) * 0.8 + 0.2);
}

/** The special meter full: a sparkling shimmer up. */
export function special() {
  const t = at(0);
  [784, 988, 1175, 1568, 1976].forEach((hz, i) => ring(t + i * 0.04, 0.3, 0.035, "sine", hz, hz, 0, 0.4, 0.004));
}

/** Combo lost: a soft, falling sigh. */
export function lost() {
  const t = at(0);
  ring(t, 0.35, 0.05, "sine", 392, 262, 0, 0.3, 0.004);
}

/** The run's countdown: a round blip, blip, blip, and a brighter GO. */
export function countdown(n: number) {
  const t = at(0);
  if (n > 0) ring(t, 0.14, 0.07, "sine", 660, 660, 0, 0.2, 0.003);
  else {
    ring(t, 0.5, 0.08, "sine", 1320, 1320, 0, 0.35, 0.003);
    ring(t, 0.3, 0.03, "triangle", 2640, 2640, 0, 0.3, 0.003);
  }
}

/** Time's up: a warm horn (two low notes). */
export function horn() {
  const t = at(0);
  tone(t, 0.6, 0.07, "triangle", 330, 320);
  tone(t, 0.6, 0.05, "triangle", 415, 410);
}

/**
 * A pump on surf trucks: the urethane hissing round the carve, the deck's
 * flex thumping as it springs back, a little higher the deeper and more in
 * rhythm (`power`, 0–1).
 */
export function pump(power: number) {
  const t = at(0);
  const k = 0.4 + 0.6 * power;
  burst(t, 0.2, 0.04 * k, "bandpass", 600 + power * 300, 1500 + power * 500, 1.1);
  tone(t, 0.1, 0.06 * k, "sine", 95 + power * 30, 60);
}

/** The run's last seconds: a soft tick each, a touch brighter at the very end. */
export function hurry(n: number) {
  const t = at(0);
  ring(t, 0.08, n <= 3 ? 0.06 : 0.04, "sine", n <= 3 ? 990 : 780, n <= 3 ? 990 : 780, 0, 0.15, 0.002);
}

/** The run's score counting up on the card: a tiny soft tick. */
export function tally() {
  ring(at(0), 0.05, 0.025, "sine", 1180 + Math.random() * 80, 1180, 0, 0.1, 0.002);
}
