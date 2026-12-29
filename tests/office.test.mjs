// Head Office, floors 9 to 12: the clock, the staff, the Replacement and the Board.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { hurtMonster, hurtPlayer, shoot, alive } from '../src/game/combat.js';
import { makeMonster } from '../src/game/monsters.js';
import { generateFloor, FLOORS } from '../src/game/mapgen.js';
import { clearShot, hasLOS, isFree } from '../src/game/path.js';
import { working, late, timeLeft, ringing, clockLine, setClock, callTime, brightness, under } from '../src/game/office.js';
import { exposure, spots, knockOff } from '../src/game/senses.js';
import { kitOf, bestTricks, motionLine } from '../src/game/staff.js';
import { goalLine } from '../src/game/goals.js';
import { HOURS, CYCLE, STRIP, TERM, AUDIT, DELEGATE, COPY, MOTIONS, POWERS, TRICKS, SPARE_TRICKS, VOTE, STAMP, TORCH } from '../src/data/office.js';
import { MONSTERS, floorLevel, pace } from '../src/data/monsters.js';
import { FIRST, zoneOf, bossOf } from '../src/data/depth.js';
import { UNIQUE, SET } from '../src/data/named.js';
import { TALK } from '../src/data/talk.js';
import { makeSetPiece, baseOf } from '../src/game/items.js';
import { owing } from '../src/game/overtime.js';
import { SKILLS, CLASSES } from '../src/data/classes.js';
import { NOTICE } from '../src/data/senses.js';
import { canHold, WHY } from '../src/data/star.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import * as K from '../src/net/pack.js';
import { think, newMind } from '../tools/bot.mjs';

const stub = () => { const log = { said: [] }; return { log, banner: (a, b) => log.said.push(`${a}: ${b}`), message: (t) => log.said.push(t), rumble() {}, changed() {}, openPanel() {}, save(h) { log.hero = JSON.parse(JSON.stringify(h)); }, died() {}, revived() {}, hostGone() {} }; };
const idle = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });
const run = (all, s, ctl = idle) => { for (let t = 0; t < s; t += 1 / 30) for (const G of [all].flat()) G.update(1 / 30, ctl(G)); };
const start = (cls = 'marine', more = {}) => { const G = new Game(Object.assign(createHero('T', cls), { level: 26 }, more), stub()); G.run.lifts.push(5, 9); return G; };
/** An empty carpeted hall with the lights off, just after the start of Office Hours. */
const hall = (cls = 'marine', floor = 9, more = {}) => {
  const G = start(cls, more); G.enter(floor); const L = G.level; Object.assign(L, { mons: [], traps: [], objs: [], born: [], areas: [], clock: 1, bright: null }); L.block.fill(0);
  for (let y = 8; y < 34; y++) for (let x = 8; x < 34; x++) { L.tiles[y * L.w + x] = 1; L.kind[y * L.w + x] = 13; } Object.assign(G.p, { x: 20.5, y: 20.5, safe: 1e9 }); G.flowAt = null; return G;
};
const put = (G, key, dx, dy = 0, more = {}) => { const m = makeMonster(key, 1, G.p.x + dx, G.p.y + dy); Object.assign(m, { id: ++G.ids.n, state: 'chase', wake: true, stun: 0, pace: pace(G.hero.level, G.level.mlvl, G.run.tier) }, more); G.level.mons.push(m); return m; }; // pace: its numbers stay as they are given here
const prop = (G, type, dx, dy = 0, more = {}) => { const L = G.level, o = { type, x: G.p.x + dx, y: G.p.y + dy, i: 5000 + L.objs.length, solid: true, r: 0.7, ...more }; L.objs.push(o); L.block[(o.y | 0) * L.w + (o.x | 0)] = type === 'shutter' ? 2 : 1; L.bright = null; return o; };
const joinTo = (H) => { const hero = Object.assign(createHero('Friend', 'psion'), { level: 26 }), [a, b] = pair(); H.party = new Host(H); H.party.knock(a); b.send([['hi', K.VERSION, K.packLook(hero)]]); H.update(1 / 30, idle(H)); const w = b.drain().find((m) => m[0] === 'welcome'), G = new Game(hero, stub(), (g) => new Guest(g, b, w[1])); run([H, G], 0.3); return G; };

