// The tutorial: every step in order, on any device, for people who are pulled about by friends, and for those who want none of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero, equipFromGrid } from '../src/game/hero.js';
import { removeItem } from '../src/game/grid.js';
import { settings } from '../src/core/save.js';
import { Course, LESSONS, begin, learning, firstTime, taught, present, keyed } from '../src/ui/lessons.js';
import { nextHint } from '../src/ui/hints.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import { hurtPlayer, novice } from '../src/game/combat.js';
import * as K from '../src/net/pack.js';

const stub = () => ({ banner() {}, message() {}, rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {} });
const start = (cls = 'marine', make) => { const G = new Game(createHero('New', cls), stub(), make); begin(G.hero); return G; };
/** Somebody at a screen. on: 'touch', 'pad' or 'mouse'. */
const seat = (G, on = 'mouse') => { const ui = { touch: on === 'touch', pad: on === 'pad', left: null, bag: false }, course = new Course(); return { G, ui, course, look: (secs = 0.1) => { let q = null; for (let t = 0; t < secs - 1e-9; t += 0.1) { G.time += 0.1; q = course.step(G, ui, 0.1); } return q; } }; };
const settle = (P) => { for (let i = 0; i < 30; i++) { const q = P.look(); if (!q?.ok) return q; } return null; };
const walk = (P, n = 4) => { for (let i = 0; i < n * 5; i++) { P.G.p.x += i % 2 ? -0.24 : 0.24; P.look(); } };
const down = (P, f = 1) => { P.G.enter(f, 'lift'); P.G.level.mons = []; P.G.p.safe = 1e9; };
const fight = (P) => { P.G.p.act = { id: 'attack', slot: 0 }; P.look(); P.G.hero.kills += 1; P.G.p.act = null; P.look(); };
const skill = (P) => { P.G.p.act = { id: P.G.hero.slots[1], slot: 1 }; P.look(); P.G.p.act = null; P.look(); };
const drink = (P) => { P.G.useStim('stim'); P.look(); };
const take = (P) => { const g = P.G.level.items.find((q) => q.kind === 'item' && !q.it.known); assert.ok(g, 'something to pick up'); assert.ok(P.G.pickUp(g)); P.look(); return g.it; };
const wear = (P, it) => { assert.ok(equipFromGrid(P.G.hero, P.G.S, P.G.hero.inv, it).ok); P.G.refresh(); P.look(); };
const home = (P) => { P.G.openBeacon(); const o = P.G.level.objs.find((q) => q.type === 'portal' && q.seat === P.G.me); assert.ok(o); P.look(); P.G.interact(o); P.look(); };
const stash = (P) => { P.ui.left = 'stash'; P.look(); P.ui.left = null; P.look(); };

