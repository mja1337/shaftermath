// Characters, built from balls and limbs in 3D and sorted by depth, so they turn convincingly to face any way.
import { shade, rgba } from './iso.js';
import { CLASSES } from '../data/classes.js';
import { walking } from '../game/senses.js';

const INK = '#0b0d10';
let parts = [], C = null, X = 0, Y = 0, ca = 1, sa = 0, K = 1, white = 0;

function begin(ctx, x, y, a, k, flash) { C = ctx; X = x; Y = y; ca = Math.cos(a); sa = Math.sin(a); K = k; white = flash; parts = []; }
// f forwards, s to the right, u up, all in pixels at scale 1
function P(f, s, u) { const wx = f * ca - s * sa, wy = f * sa + s * ca; return [X + (wx - wy) * 0.707 * K, Y + (wx + wy) * 0.354 * K - u * K, wx + wy + u * 0.35]; }
const ball = (f, s, u, r, c, o = {}) => { const [x, y, d] = P(f, s, u); parts.push({ t: 0, x, y, d: d + (o.d || 0), r: r * K, c, ...o }); };
const limb = (a, b, w, c, o = {}) => { const [x, y, d] = P(...a), [x1, y1, d1] = P(...b); parts.push({ t: 1, x, y, x1, y1, d: (d + d1) / 2 + (o.d || 0), w: w * K, c, ...o }); };

function end() {
  parts.sort((a, b) => a.d - b.d);
  C.lineCap = 'round';
  C.strokeStyle = C.fillStyle = INK;
  for (const p of parts) {
    if (p.glow) continue;
    if (p.t) { C.lineWidth = p.w + 2.6; C.beginPath(); C.moveTo(p.x, p.y); C.lineTo(p.x1, p.y1); C.stroke(); } else { C.beginPath(); C.ellipse(p.x, p.y, p.r + 1.3, (p.r + 1.3) * (p.sq || 1), 0, 0, 7); C.fill(); }
  }
  for (const p of parts) {
    const c = white ? '#ffffff' : p.c;
    if (p.t) {
      C.strokeStyle = c; C.lineWidth = p.w; C.beginPath(); C.moveTo(p.x, p.y); C.lineTo(p.x1, p.y1); C.stroke();
      if (!white && !p.glow && p.w > 3) { C.strokeStyle = shade(p.c, 0.22); C.lineWidth = p.w * 0.35; C.beginPath(); C.moveTo(p.x - p.w * 0.18, p.y - p.w * 0.16); C.lineTo(p.x1 - p.w * 0.18, p.y1 - p.w * 0.16); C.stroke(); }
    } else {
      C.fillStyle = c; C.beginPath(); C.ellipse(p.x, p.y, p.r, p.r * (p.sq || 1), 0, 0, 7); C.fill();
      if (!white && !p.glow) { C.fillStyle = rgba('#000000', 0.22); C.beginPath(); C.ellipse(p.x + p.r * 0.22, p.y + p.r * 0.3 * (p.sq || 1), p.r * 0.74, p.r * 0.62 * (p.sq || 1), 0, 0, 7); C.fill(); C.fillStyle = shade(p.c, 0.24); C.beginPath(); C.ellipse(p.x - p.r * 0.24, p.y - p.r * 0.3 * (p.sq || 1), p.r * 0.5, p.r * 0.42 * (p.sq || 1), 0, 0, 7); C.fill(); }
    }
  }
}
export function shadow(ctx, x, y, r) { ctx.fillStyle = 'rgba(0,0,0,.42)'; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.5, 0, 0, 7); ctx.fill(); }

const WEAPON_DRAW = {
  pistol: (h, c) => { limb(h, [h[0] + 9, h[1], h[2] + 1], 3.4, c); },
  rifle: (h, c, g) => { limb([h[0] - 6, h[1], h[2]], [h[0] + 17, h[1], h[2] + 1], 3.8, c); limb([h[0] + 3, h[1], h[2] - 3], [h[0] + 3, h[1], h[2] - 6], 2.6, c); ball(h[0] + 18, h[1], h[2] + 1, 1.3, g, { glow: true, d: 3 }); },
  shotgun: (h, c) => { limb([h[0] - 5, h[1], h[2]], [h[0] + 13, h[1], h[2]], 5.2, c); limb([h[0] + 4, h[1], h[2] - 1.5], [h[0] + 9, h[1], h[2] - 1.5], 4.6, '#6b4a2a'); },
  blade: (h, c, g, up) => { limb(h, [h[0] + 6 + 14 * (1 - up), h[1], h[2] + 20 * up + 2], 2.8, g, { d: 2 }); limb(h, [h[0] + 2, h[1], h[2] + 2], 4, c); },
  hammer: (h, c, g, up) => { const e = [h[0] + 5 + 14 * (1 - up), h[1], h[2] + 20 * up + 2]; limb([h[0] - 5, h[1], h[2] - 5], e, 3, '#5a4632'); limb([e[0], e[1] - 6, e[2]], [e[0], e[1] + 6, e[2]], 8.4, c, { d: 3 }); },
  focus: (h, c, g) => { ball(h[0] + 5, h[1], h[2] + 5, 3.6, g, { d: 3 }); ball(h[0] + 5, h[1], h[2] + 5, 1.6, '#ffffff', { glow: true, d: 4 }); },
  tool: (h, c, g) => { limb(h, [h[0] + 10, h[1], h[2] + 3], 3.4, c); ball(h[0] + 12, h[1], h[2] + 3.6, 2.4, g, { glow: true, d: 3 }); },
  fist: () => {},
};
const TIER_METAL = ['#6b7078', '#5f7f9b', '#54586a', '#a9aebf'], TIER_GLOW = ['#ffcf8a', '#5fd0ff', '#ff9a4c', '#c08bff'];

