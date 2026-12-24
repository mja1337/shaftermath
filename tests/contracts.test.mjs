import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { generateFloor } from '../src/game/mapgen.js';
import { placeJob, payDrops, progress, roll, tickJob } from '../src/game/contract.js';
import { goalLine, goals } from '../src/game/goals.js';
import { makeMonster, spawnFloor } from '../src/game/monsters.js';
import { hear, calm } from '../src/game/senses.js';
import { flowField } from '../src/game/path.js';
import { JOBS, jobText, jobDesc, jobFloors, PAY, PUMP, CART, BOX, knownJob, finished, offers, remember } from '../src/data/contracts.js';
import { RULES, ruleSum } from '../src/data/rules.js';
import { CHIP } from '../src/data/named.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const DT = 1 / 30, ids = Object.keys(JOBS), ui = () => { const said = []; return { said, banner: (a) => said.push(a), message: (t) => said.push(t), rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {}, hostGone() {} }; };
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s, each = () => {}) => { for (let t = 0; t < s; t += DT) { each(); for (const G of [all].flat()) G.update(DT, idle(G)); } };
const shift = (id, tier = 1, rules = [], pay = 'cash', big = false) => { const G = new Game(createHero('Test', 'marine'), ui()); G.newShift(tier, rules, { id, pay, big }); return G; };
/** Puts a player next to the floor's task, out of harm's way. */
const beside = (G, d = 1.2) => { const o = G.level.task.at; Object.assign(G.p, { x: o.x + d, y: o.y, safe: 1e9, path: null, intent: null }); };
const clear = (G) => { G.level.mons = []; };
/** Does whatever the floor asks for, with nothing in the way. */
const doFloor = (G, f) => { G.enter(f); clear(G); const T = G.level.task; if (T.at.type !== 'haul') { beside(G); G.interact(T.at); } run(G, 90, () => { if (T.done) return; clear(G); beside(G); }); return T; };
const digs = (id, n, from = 0) => Array.from({ length: n }, (_, i) => ((i + from) * 2654435761) >>> 0).flatMap((seed) => JOBS[id].floors.map((f) => { const L = generateFloor(f, seed), was = { tiles: L.tiles.join(), objs: JSON.stringify(L.objs) }; L.born = []; placeJob(L, { seed, tier: 1, job: knownJob({ id, pay: 'cash' }) }); return { L, was, tag: `${id}, floor ${f}, seed ${seed}` }; }));

// ---------- the board ----------
test('the board has one of each job, each with its own rule and pay, and stays the same until a shift starts', () => {
  for (let s = 1; s <= 60; s++) for (const tier of [1, 2, 3]) {
    const o = offers(s, tier); assert.deepEqual(offers(s, tier), o); assert.deepEqual(o.map((x) => x.id).sort(), [...ids].sort()); assert.equal(new Set(o.map((x) => x.pay)).size, 3);
    const rules = o.flatMap((x) => x.rules); assert.equal(new Set(rules).size, rules.length, 'no rule twice'); assert.equal(o.filter((x) => x.big).length, tier - 1, 'harder levels offer more double contracts'); for (const x of o) assert.equal(x.rules.length, x.big ? 2 : 1);
    assert.deepEqual(o.map((x) => [x.id, x.rules[0], x.pay]), offers(s, 1).map((x) => [x.id, x.rules[0], x.pay]), 'changing the Threat Level does not reshuffle it');
  }
  const G = new Game(createHero('Test', 'marine'), ui()), a = G.offers(1); assert.deepEqual(G.offers(1), a); G.newShift(1); assert.notDeepEqual(G.offers(1), a);
});
test('ten shifts in a row differ, however you pick', () => {
  const habits = { 'always the first': (o) => o[0], 'always the last': (o) => o[2], ...Object.fromEntries(ids.map((id) => [`always ${id}`, (o) => o.find((x) => x.id === id)])) };
  for (const name in habits) for (let go = 0; go < 8; go++) {
    const G = new Game(createHero('Test', 'marine'), ui()), had = [];
    for (let i = 0; i < 10; i++) { const o = habits[name](G.offers(1)); G.newShift(1, o.rules, o); had.push(`${o.id} ${o.rules[0]}`); assert.equal(G.run.job.id, o.id); assert.deepEqual(G.run.rules, o.rules); }
    for (let i = 0; i < had.length; i++) assert.ok(!had.slice(Math.max(0, i - 4), i).includes(had[i]), `${name}: ${had[i]} came back too soon`);
    assert.ok(new Set(had).size >= 5, `${name}: ${had}`);
  }
  assert.equal(remember({ pumps: ['a', 'b', 'c', 'd'] }, 'pumps', ['rush']).pumps.length, 4);
});

