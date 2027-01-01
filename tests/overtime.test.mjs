// Overtime, the endless floors under the last boss, and the daily shift that is the same for everyone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero, newRun } from '../src/game/hero.js';
import { hurtMonster, hurtPlayer, alive } from '../src/game/combat.js';
import { makeMonster, locals } from '../src/game/monsters.js';
import { generateFloor, FLOORS, ARENA } from '../src/game/mapgen.js';
import { owing, setQuota, overPay } from '../src/game/overtime.js';
import { goalLine } from '../src/game/goals.js';
import { findPath, nearestFree } from '../src/game/path.js';
import { FIRST, DEEPEST, ZONES, THREATS, MIDNIGHT, nth, likeness, floorName, bossOf } from '../src/data/depth.js';
import { OVER, STAND_IN, TOP_ITEM, overRules, rulesOn, sumOn, digSeed } from '../src/data/overtime.js';
import { dayKey, knownDay, dayName, dailyShift, cleanDaily, beats, clockText, howDone, boast } from '../src/data/daily.js';
import { floorLevel, MONSTERS, FIT } from '../src/data/monsters.js';
import { RULES, ruleSum } from '../src/data/rules.js';
import { JOBS, PAY, knownJob } from '../src/data/contracts.js';
import { FOLK } from '../src/data/folk.js';
import { rng } from '../src/core/util.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const stub = () => { const log = { said: [] }; return { log, banner: (a, b) => log.said.push(`${a}: ${b}`), message: (t) => log.said.push(t), rumble() {}, changed() {}, openPanel() {}, save(h) { log.hero = JSON.parse(JSON.stringify(h)); }, died: (d) => { log.died = d; }, revived() {}, hostGone() {} }; };
const PIT = 4; // a daily shift ends with the Foreman
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s) => { for (let t = 0; t < s; t += 1 / 30) for (const G of all) G.update(1 / 30, idle(G)); };
const start = (more = {}, name = 'T') => new Game(Object.assign(createHero(name, 'marine'), { level: 30, tierUnlocked: 3 }, more), stub());
const safe = (...l) => l.forEach((G) => { G.p.safe = 1e9; });
const kill = (G, list) => { for (const m of [...list]) if (alive(m)) hurtMonster(G, m, { phys: 1e12 }, { src: 'player' }); };
const meet = (G) => { const L = G.level, due = L.mons.filter((m) => m.quota && alive(m)); kill(G, due.slice(0, owing(L))); };
const said = (G, r) => G.ui.log.said.some((s) => r.test(s));
const shaft = (L, type) => L.objs.filter((o) => o.type === type);
const die = (G) => { G.p.safe = 0; G.p.barrier = 0; hurtPlayer(G, { phys: 1e12 }, makeMonster('miner', 30, G.p.x, G.p.y)); };
const joinTo = (H, name = 'Friend') => { const hero = Object.assign(createHero(name, 'psion'), { level: 30 }), [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, idle(H)); const w = b.drain().find((m) => m[0] === 'welcome'); const G = new Game(hero, stub(), (g) => new Guest(g, b, w[1])); run([H, G], 0.2); return G; };
const hosting = (more) => { const G = start(more, 'Host'); G.party = new Host(G); return G; };
const shape = (L) => ({ tiles: [...L.tiles].join(''), objs: L.objs.map((o) => [o.type, o.x, o.y]), traps: L.traps.map((t) => [t.kind, t.x, t.y]), mons: L.mons.map((m) => [m.key, m.x, m.y, m.elite, m.mods.join(), m.name, Math.round(m.maxLife)]) });

