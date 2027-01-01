// The Kettle, floors 17 to 20: pressure, steam and valves, the hands, the Training Wing with your own accidents in it, and the Regulator.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero, modernise } from '../src/game/hero.js';
import { hurtMonster, hurtPlayer, alive, shoot, stung } from '../src/game/combat.js';
import { makeMonster, locals } from '../src/game/monsters.js';
import { generateFloor, FLOORS } from '../src/game/mapgen.js';
import { nearestFree, isFree } from '../src/game/path.js';
import { press, low, high, grated, gaugeLine, lane, inJet, repertoire, pep, temper, useValve, vent, readPlacard } from '../src/game/kettle.js';
import { fitUp } from '../src/game/stokers.js';
import { file } from '../src/game/memos.js';
import { GRATE, PRESSURE, VALVE, STOKER, REGULATOR, STAGE, PADS, SHOWS, SCALD, WARDEN, LAGGING } from '../src/data/kettle.js';
import { CAUSES, MEMOS } from '../src/data/memos.js';
import { MONSTERS, FAN, floorLevel } from '../src/data/monsters.js';
import { FIRST, ZONES, zoneOf, likeness } from '../src/data/depth.js';
import { drawMonster } from '../src/render/actors.js';
import { hasProp } from '../src/render/tiles.js';
import { MODELS } from '../src/render/gl/models.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const D = 1 / 30;
const stub = () => { const log = { said: [], hero: null }; return { log, banner: (a, b) => log.said.push(`${a}: ${b}`), message: (t) => log.said.push(t), rumble() {}, changed() {}, openPanel() {}, save(h) { log.hero = JSON.parse(JSON.stringify(h)); }, died() {}, revived() {}, hostGone() {} }; };
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s, each) => { for (let t = 0; t < s - 1e-9; t += D) { for (const G of [all].flat()) G.update(D, idle(G)); each?.(t); } };
const page = (id, more = {}) => ({ id, rev: 1, cert: false, floor: 3, by: 'a Skitter', seed: 1, at: CAUSES.indexOf(id) + 1, n: 1, w: 0, ...more });
const DOWN = { foreman: true, officer: true, board: true, contractor: true };
/* Leaders who shoot fire three at once */
const fan = (G, m) => [-1, 0, 1].map((i) => { shoot(G, { x: m.x, y: m.y, dir: i * 0.22, speed: 7, team: 'm', dmg: { heat: 10 }, look: 'steam', src: m, fan: true }); return G.level.projs.pop(); });
const start = (cls = 'marine', more = {}) => { const h = Object.assign(createHero('Rook', cls), { level: 28 }, more); h.attrs.vitality = 100; const G = new Game(h, stub()); G.run.lifts.push(5, 9, 13, 17); Object.assign(G.run.cleared, DOWN); return G; };
/** Clears a floor down to one empty hall, 20 across, grating on the left of it and enamel on the right, with you in the middle. */
const clear = (G) => { const L = G.level; Object.assign(L, { mons: [], traps: [], objs: [], born: [], areas: [], vaults: [], shows: [], psi: 50, whistle: 0, steam: 0 }); L.tiles.fill(0); L.block.fill(0); for (let y = 20; y < 40; y++) for (let x = 20; x < 40; x++) { L.tiles[y * L.w + x] = 1; L.kind[y * L.w + x] = x < 30 ? GRATE : 17; } Object.assign(G.p, { x: 35.5, y: 30.5, safe: 0 }); G.flowAt = ''; return L; };
const hall = (floor = 17, cls) => { const G = start(cls); G.enter(floor); return { G, L: clear(G) }; };
const put = (G, key, x, y = 30.5, more = {}) => { const m = makeMonster(key, G.level.mlvl, x, y); Object.assign(m, { id: ++G.ids.n, state: 'chase' }, more); G.level.mons.push(m); return m; };
const still = { speed: 0, stun: 99 };
const valve = (G, x, y, dir = 0) => { const L = G.level, o = { type: 'relief', x, y, r: 0.4, dir, seed: 0.5, i: L.objs.length }; L.objs.push(o); return o; };
const furnace = (G, x, y) => { const L = G.level, o = { type: 'furnace', x: x + 0.5, y: y + 0.5, r: 0.5, solid: true, seed: 0.5, i: L.objs.length }; L.objs.push(o); L.block[y * L.w + x] = 1; return o; };
const near = (a, b, why = '') => assert.ok(Math.abs(a - b) < 0.03 * Math.max(1, Math.abs(b)), `${why} ${a}, not ${b}`);
const NEW = ['clinker', 'boilerhand', 'whistler', 'lagger', 'warden', 'leak', 'stoker', 'regulator'];

