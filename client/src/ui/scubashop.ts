// Scooby the Scuba Diver's kit, sold off the shore of the pond: a scuba kit
// (each better one lets you stay down longer), a harpoon (each better one
// hits harder, flies faster and reloads quicker) and flippers (each better
// pair swims faster). Every line is three tiers, each bought on top of the
// one before (the server holds to that too).

import { till } from "../ambient/salvagesfx";
import { COIN, type Economy, FLIPPERS, HARPOONS, SCUBA_KITS, SCUBA_MASK } from "../economy";
import { ApiError } from "../net/api";
import { itemIconUrl } from "../world/items";
import { Panel, button, el } from "./panels";

/** Each line: what it is, and what each tier does. */
const LINES: { ids: number[]; title: string; what: string[] }[] = [
  { ids: SCUBA_KITS, title: "🤿 Scuba kit", what: ["45 seconds of air", "75 seconds of air", "110 seconds of air"] },
  { ids: HARPOONS, title: "🔱 Harpoon", what: ["Hits for 1, slow reload", "Hits for 2, faster, further", "Hits for 3, fastest, furthest"] },
  { ids: FLIPPERS, title: "🦶 Flippers", what: ["Swim 25% faster", "Swim 50% faster", "Swim 85% faster"] },
];

/** Which tier of a line you have (-1: none). */
export function tierOf(eco: Economy, ids: number[]): number {
  for (let i = ids.length - 1; i >= 0; i--) if (eco.qty(ids[i]) > 0) return i;
  return -1;
}

export class ScubaShopPanel extends Panel {
  private err = el("p", "error");
  private busy = false;

  constructor(
    private eco: Economy,
    /** Told when something's bought (for Scooby to say something). */
    private onBought: (name: string) => void = () => {},
  ) {
    super("🤿 Scooby the Scuba Diver", "scuba-shop");
    eco.onChange(() => this.open && !this.busy && this.render());
  }

  private async buy(id: number) {
    if (this.busy) return;
    this.busy = true;
    this.err.textContent = "";
    try {
      await this.eco.buy(id, 1);
      till(this.eco.items.get(id)?.meta.buy ?? 0);
      this.onBought(this.eco.items.get(id)?.name ?? "");
    } catch (e) {
      this.err.textContent = e instanceof ApiError ? e.message : "*blub* Something went wrong. Try again?";
    }
    this.busy = false;
    this.render();
  }

  render() {
    this.body.replaceChildren();
    const kit = tierOf(this.eco, SCUBA_KITS);
    this.body.append(
      el(
        "p",
        "hint",
        kit < 0
          ? "\"Ever wondered what's down there? Get a scuba kit, then double-click any pond to dive in. Bring up what folk have lost, harpoon a fish or two… and mind the big fella on the bottom.\""
          : "\"Double-click a pond to dive. The deeper you go, the better the finds, and the darker it gets. Watch your air, and if you see two little lights in the dark… swim.\"",
      ),
    );
    const coins = this.eco.qty(COIN);
    const rows = el("div", "rows scuba-rows");
    for (const line of LINES) {
      const have = tierOf(this.eco, line.ids);
      const next = have + 1 < line.ids.length ? this.eco.items.get(line.ids[have + 1]) : null;
      const shown = this.eco.items.get(line.ids[Math.max(0, have)]);
      const row = el("div", "row scuba-row");
      const icon = el("img", "scuba-icon");
      if (shown) icon.src = itemIconUrl(shown.key, shown.kind);
      if (have < 0) icon.classList.add("dim");
      const text = el("div", "scuba-text");
      text.append(
        el("b", "", `${line.title}${have >= 0 ? ` · ${shown?.name ?? ""}` : ""}`),
        el("span", "", have >= 0 ? `Now: ${line.what[have]}` : "Not yet"),
        ...(next ? [el("span", "scuba-next", `${have >= 0 ? "Upgrade" : "Buy"}: ${next.name} (${line.what[have + 1]})`)] : []),
      );
      row.append(icon, text);
      if (next) {
        const price = next.meta.buy ?? 0;
        const b = button(`🪙 ${price}`, () => void this.buy(next.id), "small primary");
        b.disabled = this.busy || coins < price;
        row.append(b);
      } else row.append(el("span", "scuba-max", "✓ Best there is"));
      rows.append(row);
    }
    // His mask and snorkel, to wear about town (you wear one when you dive anyway).
    const mask = this.eco.items.get(SCUBA_MASK);
    if (mask) {
      const row = el("div", "row scuba-row");
      const icon = el("img", "scuba-icon");
      icon.src = itemIconUrl(mask.key, mask.kind);
      const text = el("div", "scuba-text");
      text.append(el("b", "", "🥽 " + mask.name), el("span", "", "Wear it like his: put it on from your bag."));
      row.append(icon, text);
      if (this.eco.qty(SCUBA_MASK) > 0) row.append(el("span", "scuba-max", "✓ Yours"));
      else {
        const price = mask.meta.buy ?? 0;
        const b = button(`🪙 ${price}`, () => void this.buy(mask.id), "small primary");
        b.disabled = this.busy || coins < price;
        row.append(b);
      }
      rows.append(row);
    }
    this.body.append(rows, this.err);
  }
}
