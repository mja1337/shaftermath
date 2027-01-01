// The Accident Book at work: finding out what killed you, writing the memo, and fitting out floors to match. The memos themselves are in data/memos.js.
// A floor with memos in force has L.memos, a list of { id, rev, cert, who }. The host's browser picks them, places everything, and the others are told.
//   L.fuse  seconds until the electricity comes back on
// What only helps you (a cabinet, a mask, a hat, a heater) is worked out in your own browser. What everyone shares (an extinguisher, sandbags, the fuse) is passed on.
import { MEMOS, TALLY, MOST, MOST_TOGETHER, REVS, HARD } from '../data/memos.js';
import { SCENERY } from '../data/scenery.js';
import { MAINS } from '../data/office.js';
import { floorLabel } from '../data/depth.js';
import { shiftOf } from '../data/overtime.js';
import { scale } from '../data/monsters.js';
import { flowField, hasLOS, isFree } from './path.js';
import { add } from './contract.js';
import { area } from './combat.js';
import { burst, flash, float, ring, smoke } from './fx.js';
import { sfx } from '../core/audio.js';
import { RNG, rng, dist } from '../core/util.js';

/** The memo in force on a floor, or null. And the same if its catch is too, which a certificate puts a stop to. */
export const rule = (L, id) => L.memos?.find((m) => m.id === id) || null;
export const snag = (L, id) => { const m = rule(L, id); return m && !m.cert ? m : null; };
const here = (o, a) => Math.hypot(o.x - a.x, o.y - a.y);

// ---------- what killed you ----------

/** What kind of harm one element of a hit did. Bites are sorted out later, by how many mouths there were. */
function kindOf(el, m, o) {
  if (m?.def?.boss || m?.name === 'the Board') return 'boss';
  if (m && HARD.includes(m.name)) return 'crush';
  if (o.area && !o.dot && !m?.hazard && (el === 'phys' || el === 'heat')) return m?.def?.unique ? 'bite' : 'blast';
  return { heat: 'heat', volt: 'volt', toxin: 'toxin', cryo: 'cold' }[el] || (o.shot ? 'shot' : 'bite');
}
/** Keeps the last few seconds of harm. @param parts the hit by element, before anything else took its share @param total what it cost you in the end */
export function tally(G, parts, total, m, o = {}) {
  let sum = 0; for (const e in parts) sum += parts[e]; if (!(total > 0) || !(sum > 0)) return; const l = G.harm;
  while (l.length && G.time - l[0].t > TALLY.back) l.shift();
  for (const e in parts) if (parts[e] > 0) l.push({ t: G.time, n: (parts[e] / sum) * total, kind: kindOf(e, m, o), m });
}
const PLAIN = ['Drill Spikes', 'Burning Ground', 'Bad Air', 'Loose Steam'];
/** How something is spoken of in the middle of a sentence: a Skitter, the Foreman, Rustjaw. */
export function called(m) {
  const n = m?.name || m?.def?.name; if (!n) return 'something that went off'; if (PLAIN.includes(n) || /^(a|an|the) /.test(n)) return n;
  if (n.startsWith('The ')) return `the ${n.slice(4)}`; if (m.star || (m.def?.name && n !== m.def.name)) return n; return `${/^[AEIOU]/.test(n) ? 'an' : 'a'} ${n}`;
}
/** What did most of it, in the last few seconds: { id, by }. Null if nothing did. */
export function mainCause(G) {
  const last = G.harm.filter((h) => G.time - h.t <= TALLY.back), mouths = new Set(last.filter((h) => h.kind === 'bite').map((h) => h.m)), sum = {}, who = new Map();
  for (const h of last) { const id = h.id = h.kind === 'bite' ? (mouths.size >= TALLY.crowd ? 'crowd' : 'big') : h.kind; sum[id] = (sum[id] || 0) + h.n; }
  const id = Object.keys(sum).sort((a, b) => sum[b] - sum[a])[0]; if (!id) return null;
  for (const h of last) if (h.id === id) who.set(h.m, (who.get(h.m) || 0) + h.n);
  return { id, by: called([...who].sort((a, b) => b[1] - a[1])[0][0]) };
}

// ---------- the book ----------

/**
 * Writes it up. One memo per cause and shift: the next one of its kind has to wait for a later shift, and is then a revision.
 * @returns { memo, kind }: 'new', 'again' if it changes nothing, 'revised', or 'withdrawn' if it costs you a certificate. Null if there is nothing to write.
 */
