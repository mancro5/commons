// Procedural placeholder pixel art (spec §16: warm, simple, 32×32 tiles,
// soft outlines). Drawn once into canvases and turned into nearest-filtered
// textures; replaced by real atlases from assets/ when they exist.

import { homeWall, paintFloor, roomSkin } from "./roomskin";
import { cafeDecor, cafeObject } from "./cafeart";
import { labDecor, labObject } from "./labart";
import { FACADES, POSTBOX } from "./goods";
import { BUILDINGS, drawFacade, lanternSpots } from "./facade";
import { Texture } from "pixi.js";
import type { MapObject } from "./map";
import { disc, outlineColor, oval, polygon } from "./pixeldraw";
import { MUG_TOP, mugArt, mugLights } from "./mugart";
import { drawSkateGround, drawSkateRoad, skateObject, type Relief } from "./skateart";
import { SHOP_TOP, skateShopLights, skateShopObject } from "./skateshopart";
import { poolRelief, poolTableCanvas } from "./poolart";
import { basinRelief } from "./relief";
import { yardDecor } from "./yardart";
import { canPixel, drawPixelText, pixelWidth } from "./pixelfont";
import { decodeLook, encodeLook } from "./look";
import { LIBRARY_GROUND, drawLibraryGround, libraryDecor, libraryObject } from "./libraryart";
import { clubObject } from "./clubart";
import { civicObject } from "./civicart";
import { concertObject, drawTheatreGround } from "./concertart";
import { HOUSE_OVERHANG, drawHouse } from "./houseart";
import { metroObject } from "./metroart";
import { casinoObject, drawCasinoGround } from "./casinoart";
import { boatObject } from "./boatart";
import { museumObject } from "./museumart";
import { paintballObject, splat as paintSplat } from "./paintballart";
import { arenaObject } from "./arenaart";
import { TREE_SHAPES, giant, treeCanvas } from "./treeart";
import { lampCanvas } from "./lampart";

export const TILE = 32;

/** Y of the big screen's frame inside its object texture (which starts 64px above the footprint). */
export const SCREEN_FACE_TOP = 52;

export const PALETTE = {
  grass: "#8eb17b",
  grassDark: "#7ea16c",
  grassSpeck: "#a6c48f",
  path: "#dcc69b",
  pathEdge: "#c8ae80",
  plaza: "#d3c6b4",
  plazaLine: "#bfb09b",
  water: "#5ea9c8",
  waterDeep: "#4f97b8",
  foam: "#bfe3ee",
  sand: "#ead9a6",
  soil: "#8b6a4b",
  soilLine: "#755639",
  bridge: "#a97b50",
  bridgeLine: "#8c6240",
  fog: "#e3e9e6",
  floor: "#b78c62",
  outline: "#3b3a2e",
  trunk: "#7a5532",
  leaf: "#5f9a48",
  leafLight: "#7dbb5c",
  pine: "#3f7a4a",
  pineLight: "#579463",
  wood: "#b07d4f",
  woodDark: "#8a5d36",
  stone: "#a9a69c",
  stoneDark: "#8b887e",
  lampGlow: "#ffe39a",
  pitch: "#79b25e",
  pitchStripe: "#86bf69",
  chalk: "#f4f6ee",
};

/** Accent colours of the topic corners (boards, flags). */
export const QUARTER_COLORS: Record<string, string> = {
  sports: "#4f8fd6",
  art: "#d6609a",
  music: "#9b6fd4",
  games: "#e0943a",
};

export function hash(x: number, y: number, salt = 0): number {
  let h = Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77) ^ Math.imul(salt, 0xc2b2ae3d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  // (Kept in memory, not on the GPU: the art's outlines are found by reading
  // its pixels back, and a GPU canvas makes every read a slow copy.)
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

export function toTexture(c: HTMLCanvasElement): Texture {
  const t = Texture.from(c);
  t.source.scaleMode = "nearest";
  return t;
}

function px(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w = 1, h = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/**
 * An arm (or anything) drawn in front of the body: its pieces (colour, x, y,
 * w, h) filled over a dark outline all round, so it stands out from what's behind.
 */
function limb(ctx: CanvasRenderingContext2D, o: string, parts: [string, number, number, number, number][]) {
  for (const [, x, y, w, h] of parts) {
    px(ctx, o, x - 1, y, w + 2, h);
    px(ctx, o, x, y - 1, w, h + 2);
  }
  for (const [c, x, y, w, h] of parts) px(ctx, c, x, y, w, h);
}

// Hard-edged circles (see pixeldraw.ts).
const circle = disc;

// ---- ground ---------------------------------------------------------------

type GroundAt = (x: number, y: number) => string | null;

/** Draws one ground tile at canvas offset (ox, oy); `at` looks up neighbours for edges. */
export function drawGround(ctx: CanvasRenderingContext2D, kind: string, tx: number, ty: number, ox: number, oy: number, at: GroundAt) {
  const P = PALETTE;
  const h = hash(tx, ty, 11);
  const base: Record<string, string> = {
    grass: P.grass,
    grass_dark: P.grassDark,
    path: P.path,
    plaza: P.plaza,
    water: P.water,
    sand: P.sand,
    soil: P.soil,
    flowers: P.grass,
    bridge: P.bridge,
    fog: P.fog,
    floor: P.floor,
    pitch: P.pitch,
    road: "#8f8a80",
    brick: "#a5523f",
    moss: "#6d9447",
    carpet: "#c48d7a",
    straw: "#e3c77a",
    track: "#c0674e",
    curb: "#cfc6b2",
    arcade_carpet: "#211c30",
    casino_carpet: "#1d1428",
    casino_marble: "#16151a",
    theatre_carpet: "#4a1420",
    theatre_aisle: "#5e0e1c",
    tavern_floor: "#3e2a1c",
    skate: "#b8b4ab",
    skate_road: "#a7a39a",
    ...LIBRARY_GROUND,
  };
  px(ctx, base[kind] ?? P.grass, ox, oy, TILE, TILE);
  const differs = (dx: number, dy: number) => {
    const n = at(tx + dx, ty + dy);
    return n !== null && n !== kind && !(kind.startsWith("grass") && n.startsWith("grass"));
  };

  switch (kind) {
    case "skate":
      drawSkateGround(ctx, tx, ty, ox, oy, differs);
      break;
    case "skate_road":
      drawSkateRoad(ctx, tx, ty, ox, oy);
      break;
    case "grass":
    case "grass_dark":
    case "flowers":
      for (let i = 0; i < 5; i++) {
        const s = hash(tx, ty, i);
        px(ctx, P.grassSpeck, ox + (s % 30), oy + ((s >>> 8) % 29), 1, 3);
      }
      if (kind === "flowers") {
        const colors = ["#f4a7b9", "#ffe08a", "#ffffff", "#c9a7f4"];
        for (let i = 0; i < 6; i++) {
          const s = hash(tx, ty, 50 + i);
          const fx = ox + 3 + (s % 26);
          const fy = oy + 3 + ((s >>> 8) % 26);
          px(ctx, colors[(s >>> 16) % colors.length], fx, fy, 3, 3);
          px(ctx, "#f7d35c", fx + 1, fy + 1);
        }
      }
      break;
    case "path":
      for (let i = 0; i < 4; i++) {
        const s = hash(tx, ty, 20 + i);
        px(ctx, P.pathEdge, ox + (s % 29), oy + ((s >>> 8) % 29), 2, 2);
      }
      if (differs(0, -1)) px(ctx, P.pathEdge, ox, oy, TILE, 2);
      if (differs(0, 1)) px(ctx, P.pathEdge, ox, oy + TILE - 2, TILE, 2);
      if (differs(-1, 0)) px(ctx, P.pathEdge, ox, oy, 2, TILE);
      if (differs(1, 0)) px(ctx, P.pathEdge, ox + TILE - 2, oy, 2, TILE);
      break;
    case "plaza":
      px(ctx, P.plazaLine, ox, oy + 15, TILE, 1);
      px(ctx, P.plazaLine, ox + (ty % 2 ? 8 : 24), oy, 1, 15);
      px(ctx, P.plazaLine, ox + (ty % 2 ? 24 : 8), oy + 16, 1, 16);
      break;
    case "water": {
      if ((h & 3) === 0) px(ctx, P.waterDeep, ox + 6 + (h % 14), oy + 10 + ((h >>> 4) % 12), 8, 1);
      px(ctx, P.foam, ox + 4 + ((h >>> 8) % 20), oy + 4 + ((h >>> 12) % 20), 4, 1);
      if (differs(0, -1)) px(ctx, P.foam, ox, oy, TILE, 3);
      if (differs(-1, 0)) px(ctx, P.foam, ox, oy, 2, TILE);
      if (differs(1, 0)) px(ctx, P.foam, ox + TILE - 2, oy, 2, TILE);
      if (differs(0, 1)) px(ctx, P.foam, ox, oy + TILE - 2, TILE, 2);
      break;
    }
    case "sand":
      for (let i = 0; i < 4; i++) {
        const s = hash(tx, ty, 30 + i);
        px(ctx, "#d8c48f", ox + (s % 30), oy + ((s >>> 8) % 30), 2, 1);
      }
      break;
    case "soil":
      for (let r = 4; r < TILE; r += 8) px(ctx, P.soilLine, ox + 2, oy + r, TILE - 4, 2);
      break;
    case "bridge":
      for (let c = 0; c < TILE; c += 8) px(ctx, P.bridgeLine, ox + c, oy, 1, TILE);
      if (differs(0, -1)) px(ctx, P.woodDark, ox, oy, TILE, 3);
      if (differs(0, 1)) px(ctx, P.woodDark, ox, oy + TILE - 3, TILE, 3);
      break;
    case "fog":
      for (let i = 0; i < 3; i++) {
        const s = hash(tx, ty, 40 + i);
        circle(ctx, "rgba(255,255,255,0.55)", ox + (s % 32), oy + ((s >>> 8) % 32), 6 + (s % 8));
      }
      break;
    case "floor":
      // (In a home: its flooring.)
      if (roomSkin()) paintFloor(ctx, ox, oy, tx, ty);
      else for (let r = 0; r < TILE; r += 8) px(ctx, P.woodDark, ox, oy + r, TILE, 1);
      break;
    case "home_void":
      px(ctx, "#17110c", ox, oy, TILE, TILE);
      break;
    case "road":
      // Cobbles in staggered rows, each a little different.
      for (let r = 0; r < 4; r++) {
        const shift = r % 2 ? 4 : 0;
        for (let c = -1; c < 4; c++) {
          const s = hash(tx * 4 + c, ty * 4 + r, 60);
          const x = ox + c * 8 + shift;
          const tone = ["#9a958a", "#948f84", "#a19c90", "#8b867b"][s % 4];
          const x0 = Math.max(ox, x + 1);
          const x1 = Math.min(ox + TILE, x + 8);
          if (x1 > x0) px(ctx, tone, x0, oy + r * 8 + 1, x1 - x0, 6);
        }
      }
      break;
    case "moss": {
      // The woods' floor: deep moss, lighter clumps of it, fallen leaves and twigs.
      for (let i = 0; i < 5; i++) {
        const s = hash(tx, ty, 70 + i);
        px(ctx, "#5f8540", ox + (s % 28), oy + ((s >>> 8) % 28), 4, 3);
      }
      for (let i = 0; i < 3; i++) {
        const s = hash(tx, ty, 80 + i);
        px(ctx, "#7fa656", ox + (s % 29), oy + ((s >>> 8) % 29), 3, 2);
      }
      for (let i = 0; i < 3; i++) {
        const s = hash(tx, ty, 90 + i);
        px(ctx, ["#b5763a", "#c9953f", "#8a5a2c", "#a8643a"][(s >>> 16) % 4], ox + (s % 30), oy + ((s >>> 8) % 30), 2, 2);
      }
      if ((h & 7) === 0) px(ctx, "#6a4a2a", ox + 6 + (h % 16), oy + 10 + ((h >>> 5) % 14), 6, 1);
      break;
    }
    case "brick": {
      // The Ring Road: warm red bricks in staggered courses, each a little
      // different, mortar between; a worn paler one here and there.
      px(ctx, "#8a4334", ox, oy, TILE, TILE);
      for (let r = 0; r < 4; r++) {
        const shift = r % 2 ? 8 : 0;
        for (let c = -1; c < 2; c++) {
          const s = hash(tx * 2 + c, ty * 4 + r, 61);
          const x = ox + c * 16 + shift;
          const tone = ["#b0583f", "#a5523f", "#b96649", "#9c4a39", "#c27a58"][s % 5];
          const x0 = Math.max(ox, x + 1);
          const x1 = Math.min(ox + TILE, x + 16);
          if (x1 > x0) px(ctx, tone, x0, oy + r * 8 + 1, x1 - x0, 6);
          if ((s >>> 8) % 9 === 0 && x1 - x0 > 6) px(ctx, "#d79a74", x0 + 2, oy + r * 8 + 2, 4, 1);
        }
      }
      break;
    }
    case "track": {
      // A rubber running track: a fine grain, white lane lines where it
      // meets something else.
      for (let i = 0; i < 6; i++) {
        const r = hash(tx * 7 + i, ty, 29);
        px(ctx, (r >>> 16) % 2 ? "#ad5842" : "#cf7a60", ox + (r % 30) + 1, oy + ((r >>> 8) % 30) + 1, 2, 1);
      }
      const edge = (dx: number, dy: number) => at(tx + dx, ty + dy) !== "track";
      if (edge(0, -1)) px(ctx, "#fff6e6", ox, oy, TILE, 2);
      if (edge(0, 1)) px(ctx, "#fff6e6", ox, oy + TILE - 2, TILE, 2);
      if (edge(-1, 0)) px(ctx, "#fff6e6", ox, oy, 2, TILE);
      if (edge(1, 0)) px(ctx, "#fff6e6", ox + TILE - 2, oy, 2, TILE);
      break;
    }
    case "straw":
      // Loose straw in a pen: short strokes every which way.
      for (let i = 0; i < 9; i++) {
        const r = hash(tx * 9 + i, ty, 23);
        const sx = ox + (r % 28) + 2;
        const sy = oy + ((r >>> 8) % 28) + 2;
        if ((r >>> 16) % 2) px(ctx, "#c9a95a", sx, sy, 4, 1);
        else px(ctx, "#f2dc98", sx, sy, 1, 3);
      }
      break;
    case "carpet":
      // A soft rug: a small diamond pattern, a darker border at its edge.
      for (const [dx, dy] of [[8, 8], [24, 24]]) {
        px(ctx, "#d6a593", ox + dx - 1, oy + dy - 3, 2, 6);
        px(ctx, "#d6a593", ox + dx - 3, oy + dy - 1, 6, 2);
      }
      if (differs(0, -1)) px(ctx, "#8f5a4a", ox, oy, TILE, 3);
      if (differs(0, 1)) px(ctx, "#8f5a4a", ox, oy + TILE - 3, TILE, 3);
      if (differs(-1, 0)) px(ctx, "#8f5a4a", ox, oy, 3, TILE);
      if (differs(1, 0)) px(ctx, "#8f5a4a", ox + TILE - 3, oy, 3, TILE);
      break;
    case "curb":
      // Paving slabs, with a darker kerb stone where they meet the road.
      px(ctx, "#bdb39e", ox + (tx % 2 ? 0 : 16), oy, 1, TILE);
      px(ctx, "#bdb39e", ox, oy + (ty % 2 ? 0 : 16), TILE, 1);
      if ((h & 15) === 0) px(ctx, "#c4bba7", ox + 4 + (h % 18), oy + 6 + ((h >>> 5) % 18), 5, 3);
      {
        // (The kerb stone, along cobbles or the Ring Road's brick.)
        const kerb = (dx: number, dy: number) => {
          const n = at(tx + dx, ty + dy);
          return n === "road" || n === "brick";
        };
        if (kerb(0, -1)) px(ctx, "#7d776c", ox, oy, TILE, 4);
        if (kerb(0, 1)) px(ctx, "#7d776c", ox, oy + TILE - 4, TILE, 4);
        if (kerb(-1, 0)) px(ctx, "#7d776c", ox, oy, 4, TILE);
        if (kerb(1, 0)) px(ctx, "#7d776c", ox + TILE - 4, oy, 4, TILE);
      }
      break;
    case "tavern_floor": {
      // Dark, worn walnut planks, two to a tile: a quiet floor, so the
      // tables and the machines stand out on it. Faint grain, soft joints
      // staggered row to row, the odd knot.
      const shades = ["#3e2a1c", "#3a271a", "#422d1e", "#3c291b"];
      for (let r = 0; r < 2; r++) {
        const y0 = oy + r * 16;
        const row = ty * 2 + r;
        const s3 = hash(tx, row, 60);
        px(ctx, shades[s3 % shades.length], ox, y0, TILE, 16);
        for (let g = 0; g < 2; g++) {
          const gy = y0 + 4 + ((s3 >>> (g * 4)) % 9);
          px(ctx, "rgba(20, 12, 6, 0.18)", ox + ((s3 >>> (g * 3)) % 10), gy, 9 + ((s3 >>> g) % 12), 1);
        }
        px(ctx, "rgba(255, 220, 170, 0.04)", ox, y0 + 1, TILE, 1);
        px(ctx, "#2a1b10", ox, y0 + 15, TILE, 1);
        const jx = ox + (((row % 2) * 16 + (s3 % 5)) % TILE);
        px(ctx, "#2e1e12", jx, y0, 1, 15);
        if (s3 % 11 === 0) px(ctx, "#33221a", ox + 8 + ((s3 >>> 5) % 14), y0 + 7, 3, 2);
      }
      break;
    }
    case "arcade_carpet": {
      // A calm arcade carpet: dark, a faint weave, the odd muted speck.
      if ((tx + ty) % 2) px(ctx, "#251f36", ox, oy, TILE, TILE);
      const s2 = hash(tx, ty, 50);
      if (s2 % 3 === 0) px(ctx, ["#3a3354", "#2f4a58", "#4a3350"][s2 % 9 % 3], ox + 4 + ((s2 >>> 4) % 22), oy + 4 + ((s2 >>> 10) % 22), 2, 2);
      break;
    }
    case "stones": {
      // Stepping stones: flat round stones over the water.
      px(ctx, P.water, ox, oy, TILE, TILE);
      px(ctx, P.foam, ox + 4 + (h % 20), oy + 4 + ((h >>> 8) % 6), 4, 1);
      const sx = ox + 9 + (h % 5);
      const sy = oy + 10 + ((h >>> 4) % 6);
      oval(ctx, "rgba(0,0,0,0.18)", sx + 7, sy + 10, 10, 5);
      oval(ctx, P.outline, sx + 7, sy + 7, 10, 6);
      oval(ctx, "#b9b4a2", sx + 7, sy + 6, 9, 5);
      px(ctx, "#d6d1bf", sx + 2, sy + 3, 6, 2);
      break;
    }
    case "pitch":
      // Mown stripes, chalk lines round the edge.
      if (tx % 2) px(ctx, P.pitchStripe, ox, oy, TILE, TILE);
      if (differs(0, -1)) px(ctx, P.chalk, ox, oy + 2, TILE, 2);
      if (differs(0, 1)) px(ctx, P.chalk, ox, oy + TILE - 4, TILE, 2);
      if (differs(-1, 0)) px(ctx, P.chalk, ox + 2, oy, 2, TILE);
      if (differs(1, 0)) px(ctx, P.chalk, ox + TILE - 4, oy, 2, TILE);
      break;
    default:
      if (!drawCasinoGround(ctx, kind, tx, ty, ox, oy, differs) && !drawTheatreGround(ctx, kind, tx, ty, ox, oy, differs)) drawLibraryGround(ctx, kind, tx, ty, ox, oy, differs);
  }
}

/** Renders a chunk of ground tiles into its own canvas texture. */
export function bakeChunk(x0: number, y0: number, w: number, h: number, at: GroundAt): Texture {
  const [c, ctx] = makeCanvas(w * TILE, h * TILE);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const kind = at(x0 + x, y0 + y);
      if (kind) drawGround(ctx, kind, x0 + x, y0 + y, x * TILE, y * TILE, at);
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const kind = at(x0 + x, y0 + y);
      if (kind) soften(ctx, kind, x0 + x, y0 + y, x * TILE, y * TILE, at);
    }
  }
  return toTexture(c);
}

/** Ground that paths and water round off into, and blend over. */
const SOFT = new Set(["grass", "grass_dark", "flowers", "sand"]);
/** Ground whose outer corners are rounded. */
const ROUNDED = new Set(["path", "water", "sand", "flowers", "grass_dark"]);
const CORNER = 9;

function groundColor(kind: string): string {
  const P = PALETTE;
  return (
    { grass: P.grass, grass_dark: P.grassDark, flowers: P.grass, sand: P.sand, path: P.path, water: P.water } as Record<string, string>
  )[kind] ?? P.grass;
}

/**
 * Second pass over a baked chunk: rounds the outer corners of paths, water,
 * sand and dark grass where both sides open onto softer ground, and dithers
 * the seam between light and dark grass, so diagonal edges read as curves
 * instead of staircases.
 */
function soften(ctx: CanvasRenderingContext2D, kind: string, tx: number, ty: number, ox: number, oy: number, at: GroundAt) {
  const P = PALETTE;
  if (ROUNDED.has(kind)) {
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const a = at(tx + sx, ty);
      const b = at(tx, ty + sy);
      const d = at(tx + sx, ty + sy);
      if (!a || !b || a !== b || a === kind || !SOFT.has(a) || d === kind) continue;
      if (kind === "grass_dark" && a !== "grass") continue;
      const fill = groundColor(a);
      const edge = kind === "path" ? P.pathEdge : kind === "water" ? P.foam : null;
      for (let i = 0; i < CORNER; i++) {
        const len = CORNER - i;
        const x = sx < 0 ? ox : ox + TILE - len;
        const y = sy < 0 ? oy + i : oy + TILE - 1 - i;
        px(ctx, fill, x, y, len, 1);
        if (edge) px(ctx, edge, sx < 0 ? ox + len : ox + TILE - len - 2, y, 2, 1);
      }
    }
  }
  // Dither light grass into dark grass along their seam.
  if (kind === "grass") {
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]) {
      if (at(tx + dx, ty + dy) !== "grass_dark") continue;
      for (let i = 0; i < 14; i++) {
        const hh = hash(tx * 4 + dx + 7, ty * 4 + dy + 7, i);
        const along = hh % TILE;
        const depth = Math.floor(((hh >>> 8) % 100) ** 2 / 1700); // mostly near the edge
        const x = dx === 0 ? along : dx < 0 ? depth : TILE - 1 - depth;
        const y = dy === 0 ? along : dy < 0 ? depth : TILE - 1 - depth;
        px(ctx, P.grassDark, ox + x - (x % 2), oy + y - (y % 2), 2, 2);
      }
    }
  }
}

// ---- decor (single-tile props, anchored at bottom centre) -----------------

const decorCache = new Map<string, Texture>();

/** A street lamp, by name (lampart.ts). */
export function lampTexture(name: string): Texture {
  const key = `lamp:${name}`;
  let t = decorCache.get(key);
  if (!t) decorCache.set(key, (t = toTexture(lampCanvas(name))));
  return t;
}

/** One of the great trees, by name (treeart.ts). */
export function giantTexture(name: string): Texture | null {
  const key = `giant:${name}`;
  let t = decorCache.get(key);
  if (!t) {
    const g = giant(name);
    if (!g) return null;
    decorCache.set(key, (t = toTexture(g.canvas)));
  }
  return t;
}

/** Paints all the trees there'll be, one at a time as there's time for it: walking up to them's smooth then. */
export function warmTrees(giants: Iterable<string>) {
  const todo: (() => void)[] = [...new Set(giants)].map((n) => () => void giantTexture(n));
  for (const [kind, n] of Object.entries(TREE_SHAPES)) for (let v = 0; v < n; v++) todo.push(() => void decorTexture(kind, v));
  const next = () => {
    todo.shift()?.();
    if (todo.length) window.setTimeout(next, 24);
  };
  window.setTimeout(next, 400);
}

