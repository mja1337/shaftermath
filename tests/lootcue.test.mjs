import test from 'node:test';
import assert from 'node:assert/strict';
import { RNG } from '../src/core/util.js';
import { UNIQUES, SETS } from '../src/data/named.js';
import { RELICS } from '../src/data/relics.js';
import { rollItem, makeUnique, makeSetPiece, makeChip, makeRelic, worthCue, LOOT_CUE } from '../src/game/items.js';
import { createHero, computeStats, worthCue as lootCue } from '../src/game/hero.js';
import { settings } from '../src/core/save.js';

const plain = (sockets) => ({ ...rollItem({ ilvl: 12, type: 'helm', rarity: 'normal', r: new RNG(3) }), sockets, chips: [], protocol: undefined, rarity: 'normal' });

test('the quiet cue marks socketed whites, uniques, sets, relics and beamed chips, and leaves plain whites unmarked', () => {
  const corker = UNIQUES.find((u) => u.corker), unique = UNIQUES.find((u) => !u.corker), piece = SETS[0].pieces[0].id;
  assert.equal(worthCue(plain(0)), false);
  assert.equal(worthCue(plain(2)), true);
  assert.equal(worthCue({ ...plain(0), rarity: 'magic' }), false);
  assert.equal(worthCue({ ...plain(0), rarity: 'rare' }), false);
  assert.equal(worthCue(makeUnique(unique.id)), true);
  assert.equal(worthCue(makeUnique(corker.id)), true);
  assert.equal(worthCue(makeSetPiece(piece)), true);
  assert.equal(worthCue(makeRelic(Object.keys(RELICS)[0])), true);
  assert.equal(worthCue(makeChip('IRO')), true);
  assert.equal(worthCue(makeChip('VEX')), false);
  assert.deepEqual(LOOT_CUE, { unique: true, set: true, corker: true, sockets: true, relics: true, rare: false, magic: false, upgrades: false });
});

test('saved loot toggles override the defaults, and missing settings keep the cue on', () => {
  const sock = plain(3), white = plain(0), hero = createHero('T', 'marine'), S = computeStats(hero);
  assert.equal(lootCue(hero, S, sock, settings.loot), true);
  assert.equal(lootCue(hero, S, white, settings.loot), false);
  assert.equal(worthCue(sock, { sockets: false }), false);
  assert.equal(worthCue(makeUnique(UNIQUES.find((u) => !u.corker).id), { unique: false }), false);
  const was = settings.loot;
  settings.loot = { sockets: false };
  try { assert.equal(lootCue(hero, S, sock, settings.loot), false); assert.equal(lootCue(hero, S, makeChip('IRO'), settings.loot), true); }
  finally { if (was === undefined) delete settings.loot; else settings.loot = was; }
});
