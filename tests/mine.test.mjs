import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Game } from '../src/game/world.js';
import { createHero, swapSets, computeStats, filledBy } from '../src/game/hero.js';
import { hurtMonster, shoot, pierces, warded, explode } from '../src/game/combat.js';
import { makeMonster } from '../src/game/monsters.js';
import { coverAt, clearShot } from '../src/game/path.js';
import { spikes, SPIKES, trapsOnThem, HAZARDS } from '../src/game/traps.js';
import { rollItem } from '../src/game/items.js';
import { SCENERY, wear } from '../src/data/scenery.js';
import { ELITE_MODS, MONSTERS } from '../src/data/monsters.js';
import { SOUNDS } from '../src/core/sounds.js';
import { FOLK } from '../src/data/folk.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import { Controls } from '../src/ui/controls.js';
import * as K from '../src/net/pack.js';

const ui = () => ({ banner() {}, message() {}, rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {}, hostGone() {} });
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s) => { for (let t = 0; t < s; t += 1 / 30) for (const G of [all].flat()) G.update(1 / 30, idle(G)); };
/** A floor with open ground, no monsters and no hazards. */
const field = (cls = 'marine') => { const G = new Game(createHero('Test', cls), ui()); G.enter(1); const L = G.level; L.mons = []; L.traps = []; L.objs = L.objs.filter((o) => o.type === 'crack'); L.block.fill(0); for (const o of L.objs) L.block[(o.y | 0) * L.w + (o.x | 0)] = 1; const r = L.rooms.filter((q) => q.w > 7 && q.h > 7)[0] || L.rooms[0]; Object.assign(G.p, { x: r.cx - 2.5, y: r.cy + 0.5, safe: 0 }); return G; };
const put = (G, type, dx, dy = 0) => { const x = Math.floor(G.p.x + dx), y = Math.floor(G.p.y + dy), o = { type, x: x + 0.5, y: y + 0.5, r: 0.45, solid: true, i: 900 + G.level.objs.length, seed: 0.3 }; G.level.objs.push(o); G.level.block[y * G.level.w + x] = 1; return o; };
const foe = (G, dx, dy = 0, mods = [], elite = 0) => { const m = makeMonster('skitter', 1, G.p.x + dx, G.p.y + dy); Object.assign(m, { id: ++G.ids.n, mods, elite, stun: 1e9, state: 'chase' }); G.level.mons.push(m); return m; };
const fire = (G, dir = 0, o = {}) => shoot(G, { x: G.p.x + 0.3, y: G.p.y, dir, speed: 14, range: 9, team: 'p', src: 'player', dmg: () => ({ phys: 1 }), ...o });

test('rocks stop shots, chip a little with every hit, and come apart', () => {
  const G = field(), o = put(G, 'rock', 2), m = foe(G, 4); assert.ok(coverAt(G.level, o.x, o.y)); assert.ok(!clearShot(G.level, G.p.x, G.p.y, m.x, m.y)); const hits = SCENERY.rock[0], life = m.life;
  for (let i = 0; i < hits + 2 && o.type === 'rock'; i++) { fire(G); run(G, 0.5); } assert.equal(o.type, 'rubble'); assert.equal(m.life, life, 'nothing got through'); assert.ok(G.level.bits.length > 0); assert.ok(!o.solid);
  assert.ok(clearShot(G.level, G.p.x, G.p.y, m.x, m.y)); fire(G); run(G, 0.6); assert.ok(m.life < life);
});
test('a shot that pierces goes through cover and enemies, but never through the mine wall', () => {
  const G = field(); put(G, 'rock', 2); const m = foe(G, 4), life = m.life; fire(G, 0, { pierce: 1 }); run(G, 0.6); assert.ok(m.life < life); fire(G, 0, { pierce: 99, range: 60 }); run(G, 5); assert.equal(G.level.projs.length, 0);
  assert.equal(pierces({ pierce: 0 }), 0); assert.ok(pierces({ pierce: 100 }) >= 9); let n = 0; for (let i = 0; i < 4000; i++) n += pierces({ pierce: 30 }) > 0; assert.ok(Math.abs(n / 4000 - 0.3) < 0.04, String(n / 4000));
});
test('monsters cannot shoot you through cover either', () => { const G = field(); put(G, 'rock', 2); const m = foe(G, 4), life = G.p.life; shoot(G, { x: m.x - 0.4, y: G.p.y, dir: Math.PI, speed: 12, range: 9, team: 'm', dmg: { phys: 5 }, src: m }); run(G, 1); assert.equal(G.p.life, life); });
test('chests stop shots, and an explosion wears down scenery', () => { const G = field(), c = put(G, 'chest', 2), m = foe(G, 4), life = m.life; fire(G); run(G, 0.6); assert.equal(m.life, life); assert.equal(c.type, 'chest'); assert.ok(!c.open); const r = put(G, 'rock', 0, 3); explode(G, r.x, r.y, 1.5, { heat: 1 }); assert.ok(r.type === 'rubble' || r.hp < SCENERY.rock[0]); });

