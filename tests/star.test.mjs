// Employee of the Month: who gets the job, where it waits, and what beating it pays.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { hurtPlayer } from '../src/game/combat.js';
import { makeMonster, marks, spawnFloor } from '../src/game/monsters.js';
import { hire, seat, starDrops } from '../src/game/star.js';
import { generateFloor, FLOORS } from '../src/game/mapgen.js';
import { placeJob } from '../src/game/contract.js';
import { calm } from '../src/game/senses.js';
import { MONSTERS, ELITE_MODS, floorLevel, suits } from '../src/data/monsters.js';
import { STAR, WHY, canHold, cleanStar } from '../src/data/star.js';
import { knownJob } from '../src/data/contracts.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';

const stub = () => { const log = { said: [], died: null }; return { log, banner: (a, b) => log.said.push(`${a}: ${b}`), message: (t) => log.said.push(t), rumble() {}, changed() {}, openPanel: (id) => { log.panel = id; }, save(h) { log.hero = JSON.parse(JSON.stringify(h)); }, died: (d) => { log.died = d; }, revived() {}, hostGone() {} }; };
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s) => { for (let t = 0; t < s; t += 1 / 30) for (const G of all) G.update(1 / 30, idle(G)); };
const start = (hc = false) => new Game(createHero('T', 'marine', hc), stub());
const killer = (key, lvl = 3, o = {}) => makeMonster(key, lvl, 5, 5, o), die = (G, m) => { G.p.safe = 0; G.p.dash = null; hurtPlayer(G, { phys: 1e7 }, m); };
const LEAD = { elite: 2, mods: ['molten', 'swift'], name: 'Rustjaw' }, at = { floor: 2, seed: 9, lost: 50 };
const waiting = (G) => G.level.mons.filter((m) => m.star), staff = Object.keys(MONSTERS).filter(canHold);

test('whatever kills you gets a name, one new power and a place to wait, and you are told', () => {
  for (const key of staff) for (const lvl of [1, 5, 12, 25]) for (let i = 0; i < 20; i++) {
    const { star: s, say } = hire(killer(key, lvl), at); assert.equal(s.key, key); assert.notEqual(s.name, MONSTERS[key].name); assert.equal(s.mods.length, marks(lvl, 2)); assert.equal(new Set(s.mods).size, s.mods.length); assert.ok(s.mods.includes(s.gain));
    if (MONSTERS[key].ranged || MONSTERS[key].bursts) assert.ok(!s.mods.some((k) => ELITE_MODS[k].near)); assert.ok(say.includes(s.name) && say.includes(ELITE_MODS[s.gain].name) && say.includes('floor 2')); assert.deepEqual(cleanStar(JSON.parse(JSON.stringify(s))), s); assert.ok(WHY[key]);
  }
  const G = start(); G.hero.credits = 500; G.enter(2, 'start'); die(G, killer('stalker')); const s = G.hero.star; assert.deepEqual([s.key, s.floor, s.seed, s.lost], ['stalker', 2, G.run.seed, 50]); assert.ok(G.ui.log.died.star.includes(s.name)); assert.equal(G.ui.log.hero.star.id, s.id);
});

test('a leader keeps its name and powers and gains exactly one, up to five', () => {
  const { star: s } = hire(killer('miner', 3, LEAD), at); assert.equal(s.name, 'Rustjaw'); assert.deepEqual(s.mods.slice(0, 2), LEAD.mods); assert.equal(s.mods.length, 3); assert.equal(s.gain, s.mods[2]);
  const four = hire(killer('miner', 25, { ...LEAD, mods: ['molten', 'swift', 'phasing', 'brutal'] }), { ...at, floor: 4 }).star; assert.equal(four.mods.length, STAR.mods); const five = hire(killer('miner', 25, { ...LEAD, mods: four.mods }), at).star; assert.deepEqual(five.mods, four.mods);
});

