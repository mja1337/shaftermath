// The Waterworks, floors 5 to 8: what water does, the things that live in it, and the Safety Officer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero, modernise, openLifts, beaten } from '../src/game/hero.js';
import { hurtMonster, hurtPlayer, shoot, surge, alive } from '../src/game/combat.js';
import { makeMonster, spawnFloor, RISE } from '../src/game/monsters.js';
import { generateFloor, FLOORS } from '../src/game/mapgen.js';
import { findPath, nearestFree } from '../src/game/path.js';
import { wetAt, stroke, setTide, splash, WADE, CONDUCT } from '../src/game/water.js';
import { pace } from '../src/game/player.js';
import { makeUnique, makeSetPiece } from '../src/game/items.js';
import { BASES } from '../src/data/bases.js';
import { trapsOnThem, trapsOnUs, HAZARDS, RUIN, SEEP } from '../src/game/traps.js';
import { floorLevel, MONSTERS, pace as strength } from '../src/data/monsters.js';
import { FIRST, zoneOf, bossOf } from '../src/data/depth.js';
import { JOBS, jobFloors, offers, knownJob } from '../src/data/contracts.js';
import { angleDiff } from '../src/core/util.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const stub = () => { const log = { said: [] }; return { log, banner: (a, b) => log.said.push(`${a}: ${b}`), message: (t) => log.said.push(t), rumble() {}, changed() {}, openPanel() {}, save(h) { log.hero = JSON.parse(JSON.stringify(h)); }, died() {}, revived() {}, hostGone() {} }; };
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s, ctl = idle) => { for (let t = 0; t < s; t += 1 / 30) for (const G of [all].flat()) G.update(1 / 30, ctl(G)); };
const start = (cls = 'marine', more = {}) => { const G = new Game(Object.assign(createHero('T', cls), { level: 20 }, more), stub()); G.run.lifts.push(5); return G; };
/** An empty hall, all of it under water unless `dry`. */
const pool = (cls = 'marine', dry = false) => {
  const G = start(cls); G.enter(5); const L = G.level; Object.assign(L, { mons: [], traps: [], objs: [], born: [], areas: [] }); L.block.fill(0); L.water.fill(0);
  for (let y = 8; y < 32; y++) for (let x = 8; x < 32; x++) { L.tiles[y * L.w + x] = 1; L.water[y * L.w + x] = dry ? 0 : 1; } Object.assign(G.p, { x: 20.5, y: 20.5, safe: 1e9 }); G.flowAt = null; return G;
};
const put = (G, key, dx, dy = 0, more = {}) => { const m = makeMonster(key, 1, G.p.x + dx, G.p.y + dy); Object.assign(m, { id: ++G.ids.n, state: 'chase', wake: true, stun: 0, cd: 1e9, pace: strength(G.hero.level, G.level.mlvl, G.run.tier) }, more); G.level.mons.push(m); return m; };
const joinTo = (H) => { const hero = Object.assign(createHero('Friend', 'psion'), { level: 20 }), [a, b] = pair(); H.party = new Host(H); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, idle(H)); const w = b.drain().find((m) => m[0] === 'welcome'), G = new Game(hero, stub(), (g) => new Guest(g, b, w[1])); run([H, G], 0.3); return G; };

