import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, REVIVE } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { hurtPlayer, hurtMonster } from '../src/game/combat.js';
import { makeMonster, toughen } from '../src/game/monsters.js';
import { rollItem, makeUnique, makeSetPiece, rollChip } from '../src/game/items.js';
import { CROWD, heads } from '../src/data/monsters.js';
import { UNIQUES, SETS } from '../src/data/named.js';
import { BEACON_HUES, beaconHue } from '../src/data/supplies.js';
import { SEATS } from '../src/net/digits.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const stub = () => { const log = { gone: 0, died: null, up: 0, said: [] }; return { log, banner() {}, message: (t) => log.said.push(t), rumble() {}, changed() {}, openPanel() {}, save(h) { log.hero = JSON.parse(JSON.stringify(h)); }, died: (d) => { log.died = d; }, revived: () => { log.up++; }, hostGone: (why) => { log.gone++; log.why = why; } }; };
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s, ctl = idle) => { for (let t = 0; t < s; t += 1 / 30) for (const G of all) G.update(1 / 30, ctl(G)); };
const hosting = (cls = 'marine', hc = false) => { const G = new Game(createHero('Host', cls, hc), stub()); G.party = new Host(G); return G; };
const call = (H, hero) => { const [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, idle(H)); return { b, reply: b.drain().find((m) => m[0] === 'welcome' || m[0] === 'no') }; };
const join = (H, cls = 'marine', name = 'Friend', hero = createHero(name, cls, H.hero.hardcore)) => { const { b, reply } = call(H, hero); assert.equal(reply[0], 'welcome'); const G = new Game(hero, stub(), (g) => new Guest(g, b, reply[1])); run([H, G], 0.2); return G; };
const wild = (G, on) => { for (const m of G.level.mons) m.state = on ? 'chase' : 'sleep'; };
const safe = (...l) => l.forEach((G) => { G.p.safe = 1e9; });

test('six can play, a seventh is turned away, and the reasons are clear', () => {
  const H = hosting(), all = [H, ...['marine', 'psion', 'engineer', 'marine', 'psion'].map((c, i) => join(H, c, `Pal${i}`))]; run(all, 0.3); assert.equal(SEATS, 6);
  for (const G of all) { assert.equal(G.party.size, SEATS); assert.equal(G.allies.length, SEATS - 1); } assert.equal(new Set(all.map((G) => G.me)).size, SEATS);
  assert.match(call(H, createHero('Seven', 'marine')).reply[1], /full/);
  for (const G of all) G.enter(1); run(all, 0.5); for (const [i, G] of all.entries()) { assert.ok(G.level.tiles[(G.p.y | 0) * G.level.w + (G.p.x | 0)]); for (const o of all.slice(i + 1)) assert.ok(Math.hypot(o.p.x - G.p.x, o.p.y - G.p.y) > 0.3, 'nobody stands in anybody else'); }
  for (const G of all) { G.hero.beacons = 3; G.openBeacon(); } run(all, 0.5); assert.equal(H.level.objs.filter((o) => o.type === 'portal').length, SEATS); all[5].enter(0); run(all, 0.5); const gates = all[5].level.objs.filter((o) => o.type === 'portal'); assert.equal(gates.length, SEATS);
  for (const [i, o] of gates.entries()) { for (const q of all[5].level.objs) if (q !== o && q.r && !gates.includes(q)) assert.ok(Math.hypot(q.x - o.x, q.y - o.y) > 1, `${q.name || q.type} is in the way of beacon ${o.seat}`); for (const q of gates.slice(i + 1)) assert.ok(Math.hypot(q.x - o.x, q.y - o.y) > 1.2); }
  const X = hosting(); assert.match(call(X, createHero('Hc', 'marine', true)).reply[1], /normal game/);
  const [a, b] = pair(); X.party.knock(a); b.send([['hi', K.VERSION + 1, K.packLook(createHero('Old', 'marine'))]]); X.update(1 / 30, idle(X)); assert.match(b.drain()[0][1], /different version/);
});