test('bosses pass the job to their staff, and traps, barrels, duels and Hardcore deaths promote nobody', () => {
  for (const key of ['foreman', 'cutter', 'sac']) for (let i = 0; i < 30; i++) { const { star: s, say } = hire(killer(key), { ...at, floor: 4 }); assert.ok(canHold(s.key)); assert.ok(say.startsWith(MONSTERS[key].name)); }
  assert.equal(hire(null, at), null); assert.equal(hire({ name: 'Fire', lvl: 3, def: {}, slow: 0, hazard: true }, at), null);
  const G = start(); G.enter(1); die(G, killer('miner')); const s = G.hero.star; G.respawn(); G.enter(1); die(G, null); assert.equal(G.hero.star, s); assert.equal(G.ui.log.died.star, '');
  const H = start(true); H.enter(1); die(H, killer('miner')); assert.equal(H.hero.dead, true); assert.ok(!H.hero.star);
});

test('it waits asleep on its own floor, in every mine but the one where it happened', () => {
  const G = start(); G.enter(2, 'start'); die(G, killer('miner', 3, LEAD)); G.respawn(); const s = G.hero.star;
  const again = new Game(JSON.parse(JSON.stringify(G.hero)), stub()); again.enter(2); assert.equal(waiting(again).length, 0, 'not in the same mine, even after a reload');
  G.newShift(1); G.enter(1); assert.equal(waiting(G).length, 0); G.enter(2); const [m] = waiting(G); assert.ok(m && waiting(G).length === 1); assert.ok(calm(m)); assert.deepEqual([m.star, m.name, m.key, m.elite, m.mods.join()], [s.id, s.name, s.key, 2, s.mods.join()]); assert.ok(G.ui.log.said.some((t) => t.startsWith(s.name)));
  assert.ok(G.level.mons.filter((q) => q.pack === m.pack && q !== m).every((q) => q.kin && q.key === m.key)); m.wake = true; run([G], 0.1); assert.ok(G.ui.log.said.some((t) => t.startsWith(`${s.name}: “`)));
  const reload = new Game(JSON.parse(JSON.stringify(G.hero)), stub()); reload.enter(2); assert.equal(waiting(reload).length, 1);
});

test('there is a place for it on every floor, never where you arrive or where a contract or a boss is', () => {
  for (let i = 1; i <= 60; i++) for (let f = 1; f <= FLOORS; f++) {
    const seed = (i * 2654435761) >>> 0, L = generateFloor(f, seed); placeJob(L, { seed, tier: 1, job: knownJob({ id: ['pumps', 'cart', 'boxes'][i % 3], pay: 'cash' }) });
    const m = seat(L, floorLevel(f, 1), hire(killer(staff[i % staff.length]), { ...at, floor: f }).star); assert.ok(m, `seed ${seed} floor ${f}`); assert.ok(Math.hypot(m.x - L.start.x, m.y - L.start.y) > 7);
    const o = L.rooms.find((q) => m.x >= q.x && m.x < q.x + q.w && m.y >= q.y && m.y < q.y + q.h && (q.quiet || ['start', 'boss', 'den'].includes(q.role))); if (o) assert.ok(L.rooms.some((q) => q !== o && m.x >= q.x - 4 && m.x < q.x + q.w + 4 && m.y >= q.y - 4 && m.y < q.y + q.h + 4), `seed ${seed} floor ${f}: in the ${o.role || 'job'} room`);
  }
});

test('it is somewhat tougher than a leader, and killing you again makes it no stronger', () => {
  const mean = (o) => { let l = 0; for (let i = 0; i < 400; i++) l += makeMonster('miner', 5, 0, 0, o).maxLife; return l / 400; }; assert.ok(Math.abs(mean({ ...LEAD, star: 'x' }) / mean(LEAD) - STAR.life) < 0.05); assert.ok(Math.abs(killer('miner', 5, { ...LEAD, star: 'x' }).dmgK / killer('miner', 5, LEAD).dmgK - STAR.dmg) < 1e-9);
  const G = start(); G.hero.credits = 1000; G.enter(2); die(G, killer('miner', 3, LEAD)); G.respawn(); G.newShift(1); G.enter(2); const s = G.hero.star, [m] = waiting(G); die(G, m); assert.deepEqual(G.hero.star, { ...s, lost: 190 }); assert.match(G.ui.log.died.star, /still/);
  G.respawn(); G.enter(2); assert.ok(waiting(G).includes(m)); die(G, killer('loader')); assert.equal(G.hero.star.key, 'loader'); assert.equal(G.hero.star.lost, 190 + 81, 'the new one holds everything the last one took');
});

