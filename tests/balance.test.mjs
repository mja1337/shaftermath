// The classes are compared with npm run bot. These keep what that found from slipping back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero, computeStats } from '../src/game/hero.js';
import { EFFECT } from '../src/game/skills.js';
import { makeMonster } from '../src/game/monsters.js';
import { hurtMonster, hurtPlayer } from '../src/game/combat.js';
import { HARDER, TOUGHER, HEARTY, MONSTERS, floorLevel, scale } from '../src/data/monsters.js';
import { SKILLS, sd, machineSd, PYLON_SLOW, MINE_STUN, LANDING, SHARE, shareOf, recharge, setupTime, MAX_LEVEL } from '../src/data/classes.js';
import { disarm, FIX_XP } from '../src/game/traps.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';
import { PLAN, manage } from '../tools/bot.mjs';

const quiet = { move: null, held: [], aim: { x: 0, y: 0 } };
const pit = () => {
  const h = createHero('T', 'engineer'); Object.assign(h, { level: 20, skills: { mine: 5, pylon: 5 } });
  const G = new Game(h, { died() {}, openPanel() {}, banner() {}, message() {} }); G.enter(1); G.level.mons = []; G.level.items = []; G.p.safe = 1e9;
  const m = makeMonster('loader', 20, G.p.x + 1.2, G.p.y); Object.assign(m, { id: 9001, state: 'chase', wake: true }); G.level.mons.push(m); return { G, m };
};
const until = (G, s, done) => { for (let t = 0; t < s; t += 1 / 30) { G.update(1 / 30, quiet); if (done()) return true; } return false; };

test('a Tesla Pylon slows what it zaps, and says so', () => {
  const { G, m } = pit(); EFFECT.pylon(G, { l: 5, x: G.p.x + 0.6, y: G.p.y + 0.6, S: G.S });
  assert.ok(until(G, 3, () => m.slow > 0)); assert.ok(m.slow <= PYLON_SLOW); assert.ok(m.life < m.maxLife);
  assert.ok(SKILLS.pylon.info(5, G.S).some((s) => /Slows/.test(s)));
});
test('a Proximity Mine staggers what survives it, and says so', () => {
  const { G, m } = pit(); m.life = m.maxLife = 1e6; EFFECT.mine(G, { l: 5, x: m.x, y: m.y, S: G.S });
  assert.ok(until(G, 3, () => m.stun > 0)); assert.ok(m.stun <= MINE_STUN); assert.ok(m.life < m.maxLife);
  assert.ok(SKILLS.mine.info(5, G.S).some((s) => s.includes(`${MINE_STUN} seconds`)));
});

