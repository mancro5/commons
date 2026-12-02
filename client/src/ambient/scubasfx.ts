// The dive's sounds, synthesised like the rest. Under the water everything's
// muffled and close: your own breath through the regulator (a hiss in, a
// rush of bubbles out), the pond's low murmur all round, the harpoon's
// pneumatic thump and its line hissing out. And the things you'd rather not
// hear: your own heart, louder the nearer something is; the Wels catfish's
// groan, far down in the dark, felt more than heard; the rush of water as it
// comes for you.

import { at, burst, drone, hit, mode, pick, play, render, sfxOut, sfxScale, tone } from "./sfx";

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

/** Adds a sine gliding from `f0` to `f1` Hz over `len` s, swelling in and dying away: a bubble. */
function glide(d: Float32Array, sr: number, t0: number, len: number, f0: number, f1: number, amp: number) {
  const start = Math.floor(t0 * sr);
  const n = Math.floor(len * sr);
  let ph = Math.random() * Math.PI * 2;
  for (let i = 0; i < n && start + i < d.length; i++) {
    const x = i / n;
    ph += (2 * Math.PI * f0 * Math.pow(f1 / f0, x)) / sr;
    d[start + i] += amp * Math.sin(Math.PI * Math.min(1, x * 1.2)) * Math.exp(-3 * x) * Math.sin(ph);
  }
}

/** Noise through a one-pole low-pass, shaped by `env(x)` (0–1 through it). */
function rumble(d: Float32Array, sr: number, t0: number, len: number, cut: number, amp: number, env: (x: number) => number) {
  const start = Math.floor(t0 * sr);
  const n = Math.floor(len * sr);
  const k = 1 - Math.exp((-2 * Math.PI * cut) / sr);
  let lp = 0;
  for (let i = 0; i < n && start + i < d.length; i++) {
    lp += k * (Math.random() * 2 - 1 - lp);
    d[start + i] += amp * env(i / n) * lp;
  }
}

// ---- all round you --------------------------------------------------------------

function renderMurmur(): AudioBuffer {
  // Eight seconds of the pond: a deep, slowly breathing hum, looped.
  return render(8, (d, sr) => {
    rumble(d, sr, 0, 8, 120, 1, (x) => 0.7 + 0.3 * Math.sin(x * Math.PI * 4));
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      d[i] += 0.25 * Math.sin(2 * Math.PI * 41 * t) * (0.6 + 0.4 * Math.sin((2 * Math.PI * t) / 8));
    }
  });
}

/** The pond all round you, till the function it returns fades it away. */
export function murmur(): () => void {
  return drone(pick("scuba-murmur", renderMurmur, 1), 0.34, 700);
}

// ---- your breath ------------------------------------------------------------------

function renderInhale(): AudioBuffer {
  return render(1.1, (d, sr) => {
    // The regulator's hiss as the valve opens, swelling and closing.
    const n = d.length;
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const x = i / n;
      const s = Math.random() * 2 - 1;
      lp += 0.35 * (s - lp);
      d[i] += (s - lp) * Math.pow(Math.sin(Math.PI * x), 1.5) * 0.6;
    }
    hit(d, sr, 0, 0.01, 0.25, 0.8);
  });
}

function renderExhale(): AudioBuffer {
  return render(1.3, (d, sr) => {
    // Bubbles rolling up past the mask: a burst, then trailing off.
    rumble(d, sr, 0, 0.5, 300, 0.4, (x) => Math.sin(Math.PI * x));
    for (let k = 0; k < 26; k++) {
      const t = Math.pow(k / 26, 1.6) * 1.1;
      glide(d, sr, t, rand(0.025, 0.06), rand(380, 900), rand(900, 1900), rand(0.25, 0.6) * (1 - t / 1.3));
    }
  });
}

/** A breath: in through the regulator, out in bubbles (faster and shakier as the air runs low, or something's near). */
export function breathe(fear = 0) {
  const t = at(0);
  play(pick("scuba-in", renderInhale, 3), t, 0.16 + fear * 0.06, { lowpass: 2600, rate: 1 + fear * 0.25 });
  play(pick("scuba-out", renderExhale, 4), t + 1.05 - fear * 0.4, 0.2, { lowpass: 3200, rate: 1 + fear * 0.15 });
}

