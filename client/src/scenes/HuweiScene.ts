import Phaser from "phaser";
import { SoloLevelScene, soloFont as font, soloShipArt, type SoloLevelConfig, type SoloSpot, type SoloSpotArt } from "../game/soloLevel";
import type { LightZone } from "../game/soloCombat";
import { BEACON_LAMP, HUWEI_BOSS_ART } from "../game/p11Art";

/**
 * 滬尾（1882）: level 2 of the standalone game. The 書冊箱 mis-unloaded at 安平 has to reach the school up the hill.
 * A climbing map (bottom to top): sandbars at the river mouth, the dock, the riverside street, stone steps, the school.
 * New here: reading the tide gauge, lighting three channel lamps, carrying the crate, and two-language crate labels.
 * Shared play (hero, combat, saves, tide, grading) comes from SoloLevelScene.
 */

const ANPING_SAVE_KEY = "penglai-anping-solo-v1";
const sheets: [string, string, number, number][] = [
  ["solo-npc-boatman", "p8/npcs/breakwater_scout_idle.png", 80, 80],
  ["solo-npc-axi", "p8/npcs/tide_researcher_yu_idle.png", 80, 80],
  ["solo-npc-ayue", "p8/npcs/lighthouse_apprentice_idle.png", 80, 80],
  ["solo-npc-healer", "p8/npcs/herbalist_lin_idle.png", 80, 80],
  BEACON_LAMP,
  ["solo-slime", "p8/monsters/mist_slime_idle.png", 64, 48],
  ["solo-puppet", "p8/monsters/mist_puppet_idle.png", 80, 80],
  ["solo-wisp", "p8/monsters/reef_wisp_idle.png", 64, 64],
  ["solo-crab", "p8/monsters/cave_crab_idle.png", 80, 64]
];
const images: [string, string][] = [
  ["huwei-bg", "maps/historical/mist_breakwater_backplate.png"],
  ["solo-floor-dock", "p8/platforms/dock.png"],
  ["solo-floor-wood", "p8/platforms/wood.png"],
  ["huwei-floor-stone", "p8/platforms/stone.png"],
  ["huwei-floor-roof", "p8/platforms/roof.png"],
  ["huwei-gauge", "p8/interactables/tide_gauge.png"],
  ["solo-cargo-crates", "p8/props/cargo_crates.png"],
  ["solo-cargo-chest", "p8/props/anping_cargo_chest.png"],
  ["solo-seal", "p9/items/quest_seal.png"]
];
const npc = (key: string): SoloSpotArt => ({ key, height: 56, feet: 0.95, anim: true });
const chest: SoloSpotArt = { key: "solo-cargo-chest", height: 40, feet: 0.95 };
/** P11 航標燈 at scale 1: frame 0 dark, frame 1 lit (refreshLamps picks the frame). */
const lamp: SoloSpotArt = { key: BEACON_LAMP[0], height: BEACON_LAMP[3], feet: 108 / 112 };
const spotArt: Record<string, SoloSpotArt> = {
  boatman: npc("solo-npc-boatman"), axi: npc("solo-npc-axi"), ayue: npc("solo-npc-ayue"), healer: npc("solo-npc-healer"),
  desk: npc("solo-npc-axi"),
  gauge: { key: "huwei-gauge", height: 64, feet: 0.96 },
  pier: { key: "solo-cargo-crates", height: 46, feet: 0.96 },
  lamp0: lamp, lamp1: lamp, lamp2: lamp,
  southShip: soloShipArt,
  letter: { key: "solo-seal", height: 30, feet: 0.95 },
  bookCrate: chest, crate0: chest, crate1: chest, crate2: chest, crate3: chest
};

/** Floor tops, bottom to top. Every rise on the carrying route is 70 px, inside the carrying jump. */
const Y = { sand: 1000, dock: 900, step1: 830, street: 760, step2: 690, stairs: 620, step3: 550, upper: 480, step4: 410, school: 340 };
/** A spot stands 40 px above the floor top it sits on. */
const on = (floorTop: number) => floorTop - 40;
const PIER = { x: 1140, y: on(Y.dock) };
/** 110 px apart so each label board (100 px) has room; the en line was wider than the old 80 px gap. */
const CRATE_XS = [1700, 1810, 1920, 2030];
const LAMP_NAMES = ["碼頭", "河岸街屋", "坡上石階"];
const spots: SoloSpot[] = [
  { id: "boatman", x: 120, y: on(Y.dock), label: "船工阿水", color: 0x8cdbd0 },
  { id: "axi", x: 700, y: on(Y.dock), label: "測繪生阿汐", color: 0xe7a995 },
  { id: "gauge", x: 860, y: on(Y.dock), label: "河岸潮尺", color: 0xc99b50 },
  { id: "pier", x: 1030, y: on(Y.dock), label: "卸貨點（漲潮時叫船）", color: 0xc99b50 },
  { id: "lamp0", x: 1250, y: on(Y.dock), label: "航標燈・碼頭", color: 0xeac887 },
  { id: "bookCrate", x: PIER.x, y: PIER.y, label: "書冊箱", color: 0x9fb6c9, after: "docked" },
  { id: "healer", x: 1700, y: on(Y.street), label: "藥房助手阿蘭", color: 0xe7a995 },
  { id: "ayue", x: 1960, y: on(Y.street), label: "巡堤員阿岳", color: 0x8cdbd0 },
  { id: "lamp1", x: 2320, y: on(Y.street), label: "航標燈・街屋", color: 0xeac887 },
  { id: "lamp2", x: 760, y: on(Y.upper), label: "航標燈・石階", color: 0xeac887 },
  { id: "letter", x: 680, y: on(Y.upper), label: "被吹落的信", color: 0xc99b50, after: "ayue" },
  ...CRATE_XS.map((x, i): SoloSpot => ({ id: `crate${i}`, x, y: on(Y.school), label: "收件貨箱", color: 0xc99b50, after: "delivered", hideLabel: true })),
  { id: "desk", x: 2180, y: on(Y.school), label: "學堂收件處（阿汐）", color: 0xe7a995, after: "docked" },
  { id: "southShip", x: 2340, y: on(Y.school), label: "南下船班（往碼頭）", color: 0x8cdbd0, after: "signed" }
];
/** Lamp flame positions in the enemies' floor-top units, where a wisp hovers to blow the lamp out. */
const LAMP_LURE = [0, 1, 2].map(i => { const s = spots.find(p => p.id === `lamp${i}`)!; return { x: s.x, y: s.y + 5 }; });
/** Fog over each stretch, thinned by that stretch's lamp. [x, y, width, height] */
const FOG: [number, number, number, number][] = [[560, 760, 940, 180], [1600, 600, 800, 200], [650, 320, 800, 200]];
/** A lamp's own wisp only blows the lamp out while the hero is this close, so it never happens off screen. */
const LURE_RANGE = 700;

