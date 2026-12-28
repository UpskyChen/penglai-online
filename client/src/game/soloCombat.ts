import Phaser from "phaser";
import type { SkillId } from "@penglai/shared";
import { GameAudioManager } from "./audioManager";
import {
  basicInkSlashAnimationKey,
  basicInkSlashTextureKey,
  optionalSpriteSheets,
  playerAnimationKeys,
  playerAnimationTextureKeys,
  skillEffectAssets
} from "./assetManifest";

/**
 * Combat feel and enemy behaviour for the standalone levels.
 * 安平 is the first user; 滬尾 and later levels are meant to reuse this file as is.
 * Everything runs in the browser: nothing here talks to the server or touches saves.
 */

const soloSheetKeys: string[] = [
  playerAnimationTextureKeys.idle,
  playerAnimationTextureKeys.run,
  playerAnimationTextureKeys.jump,
  playerAnimationTextureKeys.attack,
  playerAnimationTextureKeys.skill,
  basicInkSlashTextureKey,
  skillEffectAssets.impact.textureKey
];
// Frame sizes come from the multiplayer manifest, so both builds read the same sheets the same way.
const soloSheets = optionalSpriteSheets.filter(sheet => soloSheetKeys.includes(sheet.key));

/** Queue the hero, slash and impact sheets. `baseUrl` is Vite's BASE_URL. */
export function preloadSoloCombat(scene: Phaser.Scene, baseUrl: string) {
  for (const s of soloSheets) scene.load.spritesheet(s.key, baseUrl + s.path, { frameWidth: s.frameWidth, frameHeight: s.frameHeight });
}

/** Create animations for every sheet that actually loaded; missing art falls back quietly. */
export function createSoloCombatAnims(scene: Phaser.Scene) {
  for (const s of soloSheets) {
    if (!scene.textures.exists(s.key) || scene.anims.exists(s.animationKey)) continue;
    scene.anims.create({ key: s.animationKey, frames: scene.anims.generateFrameNumbers(s.key, { start: 0, end: s.frameCount - 1 }), frameRate: s.frameRate, repeat: s.repeat });
  }
}

export type HeroPose = "idle" | "run" | "jump" | "attack" | "skill";

/**
 * Show a pose on the hero's art sprite. All sheets are 80 px tall with the hero centred,
 * so the art can sit on the physics body's centre whatever the frame width.
 * `restart` replays one-shot poses (attack, skill) on every swing.
 */
export function playHeroPose(art: Phaser.GameObjects.Sprite, pose: HeroPose, fallbackKey: string, restart = false) {
  const anim = playerAnimationKeys[pose];
  if (art.scene.anims.exists(anim)) {
    if (restart || art.anims.currentAnim?.key !== anim) art.play(anim);
    return;
  }
  if (art.texture.key !== fallbackKey) art.setTexture(fallbackKey);
  art.stop();
}

/** Hit-stop, flashes, sparks and sound: the "打擊感" layer. */
export class SoloCombatFeel {
  readonly audio = new GameAudioManager();
  private freezeUntil = 0;

  /** `canResume` says whether physics may restart after a hit-stop (not while a dialog is open). */
  constructor(private readonly scene: Phaser.Scene, private readonly font: string, private readonly canResume: () => boolean) {
    this.audio.loadSettings();
  }

  /** Freeze the action for a few frames so a hit lands with weight. */
  hitStop(ms: number) {
    const until = this.scene.time.now + ms;
    if (until <= this.freezeUntil) return;
    this.freezeUntil = until;
    this.scene.physics.pause();
    this.scene.anims.pauseAll();
  }

  /** Call first thing in update(). Returns true while a hit-stop holds. */
  frozen(time: number) {
    if (!this.freezeUntil) return false;
    if (time < this.freezeUntil) return true;
    this.freezeUntil = 0;
    this.scene.anims.resumeAll();
    if (this.canResume()) this.scene.physics.resume();
    return false;
  }

  /** Release a hit-stop at once, e.g. before a scene restart. */
  clear() {
    if (!this.freezeUntil) return;
    this.freezeUntil = 0;
    this.scene.anims.resumeAll();
  }

