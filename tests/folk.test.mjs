// The five people walled into the mine: where they wait, how they get home, what they offer and what the town says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero, computeStats } from '../src/game/hero.js';
import { cleanFolk, sought, speak, news, person } from '../src/game/folk.js';
import { rollItem, canReroll, reroll, rerollPrice, canDrill, drill, drillPrice, itemPrice, sellPrice, makeChip, socketChip } from '../src/game/items.js';
import { findPath, isFree } from '../src/game/path.js';
import { hurtPlayer } from '../src/game/combat.js';
import { makeMonster } from '../src/game/monsters.js';
import { buildTown, FLOORS } from '../src/game/mapgen.js';
import { FOLK, MEALS, SEARCH, due, knownFolk } from '../src/data/folk.js';
import { TALK } from '../src/data/talk.js';
import { SCENERY } from '../src/data/scenery.js';
import { RNG, dist } from '../src/core/util.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const stub = () => { const log = { said: [] }; return { log, banner: (a, b) => log.said.push(`${a}: ${b}`), message: (t) => log.said.push(t), rumble() {}, changed() {}, openPanel: (id) => { log.panel = id; }, save(h) { log.hero = JSON.parse(JSON.stringify(h)); }, died() {}, revived() {} }; };
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s) => { for (let t = 0; t < s; t += 1 / 30) for (const G of all) G.update(1 / 30, idle(G)); };
const start = (more = {}) => new Game(Object.assign(createHero('T', 'marine'), more), stub()), ids = Object.keys(FOLK), calm = (G) => { for (const m of G.level.mons) m.life = 0; G.level.mons = []; };
const lost = (G) => G.level.objs.find((o) => o.lost), wall = (G) => G.level.objs.find((o) => o.knock && o.type === 'crack');
const free = (G) => { G.enter(FOLK[sought(G.hero, G.run.seed)[0]].floor); calm(G); const o = lost(G); G.interact(o); return o.npc; };

test('two people can be found each shift, the next two only once a new shift starts, and nobody is offered twice', () => {
  assert.equal(ids.length, 5); assert.deepEqual(ids.map((k) => FOLK[k].floor).sort(), [1, 2, 3, 4, 6]); assert.deepEqual(due([]), ids.slice(0, SEARCH)); assert.deepEqual(due(ids), []);
  const G = start(); for (let f = 1; f <= FLOORS; f++) { G.enter(f); assert.equal(Boolean(lost(G)), f <= 2, `floor ${f}`); }
  assert.equal(free(G), 'wick'); G.levels = { 0: G.levels[0] }; for (let f = 1; f <= FLOORS; f++) { G.enter(f); assert.equal(lost(G)?.npc, f === 2 ? 'brannigan' : undefined); }
  assert.equal(free(G), 'brannigan'); assert.deepEqual(sought(G.hero, G.run.seed), []); G.newShift(); assert.deepEqual(sought(G.hero, G.run.seed), ['pom', 'quill']); free(G); free(G); G.newShift(); assert.deepEqual(sought(G.hero, G.run.seed), ['tolliver']); free(G); G.newShift(); assert.deepEqual(sought(G.hero, G.run.seed), []); assert.deepEqual(G.hero.folk, ids);
  for (let f = 1; f <= FLOORS; f++) { G.enter(f); assert.ok(!lost(G) && !wall(G)); }
});

test('they are walled in, their guards are outside asleep, and breaking the wall opens the way', () => {
  for (let i = 0; i < 12; i++) {
    const G = start(); G.enter(1 + (i % 2)); const L = G.level, o = lost(G), c = wall(G), v = L.vaults.find((q) => q.who); assert.ok(o && c && v); assert.ok(o.x > v.x && o.x < v.x + v.w && o.y > v.y && o.y < v.y + v.h);
    assert.ok(!L.mons.some((m) => m.vault === v)); const near = L.mons.filter((m) => dist(m, c) < 5); assert.ok(near.length >= 2 || dist(G.p, c) < 17, `${near.length} guards`); /* they make way if the wall is in sight of the lift */ for (const m of near) assert.ok(isFree(L, m.x, m.y, Math.min(m.r, 0.42) - 0.01));
    L.block[(o.y | 0) * L.w + (o.x | 0)] = 0; assert.equal(findPath(L, L.start.x, L.start.y, o.x, o.y), null); for (let k = 0; k < SCENERY.crack[0]; k++) G.dent(c, 1); assert.ok(findPath(L, L.start.x, L.start.y, o.x, o.y)); assert.equal(wall(G), undefined);
    assert.equal(new Set(L.objs.map((q) => q.i)).size, L.objs.length, 'every object has its own number');
  }
});

