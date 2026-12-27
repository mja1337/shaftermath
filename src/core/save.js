// Characters, shared stash and settings, kept in this browser.
import { makeGrid } from '../game/grid.js';
import { BASES } from '../data/bases.js';
import { matchProtocol } from '../game/items.js';
import { sound, soundGrid } from '../game/check.js';
import { backedUp, device } from './keep.js';
import { handheld } from './touch.js';
const K = { heroes: 'shaftermath.heroes', stash: 'shaftermath.stash', settings: 'shaftermath.settings' };
/** The game used to be called Blackseam. Saves from then are copied over once, and the old copy is left where it is. */
const OLD = 'blackseam';
try { for (const k in K) { const was = localStorage.getItem(`${OLD}.${k}`); if (was !== null && localStorage.getItem(K[k]) === null) localStorage.setItem(K[k], was); } } catch { /* no storage: nothing to bring over */ }
/** An Engineer's tool from when they still shot is worth as much as a new one. */
const honed = (it) => { const b = BASES[it.base], k = it.quality === 'Salvaged' ? 0.75 : 1; it.dmg = it.dmg.map((d, i) => Math.max(d, Math.floor(b.dmg[i] * k))); return it; };
/** Older gear is brought up to date as it is read. Pierce used to be a number of targets and is now a percentage, and chips that spell a Protocol we have added since start to run it. */
const parse = (text) => JSON.parse(text, (k, v) => { if (k === 'pierce' && v > 0 && v <= 5) return v * 35; if (Array.isArray(v?.dmg) && /^tool[1-4]$/.test(v.base)) honed(v); if (Array.isArray(v?.chips) && v.chips.length && !v.protocol && BASES[v.base]) { const p = matchProtocol(v); if (p) v.protocol = p.id; } return v; });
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
/** The first tab is the stash everybody has. The ones that were bought hang off it, so a save from before there were tabs needs no change. */
export const tabsOf = (hero) => { const g = stashFor(hero); return [g, ...(Array.isArray(g.more) ? g.more : [])]; };
/** What the second to the fifth tab cost, in credits. With everything sold, a floor pays about 5,500 at level 10, 8,000 at level 20 and 12,000 from level 35, so they take roughly 2, 3, 6 and 12 floors. */
export const TAB_PRICES = [10000, 25000, 60000, 150000];
export const tabPrice = (hero) => TAB_PRICES[tabsOf(hero).length - 1] ?? null;
/** Pays for another tab. Returns whether it did. */
export function buyTab(hero) { const price = tabPrice(hero); if (price === null || hero.credits < price) return false; hero.credits -= price; (stashFor(hero).more ||= []).push(makeGrid(10, 10)); saveStash(); return true; }
export const saveStash = () => write(K.stash, stashes);

export const settings = { volume: 0.5, music: 0.6, muted: false, score: 'heavy', numbers: true, map: 1, graphics: 'auto', pixels: 'auto', sizes: {}, perf: false, near: 1, moves: null, ...read(K.settings, {}) };
export const saveSettings = () => write(K.settings, settings);

/** Year first, so the files sort in order. No colons: Windows does not allow them in names. */
export function saveName(d = new Date()) {
  const n = (v) => String(v).padStart(2, '0');
  return `shaftermath-${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())}-${n(d.getHours())}${n(d.getMinutes())}.json`;
}
/** Everything in one file: all characters and the stash. A phone asks where to put it, because a download there is hard to find again. Returns whether it went anywhere. */
export async function exportSave() {
  const text = JSON.stringify({ game: 'shaftermath', v: 1, heroes: read(K.heroes, {}), stash: stashes }), done = () => { backedUp(loadHeroes()); return true; };
  if (handheld() || device().ios) { try { const files = [new File([text], saveName(), { type: 'application/json' })]; if (navigator.canShare?.({ files })) { await navigator.share({ files }); return done(); } } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = saveName(); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); return done();
}
/** What goes into a link: one character with all they wear and carry. The stash stays where it is. */
export const forLink = (hero) => ({ game: 'shaftermath', v: 1, hero });
/** The character in such a link, once it has been looked over. */
export function fromLink(json) { const d = parse(json); if (d?.game !== 'shaftermath' || !sound(d.hero)) throw new Error('That is not a character this version of the game can read'); d.hero.name = d.hero.name.trim().slice(0, 14) || 'Someone'; return d.hero; }
/** How an arriving character compares with the one here: 'new', 'newer', or 'older' if the one here has been played since, or is the same. */
export const against = (h, all = read(K.heroes, {})) => (!Object.hasOwn(all, h.id) ? 'new' : (h.savedAt || 0) > (all[h.id].savedAt || 0) ? 'newer' : 'older');
/** Lets an arriving character in, unless the copy here is as new. It keeps the time it was last played, so the newest copy wins wherever it goes next. */
export function takeIn(h) { const all = read(K.heroes, {}); if (against(h, all) === 'older') return false; all[h.id] = h; write(K.heroes, all); return true; }
/** Adds the characters in a save file. A character already here is replaced only if the file's copy is newer. */
export function importSave(text) {
  const d = parse(text);
  if (![OLD, 'shaftermath'].includes(d?.game) || !d.heroes || typeof d.heroes !== 'object') throw new Error('Not a Shaftermath save');
  const all = read(K.heroes, {}); let n = 0;
  for (const id in d.heroes) { const h = d.heroes[id]; if (sound(h) && against(h, all) !== 'older') { all[h.id] = h; n++; } }
  write(K.heroes, all);
  // A stash with anything in it is left alone. Tabs that were paid for, here or there, are kept either way.
  for (const k of ['soft', 'hard']) {
    const mine = stashes[k], theirs = d.stash?.[k], had = mine.more || [], got = Array.isArray(theirs?.more) ? theirs.more.filter((g) => Array.isArray(g?.items)).slice(0, TAB_PRICES.length) : []; if (!soundGrid(theirs)) continue;
    if (![mine, ...had].some((g) => g.items.length)) stashes[k] = { ...theirs, more: got }; const to = (stashes[k].more ||= []); while (to.length < Math.max(had.length, got.length)) to.push(makeGrid(10, 10));
  }
  saveStash();
  return n;
}