  slash(x: number, y: number, dir: number, heavy: boolean) {
    const s = this.scene;
    if (s.textures.exists(basicInkSlashTextureKey) && s.anims.exists(basicInkSlashAnimationKey)) {
      const fx = s.add.sprite(x + dir * 38, y - 2, basicInkSlashTextureKey).setFlipX(dir < 0).setScale(heavy ? 1 : 0.75).setDepth(10);
      if (heavy) fx.setTint(0xffe08a);
      fx.play(basicInkSlashAnimationKey);
      fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => fx.destroy());
      return;
    }
    const g = s.add.graphics().setPosition(x, y).setScale(dir, 1).setDepth(10);
    g.lineStyle(heavy ? 10 : 7, 0xffdf92, 0.95).beginPath().arc(0, 0, heavy ? 92 : 78, -1.1, 1.1, false).strokePath();
    s.tweens.add({ targets: g, alpha: 0, duration: 200, onComplete: () => g.destroy() });
  }

  impact(x: number, y: number, big: boolean) {
    const s = this.scene;
    const fx = skillEffectAssets.impact;
    if (s.textures.exists(fx.textureKey) && s.anims.exists(fx.animationKey)) {
      const sprite = s.add.sprite(x, y, fx.textureKey).setScale(big ? 0.85 : 0.55).setDepth(11).setBlendMode(Phaser.BlendModes.ADD);
      sprite.play(fx.animationKey);
      sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => sprite.destroy());
    }
    const spark = s.add.circle(x, y, big ? 14 : 9, 0xffffff, 0.85).setDepth(11).setBlendMode(Phaser.BlendModes.ADD);
    s.tweens.add({ targets: spark, scale: big ? 2.4 : 1.8, alpha: 0, duration: 180, onComplete: () => spark.destroy() });
  }

  /** Little squares flying out of a defeated enemy. */
  burst(x: number, y: number, color: number) {
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * 2 * i) / 10 + Math.random() * 0.4;
      const bit = this.scene.add.rectangle(x, y, 6, 6, color).setDepth(11);
      this.scene.tweens.add({ targets: bit, x: x + Math.cos(a) * (40 + Math.random() * 30), y: y + Math.sin(a) * (30 + Math.random() * 30) - 20, alpha: 0, angle: 180, duration: 420, ease: "Quad.easeOut", onComplete: () => bit.destroy() });
    }
  }

  floatText(x: number, y: number, text: string, color: string, size = 25) {
    const label = this.scene.add.text(x, y - 30, text, { fontFamily: this.font, fontSize: `${size}px`, color, stroke: "#102a2e", strokeThickness: 4 }).setOrigin(0.5).setDepth(20);
    this.scene.tweens.add({ targets: label, y: y - 85, alpha: 0, duration: 650, onComplete: () => label.destroy() });
  }

  /** A fading copy of the hero's current frame, for dodges. */
  afterimage(art: Phaser.GameObjects.Sprite) {
    const ghost = this.scene.add.image(art.x, art.y, art.texture.key, art.frame.name)
      .setScale(art.scaleX, art.scaleY).setFlipX(art.flipX).setTint(0x8defff).setAlpha(0.55).setDepth(art.depth - 1);
    this.scene.tweens.add({ targets: ghost, alpha: 0, duration: 260, onComplete: () => ghost.destroy() });
  }

  swingSound(skill: boolean) { this.audio.playAttackSound(skill, skill ? "sword-cleave" : undefined); }
  hitSound(skill: boolean, defeated: boolean) { this.audio.playHitSound(skill, defeated, (skill ? "sword-cleave" : undefined) as SkillId | undefined); }
  hurtSound() { this.audio.playBlockedSound(); }
  dodgeSound() { this.audio.playMissSound(false); }
  toggleMute() { this.audio.setMuted(!this.audio.isMuted()); return this.audio.isMuted(); }
}

/**
 * A boss drawn as P11 sheets (see scripts/assets/p11-records.json): `${base}_idle.png` (4 frames),
 * `${base}_attack.png` (4 frames: 1–2 wind-up, 3–4 strike) and `${base}_stun.png` (2 frames), all facing right.
 * Shown at scale 1 with the feet on row `footRow`. Only the look changes: moves, health and damage stay with the enemy kind.
 */
export interface SoloBossArt {
  key: string;
  base: string;
  frameWidth: number;
  frameHeight: number;
  footRow: number;
  /**
   * Half the drawn body's width at rest, and how far the strike frames reach forward, in px from the sprite's centre
   * plus the hero's half-width, so a touch counts where the drawing touches.
   */
  bodyHalfWidth: number;
  strikeHalfWidth: number;
}

/** Animation keys for a boss's poses; a missing one falls back to idle. */
export interface SoloEnemyPoses { idle: string; windup?: string; strike?: string; stun?: string }

/** Queue a boss's three sheets. A file that fails to load leaves no texture, and the level uses its old stand-in. */
export function preloadBossArt(scene: Phaser.Scene, assetRoot: string, art: SoloBossArt) {
  const size = { frameWidth: art.frameWidth, frameHeight: art.frameHeight };
  scene.load.spritesheet(art.key, `${assetRoot}${art.base}_idle.png`, size);
  scene.load.spritesheet(`${art.key}-attack`, `${assetRoot}${art.base}_attack.png`, size);
  scene.load.spritesheet(`${art.key}-stun`, `${assetRoot}${art.base}_stun.png`, size);
}

/** Make the pose animations for whichever of a boss's sheets loaded. */
export function createBossArtAnims(scene: Phaser.Scene, art: SoloBossArt) {
  const make = (key: string, texture: string, start: number, end: number, frameRate: number, repeat: number) => {
    if (!scene.textures.exists(texture) || scene.anims.exists(key)) return;
    scene.anims.create({ key, frames: scene.anims.generateFrameNumbers(texture, { start, end }), frameRate, repeat });
  };
  make(`${art.key}-idle`, art.key, 0, 3, 5, -1);
  make(`${art.key}-windup`, `${art.key}-attack`, 0, 1, 4, 0);
  make(`${art.key}-strike`, `${art.key}-attack`, 2, 3, 8, 0);
  make(`${art.key}-stun`, `${art.key}-stun`, 0, 1, 4, -1);
}

/** The poses that exist for a boss, or undefined when its idle sheet did not load. */
export function bossPoses(scene: Phaser.Scene, art: SoloBossArt): SoloEnemyPoses | undefined {
  const has = (k: string) => scene.anims.exists(k) ? k : undefined;
  const idle = has(`${art.key}-idle`);
  if (!idle) return undefined;
  return { idle, windup: has(`${art.key}-windup`), strike: has(`${art.key}-strike`), stun: has(`${art.key}-stun`) };
}

export type SoloEnemyKind = "rat" | "slime" | "puppet" | "guardian" | "thief" | "wisp" | "crab";
type EnemyState = "patrol" | "chase" | "windup" | "lunge" | "recover" | "dead";
type EnemyBody = Phaser.GameObjects.Sprite | Phaser.GameObjects.Rectangle;
type BossMove = "dash" | "wave";