test('floors go on for ever, get harder every time, and have a way in, a way out and monsters to match', () => {
  assert.ok(ARENA > DEEPEST); let last = floorLevel(FLOORS, 3); const names = new Set();
  for (let f = FIRST; f < FIRST + 60; f++) { const l = floorLevel(f, 3); assert.ok(l > last, `floor ${f}`); last = l; names.add(floorName(f)); assert.equal(Boolean(bossOf(f)), nth(f) % 5 === 0); assert.equal(bossOf(f), nth(f) % 5 ? null : ['regulator', 'foreman', 'officer', 'board', 'contractor'][(nth(f) / 5) % 5]); assert.ok(locals(f).length >= 5); }
  assert.equal(names.size, 60); assert.equal(nth(FLOORS), 0); assert.equal(nth(ARENA), 0); assert.ok(Number.isFinite(floorLevel(DEEPEST, 3)));
  for (let i = 0; i < 40; i++) {
    const f = FIRST + (i % 12) + (i > 35 ? 700 : 0), L = generateFloor(f, i * 7919 + 5, ruleSum(overRules(i, 0, nth(f)))); assert.equal(L.floor, f); assert.equal(L.like, likeness(f)); assert.equal(shaft(L, 'sealed').length, 1); assert.equal(shaft(L, 'down').length, 0);
    assert.equal(shaft(L, 'lift').length, 1); assert.equal(shaft(L, 'lift')[0].floor, f); assert.equal(shaft(L, 'up').length, f === FIRST ? 0 : 1); assert.equal(Boolean(L.bossAt), nth(f) % 5 === 0);
    const o = shaft(L, 'sealed')[0], at = nearestFree(L, o.x, o.y + 1, 0.3); assert.ok(findPath(L, L.start.x, L.start.y, at.x, at.y));
  }
});

test('however deep it is, nothing heals faster than it would on the last floor of the mine', () => {
  const rate = (m, share) => m.maxLife * share; for (const key of ['miner', 'loader', 'stalker']) for (const elite of [1, 2]) {
    const at = (lvl) => { const l = Array.from({ length: 60 }, () => makeMonster(key, lvl, 5, 5, { elite, mods: ['mending', 'vampiric'] })); return [l.reduce((s, m) => s + rate(m, m.regen), 0) / 60, l.reduce((s, m) => s + rate(m, m.heal), 0) / 60]; }, top = at(FIT);
    assert.ok(top[0] > 0 && top[1] > at(15)[1]); for (const lvl of [40, 70, 300]) for (const i of [0, 1]) { const v = at(lvl)[i] / top[i]; assert.ok(v > 0.9 && v < 1.1, `${key} level ${lvl}: ${v}`); }
  }
});

test('each floor of Overtime has its own rules, more of them deeper down, and better finds', () => {
  for (let s = 0; s < 30; s++) for (let n = 1; n < 30; n++) {
    const a = overRules(s, 1, n), b = overRules(s, 1, n + 1); assert.equal(new Set(a).size, a.length); assert.equal(a.length, n < 4 ? 1 : n < 8 ? 2 : 3); for (const id of a) assert.ok(RULES[id]);
    if (a.length < 3) assert.ok(!b.some((id) => a.includes(id)) || b.length === 3, `floors ${n} and ${n + 1} share a rule`); assert.deepEqual(a, overRules(s, 1, n));
  }
  const r = newRun(3, ['rush']); assert.deepEqual(rulesOn(r, 2), ['rush']); assert.deepEqual(rulesOn(r, FIRST), overRules(r.seed, 0, 1)); const find = (f) => sumOn(r, f).find - ruleSum(rulesOn(r, f)).find;
  assert.equal(find(2), 0); assert.equal(find(FIRST), OVER.find); assert.equal(find(FIRST + 2), OVER.find * 3); assert.equal(find(FIRST + 500), OVER.most); assert.equal(digSeed(r, 2), r.seed); assert.notEqual(digSeed(r, FIRST), digSeed({ ...r, dig: 1 }, FIRST));
  for (const n of [1, 2, 5, 40, 800]) for (let i = 0; i < 20; i++) { const pay = overPay(n, floorLevel(FLOORS + n, 3)), items = pay.filter((d) => d.kind === 'item'); assert.equal(items.length, n % 2 ? 1 : 2); for (const d of items) assert.ok(d.it.ilvl <= TOP_ITEM); assert.ok(pay.filter((d) => d.kind === 'credits').every((d) => d.n > 0 && Number.isInteger(d.n))); }
});

