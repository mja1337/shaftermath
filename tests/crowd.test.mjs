// How much tougher the swarm gets with each player: as it always was for up to three, and gentler blows from the fourth on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMonster, toughen } from '../src/game/monsters.js';
import { CROWD, heads, MONSTERS } from '../src/data/monsters.js';
import { SEATS } from '../src/net/digits.js';

const near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-6, `${why}: ${a}, not ${b}`), boss = Object.keys(MONSTERS).find((k) => MONSTERS[k].boss);
/** Times the life and times the damage of one that meets a single player. */
const grown = (key, n) => { const m = makeMonster(key, 8, 0, 0), { maxLife, dmgK } = m; toughen(m, n); return { life: m.maxLife / maxLife, dmg: m.dmgK / dmgK }; };

test('up to three players, nothing about the swarm has changed', () => {
  for (const [n, life, dmg, bossLife, bossDmg] of [[1, 1, 1, 1, 1], [2, 1.8, 1.5, 2.05, 1.25], [3, 2.6, 2, 3.1, 1.5]]) {
    const m = grown('miner', n), b = grown(boss, n); near(m.life, life, `life for ${n}`); near(m.dmg, dmg, `damage for ${n}`); near(b.life, bossLife, `a boss’s life for ${n}`); near(b.dmg, bossDmg, `a boss’s damage for ${n}`);
  }
});

test('what four, five and six players meet', () => {
  for (const [n, life, dmg, bossLife, bossDmg] of [[4, 3.4, 2.25, 4.15, 1.625], [5, 4.2, 2.375, 5.2, 1.6875], [6, 5, 2.4375, 6.25, 1.71875]]) {
    const m = grown('miner', n), b = grown(boss, n); near(m.life, life, `life for ${n}`); near(m.dmg, dmg, `damage for ${n}`); near(b.life, bossLife, `a boss’s life for ${n}`); near(b.dmg, bossDmg, `a boss’s damage for ${n}`);
  }
});

test('from the fourth player on every one still makes them stronger, but each by less, so that no single blow gets out of hand', () => {
  for (const key of ['miner', boss]) {
    const all = Array.from({ length: SEATS }, (_, i) => grown(key, i + 1));
    for (let n = 4; n <= SEATS; n++) { const [a, b, c] = [all[n - 3], all[n - 2], all[n - 1]]; assert.ok(c.life > b.life && c.dmg > b.dmg, `${key}: ${n} players are not easier than ${n - 1}`); assert.ok(c.dmg - b.dmg < b.dmg - a.dmg - 1e-9, `${key}: player ${n} adds less to a blow than the one before`); }
  }
  assert.equal(heads(3, 0.1), 2); assert.equal(heads(SEATS), SEATS - 1); assert.ok(CROWD.fewer.dmg < 1 && CROWD.fewer.life > 0);
});

test('players coming and going leave a monster as it was, wounds and all', () => {
  for (const key of ['miner', boss]) { const m = makeMonster(key, 8, 0, 0), { maxLife, dmgK } = m; m.life = maxLife / 4; for (const n of [6, 2, 5, 3, 4, 1]) { toughen(m, n); near(m.life / m.maxLife, 0.25, 'its share of life'); } near(m.maxLife / maxLife, 1, 'life'); near(m.dmgK / dmgK, 1, 'damage'); }
});