// ---------- the mine ----------
for (const id of ids) test(`${id}: every mine has room for it, within reach, and keeps its shape`, () => {
  for (const { L, was, tag } of digs(id, 40)) {
    const T = L.task, o = T.at, W = L.w, flow = flowField(L, L.start.x, L.start.y, null, 400), near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => flow[((o.y | 0) + b) * W + (o.x | 0) + a] >= 0);
    assert.ok(o && near, `${tag}: out of reach`); assert.equal(L.tiles.join(), was.tiles, tag); assert.equal(JSON.stringify(L.objs.slice(0, -1)), was.objs, tag);
    for (const r of L.rooms) { let ok = false; for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) ok ||= flow[y * W + x] >= 0; assert.ok(ok, `${tag}: a room is cut off`); }
    if (T.track) {
      const lift = L.objs.find((q) => q.type === 'lift'), end = T.track.at(-1); assert.ok(T.track.length > 14, `${tag}: ${T.track.length} tiles`); assert.ok(Math.hypot(end[0] + 0.5 - lift.x, end[1] + 0.5 - lift.y) < 2.1, `${tag}: ends elsewhere`);
      T.track.forEach(([x, y], i) => { assert.ok(L.tiles[y * W + x] && !L.block[y * W + x], tag); if (i) assert.equal(Math.abs(x - T.track[i - 1][0]) + Math.abs(y - T.track[i - 1][1]), 1, tag); });
    }
  }
});
test('the guards sleep to one side of the box, and nearly always leave a dark way in', () => {
  let dark = 0; const all = digs('boxes', 30, 500);
  for (const { L, tag } of all) { spawnFloor(L, 5); const g = L.mons.filter((m) => m.post), o = L.task.at; assert.ok(g.some((m) => m.elite === 2), `${tag}: no leader`); for (const m of g) assert.ok(Math.hypot(m.x - o.x, m.y - o.y) >= BOX.gap, tag); if (L.task.safe > 0) dark++; }
  assert.ok(dark > all.length * 0.85, `${dark} of ${all.length}`);
});

