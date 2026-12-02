// What lives in a pond, beyond what a diver can take home: the life that
// makes the shallows a happy place and the deep a place you'd rather not be.
//
// In the sunlit shallows: light dappling the bottom, ducks paddling on the
// surface overhead (now and then one tips up, tail in the air, to dabble),
// frogs kicking their way up for air and back, wriggling knots of tadpoles,
// water beetles diving with a silver bubble of air on their backs, snails
// on the rocks, crayfish on the bottom that back off from you, shoals of
// little fry (they keep together, scatter when something comes, and gather
// again), and in the bigger ponds a turtle paddling slowly by.
//
// Further down there's less of all that, and then none. Dead branches reach
// up out of the mud like hands. Eels live in holes in the bottom of the deep
// parts: two pale points in the dark, a head that slides out to look at you
// and pulls back in as you come. Specks of something drift there, glowing
// faintly, going out.

import * as fx from "../ambient/scubasfx";

export type Size = "small" | "medium" | "large";

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

interface Fry {
  x: number;
  y: number;
  vx: number;
  vy: number;
  shoal: number;
  shine: number;
  eaten: boolean;
}

interface Shoal {
  /** Where it's heading, and how scattered it is. */
  gx: number;
  gy: number;
  scatter: number;
  hue: number;
}

interface Duck {
  x: number;
  vx: number;
  dabble: number;
  next: number;
  white: boolean;
}

interface Frog {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kick: number;
  goal: number;
}

interface Tadpole {
  x: number;
  y: number;
  ph: number;
  cx: number;
  cy: number;
}

interface Beetle {
  x: number;
  y: number;
  vy: number;
  down: boolean;
  wait: number;
}

interface Crayfish {
  x: number;
  vx: number;
  dir: number;
  back: number;
  claw: number;
}

interface Snail {
  x: number;
  y: number;
  dir: number;
}

interface Eel {
  x: number;
  y: number;
  /** How far out of its hole (0 hidden, 1 its head out, 2 off swimming), and its timer. */
  out: number;
  want: number;
  timer: number;
  dir: number;
}

interface Branch {
  x: number;
  y: number;
  h: number;
  lean: number;
  seed: number;
}

export interface You {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export class PondLife {
  readonly fry: Fry[] = [];
  private shoals: Shoal[] = [];
  private ducks: Duck[] = [];
  private frogs: Frog[] = [];
  private tadpoles: Tadpole[] = [];
  private beetles: Beetle[] = [];
  private crays: Crayfish[] = [];
  private snails: Snail[] = [];
  private eels: Eel[] = [];
  private branches: Branch[] = [];
  private turtle: { x: number; y: number; vx: number; vy: number; paddle: number } | null = null;
  private specks: { x: number; y: number; ph: number }[] = [];
  private nextQuack = 6;

