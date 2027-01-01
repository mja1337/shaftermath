// The Chips tab of the stash. Chips lie here in stacks instead of taking up squares: { VEX: 12 } under `chips` of the stash they belong to.
import { CHIP } from '../data/named.js';
import { NOTES } from '../data/relics.js';
import { makeChip, keepOld } from './items.js';
import { cleanSeen } from './register.js';

/** The most of one kind that fit. */
export const STACK = 99;
/** The longest name a tab of the stash can have, so that it can be read on a phone. */
export const NAME = 8;

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export const countOf = (g, id) => g?.chips?.[id] || 0;
/** Puts a chip on its stack. False if it is no chip, or there are 99 already, and then nothing has changed. */
export function stow(g, it) { const id = it?.chip; if (!id || !has(CHIP, id) || countOf(g, id) >= STACK) return false; (g.chips ||= {})[id] = countOf(g, id) + 1; return true; }
/** Takes one off its stack, or null if there is none. */
export function takeOut(g, id) { const n = countOf(g, id); if (n < 1) return null; if (n > 1) g.chips[id] = n - 1; else delete g.chips[id]; return makeChip(id); }
/** Stacks the chips that lie in a grid, as far as there is room. Returns how many went. */
export function stowAll(g, from) { const was = from.items.length; from.items = from.items.filter((e) => !(e.it?.chip && stow(g, e.it))); return was - from.items.length; }
/** Every chip in a stash: stacked, or lying in one of its tabs. */
export function allChips(g) { const n = {}; for (const [id, k] of Object.entries(g.chips || {})) n[id] = k; for (const t of [g, ...(Array.isArray(g.more) ? g.more : [])]) for (const e of t.items) if (e.it?.chip) n[e.it.chip] = (n[e.it.chip] || 0) + 1; return n; }

/** The Assay Notes that Tolliver has been given. They are kept with the stash, so they count for everybody who shares it. */
export const knows = (g, id) => Array.isArray(g?.notes) && g.notes.includes(id);
export function learn(g, id) { if (!NOTES.includes(id) || knows(g, id)) return false; g.notes = [...(Array.isArray(g.notes) ? g.notes : []), id]; return true; }

/** A tab's name as it may be kept: short, and without anything that could be read as part of the page. */
export const cleanName = (s) => String(s ?? '').replace(/[<>"&`]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME).trim();
/** What a tab is called on its button, and in a message. */
export const tabName = (g, i) => cleanName(g?.name) || String(i + 1);
export const tabCalled = (g, i) => (cleanName(g?.name) ? `the ${cleanName(g.name)} tab` : `stash tab ${i + 1}`);

/** Stacks and names that come from a file or from storage: nothing but chips we know, in numbers that can be. */
function mend(g) {
  const chips = {}; if (g.chips && typeof g.chips === 'object') for (const [id, n] of Object.entries(g.chips)) if (has(CHIP, id) && n >= 1) chips[id] = Math.min(STACK, Math.floor(n)); g.chips = chips; if (g.notes !== undefined) { const known = NOTES.filter((id) => knows(g, id)); if (known.length) g.notes = known; else delete g.notes; } cleanSeen(g); if (!g.spread) { for (const t of [g, ...(Array.isArray(g.more) ? g.more : [])]) for (const e of t.items) keepOld(e.it); g.spread = 1; }
  for (const t of [g, ...(Array.isArray(g.more) ? g.more : [])]) if (t.name !== undefined) { const n = cleanName(t.name); if (n) t.name = n; else delete t.name; } return g;
}
/** The same stash with its chips stacked. It is worked out on a copy and counted before and after: if the two do not agree, the stash stays as it was. */
export function stacked(g) {
  if (!Array.isArray(g?.items)) return g; const to = mend({ ...g, items: [...g.items], ...(Array.isArray(g.more) && { more: g.more.map((t) => ({ ...t, items: [...t.items] })) }) }), rest = (s) => [s, ...(s.more || [])].reduce((n, t) => n + t.items.filter((e) => !e.it?.chip).length, 0), was = allChips(to), other = rest(to);
  for (const t of [to, ...(to.more || [])]) stowAll(to, t); const now = allChips(to), ids = new Set([...Object.keys(was), ...Object.keys(now)]); return rest(to) === other && [...ids].every((id) => was[id] === now[id]) ? to : g;
}