test('knocking is told on arrival, shows near the wall, and becomes a shout when it is down', () => {
  const G = start(); G.enter(1); assert.ok(G.ui.log.said.some((s) => /knocking/.test(s))); calm(G); const c = wall(G), o = lost(G); const heard = (s) => { const seen = new Set(); for (let t = 0; t < s; t += 1 / 30) { G.update(1 / 30, idle(G)); for (const f of G.floats) seen.add(f.text); } return [...seen]; };
  Object.assign(G.p, { x: c.x, y: c.y }); G.knockT = 0; assert.ok(heard(1).includes('knock knock')); Object.assign(G.p, { x: 1, y: 1 }); if (dist(G.p, c) > 14) { G.floats = []; G.knockT = 0; assert.deepEqual(heard(1), []); }
  for (let k = 0; k < SCENERY.crack[0]; k++) G.dent(c, 1); Object.assign(G.p, { x: c.x, y: c.y }); G.floats = []; G.knockT = 0; assert.ok(heard(1).includes('Over here!')); G.interact(o); G.floats = []; G.knockT = 0; assert.deepEqual(heard(1), []);
});

test('a rescue moves them and their stall into town, for good', () => {
  const G = start(); assert.ok(!G.level.objs.some((o) => FOLK[o.npc])); for (let i = 0; i < 2; i++) free(G); G.newShift(); for (let i = 0; i < 2; i++) free(G); G.newShift(); free(G); assert.ok(G.ui.log.said.some((s) => /Wick Is Safe/.test(s)));
  G.enter(0); const L = G.level, here = ids.map((k) => L.objs.filter((o) => o.npc === k)); for (const [i, l] of here.entries()) { assert.equal(l.length, 1); const [type, x, y] = FOLK[ids[i]].stall, s = L.objs.find((o) => o.type === type); assert.ok(s); assert.equal(L.block[y * L.w + x], 1); assert.ok(findPath(L, L.start.x, L.start.y, l[0].x + 0.9, l[0].y + 0.9) || findPath(L, L.start.x, L.start.y, l[0].x - 1, l[0].y + 0.5) || findPath(L, L.start.x, L.start.y, l[0].x, l[0].y + 1), `${ids[i]} can be reached`); G.interact(l[0]); assert.equal(G.ui.log.panel, ids[i]); }
  const n = L.objs.length; G.gates(); G.gates(); assert.equal(L.objs.length, n); const again = new Game(JSON.parse(JSON.stringify(G.ui.log.hero)), stub()); assert.equal(again.level.objs.filter((o) => FOLK[o.npc]).length, 5);
  const town = buildTown(); for (const k of ids) { const { x, y, stall: [, sx, sy] } = FOLK[k]; for (const [a, b] of [[x, y], [sx, sy]]) { assert.equal(town.tiles[b * town.w + a], 1, `${k} stands on open ground`); assert.equal(town.block[b * town.w + a], 0, `${k} has nothing in the way`); } }
});

test('nobody is left standing inside a stall that appears around them', () => {
  const G = start(), { x, y } = FOLK.wick; Object.assign(G.p, { x: x + 0.5, y: y + 0.5 }); G.saved('wick'); assert.ok(isFree(G.level, G.p.x, G.p.y, 0.3)); assert.ok(dist(G.p, { x: x + 0.5, y: y + 0.5 }) < 2.5);
});

test('a meal lasts until you die or the shift ends, and only one at a time', () => {
  const G = start(), base = G.S.maxLife; G.hero.meal = { id: 'stew', seed: G.run.seed }; G.refresh(); assert.ok(Math.abs(G.S.maxLife - base * 1.15) <= 1); G.hero.meal = { id: 'pie', seed: G.run.seed }; G.refresh(); assert.equal(G.S.maxLife, base); assert.equal(G.S.mf, 40);
  G.newShift(); G.refresh(); assert.ok(!G.S.mf); G.hero.meal = { id: 'pie', seed: G.run.seed }; G.enter(1); G.p.safe = 0; hurtPlayer(G, { phys: 1e7 }, makeMonster('miner', 3, 5, 5)); assert.equal(G.hero.meal, null); G.respawn(); assert.ok(!G.S.mf);
  for (const k in MEALS) for (const s in MEALS[k].stats) assert.ok(computeStats(createHero('T', 'psion'), [MEALS[k].stats])[s] !== undefined);
});

