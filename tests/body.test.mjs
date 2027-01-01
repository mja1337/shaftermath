import test from 'node:test';
import assert from 'node:assert/strict';
import { hero, needs, LATE } from '../src/render/gl/body.js';
import { forge } from '../src/render/gl/forge.js';
import { Rig, modelOf, TIER, TIER_GLOW } from '../src/render/gl/rig.js';
import { MODELS } from '../src/render/gl/models.js';
import { apex } from '../src/render/gl/apex.js';
import { Assets } from '../src/render/gl/assets.js';
import { carve } from '../src/render/gl/sculpt.js';
import { itemModel } from '../src/render/gl/renderer.js';
import { drawHero } from '../src/render/actors.js';
import { BASES } from '../src/data/bases.js';
import { SKILLS } from '../src/data/classes.js';
import * as K from '../src/net/pack.js';

const TYPES = ['rifle', 'shotgun', 'pistol', 'blade', 'hammer', 'focus', 'tool', 'pick'], SLOTS = ['helm', 'chest', 'gloves', 'belt', 'boots'];
const look = (cls, wt, tier = 0) => ({ time: 0, p: { x: 5, y: 5, face: 0, act: null, hurt: 0, dash: null, dead: false, chill: 0 }, hero: { cls, equip: { weapon: wt ? { base: wt + (tier || 1), rarity: 'normal' } : null, ...(tier ? Object.fromEntries(SLOTS.map((s) => [s, { base: s + tier, rarity: 'normal' }])) : {}) }, alt: {} }, S: { weapon: { type: wt } } });
/** Draws frame after frame, and keeps every part that was asked for. */
const stage = (G) => { let parts = []; const R = new Rig((name, M) => parts.push([name, M])); return (dt = 1 / 60) => { G.time += dt; parts = []; return { pose: hero(R, G), parts }; }; };
const sound = (parts, what) => { for (const [n, M] of parts) { assert.ok(MODELS[n] || apex[n], `${what}: there is no model called ${n}`); for (let i = 0; i < 12; i++) assert.ok(Number.isFinite(M[i]), `${what}: ${n} is nowhere`); } };

