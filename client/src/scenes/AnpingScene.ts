import Phaser from "phaser";
import { TouchControls, type TouchAction } from "../game/touchControls";
import { createSoloCombatAnims, playHeroPose, preloadSoloCombat, SoloCombatFeel, SoloEnemies, type HeroPose } from "../game/soloCombat";

const SAVE = "penglai-anping-solo-v1";
const font = '"Microsoft JhengHei", sans-serif';
const WALK_SPEED = 235 * 0.9;
const TIDE_PERIOD = 36000;
const LOW_TIDE_MS = 24000;
interface Progress { version: 1; flags: string[]; gold: number; checkpoint: number }
/** `after`: the spot stays hidden until that flag is earned. */
interface Spot { id: string; x: number; y: number; label: string; color: number; after?: string; hideLabel?: boolean }
/** Pixel art reused from the multiplayer build (p8/p9). `feet` is the art's bottom row as a share of the frame. */
interface SpotArt { key: string; height: number; feet: number; anim?: boolean }
const ASSET = `${import.meta.env.BASE_URL}assets/`;
const sheets: [string, string, number, number][] = [
  ["solo-npc-clerk", "p8/npcs/merchant_chen_idle.png", 80, 80],
  ["solo-npc-boatman", "p8/npcs/breakwater_scout_idle.png", 80, 80],
  ["solo-npc-resident", "p8/npcs/cavern_scholar_idle.png", 80, 80],
  ["solo-rat", "p8/monsters/granary_rat_idle.png", 64, 48],
  ["solo-guardian", "p8/monsters/tide_watcher_idle.png", 96, 80],
  ["solo-slime", "p8/monsters/mist_slime_idle.png", 64, 48],
  ["solo-puppet", "p8/monsters/mist_puppet_idle.png", 80, 80]
];
const images: [string, string][] = [
  ["solo-bg", "maps/historical/fog_harbor_test_backplate.png"],
  ["solo-floor-dock", "p8/platforms/dock.png"],
  ["solo-floor-wood", "p8/platforms/wood.png"],
  ["solo-cargo-chest", "p8/props/anping_cargo_chest.png"],
  ["solo-cargo-crates", "p8/props/cargo_crates.png"],
  ["solo-ledger", "p8/props/ledger_manifest.png"],
  ["solo-timber", "p8/props/timber_stack.png"],
  ["solo-toolbox", "p8/interactables/tea_seal.png"],
  ["solo-lantern", "p8/interactables/breakwater_lantern.png"],
  ["solo-seal", "p9/items/quest_seal.png"]
];
// 補給工具匣、修復棧橋、港口信號鐘、潮間藏物 use the closest existing prop until dedicated art exists.
// 北上船班 has no art yet and stays a colour block.
const spotArt: Record<string, SpotArt> = {
  clerk: { key: "solo-npc-clerk", height: 56, feet: 0.95, anim: true },
  boatman: { key: "solo-npc-boatman", height: 56, feet: 0.95, anim: true },
  resident: { key: "solo-npc-resident", height: 56, feet: 0.95, anim: true },
  supplies: { key: "solo-toolbox", height: 46, feet: 0.92 },
  ledger: { key: "solo-ledger", height: 36, feet: 0.94 },
  bridge: { key: "solo-timber", height: 40, feet: 0.95 },
  letter: { key: "solo-seal", height: 30, feet: 0.95 },
  crate0: { key: "solo-cargo-chest", height: 40, feet: 0.95 },
  crate1: { key: "solo-cargo-chest", height: 40, feet: 0.95 },
  crate2: { key: "solo-cargo-chest", height: 40, feet: 0.95 },
  crate3: { key: "solo-cargo-chest", height: 40, feet: 0.95 },
  bell: { key: "solo-lantern", height: 72, feet: 0.96 },
  huweiCrate: { key: "solo-cargo-crates", height: 46, feet: 0.96 }
};
const spots: Spot[] = [
  { id: "clerk", x: 150, y: 460, label: "帳房阿成", color: 0xeac887 },
  { id: "boatman", x: 510, y: 460, label: "船工阿水", color: 0x8cdbd0 },
  { id: "resident", x: 1100, y: 235, label: "居民阿秀", color: 0xe7a995 },
  { id: "supplies", x: 720, y: 320, label: "補給工具匣", color: 0xc99b50 },
  { id: "ledger", x: 1360, y: 235, label: "倉棧貨單箱", color: 0xc99b50 },
  { id: "bridge", x: 1500, y: 460, label: "修復棧橋", color: 0x8cdbd0 },
  { id: "letter", x: 1860, y: 580, label: "潮間藏物", color: 0xc99b50 },
  // Four crates, each painted with a mark. Only the one matching the ledger is right.
  ...[2100, 2160, 2220, 2280].map((x, i): Spot => ({ id: `crate${i}`, x, y: 460, label: "查驗貨箱", color: 0xc99b50, hideLabel: true })),
  { id: "bell", x: 2580, y: 460, label: "港口信號鐘", color: 0xeac887 },
  // Hand-off to level 2 (滬尾). Both appear only after the Anping hand-off is done.
  { id: "huweiCrate", x: 2675, y: 460, label: "誤卸書冊箱", color: 0x9fb6c9, after: "clear" },
  { id: "northShip", x: 2765, y: 460, label: "北上船班", color: 0x8cdbd0, after: "huweiCrate" }
];

/** 箱記: a shape and a colour, so neighbours differ by one thing and need a real look. */
const MARKS = [
  { shape: "sail", color: 0xd0463b }, { shape: "sail", color: 0x3b6fd0 },
  { shape: "anchor", color: 0xd0463b }, { shape: "anchor", color: 0x3b6fd0 }
] as const;
/** Which mark is painted on crate0..crate3. The ledger's mark is picked at random per save. */
const CRATE_MARKS = [1, 2, 0, 3];
/** Five lost cargo tags (fictional collectibles), each at the centre height of a hero on that floor. */
const TAGS: [number, number][] = [[600, 403], [880, 263], [870, 588], [1790, 598], [2060, 533]];
const THIEF_ROUTE = [{ x: 1360, y: 275 }, { x: 1445, y: 275 }, { x: 1495, y: 500 }, { x: 1000, y: 500 }];
const RANKS = ["S", "A", "B"] as const;
type Rank = typeof RANKS[number];
/** Grade limits: [max seconds, max hits] for S and A. Story runs include reading time. */
const RANK_LIMITS = { story: { S: [360, 3], A: [600, 8] }, challenge: { S: [100, 1], A: [170, 4] } } as const;

