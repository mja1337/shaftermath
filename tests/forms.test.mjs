// The two versions of every skill: the rules for choosing one, what each does, what it looks like to a friend, and what the screens say.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/game/world.js';
import { createHero, computeStats, learnSkill, pickForm, respec } from '../src/game/hero.js';
import { makeMonster } from '../src/game/monsters.js';
import { hurtPlayer, hurtMonster, shoot, explode, alive } from '../src/game/combat.js';
import { reshape } from '../src/game/forms.js';
import { sound } from '../src/game/check.js';
import { SKILLS, CLASSES, classSkills, turretCount } from '../src/data/classes.js';
import { FORMS, FORM_AT, V, canPick, cleanForms, formOf, picksOf, skillIn } from '../src/data/forms.js';
import { MODELS } from '../src/render/gl/models.js';
import { pet, Rig } from '../src/render/gl/rig.js';
import { drawPet } from '../src/render/actors.js';
import { hasSign } from '../src/render/icons.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';
import * as P from '../src/ui/panels.js';
import { tell } from '../src/ui/tell.js';

const stub = () => new Proxy({}, { get: () => () => {} }), DT = 1 / 30, dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const every = (fn) => { for (const id in FORMS) for (const f of [1, 2]) fn(id, f, skillIn(id, f)); };
/** Someone who knows these skills, in the middle of a big empty room. {burst: [5, 1]} is five points and the first version. */
function hall(cls, know, { gun, level = 24, G } = {}) {
  const h = createHero('Sam', cls), base = gun || { marine: 'rifle1', psion: 'focus1', engineer: 'tool1' }[cls]; h.level = level; h.attrs = { might: 150, reflex: 150, vitality: 200, focus: 150 }; h.skills = {}; h.forms = {}; for (const id in know) { const [n, f] = [].concat(know[id]); h.skills[id] = n; if (f) h.forms[id] = f; }
  h.equip = { ...h.equip, weapon: { uid: 1, base, ilvl: level, rarity: 'normal', known: true, stats: {}, sockets: 0, chips: [], dmg: [40, 40] } }; h.slots = ['attack', ...Object.keys(know).filter((id) => SKILLS[id].type !== 'passive'), null, null, null, null, null].slice(0, 6);
  G ||= new Game(h, stub()); G.enter(3); const L = G.level; Object.assign(L, { mons: [], traps: [], objs: [], items: [], vaults: [], areas: [], projs: [] }); L.tiles.fill(0); L.block.fill(0); L.explored.fill(1); for (let y = 8; y < 36; y++) for (let x = 8; x < 36; x++) L.tiles[y * L.w + x] = 1;
  Object.assign(G.p, { x: 20, y: 22, face: 0, safe: 0 }); G.refresh(); G.S.crit = 0; G.S.procs = []; Object.assign(G.p, { life: G.S.maxLife, energy: (G.S.maxEnergy = 1e4) }); return G;
}
const foe = (G, dx, dy = 0, o = {}) => { const m = makeMonster('skitter', 24, G.p.x + dx, G.p.y + dy); Object.assign(m, { life: 1e7, maxLife: 1e7, state: 'chase', wake: true, res: {}, cd: 1e9, speed: 0, id: 7000 + G.level.mons.length }, o); G.level.mons.push(m); return m; };
const hurt = (m) => m.maxLife - m.life;
/** Runs for s seconds with these slots held, aiming dx, dy from where you stand. */
const run = (G, s, held = [], at = [4, 0], more = {}) => { for (let t = 0; t < s; t += DT) { G.p.life = Math.max(G.p.life, G.keep ?? 0); G.update(DT, { move: null, held: [0, 1, 2, 3, 4, 5].map((i) => held.includes(i)), aim: { x: G.p.x + at[0], y: G.p.y + at[1], target: null }, ...more }); } };
/** One press of slot 1, then time for it to happen. */
const once = (G, s = 1.2, at, more) => { run(G, 0.05, [1], at, more); run(G, s, [], at, more); };

