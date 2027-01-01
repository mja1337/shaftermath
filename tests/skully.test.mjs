// Skully: his hidden office on one of floors 9 to 11, out-of-date procedures, mandatory training, and falling to bits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { hurtMonster, alive } from '../src/game/combat.js';
import { generateFloor, lair } from '../src/game/mapgen.js';
import { findPath, isFree, hasLOS } from '../src/game/path.js';
import { brittle, trainLine, outdated } from '../src/game/skully.js';
import { goalLine } from '../src/game/goals.js';
import { SKULLY, SAYS, lairOf } from '../src/data/skully.js';
import { TALK } from '../src/data/talk.js';
import { dailyShift } from '../src/data/daily.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const stub = () => { const said = []; return { said, banner: (a, b) => said.push(`${a}: ${b}`), message: (t) => said.push(t), rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {}, hostGone() {} }; };
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s, each) => { for (let t = 0; t < s; t += 1 / 30) { for (const G of [all].flat()) G.update(1 / 30, idle(G)); each?.(); } };
/** A shift that has him on this floor, with room for his office. */
const seedFor = (floor) => { for (let s = 1; ; s++) if (lairOf({ seed: s }) === floor && lair(generateFloor(floor, s), s)) return s; };
const start = (floor = 10, cls = 'marine') => { const h = Object.assign(createHero('T', cls), { level: 26 }); h.skills = { burst: 1, grenade: 3, rail: 1, slam: 1, stims: 1 }; h.slots = ['attack', 'burst', 'grenade', 'rail', 'slam', 'stims']; h.run.seed = seedFor(floor); h.run.lifts.push(5, 9); return new Game(h, stub()); };
const boss = (G) => G.level.mons.find((m) => m.key === 'skully');
const room = (G) => G.level.vaults.find((v) => v.lair), door = (G) => { const { x, y } = room(G).door; return G.level.objs.find((o) => o.type === 'crack' && (o.x | 0) === x && (o.y | 0) === y); };
/** In his office with him, and nobody else anywhere. */
const meet = (floor = 10) => { const G = start(floor); G.enter(floor); const m = boss(G), L = G.level; L.mons = [m]; L.traps = []; L.clock = 1; G.clearProp(door(G)); Object.assign(G.p, { x: m.x + 1.4, y: m.y, safe: 0 }); G.S.maxLife = G.p.life = 1e5; m.wake = true; G.update(1 / 30, idle(G)); Object.assign(m, { state: 'chase', special: 1e9, cd: 1e9, life: 1e6, maxLife: 1e6 }); return { G, L, m }; };