test('Quill keeps the item and rolls its stats again; Brannigan adds sockets up to the limit; neither can be farmed for credits', () => {
  const r = new RNG(5); let changed = 0;
  for (let i = 0; i < 400; i++) {
    const rarity = i % 2 ? 'rare' : 'magic', it = rollItem({ ilvl: 1 + (i % 30), rarity, r }); assert.equal(canReroll(it), false, 'unscanned'); it.known = true; const was = JSON.parse(JSON.stringify(it)), price = sellPrice(it); reroll(it, r); if (JSON.stringify(it.stats) !== JSON.stringify(was.stats)) changed++;
    for (const k of ['uid', 'base', 'ilvl', 'rarity', 'sockets']) assert.deepEqual(it[k], was[k]); assert.ok(Object.keys(it.stats).length && it.name && it.known); assert.ok(sellPrice(it) - price < rerollPrice(it));
    if (canDrill(it)) { const p = drillPrice(it), s = sellPrice(it); drill(it); assert.equal(it.sockets, 1); assert.equal(canDrill(it), false); assert.ok(sellPrice(it) - s < p); }
  }
  assert.ok(changed > 390); for (const q of ['unique', 'set']) { const it = rollItem({ ilvl: 30, rarity: q, r }); it.known = true; assert.equal(canReroll(it), false); }
  for (let i = 0; i < 300; i++) { const it = rollItem({ ilvl: 1 + (i % 30), rarity: 'normal', r }); it.known = true; let n = 0; while (canDrill(it) && n < 9) { const p = drillPrice(it), s = sellPrice(it); drill(it); assert.ok(sellPrice(it) - s < p, 'selling a drilled item loses credits'); n++; } assert.ok(it.sockets <= 4 && n < 9); assert.ok(itemPrice(it) > 0); }
  const it = rollItem({ ilvl: 20, type: 'chest', rarity: 'normal', r }); it.known = true; while (canDrill(it)) drill(it); socketChip(it, makeChip('KEL')); assert.equal(canReroll(it), false); assert.equal(canDrill(makeChip('KEL')), false); assert.equal(canReroll(null), false);
});

test('the town talks about the latest thing you did, once each, then tells its story one part a shift', () => {
  const h = createHero('Rook', 'marine'), r = new RNG(3); cleanFolk(h); news(h, 'cutter'); news(h, 'hired', 'Rustjaw', 3); assert.ok(speak(h, 'quartermaster', 1, r).includes('Rustjaw')); assert.ok(!speak(h, 'quartermaster', 1, r).includes('Rustjaw')); assert.ok(speak(h, 'broker', 1, r).includes('Rustjaw'));
  const told = []; for (let shift = 1; shift < 8; shift++) for (let i = 0; i < 3; i++) { const s = speak(h, 'archivist', shift, r); if (TALK.archivist.story.some((t) => t.slice(0, 20) === s.slice(0, 20))) told.push(shift); } assert.deepEqual(told, [1, 2, 3], 'one part a shift');
  news(h, 'saved', 'Wick'); assert.ok(!speak(h, 'wick', 99, r).includes('Wick!')); assert.ok(speak(h, 'medic', 1, r).includes('Wick'));
});

/** Somebody who has seen the office, but not the Board, and somebody who has seen the seam, but not the Contractor. */
const visitor = (floor = 9) => { const h = createHero('C', 'engineer'); h.run.lifts.push(floor); return h; };
test('every line can be filled in, in any state, and stays short enough to read', () => {
  const kinds = ['died', 'hired', 'fired', 'boss', 'officer', 'board', 'cutter', 'angler', 'double', 'skully', 'mole', 'contractor', 'stoker', 'regulator', 'job', 'saved', 'gem', 'proto', 'over', 'daily'], r = new RNG(1);
  for (const who in TALK) {
    const T = TALK[who], all = [...T.any, ...(T.story || []), ...(T.when || []).map((w) => w[1]), ...Object.values(T.own || {}).flat(), ...kinds.flatMap((k) => T[k] || [])]; for (const k in T) assert.ok(['any', 'story', 'when', 'own', ...kinds].includes(k), `${who}.${k}`); for (const s of all) { assert.ok(s.length < 190, s); assert.ok(s.startsWith('“'), s); }
    for (const [ok, line] of T.when || []) for (const h of [createHero('A', 'psion'), { ...createHero('B', 'marine'), deaths: 30, level: 20, folk: ids, star: { name: 'Bitey' }, credits: 9000, tierUnlocked: 3 }, visitor(), visitor(13), visitor(17)]) { h.folk ||= []; if (!ok(h)) continue; const seen = new Set(); for (let i = 0; i < 300; i++) seen.add(speak(h, who, 1, r)); for (const s of seen) assert.ok(!/[{}]|undefined|false/.test(s), `${who}: ${s}`); assert.ok(line); }
    for (const k of kinds) { const h = createHero('A', 'psion'); cleanFolk(h); news(h, k, 'Something', 2); for (let i = 0; i < 6; i++) { h.heard = {}; assert.ok(!/[{}]|undefined|false/.test(speak(h, who, 1, r))); } }
  }
  for (const k of ids) assert.ok(TALK[k].story.length === 3 && FOLK[k].hail && FOLK[k].opens);
});

