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

export type SoloEnemyKind = "rat" | "guardian";
type EnemyState = "patrol" | "chase" | "windup" | "lunge" | "recover" | "dead";
type EnemyBody = Phaser.GameObjects.Sprite | Phaser.GameObjects.Rectangle;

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
  bar: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  alert: Phaser.GameObjects.Text;
  onDefeat?: () => void;
}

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
}

export interface HeroState { x: number; y: number }
/** Damage the hero would take this frame; the scene decides about invulnerability. */
export interface HeroHit { damage: number; fromX: number }
export interface StrikeResult { hits: number; kills: number }

/** Speeds (px/s), reach (px) and timings (ms) for each kind. */
const tuning: Record<SoloEnemyKind, { patrol: number; chase: number; sight: number; reach: number; windup: number; lunge: number; lungeMs: number; recover: number; contact: number; lungeDamage: number; halfWidth: number; color: number }> = {
  rat: { patrol: 55, chase: 105, sight: 230, reach: 80, windup: 420, lunge: 400, lungeMs: 230, recover: 650, contact: 12, lungeDamage: 15, halfWidth: 30, color: 0xf0bac1 },
  guardian: { patrol: 45, chase: 80, sight: 260, reach: 130, windup: 650, lunge: 470, lungeMs: 420, recover: 900, contact: 18, lungeDamage: 22, halfWidth: 50, color: 0xc6e5ff }
};

/** Enemies that patrol, chase, warn with a red flash and "!", then lunge. */
export class SoloEnemies {
  readonly list: SoloEnemy[] = [];

  constructor(private readonly scene: Phaser.Scene, private readonly feel: SoloCombatFeel, private readonly font: string) {}

  add(o: SoloEnemyOptions) {
    const body = o.body;
    if (body instanceof Phaser.GameObjects.Rectangle) body.setOrigin(0.5, 1);
    body.setPosition(body.x, o.floorY).setDepth(7);
    const e: SoloEnemy = {
      kind: o.kind, name: o.name, body, facesLeft: o.facesLeft ?? false,
      hp: o.hp, maxHp: o.hp, minX: o.minX, maxX: o.maxX, floorY: o.floorY,
      dir: -1, vx: 0, state: "patrol", stateUntil: 0, hitAt: 0, onDefeat: o.onDefeat,
      bar: this.scene.add.graphics().setDepth(12),
      label: this.scene.add.text(body.x, 0, o.name, { fontFamily: this.font, fontSize: "14px", color: "#ffdbd7", backgroundColor: "#16332e" }).setOrigin(0.5).setDepth(12),
      alert: this.scene.add.text(body.x, 0, "!", { fontFamily: this.font, fontSize: "30px", color: "#ff6a5f", stroke: "#102a2e", strokeThickness: 5 }).setOrigin(0.5).setDepth(13).setVisible(false)
    };
    this.list.push(e);
    return e;
  }

  alive() { return this.list.filter(e => e.state !== "dead"); }

