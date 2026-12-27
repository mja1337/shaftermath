import test from 'node:test';
import assert from 'node:assert/strict';
import { createHero } from '../src/game/hero.js';
import { rollItem, makeChip } from '../src/game/items.js';
import { figure, gain, sorted } from '../src/ui/wares.js';
import { Assets } from '../src/render/gl/assets.js';
import { MODELS, UI_MODELS } from '../src/render/gl/models.js';

const plain = (type, ilvl) => ({ ...rollItem({ ilvl, type, rarity: 'normal' }), known: true }), G = () => ({ hero: Object.assign(createHero('Ada', 'marine'), { level: 60 }), S: { might: 999, reflex: 999, mind: 999, grit: 999 } });
test('the shop list on a phone says how much better or worse a thing is than what you wear', () => {
  const g = G(), h = plain('helm', 1), better = { ...h, armour: (h.armour || 1) + 7 }; g.hero.equip.helm = { ...h }; assert.equal(figure(h)[0], 'Armour'); assert.equal(gain(g.hero, h), 0); assert.ok(gain(g.hero, better) > 0); g.hero.equip.helm = better; assert.ok(gain(g.hero, h) < 0);
  g.hero.equip.helm = null; assert.equal(gain(g.hero, h), figure(h)[1], 'nothing worn: all of it is a gain'); assert.equal(gain(g.hero, { ...h, known: false }), null, 'an unscanned thing keeps its secret'); assert.equal(figure(makeChip('VEX')), null);
});
test('the best for you is at the top, and nothing on the shelf is missing from the list', () => {
  const g = G(), h = plain('helm', 1); g.hero.equip.helm = { ...h }; const list = [h, { ...h, armour: h.armour + 3 }, { ...h, armour: h.armour + 30 }, makeChip('VEX'), { ...h, back: 12 }].map((it, x) => ({ it, x, y: 0 })), S = sorted(g, list);
  assert.deepEqual([S.chips.length, S.back.length, Object.values(S).flat().length], [1, 1, list.length]); const usable = [...S.now, ...S.later]; assert.equal(usable.length, 3); assert.equal(S.now.length, 3); assert.deepEqual(S.now.map((e) => e.x), [2, 1, 0]);
});

/** Stands in for the workers and the graphics card: writes down which models were asked for. */
const bench = (lean) => {
  const asked = []; globalThis.Worker = class { postMessage(m) { asked.push(m); queueMicrotask(() => this.onmessage({ data: { id: m.id, r: { data: new Uint8Array(4), index: new Uint16Array(3), tris: 1, lo: [0, 0, 0], hi: [1, 1, 1] } } })); } terminate() { this.gone = true; } };
  const gl = new Proxy({}, { get: (t, k) => (/^[A-Z]/.test(String(k)) ? 1 : () => ({})) }); return { asked, A: new Assets({ gl, buffer: () => ({}) }, lean) };
};
const n = Object.keys(MODELS).length, ui = Object.keys(UI_MODELS).length, full = (asked) => asked.filter((m) => MODELS[m.model] && m.k === 1).length;
test('Low waits only for the simple models, and a higher setting gets the rest later', async () => {
  const { asked, A } = bench(false); await A.load(null, true); assert.equal(asked.filter((m) => MODELS[m.model]).length >= n, true); assert.ok(Object.values(A.m).filter((m) => m.hi && m.lo).length >= n); assert.ok(full(asked) < 20); await A.ui; assert.ok(A.m.boots.hi !== A.m.boots.lo, 'the skill pictures are made from the real thing');
  const simple = [...A.rough]; assert.ok(simple.length > n - 20); await A.finish(); assert.equal(A.rough.size, 0); assert.equal(full(asked), n); assert.ok(A.m[simple[0]].hi !== A.m[simple[0]].lo);
});
test('a higher setting picked while Low is still loading is not forgotten', async () => { const { asked, A } = bench(false), done = A.load(null, true); A.finish(); await done; await A.ui; await new Promise((ok) => setTimeout(ok, 20)); assert.equal(A.rough.size, 0); assert.equal(full(asked), n); });
test('the other settings load what they always did, and a phone lets its extra workers go', async () => {
  const { asked, A } = bench(false); await A.load(); await A.ui; assert.equal(asked.length, 2 * n + ui); assert.equal(A.rough.size, 0); const phone = bench(true); await phone.A.load(); await phone.A.ui; await new Promise((ok) => setTimeout(ok, 5)); assert.equal(phone.A.pool.all.length, 1); assert.equal(full(phone.asked), 0);
});
