// How safe a character is in this browser, and when it is time for a backup.
const KEY = 'shaftermath.backup';

/** ios: an iPhone or iPad, whatever browser it says it is, because they all store things the same way. app: opened from the Home Screen or the Dock, which has a store of its own. */
export function device(w = globalThis) {
  const n = w.navigator || {}, ua = n.userAgent || '', ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && n.maxTouchPoints > 1);
  return { ios, safari: /Safari\//.test(ua) && !/Chrom|CriOS|FxiOS|EdgiOS|Android|OPR|Edg/.test(ua), firefox: /Firefox/.test(ua), app: n.standalone === true || Boolean(w.matchMedia?.('(display-mode: standalone)')?.matches) };
}
/** Safari, and every browser on an iPhone, deletes what a page has stored once it has been used for seven days without that page being opened. */
export const forgets = (d = device()) => (d.ios || d.safari) && !d.app;
/** How many levels may go by without a backup before the title screen brings it up. */
export const GAP = { forgets: 3, keeps: 10 };

const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return { at: Number(v?.at) || 0, lv: v?.lv && typeof v.lv === 'object' ? v.lv : {} }; } catch { return { at: 0, lv: {} }; } };
export const lastBackup = () => read().at;
/** These characters are now in a file somewhere else. */
export function backedUp(heroes, now = Date.now()) { try { localStorage.setItem(KEY, JSON.stringify({ at: now, lv: Object.fromEntries(heroes.map((h) => [h.id, h.level])) })); } catch { /* a browser that stores nothing says so on the title screen */ } }
/** The character with the most to lose, or null if there is no hurry. A new one starts at level 1, so that much is never worth a reminder. */
export function due(heroes, risky = forgets()) {
  const { lv } = read(), gap = risky ? GAP.forgets : GAP.keeps; let best = null, most = gap - 1;
  for (const h of heroes) { const behind = h.level - (Number(lv[h.id]) || 1); if (!h.dead && behind > most) { most = behind; best = h; } } return best;
}
/** Asks the browser not to clear the saves when it runs short of room. Most decide by themselves. Firefox puts the question to the player, so there it waits until they ask for a backup. */
export async function hold(asked = false) { try { if (device().firefox && !asked) return false; if (await navigator.storage.persisted()) return true; return await navigator.storage.persist(); } catch { return false; } }
/** "today", "yesterday" or "12 days ago". */
export const ago = (at, now = Date.now()) => { const d = (t) => { const x = new Date(t); return Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 864e5; }, n = Math.max(0, d(now) - d(at)); return n < 1 ? 'today' : n < 2 ? 'yesterday' : `${n} days ago`; };
