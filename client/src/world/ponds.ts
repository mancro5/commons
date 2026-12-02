// The city's bodies of water, each found once: every run of water tiles
// joined up (side by side), how big it is, and so which kind of pond it is
// for a dive (the little ones, the pond, the lake). A dribble of a stream
// or a fountain's basin isn't one.

import type { ZoneMap } from "./map";

export type PondSize = "small" | "medium" | "large";

export interface Pond {
  size: PondSize;
  /** How many water tiles, and the box round them (tiles). */
  tiles: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Which of the map's water tiles are this pond's (by index). */
  has: (x: number, y: number) => boolean;
}

/** At least this many tiles to dive in; this many for the pond; for the lake. */
const SMALL = 20;
const MEDIUM = 200;
const LARGE = 500;

const found = new WeakMap<ZoneMap, { of: Int32Array; ponds: (Pond | null)[] }>();

function find(map: ZoneMap) {
  let f = found.get(map);
  if (f) return f;
  const W = map.width;
  const H = map.height;
  const water = map.ground_legend.indexOf("water");
  const of = new Int32Array(W * H).fill(-1);
  const ponds: (Pond | null)[] = [];
  for (let i = 0; i < W * H; i++) {
    if (map.ground[i] !== water || of[i] >= 0) continue;
    const id = ponds.length;
    const stack = [i];
    of[i] = id;
    let n = 0;
    let [x0, y0, x1, y1] = [W, H, 0, 0];
    while (stack.length) {
      const k = stack.pop()!;
      n++;
      const x = k % W;
      const y = (k / W) | 0;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (of[j] < 0 && map.ground[j] === water) {
          of[j] = id;
          stack.push(j);
        }
      }
    }
    if (n < SMALL) {
      ponds.push(null);
      continue;
    }
    const size: PondSize = n >= LARGE ? "large" : n >= MEDIUM ? "medium" : "small";
    ponds.push({ size, tiles: n, x0, y0, x1, y1, has: (x, y) => x >= 0 && y >= 0 && x < W && y < H && of[y * W + x] === id });
  }
  f = { of, ponds };
  found.set(map, f);
  return f;
}

/** The pond tile (x, y) is in, if it's one big enough to dive. */
export function pondAt(map: ZoneMap, x: number, y: number): Pond | null {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return null;
  const f = find(map);
  const id = f.of[y * map.width + x];
  return id >= 0 ? f.ponds[id] : null;
}

/** Every pond of a size (the biggest first). */
export function pondsOf(map: ZoneMap, size: PondSize): Pond[] {
  return find(map)
    .ponds.filter((p): p is Pond => !!p && p.size === size)
    .sort((a, b) => b.tiles - a.tiles);
}
