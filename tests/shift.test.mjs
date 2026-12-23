import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero, newRun } from '../src/game/hero.js';
import { generateFloor } from '../src/game/mapgen.js';
import { makeMonster, bend } from '../src/game/monsters.js';
import { BRACED } from '../src/game/player.js';
import { isFree } from '../src/game/path.js';
import { RULES, PLAIN, knownRules, ruleSum } from '../src/data/rules.js';
import { LURE } from '../src/data/monsters.js';
import { Controls, slotNames } from '../src/ui/controls.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const ui = () => ({ banner() {}, message() {}, rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {}, hostGone() {} });
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s) => { for (let t = 0; t < s; t += 1 / 30) for (const G of [all].flat()) G.update(1 / 30, idle(G)); };
/** Open ground with nothing on it. */
const field = (cls = 'marine') => { const G = new Game(createHero('Test', cls), ui()); G.enter(1); const L = G.level; L.mons = []; L.traps = []; L.objs = []; L.block.fill(0); L.seen.fill(1); const r = L.rooms.filter((q) => q.w > 8 && q.h > 7)[0] || L.rooms[0]; Object.assign(G.p, { x: r.cx, y: r.cy + 0.5, safe: 1e9 }); return G; };

// ---------- moving while attacking ----------
test('you can back away while shooting: slower than walking, still facing the target, and still shooting', () => {
  for (const cls of ['marine', 'psion']) {
    const G = field(cls), { p } = G, x = p.x, aim = { x: x + 3.5, y: p.y, target: null }, seen = new Set();
    for (let i = 0; i < 30; i++) { G.update(1 / 30, { move: { x: -1, y: 0 }, held: [true, false, false, false, false, false], aim }); for (const b of G.level.projs) seen.add(b); }
    const went = x - p.x; assert.ok(Math.abs(went - G.S.moveSpeed * BRACED.shoot) < 0.25, String(went)); assert.ok(Math.abs(p.face) < 0.1); assert.ok(seen.size >= 2); assert.ok(p.moving && p.back);
  }
});
test('dying to your own shot while stepping sideways ends the attack cleanly', () => {
  for (const ends of ['dies', 'cancelled']) {
    const G = field(), { p } = G, go = { move: { x: 0, y: 1 }, held: [true, false, false, false, false, false], aim: { x: p.x + 3, y: p.y, target: null } }; p.safe = 0;
    G.update(1 / 30, go); assert.ok(p.act); p.act.fired = false; p.act.fireAt = 0; p.act.fire = () => { if (ends === 'dies') { p.life = 0; G.playerDied('Barrel'); } else p.act = null; };
    G.update(1 / 30, go); assert.equal(p.dead, ends === 'dies');
  }
});
test('without a direction an attack keeps you where you are, and the quick ones still catch you', () => {
  const G = field(), at = G.p.x; for (let i = 0; i < 30; i++) G.update(1 / 30, { ...idle(G), held: [true, false, false, false, false, false], aim: { x: at + 3, y: G.p.y, target: null } }); assert.equal(G.p.x, at);
  for (const k of ['skitter', 'stalker', 'cutter']) assert.ok(makeMonster(k, 1, 0, 0).def.speed > G.S.moveSpeed * BRACED.shoot, k);
});

