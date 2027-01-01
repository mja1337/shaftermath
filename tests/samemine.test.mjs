// A contract keeps your mine: the rooms, the map you have uncovered, lifts, dead bosses, bodies and beacons, alone and with friends.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero, cleanShift, newRun } from '../src/game/hero.js';
import { generateFloor } from '../src/game/mapgen.js';
import { rollItem } from '../src/game/items.js';
import { hurtPlayer } from '../src/game/combat.js';
import { deskPanel } from '../src/ui/shift.js';
import { RULES, ruleSum } from '../src/data/rules.js';
import { rulesOn, shiftOf } from '../src/data/overtime.js';
import { jobFloors } from '../src/data/contracts.js';
import { FOLK } from '../src/data/folk.js';
import { FLOORS } from '../src/data/depth.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const stub = () => { const said = []; return { said, banner() {}, message: (t) => said.push(t), rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {}, hostGone() {} }; };
const everyone = { folk: Object.keys(FOLK) }; // nobody left to rescue, so no floor is dug again for them
const start = (more = {}) => new Game(Object.assign(createHero('Sam', 'marine'), everyone, more), stub());
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s) => { for (let t = 0; t < s; t += 1 / 30) for (const G of all) G.update(1 / 30, idle(G)); };
const job = (id, zone = 0, rules = ['rush']) => ({ id, zone, pay: 'cash', big: false, rules });
/** What a floor is made of, without the contract's own things and the shrine. */
const shape = (L) => JSON.stringify([[...L.tiles], L.objs.filter((o) => !['pump', 'haul', 'box', 'shrine', 'corpse', 'portal'].includes(o.type)).map((o) => [o.type, o.x, o.y])]);
const seen = (L) => L.explored.reduce((a, b) => a + b, 0);
const walk = (G, f) => { G.enter(f); G.p.safe = 1e9; G.level.explored.fill(1, 0, 900); return G.level; };

test('a twist only adds to a floor: every room, wall, prop and hazard stays where it was', () => {
  for (const id of Object.keys(RULES)) for (let f = 1; f <= FLOORS; f++) for (const seed of [5, 77, 4242]) {
    const a = generateFloor(f, seed), b = generateFloor(f, seed, ruleSum([id])), tag = `${id}, floor ${f}, seed ${seed}`, all = new Set(b.objs.map((o) => JSON.stringify(o)));
    assert.deepEqual(b.tiles, a.tiles, tag); assert.deepEqual(b.start, a.start, tag); assert.ok(a.objs.every((o) => all.has(JSON.stringify(o))), tag); assert.deepEqual(b.traps.slice(0, a.traps.length), a.traps, tag);
  }
  let plain = 0, twice = 0, chests = 0; for (let f = 1; f <= FLOORS; f++) for (let s = 1; s < 9; s++) { plain += generateFloor(f, s).traps.length; twice += generateFloor(f, s, ruleSum(['inspection'])).traps.length; const n = (L) => L.objs.filter((o) => o.type === 'chest').length; chests += n(generateFloor(f, s, ruleSum(['sleepers']))) - n(generateFloor(f, s)); }
  assert.ok(twice > plain * 1.7 && twice < plain * 2.2, `${plain} hazards became ${twice}`); assert.ok(chests / (FLOORS * 8) > 1, 'and there are more chests');
});

test('the second contract is in the same mine, with the map, lifts, bosses, body and beacon as you left them', () => {
  const G = start(); G.takeJob(1, job('pumps')); const seed = G.run.seed, was = {}; assert.ok(seed);
  for (const f of [1, 2, 3, 4]) { const L = walk(G, f); was[f] = { L, map: seen(L), shape: shape(L) }; L.mons = []; }
  G.run.lifts.push(2, 3); G.run.cleared.foreman = true; G.run.job.done = [1, 2, 3]; const body = { floor: 3, x: G.p.x, y: G.p.y, items: {} }; G.run.corpses = [body];
  G.enter(2); const it = rollItem({ ilvl: 5, rarity: 'rare' }); G.scatter([{ kind: 'item', it }], G.p.x, G.p.y); run([G], 1); G.hero.beacons = 1; G.openBeacon(); G.enter(0); const shift = shiftOf(G.run), board = G.offers(1);
  G.takeJob(1, job('cart', 0, ['inspection'])); assert.equal(G.run.seed, seed); assert.notEqual(shiftOf(G.run), shift); assert.equal(G.level.floor, 0); assert.equal(G.run.job.id, 'cart'); assert.deepEqual(G.run.job.done, []); assert.notDeepEqual(G.offers(1), board);
  assert.deepEqual([...G.run.lifts].sort(), [1, 2, 3]); assert.equal(G.run.cleared.foreman, true); assert.equal(G.bodies[0], body); assert.equal(body.floor, 3); assert.equal(Object.keys(G.portals).length, 1); assert.match(G.ui.said.at(-1), /Your mine is as you left it, and floors 2 and 3 have filled up again/);
  for (const f of [1, 2, 3, 4]) {
    G.enter(f); const L = G.level; assert.ok(seen(L) >= was[f].map, `floor ${f}: the map is still there`); assert.deepEqual([...L.tiles], JSON.parse(was[f].shape)[0], `floor ${f}: and so are the rooms`);
    if (f === 4) { assert.equal(L, was[4].L, 'a floor the contract has nothing to do with is left alone'); assert.equal(L.mons.length, 0); } else assert.ok(L.mons.length > 5, `floor ${f} has filled up again`);
    assert.equal(Boolean(L.task), f === 2 || f === 3); if (f === 1) assert.ok(!L.objs.some((o) => o.type === 'pump'), 'the old job is gone');
  }
  G.enter(2); assert.ok(G.level.items.some((g) => g.it === it), 'what you left on the ground is still there'); assert.ok(G.level.objs.some((o) => o.type === 'portal')); G.enter(3); assert.ok(G.level.objs.some((o) => o.type === 'corpse'));
});

