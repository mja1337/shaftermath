// What came with the two highest tiers: what drops where, the Asset Register, the pieces of a set, the kill count, and the powers of the epic Protocols.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHero, modernise } from '../src/game/hero.js';
import { RNG } from '../src/core/util.js';
import { BASES } from '../src/data/bases.js';
import { CHIPS, PROTOCOLS, SETS, SET, SET_PIECE, UNIQUES, UNIQUE, powersOf } from '../src/data/named.js';
import { KNACKS, K, fmtKnack } from '../src/data/knacks.js';
import { chipLevel, isEpic, itemLines, makeChip, makeSetPiece, makeUnique, reqLevel, rollItem, socketChip, turnsUp } from '../src/game/items.js';
import { PARTS, TITLES, cleanSeen, counts, enter, entered, enterAll, mergeSeen, partOf, titleAt } from '../src/game/register.js';
import { PACES, SPREE, counted, hurry, paceOf, tickSpree } from '../src/game/spree.js';
import { SHARD } from '../src/game/fx.js';
import { makeMonster } from '../src/game/monsters.js';
import { hurtMonster, alive } from '../src/game/combat.js';
import { Game } from '../src/game/world.js';
import { autoPlace } from '../src/game/grid.js';
import { pace } from '../src/game/player.js';

const store = new Map(); globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
const { stashFor, tabsOf } = await import('../src/core/save.js'), { joins, kin, piecesOf, placesOf } = await import('../src/ui/pieces.js');
const known = (it) => Object.assign(it, { known: true }), piece = (id) => known(makeSetPiece(id));
const stub = () => { const log = { said: [] }; return { log, banner() {}, message: (t) => log.said.push(t), rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {}, hostGone() {} }; };
const look = (G) => ({ move: null, held: [0, 0, 0, 0, 0, 0].map(() => false), aim: { x: G.p.x + 1, y: G.p.y, target: null } });
const run = (G, s, each) => { for (let t = 0; t < s; t += 1 / 30) { G.update(1 / 30, look(G)); each?.(t); } };
const near = (a, b, why = '') => assert.ok(Math.abs(a - b) < 0.02 * Math.max(1, Math.abs(b)), `${why} ${a}, not ${b}`);
/** An empty hall on floor 3, with somebody in it who has this Protocol in their weapon, whatever that would ask for. */
function hall(protocol, cls = 'marine') {
  const h = createHero('T', cls); h.level = 20; if (protocol) Object.assign(h.equip.weapon, { protocol, known: true }); const G = new Game(h, stub()); G.enter(3); const L = G.level; Object.assign(L, { mons: [], traps: [], objs: [], born: [], areas: [], falls: [], piles: [], vaults: [] });
  L.tiles.fill(0); L.block.fill(0); for (let y = 20; y < 40; y++) for (let x = 20; x < 40; x++) L.tiles[y * L.w + x] = 1; Object.assign(G.p, { x: 30.5, y: 30.5, safe: 1e9 }); G.refresh(); G.S.crit = 0; G.S.procs = []; return G;
}
const foe = (G, dx = 1.2, dy = 0, life = 1e6) => { const m = makeMonster('skitter', 10, G.p.x + dx, G.p.y + dy); Object.assign(m, { life, maxLife: life, state: 'chase', wake: true, stun: 99, res: {}, cd: 99, id: 5000 + G.level.mons.length }); G.level.mons.push(m); return m; };
const hit = (G, m, n = 100, o = {}) => { const was = m.life; hurtMonster(G, m, { phys: n }, { src: 'player', ...o }); return was - m.life; };