test('everyone sees the same floor, monsters and teammates', () => {
  const H = hosting(), G = join(H, 'psion'); H.enter(1); G.enter(1); run([H, G], 0.3); safe(H, G);
  assert.equal(G.level.floor, 1); assert.deepEqual([...G.level.tiles], [...H.level.tiles]); assert.deepEqual([...G.level.block], [...H.level.block]); assert.equal(G.level.mons.length, H.level.mons.length);
  wild(H, true); run([H, G], 3);
  const by = new Map(G.level.mons.map((m) => [m.id, m])); assert.equal(by.size, H.level.mons.length);
  for (const m of H.level.mons) { const q = by.get(m.id); assert.ok(q && q.key === m.key && Math.hypot(q.x - m.x, q.y - m.y) < 0.6, `${m.key} is somewhere else`); }
  const a = G.allies[0]; assert.equal(a.hero.name, 'Host'); assert.ok(Math.hypot(a.p.x - H.p.x, a.p.y - H.p.y) < 0.3);
});

test('monsters get tougher with each player on the floor, and ease off when they leave', () => {
  const m = makeMonster('miner', 5, 0, 0), life = m.maxLife, dmg = m.dmgK; m.life = life / 2; let last = 0;
  for (let n = 1; n <= 4; n++) { toughen(m, n); assert.ok(m.maxLife > last); last = m.maxLife; assert.ok(Math.abs(m.life / m.maxLife - 0.5) < 1e-9); assert.ok(Math.abs(m.maxLife - life * (1 + CROWD.life * (n - 1))) < 1e-6); assert.ok(Math.abs(m.dmgK - dmg * (1 + CROWD.dmg * heads(n, CROWD.fewer.dmg))) < 1e-9); }
  toughen(m, 1); assert.ok(Math.abs(m.maxLife - life) < 1e-6);
  const H = hosting(), A = join(H), B = join(H); H.enter(1); run([H, A, B], 0.2); const q = H.level.mons.find((o) => !o.elite && !o.def.unique), one = q.maxLife;
  A.enter(1); run([H, A, B], 0.3); assert.ok(Math.abs(q.maxLife / one - (1 + CROWD.life)) < 1e-6, 'a teammate in town does not count'); B.enter(1); run([H, A, B], 0.3); assert.ok(Math.abs(q.maxLife / one - (1 + CROWD.life * 2)) < 1e-6); A.enter(0); B.enter(0); run([H, A, B], 0.3); assert.ok(Math.abs(q.maxLife - one) < 1e-6);
});

test('a kill by anyone pays everyone on the floor in full, with their own loot', () => {
  const H = hosting(), A = join(H), B = join(H); H.enter(1); A.enter(1); run([H, A, B], 0.3); safe(H, A, B); wild(H, false);
  const all = [H, A, B], ids = (G) => G.level.mons.map((o) => o.id).sort().join(), m = A.level.mons.find((q) => q.key !== 'sac'); for (const G of all) G.hero.xp = 0;
  hurtMonster(A, m, { phys: 1e6 }, { src: 'player' }); run(all, 0.3);
  assert.equal(ids(A), ids(H)); assert.ok(!H.level.mons.some((o) => o.id === m.id)); assert.ok(H.hero.xp + H.hero.level > 1); assert.equal(A.hero.xp, H.hero.xp); assert.equal(A.hero.level, H.hero.level); assert.equal(B.hero.xp, 0, 'nothing for sitting in town'); assert.equal(A.hero.kills, 1); assert.equal(H.hero.kills, 1);
});

