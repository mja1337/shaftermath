// The Hewer: picks and no guns, beats and the life they bring back, the hook, opening armour, the brace, and breaking fallen stones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, HEARD } from '../src/game/world.js';
import { hear, speak } from '../src/game/folk.js';
import { TALK } from '../src/data/talk.js';
import { STORY } from '../src/data/story.js';
import { SOUNDS } from '../src/core/sounds.js';
import { createHero, computeStats, equipItem, equipProblem, holdsTwo, learnSkill, resetCost, respec, setPieces, settleHands, skillLock } from '../src/game/hero.js';
import { hurtMonster, hurtPlayer, alive } from '../src/game/combat.js';
import { makeMonster } from '../src/game/monsters.js';
import { rollItem, itemLines, makeUnique, makeSetPiece, makeChip, socketChip } from '../src/game/items.js';
import { UNIQUE, PROTOCOL, PROTOCOLS } from '../src/data/named.js';
import { K as K9, fmtKnack } from '../src/data/knacks.js';
import { sound } from '../src/game/check.js';
import { RNG } from '../src/core/util.js';
import { rollDrops } from '../src/game/loot.js';
import { giveWay, pileAt, propGone, raise, standing } from '../src/game/seam.js';
import { meleeSwing } from '../src/game/skills.js';
import { armoured, beatsOf, canDig, chains, fury, isLoose, landed, light, perk } from '../src/game/hewer.js';
import { FIX_XP } from '../src/game/traps.js';
import { BOARD, BRACE, BREAK, BRING, DIGOUT, HEAT, heatOf, HEWER, HOOK, PCT, pctOf, RHYTHM, SCATTER, SHIFT, SHOULDER, WIND, windMost } from '../src/data/hewer.js';
import { DRILL, PILE, ROOF } from '../src/data/seam.js';
import { autoPlace, findSpot } from '../src/game/grid.js';
import { pace } from '../src/game/player.js';
import { recharge } from '../src/data/classes.js';
import { CLASSES, SKILLS, classSkills, breakPct } from '../src/data/classes.js';
import { BASES, barred, pairFor } from '../src/data/bases.js';
import { MONSTERS, scale } from '../src/data/monsters.js';
import { drawHero } from '../src/render/actors.js';
import { MODELS } from '../src/render/gl/models.js';
import { Rig } from '../src/render/gl/rig.js';
import { hero as figure, GESTURES } from '../src/render/gl/body.js';
import { Controls } from '../src/ui/controls.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const stub = () => { const log = { said: [] }; return { log, banner: (a, b) => log.said.push(`${a}: ${b}`), message: (t) => log.said.push(t), rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {}, hostGone() {} }; };
const held = (i) => [0, 1, 2, 3, 4, 5].map((k) => k === i), look = (G, slot, at) => ({ move: null, held: held(slot), aim: at ? { x: at.x, y: at.y, target: at.def ? at : null } : { x: G.p.x + 1, y: G.p.y, target: null } });
const run = (all, s, each) => { for (let t = 0; t < s; t += 1 / 30) { for (const G of [all].flat()) G.update(1 / 30, look(G, -1)); each?.(t); } };
/** Holds a slot for a while, aimed at something. */
const use = (G, slot, at, s = 0.1, each) => { for (let t = 0; t < s; t += 1 / 30) { G.update(1 / 30, look(G, slot, at)); each?.(t); } };
const SKILLED = { twincut: 5, hookline: 3, breakthrough: 3, secondwind: 5, brace: 3 };
const start = (cls = HEWER, more = {}) => { const h = Object.assign(createHero('T', cls), { level: 24 }, more); h.attrs.vitality = 300; if (cls === HEWER) { h.skills = { ...SKILLED }; h.slots = ['attack', 'twincut', 'hookline', 'breakthrough', 'brace', null]; } const G = new Game(h, stub()); G.run.lifts.push(5, 9, 13); return G; };
/** Clears a floor down to one empty hall, 20 across, with you in the middle of it. */
const clear = (G) => { const L = G.level; Object.assign(L, { mons: [], traps: [], objs: [], born: [], areas: [], falls: [], piles: [], vaults: [] }); L.tiles.fill(0); L.block.fill(0); for (let y = 20; y < 40; y++) for (let x = 20; x < 40; x++) L.tiles[y * L.w + x] = 1; Object.assign(G.p, { x: 30.5, y: 30.5 }); return L; };
const hall = (floor = 15, cls) => { const G = start(cls); G.enter(floor); const L = clear(G); G.p.energy = 1e4; return { G, L, p: G.p }; };
/** Something that stands still and never dies, unless told otherwise. */
const put = (G, key, x, y = 30.5, more = {}) => { const m = makeMonster(key, G.level.mlvl, x, y); Object.assign(m, { id: ++G.ids.n, state: 'chase', cd: 1e9, life: 1e8, maxLife: 1e8, wake: true }, more); G.level.mons.push(m); G.level.born.push(m); return m; };
const still = (m, x = m.x, y = m.y) => { m.x = x; m.y = y; m.stun = 9; };
const thing = (type, stats = {}, o = {}) => ({ ...rollItem({ ilvl: 1, type, rarity: 'normal', cls: type === 'pick' ? HEWER : undefined }), rarity: 'magic', name: 'Test', known: true, sockets: 0, chips: [], stats, ...o });
const blow = (G, m, o = {}) => { G.p.safe = 0; const was = G.p.life; hurtPlayer(G, { phys: 10 }, m, o); return was - G.p.life; };

// ---------- the class ----------
test('the fourth class starts with a pick in each hand, and has nine skills in three branches that can all be learned', () => {
  assert.equal(Object.keys(CLASSES).length, 4); const c = CLASSES[HEWER], h = createHero('T', HEWER), S = computeStats(h); assert.equal(c.name, 'Hewer'); assert.ok(h.equip.weapon.base === 'pick1' && h.equip.offhand.base === 'pick1'); assert.ok(holdsTwo(h)); assert.equal(S.weapon.hands.length, 2); assert.deepEqual(h.slots.slice(0, 2), ['attack', 'twincut']); assert.ok(h.skills.secondwind);
  const all = classSkills(HEWER); assert.equal(all.length, 9); assert.ok(!all.some((s) => s.soon)); h.level = 40; h.skillPoints = 99; for (const s of all) for (let i = 0; i < 3; i++) learnSkill(h, s.id); for (const s of all) assert.ok(h.skills[s.id] >= 3, s.id);
  for (const s of all) for (const l of [1, 10, 20]) for (const t of s.info(l, S)) assert.ok(typeof t === 'string' && t && !/undefined|NaN|Infinity|\d\.\d{3}|Not ready/.test(t), `${s.id}: ${t}`);
});
test('the monster that used to be called a Hewer is a Collier now, and nothing else about it has changed', () => {
  assert.equal(MONSTERS.hewer.name, 'Collier'); assert.ok(!Object.values(MONSTERS).some((m) => /hewer/i.test(m.name)));
});
test('only a Hewer can use picks, and a Hewer never uses a gun', () => {
  const pick = thing('pick'), h = createHero('T', HEWER); for (const cls of ['marine', 'psion', 'engineer']) { const o = createHero('T', cls); assert.match(equipProblem(o, computeStats(o), pick), /Only a Hewer/); assert.ok(barred(cls, 'pick')); assert.equal(equipItem(o, computeStats(o), pick).ok, false); }
  for (const type of ['pistol', 'rifle', 'shotgun']) { const gun = thing(type), was = h.equip.weapon; assert.match(equipProblem(h, computeStats(h), gun), /does not use guns/); assert.equal(equipItem(h, computeStats(h), gun).ok, false); assert.equal(h.equip.weapon, was); assert.ok(barred(HEWER, type)); }
  for (const type of ['blade', 'hammer', 'shield']) assert.ok(!barred(HEWER, type), type); assert.equal(pairFor('pick').cls, HEWER); assert.equal(pairFor('pistol').cls, 'marine'); assert.ok(itemLines(pick).length);
});
test('what falls suits who it falls for: no guns for a Hewer, no picks for anybody else', () => {
  const G = start(), kinds = (cls) => { const n = {}; for (let i = 0; i < 1500; i++) { const it = rollItem({ ilvl: 12, cls }); const t = BASES[it.base].type; n[t] = (n[t] || 0) + 1; } return n; }; const mine = kinds(HEWER), theirs = kinds('marine'), none = kinds(); assert.ok(mine.pick > 20); for (const t of ['pistol', 'rifle', 'shotgun']) { assert.ok(!mine[t], t); assert.ok(theirs[t] > 5, t); } assert.ok(!theirs.pick && !none.pick);
  for (let i = 0; i < 300; i++) for (const d of rollDrops('boss', 12, { cls: HEWER })) if (d.it || d.base) assert.ok(!['pistol', 'rifle', 'shotgun'].includes(BASES[(d.it || d).base]?.type)); assert.equal(G.luck().cls, HEWER);
});