test('spikes give a warning, stab once per cycle, and hurt monsters too. Fire keeps burning, ice slows', () => {
  const G = field(), L = G.level, at = { x: G.p.x, y: G.p.y }; G.hero.attrs.vitality = 500; G.refresh(); G.p.life = G.S.maxLife; G.S.lifeRegen = 0; L.traps.push({ kind: 'spikes', ...at, r: 0.95, beat: 0 });
  for (let t = 0; t < SPIKES.cycle; t += 0.01) { const s = spikes({ beat: 0 }, t); if (s.out) assert.ok(t >= SPIKES.warn + 0.4, 'the warning comes first'); }
  let stabs = 0, was = G.p.life; for (let t = 0; t < SPIKES.cycle * 3; t += 1 / 30) { G.update(1 / 30, idle(G)); if (G.p.life < was - 1) stabs++; was = G.p.life; } assert.ok(stabs >= 2 && stabs <= 3, String(stabs));
  L.traps = [{ kind: 'fire', ...at, r: 1.2, beat: 0 }]; was = G.p.life; run(G, 1); assert.ok(G.p.life < was); assert.ok(!(G.p.chill > 0)); L.traps = [{ kind: 'ice', ...at, r: 1.2, beat: 0 }]; run(G, 0.6); assert.ok(G.p.chill > 0);
  L.traps = [{ kind: 'fire', x: at.x + 3, y: at.y, r: 1.2, beat: 0 }]; const m = foe(G, 3), life = m.life; m.stun = 0; m.frozen = 1e9; run(G, 1); assert.ok(m.life < life || !L.mons.includes(m));
});

test('scenery broken by more than it had left can still be drawn: this once froze the game', () => {
  for (const type of Object.keys(SCENERY)) for (const k of [0.4, 1, 2.5, 3]) { const G = field(), o = put(G, type, 2); G.breach = () => {}; for (let i = 0; i < 40 && o.type !== 'rubble' && !o.gone; i++) { G.dent(o, k); assert.ok(wear(o) > 0 && wear(o) <= 1, `${type} ${k}`); } if (type === 'strip') { assert.ok(o.gone, 'a strip light leaves nothing on the wall'); continue; } assert.equal(o.type, 'rubble'); assert.equal(o.hp, undefined); }
  // in co-op a friend hears that it was chipped, and then only that it broke
  assert.equal(wear({ type: 'rubble', was: 'rock', hp: 3 }), 1); assert.equal(wear({ type: 'rubble', was: 'rock', hp: -0.5 }), 1); assert.equal(wear({ type: 'chest', hp: 2 }), 1); assert.ok(wear({ type: 'rock', hp: 2 }) < 1);
});
test('a two-handed weapon fills the off-hand slot too, and only then', () => {
  const h = createHero('T', 'marine'); assert.equal(filledBy(h, 'offhand'), 'offhand'); h.equip.weapon = { base: 'rifle1' }; assert.equal(filledBy(h, 'offhand'), 'weapon'); assert.equal(filledBy(h, 'helm'), 'helm'); assert.equal(filledBy(h, 'weapon'), 'weapon');
  h.equip.offhand = { base: 'blade1' }; assert.equal(filledBy(h, 'offhand'), 'offhand'); h.equip.weapon = null; h.equip.offhand = null; assert.equal(filledBy(h, 'offhand'), 'offhand');
});

