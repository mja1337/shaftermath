import test from 'node:test';
import assert from 'node:assert/strict';
import { RNG } from '../src/core/util.js';
import { UNIQUES, SETS } from '../src/data/named.js';
import { RELICS } from '../src/data/relics.js';
import { rollItem, makeUnique, makeSetPiece, makeChip, makeRelic, worthCue, LOOT_CUE } from '../src/game/items.js';
import { createHero, computeStats, worthCue as lootCue } from '../src/game/hero.js';
import { settings } from '../src/core/save.js';

const plain = (sockets, type = 'helm') => ({ ...rollItem({ ilvl: 12, type, rarity: 'normal', r: new RNG(3) }), sockets, chips: [], protocol: undefined, rarity: 'normal', known: true });
const OFF = { upgrades: false, register: false, bases: false };

test('the quiet cue defaults mark Register finds and Protocol bases, not chips or unidentified blues', () => {
  const corker = UNIQUES.find((u) => u.corker), unique = UNIQUES.find((u) => !u.corker), piece = SETS[0].pieces[0].id;
  const hero = createHero('T', 'marine'), S = computeStats(hero), stash = { seen: {} };
  assert.deepEqual(LOOT_CUE, { upgrades: true, register: true, bases: true });
  assert.equal(worthCue(plain(0), LOOT_CUE, stash, 'marine'), false);
  assert.equal(worthCue(plain(2), LOOT_CUE, stash, 'marine'), true);
  assert.equal(worthCue({ ...plain(0, 'chest'), rarity: 'magic', known: false }, LOOT_CUE, stash, 'marine'), false);
  assert.equal(worthCue(makeUnique(unique.id), LOOT_CUE, stash), true);
  assert.equal(worthCue(makeUnique(corker.id), LOOT_CUE, stash), true);
  assert.equal(worthCue(makeSetPiece(piece), LOOT_CUE, stash), true);
  assert.equal(worthCue(makeRelic(Object.keys(RELICS)[0]), LOOT_CUE, stash), false);
  assert.equal(worthCue(makeChip('IRO'), LOOT_CUE, stash), false);
  assert.equal(lootCue(hero, S, { ...plain(0, 'chest'), rarity: 'magic', known: false }, LOOT_CUE, stash), false);
});

test('turning a filter off leaves that loot unmarked', () => {
  const sock = plain(2), hero = createHero('T', 'marine'), S = computeStats(hero), stash = { seen: {} };
  const unique = UNIQUES.find((u) => !u.corker);
  assert.equal(lootCue(hero, S, sock, { upgrades: false, register: false, bases: true }, stash), true);
  assert.equal(lootCue(hero, S, sock, { upgrades: false, register: false, bases: false }, stash), false);
  assert.equal(worthCue(makeUnique(unique.id), { register: true }, stash), true);
  assert.equal(worthCue(makeUnique(unique.id), OFF, stash), false);
  const was = settings.loot;
  settings.loot = { upgrades: false, register: false, bases: true };
  try { assert.equal(lootCue(hero, S, sock, settings.loot, stash), true); assert.equal(lootCue(hero, S, makeChip('IRO'), settings.loot, stash), false); }
  finally { settings.loot = was; }
});