// ---------- Repair Swarm ----------
/** An Engineer with nothing to soften a hit but Repair Swarm, and one drone close by. */
const guarded = (l = 10) => { const { G } = pit(); G.level.mons = []; G.p.safe = 0; Object.assign(G.hero, { skills: { drone: 5, repair: l } }); G.refresh(); Object.assign(G.S, { armour: 0, dr: 0, block: 0, lifeRegen: 0 }); G.p.life = G.S.maxLife; EFFECT.drone(G, { l: 5, x: G.p.x + 1, y: G.p.y, S: G.S }); return { G, drone: G.pets[0] }; };
const hit = (G, v, o) => { const was = G.p.life; hurtPlayer(G, { phys: v }, null, o); return was - G.p.life; };
const near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${why || ''} ${a} is not ${b}`);

test('with Repair Swarm a machine close by takes a share of every hit, up to a limit, and says so', () => {
  for (const l of [1, 10, 60]) { const { G, drone } = guarded(l), k = shareOf(l); near(hit(G, 40), 40 * (1 - k), `level ${l}`); near(1 - drone.life / drone.maxLife, (40 * k) / G.S.maxLife, 'the drone loses as much of its life as you would have'); }
  near(shareOf(1), SHARE.base + SHARE.per); assert.equal(shareOf(60), SHARE.most); assert.equal(shareOf(0), 0); assert.ok(SHARE.most < 0.5);
  assert.ok(SKILLS.repair.info(10, {}).some((s) => s.includes(`${Math.round(shareOf(10) * 100)}% of hits on you`)));
  const { G, drone } = guarded(); near(hit(G, 40, { dot: true }), 40 * (1 - shareOf(10)), 'burning'); assert.ok(drone.life < drone.maxLife);
});
test('nobody steps in without the skill, out of reach, or when only turrets and mines are left', () => {
  const none = guarded(0); near(hit(none.G, 40), 40); assert.equal(none.drone.life, none.drone.maxLife);
  const far = guarded(); far.drone.x += SHARE.reach + 1; near(hit(far.G, 40), 40);
  const dead = guarded(); dead.drone.life = 0; near(hit(dead.G, 40), 40);
  for (const kind of ['turret', 'flamer', 'pylon', 'mine']) { const { G } = guarded(); G.pets = []; EFFECT[kind](G, { l: 5, x: G.p.x + 1, y: G.p.y, S: G.S }); const [t] = G.pets; near(hit(G, 40), 40, kind); assert.equal(t.life, t.maxLife, kind); }
});
test('the machine with the most life left goes first, and one that breaks still took its share', () => {
  const { G, drone } = guarded(); EFFECT.walker(G, { l: 5, x: G.p.x - 1, y: G.p.y, S: G.S }); const walker = G.pets[1]; drone.life = drone.maxLife * 0.5; hit(G, 40); assert.equal(drone.life, drone.maxLife * 0.5); assert.ok(walker.life < walker.maxLife);
  G.pets = [drone]; drone.life = 0.01; near(hit(G, 40), 40 * (1 - shareOf(10))); assert.ok(drone.life <= 0); near(hit(G, 40), 40, 'then there is nobody left');
});
test('it stays out of duels, where machines already count for less', () => { const { G, drone } = guarded(); G.level.arena = true; near(hit(G, 40), 40); assert.equal(drone.life, drone.maxLife); });

// ---------- landing ----------
test('every machine but a mine lands hard: it hurts and stuns whatever it comes down on, and says so', () => {
  for (const kind of ['drone', 'walker', 'turret', 'flamer', 'pylon']) {
    const { G, m } = pit(), far = makeMonster('loader', 20, G.p.x + 6, G.p.y); Object.assign(far, { id: 9002, state: 'chase' }); G.level.mons.push(far); m.life = m.maxLife = 1e6; m.state = 'wind';
    EFFECT[kind](G, { l: 5, x: m.x, y: m.y, S: G.S }); near(m.stun, LANDING.stun, kind); assert.equal(m.state, 'chase', 'it drops what it was doing'); assert.ok(m.life < m.maxLife); assert.equal(far.stun, 0); assert.equal(far.life, far.maxLife);
    assert.ok(SKILLS[kind].info(5, G.S).some((s) => /^Lands for/.test(s) && s.includes(`${LANDING.stun} seconds`)), kind);
  }
  const { G, m } = pit(); m.life = m.maxLife = 1e6; EFFECT.mine(G, { l: 5, x: m.x, y: m.y, S: G.S }); assert.equal(m.stun, 0); assert.equal(m.life, m.maxLife);
});
test('leaders shake a landing off sooner, and bosses do not notice it at all', () => {
  const { G, m } = pit(); Object.assign(m, { life: 1e6, maxLife: 1e6, elite: 2 }); EFFECT.turret(G, { l: 5, x: m.x, y: m.y, S: G.S }); near(m.stun, LANDING.stun * 0.4);
  const you = makeMonster('double', 20, m.x, m.y); Object.assign(you, { id: 9004, state: 'chase', life: 1e6, maxLife: 1e6 }); G.level.mons = [you]; EFFECT.turret(G, { l: 5, x: you.x, y: you.y, S: G.S }); near(you.stun, LANDING.stun * 0.4, 'the Replacement'); assert.ok(you.life < you.maxLife);
  for (const key of ['foreman', 'chair']) { const b = makeMonster(key, 20, m.x, m.y); Object.assign(b, { id: 9003, state: 'wind', life: 1e6, maxLife: 1e6 }); G.level.mons = [b]; EFFECT.turret(G, { l: 5, x: b.x, y: b.y, S: G.S }); assert.equal(b.stun, 0, key); assert.equal(b.state, 'wind', key); assert.ok(b.life < b.maxLife, key); }
});
test('a landing is no explosion: it leaves scenery alone and makes no noise of its own', () => {
  const { G } = pit(); G.level.mons = []; const o = { type: 'barrel', x: G.p.x + 1.5, y: G.p.y, i: 7000, solid: true }; G.level.objs.push(o); let loud = 0; G.noise = () => { loud++; }; EFFECT.turret(G, { l: 5, x: o.x, y: o.y + 0.8, S: G.S }); assert.ok(!o.gone && o.type === 'barrel'); assert.equal(loud, 0);
});
test("in co-op a guest's own machines cover the guest, and what they land on is hurt and stunned on the host as well", () => {
  const say = () => ({ banner() {}, message() {}, rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {}, hostGone() {} }), step = (all, s) => { for (let t = 0; t < s; t += 1 / 30) for (const G of all) G.update(1 / 30, quiet); };
  const H = new Game(Object.assign(createHero('Host', 'marine'), { level: 20 }), say()), hero = Object.assign(createHero('Guest', 'engineer'), { level: 20, skills: { drone: 5, repair: 10, turret: 5 } }), [a, b] = pair(); H.party = new Host(H); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, quiet);
  const G = new Game(hero, say(), (g) => new Guest(g, b, b.drain().find((m) => m[0] === 'welcome')[1])); step([H, G], 0.3); H.enter(1); G.enter(1); step([H, G], 0.5); H.p.safe = G.p.safe = 1e9; H.level.mons = []; step([H, G], 0.2);
  const m = makeMonster('loader', 20, G.p.x + 2, G.p.y); Object.assign(m, { id: ++H.ids.n, state: 'chase', wake: true, life: 1e6, maxLife: 1e6 }); H.level.mons.push(m); H.level.born?.push?.(m); step([H, G], 0.3); const seen = G.level.mons.find((q) => q.id === m.id); assert.ok(seen, 'the guest sees it');
  EFFECT.turret(G, { l: 5, x: seen.x, y: seen.y, S: G.S }); let stun = 0; for (let i = 0; i < 12; i++) { step([H, G], 1 / 30); stun = Math.max(stun, m.stun); } assert.ok(stun > 0 && stun <= LANDING.stun, `${stun}`); assert.ok(m.life < m.maxLife);
  H.level.mons = []; EFFECT.drone(H, { l: 5, x: H.p.x, y: H.p.y, S: H.S }); G.pets = []; Object.assign(G.S, { armour: 0, dr: 0, block: 0 }); G.p.safe = 0; near(hit(G, 40), 40, "the host's drone is not the guest's"); EFFECT.drone(G, { l: 5, x: G.p.x + 1, y: G.p.y, S: G.S }); near(hit(G, 40), 40 * (1 - shareOf(G.S.skill('repair'))));
});
test('machines grow with every point, though never as fast as spells, which come one at a time', () => {
  for (let l = 2; l <= 30; l++) { assert.ok(machineSd(1, l) > machineSd(1, l - 1) * 1.05, `level ${l}`); assert.ok(machineSd(1, l) < sd(1, l), `level ${l}`); }
});
test('the bots have on their bar what they spend their points on, so they measure the class and not a mistake', () => {
  for (const [name, plan] of Object.entries(PLAN)) {
    assert.ok(plan.bar.length <= 5, name);
    const h = createHero('B', plan.cls || name); if (plan.cls) h.style = name; Object.assign(h, { level: 24, skillPoints: 26, attrPoints: 115 });
    const G = new Game(h, { died() {}, openPanel() {} }); manage(G);
    for (const id of Object.keys(plan.main)) { assert.ok(h.skills[id] > 1, `${name} ${id}`); if (SKILLS[id].type !== 'passive') assert.ok(h.slots.includes(id), `${name} never presses ${id}`); }
    assert.equal(h.slots.length, 6); assert.equal(h.slots[0], 'attack'); assert.ok(computeStats(h).maxLife > 100);
  }
});
test('one number makes the whole game harder or easier: life and damage share it, on every floor and Threat Level, and heals no faster', () => {
  const plain = (l) => ({ life: 1.15 + 0.46 * (l - 1) + 0.052 * (l - 1) ** 2, dmg: 1 + 0.23 * (l - 1) + 0.004 * (l - 1) ** 2 }), avg = (f, n = 400) => { let s = 0; for (let i = 0; i < n; i++) s += f(); return s / n; };
  assert.equal(HARDER, 1, 'play-testing asked for 15% more, and later for it back'); near(TOUGHER * TOUGHER, HARDER, 'more life and harder hits multiply');
  for (const tier of [1, 2, 3]) for (const floor of [1, 4, 8, 12, 25]) { const l = floorLevel(floor, tier), a = scale(l), b = plain(l); near(a.life / b.life, TOUGHER, `life on floor ${floor}`); near(a.dmg / b.dmg, TOUGHER, `damage on floor ${floor}`); assert.equal(a.xp, l ** 1.1, 'experience stays the same'); }
  for (const key of ['skitter', 'miner', 'foreman', 'officer', 'chair']) { const l = 12, m = makeMonster(key, l, 0, 0); near(m.dmgK, plain(l).dmg * TOUGHER, key); const k = avg(() => makeMonster(key, l, 0, 0).maxLife) / (MONSTERS[key].life * plain(l).life); assert.ok(Math.abs(k - TOUGHER) < 0.03, `${key}: ${k}`); near(m.heal * m.maxLife, (m.maxLife / TOUGHER) * Math.min(1, HEARTY / MONSTERS[key].life), `${key} heals as before`); }
});

// ---------- recharging ----------
test('skills that hit hard have to recharge, the plain ones never do, and the hardest hitters take longest', () => {
  for (const id of ['burst', 'strike', 'ember', 'shard', 'spark', 'attack']) assert.ok(!SKILLS[id].cd, `${id} is always there`); for (const id of ['grenade', 'rail', 'slam', 'charge', 'immolate', 'flare', 'nova', 'chain', 'mine', 'gas']) assert.ok(SKILLS[id].cd >= 1, id);
  assert.ok(SKILLS.flare.cd > SKILLS.immolate.cd && SKILLS.immolate.cd > SKILLS.chain.cd); assert.equal(recharge(SKILLS.immolate, { castMult: 1 }), SKILLS.immolate.cd); assert.equal(recharge(SKILLS.flare, { castMult: 2 }), SKILLS.flare.cd / 1.5, 'cast speed helps at half its strength'); assert.equal(recharge(SKILLS.ember, { castMult: 1 }), 0);
});
test('holding the button down uses a skill again as soon as it is ready, and not before', () => {
  const h = createHero('T', 'marine'); Object.assign(h, { level: 20, skills: { grenade: 5 } }); h.slots[1] = 'grenade'; const G = new Game(h, { died() {}, openPanel() {}, banner() {}, message() {} }); G.enter(1); G.level.mons = []; G.p.safe = 1e9; const uses = []; let was = 0;
  for (let t = 0; t < 9; t += 1 / 30) { G.p.energy = G.S.maxEnergy; G.update(1 / 30, { move: null, held: [false, true], aim: { x: G.p.x + 2, y: G.p.y, target: null } }); const left = G.p.cds.grenade || 0; if (left > was) uses.push(t); was = left; } const gap = recharge(SKILLS.grenade, G.S); const most = Math.floor(9 / gap) + 1; assert.ok(uses.length >= most - 1 && uses.length <= most, `${uses.length} of ${most}`); for (let i = 1; i < uses.length; i++) assert.ok(uses[i] - uses[i - 1] >= gap - 0.05 && uses[i] - uses[i - 1] < gap + 0.15, `${uses[i] - uses[i - 1]} s`);
});
test('an Engineer learns something from a trap made safe, once, and somebody else’s Engineer does not', () => {
  const { G } = pit(), o = { kind: 'spikes', x: G.p.x + 1, y: G.p.y, r: 1, beat: 0 }, h = G.hero; h.level = 3; G.refresh(); G.level.mons = []; G.level.traps = [o]; const was = h.xp; disarm(G, o); for (let i = 0; i < 90 && !o.off; i++) G.update(1 / 30, quiet); assert.ok(o.off); const got = h.xp - was, mob = makeMonster('loader', G.level.mlvl, 0, 0).xp; assert.equal(got, Math.round(FIX_XP * scale(G.level.mlvl).xp)); assert.ok(got > 0 && got < mob * 3, `${got}, and a loader is ${mob}`);
  disarm(G, o); for (let i = 0; i < 60; i++) G.update(1 / 30, quiet); assert.equal(h.xp - was, got, 'only the once'); h.level = MAX_LEVEL; h.xp = 0; o.off = false; disarm(G, o); for (let i = 0; i < 60; i++) G.update(1 / 30, quiet); assert.equal(h.xp, 0);
});

// ---------- setting machines up ----------
const builder = () => { const h = createHero('T', 'engineer'); Object.assign(h, { level: 20, skills: { drone: 5, walker: 5 } }); Object.assign(h.slots, { 1: 'drone', 2: 'walker' }); const G = new Game(h, { died() {}, openPanel() {}, banner() {}, message() {} }); G.enter(1); G.level.mons = []; G.level.traps = []; G.p.safe = 1e9; G.S.energyRegen = 0; return G; };
const press = (G, slot, s, more = {}) => { for (let t = 0; t < s; t += 1 / 30) G.update(1 / 30, { move: null, held: [0, 1, 2, 3, 4, 5].map((i) => i === slot), aim: { x: G.p.x + 1.5, y: G.p.y, target: null }, ...more }); };
test('a drone takes a moment to set up and a Siege Walker a good deal longer, and neither is there before it is done', () => {
  for (const [id, slot] of [['drone', 1], ['walker', 2]]) {
    const G = builder(), need = setupTime(SKILLS[id], G.S), full = G.p.energy = G.S.maxEnergy; press(G, slot, 0.05); assert.ok(G.p.act?.set, id); press(G, -1, need - 0.25); assert.equal(G.pets.length, 0, `${id}: not yet`); assert.equal(G.p.energy, full, 'and not paid for either'); press(G, -1, 0.4); assert.deepEqual(G.pets.map((t) => t.kind), [id]); assert.ok(Math.abs(G.p.energy - (full - SKILLS[id].cost(5))) < 0.01);
  }
  assert.ok(SKILLS.drone.setup >= 0.6 && SKILLS.walker.setup >= SKILLS.drone.setup * 2); assert.equal(setupTime(SKILLS.walker, { castMult: 2 }), SKILLS.walker.setup / 2); for (const id of ['turret', 'flamer', 'pylon', 'mine']) assert.ok(!SKILLS[id].setup, `${id} is dropped, not built`);
});
test('walking off, or doing something else, stops the work and costs nothing, but keys that were already down get a moment to come up', () => {
  const G = builder(), full = G.p.energy = G.S.maxEnergy, go = { move: { x: 1, y: 0 } }; press(G, 2, 0.6); press(G, -1, 0.1, go); assert.ok(!G.p.act?.set); assert.equal(G.p.energy, full); press(G, -1, 3); assert.equal(G.pets.length, 0);
  press(G, 1, 0.3, go); press(G, -1, 1.4); assert.equal(G.pets.length, 1, 'still running when the key went down'); press(G, 2, 0.6); press(G, 0, 0.1); assert.ok(!G.p.act?.set, 'firing stops it too');
});
test('canisters come from the drones, one each, and more drones cover more ground without hitting harder', () => {
  const thrown = (drones) => { const G = builder(); G.hero.skills.gas = 5; const out = [], lay = []; for (let i = 0; i < drones; i++) G.pets.push({ kind: 'drone', pid: 50 + i, x: G.p.x + 1, y: G.p.y + i * 0.6, r: 0.3, life: 50, maxLife: 50, t: 0, walk: 0, cd: 99, l: 5, face: 0 }); EFFECT.gas(G, { l: 5, S: G.S, p: G.p, x: G.p.x + 3, y: G.p.y, dir: 0, target: null }); for (const b of G.level.projs) if (b.lob) out.push([b.x, b.y]); for (let i = 0; i < 60; i++) { G.update(1 / 30, quiet); } for (const a of G.level.areas) if (a.team === 'p' && a.dps > 0) lay.push(a); return { G, n: out.length, own: out.some(([x, y]) => x === G.p.x && y === G.p.y), dps: lay.reduce((q, a) => q + a.dps, 0), lay }; };
  const none = thrown(0), three = thrown(3); assert.equal(none.n, 1); assert.ok(none.own, 'you throw it when you have no drones'); assert.equal(three.n, 3); assert.ok(!three.own, 'and keep your hands free when you do'); assert.ok(Math.abs(three.dps - none.dps) < 0.01 && none.dps > 0, `${three.dps} and ${none.dps}`); assert.ok(Math.hypot(three.lay[0].x - three.lay[1].x, three.lay[0].y - three.lay[1].y) > 0.5);
});
test('a wrench is swung, not shot: it hits what is in front, sparks to one more, and can block', async () => {
  const { meleeSwing } = await import('../src/game/skills.js'), { rollItem } = await import('../src/game/items.js'), { makeMonster } = await import('../src/game/monsters.js'), G = builder(), it = rollItem({ ilvl: 3, type: 'tool', rarity: 'normal' }); it.known = true; G.hero.equip.weapon = it; G.hero.equip.offhand = null; G.refresh();
  assert.ok(!G.S.weapon.gun && G.S.weapon.arc && G.S.weapon.range < 2.5, 'no longer a gun'); assert.ok(G.S.block > 0, `${G.S.block}`); const put = (dx, dy) => { const m = makeMonster('skitter', 5, G.p.x + dx, G.p.y + dy); m.life = m.maxLife = 1e6; m.dodge = 0; G.level.mons.push(m); return m; }, near = put(1.1, 0), next = put(3.4, 0), other = put(3.6, 1), behind = put(-1.1, 0), lost = (m) => 1e6 - m.life;
  G.level.projs = []; meleeSwing(G, 0); assert.ok(lost(near) > 0, 'the swing lands'); assert.equal(lost(behind), 0, 'not behind you'); assert.equal([next, other].filter((m) => lost(m) > 0).length, 1, 'one spark, one enemy'); assert.ok(lost(next) > 0 && lost(next) < lost(near) * 1.6); assert.equal(G.level.projs.length, 0, 'and nothing is fired');
});