/** The waybill: what the right crate says in both languages. Decoys get one line, or the place, wrong. */
const RIGHT_LABEL = { en: "BOOKS · TAMSUI", zh: "書冊・滬尾" };
const DECOYS = [
  { en: "BOOKS · TAMSUI", zh: "茶葉・滬尾", why: "洋文寫 BOOKS（書冊），漢字卻寫茶葉，兩欄對不上。" },
  { en: "TEA · TAMSUI", zh: "書冊・滬尾", why: "漢字寫書冊，洋文卻是 TEA（茶），兩欄對不上。" },
  { en: "BOOKS · ANPING", zh: "書冊・安平", why: "兩欄都寫書冊，但收件地是安平，不是滬尾。" }
];
/** Five pages torn from the crate, each at the centre height of a hero on that floor. */
const PAGES: [number, number][] = [[400, Y.sand - 22], [1720, Y.sand - 22], [2380, Y.street - 22], [1320, Y.stairs - 22], [1000, Y.upper - 22]];
/** Grade limits: [max seconds, max hits] for S and A. First guesses, to tune after a playtest. */
const RANK_LIMITS = { story: { S: [540, 3], A: [900, 8] }, challenge: { S: [120, 1], A: [200, 4] } } as const;

const HUWEI: SoloLevelConfig = {
  sceneKey: "HuweiSolo",
  urlLevel: "huwei",
  saveKey: "penglai-huwei-solo-v1",
  width: 2400,
  height: 1100,
  startCheckpoint: 150,
  checkpoints: { 150: "渡船頭", 800: "河岸碼頭", 1950: "河岸街屋", 1400: "石階中段", 2100: "坡上學堂" },
  checkpointY: { 150: Y.dock - 60, 800: Y.dock - 60, 1950: Y.street - 60, 1400: Y.stairs - 60, 2100: Y.school - 60 },
  checkpointOrder: [150, 800, 1950, 1400, 2100],
  sheets,
  images,
  bosses: [HUWEI_BOSS_ART],
  spots,
  spotArt,
  tags: PAGES,
  tide: { period: 36000, lowMs: 24000, lowY: 1040, highY: 960 },
  rankLimits: RANK_LIMITS,
  keyHint: "A/D 移動 · W/空白 跳躍 · E 互動／扛放箱子 · K 攻擊 · J 技能 · L/Shift 閃避 · Q 筆記 · R 回檢查點 · M 靜音"
};

export class HuweiScene extends SoloLevelScene {
  private carrying = false;
  private carryArt?: Phaser.GameObjects.Graphics;
  /** The tide clock under the HUD: a bar split into the low and high part of one cycle, with a moving marker. */
  private tideBar?: Phaser.GameObjects.Graphics;
  private tideBarText: Phaser.GameObjects.Text[] = [];
  private lastGround = { x: 0, y: 0 };
  private lampGlow: Phaser.GameObjects.Graphics[] = [];
  private fog: Phaser.GameObjects.Rectangle[] = [];
  private labelBoards?: Phaser.GameObjects.Container;
  private openedCrates = new Set<number>();
  private challengeBossDown = false;
  private wrongReads = 0;
  private wasLow = true;
  private numKeys!: Phaser.Input.Keyboard.Key[];
  /** The dialog whose numbered buttons 1–3 answer, and what they do. */
  private choiceDialog?: Phaser.GameObjects.Container;
  private choicePick?: (i: number) => void;
  private choiceCount = 0;
  constructor() { super(HUWEI); }

  init(data?: { challenge?: boolean }) {
    super.init(data);
    this.carrying = false; this.carryArt = undefined; this.labelBoards = undefined;
    this.tideBar = undefined; this.tideBarText = [];
    this.lampGlow = []; this.fog = [];
    this.openedCrates.clear();
    this.challengeBossDown = false; this.wrongReads = 0; this.wasLow = true;
    this.choiceDialog = undefined; this.choicePick = undefined;
  }

  create() {
    super.create();
    this.numKeys = Object.values(this.input.keyboard!.addKeys("ONE,TWO,THREE") as Record<string, Phaser.Input.Keyboard.Key>);
    this.lastGround = { x: this.hero.x, y: this.spawnY() + 40 };
    this.carryArt = this.add.graphics().setDepth(9).setVisible(false);
    this.drawCrate(this.carryArt, 0, 0);
    this.tideBar = this.add.graphics().setScrollFactor(0).setDepth(30);
    const label = (text: string, color: string) => this.add.text(0, 0, text, { fontFamily: font, fontSize: "13px", color }).setOrigin(0.5).setScrollFactor(0).setDepth(31);
    this.tideBarText = [label("水低・沙洲露出", "#3a2a12"), label("水高・船能靠岸", "#ffffff")];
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
    if ((this.hero.body as Phaser.Physics.Arcade.Body).blocked.down) this.lastGround = { x: this.hero.x, y: this.hero.y };
    this.carryArt?.setVisible(this.carrying).setPosition(this.heroArt.x, this.heroArt.y - 44);
    this.drawTideBar();
    this.fog.forEach((f, i) => f.setAlpha(Phaser.Math.Linear(f.alpha, this.has(`lamp${i}`) ? 0.05 : 0.32, Math.min(delta / 500, 1))));
    this.lampGlow.forEach(g => g.setAlpha(0.75 + Math.sin(time / 260) * 0.2));
    const low = this.tide < this.level.tide.lowMs;
    if (!this.dialog && this.wasLow && !low && this.has("gauge") && this.lampsReady() && !this.has("called")) this.notify("漲潮了！現在可以到碼頭卸貨點叫船");
    this.wasLow = low;
  }