test('the last shaft opens when the Regulator is dead on Threat Level Midnight, and on no other', () => {
  for (const tier of THREATS) {
    const G = start({ tierUnlocked: MIDNIGHT }); G.newShift(tier); G.run.lifts.push(17); G.enter(FLOORS); safe(G); const door = shaft(G.level, 'sealed')[0]; G.interact(door); assert.ok(said(G, /The Regulator has the key/)); assert.equal(G.reachable(FIRST), false);
    kill(G, G.level.mons.filter((m) => m.def.boss)); assert.equal(G.run.cleared.regulator, true); assert.equal(door.type, tier === MIDNIGHT ? 'down' : 'sealed'); assert.equal(G.reachable(FIRST), tier === MIDNIGHT); assert.equal(Boolean(G.hero.quests.over), tier === MIDNIGHT);
    if (tier < MIDNIGHT) { G.interact(door); assert.ok(said(G, /only opens on Threat Level Midnight/)); assert.equal(G.level.floor, FLOORS); continue; }
    G.interact(door); assert.equal(G.level.floor, FIRST); assert.equal(G.level.name, 'Overtime 1'); assert.ok(G.level.mons.length > 20); assert.ok(G.level.mons.every((m) => m.lvl >= floorLevel(FIRST, tier)));
    G.levels = { 0: G.levels[0] }; G.enter(FLOORS); assert.equal(shaft(G.level, 'down').length, 1, 'still open after a reload');
  }
});

test('meeting the quota opens the way down once, pays once, and sets the record', () => {
  const G = start(); G.overShift(); G.enter(FIRST); safe(G); const L = G.level, door = shaft(L, 'sealed')[0], q = { ...L.quota };
  assert.equal(q.need, Math.ceil(q.n * OVER.quota)); assert.equal(owing(L), q.need); assert.ok(L.mons.every((m) => Boolean(m.quota) !== Boolean(m.vault))); G.interact(door); assert.ok(said(G, new RegExp(`${q.need} more to go`))); assert.match(goalLine(G), /Overtime 1: Quota: \d+ to go/);
  kill(G, L.mons.filter((m) => m.quota).slice(0, q.need - 1)); G.update(1 / 30, idle(G)); assert.equal(owing(L), 1); assert.equal(door.type, 'sealed'); assert.equal(G.hero.deep, 0);
  meet(G); L.items = []; G.update(1 / 30, idle(G)); assert.equal(door.type, 'down'); assert.equal(G.hero.deep, 1); assert.equal(G.run.met, FIRST); assert.ok(L.items.some((g) => g.kind === 'item' && ['rare', 'set', 'unique'].includes(g.it.rarity))); assert.match(goalLine(G), /shaft is open/);
  L.items = []; kill(G, L.mons.filter((m) => m.quota)); L.items = []; run([G], 0.3); assert.ok(L.items.every((g) => g.kind !== 'item' || g.it.ilvl < 99)); assert.equal(G.hero.deep, 1);
  G.interact(door); assert.equal(G.level.floor, FIRST + 1); G.interact(shaft(G.level, 'up')[0]); assert.equal(G.level, L);
  G.levels = { 0: G.levels[0] }; G.enter(FIRST); assert.equal(G.level.quota, undefined); assert.equal(shaft(G.level, 'down').length, 1, 'a floor that is done stays done'); assert.equal(owing(G.level), 0);
});

test('the first floor of Overtime has stairs back up to the mine, unless the shift started there', () => {
  const G = start(); G.run.tier = 3; for (const z of ZONES) G.run.cleared[z.boss] = true; G.enter(FLOORS); G.level.mons = []; G.enter(FIRST); assert.equal(shaft(G.level, 'up').length, 1); G.interact(shaft(G.level, 'up')[0]); assert.equal(G.level.floor, FLOORS);
  const O = start(); O.overShift(); O.enter(FIRST); assert.equal(shaft(O.level, 'up').length, 0); assert.equal(shaft(O.level, 'lift').length, 1);
});

for (const [at, key, name] of [[4, 'foreman', 'Acting Foreman'], [9, 'officer', 'Acting Safety Officer']]) test(`every fifth floor has a stand-in for a boss, who is the whole quota and is not the real one: ${name}`, () => {
  const G = start(); G.overShift(); G.run.met = FIRST + at - 1; G.enter(FIRST + at); safe(G); const L = G.level, boss = L.mons.find((m) => m.def.boss); assert.equal(boss.key, key); assert.equal(boss.name, STAND_IN[key]); assert.deepEqual(L.quota, { n: 1, need: 1, boss: true }); assert.match(goalLine(G), new RegExp(`Kill the ${name}`));
  kill(G, L.mons.filter((m) => !m.def.boss)); G.update(1 / 30, idle(G)); assert.equal(shaft(L, 'down').length, 0); const { quests, tierUnlocked, news } = JSON.parse(JSON.stringify(G.hero)); kill(G, [boss]); G.update(1 / 30, idle(G));
  assert.equal(shaft(L, 'down').length, 1); assert.equal(G.hero.deep, at + 1); assert.deepEqual(G.hero.quests, quests); assert.equal(G.hero.tierUnlocked, tierUnlocked); assert.deepEqual(G.hero.news, news); assert.ok(!said(G, /Shift Over|Accident Reported/));
});

