import Phaser from "phaser";
import { SoloLevelScene, soloFont as font, soloShipArt, type SoloLevelConfig, type SoloSpot, type SoloSpotArt } from "../game/soloLevel";
import type { LightZone } from "../game/soloCombat";
import { LUKANG_BOSS_ART } from "../game/p11Art";

/**
 * 鹿港（約 1900）: level 3 of the standalone game. The money for the 滬尾 books never reached the 商棧's ledger.
 * A side-scrolling map (left to right): the boat, a mudflat under a plank road, the porters' stand,
 * the covered street, the 商棧 with its upstairs 帳房, and the back yard.
 * New here: comparing three ledgers, matching a merchant's mark on rice sacks, and mud that slows you down.
 * Shared play (hero, combat, saves, tide, grading) comes from SoloLevelScene.
 */

const ANPING_SAVE_KEY = "penglai-anping-solo-v1";
const HUWEI_SAVE_KEY = "penglai-huwei-solo-v1";
const sheets: [string, string, number, number][] = [
  ["solo-npc-boatman", "p8/npcs/breakwater_scout_idle.png", 80, 80],
  ["solo-npc-gui", "p8/npcs/warehouse_keeper_idle.png", 80, 80],
  ["solo-npc-chen", "p8/npcs/anping_harbor_clerk_idle.png", 80, 80],
  ["solo-npc-atu", "p8/npcs/archive_curator_idle.png", 80, 80],
  ["solo-npc-xiaoman", "p8/npcs/observatory_keeper_idle.png", 80, 80],
  ["lukang-rat", "p8/monsters/warehouse_rat_idle.png", 64, 48],
  ["lukang-thief", "p8/monsters/granary_rat_idle.png", 64, 48],
  ["solo-puppet", "p8/monsters/mist_puppet_idle.png", 80, 80],
  ["solo-crab", "p8/monsters/cave_crab_idle.png", 80, 64]
];
const images: [string, string][] = [
  ["lukang-bg", "maps/historical/old_harbor_warehouse_backplate.png"],
  ["solo-floor-dock", "p8/platforms/dock.png"],
  ["solo-floor-wood", "p8/platforms/wood.png"],
  ["lukang-floor-stone", "p8/platforms/stone.png"],
  ["lukang-floor-roof", "p8/platforms/roof.png"],
  ["lukang-ledger", "p8/props/ledger_manifest.png"],
  ["lukang-sacks", "p8/props/burlap_sacks.png"],
  ["solo-cargo-crates", "p8/props/cargo_crates.png"],
  ["solo-seal", "p9/items/quest_seal.png"]
];
const npc = (key: string): SoloSpotArt => ({ key, height: 56, feet: 0.95, anim: true });
const sack: SoloSpotArt = { key: "lukang-sacks", height: 40, feet: 0.95 };

/**
 * Floor tops. The plank road and every street floor sit at `ground`; the mudflat lies under the plank road,
 * reached through two gaps that each have a low step. Every rise is 55 px, inside the mud's low jump (about 80 px).
 */
const Y = { ground: 470, step: 525, mud: 580, roof: 340, ledge: 405 };
/** A spot stands 40 px above the floor top it sits on. */
const on = (floorTop: number) => floorTop - 40;
const MUDFLAT = { minX: 260, maxX: 1100 };
/** The plank road's gaps, each with a step just below it. [left, right] */
const GAPS: [number, number][] = [[500, 580], [800, 880]];
/** Mud ditches in the back yard: they slow the hero and trap the boss. */
const DITCHES: LightZone[] = [{ minX: 2915, maxX: 2985 }, { minX: 3125, maxX: 3195 }];
const SACK_XS = [300, 380, 440, 640, 720, 940, 1010, 1070];
/** Which sack carries which mark, as an offset from 陳家's mark; 0 is 陳家. Two layouts, one picked per save. */
const SACK_LAYOUTS = [[1, 0, 2, 0, 3, 1, 0, 2], [0, 2, 1, 3, 0, 2, 0, 1]];
const MARK_NAMES = ["圓形", "菱形", "葫蘆", "方勝"];

const spots: SoloSpot[] = [
  { id: "boatman", x: 120, y: on(Y.ground), label: "船工阿水", color: 0x8cdbd0 },
  ...SACK_XS.map((x, i): SoloSpot => ({ id: `sack${i}`, x, y: on(Y.mud), label: "米包", color: 0xc99b50, hideLabel: true })),
  { id: "atu", x: 1250, y: on(Y.ground), label: "挑夫阿土", color: 0xe7a995 },
  { id: "chen", x: 1620, y: on(Y.ground), label: "陳家商號・陳掌櫃", color: 0xe7a995 },
  { id: "herb", x: 1900, y: on(Y.ground), label: "藥鋪（補體力）", color: 0x9ccf8a },
  { id: "letter", x: 2000, y: on(Y.roof), label: "被吹上屋頂的信", color: 0xc99b50, after: "xiaoman" },
  { id: "xiaoman", x: 2160, y: on(Y.ground), label: "學徒小滿", color: 0x8cdbd0 },
  { id: "gui", x: 2370, y: on(Y.ground), label: "商棧・阿桂", color: 0xe7a995 },
  { id: "desk", x: 2700, y: on(Y.roof), label: "二樓帳房桌", color: 0xc99b50 },
  { id: "northShip", x: 3060, y: on(Y.ground), label: "北上船班", color: 0x8cdbd0, after: "settled" }
];
const spotArt: Record<string, SoloSpotArt> = {
  boatman: npc("solo-npc-boatman"), gui: npc("solo-npc-gui"), chen: npc("solo-npc-chen"), atu: npc("solo-npc-atu"), xiaoman: npc("solo-npc-xiaoman"),
  desk: { key: "lukang-ledger", height: 34, feet: 0.95 },
  letter: { key: "solo-seal", height: 30, feet: 0.95 },
  ...Object.fromEntries(SACK_XS.map((_, i) => [`sack${i}`, sack])),
  northShip: soloShipArt
};
/** The thief's escape: off the 帳房 floor, down to the street, then a last stand near the 藥鋪. */
const THIEF_ROUTE = [{ x: 2700, y: Y.roof }, { x: 2470, y: Y.roof }, { x: 2410, y: Y.ground }, { x: 2050, y: Y.ground }];
/** Five merchant's wooden seals, each at the centre height of a hero on that floor. */
const SEALS: [number, number][] = [[340, Y.mud - 22], [1000, Y.mud - 22], [1760, Y.roof - 22], [2230, Y.roof - 22], [2830, Y.roof - 22]];
/** Grade limits: [max seconds, max hits] for S and A. First guesses, to tune after a playtest. */
const RANK_LIMITS = { story: { S: [600, 3], A: [960, 8] }, challenge: { S: [150, 1], A: [240, 4] } } as const;
/** The three ledger pages, word for word. */
const PAGES = {
  chen: "陳家帳：「十月初三，付商棧米三包，抵書冊錢。」",
  atu: "挑夫帳：「十月初三，從大船挑米三包，先放沙灘等潮。」",
  gui: "商棧帳：十月初三這一格是空白的。"
};