export function decorTexture(kind: string, variant: number): Texture | null {
  // A home's walls, in their wallpaper.
  if (kind.startsWith("home_")) return homeWall(kind, variant);
  // The amphitheatre's walls and seats: the painted bowl has them, cushions
  // on the public ones and all (the tiles are only there to bump into and
  // sit on).
  if (kind.startsWith("amph_")) return null;
  // The Glowroot Labyrinth's walls (labart.ts).
  if (kind.startsWith("lab_")) return labDecor(kind, variant);
  // The café's armchairs (cafeart.ts).
  if (kind === "armchair") return cafeDecor(kind);
  // The sports grounds' fences and bleachers (yardart.ts).
  const yard = yardDecor(kind, variant);
  if (yard) return yard;
  // The street lamps (lampart.ts): which one's the caller's to say; else the old one.
  if (kind === "lamp") return lampTexture("original");
  // The trees, in many shapes each (treeart.ts).
  const treeKey = `${kind}:t${variant % (TREE_SHAPES[kind] ?? 1)}`;
  const tree = decorCache.get(treeKey) ?? treeCanvas(kind, variant);
  if (tree) {
    if (tree instanceof Texture) return tree;
    const t = toTexture(tree);
    decorCache.set(treeKey, t);
    return t;
  }
  const key = `${kind}:${variant % 3}`;
  const cached = decorCache.get(key);
  if (cached) return cached;
  const P = PALETTE;
  let c: HTMLCanvasElement;
  let ctx: CanvasRenderingContext2D;
  const v = variant % 3;
  switch (kind) {
    case "arena_wall": {
      // The arena's sandstone wall: big blocks in courses, a capstone on top,
      // and now and then an arch window or a torch.
      [c, ctx] = makeCanvas(32, 48);
      px(ctx, P.outline, 0, 4, 32, 44);
      const stone = ["#d8b47a", "#c9a46a", "#ccA86e"];
      for (let row = 0; row < 5; row++) {
        const y = 8 + row * 7;
        const off = row % 2 ? 0 : 8;
        for (let x = -off; x < 32; x += 16) {
          px(ctx, stone[(row + v + (x > 8 ? 1 : 0)) % 3], Math.max(0, x), y, Math.min(15, 32 - Math.max(0, x)), 6);
          px(ctx, "rgba(255,255,255,0.15)", Math.max(0, x), y, Math.min(15, 32 - Math.max(0, x)), 1);
        }
      }
      px(ctx, "#a8834e", 0, 42, 32, 6);
      px(ctx, "#e8c98a", 0, 2, 32, 6);
      px(ctx, P.outline, 0, 0, 32, 2);
      px(ctx, "#b8935e", 0, 7, 32, 1);
      if (v === 1) {
        px(ctx, "#3a2410", 11, 16, 10, 18);
        px(ctx, "#3a2410", 13, 14, 6, 2);
      }
      if (v === 2) {
        px(ctx, P.outline, 14, 14, 4, 12);
        px(ctx, "#6e4b30", 15, 16, 2, 10);
        px(ctx, "#ff9a4f", 14, 10, 4, 5);
        px(ctx, "#ffe14f", 15, 11, 2, 3);
      }
      break;
    }
    case "neon_wall": {
      // A dark wall with a thin, dim trim along it.
      [c, ctx] = makeCanvas(32, 48);
      px(ctx, "#0f0a1c", 0, 4, 32, 44);
      px(ctx, "#1d1832", 1, 5, 30, 40);
      px(ctx, "#262040", 1, 40, 30, 6);
      px(ctx, ["#5a3a5e", "#2f4a5a", "#45386a"][v], 0, 20, 32, 2);
      px(ctx, "#0f0a1c", 0, 0, 32, 5);
      break;
    }
    case "stool": {
      // A round wooden bar stool.
      [c, ctx] = makeCanvas(32, 26);
      px(ctx, "rgba(0,0,0,0.18)", 8, 22, 16, 3);
      px(ctx, P.outline, 9, 11, 3, 13);
      px(ctx, P.outline, 20, 11, 3, 13);
      px(ctx, P.woodDark, 10, 12, 1, 11);
      px(ctx, P.woodDark, 21, 12, 1, 11);
      px(ctx, P.outline, 10, 17, 12, 2);
      oval(ctx, P.outline, 16, 9, 10, 5);
      oval(ctx, "#8a5a33", 16, 9, 9, 4);
      oval(ctx, "#b5844f", 16, 8, 8, 3);
      px(ctx, "#d2a06a", 12, 7, 5, 1);
      break;
    }
    case "bar_table": {
      // A little round table with a mug and a candle on it.
      [c, ctx] = makeCanvas(32, 36);
      px(ctx, "rgba(0,0,0,0.18)", 7, 32, 18, 3);
      px(ctx, P.outline, 14, 16, 4, 16);
      px(ctx, P.woodDark, 15, 17, 2, 14);
      px(ctx, P.outline, 9, 30, 14, 3);
      oval(ctx, P.outline, 16, 14, 14, 6);
      oval(ctx, "#8a5a33", 16, 14, 13, 5);
      oval(ctx, "#b07d4f", 16, 13, 12, 4);
      // a mug of beer
      px(ctx, P.outline, 8, 5, 7, 9);
      px(ctx, "#e9b949", 9, 7, 5, 6);
      px(ctx, "#fff8e3", 9, 6, 5, 2);
      px(ctx, P.outline, 15, 8, 2, 4);
      // a candle
      px(ctx, P.outline, 20, 6, 4, 8);
      px(ctx, "#f4ead2", 21, 7, 2, 6);
      px(ctx, "#f6c343", 21, 3, 2, 3);
      px(ctx, "#fff6d0", 21, 4, 1, 1);
      break;
    }
    case "barrel": {
      // An oak barrel with iron hoops.
      [c, ctx] = makeCanvas(32, 34);
      px(ctx, "rgba(0,0,0,0.18)", 6, 30, 20, 3);
      px(ctx, P.outline, 7, 4, 18, 28);
      px(ctx, P.outline, 5, 8, 22, 20);
      px(ctx, "#9a6a3f", 8, 5, 16, 26);
      px(ctx, "#9a6a3f", 6, 9, 20, 18);
      for (const x of [11, 16, 21]) px(ctx, "#7d5232", x, 6, 1, 24);
      for (const y of [9, 24]) px(ctx, "#4a4a52", 6, y, 20, 2);
      oval(ctx, P.outline, 16, 5, 9, 3);
      oval(ctx, "#b5844f", 16, 5, 8, 2);
      break;
    }
    case "wood_wall": {
      // A log-cabin wall: stacked logs with dark seams, a beam along the top.
      [c, ctx] = makeCanvas(32, 48);
      px(ctx, P.outline, 0, 4, 32, 44);
      const logs = ["#8a5a33", "#9a6a3f", "#7d5232"];
      for (let i = 0; i < 6; i++) {
        const y = 6 + i * 6;
        px(ctx, logs[(i + v) % 3], 0, y, 32, 5);
        px(ctx, "rgba(255,255,255,0.12)", 0, y, 32, 1);
        px(ctx, "#5a3a22", 0, y + 5, 32, 1);
      }
      px(ctx, "#6e4b30", 0, 42, 32, 6);
      px(ctx, "#4e3420", 0, 0, 32, 6);
      px(ctx, "#6e4b30", 0, 1, 32, 2);
      break;
    }
    case "log_seat": {
      // A log lying on its side, worn smooth from sitting.
      [c, ctx] = makeCanvas(32, 22);
      px(ctx, "rgba(0,0,0,0.18)", 3, 17, 26, 4);
      px(ctx, P.outline, 2, 6, 28, 13);
      px(ctx, P.trunk, 3, 7, 26, 11);
      px(ctx, "#9a6e45", 3, 7, 26, 3);
      oval(ctx, P.outline, 28, 12, 4, 6);
      oval(ctx, "#d9b27c", 28, 12, 3, 5);
      px(ctx, "#b5844f", 27, 11, 2, 2);
      break;
    }
    case "bush": {
      // A round, leafy bush: a ball of little leaf clumps, each lit on its
      // top and shaded under it, the whole ball lit from the top left and
      // deep green round its bottom; a ragged, clumpy edge in dark green (no
      // black line). One kind in berries, one in blossom.
      [c, ctx] = makeCanvas(32, 26);
      oval(ctx, "rgba(0,0,0,0.2)", 16, 23, 12, 2);
      // Darkest to lightest.
      const greens = [
        ["#1c4424", "#265c2c", "#2f7334", "#3f8c3a", "#5aa845", "#7cc24f", "#a6dc5e"],
        ["#173f2a", "#1f5634", "#2a6e3e", "#3a8748", "#53a356", "#74bd63", "#9ed67a"],
        ["#1f4a28", "#2a6330", "#367c38", "#4c9842", "#68b24c", "#8bca58", "#b4e06a"],
      ][v];
      const CX = 16;
      const CY = 12;
      const RX = 12.5;
      const RY = 10.5;
      // The clumps: a jittered grid of little leaf balls.
      const clumps: [number, number][] = [];
      for (let gy = 0; gy < 7; gy++)
        for (let gx = 0; gx < 8; gx++) {
          const hh = hash(gx, gy, 311 + v);
          clumps.push([2 + gx * 4 + (gy % 2) * 2 + ((hh & 3) - 1.5), 1 + gy * 3.6 + (((hh >>> 2) & 3) - 1.5)]);
        }
      const ell = (x: number, y: number) => ((x - CX) / RX) ** 2 + ((y - CY) / RY) ** 2;
      const near = (x: number, y: number) => {
        let d1 = Infinity;
        let d2 = Infinity;
        let at = clumps[0];
        for (const k of clumps) {
          const d = Math.hypot(x - k[0], y - k[1]);
          if (d < d1) {
            d2 = d1;
            d1 = d;
            at = k;
          } else if (d < d2) d2 = d;
        }
        return { d1, d2, at };
      };
      // In the bush: well inside the ball, or on a clump that bulges out of it.
      const inside = (x: number, y: number) => {
        const px0 = x + 0.5;
        const py0 = y + 0.5;
        if (py0 > 22.5) return false;
        // (Round, scalloped a little where each clump bulges: nearer a
        // clump, a touch further out; a stray leaf pixel here and there.)
        const n = near(px0, py0);
        const bulge = 0.9 + 0.16 * Math.max(0, 1 - n.d1 / 2.6) + (hash(x, y, 17 + v) % 4 === 0 ? 0.05 : 0);
        return ell(px0, py0) < bulge * bulge;
      };
      const L = [-0.48, -0.66, 0.58];
      for (let y = 0; y < 26; y++)
        for (let x = 0; x < 32; x++) {
          if (!inside(x, y)) continue;
          const cx = x + 0.5;
          const cy = y + 0.5;
          // The ball's light.
          const nx = (cx - CX) / RX;
          const ny = (cy - CY) / RY;
          const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
          const ball = nx * L[0] + ny * L[1] + nz * L[2];
          // Each clump's: lit on its top left, shaded under; a darker seam between clumps.
          const n = near(cx, cy);
          const lx = (cx - n.at[0]) / 2.6;
          const ly = (cy - n.at[1]) / 2.6;
          const clump = -(lx * 0.55 + ly * 0.85);
          const seam = n.d2 - n.d1 < 1.1 ? -0.24 : 0;
          const grain = ((hash(x, y, 5 + v) % 100) / 100 - 0.5) * 0.05;
          let level = 0.42 + ball * 0.7 + clump * 0.24 + seam + grain;
          // The edge: dark green, darker still underneath.
          const rim = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
          if (rim) level = Math.min(level, cy > CY ? 0.02 : 0.18);
          const i = Math.max(0, Math.min(greens.length - 1, Math.floor(level * greens.length)));
          px(ctx, greens[i], x, y, 1, 1);
        }
      if (v === 1)
        [[8, 14], [14, 9], [20, 12], [24, 17], [12, 18], [18, 17]].forEach(([x, y]) => {
          px(ctx, "#d8343f", x, y, 2, 2);
          px(ctx, "#ff9aa0", x, y, 1, 1);
        });
      if (v === 2)
        [[9, 12], [16, 7], [22, 13], [13, 16], [20, 18]].forEach(([x, y], i) => {
          const petal = i % 2 ? "#ffffff" : "#f8c6dc";
          px(ctx, petal, x - 1, y, 3, 1);
          px(ctx, petal, x, y - 1, 1, 3);
          px(ctx, "#f6c343", x, y, 1, 1);
        });
      break;
    }
    // A bench, or one end/the middle of a longer bench joined across tiles.
    case "bench":
    case "bench_left":
    case "bench_right":
    case "bench_mid": {
      [c, ctx] = makeCanvas(32, 24);
      const openL = kind === "bench_right" || kind === "bench_mid";
      const openR = kind === "bench_left" || kind === "bench_mid";
      const x0 = openL ? 0 : 3;
      const x1 = openR ? 32 : 29;
      px(ctx, P.outline, x0, 6, x1 - x0, 12);
      px(ctx, P.wood, x0 + (openL ? 0 : 1), 7, x1 - x0 - (openL ? 0 : 1) - (openR ? 0 : 1), 3);
      px(ctx, P.wood, x0 + (openL ? 0 : 1), 11, x1 - x0 - (openL ? 0 : 1) - (openR ? 0 : 1), 3);
      px(ctx, P.woodDark, x0 + (openL ? 0 : 1), 15, x1 - x0 - (openL ? 0 : 1) - (openR ? 0 : 1), 2);
      if (!openL) px(ctx, P.outline, 6, 17, 2, 6);
      if (!openR) px(ctx, P.outline, 24, 17, 2, 6);
      break;
    }
    // A bench stood north to south, its back to the east (you sit looking
    // west): one tile of it, or the top, middle or bottom of a longer one.
    case "bench_v":
    case "bench_v_top":
    case "bench_v_mid":
    case "bench_v_bot": {
      [c, ctx] = makeCanvas(32, 32);
      const openT = kind === "bench_v_mid" || kind === "bench_v_bot";
      const openB = kind === "bench_v_mid" || kind === "bench_v_top";
      const y0 = openT ? 0 : 4;
      const y1 = openB ? 32 : 26;
      const t = y0 + (openT ? 0 : 1);
      const len = y1 - y0 - (openT ? 0 : 1) - (openB ? 0 : 1);
      // The seat's slats, then the back, a step higher.
      px(ctx, P.outline, 8, y0, 11, y1 - y0);
      px(ctx, P.wood, 9, t, 4, len);
      px(ctx, P.wood, 14, t, 4, len);
      px(ctx, P.outline, 19, y0 - (openT ? 0 : 2), 6, y1 - y0 + (openT ? 0 : 2));
      px(ctx, P.woodDark, 20, t - (openT ? 0 : 2), 4, len + (openT ? 0 : 2));
      px(ctx, P.wood, 21, t - (openT ? 0 : 2), 1, len + (openT ? 0 : 2));
      if (!openB) {
        px(ctx, P.outline, 9, 26, 2, 5);
        px(ctx, P.outline, 21, 26, 2, 5);
      }
      if (!openT) {
        px(ctx, P.outline, 9, y0 - 1, 2, 1);
      }
      break;
    }
    case "cafe_table": {
      // A round café table with a little vase.
      [c, ctx] = makeCanvas(32, 32);
      oval(ctx, "rgba(0,0,0,0.15)", 16, 28, 11, 3);
      px(ctx, P.outline, 14, 16, 4, 12);
      oval(ctx, P.outline, 16, 14, 13, 7);
      oval(ctx, "#f1e4cc", 16, 13, 11, 5);
      px(ctx, "#9fc3d6", 14, 6, 4, 6);
      px(ctx, "#e8566b", 13, 3, 3, 3);
      px(ctx, "#f6c343", 16, 4, 3, 3);
      break;
    }
    case "chess_table": {
      [c, ctx] = makeCanvas(32, 28);
      px(ctx, P.outline, 3, 4, 26, 14);
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 6; x++) px(ctx, (x + y) % 2 ? "#3d3b35" : "#efe6d2", 4 + x * 4, 5 + y * 3, 4, 3);
      px(ctx, P.woodDark, 13, 18, 6, 9);
      break;
    }
    case "rock": {
      [c, ctx] = makeCanvas(32, 22);
      circle(ctx, P.outline, 16, 13, 9);
      circle(ctx, P.stone, 16, 13, 8);
      px(ctx, "#c4c1b6", 11, 8, 5, 2);
      px(ctx, P.stoneDark, 12, 17, 10, 2);
      break;
    }
    case "reeds": {
      [c, ctx] = makeCanvas(32, 30);
      for (let i = 0; i < 5; i++) {
        const x = 8 + i * 4;
        px(ctx, "#5c8d3f", x, 8 + (i % 2) * 4, 1, 22 - (i % 2) * 4);
        if (i % 2 === 0) px(ctx, "#7a5532", x - 1, 6 + (i % 3) * 2, 3, 5);
      }
      break;
    }
    case "fence": {
      [c, ctx] = makeCanvas(32, 22);
      px(ctx, P.woodDark, 0, 8, 32, 3);
      px(ctx, P.woodDark, 0, 14, 32, 3);
      px(ctx, P.wood, 4, 4, 4, 17);
      px(ctx, P.wood, 22, 4, 4, 17);
      break;
    }
    case "wall": {
      [c, ctx] = makeCanvas(32, 48);
      px(ctx, P.outline, 0, 4, 32, 44);
      px(ctx, "#e9dcc3", 1, 5, 30, 34);
      px(ctx, "#cdbb9c", 1, 39, 30, 8);
      for (let y = 10; y < 38; y += 8) px(ctx, "#ddcdb0", 1, y, 30, 1);
      px(ctx, "#b5544a", 0, 0, 32, 6);
      break;
    }
    case "hedge": {
      // Clipped hedge: fills the tile edge to edge so neighbours join up.
      [c, ctx] = makeCanvas(32, 44);
      px(ctx, "rgba(0,0,0,0.18)", 0, 40, 32, 4);
      px(ctx, "#2f5e34", 0, 4, 32, 38);
      px(ctx, "#3f7a4a", 0, 2, 32, 34);
      px(ctx, "#4c8a55", 0, 2, 32, 4);
      for (let i = 0; i < 9; i++) {
        const sx = (hash(i, v, 77) % 28) + 1;
        const sy = (hash(i, v, 78) % 28) + 6;
        px(ctx, i % 2 ? "#579463" : "#2f5e34", sx, sy, 3, 2);
      }
      break;
    }
    case "stump": {
      [c, ctx] = makeCanvas(32, 22);
      px(ctx, "rgba(0,0,0,0.15)", 6, 18, 20, 3);
      px(ctx, P.outline, 7, 6, 18, 14);
      px(ctx, P.trunk, 8, 9, 16, 10);
      oval(ctx, P.outline, 16, 7, 9, 4);
      oval(ctx, "#c99a6a", 16, 7, 8, 3);
      oval(ctx, "#a97b50", 16, 7, 4, 1.5);
      break;
    }
    case "log": {
      [c, ctx] = makeCanvas(32, 18);
      px(ctx, "rgba(0,0,0,0.15)", 2, 14, 28, 3);
      px(ctx, P.outline, 4, 4, 24, 11);
      px(ctx, P.trunk, 4, 5, 23, 9);
      px(ctx, "#8b6a4b", 6, 7, 18, 1);
      oval(ctx, P.outline, 27, 9.5, 4, 5.5);
      oval(ctx, "#c99a6a", 27, 9.5, 3, 4.5);
      px(ctx, P.leaf, 10, 3, 4, 2);
      break;
    }
    case "mushrooms": {
      [c, ctx] = makeCanvas(32, 16);
      for (const [mx, my, r] of [[9, 9, 4], [18, 11, 3], [24, 8, 3.5]] as [number, number, number][]) {
        px(ctx, "#efe3cf", mx - 1, my, 2, 5);
        oval(ctx, P.outline, mx, my, r + 1, r * 0.7 + 1);
        oval(ctx, "#d94a4a", mx, my, r, r * 0.7);
        px(ctx, "#fff", mx - 1, my - 1, 1, 1);
        px(ctx, "#fff", mx + 1, my, 1, 1);
      }
      break;
    }
    case "tallgrass": {
      [c, ctx] = makeCanvas(32, 24);
      const greens = ["#6aa24e", "#7dbb5c", "#5f9a48"];
      for (let i = 0; i < 9; i++) {
        const bx = 2 + i * 3 + (hash(i, v, 5) % 2);
        const bh = 10 + (hash(i, v, 6) % 12);
        px(ctx, greens[(i + v) % 3], bx, 24 - bh, 2, bh);
        px(ctx, P.leafLight, bx, 24 - bh, 1, 2);
      }
      break;
    }
    case "lilypad": {
      [c, ctx] = makeCanvas(32, 20);
      oval(ctx, "#3f7a4a", 15, 11, 9, 6);
      oval(ctx, "#5f9a48", 15, 10, 8, 5);
      polygon(ctx, P.water, [[15, 10], [23, 7], [24, 12]]);
      if (v === 0) {
        px(ctx, "#f4a7b9", 10, 6, 4, 3);
        px(ctx, "#fff", 11, 5, 2, 2);
      }
      break;
    }
    case "blanket": {
      // A checked picnic blanket (flat, drawn under people).
      [c, ctx] = makeCanvas(32, 22);
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 8; x++) px(ctx, (x + y) % 2 ? "#e8566b" : "#fff6ec", x * 4, 4 + y * 4, 4, 4);
      }
      px(ctx, "rgba(0,0,0,0.12)", 0, 20, 32, 2);
      break;
    }
    case "swing": {
      // A rope swing hanging from the Old Oak's branch above.
      [c, ctx] = makeCanvas(32, 128);
      px(ctx, "#8b6a4b", 7, 0, 1, 116);
      px(ctx, "#8b6a4b", 24, 0, 1, 116);
      px(ctx, P.outline, 4, 115, 24, 6);
      px(ctx, P.wood, 5, 116, 22, 3);
      px(ctx, "rgba(0,0,0,0.15)", 6, 124, 20, 3);
      break;
    }
    case "swing_frame": {
      // A swing set's frame: two splayed legs each side and a beam across.
      [c, ctx] = makeCanvas(32, 80);
      px(ctx, "rgba(0,0,0,0.15)", 0, 76, 32, 3);
      for (const [x, lean] of [[2, 1], [28, -1]]) {
        for (let y = 6; y < 78; y++) {
          const off = Math.round(((y - 6) / 72) * 2) * lean;
          px(ctx, P.outline, x - off - 1, y, 3, 1);
          px(ctx, "#a05a3c", x - off, y, 1, 1);
        }
      }
      px(ctx, P.outline, 0, 3, 32, 5);
      px(ctx, "#8b4a32", 0, 4, 32, 3);
      px(ctx, "#b8694a", 0, 4, 32, 1);
      break;
    }
    case "swing_ropes": {
      // What swings on the frame: two chains, and the seat at the bottom.
      [c, ctx] = makeCanvas(32, 72);
      px(ctx, "#6f6a66", 8, 0, 1, 64);
      px(ctx, "#6f6a66", 23, 0, 1, 64);
      px(ctx, P.outline, 5, 63, 22, 6);
      px(ctx, P.wood, 6, 64, 20, 3);
      break;
    }
    case "lantern": {
      [c, ctx] = makeCanvas(16, 40);
      px(ctx, P.outline, 7, 12, 2, 28);
      px(ctx, P.outline, 3, 2, 10, 12);
      px(ctx, P.lampGlow, 4, 3, 8, 10);
      px(ctx, "#fff6d0", 6, 5, 4, 5);
      px(ctx, P.outline, 2, 0, 12, 3);
      break;
    }
    case "palm": {
      // A palm: a curving, ringed trunk, fronds drooping all round, coconuts.
      [c, ctx] = makeCanvas(56, 76);
      oval(ctx, "rgba(0,0,0,0.2)", 28, 72, 14, 3);
      const lean = v === 1 ? -1 : 1;
      for (let k = 0; k < 44; k += 3) {
        const t = k / 44;
        const x = 28 + lean * Math.round(Math.sin(t * 1.6) * 7);
        const y = 71 - k;
        px(ctx, P.outline, x - 3, y - 3, 7, 4);
        px(ctx, k % 6 ? "#a87a4a" : "#8a5f36", x - 2, y - 2, 5, 3);
        px(ctx, "#c49a66", x - 2, y - 2, 2, 1);
      }
      const tx = 28 + lean * Math.round(Math.sin(1.6) * 7);
      const ty = 26;
      const greens = ["#4f9a3a", "#5fb04a", "#3f8030"];
      for (let i = 0; i < 7; i++) {
        const ang = -Math.PI / 2 + (i - 3) * 0.55;
        for (let k = 2; k < 19; k++) {
          const droop = (k * k) / 40;
          const x = tx + Math.cos(ang) * k * 1.3;
          const y = ty + Math.sin(ang) * k * 0.8 + droop;
          px(ctx, P.outline, x - 1, y - 1, 4, 4);
        }
        for (let k = 2; k < 19; k++) {
          const droop = (k * k) / 40;
          const x = tx + Math.cos(ang) * k * 1.3;
          const y = ty + Math.sin(ang) * k * 0.8 + droop;
          px(ctx, greens[i % 3], x, y, 2, 2);
          if (k % 3 === 0) px(ctx, "#7ccf5a", x, y - 1, 1, 1);
        }
      }
      circle(ctx, P.outline, tx - 3, ty + 4, 3);
      circle(ctx, "#6b4a2a", tx - 3, ty + 4, 2);
      circle(ctx, P.outline, tx + 3, ty + 5, 3);
      circle(ctx, "#6b4a2a", tx + 3, ty + 5, 2);
      break;
    }
    case "cactus": {
      // A saguaro: a ribbed column, an arm or two, spines, sometimes a flower.
      [c, ctx] = makeCanvas(32, 54);
      oval(ctx, "rgba(0,0,0,0.2)", 16, 51, 9, 2);
      const col = (x: number, y: number, w: number, h: number) => {
        px(ctx, P.outline, x - 1, y, w + 2, h);
        px(ctx, P.outline, x, y - 1, w, h + 1);
        px(ctx, "#4f9a4a", x, y, w, h);
        px(ctx, "#6fbf5a", x + 1, y, 2, h);
        px(ctx, "#3a7a36", x + w - 2, y, 2, h);
        for (let yy = y + 3; yy < y + h - 1; yy += 4) {
          px(ctx, "#f4ecd8", x - 1, yy, 1, 1);
          px(ctx, "#f4ecd8", x + w, yy + 2, 1, 1);
        }
      };
      col(12, 8, 8, 43);
      // Its arms: out, then up.
      const left = v !== 2;
      const right = v !== 1;
      if (left) {
        px(ctx, P.outline, 5, 27, 8, 6);
        px(ctx, "#4f9a4a", 6, 28, 7, 4);
        col(4, 16, 5, 15);
      }
      if (right) {
        px(ctx, P.outline, 19, 21, 8, 6);
        px(ctx, "#4f9a4a", 19, 22, 7, 4);
        col(23, 11, 5, 14);
      }
      if (v === 0) {
        px(ctx, "#ff6a8a", 14, 5, 4, 3);
        px(ctx, "#ffd23f", 15, 6, 2, 1);
      }
      break;
    }
    case "cactus_small": {
      // A barrel cactus: round and ribbed, spiny, a pink bloom on top.
      [c, ctx] = makeCanvas(32, 22);
      oval(ctx, "rgba(0,0,0,0.2)", 16, 20, 9, 2);
      oval(ctx, P.outline, 16, 13, 9, 8);
      oval(ctx, "#5aa84a", 16, 13, 8, 7);
      for (const x of [11, 16, 21]) px(ctx, "#3f8a3a", x, 7, 1, 12);
      px(ctx, "#86cf6a", 12, 8, 2, 4);
      for (let i = 0; i < 8; i++) px(ctx, "#f4ecd8", 9 + ((i * 5) % 15), 8 + ((i * 3) % 10), 1, 1);
      px(ctx, v === 1 ? "#ffd23f" : "#ff6aa8", 14, 4, 5, 3);
      px(ctx, "#ffffff", 16, 4, 1, 1);
      break;
    }
    case "dry_shrub": {
      // A dry desert shrub: twiggy, sun-bleached.
      [c, ctx] = makeCanvas(32, 20);
      oval(ctx, "rgba(0,0,0,0.15)", 16, 18, 10, 2);
      for (let i = 0; i < 9; i++) {
        const ang = -Math.PI + (i / 8) * Math.PI;
        for (let k = 0; k < 9; k++) px(ctx, i % 2 ? "#a88a5a" : "#8a6e44", 16 + Math.cos(ang) * k * 1.2, 17 + Math.sin(ang) * k * 1.1, 1, 1);
        px(ctx, "#c9b07a", 16 + Math.cos(ang) * 10, 17 + Math.sin(ang) * 9.5, 2, 1);
      }
      if (v === 2) px(ctx, "#d9a0b0", 15, 9, 2, 2);
      break;
    }
    case "bones": {
      // Bleached bones half in the sand: a skull and a couple of long bones.
      [c, ctx] = makeCanvas(32, 14);
      px(ctx, P.outline, 6, 4, 9, 7);
      px(ctx, "#efe6d0", 7, 5, 7, 5);
      px(ctx, P.outline, 8, 7, 2, 2);
      px(ctx, P.outline, 11, 7, 2, 2);
      px(ctx, "#c9bea6", 8, 10, 5, 1);
      px(ctx, P.outline, 17, 9, 11, 3);
      px(ctx, "#efe6d0", 18, 10, 9, 1);
      px(ctx, "#efe6d0", 17, 9, 2, 3);
      px(ctx, "#efe6d0", 26, 9, 2, 3);
      if (v !== 1) {
        px(ctx, P.outline, 19, 3, 3, 6);
        px(ctx, "#efe6d0", 20, 4, 1, 4);
      }
      break;
    }
    case "amphora": {
      // Clay pots: a tall amphora and a squat one beside it.
      [c, ctx] = makeCanvas(32, 34);
      oval(ctx, "rgba(0,0,0,0.2)", 16, 31, 12, 2);
      oval(ctx, P.outline, 13, 19, 7, 11);
      oval(ctx, "#c4703f", 13, 19, 6, 10);
      oval(ctx, "#e08a52", 11, 16, 2, 5);
      px(ctx, P.outline, 10, 5, 7, 4);
      px(ctx, "#a85a32", 11, 6, 5, 3);
      px(ctx, "#2b2233", 10, 18, 7, 1);
      px(ctx, "#f4d8a8", 10, 20, 7, 1);
      oval(ctx, P.outline, 23, 25, 6, 6);
      oval(ctx, v === 1 ? "#8a6a4a" : "#b85a36", 23, 25, 5, 5);
      px(ctx, "#f4d8a8", 19, 24, 9, 1);
      break;
    }
    case "daisies": {
      // A few daisies: white petals round a yellow eye, on thin stems.
      [c, ctx] = makeCanvas(32, 16);
      for (let i = 0; i < 4; i++) {
        const fx = 4 + ((i * 7 + v * 5) % 22);
        const fy = 3 + ((i * 4 + v * 3) % 7);
        px(ctx, "#5f9a48", fx + 1, fy + 3, 1, 5);
        px(ctx, "#4f8a3c", fx + 2, fy + 5, 2, 1);
        px(ctx, "#ffffff", fx, fy, 3, 3);
        px(ctx, "#ffffff", fx + 1, fy - 1, 1, 5);
        px(ctx, "#ffffff", fx - 1, fy + 1, 5, 1);
        px(ctx, "#f6c343", fx + 1, fy + 1, 1, 1);
        px(ctx, "#d9d4c8", fx + 2, fy + 2, 1, 1);
      }
      break;
    }
    case "clover": {
      // A patch of clover: three-leaved sprigs, and the odd white flower.
      [c, ctx] = makeCanvas(32, 14);
      for (let i = 0; i < 7; i++) {
        const fx = 2 + ((i * 9 + v * 7) % 27);
        const fy = 4 + ((i * 5 + v * 3) % 7);
        const g = i % 2 ? "#6fae55" : "#5f9e4b";
        px(ctx, g, fx, fy, 2, 2);
        px(ctx, g, fx + 2, fy, 2, 2);
        px(ctx, g, fx + 1, fy + 2, 2, 2);
        px(ctx, "#8cc46a", fx, fy, 1, 1);
        px(ctx, "#4f8a3c", fx + 2, fy + 4, 1, 2);
      }
      if (v % 3 === 0) {
        px(ctx, "#ffffff", 14, 2, 3, 3);
        px(ctx, "#f4c7d8", 15, 3, 1, 1);
      }
      break;
    }
    case "pebbles": {
      // A scatter of smooth pebbles in greys and browns.
      [c, ctx] = makeCanvas(32, 12);
      const tones = ["#a9a29a", "#8f887c", "#b8a88e", "#9aa0a0"];
      for (let i = 0; i < 5; i++) {
        const fx = 3 + ((i * 7 + v * 5) % 24);
        const fy = 3 + ((i * 3 + v * 2) % 6);
        const w2 = 2 + ((i + v) % 3);
        px(ctx, "rgba(0,0,0,0.18)", fx + 1, fy + 2, w2 + 1, 2);
        px(ctx, tones[(i + v) % tones.length], fx, fy, w2 + 1, 2);
        px(ctx, "#d6d0c6", fx, fy, 1, 1);
      }
      break;
    }
    case "fern": {
      // A fern: arching fronds with little leaflets, fanning from the root.
      [c, ctx] = makeCanvas(32, 22);
      const fronds: [number, number][] = [[-1, -0.55], [-0.6, -1], [0, -1.15], [0.6, -1], [1, -0.55]];
      for (const [dx, dy] of fronds) {
        for (let t = 1; t < 10; t++) {
          const x = 16 + dx * t * 1.25;
          const y = 21 + dy * t * 1.6 + (t * t) / 14;
          px(ctx, t % 2 ? "#4f8a3c" : "#5f9a48", x, y, 1, 1);
          if (t > 2 && t < 9) {
            px(ctx, "#6fae55", x - 1, y + (t % 2), 1, 1);
            px(ctx, "#6fae55", x + 1, y + ((t + 1) % 2), 1, 1);
          }
        }
      }
      px(ctx, "#3f6a30", 15, 20, 3, 2);
      break;
    }
    case "wildflowers": {
      [c, ctx] = makeCanvas(32, 16);
      const colors = ["#f4a7b9", "#ffe08a", "#ffffff", "#c9a7f4", "#f28c6b"];
      for (let i = 0; i < 7; i++) {
        const fx = 2 + ((i * 9 + v * 5) % 28);
        const fy = 4 + ((i * 5 + v * 3) % 9);
        px(ctx, "#5f9a48", fx + 1, fy + 2, 1, 4);
        px(ctx, colors[(i + v) % colors.length], fx, fy, 3, 3);
      }
      break;
    }
    case "sign": {
      [c, ctx] = makeCanvas(32, 36);
      px(ctx, P.trunk, 14, 16, 4, 20);
      px(ctx, P.outline, 4, 4, 24, 14);
      px(ctx, P.wood, 5, 5, 22, 12);
      break;
    }
    default: {
      const lib = libraryDecor(kind, v);
      if (!lib) return null;
      c = lib;
    }
  }
  const t = toTexture(c);
  decorCache.set(key, t);
  return t;
}

