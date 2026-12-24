// What went wrong in long simulated co-op games, so that it stays fixed. tools/stress.mjs plays those games
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { hurtMonster } from '../src/game/combat.js';
import { SCENERY } from '../src/data/scenery.js';
import { ZONES } from '../src/data/depth.js';
import { rollItem } from '../src/game/items.js';
import { Host, Guest } from '../src/net/party.js';
import { Journal, machine } from '../src/net/journal.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';
import { session } from '../tools/stress.mjs';

const stub = () => ({ said: [], banner() {}, message(t) { this.said.push(t); }, rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {}, hostGone(why) { this.over = why; } });
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s) => { for (let t = 0; t < s; t += 1 / 30) for (const G of all) G.update(1 / 30, idle(G)); };
const hosting = () => { const G = new Game(createHero('Host', 'marine'), stub()); G.party = new Host(G); G.log = []; G.party.journal = { add: (t) => G.log.push(t), tick() {}, close() {} }; return G; };
const join = (H, name = 'Friend', hero = createHero(name, 'marine')) => { const [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, idle(H)); const w = b.drain().find((m) => m[0] === 'welcome'); assert.ok(w); const G = new Game(hero, stub(), (g) => new Guest(g, b, w[1])); run([H, G], 0.2); return G; };
const calm = (...l) => { for (const G of l) { G.p.safe = 1e9; for (const m of G.level.mons) m.state = 'sleep'; } };
const ids = (G) => G.level.mons.map((m) => m.id).sort((a, b) => a - b).join(), has = (H, re) => H.log.some((l) => re.test(l));
const breaks = (o) => o.breakable || Boolean(SCENERY[o.type]), held = (G, name) => G.hero.inv.items.filter((q) => (q.it || q).name === name).length;

