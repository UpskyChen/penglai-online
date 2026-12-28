import Phaser from "phaser";
import { SoloLevelScene, soloFont as font, soloShipArt, type SoloLevelConfig, type SoloSpot, type SoloSpotArt } from "../game/soloLevel";
import type { LightZone } from "../game/soloCombat";
import { DADAOCHENG_BOSS_ART } from "../game/p11Art";

/**
 * 大稻埕（約 1910）: level 4 of the standalone game. The money 鹿港 settled was owed to a tea house here.
 * A side-scrolling map (left to right): the small boat landing, the river bank, the covered street,
 * the tea house (sorting room downstairs, roasting room upstairs, drying racks on the roof),
 * the foreign firm's warehouse, and the export wharf.
 * New here: sorting tea leaves into grades, turning roasting baskets only while the fire is steady,
 * and carrying two tea chests to the wharf. There is no tide: the shared tide clock runs as the fire,
 * with the water kept off the map. Shared play (hero, combat, saves, grading) comes from SoloLevelScene.
 */

const ANPING_SAVE_KEY = "penglai-anping-solo-v1";
const HUWEI_SAVE_KEY = "penglai-huwei-solo-v1";
const LUKANG_SAVE_KEY = "penglai-lukang-solo-v1";
// NPC keys and paths are the same as in the earlier levels (Phaser textures are shared); each new person gets a tint.
const sheets: [string, string, number, number][] = [
  ["solo-npc-boatman", "p8/npcs/breakwater_scout_idle.png", 80, 80],
  ["solo-npc-healer", "p8/npcs/herbalist_lin_idle.png", 80, 80],
  ["solo-npc-resident", "p8/npcs/cavern_scholar_idle.png", 80, 80],
  ["solo-npc-clerk", "p8/npcs/merchant_chen_idle.png", 80, 80],
  ["solo-npc-gui", "p8/npcs/warehouse_keeper_idle.png", 80, 80],
  ["dadaocheng-rat", "p8/monsters/warehouse_rat_idle.png", 64, 48],
  ["solo-slime", "p8/monsters/mist_slime_idle.png", 64, 48],
  ["solo-wisp", "p8/monsters/reef_wisp_idle.png", 64, 64],
  ["solo-crab", "p8/monsters/cave_crab_idle.png", 80, 64]
];
const images: [string, string][] = [
  ["dadaocheng-bg", "maps/historical/coral_tide_cavern_backplate.png"],
  ["solo-floor-dock", "p8/platforms/dock.png"],
  ["solo-floor-wood", "p8/platforms/wood.png"],
  ["dadaocheng-floor-stone", "p8/platforms/stone.png"],
  ["dadaocheng-floor-roof", "p8/platforms/roof.png"],
  ["dadaocheng-sieves", "p8/props/bamboo_sieves.png"],
  ["dadaocheng-rack", "p8/props/tea_drying_rack.png"],
  ["dadaocheng-chests", "p8/props/tea_chest_stack.png"],
  ["dadaocheng-tea-seal", "p8/interactables/tea_seal.png"],
  ["solo-cargo-chest", "p8/props/anping_cargo_chest.png"],
  ["solo-seal", "p9/items/quest_seal.png"]
];
const npc = (key: string, tint?: number): SoloSpotArt => ({ key, height: 56, feet: 0.95, anim: true, tint });
const sieve: SoloSpotArt = { key: "dadaocheng-sieves", height: 34, feet: 0.95 };
const basket: SoloSpotArt = { key: "dadaocheng-sieves", height: 40, feet: 0.95, tint: 0xd8945a };

/** Floor tops. The tea house has three floors 130 px apart, inside the normal jump (about 143 px). */
const Y = { ground: 470, ledge: 405, arcade: 340, f2: 340, roof: 210 };
/** A spot stands 40 px above the floor top it sits on. */
const on = (floorTop: number) => floorTop - 40;
const TEA_HOUSE = { left: 1450, right: 2200 };
/** The door from the tea house to the warehouse: shut until the tea is roasted. */
const DOOR_X = 2212;
/** Wet planks on the export wharf: they trip the boss. */
const WET: LightZone[] = [{ minX: 2740, maxX: 2800 }, { minX: 2880, maxX: 2940 }];
/** The point on the way to the wharf where the boss blocks the gangplank. */
const BOSS_TRIGGER_X = 2620;
const SIEVE_XS = [1620, 1690, 1760, 1830, 1900, 1970];
const BASKET_XS = [1760, 1900, 2040];
const BASKETS = ["sorting", "upper", "roof"] as const;
const GRADES = ["上等籃", "次等籃", "挑掉"];
/** One line per sieve and which basket it goes in. Game rules, simplified (said on screen). */
const LEAVES = [
  { text: "葉片完整，捲得很緊。", grade: 0 },
  { text: "整片葉子捲成小球，顏色一樣。", grade: 0 },
  { text: "一半是碎掉的葉片。", grade: 1 },
  { text: "葉子斷成小片，但沒有梗。", grade: 1 },
  { text: "夾著一段硬硬的茶梗。", grade: 2 },
  { text: "混了幾片發黃的老葉。", grade: 2 }
];
const GRADE_WHY = ["完整、捲得好的葉子放上等籃。", "碎葉還能喝，放次等籃。", "茶梗和黃葉要挑掉。"];
/** Which leaf lies on which sieve. Two layouts, one picked per save. */
const SIEVE_LAYOUTS = [[0, 2, 4, 1, 5, 3], [2, 4, 0, 5, 3, 1]];