  // ---- Map ----
  protected buildWorld() {
    if (this.art("huwei-bg")) {
      // 720 px tall covers the 540 px view plus 30% of the camera's 560 px climb; 1280 px covers 17% of its 1440 px pan.
      this.add.image(0, 0, "huwei-bg").setOrigin(0).setDisplaySize(1280, 720).setScrollFactor(0.17, 0.3).setDepth(-20);
      this.add.rectangle(0, 0, 960, 540, 0x102a2e, 0.3).setOrigin(0).setScrollFactor(0).setDepth(-19);
    }
    // Hillside behind the upper floors, and the river at the bottom.
    this.add.graphics().setDepth(-10).fillStyle(0x24382f, 0.55)
      .fillPoints([new Phaser.Geom.Point(560, 1100), new Phaser.Geom.Point(1200, 600), new Phaser.Geom.Point(1500, 330), new Phaser.Geom.Point(2400, 290), new Phaser.Geom.Point(2400, 1100)], true);
    this.add.rectangle(1200, 1050, 2400, 100, 0x205b66, 0.6).setDepth(-9);
    this.facade(1640, 1820, Y.street, 110, 0xd8d0bd, "河岸醫館");
    this.facade(2140, 2400, Y.school, 130, 0x9a4a3a, "新學學堂");
    // Shown as a fading banner (it used to be painted on the map, under the HUD).
    this.showTitle("滬尾・河口的書冊箱");
    this.add.text(32, 690, "1882 年｜河港、學堂與醫館", { fontFamily: font, fontSize: "18px", color: "#bad6cd", stroke: "#102a2e", strokeThickness: 4 });
    const sand = "huwei-sand"; // No sand tile yet: a plain brown strip.
    this.floor(0, 260, Y.dock, "solo-floor-dock");
    this.floor(260, 560, Y.sand, sand); this.floor(1500, 1900, Y.sand, sand);
    this.floor(560, 1500, Y.dock, "solo-floor-dock");
    this.floor(1480, 1620, Y.step1, "solo-floor-wood");
    this.floor(1600, 2400, Y.street, "huwei-floor-roof");
    this.floor(2200, 2340, Y.step2, "solo-floor-wood");
    this.floor(1250, 2250, Y.stairs, "huwei-floor-stone");
    this.floor(1150, 1290, Y.step3, "solo-floor-wood");
    this.floor(650, 1450, Y.upper, "huwei-floor-stone");
    this.floor(1430, 1570, Y.step4, "solo-floor-wood");
    this.floor(1550, 2400, Y.school, "huwei-floor-stone");
    this.createWater();
    const sign = (x: number, y: number, text: string) => this.add.text(x, y, text, { fontFamily: font, fontSize: "16px", color: "#ffe6a8", backgroundColor: "#16332e" });
    sign(290, 930, "退潮露出沙洲：漲潮前回到岸上");
    sign(1490, 790, "↑ 木台通往河岸街屋");
    sign(2050, 650, "↑ 石階往上");
    sign(1180, 510, "↑ 再往上");
    sign(1580, 300, "坡上學堂 →");
    // Fog over each stretch; its lamp thins it (update fades the alpha).
    this.fog = FOG.map(([x, y, w, h], i) => this.add.rectangle(x, y, w, h, 0xcfe3ea, this.has(`lamp${i}`) ? 0.05 : 0.32).setOrigin(0).setDepth(9));
  }
  /** A building front drawn in code until there is art: wall, roof and a sign. */
  private facade(left: number, right: number, floorTop: number, height: number, color: number, name: string) {
    const g = this.add.graphics().setDepth(-6);
    g.fillStyle(color, 0.9).fillRect(left, floorTop - height, right - left, height);
    g.fillStyle(0x3d2f2a, 0.95).fillTriangle(left - 14, floorTop - height, right + 14, floorTop - height, (left + right) / 2, floorTop - height - 40);
    g.fillStyle(0x203b3c, 0.8);
    for (let x = left + 24; x < right - 30; x += 60) g.fillRect(x, floorTop - height + 26, 26, 36);
    this.add.text((left + right) / 2, floorTop - height - 12, name, { fontFamily: font, fontSize: "16px", color: "#fff0cc", backgroundColor: "#3d2f2a" }).setOrigin(0.5, 1).setDepth(-5);
  }
  protected placeProps() {
    // Saves from before the lock: three lamps lit right now count as set for good.
    if (!this.challenge && this.litCount() === 3) this.award("lampsAll");
    for (let i = 0; i < 3; i++) {
      const s = LAMP_LURE[i];
      this.lampGlow[i] = this.add.graphics().setPosition(s.x, s.y - 25).setDepth(6).setBlendMode(Phaser.BlendModes.ADD);
      this.lampGlow[i].fillStyle(0xffd98a, 0.16).fillCircle(0, 0, 85).fillStyle(0xffe9b0, 0.25).fillCircle(0, 0, 40);
    }
    this.refreshLamps();
    const crate = this.crateAt();
    if (crate) this.moveSpot("bookCrate", crate.x, crate.y);
    if (this.has("delivered")) this.drawLabelBoards();
  }