// ---------- the clock ----------
test('only Head Office has a clock, and every floor of it starts in Office Hours with the lights on', () => {
  let hazards = 0;
  for (let i = 1; i <= 40; i++) for (let f = 1; f <= FLOORS; f++) {
    const L = generateFloor(f, i * 104729); if (zoneOf(f) !== 2) { assert.equal(L.clock, -1); assert.ok(!working(L) && !late(L)); assert.equal(clockLine(L), null); assert.ok(!L.objs.some((o) => ['strip', 'shutter', 'desk'].includes(o.type))); assert.ok(L.traps.every((t) => t.kind !== 'shredder')); continue; }
    assert.ok(working(L)); assert.equal(L.glow, 1); assert.ok(L.objs.filter((o) => o.type === 'strip').length > 8); const br = brightness(L); let open = 0, bright = 0; for (let k = 0; k < L.tiles.length; k++) if (L.tiles[k] && !L.block[k]) { open++; bright += br[k] > 0; } assert.ok(bright / open > 0.55, `floor ${f}: ${bright / open}`);
    hazards += L.traps.length; assert.equal(L.water.some(Boolean), false);
    for (const o of L.objs) assert.ok(K.PROPS.includes(o.type) || ['up', 'down'].includes(o.type), o.type);
  }
  assert.ok(hazards / 160 > 4, `${hazards / 160} hazards a floor`);
});
test('the clock goes round by itself: 40 seconds of Office Hours, 25 After Hours, and a bell before each change', () => {
  const G = hall(); G.level.clock = 0; const marks = []; let was = 'on', bell = false;
  for (let t = 0; t < CYCLE * 2 + 0.3; t += 1 / 30) { G.update(1 / 30, idle(G)); const now = late(G.level) ? 'off' : 'on', r = ringing(G.level); if (r && !bell) marks.push(['bell', t]); if (now !== was) marks.push([now, t]); was = now; bell = r; }
  assert.deepEqual(marks.map((m) => m[0]), ['bell', 'off', 'bell', 'on', 'bell', 'off', 'bell', 'on']); const at = marks.map((m) => m[1]); assert.ok(Math.abs(at[1] - HOURS.open) < 0.2); assert.ok(Math.abs(at[3] - CYCLE) < 0.2); for (const i of [0, 2]) assert.ok(Math.abs(at[i + 1] - at[i] - HOURS.bell) < 0.1);
  assert.match(goalLine(G), /(Office|After) Hours: Staff .* in \d+ s$/); assert.equal(HOURS.open + HOURS.shut, CYCLE);
});
test('a shutter is a wall while it is down, opens After Hours, and hurts and throws out whatever is under it, monsters too', () => {
  const G = hall(), L = G.level, o = prop(G, 'shutter', 3); assert.ok(!hasLOS(L, G.p.x, G.p.y, G.p.x + 6, G.p.y)); setClock(G, HOURS.open); assert.ok(o.open); assert.equal(L.block[(o.y | 0) * L.w + (o.x | 0)], 0); assert.ok(hasLOS(L, G.p.x, G.p.y, G.p.x + 6, G.p.y));
  const m = put(G, 'clerk', 3, 0, { frozen: 1e9 }), life = m.life; Object.assign(G.p, { x: o.x, y: o.y, safe: 0 }); const mine = G.p.life = G.S.maxLife; setClock(G, 0); assert.ok(!o.open); assert.ok(m.life < life); assert.ok(G.p.life < mine && G.p.life > 0);
  for (const e of [m, G.p]) assert.ok(isFree(L, e.x, e.y, 0.3), 'nobody is left inside it'); G.p.safe = 1e9; for (let i = 0; i < 9; i++) G.dent(o, 1); assert.equal(o.type, 'rubble'); assert.equal(L.block[(o.y | 0) * L.w + (o.x | 0)], 0); setClock(G, HOURS.open); setClock(G, 0); assert.equal(L.block[(o.y | 0) * L.w + (o.x | 0)], 0, 'and once broken it stays open');
});
test('a strip light shows you up from far off in Office Hours, lamp or no lamp, until it is shot out', () => {
  const G = hall(), L = G.level, dark = exposure(L, { ...G.p, lit: 0 }); assert.equal(dark, NOTICE.dark); const o = prop(G, 'strip', 0, -3, { dir: 0 }); L.tiles[(o.y | 0) * L.w + (o.x | 0)] = 0; L.bright = null; const u = under(o); assert.ok(L.tiles[(u.y | 0) * L.w + (u.x | 0)]);
  assert.equal(exposure(L, { ...G.p, lit: 0 }), STRIP.seen); L.clock = HOURS.open + 1; assert.equal(exposure(L, { ...G.p, lit: 0 }), NOTICE.dark, 'the lights are off After Hours'); L.clock = 1; G.dent(o, 1); assert.ok(o.gone); assert.equal(exposure(L, { ...G.p, lit: 0 }), NOTICE.dark); assert.ok(!L.objs.includes(o));
});
test('staff at their desks leave you alone unless you come close, and get up when the lights go out', () => {
  const G = hall(), L = G.level; prop(G, 'strip', 0, -3, { dir: 0 }); const m = put(G, 'temp', 6, 0, { state: 'sleep', wake: false }); run(G, 2); assert.equal(m.state, 'sleep'); G.hear?.(0, 0, 0); m.x = G.p.x + NOTICE.desk - 0.3; run(G, 0.3); assert.notEqual(m.state, 'sleep');
  const q = put(G, 'clerk', 9, 0, { state: 'sleep', wake: false }), far = put(G, 'copier', 9, 3, { state: 'sleep', wake: false }); setClock(G, HOURS.open); assert.equal(q.state, 'search'); assert.equal(far.state, 'sleep', 'a copier has no legs'); G.lamp = false; assert.ok(late(L));
  const z = hall(); const mine = put(z, 'miner', 9, 0, { state: 'sleep', wake: false }); knockOff(z); assert.equal(mine.state, 'sleep', 'it is only for staff');
});
test('shredders only run in Office Hours, and hurt both sides', () => {
  const G = hall(), L = G.level, m = put(G, 'clerk', 0, 0, { stun: 1e9, life: 1e6, maxLife: 1e6 }); L.traps = [{ kind: 'shredder', x: G.p.x, y: G.p.y, r: 1, beat: 0 }]; G.p.safe = 0; let life = G.p.life = G.S.maxLife; run(G, 1); assert.ok(G.p.life < life && G.p.life > life * 0.3); assert.ok(m.life < 1e6); L.clock = HOURS.open + 1; m.stun = 0; L.mons.length = 0; G.S.lifeRegen = 0; life = G.p.life; run(G, 1); assert.ok(G.p.life >= life);
});