const LUKANG: SoloLevelConfig = {
  sceneKey: "LukangSolo",
  urlLevel: "lukang",
  saveKey: "penglai-lukang-solo-v1",
  width: 3200,
  height: 720,
  startCheckpoint: 130,
  checkpoints: { 130: "舢舨", 660: "木板路中段", 1250: "挑夫站", 1550: "商街口", 2330: "商棧門口", 2880: "後院" },
  checkpointY: { 130: Y.ground - 60, 660: Y.ground - 60, 1250: Y.ground - 60, 1550: Y.ground - 60, 2330: Y.ground - 60, 2880: Y.ground - 60 },
  checkpointLatest: true,
  sheets,
  images,
  bosses: [LUKANG_BOSS_ART],
  spots,
  spotArt,
  tags: SEALS,
  tide: { period: 36000, lowMs: 24000, lowY: 690, highY: 550 },
  rankLimits: RANK_LIMITS,
  keyHint: "A/D 移動 · W/空白 跳躍 · E 互動 · K 攻擊 · J 技能 · L/Shift 閃避 · Q 筆記 · R 回檢查點 · M 靜音"
};

export class LukangScene extends SoloLevelScene {
  /** The tide clock under the HUD: a bar split into the low and high part of one cycle, with a moving marker. */
  private tideBar?: Phaser.GameObjects.Graphics;
  private tideBarText: Phaser.GameObjects.Text[] = [];
  private sackMarks: Phaser.GameObjects.Graphics[] = [];
  private wrongSacks = new Set<number>();
  private challengeBossDown = false;
  private wrongAnswers = 0;
  private wasLow = true;
  private mudTipShown = false;
  private numKeys!: Phaser.Input.Keyboard.Key[];
  /** The dialog whose numbered buttons 1–3 answer, and what they do. */
  private choiceDialog?: Phaser.GameObjects.Container;
  private choicePick?: (i: number) => void;
  private choiceCount = 0;
  constructor() { super(LUKANG); }

  init(data?: { challenge?: boolean }) {
    super.init(data);
    this.tideBar = undefined; this.tideBarText = [];
    this.sackMarks = []; this.wrongSacks.clear();
    this.challengeBossDown = false; this.wrongAnswers = 0; this.wasLow = true; this.mudTipShown = false;
    this.choiceDialog = undefined; this.choicePick = undefined;
  }

  create() {
    super.create();
    this.numKeys = Object.values(this.input.keyboard!.addKeys("ONE,TWO,THREE") as Record<string, Phaser.Input.Keyboard.Key>);
    this.tideBar = this.add.graphics().setScrollFactor(0).setDepth(30);
    const label = (text: string, color: string) => this.add.text(0, 0, text, { fontFamily: font, fontSize: "13px", color }).setOrigin(0.5).setScrollFactor(0).setDepth(31);
    this.tideBarText = [label("退潮・泥灘露出", "#3a2a12"), label("漲潮・泥灘淹水", "#ffffff")];
  }
  private drawTideBar() {
    if (!this.tideBar) return;
    const { period, lowMs } = this.level.tide;
    const x = 18, y = this.hud.getBottomLeft().y! + 6, w = 300, h = 20;
    const split = x + w * lowMs / period;
    const at = x + w * this.tide / period;
    this.tideBar.clear()
      .fillStyle(0x102a2e, 0.85).fillRect(x - 3, y - 3, w + 6, h + 6)
      .fillStyle(0xd9b77a).fillRect(x, y, split - x, h)
      .fillStyle(0x4076bc).fillRect(split, y, x + w - split, h)
      .fillStyle(0xffffff).fillTriangle(at - 7, y - 4, at + 7, y - 4, at, y + 7)
      .lineStyle(3, 0xffffff).lineBetween(at, y, at, y + h);
    this.tideBarText[0]?.setPosition((x + split) / 2, y + h / 2);
    this.tideBarText[1]?.setPosition((split + x + w) / 2, y + h / 2);
  }

  update(time: number, delta: number) {
    if (this.hero && this.dialog && this.dialog === this.choiceDialog && this.choicePick) {
      const k = this.numKeys.findIndex(key => Phaser.Input.Keyboard.JustDown(key));
      if (k >= 0 && k < this.choiceCount) { this.choicePick(k); return; }
    }
    super.update(time, delta);
    if (!this.hero) return;
    this.drawTideBar();
    if (!this.dialog && this.inMud() && !this.mudTipShown) {
      this.mudTipShown = true;
      this.notify("踩進泥裡了：走得慢、跳得低、不能閃避。從木板下的矮台爬回去");
    }
    const low = this.tide < this.level.tide.lowMs;
    if (!this.dialog && !this.wasLow && low && this.has("compared") && !this.has("sacks")) this.notify("退潮了！泥灘露出來，可以下去找陳家的米包");
    this.wasLow = low;
  }