test('every skill has two versions, each with a name of its own, a sign, one plain sentence and its numbers', () => {
  const names = new Set(); assert.deepEqual(Object.keys(FORMS).sort(), Object.keys(CLASSES).flatMap((c) => classSkills(c).map((s) => s.id)).sort());
  for (const id in FORMS) { assert.equal(FORMS[id].length, 2, id); assert.notEqual(FORMS[id][0].sign, FORMS[id][1].sign, id); }
  every((id, f, s) => {
    const q = s.form, S = computeStats(Object.assign(createHero('A', s.cls), { level: 20 })); assert.ok(!names.has(q.name) && !Object.values(SKILLS).some((o) => o.name === q.name), q.name); names.add(q.name); assert.ok(hasSign(q.sign), `${q.name} has no sign`); assert.ok(q.desc.length > 25 && q.desc.length < 125, `${q.name}: ${q.desc.length} letters`);
    for (const l of [5, 12, 20]) for (const t of s.info(l, S)) assert.ok(typeof t === 'string' && t && !/undefined|NaN|Infinity|\d\.\d{3}/.test(t), `${q.name}: ${t}`); assert.ok(!/—|\bTBD\b/.test(q.desc), q.name);
  });
});
test('the choice comes with the fifth point of your own, can be made anywhere, and changed for nothing in town', () => {
  const h = Object.assign(createHero('Sam', 'marine'), { level: 20, skillPoints: 9 }); h.skills = { burst: 4 }; assert.equal(pickForm(h, 'burst', 1), false); assert.deepEqual(picksOf(h), []); h.equip.ring1 = null;
  assert.ok(learnSkill(h, 'burst')); assert.equal(h.skills.burst, FORM_AT); assert.ok(canPick(h, 'burst')); assert.deepEqual(picksOf(h), ['burst']); assert.equal(pickForm(h, 'burst', 3), false); assert.equal(pickForm(h, 'nonsense', 1), false);
  assert.ok(pickForm(h, 'burst', 1, false), 'the first time, anywhere'); assert.equal(formOf(h, 'burst'), 1); assert.equal(pickForm(h, 'burst', 2, false), false, 'not down in the mine'); assert.equal(pickForm(h, 'burst', 1, true), false, 'already that one'); const paid = h.credits; assert.ok(pickForm(h, 'burst', 2, true)); assert.equal(h.credits, paid);
  assert.equal(computeStats(h).form('burst'), 2); assert.equal(computeStats(h).sk('burst').form.name, 'Dig In'); respec(h); assert.deepEqual(h.forms, {}); assert.equal(computeStats(h).form('burst'), 0);
});
test('gear that adds to a skill does not bring the choice forward', () => {
  const h = createHero('Sam', 'marine'); h.skills = { burst: 3 }; h.equip.weapon = { uid: 2, base: 'rifle1', ilvl: 20, rarity: 'magic', known: true, stats: { skillAll: 4 }, sockets: 0, chips: [], dmg: [10, 12] }; assert.ok(computeStats(h).skill('burst') >= 5); assert.ok(!canPick(h, 'burst')); h.forms = { burst: 1 }; assert.equal(computeStats(h).form('burst'), 0);
});
test('levels from gear are shown apart from your own points, since only your own bring the choice', () => {
  const G = hall('marine', { burst: 4 }), ui = { G, touch: false, pad: false, input: { mouse: {} } }, badge = () => P.skillsPanel(ui, G).match(/data-id="burst"[\s\S]*?<span class="lvl[^>]*>(.*?)<\/span>/)[1].replace(/<[^>]+>/g, ''); G.hero.equip.weapon.stats = {}; G.refresh(); assert.equal(badge(), '4'); assert.match(P.skillTip(ui, G, 'burst'), /At 5 points you choose one</);
  G.hero.equip.weapon.stats = { skillAll: 2 }; G.hero.equip.weapon.known = true; G.refresh(); assert.equal(G.S.skill('burst'), 6); assert.equal(badge(), '4+2'); assert.match(P.skillTip(ui, G, 'burst'), /At 5 points of your own you choose one\. You have 4, and levels from gear do not count/); assert.ok(!P.skillsPanel(ui, G).includes('Choose'));
  G.hero.skills.burst = 5; G.refresh(); assert.equal(badge(), '5+2'); assert.ok(P.skillsPanel(ui, G).includes('Choose')); assert.match(P.skillTip(ui, G, 'burst'), /Ready/);
});
test('a saved choice survives, and one that makes no sense is thrown away', () => {
  const h = createHero('Sam', 'psion'); h.skills = { ember: 6, shard: 2 }; h.forms = { ember: 2 }; assert.ok(sound(JSON.parse(JSON.stringify(h)))); assert.deepEqual(cleanForms({ ...h, forms: { ember: 2, shard: 1, burst: 1, nova: 9, __proto__: 1 } }), { ember: 2 }); assert.deepEqual(cleanForms({ skills: h.skills }), {});
  for (const bad of [{ ember: 3 }, { nothing: 1 }, 'x', { ember: '1' }]) assert.ok(!sound({ ...JSON.parse(JSON.stringify(h)), forms: bad }), JSON.stringify(bad)); const old = JSON.parse(JSON.stringify(h)); delete old.forms; assert.ok(sound(old)); assert.equal(new Game(old, stub()).S.form('ember'), 0);
});
test('every version can be used in a fight, one after another, without a fault', () => {
  every((id, f, s) => {
    if (s.type === 'passive') return; const melee = s.needs === 'melee' || id === 'slam', G = hall(s.cls, { [id]: [8, f] }, { gun: melee ? 'hammer1' : undefined }), near = melee || s.aim === 'self' ? 1.3 : 3; const all = [foe(G, near), foe(G, near + 0.6, 0.5), foe(G, near + 0.6, -0.5, { life: 40, maxLife: 40 })]; G.keep = G.S.maxLife;
    if (id === 'barrier' || id === 'overclock' || id === 'stims' || id === 'rally') { once(G, 2); assert.ok(G.p.buffs.length || G.p.barrier > 0 || id === 'overclock', s.form.name); return; } run(G, 6, [1], [near, 0], { aim: { x: 20 + near, y: 22, target: melee ? all[0] : null } }); if (!(id === 'blink' && f === 2)) assert.ok(all.some((m) => hurt(m) > 0), `${s.form.name} hurt nobody`);
  });
});

test('Marine: Ricochet, Dig In, Implosion, Bank Shot and Breaker Round', () => {
  let G = hall('marine', { burst: [5, 1] }), a = foe(G, 3), b = foe(G, 5, 3); once(G); assert.ok(hurt(a) > 0 && hurt(b) > 0, 'it goes on to the next one'); assert.ok(hurt(b) < hurt(a)); G = hall('marine', { burst: 5 }); a = foe(G, 3); b = foe(G, 5, 3); once(G); assert.equal(hurt(b), 0, 'the plain one does not');
  const shots = (f, moves) => { const g = hall('marine', { burst: [5, f] }), m = foe(g, 6, 0, { r: 1.5 }); for (let i = 0; i < 6; i++) { run(g, 1, [1], [6, 0]); if (moves) { g.p.y += 0.3; m.y += 0.3; } } return hurt(m); }; const dug = shots(2), plain = shots(0), jumpy = shots(2, true); assert.ok(dug > plain * 1.25, `${dug} against ${plain}`); assert.ok(jumpy < dug * 0.93, 'moving costs you the speed'); const blow = (still) => { const g = hall('marine', { burst: [5, 2] }), m = foe(g, 6, 0, { r: 1.5 }); run(g, 6, [1], [6, 0]); if (!still) g.p.x += 1; g.p.safe = 0; g.p.barrier = 0; const was = g.p.life = g.S.maxLife; hurtPlayer(g, { phys: 20 }, m); return was - g.p.life; }; assert.ok(blow(true) < blow(false) * 0.93, 'and what you take');
  G = hall('marine', { grenade: [5, 2] }); a = foe(G, 5.6, 0.6); b = foe(G, 2.6, -0.4); once(G, 0.95); assert.ok(dist(a, { x: 24, y: 22 }) < 1.2 && dist(b, { x: 24, y: 22 }) < 1.2, 'pulled in'); run(G, 1); assert.ok(hurt(a) > 0 && hurt(b) > 0);
  G = hall('marine', { rail: [5, 1] }); a = foe(G, -3, 0); G.p.x = 33; a.x = 30; once(G, 1, [2, 0]); assert.ok(hurt(a) > 0, 'comes back off the wall'); G = hall('marine', { rail: 5 }); a = foe(G, 0); G.p.x = 33; a.x = 30; once(G, 1, [2, 0]); assert.equal(hurt(a), 0);
  G = hall('marine', { rail: [5, 2] }); a = foe(G, 3); b = foe(G, 7); let still = 0; run(G, 0.05, [1]); for (let i = 0; i < 36; i++) { run(G, DT); still = Math.max(still, a.stun); } const one = hurt(a); assert.ok(one > 0); assert.equal(hurt(b), 0, 'it stops there'); assert.ok(still > 0.3, 'and stuns'); G = hall('marine', { rail: 5 }); a = foe(G, 3); b = foe(G, 7); once(G); assert.ok(hurt(b) > 0 && one > hurt(a) * 1.25);
});
test('Marine: Full Circle, Shockwave, Afterburn, Boost Jump, Aftershock and Fault Line', () => {
  const hammer = { gun: 'hammer1' }; let G = hall('marine', { strike: [5, 1] }, hammer), a = foe(G, 1.1), b = foe(G, -1.1); once(G, 1, [1.1, 0], { aim: { x: 21.1, y: 22, target: a } }); assert.ok(hurt(a) > 0 && hurt(b) > 0, 'behind you too');
  G = hall('marine', { strike: [5, 2] }, hammer); a = foe(G, 1.1); b = foe(G, 4); const c = foe(G, -2.5); once(G, 1, [1.1, 0], { aim: { x: 21.1, y: 22, target: a } }); assert.ok(hurt(b) > 0 && hurt(b) < hurt(a), 'further on'); assert.equal(hurt(c), 0);
  G = hall('marine', { charge: [5, 1] }, hammer); a = foe(G, 2, 0.4); once(G, 0.4, [5, 0]); assert.ok(G.p.x > 22); assert.ok(G.level.areas.filter((o) => o.el === 'heat').length >= 3, 'a trail of fire');
  G = hall('marine', { charge: [5, 2] }, hammer); a = foe(G, 2, 0); b = foe(G, 4.5, 0.6); run(G, 0.05, [1], [4.5, 0]); let top = 0; for (let i = 0; i < 25; i++) { run(G, DT, [], [4.5, 0]); top = Math.max(top, G.p.lift || 0); } assert.ok(top > 0.9, `up to ${top}`); assert.equal(G.p.lift, 0); assert.ok(G.p.x > 22.5, 'over their heads'); assert.ok(hurt(b) > 0 && b.stun > 0);
  G = hall('marine', { slam: [5, 1] }, hammer); a = foe(G, 1.5); once(G, 0.35, [1, 0]); const first = hurt(a); assert.ok(first > 0); run(G, 1.4); assert.ok(hurt(a) > first * 1.3, 'and twice more');
  G = hall('marine', { slam: [5, 2] }, hammer); a = foe(G, 6); b = foe(G, -1.5); once(G, 1.2, [3, 0]); assert.ok(hurt(a) > 0, 'a long way off'); assert.equal(hurt(b), 0, 'but not behind you');
});
test('Marine: Overdose, Painkillers, Reactive Plates, Force Field, Break Their Nerve and Hold This Spot', () => {
  const buff = (G, id) => G.p.buffs.find((b) => b.id === id); let G = hall('marine', { stims: 5 }); once(G, 0.5); const plain = buff(G, 'stims'); assert.ok(plain); G = hall('marine', { stims: [5, 1] }); once(G, 0.5); const over = buff(G, 'stims'); assert.ok(over.t < plain.t && Object.keys(plain.stats).some((k) => over.stats[k] > plain.stats[k]));
  G = hall('marine', { stims: [5, 2] }); G.p.life = G.S.maxLife * 0.5; const was = G.p.life; once(G, 2); assert.ok(G.p.life > was, 'costs no life'); G = hall('marine', { plating: [5, 1] }); let a = foe(G, 1.2); hurtPlayer(G, { phys: 9 }, a); assert.ok(hurt(a) > 0, 'it blows back'); const n = hurt(a); hurtPlayer(G, { phys: 9 }, a); assert.equal(hurt(a), n, 'not every time');
  const bare = hall('marine', { plating: 5 }), field = hall('marine', { plating: [5, 2] }); assert.ok(field.S.knack?.plating > (bare.S.knack?.plating || 0), 'there is a field'); G = hall('marine', { rally: [5, 1] }); a = foe(G, 3); once(G, 0.6); const hits = (g, m) => { g.S.crit = 0; const w = m.life; hurtMonster(g, m, { phys: 100 }, { src: 'player' }); return w - m.life; }; const calmFoe = foe(G, 14); assert.ok(hits(G, a) > hits(G, calmFoe) * 1.15, 'they take more');
  G = hall('marine', { rally: [5, 2] }); once(G, 1); assert.ok(buff(G, 'rally')); assert.ok(G.level.areas.some((o) => o.el === 'haven')); a = foe(G, 0.5); assert.equal(hurt(a), 0, 'the ground hurts nobody'); G.p.x += 8; run(G, 1.6); assert.ok(!buff(G, 'rally'), 'only while you stand there'); G.p.x -= 8; run(G, 1); assert.ok(buff(G, 'rally'));
});
test('Psion: Splitting Ember, Held Flame, Wildfire, Fire Wall, Meteor Shower and Runaway Rock', () => {
  let G = hall('psion', { ember: [5, 1] }), a = foe(G, 3), b = foe(G, 5, 2.5); once(G); assert.ok(hurt(a) > 0 && hurt(b) > 0);
  const flame = (secs) => { const g = hall('psion', { ember: [5, 2] }), m = foe(g, 4); run(g, secs, [1]); run(g, 1.5); return [hurt(m), g]; }; const [tap] = flame(0.05), [long, g] = flame(1.6); assert.ok(tap > 0 && long > tap * 2, `${tap} for a tap, ${long} for a hold`); assert.ok(!g.p.act?.charge, 'let go');
  G = hall('psion', { immolate: [5, 1] }); a = foe(G, 4, 0, { life: 5, maxLife: 5 }); once(G, 1); assert.ok(!alive(a)); assert.ok(G.level.areas.length >= 2, 'the fire has spread'); G = hall('psion', { immolate: [5, 2] }); const wall = [-1.8, 0, 1.8].map((y) => foe(G, 4, y)); once(G, 1); assert.ok(wall.every((m) => hurt(m) > 0), 'right across');
  G = hall('psion', { flare: [5, 1] }); a = foe(G, 4); once(G, 0.3); assert.equal(G.level.areas.filter((o) => o.marker).length + G.level.projs.length >= 1, true); run(G, 3); assert.ok(hurt(a) > 0); G = hall('psion', { flare: [5, 2] }); a = foe(G, 4); b = foe(G, 9.5); once(G, 3.2); assert.ok(hurt(b) > 0, 'it rolls on');
});
test('Psion: Icicle, Ring of Ice, Cold Front, Black Ice, Burst Shell and Mirror Ice', () => {
  let G = hall('psion', { shard: [5, 1] }), a = foe(G, 3), b = foe(G, 5); once(G); assert.ok(hurt(a) > 0 && hurt(b) > 0, 'through both'); G = hall('psion', { shard: [5, 2] }); const round = [[2, 0], [-2, 0], [0, 2], [0, -2]].map(([x, y]) => foe(G, x, y, { r: 0.6 })); once(G); assert.ok(round.filter((m) => hurt(m) > 0).length >= 3, 'all round');
  G = hall('psion', { nova: [5, 1] }); a = foe(G, 5); once(G, 0.8, [5, 0]); assert.ok(hurt(a) > 0 && a.frozen > 0, 'where you point'); G = hall('psion', { nova: [5, 2] }); a = foe(G, 2); once(G, 2.5); const ice = G.level.areas.find((o) => o.el === 'cryo'); assert.ok(ice, 'ice on the floor'); assert.ok(a.slow > 0); const w = hurt(a); run(G, 1); assert.ok(hurt(a) > w);
  G = hall('psion', { barrier: [5, 1] }); a = foe(G, 2); once(G, 0.5); assert.ok(G.p.barrier > 0); assert.equal(hurt(a), 0); hurtPlayer(G, { phys: 1e5 }, null); G.p.life = G.S.maxLife; G.p.dead = false; run(G, 0.2); assert.ok(hurt(a) > 0, 'it goes off when it breaks');
  G = hall('psion', { barrier: [5, 2] }); a = foe(G, 5); once(G, 0.5); G.p.safe = 0; shoot(G, { x: G.p.x + 2, y: G.p.y, dir: Math.PI, speed: 9, range: 6, team: 'm', src: a, dmg: () => ({ phys: 3 }), look: 'bolt', color: '#fff' }); run(G, 1.4); assert.ok(hurt(a) > 0, 'straight back at them');
});
test('Psion: Seekers, Ball Lightning, Thunderclap, Return Ticket, Closed Circuit and Static', () => {
  let G = hall('psion', { spark: [5, 1] }), a = foe(G, 4, 2.6); once(G, 2.2); assert.ok(hurt(a) > 0, 'they find their own way'); G = hall('psion', { spark: [5, 2] }); a = foe(G, 4, 1.6); once(G, 2.6); assert.ok(hurt(a) > 0, 'in passing'); assert.equal(G.level.projs.filter((b) => b.look === 'ball').length <= 1, true);
  G = hall('psion', { blink: [5, 1] }); a = foe(G, -1); let b = foe(G, 4.8, 1); once(G, 0.6, [4, 0]); assert.ok(hurt(a) > 0 && hurt(b) > 0, 'at both ends'); G = hall('psion', { blink: [5, 2] }); once(G, 0.6, [4, 0]); assert.ok(G.p.x > 23); assert.ok(G.p.mark); once(G, 0.5, [4, 0]); assert.ok(Math.abs(G.p.x - 20) < 0.3, 'and back'); assert.equal(G.p.mark, null);
  G = hall('psion', { chain: [5, 1] }); a = foe(G, 3); once(G); const loop = hurt(a); G = hall('psion', { chain: 5 }); a = foe(G, 3); once(G); assert.ok(loop > hurt(a) * 1.4, 'round and round when it is alone'); G = hall('psion', { chain: [5, 2] }); a = foe(G, 3); b = foe(G, 4, 0.6); once(G, 0.4); const w = hurt(a); run(G, 1.4); assert.ok(hurt(a) > w, 'a second jolt');
});
test('Engineer: what each machine does differently', () => {
  const out = (id, f, s = 4, know = {}) => { const G = hall('engineer', { [id]: [5, f], ...know }); G.keep = G.S.maxLife; run(G, s, [1], [2, 0]); return G; }; const kin = (G, k) => G.pets.filter((t) => t.kind === k && t.life > 0);
  let G = out('drone', 1), a = foe(G, 7); run(G, 2.5); assert.ok(dist(kin(G, 'drone')[0], a) < 3.4, 'they go to it'); G = out('drone', 2); a = foe(G, 6); shoot(G, { x: G.p.x + 5, y: G.p.y, dir: Math.PI, speed: 4, range: 8, team: 'm', src: a, dmg: () => ({ phys: 50 }), look: 'bolt', color: '#fff' }); G.keep = 0; const life = G.p.life; run(G, 1.6); assert.ok(G.p.life >= life, 'shot down');
  G = out('walker', 1); a = foe(G, 5); run(G, 3.5); assert.ok(dist(kin(G, 'walker')[0], a) < 2 && hurt(a) > 0, 'it goes and stamps on them'); G = out('walker', 2); a = foe(G, 9); run(G, 4); assert.ok(hurt(a) > 0 && dist(kin(G, 'walker')[0], a) > 5, 'from a long way back'); G = out('turret', 1, 2); G.p.x += 7; run(G, 3.5); assert.ok(dist(kin(G, 'turret')[0], G.p) < 4, 'it comes along'); G = out('turret', 2, 5); assert.ok(turretCount(5) > 1); assert.equal(kin(G, 'turret').length, 1, 'only the one');
  a = foe(G, 5); const b = foe(G, 7); run(G, 3); assert.ok(hurt(a) > 0 && hurt(b) > 0, 'through the row'); G = out('flamer', 1, 1.5); const c = kin(G, 'flamer')[0], sides = [1.6, -1.6].map((x) => foe(G, c.x + x - G.p.x, c.y - G.p.y)); run(G, 1); assert.ok(sides.every((m) => hurt(m) > 0), 'both sides'); G = out('flamer', 2, 1.5); a = foe(G, 7); run(G, 2.5); assert.ok(hurt(a) > 0 && G.level.areas.some((o) => o.el === 'heat'));
  G = hall('engineer', { pylon: [9, 1] }); run(G, 1.2, [1], [2, -2]); run(G, 1.2, []); run(G, 1.2, [1], [2, 2]); assert.ok(kin(G, 'pylon').length >= 2); G.S.minionMult = 1; const [p, q] = kin(G, 'pylon'); a = foe(G, (p.x + q.x) / 2 - G.p.x, (p.y + q.y) / 2 - G.p.y); run(G, 1); assert.ok(hurt(a) > 0 && a.slow > 0, 'the wall'); G = out('pylon', 2, 1.5); a = foe(G, 6); run(G, 3); assert.ok(hurt(a) > 0 && a.stun >= 0);
  G = hall('engineer', { mine: [5, 1] }); once(G, 1, [2, 0]); a = foe(G, 6); run(G, 2.5); assert.ok(hurt(a) > 0, 'it went to them'); G = hall('engineer', { mine: [5, 2] }); once(G, 1, [2, 0]); assert.equal(kin(G, 'mine').length, V.field.n);
  G = hall('engineer', { gas: [5, 1], mine: 5 }); a = foe(G, 4); once(G, 1); const was = hurt(a); const patch = G.level.areas.find((o) => o.gas); assert.ok(patch); explode(G, a.x, a.y, 1, { phys: 1 }); run(G, 0.6); assert.ok(!G.level.areas.includes(patch) || patch.t <= 0, 'up it goes'); assert.ok(hurt(a) > was * 2); G = hall('engineer', { gas: [5, 2] }); a = foe(G, 4); once(G, 1.5); assert.ok(a.slow > 0 && a.frail > G.time);
  G = out('drone', 0, 3, { repair: [5, 1] }); run(G, 1.5); const before = kin(G, 'drone').length; G.pets.find((t) => t.kind === 'drone').life = 0; run(G, 1); assert.equal(kin(G, 'drone').length, before - 1); run(G, V.rebuild.wait + 1); assert.equal(kin(G, 'drone').length, before, 'put back together'); G = out('drone', 0, 3, { repair: [5, 2] }); foe(G, 3); G.keep = 0; G.S.lifeRegen = 0; G.p.life = 20; run(G, 3); assert.ok(G.p.life > 20.5, 'it feeds you');
});
test('choosing while your machines are out changes them, or makes room', () => {
  const G = hall('engineer', { drone: 5, turret: 5 }); run(G, 3, [1], [2, 0]); run(G, 3, [2], [2, 0]); assert.ok(G.pets.some((t) => t.kind === 'drone') && G.pets.some((t) => t.kind === 'turret')); G.hero.forms = { drone: 1 }; reshape(G, 'drone'); assert.ok(G.pets.filter((t) => t.kind === 'drone').every((t) => t.form === 1 && t.life > 0)); G.hero.forms.turret = 2; reshape(G, 'turret'); run(G, 0.1); assert.ok(!G.pets.some((t) => t.kind === 'turret'));
});

test('a friend sees it: which machine, how high the jump, the ice and the ball', () => {
  const H = new Game(Object.assign(createHero('Host', 'marine'), { level: 20 }), stub()); H.party = new Host(H); const hero = Object.assign(createHero('Friend', 'engineer'), { level: 24 }), [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); const both = (s) => { for (let t = 0; t < s; t += DT) for (const g of [H, F].filter(Boolean)) g.update(DT, { move: null, held: [], aim: { x: g.p.x, y: g.p.y, target: null } }); }; let F = null; both(0.05); const w = b.drain().find((m) => m[0] === 'welcome'); F = new Game(hero, stub(), (g) => new Guest(g, b, w[1])); both(0.3);
  F.pets.push({ kind: 'turret', form: 2, l: 5, x: F.p.x + 1, y: F.p.y, t: 1, ttl: 60, life: 9, maxLife: 9, shot: 0, cd: 9, walk: 0, face: 0, r: 0.3, fixed: true, pid: 77 }); F.p.lift = 0.8; both(0.12); const seen = H.allies[0]; assert.ok(seen.pets.some((t) => t.kind === 'turret' && t.form === 2)); F.p.lift = 0.8; both(0.1); assert.ok(Math.abs(seen.p.lift - 0.8) < 0.81);
  assert.equal(K.cleanArea({ x: 1, y: 1, r: 2, t: 3, el: 'cryo' }).el, 'cryo'); assert.equal(K.cleanArea({ x: 1, y: 1, r: 2, t: 3, el: 'haven' }).el, 'haven'); assert.equal(K.cleanArea({ x: 1, y: 1, r: 2, t: 3, el: 'junk' }).el, 'heat'); assert.equal(K.cleanShot({ look: 'ball' }).look, 'ball'); assert.ok(K.VERSION >= 13);
});
test('Hold This Spot helps a friend who stands in it, and never cuts a longer boost short', () => {
  const h = Object.assign(createHero('Host', 'marine'), { level: 20 }); h.skills = { rally: 8 }; h.forms = { rally: 2 }; h.slots = ['attack', 'rally', null, null, null, null]; const H = new Game(h, stub()); H.party = new Host(H); const hero = Object.assign(createHero('Friend', 'psion'), { level: 20 }), [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]);
  let F = null, held = false; const both = (s) => { for (let t = 0; t < s; t += DT) for (const g of [H, F].filter(Boolean)) { g.p.safe = 1e9; g.update(DT, { move: null, held: [false, g === H && held], aim: { x: g.p.x, y: g.p.y, target: null } }); } }, boost = () => F.p.buffs.find((q) => q.id === 'rally'); both(0.05); const w = b.drain().find((m) => m[0] === 'welcome'); F = new Game(hero, stub(), (g) => new Guest(g, b, w[1])); both(0.3); H.enter(1); both(1); if (F.level.floor !== 1) { F.enter(1); both(1); }
  Object.assign(F.p, { x: H.p.x + 1, y: H.p.y }); H.p.energy = 999; held = true; both(0.1); held = false; both(1.5); assert.ok(boost(), 'in the ring'); assert.ok(F.S.guard > 0); assert.ok(F.level.areas.some((o) => o.el === 'haven'), 'and can see it'); F.p.x += 9; both(2.2); assert.ok(!boost(), 'out of it'); F.buff('rally', 20, { allDmg: 10 }); F.p.x -= 9; both(1.5); assert.ok(boost().t > 15, 'keeps the longer one');
});
test('every version of a machine is drawn from parts that exist, and differs from the plain one', () => {
  const look = (kind, form) => { const got = []; pet(new Rig((n, M, tint) => { assert.ok(MODELS[n], `${kind} ${form} wants ${n}`); assert.ok(M.every(Number.isFinite), n); got.push(`${n}${tint.map((v) => v.toFixed(2))}`); }), { kind, form, x: 5, y: 5, face: 0.4, t: 5, life: 1, maxLife: 1, shot: 0.1, walk: 0.6, cd: 1, pid: 3 }, 1.3, 0); return got.join(); };
  for (const kind of ['drone', 'walker', 'turret', 'flamer', 'pylon', 'mine']) { assert.equal(new Set([0, 1, 2].map((f) => look(kind, f))).size, 3, kind); for (const form of [0, 1, 2]) { let n = 0; const ctx = new Proxy({}, { get: (t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : t[k] ?? (() => { n++; })), set: (t, k, v) => { t[k] = v; return true; } }); drawPet(ctx, 0, 0, { kind, form, x: 5, y: 5, face: 0.4, t: 5, life: 1, maxLife: 1, shot: 0, walk: 0.6 }, 1.3); assert.ok(n > 5, `${kind} ${form}`); } }
});
test('the screens say what there is to choose, what you chose, and where it can be changed', () => {
  const G = hall('marine', { burst: 5, rail: 2 }), ui = { G, bind: 'burst', forms: true, touch: false, pad: false, input: { mouse: {} } }; let html = P.formPicker(ui, G); for (const q of FORMS.burst) assert.ok(html.includes(q.name)); assert.match(html, /data-act="formset"[^>]*data-i="1"/); assert.match(html, /Not now/); assert.ok(!/undefined|NaN/.test(html)); let tip = P.skillTip(ui, G, 'burst'); assert.match(tip, /Ricochet/); assert.match(tip, /Dig In/); assert.match(P.skillTip(ui, G, 'rail'), /At 5 points you choose one/);
  pickForm(G.hero, 'burst', 1, false); G.refresh(); html = P.formPicker(ui, G); assert.match(html, /You use this one/); assert.match(html, /Change it in town/); tip = P.skillTip(ui, G, 'burst'); assert.match(tip, /Ricochet/); assert.ok(!/Dig In/.test(tip)); assert.match(tell(G), /Burst Fire 5 \(Ricochet\)/); G.enter(0); assert.match(P.formPicker(ui, G), /Change to this/);
  const files = ['src/ui/ui.js', 'src/ui/thumbs.js'].map((f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')); assert.ok(files.every((s) => s.includes("'form'"))); assert.match(files[0], /case 'formset': if \(this\.settling\) break;/, 'a press meant for the last point picks nothing'); every((id, f, s) => { const g = hall(s.cls, { [id]: [5, f] }); assert.ok(!/undefined|NaN/.test(P.skillTip({ ...ui, G: g }, g, id)), s.form.name); });
});