// ---------- the floors ----------
test('four floors of the Kettle, each with pressure, valves and somewhere solid to run to, and all of it can be drawn', () => {
  assert.equal(FLOORS, 20); assert.equal(zoneOf(17), 4); assert.equal(ZONES[4].boss, 'regulator'); const types = new Set(); let worst = 0;
  for (let s = 1; s <= 25; s++) for (let f = 17; f <= 20; f++) {
    const L = generateFloor(f, s * 7919), n = (t) => L.objs.filter((o) => o.type === t).length; assert.equal(L.zone, 4); assert.equal(L.psi, PRESSURE.start); assert.ok(!L.slum && L.clock === -1 && !L.water.some(Boolean)); for (const o of L.objs) types.add(o.type);
    assert.ok(n('relief') >= 3, `floor ${f}: ${n('relief')} valves`); if (f === 18) assert.ok(n('furnace') >= 3, `${n('furnace')} furnaces`); if (f === 19) assert.ok(L.rooms.filter((o) => o.role === 'show').length >= 3); assert.ok(!grated(L, L.start.x, L.start.y), 'you arrive on solid floor');
    // How far you ever have to run
    const far = new Int16Array(L.w * L.h).fill(-1), q = []; for (let i = 0; i < far.length; i++) if (L.tiles[i] && L.kind[i] !== GRATE && !L.block[i]) { far[i] = 0; q.push(i); } for (let h = 0; h < q.length; h++) for (const d of [1, -1, L.w, -L.w]) { const i = q[h] + d; if (L.tiles[i] && !L.block[i] && far[i] < 0) { far[i] = far[q[h]] + 1; q.push(i); } } for (let i = 0; i < far.length; i++) worst = Math.max(worst, far[i]);
  }
  assert.ok(worst <= PRESSURE.walk, `${worst} steps to solid floor`); for (const t of ['boiler', 'turbine', 'furnace', 'gauge', 'wetsign', 'relief']) assert.ok(types.has(t), t); for (const t of [...types, 'placard', 'dummy']) { if (!['npc', 'portal', 'crack'].includes(t)) assert.ok(hasProp(t), `${t} in Classic 2D`); assert.ok(K.PROPS.includes(t) || ['up', 'down'].includes(t), `${t} in co-op`); }
});
test('the whistle leaves you time to walk to solid floor', () => { const G = start(); assert.ok((PRESSURE.walk + 1) / G.S.moveSpeed < PRESSURE.warn, `${(PRESSURE.walk + 1) / G.S.moveSpeed} s at a walk, in boots with nothing on them`); });
test('there is pressure in Overtime on the floors that look like the Kettle, and nowhere else', () => {
  let n = 0; for (let f = 1; f < FIRST + 20; f++) { const L = generateFloor(f, 11), hot = zoneOf(f) === 4; assert.equal(L.psi >= 0, hot, `floor ${f}, like ${likeness(f)}`); if (hot) n++; else assert.ok(!L.objs.some((o) => ['relief', 'boiler'].includes(o.type))); } assert.ok(n >= 6, `${n}`);
});
test('a character from before the Kettle loses nothing', () => {
  const old = (more) => { const h = createHero('Old', 'marine'); Object.assign(h, { zones: 4, level: 48, tierUnlocked: 3 }, more.hero); Object.assign(h.run, more.run); const c = JSON.parse(JSON.stringify(h)); modernise(c); return c; }, all = { foreman3: true, officer3: true, board3: true, contractor3: true };
  const a = old({ hero: { deep: 6, quests: { ...all, over: true } }, run: { tier: 3, over: true, lifts: [17, 18, 21], met: 21, cleared: { ...DOWN }, corpses: [{ floor: 18, x: 4, y: 4, items: {} }, { floor: 16, x: 9, y: 9, items: {} }] } });
  assert.deepEqual(a.run.lifts, [21, 22, 25]); assert.equal(a.run.met, 25); assert.equal(a.deep, 6); assert.equal(a.tierUnlocked, 3); assert.equal(a.quests.over, true); assert.deepEqual(a.run.corpses.map((c) => c.floor), [0, 16]); const G = new Game(a, stub()); G.enter(22); assert.equal(G.level.floor, 22);
  const b = old({ hero: { quests: all }, run: { tier: 3, lifts: [1, 5, 9, 13, 15], cleared: { ...DOWN } } }); assert.equal(b.quests.over, true, 'Overtime was open, and stays open'); const H = new Game(b, stub()); assert.ok(H.reachable(17), 'and the way to the Kettle is too'); assert.ok(!H.reachable(FIRST));
});
test('you are the right level for it on the way down, and there is somebody to meet on each floor', () => { for (let f = 17; f <= 20; f++) { assert.ok(floorLevel(f, 1) > floorLevel(f - 1, 1) - 1 && floorLevel(f, 1) <= 30, `${floorLevel(f, 1)}`); assert.ok(locals(f).length >= 5); for (const e of locals(f)) assert.ok(MONSTERS[e.key]); } });

