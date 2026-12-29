// Fit Check: what a thing would do for this character, checked against the numbers and against simulated fights.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHero, computeStats, equipFromGrid } from '../src/game/hero.js';
import { rollItem, makeChip, makeUnique, baseOf } from '../src/game/items.js';
import { makeGrid, autoPlace } from '../src/game/grid.js';
import { fitOf, fitFor, beats, wasted } from '../src/game/fit.js';
import { itemTip, fitHtml } from '../src/ui/tooltip.js';
import { settings } from '../src/core/save.js';
import { dress, fight } from '../tools/fit.mjs';
import { PLAN } from '../tools/bot.mjs';

const thing = (type, stats = {}, o = {}) => ({ ...rollItem({ ilvl: 12, type, rarity: 'normal' }), rarity: 'magic', name: 'Test', known: true, sockets: 0, chips: [], stats, ...o });
const hero = (cls = 'marine', skills = { burst: 5 }) => { const h = createHero('Ada', cls); Object.assign(h, { level: 20, skills, alt: { weapon: null, offhand: null }, slots: ['attack', ...Object.keys(skills), null, null, null, null, null].slice(0, 6) }); for (const k in h.attrs) h.attrs[k] = 60; return h; };
const gun = (stats) => thing('pistol', stats), wear = (h, slot, it) => { h.equip[slot] = it; return h; };