/** Any two-legged person. look: colours and build. act: 0..1 attack progress or null. */
function person(o) {
  const w = o.walk, sw = o.moving ? Math.sin(w) * 6.5 : 0, bob = o.moving ? Math.abs(Math.cos(w)) * 1.6 : Math.sin(o.time * 2.2 + o.id) * 0.5, b = o.bulk || 1, lean = o.lean || 0;
  const hit = o.act === null ? 0 : Math.sin(Math.min(1, o.act * 1.25) * Math.PI);
  if (o.robe) { limb([0, 0, 3], [0, 0, 17 + bob], 15 * b, shade(o.color, -0.25)); ball(0, 0, 3.5, 8.4 * b, shade(o.color, -0.35), { sq: 0.6 }); } else for (const s of [-1, 1]) { const k = s * sw; limb([0, s * 4 * b, 14 + bob], [k * 0.6 + 1, s * 4.2 * b, 7], 5.6 * b, shade(o.color, -0.35)); limb([k * 0.6 + 1, s * 4.2 * b, 7], [k + 1, s * 4.2 * b, 1.2], 5 * b, o.boots || '#2c3036'); }
  const T = 27 + bob;
  limb([lean * 0.3, 0, 15 + bob], [lean, 0, T], 13.5 * b, o.color);
  if (o.plate) ball(lean + 3.4, 0, T - 3, 5.6 * b, o.plate);
  if (o.pack) { limb([-7 * b, 0, 17 + bob], [-7 * b, 0, T], 8 * b, o.pack); if (o.packGlow) ball(-10 * b, 0, T - 2, 1.8, o.packGlow, { glow: true }); }
  for (const s of [-1, 1]) ball(lean, s * 8.6 * b, T, 5.1 * b, o.pauldron || o.color);
  ball(lean + 1, 0, T + 8.4, o.head || 5.4, o.headColor || shade(o.color, 0.08), { d: 2 });
  if (o.visor) ball(lean + 4.2, 0, T + 8.2, 3, o.visor, { glow: true, d: 2 });
  if (o.eyes) for (const s of [-1, 1]) ball(lean + 5, s * 2, T + 9, 1.2, o.eyes, { glow: true, d: 3 });
  if (o.hood) ball(lean - 1.2, 0, T + 9.4, 6.2, o.hood, { d: 0.5 });
  if (o.hat) { ball(lean, 0, T + 12, 6, o.hat, { sq: 0.6, d: 3 }); }
  // Arms and whatever they hold
  const wt = o.weapon, melee = wt === 'blade' || wt === 'hammer', two = wt === 'rifle' || wt === 'shotgun' || wt === 'hammer';
  const up = melee ? (o.act === null ? 0.75 : o.act < 0.38 ? 0.75 + o.act * 0.7 : Math.max(0, 1 - (o.act - 0.38) * 5)) : 0;
  const recoil = o.act !== null && !melee ? Math.max(0, 1 - o.act * 5) * 3 : 0, cast = o.cast ? hit : 0;
  const hand = melee ? [lean + 9 + (1 - up) * 5, 5 * b, T - 5 + up * 5] : wt ? [lean + 9 - recoil, 4.5 * b, T - 4 + cast * 7] : [lean + 5 + hit * 9 + sw * 0.4, 8 * b, T - 9 + hit * 5];
  limb([lean, 8.6 * b, T - 1], hand, 4.6 * b, shade(o.color, -0.15));
  const off = two ? [hand[0] + 7, 0.5, hand[2] - 1] : cast ? [lean + 10, -5 * b, T - 2 + cast * 7] : [lean + 4 - sw * 0.5 + (o.reach ? 8 : 0), -8.4 * b, T - 11 + (o.reach ? 8 : 0)];
  limb([lean, -8.6 * b, T - 1], off, 4.6 * b, shade(o.color, -0.15));
  ball(...hand, 2.7 * b, o.glove || '#2c3036', { d: 1 }); ball(...off, 2.7 * b, o.glove || '#2c3036');
  if (o.shield) { limb([lean + 8, -6 * b, T - 14], [lean + 8, -6 * b, T], 11, o.shield, { d: 3 }); }
  if (wt) WEAPON_DRAW[wt]?.([hand[0] + 1, hand[1], hand[2]], o.metal, o.glow, up);
}

export function drawHero(ctx, x, y, G) {
  const p = G.p, c = CLASSES[G.hero.cls], eq = G.hero.equip, w = eq.weapon ? +eq.weapon.base.slice(-1) - 1 : 0, chest = eq.chest ? +eq.chest.base.slice(-1) - 1 : -1;
  if (p.barrier > 0) { ctx.fillStyle = rgba('#9be4ff', 0.12 + 0.05 * Math.sin(G.time * 5)); }
  begin(ctx, x, y, p.face, 1.06, p.hurt > 0.12);
  person({
    time: G.time, id: 1, walk: p.walk, moving: p.moving, act: p.act ? Math.min(1, p.act.t / p.act.dur) : null, cast: p.act?.look === 'cast',
    color: chest < 0 ? shade(c.color, -0.25) : shade(c.color, [-0.08, 0, 0.06, 0.16][chest]), plate: chest >= 1 ? shade(TIER_METAL[chest], 0.05) : null, pauldron: chest < 0 ? '#8a6a55' : c.color,
    robe: G.hero.cls === 'psion', bulk: G.hero.cls === 'marine' ? 1.12 : G.hero.cls === 'psion' ? 0.88 : 1, pack: G.hero.cls === 'psion' ? null : G.hero.cls === 'engineer' ? '#5e4a2c' : '#38485a', packGlow: c.trim,
    headColor: eq.helm ? shade(c.color, 0.15) : '#a07a5e', visor: eq.helm ? c.visor : null, eyes: eq.helm ? null : '#20242a', weapon: eq.weapon ? G.S.weapon.type : null, metal: TIER_METAL[w], glow: G.S.weapon.type === 'focus' ? c.trim : TIER_GLOW[w],
    shield: eq.offhand?.base.startsWith('shield') ? '#6f7f8f' : null,
  });
  end();
  if (p.barrier > 0) { ctx.beginPath(); ctx.ellipse(x, y - 22, 22, 31, 0, 0, 7); ctx.fillStyle = rgba('#9be4ff', 0.16); ctx.fill(); ctx.strokeStyle = rgba('#dff6ff', 0.6); ctx.lineWidth = 1.5; ctx.stroke(); }
}

const NPC = {
  soldier: { color: '#5a6b4a', headColor: '#b58a68', hat: '#3d4a33', bulk: 1.15, plate: '#6d7a5a', eyes: '#20242a' }, medic: { color: '#c9ced2', headColor: '#8a6248', bulk: 0.95, plate: '#d8544a', eyes: '#20242a' },
  robed: { color: '#54486e', robe: true, hood: '#3f3556', headColor: '#2a2438', eyes: '#9fe8ff', bulk: 0.92 }, dealer: { color: '#6e3f3a', headColor: '#caa07e', hat: '#2b2320', bulk: 1, pack: '#3a2a22', eyes: '#20242a' },
  brawler: { color: '#a8372a', headColor: '#9a6a4c', bulk: 1.25, plate: '#d6a028', eyes: '#20242a' },
  surveyor: { color: '#e08a2a', headColor: '#c9a07e', hat: '#d6a028', bulk: 0.94, pack: '#e6dcc0', eyes: '#20242a' }, driller: { color: '#3d5a78', headColor: '#b5785a', hat: '#c23b2e', bulk: 1.28, plate: '#33485e', eyes: '#20242a' },
  cook: { color: '#7a3340', headColor: '#9a6a4c', hood: '#a83a48', bulk: 1.14, plate: '#e6e0d2', eyes: '#20242a' }, tinker: { color: '#3f6e68', headColor: '#d6b094', hat: '#d5dade', bulk: 0.9, plate: '#33564f', eyes: '#7dffb0' },
  clerk: { color: '#3f6350', headColor: '#b98a6a', hat: '#46b878', bulk: 0.95, plate: '#e2dccb', eyes: '#20242a' },
};
export function drawNpc(ctx, x, y, o, time) { shadow(ctx, x, y, 12); begin(ctx, x, y, o.face, 1.06, 0); person({ time, id: o.x, walk: 0, moving: false, act: null, ...NPC[o.look] }); end(); }