// ---------- the floors ----------
test('every floor of the waterworks is wet, but never where you arrive, and the streets above are dry', () => {
  for (let i = 1; i <= 60; i++) for (let f = 1; f <= 8; f++) {
    const L = generateFloor(f, i * 7919), ground = [...L.tiles].reduce((n, t) => n + t, 0), wet = [...L.water].filter((w, k) => w && L.tiles[k]).length / ground;
    if (f < 5) { assert.equal(wet, 0); assert.ok(L.traps.every((t) => ['fire', 'spikes', 'ice', 'steam'].includes(t.kind))); assert.ok(L.kind.every((k) => k < 6 || k === 16)); continue; }
    assert.ok(wet > 0.1 && wet < 0.62, `floor ${f}: ${wet}`); assert.equal(wetAt(L, L.start.x, L.start.y), false); for (const t of L.traps.filter((q) => q.kind === 'live')) assert.ok(wetAt(L, t.x, t.y), 'a cable is only live in water');
    for (const o of L.objs) assert.ok(K.PROPS.includes(o.type) || ['up', 'down'].includes(o.type), o.type);
  }
});
test('the Safety Officer’s tank floods in two steps, always leaves dry ground within reach, and every platform can be walked to', () => {
  for (let i = 1; i <= 30; i++) {
    const L = generateFloor(8, i * 104729), hall = L.rooms.find((r) => r.role === 'boss'), dry = (tide) => { L.tide = tide; const out = []; for (let y = hall.y; y < hall.y + hall.h; y++) for (let x = hall.x; x < hall.x + hall.w; x++) if (L.tiles[y * L.w + x] && !wetAt(L, x, y)) out.push({ x: x + 0.5, y: y + 0.5 }); return out; };
    const n = [dry(0), dry(1), dry(2)]; assert.ok(n[0].length > n[1].length && n[1].length > n[2].length); assert.ok(n[2].length >= 16, `${n[2].length} tiles stay dry`);
    // From anywhere in the tank, the nearest dry spot is less far than you can wade before the charge goes off
    let worst = 0; for (let y = hall.y; y < hall.y + hall.h; y++) for (let x = hall.x; x < hall.x + hall.w; x++) if (L.tiles[y * L.w + x]) worst = Math.max(worst, Math.min(...n[2].map((q) => Math.hypot(q.x - x - 0.5, q.y - y - 0.5)))); assert.ok(worst < 8, `seed ${i}: ${worst}`);
    for (const q of n[2]) { const at = nearestFree(L, q.x, q.y, 0.3); assert.ok(findPath(L, L.start.x, L.start.y, at.x, at.y)); }
  }
});
test('zones, bosses and levels line up', () => {
  assert.deepEqual([1, 4, 5, 8, 9, 12].map(zoneOf), [0, 0, 1, 1, 2, 2]); assert.deepEqual([4, 8, 12, 3, 7, 11].map(bossOf), ['foreman', 'officer', 'board', null, null, null]); assert.equal(FIRST, FLOORS + 1);
  for (let f = 5; f <= 8; f++) { const L = generateFloor(f, f * 31); L.born = []; spawnFloor(L, floorLevel(f, 1)); assert.ok(L.mons.length > 15); const own = L.mons.filter((m) => m.def.floors[0] > 4).length; assert.ok(own > L.mons.length * 0.7, `floor ${f}: ${own} of ${L.mons.length} belong here`); }
});

