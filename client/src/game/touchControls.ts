import Phaser from "phaser";

/** What a touch button does. `left`/`right` are held; the rest fire once per tap (checkpoint fires after a long press). */
export type TouchAction = "left" | "right" | "jump" | "attack" | "skill" | "dodge" | "interact" | "notes" | "mute" | "checkpoint" | "fullscreen";
type Kind = "hold" | "tap" | "long";
interface Button { action: TouchAction; kind: Kind; x: number; y: number; r: number; disc: Phaser.GameObjects.Arc; label: Phaser.GameObjects.Text }

/** Long press needed before 回檢查點 fires, so a stray thumb can't throw away the run. */
const LONG_PRESS_MS = 500;
/** Finger slop: a touch a little outside the drawn circle still counts. */
const HIT_SLOP = 1.15;
const PORTRAIT = "(orientation: portrait) and (pointer: coarse)";

/**
 * On-screen buttons for phones and tablets, drawn in the 960×540 game space (scroll factor 0).
 *
 * Shown at once on a coarse-pointer device (phone/tablet), or with `?touch=1` for desktop testing.
 * On a laptop with a touch screen they appear only after the first real touch, so keyboard play
 * looks exactly as before. Holds are polled from every active pointer each frame (multi-touch,
 * and sliding a thumb from ◀ to ▶ works); taps are queued from pointerdown so a quick tap
 * between two frames is never lost.
 */
export class TouchControls {
  /** Once any touch has been seen this page load, a restarted scene shows the buttons straight away. */
  private static seenTouch = false;
  enabled = false;
  private buttons: Button[] = [];
  private queue = new Set<TouchAction>();
  private holding = new Set<TouchAction>();
  private longSince = 0;
  private longFired = false;
  private longRing!: Phaser.GameObjects.Graphics;
  private portrait?: MediaQueryList;
  private readonly onFirstTouch = () => this.enable();
  private readonly onOrientation = () => this.applyOrientation();

