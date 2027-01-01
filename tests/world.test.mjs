import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { SLOTS } from '../src/data/bases.js';
import { floorLevel, pitOf } from '../src/data/monsters.js';
import { generateFloor, buildTown, FLOORS } from '../src/game/mapgen.js';
import { bossOf, ZONES } from '../src/data/depth.js';
import { findPath, hasLOS, isRock, isFree, nearestFree } from '../src/game/path.js';
import { hurtPlayer, hurtMonster } from '../src/game/combat.js';
import { makeMonster, spawnFloor } from '../src/game/monsters.js';
import { rollItem } from '../src/game/items.js';
import { autoPlace } from '../src/game/grid.js';

const stub = () => { const log = { saved: 0, died: null, panels: [] }; return { log, banner() {}, message() {}, rumble() {}, changed() {}, openPanel: (id) => log.panels.push(id), save(h) { log.saved++; log.hero = JSON.parse(JSON.stringify(h)); }, died: (d) => { log.died = d; } }; };
const start = (cls = 'marine', hc = false) => { const ui = stub(); return { ui, G: new Game(createHero('T', cls, hc), ui) }; };
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (G, s) => { for (let t = 0; t < s; t += 1 / 30) G.update(1 / 30, idle(G)); };
const kill = (G) => { G.p.safe = 0; G.S.block = 0; hurtPlayer(G, { phys: 1e6 }, { name: 'Test', lvl: 1, def: {}, slow: 0 }); };
const worn = (h) => SLOTS.filter((s) => h.equip[s]).map((s) => h.equip[s].uid).sort();
const find = (G, type) => G.level.objs.find((o) => o.type === type);

/** Digs 75 mines and walks to everything in one zone. */
const walkAll = (zone) => {
  let hidden = 0;
  for (let seed = 1; seed <= 75; seed++) for (let f = ZONES[zone].from; f <= ZONES[zone].to; f++) {
    const L = generateFloor(f, seed * 7919);
    // Hidden rooms are shut off until their wall is broken, and then they are part of the floor
    for (const v of L.vaults) { hidden++; const q = nearestFree(L, v.cx + 0.5, v.cy + 0.5, 0.3); assert.equal(findPath(L, L.start.x, L.start.y, q.x, q.y), null, `seed ${seed} floor ${f}: a hidden room is open`); }
    // Store rooms and short cuts in Head Office are behind shutters until After Hours. Nothing else may need one
    const shut = L.objs.filter((o) => o.type === 'shutter'), inStore = (o) => (L.closets || []).some((v) => o.x > v.x && o.x < v.x + v.w && o.y > v.y && o.y < v.y + v.h), walks = (o) => { const q = nearestFree(L, o.x, o.y, 0.3); return Boolean(q && findPath(L, L.start.x, L.start.y, q.x, q.y)); };
    for (const o of L.objs.filter((x) => ['lift', 'down', 'up', 'chest', 'sealed'].includes(x.type) && !x.rich && !inStore(x))) assert.ok(walks(o), `seed ${seed} floor ${f}: ${o.type} needs a shutter open`);
    for (const v of L.closets || []) assert.ok(!walks({ x: v.cx + 0.5, y: v.cy + 0.5 }), `seed ${seed} floor ${f}: a store room is open`);
    for (const o of shut) L.block[(o.y | 0) * L.w + (o.x | 0)] = 0; assert.equal(shut.length > 0, zone === 2);
    for (const o of L.objs.filter((x) => x.type === 'crack')) { const i = (o.y | 0) * L.w + (o.x | 0); assert.equal(L.tiles[i], 0); L.tiles[i] = 1; L.block[i] = 0; }
    for (const o of L.objs.filter((x) => ['lift', 'down', 'up', 'chest', 'sealed'].includes(x.type))) { const q = nearestFree(L, o.x, o.y, 0.3); assert.ok(q && findPath(L, L.start.x, L.start.y, q.x, q.y), `seed ${seed} floor ${f}: ${o.type} is cut off`); }
    L.born = []; spawnFloor(L, 5); assert.ok(L.mons.length > 15); for (const m of L.mons) { const q = nearestFree(L, m.x, m.y, 0.3); assert.ok(q && findPath(L, L.start.x, L.start.y, q.x, q.y), `seed ${seed} floor ${f}: ${m.key} is cut off`); }
    assert.ok(L.objs.some((o) => o.type === 'lift')); assert.equal(L.objs.some((o) => o.type === 'down'), !bossOf(f)); assert.equal(L.objs.some((o) => o.type === 'sealed'), Boolean(bossOf(f)));
  }
  assert.ok(hidden > 80, `${hidden} hidden rooms`);
};
test('75 random mines: every lift, exit, chest, hidden room and monster in the mine can be reached', () => walkAll(0));
test('75 random mines: the same for the waterworks', () => walkAll(1));
test('75 random mines: the same for Head Office', () => walkAll(2));
test('75 random mines: the same for the Deep Seam', () => walkAll(3));
test('everything in town can be reached', () => {
  const T = buildTown(); for (const o of T.objs.filter((x) => ['npc', 'lift', 'stash', 'fabricator'].includes(x.type))) { const q = nearestFree(T, o.x, o.y, 0.3); assert.ok(findPath(T, T.start.x, T.start.y, q.x, q.y), o.name); }
});