// ---------- the jobs ----------
for (const id of ids) test(`${id}: can be finished, pays once, and says where you are up to`, () => {
  const G = shift(id), J = JOBS[id]; assert.match(goalLine(G), new RegExp(`${J.short} 0/${J.floors.length}`));
  J.floors.forEach((f, i) => { assert.ok(!finished(G.run.job)); const T = doFloor(G, f); assert.ok(T.done, `floor ${f} stopped at ${progress(T)}`); assert.equal(G.run.job.done.length, i + 1); });
  assert.ok(finished(G.run.job)); assert.equal(G.hero.owed.length, 1); assert.equal(G.hero.jobs, 1); assert.match(goalLine(G), /Dot in town has your pay/); run(G, 1); assert.equal(G.hero.owed.length, 1);
  G.enter(0); assert.match(goalLine(G), /done/i); const n = G.level.items.length; G.collect(); assert.ok(G.level.items.length > n); assert.equal(G.hero.owed.length, 0); const m = G.level.items.length; G.collect(); assert.equal(G.level.items.length, m, 'only once');
  G.newShift(1); assert.equal(G.run.job, null); assert.ok(!goals(G).some((e) => e.k === 'job'));
});
for (const id of ids) test(`${id}: Head Office has its own words for it, and it can be finished there`, () => {
  const G = new Game(Object.assign(createHero('Test', 'marine'), { level: 25 }), ui()), mine = jobText({ id }), up = jobText({ id, zone: 2 }); G.newShift(1, [], { id, zone: 2, pay: 'cash', big: false }); G.run.lifts.push(9);
  for (const k of ['short', 'desc', 'find', 'thing']) { assert.ok(up[k], k); assert.notEqual(up[k], mine[k], k); } assert.ok(!/pump|ore\b|cart|black box|mine/i.test(JSON.stringify([up.name, up.short, up.desc, up.find, up.thing, up.begin]))); assert.match(jobDesc(G.run.job), /floors (9|10) (to|and) 11/);
  assert.match(goalLine(G), new RegExp(`${up.short} 0/`)); jobFloors(G.run.job).forEach((f, i) => { G.enter(f); assert.ok(goalLine(G).includes(up.find), goalLine(G)); const T = doFloor(G, f); assert.ok(T.done, `floor ${f} stopped at ${progress(T)}`); assert.equal(G.run.job.done.length, i + 1); });
  assert.ok(finished(G.run.job)); assert.equal(G.hero.news.at(-1).name, up.name); if (up.begin) assert.ok(G.ui.said.includes(up.begin)); assert.match(G.terms, new RegExp(up.name));
});
test('a pump only gets going while someone is near, wakes the floor and brings more of them up', () => {
  const G = shift('pumps'); G.enter(1); const L = G.level, T = L.task; L.mons = [Object.assign(makeMonster('miner', 1, T.at.x, T.at.y), { id: 1, state: 'sleep' })]; beside(G); run(G, 1); assert.equal(T.k, 0, 'nothing until it is started');
  G.interact(T.at); run(G, 0.2); assert.ok(T.on && T.at.on); run(G, 2.5); assert.ok(!calm(L.mons[0]), 'the noise woke it');
  G.p.x = T.at.x + PUMP.near + 3; run(G, 0.1); const k = T.k; run(G, 2); assert.equal(T.k, k); assert.equal(T.hold, 'far'); assert.match(goalLine(G), /Stay close/);
  clear(G); beside(G); let up = 0; run(G, PUMP.time + 1, () => { up += L.mons.length; clear(G); }); assert.ok(T.done); assert.equal(T.wave, PUMP.waves.length); assert.ok(up >= PUMP.waves.length, `${up} came up`);
});
test('a cart rolls while you are beside it, and stops for enemies', () => {
  const G = shift('cart'); G.enter(2); clear(G); const L = G.level, T = L.task, end = T.track.length - 1; beside(G, CART.near + 1.5); run(G, 1); assert.equal(T.k, 0);
  beside(G, 0.8); run(G, 1); assert.ok(Math.abs(T.k - CART.speed) < 0.2, String(T.k)); const [x, y] = T.track[1]; assert.ok(Math.hypot(T.at.x - x - 0.5, T.at.y - y - 0.5) < 1);
  L.mons = [Object.assign(makeMonster('miner', 1, T.at.x + 1, T.at.y), { id: 5, state: 'chase', stun: 99 })]; const k = T.k; run(G, 1); assert.equal(T.hold, 'foe'); assert.ok(T.k - k < 0.1);
  for (const state of ['wind', 'aim', 'leap']) { Object.assign(L.mons[0], { state, stun: 99, x: T.at.x + 1, y: T.at.y }); T.hold = ''; tickJob(G, DT); assert.equal(T.hold, 'foe', state); } for (const state of ['sleep', 'search']) { L.mons[0].state = state; tickJob(G, DT); assert.equal(T.hold, '', state); } clear(G);
  run(G, end / CART.speed + 2, () => { clear(G); if (!T.done) beside(G, 0.8); }); assert.ok(T.done); assert.ok(Math.hypot(T.at.x - T.track[end][0] - 0.5, T.at.y - T.track[end][1] - 0.5) < 0.01);
});
test('taking the box pays a bonus on the spot, unless a guard has woken', () => {
  for (const woken of [false, true]) {
    const G = shift('boxes'); G.enter(1); const L = G.level, T = L.task, guards = L.mons.filter((m) => m.post); L.mons = guards; L.objs = [T.at]; L.traps = []; for (const m of guards) m.stun = 99; if (woken) guards[0].state = 'chase';
    G.p.lamp = false; const a = Math.atan2(T.at.y - L.post.y, T.at.x - L.post.x); Object.assign(G.p, { x: T.at.x + Math.cos(a), y: T.at.y + Math.sin(a), safe: 1e9, glow: 0, lit: 0 });
    run(G, 1); assert.equal(T.quiet, !woken); G.interact(T.at); run(G, DT);
    assert.ok(T.done); assert.ok(!L.objs.includes(T.at)); assert.equal(L.block[(T.at.y | 0) * L.w + (T.at.x | 0)], 0); assert.equal(L.items.some((g) => g.kind === 'credits'), !woken);
  }
});
test('a finished floor stays finished when the mine is dug again from a save', () => {
  for (const id of ids) {
    const G = shift(id, 1, ['rush'], 'gear'), f = JOBS[id].floors[0]; doFloor(G, f); G.enter(0); const again = new Game(JSON.parse(JSON.stringify(G.hero)), ui()); assert.deepEqual(again.run.job, G.run.job); again.enter(f);
    const T = again.level.task; assert.ok(T.done); run(again, 0.2); assert.equal(again.run.job.done.length, 1); if (id === 'boxes') assert.equal(T.at, null); else assert.equal(progress(T), 1); again.enter(JOBS[id].floors[1]); assert.ok(!again.level.task.done);
  }
});
test('older saves have no contract and still play, and unknown contracts are dropped', () => {
  const h = createHero('Old', 'marine'); delete h.run.job; delete h.run.rules; const G = new Game(JSON.parse(JSON.stringify(h)), ui()); assert.ok(!goals(G).some((e) => e.k === 'job')); G.enter(1); assert.equal(G.level.task, undefined); run(G, 0.2); G.enter(0); assert.equal(G.offers(1).length, 3); G.collect();
  const odd = createHero('New', 'marine'); odd.run.job = { id: 'later', pay: 'cash', done: [] }; const O = new Game(odd, ui()); O.enter(1); assert.equal(O.run.job, null);
  assert.equal(knownJob(null), null); assert.equal(knownJob({ id: 'toString', pay: 'cash' }), null); assert.equal(knownJob({ id: 'pumps', pay: 'constructor' }), null); assert.deepEqual(knownJob({ id: 'cart', pay: 'cash', done: [1, 2, 2, 'x', 9] }), { id: 'cart', zone: 0, pay: 'cash', big: false, done: [2] });
});