/** A monster of any kind that is awake and after you, and does not die of what is being measured. */
const chaser = (G, key, dx, dy = 0, more = {}) => { const m = makeMonster(key, 1, G.p.x + dx, G.p.y + dy); Object.assign(m, { id: ++G.ids.n, state: 'chase', wake: true, life: 1e6 }, more); G.level.mons.push(m); return m; };
test('whatever is lured across ground that hurts you is hurt by it: every kind of hazard, every monster that walks, bosses too', () => {
  for (const kind of Object.keys(HAZARDS)) for (const key of Object.keys(MONSTERS).filter((k) => MONSTERS[k].speed)) {
    const G = field(); G.p.safe = 1e9; const m = chaser(G, key, 3); G.level.traps = [{ kind, x: m.x, y: m.y, r: 1.2, beat: 0 }]; if (kind === 'live') G.level.water.fill(1); if (kind === 'shredder') G.level.clock = 1;
    let hurt = false; for (let t = 0; t < 5 && !hurt; t += 1 / 30) { if (m.state === 'leap') m.state = 'chase'; m.x = G.level.traps[0].x; m.y = G.level.traps[0].y; G.update(1 / 30, idle(G)); hurt = m.life < 1e6; } assert.ok(hurt, `${kind} ${key}`);
  }
});
test('a monster walks straight through a hazard to get at you, so it can be led over one', () => {
  const G = field(); G.p.safe = 1e9; const m = chaser(G, 'miner', 4); G.level.traps = [{ kind: 'fire', x: G.p.x + 2, y: G.p.y, r: 1.2, beat: 0 }]; run(G, 4); assert.ok(m.life < 1e6);
  // and one that is asleep in it is left alone, since nobody led it there
  const z = chaser(G, 'miner', 2, 0, { state: 'sleep', wake: false }); G.level.traps = [{ kind: 'ice', x: z.x, y: z.y, r: 1, beat: 0 }]; G.lamp = false; G.level.mons = [z]; for (let t = 0; t < 1; t += 1 / 30) trapsOnThem(G, 1 / 30); assert.equal(z.life, 1e6);
});
test('the trail of a Scorching leader burns other monsters, but not the leader or its own pack', () => {
  const G = field(); G.p.safe = 1e9; const lead = chaser(G, 'miner', 3, 0, { mods: ['scorching'], elite: 2, pack: 7 }); for (let i = 0; i < 40 && !G.level.areas.length; i++) G.update(1 / 30, idle(G));
  const a = G.level.areas.find((q) => q.foe); assert.ok(a); const at = { x: a.x, y: a.y }, own = chaser(G, 'miner', 0, 0, { ...at, pack: 7 }), other = chaser(G, 'miner', 0, 0, { ...at, pack: 8 }), loner = chaser(G, 'miner', 0, 0, at), life = lead.life;
  for (let t = 0; t < 1; t += 1 / 30) { for (const m of [lead, own, other, loner]) Object.assign(m, at); trapsOnThem(G, 1 / 30); }
  assert.equal(lead.life, life); assert.equal(own.life, 1e6); assert.ok(other.life < 1e6); assert.ok(loner.life < 1e6);
});
test('co-op: burning trails also catch monsters on a floor where the host is not', () => {
  const H = new Game(createHero('Host', 'marine'), ui()), hero = createHero('Guest', 'marine'), [a, b] = pair(); H.party = new Host(H); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, idle(H)); const w = b.drain().find((q) => q[0] === 'welcome'), G = new Game(hero, ui(), (g) => new Guest(g, b, w[1])); run([H, G], 0.5); G.enter(1); run([H, G], 1); G.p.safe = 1e9;
  const L = H.levels[1]; assert.ok(L && H.level.floor === 0 && G.level.floor === 1); const at = { x: L.start.x + 0.5, y: L.start.y }; L.traps = []; L.mons.length = 0; const lead = makeMonster('miner', 1, at.x, at.y), m = makeMonster('miner', 1, at.x, at.y); Object.assign(lead, { id: 8001, pack: 7 }); Object.assign(m, { id: 8002, state: 'chase', life: 1e6, stun: 1e9 }); L.mons.push(m);
  L.areas.push({ ...at, r: 1, t: 2, el: 'heat', team: 'm', harm: 1, foe: 5, tick: 0, src: lead }); run([H, G], 1); assert.ok(m.life < 1e6); run([H, G], 2); assert.equal(L.areas.filter((q) => q.foe).length, 0, 'and they burn out');
});

