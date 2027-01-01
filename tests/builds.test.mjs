// Gear made for one way of playing: levels, damage and recharging for single skills, and the powers that change how those skills work.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/world.js';
import { computeStats, createHero } from '../src/game/hero.js';
import { SKILLS, hard, recharge } from '../src/data/classes.js';
import { STATS, fmtStat } from '../src/data/stats.js';
import { BASES, barred } from '../src/data/bases.js';
import { KNACKS, K, NEEDS } from '../src/data/knacks.js';
import { PROTOCOLS, SETS, UNIQUES, powersOf } from '../src/data/named.js';
import { itemLines, makeUnique } from '../src/game/items.js';
import { damage } from '../src/game/fit.js';
import { makeMonster } from '../src/game/monsters.js';
import { hurtPlayer } from '../src/game/combat.js';

const stub = () => ({ banner() {}, message() {}, rumble() {}, changed() {}, openPanel() {}, save() {}, died() {}, revived() {}, hostGone() {} });
const look = (G, i, at) => ({ move: null, held: [0, 1, 2, 3, 4, 5].map((k) => k === i), aim: { x: at.x, y: at.y, target: null } });
const run = (G, s, i = -1, at = { x: G.p.x + 1, y: G.p.y }, each) => { for (let t = 0; t < s; t += 1 / 30) { G.p.energy = 1e4; if (G.p.life > 0) G.p.life = G.S.maxLife; G.update(1 / 30, look(G, i, at)); each?.(t); } };
const BASE = { marine: 'rifle1', psion: 'focus1', engineer: 'tool1', miner: 'pick1' };
/** An empty hall with somebody who knows these skills. gift: powers and stats as their gear would give them. */
function hall(cls, skills, { knack, stats = {}, base = BASE[cls], forms = {} } = {}) {
  const h = createHero('T', cls); h.level = 40; Object.assign(h.attrs, { vitality: 300, might: 200, reflex: 20, focus: 200 }); h.skills = Object.fromEntries(skills.map((id) => [id, 8])); h.forms = forms; h.slots = ['attack', ...skills, ...Array(5).fill(null)].slice(0, 6); Object.assign(h.equip.weapon, { base, stats: { ...stats } });
  const G = new Game(h, stub()); G.enter(3); const L = G.level; Object.assign(L, { mons: [], traps: [], objs: [], born: [], areas: [], falls: [], piles: [], vaults: [] }); L.tiles.fill(0); L.block.fill(0); for (let y = 20; y < 40; y++) for (let x = 20; x < 40; x++) L.tiles[y * L.w + x] = 1; Object.assign(G.p, { x: 30.5, y: 30.5, face: 0, safe: 1e9 });
  const fresh = G.refresh.bind(G); G.refresh = () => { fresh(); G.S.crit = 0; G.S.procs = []; if (knack) G.S.knack = { ...G.S.knack, ...knack }; }; G.refresh(); return G;
}
const foe = (G, dx, dy = 0, life = 1e8) => { const m = makeMonster('skitter', 10, G.p.x + dx, G.p.y + dy); Object.assign(m, { life, maxLife: life, state: 'chase', wake: true, stun: 999, res: {}, cd: 999, id: 5000 + G.level.mons.length }); G.level.mons.push(m); return m; };
const lost = (m) => m.maxLife - m.life;
/** Uses the skill once on a spot, and lets everything come down. */
const once = (G, at, wait = 2.5) => { let n = 0; for (let t = 0; t < 1.2 && !n; t += 1 / 30) { const was = G.p.act; G.p.energy = 1e4; G.update(1 / 30, look(G, 1, at)); if (!was && G.p.act) n++; } run(G, wait, -1, at); };