test('somebody who is down gets no experience until they are back up, and the others still get all of it', () => {
  const H = hosting(), A = join(H), B = join(H), all = [H, A, B]; H.enter(1); A.enter(1); B.enter(1); run(all, 0.3); safe(H, A, B); wild(H, false);
  const next = (by) => { const m = by.level.mons.find((q) => q.key !== 'sac' && !q.elite && !q.def.unique && !q.def.spawns); for (const G of all) { G.hero.xp = 0; G.hero.level = 1; } hurtMonster(by, m, { phys: 1e6 }, { src: 'player' }); run(all, 0.3); return all.map((G) => G.hero.xp > 0 || G.hero.level > 1); };
  const fell = (G) => { G.p.safe = 0; hurtPlayer(G, { phys: 1e6 }, { name: 'Test', lvl: 1, def: {} }); run(all, 0.2); assert.ok(G.p.dead); }, spot = (G, dx) => Object.assign(G.p, { x: H.level.start.x + dx, y: H.level.start.y });
  spot(H, 0); spot(A, 6); spot(B, 0); assert.deepEqual(next(H), [true, true, true]); fell(A); const own = A.hero.kills;
  assert.deepEqual(next(H), [true, false, true], 'a kill by somebody else'); assert.deepEqual(next(A), [true, false, true], 'or by a shot of your own that lands late'); assert.equal(A.hero.level, 1); assert.equal(A.hero.kills, own + 2, 'it still counts as a kill');
  A.revive(); run(all, 0.2); assert.deepEqual(next(B), [true, true, true], 'back up, and back to normal');
  fell(H); assert.deepEqual(next(B), [false, true, true], 'the same goes for the host');
  const G = new Game(createHero('Ada', 'marine'), stub()); G.enter(1); G.p.safe = 0; const m = G.level.mons.find((q) => q.key !== 'sac' && !q.elite); hurtPlayer(G, { phys: 1e6 }, { name: 'Test', lvl: 1, def: {} }); hurtMonster(G, m, { phys: 1e6 }, { src: 'player' }); assert.equal(G.hero.xp, 0, 'or on your own, for a shot that lands after you die');
});
test('a boss that dies while you are down still gives its skill points, as they come only once', () => {
  const H = hosting(), A = join(H), all = [H, A]; H.enter(4); A.enter(4); run(all, 0.3); safe(H, A); wild(H, false); const boss = H.level.mons.find((q) => q.def.boss), had = A.hero.skillPoints; A.p.safe = 0; hurtPlayer(A, { phys: 1e6 }, { name: 'Test', lvl: 1, def: {} }); run(all, 0.2); assert.ok(A.p.dead); A.hero.xp = 0; const level = A.hero.level;
  hurtMonster(H, boss, { phys: 1e9 }, { src: 'player' }); run(all, 0.5); assert.ok(!H.level.mons.some((q) => q.def.boss)); assert.equal(A.hero.xp, 0); assert.equal(A.hero.level, level); assert.ok(A.hero.skillPoints >= had + 2, `${A.hero.skillPoints} skill points`); assert.ok(A.hero.quests.foreman0 || Object.keys(A.hero.quests).length);
});

test('the host can stay in town while a teammate fights below', () => {
  const H = hosting(), G = join(H); G.enter(2); run([H, G], 0.4); assert.equal(H.level.floor, 0); assert.equal(H.party.team.get(1).floor, 2);
  // an ordinary one: a Brooding elite would burst into more
  const L = H.levels[2], m = L.mons.find((q) => q.key === 'miner' && !q.elite) || L.mons.find((q) => q.def.speed && !q.def.ranged && !q.elite); L.mons = [m]; Object.assign(m, { x: G.p.x + 1.2, y: G.p.y, state: 'chase' }); G.level.mons = G.level.mons.filter((q) => q.id === m.id); G.p.safe = 0;
  const life = G.p.life; run([H, G], 6); assert.ok(G.p.life < life || G.p.dead, 'it can hurt them'); assert.equal(H.p.life, H.S.maxLife, 'and not the host');
  const q = G.level.mons[0]; hurtMonster(G, q, { phys: 1e6 }, { src: 'player' }); run([H, G], 0.3); assert.equal(L.mons.length, 0); assert.equal(G.hero.kills, 1); assert.equal(H.hero.kills, 0);
});

test('a downed player keeps everything if a teammate reaches them', () => {
  const H = hosting(), G = join(H); H.enter(1); G.enter(1); run([H, G], 0.3); H.level.mons = []; G.level.mons = []; const gear = JSON.stringify(G.hero.equip), money = G.hero.credits;
  Object.assign(H.p, { x: H.level.start.x + 3, y: H.level.start.y }); Object.assign(G.p, { x: H.level.start.x, y: H.level.start.y, safe: 0 }); hurtPlayer(G, { phys: 1e6 }, { name: 'Test', lvl: 1, def: {} });
  assert.equal(G.ui.log.died.down, true); run([H, G], 1); assert.equal(G.p.dead, true); assert.equal(H.allies[0].p.dead, true, 'the others can see it');
  Object.assign(H.p, { x: G.p.x + 0.8, y: G.p.y }); run([H, G], REVIVE + 0.6); assert.equal(G.p.dead, false); assert.equal(G.ui.log.up, 1); assert.equal(JSON.stringify(G.hero.equip), gear); assert.equal(G.hero.credits, money);
});

