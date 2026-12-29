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
const OPEN = 'shaftermath.open';
/** Leaves a note that a game is being played, and takes it away when that stops: what is { mins, floor, on, team, id, at } or nothing. A phone that runs short of memory closes a page without telling it, and then the note is still there. */
export function playing(what) { try { if (what) localStorage.setItem(OPEN, JSON.stringify(what)); else localStorage.removeItem(OPEN); } catch { /* nothing is stored here */ } }
/** The note of a game that was cut off, once. */
export function cutOff() { try { const v = JSON.parse(localStorage.getItem(OPEN)); playing(null); return v && typeof v === 'object' ? { mins: Math.max(0, Math.round(Number(v.mins) || 0)), floor: Math.max(0, Math.round(Number(v.floor) || 0)), on: String(v.on || '').slice(0, 40), team: Number(v.team) || 1, host: String(v.host || '').slice(0, 14), id: String(v.id || ''), at: Number(v.at) || 0 } : null; } catch { return null; } }
/** Keeps a phone's screen on while others are waiting for it, or it for them. A phone that goes to sleep stops the page, and is out of the game within seconds. An older browser goes to sleep as before. */
let lamp = null, busy = false;
export async function awake(want, nav = globalThis.navigator) {
  if (!want) { const l = lamp; lamp = null; l?.release?.().catch(() => {}); return; } if (busy || (lamp && !lamp.released) || !nav?.wakeLock) return;
  busy = true; try { lamp = await nav.wakeLock.request('screen'); } catch { lamp = null; } busy = false; // it is refused while the page is hidden or the battery is low
}
/** Asks the browser not to clear the saves when it runs short of room. Most decide by themselves. Firefox puts the question to the player, so there it waits until they ask for a backup. */
export async function hold(asked = false) { try { if (device().firefox && !asked) return false; if (await navigator.storage.persisted()) return true; return await navigator.storage.persist(); } catch { return false; } }
/** The same for something that may have been a moment ago: "just now", "12 minutes ago", "3 hours ago", and after that by the day. */
export const since = (at, now = Date.now()) => { const m = Math.max(0, Math.round((now - at) / 6e4)), h = Math.round(m / 60), s = (n, what) => `${n} ${what}${n === 1 ? '' : 's'} ago`; return m < 1 ? 'just now' : m < 60 ? s(m, 'minute') : h < 12 ? s(h, 'hour') : ago(at, now); };
/** "today", "yesterday" or "12 days ago". */
export const ago = (at, now = Date.now()) => { const d = (t) => { const x = new Date(t); return Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 864e5; }, n = Math.max(0, d(now) - d(at)); return n < 1 ? 'today' : n < 2 ? 'yesterday' : `${n} days ago`; };