export function file(G, cause) {
  const { hero, run, level: L } = G; if (!cause || run.daily || L.arena || L.town) return null;
  const { book } = hero, old = book.find((m) => m.id === cause.id), now = { floor: L.floor, by: cause.by, seed: shiftOf(run), at: 1 + Math.max(0, ...book.map((m) => m.at)), w: rng.int(0, MEMOS[cause.id].say.length - 1) };
  if (!old) { const memo = { id: cause.id, rev: 1, cert: false, n: 1, ...now }; book.push(memo); return { memo, kind: 'new' }; }
  old.n++; if (old.seed === shiftOf(run) && !old.cert) return { memo: old, kind: 'again' };
  const kind = old.cert ? 'withdrawn' : old.rev < REVS ? 'revised' : 'again'; if (kind === 'revised') old.rev++; Object.assign(old, now, { cert: false }); return { memo: old, kind };
}
/** You have shown that you can. The help stays and the catch goes. */
export function certify(hero, id) { const m = hero.book.find((q) => q.id === id); if (!m || m.cert) return false; m.cert = true; return true; }
const where = (f) => { const l = floorLabel(f); return l.startsWith('Floor') ? `on floor ${f}` : `in ${l}`; };
/** The memo as it is worded. */
export const wording = (m, you) => { const { say } = MEMOS[m.id]; return say[m.w % say.length].replace(/\{(\w+)\}/g, (_, k) => ({ you, by: m.by || 'something', where: where(m.floor) }[k])).replace(/(^|[.!?] )([a-z])/g, (_, a, b) => a + b.toUpperCase()); };
export const heading = (m) => `${MEMOS[m.id].name}${m.rev > 1 ? `, Revision ${m.rev}` : ''}`;

// ---------- what is in force on a floor ----------

const USES = {
  boss: (L) => Boolean(L.bossAt), blast: (L) => L.objs.some((o) => o.type === 'barrel'),
  crush: (L) => L.traps.some((t) => t.kind === 'spikes' || t.kind === 'shredder') || L.objs.some((o) => o.type === 'timber' || o.type === 'shutter'),
};
/**
 * Everyone's newest memo that has something to do here, then others out of the same books until there are three. First aid is always outside a boss's door if anybody has asked for it.
 * It has its own dice, so nothing else on the floor changes. @param books [{ name, book }], your own first
 */
export function pick(books, L, seed) {
  const r = new RNG((seed ^ Math.imul(L.floor + 47, 0x6c8e9cf5)) >>> 0), got = [], many = books.length > 1, most = many ? MOST_TOGETHER : MOST;
  const use = (m, name) => {
    if (!m) return; const had = got.find((q) => q.id === m.id); if (had) { had.rev = Math.max(had.rev, m.rev); had.cert = had.cert && m.cert; if (many && !had.who.includes(name)) had.who.push(name); return; }
    if (got.length < most) got.push({ id: m.id, rev: m.rev, cert: Boolean(m.cert), who: many ? [name] : [] });
  };
  const fit = books.map(({ name, book }) => ({ name, l: (book || []).filter((m) => !USES[m.id] || USES[m.id](L)).sort((a, b) => b.at - a.at) }));
  for (const b of fit) use(b.l.find((m) => m.id === 'boss'), b.name); for (const b of fit) use(b.l[0], b.name);
  for (const [m, name] of r.shuffle(fit.flatMap((b) => b.l.slice(1).map((m) => [m, b.name])))) if (got.length < MOST && !got.some((q) => q.id === m.id)) use(m, name);
  return got.map((m) => ({ ...m, who: m.who.join(' and ') }));
}

// ---------- fitting out a floor ----------