  // ---- Map ----
  protected buildWorld() {
    if (this.art("lukang-bg")) {
      // 1300 px wide covers the 960 px view plus 15% of the camera's 2240 px pan; 732 px tall covers 30% of its 180 px climb.
      this.add.image(0, 0, "lukang-bg").setOrigin(0).setDisplaySize(1300, 732).setScrollFactor(0.15, 0.3).setDepth(-20);
      this.add.rectangle(0, 0, 960, 540, 0x102a2e, 0.3).setOrigin(0).setScrollFactor(0).setDepth(-19);
    }
    // The harbour bed under the mudflat, and the silted water beyond it.
    this.add.rectangle(MUDFLAT.minX, Y.mud + 24, MUDFLAT.maxX - MUDFLAT.minX, 720 - Y.mud, 0x4a3b2c, 0.9).setOrigin(0).setDepth(-8);
    this.add.rectangle(0, Y.ground + 24, MUDFLAT.minX, 720 - Y.ground, 0x205b66, 0.6).setOrigin(0).setDepth(-8);
    // Shown as a fading banner (it used to be painted on the map, under the HUD).
    this.showTitle("鹿港・對不上的帳");
    this.add.text(32, 170, "約 1900 年｜淤淺的港口、郊商與商棧", { fontFamily: font, fontSize: "18px", color: "#bad6cd", stroke: "#102a2e", strokeThickness: 4 });
    this.drawBoat(70, Y.ground + 30);
    this.storefront(1650, 2250, Y.ground, 130, 0xb89a72, "有頂商街");
    this.storefront(2450, 2860, Y.ground, 130, 0x8a5a3a, "商棧");
    // Floors, left to right.
    this.floor(0, MUDFLAT.minX, Y.ground, "solo-floor-dock");
    let left = MUDFLAT.minX;
    for (const [gl, gr] of GAPS) { this.floor(left, gl, Y.ground, "solo-floor-wood"); this.floor(gl - 10, gr + 10, Y.step, "solo-floor-wood"); left = gr; }
    this.floor(left, MUDFLAT.maxX, Y.ground, "solo-floor-wood");
    this.floor(MUDFLAT.minX, MUDFLAT.maxX, Y.mud, "lukang-mud"); // No mud tile yet: a brown strip with dots on top.
    this.drawMud(MUDFLAT.minX, MUDFLAT.maxX, Y.mud);
    this.drawStilts();
    this.floor(MUDFLAT.maxX, 1650, Y.ground, "solo-floor-dock");
    this.floor(1650, 2450, Y.ground, "lukang-floor-stone");
    this.floor(2450, 3200, Y.ground, "solo-floor-dock");
    for (const d of DITCHES) this.drawMud(d.minX, d.maxX, Y.ground);
    this.floor(1580, 1670, Y.ledge, "solo-floor-wood");
    this.floor(1650, 2250, Y.roof, "lukang-floor-roof");
    this.floor(2380, 2470, Y.ledge, "solo-floor-wood");
    this.floor(2450, 2860, Y.roof, "solo-floor-wood");
    this.createWater();
    const sign = (x: number, y: number, text: string) => this.add.text(x, y, text, { fontFamily: font, fontSize: "16px", color: "#ffe6a8", backgroundColor: "#16332e" });
    sign(270, 395, "木板路一直走得通 →");
    sign(470, 420, "↓ 下泥灘（退潮才安全）");
    sign(1120, 420, "挑夫站");
    sign(1560, 270, "↑ 屋頂");
    sign(2390, 270, "二樓帳房 ↑");
    sign(2900, 420, "後院・淤泥溝");
  }
  /** A shop front drawn in code until there is art: wall, windows and a name board inside the wall. */
  private storefront(left: number, right: number, floorTop: number, height: number, color: number, name: string) {
    const g = this.add.graphics().setDepth(-6);
    g.fillStyle(color, 0.9).fillRect(left, floorTop - height, right - left, height);
    g.fillStyle(0x203b3c, 0.8);
    for (let x = left + 30; x < right - 30; x += 70) g.fillRect(x, floorTop - height + 44, 30, 40);
    this.add.text((left + right) / 2, floorTop - height + 8, name, { fontFamily: font, fontSize: "16px", color: "#fff0cc", backgroundColor: "#3d2f2a" }).setOrigin(0.5, 0).setDepth(-5);
  }
  /** Grey-brown mud over a floor strip, drawn in code until there is a tile. */
  private drawMud(left: number, right: number, top: number) {
    const g = this.add.graphics().setDepth(1);
    g.fillStyle(0x5e4b3a).fillRect(left, top, right - left, 24);
    g.fillStyle(0x3f3227, 0.9);
    for (let x = left + 8; x < right - 6; x += 23) g.fillCircle(x, top + 6 + (x * 7) % 12, 3);
    g.fillStyle(0x8a7258, 0.7);
    for (let x = left + 18; x < right - 6; x += 37) g.fillEllipse(x, top + 3, 12, 4);
  }
  /** Posts under the plank road. */
  private drawStilts() {
    const g = this.add.graphics().setDepth(-7).lineStyle(6, 0x5a4630, 0.9);
    for (let x = MUDFLAT.minX + 40; x < MUDFLAT.maxX; x += 120) g.lineBetween(x, Y.ground + 24, x, Y.mud);
  }
  /** The sampan the hero came in on, drawn in code until there is art. */
  private drawBoat(x: number, y: number) {
    const g = this.add.graphics().setDepth(3);
    g.fillStyle(0x6b4a2e).fillPoints([new Phaser.Geom.Point(x - 60, y - 10), new Phaser.Geom.Point(x + 60, y - 10), new Phaser.Geom.Point(x + 44, y + 12), new Phaser.Geom.Point(x - 44, y + 12)], true);
    g.lineStyle(3, 0x3a2a1a).lineBetween(x - 60, y - 10, x + 60, y - 10);
    g.lineStyle(3, 0x8a7258).lineBetween(x + 30, y - 10, x + 30, y - 60);
  }
  protected placeProps() {
    if (this.art("lukang-sacks")) this.add.image(1150, Y.ground + 2, "lukang-sacks").setOrigin(0.5, 1).setScale(0.55).setDepth(2);
    if (this.art("solo-cargo-crates")) {
      this.add.image(2520, Y.ground + 2, "solo-cargo-crates").setOrigin(0.5, 1).setScale(0.5).setDepth(2);
      this.add.image(2830, Y.ground + 2, "solo-cargo-crates").setOrigin(0.5, 1).setScale(0.5).setDepth(2);
    }
    // A sign board instead of a shopkeeper: the 藥鋪 has no art yet.
    this.add.text(1900, on(Y.ground) - 46, "藥", { fontFamily: font, fontSize: "20px", color: "#fff0cc", backgroundColor: "#4a6a3a", padding: { x: 6, y: 2 } }).setOrigin(0.5, 1).setDepth(2);
    this.sackMarks = SACK_XS.map((x, i) => {
      const g = this.add.graphics().setPosition(x, Y.mud - 22).setDepth(6);
      this.drawSackMark(g, i);
      return g;
    });
    this.updateLabels();
  }
  private drawSackMark(g: Phaser.GameObjects.Graphics, i: number) {
    g.clear().fillStyle(0xf3e6c4, 0.95).fillRect(-12, -12, 24, 24).lineStyle(1, 0x8a6a3a).strokeRect(-12, -12, 24, 24);
    this.drawMark(g, 0, 0, this.markOf(i), 0.8);
    if (this.has(`tied${i}`)) g.lineStyle(4, 0xd23a2a).lineBetween(-16, 14, 16, 14).lineBetween(0, 14, -6, 22).lineBetween(0, 14, 6, 22);
  }
  /** A merchant's mark, stamped in red. */
  private drawMark(g: Phaser.GameObjects.Graphics, cx: number, cy: number, mark: number, k: number) {
    g.lineStyle(2.5 * k, 0xb8342a);
    const diamond = (x: number, y: number, r: number) => g.strokePoints([new Phaser.Geom.Point(x, y - r), new Phaser.Geom.Point(x + r, y), new Phaser.Geom.Point(x, y + r), new Phaser.Geom.Point(x - r, y)], true);
    if (mark === 0) g.strokeCircle(cx, cy, 8 * k);
    else if (mark === 1) diamond(cx, cy, 9 * k);
    else if (mark === 2) { g.strokeCircle(cx, cy - 5 * k, 4 * k); g.strokeCircle(cx, cy + 4 * k, 6 * k); }
    else { diamond(cx - 4 * k, cy, 6 * k); diamond(cx + 4 * k, cy, 6 * k); }
    return g;
  }
  protected updateLabels() {
    super.updateLabels();
    this.sackMarks.forEach((g, i) => g.setVisible(this.shown(this.level.spots.find(s => s.id === `sack${i}`)!)));
  }
  protected shown(s: SoloSpot) {
    // Once 阿土 has carried the rice in, the tied sacks are gone from the mudflat.
    if (s.id.startsWith("sack") && this.has("sacks") && this.has(`tied${s.id.slice(4)}`)) return false;
    return super.shown(s);
  }
  /** At high tide the mudflat is under water: no prompt on the sacks. */
  protected promptReady(s: SoloSpot) { return !(s.id.startsWith("sack") && this.tide >= this.level.tide.lowMs); }

