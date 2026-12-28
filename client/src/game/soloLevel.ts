import Phaser from "phaser";
import { TouchControls, type TouchAction } from "./touchControls";
import { bossPoses, createBossArtAnims, createBossFxAnims, createSoloCombatAnims, playHeroPose, preloadBossArt, preloadBossFx, preloadSoloCombat, SoloCombatFeel, SoloEnemies, type HeroPose, type SoloBossArt, type SoloEnemyPoses } from "./soloCombat";
import { clearSoloSaves, exportSoloSaves, importSoloSaves, parseSoloSaves } from "./soloSaveCode";

/**
 * Shared base for the standalone (single-player) levels.
 * It owns everything a level plays the same way: the hero (move, jump, combo, skill, dodge, damage),
 * dialogs, the HUD, touch controls, the browser save, checkpoints, the tide and its water,
 * collectibles and S/A/B grading. A level adds its own map, spots, enemies, quests and words.
 */

export const soloFont = '"Microsoft JhengHei", sans-serif';
export const SOLO_ASSET = `${import.meta.env.BASE_URL}assets/`;
const WALK_SPEED = 235 * 0.9;

export interface SoloProgress { version: 1; flags: string[]; gold: number; checkpoint: number }
/** `after`: the spot stays hidden until that flag is earned. */
export interface SoloSpot { id: string; x: number; y: number; label: string; color: number; after?: string; hideLabel?: boolean }
/** Pixel art reused from the multiplayer build (p8/p9). `feet` is the art's bottom row as a share of the frame. */
export interface SoloSpotArt {
  key: string; height: number; feet: number; anim?: boolean;
  /** Optional tint, so art borrowed from another level reads as someone else (default: none, art as drawn). */
  tint?: number;
  /** Optional draw depth (default 0). Large props such as the sailboat sit behind the spots' name tags and the enemies. */
  depth?: number;
}

/** P11 ship art for every level's 船班 spot: 192×144, keel on row 140, shown at scale 1 behind tags and enemies. */
export const SOLO_SAILBOAT: [string, string] = ["p11-sailboat", "p11/props/sailboat.png"];
export const soloShipArt: SoloSpotArt = { key: SOLO_SAILBOAT[0], height: 144, feet: 140 / 144, depth: -2 };

/**
 * One step of a level's main line, for the optional step list.
 * `flag` is the save flag that marks it done; `label` is the short line in the list; `hint` is the HUD's next-step line.
 */
export interface SoloStep { flag: string; label: string; hint: string }

export const SOLO_RANKS = ["S", "A", "B"] as const;
export type SoloRank = typeof SOLO_RANKS[number];
/** The dialog box: its top edge, the lowest its bottom edge may go, and how far up it may move for a long text. */
const DIALOG_TOP = 100, DIALOG_MAX_BOTTOM = 528, DIALOG_MIN_TOP = 16, DIALOG_MIN_HEIGHT = 340;

/** [max seconds, max hits] for S and A. */
export interface SoloRankLimits { S: readonly [number, number]; A: readonly [number, number] }

export interface SoloLevelConfig {
  sceneKey: string;
  /** The `?level=` value that opens this level; written into the address bar on entry, so a reload stays here. */
  urlLevel: string;
  saveKey: string;
  width: number;
  height: number;
  /** Where a new save starts, and where a timed challenge starts. */
  startCheckpoint: number;
  /** Every checkpoint x a save may hold, with the name shown after a respawn. */
  checkpoints: Record<number, string>;
  /** Where the hero drops in at each checkpoint (default 420). For maps that climb. */
  checkpointY?: Record<number, number>;
  /** Checkpoints in route order, for maps whose route doubles back (default: left to right by x). */
  checkpointOrder?: number[];
  /** True: the save keeps the checkpoint touched last, even one further back (default: only further along the route). */
  checkpointLatest?: boolean;
  /** Spritesheets [key, path under assets/, frameWidth, frameHeight]; each gets a `${key}-idle` loop. */
  sheets: [string, string, number, number][];
  images: [string, string][];
  /** P11 boss sheets (idle, attack, stun); a level without them keeps its older boss art. */
  bosses?: SoloBossArt[];
  spots: SoloSpot[];
  spotArt: Record<string, SoloSpotArt>;
  /** Collectibles [x, y], picked up by walking through. Flags are `tag0`, `tag1`, … */
  tags: [number, number][];
  tide: { period: number; lowMs: number; lowY: number; highY: number };
  rankLimits: { story: SoloRankLimits; challenge: SoloRankLimits };
  /**
   * Optional step list (default: none, and nothing changes on screen). When given, a small panel under the HUD
   * always shows the main line with done steps ticked and the next one marked, and `nextStep()` / `stepList()`
   * give the HUD and the notes their wording from the same list. Steps go done in order: flags only ever get added.
   */
  steps?: SoloStep[];
  keyHint: string;
}