const WAYS = ['lift', 'up', 'down', 'sealed', 'crack', 'shutter', 'npc'];
/** Clear floor all the way round, and nothing close by that needs the room. */
function roomy(L, x, y, gap = 2.3) {
  for (let j = y - 1; j <= y + 1; j++) for (let i = x - 1; i <= x + 1; i++) if (!L.tiles[j * L.w + i] || L.block[j * L.w + i]) return false;
  const c = { x: x + 0.5, y: y + 0.5 }, track = L.task?.track; return L.objs.every((o) => here(o, c) > (WAYS.includes(o.type) ? gap : o.solid ? 0 : 1)) && L.traps.every((o) => here(o, c) > o.r + 0.9) && !(track && track.some(([a, b]) => Math.abs(a - x) < 2 && Math.abs(b - y) < 2));
}
const inRoom = (o, x, y) => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h;
const tilesOf = (o) => { const l = []; for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) l.push([x, y]); return l; };
const plain = (L) => L.rooms.filter((o) => o.role !== 'start' && o.role !== 'boss' && o.role !== 'show');
/** Puts some about the rooms, one in each before any gets a second. */
function strew(L, r, type, n, o, ok = () => true) {
  const got = []; for (let turn = 0; turn < 3 && got.length < n; turn++) for (const room of r.shuffle(plain(L))) {
    if (got.length >= n) break; const s = r.shuffle(tilesOf(room)).find(([x, y]) => roomy(L, x, y) && ok(x, y, room)); if (s) got.push(add(L, type, ...s, { solid: true, seed: r.next(), ...o }));
  }
  return got;
}
/** Bits of wall that face you, with floor in front that can be walked to. dir: 1 if the wall runs along y. */
function walls(L) {
  const from = flowField(L, L.start.x, L.start.y, null, 900), out = [];
  for (let y = 2; y < L.h - 2; y++) for (let x = 2; x < L.w - 2; x++) {
    const i = y * L.w + x; if (from[i] < 0) continue; const north = !L.tiles[i - L.w] && !L.block[i - L.w], west = !L.tiles[i - 1] && !L.block[i - 1]; if (!north && !west) continue;
    const c = { x: x + 0.5, y: y + 0.5 }; if (L.objs.some((o) => here(o, c) < (WAYS.includes(o.type) ? 1.7 : 1.1)) || L.traps.some((t) => here(t, c) < t.r + 0.5)) continue;
    out.push({ x, y, dir: north ? 0 : 1, far: from[i], both: north && west });
  }
  return out;
}
/** Something fixed to a wall. It is in nobody's way. */
const hang = (L, type, s, o) => { const q = { type, x: s.x + (s.dir ? 0.14 : 0.5), y: s.y + (s.dir ? 0.5 : 0.14), r: 0.4, dir: s.dir, seed: 0.5, ...o }; L.objs.push(q); return q; };
/** Something on its feet close to a point, so whoever comes in can hardly miss it. */
function beside(L, type, at, side, o) {
  let best = null, bd = Infinity; for (let y = Math.floor(at.y) - 5; y <= at.y + 5; y++) for (let x = Math.floor(at.x) - 5; x <= at.x + 5; x++) {
    const d = Math.hypot(x + 0.5 - at.x - side, y + 0.5 - at.y); if (d >= bd || Math.hypot(x + 0.5 - at.x, y + 0.5 - at.y) < 1.4 || x < 1 || y < 1 || x > L.w - 2 || y > L.h - 2 || !roomy(L, x, y, 1.5) || !hasLOS(L, at.x, at.y, x + 0.5, y + 0.5)) continue; bd = d; best = [x, y];
  }
  if (best) return add(L, type, ...best, { solid: true, r: 0.4, seed: 0.5, ...o });
  const s = walls(L).filter((w) => here({ x: w.x + 0.5, y: w.y + 0.5 }, at) < 9).sort((a, b) => here(a, at) - here(b, at))[0]; return s ? hang(L, type, s) : null; // no room to stand, so it hangs on the wall
}
/** The mouths of a room: { x, y, w, dir }, w tiles wide. dir: 1 if you walk through it along x. */
function mouths(L, o) {
  const out = [], floor = (x, y) => x > 0 && y > 0 && x < L.w - 1 && y < L.h - 1 && L.tiles[y * L.w + x] && !L.block[y * L.w + x];
  for (const [n, at, dir] of [[o.w, (k) => [o.x + k, o.y - 1], 0], [o.w, (k) => [o.x + k, o.y + o.h], 0], [o.h, (k) => [o.x - 1, o.y + k], 1], [o.h, (k) => [o.x + o.w, o.y + k], 1]]) for (let k = 0, from = -1; k <= n; k++) {
    if (k < n && floor(...at(k))) { if (from < 0) from = k; continue; } if (from < 0) continue; const w = k - from, [x, y] = at(from); from = -1; if (w > 3) continue;
    out.push({ x: x + (dir ? 0.5 : w / 2), y: y + (dir ? w / 2 : 0.5), w, dir });
  }
  return out;
}
const gone = (L, o) => { L.block[(o.y | 0) * L.w + (o.x | 0)] = 0; L.objs.splice(L.objs.indexOf(o), 1); };
/** Whether w by h tiles can be cleared here with a way left all round: floor everywhere, and nothing on it but loose things that can be moved. */
const LOOSE = ['rock', 'crate', 'barrel', 'spine', 'heap', 'tyres', 'glowsac', 'coral', 'bulb', 'crystal', 'plant', 'locker'];
function clearable(L, x, y, w, h) {
  for (let b = y - 1; b <= y + h; b++) for (let a = x - 1; a <= x + w; a++) if (!L.tiles[b * L.w + a]) return null;
  const inside = L.objs.filter((o) => o.x > x - 1 && o.x < x + w + 1 && o.y > y - 1 && o.y < y + h + 1), c = { x: x + w / 2, y: y + h / 2 }, far = Math.hypot(w, h) / 2;
  if (!inside.every((o) => LOOSE.includes(o.type)) || L.objs.some((o) => WAYS.includes(o.type) && here(o, c) < far + 1.6) || L.traps.some((t) => here(t, c) < far + t.r + 0.4) || L.task?.track?.some(([a, b]) => a >= x - 1 && a <= x + w && b >= y - 1 && b <= y + h)) return null;
  return inside;
}
const buried = (L, o) => L.vaults.some((v) => inRoom(v, o.x | 0, o.y | 0));