// ---------- beats and Second Wind ----------
test('every swing that lands is a beat, up to six: you swing quicker, and they go three seconds after the last one', () => {
  const { G, p } = hall(), m = put(G, 'hewer', 31.6), slow = G.S.weapon.speed; use(G, 0, m, 0.05); const first = p.act.dur; assert.ok(Math.abs(first - 1 / slow) < 1e-9); use(G, 0, m, 9, () => still(m, 31.6)); assert.equal(beatsOf(p), RHYTHM.alone, 'swings get you no further'); run(G, 0.8); assert.equal(p.act, null); use(G, 0, m, 0.05); assert.ok(Math.abs(p.act.dur - 1 / (slow * (1 + RHYTHM.faster * 6))) < 1e-9, 'quicker');
  run(G, 0.6); m.x = 38; const kept = RHYTHM.idle - 0.8; run(G, kept); assert.equal(beatsOf(p), 6, 'for three seconds they stay'); run(G, 0.8); assert.ok(beatsOf(p) < 5 && beatsOf(p) > 0, 'then they drain'); run(G, 2); assert.equal(beatsOf(p), 0);
  const was = beatsOf(p); meleeSwing(G, Math.PI, 1); assert.equal(beatsOf(p), was, 'a swing at nothing is not one'); put(G, 'hewer', 31.5, 30.2); put(G, 'hewer', 31.5, 30.9); meleeSwing(G, 0, 1); assert.equal(beatsOf(p), was + 1, 'and one that hits two is only one');
  const { G: O } = hall(15, 'marine'); O.hero.equip.weapon = thing('blade'); O.refresh(); put(O, 'hewer', 31.6); meleeSwing(O, 0, 1); assert.equal(beatsOf(O.p), 0, 'nobody else has them');
});
test('the last four beats come from the other skills, make everything hit harder, and go again if you only swing', () => {
  const { G, p } = hall(), m = put(G, 'hewer', 31.6); G.S.crit = 0; G.S.weapon.min = G.S.weapon.max = 40; for (const h of G.S.weapon.hands) h.min = h.max = 40; const swing = (s) => use(G, 1, m, s, () => { still(m, 31.6); p.energy = 1e4; }); swing(4); assert.equal(beatsOf(p), RHYTHM.alone); const one = () => { const was = m.life; meleeSwing(G, 0, 1); return was - m.life; }, plain = one(); assert.equal(fury(p), 1);
  use(G, -1, m, 0.7, () => still(m, 31.6)); use(G, 2, m, 0.4, () => still(m, 31.6)); assert.equal(beatsOf(p), RHYTHM.alone + RHYTHM.more, 'the hook takes you past it'); assert.ok(Math.abs(one() / plain - (1 + RHYTHM.hotter * RHYTHM.more)) < 0.01, 'and everything hits harder'); assert.equal(beatsOf(p), 8, 'a swing neither adds nor takes');
  swing(RHYTHM.hot - 1); assert.equal(beatsOf(p), 8); swing(2); assert.equal(beatsOf(p), RHYTHM.alone, 'swinging on does not keep them'); p.beats = 9; landed(G, true); assert.equal(beatsOf(p), RHYTHM.most, 'never more than ten'); assert.ok(p.hotT >= RHYTHM.hot);
  const s = hall(), q = put(s.G, 'hewer', 31.6); s.G.buff('doubleshift', 9, {}); use(s.G, 1, q, 6, () => { still(q, 31.6); s.p.energy = 1e4; }); assert.equal(beatsOf(s.p), RHYTHM.most, 'on a Double Shift swings go all the way');
});
test('the first reset is free for a Hewer, once, and for nobody else', () => {
  const h = createHero('T', HEWER); h.level = 20; assert.equal(resetCost(h), 0); h.skills.twincut = 6; respec(h); assert.deepEqual(h.skills, {}); assert.ok(resetCost(h) > 0); assert.ok(resetCost(JSON.parse(JSON.stringify(h))) > 0, 'also after loading'); assert.ok(resetCost(createHero('T', 'marine')) > 0);
});
test('points are worth something in every branch: what has to recharge gets more out of one than Twin Cut, which does not', () => {
  for (const id of Object.keys(PCT)) if (id !== 'twincut' && id !== 'beat') assert.ok(PCT[id][1] >= PCT.twincut[1] * 3, id); for (const s of classSkills(HEWER)) if (PCT[s.id]) { assert.equal(s.pct(7), pctOf(s.id, 7)); assert.ok(s.info(7).join().includes(`${pctOf(s.id, 7)}%`), s.id); }
});
test('Second Wind gives life for swings, never more in a second than its ceiling, whatever you wear and however hard you hit', () => {
  const rate = (gear = {}, dmg, n = 1) => { const { G, p } = hall(); G.hero.equip.weapon = thing('pick', gear, { dmg: dmg || [10, 12] }); G.hero.equip.offhand = thing('pick', gear, { dmg: dmg || [10, 12] }); G.refresh(); const all = Array.from({ length: n }, (_, i) => put(G, 'hewer', 31.5, 30.1 + i * 0.35)); use(G, 1, all[0], 6, () => { all.forEach((m, i) => still(m, 31.5, 30.1 + i * 0.35)); p.life = 50; p.energy = 1e4; }); p.healed = 0; const most = windMost(G.S.ownLife, G.S.skill('secondwind')); use(G, 1, all[0], 10, () => { all.forEach((m, i) => still(m, 31.5, 30.1 + i * 0.35)); p.life = 50; p.energy = 1e4; }); return { got: p.healed / 10, most, own: G.S.ownLife }; };
  const plain = rate(), hard = rate({ dmgPct: 300 }, [400, 500]), geared = rate({ life: 200, skillAll: 5, skillMiner: 5, vitality: 100 }), crowd = rate({}, null, 3); assert.ok(plain.got > 0 && plain.got <= plain.most * 1.1, `${plain.got} of ${plain.most}`); assert.ok(Math.abs(hard.got - plain.got) < plain.most * 0.12, 'not by damage'); assert.ok(Math.abs(geared.most - plain.most) < 1e-9, 'gear does not raise the ceiling'); assert.ok(crowd.got <= crowd.most * 1.1, 'a crowd gives no more than that and the second saved up before');
  assert.ok(Math.abs(plain.most - plain.own * (WIND.most + WIND.per * 5)) < 1e-9); assert.equal(windMost(100, 0), 0); const { G, p } = hall(); G.hero.skills.secondwind = 0; G.refresh(); const m = put(G, 'hewer', 31.5); p.life = 50; use(G, 1, m, 3, () => still(m, 31.5)); assert.ok(!p.healed, 'nothing without a point in it');
});