// ---------- the rules of water ----------
test('wading is slower and can be heard, and dry ground is neither', () => {
  const walk = (dry) => { const G = pool('marine', dry); let heard = 0; const was = G.noise; G.noise = function (r, at) { if (r === WADE.heard) heard++; return was.call(this, r, at); }; const x = G.p.x; run(G, 2, (g) => ({ ...idle(g), move: { x: 1, y: 0 } })); return { far: G.p.x - x, heard }; }, w = walk(false), d = walk(true);
  assert.ok(Math.abs(w.far / d.far - WADE.slow) < 0.05, `${w.far} against ${d.far}`); assert.ok(w.heard >= 3); assert.equal(d.heard, 0);
});
test('the right boots, or half the Dive Team, and water neither slows you nor gives you away', () => {
  const walk = (dress) => { const G = pool(); dress(G.hero); G.refresh(); let heard = 0; const was = G.noise; G.noise = function (r, at) { if (r === WADE.heard) heard++; return was.call(this, r, at); }; return { wade: G.S.wade, pace: pace(G), heard: () => { G.p.stride = 9; splash(G, 1); return heard; } }; };
  const wear = (...its) => (h) => its.forEach((it) => { it.known = true; h.equip[BASES[it.base].slot] = it; });
  const none = walk(() => {}), boots = walk(wear(makeUnique('waders'))), one = walk(wear(makeSetPiece('divers_helm'))), two = walk(wear(makeSetPiece('divers_helm'), makeSetPiece('divers_belt')));
  assert.ok(boots.pace > none.pace * 1.2); assert.equal(boots.heard(), 0); assert.ok(none.heard() > 0); assert.ok(!one.wade); assert.ok(two.wade); assert.equal(two.heard(), 0);
});
test('a miner is slow in water and a nipper is quicker in it than out of it', () => {
  const G = pool(), a = put(G, 'miner', 3), b = put(G, 'nipper', 4); assert.equal(stroke(G.level, a), WADE.slow); assert.ok(stroke(G.level, b) > 1); G.level.water.fill(0); assert.equal(stroke(G.level, a), 1); assert.ok(stroke(G.level, b) <= 1);
});
test('volts run through water into others standing in it, once, and other damage does not', () => {
  const hit = (dmg, dry) => { const G = pool('marine', dry), l = [2, 3.5, 5, 9].map((dx) => put(G, 'miner', dx, 0, { life: 1e6, maxLife: 1e6, stun: 1e9 })); hurtMonster(G, l[0], dmg, { src: 'player' }); return l.map((m) => 1e6 - m.life); };
  const wet = hit({ volt: 100 }, false), dry = hit({ volt: 100 }, true), phys = hit({ phys: 100 }, false);
  assert.ok(wet[0] > 0 && wet[1] > 0); assert.ok(wet[1] < wet[0]); assert.equal(wet[3], 0, 'too far away'); assert.equal(wet[2], 0, 'it does not run on from the second one'); assert.equal(dry[1], 0); assert.equal(phys[1], 0);
});
test('a volt hit hurts you more in water', () => {
  const hit = (dry) => { const G = pool('marine', dry); G.p.safe = 0; G.S.resVolt = 0; G.p.life = G.S.maxLife = 1e5; hurtPlayer(G, { volt: 1000 }, null); return 1e5 - G.p.life; }; assert.ok(Math.abs(hit(false) / hit(true) - CONDUCT.you) < 0.06);
});
test('live cables and steam give a warning, then hurt both sides, and a cable is harmless on dry ground', () => {
  for (const kind of ['live', 'steam']) for (const dry of [false, true]) {
    const G = pool('marine', dry); G.S.lifeRegen = 0; G.p.safe = 0; const life = (G.p.life = G.S.maxLife = 1e5), m = put(G, 'miner', 0.4, 0, { life: 1e6, maxLife: 1e6, stun: 1e9 }); G.level.traps = [{ kind, x: G.p.x, y: G.p.y, r: 1.2, beat: 0 }]; const b = HAZARDS[kind].beat, off = kind === 'live' && dry;
    G.time = 0; run(G, b.out - 0.1); assert.equal(G.p.life, life, `${kind}: nothing during the warning`); run(G, b.cycle - b.out + 0.1); assert.equal(G.p.life < life, !off, `${kind} ${dry}`); assert.equal(m.life < 1e6, !off);
  }
});