// ---------- the pay ----------
test('pay is what the board says, and better on harder levels', () => {
  for (const lvl of [8, 18, 29]) for (const big of [false, true]) for (const pay in PAY) for (let i = 0; i < 20; i++) {
    const d = payDrops({ pay, big, lvl }), items = d.filter((x) => x.kind === 'item' && !x.it.chip), chips = d.filter((x) => x.it?.chip), named = items.filter((x) => ['unique', 'set'].includes(x.it.rarity));
    assert.equal(chips.length, pay === 'chips' ? (big ? 6 : 4) : 0); assert.equal(items.length, (pay === 'gear' ? (big ? 5 : 3) : 0) + (big ? 1 : 0)); for (const x of items) assert.ok(['rare', 'set', 'unique'].includes(x.it.rarity)); if (big) assert.ok(named.length, 'a named item');
    assert.equal(d.some((x) => x.kind === 'credits'), pay === 'cash');
  }
  const sum = (pay, lvl, big, of) => { let n = 0; for (let i = 0; i < 60; i++) for (const x of payDrops({ pay, lvl, big })) n += of(x); return n / 60; }, credits = (x) => x.n || 0, chip = (x) => (x.it?.chip ? CHIP[x.it.chip].lvl : 0);
  assert.ok(sum('cash', 18, false, credits) > 2 * sum('cash', 8, false, credits)); assert.ok(sum('cash', 18, true, credits) > 1.35 * sum('cash', 18, false, credits)); assert.ok(sum('chips', 29, false, chip) > 1.3 * sum('chips', 8, false, chip));
});

// ---------- the new rules ----------
test('Double Shift, Light Sleepers and Management Visit do what they say', () => {
  const count = (rules, of) => { let n = 0; for (let s = 1; s <= 24; s++) { const L = generateFloor(1 + (s % 3), s * 7919, ruleSum(rules)); L.rules = ruleSum(rules); L.born = []; spawnFloor(L, 5); n += of(L); } return n / 24; };
  const mons = (L) => L.mons.length, leaders = (L) => L.mons.filter((m) => m.elite === 2).length, champs = (L) => L.mons.filter((m) => m.elite === 1).length, chests = (L) => L.objs.filter((o) => o.type === 'chest' && !o.rich).length;
  assert.ok(count(['double'], mons) > 1.3 * count([], mons)); assert.ok(count(['visit'], leaders) > 1.7 * count([], leaders)); assert.ok(count(['visit'], champs) < 1.6 * count([], champs) + 1); assert.ok(count(['sleepers'], chests) > count([], chests) + 1.2);
  const G = new Game(createHero('Test', 'marine'), ui()); for (const [rules, wakes] of [[[], false], [['sleepers'], true]]) { G.newShift(1, rules); G.enter(1); const L = G.level, m = Object.assign(makeMonster('miner', 1, 25.5, 30.5), { id: 3, state: 'sleep' }); L.mons = [m]; L.tiles.fill(1); hear(G, 34.5, 30.5, 7); assert.equal(m.state !== 'sleep', wakes); }
});