// ---------- what drops where ----------
test('the fifth tier is only found from Threat Level 2 on, and the sixth only on Threat Level Midnight', () => {
  for (const threat of [1, 2, 3]) for (const rarity of ['normal', 'rare', 'set', 'unique']) { const r = new RNG(threat * 7), got = new Set(); for (let i = 0; i < 9000; i++) { const it = rollItem({ ilvl: 60, threat, rarity, r, cls: 'marine' }), b = BASES[it.base]; got.add(b.tier); const q = it.unique ? UNIQUE[it.unique] : it.piece ? SET_PIECE[it.piece].set : null; assert.ok(turnsUp(b, threat), `${b.name} on ${threat}`); if (q) assert.ok((q.from || 1) <= threat, `${q.name} on ${threat}`); } assert.equal(Math.max(...got), threat + 2, `${rarity} on ${threat}`); }
});
test('each new tier has uniques for every kind of item, sets, and a One of a Kind', () => {
  for (const tier of [4, 5]) { const at = UNIQUES.filter((u) => BASES[u.base].tier === tier), types = new Set(at.map((u) => BASES[u.base].type)); for (const b of Object.values(BASES)) if (b.tier === tier) assert.ok(types.has(b.type), `no unique ${b.name}`); assert.ok(at.some((u) => u.corker)); assert.ok(SETS.filter((s) => s.pieces.some((p) => BASES[p.base].tier === tier)).length >= 2); }
});

// ---------- chips and Protocols ----------
test('every chip asks for more than the last, and the best ones wait until late', () => {
  const l = CHIPS.map((c) => chipLevel(c.id)); for (let i = 1; i < l.length; i++) assert.ok(l[i] >= l[i - 1], CHIPS[i].id); assert.ok(l.at(-1) >= 48 && l.at(-1) <= 55, `${l.at(-1)}`); assert.ok(l[5] <= 10);
});
test('what you had built before asks for no more than it did then, and only the chips already in it do', () => {
  const h = createHero('T', 'marine'); delete h.spread; const it = Object.assign(h.equip.weapon, { sockets: 3, chips: [] }); socketChip(it, makeChip('IRO')); const now = reqLevel(it); modernise(h); const then = reqLevel(it); assert.ok(then < now, `${then} ${now}`); assert.equal(it.was, 1); socketChip(it, makeChip('IRO')); assert.equal(reqLevel(it), now); modernise(h); assert.equal(it.was, 1, 'only once');
});
test('an epic Protocol says what it is and everything it does', () => {
  const epic = PROTOCOLS.filter((p) => p.epic); assert.ok(epic.length >= 10); for (const p of epic) {
    assert.ok(p.chips.includes('OMN') || p.chips.includes('PYR'), p.name); const type = p.types[0], it = Object.assign(rollItem({ ilvl: 60, type, rarity: 'normal', r: new RNG(2), threat: 3, cls: type === 'pick' ? 'miner' : undefined }), { known: true, sockets: p.chips.length, chips: [] });
    let done = null; for (const c of p.chips) done = socketChip(it, makeChip(c)); assert.equal(done?.id, p.id); assert.ok(isEpic(it)); const l = itemLines(it).map((q) => q.t); assert.ok(l.includes('Epic Protocol')); for (const k of powersOf(p)) { assert.ok(KNACKS[k[0]], k[0]); assert.ok(l.includes(fmtKnack(k)), `${p.name}: ${k[0]}`); } assert.ok(reqLevel(it) >= 30, p.name);
  } assert.ok(!PROTOCOLS.filter((p) => !p.epic).some((p) => p.also));
});
test('midnight: every twelfth blow falls many times as hard, and burning never counts', () => {
  const G = hall('closeofbusiness'), m = foe(G), v = G.S.knack.midnight, all = Array.from({ length: K.midnight.every * 2 }, () => hit(G, m)); assert.equal(v, 12); all.forEach((d, i) => near(d, (i + 1) % K.midnight.every ? all[0] : all[0] * v, `blow ${i + 1}`)); for (let i = 0; i < 30; i++) near(hit(G, m, 100, { dot: true }), all[0]);
});
test('the clock: a kill takes time off everything that is recharging, and never below nothing', () => {
  const G = hall('closeofbusiness'); G.p.cds = { burst: 3, slam: 0.1 }; hit(G, foe(G, 1.2, 0, 10)); near(G.p.cds.burst, 3 - G.S.knack.clock); assert.equal(G.p.cds.slam, 0);
});
test('spill: what was left of a blow jumps on to the next one, once', () => {
  const G = hall('standingroom'); assert.equal(G.S.knack.spill, 100); G.S.knack = { spill: 100 }; const a = foe(G, 1.2, 0, 100), b = foe(G, 2.5), c = foe(G, 3.5); hit(G, a, 1100); assert.ok(!alive(a)); run(G, 0.3); assert.ok(b.maxLife - b.life > 700, `${b.maxLife - b.life}`); assert.equal(c.life, c.maxLife);
});
test('shards circle you and cut what comes near, for a friend to see as well', () => {
  const G = hall(); Object.assign(G.hero.equip.chest || (G.hero.equip.chest = rollItem({ ilvl: 1, type: 'chest', rarity: 'normal', r: new RNG(1) })), { protocol: 'fireexit', known: true }); G.refresh(); assert.equal(G.S.knack.orbit, 5); const a = foe(G, SHARD.r), b = foe(G, 7); run(G, 1.5); assert.ok(a.life < a.maxLife); assert.equal(b.life, b.maxLife); assert.equal(G.p.shards, 5);
});