const spots: SoloSpot[] = [
  { id: "boatman", x: 120, y: on(Y.ground), label: "船工阿水", color: 0x8cdbd0 },
  { id: "stall", x: 1180, y: on(Y.ground), label: "補給茶攤（補體力）", color: 0x9ccf8a },
  { id: "axuan", x: 1480, y: on(Y.ground), label: "茶行學徒阿璇", color: 0xe7a995 },
  { id: "alian", x: 1550, y: on(Y.ground), label: "揀茶女阿蓮", color: 0x8cdbd0 },
  ...SIEVE_XS.map((x, i): SoloSpot => ({ id: `sieve${i}`, x, y: on(Y.ground), label: "竹篩", color: 0xc99b50, after: "alian" })),
  { id: "roaster", x: 1570, y: on(Y.f2), label: "焙茶師傅", color: 0xe7a995 },
  ...BASKET_XS.map((x, i): SoloSpot => ({ id: `basket${i}`, x, y: on(Y.f2), label: "焙籠", color: 0xc98a50, after: "sorted" })),
  { id: "letter", x: 2090, y: on(Y.roof), label: "被風吹走的信", color: 0xc99b50, after: "alian" },
  { id: "sealTable", x: 2320, y: on(Y.ground), label: "封箱台", color: 0xc99b50 },
  { id: "chest", x: 2320, y: on(Y.ground), label: "茶箱", color: 0x8a6239, after: "roasted" },
  { id: "clerk", x: 2870, y: on(Y.ground), label: "洋行碼頭帳房", color: 0xe7a995, after: "boss" },
  { id: "upShip", x: 2968, y: on(Y.ground), label: "上游船班", color: 0x8cdbd0, after: "shortage" }
];
const spotArt: Record<string, SoloSpotArt> = {
  boatman: npc("solo-npc-boatman"),
  axuan: npc("solo-npc-healer", 0xffd6b0),
  alian: npc("solo-npc-resident", 0xc9e8b4),
  roaster: npc("solo-npc-clerk", 0xffb894),
  clerk: npc("solo-npc-gui", 0xbccbff),
  sealTable: { key: "dadaocheng-chests", height: 56, feet: 0.95 },
  chest: { key: "solo-cargo-chest", height: 36, feet: 0.95 },
  letter: { key: "solo-seal", height: 30, feet: 0.95 },
  ...Object.fromEntries(SIEVE_XS.map((_, i) => [`sieve${i}`, sieve])),
  ...Object.fromEntries(BASKET_XS.map((_, i) => [`basket${i}`, basket])),
  upShip: soloShipArt
};
/** Five tea sample jars, each at the centre height of a hero on that floor. */
const JARS: [number, number][] = [[450, Y.ground - 22], [780, Y.ground - 22], [1300, Y.arcade - 22], [2100, Y.roof - 22], [2560, Y.ground - 22]];
/** Grade limits: [max seconds, max hits] for S and A. First guesses, to tune after a playtest. */
const RANK_LIMITS = { story: { S: [600, 3], A: [960, 8] }, challenge: { S: [160, 1], A: [260, 4] } } as const;

const DADAOCHENG: SoloLevelConfig = {
  sceneKey: "DadaochengSolo",
  urlLevel: "dadaocheng",
  saveKey: "penglai-dadaocheng-solo-v1",
  width: 3000,
  height: 720,
  startCheckpoint: 130,
  checkpoints: { 130: "小船碼頭", 620: "河岸街", 1450: "茶行門口", 1650: "二樓焙間", 2320: "洋行倉庫", 2660: "出口碼頭" },
  checkpointY: { 130: Y.ground - 60, 620: Y.ground - 60, 1450: Y.ground - 60, 1650: Y.f2 - 60, 2320: Y.ground - 60, 2660: Y.ground - 60 },
  sheets,
  images,
  bosses: [DADAOCHENG_BOSS_ART],
  spots,
  spotArt,
  tags: JARS,
  // The fire: steady for 18 s, hot for 12 s. The water is kept off the map (no createWater), so nothing floods.
  tide: { period: 30000, lowMs: 18000, lowY: 900, highY: 900 },
  rankLimits: RANK_LIMITS,
  keyHint: "A/D 移動 · W/空白 跳躍 · E 互動／扛放茶箱 · K 攻擊 · J 技能 · L/Shift 閃避 · Q 筆記 · R 回檢查點 · M 靜音"
};

export class DadaochengScene extends SoloLevelScene {
  private carrying = false;
  private carryArt?: Phaser.GameObjects.Graphics;
  private lastGround = { x: 0, y: 0 };
  /** The fire clock under the HUD: steady and hot parts of one cycle, with a moving marker. */
  private fireBar?: Phaser.GameObjects.Graphics;
  private fireBarText: Phaser.GameObjects.Text[] = [];
  private door?: Phaser.GameObjects.Rectangle;
  private doorSign?: Phaser.GameObjects.Text;
  private sieveMisses = new Map<number, number>();
  private challengeBossDown = false;
  private wasSteady = true;
  private numKeys!: Phaser.Input.Keyboard.Key[];
  /** The dialog whose numbered buttons 1–3 answer, and what they do. */
  private choiceDialog?: Phaser.GameObjects.Container;
  private choicePick?: (i: number) => void;
  private choiceCount = 0;
  constructor() { super(DADAOCHENG); }

  init(data?: { challenge?: boolean }) {
    super.init(data);
    this.carrying = false; this.carryArt = undefined;
    this.fireBar = undefined; this.fireBarText = [];
    this.door = undefined; this.doorSign = undefined;
    this.sieveMisses.clear();
    this.challengeBossDown = false; this.wasSteady = true;
    this.choiceDialog = undefined; this.choicePick = undefined;
  }

  create() {
    super.create();
    this.numKeys = Object.values(this.input.keyboard!.addKeys("ONE,TWO,THREE") as Record<string, Phaser.Input.Keyboard.Key>);
    this.lastGround = { x: this.hero.x, y: this.spawnY() + 40 };
    this.carryArt = this.add.graphics().setDepth(9).setVisible(false);
    this.drawChest(this.carryArt, 0, 0);
    this.fireBar = this.add.graphics().setScrollFactor(0).setDepth(30);
    const label = (text: string, color: string) => this.add.text(0, 0, text, { fontFamily: font, fontSize: "13px", color }).setOrigin(0.5).setScrollFactor(0).setDepth(31);
    this.fireBarText = [label("火穩・可以翻茶", "#3a2a12"), label("火旺・手會燙", "#ffffff")];
    if (!this.has("roasted") && !this.challenge) {
      // A solid wall (floors are one-way, so they can't block): the warehouse stays shut until the tea is roasted.
      this.door = this.add.rectangle(DOOR_X, Y.ground / 2, 22, Y.ground, 0x5a3a24).setStrokeStyle(3, 0x2e1e12).setDepth(3);
      this.physics.add.existing(this.door, true);
      this.physics.add.collider(this.hero, this.door);
      this.doorSign = this.add.text(DOOR_X, Y.ground - 120, "倉庫門\n茶焙好才開", { fontFamily: font, fontSize: "15px", color: "#ffe6a8", backgroundColor: "#16332e", align: "center" }).setOrigin(0.5).setDepth(4);
    }
  }
  private openDoor() {
    this.door?.destroy(); this.door = undefined;
    this.doorSign?.destroy(); this.doorSign = undefined;
  }
  private steady() { return this.tide < this.level.tide.lowMs; }
  private drawFireBar() {
    if (!this.fireBar) return;
    // Only while there is tea to roast: after that (and in the timed run, where it's roasted already) the bar is noise.
    const show = this.has("fireTip") && !this.has("roasted") && !this.challenge && !this.dialog;
    this.fireBar.setVisible(show); this.fireBarText.forEach(t => t.setVisible(show));
    if (!show) return;
    const { period, lowMs } = this.level.tide;
    const x = 18, y = this.hud.getBottomLeft().y! + 6, w = 300, h = 20;
    const split = x + w * lowMs / period;
    const at = x + w * this.tide / period;
    const flash = this.steady() && this.tide > lowMs - 4000 && Math.floor(this.time.now / 250) % 2 === 0;
    this.fireBar.clear()
      .fillStyle(0x102a2e, 0.85).fillRect(x - 3, y - 3, w + 6, h + 6)
      .fillStyle(flash ? 0xffe9b0 : 0xe8c070).fillRect(x, y, split - x, h)
      .fillStyle(0xc8462a).fillRect(split, y, x + w - split, h)
      .fillStyle(0xffffff).fillTriangle(at - 7, y - 4, at + 7, y - 4, at, y + 7)
      .lineStyle(3, 0xffffff).lineBetween(at, y, at, y + h);
    this.fireBarText[0]?.setPosition((x + split) / 2, y + h / 2);
    this.fireBarText[1]?.setPosition((split + x + w) / 2, y + h / 2);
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
    this.drawFireBar();
    const steady = this.steady();
    if (!this.dialog && !this.wasSteady && steady && this.has("fireTip") && !this.has("roasted")) this.notify("火穩了！現在可以翻焙籠");
    this.wasSteady = steady;
    // Carrying the first chest out onto the wharf wakes the boss.
    if (!this.dialog && !this.challenge && this.carrying && !this.has("bossMet") && this.hero.x > BOSS_TRIGGER_X) this.meetBoss();
  }

