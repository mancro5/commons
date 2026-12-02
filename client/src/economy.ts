// Client view of the economy: the catalogue, the player's inventory and
// album. The server is authoritative; this mirrors it from API responses and
// the zone server's `Granted` messages.

import type { Auth } from "./net/api";
import { COSMETIC_CODES, ITEM_META } from "./world/items";

export interface Item {
  id: number;
  key: string;
  kind: "currency" | "fish" | "junk" | "seed" | "plant" | "furniture" | string;
  name: string;
  rarity: number;
  meta: {
    sell?: number;
    buy?: number;
    grows?: number;
    seed?: number;
    night?: boolean;
    code?: number;
    account_bound?: boolean;
    /** Tools: which hand (`rod`, `can`). Home exterior: which part of the house. */
    tool?: string;
    /** Set up anywhere outdoors (a lawn chair). */
    portable?: boolean;
    slot?: string;
    /** The fisherman's prices, and how often a fish bites. */
    weight?: number;
    coins?: number;
  };
}

export interface AlbumEntry {
  item: number;
  total: number;
  first_at: number;
}

export interface Applied {
  duplicate: boolean;
  totals: [number, number][];
  added: [number, number][];
  firsts: number[];
}

/** One of the fisherman's daily orders (server `fishquest`): three things, how many of each, handed in so far. */
export interface FishQuest {
  items: { item: number; need: number; given: number; price: number }[];
  need: number;
  given: number;
  done: boolean;
  /** When it's replaced by a new one (unix seconds). */
  ends: number;
}

/** A dive the server's set down (server `scuba`): the scrap on the bottom, the fish about, whether the Wels catfish lurks there. */
export interface ScubaDive {
  dive: string;
  air: number;
  junk: number[];
  fish: number[];
  wels: boolean;
  /** The catfish's size: 0 plain, 1 orange-eyed and bigger, 2 red-eyed and huge. */
  size?: number;
  /** What the pond's laid out by: shared by everyone diving it together. */
  seed?: string;
  /** A treasure chest on the bottom, if there's one: its coins and what else is in it. */
  chest?: { coins: number; items: number[] } | null;
}

/** Scooby's gear, each in three tiers (worst first), and what a diver brings up from a Wels catfish. */
export const SCUBA_KITS = [1400, 1401, 1402];
export const HARPOONS = [1403, 1404, 1405];
export const FLIPPERS = [1406, 1407, 1408];
export const WELS_CATFISH = 1409;
/** Scooby's mask, snorkel and tank, to wear (an accessory). */
export const SCUBA_MASK = 1410;

export const COIN = 1;
/** The arcade's tickets (protocol `arcade::TICKET`). */
export const TICKET = 900;

export class Economy {
  readonly items = new Map<number, Item>();
  readonly inventory = new Map<number, number>();
  album = new Map<number, AlbumEntry>();
  private listeners = new Set<() => void>();

  constructor(private auth: Auth) {}

  /** Some of your fish went off (`n` of them, now Rotten Fish). */
  onWentOff: ((n: number) => void) | null = null;

  /** The API, for the panels that talk to it directly (the fridge). */
  get api(): Auth {
    return this.auth;
  }

  /**
   * Testing: a tap on the wishing well; five quick taps grant 10,000 coins
   * (dev servers only; elsewhere there's no such thing). Whether this one did.
   */
  async devWish(): Promise<boolean> {
    try {
      const r = await this.auth.send<{ granted: boolean }>("/api/dev/well", {});
      if (!r.granted) return false;
    } catch {
      return false;
    }
    await this.load();
    return true;
  }

  async load() {
    const [cat, inv] = await Promise.all([
      this.auth.get<{ items: Item[] }>("/api/catalog"),
      this.auth.get<{ items: { item: number; qty: number }[]; went_off?: number }>("/api/inventory"),
    ]);
    // Fish a week out of a fridge have gone off since we last looked.
    if (inv.went_off) this.onWentOff?.(inv.went_off);
    for (const it of cat.items) {
      this.items.set(it.id, it);
      if (it.meta.code) COSMETIC_CODES.set(it.key, it.meta.code);
      ITEM_META.set(it.key, it.meta);
    }
    this.inventory.clear();
    for (const s of inv.items) this.inventory.set(s.item, s.qty);
    this.emit();
  }

  async loadAlbum() {
    const r = await this.auth.get<{ entries: AlbumEntry[] }>("/api/album");
    this.album = new Map(r.entries.map((e) => [e.item, e]));
    this.emit();
  }