  // ---- Enemies ----
  protected spawnFoes() {
    for (const [x, minX, maxX] of [[400, 290, 550], [1700, 1540, 1880]]) {
      const body = this.art("solo-crab")
        ? this.add.sprite(x, Y.sand, "solo-crab").setOrigin(0.5, 0.92).setScale(0.7).play("solo-crab-idle")
        : this.add.rectangle(x, Y.sand, 40, 26, 0xc77a52).setStrokeStyle(2, 0xf0a878);
      this.foes.add({ kind: "crab", name: "沙洲寄居蟹", body, hp: 5, minX, maxX, floorY: Y.sand, lowTideOnly: true });
    }
    for (const [x, minX, maxX, floorY] of [[1400, 1320, 1480, Y.dock], [1800, 1650, 1900, Y.street]]) {
      const body = this.art("solo-slime")
        ? this.add.sprite(x, floorY, "solo-slime").setOrigin(0.5, 0.92).setScale(0.7).play("solo-slime-idle")
        : this.add.rectangle(x, floorY, 30, 22, 0x8fc9c4).setStrokeStyle(2, 0xd6f3ef);
      this.foes.add({ kind: "slime", name: "河霧凝膠", body, hp: 5, minX, maxX, floorY });
    }
    // Puppets sit high on the steps, so a hero carrying the crate has to put it down or go round.
    for (const [x, minX, maxX, floorY] of [[1700, 1500, 1850, Y.stairs], [1100, 950, 1200, Y.upper]]) {
      const body = this.art("solo-puppet")
        ? this.add.sprite(x, floorY, "solo-puppet").setOrigin(0.5, 0.95).setScale(0.62).play("solo-puppet-idle")
        : this.add.rectangle(x, floorY, 26, 46, 0xa58a6c).setStrokeStyle(2, 0xd8c3a0);
      this.foes.add({ kind: "puppet", name: "霧化木偶", body, hp: 5, minX, maxX, floorY });
    }
    // Each upper lamp has a wisp that blows it out once lit, unless the hero deals with it.
    // Each lamp wisp stays gone once beaten (saved), so reloading the page doesn't bring it back.
    if (this.challenge || !this.has("wisp1")) this.spawnWisp(2250, Y.street - 80, 2050, 2390, 1);
    if (this.challenge || !this.has("wisp2")) this.spawnWisp(850, Y.upper - 80, 650, 1150, 2);
    if ((this.has("called") && !this.has("boss")) || this.challenge) this.spawnBoss();
  }
  private spawnWisp(x: number, y: number, minX: number, maxX: number, lampIndex: number, summoned = false) {
    const body = this.art("solo-wisp")
      ? this.add.sprite(x, y, "solo-wisp").setOrigin(0.5, 0.8).setScale(0.7).play("solo-wisp-idle")
      : this.add.rectangle(x, y, 26, 26, 0xffe9a0, 0.8).setStrokeStyle(2, 0xfff6d0);
    this.foes.add({ kind: "wisp", name: "霧燈鬼火", body, hp: 3, minX, maxX, floorY: y, minY: y - 60, maxY: y + 80,
      lure: () => this.lureTo(lampIndex, summoned),
      onLure: () => this.unlight(lampIndex),
      onDefeat: () => { if (!summoned && !this.challenge) this.award(`wisp${lampIndex}`); } });
  }
  /**
   * Where a wisp heads to blow a lamp out, or undefined to leave it alone.
   * The boss's wisps always go for the dock lamp (that is the fight). A lamp's own wisp gives up once all three lamps
   * have been lit together, and only tries while the hero is close enough to see it and stop it.
   */
  private lureTo(i: number, summoned: boolean) {
    if (!this.has(`lamp${i}`)) return undefined;
    const lamp = LAMP_LURE[i];
    if (summoned) return lamp;
    if (this.has("lampsAll") || this.challenge) return undefined;
    return Math.abs(this.hero.x - lamp.x) < LURE_RANGE && Math.abs(this.hero.y - lamp.y) < LURE_RANGE ? lamp : undefined;
  }
  private spawnBoss() {
    const art = this.bossArt(HUWEI_BOSS_ART, 1400, Y.dock);
    const body = art?.body ?? this.add.rectangle(1400, Y.dock, 64, 60, 0x5fb8a6).setStrokeStyle(3, 0xc6fff0);
    const name = "河口潮眼守衛";
    this.foes.add({ kind: "guardian", name, body, hp: 29, minX: 1000, maxX: 1480, floorY: Y.dock, ...art?.fit,
      lights: (): LightZone[] => this.has("lamp0") ? [{ minX: LAMP_LURE[0].x - 60, maxX: LAMP_LURE[0].x + 60 }] : [],
      engageNotice: `${name}：頭上「!」會連發三顆霧球，揮刀斬斷或跳過；腳下冒白霧就要瞬移到另一頭`,
      moves: {
        far: ["mistVolley"], near: ["mistBlink", "mistVolley"],
        // The dock's own fog (thinned only by the dock lamp) covers the whole arena.
        dimZones: (): LightZone[] => this.has("lamp0") ? [] : [{ minX: FOG[0][0], maxX: FOG[0][0] + FOG[0][2] }],
        dimNotice: `碼頭燈熄了，暗霧裡打${name}只有一半傷害！先把碼頭的燈點亮`
      },
      summonNotice: "河口潮眼守衛召來霧燈鬼火，牠們要去吹熄碼頭的航標燈！",
      onSummon: () => { this.spawnWisp(1100, Y.dock - 80, 1000, 1480, 0, true); this.spawnWisp(1450, Y.dock - 80, 1000, 1480, 0, true); },
      onDefeat: () => {
        if (this.challenge) { this.challengeBossDown = true; this.notify("守衛倒下了！快爬到坡上學堂收件處停錶"); return; }
        this.award("boss", 40);
        this.time.delayedCall(450, () => {
          this.award("docked");
          this.show("船靠岸了", `守衛一散，大水把船推進河口，靠上了碼頭。\n船工把書冊箱卸在卸貨點旁。\n\n扛起書冊箱，爬上石階送到坡上學堂收件處。\n扛著箱子走得慢、跳得低、不能攻擊；遇到敵人先${this.ui("按 E ", "按「互動」")}放下。\n被打到或閃避，箱子也會掉在地上。`);
        });
      } });
  }

  // ---- Lamps ----
  private litCount() { return [0, 1, 2].filter(i => this.has(`lamp${i}`)).length; }
  /** All three lamps have been lit together at least once: the ship can be called even if the boss's wisps blow one out later. */
  private lampsReady() { return this.has("lampsAll") || this.litCount() === 3; }
  private refreshLamps() {
    for (let i = 0; i < 3; i++) {
      const lit = this.has(`lamp${i}`);
      this.lampGlow[i]?.setVisible(lit);
      const m = this.markers.get(`lamp${i}`);
      if (m instanceof Phaser.GameObjects.Sprite) m.setFrame(lit ? 1 : 0);
    }
  }
  private unlight(i: number) {
    if (!this.has(`lamp${i}`)) return;
    this.progress.flags = this.progress.flags.filter(f => f !== `lamp${i}`);
    this.save(); this.updateLabels(); this.refreshLamps();
    this.cameras.main.flash(120, 30, 40, 50);
    this.notify(`${LAMP_NAMES[i]}的航標燈被鬼火吹熄了！打倒鬼火再點一次`);
  }
  private lightLamp(i: number) {
    if (!this.has("axi")) { this.show("熄掉的航標燈", "燈芯被河霧打濕了。先到碼頭找收件人阿汐問問情況。"); return; }
    if (this.has(`lamp${i}`)) { this.show("航標燈", "燈火正亮著，這一段的河霧淡多了。"); return; }
    this.award(`lamp${i}`, 10); this.refreshLamps();
    this.feel.audio.playVolumePreview();
    const n = this.litCount();
    if (n === 3) {
      this.award("lampsAll");
      this.notify(this.has("gauge") ? "三盞燈都亮了，燈火穩住了！等漲潮到碼頭卸貨點叫船" : "三盞燈都亮了，燈火穩住了！回碼頭抄潮尺");
    }
    else this.notify(`航標燈亮了（${n}/3）。小心鬼火來吹燈`);
  }