// ---------- the skills ----------
test('Twin Cut is two swings, one with each pick', () => {
  const { G, p } = hall(); G.hero.equip.weapon = thing('pick', {}, { dmg: [10, 10] }); G.hero.equip.offhand = thing('pick', {}, { dmg: [100, 100] }); G.refresh(); G.S.crit = 0; const m = put(G, 'hewer', 31.6, 30.5, { res: {}, def: { ...MONSTERS.hewer, res: {}, armor: 0 } }), hits = []; let was = m.life; use(G, 1, m, 0.06); use(G, -1, m, 1, () => { still(m, 31.6); if (m.life < was) hits.push(was - m.life); was = m.life; });
  assert.equal(hits.length, 2); assert.ok(hits[1] > hits[0] * 6, `${hits}`); assert.equal(beatsOf(p), 2);
});
test('Hook Line brings the small ones to you, and you to the big ones', () => {
  const { G, p } = hall(), small = put(G, 'nipper', 36, 30.5, { cd: 1e9 }); assert.ok(light(small)); use(G, 2, small, 0.4); run(G, 0.35); assert.ok(small.x - p.x < 2, `${small.x - p.x}`); assert.ok(p.x < 30.8, 'and you stay where you are'); assert.equal(beatsOf(p), RHYTHM.more); assert.equal(p.hook ?? null, null);
  const b = hall(), big = put(b.G, 'shellback', 36); assert.ok(!light(big)); use(b.G, 2, big, 0.3, () => still(big, 36)); run(b.G, 0.6, () => still(big, 36)); assert.ok(b.p.x > 34, `${b.p.x}`); assert.equal(b.p.hook ?? null, null, 'only a boss keeps the chain');
  const w = hall(), far = put(w.G, 'nipper', 36); w.L.tiles[30 * w.L.w + 33] = 0; use(w.G, 2, far, 0.4); run(w.G, 0.4); assert.ok(far.life === far.maxLife, 'not through a wall');
});
test('the hook stays in a boss for three seconds: you go where it goes, but walk away, or let something come between, and it snaps', () => {
  const ready = (key = 'contractor') => { const { G, L, p } = hall(), m = put(G, key, 35); use(G, 2, m, 0.3, () => still(m, 35)); run(G, 0.7, () => still(m, 35)); return { G, L, p, m }; };
  const a = ready(); assert.ok(a.p.hook?.m === a.m, 'it holds'); assert.equal(chains(a.G)[0]?.[1], a.m); const gap = Math.hypot(a.m.x - a.p.x, a.m.y - a.p.y); for (let i = 0; i < 30; i++) { still(a.m, a.m.x + 0.06, 30.5); a.G.update(1 / 30, look(a.G, -1)); } assert.ok(a.p.hook); assert.ok(Math.hypot(a.m.x - a.p.x, a.m.y - a.p.y) < Math.max(gap, a.m.r + a.p.r + HOOK.slack) + 0.35, 'you went along'); run(a.G, HOOK.hold, () => still(a.m)); assert.equal(a.p.hook, null, 'and then it lets go');
  const b = ready(); assert.ok(b.p.hook); b.p.x = 24; b.G.update(1 / 30, look(b.G, -1)); assert.equal(b.p.hook, null, 'too far'); const c = ready(); assert.ok(c.p.hook); c.p.x = 30.5; for (let y = 20; y < 40; y++) c.L.tiles[y * c.L.w + 32] = 0; c.G.update(1 / 30, look(c.G, -1)); assert.equal(c.p.hook, null, 'a wall');
  const d = ready(), was = d.p.x; for (let i = 0; i < 20; i++) { still(d.m); d.G.update(1 / 30, { move: { x: -1, y: 0 }, held: held(-1), aim: { x: d.p.x - 1, y: d.p.y, target: null } }); } assert.ok(d.p.x < was - 0.5, 'you can always walk'); assert.ok(d.m.stun >= 0 && alive(d.m));
});
test('Breakthrough spends all but the last four beats, and with all ten it opens armour for two seconds, for the whole team', () => {
  const { G, p } = hall(), m = put(G, 'contractor', 31.7); G.S.crit = 0; assert.ok(armoured(m)); m.face = Math.PI; p.beats = 9; p.beatT = p.hotT = 9; use(G, 3, m, 0.5, () => still(m, 31.7)); assert.equal(beatsOf(p), BREAK.leave); assert.ok(!isLoose(G, m), 'nine are not enough'); p.cds = {}; p.act = null; p.beats = 10; p.beatT = p.hotT = 9; use(G, 3, m, 0.5, () => still(m, 31.7)); assert.ok(isLoose(G, m)); assert.equal(beatsOf(p), BREAK.leave); p.beats = 3; p.cds = {}; p.act = null; use(G, 3, m, 0.5, () => still(m, 31.7)); assert.equal(beatsOf(p), 3, 'it never touches those'); G.p.act = null; m.loose = G.time + BREAK.loose;
  const hit = () => { const was = m.life; hurtMonster(G, m, { phys: 100 }, { src: 'player', from: p, x: p.x, y: p.y }); return was - m.life; }, open = hit(); run(G, BREAK.loose + 0.1, () => { still(m, 31.7); m.face = Math.PI; }); assert.ok(!isLoose(G, m)); assert.ok(open >= hit(), 'while it is open, everything gets through'); const [b, e] = breakPct(1), [, e5] = breakPct(5); assert.ok(b > 0 && e5 > e);
  const soft = put(G, 'nipper', 31.5); assert.ok(!armoured(soft));
});
test('beats take the edge off everything that hits you, and what a Breakthrough spends goes on doing so for a moment', () => {
  const { G, p } = hall(), m = put(G, 'hewer', 31.7), took = (n) => { p.beats = n; p.beatT = p.hotT = 9; G.S.armour = 0; G.S.dr = G.S.block = 0; p.life = G.S.maxLife; return blow(G, m); }, bare = took(0), full = took(10); assert.ok(Math.abs(full / bare - (1 - (RHYTHM.steady * 10 + RHYTHM.calmer * 4) / 100)) < 0.02, `${full} of ${bare}`);
  p.beats = 10; p.beatT = p.hotT = 9; p.act = null; p.cds = {}; use(G, 3, m, 0.5, () => still(m, 31.7)); assert.equal(beatsOf(p), BREAK.leave); assert.ok(Math.abs(took(0) - full) < 0.02 * bare, 'still as safe'); run(G, BREAK.keep, () => still(m, 31.7)); assert.ok(Math.abs(took(0) - bare) < 0.02 * bare, 'and then not');
  const { G: O } = hall(15, 'marine'); O.p.beats = 10; assert.ok(!O.p.spent);
});
test('Brace stops one blow from close by and answers it. Not a shot, a blast, a charge, or the ground', () => {
  const ready = () => { const q = hall(), m = put(q.G, 'hewer', 31.7); use(q.G, 4, m, 0.07, () => still(m, 31.7)); m.stun = 0; assert.equal(q.p.act?.id, 'brace'); return { ...q, m }; };
  const a = ready(), was = a.m.life; assert.equal(blow(a.G, a.m), 0); assert.ok(a.m.life < was, 'and hits back'); assert.ok(a.m.stun > 0); assert.equal(beatsOf(a.p), BRACE.gain + 0 + (beatsOf(a.p) - BRACE.gain)); assert.ok(beatsOf(a.p) >= BRACE.gain); assert.equal(a.p.act, null); assert.ok(blow(a.G, a.m) > 0, 'only one');
  for (const o of [{ dot: true }, { area: true }, { shot: true }, { rush: true }]) { const b = ready(); assert.ok(blow(b.G, b.m, o) > 0, JSON.stringify(o)); } const far = ready(); still(far.m, 36); assert.ok(blow(far.G, far.m) > 0, 'from far off');
  const late = ready(); run(late.G, BRACE.window + 0.1, () => still(late.m, 31.7)); assert.ok(blow(late.G, late.m) > 0, 'too late'); const boss = hall(), B = put(boss.G, 'contractor', 31.9); use(boss.G, 4, B, 0.07); assert.equal(blow(boss.G, B), 0); assert.ok(!(B.stun > 0), 'a boss is never stunned');
});

