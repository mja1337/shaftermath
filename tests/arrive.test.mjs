// Coming in on a floor, by whichever way: nobody is swarmed where they arrive, and nothing goes missing to make that so.
import test from 'node:test'; import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { ROOM, doorOf, makeRoom } from '../src/game/arrive.js';
import { makeMonster, walled } from '../src/game/monsters.js';
import { calm, hear } from '../src/game/senses.js';
import { findPath, hasLOS, isFree, nearestFree } from '../src/game/path.js';
import { FLOORS, ZONES, bossOf } from '../src/data/depth.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';
const stub = () => new Proxy({}, { get: () => () => {} }), DT = 1 / 30, gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const start = (cls = 'marine', level = 12) => new Game(Object.assign(createHero('Ash', cls), { level }), stub());
const run = (list, s) => { for (let t = 0; t < s; t += DT) for (const G of [list].flat()) G.update(DT, { move: null, held: [], aim: { x: G.p.x + 1, y: G.p.y, target: null } }); };
const loose = (L) => L.mons.filter((m) => !m.vault && !m.def.boss && !m.post && !m.guards && m.show === undefined && !m.def.unique), awake = (L) => L.mons.filter((m) => !calm(m));
/** A floor as it is right after a reload, with every way in open. */
const fresh = (f, via) => { const G = start('marine', 10 + f); for (const z of ZONES) if (z.to >= f && z.to < FLOORS) G.run.cleared[bossOf(z.to)] = true; const L = G.floorAt(f), n = L.mons.length, life = L.mons.reduce((s, m) => s + m.maxLife, 0), shut = L.mons.map((m) => [m, m.x, m.y, m.vault, Boolean(walled(L, m.x, m.y))]); G.enter(f, via); return { G, L: G.level, n, life, shut }; };