export interface SoloEnemy {
  kind: SoloEnemyKind;
  name: string;
  body: EnemyBody;
  /** True when the art faces left at rest. */
  facesLeft: boolean;
  hp: number;
  maxHp: number;
  /** Patrol limits and the floor top the enemy stands on. */
  minX: number;
  maxX: number;
  floorY: number;
  dir: 1 | -1;
  /** Knockback speed, px/s, decays every frame. */
  vx: number;
  state: EnemyState;
  stateUntil: number;
  hitAt: number;
  /** Slime hops: height above the floor and when the current hop ends. */
  hopY: number;
  hopStart: number;
  hopEnd: number;
  /** Next shot (puppet) or next boss move. */
  nextActionAt: number;
  pending?: BossMove;
  lastMove?: BossMove;
  /** Boss only: second phase after half health, stronger at high tide. */
  phase: 1 | 2;
  enraged: boolean;
  engaged: boolean;
  /** Thief only: the escape path and where it makes its last stand. */
  route?: { x: number; y: number }[];
  routeIndex: number;
  arena?: { minX: number; maxX: number };
  bar: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  alert: Phaser.GameObjects.Text;
  onDefeat?: () => void;
  onSummon?: () => void;
  /** Resting tint (a recoloured boss); flashes still override it. */
  tint?: number;
  summonNotice?: string;
  /** Guardian only: lit zones that stun it, and when it can be stunned again. */
  lights?: () => LightZone[];
  stunNotice?: string;
  engageNotice?: string;
  enrageNotice?: string;
  calmNotice?: string;
  stunUntil: number;
  stunReadyAt: number;
  /** Wisp only: where it drifts when idle, its height limits, and the lamp it wants to blow out. */
  homeX: number;
  homeY: number;
  minY: number;
  maxY: number;
  lure?: () => { x: number; y: number } | undefined;
  onLure?: () => void;
  lureMs: number;
  lureWarned: boolean;
  /** Crab only: burrows (harmless and unhittable) at high tide. */
  lowTideOnly: boolean;
  hidden: boolean;
  turnAt: number;
  /** Optional drawn poses (bosses with P11 art); without them the sprite keeps the animation it was given. */
  poses?: SoloEnemyPoses;
  /** Optional touch half-widths that follow the drawing, at rest and while lunging (default: the kind's halfWidth). */
  bodyHalfWidth?: number;
  strikeHalfWidth?: number;
  /** Look only: keeps the strike pose up for a moment after a ground wave, which has no lunge of its own. */
  strikeUntil: number;
}

/** A strip of lamplight on the floor. */
export interface LightZone { minX: number; maxX: number }

export interface SoloEnemyOptions {
  kind: SoloEnemyKind;
  name: string;
  body: EnemyBody;
  hp: number;
  minX: number;
  maxX: number;
  floorY: number;
  facesLeft?: boolean;
  onDefeat?: () => void;
  /** Guardian only: called once when it drops to half health. */
  onSummon?: () => void;
  /** Thief only: runs along these floor points (x, floor top) when the hero comes near, then fights in `arena`. */
  route?: { x: number; y: number }[];
  arena?: { minX: number; maxX: number };
  /** Resting tint, e.g. to recolour a reused boss sprite. */
  tint?: number;
  /** Guardian only: the notice shown when it calls for help (default: summons rats). */
  summonNotice?: string;
  /** Guardian only: standing in a lit zone stuns it for 3 s and it takes double damage. */
  lights?: () => LightZone[];
  /** Guardian only: the notice shown when a lit zone stuns it (default: the lamplight line). */
  stunNotice?: string;
  /**
   * Guardian only: the notices for meeting it and for its high/low swing, for levels where the swing is not the tide.
   * Default: the tide lines (「喊『跳！』會掀潮浪」, 「漲潮了！」, 「退潮了」).
   */
  engageNotice?: string;
  enrageNotice?: string;
  calmNotice?: string;
  /** Wisp only: flies between minY and maxY (floor-top units) and drifts to `lure()`; after 2.5 s there it calls `onLure`. */
  minY?: number;
  maxY?: number;
  lure?: () => { x: number; y: number } | undefined;
  onLure?: () => void;
  /** Crab only: hides in the sand at high tide. */
  lowTideOnly?: boolean;
  /** Drawn poses for wind-up, strike and stun; see SoloEnemy.poses. */
  poses?: SoloEnemyPoses;
  bodyHalfWidth?: number;
  strikeHalfWidth?: number;
}

export interface HeroState { x: number; y: number }
/** Damage the hero would take this frame; the scene decides about invulnerability. */
export interface HeroHit { damage: number; fromX: number }
export interface StrikeResult { hits: number; kills: number }

interface Tuning {
  patrol: number; chase: number; sight: number; reach: number;
  windup: number; lunge: number; lungeMs: number; recover: number;
  contact: number; lungeDamage: number; halfWidth: number; color: number;
}
/** Speeds (px/s), reach (px) and timings (ms) for each kind. */
const tuning: Record<SoloEnemyKind, Tuning> = {
  rat: { patrol: 55, chase: 105, sight: 230, reach: 80, windup: 420, lunge: 400, lungeMs: 230, recover: 650, contact: 12, lungeDamage: 15, halfWidth: 30, color: 0xf0bac1 },
  slime: { patrol: 90, chase: 150, sight: 260, reach: 0, windup: 0, lunge: 0, lungeMs: 0, recover: 0, contact: 10, lungeDamage: 10, halfWidth: 26, color: 0xa8d8d5 },
  puppet: { patrol: 35, chase: 70, sight: 340, reach: 130, windup: 520, lunge: 0, lungeMs: 0, recover: 500, contact: 8, lungeDamage: 8, halfWidth: 22, color: 0xd8c3a0 },
  thief: { patrol: 0, chase: 150, sight: 230, reach: 80, windup: 420, lunge: 380, lungeMs: 230, recover: 650, contact: 8, lungeDamage: 12, halfWidth: 30, color: 0xffd27a },
  guardian: { patrol: 45, chase: 60, sight: 330, reach: 150, windup: 650, lunge: 480, lungeMs: 450, recover: 700, contact: 18, lungeDamage: 22, halfWidth: 50, color: 0xc6e5ff },
  wisp: { patrol: 50, chase: 95, sight: 240, reach: 0, windup: 0, lunge: 0, lungeMs: 0, recover: 350, contact: 10, lungeDamage: 10, halfWidth: 22, color: 0xffe9a0 },
  crab: { patrol: 40, chase: 75, sight: 220, reach: 75, windup: 600, lunge: 330, lungeMs: 220, recover: 800, contact: 12, lungeDamage: 16, halfWidth: 32, color: 0xf0a878 }
};
const STUN_MS = 3000;
const STUN_COOLDOWN_MS = 5000;
const LURE_MS = 2500;