test('no leader or Employee of the Month heals faster than it can be hurt', () => {
  for (const key of staff) for (const lvl of [3, 15, 26]) for (const star of [null, 'x']) {
    const mods = ['mending', 'armoured'].filter((k) => suits(k, MONSTERS[key])), m = makeMonster(key, lvl, 0, 0, { elite: 2, mods, star }), plain = makeMonster(key, lvl, 0, 0, { elite: 2, mods: ['mending'] });
    assert.ok(MONSTERS[key].life * m.regen <= 0.03 * 22 + 1e-9); assert.ok(Math.abs(m.regen * (star ? STAR.life : 1) - plain.regen) < 1e-9, 'an award does not make it heal more'); assert.ok(MONSTERS[key].life * m.heal <= 22 + 1e-9); assert.ok((m.res.phys || 0) <= 45, `${key} shrugs off ${m.res.phys}%`);
  }
  for (const key of staff) { const base = MONSTERS[key].res, m = makeMonster(key, 26, 0, 0, { elite: 2, mods: Object.keys(ELITE_MODS) }); for (const e in m.res) assert.ok(m.res[e] <= Math.max(75, base[e] || 0), `${key} shrugs off ${m.res[e]}% ${e}`); }
  for (let i = 0; i < 60; i++) { const L = generateFloor(3, i * 7919 + 1); L.born = []; spawnFloor(L, 26); assert.ok(!L.mons.some((m) => m.key === 'loader' && m.mods.includes('armoured'))); for (const key of staff) { const { gain } = hire(killer(key, 26), at).star; assert.ok(!['mending', 'hoarder'].includes(gain) && suits(gain, MONSTERS[key])); } }
});

test('beating it pays a bonus, gives your credits back and ends it for good', () => {
  const G = start(); G.hero.credits = 900; G.enter(3); die(G, killer('loader', 5)); G.respawn(); assert.equal(G.hero.credits, 810); G.newShift(1); G.enter(3); const [m] = waiting(G); G.level.items = []; G.killMonster(m);
  assert.equal(G.hero.credits, 900); assert.equal(G.hero.star, null); assert.equal(G.hero.fired, 1); assert.ok(G.level.items.some((g) => g.it?.chip)); assert.ok(G.level.items.some((g) => ['rare', 'set', 'unique'].includes(g.it?.rarity))); assert.ok(G.ui.log.said.some((t) => t.startsWith('Position Vacant')));
  const again = new Game(JSON.parse(JSON.stringify(G.hero)), stub()); again.enter(3); assert.equal(waiting(again).length, 0);
  for (let f = 1; f <= FLOORS; f++) { let named = 0; for (let i = 0; i < 1500; i++) { const [a, b] = starDrops(8, f); assert.ok(b.it.chip); if (a.it.rarity === 'rare') continue; assert.ok(['set', 'unique'].includes(a.it.rarity)); named++; } assert.ok(Math.abs(named / 1500 - STAR.named[f]) < 0.06, `floor ${f}: ${named / 1500}`); }
});

test('the Foreman’s death does not take it down with the rest', () => {
  const G = start(); G.enter(4); die(G, killer('miner', 7)); G.respawn(); G.newShift(1); G.enter(4); G.p.safe = 1e9; const [m] = waiting(G); G.killMonster(G.level.mons.find((q) => q.def.boss)); run([G], 2); assert.ok(m.life > 0 && !m.noLoot); assert.equal(G.level.mons.filter((q) => q.life > 0 && !q.star).length, 0); assert.ok(G.hero.star);
});

