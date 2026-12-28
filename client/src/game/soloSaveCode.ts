/**
 * Backup for the standalone levels' browser saves: one code holds every level's progress, so a player can move
 * to another phone or computer, or start over. Only the solo saves (`penglai-<level>-solo-v1`) are touched;
 * the multiplayer build's own keys and settings such as sound stay as they are.
 */

const SOLO_SAVE_KEY = /^penglai-[a-z]+-solo-v1$/;
const CODE_PREFIX = "PL1.";

interface SavedProgress { version: 1; flags: string[]; gold: number; checkpoint: number }

function isProgress(p: unknown): p is SavedProgress {
  const v = p as SavedProgress;
  return !!v && typeof v === "object" && v.version === 1 && Array.isArray(v.flags) && v.flags.length < 2000
    && v.flags.every(f => typeof f === "string" && f.length < 80) && Number.isFinite(v.gold) && Number.isFinite(v.checkpoint);
}

/** Every solo level save key in this browser. */
export function soloSaveKeys(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && SOLO_SAVE_KEY.test(k)) keys.push(k);
  }
  return keys.sort();
}

function toBase64(text: string) {
  let bin = "";
  for (const byte of new TextEncoder().encode(text)) bin += String.fromCharCode(byte);
  return btoa(bin);
}
function fromBase64(code: string) {
  return new TextDecoder().decode(Uint8Array.from(atob(code), c => c.charCodeAt(0)));
}

/** A text code with every level's progress. Throws only if this browser's storage can't be read at all. */
export function exportSoloSaves(): { code: string; levels: number } {
  const saves: Record<string, SavedProgress> = {};
  for (const k of soloSaveKeys()) {
    try {
      const p: unknown = JSON.parse(localStorage.getItem(k) || "null");
      if (isProgress(p)) saves[k] = p;
    } catch { /* A broken entry is left out; the level starts over from it anyway. */ }
  }
  return { code: CODE_PREFIX + toBase64(JSON.stringify({ v: 1, saves })), levels: Object.keys(saves).length };
}

/** The saves inside a code, or undefined when the code is not one of ours or is damaged. */
export function parseSoloSaves(raw: string): Record<string, SavedProgress> | undefined {
  const code = raw.replace(/\s+/g, "");
  if (!code.startsWith(CODE_PREFIX)) return undefined;
  try {
    const data = JSON.parse(fromBase64(code.slice(CODE_PREFIX.length))) as { v?: number; saves?: Record<string, unknown> };
    if (data?.v !== 1 || !data.saves || typeof data.saves !== "object") return undefined;
    const out: Record<string, SavedProgress> = {};
    for (const [k, p] of Object.entries(data.saves)) {
      if (!SOLO_SAVE_KEY.test(k) || !isProgress(p)) return undefined;
      out[k] = { version: 1, flags: [...p.flags], gold: p.gold, checkpoint: p.checkpoint };
    }
    return out;
  } catch {
    return undefined;
  }
}

/** Replace every solo save in this browser with the ones from a code. */
export function importSoloSaves(saves: Record<string, SavedProgress>) {
  const before = soloSaveKeys().map(k => [k, localStorage.getItem(k)] as const);
  try {
    clearSoloSaves();
    for (const [k, p] of Object.entries(saves)) localStorage.setItem(k, JSON.stringify(p));
  } catch (err) {
    // Storage full or blocked half way: put the old saves back so nothing is lost, then report it.
    try {
      clearSoloSaves();
      for (const [k, v] of before) if (v !== null) localStorage.setItem(k, v);
    } catch { /* Nothing more can be done in this browser. */ }
    throw err;
  }
}

/** Remove every solo save in this browser. */
export function clearSoloSaves() {
  for (const k of soloSaveKeys()) localStorage.removeItem(k);
}