test('every class can be drawn in any gear, with any weapon, doing anything, and every part exists', () => {
  const acts = [null, ...['attack', 'fix', ...Object.keys(SKILLS)].map((id) => ({ id, look: id === 'attack' ? 'swing' : 'cast' })), { id: 'attack', look: 'shoot' }];
  for (const cls of ['marine', 'psion', 'engineer', 'miner']) for (const tier of [0, 1, 4]) for (const wt of [null, ...TYPES]) {
    const G = look(cls, wt, tier), draw = stage(G); for (const a of acts) { for (const t of [0, 0.1, 0.2, 0.45]) { G.p.act = a && { ...a, t, dur: 0.5, fireAt: a.look === 'shoot' ? 0.075 : 0.19 }; sound(draw(0.03).parts, `${cls} ${wt} ${a?.id}`); } }
    G.p.act = null; G.p.dash = { t: 0.2 }; sound(draw().parts, 'dash'); G.p.dash = null; G.p.dead = true; for (let i = 0; i < 60; i++) sound(draw(0.03).parts, 'falling');
  }
});
test('a foot that is on the ground stays where it is, whichever way they run', () => {
  for (const cls of ['marine', 'psion', 'engineer', 'miner']) for (const way of [0, 0.8, 1.57, 2.6, Math.PI, -1.2]) for (const speed of [2, 4.1, 5.5]) {
    const G = look(cls, 'rifle', 2), draw = stage(G), boot = { marine: 'marBoot', psion: 'psiBoot', engineer: 'engiBoot', miner: 'engiBoot' }[cls]; let last = null, planted = 0, worst = 0;
    for (let i = 0; i < 90; i++) {
      G.p.x += (Math.cos(way) * speed) / 60; G.p.y += (Math.sin(way) * speed) / 60; const feet = draw().parts.filter(([n]) => n.startsWith(boot)).map(([, M]) => [M[3], M[7], M[11]]); assert.equal(feet.length, 2);
      if (i > 40) feet.forEach((f, k) => { const low = Math.min(...[f, last[k]].map((q) => q[2])), flat = Math.abs(f[2] - last[k][2]) < 1e-4 && low < 0.06; if (flat) { planted++; worst = Math.max(worst, Math.hypot(f[0] - last[k][0], f[1] - last[k][1])); } }); last = feet;
    }
    assert.ok(planted > 4, `${cls} ${way} ${speed}: feet do touch the ground (${planted})`); assert.ok(worst < 0.001, `${cls} ${way} ${speed}: slid ${worst.toFixed(4)} in a frame`);
  }
});
test('the hand is out in front when the shot leaves, however quick the shot', () => {
  for (const dur of [0.3, 0.5, 0.667, 1]) { const G = look('psion', 'focus'), draw = stage(G); for (let i = 0; i < 40; i++) draw(); const from = draw().pose.hand[0]; let out = null; const a = { id: 'attack', look: 'shoot', t: 0, dur, fireAt: dur * 0.15 }; while (a.t < a.fireAt) { a.t += 1 / 60; G.p.act = a; out = draw().pose.hand[0]; } assert.ok(out > from + 0.12, `${dur} s: ${from.toFixed(2)} to ${out.toFixed(2)}`); }
});
test('a hit pushes them away from where it came from, and it soon passes', () => {
  const lean = (hitA) => { const G = look('marine', 'rifle', 2), draw = stage(G), head = () => draw().parts.find(([n]) => n === 'marHelmB')[1]; for (let i = 0; i < 40; i++) draw(); const h = head(); G.p.hurt = 0.18; G.p.hitA = hitA; let far = [0, 0]; for (let i = 0; i < 12; i++) { const m = head(); G.p.hurt = Math.max(0, G.p.hurt - 1 / 60); if (Math.hypot(m[3] - h[3], m[7] - h[7]) > Math.hypot(...far)) far = [m[3] - h[3], m[7] - h[7]]; } for (let i = 0; i < 90; i++) draw(); const e = head(); assert.ok(Math.hypot(e[3] - h[3], e[7] - h[7]) < 0.02); return far; };
  assert.ok(lean(0)[0] < -0.03); assert.ok(lean(Math.PI)[0] > 0.03); assert.ok(lean(Math.PI / 2)[1] < -0.03); assert.ok(lean(null)[0] < -0.03);
});
test('somebody who dies is seen to fall, in what they were wearing', () => {
  const G = look('engineer', 'tool', 3), draw = stage(G), top = (l) => Math.max(...l.filter(([n]) => /Helm|Chest/.test(n)).map(([, M]) => M[11])); for (let i = 0; i < 20; i++) draw(); const up = top(draw().parts); G.p.dead = true; G.hero.equip = { weapon: null }; let l; for (let i = 0; i < 90; i++) l = draw().parts; assert.ok(l.some(([n]) => n === 'engiChestC')); assert.ok(top(l) < up * 0.45, `${up} to ${top(l)}`);
});
test('friends see gloves, belt and boots, the weapon on the back, and what is being done', () => {
  const it = (base) => ({ base, rarity: 'rare', protocol: null }), h = { name: 'Ash', cls: 'marine', level: 9, equip: { weapon: it('rifle2'), gloves: it('gloves2'), belt: it('belt1'), boots: it('boots3') }, alt: { weapon: it('hammer2') } };
  const got = K.cleanLook(JSON.parse(JSON.stringify(K.packLook(h)))).hero; for (const s of ['weapon', 'gloves', 'belt', 'boots']) assert.equal(got.equip[s].base, h.equip[s].base); assert.equal(got.back.base, 'hammer2');
  const odd = K.cleanLook({ ...JSON.parse(JSON.stringify(K.packLook(h))), back: { base: 'nonsense', rarity: 'x' }, equip: { boots: 7 } }).hero; assert.ok(!odd.back); assert.equal(odd.equip.boots, null);
});

const CLS = ['marine', 'psion', 'engineer', 'miner'], BEST = [5, 6, 7], OFF = ['shield', 'relay', 'pistol', 'pick'];
/** What is drawn of somebody: names, places and colours. have: what has been made already. */
const seen = (G, have, n = 30) => { let l = []; const R = new Rig((...a) => l.push(a), have); for (let i = 0; i < n; i++) { G.time += 1 / 60; l = []; hero(R, G); } return l; }, names = (l) => l.map(([n]) => n);