test('dying ends Overtime: fresh floors, back to the top, and your body and record come home', () => {
  const G = start({ credits: 1000 }); G.overShift(); G.enter(FIRST); safe(G); meet(G); G.update(1 / 30, idle(G)); G.enter(FIRST + 1); G.interact(shaft(G.level, 'lift')[0]); assert.deepEqual(G.run.lifts, [FIRST, FIRST + 1]); G.setPortal(0, { floor: FIRST + 1, x: 5, y: 5, name: 'T' });
  const was = shape(G.levels[FIRST]).tiles, gun = G.hero.equip.weapon; die(G); assert.equal(G.ui.log.died.over, 2); assert.equal(G.ui.log.died.best, 1);
  // Closing the page now changes nothing: it is already over in the save
  const saved = G.ui.log.hero; assert.equal(saved.run.dig, 1); assert.equal(saved.run.met, 0); assert.equal(saved.run.corpses[0].floor, 0);
  run([G], 1); G.respawn(); assert.equal(G.level.floor, 0); assert.equal(G.run.dig, 1); assert.deepEqual(G.run.lifts, [FIRST]); assert.equal(G.hero.deep, 1); assert.deepEqual(G.portals, {}); assert.ok(!Object.keys(G.levels).some((f) => nth(+f))); assert.ok(G.hero.news.some((e) => e.k === 'over'));
  const body = G.level.objs.find((o) => o.type === 'corpse'); assert.ok(body); G.interact(body); assert.equal(G.hero.equip.weapon, gun); assert.equal(G.bodies.length, 0);
  G.enter(FIRST); assert.notEqual(shape(G.level).tiles, was); assert.ok(G.level.quota); assert.equal(G.reachable(FIRST + 1), false); assert.ok(!G.hero.star || G.hero.star.floor <= FLOORS);
});

test('old saves and broken ones still load', () => {
  const h = createHero('Old', 'marine'); for (const k of ['over', 'dig', 'met', 'daily', 'clock', 'deaths', 'finish']) delete h.run[k]; const G = new Game(h, stub()); assert.equal(G.run.dig, 0); assert.equal(G.run.over, false); assert.equal(G.hero.deep, 0); assert.equal(G.hero.daily, null); G.enter(1); assert.ok(G.level.mons.length);
  const bad = createHero('Bad', 'marine'); Object.assign(bad.run, { dig: 'x', met: -3, daily: '2026-13-45', clock: NaN, over: 'yes' }); Object.assign(bad, { deep: 'far', daily: { day: '2026-12-24', best: { secs: -4 } } }); new Game(bad, stub()); assert.equal(bad.run.daily, null); assert.equal(bad.run.over, false); assert.equal(bad.run.met, 0); assert.equal(bad.deep, 0); assert.deepEqual(bad.daily, { day: '2026-12-24', paid: false, best: null });
});

test('a day always gives the same shift, and different days differ', () => {
  const seeds = new Set(), jobs = new Set(); for (let i = 0; i < 400; i++) { const day = dayKey(new Date(2026, 0, 1 + i)), d = dailyShift(day); assert.ok(knownDay(day)); assert.deepEqual(d, dailyShift(day)); assert.equal(d.rules.length, 2); assert.notEqual(d.rules[0], d.rules[1]); assert.ok(d.rules.every((k) => RULES[k]) && JOBS[d.job.id] && PAY[d.job.pay] && knownJob(d.job)); seeds.add(d.seed); jobs.add(d.job.id); }
  assert.equal(seeds.size, 400); assert.equal(jobs.size, Object.keys(JOBS).length);
  // These must never change, or two versions of the game would disagree about the same day
  assert.deepEqual(dailyShift('2026-12-23'), { day: '2026-12-23', seed: 3241071348, rules: ['blackout', 'double'], job: { id: 'pumps', pay: 'gear', big: true } });
  assert.equal(dayKey(new Date(2027, 0, 5, 23, 59)), '2027-01-05'); assert.equal(dayKey(new Date(2027, 0, 5, 0, 0)), '2027-01-05'); for (const v of ['2026-2-3', '2026-00-10', 'x', null, 5, {}, '2026-12-32']) assert.equal(knownDay(v), null); assert.equal(dayName('2026-12-05'), '5 December');
});

