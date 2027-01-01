// The Deep Seam, floors 13 to 16: pit props and the roof they hold up, the night shift, the Mole and the Contractor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero, modernise } from '../src/game/hero.js';
import { hurtMonster, alive } from '../src/game/combat.js';
import { makeMonster, locals, under } from '../src/game/monsters.js';
import { generateFloor, FLOORS } from '../src/game/mapgen.js';
import { nearestFree, findPath, isFree } from '../src/game/path.js';
import { standing, giveWay, raise } from '../src/game/seam.js';
import { throwStick } from '../src/game/crew.js';
import { ROOF, PILE, DIG, STICK, CHARGE, MOLE, DRILL, HOLDS_UP, span, guise } from '../src/data/seam.js';
import { MONSTERS, floorLevel } from '../src/data/monsters.js';
import { MAX_LEVEL } from '../src/data/classes.js';
import { FIRST, ZONES, zoneOf, nth, likeness } from '../src/data/depth.js';
import { drawMonster } from '../src/render/actors.js';
import { hasProp } from '../src/render/tiles.js';
import { MODELS } from '../src/render/gl/models.js';
import { SOUNDS } from '../src/core/sounds.js';
import { kin } from '../src/ui/ears.js';
import { Controls } from '../src/ui/controls.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const stub = () => { const log = { said: [] }; return { log, banner: (a, b) => log.said.push(`${a}: ${b}`), message: (t) => log.said.push(t), rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {}, hostGone() {} }; };
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s, each) => { for (let t = 0; t < s; t += 1 / 30) { for (const G of [all].flat()) G.update(1 / 30, idle(G)); each?.(t); } };
/** Level 24, with the life that somebody who has spent their points would have. */
const start = (cls = 'marine', more = {}) => { const h = Object.assign(createHero('T', cls), { level: 24 }, more); h.attrs.vitality = 90; const G = new Game(h, stub()); G.run.lifts.push(5, 9, 13); return G; };
/** Clears a floor down to one empty hall, 20 across, with you in the middle of it. */
const clear = (G) => { const L = G.level; Object.assign(L, { mons: [], traps: [], objs: [], born: [], areas: [], falls: [], piles: [], vaults: [] }); L.tiles.fill(0); L.block.fill(0); for (let y = 20; y < 40; y++) for (let x = 20; x < 40; x++) L.tiles[y * L.w + x] = 1; Object.assign(G.p, { x: 30.5, y: 30.5, safe: 0 }); G.flowAt = ''; return L; };
const hall = (floor = 15, cls) => { const G = start(cls); G.enter(floor); return { G, L: clear(G) }; };
const put = (G, key, x, y = 30.5, more = {}) => { const m = makeMonster(key, G.level.mlvl, x, y); Object.assign(m, { id: ++G.ids.n, state: 'chase' }, more); G.level.mons.push(m); return m; };
const prop = (G, x, y = 30, seed = 0.5) => { const L = G.level, o = { type: 'timber', x: x + 0.5, y: y + 0.5, r: 0.3, solid: true, seed, i: L.objs.length }; L.objs.push(o); L.block[y * L.w + x] = 1; return o; };
const heal = (G) => () => { G.p.life = G.S.maxLife; };
const NEW = ['canary', 'birdcage', 'hewer', 'shotfirer', 'pony', 'timberman', 'mole', 'contractor'];

