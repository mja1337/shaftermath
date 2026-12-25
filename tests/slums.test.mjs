import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { generateFloor, buildTown } from '../src/game/mapgen.js';
import { SWITCHES, FIX, HAZARDS, canDisarm, pulse } from '../src/game/traps.js';
import { makeMonster } from '../src/game/monsters.js';
import { isFree } from '../src/game/path.js';
import { MODELS } from '../src/render/gl/models.js';
import { hasProp, floorSprite } from '../src/render/tiles.js';
import { FIRST, floorName, zoneOf, inSlums, ZONES } from '../src/data/depth.js';
import { Controls } from '../src/ui/controls.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const ui = (said = []) => ({ banner() {}, message(s) { said.push(s); }, rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {}, hostGone() {} });
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (G, s, ctl) => { for (let t = 0; t < s; t += 1 / 30) G.update(1 / 30, { ...idle(G), ...(ctl?.(t) || {}) }); };
const field = (cls) => { const G = new Game(createHero('Test', cls), ui()); G.enter(1); const L = G.level; L.mons = []; L.traps = []; L.objs = []; L.block.fill(0); return G; };
const trap = (G, kind, dx) => { const o = { kind, x: G.p.x + dx, y: G.p.y, r: 1, beat: 0 }; G.level.traps.push(o); return o; };
/** Every tile you can walk to from the start. */
const reach = (L) => { const seen = new Uint8Array(L.w * L.h), q = [(L.start.y | 0) * L.w + (L.start.x | 0)]; seen[q[0]] = 1; while (q.length) { const i = q.pop(); for (const j of [i - 1, i + 1, i - L.w, i + L.w]) if (L.tiles[j] && !seen[j] && L.block[j] !== 1) { seen[j] = 1; q.push(j); } } return seen; };

test('the first four floors are the slums, joined up from end to end, whatever the seed', () => {
  const kinds = new Set();
  for (let seed = 1; seed <= 60; seed++) for (let f = 1; f <= 4; f++) {
    const L = generateFloor(f, seed * 7919), seen = reach(L), at = (o) => (o.y | 0) * L.w + (o.x | 0), by = (o) => [0, 1, -1, L.w, -L.w].some((d) => seen[at(o) + d]); assert.ok(L.slum); assert.equal(zoneOf(f), 0);
    for (const o of L.objs) { kinds.add(o.type); if (['down', 'lift', 'up', 'sealed'].includes(o.type) || (o.type === 'chest' && !o.rich)) assert.ok(by(o), `seed ${seed} floor ${f}: no way to the ${o.type}`); }
  }
  for (const t of ['wagon', 'conduit', 'skip', 'tyres', 'firedrum', 'neon', 'heap', 'cart']) assert.ok(kinds.has(t), t); for (const t of ['stall', 'sofa', 'vending']) assert.ok(!kinds.has(t), `${t} is for the town, not down the mine`);
  for (const f of [5, 8, 12, 13, 16, 17, 20]) assert.ok(!generateFloor(f, 99).slum, 'the old mine and the rest stay as they were'); assert.ok(generateFloor(FIRST, 99).slum, 'Overtime borrows the streets too'); assert.ok(inSlums(1) && inSlums(4) && !inSlums(5) && !inSlums(13)); assert.ok(ZONES[0].name && floorName(1));
});
test('everything in the slums can be drawn, in both kinds of graphics', () => {
  const types = new Set(); for (let s = 1; s <= 30; s++) for (let f = 1; f <= 4; f++) for (const o of generateFloor(f, s * 31).objs) types.add(o.type); for (const o of buildTown().objs) types.add(o.type);
  for (const t of types) if (!['npc', 'portal', 'crack'].includes(t)) assert.ok(hasProp(t), `${t} in Classic 2D`);
  for (const m of ['stall0', 'stall1', 'stall2', 'wagon', 'conduit', 'skip', 'tyres', 'firedrum', 'neon0', 'neon1', 'heap0', 'heap1']) assert.ok(MODELS[m], m); assert.equal(typeof floorSprite, 'function');
});
test('nobody in town is shut in by the new clutter', () => {
  const L = buildTown(), seen = reach(L); for (const o of L.objs) if (['npc', 'stash', 'fabricator', 'board', 'lift'].includes(o.type)) { let ok = false; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) ok ||= seen[((o.y | 0) + y) * L.w + (o.x | 0) + x] === 1; assert.ok(ok, o.npc || o.type); }
  const used = new Set(); for (const o of L.objs) if (o.solid) { const k = `${o.x | 0},${o.y | 0}`; assert.ok(!used.has(k), `two things at ${k}`); used.add(k); }
});