// ---------- the Asset Register ----------
test('the register lists everything with a name once, and counts to exactly 100', () => {
  const ids = Object.values(PARTS).flatMap((q) => q.all.map((id) => `${q.key}:${id}`)); assert.equal(new Set(ids).size, ids.length); assert.equal(ids.length, UNIQUES.length + Object.keys(SET_PIECE).length + PROTOCOLS.length);
  const g = {}; assert.deepEqual(counts(g).total, { n: 0, all: ids.length, pct: 0 }); const todo = Object.entries(PARTS).flatMap(([part, q]) => q.all.map((id) => [part, id])); todo.forEach(([part, id], i) => { assert.ok(enter(g, part, id)); assert.ok(!enter(g, part, id), 'only once'); const { pct } = counts(g).total; assert.ok(pct >= 1 && (pct < 100 || i === todo.length - 1), `${i} ${pct}`); });
  for (const q of Object.values(counts(g))) assert.equal(q.pct, 100); assert.equal(titleAt(100), TITLES.at(-1)[1]); assert.equal(titleAt(99), TITLES.at(-2)[1]);
});
test('nothing counts before it is scanned, and a Protocol counts once it is built', () => {
  const it = makeUnique(UNIQUES[0].id); assert.equal(partOf(it), null); assert.deepEqual(partOf(known(it)), [UNIQUES[0].corker ? 'corker' : 'unique', UNIQUES[0].id]); const top = UNIQUES.find((u) => u.corker); assert.deepEqual(partOf(known(makeUnique(top.id))), ['corker', top.id]);
  const g = {}; assert.equal(enterAll(g, [it, it, piece(SETS[0].pieces[0].id), { known: true, protocol: PROTOCOLS[0].id }, makeChip('VEX'), null]), 3); assert.ok(entered(g, 'set', SETS[0].pieces[0].id) && entered(g, 'proto', PROTOCOLS[0].id)); assert.ok(!enter(g, 'unique', 'nonsense'));
});
test('a damaged or meddled register is put right, and two of them become one', () => {
  for (const seen of [null, 5, 'x', [], { u: 'x', s: 7, p: null }, { u: ['__proto__', 'constructor', 'toString', 4, {}] }]) { const g = { seen }; cleanSeen(g); assert.equal(g.seen, undefined, JSON.stringify(seen)); assert.equal(counts(g).total.n, 0); }
  const [a, b, c] = PARTS.unique.all, g = { seen: { u: [a, a, 'gone'], x: [1] } }; cleanSeen(g); assert.deepEqual(g.seen, { u: [a] }); mergeSeen(g, { seen: { u: [b, a, 'gone'], p: [PROTOCOLS[0].id] } }); assert.deepEqual(g.seen, { u: [a, b], p: [PROTOCOLS[0].id] }); mergeSeen(g, {}); assert.ok(!g.seen.u.includes(c));
});

