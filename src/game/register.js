// The Asset Register: everything with a name of its own, and whether you have ever had it in your hands. Protocols count once you have built them.
// It is kept with the stash, so all your characters fill in the same one, and it goes wherever a save goes. Hardcore characters have a stash of their own, and so a register of their own.
import { UNIQUES, UNIQUE, SETS, SET_PIECE, PROTOCOLS, PROTOCOL } from '../data/named.js';

/** What there is to find. Two of them share a list, because a One of a Kind is a unique too. */
export const PARTS = {
  unique: { name: 'Uniques', key: 'u', all: UNIQUES.filter((u) => !u.corker).map((u) => u.id) }, set: { name: 'Sets', key: 's', all: SETS.flatMap((s) => s.pieces.map((p) => p.id)) },
  corker: { name: 'One of a Kind', key: 'u', all: UNIQUES.filter((u) => u.corker).map((u) => u.id) }, proto: { name: 'Protocols', key: 'p', all: PROTOCOLS.map((p) => p.id) },
};
const KNOWN = { u: UNIQUE, s: SET_PIECE, p: PROTOCOL }, has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
/** What you may call yourself, by how much of it is filled in. */
export const TITLES = [[0, 'Nobody has looked yet'], [1, 'Temporary Stock Clerk'], [10, 'Stock Clerk'], [25, 'Storekeeper'], [50, 'Warehouse Manager'], [75, 'Head of Assets'], [100, 'Everything Accounted For']];
export const titleAt = (pct) => TITLES.findLast(([n]) => pct >= n)[1];

const listOf = (g, key) => (Array.isArray(g?.seen?.[key]) ? g.seen[key] : []);
export const entered = (g, part, id) => listOf(g, PARTS[part].key).includes(id);
/** Which part an item belongs to, as [part, id], or null. Nothing counts before it is scanned. */
export function partOf(it) { if (!it?.known) return null; if (it.unique && UNIQUE[it.unique]) return [UNIQUE[it.unique].corker ? 'corker' : 'unique', it.unique]; if (it.set && SET_PIECE[it.piece]) return ['set', it.piece]; return it.protocol && PROTOCOL[it.protocol] ? ['proto', it.protocol] : null; }
/** Writes something down. False if it was there already. */
export function enter(g, part, id) { const { key, all } = PARTS[part]; if (!g || !all.includes(id) || entered(g, part, id)) return false; g.seen = { ...g.seen, [key]: [...listOf(g, key), id] }; return true; }
export function enterAll(g, items) { let n = 0; for (const it of items) { const q = partOf(it); if (q && enter(g, ...q)) n++; } return n; }
/** How far each part is: { unique: { n, all, pct }, ..., total }. Never 100 before it is all there, and never 0 once there is something. */
export function counts(g) {
  const of = (n, all) => ({ n, all, pct: n ? Math.max(1, Math.floor((n / all) * 100)) : 0 }), out = {}; let n = 0, all = 0;
  for (const [id, q] of Object.entries(PARTS)) { const l = new Set(listOf(g, q.key)), k = q.all.filter((x) => l.has(x)).length; out[id] = of(k, q.all.length); n += k; all += q.all.length; } out.total = of(n, all); return out;
}
/** What a file says has been found: only things there are. */
export function cleanSeen(g) { if (g.seen === undefined) return; const out = {}; for (const key in KNOWN) { const l = [...new Set(listOf(g, key))].filter((id) => typeof id === 'string' && has(KNOWN[key], id)); if (l.length) out[key] = l; } if (Object.keys(out).length) g.seen = out; else delete g.seen; }
/** Two registers put together, when a save is brought in. */
export function mergeSeen(to, from) { for (const key in KNOWN) { const l = [...new Set([...listOf(to, key), ...listOf(from, key)])]; if (l.length) to.seen = { ...to.seen, [key]: l }; } cleanSeen(to); }