// ---------- the floors ----------
test('four floors of the old mine, every one of them held up by props, and all of it can be drawn', () => {
  assert.equal(FLOORS, 20); assert.equal(FIRST, 21); assert.equal(zoneOf(13), 3); assert.equal(ZONES[3].boss, 'contractor'); const types = new Set(), props = {};
  for (let s = 1; s <= 30; s++) for (let f = 13; f <= 16; f++) {
    const L = generateFloor(f, s * 7919), all = L.objs.filter((o) => o.type === 'timber'); (props[f] ||= []).push(all.length); for (const o of L.objs) types.add(o.type); assert.equal(L.zone, 3); assert.ok(!L.slum && L.clock === -1 && !L.water.some(Boolean));
    for (const o of all) { assert.equal(L.block[(o.y | 0) * L.w + (o.x | 0)], 1); assert.ok(Math.hypot(o.x - L.start.x, o.y - L.start.y) > span(o), 'you never arrive under loose roof'); }
  }
  for (const f in props) assert.ok(Math.min(...props[f]) >= 5, `floor ${f}: ${Math.min(...props[f])} props`); const mean = (f) => props[f].reduce((a, b) => a + b, 0) / props[f].length; assert.ok(mean(15) > mean(13) * 1.5, 'Bad Ground is the worst of them');
  for (const t of ['timber', 'lode', 'main', 'manger']) assert.ok(types.has(t), t); for (const t of types) if (!['npc', 'portal', 'crack'].includes(t)) assert.ok(hasProp(t), `${t} in Classic 2D`); for (const t of types) assert.ok(K.PROPS.includes(t) || ['up', 'down'].includes(t), `${t} in co-op`);
  for (const m of ['timber', 'splinters', 'lode', 'main', 'manger', 'straw', 'mound', 'dynamite', 'drillBit', 'breach']) assert.ok(MODELS[m], m);
});
test('Overtime moved down, and never borrows the look of the Deep Seam without its props', () => {
  for (let f = FIRST; f < FIRST + 20; f++) if (zoneOf(f) === 3) assert.ok(generateFloor(f, 11).objs.some((o) => o.type === 'timber'), `Overtime ${nth(f)}, shaped like ${likeness(f)}`);
  assert.equal(new Set(Array.from({ length: 20 }, (_, i) => zoneOf(FIRST + i))).size, 5, 'all five zones take a turn');
});
test('a character from before the Deep Seam loses nothing', () => {
  const old = (more) => { const h = createHero('Old', 'marine'); Object.assign(h, { zones: 3, level: 45, tierUnlocked: 3 }, more.hero); Object.assign(h.run, more.run); const c = JSON.parse(JSON.stringify(h)); modernise(c); return c; }, all = { foreman3: true, officer3: true, board3: true };
  // In Overtime, with a body down there
  const a = old({ hero: { deep: 6, quests: { ...all, over: true } }, run: { tier: 3, over: true, lifts: [13, 14, 17], met: 17, cleared: { foreman: true, officer: true, board: true }, corpses: [{ floor: 14, x: 4, y: 4, items: {} }, { floor: 12, x: 9, y: 9, items: {} }] } });
  assert.deepEqual(a.run.lifts, [21, 22, 25]); assert.equal(a.run.met, 25); assert.equal(a.deep, 6); assert.equal(a.tierUnlocked, 3); assert.equal(a.quests.over, true); assert.deepEqual(a.run.corpses.map((c) => c.floor), [0, 12]); const G = new Game(a, stub()); assert.ok(G.reachable(21) && G.reachable(25)); G.enter(22); assert.equal(G.level.floor, 22);
  // The Board was beaten on Midnight: Overtime stays open, and the new floors are open too
  const b = old({ hero: { quests: all }, run: { tier: 3, lifts: [1, 5, 9, 11], cleared: { foreman: true, officer: true, board: true } } }); assert.equal(b.quests.over, true); assert.deepEqual(b.run.lifts, [1, 5, 9, 11, 13]); const H = new Game(b, stub()); assert.ok(H.reachable(13)); assert.ok(!H.reachable(FIRST), 'but this shaft still has the Contractor on it'); assert.equal(H.worked, undefined);
  // The Board was beaten on Threat Level 1: the second one stays unlocked
  const c = old({ hero: { tierUnlocked: 2, quests: { foreman1: true, officer1: true, board1: true } }, run: { tier: 2, lifts: [1], cleared: {} } }); assert.equal(c.tierUnlocked, 2); assert.ok(!c.quests.over); assert.deepEqual(c.run.lifts, [1]); const again = JSON.parse(JSON.stringify(c)); modernise(again); assert.deepEqual(again, c, 'only done once');
});
test('you are the right level for it on the way down, and there is room to grow into it', () => {
  assert.equal(MAX_LEVEL, 70); for (let f = 13; f <= 16; f++) { assert.ok(floorLevel(f, 1) >= 19 && floorLevel(f, 1) <= 24); assert.ok(locals(f).length >= 5, `floor ${f}`); } assert.ok(locals(13).every((e) => e.key !== 'pony'), 'the ponies start at the Stables');
});