  // ---- Marks ----
  /** One small number picked once per save, kept as a flag such as `mark2`. */
  private picked(prefix: string, max: number) {
    const re = new RegExp(`^${prefix}[0-9]$`);
    const found = this.progress.flags.find(f => re.test(f));
    if (found) return Number(found.slice(prefix.length));
    const pick = Phaser.Math.Between(0, max);
    this.award(`${prefix}${pick}`);
    return pick;
  }
  /** 陳家's mark for this save. */
  private chenMark() { return this.picked("mark", 3); }
  private markOf(i: number) { return (this.chenMark() + SACK_LAYOUTS[this.picked("layout", 1)][i]) % 4; }
  private tiedCount() { return SACK_XS.filter((_, i) => this.has(`tied${i}`) && this.markOf(i) === this.chenMark()).length; }
  private checkSack(i: number) {
    if (this.has("sacks")) { this.show("米包", "陳家的三包米已經搬進商棧了。"); return; }
    if (!this.has("compared")) { this.show("泥灘上的米包", "幾包米泡在泥灘上，麻袋上各蓋著不同的紅色號記。\n不知道是誰家的。先去商棧，把帳弄清楚。"); return; }
    if (this.has(`tied${i}`)) { this.notify("這包已經綁上紅繩了"); return; }
    if (this.tide >= this.level.tide.lowMs) { this.notify("水太深，等退潮再來綁"); return; }
    const chen = this.chenMark();
    const m = this.markOf(i);
    if (m !== chen) {
      if (!this.wrongSacks.has(i)) {
        this.wrongSacks.add(i);
        this.spawnCrab(SACK_XS[i] + 50, SACK_XS[i] - 60, SACK_XS[i] + 110);
        this.cameras.main.shake(120, 0.005);
      }
      this.notify(`這包是別家的號記：${MARK_NAMES[m]}。陳家的是${MARK_NAMES[chen]}（不扣獎勵）`);
      return;
    }
    this.award(`tied${i}`, 5);
    this.drawSackMark(this.sackMarks[i], i);
    const n = this.tiedCount();
    if (n < 3) { this.notify(`綁上紅繩了（${n}/3）。再找陳家的${MARK_NAMES[chen]}號記`); return; }
    this.award("sacks", 20);
    this.updateLabels();
    if (!this.has("boss")) this.spawnBoss();
    this.cameras.main.shake(200, 0.008);
    this.show("阿土｜米搬進來了", `三包都綁好了！挑夫阿土帶著扁擔趕來：「交給我，趁退潮一口氣挑進商棧。」\n\n就在最後一包要進門時，商棧後院傳來木頭碰撞的聲音：\n一個木箱堆成的怪影站了起來，擋住了後院（虛構）。\n\n它很重，但怕淤泥：把它引進後院兩側的淤泥溝，\n它會陷住 3 秒，這時打它傷害加倍。之後 5 秒它會小心避開。`);
  }