// ---------- what lives there ----------
test('a Drowned Hand killed in water gets up once, unless it is killed again first, and stays down on dry ground', () => {
  let G = pool(), m = put(G, 'drowned', 3); const xp = G.hero.xp; hurtMonster(G, m, { phys: 1e6 }, { src: 'player' }); assert.ok(alive(m)); assert.equal(m.state, 'rise'); assert.equal(G.hero.xp, xp, 'not paid for yet');
  run(G, RISE + 0.2); assert.notEqual(m.state, 'rise'); hurtMonster(G, m, { phys: 1e6 }, { src: 'player' }); run(G, 0.1); assert.ok(!G.level.mons.includes(m)); assert.ok(G.hero.xp > xp);
  G = pool(); m = put(G, 'drowned', 3); for (let i = 0; i < 2; i++) hurtMonster(G, m, { phys: 1e6 }, { src: 'player' }); run(G, 0.1); assert.ok(!G.level.mons.includes(m), 'killed while it lay there');
  G = pool('marine', true); m = put(G, 'drowned', 3); hurtMonster(G, m, { phys: 1e6 }, { src: 'player' }); run(G, 0.1); assert.ok(!G.level.mons.includes(m));
});
test('a Shellback shrugs off hits from the front, and not from behind or when it is stunned', () => {
  const G = pool('marine', true), hit = (face, more = {}) => { G.S.crit = 0; G.level.mons = []; const m = put(G, 'shellback', 3, 0, { face, life: 1e6, maxLife: 1e6, ...more }); hurtMonster(G, m, { phys: 1000 }, { src: 'player' }); return 1e6 - m.life; }, front = hit(Math.PI), back = hit(0), stunned = hit(Math.PI, { stun: 2 });
  const ratio = front / back; assert.ok(Math.abs(ratio - MONSTERS.shellback.guard) < 0.05, String(ratio)); assert.ok(Math.abs(stunned - back) < back * 0.02);
  // and it turns slowly enough to be walked round
  G.level.mons = []; const m = put(G, 'shellback', 1.6, 0, { face: Math.PI, cd: 1e9 }); G.p.x = m.x + 1.6; run(G, 0.25); assert.ok(Math.abs(angleDiff(m.face, 0)) > 0.8);
});
test('a Clutch keeps hatching nippers and never moves', () => { const G = pool(), m = put(G, 'clutch', 5, 0, { cd: 0 }), at = m.x; run(G, 9); assert.equal(m.x, at); const n = G.level.mons.filter((q) => q.key === 'nipper'); assert.ok(n.length >= 1); });
test('the Angler looks like loot until you are close, and cannot be hit or aimed at before that', () => {
  const G = start(); G.enter(6); const m = G.level.mons.find((q) => q.key === 'angler'); assert.ok(m && m.hidden); assert.equal(hurtMonster(G, m, { phys: 1e6 }, { src: 'player' }), 0); assert.ok(alive(m)); G.level.mons = [m]; G.p.safe = 1e9;
  const from = (d) => { const L = G.level; for (let a = 0; a < 6.28; a += 0.2) { const x = m.x + Math.cos(a) * d, y = m.y + Math.sin(a) * d; if (L.tiles[(y | 0) * L.w + (x | 0)] && !L.block[(y | 0) * L.w + (x | 0)]) return { x, y }; } return null; };
  Object.assign(G.p, from(4)); G.noise(9, G.p); run(G, 1); assert.ok(m.hidden, 'noise does not fool it'); Object.assign(G.p, from(1.6)); run(G, 0.2); assert.ok(!m.hidden); assert.notEqual(m.state, 'sleep');
  const sp = G.hero.skillPoints; hurtMonster(G, m, { phys: 1e7 }, { src: 'player' }); run(G, 0.2); assert.equal(G.hero.skillPoints, sp + 1); assert.ok(G.level.items.some((g) => g.kind === 'item'));
});

// ---------- the Safety Officer ----------
const tank = (cls) => { const G = start(cls); G.enter(8); const L = G.level, m = L.mons.find((q) => q.def.boss); L.mons = [m]; L.traps = []; m.state = 'chase'; m.wake = true; G.p.safe = 1e9; Object.assign(G.p, { x: m.x + 4, y: m.y }); return { G, L, m }; };
test('it floods the tank at two thirds and at one third of its life, and the water goes when it does', () => {
  const { G, L, m } = tank(); assert.equal(m.key, 'officer'); assert.equal(L.tide, 0); m.life = m.maxLife * 0.6; run(G, 0.2); assert.equal(L.tide, 1); run(G, 2); assert.ok(L.mons.length > 3, 'and calls for help'); m.life = m.maxLife * 0.3; run(G, 0.2); assert.equal(L.tide, 2); run(G, 3); assert.ok(L.swell > 1.9);
  hurtMonster(G, m, { phys: 1e8 }, { src: 'player' }); run(G, 0.2); assert.equal(L.tide, 0); assert.equal(G.run.cleared.officer, true); assert.ok(G.ui.log.said.some((s) => /Accident Reported/.test(s)));
});
test('its charge hits whoever is in the water, its own helpers too, and nobody on dry ground', () => {
  for (const dry of [false, true]) { const G = pool('marine', dry), m = put(G, 'officer', 6, 0, { stun: 1e9 }), n = put(G, 'nipper', 3, 0, { stun: 1e9 }), j = put(G, 'jolter', 0, 4, { stun: 1e9 }); G.p.safe = 0; G.p.life = G.S.maxLife = 1e5; const life = [m.life, n.life, j.life]; surge(G, { volt: 50 }, m); assert.equal(G.p.life < 1e5, !dry); assert.equal(m.life, life[0]); assert.equal(n.life < life[1], !dry); assert.equal(j.life, life[2], 'a jolter floats above it'); }
});
test('its hook drags you to it, and a dodge or a wall ends that', () => {
  const G = pool('marine', true), m = put(G, 'officer', 7, 0, { stun: 1e9 }); G.p.safe = 0; G.p.life = G.S.maxLife = 1e5; shoot(G, { x: m.x - 1, y: m.y, dir: Math.PI, speed: 12.5, range: 9.5, team: 'm', dmg: { phys: 5 }, look: 'anchor', r: 0.32, src: m }); run(G, 0.6); assert.ok(G.p.reel || G.p.x > 22); run(G, 1.6); assert.ok(!G.p.reel); assert.ok(m.x - G.p.x < 3.2, String(m.x - G.p.x));
});
test('left alone with you it uses everything it has, and the charge always comes with a warning', () => {
  const { G, m } = tank(), seen = {}; let up = 0, min = 9; for (let t = 0; t < 45; t += 1 / 30) { G.p.life = G.S.maxLife; const was = m.state, zap = G.level.zap; G.update(1 / 30, idle(G)); seen[m.state] = true; if (m.state === 'surge') up = was === 'surge' ? up + 1 / 30 : 0; if (G.level.zap !== zap) min = Math.min(min, up); } for (const s of ['surge', 'aim', 'slam']) assert.ok(seen[s], s); assert.ok(min > 1.7, String(min));
});