// ---------- the staff ----------
test('a Temp is let go 15 seconds after it wakes and is worth nothing then, but one who leads a pack stays', () => {
  const G = hall(), m = put(G, 'temp', 12, 12, { speed: 0 }), boss = put(G, 'temp', -11, 11, { speed: 0, elite: 2 }), z = put(G, 'temp', 12, -12, { state: 'sleep', wake: false }), xp = G.hero.xp, kills = G.hero.kills; run(G, TERM - 1); assert.ok(G.level.mons.includes(m)); run(G, 2); assert.ok(!G.level.mons.includes(m)); assert.ok(alive(boss) && alive(z)); assert.equal(G.hero.xp, xp); assert.equal(G.hero.kills, kills); assert.equal(G.level.items.length, 0);
});
test('a Clerk’s stamp tells everything near where you are, for five seconds', () => {
  const G = hall(), m = put(G, 'clerk', 1.2, 0, { cd: 0 }), z = put(G, 'temp', 0, STAMP.reach - 1, { state: 'sleep', wake: false }), out = put(G, 'temp', 0, 13, { state: 'sleep', wake: false }); G.p.safe = 0; G.hero.attrs.vitality = 900; G.refresh(); G.p.life = G.S.maxLife; G.lamp = false;
  for (let t = 0; t < 4 && !(G.p.stamped > 0); t += 1 / 30) G.update(1 / 30, idle(G)); assert.ok(G.p.stamped > STAMP.time - 0.2); assert.ok(spots(G, z)); assert.ok(!spots(G, out)); assert.ok(exposure(G.level, G.p) >= STAMP.reach); assert.ok(G.ui.log.said.some((s) => /stamped/.test(s))); G.level.mons = [out]; run(G, STAMP.time + 0.2); assert.equal(G.p.stamped, 0);
});
test('an Auditor takes credits with every hit and gives them all back when it dies, or leaves with them', () => {
  for (const kill of [true, false]) {
    const G = hall(), L = G.level; L.objs.push({ type: 'up', x: 28.5, y: 20.5, i: 900, solid: false, r: 0.5 }); G.hero.credits = 1000; G.p.safe = 0; G.hero.attrs.vitality = 900; G.refresh(); G.p.life = G.S.maxLife; const m = put(G, 'auditor', 4, 0, { cd: 0, life: 1e6, maxLife: 1e6 }); for (let t = 0; t < 25 && G.hero.credits === 1000; t += 1 / 30) G.update(1 / 30, idle(G));
    const lost = 1000 - G.hero.credits; assert.ok(lost > 0 && lost <= 1000 * AUDIT.most); assert.equal(G.fines[m.id], lost); if (kill) { hurtMonster(G, m, { phys: 1e9 }, { src: 'player' }); assert.ok(G.hero.credits >= 1000); assert.equal(G.fines[m.id], undefined); continue; }
    for (let t = 0; t < 60 && L.mons.includes(m); t += 1 / 30) G.update(1 / 30, idle(G)); assert.ok(!L.mons.includes(m), 'the audit is over'); assert.ok(G.hero.credits < 1000); assert.ok(G.ui.log.said.some((s) => /got away with/.test(s))); assert.equal(m.shots, AUDIT.shots);
  }
});
test('whatever hurts a Middle Manager is passed to the staff around it, until there are none', () => {
  const G = hall(), m = put(G, 'manager', 4, 0, { stun: 1e9 }), team = [put(G, 'clerk', 5, 1, { stun: 1e9 }), put(G, 'clerk', 5, -1, { stun: 1e9 })], other = put(G, 'miner', 5, 0, { stun: 1e9 }), life = [m, ...team, other].map((q) => q.life); G.S.critChance = 0;
  hurtMonster(G, m, { phys: 20 }, { src: 'player' }); assert.equal(m.life, life[0]); assert.ok(team.every((q, i) => q.life < life[i + 1])); assert.equal(other.life, life[3]); const gone = team.reduce((s, q, i) => s + life[i + 1] - q.life, 0); assert.ok(gone <= 20.5 * 1.6 && gone > 10, String(gone)); team[0].x = m.x + DELEGATE.reach + 2; team[1].life = 0; hurtMonster(G, m, { phys: 20 }, { src: 'player' }); assert.ok(m.life < life[0]);
  // two of them do not pass it back and forth for ever
  const two = hall(), a = put(two, 'manager', 3, 0, { stun: 1e9 }), b = put(two, 'manager', 4, 0, { stun: 1e9 }); hurtMonster(two, a, { phys: 1e6 }, { src: 'player' }); assert.ok(a.life <= 0 && b.life > 0);
});
test('Security only sees what its torch lights up, never settles down, and ends Office Hours early when it finds you', () => {
  const G = hall(), L = G.level, m = put(G, 'security', 5, 0, { state: 'search', wake: false, face: 0 }); prop(G, 'strip', 0, -3, { dir: 0 }); G.crew = [G.p]; G.p.shown = 10; assert.ok(!spots(G, m), 'it is looking the other way'); m.face = Math.PI; assert.ok(spots(G, m)); m.x = G.p.x + TORCH.reach + 1; assert.ok(!spots(G, m)); Object.assign(m, { x: G.p.x + 5, face: Math.PI, heard: { x: G.p.x, y: G.p.y, at: G.time, wait: 9, path: null } });
  L.clock = 5; run(G, 0.2); assert.equal(m.state, 'chase'); assert.ok(timeLeft(L) <= HOURS.bell && working(L)); assert.ok(ringing(L)); run(G, HOURS.bell); assert.ok(late(L)); assert.equal(callTime(G), false, 'only once'); const z = hall(), q = put(z, 'security', 12, 12, { state: 'search', wake: false }); z.lamp = false; z.p.x = 9; z.p.y = 9; for (let i = 0; i < 20; i++) { run(z, 1); if (q.state === 'chase') break; assert.equal(q.state, 'search'); }
});
test('a Copier prints weaker copies of the last thing that died near it, a few at a time, and they are worth next to nothing', () => {
  const G = hall(), L = G.level, c = put(G, 'copier', 5, 0, { cd: 0, life: 1e6, maxLife: 1e6 }); run(G, 6); assert.equal(L.mons.length, 1, 'nothing has died yet'); const m = put(G, 'clerk', 6, 1); hurtMonster(G, m, { phys: 1e9 }, { src: 'env' }); L.items.length = 0; run(G, 3); const made = L.mons.filter((q) => q.copy); assert.equal(made.length, 1); assert.equal(made[0].key, 'clerk'); assert.ok(made[0].maxLife / made[0].pace.life < m.maxLife && made[0].noLoot && made[0].xp < m.xp * 0.2);
  L.mons.filter((q) => q.copy).forEach((q) => { q.stun = 1e9; q.life = q.maxLife = 1e6; }); for (let i = 0; i < 10; i++) { run(G, 3); L.mons.filter((q) => q.copy).forEach((q) => { q.stun = 1e9; }); } assert.equal(L.mons.filter((q) => q.copy).length, COPY.most); hurtMonster(G, c, { phys: 1e9 }, { src: 'player' }); assert.ok(!alive(c)); const n = L.mons.length; run(G, 8); assert.ok(L.mons.length <= n, 'a broken one prints nothing');
});
test('nobody in a hidden room is woken, handed a hit or printed from through its wall, until the wall is down', () => {
  const G = hall(), L = G.level, y = 20.5; for (let j = 8; j < 34; j++) L.tiles[j * L.w + 24] = 0; L.vaults = [{ x: 25, y: 18, w: 5, h: 5, cx: 27, cy: 20, door: { x: 24, y: 20 } }];
  const m = put(G, 'manager', 2.5, 0, { cd: 0, life: 1e6, maxLife: 1e6 }), inside = [put(G, 'clerk', 5.5, 0, { state: 'sleep', wake: false, vault: L.vaults[0] }), put(G, 'copier', 6.5, 1, { state: 'sleep', wake: false, vault: L.vaults[0] })];
  assert.ok(inside.every((q) => Math.hypot(q.x - m.x, q.y - m.y) < Math.min(DELEGATE.reach, COPY.reach))); run(G, 0.1); hurtMonster(G, m, { phys: 20 }, { src: 'player' }); assert.ok(m.life < 1e6, 'nobody to pass it to'); assert.ok(inside.every((q) => q.life === q.maxLife));
  const c = put(G, 'clerk', 2, 1); hurtMonster(G, c, { phys: 1e9 }, { src: 'env' }); assert.ok(!inside[1].last); G.p.stamped = 3; run(G, 4); assert.ok(inside.every((q) => q.state === 'sleep'), inside.map((q) => q.state).join());
  L.tiles[20 * L.w + 24] = 1; Object.assign(m, { x: G.p.x + 2.5, y, cd: 0 }); run(G, 0.2); assert.equal(inside[0].state, 'chase');
});
test('a shutter that shuts you in breaks after a few hits, and the bot knows it, so it never counts a floor it could not finish as cleared', () => {
  const G = hall(), L = G.level; for (let k = 0; k < L.tiles.length; k++) { const x = k % L.w, y = (k / L.w) | 0; if (x < 8 || y < 8 || x > 33 || y > 33 || (x === 24 && y !== 20)) L.tiles[k] = 0; } const o = prop(G, 'shutter', 4), m = put(G, 'clerk', 9, 0, { state: 'sleep', wake: false, life: 1e6, maxLife: 1e6 }), st = newMind(); L.task = null;
  for (let t = 0; t < 25 && o.type === 'shutter'; t += 1 / 30) G.update(1 / 30, think(G, st, 1 / 30) || idle(G)); assert.equal(o.type, 'rubble'); assert.ok(L.clock < HOURS.open, 'it did not just wait'); assert.ok(m.life > 0 && L.mons.includes(m));
});
test('what a Copier prints comes out on its own side of a wall', () => {
  for (let i = 0; i < 12; i++) { const G = hall(), L = G.level; for (let x = 8; x < 34; x++) L.tiles[21 * L.w + x] = 0; G.p.y = 19.5; put(G, 'copier', 3, 0.9, { cd: 0, last: { key: 'temp', lvl: 1 } }); run(G, 2); const made = L.mons.find((q) => q.copy); assert.ok(made); assert.ok(made.y < 21, `${made.y}`); }
});
test('anyone in Head Office who can lead a pack can be Employee of the Month, and there is a reason for each', () => { for (const k in MONSTERS) if (canHold(k)) assert.ok(WHY[k], k); assert.ok(!canHold('manager') && !canHold('copier') && canHold('security')); });

