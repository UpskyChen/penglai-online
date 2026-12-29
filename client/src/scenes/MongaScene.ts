import Phaser from "phaser";
import { SoloLevelScene, soloFont as font, soloShipArt, type SoloLevelConfig, type SoloSpot, type SoloSpotArt, type SoloStep } from "../game/soloLevel";
import type { LightZone } from "../game/soloCombat";
import { MONGA_BOSS_ART } from "../game/p11Art";

/**
 * 艋舺（約 1915）: level 5 of the standalone game. 大稻埕's tea house ran out of boards for its tea chests,
 * so the hero brings the shortage slip (slip 4/6) to a timber yard on the 艋舺 river bank.
 * A side-scrolling map (left to right): the river landing, the timber shed (two-level racks), the shoal
 * (a sandbar under the bank, dry only at low water), the broken pier bridge, and the woodworking shop.
 * New here: measuring timber against a slip in 尺／寸／分, fitting joints to mend three gaps in the bridge,
 * and the shared step list (always on screen). Shared play (hero, combat, saves, grading) comes from SoloLevelScene.
 *
 * Progress never goes back: every goal is a save flag that is only ever added. No enemy can touch a goal
 * (the timber, the tablet, the bridge); a refresh rebuilds the world from the flags.
 */

const ANPING_SAVE_KEY = "penglai-anping-solo-v1";
const HUWEI_SAVE_KEY = "penglai-huwei-solo-v1";
const LUKANG_SAVE_KEY = "penglai-lukang-solo-v1";
const DADAOCHENG_SAVE_KEY = "penglai-dadaocheng-solo-v1";
// Keys shared with earlier levels keep the same paths (Phaser textures are shared); new art gets a monga- prefix.
const sheets: [string, string, number, number][] = [
  ["solo-npc-boatman", "p8/npcs/breakwater_scout_idle.png", 80, 80],
  ["solo-npc-chen", "p8/npcs/anping_harbor_clerk_idle.png", 80, 80],
  ["solo-npc-atu", "p8/npcs/archive_curator_idle.png", 80, 80],
  ["solo-npc-ayue", "p8/npcs/lighthouse_apprentice_idle.png", 80, 80],
  ["solo-npc-healer", "p8/npcs/herbalist_lin_idle.png", 80, 80],
  ["monga-drifter", "p8/monsters/archive_drifter_idle.png", 80, 64],
  ["monga-ink", "p8/monsters/ink_sprite_idle.png", 64, 64],
  // P11: what the 漂木怪 splits into at half health (4-frame idle, also used for running).
  ["p11-driftwood-small", "p11/monsters/driftwood_small_idle.png", 96, 64],
  ["solo-rat", "p8/monsters/granary_rat_idle.png", 64, 48],
  ["solo-crab", "p8/monsters/cave_crab_idle.png", 80, 64]
];
const images: [string, string][] = [
  ["monga-bg", "maps/historical/sunken_archive_backplate.png"],
  ["solo-floor-dock", "p8/platforms/dock.png"],
  ["solo-floor-wood", "p8/platforms/wood.png"],
  ["monga-floor-stone", "p8/platforms/stone.png"],
  ["monga-floor-roof", "p8/platforms/roof.png"],
  ["solo-timber", "p8/props/timber_stack.png"],
  ["monga-tablet", "p8/props/timber_tablet.png"],
  ["solo-ledger", "p8/props/ledger_manifest.png"],
  ["solo-cargo-crates", "p8/props/cargo_crates.png"],
  ["monga-sacks", "p8/props/burlap_sacks.png"],
  ["solo-seal", "p9/items/quest_seal.png"]
];
const npc = (key: string, tint?: number): SoloSpotArt => ({ key, height: 56, feet: 0.95, anim: true, tint });

/** Floor tops. The shelf is 110 px up (inside a carrying jump); the step and the sand sit under the bank. */
const Y = { ground: 470, shelf: 360, step: 525, sand: 580 };
/** A spot stands 40 px above the floor top it sits on. */
const on = (floorTop: number) => floorTop - 40;
/** The bank over the shoal, with two holes to drop down to the sand; a low step under each hole leads back up. */
const SHOAL = { minX: 1100, maxX: 1700 };
const SHOAL_GAPS: [number, number][] = [[1160, 1240], [1560, 1640]];
/** The pier bridge. Each gap is 130 px: a jump clears it empty-handed (about 228 px), not while carrying (about 119 px). */
const BRIDGE = { minX: 1700, maxX: 2500 };
const BRIDGE_GAPS: [number, number][] = [[1830, 1960], [2060, 2190], [2290, 2420]];
/** A ledge under the first gap: a fall there lands safely, and a seal hides on it. */
const LEDGE = { minX: 1780, maxX: 2010 };
/** Rope posts on the bridge: they snare the boss. */
const ROPES: LightZone[] = [{ minX: 1985, maxX: 2045 }, { minX: 2205, maxX: 2265 }];
/** Carrying the timber past this point on the bridge wakes the boss. */
const BOSS_TRIGGER_X = 2050;
/** Where the bundled timber waits at the bridge head, and where it comes back to if it slides into the water. */
const PILE = { x: 1730, y: on(Y.ground) };
const BRIDGE_CP = 1720;

/** Lengths in 分 (1 尺 = 10 寸 = 100 分). The game only compares numbers, it never converts to metres. */
type Size = [number, number, number];
const ITEMS: { name: string; size: Size }[] = [
  { name: "箱框料", size: [240, 30, 10] },
  { name: "箱底板", size: [200, 100, 5] },
  { name: "寬板料（茶箱板）", size: [240, 120, 4] }
];
/** What the hero's ruler reads at each pile, and which reading matches the slip. Pile 3 matches nothing. */
const READINGS: { sizes: Size[]; answer: number }[] = [
  { sizes: [[240, 20, 10], [240, 30, 10], [200, 30, 10]], answer: 1 },
  { sizes: [[200, 100, 8], [240, 100, 5], [200, 100, 5]], answer: 2 },
  { sizes: [[240, 100, 4], [240, 120, 8]], answer: 2 }
];
const NO_MATCH = "都對不上，回報掌櫃";
const DIMS = ["長", "寬", "厚"];
/** 分 → "2 尺 4 寸", "4 分", "1 尺 2 寸". */
function length(v: number) {
  const parts = [[Math.floor(v / 100), "尺"], [Math.floor((v % 100) / 10), "寸"], [v % 10, "分"]] as const;
  return parts.filter(([n]) => n > 0).map(([n, u]) => `${n} ${u}`).join(" ") || "0 分";
}
const sizeText = (s: Size) => s.map((v, i) => `${DIMS[i]} ${length(v)}`).join("、");