test('two computers get the same daily mine: the same rock, props, monsters and contract, whoever is playing', () => {
  const A = start({}, 'Ash'), B = start({ level: 12, folk: Object.keys(FOLK), star: null }, 'Bo'); A.enter(1); die(A); A.respawn(); assert.ok(A.hero.star); for (let i = 0; i < 77; i++) rng.next();
  A.dailyShift(2, '2026-12-23'); for (let i = 0; i < 50; i++) rng.next(); B.dailyShift(2, '2026-12-23'); assert.deepEqual(A.run.job, B.run.job); assert.deepEqual(A.run.rules, B.run.rules);
  for (let f = FLOORS; f > 0; f--) A.enter(f); for (let f = 1; f <= FLOORS; f++) B.enter(f); // in any order
  for (let f = 1; f <= FLOORS; f++) { const a = shape(A.levels[f]), b = shape(B.levels[f]); assert.ok(a.mons.length > 5); assert.deepEqual(a, b, `floor ${f}`); assert.ok(!A.levels[f].mons.some((m) => m.star)); assert.ok(!A.levels[f].objs.some((o) => o.lost)); }
  B.dailyShift(2, '2026-12-24'); B.enter(1); assert.notDeepEqual(shape(B.level).tiles, shape(A.levels[1]).tiles);
  // The shared dice carry on from where they were, so loot is not the same for everyone
  const before = rng.s; B.floorAt(2); assert.equal(rng.s, before);
  A.newShift(2); assert.ok(A.hero.star, 'the award waits for an ordinary shift'); A.enter(A.hero.star.floor); assert.ok(A.level.mons.some((m) => m.star));
});

test('the daily clock starts at the first step down and stops when the contract and the Foreman are both done', () => {
  const G = start(); G.dailyShift(3, '2026-12-23'); run([G], 1); assert.equal(G.run.clock, 0); G.enter(1); safe(G); run([G], 1); assert.ok(Math.abs(G.run.clock - 1) < 0.1); G.enter(0); run([G], 1); assert.ok(G.run.clock > 1.9, 'it keeps going in town'); assert.match(goalLine(G), /Daily shift: 0:0\d$/);
  for (const f of JOBS[G.run.job.id].floors) G.jobDone(f); run([G], 0.2); assert.equal(G.run.finish, 0); assert.match(goalLine(G), /Now the Foreman/); assert.equal(G.hero.owed.at(-1).big, true); assert.equal(G.hero.daily.paid, true);
  G.enter(PIT); G.run.deaths = 1; kill(G, G.level.mons.filter((m) => m.def.boss)); run([G], 0.2); const d = G.hero.daily; assert.ok(G.run.finish > 0); assert.equal(d.best.secs, G.run.finish); assert.equal(d.best.tier, 3); assert.equal(d.best.deaths, 1); assert.equal(d.best.crew, 1); const at = G.run.clock; assert.ok(!said(G, /Daily Shift Done/)); run([G], 3); assert.equal(G.run.clock, at);
  assert.match(goalLine(G), /Daily shift: Done in 0:0\d/); assert.ok(said(G, /Daily Shift Done/)); assert.equal(new Game(G.ui.log.hero, stub()).hero.daily.best.secs, d.best.secs, 'saved');
  // Again the same day: a slower time does not count, and the extra is not paid twice
  G.dailyShift(3, '2026-12-23'); G.enter(1); G.run.clock = 500; for (const f of JOBS[G.run.job.id].floors) G.jobDone(f); G.run.cleared.foreman = true; run([G], 0.2); assert.equal(G.run.finish, 500); assert.equal(d.best.secs < 500, true); assert.equal(G.hero.daily.best.secs, d.best.secs); assert.equal(G.hero.owed.at(-1).big, false);
  // Going back to an earlier day leaves today's record alone
  G.dailyShift(3, '2026-12-20'); G.enter(1); for (const f of JOBS[G.run.job.id].floors) G.jobDone(f); G.run.cleared.foreman = true; run([G], 0.2); assert.ok(G.run.finish); assert.equal(G.hero.daily.day, '2026-12-23');
});

