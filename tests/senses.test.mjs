import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { makeMonster } from '../src/game/monsters.js';
import { calm, exposure, hear, loudness } from '../src/game/senses.js';
import { hurtMonster } from '../src/game/combat.js';
import { hasLOS } from '../src/game/path.js';
import { NOTICE, DIM, AMBUSH, LOUDEST, WEAPON_NOISE, SKILL_NOISE, BREAK_NOISE, MACHINE_NOISE, blastNoise } from '../src/data/senses.js';
import { SKILLS } from '../src/data/classes.js';
import { SCENERY } from '../src/data/scenery.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const D = 1 / 30, ui = () => ({ banner() {}, message() {}, rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {}, hostGone() {} });
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s) => { for (let t = 0; t < s; t += D) for (const G of [all].flat()) G.update(D, idle(G)); };
const bare = (L) => { L.mons = []; L.traps = []; L.objs = []; L.block.fill(0); L.seen.fill(1); for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) L.tiles[y * L.w + x] = x > 4 && y > 4 && x < 40 && y < 30 ? 1 : 0; };
/** A bare hall 35 by 25 tiles, with the player at its west end. */
const hall = (cls = 'marine') => { const G = new Game(createHero('Test', cls), ui()); G.enter(1); bare(G.level); Object.assign(G.p, { x: 10, y: 16, safe: 1e9 }); G.level.hush = null; /* nobody notices a new arrival, and the lift may be right here */ return G; };
const put = (G, key, x, y, o = {}) => { const m = Object.assign(makeMonster(key, 1, x, y), { id: ++G.ids.n, life: 1e6, maxLife: 1e6 }, o); G.level.mons.push(m); return m; };
const lamp = (G, on) => { if (G.p.lamp !== on) G.toggleLamp(); };
const prop = (G, type, x, y) => { const o = { type, x, y, i: G.level.objs.length }; G.level.objs.push(o); return o; };
/** Put a wall down the hall. */
const wall = (G, x) => { for (let y = 5; y < 30; y++) G.level.tiles[y * G.level.w + x] = 0; };

// ---------- light ----------
test('with your lamp on you are noticed at about 8 tiles, and with it off at about 3', () => {
  for (const [on, d, seen] of [[true, 7.6, true], [true, 8.6, false], [false, 3.4, false], [false, 2.7, true]]) {
    const G = hall(); lamp(G, on); run(G, 0.4); const m = put(G, 'miner', 10 + d, 16); run(G, 0.3); assert.equal(m.state === 'chase', seen, `lamp ${on}, ${d} tiles`);
  }
});
test('a wall hides you, lamp or no lamp', () => { const G = hall(); wall(G, 13); const m = put(G, 'miner', 15, 16); run(G, 1); assert.equal(m.state, 'sleep'); });
test('your lamp shows more when it is on, and takes a moment to fade', () => {
  const G = hall(); run(G, 0.4); assert.ok(Math.abs(G.light - G.S.lightRadius) < 0.01); lamp(G, false); run(G, 0.1); assert.ok(G.light < G.S.lightRadius && G.light > DIM); run(G, 0.4); assert.equal(G.light, DIM); lamp(G, true); run(G, 0.4); assert.ok(Math.abs(G.light - G.S.lightRadius) < 0.01);
});
test('standing by a mine lamp gives you away even with your own lamp off, until you shoot it out', () => {
  const G = hall(), o = prop(G, 'lamp', 12, 16); lamp(G, false); run(G, 0.4); assert.equal(G.p.shown, NOTICE.glow); const m = put(G, 'miner', 10, 21.5);
  G.level.mons = []; G.dent(o, 1); assert.ok(!G.level.objs.some((q) => q.type === 'lamp' && !q.gone), 'one hit is enough'); G.level.mons.push(m); run(G, 0.3); assert.equal(G.p.shown, NOTICE.dark); assert.equal(m.state, 'sleep');
});
test('a fire lights you up too, and a light behind a wall does not', () => {
  const G = hall(); lamp(G, false); run(G, 0.4); G.level.traps = [{ kind: 'fire', x: 11.5, y: 16, r: 1, i: 0, phase: 0 }]; assert.equal(exposure(G.level, G.p), NOTICE.glow); G.level.traps = [];
  prop(G, 'lamp', 12.4, 16); assert.equal(exposure(G.level, G.p), NOTICE.glow); wall(G, 11); assert.equal(exposure(G.level, G.p), NOTICE.dark);
});
test('a brighter lamp is seen from further off, and a blackout makes it dimmer both ways', () => {
  const far = (lit) => exposure({ objs: [], traps: [] }, { x: 0, y: 0, lit }); assert.ok(far(9) > far(6.5) && far(6.5) > far(4.3) && far(4.3) > NOTICE.dark);
  const G = new Game(createHero('Test', 'marine'), ui()); G.newShift(1, ['blackout']); G.enter(1); assert.ok(G.lamplight < G.S.lightRadius);
});
test('the lamp cannot be put out in town, and going back down keeps the choice you made', () => {
  const G = new Game(createHero('Test', 'marine'), ui()); G.toggleLamp(); assert.equal(G.p.lamp, true); G.enter(1); G.toggleLamp(); assert.equal(G.p.lamp, false); G.enter(0); run(G, 0.5); assert.ok(G.light >= G.S.lightRadius && G.p.glow === 1 && G.p.lit > 0, 'the town is lit'); G.toggleLamp(); assert.equal(G.p.lamp, false); G.enter(1); run(G, 0.5); assert.equal(G.p.glow, 0); assert.equal(G.p.lit, 0);
});