/** Standalone prototype: all simulation and persistence stay in the browser. */
export class AnpingScene extends Phaser.Scene {
  private progress: Progress = { version: 1, flags: [], gold: 0, checkpoint: 150 };
  private hero!: Phaser.Physics.Arcade.Sprite;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private platforms!: Phaser.Physics.Arcade.StaticGroup;
  private hud!: Phaser.GameObjects.Text;
  private prompt!: Phaser.GameObjects.Text;
  private dialog?: Phaser.GameObjects.Container;
  private labels = new Map<string, Phaser.GameObjects.Text>();
  private markers = new Map<string, Phaser.GameObjects.Rectangle | Phaser.GameObjects.Sprite>();
  private feel!: SoloCombatFeel;
  private foes!: SoloEnemies;
  /** The visible hero. The physics sprite `hero` stays invisible so wider attack frames never shift its body. */
  private heroArt!: Phaser.GameObjects.Sprite;
  private comboText!: Phaser.GameObjects.Text;
  private hp = 100;
  private hurtAt = 0;
  private attackAt = 0;
  private facing = 1;
  private comboStep = 0;
  private comboAt = 0;
  private swingUntil = 0;
  private dodgeUntil = 0;
  private dodgeReadyAt = 0;
  private knockedUntil = 0;
  private ghostAt = 0;
  private chainHits = 0;
  private chainAt = 0;
  private combatTipShown = false;
  /** This visit only (not saved): play time, hits taken, and the timed challenge run. */
  private runMs = 0;
  private hitsTaken = 0;
  private challenge = false;
  private challengeBossDown = false;
  private runCheckpoint = 150;
  private openedCrates = new Set<number>();
  private tagArt = new Map<number, Phaser.GameObjects.Graphics>();
  private dialogConfirm?: () => void;
  private tide = 0;
  private storageMessage = "";
  private water!: Phaser.GameObjects.Rectangle;
  private waves!: Phaser.GameObjects.Graphics;
  private waterY = 660;
  private submergedMs = 0;
  private tideClock = 0;
  private notice!: Phaser.GameObjects.Text;
  private noticeUntil = 0;
  private keyHint!: Phaser.GameObjects.Text;
  private touch!: TouchControls;
  /** This frame's touch taps (empty on desktop). */
  private taps = new Set<TouchAction>();
  /** A tap outside the dialog's own buttons closes it on the next update, like E. */
  private tapClose = false;
  private readonly unlockAudio = () => this.feel.audio.unlock();
  constructor() { super("AnpingSolo"); }

  /** Runs before every create(), including a restart for the timed challenge, so nothing carries over. */
  init(data?: { challenge?: boolean }) {
    this.challenge = !!data?.challenge;
    this.tapClose = false;
    this.challengeBossDown = false;
    this.runCheckpoint = 150;
    this.runMs = 0; this.hitsTaken = 0;
    this.hp = 100; this.hurtAt = 0; this.attackAt = 0; this.facing = 1;
    this.comboStep = 0; this.comboAt = 0; this.swingUntil = 0; this.dodgeUntil = 0; this.dodgeReadyAt = 0;
    this.knockedUntil = 0; this.ghostAt = 0; this.chainHits = 0; this.chainAt = 0;
    this.tide = 0; this.tideClock = 0; this.waterY = 660; this.submergedMs = 0; this.noticeUntil = 0;
    this.dialog = undefined; this.dialogConfirm = undefined;
    this.labels.clear(); this.markers.clear(); this.openedCrates.clear(); this.tagArt.clear();
  }

  preload() {
    this.load.spritesheet("solo-player", `${ASSET}p8/characters/player/player_idle.png`, { frameWidth: 80, frameHeight: 80 });
    // Missing files only log a warning; every art slot below falls back to the old colour block.
    for (const [key, path, frameWidth, frameHeight] of sheets) this.load.spritesheet(key, ASSET + path, { frameWidth, frameHeight });
    for (const [key, path] of images) this.load.image(key, ASSET + path);
    preloadSoloCombat(this, import.meta.env.BASE_URL);
  }

