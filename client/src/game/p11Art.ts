import type { SoloBossArt } from "./soloCombat";

/**
 * P11 batch 1 boss art (frame sizes and foot rows from scripts/assets/p11-records.json).
 * Touch widths are measured from the drawings (opaque pixels at 1x) plus about 10 px for the hero's own half-width:
 * `bodyHalfWidth` from the idle frames, `strikeHalfWidth` from how far attack frames 3–4 reach forward.
 * 安平's 霧潮守衛 has no P11 art yet and keeps its old sheet.
 */
const boss = (key: string, file: string, frameWidth: number, bodyHalfWidth: number, strikeHalfWidth: number): SoloBossArt =>
  ({ key, base: `p11/monsters/${file}`, frameWidth, frameHeight: 96, footRow: 92, bodyHalfWidth, strikeHalfWidth });

/** 滬尾 河口潮眼守衛: tall and slender (drawn ~41 px wide), strike reaches ~45 px forward. */
export const HUWEI_BOSS_ART = boss("p11-tide-eye-guardian", "estuary_tide_eye_guardian", 128, 31, 55);
/** 鹿港 貨棧巡弋者: squat and wide (~87 px), poles reach ~62 px forward. */
export const LUKANG_BOSS_ART = boss("p11-sack-sentry", "lukang_sack_sentry", 128, 54, 72);
/** 大稻埕 茶埠守望者: top-heavy basket (~67 px), strike reaches ~47 px forward. */
export const DADAOCHENG_BOSS_ART = boss("p11-tea-roaster-warden", "tea_roaster_warden", 128, 44, 57);
/** 艋舺 漂木怪: the widest (~143 px in a 160 px frame), strike reaches ~78 px forward. */
export const MONGA_BOSS_ART = boss("p11-driftwood-brute", "driftwood_brute", 160, 82, 88);

/** 滬尾 航標燈: frame 0 dark, frame 1 lit; 96×112 with the base on row 108. */
export const BEACON_LAMP: [string, string, number, number] = ["p11-beacon-lamp", "p11/props/beacon_lamp.png", 96, 112];