// ---------- the Replacement ----------
test('the Replacement has a trick for every active skill of every class, and two different ones for anybody', () => {
  for (const id in SKILLS) if (!SKILLS[id].passive && SKILLS[id].time !== undefined) assert.ok(TRICKS[id] || SKILLS[id].soon || ['plating', 'repair', 'secondwind'].includes(id), id);
  for (const w in SPARE_TRICKS) for (const id of SPARE_TRICKS[w]) assert.ok(TRICKS[id], id);
  for (const cls in CLASSES) { const h = createHero('A', cls), t = bestTricks(h); assert.equal(t.length, 2); assert.notEqual(TRICKS[t[0]][0], TRICKS[t[1]][0]); h.skills = Object.fromEntries(Object.keys(SKILLS).filter((id) => SKILLS[id].cls === cls).map((id, i) => [id, i + 1])); assert.equal(bestTricks(h).length, 2); }
});
test('it waits on floor 10 with your class, your kit and your skills, and no hit of its takes more than a quarter of your life', () => {
  for (const cls in CLASSES) {
    const G = start(cls); G.enter(10); const m = G.level.mons.find((q) => q.key === 'double'); assert.ok(m); assert.equal(m.kit.cls, cls); assert.equal(m.kit.equip.weapon.base, G.hero.equip.weapon.base); assert.equal(m.kit.tricks.length, 2); G.p.safe = 0; G.p.life = G.S.maxLife; hurtPlayer(G, { phys: 1e6 }, m, {}); assert.ok(G.p.life > 0 && G.p.life >= G.S.maxLife * 0.74, `${G.p.life} of ${G.S.maxLife}`);
  }
  const G = start(); G.enter(10); const sp = G.hero.skillPoints, m = G.level.mons.find((q) => q.key === 'double'); hurtMonster(G, m, { phys: 1e9 }, { src: 'player' }); assert.equal(G.hero.skillPoints, sp + 1); assert.ok(G.hero.quests.double);
});
test('it uses every kind of trick without a fault, and each one can hurt you', () => {
  const kinds = {}; for (const id in TRICKS) kinds[TRICKS[id][0]] ||= id;
  for (const kind in kinds) {
    const G = hall('marine', 10), m = put(G, 'double', 2.6, 0, { special: 0, life: 1e6, maxLife: 1e6 }); m.kit = { ...kitOf(G.hero), tricks: [kinds[kind], kinds[kind]] }; G.hero.attrs.vitality = 900; G.refresh(); G.p.safe = 0; G.S.lifeRegen = 0; let low = G.p.life = G.S.maxLife, used = false;
    for (let t = 0; t < 14; t += 1 / 30) { G.update(1 / 30, idle(G)); used ||= ['aim', 'slam', 'rush'].includes(m.state) || m.fast > 0 || m.ward > 0 || m.special > 3; low = Math.min(low, G.p.life); assert.ok(Number.isFinite(m.x + m.y + G.p.life)); } assert.ok(used, kind); assert.ok(low < G.S.maxLife, kind);
  }
});
test('with something solid in the way, the Replacement and the Board walk round it instead of shooting at it all day', () => {
  for (const key of ['double', 'treasurer', 'secretary']) {
    const G = hall('marine', key === 'double' ? 10 : 12), m = put(G, key, 4, 0, { life: 1e6, maxLife: 1e6, special: 1e9, gaps: { gavel: 1e9, shield: 1e9, temps: 1e9 } }); if (key === 'double') m.kit = { ...kitOf(G.hero), weapon: 'rifle' }; prop(G, 'lift', 2); G.hero.attrs.vitality = 900; G.refresh(); G.p.life = G.S.maxLife; G.S.lifeRegen = 0;
    assert.ok(hasLOS(G.level, m.x, m.y, G.p.x, G.p.y) && !clearShot(G.level, m.x, m.y, G.p.x, G.p.y), key); G.p.safe = 0; run(G, 8); assert.ok(clearShot(G.level, m.x, m.y, G.p.x, G.p.y), key); assert.ok(G.p.life < G.S.maxLife, key);
  }
});