  // ---- Carrying the crate ----
  protected moveScale() { return this.carrying ? 0.65 : 1; }
  protected jumpScale() { return this.carrying ? 0.8 : 1; }
  protected canAttack() { return !this.carrying; }
  protected onBlockedAttack() { this.notify(this.ui("扛著箱子不能攻擊：按 E 先放下", "扛著箱子不能攻擊：按「互動」先放下")); }
  protected onDodge() { if (this.carrying) this.dropCrate("閃避時把書冊箱放下了"); }
  protected onHurt() { if (this.carrying) this.dropCrate("被打到了，書冊箱掉在地上"); }
  protected interactIdle() { if (this.carrying) this.dropCrate(); }
  /** Once the boat is called, the pier is just where the cargo lands. */
  protected spotLabel(s: SoloSpot) { return s.id === "pier" && this.has("called") ? "卸貨點" : s.label; }
  protected shown(s: SoloSpot) {
    if (s.id === "bookCrate" && (this.carrying || this.has("delivered"))) return false;
    if (s.id === "axi" && this.has("docked")) return false;
    return super.shown(s);
  }
  protected respawn(reason?: string) {
    const carried = this.carrying;
    super.respawn(reason);
    if (!carried) return;
    // Kinder than sending the crate back down: it is fished out and set beside the hero.
    this.carrying = false;
    this.placeCrate(this.spawnX() + 40, this.spawnY() + 20);
    this.notify("書冊箱也被撈回來了，就放在你旁邊");
  }
  /** Where the crate lies, saved as a flag `crate@x,y`; undefined means at the pier. */
  private crateAt() {
    const f = this.progress.flags.find(v => v.startsWith("crate@"));
    if (!f) return undefined;
    const [x, y] = f.slice(6).split(",").map(Number);
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : undefined;
  }
  private placeCrate(x: number, y: number) {
    this.progress.flags = this.progress.flags.filter(v => !v.startsWith("crate@"));
    this.progress.flags.push(`crate@${Math.round(x)},${Math.round(y)}`);
    this.save();
    this.moveSpot("bookCrate", x, y);
    this.updateLabels();
  }
  private moveSpot(id: string, x: number, y: number) {
    const s = this.level.spots.find(p => p.id === id)!;
    s.x = x; s.y = y;
    const m = this.markers.get(id);
    if (m instanceof Phaser.GameObjects.Sprite) m.setPosition(x, y + 40);
    else m?.setPosition(x, y);
    if (m) this.labels.get(id)?.setPosition(x, Math.min(y - 43, m.getTopCenter().y! - 14));
  }
  private pickUpCrate() {
    this.carrying = true; this.updateLabels();
    this.notify(this.ui("扛起書冊箱：走得慢、跳得低、不能攻擊。按 E 放下", "扛起書冊箱：走得慢、跳得低、不能攻擊。按「互動」放下"));
  }
  private dropCrate(why?: string) {
    this.carrying = false;
    // Set it down where the hero last stood on a floor, so it never hangs in the air.
    this.placeCrate(this.lastGround.x, this.lastGround.y - 20);
    if (why) this.notify(why);
  }
  private drawCrate(g: Phaser.GameObjects.Graphics, cx: number, cy: number) {
    g.fillStyle(0x8a6239).fillRect(cx - 18, cy - 14, 36, 28).lineStyle(2, 0x4a3420).strokeRect(cx - 18, cy - 14, 36, 28);
    g.fillStyle(0xf0dfb4).fillRect(cx - 13, cy - 9, 26, 7).fillRect(cx - 13, cy + 1, 26, 7);
    g.lineStyle(1, 0x4a3420).lineBetween(cx - 10, cy - 5, cx + 10, cy - 5).lineBetween(cx - 10, cy + 5, cx + 10, cy + 5);
  }

  // ---- Two-language labels ----
  /** The slot of the right crate for this save, picked once at random. */
  private rightCrate() {
    const found = this.progress.flags.find(f => /^label[0-3]$/.test(f));
    if (found) return Number(found.slice(5));
    const pick = Phaser.Math.Between(0, 3);
    this.award(`label${pick}`);
    return pick;
  }
  private labelOf(i: number) {
    const right = this.rightCrate();
    if (i === right) return { ...RIGHT_LABEL, why: "" };
    return DECOYS[(i - right + 4) % 4 - 1];
  }
  private drawLabelBoards() {
    this.labelBoards?.destroy(true);
    this.labelBoards = this.add.container(0, 0).setDepth(6);
    CRATE_XS.forEach((x, i) => {
      const { en, zh } = this.labelOf(i);
      const top = on(Y.school) - 34;
      const board = this.add.rectangle(x, top, 100, 34, 0xf0dfb4).setStrokeStyle(2, 0x5a4630);
      const t1 = this.add.text(x, top - 8, en, { fontFamily: font, fontSize: "11px", color: "#2c3a5a" }).setOrigin(0.5);
      const t2 = this.add.text(x, top + 8, zh, { fontFamily: font, fontSize: "12px", color: "#5a2a1a" }).setOrigin(0.5);
      this.labelBoards!.add([board, t1, t2]);
    });
  }
  private checkCrate(i: number) {
    if (this.has("matched")) { this.show("貨箱已核對", "書冊箱已經交給學堂了。"); return; }
    if (this.openedCrates.has(i)) { this.notify(`看過這箱了。${this.ui("按 Q ", "點「筆記」")}再對照一次貨單`); return; }
    const label = this.labelOf(i);
    if (label.why) {
      this.openedCrates.add(i);
      const x = CRATE_XS[i];
      const body = this.art("solo-slime")
        ? this.add.sprite(x, Y.school, "solo-slime").setOrigin(0.5, 0.92).setScale(0.7).play("solo-slime-idle")
        : this.add.rectangle(x, Y.school, 30, 22, 0x8fc9c4).setStrokeStyle(2, 0xd6f3ef);
      this.foes.add({ kind: "slime", name: "河霧凝膠", body, hp: 4, minX: x - 90, maxX: x + 90, floorY: Y.school });
      this.cameras.main.shake(120, 0.005);
      this.notify(`不是這箱：${label.why}箱縫鑽出一團河霧凝膠（不扣獎勵）`);
      return;
    }
    this.award("matched", 30);
    this.sign();
  }
  private sign() {
    this.award("signed");
    const graded = this.grade("story").text;
    this.award("clear", 50);
    this.show("簽收完成｜單據 2/6", `阿汐在簽收單上簽了名：「藥品書冊箱，滬尾學堂收訖。」\n翻到背面，蓋著一枚鹿港郊商的號記：\n這批書冊是鹿港的商行先墊錢買的，貨款還沒結清。\n\n${graded}\n書頁 ${this.tagCount()}/5。再到收件處可以挑戰計時模式。\n學堂旁有南下的船班，下一站是鹿港。`);
    this.dialog?.add(this.drawSlip(this.add.graphics(), 780, 200));
    this.dialog?.add(this.add.text(806, 230, "鹿港郊", { fontFamily: font, fontSize: "14px", color: "#ffffff" }).setOrigin(0.5));
  }
  /** The signed receipt, drawn in code until there is art. */
  private drawSlip(g: Phaser.GameObjects.Graphics, x: number, y: number) {
    g.fillStyle(0xf3e6c4).fillRect(x - 60, y - 70, 110, 140).lineStyle(2, 0x8a6a3a).strokeRect(x - 60, y - 70, 110, 140);
    g.lineStyle(2, 0x6b5638, 0.7);
    for (let i = 0; i < 5; i++) g.lineBetween(x - 48, y - 50 + i * 16, x + 38, y - 50 + i * 16);
    g.fillStyle(0xb8342a, 0.9).fillRect(x + 6, y + 14, 40, 34);
    return g;
  }

