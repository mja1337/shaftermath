// What is used once: the Assay Notes and the Transfer Order. Where they drop, what they do, and that a change of class loses nothing.
import test from 'node:test'; import assert from 'node:assert/strict';
import { RELICS, NOTES, relicChance, firstFloor } from '../src/data/relics.js';
import { BASES, TYPE_WEIGHT, barred } from '../src/data/bases.js';
import { CLASSES } from '../src/data/classes.js';
import { UNIQUES, SETS } from '../src/data/named.js';
import { makeRelic, rollItem, makeUnique, itemLines, itemName } from '../src/game/items.js';
import { rollDrops } from '../src/game/loot.js';
import { createHero, changeClass, newPoints, shed, computeStats, equipProblem } from '../src/game/hero.js';
import { autoPlace, makeGrid } from '../src/game/grid.js';
import { learn, knows, stacked } from '../src/game/tray.js';
import { sound } from '../src/game/check.js';
import { cleanItem, neat } from '../src/net/pack.js';
import { Game } from '../src/game/world.js';
const stub = () => new Proxy({}, { get: () => () => {} }), IDS = Object.keys(CLASSES), sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const things = (h) => [...Object.values(h.equip), ...Object.values(h.alt || {}), ...h.inv.items.map((e) => e.it), h.held].filter(Boolean).map((it) => it.uid).sort();
/** Somebody who has played for a while: points spent, both weapon sets full. */
const grown = (cls, level = 20) => { const h = createHero('Ash', cls); h.level = level; h.skillPoints += level - 1; h.attrPoints += (level - 1) * 5; for (const k of Object.keys(h.attrs).slice(0, 3)) { h.attrs[k] += 9; h.attrPoints -= 9; } const s = Object.keys(h.skills)[0]; h.skills[s] += 5; h.skillPoints -= 5; h.slots[2] = s; return h; };