function renderBubble(): AudioBuffer {
  return render(0.12, (d, sr) => glide(d, sr, 0, 0.09, rand(500, 900), rand(1300, 2400), 0.8));
}

/** A bubble rising past. */
export function bubble(vol = 0.5) {
  play(pick("scuba-bubble", renderBubble, 6), at(0), 0.12 * vol, { lowpass: 3000 });
}

// ---- in and out of the water ------------------------------------------------------

/** Wading in, then going under: the splash, and the world closing over you. */
export function goUnder() {
  const t = at(0);
  burst(t, 0.35, 0.18, "bandpass", 1500, 500, 0.8);
  burst(t + 0.5, 0.8, 0.22, "lowpass", 1800, 160, 0.7);
  for (let k = 0; k < 8; k++) tone(t + 0.55 + k * 0.06, 0.06, 0.05, "sine", rand(500, 800), rand(1200, 1800));
}

/** Breaking the surface again: a gasp of air and water running off. */
export function surface() {
  const t = at(0);
  burst(t, 0.4, 0.2, "highpass", 900, 3000, 0.7);
  burst(t + 0.1, 0.9, 0.12, "bandpass", 2400, 900, 1.2);
}

// ---- the harpoon ------------------------------------------------------------------

function renderFire(): AudioBuffer {
  return render(0.7, (d, sr) => {
    // The gas let go behind the shaft: a hard thump, a rush, the line hissing out.
    hit(d, sr, 0, 0.03, 1, 0.3);
    mode(d, sr, 0, 72, 0.12, 1);
    mode(d, sr, 0, 180, 0.05, 0.5);
    rumble(d, sr, 0.01, 0.6, 1800, 0.35, (x) => Math.exp(-4 * x));
  });
}

/** The harpoon away (`tier` 0–2: the better, the harder it kicks). */
export function harpoon(tier: number) {
  play(pick("scuba-fire", renderFire, 3), at(0), 0.35 + tier * 0.08, { lowpass: 2200, rate: 1 + tier * 0.12 });
}

/** It struck something soft (a fish, the catfish), or the bottom. */
export function thunk(soft: boolean) {
  const t = at(0);
  if (soft) {
    burst(t, 0.12, 0.2, "lowpass", 700, 200, 0.9);
    tone(t, 0.1, 0.08, "sine", 160, 70);
  } else {
    burst(t, 0.08, 0.16, "bandpass", 1600, 900, 2);
    tone(t, 0.18, 0.06, "triangle", 520, 480);
  }
}

/** Reeling the line back in. */
export function reel() {
  burst(at(0), 0.25, 0.05, "bandpass", 1200, 2400, 3);
}

/** Got it: a bright, muffled little chime (higher, and more of it, the rarer). */
export function collect(rarity: number) {
  const t = at(0);
  const notes = [523, 659, 784, 1047, 1319, 1568].slice(0, 2 + Math.min(4, rarity));
  notes.forEach((hz, i) => tone(t + i * 0.07, 0.3, 0.07, "triangle", hz));
  bubble(0.6);
}

// ---- fear -------------------------------------------------------------------------

function renderBeat(): AudioBuffer {
  return render(0.5, (d, sr) => {
    for (const [t, a] of [[0, 1], [0.17, 0.7]]) {
      mode(d, sr, t, 52, 0.07, a);
      mode(d, sr, t, 90, 0.04, a * 0.5);
      hit(d, sr, t, 0.02, 0.2 * a, 0.1);
    }
  });
}

/** Your heart, in your ears (`k` 0–1: how hard it's going). */
export function heartbeat(k: number) {
  play(pick("scuba-beat", renderBeat, 2), at(0), 0.18 + k * 0.45, { lowpass: 400 });
}

function renderAlarm(): AudioBuffer {
  return render(0.5, (d, sr) => {
    for (const t of [0, 0.2]) mode(d, sr, t, 1760, 0.05, 0.5);
  });
}

/** The air gauge's warning beep. */
export function lowAir() {
  play(pick("scuba-alarm", renderAlarm, 1), at(0), 0.16, { lowpass: 2500 });
}

// ---- the Wels catfish -----------------------------------------------------------

