import Phaser from "phaser";
import { SoloLevelScene, soloFont as font, soloShipArt, type SoloLevelConfig, type SoloSpot, type SoloSpotArt } from "../game/soloLevel";

const TIDE_PERIOD = 36000;
const LOW_TIDE_MS = 24000;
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
// 北上船班 uses the shared P11 sailboat; the 霧潮守衛 keeps its older sheet (no P11 art for it yet).
const spotArt: Record<string, SoloSpotArt> = {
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
  huweiCrate: { key: "solo-cargo-crates", height: 46, feet: 0.96 },
  northShip: soloShipArt
};
const spots: SoloSpot[] = [
  { id: "clerk", x: 150, y: 460, label: "帳房阿成", color: 0xeac887 },
  { id: "boatman", x: 510, y: 460, label: "船工阿水", color: 0x8cdbd0 },
  { id: "resident", x: 1100, y: 235, label: "居民阿秀", color: 0xe7a995 },
  { id: "supplies", x: 720, y: 320, label: "補給工具匣", color: 0xc99b50 },
  { id: "ledger", x: 1360, y: 235, label: "倉棧貨單箱", color: 0xc99b50 },
  { id: "bridge", x: 1500, y: 460, label: "修復棧橋", color: 0x8cdbd0 },
  { id: "letter", x: 1860, y: 580, label: "潮間藏物", color: 0xc99b50 },
  // Four crates, each painted with a mark. Only the one matching the ledger is right.
  ...[2100, 2160, 2220, 2280].map((x, i): SoloSpot => ({ id: `crate${i}`, x, y: 460, label: "查驗貨箱", color: 0xc99b50, hideLabel: true })),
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
/** Grade limits: [max seconds, max hits] for S and A. Story runs include reading time. */
const RANK_LIMITS = { story: { S: [360, 3], A: [600, 8] }, challenge: { S: [100, 1], A: [170, 4] } } as const;

const ANPING: SoloLevelConfig = {
  sceneKey: "AnpingSolo",
  urlLevel: "anping",
  saveKey: "penglai-anping-solo-v1",
  width: 2800,
  height: 720,
  startCheckpoint: 150,
  checkpoints: { 150: "西碼頭", 510: "船工木台旁", 1100: "倉棧下方", 1500: "棧橋入口", 2200: "東碼頭" },
  sheets,
  images,
  spots,
  spotArt,
  tags: TAGS,
  tide: { period: TIDE_PERIOD, lowMs: LOW_TIDE_MS, lowY: 660, highY: 552 },
  rankLimits: RANK_LIMITS,
  keyHint: "A/D 移動 · W/空白 跳躍 · E 互動 · K 攻擊（連按三下重擊）· J 技能 · L/Shift 閃避 · Q 筆記 · R 回檢查點 · M 靜音"
};

/** Standalone prototype: all simulation and persistence stay in the browser. Shared play lives in SoloLevelScene. */
export class AnpingScene extends SoloLevelScene {
  private challengeBossDown = false;
  private openedCrates = new Set<number>();
  constructor() { super(ANPING); }

  init(data?: { challenge?: boolean }) {
    super.init(data);
    this.challengeBossDown = false;
    this.openedCrates.clear();
  }

  protected buildWorld() {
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
    // Shown as a fading banner (it used to be painted on the map, under the HUD).
    this.showTitle("安平・港霧中的貨單");
    this.add.text(72, 137, "1860–1870 年代｜開港、洋行與港區勞動", { fontFamily: font, fontSize: "18px", color: "#bad6cd" });
    // Ground is deliberately interrupted. The loft route and tide route reconnect.
    this.floor(0, 780, 500); this.floor(940, 1560, 500); this.floor(2040, 2800, 500);
    this.floor(555, 770, 425);
    this.floor(660, 820, 360); this.floor(800, 970, 285); this.floor(940, 1450, 275);
    this.floor(750, 950, 610); this.floor(1500, 2070, 620);
    this.floor(1980, 2130, 555);
    this.createWater();
    this.add.text(548, 370, "① 跳上木台 → ② 上方倉棧", { fontFamily: font, fontSize: "16px", color: "#ffe6a8", backgroundColor: "#16332e" });
    this.add.text(690, 215, "↑ 倉棧高架道", { fontFamily: font, fontSize: "18px", color: "#f2d5a0" });
    this.add.text(1570, 670, "退潮通道：水漲時請回到岸上", { fontFamily: font, fontSize: "18px", color: "#bad6cd" });
    if (this.has("bridge")) this.buildBridge();
  }
  protected placeProps() {
    CRATE_MARKS.forEach((mark, i) => this.drawMark(this.add.graphics().setDepth(6), 2100 + i * 60, 436, mark, 0.85));
  }
  protected spawnFoes() {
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
  }
  protected onReady() {
    if (this.challenge) this.notify("計時挑戰開始！一路打到東碼頭，擊退守衛後敲鐘");
    else if (!this.has("intro")) this.show("安平試作關卡", `你受託找回一批走錯倉棧的貨物。\n先找帳房阿成，再聽聽船工與居民的線索。\n\n上方倉棧與下方潮間道可以探索；落水會回檢查點。\n港區各處還藏著 5 張遺落的貨籤，找找看。\n年代與產業取材自史料；角色、貨單事件、潮霧敵人及機關為虛構。\n\n這是單機網頁版：進度會自動儲存在這個瀏覽器，${this.ui("按 Q 開筆記", "點「筆記」")}可以備份存檔。 `);
  }
  protected hudText(low: boolean, warning: boolean) {
    const clock = this.challenge ? `   ⏱ ${(this.runMs / 1000).toFixed(1)} 秒` : "";
    return `安平・${this.challenge ? "計時挑戰" : "單人探索"}   體力 ${this.hp}/100   金幣 ${this.progress.gold}   貨籤 ${this.tagCount()}/5${clock}   ${warning ? "⚠ 即將漲潮" : low ? "退潮・通道可走" : "漲潮・請走棧橋"} ${this.tideSecondsLeft(low)}秒\n${this.objective()}   ｜${this.storageMessage}`;
  }
  protected tideWarning(warning: boolean) {
    if (warning && this.hero.x > 1480 && this.hero.x < 2100) this.notify("即將漲潮！離開下方通道，返回岸上");
  }
  protected checkpointAt(grounded: boolean) {
    return grounded && this.hero.y < 510
      ? this.hero.x > 1460 && this.hero.x < 1560 ? 1500
        : this.hero.x > 970 && this.hero.x < 1450 ? 1100
          : this.hero.x > 480 && this.hero.x < 780 ? 510 : 0
      : 0;
  }
  private spawnRat(x: number, minX: number, maxX: number, floorY: number, name = "霧化鼠") {
    const body = this.art("solo-rat")
      ? this.add.sprite(x, floorY, "solo-rat").setOrigin(0.5, 0.92).setScale(0.75).play("solo-rat-idle")
      : this.add.rectangle(x, floorY, 32, 30, 0xb57e89).setStrokeStyle(2, 0xf0bac1);
    return this.foes.add({ kind: "rat", name, body, hp: 3, minX, maxX, floorY, facesLeft: true });
  }
  private buildBridge() {
    this.floor(1560, 2040, 500);
    if (!this.art("solo-floor-dock")) this.add.rectangle(1800, 510, 480, 8, 0xd4bd82);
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
    this.show("貨單片段｜查驗線索", `${first ? "你從偷單鼠嘴裡搶回了貨單！\n\n" : ""}虛構貨單：目的地是東碼頭倉棧。\n東碼頭有四個貨箱，要找出箱記和右邊這個「形狀、顏色都一樣」的那箱。\n開錯箱子會竄出霧化鼠。${this.ui("按 Q ", "點「筆記」")}隨時可以再看貨單。\n\n史實背景：洋行、倉棧與海運共同支撐開港後的貿易網絡。`);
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
    if (this.openedCrates.has(i)) { this.notify(`這是空箱。${this.ui("按 Q ", "點「筆記」")}再對照一次貨單上的箱記`); return; }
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
  protected showNotes() {
    const tags = TAGS.filter((_, i) => this.has(`tag${i}`)).length;
    const ledger = this.has("ledger") ? "已取回，箱記畫在右邊" : this.has("thiefStart") ? "被偷單鼠叼走了，快追" : "尚未找到";
    this.show("探索筆記", `目標：${this.objective()}\n貨單：${ledger}\n家書：${this.has("returned") ? "已交還" : this.has("letter") ? "已找到，請交給阿秀" : "尚未找到"}\n遺落的貨籤：${tags}/5\n單據：${this.has("huweiCrate") ? "1/6 誤卸書冊箱・收件地 滬尾" : "尚未取得"}\n評等：故事 ${this.bestRank("rank") ?? "—"}・計時挑戰 ${this.bestRank("challengeRank") ?? "—"}\n\n史料背景：臺南市安平區公所古蹟導覽、南市文資處《貿易推手──安平洋行》。\n角色、家書、貨籤、機關與怪物皆屬虛構。進度只存在此瀏覽器。`);
    if (this.has("ledger")) this.dialog?.add(this.drawMark(this.add.graphics(), 810, 150, this.markId(), 1.8));
  }
  protected objective() {
    if (!this.has("clerk")) return "向帳房阿成詢問貨物";
    if (this.challenge) return this.challengeBossDown ? "計時挑戰：敲響東碼頭信號鐘停錶" : "計時挑戰：一路打到東碼頭，擊退霧潮守衛";
    if (!this.has("ledger")) return this.has("thiefStart") ? "貨單被叼走了！追上偷單鼠，把貨單搶回來" : "走倉棧高架道，找到貨單箱";
    if (!this.has("cargo")) return `越過斷橋，到東碼頭找出箱記和貨單一樣的貨箱（${this.ui("Q", "筆記")} 看貨單）`;
    if (!this.has("boss")) return "擊退東碼頭的霧潮守衛（虛構）";
    if (!this.has("clear")) return "敲響東碼頭信號鐘，完成交接";
    if (!this.has("huweiCrate")) return "東碼頭還有一箱誤卸的貨，去看看";
    if (!this.has("northShip")) return "帶著書冊箱，到東碼頭盡頭搭北上船班";
    return "安平篇完成！可再搭北上船班前往滬尾，或繼續探索藏物、回訪居民";
  }
  protected interact(id: string) {
    if (id.startsWith("crate")) { this.checkCrate(Number(id.slice(5))); return; }
    switch (id) {
      case "clerk": this.award("intro"); this.award(id); this.show("帳房阿成｜貨物去了哪？", "安平開港後，港區的海關、洋行與倉棧連接海外貿易。\n這批貨的記錄留在高架倉棧，請先找貨單，再查東碼頭貨箱。\n\n提示：往右找到木台，逐層跳上倉棧。沿地面無法直接通過缺口。"); break;
      case "boatman": this.award(id); this.show("船工阿水｜看潮行路", "港口運輸也仰賴熟悉水路的勞動者。\n東邊棧橋斷了：你可以取工具修橋，或等退潮走下方通道。\n\n退潮可通行，漲潮時請走棧橋或回到岸上。\n看藍色水面：一循環 36 秒，前 24 秒退潮，最後 4 秒會預警。\n對話期間潮汐暫停，不用急著讀完。"); break;
      case "resident": this.award(id); this.progress.checkpoint = 1100; this.save(); this.show("居民阿秀｜港口不只有商人", "貨物搬運、倉儲與市街生活彼此相連；這些工作讓貿易成為可能。\n\n我把一封家書收在東邊潮間道的藏物處。若順路，請替我找回。\n這封家書與人物都是虛構，用來呈現港區居民的生活視角。\n\n檢查點已設在倉棧下方。"); break;
      case "supplies": this.award(id, 15); this.hp = 100; this.show("工具匣", `取得修橋工具，並恢復體力。\n可在東側斷橋前${this.ui("按 E ", "按「互動」")}修復棧橋，打開永久捷徑。 `); break;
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
      case "northShip":
        this.award(id);
        this.show("下一站：滬尾（1882）", `你帶著藥品書冊箱，準備登上北上的船。\n\n安平的任務、藏物與金幣都已保存，之後可以搭船回來繼續探索。\n滬尾有自己的存檔，從滬尾的渡船頭找船工阿水就能回安平。\n\n船班與航程是遊戲情節。`);
        this.dialogButton("開船前往滬尾", 330, 372, () => { this.feel.clear(); this.scene.start("HuweiSolo"); });
        break;
    }
    if (id === "resident" && this.has("letter")) { this.award("returned", 20); this.show("阿秀｜家書回來了", `謝謝你。這座港口有遠洋貿易，也有等人回家的日常。\n\n支線完成，獲得 20 金幣。家書已收錄於${this.ui(" Q ", "")}探索筆記。`); }
  }
}
