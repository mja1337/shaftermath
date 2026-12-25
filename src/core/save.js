// Characters, shared stash and settings, kept in this browser.
import { makeGrid } from '../game/grid.js';
const K = { heroes: 'shaftermath.heroes', stash: 'shaftermath.stash', settings: 'shaftermath.settings' };
/** The game used to be called Blackseam. Saves from then are copied over once, and the old copy is left where it is. */
const OLD = 'blackseam';
try { for (const k in K) { const was = localStorage.getItem(`${OLD}.${k}`); if (was !== null && localStorage.getItem(K[k]) === null) localStorage.setItem(K[k], was); } } catch { /* no storage: nothing to bring over */ }
/** Pierce used to be a number of targets and is now a percentage, so older gear is brought up to date as it is read. */
const parse = (text) => JSON.parse(text, (k, v) => (k === 'pierce' && v > 0 && v <= 5 ? v * 35 : v));
/** What the browser would not store, because it blocks site data or is full. The game carries on with these copies until the page is closed. */
const unsaved = new Map(); let works = true;
const read = (k, d) => { try { return parse(unsaved.get(k) ?? localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { const text = JSON.stringify(v); try { localStorage.setItem(k, text); unsaved.delete(k); return works = true; } catch { unsaved.set(k, text); return works = false; } };
try { localStorage.setItem('shaftermath.check', '1'); localStorage.removeItem('shaftermath.check'); } catch { works = false; }
/** Whether this browser is keeping saves. If not, the title screen says so before anyone makes a character. */
export const canSave = () => works;

export const loadHeroes = () => Object.values(read(K.heroes, {})).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
export function saveHero(hero) { const all = read(K.heroes, {}); hero.savedAt = Date.now(); all[hero.id] = hero; return write(K.heroes, all); }
export function deleteHero(id) { const all = read(K.heroes, {}); delete all[id]; write(K.heroes, all); }

const stashes = read(K.stash, null) || { soft: makeGrid(10, 10), hard: makeGrid(10, 10) };
/** Hardcore characters share their own stash, so gear cannot be passed to them. */
export const stashFor = (hero) => (hero.hardcore ? stashes.hard : stashes.soft);
export const saveStash = () => write(K.stash, stashes);

export const settings = { volume: 0.5, music: 0.6, muted: false, score: 'heavy', numbers: true, map: 1, graphics: 'auto', pixels: 'auto', sizes: {}, perf: false, ...read(K.settings, {}) };
export const saveSettings = () => write(K.settings, settings);

/** Year first, so the files sort in order. No colons: Windows does not allow them in names. */
export function saveName(d = new Date()) {
  const n = (v) => String(v).padStart(2, '0');
  return `shaftermath-${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())}-${n(d.getHours())}${n(d.getMinutes())}.json`;
}
export function exportSave() {
  const blob = new Blob([JSON.stringify({ game: 'shaftermath', v: 1, heroes: read(K.heroes, {}), stash: stashes })], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = saveName(); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
/** Adds the characters in a save file. A character already here is replaced only if the file's copy is newer. */
export function importSave(text) {
  const d = parse(text);
  if (![OLD, 'shaftermath'].includes(d.game) || typeof d.heroes !== 'object') throw new Error('Not a Shaftermath save');
  const all = read(K.heroes, {}); let n = 0;
  for (const id in d.heroes) { const h = d.heroes[id]; if (!h?.equip || !h?.inv || !h?.cls) continue; if (!all[id] || (h.savedAt || 0) > (all[id].savedAt || 0)) { all[id] = h; n++; } }
  write(K.heroes, all);
  for (const k of ['soft', 'hard']) if (!stashes[k].items.length && d.stash?.[k]?.items) stashes[k] = d.stash[k];
  saveStash();
  return n;
}
