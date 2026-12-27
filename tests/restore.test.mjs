import test from 'node:test';
import assert from 'node:assert/strict';
import { createHero } from '../src/game/hero.js';

const listeners = {}; globalThis.addEventListener ||= (k, f) => { (listeners[k] ||= []).push(f); };
const m = new Map(); globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => m.delete(k) };
const S = await import('../src/core/save.js'), { KEEP, stale, setAside, points, store } = await import('../src/core/restore.js'), { since } = await import('../src/core/keep.js');
const kept = new Map(); store.all = async () => [...kept.values()]; store.put = async (p) => { kept.set(p.at, p); }; store.drop = async (at) => { kept.delete(at); };
const item = (uid) => ({ x: 0, y: 0, it: { uid, base: 'helm1', known: true, rarity: 'normal', ilvl: 5, stats: {}, sockets: 0, chips: [], armour: 3 } });
const hero = (name, more = {}) => Object.assign(createHero(name, 'marine', more.hardcore), more);

test('the newest few stay, and the last one of each of the days before', () => {
  const now = new Date(2026, 11, 27, 20).getTime(), min = 6e4, day = 864e5, ats = [...Array(12)].map((_, i) => now - i * 5 * min); assert.deepEqual(stale(ats, now), ats.slice(KEEP.last));
  const old = [1, 1.02, 2, 5, 9, 9.01].map((d) => Math.round(now - d * day)), drop = stale([...ats, ...old], now); assert.deepEqual([1, 2, 5].map((d) => drop.includes(Math.round(now - d * day))), [false, false, false], 'the three days it was last played, however long ago'); assert.ok([1.02, 9, 9.01].every((d) => drop.includes(Math.round(now - d * day))));
  assert.deepEqual(stale([], now), []);
});
test('one is put aside every five minutes of play and no more often, and never an empty one', async () => {
  const at = new Date(2026, 11, 27, 12).getTime(); assert.equal(await setAside(false, at), false, 'there is nobody yet'); const h = hero('Vex', { level: 14 }); S.saveHero(h);
  assert.equal(await setAside(false, at), true); assert.equal(await setAside(false, at + 299e3), false); assert.equal(await setAside(false, at + 300e3), true); assert.equal(await setAside(true, at + 301e3), true, 'unless it has to');
  assert.equal(await setAside(false, at - 9e6), true, 'a clock that was put back does not stop it'); const l = await points(); assert.equal(l.length, 4); assert.ok(l[0].at > l[1].at); assert.deepEqual(l[0].who, [{ name: 'Vex', level: 14, cls: 'marine' }]);
  store.put = async () => { throw new Error('full'); }; assert.equal(await setAside(true), false, 'a browser without room goes on without them'); store.put = async (p) => { kept.set(p.at, p); };
});
test('going back brings back levels, gear and stash, keeps newer characters, and can be undone', async () => {
  const vex = S.loadHeroes()[0]; vex.level = 14; S.saveHero(vex); S.stashFor(vex).items = [item('good')]; S.saveStash(); const then = S.snapshot();
  vex.level = 2; S.saveHero(vex); S.stashFor(vex).items = []; S.saveStash(); const bo = hero('Bo', { level: 3 }); S.saveHero(bo); const now = S.snapshot();
  assert.equal(S.goBack(then), 1); const by = (n) => S.loadHeroes().find((h) => h.name === n); assert.equal(by('Vex').level, 14); assert.equal(by('Bo').level, 3); assert.equal(S.stashFor(vex).items[0].it.uid, 'good');
  S.goBack(now); assert.equal(by('Vex').level, 2); assert.equal(S.stashFor(vex).items.length, 0);
});
test('a Hardcore character who died stays dead, even when deleted since', () => {
  const h = hero('Mort', { hardcore: true, level: 20 }); S.saveHero(h); const then = S.snapshot(); h.dead = true; S.saveHero(h); S.goBack(then); const mort = () => S.loadHeroes().find((q) => q.name === 'Mort'); assert.equal(mort().dead, true);
  h.dead = false; S.saveHero(h); assert.equal(S.goBack(then) > 0 && mort().dead, false, 'someone a teammate got up is not dead'); h.dead = true; S.saveHero(h);
  S.deleteHero(h.id); S.goBack(then); assert.equal(mort(), undefined);
});
test('nonsense is refused and changes nothing', () => { const was = JSON.stringify(S.loadHeroes()); for (const bad of ['null', '{}', '{"game":"other","heroes":{}}', '{"game":"shaftermath","heroes":{"a":{"id":"a","level":"9"}}}']) { try { S.goBack(bad); } catch { /* as it should */ } } assert.equal(JSON.stringify(S.loadHeroes()), was); });
test('a damaged save is put to one side and not written over', async () => {
  const text = m.get('shaftermath.heroes'); m.set('shaftermath.heroes', text.slice(0, -40)); const T = await import('../src/core/save.js?damaged'); assert.deepEqual([...T.damaged], ['heroes']); assert.equal(m.get('shaftermath.heroes.damaged'), text.slice(0, -40)); assert.equal(T.loadHeroes().length, 0);
  T.goBack(text.startsWith('{') ? `{"game":"shaftermath","v":1,"heroes":${text},"stash":null}` : ''); assert.ok(T.loadHeroes().length > 0); assert.equal(T.damaged.length, 0, 'and the title screen stops saying so');
  m.set('shaftermath.heroes', '"x"'); const U = await import('../src/core/save.js?word'); assert.deepEqual([...U.damaged], ['heroes']);
});
test('what another tab puts in the stash is there, so the next save here does not undo it', () => {
  const h = hero('Tab'); S.stashFor(h).items = []; S.saveStash(); const theirs = JSON.parse(m.get('shaftermath.stash')); theirs.soft.items.push(item('theirs')); m.set('shaftermath.stash', JSON.stringify(theirs)); assert.equal(S.stashFor(h).items.length, 0);
  assert.ok(listeners.storage?.length, 'it listens'); for (const f of listeners.storage) f({ key: 'shaftermath.stash' }); assert.equal(S.stashFor(h).items[0].it.uid, 'theirs'); S.stashFor(h).items.push(item('mine')); S.saveStash(); assert.equal(JSON.parse(m.get('shaftermath.stash')).soft.items.length, 2);
  m.set('shaftermath.stash', '{"soft":5}'); for (const f of listeners.storage) f({ key: 'shaftermath.stash' }); assert.equal(S.stashFor(h).items.length, 2, 'and nonsense is not');
});
test('how long ago is said in plain words', () => { const now = new Date(2026, 11, 27, 20).getTime(); assert.deepEqual([0, 1, 12, 60, 200, 60 * 26].map((q) => since(now - q * 6e4, now)), ['just now', '1 minute ago', '12 minutes ago', '1 hour ago', '3 hours ago', 'yesterday']); });
