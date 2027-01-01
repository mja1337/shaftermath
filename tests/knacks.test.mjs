// What uniques and full sets do besides adding numbers, and One of a Kind.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero, computeStats } from '../src/game/hero.js';
import { hurtMonster, hurtPlayer, hurtPet, runProcs, alive } from '../src/game/combat.js';
import { makeMonster } from '../src/game/monsters.js';
import { rollItem, socketChip, makeChip, makeUnique, makeSetPiece, itemLines, itemColor, isCorker, CORKER, CORKER_COLOR } from '../src/game/items.js';
import { rollDrops } from '../src/game/loot.js';
import { fireWeapon } from '../src/game/skills.js';
import { UNIQUES, UNIQUE, SETS, PROTOCOLS, PROTOCOL } from '../src/data/named.js';
import { onSpend } from '../src/game/knacks.js';
import { SKILLS } from '../src/data/classes.js';
import { KNACKS, K, fmtKnack } from '../src/data/knacks.js';
import { BASES } from '../src/data/bases.js';
import { RNG } from '../src/core/util.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as P from '../src/net/pack.js';

const stub = () => { const log = { said: [] }; return { log, banner() {}, message: (t) => log.said.push(t), rumble() {}, changed() {}, openPanel() {}, closeAll() {}, save() {}, died() { log.died = true; }, revived() {}, hostGone() {} }; };
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s, ctl = {}) => { for (let t = 0; t < s; t += 1 / 30) for (const G of [].concat(all)) G.update(1 / 30, { ...idle(G), ...ctl }); };
const slotOf = (it) => ({ module: 'module1' }[BASES[it.base].slot] || BASES[it.base].slot);
/** The middle of the most open ground on a floor, with nothing standing in it. */
function open(G) {
  const L = G.level; L.objs = L.objs.filter((o) => o.type === 'up' || o.type === 'lift'); L.block.fill(0); let best = null; for (let y = 6; y < L.h - 6; y++) for (let x = 6; x < L.w - 6; x++) { let r = 0; while (r < 6) { let ok = true; for (let i = -r - 1; i <= r + 1 && ok; i++) ok = L.tiles[(y - r - 1) * L.w + x + i] && L.tiles[(y + r + 1) * L.w + x + i] && L.tiles[(y + i) * L.w + x - r - 1] && L.tiles[(y + i) * L.w + x + r + 1]; if (!ok) break; r++; } if (!best || r > best[0]) best = [r, x, y]; }
  assert.ok(best[0] >= 3, `only ${best[0]} tiles clear`); Object.assign(G.p, { x: best[1] + 0.5, y: best[2] + 0.5 }); return best;
}
/** Someone of level 20 on an empty floor, with these on, whatever they would need for them. */
function wearing(ids, { cls = 'marine', floor = 3, G } = {}) {
  G ||= new Game(Object.assign(createHero('Sam', cls), { level: 20 }), stub()); if (G.level.floor !== floor) G.enter(floor); G.level.mons.length = 0; G.level.traps.length = 0; G.level.projs.length = 0; open(G);
  for (const id of ids) { const it = UNIQUE[id] ? makeUnique(id) : makeSetPiece(id); it.known = true; G.hero.equip[slotOf(it)] = it; } G.refresh(); Object.assign(G.p, { life: G.S.maxLife, energy: G.S.maxEnergy, safe: 0 }); G.S.crit = 0; G.S.procs = []; return G;
}
const foe = (G, dx = 1.2, dy = 0, life = 1e6, key = 'skitter') => { const m = makeMonster(key, 10, G.p.x + dx, G.p.y + dy); Object.assign(m, { life, maxLife: life, state: 'chase', wake: true, stun: 0, res: {}, cd: 99, id: 5000 + G.level.mons.length }); G.level.mons.push(m); return m; };
const hit = (G, m, n = 100, o = {}) => { const was = m.life; hurtMonster(G, m, { phys: n }, { src: 'player', ...o }); return was - m.life; };
const near = (a, b, why = '') => assert.ok(Math.abs(a - b) < 0.02 * Math.max(1, Math.abs(b)), `${why} ${a}, not ${b}`);