function renderGroan(): AudioBuffer {
  return render(3.6, (d, sr) => {
    // A slow, wavering groan, far below hearing almost: a creaking hull, a whale gone wrong.
    const n = d.length;
    let ph = 0;
    let ph2 = 0;
    const base = rand(34, 46);
    for (let i = 0; i < n; i++) {
      const x = i / n;
      const t = i / sr;
      const f = base * (1 + 0.18 * Math.sin(t * 1.7) + 0.06 * Math.sin(t * 7.3) - 0.25 * x);
      ph += (2 * Math.PI * f) / sr;
      ph2 += (2 * Math.PI * f * 2.03) / sr;
      const env = Math.pow(Math.sin(Math.PI * x), 0.8);
      // (A grain to it, like something dragged.)
      const grain = 1 + 0.5 * Math.sin(2 * Math.PI * 23 * t) * Math.sin(2 * Math.PI * 3.1 * t);
      d[i] += env * grain * (0.8 * Math.tanh(2.5 * Math.sin(ph)) + 0.35 * Math.sin(ph2));
    }
    rumble(d, sr, 0, 3.6, 90, 0.5, (x) => Math.sin(Math.PI * x));
  });
}

/** It, somewhere in the dark (`near` 0–1: how close; `pan` which side). */
export function groan(near: number, pan = 0) {
  play(pick("scuba-groan", renderGroan, 3), at(0), 0.25 + near * 0.4, { lowpass: 260 + near * 500, pan, wet: 0.5 });
}

function renderLunge(): AudioBuffer {
  return render(1.4, (d, sr) => {
    // The water torn aside, rushing; under it a roar too low to be a voice.
    rumble(d, sr, 0, 1.3, 600, 1, (x) => Math.min(1, x * 6) * Math.exp(-2.2 * x));
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const x = i / d.length;
      ph += (2 * Math.PI * (70 - 30 * x)) / sr;
      d[i] += 0.6 * Math.exp(-3 * x) * Math.min(1, x * 10) * Math.tanh(3 * Math.sin(ph));
    }
  });
}

/** It's coming. */
export function lunge() {
  play(pick("scuba-lunge", renderLunge, 2), at(0), 0.55, { lowpass: 900, wet: 0.3 });
}

/** Its jaws closing on you (on the bag on your back): a crunch, the world jolted. */
export function bite() {
  const t = at(0);
  burst(t, 0.2, 0.4, "lowpass", 900, 120, 0.8);
  burst(t + 0.02, 0.1, 0.25, "bandpass", 2200, 700, 2);
  tone(t, 0.4, 0.2, "sine", 90, 38);
}

/** Struck, it thrashes away into the dark. */
export function thrash() {
  const t = at(0);
  for (let k = 0; k < 4; k++) burst(t + k * 0.09, 0.14, 0.18, "lowpass", 600, 150, 0.8);
  tone(t, 0.6, 0.12, "sawtooth", 60, 30);
}

/** Killed: a last shudder, and the deep going quiet. */
export function welsDies() {
  const t = at(0);
  burst(t, 1.2, 0.2, "lowpass", 400, 60, 0.7);
  tone(t, 1.6, 0.14, "sine", 70, 24);
}

// ---- the rest of the dark ---------------------------------------------------------

function renderCreak(): AudioBuffer {
  return render(2.2, (d, sr) => {
    // Something big settling, somewhere: wood or metal, groaning under weight.
    for (let k = 0; k < 14; k++) {
      const t = 0.1 + k * rand(0.08, 0.16);
      if (t > 2) break;
      hit(d, sr, t, 0.02, rand(0.2, 0.5), 0.2);
      mode(d, sr, t, rand(160, 320), 0.05, 0.4);
    }
  });
}

/** A sound from far off in the murk, from nothing you can see. */
export function creak() {
  play(pick("scuba-creak", renderCreak, 3), at(0), 0.18, { lowpass: 600, pan: rand(-0.8, 0.8), wet: 0.6 });
}

// ---- the pond's own sounds ---------------------------------------------------------

/** A duck, up on the surface: a quack, muffled by the water between (`near` 0–1). */
export function quack(near: number) {
  const t = at(0);
  for (const [dt, f] of [[0, 620], [0.16, 560]]) {
    tone(t + dt, 0.11, 0.025 + near * 0.05, "sawtooth", f, f * 0.72);
    burst(t + dt, 0.1, 0.02 + near * 0.03, "bandpass", 900, 700, 3);
  }
}

/** A frog breaking the surface for a breath: a little plip. */
export function plip() {
  tone(at(0), 0.07, 0.04, "sine", 700, 1500);
}