  onChange(f: () => void): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }

  private emit() {
    for (const f of this.listeners) f();
  }

  qty(item: number): number {
    return this.inventory.get(item) ?? 0;
  }

  get coins(): number {
    return this.qty(COIN);
  }

  name(item: number): string {
    return this.items.get(item)?.name ?? "something";
  }

  ofKind(...kinds: string[]): Item[] {
    return [...this.items.values()].filter((i) => kinds.includes(i.kind));
  }

  /** From a zone `Granted` message. */
  setTotal(item: number, total: number, first: boolean) {
    this.inventory.set(item, total);
    if (first && !this.album.has(item)) this.album.set(item, { item, total: 1, first_at: Date.now() / 1000 });
    this.emit();
  }

  /** Takes new totals from any economy response. */
  applyResult(r: Pick<Applied, "totals">) {
    for (const [item, qty] of r.totals) this.inventory.set(item, qty);
    this.emit();
  }

  /** The fisherman's order for today (`magnet`: his other one, for what the magnet brings up). */
  fishQuest(magnet = false): Promise<FishQuest> {
    return this.auth.get<FishQuest>(`/api/fisherman/${magnet ? "magnet-quest" : "quest"}`);
  }

  /** Hands `qty` of `item` in for an order (paid five times over); the order as it stands now. */
  async deliverFish(item: number, qty: number, magnet = false): Promise<FishQuest> {
    const r = await this.auth.send<{ applied: Applied; quest: FishQuest }>(`/api/fisherman/${magnet ? "magnet-quest" : "quest"}/deliver`, { item, qty, key: crypto.randomUUID() });
    this.applyResult(r.applied);
    return r.quest;
  }

  async sell(item: number, qty: number) {
    this.applyResult(await this.auth.send<Applied>("/api/market/sell", { item, qty, key: crypto.randomUUID() }));
  }

  async buy(item: number, qty: number) {
    this.applyResult(await this.auth.send<Applied>("/api/market/buy", { item, qty, key: crypto.randomUUID() }));
  }

  /** Down into a pond in scuba gear (server `scuba`): what's down there, and how long the air lasts (s). */
  scubaStart(pond: "small" | "medium" | "large"): Promise<ScubaDive> {
    return this.auth.send<ScubaDive>("/api/scuba/start", { pond });
  }

  /** Up again with what was got (each by its place in the dive's lists): what's now in the bag. */
  async scubaFinish(dive: string, junk: number[], fish: number[], wels: boolean, chest = false): Promise<Applied> {
    const r = await this.auth.send<Applied>("/api/scuba/finish", { dive, junk, fish, wels, chest });
    this.applyResult(r);
    return r;
  }

  /** The arcade's prize shelf: each prize's item and price in tickets (`once`: kept for good, won once). */
  async prizes(): Promise<{ item: number; tickets: number; once: boolean }[]> {
    return (await this.auth.get<{ prizes: { item: number; tickets: number; once: boolean }[] }>("/api/arcade/prizes")).prizes;
  }

  /** The arcade's prize counter: tickets for a prize. */
  async redeem(item: number) {
    this.applyResult((await this.auth.send<{ applied: Applied }>("/api/arcade/redeem", { item, key: crypto.randomUUID() })).applied);
  }

  /** Today's small gift, if not yet collected. */
  /** The daily crate (server `dailycrate`, one every 18 hours): whether one's just been given (it's in the bag). */
  async dailyCrate(): Promise<boolean> {
    // (Not due yet, the next one 18 hours after the last: nothing to apply.)
    const r = await this.auth.send<{ granted: boolean; applied?: Applied }>("/api/crate/daily", {});
    if (r.applied) this.applyResult(r.applied);
    return r.granted;
  }

  /**
   * Opens a daily crate: what was in it (coins, then two pieces, each with its
   * rarity), and the bag's new totals, for the caller to apply when it's shown.
   */
  openDailyCrate(): Promise<{ slots: { item: number; qty: number; rarity: number }[]; best: number; applied: Applied }> {
    return this.auth.send("/api/crate/open", { key: crypto.randomUUID() });
  }

  async daily(): Promise<{ item: number; qty: number } | null> {
    const r = await this.auth.send<{ granted: { item: number; qty: number } | null }>("/api/daily", {});
    if (r.granted) await this.load();
    return r.granted;
  }
}