/** The three gaps: the mortise as seen, and which tenon fits. Joint names are general woodworking words. */
const TENONS = ["燕尾榫（上寬下窄）", "方頭直榫", "圓頭木釘"];
const JOINTS = [
  { mortise: "缺口兩邊的木頭上，挖著上寬下窄的梯形槽。", answer: 0, why: "梯形槽要配上寬下窄的燕尾榫，往下一推就卡住，拉不開。" },
  { mortise: "缺口兩邊的木頭上，各鑿了一個方方正正的方孔。", answer: 1, why: "方孔配方頭直榫，插進去剛剛好。" },
  { mortise: "缺口兩邊的木板上，各鑽了一個小小的圓孔。", answer: 2, why: "圓孔要打進圓頭木釘，把兩塊板子釘在一起。" }
];

const spots: SoloSpot[] = [
  { id: "boatman", x: 120, y: on(Y.ground), label: "船工阿水", color: 0x8cdbd0 },
  { id: "clerk", x: 330, y: on(Y.ground), label: "木料行掌櫃", color: 0xe7a995 },
  { id: "pile0", x: 620, y: on(Y.ground), label: "料堆一", color: 0xc99b50, after: "clerk" },
  { id: "pile1", x: 790, y: on(Y.shelf), label: "料堆二", color: 0xc99b50, after: "clerk" },
  { id: "letter", x: 870, y: on(Y.shelf), label: "夾在料堆裡的信", color: 0xc99b50, after: "clerk" },
  { id: "pile2", x: 1010, y: on(Y.ground), label: "料堆三", color: 0xc99b50, after: "clerk" },
  { id: "raft", x: 1460, y: on(Y.sand), label: "擱淺的木排", color: 0x8a6239, after: "measured" },
  { id: "apprentice", x: 1655, y: on(Y.ground), label: "木作學徒", color: 0x8cdbd0 },
  ...BRIDGE_GAPS.map(([gl], i): SoloSpot => ({ id: `gap${i}`, x: gl - 25, y: on(Y.ground), label: "棧橋缺口", color: 0x5a3a24, after: "tablet" })),
  { id: "timber", x: PILE.x, y: PILE.y, label: "捆好的木料", color: 0x8a6239, after: "joined" },
  { id: "acheh", x: 2650, y: on(Y.ground), label: "木作師阿澈", color: 0xe7a995 },
  { id: "shimu", x: 2770, y: on(Y.ground), label: "師母", color: 0x8cdbd0 },
  { id: "upShip", x: 2950, y: on(Y.ground), label: "上游船班", color: 0x8cdbd0, after: "delivered" }
];
const pileArt = (tint?: number): SoloSpotArt => ({ key: "solo-timber", height: 46, feet: 0.95, tint });
const spotArt: Record<string, SoloSpotArt> = {
  boatman: npc("solo-npc-boatman"),
  clerk: npc("solo-npc-chen", 0xffd6a0),
  apprentice: npc("solo-npc-ayue", 0xc9e8b4),
  acheh: npc("solo-npc-atu", 0xbccbff),
  shimu: npc("solo-npc-healer", 0xf0c8e0),
  pile0: pileArt(),
  pile1: pileArt(0xd8b890),
  pile2: pileArt(0xb89070),
  raft: { key: "solo-cargo-crates", height: 40, feet: 0.96, tint: 0xa08060 },
  timber: { key: "solo-timber", height: 34, feet: 0.95, tint: 0xe0c090 },
  letter: { key: "solo-seal", height: 30, feet: 0.95 },
  upShip: soloShipArt
};
/** Three seals: in the timber shed, on the sand under the bank, on the ledge under the bridge. Hero-centre heights. */
const SEALS: [number, number][] = [[920, Y.ground - 22], [1340, Y.sand - 22], [1895, Y.step - 22]];
/** Grade limits: [max seconds, max hits] for S and A. Copied from 大稻埕 as first guesses, to tune after a playtest. */
const RANK_LIMITS = { story: { S: [600, 3], A: [960, 8] }, challenge: { S: [160, 1], A: [260, 4] } } as const;

/** The main line, in order. The HUD's next step, the panel and the notes all come from this list. */
const STEPS: SoloStep[] = [
  { flag: "clerk", label: "交出茶箱缺料單", hint: "往右走，把茶箱缺料單交給木料行掌櫃" },
  { flag: "measured", label: "量木", hint: "到料堆前按 E，用量尺比對貨單" },
  { flag: "tablet", label: "取回木牌", hint: "等河水退了，從岸上的缺口跳下淺灘，找擱淺的木排" },
  { flag: "joined", label: "配榫修棧橋", hint: "到棧橋缺口按 E，選對榫頭補上橋面" },
  { flag: "boss", label: "扛料過橋、打倒漂木怪", hint: "到棧橋頭扛起捆好的木料，往右過橋" },
  { flag: "delivered", label: "把木料交給阿澈", hint: "把木料扛到工坊，交給木作師阿澈" },
  { flag: "upShip", label: "看上游船班", hint: "到工坊旁的上游船班看下一站" }
];

const MONGA: SoloLevelConfig = {
  sceneKey: "MongaSolo",
  urlLevel: "monga",
  saveKey: "penglai-monga-solo-v1",
  width: 3000,
  height: 720,
  startCheckpoint: 130,
  checkpoints: { 130: "河岸碼頭", 560: "木料倉", 1120: "淺灘岸上", [BRIDGE_CP]: "棧橋頭", 2560: "木作工坊" },
  checkpointY: { 130: Y.ground - 60, 560: Y.ground - 60, 1120: Y.ground - 60, [BRIDGE_CP]: Y.ground - 60, 2560: Y.ground - 60 },
  sheets,
  images,
  bosses: [MONGA_BOSS_ART],
  spots,
  spotArt,
  tags: SEALS,
  // The river: low (the sandbar is dry) for 24 s, high for 12 s. First guess, copied from 鹿港's mudflat.
  tide: { period: 36000, lowMs: 24000, lowY: 690, highY: 550 },
  rankLimits: RANK_LIMITS,
  steps: STEPS,
  keyHint: "A/D 移動 · W/空白 跳躍 · E 互動／扛放木料 · K 攻擊 · J 技能 · L/Shift 閃避 · Q 筆記 · R 回檢查點 · M 靜音"
};