test('the same seed gives the same mine, so a body stays where it fell', () => {
  const a = generateFloor(2, 1234), b = generateFloor(2, 1234); assert.deepEqual([...a.tiles], [...b.tiles]); assert.notDeepEqual([...a.tiles], [...generateFloor(2, 1235).tiles]);
});

test('sight lines are exact: never through rock, and the same both ways', () => {
  const L = generateFloor(1, 42); let n = 0;
  for (let i = 0; i < 4000; i++) {
    const x0 = Math.random() * L.w, y0 = Math.random() * L.h, x1 = x0 + Math.random() * 10 - 5, y1 = y0 + Math.random() * 10 - 5; if (isRock(L, x0, y0) || isRock(L, x1, y1)) continue;
    if (hasLOS(L, x0, y0, x1, y1)) { n++; for (let t = 0; t <= 1; t += 0.01) assert.equal(isRock(L, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t), false); assert.equal(hasLOS(L, x1, y1, x0, y0), true); }
  }
  assert.ok(n > 100);
});

test('death leaves the gear on the body, and picking it up returns everything', () => {
  const { G, ui } = start(), before = worn(G.hero); G.hero.credits = 500; G.enter(2, 'start'); run(G, 0.1); const at = { x: G.p.x, y: G.p.y }; kill(G);
  assert.equal(G.p.dead, true); assert.equal(G.hero.credits, 450); assert.deepEqual(worn(G.hero), []); assert.equal(ui.log.died.killer, 'Test');
  G.respawn(); assert.equal(G.level.floor, 0); assert.equal(G.p.life, G.S.maxLife);
  // It lies where you fell for as long as you play on
  const copy = JSON.stringify(ui.log.hero); G.enter(2, 'start'); const there = find(G, 'corpse'); assert.ok(Math.hypot(there.x - at.x, there.y - at.y) < 0.01);
  // Close the browser and come back: it is in town, next to the lift, and can be walked to
  const again = new Game(JSON.parse(copy), stub()), body = find(again, 'corpse'), lift = find(again, 'lift'); assert.equal(again.level.floor, 0); assert.ok(Math.hypot(body.x - lift.x, body.y - lift.y) < 2.6);
  assert.equal(isFree(again.level, body.x, body.y, 0.2), true); assert.ok(findPath(again.level, again.p.x, again.p.y, body.x, body.y)); again.enter(2, 'start'); assert.equal(find(again, 'corpse'), undefined); again.enter(0);
  again.interact(find(again, 'corpse')); assert.deepEqual(worn(again.hero), before); assert.equal(again.hero.run.corpses.length, 0); assert.equal(find(again, 'corpse'), undefined);
});

test('a body whose gear does not fit keeps the rest', () => {
  const { G } = start('engineer'); G.enter(1, 'start'); const mine = worn(G.hero); kill(G); G.respawn();
  for (const s of ['weapon', 'chest']) { const it = rollItem({ ilvl: 1, type: s === 'weapon' ? 'tool' : 'chest', rarity: 'normal' }); G.hero.equip[s] = it; }
  while (autoPlace(G.hero.inv, rollItem({ ilvl: 1, type: 'implant', rarity: 'magic' })));
  G.enter(1, 'start'); G.interact(find(G, 'corpse')); const left = G.hero.run.corpses[0]; assert.ok(left && Object.keys(left.items).length > 0);
  const have = [...worn(G.hero), ...Object.values(left.items).map((i) => i.uid)]; for (const u of mine) assert.ok(have.includes(u), 'gear lost');
});