const FIT = {
  boss(L) { // outside the door, and never in with them
    const room = L.rooms.find((o) => o.role === 'boss'); if (!room) return; const f = flowField(L, L.start.x, L.start.y, null, 900); let x = room.cx, y = room.cy, n = 0;
    const next = () => { for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (y + j) * L.w + x + i; if (f[k] >= 0 && f[k] < f[y * L.w + x]) { x += i; y += j; return true; } } return false; };
    if (f[y * L.w + x] < 0) { const t = tilesOf(room).find(([a, b]) => f[b * L.w + a] >= 0); if (!t) return; [x, y] = t; } while ((inRoom(room, x, y) || n++ < 3) && next());
    const door = { x: x + 0.5, y: y + 0.5 }, s = walls(L).filter((w) => !inRoom(room, w.x, w.y) && here({ x: w.x + 0.5, y: w.y + 0.5 }, door) < 9).sort((a, b) => here(a, door) - here(b, door))[0];
    if (s) hang(L, 'aidbox', s); else L.objs.push({ type: 'aidbox', ...door, r: 0.4, dir: 0, seed: 0.5 });
  },
  crowd(L, r, m, M) {
    const all = r.shuffle(plain(L).flatMap((o) => mouths(L, o))), got = []; for (const q of all) {
      if (got.length >= M.doors(m.rev)) break; if (L.objs.some((o) => here(o, q) < (WAYS.includes(o.type) ? 2.2 : 1)) || L.traps.some((t) => here(t, q) < t.r + 0.8) || got.some((o) => here(o, q) < 4)) continue;
      got.push(q); L.objs.push({ type: 'barrier', x: q.x, y: q.y, r: 0.5, w: q.w, dir: q.dir, seed: r.next() });
    }
  },
  big(L, r, m, M) {
    if (!m.cert) for (const o of r.shuffle(L.objs.filter((q) => ['lamp', 'strip', 'neon'].includes(q.type) && !buried(L, q))).filter((_, i, l) => i < l.length * M.lamps(m.rev))) gone(L, o);
    // Where a mirror is worth having: you can see a long way from it in two directions at once
    const reach = (x, y, dx, dy) => { let n = 0; while (n < 9 && L.tiles[(y + dy * (n + 1)) * L.w + x + dx * (n + 1)]) n++; return n; }, got = [];
    const best = walls(L).map((s) => { const e = Math.max(reach(s.x, s.y, 1, 0), reach(s.x, s.y, -1, 0)), v = Math.max(reach(s.x, s.y, 0, 1), reach(s.x, s.y, 0, -1)); return { ...s, v: Math.min(e, v) * 2 + (s.both ? 5 : 0) - (L.rooms.some((o) => inRoom({ x: o.x + 2, y: o.y + 2, w: o.w - 4, h: o.h - 4 }, s.x, s.y)) ? 6 : 0) + r.next() * 5 }; }).sort((a, b) => b.v - a.v);
    for (const s of best) { if (got.length >= M.many(m.rev)) break; if (got.every((g) => here(g, s) > 9)) got.push(hang(L, 'mirror', s)); }
  },
  heat(L, r, m, M) {
    const n = M.many(m.rev), fires = r.shuffle(L.traps.filter((t) => t.kind === 'fire')); let k = 0; // the first ones where there is something to put out
    for (const t of fires) { if (k >= n / 2) break; const s = r.shuffle(tilesOf({ x: (t.x | 0) - 3, y: (t.y | 0) - 3, w: 7, h: 7 })).find(([x, y]) => x > 0 && y > 0 && x < L.w - 1 && y < L.h - 1 && here({ x: x + 0.5, y: y + 0.5 }, t) < M.reach && roomy(L, x, y)); if (s) { add(L, 'extinguisher', ...s, { solid: true, breakable: true, r: 0.3, seed: r.next() }); k++; } }
    strew(L, r, 'extinguisher', n - k, { breakable: true, r: 0.3 });
  },
  volt(L, r, m, M) { spread(L, r, 'fusebox', M.many(m.rev)); },
  toxin(L, r, m, M) {
    spread(L, r, 'maskbox', M.many(m.rev)); if (m.cert) return; let n = M.leaks(m.rev);
    for (const o of r.shuffle([...plain(L), ...plain(L)])) { if (!n) break; const rad = r.range(1.2, 1.7), s = r.shuffle(tilesOf(o)).find(([x, y]) => { const c = { x: x + 0.5, y: y + 0.5 }; return here(c, L.start) > 7 && L.traps.every((t) => here(t, c) > t.r + rad + 0.6) && L.objs.every((q) => !WAYS.includes(q.type) || here(q, c) > rad + 1.2) && isFree(L, c.x, c.y, 0.4); }); if (s) { L.traps.push({ kind: 'gas', x: s[0] + 0.5, y: s[1] + 0.5, r: rad, beat: r.next() }); n--; } }
  },
  shot(L, r, m, M) {
    const f = flowField(L, L.start.x, L.start.y, null, 900); L.nests = []; let n = M.many(m.rev);
    for (const o of r.shuffle(plain(L).filter((q) => q.w * q.h >= 70)).concat(r.shuffle(plain(L)))) {
      if (!n) break; const fits = ([x, y, d]) => inRoom(o, x, y) && inRoom(o, x + (d ? 0 : 2), y + (d ? 2 : 0)) && clearable(L, x, y, d ? 1 : 3, d ? 3 : 1), all = r.shuffle(tilesOf(o)).map(([x, y]) => [x, y, r.int(0, 1)]); let s = null, move = null;
      for (const q of all) { const l = fits(q); if (l && (!move || l.length < move.length)) { s = q; move = l; if (!l.length) break; } } if (!s) continue; for (const q of move) gone(L, q); const [x, y, d] = s; n--;
      for (let k = 0; k < 3; k++) add(L, 'sandbag', x + (d ? 0 : k), y + (d ? k : 0), { solid: true, r: 0.46, dir: d, seed: r.next() });
      const side = [1.3, -1.3].map((v) => ({ x: x + (d ? 0.5 + v : 1.5), y: y + (d ? 1.5 : 0.5 + v) })).sort((a, b) => f[(b.y | 0) * L.w + (b.x | 0)] - f[(a.y | 0) * L.w + (a.x | 0)])[0]; if (!m.cert) L.nests.push(side); // on the far side from where you come in
    }
  },
  blast(L, r, m, M) {
    const loose = L.objs.filter((q) => q.type === 'barrel' && !buried(L, q));
    for (const w of m.cert ? [3, 2] : [M.many(m.rev) / 2, 3, 2]) { const h = m.cert ? 1 : 2; for (const o of r.shuffle(plain(L))) {
      let s = null, move = null; for (const [x, y] of r.shuffle(tilesOf(o))) { if (!inRoom(o, x + w - 1, y + h - 1)) continue; const l = clearable(L, x, y, w, h); if (l && (!move || l.length < move.length)) { s = [x, y]; move = l; if (!l.length) break; } } if (!s) continue;
      for (const q of new Set([...loose, ...move])) gone(L, q); // only once there is somewhere to put them
      for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) add(L, 'barrel', s[0] + a, s[1] + b, { solid: true, breakable: true, seed: r.next() }); L.objs.push({ type: 'cage', x: s[0] + w / 2, y: s[1] + h / 2, r: 0.5, w, h, seed: r.next() }); return;
    } }
  },
  crush(L, r, m, M) {
    const lift = L.objs.find((o) => o.type === 'lift'); beside(L, 'hatstand', L.start, 1.8); if (lift && here(lift, L.start) > 6) beside(L, 'hatstand', { x: lift.x, y: lift.y + 1.2 }, 1.8);
    if (!m.cert) for (const o of L.objs) if (o.type === 'timber') o.hp = SCENERY.timber[0] * M.weak(m.rev);
  },
  cold(L, r, m, M) { strew(L, r, 'heater', M.many(m.rev), { r: 0.42 }); },
};
/** One, or a few well apart from each other, on walls a fair way in. */
function spread(L, r, type, n) { const got = [], all = walls(L).filter((s) => s.far > 10 && L.rooms.some((o) => o.role !== 'boss' && inRoom(o, s.x, s.y))); for (const gap of [22, 10, 3]) for (const s of r.shuffle(all)) if (got.length < n && got.every((g) => here(g, s) > gap)) got.push(hang(L, type, s)); }

