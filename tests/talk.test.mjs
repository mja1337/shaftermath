// Gestures and chat: everybody hears them once, they change nothing in the game, and strange text stays text
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { CLASSES } from '../src/data/classes.js';
import { makeMonster } from '../src/game/monsters.js';
import { gesture, speak, wrap, may } from '../src/game/talk.js';
import { MOTES, TALK, linesOf } from '../src/data/motes.js';
import { SOUNDS } from '../src/core/sounds.js';
import { pointed } from '../src/ui/talk.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const stub = () => ({ said: [], heard: [], banner() {}, message(t) { this.said.push(t); }, chat(m) { this.heard.push(`${m.name}: ${m.text}`); }, rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {} });
const idle = (G, move = null) => ({ move, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s, move) => { for (let t = 0; t < s; t += 1 / 30) for (const G of all) G.update(1 / 30, idle(G, move?.(G))); };
const hosting = () => { const G = new Game(createHero('Host', 'marine'), stub()); G.party = new Host(G); G.party.journal = { lines: [], add(t) { this.lines.push(t); }, tick() {}, close() {} }; return G; };
const join = (H, name, cls = 'psion') => { const hero = createHero(name, cls), [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, idle(H)); const w = b.drain().find((m) => m[0] === 'welcome'), G = new Game(hero, stub(), (g) => new Guest(g, b, w[1])); G.wireTap = b; run([H, G], 0.2); return G; };
const four = () => { const H = hosting(), l = [H, join(H, 'Ann'), join(H, 'Bob', 'engineer'), join(H, 'Cid', 'marine')]; run(l, 0.3); for (const G of l) { G.p.safe = 1e9; G.ui.said.length = 0; } return l; };
const body = (G, name) => [...G.party.team.values()].find((a) => a.hero.name === name).p;

test('four players talk to each other from any floor, everyone hears it once, and none of it is written in the log', () => {
  const all = four(), [H, A, B, C] = all; B.enter(1); C.enter(2); run(all, 0.6); assert.ok(speak(A, 'hello all')); run(all, 0.3); assert.ok(speak(H, 'hi')); run(all, 0.3); assert.ok(speak(C, 'floor two is wet')); run(all, 0.3);
  for (const G of all) assert.deepEqual(G.ui.heard, ['Ann: hello all', 'Host: hi', 'Cid: floor two is wet'], G.hero.name); assert.equal(body(H, 'Ann').say.text, 'hello all'); assert.ok(!body(B, 'Ann').say, 'no bubble from another floor'); assert.ok(!H.party.journal.lines.some((l) => /hello|wet/.test(l)));
  run(all, 10); assert.ok(!body(H, 'Ann').say, 'the bubble goes again');
});
test('somebody who comes late or leaves in the middle breaks nothing', () => {
  const H = hosting(), A = join(H, 'Ann'); speak(A, 'early'); run([H, A], 0.2); const B = join(H, 'Bob'); assert.deepEqual(B.ui.heard, []); speak(B, 'late'); B.wireTap.close(); run([H, A], 0.5); assert.ok(H.party.team.size === 1); speak(H, 'still here'); run([H, A], 0.3); assert.equal(A.ui.heard.at(-1), 'Host: still here');
});
test('a gesture is seen on the same floor, and a call for help on every floor', () => {
  const all = four(), [H, A, B] = all; B.enter(1); run(all, 0.6); const seen = (G) => body(G, 'Ann'), i = (id) => MOTES.findIndex((m) => m.id === id);
  assert.ok(gesture(A, i('taunt'))); run(all, 0.25); assert.equal(A.p.mote.id, 'taunt_psion'); assert.equal(seen(H).mote.id, 'taunt_psion'); assert.equal(seen(H).say.text, A.p.say.text, 'the same line for everyone'); assert.ok(MOTES[i('taunt')].say.psion.includes(A.p.say.text)); assert.ok(!seen(B).mote); assert.ok(!B.ui.said.some((s) => /Ann/.test(s)));
  assert.equal(gesture(A, 0), false, 'not two at once'); run(all, 3); assert.ok(!A.p.mote && !seen(H).mote); assert.ok(gesture(B, i('help'))); run(all, 0.3); for (const G of [H, A]) assert.ok(G.ui.said.includes('Bob: Help, on floor 1!'), G.hero.name); assert.ok(B.p.ping > 0); run(all, TALK.mark + 1); assert.equal(B.p.ping, undefined);
});
test('walking, fighting and being hit end a gesture', () => {
  const [H, A] = four(); gesture(A, 0); run([H, A], 0.1); assert.ok(A.p.mote); run([A], 0.1, () => ({ x: 1, y: 0 })); assert.ok(!A.p.mote); assert.ok(A.p.say, 'the words stay a moment'); run([H, A], 3); gesture(A, 0); A.p.hurt = 0.3; run([A], 0.05); assert.ok(!A.p.mote); run([H, A], 3); gesture(A, 0); A.p.act = { t: 0, dur: 1, look: 'swing', id: 'attack' }; run([A], 0.05); assert.ok(!A.p.mote);
  A.p.dead = true; A.moted = []; assert.equal(gesture(A, 0), false); assert.ok(gesture(A, MOTES.findIndex((m) => m.id === 'help')), 'you can call while you are down'); assert.ok(!A.p.mote); A.p.dead = false;
});
test('none of it wakes a monster', () => {
  const H = hosting(); H.enter(1); H.p.safe = 1e9; const m = makeMonster('miner', 1, H.p.x + 4, H.p.y); m.state = 'sleep'; H.level.mons = [m]; for (let i = 0; i < 8; i++) { H.moted = []; assert.ok(gesture(H, i)); H.spoke = []; speak(H, 'BOO'); run([H], 0.5); } assert.equal(m.state, 'sleep');
});
test('nobody can flood the others, whatever their browser sends', () => {
  const [H, A, B] = four(); for (let i = 0; i < 40; i++) A.party.q.push(['chat', `spam ${i}`], ['mote', 0, 0]); run([H, A, B], 0.5); assert.ok(B.ui.heard.length <= TALK.many + 2); assert.ok(H.ui.heard.length <= TALK.many + 2); let n = 0; for (let i = 0; i < 9; i++) n += speak(B, 'x'); assert.equal(n, TALK.many); run([H, A, B], TALK.over + 1); assert.ok(speak(B, 'again'));
  for (const bad of [['chat'], ['chat', 7], ['chat', { a: 1 }], ['chat', ''], ['mote'], ['mote', 99, 1], ['mote', -1, 0], ['mote', '0', 0], ['mote', 1.5, 0], ['mote', 'constructor', 0]]) A.party.q.push(bad); const was = B.ui.heard.length; run([H, A, B], 0.5); assert.equal(B.ui.heard.length, was); assert.equal(H.party.team.size, 3); assert.ok(!H.party.journal.lines.some((l) => /ERROR/.test(l)));
  const l = []; assert.ok(may(l, 5, 1, 2)); assert.ok(!may(l, 6, 1, 2)); assert.ok(may(l, 0.5, 1, 2), 'a clock that started again does not lock anyone out');
});
test('strange text is made harmless and never longer than it may be', () => {
  assert.equal(K.line('  <b onclick=x>hi</b>\n\tyou '), '<b onclick=x>hi</b> you'); assert.equal(K.line('a\u202Eb\u2066c'), 'abc'); assert.equal([...K.line('👩‍🚀'.repeat(200))].length, TALK.max); assert.ok(!/[\ud800-\udbff]$/.test(K.line('😀'.repeat(400)))); assert.equal(K.line('e' + '\u0301'.repeat(50) + 'x'), 'e\u0301\u0301x'); assert.equal(K.line('y'.repeat(1e6)).length, TALK.max); assert.equal(K.line(null), ''); assert.equal(K.line('\u0000\n '), ''); assert.equal(K.line('naïve café 你好 привет'), 'naïve café 你好 привет');
  const wide = (t) => [...t].length * 7; for (const t of ['a', 'one two three four five six seven eight nine ten', 'W'.repeat(140), '😀'.repeat(140), `short ${'x'.repeat(120)} end`]) { const l = wrap(t, 236, wide); assert.ok(l.length <= 5 && l.length > 0); for (const r of l) assert.ok(wide(r) <= 243, r); } assert.deepEqual(wrap('hello there', 236, wide), ['hello there']); assert.ok(wrap('W'.repeat(400), 236, wide).at(-1).endsWith('…'));
});
test('the ring has eight, every one can be pointed at, and each has its lines and its sound', () => {
  assert.equal(MOTES.length, 8); assert.deepEqual([[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]].map(([x, y]) => pointed(x, y)), [0, 1, 2, 3, 4, 5, 6, 7]);
  for (const m of MOTES) { assert.ok(SOUNDS[m.sound], m.sound); assert.ok(/^[MLHVCSQTAZmlhvcsqtaz0-9 .,-]+$/.test(m.art)); for (const c of Object.keys(CLASSES)) { const l = linesOf(m, c); assert.ok(l.length); for (const s of l) assert.ok(s.length > 2 && s.length < 40); } }
});