test('giving up leaves the gear on a body, and it is never lost with the game it was in', () => {
  const H = hosting(), G = join(H); G.enter(2); run([H, G], 0.4); const worn = Object.values(G.hero.equip).filter(Boolean).map((i) => i.uid).sort(); G.hero.run.corpses = [];
  G.p.safe = 0; hurtPlayer(G, { phys: 1e6 }, null); G.respawn(); run([H, G], 0.3); assert.equal(G.level.floor, 0); assert.equal(G.bodies.length, 1); assert.equal(G.hero.run.corpses.length, 0, 'their own mine is untouched');
  H.party.close(); run([H, G], 0.2); assert.equal(G.ui.log.gone, 1); assert.equal(G.ui.log.why, 'ended'); assert.equal(H.party, null);
  const alone = new Game(G.ui.log.hero, stub()), body = alone.level.objs.find((o) => o.type === 'corpse'); assert.ok(body, 'the body is in their own town'); alone.interact(body); assert.deepEqual(Object.values(alone.hero.equip).filter(Boolean).map((i) => i.uid).sort(), worn);
});

test('hardcore: down is not dead until you give up', () => {
  const H = hosting('marine', true), G = join(H); H.enter(1); G.enter(1); run([H, G], 0.3); H.level.mons = []; G.level.mons = []; G.p.safe = 0; hurtPlayer(G, { phys: 1e6 }, null);
  assert.equal(G.ui.log.hero.dead, true, 'closing the browser does not cheat it'); Object.assign(H.p, { x: G.p.x, y: G.p.y }); run([H, G], REVIVE + 0.5); assert.equal(G.hero.dead, false); assert.equal(G.ui.log.hero.dead, false);
});

const fall = (...l) => l.forEach((G) => { G.p.safe = 0; hurtPlayer(G, { phys: 1e6 }, null); }), quiet = (...l) => l.forEach((G) => { G.level.mons = []; G.ui.wiped = () => { G.ui.log.wiped = true; }; });
const hardTeam = (n) => { const H = hosting('marine', true), all = [H]; while (all.length < n) all.push(join(H, 'marine', `Friend ${all.length}`)); all.forEach((G) => G.enter(1)); run(all, 0.4); quiet(...all); all.forEach((G, i) => Object.assign(G.p, { x: H.level.start.x + i * 6, y: H.level.start.y })); return all; };

test('hardcore: when the whole team is down it is over for all of them', () => {
  const all = hardTeam(3), [H, A, B] = all; fall(H, A); run(all, 4); assert.ok(!all.some((G) => G.wiped), 'one is still standing'); fall(B); run(all, 1); assert.ok(!all.some((G) => G.wiped), 'it takes a moment'); run(all, 1.2);
  for (const G of all) { assert.ok(G.wiped); assert.ok(G.ui.log.wiped); assert.equal(G.ui.log.hero.dead, true); assert.equal(G.down, null); G.revive(); assert.ok(G.p.dead, 'and nobody comes back from it'); }
  assert.match(call(H, createHero('Late', 'marine', true)).reply[1], /lost to the mine/); H.party.close(); run(all, 0.3); assert.equal(A.ui.log.hero.dead, true, 'also after the game has closed');
});

test('hardcore: somebody in town, or brought round in time, saves the team', () => {
  const all = hardTeam(3), [H, A, B] = all; B.enter(0); run(all, 0.3); fall(H, A); run(all, 4); assert.ok(!all.some((G) => G.wiped), 'help is still in town');
  B.enter(1); run(all, 0.4); quiet(B); Object.assign(B.p, { x: A.p.x + 0.8, y: A.p.y, safe: 0 }); run(all, REVIVE + 0.5); assert.equal(A.p.dead, false); fall(B); run(all, 3); assert.ok(!all.some((G) => G.wiped)); assert.equal(A.hero.dead, false);
});

test('hardcore: a friend who drops out does not cost the others their characters', () => {
  const all = hardTeam(2), [H, A] = all; fall(H); run(all, 0.5); A.party.close(); run(all, 3); assert.equal(H.party.size, 1); assert.ok(!H.wiped); assert.ok(H.down, 'still down, and still to be helped');
  const B = join(H, 'marine', 'Back'); B.enter(1); run([H, B], 0.4); quiet(H, B); Object.assign(B.p, { x: H.p.x + 0.8, y: H.p.y }); run([H, B], REVIVE + 0.6); assert.equal(H.p.dead, false); assert.equal(H.hero.dead, false);
  fall(H, B); run([H, B], 2.4); assert.ok(H.wiped && B.wiped, 'after that it counts again');
});

