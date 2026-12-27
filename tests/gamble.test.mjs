// Mr. Finch: three things in a crate, and you keep one.
import test from 'node:test'; import assert from 'node:assert/strict'; import { openCrate, cleanCrate, CRATE } from '../src/game/gamble.js'; import { baseOf, isCorker } from '../src/game/items.js'; import { PAID, withPurse } from '../src/ui/panels.js';

test('a crate holds three things of the kind you picked, all known and at least magic', () => {
  for (const type of ['rifle', 'helm', 'implant', 'belt', 'module']) for (let i = 0; i < 40; i++) { const c = openCrate(12, type); assert.equal(c.items.length, 3); assert.equal(new Set(c.items).size, 3); for (const it of c.items) { assert.equal(baseOf(it).type, type); assert.equal(it.known, true); assert.notEqual(it.rarity, 'normal'); } }
});
test('an open crate survives a save, and nonsense does not', () => {
  const c = openCrate(8, 'boots'), back = cleanCrate(JSON.parse(JSON.stringify(c))); assert.deepEqual(back.items, JSON.parse(JSON.stringify(c.items))); assert.equal(back.type, 'boots');
  for (const bad of [null, undefined, 4, {}, { items: 'x' }, { items: [] }, { items: [null, { base: 'nothing' }] }]) assert.equal(cleanCrate(bad), null); assert.equal(cleanCrate({ items: [...c.items, ...c.items] }).items.length, CRATE.items);
});
test('every counter that takes credits shows what you have', () => {
  for (const id of ['medic', 'broker', 'quartermaster', 'stash', 'wick', 'brannigan', 'pom', 'quill']) assert.ok(PAID.includes(id), id);
  const html = withPurse('<header><h2>Doc</h2><button class="x">×</button></header>', { credits: 12345 }); assert.match(html, /purse[^>]*>12,345 cr<\/span><button class="x"/);
});