/** Fits out a freshly dug floor. Without any memos it is left exactly as it was. */
export function fitOut(L, memos, seed) {
  if (!memos.length) return; L.memos = memos; const r = new RNG((seed ^ Math.imul(L.floor + 101, 0x7f4a7c15)) >>> 0);
  beside(L, 'notice', L.start, -1.8, { r: 0.45 }); for (const m of memos) FIT[m.id](L, r, m, MEMOS[m.id]); hurry(L);
}
/** With hats about, the machinery runs faster. */
export function hurry(L) { const m = snag(L, 'crush'); for (const t of L.traps) if (t.kind === 'spikes' || t.kind === 'shredder') t.fast = m ? MEMOS.crush.fast(m.rev) : 1; }

// ---------- while you play ----------

/** Things of one kind on a floor. Looked up once, until something is added or taken away. */
export function those(L, type) { const f = L.fits; if (f?.of !== L.objs || f.n !== L.objs.length) L.fits = { of: L.objs, n: L.objs.length }; return (L.fits[type] ||= L.objs.filter((o) => o.type === type)); }
/** How fast a monster gets along where it stands: slowly over a barrier. */
export function climb(L, m) {
  const k = rule(L, 'crowd'); if (!k) return 1;
  return those(L, 'barrier').some((o) => { const a = Math.abs(o.dir ? m.x - o.x : m.y - o.y), b = Math.abs(o.dir ? m.y - o.y : m.x - o.x); return a < 0.35 + m.r && b < o.w / 2 + 0.2; }) ? MEMOS.crowd.slow(k.rev) : 1;
}
/** Beside a heater. */
export const warm = (L, p) => { const k = rule(L, 'cold'); return Boolean(k) && those(L, 'heater').some((o) => here(o, p) < MEMOS.cold.near(k.rev) && hasLOS(L, o.x, o.y, p.x, p.y)); };
/** Where a mirror you can see lets you look round the corner. */
export const mirrored = (L) => { const k = rule(L, 'big'); return k ? those(L, 'mirror').filter((o) => L.seen[(o.y | 0) * L.w + (o.x | 0)]).map((o) => ({ x: o.x + (o.dir ? 0.4 : 0), y: o.y + (o.dir ? 0 : 0.4), r: MEMOS.big.sees(k.rev) })) : []; };
export const inMirror = (L, eyes, m) => eyes.some((e) => here(e, m) < e.r && hasLOS(L, e.x, e.y, m.x, m.y));
/** Whether the foam from an extinguisher still lies here. Nothing burns in it. */
export const foamed = (L, x, y) => L.areas.some((a) => a.foam && Math.hypot(a.x - x, a.y - y) < a.r);
/** One has been hit, by anybody. It happens in every browser on the floor, so none of it is passed on. */
export function foam(G, o) {
  const L = G.level, k = rule(L, 'heat'), t = MEMOS.heat.foam(k?.rev || 1), r = MEMOS.heat.reach, wire = G.wire; G.wire = null;
  L.areas = L.areas.filter((a) => !(a.harm && a.el === 'heat' && here(a, o) < r + a.r * 0.4)); L.areas.push({ x: o.x, y: o.y, r, t, life: t, el: 'foam', foam: true, dps: 0, harm: 0, tick: 0, team: 'x' });
  if (G.here) { sfx('foam', undefined, 1, o); ring(G, o.x, o.y, r, '#f2fbff', 0.5, { thick: true }); burst(G, o.x, o.y, '#f2fbff', 34, { speed: r * 1.9, up: 90, g: 90 }); smoke(G, o.x, o.y, 6, '#dfeef2'); if (!G.p.dead && here(G.p, o) < r) G.p.chill = Math.max(G.p.chill, 0.8); }
  if (G.auth) for (const m of L.mons) if (m.life > 0 && !m.hidden && here(m, o) < r + m.r) { m.slow = Math.max(m.slow, 3); m.wake = true; } G.wire = wire;
}
/** A blast on flooring that burns. */
export function scorch(G, x, y, r) {
  const L = G.level, k = snag(L, 'heat'); if (!k) return; const s = scale(L.mlvl); area(G, { x, y, r: r * 0.7, t: MEMOS.heat.after(k.rev), el: 'heat', team: 'm', harm: 2.6 * s.dmg, foe: 3 * s.life });
}
/** The fuse itself, without any of the noise. */
export function blow(L, o) { o.open = true; L.fuse = L.fuseLen = MEMOS.volt.off(rule(L, 'volt')?.rev || 1); L.fuseAt = { x: o.x, y: o.y }; L.surge = 0; L.bright = null; }
/** When the lights try to come back, in seconds before they do, and how bright each try gets: { from, to, k }. */
export const TRIES = [{ from: 1.7, to: 1.56, k: 0.55 }, { from: 1.46, to: 1.4, k: 0.3 }, { from: 0.85, to: 0.66, k: 0.8 }, { from: 0.58, to: 0.5, k: 0.45 }];
/** How bright an electric light is, from 0 to a little over 1. Once the fuse is pulled they go out one after another from the box outwards, each with a last flicker, and come back the same way. x, y: where it is, or nothing for the floor as a whole. */
export function power(L, x, y) {
  const off = L.fuse > 0; if (!off && !(L.surge > 0)) return 1; const d = x === undefined || !L.fuseAt ? 0.2 : Math.min(0.8, Math.hypot(x - L.fuseAt.x, y - L.fuseAt.y) * 0.05);
  if (!off) { const t = L.surge - d; return t < 0 ? 0 : t < 0.07 ? 1.3 : t < 0.14 ? 0.35 : 1 + 0.35 * Math.exp(-(t - 0.14) * 5); }
  const t = (L.fuseLen ?? 99) - L.fuse - d; if (t < 0) return 1; if (t < 0.07) return 1.35; if (t < 0.16) return 0.1; if (t < 0.25) return 0.8; if (t < 0.38) return 0.06; if (t < 0.85) return 0.4 * (1 - (t - 0.38) / 0.47) ** 2;
  return TRIES.find((q) => L.fuse <= q.from && L.fuse > q.to)?.k || 0;
}
/** Everything electric on the floor is off for a while, and so are the lights. */
export function pull(G, o) {
  if (o.open) return; const L = G.level, k = rule(L, 'volt'); blow(L, o); G.sightT = 0;
  if (!G.here) return; const wire = G.wire; G.wire = null; sfx('fuse_out', undefined, 1, o); burst(G, o.x, o.y, '#9fd0ff', 18, { glow: true, z: 26, speed: 3 }); G.message(`The power is off for ${Math.round(L.fuse)} seconds. Nothing electric can hurt you${k?.cert ? '' : ', but the lights are out'}`, MEMOS.volt.color); G.wire = wire;
}
/** What a floor's fittings keep quiet: fire under foam, and everything that runs off the mains while the power is off. G: only for those who are there to see it go dead or come back. */
function hush(L, G) {
  const wet = L.areas.filter((a) => a.foam); for (const t of L.traps) {
    if (t.kind === 'fire') { t.hush = wet.some((a) => here(a, t) < a.r); continue; } if (!MAINS.includes(t.kind)) continue; const was = t.hush === true, off = t.hush = L.fuse > 0;
    if (G && !t.off && off !== was && here(t, G.p) < 14) { burst(G, t.x, t.y, off ? '#c9d6dc' : '#9fd0ff', off ? 8 : 14, { glow: !off, z: 6, speed: off ? 1.6 : 3 }); if (off) smoke(G, t.x, t.y, 2, '#6a7278'); }
  }
}
/** The floor's own clockwork. Runs once a step for each floor, in every browser that is on it and in the host's. */
export function tickFit(G, dt) {
  const L = G.level; if (!L.memos.length) return; if (L.surge > 0 && (L.surge += dt) > 3) L.surge = 0; const was = L.fuse; if (L.fuse > 0 && (L.fuse -= dt) <= 0) { L.fuse = 0; L.surge = 0.001; L.bright = null; if (G.here) { G.sightT = 0; sfx('fuse_in'); G.message('The power is back on', MEMOS.volt.color); } } else if (L.fuse > 0 && G.here && TRIES.some((q) => was > q.from && L.fuse <= q.from)) sfx('fuse_try'); hush(L, G.here ? G : null);
}
/** What you have had from a floor's fittings on this shift: { hats, healed }. It is yours alone, and stays known when the floor is sent to you again. */
function mine(G) { const { run, level: L } = G, k = `${shiftOf(run)}.${run.dig}`; if (G.had?.k !== k) G.had = { k, on: {} }; return (G.had.on[L.floor] ||= {}); }
/** What the fittings do for you: hats from the stand as you pass it, and no chill by a heater. */
export function tickSelf(G, dt) {
  const { level: L, p } = G; if (!L.memos.length || p.dead) return; p.hatT = Math.max(0, (p.hatT || 0) - dt);
  if (p.chill > 0 && warm(L, p)) p.chill = 0; const my = mine(G); if (my.healed) for (const o of those(L, 'aidbox')) o.used = true;
  const k = rule(L, 'crush'); if (k && my.hats === undefined && those(L, 'hatstand').some((o) => here(o, p) < 2.6)) { my.hats = MEMOS.crush.hats(k.rev); float(G, p.x, p.y, 'Hard hat', MEMOS.crush.color, 13); sfx('equip'); }
}
/** Whether a hat takes this one. It covers the whole of an accident, not only its first tooth. */
export function hatted(G, m) {
  const { p } = G; if (!m || !HARD.includes(m.name)) return false; if (p.hatT > 0) return true; const my = mine(G); if (!(my.hats > 0)) return false;
  my.hats--; p.hatT = 1.6; float(G, p.x, p.y, my.hats ? 'Hard hat' : 'Hat broken', MEMOS.crush.color, 14); sfx('shell', undefined, 0.8, p); G.shake = Math.max(G.shake, 4); return true;
}
const wears = (p, id) => p.buffs.some((b) => b.id === id);
/** What is left of a hit once the fittings have had their say. */
export function eased(G, dmg) {
  const { p, level: L } = G; if (!((dmg.volt && L.fuse > 0) || (dmg.toxin && wears(p, 'mask')))) return dmg;
  const d = { ...dmg }; if (L.fuse > 0) delete d.volt; if (wears(p, 'mask')) delete d.toxin; return d;
}
export const soothed = (G) => (wears(G.p, 'patched') ? 0.75 : 1);