  // ---- Tide gauge ----
  /** Answer buttons; 1–3 on the keyboard pick them too. F is left alone so it never picks by accident. */
  private choices(options: string[], pick: (i: number) => void, y = 380) {
    this.choiceDialog = this.dialog; this.choicePick = pick; this.choiceCount = options.length;
    const width = 760 / options.length;
    options.forEach((o, i) => {
      const b = this.add.text(100 + i * width, y, `${this.ui(`${i + 1}. `, "")}${o}`, { fontFamily: font, fontSize: "21px", color: "#f2d5a0", backgroundColor: "#35524c", padding: { x: 14, y: 10 } }).setInteractive({ useHandCursor: true });
      b.on("pointerdown", () => pick(i));
      this.addToDialog(b);
    });
  }
  private drawGauges(levels: number[]) {
    const g = this.add.graphics();
    const parts: Phaser.GameObjects.GameObject[] = [g];
    levels.forEach((lv, i) => {
      const x = 610 + i * 95;
      const base = 340;
      g.fillStyle(0xe8dcc0).fillRect(x, base - 140, 28, 140).lineStyle(2, 0x5a4630).strokeRect(x, base - 140, 28, 140);
      for (let k = 1; k < 7; k++) g.lineStyle(1, 0x5a4630).lineBetween(x, base - k * 20, x + 10, base - k * 20);
      g.fillStyle(0x4076bc, 0.85).fillRect(x + 1, base - lv * 20, 26, lv * 20);
      parts.push(this.add.text(x + 14, base - 162, `${lv} 尺`, { fontFamily: font, fontSize: "16px", color: "#fff0cc" }).setOrigin(0.5));
      parts.push(this.add.text(x + 14, base + 14, `${i * 5} 秒`, { fontFamily: font, fontSize: "15px", color: "#bad6cd" }).setOrigin(0.5));
    });
    g.lineStyle(2, 0xffc06a, 0.9).lineBetween(598, 340 - 120, 838, 340 - 120);
    parts.push(this.add.text(842, 340 - 120, "高潮 6 尺", { fontFamily: font, fontSize: "14px", color: "#ffc06a" }).setOrigin(0, 0.5));
    this.dialog?.add(parts);
  }
  private readGauge() {
    if (!this.has("axi")) { this.show("河岸潮尺", "潮尺上刻著水位。先找旁邊的測繪生阿汐，問問要抄什麼。"); return; }
    if (!this.has("tideIntro")) { this.explainTide(); return; }
    if (this.has("gauge")) { this.show("河岸潮尺", `你已經抄好潮尺了，不用再抄。\n左上角的潮水條：白色記號走到藍色「水高」那段，就是漲潮。\n漲潮時走到右邊的「卸貨點」按 E 叫船。`); return; }
    const rising = Phaser.Math.Between(0, 1) === 1;
    const start = rising ? Phaser.Math.Between(1, 3) : Phaser.Math.Between(4, 6);
    const levels = [0, 1, 2].map(i => start + (rising ? i : -i));
    const hint = this.wrongReads >= 2 ? "\n提示：三次的水線越來越高，就是在漲。" : "";
    this.show("抄潮尺 1/2", `阿汐每 5 秒記一次刻度，記了三次。\n\n水位現在正在漲，還是在退？${this.ui("（按 1 或 2 作答）", "（點下面的答案）")}${hint}`);
    this.drawGauges(levels);
    this.choices(["正在漲", "正在退"], i => {
      if ((i === 0) !== rising) { this.missRead(); return; }
      if (rising) this.askHighTide(levels);
      else this.askFalling(levels);
    });
  }
  /** One plain page on what the tide is, shown once before the gauge question. */
  private explainTide() {
    this.show("潮水是什麼？", `海水每天會一漲一退。在這一關，大約 36 秒輪一次：\n・潮水低（退潮）：河口變淺，沙洲露出來，可以走下去撿東西；但船開不進碼頭。\n・潮水高（漲潮）：水變深，船才開得進碼頭；但沙洲會被水淹掉。\n\n左上角的「潮水條」會告訴你現在水高還是水低，還要等幾秒。\n抄潮尺，就是學會看水正在漲還是在退。`);
    this.dialogButton("看潮尺", 330, 382, () => { this.award("tideIntro"); this.readGauge(); });
  }
  private askHighTide(levels: number[]) {
    const answer = (6 - levels[2]) * 5;
    const hint = this.wrongReads >= 2 ? "\n提示：每 5 秒漲 1 尺，數數離 6 尺還差幾格。" : "";
    this.show("抄潮尺 2/2", `對，水在漲，每 5 秒漲 1 尺。\n照這個速度，從最後一次記錄算起，\n再過大約幾秒會漲到高潮（6 尺）？${hint}`);
    this.drawGauges(levels);
    const options = [5, 10, 15];
    this.choices(options.map(s => `${s} 秒`), i => { if (options[i] === answer) this.readDone(); else this.missRead(); });
  }
  private askFalling(levels: number[]) {
    this.show("抄潮尺 2/2", "對，水在退。\n照這樣下去，現在叫船，船靠得了碼頭嗎？");
    this.drawGauges(levels);
    this.choices(["靠得了", "靠不了，要等下一次漲潮"], i => { if (i === 1) this.readDone(); else this.missRead(); });
  }
  private missRead() {
    this.wrongReads++;
    this.show("判斷錯了", `再看一次潮尺就好，不扣任何獎勵。\n${this.ui("按 E 關掉，再對潮尺按 E", "點一下畫面關掉，再對潮尺按「互動」")}會換一組新的記錄。`);
  }
  private readDone() {
    this.award("gauge", 20);
    this.show("阿汐｜潮水看懂了", `你看懂潮尺了！船要等高潮才靠得了碼頭。\n可是河霧太濃，三盞航標燈都熄了：碼頭這盞、河岸街屋那盞、坡上石階那盞。\n燈不亮，船看不到碼頭在哪裡。\n\n${this.lampsReady() ? "三盞燈你已經點亮了！等漲潮，到右邊的卸貨點叫船。" : `先把三盞燈點亮，再等漲潮到卸貨點叫船。\n（已點亮 ${this.litCount()}/3）`}`);
  }

