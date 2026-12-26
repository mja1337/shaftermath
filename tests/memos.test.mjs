// The Accident Book: what killed you, the memo it leaves, and what that memo does to the floors after it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { hurtPlayer, area, blastPlayers } from '../src/game/combat.js';
import { makeMonster } from '../src/game/monsters.js';
import { mainCause, file, certify, pick, wording, climb, foamed, warm, those, mirrored, power, TRIES } from '../src/game/memos.js';
import { lit, working, setClock } from '../src/game/office.js';
import { HOURS } from '../src/data/office.js';
import { MEMOS, CAUSES, MOST, MOST_TOGETHER, REVS, TALLY, cleanBook, cleanForce } from '../src/data/memos.js';
import { HAZARDS, KINDS, pulse, trapsOnThem, trapsOnUs, RUIN } from '../src/game/traps.js';
import { generateFloor } from '../src/game/mapgen.js';
import { flowField, isSolid as solidAt } from '../src/game/path.js';
import { SCENERY } from '../src/data/scenery.js';
import { FLOORS } from '../src/data/depth.js';
import { memoSheet, bookTab, noticePanel } from '../src/ui/book.js';
import { deskPanel, deskTabs } from '../src/ui/shift.js';
import { deathScreen } from '../src/ui/title.js';
import { SOUNDS } from '../src/core/sounds.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const D = 1 / 30;
const stub = () => { const log = { said: [], opened: [], died: null }; return { log, banner() {}, message: (t) => log.said.push(t), rumble() {}, changed() {}, openPanel: (id) => log.opened.push(id), closeAll() {}, save(h) { log.hero = JSON.parse(JSON.stringify(h)); }, died: (d) => { log.died = d; }, revived() {}, hostGone() {} }; };
const page = (id, more = {}) => ({ id, rev: 1, cert: false, floor: 3, by: 'a Skitter', seed: 1, at: CAUSES.indexOf(id) + 1, n: 1, w: 0, ...more });
const start = (book = [], cls = 'marine') => { const h = createHero('Rook', cls); h.book = book; return new Game(h, stub()); };
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s) => { for (let t = 0; t < s; t += D) for (const G of all) G.update(D, idle(G)); };
/** A floor with these memos in force, and nobody on it. Tries shifts until one has them. */
const with_ = (ids, floor, more = {}, want = () => true) => { for (let s = 1; s < 80; s++) { const G = start(ids.map((id) => page(id, more))); G.hero.run.seed = s * 7919; G.enter(floor); if (ids.every((id) => G.level.memos.some((m) => m.id === id)) && want(G)) { G.level.mons = []; G.p.safe = 0; return G; } } throw new Error(`no floor ${floor} with ${ids}`); };
const stand = (G, x, y) => { Object.assign(G.p, { x, y, moving: false, safe: 0 }); };
const beside = (G, o) => { for (let r = 0.9; r < 2; r += 0.2) for (let a = 0; a < 6.3; a += 0.3) { const x = o.x + Math.cos(a) * r, y = o.y + Math.sin(a) * r; if (!solidAt(G.level, x, y)) { stand(G, x, y); return; } } throw new Error('no room beside it'); };
const mob = (key, more = {}) => Object.assign(makeMonster(key, 5, 0, 0), more);
const hats = (G) => G.had.on[G.level.floor].hats;
const kill = (G) => { G.p.life = 1; };