test('nonsense in a save or from a teammate is dropped, and older saves play on', () => {
  const ok = hire(killer('miner'), at).star; for (const d of [undefined, null, 5, {}, { ...ok, id: 7 }, { ...ok, id: '' }, { ...ok, key: 'foreman' }, { ...ok, key: 'sac' }, { ...ok, key: 'constructor' }, { ...ok, floor: 0 }, { ...ok, floor: FLOORS + 1 }, { ...ok, floor: '2' + 'x' }]) assert.equal(cleanStar(d), null);
  const s = cleanStar({ ...ok, name: `<b>\u0007${'x'.repeat(99)}`, mods: ['molten', 'molten', 'toString', 4, ...Object.keys(ELITE_MODS)], gain: 'nope', lost: -5, seed: 'x', extra: 1 }); assert.equal(s.mods.length, STAR.mods); assert.equal(new Set(s.mods).size, STAR.mods); assert.ok(s.name.length <= 32 && !s.name.includes('\u0007')); assert.deepEqual([s.gain, s.lost, s.seed, 'extra' in s], [null, 0, 0, false]);
  const old = createHero('Old', 'psion'); delete old.star; old.fired = '<img>'; const G = new Game(old, stub()); G.enter(1); assert.equal(G.hero.star, null); assert.equal(G.hero.fired, 0); G.enter(0); const b = G.level.objs.find((o) => o.type === 'board'); G.interact(b); assert.equal(G.ui.log.panel, 'board');
});

// ---------- co-op ----------
const party = () => { const H = new Game(createHero('Host', 'marine'), stub()); H.party = new Host(H); const hero = createHero('Friend', 'psion'), [a, b] = pair(); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, idle(H)); const w = b.drain().find((m) => m[0] === 'welcome')[1], G = new Game(hero, stub(), (g) => new Guest(g, b, w)); run([H, G], 0.2); return [H, G]; };

test('co-op: being down promotes nobody until you give up, and then it waits in the host’s next mine', () => {
  const [H, G] = party(); G.hero.credits = 700; H.enter(2); G.enter(2); run([H, G], 0.3); H.p.safe = 1e9; const m = G.level.mons.find((q) => canHold(q.key) && !q.elite);
  die(G, m); assert.ok(G.p.dead && G.down); assert.ok(!G.hero.star); G.revive(); assert.ok(!G.hero.star && !G.down); die(G, m); G.respawn(); run([H, G], 0.8); const s = G.hero.star; assert.equal(s.key, m.key); assert.equal(s.lost, 70); assert.equal(s.seed, H.run.seed); assert.ok(G.ui.log.said.some((t) => t.includes(s.name)));
  assert.ok(!H.hero.star); H.newShift(1); run([H, G], 0.3); H.enter(2); run([H, G], 0.2); const [q] = waiting(H); assert.ok(q && q.star === s.id); H.p.safe = 1e9; G.enter(2); run([H, G], 0.4); G.p.safe = 1e9; const [g] = waiting(G); assert.deepEqual([g.star, g.name, g.mods.join()], [s.id, s.name, s.mods.join()]); assert.ok(G.ui.log.said.some((t) => t === `${s.name} works on this floor now`));
  // Whoever lands the blow, both get the bonus, and only the one it had killed gets credits back
  for (const X of [H, G]) X.level.items = []; const was = [H.hero.credits, G.hero.credits]; H.killMonster(q); run([H, G], 0.3); for (const X of [H, G]) assert.ok(X.level.items.some((i) => i.it?.chip), X.hero.name); assert.equal(H.hero.credits, was[0]); assert.equal(G.hero.credits, was[1] + 70); assert.equal(G.hero.star, null); assert.equal(G.hero.fired, 1); assert.ok(!H.hero.fired);
});

test('co-op: everyone’s own one turns up, five powers and all', () => {
  const [H, G] = party(), mods = ['molten', 'swift', 'phasing', 'brutal', 'chilling']; H.hero.star = hire(killer('miner', 25, { ...LEAD, mods }), { ...at, floor: 1 }).star; G.hero.star = hire(killer('stalker', 25, { ...LEAD, name: 'Tarlung', mods }), { ...at, floor: 1 }).star; run([H, G], 0.8);
  H.enter(1); G.enter(1); run([H, G], 0.4); for (const X of [H, G]) { assert.deepEqual(waiting(X).map((m) => m.star).sort(), [H.hero.star.id, G.hero.star.id].sort()); for (const m of waiting(X)) assert.equal(m.mods.length, 5); }
});
