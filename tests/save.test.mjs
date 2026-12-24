import test from 'node:test';
import assert from 'node:assert/strict';
import { createHero } from '../src/game/hero.js';

const browser = (start = {}) => { const m = new Map(Object.entries(start)); globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } }; return m; };
let n = 0; const load = () => import(`../src/core/save.js?${++n}`);
const old = () => { const h = createHero('Vera', 'psion'); h.savedAt = 5; h.level = 9; return h; };

test('characters, stash and settings from before the rename are still there', async () => {
  const h = old(), stash = { soft: { w: 10, h: 10, items: [{ uid: 'x' }] }, hard: { w: 10, h: 10, items: [] } };
  const m = browser({ 'blackseam.heroes': JSON.stringify({ [h.id]: h }), 'blackseam.stash': JSON.stringify(stash), 'blackseam.settings': '{"volume":0.2}' }), S = await load();
  assert.deepEqual(S.loadHeroes().map((x) => [x.name, x.level]), [['Vera', 9]]); assert.equal(S.stashFor(h).items[0].uid, 'x'); assert.equal(S.settings.volume, 0.2);
  assert.ok(m.has('blackseam.heroes'), 'the old copy stays as a backup');
  S.deleteHero(h.id); assert.equal((await load()).loadHeroes().length, 0, 'a deleted character does not come back');
});

test('newer saves win over ones from before the rename, and a new browser starts empty', async () => {
  const a = old(), b = { ...old(), id: 'b', name: 'New' }; browser({ 'blackseam.heroes': JSON.stringify({ [a.id]: a }), 'shaftermath.heroes': JSON.stringify({ b }) });
  assert.deepEqual((await load()).loadHeroes().map((x) => x.name), ['New']);
  browser(); assert.equal((await load()).loadHeroes().length, 0);
});

test('save files from before and after the rename can both be imported', async () => {
  for (const game of ['blackseam', 'shaftermath']) { browser(); const S = await load(), h = old(); assert.equal(S.importSave(JSON.stringify({ game, v: 1, heroes: { [h.id]: h } })), 1); assert.equal(S.loadHeroes()[0].name, 'Vera'); }
  browser(); const S = await load(); assert.throws(() => S.importSave('{"game":"other","heroes":{}}'), /Not a Shaftermath save/);
});

test('an exported save is named after the local date and time', async () => {
  browser(); const S = await load();
  assert.equal(S.saveName(new Date(2026, 0, 5, 9, 7)), 'shaftermath-2026-01-05-0907.json');
  assert.match(S.saveName(), /^shaftermath-\d{4}-\d\d-\d\d-\d{4}\.json$/);
});
test('when the browser refuses to store anything, a new character can still be played, and the title screen says so', async () => {
  const no = () => { throw new Error('Access is denied for this document.'); };
  for (const [why, fake] of [['blocked', { getItem: no, setItem: no, removeItem: no }], ['full', { getItem: () => null, setItem: no, removeItem() {} }]]) {
    globalThis.localStorage = fake; const S = await load(), h = old(); assert.equal(S.canSave(), false, why); assert.equal(S.saveHero(h), false, why);
    assert.equal(S.loadHeroes().find((x) => x.id === h.id)?.name, 'Vera', `${why}: the character is there to start the game with`); h.level = 10; S.saveHero(h); assert.equal(S.loadHeroes()[0].level, 10, `${why}: and stays up to date`); S.deleteHero(h.id); assert.equal(S.loadHeroes().length, 0, why);
  }
  const m = browser(); globalThis.localStorage.removeItem = (k) => m.delete(k); const S = await load(), h = old(); assert.equal(S.canSave(), true); assert.equal(S.saveHero(h), true); assert.deepEqual([...m.keys()], ['shaftermath.heroes'], 'nothing extra is left behind'); globalThis.localStorage.setItem = no; h.level = 20; S.saveHero(h); assert.equal(S.loadHeroes()[0].level, 20, 'a newer copy wins over the stored one'); assert.equal(S.canSave(), false);
});