test('elite affixes: Warding protects the pack but not itself, and every affix can be shown', () => {
  const G = field(), w = foe(G, 3, 0, ['warding'], 2), m = foe(G, 4); assert.ok(warded(G, m)); assert.ok(!warded(G, w)); m.life = m.maxLife = 1e4; w.life = w.maxLife = 1e4; hurtMonster(G, m, { phys: 100 }, { src: 'env' }); hurtMonster(G, w, { phys: 100 }, { src: 'env' }); assert.ok(1e4 - m.life < (1e4 - w.life) * 0.7);
  for (const k in ELITE_MODS) assert.ok(ELITE_MODS[k].name && /^#[0-9a-f]{6}$/.test(ELITE_MODS[k].color), k);
});
test('every floor has a leader with affixes and a pack that shares its strength', () => {
  for (let i = 0; i < 12; i++) { const G = new Game(createHero('Test', 'marine'), ui()); G.newShift(1); const f = 1 + (i % 3); G.enter(f); const lead = G.level.mons.filter((m) => m.elite === 2); assert.ok(lead.length >= 1); assert.ok(lead.every((m) => m.mods.length >= 1)); assert.ok(G.level.mons.some((m) => m.kin)); assert.ok(G.level.mons.some((m) => m.elite === 1)); }
});
test('a hidden room sleeps until its wall comes down, and holds a rich chest', () => {
  // With nobody left to rescue, every hidden room is a treasure room
  const G = new Game(Object.assign(createHero('Test', 'marine'), { folk: Object.keys(FOLK) }), ui()); do { G.newShift(1); G.enter(1); } while (!G.level.objs.some((o) => o.type === 'crack')); G.p.safe = 1e9; const L = G.level, c = L.objs.find((o) => o.type === 'crack'), i = (c.y | 0) * L.w + (c.x | 0);
  assert.equal(L.tiles[i], 0); assert.ok(L.objs.some((o) => o.type === 'chest' && o.rich)); assert.ok(L.mons.some((m) => m.vault)); for (let k = 0; k < SCENERY.crack[0]; k++) G.dent(c, 1); assert.equal(L.tiles[i], 1); assert.equal(L.block[i], 0); assert.equal(c.was, 'crack');
});
test('in co-op a broken wall, a worn rock and rubble are the same for everyone, even for someone who arrives later', () => {
  const H = new Game(createHero('Host', 'marine'), ui()); H.party = new Host(H); do { H.newShift(1); } while (!H.floorAt(1).objs.some((o) => o.type === 'crack') || !H.floorAt(1).objs.some((o) => o.type === 'rock'));
  const join = (name) => { const hero = createHero(name, 'marine'), [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, idle(H)); const w = b.drain().find((m) => m[0] === 'welcome'); return new Game(hero, ui(), (g) => new Guest(g, b, w[1])); };
  const A = join('Ash'), all = [H, A]; run(all, 0.2); A.enter(1); run(all, 0.4); A.p.safe = 1e9; const L = A.level, c = L.objs.find((o) => o.type === 'crack'), r = L.objs.find((o) => o.type === 'rock'), i = (c.y | 0) * L.w + (c.x | 0);
  A.live(true); A.breakProp(c); A.dent(r, 1); A.live(false); run(all, 0.4); const hc = H.floorAt(1); assert.equal(hc.tiles[i], 1, 'the host, in town, knows'); H.enter(1); H.p.safe = 1e9; run(all, 0.2); assert.equal(H.level.tiles[i], 1);
  const B = join('Bo'); all.push(B); run(all, 0.2); B.enter(1); B.p.safe = 1e9; run(all, 0.4); assert.equal(B.level.tiles[i], 1); assert.equal(B.level.objs.find((o) => o.i === c.i).type, 'rubble'); H.live(true); H.breakProp(H.level.objs.find((o) => o.i === r.i)); H.live(false); run(all, 0.4); for (const G of all) assert.equal(G.level.objs.find((o) => o.i === r.i).type, 'rubble');
});

test('the second weapon set only counts while you hold it', () => {
  const h = createHero('Test', 'marine'), first = h.equip.weapon, dps = computeStats(h).dps, gun = rollItem({ ilvl: 20, type: 'rifle', rarity: 'rare' }); gun.known = true; h.alt.weapon = gun; assert.equal(computeStats(h).dps, dps, 'the spare set adds nothing');
  swapSets(h); assert.equal(h.equip.weapon, gun); assert.equal(h.alt.weapon, first); assert.notEqual(computeStats(h).dps, dps); swapSets(h); assert.equal(h.equip.weapon, first); assert.equal(computeStats(h).dps, dps);
});
test('with WASD you can walk and shoot: a click on a monster attacks and never changes your course', () => {
  const G = field(), m = foe(G, 5), page = (x, y) => ({ x: x * 40, y: y * 40 }), input = { device: 'mouse', keys: new Set(), hits: new Set(), pad: { on: false, held: [], hit: [], l: {}, r: {} }, mouse: { ...page(m.x, m.y), left: true, leftHit: true }, walk: () => ({ x: 0, y: 1 }), touch() {} };
  G.level.seen.fill(1); const c = new Controls(input, { zoom: 1, labels: [], toPage: page, toWorld: (x, y) => ({ x: x / 40, y: y / 40 }) }), ctl = c.read(G, 1 / 30, false); assert.ok(ctl.move && ctl.held[0]); assert.ok(!ctl.order); assert.equal(ctl.aim.target, null); assert.ok(Math.abs(ctl.aim.x - m.x) < 0.01);
  const at = { x: G.p.x, y: G.p.y }; let shots = 0; for (let i = 0; i < 45; i++) { G.update(1 / 30, { ...c.read(G, 1 / 30, false) }); input.mouse.leftHit = false; shots += G.level.projs.filter((b) => !b.sn && (b.sn = 1)).length; } assert.ok(shots >= 2, String(shots)); input.mouse.left = false; for (let i = 0; i < 30; i++) G.update(1 / 30, c.read(G, 1 / 30, false)); assert.ok(Math.hypot(G.p.x - at.x, G.p.y - at.y) > 1);
});
test('every sound the game asks for exists', () => {
  const files = ['src/game', 'src/ui', 'src/net', 'src/core'].flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.js')).map((f) => `${d}/${f}`)), names = new Set(); for (const f of files) for (const [, n] of readFileSync(f, 'utf8').matchAll(/\bsfx\('([a-z_]+)'/g)) names.add(n); assert.ok(names.size > 40); for (const n of names) assert.ok(SOUNDS[n], n);
});
