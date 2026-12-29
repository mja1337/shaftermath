// Two pistols for a Marine: who can, how they add up, and that no gun is ever lost or doubled on the way
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero, computeStats, dull, equipFromGrid, equipItem, holdsTwo, placeFor, rivalsOf, settleHands, slotAccepts, slotFor, stripAll, swapSets, wearAgain } from '../src/game/hero.js';
import { rollItem, makeUnique, weaponDamage, itemLines } from '../src/game/items.js';
import { autoPlace, makeGrid } from '../src/game/grid.js';
import { fireWeapon } from '../src/game/skills.js';
import { fitOf } from '../src/game/fit.js';
import { cleanLook, packLook } from '../src/net/pack.js';
import { PAIR } from '../src/data/bases.js';

const stub = () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
const thing = (type, stats = {}, o = {}) => ({ ...rollItem({ ilvl: 1, type, rarity: 'normal' }), rarity: 'magic', name: 'Test', known: true, sockets: 0, chips: [], stats, ...o }), gun = (dmg = [10, 10], stats) => thing('pistol', stats, { dmg });
const hero = (cls = 'marine') => { const h = createHero('Ada', cls); h.level = 20; for (const k in h.attrs) h.attrs[k] = 60; h.alt = { weapon: null, offhand: null }; h.equip.weapon = h.equip.offhand = null; h.inv.items = []; return h; };
const wear = (h, it, slot) => { const r = equipItem(h, computeStats(h), it, slot); settleHands(h); return r; }, guns = (h) => [h.equip.weapon, h.equip.offhand, h.alt.weapon, h.alt.offhand, ...h.inv.items.map((e) => e.it)].filter(Boolean).map((it) => it.uid).sort((a, b) => a - b);
const both = (a = gun(), b = gun()) => { const h = hero(); wear(h, a); wear(h, b); return h; };