test('an Engineer walks up to a trap and switches it off. It hurts nobody after that, monsters included', () => {
  for (const kind of SWITCHES) {
    const G = field('engineer'), o = trap(G, kind, 2.6); assert.ok(canDisarm(G, o)); G.level.clock = 1; let first = true;
    run(G, 3, () => { const c = first ? { order: { type: 'talk', o } } : null; first = false; return c; }); assert.ok(o.off, kind); assert.ok(!canDisarm(G, o)); assert.ok(G.p.life >= G.S.maxLife - 0.01, `${kind} hurt whoever was seeing to it`); assert.ok(Math.hypot(G.p.x - o.x, G.p.y - o.y) > o.r, 'from its edge, not from on top of it');
    G.p.x = o.x; G.p.y = o.y; const life = G.p.life = G.S.maxLife; const m = makeMonster('skitter', 1, o.x + 0.2, o.y); Object.assign(m, { id: ++G.ids.n, state: 'chase', life: 500, stun: 1e9 }); G.level.mons.push(m); run(G, 5); assert.ok(m.life >= 500, kind); assert.ok(G.p.life >= life - 0.01);
  }
});
test('walking off, clicking elsewhere or attacking puts the tools away again', () => {
  for (const c of [{ move: { x: 1, y: 0 } }, { order: { type: 'move', x: 1, y: 1 } }, { held: [false, true, false, false, false, false] }]) { const G = field('engineer'), o = trap(G, 'spikes', 1.8); G.interact(o); assert.ok(G.p.act?.fix); run(G, FIX * 0.6); assert.ok(G.p.act?.fix); G.update(1 / 30, { ...idle(G), ...c }); assert.ok(!G.p.act?.fix); run(G, FIX); assert.ok(!o.off); }
  const G = field('engineer'), o = trap(G, 'spikes', 1.8); G.interact(o); run(G, 0.2, () => ({ move: { x: -1, y: 0 } })); assert.ok(G.p.act?.fix, 'letting go of the key a moment late is fine'); run(G, FIX); assert.ok(o.off);
});
test('only Engineers can, and not fires, ice, or anything in the duelling arena', () => {
  for (const cls of ['marine', 'psion']) { const G = field(cls), o = trap(G, 'spikes', 1.6); assert.ok(!canDisarm(G, o)); G.interact(o); run(G, 2); assert.ok(!o.off); }
  const G = field('engineer'); for (const kind of ['fire', 'ice']) { const o = trap(G, kind, 1.6); G.interact(o); run(G, 2); assert.ok(!o.off); } const o = trap(G, 'spikes', 1.6); G.level.arena = true; assert.ok(!canDisarm(G, o)); G.level.arena = false;
  assert.deepEqual(Object.keys(HAZARDS).filter((k) => !SWITCHES.includes(k)).sort(), ['fire', 'gas', 'ice']); assert.ok(!pulse({ kind: 'spikes', off: true, beat: 0.5 }, 2.8).out);
});
test('the trap lights up for an Engineer in reach, but loot and lifts come first, and you can still shoot across one', () => {
  const G = field('engineer'), o = trap(G, 'steam', 1.6), page = { zoom: 1, labels: [], toPage: (x, y, z) => ({ x: (x - y) * 32, y: (x + y) * 16 - z }) }, c = new Controls({ mouse: {} }, page); G.level.seen.fill(1);
  assert.equal(c.near(G), o); const chest = { type: 'chest', x: G.p.x + 1.9, y: G.p.y, r: 0.45 }; G.level.objs.push(chest); assert.equal(c.near(G), chest); chest.open = true; assert.equal(c.near(G), o);
  c.input.mouse = page.toPage(o.x, o.y, 0); assert.equal(c.hover(G), o); c.byKeys = true; assert.equal(c.hover(G), null); G.interact(o); assert.equal(c.near(G), null, 'one job at a time');
});
test('a friend who joins later sees which traps are off, and cannot claim that a fire is', () => {
  const G = field('engineer'); trap(G, 'spikes', 2).off = true; trap(G, 'steam', 4); trap(G, 'fire', 6).off = true; const L = K.unpackFloor(JSON.parse(JSON.stringify(K.packFloor(G.level, false)))); assert.deepEqual(L.traps.map((o) => o.off), [true, false, false]); assert.ok(L.slum); assert.ok(isFree(L, L.start.x, L.start.y, 0.3));
});
test('a body left on the old floors 1 to 4 can still be reached now that they have a new shape', () => {
  for (let seed = 1; seed <= 25; seed++) for (const floor of [1, 4]) {
    const h = createHero('Test', 'marine'); h.run.seed = seed * 7919; h.run.corpses = [[3.5, 3.5], [30.2, 28.9], [50.5, 12.5]].map(([x, y]) => ({ floor, x, y, items: [], credits: 5 })); const G = new Game(h, ui()); G.enter(floor);
    const seen = reach(G.level), all = G.level.objs.filter((o) => o.type === 'corpse'); assert.equal(all.length, 3); for (const o of all) assert.ok(seen[(o.y | 0) * G.level.w + (o.x | 0)], `seed ${seed} floor ${floor}: body at ${o.x}, ${o.y}`);
  }
});
test('in co-op an Engineer switches a trap off for everybody, whoever is hosting', () => {
  const quiet = (G) => idle(G), step = (all, s) => { for (let t = 0; t < s; t += 1 / 30) for (const G of all) G.update(1 / 30, quiet(G)); };
  for (const [hc, gc] of [['engineer', 'marine'], ['marine', 'engineer']]) {
    const H = new Game(createHero('Host', hc), ui()); H.party = new Host(H); const hero = createHero('Friend', gc), [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, quiet(H)); const G = new Game(hero, ui(), (g) => new Guest(g, b, b.drain().find((m) => m[0] === 'welcome')[1])); const all = [H, G]; step(all, 0.2);
    for (let f = 1; f <= 4; f++) if (H.floorAt(f).traps.filter((o) => SWITCHES.includes(o.kind)).length > 1) { const near = (Q, i) => { const o = Q.level.traps[i]; Q.p.x = o.x + o.r + 0.6; Q.p.y = o.y; Q.p.safe = 1e9; }; H.floorAt(f).mons = []; const E = hc === 'engineer' ? H : G, M = E === H ? G : H, [i, j] = H.floorAt(f).traps.map((o, k) => (SWITCHES.includes(o.kind) ? k : -1)).filter((k) => k >= 0);
      E.enter(f); step(all, 0.5); near(E, i); E.interact(E.level.traps[i]); step(all, FIX + 0.4); assert.ok(E.level.traps[i].off); assert.ok(H.floorAt(f).traps[i].off, 'the host knows, wherever they are'); M.enter(f); step(all, 0.5); assert.ok(M.level.traps[i].off, 'and so does whoever comes later');
      near(E, j); E.interact(E.level.traps[j]); step(all, FIX + 0.4); assert.ok(M.level.traps[j].off, 'and whoever is there'); G.live?.(true); break; }
  }
});