  constructor(
    private R: () => number,
    private W: number,
    private maxBed: number,
    private bedAt: (x: number) => number,
    size: Size,
  ) {
    const shallowX = (lo: number, hi: number) => {
      // (Somewhere along the pond where the bottom's no deeper than `hi` of it.)
      for (let k = 0; k < 40; k++) {
        const x = 30 + R() * (W - 60);
        const d = bedAt(x) / maxBed;
        if (d >= lo && d <= hi) return x;
      }
      return 40 + R() * 100;
    };
    // Shoals of fry, in the upper water.
    const shoals = size === "small" ? 4 : size === "medium" ? 4 : 5;
    for (let s = 0; s < shoals; s++) {
      const x = shallowX(0, 0.45);
      this.shoals.push({ gx: x, gy: 30 + R() * 50, scatter: 0, hue: R() });
      const n = 8 + Math.floor(R() * 10);
      for (let i = 0; i < n; i++) this.fry.push({ x: x + (R() - 0.5) * 30, y: 40 + (R() - 0.5) * 20, vx: 0, vy: 0, shoal: s, shine: R(), eaten: false });
    }
    // Ducks on the surface over the shallows.
    for (let i = 0; i < (size === "large" ? 4 : 3); i++) this.ducks.push({ x: shallowX(0, 0.4), vx: (R() - 0.5) * 8, dabble: 0, next: 3 + R() * 10, white: R() < 0.3 });
    for (let i = 0; i < 4; i++) {
      const x = shallowX(0, 0.3);
      this.frogs.push({ x, y: bedAt(x) - 10, vx: 0, vy: 0, kick: 0, goal: 0 });
    }
    for (let k = 0; k < 3; k++) {
      const cx = shallowX(0, 0.3);
      const cy = bedAt(cx) - 12 - R() * 10;
      for (let i = 0; i < 12; i++) this.tadpoles.push({ x: cx, y: cy, ph: R() * 6, cx, cy });
    }
    for (let i = 0; i < 3; i++) {
      const x = shallowX(0, 0.35);
      this.beetles.push({ x, y: 8, vy: 0, down: true, wait: R() * 3 });
    }
    for (let i = 0; i < (size === "small" ? 3 : 5); i++) this.crays.push({ x: shallowX(0.1, 0.6), vx: 0, dir: R() < 0.5 ? 1 : -1, back: 0, claw: R() * 6 });
    for (let i = 0; i < 6; i++) {
      const x = shallowX(0, 0.5);
      this.snails.push({ x, y: bedAt(x) - 1, dir: R() < 0.5 ? 1 : -1 });
    }
    if (size !== "small") {
      const x = shallowX(0.15, 0.4);
      this.turtle = { x, y: bedAt(x) * 0.6, vx: 6, vy: 0, paddle: 0 };
      // The deep: branches like hands, eels in their holes, glowing specks.
      for (let i = 0; i < (size === "large" ? 14 : 8); i++) {
        const x = shallowX(0.55, 1);
        this.branches.push({ x, y: bedAt(x), h: 30 + R() * 60, lean: (R() - 0.5) * 0.8, seed: R() * 1000 });
      }
      for (let i = 0; i < (size === "large" ? 6 : 3); i++) {
        const x = shallowX(0.6, 1);
        this.eels.push({ x, y: bedAt(x), out: 0, want: 0, timer: 2 + R() * 6, dir: R() < 0.5 ? 1 : -1 });
      }
      for (let i = 0; i < (size === "large" ? 60 : 30); i++) {
        const x = R() * W;
        const deep = bedAt(x);
        if (deep / maxBed < 0.5) continue;
        this.specks.push({ x, y: lerp(maxBed * 0.5, deep - 5, R()), ph: R() * 6 });
      }
    }
  }

  /** Something big at (x, y) (a predator fish, the catfish, you darting): the fry near it scatter. */
  scare(x: number, y: number, r: number) {
    for (const s of this.shoals) if (Math.hypot(s.gx - x, s.gy - y) < r * 1.6) s.scatter = 1;
    for (const f of this.fry) {
      if (f.eaten) continue;
      const dx = f.x - x;
      const dy = f.y - y;
      const d = Math.hypot(dx, dy);
      if (d < r && d > 0) {
        f.vx += (dx / d) * 120;
        f.vy += (dy / d) * 120;
      }
    }
  }

  /** The nearest fry to (x, y) within `r`, for a hunter to go after. */
  prey(x: number, y: number, r: number): Fry | null {
    let best: Fry | null = null;
    let bd = r;
    for (const f of this.fry) {
      if (f.eaten) continue;
      const d = Math.hypot(f.x - x, f.y - y);
      if (d < bd) {
        bd = d;
        best = f;
      }
    }
    return best;
  }