// ---------- the roof ----------
test('break a prop and the roof creaks, then comes down on whoever is under it, and hurts them more than you', () => {
  const { G, L } = hall(), o = prop(G, 33), m = put(G, 'hewer', 34.5, 31.5, { stun: 99 }), far = put(G, 'hewer', 38.5, 38.5, { stun: 99 }); G.p.x = 32.5; G.dent(o, 99); assert.equal(o.type, 'rubble'); assert.equal(L.falls.length, 1); assert.ok(L.areas.some((a) => a.marker), 'you are shown where');
  run(G, ROOF.warn * 0.8); assert.equal(G.p.life, G.S.maxLife); assert.equal(m.life, m.maxLife); assert.ok(L.piles.length === 0); let least = G.S.maxLife; run(G, 0.6, () => { least = Math.min(least, G.p.life); });
  const mine = 1 - least / G.S.maxLife, its = 1 - m.life / m.maxLife; assert.ok(mine > 0.05 && mine < 0.4, `you lost ${mine}`); assert.ok(its > mine * 1.5, `it lost ${its} and you ${mine}`); assert.equal(far.life, far.maxLife); assert.ok(m.stun > 0);
});
test('you have time to walk out from under it, and a dash is not needed', () => {
  const { G } = hall(), o = prop(G, 31, 30, 0.99); G.dent(o, 99); const out = span(o) + 0.5; let t = 0; while (Math.hypot(G.p.x - o.x, G.p.y - o.y) < out && t < 3) { G.update(1 / 30, { ...idle(G), move: { x: -1, y: 0 } }); t += 1 / 30; } assert.ok(t < ROOF.warn * 0.8, `${t} seconds`); run(G, 2); assert.ok(G.p.life >= G.S.maxLife - 0.01);
});
test('the stones block the way and the view, never land on anybody, and slump by themselves', () => {
  const { G, L } = hall(), m = put(G, 'timberman', 35.5, 30.5, { stun: 99 }); giveWay(G, 33.5, 30.5, 2.4); run(G, ROOF.warn + 0.1, heal(G)); assert.ok(L.piles.length >= 6 && L.piles.length <= PILE.most, String(L.piles.length));
  for (const q of L.piles) { assert.equal(L.block[(q.y | 0) * L.w + (q.x | 0)], 2); assert.ok(!isFree(L, q.x, q.y, 0.2)); for (const e of [G.p, m]) assert.ok(Math.hypot(e.x - q.x, e.y - q.y) >= PILE.gap - 0.01); } assert.ok(isFree(L, G.p.x, G.p.y, 0.3));
  run(G, PILE.time * 1.1, heal(G)); assert.ok(L.piles.every((q) => !standing(q))); assert.ok(!L.block.includes(2)); assert.ok(L.piles.length, 'what is left stays on the floor to look at');
});
test('bring down every prop on a floor and you can still get everywhere once the stones have slumped', () => {
  for (let seed = 1; seed <= 8; seed++) for (const f of [14, 15, 16]) {
    const G = start(); G.run.seed = seed * 7919; G.enter(f); const L = G.level; L.mons = []; L.traps = []; G.p.safe = 1e9; for (const o of L.objs.filter((v) => v.type === 'timber')) G.dent(o, 99); run(G, ROOF.warn + 0.2); const ways = L.objs.filter((v) => ['lift', 'down', 'up', 'sealed', 'chest'].includes(v.type) && !v.rich);
    assert.ok(L.piles.length > 20); for (const o of ways) assert.ok(L.piles.every((q) => Math.hypot(q.x - o.x, q.y - o.y) >= 1.5), `${o.type} is buried`); run(G, PILE.time * 1.1); for (const o of ways) { const q = nearestFree(L, o.x, o.y, 0.3); assert.ok(findPath(L, G.p.x, G.p.y, q.x, q.y), `seed ${seed} floor ${f}: ${o.type}`); }
  }
});
test('you can aim at a prop, so it breaks when you mean it to', () => {
  const { G, L } = hall(), o = prop(G, 33), page = { zoom: 1, labels: [], toPage: (x, y, z = 0) => ({ x: (x - y) * 32, y: (x + y) * 16 - z }), toWorld: (x, y) => ({ x: (x / 32 + y / 16) / 2, y: (y / 16 - x / 32) / 2 }) }; L.seen.fill(1); run(G, 0.1);
  const at = page.toPage(o.x, o.y, 30), input = { device: 'mouse', keys: new Set(), hits: new Set(), pad: { on: false, held: [], hit: [], l: {}, r: {} }, mouse: { ...at, left: true, leftHit: true, right: false, shift: true }, walk: () => null, touch() {} }, c = new Controls(input, page);
  for (let i = 0; i < 200 && o.type === 'timber'; i++) { G.update(1 / 30, c.read(G, 1 / 30, false)); if (i === 2) assert.equal(c.eyed, o, 'the ring shows how far the roof will come down'); G.p.life = G.S.maxLife; } assert.equal(o.type, 'rubble');
});