test('a normal team that is all down just wakes in town', () => {
  const H = hosting(), G = join(H); H.enter(1); G.enter(1); run([H, G], 0.4); quiet(H, G); fall(H, G); run([H, G], 4); assert.ok(!H.wiped && !G.wiped); G.respawn(); run([H, G], 0.3); assert.equal(G.p.dead, false); assert.equal(H.p.dead, true);
});

test('an item dropped from a bag goes to whoever picks it up first, once', () => {
  const H = hosting(), G = join(H), it = rollItem({ ilvl: 9, rarity: 'rare' }); H.dropItem(it); run([H, G], 0.3);
  const a = H.level.items.find((g) => g.sid), b = G.level.items.find((g) => g.sid); assert.ok(a && b); const count = () => H.hero.inv.items.length + G.hero.inv.items.length, n = count();
  G.pickUp(b); H.pickUp(a); run([H, G], 0.4); assert.equal(count(), n + 1); assert.ok(![...H.level.items, ...G.level.items].some((g) => g.sid));
  G.dropItem(rollItem({ ilvl: 3, rarity: 'magic' })); run([H, G], 0.3); assert.ok(H.level.items.some((g) => g.sid)); const L = join(H); run([H, G, L], 0.3); assert.ok(L.level.items.some((g) => g.sid), 'someone who joins later sees it');
});

test('every player has a beacon of their own colour, the same on every screen', () => {
  const H = hosting(), G = join(H, 'psion', 'Ann'), T = join(H, 'engineer', 'Bob'), all = [H, G, T]; run(all, 0.3); for (const g of all) { g.enter(2); run(all, 0.4); g.hero.beacons = 3; g.openBeacon(); } run(all, 0.5);
  const seen = all.map((g) => Object.fromEntries(g.level.objs.filter((o) => o.type === 'portal').map((o) => [g.portals[o.seat].name, beaconHue(o.seat)[0]]))); assert.equal(new Set(Object.values(seen[0])).size, 3); assert.deepEqual(seen[1], seen[0]); assert.deepEqual(seen[2], seen[0]);
  assert.equal(new Set(BEACON_HUES.flat()).size, SEATS * 2); assert.equal(beaconHue(new Game(createHero('Solo', 'psion'), stub()).me), BEACON_HUES[0], 'alone, it is the blue it always was');
});
test('a phone that drops out and comes back has its own colour and its open beacon again, but not from an earlier shift', () => {
  const H = hosting(), A = join(H, 'psion', 'Ann'), B = join(H, 'engineer', 'Bob'); run([H, A, B], 0.3); for (const g of [A, B]) { g.enter(2); run([H, A, B], 0.4); g.hero.beacons = 3; g.openBeacon(); } run([H, A, B], 0.5); const spot = { ...H.portals[1] }; assert.equal(spot.name, 'Ann');
  const out = (g) => H.party.lose(H.party.team.get(g.me)); out(A); out(B); run([H], 0.3); assert.deepEqual(Object.keys(H.portals), []);
  const B2 = join(H, 'engineer', 'Bob'), C = join(H, 'marine', 'Cat'), A2 = join(H, 'psion', 'Ann'); run([H, B2, C, A2], 0.5); assert.equal(B2.me, 2); assert.equal(C.me, 1, 'a free place is not held for anybody'); assert.equal(A2.me, 3); for (const g of [H, B2, C, A2]) { assert.deepEqual(Object.keys(g.portals), ['2', '3'], g.hero.name); assert.equal(g.portals[3].name, 'Ann'); assert.equal(g.portals[3].floor, spot.floor); assert.ok(Math.hypot(g.portals[3].x - spot.x, g.portals[3].y - spot.y) < 0.1); }
  out(A2); H.enter(0); H.newShift(1); run([H, B2, C], 0.4); const A3 = join(H, 'psion', 'Ann'); run([H, B2, C, A3], 0.4); assert.deepEqual(Object.keys(A3.portals), []);
});
test('beacons carry teammates, lifts are shared, and a new shift moves everyone', () => {
  const H = hosting(), G = join(H); H.enter(3); run([H, G], 0.2); H.openBeacon(); run([H, G], 0.2); const door = G.level.objs.find((o) => o.type === 'portal'); assert.match(door.name, /Host/); G.interact(door); run([H, G], 0.3); assert.equal(G.level.floor, 3); assert.ok(Math.hypot(G.p.x - H.p.x, G.p.y - H.p.y) < 4);
  G.interact(G.level.objs.find((o) => o.type === 'lift')); run([H, G], 0.2); assert.ok(H.run.lifts.includes(3)); assert.ok(!G.hero.run.lifts.includes(3), 'not in their own mine');
  const own = G.hero.run.seed; G.newShift(1); assert.equal(G.hero.run.seed, own, 'only the host can'); H.enter(0); H.newShift(1); run([H, G], 0.4); assert.equal(G.level.floor, 0); assert.equal(G.run.seed, H.run.seed); assert.equal(G.hero.run.seed, own); assert.deepEqual(Object.keys(G.portals), []);
});