test('every skill a class can use has its own levels, damage and recharging, in plain words', () => {
  for (const { id, name, own, cls, cd, type } of Object.values(SKILLS)) { if (!cls) continue; assert.equal(Boolean(STATS[`lv_${id}`]), !own, id); if (own) continue; assert.equal(fmtStat(`lv_${id}`, 3), `+3 to ${name}`); assert.equal(Boolean(STATS[`sd_${id}`]), type !== 'passive', id); assert.equal(Boolean(STATS[`cd_${id}`]), Boolean(cd), id); }
  const all = [...UNIQUES.map((u) => u.stats), ...SETS.flatMap((s) => [...s.pieces.map((p) => p.stats), ...Object.values(s.bonus)]), ...PROTOCOLS.map((p) => p.stats)]; for (const s of all) for (const k in s) assert.ok(STATS[k], k);
});
test('levels from gear add up, show in the skill, and need a point of your own first', () => {
  const h = createHero('T', 'marine'); h.level = 40; h.skills = { rail: 3 }; h.equip.weapon.stats = { lv_rail: 4, lv_grenade: 4, sd_rail: 50, cd_rail: 25, skillAll: 1 }; const S = computeStats(h); assert.equal(S.skill('rail'), 8); assert.equal(S.skill('grenade'), 0); assert.equal(S.extra('rail'), 5); assert.equal(S.extra('burst'), 1); assert.equal(S.boost('rail'), 1.5); assert.equal(S.boost('burst'), 1);
  const bare = computeStats({ ...h, equip: { ...h.equip, weapon: { ...h.equip.weapon, stats: {} } } }); assert.ok(Math.abs(recharge(SKILLS.rail, bare) / recharge(SKILLS.rail, S) - 1.25) < 1e-9); assert.equal(recharge(SKILLS.grenade, bare), recharge(SKILLS.grenade, S)); assert.ok(Math.abs(hard(S, 'rail', 8) / hard(bare, 'rail', 8) - 1.5) < 1e-9); assert.ok(damage({ ...h, slots: ['rail'] }, S) > damage({ ...h, slots: ['rail'] }, bare) * 1.2, 'and Fit Check knows');
});
const HITS = { marine: [['burst', 2], ['grenade', 3], ['rail', 3], ['strike', 1.1, 'blade1'], ['charge', 2], ['slam', 1.5, 'hammer1']], psion: [['ember', 3], ['immolate', 3], ['flare', 3], ['shard', 2], ['nova', 1.5], ['spark', 1.2], ['chain', 3]], engineer: [['mine', 2], ['gas', 3], ['turret', 3], ['flamer', 2.5], ['pylon', 3], ['walker', 3], ['drone', 3]], miner: [['twincut', 1.1], ['hookline', 3], ['breakthrough', 1.1], ['scatter', 1.6], ['shoulder', 2], ['bringdown', 3]] };
for (const cls of Object.keys(HITS)) test(`${cls}: damage for one skill makes that skill hit harder`, () => {
  for (const [id, dx, base] of HITS[cls]) { const avg = (v) => { let sum = 0; for (let i = 0; i < 6; i++) { const G = hall(cls, [id], { base, stats: v ? { [`sd_${id}`]: v } : {} }), m = foe(G, dx); once(G, m, 3); sum += lost(m); } return sum / 6; }, a = avg(0), b = avg(400); assert.ok(a > 0, `${id} does nothing`); assert.ok(b / a > 2.2, `${id}: ${(b / a).toFixed(2)} times`); }
});