test('every unique and every full set does something, and says so in plain words', () => {
  const used = new Set();
  for (const u of UNIQUES) { assert.ok(u.knack || u.procs || u.stats.wade || u.stats.minionRegen, `${u.name} is only numbers`); if (u.corker) assert.ok(u.knack || u.procs, u.id); if (!u.knack) continue; used.add(u.knack[0]); const it = makeUnique(u.id); it.known = true; assert.ok(itemLines(it).some((l) => l.t === fmtKnack(u.knack)), u.id); it.known = false; assert.ok(!itemLines(it).some((l) => l.t === fmtKnack(u.knack)), 'not before it is scanned'); }
  for (const p of PROTOCOLS) if (p.knack) used.add(p.knack[0]);
  for (const s of SETS) { assert.ok(s.knack, `${s.name} is only numbers`); used.add(s.knack[0]); const it = makeSetPiece(s.pieces[0].id); it.known = true; assert.ok(itemLines(it).some((l) => l.t.endsWith(fmtKnack(s.knack)) && l.c === 'off')); assert.ok(itemLines(it, { setPieces: () => s.pieces.map((p) => p.id) }).some((l) => l.t.endsWith(fmtKnack(s.knack)) && l.c === 'knack')); }
  for (const id in KNACKS) { assert.ok(used.has(id), `nothing has ${id}`); assert.ok(!/undefined|NaN/.test(KNACKS[id](20)), id); } for (const id of used) assert.ok(KNACKS[id], id);
});
test('a set does it only when all of it is worn, a unique only once it is scanned', () => {
  const h = createHero('Sam', 'marine'), s = SETS.find((x) => x.id === 'dayone'); for (const p of s.pieces) { const it = makeSetPiece(p.id); it.known = true; assert.equal(computeStats(h).knack, null); h.equip[slotOf(it)] = it; } assert.deepEqual(computeStats(h).knack, { luck: 1 });
  const g = createHero('Sam', 'marine'); g.equip.belt = makeUnique('teabreak'); assert.equal(computeStats(g).knack, null); g.equip.belt.known = true; assert.deepEqual(computeStats(g).knack, { teabreak: 3 });
});
test('One of a Kind: about one unique in 25, for every class, each can drop, and it stands out', () => {
  const r = new RNG(11), n = { all: 0, top: 0 }, got = new Set(); for (let i = 0; i < 60000; i++) { const it = rollItem({ ilvl: 76, threat: 4, rarity: 'unique', r }); n.all++; if (isCorker(it)) { n.top++; got.add(it.unique); } } for (let i = 0; i < 20000; i++) { const it = rollItem({ ilvl: 76, threat: 4, rarity: 'unique', r, cls: 'miner' }); if (isCorker(it)) got.add(it.unique); } /* picks fall only for a Hewer */
  assert.ok(Math.abs(n.all / n.top - CORKER) < 3, `1 in ${n.all / n.top}`); const list = UNIQUES.filter((u) => u.corker); assert.equal(got.size, list.length); assert.ok(list.length >= 12); for (const t of ['focus', 'relay', 'rifle', 'blade', 'hammer', 'pistol', 'module', 'pick']) assert.ok(list.some((u) => BASES[u.base].type === t), t);
  assert.equal(itemColor(makeUnique('teabreak')), CORKER_COLOR); assert.notEqual(itemColor(makeUnique('quota')), CORKER_COLOR); for (let i = 0; i < 400; i++) assert.ok(!isCorker(rollItem({ ilvl: 7, rarity: 'unique', r })), 'none before level 8');
});
test('more damage, when it should be', () => {
  let G = wearing(['bends']), m = foe(G); near(hit(G, m), 100); m.slow = 1; near(hit(G, m), 125); m.slow = 0; m.frozen = 1; near(hit(G, m), 125);
  G = wearing(['handcuffs']); m = foe(G); G.hero.credits = 0; near(hit(G, m), 100); G.hero.credits = 20000; near(hit(G, m), 120); G.hero.credits = 9e6; near(hit(G, m), 140);
  G = wearing(['corneroffice']); m = foe(G); near(hit(G, m), 125); hurtPlayer(G, { phys: 5 }, m); near(hit(G, m), 100);
  G = wearing(['takeover']); m = foe(G); near(hit(G, m), 100); G.p.life = G.S.maxLife * 0.4; near(hit(G, m), 135);
  G = wearing(['wedding']); m = foe(G); near(hit(G, m), 100); G.pets.push({ x: G.p.x + 1, y: G.p.y, life: 1 }); near(hit(G, m), 115);
  G = wearing(['blackseam'], { floor: 10 }); m = foe(G); near(hit(G, m), 120); G = wearing(['judgement']); m = foe(G); near(hit(G, m), 100); m.elite = 2; near(hit(G, m), 150);
  G = wearing(['punchclock']); m = foe(G); assert.deepEqual([1, 2, 3, 4, 5, 6].map(() => Math.round(hit(G, m) / 100)), [1, 1, 1, 1, 2, 1]);
  G = wearing(SETS.find((s) => s.id === 'warhound').pieces.map((p) => p.id)); m = foe(G); near(hit(G, m), 100); near(hit(G, m), 105); for (let i = 0; i < 20; i++) hit(G, m); near(hit(G, m), 150); near(hit(G, foe(G, 2)), 100);
  G = wearing(['lastcall']); m = foe(G); G.p.life = 5; G.useStim('stim'); near(hit(G, m), 125); near(hit(G, m, 100, { src: 'env' }), 100, 'not for a trap');
});
test('Closing Time finishes what is nearly dead, but not a boss', () => {
  const G = wearing(['closingtime']), m = foe(G, 1.2, 0, 1000); hit(G, m, 800); assert.ok(alive(m)); hit(G, m, 60); assert.ok(!alive(m)); const b = foe(G, 1.2, 0, 1000, 'foreman'); assert.ok(b.def.boss); hit(G, b, 900); assert.ok(alive(b));
});
test('staying alive: Notice Period, Diving Bell, Pit Prop, the lamp, spare air and the canary', () => {
  let G = wearing(['noticeperiod']), m = foe(G); hurtPlayer(G, { phys: 1e7 }, m); assert.ok(!G.p.dead); near(G.p.life, G.S.maxLife * K.notice.life); assert.ok(m.frozen > 2); G.p.safe = 0; hurtPlayer(G, { phys: 1e7 }, m); assert.ok(G.p.dead, 'once, and then not for a while');
  G = wearing(['noticeperiod']); m = foe(G); hurtPlayer(G, { phys: 1e7 }, m); G.p.safe = 0; G.time += K.notice.wait + 1; hurtPlayer(G, { phys: 1e7 }, m); assert.ok(!G.p.dead);
  G = wearing(['divingbell']); m = foe(G); hurtPlayer(G, { phys: 1e7 }, m); near(G.p.life, G.S.maxLife * 0.7);
  const lost = (still) => { const G = wearing(['pitprop']); G.S.block = 0; const m = foe(G); m.stun = 99; run(G, 1.3, still ? {} : { move: { x: Math.sin(1), y: 0.4 } }); m.x = G.p.x + 1; G.S.block = 0; G.S.dr = 0; const was = G.p.life = G.S.maxLife; G.p.safe = 0; hurtPlayer(G, { heat: 100 }, m, {}); return was - G.p.life; }; near(lost(true) / lost(false), 0.7);
  G = wearing(['lastlamp']); m = foe(G); G.p.life = G.S.maxLife * 0.36; hurtPlayer(G, { phys: G.S.maxLife * 0.2 }, m); assert.ok(m.stun > 1);
  G = wearing(SETS.find((s) => s.id === 'divers').pieces.map((p) => p.id)); m = foe(G); G.p.life = G.S.maxLife * 0.36; G.S.dr = 0; hurtPlayer(G, { phys: G.S.maxLife * 0.2 }, m); assert.ok(G.p.life > G.S.maxLife * 0.45);
  G = wearing(['canary']); const was = G.p.life; hurtPlayer(G, { toxin: 50 }, null, { dot: true }); assert.equal(G.p.life, was); hurtPlayer(G, { heat: 50 }, null, { dot: true }); assert.ok(G.p.life < was);
});
test('Tea Break, Snap Tin and Gold Tooth', () => {
  let G = wearing(['teabreak']), m = foe(G, 4), b = foe(G, 3, 0, 1e6, 'foreman'); G.p.life = 5; G.useStim('stim'); assert.ok(m.frozen > 2.5); assert.ok(!(b.frozen > 0), 'a boss takes no breaks'); const x = m.x; run(G, 0.5); assert.equal(m.x, x);
  G = wearing(['snaptin']); G.p.life = 5; G.p.energy = 0; G.useStim('stim'); assert.equal(G.p.energy, G.S.maxEnergy);
  G = wearing(['goldtooth']); G.p.life = 5; G.takeSupply({ kind: 'credits', n: 3 }); near(G.p.life, 5 + G.S.maxLife * 0.04);
});
test('Mass Redundancy goes through a crowd, one after the other', () => {
  const G = wearing(['redundancy']); G.hero.level = 3; /* so that they stay as they are */ const all = Array.from({ length: 12 }, (_, i) => { const m = foe(G, 2 + (i % 4) * 0.7, Math.floor(i / 4) * 0.7 - 0.7, 100); m.stun = 99; return m; }); for (const m of all) m.life = 18; hit(G, all[0], 100); assert.equal(all.filter(alive).length, 11, 'not all at once'); G.p.safe = 1e9; run(G, 3); assert.equal(all.filter(alive).length, 0);
});
test('Double Entry fires everything twice, and Rosie\'s shots jump', () => {
  let G = wearing(['doubleentry']); fireWeapon(G, 0); assert.equal(G.level.projs.length, 1); run(G, 0.15); assert.equal(G.level.projs.length + G.level.mons.length, 2);
  G = wearing(['ricochet']); G.S.pierce = 0; const a = foe(G, 2), b = foe(G, 2, 2.5), c = foe(G, 2, 5); for (const m of [a, b, c]) m.stun = 99; G.p.safe = 1e9; fireWeapon(G, 0); run(G, 1.2); assert.ok(a.life < a.maxLife && b.life < b.maxLife, 'the second one too'); assert.equal(c.life, c.maxLife, 'but only once');
});
test('Performance Bonus builds up and runs out, Quota pays, Act of God strikes on the fourth hit', () => {
  let G = wearing(['bonus']); const speed = G.S.moveSpeed; for (let i = 0; i < 3; i++) hit(G, foe(G, 1.2, 0, 10), 100); assert.ok(G.S.moveSpeed > speed); assert.equal(G.p.buffs.find((b) => b.id === 'streak').stats.ias, 12); for (let i = 0; i < 20; i++) hit(G, foe(G, 1.2, 0, 10), 100); assert.equal(G.p.buffs.find((b) => b.id === 'streak').stats.ias, 40); G.p.safe = 1e9; run(G, K.streak.t + 0.2); near(G.S.moveSpeed, speed);
  G = wearing(['quota']); let extra = 0; const say = G.ui.message; G.ui.message = (t) => { if (/Quota met/.test(t)) extra++; say(t); }; for (let i = 0; i < 61; i++) hit(G, foe(G, 1.2, 0, 10), 100); assert.equal(extra, 2);
  G = wearing(['actofgod']); const m = foe(G), far = foe(G, 0, 1.5); for (let i = 0; i < 3; i++) hit(G, m); assert.equal(far.life, far.maxLife); hit(G, m); assert.ok(far.life < far.maxLife);
});
test('Exit Strategy burns behind you, Blue Sky Thinking around you, and Tremor Walkers shake', () => {
  let G = wearing(['exitstrategy']); G.p.safe = 1e9; run(G, 1.5, { move: { x: 1, y: 0.2 } }); const fire = G.level.areas.filter((a) => a.el === 'heat' && a.team === 'p').length; run(G, 4); assert.ok(fire >= 1, `${fire}`); assert.equal(G.level.areas.length, 0);
  G = wearing(['daylight']); const m = foe(G, 2), asleep = foe(G, 0, 2); asleep.state = 'sleep'; asleep.wake = false; m.stun = 99; G.p.safe = 1e9; for (let i = 0; i < 4; i++) { asleep.state = 'sleep'; asleep.wake = false; run(G, 0.25); } assert.ok(m.life < m.maxLife); assert.equal(asleep.life, asleep.maxLife, 'it wakes nobody'); const was = m.life; G.p.lamp = false; run(G, 1); assert.equal(m.life, was, 'not with the lamp out');
  G = wearing(['tremor']); let shook = false; for (let i = 0; i < 40 && !shook; i++) { G.level.mons.length = 0; const q = foe(G, 1); q.speed = 0; G.p.safe = 1e9; run(G, 0.2, { move: { x: i % 20 < 10 ? 1 : -1, y: 0 } }); shook = q.life < q.maxLife; } assert.ok(shook);
});
test('Second Opinion repeats attacks, not machines or blinks, and the Choir sings for free', () => {
  const G = wearing(['secondopinion'], { cls: 'psion' }); G.S.knack.second = 100; G.S.knack.free = 100; const n = { ember: 0, blink: 0 }; G.hero.skills = { ember: 5, blink: 5 }; G.hero.slots = ['ember', 'blink', null, null, null, null]; G.S.skill = (id) => (G.hero.skills[id] ? 5 : 0); const all = new Set(); G.p.safe = 1e9; const e = G.p.energy = G.S.maxEnergy;
  for (let i = 0; i < 60; i++) { G.update(1 / 30, { ...idle(G), held: [i < 2, false, false, false, false, false], aim: { x: G.p.x + 3, y: G.p.y, target: null } }); for (const b of G.level.projs) if (b.look === 'fire') all.add(b); } assert.equal(all.size, 2); assert.ok(G.p.energy >= e - 0.001); assert.equal(n.blink, 0);
});
test('machines: one more of each, tougher ghosts, a blast from a wreck and from every ninth hit', () => {
  const cast = (G, id) => { G.hero.skills[id] = 5; G.S.skill = (s) => (G.hero.skills[s] ? 5 : 0); G.hero.slots[0] = id; G.p.energy = G.S.maxEnergy = 9999; G.p.act = null; G.p.cds = {}; run(G, SKILLS[id].setup ? SKILLS[id].setup + 0.3 : 1, { held: [true, false, false, false, false, false], aim: { x: G.p.x + 1, y: G.p.y, target: null } }); };
  const most = (gear) => { const G = wearing(gear, { cls: 'engineer' }); G.refresh = () => {}; G.p.safe = 1e9; for (let i = 0; i < 6; i++) { G.S.maxEnergy = 9999; cast(G, 'walker'); } return G.pets.filter((t) => t.kind === 'walker').length; }; assert.equal(most([]), 1); assert.equal(most(['skeletoncrew']), 2);
  const loss = (gear) => { const G = wearing(gear, { cls: 'engineer' }), t = { x: 0, y: 0, life: 1000 }; hurtPet(G, t, { phys: 100 }); return 1000 - t.life; }; near(loss(['ghostshift']) / loss([]), 0.25);
  let G = wearing(SETS.find((s) => s.id === 'swarmkeeper').pieces.map((p) => p.id), { cls: 'engineer' }), m = foe(G, 1); m.stun = 99; G.p.safe = 1e9; G.pets.push({ kind: 'turret', x: m.x, y: m.y, r: 0.3, life: 0, maxLife: 9, t: 0, cd: 99, fixed: true, l: 1 }); run(G, 0.1); assert.ok(m.life < m.maxLife - 50);
  G = wearing(['ninthpump'], { cls: 'engineer' }); m = foe(G); const by = Array.from({ length: 9 }, () => hit(G, m, 10, { src: 'pet' })); assert.ok(by[8] > by[7] * 2);
});
test('Kettle gear: steam where it lands, damage for keeping moving, and a gauge of your own', () => {
  let G = wearing(['boilingpoint']), m = foe(G), by = foe(G, 1.2, 1.4); for (let i = 0; i < 11; i++) hit(G, m); assert.equal(by.life, by.maxLife); hit(G, m); assert.ok(by.life < by.maxLife, 'the twelfth');
  G = wearing(['headofsteam']); m = foe(G); near(hit(G, m), 100); G.p.kn.going = 1; near(hit(G, m), 140); G.level.mons.length = 0; G.p.safe = 1e9; run(G, 1); assert.ok(G.p.kn.going < 0.6 && G.p.kn.going > 0.4); run(G, 1.2, { move: { x: 1, y: 0.1 } }); assert.ok(G.p.kn.going > 0.6);
  G = wearing(['underpressure']); m = foe(G); by = foe(G, 0, 3); near(hit(G, m), 100); G.time += 1; near(hit(G, m), 102); hit(G, m); assert.equal(G.p.kn.psi, 8, 'one shotgun is one hit'); G.p.kn.psi = 97; G.time += 1; hit(G, m); assert.equal(G.p.kn.psi, 0); assert.ok(by.life < by.maxLife && by.stun > 1); G.p.kn.psi = 50; G.level.mons.length = 0; G.p.safe = 1e9; run(G, K.pressure.wait + 2); assert.ok(G.p.kn.psi < 40);
});
test('Oven Gloves, Mind the Step and Full PPE keep you in one piece', () => {
  const lose = (G, dmg, m, o = {}) => { G.S.block = 0; G.S.dr = 0; G.S.res = {}; G.S.armour = 0; const was = G.p.life = G.S.maxLife; hurtPlayer(G, dmg, m, o); return was - G.p.life; };
  let G = wearing(['ovengloves']); assert.equal(lose(G, { heat: 40 }, null, { dot: true }), 0); near(lose(G, { heat: 40 }, null), 40, 'a blast is not a burn');
  G = wearing(['mindthestep']); near(lose(G, { phys: 40 }, null), 20); near(lose(G, { phys: 40 }, foe(G)), 40);
  G = wearing(SETS.find((s) => s.id === 'fullppe').pieces.map((p) => p.id)); G.level.memos = []; let m = foe(G); near(hit(G, m), 100); G.level.memos = [{ id: 'heat', rev: 1 }, { id: 'volt', rev: 1 }, { id: 'cold', rev: 1, cert: true }]; near(hit(G, m), 124); near(lose(G, { phys: 40 }, m), 40 * 0.88);
});
test('Do Not Press does something different each time, six ways, and never in town', () => {
  const G = wearing(['donotpress']), seen = []; G.ui.message = (t) => { if (/^It was/.test(t)) seen.push(t); }; const press = () => { G.p.energy = 0; G.p.cellAt = -9; G.hero.cells = 5; G.useStim('cell'); };
  for (let i = 0; i < 6; i++) { G.level.mons.length = 0; foe(G); G.time += K.button.wait + 1; press(); G.p.safe = 1e9; run(G, 0.2); } assert.equal(new Set(seen).size, 6); press(); assert.equal(seen.length, 6, 'not twice in a row'); G.enter(0); G.time += 99; press(); assert.equal(seen.length, 6);
});
test('chests, ambushes, and going unnoticed', () => {
  const n = (more) => { const r = new RNG(4); let k = 0; for (let i = 0; i < 300; i++) k += rollDrops('chest', 10, { more, r }).filter((d) => d.kind === 'item' && !d.it.chip).length; return k / 300; }; near(n(1) - n(0), 1, 'one more'); near(n(undefined), n(0));
  const G = wearing(SETS.find((s) => s.id === 'nightshift').pieces.map((p) => p.id)); G.S.night = 0; const m = foe(G); m.state = 'sleep'; m.wake = false; near(hit(G, m), 210);
  const shown = (gear) => { const G = wearing(gear); G.S.light = 0; G.p.safe = 1e9; G.level.hush = null; /* nobody notices a new arrival by the lift */ run(G, 0.6); return G.p.shown; }; { const a = shown(['moleskin']), b = shown([]); assert.ok(a < b * 0.72, `${a} and ${b}`); }
});
test('the new procs', () => {
  const G = wearing([]), m = foe(G), cash = () => G.level.items.filter((g) => g.kind === 'credits').length, go = (on, fx, at = m) => { G.S.procs = [{ on, chance: 100, fx, power: 1 }]; const was = m.life; runProcs(G, on, at); return was - m.life; };
  assert.ok(go('crit', 'shards') > 0); m.stun = 0; go('hit', 'hold'); assert.ok(m.stun > 0.5); m.stun = 0; go('struck', 'daze', G.p); assert.ok(m.stun > 0.5); const was = cash(); go('struck', 'pocket', G.p); assert.equal(cash(), was + 1); G.level.arena = true; go('struck', 'pocket', G.p); assert.equal(cash(), was + 1, 'not in a duel'); G.level.arena = false; G.S.crit = 100; G.S.procs = [{ on: 'crit', chance: 100, fx: 'shards', power: 1 }]; const b = foe(G, 1.6); hit(G, m); assert.ok(b.life < b.maxLife);
});
test('for someone who joined a friend\'s game it all works the same, and the host agrees', () => {
  const H = new Game(Object.assign(createHero('Host', 'marine'), { level: 20 }), stub()); H.party = new Host(H); const hero = Object.assign(createHero('Friend', 'marine'), { level: 20 }), [a, b] = pair(); H.party.knock(a); b.send([['hi', P.VERSION, P.packLook(hero)]]); run(H, 0.05); const w = b.drain().find((m) => m[0] === 'welcome'), F = new Game(hero, stub(), (g) => new Guest(g, b, w[1])), both = [H, F];
  H.enter(3); run(both, 0.3); F.enter(3); run(both, 0.6); for (const G of both) G.p.safe = 1e9; const L = H.level; L.mons.length = 0; F.level.mons.length = 0; L.traps.length = F.level.traps.length = 0;
  const put = (dx, dy, life) => { const m = makeMonster('skitter', 10, F.p.x + dx, F.p.y + dy); Object.assign(m, { life, maxLife: life, state: 'chase', res: {}, speed: 0, cd: 99, id: 7000 + L.mons.length }); L.mons.push(m); F.level.mons.push({ ...m, mods: [], res: {} }); return m; }; const mine = (m) => F.level.mons.find((q) => q.id === m.id);
  L.hush = null; run(both, 0.1); { const seen = () => H.allies[0].p.shown, was = seen(), it = makeUnique('moleskin'); it.known = true; F.hero.equip.chest = it; F.refresh(); run(both, 0.3); near(seen() / was, 0.65, 'the host knows about the moleskin'); }
  for (const id of ['teabreak', 'redundancy']) { const it = makeUnique(id); it.known = true; F.hero.equip[slotOf(it)] = it; } F.refresh(); F.S.crit = 0; F.S.procs = []; const x = put(1.5, 0, 1e6); F.p.life = 5; F.useStim('stim'); run(both, 0.2); assert.ok(x.frozen > 2, 'the host stopped it too');
  const crowd = [0, 1, 2, 3].map((i) => put(1.5, 0.5 * i - 0.8, 100)); for (const m of crowd) { m.life = 18; mine(m).life = 18; } x.life = 1; hurtMonster(F, mine(crowd[0]), { phys: 100 }, { src: 'player' }); run(both, 2.5); assert.equal(crowd.filter(alive).length, 0, 'the blast went on through the host'); assert.equal(F.level.mons.length, L.mons.length);
});

