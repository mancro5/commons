import "./world/pixitune";
import { setBetting } from "./activities/arenabets";
import { TradePanel } from "./ui/trade";
import { HomeLife } from "./homelife";
import { DronePanel, RoomPanel } from "./ui/homelife";
import { netIdle } from "./ui/netsign";
import { Application } from "pixi.js";
import cityUrl from "../../assets/maps/city.json?url";
import homeUrl from "../../assets/maps/home.json?url";
import mallUrl from "../../assets/maps/mall.json?url";
import barUrl from "../../assets/maps/bar.json?url";
import arcadeUrl from "../../assets/maps/arcade.json?url";
import libraryUrl from "../../assets/maps/library.json?url";
import libChildrenUrl from "../../assets/maps/library_children.json?url";
import libLitUrl from "../../assets/maps/library_lit.json?url";
import libWorldUrl from "../../assets/maps/library_world.json?url";
import libHistoryUrl from "../../assets/maps/library_history.json?url";
import libSocietyUrl from "../../assets/maps/library_society.json?url";
import libScienceUrl from "../../assets/maps/library_science.json?url";
import libArtsUrl from "../../assets/maps/library_arts.json?url";
import libReferenceUrl from "../../assets/maps/library_reference.json?url";
import clubHallUrl from "../../assets/maps/club_hall.json?url";
import clubRoomUrl from "../../assets/maps/clubroom.json?url";
import concertHallUrl from "../../assets/maps/concert_hall.json?url";
import casinoUrl from "../../assets/maps/casino.json?url";
import museumUrl from "../../assets/maps/museum.json?url";
import { Museum } from "./museum";
import { ArtCard, ArtCataloguePanel, DeskPanel, NaturePanel, StudioPanel } from "./ui/museum";
import bowlingUrl from "../../assets/maps/bowling.json?url";
import paintballUrl from "../../assets/maps/paintball.json?url";
import { Economy, type Item } from "./economy";
import { Game, type Ui } from "./game";
import { Homes } from "./homes";
import { Rent } from "./rent";
import { ApiError, Auth, type Destination } from "./net/api";
import type { CloseReason } from "./net/socket";
import { Shop } from "./shop";
import { MAX_LEVEL, Pets, SKILL_LEVELS, TRICKS, levelTitle } from "./pets";
import { levelFanfare, voice as petVoice, welcome as petWelcome } from "./ambient/petsfx";
import { speciesOfCode } from "./world/petlook";
import { PetGamePanel } from "./activities/petgames";
import { PetMakerPanel } from "./ui/petmaker";
import { PetPanel } from "./ui/petpanel";
import { Rides } from "./rides";
import { Goods } from "./goods";
import { DecoratePanel } from "./ui/exterior";
import { Social } from "./social";
import { Town } from "./town";
import { Gov } from "./gov";
import { CityMapPanel, type LitHome } from "./ui/citymap";
import { ReportPanel, StoryPanel, TownHallPanel } from "./ui/gov";
import { ApartmentsPanel, PostOfficePanel, StallPanel, YardPanel } from "./ui/homes";
import { DirectoryPanel, type PetHome, ShopPanel } from "./ui/mall";
import { Minimap } from "./ui/minimap";
import { FoundersPanel, WelcomePanel } from "./ui/welcome";
import { BottlesPanel, WishPanel } from "./ui/dream";
import { WardrobePanel } from "./ui/wardrobe";
import { HALL, Library, wingOfZone } from "./library";
import { BookCardPanel, CataloguePanel, type LibraryHost, MyBooksPanel, ReaderPanel, ShelfPanel } from "./ui/library";
import { Calls, PHONE } from "./calls";
import { IncomingCall, PhonePanel } from "./ui/phone";
import { Clubs } from "./clubs";
import { ClubsPanel } from "./ui/clubs";
import { Concert } from "./concert";
import { Lounge } from "./lounge";
import { ConcertPanel } from "./ui/concert";
import { MetroPanel, playRide, stationsOf } from "./ui/metro";
import { BlackjackPanel, CagePanel, Casino, RoulettePanel, SlotsPanel, Tables } from "./ui/casino";
import { MegaSlotsPanel, RacePanel } from "./ui/casinogames";
import { LeaderboardPanel } from "./ui/leaderboard";
import { SalvageGame } from "./ui/salvage";
import { ScubaGame } from "./ui/scuba";
import { MOODS, MoodPicker, OfferCard } from "./activities/together";
import { GATHERINGS, Welcome, nextOccurrence } from "./welcome";
import { Soundscape } from "./ambient/sound";
import { Hud } from "./ui/hud";
import { LOGIN_NOTICE, signIn } from "./ui/login";
import { JournalPanel, NetGame } from "./ui/nature";
import { Nature } from "./nature";
import { ActionMenu, BagPanel, MarketPanel, PlaceBanner, PlotMenu, ReelGame, button } from "./ui/panels";
import { FridgePanel } from "./ui/fridge";
import { CrateOpening, showCrateToast } from "./ui/crate";
import { DailyPanel } from "./ui/daily";
import { isWearable } from "./world/items";
import { styleFor } from "./world/art";
import { SettingsPanel } from "./ui/settings";
import { onSettings } from "./settings";
import { setSfxVolume } from "./ambient/sfx";
import { setStepVolume } from "./ambient/footsteps";
import { setMusicVolume } from "./activities/jam";
import { FriendsPanel, type NoteActions, NotificationsPanel, NotifyPopups } from "./ui/social";
import { GoalPanel, QuarterPanel, RequestsPanel } from "./ui/town";
import { EaselPanel } from "./activities/easel";
import { WordPanel } from "./activities/word";
import { type ZoneMap, spot } from "./world/map";
import { setWideZoom } from "./world/scene";
import "@fontsource/pixelify-sans/400.css";
import "@fontsource/pixelify-sans/500.css";
import "@fontsource/pixelify-sans/600.css";
import "@fontsource/pixelify-sans/700.css";
import silkscreen400 from "@fontsource/silkscreen/files/silkscreen-latin-400-normal.woff2?url";
import silkscreen700 from "@fontsource/silkscreen/files/silkscreen-latin-700-normal.woff2?url";
import "./styles.css";
import { installPixelIcons } from "./ui/pixicons";