test('records are compared fairly and read well', () => {
  const b = (tier, secs) => ({ tier, secs, deaths: 0, crew: 1 }); assert.ok(beats(b(1, 900), null)); assert.ok(beats(b(3, 900), b(2, 100))); assert.ok(!beats(b(2, 100), b(3, 900))); assert.ok(beats(b(2, 99), b(2, 100))); assert.ok(!beats(b(2, 100), b(2, 100)));
  assert.equal(clockText(0), '0:00'); assert.equal(clockText(754.9), '12:34'); assert.equal(clockText(3754), '1:02:34'); assert.equal(howDone(b(1, 5)), 'Threat Level 1, no deaths'); assert.equal(boast({ day: '2026-12-23', best: { secs: 754, deaths: 2, crew: 3, tier: 4 } }), 'Shaftermath daily shift, 23 December: 12:34 (Threat Level Midnight, 2 deaths, 3 players)');
  assert.equal(cleanDaily({ day: 'x' }), null); assert.deepEqual(cleanDaily({ day: '2026-12-23', paid: 1, best: { secs: 1e9, deaths: -2, crew: 9, tier: 8 } }), { day: '2026-12-23', paid: false, best: { secs: 360000, deaths: 0, crew: 6, tier: 4 } });
});

test('co-op: everyone goes down together, the quota is shared, and each is paid and gets the record', () => {
  const H = hosting(), G = joinTo(H), all = [H, G]; H.overShift(); run(all, 0.3); assert.equal(G.run.over, true); assert.deepEqual(G.run.lifts, [FIRST]); H.enter(FIRST); G.enter(FIRST); run(all, 0.3); safe(...all);
  assert.equal(G.level.floor, FIRST); assert.equal(G.level.name, H.level.name); assert.equal(G.level.like, H.level.like); assert.deepEqual(G.level.quota, H.level.quota); assert.equal(owing(G.level), owing(H.level)); assert.deepEqual(G.level.rules, H.level.rules); assert.equal(goalLine(G), goalLine(H));
  for (const m of H.level.mons) m.state = 'sleep'; 
  // One of them bursts into skitters. They are extra, so they must not count for either player
  const five = G.level.mons.filter((m) => m.quota).slice(0, 5), left = owing(H.level), burst = H.level.mons.find((m) => m.id === five[0].id); burst.mods = ['brooding']; burst.noLoot = false; kill(G, five); run(all, 0.3);
  assert.ok(G.level.mons.some((m) => m.key === 'skitter' && !m.quota && m.state !== 'sleep')); assert.ok(owing(H.level) <= left - 5); assert.equal(owing(G.level), owing(H.level)); meet(H); run(all, 0.3); for (const X of all) { assert.equal(X.hero.deep, 1); assert.equal(shaft(X.level, 'down').length, 1); assert.equal(X.run.met, FIRST); assert.ok(X.level.items.some((g) => g.kind === 'item')); }
  G.interact(shaft(G.level, 'down')[0]); run(all, 0.3); assert.equal(G.level.floor, FIRST + 1); // with the host still one floor up
  safe(G); const V = H.party.view(FIRST + 1).level; for (const l of [V.mons, G.level.mons]) for (const m of l) { m.state = 'sleep'; m.risen = true; } meet(G); // nobody gets up again run(all, 0.4); assert.equal(H.run.met, FIRST + 1); assert.equal(G.hero.deep, 2); assert.equal(H.hero.deep, 1, 'only for those who were there'); assert.equal(shaft(G.level, 'down').length, 1);
});