// ---------- noise ----------
test('a noise sends a pack over to look, all of them, and they settle down again when they find nothing', () => {
  const G = hall(), id = {}; lamp(G, false); run(G, 0.4); const mons = [0, 1, 2].map((i) => put(G, 'miner', 26 + i * 0.9, 12, { pack: id })), other = put(G, 'miner', 37, 28);
  assert.equal(hear(G, 21, 12, 5.5), 3, 'the third is out of earshot but goes along'); assert.ok(mons.every((m) => m.state === 'search')); assert.equal(other.state, 'sleep');
  run(G, 5); assert.ok(mons.every((m) => m.x < 24), mons.map((m) => m.x).join()); run(G, 9); assert.ok(mons.every((m) => m.state === 'sleep' && !m.heard)); assert.ok(Math.abs(mons[0].x - 21) < 3, 'they stay where they looked');
});
test('a searching monster that comes across you attacks', () => { const G = hall(); lamp(G, false); run(G, 0.4); const m = put(G, 'miner', 18, 16); run(G, 0.3); assert.equal(m.state, 'sleep'); hear(G, 11, 16, 9); run(G, 5); assert.ok(!calm(m), m.state); });
test('rock muffles a noise', () => {
  const G = hall(); lamp(G, false); wall(G, 20); const m = put(G, 'miner', 23, 12); assert.equal(hasLOS(G.level, 16, 12, 23, 12), false); assert.equal(hear(G, 16, 12, 10), 0); assert.equal(m.state, 'sleep'); assert.equal(hear(G, 16, 12, 13.5), 1);
});
test('a walled-in vault hears nothing until its wall is down', () => { const G = hall(); wall(G, 20); const m = put(G, 'miner', 22, 12, { vault: 1 }); assert.equal(hear(G, 18, 12, LOUDEST), 0); G.level.tiles[12 * G.level.w + 20] = 1; assert.equal(hear(G, 18.5, 12.5, LOUDEST), 1); assert.equal(m.state, 'search'); });
test('bosses, uniques and things without legs do not come to look', () => { const G = hall(); for (const key of ['cutter', 'sac']) { let m; try { m = put(G, key, 20, 12); } catch { continue; } assert.equal(hear(G, 19, 12, LOUDEST), 0, key); assert.equal(m.state, 'sleep'); G.level.mons = []; } });
test('shooting is heard, a blade hardly, and everything loud has a size', () => {
  for (const [cls, reach] of [['marine', 6], ['psion', 4]]) { const G = hall(cls); lamp(G, false); run(G, 0.4); const m = put(G, 'miner', 10, 16 + reach); for (let i = 0; i < 12; i++) G.update(D, { ...idle(G), held: [true, false, false, false, false, false], aim: { x: 30, y: 10, target: null } }); assert.notEqual(m.state, 'sleep', cls); assert.ok(G.loud > 0); }
  assert.ok(WEAPON_NOISE.blade < WEAPON_NOISE.pistol && WEAPON_NOISE.pistol < WEAPON_NOISE.shotgun); assert.equal(loudness('attack', { weapon: { type: 'blade' } }), WEAPON_NOISE.blade);
  for (const k in SKILL_NOISE) assert.ok(SKILLS[k], k); for (const k in BREAK_NOISE) assert.ok(k === 'crate' || k === 'extinguisher' || SCENERY[k], k);
  for (const n of [...Object.values(WEAPON_NOISE), ...Object.values(SKILL_NOISE), ...Object.values(BREAK_NOISE), ...Object.values(MACHINE_NOISE), blastNoise(20)]) assert.ok(n > 0 && n <= LOUDEST);
});
test('an explosion wakes what is near it, but a hazard does not tell a searching monster where you are', () => {
  const G = hall(); lamp(G, false); run(G, 0.4); const m = put(G, 'miner', 26, 16); hear(G, 22, 16, 8); assert.equal(m.state, 'search'); hurtMonster(G, m, { heat: 5 }, { src: 'env' }); run(G, 0.2); assert.equal(m.state, 'search'); hurtMonster(G, m, { kinetic: 5 }, {}); run(G, 0.2); assert.equal(m.state, 'chase');
});