export class MongaScene extends SoloLevelScene {
  private carrying = false;
  private carryArt?: Phaser.GameObjects.Graphics;
  private lastGround = { x: 0, y: 0 };
  private bridgeArt: Phaser.GameObjects.Graphics[] = [];
  private pileMisses = new Map<number, number>();
  private challengeBossDown = false;
  private numKeys!: Phaser.Input.Keyboard.Key[];
  /** The dialog whose numbered buttons 1–3 answer, and what they do. */
  private choiceDialog?: Phaser.GameObjects.Container;
  private choicePick?: (i: number) => void;
  private choiceCount = 0;
  constructor() { super(MONGA); }

  init(data?: { challenge?: boolean }) {
    super.init(data);
    this.carrying = false; this.carryArt = undefined;
    this.bridgeArt = [];
    this.pileMisses.clear();
    this.challengeBossDown = false;
    this.choiceDialog = undefined; this.choicePick = undefined;
  }

  create() {
    super.create();
    this.numKeys = Object.values(this.input.keyboard!.addKeys("ONE,TWO,THREE") as Record<string, Phaser.Input.Keyboard.Key>);
    this.lastGround = { x: this.hero.x, y: this.spawnY() + 40 };
    this.carryArt = this.add.graphics().setDepth(9).setVisible(false);
    this.drawBundle(this.carryArt, 0, 0);
    // The units, always in the corner (the plan's 1 尺 = 10 寸 line).
    this.add.text(942, 12, "1 尺 = 10 寸・1 寸 = 10 分", { fontFamily: font, fontSize: "14px", color: "#ffe6a8", backgroundColor: "#102a2e", padding: { x: 8, y: 4 } }).setOrigin(1, 0).setScrollFactor(0).setDepth(30);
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
    // Carrying the timber onto the middle of the bridge wakes the boss.
    if (!this.dialog && !this.challenge && this.carrying && !this.has("bossMet") && this.hero.x > BOSS_TRIGGER_X) this.meetBoss();
  }

  // ---- Map ----
  protected buildWorld() {
    if (this.art("monga-bg")) {
      // 1300 px wide covers the 960 px view plus 15% of the camera's 2040 px pan; 732 px tall covers 30% of its 180 px climb.
      this.add.image(0, 0, "monga-bg").setOrigin(0).setDisplaySize(1300, 732).setScrollFactor(0.15, 0.3).setDepth(-20);
      this.add.rectangle(0, 0, 960, 540, 0x102a2e, 0.3).setOrigin(0).setScrollFactor(0).setDepth(-19);
    }
    // The river: under the landing, the shoal (with its sand bed) and the bridge.
    this.add.rectangle(0, Y.ground + 24, 450, 720 - Y.ground, 0x205b66, 0.6).setOrigin(0).setDepth(-8);
    this.add.rectangle(SHOAL.minX, Y.sand + 24, SHOAL.maxX - SHOAL.minX, 720 - Y.sand, 0x8a7a58, 0.9).setOrigin(0).setDepth(-8);
    this.add.rectangle(BRIDGE.minX, Y.ground + 24, BRIDGE.maxX - BRIDGE.minX, 720 - Y.ground, 0x205b66, 0.6).setOrigin(0).setDepth(-8);
    // Shown as a fading banner (it used to be painted on the map, under the HUD).
    this.showTitle("艋舺・對不上的木料");
    this.add.text(32, 170, "約 1915 年｜淡水河岸的木料行", { fontFamily: font, fontSize: "18px", color: "#bad6cd", stroke: "#102a2e", strokeThickness: 4 });
    this.drawBoat(70, Y.ground + 30);
    this.building(470, 1090, Y.ground, 220, 0x7a5a3a, "木料倉");
    this.building(2520, 3000, Y.ground, 190, 0x8a6a4a, "木作工坊");
    // Floors, left to right.
    this.floor(0, 450, Y.ground, "solo-floor-dock");
    this.floor(450, SHOAL.minX, Y.ground, "solo-floor-wood");
    this.floor(700, 900, Y.shelf, "solo-floor-wood");
    let left = SHOAL.minX;
    for (const [gl, gr] of SHOAL_GAPS) { this.floor(left, gl, Y.ground, "monga-floor-stone"); this.floor(gl - 10, gr + 10, Y.step, "solo-floor-wood"); left = gr; }
    this.floor(left, SHOAL.maxX, Y.ground, "monga-floor-stone");
    this.floor(SHOAL.minX + 10, SHOAL.maxX - 10, Y.sand, "monga-sand");
    this.drawSand(SHOAL.minX + 10, SHOAL.maxX - 10);
    left = BRIDGE.minX;
    for (const [gl, gr] of BRIDGE_GAPS) { this.floor(left, gl, Y.ground, "solo-floor-dock"); left = gr; }
    this.floor(left, BRIDGE.maxX, Y.ground, "solo-floor-dock");
    BRIDGE_GAPS.forEach((_, i) => { if (this.has(`gap${i}`)) this.patchGap(i); else this.drawGap(i); });
    this.drawPilings();
    this.floor(LEDGE.minX, LEDGE.maxX, Y.step, "solo-floor-wood");
    this.floor(BRIDGE.maxX, 3000, Y.ground, "solo-floor-wood");
    for (const z of ROPES) this.drawRopePost(z);
    this.createWater();
    const sign = (x: number, y: number, text: string) => this.add.text(x, y, text, { fontFamily: font, fontSize: "16px", color: "#ffe6a8", backgroundColor: "#16332e" });
    sign(470, 420, "木料倉 →");
    sign(705, 325, "料架二層");
    sign(1105, 420, "淺灘 ↓ 水退才下得去");
    sign(1705, 420, "棧橋 →");
    sign(2525, 420, "木作工坊");
  }
  /** A building drawn in code until there is art: wall, windows and a name board. */
  private building(left: number, right: number, floorTop: number, height: number, color: number, name: string) {
    const g = this.add.graphics().setDepth(-6);
    g.fillStyle(color, 0.9).fillRect(left, floorTop - height, right - left, height);
    g.fillStyle(0x203b3c, 0.8);
    for (let x = left + 40; x < right - 40; x += 110) g.fillRect(x, floorTop - height + 40, 30, 40);
    this.add.text((left + right) / 2, floorTop - height + 8, name, { fontFamily: font, fontSize: "16px", color: "#fff0cc", backgroundColor: "#3d2f2a" }).setOrigin(0.5, 0).setDepth(-5);
  }
  /** The sandbar's top, drawn as a pale strip with ripples (there is no sand tile yet). */
  private drawSand(left: number, right: number) {
    const g = this.add.graphics().setDepth(1);
    g.fillStyle(0xc8b080).fillRect(left, Y.sand, right - left, 14);
    g.lineStyle(2, 0x9a8458, 0.9);
    for (let x = left + 8; x < right - 10; x += 22) g.lineBetween(x, Y.sand + 7, x + 10, Y.sand + 5);
  }
  /** Wooden posts under the bridge deck. */
  private drawPilings() {
    const g = this.add.graphics().setDepth(-7);
    g.fillStyle(0x4a3420, 0.95);
    for (let x = BRIDGE.minX + 20; x < BRIDGE.maxX; x += 90) {
      if (BRIDGE_GAPS.some(([gl, gr]) => x > gl - 8 && x < gr + 8)) continue;
      g.fillRect(x, Y.ground + 20, 12, 720 - Y.ground);
    }
  }
  /** An unmended gap: broken plank ends on both sides. */
  private drawGap(i: number) {
    const [gl, gr] = BRIDGE_GAPS[i];
    const g = this.add.graphics().setDepth(2);
    g.fillStyle(0x6b4a2e);
    g.fillTriangle(gl, Y.ground, gl + 22, Y.ground + 6, gl, Y.ground + 20);
    g.fillTriangle(gr, Y.ground, gr - 18, Y.ground + 10, gr, Y.ground + 22);
    this.bridgeArt[i] = g;
  }
  /** A mended gap: a solid plank floor that stays (its flag is saved). */
  private patchGap(i: number) {
    const [gl, gr] = BRIDGE_GAPS[i];
    this.bridgeArt[i]?.destroy();
    this.floor(gl, gr, Y.ground, "solo-floor-wood");
    const g = this.add.graphics().setDepth(2);
    g.fillStyle(0xe0c090).fillRect((gl + gr) / 2 - 10, Y.ground + 4, 20, 8);
    this.bridgeArt[i] = g;
  }
  private drawRopePost(z: LightZone) {
    const g = this.add.graphics().setDepth(1);
    g.fillStyle(0x5a3a24).fillRect(z.minX + 4, Y.ground - 46, 10, 46).fillRect(z.maxX - 14, Y.ground - 46, 10, 46);
    g.lineStyle(3, 0xd8c08a, 0.95);
    for (let k = 0; k < 3; k++) g.lineBetween(z.minX + 9, Y.ground - 40 + k * 12, z.maxX - 9, Y.ground - 34 + k * 12);
    this.add.text((z.minX + z.maxX) / 2, Y.ground + 30, "繩索樁", { fontFamily: font, fontSize: "13px", color: "#ffe6a8" }).setOrigin(0.5).setDepth(1);
  }
  /** The river boat the hero came in on, drawn in code until there is art. */
  private drawBoat(x: number, y: number) {
    const g = this.add.graphics().setDepth(3);
    g.fillStyle(0x6b4a2e).fillPoints([new Phaser.Geom.Point(x - 60, y - 10), new Phaser.Geom.Point(x + 60, y - 10), new Phaser.Geom.Point(x + 44, y + 12), new Phaser.Geom.Point(x - 44, y + 12)], true);
    g.lineStyle(3, 0x3a2a1a).lineBetween(x - 60, y - 10, x + 60, y - 10);
    g.lineStyle(3, 0x8a7258).lineBetween(x + 30, y - 10, x + 30, y - 60);
  }
  protected placeProps() {
    if (this.art("monga-sacks")) this.add.image(400, Y.ground + 2, "monga-sacks").setOrigin(0.5, 1).setScale(0.4).setDepth(-4);
    if (this.art("solo-cargo-crates")) this.add.image(2880, Y.ground + 2, "solo-cargo-crates").setOrigin(0.5, 1).setScale(0.45).setDepth(-4);
    if (this.art("solo-timber")) for (const x of [520, 1060]) this.add.image(x, Y.ground + 2, "solo-timber").setOrigin(0.5, 1).setScale(0.5).setAlpha(0.8).setDepth(-4);
    const t = this.timberAt();
    this.moveSpot("timber", t.x, t.y);
    this.updateLabels();
  }
  protected shown(s: SoloSpot) {
    if (s.id === "timber" && (this.carrying || this.has("delivered") || this.challenge)) return false;
    if (s.id.startsWith("gap") && this.has(s.id)) return false;
    return super.shown(s);
  }