// ---- multi-tile objects ----------------------------------------------------

/** A leaderboard sign's layout: how far it reaches above its tiles, and where its top five are written (px, in its picture). */
export const LEADER_SIGN = { overhang: 60, textX: 5, textY: 25, textW: 54, textH: 34, rowH: 7 };

/** Which board a leaderboard sign is (by its label): coins, arena, fish or paintball. */
export function leaderKind(label: string): "coins" | "arena" | "fish" | "paintball" {
  const l = label.toLowerCase();
  return l.includes("arena") ? "arena" : l.includes("angler") ? "fish" : l.includes("paintball") ? "paintball" : "coins";
}

/** What a leaderboard sign says across its top. */
export function leaderTitle(label: string): string {
  return { coins: "LEADERBOARD", arena: "ARENA WINS", fish: "TOP ANGLERS", paintball: "PAINTBALL" }[leaderKind(label)];
}

function label(ctx: CanvasRenderingContext2D, text: string, cx: number, y: number, color = "#3b3a2e", size = 12) {
  if (canPixel(text)) {
    let scale = Math.max(1, Math.round(size / 7));
    while (scale > 1 && pixelWidth(text, scale) > ctx.canvas.width - 4) scale--;
    drawPixelText(ctx, text, cx - pixelWidth(text, scale) / 2, y - (5 * scale) / 2, color, scale);
    return;
  }
  ctx.font = `bold ${size}px ui-rounded, "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(text, cx, y);
}

/**
 * Where pin (`row`, `k`) stands on a lane `w` px wide, from above: px from
 * the lane's left edge and from its top tile's top (row 0 the head pin,
 * nearest the bowler; k left to right).
 */
export function lanePinSpot(w: number, row: number, k: number): { x: number; y: number } {
  return { x: Math.round(w / 2 + (k - row / 2) * 13), y: 38 - row * 11 };
}

/** Texture for a map object plus how far it extends above its footprint. */
/** A small "NEW" tag for mall displays. */
export function newTagTexture(): Texture {
  const key = "tag:new";
  let t = decorCache.get(key);
  if (!t) {
    const [c, ctx] = makeCanvas(26, 11);
    px(ctx, PALETTE.outline, 0, 0, 26, 11);
    px(ctx, "#e8566b", 1, 1, 24, 9);
    label(ctx, "NEW", 13, 6, "#fff9ec", 8);
    t = toTexture(c);
    decorCache.set(key, t);
  }
  return t;
}

/**
 * An object's art: drawn from `overhang` px above its footprint, and from
 * `left` px left of it when it's wider than the footprint.
 */
/** The building facades' overhang above their footprint (as objectTexture draws them). */
const FACADE_TOP: Record<string, number> = { building: 32, apartments: 32, mall_entrance: 32, post_office: 32, town_hall: 56, arcade_hall: 64, bowling_alley: 40, paintball_hall: 44 };

/**
 * Where a building's door lanterns are, in world pixels (for the night's
 * lights); none for anything that isn't one of the facade buildings.
 */
export function buildingLanterns(o: MapObject): { x: number; y: number }[] {
  if (o.kind === "bar") return mugLights(o.w * TILE).map((p) => ({ x: o.x * TILE + p.x, y: o.y * TILE - MUG_TOP + p.y }));
  if (o.kind === "sk_shop") return skateShopLights().map((p) => ({ x: o.x * TILE + p.x, y: o.y * TILE - SHOP_TOP + p.y }));
  const top = FACADE_TOP[o.kind];
  if (top === undefined) return [];
  const name = o.kind === "arcade_hall" ? "Arcade" : o.kind === "bowling_alley" ? "Bowling" : o.kind === "paintball_hall" ? "Splat Yard" : o.kind === "town_hall" ? "Town Hall" : o.label ?? "";
  const f = BUILDINGS[name] ?? { wall: "brick", wallColor: "#a8553f", trim: "#efe3c8", roof: "tiles", roofColor: "#7a4a3a" };
  const w = o.w * TILE;
  const H = o.h * TILE + top;
  return lanternSpots(w, H, f).map((p) => ({ x: o.x * TILE + p.x, y: o.y * TILE - top + p.y }));
}

export function objectTexture(o: MapObject): { texture: Texture; overhang: number; left: number; relief?: Relief } {
  // The Glowroot Labyrinth's stair and Glowroot (labart.ts).
  const lab = labObject(o);
  if (lab) return lab;
  // The café's counter, shelves and menu board (cafeart.ts).
  const cafe = cafeObject(o);
  if (cafe) return cafe;
  // The skatepark's shop truck (skateshopart.ts), and its ramps, boxes, rails and board (skateart.ts).
  const shop = skateShopObject(o);
  if (shop) return shop;
  const skate = skateObject(o);
  if (skate) return skate;
  // The pool table, built up in 3D (poolart.ts).
  if (o.kind === "pool_table") return { texture: toTexture(poolTableCanvas(o.w, o.h)), overhang: 0, left: 0, relief: poolRelief(o.w, o.h, false) };
  const P = PALETTE;
  const w = o.w * TILE;
  const h = o.h * TILE;
  let overhang = 0;
  let left = 0;
  let relief: Relief | undefined;
  let c: HTMLCanvasElement;
  let ctx: CanvasRenderingContext2D;
  switch (o.kind) {
    case "fountain":
    case "fountain_basin":
    case "fountain_pedestal": {
      // An old stone fountain, drawn pixel by pixel: an oval basin with a
      // bricked front wall and a rim of worn blocks gone mossy in places,
      // deep water with ripples, lily pads and wishing coins, and a
      // two-tier pedestal spilling water into it. (In 3D the basin lies on
      // the ground and the pedestal stands in it: each drawn on its own.)
      const basin = o.kind !== "fountain_pedestal";
      const pedestal = o.kind !== "fountain_basin";
      const top = 40;
      [c, ctx] = makeCanvas(w, h + top);
      overhang = top;
      const cx = w / 2;
      const cy = top + h / 2 - 4;
      const rx = w / 2 - 4;
      const ry = Math.round(rx * 0.72);
      // A filled oval in whole pixels (no soft edges).
      const oval = (color: string, x0: number, y0: number, ax: number, ay: number) => {
        for (let dy = -ay; dy <= ay; dy++) {
          const half = Math.round(ax * Math.sqrt(Math.max(0, 1 - (dy / ay) ** 2)));
          px(ctx, color, x0 - half, y0 + dy, half * 2, 1);
        }
      };
      const wall = 9;
      if (basin) {
        // Its shadow on the grass.
        oval("rgba(0,0,0,0.18)", cx + 2, cy + wall + 3, rx + 2, ry + 2);
        // The front wall: outline, stone, and courses of bricks.
        oval(P.outline, cx, cy + wall, rx + 1, ry + 1);
        oval("#8a8273", cx, cy + wall, rx, ry);
        for (let x = cx - rx; x < cx + rx; x++) {
          const dx = x - cx;
          const rimBottom = cy + Math.round(ry * Math.sqrt(Math.max(0, 1 - (dx / rx) ** 2)));
          if (rimBottom <= cy) continue;
          // A mortar line halfway down, and joints staggered course by course.
          px(ctx, "#6f685c", x, rimBottom + 5, 1, 1);
          const course = Math.floor((x - cx + rx) / 9);
          if ((x - cx + rx) % 9 === 0) px(ctx, "#6f685c", x, rimBottom + 1 + (course % 2 ? 0 : 5), 1, 4);
        }
        // The rim: worn blocks, lit along the top.
        oval(P.outline, cx, cy, rx + 1, ry + 1);
        oval("#b8b0a0", cx, cy, rx, ry);
        oval("#cfc8b8", cx, cy - 1, rx - 2, ry - 2);
        oval("#b8b0a0", cx, cy + 1, rx - 3, ry - 3);
        // The basin inside: its shaded inner wall, then the water.
        const ix = rx - 9;
        const iy = ry - 7;
        oval(P.outline, cx, cy + 1, ix + 1, iy + 1);
        oval("#6f685c", cx, cy + 1, ix, iy);
        oval("#2f6f9a", cx, cy + 3, ix - 1, iy - 3);
        oval("#3f86b5", cx, cy + 4, ix - 4, iy - 6);
        oval("#4f9acb", cx, cy + 5, ix - 10, iy - 11);
        // Joints between the rim's blocks, all the way round.
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          for (let t = 1; t < 8; t++) {
            const r = 1 - t / rx;
            px(ctx, "#8f8778", Math.round(cx + Math.cos(a) * rx * r), Math.round(cy + Math.sin(a) * ry * r), 1, 1);
          }
        }
        // Moss on the old stone.
        for (const [mx, my, n] of [
          [cx - rx + 6, cy - 6, 9],
          [cx + rx - 14, cy + 10, 7],
          [cx - 18, cy + ry - 4, 8],
          [cx + 20, cy - ry + 2, 6],
        ] as [number, number, number][]) {
          for (let i = 0; i < n; i++) px(ctx, i % 3 ? "#6e9a46" : "#8fbb5c", mx + ((i * 5) % 9) - 2, my + ((i * 3) % 4), 2, 1);
        }
        // Lily pads (one with a flower) and wishing coins. (The ripples, the
        // falling water and the jet are animated: world/fountainfx.ts.)
        for (const [lx, ly, flower] of [
          [cx - ix + 12, cy + 8, true],
          [cx + ix - 16, cy - 2, false],
        ] as [number, number, boolean][]) {
          oval("#3f7a35", lx, ly, 6, 3);
          oval("#5f9e4a", lx, ly - 1, 5, 2);
          px(ctx, "#2f6f9a", lx + 1, ly - 2, 4, 1);
          if (flower) {
            px(ctx, "#f4a7c8", lx - 2, ly - 3, 3, 2);
            px(ctx, "#ffe08a", lx - 1, ly - 3, 1, 1);
          }
        }
        for (const [gx, gy] of [[cx + 14, cy + 12], [cx - 22, cy + 3], [cx + 26, cy + 9], [cx - 6, cy + 15]]) {
          px(ctx, "#c99a2a", gx, gy, 2, 1);
          px(ctx, "#f6c343", gx, gy - 1, 2, 1);
        }
        // In the tilted views it's built up: its bricked wall stands, its rim
        // on it, the water sunk a little inside.
        if (!pedestal) relief = basinRelief(c, cx, cy, rx, ry, rx - 10, ry - 8, wall, top);
      }
      if (pedestal) {
        // The pedestal: a stone column with a wide bowl, a narrow one above
        // and a knob on top.
        const colTop = cy - 46;
        px(ctx, P.outline, cx - 7, colTop, 14, 48);
        px(ctx, "#9a9284", cx - 6, colTop, 12, 47);
        px(ctx, "#b8b0a0", cx - 6, colTop, 4, 47);
        px(ctx, "#7e7768", cx + 3, colTop, 3, 47);
        const bowl = (y0: number, ax: number, ay: number) => {
          oval(P.outline, cx, y0 + 2, ax + 1, ay + 2);
          oval("#9a9284", cx, y0 + 2, ax, ay + 1);
          oval(P.outline, cx, y0, ax + 1, ay + 1);
          oval("#c4bcac", cx, y0, ax, ay);
          oval("#3f86b5", cx, y0, ax - 3, ay - 2);
          oval("#7fc0e3", cx - 2, y0 - 1, ax - 8, Math.max(1, ay - 4));
        };
        const low = cy - 22;
        bowl(low, 22, 7);
        const high = cy - 44;
        px(ctx, P.outline, cx - 4, high, 8, 22);
        px(ctx, "#a59d8e", cx - 3, high, 6, 22);
        bowl(high, 11, 4);
        // The knob on top.
        oval(P.outline, cx, high - 7, 4, 4);
        oval("#c4bcac", cx, high - 7, 3, 3);
        px(ctx, "#ffffff", cx - 1, high - 9, 1, 1);
      }
      break;
    }
    case "big_screen": {
      // The face sits low on short legs so it's in view from the lawn in front.
      [c, ctx] = makeCanvas(w, h + 64);
      overhang = 64;
      const top = SCREEN_FACE_TOP;
      const legTop = top + 76;
      px(ctx, P.outline, 40, legTop, 8, h + 64 - legTop);
      px(ctx, P.outline, w - 48, legTop, 8, h + 64 - legTop);
      px(ctx, P.outline, 8, top, w - 16, 76);
      px(ctx, "#2d3540", 12, top + 4, w - 24, 68);
      const grad = ctx.createLinearGradient(0, top + 4, 0, top + 72);
      grad.addColorStop(0, "#3d5a73");
      grad.addColorStop(1, "#24313c");
      ctx.fillStyle = grad;
      ctx.fillRect(14, top + 6, w - 28, 64);
      label(ctx, "Big Screen", w / 2, top + 38, "#cfe3f0", 16);
      break;
    }
    case "town_hall": {
      // The Town Hall: stone and red tiles, with a clock tower rising over
      // the middle of its roof.
      const top = 56;
      [c, ctx] = makeCanvas(w, h + top);
      overhang = top;
      const H = h + top;
      const f = BUILDINGS["Town Hall"];
      drawFacade(ctx, w, H, { ...f, clock: false }, o.label ?? "Town Hall", (t, cx, y, col, size) => label(ctx, t, cx, y, col, size), { roofTop: 34 });
      // The tower: stone, a clock face, a little pointed roof with a vane.
      const tw = 44;
      const tx = Math.round(w / 2 - tw / 2);
      const tb = Math.round(H * 0.52) - 4;
      px(ctx, "#2b2219", tx - 1, 20, tw + 2, tb - 20);
      px(ctx, "#e4d8bf", tx, 21, tw, tb - 22);
      for (let y = 24; y < tb; y += 9) px(ctx, "#c9bda4", tx, y, tw, 1);
      px(ctx, "#f6efe1", tx, 21, 3, tb - 22);
      // Clock.
      const ccx = w / 2;
      const ccy = 40;
      for (let dy = -11; dy <= 11; dy++) {
        const half = Math.round(Math.sqrt(Math.max(0, 121 - dy * dy)));
        px(ctx, "#2b2219", ccx - half, ccy + dy, half * 2, 1);
      }
      for (let dy = -9; dy <= 9; dy++) {
        const half = Math.round(Math.sqrt(Math.max(0, 81 - dy * dy)));
        px(ctx, "#fff9ec", ccx - half, ccy + dy, half * 2, 1);
      }
      px(ctx, "#2b2219", ccx - 1, ccy - 7, 2, 8);
      px(ctx, "#2b2219", ccx, ccy - 1, 6, 2);
      // Pointed roof.
      for (let k = 0; k < 20; k++) {
        const half = Math.round((tw / 2 + 4) * (k / 19));
        px(ctx, "#2b2219", w / 2 - half - 1, 2 + k, half * 2 + 2, 1);
        if (k > 0) px(ctx, k % 3 ? "#a8443b" : "#8a3530", w / 2 - half, 2 + k, half * 2, 1);
      }
      px(ctx, "#2b2219", w / 2 - 1, 0, 2, 4);
      px(ctx, "#f6c343", w / 2 - 3, 0, 6, 1);
      break;
    }
    case "shopfront": {
      // A hanging sign on a post with the shop's name.
      const name = o.label ?? "";
      const sw = Math.max(64, name.length * 7 + 14);
      [c, ctx] = makeCanvas(sw, h + 40);
      overhang = 40;
      const x0 = Math.round((sw - w) / 2);
      px(ctx, P.outline, x0 + w / 2 - 2, 16, 4, h + 22);
      px(ctx, P.outline, 0, 4, sw, 18);
      px(ctx, "#3f7a8a", 1, 5, sw - 2, 16);
      label(ctx, name, sw / 2, 13, "#fff9ec", 10);
      // Wider than its tile: the art reaches `left` px left of it.
      left = x0;
      break;
    }
    case "display": {
      // Showroom: the piece stands on the carpet; just a price tag.
      [c, ctx] = makeCanvas(w, h);
      px(ctx, P.outline, w - 9, h - 12, 2, 10);
      px(ctx, P.outline, w - 13, h - 18, 10, 8);
      px(ctx, "#fff9ec", w - 12, h - 17, 8, 6);
      px(ctx, "#e8566b", w - 10, h - 15, 4, 2);
      break;
    }
    case "pet_studio": {
      // The Breeder's studio: a big gold mirror, a wall of coat swatches, a
      // grooming table with a fluffy towel, and a dryer on its stand.
      const top = 40;
      [c, ctx] = makeCanvas(w, h + top);
      overhang = top;
      const H2 = h + top;
      // The swatch board: chips of every coat colour, a sign over it.
      px(ctx, P.outline, 4, 6, 62, 44);
      px(ctx, "#f6ecd9", 5, 7, 60, 42);
      const chips = ["#f1e2c2", "#f8f5ee", "#e2ad55", "#e7883a", "#b45a30", "#76492c", "#c99a6a", "#9b9aa3", "#c3cad3", "#56545f", "#2e2c35", "#eeb48a", "#f7d74a", "#d9c08c", "#7f8ca3", "#3d7d52"];
      chips.forEach((col, i) => {
        const cx = 9 + (i % 6) * 9;
        const cy = 20 + Math.floor(i / 6) * 9;
        px(ctx, P.outline, cx - 1, cy - 1, 8, 8);
        px(ctx, col, cx, cy, 6, 6);
      });
      px(ctx, "#e8566b", 8, 9, 54, 8);
      label(ctx, "Pet Maker", 35, 13, "#fff9ec", 8);
      // The mirror, oval in a gold frame.
      const mx = 96;
      const my = 26;
      for (let dy = -22; dy <= 22; dy++) {
        const half = Math.round(15 * Math.sqrt(Math.max(0, 1 - (dy / 22) ** 2)));
        px(ctx, P.outline, mx - half - 3, my + dy, half * 2 + 6, 1);
      }
      for (let dy = -20; dy <= 20; dy++) {
        const half = Math.round(13 * Math.sqrt(Math.max(0, 1 - (dy / 20) ** 2)));
        px(ctx, "#f2c53a", mx - half - 2, my + dy, half * 2 + 4, 1);
      }
      for (let dy = -17; dy <= 17; dy++) {
        const half = Math.round(11 * Math.sqrt(Math.max(0, 1 - (dy / 17) ** 2)));
        px(ctx, "#bfe3f2", mx - half, my + dy, half * 2, 1);
      }
      px(ctx, "#e6f6fc", mx - 6, my - 12, 3, 10);
      px(ctx, "#e6f6fc", mx - 2, my - 14, 2, 5);
      px(ctx, "#fff3a0", mx - 1, my - 24, 2, 3);
      // The grooming table, a towel and a brush on it.
      const ty = H2 - 26;
      px(ctx, P.outline, 70, ty, 60, 8);
      px(ctx, "#d59a5e", 71, ty + 1, 58, 5);
      px(ctx, "#e9b57c", 71, ty + 1, 58, 1);
      px(ctx, P.outline, 74, ty + 8, 4, 18);
      px(ctx, "#a7764a", 75, ty + 8, 2, 17);
      px(ctx, P.outline, 122, ty + 8, 4, 18);
      px(ctx, "#a7764a", 123, ty + 8, 2, 17);
      px(ctx, P.outline, 80, ty - 4, 26, 5);
      px(ctx, "#9fd3f0", 81, ty - 3, 24, 3);
      px(ctx, "#ffffff", 83, ty - 3, 2, 3);
      px(ctx, "#ffffff", 89, ty - 3, 2, 3);
      px(ctx, "#ffffff", 95, ty - 3, 2, 3);
      px(ctx, P.outline, 110, ty - 3, 12, 4);
      px(ctx, "#e8566b", 111, ty - 2, 5, 2);
      px(ctx, "#f6ecd9", 116, ty - 2, 5, 2);
      // The dryer on its stand.
      px(ctx, P.outline, 141, 18, 3, H2 - 20);
      px(ctx, "#c3cad3", 142, 19, 1, H2 - 22);
      px(ctx, P.outline, 134, 10, 18, 12);
      px(ctx, "#f27aac", 135, 11, 16, 10);
      px(ctx, "#ffb3d1", 136, 12, 6, 2);
      px(ctx, P.outline, 136, H2 - 4, 14, 3);
      px(ctx, "#c3cad3", 137, H2 - 3, 12, 1);
      // A paw-print rug in front.
      for (const [rx, ry] of [[22, H2 - 14], [34, H2 - 9], [46, H2 - 15]]) {
        px(ctx, "#c9bfa6", rx, ry, 6, 5);
        px(ctx, "#c9bfa6", rx - 1, ry - 3, 2, 2);
        px(ctx, "#c9bfa6", rx + 2, ry - 4, 2, 2);
        px(ctx, "#c9bfa6", rx + 5, ry - 3, 2, 2);
      }
      break;
    }
    case "pet_pen": {
      // A low picket fence round the straw, with a water bowl and a tag.
      [c, ctx] = makeCanvas(w, h + 6);
      overhang = 6;
      const wood = "#f2ead8";
      const shade = "#c9bfa6";
      for (let x = 2; x < w - 2; x += 6) {
        px(ctx, P.outline, x, 0, 4, 12);
        px(ctx, wood, x + 1, 1, 2, 10);
        px(ctx, P.outline, x, h - 6, 4, 12);
        px(ctx, wood, x + 1, h - 5, 2, 10);
      }
      px(ctx, P.outline, 1, 4, w - 2, 3);
      px(ctx, shade, 2, 5, w - 4, 1);
      px(ctx, P.outline, 1, h - 2, w - 2, 3);
      px(ctx, shade, 2, h - 1, w - 4, 1);
      px(ctx, P.outline, 0, 0, 3, h + 6);
      px(ctx, wood, 1, 1, 1, h + 4);
      px(ctx, P.outline, w - 3, 0, 3, h + 6);
      px(ctx, wood, w - 2, 1, 1, h + 4);
      oval(ctx, P.outline, w - 14, h - 14, 6, 3);
      oval(ctx, "#7fb5d8", w - 14, h - 14.5, 5, 2);
      break;
    }
    case "mannequin": {
      // A round base and a pole: the figure on it wears the goods.
      [c, ctx] = makeCanvas(w, h);
      oval(ctx, P.outline, 16, 28, 9, 3.5);
      oval(ctx, "#c9c2b0", 16, 27.5, 8, 2.5);
      break;
    }
    case "fitting_room": {
      // A booth with a curtain half drawn.
      [c, ctx] = makeCanvas(w, h + 40);
      overhang = 40;
      px(ctx, "rgba(0,0,0,0.15)", 2, h + 34, w - 4, 6);
      px(ctx, P.outline, 0, 0, w, h + 40);
      px(ctx, P.wood, 2, 2, w - 4, 6);
      px(ctx, "#efe3cf", 2, 8, w - 4, h + 30);
      px(ctx, "#8a5d8a", 2, 8, (w - 4) * 0.6, h + 30);
      for (let x = 6; x < (w - 4) * 0.6; x += 6) px(ctx, "#6f4a6f", x, 8, 2, h + 30);
      label(ctx, "Fitting", w / 2, 5, "#fff9ec", 8);
      break;
    }
    case "mirror": {
      // A tall standing mirror.
      [c, ctx] = makeCanvas(w, h + 44);
      overhang = 44;
      px(ctx, "rgba(0,0,0,0.15)", 6, h + 38, w - 12, 6);
      px(ctx, P.outline, 10, 0, w - 20, h + 40);
      px(ctx, P.wood, 12, 2, w - 24, h + 36);
      px(ctx, "#cfe8f5", 15, 5, w - 30, h + 28);
      px(ctx, "#f4fbff", 18, 8, 4, 18);
      px(ctx, "#f4fbff", 24, 12, 2, 10);
      break;
    }
    case "shelf": {
      // A small wooden stand with the goods on top.
      [c, ctx] = makeCanvas(w, h + 10);
      overhang = 10;
      px(ctx, "rgba(0,0,0,0.15)", 3, h + 6, w - 6, 4);
      px(ctx, P.outline, 2, 10, w - 4, h - 2);
      px(ctx, P.wood, 3, 11, w - 6, h - 4);
      px(ctx, P.woodDark, 3, 11, w - 6, 3);
      px(ctx, P.woodDark, 3, h + 2, w - 6, 2);
      break;
    }
    case "counter": {
      // A shop counter with a little bell.
      [c, ctx] = makeCanvas(w, h + 20);
      overhang = 20;
      px(ctx, "rgba(0,0,0,0.15)", 2, h + 14, w - 4, 6);
      px(ctx, P.outline, 0, 6, w, h + 12);
      px(ctx, P.wood, 1, 7, w - 2, h + 10);
      px(ctx, P.woodDark, 1, 7, w - 2, 4);
      px(ctx, "#f6c343", w / 2 - 3, 1, 6, 6);
      px(ctx, P.outline, w / 2 - 1, 0, 2, 2);
      break;
    }
    case "mall_directory": {
      // A lit board with a little map of the floor.
      [c, ctx] = makeCanvas(w, h + 40);
      overhang = 40;
      px(ctx, P.outline, w / 2 - 2, 30, 4, h + 10);
      px(ctx, P.outline, 0, 0, w, 34);
      px(ctx, "#2d3540", 2, 2, w - 4, 30);
      px(ctx, "#8cc46a", 20, 10, w - 40, 14);
      for (let i = 0; i < 6; i++) px(ctx, ["#c8553d", "#3f7a8a", "#c27a3c", "#8a5d8a", "#5d8a4e", "#f6c343"][i], 6 + i * 9, 5, 7, 4);
      px(ctx, "#e8566b", w / 2 - 2, 26, 4, 4);
      break;
    }
    case "popup": {
      // The seasonal pop-up: a striped tent stand with bunting.
      [c, ctx] = makeCanvas(w, h + 36);
      overhang = 36;
      px(ctx, "rgba(0,0,0,0.15)", 4, h + 30, w - 8, 6);
      for (let i = 0; i < 8; i++) px(ctx, i % 2 ? "#fff9ec" : "#e8566b", i * (w / 8), 6, w / 8, 18);
      px(ctx, P.outline, 0, 24, w, 2);
      for (let i = 0; i < 12; i++) px(ctx, ["#f6c343", "#9fc3d6", "#a5d27a"][i % 3], 4 + i * (w / 12), 0, 6, 6);
      px(ctx, P.outline, 4, 26, w - 8, h + 8);
      px(ctx, P.wood, 5, 27, w - 10, h + 6);
      label(ctx, "Pop-up", w / 2, 38, "#fff9ec", 11);
      break;
    }
    case "mall_exit": {
      // Glass double doors out to the Market.
      [c, ctx] = makeCanvas(w, h + 40);
      overhang = 40;
      px(ctx, P.outline, 0, 0, w, h + 40);
      px(ctx, "#9fc3d6", 3, 3, w / 2 - 4, h + 34);
      px(ctx, "#9fc3d6", w / 2 + 1, 3, w / 2 - 4, h + 34);
      px(ctx, "#d6ecf5", 6, 6, 6, 18);
      px(ctx, "#d6ecf5", w / 2 + 4, 6, 6, 18);
      label(ctx, "Exit", w / 2, h + 26, "#3b3a2e", 10);
      break;
    }
    case "postbox": {
      // A red postbox on a post, by a home's door.
      [c, ctx] = makeCanvas(w, h + 22);
      overhang = 22;
      px(ctx, "rgba(0,0,0,0.15)", 8, h + 16, 16, 5);
      px(ctx, P.outline, 14, 14, 4, h + 6);
      const [body, lid] = POSTBOX[o.style ?? 0] ?? POSTBOX[0];
      px(ctx, P.outline, 7, 2, 18, 16);
      px(ctx, body, 8, 3, 16, 14);
      px(ctx, lid, 8, 3, 16, 3);
      px(ctx, P.outline, 11, 8, 10, 2);
      px(ctx, "#f6c343", 24, 6, 3, 6);
      break;
    }
    case "stall": {
      // A market stall: a striped awning in its own colour over a counter.
      const n = Number((o.label ?? "stall:1").split(":")[1]) || 1;
      const colour = ["#c8553d", "#3f7a8a", "#5d8a4e", "#c27a3c", "#8a5d8a", "#4f6d8a"][(n - 1) % 6];
      [c, ctx] = makeCanvas(w, h + 40);
      overhang = 40;
      px(ctx, "rgba(0,0,0,0.15)", 4, h + 34, w - 8, 6);
      px(ctx, P.outline, 4, 8, 3, h + 30);
      px(ctx, P.outline, w - 7, 8, 3, h + 30);
      for (let i = 0; i < 6; i++) px(ctx, i % 2 ? "#f4f1d8" : colour, i * (w / 6), 0, w / 6, 14);
      px(ctx, P.outline, 0, 14, w, 2);
      px(ctx, P.outline, 2, 30, w - 4, h + 8);
      px(ctx, P.wood, 3, 31, w - 6, h + 6);
      px(ctx, P.woodDark, 3, 31, w - 6, 3);
      label(ctx, String(n), w / 2, 44, "#fff9ec", 12);
      break;
    }
    case "mall_entrance":
    case "apartments":
    case "post_office":
    case "building": {
      // The city's buildings, each in its own materials (world/facade.ts);
      // anything without a look of its own gets a cosy brick one.
      const name = o.label ?? "";
      const f = BUILDINGS[name] ?? { wall: "brick", wallColor: "#a8553f", trim: "#efe3c8", roof: "tiles", roofColor: "#7a4a3a", windows: "square", flowers: true, chimneys: 1 };
      [c, ctx] = makeCanvas(w, h + 32);
      overhang = 32;
      drawFacade(ctx, w, h + 32, f, name, (t, cx, y, col, size) => label(ctx, t, cx, y, col, size), { roofTop: 16 });
      break;
    }
    case "house": {
      // A house in the home blocks (world/houseart.ts), in its paint if its
      // resident has done it up.
      [c, ctx] = makeCanvas(w, h + HOUSE_OVERHANG);
      overhang = HOUSE_OVERHANG;
      drawHouse(ctx, o, w, h, o.style ? FACADES[o.style] : undefined, o.looks);
      break;
    }
    case "city_gate": {
      // Stone pillars with lanterns: the way out into the city.
      const tall = o.h > o.w;
      [c, ctx] = makeCanvas(w + (tall ? 16 : 0), h + 40);
      overhang = 40;
      const pillar = (x: number, y: number) => {
        px(ctx, "rgba(0,0,0,0.15)", x - 2, y + 36, 16, 5);
        px(ctx, P.outline, x, y, 12, 40);
        px(ctx, "#c9c2b0", x + 1, y + 1, 10, 38);
        px(ctx, "#b2aa96", x + 1, y + 12, 10, 2);
        px(ctx, P.outline, x + 2, y - 8, 8, 9);
        px(ctx, "#f6c343", x + 3, y - 7, 6, 7);
      };
      if (tall) {
        pillar(2, 8);
        pillar(2, h + 40 - 44);
        label(ctx, "City", 10, h / 2 + 24, "#5a3b2b", 10);
      } else {
        pillar(0, 0);
        pillar(w - 12, 0);
        px(ctx, P.outline, 0, 6, w, 6);
        px(ctx, "#c9c2b0", 1, 7, w - 2, 4);
      }
      break;
    }
    case "homes_gate": {
      [c, ctx] = makeCanvas(w, h + 16);
      overhang = 16;
      px(ctx, P.outline, 4, 0, 14, h + 16);
      px(ctx, P.wood, 6, 2, 10, h + 12);
      label(ctx, "🏡", w / 2, h / 2 + 16, "#000", 20);
      break;
    }
    case "fog_gate": {
      [c, ctx] = makeCanvas(w + 64, h + 32);
      overhang = 32;
      for (let i = 0; i < 18; i++) {
        const s = hash(i, o.y, 99);
        circle(ctx, "rgba(240,244,242,0.85)", 8 + (s % (w + 48)), 16 + ((s >>> 8) % (h + 8)), 10 + (s % 10));
      }
      px(ctx, P.trunk, 10, h / 2 + 8, 4, 30);
      px(ctx, P.outline, 0, h / 2 - 8, 26, 18);
      px(ctx, P.wood, 1, h / 2 - 7, 24, 16);
      label(ctx, "?", 13, h / 2 + 1, "#5a3b2b", 12);
      break;
    }
    case "market_cart": {
      [c, ctx] = makeCanvas(w, h + 40);
      overhang = 40;
      // Striped awning on poles over a wooden cart.
      px(ctx, P.outline, 4, 6, 3, h + 30);
      px(ctx, P.outline, w - 7, 6, 3, h + 30);
      for (let i = 0; i < 8; i++) px(ctx, i % 2 ? "#f4f1d8" : "#5d8a4e", i * (w / 8), 0, w / 8, 12);
      px(ctx, P.outline, 0, 12, w, 2);
      px(ctx, P.outline, 2, 26, w - 4, h + 8);
      px(ctx, P.wood, 3, 27, w - 6, h + 6);
      for (const [x, col] of [[10, "#e8566b"], [20, "#f6c343"], [36, "#9fb7c4"], [46, "#9b7fd4"]] as [number, string][]) {
        px(ctx, col, x, 22, 6, 5);
      }
      label(ctx, "Market", w / 2, 36, "#fff9ec", 11);
      break;
    }
    case "park_gate": {
      [c, ctx] = makeCanvas(w, h + 24);
      overhang = 24;
      px(ctx, P.outline, 2, 0, 6, h + 24);
      px(ctx, P.outline, w - 8, 0, 6, h + 24);
      px(ctx, P.wood, 3, 1, 4, h + 22);
      px(ctx, P.wood, w - 7, 1, 4, h + 22);
      px(ctx, P.outline, 0, 2, w, 8);
      px(ctx, P.wood, 1, 3, w - 2, 6);
      label(ctx, "🌳", w / 2, 18, "#000", 12);
      break;
    }
    case "board_sports":
    case "board_art":
    case "board_music":
    case "board_games":
    case "notice_board":
    case "story_board": {
      // A wooden board on two posts: a coloured header with the corner's
      // name over a cork panel with pinned notes.
      [c, ctx] = makeCanvas(w, h + 30);
      overhang = 30;
      const slug = o.kind.replace("board_", "");
      const accent = o.kind === "story_board" ? "#3f7a8a" : (QUARTER_COLORS[slug] ?? "#b5544a");
      px(ctx, "rgba(0,0,0,0.15)", 6, h + 24, w - 12, 5);
      px(ctx, P.outline, 8, 26, 4, h + 4);
      px(ctx, P.outline, w - 12, 26, 4, h + 4);
      px(ctx, P.outline, 2, 2, w - 4, 36);
      px(ctx, P.wood, 3, 3, w - 6, 34);
      px(ctx, "#c99a6a", 6, 14, w - 12, 21);
      const notes = ["#fff9ec", "#fde68a", "#cfe8ff", "#ffd6e0"];
      for (let i = 0; i < 5; i++) {
        const nx = 8 + ((i * 13) % (w - 22));
        const ny = 16 + ((i * 7) % 9);
        px(ctx, notes[i % notes.length], nx, ny, 9, 8);
        px(ctx, "#b5544a", nx + 4, ny, 1, 1);
      }
      px(ctx, accent, 4, 4, w - 8, 9);
      const title = o.kind === "notice_board" ? "NOTICES" : o.kind === "story_board" ? "OUR TOWN" : slug.toUpperCase();
      label(ctx, title, w / 2, 9, "#fff9ec", 7);
      break;
    }
    case "leaderboard": {
      // A leaderboard (on the green, by the arena, the pond, the Splat
      // Yard): a plank board in the other boards' wood, a golden crown on
      // top, its title in gold; the top five are written on the planks
      // (live: world/leadersigns.ts writes them on).
      [c, ctx] = makeCanvas(w, h + LEADER_SIGN.overhang);
      overhang = LEADER_SIGN.overhang;
      const H = h + LEADER_SIGN.overhang;
      const top = 10;
      const bottom = LEADER_SIGN.overhang;
      const plank = ["#b07d4f", "#a3714a", "#bc8a5a", "#9c6b42", "#c49462"];
      px(ctx, "rgba(0,0,0,0.15)", 6, H - 6, w - 12, 5);
      // The two posts, as the other boards have.
      px(ctx, P.outline, 8, bottom, 4, H - bottom - 2);
      px(ctx, P.outline, w - 12, bottom, 4, H - bottom - 2);
      // The board: planks in light wood, the grain in streaks.
      px(ctx, P.outline, 2, top, w - 4, bottom - top + 1);
      px(ctx, plank[0], 3, top + 1, w - 6, bottom - top - 1);
      for (let y = top + 12; y < bottom; y++) {
        let x = 3;
        let i = y * 7;
        while (x < w - 3) {
          const len = 4 + ((i * 37 + y * 13) % 14);
          px(ctx, plank[(i * 3 + y) % plank.length], x, y, Math.min(len, w - 3 - x), 1);
          x += len;
          i++;
        }
      }
      // The title band: darker wood, so the gold shows.
      px(ctx, P.woodDark, 3, top + 1, w - 6, 10);
      px(ctx, P.outline, 3, top + 11, w - 6, 1);
      const title = leaderTitle(o.label ?? "");
      label(ctx, title, w / 2 + 1, top + 7, "#4a3010", 7);
      label(ctx, title, w / 2, top + 6, "#f2c230", 7);
      // The crown on top: gold, rubies, a shine.
      const cx = w / 2;
      px(ctx, "#8a6a10", cx - 8, 3, 16, 8);
      px(ctx, "#f2c230", cx - 7, 4, 14, 6);
      for (const dx of [-7, -1, 5]) {
        px(ctx, "#8a6a10", cx + dx - 1, 0, 4, 4);
        px(ctx, "#f2c230", cx + dx, 1, 2, 3);
      }
      px(ctx, "#ffe680", cx - 7, 4, 14, 1);
      for (const dx of [-5, -1, 3]) px(ctx, "#9a1c10", cx + dx, 6, 2, 3);
      px(ctx, "#ffe680", cx - 6, 5, 1, 1);
      break;
    }
    case "goal": {
      // A football goal standing on the pitch's short side.
      [c, ctx] = makeCanvas(w, h + 12);
      overhang = 12;
      for (let y = 12; y < h + 8; y += 4) px(ctx, "rgba(255,255,255,0.55)", 6, y, w - 10, 1);
      for (let x = 6; x < w - 4; x += 4) px(ctx, "rgba(255,255,255,0.55)", x, 12, 1, h - 4);
      px(ctx, P.outline, 2, 8, 5, h + 4);
      px(ctx, P.chalk, 3, 9, 3, h + 2);
      px(ctx, P.outline, 2, 6, w - 4, 5);
      px(ctx, P.chalk, 3, 7, w - 6, 3);
      px(ctx, P.outline, w - 7, 8, 5, h + 4);
      px(ctx, P.chalk, w - 6, 9, 3, h + 2);
      break;
    }
    case "easels": {
      // Three easels with canvases in progress.
      [c, ctx] = makeCanvas(w, h + 30);
      overhang = 30;
      const art = [
        ["#9fd3ee", "#f6c343", "#5f9a48"],
        ["#f4a7b9", "#9b6fd4", "#fff9ec"],
        ["#ffe08a", "#e8566b", "#4f8fd6"],
      ];
      for (let i = 0; i < 3; i++) {
        const x = i * 32 + 6;
        px(ctx, P.woodDark, x + 3, 22, 2, h + 6);
        px(ctx, P.woodDark, x + 15, 22, 2, h + 6);
        px(ctx, P.woodDark, x + 9, 26, 2, h + 2);
        px(ctx, P.outline, x, 4, 20, 22);
        px(ctx, art[i][0], x + 1, 5, 18, 20);
        px(ctx, art[i][1], x + 4 + i * 2, 9, 6, 6);
        px(ctx, art[i][2], x + 3, 17, 14, 4);
        px(ctx, P.wood, x - 1, 24, 22, 3);
      }
      break;
    }
    case "bandstand": {
      // An octagonal-ish bandstand: raised platform, posts and a roof.
      [c, ctx] = makeCanvas(w, h + 44);
      overhang = 44;
      const top = 44;
      px(ctx, "rgba(0,0,0,0.15)", 6, top + h - 8, w - 12, 8);
      px(ctx, P.outline, 4, top + h - 30, w - 8, 24);
      px(ctx, "#efe3cf", 5, top + h - 29, w - 10, 6);
      px(ctx, P.wood, 5, top + h - 23, w - 10, 16);
      for (let x = 10; x < w - 10; x += 12) px(ctx, P.woodDark, x, top + h - 22, 2, 14);
      for (const x of [10, w / 2 - 2, w - 14]) px(ctx, "#fff9ec", x, 26, 4, top + h - 54);
      polygon(ctx, P.outline, [
        [0, 30],
        [w / 2, 0],
        [w, 30],
      ]);
      polygon(ctx, "#5d8a4e", [
        [3, 29],
        [w / 2, 2],
        [w - 3, 29],
      ]);
      px(ctx, P.outline, 0, 28, w, 5);
      px(ctx, "#f4f1d8", 1, 29, w - 2, 3);
      for (let x = 2; x < w - 2; x += 10) px(ctx, "#e8566b", x, 32, 5, 3);
      label(ctx, "♪", w / 2, 18, "#fff9ec", 12);
      break;
    }
    case "arcade": {
      // A row of arcade cabinets with glowing screens.
      [c, ctx] = makeCanvas(w, h + 34);
      overhang = 34;
      const bodies = ["#e0943a", "#4f8fd6", "#d6609a"];
      for (let i = 0; i < 3; i++) {
        const x = i * 32 + 4;
        px(ctx, P.outline, x, 2, 24, h + 30);
        px(ctx, bodies[i], x + 1, 3, 22, h + 28);
        px(ctx, P.outline, x + 3, 6, 18, 4);
        px(ctx, "#fff3c4", x + 4, 7, 16, 2);
        px(ctx, P.outline, x + 3, 12, 18, 16);
        px(ctx, "#1d2b3a", x + 4, 13, 16, 14);
        px(ctx, ["#7ee081", "#ffe08a", "#9fd3ee"][i], x + 6 + i * 3, 16 + i * 2, 4, 4);
        px(ctx, "#e8566b", x + 12, 22, 3, 2);
        px(ctx, P.outline, x + 2, 30, 20, 6);
        px(ctx, "#3b3a2e", x + 3, 31, 18, 4);
        px(ctx, "#e8566b", x + 6, 32, 2, 2);
        px(ctx, "#f6c343", x + 14, 32, 2, 2);
      }
      break;
    }
    case "old_oak": {
      // The Old Oak: a great gnarled tree, older than the town.
      [c, ctx] = makeCanvas(w, h + 72);
      overhang = 72;
      const ox = 0;
      px(ctx, "rgba(0,0,0,0.2)", ox + 4, h + 60, w - 8, 10);
      // Trunk and roots.
      px(ctx, P.outline, ox + 34, 70, 30, h - 4);
      px(ctx, P.trunk, ox + 36, 70, 26, h - 6);
      px(ctx, "#6a4a2c", ox + 42, 80, 3, h - 20);
      px(ctx, "#6a4a2c", ox + 52, 90, 3, h - 30);
      px(ctx, P.outline, ox + 22, h + 58, 54, 6);
      px(ctx, P.trunk, ox + 24, h + 58, 50, 4);
      // A low branch reaching out for the swing.
      px(ctx, P.outline, ox + 58, 98, 36, 7);
      px(ctx, P.trunk, ox + 59, 99, 34, 5);
      // Canopy: layered blobs.
      for (const [bx, by, r, col] of [
        [ox + 48, 46, 46, P.outline],
        [ox + 48, 46, 45, "#4f8a3d"],
        [ox + 22, 56, 26, "#4f8a3d"],
        [ox + 76, 58, 26, "#4f8a3d"],
        [ox + 48, 38, 34, P.leaf],
        [ox + 30, 34, 18, P.leafLight],
        [ox + 64, 30, 14, P.leafLight],
        [ox + 50, 64, 18, P.leaf],
      ] as [number, number, number, string][]) {
        circle(ctx, col, bx, by, r);
      }
      for (let i = 0; i < 14; i++) px(ctx, "#8fca6b", ox + 16 + (hash(i, 1, 9) % 64), 12 + (hash(i, 2, 9) % 60), 3, 2);
      break;
    }
    case "well": {
      // The wishing well: a stone ring, a little roof, a bucket.
      [c, ctx] = makeCanvas(w, h + 40);
      overhang = 40;
      const top = 40;
      px(ctx, "rgba(0,0,0,0.18)", 6, top + h - 10, w - 12, 8);
      px(ctx, P.outline, 6, top + 16, w - 12, h - 20);
      for (let r = 0; r < 4; r++) {
        for (let k = 0; k < 4; k++) px(ctx, (r + k) % 2 ? P.stone : P.stoneDark, 8 + k * 12, top + 18 + r * 9, 11, 8);
      }
      oval(ctx, P.outline, w / 2, top + 16, w / 2 - 6, 9);
      oval(ctx, "#2b4a5a", w / 2, top + 16, w / 2 - 9, 6);
      px(ctx, P.outline, 10, 6, 4, top + 12);
      px(ctx, P.outline, w - 14, 6, 4, top + 12);
      polygon(ctx, P.outline, [[2, 12], [w / 2, -2], [w - 2, 12]]);
      polygon(ctx, "#b5544a", [[5, 11], [w / 2, 1], [w - 5, 11]]);
      px(ctx, "#8b6a4b", w / 2, 12, 1, 16);
      px(ctx, P.outline, w / 2 - 4, 28, 9, 7);
      px(ctx, P.wood, w / 2 - 3, 29, 7, 5);
      break;
    }
    case "maze_heart": {
      // A stone sundial among flowers at the heart of the maze.
      [c, ctx] = makeCanvas(w, h + 20);
      overhang = 20;
      px(ctx, P.outline, 10, 18, 12, h);
      px(ctx, P.stone, 11, 19, 10, h - 2);
      oval(ctx, P.outline, 16, 16, 12, 6);
      oval(ctx, "#cfc9bb", 16, 16, 11, 5);
      polygon(ctx, P.outline, [[16, 4], [16, 16], [22, 16]]);
      for (const [fx, col] of [[3, "#f4a7b9"], [26, "#ffe08a"], [6, "#c9a7f4"], [24, "#ffffff"]] as [number, string][]) {
        px(ctx, col, fx, h + 12, 3, 3);
      }
      break;
    }
    case "tiny_door": {
      // A hollow stump with a tiny round door, and a light on inside.
      [c, ctx] = makeCanvas(w, h + 20);
      overhang = 20;
      px(ctx, P.outline, 3, 6, 26, h + 12);
      px(ctx, P.trunk, 4, 9, 24, h + 8);
      oval(ctx, P.outline, 16, 7, 13, 5);
      oval(ctx, "#c99a6a", 16, 7, 12, 4);
      disc(ctx, P.outline, 16, h + 8, 7);
      disc(ctx, "#5d8a4e", 16, h + 8, 6);
      px(ctx, "#5d8a4e", 10, h + 8, 12, 9);
      px(ctx, "#f6c343", 19, h + 10, 2, 2);
      px(ctx, "#ffe39a", 12, 18, 4, 4);
      break;
    }
    case "signpost": {
      [c, ctx] = makeCanvas(w, h + 28);
      overhang = 28;
      px(ctx, P.outline, 14, 4, 4, h + 22);
      px(ctx, P.wood, 15, 5, 2, h + 20);
      polygon(ctx, P.outline, [[3, 6], [26, 6], [30, 10], [26, 14], [3, 14]]);
      polygon(ctx, "#efe3cf", [[4, 7], [25, 7], [28, 10], [25, 13], [4, 13]]);
      polygon(ctx, P.outline, [[29, 16], [6, 16], [2, 20], [6, 24], [29, 24]]);
      polygon(ctx, "#efe3cf", [[28, 17], [7, 17], [4, 20], [7, 23], [28, 23]]);
      px(ctx, P.woodDark, 8, 10, 14, 1);
      px(ctx, P.woodDark, 10, 20, 14, 1);
      break;
    }
    case "tailor": {
      // The tailor's tent: striped canvas, a sign with a coat hanger, and a
      // curtain to change behind.
      [c, ctx] = makeCanvas(w, h + 40);
      overhang = 40;
      const top = 40;
      px(ctx, "rgba(0,0,0,0.18)", 4, top + h - 6, w - 8, 6);
      polygon(ctx, P.outline, [[2, top + h - 2], [2, top - 6], [w / 2, top - 30], [w - 2, top - 6], [w - 2, top + h - 2]]);
      for (let i = 0; i < 8; i++) {
        const x0 = 4 + i * ((w - 8) / 8);
        polygon(ctx, i % 2 ? "#f4f1d8" : "#c8553d", [[x0, top + h - 3], [x0, top - 5], [w / 2, top - 27], [x0 + (w - 8) / 8, top - 5], [x0 + (w - 8) / 8, top + h - 3]]);
      }
      px(ctx, P.outline, w / 2 - 12, top + 4, 24, h - 6);
      px(ctx, "#7a4a8c", w / 2 - 11, top + 5, 22, h - 8);
      px(ctx, "#9a6aac", w / 2 - 11, top + 5, 3, h - 8);
      px(ctx, "#9a6aac", w / 2 + 2, top + 5, 3, h - 8);
      // the sign
      px(ctx, P.outline, w / 2 - 10, top - 20, 20, 12);
      px(ctx, P.wood, w / 2 - 9, top - 19, 18, 10);
      px(ctx, P.outline, w / 2 - 1, top - 18, 2, 2);
      polygon(ctx, P.outline, [[w / 2 - 6, top - 11], [w / 2, top - 16], [w / 2 + 6, top - 11]]);
      polygon(ctx, P.wood, [[w / 2 - 4, top - 12], [w / 2, top - 15], [w / 2 + 4, top - 12]]);
      px(ctx, "#f6c343", w / 2 - 1, top - 31, 2, 3);
      break;
    }
    case "wardrobe": {
      // A tall wooden wardrobe with a mirror on one door.
      [c, ctx] = makeCanvas(w, h + 40);
      overhang = 40;
      const top = 40;
      px(ctx, P.outline, 3, top - 36, w - 6, h + 34);
      px(ctx, P.wood, 4, top - 35, w - 8, h + 32);
      px(ctx, P.woodDark, 4, top - 35, w - 8, 3);
      px(ctx, P.woodDark, w / 2 - 1, top - 32, 2, h + 28);
      px(ctx, P.outline, 8, top - 28, w / 2 - 12, h + 14);
      px(ctx, "#cfe3ea", 9, top - 27, w / 2 - 14, h + 12);
      px(ctx, "#ffffff", 11, top - 25, 2, 8);
      px(ctx, "#f6c343", w / 2 - 4, top - 10, 2, 3);
      px(ctx, "#f6c343", w / 2 + 2, top - 10, 2, 3);
      px(ctx, P.outline, 3, top + h - 3, w - 6, 3);
      break;
    }
    case "bar": {
      // The Cozy Cup: an old timber tavern (mugart.ts).
      c = mugArt(w, h, o.label ?? "The Cozy Cup");
      ctx = c.getContext("2d")!;
      overhang = MUG_TOP;
      break;
    }
    case "pinball": {
      // A pinball machine on chrome legs, played from its left end: a
      // painted cabinet with neon trim, the playfield lit up under glass
      // (flippers at both ends, glowing bumpers, lanes of lamps), the
      // flipper buttons at the left, and the backbox standing at the right
      // with its starburst art and marquee lamps.
      [c, ctx] = makeCanvas(w, h + 46);
      overhang = 46;
      const top = 46;
      px(ctx, "rgba(0,0,0,0.35)", 2, top + h - 9, w - 4, 9);
      // chrome legs with levellers
      for (const lx of [7, w - 33]) {
        px(ctx, P.outline, lx, top + h - 18, 6, 15);
        px(ctx, "#dcdcea", lx + 1, top + h - 18, 2, 13);
        px(ctx, "#9a9ab0", lx + 3, top + h - 18, 2, 13);
        px(ctx, P.outline, lx - 1, top + h - 4, 8, 3);
      }
      // the cabinet: dark purple with pink and cyan side stripes
      px(ctx, P.outline, 1, top - 5, w - 24, h - 6);
      px(ctx, "#2a0f3a", 2, top - 4, w - 26, h - 8);
      px(ctx, "#3d1656", 2, top + h - 24, w - 26, 10);
      for (let i = 0; i < w - 26; i += 2) {
        px(ctx, "#ff4fa3", 2 + i, top + h - 22 + ((i >> 3) % 2), 2, 1);
        px(ctx, "#3fe0ff", 2 + i, top + h - 18 - ((i >> 3) % 2), 2, 1);
      }
      px(ctx, "#ffe14f", 2, top + h - 15, w - 26, 1);
      // chrome rails round the glass
      px(ctx, "#c8c8dc", 2, top - 4, w - 26, 2);
      px(ctx, "#c8c8dc", 2, top + h - 26, w - 26, 2);
      // the playfield under glass
      const fx = 6;
      const fy = top;
      const fw = w - 34;
      const fh = h - 28;
      px(ctx, "#0b0618", fx - 1, fy - 1, fw + 2, fh + 2);
      px(ctx, "#2a1450", fx, fy, fw, fh);
      px(ctx, "#3a1868", fx + fw / 2 - 12, fy + 4, 24, fh - 8);
      px(ctx, "#4a2080", fx + fw / 2 - 6, fy + 7, 12, fh - 14);
      // lanes of lamps
      for (let i = 0; i < fw - 8; i += 4) {
        px(ctx, i % 8 ? "#6a4a20" : "#ffe14f", fx + 4 + i, fy + 1, 2, 1);
        px(ctx, i % 8 ? "#6a4a20" : "#ffe14f", fx + 4 + i, fy + fh - 2, 2, 1);
      }
      // chevrons toward each end
      for (let i = 0; i < 3; i++) {
        px(ctx, "#3fe0ff", fx + fw / 2 - 16 - i * 5, fy + fh / 2 - 1, 2, 3);
        px(ctx, "#ff4fa3", fx + fw / 2 + 14 + i * 5, fy + fh / 2 - 1, 2, 3);
      }
      // the holes and the flippers
      px(ctx, "#3fe0ff", fx, fy + fh / 2 - 4, 2, 8);
      px(ctx, "#ff4fa3", fx + fw - 2, fy + fh / 2 - 4, 2, 8);
      for (const [x, y, col] of [[fx + 3, fy + fh / 2 - 7, "#3fe0ff"], [fx + 3, fy + fh / 2 + 5, "#3fe0ff"], [fx + fw - 9, fy + fh / 2 - 7, "#ff4fa3"], [fx + fw - 9, fy + fh / 2 + 5, "#ff4fa3"]] as [number, number, string][]) {
        px(ctx, "#ffffff", x, y, 6, 2);
        px(ctx, col, x + 1, y, 4, 1);
      }
      // glowing bumpers
      for (const [bx, by, col] of [[fw / 2, fh / 2, "#ffe14f"], [fw / 2 - 11, 6, "#5fe08a"], [fw / 2 + 11, 6, "#5fe08a"], [fw / 2 - 11, fh - 7, "#b07bff"], [fw / 2 + 11, fh - 7, "#b07bff"]] as [number, number, string][]) {
        px(ctx, "rgba(255,255,255,0.18)", fx + bx - 3, fy + by - 3, 7, 7);
        px(ctx, col, fx + bx - 2, fy + by - 2, 5, 5);
        px(ctx, "#ffffff", fx + bx - 1, fy + by - 1, 2, 2);
      }
      // the ball, and a gleam across the glass
      px(ctx, "#f0f0f8", fx + fw / 2 - 20, fy + fh / 2 + 3, 3, 3);
      for (let i = 0; i < 12; i++) px(ctx, "rgba(255,255,255,0.14)", fx + 10 + i * 2, fy + 1 + i, 2, 1);
      // the lockdown bar and the flipper buttons at the left end
      px(ctx, "#dcdcea", 1, top - 4, 3, h - 8);
      px(ctx, "#3fe0ff", 0, top + 6, 2, 5);
      px(ctx, "#3fe0ff", 0, top + h - 28, 2, 5);
      // the backbox at the right
      const bx0 = w - 25;
      px(ctx, P.outline, bx0, top - 44, 24, h + 24);
      px(ctx, "#2a0f3a", bx0 + 1, top - 43, 22, h + 22);
      px(ctx, "#c8c8dc", bx0 + 1, top - 43, 22, 2);
      // its art: a starburst behind the lights
      px(ctx, "#0b0618", bx0 + 3, top - 40, 18, 32);
      px(ctx, "#4a1a70", bx0 + 4, top - 39, 16, 30);
      for (let i = 0; i < 6; i++) px(ctx, i % 2 ? "#ff4fa3" : "#ffe14f", bx0 + 11 - i, top - 26 + i, 2 + i * 2, 1);
      // marquee lamps round the glass
      for (let i = 0; i < 8; i++) {
        px(ctx, i % 2 ? "#ffe14f" : "#ff4fa3", bx0 + 3 + i * 2, top - 41, 1, 1);
        px(ctx, i % 2 ? "#ff4fa3" : "#ffe14f", bx0 + 3 + i * 2, top - 8, 1, 1);
      }
      label(ctx, "PIN", bx0 + 12, top - 34, "#ffe14f", 7);
      label(ctx, "BALL", bx0 + 12, top - 17, "#3fe0ff", 7);
      // its speaker grille and a coin slot
      for (let i = 0; i < 4; i++) px(ctx, "#140820", bx0 + 5 + i * 4, top - 3, 2, 6);
      px(ctx, "#ffe14f", bx0 + 10, top + 8, 4, 2);
      px(ctx, "#3d1656", bx0 + 1, top + h - 24, 22, 4);
      break;
    }
    case "francy": {
      // Fisherman Franci's things on the dock beside him: a little bucket with a fish
      // tail poking out, a tackle box and a flask of tea.
      [c, ctx] = makeCanvas(w + 16, h);
      left = 0;
      px(ctx, "rgba(0,0,0,0.2)", 20, 27, 14, 3);
      px(ctx, P.outline, 21, 17, 10, 11);
      px(ctx, "#6a8fa8", 22, 18, 8, 9);
      px(ctx, "#8fb3c9", 22, 18, 8, 2);
      px(ctx, "#f6a343", 25, 14, 3, 4);
      px(ctx, "#e8566b", 24, 13, 2, 2);
      px(ctx, P.outline, 22, 16, 8, 1);
      px(ctx, P.outline, 33, 21, 11, 7);
      px(ctx, "#b5443a", 34, 22, 9, 5);
      px(ctx, "#e9d6a8", 37, 22, 3, 1);
      px(ctx, P.outline, 41, 15, 5, 13);
      px(ctx, "#5f8a6a", 42, 16, 3, 11);
      px(ctx, "#d9b453", 42, 16, 3, 2);
      break;
    }
    case "fisherman": {
      // His things on the boards beside him: a bucket of fish and a tackle box.
      [c, ctx] = makeCanvas(w, h);
      px(ctx, "rgba(0,0,0,0.2)", 1, 26, 12, 3);
      px(ctx, P.outline, 2, 16, 10, 11);
      px(ctx, "#5d7a8a", 3, 17, 8, 9);
      px(ctx, "#7a9aaa", 3, 17, 8, 2);
      px(ctx, "#9fb7c4", 4, 15, 3, 3);
      px(ctx, "#f6c343", 7, 14, 3, 3);
      px(ctx, P.outline, 4, 13, 6, 1);
      px(ctx, P.outline, w - 12, 21, 11, 7);
      px(ctx, "#2f6b3f", w - 11, 22, 9, 5);
      px(ctx, "#c8553d", w - 8, 22, 3, 1);
      break;
    }
    case "fireplace": {
      // A stone fireplace with a crackling fire and candles on the mantel.
      [c, ctx] = makeCanvas(w, h + 40);
      overhang = 40;
      const top = 40;
      px(ctx, P.outline, 4, top - 36, w - 8, h + 34);
      px(ctx, P.stone, 6, top - 34, w - 12, h + 30);
      for (let y = top - 32; y < top + h - 4; y += 8) {
        for (let x = 8 + ((y / 8) % 2) * 8; x < w - 12; x += 16) px(ctx, P.stoneDark, x, y, 12, 1);
      }
      // mantel
      px(ctx, P.outline, 0, top - 24, w, 8);
      px(ctx, "#8a5a33", 1, top - 23, w - 2, 6);
      for (const cx of [14, w - 18]) {
        px(ctx, "#f4ead2", cx, top - 34, 4, 10);
        px(ctx, "#f6c343", cx + 1, top - 38, 2, 4);
      }
      // the hearth and the fire
      px(ctx, P.outline, 18, top - 10, w - 36, h + 4);
      px(ctx, "#2a1d16", 20, top - 8, w - 40, h + 2);
      px(ctx, P.trunk, 26, top + h - 14, w - 52, 5);
      polygon(ctx, "#e8823a", [[28, top + h - 12], [w / 2, top + 6], [w - 28, top + h - 12]]);
      polygon(ctx, "#f6c343", [[36, top + h - 12], [w / 2, top + 16], [w - 36, top + h - 12]]);
      polygon(ctx, "#fff1b0", [[w / 2 - 6, top + h - 12], [w / 2, top + 28], [w / 2 + 6, top + h - 12]]);
      break;
    }
    case "room_paint": {
      // A paint tin and brush, by the door.
      [c, ctx] = makeCanvas(w, h);
      px(ctx, "rgba(0,0,0,0.2)", 7, 27, 18, 3);
      px(ctx, P.outline, 8, 12, 16, 17);
      px(ctx, "#c9ced6", 9, 13, 14, 15);
      px(ctx, "#e8566b", 9, 13, 14, 5);
      px(ctx, "#4f86d8", 9, 21, 14, 4);
      px(ctx, "#8a5a33", 19, 3, 3, 12);
      px(ctx, "#f2c94c", 18, 9, 5, 4);
      break;
    }
    case "home_exit":
    case "bar_exit": {
      // The door out: a glimpse of the park and a doormat.
      [c, ctx] = makeCanvas(w, h + 16);
      overhang = 16;
      px(ctx, P.outline, 0, 0, w, h + 16);
      px(ctx, "#cfe8b8", 3, 3, w - 6, h + 10);
      px(ctx, "#a8d08d", 3, h, w - 6, 13);
      px(ctx, "#8a5a33", 6, h + 6, w - 12, 8);
      label(ctx, "Exit", w / 2, h / 2 + 6, "#3b3a2e", 7);
      break;
    }
    case "arcade_hall": {
      // The arcade: dark purple brick and slate, a neon marquee with bulbs,
      // a neon stripe under the eave and shop windows with neon awnings.
      const top = 64;
      [c, ctx] = makeCanvas(w, h + top);
      overhang = top;
      const H = h + top;
      drawFacade(ctx, w, H, BUILDINGS.Arcade, "Arcade", (t, cx, y, col, size) => label(ctx, t, cx, y, col, size), { roofTop: 40 });
      const eave = Math.round(H * 0.52);
      px(ctx, "rgba(63,224,255,0.3)", 10, eave + 6, w - 20, 6);
      px(ctx, "#3fe0ff", 10, eave + 8, w - 20, 2);
      for (const [x, y, col] of [[22, eave + 22, "#ffe14f"], [w - 26, eave + 26, "#3fe0ff"], [w - 44, H - 40, "#ff4fa3"]] as [number, number, string][]) {
        px(ctx, col, x, y - 3, 2, 8);
        px(ctx, col, x - 3, y, 8, 2);
      }
      break;
    }
    case "arcade_cabinet": {
      // An upright cabinet: a lit marquee with the game's name, a glowing
      // screen showing the game, a joystick and buttons.
      const game = o.label ?? "";
      const COL: Record<string, [string, string]> = {
        Pong: ["#3fe0ff", "#1b6f8a"],
        "Light Cycles": ["#ff4fa3", "#8a1b56"],
        "Connect Four": ["#ffe14f", "#8a7a1b"],
        "Memory Match": ["#b07bff", "#5a2a9a"],
        "Basket Catch": ["#5fe08a", "#1b8a46"],
        "Turbo Racer": ["#ff9a4f", "#9a4a1b"],
        "Tank Duel": ["#c8d84f", "#5a6a1b"],
      };
      const [neon, body] = COL[game] ?? ["#3fe0ff", "#1b6f8a"];
      [c, ctx] = makeCanvas(w, h + 40);
      overhang = 40;
      const top = 40;
      px(ctx, "rgba(0,0,0,0.3)", 6, top + h - 6, w - 12, 6);
      px(ctx, "#0f0a1c", 8, top - 38, w - 16, h + 34);
      px(ctx, body, 10, top - 36, w - 20, h + 30);
      px(ctx, "#140e26", 12, top - 36, 4, h + 30);
      // marquee
      px(ctx, "#0f0a1c", 8, top - 40, w - 16, 14);
      px(ctx, neon, 10, top - 38, w - 20, 10);
      label(ctx, game.length > 9 ? game.split(" ")[0] : game, w / 2, top - 33, "#140e26", 7);
      // screen
      const sx = 16;
      const sy = top - 22;
      const sw = w - 32;
      const sh = 26;
      px(ctx, "#0f0a1c", sx - 2, sy - 2, sw + 4, sh + 4);
      px(ctx, "#05030c", sx, sy, sw, sh);
      switch (game) {
        case "Pong":
          px(ctx, neon, sx + 2, sy + 8, 2, 8);
          px(ctx, neon, sx + sw - 4, sy + 12, 2, 8);
          px(ctx, "#ffffff", sx + sw / 2, sy + 12, 2, 2);
          for (let y = 1; y < sh; y += 4) px(ctx, "#3a3a5a", sx + sw / 2 - 6, sy + y, 1, 2);
          break;
        case "Light Cycles":
          px(ctx, "#3fe0ff", sx + 2, sy + 6, 14, 1);
          px(ctx, "#3fe0ff", sx + 15, sy + 6, 1, 12);
          px(ctx, neon, sx + sw - 3, sy + 18, 1, 6);
          px(ctx, neon, sx + 14, sy + 18, sw - 16, 1);
          break;
        case "Connect Four":
          for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) px(ctx, (r + k) % 3 ? "#3a3a5a" : (k % 2 ? "#ff4fa3" : neon), sx + 4 + k * 7, sy + 5 + r * 7, 4, 4);
          break;
        case "Basket Catch":
          px(ctx, "#e8566b", sx + 8, sy + 4, 3, 3);
          px(ctx, "#ffe14f", sx + 18, sy + 9, 3, 3);
          px(ctx, "#05030c", sx + 12, sy + 13, 3, 3);
          px(ctx, "#ff4f4f", sx + 12, sy + 12, 3, 1);
          px(ctx, "#a0703f", sx + 9, sy + 20, 12, 4);
          break;
        case "Turbo Racer":
          px(ctx, "#2a2a36", sx + 4, sy, sw - 8, sh);
          for (let y = 1; y < sh; y += 6) px(ctx, "#c8c8d8", sx + sw / 2, sy + y, 1, 3);
          px(ctx, neon, sx + 7, sy + 16, 6, 8);
          px(ctx, "#ffe14f", sx + 17, sy + 4, 6, 8);
          break;
        case "Tank Duel":
          px(ctx, "#14200f", sx + 1, sy + 1, sw - 2, sh - 2);
          px(ctx, "#3fe0ff", sx + 4, sy + 14, 6, 5);
          px(ctx, "#3fe0ff", sx + 10, sy + 16, 4, 1);
          px(ctx, "#ff4fa3", sx + sw - 10, sy + 5, 6, 5);
          px(ctx, "#ffe14f", sx + 16, sy + 15, 2, 2);
          px(ctx, "#5a5078", sx + 13, sy + 7, 3, 6);
          break;
        case "Memory Match":
          for (let k = 0; k < 4; k++) px(ctx, k === 1 ? neon : "#3a3a5a", sx + 3 + k * 7, sy + 8, 5, 8);
          break;
        default:
          px(ctx, neon, sx + 4, sy + 4, sw - 8, sh - 8);
      }
      px(ctx, "rgba(255,255,255,0.12)", sx + 1, sy + 1, 3, sh - 2);
      // control panel
      px(ctx, "#0f0a1c", 8, top + 8, w - 16, 10);
      px(ctx, "#2a2046", 10, top + 9, w - 20, 8);
      px(ctx, "#05030c", 20, top + 6, 2, 6);
      px(ctx, "#ff4fa3", 19, top + 4, 4, 3);
      px(ctx, "#ffe14f", 34, top + 11, 3, 3);
      px(ctx, "#3fe0ff", 40, top + 11, 3, 3);
      break;
    }
    case "dance_machine": {
      // The Dance Off: a big screen of arrows between two speakers, a
      // marquee, and the dance floor's rail in front.
      [c, ctx] = makeCanvas(w, h + 48);
      overhang = 48;
      const top = 48;
      px(ctx, "rgba(0,0,0,0.3)", 4, top + h - 6, w - 8, 6);
      px(ctx, "#0f0a1c", 4, top - 46, w - 8, h + 42);
      px(ctx, "#3a1a4a", 6, top - 44, w - 12, h + 38);
      px(ctx, "#0f0a1c", 4, top - 48, w - 8, 14);
      px(ctx, "#ff4fa3", 6, top - 46, w - 12, 10);
      label(ctx, "DANCE OFF", w / 2, top - 41, "#1a0f1e", 8);
      // speakers
      for (const sx of [10, w - 30]) {
        px(ctx, "#0f0a1c", sx, top - 28, 20, 44);
        circle(ctx, "#2a2046", sx + 10, top - 16, 7);
        circle(ctx, "#0f0a1c", sx + 10, top - 16, 3);
        circle(ctx, "#2a2046", sx + 10, top + 6, 7);
        circle(ctx, "#0f0a1c", sx + 10, top + 6, 3);
      }
      // the screen
      const sx = 36;
      const sw = w - 72;
      px(ctx, "#0f0a1c", sx - 2, top - 30, sw + 4, 34);
      px(ctx, "#05030c", sx, top - 28, sw, 30);
      const cols = ["#ff4fa3", "#3fe0ff", "#5fe08a", "#ffe14f"];
      for (let i = 0; i < 4; i++) {
        const ax = sx + 8 + i * ((sw - 16) / 4);
        px(ctx, cols[i], ax, top - 22 + (i % 2) * 8, 8, 8);
        px(ctx, "#5a5078", ax, top - 26, 8, 2);
      }
      px(ctx, "#2a2046", 6, top + h - 12, w - 12, 6);
      break;
    }
    case "dance_floor": {
      // Four dark glass tiles with arrows; they light up during a dance.
      [c, ctx] = makeCanvas(w, h);
      for (let i = 0; i < o.w; i++) {
        const x = i * TILE;
        px(ctx, "#0f0a1c", x + 1, 1, TILE - 2, TILE - 2);
        px(ctx, "#1d1832", x + 3, 3, TILE - 6, TILE - 6);
        px(ctx, "#3a3354", x + 13, 9, 6, 14);
        px(ctx, "#3a3354", x + 9, 13, 14, 6);
      }
      break;
    }
    case "claw_machine": {
      // A claw machine: glass box of plushies under a pink frame.
      [c, ctx] = makeCanvas(w, h + 40);
      overhang = 40;
      const top = 40;
      px(ctx, "rgba(0,0,0,0.3)", 6, top + h - 6, w - 12, 6);
      px(ctx, "#0f0a1c", 6, top - 38, w - 12, h + 34);
      px(ctx, "#ff4fa3", 8, top - 36, w - 16, 8);
      px(ctx, "rgba(160,220,255,0.35)", 10, top - 26, w - 20, 40);
      px(ctx, "#c8c8d8", w / 2 - 1, top - 26, 2, 10);
      px(ctx, "#c8c8d8", w / 2 - 5, top - 16, 10, 2);
      px(ctx, "#c8c8d8", w / 2 - 5, top - 14, 2, 4);
      px(ctx, "#c8c8d8", w / 2 + 3, top - 14, 2, 4);
      for (const [x, col] of [[14, "#ffe14f"], [24, "#5fe08a"], [36, "#3fe0ff"], [44, "#ff9a4f"]] as [number, string][]) {
        circle(ctx, "#0f0a1c", x + 3, top + 8, 5);
        circle(ctx, col, x + 3, top + 8, 4);
        px(ctx, "#0f0a1c", x + 1, top + 6, 1, 1);
        px(ctx, "#0f0a1c", x + 4, top + 6, 1, 1);
      }
      px(ctx, "#2a2046", 8, top + 14, w - 16, h - 18);
      px(ctx, "#ffe14f", w / 2 - 4, top + 18, 8, 3);
      break;
    }
    case "prize_counter": {
      // A glass prize counter full of hats and glasses, under a neon sign.
      [c, ctx] = makeCanvas(w, h + 40);
      overhang = 40;
      const top = 40;
      px(ctx, "#0f0a1c", w / 2 - 44, top - 40, 88, 18);
      px(ctx, "#1a1030", w / 2 - 42, top - 38, 84, 14);
      label(ctx, "PRIZES", w / 2, top - 31, "#ffe14f", 10);
      px(ctx, "#0f0a1c", 0, top - 14, w, h + 12);
      px(ctx, "rgba(160,220,255,0.3)", 2, top - 12, w - 4, 16);
      px(ctx, "#2a2046", 2, top + 4, w - 4, h - 8);
      for (let x = 8; x < w - 12; x += 20) {
        const col = ["#ff4fa3", "#3fe0ff", "#ffe14f", "#5fe08a", "#b07bff"][(x / 20) % 5];
        px(ctx, col, x, top - 6, 10, 6);
        px(ctx, col, x - 2, top, 14, 2);
      }
      px(ctx, "#3fe0ff", 0, top + h - 6, w, 2);
      break;
    }
    case "arena_sign": {
      // A painted board on two posts by the gate: crossed swords and ARENA.
      [c, ctx] = makeCanvas(w, h + 26);
      overhang = 26;
      const top = 26;
      px(ctx, "rgba(0,0,0,0.2)", 6, top + h - 6, w - 12, 5);
      px(ctx, P.outline, 10, top - 6, 4, h + 2);
      px(ctx, P.outline, w - 14, top - 6, 4, h + 2);
      px(ctx, "#6e4b30", 11, top - 6, 2, h + 1);
      px(ctx, "#6e4b30", w - 13, top - 6, 2, h + 1);
      px(ctx, P.outline, 2, top - 26, w - 4, 22);
      px(ctx, "#c9a46a", 3, top - 25, w - 6, 20);
      px(ctx, "#8a5a2a", 3, top - 25, w - 6, 2);
      label(ctx, "ARENA", w / 2, top - 11, "#5a2a12", 9);
      // crossed swords
      for (let k = 0; k < 9; k++) {
        px(ctx, "#d8dce8", w / 2 - 6 + k, top - 22 + Math.floor(k / 2), 1, 1);
        px(ctx, "#d8dce8", w / 2 + 2 - k, top - 22 + Math.floor(k / 2), 1, 1);
      }
      px(ctx, "#c99a2a", w / 2 - 6, top - 23, 2, 2);
      px(ctx, "#c99a2a", w / 2 + 4, top - 23, 2, 2);
      break;
    }
    case "bowling_alley": {
      // Commons Lanes: teal boards and red tiles, a bulb-lit BOWLING
      // marquee, striped awnings, and a big pin standing on the roof.
      const top = 40;
      [c, ctx] = makeCanvas(w, h + top);
      overhang = top;
      const H = h + top;
      drawFacade(ctx, w, H, BUILDINGS.Bowling, "Bowling", (t, cx, y, col, size) => label(ctx, t, cx, y, col, size), { roofTop: 22 });
      // The pin on the roof.
      const pxr = w - 42;
      const pt = 2;
      px(ctx, P.outline, pxr - 8, pt, 16, 44);
      px(ctx, "#f4f1e8", pxr - 6, pt + 2, 12, 40);
      px(ctx, "#ffffff", pxr - 4, pt + 4, 3, 30);
      px(ctx, P.outline, pxr - 8, pt + 14, 3, 6);
      px(ctx, P.outline, pxr + 5, pt + 14, 3, 6);
      px(ctx, "#e8566b", pxr - 6, pt + 10, 12, 3);
      px(ctx, "#e8566b", pxr - 6, pt + 15, 12, 2);
      px(ctx, "rgba(0,0,0,0.25)", pxr - 6, pt + 40, 14, 4);
      break;
    }
    case "bowling_lane": {
      // A lane seen from above: maple boards between dark gutters, the
      // arrows, the foul line at the near end and the pins racked at the far
      // end, under the lane's scoreboard screen on the back wall.
      [c, ctx] = makeCanvas(w, h + 40);
      overhang = 40;
      const top = 40;
      px(ctx, "#0f0a1c", 0, top - 8, w, h + 8);
      px(ctx, "#2a2046", 4, top - 6, 14, h + 6);
      px(ctx, "#2a2046", w - 18, top - 6, 14, h + 6);
      for (let x = 18; x < w - 18; x += 6) px(ctx, (x / 6) % 2 ? "#d9a866" : "#cf9b58", x, top - 6, 6, h + 6);
      px(ctx, "rgba(255,255,255,0.1)", 18, top - 6, w - 36, h + 6);
      // the pin deck (the pins on it are live: world/bowlfx.ts, as they stand in the game)
      px(ctx, "rgba(0,0,0,0.15)", 18, top - 6, w - 36, 52);
      for (let row = 0; row < 4; row++) {
        for (let k = 0; k <= row; k++) {
          const p = lanePinSpot(w, row, k);
          px(ctx, "rgba(0,0,0,0.18)", p.x - 3, top + p.y + 2, 6, 2);
        }
      }
      const mid = w / 2;
      // the arrows, and the foul line
      for (const k of [-2, -1, 0, 1, 2]) px(ctx, "#8a5a2a", Math.round(mid + k * 11) - 2, top + h - 80 + Math.abs(k) * 6, 4, 6);
      px(ctx, "#c8303a", 18, top + h - 6, w - 36, 3);
      // the ball return at the side of the approach
      px(ctx, P.outline, w - 16, top + h - 30, 14, 26);
      px(ctx, "#4f4b6a", w - 14, top + h - 28, 10, 22);
      px(ctx, "#3f7ed0", w - 13, top + h - 26, 8, 8);
      px(ctx, "#e8566b", w - 13, top + h - 16, 8, 8);
      // the scoreboard screen, hung on the back wall
      px(ctx, "#0f0a1c", 6, 0, w - 12, 30);
      px(ctx, "#1a1030", 8, 2, w - 16, 26);
      px(ctx, "rgba(63,224,255,0.25)", 10, 4, w - 20, 22);
      label(ctx, (o.label ?? "LANE").toUpperCase(), w / 2, 15, "#3fe0ff", 8);
      break;
    }
    case "shoe_rack": {
      // Cubbies of rental shoes on the wall: red, blue and green pairs.
      [c, ctx] = makeCanvas(w, h + 32);
      overhang = 32;
      const top = 32;
      px(ctx, P.outline, 0, top - 32, w, h + 30);
      px(ctx, "#8a5a2a", 2, top - 30, w - 4, h + 26);
      const cols = ["#e8566b", "#3f7ed0", "#5fd07a", "#f6c343"];
      for (let row = 0; row < 3; row++) {
        for (let x = 6; x < w - 12; x += 16) {
          const y = top - 26 + row * 18;
          px(ctx, "#5a3a1a", x - 2, y - 2, 16, 16);
          const col = cols[(x / 16 + row) % cols.length | 0];
          px(ctx, col, x, y + 5, 5, 6);
          px(ctx, col, x + 7, y + 5, 5, 6);
          px(ctx, "#f4f1e8", x, y + 9, 5, 2);
          px(ctx, "#f4f1e8", x + 7, y + 9, 5, 2);
        }
      }
      break;
    }
    case "shoe_counter": {
      // The rental counter: a long desk with a SHOES sign and a pair on top.
      [c, ctx] = makeCanvas(w, h + 30);
      overhang = 30;
      const top = 30;
      px(ctx, "#0f0a1c", w / 2 - 34, top - 30, 68, 16);
      px(ctx, "#1a1030", w / 2 - 32, top - 28, 64, 12);
      label(ctx, "SHOES", w / 2, top - 22, "#ff9a4f", 9);
      px(ctx, P.outline, 0, top - 12, w, h + 10);
      px(ctx, "#2f8f8a", 2, top - 10, w - 4, h + 6);
      px(ctx, "#f4e9cf", 2, top - 10, w - 4, 6);
      for (let x = 6; x < w - 6; x += 14) px(ctx, "#e8566b", x, top + h - 8, 7, 3);
      px(ctx, "#e8566b", 20, top - 16, 8, 6);
      px(ctx, "#3f7ed0", 30, top - 16, 8, 6);
      px(ctx, "#f4f1e8", 20, top - 12, 18, 2);
      break;
    }
    case "paintball_hall": {
      // The Splat Yard: a red timber barn spattered all over with paint,
      // a SPLAT YARD marquee, Blue and Red awnings, and a big target on the roof.
      const top = 44;
      [c, ctx] = makeCanvas(w, h + top);
      overhang = top;
      const H = h + top;
      drawFacade(ctx, w, H, BUILDINGS["Splat Yard"], "Splat Yard", (t, cx, y, col, size) => label(ctx, t, cx, y, col, size), { roofTop: 24 });
      // The target on the roof.
      const tx = w - 46;
      const ty = 20;
      for (const [r, col] of [[15, P.outline], [14, "#ffffff"], [11, "#ff4f6a"], [8, "#ffffff"], [5, "#ff4f6a"], [2, "#ffd23f"]] as [number, string][]) circle(ctx, col, tx, ty, r);
      px(ctx, P.outline, tx - 1, ty + 15, 2, 10);
      // Paint all over it, from matches gone by.
      let seed = 777;
      const rnd = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      const paints = ["#3fa9ff", "#ff4f6a", "#ffd23f", "#7ee05a", "#c77dff", "#ff9a3f"];
      for (let i = 0; i < 26; i++) paintSplat(ctx, paints[Math.floor(rnd() * paints.length)], 8 + rnd() * (w - 16), top + 4 + rnd() * (h - 14), 2 + rnd() * 4, rnd);
      break;
    }
    case "bowling_exit": {
      [c, ctx] = makeCanvas(w, h + 16);
      overhang = 16;
      px(ctx, "#0f0a1c", 0, 0, w, h + 16);
      px(ctx, "#2f5a3a", 3, 3, w - 6, h + 10);
      px(ctx, "#2f8f8a", 6, h + 6, w - 12, 8);
      label(ctx, "EXIT", w / 2, h / 2 + 6, "#5fe08a", 7);
      break;
    }
    case "arcade_exit": {
      [c, ctx] = makeCanvas(w, h + 16);
      overhang = 16;
      px(ctx, "#0f0a1c", 0, 0, w, h + 16);
      px(ctx, "#2f5a3a", 3, 3, w - 6, h + 10);
      px(ctx, "#ff4fa3", 6, h + 6, w - 12, 8);
      label(ctx, "EXIT", w / 2, h / 2 + 6, "#5fe08a", 7);
      break;
    }
    case "clothes_shop": {
      // A little boutique: teal roof, a pink-and-cream awning, two display
      // windows with dressed mannequins, and a door in the middle.
      [c, ctx] = makeCanvas(w, h + 56);
      overhang = 56;
      const top = 56;
      px(ctx, "rgba(0,0,0,0.15)", 6, top + h - 8, w - 12, 8);
      // walls
      px(ctx, P.outline, 8, top - 8, w - 16, h + 4);
      px(ctx, "#f3e6d3", 10, top - 6, w - 20, h);
      px(ctx, "#e6d4bb", 10, top + h - 14, w - 20, 8);
      // roof
      polygon(ctx, P.outline, [[0, top + 2], [24, top - 46], [w - 24, top - 46], [w, top + 2]]);
      polygon(ctx, "#4f8a8b", [[4, top], [27, top - 43], [w - 27, top - 43], [w - 4, top]]);
      for (let i = 1; i < 4; i++) px(ctx, "#437778", 6 + i * 4, top - 43 + i * 11, w - 12 - i * 8, 2);
      px(ctx, "#3d6c6d", 0, top - 2, w, 6);
      // sign
      px(ctx, P.outline, w / 2 - 66, top - 38, 132, 22);
      px(ctx, "#fff6e0", w / 2 - 64, top - 36, 128, 18);
      label(ctx, o.label ?? "Clothes Shop", w / 2, top - 27, "#7a3a5a", 14);
      // awning
      const aw = top + 6;
      for (let i = 0; i < 14; i++) {
        const x0 = 10 + i * ((w - 20) / 14);
        const cw = (w - 20) / 14;
        px(ctx, i % 2 ? "#fff6e0" : "#e88aa6", x0, aw, cw, 12);
        oval(ctx, i % 2 ? "#fff6e0" : "#e88aa6", x0 + cw / 2, aw + 12, cw / 2, 4);
      }
      px(ctx, P.outline, 10, aw - 2, w - 20, 2);
      // display windows, each with a mannequin in a dress or a jacket
      for (const [wx, dress] of [[22, "#e8566b"], [w - 22 - 58, "#5d8ab8"]] as [number, string][]) {
        const wy = top + 30;
        px(ctx, P.outline, wx, wy, 58, 58);
        px(ctx, "#cfe3ea", wx + 2, wy + 2, 54, 54);
        px(ctx, "#e4f1f5", wx + 4, wy + 4, 6, 20);
        const mx = wx + 29;
        circle(ctx, P.outline, mx, wy + 16, 6);
        circle(ctx, "#e9d3b5", mx, wy + 16, 5);
        polygon(ctx, P.outline, [[mx - 9, wy + 22], [mx + 9, wy + 22], [mx + 15, wy + 48], [mx - 15, wy + 48]]);
        polygon(ctx, dress, [[mx - 8, wy + 23], [mx + 8, wy + 23], [mx + 13, wy + 47], [mx - 13, wy + 47]]);
        px(ctx, P.outline, mx - 1, wy + 48, 2, 6);
        px(ctx, P.woodDark, wx + 2, wy + 52, 54, 4);
      }
      // door
      const dx = w / 2 - 18;
      px(ctx, P.outline, dx, top + h - 66, 36, 60);
      px(ctx, P.woodDark, dx + 2, top + h - 64, 32, 58);
      px(ctx, "#cfe3ea", dx + 7, top + h - 58, 22, 18);
      px(ctx, "#f6c343", dx + 26, top + h - 34, 3, 3);
      label(ctx, "OPEN", w / 2, top + h - 30, "#fff6e0", 7);
      break;
    }
    case "clothes_rack": {
      // A rail on two posts; what hangs on it depends on the rack.
      [c, ctx] = makeCanvas(w, h + 40);
      overhang = 40;
      const top = 40;
      px(ctx, "rgba(0,0,0,0.15)", 4, top + h - 8, w - 8, 6);
      px(ctx, P.outline, 4, top - 34, 4, h + 26);
      px(ctx, P.outline, w - 8, top - 34, 4, h + 26);
      px(ctx, P.outline, 2, top + h - 10, 10, 4);
      px(ctx, P.outline, w - 12, top + h - 10, 10, 4);
      px(ctx, P.outline, 4, top - 34, w - 8, 3);
      const colors = ["#e8566b", "#5d8ab8", "#f6c343", "#7fb069", "#9b7fd4", "#f28c9b", "#4f8a8b"];
      const kind = o.label ?? "";
      for (let i = 0; i < 6; i++) {
        const x = 16 + i * ((w - 32) / 5);
        const col = colors[(i + kind.length) % colors.length];
        px(ctx, P.outline, x - 1, top - 31, 2, 4); // hanger hook
        if (kind === "Hats") {
          // hats on hooks: a beanie, a cap…
          oval(ctx, P.outline, x, top - 18, 8, 7);
          oval(ctx, col, x, top - 19, 7, 6);
          px(ctx, i % 2 ? col : "#fff6e0", x - 7, top - 14, 14, 3);
        } else if (kind === "Accessories") {
          // scarves hanging down, with glasses and bows pinned on
          px(ctx, P.outline, x - 4, top - 27, 8, 30);
          px(ctx, col, x - 3, top - 26, 6, 28);
          px(ctx, "#fff6e0", x - 3, top - 18, 6, 2);
          if (i % 2) {
            px(ctx, P.outline, x - 6, top - 22, 5, 3);
            px(ctx, P.outline, x + 1, top - 22, 5, 3);
          }
        } else {
          // shirts and dresses on hangers
          polygon(ctx, P.outline, [[x - 9, top - 27], [x + 9, top - 27], [x + 11, top + 4], [x - 11, top + 4]]);
          polygon(ctx, col, [[x - 8, top - 26], [x + 8, top - 26], [x + 10, top + 3], [x - 10, top + 3]]);
          px(ctx, "rgba(255,255,255,0.25)", x - 6, top - 24, 3, 24);
        }
      }
      break;
    }
    case "shop_counter": {
      // A wooden counter with a till and a pile of folded jumpers.
      [c, ctx] = makeCanvas(w, h + 24);
      overhang = 24;
      const top = 24;
      px(ctx, P.outline, 0, top - 4, w, h + 2);
      px(ctx, P.wood, 2, top - 2, w - 4, h - 2);
      px(ctx, "#c99567", 0, top - 8, w, 6);
      px(ctx, P.outline, 0, top - 9, w, 1);
      for (let x = 14; x < w - 8; x += 24) px(ctx, P.woodDark, x, top + 2, 2, h - 8);
      // till
      px(ctx, P.outline, w - 46, top - 26, 30, 20);
      px(ctx, "#9fb7c4", w - 44, top - 24, 26, 10);
      px(ctx, "#6e8794", w - 44, top - 14, 26, 6);
      px(ctx, "#f6c343", w - 36, top - 22, 10, 4);
      // folded jumpers
      for (const [i, col] of [[0, "#e8566b"], [1, "#7fb069"], [2, "#f6c343"]] as [number, string][]) {
        px(ctx, P.outline, 18, top - 14 - i * 6, 28, 7);
        px(ctx, col, 19, top - 13 - i * 6, 26, 5);
      }
      break;
    }
    case "shop_exit": {
      // The open door: daylight and a doormat.
      [c, ctx] = makeCanvas(w, h + 16);
      overhang = 16;
      px(ctx, P.outline, 0, 0, w, h + 16);
      px(ctx, "#cfe8b8", 3, 3, w - 6, h + 10);
      px(ctx, "#a8d08d", 3, h, w - 6, 13);
      px(ctx, "#b5544a", 6, h + 6, w - 12, 8);
      label(ctx, "Exit", w / 2, h / 2 + 6, "#3b3a2e", 7);
      break;
    }
    case "campfire": {
      // A ring of stones and crossed logs; the flames are animated on top.
      [c, ctx] = makeCanvas(w + 16, h + 8);
      overhang = 8;
      const cx = (w + 16) / 2;
      const cy = 8 + h / 2 + 4;
      oval(ctx, "rgba(0,0,0,0.2)", cx, cy + 4, 18, 7);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const sx = cx + Math.cos(a) * 15;
        const sy = cy + Math.sin(a) * 7;
        oval(ctx, P.outline, sx, sy, 4, 3);
        oval(ctx, i % 2 ? P.stone : P.stoneDark, sx, sy - 1, 3, 2);
      }
      px(ctx, P.outline, cx - 11, cy - 3, 22, 6);
      px(ctx, P.trunk, cx - 10, cy - 2, 20, 4);
      px(ctx, "#3a2a1c", cx - 4, cy - 4, 8, 3);
      break;
    }
    case "lantern_stand": {
      // A little wooden stand with paper lanterns waiting for wishes.
      [c, ctx] = makeCanvas(w + 16, h + 36);
      overhang = 36;
      const top = 36;
      px(ctx, "rgba(0,0,0,0.18)", 4, top + h - 6, w + 8, 5);
      px(ctx, P.outline, 6, top - 8, 3, h + 4);
      px(ctx, P.outline, w + 7, top - 8, 3, h + 4);
      px(ctx, P.outline, 3, top - 2, w + 10, 10);
      px(ctx, P.wood, 4, top - 1, w + 8, 8);
      for (const [lx, ly, col] of [[6, top - 14, "#f28c6b"], [16, top - 20, "#ffd27a"], [26, top - 13, "#f4a7b9"], [15, top - 6, "#ffe9a8"]] as [number, number, string][]) {
        px(ctx, P.outline, lx - 1, ly - 1, 9, 11);
        px(ctx, col, lx, ly, 7, 9);
        px(ctx, "rgba(255,255,255,0.5)", lx + 1, ly + 1, 2, 7);
      }
      px(ctx, P.outline, 3, top - 30, w + 10, 2);
      break;
    }
    case "bottles": {
      // A driftwood crate of corked bottles, and paper and a pencil.
      [c, ctx] = makeCanvas(w, h + 14);
      overhang = 14;
      px(ctx, "rgba(0,0,0,0.18)", 3, h + 8, w - 6, 5);
      px(ctx, P.outline, 4, 14, w - 8, h - 2);
      px(ctx, "#b89a74", 5, 15, w - 10, h - 4);
      px(ctx, "#8e7458", 5, 22, w - 10, 2);
      for (const [bx, col] of [[8, "#7fc4b8"], [14, "#a7d38b"], [20, "#8fb7e0"]] as [number, string][]) {
        px(ctx, P.outline, bx - 1, 3, 6, 13);
        px(ctx, col, bx, 6, 4, 9);
        px(ctx, "#c99a6a", bx + 1, 2, 2, 3);
        px(ctx, "#f4f1d8", bx + 1, 9, 2, 4);
      }
      break;
    }
    case "founders_stone": {
      // A low standing stone with names cut into it and a seedling carved on top.
      [c, ctx] = makeCanvas(w, h + 22);
      overhang = 22;
      const top = 22;
      px(ctx, "rgba(0,0,0,0.2)", 4, top + h - 8, w - 8, 7);
      polygon(ctx, P.outline, [[6, top + h - 4], [4, 12], [12, 3], [w - 12, 3], [w - 4, 12], [w - 6, top + h - 4]]);
      polygon(ctx, "#a9a493", [[7, top + h - 5], [6, 12], [13, 5], [w - 13, 5], [w - 6, 12], [w - 7, top + h - 5]]);
      px(ctx, "#bdb8a6", 9, 8, w - 18, 3);
      for (let r = 0; r < 6; r++) px(ctx, "#827d6c", 12 + (r % 2) * 4, 16 + r * 4, w - 26 - (r % 3) * 6, 1);
      px(ctx, "#5d8a4e", w / 2 - 1, 0, 2, 5);
      px(ctx, "#8fca6b", w / 2 - 5, 0, 4, 2);
      px(ctx, "#8fca6b", w / 2 + 1, -1, 4, 2);
      for (const [fx, col] of [[2, "#ffe08a"], [w - 5, "#f4a7b9"], [10, "#ffffff"], [w - 13, "#c9a7f4"]] as [number, string][]) {
        px(ctx, col, fx, top + h - 6, 3, 3);
      }
      break;
    }
    case "garden_sign": {
      [c, ctx] = makeCanvas(w, h + 16);
      overhang = 16;
      px(ctx, P.trunk, 14, 20, 4, 28);
      px(ctx, P.outline, 2, 4, 28, 18);
      px(ctx, P.wood, 3, 5, 26, 16);
      label(ctx, "🌱", 16, 13, "#000", 12);
      break;
    }
    default: {
      const lib: { c: HTMLCanvasElement; overhang: number; left?: number; relief?: Relief } | null =
        civicObject(o) ?? libraryObject(o) ?? clubObject(o) ?? concertObject(o) ?? metroObject(o) ?? casinoObject(o) ?? boatObject(o) ?? museumObject(o) ?? paintballObject(o) ?? arenaObject(o);
      if (lib) {
        // (Built up in the 3D view, if it says how.)
        if (lib.relief) return { texture: toTexture(lib.c), overhang: lib.overhang, left: lib.left ?? 0, relief: lib.relief };
        c = lib.c;
        overhang = lib.overhang;
        left = lib.left ?? 0;
        break;
      }
      [c, ctx] = makeCanvas(w, h);
      px(ctx, "rgba(0,0,0,0.2)", 0, 0, w, h);
    }
  }
  return { texture: toTexture(c), overhang, left, relief };
}

// ---- avatars ------------------------------------------------------------------

const SKIN = ["#f5d0b0", "#e0ac84", "#b97c55", "#7d5136"];
/** The Caretaker NPC's look: a gardener in a straw sun hat and green apron. */
export const CARETAKER_LOOK = 0xfffffff1;
/**
 * The Skate Trainer: a real street skater. A charcoal hoodie, shades, a
 * beanie over spiky hair, and baggy jeans bunched over his sneakers (drawn
 * for him alone: a look has no trousers of its own).
 */
export const STREET_SKATER_LOOK = 0xfffffff2;
const STREET_SKATER = encodeLook({ hue: 200, skin: 2, hair: 0, hat: 1, hatHue: 0, style: 5, accessory: 2, outfit: 4 });
const HAIR = ["#2b211c", "#5a3b25", "#a5662f", "#e3c16f", "#c4c4c4", "#b4473a", "#3f4f8f", "#6f4d8f"];
export const SKIN_COLORS = SKIN;
export const HAIR_COLORS = HAIR;

/** Colours for a look (see world/look.ts for the bit layout). */
export function lookParts(look: number) {
  const l = decodeLook(look);
  const hue = l.hue * (360 / 256);
  return {
    ...l,
    outfitColor: `hsl(${hue.toFixed(0)} 45% 58%)`,
    outfitDark: `hsl(${hue.toFixed(0)} 40% 42%)`,
    skinColor: SKIN[l.skin],
    hairColor: HAIR[l.hair],
    hatColor: `hsl(${(l.hatHue * (360 / 256)).toFixed(0)} 55% 55%)`,
  };
}

/** 0, 1 walking; 2 sitting; 4 riding a skateboard; 3, 5, 6 pushing one; 7–12 the robot; 13–15 dozing; 16, 17 sprinting; 27 crouched by a pet. */
export type AvatarFrame = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24 | 25 | 26 | 27;
/** The arena: 22 the sword arm raised to strike (knees bent), 23 on guard to parry (arms up in front). The sword itself is drawn over them. */
export const SWORD_RAISE: AvatarFrame = 22;
export const SWORD_GUARD: AvatarFrame = 23;
/**
 * Bowling: 18 holds the ball in both hands; 19 the backswing (knees bent, the
 * ball up high); 20 the release (a lunge, the arm low and forward, the ball
 * gone); 21 crouching to pick a ball up off the return.
 */
export const BOWL_HOLD: AvatarFrame = 18;
export const BOWL_BACK: AvatarFrame = 19;
export const BOWL_RELEASE: AvatarFrame = 20;
export const BOWL_PICKUP: AvatarFrame = 21;
/** Crouched low beside a pet, a hand down to it (world/petcare.ts). */
export const PET_CROUCH: AvatarFrame = 27;
const BOWL_BALL = "#3f5fd0";
/** Sprinting: a stride, legs passing, the other stride, passing again. */
export const SPRINT_FRAMES: AvatarFrame[] = [16, 0, 17, 0];
const DOZING = (f: AvatarFrame) => f >= 13 && f <= 15;
/**
 * Standing asleep, eyes shut, the upper body slumped `slump` (0–2) pixels
 * on legs that stay put (see Avatar's dozing).
 */
export function dozeFrame(slump: number): AvatarFrame {
  return (13 + Math.max(0, Math.min(2, slump))) as AvatarFrame;
}

/** How an arm is held: hanging, straight out, or bent at a right angle up or down. */
type ArmPose = "down" | "out" | "up" | "bent";

/** The robot's poses: (left arm, right arm) for frames 7–12. */
export const ROBOT_ARMS: Record<number, [ArmPose, ArmPose]> = {
  7: ["up", "bent"],
  8: ["out", "out"],
  9: ["bent", "up"],
  10: ["up", "up"],
  11: ["out", "down"],
  12: ["down", "out"],
  // Crouched by a pet: a hand reaching down to it (brushing, scrubbing, a bowl set down).
  27: ["down", "bent"],
};

/** For the pushing frames: how many pixels the standing knee bends. */
export const PUSH_CROUCH: Record<number, number> = { 5: 1, 6: 2, 3: 3 };
/**
 * Riding a board crouched (both feet on it, both knees bent this many
 * pixels, the arms out for balance): ready to pop, a grab, a flip, a carve.
 * (The pushing frames draw only the front leg: these, both.)
 */
export const SKATE_CROUCH: Record<number, number> = { 24: 1, 25: 2, 26: 3 };

/** The crouch on a board with the knees bent `c` (1–3) pixels. */
export function skateCrouch(c: number): AvatarFrame {
  return (23 + Math.max(1, Math.min(3, Math.round(c)))) as AvatarFrame;
}

const avatarCache = new Map<string, Texture>();
const canvasCache = new Map<string, HTMLCanvasElement>();

/**
 * 24×34 avatar sprite, feet at the bottom centre. Frames 0/1 alternate the
 * legs while walking; frame 2 is sitting (body lowered, legs forward); on a
 * skateboard, frame 4 rides (no ground shadow) and frames 5, 6 and 3 push
 * off, crouching 1–3 pixels (only the front leg; the back one is drawn with
 * the board).
 */
export function avatarTexture(look: number, frame: AvatarFrame, style = 0, mask = false): Texture {
  const key = `${look}:${frame}:${style}${mask ? ":m" : ""}`;
  const cached = avatarCache.get(key);
  if (cached) return cached;
  const t = toTexture(avatarCanvas(look, frame, style, mask));
  avatarCache.set(key, t);
  return t;
}

/** The mall accessory that's Scooby's scuba mask, snorkel and tank (item `scuba_mask`). */
export const SCUBA_KIT_CODE = 4;

/** The scuba kit, behind (on a 24×34 avatar): an air tank on the back, its valve up over the shoulder. */
export function scubaKitBehind(ctx: CanvasRenderingContext2D) {
  const o = PALETTE.outline;
  px(ctx, o, 1, 12, 7, 15);
  px(ctx, "#f2c230", 2, 13, 5, 13);
  px(ctx, "#fff0a0", 2, 13, 1, 12);
  px(ctx, "#b8901c", 6, 13, 1, 13);
  px(ctx, "#2a6fd6", 2, 18, 5, 1);
  px(ctx, o, 3, 9, 3, 4);
  px(ctx, "#9aa0aa", 4, 10, 1, 2);
}

/** The scuba kit, in front: the mask over the eyes, its strap, the snorkel up the side of the head. */
export function scubaKitInFront(ctx: CanvasRenderingContext2D) {
  const o = PALETTE.outline;
  // The strap, round the back of the head.
  px(ctx, "#1c2a3a", 5, 8, 1, 3);
  px(ctx, "#1c2a3a", 18, 8, 1, 3);
  // The mask: a black rubber frame, two panes of sea-blue glass, a glint, the nose pocket.
  px(ctx, o, 6, 7, 13, 6);
  px(ctx, "#2a3a48", 7, 8, 11, 4);
  px(ctx, "#5fd0e8", 8, 8, 4, 3);
  px(ctx, "#5fd0e8", 13, 8, 4, 3);
  px(ctx, "#bff4ff", 8, 8, 2, 1);
  px(ctx, "#bff4ff", 13, 8, 2, 1);
  px(ctx, "#2a8aa8", 11, 10, 1, 1);
  px(ctx, "#2a8aa8", 16, 10, 1, 1);
  px(ctx, o, 11, 11, 3, 2);
  px(ctx, "#2a3a48", 12, 11, 1, 1);
  // The snorkel: its mouthpiece in the mouth, the tube up the side of the head, an orange top.
  px(ctx, o, 14, 13, 5, 2);
  px(ctx, "#2a3a48", 15, 13, 3, 1);
  px(ctx, o, 18, 2, 3, 13);
  px(ctx, "#ff8a1a", 19, 3, 1, 11);
  px(ctx, "#ffc27a", 19, 3, 1, 4);
  px(ctx, o, 17, 0, 4, 3);
  px(ctx, "#ff5a1a", 18, 1, 2, 1);
}

/** What's worn from the mall, from a `style` (a byte per slot, 0: none). */
export function styleParts(style: number) {
  return { outfit: style & 0xff, hat: (style >>> 8) & 0xff, accessory: (style >>> 16) & 0xff, skin: (style >>> 24) & 0xff };
}

/** The `style` that wears item `code` in `slot` (outfit, hat, accessory, skin). */
export function styleFor(slot: string, code: number): number {
  const i = ["outfit", "hat", "accessory", "skin"].indexOf(slot);
  return i < 0 ? 0 : (code << (8 * i)) >>> 0;
}

/**
 * A goalie's hockey mask over the face (the head's 12×11 at 6,4), pixel by
 * pixel: bone white, shaded at its rim, a ridge over the brow; dark eye
 * holes over the eyes, rows of breathing holes, red chevrons on the brow
 * and down the cheeks, and its strap across the hair at the sides.
 */
function hockeyMask(ctx: CanvasRenderingContext2D) {
  const rows = [
    "..SWWWWWWS..",
    ".SWWRWWRWWS.",
    ".WWRWWWWRWW.",
    ".SSSSSSSSSS.",
    ".WDDWWWWDDW.",
    ".WDDWWWWDDW.",
    ".WWWWDDWWWW.",
    ".RWWDWWDWWR.",
    ".SRWWDDWWRS.",
    "..SWDWWDWS..",
    "...SSSSSS...",
  ];
  const col: Record<string, string> = { W: "#ece4d0", S: "#bdb39a", D: "#1c1820", R: "#c0202a" };
  // The strap, over the hair at each side.
  px(ctx, "#2a2630", 5, 9, 2, 1);
  px(ctx, "#2a2630", 17, 9, 2, 1);
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (col[ch]) px(ctx, col[ch], 6 + x, 4 + y, 1, 1);
    });
  });
}

/**
 * The avatar drawn on a 24×34 canvas (also for previews in the changing
 * room). `style` adds what's worn from the mall: an outfit, hat or
 * accessory over the look, or a full-body skin instead of it.
 */
export function avatarCanvas(look: number, frame: AvatarFrame, style = 0, mask = false): HTMLCanvasElement {
  const key = `${look}:${frame}:${style}${mask ? ":m" : ""}`;
  const cached = canvasCache.get(key);
  if (cached) return cached;
  const caretaker = look === CARETAKER_LOOK;
  const skater = look === STREET_SKATER_LOOK;
  const p = caretaker
    ? { ...lookParts(0), outfitColor: "#e8dcc0", outfitDark: "#5f8f4e", skinColor: SKIN[1], hairColor: "#c4c4c4", hat: 0 }
    : skater
      ? { ...lookParts(STREET_SKATER), outfitColor: "#3d3f48", outfitDark: "#26272e", hairColor: "#1e1a1c" }
      : lookParts(look);
  const m = styleParts(caretaker ? 0 : style);
  // Mall pieces take the place of the look's own in their slot.
  if (m.hat) p.hat = 0;
  if (m.accessory) p.accessory = 0;
  const [c, ctx] = makeCanvas(24, 34);
  const o = PALETTE.outline;
  const hair = p.hairColor;
  // On a board the shadow is on the ground below it, drawn with the board.
  if (frame < 3 || frame in ROBOT_ARMS || (frame >= 13 && !(frame in SKATE_CROUCH))) px(ctx, "rgba(0,0,0,0.2)", 5, 31, 14, 3);
  // A full-body skin from the mall: the suit in the basic poses (walking,
  // sprinting, sitting; standing for the rest).
  if (m.skin) {
    // (The scuba kit goes on over a suit too: the tank on its back, the mask and snorkel over its face.)
    if (m.accessory === SCUBA_KIT_CODE) scubaKitBehind(ctx);
    drawSkin(ctx, m.skin, frame <= 3 || frame === 5 || frame === 6 || frame === 16 || frame === 17 || frame in SKATE_CROUCH ? (frame as SkinFrame) : 0, p.skinColor);
    if (m.accessory === SCUBA_KIT_CODE) scubaKitInFront(ctx);
    canvasCache.set(key, c);
    return c;
  }
  // Sprinting: a long stride, one knee up high (shorter leg) and the other
  // stretched out wide behind.
  const sprint = frame === 16 ? -1 : frame === 17 ? 1 : 0;
  // legs
  if (frame === 2) {
    px(ctx, o, 6, 27, 12, 5);
    px(ctx, "#4a4a5a", 7, 28, 10, 3);
    px(ctx, o, 6, 31, 3, 2);
    px(ctx, o, 15, 31, 3, 2);
    ctx.translate(0, 4);
  } else if (frame in SKATE_CROUCH) {
    // Crouched on a board: both feet on it, both knees bent (the body sinks with them).
    const c = SKATE_CROUCH[frame];
    px(ctx, o, 7, 25 + c, 4, 7 - c);
    px(ctx, o, 13, 25 + c, 4, 7 - c);
    px(ctx, "#4a4a5a", 8, 25 + c, 2, 6 - c);
    px(ctx, "#4a4a5a", 14, 25 + c, 2, 6 - c);
    ctx.translate(0, c);
  } else if (frame in PUSH_CROUCH) {
    // Pushing a skateboard: the front leg stays on the board, its knee bent
    // by `c` pixels (the body sinks with it); the back leg, the same 7
    // pixels long, is drawn reaching for the ground (see Avatar.drawBoard).
    const c = PUSH_CROUCH[frame];
    px(ctx, o, 13, 25 + c, 4, 7 - c);
    px(ctx, "#4a4a5a", 14, 25 + c, 2, 6 - c);
    ctx.translate(0, c);
  } else if (frame === BOWL_BACK || frame === BOWL_PICKUP || frame === SWORD_RAISE || frame === PET_CROUCH) {
    // Knees bent: both legs shorter, the body lower.
    const c = frame === PET_CROUCH ? 4 : frame === BOWL_PICKUP ? 3 : frame === SWORD_RAISE ? 1 : 2;
    px(ctx, o, 7, 25 + c, 4, 7 - c);
    px(ctx, o, 13, 25 + c, 4, 7 - c);
    px(ctx, "#4a4a5a", 8, 25 + c, 2, 6 - c);
    px(ctx, "#4a4a5a", 14, 25 + c, 2, 6 - c);
    ctx.translate(0, c);
  } else if (frame === BOWL_RELEASE) {
    // The lunge: the left leg forward and bent, the right stretched out behind.
    px(ctx, o, 5, 27, 5, 5);
    px(ctx, "#4a4a5a", 6, 27, 3, 4);
    px(ctx, o, 15, 25, 4, 7);
    px(ctx, "#4a4a5a", 16, 25, 2, 6);
    ctx.translate(0, 2);
  } else if (sprint) {
    const [upX, backX] = sprint < 0 ? [7, 15] : [13, 5];
    px(ctx, o, upX, 25, 4, 5);
    px(ctx, "#4a4a5a", upX + 1, 25, 2, 4);
    px(ctx, o, backX, 25, 4, 7);
    px(ctx, "#4a4a5a", backX + 1, 25, 2, 6);
  } else if (skater) {
    // Baggy jeans: wide legs, sagging, bunched over white-soled sneakers.
    const w = frame === 1 ? 1 : 0;
    px(ctx, o, 5 - w, 24, 14 + 2 * w, 7);
    px(ctx, "#4a6a9c", 6 - w, 24, 12 + 2 * w, 6);
    px(ctx, "#5c7fb4", 6 - w, 24, 12 + 2 * w, 1);
    px(ctx, o, 12, 26, 1, 5);
    for (const [x, y] of [[7 - w, 27], [15 + w, 28], [8 - w, 29], [14 + w, 26]] as [number, number][]) px(ctx, "#3a557f", x, y, 2, 1);
    px(ctx, o, 5 - w, 31, 6, 1);
    px(ctx, o, 13 + w, 31, 6, 1);
    px(ctx, "#f2f2ee", 6 - w, 30, 4, 1);
    px(ctx, "#f2f2ee", 14 + w, 30, 4, 1);
  } else {
    px(ctx, o, frame === 1 ? 7 : 8, 25, 4, 7);
    px(ctx, o, frame === 1 ? 14 : 13, 25, 4, 7);
    px(ctx, "#4a4a5a", frame === 1 ? 8 : 9, 25, 2, 6);
    px(ctx, "#4a4a5a", frame === 1 ? 15 : 14, 25, 2, 6);
  }

  // Dozing: everything above the legs sinks a pixel or two.
  if (DOZING(frame)) ctx.translate(0, frame - 13);

  // ---- behind the body: long hair, curls, buns, a ponytail, a backpack ----
  if (p.style === 1) {
    px(ctx, o, 5, 7, 14, 12);
    px(ctx, hair, 6, 8, 12, 10);
  } else if (p.style === 7) {
    px(ctx, o, 3, 1, 18, 14);
    px(ctx, o, 4, 0, 16, 16);
    px(ctx, hair, 4, 1, 16, 14);
    px(ctx, hair, 5, 0, 14, 1);
  } else if (p.style === 4) {
    for (const bx of [3, 16]) {
      px(ctx, o, bx, 0, 5, 5);
      px(ctx, hair, bx + 1, 1, 3, 3);
    }
  } else if (p.style === 3) {
    px(ctx, o, 17, 4, 5, 10);
    px(ctx, hair, 18, 5, 3, 8);
    px(ctx, "#f28c6b", 17, 6, 2, 2);
  }
  if (p.accessory === 4) {
    px(ctx, o, 3, 15, 18, 10);
    px(ctx, "#a0703f", 4, 16, 16, 8);
  }
  if (m.accessory === SCUBA_KIT_CODE) scubaKitBehind(ctx);
  if (m.accessory === 2) {
    // Butterfly wings, behind.
    for (const [x, dir] of [[0, 1], [17, -1]] as [number, number][]) {
      px(ctx, o, x, 12, 7, 12);
      px(ctx, "#e8a3d8", x + 1, 13, 5, 5);
      px(ctx, "#b48ae0", x + 1, 18, 5, 5);
      px(ctx, "#fff8e3", x + (dir > 0 ? 2 : 3), 14, 1, 1);
    }
  }

  // Sprinting, the arms swing opposite each other and the legs (the sprite
  // faces +x, mirrored to face left): the one on the side whose knee is up
  // swings back and low, behind the body (so it shows only past its back).
  if (sprint) {
    const ax = sprint < 0 ? 4 : 18;
    const arm = p.outfit === 2 || p.outfit === 4 || p.outfit === 5 || p.outfit === 6 ? p.outfitDark : p.skinColor;
    px(ctx, arm, ax, 18, 2, 2);
    px(ctx, arm, ax - 2, 20, 3, 2);
    px(ctx, p.skinColor, ax - 3, 21, 2, 2);
  }

  // ---- body and outfit ----
  const shirt = p.outfitColor;
  const dark = p.outfitDark;
  px(ctx, o, 5, 15, 14, 12);
  px(ctx, shirt, 6, 16, 12, 10);
  if (m.outfit) p.outfit = -1;
  drawMallOutfit(ctx, m.outfit);
  switch (p.outfit) {
    case 0: // tee
      px(ctx, dark, 6, 23, 12, 3);
      break;
    case 1: // overalls over a shirt
      px(ctx, "#4f6fa0", 6, 21, 12, 5);
      px(ctx, "#4f6fa0", 9, 18, 6, 4);
      px(ctx, "#4f6fa0", 7, 16, 2, 3);
      px(ctx, "#4f6fa0", 15, 16, 2, 3);
      px(ctx, "#f6c343", 9, 18, 1, 1);
      px(ctx, "#f6c343", 14, 18, 1, 1);
      break;
    case 2: // stripes
      for (const y of [17, 19, 21, 23]) px(ctx, dark, 6, y, 12, 1);
      px(ctx, dark, 6, 25, 12, 1);
      break;
    case 3: // dress
      px(ctx, o, 4, 22, 16, 6);
      px(ctx, shirt, 5, 22, 14, 5);
      px(ctx, dark, 5, 26, 14, 1);
      px(ctx, dark, 6, 21, 12, 1);
      break;
    case 4: // hoodie
      px(ctx, dark, 6, 16, 12, 2);
      px(ctx, dark, 8, 21, 8, 3);
      px(ctx, "#fff8e3", 10, 18, 1, 3);
      px(ctx, "#fff8e3", 13, 18, 1, 3);
      break;
    case 5: // open jacket over a white shirt
      px(ctx, "#f4f1d8", 10, 16, 4, 10);
      px(ctx, dark, 9, 16, 1, 6);
      px(ctx, dark, 14, 16, 1, 6);
      px(ctx, dark, 6, 24, 12, 2);
      break;
    case 6: // jumper with a heart
      px(ctx, dark, 6, 24, 12, 2);
      px(ctx, "#e8566b", 9, 18, 2, 1);
      px(ctx, "#e8566b", 13, 18, 2, 1);
      px(ctx, "#e8566b", 9, 19, 6, 1);
      px(ctx, "#e8566b", 10, 20, 4, 1);
      px(ctx, "#e8566b", 11, 21, 2, 1);
      break;
    case 7: // shirt, waistcoat and tie
      px(ctx, "#f4f1d8", 6, 16, 12, 10);
      px(ctx, shirt, 6, 17, 4, 8);
      px(ctx, shirt, 14, 17, 4, 8);
      px(ctx, dark, 6, 24, 4, 1);
      px(ctx, dark, 14, 24, 4, 1);
      px(ctx, "#b5443a", 11, 16, 2, 6);
      break;
  }
  // arms: long sleeves for stripes, hoodies, jackets and jumpers
  const mallSleeve = MALL_SLEEVES[m.outfit];
  const sleeves = p.outfit === 2 || p.outfit === 4 || p.outfit === 5 || p.outfit === 6 || !!mallSleeve;
  /** The arm's colour: a mall outfit's sleeve, the look's own, or bare. */
  const armColor = mallSleeve ?? (sleeves ? dark : p.skinColor);
  // On a skateboard the arms come out for balance: a pixel while riding,
  // two while pushing off.
  const out = frame === 4 ? 1 : frame in PUSH_CROUCH || frame in SKATE_CROUCH ? 2 : 0;
  const robot = ROBOT_ARMS[frame];
  for (const [ax, dir] of [
    [4, -1],
    [18, 1],
  ]) {
    if (robot) {
      // The robot: stiff 2-pixel arms with right-angle elbows, hands in skin.
      const pose = robot[dir < 0 ? 0 : 1];
      const arm = armColor;
      const elbow = dir < 0 ? ax - 3 : ax + 3; // forearm column, 3 out from the shoulder
      if (pose === "down") {
        px(ctx, arm, ax, 18, 2, 5);
        px(ctx, p.skinColor, ax, 22, 2, 1);
      } else if (pose === "out") {
        const x0 = dir < 0 ? 0 : ax;
        px(ctx, arm, x0, 18, 6, 2);
        px(ctx, p.skinColor, dir < 0 ? 0 : 23, 18, 1, 2);
      } else {
        // Upper arm straight out to the elbow, forearm up or down from it.
        px(ctx, arm, Math.min(ax, elbow), 18, 5, 2);
        if (pose === "up") {
          px(ctx, arm, elbow, 13, 2, 5);
          px(ctx, p.skinColor, elbow, 13, 2, 1);
        } else {
          px(ctx, arm, elbow, 20, 2, 3);
          px(ctx, p.skinColor, elbow, 22, 2, 1);
        }
      }
      continue;
    }
    if (frame >= BOWL_HOLD && frame <= SWORD_GUARD) {
      const arm = sleeves ? dark : p.skinColor;
      const right = dir > 0;
      if (frame === BOWL_HOLD || frame === SWORD_GUARD) {
        // Both forearms in to the ball held at the waist.
        limb(ctx, o, [
          [arm, ax, 18, 2, 3],
          [arm, right ? ax - 3 : ax + 1, 21, 4, 2],
          [p.skinColor, right ? ax - 4 : ax + 4, 21, 2, 2],
        ]);
      } else if (frame === BOWL_BACK || frame === SWORD_RAISE) {
        // The bowling arm up beside the head with the ball; the other out for balance.
        if (right) px(ctx, arm, ax + 1, 11, 2, 9);
        else {
          px(ctx, arm, ax - 2, 18, 4, 2);
          px(ctx, p.skinColor, ax - 3, 18, 1, 2);
        }
      } else if (frame === BOWL_RELEASE) {
        // The bowling arm swung through, low and forward; the other back.
        if (right) {
          limb(ctx, o, [
            [arm, ax, 18, 2, 6],
            [arm, ax - 1, 23, 2, 3],
            [p.skinColor, ax - 1, 26, 2, 1],
          ]);
        } else {
          px(ctx, arm, ax - 2, 17, 4, 2);
          px(ctx, p.skinColor, ax - 3, 16, 2, 2);
        }
      } else {
        // Crouched: the bowling hand down at the ball, the other on the knee.
        if (right) px(ctx, arm, ax, 18, 2, 8);
        else px(ctx, arm, ax, 18, 2, 5);
      }
      continue;
    }
    if (sprint) {
      // The arm swinging forward (and up), in front of the body; the one
      // swinging back was drawn behind it (see above).
      if (dir === sprint) continue;
      const arm = armColor;
      limb(ctx, o, [
        [arm, ax, 18, 2, 2],
        [arm, ax + 1, 19, 3, 2],
        [p.skinColor, ax + 3, 18, 2, 2],
      ]);
      continue;
    }
    if (!out) {
      px(ctx, armColor, ax, 18, 2, 5);
      if (sleeves) px(ctx, p.skinColor, ax, 22, 2, 1);
      continue;
    }
    const hx = ax + dir * out;
    px(ctx, armColor, ax, 18, 2, 2);
    px(ctx, armColor, hx, 20, 2, 3);
    if (sleeves) px(ctx, p.skinColor, hx, 22, 2, 1);
  }
  if (p.accessory === 4) {
    px(ctx, "#6e4b30", 7, 16, 2, 7);
    px(ctx, "#6e4b30", 15, 16, 2, 7);
  }
  // The bowling ball: at the waist, up by the shoulder, or down by the feet.
  const ball = frame === BOWL_HOLD ? [9, 19] : frame === BOWL_BACK ? [18, 5] : frame === BOWL_PICKUP ? [16, 24] : null;
  if (ball) {
    const [bx, by] = ball;
    px(ctx, o, bx, by + 1, 7, 5);
    px(ctx, o, bx + 1, by, 5, 7);
    px(ctx, BOWL_BALL, bx + 1, by + 1, 5, 5);
    px(ctx, "#8fa8ff", bx + 2, by + 2, 1, 1);
    px(ctx, o, bx + 3, by + 3, 1, 1);
    px(ctx, o, bx + 4, by + 2, 1, 1);
  }

  // ---- head ----
  px(ctx, o, 5, 3, 14, 13);
  px(ctx, p.skinColor, 6, 4, 12, 11);
  switch (p.style) {
    case 0: // short
      px(ctx, hair, 6, 4, 12, 4);
      px(ctx, hair, 6, 8, 2, 4);
      px(ctx, hair, 16, 8, 2, 4);
      break;
    case 1: // long
      px(ctx, hair, 6, 4, 12, 4);
      px(ctx, hair, 6, 8, 2, 7);
      px(ctx, hair, 16, 8, 2, 7);
      break;
    case 2: // bob with a fringe
      px(ctx, hair, 6, 4, 12, 4);
      px(ctx, o, 4, 7, 2, 8);
      px(ctx, o, 18, 7, 2, 8);
      px(ctx, hair, 5, 7, 3, 7);
      px(ctx, hair, 16, 7, 3, 7);
      break;
    case 3: // ponytail
    case 4: // buns
      px(ctx, hair, 6, 4, 12, 3);
      px(ctx, hair, 6, 7, 1, 3);
      px(ctx, hair, 17, 7, 1, 3);
      break;
    case 5: // spiky
      px(ctx, hair, 6, 4, 12, 3);
      for (const sx of [6, 9, 12, 15]) {
        px(ctx, o, sx, 0, 3, 4);
        px(ctx, hair, sx + 1, 1, 1, 3);
      }
      px(ctx, hair, 6, 7, 2, 2);
      px(ctx, hair, 16, 7, 2, 2);
      break;
    case 6: // shaved
      px(ctx, hair, 6, 4, 12, 1);
      for (const sx of [7, 10, 13, 16]) px(ctx, hair, sx, 5, 1, 1);
      break;
    case 7: // curly
      px(ctx, hair, 6, 4, 12, 4);
      for (const sx of [7, 11, 15]) px(ctx, hair, sx, 8, 2, 1);
      px(ctx, hair, 6, 8, 1, 6);
      px(ctx, hair, 17, 8, 1, 6);
      break;
  }
  if (DOZING(frame)) {
    // Asleep: eyes shut (little downturned lines), cheeks a touch rosier, mouth a small "o".
    px(ctx, o, 9, 11, 2, 1);
    px(ctx, o, 14, 11, 2, 1);
    px(ctx, "#f0a89c", 8, 12, 2, 1);
    px(ctx, "#f0a89c", 15, 12, 2, 1);
    px(ctx, o, 12, 13, 1, 1);
  } else {
    px(ctx, o, 9, 10, 2, 2);
    px(ctx, o, 14, 10, 2, 2);
    px(ctx, "#e89a8f", 8, 12, 2, 1);
    px(ctx, "#e89a8f", 15, 12, 2, 1);
  }
  // Paintball's Goliath: a hockey mask over the face.
  if (mask) hockeyMask(ctx);

  // ---- hat ----
  if (p.hat === 1) {
    px(ctx, o, 5, 1, 14, 5);
    px(ctx, p.hatColor, 6, 2, 12, 3);
    px(ctx, "#ffffff", 11, 0, 3, 2);
  } else if (p.hat === 2) {
    px(ctx, o, 5, 2, 14, 4);
    px(ctx, p.hatColor, 6, 2, 12, 3);
    px(ctx, p.hatColor, 14, 5, 7, 2);
  } else if (p.hat === 3) {
    px(ctx, "#ffd1e0", 15, 3, 4, 4);
    px(ctx, "#f7d35c", 16, 4, 2, 2);
  }

  drawMallHat(ctx, m.hat);
  if (m.accessory === 1) {
    // A satchel on a strap across the body.
    for (let i = 0; i < 9; i++) px(ctx, "#6e4b30", 7 + i, 16 + i, 1, 1);
    px(ctx, o, 14, 22, 7, 6);
    px(ctx, "#a0703f", 15, 23, 5, 4);
    px(ctx, "#f6c343", 17, 24, 1, 1);
  } else if (m.accessory === 3) {
    // A bow tie.
    px(ctx, o, 9, 15, 6, 3);
    px(ctx, "#c8553d", 10, 15, 2, 2);
    px(ctx, "#c8553d", 13, 15, 2, 2);
    px(ctx, "#8f3a2b", 12, 16, 1, 1);
  }

  if (m.accessory === SCUBA_KIT_CODE) scubaKitInFront(ctx);

  // ---- accessories in front ----
  switch (p.accessory) {
    case 1: // glasses
      px(ctx, o, 8, 9, 4, 4);
      px(ctx, o, 13, 9, 4, 4);
      px(ctx, "#dff1f7", 9, 10, 2, 2);
      px(ctx, "#dff1f7", 14, 10, 2, 2);
      px(ctx, o, 12, 10, 1, 1);
      px(ctx, o, 9, 10, 1, 1);
      px(ctx, o, 14, 10, 1, 1);
      break;
    case 2: // sunglasses
      px(ctx, o, 7, 9, 11, 1);
      px(ctx, "#2b2a24", 8, 10, 4, 2);
      px(ctx, "#2b2a24", 13, 10, 4, 2);
      px(ctx, "#6b8ab0", 8, 10, 1, 1);
      px(ctx, "#6b8ab0", 13, 10, 1, 1);
      break;
    case 3: // scarf
      px(ctx, o, 5, 14, 14, 4);
      px(ctx, p.hatColor, 6, 15, 12, 2);
      px(ctx, o, 13, 17, 4, 6);
      px(ctx, p.hatColor, 14, 17, 2, 5);
      px(ctx, "#ffffff", 14, 21, 2, 1);
      break;
    case 5: // a bow in the hair
      px(ctx, o, 14, 1, 7, 5);
      px(ctx, "#e8566b", 15, 2, 2, 3);
      px(ctx, "#e8566b", 18, 2, 2, 3);
      px(ctx, "#b5443a", 17, 3, 1, 1);
      break;
    case 6: // headphones
      px(ctx, o, 5, 1, 14, 2);
      px(ctx, o, 3, 7, 4, 6);
      px(ctx, o, 17, 7, 4, 6);
      px(ctx, p.hatColor, 4, 8, 2, 4);
      px(ctx, p.hatColor, 18, 8, 2, 4);
      break;
    case 7: // a flower crown
      for (const [fx, col] of [[6, "#f4a7b9"], [9, "#ffe08a"], [12, "#ffffff"], [15, "#c9a7f4"]] as [number, string][]) {
        px(ctx, o, fx, 2, 4, 3);
        px(ctx, col, fx + 1, 2, 2, 2);
      }
      px(ctx, "#5f9a48", 6, 4, 12, 1);
      break;
  }

  if (caretaker) {
    // Green apron with a pocket and a trowel; a wide straw hat with a band.
    px(ctx, "#5f8f4e", 8, 18, 8, 8);
    px(ctx, "#4c7a3e", 9, 21, 4, 3);
    px(ctx, "#9aa3a8", 14, 20, 1, 3);
    px(ctx, o, 1, 4, 22, 3);
    px(ctx, "#e6c46a", 2, 5, 20, 1);
    px(ctx, o, 6, 0, 12, 5);
    px(ctx, "#e6c46a", 7, 1, 10, 4);
    px(ctx, "#b5544a", 7, 3, 10, 1);
    px(ctx, "#8fca6b", 15, 1, 2, 2);
  }
  // Bare hands and arms get the dark outline the rest of the figure has, in
  // every pose. (The face is inside the head's own outline already.)
  outlineColor(ctx, p.skinColor, o);
  if (armColor !== p.skinColor) outlineColor(ctx, armColor, o);
  canvasCache.set(key, c);
  return c;
}

// ---- worn from the mall ----------------------------------------------------

/** Sleeve colours of the mall's outfits (no entry: bare arms). */
const MALL_SLEEVES: Record<number, string> = { 1: "#4f6fa0", 2: "#f6c343", 3: "#efe3cf", 5: "#2d2a24", 6: "#c8553d" };

/** A mall outfit over the body (code 0: the look's own). */
function drawMallOutfit(ctx: CanvasRenderingContext2D, code: number) {
  const o = PALETTE.outline;
  switch (code) {
    case 1: // denim jacket over a white tee
      px(ctx, "#4f6fa0", 6, 16, 12, 10);
      px(ctx, "#f4f1d8", 10, 16, 4, 10);
      px(ctx, "#3d5a85", 9, 16, 1, 10);
      px(ctx, "#3d5a85", 14, 16, 1, 10);
      px(ctx, "#f6c343", 8, 19, 1, 1);
      px(ctx, "#f6c343", 15, 19, 1, 1);
      break;
    case 2: // raincoat, long and buttoned
      px(ctx, o, 5, 15, 14, 14);
      px(ctx, "#f6c343", 6, 16, 12, 12);
      px(ctx, "#d9a52a", 6, 16, 12, 2);
      for (const y of [19, 22, 25]) px(ctx, o, 11, y, 2, 1);
      break;
    case 3: // cosy knitted sweater
      px(ctx, "#efe3cf", 6, 16, 12, 10);
      for (const y of [18, 21, 24]) for (let x = 7; x < 17; x += 2) px(ctx, "#d9c9ac", x, y, 1, 1);
      px(ctx, "#d9c9ac", 6, 24, 12, 2);
      break;
    case 4: // sundress with dots
      px(ctx, o, 4, 21, 16, 7);
      px(ctx, "#9fc3d6", 5, 21, 14, 6);
      px(ctx, "#9fc3d6", 6, 16, 12, 6);
      for (const [x, y] of [[7, 22], [11, 24], [15, 22], [9, 18], [14, 19]] as [number, number][]) px(ctx, "#fff8e3", x, y, 1, 1);
      break;
    case 5: // tuxedo
      px(ctx, "#2d2a24", 6, 16, 12, 10);
      px(ctx, "#f4f1d8", 10, 16, 4, 8);
      px(ctx, "#2d2a24", 11, 16, 2, 2);
      px(ctx, "#f4f1d8", 11, 20, 1, 1);
      px(ctx, "#f4f1d8", 11, 22, 1, 1);
      break;
    case 6: // kimono with an obi
      px(ctx, "#c8553d", 6, 16, 12, 10);
      for (let i = 0; i < 4; i++) {
        px(ctx, "#f4f1d8", 8 + i, 16 + i, 1, 1);
        px(ctx, "#f4f1d8", 15 - i, 16 + i, 1, 1);
      }
      px(ctx, "#f6c343", 6, 21, 12, 2);
      px(ctx, "#f4a7b9", 8, 24, 2, 1);
      px(ctx, "#f4a7b9", 14, 25, 2, 1);
      break;
  }
}

/** A mall hat on the head (code 0: none). */
function drawMallHat(ctx: CanvasRenderingContext2D, code: number) {
  const o = PALETTE.outline;
  switch (code) {
    case 1: // knitted beanie with a pompom
      px(ctx, o, 5, 1, 14, 6);
      px(ctx, "#3f7a8a", 6, 2, 12, 4);
      px(ctx, "#5f9aaa", 6, 5, 12, 1);
      px(ctx, o, 10, -1, 4, 3);
      px(ctx, "#fff8e3", 11, 0, 2, 2);
      break;
    case 2: // wide straw sun hat
      px(ctx, o, 1, 4, 22, 3);
      px(ctx, "#e6c27a", 2, 5, 20, 1);
      px(ctx, o, 6, 0, 12, 5);
      px(ctx, "#e6c27a", 7, 1, 10, 4);
      px(ctx, "#e8566b", 7, 3, 10, 1);
      break;
    case 3: // wizard hat with stars
      polygon(ctx, o, [[3, 6], [12, -6], [21, 6]]);
      polygon(ctx, "#5a4a9a", [[5, 5], [12, -4], [19, 5]]);
      px(ctx, o, 3, 5, 18, 2);
      px(ctx, "#5a4a9a", 4, 5, 16, 1);
      px(ctx, "#f6c343", 10, 1, 1, 1);
      px(ctx, "#f6c343", 14, 3, 1, 1);
      break;
    case 4: // a golden crown
      px(ctx, o, 6, 0, 12, 5);
      px(ctx, "#f6c343", 7, 1, 10, 3);
      for (const x of [7, 11, 15]) {
        px(ctx, o, x - 1, -2, 3, 3);
        px(ctx, "#f6c343", x, -1, 1, 2);
      }
      px(ctx, "#e8566b", 11, 2, 2, 1);
      break;
  }
}

/** A full-body skin: the whole figure in a suit (fox, frog, bear, robot). */
/** The full-body suits' colours (fox, frog, bear, robot): the suit, and its light belly. */
const SUITS: Record<number, [string, string]> = { 1: ["#e07a2f", "#fff4e0"], 2: ["#6aa152", "#c5e0a8"], 3: ["#8f6a4a", "#d9b48a"], 4: ["#9aa3a8", "#d6dde0"] };

/** The colour of an avatar's legs (trousers, or the suit it's in), for the back leg drawn mid-push. */
export function legColor(style: number): number {
  const code = styleParts(style).skin;
  return code ? Number.parseInt((SUITS[code] ?? SUITS[4])[0].slice(1), 16) : 0x4a4a5a;
}

/** The poses a full-body suit has: walking, sitting, pushing a board, sprinting, crouched on a board. */
type SkinFrame = 0 | 1 | 2 | 3 | 5 | 6 | 16 | 17 | 24 | 25 | 26;

function drawSkin(ctx: CanvasRenderingContext2D, code: number, frame: SkinFrame, face: string) {
  const o = PALETTE.outline;
  const [suit, light] = SUITS[code] ?? SUITS[4];
  // legs
  if (frame in SKATE_CROUCH) {
    // Crouched on a board: both knees bent, the body sunk with them.
    const c = SKATE_CROUCH[frame];
    px(ctx, o, 7, 25 + c, 4, 7 - c);
    px(ctx, o, 13, 25 + c, 4, 7 - c);
    px(ctx, suit, 8, 25 + c, 2, 6 - c);
    px(ctx, suit, 14, 25 + c, 2, 6 - c);
    ctx.translate(0, c);
  } else if (frame in PUSH_CROUCH) {
    // Pushing a skateboard: the front leg on the board, its knee bent (the
    // body sinks with it); the back leg's drawn reaching for the ground.
    const c = PUSH_CROUCH[frame];
    px(ctx, o, 13, 25 + c, 4, 7 - c);
    px(ctx, suit, 14, 25 + c, 2, 6 - c);
    ctx.translate(0, c);
  } else if (frame === 2) {
    px(ctx, o, 6, 27, 12, 5);
    px(ctx, suit, 7, 28, 10, 3);
    ctx.translate(0, 4);
  } else if (frame === 16 || frame === 17) {
    // Sprinting: one knee up high, the other leg stretched out behind (as the plain avatar).
    const [upX, backX] = frame === 16 ? [7, 15] : [13, 5];
    px(ctx, o, upX, 25, 4, 5);
    px(ctx, suit, upX + 1, 25, 2, 4);
    px(ctx, o, backX, 25, 4, 7);
    px(ctx, suit, backX + 1, 25, 2, 6);
  } else {
    px(ctx, o, frame ? 7 : 8, 25, 4, 7);
    px(ctx, o, frame ? 14 : 13, 25, 4, 7);
    px(ctx, suit, frame ? 8 : 9, 25, 2, 6);
    px(ctx, suit, frame ? 15 : 14, 25, 2, 6);
  }
  // a fox's tail, behind
  if (code === 1) {
    px(ctx, o, 17, 18, 6, 6);
    px(ctx, suit, 18, 19, 4, 4);
    px(ctx, "#fff4e0", 21, 19, 1, 2);
  }
  // Sprinting, the arms swing just as the plain avatar's do: the one on the
  // side whose knee is up back and low, behind the body...
  const sprint = frame === 16 ? -1 : frame === 17 ? 1 : 0;
  if (sprint) {
    const ax = sprint < 0 ? 4 : 18;
    px(ctx, suit, ax, 18, 2, 2);
    px(ctx, suit, ax - 2, 20, 3, 2);
    px(ctx, suit, ax - 3, 21, 2, 2);
  }
  // body with a light belly, arms
  px(ctx, o, 5, 15, 14, 12);
  px(ctx, suit, 6, 16, 12, 10);
  px(ctx, light, 9, 18, 6, 7);
  if (sprint) {
    // ...and the other forward and up, in front of it.
    const ax = sprint < 0 ? 18 : 4;
    limb(ctx, o, [
      [suit, ax, 18, 2, 2],
      [suit, ax + 1, 19, 3, 2],
      [suit, ax + 3, 18, 2, 2],
    ]);
  } else for (const ax of [4, 18]) px(ctx, suit, ax, 18, 2, 6);
  if (code === 4) {
    px(ctx, "#5f6a70", 9, 18, 6, 1);
    px(ctx, "#e8566b", 10, 20, 1, 1);
    px(ctx, "#a5d27a", 12, 20, 1, 1);
  }
  // head: a hood with the face showing (the robot has a visor)
  px(ctx, o, 5, 3, 14, 13);
  px(ctx, suit, 6, 4, 12, 11);
  if (code === 4) {
    px(ctx, o, 7, 7, 10, 5);
    px(ctx, "#7fd3e8", 8, 8, 8, 3);
    px(ctx, "#fff", 9, 8, 2, 1);
    px(ctx, o, 11, 0, 2, 4);
    px(ctx, "#e8566b", 11, -1, 2, 2);
    outlineColor(ctx, suit, o);
    return;
  }
  px(ctx, face, 8, 7, 8, 7);
  px(ctx, o, 9, 9, 2, 2);
  px(ctx, o, 13, 9, 2, 2);
  px(ctx, "#e89a8f", 8, 12, 2, 1);
  px(ctx, "#e89a8f", 14, 12, 2, 1);
  if (code === 1) {
    // pointed ears
    polygon(ctx, o, [[5, 5], [7, -2], [11, 4]]);
    polygon(ctx, o, [[13, 4], [17, -2], [19, 5]]);
    polygon(ctx, suit, [[6, 4], [7, 0], [10, 4]]);
    polygon(ctx, suit, [[14, 4], [17, 0], [18, 4]]);
  } else if (code === 2) {
    // frog eyes on top
    for (const x of [6, 14]) {
      px(ctx, o, x, 0, 5, 5);
      px(ctx, "#fff", x + 1, 1, 3, 3);
      px(ctx, o, x + 2, 2, 1, 1);
    }
  } else if (code === 3) {
    // round ears
    for (const x of [4, 16]) {
      px(ctx, o, x, 1, 5, 5);
      px(ctx, suit, x + 1, 2, 3, 3);
      px(ctx, light, x + 2, 3, 1, 1);
    }
  }
  // The suit's arms and paws outlined like the rest of it, in every pose.
  outlineColor(ctx, suit, o);
}

// ---- ambient creatures (client-only, spec §7.1) -------------------------

const ambientCache = new Map<string, Texture>();

function cached(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): Texture {
  let t = ambientCache.get(key);
  if (!t) {
    const [c, ctx] = makeCanvas(w, h);
    draw(ctx);
    t = toTexture(c);
    ambientCache.set(key, t);
  }
  return t;
}

/** Duck facing right; `frame` bobs the head. */
export function duckTexture(frame: 0 | 1): Texture {
  return cached(`duck:${frame}`, 16, 12, (ctx) => {
    const o = PALETTE.outline;
    px(ctx, "rgba(255,255,255,0.35)", 1, 10, 13, 2);
    px(ctx, o, 2, 5, 11, 6);
    px(ctx, "#f4efe2", 3, 6, 9, 4);
    px(ctx, "#d9d0bd", 3, 8, 6, 2);
    const hy = frame ? 1 : 0;
    px(ctx, o, 9, 1 + hy, 5, 5);
    px(ctx, "#3f7a4a", 10, 2 + hy, 3, 3);
    px(ctx, "#f2a541", 14, 3 + hy, 2, 2);
    px(ctx, "#fff", 12, 2 + hy, 1, 1);
  });
}

/** Small bird seen from above; `frame` flaps the wings. */
export function birdTexture(frame: 0 | 1): Texture {
  return cached(`bird:${frame}`, 12, 8, (ctx) => {
    const c = "#4b4033";
    if (frame) {
      px(ctx, c, 0, 1, 4, 2);
      px(ctx, c, 8, 1, 4, 2);
    } else {
      px(ctx, c, 0, 4, 4, 2);
      px(ctx, c, 8, 4, 4, 2);
    }
    px(ctx, c, 4, 2, 4, 4);
    px(ctx, "#f2a541", 8, 3, 1, 1);
  });
}

export function butterflyTexture(hue: number, frame: 0 | 1): Texture {
  return cached(`fly:${hue}:${frame}`, 8, 6, (ctx) => {
    const c = `hsl(${hue} 80% 70%)`;
    const w = frame ? 2 : 3;
    px(ctx, c, 4 - w, 0, w, 3);
    px(ctx, c, 4, 0, w, 3);
    px(ctx, c, 4 - w + 1, 3, w - 1, 2);
    px(ctx, c, 4, 3, w - 1, 2);
    px(ctx, PALETTE.outline, 3, 1, 2, 4);
  });
}

export function leafTexture(variant: number): Texture {
  const colors = ["#7dbb5c", "#d9a441", "#c8693e"];
  return cached(`leaf:${variant % 3}`, 4, 3, (ctx) => {
    px(ctx, colors[variant % 3], 0, 0, 3, 2);
    px(ctx, colors[variant % 3], 1, 1, 3, 2);
  });
}