// ---------- crowds ----------
/** A hall with the four later skills on the bar: 1 Scatter, 2 Shoulder Through, 3 Bring It Down, 4 Double Shift, 5 Twin Cut. */
const CROWDS = { ...SKILLED, scatter: 3, shoulder: 3, bringdown: 3, doubleshift: 3 }, ready = (G) => { G.hero.skills = { ...CROWDS }; G.hero.slots = ['attack', 'scatter', 'shoulder', 'bringdown', 'doubleshift', 'twincut']; G.refresh(); G.p.life = G.S.maxLife; G.p.energy = 1e4; };
const pit = (floor) => { const q = hall(floor); ready(q.G); q.G.S.crit = 0; return q; }, post = (G, key, x, y) => put(G, key, x, y, { speed: 0 });
test('Scatter hurts and stuns whatever is in front of you and in reach, for two beats, and nothing behind you or behind a wall', () => {
  const { G, L, p } = pit(), front = [post(G, 'nipper', 32), post(G, 'nipper', 32.6, 31.6), post(G, 'nipper', 33, 29.4)], back = post(G, 'nipper', 28.5), far = post(G, 'nipper', p.x + SCATTER.reach + 1.2), hid = post(G, 'nipper', 32.5, 33.3); use(G, 1, front[0], 0.3);
  for (const m of front) { assert.ok(m.life < m.maxLife); assert.ok(m.stun > 0.3, `${m.stun}`); } for (const m of [back, far, hid]) { assert.equal(m.life, m.maxLife); assert.ok(!(m.stun > 0)); } assert.equal(beatsOf(p), RHYTHM.more, 'two, however many it caught'); assert.ok(p.cds.scatter > 1);
  const w = pit(), m = post(w.G, 'nipper', 33); for (let y = 20; y < 40; y++) w.L.tiles[y * w.L.w + 32] = 0; use(w.G, 1, m, 0.3); assert.equal(m.life, m.maxLife, 'not through rock'); assert.equal(beatsOf(w.p), 0); assert.ok(L); const b = pit(), boss = put(b.G, 'contractor', 32.6); use(b.G, 1, boss, 0.3); assert.ok(boss.life < boss.maxLife); assert.ok(!(boss.stun > 0), 'no boss is stunned');
});
test('Shoulder Through runs through a crowd and throws it aside, once each, and stops at rock', () => {
  const { G, p } = pit(), all = [32, 33, 34].map((x, i) => post(G, 'nipper', x, 30.5 + (i - 1) * 0.3)), off = post(G, 'nipper', 33, 34); use(G, 2, { x: 40, y: 30.5 }, 0.1); let hits = 0; const was = new Map(all.map((m) => [m, m.life])); run(G, 0.7, () => { for (const m of all) if (m.life < was.get(m)) { was.set(m, m.life); hits++; } }); assert.equal(hits, 3, 'once each'); assert.ok(p.x > 30.5 + SHOULDER.range - 1 && p.x < 30.5 + SHOULDER.range + 0.6, `${p.x}`); assert.equal(p.dash, null); assert.equal(off.life, off.maxLife); assert.equal(beatsOf(p), RHYTHM.more); for (const m of all) assert.ok(Math.abs(m.y - 30.5) > 0.3 || m.x > 34, 'out of the way');
  const w = pit(); w.p.x = 37; use(w.G, 2, { x: 44, y: 30.5 }, 0.1); run(w.G, 0.6); assert.ok(w.p.x < 40, 'rock stops it'); assert.equal(w.p.dash, null);
});
test('Shoulder Through goes through scenery, a cracked wall and fallen stones, but not through a chest or a door', () => {
  const { G, L, p } = pit(), solid = (type, x, y = 30, more = {}) => { const o = { type, x: x + 0.5, y: y + 0.5, r: 0.5, solid: true, seed: 0.5, i: L.objs.length, ...more }; L.objs.push(o); L.block[y * L.w + x] = 1; return o; }, o = solid('locker', 32); use(G, 2, { x: 40, y: 30.5 }, 0.1); run(G, 0.6); assert.equal(o.type, 'rubble'); assert.ok(p.x > 34, `${p.x}`);
  const b = pit(); for (let y = 20; y < 40; y++) b.L.tiles[y * b.L.w + 33] = 0; const crack = { type: 'crack', x: 33.5, y: 30.5, r: 0.7, solid: true, seed: 0.5, i: 0, dir: 1 }; b.L.objs.push(crack); b.L.block[30 * b.L.w + 33] = 1; use(b.G, 2, { x: 40, y: 30.5 }, 0.1); run(b.G, 0.6); assert.equal(b.L.tiles[30 * b.L.w + 33], 1, 'the wall is open'); assert.ok(b.p.x > 34, `${b.p.x}`);
  const c = pit(); giveWay(c.G, 33.5, 30.5, 1.4); run(c.G, 2.4, () => { c.p.life = c.G.S.maxLife; }); assert.ok(pileAt(c.L, 33.5, 30.5)); c.p.cds = {}; use(c.G, 2, { x: 40, y: 30.5 }, 0.1); run(c.G, 0.6); assert.ok(!pileAt(c.L, 33.5, 30.5)); assert.ok(c.p.x > 35, `${c.p.x}`); assert.ok(c.L.piles.some(standing), 'the rest of the fall stays');
  for (const type of ['chest', 'sealed']) { const d = pit(), shut = { type, x: 33.5, y: 30.5, r: 0.5, solid: true, seed: 0.5, i: 0 }; d.L.objs.push(shut); for (let y = 20; y < 40; y++) if (y !== 30) d.L.tiles[y * d.L.w + 33] = 0; d.L.block[30 * d.L.w + 33] = 1; use(d.G, 2, { x: 40, y: 30.5 }, 0.1); run(d.G, 0.6); assert.equal(shut.type, type); assert.ok(d.p.x < 33.2, type); }
});
test('Bring It Down drops the roof where you point: it hurts them, and you, leaves stones, and is not worth breaking', () => {
  const { G, L, p } = pit(), under = put(G, 'shellback', 34.5), out = post(G, 'nipper', 38.5); under.face = Math.PI; use(G, 3, { x: 34.5, y: 30.5 }, 0.3, () => still(under, 34.5)); assert.equal(L.falls.length, 1); assert.ok(L.areas.some((a) => a.marker), 'everybody can see where'); assert.equal(under.life, under.maxLife, 'not yet'); const was = p.life; let stun = 0; run(G, BRING.warn + 0.3, () => { still(under, 34.5); stun = Math.max(stun, under.stun); });
  const got = under.maxLife - under.life, most = G.S.weapon.max * (SKILLS.bringdown.pct(3) / 100) * Math.max(1, G.S.critMult) * 1.5; assert.ok(got > G.S.weapon.min && got <= most, `${got} of ${most}`); assert.equal(out.life, out.maxLife); assert.ok(p.life >= was, 'you stood clear'); const stones = L.piles.filter(standing); assert.ok(stones.length > 1); L.mons = []; assert.ok(canDig(G, stones[0])); assert.ok(stones.every((q) => q.by && !q.xp), 'and they look it'); assert.equal(xpFrom(G, () => chop(G, stones[0])), 0, 'no experience for your own fall');
  const me = pit(); me.p.safe = 0; use(me.G, 3, { x: me.p.x + 1, y: me.p.y }, 0.3); const life = me.p.life; run(me.G, BRING.warn + 0.3); assert.ok(me.p.life < life, 'it does not care who is under it');
  const d = pit(); d.L.arena = true; d.G.p.act = null; use(d.G, 3, { x: 34.5, y: 30.5 }, 0.3); assert.equal(d.L.falls.length, 0); assert.ok(d.G.ui.log.said.some((t) => /no roof/.test(t))); d.L.arena = false;
});
test('the drill wedges under a roof that a Hewer pulled down only in the middle of a charge, and not in two charges running', () => {
  const drop = (G, m) => { m.stun = 0; giveWay(G, m.x, m.y, BRING.r, false, 0.01, true); G.p.x = 22; const { state, runs } = m; G.update(1 / 60, look(G, -1)); return [state, runs]; }, { G } = pit(), m = put(G, 'contractor', 33); const wedge = (state, runs) => { Object.assign(m, { x: 33, y: 30.5, state, runs, t: 0.05, dir: 0, stun: 0, hitRush: true, special: 9 }); drop(G, m); return m.stun > DRILL.jam * 0.8 && m.state === 'stuck'; };
  for (const s of ['chase', 'aim', 'wind']) assert.ok(!wedge(s, 1), s); assert.ok(wedge('rush', 1)); assert.ok(!wedge('rush', 2), 'not the next one'); assert.ok(wedge('rush', 3), 'but the one after'); giveWay(G, m.x, m.y, 2); m.state = 'chase'; m.stun = 0; run(G, ROOF.warn + 0.1, () => { Object.assign(m, { x: 33, y: 30.5 }); }); assert.ok(m.stun > 0, 'a prop still does it any time');
});
test('Double Shift: beats stay, cold and water do not slow you, and you walk at full speed as you swing', () => {
  const { G, p } = pit(); p.beats = 6; p.beatT = p.hotT = 1; p.chill = 3; const cold = pace(G); use(G, 4, { x: 31, y: 30.5 }, 0.2); assert.ok(p.buffs.some((b) => b.id === 'doubleshift')); p.chill = 3; assert.ok(pace(G) > cold * 1.4); run(G, SHIFT.time - 1); assert.equal(beatsOf(p), 6); run(G, 6); assert.equal(beatsOf(p), 0, 'and then they go'); assert.ok(!p.buffs.some((b) => b.id === 'doubleshift')); assert.ok(recharge(SKILLS.doubleshift, G.S) > SHIFT.time + SHIFT.per * 19, 'never all the time');
  const step = (on) => { const q = pit(); if (on) q.G.buff('doubleshift', 9, {}); const m = put(q.G, 'nipper', 31.6); for (let i = 0; i < 30; i++) { still(m, q.p.x + 1.1); q.G.update(1 / 30, { move: { x: -1, y: 0 }, held: held(5), aim: { x: m.x, y: m.y, target: m } }); } return 30.5 - q.p.x; }; assert.ok(step(true) > step(false) * 2, `${step(true)} against ${step(false)}`);
});
test('the Board shrugs off part of what a Hewer does on Threat Level 1, and nothing of what anybody else does', () => {
  const took = (cls, tier, key, o = { src: 'player' }) => { const { G } = hall(12, cls), m = put(G, key, 31.7); G.run.tier = tier; G.S.crit = 0; m.res = {}; const was = m.life; hurtMonster(G, m, { phys: 1000 }, o); return (was - m.life) / 1000; }, near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-6, `${why}: ${a}, not ${b}`);
  for (const key of ['chair', 'treasurer', 'secretary']) { near(took(HEWER, 1, key), 1 - BOARD.proof[1], key); near(took(HEWER, 3, key), 1, `${key} on Midnight`); near(took('marine', 1, key), 1, `${key} against a Marine`); } near(took(HEWER, 1, 'chair', { src: 'env' }), 1, 'the roof'); near(took(HEWER, 1, 'foreman'), 1, 'another boss');
});

