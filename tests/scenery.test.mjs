// Every skill that hurts monsters wears down the scenery as well, just like a swing does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { SKILLS } from '../src/data/classes.js';
import { giveWay } from '../src/game/seam.js';
import { ROOF } from '../src/data/seam.js';
import { makeMonster } from '../src/game/monsters.js';

const stub = () => ({ banner() {}, message() {}, rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {}, hostGone() {} });
const look = (G, i, at) => ({ move: null, held: [0, 1, 2, 3, 4, 5].map((k) => k === i), aim: { x: at.x, y: at.y, target: null } });
const run = (G, s, i, at) => { for (let t = 0; t < s; t += 1 / 30) { G.p.energy = 1e4; G.p.life = G.S.maxLife; G.p.safe = 1e9; G.update(1 / 30, look(G, i, at)); } };
/** One empty hall with somebody in the middle of it who knows one skill, in one of its versions. */
function hall(cls, id, form = 0, base = { marine: 'rifle1', psion: 'focus1', engineer: 'tool1', miner: 'pick1' }[cls]) {
  const h = createHero('T', cls); h.level = 50; Object.assign(h.attrs, { vitality: 300, might: 200, precision: 200, focus: 200 }); h.equip.weapon.base = base; if (id) { h.skills = { [id]: 8 }; h.slots = ['attack', id, null, null, null, null]; if (form) h.forms = { [id]: form }; }
  const G = new Game(h, stub()); G.enter(3); const L = G.level; Object.assign(L, { mons: [], traps: [], objs: [], born: [], areas: [], falls: [], piles: [], vaults: [] }); L.tiles.fill(0); L.block.fill(0); for (let y = 20; y < 40; y++) for (let x = 20; x < 40; x++) L.tiles[y * L.w + x] = 1; Object.assign(G.p, { x: 30.5, y: 30.5, face: 0 }); G.refresh(); return G;
}
const add = (G, type, x, y = 30.5) => { const L = G.level, o = { type, x, y, r: 0.5, solid: true, seed: 0.5, i: L.objs.length }; L.objs.push(o); L.block[(y | 0) * L.w + (x | 0)] = 1; return o; };
const worn = (o) => o.gone || o.type === 'rubble' || o.hp < 4;

const HITS = [
  ['marine', 'burst', 33.5], ['marine', 'grenade', 33.5], ['marine', 'rail', 33.5], ['marine', 'strike', 31.5, 'blade1'], ['marine', 'charge', 32.5], ['marine', 'slam', 32.5, 'hammer1'],
  ['psion', 'ember', 33.5], ['psion', 'immolate', 33.5], ['psion', 'flare', 33.5], ['psion', 'shard', 33.5], ['psion', 'nova', 32.5], ['psion', 'spark', 31.5],
  ['miner', 'twincut', 31.5], ['miner', 'breakthrough', 31.5], ['miner', 'scatter', 32.5], ['miner', 'shoulder', 32.5], ['miner', 'bringdown', 33.5],
];
for (const [cls, id, x, base] of HITS) test(`${SKILLS[id].name} wears down a desk, in all three versions`, () => {
  for (const form of [0, 1, 2]) { const G = hall(cls, id, form, base), desk = add(G, 'desk', x); run(G, 0.4, 1, desk); run(G, 3, -1, desk); assert.ok(worn(desk), `version ${form}: ${desk.type} ${desk.hp}`); }
});
test('a roof that comes down flattens what stood under it, but not the props that hold up the rest', () => {
  const G = hall('marine'), desk = add(G, 'desk', 34.5), prop = add(G, 'timber', 34.5, 31.5), far = add(G, 'desk', 38.5); giveWay(G, 34.5, 30.5, 2, false); run(G, ROOF.warn + 0.3, -1, desk); assert.equal(desk.type, 'rubble'); assert.equal(prop.type, 'timber'); assert.equal(far.hp, undefined);
});
test('Bring It Down leaves no desk standing', () => {
  for (const form of [0, 1, 2]) { const G = hall('miner', 'bringdown', form), all = [[33.5, 30.5], [34.5, 30.5], [33.5, 31.5]].map(([x, y]) => add(G, 'desk', x, y)); run(G, 0.3, 1, { x: 33.8, y: 30.8 }); run(G, 3, -1, all[0]); for (const o of all) assert.equal(o.type, 'rubble', `version ${form}`); }
});
test('fire and lightning that hit a monster reach the scenery next to it', () => {
  const G = hall('psion', 'chain'), desk = add(G, 'desk', 34.5, 31.3);
  const foe = makeMonster('nipper', 3, 34.5, 30.5); Object.assign(foe, { id: 1, life: 1e8, maxLife: 1e8, stun: 9, wake: true }); G.level.mons.push(foe); run(G, 0.5, 1, foe); run(G, 1, -1, foe); assert.ok(foe.life < foe.maxLife); assert.ok(worn(desk), `${desk.hp}`);
});
