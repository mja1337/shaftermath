import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { EFFECT } from '../src/game/skills.js';
import { makeMonster } from '../src/game/monsters.js';
import { angleDiff } from '../src/core/util.js';

const say = () => ({ banner() {}, message() {}, rumble() {}, changed() {}, openPanel() {}, save() {}, died() {} });
/** An Engineer with four drones on an empty floor. */
const squad = () => { const h = createHero('T', 'engineer'); Object.assign(h, { level: 40, skills: { drone: 16, mine: 5, turret: 5 } }); const G = new Game(h, say()); G.refresh(); G.enter(2); const L = G.level; Object.assign(L, { mons: [], objs: [], traps: [] }); L.block.fill(0); L.tiles.fill(1); Object.assign(G.p, { x: 25, y: 25, safe: 1e9 }); for (let i = 0; i < 4; i++) EFFECT.drone(G, { l: 16, x: 25, y: 25, S: G.S }); return G; };
const drones = (G) => G.pets.filter((t) => t.kind === 'drone');
const fly = (G, s, move, each) => { for (let t = 0; t < s; t += 1 / 60) { const was = drones(G).map((q) => ({ x: q.x, y: q.y, vx: q.vx, vy: q.vy, face: q.face })); G.update(1 / 60, { move, held: [], aim: { x: G.p.x + 1, y: G.p.y, target: null } }); each?.(was); } };

test('drones speed up, slow down and turn without a jolt, even when a mine is laid or you stop dead', () => {
  const G = squad(); fly(G, 2, null); assert.equal(drones(G).length, 4); let jolt = 0, spin = 0, far = 0; const look = (was) => drones(G).forEach((q, i) => { jolt = Math.max(jolt, Math.hypot(q.vx - was[i].vx, q.vy - was[i].vy)); spin = Math.max(spin, Math.abs(angleDiff(was[i].face, q.face))); far = Math.max(far, Math.hypot(q.x - G.p.x, q.y - G.p.y)); });
  fly(G, 1.2, { x: 1, y: 0 }, look); fly(G, 1, null, look); fly(G, 1, { x: -0.7, y: 0.7 }, look); EFFECT.mine(G, { l: 5, x: G.p.x, y: G.p.y, S: G.S }); fly(G, 1.5, null, look);
  assert.ok(jolt < 1, `jolt ${jolt.toFixed(2)}`); assert.ok(spin < 0.5, `spin ${spin.toFixed(2)}`); assert.ok(far < 2.2, `far ${far.toFixed(2)}`);
});
test('drones share the ring between them, whatever else you have built', () => {
  const G = squad(); EFFECT.turret(G, { l: 5, x: 27, y: 25, S: G.S }); fly(G, 3, null); const l = drones(G); for (const a of l) for (const b of l) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 1.1);
});
test('a drone comes back when it is left behind, and still hits what it shoots at', () => {
  const G = squad(), [d] = drones(G); Object.assign(d, { x: 45, y: 45 }); fly(G, 1, null); assert.ok(Math.hypot(d.x - G.p.x, d.y - G.p.y) < 3);
  const m = makeMonster('skitter', 1, 29, 25); Object.assign(m, { id: 9001, state: 'chase', wake: true, life: 1e6, maxLife: 1e6, stun: 1e9 }); G.level.mons.push(m); fly(G, 3, null); assert.ok(m.life < m.maxLife - 1); for (const q of drones(G)) assert.ok(Math.abs(angleDiff(q.face, Math.atan2(m.y - q.y, m.x - q.x))) < 0.3);
});