// ---------- getting there ----------
test('beating the Foreman opens the way down, on that Threat Level, for good', () => {
  const G = start(); G.newShift(1); assert.deepEqual(openLifts(G.hero, 1), [1]); assert.equal(G.reachable(5), false); G.enter(4); G.p.safe = 1e9; hurtMonster(G, G.level.mons.find((m) => m.def.boss), { phys: 1e8 }, { src: 'player' }); run(G, 1); assert.ok(beaten(G.hero, 0, 1)); assert.ok(G.reachable(5)); G.newShift(1); assert.deepEqual(G.run.lifts, [1, 5]); assert.deepEqual(openLifts(G.hero, 2), [1]);
});
test('contracts reach the waterworks once you have, but there is always one that does not', () => {
  let deep = 0; for (let s = 1; s < 200; s++) { const near = offers(s, 1, [], 0), far = offers(s, 1, [], 1); assert.ok(near.every((o) => !o.zone)); assert.equal(far.length, 3); assert.ok(far.some((o) => !o.zone)); deep += far.filter((o) => o.zone).length; for (const o of far) { const fl = jobFloors(o); assert.ok(fl.every((f) => zoneOf(f) === (o.zone || 0))); assert.equal(fl.length, JOBS[o.id].floors.length); } } assert.ok(deep > 150);
  assert.equal(knownJob({ id: 'pumps', pay: 'cash', zone: 7 }).zone, 0);
});
test('a character from before there were waterworks loses nothing', () => {
  const old = (more) => { const h = createHero('Old', 'marine'); delete h.zones; Object.assign(h, { level: 25, tierUnlocked: 3 }, more.hero); Object.assign(h.run, more.run); const c = JSON.parse(JSON.stringify(h)); modernise(c); return c; };
  const a = old({ hero: { deep: 6, quests: { foreman1: true, foreman2: true, foreman3: true } }, run: { tier: 3, over: true, lifts: [5, 6, 7], met: 7, cleared: { boss: true }, corpses: [{ floor: 7, x: 4, y: 4, items: {} }, { floor: 2, x: 9, y: 9, items: {} }] } });
  assert.deepEqual(a.run.lifts, [21, 22, 23]); assert.equal(a.run.met, 23); assert.equal(a.quests.over, true); assert.equal(a.deep, 6); assert.equal(a.tierUnlocked, 3); assert.deepEqual(a.run.corpses.map((c) => c.floor), [0, 2]);
  const G = new Game(a, stub()); assert.equal(G.level.floor, 0); assert.ok(G.level.objs.some((o) => o.type === 'corpse')); G.enter(21); assert.equal(G.level.floor, 21);
  const b = old({ hero: { quests: { foreman1: true } }, run: { tier: 1, lifts: [1, 3], cleared: {} } }); assert.deepEqual(b.run.lifts, [1, 3, 5]); assert.ok(!b.quests.over); const again = JSON.parse(JSON.stringify(b)); modernise(again); assert.deepEqual(again, b, 'only done once');
});
test('a character from before Head Office loses nothing either', () => {
  const old = (more) => { const h = createHero('Old', 'marine'); Object.assign(h, { zones: 2, level: 38, tierUnlocked: 3 }, more.hero); Object.assign(h.run, more.run); const c = JSON.parse(JSON.stringify(h)); modernise(c); return c; };
  // In Overtime, with a body down there
  const a = old({ hero: { deep: 4, quests: { foreman3: true, officer1: true, officer2: true, officer3: true, over: true } }, run: { tier: 3, over: true, lifts: [9, 10, 12], met: 12, cleared: { foreman: true, officer: true }, corpses: [{ floor: 11, x: 4, y: 4, items: {} }, { floor: 7, x: 9, y: 9, items: {} }] } });
  assert.deepEqual(a.run.lifts, [21, 22, 24]); assert.equal(a.run.met, 24); assert.equal(a.quests.over, true); assert.equal(a.deep, 4); assert.equal(a.tierUnlocked, 3); assert.deepEqual(a.run.corpses.map((c) => c.floor), [0, 7]); const G = new Game(a, stub()); assert.ok(G.reachable(21) && G.reachable(25)); G.enter(22); assert.equal(G.level.floor, 22);
  // The Safety Officer was beaten on Midnight, but Overtime was never tried
  const b = old({ hero: { quests: { foreman3: true, officer3: true } }, run: { tier: 3, lifts: [1, 5, 7], cleared: { foreman: true, officer: true } } }); assert.equal(b.quests.over, true); assert.deepEqual(b.run.lifts, [1, 5, 7, 9]); assert.ok(!b.run.cleared.board); assert.ok(new Game(b, stub()).reachable(9));
  // Part way down, having beaten the Safety Officer on an earlier shift, and not
  for (const [quests, lifts] of [[{ foreman1: true, officer1: true }, [1, 5, 6, 9]], [{ foreman1: true }, [1, 5, 6]]]) { const c = old({ hero: { tierUnlocked: quests.officer1 ? 2 : 1, quests }, run: { tier: 1, lifts: [1, 5, 6], cleared: { foreman: true } } }); assert.deepEqual(c.run.lifts, lifts); assert.equal(c.tierUnlocked, quests.officer1 ? 2 : 1); assert.ok(!c.quests.over); assert.deepEqual(c.run.cleared, { foreman: true }); const again = JSON.parse(JSON.stringify(c)); modernise(again); assert.deepEqual(again, c, 'only done once'); }
});