  step(dt: number, t: number, you: You) {
    const R = this.R;
    const fast = Math.hypot(you.vx, you.vy) > 40;
    // The shoals: each a loose cloud round a point that wanders the shallows.
    this.shoals.forEach((s, i) => {
      s.scatter = Math.max(0, s.scatter - dt * 0.4);
      const toYou = Math.hypot(s.gx - you.x, s.gy - you.y);
      if (toYou < (fast ? 90 : 55)) {
        // Away from you, the whole lot.
        s.gx += (Math.sign(s.gx - you.x) || 1) * 60 * dt;
        s.gy += (Math.sign(s.gy - you.y) || 1) * 20 * dt;
        s.scatter = Math.max(s.scatter, fast ? 1 : 0.5);
      } else {
        s.gx += Math.sin(t * 0.13 + i * 2) * 14 * dt;
        s.gy += Math.cos(t * 0.17 + i) * 8 * dt;
      }
      s.gx = clamp(s.gx, 30, this.W - 30);
      s.gy = clamp(s.gy, 16, Math.min(this.maxBed * 0.45, this.bedAt(s.gx) - 16));
    });
    for (const f of this.fry) {
      if (f.eaten) continue;
      const s = this.shoals[f.shoal];
      // Keep near the shoal (looser when scattered), each a little off to one side, flickering about.
      const k = 1.2 - s.scatter;
      let ax = (s.gx + Math.sin(t * 1.1 + f.shine * 20) * 12 - f.x) * k + Math.sin(t * 3 + f.shine * 40) * 20;
      let ay = (s.gy + Math.cos(t * 0.9 + f.shine * 30) * 6 - f.y) * k + Math.cos(t * 2.6 + f.shine * 50) * 10;
      const dx = f.x - you.x;
      const dy = f.y - you.y;
      const d = Math.hypot(dx, dy);
      if (d < 36 && d > 0) {
        ax += (dx / d) * 500;
        ay += (dy / d) * 500;
      }
      f.vx = clamp((f.vx + ax * dt) * Math.exp(-dt * 1.5), -70, 70);
      f.vy = clamp((f.vy + ay * dt) * Math.exp(-dt * 1.5), -45, 45);
      f.x = clamp(f.x + f.vx * dt, 8, this.W - 8);
      f.y = clamp(f.y + f.vy * dt, 8, this.bedAt(f.x) - 6);
    }
    // Ducks: paddling about overhead; now and then tipping up to dabble (and quacking about it).
    for (const d of this.ducks) {
      d.next -= dt;
      if (d.dabble > 0) d.dabble = Math.max(0, d.dabble - dt);
      else if (d.next <= 0) {
        d.next = 6 + R() * 12;
        d.dabble = 2.2;
      }
      if (Math.abs(d.x - you.x) < 40 && you.y < 50) d.vx = Math.sign(d.x - you.x || 1) * 16;
      d.vx = lerp(d.vx, Math.sin(t * 0.2 + d.x) * 6, dt * 0.5);
      d.x = clamp(d.x + d.vx * dt, 20, this.W - 20);
    }
    this.nextQuack -= dt;
    if (this.nextQuack <= 0) {
      this.nextQuack = 8 + R() * 14;
      const near = this.ducks.reduce((m, d) => Math.min(m, Math.hypot(d.x - you.x, you.y)), 9999);
      if (near < 260) fx.quack(clamp(1 - near / 260, 0, 1));
    }
    // Frogs: up to the surface for a breath in kicks, and back down to the bottom.
    for (const f of this.frogs) {
      f.kick = Math.max(0, f.kick - dt);
      const floor = this.bedAt(f.x) - 4;
      if (f.kick <= 0 && R() < dt * 1.2) {
        if (f.goal === 0) f.goal = f.y > 30 ? -1 : 1;
        f.vy += f.goal * (30 + R() * 20);
        f.vx += (R() - 0.5) * 30;
        f.kick = 0.5;
        if (Math.hypot(f.x - you.x, f.y - you.y) < 50) f.vx += Math.sign(f.x - you.x || 1) * 40;
      }
      f.vx *= Math.exp(-dt * 2);
      f.vy = f.vy * Math.exp(-dt * 2) + 3 * dt;
      f.x = clamp(f.x + f.vx * dt, 20, this.W - 20);
      f.y = clamp(f.y + f.vy * dt, 3, floor);
      if (f.y <= 4) {
        f.goal = 1;
        if (R() < dt * 2) fx.plip();
      } else if (f.y >= floor - 1) f.goal = -1;
    }
    for (const p of this.tadpoles) {
      p.ph += dt * 9;
      p.x += Math.cos(p.ph * 0.13) * 8 * dt + (p.cx - p.x) * 0.4 * dt;
      p.y += Math.sin(p.ph * 0.17) * 6 * dt + (p.cy - p.y) * 0.4 * dt;
      if (Math.hypot(p.x - you.x, p.y - you.y) < 26) {
        p.x += Math.sign(p.x - you.x) * 30 * dt;
        p.y += Math.sign(p.y - you.y) * 20 * dt;
      }
    }
    // Water beetles: down from the surface with their air, about the bottom, back up for more.
    for (const b of this.beetles) {
      b.wait -= dt;
      if (b.wait > 0) continue;
      const floor = this.bedAt(b.x) - 4;
      b.vy = b.down ? 26 : -34;
      b.y += b.vy * dt;
      b.x += Math.sin(t * 4 + b.x) * 10 * dt;
      if (b.down && b.y >= floor) {
        b.down = false;
        b.wait = 1.5 + R() * 3;
      } else if (!b.down && b.y <= 4) {
        b.down = true;
        b.wait = 1 + R() * 3;
      }
    }
    // Crayfish: picking about the bottom, claws working; backing off fast from you.
    for (const c of this.crays) {
      c.claw += dt * 4;
      const near = Math.hypot(c.x - you.x, this.bedAt(c.x) - you.y) < 40;
      if (near) {
        c.back = 0.6;
        c.dir = Math.sign(you.x - c.x) || 1;
      }
      c.back = Math.max(0, c.back - dt);
      c.vx = c.back > 0 ? -c.dir * 60 : Math.sin(t * 0.7 + c.claw) > 0.6 ? c.dir * 8 : 0;
      c.x = clamp(c.x + c.vx * dt, 20, this.W - 20);
      if (R() < dt * 0.1) c.dir *= -1;
    }
    for (const s of this.snails) {
      s.x += s.dir * 0.6 * dt;
      s.y = this.bedAt(s.x) - 1;
    }
    const tt = this.turtle;
    if (tt) {
      tt.paddle += dt * 2.2;
      const goalY = this.maxBed * (0.25 + 0.1 * Math.sin(t * 0.07));
      tt.vy = lerp(tt.vy, (goalY - tt.y) * 0.3, dt);
      if (Math.hypot(tt.x - you.x, tt.y - you.y) < 50) tt.vy -= 10 * dt;
      if (tt.x < 60 || tt.x > this.W * 0.5) tt.vx = Math.abs(tt.vx) * (tt.x < 60 ? 1 : -1);
      tt.x += tt.vx * dt;
      tt.y = clamp(tt.y + tt.vy * dt, 20, this.bedAt(tt.x) - 14);
    }
    // Eels: out to look at you when you're near (but not too near), and back in.
    for (const e of this.eels) {
      e.timer -= dt;
      const d = Math.hypot(e.x - you.x, e.y - you.y);
      if (d < 40) e.want = 0;
      else if (e.timer <= 0) {
        e.timer = 3 + R() * 6;
        e.want = d < 160 ? (R() < 0.75 ? 1 : 0) : R() < 0.3 ? 1 : 0;
        e.dir = you.x > e.x ? 1 : -1;
      }
      e.out = lerp(e.out, e.want, Math.min(1, dt * (e.want < e.out ? 8 : 0.8)));
    }
  }