test('tiers 5 to 7: every class has every part, with any weapon, fighting, running and falling', () => {
  for (const cls of CLS) for (const tier of BEST) for (const wt of TYPES) for (const off of [null, ...OFF]) {
    const G = look(cls, wt, tier), draw = stage(G); if (off) G.hero.equip.offhand = { base: off + tier, rarity: 'set' }; for (const a of [null, { look: 'swing' }, { look: 'shoot' }, { look: 'cast' }]) { G.p.act = a && { id: 'attack', ...a, t: 0.19, dur: 0.5, fireAt: 0.1 }; G.p.x += 0.07; sound(draw(0.03).parts, `${cls} ${wt} ${tier}`); } G.p.act = null; G.p.dead = true; for (let i = 0; i < 40; i++) sound(draw(0.05).parts, 'falling');
  }
});
test('tiers 5 to 7: each piece of armour changes the shape of every class, and no two tiers share one', () => {
  for (const cls of CLS) for (const slot of SLOTS) {
    const worn = [4, 5, 6, 7].map((t) => { const G = look(cls, 'rifle', 4); G.hero.equip[slot] = { base: slot + t, rarity: 'normal' }; return new Set(names(seen(G))); });
    for (const [i, a] of worn.entries()) for (const [j, b] of worn.entries()) if (i > j) assert.ok([...a].some((n) => !b.has(n)), `${cls} ${slot}: ${i + 4} and ${j + 4} look alike`);
  }
  for (const type of [...TYPES, 'shield', 'relay']) for (const t of BEST) { assert.ok(apex[modelOf(type + t)], type + t); if (type === 'pick') assert.ok(apex[`pick${t}Hot`]); }
  for (const list of [TIER, TIER_GLOW]) { assert.equal(list.length, 7); assert.equal(new Set(list).size, 7); }
});
test('late loading: nothing of tiers 5 to 7 is made at the start, and until it is there everybody is drawn in tier 4', () => {
  assert.deepEqual(Object.keys(apex).filter((n) => MODELS[n]), []);
  for (const cls of CLS) for (const t of BEST) for (const [wt, off] of [['rifle', null], ['pick', 'pick'], ['focus', 'shield'], ['tool', 'relay'], ['pistol', 'pistol'], ['hammer', null]]) {
    const dressed = (n, have) => { const G = look(cls, wt, n); if (off) G.hero.equip.offhand = { base: off + n, rarity: 'rare' }; return [seen(G, have), G]; }, asked = new Set(), [now, G] = dressed(t, (l) => { l.forEach((n) => asked.add(n)); return false; });
    assert.deepEqual(now, dressed(4)[0], `${cls} ${wt} ${t}: the same as tier 4, to the last colour`); assert.deepEqual([...asked].sort(), needs(G.hero).sort(), 'and what is missing was sent for'); for (const n of asked) assert.ok(apex[n], n);
    const there = dressed(t, () => true)[0]; assert.ok(names(there).every((n) => MODELS[n] || asked.has(n)), 'nothing is drawn that was not asked for'); assert.ok([...asked].every((n) => names(there).includes(n) || /Hot$/.test(n) || n.startsWith('skirtLow')), `and nothing is asked for in vain: ${[...asked].filter((n) => !names(there).includes(n))}`);
  }
  // Half of it there: a place changes all at once, or not at all
  for (const t of BEST) { const l = names(seen(look('marine', 'rifle', t), (n) => !n.includes(`marPack${t}`))); assert.ok(l.includes('marChestC') && !l.includes(`marChest${t}`) && !l.includes('haloMar') && l.includes(`marHelm${t}`)); }
  assert.deepEqual(needs({ cls: 'marine', equip: { weapon: { base: 'rifle4' }, chest: { base: 'chest4' } } }), []); assert.deepEqual(needs(undefined), []); assert.deepEqual(needs({ cls: 'psion', equip: { weapon: { base: 'focus6' }, offhand: { base: 'implant1' } } }), ['focus6']);
});
test('late loading: each model is sent for once, and again if it did not arrive', async () => {
  const a = Object.assign(Object.create(Assets.prototype), { m: { old: {} }, late: new Set() }), sent = []; a.fetch = (n) => sent.push(n); assert.equal(a.have(['old']), true); assert.equal(a.have(['old', 'chest6', 'helm6']), false); a.have(['chest6']); assert.deepEqual(sent, ['chest6', 'helm6']); a.m.chest6 = a.m.helm6 = {}; assert.equal(a.have(['chest6', 'helm6']), true);
  const warn = console.warn, later = globalThis.setTimeout; let again = null; console.warn = () => {}; globalThis.setTimeout = (f) => (again = f); try { const b = Object.assign(Object.create(Assets.prototype), { m: {}, late: new Set(['pick5']), rough: new Set(), pool: { all: [1] }, sculpt: () => Promise.reject(new Error('offline')) }); await b.fetch('pick5'); assert.ok(b.late.has('pick5') && again); again(); assert.ok(!b.late.has('pick5')); } finally { console.warn = warn; globalThis.setTimeout = later; }
});
test('on the floor: tiers 5 to 7 of everything have a model of their own, and lie there as tier 4 until it is made', () => {
  for (const [id, b] of Object.entries(BASES)) { const t = +id.slice(-1); if (!(t > 4) || b.type === 'implant' || b.type === 'module') continue; const it = { base: id, rarity: 'rare' }; assert.equal(itemModel(it)[0], id); assert.ok(apex[id], id); assert.deepEqual(itemModel(it, 0, () => false), itemModel({ base: `${b.type}4`, rarity: 'rare' }), id); }
});
test('tiers 5 to 7: every model can be sculpted, is about as heavy as the old best, and is used somewhere', () => {
  const used = new Set([...Object.keys(BASES), 'pick5Hot', 'pick6Hot', 'pick7Hot', ...Object.values(LATE).flatMap((c) => Object.values(c).flat(2))]);
  for (const [n, [cell, fn, loose]] of Object.entries(apex)) { assert.ok(used.has(n), `${n} is never drawn`); const m = carve(fn, cell * (loose || 2.1)); assert.ok(m.tris > 20 && m.tris < 6000, `${n}: ${m.tris} triangles in the simple one`); for (let i = 0; i < 3; i++) assert.ok(m.hi[i] - m.lo[i] < 1.6, `${n} is ${m.hi[i] - m.lo[i]} across`); }
});
test('tiers 5 to 7: the sharp pieces are whole, and nobody who is fully dressed is much heavier than in tier 4', () => {
  const made = {}, mesh = (n, big) => (made[`${n} ${big}`] ||= (() => { const [cell, fn] = apex[n] || MODELS[n]; return carve(fn, cell * big); })()), at = (v) => new Float32Array(v.data.buffer);
  for (const n in apex) { const a = mesh(n, 2), f = at(a); for (let i = 0; i < a.verts; i++) { for (let k = 0; k < 3; k++) { assert.ok(Number.isFinite(f[i * 7 + k]), `${n}: a corner is nowhere`); assert.ok(f[i * 7 + k] >= a.lo[k] - 0.02 && f[i * 7 + k] <= a.hi[k] + 0.02, `${n}: a corner is outside its own box`); } } for (const i of a.index) assert.ok(i < a.verts, `${n}: a triangle without a corner`); }
  for (const cls of CLS) { const arm = { marine: 'rifle', psion: 'focus', engineer: 'tool', miner: 'pick' }[cls], heavy = (t) => names(seen(look(cls, arm, t), () => true, 2)).reduce((n, k) => n + mesh(k, 2).tris, 0), old = heavy(4); for (const t of BEST) assert.ok(heavy(t) < old * 1.45, `${cls} in tier ${t}: ${heavy(t)} triangles against ${old}`); }
});
test('what floats round tier 7 stays close to them, trails behind when they run, and falls when they do', () => {
  for (const cls of CLS) {
    const G = look(cls, 'rifle', 7), draw = stage(G), mine = LATE[cls].chest[2].filter((n) => /halo|gyro|shard|rock/.test(n)), air = (l) => l.filter(([n]) => mine.includes(n)).map(([, M]) => [M[3] - G.p.x, M[7] - G.p.y, M[11]]); assert.ok(mine.length); let l; for (let i = 0; i < 60; i++) l = air(draw().parts); assert.ok(l.length > 1);
    for (const [x, y, z] of l) assert.ok(Math.hypot(x, y) < 0.5 && z > 0.4 && z < 1.4, `${cls}: ${x} ${y} ${z}`); const still = l.reduce((s, q) => s + q[0], 0) / l.length;
    for (let i = 0; i < 90; i++) { G.p.x += 5 / 60; l = air(draw().parts); for (const q of l) assert.ok(Math.hypot(q[0], q[1]) < 0.8, `${cls} leaves it behind`); } assert.ok(l.reduce((s, q) => s + q[0], 0) / l.length < still, `${cls}: it trails`);
    G.p.dead = true; for (let i = 0; i < 180; i++) l = air(draw().parts); for (const q of l) assert.ok(q[2] < 0.25 && q[2] > -0.1, `${cls}: it lies at ${q[2]}`);
    G.p.dead = false; for (let i = 0; i < 240; i++) l = air(draw().parts); for (const q of l) assert.ok(q[2] > 0.4, `${cls}: it rises again`);
  }
});
test('a block of ice has no holes, even where two faces are almost level, and a set turns the ice green on everybody', () => {
  const C = forge({ cell: 0.01, lo: [9, 9, 9], hi: [-9, -9, -9] }), closed = (pts) => { C.mesh.length = 0; C.gem(pts, { wire: 1 }); const q = C.mesh[0], at = (i) => q.p.slice(i * 3, i * 3 + 3), sum = [0, 0, 0]; let all = 0; for (let i = 0; i < q.i.length; i += 3) { const [a, b, c] = [at(q.i[i]), at(q.i[i + 1]), at(q.i[i + 2])], u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], out = q.n.slice(q.i[i] * 3, q.i[i] * 3 + 3), side = Math.sign(n[0] * out[0] + n[1] * out[1] + n[2] * out[2]); n.forEach((w, k) => (sum[k] += w * side)); all += Math.hypot(...n); } return Math.hypot(...sum) / all; };
  const box = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? 0.1 : -0.1, i & 2 ? 0.1 : -0.1, i & 4 ? 0.1 : -0.1]); assert.ok(closed(box) < 1e-6);
  for (const lift of [0.0002, 0.0005, 0.001, 0.003, 0.02]) assert.ok(closed([...box, [0.1 + lift, 0.02, 0.03]]) < 0.012, `a corner ${lift} above its face`);
  for (const cls of CLS) { const G = look(cls, 'rifle', 6), glow = (rarity) => { for (const k of SLOTS) G.hero.equip[k] = { base: k + 6, rarity }; return seen(G).find(([n]) => n === LATE[cls].chest[1][1])[3]; }; const [r, g, b] = glow('set'), plain = glow('rare'), gold = glow('unique'); assert.ok(g > r && g > b && plain[2] > plain[0] && gold[0] > gold[2], `${cls}: ${[r, g, b]}`); }
});
test('Classic 2D draws every tier of everything in colours that exist, and each tier differently', () => {
  for (const cls of CLS) for (const wt of TYPES) { const pics = [1, 2, 3, 4, 5, 6, 7].map((t) => { const G = look(cls, wt, t), calls = [], ctx = new Proxy({}, { get: (_, k) => (...a) => { for (const v of a) assert.ok(typeof v !== 'number' || Number.isFinite(v), `${cls} ${wt}${t}: ${String(k)}`); calls.push(String(k), ...a); }, set: (_, k, v) => { if (/Style$/.test(k)) assert.match(String(v), /^(#[0-9a-f]{3,8}|rgba?\([\d., ]+\))$/i, `${cls} ${wt}${t}: ${String(k)}`); calls.push(k, v); return true; } }); G.p.walk = 0; G.hero.equip.offhand = { base: (wt === 'pick' || wt === 'pistol' ? wt : 'shield') + t, rarity: 'rare' }; drawHero(ctx, 0, 0, G); return calls.join(); }); assert.equal(new Set(pics).size, 7, `${cls} ${wt}`); }
});