  // ---- Map ----
  protected buildWorld() {
    if (this.art("dadaocheng-bg")) {
      // 1300 px wide covers the 960 px view plus 15% of the camera's 2040 px pan; 732 px tall covers 30% of its 180 px climb.
      this.add.image(0, 0, "dadaocheng-bg").setOrigin(0).setDisplaySize(1300, 732).setScrollFactor(0.15, 0.3).setDepth(-20);
      this.add.rectangle(0, 0, 960, 540, 0x102a2e, 0.3).setOrigin(0).setScrollFactor(0).setDepth(-19);
    }
    // The river under the landing and the wharf.
    this.add.rectangle(0, Y.ground + 24, 300, 720 - Y.ground, 0x205b66, 0.6).setOrigin(0).setDepth(-8);
    this.add.rectangle(2650, Y.ground + 24, 350, 720 - Y.ground, 0x205b66, 0.6).setOrigin(0).setDepth(-8);
    // Shown as a fading banner (it used to be painted on the map, under the HUD).
    this.showTitle("大稻埕・趕不上的茶箱");
    this.add.text(32, 170, "約 1910 年｜淡水河邊的茶行與洋行", { fontFamily: font, fontSize: "18px", color: "#bad6cd", stroke: "#102a2e", strokeThickness: 4 });
    this.drawBoat(70, Y.ground + 30);
    this.arcade(1000, 1400);
    this.building(TEA_HOUSE.left, TEA_HOUSE.right, Y.ground, Y.ground - Y.roof + 30, 0x9a4a36, "茶行");
    this.building(2230, 2650, Y.ground, 150, 0x7a6a58, "洋行倉庫");
    // Floors, left to right.
    this.floor(0, 300, Y.ground, "solo-floor-dock");
    this.floor(300, 900, Y.ground, "dadaocheng-floor-stone");
    this.floor(900, 2230, Y.ground, "dadaocheng-floor-stone");
    this.floor(2230, 2650, Y.ground, "solo-floor-wood");
    this.floor(2650, 3000, Y.ground, "solo-floor-dock");
    this.floor(960, 1040, Y.ledge, "solo-floor-wood");
    this.floor(1000, 1400, Y.arcade, "dadaocheng-floor-roof");
    this.floor(1500, TEA_HOUSE.right, Y.f2, "solo-floor-wood");
    this.floor(1600, 2150, Y.roof, "dadaocheng-floor-roof");
    for (const z of WET) this.drawWet(z.minX, z.maxX);
    const sign = (x: number, y: number, text: string) => this.add.text(x, y, text, { fontFamily: font, fontSize: "16px", color: "#ffe6a8", backgroundColor: "#16332e" });
    sign(330, 420, "河岸街 →");
    sign(965, 300, "↑ 騎樓頂");
    sign(1590, 435, "一樓・揀茶間");
    sign(1640, 305, "二樓・焙間");
    sign(1640, 175, "屋頂・曬茶架");
    sign(2680, 420, "出口碼頭・跳板 →");
  }
  /** A building drawn in code until there is art: wall, windows and a name board. */
  private building(left: number, right: number, floorTop: number, height: number, color: number, name: string) {
    const g = this.add.graphics().setDepth(-6);
    g.fillStyle(color, 0.9).fillRect(left, floorTop - height, right - left, height);
    g.fillStyle(0x203b3c, 0.8);
    for (let row = floorTop - height + 40; row < floorTop - 60; row += 130) {
      for (let x = left + 40; x < right - 40; x += 90) g.fillRect(x, row, 30, 40);
    }
    this.add.text((left + right) / 2, floorTop - height + 8, name, { fontFamily: font, fontSize: "16px", color: "#fff0cc", backgroundColor: "#3d2f2a" }).setOrigin(0.5, 0).setDepth(-5);
  }
  /** The covered walkway (亭仔腳): pillars under a roof the hero can stand on. */
  private arcade(left: number, right: number) {
    const g = this.add.graphics().setDepth(-6);
    g.fillStyle(0xb07a5a, 0.5).fillRect(left, Y.arcade + 24, right - left, Y.ground - Y.arcade - 24);
    g.fillStyle(0x8a5a3a, 0.95);
    for (let x = left + 10; x < right; x += 80) g.fillRect(x, Y.arcade + 24, 14, Y.ground - Y.arcade - 24);
    this.add.text((left + right) / 2, Y.arcade + 34, "亭仔腳商街", { fontFamily: font, fontSize: "15px", color: "#fff0cc", backgroundColor: "#3d2f2a" }).setOrigin(0.5, 0).setDepth(-5);
  }
  /** Wet planks on the wharf, drawn darker with a shine. */
  private drawWet(left: number, right: number) {
    const g = this.add.graphics().setDepth(1);
    g.fillStyle(0x2e4a5a, 0.75).fillRect(left, Y.ground, right - left, 10);
    g.lineStyle(2, 0xa8ebef, 0.8);
    for (let x = left + 6; x < right - 8; x += 16) g.lineBetween(x, Y.ground + 3, x + 8, Y.ground + 3);
    this.add.text((left + right) / 2, Y.ground + 30, "濕滑", { fontFamily: font, fontSize: "13px", color: "#a8ebef" }).setOrigin(0.5).setDepth(1);
  }
  /** The river boat the hero came in on, drawn in code until there is art. */
  private drawBoat(x: number, y: number) {
    const g = this.add.graphics().setDepth(3);
    g.fillStyle(0x6b4a2e).fillPoints([new Phaser.Geom.Point(x - 60, y - 10), new Phaser.Geom.Point(x + 60, y - 10), new Phaser.Geom.Point(x + 44, y + 12), new Phaser.Geom.Point(x - 44, y + 12)], true);
    g.lineStyle(3, 0x3a2a1a).lineBetween(x - 60, y - 10, x + 60, y - 10);
    g.lineStyle(3, 0x8a7258).lineBetween(x + 30, y - 10, x + 30, y - 60);
  }
  protected placeProps() {
    if (this.art("dadaocheng-rack")) for (const x of [1720, 1960]) this.add.image(x, Y.roof + 2, "dadaocheng-rack").setOrigin(0.5, 1).setScale(0.5).setDepth(-4);
    if (this.art("dadaocheng-chests")) this.add.image(2560, Y.ground + 2, "dadaocheng-chests").setOrigin(0.5, 1).setScale(0.45).setDepth(-4);
    // A sign board instead of a stall keeper.
    this.add.text(1180, on(Y.ground) - 46, "茶", { fontFamily: font, fontSize: "20px", color: "#fff0cc", backgroundColor: "#4a6a3a", padding: { x: 6, y: 2 } }).setOrigin(0.5, 1).setDepth(2);
    const chest = this.chestAt();
    if (chest) this.moveSpot("chest", chest.x, chest.y);
    this.updateLabels();
  }
  protected shown(s: SoloSpot) {
    if (s.id === "chest" && (this.carrying || !this.chestAt())) return false;
    return super.shown(s);
  }