  /** In the water, behind you: everything but what glows. */
  draw(g: CanvasRenderingContext2D, cx: number, cy: number, VW: number, VH: number, t: number, depthAt: (y: number) => number) {
    const on = (x: number, y: number, m = 30) => x > cx - m && x < cx + VW + m && y > cy - m && y < cy + VH + m;
    const px = (c: string, x: number, y: number, w = 1, h = 1) => {
      g.fillStyle = c;
      g.fillRect(Math.round(x - cx), Math.round(y - cy), w, h);
    };
    const dim = (base: number[], y: number) => {
      const d = depthAt(y);
      return `rgb(${base.map((v) => Math.round(v * (1 - d * 0.85))).join(",")})`;
    };
    // Sunlight dappling the shallow bottom, wavering.
    g.save();
    g.globalCompositeOperation = "lighter";
    for (let sx = 0; sx < VW; sx += 3) {
      const x = cx + sx;
      const by = this.bedAt(x);
      const d = depthAt(by);
      if (d > 0.4 || by - cy < 0 || by - cy > VH) continue;
      const k = 1 - d / 0.4;
      const wav = Math.sin(x * 0.09 + t * 1.7) + Math.sin(x * 0.23 - t * 2.3) + Math.sin(x * 0.05 + t * 0.9);
      if (wav > 1.2) {
        g.fillStyle = `rgba(255,250,200,${0.18 * k * (wav - 1.2)})`;
        g.fillRect(sx, Math.round(by - cy), 3, 2 + Math.round(wav));
      }
    }
    g.restore();
    // Branches, reaching up out of the mud in the deep.
    for (const b of this.branches) {
      if (!on(b.x, b.y - b.h, b.h + 20)) continue;
      g.strokeStyle = dim([60, 50, 40], b.y);
      g.lineWidth = 2;
      const limb = (x: number, y: number, a: number, len: number, depth: number, seed: number) => {
        const ex = x + Math.cos(a) * len;
        const ey = y + Math.sin(a) * len;
        g.beginPath();
        g.moveTo(x - cx, y - cy);
        g.lineTo(ex - cx, ey - cy);
        g.stroke();
        if (depth <= 0) return;
        g.lineWidth = Math.max(1, depth - 1);
        const s1 = Math.sin(seed * 12.9) * 0.5;
        limb(ex, ey, a - 0.5 + s1 * 0.3, len * 0.62, depth - 1, seed * 1.7 + 1);
        limb(ex, ey, a + 0.45 + s1 * 0.4, len * 0.55, depth - 1, seed * 2.3 + 2);
      };
      limb(b.x, b.y, -Math.PI / 2 + b.lean, b.h * 0.45, 3, b.seed);
    }
    // Eel holes: dark mouths in the mud; an eel's head and neck, out as far as it's come.
    for (const e of this.eels) {
      if (!on(e.x, e.y)) continue;
      g.fillStyle = "rgba(0,0,0,0.85)";
      g.beginPath();
      g.ellipse(e.x - cx, e.y - cy - 1, 5, 2.5, 0, 0, Math.PI * 2);
      g.fill();
      if (e.out < 0.05) continue;
      g.strokeStyle = "#2e3428";
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(e.x - cx, e.y - cy);
      const len = 18 * e.out;
      for (let k = 1; k <= 6; k++) {
        const f = k / 6;
        g.lineTo(e.x - cx + e.dir * f * len * 0.5 + Math.sin(t * 3 + f * 5) * 2 * f, e.y - cy - f * len);
      }
      g.stroke();
    }
    // Snails on the bottom and rocks.
    for (const s of this.snails) {
      if (!on(s.x, s.y)) continue;
      px(dim([150, 110, 70], s.y), s.x - 2, s.y - 3, 3, 3);
      px(dim([200, 170, 120], s.y), s.x - 1, s.y - 2, 1, 1);
      px(dim([120, 120, 100], s.y), s.x + s.dir, s.y - 1, 2, 1);
    }
    // Crayfish: a brown-red body, tail, two claws out front.
    for (const c of this.crays) {
      const y = this.bedAt(c.x);
      if (!on(c.x, y)) continue;
      const col = dim([150, 60, 40], y);
      px(col, c.x - 4, y - 3, 7, 2);
      px(col, c.x - c.dir * 5, y - 2, 2, 2);
      const open = Math.sin(c.claw) > 0 ? 1 : 0;
      px(col, c.x + c.dir * 4, y - 4 - open, 2, 1);
      px(col, c.x + c.dir * 4, y - 2 + open, 2, 1);
      px(dim([30, 20, 20], y), c.x + c.dir * 2, y - 4, 1, 1);
    }
    // Tadpoles: a dot and a wiggle.
    for (const p of this.tadpoles) {
      if (!on(p.x, p.y)) continue;
      px("#1c1a18", p.x, p.y, 2, 2);
      px("#3a3630", p.x - Math.sign(Math.cos(p.ph * 0.13)) * 2, p.y + (Math.sin(p.ph) > 0 ? 1 : 0), 2, 1);
    }
    // Water beetles, their bubble of air shining on their backs.
    for (const b of this.beetles) {
      if (!on(b.x, b.y)) continue;
      px("#1a1c14", b.x - 1, b.y - 1, 3, 3);
      px("rgba(220,240,255,0.9)", b.x, b.y - 2, 2, 1);
    }
    // Frogs: green, legs kicking out behind on each stroke.
    for (const f of this.frogs) {
      if (!on(f.x, f.y)) continue;
      const kick = f.kick > 0.3 ? 3 : 1;
      const up = f.vy < 0;
      px("#3f8a3a", f.x - 2, f.y - 2, 5, 4);
      px("#7ac862", f.x - 1, f.y - 2, 3, 1);
      px("#ffe070", f.x - 2 + (up ? 0 : 0), f.y - (up ? 2 : -1), 1, 1);
      px("#2f6a2a", f.x - 3 - kick, f.y + (up ? 2 : -2), 2 + kick, 1);
      px("#2f6a2a", f.x + 2, f.y + (up ? 2 : -2), 2 + kick, 1);
    }
    // The turtle.
    const tt = this.turtle;
    if (tt && on(tt.x, tt.y)) {
      const dir = tt.vx >= 0 ? 1 : -1;
      const paddle = Math.sin(tt.paddle) > 0 ? 1 : -1;
      px(dim([90, 110, 60], tt.y), tt.x - 7, tt.y - 4, 14, 6);
      px(dim([120, 140, 80], tt.y), tt.x - 5, tt.y - 4, 10, 1);
      px(dim([70, 90, 50], tt.y), tt.x - 3, tt.y - 2, 2, 2);
      px(dim([70, 90, 50], tt.y), tt.x + 1, tt.y - 2, 2, 2);
      px(dim([110, 130, 80], tt.y), tt.x + dir * 8, tt.y - 2, 3, 3);
      px(dim([20, 20, 20], tt.y), tt.x + dir * 9 + (dir > 0 ? 1 : 0), tt.y - 2, 1, 1);
      px(dim([100, 120, 70], tt.y), tt.x + dir * 4, tt.y + 2 + paddle, 3, 2);
      px(dim([100, 120, 70], tt.y), tt.x - dir * 5, tt.y + 2 - paddle, 3, 2);
    }
    // The fry: silver slips, a glint now and then.
    for (const f of this.fry) {
      if (f.eaten || !on(f.x, f.y)) continue;
      const right = f.vx >= 0 ? 1 : -1;
      px(dim([190, 210, 205], f.y), f.x - 1, f.y, 3, 1);
      px(dim([140, 160, 160], f.y), f.x - right * 2, f.y, 1, 1);
      if (Math.sin(t * 6 + f.shine * 30) > 0.92) px("#ffffff", f.x, f.y, 1, 1);
    }
  }