interface Shot { body: Phaser.GameObjects.Arc; vx: number; until: number; damage: number }
interface Wave { body: Phaser.GameObjects.Rectangle; vx: number; until: number; damage: number; floorY: number }

/**
 * Enemies for the standalone levels.
 * - 鼠 (rat): patrols, chases, warns with a red flash and "!", then lunges.
 * - 凝膠 (slime): moves only by hopping, hops faster toward the hero.
 * - 木偶 (puppet): keeps its distance and throws mist balls; a swing cuts them.
 * - 偷單鼠 (thief): runs off along a fixed path when the hero comes near, then fights like a rat.
 * - 守衛 (guardian): telegraphed dash ("!") and ground wave ("跳！"); at half health it calls
 *   for help, and at high tide it gets faster and hits harder. With `lights`, lamplight stuns it.
 * - 鬼火 (wisp): floats free of floors, chases a nearby hero, otherwise drifts to a lit lamp to blow it out.
 * - 寄居蟹 (crab): its shell blocks hits from the front; hit it from behind or while it raises its claw.
 */
export class SoloEnemies {
  readonly list: SoloEnemy[] = [];
  /** Short messages for the player, e.g. a boss changing phase. */
  onNotice?: (text: string) => void;
  private shots: Shot[] = [];
  private waves: Wave[] = [];

  constructor(private readonly scene: Phaser.Scene, private readonly feel: SoloCombatFeel, private readonly font: string) {}

  add(o: SoloEnemyOptions) {
    const body = o.body;
    if (body instanceof Phaser.GameObjects.Rectangle) body.setOrigin(0.5, 1);
    body.setPosition(body.x, o.floorY).setDepth(7);
    const e: SoloEnemy = {
      kind: o.kind, name: o.name, body, facesLeft: o.facesLeft ?? false,
      hp: o.hp, maxHp: o.hp, minX: o.minX, maxX: o.maxX, floorY: o.floorY,
      dir: -1, vx: 0, state: "patrol", stateUntil: 0, hitAt: 0,
      hopY: 0, hopStart: 0, hopEnd: 0, nextActionAt: 0, phase: 1, enraged: false, engaged: false,
      onDefeat: o.onDefeat, onSummon: o.onSummon, route: o.route, routeIndex: 0, arena: o.arena,
      tint: o.tint, summonNotice: o.summonNotice, lights: o.lights, stunNotice: o.stunNotice, engageNotice: o.engageNotice, enrageNotice: o.enrageNotice, calmNotice: o.calmNotice, stunUntil: 0, stunReadyAt: 0,
      homeX: body.x, homeY: o.floorY, minY: o.minY ?? o.floorY, maxY: o.maxY ?? o.floorY,
      lure: o.lure, onLure: o.onLure, lureMs: 0, lureWarned: false,
      lowTideOnly: !!o.lowTideOnly, hidden: false, turnAt: 0,
      poses: o.poses, bodyHalfWidth: o.bodyHalfWidth, strikeHalfWidth: o.strikeHalfWidth, strikeUntil: 0,
      bar: this.scene.add.graphics().setDepth(12),
      label: this.scene.add.text(body.x, 0, o.name, { fontFamily: this.font, fontSize: "14px", color: "#ffdbd7", backgroundColor: "#16332e" }).setOrigin(0.5).setDepth(12),
      alert: this.scene.add.text(body.x, 0, "!", { fontFamily: this.font, fontSize: "30px", color: "#ff6a5f", stroke: "#102a2e", strokeThickness: 5 }).setOrigin(0.5).setDepth(13).setVisible(false)
    };
    this.list.push(e);
    return e;
  }

  alive() { return this.list.filter(e => e.state !== "dead"); }

  /** Move every enemy, shot and wave one frame and report what touched the hero. */
  update(time: number, delta: number, hero: HeroState, world: { highTide: boolean }): HeroHit[] {
    const dt = Math.min(delta, 100) / 1000;
    const hits: HeroHit[] = [];
    for (const e of this.list) {
      if (e.state === "dead") continue;
      const t = tuning[e.kind];
      const sameLevel = hero.y > e.floorY - 95 && hero.y < e.floorY + 30;
      const move = e.kind === "slime" ? this.slime(e, time, hero, sameLevel)
        : e.kind === "wisp" ? this.wisp(e, time, dt, hero)
        : e.kind === "crab" ? this.crab(e, time, hero, sameLevel, world.highTide)
        : e.kind === "puppet" ? this.puppet(e, time, hero, sameLevel)
          : e.kind === "guardian" ? this.guardian(e, time, hero, sameLevel, world.highTide)
            : e.kind === "thief" && this.fleeing(e) ? this.flee(e, time, hero)
              : this.rat(e, time, hero, sameLevel);
      // Knockback decays smoothly; enemies never leave their own floor.
      e.vx *= Math.exp(-9 * dt);
      if (Math.abs(e.vx) < 8) e.vx = 0;
      let x = e.body.x + (move + e.vx) * dt;
      const [lo, hi] = this.limits(e);
      if (x <= lo) { x = lo; if (e.state === "patrol") e.dir = 1; }
      if (x >= hi) { x = hi; if (e.state === "patrol") e.dir = -1; }
      e.body.setPosition(x, e.floorY + e.hopY);
      this.decorate(e, time);
      const half = (e.state === "lunge" ? e.strikeHalfWidth : e.bodyHalfWidth) ?? t.halfWidth;
      if (!e.hidden && Math.abs(hero.x - x) < half && Math.abs(e.floorY + e.hopY - 20 - hero.y) < 45) {
        const extra = e.enraged ? 6 : 0;
        hits.push({ damage: (e.state === "lunge" ? t.lungeDamage : t.contact) + extra, fromX: x });
      }
    }
    this.moveShots(time, dt, hero, hits);
    this.moveWaves(time, dt, hero, hits);
    return hits;
  }