  // ---- Enemies ----
  protected spawnFoes() {
    for (const [x, minX, maxX] of [[420, 280, 560], [900, 700, 1080]]) this.spawnCrab(x, minX, maxX);
    for (const [x, minX, maxX] of [[1430, 1330, 1540], [2600, 2500, 2700], [2780, 2700, 2880]]) this.spawnRat(x, minX, maxX, Y.ground);
    // Puppets on the covered street's roof throw mist at the street below.
    for (const [x, minX, maxX] of [[1820, 1700, 1960], [2150, 2020, 2240]]) {
      const body = this.art("solo-puppet")
        ? this.add.sprite(x, Y.roof, "solo-puppet").setOrigin(0.5, 0.95).setScale(0.62).play("solo-puppet-idle")
        : this.add.rectangle(x, Y.roof, 26, 46, 0xa58a6c).setStrokeStyle(2, 0xd8c3a0);
      this.foes.add({ kind: "puppet", name: "霧化木偶", body, hp: 5, minX, maxX, floorY: Y.roof });
    }
    if (this.has("thiefStart") && !this.has("pageGui")) this.spawnThief();
    if ((this.has("sacks") && !this.has("boss")) || this.challenge) this.spawnBoss();
  }
  private spawnCrab(x: number, minX: number, maxX: number) {
    const body = this.art("solo-crab")
      ? this.add.sprite(x, Y.mud, "solo-crab").setOrigin(0.5, 0.92).setScale(0.7).play("solo-crab-idle")
      : this.add.rectangle(x, Y.mud, 40, 26, 0xc77a52).setStrokeStyle(2, 0xf0a878);
    this.foes.add({ kind: "crab", name: "泥灘蟹", body, hp: 5, minX, maxX, floorY: Y.mud, lowTideOnly: true });
  }
  private spawnRat(x: number, minX: number, maxX: number, floorY: number) {
    const body = this.art("lukang-rat")
      ? this.add.sprite(x, floorY, "lukang-rat").setOrigin(0.5, 0.92).setScale(0.9).play("lukang-rat-idle")
      : this.add.rectangle(x, floorY, 36, 28, 0xb07a5a).setStrokeStyle(2, 0xf0bac1);
    this.foes.add({ kind: "rat", name: "貨棧鼠", body, hp: 4, minX, maxX, floorY, facesLeft: true });
  }
  private spawnThief() {
    const start = THIEF_ROUTE[0];
    const body = this.art("lukang-thief")
      ? this.add.sprite(start.x, start.y, "lukang-thief").setOrigin(0.5, 0.92).setScale(0.9).play("lukang-thief-idle")
      : this.add.rectangle(start.x, start.y, 36, 32, 0xd9a54f).setStrokeStyle(2, 0xffe08a);
    this.foes.add({ kind: "thief", name: "叼帳鼠（叼著帳頁）", body, hp: 4, minX: 2040, maxX: 2710, floorY: start.y, facesLeft: true,
      route: THIEF_ROUTE, arena: { minX: 1960, maxX: 2140 },
      onDefeat: () => this.time.delayedCall(380, () => {
        this.award("pageGui", 15);
        this.show("搶回帳頁", `你從叼帳鼠嘴裡搶回了商棧的帳頁。\n\n${PAGES.gui}\n\n${this.pagesLeft() ? `還差：${this.pagesLeft()}。` : "三頁帳都抄齊了，回二樓帳房桌對帳。"}`);
      }) });
  }
  private spawnBoss() {
    const art = this.bossArt(LUKANG_BOSS_ART, 3060, Y.ground);
    const body = art?.body ?? this.add.rectangle(3060, Y.ground, 64, 60, 0x8a6239).setStrokeStyle(3, 0xf0dfb4);
    const name = "貨棧巡弋者";
    this.foes.add({ kind: "guardian", name, body, hp: 30, minX: 2930, maxX: 3180, floorY: Y.ground, ...art?.fit,
      lights: () => DITCHES,
      engageNotice: `${name}：「躲影子！」會丟米包，離開地上的影子；「!」會揮扁擔，跳或閃。正面有木板擋刀，繞到背後打`,
      moves: {
        far: ["sackThrow"], near: ["poleSweep", "sackThrow"], frontGuard: true,
        guardNotice: `${name}的正面有木板擋著！引牠進淤泥溝，或趁牠丟完米包繞到背後打`,
        openNotice: `${name}丟完米包轉不過身，快繞到背後打！`
      },
      stunNotice: "貨棧巡弋者陷進淤泥拔不出腳！趁現在猛攻（傷害加倍）",
      summonNotice: "貨棧巡弋者敲響木箱，叫來了貨棧鼠！",
      onSummon: () => { this.spawnRat(2960, 2930, 3180, Y.ground); this.spawnRat(3160, 2930, 3180, Y.ground); },
      onDefeat: () => {
        if (this.challenge) { this.challengeBossDown = true; this.notify("巡弋者倒下了！快回商棧門口找阿桂停錶"); return; }
        this.award("boss", 40);
        this.time.delayedCall(450, () => this.show("後院清出來了", "木箱怪影散成一地木板。阿土把三包米挑進商棧，堆在阿桂的帳房樓下。\n\n回商棧門口找阿桂結帳吧。"));
      } });
  }

  // ---- Mud ----
  /** True while the hero stands on mud: the mudflat under the plank road, or a ditch in the back yard. */
  private inMud() {
    if (!this.hero || !(this.hero.body as Phaser.Physics.Arcade.Body).blocked.down) return false;
    const { x, y } = this.hero;
    if (x > MUDFLAT.minX && x < MUDFLAT.maxX && y > Y.mud - 50 && y < Y.mud) return true;
    return y > Y.ground - 50 && y < Y.ground && DITCHES.some(d => x > d.minX && x < d.maxX);
  }
  protected moveScale() { return this.inMud() ? 0.6 : 1; }
  protected jumpScale() { return this.inMud() ? 0.75 : 1; }
  protected onDodge() {
    if (!this.inMud()) return;
    this.dodgeUntil = 0;
    this.notify("腳陷在泥裡，閃不開！先走出泥地");
  }
  protected tideWarning(warning: boolean) {
    if (warning && this.hero.y > Y.mud - 60) this.notify("快漲潮了！從木板下的矮台爬回木板路");
  }