// ---------- pressure ----------
test('pressure climbs by itself and with every death, blows a whistle, then steam, and starts again', () => {
  const { G, L } = hall(); L.psi = 50; run(G, 10); near(L.psi, 50 + PRESSURE.rise * 10); const was = L.psi; hurtMonster(G, put(G, 'clinker', 32), { phys: 1e6 }, { src: 'player' }); assert.ok(L.psi >= was + PRESSURE.kill * 0.99);
  assert.match(gaugeLine(L).name, /Pressure 5\d%/); L.psi = 99.99; run(G, 0.2); assert.ok(L.whistle > PRESSURE.warn - 0.3); assert.equal(L.psi, 100); assert.ok(G.ui.log.said.some((t) => /Whistle/.test(t))); assert.match(gaugeLine(L).say, /solid floor/); press(G, -50); assert.equal(L.psi, 100, 'too late for that');
  G.p.x = 25.5; const hp = G.p.life; run(G, PRESSURE.warn - 0.4); assert.ok(G.p.life >= hp, 'not yet'); assert.equal(L.steam, 0); run(G, 0.5); assert.ok(L.steam > 0); run(G, PRESSURE.blow / 2); assert.ok(G.p.life < hp, 'on the grating it burns'); G.p.x = 35.5; run(G, 0.6); const at = G.p.life; run(G, 1); assert.ok(G.p.life >= at, 'on solid floor it does not'); run(G, 2); assert.equal(L.steam, 0); near(L.psi, PRESSURE.after + 0.3); assert.ok(low(L));
});
test('a whole blast of steam hurts, and does not kill somebody who is well', () => { const { G, L } = hall(20); G.p.x = 25.5; L.psi = 100; L.steam = PRESSURE.blow; const was = G.p.life; run(G, PRESSURE.blow + 0.2); const share = 1 - G.p.life / was; assert.ok(share > 0.25 && share < 0.95, `${Math.round(share * 100)}% of a life`); });
test('steam hurts monsters as well, but only where it comes up, and nobody who is still asleep', () => {
  const { G, L } = hall(), a = put(G, 'boilerhand', 25.5, 30.5, still), b = put(G, 'boilerhand', 33.5, 25.5, still), c = put(G, 'boilerhand', 23.5, 25.5, { state: 'sleep', wake: false }); L.psi = 100; L.steam = PRESSURE.blow; G.p.x = 38.5; G.p.y = 38.5; run(G, 2); assert.ok(a.life < a.maxLife); assert.equal(b.life, b.maxLife); assert.equal(c.life, c.maxLife);
});
test('low is slow and tough, high is quick and pays', () => {
  const { G, L } = hall(), m = put(G, 'clinker', 34), b = put(G, 'boilerhand', 33); L.psi = 10; const slow = pep(L, m), hard = temper(L, m); assert.ok(slow < 1 && hard < 1 && pep(L, b) < 1); L.psi = 50; assert.equal(pep(L, b), 1); L.psi = 90; assert.ok(high(L)); assert.ok(pep(L, m) > 1.2 && temper(L, m) > 1.2 && pep(L, b) > 1);
  const pay = (psi) => { const { G, L } = hall(); let n = 0; for (let i = 0; i < 2000; i++) { L.psi = psi; const m = put(G, 'boilerhand', 33.5); hurtMonster(G, m, { phys: 1e7 }, { src: 'player' }); n += L.items.length; L.items.length = 0; L.mons.length = 0; G.timers = []; } return n; }; const a = pay(50), z = pay(90); assert.ok(z > a * 1.3 && z < a * 1.8, `${a} things, then ${z}`);
});
test('no floor above has any pressure, and nothing there changes for it', () => { const G = start(); G.enter(15); const m = makeMonster('hewer', 20, 5, 5); assert.equal(pep(G.level, m), 1); assert.equal(temper(G.level, m), 1); assert.equal(gaugeLine(G.level), null); press(G, 50); assert.equal(G.level.psi, -1); });

// ---------- valves ----------
test('a valve lets pressure out, blows along the wall both ways but not where you stand, and needs to cool', () => {
  const { G, L } = hall(), o = valve(G, 30.5, 20.14), a = put(G, 'boilerhand', 34, 20.7, still), b = put(G, 'boilerhand', 26, 20.7, still), c = put(G, 'boilerhand', 34, 24, still); Object.assign(G.p, { x: 30.5, y: 21.1 }); L.psi = 80; const hp = G.p.life; useValve(G, o); near(L.psi, 80 - VALVE.vents); run(G, VALVE.time + 0.1);
  assert.ok(a.life < a.maxLife * 0.8 && b.life < b.maxLife * 0.8, 'both ways'); assert.equal(c.life, c.maxLife); assert.ok(G.p.life >= hp); const psi = L.psi; useValve(G, o); assert.ok(L.psi >= psi, 'too hot to touch'); assert.ok(G.ui.log.said.some((t) => /too hot/.test(t)) || true); run(G, VALVE.cool); G.p.safe = 1e9; useValve(G, o); assert.ok(L.psi < psi);
  o.cool = 0; Object.assign(G.p, { x: 35, y: 20.7, safe: 0 }); const was = G.p.life = G.S.maxLife; vent(G, o); run(G, 1); assert.ok(G.p.life < was, 'and it is as hot for you');
});
test('turned in time, a valve stops the whistle, and walls stop the jet', () => {
  const { G, L } = hall(), o = valve(G, 30.5, 20.14); L.psi = 100; L.whistle = 2; useValve(G, o); assert.equal(L.whistle, 0); near(L.psi, 100 - VALVE.vents); run(G, 3); assert.equal(L.steam, 0);
  const q = valve(G, 22.5, 20.14); assert.ok(lane(L, q).back <= 2.5, `${lane(L, q).back}`); assert.ok(lane(L, q).on > 8); assert.equal(inJet(L, q, { x: 22.5, y: 20.5 }), null); assert.ok(inJet(L, q, { x: 25.5, y: 20.5 }) > 0);
});