test('the twist of a contract is on its own floors, and that of a daily shift everywhere', () => {
  const G = start(); G.takeJob(1, job('cart', 0, ['blackout'])); for (let f = 1; f <= 4; f++) assert.deepEqual(rulesOn(G.run, f), jobFloors(G.run.job).includes(f) ? ['blackout'] : []);
  G.enter(1); const light = G.light; G.enter(2); assert.ok(G.light < light); G.dailyShift(1, '2027-01-01'); for (let f = 1; f <= 4; f++) assert.equal(rulesOn(G.run, f).length, 2);
  G.newShift(1, ['rush']); assert.deepEqual(rulesOn(G.run, 4), ['rush']);
});

test('a contract elsewhere goes to the mine you have there, and a new mine is only dug when you ask', () => {
  const G = start({ tierUnlocked: 2 }), h = G.hero, one = G.run.seed; G.run.lifts.push(3); walk(G, 2); G.enter(0);
  G.takeJob(2, job('pumps')); const two = G.run.seed; assert.notEqual(two, one); assert.equal(h.mines[1].seed, one); G.run.lifts.push(4);
  G.takeJob(1, job('boxes')); assert.equal(G.run.seed, one); assert.ok(G.run.lifts.includes(3)); assert.equal(h.mines[2].seed, two); assert.ok(seen(G.floorAt(2)) >= 800, 'the map too'); G.takeJob(2, job('cart')); assert.equal(G.run.seed, two); assert.ok(G.run.lifts.includes(4));
  G.newShift(2); assert.notEqual(G.run.seed, two); assert.ok(!G.run.lifts.includes(4)); assert.equal(G.run.job, null);
  G.dailyShift(1, '2027-01-01'); walk(G, 1); G.dailyShift(1, '2027-01-01'); assert.ok(seen(G.floorAt(1)) < 200, 'a daily shift always starts in the dark'); const t = JSON.stringify(G.run); G.takeJob(1, { id: 'nonsense' }); assert.equal(JSON.stringify(G.run), t);
});

test('a contract is still a new shift: the one promoted for killing you turns up, and somebody new can be found', () => {
  const G = start(); G.takeJob(1, job('pumps', 0)); G.enter(4); const m = G.level.mons.find((q) => !q.def.boss && q.def.speed); G.p.safe = 0; hurtPlayer(G, { phys: 1e7 }, m); G.respawn(); const s = G.hero.star; assert.ok(s && s.floor === 4); const L = G.level; G.enter(0);
  assert.equal(G.stars(4).length, 0); G.takeJob(1, job('cart')); assert.equal(G.stars(4).length, 1); G.enter(4); assert.ok(G.level !== L && G.level.mons.some((q) => q.star === s.id)); assert.ok(G.level.objs.some((o) => o.type === 'corpse'));
  const N = start({ folk: [] }); N.takeJob(1, job('pumps')); const a = N.hero.search; N.takeJob(1, job('pumps')); assert.notEqual(N.hero.search.seed, a.seed);
});

