// What came up from a dive, shown one thing at a time: the commonest first,
// the rarest last (a beat longer before each rarer one, and more made of it),
// each with its chime. Tap it away, or it goes by itself.

import * as fx from "../ambient/scubasfx";
import { itemIconUrl } from "../world/items";
import { el } from "./panels";

/** Rarity colours (as the game's): white, green, blue, purple, gold, red. */
const RARITY = ["#ffffff", "#5fe07a", "#4fa8ff", "#b46bff", "#ffd23f", "#ff3b3b"];

export interface HaulThing {
  key: string;
  kind: string;
  name: string;
  rarity: number;
  n: number;
}

let showing: HTMLElement | null = null;

/** Shows `things` (and `coins`, if any) one by one; `title` over them. */
export function revealHaul(title: string, things: HaulThing[], coins: number, summary = "") {
  showing?.remove();
  const box = el("div", "haul-reveal");
  const row = el("div", "haul-row");
  box.append(el("div", "haul-title", title));
  if (summary) box.append(el("div", "haul-summary", summary));
  box.append(row);
  document.body.append(box);
  showing = box;
  const timers: number[] = [];
  const close = () => {
    timers.forEach((t) => window.clearTimeout(t));
    box.classList.add("out");
    window.setTimeout(() => box.remove(), 650);
    if (showing === box) showing = null;
  };
  box.onclick = close;
  const order = [...things].sort((a, b) => a.rarity - b.rarity);
  let at = 250;
  const card = (icon: HTMLElement | null, name: string, n: string, rarity: number) => {
    timers.push(
      window.setTimeout(() => {
        const c = el("div", rarity >= 3 ? "haul-card epic" : "haul-card");
        c.style.setProperty("--rc", RARITY[Math.max(0, Math.min(5, rarity))]);
        c.style.setProperty("--glow", String(rarity));
        if (icon) c.append(icon);
        c.append(el("span", "", name), el("span", "haul-n", n));
        row.append(c);
        fx.collect(rarity);
      }, at),
    );
    at += 380 + rarity * 160;
  };
  if (coins > 0) card(el("span", "", "🪙"), "Coins", `+${coins}`, 0);
  for (const t of order) {
    const img = document.createElement("img");
    img.src = itemIconUrl(t.key, t.kind);
    img.alt = "";
    card(img, t.name, t.n > 1 ? `×${t.n}` : "", t.rarity);
  }
  timers.push(window.setTimeout(close, at + 3200));
}