// ---------- attacking with keys ----------
const desk = (G, over = null) => {
  const keys = new Set(), hits = new Set(), mouse = { x: (G.p.x + 3) * 40, y: G.p.y * 40, left: false, right: false, shift: false }, dir = { v: null };
  const input = { device: 'mouse', keys, hits, mouse, pad: { on: false, held: [], hit: [], l: {}, r: {} }, walk: () => dir.v, use() {} };
  const c = new Controls(input, { zoom: 1, labels: [], toPage: (x, y) => ({ x: x * 40, y: y * 40 }), toWorld: (x, y) => ({ x: x / 40, y: y / 40 }) }); if (over) Object.assign(mouse, { x: over.x * 40, y: over.y * 40 });
  return { c, keys, hits, mouse, dir, read: (n = 1) => { let ctl; for (let i = 0; i < n; i++) { ctl = c.read(G, 1 / 30, false); hits.clear(); mouse.leftHit = mouse.rightHit = false; } return ctl; }, press: (k) => { keys.add(k); hits.add(k); } };
};
test('Space is the main attack and Shift or R the second, standing or walking', () => {
  const G = field(), d = desk(G); d.press(' '); let ctl = d.read(); assert.ok(ctl.held[0] && !ctl.held[1]); assert.ok(!ctl.order && !ctl.move); assert.ok(Math.abs(ctl.aim.x - G.p.x - 3) < 0.01, 'towards the cursor'); assert.equal(slotNames({ typed: d.c.typed })[0], 'Space');
  d.keys.clear(); d.dir.v = { x: 0, y: 1 }; d.read(20); d.press('shift'); ctl = d.read(); assert.ok(ctl.held[1] && ctl.move && !ctl.held[0]); d.keys.clear(); d.read(20); d.press('r'); assert.ok(d.read().held[1]); d.keys.clear(); assert.ok(!d.read(20).held[1]);
  d.press(' '); d.read(); d.dir.v = null; ctl = d.read(20); assert.ok(ctl.held[0] && !ctl.move, 'let go of the walking keys and you keep shooting');
});
test('Shift and a click together still attack without moving, and never set off the second attack', () => {
  const G = field(), d = desk(G); d.press('shift'); d.mouse.shift = true; assert.ok(!d.read(3).held[1], 'waits to see if a click follows'); d.mouse.left = d.mouse.leftHit = true;
  for (let i = 0; i < 30; i++) { const ctl = d.read(); assert.ok(ctl.held[0] && !ctl.held[1] && !ctl.order); } d.mouse.left = false; assert.ok(!d.read(30).held[1], 'also between clicks');
  d.keys.clear(); d.mouse.shift = false; d.read(20); d.press('shift'); assert.ok(d.read(12).held[1], 'held on its own, it attacks'); d.keys.clear(); d.read(20); d.press('shift'); d.read(2); d.keys.clear(); assert.ok(d.read().held[1], 'so does a quick tap');
});

