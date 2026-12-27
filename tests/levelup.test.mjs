// A new level: seen and heard once by everyone, and points that are not forgotten
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero, unspent, xpFor, learnSkill, skillLock } from '../src/game/hero.js';
import { classSkills } from '../src/data/classes.js';
import { makeMonster } from '../src/game/monsters.js';
import { HINTS, nextHint } from '../src/ui/hints.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const stub = () => ({ said: [], banners: [], banner(a, b) { this.banners.push([a, b]); }, message(t) { this.said.push(t); }, rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {} });
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s) => { for (let t = 0; t < s; t += 1 / 30) for (const G of all) G.update(1 / 30, idle(G)); };
const hosting = () => { const G = new Game(createHero('Host', 'marine'), stub()); G.party = new Host(G); return G; };
const join = (H, name) => { const hero = createHero(name, 'psion'), [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, idle(H)); const w = b.drain().find((m) => m[0] === 'welcome'), G = new Game(hero, stub(), (g) => new Guest(g, b, w[1])); run([H, G], 0.2); return G; };
const quiet = (...l) => { for (const G of l) { G.p.safe = 1e9; for (const m of G.level.mons) m.state = 'sleep'; } }, up = (G, n = 1) => { let xp = 0; for (let i = 0; i < n; i++) xp += xpFor(G.hero.level + i); G.learn(xp, 99); };

test('everybody is told once about a new level, on every floor, and it is seen on the same one', () => {
  const H = hosting(), A = join(H, 'Ann'), B = join(H, 'Bob'), all = [H, A, B]; run(all, 0.3); B.enter(1); run(all, 0.5); quiet(...all);
  const heard = (G, re) => G.ui.said.filter((s) => re.test(s)).length, body = (G, name) => [...G.party.team.values()].find((a) => a.hero.name === name).p;
  up(A); run(all, 0.4); assert.equal(heard(H, /^Ann reached level 2$/), 1); assert.equal(heard(B, /^Ann reached level 2$/), 1); assert.equal(heard(A, /reached/), 0); assert.ok(A.p.risen > 0); assert.ok(body(H, 'Ann').risen > 0, 'the host sees the light'); assert.ok(!(body(B, 'Ann').risen > 0), 'from another floor there is nothing to see'); assert.ok(H.fx.some((f) => f.k === 'p' && f.glow));
  run(all, 3); assert.equal(H.fx.length, 0, 'and it is over soon'); up(H, 3); run(all, 1); for (const G of [A, B]) assert.equal(heard(G, /^Host reached level 4$/), 1, 'three levels at once count as one'); assert.equal(heard(A, /reached/), 1); assert.equal(H.ui.banners.at(-1)[1], '15 attribute points, 3 skill points to spend');
  B.hero.name = 'Bob'; B.hero.equip.helm = null; B.party.lookT = 0; run(all, 1); assert.equal(heard(H, /Bob/), 1, 'only that he joined');
});
test('a skill point counts only when there is a skill to put it in', () => {
  const h = createHero('New', 'marine'); assert.deepEqual(unspent(h), { attrs: 0, skills: 0 }); h.level = 2; h.skillPoints = 1; h.attrPoints = 5; assert.deepEqual(unspent(h), { attrs: 5, skills: 1 });
  h.level = 30; h.skillPoints = 999; while (classSkills('marine').some((s) => learnSkill(h, s.id))); assert.ok(h.skillPoints > 0 && classSkills('marine').every((s) => skillLock(h, s.id))); assert.equal(unspent(h).skills, 0);
});
test('points left over are mentioned once after a level and once on each visit to town, and never in a fight', () => {
  const G = new Game(createHero('New', 'marine'), stub()), told = Object.fromEntries(HINTS.map((h) => [h.id, true])), ui = { still: 0, here: 0, visits: 1 }, say = (q = true) => nextHint(G, ui, told, q); G.enter(1); G.level.mons = []; G.level.seen.fill(1); G.level.objs = []; G.level.items = []; G.p.safe = 1e9; G.hero.told = { ...told }; assert.equal(say(), null);
  up(G); assert.equal(say(), null, 'not right on top of the banner'); G.time += 30; const h = say(); assert.equal(h.id, 'saved'); assert.equal(h.say(G, false, false), 'You have 1 skill point and 5 attribute points to spend: [K] for skills, [C] to get stronger'); assert.match(h.say(G, true, false), /D-pad right.*D-pad left/); assert.match(h.say(G, false, true), /gold button/);
  const m = makeMonster('miner', 1, G.p.x + 3, G.p.y); m.state = 'chase'; G.level.mons.push(m); assert.equal(say(), null); G.level.mons = []; assert.equal(say(false), null);
  ui.nagged = { level: 2 }; assert.equal(say(), null, 'once'); G.enter(0); ui.visits = 2; G.level.mons = []; assert.equal(say()?.id, 'saved', 'and again in town'); ui.nagged = { level: 2, visit: 2 }; assert.equal(say(), null); G.hero.attrPoints = 0; ui.nagged = null; assert.match(say().say(G, false, false), /1 skill point to spend: \[K\] for skills$/); G.hero.skillPoints = 0; assert.equal(say(), null);
  G.hero.level = 14; G.hero.attrPoints = 5; assert.equal(nextHint(G, ui, { ...told, points: undefined }, true)?.id, 'saved', 'in a new browser, too');
});
