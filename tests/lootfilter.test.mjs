// Pickup-cue rules: upgrades, Asset Register finds, and Protocol bases. The three filters start On.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RNG } from '../src/core/util.js';
import { UNIQUES, PROTOCOLS } from '../src/data/named.js';
import { rollItem, makeUnique, worthCue, LOOT_CUE, lootFilters } from '../src/game/items.js';
import { createHero, computeStats, worthCue as lootCue } from '../src/game/hero.js';
import { enter } from '../src/game/register.js';
import { fitOf } from '../src/game/fit.js';

const plain = (sockets, type = 'helm') => ({ ...rollItem({ ilvl: 12, type, rarity: 'normal', r: new RNG(3) }), sockets, chips: [], protocol: undefined, rarity: 'normal', known: true });
const ON = { upgrades: true, register: true, bases: true };
const OFF = { upgrades: false, register: false, bases: false };
const browser = (start = {}) => { const m = new Map(Object.entries(start)); globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } }; return m; };
let n = 0; const load = () => import(`../src/core/save.js?loot-${++n}`);
const marine = () => { const hero = createHero('T', 'marine'); return { hero, S: computeStats(hero) }; };

test('the three loot filters start on, and leftover rarity keys are ignored', async () => {
  assert.deepEqual(LOOT_CUE, ON);
  browser();
  assert.deepEqual((await load()).settings.loot, ON);
  browser({ 'shaftermath.settings': JSON.stringify({ volume: 0.4, loot: { sockets: true, magic: true, upgrades: false } }) });
  const kept = (await load()).settings.loot;
  assert.deepEqual(kept, { upgrades: false, register: true, bases: true });
  assert.equal(kept.sockets, undefined);
  assert.equal(kept.magic, undefined);
  assert.deepEqual(lootFilters({ unique: true }), ON);
});

test('a white with more armour is not an upgrade when Fit Check says the worn rare is better', () => {
  const { hero } = marine();
  hero.equip.gloves = { uid: 'rare-gloves', base: 'gloves1', ilvl: 1, rarity: 'rare', known: true, name: 'Rare Gloves', stats: { life: 40 }, sockets: 0, chips: [], armour: 3 };
  const white = { uid: 'white-gloves', base: 'gloves1', ilvl: 8, rarity: 'normal', known: true, stats: {}, sockets: 0, chips: [], armour: 4 };
  const S = computeStats(hero);
  assert.equal(fitOf(hero, white).kind, 'worse');
  assert.equal(lootCue(hero, S, white, { upgrades: true, register: false, bases: false }), false);
  hero.equip.gloves = null;
  assert.equal(lootCue(hero, computeStats(hero), white, { upgrades: true, register: false, bases: false }), true);
});

test('an unidentified blue is not an upgrade, and a scanned better blue is', () => {
  const { hero, S } = marine(), blue = { uid: 'blue-up', base: 'chest1', ilvl: 1, rarity: 'magic', known: false, stats: { life: 80 }, sockets: 0, chips: [], armour: 40 };
  assert.equal(lootCue(hero, S, blue, { upgrades: true, register: false, bases: false }), false);
  blue.known = true;
  assert.equal(lootCue(hero, S, blue, { upgrades: true, register: false, bases: false }), true);
  const junk = { uid: 'blue-junk', base: 'chest1', ilvl: 1, rarity: 'magic', known: true, stats: {}, sockets: 0, chips: [], armour: 4 };
  hero.equip.chest = { ...hero.equip.chest, armour: 80 };
  assert.equal(lootCue(hero, computeStats(hero), junk, { upgrades: true, register: false, bases: false }), false);
});

test('an unregistered unique gets the Register cue, and a registered one does not', () => {
  const { hero, S } = marine(), unique = makeUnique(UNIQUES.find((u) => !u.corker).id), stash = { seen: {} };
  assert.equal(unique.known, false);
  assert.equal(worthCue(unique, { upgrades: false, register: true, bases: false }, stash), true);
  assert.equal(lootCue(hero, S, unique, { upgrades: false, register: true, bases: false }, stash), true);
  enter(stash, 'unique', unique.unique);
  assert.equal(worthCue(unique, { upgrades: false, register: true, bases: false }, stash), false);
  assert.equal(lootCue(hero, S, unique, { upgrades: false, register: true, bases: false }, stash), false);
});

test('a two-socket white can still fill a missing Protocol, and a one-socket white cannot', () => {
  const { hero, S } = marine(), two = plain(2), one = plain(1), stash = { seen: {} };
  assert.ok(PROTOCOLS.some((p) => p.chips.length === 2 && p.types.includes('helm')));
  assert.equal(worthCue(two, { upgrades: false, register: false, bases: true }, stash, 'marine'), true);
  assert.equal(lootCue(hero, S, two, { upgrades: false, register: false, bases: true }, stash), true);
  assert.equal(worthCue(one, { upgrades: false, register: false, bases: true }, stash, 'marine'), false);
  assert.equal(lootCue(hero, S, one, { upgrades: false, register: false, bases: true }, stash), false);
  for (const p of PROTOCOLS.filter((q) => q.chips.length === 2 && q.types.includes('helm'))) enter(stash, 'proto', p.id);
  assert.equal(lootCue(hero, S, two, { upgrades: false, register: false, bases: true }, stash), false);
});

test('with every filter off, ground loot gets no quiet cue', () => {
  const { hero, S } = marine(), unique = makeUnique(UNIQUES.find((u) => !u.corker).id);
  assert.equal(lootCue(hero, S, unique, OFF), false);
  assert.equal(lootCue(hero, S, plain(2), OFF), false);
  assert.equal(lootCue(hero, S, { ...plain(0, 'chest'), rarity: 'magic', known: false }, OFF), false);
});