test('what the picture code hangs on things is never sent to anyone', () => {
  const H = hosting(), G = join(H); H.enter(1); calm(H); const junk = { all: 'x'.repeat(400000) };
  for (let i = 0; i < 40; i++) H.level.decals.push({ x: 5, y: 5, s: 1, a: 0, c: '#5e1414', _gl: junk }); for (const o of [...H.level.mons, ...H.level.objs]) o._gl = junk;
  assert.ok(JSON.stringify(K.packFloor(H.level, false)).length < 120000, 'a floor stays small');
  G.enter(1); run([H, G], 0.4); assert.equal(G.level.floor, 1); assert.equal(H.party.size, 2); assert.ok(!has(H, /ERROR/));
});
test('a message that is much too big is written down, and left out if it would end the connection', () => {
  const [a, b] = pair(), heavy = []; a.heavy = (...m) => heavy.push(m); a.send([['small', 1]]); a.send([['big', 'x'.repeat(5e5)]]); a.send([['huge', 'x'.repeat(5e6)]]);
  assert.deepEqual(b.drain().map((m) => m[0]), ['small', 'big']); assert.deepEqual(heavy.map((m) => m[0]), ['big', 'huge']);
});
test('a floor that no longer matches is noticed and sent again, and only then', () => {
  const H = hosting(), G = join(H); H.enter(1); G.enter(1); run([H, G], 0.4); calm(H, G); run([H, G], 30); assert.ok(!H.party.mends, 'nothing to mend');
  const L = G.level; L.mons.splice(0, 3); L.mons.push({ ...L.mons[0], id: 999999 }); const o = L.objs.find((q) => breaks(q)); G.clearProp(o); assert.notEqual(ids(G), ids(H));
  run([H, G], 20); assert.equal(H.party.mends, 1); assert.equal(ids(G), ids(H)); assert.equal(L.objs.find((q) => q.i === o.i).type, H.level.objs.find((q) => q.i === o.i).type); assert.ok(has(H, /^OUT OF STEP: Friend on floor 1 .*monsters, scenery/)); run([H, G], 30); assert.equal(H.party.mends, 1, 'once was enough');
});
test('what you broke, opened or switched off while a repair was on its way stays that way', () => {
  const H = hosting(), G = join(H); let f = 1; for (; f < 5; f++) { H.run.lifts.push(f); H.enter(f); if (H.level.objs.some((o) => o.type === 'chest') && H.level.traps.length) break; } G.enter(f); run([H, G], 0.4); calm(H, G); const L = G.level, state = (Q) => Q.level.objs.map((o) => `${o.i} ${o.type} ${Boolean(o.solid)} ${Boolean(o.open)}`).sort().join('\n');
  const o = L.objs.find((q) => breaks(q) && q.solid && q.type !== 'crack'), chest = L.objs.find((q) => q.type === 'chest' && !q.open); assert.ok(o && chest && L.traps.length); L.traps[0].kind = H.level.traps[0].kind = 'live'; assert.equal(state(G), state(H));
  H.party.say(H.party.team.get(G.me), 'mend', K.packFloor(H.level, true), [], K.packRun(H.run)); H.update(1 / 30, idle(H)); // on its way
  G.live(true); G.breakProp(o); G.wire('opened', chest.i); chest.open = true; G.wire('off', 0); L.traps[0].off = true; G.live(false); G.party.leaving();
  run([G, H], 0.5); assert.equal(state(G), state(H)); assert.ok(H.level.objs.find((q) => q.i === chest.i).open); assert.equal(G.level.traps[0].off, true); assert.equal(H.level.traps[0].off, true);
});
test('asking for a floor that is shut costs you nothing: what happened meanwhile is on both sides', () => {
  const H = hosting(), G = join(H); H.enter(1); G.enter(1); run([H, G], 0.4); calm(H, G); const L = G.level, state = (Q) => Q.level.objs.map((o) => `${o.i} ${o.type} ${Boolean(o.solid)} ${Boolean(o.open)}`).sort().join('\n'), [mine, theirs] = L.objs.filter((q) => breaks(q) && q.solid && q.type !== 'crack');
  assert.ok(!H.reachable(5)); G.party.travel(5, 'start'); assert.ok(G.party.going); G.live(true); G.breakProp(mine); G.live(false); G.party.leaving(); H.live(true); H.breakProp(H.level.objs.find((o) => o.i === theirs.i)); H.live(false); H.party.leaving();
  run([G, H], 0.5); assert.equal(G.party.going, null); assert.equal(G.level.floor, 1); assert.equal(state(G), state(H)); for (const o of [mine, theirs]) assert.notEqual(H.level.objs.find((q) => q.i === o.i)?.type, o.was || 'gone');
  const a = L.objs.filter((q) => breaks(q) && q.solid).length, b = H.level.objs.filter((q) => breaks(q) && q.solid).length; assert.equal(a, b); assert.ok(!breaks(H.level.objs.find((q) => q.i === mine.i) || { type: 'rubble' })); assert.ok(!breaks(G.level.objs.find((q) => q.i === theirs.i) || { type: 'rubble' }));
});
test('a pile of old reports after a stall is not a mismatch', () => {
  const H = hosting(), G = join(H); H.enter(1); G.enter(1); run([H, G], 0.4); calm(H, G); const old = ['sum', 1, K.digest(G.level, G.run, []), [16, 20]]; hurtMonster(H, H.level.mons[0], { phys: 1e7 }, { src: 'env', passed: true });
  G.party.link.send([old, old, old, old, old]); run([H, G], 15); assert.ok(!H.party.mends); assert.equal(ids(G), ids(H));
});
test('a monster that vanishes without a word is announced anyway', () => {
  const H = hosting(), G = join(H); H.enter(1); G.enter(1); run([H, G], 0.4); calm(H, G); H.level.mons[0].life = 0; run([H, G], 0.4); assert.equal(ids(G), ids(H)); assert.ok(has(H, /^STRAY/));
});
test('what you do on your way out does not happen on the next floor', () => {
  const H = hosting(), G = join(H); H.enter(2); G.enter(1); run([H, G], 0.4); calm(H, G); const count = () => H.level.objs.filter((o) => breaks(o)).length, was = count();
  const all = G.level.objs.filter((o) => breaks(o)).slice(0, 25); G.enter(2); for (const o of all) { G.wire?.('broke', o.i); G.party.stream.push(['broke', o.i]); } run([H, G], 0.6); assert.equal(G.level.floor, 2); assert.equal(count(), was);
});
test('whoever arrives sees only what is still alive', () => {
  const H = hosting(), G = join(H); H.enter(1); run([H, G], 0.2); calm(H); for (const m of H.level.mons.slice(0, 12)) hurtMonster(H, m, { phys: 1e7 }, { src: 'env', passed: true }); G.enter(1); run([H, G], 0.5); calm(H, G); run([H, G], 0.2); assert.equal(ids(G), ids(H)); assert.ok(G.level.mons.every((m) => m.life > 0));
});
test('a friend in town hears that the way down is open', () => { const H = hosting(), G = join(H); run([H, G], 0.2); H.run.cleared[ZONES[0].boss] = true; run([H, G], 0.3); assert.deepEqual(G.run.cleared, H.run.cleared); });
test('an item handed over just as the connection drops is not lost', () => {
  const H = hosting(), G = join(H); H.enter(1); G.enter(1); run([H, G], 0.4); calm(H, G);
  const mine = rollItem({ ilvl: 5, rarity: 'rare' }); mine.name = 'Keepsake'; G.party.drop(mine, G.p.x, G.p.y); G.party.link.close(); run([G], 0.2); assert.equal(G.ui.over, 'lost'); assert.equal(held(G, 'Keepsake'), 1, 'back in the bag it came from');
});
test('somebody who comes back takes their own place again', () => {
  const H = hosting(), G = join(H, 'Bo'); run([H], 2); const again = join(H, 'Bo'); assert.equal(H.party.size, 2); assert.equal(again.party.size, 2); assert.ok(has(H, /came back/)); run([H, again], 1); assert.equal(H.party.size, 2);
});
test('the log says who came, who went, why, and what broke', () => {
  const H = hosting(), G = join(H, 'Bo'); G.party.tell('about', machine('high')); H.enter(1); G.enter(1); run([H, G], 11); G.party.oops(new Error('it broke')); run([H, G], 0.2); G.party.link.send([['look', null], ['go', {}], ['fx', [[]]]]); run([H, G], 0.2); G.party.close(); run([H], 0.2);
  for (const re of [/^Bo joined: level 1 marine/, /^Bo's computer: /, /^Bo goes to floor 1/, /^Host \(host\) goes to floor 1/, /Bo in .* ms there and back/, /^ERROR on Bo's computer: Error: it broke/, /^Bo is out of the game: they left/]) assert.ok(has(H, re), String(re));
});
test('the log keeps what could not be stored, and stays in order', async () => {
  let ok = false; const got = [], j = new Journal(async (l) => { if (!ok) throw new Error('no'); got.push(...l); }, () => new Date(2026, 0, 2, 3, 4, 5)); for (let i = 0; i < 400; i++) j.add(`line ${i}`);
  await j.flush(); assert.equal(got.length, 0); ok = true; for (let i = 0; i < 4; i++) await j.flush(); assert.equal(got.length, 400); assert.equal(got[0], '03:04:05  line 0'); assert.equal(got[399], '03:04:05  line 399');
  for (let i = 0; i < 5000; i++) j.add('x'); assert.ok(j.lines.length <= 3000, 'it cannot grow for ever'); j.add('a\n  b'); assert.match(j.lines.at(-1), /a < b$/);
});
test('three players on a bad line, with every kind of trouble', () => {
  const error = console.error, random = Math.random; try { for (const [seed, from, to] of [[301, 1, 4], [302, 9, 12]]) { const r = session({ seed, players: 3, from, to, tier: 1, minutes: 3 }), bad = Object.entries(r.faults).filter(([k]) => /error|lost|two of|copied|does not know|stuck|never came/.test(k)); assert.deepEqual(bad, [], `seed ${seed}`); assert.ok(r.count.joins >= 2); } } finally { console.error = error; Math.random = random; }
});
