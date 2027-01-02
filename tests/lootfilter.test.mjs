// Pickup-cue rules and loot-filter defaults. Every toggle starts Off, so ground loot looks as it did until a filter is turned on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RNG } from '../src/core/util.js';
import { UNIQUES } from '../src/data/named.js';
import { rollItem, makeUnique, worthCue, LOOT_CUE } from '../src/game/items.js';
import { createHero, computeStats, worthCue as lootCue } from '../src/game/hero.js';

const plain = (sockets) => ({ ...rollItem({ ilvl: 12, type: 'helm', rarity: 'normal', r: new RNG(3) }), sockets, chips: [], protocol: undefined, rarity: 'normal' });
const OFF = { unique: false, set: false, corker: false, sockets: false, relics: false, rare: false, magic: false, upgrades: false };
const browser = (start = {}) => { const m = new Map(Object.entries(start)); globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } }; return m; };
let n = 0; const load = () => import(`../src/core/save.js?loot-${++n}`);

test('every loot filter starts off, and missing settings keep every filter off', async () => {
  assert.deepEqual(LOOT_CUE, OFF);
  browser();
  assert.deepEqual((await load()).settings.loot, OFF);
  browser({ 'shaftermath.settings': JSON.stringify({ volume: 0.4, loot: { sockets: true } }) });
  const kept = (await load()).settings.loot;
  assert.equal(kept.sockets, true);
  assert.equal(kept.unique, false);
  assert.equal(kept.rare, false);
  assert.equal(kept.magic, false);
  assert.equal(kept.upgrades, false);
});

test('a socketed white and a unique get the quiet cue only after their filters are on, and a plain white never does', () => {
  const sock = plain(2), white = plain(0), unique = makeUnique(UNIQUES.find((u) => !u.corker).id), hero = createHero('T', 'marine'), S = computeStats(hero);
  assert.equal(worthCue(sock), false);
  assert.equal(worthCue(white), false);
  assert.equal(worthCue(unique), false);
  assert.equal(lootCue(hero, S, sock), false);
  assert.equal(lootCue(hero, S, white), false);
  assert.equal(lootCue(hero, S, unique), false);
  assert.equal(worthCue(sock, { sockets: true }), true);
  assert.equal(worthCue(white, { sockets: true }), false);
  assert.equal(worthCue(unique, { unique: true }), true);
  assert.equal(worthCue(unique, { sockets: true }), false);
  assert.equal(lootCue(hero, S, sock, { sockets: true }), true);
  assert.equal(lootCue(hero, S, white, { sockets: true, unique: true }), false);
  assert.equal(lootCue(hero, S, unique, { unique: true }), true);
});