// ---------- the Board ----------
const board = (n = 3) => { const G = hall('marine', 12), all = ['chair', 'treasurer', 'secretary'].slice(0, n).map((k, i) => put(G, k, 5, i * 3 - 3, { life: 1e6, maxLife: 1e6 })); G.S.lifeRegen = 0; return { G, L: G.level, all }; };
test('the Board stops the clock, votes every 20 seconds with a warning first, and a motion wears off', () => {
  const { G, L } = board(), seen = []; let was = null, warned = 0; run(G, 0.2); assert.ok(L.held && working(L)); assert.match(clockLine(L).say, /stopped/);
  for (let t = 0; t < 75; t += 1 / 30) { G.update(1 / 30, idle(G)); G.p.life = G.S.maxLife; if (L.board.next) warned += 1 / 30; const k = L.motion?.k || null; if (k && k !== was) { seen.push(k); assert.ok(warned > VOTE.notice - 0.2, `${k} was read out for ${warned} s`); warned = 0; assert.match(goalLine(G), new RegExp(MOTIONS[k].name)); if (k === 'dark') assert.ok(late(L)); } if (was === 'dark' && !k) assert.ok(working(L)); was = k; }
  assert.ok(seen.length >= 3); for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1]); assert.ok(!seen.includes('level'), 'nothing to share out while they are all unhurt');
});
test('under No Standing Still, standing still hurts and moving does not', () => {
  for (const move of [false, true]) { const { G, L } = board(1); L.mons.length = 0; L.motion = { k: 'still', t: 6 }; G.p.safe = 0; G.p.life = G.S.maxLife; run(G, 4, (g) => ({ ...idle(g), move: move ? { x: Math.sin(g.time * 3), y: Math.cos(g.time * 3) } : null })); if (move) assert.equal(G.p.life, G.S.maxLife); else assert.ok(G.p.life < G.S.maxLife && G.p.life > G.S.maxLife * 0.4, `${G.p.life / G.S.maxLife}`); assert.match(`${motionLine(L).name}, ${motionLine(L).say}`, /No Standing Still/); }
});
test('a Restructure shares their life out evenly, and never changes how much there is', () => {
  const { G, L, all } = board(); run(G, 0.1); all[0].life = 2e5; all[1].life = 9e5; const sum = all.reduce((s, m) => s + m.life, 0); L.board.t = 0; L.board.next = 'level'; run(G, 0.05); assert.ok(all.every((m) => Math.abs(m.life - sum / 3) < 1)); assert.ok(L.motion && L.motion.k === 'level');
});
test('each member of the Board that dies leaves its power to the others', () => {
  const used = (m, k, G) => { let n = 0; for (let t = 0; t < 40; t += 1 / 30) { G.update(1 / 30, idle(G)); G.p.life = G.S.maxLife; if (k === 'gavel' ? m.state === 'slam' : k === 'temps' ? m.state === 'call' : m.ward > POWERS.shield.time - 0.1) n++; for (const q of G.level.mons) if (q.key === 'temp') q.life = 0; G.level.mons = G.level.mons.filter((q) => q.life > 0); } return n; };
  { const { G, all } = board(); assert.equal(used(all[0], 'temps', G), 0); } { const { G, all, L } = board(); L.mons = [all[2]]; for (const k of ['gavel', 'temps', 'shield']) { all[2].gaps = { gavel: 0, shield: 0, temps: 0 }; assert.ok(used(all[2], k, G) > 0, k); } }
  const { G, all } = board(), m = all[1]; m.ward = 3; const life = m.life; hurtMonster(G, m, { phys: 1000 }, { src: 'env' }); const shielded = life - m.life; m.ward = 0; const now = m.life; hurtMonster(G, m, { phys: 1000 }, { src: 'env' }); assert.ok(shielded < (now - m.life) * 0.4);
});
test('the floor is only won when the last of them is dead, and then the clock starts again', () => {
  const G = start(); G.enter(12); G.p.safe = 1e9; const L = G.level, all = L.mons.filter((m) => m.def.boss); assert.equal(all.length, 3); assert.equal(new Set(all.map((m) => `${m.x},${m.y}`)).size, 3); hurtMonster(G, all[0], { phys: 1 }, { src: 'player' }); run(G, 0.6); assert.ok(all.every((m) => m.state !== 'sleep'), 'they all get up together'); assert.ok(L.held);
  for (const [i, m] of all.entries()) { assert.equal(G.hero.tierUnlocked, 1); hurtMonster(G, m, { phys: 1e9 }, { src: 'player' }); assert.equal(Boolean(G.run.cleared.board), i === 2); } assert.equal(G.hero.tierUnlocked, 1, 'there is more mine under it'); assert.ok(G.reachable(13)); assert.ok(!L.held); run(G, 3); assert.equal(L.mons.filter((m) => alive(m)).length, 0);
});

