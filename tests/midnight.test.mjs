// Level 70, the third Threat Level under Midnight, and the two item tiers that wait for them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHero, modernise, cleanMines, newRun, mineOf, untried, gainXp, xpFor, openLifts } from '../src/game/hero.js';
import { Game } from '../src/game/world.js';
import { ZONES, FLOORS, FIRST, THREATS, MIDNIGHT, nth } from '../src/data/depth.js';
import { TIER_NAMES, LURE, hunters, floorLevel, pace } from '../src/data/monsters.js';
import { MAX_LEVEL, CLASSES } from '../src/data/classes.js';
import { BASES } from '../src/data/bases.js';
import { UNIQUES, SETS, CHIPS } from '../src/data/named.js';
import { TOP_ITEM } from '../src/data/overtime.js';
import { offers } from '../src/data/contracts.js';
import { rollItem, reqLevel, turnsUp } from '../src/game/items.js';
import { marks, spawnFloor } from '../src/game/monsters.js';
import { generateFloor } from '../src/game/mapgen.js';
import { worked } from '../src/ui/shift.js';
import { cleanRun, packRun } from '../src/net/pack.js';
import { RNG } from '../src/core/util.js';

const stub = () => { const log = { said: [], hero: null }; return { log, banner: (a, b) => log.said.push(`${a}: ${b}`), message: (t) => log.said.push(t), rumble() {}, changed() {}, openPanel() {}, save(h) { log.hero = JSON.parse(JSON.stringify(h)); }, died() {}, revived() {}, hostGone() {} }; };
const LAST = ZONES.at(-1).boss, fromOf = (q) => Math.max(q.from || 1, BASES[q.base]?.from || 1);
/** Somebody from when Midnight was the third Threat Level. */
const old = (hero = {}, run = {}) => { const h = createHero('Old', 'marine'); delete h.threats; Object.assign(h, { level: 50, tierUnlocked: 3 }, hero); Object.assign(h.run, { tier: 3, lifts: [1, 5, 9] }, run); modernise(h); cleanMines(h); return h; };