  // ---- Enemies (none of them can touch a goal: they only bump the hero) ----
  protected spawnFoes() {
    for (const [x, minX, maxX] of [[700, 560, 780], [960, 900, 1090]]) {
      const body = this.art("solo-rat")
        ? this.add.sprite(x, Y.ground, "solo-rat").setOrigin(0.5, 0.92).setScale(0.75).play("solo-rat-idle")
        : this.add.rectangle(x, Y.ground, 36, 28, 0xb07a5a).setStrokeStyle(2, 0xf0bac1);
      this.foes.add({ kind: "rat", name: "木料倉鼠", body, hp: 3, minX, maxX, floorY: Y.ground, facesLeft: true, tint: 0xd8b890 });
    }
    for (const [x, minX, maxX] of [[1320, 1130, 1450], [1600, 1480, 1680]]) {
      const body = this.art("solo-crab")
        ? this.add.sprite(x, Y.sand, "solo-crab").setOrigin(0.5, 0.92).setScale(0.7).play("solo-crab-idle")
        : this.add.rectangle(x, Y.sand, 40, 26, 0xc77a52).setStrokeStyle(2, 0xf0a878);
      this.foes.add({ kind: "crab", name: "河蟹", body, hp: 5, minX, maxX, floorY: Y.sand, lowTideOnly: true });
    }
    for (const [x, minX, maxX] of [[1330, 1250, 1450], [1500, 1420, 1550]]) {
      const body = this.art("monga-drifter")
        ? this.add.sprite(x, Y.ground, "monga-drifter").setOrigin(0.5, 0.94).setScale(0.62).play("monga-drifter-idle")
        : this.add.rectangle(x, Y.ground, 30, 40, 0xd8c3a0).setStrokeStyle(2, 0x8a7258);
      this.foes.add({ kind: "puppet", name: "漂冊", body, hp: 4, minX, maxX, floorY: Y.ground });
    }
    this.spawnInk(2600);
    if ((this.has("bossMet") && !this.has("boss")) || this.challenge) this.spawnBoss();
  }
  private spawnInk(x: number) {
    const y = Y.ground;
    const body = this.art("monga-ink")
      ? this.add.sprite(x, y, "monga-ink").setOrigin(0.5, 0.8).setScale(0.7).play("monga-ink-idle")
      : this.add.rectangle(x, y, 26, 26, 0x403850, 0.8).setStrokeStyle(2, 0xb0a8d0);
    this.foes.add({ kind: "wisp", name: "墨點", body, hp: 3, minX: x - 140, maxX: x + 140, floorY: y, minY: y - 70, maxY: y });
  }
  private spawnBoss() {
    const art = this.bossArt(MONGA_BOSS_ART, 2420, Y.ground);
    const body = art?.body ?? this.add.rectangle(2420, Y.ground, 64, 60, 0x6a5a4a).setStrokeStyle(3, 0xe0c090);
    const name = "漂木怪";
    this.foes.add({ kind: "guardian", name, body, hp: 34, minX: 1975, maxX: 2490, floorY: Y.ground, ...art?.fit,
      lights: () => ROPES,
      engageNotice: `${name}：「跳！」會滾圓木過來，跳過去；閃紅「!」會橫撞，按 L 閃避`,
      moves: {
        far: ["dash", "logRoll"], near: ["logRoll", "dash"],
        split: { name: "小漂木", notice: `${name}裂成兩塊小漂木，跑得更快了！兩塊都打倒才算過關`, make: x => this.driftwoodPiece(x) }
      },
      enrageNotice: `河水漲上來了，${name}變兇了！`,
      calmNotice: `水退了，${name}慢下來了，趁現在！`,
      stunNotice: `${name}被繩索樁纏住了！趁現在猛攻（傷害加倍）`,
      onDefeat: () => {
        if (this.challenge) { this.challengeBossDown = true; this.notify("漂木怪沉回河裡了！快到工坊找阿澈停錶"); return; }
        this.award("boss", 40);
        this.time.delayedCall(450, () => this.show("橋上清出來了", "漂木怪散成一堆濕木片，沉回河裡，不會再出來了。\n工坊門口的阿澈朝你招手：「料呢？扛過來給我看看。」\n\n把放下的木料扛起來，交給木作師阿澈。"));
      } });
  }
  /** One half of the split 漂木怪: P11 small driftwood (feet on row 60 of 64, ~76 px drawn), or a stand-in block. */
  private driftwoodPiece(x: number) {
    if (this.art("p11-driftwood-small")) {
      const body = this.add.sprite(x, Y.ground, "p11-driftwood-small").setOrigin(0.5, 60 / 64).play("p11-driftwood-small-idle");
      return { body, bodyHalfWidth: 48, strikeHalfWidth: 54 };
    }
    return { body: this.add.rectangle(x, Y.ground, 48, 36, 0x6a5a4a).setStrokeStyle(3, 0xe0c090) };
  }
  private meetBoss() {
    this.award("bossMet");
    this.dropTimber();
    this.spawnBoss();
    this.cameras.main.shake(200, 0.008);
    this.show("橋上的漂木怪", "你扛著木料走到橋中段，河裡的漂流木忽然翻上橋面，堆成一個大怪物：\n漂木怪（虛構）。你先把木料放下了。\n\n把它引到橋上兩處「繩索樁」，它會被纏住 3 秒，這時打它傷害加倍。\n河水漲時它比較兇，水退時比較好打。");
  }