test('co-op: Overtime lasts while somebody is still down there, and nobody can skip ahead', () => {
  const H = hosting(), G = joinTo(H), all = [H, G]; H.overShift(); run(all, 0.3); G.enter(FIRST + 3); run(all, 0.4); assert.equal(G.level.floor, 0); assert.ok(!H.levels[FIRST + 3]); assert.equal(G.party.going, null); G.enter(2); run(all, 0.4); assert.equal(G.level.floor, 0, 'there is no mine above it on this shift');
  for (const X of all) X.enter(FIRST); run(all, 0.4); for (const X of all) for (const m of X.level.mons) m.state = 'sleep'; H.p.safe = 1e9; assert.equal(G.level.floor, FIRST);
  die(G); run(all, 0.3); assert.ok(G.down); G.respawn(); run(all, 0.4); assert.equal(H.run.dig, 0, 'the host is still going'); assert.equal(G.level.floor, 0); assert.equal(G.bodies[0].floor, FIRST);
  die(H); run(all, 0.2); H.respawn(); run(all, 0.4); for (const X of all) { assert.equal(X.run.dig, 1); assert.equal(X.run.met, 0); assert.equal(X.bodies.length, 1); assert.equal(X.bodies[0].floor, 0); assert.ok(X.level.objs.some((o) => o.type === 'corpse')); }
  // The other way round: the last one down there is the one who joined
  for (const X of all) X.enter(FIRST); run(all, 0.4); H.enter(0); for (const m of G.level.mons) m.state = 'sleep'; run(all, 0.2); die(G); run(all, 0.3); G.respawn(); run(all, 0.4); assert.equal(H.run.dig, 2); assert.equal(G.run.dig, 2);
});

test('co-op: a daily shift is timed and recorded for everyone', () => {
  const H = hosting({ level: 9 }), G = joinTo(H), all = [H, G]; H.dailyShift(3, '2026-12-23'); run(all, 0.4); assert.equal(G.run.daily, '2026-12-23'); G.enter(1); run(all, 1.2); assert.ok(H.run.clock > 0.7, 'it starts when anyone goes down'); assert.ok(Math.abs(G.run.clock - H.run.clock) < 0.3);
  G.p.safe = 0; for (const m of G.level.mons) m.state = 'sleep'; die(G); run(all, 0.3); assert.equal(H.run.deaths, 1); run(all, 0.3); assert.equal(H.run.deaths, 1); G.respawn(); run(all, 0.3);
  for (const f of JOBS[H.run.job.id].floors) H.jobDone(f); G.enter(PIT); run(all, 0.4); safe(G); kill(G, G.level.mons.filter((m) => m.def.boss)); run(all, 0.6);
  for (const X of all) { assert.ok(X.run.finish > 0); assert.equal(X.hero.daily.best.secs, H.run.finish); assert.equal(X.hero.daily.best.crew, 2); assert.equal(X.hero.daily.best.deaths, 1); assert.equal(X.hero.owed.length, 1); }
  assert.equal(shaft(G.level, 'down').length, 0, 'a daily shift goes no further'); G.interact(shaft(G.level, 'sealed')[0]); assert.ok(said(G, /daily shift ends here/)); G.enter(5); run(all, 0.4); assert.equal(G.level.floor, PIT);
});

test('a run from another computer is checked', () => {
  const r = K.cleanRun({ seed: 5, tier: 3, lifts: [1, 5, 9999, 'x'], over: 'yes', dig: -4, met: 1e9, daily: '<b>', clock: 'x', deaths: 1e9, finish: null }); assert.deepEqual([r.over, r.dig, r.met, r.daily, r.clock, r.deaths, r.finish], [false, 0, DEEPEST, null, 0, 999, 0]); assert.ok(r.lifts.every((f) => f >= 1 && f <= DEEPEST)); assert.equal(K.floor(ARENA), ARENA); assert.equal(K.floor(1e6), DEEPEST);
  const G = start(); G.overShift(); G.enter(FIRST); const run2 = K.cleanRun(JSON.parse(JSON.stringify(K.packRun(G.run)))); assert.equal(run2.over, true); assert.deepEqual(run2.lifts, [FIRST]); const L = K.unpackFloor(JSON.parse(JSON.stringify(K.packFloor(G.level, false)))); assert.equal(owing(L), owing(G.level)); assert.equal(L.mons[0].lvl, G.level.mons[0].lvl);
  const far = floorLevel(DEEPEST, 3), m = makeMonster(Object.keys(MONSTERS)[0], far, 5, 5); m.id = 1; assert.equal(K.cleanMonsters([JSON.parse(JSON.stringify(K.packMonster(m)))])[0].lvl, far); const q = { floor: FIRST, mons: [{ vault: {}, def: {}, life: 1 }], objs: [] }; setQuota(q, 0); assert.equal(q.quota.need, 0);
});
