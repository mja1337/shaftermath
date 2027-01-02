import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { hurtMonster } from '../src/game/combat.js';
import { DUEL } from '../src/game/duel.js';
import { ARENA, buildArena } from '../src/game/mapgen.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const stub = () => { const log = { said: [], banners: [], died: 0 }; return { log, banner: (t) => log.banners.push(t), message: (t) => log.said.push(t), rumble() {}, changed() {}, openPanel() {}, save(h) { log.hero = JSON.parse(JSON.stringify(h)); }, died() { log.died++; }, revived() {}, hostGone() { log.gone = true; } }; };
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s, ctl = idle) => { for (let t = 0; t < s; t += 1 / 30) for (const G of all) G.update(1 / 30, ctl(G)); };
const hosting = (hc = false) => { const G = new Game(createHero('Host', 'marine', hc), stub()); G.party = new Host(G); return G; };
const join = (H, name, cls = 'marine') => {
  const hero = createHero(name, cls, H.hero.hardcore), [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, idle(H));
  const hi = b.drain().find((m) => m[0] === 'welcome'), G = new Game(hero, stub(), (g) => new Guest(g, b, hi[1])); run([H, G], 0.2); return G;
};
const duel = (all, by, seats) => { by.party.duel('ask', seats); run(all, 0.2); for (const G of all) if (G.dare) { const { id } = G.dare; G.dare = null; G.party.duel('answer', id, true); } run(all, 0.3); };
const strike = (G, seat, dmg, o = { src: 'pet' }) => hurtMonster(G, G.level.mons.find((m) => m.rival === seat && !m.pid), dmg, o);

test('the fight promoter is only in town while there is someone to fight', () => {
  const H = hosting(), here = (G) => G.level.objs.some((o) => o.npc === 'promoter'); assert.ok(!here(H)); const G = join(H, 'Ash'); assert.ok(here(H) && here(G)); G.party.close(); run([H], 0.5); assert.ok(!here(H));
});

test('a duel: challenge, accept, fight, and home again with nothing lost', () => {
  const H = hosting(true), G = join(H, 'Ash'), all = [H, G]; G.hero.stims = 4; const credits = G.hero.credits, worn = JSON.stringify(G.hero.equip);
  duel(all, H, [1]); for (const X of all) { assert.equal(X.level.floor, ARENA); assert.equal(X.duel.phase, 'count'); assert.equal(X.level.mons.length, 1); }
  assert.ok(Math.hypot(H.p.x - G.p.x, H.p.y - G.p.y) > 12, 'they start far apart'); assert.deepEqual(H.level.objs.map((o) => [o.type, o.x, o.y]), G.level.objs.map((o) => [o.type, o.x, o.y]));
  strike(H, 1, { phys: 500 }); run(all, 0.3); assert.equal(G.p.life, G.S.maxLife, 'no hits before the bell'); run(all, DUEL.count + 0.6); assert.equal(H.duel.phase, 'fight');
  strike(H, 1, { phys: 1e6 }); run(all, 0.2); assert.ok(G.p.life > G.S.maxLife * 0.7 && G.p.life < G.S.maxLife, 'one hit takes a quarter at most'); G.hero.stims = 1; G.save(); assert.equal(G.ui.log.hero.stims, 4);
  for (let i = 0; i < 4; i++) { strike(H, 1, { phys: 1e6 }); run(all, 0.1); } assert.ok(G.p.dead); run(all, 0.3); assert.equal(H.duel.winner, 0); assert.equal(G.duel.winner, 0); assert.equal(G.wins[0], 1);
  run(all, DUEL.rest + 0.5); for (const X of all) { assert.ok(X.level.town); assert.equal(X.duel, null); assert.ok(!X.p.dead); assert.equal(X.p.life, X.S.maxLife); assert.equal(X.party?.size, 2); }
  assert.ok(H.allies.some((a) => a.hero.name === 'Ash') && G.guest && G.allies.some((a) => a.hero.name === 'Host'));
  assert.equal(G.hero.stims, 4); assert.equal(G.hero.credits, credits); assert.equal(JSON.stringify(G.hero.equip), worn); assert.equal(G.hero.dead, false); assert.equal(G.hero.deaths, 0); assert.equal(G.ui.log.died, 0); assert.equal(G.bodies.length, 0);
});

test('two guests can duel while the host stays out of it, and hits only land inside the duel', () => {
  const H = hosting(), A = join(H, 'Ash'), B = join(H, 'Bo', 'engineer'), all = [H, A, B]; duel(all, A, [2]); assert.ok(H.level.town && !H.duel); assert.ok(H.ui.log.said.some((t) => /Ash and Bo are dueling/.test(t))); run(all, DUEL.count + 0.8);
  const o = A.level.objs.find((q) => q.type === 'rock'); A.live(true); A.breakProp(o); A.live(false); run(all, 0.3); assert.equal(B.level.objs.find((q) => q.i === o.i).type, 'rubble');
  B.p.safe = 0; B.S.block = 0; strike(A, 2, { phys: 300, cryo: 300 }); run(all, 0.2); assert.ok(B.p.life < B.S.maxLife); assert.ok(B.p.chill > 0); A.party.smack(0, 0, { phys: 1e6 }, 0, false); run(all, 0.2); assert.equal(H.p.life, H.S.maxLife);
  A.openBeacon(); assert.ok(!A.p.dead); A.openBeacon(); assert.ok(A.p.dead); run(all, 0.3); assert.equal(B.duel.winner, 2); run(all, DUEL.rest + 0.5); assert.ok(A.level.town && B.level.town); assert.equal(H.party.size, 3); assert.ok(A.guest && B.guest && A.party.size === 3 && B.party.size === 3);
  B.party.smack(1, 0, { phys: 1e6 }, 0, false); run(all, 0.2); assert.equal(A.p.life, A.S.maxLife, 'no fighting outside the arena');
});

