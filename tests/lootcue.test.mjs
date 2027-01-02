import test from 'node:test';
import assert from 'node:assert/strict';
import { RNG } from '../src/core/util.js';
import { UNIQUES, SETS } from '../src/data/named.js';
import { RELICS } from '../src/data/relics.js';
import { rollItem, makeUnique, makeSetPiece, makeChip, makeRelic, worthCue, LOOT_CUE } from '../src/game/items.js';
import { createHero, computeStats, worthCue as lootCue } from '../src/game/hero.js';
import { settings } from '../src/core/save.js';

const plain = (sockets) => ({ ...rollItem({ ilvl: 12, type: 'helm', rarity: 'normal', r: new RNG(3) }), sockets, chips: [], protocol: undefined, rarity: 'normal' });
const ON = { unique: true, set: true, corker: true, sockets: true, relics: true, rare: true, magic: true, upgrades: true };

test('with every filter off, ground loot gets no quiet cue', () => {
  const corker = UNIQUES.find((u) => u.corker), unique = UNIQUES.find((u) => !u.corker), piece = SETS[0].pieces[0].id;
  assert.equal(worthCue(plain(0)), false);
  assert.equal(worthCue(plain(2)), false);
  assert.equal(worthCue({ ...plain(0), rarity: 'magic' }), false);
  assert.equal(worthCue({ ...plain(0), rarity: 'rare' }), false);
  assert.equal(worthCue(makeUnique(unique.id)), false);
  assert.equal(worthCue(makeUnique(corker.id)), false);
  assert.equal(worthCue(makeSetPiece(piece)), false);
  assert.equal(worthCue(makeRelic(Object.keys(RELICS)[0])), false);
  assert.equal(worthCue(makeChip('IRO')), false);
  assert.equal(worthCue(makeChip('VEX')), false);
  assert.deepEqual(LOOT_CUE, { unique: false, set: false, corker: false, sockets: false, relics: false, rare: false, magic: false, upgrades: false });
});

test('turning a filter on marks that loot, and missing settings keep every filter off', () => {
  const sock = plain(3), white = plain(0), hero = createHero('T', 'marine'), S = computeStats(hero);
  const corker = UNIQUES.find((u) => u.corker), unique = UNIQUES.find((u) => !u.corker), piece = SETS[0].pieces[0].id;
  assert.equal(lootCue(hero, S, sock, settings.loot), false);
  assert.equal(lootCue(hero, S, white, settings.loot), false);
  assert.equal(worthCue(sock, { sockets: true }), true);
  assert.equal(worthCue(makeUnique(unique.id), { unique: true }), true);
  assert.equal(worthCue(makeUnique(corker.id), { corker: true }), true);
  assert.equal(worthCue(makeSetPiece(piece), { set: true }), true);
  assert.equal(worthCue(makeRelic(Object.keys(RELICS)[0]), { relics: true }), true);
  assert.equal(worthCue(makeChip('IRO'), { relics: true }), true);
  assert.equal(worthCue(makeChip('VEX'), ON), false);
  assert.equal(worthCue({ ...plain(0), rarity: 'rare' }, { rare: true }), true);
  assert.equal(worthCue({ ...plain(0), rarity: 'magic' }, { magic: true }), true);
  const was = settings.loot;
  settings.loot = { sockets: true };
  try { assert.equal(lootCue(hero, S, sock, settings.loot), true); assert.equal(lootCue(hero, S, makeChip('IRO'), settings.loot), false); }
  finally { settings.loot = was; }
});