  /** The ducks, overhead on the surface (seen from below: their bodies, feet paddling, one tipped up to dabble). */
  drawSurface(g: CanvasRenderingContext2D, cx: number, cy: number, VW: number, t: number) {
    const sy = -cy;
    for (const d of this.ducks) {
      const x = Math.round(d.x - cx);
      if (x < -20 || x > VW + 20) continue;
      const dir = d.vx >= 0 ? 1 : -1;
      g.fillStyle = d.white ? "#e8e4d8" : "#6a5038";
      if (d.dabble > 0) {
        // Tipped up: the head and neck down under the water, bubbles off it.
        const k = Math.sin((1 - d.dabble / 2.2) * Math.PI);
        g.fillRect(x - 5, Math.round(sy - 1), 10, 3);
        g.fillRect(x + dir * 3, Math.round(sy + 1), 3, Math.round(3 + k * 6));
        g.fillStyle = "#2a6a3a";
        g.fillRect(x + dir * 3, Math.round(sy + 3 + k * 6), 3, 3);
        g.fillStyle = "#f0a030";
        g.fillRect(x + dir * (dir > 0 ? 5 : 3) - (dir > 0 ? 0 : 1), Math.round(sy + 5 + k * 6), 2, 1);
      } else g.fillRect(x - 6, Math.round(sy - 1), 12, 3);
      // Its orange feet, paddling.
      const p = Math.sin(t * 9 + d.x);
      g.fillStyle = "#f0902a";
      g.fillRect(x - 3 + Math.round(p), Math.round(sy + 2), 2, 3);
      g.fillRect(x + 1 - Math.round(p), Math.round(sy + 2), 2, 3);
    }
  }

  /** Over the dark: the eels' eyes, and the specks that glow in the deep. */
  drawGlow(g: CanvasRenderingContext2D, cx: number, cy: number, VW: number, VH: number, t: number) {
    for (const e of this.eels) {
      if (e.out < 0.2) continue;
      const x = e.x - cx + e.dir * 9 * e.out;
      const y = e.y - cy - 18 * e.out;
      if (x < -10 || x > VW + 10 || y < -10 || y > VH + 10) continue;
      g.fillStyle = `rgba(220,240,180,${0.7 * e.out})`;
      g.fillRect(Math.round(x), Math.round(y), 1, 1);
      g.fillRect(Math.round(x + e.dir * 2), Math.round(y), 1, 1);
    }
    for (const s of this.specks) {
      const x = s.x - cx + Math.sin(t * 0.3 + s.ph) * 6;
      const y = s.y - cy + Math.cos(t * 0.2 + s.ph) * 4;
      if (x < 0 || x > VW || y < 0 || y > VH) continue;
      const a = Math.max(0, Math.sin(t * 0.8 + s.ph * 3));
      if (a < 0.1) continue;
      g.fillStyle = `rgba(120,230,210,${0.45 * a})`;
      g.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
  }
}