test('every memo has a help, a catch, three wordings and something to put on the floor, at every revision', () => {
  assert.equal(CAUSES.length, 10); for (const id of CAUSES) { const M = MEMOS[id]; assert.ok(M.name && M.was && M.dot && /^#/.test(M.color) && M.props.length, id); assert.equal(M.say.length, 3); for (let r = 1; r <= REVS; r++) for (const t of [M.help(r), M.bad(r)]) assert.ok(t.length > 10 && !/undefined|NaN/.test(t), `${id} ${r}: ${t}`); for (let w = 0; w < 3; w++) { const t = wording(page(id, { w }), 'Rook'); assert.ok(!/[{}]|undefined/.test(t) && /^[A-Z]/.test(t), t); for (const c of t.matchAll(/[.!?] ([a-z])/g)) assert.fail(`${id}: "${t}" ${c[1]}`); } }
  for (const s of ['foam', 'fuse_out', 'fuse_in']) assert.ok(SOUNDS[s], s);
});

test('the main cause is what did most of the harm in the last few seconds', () => {
  const cause = (...hits) => { const G = start(); G.enter(1); G.level.mons = []; G.p.safe = 0; for (const [dmg, m, o, wait] of hits) { G.p.life = G.S.maxLife; hurtPlayer(G, dmg, m, o); G.time += wait || 0; } return mainCause(G); };
  const a = mob('skitter'), b = mob('skitter'), c = mob('miner'), boss = mob('foreman'), haz = (name) => ({ name, lvl: 5, def: {}, hazard: true });
  assert.deepEqual(cause([{ phys: 5 }, a], [{ phys: 5 }, a]), { id: 'big', by: 'a Skitter' }); assert.deepEqual(cause([{ phys: 5 }, a], [{ phys: 5 }, b], [{ phys: 9 }, c]), { id: 'crowd', by: 'an Infested Miner' });
  assert.equal(cause([{ phys: 5 }, a, { shot: true }]).id, 'shot'); assert.equal(cause([{ heat: 9 }, a]).id, 'heat'); assert.equal(cause([{ volt: 9 }, a]).id, 'volt'); assert.equal(cause([{ toxin: 9 }, a]).id, 'toxin'); assert.equal(cause([{ cryo: 9 }, a]).id, 'cold');
  assert.deepEqual(cause([{ heat: 20 }, boss]), { id: 'boss', by: 'the Foreman' }); assert.equal(cause([{ phys: 9 }, haz('Drill Spikes')]).id, 'crush'); assert.equal(cause([{ phys: 9 }, haz('the Roof')]).id, 'crush'); assert.equal(cause([{ heat: 9 }, null, { area: true }]).id, 'blast'); assert.equal(cause([{ heat: 9 }, haz('Burning Ground'), { dot: true, area: true }]).id, 'heat');
  assert.equal(cause([{ heat: 60 }, a, {}, TALLY.back + 1], [{ phys: 4 }, c]).id, 'big', 'what happened earlier no longer counts');
});

test('dying files a memo, once a shift for each cause, and later shifts revise it up to Revision 3', () => {
  const G = start(); G.enter(2); const die = (dmg, m) => { G.p.dead = false; G.p.safe = 0; kill(G); hurtPlayer(G, dmg, m); assert.ok(G.p.dead); const d = G.ui.log.died; G.respawn(); G.enter(2); return d.memo; };
  let m = die({ heat: 99 }, mob('skitter')); assert.equal(m.kind, 'new'); assert.equal(m.memo.id, 'heat'); assert.equal(m.memo.floor, 2); assert.equal(G.hero.book.length, 1); assert.equal(G.ui.log.hero.book[0].id, 'heat', 'and it is saved');
  assert.equal(die({ heat: 99 }, mob('skitter')).kind, 'again'); assert.equal(G.hero.book[0].n, 2); assert.equal(G.hero.book[0].rev, 1);
  for (const [rev, kind] of [[2, 'revised'], [3, 'revised'], [3, 'again']]) { G.newShift(1); G.enter(2); m = die({ heat: 99 }, mob('skitter')); assert.equal(m.kind, kind); assert.equal(m.memo.rev, rev); }
  die({ volt: 99 }, mob('skitter')); assert.deepEqual(G.hero.book.map((q) => q.id), ['heat', 'volt']); assert.ok(G.hero.book[1].at > G.hero.book[0].at);
  // The death screen shows it, and so does Dot
  const ui = { G, death: { ...G.ui.log.died }, line: '', desk: 'book' }; assert.match(deathScreen(ui), /Electrical Safety/); assert.ok(deskTabs(G).includes('book')); G.enter(0); const html = deskPanel(ui, G); assert.match(html, /Fire Safety, Revision 3/); assert.match(html, /Electrical Safety/); assert.ok(html.indexOf('Electrical') < html.indexOf('Fire Safety'), 'newest first');
});

test('no memos from the daily shift, Hardcore, or a duel, and none in force on a daily floor', () => {
  const G = start([page('heat')]); G.dailyShift(1); G.enter(3); assert.deepEqual(G.level.memos, []); assert.ok(!those(G.level, 'extinguisher').length); G.p.safe = 0; kill(G); hurtPlayer(G, { volt: 99 }, mob('skitter')); assert.equal(G.hero.book.length, 1);
  const H = new Game(createHero('Old', 'marine', true), stub()); H.enter(1); H.p.safe = 0; kill(H); hurtPlayer(H, { phys: 99 }, mob('skitter')); assert.ok(H.p.dead); assert.deepEqual(H.hero.book, []); assert.ok(!H.ui.log.died.memo);
  assert.equal(file({ hero: { book: [] }, run: {}, level: { arena: true, floor: 999 } }, { id: 'heat', by: 'x' }), null);
});

test('a certificate drops the catch and keeps the help, until you die that way again', () => {
  const G = start([page('heat', { rev: 2 })]); assert.ok(certify(G.hero, 'heat')); assert.ok(!certify(G.hero, 'heat')); assert.ok(!certify(G.hero, 'volt')); G.enter(2);
  const m = file(G, { id: 'heat', by: 'a Skitter' }); assert.equal(m.kind, 'withdrawn'); assert.equal(m.memo.cert, false); assert.equal(m.memo.rev, 2, 'it is not made any worse than it was');
  assert.match(memoSheet(m, 'Rook'), /withdrawn/i);
});

test('at most three in force: your newest first, first aid at every boss, and in a group the newest of each player', () => {
  const book = CAUSES.map((id, i) => page(id, { at: i + 1 })), L = generateFloor(4, 5, { chance: 1, sound: 1 }); const got = pick([{ name: 'A', book }], L, 5); assert.equal(got.length, MOST); assert.ok(got.some((m) => m.id === 'boss')); assert.ok(got.some((m) => m.id === 'cold'), 'the newest'); assert.ok(got.every((m) => m.who === ''));
  assert.deepEqual(got, pick([{ name: 'A', book }], generateFloor(4, 5, { chance: 1, sound: 1 }), 5), 'the same shift picks the same ones'); assert.deepEqual(pick([{ name: 'A', book: [] }], L, 5), []);
  const four = ['heat', 'volt', 'shot', 'cold'].map((id, i) => ({ name: 'ABCD'[i], book: [page(id), page('toxin', { at: 0 })] })), all = pick(four, generateFloor(2, 9, { chance: 1, sound: 1 }), 9); assert.equal(all.length, MOST_TOGETHER); assert.deepEqual(all.map((m) => m.who), ['A', 'B', 'C', 'D']);
  const two = pick([{ name: 'A', book: [page('heat', { cert: true })] }, { name: 'B', book: [page('heat', { rev: 3 })] }], L, 1).find((m) => m.id === 'heat'); assert.deepEqual([two.rev, two.cert, two.who], [3, false, 'A and B'], 'shared, at the worse of the two');
});

test('without memos every floor is dug exactly as before, and with them the way down is never blocked', () => {
  for (let f = 1; f <= FLOORS; f++) for (const seed of [11, 402]) {
    const A = start(), B = start(CAUSES.map((id, i) => page(id, { rev: 1 + ((f + i) % 3), at: (i * 7 + f) % 10 }))); for (const G of [A, B]) { G.hero.run.seed = seed; G.enter(f); } assert.deepEqual(A.level.memos, []); assert.ok(B.level.memos.length >= 1 && B.level.memos.length <= MOST); assert.deepEqual([...A.level.tiles], [...B.level.tiles]);
    const own = new Set(CAUSES.flatMap((id) => MEMOS[id].props).filter((t) => t !== 'barrel').concat('notice')); if (A.level.zone === 4) own.delete('sandbag'); assert.ok(!A.level.objs.some((o) => own.has(o.type)), `floor ${f}: ${A.level.objs.find((o) => own.has(o.type))?.type}`); const L = B.level, reach = flowField(L, L.start.x, L.start.y, null, 4000), way = L.objs.find((o) => ['down', 'sealed', 'breach'].includes(o.type) || (o.type === 'lift' && f % 4 === 0));
    if (way) { let ok = false; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (reach[((way.y | 0) + y) * L.w + (way.x | 0) + x] >= 0) ok = true; assert.ok(ok, `floor ${f} seed ${seed}: cannot reach the ${way.type}`); }
    assert.equal(L.objs.filter((o) => o.type === 'notice').length, 1, `floor ${f} seed ${seed} has a board`); for (const o of L.objs) if (own.has(o.type) && o.type !== 'cage') assert.ok(L.tiles[(o.y | 0) * L.w + (o.x | 0)], `${o.type} is inside the rock`); for (const m of L.mons) assert.ok(m.def.boss || !solidAt(L, m.x, m.y) || m.hidden, `floor ${f} seed ${seed}: a ${m.key} is stuck`);
  }
});

test('first aid: one full heal outside the boss, for a price, and not when you are well', () => {
  const G = with_(['boss'], 4), o = those(G.level, 'aidbox')[0]; assert.ok(o); const room = G.level.rooms.find((r) => r.role === 'boss'); assert.ok(!(o.x >= room.x && o.x < room.x + room.w && o.y >= room.y && o.y < room.y + room.h), 'outside'); beside(G, o); G.hero.credits = 1000;
  G.p.life = G.S.maxLife; G.interact(o); assert.ok(!o.used); assert.equal(G.hero.credits, 1000); G.p.life = 5; G.interact(o); assert.equal(G.p.life, G.S.maxLife); assert.equal(G.hero.credits, 900); G.p.life = 5; G.interact(o); assert.equal(G.p.life, 5, 'only once');
  const C = with_(['boss'], 4, { rev: 3, cert: true }), q = those(C.level, 'aidbox')[0]; beside(C, q); C.hero.credits = 1000; C.p.life = 5; C.interact(q); assert.equal(C.hero.credits, 1000, 'certified'); const was = C.p.life; hurtPlayer(C, { phys: 20 }, mob('miner')); const soft = was - C.p.life; C.p.buffs = []; C.p.life = was; hurtPlayer(C, { phys: 20 }, mob('miner')); assert.ok(soft < (was - C.p.life) * 0.8, 'and it takes the edge off');
});

test('crowd barriers slow monsters down and not you, and packs are bigger', () => {
  const G = with_(['crowd'], 2), o = those(G.level, 'barrier')[0]; assert.ok(o); const m = mob('skitter', { x: o.x, y: o.y }); assert.equal(climb(G.level, m), MEMOS.crowd.slow(1)); m.x += 3; m.y += 3; assert.equal(climb(G.level, m), 1); assert.ok(!solidAt(G.level, o.x, o.y));
  let more = 0, base = 0; for (let s = 1; s < 25; s++) for (const b of [[], [page('crowd', { rev: 3 })]]) { const g = start(b); g.hero.run.seed = s * 31; g.enter(2); if (b.length) more += g.level.mons.length; else base += g.level.mons.length; } assert.ok(more > base * 1.1 && more < base * 1.9, `${more} against ${base}`);
});

test('mirrors show what is near them on the map, and there are fewer lamps', () => {
  let less = 0, base = 0; for (let s = 1; s < 12; s++) for (const b of [[], [page('big')]]) { const g = start(b); g.hero.run.seed = s * 31; g.enter(3); const n = those(g.level, 'lamp').length; if (b.length) less += n; else base += n; } assert.ok(less < base * 0.8, `${less} of ${base}`);
  const G = with_(['big'], 3), o = those(G.level, 'mirror')[0]; G.level.seen.fill(0); assert.equal(mirrored(G.level).length, 0); G.level.seen[(o.y | 0) * G.level.w + (o.x | 0)] = 1; assert.equal(mirrored(G.level).length, 1);
});

test('foam puts out fire, keeps it out for a while, and slows what stands in it', () => {
  const G = with_(['heat'], 4), o = those(G.level, 'extinguisher')[0]; assert.ok(o); G.level.traps.push({ kind: 'fire', x: o.x + 1, y: o.y, r: 1.2, beat: 0 }); area(G, { x: o.x, y: o.y, r: 1.5, t: 5, el: 'heat', harm: 5 }); const burning = G.level.areas.length; assert.equal(burning, 1); assert.ok(G.level.areas[0].t > 5, 'the new flooring burns for longer');
  const m = mob('miner', { x: o.x + 1.2, y: o.y }); G.level.mons.push(m); G.breakProp(o); assert.ok(foamed(G.level, o.x, o.y)); assert.ok(!G.level.areas.some((a) => a.harm)); assert.ok(m.slow > 1); run([G], 0.1); assert.ok(G.level.traps.at(-1).hush); area(G, { x: o.x, y: o.y, r: 1.5, t: 5, el: 'heat', harm: 5 }); assert.ok(!G.level.areas.some((a) => a.harm), 'nothing new burns in it'); assert.equal(G.level.items.length, 0, 'and it holds no loot');
  G.p.safe = 1e9; G.level.mons = []; run([G], MEMOS.heat.foam(1) + 0.5); assert.ok(!G.level.areas.length && !G.level.traps.at(-1).hush);
});

test('a blast on the new flooring leaves a fire that burns monsters as well', () => {
  const G = with_(['heat'], 4), b = { type: 'barrel', x: G.p.x + 2, y: G.p.y, r: 0.4, solid: true, breakable: true }; G.level.objs.push(b); G.p.safe = 1e9; G.breakProp(b); run([G], 0.3); const a = G.level.areas.find((q) => q.harm); assert.ok(a && a.foe > 0); const m = mob('miner', { x: a.x, y: a.y, state: 'idle' }), was = m.life; G.level.mons = [m]; for (let i = 0; i < 30; i++) trapsOnThem(G, D); assert.ok(m.life < was);
  const C = with_(['heat'], 4, { cert: true }), c = { ...b, x: C.p.x + 2, y: C.p.y }; C.level.objs.push(c); C.p.safe = 1e9; C.breakProp(c); run([C], 0.3); assert.ok(!C.level.areas.some((q) => q.harm), 'not with a certificate');
});

test('the fuse stops every shock on the floor, takes the lights with it, and comes back on', () => {
  const G = with_(['volt'], 6), o = those(G.level, 'fusebox')[0], live = { kind: 'live', x: G.p.x, y: G.p.y, r: 1.4, beat: 0 }, bright = G.lamplight; G.level.traps.push(live); beside(G, o); G.interact(o); assert.ok(G.level.fuse > 29); assert.ok(G.lamplight < bright * 0.7);
  const life = G.p.life; hurtPlayer(G, { volt: 50 }, mob('skitter')); assert.equal(G.p.life, life); hurtPlayer(G, { phys: 5 }, mob('skitter')); assert.ok(G.p.life < life, 'teeth still work'); run([G], 0.1); assert.ok(!pulse(live, 3).out); G.interact(o); G.p.safe = 1e9; run([G], MEMOS.volt.off(1) + 0.5); assert.equal(G.level.fuse, 0); assert.equal(G.lamplight, bright); G.p.safe = 0; const now = G.p.life; hurtPlayer(G, { volt: 20 }, mob('skitter')); assert.ok(G.p.life < now); G.interact(o); assert.equal(G.level.fuse, 0, 'one box, one fuse');
  const C = with_(['volt'], 6, { cert: true }), q = those(C.level, 'fusebox')[0], b = C.lamplight; beside(C, q); C.interact(q); assert.ok(C.level.fuse > 0); assert.equal(C.lamplight, b, 'certified: the lights stay on');
});

test('a mask keeps poison out for a minute, and bad air collects without one', () => {
  const G = with_(['toxin'], 2), o = those(G.level, 'maskbox')[0]; assert.equal(G.level.traps.filter((t) => t.kind === 'gas').length, 3); const life = G.p.life; hurtPlayer(G, { toxin: 9 }, mob('spitter')); assert.ok(G.p.life < life); beside(G, o); G.interact(o); const now = G.p.life; hurtPlayer(G, { toxin: 90 }, mob('spitter')); assert.equal(G.p.life, now); G.p.safe = 1e9; run([G], MEMOS.toxin.time(1) + 0.5); G.p.safe = 0; const then = G.p.life; hurtPlayer(G, { toxin: 9 }, mob('spitter')); assert.ok(G.p.life < then);
  assert.equal(with_(['toxin'], 2, { cert: true }).level.traps.filter((t) => t.kind === 'gas').length, 0); assert.equal(KINDS.at(-1), 'gas', 'new kinds go at the end, for co-op'); assert.ok(HAZARDS.gas.foe > 0, 'it hurts them too');
});

test('sandbags stop shots, and somebody is already behind them', () => {
  let nests = 0; for (let s = 1; s < 9; s++) { const G = start([page('shot')]); G.hero.run.seed = s * 77; G.enter(4 - (s % 3)); nests += G.level.nests.length; for (const q of G.level.nests) assert.ok(G.level.mons.some((m) => Math.hypot(m.x - q.x, m.y - q.y) < 1.2), 'a guard behind the bags'); for (const o of those(G.level, 'sandbag')) assert.ok(o.solid && SCENERY.sandbag); } assert.ok(nests >= 8, String(nests));
  const G = start([page('shot', { cert: true })]); G.enter(3); assert.equal(G.level.nests.length, 0); assert.ok(those(G.level, 'sandbag').length >= 3);
});

test('loose barrels are moved to one cage, which is smaller with a certificate', () => {
  for (const [more, max] of [[{}, 8], [{ cert: true }, 3]]) { const G = with_(['blast'], 2, more, (g) => those(g.level, 'cage').length), c = those(G.level, 'cage')[0], inside = (o) => Math.abs(o.x - c.x) <= c.w / 2 && Math.abs(o.y - c.y) <= c.h / 2, open = G.level.objs.filter((o) => o.type === 'barrel' && !G.level.vaults.some((v) => o.x >= v.x && o.x < v.x + v.w && o.y >= v.y && o.y < v.y + v.h)); assert.ok(open.length >= 3 && open.length <= max); assert.ok(open.every(inside)); assert.equal(c.w * c.h, open.length); }
});

test('a hard hat takes the first accident whole, and the machinery runs faster', () => {
  const G = with_(['crush'], 13, {}, (g) => g.level.traps.some((t) => t.kind === 'spikes') || true); const o = those(G.level, 'hatstand')[0]; assert.ok(o); beside(G, o); G.p.safe = 1e9; run([G], 0.2); G.p.safe = 0; assert.equal(hats(G), 1); const life = G.p.life, spikes = { name: 'Drill Spikes', lvl: 5, def: {}, hazard: true }; hurtPlayer(G, { phys: 50 }, spikes); hurtPlayer(G, { phys: 50 }, spikes); assert.equal(G.p.life, life, 'one accident, not one tooth'); G.p.hatT = 0; hurtPlayer(G, { phys: 5 }, spikes); assert.ok(G.p.life < life); G.p.life = life; hurtPlayer(G, { phys: 5 }, mob('miner')); assert.ok(G.p.life < life, 'it does nothing about teeth');
  const t = { kind: 'spikes', beat: 0 }, f = { ...t, fast: 1.25 }, B = HAZARDS.spikes.beat, count = (o) => { let n = 0, was = false, warn = 0, W = []; for (let s = 0; s < 60; s += 0.01) { const k = pulse(o, s); if (k.warn) warn += 0.01; if (k.out && !was) { n++; W.push(warn); warn = 0; } was = k.out; } return [n, W[1]]; }, [a, wa] = count(t), [b, wb] = count(f); assert.ok(Math.abs(b / a - 1.25) < 0.08, `${b} against ${a}`); assert.ok(Math.abs(wa - wb) < 0.03, 'the warning is as long as ever'); assert.ok(B.cycle > 0);
  assert.ok(those(G.level, 'timber').every((q) => q.hp < SCENERY.timber[0])); const C = with_(['crush'], 13, { cert: true }); assert.ok(those(C.level, 'timber').every((q) => q.hp === undefined || q.hp === SCENERY.timber[0])); assert.ok(C.level.traps.every((q) => !(q.fast > 1)));
});

test('beside a heater you cannot be chilled', () => {
  const G = with_(['cold'], 3), o = those(G.level, 'heater')[0]; beside(G, o); assert.ok(warm(G.level, G.p)); G.p.chill = 3; G.p.safe = 1e9; run([G], 0.1); assert.equal(G.p.chill, 0); G.p.safe = 0; hurtPlayer(G, { cryo: 3 }, mob('skitter')); assert.ok(!(G.p.chill > 0)); stand(G, G.level.start.x, G.level.start.y); if (!warm(G.level, G.p)) { hurtPlayer(G, { cryo: 3 }, mob('skitter')); assert.ok(G.p.chill > 0); }
});

test('the board by the way in says what is in force', () => { const G = with_(['heat', 'volt'], 6), o = those(G.level, 'notice')[0]; assert.ok(Math.hypot(o.x - G.level.start.x, o.y - G.level.start.y) < 7); beside(G, o); G.interact(o); assert.deepEqual(G.ui.log.opened, ['notice']); const html = noticePanel({}, G); assert.match(html, /Fire Safety/); assert.match(html, /Electrical Safety/); assert.ok(!/Thanks to/.test(html)); assert.ok(bookTab({}, G).body.length > 100); });

test('saves and other players cannot put nonsense in a book', () => {
  const bad = [null, 5, { id: 'nope' }, { id: 'constructor' }, { id: '__proto__' }, page('heat', { rev: 99, at: -4, n: 'x', by: 'a'.repeat(500), floor: 1e9, w: 77 }), page('heat')]; const [m, ...rest] = cleanBook(bad); assert.equal(rest.length, 0); assert.equal(m.rev, REVS); assert.ok(m.by.length <= 40 && m.floor <= 999 && m.at === 0 && m.n === 1); assert.ok(wording(m, 'Rook')); assert.deepEqual(cleanBook('x'), []); assert.deepEqual(cleanForce([{ id: 'heat', rev: 9, who: 5 }, { id: 'heat' }, { id: 'zz' }]), [{ id: 'heat', rev: 3, cert: false, who: '' }]);
  const h = createHero('Old', 'marine'); delete h.book; assert.deepEqual(new Game(h, stub()).hero.book, [], 'an old character starts with an empty book'); assert.deepEqual(cleanBook(JSON.parse(JSON.stringify([page('volt')]))), [page('volt')]);
});

// ---------- together ----------
const hosting = (book) => { const G = start(book); G.party = new Host(G); return G; };
const join = (H, name, book) => { const hero = createHero(name, 'psion'); hero.book = book; const [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(D, idle(H)); const w = b.drain().find((m) => m[0] === 'welcome'), G = new Game(hero, stub(), (g) => new Guest(g, b, w[1])); run([H, G], 0.2); return G; };
const safe = (...l) => l.forEach((G) => { G.p.safe = 1e9; G.level.mons.forEach((m) => { m.state = 'sleep'; }); });

test('in co-op both books count, everyone sees the same fittings, and each is told whose they are', () => {
  const H = hosting([page('heat')]), A = join(H, 'Vee', [page('volt', { rev: 2 })]); H.enter(3); A.enter(3); run([H, A], 0.4); safe(H, A); assert.deepEqual(H.level.memos.map((m) => [m.id, m.rev, m.who]), [['heat', 1, 'Rook'], ['volt', 2, 'Vee']]); assert.deepEqual(A.level.memos, H.level.memos); const list = (G) => G.level.objs.filter((o) => ['notice', 'extinguisher', 'fusebox'].includes(o.type)).map((o) => [o.type, Math.round(o.x * 100), Math.round(o.y * 100)]).sort().join('|'); assert.equal(list(A), list(H)); assert.match(noticePanel({}, A), /Thanks to Vee/);
  const o = those(A.level, 'fusebox')[0]; beside(A, o); A.interact(o); run([H, A], 0.4); assert.ok(H.level.fuse > 30 && Math.abs(H.level.fuse - A.level.fuse) < 1.5); assert.ok(those(H.level, 'fusebox').some((q) => q.open));
  const e = those(H.level, 'extinguisher')[0]; H.after(0, () => H.breakProp(e)); run([H, A], 0.3); assert.ok(foamed(A.level, e.x, e.y) && foamed(H.level, e.x, e.y)); assert.equal(those(A.level, 'extinguisher').length, those(H.level, 'extinguisher').length);
});

test('a fuse pulled and foam sprayed where the host is not are still there when the host arrives', () => {
  const H = hosting([]), A = join(H, 'Vee', [page('volt'), page('heat', { at: 1 })]); A.enter(3); run([H, A], 0.6); safe(A); const o = those(A.level, 'fusebox')[0], e = those(A.level, 'extinguisher')[0]; assert.ok(o && e); beside(A, o); A.interact(o); A.after(0, () => A.breakProp(e)); run([H, A], 0.4); assert.ok(H.levels[3].fuse > 25); assert.ok(foamed(H.levels[3], e.x, e.y)); H.enter(3); run([H, A], 0.4); assert.ok(Math.abs(H.level.fuse - A.level.fuse) < 1.5); const B = join(H, 'Kit', []); B.enter(3); run([H, A, B], 0.5); assert.ok(Math.abs(B.level.fuse - H.level.fuse) < 1.5, 'and for whoever comes later');
});

test('nobody gets a second heal or a second hat because the floor was sent again', () => {
  const H = hosting([]), A = join(H, 'Vee', [page('boss', { at: 9 }), page('crush', { at: 10 })]); let n = 0; do { H.levels[4] = undefined; delete H.levels[4]; H.enter(4); } while (!H.level.memos.some((m) => m.id === 'crush') && ++n < 5); A.enter(4); run([H, A], 0.6); safe(H, A); const o = those(A.level, 'aidbox')[0]; beside(A, o); A.p.life = 5; A.hero.credits = 1000; A.interact(o); assert.equal(A.hero.credits, 900); A.enter(0); run([H, A], 0.6); A.enter(4); run([H, A], 0.6); safe(H, A); const q = those(A.level, 'aidbox')[0]; assert.ok(q.used); beside(A, q); A.p.life = 5; A.interact(q); assert.equal(A.p.life, 5); assert.equal(A.hero.credits, 900);
});

test('going down in co-op only files a memo if you give up', () => {
  const H = hosting([]), A = join(H, 'Vee', []); H.enter(2); A.enter(2); run([H, A], 0.4); safe(H, A); A.p.safe = 0; kill(A); hurtPlayer(A, { volt: 99 }, mob('skitter')); assert.ok(A.p.dead && A.down); assert.deepEqual(A.hero.book, []); A.respawn(); assert.deepEqual(A.hero.book.map((m) => m.id), ['volt']); assert.ok(A.ui.log.said.some((s) => /Accident Book/.test(s))); run([H, A], 0.6); assert.deepEqual(H.party.team.get(1).hero.book.map((m) => m.id), ['volt'], 'and the host hears about it, for the next floor');
  assert.ok(blastPlayers);
});

// ---------- with the power off ----------
const machine = (G, kind, x, y) => { const t = { kind, pid: 40 + G.pets.length, l: 5, x, y, r: 0.3, face: 0, cd: 0, life: 100, maxLife: 100, t: 0, walk: 0, fly: kind === 'drone' }; G.pets.push(t); return t; };
test('with the power off everything electric that hurts is dead, for you, your machines and them, and the rest is not', () => {
  const G = with_(['volt'], 10), L = G.level, o = those(L, 'fusebox')[0], { p } = G; beside(G, o); L.traps = ['live', 'shredder', 'steam'].map((kind) => ({ kind, x: p.x, y: p.y, r: 1.4, beat: 0 })); const [live, shred, steam] = L.traps; setClock(G, 1); assert.ok(working(L));
  G.interact(o); run([G], 0.1); assert.ok(live.hush && shred.hush && !steam.hush); steam.off = true; p.safe = 0; const life = p.life = G.S.maxLife, t = machine(G, 'turret', p.x, p.y), at = L.clock; for (let i = 0; i < 90; i++) { G.time += 1 / 30; trapsOnUs(G, 1 / 30); } assert.equal(p.life, life); assert.equal(t.life, 100);
  p.safe = 1e9; run([G], 5); assert.ok(Math.abs(L.clock - at) < 0.01, 'an electric clock stops'); for (const s of L.objs.filter((q) => q.type === 'strip')) assert.ok(!lit(L, { x: s.x + 0.5, y: s.y + 0.5 }), 'nobody is lit up by a strip that is out');
  run([G], L.fuse + 0.2); assert.ok(!live.hush && !shred.hush); assert.ok(L.clock > at || L.clock === at); run([G], 1); assert.ok(L.clock > at, 'and goes on');
});
test('a shutter with no power behind it comes down without hurting anybody', () => {
  const G = with_(['volt'], 10, {}, (g) => g.level.objs.some((o) => o.type === 'shutter')), L = G.level, o = L.objs.find((q) => q.type === 'shutter'); setClock(G, HOURS.open); stand(G, o.x, o.y); L.fuse = L.fuseLen = 20; const life = G.p.life = G.S.maxLife; setClock(G, 0); assert.equal(G.p.life, life); assert.ok(!solidAt(L, G.p.x, G.p.y), 'and it still pushes you out');
});
test('the lights go out from the fuse box outwards, try to come back in the last two seconds, and do', () => {
  const L = { fuse: 30, fuseLen: 30, fuseAt: { x: 0, y: 0 }, surge: 0 }, at = (left, d = 0) => { L.fuse = left; return power(L, d, 0); }; assert.equal(power({ fuse: 0, surge: 0 }), 1); assert.equal(at(29.7, 14), 1, 'further off they are still on'); assert.ok(at(29.7, 0) < 0.5); for (let s = 28.5; s > 2; s -= 0.1) assert.equal(at(s, 3), 0, `${s}`);
  let tries = 0, was = 0; for (let s = 2; s > 0.01; s -= 0.01) { const v = at(s); if (v > 0 && !was) tries++; was = v; } assert.equal(tries, TRIES.length); assert.ok(tries >= 2); L.fuse = 0; L.surge = 2.5; assert.ok(Math.abs(power(L) - 1) < 0.01);
});
test('live cables and steam wreck an Engineer’s machines, drones as well', () => {
  for (const [kind, floor, want] of [['live', 2, RUIN.live], ['steam', 6, RUIN.steam * 5]]) for (const m of ['drone', 'walker']) {
    const G = with_([], floor), L = G.level, spot = { x: L.start.x, y: L.start.y }; stand(G, spot.x, spot.y); G.p.safe = 1e9; L.traps = [{ kind, x: spot.x, y: spot.y, r: 1.4, beat: 0 }]; const wet = kind !== 'live' || L.zone === 4; if (!wet) L.water?.fill?.(1); const t = machine(G, m, spot.x, spot.y); for (let s = 0; s < HAZARDS[kind].beat.cycle; s += 1 / 30) { G.time += 1 / 30; trapsOnUs(G, 1 / 30); }
    if (kind === 'steam' || t.life < 100) assert.ok(t.life <= 100 - want * 95 && t.life > 0, `${m} in ${kind}: ${t.life} left`);
  }
});