  // ---- Enemies ----
  protected spawnFoes() {
    for (const [x, minX, maxX] of [[480, 360, 640], [780, 660, 890]]) this.spawnCrab(x, minX, maxX);
    for (const [x, minX, maxX, floorY] of [[1200, 1060, 1380, Y.arcade], [1850, 1660, 2120, Y.roof]]) {
      const body = this.art("solo-slime")
        ? this.add.sprite(x, floorY, "solo-slime").setOrigin(0.5, 0.92).setScale(0.7).play("solo-slime-idle")
        : this.add.rectangle(x, floorY, 30, 22, 0x8fc9c4).setStrokeStyle(2, 0xd6f3ef);
      this.foes.add({ kind: "slime", name: "茶渣霧團", body, hp: 5, minX, maxX, floorY, tint: 0xd8c89a });
    }
    for (const [x, minX, maxX] of [[2420, 2260, 2600], [2560, 2400, 2620]]) this.spawnRat(x, minX, maxX);
    if ((this.has("bossMet") && !this.has("boss")) || this.challenge) this.spawnBoss();
  }
  private spawnCrab(x: number, minX: number, maxX: number) {
    const body = this.art("solo-crab")
      ? this.add.sprite(x, Y.ground, "solo-crab").setOrigin(0.5, 0.92).setScale(0.7).play("solo-crab-idle")
      : this.add.rectangle(x, Y.ground, 40, 26, 0xc77a52).setStrokeStyle(2, 0xf0a878);
    this.foes.add({ kind: "crab", name: "碼頭蟹", body, hp: 5, minX, maxX, floorY: Y.ground });
  }
  private spawnRat(x: number, minX: number, maxX: number) {
    const body = this.art("dadaocheng-rat")
      ? this.add.sprite(x, Y.ground, "dadaocheng-rat").setOrigin(0.5, 0.92).setScale(0.9).play("dadaocheng-rat-idle")
      : this.add.rectangle(x, Y.ground, 36, 28, 0xb07a5a).setStrokeStyle(2, 0xf0bac1);
    this.foes.add({ kind: "rat", name: "茶倉鼠", body, hp: 4, minX, maxX, floorY: Y.ground, facesLeft: true });
  }
  private spawnWisp(x: number) {
    const y = Y.f2;
    const body = this.art("solo-wisp")
      ? this.add.sprite(x, y, "solo-wisp").setOrigin(0.5, 0.8).setScale(0.7).play("solo-wisp-idle")
      : this.add.rectangle(x, y, 26, 26, 0xffb070, 0.8).setStrokeStyle(2, 0xffe0b0);
    this.foes.add({ kind: "wisp", name: "炭火霧靈", body, hp: 3, minX: x - 160, maxX: x + 160, floorY: y, minY: y - 70, maxY: y, tint: 0xff9a5a });
  }
  private spawnBoss() {
    const art = this.bossArt(DADAOCHENG_BOSS_ART, 2950, Y.ground);
    const body = art?.body ?? this.add.rectangle(2950, Y.ground, 64, 60, 0x6a8a9a).setStrokeStyle(3, 0xd0f0ff);
    const name = "茶埠守望者";
    this.foes.add({ kind: "guardian", name, body, hp: 34, minX: 2690, maxX: 2990, floorY: Y.ground, ...art?.fit,
      lights: () => WET,
      engageNotice: `${name}：「看腳下！」時腳下冒泡就快走開，會噴蒸氣；火旺時還會灑火星，別踩`,
      moves: {
        far: ["steam", "embers"], near: ["embers", "steam"], enragedOnly: ["embers"],
        // Slipping while the fire is high puts it out: the fire turns steady at once.
        onStun: enraged => { if (enraged) this.douseFire(); }
      },
      enrageNotice: `火旺了！${name}變得更快、更兇`,
      calmNotice: `火勢穩了，${name}的力量減弱`,
      stunNotice: `${name}踩到濕木板滑倒了！趁現在猛攻（傷害加倍）`,
      summonNotice: `${name}拍打跳板，叫來了碼頭蟹！`,
      onSummon: () => { this.spawnCrab(2720, 2690, 2990); this.spawnCrab(2960, 2690, 2990); },
      onDefeat: () => {
        if (this.challenge) { this.challengeBossDown = true; this.notify("守望者倒下了！快到碼頭帳房那裡停錶"); return; }
        this.award("boss", 40);
        this.time.delayedCall(450, () => this.show("跳板清出來了", "霧化的身影散成一片水氣。躲在貨堆後的洋行碼頭帳房走了出來：\n「好險！茶箱呢？快拿過來，船傍晚就要開。」\n\n把放下的茶箱扛起來，交給碼頭帳房。"));
      } });
  }
  /** Skip to the start of the next steady (火穩) stretch, as if the fire had been put out. */
  private douseFire() {
    const period = this.level.tide.period;
    this.tideClock = Math.ceil(this.tideClock / period) * period;
    // After the boss's own "calm" notice (next frame), so this one is what the player reads.
    this.time.delayedCall(60, () => this.notify("茶埠守望者滑倒，把炭火澆熄了！火穩下來，趁現在猛攻（傷害加倍）"));
  }
  private meetBoss() {
    this.award("bossMet");
    this.dropChest();
    this.spawnBoss();
    this.cameras.main.shake(200, 0.008);
    this.show("跳板前的霧影", "你扛著茶箱走上碼頭，河面的霧忽然聚起來，在跳板前站成一個巨大的身影：\n茶埠守望者（虛構）。你先把茶箱放下了。\n\n它很重、腳步不穩：把它引到碼頭上兩塊「濕滑」木板，\n它會滑倒 3 秒，這時打它傷害加倍。之後 5 秒它會小心避開。\n火旺的時候它比較兇，火穩時比較好打。");
  }