  private fleeing(e: SoloEnemy) { return !!e.route && e.routeIndex < e.route.length - 1; }

  /** Thief: stays a step ahead along its path, waits when the hero falls behind, then stands and fights. */
  private flee(e: SoloEnemy, time: number, hero: HeroState) {
    const route = e.route!;
    const from = route[e.routeIndex];
    const to = route[e.routeIndex + 1];
    // Drops between floors follow a falling curve rather than a straight slope.
    const p = Phaser.Math.Clamp((e.body.x - from.x) / (to.x - from.x || 1), 0, 1);
    e.floorY = from.y + (to.y - from.y) * (to.y > from.y ? p * p : p);
    if (Math.abs(e.body.x - to.x) < 4) {
      e.body.x = to.x; e.floorY = to.y; e.routeIndex++;
      if (!this.fleeing(e)) {
        if (e.arena) { e.minX = e.arena.minX; e.maxX = e.arena.maxX; }
        e.state = "chase";
        this.onNotice?.(`${e.name}被逼到角落，轉身要咬人了！`);
      }
      return 0;
    }
    if (e.state === "recover") { if (time >= e.stateUntil) e.state = "patrol"; return 0; }
    const dir: 1 | -1 = to.x >= e.body.x ? 1 : -1;
    const near = Math.hypot(hero.x - e.body.x, hero.y - (e.floorY - 20)) < tuning.thief.sight;
    e.dir = near ? dir : (hero.x >= e.body.x ? 1 : -1);
    return near ? dir * tuning.thief.chase : 0;
  }

  private rat(e: SoloEnemy, time: number, hero: HeroState, sameLevel: boolean) {
    const t = tuning[e.kind === "thief" ? "thief" : "rat"];
    const dx = hero.x - e.body.x;
    const adx = Math.abs(dx);
    if (e.state === "patrol") {
      if (sameLevel && adx < t.sight && this.inRange(e, hero.x, 60)) e.state = "chase";
      return e.dir * t.patrol;
    }
    if (e.state === "chase") {
      e.dir = dx >= 0 ? 1 : -1;
      if (!sameLevel || adx > t.sight + 80 || !this.inRange(e, hero.x, 120)) { e.state = "patrol"; return 0; }
      if (adx < t.reach) { e.state = "windup"; e.stateUntil = time + t.windup; return 0; }
      return e.dir * t.chase;
    }
    if (e.state === "windup") {
      if (time >= e.stateUntil) { e.state = "lunge"; e.stateUntil = time + t.lungeMs; }
      return 0;
    }
    if (e.state === "lunge") {
      if (time >= e.stateUntil) { e.state = "recover"; e.stateUntil = time + t.recover; }
      return e.dir * t.lunge;
    }
    if (time >= e.stateUntil) e.state = sameLevel && adx < t.sight ? "chase" : "patrol";
    return 0;
  }

  /** Moves only while hopping; hops come faster once it has seen the hero. */
  private slime(e: SoloEnemy, time: number, hero: HeroState, sameLevel: boolean) {
    const t = tuning.slime;
    const dx = hero.x - e.body.x;
    if (e.state === "recover") {
      if (time >= e.stateUntil) e.state = "patrol";
      return 0;
    }
    e.state = sameLevel && Math.abs(dx) < t.sight && this.inRange(e, hero.x, 80) ? "chase" : "patrol";
    if (time >= e.hopEnd) {
      e.hopY = 0;
      if (time < e.nextActionAt) return 0;
      if (e.state === "chase") e.dir = dx >= 0 ? 1 : -1;
      e.hopStart = time; e.hopEnd = time + 480;
      e.nextActionAt = e.hopEnd + (e.state === "chase" ? 320 : 700);
    }
    const p = (time - e.hopStart) / (e.hopEnd - e.hopStart);
    e.hopY = -Math.sin(Math.PI * Phaser.Math.Clamp(p, 0, 1)) * 46;
    return e.dir * (e.state === "chase" ? t.chase : t.patrol);
  }

  /** Keeps its distance and throws a mist ball every two seconds. */
  private puppet(e: SoloEnemy, time: number, hero: HeroState, sameLevel: boolean) {
    const t = tuning.puppet;
    const dx = hero.x - e.body.x;
    const adx = Math.abs(dx);
    if (e.state === "windup") {
      if (time < e.stateUntil) return 0;
      this.fireShot(e, time);
      e.state = "recover"; e.stateUntil = time + t.recover;
      return 0;
    }
    if (e.state === "recover") {
      if (time >= e.stateUntil) e.state = "patrol";
      return 0;
    }
    const sees = sameLevel && adx < t.sight && this.inRange(e, hero.x, 200);
    e.state = sees ? "chase" : "patrol";
    if (!sees) return e.dir * t.patrol;
    e.dir = dx >= 0 ? 1 : -1;
    if (time >= e.nextActionAt) {
      e.state = "windup"; e.stateUntil = time + t.windup; e.nextActionAt = time + 2100;
      return 0;
    }
    // Back away from a hero who gets close.
    return adx < t.reach ? -e.dir * t.chase : 0;
  }