  /** Move every enemy one frame and report what touched the hero. */
  update(time: number, delta: number, hero: HeroState): HeroHit[] {
    const dt = Math.min(delta, 100) / 1000;
    const hits: HeroHit[] = [];
    for (const e of this.list) {
      if (e.state === "dead") continue;
      const t = tuning[e.kind];
      const dx = hero.x - e.body.x;
      const adx = Math.abs(dx);
      const sameLevel = hero.y > e.floorY - 95 && hero.y < e.floorY + 30;
      let move = 0;
      if (e.state === "patrol") {
        move = e.dir * t.patrol;
        if (sameLevel && adx < t.sight && this.inRange(e, hero.x, 60)) e.state = "chase";
      } else if (e.state === "chase") {
        e.dir = dx >= 0 ? 1 : -1;
        move = e.dir * t.chase;
        if (!sameLevel || adx > t.sight + 80 || !this.inRange(e, hero.x, 120)) e.state = "patrol";
        else if (adx < t.reach) { e.state = "windup"; e.stateUntil = time + t.windup; move = 0; }
      } else if (e.state === "windup") {
        if (time >= e.stateUntil) { e.state = "lunge"; e.stateUntil = time + t.lungeMs; }
      } else if (e.state === "lunge") {
        move = e.dir * t.lunge;
        if (time >= e.stateUntil) { e.state = "recover"; e.stateUntil = time + t.recover; }
      } else if (e.state === "recover" && time >= e.stateUntil) {
        e.state = sameLevel && adx < t.sight ? "chase" : "patrol";
      }
      // Knockback decays smoothly; enemies never leave their own floor.
      e.vx *= Math.exp(-9 * dt);
      if (Math.abs(e.vx) < 8) e.vx = 0;
      let x = e.body.x + (move + e.vx) * dt;
      if (x <= e.minX) { x = e.minX; if (e.state === "patrol") e.dir = 1; }
      if (x >= e.maxX) { x = e.maxX; if (e.state === "patrol") e.dir = -1; }
      e.body.x = x;
      this.decorate(e, time);
      if (Math.abs(hero.x - x) < t.halfWidth && Math.abs(e.floorY - 20 - hero.y) < 45) {
        hits.push({ damage: e.state === "lunge" ? t.lungeDamage : t.contact, fromX: x });
      }
    }
    return hits;
  }

  /**
   * The hero's swing: every living enemy in front of the hero within `range` takes `damage`.
   * Heavy hits knock harder and stun longer; a hit always cancels a small enemy's wind-up.
   */
  strike(time: number, hx: number, hy: number, facing: number, o: { range: number; damage: number; knock: number; heavy: boolean }): StrikeResult {
    let hits = 0;
    let kills = 0;
    for (const e of this.list) {
      if (e.state === "dead") continue;
      const dx = e.body.x - hx;
      if (Math.abs(e.floorY - 20 - hy) > 70 || dx * facing < -15 || Math.abs(dx) > o.range) continue;
      hits++;
      e.hp -= o.damage;
      e.hitAt = time + 90;
      const armoured = e.kind === "guardian" && (e.state === "windup" || e.state === "lunge");
      e.vx = facing * o.knock * (armoured ? 0.25 : e.kind === "guardian" ? 0.6 : 1);
      if (!armoured) { e.state = "recover"; e.stateUntil = time + (o.heavy ? 420 : 240); }
      const midY = e.body.getCenter().y!;
      this.feel.impact(e.body.x, midY, o.heavy);
      this.feel.floatText(e.body.x, e.body.y - 20, `−${o.damage}`, o.heavy ? "#ffd36d" : "#ffe39b", o.heavy ? 30 : 25);
      if (e.hp <= 0) { kills++; this.defeat(e); }
    }
    return { hits, kills };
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

  private inRange(e: SoloEnemy, x: number, slack: number) { return x > e.minX - slack && x < e.maxX + slack; }

  /** Facing, flashes, the "!" warning, the health bar and the name tag. */
  private decorate(e: SoloEnemy, time: number) {
    const body = e.body;
    if (body instanceof Phaser.GameObjects.Sprite) {
      body.setFlipX((e.dir > 0) === e.facesLeft);
      if (time < e.hitAt) body.setTintFill(0xffffff);
      else if (e.state === "windup") body.setTint(Math.floor(time / 90) % 2 ? 0xff4a4a : 0xffb0a0);
      else body.clearTint();
    } else {
      body.setAlpha(time < e.hitAt ? 0.4 : e.state === "windup" && Math.floor(time / 90) % 2 ? 0.55 : 1);
    }
    const top = body.getTopCenter().y!;
    e.alert.setVisible(e.state === "windup").setPosition(body.x, top - 48);
    e.label.setPosition(body.x, top - 28);
    e.bar.clear().fillStyle(0x172e31).fillRect(body.x - 27, top - 15, 54, 7);
    e.bar.fillStyle(0xf28c85).fillRect(body.x - 26, top - 14, 52 * Math.max(0, e.hp) / e.maxHp, 5);
  }
}