test('a beacon that was open when you died is still open, alone and with a friend, and takes you back to your gear', () => {
  const A = new Game(createHero('Solo', 'marine'), stub()), die = (G) => { G.p.safe = 0; hurtPlayer(G, { phys: 1e6 }, null); G.respawn(); }, door = (G) => G.level.objs.find((o) => o.type === 'portal' && o.seat === G.me);
  A.enter(2); die(A); assert.ok(!door(A), 'none was open'); A.recover(A.enter(2) || A.level.objs.find((o) => o.type === 'corpse')); A.hero.beacons = 2; A.openBeacon(); const at = { ...A.portals[0] }; die(A); assert.equal(A.level.floor, 0); assert.ok(A.ui.log.said.some((s) => /beacon to floor 2 is still open/.test(s)));
  A.interact(door(A)); assert.equal(A.level.floor, 2); assert.ok(Math.hypot(A.p.x - at.x, A.p.y - at.y) < 1.5); assert.ok(A.level.objs.some((o) => o.type === 'corpse')); assert.equal(A.hero.beacons, 1, 'and it costs nothing more'); assert.ok(!A.portals[0], 'it is used up by going back through');
  const H = hosting(), G = join(H), both = [H, G]; G.enter(2); run(both, 0.4); G.hero.beacons = 2; G.openBeacon(); run(both, 0.3); safe(H); G.p.safe = 0; hurtPlayer(G, { phys: 1e6 }, null); run(both, 0.2); G.respawn(); run(both, 0.4); assert.equal(G.level.floor, 0); assert.ok(door(G)); assert.ok(H.level.objs.some((o) => o.type === 'portal' && o.seat === G.me), 'the host sees it as well'); G.interact(door(G)); run(both, 0.4); assert.equal(G.level.floor, 2); run(both, 0.3); assert.ok(!H.portals[G.me]);
  G.hero.beacons = 2; G.openBeacon(); run(both, 0.3); G.p.safe = 0; hurtPlayer(G, { phys: 1e6 }, null); run(both, 0.2); G.respawn(); run(both, 0.3); H.newShift(1); run(both, 0.4); assert.ok(!door(G), 'a new shift closes them all');
});

test('what you break because a friend\'s game says you were hit is broken for everyone', () => {
  const H = hosting(), G = join(H), B = join(H, 'psion', 'Other'), all = [H, G, B]; for (const q of all) q.enter(1); run(all, 0.3); wild(H, false); safe(H, B);
  Object.assign(G.hero, { skills: { ...G.hero.skills, plating: 10 }, forms: { ...G.hero.forms, plating: 1 } }); G.refresh(); assert.equal(G.S.form('plating'), 1);
  const L = H.level, o = L.objs.find((q) => q.breakable && !L.mons.some((m) => Math.hypot(m.x - q.x, m.y - q.y) < 4)) || L.objs.find((q) => q.breakable); Object.assign(G.p, { x: o.x + 0.5, y: o.y, safe: 0 });
  const mine = G.level.objs.find((q) => q.i === o.i), m = L.mons[0]; H.party.wire('blast', G.p.x, G.p.y, 0.5, { phys: 1 }, m.id); run(all, 0.5);
  assert.ok(mine.gone, 'the plates blew outwards and took the crate with them'); for (const q of [H, B]) assert.ok(!q.level.objs.some((x) => x.i === o.i), `${q.hero.name} still sees it`);
});

