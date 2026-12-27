// What the map says about the floor, the lift and the way down
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { ways } from '../src/game/goals.js';
import { openShaft } from '../src/game/overtime.js';
import { FLOORS, FIRST, ZONES } from '../src/data/depth.js';

const stub = () => ({ banner() {}, message() {}, rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {} });
const start = () => { const G = new Game(createHero('New', 'marine'), stub()); G.p.safe = 1e9; for (const z of ZONES) G.run.cleared[z.boss] = true; return G; };
const show = (G, type) => { const L = G.level, o = L.objs.find((q) => q.type === type); L.explored[(o.y | 0) * L.w + (o.x | 0)] = 1; return o; };

test('every floor has a lift and a way down to find, and the map says how far you are with each', () => {
  const G = start(); assert.deepEqual(ways(G), {}, 'nothing to look for in town');
  for (const f of [...Array(FLOORS)].map((_, i) => i + 1).concat(FIRST)) {
    G.run.lifts = []; G.enter(f); const L = G.level; L.explored.fill(0); assert.deepEqual(ways(G), { lift: 'lost', down: 'lost' }, `floor ${f}`);
    const o = show(G, 'lift'); assert.equal(ways(G).lift, 'off', `floor ${f}`); G.run.lifts.push(o.floor); assert.equal(ways(G).lift, 'on'); L.explored.fill(0); assert.equal(ways(G).lift, 'on', 'a friend may have found it');
    const shut = L.objs.some((q) => q.type === 'sealed'); show(G, shut ? 'sealed' : 'down'); assert.equal(ways(G).down, shut ? 'shut' : 'open'); if (shut) { openShaft(L); assert.equal(ways(G).down, 'open'); }
  }
});
test('somebody whose gear always knows the way down is told so', () => { const G = start(); G.enter(2); G.level.explored.fill(0); G.S = { ...G.S, knack: { way: 1 } }; assert.equal(ways(G).down, 'open'); assert.equal(ways(G).lift, 'lost'); });