test('each kind of paperwork drops about as often as it says, from its level on, and never to somebody who has read it', () => {
  for (const id in RELICS) { const q = RELICS[id]; assert.equal(relicChance(id, 'leader', q.lvl - 1), 0, `${id} is too early`); assert.equal(relicChance(id, 'normal', 99), 0); const floor = ['leader', 2.3, 'champion', 5.8, 'cutter', 0.7, 'vault', 1.3, 'chest', 1.5, 'boss', 1 / 6]; let n = 0; for (let i = 0; i < floor.length; i += 2) n += relicChance(id, floor[i], 60) * floor[i + 1]; assert.ok(Math.abs(1 / n / q.floors - 1) < 0.08, `${id}: one in ${1 / n} floors, not ${q.floors}`); }
  assert.ok(RELICS.corker.floors > RELICS.set.floors * 5 && RELICS.set.floors > RELICS.unique.floors, 'each is rarer than the last');
  const found = (skip, lvl) => { const n = {}; for (let i = 0; i < 9000; i++) for (const d of rollDrops('boss', lvl, { skip })) if (d.it?.relic) n[d.it.relic] = (n[d.it.relic] || 0) + 1; return n; };
  const all = found([], 60); assert.ok(all.unique > all.set && all.set > (all.corker || 0), JSON.stringify(all)); assert.deepEqual(Object.keys(found(NOTES, 60)), ['transfer']); assert.deepEqual(Object.keys(found([], RELICS.transfer.lvl)), ['transfer']);
  for (const id in RELICS) { const t = [1, 2, 3].find((n) => firstFloor(RELICS[id].lvl, n)); assert.ok(t, `${id} can be found somewhere`); } assert.ok(firstFloor(RELICS.transfer.lvl, 1) <= 9);
  for (let i = 0; i < 4000; i++) assert.notEqual(rollItem({ ilvl: 60, cls: IDS[i % 4] }).base, 'relic', 'and nothing else rolls into one');
});
test('paperwork reads properly, cannot be worn, and survives a save and the network', () => {
  const G = new Game(createHero('Ash', 'marine'), stub());
  for (const id in RELICS) { const it = makeRelic(id); assert.equal(itemName(it), RELICS[id].name); assert.ok(itemLines(it).some((l) => (l.t || l.text || l[0]) && JSON.stringify(l).includes('Used up'))); assert.ok(equipProblem(G.hero, G.S, it)); const back = cleanItem(JSON.parse(JSON.stringify(neat(it)))); assert.equal(back.relic, id); assert.equal(itemName(back), RELICS[id].name); assert.ok(autoPlace(G.hero.inv, it)); }
  assert.ok(sound(JSON.parse(JSON.stringify(G.hero)))); for (const bad of ['constructor', 'nope', null, 7]) { assert.equal(cleanItem({ ...makeRelic('set'), relic: bad }), null, String(bad)); const h = JSON.parse(JSON.stringify(G.hero)); h.inv.items[0].it.relic = bad; assert.ok(!sound(h), String(bad)); }
});
test('notes that are read stay read, and anything odd in a stash is dropped', () => {
  const g = makeGrid(10, 10); assert.ok(!knows(g, 'set')); assert.ok(learn(g, 'set')); assert.ok(!learn(g, 'set'), 'once is enough'); assert.ok(!learn(g, 'transfer')); assert.ok(!learn(g, 'nope')); assert.deepEqual(g.notes, ['set']);
  assert.deepEqual(stacked(JSON.parse(JSON.stringify(g))).notes, ['set']); assert.deepEqual(stacked({ ...makeGrid(10, 10), notes: ['corker', 'x', 'corker', null] }).notes, ['corker']); assert.equal(stacked({ ...makeGrid(10, 10), notes: 'set' }).notes, undefined); assert.ok(!knows({ notes: 'set' }, 'set')); assert.ok(!knows(null, 'set'));
});
test('notes come across with a save file, whatever else is in either stash', async () => {
  const keep = new Map(); globalThis.localStorage = { getItem: (k) => keep.get(k) ?? null, setItem: (k, v) => keep.set(k, String(v)) }; const S = await import('../src/core/save.js?relics'), h = createHero('Vera', 'psion'), file = (notes) => JSON.stringify({ game: 'shaftermath', v: 1, heroes: { [h.id]: h }, stash: { soft: { ...makeGrid(10, 10), notes }, hard: makeGrid(10, 10) } });
  learn(S.stashFor(h), 'unique'); S.stashFor(h).items.push({ it: createHero('B', 'marine').equip.weapon, x: 0, y: 0 }); S.importSave(file(['set', 'bogus'])); assert.deepEqual([...S.stashFor(h).notes].sort(), ['set', 'unique']); assert.equal(S.stashFor(h).items.length, 1); S.importSave(file(undefined)); assert.deepEqual([...S.stashFor(h).notes].sort(), ['set', 'unique']);
});
test('a change of class gives back every point, from any class to any other', () => {
  for (const a of IDS) for (const b of IDS) {
    const h = grown(a), fresh = createHero('New', b), had = things(h), p = newPoints(h, b), at = `${a} to ${b}`; fresh.skillPoints += 19; fresh.attrPoints += 95; assert.ok(changeClass(h, b), at); assert.equal(h.cls, b); assert.equal(h.level, 20);
    assert.equal(h.skillPoints + sum(h.skills), fresh.skillPoints + sum(fresh.skills), `${at}: as many skill points as somebody who was always one`); assert.equal(h.attrPoints, fresh.attrPoints, at); assert.deepEqual(h.attrs, fresh.attrs, at); assert.deepEqual([h.skillPoints, h.attrPoints], [p.skills, p.attrs]);
    assert.ok(h.equip.weapon, `${at}: something to hold`); for (const uid of had) assert.ok(things(h).includes(uid), `${at}: nothing is lost`); for (const set of [h.equip, h.alt || {}]) for (const s of ['weapon', 'offhand']) if (set[s]) assert.ok(!barred(b, BASES[set[s].base].type), `${at}: ${set[s].base}`); assert.ok(h.slots.every((s) => !s || s === 'attack')); assert.ok(sound(JSON.parse(JSON.stringify(h))), at);
    const G = new Game(h, stub()); for (const s of Object.values(h.equip)) if (s) assert.ok(Number.isFinite(computeStats(h).dps)); G.enter(1); for (let t = 0; t < 3; t += 1 / 30) G.update(1 / 30, { move: { x: 1, y: 0 }, held: [true, false], aim: { x: G.p.x + 1, y: G.p.y, target: null } }); assert.ok(Number.isFinite(G.p.life), at);
    assert.ok(changeClass(h, a)); assert.equal(h.attrPoints, createHero('New', a).attrPoints + 95, `${at} and back`);
  }
});
test('with no room in the bag for what comes off, nothing changes at all', () => {
  const h = grown('marine'); assert.ok(shed(h, 'miner').length); while (autoPlace(h.inv, makeRelic('transfer'))); const was = JSON.stringify(h); assert.equal(changeClass(h, 'miner'), false); assert.equal(JSON.stringify(h), was); assert.equal(changeClass(h, 'constructor'), false); assert.equal(JSON.stringify(h), was);
  assert.ok(changeClass(h, 'marine'), 'the same class needs no room');
});
test("the book shows every kind of gear, every unique, set and One of a Kind, and only what has been read", async () => {
  const keep = new Map(); globalThis.localStorage = { getItem: (k) => keep.get(k) ?? null, setItem: (k, v) => keep.set(k, String(v)) }; globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }), toDataURL: () => 'data:,' }) };
  const { bookPanel, spread } = await import('../src/ui/assay.js'), { stashFor } = await import('../src/core/save.js'), G = new Game(Object.assign(createHero('Ash', 'psion'), { level: 30 }), stub()), ui = { line: 'x' }, g = stashFor(G.hero), plain = (s) => s.replaceAll('&#39;', "'").replaceAll('&#039;', "'").replaceAll('&quot;', '"').replaceAll('&amp;', '&'), page = (at) => { ui.assay = at; const html = plain(bookPanel(ui, G)); assert.ok(!/undefined|NaN|\[object|null/.test(html), JSON.stringify(at) + html.match(/.{60}(undefined|NaN|\[object|null).{30}/)?.[0]); return html; };
  for (const type in TYPE_WEIGHT) { const html = page({ tab: 'base', base: type }); for (const b of Object.values(BASES)) if (b.type === type) assert.ok(html.includes(`>${b.name}</b>`), b.name); }
  for (const tab of ['unique', 'set', 'corker']) { assert.match(page({ tab, base: 'helm' }), /These pages are missing/); learn(g, tab); assert.doesNotMatch(page({ tab, base: 'helm' }), /are missing/); }
  const types = Object.keys(TYPE_WEIGHT).map((base) => page({ tab: 'unique', base })).join(''); for (const u of UNIQUES) assert.ok((u.corker ? page({ tab: 'corker', corker: u.id }) : types).includes(`>${u.name}</b>`), u.name);
  for (const s of SETS) { const html = page({ tab: 'set', set: s.id }); for (const p of s.pieces) assert.ok(html.includes(`>${p.name}</b>`), p.name); }
  assert.match(spread('dmgPct', [60, 90]), /^\+60-90%/); assert.doesNotMatch(spread('dmgPct', [5, 5]), /-/); assert.ok(makeUnique(UNIQUES[0].id));
});
