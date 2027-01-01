// Stim and cell grades, shrines, the list of what to do, monsters that keep pace, and Protocols for every class.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/game/world.js';
import { createHero, computeStats, equipProblem } from '../src/game/hero.js';
import { hurtPlayer } from '../src/game/combat.js';
import { makeMonster, toughen } from '../src/game/monsters.js';
import { makeChip, rollItem, socketChip } from '../src/game/items.js';
import { goals, goalLine } from '../src/game/goals.js';
import { GRADES, TOP_GRADE, cleanGrades, gradeAt, gradeName, soldGrade } from '../src/data/supplies.js';
import { SHRINE, SHRINES, shrineOf } from '../src/data/shrines.js';
import { SKILLS, recharge } from '../src/data/classes.js';
import { FLOORS, ZONES, bossOf } from '../src/data/depth.js';
import { PACE, floorLevel, pace } from '../src/data/monsters.js';
import { HOURS, MOTIONS } from '../src/data/office.js';
import { PROTOCOLS } from '../src/data/named.js';
import { BASES } from '../src/data/bases.js';
import { PICTURES, SHEETS, DOTS } from '../src/data/pictures.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const stub = () => { const log = { said: [], banners: [] }; return { log, banner: (t) => log.banners.push(t), message: (t) => log.said.push(t), rumble() {}, changed() {}, openPanel() {}, closeAll() {}, save(h) { log.hero = JSON.parse(JSON.stringify(h)); }, died() {}, revived() {}, hostGone() {} }; };
const start = (cls = 'marine', more = {}) => new Game(Object.assign(createHero('Sam', cls), more), stub());
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s) => { for (let t = 0; t < s; t += 1 / 30) for (const G of all) { G.p.safe = 1e9; G.update(1 / 30, idle(G)); } };
const near = (a, b, why) => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${why || ''} ${a} is not ${b}`);
const host = (more) => { const G = start('marine', more); G.party = new Host(G); return G; };
const join = (H, more = {}) => { const hero = Object.assign(createHero('Friend', 'psion'), more), [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, idle(H)); const w = b.drain().find((m) => m[0] === 'welcome'); const G = new Game(hero, stub(), (g) => new Guest(g, b, w[1])); run([H, G], 0.2); return G; };
/** A floor with a shrine on it, on this game's shift. */
const withShrine = (G) => { for (let i = 0; i < 80; i++) { G.newShift(1); for (const f of [1, 2, 3]) { const o = G.floorAt(f).objs.find((q) => q.type === 'shrine'); if (o) return { f, o }; } } throw new Error('no shrine in 80 shifts'); };

// ---------- grades ----------
test('better stims and cells give more, faster, and never take longer to come round', () => {
  for (const k of ['stim', 'cell']) { assert.equal(GRADES[k].length, TOP_GRADE); for (let i = 1; i < TOP_GRADE; i++) { const a = GRADES[k][i - 1], b = GRADES[k][i]; assert.ok(b.pct > a.pct && b.secs < a.secs && b.price > a.price); } assert.equal(gradeName(k, 1).includes('I'), false); }
  assert.deepEqual([1, 4, 5, 9, 13, 16, 17, 20, 21, 400].map(gradeAt), [1, 1, 2, 3, 4, 4, 5, 5, 5, 5]);
});
test('a better one lifts all you carry, and a worse one never lowers them', () => {
  const G = start(); G.enter(1); const h = G.hero; h.stims = 3; G.takeSupply({ kind: 'stim', grade: 3, x: G.p.x, y: G.p.y, t: 9 }); assert.equal(h.grades.stim, 3); assert.equal(h.stims, 4); assert.equal(h.grades.cell, 1);
  G.takeSupply({ kind: 'stim', grade: 1, x: G.p.x, y: G.p.y, t: 9 }); assert.equal(h.grades.stim, 3); h.stims = G.S.stimCap; const full = G.S.stimCap; G.takeSupply({ kind: 'stim', grade: 4, x: G.p.x, y: G.p.y, t: 9 }); assert.equal(h.grades.stim, 4, 'also with a full belt'); assert.equal(h.stims, full);
  const heal = (n) => { G.S.maxLife = 1000; h.grades.stim = n; G.p.life = 1; G.p.stimAt = -99; G.p.heals = []; h.stims = 2; G.useStim('stim'); run([G], GRADES.stim[n - 1].secs + 0.3); return (G.p.life - 1) / G.S.maxLife; };
  assert.ok(heal(4) > heal(1) + 0.1);
});
test('characters from before the grades get what they had earned, and nonsense is put right', () => {
  const old = createHero('Old', 'marine'); delete old.grades; cleanGrades(old); assert.deepEqual(old.grades, { stim: 1, cell: 1 });
  delete old.grades; old.quests[`${ZONES[1].boss}1`] = true; cleanGrades(old); assert.deepEqual(old.grades, { stim: 3, cell: 3 }); old.grades = { stim: 99, cell: 'x' }; cleanGrades(old); assert.deepEqual(old.grades, { stim: TOP_GRADE, cell: 1 });
  const h = createHero('New', 'marine'); assert.equal(soldGrade(h, { lifts: [1] }), 1); assert.equal(soldGrade(h, { lifts: [1, 9] }), 3); h.grades.cell = 4; assert.equal(soldGrade(h, { lifts: [1] }), 4);
});

// ---------- shrines ----------
test('shrines are rare, never with a boss, never in the way, and the same on every computer', () => {
  let floors = 0, found = 0; const kinds = new Set();
  for (let i = 0; i < 24; i++) { const G = start(); G.newShift(1); G.run.cleared = Object.fromEntries(ZONES.map((z) => [z.boss, true])); for (const f of [1, 3, 4, 6, 8, 10, 14, 16]) { const L = G.floorAt(f), l = L.objs.filter((o) => o.type === 'shrine'); assert.ok(l.length < 2); if (bossOf(f)) { assert.equal(l.length, 0); continue; } floors++; if (l[0]) { found++; kinds.add(shrineOf(l[0]).id); assert.ok(L.tiles[(l[0].y | 0) * L.w + (l[0].x | 0)]); } } }
  assert.ok(found / floors > 0.12 && found / floors < 0.42, `${found} of ${floors}`); assert.equal(kinds.size, SHRINES.length); assert.ok(SHRINE.time >= 45);
  assert.equal(shrineOf({}).id, SHRINES[0].id); assert.equal(shrineOf({ seed: 1 }).id, SHRINES[0].id);
});
test('the shrine of the skipped break: no skill waits for anything while it lasts, and they still cost energy', () => {
  const s = SHRINES.find((q) => q.stats.ready), still = (G) => ({ move: null, held: [], aim: { x: G.p.x + 2, y: G.p.y, target: null } }); assert.ok(s);
  for (const [cls, id] of [['marine', 'grenade'], ['psion', 'flare'], ['engineer', 'gas'], ['miner', 'bringdown']]) {
    const G = new Game(Object.assign(createHero('Ash', cls), { level: 20 }), stub()); G.hero.skills[id] = 3; G.hero.slots[1] = id; G.enter(2); G.level.mons = []; G.level.traps = []; G.p.safe = 1e9; G.refresh(); const wait = recharge(SKILLS[id], G.S); assert.ok(wait > 0.5, id);
    const go = (t) => { let n = 0, was = null; G.p.energy = G.S.maxEnergy; for (let i = 0; i < t * 30; i++) { const e = G.p.energy; G.update(1 / 30, { ...still(G), held: [false, true] }); if (G.p.act && G.p.act !== was) n++; was = G.p.act; assert.ok(G.p.energy <= e + 1); G.p.energy = Math.max(G.p.energy, SKILLS[id].cost(3) + 1); } return n; };
    const before = go(3); G.p.cds[id] = 9; G.buff(s.id, 60, s.stats); G.update(1 / 30, still(G)); assert.equal(G.p.cds[id], 0, 'and what was still recharging is ready at once'); const during = go(3); assert.ok(during > before, `${id}: ${before}, then ${during}`); assert.equal(recharge(SKILLS[id], G.S), 0);
    G.p.energy = 0; G.p.act = null; G.update(1 / 30, { ...still(G), held: [false, true] }); assert.ok(!G.p.act, 'nothing without energy'); G.p.buffs[0].t = 0.01; G.update(1 / 30, still(G)); G.update(1 / 30, still(G)); assert.ok(recharge(SKILLS[id], G.S) > 0.5, 'and then it is over');
  }
});
test('a shrine helps everyone near it, once, for a minute, and follows you between floors', () => {
  const H = host(), { f, o } = withShrine(H), A = join(H), B = join(H); H.enter(f); A.enter(f); B.enter(f); run([H, A, B], 0.3); for (const G of [H, A, B]) G.level.mons.length = 0;
  const seen = A.level.objs.find((q) => q.type === 'shrine'), id = shrineOf(o).id; assert.equal(shrineOf(seen).id, id); Object.assign(H.p, { x: o.x + 1, y: o.y }); Object.assign(A.p, { x: o.x, y: o.y + 1 }); Object.assign(B.p, { x: o.x > 30 ? o.x - SHRINE.near - 3 : o.x + SHRINE.near + 3, y: o.y }); run([H, A, B], 0.1); Object.assign(A.p, { x: o.x, y: o.y + 1 });
  A.interact(seen); run([H, A, B], 0.3); const has = (G) => G.p.buffs.filter((b) => b.id === id).length;
  assert.deepEqual([H, A, B].map(has), [1, 1, 0]); for (const G of [H, A, B]) assert.ok(G.level.objs.find((q) => q.type === 'shrine').open, 'everyone sees that it is used');
  const t = A.p.buffs.find((b) => b.id === id).t; A.interact(seen); run([H, A, B], 0.1); assert.ok(A.p.buffs.find((b) => b.id === id).t < t, 'not twice');
  H.enter(0); run([H, A, B], 0.3); assert.equal(has(H), 1); assert.equal(H.ui.log.banners.filter((b) => b === shrineOf(o).name).length, 1);
});

// ---------- what to do ----------
test('there is always something to do, in short lines, until everything is done', () => {
  const G = start(); assert.match(goalLine(G), /^Kill the Foreman: Take the Mine Lift\. They are on floor 4$/); G.enter(1); assert.match(goalLine(G), /Find the way down: The Foreman is on floor 4/);
  G.enter(4); assert.match(goalLine(G), /Kill the Foreman/); G.run.cleared.foreman = true; assert.match(goalLine(G), /Go down: The way down is open/); G.enter(0); assert.match(goalLine(G), /Kill the Safety Officer/);
  for (const z of ZONES) G.run.cleared[z.boss] = true; assert.match(goalLine(G), /Threat Level 2 is open: Start it at the Mine Lift/); G.run.tier = 3; assert.match(goalLine(G), /Threat Level Midnight is open/); G.run.tier = 4; assert.match(goalLine(G), /Overtime/);
  for (let i = 0; i < 12; i++) { const Q = start(); Q.newShift(1); for (const f of [0, 1, 2, 5, 9, 13]) { Q.run.cleared = Object.fromEntries(ZONES.filter((z) => z.to < f).map((z) => [z.boss, true])); Q.arrive(f, 'lift'); const l = goals(Q); assert.ok(l.length >= 1 && l.length <= 4, goalLine(Q)); assert.equal(new Set(l.map((e) => e.k)).size, l.length); for (const e of l) { assert.ok(e.name && !/undefined|null|NaN/.test(e.name + e.say), goalLine(Q)); assert.ok(e.say.length < 72, e.say); } } }
});
test('somebody behind a wall is on the list until they are out', () => {
  for (let i = 0; i < 60; i++) { const G = start(); G.newShift(1); G.enter(2); const o = G.level.objs.find((q) => q.lost); if (!o) continue; assert.match(goalLine(G), /Rescue: Somebody is knocking/); for (const c of G.level.objs.filter((q) => q.knock)) c.type = 'rubble'; assert.match(goalLine(G), new RegExp(`Rescue: Go to ${o.name}`)); G.level.objs = G.level.objs.filter((q) => q !== o); assert.ok(!/Rescue/.test(goalLine(G))); return; }
  assert.fail('nobody was walled in on 60 floors');
});

test('Head Office says what its clock means', () => {
  const G = start(); G.newShift(1); G.arrive(9, 'lift'); assert.match(goalLine(G), /Office Hours: Staff stay at their desks if you keep away\. Lights out in \d+ s/); G.level.clock = HOURS.open + 1; assert.match(goalLine(G), /After Hours: Staff are hunting you, shutters are open\. Lights on in \d+ s/);
  G.level.motion = { k: 'still', t: 5 }; assert.match(goalLine(G), /No Standing Still: Keep moving or it hurts, for 5 s/); for (const m of Object.values(MOTIONS)) assert.ok(m.tip.length < 40);
});

// ---------- keeping pace ----------
test('monsters keep pace with you, and hurt more rather than take longer', () => {
  const p = (l, f, t) => pace(l, floorLevel(f, t), t); assert.deepEqual(p(1, 1, 1), { life: 1, dmg: 1 }); assert.deepEqual(p(1 + PACE.rest[1], 1, 1), { life: 1, dmg: 1 }, 'a new character has a fair start'); assert.ok(p(12, 4, 1).dmg > 1.1);
  const early = p(20, 1, 2), late = p(31, 1, 2); assert.ok(early.dmg < 1.1, 'whoever goes to Threat Level 2 early finds it nearly as it was'); assert.ok(late.dmg > 1.5 && late.dmg < 2, `it is no holiday for the rest: ${late.dmg}`);
  for (const t of [1, 2, 3]) for (const f of [1, 8, 16]) { let was = { life: 1, dmg: 1 }; for (let l = 1; l <= 50; l++) { const q = p(l, f, t); assert.ok(q.dmg >= was.dmg && q.life >= was.life && Number.isFinite(q.dmg)); was = q; } }
  const m = makeMonster('miner', 7, 0, 0), life = m.maxLife, dmg = m.dmgK, by = p(20, 4, 1); m.regen = 0.02; m.life = life / 2; toughen(m, 1, by); near(m.maxLife, life * by.life); near(m.life / m.maxLife, 0.5); near(m.dmgK, dmg * by.dmg); near(m.regen * m.maxLife, 0.02 * life, 'heals no faster'); toughen(m, 3, p(9, 4, 1)); toughen(m, 1); near(m.maxLife, life); near(m.dmgK, dmg); near(m.regen, 0.02); assert.equal(m.lvl, 7);
  const b = makeMonster('foreman', 8, 0, 0), hit = b.dmgK; toughen(b, 1, by); near(b.dmgK / hit, 1 + (by.dmg - 1) * PACE.boss);
});
test('levelling up on a floor makes it tougher, and a new friend is never crushed', () => {
  const G = start(); G.enter(1); run([G], 0.1); const m = G.level.mons.find((e) => !e.def.boss), was = m.maxLife; G.hero.level = 9; run([G], 0.1); near(m.maxLife, was * pace(9, 1, 1).life); assert.ok(m.maxLife > was * 1.5);
  const H = host({ level: 30 }); H.enter(1); run([H], 0.1); const q = H.level.mons.find((e) => !e.elite && !e.def.unique), alone = q.dmgK; const A = join(H, { level: 1 }); A.enter(1); run([H, A], 0.3); assert.deepEqual(q.pace, { life: 1, dmg: 1 }); assert.ok(q.dmgK < alone); A.enter(0); run([H, A], 0.3); near(q.dmgK, alone);
});
test('a hit on a teammate carries the strength the host worked out', () => {
  const H = host({ level: 12 }), A = join(H, { level: 12 }); H.enter(1); A.enter(1); run([H, A], 0.3); assert.ok(H.level.mons.every((m) => m.pace.dmg > 1)); const S = computeStats(A.hero); A.p.safe = 0; A.p.life = S.maxLife; hurtPlayer(A, { phys: 5 }, null); assert.ok(A.p.life < S.maxLife);
});

// ---------- Protocols ----------
test('every class can finish at least ten Protocols with gear it can wear', () => {
  const OWN = { marine: ['pistol', 'rifle', 'shotgun', 'blade', 'hammer', 'shield'], psion: ['focus', 'relay', 'shield'], engineer: ['tool', 'relay', 'shield'], miner: ['pick', 'blade', 'hammer', 'shield'] };
  for (const cls of Object.keys(OWN)) { let n = 0; for (const p of PROTOCOLS) { const types = p.types.filter((t) => [...OWN[cls], 'helm', 'chest'].includes(t)); if (types.length) n++; for (const type of types) { const h = createHero('x', cls); h.level = 52; const it = { ...rollItem({ ilvl: 1, type, rarity: 'normal' }), sockets: p.chips.length, chips: [], known: true }; let done = null; for (const c of p.chips) done = socketChip(it, makeChip(c)); assert.ok(done, `${p.name} in a ${type}`); assert.ok(!equipProblem(h, computeStats(h), it), `${cls} cannot wear a ${type}`); } } assert.ok(n >= 10, `${cls} has ${n}`); }
});

// ---------- pictures ----------
test('there is a picture of everything, and the sheet is the size the list says', () => {
  const tiers = {}; for (const b of Object.values(BASES)) if (!['chip', 'relic'].includes(b.type)) (tiers[b.type] ||= []).push(b);
  for (const [type, l] of Object.entries(tiers)) for (let t = 1; t <= l.length; t++) for (const look of BASES[`${type}${t}`].jewel ? ['.normal', '.magic', '.rare', '.set', '.unique'] : ['', '.s', '.u']) assert.ok(PICTURES[`${type}${t}${look}`], `${type}${t}${look}`);
  for (const k of ['stim', 'cell']) for (let n = 1; n <= TOP_GRADE; n++) assert.ok(PICTURES[k + n]);
  for (const sheet of SHEETS) { const f = readFileSync(new URL(`../${sheet.split('?')[0]}`, import.meta.url)); assert.equal(f.toString('latin1', 8, 12), 'WEBP'); assert.equal(Number(sheet.split('?')[1]), f.length, 'the number after the name is its size, so browsers fetch a new one'); }
  for (const [key, [x, y, i = 0]] of Object.entries(PICTURES)) assert.ok(SHEETS[i] && i === (/^(chip|stim|cell)/.test(key) ? 0 : /[57](\.|$)/.test(key) ? 1 : /6(\.|$)/.test(key) ? 2 : 0) && x >= 0 && y >= 0 && x + DOTS <= 2540 && y + DOTS <= 3500); /* every device takes a picture up to 4096 */ assert.ok(FLOORS === 20);
});