  private guardian(e: SoloEnemy, time: number, hero: HeroState, sameLevel: boolean, highTide: boolean) {
    const t = tuning.guardian;
    const dx = hero.x - e.body.x;
    const adx = Math.abs(dx);
    const engaged = sameLevel && hero.x > e.minX - 140 && hero.x < e.maxX + 140;
    if (engaged && !e.engaged) this.onNotice?.(e.engageNotice ?? `${e.name}：閃紅「!」會衝撞，按 L 閃避；喊「跳！」會掀潮浪，跳過去`);
    e.engaged = e.engaged || engaged;
    if (engaged && e.enraged !== highTide) {
      this.onNotice?.(highTide ? e.enrageNotice ?? `漲潮了！${e.name}變得更快、更兇` : e.calmNotice ?? `退潮了，${e.name}的力量減弱`);
    }
    e.enraged = highTide;
    if (e.phase === 1 && e.hp <= e.maxHp / 2) {
      e.phase = 2;
      this.onNotice?.(e.summonNotice ?? `${e.name}召來了霧化鼠！`);
      this.feel.hurtSound();
      this.scene.cameras.main.shake(260, 0.01);
      e.onSummon?.();
    }
    const pace = (e.phase === 2 ? 0.7 : 1) * (e.enraged ? 0.75 : 1);
    if (time < e.stunUntil) return 0;
    // Only while the hero is in the arena: off screen it would stun itself on its patrol and announce it to nobody.
    if (engaged && e.lights && time >= e.stunReadyAt && e.lights().some(z => e.body.x >= z.minX && e.body.x <= z.maxX)) {
      // Lured into lamplight: dazed, open to hits (double damage in strike), and immune to light for a while after.
      e.stunUntil = time + STUN_MS; e.stunReadyAt = e.stunUntil + STUN_COOLDOWN_MS;
      e.state = "recover"; e.stateUntil = e.stunUntil; e.pending = undefined;
      this.onNotice?.(e.stunNotice ?? `${e.name}被燈光照得睜不開眼！趁現在猛攻（傷害加倍）`);
      this.feel.floatText(e.body.x, e.body.getTopCenter().y!, "暈眩！", "#ffe08a", 28);
      return 0;
    }
    if (e.state === "windup") {
      if (time < e.stateUntil) return 0;
      if (e.pending === "wave") {
        this.spawnWaves(e, time);
        e.strikeUntil = time + 320;
        e.state = "recover"; e.stateUntil = time + 600 * pace;
      } else {
        e.state = "lunge"; e.stateUntil = time + t.lungeMs;
      }
      return 0;
    }
    if (e.state === "lunge") {
      const [lo, hi] = this.limits(e);
      if (time >= e.stateUntil || e.body.x <= lo || e.body.x >= hi) { e.state = "recover"; e.stateUntil = time + t.recover * pace; }
      return e.dir * t.lunge * (e.enraged ? 1.15 : 1);
    }
    if (e.state === "recover") {
      if (time >= e.stateUntil) e.state = engaged ? "chase" : "patrol";
      return 0;
    }
    e.state = engaged ? "chase" : "patrol";
    if (!engaged) return e.dir * t.patrol;
    e.dir = dx >= 0 ? 1 : -1;
    if (time >= e.nextActionAt) {
      // Far away: dash. Close: mostly the wave, so the hero has to read and react.
      e.pending = adx > t.reach || e.lastMove === "wave" ? "dash" : "wave";
      e.lastMove = e.pending;
      const windup = (e.pending === "dash" ? t.windup : 560) * (e.enraged ? 0.85 : 1);
      e.state = "windup"; e.stateUntil = time + windup;
      e.nextActionAt = time + windup + 1500 * pace;
      return 0;
    }
    return adx > t.reach ? e.dir * t.chase * (e.enraged ? 1.3 : 1) : 0;
  }

  /** Floats on its own: chases a hero in sight, otherwise heads for a lit lamp, otherwise drifts round home. */
  private wisp(e: SoloEnemy, time: number, dt: number, hero: HeroState) {
    const t = tuning.wisp;
    e.hopY = Math.sin(time / 320 + e.homeX) * 6;
    if (e.state === "recover") { if (time >= e.stateUntil) e.state = "patrol"; return 0; }
    // floorY is the wisp's foot line, 20 px below the height it is compared with the hero at.
    const sees = Math.hypot(hero.x - e.body.x, hero.y + 20 - e.floorY) < t.sight && this.inRange(e, hero.x, 40)
      && hero.y + 20 > e.minY - 60 && hero.y + 20 < e.maxY + 60;
    const lamp = sees ? undefined : e.lure?.();
    const tx = sees ? hero.x : lamp ? lamp.x : e.homeX + Math.sin(time / 1500 + e.homeY) * 60;
    const ty = sees ? hero.y + 20 : lamp ? lamp.y : e.homeY;
    const speed = sees ? t.chase : lamp ? t.patrol * 1.6 : t.patrol;
    e.state = sees ? "chase" : "patrol";
    e.floorY = Phaser.Math.Clamp(e.floorY + Phaser.Math.Clamp(ty - e.floorY, -speed * dt, speed * dt), e.minY, e.maxY);
    const dx = tx - e.body.x;
    if (Math.abs(dx) > 3) e.dir = dx >= 0 ? 1 : -1;
    if (lamp && Math.abs(dx) < 26 && Math.abs(ty - e.floorY) < 26) {
      if (!e.lureWarned) { e.lureWarned = true; this.onNotice?.(`${e.name}飄到航標燈旁，想把燈吹熄！快打倒牠`); }
      e.lureMs += dt * 1000;
      if (e.lureMs >= LURE_MS) { e.lureMs = 0; e.lureWarned = false; e.onLure?.(); }
      return 0;
    }
    e.lureMs = 0; e.lureWarned = false;
    return Math.abs(dx) < 4 ? 0 : e.dir * speed;
  }