test('there are four Threat Levels, each harder than the last, and Midnight is the last of them', () => {
  assert.deepEqual(THREATS, [1, 2, 3, 4]); assert.equal(TIER_NAMES.length, MIDNIGHT + 1); assert.equal(TIER_NAMES[MIDNIGHT], 'Threat Level Midnight'); assert.equal(TIER_NAMES[3], 'Threat Level 3');
  for (const t of THREATS) for (let f = 1; f <= FLOORS; f++) { assert.ok(floorLevel(f, t) >= floorLevel(f - 1, t), `${t} ${f}`); if (t > 1) assert.ok(floorLevel(f, t) > floorLevel(f, t - 1)); const k = pace(MAX_LEVEL, floorLevel(f, t), t); assert.ok(Number.isFinite(k.life) && Number.isFinite(k.dmg) && k.dmg >= 1); }
  assert.deepEqual([floorLevel(1, 3), floorLevel(FLOORS, 3), floorLevel(1, 4), floorLevel(FLOORS, 4), floorLevel(FIRST, 4)], [38, 57, 54, 73, 74]);
  for (let t = 2; t <= MIDNIGHT; t++) assert.ok(floorLevel(1, t) < floorLevel(FLOORS, t - 1), 'a new one starts a little below where the last one ended');
});
test('every class can reach level 70, and has points to spend all the way', () => {
  for (const cls of Object.keys(CLASSES)) { const h = createHero('T', cls); while (h.level < MAX_LEVEL) { const was = [h.skillPoints, h.attrPoints]; gainXp(h, xpFor(h.level)); assert.deepEqual([h.skillPoints, h.attrPoints], [was[0] + 1, was[1] + 5]); } assert.equal(h.level, 70); assert.equal(gainXp(h, 1e9), 0); assert.equal(h.level, 70); }
});
test('beating the last boss opens the next Threat Level, and on Midnight the way to Overtime', () => {
  for (const t of THREATS) {
    const h = createHero('T', 'marine'); h.tierUnlocked = t; h.run = newRun(t); const G = new Game(h, stub()); for (const z of ZONES) G.bossDown(z.boss);
    assert.equal(h.tierUnlocked, Math.min(t + 1, MIDNIGHT)); assert.equal(Boolean(h.quests.over), t === MIDNIGHT); assert.equal(G.opened(FLOORS), t === MIDNIGHT); assert.equal(worked(G.run), t < MIDNIGHT); assert.equal(untried(h), t < MIDNIGHT ? t + 1 : 0);
  }
});
test('what was Midnight is Threat Level 3 now, just as you left it', () => {
  const h = old({ quests: { foreman3: true, officer3: true } }); assert.equal(h.tierUnlocked, 3); assert.equal(h.run.tier, 3); assert.deepEqual(h.run.lifts, [1, 5, 9]); assert.equal(h.threats, MIDNIGHT); assert.equal(untried(h), 0); assert.ok(!h.quests.over); assert.equal(h.renamed, true, 'they are told once that it has another name');
  const kept = old({ mines: { 3: { ...newRun(3), seed: 77, lifts: [1, 5, 9, 11] } } }, { tier: 1, lifts: [1] }); assert.equal(kept.mines[3].seed, 77); assert.deepEqual(kept.mines[3].lifts, [1, 5, 9, 11]);
});
test('whoever had beaten it finds the new Midnight open, and keeps Overtime', () => {
  const won = { [`${LAST}3`]: true, over: true, ...Object.fromEntries(ZONES.map((z) => [`${z.boss}3`, true])) };
  const h = old({ quests: { ...won } }, { lifts: [1, 5, 9, 13, 17, 21, 24], met: 24, cleared: Object.fromEntries(ZONES.map((z) => [z.boss, true])), seed: 5, corpses: [{ floor: 23, x: 2, y: 2, items: {} }] });
  assert.equal(h.tierUnlocked, MIDNIGHT); assert.equal(untried(h), MIDNIGHT); assert.ok(!h.run.lifts.some(nth)); assert.equal(h.run.met, 0); assert.equal(h.run.corpses[0].floor, 0, 'a body down there comes up to town');
  assert.deepEqual(h.mines.over.lifts, [21, 24]); assert.equal(h.mines.over.met, 24); assert.equal(h.mines.over.seed, 5); assert.equal(h.mines.over.tier, 3); assert.equal(mineOf(h.mines.over), 'over');
  const G = new Game(h, stub()); G.changeMine('over'); assert.equal(G.run.over, true); assert.ok(G.reachable(21) && G.reachable(24) && !G.reachable(26)); G.changeMine(MIDNIGHT); assert.equal(G.run.tier, MIDNIGHT); assert.deepEqual(G.run.lifts, [1]);
  G.overShift(); assert.equal(G.run.tier, 3, 'it starts where it did for them'); h.quests[`${LAST}4`] = true; G.overShift(); assert.equal(G.run.tier, MIDNIGHT, 'until they have beaten the new one');
  const twice = structuredClone(h); modernise(twice); assert.deepEqual(twice, h, 'and it is only done once');
});
test('somebody already in Overtime, or on a daily shift, stays where they are', () => {
  const a = old({ quests: { [`${LAST}3`]: true, over: true } }, { over: true, lifts: [21, 23], met: 23 }); assert.deepEqual(a.run.lifts, [21, 23]); assert.equal(mineOf(a.run), 'over'); assert.ok(!a.mines.over); assert.equal(a.tierUnlocked, MIDNIGHT);
  const b = old({}, { daily: '2027-01-01', lifts: [1, 2] }); assert.deepEqual(b.run.lifts, [1, 2]); assert.equal(b.run.daily, '2027-01-01');
  const c = createHero('New', 'psion'); assert.equal(c.threats, MIDNIGHT); assert.ok(!c.renamed);
  const d = old({ tierUnlocked: 2, level: 35 }, { tier: 2 }); assert.equal(d.tierUnlocked, 2); assert.ok(!d.renamed, 'they never saw Midnight');
});
test('others can join on Midnight, and nobody can make up a fifth', () => {
  const r = newRun(MIDNIGHT); assert.equal(cleanRun(packRun(r)).tier, MIDNIGHT); assert.equal(cleanRun({ ...packRun(r), tier: 9 }).tier <= MIDNIGHT, true);
  for (const t of THREATS) { const o = offers(9, t); assert.ok(o.length >= 3); assert.ok(t < 3 || o.some((q) => !q.big), 'there is always an easier one'); }
});
test('the sixth tier waits for Threat Level 3, and the seventh for Midnight', () => {
  const r = new RNG(4), best = (threat, ilvl) => { let top = 0; for (let i = 0; i < 4000; i++) { const it = rollItem({ ilvl, threat, r }); top = Math.max(top, BASES[it.base].tier + 1); } return top; };
  assert.deepEqual([best(1, TOP_ITEM), best(2, TOP_ITEM), best(3, TOP_ITEM), best(4, TOP_ITEM)], [4, 5, 6, 7]); assert.equal(best(4, 56), 6);
  for (const [type, l] of Object.entries(Object.groupBy ? Object.groupBy(Object.values(BASES), (b) => b.type) : {})) if (l.length > 1) { assert.equal(l.length, 7, type); for (let i = 1; i < 7; i++) { const v = (b) => (b.dmg || b.armour)[1]; assert.ok(v(l[i]) > v(l[i - 1]) * 1.3, `${type} ${i}`); assert.ok(l[i].reqLvl > l[i - 1].reqLvl); } }
});
test('each of the last three tiers has its uniques, its One of a Kinds and its sets, for every class', () => {
  for (const t of [2, 3, 4]) { const u = UNIQUES.filter((q) => fromOf(q) === t); assert.ok(u.length >= 24, `${t}: ${u.length}`); assert.ok(u.filter((q) => q.corker).length >= 3); assert.ok(SETS.filter((s) => Math.max(...s.pieces.map(fromOf)) === t).length >= 4); }
  for (const t of [3, 4]) for (const cls of Object.keys(CLASSES)) assert.ok(SETS.some((s) => s.only === cls && Math.max(...s.pieces.map(fromOf)) === t), `${cls} ${t}`);
  // Everything that can drop can also be worn before the Threat Level it drops on is over
  for (const q of [...UNIQUES, ...SETS]) for (const b of q.pieces || [q]) { const t = Math.max(...(q.pieces || [q]).map(fromOf), q.from || 1), it = { base: b.base, chips: [], ...(q.pieces ? { set: q.id } : { unique: q.id }) }; assert.ok(reqLevel(it) <= MAX_LEVEL - 4, `${q.name} ${reqLevel(it)}`); assert.ok(q.lvl <= floorLevel(FLOORS, t) + 1, `${q.name} never drops from an ordinary monster on ${t}`); const up = (k) => (q.pieces ? turnsUp(q, k) && q.pieces.every((p) => turnsUp(p, k)) : turnsUp(q, k)); assert.ok(up(t) && !(t > 1 && up(t - 1))); }
  assert.ok(CHIPS.at(-1).lvl > floorLevel(FLOORS - 1, 3) && CHIPS.at(-1).lvl < floorLevel(FLOORS, 4));
});
test('what you have long outgrown turns up less, so the good things have room', () => {
  const r = new RNG(6), share = (ilvl, threat) => { let low = 0; const n = 20000; for (let i = 0; i < n; i++) { const it = rollItem({ ilvl, threat, rarity: 'unique', r }); if (UNIQUES.find((u) => u.id === it.unique)?.lvl < ilvl - 30) low++; } return low / n; };
  assert.ok(share(74, 4) < 0.45, `${share(74, 4)}`); assert.ok(share(74, 4) > 0.02, 'but it does turn up');
});
test('machines hold more of the swarm back on Midnight, and nowhere else', () => {
  for (let l = 1; l <= 57; l++) assert.equal(hunters(l), LURE.hunters); assert.ok(hunters(65) < LURE.hunters - 0.1); assert.equal(hunters(90), 0.5);
});
test('on Midnight even the small elites have three powers', () => {
  const most = (lvl, floor) => { let n = 0; for (let i = 0; i < 12; i++) { const L = generateFloor(floor, 100 + i); L.born = []; spawnFloor(L, lvl); for (const m of L.mons) if (m.elite === 1 && !m.star) n = Math.max(n, m.mods.length); } return n; };
  assert.equal(most(floorLevel(10, 4), 10), 3); assert.equal(most(floorLevel(10, 3), 10), 2); assert.equal(marks(70, 10), 4);
});