// ---------- the pieces of a set ----------
test('a set piece says where the others are: on you, in your bag, in which tab', () => {
  const s = SETS.find((q) => q.pieces.length >= 4), h = createHero('T', 'marine'), g = stashFor(h); g.items = []; g.more = [{ w: 10, h: 10, items: [], name: 'Spares' }]; const [a, b, c, d] = s.pieces.map((p) => p.id), here = [a, b, c].map(piece), slot = BASES[here[0].base].slot;
  h.equip[slot] = here[0]; assert.equal(kin(piecesOf(h), here[0]), '', 'alone'); assert.equal(joins(h, here[0]), ''); assert.ok(autoPlace(h.inv, here[1])); assert.ok(autoPlace(tabsOf(h)[1], here[2])); const all = piecesOf(h); for (const it of here) assert.equal(kin(all, it), `3/${s.pieces.length}`); const at = placesOf(h, s.id); assert.equal(at[a].at, 'worn'); assert.ok(at[a].on); assert.equal(at[b].at, 'in your bag'); assert.match(at[c].at, /Spares/); assert.equal(at[d], undefined);
  const l = itemLines(here[1], { places: (id) => placesOf(h, id), setPieces: () => [a] }), line = (id) => l.find((q) => q.t.startsWith(SET_PIECE[id].name) && q !== l[0]); assert.ok(l.some((q) => q.t === `${SET[s.id].name}: you have 3 of ${s.pieces.length}`)); assert.equal(line(d).t, SET_PIECE[d].name); assert.equal(line(d).c, 'off'); assert.match(line(c).t, /Spares/); assert.equal(line(c).c, 'kin'); assert.match(joins(h, here[1]), new RegExp(`3 of ${s.pieces.length}.*worn and in the Spares tab`));
  const two = makeSetPiece(b); autoPlace(h.inv, two); assert.equal(kin(piecesOf(h), two), '', 'not before it is scanned'); known(two); assert.equal(kin(piecesOf(h), two), `3/${s.pieces.length}`, 'a second one of the same counts once'); g.more = []; g.items = [];
});
test('the same lines without knowing where anything is, for a friend or in a shop', () => { const s = SETS[0], l = itemLines(piece(s.pieces[0].id), { setPieces: () => [] }).map((q) => q.t); assert.ok(l.includes(s.name)); for (const p of s.pieces) assert.ok(l.includes(p.name)); });

// ---------- the kill count ----------
test('each pace needs more kills than the last, and the speed stops growing while the count goes on', () => {
  for (let i = 1; i < PACES.length; i++) { assert.ok(PACES[i].at > PACES[i - 1].at); assert.ok(PACES[i].move >= PACES[i - 1].move); } assert.equal(paceOf(PACES[0].at - 1), -1); assert.equal(paceOf(1e6), PACES.length - 1); const top = PACES.findIndex((q) => q.move === PACES.at(-1).move); assert.ok(PACES.length - top >= 4, 'names beyond the top speed');
});
test('kills in a row make you faster, and it ends when nothing has died for a while', () => {
  const G = hall(), bare = pace(G); for (let i = 0; i < 4; i++) counted(G); assert.equal(hurry(G), 0); counted(G); assert.equal(hurry(G), PACES[0].move); assert.ok(pace(G) > bare * 1.03); for (let i = 0; i < 400; i++) counted(G); assert.equal(G.spree.n, 405); assert.equal(hurry(G), PACES.at(-1).move); near(pace(G) / bare, 1 + PACES.at(-1).move / 100 / (1 + (G.S.move || 0) / 100));
  run(G, SPREE.wait - 0.5); assert.equal(G.spree.n, 405); run(G, 1); assert.equal(G.spree.n, 0); assert.equal(hurry(G), 0); assert.equal(G.hero.spree, 405); assert.ok(G.ui.log.said.some((t) => t.startsWith('405 kills in a row')));
});
test('it waits for you in town, on the way down and through a long fight with a boss, and not when you die', () => {
  const G = hall(); for (let i = 0; i < 30; i++) counted(G); G.enter(0); assert.equal(hurry(G), 0, 'nobody runs in town'); run(G, 20); assert.equal(G.spree.n, 30); G.enter(3); G.level.mons = []; G.level.born = []; run(G, SPREE.rest - 1); assert.equal(G.spree.n, 30); G.lastHit = { m: { life: 5, def: { boss: true } } }; for (let t = 0; t < 30; t += 0.1) tickSpree(G, 0.1); assert.equal(G.spree.n, 30); G.lastHit = null; G.p.dead = true; tickSpree(G, 0.1); assert.equal(G.spree.n, 0);
});
test('a real kill counts', () => { const G = hall(); hit(G, foe(G, 1.2, 0, 10)); assert.equal(G.spree.n, 1); });