test('every shift he is on exactly one of floors 9 to 11, and nearly always has room for his office', () => {
  const on = {}; let none = 0; for (let s = 1; s <= 50; s++) {
    const seed = (s * 2654435761) >>> 0, f = lairOf({ seed }); assert.ok(SKULLY.floors.includes(f)); on[f] = (on[f] || 0) + 1; const L = generateFloor(f, seed), tiles = [...L.tiles], solid = [...L.block], v = lair(L, seed); if (!v) { none++; continue; }
    const i = v.door.y * L.w + v.door.x; assert.ok(!L.tiles[i], 'walled up'); assert.ok(!findPath(L, L.start.x, L.start.y, v.cx + 0.5, v.cy + 0.5)); for (let k = 0; k < tiles.length; k++) { if (tiles[k]) assert.ok(L.tiles[k]); if (solid[k]) assert.ok(L.block[k], 'nothing that was there has moved'); }
    L.tiles[i] = 1; L.block[i] = 0; assert.ok(findPath(L, L.start.x, L.start.y, v.cx + 0.5, v.cy + 0.5), 'and open once the wall is down'); assert.ok(v.w * v.h >= 36); const again = generateFloor(f, seed); assert.deepEqual(lair(again, seed), { ...v }); assert.deepEqual(again.objs.map((o) => [o.type, o.x, o.y]), L.objs.map((o) => [o.type, o.x, o.y]), 'the same every time');
  }
  assert.ok(none < 6, `${none} without`); assert.equal(Object.keys(on).length, 3); assert.equal(lairOf({ seed: 5, daily: true }), 0); assert.equal(lairOf({ seed: 5, over: true }), 0); assert.ok(dailyShift);
});
test('he is alone in there, asleep, and you hear him stamping through the wall', () => {
  for (const floor of SKULLY.floors) { const G = start(floor); G.enter(floor); const all = G.level.mons.filter((m) => m.key === 'skully'); assert.equal(all.length, 1); assert.deepEqual(G.level.mons.filter((m) => m.vault === room(G)), all); assert.equal(all[0].state, 'sleep'); for (const f of [9, 10, 11]) if (f !== floor) { G.enter(f); assert.ok(!boss(G), `not on ${f}`); } }
  const G = start(); G.enter(10); const c = door(G); G.level.mons = [boss(G)]; const heard = () => G.floats.some((f) => /stamp|overdue|out of date|signed/.test(f.text || '')); G.p.x = c.x + 40; G.floats = []; run(G, 4); assert.ok(!heard(), 'not from far off'); Object.assign(G.p, { x: c.x + 3, y: c.y, safe: 1e9 }); let any = false; run(G, 4, () => { any ||= heard(); }); assert.ok(any);
});
test('out of date: one of your skills is withdrawn, never Attack, and two near the end', () => {
  const { G, m } = meet(); G.p.cds = {}; m.turn = -1; m.special = 0; run(G, 0.1); const off = () => Object.keys(G.p.cds).filter((k) => G.p.cds[k] > 1); assert.equal(off().length, 1); assert.ok(!off().includes('attack')); assert.ok(G.p.cds[off()[0]] > SKULLY.sop.time - 0.3); assert.ok(G.ui.said.some((s) => /procedure out of date/.test(s)));
  m.special = 1e9; run(G, SKULLY.sop.time); assert.equal(off().length, 0, 'and comes back'); m.phase = 2; m.turn = -1; m.special = 0; run(G, 0.1); assert.equal(off().length, 2); G.p.cds = {}; G.S.ready = 1; outdated(G, 2, m); assert.equal(off().length, 0, 'nothing is withdrawn on a Skipped Break');
});
test('training: outside the circle it costs a share of your life, inside it costs nothing and he is at a loss', () => {
  const go = (obey) => { const { G, m, L } = meet(); m.turn = 0; m.special = 0; run(G, 0.1); assert.ok(L.train, 'a circle'); assert.match(goalLine(G), /Mandatory training: Get into the green circle|Stay where you are/); const T = L.train; assert.ok(Math.hypot(T.x - G.p.x, T.y - G.p.y) < 5); if (obey) Object.assign(G.p, { x: T.x, y: T.y }); else Object.assign(G.p, { x: m.x, y: m.y - 0.1 }); const was = G.p.life, out = Math.hypot(G.p.x - T.x, G.p.y - T.y) > T.r + 0.5; run(G, SKULLY.train.time + 0.3); return { G, m, L, lost: (was - G.p.life) / G.S.maxLife, out }; };
  const good = go(true); assert.equal(good.lost, 0); assert.equal(good.m.state, 'sulk'); assert.ok(brittle(good.m) > 1); assert.equal(good.L.train, null); run(good.G, SKULLY.sulk.time + 0.2); assert.notEqual(good.m.state, 'sulk'); let bad; do bad = go(false); while (!bad.out); assert.ok(bad.lost > 0.15 && bad.lost <= SKULLY.train.hurt + 0.01, `${bad.lost}`); assert.notEqual(bad.m.state, 'sulk'); assert.equal(trainLine(bad.G), null);
});
test('in triplicate: three sheaves, and nothing keeps coming once he is dead', () => {
  const { G, m, L } = meet(); G.p.x = m.x + 2.5; G.p.safe = 1e9; m.turn = 1; m.special = 0; let most = 0, n = 0, had = new Set(); run(G, 2.2, () => { for (const b of L.projs) if (!had.has(b)) { had.add(b); n++; } most = Math.max(most, L.projs.length); }); assert.equal(n, SKULLY.forms.sheaves * SKULLY.forms.sheets); assert.ok(most);
});
test('he falls to bits at two thirds and one third, hardly feels it, and never twice for the same third', () => {
  const { G, m } = meet(); m.life = m.maxLife * 0.6; run(G, 0.05); assert.equal(m.state, 'heap'); const was = m.life, hit = () => { const a = m.life; hurtMonster(G, m, { phys: 100 }, { src: 'env' }); return a - m.life; }, soft = hit(); run(G, SKULLY.heap.time + 0.2); assert.notEqual(m.state, 'heap'); assert.ok(soft < hit() * 0.3); assert.ok(was >= m.life); m.life = m.maxLife * 0.5; run(G, 0.2); assert.notEqual(m.state, 'heap'); m.life = m.maxLife * 0.2; run(G, 0.05); assert.equal(m.state, 'heap'); assert.equal(m.phase, 2);
});
test('dead, he leaves a skill point, something worth having, and everybody in town has a word about it', () => {
  const { G, m, L } = meet(), n = G.hero.skillPoints; L.items = []; hurtMonster(G, m, { phys: 1e12 }, { src: 'player' }); assert.ok(!alive(m)); assert.equal(G.hero.skillPoints, n + 1); assert.ok(L.items.some((g) => g.kind === 'item')); assert.equal(G.hero.news.at(-1).k, 'skully'); assert.ok(G.ui.said.some((s) => s.includes(SAYS.dead))); for (const who in TALK) assert.ok(TALK[who].skully?.length, who); assert.ok(L.objs.some((o) => o.type === 'chest' && o.rich));
});
const join = (H) => { const hero = Object.assign(createHero('Friend', 'psion'), { level: 26 }); hero.skills = { shard: 1, nova: 2, blink: 1 }; hero.slots = ['attack', 'shard', 'nova', 'blink', null, null]; const [a, b] = pair(); H.party = new Host(H); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, idle(H)); const w = b.drain().find((q) => q[0] === 'welcome'), G = new Game(hero, stub(), (g) => new Guest(g, b, w[1])); run([H, G], 0.3); G.run.lifts.push(5, 9); return G; };
test('co-op: each sees to their own training and procedures, with the host there or not', () => {
  for (const there of [true, false]) {
    const H = start(), G = join(H); G.enter(10); if (there) H.enter(10); run([H, G], 0.6); const L = H.levels[10], m = L.mons.find((q) => q.key === 'skully'), at = there ? [H, G] : [G]; L.mons = [m]; G.level.mons = G.level.mons.filter((q) => q.key === 'skully'); L.traps = []; G.level.traps = []; const o = L.objs.find((q) => q.type === 'crack' && Math.hypot(q.x - room({ level: L }).door.x - 0.5, q.y - room({ level: L }).door.y - 0.5) < 0.1);
    G.live(true); G.clearProp(G.level.objs.find((q) => q.i === o.i)); G.wire?.('broke', o.i); G.live(false); if (there && L.objs.includes(o)) H.clearProp(o); run([H, G], 0.3); for (const X of at) { Object.assign(X.p, { x: m.x + (X === G ? 1.4 : -1.4), y: m.y, safe: 0 }); X.S.maxLife = X.p.life = 1e5; X.p.cds = {}; } run([H, G], 0.4); Object.assign(m, { state: 'chase', wake: true, life: 1e6, maxLife: 1e6, cd: 1e9, special: 0, turn: -1 }); run([H, G], 0.5);
    for (const X of at) assert.equal(Object.keys(X.p.cds).filter((k) => X.p.cds[k] > 1).length, 1, `one each, host ${there ? 'there' : 'away'}`);
    m.special = 0; m.turn = 0; run([H, G], 0.4); assert.equal(m.state, 'call'); const T = G.level.train; assert.ok(T, 'a friend sees the circle'); assert.equal(T.m?.key, 'skully'); Object.assign(G.p, { x: T.x, y: T.y }); const was = G.p.life; if (there) { const at = [...Array(900).keys()].map((i) => ({ x: m.x - 7.5 + (i % 30) / 2, y: m.y - 7.5 + Math.floor(i / 30) / 2 })).find((q) => isFree(L, q.x, q.y, 0.32) && hasLOS(L, m.x, m.y, q.x, q.y) && Math.hypot(q.x - T.x, q.y - T.y) > T.r + 0.8); Object.assign(H.p, at); } const hs = H.p.life; m.cd = 1e9;
    let sulked = false; run([H, G], SKULLY.train.time + 0.8, () => { m.special = m.cd = 1e9; sulked ||= m.state === 'sulk'; }); assert.equal(G.p.life, was, 'certified'); assert.ok(!G.level.train); assert.ok(!L.train, 'and it ends for the host too'); if (there) { assert.ok(H.p.life < hs, 'the host was not in it'); assert.ok(!sulked); } else assert.ok(sulked);
    m.life = m.maxLife * 0.5; run([H, G], 0.4); assert.equal(G.level.mons.find((q) => q.key === 'skully').state, 'heap', 'and a heap is a heap on every screen');
  }
});