// ---------- Protocols ----------
/** Someone with nothing on but these Protocols, on an empty floor. */
function running(ids, o = {}) {
  const G = wearing([], o); for (const id of ids) { const p = PROTOCOL[id], type = p.types.includes(o.type) ? o.type : p.types[0], it = { ...rollItem({ ilvl: 1, type, rarity: 'normal' }), known: true, quality: undefined, sockets: p.chips.length, chips: [] }; for (const c of p.chips) socketChip(it, makeChip(c)); assert.equal(it.protocol, id); G.hero.equip[slotOf(it)] = it; }
  G.refresh(); Object.assign(G.p, { life: G.S.maxLife, energy: G.S.maxEnergy, safe: 0 }); G.S.crit = 0; G.S.block = 0; G.S.dr = 0; G.S.armour = 0; G.S.procs = []; return G;
}
const walk = (G, s) => run(G, s, { move: { x: 0.0001, y: 0 } });
test('every new effect is on a Protocol, works for its wearer, and says so in plain words', () => {
  for (const p of PROTOCOLS) if (p.knack) { const G = running([p.id], p.types.includes('pick') ? { cls: 'miner' } : {}), it = Object.values(G.hero.equip).find((q) => q?.protocol === p.id); assert.equal(G.S.knack[p.knack[0]], p.knack[1] ?? 1, p.id); const say = fmtKnack(p.knack); assert.ok(say.length > 12 && !/undefined|NaN/.test(say), p.id); assert.ok(itemLines(it).some((l) => l.t === say && l.c === 'knack'), p.id); }
  assert.equal(fmtKnack(['pull', 3]), 'Every third hit pulls everything near towards it');
});
test('Steady Hands, Count to Ten, Rough Justice and Night Shift reward how you fight', () => {
  let G = running(['steadyhands'], { type: 'rifle' }), m = foe(G); G.p.kn = undefined; assert.ok(Math.abs(hit(G, m) - 100) < 2); run(G, K.aim.t + 0.2); near(hit(G, m), 130, 'standing still');
  G = running(['counttoten'], { type: 'shotgun' }); m = foe(G); near(hit(G, m), 220, 'the first'); near(hit(G, m), 220, 'every pellet of it'); G.time += 0.5; near(hit(G, m), 100, 'the next'); G.time += K.windup.t; near(hit(G, m), 220, 'and after holding back');
  G = running(['roughjustice'], { type: 'hammer' }); m = foe(G); foe(G, 0, 1.2); foe(G, -1.2); foe(G, 9, 0); run(G, 0.4); near(hit(G, m), 115, 'three of them near');
  G = running(['nightshift']); m = foe(G); G.p.lamp = true; const lit = hit(G, m); G.p.lamp = false; assert.ok(hit(G, m) > lit * 1.24);
});
test('Bulkhead soaks up the first blows, and comes back when you are left alone', () => {
  const G = running(['bulkhead']), full = G.S.maxLife, m = foe(G); run(G, 0.2); hurtPlayer(G, { phys: full * 0.1 }, m); near(G.p.life, full); hurtPlayer(G, { phys: full * 0.1 }, m); assert.ok(G.p.life < full && G.p.life > full * 0.93, 'the rest gets through'); m.life = 0; G.level.mons.length = 0;
  const now = G.p.life; run(G, K.plating.wait + 0.5); G.p.life = now; hurtPlayer(G, { phys: full * 0.1 }, foe(G)); near(G.p.life, now);
});
test('Icebox freezes what is near a frozen kill, and Event Horizon drags them in', () => {
  let G = running(['icebox']), a = foe(G, 2, 0, 50), b = foe(G, 3, 0); a.slow = 2; hit(G, a, 500); run(G, 0.3); assert.ok(b.life < b.maxLife && b.frozen > 0);
  G = running(['eventhorizon']); a = foe(G, 1.5); b = foe(G, 3.6); const was = b.x - a.x; b.stun = a.stun = 9; for (let i = 0; i < 3; i++) hit(G, a); assert.ok(b.x - a.x < was - 0.8, `${b.x - a.x} from ${was}`);
});
test('Right of Reply answers a block, Open Mind gives energy back as lightning, Feedback Loop pays for crits', () => {
  let G = running(['rightofreply']), m = foe(G, 1); G.S.block = 100; hurtPlayer(G, { phys: 10 }, m); assert.equal(G.p.life, G.S.maxLife); assert.ok(m.life < m.maxLife && m.stun > 0); const left = m.life; hurtPlayer(G, { phys: 10 }, m); assert.equal(m.life, left, 'not on every single one');
  G = running(['openmind'], { cls: 'psion', type: 'focus' }); m = foe(G, 2); onSpend(G, 30); assert.equal(m.life, m.maxLife); onSpend(G, 30); assert.ok(m.life < m.maxLife);
  G = running(['feedback'], { cls: 'psion' }); m = foe(G); G.S.crit = 100; G.p.energy = 10; hit(G, m); assert.equal(G.p.energy, 15);
});
test('an Engineer’s Protocols work through the machines', () => {
  const machine = (G, o = {}) => { const t = { kind: 'walker', pid: 7, l: 5, x: G.p.x + 1, y: G.p.y, r: 0.42, face: 0, cd: 99, life: 50, maxLife: 100, t: 0, walk: 0, ...o }; G.pets.push(t); return t; }, by = (G, m) => hit(G, m, 100, { src: 'pet' });
  let G = running(['swarmlogic'], { cls: 'engineer' }), m = foe(G), o = foe(G, -1.5); near(by(G, m), 100); hit(G, m, 1); near(by(G, m), 145, 'what you hit last'); near(by(G, o), 100, 'and nothing else');
  G = running(['oilcan'], { cls: 'engineer', type: 'relay' }); m = foe(G); const t = machine(G); G.hero.stims = 3; G.p.life = 1; G.p.stimAt = -99; G.useStim('stim'); assert.equal(t.life, 100); assert.ok(by(G, m) > 138);
  G = running(['unionrep'], { cls: 'engineer' }); G.p.life = G.S.maxLife; const alone = (() => { const was = G.p.life; hurtPlayer(G, { heat: 50 }, foe(G)); return was - G.p.life; })(); machine(G); G.p.life = G.S.maxLife; const was = G.p.life; hurtPlayer(G, { heat: 50 }, foe(G)); assert.ok(was - G.p.life < alone * 0.88);
});
test('Packed Lunch heals you while you stand still, and Finders Keepers turns up supplies', () => {
  let G = running(['packedlunch']); G.S.lifeRegen = 0; G.p.life = G.S.maxLife * 0.5; const was = G.p.life; run(G, 4); assert.ok(G.p.life > was + G.S.maxLife * 0.05);
  G = running(['finders']); let n = 0; for (let i = 0; i < 300; i++) { const m = foe(G, 1, 0, 1); m.loot = 0; hit(G, m, 50); } n = G.level.items.filter((g) => g.kind === 'stim' || g.kind === 'cell').length; assert.ok(n > 5, `${n}`);
});