test('chests and crates open for everyone, and each player gets their own drops', () => {
  const H = hosting(), G = join(H); while (!H.floorAt(1).objs.some((o) => o.type === 'chest')) { H.newShift(1); run([H, G], 0.2); } H.enter(1); G.enter(1); run([H, G], 0.3); safe(H, G); wild(H, false); const c = G.level.objs.find((o) => o.type === 'chest'); G.interact(c); run([H, G], 0.2);
  assert.ok(H.level.objs.find((o) => o.i === c.i).open); assert.ok(G.level.items.length > 0 && H.level.items.length > 0); const uids = (X) => X.level.items.filter((g) => g.it).map((g) => g.it.uid); assert.ok(!uids(H).some((u) => uids(G).includes(u)));
  const b = G.level.objs.find((o) => o.breakable); G.live(true); G.breakProp(b); G.live(false); run([H, G], 0.3); assert.ok(!H.level.objs.some((o) => o.i === b.i)); assert.equal(H.level.block[(b.y | 0) * H.level.w + (b.x | 0)], 0);
});

test('the last boss pays everyone, and each gets their own Threat Level unlock', () => {
  const H = hosting(), G = join(H); H.run.lifts.push(17); G.run.lifts.push(17); H.enter(20); G.enter(20); run([H, G], 0.4); safe(H, G); const sp = G.hero.skillPoints; G.hero.level = H.hero.level = 50;
  for (const m of G.level.mons.filter((q) => q.def.boss)) hurtMonster(G, m, { phys: 1e9 }, { src: 'player' }); run([H, G], 3); for (const X of [H, G]) { assert.equal(X.hero.tierUnlocked, 2); assert.equal(X.level.mons.length, 0); assert.ok(X.level.items.filter((g) => g.kind === 'item').length >= 6); } assert.equal(G.hero.skillPoints, sp + 2);
});

test('every item survives the trip to another player', () => {
  const items = [...Array.from({ length: 400 }, () => rollItem({ ilvl: 30, boost: 20 })), ...UNIQUES.map((u) => makeUnique(u.id)), ...SETS.flatMap((s) => s.pieces.map((p) => makeSetPiece(p.id))), ...Array.from({ length: 20 }, () => rollChip(40))];
  for (const it of items) { const back = K.cleanItem(JSON.parse(JSON.stringify(it))); assert.ok(back, it.base); assert.deepEqual({ ...back, uid: 0 }, { ...it, uid: 0 }); }
  for (const bad of [null, 5, {}, { base: 'constructor', rarity: 'normal' }, { base: 'chip', rarity: 'normal', chip: 'NOPE' }, { base: 'pistol1', rarity: '__proto__' }, { base: 'pistol1', rarity: 'unique', unique: 'toString' }]) assert.equal(K.cleanItem(bad), null);
});

test('nonsense from another computer never breaks the game', () => {
  const H = hosting(), G = join(H); H.enter(1); G.enter(1); run([H, G], 0.3); safe(H, G);
  const junk = [null, undefined, NaN, -1, 1e99, 'x'.repeat(300), '<img src=x onerror=1>', [], {}, [[]], [[null]], { x: 'a', f: 1, b: [1], n: 1e9, m: [[1, 'a']] }, [['burst', 1, 1, 'red;', 1e9]], [['shoot', { dmg: { phys: 'a' } }]], [['blast', 0, 0, 1e9, null]], [['__proto__', 1]], [['constructor']], { floor: 99 }, { key: 'constructor' }], kinds = ['now', 'look', 'go', 'fx', 'hurt', 'lift', 'beacon', 'drop', 'claim', 'hit', 'dead', 'born', 'floor', 'ground', 'taken', 'give', 'ally', 'left', 'zzz', 'constructor'];
  const pick = (l) => l[Math.floor(Math.random() * l.length)];
  for (let i = 0; i < 6000; i++) { const m = [pick(kinds), pick(junk), pick(junk), pick(junk)]; H.party.hear(H.party.team.get(1), m); G.party.hear(m); if (i % 40 === 0) { G.party.going = null; run([H, G], 0.05); } }
  for (const X of [H, G]) for (const e of [X.p, X.p.life, ...X.level.mons]) assert.ok(typeof e === 'number' ? Number.isFinite(e) : Number.isFinite(e.x + e.y)); assert.equal(H.party.size, 2); assert.equal({}.polluted, undefined);
});