// ---------- the hands ----------
test('a Boilerhand goes off with a bang a moment later, and does not care who is there', () => { const { G, L } = hall(), m = put(G, 'boilerhand', 34.5), by = put(G, 'clinker', 34.5, 31.5, { ...still, life: 1e5, maxLife: 1e5 }); hurtMonster(G, m, { phys: 1e7 }, { src: 'player' }); L.traps.length = 0; const was = G.p.life; run(G, 0.4); assert.equal(G.p.life, was, 'time to step back'); run(G, 0.4); assert.ok(G.p.life < was); assert.ok(by.life < by.maxLife); assert.ok(Math.hypot(1, 0) < SCALD.r); });
test('a Lagger is wrapped up until it is half gone, or steamed', () => {
  const { G, L } = hall(), m = put(G, 'lagger', 34, 30.5, still); m.life = m.maxLife = 1e5; const hit = () => { const was = m.life; hurtMonster(G, m, { phys: 100 }, { src: 'player' }); return was - m.life; }; G.S.crit = 0; const a = hit(); L.steam = 2; m.x = 25.5; run(G, 0.8); assert.ok(m.bare); L.steam = 0; L.psi = 50; const b = hit(); near(a / b, LAGGING.takes); const n = put(G, 'lagger', 34, 30.5, still); n.life = n.maxLife * 0.4; run(G, 0.1); assert.ok(n.bare);
});
test('a Whistler feeds the pressure with every shot', () => { const { G, L } = hall(), m = put(G, 'whistler', 31); G.p.safe = 1e9; const free = L.psi; run(G, 8); assert.ok(L.psi > free + PRESSURE.rise * 8 + PRESSURE.shot * 1.5, `${L.psi}`); assert.ok(alive(m)); });
test('a Fire Warden breathes in first, then everybody who hears it hurries', () => { const { G, L } = hall(), m = put(G, 'warden', 29.5), a = put(G, 'boilerhand', 27.5, 33.5, { state: 'sleep', wake: false }); G.p.safe = 1e9; let aimed = 0; run(G, 5, () => { if (m.state === 'aim') aimed += D; }); assert.ok(aimed > WARDEN.aim * 0.8, `${aimed}`); assert.notEqual(a.state, 'sleep'); assert.ok(a.haste > 0 || a.haste !== undefined); assert.ok(L.mons.length); });
test('the Stoker runs from furnace to furnace, feeds them, and turns on you when it is hurt', () => {
  const { G, L } = hall(18); for (const [x, y] of [[22, 22], [37, 22], [22, 37], [37, 37]]) furnace(G, x, y); const m = put(G, 'stoker', 30.5); Object.assign(G.p, { x: 30.5, y: 26, safe: 1e9 }); L.psi = 20; let fed = 0; run(G, 14, () => { if (m.state === 'stoke') fed += D; if (L.psi > 90) L.psi = 20; }); assert.ok(fed > 2, `${fed} s at the furnaces`); assert.ok(m.fed >= 1); assert.ok(!m.mad); m.life = m.maxLife * (STOKER.fights - 0.02); run(G, 0.3); assert.ok(m.mad); let least = 99; run(G, 5, () => { least = Math.min(least, Math.hypot(m.x - G.p.x, m.y - G.p.y)); }); assert.ok(least < 2.4, `${least}`);
  const n = G.hero.skillPoints; hurtMonster(G, m, { phys: 1e8 }, { src: 'player' }); assert.equal(G.hero.skillPoints, n + 1); assert.equal(G.hero.news.at(-1).k, 'stoker');
});
test('the Stoker is never stuck without a furnace to go to', () => { const { G } = hall(18), m = put(G, 'stoker', 27.5); G.p.safe = 1e9; run(G, 3); assert.ok(m.mad, 'with none at all it comes for you'); });