  /** Like the rat, but slow to turn round, and buried at high tide when `lowTideOnly`. */
  private crab(e: SoloEnemy, time: number, hero: HeroState, sameLevel: boolean, highTide: boolean) {
    const t = tuning.crab;
    const buried = e.lowTideOnly && highTide;
    if (buried !== e.hidden) {
      e.hidden = buried;
      e.state = "patrol"; e.vx = 0;
      e.body.setAlpha(buried ? 0.2 : 1);
    }
    if (buried) return 0;
    const dx = hero.x - e.body.x;
    const adx = Math.abs(dx);
    const want: 1 | -1 = dx >= 0 ? 1 : -1;
    if (e.state === "patrol") {
      if (sameLevel && adx < t.sight && this.inRange(e, hero.x, 60)) { e.state = "chase"; e.turnAt = time + 500; }
      return e.dir * t.patrol;
    }
    if (e.state === "chase") {
      // Turning round takes a moment, which is the opening to hit its back.
      if (want !== e.dir && time >= e.turnAt) { e.dir = want; e.turnAt = time + 700; }
      if (!sameLevel || adx > t.sight + 80 || !this.inRange(e, hero.x, 120)) { e.state = "patrol"; return 0; }
      if (adx < t.reach && want === e.dir) { e.state = "windup"; e.stateUntil = time + t.windup; return 0; }
      return want === e.dir ? e.dir * t.chase : 0;
    }
    if (e.state === "windup") {
      if (time >= e.stateUntil) { e.state = "lunge"; e.stateUntil = time + t.lungeMs; }
      return 0;
    }
    if (e.state === "lunge") {
      if (time >= e.stateUntil) { e.state = "recover"; e.stateUntil = time + t.recover; }
      return e.dir * t.lunge;
    }
    if (time >= e.stateUntil) { e.state = sameLevel && adx < t.sight ? "chase" : "patrol"; e.turnAt = time + 300; }
    return 0;
  }

  private fireShot(e: SoloEnemy, time: number) {
    const ball = this.scene.add.circle(e.body.x + e.dir * 18, e.floorY - 34, 9, 0xbfe8ef, 0.9).setStrokeStyle(2, 0xffffff, 0.8).setDepth(9);
    this.scene.tweens.add({ targets: ball, scale: 1.25, yoyo: true, repeat: -1, duration: 160 });
    this.shots.push({ body: ball, vx: e.dir * 230, until: time + 2600, damage: 10 });
  }

  private spawnWaves(e: SoloEnemy, time: number) {
    this.scene.cameras.main.shake(140, 0.006);
    for (const dir of [-1, 1]) {
      const crest = this.scene.add.rectangle(e.body.x + dir * 30, e.floorY, 30, 26, 0x8defff, 0.85).setOrigin(0.5, 1).setStrokeStyle(2, 0xffffff, 0.9).setDepth(9);
      this.waves.push({ body: crest, vx: dir * 320, until: time + 1400, damage: e.enraged ? 20 : 14, floorY: e.floorY });
    }
  }

  private moveShots(time: number, dt: number, hero: HeroState, hits: HeroHit[]) {
    this.shots = this.shots.filter(s => {
      s.body.x += s.vx * dt;
      const hit = Math.abs(s.body.x - hero.x) < 18 && Math.abs(s.body.y - hero.y) < 28;
      if (hit) hits.push({ damage: s.damage, fromX: s.body.x - Math.sign(s.vx) });
      if (hit || time > s.until) { s.body.destroy(); return false; }
      return true;
    });
  }

  private moveWaves(time: number, dt: number, hero: HeroState, hits: HeroHit[]) {
    this.waves = this.waves.filter(w => {
      w.body.x += w.vx * dt;
      w.body.setScale(1, 0.85 + Math.sin(time / 60) * 0.15);
      // Only a hero standing on the floor is caught; a jump clears it.
      if (Math.abs(w.body.x - hero.x) < 20 && hero.y > w.floorY - 48 && hero.y < w.floorY + 10) hits.push({ damage: w.damage, fromX: w.body.x - Math.sign(w.vx) });
      if (time > w.until) { w.body.destroy(); return false; }
      return true;
    });
  }