for (const on of ['touch', 'pad', 'mouse']) for (const cls of ['marine', 'psion', 'engineer']) test(`a ${cls} learns the whole trip, step by step (${on})`, () => {
  settings.told = {}; const G = start(cls), P = seat(G, on), up = (id) => { const q = settle(P); assert.equal(q?.id, id); assert.ok(q.text.length > 20 && q.text.length < 175, `${id}: ${q.text}`); assert.doesNotMatch(q.text, /undefined|null|\[\]/); if (on === 'touch') assert.doesNotMatch(q.text, /\[|[Cc]lick/); if (on === 'pad') assert.doesNotMatch(q.text, /[Cc]lick|\btap\b/i); if (on === 'mouse') assert.doesNotMatch(q.text, /\btap\b/i); P.look(1); return q; };
  const { stims, scans, beacons } = G.hero; assert.equal(up('walk').n, 1); walk(P); up('lift'); assert.ok(P.look().to.x > 0); P.ui.left = 'lift'; assert.ok(P.look().to.el); P.ui.left = null; down(P);
  up('fight'); fight(P); up('skill'); skill(P); up('heal'); G.p.life = 5; drink(P); up('loot'); const it = take(P); up('scan'); P.ui.bag = true; assert.equal(P.look().to.it.it, it); G.hero.scans--; it.known = true; up('wear'); wear(P, it);
  assert.match(P.look(1).text, /close this/, 'the bag is still open, and the next step is outside it'); P.ui.bag = false; assert.ok(up('beacon').to.el); home(P); assert.equal(G.level.floor, 0); up('stash'); stash(P); up('again'); G.interact(G.level.objs.find((o) => o.type === 'portal')); assert.equal(G.level.floor, 1);
  const end = settle(P); assert.ok(end.bye); assert.equal(G.hero.lesson, undefined); assert.ok(!firstTime()); P.look(11); assert.equal(P.look(), null); assert.deepEqual([G.hero.stims, G.hero.scans, G.hero.beacons], [stims, scans, beacons], 'what it used up is given back'); for (const id of ['move', 'lift', 'fight', 'loot', 'scan', 'wear']) assert.ok(settings.told[id], id); assert.equal(LESSONS.length, 11);
});

test('nothing can block it: no supplies, a full life, and nothing dropped', () => {
  const G = start(), P = seat(G); Object.assign(G.hero, { stims: 0, scans: 0, beacons: 0 }); walk(P); down(P); settle(P); fight(P); settle(P); skill(P);
  assert.equal(settle(P).id, 'heal'); assert.equal(G.hero.stims, 1); assert.equal(G.p.life, G.S.maxLife); drink(P); assert.equal(settle(P).id, 'loot', 'trying is enough when you are not hurt'); assert.equal(G.hero.stims, 1);
  assert.equal(G.level.items.filter((g) => g.kind === 'item').length, 1); P.look(20); assert.equal(G.level.items.filter((g) => g.kind === 'item').length, 1, 'only one present'); G.level.items = []; P.look(8); const it = take(P); settle(P); assert.equal(G.hero.scans, 1); G.hero.scans = 0; it.known = true; settle(P); wear(P, it); assert.equal(settle(P).id, 'beacon'); assert.equal(G.hero.beacons, 1); home(P); assert.equal(settle(P).id, 'stash');
});
test('what is done already is not asked for', () => {
  const G = start(), P = seat(G); P.look(); walk(P); down(P, 3); assert.equal(settle(P).id, 'fight', 'a friend pulled them to another floor'); present(G); const it = take(P); P.G.p.act = { id: G.hero.slots[1], slot: 1 }; P.look(); G.p.act = null; G.p.life = 9; drink(P); G.hero.kills += 6; assert.equal(settle(P).id, 'scan'); removeItem(G.hero.inv, it); assert.equal(settle(P).id, 'beacon', 'and what they got rid of cannot be scanned or worn');
});
test('somebody who dies or walks home is shown the way back, and learns the stash while there', () => {
  const G = start(), P = seat(G); walk(P); down(P); settle(P); G.p.dead = true; assert.equal(P.look(), null, 'nothing over the fallen'); G.p.dead = false; G.enter(0); assert.equal(settle(P).id, 'stash'); P.look(1); stash(P); const q = settle(P); assert.equal(q.id, 'down'); assert.match(q.text, /Mine Lift/); down(P); assert.equal(settle(P).id, 'fight');
});
test('going home by a friend’s light counts, and leaving the stash for later does not hold anybody up', () => {
  const G = start(), P = seat(G); walk(P); down(P); G.hero.lesson.did.push('fight', 'skill', 'heal', 'loot', 'scan', 'wear'); P.look(1); assert.equal(settle(P).id, 'beacon'); G.portals[2] = { floor: 1, x: 5, y: 5, name: 'Bix' }; G.enter(0); assert.equal(settle(P).id, 'stash'); down(P); assert.match(settle(P).text, /next time/); P.look(10); assert.ok(settle(P).bye);
});
test('skipping, coming back to it, and a reload', () => {
  settings.told = {}; assert.ok(firstTime()); const G = start(), P = seat(G); walk(P); assert.equal(settle(P).id, 'lift'); G.hero.lesson.off = true; assert.equal(P.look(), null); assert.equal(learning(G.hero), null); taught(); assert.ok(!firstTime()); G.hero.lesson.off = false; assert.equal(settle(P).id, 'lift');
  const H = new Game(JSON.parse(JSON.stringify(G.hero)), stub()), Q = seat(H); assert.equal(settle(Q).id, 'lift', 'it goes on where it was'); down(Q); H.hero.lesson.did.push('fight', 'skill', 'heal'); settle(Q); const it = take(Q); settle(Q); it.known = true; Q.look(); const R = seat(new Game(JSON.parse(JSON.stringify(H.hero)), stub())); R.G.enter(1); assert.equal(settle(R).id, 'wear', 'even with something still to put on');
  const old = seat(new Game(createHero('Old', 'psion'), stub())); assert.equal(old.look(2), null, 'and nobody else ever sees it'); for (const bad of [null, 7, {}, { did: 'walk' }]) assert.equal(learning({ lesson: bad }), null);
});
test('hints keep quiet about what is being taught, but not about dying', () => {
  settings.told = {}; const G = start(), P = seat(G); G.enter(1); G.level.mons = []; G.level.seen.fill(1); const ui = { still: 99, here: 99, pad: false, touch: false, lesson: { on: '' } }; present(G); G.level.items[0].t = 1; assert.equal(nextHint(G, ui, {}, true), null); G.p.life = 10; assert.equal(nextHint(G, ui, {}, true).id, 'heal'); ui.lesson.on = 'heal'; assert.equal(nextHint(G, ui, {}, true), null); G.p.life = G.S.maxLife; G.hero.lesson.off = true; assert.equal(nextHint(G, ui, {}, true).id, 'move'); assert.ok(P);
});
test('a guest learns beside their host, and none of it goes over the line', () => {
  const H = start('engineer'); H.party = new Host(H); const [a, b] = pair(), sent = []; H.party.knock(a); const hero = createHero('Bix', 'psion'); begin(hero); const look = K.packLook(hero); assert.doesNotMatch(JSON.stringify(look), /lesson|"walk"/); b.send([['hi', K.VERSION, look]]); const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
  let w = null, box = []; for (let i = 0; i < 40 && !w; i++) { H.update(1 / 30, idle(H)); box = b.drain(); w = box.find((m) => m[0] === 'welcome'); } const g = new Game(hero, stub(), (q) => new Guest(q, b, w[1])), P = seat(g, 'touch'), Q = seat(H); const both = (s) => { for (let t = 0; t < s; t += 1 / 30) { H.update(1 / 30, idle(H)); g.update(1 / 30, idle(g)); } }; both(0.5); sent.push(1);
  walk(P); assert.equal(settle(P).id, 'lift'); assert.equal(settle(Q).id, 'walk', 'each has their own'); g.enter(1, 'lift'); both(1); g.p.safe = 1e9; assert.equal(settle(P).id, 'fight'); fight(P); settle(P); skill(P); settle(P); drink(P); settle(P); const it = take(P); both(0.3); settle(P); it.known = true; settle(P); wear(P, it); assert.equal(settle(P).id, 'beacon'); home(P); both(0.3); assert.equal(settle(P).id, 'stash'); assert.ok(H.portals[g.me], 'the host sees the light too'); assert.deepEqual(H.hero.lesson.did.includes('lift'), false);
});
test('a character with the tutorial on gets nothing it could be cheated with, and keys are drawn safely', () => {
  assert.equal(keyed('Press [Q] <b>'), 'Press <kbd>Q</kbd> &lt;b&gt;'); const G = start(); G.enter(1); for (let i = 0; i < 30; i++) { G.level.items = []; present(G); const { it } = G.level.items[0]; assert.equal(it.rarity, 'magic'); assert.equal(it.known, false); assert.equal(it.ilvl, 1); }
});

test('building a machine counts once it is finished, not when it is begun', () => {
  const G = start('engineer'), P = seat(G); walk(P); down(P); settle(P); fight(P); assert.equal(settle(P).id, 'skill');
  const make = (t) => { const a = G.p.act = { id: G.hero.slots[1], slot: 1, set: { x: 1, y: 1 }, t: 0, dur: 1, fireAt: 0.98 }; P.look(); assert.equal(P.look().id, 'skill'); a.t = t; G.p.act = null; P.look(); };
  make(0.4); assert.equal(settle(P).id, 'skill', 'walking off does not count'); assert.ok(!G.hero.told?.setup); make(1.01); assert.equal(settle(P).id, 'heal'); assert.ok(G.hero.told.setup, 'the hint about it has nothing left to say');
});

test('nobody dies on floor 1 while they are being taught, and it ends there', () => {
  const G = start(), hit = () => { G.p.safe = 0; hurtPlayer(G, { phys: 1e5 }, null, { dot: true }); }; G.enter(1);
  hit(); assert.equal(G.p.dead, false); assert.equal(G.p.life, G.S.maxLife * 0.3); G.p.life = 5; hit(); assert.equal(G.p.life, 5, 'it never heals anybody');
  const { lesson } = G.hero; lesson.off = true; assert.equal(novice(G), false, 'skipped'); lesson.off = false; assert.equal(novice(G), true); lesson.did.push('beacon'); assert.equal(novice(G), false, 'been home once'); lesson.did.pop();
  G.enter(2); assert.equal(novice(G), false, 'deeper down'); hit(); assert.ok(G.p.dead);
});

test('the arrow leads to an ordinary monster rather than to a leader and its pack, if there is one', () => {
  const G = start(), P = seat(G); walk(P); G.enter(1, 'lift'); G.p.x = 12.5; G.p.y = 20.5; G.level.mons = G.level.mons.filter((m) => !m.vault).slice(0, 2); const [a, b] = G.level.mons; Object.assign(a, { x: G.p.x + 8, y: G.p.y, elite: 1 }); Object.assign(b, { x: G.p.x + 20, y: G.p.y, elite: 0 }); G.p.safe = 1e9; G.level.seen.fill(1); G.level.tiles.fill(1); G.level.block.fill(0); const { s } = P.course;
  settle(P); const q = P.look(0.6); assert.equal(q.id, 'fight'); assert.match(q.text, /Follow the arrow/); assert.equal(q.to.x, b.x); a.x = G.p.x + 4; assert.equal(P.look().to.x, a.x, 'but not when it is upon you'); a.x = G.p.x + 8; G.level.mons = [a]; assert.equal(P.look().to.x, a.x, 'and any monster is better than none');
  G.level.mons = [b]; b.x = G.p.x + 20; const wall = (G.p.x | 0) + 6; for (let y = 0; y < G.level.h; y++) if (y !== (G.p.y | 0) + 5) G.level.tiles[y * G.level.w + wall] = 0; const r = P.look(0.6).to; assert.ok(r.x <= wall + 1.5 && r.y > G.p.y + 2, 'round a wall, by way of the gap in it');
});

test('in a team only the one who is being taught is kept alive, on their own screen, and everybody else can go down as ever', () => {
  const A = new Game(createHero('Ada', 'marine'), stub()), B = start('psion'); for (const G of [A, B]) { G.enter(1); G.level.mons = []; }
  const hit = (G) => { G.p.safe = 0; hurtPlayer(G, { phys: 1e5 }, null, { dot: true }); }; for (const [H, L] of [[A, B], [B, A]]) { const party = new Host(H); H.party = party; party.setAlly(1, K.cleanLook(K.packLook(L.hero))); }
  assert.equal(novice(A), false); assert.equal(novice(B), true); hit(B); assert.equal(B.p.dead, false); hit(A); assert.ok(A.p.dead, 'a friend who knows the game is not protected by somebody else learning it');
});