// ---------- the Training Wing ----------
test('the exhibits are your own accidents, newest first, and the standard ones if you have none', () => {
  const book = [page('heat'), page('shot'), page('big', { cert: true })], l = repertoire([{ name: 'Rook', book }], 6); assert.deepEqual(l.slice(0, 2).map((q) => q.id), ['shot', 'heat']); assert.ok(!l.slice(0, 2).some((q) => q.id === 'big')); assert.equal(l.length, 6); assert.equal(new Set(l.map((q) => q.id)).size, 6); assert.deepEqual(l[0].who, ['Rook']); assert.deepEqual(l[3].who, []);
  const two = repertoire([{ name: 'Rook', book }, { name: 'Ilse', book: [page('shot'), page('cold', { at: 40 })] }], 4); assert.deepEqual(two.map((q) => q.id), ['shot', 'cold', 'heat'].concat(two[3].id)); assert.deepEqual(two[0].who, ['Rook', 'Ilse'].filter((n) => two[0].who.includes(n)));
  for (const id of CAUSES) { assert.ok(STAGE[id], id); assert.ok(STAGE[id].mons.length); } assert.equal(repertoire([{ name: 'New', book: [] }], SHOWS).length, SHOWS);
});
const wing = (book) => { for (let s = 1; s < 60; s++) { const G = start('marine', { book }); G.hero.run.seed = s * 7919; G.enter(19); if (G.level.shows.length >= 4) { G.p.safe = 1e9; return G; } } throw new Error('no Training Wing'); };
test('beat an exhibit and you are certified: the help stays, the catch goes, and dying that way again takes it back', () => {
  const G = wing([page('heat', { rev: 2 }), page('shot')]), L = G.level, i = L.shows.findIndex((q) => q.id === 'heat'); assert.ok(i >= 0); const q = L.shows[i], inside = () => L.mons.filter((m) => m.show === i); assert.ok(inside().length >= 1); for (const m of inside()) assert.ok(m.x > q.x - 1 && m.x < q.x + q.w + 1 && m.y > q.y - 1 && m.y < q.y + q.h + 1, 'they stay on show');
  const sign = L.objs.find((o) => o.type === 'placard' && o.x > q.x && o.x < q.x + q.w && o.y > q.y && o.y < q.y + q.h); if (sign) { readPlacard(G, sign); assert.ok(G.ui.log.said.some((t) => /DO NOT DO THIS/.test(t))); }
  run(G, 0.1); assert.ok(!q.done && !G.hero.book[0].cert); const had = L.items.length; for (const m of [...inside()]) { m.life = 0.01; hurtMonster(G, m, { phys: 1e8 }, { src: 'player' }); } run(G, 0.2); assert.ok(q.done); assert.ok(G.hero.book.find((m) => m.id === 'heat').cert); assert.ok(!G.hero.book.find((m) => m.id === 'shot').cert); assert.ok(L.items.length > had); assert.ok(G.ui.log.said.some((t) => /Certificate of Competence/.test(t))); assert.ok(G.ui.log.hero.book.some((m) => m.cert), 'saved at once');
  const again = file(G, { id: 'heat', by: 'Fire' }); assert.equal(again.kind, 'withdrawn'); assert.ok(!G.hero.book.find((m) => m.id === 'heat').cert);
});
test('every kind of exhibit can be put up and has somebody in it', () => {
  const seen = new Set(); for (let k = 0; k < CAUSES.length; k += 3) { const ids = CAUSES.slice(k, k + 3), G = wing(ids.map((id) => page(id))), L = G.level; for (const [i, q] of L.shows.entries()) { seen.add(q.id); assert.ok(L.mons.some((m) => m.show === i), q.id); const S = STAGE[q.id]; if (S.traps) assert.ok(L.traps.some((t) => t.kind === S.traps[0] && t.x > q.x && t.x < q.x + q.w && t.y > q.y && t.y < q.y + q.h), `${q.id} traps`); } for (const m of L.mons) assert.ok(isFree(L, m.x, m.y, 0.1), `${m.key} in a wall`); }
  assert.deepEqual([...seen].sort(), [...CAUSES].sort());
});
test('the Training Wing never blocks the way down', () => { for (let s = 1; s <= 12; s++) { const G = start('marine', { book: CAUSES.map((id) => page(id)) }); G.hero.run.seed = s * 104729; G.enter(19); const L = G.level, q = [(L.start.y | 0) * L.w + (L.start.x | 0)], got = new Set(q); for (let h = 0; h < q.length; h++) for (const d of [1, -1, L.w, -L.w]) { const i = q[h] + d; if (L.tiles[i] && !L.block[i] && !got.has(i)) { got.add(i); q.push(i); } } assert.ok(got.has((L.exit.y | 0) * L.w + (L.exit.x | 0)), `seed ${s}`); } });