  // ---- Carrying the timber ----
  protected moveScale() { return this.carrying ? 0.65 : 1; }
  protected jumpScale() { return this.carrying ? 0.8 : 1; }
  protected canAttack() { return !this.carrying; }
  protected onBlockedAttack() { this.notify(this.ui("扛著木料不能攻擊：按 E 先放下", "扛著木料不能攻擊：按「互動」先放下")); }
  protected onDodge() { if (this.carrying) this.dropTimber("閃避時把木料放下了"); }
  protected onHurt() { if (this.carrying) this.dropTimber("被撞到了，木料掉在地上"); }
  protected interactIdle() { if (this.carrying) this.dropTimber(); }
  protected respawn(reason?: string) {
    const carried = this.carrying;
    super.respawn(reason);
    this.carrying = false;
    // Kinder than leaving it behind: while the boss is up (or if it was in hand) the timber is set beside the hero.
    const bossUp = this.has("bossMet") && !this.has("boss");
    if (!this.has("joined") || this.has("delivered") || this.challenge || !(carried || bossUp)) return;
    if (this.spawnX() >= BRIDGE_CP) { this.placeTimber(this.spawnX() + 40, this.spawnY() + 20); this.notify("木料也搬回來了，就放在你旁邊"); }
    else this.placeTimber(PILE.x, PILE.y);
  }
  /** Where the timber lies: the saved flag `timber@x,y`, else the pile at the bridge head. */
  private timberAt() {
    const f = this.progress.flags.find(v => v.startsWith("timber@"));
    if (f) {
      const [x, y] = f.slice(7).split(",").map(Number);
      if (Number.isFinite(x) && Number.isFinite(y)) return { x, y };
    }
    return { ...PILE };
  }
  private placeTimber(x: number, y: number) {
    this.progress.flags = this.progress.flags.filter(v => !v.startsWith("timber@"));
    this.progress.flags.push(`timber@${Math.round(x)},${Math.round(y)}`);
    this.save();
    this.moveSpot("timber", x, y);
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
    // The saved spot stays where it was picked up, so a refresh while carrying finds it there (never lost).
    this.carrying = true; this.updateLabels();
    this.notify(this.ui("扛起木料：走得慢、跳得低、不能攻擊。按 E 放下", "扛起木料：走得慢、跳得低、不能攻擊。按「互動」放下"));
  }
  private dropTimber(why?: string) {
    this.carrying = false;
    // Set down where the hero last stood on a floor. Below the bank or the bridge counts as the water:
    // the boatman fishes it out and puts it back at the bridge head, so it is never lost.
    if (this.lastGround.y > Y.ground) {
      this.placeTimber(PILE.x, PILE.y);
      this.notify("木料滑進水裡，船工把它撈回棧橋頭了");
      return;
    }
    this.placeTimber(this.lastGround.x, this.lastGround.y - 20);
    if (why) this.notify(why);
  }
  /** A bundle of boards, drawn in code: three planks and two ropes. */
  private drawBundle(g: Phaser.GameObjects.Graphics, cx: number, cy: number) {
    g.fillStyle(0xc89a60).fillRect(cx - 26, cy - 12, 52, 8).fillRect(cx - 24, cy - 4, 50, 8).fillRect(cx - 26, cy + 4, 52, 8);
    g.lineStyle(2, 0x6a4a2a).strokeRect(cx - 26, cy - 12, 52, 24);
    g.lineStyle(3, 0xe8d8a8).lineBetween(cx - 12, cy - 13, cx - 12, cy + 13).lineBetween(cx + 12, cy - 13, cx + 12, cy + 13);
  }