// ---------- breaking fallen stones ----------
/** A fall of three stones beside you. worth: a prop broke, rather than somebody pulling it down. */
const fallen = (G, worth = true, x = G.p.x + 1.7) => { giveWay(G, x, G.p.y, 1.6, worth); run([G], 2.4, () => { G.p.life = G.S.maxLife; }); return G.level.piles.filter(standing); };
const xpFrom = (G, fn) => { const was = G.hero.xp + G.hero.level * 1e7; fn(); return G.hero.xp + G.hero.level * 1e7 - was; };
/** Stands beside a stone and swings at it, n times. others: games that run along. */
const chop = (G, q, n = DIGOUT.blows, others = []) => { G.p.x = q.x - 1; G.p.y = q.y; for (let i = 0; i < n; i++) for (let t = 0; t < 1.2; t += 1 / 30) { G.p.energy = 1e4; for (const g of [G, ...others]) g.update(1 / 30, look(g, g === G && t < 0.05 ? 0 : -1, q)); } };
test('two swings clear a whole fall, for what a trap is worth, once', () => {
  const { G, p } = hall(), all = fallen(G); assert.ok(all.length > 1 && all.every((q) => q.f === all[0].f)); const near = all.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]; assert.ok(canDig(G, near)); const other = { ...near, x: 25.5, y: 25.5, f: near.f + 1000 }; G.level.piles.push(other); G.level.block[25 * G.level.w + 25] = 2;
  const sent = []; const learn = G.learn; G.learn = (xp, l) => { sent.push(xp); return learn.call(G, xp, l); }; assert.equal(DIGOUT.blows, 2); chop(G, near, 1); assert.ok(all.every(standing), 'one is not enough'); assert.ok(near.hitT > 0, 'but it shows'); assert.ok(xpFrom(G, () => chop(G, near, 1)) > 0); assert.deepEqual(sent, [FIX_XP * scale(G.level.mlvl).xp]);
  assert.ok(all.every((q) => !standing(q))); for (const q of all) assert.equal(G.level.block[(q.y | 0) * G.level.w + (q.x | 0)], 0, 'the way is open'); assert.ok(standing(other), 'another fall stays'); assert.ok(!canDig(G, near)); assert.equal(xpFrom(G, () => chop(G, near)), 0, 'once');
});
test('swings that hit somebody leave the stones standing, so a wall you brought down stays up in a fight', () => {
  const { G, p } = hall(), all = fallen(G), q = all[0]; p.x = q.x - 1; p.y = q.y; const m = put(G, 'nipper', q.x - 0.6, q.y + 0.3); for (let i = 0; i < 90; i++) { still(m, q.x - 0.6, q.y + 0.3); G.update(1 / 30, look(G, 0, q)); } assert.ok(m.life < m.maxLife, 'it was hit'); assert.ok(all.every(standing));
});
test('nobody but a Hewer breaks them, and not in the arena', () => {
  for (const cls of ['marine', 'psion', 'engineer']) { const { G } = hall(15, cls), all = fallen(G); assert.ok(all.length); assert.ok(!canDig(G, all[0])); chop(G, all[0]); assert.ok(all.every(standing), cls); }
  const { G } = hall(), all = fallen(G); G.level.arena = true; assert.ok(!canDig(G, all[0])); G.level.arena = false;
});
test('no experience for roof that was pulled down on purpose, for one that fell far from everybody, or for a prop somebody put back, and the stones show which', () => {
  const zero = (fn) => { const { G } = hall(), all = fn(G); assert.ok(all.length, 'something fell'); assert.ok(all.every((q) => !q.xp)); assert.equal(xpFrom(G, () => chop(G, all[0])), 0); assert.ok(all.every((q) => !standing(q)), 'but the way opens'); };
  zero((G) => fallen(G, false)); zero((G) => { giveWay(G, G.p.x + 1.7, G.p.y, 1.6); run(G, 2.4, () => { G.p.life = G.S.maxLife; }); return G.level.piles.filter(standing); }); zero((G) => { const x = G.p.x; G.p.x = 22; giveWay(G, 36, 30.5, 1.4, true); run(G, 2.4); G.p.x = x; return G.level.piles.filter(standing); });
  const prop = (G, again) => { const L = G.level, o = { type: 'timber', x: 32.5, y: 30.5, r: 0.3, solid: true, seed: 0.5, i: 0 }; L.objs.push(o); if (again) { Object.assign(o, { type: 'rubble', was: 'timber', solid: false }); assert.ok(raise(G, o)); } propGone(G, o); L.objs.length = 0; run(G, 2.4, () => { G.p.life = G.S.maxLife; }); return L.piles.filter(standing); }; zero((G) => prop(G, true)); const { G } = hall(), all = prop(G, false); assert.ok(all.length && all.every((q) => q.xp)); assert.ok(xpFrom(G, () => chop(G, all[0])) > 0, 'a prop that broke by itself is'); assert.ok(DIGOUT.near > 0);
});
test('stones never land on gear, and gear never lands on gear', () => {
  const { G, L, p } = hall(); for (let k = 0; k < 12; k++) { L.items = []; L.piles = []; L.block.fill(0); for (let i = 0; i < 4; i++) G.scatter([{ kind: 'item', it: thing('module') }], p.x + 2, p.y); run(G, 0.8); const at = L.items.map((g) => [g.x, g.y]); for (let a = 0; a < at.length; a++) for (let b = 0; b < a; b++) assert.ok(Math.hypot(at[a][0] - at[b][0], at[a][1] - at[b][1]) > 0.5); giveWay(G, p.x + 2, p.y, 2, true); run(G, 2.4, () => { p.life = G.S.maxLife; }); for (const q of L.piles.filter(standing)) for (const g of L.items) assert.ok(Math.hypot(q.x - g.x, q.y - g.y) >= PILE.loot - 1e-6); }
});
const page = { zoom: 1, labels: [], toPage: (x, y, z = 0) => ({ x: (x - y) * 32, y: (x + y) * 16 - z }), toWorld: (x, y) => ({ x: x / 64 + y / 32, y: y / 32 - x / 64 }) }, stick = () => ({ l: { x: 0, y: 0, m: 0 }, r: { x: 0, y: 0, m: 0 }, hit: new Array(20).fill(false), held: new Array(20).fill(false) });
test('a heap can be picked up one after another: what does not fit, or what you threw down, comes last', () => {
  const { G, L, p } = hall(); while (findSpot(G.hero.inv, makeChip('VEX'))) autoPlace(G.hero.inv, makeChip('VEX')); const big = thing('pick'), chip = G.hero.inv.items[0].it, c = new Controls({}, page), lay = (it, dx) => { const g = { kind: 'item', it, x: p.x + dx, y: p.y, t: 1, uidG: ++G.ids.n, color: '#fff' }; L.items.push(g); return g; };
  const heavy = lay(big, 0.2), again = lay(makeChip('ORN'), 0.5); G.hero.inv.items.splice(0, 1); assert.ok(chip); assert.equal(c.near(G), again, 'the one that fits, although it is further off'); again.gone = true; L.items = [heavy]; assert.equal(c.near(G), heavy, 'and only then the one that does not'); L.items = []; const mine = lay(makeChip('KAI'), 0.1), other = lay(makeChip('RHO'), 0.7); (G.threw ||= new Set()).add(mine.it.uid); assert.equal(c.near(G), other);
});
test('a cracked wall you face, or point at, is attacked even with a monster beside you', () => {
  for (const way of ['pad', 'click', 'keys']) { const { G, L, p } = hall(5), o = { type: 'crack', x: 31.5, y: 30.5, r: 0.5, solid: true, breakable: true, seed: 0.5, i: 0, hp: 40 }; L.objs.push(o); L.block[30 * L.w + 31] = 1; p.x = 30.2; p.face = 0; p.safe = 1e9; const m = put(G, 'nipper', 29.4, 31.2); run(G, 0.1, () => still(m, 29.4, 31.2)); L.seen.fill(1); const at = page.toPage(o.x, o.y, 20), input = { device: way === 'pad' ? 'pad' : 'mouse', keys: new Set(way === 'keys' ? [' '] : []), hits: new Set(way === 'keys' ? [' '] : []), pad: stick(), mouse: { ...at, left: way === 'click', leftHit: way === 'click', right: false, shift: false }, walk: () => null, use() {} }; if (way === 'pad') input.pad.held[0] = input.pad.hit[0] = true;
    const ctl = new Controls(input, page).read(G, 1 / 30, false); if (way === 'click') { assert.equal(ctl.order.type, 'use'); assert.equal(ctl.order.target, o); } else { assert.ok(ctl.held[0], way); assert.ok(Math.hypot(ctl.aim.x - o.x, ctl.aim.y - o.y) < 0.6, `${way} ${ctl.aim.x} ${ctl.aim.y}`); } }
});
test('the fall itself hurts as much as it ever did', () => {
  const hurt = (cls) => { const { G, p } = hall(15, cls); p.safe = 0; G.S.armor = 0; const was = p.life; giveWay(G, p.x, p.y, 1.6, true); run(G, 2.2); return was - p.life; }; assert.ok(hurt(HEWER) > 0); assert.ok(hurt('marine') > 0);
});

// ---------- together ----------
const hosting = (cls = 'marine') => { const G = start(cls); G.party = new Host(G); return G; };
const join = (H, cls) => { const [a, b] = pair(), hero = start(cls).hero; H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, look(H, -1)); const reply = b.drain().find((m) => m[0] === 'welcome'); assert.ok(reply); const G = new Game(hero, stub(), (g) => new Guest(g, b, reply[1])); G.run.lifts.push(5, 9, 13); run([H, G], 0.2); return G; };
const both = (host, guest) => { const H = hosting(host), G = join(H, guest); H.enter(15); G.enter(15); run([H, G], 0.4); for (const q of [H, G]) { q.p.safe = 1e9; q.p.energy = 1e4; } clear(H); clear(G); G.p.y = 31.5; run([H, G], 0.2); return { H, G }; };
test('version 20: a Hewer looks the same to a friend, with both picks, the beats and the chain', () => {
  assert.equal(K.VERSION, 20); const { H, G } = both(HEWER, HEWER), seen = G.allies[0]; assert.equal(seen.hero.cls, HEWER); assert.equal(seen.hero.equip.weapon.base, 'pick1'); assert.equal(seen.hero.equip.offhand.base, 'pick1'); const m = put(H, 'contractor', 35, 30.5); run([H, G], 0.3, () => still(m, 35)); H.p.beats = 7; H.p.beatT = H.p.hotT = 9; H.p.hook = { m, t: 3, x: m.x, y: m.y }; run([H, G], 0.2, () => still(m, 35)); assert.equal(Math.floor(seen.p.beats), 7); assert.equal(seen.p.line, m.id); assert.ok(chains(G).some(([a, b]) => a === seen.p && b.id === m.id));
});
test('breaking stones together: whoever does it gets the experience, once, and the way opens for both', () => {
  for (const [host, guest, who] of [['marine', HEWER, 1], [HEWER, 'marine', 0], [HEWER, HEWER, 1]]) {
    const { H, G } = both(host, guest), all = [H, G]; giveWay(H, 33, 31, 1.6, true); run(all, 2.8); const mine = all[who], stones = mine.level.piles.filter(standing); assert.ok(stones.length, 'both see it'); assert.equal(stones.length, all[1 - who].level.piles.filter(standing).length); const q = stones[0]; mine.p.x = q.x - 1; mine.p.y = q.y; run(all, 0.3); assert.ok(canDig(mine, q));
    const other = all[1 - who], a = mine.hero.xp + mine.hero.level * 1e7, b = other.hero.xp + other.hero.level * 1e7; assert.ok(other.level.piles.filter(standing).every((z) => z.xp && z.by === q.by), 'and it looks the same to both'); chop(mine, q, DIGOUT.blows, [other]); const left = other.level.piles.find((z) => z.f === q.f); if (left) chop(other, left, DIGOUT.blows, [mine]); run(all, 1); const da = mine.hero.xp + mine.hero.level * 1e7 - a, db = other.hero.xp + other.hero.level * 1e7 - b;
    assert.ok(da > 0, 'paid'); assert.equal(db, 0, 'and nobody twice'); for (const g of all) assert.equal(g.level.piles.filter(standing).length, 0);
  }
});
test('a guest’s hook pulls a monster on the host’s computer, their brace holds, and opened armour is open for everybody', () => {
  const { H, G } = both('marine', HEWER), m = put(H, 'nipper', 36, 31.5); run([H, G], 0.4, () => still(m, 36, 31.5)); const mine = G.level.mons.find((q) => q.id === m.id); assert.ok(mine); m.stun = 0; for (let i = 0; i < 30; i++) { G.p.energy = 1e4; G.update(1 / 30, look(G, i < 4 ? 2 : -1, mine)); H.update(1 / 30, look(H, -1)); } run([H, G], 0.3); assert.ok(m.x - G.p.x < 2.6, `${m.x - G.p.x}`);
  const big = put(H, 'contractor', G.p.x + 1.6, G.p.y); run([H, G], 0.4, () => still(big, G.p.x + 1.6, G.p.y)); const his = G.level.mons.find((q) => q.id === big.id); G.p.beats = 10; G.p.beatT = G.p.hotT = 9; G.p.cds = {}; G.p.energy = 1e4; for (let i = 0; i < 20; i++) { still(big, G.p.x + 1.6, G.p.y); G.update(1 / 30, look(G, i < 4 ? 3 : -1, his)); H.update(1 / 30, look(H, -1)); } assert.ok(isLoose(H, big)); assert.ok(isLoose(G, his));
});