  // ---- Story, HUD and notes ----
  protected onReady() {
    if (this.challenge) { this.notify("計時挑戰開始！擊退碼頭的守衛，再爬上坡到學堂收件處停錶"); return; }
    if (!this.has("intro")) {
      this.award("intro");
      this.show("滬尾（1882）・河口的書冊箱", `你帶著安平誤卸的藥品書冊箱北上，船卻停在河口外：\n退潮露出沙洲，船靠不了碼頭。\n先下船沿著碼頭，找坡上學堂的收件人阿汐。\n\n這一關要往上爬：沙洲、碼頭、河岸街屋、石階，最上面是學堂。\n地圖各處散落著 5 張書頁，找找看。\n年代背景取材自史料；角色、貨單事件、河霧怪物與機關為虛構。\n\n這是單機網頁版：進度會自動儲存在這個瀏覽器，${this.ui("按 Q 開筆記", "點「筆記」")}可以備份存檔。`);
    }
  }
  protected hudText(low: boolean, warning: boolean) {
    const clock = this.challenge ? `   ⏱ ${(this.runMs / 1000).toFixed(1)} 秒` : "";
    const secs = this.tideSecondsLeft(low);
    const tide = warning ? `⚠ ${secs} 秒後漲潮，沙洲會被淹掉` : low ? `潮水低：沙洲露出（${secs} 秒後漲潮）` : `潮水高：船能靠岸（${secs} 秒後退潮）`;
    return `滬尾${this.challenge ? "・計時挑戰" : ""}   體力 ${this.hp}/100   金幣 ${this.progress.gold}   書頁 ${this.tagCount()}/5   燈 ${this.litCount()}/3${clock}\n${tide}\n${this.objective()}   ｜${this.storageMessage}`;
  }
  protected tideWarning(warning: boolean) {
    if (warning && this.hero.y > Y.sand - 60) this.notify("即將漲潮！離開沙洲，回到碼頭");
  }
  protected checkpointAt(grounded: boolean) {
    if (!grounded) return 0;
    const { x, y } = this.hero;
    const onFloor = (top: number) => y > top - 50 && y < top;
    if (onFloor(Y.school) && x > 1600 && x < 2250) return 2100;
    if (onFloor(Y.stairs) && x > 1300 && x < 1650) return 1400;
    if (onFloor(Y.street) && x > 1800 && x < 2150) return 1950;
    if (onFloor(Y.dock) && x > 650 && x < 1000) return 800;
    return 0;
  }
  protected tagPickedText(n: number, total: number) { return `撿到散落的書頁 ${n}/${total}（+5 金幣）`; }
  protected tagsDoneText() { return "散落的書頁全部找齊！額外獲得 30 金幣"; }
  /** 單據 1/6 was earned in 安平; read its save without writing to it. */
  private anpingSlip() {
    try { return !!JSON.parse(localStorage.getItem(ANPING_SAVE_KEY) || "null")?.flags?.includes?.("huweiCrate"); }
    catch { return false; }
  }
  protected showNotes() {
    const slips = [this.anpingSlip() ? "1/6 誤卸書冊箱（安平）" : "1/6 尚未取得（安平）", this.has("signed") ? "2/6 簽收單（滬尾）" : "2/6 尚未取得"].join("・");
    this.show("探索筆記", `目標：${this.objective()}\n貨單：書冊箱的收件條寫著「${RIGHT_LABEL.en}」和「${RIGHT_LABEL.zh}」\n航標燈：${this.litCount()}/3　潮尺：${this.has("gauge") ? "已抄好" : "尚未抄"}\n家書：${this.has("returned") ? "已交給阿岳" : this.has("letter") ? "已找到，請交給阿岳" : this.has("ayue") ? "在坡上石階的航標燈附近" : "—"}\n散落的書頁：${this.tagCount()}/5\n單據：${slips}\n評等：故事 ${this.bestRank("rank") ?? "—"}・計時挑戰 ${this.bestRank("challengeRank") ?? "—"}\n\n史料背景：滬尾開港與河港航行、1880 年前後的西式醫館與 1882 年的新式學堂。\n角色、書冊箱、河霧與怪物皆屬虛構。進度只存在此瀏覽器。`);
  }
  protected objective() {
    if (this.challenge) return this.challengeBossDown ? "計時挑戰：爬到坡上學堂收件處停錶" : "計時挑戰：擊退碼頭上的河口潮眼守衛";
    if (!this.has("axi")) return "沿著碼頭往右，找收件人阿汐";
    if (!this.has("gauge")) return "到阿汐旁的潮尺抄刻度，看水正在漲還是退";
    const lit = this.litCount();
    if (!this.lampsReady()) return `點亮三盞航標燈（${lit}/3）：碼頭、河岸街屋、坡上石階`;
    if (!this.has("called")) return this.tide < this.level.tide.lowMs ? "等潮水條走到藍色「水高」，再到碼頭卸貨點按 E 叫船" : "漲潮了！到碼頭卸貨點（潮尺右邊）按 E 叫船";
    if (!this.has("boss")) return "把河口潮眼守衛引進碼頭航標燈的光裡，趁牠暈眩猛攻";
    if (!this.has("delivered")) return this.carrying ? "扛著書冊箱爬上石階，送到坡上學堂收件處" : `扛起書冊箱（${this.ui("E", "互動")}），送上坡到學堂收件處`;
    if (!this.has("matched")) return `找出洋文和漢字都對得上的那箱（${this.ui("Q", "筆記")} 看貨單）`;
    if (!this.has("southShip")) return "到學堂旁的南下船班，前往下一站";
    return "滬尾篇完成！可以找書頁、家書，或在收件處挑戰計時";
  }
  protected interact(id: string) {
    if (id.startsWith("lamp")) { this.lightLamp(Number(id.slice(4))); return; }
    if (id.startsWith("crate")) { this.checkCrate(Number(id.slice(5))); return; }
    switch (id) {
      case "boatman":
        this.award(id);
        this.show("船工阿水｜順路送你北上", "又見面了，我是安平的船工阿水。\n河口有淺沙，退潮時沙洲會露出來，可以下去撿撿東西；\n水一漲就會淹沒，記得回到渡船頭或碼頭。\n\n想回安平的話，隨時找我開船。");
        this.dialogButton("搭船回安平", 330, 372, () => { this.feel.clear(); this.scene.start("AnpingSolo"); });
        break;
      case "axi":
        if (!this.has("axi")) {
          this.award(id); this.progress.checkpoint = 800; this.save();
          this.show("測繪生阿汐｜書冊箱到了？", "你就是從安平送箱子來的人？謝謝你！\n可是船停在河口外，箱子太重，要等大水（高潮）讓船靠碼頭才卸得下來。\n\n先幫我抄旁邊的潮尺，看看水正在漲還是退。\n\n檢查點已設在河岸碼頭。");
          break;
        }
        this.show("測繪生阿汐", !this.has("gauge") ? "潮尺就在我右手邊，對它按一下就能抄刻度。"
          : !this.lampsReady() ? `還有航標燈沒亮（${this.litCount()}/3）。碼頭這盞往右走就到；街屋那盞在醫館再過去；石階那盞要一路爬上坡。`
            : !this.has("called") ? "燈都亮了！等左上角潮水條走到藍色「水高」，到我右邊潮尺再過去的卸貨點叫船。"
              : "碼頭上的怪影是河霧凝成的。把它引到航標燈的光裡，它會被照得睜不開眼！");
        break;
      case "gauge": this.readGauge(); break;
      case "pier":
        if (this.has("docked")) { this.show("卸貨點", this.has("delivered") ? "書冊箱已經送到學堂了。" : "書冊箱已經卸下來了，扛起來送上坡吧。"); break; }
        if (!this.has("gauge")) { this.show("卸貨點", "還不知道潮水什麼時候夠高。\n先到左邊的河岸潮尺抄刻度：看水正在漲還是退，答對兩題就好。"); break; }
        if (!this.lampsReady()) { this.show("卸貨點", `航標燈還沒全亮，船在霧裡看不到碼頭（已點亮 ${this.litCount()}/3）。\n熄掉的燈再點一次；燈旁的鬼火打倒後就不會再回來。`); break; }
        if (this.has("called")) { this.show("卸貨點", "先擊退碼頭上的河口潮眼守衛，船才敢靠岸。"); break; }
        if (this.tide < this.level.tide.lowMs) { this.show("還在退潮", `水太淺，船一靠近就會擱淺在沙洲上。\n等左上角的潮水條走到藍色「水高」（還要約 ${this.tideSecondsLeft(true)} 秒）再來叫船。`); break; }
        this.award("called"); this.spawnBoss(); this.cameras.main.shake(200, 0.008);
        this.show("叫船！河霧凝成了守衛", "你揮旗叫船，船趁著大水駛進河口。\n就在這時，碼頭上的河霧凝成一個巨大的身影：河口潮眼守衛（虛構）。\n\n它在霧裡很兇，但怕光：把它引進碼頭航標燈的光圈裡，\n它會暈眩 3 秒，這時打它傷害加倍。\n半血時它會召來鬼火去吹燈，燈熄了要再點亮。");
        break;
      case "bookCrate": this.pickUpCrate(); break;
      case "healer":
        this.hp = 100;
        if (!this.has(id)) { this.award(id, 15); this.show("藥房助手阿蘭｜河岸醫館", "1880 年前後，滬尾有了西式醫館，看診也發藥。\n你那箱藥品書冊，有一部分就是要給醫館和學堂用的。\n\n體力已恢復。之後受傷了，隨時回來找我。\n醫館與人物都是遊戲裡的通稱和虛構角色。"); }
        else this.show("藥房助手阿蘭", "體力已恢復。小心石階上的木偶。");
        break;
      case "ayue":
        if (!this.has(id)) { this.award(id); this.show("巡堤員阿岳｜被吹走的信", "我每天沿著河岸巡堤，看潮水、看燈火。\n剛才寫給母親的信被河霧吹走，飄到坡上石階那盞航標燈附近了。\n順路的話，請幫我撿回來。\n\n這封信與人物都是虛構，用來呈現河港居民的日常。"); break; }
        if (this.has("letter") && !this.has("returned")) { this.award("returned", 20); this.show("阿岳｜信回來了", "謝謝你！下一班船就能寄出去了。\n\n支線完成，獲得 20 金幣。"); break; }
        this.show("巡堤員阿岳", this.has("returned") ? "河口的燈又亮了，船夜裡也找得到碼頭。" : "信應該在坡上石階的航標燈附近。");
        break;
      case "letter": if (this.has(id)) { this.show("被吹落的信", "信已經收好了，交給阿岳吧。"); break; } this.award(id, 10); this.show("被吹落的信｜可選探索", "信上寫著：『娘：河口的燈又點起來了，今年冬天我會回去過年。』\n\n這是虛構文本。帶回去交給河岸街屋的阿岳。"); break;
      case "desk":
        if (this.challenge) { if (!this.challengeBossDown) { this.show("還不能停錶", "先擊退碼頭上的河口潮眼守衛，再來收件處停錶。"); break; } this.finishChallenge(); break; }
        if (this.has("signed")) { this.offerChallenge(); break; }
        if (this.carrying) {
          this.carrying = false; this.award("delivered", 20); this.drawLabelBoards();
          this.show("阿汐｜箱子送到了", `你把書冊箱放下來。可是收件處還堆著三箱同一班船來的貨，\n河霧把收件條弄得濕濕糊糊，四箱看起來都一樣。\n\n貨單寫著「${RIGHT_LABEL.en}」和「${RIGHT_LABEL.zh}」。\n找出洋文和漢字兩欄都對得上的那一箱，阿汐才能簽收。\n開錯箱會鑽出河霧凝膠。${this.ui("按 Q ", "點「筆記」")}隨時可以再看貨單。`);
          break;
        }
        if (this.has("delivered")) { this.show("學堂收件處", `四箱裡只有一箱是你的：洋文要是「${RIGHT_LABEL.en}」，漢字要是「${RIGHT_LABEL.zh}」。`); break; }
        this.show("學堂收件處", this.has("docked") ? "書冊箱還在下面。扛上來交給我就好。" : "書冊箱還在船上。先回碼頭幫忙讓船靠岸。");
        break;
      case "southShip":
        this.award(id);
        this.show("下一站：鹿港（約 1900）", "阿汐陪你走下石階，送你到碼頭搭南下的船。\n簽收單背面的號記，指向鹿港的郊商。\n\n滬尾的任務、書頁與金幣都已保存，之後還能回來繼續探索。\n\n船班與航程是遊戲情節。");
        this.dialogButton("開船前往鹿港", 330, 372, () => { this.feel.clear(); this.scene.start("LukangSolo"); });
        break;
    }
  }
  private offerChallenge() {
    const l = RANK_LIMITS.challenge;
    this.show("計時挑戰", `從渡船頭重新出發，所有敵人和河口潮眼守衛都會復活。\n擊退碼頭的守衛後，一路爬到學堂收件處停錶。\n任務、書頁和金幣都不會被重設。\n\nS：${l.S[0]} 秒內、受傷不超過 ${l.S[1]} 次　A：${l.A[0]} 秒內、受傷不超過 ${l.A[1]} 次\n最佳紀錄：${this.bestRank("challengeRank") ?? "尚無"}`);
    this.dialogButton("開始挑戰", 330, 372, () => { this.feel.clear(); this.scene.restart({ challenge: true }); });
  }
  private finishChallenge() {
    const { rank, text } = this.grade("challenge");
    this.challenge = false;
    this.feel.audio.playLevelUpSound();
    this.show(`挑戰完成：${rank}`, `${text}\n\n${rank === "S" ? "完美！河口的霧都被你打散了。" : "再試一次，少受點傷、爬快一點就能升級。"}\n再到收件處可以重新挑戰。`);
  }
}