test('Frag Grenade throws more, Frost Nova throws ice, and Proximity Mine lays more', () => {
  const go = (cls, id, knack, dx, dy = 0) => { const G = hall(cls, [id], { knack }), m = foe(G, dx, dy); once(G, { x: G.p.x + 3, y: G.p.y }, 2); return lost(m); }; assert.equal(go('marine', 'grenade', null, 3, 3.4), 0); assert.ok(go('marine', 'grenade', { grenadier: 2 }, 3, 3.4) > 0); assert.equal(go('psion', 'nova', null, 6), 0); assert.ok(go('psion', 'nova', { icicles: 10 }, 6) > 0);
  const G = hall('engineer', ['mine'], { knack: { minefield: 1 } }); once(G, { x: 33, y: 30.5 }, 0.5); assert.equal(G.pets.filter((t) => t.kind === 'mine').length, 2); for (let i = 0; i < 9; i++) { G.p.cds = {}; once(G, { x: 33 + (i % 3), y: 28 + i * 0.6 }, 0.2); } assert.equal(G.pets.filter((t) => t.kind === 'mine' && t.life > 0).length, 12);
});
test('Railshot hits harder for each one it went through', () => { const go = (knack, form) => { const G = hall('marine', ['rail'], { knack, forms: form ? { rail: form } : {} }), all = [1.5, 2.5, 3.5, 4.5].map((d) => foe(G, d)); once(G, { x: 36, y: 30.5 }, 0.5); return all.map(lost); }; const a = go({ longshot: 200 }); assert.ok(a[3] > a[0] * 2.5, a.map(Math.round).join()); assert.ok(a[0] > 0); });
test('Seismic Slam, Ember Lance and Shoulder Through shorten what is recharging', () => {
  const slam = (knack) => { const G = hall('marine', ['slam', 'charge'], { knack, base: 'hammer1' }); for (const d of [1, 1.3, -1.1]) foe(G, d); G.p.cds = { charge: 9 }; once(G, { x: 31, y: 30.5 }, 0.5); return G.p.cds.charge; }; assert.ok(slam() - slam({ landslide: 1 }) > 2.8);
  const ember = (knack) => { const G = hall('psion', ['ember'], { knack }); foe(G, 2); G.p.cds = { flare: 9 }; once(G, { x: 33, y: 30.5 }, 0.5); return G.p.cds.flare; }; assert.ok(ember() - ember({ kindling: 1 }) > 0.9);
  const ram = (n) => { const G = hall('miner', ['shoulder'], { knack: { stampede: 3 } }); for (let i = 0; i < n; i++) foe(G, 1.2 + i * 0.8); once(G, { x: 35, y: 30.5 }, 0.8); return G.p.cds.shoulder; }; assert.equal(ram(3), 0); assert.ok(ram(2) > 0);
});
test('Arc Bolts set off lightning, and a Siege Walker fires more', () => {
  const G = hall('psion', ['spark'], { knack: { live: 100 } }), m = foe(G, 1.2), far = foe(G, 3.5, 2.2); once(G, m, 1); assert.ok(lost(far) > 0);
  const walk = (knack) => { const W = hall('engineer', ['walker'], { knack }), q = foe(W, 3); once(W, { x: 31.5, y: 30.5 }, 8); return lost(q); }; assert.ok(walk({ salvo: 3 }) > walk() * 1.4);
});
test('whatever dies in your gas leaves some behind, thinner each time, and it comes to an end', () => {
  const go = (knack) => { const G = hall('engineer', ['gas'], { knack }); for (let i = 0; i < 30; i++) foe(G, 3 + (i % 6) * 0.5, Math.floor(i / 6) * 0.5 - 1, 20); once(G, { x: 33.5, y: 30.5 }, 0.9); return G; }; assert.equal(go().level.areas.filter((a) => a.el === 'toxin').length, 1); const G = go({ spread: 1 }), all = G.level.areas.filter((a) => a.el === 'toxin'); assert.ok(all.length > 2 && all.length <= K.spread.most, `${all.length}`); assert.ok(all.every((a) => (a.gen || 0) <= K.spread.gens)); run(G, 12); assert.equal(G.level.areas.filter((a) => a.el === 'toxin').length, 0);
});
test('Brace answers everybody close by', () => {
  const go = (knack) => { const G = hall('miner', ['brace'], { knack }), m = foe(G, 1), q = foe(G, -1.2); G.p.safe = 0; for (let t = 0; t < 0.15; t += 1 / 30) G.update(1 / 30, look(G, 1, m)); hurtPlayer(G, { phys: 10 }, m); return [lost(m), lost(q)]; }; const [a, none] = go(), [b, some] = go({ backhand: 80 }); assert.ok(a > 0 && b > 0); assert.equal(none, 0); assert.ok(some > 0);
});
test('every build has a unique and a Protocol, falls only for the class that can use it, and says what it does', () => {
  const powers = Object.keys(NEEDS).filter((k) => ['grenadier', 'longshot', 'landslide', 'kindling', 'icicles', 'live', 'minefield', 'spread', 'salvo', 'roofer', 'stampede', 'backhand'].includes(k)); assert.equal(powers.length, 12); const by = {};
  for (const k of powers) { const cls = SKILLS[NEEDS[k][0]].cls, u = UNIQUES.find((q) => q.knack?.[0] === k), p = PROTOCOLS.filter((q) => powersOf(q).some(([id]) => id === k)); assert.ok(u && u.only === cls, k); assert.ok(!barred(cls, BASES[u.base].type), u.name); assert.ok(p.length, `no Protocol for ${k}`); (by[cls] ||= []).push(k); const it = makeUnique(u.id); it.known = true; const l = itemLines(it).map((q) => q.t); assert.ok(l.includes(KNACKS[k](u.knack[1])), k); assert.ok(l.some((t) => t.includes(SKILLS[NEEDS[k][0]].name)) ); assert.ok(!l.some((t) => /undefined|NaN|lv_|sd_|cd_/.test(t)), l.join()); } for (const cls of Object.keys(BASE)) assert.equal(by[cls].length, 3, cls);
  for (const cls of Object.keys(BASE)) assert.ok(SETS.some((s) => s.only === cls && Object.values(s.bonus).some((b) => Object.keys(b).some((k) => k.startsWith('sd_')))), cls);
});