  // ---- Ledgers ----
  private pageCount() { return ["pageChen", "pageAtu", "pageGui"].filter(f => this.has(f)).length; }
  private pagesLeft() {
    return [!this.has("pageChen") && "陳家商號", !this.has("pageAtu") && "挑夫站阿土", !this.has("pageGui") && "二樓帳房"].filter(Boolean).join("、");
  }
  /** Answer buttons; 1–3 on the keyboard pick them too. F is left alone so it never picks by accident. */
  private choices(options: string[], pick: (i: number) => void, stacked = false) {
    this.choiceDialog = this.dialog; this.choicePick = pick; this.choiceCount = options.length;
    const width = 760 / options.length;
    options.forEach((o, i) => {
      const x = stacked ? 100 : 100 + i * width;
      const y = stacked ? 292 + i * 52 : 380;
      const b = this.add.text(x, y, `${this.ui(`${i + 1}. `, "")}${o}`, { fontFamily: font, fontSize: "21px", color: "#f2d5a0", backgroundColor: "#35524c", padding: { x: 14, y: 10 } }).setInteractive({ useHandCursor: true });
      b.on("pointerdown", () => pick(i));
      this.addToDialog(b);
    });
  }
  private compare() {
    const hint = this.wrongAnswers >= 2 ? "\n提示：兩本都寫了米三包，只有一本是空白的。" : "";
    this.show("對帳 1/2", `三頁帳攤在桌上：\n${PAGES.chen}\n${PAGES.atu}\n${PAGES.gui}\n\n哪一本少記了一筆？${this.ui("（按 1、2、3 作答）", "（點下面的答案）")}${hint}`);
    this.choices(["陳家帳", "挑夫帳", "商棧帳"], i => {
      if (i === 2) { this.askWhy(); return; }
      this.missAnswer(i === 0 ? "陳家帳寫了付米三包，挑夫帳也寫挑了米三包，兩本對得上。" : "挑夫帳寫了挑米三包，和陳家帳對得上。");
    });
  }
  private askWhy() {
    const hint = this.wrongAnswers >= 2 ? "\n提示：再讀一次挑夫帳的最後幾個字。" : "";
    this.show("對帳 2/2", `對，商棧帳少了十月初三那一筆。\n為什麼會少記？${hint}`);
    this.choices(["米還在沙灘上，沒人搬進來", "陳家說謊，根本沒付", "挑夫把米偷走了"], i => {
      if (i === 0) { this.compareDone(); return; }
      this.missAnswer(i === 1 ? "陳家帳和挑夫帳都寫了米三包，兩本對得上，陳家沒有說謊。" : "挑夫帳寫「先放沙灘等潮」，米沒被拿走，只是還沒搬。");
    }, true);
  }
  private missAnswer(why: string) {
    this.wrongAnswers++;
    this.show("再想想", `${why}\n\n不扣任何獎勵。${this.ui("按 E 關掉，再對帳房桌按 E", "點一下畫面關掉，再對帳房桌按「互動」")}重新對一次。`);
  }
  private compareDone() {
    this.award("compared", 20);
    const chen = this.chenMark();
    this.show("阿桂｜原來如此", `商棧帳少了一筆：米還在沙灘上，沒人搬進來，所以沒記到。\n阿桂拍了一下額頭：「那天潮水來得急，米先堆在泥灘，後來大家都忘了！」\n\n趁退潮下泥灘，找出蓋著陳家號記（${MARK_NAMES[chen]}，畫在右邊）的三包米，\n${this.ui("按 E ", "按「互動」")}綁上紅繩，阿土就會來挑。綁錯會驚動泥灘蟹，不扣獎勵。\n漲潮前要爬回木板路。`);
    this.dialog?.add(this.drawMark(this.add.graphics(), 800, 160, chen, 2.4));
  }
  private useDesk() {
    if (this.challenge) { this.show("二樓帳房桌", "計時挑戰中：先擊退後院的貨棧巡弋者，再回商棧門口找阿桂。"); return; }
    if (!this.has("gui")) { this.show("二樓帳房桌", "這是商棧的帳本。先到樓下門口跟阿桂打聲招呼。"); return; }
    if (!this.has("pageGui")) {
      if (this.has("thiefStart")) { this.show("帳房桌", "商棧的帳頁還在叼帳鼠嘴裡！牠跳下樓往藥鋪那邊跑了，快追。"); return; }
      this.award("thiefStart"); this.spawnThief(); this.cameras.main.shake(160, 0.006);
      this.show("帳頁被叼走了！", "你才翻開商棧的帳本，一隻叼帳鼠從帳桌底下竄出，叼走了那一頁！\n牠往樓下跑了。追上牠、打倒牠，把帳頁搶回來。");
      return;
    }
    if (this.pageCount() < 3) { this.show("二樓帳房桌", `帳還沒抄齊，還差：${this.pagesLeft()}。`); return; }
    if (!this.has("compared")) { this.compare(); return; }
    this.show("二樓帳房桌", this.has("settled") ? "帳都對上了，結清票據也開好了。" : `對完帳了。去泥灘找陳家號記（${MARK_NAMES[this.chenMark()]}）的三包米，綁上紅繩（${this.tiedCount()}/3）。`);
  }