// ---------- the night shift ----------
test('a Canary that sees you tells everybody, once', () => {
  const { G } = hall(), pack = {}, a = put(G, 'canary', 35.5, 30.5, { state: 'sleep', pack }), b = put(G, 'canary', 36, 30.5, { state: 'sleep', pack }), h = put(G, 'hewer', 38.5, 35.5, { state: 'sleep' }); run(G, 2.5, heal(G)); for (const m of [a, b, h]) assert.notEqual(m.state, 'sleep'); assert.equal(pack.told, true); assert.equal([a, b].filter((m) => m.tell).length, 1);
});
test('a Birdcage keeps letting them out, and there is an end to it', () => {
  const { G, L } = hall(), c = put(G, 'birdcage', 36.5); let most = 0; run(G, 30, () => { G.p.life = G.S.maxLife; most = Math.max(most, L.mons.filter((m) => m.key === 'canary').length); }); assert.ok(most >= 3 && most < 14, String(most)); hurtMonster(G, c, { phys: 1e6 }, { src: 'player' }); run(G, 0.2); assert.ok(!L.mons.includes(c));
});
test('a Collier that is cut off digs its way through, faster than waiting', () => {
  const { G, L } = hall(); for (let y = 20; y < 40; y++) if (y !== 30) L.tiles[y * L.w + 33] = 0; const m = put(G, 'hewer', 36.5), q = { x: 33.5, y: 30.5, t: PILE.time, s: 0.5, born: G.time }; L.block[30 * L.w + 33] = 2; L.piles.push(q); let at = null, dug = false; run(G, 8, (t) => { G.p.life = G.S.maxLife; dug ||= m.state === 'dig'; if (at === null && !standing(q)) at = t; }); assert.ok(dug); assert.ok(at !== null && at < PILE.time / 2, String(at)); assert.ok(DIG.rate > 1);
});
test('a Shotfirer’s dynamite gives you time to move, takes props down, and does not care who it works with', () => {
  const { G, L } = hall(), s = put(G, 'shotfirer', 36.5, 30.5, { stun: 99 }), m = put(G, 'hewer', 31.5, 31.5, { stun: 99 }), o = prop(G, 30, 32); G.p.y = 30.2; throwStick(G, s, { x: 30.8, y: 31.2 }, 0); run(G, STICK.fuse * 0.8); assert.equal(G.p.life, G.S.maxLife); assert.ok(L.areas.some((a) => a.marker)); let least = 1e9; run(G, 1.2, () => { least = Math.min(least, G.p.life); });
  assert.ok(least < G.S.maxLife, 'you'); assert.ok(m.life < m.maxLife, 'its friends'); assert.equal(o.type, 'rubble', 'the prop');
});
test('a Pit Pony warns you, runs in a straight line, and sees stars if it meets the wall', () => {
  const { G } = hall(), m = put(G, 'pony', 26.5, 30.5, { bolt: 0 }), seen = []; G.p.x = 33.5; run(G, 4, () => { G.p.life = G.S.maxLife; if (seen.at(-1) !== m.state) seen.push(m.state); if (m.state === 'rush' && m.x > 28) G.p.y = 37; }); assert.ok(seen.indexOf('aim') >= 0 && seen.indexOf('rush') === seen.indexOf('aim') + 1, seen.join());
  const { G: H } = hall(), n = put(H, 'pony', 34.5, 30.5, { bolt: 0 }); H.p.x = 39.2; let dazed = 0; run(H, 3, () => { H.p.life = H.S.maxLife; if (n.state === 'rush') H.p.y = 24; dazed = Math.max(dazed, n.stun || 0); }); assert.ok(dazed > CHARGE.daze * 0.8, `dazed for ${dazed}`);
});
test('a Timberman holds the roof up, so mind where you are when it dies', () => {
  const { G, L } = hall(), m = put(G, 'timberman', 33.5), h = put(G, 'hewer', 34.5, 31.5, { stun: 99 }); hurtMonster(G, m, { phys: 1e7 }, { src: 'player' }); assert.equal(L.falls.length, 1); assert.equal(L.falls[0].r, HOLDS_UP); run(G, ROOF.warn + 0.2, heal(G)); assert.ok(h.life < h.maxLife * 0.7);
});
test('the Mole goes under the floor where nothing can touch it, except the roof', () => {
  const { G, L } = hall(14), m = put(G, 'mole', 33.5), h = put(G, 'hewer', 38.5, 38.5, { state: 'sleep' }); run(G, 1, heal(G)); assert.ok(m.told); assert.ok(MOLE.tell > 10); assert.notEqual(h.state, 'sleep', 'it tells on you'); L.mons = [m]; m.out = 0; m.state = 'chase'; run(G, 0.3, heal(G)); assert.ok(under(m) && m.hidden); const life = m.life; hurtMonster(G, m, { phys: 500 }, { src: 'player' }); assert.equal(m.life, life);
  let up = false; run(G, 6, () => { G.p.life = G.S.maxLife; up ||= !m.hidden; }); assert.ok(up, 'it comes up again'); m.out = 0; m.state = 'chase'; m.stun = 0; m.cd = 9; G.p.x = 24.5; run(G, 0.3); assert.ok(m.hidden); giveWay(G, m.x, m.y, 6); L.falls[0].t = 0.01; run(G, 0.1); assert.ok(!m.hidden); assert.ok(m.stun > 1.5, 'and lies there for a while'); assert.ok(m.life < life);
});

