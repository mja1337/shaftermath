// Whether something that says it is a character can be let in. Files and links come from outside, and anybody can write one,
// so nothing in them may break the title screen, stop the game or put anything of its own on the page.
import { CLASSES, SKILLS, MAX_LEVEL } from '../data/classes.js';
import { BASES, SLOTS } from '../data/bases.js';
import { CHIP } from '../data/named.js';
import { RELICS } from '../data/relics.js';
import { FORMS } from '../data/forms.js';
import { computeStats } from './hero.js';
import { RARITY, itemName, itemStats } from './items.js';

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k), ODD = /[<>"&`]/;
/** No text that could be read as part of the page, no number that is not one, and nothing nested without end. */
export function plain(v, deep = 0) {
  if (deep > 14) return false; if (typeof v === 'string') return v.length < 400 && !ODD.test(v); if (typeof v === 'number') return Number.isFinite(v); if (v === null || typeof v !== 'object') return true;
  return Array.isArray(v) ? v.length < 5000 && v.every((x) => plain(x, deep + 1)) : Object.keys(v).every((k) => k !== '__proto__' && !ODD.test(k) && plain(v[k], deep + 1));
}
/** An empty place, or a thing the game knows: it can be named, coloured and added up. */
const item = (it) => { if (it === null || it === undefined) return true; try { return has(BASES, it.base) && has(RARITY, it.rarity) && (it.base !== 'chip' || has(CHIP, it.chip)) && (it.base !== 'relic' || has(RELICS, it.relic)) && (it.chips || []).every((c) => has(CHIP, c)) && Boolean(itemName({ ...it, known: true })) && Boolean(itemStats({ ...it, known: true })); } catch { return false; } };
const grid = (g) => Boolean(g) && Array.isArray(g.items) && g.items.length <= 400 && g.items.every((e) => e && item(e.it ?? e));
export const soundGrid = (g) => plain(g) && grid(g) && (g.more === undefined || (Array.isArray(g.more) && g.more.every(grid)));
/** The name is the one thing a player types, and it is made safe wherever it is shown, so it only has to be short. */
export function sound(h) {
  if (!h || typeof h !== 'object' || typeof h.name !== 'string' || !plain({ ...h, name: '' }) || !/^\w{1,40}$/.test(h.id) || !has(CLASSES, h.cls)) return false;
  if (!Number.isInteger(h.level) || h.level < 1 || h.level > MAX_LEVEL || !h.equip || !grid(h.inv) || !h.run || !h.skills || !Object.keys(h.skills).every((k) => has(SKILLS, k))) return false;
  if (h.forms !== undefined && (!h.forms || typeof h.forms !== 'object' || !Object.entries(h.forms).every(([k, f]) => has(FORMS, k) && (f === 1 || f === 2)))) return false;
  if (![...SLOTS.map((s) => h.equip[s]), ...Object.values(h.alt || {}), ...(h.run.corpses || []).flatMap((c) => Object.values(c?.items || {}))].every(item)) return false;
  try { return Number.isFinite(computeStats(structuredClone(h)).maxLife); } catch { return false; }
}