function renderShallows(): AudioBuffer {
  // Eight seconds of the shallows: water lapping over you, soft, bright with little bubbles.
  return render(8, (d, sr) => {
    rumble(d, sr, 0, 8, 900, 0.35, (x) => 0.6 + 0.4 * Math.sin(x * Math.PI * 6));
    for (let k = 0; k < 60; k++) glide(d, sr, rand(0, 7.9), rand(0.03, 0.07), rand(600, 1200), rand(1400, 2600), rand(0.1, 0.3));
  });
}

/**
 * The pond all round you, as deep as you are: the bright lapping of the
 * shallows giving way to the low murmur of the deep. `set` how much of each.
 */
export function ambience(): { set: (shallow: number, deep: number) => void; stop: () => void } {
  const out = sfxOut();
  if (!out) return { set: () => {}, stop: () => {} };
  const a = out.context as AudioContext;
  const layer = (buf: AudioBuffer, cut: number) => {
    const src = a.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const f = a.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = cut;
    const g = a.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(out);
    src.start();
    return { src, g };
  };
  const shallow = layer(pick("scuba-shallows", renderShallows, 1), 2400);
  const deep = layer(pick("scuba-murmur", renderMurmur, 1), 700);
  return {
    set: (s, d) => {
      const now = a.currentTime;
      const k = sfxScale();
      shallow.g.gain.setTargetAtTime(0.22 * s * k, now, 0.4);
      deep.g.gain.setTargetAtTime(0.4 * d * k, now, 0.4);
    },
    stop: () => {
      const now = a.currentTime;
      for (const l of [shallow, deep]) {
        l.g.gain.setTargetAtTime(0, now, 0.25);
        l.src.stop(now + 1.2);
      }
    },
  };
}

// ---- the lamp, the chest ------------------------------------------------------------

/** Your lamp stuttering: a dry electric buzz and clicks. */
export function lampFlicker() {
  const t = at(0);
  for (let i = 0; i < 4; i++) burst(t + i * rand(0.04, 0.11), 0.03, 0.06, "bandpass", 3200, 2600, 6);
  tone(t, 0.35, 0.025, "sawtooth", 120, 118);
}

/** Your lamp dying on you: a click, the whine running down. */
export function lampOut() {
  const t = at(0);
  burst(t, 0.05, 0.12, "bandpass", 1800, 1200, 4);
  tone(t, 0.6, 0.04, "sine", 2400, 300);
}

/** And back on. */
export function lampOn() {
  const t = at(0);
  burst(t, 0.04, 0.1, "bandpass", 2600, 2000, 5);
  tone(t + 0.02, 0.25, 0.03, "sine", 500, 2200);
}

/** Something huge has seen you: a slow swell far below hearing, and a held, sour note over it. */
export function dread(size: number) {
  const t = at(0);
  tone(t, 3.2, 0.08 + size * 0.05, "sine", 38, 30);
  tone(t + 0.3, 2.6, 0.02 + size * 0.015, "triangle", 233, 220);
  tone(t + 0.3, 2.6, 0.02 + size * 0.015, "triangle", 247, 252);
}

/** The pick in the lock: a tick as it turns (`set`: a tumbler dropping into place). */
export function pinTick(set: boolean) {
  const t = at(0);
  if (set) {
    burst(t, 0.06, 0.18, "bandpass", 2400, 1800, 5);
    tone(t, 0.12, 0.06, "triangle", 880, 1320);
  } else burst(t, 0.02, 0.04, "bandpass", 4000, 3600, 8);
}

/** A bobby pin snapping. */
export function pinBreak() {
  const t = at(0);
  burst(t, 0.05, 0.22, "highpass", 3000, 5000, 2);
  tone(t, 0.08, 0.05, "square", 1900, 600);
}

/** The lid giving, and gold inside. */
export function chestOpen() {
  const t = at(0);
  burst(t, 0.5, 0.12, "lowpass", 500, 260, 2);
  [784, 988, 1175, 1568, 1976].forEach((hz, i) => tone(t + 0.35 + i * 0.08, 0.5, 0.06, "triangle", hz));
  bubble(0.8);
}

/** A bubble plant's stream catching you: a rushing whoosh, rising. */
export function boost() {
  const t = at(0);
  burst(t, 0.45, 0.12, "bandpass", 500, 2400, 1.5);
  tone(t, 0.3, 0.03, "sine", 300, 900);
  bubble(0.7);
}

