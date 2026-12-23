// The classes are compared with npm run bot. These keep what that found from slipping back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero, computeStats } from '../src/game/hero.js';
import { EFFECT } from '../src/game/skills.js';
import { makeMonster } from '../src/game/monsters.js';
import { SKILLS, sd, machineSd, PYLON_SLOW, MINE_STUN } from '../src/data/classes.js';
import { PLAN, manage } from '../tools/bot.mjs';

const quiet = { move: null, held: [], aim: { x: 0, y: 0 } };
const pit = () => {
  const h = createHero('T', 'engineer'); Object.assign(h, { level: 20, skills: { mine: 5, pylon: 5 } });
  const G = new Game(h, { died() {}, openPanel() {}, banner() {}, message() {} }); G.enter(1); G.level.mons = []; G.level.items = []; G.p.safe = 1e9;
  const m = makeMonster('loader', 20, G.p.x + 1.2, G.p.y); Object.assign(m, { id: 9001, state: 'chase', wake: true }); G.level.mons.push(m); return { G, m };
};
const until = (G, s, done) => { for (let t = 0; t < s; t += 1 / 30) { G.update(1 / 30, quiet); if (done()) return true; } return false; };

test('a Tesla Pylon slows what it zaps, and says so', () => {
  const { G, m } = pit(); EFFECT.pylon(G, { l: 5, x: G.p.x + 0.6, y: G.p.y + 0.6, S: G.S });
  assert.ok(until(G, 3, () => m.slow > 0)); assert.ok(m.slow <= PYLON_SLOW); assert.ok(m.life < m.maxLife);
  assert.ok(SKILLS.pylon.info(5, G.S).some((s) => /Slows/.test(s)));
});
test('a Proximity Mine staggers what survives it, and says so', () => {
  const { G, m } = pit(); m.life = m.maxLife = 1e6; EFFECT.mine(G, { l: 5, x: m.x, y: m.y, S: G.S });
  assert.ok(until(G, 3, () => m.stun > 0)); assert.ok(m.stun <= MINE_STUN); assert.ok(m.life < m.maxLife);
  assert.ok(SKILLS.mine.info(5, G.S).some((s) => s.includes(`${MINE_STUN} seconds`)));
});
test('machines grow with every point, though never as fast as spells, which come one at a time', () => {
  for (let l = 2; l <= 30; l++) { assert.ok(machineSd(1, l) > machineSd(1, l - 1) * 1.05, `level ${l}`); assert.ok(machineSd(1, l) < sd(1, l), `level ${l}`); }
});
test('the bots have on their bar what they spend their points on, so they measure the class and not a mistake', () => {
  for (const [name, plan] of Object.entries(PLAN)) {
    assert.ok(plan.bar.length <= 5, name);
    const h = createHero('B', plan.cls || name); if (plan.cls) h.style = name; Object.assign(h, { level: 24, skillPoints: 26, attrPoints: 115 });
    const G = new Game(h, { died() {}, openPanel() {} }); manage(G);
    for (const id of Object.keys(plan.main)) { assert.ok(h.skills[id] > 1, `${name} ${id}`); if (SKILLS[id].type !== 'passive') assert.ok(h.slots.includes(id), `${name} never presses ${id}`); }
    assert.equal(h.slots.length, 6); assert.equal(h.slots[0], 'attack'); assert.ok(computeStats(h).maxLife > 100);
  }
});
