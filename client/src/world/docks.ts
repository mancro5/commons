// Docks and bridges, standing a little up off the ground and the water (not
// painted flat on it): their deck raised a few pixels, the edge of it showing
// as a strip of plank-ends and posts along the front, where it ends over the
// water or steps down onto the bank. And whoever walks onto one walks up onto
// it: their feet are on the deck, a little higher than the path they came
// off (a short slope where it meets the land, so it's a step, not a jump).

import { Sprite } from "pixi.js";
import { PALETTE, TILE, drawGround, toTexture } from "./art";
import { type ZoneMap, groundAt } from "./map";
import type { Scene } from "./scene";

/** How high a deck stands (px), and how far (px) the slope up onto it runs where it meets the land. */
export const DECK_H = 5;
const RAMP = 10;

const DECKS = new Set(["bridge"]);

export class Docks {
  private sprites: Sprite[] = [];

  constructor(
    scene: Scene,
    private map: ZoneMap,
  ) {
    const { width: w, height: h } = map;
    const seen = new Uint8Array(w * h);
    const deck = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && DECKS.has(groundAt(map, x, y) ?? "");
    // Each stretch of deck (tiles joined edge to edge) drawn as one, raised.
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (seen[y * w + x] || !deck(x, y)) continue;
        const tiles: [number, number][] = [];
        const q: [number, number][] = [[x, y]];
        seen[y * w + x] = 1;
        while (q.length) {
          const [cx, cy] = q.pop()!;
          tiles.push([cx, cy]);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (!deck(nx, ny) || seen[ny * w + nx]) continue;
            seen[ny * w + nx] = 1;
            q.push([nx, ny]);
          }
        }
        this.sprites.push(this.raise(scene, tiles, deck));
      }
  }

  /** One stretch of deck: its planks a few px up, and its front edge below them. */
  private raise(scene: Scene, tiles: [number, number][], deck: (x: number, y: number) => boolean): Sprite {
    const x0 = Math.min(...tiles.map((t) => t[0]));
    const y0 = Math.min(...tiles.map((t) => t[1]));
    const x1 = Math.max(...tiles.map((t) => t[0]));
    const y1 = Math.max(...tiles.map((t) => t[1]));
    const c = document.createElement("canvas");
    c.width = (x1 - x0 + 1) * TILE;
    c.height = (y1 - y0 + 1) * TILE + DECK_H;
    const ctx = c.getContext("2d")!;
    const at = (tx: number, ty: number) => groundAt(this.map, tx, ty);
    for (const [tx, ty] of tiles) drawGround(ctx, "bridge", tx, ty, (tx - x0) * TILE, (ty - y0) * TILE, at);
    // The front edge: where the deck ends to the south, its plank-ends and the posts under it.
    for (const [tx, ty] of tiles) {
      if (deck(tx, ty + 1)) continue;
      const ox = (tx - x0) * TILE;
      const oy = (ty - y0 + 1) * TILE;
      ctx.fillStyle = PALETTE.woodDark;
      ctx.fillRect(ox, oy, TILE, DECK_H);
      ctx.fillStyle = PALETTE.bridgeLine;
      ctx.fillRect(ox, oy, TILE, 1);
      // (Plank ends, and a post each side of the tile.)
      ctx.fillStyle = "#6e4826";
      for (let px = 0; px < TILE; px += 8) ctx.fillRect(ox + px, oy + 1, 1, DECK_H - 1);
      ctx.fillStyle = "#5a3a1e";
      ctx.fillRect(ox + 2, oy + 1, 3, DECK_H - 1);
      ctx.fillRect(ox + TILE - 5, oy + 1, 3, DECK_H - 1);
    }
    // Its west and east ends, a sliver of their side where they stand over the water.
    for (const [tx, ty] of tiles) {
      const ox = (tx - x0) * TILE;
      const oy = (ty - y0) * TILE;
      for (const side of [-1, 1]) {
        if (deck(tx + side, ty)) continue;
        ctx.fillStyle = "rgba(255,240,210,0.18)";
        ctx.fillRect(side < 0 ? ox : ox + TILE - 1, oy, 1, TILE);
      }
    }
    const s = new Sprite(toTexture(c));
    s.position.set(x0 * TILE, y0 * TILE - DECK_H);
    scene.onGround(s);
    return s;
  }

  /**
   * How high the ground is (px) at world px (x, y): a deck's height on a
   * deck, sloping down to the path over the last few px where it meets the
   * land; 0 everywhere else.
   */
  heightAt(x: number, y: number): number {
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    const m = this.map;
    if (!DECKS.has(groundAt(m, tx, ty) ?? "")) return 0;
    const lx = x - tx * TILE;
    const ly = y - ty * TILE;
    let k = 1;
    // (Toward a side that's land, the slope down onto it.)
    const land = (dx: number, dy: number) => {
      const g = groundAt(m, tx + dx, ty + dy);
      return g !== null && !DECKS.has(g) && g !== "water";
    };
    if (land(-1, 0)) k = Math.min(k, lx / RAMP);
    if (land(1, 0)) k = Math.min(k, (TILE - lx) / RAMP);
    if (land(0, -1)) k = Math.min(k, ly / RAMP);
    if (land(0, 1)) k = Math.min(k, (TILE - ly) / RAMP);
    return DECK_H * Math.max(0, Math.min(1, k));
  }

  destroy() {
    for (const s of this.sprites) s.destroy({ texture: true, textureSource: true });
    this.sprites = [];
  }
}