/** The gloom fish near: the light going out of the water, a falling, hollow drone. */
export function gloom() {
  const t = at(0);
  tone(t, 2.4, 0.06, "sine", 110, 55);
  tone(t, 2.4, 0.025, "triangle", 165, 82);
  burst(t, 1.6, 0.04, "lowpass", 400, 120, 1);
}

/** The treasure, opened: a low boom, a rising run of bright notes, a shimmer over it. */
export function chestFanfare() {
  const t = at(0);
  tone(t, 0.9, 0.12, "sine", 90, 45);
  burst(t, 0.6, 0.08, "lowpass", 900, 200, 1);
  const run = [392, 494, 587, 784, 988, 1175, 1568];
  run.forEach((hz, i) => tone(t + 0.15 + i * 0.07, 0.6, 0.05, "triangle", hz));
  [784, 988, 1175].forEach((hz) => tone(t + 0.75, 1.4, 0.04, "sine", hz));
  for (let i = 0; i < 10; i++) tone(t + 0.8 + i * 0.09, 0.2, 0.018, "sine", 2400 + Math.random() * 1600);
}

/** Suiting up on the bank: the wetsuit's zip, the tank's straps clicking shut, the mask snapping on. */
export function suitUp() {
  const t = at(0);
  burst(t, 0.35, 0.08, "bandpass", 2600, 4200, 3);
  burst(t + 0.55, 0.05, 0.12, "bandpass", 1800, 1400, 5);
  burst(t + 0.7, 0.05, 0.12, "bandpass", 1900, 1500, 5);
  tone(t + 0.95, 0.12, 0.05, "triangle", 700, 400);
}

/** It's right there: a shrieking stab of strings, a slam, a roar of water. */
export function jumpScare() {
  const t = at(0);
  for (const hz of [466, 494, 523, 740, 784]) tone(t, 0.9, 0.07, "sawtooth", hz * 1.02, hz);
  tone(t, 0.6, 0.2, "sine", 70, 30);
  burst(t, 0.9, 0.25, "lowpass", 1800, 300, 1);
  burst(t, 0.25, 0.12, "highpass", 3000, 6000, 1);
}

/** It's angry: a long tearing roar through the water, a deep shudder under it. */
export function roar() {
  const t = at(0);
  tone(t, 1.8, 0.16, "sawtooth", 95, 48);
  tone(t, 1.8, 0.09, "square", 61, 33);
  tone(t, 2.2, 0.2, "sine", 42, 26);
  burst(t, 1.6, 0.22, "lowpass", 900, 140, 1.2);
  burst(t + 0.1, 1.2, 0.08, "bandpass", 420, 180, 2);
}

/** Its eyes flaring as it looks at you: a thin, cold shimmer of a note. */
export function glare(pan = 0) {
  const t = at(0);
  tone(t, 0.7, 0.025 + Math.abs(pan) * 0, "sine", 1760, 1660);
  tone(t, 0.7, 0.02, "sine", 1865, 1790);
}

/** Its call, far off through the water as it comes: a long, low moan (the Abyssal's, deeper and longer, a groan under it). */
export function call(size: number, pan = 0) {
  void pan;
  const t = at(0);
  const big = size === 3;
  const f = big ? 70 : 130 - size * 18;
  tone(t, big ? 4.5 : 2.6, big ? 0.1 : 0.06, "sine", f * 1.4, f);
  tone(t + 0.4, big ? 4 : 2.2, big ? 0.06 : 0.03, "triangle", f * 2.1, f * 1.7);
  if (big) {
    tone(t + 1.2, 3.5, 0.08, "sawtooth", 41, 30);
    burst(t + 1, 3, 0.07, "lowpass", 300, 90, 1);
  }
}

/** The Abyssal's eye, opening right beside you in the dark: a wet click, a breath of water. */
export function eyeOpen(side = 0) {
  void side;
  const t = at(0);
  burst(t, 0.12, 0.12, "bandpass", 900, 600, 4);
  burst(t + 0.05, 0.6, 0.06, "lowpass", 400, 150, 1);
  tone(t, 1.2, 0.05, "sine", 55, 40);
}

/** The bottom beneath you stirring: a deep grinding rumble. */
export function stir() {
  const t = at(0);
  burst(t, 1.1, 0.2, "lowpass", 160, 60, 1);
  tone(t, 1.1, 0.12, "sine", 48, 34);
}