// ---------- co-op ----------
const party = (id, tier = 1) => { const H = new Game(createHero('Host', 'marine'), ui()); H.party = new Host(H); H.newShift(tier, ['rush'], { id, pay: 'chips' }); const hero = createHero('Friend', 'psion'), [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(DT, idle(H)); const w = b.drain().find((m) => m[0] === 'welcome')[1], G = new Game(hero, ui(), (g) => new Guest(g, b, w)); run([H, G], 0.2); return [H, G]; };
for (const id of ids) for (const where of ['in town', 'on the same floor']) test(`${id}: someone who joined can do all of it with the host ${where}, and both are paid once`, () => {
  const [H, G] = party(id); assert.equal(G.run.job.id, id);
  for (const f of JOBS[id].floors) {
    if (where !== 'in town') { H.enter(f); H.p.safe = 1e9; } G.enter(f); run([H, G], 0.4); assert.equal(G.level.floor, f); const L = H.levels[f], T = L.task, mine = G.level.task; assert.ok(mine?.at, 'they can see it'); assert.notEqual(mine, T); if (T.track) assert.deepEqual(mine.track, T.track);
    if (where !== 'in town') Object.assign(H.p, { x: L.start.x, y: L.start.y }); const stay = () => { if (T.done) return; L.mons = []; G.level.mons = []; beside(G, 0.9); }; stay(); run([H, G], 0.4, stay); if (mine.at.type !== 'haul') G.interact(mine.at);
    run([H, G], 60, () => { stay(); }); assert.ok(T.done && mine.done, `floor ${f}: ${progress(T)} and ${progress(mine)}`); assert.ok(H.run.job.done.includes(f) && G.run.job.done.includes(f)); if (mine.at?.type === 'haul') assert.ok(Math.hypot(mine.at.x - T.at.x, mine.at.y - T.at.y) < 0.2); if (id === 'boxes') assert.ok(!G.level.objs.some((o) => o.type === 'box'));
  }
  for (const P of [H, G]) { assert.equal(P.hero.owed.length, 1); assert.equal(P.hero.jobs, 1); }
  G.enter(0); run([H, G], 0.3); G.collect(); assert.ok(G.level.items.length >= 4); assert.equal(H.hero.owed.length, 1, 'your pay is your own');
});
test('the host turns down nonsense about a contract, and so does everyone else', () => {
  const [H, G] = party('pumps'); H.enter(1); G.enter(1); run([H, G], 0.4); const T = H.level.task, far = G.level.start; Object.assign(G.p, { x: far.x, y: far.y, safe: 1e9 }); run([H, G], 0.4);
  G.party.tell('job', T.at.i); run([H, G], 0.4); assert.ok(!T.on, 'too far away'); clear(H); beside(G); run([H, G], 0.4); for (const x of [-1, 'x', null, {}, T.at.i + 1]) G.party.tell('job', x); run([H, G], 0.4); assert.ok(!T.on); G.party.tell('job', T.at.i); run([H, G], 0.4); assert.ok(T.on);
  G.jobDone(4); G.jobDone(9); assert.equal(G.run.job.done.length, 0); G.jobDone(1); G.jobDone(1); assert.equal(G.run.job.done.length, 1);
  const c = shift('cart'); c.enter(2); const d = K.packFloor(c.level, false), read = (task) => K.unpackFloor(JSON.parse(JSON.stringify({ ...d, task })), null); assert.ok(read(d.task).task.at); assert.deepEqual(read(d.task).task.track, c.level.task.track);
  for (const task of [null, 5, { id: 'x' }, { ...d.task, track: null }, { ...d.task, track: [[1, 1], [40, 40]] }, { ...d.task, track: [d.task.track[0]] }, { ...d.task, i: 1e9 }]) assert.equal(read(task).task, undefined); assert.equal(read({ ...d.task, k: 1e9 }).task.k, c.level.task.track.length - 1);
  assert.equal(K.cleanRun({ seed: 1, tier: 1, job: { id: 'pumps', pay: 'gold' } }).job, null); assert.deepEqual(K.cleanRun(JSON.parse(JSON.stringify(K.packRun(c.run)))).job, c.run.job);
});
test('coming back to a floor shows how far the cart has got', () => {
  const [H, G] = party('cart'); H.enter(2); G.enter(2); run([H, G], 0.4); const T = H.level.task; H.p.safe = 1e9; G.enter(0); run([H, G], 0.4); clear(H); run([H, G], 3, () => { clear(H); beside(H, 0.8); }); assert.ok(T.k > 3);
  G.enter(2); run([H, G], 0.5, () => { clear(H); }); const o = G.level.task.at; assert.ok(Math.hypot(o.x - T.at.x, o.y - T.at.y) < 0.8); assert.ok(G.level.task.k > 3); roll(T, 0); assert.equal(T.at.x, T.track[0][0] + 0.5);
});