// ---------- with friends ----------
test('co-op: both see the same water, the tide rises for both, and the charge only hurts whoever is in it', () => {
  const H = start(), G = joinTo(H), all = [H, G]; for (const X of all) X.enter(8); run(all, 0.4); for (const X of all) X.p.safe = 1e9; assert.equal(G.level.floor, 8); assert.deepEqual([...G.level.water], [...H.level.water]); assert.deepEqual([...G.level.kind], [...H.level.kind]);
  const boss = H.level.mons.find((m) => m.def.boss); for (const X of all) { X.level.mons = X.level.mons.filter((m) => m.id === boss.id); X.level.traps = []; } const host = (fn) => { H.live(true); fn(); H.live(false); }; host(() => setTide(H, 1)); run(all, 0.3); assert.equal(G.level.tide, 1); host(() => setTide(H, 0)); run(all, 0.3); assert.equal(G.level.tide, 0);
  const L = G.level, spot = (want) => { for (let y = 1; y < L.h - 1; y++) for (let x = 1; x < L.w - 1; x++) if (L.tiles[y * L.w + x] && !L.block[y * L.w + x] && wetAt(L, x + 0.5, y + 0.5) === want && Math.hypot(x - boss.x, y - boss.y) > 9) return { x: x + 0.5, y: y + 0.5 }; };
  boss.stun = 1e9; for (const [X, want] of [[H, false], [G, true]]) { Object.assign(X.p, spot(want), { safe: 0 }); X.p.life = X.S.maxLife = 1e5; X.S.lifeRegen = 0; } run(all, 0.1); host(() => surge(H, { volt: 40 }, boss)); run(all, 0.3); assert.equal(H.p.life, 1e5); assert.ok(G.p.life < 1e5);
});
test('co-op: whoever lands the last blow on the Safety Officer, the tank drains for both', () => {
  for (const who of [0, 1]) {
    const H = start('marine'), G = joinTo(H), all = [H, G]; for (const X of all) { X.enter(8); X.p.safe = 1e9; } run(all, 0.4); const boss = H.level.mons.find((m) => m.def.boss); for (const X of all) { X.level.mons = X.level.mons.filter((m) => m.id === boss.id); X.level.traps = []; }
    Object.assign(boss, { state: 'chase', wake: true, life: boss.maxLife * 0.3 }); run(all, 0.6); assert.deepEqual(all.map((X) => X.level.tide), [2, 2]); boss.life = 1; boss.stun = 1e9;
    for (const X of all) { const at = nearestFree(X.level, boss.x + 3, boss.y, 0.3); Object.assign(X.p, at, { reel: null }); }
    run(all, 4, (X) => { const m = X.level.mons.find((q) => q.def.boss); return X === all[who] && m ? { ...idle(X), held: [true, false, false, false, false, false], aim: { x: m.x, y: m.y, target: m } } : idle(X); });
    assert.ok(!alive(boss), `player ${who} killed it`); assert.deepEqual(all.map((X) => X.level.tide), [0, 0]); assert.ok(all.every((X) => X.level.swell < 0.01)); assert.ok(all.every((X) => X.hero.quests.officer1 && X.run.cleared.officer));
  }
});
test('co-op: the Angler stays hidden on both sides, and shows itself to both', () => {
  const H = start(), G = joinTo(H), all = [H, G]; for (const X of all) { X.enter(6); X.p.safe = 1e9; } run(all, 0.4); const a = H.level.mons.find((m) => m.key === 'angler'), b = G.level.mons.find((m) => m.id === a.id); assert.ok(a.hidden && b.hidden); H.level.mons = [a]; G.level.mons = [b]; const at = nearestFree(H.level, a.x + 1.2, a.y, 0.3); Object.assign(G.p, at); run(all, 0.6); assert.ok(!a.hidden); assert.ok(!b.hidden);
});
test('a monster in the water takes a cable’s charge even where only the host can see it', () => { const G = pool(), m = put(G, 'miner', 3, 0, { life: 1e6, maxLife: 1e6, stun: 1e9 }); G.level.traps = [{ kind: 'live', x: m.x, y: m.y, r: 1, beat: 0 }]; G.time = HAZARDS.live.beat.out + 0.05; trapsOnThem(G, 1 / 30); assert.ok(m.life < 1e6); });