test('the skills for crowds work the same from a guest’s screen: the host moves the monsters, drops the roof and clears the stones', () => {
  const { H, G } = both('marine', HEWER), all = [H, G]; ready(G); const his = (m) => G.level.mons.find((q) => q.id === m.id), press = (slot, at, s) => { G.p.cds = {}; G.p.act = null; G.p.energy = 1e4; for (let t = 0; t < s; t += 1 / 30) { G.update(1 / 30, look(G, t < 0.1 ? slot : -1, at)); H.update(1 / 30, look(H, -1)); } }; H.p.x = 22; H.p.y = 38;
  const m = put(H, 'nipper', 32.5, 31.5); run(all, 0.4, () => still(m, 32.5, 31.5)); m.stun = 0; press(1, his(m), 0.45); assert.ok(m.life < m.maxLife); assert.ok(m.stun > 0, 'stunned on the host’s computer'); const life = m.life, y = m.y; still(m, 33, 31.6); press(2, { x: 40, y: 31.5 }, 0.8); assert.ok(m.life < life); assert.ok(Math.abs(m.y - y) > 0.3 || m.x > 33.2, 'thrown aside there as well');
  G.p.x = 28.5; G.p.y = 31.5; still(m, 33.5, 31.5); run(all, 0.4, () => still(m, 33.5, 31.5)); const before = m.life; press(3, { x: 33.5, y: 31.5 }, 0.4); assert.equal(H.level.falls.length, 1); assert.equal(G.level.falls.length, 1); let hurt = H.p.life; H.p.safe = 0; run(all, 1.4, () => still(m, 33.5, 31.5)); assert.equal(H.p.life, hurt, 'the host was not under it'); assert.ok(before - m.life > G.S.weapon.min, 'and the guest’s blow counts'); const stones = (g) => g.level.piles.filter(standing).map((q) => `${q.x},${q.y}`).sort(); assert.ok(stones(H).length); assert.deepEqual(stones(G), stones(H));
  const row = H.level.piles.filter(standing).sort((a, b) => a.x - b.x)[0], n = stones(H).length; G.p.x = row.x - 2.5; G.p.y = row.y; run(all, 0.3); press(2, { x: row.x + 4, y: row.y }, 0.8); assert.ok(stones(H).length < n, 'the host cleared what they ran through'); assert.deepEqual(stones(G), stones(H)); assert.ok(G.p.x > row.x, `${G.p.x}`);
  G.party.q.push(['bring', [20, 20]]); run(all, 0.2); assert.equal(H.level.falls.length, 0, 'too far away to be theirs'); H.p.safe = 0; hurt = H.p.life; G.p.x = 27.5; G.p.y = 36.5; H.p.x = 30.5; H.p.y = 36.5; run(all, 0.5); press(3, { x: 30.5, y: 36.5 }, 1.8); assert.ok(H.p.life < hurt, 'a friend under it is hurt as well');
});
test('nothing a Hewer does puts more into a message than a few numbers, whoever has caught whom', () => {
  for (const [host, guest] of [[HEWER, 'marine'], ['marine', HEWER]]) {
    const { H, G } = both(host, guest), me = host === HEWER ? H : G, m = put(H, 'nipper', 35, me.p.y), B = put(H, 'contractor', me.p.x - 3, me.p.y); m.friend = B; B.friend = m; /* two that know each other */ run([H, G], 0.4, () => { still(m, 35, me.p.y); still(B, me.p.x - 3, me.p.y); });
    const sent = [], wire = me.party.wire; me.party.wire = (...e) => { sent.push(JSON.stringify(e).length); return wire(...e); }; const mine = (q) => me.level.mons.find((o) => o.id === q.id);
    for (const [slot, q] of [[2, m], [2, B], [1, B], [3, B], [4, B], [11, B], [12, B], [13, B], [14, B]]) { if (slot === 11) ready(me); me.p.cds = {}; me.p.act = null; me.p.energy = 1e4; if (slot === 3) { me.p.beats = 10; me.p.beatT = me.p.hotT = 9; } for (let i = 0; i < 24; i++) { for (const g of [H, G]) g.update(1 / 30, g === me && i < 4 ? look(g, slot % 10, mine(q)) : look(g, -1)); } }
    assert.ok(sent.length > 5, `${sent.length} were sent`); assert.ok(Math.max(...sent) < 400, `${Math.max(...sent)} letters in one`); assert.ok((me === H ? G : H).fx.length < 700);
  }
});