export abstract class SoloLevelScene extends Phaser.Scene {
  protected readonly level: SoloLevelConfig;
  protected progress!: SoloProgress;
  protected hero!: Phaser.Physics.Arcade.Sprite;
  protected keys!: Record<string, Phaser.Input.Keyboard.Key>;
  protected platforms!: Phaser.Physics.Arcade.StaticGroup;
  protected hud!: Phaser.GameObjects.Text;
  protected prompt!: Phaser.GameObjects.Text;
  protected dialog?: Phaser.GameObjects.Container;
  protected labels = new Map<string, Phaser.GameObjects.Text>();
  protected markers = new Map<string, Phaser.GameObjects.Rectangle | Phaser.GameObjects.Sprite>();
  protected feel!: SoloCombatFeel;
  protected foes!: SoloEnemies;
  /** The visible hero. The physics sprite `hero` stays invisible so wider attack frames never shift its body. */
  protected heroArt!: Phaser.GameObjects.Sprite;
  protected comboText!: Phaser.GameObjects.Text;
  protected hp = 100;
  protected hurtAt = 0;
  protected attackAt = 0;
  protected facing = 1;
  protected comboStep = 0;
  protected comboAt = 0;
  protected swingUntil = 0;
  protected dodgeUntil = 0;
  protected dodgeReadyAt = 0;
  protected knockedUntil = 0;
  protected ghostAt = 0;
  protected chainHits = 0;
  protected chainAt = 0;
  protected combatTipShown = false;
  /** This visit only (not saved): play time, hits taken, and the timed challenge run. */
  protected runMs = 0;
  protected hitsTaken = 0;
  protected challenge = false;
  protected runCheckpoint = 0;
  protected tagArt = new Map<number, Phaser.GameObjects.Graphics>();
  protected dialogConfirm?: () => void;
  /** The open dialog's box, body text and close hint, so the box can grow to fit what is inside. */
  private dialogBg?: Phaser.GameObjects.Rectangle;
  private dialogBody?: Phaser.GameObjects.Text;
  private dialogHint?: Phaser.GameObjects.Text;
  /** True while the "back at the checkpoint" dialog is open: the safe time starts when it closes. */
  private respawnGrace = false;
  /** True while the open dialog (the notes) offers the save backup; B opens it. */
  private dialogBackup = false;
  /** The level's name, shown as a banner once the opening dialog is closed. */
  private pendingTitle?: string;
  /**
   * Bumped when a save code is imported or progress is cleared. Each level keeps its progress in memory across
   * visits; a level whose epoch is behind drops that copy and reads the browser save again.
   */
  private static saveEpoch = 0;
  private static restartNotice = "";
  private epoch = 0;
  protected tide = 0;
  protected storageMessage = "";
  protected water?: Phaser.GameObjects.Rectangle;
  protected waves?: Phaser.GameObjects.Graphics;
  protected waterY = 0;
  protected submergedMs = 0;
  protected tideClock = 0;
  protected notice!: Phaser.GameObjects.Text;
  protected noticeUntil = 0;
  protected keyHint!: Phaser.GameObjects.Text;
  /** The step list panel; only made when the level gives `steps`. */
  protected stepPanel?: Phaser.GameObjects.Text;
  protected touch!: TouchControls;
  /** This frame's touch taps (empty on desktop). */
  protected taps = new Set<TouchAction>();
  /** A tap outside the dialog's own buttons closes it on the next update, like E. */
  protected tapClose = false;
  /** Set by a dialog link's tap, so the same tap is not read as a tap outside the (new) dialog. */
  private linkTapped = false;
  private readonly unlockAudio = () => this.feel.audio.unlock();

  constructor(level: SoloLevelConfig) {
    super(level.sceneKey);
    this.level = level;
    // Kept across scene restarts (the timed challenge), like the save it mirrors.
    this.progress = { version: 1, flags: [], gold: 0, checkpoint: level.startCheckpoint };
  }

  // ---- What each level provides ----
  /** Background, titles, floors (call `floor`), water (call `createWater`) and signs. Runs before the hero exists. */
  protected abstract buildWorld(): void;
  /** Props drawn after the spots and before the collectibles. */
  protected placeProps(): void {}
  /** Enemies. Runs after the collectibles are placed. */
  protected abstract spawnFoes(): void;
  /** Last step of create(): opening dialog or challenge notice. */
  protected onReady(): void {}
  protected abstract interact(id: string): void;
  protected abstract objective(): string;
  protected abstract showNotes(): void;
  protected abstract hudText(low: boolean, warning: boolean): string;
  /** The checkpoint x the hero is standing at, or 0. */
  protected abstract checkpointAt(grounded: boolean): number;
  /** Extra per-frame warnings about the tide (for example near a low-tide path). */
  protected tideWarning(_warning: boolean): void {}
  /** Walk speed and jump height multipliers, e.g. while carrying something heavy. */
  protected moveScale() { return 1; }
  protected jumpScale() { return 1; }
  /** False blocks the attack and the skill; `onBlockedAttack` runs instead. */
  protected canAttack() { return true; }
  protected onBlockedAttack(): void {}
  protected onDodge(): void {}
  /** Runs when an enemy hit lands, before the knockback. */
  protected onHurt(): void {}
  /** E (or the touch button) pressed with no spot nearby. */
  protected interactIdle(): void {}

  /** Runs before every create(), including a restart for the timed challenge, so nothing carries over. */
  init(data?: { challenge?: boolean }) {
    this.challenge = !!data?.challenge;
    this.tapClose = false;
    this.runCheckpoint = this.level.startCheckpoint;
    this.runMs = 0; this.hitsTaken = 0;
    this.hp = 100; this.hurtAt = 0; this.attackAt = 0; this.facing = 1;
    this.comboStep = 0; this.comboAt = 0; this.swingUntil = 0; this.dodgeUntil = 0; this.dodgeReadyAt = 0;
    this.knockedUntil = 0; this.ghostAt = 0; this.chainHits = 0; this.chainAt = 0;
    this.tide = 0; this.tideClock = 0; this.waterY = this.level.tide.lowY; this.submergedMs = 0; this.noticeUntil = 0;
    this.dialog = undefined; this.dialogConfirm = undefined; this.stepPanel = undefined; this.respawnGrace = false;
    this.dialogBg = undefined; this.dialogBody = undefined; this.dialogHint = undefined; this.dialogBackup = false;
    this.pendingTitle = undefined;
    this.labels.clear(); this.markers.clear(); this.tagArt.clear();
  }