test('however you come in, on every floor, nothing is near you or can see you', () => {
  for (let f = 1; f <= FLOORS; f++) for (const via of ['start', 'lift', 'exit']) {
    const { G, L, n, life, shut } = fresh(f, via), p = G.p, at = `floor ${f} by ${via}`; assert.equal(L.mons.length, n, `${at}: none are missing`); assert.equal(Math.round(L.mons.reduce((s, m) => s + m.maxLife, 0)), Math.round(life));
    for (const m of loose(L)) { const d = gap(m, p); assert.ok(d > ROOM.near - 1, `${at}: a ${m.key} ${d.toFixed(1)} away`); assert.ok(d > ROOM.seen - 1 || !hasLOS(L, p.x, p.y, m.x, m.y), `${at}: a ${m.key} in sight, ${d.toFixed(1)} away`); }
    for (const m of L.mons) { assert.ok(isFree(L, m.x, m.y, 0.2) || m.def.boss || !m.def.speed, `${at}: a ${m.key} in a wall`); }
    for (const [m, x, y, v, inside] of shut) { if (v) assert.ok(m.x === x && m.y === y, `${at}: whatever is walled in stays there`); assert.ok(inside || !walled(L, m.x, m.y), `${at}: and nothing else gets in`); /* one that stood by the door inside may be sent to another room */ }
    run(G, 3); assert.equal(awake(L).length, 0, `${at}: ${awake(L).map((m) => m.key)}`); assert.equal(p.dead, false);
  }
});
test('what chased you out has gone home by the time you come back, wounds and all', () => {
  for (const f of [1, 4, 7, 11, 14, 20]) {
    const G = start('marine', 20); G.enter(f); const L = G.level, homes = new Map(L.mons.map((m) => [m.id, { ...m.home }])); assert.ok([...homes.values()].every((h) => h.x > 0));
    for (const m of L.mons) if (!m.vault && (gap(m, G.p) < 26 || m.def.boss)) m.wake = true; for (let t = 0; t < 5; t += DT) { G.p.safe = 9; run(G, DT); } const hot = awake(L); assert.ok(hot.length > 2, `floor ${f}: ${hot.length}`); const hit = hot.find((m) => !m.def.boss); hit.life = hit.maxLife * 0.4; const n = L.mons.length;
    G.p.stamped = 5; G.enter(0); run(G, 0.2); G.enter(f); assert.equal(G.p.stamped, 0, 'nobody remembers your name'); assert.equal(G.level, L); assert.equal(L.mons.length, n); assert.equal(awake(L).length, 0); assert.ok(Math.abs(hit.life / hit.maxLife - 0.4) < 0.05, 'it is still hurt'); const boss = L.mons.find((m) => m.def.boss); if (boss) assert.ok(gap(boss, L.bossAt) < 4, 'the boss is back in its room');
    G.p.safe = 0; const life = (G.p.life = G.S.maxLife); run(G, 4); assert.ok(G.p.life >= life - 0.01, `floor ${f}: nobody touched you`); assert.equal(awake(L).length, 0);
  }
});
const stairs = (G, type) => G.level.objs.find((o) => o.type === type);
test('every floor below the first has stairs back up, also where a new zone begins, and you come down in front of them', () => {
  for (let seed = 1; seed <= 12; seed++) for (let f = 2; f <= FLOORS; f++) {
    const G = start('marine', 10 + f); G.run.seed = seed * 7919; for (const z of ZONES) if (z.to < FLOORS) G.run.cleared[bossOf(z.to)] = true; G.enter(f); const up = G.level.objs.filter((o) => o.type === 'up'), at = `seed ${seed} floor ${f}`;
    assert.equal(up.length, 1, at); assert.ok(gap(G.p, up[0]) < 1.6, `${at}: ${gap(G.p, up[0]).toFixed(1)} from the stairs`); assert.equal(G.level.water[(G.p.y | 0) * G.level.w + (G.p.x | 0)], 0, `${at}: dry feet`);
    for (const type of ['lift', 'down', 'sealed']) { const o = stairs(G, type), q = o && nearestFree(G.level, o.x, o.y + 1, 0.32); if (o) assert.ok(q && findPath(G.level, G.p.x, G.p.y, q.x, q.y), `${at}: no way from the stairs to the ${type}`); }
  }
});
test('down from one zone into the next, and back up the same way', () => {
  for (const z of ZONES.slice(0, -1)) {
    const G = start('marine', 20); for (const q of ZONES) if (q.to < FLOORS) G.run.cleared[bossOf(q.to)] = true; G.enter(z.to); G.level.mons = []; const L = G.level; G.interact(stairs(G, 'down')); assert.equal(G.level.floor, z.to + 1); G.interact(stairs(G, 'up')); assert.equal(G.level, L); assert.ok(gap(G.p, L.exit) < 1.5, `floor ${z.to}: out by the shaft you went down`);
    G.enter(z.to + 1, 'lift'); assert.ok(gap(G.p, stairs(G, 'lift')) < 2, 'by lift you still come out at the lift');
  }
  const H = start('marine', 20); H.party = new Host(H); const hero = Object.assign(createHero('Friend', 'psion'), { level: 20 }), [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.run.cleared.foreman = true; run(H, 0.05); const w = b.drain().find((m) => m[0] === 'welcome'), F = new Game(hero, stub(), (g) => new Guest(g, b, w[1])), both = [H, F]; run(both, 0.3);
  F.enter(5); run(both, 0.6); assert.equal(F.level.floor, 5); assert.ok(gap(F.p, stairs(F, 'up')) < 2.2, 'a friend sees the same stairs'); F.interact(stairs(F, 'up')); run(both, 0.6); assert.equal(F.level.floor, 4, 'and can use them');
  const G = start('marine', 20); assert.equal((G.enter(1), stairs(G, 'up')), undefined, 'nothing above floor 1 but the town, and that is what the lift is for');
});
test('with the boss alive at the bottom, the way up from below comes out at the start', () => {
  const G = start('marine', 20); G.run.cleared.foreman = true; G.enter(4, 'exit'); const L = G.level; assert.ok(L.exit, 'the shaft is open'); assert.ok(gap(G.p, L.start) < 2); for (const m of L.mons) if (m.def.boss) m.life = 0; assert.equal(doorOf(L, 'exit'), L.exit);
  assert.equal(doorOf(L, undefined), L.start); assert.equal(doorOf(L, 'nonsense'), L.start); assert.deepEqual(doorOf(L, { x: 3, y: 4 }), { x: 3, y: 4 });
});
test('you have a moment before anything notices, as long as you stay put and quiet', () => {
  const put = (G) => { const L = G.level, { p } = G; L.mons.length = 0; for (let a = 0; a < 6.28; a += 0.2) { const x = p.x + Math.cos(a) * 4.5, y = p.y + Math.sin(a) * 4.5; if (isFree(L, x, y, 0.4) && hasLOS(L, p.x, p.y, x, y)) { const m = Object.assign(makeMonster('skitter', 1, x, y), { id: 9001 }); L.mons.push(m); return m; } } throw new Error('no room'); };
  let G = start(); G.enter(1); let m = put(G); run(G, 5); assert.ok(calm(m), 'not yet'); run(G, ROOM.hush - 4); assert.ok(!calm(m), 'but not for ever');
  G = start(); G.enter(1); m = put(G); G.p.x += (m.x - G.p.x) * 0.6; G.p.y += (m.y - G.p.y) * 0.6; run(G, 0.3); assert.ok(!calm(m), 'going over to it'); G = start(); G.enter(1); m = put(G); hear(G, G.p.x, G.p.y, 8); assert.notEqual(m.state === 'sleep' && !m.wake, true, 'or making a noise');
});
test('a beacon sends the hunters home, but leaves guards at their post', () => {
  const G = start(); G.enter(2); const L = G.level, g = Object.assign(makeMonster('skitter', 1, L.start.x + 3, L.start.y), { id: 9001, post: true }), was = { x: g.x, y: g.y }; g.home = { ...was }; L.mons.push(g); makeRoom(L, { x: L.start.x, y: L.start.y }); assert.deepEqual({ x: g.x, y: g.y }, was); const inSight = hasLOS(L, L.start.x, L.start.y, g.x, g.y); makeRoom(L, 'start'); assert.ok(!inSight || gap(g, L.start) > ROOM.near - 1, 'at a lift they make way as well, if you would be looking at them');
  assert.equal(makeRoom(G.floorAt(0), 'start'), 0, 'nothing to do in town');
});
test('in co-op a friend gets the same, and nothing vanishes in front of somebody who is there', () => {
  const H = start('marine', 20); H.party = new Host(H); const hero = Object.assign(createHero('Friend', 'psion'), { level: 20 }), [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); run(H, 0.05); const w = b.drain().find((m) => m[0] === 'welcome'), F = new Game(hero, stub(), (g) => new Guest(g, b, w[1])), both = [H, F]; run(both, 0.3);
  // On a floor of their own, by the lift, straight into what would have been a pack
  H.run.lifts.push(2); F.run.lifts.push(2); F.enter(2, 'lift'); run(both, 0.6); assert.equal(F.level.floor, 2); const L = H.levels[2], lift = L.objs.find((o) => o.type === 'lift'); assert.ok(gap(F.p, lift) < 3); for (const m of loose(L)) assert.ok(gap(m, F.p) > ROOM.near - 1, `${m.key} ${gap(m, F.p)}`);
  for (const m of L.mons) { const q = F.level.mons.find((o) => o.id === m.id); assert.ok(q && gap(q, m) < 0.2, 'both have it in the same place'); } run(both, 3); assert.equal(awake(L).length, 0); assert.equal(F.p.dead, false);
  // Chased off, and back again
  for (const m of L.mons) if (!m.vault && gap(m, F.p) < 26) m.wake = true; for (let t = 0; t < 4; t += DT) { F.p.safe = 9; run(both, DT); } assert.ok(awake(L).length > 2); F.enter(0); run(both, 0.5); F.enter(2, 'lift'); run(both, 0.6); assert.equal(F.level.floor, 2); assert.equal(awake(L).length, 0); assert.equal(F.level.mons.filter((m) => !calm(m)).length, 0);
  // The host is on the floor already, in the middle of a fight, and a pack sleeps by the lift
  F.enter(0); run(both, 0.5); H.enter(2); run(both, 0.3); assert.equal(H.level, L); const far = L.mons.filter((m) => !m.vault && !m.post).sort((x, y) => gap(x, H.p) - gap(y, H.p)), hunter = far[0]; Object.assign(hunter, { x: H.p.x + 3, y: H.p.y, state: 'chase' }); H.p.safe = 1e9; const beside = { x: hunter.x, y: hunter.y }, pack = Object.assign(makeMonster('skitter', 1, lift.x + 3, lift.y + 1), { id: 9100 }); L.mons.push(pack); const apart = gap(lift, H.p) > ROOM.seen + 4;
  makeRoom(L, 'lift', H.party.who(2, {}), H.time); assert.equal(hunter.state, 'chase', 'the fight goes on'); assert.deepEqual({ x: hunter.x, y: hunter.y }, beside); if (apart) assert.ok(gap(pack, lift) > ROOM.near - 2, 'but the lift is clear'); assert.ok(pack.rest > 0 || !apart, 'and friends are told');
});