test('a Siege Walker that stands in water takes it in, slowly, and not while it wades', () => {
  const G = pool('engineer'), { p } = G; G.level.traps = []; G.level.mons = []; p.safe = 1e9; const add = () => { G.pets = [{ kind: 'walker', pid: 9, l: 5, x: p.x + 1.4, y: p.y, r: 0.42, face: 0, cd: 0, life: 100, maxLife: 100, t: 0, walk: 0 }]; return G.pets[0]; }; let t = add(); assert.ok(wetAt(G.level, t.x, t.y));
  run(G, SEEP.after - 0.5); assert.equal(t.life, 100, 'not at once'); run(G, 5); assert.ok(t.life < 95 && t.life > 75, `${t.life}`); t = add(); const x = p.x, y = p.y; let a = 0; for (let i = 0; i < 300; i++) { a += 0.012; const nx = x + Math.cos(a) * 2.4 - 2.4, ny = y + Math.sin(a) * 2.4; if (wetAt(G.level, nx, ny)) Object.assign(p, { x: nx, y: ny }); if (i % 90 === 0) p.x += 0; run(G, 1 / 31); } if (t.go !== undefined && t.walk > 12) assert.ok(t.life > 90, `walking: ${t.life}`);
});
test('a live cable in the water shorts out a machine, and a drone over it', () => {
  for (const kind of ['walker', 'drone']) { const G = pool('engineer'), { p } = G; G.level.mons = []; G.level.traps = [{ kind: 'live', x: p.x, y: p.y, r: 1.6, beat: 0 }]; const t = { kind, pid: 9, l: 5, x: p.x, y: p.y, r: 0.3, face: 0, cd: 0, life: 100, maxLife: 100, t: 0, walk: 0 }; G.pets = [t]; p.safe = 1e9; for (let s = 0; s < HAZARDS.live.beat.cycle; s += 1 / 30) { G.time += 1 / 30; trapsOnUs(G, 1 / 30); } assert.ok(Math.abs(t.life - (1 - RUIN.live) * 100) < 1, `${kind}: ${t.life}`); assert.ok(t.cd > 0, 'and it stops for a moment'); }
});