/** Everything on the walls that can be used. */
export const FITTED = ['notice', 'aidbox', 'fusebox', 'maskbox'];
export function useFitting(G, o) {
  const { p, S, hero, level: L } = G; if (o.type === 'notice') { G.ui.openPanel('notice'); return; } const M = MEMOS[{ aidbox: 'boss', fusebox: 'volt', maskbox: 'toxin' }[o.type]], k = rule(L, { aidbox: 'boss', fusebox: 'volt', maskbox: 'toxin' }[o.type]); if (!k) return;
  if (o.type === 'fusebox') { if (o.open) { G.warn('That fuse has gone for good'); return; } if (L.fuse > 0) { G.warn('The power is off already'); return; } G.party?.wire('fuse', o.i); pull(G, o); return; }
  if (o.type === 'maskbox') { G.buff('mask', M.time(k.rev), {}); sfx('equip'); float(G, p.x, p.y, 'Gas mask', M.color, 13); return; }
  if (o.used) { G.warn('The cabinet is empty'); return; } if (p.life >= S.maxLife) { G.warn('You are not hurt. It is one heal, so save it'); return; }
  const bill = k.cert ? 0 : Math.min(hero.credits, Math.max(M.least, Math.round(hero.credits * M.bill(k.rev)))); o.used = mine(G).healed = true; hero.credits -= bill; p.life = S.maxLife; if (M.calm(k.rev)) G.buff('patched', M.calm(k.rev), {});
  flash(G, p.x, p.y, 2, '#ff9a8a', 0.5); ring(G, p.x, p.y, 1.6, '#ff9a8a', 0.5); sfx('stim'); G.message(bill ? `First aid. You have been billed ${bill.toLocaleString()} credits` : 'First aid, free of charge', M.color); G.save();
}