// ---------- together ----------
test('co-op: one clock for everyone, and the same shutters, strips and shredders', () => {
  const H = start(), G = joinTo(H); G.run.lifts.push(9); H.enter(9); G.enter(9); run([H, G], 0.5); H.p.safe = G.p.safe = 1e9; assert.ok(Math.abs(H.level.clock - G.level.clock) < 0.3); assert.equal(G.level.zone, 2); const shut = (X) => X.level.objs.filter((o) => o.type === 'shutter').map((o) => `${o.i}${Boolean(o.open)}`).sort().join(); assert.equal(shut(G), shut(H)); assert.ok(shut(H).length);
  assert.deepEqual([...G.level.kind], [...H.level.kind]); assert.deepEqual([...G.level.block], [...H.level.block]); setClock(H, HOURS.open - 0.5); run([H, G], 1.2); assert.ok(late(H.level) && late(G.level)); assert.equal(shut(G), shut(H)); assert.deepEqual([...G.level.block], [...H.level.block]); assert.ok(shut(H).includes('true')); run([H, G], HOURS.shut + 1); assert.ok(working(H.level) && working(G.level)); assert.ok(Math.abs(H.level.clock - G.level.clock) < 0.3); assert.deepEqual([...G.level.block], [...H.level.block]);
  const s = G.level.objs.find((o) => o.type === 'strip'); G.live(true); G.dent(s, 1); G.live(false); run([H, G], 0.4); assert.ok(!H.level.objs.some((o) => o.i === s.i)); assert.ok(!G.level.objs.some((o) => o.i === s.i));
});
test('co-op: the clock goes round for a friend on a floor where the host is not', () => { const H = start(), G = joinTo(H); G.run.lifts.push(9); H.run.lifts.push(9); G.enter(9); run([H, G], 0.5); G.p.safe = 1e9; assert.equal(H.level.floor, 0); const L = H.levels[9]; setClock(Object.assign(Object.create(H), { level: L, here: false }), HOURS.open - 1); run([H, G], 2); assert.ok(late(L)); assert.ok(late(G.level)); });
test('co-op: a stamp, a motion and the Replacement look the same to a friend', () => {
  const H = start(), G = joinTo(H); G.run.lifts.push(9); H.enter(10); G.enter(10); run([H, G], 0.5); H.p.safe = G.p.safe = 1e9; const a = H.level.mons.find((m) => m.key === 'double'), b = G.level.mons.find((m) => m.key === 'double'); assert.deepEqual(b.kit, JSON.parse(JSON.stringify(a.kit))); assert.ok(['marine', 'psion'].includes(b.kit.cls)); assert.equal(b.kit.tricks.length, 2);
  H.party.team.get(1).p.stamped = 0; H.live?.(true); H.wire?.('stamp', 1); H.wire?.('motion', 'still', 8); H.live?.(false); run([H, G], 0.2); assert.ok(G.p.stamped > 0); assert.ok(!(H.p.stamped > 0)); assert.equal(G.level.motion?.k, 'still'); run([H, G], 9); assert.equal(G.level.motion, null);
});
test('co-op: a Temp that is let go leaves both screens, and a fine stays with whoever paid it', () => {
  const H = start(), G = joinTo(H); G.run.lifts.push(9); H.enter(9); G.enter(9); run([H, G], 0.5); H.p.safe = G.p.safe = 1e9; const m = H.level.mons.find((q) => q.key === 'temp' && !q.elite), id = m.id; Object.assign(m, { state: 'chase', wake: true, speed: 0, left: 0.5 }); assert.ok(G.level.mons.some((q) => q.id === id)); run([H, G], 1.5); assert.ok(!H.level.mons.some((q) => q.id === id)); assert.ok(!G.level.mons.some((q) => q.id === id));
  const c = H.level.mons.find((q) => q.key === 'auditor'); if (!c) return; G.fines[c.id] = 50; const had = G.hero.credits, his = H.hero.credits; H.live(true); hurtMonster(H, c, { phys: 1e9 }, { src: 'player' }); H.live(false); run([H, G], 0.4); assert.ok(G.hero.credits >= had + 50); assert.ok(H.hero.credits >= his); assert.equal(G.fines[c.id], undefined);
});
test('nonsense about the clock from another computer is ignored', () => { const H = start(), G = joinTo(H); G.run.lifts.push(9); H.enter(9); G.enter(9); run([H, G], 0.3); const was = G.level.clock; for (const v of [NaN, -5, 1e9, 'x', null]) { G.party.play?.('clock', [v, 'x'], G.level); assert.ok(G.level.clock >= 0 && G.level.clock < CYCLE); } for (const v of [['nope', 5], ['constructor', 5], [null, 1e9]]) G.party.play?.('motion', v, G.level); assert.equal(G.level.motion ?? null, null); assert.ok(Number.isFinite(was)); });
/** Two players in the same empty hall, with one monster of the host's beside the friend. */
const prey = (key, more = {}) => {
  const H = start(), G = joinTo(H); G.run.lifts.push(9); H.enter(9); G.enter(9); run([H, G], 0.4); for (const X of [H, G]) { const L = X.level; Object.assign(L, { mons: [], traps: [], objs: [], born: [], areas: [], bright: null }); L.block.fill(0); for (let y = 8; y < 34; y++) for (let x = 8; x < 34; x++) { L.tiles[y * L.w + x] = 1; L.kind[y * L.w + x] = 13; } X.p.safe = 1e9; }
  Object.assign(H.p, { x: 9.5, y: 9.5 }); Object.assign(G.p, { x: 28.5, y: 28.5, safe: 0 }); G.hero.attrs.vitality = 900; G.refresh(); G.p.life = G.S.maxLife; run([H, G], 0.4);
  const m = makeMonster(key, 1, G.p.x - 2, G.p.y); Object.assign(m, { id: ++H.ids.n, state: 'chase', wake: true, cd: 0, life: 1e6, maxLife: 1e6 }, more); H.level.born.push(m); return { H, G, m };
};
test('co-op: a Clerk that hits a friend stamps the friend and nobody else', () => {
  const { H, G } = prey('clerk'); for (let t = 0; t < 12 && !(G.p.stamped > 0); t += 1 / 30) run([H, G], 1 / 30); assert.ok(G.p.stamped > 0); assert.ok(!(H.p.stamped > 0)); run([H, G], 0.2); assert.ok([...H.party.team.values()].some((a) => a.p.stamped > 0), 'the host has to know, because its staff do the looking');
});
test('co-op: an Auditor fines the friend it hits, out of the friend’s own credits', () => {
  const { H, G, m } = prey('auditor'); G.hero.credits = H.hero.credits = 1000; for (let t = 0; t < 20 && G.hero.credits === 1000; t += 1 / 30) run([H, G], 1 / 30); assert.ok(G.hero.credits < 1000 && G.hero.credits >= 1000 * (1 - AUDIT.most)); assert.equal(H.hero.credits, 1000); assert.equal(G.fines[m.id], 1000 - G.hero.credits);
});