// ---------- the Contractor ----------
test('the drill is armoured in front and soft behind', () => {
  const { G } = hall(16), m = put(G, 'contractor', 34.5), hit = (x, stun = 0) => { Object.assign(m, { life: m.maxLife, face: 0, stun }); G.p.x = x; let sum = 0; for (let i = 0; i < 60; i++) { m.life = m.maxLife; hurtMonster(G, m, { phys: 100 }, { src: 'player' }); sum += m.maxLife - m.life; } return sum / 60; }; const front = hit(36.8), back = hit(32.2); assert.ok(back > front * 2.5, `${front} in front, ${back} behind`); assert.ok(hit(36.8, 3) > front * 2.5, 'when it is stuck, all of it is soft');
});
test('its charge goes through props and brings the roof down behind it, and solid rock stops it dead', () => {
  const { G, L } = hall(16), m = put(G, 'contractor', 27.5, 30.5, { special: 0, turn: 0 }), o = prop(G, 31); G.p.x = 36.5; const seen = new Set(); let stuck = 0; run(G, 5, () => { seen.add(m.state); G.p.life = G.S.maxLife; if (m.state === 'rush') G.p.y = 24.5; if (m.state === 'stuck') stuck = Math.max(stuck, m.stun); });
  for (const s of ['aim', 'rush', 'stuck']) assert.ok(seen.has(s), [...seen].join()); assert.equal(o.type, 'rubble'); assert.ok(stuck > DRILL.stuck * 0.8); assert.ok(L.piles.length > 0); assert.ok(G.ui.log.said.some((s) => /stuck/.test(s)) || G.warned.drill);
});
test('a fall of roof jams it, and its crew puts props back up while there is anything to hold up', () => {
  const { G, L } = hall(16), m = put(G, 'contractor', 33.5); giveWay(G, 33.5, 30.5, 2.4); L.falls[0].t = 0.01; run(G, 0.1, heal(G)); assert.equal(m.state, 'stuck'); assert.ok(m.stun > DRILL.jam * 0.8); assert.ok(m.life < m.maxLife);
  const all = [24, 26, 28].map((x) => prop(G, x, 24)); for (const o of all) G.dent(o, 99); run(G, 16, () => { heal(G)(); G.p.safe = 9; m.special = 9; m.life = m.maxLife; }); assert.ok(all.every((o) => o.type === 'rubble')); m.stun = 0; m.state = 'chase'; m.life = m.maxLife * 0.6; run(G, 3, () => { heal(G)(); G.p.safe = 9; }); assert.ok(m.phase >= 1); assert.ok(all.some((o) => o.type === 'timber'), 'they put some back'); assert.ok(L.mons.length > 2, 'the night shift came with them');
  const p = all.find((o) => o.type === 'timber'); assert.equal(L.block[(p.y | 0) * L.w + (p.x | 0)], 1); assert.equal(raise(G, p), false, 'it is already up');
});
test('Tools Down: the drill leaves a hole where the door was, and it leads somewhere warm', () => {
  const G = start(); G.enter(16); G.p.safe = 1e9; const m = G.level.mons.find((q) => q.def.boss); assert.equal(m.key, 'contractor'); assert.equal(guise(G.level.objs.find((o) => o.type === 'sealed'), G), 'sealed'); assert.equal(G.hero.tierUnlocked, 1); hurtMonster(G, m, { phys: 1e9 }, { src: 'player' }); run(G, 1); assert.equal(G.hero.tierUnlocked, 1, 'there is one more boss now'); assert.ok(G.run.cleared.contractor); assert.ok(G.ui.log.said.some((s) => /^Tools Down/.test(s))); const door = G.level.objs.find((o) => o.type === 'down'); assert.equal(guise(door, G), 'breach', 'the door has gone, and there is a hole'); assert.ok(hasProp('breach')); assert.ok(G.ui.log.said.some((s) => /warm down there/.test(s))); G.interact(door); assert.equal(G.level.floor, 17);
});