  preload() {
    this.load.spritesheet("solo-player", `${SOLO_ASSET}p8/characters/player/player_idle.png`, { frameWidth: 80, frameHeight: 80 });
    // Missing files only log a warning; every art slot falls back to the old colour block.
    for (const [key, path, frameWidth, frameHeight] of this.level.sheets) this.load.spritesheet(key, SOLO_ASSET + path, { frameWidth, frameHeight });
    for (const [key, path] of this.level.images) this.load.image(key, SOLO_ASSET + path);
    this.load.image(SOLO_SAILBOAT[0], SOLO_ASSET + SOLO_SAILBOAT[1]);
    for (const art of this.level.bosses ?? []) preloadBossArt(this, SOLO_ASSET, art);
    // The move effects go with the P11 bosses (安平 has none and loads nothing new).
    if (this.level.bosses?.length) preloadBossFx(this, SOLO_ASSET);
    preloadSoloCombat(this, import.meta.env.BASE_URL);
  }

  create() {
    const L = this.level;
    this.markAddress();
    if (this.epoch !== SoloLevelScene.saveEpoch) {
      this.epoch = SoloLevelScene.saveEpoch;
      this.progress = { version: 1, flags: [], gold: 0, checkpoint: L.startCheckpoint };
    }
    this.readSave();
    this.physics.world.setBounds(0, 0, L.width, L.height);
    this.cameras.main.setBounds(0, 0, L.width, L.height).setBackgroundColor(0x163b44);
    this.platforms = this.physics.add.staticGroup();
    this.feel = new SoloCombatFeel(this, soloFont, () => !this.dialog);
    this.foes = new SoloEnemies(this, this.feel, soloFont);
    createSoloCombatAnims(this);
    for (const [key] of L.sheets) {
      // Up to four frames; a two-frame sheet (the beacon lamp) gets a two-frame loop rather than missing-frame warnings.
      const end = this.art(key) ? Math.min(3, this.textures.get(key).frameTotal - 2) : -1;
      if (end >= 0 && !this.anims.exists(`${key}-idle`)) this.anims.create({ key: `${key}-idle`, frames: this.anims.generateFrameNumbers(key, { start: 0, end }), frameRate: 5, repeat: -1 });
    }
    for (const art of L.bosses ?? []) createBossArtAnims(this, art);
    if (L.bosses?.length) createBossFxAnims(this);
    this.buildWorld();
    this.hero = this.physics.add.sprite(this.spawnX(), this.spawnY(), "solo-player").setDisplaySize(56, 56).setDepth(8);
    this.hero.setSize(25, 44).setOffset(27, 25).setCollideWorldBounds(true).setVisible(false);
    this.heroArt = this.add.sprite(this.hero.x, this.hero.y, "solo-player").setScale(0.7).setDepth(8);
    playHeroPose(this.heroArt, "idle", "solo-player");
    this.physics.add.collider(this.hero, this.platforms);
    this.cameras.main.startFollow(this.hero, true, 0.12, 0.12, -180, 30);
    this.keys = this.input.keyboard!.addKeys("A,D,W,E,F,K,J,L,Q,R,M,B,SHIFT,ESC,SPACE") as Record<string, Phaser.Input.Keyboard.Key>;
    for (const s of L.spots) {
      // Every spot stands on a floor whose top is 40 px below the spot's y.
      const a = L.spotArt[s.id];
      const marker = a && this.art(a.key)
        ? this.add.sprite(s.x, s.y + 40, a.key).setOrigin(0.5, a.feet)
        : this.add.rectangle(s.x, s.y, 30, 40, s.color).setStrokeStyle(2, 0x172e31);
      if (a && marker instanceof Phaser.GameObjects.Sprite) {
        marker.setScale(a.height / marker.height);
        if (a.anim) marker.play(`${a.key}-idle`);
        if (a.tint !== undefined) marker.setTint(a.tint);
        if (a.depth !== undefined) marker.setDepth(a.depth);
      }
      this.markers.set(s.id, marker);
      this.labels.set(s.id, this.add.text(s.x, Math.min(s.y - 43, marker.getTopCenter().y! - 14), s.label, { fontFamily: soloFont, fontSize: "16px", color: "#fff0cc", backgroundColor: "#16332e" }).setOrigin(0.5));
    }
    this.placeProps();
    L.tags.forEach(([x, y], i) => {
      if (this.has(`tag${i}`)) return;
      const g = this.add.graphics().setPosition(x, y).setDepth(6);
      g.fillStyle(0xffe08a, 0.25).fillCircle(0, 0, 15);
      g.fillStyle(0xf3e2b0).fillRect(-7, -9, 14, 19).lineStyle(2, 0x8a6a3a).strokeRect(-7, -9, 14, 19);
      g.fillStyle(0x5a4630).fillCircle(0, -5, 2).lineStyle(1, 0x5a4630).lineBetween(0, -5, -5, -16);
      this.tweens.add({ targets: g, y: y - 6, yoyo: true, repeat: -1, duration: 700, ease: "Sine.easeInOut" });
      this.tagArt.set(i, g);
    });
    this.foes.onNotice = text => this.notify(text);
    this.spawnFoes();
    this.hud = this.add.text(18, 12, "", { fontFamily: soloFont, fontSize: "17px", color: "#fff0cc", backgroundColor: "#102a2e", padding: { x: 12, y: 8 } }).setScrollFactor(0).setDepth(30);
    this.prompt = this.add.text(480, 493, "", { fontFamily: soloFont, fontSize: "18px", color: "#fff0cc", backgroundColor: "#102a2e", padding: { x: 12, y: 8 } }).setOrigin(0.5).setScrollFactor(0).setDepth(30);
    this.comboText = this.add.text(940, 70, "", { fontFamily: soloFont, fontSize: "30px", color: "#ffd36d", stroke: "#102a2e", strokeThickness: 5 }).setOrigin(1, 0.5).setScrollFactor(0).setDepth(30);
    // Above the dialog (100), so a notice such as the mute toggle still shows while the notes are open.
    // Right of the HUD's column (tide and fire bars, step list) and below the HUD, so it covers neither.
    this.notice = this.add.text(640, 110, "", { fontFamily: soloFont, fontSize: "20px", color: "#ffe6a8", backgroundColor: "#102a2e", padding: { x: 14, y: 8 }, align: "center", wordWrap: { width: 520 } }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(110).setVisible(false);
    if (L.steps) this.stepPanel = this.add.text(18, 0, "", { fontFamily: soloFont, fontSize: "14px", color: "#e2eadd", backgroundColor: "rgba(16, 42, 46, 0.85)", padding: { x: 10, y: 6 }, lineSpacing: 3 }).setScrollFactor(0).setDepth(30);
    // A dark strip behind the key list, so it stays readable over pale water and sand.
    this.keyHint = this.add.text(18, 460, L.keyHint, { fontFamily: soloFont, fontSize: "14px", color: "#d4e6df", backgroundColor: "rgba(10, 28, 30, 0.78)", padding: { x: 8, y: 4 } }).setScrollFactor(0).setDepth(30);
    this.updateLabels();
    this.input.keyboard!.on("keydown-ESC", () => this.closeDialog());
    this.touch = new TouchControls(this, soloFont, () => {
      // Touch mode: the key list is unreadable on a phone and the buttons already say what they do.
      this.keyHint.setVisible(false);
      this.prompt.setFontSize(22).setY(512);
    });
    this.input.on("pointerdown", (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      // A dialog link may already have swapped in a new dialog during this tap; that tap must not close it.
      if (this.linkTapped) { this.linkTapped = false; return; }
      if (this.touch.enabled && this.dialog && !over.some(o => this.dialog!.exists(o))) this.tapClose = true;
    });
    // First touch unlocks sound on phones (iOS stays silent otherwise). Desktop mouse and keys are untouched.
    window.addEventListener("touchend", this.unlockAudio, { passive: true });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener("touchend", this.unlockAudio));
    // Fill the HUD before the opening dialog, which stops update() from drawing it.
    this.refreshHud();
    this.prompt.setVisible(false);
    document.getElementById("boot-loading")?.remove();
    this.onReady();
    if (SoloLevelScene.restartNotice) { this.notify(SoloLevelScene.restartNotice); SoloLevelScene.restartNotice = ""; }
  }