// ---------- loot, Overtime and the town ----------
test('The Night Shift hits harder After Hours, and in the dark with your lamp out, and not under a light', () => {
  const G = hall('marine', 9), hit = () => { const m = put(G, 'clerk', 3, 0, { life: 1e6, maxLife: 1e6, stun: 1e9 }); hurtMonster(G, m, { phys: 1000 }, { src: 'player' }); G.level.mons = []; return Math.round(1e6 - m.life); };
  const wear = (id) => { const it = makeSetPiece(id); it.known = true; G.hero.equip[baseOf(it).slot === 'module' ? 'module1' : baseOf(it).slot] = it; }, base = () => { G.refresh(); G.S.crit = 0; return G.S.night || 0; };
  base(); setClock(G, 1, true); const plain = hit(); assert.ok(plain > 0); let last = 0; for (const id of ['night_implant', 'night_module', 'night_boots', 'night_chest']) { wear(id); const n = base(); assert.ok(n >= last); last = n; } assert.ok(last >= 100, `${last}% with all four`);
  const more = Math.round(plain * (1 + last / 100)), near = (a, b, why) => assert.ok(Math.abs(a - b) <= 2, `${why}: ${a}, not ${b}`), look = (lamp) => { G.p.lamp = lamp; run(G, 0.5); base(); };
  look(true); near(hit(), plain, 'lamp on'); look(false); near(hit(), more, 'in the dark'); prop(G, 'strip', 0, -0.75, { dir: 0, solid: false }); G.level.block.fill(0); G.level.bright = null; if (brightness(G.level)[(G.p.y | 0) * G.level.w + (G.p.x | 0)] > 0) { look(false); near(hit(), plain, 'under a strip light'); } else assert.fail('no light');
  setClock(G, HOURS.open + 5, true); look(true); near(hit(), more, 'After Hours');
});
test('a set or unique from Head Office only turns up that deep, and every one of them can', () => {
  const from = ['handcuffs', 'redtape', 'replyall', 'hotdesk', 'corneroffice', 'takeover', 'glassceiling', 'brainstorm', 'severance']; assert.equal(new Set(from).size, 9); for (const id of from) assert.ok(UNIQUE[id].lvl >= 17 && UNIQUE[id].lvl <= floorLevel(12, 3), id); assert.equal(SET.nightshift.pieces.length, 4);
});
test('a Temp that leaves an Overtime floor counts towards the quota, so it can always be met', () => {
  const G = start('marine', { tierUnlocked: 3, quests: { over: true } }); G.overShift(); const at = [...Array(20)].map((_, i) => FIRST + i).find((f) => zoneOf(f) === 2 && !bossOf(f)); G.run.met = at - 1; G.enter(at); G.p.safe = 1e9; const L = G.level; assert.equal(L.zone, 2); assert.ok(L.clock >= 0); assert.match(goalLine(G), /^Overtime \d+: Quota: \d+ to go · Office Hours: /);
  const was = owing(L), m = L.mons.find((q) => q.key === 'temp' && !q.elite && q.quota); assert.ok(m); Object.assign(m, { state: 'chase', wake: true, speed: 0, left: 0.2 }); run(G, 0.6); assert.ok(!L.mons.includes(m)); assert.equal(owing(L), was - 1);
});
test('the Acting Board runs every fifteenth floor of Overtime, and all three of them have to go', () => {
  const G = start('marine', { tierUnlocked: 3, quests: { over: true } }), f = FIRST + 14; assert.equal(bossOf(f), 'board'); G.overShift(); G.run.met = f - 1; G.enter(f); G.p.safe = 1e9; const L = G.level; assert.deepEqual(L.quota, { n: 3, need: 3, boss: true }); assert.match(goalLine(G), /Kill the Acting Board/);
  Object.assign(G.p, { x: L.bossAt.x, y: L.bossAt.y }); run(G, 1); const board = L.mons.filter((m) => m.def.boss); assert.equal(board.length, 3); for (const m of board) { assert.ok(!L.objs.some((o) => o.type === 'down')); hurtMonster(G, m, { phys: 1e12 }, { src: 'env' }); run(G, 0.3); } assert.ok(L.objs.some((o) => o.type === 'down')); assert.ok(!Object.keys(G.hero.quests).some((k) => /^board/.test(k))); assert.ok(!G.ui.log.said.some((s) => /Meeting Adjourned/.test(s)));
});
test('the town hears about the Board and the Replacement', () => {
  const G = start(); G.enter(12); G.p.safe = 1e9; Object.assign(G.p, { x: G.level.bossAt.x, y: G.level.bossAt.y }); run(G, 1); for (const m of G.level.mons.filter((q) => q.def.boss)) hurtMonster(G, m, { phys: 1e12 }, { src: 'env' }); run(G, 0.3); assert.equal(G.hero.news.at(-1).k, 'board');
  G.enter(10); G.p.safe = 1e9; const m = G.level.mons.find((q) => q.key === 'double'); hurtMonster(G, m, { phys: 1e12 }, { src: 'env' }); run(G, 0.3); assert.equal(G.hero.news.at(-1).k, 'double'); for (const who in TALK) assert.ok(TALK[who].board?.length && TALK[who].double?.length, who);
});

test('someone who arrives just as the lights change gets the shutters right', () => {
  for (const end of [HOURS.open, CYCLE]) for (const before of [0.0004, 0.004, 0.02, 0.05]) {
    const H = start(), F = joinTo(H), shutters = (G) => G.level.objs.filter((o) => o.type === 'shutter'), show = (G) => shutters(G).map((o) => `${o.i} ${Boolean(o.open)} ${Boolean(o.solid)} ${G.level.block[(o.y | 0) * G.level.w + (o.x | 0)]}`).join();
    H.enter(10); H.level.mons.length = 0; setClock(H, end === CYCLE ? HOURS.open + 1 : 1); H.p.safe = F.p.safe = 1e9; assert.ok(shutters(H).length > 0);
    F.enter(10); H.level.clock = end - before; for (let i = 0; i < 90; i++) for (const G of [F, H]) G.update(1 / 120, idle(G));
    assert.equal(F.level.floor, 10); assert.equal(late(F.level), late(H.level)); assert.equal(late(H.level), end === HOURS.open); assert.equal(show(F), show(H), `${before} s before ${end}`);
  }
});