test('what you do reaches the town', () => {
  const G = start(), kinds = () => G.hero.news.map((e) => e.k); G.enter(1); G.p.safe = 0; hurtPlayer(G, { phys: 1e7 }, makeMonster('miner', 3, 5, 5)); assert.deepEqual(kinds(), ['hired']); G.respawn(); G.enter(1); G.p.safe = 0; hurtPlayer(G, { phys: 1e7 }, null); assert.deepEqual(kinds(), ['hired', 'died']); G.respawn();
  G.enter(4); G.bossDown('foreman'); assert.equal(kinds().at(-1), 'boss'); G.saved('wick'); assert.equal(kinds().at(-1), 'saved'); for (let i = 0; i < 20; i++) news(G.hero, 'job', 'x'.repeat(200)); assert.equal(G.hero.news.length, 8); assert.equal(G.hero.news.at(-1).name.length, 60);
});

test('older characters and doctored saves are put right', () => {
  const h = createHero('T', 'marine'); new Game(h, stub()); assert.deepEqual([h.folk, h.news, h.meal, h.survey], [[], [], null, 0]);
  const bad = Object.assign(createHero('T', 'marine'), { folk: ['wick', 'wick', '__proto__', 7], news: [null, { k: 'died', n: '3', name: { a: 1 }, floor: -4 }, 'x'], heard: { medic: 'x', evil: 4 }, told: { archivist: 5 }, search: { seed: 'a', who: 'pom' }, meal: { id: 'constructor', seed: 1 }, survey: '<b>' }); const G = new Game(bad, stub());
  assert.deepEqual(bad.folk, ['wick']); assert.equal(bad.news.length, 1); assert.equal(bad.meal, null); assert.equal(bad.survey, 0); assert.deepEqual(Object.keys(bad.heard), ['medic']); assert.deepEqual(knownFolk('wick'), []); for (const who in TALK) assert.equal(typeof speak(bad, who, 1), 'string'); G.enter(2); assert.ok(lost(G));
});

test('in co-op a rescue counts for everyone, wherever they are, and has to be made by someone standing there', () => {
  const host = start(), h = new Host(host); host.party = h; const guest = createHero('G', 'psion'), [a, b] = pair(); h.knock(a); b.send([['hi', K.VERSION, K.packLook(guest)]]); host.update(1 / 30, idle(host));
  const w = b.drain().find((m) => m[0] === 'welcome')[1], G2 = new Game(guest, stub(), (g) => new Guest(g, b, w)), all = [host, G2]; run(all, 0.5); G2.enter(1); run(all, 1); assert.equal(G2.level.floor, 1); const o = lost(G2); assert.equal(o.npc, 'wick'); assert.equal(o.name, 'Wick'); assert.ok(wall(G2), 'the guest hears the same wall');
  G2.p.life = G2.S.maxLife = 1e9; G2.party.tell('saved', 'wick'); run(all, 0.5); assert.deepEqual(host.hero.folk, [], 'too far away'); for (const L of [host.levels[1], G2.level]) { L.mons = []; } Object.assign(G2.p, { x: o.x + 0.8, y: o.y }); run(all, 0.4); G2.interact(o); run(all, 0.5);
  assert.deepEqual(host.hero.folk, ['wick']); assert.deepEqual(guest.folk, ['wick']); assert.ok(host.level.objs.some((q) => q.npc === 'wick'), 'and stands in the host’s town at once'); assert.ok(!host.levels[1].objs.some((q) => q.lost));
});

test('a guest who still has people to find brings the search with them', () => {
  const host = start({ folk: ids }), h = new Host(host); host.party = h; const guest = createHero('G', 'psion'); guest.search = { seed: 1, who: ['wick', 'brannigan'] }; const [a, b] = pair(); h.knock(a); b.send([['hi', K.VERSION, K.packLook(guest)]]); host.update(1 / 30, idle(host));
  host.enter(1); assert.equal(lost(host)?.npc, 'wick'); const d = JSON.parse(JSON.stringify(K.packFloor(host.level, false))), L = K.unpackFloor(d); assert.deepEqual(L.objs.filter((q) => q.lost).map((q) => q.npc), ['wick']); d.objs.push({ i: 999, type: 'npc', npc: 'constructor', x: 5, y: 5 }); assert.equal(K.unpackFloor(d).objs.filter((q) => q.type === 'npc').length, 1); assert.equal(person('wick', 1, 1).name, 'Wick');
});
