// The ⚙️ settings panel (from the HUD): sound (mute, and how loud each kind
// of sound is), graphics (sharp or fast, 2D or 3D, the weather, night
// falling, name tags, a frame counter), the keys, and logging out.

import { type Settings, resetSettings, setSettings, settings } from "../settings";
import { Panel, button, el } from "./panels";

const KEYS: [string, string][] = [
  ["WASD / arrows", "Walk (twice quickly: sprint)"],
  ["Enter", "Chat"],
  ["1–8", "Emotes"],
  ["B · L · F · N · K", "Bag · Journal · Friends · Notifications · Clubs"],
  ["M", "City map"],
  ["H", "Hide the buttons and panels (and back)"],
  ["Esc", "Close what's open"],
];

export class SettingsPanel extends Panel {
  constructor(
    private host: {
      /** Whether sound's off; flips it (returns the new state). */
      muted: () => boolean;
      toggleMute: () => boolean;
      /** Who's signed in, and signing out. */
      name: () => string;
      logout: () => void;
    },
  ) {
    super("⚙️ Settings", "settings");
  }

  render() {
    this.body.replaceChildren();
    const s = settings;
    // ---- sound ----
    this.body.append(el("h4", "set-head", "🔊 Sound"));
    const muted = this.host.muted();
    this.body.append(
      button(muted ? "🔇 Sound is off · turn on" : "🔊 Sound is on · turn off", () => (this.host.toggleMute(), this.render()), muted ? "small" : "small on"),
    );
    const slider = (label: string, key: keyof Settings, hint: string, always = false) => {
      const row = el("label", "set-row");
      const value = el("span", "set-val", `${Math.round((s[key] as number) * 100)}%`);
      const input = el("input");
      input.type = "range";
      input.min = "0";
      input.max = "100";
      input.value = String(Math.round((s[key] as number) * 100));
      input.disabled = muted && !always;
      input.oninput = () => {
        setSettings({ [key]: Number(input.value) / 100 } as Partial<Settings>);
        value.textContent = `${input.value}%`;
      };
      const name = el("span", "set-name", label);
      name.title = hint;
      row.append(name, input, value);
      this.body.append(row);
    };
    slider("Overall", "master", "Everything at once");
    slider("Effects", "sfx", "Footsteps, splashes, games, the arena…");
    slider("Footsteps", "steps", "How loud footsteps are: yours and everyone else's (0% for none)");
    slider("Ambience", "ambience", "Birdsong and the park's background");
    slider("Music", "music", "The bandstand's instruments and the dance floor");
    // ---- graphics ----
    this.body.append(el("h4", "set-head", "🖥️ Graphics"));
    const quality = el("div", "tier-row");
    quality.append(
      button("✨ Sharp", () => (setSettings({ quality: "high" }), this.render()), s.quality === "high" ? "small on" : "small"),
      button("⚡ Fast", () => (setSettings({ quality: "low" }), this.render()), s.quality === "low" ? "small on" : "small"),
    );
    this.body.append(el("p", "hint", "Sharp: full screen resolution and the colour grade. Fast: lighter on older computers and phones."), quality);
    const fps = el("div", "tier-row");
    for (const [label, v] of [["30", "30"], ["60", "60"], ["Screen", "max"], ["Unlocked", "unlocked"]] as const) fps.append(button(label, () => (setSettings({ fpsCap: v }), this.render()), s.fpsCap === v ? "small on" : "small"));
    this.body.append(el("p", "hint", "Frame rate. Screen: as many as your monitor shows (60, 120, 144…). Unlocked: drawn as fast as it can go, held back by nothing (the screen still only shows as many as it can)."), fps);
    this.body.append(button("↺ Back to the default settings", () => (resetSettings(), this.render()), "small"));
    const toggle = (label: string, key: "weather" | "daynight" | "names" | "fps" | "chatBar" | "view3d" | "cineOn" | "water" | "vibrant" | "reflections" | "grass" | "grassBend" | "bloom" | "shine" | "sunRays" | "shadows") => {
      const on = s[key];
      this.body.append(button(`${on ? "✅" : "⬜"} ${label}`, () => (setSettings({ [key]: !on } as Partial<Settings>), this.render()), "small set-toggle"));
    };
    const view = el("div", "tier-row");
    view.append(
      button("🗺️ 2D", () => (setSettings({ view3d: false, cinema: false }), this.render()), s.view3d ? "small" : "small on"),
      button("🧊 3D", () => (setSettings({ view3d: true, cinema: false }), this.render()), s.view3d ? "small on" : "small"),
    );
    this.body.append(el("p", "hint", "3D: the camera tilts and the world stands up in perspective. 2D: straight down, as drawn."), view);
    toggle("Cinematic view (adds its own 🎬 button: low and close, out to the horizon)", "cineOn");
    if (s.cineOn) {
      slider("Camera centred", "cineCentre", "Cinematic view: how far toward the middle of the screen you are (the camera lower, looking more along the ground). 0%: low down, as it was.", true);
      const dof = el("div", "tier-row");
      for (const [label, v] of [["Off", "off"], ["Soft", "soft"], ["Strong", "strong"]] as const) dof.append(button(label, () => (setSettings({ dof: v }), this.render()), s.dof === v ? "small on" : "small"));
      this.body.append(el("p", "hint", "Depth of field (cinematic view): how soft the far distance and what's right up at the camera go, round the sharp ground you're on."), dof);
    }
    // Full screen: the browser's own, so it's whatever the page is in now.
    const full = !!document.fullscreenElement;
    this.body.append(
      button(`${full ? "✅" : "⬜"} Full screen`, () => {
        const done = () => this.render();
        if (document.fullscreenElement) void document.exitFullscreen().then(done, done);
        else void document.documentElement.requestFullscreen().then(done, done);
      }, "small set-toggle"),
    );
    toggle("Vibrant colours (richer and punchier)", "vibrant");
    toggle("Grass (tufts and wild flowers over the lawns and woods)", "grass");
    if (s.grass) toggle("Grass moves as you walk through it", "grassBend");
    toggle("Weather (rain, mist, cloud shadows)", "weather");
    toggle("Night falls (day and night)", "daynight");
    toggle("Name tags and speech bubbles", "names");
    toggle("Chat bar always showing (off: a 💬 button, or press Enter to chat)", "chatBar");
    toggle("Frames per second counter", "fps");
    // ---- shaders ----
    this.body.append(el("h4", "set-head", "✨ Shaders"));
    this.body.append(el("p", "hint", "Light that falls on things: lamps bringing out the colours of what they light, sunlight from the sun's side, shafts of low sun (god rays in the cinematic view), a soft glow off what's bright, and real shadows from the sun and the lamps. Vibrant: all that, and richer, deeper colour too. Heavy: turn them down if the game slows."));
    const tier = el("div", "tier-row");
    for (const [label, v] of [["Off", "off"], ["✨ Shaders", "normal"], ["🌈 Vibrant", "vibrant"]] as const) tier.append(button(label, () => (setSettings({ shaders: v }), this.render()), s.shaders === v ? "small on" : "small"));
    this.body.append(tier);
    if (s.shaders !== "off") {
      toggle("Bloom (lamps, windows and the sun glowing out into the air)", "bloom");
      toggle("Sun rays (shafts of low sun; god rays in the cinematic view)", "sunRays");
      toggle("Shadows (cast by everything that stands, from the sun and the lamps)", "shadows");
      if (s.shadows) {
        const q = el("div", "tier-row");
        for (const [label, v] of [["Low", "low"], ["Sharp", "sharp"], ["Soft", "soft"], ["Max", "max"]] as const) q.append(button(label, () => (setSettings({ shadowQuality: v }), this.render()), s.shadowQuality === v ? "small on" : "small"));
        this.body.append(el("p", "hint", "Shadow quality. Low: lightest on the computer. Sharp: crisp edges. Soft: soft edges. Max: the finest and softest, heaviest."), q);
      }
    }
    this.body.append(el("h4", "set-head", "🌊 Water"));
    toggle("Realistic water (a moving surface, the sky, the sun and the lamps shining on it)", "water");
    toggle("Water reflections (what stands by the water, upside down in it)", "reflections");
    toggle("Shine (the sky in the windows, chrome glinting, a sheen as you pass)", "shine");
    // ---- keys ----
    this.body.append(el("h4", "set-head", "⌨️ Keys"));
    const keys = el("div", "rows set-keys");
    for (const [k, what] of KEYS) {
      const row = el("div", "row");
      row.append(el("b", "", k), el("span", "name", what));
      keys.append(row);
    }
    this.body.append(keys);
    // ---- account ----
    this.body.append(el("h4", "set-head", "👤 Account"));
    this.body.append(el("p", "hint", `Signed in as ${this.host.name()}.`));
    const out = el("div", "tier-row");
    let sure = false;
    const logout = button("🚪 Log out", () => {
      if (!sure) {
        sure = true;
        logout.textContent = "🚪 Sure? Tap again to log out";
        return;
      }
      this.host.logout();
    }, "small");
    out.append(logout, button("↺ Reset settings", () => (resetSettings(), this.render()), "small"));
    this.body.append(out);
  }
}