/** Which monsters can be walked to. On about one first floor in forty the nearest one is shut in a hidden space, and a player who only ever goes for the nearest would stand there all minute. */
const reach = (G) => { const L = G.level, w = L.w, S = new Uint8Array(w * L.h), at = (o) => (o.y | 0) * w + (o.x | 0), q = [at(G.p)]; S[q[0]] = 1; while (q.length) { const i = q.pop(); for (const j of [i + 1, i - 1, i + w, i - w]) if (!S[j] && L.tiles[j] === 1 && !L.block[j]) { S[j] = 1; q.push(j); } } return (m) => { const i = at(m); return Boolean(S[i] || S[i + 1] || S[i - 1] || S[i + w] || S[i - w]); }; };

test('a minute of four players fighting stays in step', () => {
  const H = hosting(), all = [H, join(H, 'psion'), join(H, 'engineer'), join(H, 'marine')]; all.forEach((G) => G.enter(1)); run(all, 0.4);
  const ctl = (G) => { G.p.life = G.S.maxLife; G.p.energy = G.S.maxEnergy; if (!((G.beat = (G.beat || 0) + 1) % 30) || !G.can) G.can = reach(G); const m = G.level.mons.filter((q) => q.life > 0 && G.can(q)).sort((a, b) => Math.hypot(a.x - G.p.x, a.y - G.p.y) - Math.hypot(b.x - G.p.x, b.y - G.p.y))[0]; return m ? { ...idle(G), order: { type: 'use', slot: 0, target: m }, keepPath: true, held: [false, Math.random() < 0.05, false, false, false, false], aim: { x: m.x, y: m.y, target: m } } : idle(G); };
  const ids = (G) => G.level.mons.filter((m) => m.life > 0).map((m) => m.id).sort((a, b) => a - b).join(); run(all, 60, ctl); for (const G of all) { assert.equal(ids(G), ids(H)); assert.ok(G.hero.kills > 5, `${G.me} has ${G.hero.kills} kills, ${G.level.mons.length} left, dead ${G.p.dead}`); for (const m of G.level.mons) assert.ok(Number.isFinite(m.x + m.life), JSON.stringify([m.key, m.x, m.life, m.id])); }
  assert.ok(all[1].party.link.sent / 60 < 60000, `a guest sends little: ${all[1].party.link.sent / 60}`); assert.ok(H.party.team.get(1).link.sent / 60 < 400000, `the host: ${H.party.team.get(1).link.sent / 60}`);
});

test('a group meets more monsters, a lone player does not, and both ends agree on them', () => {
  const count = (friends) => { const H = hosting(), all = [H, ...Array.from({ length: friends }, () => join(H))]; all.forEach((G) => G.enter(1)); run(all, 0.3); safe(...all); const n = H.level.mons.filter((m) => m.key !== 'sac').length; all.forEach((G) => { G.level.traps = []; }); H.level.mons.forEach((m) => { if (m.key === 'sac') m.life = 0; }); H.level.mons = H.level.mons.filter((m) => m.life > 0); all.slice(1).forEach((G) => { G.level.mons = G.level.mons.filter((m) => m.key !== 'sac'); }); H.level.mons.forEach((m) => { m.wake = true; }); run(all, 0.5); for (const G of all) assert.equal(G.level.mons.length, H.level.mons.length); return H.level.mons.length / n; };
  assert.equal(count(0), 1); const four = count(3); assert.ok(four > 1.35 && four < 2, `${four}`);
});

test('if either side vanishes, the other notices and carries on', () => {
  const H = hosting(), A = join(H), B = join(H); run([H, B], 10); assert.equal(H.party.size, 3, 'a short silence is forgiven'); A.party.link.close(); run([H, B], 0.3); assert.equal(H.party.size, 2, 'the host lets go of them'); assert.equal(B.party.size, 2, 'and tells the others');
  B.enter(1); run([H, B], 0.3); H.party.team.get(B.me).link.close(); run([B], 0.3); assert.equal(B.ui.log.gone, 1); assert.equal(B.ui.log.why, 'lost');
});