  /**
   * The hero's swing: every living enemy in front of the hero within `range` takes `damage`.
   * Heavy hits knock harder and stun longer; a hit cancels a small enemy's wind-up.
   * The guardian keeps going through its own dash and wind-up. Swings also cut mist balls.
   */
  strike(time: number, hx: number, hy: number, facing: number, o: { range: number; damage: number; knock: number; heavy: boolean }): StrikeResult {
    let hits = 0;
    let kills = 0;
    for (const e of this.list) {
      if (e.state === "dead" || e.hidden) continue;
      const dx = e.body.x - hx;
      if (Math.abs(e.floorY + e.hopY - 20 - hy) > 70 || dx * facing < -15 || Math.abs(dx) > o.range) continue;
      // A crab facing the hero and not mid-attack takes the blow on its shell.
      if (e.kind === "crab" && (e.state === "patrol" || e.state === "chase") && Math.sign(hx - e.body.x) === e.dir) {
        e.vx = facing * o.knock * 0.3;
        this.feel.impact(e.body.x - e.dir * 14, e.body.getCenter().y!, false);
        this.feel.floatText(e.body.x, e.body.y - 20, "殼擋住了！", "#cfe3ea", 20);
        continue;
      }
      const stunned = time < e.stunUntil;
      const damage = stunned ? o.damage * 2 : o.damage;
      hits++;
      e.hp -= damage;
      e.hitAt = time + 90;
      const armoured = e.kind === "guardian" && !stunned && (e.state === "windup" || e.state === "lunge");
      // A fleeing thief is never knocked off its path.
      e.vx = this.fleeing(e) ? 0 : facing * o.knock * (armoured ? 0.25 : e.kind === "guardian" ? 0.6 : 1);
      if (!armoured) { e.state = "recover"; e.stateUntil = Math.max(stunned ? e.stunUntil : 0, time + (o.heavy ? 420 : 240)); e.hopEnd = 0; if (e.kind !== "wisp") e.hopY = 0; }
      const midY = e.body.getCenter().y!;
      this.feel.impact(e.body.x, midY, o.heavy || stunned);
      this.feel.floatText(e.body.x, e.body.y - 20, `−${damage}`, o.heavy || stunned ? "#ffd36d" : "#ffe39b", o.heavy || stunned ? 30 : 25);
      if (e.hp <= 0) { kills++; this.defeat(e); }
    }
    this.shots = this.shots.filter(s => {
      const dx = s.body.x - hx;
      if (Math.abs(s.body.y - hy) > 50 || dx * facing < -15 || Math.abs(dx) > o.range) return true;
      hits++;
      this.feel.impact(s.body.x, s.body.y, false);
      this.feel.floatText(s.body.x, s.body.y, "斬斷！", "#bfe8ef", 20);
      s.body.destroy();
      return false;
    });
    return { hits, kills };
  }

  /** Remove every shot and wave, e.g. when the hero returns to a checkpoint. */
  clearProjectiles() {
    for (const s of this.shots) s.body.destroy();
    for (const w of this.waves) w.body.destroy();
    this.shots = []; this.waves = [];
  }

  private defeat(e: SoloEnemy) {
    e.state = "dead";
    e.bar.clear();
    e.label.setVisible(false);
    e.alert.setVisible(false);
    this.feel.burst(e.body.x, e.body.getCenter().y!, tuning[e.kind].color);
    this.feel.floatText(e.body.x, e.body.y - 40, "擊破！", "#fff0cc", 28);
    this.scene.tweens.add({ targets: e.body, alpha: 0, y: e.body.y - 18, angle: e.dir * -25, duration: 320, onComplete: () => e.body.setVisible(false) });
    e.onDefeat?.();
  }

  /**
   * Where the body may stand: its own range, kept far enough from the world's edges that a sized boss sheet
   * (bodyHalfWidth) is drawn whole on screen. Enemies without one use their range as before.
   */
  private limits(e: SoloEnemy): [number, number] {
    if (e.bodyHalfWidth === undefined) return [e.minX, e.maxX];
    const inset = Math.max(0, e.bodyHalfWidth - 10), w = this.scene.physics.world.bounds;
    return [Math.max(e.minX, w.left + inset), Math.min(e.maxX, w.right - inset)];
  }
  private inRange(e: SoloEnemy, x: number, slack: number) { return x > e.minX - slack && x < e.maxX + slack; }

  /** Facing, flashes, the warning sign, the health bar and the name tag. */
  private decorate(e: SoloEnemy, time: number) {
    const body = e.body;
    const warn = e.state === "windup";
    const waveWarn = warn && e.kind === "guardian" && e.pending === "wave";
    const stunned = time < e.stunUntil;
    if (body instanceof Phaser.GameObjects.Sprite) {
      body.setFlipX((e.dir > 0) === e.facesLeft);
      if (e.poses) {
        // Wind-up shows attack frames 1–2, the dash or wave frames 3–4, a stun the dizzy loop; otherwise idle.
        const pose = stunned ? e.poses.stun
          : warn ? e.poses.windup
            : e.state === "lunge" || time < e.strikeUntil ? e.poses.strike : undefined;
        const key = pose ?? e.poses.idle;
        if (body.anims.currentAnim?.key !== key) body.play(key);
      }
      if (time < e.hitAt) body.setTintFill(0xffffff);
      else if (warn) body.setTint(Math.floor(time / 90) % 2 ? (waveWarn ? 0x4ad8ff : 0xff4a4a) : (waveWarn ? 0xc8f4ff : 0xffb0a0));
      else if (stunned) body.setTint(Math.floor(time / 160) % 2 ? 0xffe08a : 0xfff4c8);
      else if (e.enraged) body.setTint(0x9fc4ff);
      else if (e.tint !== undefined) body.setTint(e.tint);
      else body.clearTint();
    } else {
      body.setAlpha(time < e.hitAt ? 0.4 : warn && Math.floor(time / 90) % 2 ? 0.55 : 1);
    }
    const top = body.getTopCenter().y!;
    // Keep the name, bar and alert inside the level when the body stands near its edge.
    const cam = this.scene.cameras.main.getBounds(), half = Math.max(27, e.label.width / 2) + 2;
    const tagX = Phaser.Math.Clamp(body.x, cam.left + half, Math.max(cam.left + half, cam.right - half));
    e.alert.setText(stunned ? "暈" : waveWarn ? "跳！" : "!").setColor(stunned ? "#ffe08a" : waveWarn ? "#8defff" : "#ff6a5f").setVisible(warn || stunned).setPosition(tagX, top - 48);
    e.label.setPosition(tagX, top - 28).setVisible(!e.hidden);
    if (e.hidden) { e.bar.clear(); return; }
    e.bar.clear().fillStyle(0x172e31).fillRect(tagX - 27, top - 15, 54, 7);
    e.bar.fillStyle(e.phase === 2 ? 0xff6a5f : 0xf28c85).fillRect(tagX - 26, top - 14, 52 * Math.max(0, e.hp) / e.maxHp, 5);
  }
}