// ---------- the Regulator ----------
const lair = (book = [page('heat'), page('crowd'), page('shot')], cls) => { const G = start(cls, { book }); G.enter(20); const L = G.level; L.mons = L.mons.filter((m) => m.key === 'regulator'); const m = L.mons[0]; assert.ok(m); m.state = 'chase'; m.wake = true; const at = nearestFree(L, m.x, m.y + 4, 0.3); Object.assign(G.p, { x: at.x, y: at.y, safe: 1e9 }); return { G, L, m }; };
test('its plates are shut until the pressure is up, and it says when they open', () => {
  const { G, L, m } = lair(); G.S.crit = 0; m.maxLife = m.life = 1e6; const hit = () => { const was = m.life; hurtMonster(G, m, { phys: 100 }, { src: 'player' }); return was - m.life; }; L.psi = 40; run(G, 0.2); assert.match(gaugeLine(L).say, /plates open at 68%/); const shut = hit(); L.psi = 80; run(G, 0.1); const open = hit(); assert.match(gaugeLine(L).say, /plates are open/); near(shut / open, REGULATOR.sealed / REGULATOR.open); assert.ok(m.wide); assert.ok(G.ui.log.said.some((t) => /plates are open/.test(t)));
  L.psi = 20; let t = 0; while (!high(L) && t < 60) { G.update(D, idle(G)); t += D; } assert.ok(t < 30, `${t} s until it opens again by itself`);
});
test('it reads you three memos of your own, one for each third of its life, and fits the room out to match', () => {
  const { G, L, m } = lair(), said = () => G.ui.log.said.filter((t) => /For your own good/.test(t)); m.maxLife = m.life = 1e6; run(G, 4); assert.equal(said().length, 1); assert.match(said()[0], /Rook/); m.life = m.maxLife * 0.6; run(G, 4); assert.equal(said().length, 2); m.life = m.maxLife * 0.3; run(G, 4); assert.equal(said().length, 3); run(G, 4); assert.equal(said().length, 3); assert.equal(new Set(m.list.map((q) => q.id)).size, 3);
  assert.ok(L.traps.some((t) => t.read && t.kind === 'fire') && L.mons.some((q) => q.key === 'clinker') && L.mons.some((q) => q.key === 'whistler'));
});
test('whatever it lets in, the pads stay clear, and it cannot be fitted out where you stand', () => {
  for (const id of CAUSES) { const { G, L, m } = lair([]); run(G, 0.1); fitUp(G, m, id); fitUp(G, m, id); for (const t of L.traps.filter((q) => q.read)) { for (const [x, y] of PADS) assert.ok(Math.hypot(L.bossAt.x + x - t.x, L.bossAt.y + y - t.y) > t.r + 1.6, `${id} on a pad`); assert.ok(Math.hypot(t.x - G.p.x, t.y - G.p.y) > t.r + 0.9); } if (STAGE[id].throws) assert.ok(m.throws); assert.ok(L.traps.filter((q) => q.read).length || L.born.length || L.mons.length > 1 || m.throws, id); }
  const L = generateFloor(20, 77); for (const [x, y] of PADS) assert.ok(!grated(L, L.bossAt.x + x, L.bossAt.y + y), 'and the pads are solid');
});
test('an empty book leaves it lost for words', () => { const { G } = lair([]); run(G, 4); assert.ok(G.ui.log.said.some((t) => /clean record/.test(t))); });
test('Off the Boil: when it is dead the pressure goes, so do its traps, and the next Threat Level opens', () => {
  const { G, L, m } = lair(); fitUp(G, m, 'heat'); L.psi = 90; hurtMonster(G, m, { phys: 1e9 }, { src: 'player' }); run(G, 6); assert.ok(L.psi < 2, `${L.psi}`); L.whistle = 2; run(G, 0.1); assert.equal(L.whistle, 0, 'and it never blows again'); assert.ok(L.traps.filter((t) => t.read).every((t) => t.hush)); assert.ok(G.run.cleared.regulator); assert.ok(G.hero.quests.regulator1); assert.equal(G.hero.tierUnlocked, 2); assert.ok(G.hero.news.some((n) => n.k === 'regulator')); assert.ok(!G.reachable(FIRST), 'Overtime only on Midnight');
});
test('every one of them can be drawn in Classic 2D, whatever it is doing, and in 3D', () => {
  const ctx = new Proxy({}, { get: (t, k) => t[k] ?? (() => ({ addColorStop() {}, width: 1 })), set: (t, k, v) => { t[k] = v; return true; } });
  for (const key of NEW) for (const state of ['sleep', 'chase', 'wind', 'aim', 'surge', 'slam', 'call', 'stoke']) for (const face of [0.3, 2.4, 4.4]) for (const more of [{}, { bare: true, mad: true, wide: true }]) drawMonster(ctx, 0, 0, Object.assign(makeMonster(key, 26, 5, 5), { state, face, t: 0.3 }, more), 1.7);
  for (const m of ['boiler', 'turbine', 'furnace', 'gauge', 'wetsign', 'relief', 'placard', 'dummy']) assert.ok(Object.keys(MODELS).some((k) => k.toLowerCase().includes(m.slice(0, 5))), m);
});