  // ---- Story, HUD and notes ----
  protected onReady() {
    if (this.challenge) { this.notify("計時挑戰開始！穿過泥灘和商街，擊退後院的巡弋者，再回商棧門口停錶"); return; }
    if (!this.has("intro")) {
      this.award("intro");
      this.show("鹿港（約 1900）・對不上的帳", `你帶著滬尾學堂的簽收單（單據 2/6）南下。單子背面的號記，指向鹿港的一間商棧：\n書冊的錢，到現在還沒結清。\n港口被沙填淺了，大船停在外海，船工阿水用舢舨把你送到木板路頭。\n往右走，找商棧的阿桂。\n\n地圖各處藏著 5 枚商號木印，找找看。\n年代背景取材自史料；角色、帳本事件、怪物與機關為虛構。\n\n這是單機網頁版：進度會自動儲存在這個瀏覽器，${this.ui("按 Q 開筆記", "點「筆記」")}可以備份存檔。`);
    }
  }
  protected hudText(low: boolean, warning: boolean) {
    const clock = this.challenge ? `   ⏱ ${(this.runMs / 1000).toFixed(1)} 秒` : "";
    const secs = this.tideSecondsLeft(low);
    const tide = warning ? `⚠ ${secs} 秒後漲潮：快離開泥灘，回木板路` : low ? `退潮：泥灘露出來，可以走（剩 ${secs} 秒）` : `漲潮：泥灘淹水，走木板路（${secs} 秒後退潮）`;
    return `鹿港${this.challenge ? "・計時挑戰" : ""}   體力 ${this.hp}/100   金幣 ${this.progress.gold}   木印 ${this.tagCount()}/5   帳頁 ${this.pageCount()}/3${clock}\n${tide}\n${this.objective()}   ｜${this.storageMessage}`;
  }
  protected checkpointAt(grounded: boolean) {
    if (!grounded) return 0;
    const { x, y } = this.hero;
    if (!(y > Y.ground - 50 && y < Y.ground)) return 0;
    if (x > 600 && x < 760) return 660;
    if (x > 1180 && x < 1320) return 1250;
    if (x > 1500 && x < 1600) return 1550;
    if (x > 2280 && x < 2420) return 2330;
    if (x > 2850 && x < 2910) return 2880;
    if (x < 200) return 130;
    return 0;
  }
  protected tagPickedText(n: number, total: number) { return `撿到商號木印 ${n}/${total}（+5 金幣）`; }
  protected tagsDoneText() { return "商號木印全部找齊！額外獲得 30 金幣"; }
  /** A flag from an earlier level's save, read without writing to it. */
  private otherSave(key: string, flag: string) {
    try { return !!JSON.parse(localStorage.getItem(key) || "null")?.flags?.includes?.(flag); }
    catch { return false; }
  }
  protected showNotes() {
    const slips = [
      this.otherSave(ANPING_SAVE_KEY, "huweiCrate") ? "1/6 誤卸書冊箱（安平）" : "1/6 尚未取得（安平）",
      this.otherSave(HUWEI_SAVE_KEY, "signed") ? "2/6 簽收單（滬尾）" : "2/6 尚未取得（滬尾）",
      this.has("settled") ? "3/6 結清票據（鹿港）" : "3/6 尚未取得"
    ].join("・");
    const page = (f: string, name: string) => `${name}${this.has(f) ? "✓" : "—"}`;
    const mark = this.has("pageChen") ? `${MARK_NAMES[this.chenMark()]}（紅繩 ${this.tiedCount()}/3）` : "抄陳家帳時會看到";
    this.show("探索筆記", `目標：${this.objective()}\n帳頁：${page("pageChen", "陳家")}　${page("pageAtu", "挑夫")}　${page("pageGui", "商棧")}\n陳家號記：${mark}\n家書：${this.has("returned") ? "已交給小滿" : this.has("letter") ? "已找到，請交給小滿" : this.has("xiaoman") ? "在商街屋頂上" : "—"}\n商號木印：${this.tagCount()}/5\n單據：${slips}\n評等：故事 ${this.bestRank("rank") ?? "—"}・計時挑戰 ${this.bestRank("challengeRank") ?? "—"}\n\n史料背景：清末前後鹿港港口逐漸淤淺，大船不易靠岸；「郊」是做兩岸貿易的商號同業組織。\n角色、帳本、號記圖樣、怪物與機關皆屬虛構。進度只存在此瀏覽器。`);
  }
  protected objective() {
    if (this.challenge) return this.challengeBossDown ? "計時挑戰：回商棧門口找阿桂停錶" : "計時挑戰：擊退後院的貨棧巡弋者";
    if (!this.has("gui")) return "沿著木板路往右，到商棧找阿桂";
    if (this.pageCount() < 3) return `抄齊三頁帳（${this.pageCount()}/3）：${this.pagesLeft()}`;
    if (!this.has("compared")) return "到商棧二樓帳房桌對帳";
    if (!this.has("sacks")) return this.tide < this.level.tide.lowMs ? `下泥灘，替陳家號記（${MARK_NAMES[this.chenMark()]}）的米包綁紅繩（${this.tiedCount()}/3）` : `等退潮再下泥灘找陳家的米包（${this.tiedCount()}/3）`;
    if (!this.has("boss")) return "把後院的貨棧巡弋者引進淤泥溝，趁牠陷住猛攻";
    if (!this.has("settled")) return "回商棧門口找阿桂結帳";
    if (!this.has("northShip")) return "到後院的北上船班，前往下一站";
    return "鹿港篇完成！可以找木印、家書，或找阿桂挑戰計時";
  }
  protected interact(id: string) {
    if (id.startsWith("sack")) { this.checkSack(Number(id.slice(4))); return; }
    switch (id) {
      case "boatman":
        this.award(id);
        this.show("船工阿水｜送你上岸", "鹿港的港口被沙填淺了，大船進不去，只好用舢舨送你到木板路頭。\n木板路一直走得通。退潮時，木板下的泥灘會露出來，可以下去，\n但腳會陷進泥裡：走得慢、跳得低、不能閃避。漲潮前要爬回木板路。\n\n商棧的阿桂在等滬尾的簽收單。想回滬尾的話，隨時找我。");
        this.dialogButton("搭船回滬尾", 330, 382, () => { this.feel.clear(); this.scene.start("HuweiSolo"); });
        break;
      case "gui":
        if (this.challenge) { if (!this.challengeBossDown) { this.show("還不能停錶", "先擊退後院的貨棧巡弋者，再回來找阿桂停錶。"); break; } this.finishChallenge(); break; }
        if (this.has("settled")) { this.offerChallenge(); break; }
        if (!this.has("gui")) {
          this.award(id); this.progress.checkpoint = 2330; this.save();
          this.show("阿桂｜帳上沒有這筆錢", `滬尾的簽收單？好，書冊箱確實送到了。\n可是這箱書的錢，我帳上一文都沒收到；陳家卻說早就付了。\n\n你幫我去陳家商號和挑夫站各抄一頁帳，\n再到樓上帳房，把我這本也抄下來，三頁對一對就知道了。\n\n檢查點已設在商棧門口。`);
          break;
        }
        if (this.has("boss")) { this.settle(); break; }
        this.show("阿桂", this.pageCount() < 3 ? `帳還沒抄齊，還差：${this.pagesLeft()}。`
          : !this.has("compared") ? "三頁都抄好了？上二樓帳房桌，我們一起對。"
            : !this.has("sacks") ? `等退潮，到木板路下面的泥灘找陳家號記（${MARK_NAMES[this.chenMark()]}）的米包。綁好三包，阿土會來挑。`
              : "後院那個木箱怪擋著門！把它引進淤泥溝，它就動不了。");
        break;
      case "chen":
        if (!this.has("pageChen")) {
          this.award("pageChen", 10);
          this.show("陳掌櫃｜陳家的帳", `我們陳家的帳清清楚楚。你看，這個印就是我家的號記（畫在右邊）。\n\n你把這頁抄了下來：\n${PAGES.chen}\n\n${this.pagesLeft() ? `還差：${this.pagesLeft()}。` : "三頁帳都抄齊了，到商棧二樓帳房桌對帳。"}`);
          this.dialog?.add(this.drawMark(this.add.graphics(), 800, 160, this.chenMark(), 2.4));
          break;
        }
        this.show("陳掌櫃", this.has("settled") ? "帳對上就好。下回米到了，我會叫人當天搬。" : `我家的號記是${MARK_NAMES[this.chenMark()]}。米是付了的，你去問問挑夫就知道。`);
        break;
      case "atu":
        if (!this.has("pageAtu")) {
          this.award("pageAtu", 10);
          this.show("挑夫阿土｜挑夫站的帳", `米？那天潮水來得急，米先放在沙灘上。後來……後來就忘了。\n\n你把挑夫站的這頁抄了下來：\n${PAGES.atu}\n\n${this.pagesLeft() ? `還差：${this.pagesLeft()}。` : "三頁帳都抄齊了，到商棧二樓帳房桌對帳。"}`);
          break;
        }
        this.show("挑夫阿土", this.has("sacks") ? "米都挑進去了！扁擔還熱著呢。" : this.has("compared") ? `找到陳家號記（${MARK_NAMES[this.chenMark()]}）的米包就綁上紅繩，三包到齊我就去挑。` : "帳的事我不太懂，你去問商棧的阿桂吧。");
        break;
      case "herb":
        this.hp = 100;
        if (!this.has(id)) { this.award(id, 10); this.show("藥鋪", "老闆不在，櫃上留了一壺涼茶和一張字條：「請自取，受傷了就來歇歇。」\n\n體力已恢復。之後受傷了，隨時回來。\n藥鋪與字條是遊戲裡的虛構情節。"); }
        else this.show("藥鋪", "喝了一碗涼茶，體力已恢復。小心屋頂上的木偶。");
        break;
      case "xiaoman":
        if (!this.has(id)) { this.award(id); this.show("學徒小滿｜被吹走的信", "我是商棧的學徒小滿。\n我寫給對岸老家阿嬤的信晾在窗邊，被風吹到商街的屋頂上了。\n順路的話，請幫我撿回來。\n\n這封信與人物都是虛構，用來呈現港口居民的日常。"); break; }
        if (this.has("letter") && !this.has("returned")) { this.award("returned", 20); this.show("小滿｜信回來了", "謝謝你！等北上的船開了，我請船工幫我轉寄。\n\n支線完成，獲得 20 金幣。"); break; }
        this.show("學徒小滿", this.has("returned") ? "阿嬤收到信一定很高興。" : "信應該在商街屋頂上，從街口的木台爬上去。");
        break;
      case "letter":
        if (this.has(id)) { this.show("被吹上屋頂的信", "信已經收好了，交給小滿吧。"); break; }
        this.award(id, 10);
        this.show("被吹上屋頂的信｜可選探索", "信上寫著：『阿嬤：鹿港的米市很熱鬧，我在商棧學記帳，過年會寄錢回去。』\n\n這是虛構文本。帶回去交給商街的小滿。");
        break;
      case "desk": this.useDesk(); break;
      case "northShip":
        this.award(id);
        this.show("下一站：大稻埕（約 1910）", "阿水的船要北上大稻埕。\n結清票據背面寫著，這筆錢其實是替大稻埕一家茶行先墊的。\n\n鹿港的任務、木印與金幣都已保存，之後也能搭阿水的船回來。\n\n船班與航程是遊戲情節。");
        this.dialogButton("開船前往大稻埕", 330, 372, () => { this.feel.clear(); this.scene.start("DadaochengSolo"); });
        break;
    }
  }
  private settle() {
    this.award("settled");
    const graded = this.grade("story").text;
    this.award("clear", 50);
    this.show("結清票據｜單據 3/6", `阿桂把三包米記進帳裡，在一張票據上蓋了章：\n「米三包，抵書錢，帳對上了。這張結清票據你帶著。」\n她把票據翻過來：背面寫著，這筆錢其實是替大稻埕一家茶行先墊的。\n\n${graded}\n木印 ${this.tagCount()}/5。再找阿桂可以挑戰計時模式。\n後院有北上的船班，下一站是大稻埕。角色、帳本與怪物都是虛構。`);
    this.dialog?.add(this.drawSlip(this.add.graphics(), 780, 200));
  }
  /** The settlement slip, drawn in code until there is art. */
  private drawSlip(g: Phaser.GameObjects.Graphics, x: number, y: number) {
    g.fillStyle(0xf3e6c4).fillRect(x - 60, y - 70, 110, 140).lineStyle(2, 0x8a6a3a).strokeRect(x - 60, y - 70, 110, 140);
    g.lineStyle(2, 0x6b5638, 0.7);
    for (let i = 0; i < 5; i++) g.lineBetween(x - 48, y - 50 + i * 16, x + 38, y - 50 + i * 16);
    this.drawMark(g, x + 24, y + 30, this.chenMark(), 1.4);
    return g;
  }
  private offerChallenge() {
    const l = RANK_LIMITS.challenge;
    this.show("計時挑戰", `從舢舨重新出發，所有敵人和貨棧巡弋者都會復活。\n擊退後院的巡弋者後，回商棧門口找阿桂停錶。\n任務、木印和金幣都不會被重設。\n\nS：${l.S[0]} 秒內、受傷不超過 ${l.S[1]} 次　A：${l.A[0]} 秒內、受傷不超過 ${l.A[1]} 次\n最佳紀錄：${this.bestRank("challengeRank") ?? "尚無"}`);
    this.dialogButton("開始挑戰", 330, 382, () => { this.feel.clear(); this.scene.restart({ challenge: true }); });
  }
  private finishChallenge() {
    const { rank, text } = this.grade("challenge");
    this.challenge = false;
    this.feel.audio.playLevelUpSound();
    this.show(`挑戰完成：${rank}`, `${text}\n\n${rank === "S" ? "完美！泥灘和商街都難不倒你。" : "再試一次，少受點傷、跑快一點就能升級。"}\n再找阿桂可以重新挑戰。`);
  }
}