// ---------- special rules ----------
test('a shift without rules plays exactly as before, and rules never move the rooms', () => {
  assert.deepEqual(ruleSum([]), PLAIN); assert.deepEqual(ruleSum(undefined), PLAIN); let plain = 0, more = 0;
  for (let s = 1; s <= 30; s++) { const f = 1 + (s % 4), a = generateFloor(f, s * 101), b = generateFloor(f, s * 101, ruleSum(['blackout', 'rush'])), c = generateFloor(f, s * 101, ruleSum(['inspection'])); assert.deepEqual([...a.tiles], [...b.tiles]); assert.deepEqual(a.traps, b.traps); assert.deepEqual([a.start, a.rooms.length], [c.start, c.rooms.length]); plain += a.traps.length; more += c.traps.length; }
  assert.ok(more > plain * 1.6, `${plain} then ${more}`);
});
test('every rule can be shown, and changes something', () => { for (const id in RULES) { const r = RULES[id]; assert.ok(r.name && r.desc.length > 10 && /^#[0-9a-f]{6}$/.test(r.color)); assert.notDeepEqual(ruleSum([id]), PLAIN, id); for (const k in r) assert.ok(k in PLAIN || ['name', 'desc', 'color'].includes(k), `${id}.${k}`); } });
test('rules reach the light, the monsters and the rewards, but not the town', () => {
  const G = new Game(createHero('Test', 'marine'), ui()), light = G.light, luck = G.luck(); G.newShift(1, ['blackout', 'rush']); assert.equal(G.light, light); G.enter(1); assert.ok(Math.abs(G.light - light * 0.65) < 1e-9); assert.ok(G.sight(G.level) < light + 3); assert.equal(G.luck().mf, luck.mf + 40);
  const m = makeMonster('miner', 3, 0, 0), was = { ...m }; bend(m, G.level.rules); assert.ok(Math.abs(m.speed / was.speed - 1.18) < 1e-9 && Math.abs(m.xp / was.xp - 1.3) < 1e-9); assert.equal(m.life, was.life);
  G.newShift(1); G.enter(1); assert.ok(Math.abs(G.light - light) < 1e-9, 'gone with the next shift');
});
test('rules are saved, and a save from before them, or with one this version does not know, still loads', () => {
  const h = createHero('Vera', 'engineer'); h.run = newRun(2, ['blackout']); let G = new Game(JSON.parse(JSON.stringify(h)), ui()); assert.deepEqual(G.run.rules, ['blackout']); G.enter(1); assert.ok(G.level.rules.light < 1);
  const old = JSON.parse(JSON.stringify(createHero('Olga', 'marine'))); delete old.run.rules; old.run.seed = 77; G = new Game(old, ui()); G.enter(1); run(G, 0.3); assert.deepEqual(G.level.rules, PLAIN); assert.deepEqual([...G.level.tiles], [...generateFloor(1, 77).tiles]);
  h.run.rules = ['nope', 'rush', 'rush', 7, '__proto__']; G = new Game(h, ui()); G.enter(1); assert.equal(G.level.rules.speed, 1.18); assert.deepEqual(knownRules('rush'), []);
});
test('in co-op everyone plays by the host’s rules, also after a new shift', () => {
  const H = new Game(createHero('Host', 'marine'), ui()); H.party = new Host(H); H.newShift(1, ['inspection', 'blackout']); const hero = createHero('Ash', 'psion'), [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, idle(H)); const w = b.drain().find((m) => m[0] === 'welcome');
  const G = new Game(hero, ui(), (g) => new Guest(g, b, w[1])), all = [H, G]; run(all, 0.2); assert.deepEqual(G.run.rules, ['inspection', 'blackout']); H.enter(1); G.enter(1); run(all, 0.4); assert.equal(G.level.floor, 1); assert.deepEqual(G.level.rules, H.level.rules); assert.equal(G.level.traps.length, H.level.traps.length); assert.ok(G.light < G.S.lightRadius);
  H.newShift(1, ['rush']); run(all, 0.4); assert.deepEqual(G.run.rules, ['rush']); G.enter(1); run(all, 0.4); assert.equal(G.level.rules.light, 1);
  assert.deepEqual(K.cleanRun({ seed: 1, tier: 1, lifts: [1], rules: ['rush', 'evil', { a: 1 }] }).rules, ['rush']); assert.deepEqual(K.cleanRun({ seed: 1, tier: 1 }).rules, []);
});

// ---------- the Engineer ----------
test('most of the swarm goes for the Engineer rather than the turret beside it, and leaders always do', () => {
  const G = field('engineer'), L = G.level, { p } = G; p.safe = 1e9; G.pets.push({ kind: 'turret', pid: 999, l: 1, x: p.x + 2, y: p.y + 1, r: 0.3, face: 0, cd: 1e9, life: 1e9, maxLife: 1e9, t: 0, walk: 0, fixed: true });
  for (let i = 0; i < 60; i++) { const m = makeMonster('miner', 1, p.x + 3, p.y, i < 10 ? { elite: 2, name: 'X' } : {}); Object.assign(m, { id: 5000 + i, state: 'chase', cd: 1e9 }); L.mons.push(m); }
  run(G, 0.1); const hunt = L.mons.filter((m) => m.hunt).length; assert.ok(L.mons.filter((m) => m.elite === 2).every((m) => m.hunt)); assert.ok(hunt > 60 * (LURE.hunters - 0.2) && LURE.hunters > 0.5, String(hunt));
});

// ---------- nobody gets stuck ----------
test('monsters start where they fit, the Cutter too when a crate stands on its spot', () => {
  let crates = 0; for (let s = 1; s <= 40; s++) { const h = createHero('T', 'marine'); h.run.seed = s * 7919 + 13; const G = new Game(h, ui()); G.enter(2); const L = G.level; if (!isFree(L, L.cutterAt.x, L.cutterAt.y, 0.42)) crates++; for (const m of L.mons) if (m.def.speed) assert.ok(isFree(L, m.x, m.y, Math.min(m.r, 0.42)), `${m.key}, seed ${h.run.seed}`); }
  assert.ok(crates > 0, 'some of these mines do have something on its spot');
});
test('a monster that lands inside something walks out again', () => {
  for (const key of ['cutter', 'loader', 'skitter']) { const G = field(), L = G.level, { p } = G, x = (p.x | 0) + 3.5, y = (p.y | 0) + 0.5; L.block[(y | 0) * L.w + (x | 0)] = 1; const m = Object.assign(makeMonster(key, 1, x, y), { id: 7000, state: 'chase', cd: 1e9 }); L.mons.push(m); run(G, 1.5); assert.ok(isFree(L, m.x, m.y, Math.min(m.r, 0.42)) && Math.hypot(m.x - x, m.y - y) > 0.7, key); }
});