test('a new shift brings bodies up to town and closes the old lifts', () => {
  const { G } = start(); G.enter(3, 'start'); const lift = find(G, 'lift'); G.interact(lift); assert.ok(G.hero.run.lifts.includes(3)); const seed = G.hero.run.seed; kill(G); G.respawn();
  G.newShift(1); assert.notEqual(G.hero.run.seed, seed); assert.deepEqual(G.hero.run.lifts, [1]); const b = find(G, 'corpse'); assert.ok(b, 'body is in town'); assert.equal(isFree(G.level, b.x, b.y, 0.2), true);
  const q = findPath(G.level, G.p.x, G.p.y, b.x, b.y); assert.ok(q, 'body can be reached'); G.interact(b); assert.equal(G.hero.run.corpses.length, 0);
});

test('hardcore death is final and drops nothing to recover', () => {
  const { G, ui } = start('psion', true); G.enter(1, 'start'); kill(G); assert.equal(G.hero.dead, true); assert.equal(ui.log.hero.dead, true); assert.equal(G.hero.run.corpses.length, 0); assert.equal(ui.log.died.hardcore, true);
});

test('a recall beacon goes to town and back to the same spot once', () => {
  const { G } = start(); G.enter(2, 'start'); const n = G.hero.beacons, at = { x: G.p.x, y: G.p.y }; G.openBeacon(); assert.equal(G.hero.beacons, n - 1);
  G.interact(find(G, 'portal')); assert.equal(G.level.floor, 0); G.interact(find(G, 'portal')); assert.equal(G.level.floor, 2); assert.ok(Math.hypot(G.p.x - at.x, G.p.y - at.y) < 3); assert.equal(find(G, 'portal'), undefined);
  G.enter(0); G.openBeacon(); assert.equal(G.hero.beacons, n - 1, 'no beacon spent in town');
});

test('each boss opens the way down and pays out once per Threat Level, and the last one opens the next Threat Level', () => {
  const { G } = start(), sp = G.hero.skillPoints, fell = (f) => { G.enter(f, 'start'); const boss = G.level.mons.filter((m) => m.def.boss); assert.ok(boss.length); assert.ok(boss.every((m) => pitOf(m.key) === bossOf(f))); G.p.safe = 1e9; for (const m of boss) hurtMonster(G, m, { phys: 1e7 }, {}); run(G, 3); assert.ok(G.level.items.filter((g) => g.kind === 'item').length >= 6); };
  G.hero.level = 50; assert.equal(G.reachable(5), false); assert.deepEqual(G.run.lifts, [1]); fell(4); assert.equal(G.hero.tierUnlocked, 1); assert.equal(G.hero.skillPoints, sp + 2); assert.equal(G.reachable(5), true);
  G.interact(find(G, 'down')); assert.equal(G.level.floor, 5); assert.ok(find(G, 'lift')); assert.equal(G.reachable(9), false); fell(8); assert.equal(G.hero.tierUnlocked, 1); assert.equal(G.hero.skillPoints, sp + 4); assert.equal(G.reachable(9), true);
  G.interact(find(G, 'down')); assert.equal(G.level.floor, 9); assert.ok(find(G, 'lift')); assert.equal(G.reachable(13), false); fell(12); assert.equal(G.hero.tierUnlocked, 1); assert.equal(G.hero.skillPoints, sp + 6);
  G.interact(find(G, 'down')); assert.equal(G.level.floor, 13); assert.ok(find(G, 'lift')); assert.equal(G.reachable(17), false); fell(16); assert.equal(G.hero.tierUnlocked, 1); assert.equal(G.hero.skillPoints, sp + 8);
  G.interact(find(G, 'down')); assert.equal(G.level.floor, 17); assert.ok(find(G, 'lift')); fell(20); assert.equal(G.hero.tierUnlocked, 2); assert.equal(G.hero.skillPoints, sp + 10); assert.equal(find(G, 'down'), undefined, 'Overtime is for Midnight only');
  G.newShift(1); assert.deepEqual(G.run.lifts, [1, 5, 9, 13, 17], 'the lifts to the zones below stay open'); assert.ok(G.reachable(5) && G.reachable(17)); fell(4); fell(8); fell(12); fell(16); fell(20); assert.equal(G.hero.skillPoints, sp + 10, 'reward is not repeatable'); G.newShift(2); assert.deepEqual(G.run.lifts, [1]);
});