const MAP_URLS: Record<string, string> = {
  city: cityUrl,
  home: homeUrl,
  mall: mallUrl,
  bar: barUrl,
  arcade: arcadeUrl,
  library: libraryUrl,
  library_children: libChildrenUrl,
  library_lit: libLitUrl,
  library_world: libWorldUrl,
  library_history: libHistoryUrl,
  library_society: libSocietyUrl,
  library_science: libScienceUrl,
  library_arts: libArtsUrl,
  library_reference: libReferenceUrl,
  club_hall: clubHallUrl,
  clubroom: clubRoomUrl,
  bowling: bowlingUrl,
  concert_hall: concertHallUrl,
  casino: casinoUrl,
  museum: museumUrl,
  paintball: paintballUrl,
};
const ERR_REPLACED = 6;
const ERR_VERSION = 3;
const ERR_NAME_TAKEN = 14;

// Numbers and $ (prices, coins, counts) in Silkscreen: its blocky digits read
// clearly at small sizes, where Pixelify's 5 looks like an S. Only those
// characters come from it ("Commons Digits" leads the UI font, see styles.css).
for (const [url, weight] of [[silkscreen400, "400"], [silkscreen700, "700"]]) {
  const face = new FontFace("Commons Digits", `url(${url}) format("woff2")`, { weight, unicodeRange: "U+0024, U+0030-0039" });
  document.fonts.add(face);
  void face.load().catch(() => {});
}

// Pixel-art icons in place of emoji (the bots, the arena's disasters).
installPixelIcons();

const overlay = document.getElementById("overlay")!;

function showOverlay(title: string, text: string, action?: { label: string; run: () => void }) {
  const card = document.createElement("div");
  card.className = "card";
  const h = document.createElement("h2");
  h.textContent = title;
  const p = document.createElement("p");
  p.textContent = text;
  card.append(h, p);
  if (action) {
    const b = document.createElement("button");
    b.className = "primary";
    b.textContent = action.label;
    b.onclick = action.run;
    card.append(b);
  }
  overlay.replaceChildren(card);
  overlay.hidden = false;
}

function hideOverlay() {
  overlay.hidden = true;
  overlay.replaceChildren();
}

const maps = new Map<string, ZoneMap>();
async function loadMap(zone: string, owner?: string | null): Promise<ZoneMap> {
  // The Glowroot Labyrinth is new every day: its map comes from the server, by day (the ticket's owner).
  const key = zone === "labyrinth" ? `labyrinth:${owner}` : zone;
  let m = maps.get(key);
  if (!m) {
    const url = zone === "labyrinth" ? `/api/labyrinth/${encodeURIComponent(owner ?? "")}` : MAP_URLS[zone];
    const res = await fetch(url);
    if (!res.ok) throw new Error(`map ${key}: ${res.status}`);
    m = (await res.json()) as ZoneMap;
    maps.set(key, m);
  }
  // Each visit gets its own copy: placed furniture edits the collision layer.
  return structuredClone(m);
}