test('shifts from before this still work, and a strange save cannot hurt', () => {
  const old = newRun(1); delete old.shift; assert.equal(shiftOf(old), old.seed); for (const shift of [undefined, null, 'x', -4, NaN, {}]) assert.equal(cleanShift({ ...newRun(1), shift }).shift, 0);
  const h = createHero('Old', 'psion'); h.run.job = { id: 'pumps', zone: 0, pay: 'cash', big: false, done: [1] }; h.run.rules = ['inspection']; delete h.run.shift; const G = new Game(JSON.parse(JSON.stringify(h)), stub()), seed = G.run.seed; G.enter(1); assert.ok(G.level.task.done); G.enter(0); G.takeJob(1, job('boxes')); assert.equal(G.run.seed, seed);
  const again = new Game(JSON.parse(JSON.stringify(G.hero)), stub()); assert.equal(shiftOf(again.run), shiftOf(G.run)); assert.equal(again.run.job.id, 'boxes');
});

test('Dot says that the mine stays, and what a new one would cost', () => {
  const html = (G, more = {}) => deskPanel({ line: 'Hello', pad: false, desk: 'job', offer: 0, tier: undefined, ...more }, G).replace(/<[^>]+>/g, ' ');
  const G = start({ tierUnlocked: 2 }); assert.match(html(G), /Your mine stays as it is, map and all\. /); G.run.lifts.push(2); assert.match(html(G), /map and all\. A new one closes the lifts you found\. /);
  G.run.job = { id: 'pumps', zone: 0, pay: 'cash', big: false, done: [1] }; G.run.corpses = [{ floor: 2, x: 1, y: 1 }]; assert.match(html(G), /Your mine stays, but this drops the contract you are on\. A new one also closes the lifts you found\. /);
  assert.match(html(G, { tier: 2 }), /Starting brings your body up to town/); G.changeMine(2); assert.match(html(G, { tier: 1 }), /Both mines stay, but this drops the contract you had there\. A new one also closes the lifts you found\./);
  const B = start(); assert.ok(!/bosses/.test(html(B))); B.run.cleared.foreman = true; assert.match(html(B), /map and all\. A new one brings the bosses back\./); B.run.lifts.push(2); assert.match(html(B), /A new one closes the lifts you found and brings the bosses back\./);
  G.dailyShift(1, '2027-01-01'); assert.match(html(G, { tier: 1 }), /Your mine stays, but this drops the contract you had there and ends the daily shift you are on/);
});

test('with friends the mine stays the same for everyone, and so does what each has uncovered', () => {
  const H = start(); H.party = new Host(H); const join = (name, cls) => { const hero = Object.assign(createHero(name, cls), everyone), [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, idle(H)); const w = b.drain().find((m) => m[0] === 'welcome'), G = new Game(hero, stub(), (g) => new Guest(g, b, w[1])); run([H, G], 0.2); return G; };
  const A = join('Ann', 'psion'), B = join('Bo', 'engineer'), all = [H, A, B]; H.takeJob(1, job('pumps')); run(all, 0.5); const seed = H.run.seed, maps = {};
  for (const f of [1, 2, 4]) { for (const G of all) { G.enter(f); } run(all, 0.5); for (const G of all) { assert.equal(G.level.floor, f); G.p.safe = 1e9; } A.level.explored.fill(1, 0, 900); maps[f] = seen(A.level); } const four = A.level; B.hero.beacons = 1; B.openBeacon(); run(all, 0.3); H.run.lifts.push(2); H.party.tell('lift', 2); H.enter(0); run(all, 0.3);
  H.takeJob(1, job('cart', 0, ['sleepers'])); run(all, 0.6); for (const G of all) { assert.equal(G.level.floor, 0, 'everyone is in town'); assert.equal(G.run.seed, seed); assert.equal(shiftOf(G.run), shiftOf(H.run)); assert.equal(G.run.job.id, 'cart'); assert.ok(G.run.lifts.includes(2)); assert.equal(Object.keys(G.portals).length, 1, 'a beacon stays open'); } assert.match(A.ui.said.join('\n'), /The host took a contract.*The mine is the same one/);
  for (const f of [1, 2, 4]) { A.enter(f); run(all, 0.5); assert.equal(A.level.floor, f); assert.ok(seen(A.level) >= maps[f], `floor ${f}`); H.enter(f); run(all, 0.5); assert.deepEqual([...A.level.tiles], [...H.level.tiles]); assert.deepEqual([...A.level.block], [...H.level.block]); assert.equal(A.level.mons.length, H.level.mons.length); assert.deepEqual(A.level.rules, H.level.rules); assert.equal(Boolean(A.level.task), f === 2); } assert.equal(A.level, four);
  H.enter(0); run(all, 0.3); H.newShift(1); run(all, 0.5); for (const G of all) { assert.notEqual(G.run.seed, seed); assert.equal(Object.keys(G.portals).length, 0); } A.enter(1); run(all, 0.5); assert.ok(seen(A.level) < 800, 'a new mine is new');
});