// ---------- the swarm ----------

const legs = (n, len, h, w, c, walk, spread = 1) => { for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const f = (i - (n - 1) / 2) * 7 * spread, k = Math.sin(walk * 1.6 + i * 2 + (s > 0 ? 3.1 : 0)); limb([f, s * 4, h], [f * 1.4 + k * 3, s * len * 0.62, h + 6], w, c); limb([f * 1.4 + k * 3, s * len * 0.62, h + 6], [f * 1.6 + k * 5, s * len, Math.max(0, k * 3)], w * 0.8, shade(c, -0.2)); } };

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const LOOK = {
  bug(m, a) { const c = m.color; legs(3, 15, 6, 2.6, shade(c, -0.25), m.walk); ball(-9, 0, 9, 7.5, c); ball(-1, 0, 9, 5.6, shade(c, 0.08)); ball(7 + a * 5, 0, 9, 5, shade(c, -0.12)); for (const s of [-1, 1]) { ball(10.5 + a * 5, s * 2.4, 11, 1.5, m.glow, { glow: true, d: 3 }); limb([10 + a * 5, s * 2, 7], [16 + a * 6, s * (4 - a * 3), 6], 2, '#d8c9a0'); } },
  spitter(m, a) { const c = m.color; legs(2, 13, 9, 3.6, shade(c, -0.25), m.walk, 1.3); ball(-7, 0, 14, 9.5, c); ball(-9, 0, 19, 5.5, m.glow, { sq: 0.9 }); limb([0, 0, 16], [8, 0, 25 + a * 4], 7, shade(c, 0.05)); ball(11 - a * 3, 0, 26 + a * 5, 5.6, shade(c, -0.08)); ball(15 - a * 3, 0, 25 + a * 5, 2.4 + a * 2.4, m.glow, { glow: true, d: 3 }); for (const s of [-1, 1]) ball(13 - a * 3, s * 3, 29 + a * 5, 1.3, '#ffffff', { glow: true, d: 3 }); },
  husk(m, a) { person({ ...m.base, color: m.color, headColor: '#8a8a6a', eyes: m.glow, hat: '#c08a2a', lean: 5, reach: true, act: m.act, weapon: null, bulk: 1 }); ball(-3, 6, 30, 5, '#8a3f4a'); ball(3, -7, 22, 3.6, '#a04a52'); },
  bloater(m, a) { const c = m.color, p = 1 + Math.sin(m.base.time * 5 + m.base.id) * 0.04 + a * 0.35; for (const s of [-1, 1]) limb([0, s * 5, 10], [Math.sin(m.walk + (s > 0 ? 3 : 0)) * 5, s * 6, 1], 6.5, shade(c, -0.35)); ball(0, 0, 19, 14 * p, c); ball(5, 6, 22, 5 * p, m.glow); ball(6, -6, 16, 4 * p, m.glow); ball(-4, 7, 26, 4 * p, shade(m.glow, -0.2)); ball(8, 0, 32 + p * 2, 5, shade(c, -0.15)); for (const s of [-1, 1]) ball(12, s * 2, 34 + p, 1.3, '#ff5c4a', { glow: true, d: 3 }); },
  loader(m, a) { const c = m.color, st = Math.sin(m.walk) * 7; for (const s of [-1, 1]) { limb([0, s * 8, 18], [s * st * 0.5, s * 9, 9], 7, '#3d4147'); limb([s * st * 0.5, s * 9, 9], [s * st, s * 9, 2], 8.4, '#2b2e33'); } limb([0, 0, 20], [0, 0, 34], 21, c); limb([2, -7, 30], [2, 7, 30], 12, shade(c, 0.08)); ball(8, 0, 38, 5, '#33373d'); ball(12, 0, 38, 2.6, m.glow, { glow: true, d: 3 }); for (const s of [-1, 1]) { const f = 10 + a * 12, u = 22 + a * 8; limb([0, s * 14, 33], [f, s * 15, u], 6.5, shade(c, -0.3)); limb([f, s * 15 - 3, u], [f + 9, s * 15 - 4, u - 1], 3.4, '#9aa0a8'); limb([f, s * 15 + 3, u], [f + 9, s * 15 + 4, u - 1], 3.4, '#9aa0a8'); } ball(-9, 5, 42, 2.2, '#ffb347', { glow: Math.sin(m.base.time * 8) > 0 }); },
  nipper(m, a) { const c = m.color; legs(3, 13, 4, 2, shade(c, -0.2), m.walk); limb([-13, 0, 7], [6, 0, 6], 9, c); for (const f of [-9, -3, 3]) limb([f, -4, 9], [f, 4, 9], 1.6, shade(c, 0.25), { d: 2 }); limb([-13, 0, 7], [-20, 0, 12], 6, shade(c, -0.1)); for (const s of [-1, 1]) { const o = 6 + (1 - a) * 3; limb([6, s * 4, 6], [13, s * o, 8 + a * 4], 3, shade(c, 0.05)); ball(17 + a * 4, s * (o - 1), 9 + a * 4, 4.2, shade(c, 0.12)); ball(9, s * 2, 11, 1.4, m.glow, { glow: true, d: 3 }); } },
  drowned(m, a) { person({ ...m.base, color: '#4f5e3c', headColor: '#9fb8a4', eyes: m.glow, hat: '#2f4a44', lean: 4, reach: true, act: m.act, weapon: null, bulk: 1, glove: '#9fb8a4', boots: '#26302a' }); ball(-4, 5, 25, 4.4, '#3f6a4c'); ball(4, -6, 19, 3.2, '#5a8a62'); ball(6, 0, 23, 2.6, '#c9a24a'); },
  jelly(m, a) { const c = m.color, b = Math.sin(m.base.time * 2.6 + m.base.id), h = 32 + b * 3; for (let i = 0; i < 7; i++) { const g = i * 0.9, r = 8 + (i % 2) * 2, q = Math.sin(m.base.time * 3 + i * 1.7) * 3; limb([Math.cos(g) * r, Math.sin(g) * r, h - 2], [Math.cos(g) * (r + q * 0.6), Math.sin(g) * (r + q * 0.6), h - 21 - (i % 3) * 3], 1.7, i % 2 ? shade(c, 0.25) : m.glow); } ball(0, 0, h, 13 + b * 0.8 + a * 2, c, { sq: 0.78, d: 4 }); ball(0, 0, h - 1, 5 + a * 4, a > 0.4 ? '#ffffff' : m.glow, { glow: true, d: 6 }); },
  gulper(m, a) { const c = m.color, w = m.walk; for (const f of [-7, 6]) for (const s of [-1, 1]) { const k = Math.sin(w + f + (s > 0 ? 3.1 : 0)) * 4; limb([f, s * 5, 9], [f + k * 0.5, s * 11, 6], 3.4, shade(c, -0.2)); limb([f + k * 0.5, s * 11, 6], [f + k + 3, s * 13, 0], 3, shade(c, -0.3)); } limb([-8, 0, 10], [-19, Math.sin(w * 0.8) * 5, 10], 6, shade(c, -0.1)); limb([-19, Math.sin(w * 0.8) * 5, 10], [-28, Math.sin(w * 0.8 - 1) * 8, 9], 3.4, shade(c, -0.2)); limb([-8, 0, 11], [6, 0, 12], 13, c); for (const f of [-14, -7, 0]) ball(f, 0, 19 - Math.abs(f + 4) * 0.2, 2, m.glow, { d: 3 }); limb([8, 0, 14], [19, 0, 15 + a * 8], 9, shade(c, 0.08)); limb([8, 0, 9], [19, 0, 8 - a * 3], 7, '#7fa0a8'); if (a > 0.1) ball(13, 0, 11, 5, '#c0485a', { d: 3 }); for (const s of [-1, 1]) ball(14, s * 5, 19 + a * 6, 1.9, m.glow, { glow: true, d: 4 }); },
  shellback(m, a) { const c = m.color; legs(3, 19, 7, 4, shade(c, -0.1), m.walk, 1.1); limb([-12, 0, 17], [2, 0, 18], 25, '#8a4a30'); for (const f of [-11, -2]) limb([f, -11, 20], [f, 11, 20], 3, '#4f4a44', { d: 4 }); limb([-7, 0, 28], [-7, 0, 37], 6, '#4a4f50', { d: 4 }); ball(-7, 0, 38, 3.6, '#1c2022', { sq: 0.5, d: 5 }); ball(6, 0, 15, 7, '#10181a', { d: 2 }); ball(12, 0, 12, 7, shade(c, 0.14), { d: 2 }); for (const s of [-1, 1]) { limb([13, s * 3, 16], [15, s * 4, 21], 1.8, shade(c, 0.1), { d: 3 }); ball(15, s * 4, 22, 1.7, m.glow, { glow: true, d: 5 }); } limb([12, 9, 11], [18 + a * 6, 12, 13 + a * 10], 5, c); ball(23 + a * 7, 10, 14 + a * 9, 7.6, shade(c, 0.08), { d: 3 }); ball(28 + a * 6, 7, 18 + a * 9, 4, shade(c, 0.2), { d: 4 }); limb([12, -9, 11], [18, -11, 11], 4, c); ball(21, -10, 11, 4.4, shade(c, 0.1), { d: 2 }); },
  clutch(m) { const p = 1 + Math.sin(m.base.time * 2.6 + m.base.id) * 0.06; for (let i = 0; i < 7; i++) { const g = i * 0.9; limb([Math.cos(g) * 8, Math.sin(g) * 8, 3], [Math.cos(g) * 20, Math.sin(g) * 20, 2 + (i % 3) * 4], 2.4, shade(m.color, -0.3)); } for (const [f, s, u, r] of [[-7, -6, 7, 6.5], [-7, 6, 7, 6.5], [7, -6, 7, 6.5], [7, 6, 7, 6.5], [0, 0, 9, 7.5], [-3, 0, 17, 6.5], [4, 4, 16, 5.5], [4, -4, 16, 5.5], [0, 0, 24, 5.6]]) { ball(f, s, u, r * p, '#4fae9c'); ball(f + 1.4, s, u + 1, r * 0.4, m.glow, { d: 2 }); } },
  angler(m, a) { const c = m.color, w = m.walk; for (const s of [-1, 1]) { const k = Math.sin(w + (s > 0 ? 3.1 : 0)) * 4; limb([4, s * 9, 13], [9 + k * 0.5, s * 17, 9], 5, shade(c, -0.1)); limb([9 + k * 0.5, s * 17, 9], [14 + k, s * 17, 1], 4.4, shade(c, -0.25)); } limb([-10, 0, 13], [-26, Math.sin(w * 0.7) * 5, 9], 9, shade(c, -0.15)); limb([-26, Math.sin(w * 0.7) * 5, 9], [-34, Math.sin(w * 0.7 - 1) * 7, 14], 3, '#a5653c'); limb([-8, 0, 16], [5, 0, 17], 25, c); for (const f of [-12, -5, 2]) limb([f, 0, 26], [f - 5, 0, 36], 2.4, '#a5653c', { d: 2 }); ball(12, 0, 21 + a * 5, 10.5, shade(c, 0.05), { d: 2 }); ball(13, 0, 10 - a * 2, 10, '#8fa8a4', { sq: 0.7, d: 2 }); ball(17, 0, 15, 5 + a * 5, '#7a1c22', { d: 4, sq: 0.8 }); for (const s of [-6, -3, 0, 3, 6]) { limb([20 - Math.abs(s) * 0.4, s, 13 - a * 3], [21 - Math.abs(s) * 0.4, s, 19 - a * 3], 1.5, '#f2ead0', { d: 7 }); } for (const s of [-1, 1]) ball(17, s * 7, 26 + a * 5, 2, m.glow, { glow: true, d: 6 }); const u = 45 + Math.sin(m.base.time * 2) * 2; limb([6, 0, 30], [13, 0, u], 1.8, '#2f3c44', { d: 4 }); limb([13, 0, u], [24, 0, u - 4], 1.6, '#2f3c44', { d: 5 }); ball(25, 0, u - 7, 3.2, '#ffd98a', { glow: true, d: 8 }); },
  officer(m, a) {
    const c = '#7a6a44', brass = m.color, st = Math.sin(m.walk) * 5, sl = m.mode === 'slam' ? Math.min(1, m.t * 1.2) : m.mode === 'wind' ? a : 0, up = m.mode === 'surge' || m.mode === 'call' ? 1 : sl, hook = m.mode === 'aim' ? 1 : 0, S = '#f0c020';
    for (const s of [-1, 1]) { limb([0, s * 7, 17], [s * st * 0.5, s * 8, 9], 9, c); limb([s * st * 0.5, s * 8, 9], [s * st + 1, s * 8.4, 2.4], 9, shade(brass, -0.1)); }
    limb([0, 0, 18], [1, 0, 32], 21, c); limb([5, -7, 27], [5, 7, 27], 6, '#e0561c', { d: 2 }); limb([7, -6, 27], [7, 6, 27], 1.8, '#f2f0d8', { d: 3 }); limb([-9, -4, 20], [-9, -4, 36], 6, '#4f5a5c'); limb([-9, 4, 20], [-9, 4, 36], 6, '#4f5a5c');
    ball(1, 0, 34, 9.5, brass, { sq: 0.5, d: 1 }); ball(2, 0, 42, 8.4, brass, { d: 2 }); ball(8.6, 0, 42, 4, '#1a2a2c', { d: 4 }); ball(9.6, 0, 42, 2.2, m.glow, { glow: true, d: 5 }); for (const s of [-1, 1]) ball(4, s * 7, 42, 2.8, '#1a2a2c', { d: 3 }); ball(1, 0, 48, 8, S, { sq: 0.55, d: 5 }); ball(8, 0, 49, 2, '#fff6d0', { glow: true, d: 7 });
    const hx = 11 + (1 - up) * 6, hu = 17 + up * 29; limb([0, 13, 31], [hx, 14, hu], 8, shade(c, -0.12)); limb([hx, 14, hu], [hx + 3, 14, hu + 8], 2.6, '#33383a', { d: 3 }); limb([hx + 4, 14, hu + 8], [hx + 6, 14, hu + 25], 12, S, { d: 4 }); limb([hx + 8, 14, hu + 12], [hx + 9, 14, hu + 20], 2.6, '#1a1c1e', { d: 7 });
    const wx = 10 + hook * 10, wu = m.mode === 'surge' ? 44 : 18 + hook * 12; limb([0, -13, 31], [wx, -14, wu], 8, shade(c, -0.12)); ball(wx + 2, -14, wu, 5, S, { d: 2 }); limb([wx + 5, -14, wu], [wx + 12, -14, wu - 2], 2.6, '#8d949c', { d: 3 }); limb([wx + 12, -14, wu - 2], [wx + 13, -10, wu - 8], 2.6, '#8d949c', { d: 3 });
  },
  stalker(m, a) { const c = m.color, w = m.walk; for (const s of [-1, 1]) { const k = Math.sin(w + (s > 0 ? 3.1 : 0)) * 7; limb([-3, s * 4, 16], [-9 + k * 0.4, s * 5, 9], 5, shade(c, -0.2)); limb([-9 + k * 0.4, s * 5, 9], [k, s * 5, 1], 3.6, shade(c, -0.35)); } limb([-7, 0, 17], [8, 0, 23], 10, c); limb([-8, 0, 17], [-20, Math.sin(w * 0.7) * 5, 13], 3.6, shade(c, -0.15)); ball(13, 0, 26, 5, shade(c, 0.1)); limb([13, 0, 28], [4, 0, 33], 3.4, shade(c, -0.1)); for (const s of [-1, 1]) { ball(16.5, s * 2.2, 27, 1.4, m.glow, { glow: true, d: 3 }); limb([6, s * 6, 21], [14 + a * 9, s * (9 - a * 5), 16 + a * 6], 3, shade(c, -0.1)); limb([14 + a * 9, s * (9 - a * 5), 16 + a * 6], [21 + a * 10, s * (6 - a * 4), 10 + a * 5], 2.4, '#d8c9e0'); } },
  // Head Office. Everyone wears a shirt, and most of them a tie
  temp(m, a) { person({ ...m.base, color: '#c9d2da', headColor: '#b9c4b4', eyes: m.glow, lean: 5 + a * 3, reach: true, act: m.act, bulk: 0.86, glove: '#b9c4b4', boots: '#23262a' }); limb([6 + a * 3, 0, 26], [7 + a * 3, 0, 18], 2.6, '#3f6fa8', { d: 4 }); ball(6.5 + a * 3, 4, 23, 1.8, '#ffe27a', { d: 4 }); },
  clerk(m, a) { const c = m.color, T = 29, st = Math.sin(m.walk) * 4; for (const s of [-1, 1]) limb([0, s * 5, 12], [s * st, s * 6, 1.5], 8, '#3a3f38'); limb([0, 0, 14], [1, 0, T - 3], 19, c); limb([7, 0, T], [9, 0, 15], 3.4, '#8a3a32', { d: 9 }); ball(5, 0, T + 12, 7, '#b0b89c', { d: 9 }); for (const s of [-1, 1]) ball(10.6, s * 2.8, T + 12.6, 2.2, m.glow, { glow: true, d: 12 }); ball(3.6, 0, T + 16.4, 6, '#5a5348', { sq: 0.5, d: 10 }); limb([2, -11, T - 2], [10, -11, T - 13], 6.6, shade(c, -0.12)); limb([10, -14, T - 11], [10, -6, T - 11], 9, '#d9cfae', { d: 4 }); const hx = 9 + a * 5, hu = T - 8 + a * 22; limb([2, 11, T - 2], [hx, 11, hu], 6.6, shade(c, -0.12)); limb([hx + 1, 11, hu + 7], [hx + 1, 11, hu], 4, '#6b3f28', { d: 4 }); limb([hx + 1, 7, hu - 2], [hx + 1, 15, hu - 2], 7, '#c0392b', { d: 5 }); },
  auditor(m, a) { person({ ...m.base, color: m.color, headColor: '#c4c8bc', eyes: m.glow, act: m.act, bulk: 0.92, lean: 1, glove: '#c4c8bc', plate: '#e8e4d2', boots: '#15171a' }); limb([5, 0, 27], [5, 0, 17], 2.4, '#b02a2a', { d: 5 }); ball(1, 0, 40, 5.4, '#2a2d34', { sq: 0.6, d: 4 }); limb([3, -8, 12], [3, -8, 20], 11, '#4a3524', { d: 3 }); limb([9 + a * 3, 5, 21 + a * 5], [9 + a * 3, 11, 21 + a * 5], 7, '#d8d4c2', { d: 5 }); },
  guard(m, a) { person({ ...m.base, color: m.color, headColor: '#a88a74', eyes: null, act: m.act, weapon: 'blade', metal: '#1c2024', glow: '#7fb4ff', bulk: 1.24, plate: '#22344e', pauldron: '#e8c23a', boots: '#111418', glove: '#15181c' }); ball(2, 0, 40, 6.6, '#1b2a42', { sq: 0.6, d: 4 }); limb([6, -3, 38.6], [6, 3, 38.6], 2.4, '#0e1420', { d: 6 }); ball(3, 0, 41, 1.8, '#ffd75a', { d: 7 }); limb([8, -8, 22], [14, -8, 22], 3.6, '#2b2f33', { d: 5 }); ball(15.4, -8, 22, 2.6, '#fffbe6', { glow: true, d: 6 }); },
  copier(m) { const c = m.color, on = m.mode === 'print', j = on ? Math.sin(m.base.time * 40) * 0.8 : 0; limb([0, -8, 8 + j], [0, 8, 8 + j], 19, shade(c, -0.22)); limb([0, -8, 20 + j], [0, 8, 20 + j], 19, c); limb([-2, -8, 32 + j], [-2, 8, 32 + j], 9, '#3a4044', { d: 5 }); limb([9, -8, 19 + j], [9, 8, 19 + j], 3, '#22282a', { d: 5 }); limb([10, -4, 28 + j], [10, 5, 28 + j], 2.4, m.glow, { glow: true, d: 7 }); if (on) { const k = Math.min(1, m.t / 1.1); limb([10, -5, 18], [10 + k * 12, -5, 17], 4, '#f6f2e4', { d: 6 }); limb([10, 5, 18], [10 + k * 12, 5, 17], 4, '#f6f2e4', { d: 6 }); limb([0, -8, 30], [0, 8, 30], 3, '#ffffff', { glow: true, d: 8 }); } for (const s of [-1, 1]) ball(9, s * 5, 11 + j, 1.6, '#ff5a4a', { glow: true, d: 6 }); limb([-6, -13, 6], [-14, -20, 1], 2.6, '#23272a'); },
  manager(m, a) { person({ ...m.base, color: m.color, headColor: '#d0b098', eyes: '#20242a', act: m.act, bulk: 1.08, plate: '#f2eee0', glove: '#d0b098', boots: '#1a1416' }); limb([7, 0, 28], [8, 0, 17], 3.4, '#ffcf5a', { d: 5 }); ball(1, 0, 40.5, 5.6, '#6a4a34', { sq: 0.55, d: 4 }); limb([10, 8, 25 + Math.sin(m.base.time * 5) * 2], [14, 8, 27 + Math.sin(m.base.time * 5) * 2], 4.6, '#f2eee0', { d: 6 }); limb([4, -9, 30], [6, -5, 36], 2.4, '#1c2024', { d: 6 }); },
  chair(m, a) { const c = m.color, sl = m.mode === 'slam' ? Math.min(1, m.t * 1.3) : m.mode === 'wind' ? a : 0, up = m.mode === 'call' ? 1 : sl, st = Math.sin(m.walk) * 3; limb([-6, 0, 6], [-6, 0, 12], 6, '#22262a'); for (let i = 0; i < 5; i++) { const g = i * 1.257; limb([-6, 0, 5], [-6 + Math.cos(g) * 11, Math.sin(g) * 11, 2 + (st > 0 ? 0.6 : 0)], 3, '#33383c'); } limb([-8, -8, 14], [-8, 8, 14], 10, '#5a2a22'); limb([-13, -5, 18], [-14, -5, 46], 11, '#6b3228'); limb([-13, 5, 18], [-14, 5, 46], 11, '#6b3228'); limb([-4, 0, 17], [-3, 0, 33], 21, c); limb([5, 0, 32], [7, 0, 19], 4, m.glow, { d: 5 }); for (const s of [-1, 1]) { limb([-2, s * 6, 15], [8, s * 7, 14], 7, shade(c, -0.25)); limb([8, s * 7, 14], [9 + s * st, s * 7, 3], 6, shade(c, -0.3)); } ball(0, 0, 42, 7.4, '#c9ac94', { d: 3 }); ball(-1, 0, 45, 7, '#dfe2e4', { sq: 0.5, d: 4 }); for (const s of [-1, 1]) { ball(6.4, s * 2.6, 42.6, 1.4, m.glow, { glow: true, d: 6 }); limb([4, s * 1, 37], [6, s * 5, 36], 2.6, '#dfe2e4', { d: 6 }); } const hx = 10 + (1 - up) * 6, hu = 20 + up * 27; limb([-2, 12, 31], [hx, 13, hu], 7, shade(c, -0.1)); limb([hx, 13, hu], [hx + 2, 13, hu + 15], 3.4, '#6b3f28', { d: 4 }); limb([hx + 2, 6, hu + 17], [hx + 2, 20, hu + 17], 10, '#8a5230', { d: 5 }); limb([hx + 2, 9, hu + 17], [hx + 2, 11, hu + 17], 11, '#ffcf6a', { d: 6 }); limb([-2, -12, 31], [9, -12, 22], 7, shade(c, -0.1)); },
  treasurer(m, a) { const c = m.color, st = Math.sin(m.walk) * 4; for (const s of [-1, 1]) limb([0, s * 6, 14], [s * st, s * 7, 2], 8, '#23281f'); limb([0, 0, 15], [1, 0, 27], 24, c); limb([10, 0, 30], [12, 0, 17], 3.6, m.glow, { d: 9 }); ball(4, 0, 43, 7.8, '#c4a088', { d: 9 }); for (const s of [-1, 1]) ball(10.4, s * 2.6, 43, 1.5, '#ffe27a', { glow: true, d: 12 }); ball(3, 0, 48, 7, '#3a4a34', { sq: 0.45, d: 11 }); limb([9, -4.4, 46.4], [9, 4.4, 46.4], 2.6, '#5fd08a', { glow: true, d: 13 }); limb([1, -13, 28], [11, -11, 19], 7, shade(c, -0.12)); limb([12, -15, 18], [12, -6, 18], 12, '#8d949c', { d: 5 }); ball(18, -10, 18, 3, '#e8c23a', { d: 7 }); limb([1, 13, 28], [12 + a * 4, 12, 22 + a * 8], 7, shade(c, -0.12)); for (let i = 0; i < 3; i++) ball(14 + a * 5, 12, 24 + a * 8 + i * 3, 3.6, '#ffd76a', { sq: 0.5, d: 6 + i }); },
  secretary(m, a) { person({ ...m.base, color: m.color, robe: true, headColor: '#d8b8a0', eyes: m.glow, act: m.act, cast: true, bulk: 0.92, plate: '#f2eee0', glove: '#d8b8a0' }); ball(-3, 0, 41, 6.4, '#2f2438', { d: 1 }); ball(-7, 0, 44, 4, '#2f2438'); limb([6, -4, 36], [6, 4, 36], 1.8, '#1c1a22', { d: 6 }); const up = m.mode === 'call' ? 14 : 0; limb([10, -9, 20 + up], [10, -2, 20 + up], 11, '#d9cfae', { d: 5 }); for (let i = 0; i < 4; i++) { const g = m.base.time * 2.2 + i * 1.57, r = 17 + a * 7; limb([Math.cos(g) * r, Math.sin(g) * r, 26 + Math.sin(g * 2) * 5], [Math.cos(g) * r + 1, Math.sin(g) * r + 3, 31 + Math.sin(g * 2) * 5], 4.4, '#f6f2e4', { d: 2 }); } },
  sac(m) { const p = 1 + Math.sin(m.base.time * 3 + m.base.id) * 0.05; for (let i = 0; i < 6; i++) { const g = i * 1.05; limb([Math.cos(g) * 8, Math.sin(g) * 8, 3], [Math.cos(g) * 19, Math.sin(g) * 19, 0], 3.4, shade(m.color, -0.35)); } ball(0, 0, 14 * p, 14 * p, m.color, { sq: 1.15 }); ball(4, 4, 18, 5 * p, m.glow); ball(5, -5, 11, 4 * p, shade(m.glow, -0.15)); ball(-3, 5, 25, 3.4 * p, shade(m.glow, -0.1)); },
  cutter(m, a) { person({ ...m.base, color: m.color, headColor: '#a88a74', eyes: m.glow, act: m.act, weapon: 'hammer', metal: '#c8ccd2', glow: '#fff', bulk: 1.3, plate: '#d8d0c0', lean: 2, glove: '#5e1414' }); },
  foreman(m, a) {
    const c = m.color, st = Math.sin(m.walk) * 6, w = m.mode === 'slam' ? Math.min(1, m.t * 1.1) : m.mode === 'wind' ? a : 0, h = m.mode === 'call' ? 1 : w;
    for (const s of [-1, 1]) { limb([0, s * 7, 17], [s * st * 0.5, s * 8, 9], 7.4, '#3b3e42'); limb([s * st * 0.5, s * 8, 9], [s * st, s * 8.4, 2], 8.6, '#25282c'); }
    limb([0, 0, 18], [1, 0, 33], 20, c); limb([2, -8, 32], [2, 8, 32], 11, shade(c, 0.1)); ball(7, 0, 24, 7.4, '#8a3f3a'); ball(9, 0, 24, 3.4, '#ff6a4a', { glow: true });
    ball(5, 0, 41, 5.4, '#a88a74'); ball(4, 0, 45, 6, '#e0b030', { sq: 0.62, d: 3 }); for (const s of [-1, 1]) ball(9.6, s * 2, 41.5, 1.2, m.glow, { glow: true, d: 4 });
    limb([-9, 4, 26], [-11, 5, 47], 4.4, '#2b2e33'); limb([-9, -4, 26], [-11, -5, 45], 4.4, '#2b2e33'); ball(-11, 5, 48, 2.4, '#ffb347', { glow: true });
    const hx = 12 + (1 - h) * 6, hu = 18 + h * 28; limb([0, 13, 32], [hx, 14, hu], 7, shade(c, -0.25)); limb([hx, 14, hu], [hx + 9, 14, hu + 8 * h], 3.6, '#5a4632'); limb([hx + 11, 8, hu + 9 * h], [hx + 11, 20, hu + 9 * h], 10, '#8d949c', { d: 5 });
    limb([0, -13, 32], [11, -15, 20 + (m.mode === 'call' ? 24 : 0)], 7, shade(c, -0.25)); for (const s of [-3, 3]) limb([11, -15 + s, 20 + (m.mode === 'call' ? 24 : 0)], [19, -15 + s, 19 + (m.mode === 'call' ? 24 : 0)], 3, '#9aa0a8');
  },
};
/** How far each wades in, in pixels. */
const DIP = { nipper: 3, bug: 3, clutch: 2, spitter: 6, gulper: 5, shellback: 6, angler: 7, officer: 8, foreman: 8 };
/** Draws someone standing in water: sunk to the shins, cut off at the surface, with a ripple round them. */
export function wade(ctx, x, y, r, dip, time, draw) {
  ctx.save(); ctx.beginPath(); ctx.rect(x - 130, y - 230, 260, 232); ctx.clip(); draw(x, y + dip); ctx.restore();
  ctx.strokeStyle = 'rgba(190,240,232,.55)'; ctx.lineWidth = 1.3; for (const k of [1, 1.35 + 0.12 * Math.sin(time * 4 + x)]) { ctx.beginPath(); ctx.ellipse(x, y + 1, r * k, r * k * 0.45, 0, 0, 7); ctx.stroke(); ctx.strokeStyle = 'rgba(190,240,232,.22)'; }
}
/** The Replacement: one of you, in your own kit, but with red eyes and a name badge that is not theirs. */
function drawDouble(ctx, x, y, m, k, time, moving, winding) {
  const K = m.kit, act = winding ? { t: m.t / m.def.wind * 0.4, dur: 1 } : m.state === 'aim' ? { t: 0.25, dur: 1, look: 'cast' } : null;
  drawHero(ctx, x, y, { time, p: { face: m.face, walk: m.walk, moving, hurt: m.flash > 0.04 ? 1 : 0, act, barrier: 0 }, hero: { cls: K.cls, equip: K.equip }, S: { weapon: { type: K.weapon } } });
  begin(ctx, x, y, m.face, k, false); for (const s of [-1, 1]) ball(7, s * 2.2, 36, 1.7, '#ff4a3a', { glow: true, d: 9 }); limb([8, 3, 24], [8, 6, 24], 3, '#fff2c0', { d: 9 }); end();
}
export function drawMonster(ctx, x, y, m, time, wet = false) {
  if (wet && !m.def.floats) { const k = m.def.size; return wade(ctx, x, y, 11 * k, (DIP[m.def.look] || 7) * k, time, (X, Y) => drawMonster(ctx, X, Y, m, time)); }
  const d = m.def, k = d.size * (m.elite === 2 ? 1.18 : m.elite ? 1.06 : 1), winding = m.state === 'wind', a = winding ? Math.sin(Math.min(1, m.t / d.wind) * Math.PI * 0.5) : 0;
  shadow(ctx, x, y, (d.look === 'bug' ? 15 : 14) * k);
  if (m.kin) { ctx.strokeStyle = 'rgba(255,180,90,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y, 15 * k, 7.5 * k, 0, 0, 7); ctx.stroke(); }
  if (m.elite) { ctx.strokeStyle = m.elite === 2 ? 'rgba(255,215,90,.75)' : 'rgba(110,150,255,.75)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(x, y, 17 * k, 8.5 * k, 0, 0, 7); ctx.stroke(); }
  if (m.star) for (let i = 0; i < 3; i++) { const g = time * 1.5 + i * 2.094, X = x + Math.cos(g) * 20 * k, Y = y - 13 * k + Math.sin(g) * 10 * k; ctx.fillStyle = '#ffd23a'; ctx.strokeStyle = 'rgba(60,35,0,.8)'; ctx.lineWidth = 0.8; ctx.beginPath(); for (let j = 0; j < 10; j++) { const a = j * 0.6283 - 1.5708, r = j % 2 ? 1.9 : 4.4; ctx.lineTo(X + Math.cos(a) * r, Y + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.stroke(); }
  const cold = m.frozen > 0 ? '#8fd4ee' : m.slow > 0 ? null : null;
  const flat = m.state === 'rise' ? clamp01((1.35 - m.t) / 0.7) : 0; // one of the drowned, getting back up
  if (flat) { ctx.save(); ctx.translate(x - 16 * flat, y - 4 * flat); ctx.rotate(1.45 * flat); ctx.translate(-x, -y); }
  const moving = walking(m);
  if (m.ward > 0) { ctx.fillStyle = rgba('#ffe27a', 0.14); ctx.strokeStyle = rgba('#fff2c0', 0.75); ctx.lineWidth = 1.8; ctx.beginPath(); ctx.ellipse(x, y - 24 * k, 26 * k, 34 * k, 0, 0, 7); ctx.fill(); ctx.stroke(); }
  if (d.look === 'double' && m.kit) { drawDouble(ctx, x, y, m, k, time, moving, winding); return; }
  begin(ctx, x, y - (m.hop || 0), m.face, k, m.flash > 0.04); if (m.copy) ctx.globalAlpha = 0.78;
  LOOK[d.look]({ color: cold || (m.copy ? '#c4c8c4' : m.elite === 2 ? shade(d.color, 0.12) : d.color), glow: d.glow, walk: m.walk, mode: m.state, t: m.t, act: winding ? Math.min(0.4, (m.t / d.wind) * 0.4) : null, base: { time, id: m.lvl + m.r * 9 + m.xp, walk: m.walk, moving } }, a);
  end(); ctx.globalAlpha = 1; if (flat) ctx.restore();
  if (m.stun > 0) for (let i = 0; i < 3; i++) { const g = time * 6 + i * 2.1; ctx.fillStyle = '#ffe45c'; ctx.beginPath(); ctx.arc(x + Math.cos(g) * 9, y - 44 * k + Math.sin(g) * 3.5, 1.8, 0, 7); ctx.fill(); }
}

// ---------- the engineer's machines ----------

export function drawPet(ctx, x, y, t, time) {
  const f = t.flash > 0.04;
  if (t.kind === 'drone') { const h = 25 + Math.sin(time * 4 + t.x) * 2.5; shadow(ctx, x, y, 7); begin(ctx, x, y, t.face, 1, f); limb([-3, 0, h], [3, 0, h], 9, '#5c7f86'); for (const s of [-1, 1]) { limb([0, 0, h], [-1, s * 10, h + 2], 2.6, '#3d4a50'); ball(-1, s * 11, h + 3, 4.4, '#9fb4ba', { sq: 0.4 }); } limb([4, 0, h - 2], [11, 0, h - 2], 2.4, '#2b3338'); ball(5.6, 0, h + 1, 2.2, '#9dffe0', { glow: true, d: 3 }); end(); } else if (t.kind === 'walker') { shadow(ctx, x, y, 17); begin(ctx, x, y, t.face, 1.05, f); const w = t.walk; for (const s of [-1, 1]) { const k = Math.sin(w + (s > 0 ? 3.1 : 0)) * 7; limb([0, s * 7, 20], [-6 + k * 0.4, s * 9, 12], 5.6, '#4a5258'); limb([-6 + k * 0.4, s * 9, 12], [k + 2, s * 9, 1.5], 6, '#363c41'); } limb([-7, 0, 25], [7, 0, 26], 18, '#9a7434'); ball(10, 0, 26, 4, '#9dffe0', { glow: true, d: 2 }); limb([0, 9, 33], [16 - (t.shot > 0 ? 4 : 0), 9, 36], 5.4, '#4a5258'); limb([0, -9, 33], [16, -9, 36], 5.4, '#4a5258'); end(); } else if (t.kind === 'mine') { begin(ctx, x, y, 0, 1, f); ball(0, 0, 2, 7, '#5b6168', { sq: 0.5 }); ball(0, 0, 4.4, 2, Math.sin(time * 9) > 0 ? '#ff4a3a' : '#5a1a16', { glow: true, d: 4 }); end(); } else {
    shadow(ctx, x, y, 11); begin(ctx, x, y, t.face, 1, f);
    for (let i = 0; i < 3; i++) { const g = i * 2.09; limb([0, 0, 11], [Math.cos(g - t.face) * 10, Math.sin(g - t.face) * 10, 0], 3.4, '#3d4349'); }
    if (t.kind === 'pylon') { limb([0, 0, 10], [0, 0, 34], 5.4, '#4f5a66'); for (const u of [18, 25, 32]) ball(0, 0, u, 5.4, '#7a62b0', { sq: 0.45 }); ball(0, 0, 41, 5, '#d9c4ff', { d: 5 }); ball(0, 0, 41, 2.6, '#ffffff', { glow: true, d: 6 }); } else { const c = t.kind === 'flamer' ? '#a5502e' : '#5c7f86', r = t.shot > 0 ? 2 : 0; limb([-5, 0, 16], [3, 0, 16], 11.5, c); if (t.kind === 'flamer') { limb([4, 0, 16], [13, 0, 16], 5, '#33383d'); ball(-8, 0, 18, 5, '#c9762e'); ball(14, 0, 16, 2, '#ffb347', { glow: true, d: 2 }); } else for (const s of [-1, 1]) limb([4 - r, s * 3, 17], [15 - r, s * 3, 17], 2.8, '#2b3338'); ball(3, 0, 21, 2, '#9dffe0', { glow: true, d: 4 }); }
    end();
  }
  t.shot = Math.max(0, (t.shot || 0) - 0.016);
  if (t.maxLife > 1 && t.life < t.maxLife) { const h = t.kind === 'walker' ? 50 : 42; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 13, y - h, 26, 4); ctx.fillStyle = '#5fe0b0'; ctx.fillRect(x - 12, y - h + 1, 24 * Math.max(0, t.life / t.maxLife), 2); }
}