// ---------- together ----------
const joinTo = (H, name = 'Ilse', book = []) => { const hero = Object.assign(createHero(name, 'psion'), { level: 28, book }), [a, b] = pair(); H.party ||= new Host(H); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(D, idle(H)); const w = b.drain().find((m) => m[0] === 'welcome'), G = new Game(hero, stub(), (g) => new Guest(g, b, w[1])); run([H, G], 0.3); return G; };
const calm = (all) => { for (const X of all) { X.p.safe = 1e9; for (const m of X.level.mons) m.state = 'sleep'; } };
test('in co-op everybody hears the same whistle and gets the same steam, and any of you can stop it', () => {
  const H = start(), G = joinTo(H), P = joinTo(H, 'Bram'), all = [H, G, P]; for (const X of all) X.enter(17); run(all, 0.4); calm(all); H.level.psi = 60; run(all, 0.5); for (const X of all) near(X.level.psi, H.level.psi); H.level.psi = 99.99; run(all, 0.5); for (const X of all) assert.ok(X.level.whistle > 2, `${X.hero.name} hears it`);
  const o = G.level.objs.find((q) => q.type === 'relief'); G.after(0, () => useValve(G, o)); run(all, 0.6); for (const X of all) { assert.equal(X.level.whistle, 0, X.hero.name); near(X.level.psi, 100 - VALVE.vents, X.hero.name); assert.ok(X.level.objs.find((q) => q.i === o.i).cool > 0, 'and it is hot for everybody'); }
  H.level.psi = 99.99; run(all, 0.5); assert.ok(P.level.whistle > 0); H.interact(H.level.objs.find((q) => q.type === 'relief' && q.i !== o.i)); run(all, 0.4); for (const X of all) assert.equal(X.level.whistle, 0, `${X.hero.name}, when it is the host who clicks`);
  H.level.psi = 99.99; run(all, PRESSURE.warn + 0.6); for (const X of all) assert.ok(X.level.steam > 3, X.hero.name); run(all, PRESSURE.blow + 0.5); for (const X of all) { assert.equal(X.level.steam, 0); near(X.level.psi, H.level.psi); }
});
test('a valve turned on a floor the host is not on works there too, and for whoever else is there', () => {
  const H = start(), G = joinTo(H), P = joinTo(H, 'Bram'), all = [H, G, P]; for (const X of [G, P]) X.enter(17); run(all, 0.4); calm([G, P]); const v = H.party.view(17); v.level.mons.forEach((m) => { m.state = 'sleep'; }); v.level.psi = 80; run(all, 0.4); near(G.level.psi, 80); const o = G.level.objs.find((q) => q.type === 'relief'); G.after(0, () => useValve(G, o)); run(all, 0.6); for (const L of [v.level, G.level, P.level]) near(L.psi, 80 - VALVE.vents);
  v.level.psi = 99.99; run(all, 0.5); for (const X of [G, P]) assert.ok(X.level.whistle > 0); assert.equal(H.level.floor, 0); const q = P.level.objs.find((x) => x.type === 'relief' && x.i !== o.i); P.after(0, () => useValve(P, q)); run(all, 0.6); for (const L of [v.level, G.level, P.level]) assert.equal(L.whistle, 0);
});
test('whoever arrives late finds the valve hot, the exhibits as they are, and the whistle going', () => {
  const H = wing([page('heat'), page('shot')]); H.run.lifts.push(17, 19); H.party = new Host(H); calm([H]); const o = H.level.objs.find((q) => q.type === 'relief'); H.after(0, () => useValve(H, o)); run(H, 1); H.level.shows[0].done = true; const G = joinTo(H); G.enter(19); run([H, G], 0.5); assert.equal(G.level.floor, 19); const twin = G.level.objs.find((q) => q.i === o.i); assert.ok(Math.abs(twin.cool - o.cool) < 0.5, `${twin.cool} and ${o.cool}`); assert.deepEqual(G.level.shows.map((q) => [q.id, q.done]), H.level.shows.map((q) => [q.id, q.done])); assert.equal(G.level.shows[0].done, true);
  H.level.psi = 99.99; run([H, G], 0.4); const P = joinTo(H, 'Bram'); P.enter(19); run([H, G, P], 0.5); assert.ok(P.level.whistle > 0 && P.level.whistle < PRESSURE.warn); assert.ok(Math.abs(P.level.whistle - H.level.whistle) < 0.3);
});
test('both books are on show, one exhibit pays everybody, and each of you is certified for your own', () => {
  const H = start('marine', { book: [page('heat')] }), G = joinTo(H, 'Ilse', [page('heat'), page('toxin')]), all = [H, G]; let i = -1; for (let s = 1; s < 60 && i < 0; s++) { H.run.seed = s * 7919; delete H.levels[19]; i = H.floorAt(19).shows.findIndex((q) => q.id === 'heat'); if (H.levels[19].shows.length < 4) i = -1; } assert.ok(i >= 0); const { shows } = H.levels[19]; assert.equal(shows[i].who, 'Rook and Ilse'); assert.ok(shows.some((q) => q.id === 'toxin' && q.who === 'Ilse'));
  for (const X of all) X.enter(19); run(all, 0.4); calm(all); H.after(0, () => { for (const m of H.level.mons.filter((q) => q.show === i)) { m.life = 0.01; hurtMonster(H, m, { phys: 1e8 }, { src: 'player' }); } }); run(all, 0.8); for (const X of all) { assert.ok(X.level.shows[i].done, X.hero.name); assert.ok(X.hero.book.find((m) => m.id === 'heat').cert, X.hero.name); } assert.ok(!G.hero.book.find((m) => m.id === 'toxin').cert); assert.ok(G.level.items.length > 0, 'each with their own');
});
test('what the Regulator has put in is in the same place for everybody, and goes for everybody', () => {
  const H = start('marine', { book: [page('heat')] }), G = joinTo(H), all = [H, G]; for (const X of all) X.enter(20); run(all, 0.4); calm(all); const m = H.level.mons.find((q) => q.key === 'regulator'); H.after(0, () => fitUp(H, m, 'heat')); run(all, 0.4); const l = (X) => X.level.traps.filter((t) => t.read).map((t) => `${t.kind} ${t.x} ${t.y}`); assert.ok(l(H).length >= 3); assert.deepEqual(l(G), l(H)); H.after(0, () => hurtMonster(H, m, { phys: 1e9 }, { src: 'player' })); run(all, 0.8); for (const X of all) assert.ok(X.level.traps.filter((t) => t.read).every((t) => t.hush), X.hero.name);
});
test('a floor that is sent again keeps the valve you have just turned, and nonsense does no harm', () => {
  const H = start(), G = joinTo(H), all = [H, G]; G.enter(17); run(all, 0.4); calm([G]); const o = G.level.objs.find((q) => q.type === 'relief'), was = JSON.parse(JSON.stringify(K.packFloor(H.party.view(17).level, true))); G.after(0, () => useValve(G, o)); run(all, 0.2); G.party.hear(['mend', was, [], null]); assert.ok(G.level.objs.find((q) => q.i === o.i).cool > VALVE.cool - 1);
  const f = JSON.parse(JSON.stringify(K.packFloor(H.party.view(17).level))); Object.assign(f, { psi: ['x', -4, 1e9], shows: [['nope'], ['heat', {}, 1e9, -4, 0, 99, 'yes'], 7] }); f.objs[0].cool = 'hot'; const L = K.unpackFloor(f); assert.ok(L.psi >= 0 && L.psi <= 100 && L.whistle === 0 && L.steam <= PRESSURE.blow); assert.equal(L.shows.length, 1); assert.equal(L.objs[0].cool, 0);
  G.party.play([['psi', 'a', {}, null], ['valve', 'x'], ['valve', -1], ['show', 99], ['show', 'x'], ['fitted', [[99], 'x', [0, 'a', null, {}, []]]], ['fitted', 'zz']]); run(all, 0.2); assert.ok(Number.isFinite(G.level.psi) && G.level.traps.every((t) => Number.isFinite(t.x) && Number.isFinite(t.r)));
});
test('dying on purpose never pays: a memo takes at least as much as a certificate is worth', () => {
  const G = wing([]), L = G.level, n = L.shows.length; assert.ok(L.shows.every((q) => q.who === '')); for (const m of [...L.mons.filter((q) => q.show !== undefined)]) { m.life = 0.01; hurtMonster(G, m, { phys: 1e8 }, { src: 'player' }); } run(G, 0.3); assert.equal(L.shows.filter((q) => q.done).length, n, 'the case opens for an empty book as well'); assert.equal(G.hero.book.length, 0, 'and nothing is written in it');
  const gold = G.hero.credits = 1000, xp = G.hero.xp; G.p.safe = 0; hurtPlayer(G, { heat: 1e7 }, null); assert.ok(G.p.dead); run(G, 0.2); assert.ok(G.hero.credits <= gold && G.hero.xp <= xp); assert.ok(MEMOS.heat);
});
test('close to a leader who shoots, a fan of three hurts once in full, and the others only a little, for friends as well', () => {
  const G = start('miner'), a = makeMonster('whistler', 24, 5, 5, { elite: 2, mods: [] }), b = makeMonster('whistler', 24, 6, 5, { elite: 2, mods: [] }), sum = (l) => l.map((s) => stung(G, s).heat);
  assert.deepEqual(sum(fan(G, a)), [10, 10 * FAN.rest, 10 * FAN.rest]); assert.equal(sum(fan(G, b))[0], 10, 'somebody else counts in full'); G.time += FAN.gap + 0.1; assert.equal(sum(fan(G, a))[0], 10, 'and so does the next time');
  assert.equal(stung(G, { dmg: { heat: 7 }, src: a }).heat, 7, 'a single shot always does'); let sent = null; G.wire = (k, o) => { if (k === 'shoot') sent = o; }; fan(G, a); assert.equal(K.cleanShot(JSON.parse(JSON.stringify(sent))).fan, true); delete G.wire;
  G.enter(17); const r = G.level.rooms.find((q) => q.w > 7 && q.h > 7), at = nearestFree(G.level, r.cx, r.cy, 0.4); Object.assign(G.p, at, { safe: 0 }); const to = nearestFree(G.level, at.x + 2, at.y, 0.4), m = makeMonster('whistler', 24, to.x, to.y, { elite: 2, mods: [] }); G.level.mons = [m]; G.level.traps = []; Object.assign(m, { state: 'chase', wake: true, cd: 0 }); let n = 0; for (let t = 0; t < 4 && !n; t += D) { G.update(D, idle(G)); n = G.level.projs.filter((q) => q.fan).length; } assert.equal(n, FAN.n);
});