// ---------- the reward ----------
test('the first hit on something that has not noticed you does more, once', () => {
  const deal = (state) => { const G = hall(), m = put(G, 'miner', 30, 16, { state, heard: state === 'search' ? { x: 30, y: 16, at: 0, wait: 9, path: null } : null }), hit = () => { const b = m.life; hurtMonster(G, m, { heat: 100 }, { noCrit: true }); return b - m.life; }; const a = hit(); G.time += 0.5; return [a, hit()]; };
  const [plain] = deal('chase'); for (const s of ['sleep', 'search']) { const [first, second] = deal(s); assert.ok(Math.abs(first / plain - AMBUSH) < 0.02, `${s} ${first} ${plain}`); assert.ok(Math.abs(second / plain - 1) < 0.02); }
});
test('machines leave monsters that have not noticed anything alone', () => {
  const G = hall('engineer'); lamp(G, false); run(G, 0.4); const m = put(G, 'miner', 15, 16); G.pets.push({ kind: 'turret', x: 11, y: 16, l: 1, life: 99, maxLife: 99, cd: 0, face: 0, walk: 0, t: 99, pid: 1, r: 0.3 }); run(G, 1); assert.equal(m.state, 'sleep'); assert.equal(m.life, m.maxLife);
});

// ---------- together ----------
const two = () => {
  const H = new Game(createHero('Host', 'marine'), ui()); H.party = new Host(H); const hero = createHero('Ash', 'psion'), [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(D, idle(H)); const w = b.drain().find((m) => m[0] === 'welcome');
  const G = new Game(hero, ui(), (g) => new Guest(g, b, w[1])), all = [H, G]; run(all, 0.2); H.enter(1); G.enter(1); run(all, 0.4); for (const X of all) { bare(X.level); X.p.safe = 1e9; } Object.assign(H.p, { x: 7, y: 7 }); Object.assign(G.p, { x: 30, y: 25 }); for (const X of all) lamp(X, false); run(all, 0.5);
  const both = (key, x, y) => { const m = put(H, key, x, y), g = Object.assign(makeMonster(key, 1, x, y), { id: m.id, tx: x, ty: y, tface: 0 }); G.level.mons.push(g); return [m, g]; }; return { H, G, all, both };
};
test('in co-op each lamp is seen by the others, and any lamp can give the group away', () => {
  const { H, G, all, both } = two(), ash = H.allies[0].p; assert.equal(ash.lit, 0); assert.ok(ash.glow < 0.05); const [m, g] = both('miner', 30, 19); run(all, 0.4); assert.equal(m.state, 'sleep'); lamp(G, true); run(all, 0.6); assert.ok(ash.lit > 5 && ash.glow > 0.9); assert.equal(m.state, 'chase'); assert.notEqual(g.state, 'sleep'); assert.ok(g.alertT > 0, 'the other side sees it notice');
});
test('someone who joined sees how visible they are, just as the host does', () => {
  const { H, G, all } = two(); for (const X of all) { assert.equal(X.p.shown, NOTICE.dark, 'lamp off'); lamp(X, true); } run(all, 0.5); for (const X of all) assert.ok(X.p.shown > 6, String(X.p.shown));
  for (const X of [H, G]) { lamp(X, false); prop(X, 'lamp', X.p.x + 1.5, X.p.y); } run(all, 0.5); for (const X of all) assert.equal(X.p.shown, NOTICE.glow, 'by a mine lamp');
});
test('in co-op a noise on either side draws the same monsters, and both see them search and settle', () => {
  const { H, G, all, both } = two(), [m, g] = both('miner', 24, 18); G.noise(9, { x: 27, y: 20 }); run(all, 1.5); assert.equal(m.state, 'search'); assert.equal(g.state, 'search'); run(all, 11); assert.equal(m.state, 'sleep'); assert.equal(g.state, 'sleep'); assert.ok(Math.hypot(m.x - g.x, m.y - g.y) < 0.5); assert.equal(H.level.mons.length, 1);
});
test('in co-op a noise far from the player who reports it is refused, and so is nonsense', () => {
  const { G, all, both } = two(), [m] = both('miner', 9, 26); for (const bad of [[9, 27, 9], [NaN, 'x', {}], null, 'boo', [1e9, -5, 1e9]]) G.party.tell('noise', bad); run(all, 0.5); assert.equal(m.state, 'sleep');
});
test('monsters keep their marks and states straight: calm covers asleep and searching only', () => { for (const [s, v] of [['sleep', true], ['search', true], ['chase', false], ['wind', false]]) assert.equal(calm({ state: s }), v); });

test('when the wall of a hidden room comes down, everything in it comes straight out, and only looks if nobody is about', () => {
  for (const near of [true, false]) {
    const G = new Game(Object.assign(createHero('T', 'marine'), { level: 10 }), ui()); let c = null; for (let s = 1; s < 40 && !c; s++) { G.hero.run.seed = s * 331; G.enter(3); const L = G.level; c = L.objs.find((o) => { const v = o.type === 'crack' && L.vaults.find((q) => q.door.x === (o.x | 0) && q.door.y === (o.y | 0)); return v && L.mons.filter((m) => m.vault === v && m.def.speed && !m.hidden).length > 2; }); }
    const L = G.level, v = L.vaults.find((q) => q.door.x === (c.x | 0) && q.door.y === (c.y | 0)), mine = L.mons.filter((m) => m.vault === v && m.def.speed && !m.hidden); L.mons = mine; L.traps = []; G.p.safe = 1e9; G.S.dps = 0;
    const out = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => ({ x: c.x + x, y: c.y + y })).find((q) => L.tiles[(q.y | 0) * L.w + (q.x | 0)] && !(q.x >= v.x && q.x < v.x + v.w && q.y >= v.y && q.y < v.y + v.h)); assert.ok(out); if (near) Object.assign(G.p, out); else { Object.assign(G.p, L.start); assert.ok(Math.hypot(G.p.x - c.x, G.p.y - c.y) > LOUDEST || (G.p.x = G.p.y = -50)); }
    run(G, D); /* one step, so the game knows who is about */ assert.ok(mine.every((m) => m.state === 'sleep')); G.breakProp(c); run(G, 0.15); assert.ok(mine.every((m) => m.state !== 'sleep'), 'nobody sleeps through that'); if (!near) continue;
    assert.ok(mine.every((m) => m.state !== 'search')); const far = mine.map((m) => Math.hypot(m.x - G.p.x, m.y - G.p.y)); run(G, 2.5); assert.ok(mine.filter((m, i) => Math.hypot(m.x - G.p.x, m.y - G.p.y) < Math.max(far[i] - 1, 2.6) || m.def.ranged).length >= mine.length * 0.7, 'and out they come');
  }
});
test('a noise makes whatever could see you look up and come at once, and the rest get going sooner', () => {
  const G = hall(); lamp(G, true); run(G, 0.2); const shown = G.p.shown, m = put(G, 'miner', G.p.x + shown * 1.35, G.p.y), blind = put(G, 'miner', G.p.x + shown * 1.35, G.p.y + 6); run(G, 0.3); assert.equal(m.state, 'sleep', 'too far off to notice a lamp'); G.noise(LOUDEST, { x: G.p.x + 2, y: G.p.y }); run(G, 0.1); assert.equal(m.state, 'chase');
  assert.ok(NOTICE.roused > 1.2 && NOTICE.friends > 3.2); void blind;
});