  constructor(private scene: Phaser.Scene, private font: string, private onEnable: () => void) {
    const need = 4 - scene.input.manager.pointersTotal;
    if (need > 0) scene.input.addPointer(need);
    this.build();
    scene.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (!this.enabled) return;
      for (const b of this.buttons) if (b.kind === "tap" && this.hit(b, p)) this.queue.add(b.action);
    });
    // Fullscreen must start inside the gesture itself, so it is not queued for update().
    scene.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      const fs = this.buttons.find(b => b.action === "fullscreen");
      if (!this.enabled || !fs?.disc.visible || !this.hit(fs, p)) return;
      if (scene.scale.isFullscreen) { scene.scale.stopFullscreen(); return; }
      scene.scale.startFullscreen();
      // Android Chrome can lock landscape once fullscreen; iOS and desktops refuse, which is fine.
      const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      orientation?.lock?.("landscape").catch(() => undefined);
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
    const forced = new URLSearchParams(window.location.search).has("touch");
    if (forced || TouchControls.seenTouch || window.matchMedia?.("(pointer: coarse)").matches) this.enable();
    else window.addEventListener("touchstart", this.onFirstTouch, { passive: true });
  }

  /** Drain this frame's taps and refresh held buttons. Call once per update, only when the game can act on them. */
  frame(time: number): Set<TouchAction> {
    const taps = new Set(this.queue);
    this.queue.clear();
    if (!this.enabled) return taps;
    const down = this.scene.input.manager.pointers.filter(p => p.isDown);
    const before = new Set(this.holding);
    this.holding.clear();
    for (const b of this.buttons) {
      const pressed = down.some(p => this.hit(b, p));
      if (pressed && b.kind !== "tap") this.holding.add(b.action);
      // Darken whatever a finger is on, so the player can see the press landed.
      b.disc.setFillStyle(0x102a2e, pressed ? 0.82 : 0.42);
    }
    // 回檢查點: fire once after the press has lasted LONG_PRESS_MS, with a ring that fills meanwhile.
    this.longRing.clear();
    if (this.holding.has("checkpoint")) {
      if (!before.has("checkpoint")) { this.longSince = time; this.longFired = false; }
      const share = Math.min((time - this.longSince) / LONG_PRESS_MS, 1);
      const b = this.buttons.find(x => x.action === "checkpoint")!;
      this.longRing.lineStyle(4, 0xffd36d, 1).beginPath().arc(b.x, b.y, b.r + 3, -Math.PI / 2, -Math.PI / 2 + share * Math.PI * 2).strokePath();
      if (share >= 1 && !this.longFired) { this.longFired = true; taps.add("checkpoint"); }
    }
    return taps;
  }

  /** Throw away queued taps, e.g. while a dialog is open. */
  clear() { this.queue.clear(); }
  held(action: TouchAction) { return this.enabled && this.holding.has(action); }
  /** Brighten 互動 when there is something to talk to. */
  setInteractReady(ready: boolean) {
    const b = this.buttons.find(x => x.action === "interact");
    b?.disc.setStrokeStyle(3, ready ? 0xffe08a : 0xd5b675, ready ? 1 : 0.7);
    b?.label.setColor(ready ? "#ffe08a" : "#fff0cc");
  }

  private build() {
    const add = (action: TouchAction, kind: Kind, x: number, y: number, r: number, text: string, size = 18) => {
      const disc = this.scene.add.circle(x, y, r, 0x102a2e, 0.42).setStrokeStyle(3, 0xd5b675, 0.7);
      const label = this.scene.add.text(x, y, text, { fontFamily: this.font, fontSize: `${size}px`, color: "#fff0cc" }).setOrigin(0.5);
      for (const o of [disc, label]) o.setScrollFactor(0).setDepth(90).setVisible(false);
      this.buttons.push({ action, kind, x, y, r, disc, label });
    };
    // Left thumb: walk and jump.
    add("left", "hold", 66, 472, 44, "◀", 26);
    add("right", "hold", 170, 472, 44, "▶", 26);
    add("jump", "tap", 270, 472, 40, "跳");
    // Right thumb: attack is the biggest; skill, dodge and interact sit around it.
    add("attack", "tap", 872, 456, 50, "攻擊", 20);
    add("skill", "tap", 768, 488, 36, "技能");
    add("dodge", "tap", 886, 350, 36, "閃避");
    add("interact", "tap", 774, 386, 36, "互動");
    // Small buttons down the right edge, clear of the HUD across the top.
    add("notes", "tap", 932, 120, 22, "筆記", 13);
    add("mute", "tap", 932, 170, 22, "靜音", 13);
    add("checkpoint", "long", 932, 220, 22, "回點", 13);
    add("fullscreen", "tap", 932, 270, 22, "全螢", 13);
    this.longRing = this.scene.add.graphics().setScrollFactor(0).setDepth(91);
  }

  private enable() {
    if (this.enabled) return;
    this.enabled = true;
    TouchControls.seenTouch = true;
    window.removeEventListener("touchstart", this.onFirstTouch);
    // iPhone Safari has no fullscreen for pages, so that button only shows where it works.
    const fullscreenOk = this.scene.scale.fullscreen.available;
    for (const b of this.buttons) {
      const show = b.action !== "fullscreen" || fullscreenOk;
      b.disc.setVisible(show); b.label.setVisible(show);
    }
    document.body.classList.add("solo-touch");
    this.portrait = window.matchMedia?.(PORTRAIT);
    this.portrait?.addEventListener?.("change", this.onOrientation);
    // Wait for the scene's first update: pausing while create() is still running is not reliable.
    this.scene.events.once(Phaser.Scenes.Events.UPDATE, () => this.applyOrientation());
    this.onEnable();
  }

  /** Portrait phones: the CSS overlay asks to turn the phone, and the game waits underneath. */
  private applyOrientation() {
    if (!this.portrait) return;
    const plugin = this.scene.scene;
    if (this.portrait.matches) { if (plugin.isActive()) plugin.pause(); }
    else if (plugin.isPaused()) plugin.resume();
  }

  private hit(b: Button, p: Phaser.Input.Pointer) {
    return Phaser.Math.Distance.Between(b.x, b.y, p.x, p.y) <= b.r * HIT_SLOP;
  }

  private destroy() {
    window.removeEventListener("touchstart", this.onFirstTouch);
    this.portrait?.removeEventListener?.("change", this.onOrientation);
    this.queue.clear();
  }
}