  // ---- Carrying a tea chest ----
  protected moveScale() { return this.carrying ? 0.65 : 1; }
  protected jumpScale() { return this.carrying ? 0.8 : 1; }
  protected canAttack() { return !this.carrying; }
  protected onBlockedAttack() { this.notify(this.ui("扛著茶箱不能攻擊：按 E 先放下", "扛著茶箱不能攻擊：按「互動」先放下")); }
  protected onDodge() { if (this.carrying) this.dropChest("閃避時把茶箱放下了"); }
  protected onHurt() { if (this.carrying) this.dropChest("被打到了，茶箱掉在地上"); }
  protected interactIdle() { if (this.carrying) this.dropChest(); }
  protected respawn(reason?: string) {
    const carried = this.carrying;
    super.respawn(reason);
    if (!carried) return;
    // Kinder than sending the chest back to the table: it is set beside the hero.
    this.carrying = false;
    this.placeChest(this.spawnX() + 40, this.spawnY() + 20);
    this.notify("茶箱也搬回來了，就放在你旁邊");
  }
  /** Where a set-down chest lies, saved as a flag `chest@x,y`; undefined means none is on the floor. */
  private chestAt() {
    const f = this.progress.flags.find(v => v.startsWith("chest@"));
    if (!f) return undefined;
    const [x, y] = f.slice(6).split(",").map(Number);
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : undefined;
  }
  private placeChest(x: number, y: number) {
    this.progress.flags = this.progress.flags.filter(v => !v.startsWith("chest@"));
    this.progress.flags.push(`chest@${Math.round(x)},${Math.round(y)}`);
    this.save();
    this.moveSpot("chest", x, y);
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
  private pickUp() {
    this.progress.flags = this.progress.flags.filter(v => !v.startsWith("chest@"));
    this.save();
    this.carrying = true; this.updateLabels();
    this.notify(this.ui("扛起茶箱：走得慢、跳得低、不能攻擊。按 E 放下", "扛起茶箱：走得慢、跳得低、不能攻擊。按「互動」放下"));
  }
  private dropChest(why?: string) {
    this.carrying = false;
    // Set it down where the hero last stood on a floor, so it never hangs in the air.
    this.placeChest(this.lastGround.x, this.lastGround.y - 20);
    if (why) this.notify(why);
  }
  private delivered() { return ["chest1", "chest2"].filter(f => this.has(f)).length; }
  /** A tea chest, drawn in code: wood, corner bands and a red tea house mark. */
  private drawChest(g: Phaser.GameObjects.Graphics, cx: number, cy: number) {
    g.fillStyle(0x9a6a3a).fillRect(cx - 18, cy - 15, 36, 30).lineStyle(2, 0x4a3420).strokeRect(cx - 18, cy - 15, 36, 30);
    g.lineStyle(2, 0x5a4020).lineBetween(cx - 18, cy - 5, cx + 18, cy - 5).lineBetween(cx - 18, cy + 5, cx + 18, cy + 5);
    g.fillStyle(0xf3e6c4).fillRect(cx - 7, cy - 7, 14, 14);
    g.lineStyle(2, 0xb8342a).strokeRect(cx - 4, cy - 4, 8, 8);
  }
  private useSealTable() {
    if (this.challenge) { this.show("封箱台", "計時挑戰中：先擊退碼頭的茶埠守望者，再到碼頭帳房那裡停錶。"); return; }
    if (this.carrying) { this.show("封箱台", "你已經扛著一箱了，先送到出口碼頭。"); return; }
    if (this.chestAt()) { this.show("封箱台", "還有一箱放在地上，先把它扛去碼頭。"); return; }
    if (this.delivered() >= 2) {
      this.show("封箱台", this.has("shortage") ? "第三箱還是沒有木板可以封。缺料單在你身上。" : "第三箱的茶裝好了，可是封箱的木板用完了。先去碼頭跟帳房說。");
      return;
    }
    if (!this.has("sealIntro")) {
      this.award("sealIntro");
      this.show("封箱台", "焙好的茶裝進木箱、封好，一箱一箱疊在台上。\n洋行訂了三箱，可是木板只夠封兩箱。\n\n先把封好的兩箱扛到出口碼頭交給洋行。\n扛著走得慢、跳得低、不能攻擊；被打到或閃避會把箱子放下，再撿起來就好。\n路線都在地面上，不用跳。");
      this.dialogButton("扛起一箱", 330, 382, () => { this.closeDialog(); this.pickUp(); });
      return;
    }
    this.pickUp();
  }

  // ---- Sorting the tea ----
  /** One small number picked once per save, kept as a flag such as `layout1`. */
  private picked(prefix: string, max: number) {
    const re = new RegExp(`^${prefix}[0-9]$`);
    const found = this.progress.flags.find(f => re.test(f));
    if (found) return Number(found.slice(prefix.length));
    const pick = Phaser.Math.Between(0, max);
    this.award(`${prefix}${pick}`);
    return pick;
  }
  private leafOf(i: number) { return LEAVES[SIEVE_LAYOUTS[this.picked("layout", 1)][i]]; }
  private sortedCount() { return SIEVE_XS.filter((_, i) => this.has(`sieve${i}`)).length; }
  /** Answer buttons; 1–3 on the keyboard pick them too. F is left alone so it never picks by accident. */
  private choices(options: string[], pick: (i: number) => void, mark = -1) {
    this.choiceDialog = this.dialog; this.choicePick = pick; this.choiceCount = options.length;
    const width = 760 / options.length;
    options.forEach((o, i) => {
      const lit = i === mark;
      const b = this.add.text(100 + i * width, 380, `${this.ui(`${i + 1}. `, "")}${o}${lit ? " ★" : ""}`, { fontFamily: font, fontSize: "22px", color: lit ? "#102a2e" : "#f2d5a0", backgroundColor: lit ? "#e8c070" : "#35524c", padding: { x: 16, y: 12 } }).setInteractive({ useHandCursor: true });
      b.on("pointerdown", () => pick(i));
      this.addToDialog(b);
    });
  }
  private sortSieve(i: number, why = "") {
    if (this.has(`sieve${i}`)) { this.notify("這篩已經分好了"); return; }
    const leaf = this.leafOf(i);
    const misses = this.sieveMisses.get(i) ?? 0;
    const hint = misses >= 2 ? "提示：亮起來的那個籃子就是答案。" : this.ui("按 1、2、3 或點按鈕。", "點下面的按鈕。");
    this.show(`竹篩 ${this.sortedCount() + 1}/6（分級規則是遊戲簡化版）`, `${why ? `${why}\n` : ""}這篩的茶：${leaf.text}\n要放哪裡？${hint}`);
    this.choices(GRADES, pick => {
      if (pick === leaf.grade) { this.sieveDone(i); return; }
      this.sieveMisses.set(i, misses + 1);
      this.sortSieve(i, `阿蓮：「不是這個喔。${GRADE_WHY[leaf.grade]}」再選一次，不扣任何獎勵。`);
    }, misses >= 2 ? leaf.grade : -1);
  }
  private sieveDone(i: number) {
    this.award(`sieve${i}`, 5);
    const n = this.sortedCount();
    if (n < 6) { this.closeDialog(); this.notify(`分好了（${n}/6）。${GRADE_WHY[this.leafOf(i).grade]}`); return; }
    this.award("sorted", 20);
    this.show("阿蓮｜茶揀好了", "六篩都分好了！阿蓮把上等茶倒進大籃子，交給阿璇送上二樓。\n「謝謝你，手真快。接下來要焙茶了，二樓的師傅會教你看火。」\n\n從一樓往上跳就能到二樓焙間。");
  }

  // ---- Roasting ----
  private roastedCount() { return BASKET_XS.filter((_, i) => this.has(`basket${i}`)).length; }
  private turnBasket(i: number) {
    if (this.challenge) { this.show("焙籠", "計時挑戰中：茶已經焙好了，往碼頭去。"); return; }
    if (!this.has("fireTip")) { this.show("焙籠", "焙籠底下是炭火。先問問旁邊的焙茶師傅怎麼翻。"); return; }
    if (this.has(`basket${i}`)) { this.notify("這籠翻好了"); return; }
    if (!this.steady()) {
      const awake = this.foes.alive().filter(e => e.kind === "wisp").length;
      if (awake < 2) { this.spawnWisp(BASKET_XS[i] + (i === 2 ? -80 : 80)); this.cameras.main.shake(120, 0.005); }
      this.notify(`火旺！手燙了一下${awake < 2 ? "，炭火裡竄出一隻炭火霧靈" : ""}。等火穩再翻（不扣獎勵）`);
      return;
    }
    this.award(`basket${i}`, 5);
    const n = this.roastedCount();
    if (n < 3) { this.notify(`翻好了（${n}/3）。趁火穩，翻下一籠`); return; }
    this.award("roasted", 20);
    this.openDoor();
    this.cameras.main.shake(140, 0.004);
    this.show("焙茶師傅｜可以封箱了", "三籠都翻好了，滿屋子都是焙茶的香氣。\n師傅點點頭：「火候對了。去隔壁倉庫，把茶封箱。」\n\n通往洋行倉庫的門開了，就在茶行右邊。");
  }
  private fireExplainer() {
    this.award("fireTip");
    this.show("焙茶師傅｜怎麼看火", "焙籠底下是炭火，火一下穩、一下旺。\n「火穩的時候翻茶；火旺的時候手會燙，先等一下。」\n看左上角那條火候條：白色箭頭在黃色就是火穩，可以翻；\n走到紅色就是火旺，先別碰。快到紅色時，黃色會閃。\n火旺時硬要翻，炭火裡會竄出炭火霧靈，打掉就好。\n火候和焙法是遊戲情節。");
    this.dialog?.add(this.drawFireSketch(this.add.graphics(), 560, 395));
  }
  /** A small sketch for the explainer: the bar, a flame, a hand with a tick and a cross. */
  private drawFireSketch(g: Phaser.GameObjects.Graphics, x: number, y: number) {
    g.fillStyle(0xe8c070).fillRect(x, y, 150, 18).fillStyle(0xc8462a).fillRect(x + 150, y, 100, 18);
    g.fillStyle(0xffffff).fillTriangle(x + 60, y - 6, x + 74, y - 6, x + 67, y + 6);
    g.lineStyle(3, 0x3a8a3a).lineBetween(x + 50, y + 32, x + 60, y + 42).lineBetween(x + 60, y + 42, x + 80, y + 24);
    g.lineStyle(3, 0xc8462a).lineBetween(x + 190, y + 26, x + 210, y + 44).lineBetween(x + 210, y + 26, x + 190, y + 44);
    g.fillStyle(0xff8a3a).fillTriangle(x + 262, y + 18, x + 284, y + 18, x + 273, y - 14);
    g.fillStyle(0xffe08a).fillTriangle(x + 267, y + 18, x + 279, y + 18, x + 273, y - 2);
    return g;
  }

  // ---- Story, HUD and notes ----
  protected onReady() {
    if (this.challenge) { this.notify("計時挑戰開始！穿過河岸和茶行，擊退碼頭的守望者，再到碼頭帳房那裡停錶"); return; }
    if (!this.has("intro")) {
      this.award("intro");
      this.show("大稻埕（約 1910）・趕不上的茶箱", `你帶著鹿港的結清票據（單據 3/6）北上。票據背面寫著，那筆錢是替大稻埕一家茶行先墊的。\n阿水的船沿著淡水河，把你送到大稻埕的小船碼頭。整條街都是茶香。\n往右走，到茶行門口找學徒阿璇。\n\n地圖各處藏著 5 個茶樣小罐，找找看。\n年代背景取材自史料；角色、訂單、怪物與機關為虛構。\n\n這是單機網頁版：進度會自動儲存在這個瀏覽器，${this.ui("按 Q 開筆記", "點「筆記」")}可以備份存檔。`);
    }
  }
  protected hudText(low: boolean, warning: boolean) {
    const clock = this.challenge ? `   ⏱ ${(this.runMs / 1000).toFixed(1)} 秒` : "";
    const secs = this.tideSecondsLeft(low);
    const fire = !this.has("fireTip") ? "茶行今天趕工，整條街都是茶香"
      : this.has("roasted") || this.challenge ? "茶焙好了，焙間的火不用再看"
      : warning ? `⚠ ${secs} 秒後火旺：先別翻茶` : low ? `火穩：可以翻茶（剩 ${secs} 秒）` : `火旺：手會燙，先等（${secs} 秒後火穩）`;
    return `大稻埕${this.challenge ? "・計時挑戰" : ""}   體力 ${this.hp}/100   金幣 ${this.progress.gold}   茶樣罐 ${this.tagCount()}/5   揀茶 ${this.sortedCount()}/6   焙籠 ${this.roastedCount()}/3   茶箱 ${this.delivered()}/2${clock}\n${fire}\n${this.objective()}   ｜${this.storageMessage}`;
  }
  protected checkpointAt(grounded: boolean) {
    if (!grounded) return 0;
    const { x, y } = this.hero;
    if (y > Y.f2 - 50 && y < Y.f2 && x > 1500 && x < 1700) return 1650;
    if (!(y > Y.ground - 50 && y < Y.ground)) return 0;
    if (x < 200) return 130;
    if (x > 560 && x < 700) return 620;
    if (x > 1400 && x < 1500) return 1450;
    if (x > 2260 && x < 2380) return 2320;
    if (x > 2630 && x < 2690) return 2660;
    return 0;
  }
  protected tagPickedText(n: number, total: number) { return `撿到茶樣小罐 ${n}/${total}（+5 金幣）`; }
  protected tagsDoneText() { return "茶樣小罐全部找齊！額外獲得 30 金幣"; }
  /** A flag from an earlier level's save, read without writing to it. */
  private otherSave(key: string, flag: string) {
    try { return !!JSON.parse(localStorage.getItem(key) || "null")?.flags?.includes?.(flag); }
    catch { return false; }
  }
  protected showNotes() {
    const slips = [
      this.otherSave(ANPING_SAVE_KEY, "huweiCrate") ? "1/6 誤卸書冊箱（安平）" : "1/6 尚未取得（安平）",
      this.otherSave(HUWEI_SAVE_KEY, "signed") ? "2/6 簽收單（滬尾）" : "2/6 尚未取得（滬尾）",
      this.otherSave(LUKANG_SAVE_KEY, "settled") ? "3/6 結清票據（鹿港）" : "3/6 尚未取得（鹿港）",
      this.has("shortage") ? "4/6 茶箱缺料單（大稻埕）" : "4/6 尚未取得"
    ].join("・");
    const letter = this.has("returned") ? "已交給阿水的船帶走" : this.has("letter") ? "已找到，請交給小船碼頭的阿水" : this.has("alian") ? "在茶行屋頂的曬茶架附近" : "—";
    this.show("探索筆記", `目標：${this.objective()}\n揀茶 ${this.sortedCount()}/6・焙籠 ${this.roastedCount()}/3・茶箱 ${this.delivered()}/2\n分級（遊戲簡化）：完整捲緊 → 上等籃；碎葉 → 次等籃；茶梗、黃葉 → 挑掉\n家書：${letter}\n茶樣小罐：${this.tagCount()}/5\n單據：${slips}\n評等：故事 ${this.bestRank("rank") ?? "—"}・計時挑戰 ${this.bestRank("challengeRank") ?? "—"}\n\n史料背景：大稻埕沿淡水河發展，茶行在這裡揀茶、烘焙、裝箱，茶葉經河港出口。\n角色、訂單、焙法細節、怪物與機關皆屬虛構。進度只存在此瀏覽器。`);
  }
  protected objective() {
    if (this.challenge) return this.challengeBossDown ? "計時挑戰：到碼頭帳房那裡停錶" : "計時挑戰：擊退出口碼頭的茶埠守望者";
    if (!this.has("axuan")) return "沿著河岸往右，到茶行門口找阿璇";
    if (!this.has("alian")) return "進茶行一樓，找揀茶女阿蓮";
    if (!this.has("sorted")) return `把六個竹篩的茶分好（${this.sortedCount()}/6）`;
    if (!this.has("fireTip")) return "跳上二樓焙間，找焙茶師傅";
    if (!this.has("roasted")) return this.steady() ? `火穩：快翻焙籠（${this.roastedCount()}/3）` : `火旺：等火穩再翻焙籠（${this.roastedCount()}/3）`;
    if (!this.has("boss")) {
      if (this.has("bossMet")) return "把茶埠守望者引到濕滑木板上，趁它滑倒猛攻";
      return this.carrying ? "扛著茶箱往右，送到出口碼頭" : this.chestAt() ? "把放在地上的茶箱扛起來" : "到洋行倉庫的封箱台扛起茶箱";
    }
    if (!this.has("shortage")) return this.carrying ? `把茶箱交給洋行碼頭帳房（${this.delivered()}/2）` : this.chestAt() ? "把放在地上的茶箱扛起來" : `回封箱台扛下一箱（${this.delivered()}/2）`;
    if (!this.has("upShip")) return "到碼頭的上游船班，前往下一站";
    return "大稻埕篇完成！可以找茶樣罐、家書，或找碼頭帳房挑戰計時";
  }
  protected interact(id: string) {
    if (id.startsWith("sieve")) {
      if (!this.has("alian")) { this.show("竹篩", "竹篩裡攤著剛採下的茶葉。先問問揀茶的阿蓮。"); return; }
      this.sortSieve(Number(id.slice(5)));
      return;
    }
    if (id.startsWith("basket")) { this.turnBasket(Number(id.slice(6))); return; }
    switch (id) {
      case "boatman":
        if (this.has("letter") && !this.has("returned")) {
          this.award("returned", 20);
          this.show("阿水｜信託給船了", "阿水把阿蓮的信小心收進船艙：「回程經過她家鄉的渡頭，我幫她送到。」\n\n支線完成，獲得 20 金幣。");
          break;
        }
        this.award(id);
        this.show("船工阿水｜茶的碼頭", "這裡是茶的碼頭，整條街都是茶香。\n茶行在街尾，阿璇應該在門口等那筆錢。\n路上的碼頭蟹會夾人，小心。\n\n想回鹿港的話，隨時找我。");
        this.dialogButton("搭船回鹿港", 330, 382, () => { this.feel.clear(); this.scene.start("LukangSolo"); });
        break;
      case "stall":
        this.hp = 100;
        if (!this.has(id)) { this.award(id, 10); this.show("補給茶攤", "攤子上擺著一壺熱茶和一張字條：「趕工辛苦，請自取。」\n\n體力已恢復。之後受傷了，隨時回來。\n茶攤與字條是遊戲裡的虛構情節。"); }
        else this.show("補給茶攤", "喝了一杯熱茶，體力已恢復。小心騎樓頂上的茶渣霧團。");
        break;
      case "axuan":
        if (!this.has("axuan")) {
          this.award(id); this.progress.checkpoint = 1450; this.save();
          this.show("阿璇｜原來票據在你這", "鹿港那筆替我們先墊的錢？原來票據在你這！\n頭家就在等這筆錢：沒有它，付不出揀茶工錢，也訂不了茶箱。\n洋行的船傍晚就開，三箱茶還沒做好。\n\n來，先幫我們把今天的茶做完。進一樓找揀茶的阿蓮。\n\n檢查點已設在茶行門口。");
          break;
        }
        this.show("阿璇", !this.has("sorted") ? "一樓的阿蓮會教你揀茶。" : !this.has("roasted") ? "茶送上二樓了，師傅在等你翻焙籠。" : !this.has("shortage") ? "茶箱在隔壁倉庫，扛到出口碼頭給洋行。" : "缺的那箱木料……只好往上游的木料行問問了。");
        break;
      case "alian":
        if (!this.has("axuan")) { this.show("揀茶女阿蓮", "我手上正忙著。你是來找頭家的嗎？先去門口找阿璇吧。"); break; }
        if (!this.has("alian")) {
          this.award(id);
          this.show("阿蓮｜教你揀茶", "整片、捲得緊的放上等籃；碎的放次等籃；梗跟黃葉挑掉。\n慢慢來，挑錯了再換就好。旁邊這六個竹篩，就麻煩你了。\n\n對了，我寫給家裡女兒的信，晾在屋頂曬茶架上被風吹走了。\n順路的話，幫我找回來，交給碼頭的阿水，他的船會帶回去。\n\n（分級規則是遊戲簡化版；信與人物都是虛構）");
          break;
        }
        this.show("揀茶女阿蓮", !this.has("sorted") ? `竹篩還有 ${6 - this.sortedCount()} 個沒分。${this.ui("按 Q ", "點「筆記」")}可以再看分法。`
          : this.has("returned") ? "謝謝你幫我送信。茶季一過，我就回去了。"
            : this.has("letter") ? "找到信了？交給碼頭的阿水就好，他的船會帶回去。" : "屋頂的信還在那裡嗎？從二樓再往上跳就到了。");
        break;
      case "roaster":
        if (!this.has("sorted")) { this.show("焙茶師傅", "茶還沒揀好呢。先下樓幫阿蓮。"); break; }
        if (!this.has("fireTip")) { this.fireExplainer(); break; }
        this.show("焙茶師傅", this.has("roasted") ? "火候對了。去隔壁倉庫封箱吧。" : `看左上角的火候條，黃色時翻茶（${this.roastedCount()}/3）。`);
        break;
      case "letter":
        if (this.has(id)) { this.show("被風吹走的信", "信已經收好了，交給小船碼頭的阿水吧。"); break; }
        this.award(id, 10);
        this.show("被風吹走的信｜可選探索", "信上寫著：『茶季一過，我就回去。』\n\n這是虛構文本。帶到小船碼頭交給阿水，他的船會帶走。");
        break;
      case "sealTable": this.useSealTable(); break;
      case "chest":
        if (this.carrying) { this.notify("你手上已經扛著一箱了"); break; }
        this.pickUp();
        break;
      case "clerk":
        if (this.challenge) { if (!this.challengeBossDown) { this.show("還不能停錶", "先擊退碼頭上的茶埠守望者，再來找帳房停錶。"); break; } this.finishChallenge(); break; }
        if (this.has("shortage")) { this.offerChallenge(); break; }
        if (this.carrying) {
          this.carrying = false;
          const n = this.delivered() + 1;
          this.award(`chest${n}`, 15);
          this.feel.audio.playVolumePreview();
          if (n < 2) { this.show("碼頭帳房｜收下一箱", "帳房在箱子上蓋了收貨印：「一箱。還有呢？」\n\n回倉庫的封箱台扛下一箱（1/2）。"); break; }
          this.shortage();
          break;
        }
        this.show("洋行碼頭帳房", this.chestAt() ? "茶箱放在地上了？扛起來拿過來吧。" : `訂單是三箱，我這裡收了 ${this.delivered()} 箱。倉庫還有封好的，去扛來。`);
        break;
      case "upShip":
        this.award(id);
        this.show("下一站：艋舺（約 1915）", "往上游的船班要到艋舺。\n缺料單上寫著，木料要去艋舺的木料行調。\n\n大稻埕的任務、茶樣罐與金幣都已保存，之後也能搭阿水的船回來。\n\n船班與航程是遊戲情節。");
        this.dialogButton("開船前往艋舺", 330, 372, () => { this.feel.clear(); this.scene.start("MongaSolo"); });
        break;
    }
  }
  private shortage() {
    this.award("shortage");
    const graded = this.grade("story").text;
    this.award("clear", 50);
    this.show("茶箱缺料單｜單據 4/6", `帳房收下第二箱，翻了翻訂單：「訂的是三箱，還缺一箱。」\n阿璇跑來說，第三箱的茶都裝好了，只是封箱的木板用完了。\n她寫了一張茶箱缺料單交給你：「木料要往上游的木料行調。」\n\n${graded}\n茶樣小罐 ${this.tagCount()}/5。再找帳房可以挑戰計時模式。\n碼頭有往上游的船班，下一站是艋舺。角色、訂單與怪物都是虛構。`);
    if (this.art("dadaocheng-tea-seal")) this.dialog?.add(this.add.image(800, 200, "dadaocheng-tea-seal").setScale(0.9));
  }
  private offerChallenge() {
    const l = RANK_LIMITS.challenge;
    this.show("計時挑戰", `從小船碼頭重新出發，所有敵人和茶埠守望者都會復活。\n倉庫門會開著；擊退碼頭的守望者後，找帳房停錶。\n任務、茶樣罐和金幣都不會被重設。\n\nS：${l.S[0]} 秒內、受傷不超過 ${l.S[1]} 次　A：${l.A[0]} 秒內、受傷不超過 ${l.A[1]} 次\n最佳紀錄：${this.bestRank("challengeRank") ?? "尚無"}`);
    this.dialogButton("開始挑戰", 330, 382, () => { this.feel.clear(); this.scene.restart({ challenge: true }); });
  }
  private finishChallenge() {
    const { rank, text } = this.grade("challenge");
    this.challenge = false;
    this.feel.audio.playLevelUpSound();
    this.show(`挑戰完成：${rank}`, `${text}\n\n${rank === "S" ? "完美！茶埠的霧都被你打散了。" : "再試一次，少受點傷、跑快一點就能升級。"}\n再找帳房可以重新挑戰。`);
  }
}