test('three can fight, and it goes on until one is left', () => {
  const H = hosting(), A = join(H, 'Ash'), B = join(H, 'Bo'), all = [H, A, B]; duel(all, B, [0, 1]); run(all, DUEL.count + 0.8); for (const X of all) assert.equal(X.level.mons.length, 2);
  H.openBeacon(); H.openBeacon(); run(all, 0.3); assert.equal(A.duel.phase, 'fight'); assert.ok(A.duel.out.has(0)); B.party.link.close(); run([H, A], 0.5); assert.equal(A.duel.winner, 1); run([H, A], DUEL.rest + 0.5); assert.ok(H.level.town && !H.p.dead && A.level.town); assert.ok(H.party && A.guest && A.party.size === 2);
});

test('saying no, not answering, and calling it off all leave everyone where they were', () => {
  const H = hosting(), A = join(H, 'Ash'), all = [H, A]; H.party.duel('ask', [1]); run(all, 0.2); assert.equal(A.dare.by, 0); A.party.duel('answer', A.dare.id, false); A.dare = null; run(all, 0.2); assert.equal(H.wait, null); assert.ok(H.ui.log.said.some((t) => /Nobody took up/.test(t)));
  A.party.duel('ask', [0]); run(all, 0.2); assert.ok(H.dare && A.wait); A.party.duel('cancel', A.wait.id); run(all, 0.2); assert.ok(!H.dare && !A.wait); H.party.duel('ask', [1]); run(all, DUEL.ask + 2); assert.ok(!A.dare && !H.wait); for (const X of all) assert.ok(X.level.town);
});

test('taken from the mine, you get a free beacon back to the same spot', () => {
  const H = hosting(), A = join(H, 'Ash'), all = [H, A]; A.enter(1); run(all, 0.4); A.p.safe = 1e9; const at = [A.p.x, A.p.y], had = A.hero.beacons; duel(all, H, [1]); assert.equal(A.level.floor, ARENA); assert.equal(A.hero.beacons, had);
  assert.equal(A.portals[1].floor, 1); run(all, DUEL.count + 0.8); A.openBeacon(); A.openBeacon(); run(all, DUEL.rest + 1); assert.ok(A.level.town); A.interact(A.level.objs.find((o) => o.type === 'portal' && o.seat === 1)); run(all, 0.4); assert.equal(A.level.floor, 1); assert.ok(Math.hypot(A.p.x - at[0], A.p.y - at[1]) < 2);
});

test('leaving in the middle of a duel loses nothing', () => {
  const H = hosting(), A = join(H, 'Ash'), all = [H, A]; A.hero.stims = 5; duel(all, H, [1]); run(all, DUEL.count + 0.8); A.hero.stims = 0; H.hero.cells = 0; H.party.close(); run([A], 0.3); assert.ok(A.ui.log.gone); assert.equal(A.hero.stims, 5); assert.ok(H.level.town && !H.duel && !H.p.dead);
});

test('the arena is fair and open: the same cover on every side, and room to start', () => {
  for (let s = 1; s < 60; s++) {
    const L = buildArena(s), at = new Set(L.objs.map((o) => `${o.type}${o.x},${o.y}`)); for (const o of L.objs) assert.ok(at.has(`${o.type}${32 - o.y},${o.x}`));
    const seen = new Set([16 * 32 + 16]), q = [...seen]; while (q.length) { const c = q.pop(); for (const n of [c - 1, c + 1, c - 32, c + 32]) if (L.tiles[n] && !L.block[n] && !seen.has(n)) { seen.add(n); q.push(n); } }
    for (const n of [2, 3, 4]) for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832 + 0.785, x = 16 + Math.cos(a) * L.ring, y = 16 + Math.sin(a) * L.ring; assert.ok(L.tiles[(y | 0) * 32 + (x | 0)]); }
    assert.ok(seen.size > 300, `${s}: ${seen.size}`);
  }
});
// The answer to a challenge went missing for a day, because something the page remembers was given the same name as what sends it
test('nothing an object remembers has the same name as something it does', () => {
  const root = new URL('../src/', import.meta.url), files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js')); let seen = 0;
  for (const f of files) for (const [, name, body] of readFileSync(new URL(f, root), 'utf8').matchAll(/^(?:export )?(?:default )?class (\w+)[^\n{]*\{\r?\n([\s\S]*?)^\}/gm)) {
    const does = new Set([...body.matchAll(/^  (?:async )?(\w+)\([^\r\n]*\) \{/gm)].map((m) => m[1])), keeps = new Set([...body.matchAll(/\bthis\.(\w+) (?:=|\|\|=|\?\?=) /g)].map((m) => m[1])); seen++;
    for (const [, list] of body.matchAll(/Object\.assign\(this, \{([\s\S]*?)\}\);/g)) for (const m of list.matchAll(/(?:^|, |\{ )\s*(\w+)(?=[:,]| *$)/g)) keeps.add(m[1]);
    assert.deepEqual([...does].filter((k) => keeps.has(k)), [], `${name} in ${f}`);
  }
  assert.ok(seen > 20, `looked at ${seen}`); const ui = readFileSync(new URL('ui/ui.js', root), 'utf8'); assert.ok(ui.split('this.answerDuel(').length > 4); assert.match(ui, /^  answerDuel\(yes\) \{/m);
});