  create() {
    this.readSave();
    this.physics.world.setBounds(0, 0, 2800, 720);
    this.cameras.main.setBounds(0, 0, 2800, 720).setBackgroundColor(0x163b44);
    this.platforms = this.physics.add.staticGroup();
    this.feel = new SoloCombatFeel(this, font, () => !this.dialog);
    this.foes = new SoloEnemies(this, this.feel, font);
    createSoloCombatAnims(this);
    for (const [key] of sheets) {
      if (this.art(key) && !this.anims.exists(`${key}-idle`)) this.anims.create({ key: `${key}-idle`, frames: this.anims.generateFrameNumbers(key, { start: 0, end: 3 }), frameRate: 5, repeat: -1 });
    }
    if (this.art("solo-bg")) {
      // A slow parallax backdrop: 720 px tall covers the 540 px view plus the camera's vertical travel,
      // and the 0.17 scroll factor lets its 1280 px width span the whole 2800 px harbour without tiling.
      this.add.image(0, 0, "solo-bg").setOrigin(0).setDisplaySize(1280, 720).setScrollFactor(0.17).setDepth(-20);
      this.add.rectangle(0, 0, 960, 540, 0x102a2e, 0.28).setOrigin(0).setScrollFactor(0).setDepth(-19);
      this.add.rectangle(1400, 630, 2800, 180, 0x205b66, 0.55);
    } else {
      // Procedural skyline fallback when the backplate is unavailable.
      this.add.rectangle(1400, 630, 2800, 180, 0x205b66);
      for (let x = 50; x < 2800; x += 180) {
        this.add.rectangle(x, 420, 130, 140, 0x35524c);
        this.add.triangle(x, 333, 0, 35, 75, 0, 150, 35, 0x694f45);
        this.add.rectangle(x, 448, 28, 70, 0x1c3334);
      }
    }
    this.add.text(70, 85, "安平・港霧中的貨單", { fontFamily: font, fontSize: "36px", color: "#f2d5a0" });
    this.add.text(72, 137, "1860–1870 年代｜開港、洋行與港區勞動", { fontFamily: font, fontSize: "18px", color: "#bad6cd" });
    // Ground is deliberately interrupted. The loft route and tide route reconnect.
    this.floor(0, 780, 500); this.floor(940, 1560, 500); this.floor(2040, 2800, 500);
    this.floor(555, 770, 425);
    this.floor(660, 820, 360); this.floor(800, 970, 285); this.floor(940, 1450, 275);
    this.floor(750, 950, 610); this.floor(1500, 2070, 620);
    this.floor(1980, 2130, 555);
    this.water = this.add.rectangle(1400, 720, 2800, 60, 0x318da3, 0.65).setOrigin(0.5, 1).setDepth(4);
    this.waves = this.add.graphics().setDepth(5);
    this.add.text(548, 370, "① 跳上木台 → ② 上方倉棧", { fontFamily: font, fontSize: "16px", color: "#ffe6a8", backgroundColor: "#16332e" });
    this.add.text(690, 215, "↑ 倉棧高架道", { fontFamily: font, fontSize: "18px", color: "#f2d5a0" });
    this.add.text(1570, 670, "退潮通道：水漲時請回到岸上", { fontFamily: font, fontSize: "18px", color: "#bad6cd" });
    if (this.has("bridge")) this.buildBridge();
    this.hero = this.physics.add.sprite(this.spawnX(), 420, "solo-player").setDisplaySize(56, 56).setDepth(8);
    this.hero.setSize(25, 44).setOffset(27, 25).setCollideWorldBounds(true).setVisible(false);
    this.heroArt = this.add.sprite(this.hero.x, this.hero.y, "solo-player").setScale(0.7).setDepth(8);
    playHeroPose(this.heroArt, "idle", "solo-player");
    this.physics.add.collider(this.hero, this.platforms);
    this.cameras.main.startFollow(this.hero, true, 0.12, 0.12, -180, 30);
    this.keys = this.input.keyboard!.addKeys("A,D,W,E,F,K,J,L,Q,R,M,SHIFT,ESC,SPACE") as Record<string, Phaser.Input.Keyboard.Key>;
    for (const s of spots) {
      // Every spot stands on a floor whose top is 40 px below the spot's y.
      const a = spotArt[s.id];
      const marker = a && this.art(a.key)
        ? this.add.sprite(s.x, s.y + 40, a.key).setOrigin(0.5, a.feet)
        : this.add.rectangle(s.x, s.y, 30, 40, s.color).setStrokeStyle(2, 0x172e31);
      if (a && marker instanceof Phaser.GameObjects.Sprite) {
        marker.setScale(a.height / marker.height);
        if (a.anim) marker.play(`${a.key}-idle`);
      }
      this.markers.set(s.id, marker);
      this.labels.set(s.id, this.add.text(s.x, Math.min(s.y - 43, marker.getTopCenter().y! - 14), s.label, { fontFamily: font, fontSize: "16px", color: "#fff0cc", backgroundColor: "#16332e" }).setOrigin(0.5));
    }
    CRATE_MARKS.forEach((mark, i) => this.drawMark(this.add.graphics().setDepth(6), 2100 + i * 60, 436, mark, 0.85));
    TAGS.forEach(([x, y], i) => {
      if (this.has(`tag${i}`)) return;
      const g = this.add.graphics().setPosition(x, y).setDepth(6);
      g.fillStyle(0xffe08a, 0.25).fillCircle(0, 0, 15);
      g.fillStyle(0xf3e2b0).fillRect(-7, -9, 14, 19).lineStyle(2, 0x8a6a3a).strokeRect(-7, -9, 14, 19);
      g.fillStyle(0x5a4630).fillCircle(0, -5, 2).lineStyle(1, 0x5a4630).lineBetween(0, -5, -5, -16);
      this.tweens.add({ targets: g, y: y - 6, yoyo: true, repeat: -1, duration: 700, ease: "Sine.easeInOut" });
      this.tagArt.set(i, g);
    });
    this.foes.onNotice = text => this.notify(text);
    for (const [x, minX, maxX] of [[1000, 960, 1130], [1260, 1180, 1420], [2140, 2060, 2230]]) this.spawnRat(x, minX, maxX, 500);
    // Hopping mist gel: one by the west steps, one on the warehouse loft.
    for (const [x, minX, maxX, floorY] of [[660, 580, 760, 500], [1240, 1180, 1320, 275]]) {
      const body = this.art("solo-slime")
        ? this.add.sprite(x, floorY, "solo-slime").setOrigin(0.5, 0.92).setScale(0.7).play("solo-slime-idle")
        : this.add.rectangle(x, floorY, 30, 22, 0x8fc9c4).setStrokeStyle(2, 0xd6f3ef);
      this.foes.add({ kind: "slime", name: "霧凝膠", body, hp: 4, minX, maxX, floorY });
    }
    // Mist puppets keep their distance and throw mist balls: jump over, dodge, or cut them.
    for (const [x, minX, maxX, floorY] of [[1010, 960, 1060, 275], [1500, 1440, 1555, 500]]) {
      const body = this.art("solo-puppet")
        ? this.add.sprite(x, floorY, "solo-puppet").setOrigin(0.5, 0.95).setScale(0.62).play("solo-puppet-idle")
        : this.add.rectangle(x, floorY, 26, 46, 0xa58a6c).setStrokeStyle(2, 0xd8c3a0);
      this.foes.add({ kind: "puppet", name: "霧化木偶", body, hp: 4, minX, maxX, floorY });
    }
    if (this.has("thiefStart") && !this.has("ledger")) this.spawnThief();
    if (!this.has("boss") || this.challenge) {
      const body = this.art("solo-guardian")
        ? this.add.sprite(2450, 500, "solo-guardian").setOrigin(0.5, 0.95).setScale(0.9).play("solo-guardian-idle")
        : this.add.rectangle(2450, 500, 64, 60, 0x688fc0).setStrokeStyle(3, 0xc6e5ff);
      this.foes.add({ kind: "guardian", name: "霧潮守衛", body, hp: 24, minX: 2330, maxX: 2560, floorY: 500,
        onSummon: () => { this.spawnRat(2380, 2330, 2560, 500, "召喚霧化鼠"); this.spawnRat(2530, 2330, 2560, 500, "召喚霧化鼠"); },
        onDefeat: () => {
          if (this.challenge) { this.challengeBossDown = true; this.notify("守衛倒下了！快去敲信號鐘停錶"); return; }
          this.award("boss", 40); this.notify("霧潮守衛已擊退！前往信號鐘完成交接");
        } });
    }
    this.hud = this.add.text(18, 12, "", { fontFamily: font, fontSize: "17px", color: "#fff0cc", backgroundColor: "#102a2e", padding: { x: 12, y: 8 } }).setScrollFactor(0).setDepth(30);
    this.prompt = this.add.text(480, 493, "", { fontFamily: font, fontSize: "18px", color: "#fff0cc", backgroundColor: "#102a2e", padding: { x: 12, y: 8 } }).setOrigin(0.5).setScrollFactor(0).setDepth(30);
    this.comboText = this.add.text(940, 70, "", { fontFamily: font, fontSize: "30px", color: "#ffd36d", stroke: "#102a2e", strokeThickness: 5 }).setOrigin(1, 0.5).setScrollFactor(0).setDepth(30);
    this.notice = this.add.text(480, 100, "", { fontFamily: font, fontSize: "20px", color: "#ffe6a8", backgroundColor: "#102a2e", padding: { x: 14, y: 8 } }).setOrigin(0.5).setScrollFactor(0).setDepth(40).setVisible(false);
    this.keyHint = this.add.text(18, 463, "A/D 移動 · W/空白 跳躍 · E 互動 · K 攻擊（連按三下重擊）· J 技能 · L/Shift 閃避 · Q 筆記 · R 回檢查點 · M 靜音", { fontFamily: font, fontSize: "14px", color: "#bad6cd" }).setScrollFactor(0).setDepth(30);
    this.updateLabels();
    this.input.keyboard!.on("keydown-ESC", () => this.closeDialog());
    this.touch = new TouchControls(this, font, () => {
      // Touch mode: the key list is unreadable on a phone and the buttons already say what they do.
      this.keyHint.setVisible(false);
      this.prompt.setFontSize(22).setY(512);
    });
    this.input.on("pointerdown", (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.touch.enabled && this.dialog && !over.some(o => this.dialog!.exists(o))) this.tapClose = true;
    });
    // First touch unlocks sound on phones (iOS stays silent otherwise). Desktop mouse and keys are untouched.
    window.addEventListener("touchend", this.unlockAudio, { passive: true });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener("touchend", this.unlockAudio));
    if (this.challenge) this.notify("計時挑戰開始！一路打到東碼頭，擊退守衛後敲鐘");
    else if (!this.has("intro")) this.show("安平試作關卡", `你受託找回一批走錯倉棧的貨物。\n先找帳房阿成，再聽聽船工與居民的線索。\n\n上方倉棧與下方潮間道可以探索；落水會回檢查點。\n港區各處還藏著 5 張遺落的貨籤，找找看。\n年代與產業取材自史料；角色、貨單事件、潮霧敵人及機關為虛構。\n\n${this.ui("按 E 或 Esc 關閉", "點一下畫面關閉")}。進度會自動儲存在這個瀏覽器。 `);
  }

  /** Pick the desktop or touch wording for a hint. */
  private ui(keys: string, touch: string) { return this.touch?.enabled ? touch : keys; }
  /** True when a texture actually loaded (a failed load leaves no texture behind). */
  private art(key: string) { return this.textures.exists(key); }
  private floor(left: number, right: number, top: number) {
    const r = this.add.rectangle((left + right) / 2, top + 12, right - left, 24, 0x846d4e).setStrokeStyle(2, 0xb69d6a);
    // Quay level gets the dock planks; the loft scaffolding gets plain boards. Collision stays on the rectangle.
    const tile = top >= 500 ? "solo-floor-dock" : "solo-floor-wood";
    if (this.art(tile)) {
      r.setVisible(false);
      this.add.tileSprite(r.x, r.y, right - left, 24, tile).setTileScale(24 / 64);
    }
    this.physics.add.existing(r, true); this.platforms.add(r);
    // One-way tops let the player jump up through the wooden scaffolding.
    const body = r.body as Phaser.Physics.Arcade.StaticBody;
    body.checkCollision.down = false;
    body.checkCollision.left = false;
    body.checkCollision.right = false;
  }
  private spawnRat(x: number, minX: number, maxX: number, floorY: number, name = "霧化鼠") {
    const body = this.art("solo-rat")
      ? this.add.sprite(x, floorY, "solo-rat").setOrigin(0.5, 0.92).setScale(0.75).play("solo-rat-idle")
      : this.add.rectangle(x, floorY, 32, 30, 0xb57e89).setStrokeStyle(2, 0xf0bac1);
    return this.foes.add({ kind: "rat", name, body, hp: 3, minX, maxX, floorY, facesLeft: true });
  }
  private notify(text: string) { this.notice.setText(text).setVisible(true); this.noticeUntil = this.time.now + 3500; }
  private buildBridge() {
    this.floor(1560, 2040, 500);
    if (!this.art("solo-floor-dock")) this.add.rectangle(1800, 510, 480, 8, 0xd4bd82);
  }
  private has(id: string) { return this.progress.flags.includes(id); }
  private shown(s: Spot) { return !s.after || this.has(s.after); }
  private award(id: string, gold = 0) {
    if (this.has(id)) return;
    this.progress.flags.push(id); this.progress.gold += gold; this.save(); this.updateLabels();
  }
  private readSave() {
    try {
      const p = JSON.parse(localStorage.getItem(SAVE) || "null");
      if (p?.version === 1 && Array.isArray(p.flags) && p.flags.every((v: unknown) => typeof v === "string") && Number.isFinite(p.gold) && [150, 510, 1100, 1500, 2200].includes(p.checkpoint)) this.progress = p;
    } catch { this.storageMessage = "無法讀取舊存檔，本次使用新進度"; }
  }
  private save() {
    try { localStorage.setItem(SAVE, JSON.stringify(this.progress)); this.storageMessage = "已儲存"; }
    catch { this.storageMessage = "本機儲存不可用，離開後進度可能遺失"; }
  }
  private updateLabels() {
    for (const s of spots) {
      this.labels.get(s.id)?.setText(`${s.label}${this.has(s.id) ? " ✓" : ""}`).setVisible(this.shown(s) && !s.hideLabel);
      this.markers.get(s.id)?.setVisible(this.shown(s));
    }
  }
  private show(title: string, body: string) {
    this.closeDialog(); this.hero?.setVelocityX(0);
    const bg = this.add.rectangle(480, 270, 850, 340, 0x102a2e, 0.98).setStrokeStyle(2, 0xd5b675);
    const t = this.add.text(85, 125, title, { fontFamily: font, fontSize: "26px", color: "#f2d5a0" });
    const b = this.add.text(85, 176, body, { fontFamily: font, fontSize: "19px", color: "#e2eadd", wordWrap: { width: 780 }, lineSpacing: 9 });
    this.dialog = this.add.container(0, 0, [bg, t, b]).setScrollFactor(0).setDepth(100);
    this.physics.pause();
  }
  private closeDialog() { this.dialog?.destroy(true); this.dialog = undefined; this.dialogConfirm = undefined; this.tapClose = false; this.physics.resume(); }
  /** A clickable button inside the open dialog; F does the same. */
  private dialogButton(text: string, x: number, y: number, action: () => void) {
    const b = this.add.text(x, y, `[ ${text}${this.ui("（F）", "")} ]`, { fontFamily: font, fontSize: "24px", color: "#f2d5a0", backgroundColor: "#35524c", padding: { x: 18, y: 12 } }).setInteractive({ useHandCursor: true });
    b.on("pointerdown", action);
    this.dialog?.add(b);
    this.dialogConfirm = action;
  }
  /** Paint a 箱記 on a little plank. `size` 1 is about 30 px. */
  private drawMark(g: Phaser.GameObjects.Graphics, cx: number, cy: number, mark: number, size = 1) {
    const k = size;
    const { shape, color } = MARKS[mark];
    g.fillStyle(0xf0dfb4).fillRect(cx - 15 * k, cy - 15 * k, 30 * k, 30 * k).lineStyle(2, 0x5a4630).strokeRect(cx - 15 * k, cy - 15 * k, 30 * k, 30 * k);
    if (shape === "sail") {
      g.fillStyle(color).fillTriangle(cx - 1 * k, cy - 11 * k, cx - 1 * k, cy + 4 * k, cx + 10 * k, cy + 4 * k);
      g.fillTriangle(cx - 4 * k, cy - 7 * k, cx - 4 * k, cy + 4 * k, cx - 11 * k, cy + 4 * k);
      g.fillRect(cx - 11 * k, cy + 6 * k, 22 * k, 4 * k);
    } else {
      g.lineStyle(3 * k, color).lineBetween(cx, cy - 8 * k, cx, cy + 9 * k).lineBetween(cx - 6 * k, cy - 4 * k, cx + 6 * k, cy - 4 * k);
      g.strokeCircle(cx, cy - 10 * k, 2.5 * k);
      g.beginPath().arc(cx, cy + 1 * k, 9 * k, 0.15 * Math.PI, 0.85 * Math.PI).strokePath();
    }
    return g;
  }
  /** The ledger's mark for this save, picked once at random so the right crate differs between players. */
  private markId() {
    const found = this.progress.flags.find(f => /^mark[0-3]$/.test(f));
    if (found) return Number(found.slice(4));
    const pick = Phaser.Math.Between(0, 3);
    this.award(`mark${pick}`);
    return pick;
  }
  private showLedger(first: boolean) {
    this.show("貨單片段｜查驗線索", `${first ? "你從偷單鼠嘴裡搶回了貨單！\n\n" : ""}虛構貨單：目的地是東碼頭倉棧。\n東碼頭有四個貨箱，要找出箱記和右邊這個「形狀、顏色都一樣」的那箱。\n開錯箱子會竄出霧化鼠。${this.ui("按 Q", "點「筆記」")}隨時可以再看貨單。\n\n史實背景：洋行、倉棧與海運共同支撐開港後的貿易網絡。`);
    this.dialog?.add(this.drawMark(this.add.graphics(), 810, 150, this.markId(), 1.8));
  }
  private spawnThief() {
    const body = this.art("solo-rat")
      ? this.add.sprite(THIEF_ROUTE[0].x, THIEF_ROUTE[0].y, "solo-rat").setOrigin(0.5, 0.92).setScale(0.9).play("solo-rat-idle")
      : this.add.rectangle(THIEF_ROUTE[0].x, THIEF_ROUTE[0].y, 36, 32, 0xd9a54f).setStrokeStyle(2, 0xffe08a);
    this.foes.add({ kind: "thief", name: "偷單鼠（叼著貨單）", body, hp: 4, minX: 1000, maxX: 1445, floorY: THIEF_ROUTE[0].y, facesLeft: true,
      route: THIEF_ROUTE, arena: { minX: 960, maxX: 1130 },
      onDefeat: () => this.time.delayedCall(380, () => { this.award("ledger", 20); this.showLedger(true); }) });
  }
  private checkCrate(i: number) {
    const x = 2100 + i * 60;
    if (!this.has("ledger")) { this.show("待驗貨箱", "缺少貨單，請先到高架倉棧找貨單箱。"); return; }
    if (this.has("cargo")) { this.show("貨物已核對", "往右處理霧潮守衛，再敲響信號鐘。"); return; }
    if (this.openedCrates.has(i)) { this.notify(`這是空箱。${this.ui("按 Q", "點「筆記」")}再對照一次貨單上的箱記`); return; }
    if (CRATE_MARKS[i] === this.markId()) {
      this.award("cargo", 30); this.progress.checkpoint = 2200; this.save();
      this.show("箱記核對完成", `貨單與貨箱一致！\n東碼頭已設為檢查點。守衛是遊戲虛構，並非歷史人物或族群。\n${this.ui("K 普攻（連按三下第三下是重擊）；J 範圍技能；L 或 Shift 閃避。", "攻擊（連點三下第三下是重擊）；技能打範圍；閃避躲衝撞。")}\n霧潮守衛閃紅「!」會衝撞，喊「跳！」會掀潮浪；半血會召喚幫手，漲潮時更兇。`);
      return;
    }
    this.openedCrates.add(i);
    this.spawnRat(x, x - 70, x + 70, 500);
    this.cameras.main.shake(120, 0.005);
    this.notify("箱記不對！箱子裡竄出一隻霧化鼠（不扣獎勵）");
  }
  private bestRank(prefix: string): Rank | undefined { return RANKS.find(r => this.has(`${prefix}${r}`)); }
  /** Grade a run and keep the best grade as a flag such as `rankA` or `challengeRankS`. */
  private grade(kind: "story" | "challenge") {
    const secs = this.runMs / 1000;
    const limits = RANK_LIMITS[kind];
    const rank: Rank = secs <= limits.S[0] && this.hitsTaken <= limits.S[1] ? "S" : secs <= limits.A[0] && this.hitsTaken <= limits.A[1] ? "A" : "B";
    const prefix = kind === "story" ? "rank" : "challengeRank";
    const best = this.bestRank(prefix);
    if (!best || RANKS.indexOf(rank) < RANKS.indexOf(best)) this.award(`${prefix}${rank}`);
    const clock = `${Math.floor(secs / 60)} 分 ${Math.floor(secs % 60)} 秒`;
    return { rank, text: `評等 ${rank}（用時 ${clock}・受傷 ${this.hitsTaken} 次）　最佳 ${this.bestRank(prefix)}` };
  }
  private offerChallenge() {
    const l = RANK_LIMITS.challenge;
    this.show("計時挑戰", `從西碼頭重新出發，所有敵人和霧潮守衛都會復活。\n一路打到東碼頭，擊退守衛後敲鐘停錶。\n任務、藏物和金幣都不會被重設。\n\nS：${l.S[0]} 秒內、受傷不超過 ${l.S[1]} 次　A：${l.A[0]} 秒內、受傷不超過 ${l.A[1]} 次\n最佳紀錄：${this.bestRank("challengeRank") ?? "尚無"}`);
    this.dialogButton("開始挑戰", 330, 372, () => { this.feel.clear(); this.scene.restart({ challenge: true }); });
  }
  private finishChallenge() {
    const { rank, text } = this.grade("challenge");
    this.challenge = false;
    this.feel.audio.playLevelUpSound();
    this.show(`挑戰完成：${rank}`, `${text}\n\n${rank === "S" ? "完美！港口的霧都被你打散了。" : "再試一次，少受點傷、跑快一點就能升級。"}\n再按一次信號鐘可以重新挑戰。`);
  }
  private spawnX() { return this.challenge ? this.runCheckpoint : this.progress.checkpoint; }
  private showNotes() {
    const tags = TAGS.filter((_, i) => this.has(`tag${i}`)).length;
    const ledger = this.has("ledger") ? "已取回，箱記畫在右邊" : this.has("thiefStart") ? "被偷單鼠叼走了，快追" : "尚未找到";
    this.show("探索筆記", `目標：${this.objective()}\n貨單：${ledger}\n家書：${this.has("returned") ? "已交還" : this.has("letter") ? "已找到，請交給阿秀" : "尚未找到"}\n遺落的貨籤：${tags}/5\n單據：${this.has("huweiCrate") ? "1/6 誤卸書冊箱・收件地 滬尾" : "尚未取得"}\n評等：故事 ${this.bestRank("rank") ?? "—"}・計時挑戰 ${this.bestRank("challengeRank") ?? "—"}\n\n史料背景：臺南市安平區公所古蹟導覽、南市文資處《貿易推手──安平洋行》。\n角色、家書、貨籤、機關與怪物皆屬虛構。進度只存在此瀏覽器。`);
    if (this.has("ledger")) this.dialog?.add(this.drawMark(this.add.graphics(), 810, 150, this.markId(), 1.8));
  }
  private pickTags() {
    for (const [i, g] of this.tagArt) {
      if (Math.abs(TAGS[i][0] - this.hero.x) > 26 || Math.abs(TAGS[i][1] - this.hero.y) > 40) continue;
      this.tagArt.delete(i);
      this.award(`tag${i}`, 5);
      this.feel.burst(g.x, g.y, 0xffe08a);
      g.destroy();
      this.feel.audio.playVolumePreview();
      const n = TAGS.filter((_, j) => this.has(`tag${j}`)).length;
      if (n === TAGS.length) { this.award("tagsAll", 30); this.feel.audio.playLevelUpSound(); this.notify("遺落的貨籤全部找齊！額外獲得 30 金幣"); }
      else this.notify(`撿到遺落的貨籤 ${n}/${TAGS.length}（+5 金幣）`);
    }
  }
  private objective() {
    if (!this.has("clerk")) return "向帳房阿成詢問貨物";
    if (this.challenge) return this.challengeBossDown ? "計時挑戰：敲響東碼頭信號鐘停錶" : "計時挑戰：一路打到東碼頭，擊退霧潮守衛";
    if (!this.has("ledger")) return this.has("thiefStart") ? "貨單被叼走了！追上偷單鼠，把貨單搶回來" : "走倉棧高架道，找到貨單箱";
    if (!this.has("cargo")) return `越過斷橋，到東碼頭找出箱記和貨單一樣的貨箱（${this.ui("Q", "筆記")} 看貨單）`;
    if (!this.has("boss")) return "擊退東碼頭的霧潮守衛（虛構）";
    if (!this.has("clear")) return "敲響東碼頭信號鐘，完成交接";
    if (!this.has("huweiCrate")) return "東碼頭還有一箱誤卸的貨，去看看";
    if (!this.has("northShip")) return "帶著書冊箱，到東碼頭盡頭搭北上船班";
    return "安平篇完成！滬尾關製作中，可繼續探索藏物或回訪居民";
  }
  private interact(id: string) {
    if (id.startsWith("crate")) { this.checkCrate(Number(id.slice(5))); return; }
    switch (id) {
      case "clerk": this.award("intro"); this.award(id); this.show("帳房阿成｜貨物去了哪？", "安平開港後，港區的海關、洋行與倉棧連接海外貿易。\n這批貨的記錄留在高架倉棧，請先找貨單，再查東碼頭貨箱。\n\n提示：往右找到木台，逐層跳上倉棧。沿地面無法直接通過缺口。"); break;
      case "boatman": this.award(id); this.show("船工阿水｜看潮行路", "港口運輸也仰賴熟悉水路的勞動者。\n東邊棧橋斷了：你可以取工具修橋，或等退潮走下方通道。\n\n退潮可通行，漲潮時請走棧橋或回到岸上。\n看藍色水面：一循環 36 秒，前 24 秒退潮，最後 4 秒會預警。\n對話期間潮汐暫停，不用急著讀完。"); break;
      case "resident": this.award(id); this.progress.checkpoint = 1100; this.save(); this.show("居民阿秀｜港口不只有商人", "貨物搬運、倉儲與市街生活彼此相連；這些工作讓貿易成為可能。\n\n我把一封家書收在東邊潮間道的藏物處。若順路，請替我找回。\n這封家書與人物都是虛構，用來呈現港區居民的生活視角。\n\n檢查點已設在倉棧下方。"); break;
      case "supplies": this.award(id, 15); this.hp = 100; this.show("工具匣", `取得修橋工具，並恢復體力。\n可在東側斷橋前${this.ui("按 E", "按「互動」")}修復棧橋，打開永久捷徑。 `); break;
      case "ledger":
        if (!this.has("clerk")) { this.show("貨單箱", "先向西側帳房確認委託，才能查閱貨單。"); break; }
        if (this.has("ledger")) { this.showLedger(false); break; }
        if (this.has("thiefStart")) { this.show("空的貨單箱", "貨單還在偷單鼠嘴裡！牠往倉棧右邊跳下去了，快追。"); break; }
        this.award("thiefStart"); this.spawnThief(); this.cameras.main.shake(160, 0.006);
        this.show("貨單被叼走了！", "你剛打開貨單箱，一隻霧化鼠就叼走了貨單！\n\n追上偷單鼠：牠會從倉棧跳到下層。\n跑不贏牠也別急，牠逃到盡頭就會轉身和你打。\n打倒牠就能拿回貨單。");
        break;
      case "bridge": if (this.has(id)) { this.show("棧橋已修復", "高處捷徑已開通，往返不必等待潮位。"); break; } if (!this.has("supplies")) { this.show("斷橋", "需要高架道木台上的工具匣。也可以等低潮走下方通道。"); break; } this.award(id); this.buildBridge(); this.show("棧橋修復", "現在可以從棧橋通往東碼頭，也可從下方回訪潮間藏物。"); break;
      case "letter": if (!this.has("resident")) { this.show("潮間藏物", "有居民留下的封存物，先找高架倉棧的阿秀確認。"); break; } this.award(id, 30); this.show("家書｜可選探索", "找到阿秀的家書：『船期又改了，等貨卸完，我就回家吃飯。』\n\n這是虛構文本，提醒我們港口史也包含勞動者與家庭。\n回訪阿秀可以完成支線。"); break;
      case "bell":
        if (this.challenge) { if (!this.challengeBossDown) { this.show("還不能停錶", "先擊退霧潮守衛，再敲鐘停錶。"); break; } this.finishChallenge(); break; }
        if (this.has("clear")) { this.offerChallenge(); break; }
        if (!this.has("cargo") || !this.has("boss")) { this.show("交接尚未完成", "先依貨單查驗東碼頭貨箱，並擊退旁邊的霧潮守衛。"); break; }
        this.award("clear", 50); this.show("安平交接完成", `你找回貨單、查驗貨箱，讓港區恢復運作。\n\n${this.grade("story").text}\n遺落的貨籤 ${TAGS.filter((_, i) => this.has(`tag${i}`)).length}/5。再按一次信號鐘可以挑戰計時模式。\n\n回顧：安平如何連接海外？海關、洋行、倉棧與航運形成網絡。\n還有哪些人在支撐港口？船工、搬運者、帳房與居民。\n\n探索 ${["boatman", "resident", "supplies", "bridge", "letter", "returned"].filter(x => this.has(x)).length}/6；金幣 ${this.progress.gold}。\n\n東碼頭盡頭，好像還有一箱沒人認領的貨。`); break;
      case "huweiCrate": this.award(id); this.show("誤卸書冊箱｜收件地：滬尾", "帳房阿成託人送來口信：\n交接的貨單背面還記著一箱藥品與書冊，收件地寫著「滬尾」，卻被誤卸在東碼頭。\n\n你收下這張貨單（單據 1/6），也接下把箱子送到滬尾的委託。\n東碼頭盡頭有北上的船班。\n\n貨單、書冊箱與這趟託運都是遊戲虛構情節。"); break;
      case "northShip": this.award(id); this.show("下一站：滬尾（1882）", "你帶著藥品書冊箱，登上北上的船。\n\n滬尾關卡製作中，敬請期待。\n安平的任務、藏物與金幣都已保存，可以留下來繼續探索。\n\n船班與航程是遊戲情節。"); break;
    }
    if (id === "resident" && this.has("letter")) { this.award("returned", 20); this.show("阿秀｜家書回來了", `謝謝你。這座港口有遠洋貿易，也有等人回家的日常。\n\n支線完成，獲得 20 金幣。家書已收錄於${this.ui(" Q ", "")}探索筆記。`); }
  }
  private respawn(reason = "手動返回檢查點") {
    this.hero.setPosition(this.spawnX(), 420).setVelocity(0, 0);
    this.hp = 100; this.hurtAt = this.time.now + 2500; this.submergedMs = 0;
    this.knockedUntil = 0; this.dodgeUntil = 0; this.swingUntil = 0;
    this.foes.clearProjectiles();
    this.heroArt.setPosition(this.hero.x, this.hero.y);
    const place: Record<number, string> = { 150: "西碼頭", 510: "船工木台旁", 1100: "倉棧下方", 1500: "棧橋入口", 2200: "東碼頭" };
    this.show("已返回檢查點", `${reason}\n\n回到${place[this.spawnX()] ?? "檢查點"}，體力已恢復。\n任務、藏物與金幣都保留，不扣獎勵。\n\n${this.ui("按 E 或 Esc 繼續", "點一下畫面繼續")}。`);
  }

  update(time: number, delta: number) {
    if (!this.hero) return;
    if (this.dialog) {
      // Taps made while a dialog is open (including the one that closes it) don't carry over.
      this.touch.frame(time);
      if (this.dialogConfirm && Phaser.Input.Keyboard.JustDown(this.keys.F)) { this.dialogConfirm(); return; }
      if (Phaser.Input.Keyboard.JustDown(this.keys.E) || this.tapClose) this.closeDialog();
      return;
    }
    if (this.feel.frozen(time)) return;
    // Read touch only after hit-stop, so a tap during the freeze still lands, like a held key.
    this.taps = this.touch.frame(time);
    this.tideClock += Math.min(delta, 100);
    this.runMs += Math.min(delta, 100);
    this.tide = this.tideClock % TIDE_PERIOD;
    const low = this.tide < LOW_TIDE_MS;
    const warning = low && this.tide > LOW_TIDE_MS - 4000;
    // The visible water surface is also the actual drowning threshold.
    const targetWaterY = low ? 660 : 552;
    this.waterY = Phaser.Math.Linear(this.waterY, targetWaterY, Math.min(delta / 900, 1));
    this.water.setDisplaySize(2800, 720 - this.waterY).setFillStyle(low ? 0x318da3 : 0x4076bc, 0.68);
    this.waves.clear().lineStyle(3, warning ? 0xffc06a : 0xa8ebef, 0.9);
    for (let x = 0; x < 2800; x += 35) {
      this.waves.lineBetween(x, this.waterY + Math.sin(time / 350 + x / 35) * 3, x + 25, this.waterY + Math.sin(time / 350 + x / 35 + 1) * 3);
    }
    this.notice.setVisible(time < this.noticeUntil);
    const input = (this.keys.D.isDown || this.touch.held("right") ? 1 : 0) - (this.keys.A.isDown || this.touch.held("left") ? 1 : 0);
    if (Phaser.Input.Keyboard.JustDown(this.keys.M) || this.taps.has("mute")) this.notify(this.feel.toggleMute() ? this.ui("音效已關閉（M 重新開啟）", "音效已關閉（再點「靜音」開啟）") : "音效已開啟");
    if ((Phaser.Input.Keyboard.JustDown(this.keys.L) || Phaser.Input.Keyboard.JustDown(this.keys.SHIFT) || this.taps.has("dodge")) && time > this.dodgeReadyAt && time > this.knockedUntil) {
      if (input) this.facing = input;
      this.dodgeUntil = time + 260; this.dodgeReadyAt = time + 650;
      this.hurtAt = Math.max(this.hurtAt, time + 380);
      this.feel.dodgeSound();
    }
    if (time < this.dodgeUntil) {
      this.hero.setVelocityX(this.facing * 480);
      if (time > this.ghostAt) { this.feel.afterimage(this.heroArt); this.ghostAt = time + 45; }
    } else if (time >= this.knockedUntil) {
      // Swinging slows you down so each hit feels planted.
      this.hero.setVelocityX(input * WALK_SPEED * (time < this.swingUntil ? 0.35 : 1));
      if (input && time >= this.swingUntil) this.facing = input;
    }
    if ((Phaser.Input.Keyboard.JustDown(this.keys.W) || Phaser.Input.Keyboard.JustDown(this.keys.SPACE) || this.taps.has("jump")) && (this.hero.body as Phaser.Physics.Arcade.Body).blocked.down) this.hero.setVelocityY(-530);
    if (Phaser.Input.Keyboard.JustDown(this.keys.R) || this.taps.has("checkpoint")) { this.respawn(); return; }
    if (this.hero.y > 690) { this.respawn("落入深水，船工將你救回岸上。"); return; }
    this.submergedMs = this.hero.y > this.waterY ? this.submergedMs + delta : 0;
    if (this.submergedMs > 0) this.notify("水位已淹過通道！快回岸上或跳上木台");
    if (this.submergedMs > 1600) { this.respawn("在漲潮通道停留太久，船工將你救回岸上。"); return; }
    if (warning && this.hero.x > 1480 && this.hero.x < 2100) this.notify("即將漲潮！離開下方通道，返回岸上");
    const grounded = (this.hero.body as Phaser.Physics.Arcade.Body).blocked.down;
    const checkpoint = grounded && this.hero.y < 510
      ? this.hero.x > 1460 && this.hero.x < 1560 ? 1500
        : this.hero.x > 970 && this.hero.x < 1450 ? 1100
          : this.hero.x > 480 && this.hero.x < 780 ? 510 : 0
      : 0;
    if (checkpoint && checkpoint > this.spawnX()) {
      if (this.challenge) this.runCheckpoint = checkpoint; else { this.progress.checkpoint = checkpoint; this.save(); }
      this.notify("檢查點已更新，失足後會從附近重新出發");
    }
    this.pickTags();
    // Closest visible spot wins, so neighbouring spots on the east pier don't shadow each other.
    const near = spots.filter(s => this.shown(s) && Math.abs(s.x - this.hero.x) < 65 && Math.abs(s.y - this.hero.y) < 80)
      .sort((a, b) => Math.abs(a.x - this.hero.x) - Math.abs(b.x - this.hero.x))[0];
    this.prompt.setText(near ? `${this.ui("E", "互動")} · ${near.label}` : "探索高架倉棧與潮間通道");
    this.touch.setInteractReady(!!near);
    if (near && (Phaser.Input.Keyboard.JustDown(this.keys.E) || this.taps.has("interact"))) this.interact(near.id);
    if (Phaser.Input.Keyboard.JustDown(this.keys.Q) || this.taps.has("notes")) this.showNotes();
    if (this.fight(time, delta, !low)) return;
    const tagCount = TAGS.filter((_, i) => this.has(`tag${i}`)).length;
    const clock = this.challenge ? `   ⏱ ${(this.runMs / 1000).toFixed(1)} 秒` : "";
    this.hud.setText(`安平・${this.challenge ? "計時挑戰" : "單人探索"}   體力 ${this.hp}/100   金幣 ${this.progress.gold}   貨籤 ${tagCount}/5${clock}   ${warning ? "⚠ 即將漲潮" : low ? "退潮・通道可走" : "漲潮・請走棧橋"} ${Math.ceil((low ? LOW_TIDE_MS - this.tide : TIDE_PERIOD - this.tide) / 1000)}秒\n${this.objective()}   ｜${this.storageMessage}`);
    this.syncHeroArt(time);
  }

  /** Attacks, the skill, enemy moves and the damage the hero takes. */
  private fight(time: number, delta: number, highTide: boolean): boolean {
    const skill = Phaser.Input.Keyboard.JustDown(this.keys.J) || this.taps.has("skill");
    const attack = Phaser.Input.Keyboard.JustDown(this.keys.K) || this.taps.has("attack");
    if ((attack || skill) && time > this.attackAt && time >= this.dodgeUntil) {
      // K three times in a row: the third swing is a heavy hit.
      this.comboStep = !skill && time - this.comboAt < 650 ? (this.comboStep + 1) % 3 : 0;
      this.comboAt = time;
      const heavy = !skill && this.comboStep === 2;
      this.attackAt = time + (skill ? 950 : heavy ? 380 : 230);
      this.swingUntil = time + (skill ? 340 : 280);
      playHeroPose(this.heroArt, skill ? "skill" : "attack", "solo-player", true);
      this.heroArt.setFlipX(this.facing < 0);
      this.feel.swingSound(skill);
      if (skill) {
        const arc = this.add.graphics().setPosition(this.hero.x, this.hero.y).setScale(this.facing, 1).setDepth(10);
        arc.lineStyle(12, 0x8defff, 0.95).beginPath().arc(0, 0, 145, -1.1, 1.1, false).strokePath();
        arc.fillStyle(0x8defff, 0.25).fillTriangle(12, 0, 140, -48, 140, 48);
        this.tweens.add({ targets: arc, alpha: 0, scaleX: this.facing * 1.1, duration: 320, onComplete: () => arc.destroy() });
      } else this.feel.slash(this.hero.x, this.hero.y, this.facing, heavy);
      const result = this.foes.strike(time, this.hero.x, this.hero.y, this.facing, skill
        ? { range: 155, damage: 2, knock: 300, heavy: true }
        : heavy ? { range: 110, damage: 2, knock: 360, heavy: true } : { range: 95, damage: 1, knock: 200, heavy: false });
      if (result.hits) {
        this.chainHits = time - this.chainAt < 1500 ? this.chainHits + result.hits : result.hits;
        this.chainAt = time;
        if (this.chainHits >= 2) { this.comboText.setText(`${this.chainHits} 連擊！`).setScale(1.35).setAlpha(1); this.tweens.add({ targets: this.comboText, scale: 1, duration: 140 }); }
        this.feel.hitSound(skill, result.kills > 0);
        this.cameras.main.shake(result.kills ? 150 : 80, result.kills ? 0.008 : heavy || skill ? 0.005 : 0.003);
        this.feel.hitStop(result.kills ? 95 : heavy || skill ? 75 : 50);
      }
    }
    if (time - this.chainAt > 1500) this.comboText.setAlpha(Math.max(0, this.comboText.alpha - delta / 300));
    if (!this.combatTipShown && this.foes.alive().some(e => Math.abs(e.body.x - this.hero.x) < 260 && Math.abs(e.floorY - 20 - this.hero.y) < 60)) {
      this.combatTipShown = true;
      this.notify(this.ui("敵人閃紅、頭上出現「!」就要撲過來了：按 L 閃避，K 連按三下打出重擊", "敵人閃紅、頭上出現「!」就要撲過來了：按閃避，攻擊連點三下打出重擊"));
    }
    for (const hit of this.foes.update(time, delta, { x: this.hero.x, y: this.hero.y }, { highTide })) {
      if (time <= this.hurtAt) continue;
      this.hp -= hit.damage; this.hurtAt = time + 1000; this.hitsTaken++;
      this.knockedUntil = time + 260;
      this.hero.setVelocity(Math.sign(this.hero.x - hit.fromX || -this.facing) * 260, -230);
      this.feel.floatText(this.hero.x, this.hero.y, `−${hit.damage}`, "#ff9797");
      this.feel.hurtSound();
      this.cameras.main.flash(100, 120, 20, 20);
      this.cameras.main.shake(120, 0.006);
      if (this.hp <= 0) { this.respawn("體力耗盡，已在附近檢查點休息恢復。"); return true; }
    }
    return false;
  }

  /** Keep the visible hero on the physics body and pick its pose. */
  private syncHeroArt(time: number) {
    this.heroArt.setPosition(this.hero.x, this.hero.y).setAlpha(time < this.hurtAt ? 0.65 : 1);
    if (time < this.swingUntil) return;
    this.heroArt.setFlipX(this.facing < 0);
    const body = this.hero.body as Phaser.Physics.Arcade.Body;
    const pose: HeroPose = !body.blocked.down ? "jump" : Math.abs(body.velocity.x) > 5 ? "run" : "idle";
    playHeroPose(this.heroArt, pose, "solo-player");
  }
}