  // ---- Measuring timber ----
  private measuredCount() { return READINGS.filter((_, i) => this.has(`pile${i}`)).length; }
  /** Answer buttons stacked down the dialog; 1–3 on the keyboard pick them too. `mark` lights the answer after two misses. */
  private choices(options: string[], pick: (i: number) => void, mark = -1) {
    this.choiceDialog = this.dialog; this.choicePick = pick; this.choiceCount = options.length;
    options.forEach((o, i) => {
      const lit = i === mark;
      const b = this.add.text(100, 292 + i * 50, `${this.ui(`${i + 1}. `, "")}${o}${lit ? " ★" : ""}`, { fontFamily: font, fontSize: "21px", color: lit ? "#102a2e" : "#f2d5a0", backgroundColor: lit ? "#e8c070" : "#35524c", padding: { x: 14, y: 10 } }).setInteractive({ useHandCursor: true });
      b.on("pointerdown", () => pick(i));
      this.addToDialog(b);
    });
  }
  private measurePile(i: number, why = "") {
    if (this.has(`pile${i}`)) { this.notify("這堆已經量過了"); return; }
    const item = ITEMS[i];
    const r = READINGS[i];
    const misses = this.pileMisses.get(i) ?? 0;
    const options = r.sizes.map(s => `量到：${sizeText(s)}`);
    if (i === 2) options.push(NO_MATCH);
    const hint = misses >= 2 ? "提示：亮起來的那個就是答案。" : i === 2 && misses >= 1 ? "如果都對不上，也是一種答案。" : "";
    this.show(`料堆${i + 1}｜量木（${this.measuredCount() + 1}/3）`, `${why ? `${why}\n` : ""}貨單：${item.name}　${sizeText(item.size)}\n哪一個量到的跟貨單完全一樣？${hint}`);
    this.choices(options, pick => {
      if (pick === r.answer) { this.pileDone(i); return; }
      this.pileMisses.set(i, misses + 1);
      const got = r.sizes[pick];
      const d = DIMS.findIndex((_, k) => got[k] !== item.size[k]);
      this.measurePile(i, `掌櫃：「再量一次，${DIMS[d]}差了 ${length(Math.abs(got[d] - item.size[d]))}。」不扣任何獎勵。`);
    }, misses >= 2 ? r.answer : -1);
  }
  private pileDone(i: number) {
    this.award(`pile${i}`, 5);
    if (this.measuredCount() < 3) {
      this.closeDialog();
      this.notify(i === 2 ? "記下了：倉裡沒有這種料。再量剩下的料堆" : `對上了（${this.measuredCount()}/3）`);
      return;
    }
    this.award("measured", 20);
    this.show("掌櫃｜翻帳", "「都量好了？第三種寬板料，倉裡怎麼量都對不上……我翻翻帳。」\n「這批本來從上游撐下來，船卡在淺灘了。這幾年河底越來越淺，大船進不來。」\n「等河水退了，你下淺灘去，把木排上的木牌拿回來，我才知道這批料的尺寸。」\n\n岸上有兩個缺口可以跳下淺灘；漲水前要爬回岸上。（台詞是遊戲情節）");
  }

  // ---- The tablet on the shoal ----
  private takeTablet() {
    if (!this.has("measured")) { this.show("擱淺的木排", "一排木料擱在沙洲上。先回木料倉幫掌櫃量料。"); return; }
    if (this.has("tablet")) { this.show("擱淺的木排", "木牌已經拿到了。料太重，船工會等水漲時撐回去。"); return; }
    this.award("tablet", 15);
    this.show("木牌｜取回了", `木排上綁著一塊木牌：\n寬板料　${sizeText(ITEMS[2].size)}　來處：上游\n就是茶箱缺的那批料！料太重搬不動，船工會等水漲時撐回去。\n\n掌櫃說，料到了要送去棧橋另一頭的木作工坊，可是棧橋斷了三處。\n先爬回岸上，往右去修棧橋。`);
    if (this.art("monga-tablet")) this.addToDialog(this.add.image(830, 200, "monga-tablet").setScale(0.9));
  }

  // ---- Mending the bridge ----
  private jointCount() { return BRIDGE_GAPS.filter((_, i) => this.has(`gap${i}`)).length; }
  private fixGap(i: number, why = "") {
    if (this.has(`gap${i}`)) return;
    const j = JOINTS[i];
    this.show(`棧橋缺口｜配榫（${this.jointCount() + 1}/3）`, `${why ? `${why}\n` : ""}${j.mortise}\n要拿哪一種榫頭補上？（榫頭樣子是遊戲簡化版）`);
    if (this.art("monga-tablet")) this.addToDialog(this.add.image(840, 190, "monga-tablet").setScale(0.6));
    this.choices(TENONS, pick => {
      if (pick !== j.answer) { this.fixGap(i, "學徒：「卡不進去，換一個。」不扣任何獎勵。"); return; }
      this.award(`gap${i}`, 10);
      this.patchGap(i);
      this.updateLabels();
      this.feel.audio.playVolumePreview();
      this.cameras.main.shake(100, 0.003);
      if (this.jointCount() < 3) { this.closeDialog(); this.notify(`補上一段橋面（${this.jointCount()}/3）。${j.why}`); return; }
      this.award("joined", 20);
      this.placeTimber(PILE.x, PILE.y);
      this.show("棧橋修好了", `${j.why}\n三處缺口都補好，棧橋通到工坊了！\n掌櫃把量好的兩種料捆成一捆，放在棧橋頭：「扛過去給工坊的阿澈。」\n\n扛著走得慢、跳得低、不能攻擊；被撞到或閃避會把料放下，再撿起來就好。\n料掉進水裡，船工會撈回棧橋頭，不會不見。`);
    });
  }