test('it says nothing about chips, unscanned things and what you already wear, and never changes the character', () => {
  const h = wear(hero(), 'weapon', gun()), was = JSON.stringify(h), helm = thing('helm', { life: 40 });
  assert.equal(fitOf(h, makeChip('VEX')), null); assert.equal(fitOf(h, { ...helm, known: false }), null); assert.equal(fitOf(h, h.equip.weapon), null); assert.equal(fitOf(h, null), null);
  assert.equal(fitOf(h, helm).kind, 'better'); assert.equal(JSON.stringify(h), was);
});
test('more of what the build uses is better, less of it is worse, and some of each is a trade-off', () => {
  const h = wear(wear(wear(hero(), 'weapon', gun({ dmgPct: 40 })), 'offhand', thing('shield')), 'chest', thing('chest', { life: 40 })), base = h.equip.weapon, up = { ...base, stats: { dmgPct: 90 } }, down = { ...base, stats: {} };
  assert.equal(fitOf(h, up).kind, 'better'); assert.ok(fitOf(h, up).dmg > 10); assert.equal(fitOf(h, down).kind, 'worse'); assert.equal(fitOf(h, { ...base }).kind, 'same'); assert.equal(fitOf(h, { ...h.equip.chest, stats: { allDmg: 40 } }).kind, 'trade');
  assert.ok(beats(h, up)); assert.ok(!beats(h, down));
});
test('it goes by the class and its skills', () => {
  const ring = thing('implant', { spell: 60 }), rig = thing('implant', { minionDmg: 60 }); assert.ok(fitOf(hero('psion', { ember: 6 }), ring).dmg > 15); assert.ok(fitOf(hero('marine'), ring).dmg < 3);
  assert.ok(fitOf(hero('engineer', { drone: 6, turret: 6 }), rig).dmg > 15); assert.equal(fitOf(hero('psion', { ember: 6 }), rig).dmg, 0); assert.ok(wasted(hero('marine'), 'minionDmg') && wasted(hero('marine'), 'skillPsion') && !wasted(hero('marine'), 'skillMarine') && !wasted(hero('engineer'), 'minionDmg') && !wasted(hero(), 'life'));
});
test('a weapon your skills cannot use is not for your build, whatever its numbers', () => {
  const h = wear(hero(), 'weapon', gun({ dmgPct: 900 })), f = fitOf(h, thing('hammer')); assert.equal(f.kind, 'not'); assert.match(f.why, /Burst Fire needs a gun/); assert.ok(!beats(h, thing('hammer')));
  const spare = { ...h, alt: { weapon: thing('blade'), offhand: null } }, g = fitOf(spare, thing('hammer', { dmgPct: 400 })); assert.equal(g.kind, 'not'); assert.ok(g.spare.dmg > 0, 'but it says so if it beats the other weapon you carry'); assert.equal(fitOf(spare, thing('focus', { dmgPct: 200 })).spare, undefined);
});
test('a two-handed weapon is weighed against everything it takes the place of', () => {
  const h = wear(wear(hero(), 'weapon', gun({ dmgPct: 40 })), 'offhand', thing('shield', { life: 200, resAll: 40 })), rifle = thing('rifle'); assert.ok(fitOf(h, rifle).tough < -5); h.equip.offhand = null; assert.equal(fitOf(h, rifle).tough, 0);
  h.equip.weapon = rifle; assert.ok(fitOf(h, thing('shield')).dmg < -50, 'and a shield against the two-handed gun it needs you to put down');
});
test('with both module places full it finds the one worth giving up, and equipping goes there', () => {
  const h = wear(wear(wear(hero(), 'weapon', gun()), 'module1', thing('module', { allDmg: 60 })), 'module2', thing('module', { allDmg: 5 })), it = thing('module', { allDmg: 30 }), f = fitOf(h, it); assert.equal(f.kind, 'better'); assert.equal(f.slot, 'module2');
  const grid = makeGrid(10, 4), keep = h.equip.module1; autoPlace(grid, it); assert.ok(equipFromGrid(h, computeStats(h), grid, it, f.slot).ok); assert.equal(h.equip.module2, it); assert.equal(h.equip.module1, keep);
});
test('something for later says when, special powers are named and never counted, and empty sockets are pointed out', () => {
  const h = wear(hero(), 'weapon', gun()), G = { hero: h, S: computeStats(h) }; h.level = 3; const late = { ...rollItem({ ilvl: 40, type: 'chest', rarity: 'normal' }), known: true }; if (baseOf(late).reqLvl > 3) { assert.match(fitOf(h, late).later, /^From level \d+$/); assert.ok(!beats(h, late)); } h.level = 30;
  h.attrs.might = 1; const heavy = { ...late, stats: {} }; if (baseOf(heavy).req?.might) assert.match(fitOf(h, heavy).later, /Might/); h.attrs.might = 90;
  const belt = makeUnique('lastcall', 20); belt.known = true; assert.ok(fitOf(h, belt).gains); assert.match(fitHtml(G, belt), /special power is not counted/); h.equip.belt = belt; const dullOne = thing('belt', { life: 400 }); assert.equal(fitOf(h, dullOne).kind, 'trade'); assert.match(fitHtml(G, dullOne), /lose a special power/);
  h.equip.chest = thing('chest', { life: 90, defPct: 90 }); assert.match(fitHtml(G, thing('chest', {}, { sockets: 3, armour: 2 })), /Worse as it is.*3 empty sockets to fill/);
});
test('Classic shows the cards as they were', () => {
  const h = wear(hero(), 'weapon', gun()), G = { hero: h, S: computeStats(h) }, it = thing('implant', { skillPsion: 2, life: 30 }); assert.match(itemTip(G, it), /class="fit better"/); assert.match(itemTip(G, it), /t-off">\+2 to Psion/); assert.doesNotMatch(itemTip(G, h.equip.weapon, { worn: true }), /class="fit/);
  settings.advice = 'classic'; try { assert.doesNotMatch(itemTip(G, it), /class="fit/); assert.match(itemTip(G, it), /t-stat">\+2 to Psion/); } finally { settings.advice = 'fit'; }
});
test('an answer is kept until something about you or the thing changes', () => {
  const it = gun({ dmgPct: 60 }), h = wear(hero(), 'weapon', { ...it, stats: {} }), a = fitFor(h, it); assert.equal(fitFor(h, it), a); h.equip.weapon = { ...it, stats: { dmgPct: 200 } }; assert.notEqual(fitFor(h, it).kind, a.kind); h.skills = { strike: 5 }; h.slots = ['attack', 'strike']; assert.ok(fitFor(h, it)); it.known = false; assert.equal(fitFor(h, it), null);
});
// The advice has to hold in a fight, not only on paper. Items that should matter, for every build: what the fights give has to go the same way, and by something like as much.
for (const style of Object.keys(PLAN)) test(`simulated fights agree with it: ${style}`, () => {
  const G = dress(style, 14), h = G.hero, plan = PLAN[style], slow = plan.cls === 'engineer' || style === 'engineer', n = slow ? 9 : 4; h.alt = { weapon: null, offhand: null }; let same = 0, all = 0, i = 0;
  for (let round = 1; round < 4 && !(same > all * 0.35); round++) { const base = fight(h, 14, 15, n * 2); /* a near miss gets more things to try, and every one of them counts: five are few for Engineers, whose fights vary most */ for (let tries = 0; i < 5 * round && tries < 6000; tries++) { const it = rollItem({ ilvl: 16, type: [plan.types[0], 'chest', plan.types.at(-1), 'implant', 'helm'][tries % 5], rarity: ['rare', 'normal', 'magic'][tries % 3] }); it.known = true; const f = fitOf(h, it); if (!f || f.later || Math.abs(f.score) < 0.22) continue; i++; const equip = { ...h.equip, [f.slot]: it }; if (baseOf(it).hands === 2) equip.offhand = null; const r = fight({ ...h, equip }, 14, 15, n), real = Math.log(r.dmg / base.dmg) + Math.log(r.tough / base.tough); same += f.score * real; all += f.score ** 2; } }
  assert.ok(i >= 3, 'found things worth trying'); assert.ok(same > all * 0.35, `it went ${(same / all).toFixed(2)} as far as expected`);
});
test('for a Hewer it goes by beats, by the life every swing brings back, and by what their skills can use', () => {
  const plain = (type, stats) => { let it; do it = thing(type, stats); while (it.quality || it.base !== `${type}1`); return it; } /* a Mil-Spec one hits harder and a Salvaged one less, whatever is written on it */, swing = (stats) => plain('pick', stats), gloves = plain('gloves', { ias: 30 }), H = (skills, o = {}) => { const h = wear(hero('miner', skills), 'weapon', swing({ dmgPct: 40 })); return Object.assign(h, o); }, full = { twincut: 5, secondwind: 5, hookline: 1 }, h = H(full);
  assert.equal(fitOf(h, thing('pistol', { dmgPct: 300 })).kind, 'not', 'no guns, whatever their numbers'); assert.equal(fitOf(h, swing({ dmgPct: 120 })).kind, 'better');
  const quick = gloves, slow = H({ twincut: 5, secondwind: 5 }); slow.equip.weapon.stats.ias = 0; assert.ok(fitOf(slow, quick).dmg > 0); assert.ok(fitOf(slow, quick).tough >= fitOf(H({ twincut: 5 }), quick).tough, 'quicker swings bring life back');
  const two = wear(H(full), 'offhand', swing({ dmgPct: 40 })), f = fitOf(two, swing({ dmgPct: 90 })); assert.equal(f.kind, 'better'); assert.ok(['weapon', 'offhand'].includes(f.slot));
  const roof = Object.assign(makeUnique('tinopener'), { known: true }), says = (skills) => { const q = H(skills, { level: 30 }), v = fitOf(q, roof); return JSON.stringify(v); }; assert.notEqual(says({ twincut: 5, bringdown: 3 }), says({ twincut: 5 }), 'a power for a skill you have never learned is not a gain');
});