// ---------- what you see and hear, and friends ----------
test('every one of them can be drawn in Classic 2D, whatever it is doing, and in 3D', () => {
  const ctx = new Proxy({}, { get: (t, k) => t[k] ?? (() => ({ addColorStop() {}, width: 1 })), set: (t, k, v) => { t[k] = v; return true; } });
  for (const key of NEW) for (const state of ['sleep', 'chase', 'wind', 'aim', 'rush', 'dig', 'stuck', 'slam', 'call']) for (const face of [0.3, 2.4, 4.4]) { const m = Object.assign(makeMonster(key, 20, 5, 5), { state, face, t: 0.3 }); drawMonster(ctx, 0, 0, m, 1.7); assert.ok(MONSTERS[key].look); }
  for (const m of ['canaryBody', 'birdcage', 'hewTorso', 'shotTorso', 'ponyBody', 'timTorso', 'moleTorso', 'drillCar', 'conTorso']) assert.ok(MODELS[m], m);
});
test('every monster in the game has a voice', () => { for (const key in MONSTERS) { const k = kin({ def: MONSTERS[key] }); for (const n of [`alert_${k}`, `voice_${k}`]) assert.ok(SOUNDS[n], `${key}: ${n}`); } });
const joinTo = (H) => { const hero = Object.assign(createHero('Friend', 'psion'), { level: 24 }), [a, b] = pair(); H.party ||= new Host(H); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, idle(H)); const w = b.drain().find((m) => m[0] === 'welcome'), G = new Game(hero, stub(), (g) => new Guest(g, b, w[1])); run([H, G], 0.3); return G; };
test('in co-op the roof comes down once, in the same place for everybody, and each of you pays for your own mistakes', () => {
  const H = start(), G = joinTo(H), all = [H, G]; for (const X of all) X.enter(15); run(all, 0.4); const o = G.level.objs.find((v) => v.type === 'timber'), twin = H.level.objs.find((v) => v.i === o.i); for (const X of all) { X.level.mons = []; X.level.traps = []; X.p.safe = 1e9; }
  const at = nearestFree(G.level, o.x + 1, o.y, 0.3); Object.assign(G.p, { x: at.x, y: at.y }); run(all, 0.3); G.live(true); G.breakProp(o); G.live(false); run(all, 0.3); assert.equal(twin.type, 'rubble'); for (const X of all) assert.equal(X.level.falls.length, 1); G.p.safe = 0; const was = G.p.life; let least = was; run(all, ROOF.warn + 0.3, () => { least = Math.min(least, G.p.life); });
  assert.ok(least < was, 'whoever is under it is hurt'); const tiles = (X) => X.level.piles.filter(standing).map((q) => `${q.x},${q.y}`).sort(); assert.ok(tiles(H).length > 0); assert.deepEqual(tiles(G), tiles(H)); G.p.safe = 1e9; run(all, PILE.time * 1.1 + 0.5); for (const X of all) { assert.equal(tiles(X).length, 0); assert.ok(!X.level.block.includes(2)); }
});
test('a friend who arrives late finds the same stones in the way, and sees the Mole go under', () => {
  const H = start(); H.party = new Host(H); H.enter(14); H.p.safe = 1e9; H.level.mons = []; const o = H.level.objs.find((v) => v.type === 'timber'); H.dent(o, 99); run(H, ROOF.warn + 0.3); const n = H.level.piles.filter(standing).length; assert.ok(n > 0); const G = joinTo(H); G.enter(14); G.p.safe = 1e9; run([H, G], 0.5); assert.equal(G.level.piles.filter(standing).length, n); assert.equal(G.level.objs.find((v) => v.i === o.i).type, 'rubble');
  const m = put(H, 'mole', H.p.x + 3, H.p.y, { out: 0 }); H.level.born.push(m); H.level.mons = []; run([H, G], 0.8); const twin = G.level.mons.find((q) => q.key === 'mole'); assert.ok(twin); let same = 0, hid = 0; run([H, G], 4, () => { hid += twin.hidden ? 1 : 0; same += Boolean(twin.hidden) === Boolean(m.hidden) ? 1 : 0; }); assert.ok(hid > 5, 'it is seen to go under'); assert.ok(same > 80, String(same)); assert.ok(alive(m));
});