  // ---- Story, HUD and notes ----
  protected onReady() {
    if (this.challenge) { this.notify("計時挑戰開始！穿過木料倉和淺灘岸，擊退棧橋上的漂木怪，再到阿澈那裡停錶"); return; }
    if (!this.has("intro")) {
      this.award("intro");
      this.show("艋舺（約 1915）・對不上的木料", `你帶著大稻埕的茶箱缺料單（單據 4/6）來到艋舺。茶行缺的封箱木板，要在這裡調。\n阿水的船停在河岸碼頭。往右走，找木料行掌櫃。\n\n左上角的步驟清單會一直告訴你下一步；地圖各處藏著 3 枚印記。\n年代背景取材自史料；角色、貨單、怪物與機關為虛構。\n\n這是單機網頁版：進度會自動儲存在這個瀏覽器，${this.ui("按 Q 開筆記", "點「筆記」")}可以備份存檔。`);
    }
  }
  protected hudText(low: boolean, warning: boolean) {
    const clock = this.challenge ? `   ⏱ ${(this.runMs / 1000).toFixed(1)} 秒` : "";
    const secs = this.tideSecondsLeft(low);
    const river = warning ? `⚠ ${secs} 秒後漲水：在淺灘的話快爬回岸上` : low ? `河水退了：淺灘露出來（剩 ${secs} 秒）` : `河水漲著：淺灘淹在水裡（${secs} 秒後退）`;
    return `艋舺${this.challenge ? "・計時挑戰" : ""}   體力 ${this.hp}/100   金幣 ${this.progress.gold}   印記 ${this.tagCount()}/3${clock}\n${river}\n${this.objective()}   ｜${this.storageMessage}`;
  }
  protected tideWarning(warning: boolean) {
    if (warning && this.hero.y > Y.ground + 30) this.notify("快漲水了！從缺口下的矮台爬回岸上");
  }
  protected checkpointAt(grounded: boolean) {
    if (!grounded) return 0;
    const { x, y } = this.hero;
    if (!(y > Y.ground - 50 && y < Y.ground)) return 0;
    if (x < 200) return 130;
    if (x > 520 && x < 620) return 560;
    if (x > SHOAL.minX && x < SHOAL_GAPS[0][0]) return 1120;
    if (x > 1680 && x < 1790) return BRIDGE_CP;
    if (x > 2520 && x < 2620) return 2560;
    return 0;
  }
  protected tagPickedText(n: number, total: number) { return `撿到印記 ${n}/${total}（+5 金幣）`; }
  protected tagsDoneText() { return "印記全部找齊！額外獲得 30 金幣"; }
  protected stepLabel(step: SoloStep) {
    if (step.flag === "measured") return `量木（${this.measuredCount()}/3）`;
    if (step.flag === "joined") return `配榫修棧橋（${this.jointCount()}/3）`;
    return step.label;
  }
  protected stepHint(step: SoloStep) {
    switch (step.flag) {
      case "measured": {
        const left = 3 - this.measuredCount();
        const trap = this.has("pile0") && this.has("pile1") ? "。第三堆如果都對不上，也是一種答案" : "";
        return `到料堆前按 ${this.ui("E", "互動")}，用量尺比對貨單（還差 ${left} 種）${trap}`;
      }
      case "tablet":
        return this.tide < this.level.tide.lowMs ? "河水退了：從岸上的缺口跳下淺灘，找擱淺的木排" : `河水漲著：等水退了再下淺灘（${this.tideSecondsLeft(false)} 秒）`;
      case "joined": return `到棧橋缺口按 ${this.ui("E", "互動")}，選對榫頭補上橋面（還差 ${3 - this.jointCount()} 處）`;
      case "boss":
        if (this.has("bossMet")) return this.carrying ? "先把木料放下，打倒漂木怪再扛" : "把漂木怪引進繩索樁，河水退時趁機打";
        return this.carrying ? "扛著木料往右過橋，到工坊找阿澈" : "到棧橋頭扛起捆好的木料，往右過橋";
      case "delivered": return this.carrying ? "把木料扛到工坊，交給木作師阿澈" : "把放在地上的木料扛起來，交給阿澈";
      default: return step.hint;
    }
  }
  /** A flag from an earlier level's save, read without writing to it. */
  private otherSave(key: string, flag: string) {
    try { return !!JSON.parse(localStorage.getItem(key) || "null")?.flags?.includes?.(flag); }
    catch { return false; }
  }
  protected showNotes() {
    const slips = [
      this.otherSave(ANPING_SAVE_KEY, "huweiCrate") ? "1/6 已收集" : "1/6 還沒拿到",
      this.otherSave(HUWEI_SAVE_KEY, "signed") ? "2/6 已收集" : "2/6 還沒拿到",
      this.otherSave(LUKANG_SAVE_KEY, "settled") ? "3/6 已收集" : "3/6 還沒拿到",
      this.otherSave(DADAOCHENG_SAVE_KEY, "shortage") ? "4/6 茶箱缺料單" : "4/6 還沒拿到",
      this.has("slip5") ? "5/6 木料貨單（來處：大嵙崁）" : "5/6 還沒拿到"
    ].join("・");
    const letter = this.has("returned") ? "已交給師母" : this.has("letter") ? "已找到，請交給工坊的師母" : this.has("clerk") ? "夾在木料倉的料堆裡" : "—";
    this.show("探索筆記", `${this.stepList()}\n家書：${letter}　印記：${this.tagCount()}/3　評等：故事 ${this.bestRank("rank") ?? "—"}・計時 ${this.bestRank("challengeRank") ?? "—"}\n單據：${slips}\n史料背景：艋舺沿淡水河岸發展，河運帶來木料，量木、製材、榫卯由不同工匠分工。\n角色、貨單、單位用法、怪物與機關皆屬虛構。進度只存在此瀏覽器。`);
  }
  protected objective() {
    if (this.challenge) return this.challengeBossDown ? "計時挑戰：到工坊找阿澈停錶" : "計時挑戰：擊退棧橋上的漂木怪";
    return this.nextStep() || "艋舺篇完成！可以找印記、送家書，或找阿澈挑戰計時";
  }
  protected interact(id: string) {
    if (id.startsWith("pile")) {
      if (!this.has("clerk")) { this.show("料堆", "一堆堆木料，每堆掛著一塊木牌。先去碼頭找木料行掌櫃。"); return; }
      this.measurePile(Number(id.slice(4)));
      return;
    }
    if (id.startsWith("gap")) {
      if (this.challenge) return;
      if (!this.has("tablet")) { this.show("棧橋缺口", "棧橋斷了一截，底下就是河水。先把淺灘上的木牌拿回來。"); return; }
      this.fixGap(Number(id.slice(3)));
      return;
    }
    switch (id) {
      case "boatman":
        this.award(id);
        this.show("船工阿水｜艋舺河岸", this.has("delivered")
          ? "料送到了？要追這批料的源頭，得逆水上大嵙崁。上游的船班在工坊旁邊。\n\n想回大稻埕的話，隨時找我。"
          : "這裡是艋舺的河岸，上游撐下來的木料都在這裡上岸。\n木料行的掌櫃就在旁邊。\n\n想回大稻埕的話，隨時找我。");
        this.dialogButton("搭船回大稻埕", 330, 382, () => { this.feel.clear(); this.scene.start("DadaochengSolo"); });
        break;
      case "clerk":
        if (!this.has("clerk")) {
          this.award(id);
          this.show("木料行掌櫃｜茶箱缺料單", `「大稻埕茶行又催了？箱板的尺寸寫得清清楚楚，倉裡的料就是對不上。」\n他把缺料單上的三種料抄成貨單給你：\n${ITEMS.map(it => `・${it.name}　${sizeText(it.size)}`).join("\n")}\n「你幫我拿量尺一堆一堆量。木料倉就在右邊，第二堆在料架上層。」`);
          break;
        }
        this.show("木料行掌櫃", !this.has("measured") ? `貨單上三種料，還有 ${3 - this.measuredCount()} 堆沒量。${this.ui("按 Q ", "點「筆記」")}可以看步驟。`
          : !this.has("tablet") ? "等河水退了，下淺灘把木排上的木牌拿回來。"
            : !this.has("joined") ? "木牌拿到了？好。料要送去工坊，先把斷掉的棧橋修好。"
              : !this.has("delivered") ? "料捆好了，在棧橋頭。扛過去給阿澈。" : "茶箱板有著落了，大稻埕那邊可以交貨了。");
        break;
      case "letter":
        if (this.has(id)) { this.show("夾在料堆裡的信", "信已經收好了，交給工坊的師母吧。"); break; }
        this.award(id, 10);
        this.show("夾在料堆裡的信｜可選探索", "信上寫著：『師母：上游的料還在等水，我在這邊一切都好，不用擔心。師傅的鑿子我帶著。』\n\n這是虛構文本。帶到棧橋另一頭的木作工坊，交給師母。");
        break;
      case "raft": this.takeTablet(); break;
      case "apprentice":
        this.award(id);
        this.show("木作學徒", !this.has("tablet") ? "棧橋斷了三處，工坊的人都繞遠路。等掌櫃那邊的事辦好，再來修橋吧。"
          : !this.has("joined") ? "榫頭要對得上榫眼，不用一根釘子也卡得牢。先看榫眼是什麼形狀。\n（榫卯的說法是遊戲簡化版）"
            : "橋修好了！以後扛料過去就方便了。");
        break;
      case "timber":
        if (this.carrying) { this.notify("你手上已經扛著木料了"); break; }
        this.pickUp();
        break;
      case "acheh":
        if (this.challenge) { if (!this.challengeBossDown) { this.show("還不能停錶", "先擊退棧橋上的漂木怪，再來找阿澈停錶。"); break; } this.finishChallenge(); break; }
        if (this.has("delivered")) { this.offerChallenge(); break; }
        if (this.carrying) {
          if (!this.has("boss")) { this.show("木作師阿澈", "漂木怪還在橋上！先把料放下，打倒牠再說。"); break; }
          this.carrying = false;
          this.deliver();
          break;
        }
        this.show("木作師阿澈", !this.has("joined") ? "棧橋斷了，料過不來。掌櫃那邊還在等吧。" : "料呢？扛過來給我看看。");
        break;
      case "shimu":
        if (this.has("letter") && !this.has("returned")) {
          this.award("returned", 20);
          this.show("師母｜學徒的信", "師母讀完信，嘆了口氣：「他去上游押料，三個月沒回來了。人沒事就好。」\n「你要是往上游去，幫我看看他。」\n\n支線完成，獲得 20 金幣。（信與人物都是虛構）");
          break;
        }
        this.show("師母", this.has("returned") ? "謝謝你送信來。上游的船班就在旁邊。" : "我家學徒去上游押料，好久沒消息了。");
        break;
      case "upShip":
        this.award(id);
        this.show("下一站：大嵙崁（1920 年代）", "往上游的船班要到大嵙崁。\n木料貨單上的來處，寫的就是大嵙崁。\n\n大嵙崁關卡製作中，敬請期待。\n艋舺的任務、印記與金幣都已保存，可以留下來繼續探索。\n\n船班與航程是遊戲情節。");
        break;
    }
  }
  private deliver() {
    this.award("delivered", 20);
    this.award("slip5");
    const graded = this.grade("story").text;
    this.award("clear", 50);
    this.feel.audio.playLevelUpSound();
    this.show("木料貨單｜單據 5/6", `阿澈驗了料：「尺寸都對。茶箱板今晚就能趕出來。」\n他開了一張木料貨單給你：品項、尺寸、經手人都寫好了，\n來處一欄寫著「大嵙崁」，備註「同船附樟腦」。\n「要追這批料的源頭，得逆水上大嵙崁。」\n\n${graded}\n印記 ${this.tagCount()}/3。再找阿澈可以挑戰計時模式。角色、貨單與怪物都是虛構。`);
    if (this.art("solo-ledger")) this.addToDialog(this.add.image(830, 150, "solo-ledger").setScale(1.1));
  }
  private offerChallenge() {
    const l = RANK_LIMITS.challenge;
    this.show("計時挑戰", `從河岸碼頭重新出發，敵人和漂木怪都會復活，棧橋維持修好的樣子。\n擊退橋上的漂木怪後，找阿澈停錶。\n任務、印記、單據和金幣都不會被重設。\n\nS：${l.S[0]} 秒內、受傷不超過 ${l.S[1]} 次　A：${l.A[0]} 秒內、受傷不超過 ${l.A[1]} 次\n最佳紀錄：${this.bestRank("challengeRank") ?? "尚無"}`);
    this.dialogButton("開始挑戰", 330, 382, () => { this.feel.clear(); this.scene.restart({ challenge: true }); });
  }
  private finishChallenge() {
    const { rank, text } = this.grade("challenge");
    this.challenge = false;
    this.feel.audio.playLevelUpSound();
    this.show(`挑戰完成：${rank}`, `${text}\n\n${rank === "S" ? "完美！漂木怪被你打散了。" : "再試一次，少受點傷、跑快一點就能升級。"}\n再找阿澈可以重新挑戰。`);
  }
}