// ---------- looks ----------
test('there is something to draw for all of it, in 3D and in 2D', () => {
  for (const n of ['pick1', 'pick3']) assert.ok(MODELS[n], n); assert.ok(GESTURES.taunt_miner); const lost = new Set(), R = new Rig((n, M) => { if (!MODELS[n]) lost.add(n); for (let i = 0; i < 12; i++) assert.ok(Number.isFinite(M[i]), n); }), ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ctx), set: (o, k, v) => { o[k] = v; return true; } });
  for (const tier of [1, 2, 3, 4]) for (const off of ['pick', 'shield', null]) for (const id of ['attack', 'twincut', 'hookline', 'breakthrough', 'brace', 'dig', 'scatter', 'shoulder', 'bringdown', 'doubleshift', null]) { const { G } = LOOKS; Object.assign(G.hero.equip, { weapon: thing('pick', {}, { base: `pick${tier}` }), offhand: off ? thing(off, {}, { base: `${off}${tier}` }) : null, chest: tier > 1 ? thing('chest', {}, { base: `chest${tier}` }) : null, helm: tier > 1 ? thing('helm', {}, { base: `helm${tier}` }) : null }); G.refresh(); G.p.beats = tier * 2; const body = {}; for (let i = 0; i < 12; i++) { G.time += 1 / 60; G.p.act = id ? { id, look: ['hookline', 'scatter', 'shoulder', 'bringdown', 'doubleshift'].includes(id) ? 'cast' : 'swing', t: i / 24, dur: 0.5, fireAt: 0.19 } : null; figure(R, G, { body }); drawHero(ctx, 0, 0, G); } } assert.deepEqual([...lost], []);
});
const LOOKS = hall();
test('a word the first time you can dig, and the button says what it does', async () => {
  const { G } = hall(), all = fallen(G); G.p.x = all[0].x - 0.95; G.p.y = all[0].y; const { HINTS } = await import('../src/ui/hints.js').then((m) => ({ HINTS: m.HINTS || m.default || m })); { const h = HINTS.find((q) => q.id === 'stones'); assert.ok(h.when(G)); for (const q of all) q.by = 1; assert.ok(!h.when(G), 'not for roof you pulled down yourself, which is worth nothing'); for (const q of all) q.by = 0; } assert.ok(JSON.stringify(HINTS, (k, v) => (typeof v === 'function' ? String(v) : v)).includes('stones')); assert.ok(Controls && Object.keys(HINTS).length);
});
/** Everything the figure is made of, by model, after it has had a second to settle. */
const parts = (G, p = {}) => { const body = {}; let out; Object.assign(G.p, { act: null, hook: null, reel: null, line: 0, moving: false, beats: 0 }, p); for (let i = 0; i < 70; i++) { G.time += 1 / 60; out = new Map(); figure(new Rig((n, M, tint, glow, gk) => out.set(n, { M: [...M], glow, gk })), G, { body }); } return out; };
test('the picks take on heat with the beats, and cold steel shows none of it', () => {
  const { G } = hall(); Object.assign(G.hero.equip, { weapon: thing('pick', {}, { base: 'pick1' }), offhand: thing('pick', {}, { base: 'pick1' }) }); G.refresh(); const at = (n) => parts(G, { beats: n, beatT: 1e9 }).get('pick1Hot'); assert.ok(!at(0), 'cold'); const [some, most] = [at(4), at(10)]; assert.ok(some && most); assert.ok(most.gk > some.gk * 1.5, `${some.gk} ${most.gk}`);
  assert.equal(HEAT.length, 4); assert.equal(heatOf(0), 0); assert.equal(heatOf(10), 3); for (let n = 1; n <= 10; n++) assert.ok(heatOf(n) >= heatOf(n - 1));
});
test('the hook hangs on the hip until it is thrown, and only a Hewer has one', () => {
  const { G } = hall(); assert.ok(parts(G).has('minHook')); assert.ok(!parts(G, { act: { id: 'hookline', look: 'cast', t: 0.2, dur: 0.5, fireAt: 0.19 } }).has('minHook')); assert.ok(!parts(G, { line: 7 }).has('minHook'), 'out on its chain, on a friend’s screen'); for (const cls of ['marine', 'psion', 'engineer']) { const o = parts(hall(15, cls).G); assert.ok(![...o.keys()].some((n) => n.startsWith('min')), cls); }
});
test('the skills have sounds of their own, friends hear them, and none of them asks for much', () => {
  for (const n of ['rock_kick', 'charge_ram', 'chain_roof', 'swing_clash', 'swing_brace', 'slam_split', 'rock_dig', 'shell_open']) {
    assert.ok(SOUNDS[n], n); assert.match(n, HEARD); let voices = 0, end = 0; const add = (d = 0, at = 0) => { voices++; end = Math.max(end, d + at); }, k = { rnd: (a, b) => (a + b) / 2, tone: (a, b, d, v, w, at) => add(d, at), noise: (a, b, d, v, w, q, at) => add(d, at), metal: (f, r, i, d, v, at) => add(d, at), growl: (a, b, d, v, r, f, at) => add(d, at), chime: () => add() }; SOUNDS[n][1](k, 1); assert.ok(voices && voices <= 6, `${n}: ${voices}`); assert.ok(end < 0.8, `${n}: ${end}`);
  }
});
test('people in town have a last page for a Hewer now and then, which nobody else is shown', () => {
  let n = 0; for (const [who, list] of Object.entries(STORY)) list.forEach((c, i) => { const seen = (cls) => hear(Object.assign(createHero('Ada', cls), { tales: { [who]: i }, quests: { foreman1: true, officer1: true, board1: true, contractor1: true, regulator1: true } }), who, 1); assert.equal(seen('marine').length, c.pages.length); const mine = seen(HEWER); assert.equal(mine.length, c.pages.length + (c.own?.miner?.length || 0)); assert.ok(mine.length <= 5); for (const p of c.own?.miner || []) { n++; assert.ok(p.length < 330 && /^“.*”$/.test(p) && !/['"]/.test(p), p); assert.deepEqual((p.match(/\{\w+\}/g) || []).filter((v) => v !== '{you}'), []); } for (const cls of Object.keys(c.own || {})) assert.ok(CLASSES[cls], cls); }); assert.equal(n, 10);
});
test('eight people have a line for a Hewer among their ordinary ones, and nobody else hears it', () => {
  const own = Object.entries(TALK).filter(([, t]) => t.own); assert.equal(own.length, 8);
  for (const [who, t] of own) { assert.deepEqual(Object.keys(t.own), ['miner']); const said = (cls) => { const h = Object.assign(createHero('Ada', cls), { told: { [who]: { n: 99, seed: 1 } } }), all = []; for (let i = 0; i < 400; i++) all.push(speak(h, who, 1)); return all.filter((x) => x === t.own.miner[0]).length; }; assert.equal(said('marine'), 0, who); const n = said(HEWER); assert.ok(n > 0 && n < 200, `${who}: ${n} of 400`); }
});

// ---------- gear of its own ----------
const OWN = ['plusone', 'earworm', 'ownrisk', 'tinopener', 'commonground'], BAND = ['band_left', 'band_right', 'band_helm', 'band_boots'], TUNES = PROTOCOLS.filter((p) => p.types.join() === 'pick');
/** Puts things on, whatever they would need for them: uniques, set pieces and Protocols by name. The numbers are then made plain, so that only the power is left to measure. */
const dressed = (G, ...ids) => {
  for (const id of ids) { let it; if (PROTOCOL[id]) { const p = PROTOCOL[id]; it = { ...rollItem({ ilvl: 1, type: 'pick', rarity: 'normal', cls: HEWER }), quality: undefined, sockets: p.chips.length, chips: [] }; for (const c of p.chips) socketChip(it, makeChip(c)); assert.equal(it.protocol, id); } else it = UNIQUE[id] ? makeUnique(id) : makeSetPiece(id); it.known = true; const s = BASES[it.base].slot; G.hero.equip[s === 'weapon' && id === 'band_right' ? 'offhand' : s] = it; }
  G.refresh(); Object.assign(G.S, { crit: 0, critMult: 1, procs: [], block: 0, dr: 0, armour: 0, guard: 0 }); G.S.weapon.min = G.S.weapon.max = 100; G.p.life = G.S.maxLife; G.p.energy = 1e4; G.p.cds = {}; return G;
};
/** put, without the second entry among those about to be born: what lands on it must count it once. */
const lone = (...a) => { const m = put(...a); a[0].level.born.length = 0; still(m); a[0].update(1 / 30, look(a[0], -1)); m.stun = 0; return m; }; /* it gets its full life the first time the floor looks at it */
const fitted = (...ids) => { const q = pit(); dressed(q.G, ...ids); return q; }, pick = (G, m, s = 0.1) => use(G, 0, m, s, () => still(m)), did = (G, m) => { const was = m.life; hurtMonster(G, m, { phys: 100 }, { src: 'player', from: G.p, x: G.p.x, y: G.p.y }); return was - m.life; };
test('picks and the Works Band fall for a Hewer and for nobody else, and every one of them says what it does', () => {
  const r = new RNG(8), mine = new Set([...OWN, ...BAND]); for (const cls of [undefined, 'marine', 'psion', 'engineer']) for (let i = 0; i < 15000; i++) { const it = rollItem({ ilvl: 34, boost: 80, r, cls }); assert.ok(!mine.has(it.unique) && !mine.has(it.piece) && BASES[it.base].type !== 'pick', `${it.unique || it.piece || it.base} for ${cls}`); }
  for (const type of ['chest', 'helm', 'boots']) for (let i = 0; i < 4000; i++) { const it = rollItem({ ilvl: 34, type, boost: 80, r }); assert.ok(!mine.has(it.unique) && !mine.has(it.piece), 'not at the shop of somebody else either'); }
  assert.equal(TUNES.length, 13); for (const id of OWN) { const it = makeUnique(id); it.known = true; const say = fmtKnack(UNIQUE[id].knack); assert.ok(say.length > 12 && !/undefined|NaN/.test(say)); assert.ok(itemLines(it).some((l) => l.t === say), id); }
});
test('Plus One brings a second one along, and only one', () => {
  const go = (...ids) => { const { G, p } = fitted(...ids); G.hero.slots[1] = 'hookline'; G.refresh(); const all = [30.5, 31.3, 29.7].map((y) => lone(G, 'nipper', 35.5, y, { speed: 0 })); use(G, 1, all[0], 0.3); run(G, 0.5); return all.filter((m) => Math.hypot(m.x - p.x, m.y - p.y) < 2.4).length; }; assert.equal(go(), 1); assert.equal(go('plusone'), 2);
});
test('Earworm: the last four beats stay with you, on to the next floor as well, and never more than four', () => {
  const { G, p } = fitted('earworm'); p.beats = 10; p.beatT = p.hotT = 1; run(G, 9); assert.equal(beatsOf(p), 4); p.beats = 2; run(G, 6); assert.equal(beatsOf(p), 2, 'it adds none'); p.beats = 10; p.beatT = p.hotT = 1; run(G, 9); G.enter(16); run(G, 0.2); assert.equal(beatsOf(p), 4); const b = fitted('plusone'); b.p.beats = 10; b.p.beatT = b.p.hotT = 1; run(b.G, 9); assert.equal(beatsOf(b.p), 0, 'nobody else keeps any');
});
test('At Your Own Risk: your own roof does you no harm and leaves you harder to hurt for a while. Any other roof is still a roof', () => {
  const fall = (id, own) => { const { G, p } = fitted(id), m = lone(G, 'hewer', 34); run(G, 0.1, () => still(m, 34)); const bare = blow(G, m); p.life = G.S.maxLife; p.safe = 0; if (own) use(G, 3, { x: p.x, y: p.y }, 0.3, () => still(m, 34)); else giveWay(G, p.x, p.y, 1.6); const was = p.life; run(G, (own ? BRING.warn : ROOF.warn) + 0.3, () => { still(m, 34); p.x = p.y = 30.5; }); const lost = was - p.life; p.beats = 0; p.spent = null; return { lost, after: blow(G, m) / bare, G, p, m, bare }; };
  const a = fall('ownrisk', true); assert.ok(a.lost <= 0, `${a.lost}`); assert.ok(Math.abs(a.after - 0.7) < 0.03, `${a.after}`); run(a.G, K9.ownrisk.t, () => still(a.m, 34)); a.p.beats = 0; assert.ok(Math.abs(blow(a.G, a.m) / a.bare - 1) < 0.03, 'and then not'); assert.ok(fall('ownrisk', false).lost > 0); assert.ok(fall('plusone', true).lost > 0);
});
test('Tin Opener opens the armour of whatever the roof lands on, and Not Load-Bearing gives the next one sooner', () => {
  const drop = (id, ...who) => { const { G, p } = fitted(id), all = who.map(([key, x, y]) => lone(G, key, x, y, { speed: 0 })); use(G, 3, { x: 34.5, y: 30.5 }, 0.3, () => all.forEach((m) => still(m))); run(G, BRING.warn - 0.1, () => all.forEach((m) => still(m))); let open = 0; run(G, 0.4, () => { all.forEach((m) => still(m)); open = Math.max(open, all.filter((m) => isLoose(G, m)).length); }); return { open, cd: p.cds.bringdown }; };
  const boss = ['contractor', 34.5, 30.5], small = [['nipper', 34.2, 30.2], ['nipper', 34.8, 30.8]]; assert.equal(drop('tinopener', boss).open, 1); assert.equal(drop('plusone', boss).open, 0); const none = drop('loadbearing').cd; for (const [who, n] of [[small, 2], [[boss], 3], [[boss, ...small], 4]]) assert.ok(Math.abs(none - drop('loadbearing', ...who).cd - n) < 0.1, `${n}`);
});
test('Common Ground: with all ten beats a swing runs on along the ground, and what it hits there adds no beats', () => {
  const go = (beats, id = 'commonground') => { const { G, p } = fitted(id), m = lone(G, 'nipper', 31.6), far = lone(G, 'nipper', 34, 30.5, { speed: 0 }), off = lone(G, 'nipper', 34, 34, { speed: 0 }); p.beats = beats; p.beatT = p.hotT = 9; let n = 0, was = m.life; for (let i = 0; i < 20 && !n; i++) { still(m, 31.6); G.update(1 / 30, look(G, 0, m)); if (m.life < was) n++; } run(G, 0.4, () => still(m, 31.6)); assert.equal(off.life, off.maxLife); return { far: far.maxLife - far.life, near: m.maxLife - m.life, beats: beatsOf(p) }; };
  const a = go(10); assert.ok(a.far > 0 && a.far < a.near, `${a.far} of ${a.near}`); assert.equal(a.beats, 10); const b = go(5); assert.equal(b.far, 0); assert.equal(b.beats, 6, 'one for the swing'); assert.equal(go(10, 'plusone').far, 0);
  const { G, L, p } = fitted('commonground'), m = lone(G, 'nipper', 31.6), o = { type: 'locker', x: 34.5, y: 30.5, r: 0.5, solid: true, seed: 0.5, i: 0 }; L.objs.push(o); for (let t = 0; t < 4; t += 1 / 30) { p.beats = 10; p.beatT = p.hotT = 9; still(m, 31.6); G.update(1 / 30, look(G, 0, m)); } assert.equal(o.type, 'locker', 'it leaves props and barrels alone, or the roof would never stay up');
});
test('the Works Band: both drumsticks count, and only all four pieces give the crowd skills back with every swing', () => {
  const go = (...ids) => { const { G, p } = fitted(...ids), m = lone(G, 'nipper', 31.6), was = m.life; p.cds = { scatter: 20, shoulder: 20, bringdown: 20, doubleshift: 20 }; let t = 0; while (m.life === was && t < 2) { still(m, 31.6); G.update(1 / 30, look(G, 0, m)); t += 1 / 30; } return { G, sooner: ['scatter', 'shoulder', 'bringdown'].map((k) => p.cds.doubleshift - p.cds[k]) }; };
  const all = go(...BAND); assert.equal(setPieces(all.G.hero, 'worksband').length, 4); assert.ok(holdsTwo(all.G.hero)); for (const v of all.sooner) assert.ok(Math.abs(v - 0.3) < 0.01, `${v}`); for (const v of go(...BAND.slice(0, 3)).sooner) assert.ok(Math.abs(v) < 0.01, `${v}`);
});
test('the Protocols for picks: a quick start, an answer, sharper stones, a few beats back and a loud finish', () => {
  { const { G, p } = fitted('testing'), m = lone(G, 'nipper', 31.6), at = []; for (let i = 0, was = m.life; at.length < 2 && i < 90; i++) { still(m, 31.6); G.update(1 / 30, look(G, 0, m)); if (m.life < was) { was = m.life; at.push(beatsOf(p)); } } assert.deepEqual(at, [3, 4]); }
  { const { G, p } = fitted('callanswer'), m = lone(G, 'hewer', 31.7), bare = did(G, m); G.hero.slots[1] = 'brace'; const S = G.S; use(G, 1, m, 0.07, () => still(m, 31.7)); m.stun = 0; assert.equal(blow(G, m), 0); assert.equal(G.S, S); assert.ok(Math.abs(did(G, m) / bare - 1.25) < 0.02, `${did(G, m) / bare}`); run(G, K9.answer.t + 0.1, () => still(m, 31.7)); assert.ok(Math.abs(did(G, m) / bare - 1) < 0.02); assert.ok(p); }
  { const go = (id, n) => { const { G, p } = fitted(id), m = lone(G, 'nipper', 32, 30.5, { speed: 0 }); p.beats = n; p.beatT = p.hotT = 9; use(G, 1, m, 0.3); return m.maxLife - m.life; }; const hot = 1 + RHYTHM.hotter * 4, k = go('chippings', 10) / go('chippings', 0) / hot; assert.ok(k > 1.33 && k < 1.55, `${k}`); /* half as much again, less what its poison does by itself */ assert.ok(Math.abs(go('plusone', 10) / go('plusone', 0) - hot) < 0.03); }
  { const { G, p } = fitted('secondverse'), m = lone(G, 'nipper', 31.6); G.hero.slots[1] = 'breakthrough'; for (const [n, left] of [[10, 7], [2, 2]]) { p.beats = n; p.beatT = p.hotT = 9; p.cds = {}; p.act = null; use(G, 1, m, 0.5, () => still(m, 31.6)); assert.equal(beatsOf(p), left); } }
  { const { G, p } = fitted('crescendo'), m = lone(G, 'nipper', 31.6), at = (n) => { p.beats = n; p.beatT = p.hotT = 9; return did(G, m); }, bare = at(0); for (const [n, k] of [[5, 1], [6, 1.04], [10, 1.2]]) assert.ok(Math.abs(at(n) / bare - k) < 0.01, `${n}: ${at(n) / bare}`); }
});
test('none of it does anything in a duel, or for anybody but a Hewer', () => {
  const { G } = fitted('tinopener'); assert.equal(perk(G, 'tinopener'), 1); G.level.arena = true; assert.equal(perk(G, 'tinopener'), 0); G.level.arena = false; const M = hall(15, 'marine').G; M.S.knack = { carry: 4, crack: 60 }; assert.equal(perk(M, 'carry'), 0); M.p.beats = 10; M.p.beatT = M.p.hotT = 1; run(M, 0.2); assert.equal(perk(M, 'crack'), 0);
});
test('a Hewer in all of it is a sound character, and it goes from hand to hand between players', () => {
  const h = createHero('T', HEWER), all = [...OWN.map((id) => makeUnique(id)), ...BAND.map((id) => makeSetPiece(id)), ...TUNES.map((p) => { const G = pit().G; dressed(G, p.id); return G.hero.equip.weapon; })]; for (const it of all) { it.known = true; const back = K.cleanItem(JSON.parse(JSON.stringify(it))), whole = JSON.parse(JSON.stringify(it)); assert.ok(back); assert.deepEqual(JSON.parse(JSON.stringify({ ...back, uid: 0 })), { ...whole, uid: 0 }, it.unique || it.piece || it.protocol); }
  h.equip.weapon = all[0]; h.equip.offhand = all[1]; h.equip.chest = all[2]; assert.ok(sound(JSON.parse(JSON.stringify(h)))); const old = createHero('T', HEWER); assert.ok(sound(JSON.parse(JSON.stringify(old))), 'and one from before is as sound as it was');
});
test('the roof things work from a guest’s screen too: nothing happens to them, and the armour is open for everybody', () => {
  const { H, G } = both('marine', HEWER); ready(G); dressed(G, 'tinopener', 'ownrisk'); H.p.x = 22; H.p.y = 38; G.p.safe = 0; const m = put(H, 'contractor', 31.9, 31.5), hold = () => { still(m, 31.9, 31.5); G.p.x = 30.5; G.p.y = 31.5; }; run([H, G], 0.4, hold); G.p.safe = 0; const his = G.level.mons.find((q) => q.id === m.id); assert.ok(his); let open = 0, low = G.p.life;
  for (let t = 0; t < BRING.warn + 0.8; t += 1 / 30) { hold(); G.update(1 / 30, look(G, t < 0.2 ? 3 : -1, { x: 31, y: 31.5 })); H.update(1 / 30, look(H, -1)); low = Math.min(low, G.p.life); if (isLoose(H, m) && isLoose(G, his)) open++; } assert.ok(open > 0, 'open on both'); assert.ok(low >= G.S.maxLife * 0.999, `${low} of ${G.S.maxLife}`); assert.ok(m.life < m.maxLife, 'and it hurt'); assert.ok(G.p.dust > 0);
});