  /** Keep `?level=` in the address bar on this level, so a reload after moving on doesn't go back to the old one. */
  private markAddress() {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get("level") === this.level.urlLevel) return;
      url.searchParams.set("level", this.level.urlLevel);
      window.history.replaceState(window.history.state, "", url);
    } catch { /* An address that can't be rewritten only means a reload starts at the default level. */ }
  }

  // ---- Helpers for levels ----
  /** The level's name as a banner in the middle of the screen; it shows after the opening dialog and fades out. */
  protected showTitle(text: string) { this.pendingTitle = text; }
  private drawTitle() {
    const text = this.pendingTitle;
    if (!text) return;
    this.pendingTitle = undefined;
    const t = this.add.text(480, 200, text, { fontFamily: soloFont, fontSize: "36px", color: "#f2d5a0", stroke: "#102a2e", strokeThickness: 6 }).setOrigin(0.5).setScrollFactor(0).setDepth(35);
    this.tweens.add({ targets: t, alpha: 0, delay: 2200, duration: 900, onComplete: () => t.destroy() });
  }
  /** Pick the desktop or touch wording for a hint. */
  protected ui(keys: string, touch: string) { return this.touch?.enabled ? touch : keys; }
  /** True when a texture actually loaded (a failed load leaves no texture behind). */
  protected art(key: string) { return this.textures.exists(key); }
  /**
   * A boss drawn with P11 art, standing on `floorY` at scale 1, playing idle, with its poses and touch widths;
   * undefined when the idle sheet failed to load, so the level puts its old stand-in there instead.
   */
  protected bossArt(art: SoloBossArt, x: number, floorY: number): { body: Phaser.GameObjects.Sprite; fit: { poses: SoloEnemyPoses; bodyHalfWidth: number; strikeHalfWidth: number } } | undefined {
    const poses = bossPoses(this, art);
    if (!poses) return undefined;
    const body = this.add.sprite(x, floorY, art.key).setOrigin(0.5, art.footRow / art.frameHeight).setScale(1).play(poses.idle);
    return { body, fit: { poses, bodyHalfWidth: art.bodyHalfWidth, strikeHalfWidth: art.strikeHalfWidth } };
  }
  /** A one-way platform: the hero can jump up through it from below. */
  protected floor(left: number, right: number, top: number, tile = top >= 500 ? "solo-floor-dock" : "solo-floor-wood") {
    const r = this.add.rectangle((left + right) / 2, top + 12, right - left, 24, 0x846d4e).setStrokeStyle(2, 0xb69d6a);
    // Collision stays on the rectangle; the tile art only draws over it.
    if (this.art(tile)) {
      r.setVisible(false);
      this.add.tileSprite(r.x, r.y, right - left, 24, tile).setTileScale(24 / 64);
    }
    this.physics.add.existing(r, true); this.platforms.add(r);
    const body = r.body as Phaser.Physics.Arcade.StaticBody;
    body.checkCollision.down = false;
    body.checkCollision.left = false;
    body.checkCollision.right = false;
  }
  /** The tide's water surface. The visible surface is also the drowning line. */
  protected createWater() {
    const { width, height } = this.level;
    this.water = this.add.rectangle(width / 2, height, width, 60, 0x318da3, 0.65).setOrigin(0.5, 1).setDepth(4);
    this.waves = this.add.graphics().setDepth(5);
  }
  protected notify(text: string) { this.notice.setText(text).setVisible(true); this.noticeUntil = this.time.now + 3500; }
  protected has(id: string) { return this.progress.flags.includes(id); }
  protected shown(s: SoloSpot) { return !s.after || this.has(s.after); }
  protected award(id: string, gold = 0) {
    if (this.has(id)) return;
    this.progress.flags.push(id); this.progress.gold += gold; this.save(); this.updateLabels();
    // A reward usually comes with a dialog, which stops update(): redraw the HUD now so it shows the new count.
    this.refreshHud();
  }
  protected readSave() {
    try {
      const p = JSON.parse(localStorage.getItem(this.level.saveKey) || "null");
      if (p?.version === 1 && Array.isArray(p.flags) && p.flags.every((v: unknown) => typeof v === "string") && Number.isFinite(p.gold) && Object.keys(this.level.checkpoints).map(Number).includes(p.checkpoint)) this.progress = p;
    } catch { this.storageMessage = "無法讀取舊存檔，本次使用新進度"; }
  }
  protected save() {
    try { localStorage.setItem(this.level.saveKey, JSON.stringify(this.progress)); this.storageMessage = "已儲存"; }
    catch { this.storageMessage = "本機儲存不可用，離開後進度可能遺失"; }
  }
  protected updateLabels() {
    for (const s of this.level.spots) {
      this.labels.get(s.id)?.setText(`${this.spotLabel(s)}${this.has(s.id) ? " ✓" : ""}`).setVisible(this.shown(s) && !s.hideLabel);
      this.markers.get(s.id)?.setVisible(this.shown(s));
    }
  }
  /** A spot's name tag and prompt wording. Levels may override it when a spot's job changes. */
  protected spotLabel(s: SoloSpot) { return s.label; }
  /** False keeps the E prompt off a spot for now (for example under water). */
  protected promptReady(_s: SoloSpot) { return true; }
  protected show(title: string, body: string) {
    this.dropDialog(); this.hero?.setVelocityX(0);
    const bg = this.add.rectangle(480, DIALOG_TOP, 850, DIALOG_MIN_HEIGHT, 0x102a2e, 0.98).setOrigin(0.5, 0).setStrokeStyle(2, 0xd5b675);
    const t = this.add.text(85, DIALOG_TOP + 25, title, { fontFamily: soloFont, fontSize: "26px", color: "#f2d5a0" });
    const b = this.add.text(85, DIALOG_TOP + 76, body, { fontFamily: soloFont, fontSize: "19px", color: "#e2eadd", wordWrap: { width: 780 }, lineSpacing: 9 });
    // Every dialog says how to close it (touch: a tap anywhere outside its buttons, as in PR #7).
    const hint = this.add.text(895, 0, this.ui("E／Esc 關閉", "點一下畫面關閉"), { fontFamily: soloFont, fontSize: "15px", color: "#a9c4ba" }).setOrigin(1, 1);
    this.dialog = this.add.container(0, 0, [bg, t, b, hint]).setScrollFactor(0).setDepth(100);
    this.dialogBg = bg; this.dialogBody = b; this.dialogHint = hint;
    this.fitDialog();
    this.prompt?.setVisible(false);
    this.touch?.setInteractReady(false);
    this.physics.pause();
  }
  /**
   * Grow the box to hold everything in it: the body, and buttons a level placed below it. A long body first moves the
   * box up, then gets smaller type, so the last line never falls out of the frame.
   */
  private fitDialog() {
    const bg = this.dialogBg, body = this.dialogBody, hint = this.dialogHint, dialog = this.dialog;
    if (!bg || !body || !hint || !dialog) return;
    const bottom = () => this.dialogContentBottom();
    const room = DIALOG_MAX_BOTTOM - DIALOG_MIN_TOP;
    const need = () => bottom() + 36 - DIALOG_TOP;
    for (const [size, gap] of [[17, 6], [15, 4]] as const) if (need() > room) body.setFontSize(size).setLineSpacing(gap);
    const height = Math.max(DIALOG_MIN_HEIGHT, need());
    bg.setSize(850, height);
    hint.setY(DIALOG_TOP + height - 10);
    dialog.setY(-Math.min(Math.max(0, DIALOG_TOP + height - DIALOG_MAX_BOTTOM), DIALOG_TOP - DIALOG_MIN_TOP));
  }
  /** The lowest edge of what the open dialog holds (body, art, buttons), in the dialog's own coordinates. */
  private dialogContentBottom() {
    const dialog = this.dialog;
    if (!dialog) return 0;
    return Math.max(DIALOG_TOP, ...dialog.list.filter(o => o !== this.dialogBg && o !== this.dialogHint).map(o => {
      const g = o as unknown as { y: number; displayHeight: number; originY: number };
      return g.y + g.displayHeight * (1 - g.originY);
    }));
  }
  /** A tappable button in the open dialog that F does not press (for dialogs with several actions). */
  private dialogLink(text: string, x: number, y: number, size: number, action: () => void) {
    const b = this.add.text(x, y, `[ ${text} ]`, { fontFamily: soloFont, fontSize: `${size}px`, color: "#f2d5a0", backgroundColor: "#35524c", padding: { x: 14, y: 9 } }).setInteractive({ useHandCursor: true });
    b.on("pointerdown", () => { this.linkTapped = true; action(); });
    this.addToDialog(b);
    return b;
  }
  // ---- Save backup (from the notes) ----
  private addBackupButton() {
    if (!this.dialog) return;
    this.dialogLink(`存檔備份${this.ui("（B）", "")}`, 85, this.dialogContentBottom() + 14, 18, () => this.openBackup());
    this.dialogBackup = true;
  }
  private openBackup() {
    this.show("存檔備份", "存檔碼會把這個瀏覽器裡所有關卡的進度打包成一串文字。\n換手機或電腦時：在原本的裝置按「匯出存檔碼」，把整串複製下來；到新裝置按「貼上存檔碼」。\n「清除進度」會讓所有關卡從頭開始，要連按兩次才會清除。");
    const y = this.dialogContentBottom() + 20;
    this.dialogLink("匯出存檔碼", 85, y, 22, () => this.exportSaves());
    this.dialogLink("貼上存檔碼", 315, y, 22, () => this.importSaves());
    let armed = false;
    const clear = this.dialogLink("清除進度", 545, y, 22, () => {
      if (!armed) { armed = true; clear.setText("[ 再按一次確認清除 ]").setBackgroundColor("#7a2a22"); return; }
      try { clearSoloSaves(); } catch { this.show("無法清除", "這個瀏覽器不讓遊戲改動儲存空間，進度沒有改變。"); return; }
      this.restartFromSaves("所有關卡的進度已清除，從頭開始");
    });
  }
  private exportSaves() {
    let result: { code: string; levels: number };
    try { result = exportSoloSaves(); } catch { this.show("無法匯出", "這個瀏覽器不讓遊戲讀取儲存空間，所以沒有存檔可以匯出。"); return; }
    if (!result.levels) { this.show("還沒有存檔", "這個瀏覽器裡還沒有任何關卡的進度可以匯出。"); return; }
    navigator.clipboard?.writeText(result.code).then(() => this.notify("存檔碼已複製"), () => {});
    window.prompt(`存檔碼（${result.levels} 關的進度）：整串複製，存到記事本或傳給自己。`, result.code);
  }
  private importSaves() {
    const raw = window.prompt("貼上存檔碼（會取代這個瀏覽器裡所有關卡的進度）：", "");
    if (raw === null || !raw.trim()) return;
    const saves = parseSoloSaves(raw);
    if (!saves) { this.show("存檔碼不對", "這串文字不是有效的存檔碼，進度沒有改變。\n請確認整串都有複製到（開頭是 PL1.）。"); return; }
    try { importSoloSaves(saves); } catch { this.show("無法匯入", "這個瀏覽器不讓遊戲寫入儲存空間，進度沒有改變。"); return; }
    this.restartFromSaves(`已匯入 ${Object.keys(saves).length} 關的進度`);
  }
  /** Every level drops its in-memory progress and reads the browser save again; this one restarts now. */
  private restartFromSaves(message: string) {
    SoloLevelScene.saveEpoch++;
    SoloLevelScene.restartNotice = message;
    this.closeDialog();
    this.feel.clear();
    this.scene.restart();
  }
  /** Take the dialog off the screen without counting it as closed (another one replaces it). */
  private dropDialog() {
    this.dialog?.destroy(true); this.dialog = undefined; this.dialogConfirm = undefined; this.tapClose = false;
    this.dialogBg = undefined; this.dialogBody = undefined; this.dialogHint = undefined; this.dialogBackup = false;
  }
  protected closeDialog() {
    if (!this.dialog) return;
    this.dropDialog(); this.physics.resume();
    if (this.respawnGrace) { this.respawnGrace = false; this.hurtAt = this.time.now + 2500; }
  }
  /**
   * Put something into the open dialog. The dialog is pinned to the screen (scroll factor 0), but Phaser checks
   * taps against each child's own scroll factor, so a tappable child must be pinned too or a tap misses it
   * once the camera has moved (and then counts as a tap outside the dialog, which closes it).
   */
  protected addToDialog(...objects: Phaser.GameObjects.GameObject[]) {
    for (const o of objects) (o as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor?.(0);
    this.dialog?.add(objects);
    if (this.dialogHint) this.dialog?.bringToTop(this.dialogHint);
    this.fitDialog();
  }
  /** A clickable button inside the open dialog; F does the same. */
  protected dialogButton(text: string, x: number, y: number, action: () => void) {
    const b = this.add.text(x, y, `[ ${text}${this.ui("（F）", "")} ]`, { fontFamily: soloFont, fontSize: "24px", color: "#f2d5a0", backgroundColor: "#35524c", padding: { x: 18, y: 12 } }).setInteractive({ useHandCursor: true });
    b.on("pointerdown", action);
    this.addToDialog(b);
    this.dialogConfirm = action;
  }
  // ---- Step list (only for levels that give `steps`) ----
  /** The first step not yet done, or undefined when all are done (or the level has no steps). */
  protected currentStep() { return this.level.steps?.find(s => !this.has(s.flag)); }
  /** The HUD line for a step. Levels may override it to add counts or the tide. */
  protected stepHint(step: SoloStep) { return step.hint; }
  /** The list line for a step. Levels may override it to add counts. */
  protected stepLabel(step: SoloStep) { return step.label; }
  /** The next step's HUD line, or "" when every step is done. */
  protected nextStep() { const s = this.currentStep(); return s ? this.stepHint(s) : ""; }
  /** Every step on its own line: ✓ done, ▶ next, ・ later. For the notes and the panel. */
  protected stepList() {
    const next = this.currentStep();
    return (this.level.steps ?? []).map(s => `${this.has(s.flag) ? "✓" : s === next ? "▶" : "・"} ${this.stepLabel(s)}`).join("\n");
  }
  /** Redraw the HUD (and the step list) now, also while a dialog is open. An empty HUD hides its dark box. */
  protected refreshHud() {
    if (!this.hud?.active) return;
    const low = this.tide < this.level.tide.lowMs;
    const text = this.hudText(low, low && this.tide > this.level.tide.lowMs - 4000);
    this.hud.setText(text).setVisible(text !== "");
    this.drawStepPanel();
  }
  private drawStepPanel() {
    const steps = this.level.steps;
    if (!this.stepPanel || !steps) return;
    this.stepPanel.setVisible(!this.challenge);
    if (this.challenge) return;
    const done = steps.filter(s => this.has(s.flag)).length;
    this.stepPanel.setText(`步驟 ${done}/${steps.length}\n${this.stepList()}`).setY(this.hud.getBottomLeft().y! + 8);
  }
  protected tagCount() { return this.level.tags.filter((_, i) => this.has(`tag${i}`)).length; }
  protected bestRank(prefix: string): SoloRank | undefined { return SOLO_RANKS.find(r => this.has(`${prefix}${r}`)); }
  /** Grade a run and keep the best grade as a flag such as `rankA` or `challengeRankS`. */
  protected grade(kind: "story" | "challenge") {
    const secs = this.runMs / 1000;
    const limits = this.level.rankLimits[kind];
    const rank: SoloRank = secs <= limits.S[0] && this.hitsTaken <= limits.S[1] ? "S" : secs <= limits.A[0] && this.hitsTaken <= limits.A[1] ? "A" : "B";
    const prefix = kind === "story" ? "rank" : "challengeRank";
    const best = this.bestRank(prefix);
    if (!best || SOLO_RANKS.indexOf(rank) < SOLO_RANKS.indexOf(best)) this.award(`${prefix}${rank}`);
    const clock = `${Math.floor(secs / 60)} 分 ${Math.floor(secs % 60)} 秒`;
    return { rank, text: `評等 ${rank}（用時 ${clock}・受傷 ${this.hitsTaken} 次）　最佳 ${this.bestRank(prefix)}` };
  }
  protected spawnX() { return this.challenge ? this.runCheckpoint : this.progress.checkpoint; }
  protected spawnY() { return this.level.checkpointY?.[this.spawnX()] ?? 420; }
  /** A checkpoint's place along the route; later ones replace earlier ones. */
  private routeRank(x: number) { const order = this.level.checkpointOrder; return order ? order.indexOf(x) : x; }
  private pickTags() {
    const tags = this.level.tags;
    for (const [i, g] of this.tagArt) {
      if (Math.abs(tags[i][0] - this.hero.x) > 26 || Math.abs(tags[i][1] - this.hero.y) > 40) continue;
      this.tagArt.delete(i);
      this.award(`tag${i}`, 5);
      this.feel.burst(g.x, g.y, 0xffe08a);
      g.destroy();
      this.feel.audio.playVolumePreview();
      const n = this.tagCount();
      if (n === tags.length) { this.award("tagsAll", 30); this.feel.audio.playLevelUpSound(); this.notify(this.tagsDoneText()); }
      else this.notify(this.tagPickedText(n, tags.length));
    }
  }
  protected tagPickedText(n: number, total: number) { return `撿到遺落的貨籤 ${n}/${total}（+5 金幣）`; }
  protected tagsDoneText() { return "遺落的貨籤全部找齊！額外獲得 30 金幣"; }
  protected respawn(reason = "手動返回檢查點") {
    this.hero.setPosition(this.spawnX(), this.spawnY()).setVelocity(0, 0);
    this.hp = 100; this.submergedMs = 0;
    this.knockedUntil = 0; this.dodgeUntil = 0; this.swingUntil = 0;
    this.foes.clearProjectiles();
    this.heroArt.setPosition(this.hero.x, this.hero.y);
    this.show("已返回檢查點", `${reason}\n\n回到${this.level.checkpoints[this.spawnX()] ?? "檢查點"}，體力已恢復。\n任務、藏物與金幣都保留，不扣獎勵。`);
    // 2.5 s of safety, counted from when this dialog closes (it used to run out while the player was still reading).
    this.respawnGrace = true; this.hurtAt = Number.POSITIVE_INFINITY;
    this.refreshHud();
  }

  update(time: number, delta: number) {
    if (!this.hero) return;
    const L = this.level;
    if (this.dialog) {
      // Taps made while a dialog is open (including the one that closes it) don't carry over.
      this.touch.frame(time);
      if (Phaser.Input.Keyboard.JustDown(this.keys.M)) this.notify(this.feel.toggleMute() ? "音效已關閉（M 重新開啟）" : "音效已開啟");
      if (this.dialogBackup && Phaser.Input.Keyboard.JustDown(this.keys.B)) { this.openBackup(); return; }
      this.notice.setVisible(time < this.noticeUntil).setY(34);
      if (this.dialogConfirm && Phaser.Input.Keyboard.JustDown(this.keys.F)) { this.dialogConfirm(); return; }
      if (Phaser.Input.Keyboard.JustDown(this.keys.E) || this.tapClose) this.closeDialog();
      return;
    }
    if (this.feel.frozen(time)) return;
    // Read touch only after hit-stop, so a tap during the freeze still lands, like a held key.
    this.taps = this.touch.frame(time);
    this.tideClock += Math.min(delta, 100);
    this.runMs += Math.min(delta, 100);
    this.tide = this.tideClock % L.tide.period;
    const low = this.tide < L.tide.lowMs;
    const warning = low && this.tide > L.tide.lowMs - 4000;
    // The visible water surface is also the actual drowning threshold.
    const targetWaterY = low ? L.tide.lowY : L.tide.highY;
    this.waterY = Phaser.Math.Linear(this.waterY, targetWaterY, Math.min(delta / 900, 1));
    this.water?.setDisplaySize(L.width, L.height - this.waterY).setFillStyle(low ? 0x318da3 : 0x4076bc, 0.68);
    if (this.waves) {
      this.waves.clear().lineStyle(3, warning ? 0xffc06a : 0xa8ebef, 0.9);
      for (let x = 0; x < L.width; x += 35) {
        this.waves.lineBetween(x, this.waterY + Math.sin(time / 350 + x / 35) * 3, x + 25, this.waterY + Math.sin(time / 350 + x / 35 + 1) * 3);
      }
    }
    this.drawTitle();
    this.notice.setVisible(time < this.noticeUntil).setY(this.hud.visible ? this.hud.getBottomLeft().y! + 10 : 12);
    const input = (this.keys.D.isDown || this.touch.held("right") ? 1 : 0) - (this.keys.A.isDown || this.touch.held("left") ? 1 : 0);
    if (Phaser.Input.Keyboard.JustDown(this.keys.M) || this.taps.has("mute")) this.notify(this.feel.toggleMute() ? this.ui("音效已關閉（M 重新開啟）", "音效已關閉（再點「靜音」開啟）") : "音效已開啟");
    if ((Phaser.Input.Keyboard.JustDown(this.keys.L) || Phaser.Input.Keyboard.JustDown(this.keys.SHIFT) || this.taps.has("dodge")) && time > this.dodgeReadyAt && time > this.knockedUntil) {
      if (input) this.facing = input;
      this.dodgeUntil = time + 260; this.dodgeReadyAt = time + 650;
      this.hurtAt = Math.max(this.hurtAt, time + 380);
      this.feel.dodgeSound();
      this.onDodge();
    }
    if (time < this.dodgeUntil) {
      this.hero.setVelocityX(this.facing * 480);
      if (time > this.ghostAt) { this.feel.afterimage(this.heroArt); this.ghostAt = time + 45; }
    } else if (time >= this.knockedUntil) {
      // Swinging slows you down so each hit feels planted.
      this.hero.setVelocityX(input * WALK_SPEED * this.moveScale() * (time < this.swingUntil ? 0.35 : 1));
      if (input && time >= this.swingUntil) this.facing = input;
    }
    if ((Phaser.Input.Keyboard.JustDown(this.keys.W) || Phaser.Input.Keyboard.JustDown(this.keys.SPACE) || this.taps.has("jump")) && (this.hero.body as Phaser.Physics.Arcade.Body).blocked.down) this.hero.setVelocityY(-530 * this.jumpScale());
    if (Phaser.Input.Keyboard.JustDown(this.keys.R) || this.taps.has("checkpoint")) { this.respawn(); return; }
    if (this.hero.y > L.height - 30) { this.respawn("落入深水，船工將你救回岸上。"); return; }
    this.submergedMs = this.hero.y > this.waterY ? this.submergedMs + delta : 0;
    if (this.submergedMs > 0) this.notify("水位已淹過通道！快回岸上或跳上木台");
    if (this.submergedMs > 1600) { this.respawn("在漲潮通道停留太久，船工將你救回岸上。"); return; }
    this.tideWarning(warning);
    const checkpoint = this.checkpointAt((this.hero.body as Phaser.Physics.Arcade.Body).blocked.down);
    if (checkpoint && checkpoint !== this.spawnX() && (L.checkpointLatest || this.routeRank(checkpoint) > this.routeRank(this.spawnX()))) {
      if (this.challenge) this.runCheckpoint = checkpoint; else { this.progress.checkpoint = checkpoint; this.save(); }
      this.notify("檢查點已更新，失足後會從附近重新出發");
    }
    this.pickTags();
    // Closest visible spot wins, so neighbouring spots don't shadow each other.
    const near = L.spots.filter(s => this.shown(s) && this.promptReady(s) && Math.abs(s.x - this.hero.x) < 65 && Math.abs(s.y - this.hero.y) < 80)
      .sort((a, b) => Math.abs(a.x - this.hero.x) - Math.abs(b.x - this.hero.x))[0];
    // Nothing nearby: the current goal, so the line under the hero never goes out of date.
    const promptText = near ? `${this.ui("E", "互動")} · ${this.spotLabel(near)}` : this.objective();
    this.prompt.setText(promptText).setVisible(promptText !== "");
    this.touch.setInteractReady(!!near);
    if (Phaser.Input.Keyboard.JustDown(this.keys.E) || this.taps.has("interact")) { if (near) this.interact(near.id); else this.interactIdle(); }
    if (Phaser.Input.Keyboard.JustDown(this.keys.Q) || this.taps.has("notes")) { this.showNotes(); this.addBackupButton(); }
    if (this.fight(time, delta, !low)) return;
    this.refreshHud();
    this.syncHeroArt(time);
  }

  /** Seconds left in the current low or high tide, for the HUD. */
  protected tideSecondsLeft(low: boolean) { return Math.ceil((low ? this.level.tide.lowMs - this.tide : this.level.tide.period - this.tide) / 1000); }

  /** Attacks, the skill, enemy moves and the damage the hero takes. */
  private fight(time: number, delta: number, highTide: boolean): boolean {
    const skill = Phaser.Input.Keyboard.JustDown(this.keys.J) || this.taps.has("skill");
    const attack = Phaser.Input.Keyboard.JustDown(this.keys.K) || this.taps.has("attack");
    if ((attack || skill) && !this.canAttack()) this.onBlockedAttack();
    else if ((attack || skill) && time > this.attackAt && time >= this.dodgeUntil) {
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
      this.onHurt();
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
