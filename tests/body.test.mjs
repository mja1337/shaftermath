import test from 'node:test';
import assert from 'node:assert/strict';
import { hero } from '../src/render/gl/body.js';
import { Rig } from '../src/render/gl/rig.js';
import { MODELS } from '../src/render/gl/models.js';
import { SKILLS } from '../src/data/classes.js';
import * as K from '../src/net/pack.js';

const TYPES = ['rifle', 'shotgun', 'pistol', 'blade', 'hammer', 'focus', 'tool', 'pick'], SLOTS = ['helm', 'chest', 'gloves', 'belt', 'boots'];
const look = (cls, wt, tier = 0) => ({ time: 0, p: { x: 5, y: 5, face: 0, act: null, hurt: 0, dash: null, dead: false, chill: 0 }, hero: { cls, equip: { weapon: wt ? { base: wt + (tier || 1), rarity: 'normal' } : null, ...(tier ? Object.fromEntries(SLOTS.map((s) => [s, { base: s + tier, rarity: 'normal' }])) : {}) }, alt: {} }, S: { weapon: { type: wt } } });
/** Draws frame after frame, and keeps every part that was asked for. */
const stage = (G) => { let parts = []; const R = new Rig((name, M) => parts.push([name, M])); return (dt = 1 / 60) => { G.time += dt; parts = []; return { pose: hero(R, G), parts }; }; };
const sound = (parts, what) => { for (const [n, M] of parts) { assert.ok(MODELS[n], `${what}: there is no model called ${n}`); for (let i = 0; i < 12; i++) assert.ok(Number.isFinite(M[i]), `${what}: ${n} is nowhere`); } };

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