test('a second pistol goes in the other hand, for a Marine and nobody else', () => {
  const h = hero(), a = gun(), b = gun(); assert.equal(slotFor(h, a), 'weapon'); wear(h, a); assert.equal(slotFor(h, b), 'offhand'); wear(h, b); assert.equal(h.equip.weapon, a); assert.equal(h.equip.offhand, b); assert.ok(holdsTwo(h)); assert.equal(slotFor(h, gun()), 'weapon', 'a third takes the place of the first');
  for (const cls of ['psion', 'engineer']) { const p = hero(cls); wear(p, a); assert.equal(slotFor(p, b), 'weapon'); assert.ok(!slotAccepts('offhand', b, p)); assert.equal(wear(p, b, 'offhand').ok, false); }
  const m = hero(); for (const type of ['rifle', 'shotgun', 'blade', 'hammer']) { m.equip.weapon = thing(type); assert.ok(!slotAccepts('offhand', b, m), type); assert.equal(slotFor(m, b), 'weapon'); } m.equip.weapon = a; assert.ok(!slotAccepts('offhand', thing('blade'), m)); assert.ok(!slotAccepts('offhand', thing('rifle'), m));
});
test('they take turns, and each shot does what its own pistol does', () => {
  const h = both(gun([10, 11]), gun([100, 101])), G = new Game(h, stub()); G.enter(1); G.refresh(); const shots = []; G.level.projs.length = 0; for (let i = 0; i < 6; i++) { const n = G.level.projs.length; fireWeapon(G, 0); assert.equal(G.level.projs.length, n + 1); shots.push(G.level.projs.at(-1)); }
  const k = G.S.weapon.hands[0].min / 10, hits = shots.map((s) => s.dmg().phys / k); hits.forEach((d, i) => assert.ok(i % 2 ? d > 99 && d < 102 : d > 9 && d < 12, `shot ${i + 1}: ${d}`)); assert.ok(shots[0].y !== shots[1].y, 'from one side and then the other'); assert.ok(Math.abs(shots[0].y - shots[1].y) < 0.25);
  G.S = computeStats(both(gun([10, 11]), thing('shield'))); assert.equal(G.S.weapon.hands, null); fireWeapon(G, 0); assert.ok(G.level.projs.at(-1).dmg().phys / k < 12);
});
test('what the two add up to: the average of both, a little quicker, and the extras of each', () => {
  const one = hero(); wear(one, gun([20, 20], { dmgPct: 50 })); const A = computeStats(one), B = computeStats(both(gun([20, 20], { dmgPct: 50 }), gun([20, 20], { dmgPct: 50 }))); assert.ok(Math.abs(B.weapon.min - A.weapon.min) < 1e-9, 'enhanced damage counts on its own pistol only'); assert.ok(Math.abs(B.weapon.speed / A.weapon.speed - PAIR.speed) < 1e-9);
  const C = computeStats(both(gun([20, 20], { crit: 5, heat: 4 }), gun([40, 40], { crit: 6, ias: 10 }))), mean = (S) => (S.weapon.min + S.weapon.max) / 2; assert.ok(Math.abs(mean(C) - (C.weapon.hands[0].min + C.weapon.hands[0].max + C.weapon.hands[1].min + C.weapon.hands[1].max) / 4) < 1e-9); assert.ok(C.crit - B.crit > 10.9); assert.equal(C.weapon.elem.heat, 4); assert.equal(C.weapon.name.includes(' and ') || C.weapon.name.startsWith('Two '), true);
  const solo = hero(); solo.equip.offhand = thing('pistol', { crit: 50 }); solo.equip.weapon = thing('blade'); assert.ok(computeStats(solo).crit < 20, 'a pistol that does not belong there gives nothing');
});
test('Double Entry only doubles its own shots', () => {
  const twice = makeUnique('doubleentry', 20); twice.known = true; const h = both(twice, gun()), G = new Game(h, stub()); G.enter(1); G.level.mons = []; G.refresh(); assert.equal(G.S.knack.double, 1); const count = () => { const n = G.level.projs.length; fireWeapon(G, 0); const t = G.timers.length; return [G.level.projs.length - n, t]; }; G.timers.length = 0; assert.deepEqual(count(), [1, 1]); G.timers.length = 0; assert.deepEqual(count(), [1, 0]); assert.deepEqual(count(), [1, 1]);
  const S = computeStats(both(gun(), twice)); assert.equal(S.weapon.hands[1].own, 'double');
});
test('no pistol is lost or doubled, whatever you put in your hands', () => {
  const h = both(), all = () => guns(h), n = all().length; const a = h.equip.weapon, b = h.equip.offhand; // a blade: both pistols come off
  autoPlace(h.inv, thing('blade')); const blade = h.inv.items[0].it; assert.ok(equipFromGrid(h, computeStats(h), h.inv, blade).ok); settleHands(h); assert.equal(h.equip.weapon, blade); assert.equal(h.equip.offhand, null); assert.equal(all().length, n + 1);
  assert.ok(equipFromGrid(h, computeStats(h), h.inv, a).ok); assert.ok(equipFromGrid(h, computeStats(h), h.inv, b).ok); settleHands(h); assert.ok(holdsTwo(h)); assert.equal(all().length, n + 1);
  autoPlace(h.inv, thing('rifle')); const rifle = h.inv.items.find((e) => e.it.base.startsWith('rifle')).it; assert.ok(equipFromGrid(h, computeStats(h), h.inv, rifle).ok); settleHands(h); assert.equal(h.equip.weapon, rifle); assert.equal(h.equip.offhand, null); assert.equal(all().length, n + 2);
  // the main one comes off: the other takes its place
  const t = both(), left = t.equip.offhand; t.equip.weapon = null; settleHands(t); assert.equal(t.equip.weapon, left); assert.equal(t.equip.offhand, null);
  // a full bag: nothing moves at all
  const f = both(), was = [f.equip.weapon, f.equip.offhand], small = thing('blade'), box = makeGrid(1, 3); while (autoPlace(f.inv, thing('module'))); autoPlace(box, small); const r = equipFromGrid(f, computeStats(f), box, small); assert.equal(r.ok, false); assert.match(r.why, /No room/); assert.deepEqual([f.equip.weapon, f.equip.offhand], was); assert.equal(box.items.length, 1);
});
test('both weapon sets can hold two, and a body gives them back as they were', () => {
  const h = both(), [a, b] = [h.equip.weapon, h.equip.offhand]; swapSets(h); settleHands(h); assert.equal(h.equip.weapon, null); assert.equal(h.alt.offhand, b); wear(h, thing('blade')); swapSets(h); settleHands(h); assert.ok(holdsTwo(h)); assert.equal(h.equip.weapon, a);
  const items = stripAll(h), n = Object.keys(items).length; for (const [k, it] of Object.entries(items)) assert.ok(wearAgain(h, k, it)); settleHands(h); assert.equal(h.equip.weapon, a); assert.equal(h.equip.offhand, b); assert.ok(h.alt.weapon.base.startsWith('blade')); assert.equal(guns(h).length + (h.equip.chest ? 1 : 0), n);
  const again = stripAll(h); h.equip.weapon = thing('blade'); for (const [k, it] of Object.entries(again)) assert.ok(wearAgain(h, k, it)); settleHands(h); assert.equal(h.equip.offhand, null, 'it does not go with a blade'); assert.ok(h.inv.items.some((e) => e.it === b)); assert.ok(h.inv.items.some((e) => e.it === a));
});
test('picking one up fills an empty hand, if it helps', () => {
  const h = hero(); wear(h, gun([20, 20])); const S = computeStats(h); assert.equal(placeFor(h, S, gun([20, 20])), 'offhand'); assert.equal(placeFor(h, S, gun([2, 3])), null, 'a poor one would hold the good one back'); assert.equal(dull(h, S, { ...gun([2, 3]), rarity: 'normal' }), true); h.equip.offhand = thing('shield'); assert.equal(placeFor(h, computeStats(h), gun([20, 20])), null, 'and it never takes the place of a shield');
  const t = both(gun([20, 20]), gun([5, 5])); assert.equal(dull(t, computeStats(t), { ...gun([10, 10]), rarity: 'normal' }), false, 'better than the worse of the two'); assert.equal(dull(t, computeStats(t), { ...gun([4, 4]), rarity: 'normal' }), true);
});
test('Fit Check weighs a pistol against both, and says which one to give up', () => {
  const h = both(gun([40, 40]), gun([5, 5])); h.skills = { burst: 5 }; h.slots = ['attack', 'burst', null, null, null, null]; const f = fitOf(h, gun([30, 30])); assert.equal(f.kind, 'better'); assert.equal(f.slot, 'offhand'); assert.ok(f.two); const r = rivalsOf(h, gun()); assert.deepEqual(r.map((q) => [q[0], q[2]]), [['weapon', true], ['offhand', false]]); assert.deepEqual(rivalsOf(h, thing('rifle')).map((q) => q[2]), [true, true]); assert.deepEqual(rivalsOf(h, thing('blade')).map((q) => q[2]), [true, true]); assert.deepEqual(rivalsOf(h, thing('shield')).map((q) => q[0]), ['offhand']);
  const s = hero(); s.skills = { burst: 5 }; s.slots = h.slots; wear(s, gun([20, 20])); assert.ok(fitOf(s, gun([20, 20])).dmg > 10, 'a second one is worth having'); assert.ok(fitOf(s, gun([1, 2])).dmg < 0, 'a bad one is not'); assert.ok(fitOf(h, thing('blade')).dmg < 0);
});
test('friends see both, and the card of a pistol tells a Marine about it', () => {
  const look = cleanLook(JSON.parse(JSON.stringify(packLook(both())))); assert.ok(look.hero.equip.weapon.base.startsWith('pistol')); assert.ok(look.hero.equip.offhand.base.startsWith('pistol')); assert.equal(look.S.weapon.type, 'pistol');
  const has = (cls, it) => itemLines(it, { cls, level: 1 }).some((l) => l.t === 'You can hold one in each hand'); assert.ok(has('marine', gun())); assert.ok(!has('psion', gun())); assert.ok(!has('marine', thing('rifle'))); assert.ok(weaponDamage(gun([3, 6]))[0] === 3);
});