/** Something huge gathering speed off in the dark to one side: a rising rush of water. */
export function charge() {
  const t = at(0);
  burst(t, 1.5, 0.18, "bandpass", 200, 900, 1.2);
  tone(t, 1.5, 0.08, "sawtooth", 60, 110);
}

/** A flare struck: a fizz, and its hiss burning on. */
export function flare() {
  const t = at(0);
  burst(t, 0.15, 0.2, "highpass", 3000, 2000, 1);
  burst(t + 0.1, 1.4, 0.06, "bandpass", 2400, 1800, 2);
}

/** The sonar: a bright ping, echoing back off the dark. */
export function sonar() {
  const t = at(0);
  tone(t, 0.5, 0.09, "sine", 1480, 1460);
  tone(t + 0.35, 0.4, 0.04, "sine", 1480, 1440);
  tone(t + 0.7, 0.35, 0.02, "sine", 1480, 1420);
}

/** A breath from an air pocket: a deep gulp and bubbles. */
export function gulp() {
  const t = at(0);
  tone(t, 0.25, 0.1, "sine", 180, 90);
  bubble(0.9);
}

/** Its tail lashing into you: a heavy, wet slap. */
export function whip() {
  const t = at(0);
  burst(t, 0.18, 0.35, "lowpass", 1400, 300, 1);
  tone(t, 0.25, 0.15, "sine", 90, 40);
}

/** A switch: the lamp, off or on. */
export function click() {
  burst(at(0), 0.03, 0.1, "bandpass", 2400, 2000, 6);
}

/** Holding your breath: the regulator going quiet, one last soft hiss. */
export function holdBreath() {
  burst(at(0), 0.25, 0.04, "highpass", 2500, 4000, 1);
}

/** Thunder, far above, muffled through the water: a long low roll. */
export function thunder() {
  const t = at(0);
  burst(t, 3.2, 0.22, "lowpass", 220, 50, 1);
  burst(t + 0.15, 1.4, 0.12, "lowpass", 400, 90, 1);
  tone(t, 2.5, 0.06, "sine", 45, 28);
}

/** A vent erupting: a roar of gas and boiling bubbles. */
export function erupt() {
  const t = at(0);
  burst(t, 2.6, 0.22, "lowpass", 700, 200, 1);
  for (let i = 0; i < 12; i++) bubble(0.5);
  tone(t, 2.6, 0.05, "sawtooth", 50, 42);
}

/** The Abyssal, close in the dark: a dry, wet clicking, like something tasting the water. */
export function levClick(near = 0.5) {
  const t = at(0);
  const n = 3 + Math.floor(Math.random() * 5);
  for (let i = 0; i < n; i++) burst(t + i * (0.05 + Math.random() * 0.05), 0.02, 0.05 + near * 0.12, "bandpass", 1600 + Math.random() * 900, 1200, 8);
  tone(t, 0.5, 0.02 + near * 0.04, "sine", 70, 52);
}

/** Its lights going out, all at once: a long indrawn hiss, the water sucked in toward it. */
export function lightsOut() {
  const t = at(0);
  burst(t, 1.1, 0.18, "bandpass", 300, 1400, 1.5);
  tone(t, 1.2, 0.1, "sine", 38, 60);
  tone(t + 0.2, 1, 0.03, "triangle", 880, 830);
}

/** Hurt: a sharp, muffled breath through the regulator, a grunt of pain. */
export function wince(k = 1) {
  const t = at(0);
  burst(t, 0.18, 0.08 + k * 0.08, "bandpass", 700, 400, 2);
  tone(t, 0.25, 0.04 + k * 0.04, "triangle", 220, 140);
  bubble(0.6);
}

/** The harpoon biting into the bottom and the line snapping taut: a clank, a twang. */
export function grappleLatch() {
  const t = at(0);
  burst(t, 0.06, 0.22, "bandpass", 1400, 900, 4);
  tone(t, 0.08, 0.06, "square", 320, 180);
  tone(t + 0.03, 0.35, 0.05, "triangle", 196, 210);
  tone(t + 0.03, 0.35, 0.03, "sine", 392, 420);
}

/** The reel winding you in: one tick of its ratchet. */
export function reelTick() {
  burst(at(0), 0.015, 0.05, "bandpass", 3200, 2800, 8);
}