test('a boss that calls for help gets it, also when you are alone', () => {
  for (const f of [4, 8]) { const { G } = start(); G.run.lifts.push(5); G.enter(f); const L = G.level, m = L.mons.find((q) => q.def.boss); L.mons = [m]; m.state = 'chase'; G.p.safe = 1e9; Object.assign(G.p, { x: m.x + 4, y: m.y }); m.life = m.maxLife * 0.6; run(G, 2); assert.ok(L.mons.length >= 5, `floor ${f}: ${L.mons.length}`); }
});

test('floors get steadily harder, and each Threat Level is harder than the last', () => {
  for (let t = 1; t <= 3; t++) for (let f = 1; f <= FLOORS; f++) { if (f > 1) assert.ok(floorLevel(f, t) > floorLevel(f - 1, t)); if (t > 1) assert.ok(floorLevel(f, t) >= floorLevel(f, t - 1) + 10); }
  for (const t of [2, 3]) { const gap = floorLevel(FLOORS, t - 1) - floorLevel(1, t); assert.ok(gap >= 0 && gap <= 4, 'the top of the next Threat Level is a short rest, not a holiday'); }
  const a = makeMonster('miner', 1, 0, 0), b = makeMonster('miner', 10, 0, 0); assert.ok(b.maxLife > a.maxLife * 3);
});

test('a minute on every floor with every class leaves no broken numbers', () => {
  for (const cls of ['marine', 'psion', 'engineer']) for (let f = 1; f <= FLOORS; f++) {
    const { G } = start(cls); G.enter(f, 'start'); G.level.mons.forEach((m) => { m.state = 'chase'; });
    for (let i = 0; i < 1800 && !G.p.dead; i++) { G.p.life = G.S.maxLife; G.update(1 / 30, { ...idle(G), held: [true, i % 40 === 0, false, false, false, false] }); }
    for (const e of [G.p, ...G.level.mons]) assert.ok(Number.isFinite(e.x + e.y + e.life), `${cls} floor ${f}`);
  }
});

/** An empty hall on a real floor, with one monster in it and nothing else. */
const hall = (G, key, dx, dy) => {
  G.enter(1); const L = G.level, m = makeMonster(key, 1, 20.5 + dx, 20.5 + dy); L.objs = []; L.born = []; L.block.fill(0); m.id = 9999; m.state = 'chase'; m.cd = 1e9;
  for (let y = 10; y < 32; y++) for (let x = 10; x < 32; x++) L.tiles[y * L.w + x] = 1;
  L.mons = [m]; G.p.x = 20.5; G.p.y = 20.5; G.flowAt = null; return m;
};

test('a shot hits a monster that is standing right on top of you', () => {
  for (const cls of ['marine', 'psion', 'engineer']) for (let i = 0; i < 12; i++) {
    const { G } = start(cls), a = (i / 12) * 6.283, m = hall(G, 'skitter', Math.cos(a) * 0.12, Math.sin(a) * 0.12); m.def = { ...m.def, speed: 0 }; m.life = m.maxLife = 1e6;
    for (let t = 0; t < 45; t++) G.update(1 / 30, { ...idle(G), order: { type: 'use', slot: 0, target: m }, keepPath: true, aim: { x: m.x, y: m.y, target: m } });
    assert.ok(m.life < 1e6, `${cls} from ${i}`);
  }
});

test('a wide monster walks around corners it can see past', () => {
  // Spots where walking straight at you gets a loader hung up on a corner: floor, seed, player x and y, loader x and y.
  for (const [floor, seed, px, py, x, y] of [[1, 1, 34.63, 7.6, 30.53, 7.62], [1, 1, 17.33, 32.51, 18.99, 28], [3, 1, 7.72, 28.71, 7.81, 22.87], [3, 1, 25.33, 16.41, 26.06, 10.49], [4, 1, 47.26, 21.12, 48.46, 17.27], [4, 1, 26.02, 8.64, 20.14, 14.04], [4, 1, 6.51, 16.51, 10.66, 18.62], [3, 1, 45.13, 41.45, 45.75, 35.94]]) {
    const { G } = start(); G.run.seed = seed; G.enter(floor); G.p.x = px; G.p.y = py; G.p.safe = 1e9;
    const m = makeMonster('loader', 1, x, y); m.id = 1; m.state = 'chase'; m.cd = 1e9; G.level.mons = [m]; G.level.born = [];
    run(G, 13); assert.ok(Math.hypot(m.x - px, m.y - py) < 2.2, `floor ${floor}, seed ${seed}: stuck at ${m.x.toFixed(1)}, ${m.y.toFixed(1)}`);
  }
});