async function main() {
  if ("serviceWorker" in navigator && import.meta.env.PROD) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }

  const auth = new Auth();
  const resumed = new URLSearchParams(location.search).has("login") ? false : await auth.resume();
  if (!resumed) await signIn(overlay, auth);

  const app = new Application();
  await app.init({
    resizeTo: window,
    background: "#6f8d62", // hedge green around maps smaller than the screen
    antialias: false,
    roundPixels: true, // keep sprites on whole device pixels
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
  });
  document.getElementById("stage")!.appendChild(app.canvas);

  let game: Game | null = null;
  // Admins zoom out three times as far.
  setWideZoom(!!auth.player?.admin);
  setBetting(!auth.player?.minor);
  const eco = new Economy(auth);
  const social = new Social(auth, auth.player!.id);
  const town = new Town(auth);
  const sound = new Soundscape();
  // The settings: how loud everything is, how sharp the picture; and the ⚙️ panel.
  const fpsEl = document.createElement("div");
  fpsEl.className = "fps-counter";
  fpsEl.hidden = true;
  document.body.append(fpsEl);
  let fpsAt = 0;
  // The frame rate: held to 30 or 60; as fast as the screen refreshes (the browser's own pace); or
  // unlocked, the ticker driven as fast as the page can turn over, not waiting for the screen.
  let unlocked = 0;
  let capped = "";
  const spin = new MessageChannel();
  spin.port1.onmessage = () => {
    if (!unlocked) return;
    app.ticker.update(performance.now());
    spin.port2.postMessage(0);
  };
  const capFrames = (cap: string) => {
    if (cap === capped) return;
    capped = cap;
    app.ticker.maxFPS = cap === "30" ? 30 : cap === "60" ? 60 : 0;
    if (cap === "unlocked" && !unlocked) {
      unlocked = 1;
      app.ticker.stop();
      spin.port2.postMessage(0);
    } else if (cap !== "unlocked" && unlocked) {
      unlocked = 0;
      app.ticker.start();
    }
  };
  app.ticker.add(() => {
    if (fpsEl.hidden || performance.now() - fpsAt < 500) return;
    fpsAt = performance.now();
    fpsEl.textContent = `${Math.round(app.ticker.FPS)} fps`;
  });
  onSettings((s) => {
    setSfxVolume(s.master * s.sfx);
    setStepVolume(s.steps);
    sound.setVolume(s.master * s.ambience);
    setMusicVolume(s.master * s.music);
    const res = s.quality === "high" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    if (app.renderer.resolution !== res) {
      app.renderer.resolution = res;
      app.renderer.resize(app.screen.width, app.screen.height);
    }
    fpsEl.hidden = !s.fps;
    capFrames(s.fpsCap);
  });
  const settingsPanel = new SettingsPanel({
    muted: () => sound.muted,
    toggleMute: () => {
      const m = sound.toggle();
      hud.setMuted(m);
      return m;
    },
    name: () => auth.player?.display_name ?? "you",
    logout: () => {
      auth.signOut();
      location.reload();
    },
  });
  const gov = new Gov(auth);
  const townhall = new TownHallPanel(gov);
  const welcome = new Welcome(auth);
  const welcomePanel = new WelcomePanel(
    welcome,
    (spot) => walkToSpot(spot),
    (no) => hud.toast(`🌱 Founder #${no}! Your seedling is in the Founders' Grove, in the Park just north of the Market.`, 7000),
  );
  /** Walks to a named place in the city (going back to the city first if away). */
  const walkToSpot = (spot: string) => {
    if ((game as Game | null)?.walkToSpot(spot)) return;
    void travel({ zone: "city" }).then(() => window.setTimeout(() => (game as Game | null)?.walkToSpot(spot), 1500));
  };
  const place = new PlaceBanner(() => place.hide());
  const life = new HomeLife(auth, eco);
  const friendActions = {
    join: (f: { id: string }) => void travel({ friend: f.id }),
    visit: (f: { id: string }) => void travel({ zone: "home", owner: f.id }),
    visitId: (id: string) => void travel({ zone: "home", owner: id }),
    goHome: () => void travel({ zone: "home" }),
  };
  const hud = new Hud(document.getElementById("hud")!, {
    onChat: (text) => game?.chat(text),
    onEmote: (id) => game?.emote(id),
    onSit: () => game?.toggleSit(),
    onRide: () => game?.toggleRide(),
    onRidePick: () => game?.ridePicker(),
    onLeave: () => game?.leaveBuilding(),
    onToys: () => game?.pickToy(),
    onPet: () => game?.openPet(),
    onBag: () => ui.bag.toggle(),
    onAlbum: () => ui.album.toggle(),
    onFriends: () => (ui.friends.open ? ui.friends.hide() : ui.friends.showList()),
    onDaily: () => (ui.daily.open ? ui.daily.hide() : void ui.daily.openUp()),
    onNotifications: () => notifications.toggle(),
    onSound: () => sound.toggle(),
    onSettings: () => settingsPanel.toggle(),
    onTasks: () => welcomePanel.show(),
    onMap: () => cityMap.toggle(),
    onBooks: () => myBooks.toggle(),
    onPhone: () => phone.toggle(),
    onClubs: () => (clubsPanel.open ? clubsPanel.hide() : clubsPanel.showList()),
    onMood: () => {
      moodPicker.setCurrent((game as Game | null)?.currentMood ?? 0);
      moodPicker.toggle();
    },
  });
  const homes = new Homes(auth);
  homes.keepFresh();
  // Houses with their owner in, for the maps (a friend's marked): each house found once per map.
  const houses = new WeakMap<ZoneMap, Map<string, { x: number; y: number; w: number; h: number }>>();
  const litHomes = (map: ZoneMap): LitHome[] => {
    let byLot = houses.get(map);
    if (!byLot) {
      byLot = new Map(map.objects.filter((o) => o.kind === "house" && o.label).map((o) => [o.label!, { x: o.x, y: o.y, w: o.w, h: o.h }]));
      houses.set(map, byLot);
    }
    const out: LitHome[] = [];
    for (const r of homes.occupied()) {
      const h = r.lot === homes.mine ? null : byLot.get(r.lot);
      if (h) out.push({ ...h, friend: social.friends.some((f) => f.id === r.owner) });
    }
    return out;
  };
  const rent = new Rent(auth);
  rent.onChange(() => {
    homes.cottage = rent.tiers("home")[0] ?? null;
    // Rent, stall sales and moving out all change coins or the bag.
    void eco.load().catch(() => {});
  });
  const cityMap = new CityMapPanel({
    where: () => {
      const g = game as Game | null;
      const here = g?.position;
      if (!g?.scene.map.streets || !here) return null;
      const home = homes.mine ? spot(g.scene.map, `door:${homes.mine}`) : null;
      return { map: g.scene.map, here, home, route: g.route, heading: g.heading, others: g.others, lit: litHomes(g.scene.map) };
    },
    walk: (t) => (game as Game | null)?.walkTo(t),
    toCity: () => void travel({ zone: "city" }),
    events: async (map) => {
      // What's on, wherever anyone's told us: each asked apart, so one that's
      // down only loses its own line.
      const at = (kind: string, name: string) => {
        const o = map.objects.find((q) => q.kind === kind);
        return o ? [{ x: o.x, y: o.y, w: o.w, h: o.h, name }] : [];
      };
      const [planned, requests, fish, salvage] = await Promise.allSettled([clubs.events(), town.requests(), eco.fishQuest(), eco.fishQuest(true)]);
      const out = [];
      // Today's: club events on now, or later today.
      if (planned.status === "fulfilled") {
        const midnight = new Date();
        midnight.setHours(24, 0, 0, 0);
        for (const e of planned.value) {
          if (!e.live && e.starts_at * 1000 >= midnight.getTime()) continue;
          const o = spot(map, e.place) ?? map.objects.find((q) => q.label === e.place);
          const clock = new Date(e.starts_at * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          if (o) out.push({ x: o.x - 1, y: o.y - 1, w: 3, h: 3, name: `${e.title} · ${e.live ? "NOW" : clock}` });
        }
      }
      // The day's jobs.
      if (requests.status === "fulfilled") {
        const left = requests.value.filter((r) => !r.done).length;
        if (left) out.push(...at("notice_board", `Daily requests · ${left}`));
      }
      const open = [fish, salvage].filter((q) => q.status === "fulfilled" && !q.value.done).length;
      if (open) out.push(...at("fisherman", open > 1 ? "Daily orders · 2" : "Daily order"));
      return out;
    },
  });
  const minimap = new Minimap(document.getElementById("hud")!, () => cityMap.toggle());
  homes.onChange(() => minimap.setHome(homes.mine));
  minimap.setLit(litHomes);
  const rentHost = {
    walkToSpot: (s: string) => void (game as Game | null)?.walkToSpot(s),
    findHome: () => (game as Game | null)?.findHome() ?? false,
    goInside: () => void travel({ zone: "home" }),
    toast: (t: string) => hud.toast(t, 4500),
  };
  const postOffice = new PostOfficePanel(homes, rent, rentHost);
  const apartments = new ApartmentsPanel(homes, rent, rentHost);
  const stall = new StallPanel(rent, eco, rentHost);
  const shop = new Shop(auth, eco);
  const pets = new Pets(auth, eco);
  const petHome = (): PetHome => (pets.mine ? "have_pet" : !rent.home ? "no_house" : rent.home.kind === "apartment" ? "apartment" : "ok");
  const petGame = new PetGamePanel(pets);
  petGame.onPlayed = () => (game as Game | null)?.cheerPet(2);
  const petPanel = new PetPanel(pets, eco, {
    walk: (out) => (game as Game | null)?.walkPet(out),
    play: () => (game as Game | null)?.playWithPet(),
    cheer: (n) => (game as Game | null)?.cheerPet(n),
    rehomed: () => (game as Game | null)?.refreshLook(),
    outdoors: () => (game as Game | null)?.outdoors ?? false,
    trick: (key) => void (game as Game | null)?.petTrick(key),
    care: (kind) => (game as Game | null)?.petCare(kind) ?? false,
    toast: (t, ms) => hud.toast(t, ms),
    lead: (k) => (game as Game | null)?.petLead(k),
    refreshLook: () => (game as Game | null)?.refreshLook(),
  });
  // What it did for your pet, over its head (or, with it nowhere to be seen, a note).
  pets.onGain = (g) => {
    if ((game as Game | null)?.showPetGain(g)) return;
    const bits = [g.joy >= 1 ? `+${g.joy} ♥ Fun` : "", g.food >= 1 ? `+${g.food} 🍖 Food` : "", g.xp >= 1 ? `+${g.xp} ✦ XP` : ""].filter(Boolean);
    if (bits.length) hud.toast(`🐾 ${pets.mine?.name ?? "Your pet"}: ${bits.join(", ")}`, 3000);
  };
  // A level up: a fanfare, hearts and hops, and any trick it's just learnt (or a skill point to spend).
  pets.onLevelUp = (name, level) => {
    const learnt = TRICKS.find((t) => t.level === level);
    const title = levelTitle(level);
    const was = levelTitle(level - 1);
    hud.toast(`🎉 ${name} reached level ${level}!${title !== was ? ` Now a ${title}!` : ""}${learnt ? ` New trick: ${learnt.emoji} ${learnt.name}!` : ""}${SKILL_LEVELS.includes(level) ? " ⭐ A new skill point: pick a skill in the pet menu!" : ""}${level >= MAX_LEVEL ? " The very top: a legend! 👑" : ""}`, 6500);
    levelFanfare(level >= MAX_LEVEL);
    const mine = pets.mine;
    if (mine) petVoice(speciesOfCode(mine.code), "excited", 1, 650);
    (game as Game | null)?.cheerPet(4);
  };
  const petMaker = new PetMakerPanel(pets, eco, petHome, (text) => (hud.toast(text, 6500), petWelcome()));
  const rides = new Rides(auth, eco);
  const goods = new Goods(auth, eco);
  const shopPanel = new ShopPanel(
    shop,
    eco,
    (dept, item) => ui.wardrobe.openFitting(dept, dept === "skins" ? "The mirror" : "Fitting room", item),
    petHome,
    (name) => {
      void pets.load().catch(() => {});
      hud.toast(`🐾 Welcome to the family, ${name}! They've gone home ahead of you: find them inside your house, and feed and play with them every day.`, 6500);
      petWelcome();
    },
    (item) => void (game as Game | null)?.testRide(item),
  );
  const directory = new DirectoryPanel({
    where: () => {
      const g = game as Game | null;
      const here = g?.position;
      return g && here ? { map: g.scene.map, here } : null;
    },
    walk: (t) => (game as Game | null)?.walkTo(t),
    newThisWeek: () => shop.newThisWeek().map((f) => ({ dept: f.dept, items: f.items.map((i) => eco.name(i)) })),
    endsAt: () => shop.endsAt,
  });
  const showMood = (m: number) => hud.setMood(m ? (MOODS.find((x) => x.id === m)?.icon ?? "💬") : "💬", m > 0);
  const moodPicker = new MoodPicker((m) => {
    game?.setMood(m);
    showMood(m);
    if (m) hud.toast(`${MOODS.find((x) => x.id === m)?.icon} Others now see you're ${MOODS.find((x) => x.id === m)?.label.toLowerCase()}.`, 3500);
  });
  hud.setMuted(sound.muted);
  const library = new Library(auth);
  const libraryHost: LibraryHost = {
    showMe: (at, id, title) => (game as Game | null)?.libraryShowMe(at, id, title),
    browse: (wing, n) => (game as Game | null)?.libraryBrowse(wing, n),
    cases: (wing) => (game as Game | null)?.libraryCases(wing) ?? 0,
  };
  const bookCard = new BookCardPanel(library, libraryHost);
  const reader = new ReaderPanel(library);
  bookCard.reader = reader;
  const myBooks = new MyBooksPanel(library, reader);
  const calls = new Calls(auth, social);
  calls.onToast = (t) => hud.toast(t, 4500);
  calls.soundMuted = () => sound.muted;
  const phone = new PhonePanel(calls);
  new IncomingCall(calls);
  const showPhone = () => hud.setPhone(eco.qty(PHONE) > 0 || calls.live, calls.live);
  calls.onChange(showPhone);
  eco.onChange(showPhone);
  const clubs = new Clubs(auth, social);
  const clubsPanel = new ClubsPanel(clubs, social, eco, {
    goToRoom: (id) => void travel({ zone: "clubroom", owner: id }),
    inRoom: () => {
      const g = game as Game | null;
      return g?.zoneId === "clubroom" ? (g.place.owner ?? null) : null;
    },
    toast: (t) => hud.toast(t, 4500),
    hasPhone: () => eco.qty(PHONE) > 0,
    callClub: (id) => calls.callClub(id),
    walkToSpot: (s) => walkToSpot(s),
  });
  // The clubhouses on the city's club lots (C3).
  void clubs.loadLots().catch(() => {});
  clubs.onToast = (t) => hud.toast(t, 6000);
  // The Museum & Gallery (ADR 0018).
  const museum = new Museum(auth);
  const artCard = new ArtCard(museum);
  const artCatalogue = new ArtCataloguePanel(museum, artCard);
  const studio = new StudioPanel(museum);
  const nature = new NaturePanel(museum, eco, () => (game as Game | null)?.fishGiven());
  const desk = new DeskPanel(museum, artCard, {
    studio: () => studio.show(),
    catalogue: () => artCatalogue.show(),
    nature: () => nature.show(),
  }, eco);
  // Bugs and mushrooms, and the Naturalist's Journal (ADR 0019).
  const forage = new Nature(auth, eco);
  const casino = new Casino(auth);
  casino.onPlayed = () => void eco.load().catch(() => {});
  // The shared tables: live from the server; big wins told to the whole floor.
  const tables = new Tables(auth, auth.player!.id, social);
  tables.onCheer = (t) => hud.toast(t, 5000);
  tables.onCoins = () => void eco.load().catch(() => {});
  const concert = new Concert(auth, auth.player!.id, social);
  concert.onToast = (t) => hud.toast(t, 5000);
  // The café's open voice (ADR 0021).
  const lounge = new Lounge(auth);
  lounge.onToast = (t) => hud.toast(t, 5000);
  const concertPanel = new ConcertPanel(concert, {
    walkOnStage: () => void (game as Game | null)?.walkToSpot("stage_spot"),
    toast: (t) => hud.toast(t, 4500),
  });
  // A meetup's reward (and anything else the gateway says changed your coins).
  social.onPush((m) => m.t === "coins" && void eco.load().catch(() => {}));
  // The 🛡 button lights up while an invite waits or a club's rent is due.
  clubs.onChange(() => hud.setClubs(clubs.invites.length > 0 || clubs.mine.some((c) => c.room?.state === "grace")));
  void clubs.load().catch(() => {});
  // Still on a call from before a reload: back onto it.
  void calls.resume().catch(() => {});
  library.onLoans((l) => {
    hud.setBooks(l.length);
    // Brought back while reading it away from the Library: it goes back too.
    const g = game as Game | null;
    if (reader.open && g && !g.zoneId.startsWith("library") && !library.isBorrowed(reader.bookId)) reader.hide();
  });
  void library.loadLoans().catch(() => {});
  /** Clothes, hats, extras and full-body skins in the bag: put on or take off right there. */
  const wearButton = (item: Item) => {
    if (!isWearable(item.kind)) return null;
    const shift = 8 * ["outfit", "hat", "accessory", "skin"].indexOf(item.kind);
    const code = Number(item.meta.code ?? 0);
    const now = auth.player?.style ?? 0;
    const on = ((now >>> shift) & 0xff) === code;
    const b = button(on ? "Take off" : "Wear", () => {
      const look = auth.player?.look ?? 0;
      const style = ((now & ~(0xff << shift)) | (on ? 0 : styleFor(item.kind, code))) >>> 0;
      b.disabled = true;
      auth
        .saveLook(look, style)
        .then(() => {
          (game as Game | null)?.changeLook(look, style);
          hud.toast(on ? "👕 Taken off." : "✨ Looking good!", 2500);
        })
        .catch((e) => hud.toast(e instanceof ApiError ? e.message : "That didn't work.", 3000))
        .finally(() => ui.bag.open && ui.bag.render());
    }, on ? "small" : "small primary-sm");
    return b;
  };
  // Opening a daily crate (from its popup, or the bag): the chest in the middle of the screen.
  let crateOpen: CrateOpening | null = null;
  const openDailyCrate = () => {
    if (crateOpen) return;
    crateOpen = new CrateOpening(eco, () => eco.openDailyCrate(), () => (crateOpen = null));
  };
  const ui: Ui = {
    eco,
    hud,
    minimap,
    homes,
    rent,
    pets,
    petPanel,
    petMaker,
    petGame,
    rides,
    goods,
    decorate: new DecoratePanel(goods, homes),
    postOffice,
    apartments,
    stall,
    directory,
    shop: shopPanel,
    bag: new BagPanel(
      eco,
      (item) => {
        ui.bag.hide();
        place.show(item);
      },
      (item) => {
        ui.bag.hide();
        void (game as Game | null)?.rideOn(rides.ride === item.meta.code ? null : item);
      },
      (item) => rides.ride === item.meta.code,
      (item) => wearButton(item) ?? (game as Game | null)?.bagExtra(item) ?? null,
      (item) => {
        if (item.key !== "daily_crate") return (game as Game | null)?.openCrate();
        ui.bag.hide();
        openDailyCrate();
      },
    ),
    album: new JournalPanel(eco, forage, museum),
    forage,
    net: new NetGame(),
    market: new MarketPanel(eco),
    fridge: new FridgePanel(eco),
    daily: new DailyPanel(eco),
    life,
    room: new RoomPanel(eco, life),
    drone: new DronePanel(eco, life, (text) => (game as Game | null)?.say(text)),
    plot: new PlotMenu(eco, (x, y, action, item) => game?.plotAction(x, y, action, item)),
    reel: new ReelGame(),
    salvage: new SalvageGame(),
    scuba: new ScubaGame(),
    place,
    menu: new ActionMenu(),
    social,
    trade: new TradePanel(eco, social, (t, ms) => hud.toast(t, ms ?? 4000)),
    friends: new FriendsPanel(social, eco, friendActions),
    town,
    quarter: new QuarterPanel(town),
    requests: new RequestsPanel(town, eco),
    goal: new GoalPanel(town, eco, (g) => {
      game?.milestones.apply(g.reached);
      hud.toast(`The town reached “${g.title}”! 🎉`, 6000);
    }),
    easel: new EaselPanel(town, {
      sendPaint: (e, c, col) => game?.sendPaint(e, c, col),
      displays: () => game?.easels ?? null,
    }),
    word: new WordPanel(town, () => void eco.load().catch(() => {})),
    sound,
    gov,
    townhall,
    story: new StoryPanel(gov, (id) => void townhall.openAt({ kind: "proposal", id })),
    report: new ReportPanel(gov),
    welcome,
    welcomePanel,
    founders: new FoundersPanel(welcome, () => auth.player?.display_name ?? ""),
    bottles: new BottlesPanel(auth),
    wish: new WishPanel((text) => game?.releaseLantern(text)),
    offer: new OfferCard(),
    mood: moodPicker,
    wardrobe: new WardrobePanel(
      () => ({ look: auth.player?.look ?? 0, style: auth.player?.style ?? 0 }),
      async (look, style) => {
        await auth.saveLook(look, style);
        (game as Game | null)?.changeLook(look, style);
        hud.toast("✨ Looking good!", 3000);
      },
      eco,
      shop,
    ),
    library,
    bookCard,
    shelf: new ShelfPanel(library, bookCard, libraryHost),
    catalogue: new CataloguePanel(library, bookCard, libraryHost),
    reader,
    calls,
    phone,
    clubs,
    clubsPanel,
    concert,
    concertPanel,
    lounge,
    yard: new YardPanel(rent, eco, rentHost),
    casino,
    leaders: new LeaderboardPanel(auth),
    slots: new SlotsPanel(casino),
    mega: new MegaSlotsPanel(casino),
    race: new RacePanel(casino, tables),
    roulette: new RoulettePanel(casino, tables),
    blackjack: new BlackjackPanel(casino, tables),
    tables,
    cage: new CagePanel(casino),
    museum,
    studio,
    artCard,
    artCatalogue,
    desk,
    nature,
    metro: new MetroPanel({
      map: () => {
        const g = game as Game | null;
        return g?.zoneId === "city" ? g.scene.map : null;
      },
      ride: (to) => (game as Game | null)?.rideMetro(to.key),
    }),
  };
  ui.catalogue.reader = reader;
  // The Caretaker's tasks chip, until you're a founder (or the season closes).
  welcome.onChange(() => {
    const s = welcome.status;
    if (!s || s.founder || (!s.season.open && welcome.done < 3)) return hud.setTasks(null);
    hud.setTasks(welcome.done === 3 ? "🌱 Plant your seedling!" : `🌿 Caretaker's tasks ${welcome.done}/3`);
  });
  const noteActions: NoteActions = {
    ...friendActions,
    clubInvited: (id) => clubs.invites.some((i) => i.id === id),
    goToClubRoom: (id) => void travel({ zone: "clubroom", owner: id }),
    walkToSpot: (s) => walkToSpot(s),
    answerClub: (id, accept) =>
      void clubs
        .answer(id, accept)
        .then((r) => r.joined && hud.toast(`🛡 Welcome to ${clubs.club(id)?.name ?? "the club"}!`, 4000))
        .catch((e) => hud.toast(e instanceof ApiError ? e.message : "That didn't work.", 4000)),
  };
  const notifications = new NotificationsPanel(social, noteActions);
  // New ones pop up (with a chime) to answer at once.
  const popups = new NotifyPopups(social, noteActions);
  social.onNotify = (n) => popups.show(n);
  // The daily missions: their button marked when the bonus is there to claim (looked at now and then).
  ui.daily.onReady = (ready) => hud.setDailyReady(ready);
  void ui.daily.refresh();
  window.setInterval(() => void ui.daily.refresh(), 120_000);
  /** A notification of our own (a parcel landed, a gathering starting): popped up, with its chime. */
  const note = (kind: string, body: Record<string, unknown>) => popups.show({ id: -Date.now(), kind, body, at: Date.now() / 1000, read: true });
  eco.onChange(() => hud.setCoins(eco.coins));
  eco.onWentOff = (n) => hud.toast(`🐟 ${n} fish in your bag went off (a week out of the fridge): they're Rotten Fish now.`, 6000);
  social.onChange(() => {
    hud.setBadge(social.unreadCount);
    hud.setFriendsOnline(social.friends.filter((f) => f.online).length);
  });
  social.onToast = (t) => hud.toast(t, 4000);
  await Promise.all([eco.load().catch(() => {}), social.start().catch(() => {}), homes.load().catch(() => {}), rent.load().catch(() => {}), pets.load().catch(() => {}), rides.load().catch(() => {})]);
  eco.onChange(() => {
    (game as Game | null)?.showRideButton();
    (game as Game | null)?.showToys();
  });

  let dest: Destination = { zone: "city" };
  /** Watching the arena on a TV: whose home it was (to go back to). */
  let watchBack: string | null = null;
  let retry = 0;
  /** Joins `dest`; on failure either retries (connection trouble) or throws (refused). */
  const enter = async (refusalThrows = false) => {
    try {
      const ticket = await auth.join(dest);
      const map = await loadMap(ticket.zone_id, ticket.owner);
      // In the mall, put what's on show onto the displays before drawing.
      if (ticket.zone_id === "mall") {
        await shop.load().catch(() => {});
        shop.dress(map);
        // Once a week, a nudge about what's new.
        const seen = (() => {
          try {
            return localStorage.getItem("commons.mallRotation");
          } catch {
            return null;
          }
        })();
        const fresh = shop.newThisWeek().flatMap((f) => f.items.map((i) => eco.name(i)));
        if (seen !== String(shop.rotation) && fresh.length) {
          window.setTimeout(() => hud.toast(`🛍️ New at the mall this week: ${fresh.slice(0, 4).join(", ")}${fresh.length > 4 ? "…" : ""}`, 6000), 1500);
          try {
            localStorage.setItem("commons.mallRotation", String(shop.rotation));
          } catch {
            // storage unavailable
          }
        }
      }
      // In a club room, its banner shows the club's crest and colour.
      if (ticket.zone_id === "clubroom" && ticket.owner) {
        if (!clubs.club(ticket.owner)) await clubs.load().catch(() => {});
        const c = clubs.club(ticket.owner);
        for (const o of map.objects) {
          if (o.kind !== "club_banner" || !c) continue;
          o.label = c.name;
          o.sign = c.crest;
          o.color = c.color;
        }
      }
      const placeInfo = { label: ticket.label, owner: ticket.owner, watch: dest.watch ? { back: watchBack, channel: dest.channel ?? 0 } : undefined };
      if (!game || game.zoneId !== ticket.zone_id || game.place.owner !== placeInfo.owner || !!game.place.watch !== !!placeInfo.watch || game.place.watch?.channel !== placeInfo.watch?.channel) {
        game?.destroy();
        game = new Game(app, map, ticket.zone_id, placeInfo, ui, document.getElementById("labels")!, {
          onWelcome: () => (retry = 0),
          onDisconnect,
          // Out of a door into the city: you come out of that door (a
          // house, or a public place: the mall, the bar, the arcade, the
          // library). Out of a library wing, you're back at its door in the hall.
          onTravel: (z, given) => {
            const from = game as Game | null;
            // The metro: a short ride underground, then up the stairs at the station.
            if (given?.startsWith("place:metro_") && from) {
              const key = given.slice("place:".length);
              const to = stationsOf(from.scene.map).find((s) => s.key === key);
              const ride = playRide(to?.name ?? "the next station");
              void Promise.all([travel({ zone: z, arrive: given }), ride.arrived]).finally(() => ride.done());
              return;
            }
            // Out of a club's room whose clubhouse stands on a lot: out of its door, in the city.
            const lot = from?.zoneId === "clubroom" && from.place.owner ? clubs.lotOf(from.place.owner) : null;
            if (z === "club_hall" && lot) return void travel({ zone: "city", arrive: `place:${lot}` });
            // The Museum & Gallery has a door on each block: in and out by the one you chose.
            if (given && (z === "museum" || (z === "city" && from?.zoneId === "museum"))) return void travel({ zone: z, arrive: given });
            // Up from the labyrinth: out at the heart of the hedge maze.
            if (z === "city" && from?.zoneId === "labyrinth") return void travel({ zone: z, arrive: "place:maze" });
            const place = from && ["mall", "bar", "arcade", HALL, "club_hall", "bowling", "concert_hall", "casino", "museum", "paintball"].includes(from.zoneId) ? `place:${from.zoneId}` : undefined;
            const arrive =
              (z === HALL && from && wingOfZone(from.zoneId)) || (z === "club_hall" && from?.zoneId === "clubroom")
                ? `place:${from.zoneId}`
                : z !== "city"
                  ? undefined
                  : from?.zoneId === "home"
                    ? (from.place.owner ?? "home")
                    : place;
            void travel({ zone: z, arrive });
          },
          onVisit: (owner) => void travel({ zone: "home", owner }),
          onNote: (kind, body) => note(kind, body),
          // A home TV: watch the arena or the paintball (unseen, in the middle of it); stop, and back to that home.
          onWatch: (owner, stop, channel) => {
            if (stop) return void travel({ zone: "home", owner: owner ?? undefined });
            watchBack = owner;
            void travel({ zone: "city", watch: true, channel: channel ?? 0 });
          },
        });
        if (import.meta.env.DEV) (window as unknown as { __commons: Game }).__commons = game;
      }
      // A friend's location becomes the place to reconnect to.
      dest = { zone: ticket.zone_id, owner: ticket.owner ?? undefined, watch: dest.watch, channel: dest.channel };
      game.connect(ticket.server_url, ticket.join_token);
      hideOverlay();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        auth.signOut();
        location.reload();
        return;
      }
      if (refusalThrows && e instanceof ApiError && e.status >= 400 && e.status < 500) throw e;
      scheduleRetry();
    }
  };
  let travelling = false;
  const travel = async (to: Destination) => {
    // A second tap on a door while we're already on our way is ignored.
    if (travelling) return;
    travelling = true;
    const previous = dest;
    dest = to;
    document.body.classList.add("fading");
    await new Promise((r) => setTimeout(r, 250));
    try {
      await enter(true);
    } catch (e) {
      dest = previous;
      hud.toast(e instanceof ApiError ? e.message : "You can't go there right now.", 4000);
    } finally {
      document.body.classList.remove("fading");
      travelling = false;
    }
  };
  const scheduleRetry = () => {
    const delay = Math.min(30_000, 1000 * 2 ** retry++);
    showOverlay("Reconnecting…", "Lost the connection to the park. Trying again shortly.");
    window.setTimeout(() => void enter(), delay);
  };
  const onDisconnect = (reason: CloseReason) => {
    // (Turned away, not cut off: the sign's for trouble.)
    if (reason?.code === ERR_REPLACED || reason?.code === ERR_NAME_TAKEN || reason?.code === ERR_VERSION) netIdle();
    if (reason?.code === ERR_REPLACED) {
      showOverlay("You joined from somewhere else", "Commons is open in another tab or device.", {
        label: "Play here instead",
        run: () => void enter(),
      });
    } else if (reason?.code === ERR_NAME_TAKEN) {
      // Someone's already playing under this name: back to the login, to pick another.
      const name = auth.player?.display_name ?? "That name";
      auth.signOut();
      try {
        sessionStorage.setItem(LOGIN_NOTICE, `${name} is already playing right now. Pick another name to play as someone else.`);
      } catch {
        // storage unavailable: the login screen just won't say why
      }
      location.reload();
    } else if (reason?.code === ERR_VERSION) {
      showOverlay("Commons was updated", "Reload to get the latest version.", { label: "Reload", run: () => location.reload() });
    } else {
      scheduleRetry();
    }
  };

  const status = await welcome.load().catch(() => null);
  await enter();
  showMood((game as Game | null)?.currentMood ?? 0);
  // First visit: the Caretaker says hello. Afterwards, keep the tasks fresh
  // (sitting together is reported by the zone about once a minute).
  if (status && !status.founder) {
    let met = false;
    try {
      met = localStorage.getItem("commons.metCaretaker") === "1";
      localStorage.setItem("commons.metCaretaker", "1");
    } catch {
      // storage unavailable
    }
    if (!met) window.setTimeout(() => welcomePanel.show(), 1500);
  }
  window.setInterval(() => {
    const s = welcome.status;
    if (s && !s.founder && welcome.done < 3) void welcome.load().catch(() => {});
  }, 20_000);
  // Gathering hours: a nudge when one is about to start, or has just begun.
  const nudged = new Set<string>();
  const gatherings = () => {
    const now = Date.now();
    for (const g of GATHERINGS) {
      const { start } = nextOccurrence(g, now);
      const key = `${g.key}:${start}`;
      if (nudged.has(key)) continue;
      if (start - now <= 10 * 60_000 && now - start <= 15 * 60_000) {
        nudged.add(key);
        note("gathering", { title: g.title, where: g.where, spot: g.spot, soon: start > now ? Math.ceil((start - now) / 60_000) : 0 });
      }
    }
  };
  window.setTimeout(gatherings, 9000);
  window.setInterval(gatherings, 60_000);
  // A gentle nudge when there's a vote you can take part in.
  gov
    .loadStory()
    .then((s) => {
      const me = s.me;
      if (!me) return;
      const open = s.open.find((o) => !me.voted.includes(o.id) && (o.status === "voting" || o.status === "collecting"));
      if (open && (me.can_vote_founding || me.can_vote)) {
        note("town_vote", { title: `${open.status === "voting" ? "A town vote is open" : "The town is collecting ideas"}: “${open.title}”` });
      }
    })
    .catch(() => {});
  // The daily crate: a popup when it's yours (Open now, or keep it in the bag).
  eco
    .dailyCrate()
    .then((granted) => granted && showCrateToast(openDailyCrate))
    .catch(() => {});
  // A small daily gift, no streaks (spec §8.3).
  eco
    .daily()
    .then((g) => g && hud.toast(`A little gift for today: ${g.qty}× ${eco.name(g.item)} 🌱`, 5000))
    .catch(() => {});
}

main().catch((e) => {
  console.error(e);
  showOverlay("Couldn't start Commons", String(e?.message ?? e));
});
