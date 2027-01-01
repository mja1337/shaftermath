// How the Hewer fights: beats, the life they bring back, the hook, the brace, opening armour, the skills for crowds, and digging out from under a fall. The numbers are in data/hewer.js.
// Everybody works out their own beats, brace and hook. Only the host's browser moves a monster that was hooked, or decides whose stones are whose.
//   p.beats  how many there are, p.beatT: seconds before they start to go, p.hotT: the same for those that swings alone do not give, p.wind: how much life Second Wind can still give this second
//   p.hook   the boss your chain is in: { m, t, x, y }   p.reel  you are being pulled: { m, x, y, t, gap }   m.reel  a monster is: { x, y, t }
//   p.pulled roof you have pulled down that has not landed yet: { x, y, k, until }. Your own browser works out what it does to the monsters, and the host's lets it fall
//   p.spent  what a Breakthrough used up, which protects you a little longer: { n, until }   m.loose  until when its armour stands open
import { BOARD, BRACE, BREAK, BRING, DIGOUT, HEAT, HEWER, HOOK, RHYTHM, SCATTER, SHOULDER, WIND, windMost } from '../data/hewer.js';
import { K } from '../data/knacks.js';
import { SCENERY } from '../data/scenery.js';
import { V } from '../data/forms.js';
import { arrive, besides, blinded, walled, windy } from './forms.js';
import { hard, MAX_LEVEL, SKILLS } from '../data/classes.js';
import { scale } from '../data/monsters.js';
import { alive, canSee, foesIn, hitProps, hurtMonster, weaponHit } from './combat.js';
import { clearShot, hasLOS, moveBody } from './path.js';
import { FIX_XP } from './traps.js';
import { dugOut, giveWay, pileAt, slump, standing } from './seam.js';
import { beam, burst, chips, flash, float, ring, smoke } from './fx.js';
import { sfx } from '../core/audio.js';
import { angleDiff, dist, rng } from '../core/util.js';

const STEEL = '#cfd6c0', HOT = '#ffb45a';
export const isHewer = (G) => G.hero.cls === HEWER;
/** How much of a hit gets through to a member of the Board. All of it, unless a Hewer struck it. */
export const seated = (G, m, o) => (m.def.seat && o.src !== 'env' && isHewer(G) ? 1 - (BOARD.proof[G.run.tier] || 0) : 1);

/** How strong something is that only does anything for a Hewer, see data/knacks.js. Nothing in a duel, like most of what gear does. */
export const perk = (G, id) => (G.level.arena || !isHewer(G) ? 0 : G.S.knack?.[id] || 0);

// ---------- beats ----------

/** How many beats count right now. */
export const beatsOf = (p) => Math.floor(p.beats || 0);
/** How much less you are hurt, in percent, while you are in the rhythm of it. */
export const steady = (G) => { const { p } = G, n = Math.max(beatsOf(p), p.spent?.until > G.time ? p.spent.n : 0); return RHYTHM.steady * n + RHYTHM.calmer * Math.max(0, n - RHYTHM.alone) + (p.dust > G.time ? perk(G, 'ownrisk') : 0); };
/** Uses up all but the last few, which come back to you once the blow has fallen: see breakthrough in skills.js. Returns how many there were, and how many of them it spent. */
export function spend(G) { const { p } = G, n = beatsOf(p); p.beats = 0; if (n) p.spent = { n, until: G.time + BREAK.keep }; return [n, Math.max(0, n - BREAK.leave)]; }
/** How much harder everything hits while there are more beats than swings alone can give. */
export const fury = (p) => 1 + RHYTHM.hotter * Math.max(0, beatsOf(p) - RHYTHM.alone);
/** Whether Double Shift is going: beats stay, and nothing slows you. */
export const onShift = (p) => p.buffs.some((b) => b.id === 'doubleshift');
/** How much faster they make you swing. */
export const quicker = (p) => 1 + RHYTHM.faster * beatsOf(p);
/** More beats, all the way up. */
export function gain(p, n) { p.beats = Math.min(RHYTHM.most, beatsOf(p) + n); p.beatT = RHYTHM.idle; if (p.beats > RHYTHM.alone) p.hotT = RHYTHM.hot; }
/** Something of yours that hit something alive. It counts once, however many it hit. other: it was not a swing, but one of the other skills. */
export function landed(G, other = false) {
  const { p, S } = G; if (!isHewer(G) || !S.weapon.melee) return; const n = beatsOf(p), first = (!n && perk(G, 'warmup')) || 0; p.beatT = RHYTHM.idle;
  if (other || onShift(p)) gain(p, Math.max(first, other ? RHYTHM.more : 1)); else if (n < RHYTHM.alone) gain(p, Math.min(RHYTHM.alone - n, first || 1)); breathe(G);
  const v = perk(G, 'encore'); if (v) for (const id of STONES) sooner(p, id, v);
}
/** The skills for crowds. */
const STONES = ['scatter', 'shoulder', 'bringdown'];
const sooner = (p, id, t) => { if (p.cds[id] > 0) p.cds[id] = Math.max(0, p.cds[id] - t); };
/** At Your Own Risk: you stand under your own fall, and nothing happens to you but dust. False for everybody else, who had better not. */
export function dusted(G) {
  const { p } = G; if (!perk(G, 'ownrisk')) return false; p.dust = G.time + K.ownrisk.t; ring(G, p.x, p.y, 0.8, '#cdb99a', 0.4); float(G, p.x, p.y - 0.6, 'Dusted', '#e0cfae', 13); return true;
}
/** What your own fall is about to land on. Tin Opener gets its armour open first, and Not Load-Bearing goes by how many there are. */
export function landsOn(G, foes) {
  if (foes.length) landed(G, true);
  if (perk(G, 'tinopener')) for (const m of foes) loosen(G, m); const v = perk(G, 'roofer'); if (v) sooner(G.p, 'bringdown', v * Math.min(K.roofer.most, foes.reduce((n, m) => n + (m.def.boss ? K.boss : 1), 0)));
}
/** Second Wind. What one swing gives, out of what is left for this second. */
function breathe(G) {
  const { p, S } = G, most = windMost(S.ownLife, S.skill('secondwind')); if (!most || p.dead || !(p.life < S.maxLife)) return;
  const k = windy(G); if (!k) return; const v = Math.min(p.wind ?? most, most * (WIND.sip + WIND.beat * beatsOf(p)), (S.maxLife - p.life) / k); p.wind = (p.wind ?? most) - v; p.life += v * k; p.healed = (p.healed || 0) + v * k; p.breath = (p.breath || 0) + v * k; // breath: for a Hewer who shares it
}
/** One moment of all of it. Runs before anything else the player does. */
export function tickHewer(G, dt) {
  const { p, S } = G; if (!isHewer(G)) return; if (p.dead) { p.hook = null; p.beats = 0; return; }
  const most = windMost(S.ownLife, S.skill('secondwind')); p.wind = Math.min(most, (p.wind ?? most) + most * dt);
  if (beatsOf(p) >= RHYTHM.most) { if (!p.white) { p.white = true; ring(G, p.x, p.y, 0.9, HOT, 0.3); burst(G, p.x, p.y, HEAT[3], 12, { glow: true, up: 80, speed: 2, z: 20 }); } } else if (beatsOf(p) <= RHYTHM.alone) p.white = false; // all of them: a few sparks, once
  if (p.hook) hold(G, dt); if (p.hook || onShift(p)) { p.beatT = Math.max(p.beatT || 0, 0.5); return; }
  if (p.beats > RHYTHM.alone && (p.hotT = (p.hotT || 0) - dt) <= 0) p.beats = Math.max(RHYTHM.alone, p.beats - RHYTHM.drain * dt);
  const keep = perk(G, 'carry'); if (p.beats > keep && (p.beatT = (p.beatT || 0) - dt) <= 0) p.beats = Math.max(keep, p.beats - RHYTHM.drain * dt);
}

// ---------- Hook Line ----------

/** Whether a chain brings it to you, and not you to it. */
export const light = (m) => m.rival === undefined && !m.def.boss && !m.def.unique && m.elite !== 2 && m.r <= HOOK.small && m.def.speed > 0;
/** Throws it. It catches the first one in its way. */
export function hookLine(G, c) {
  const { p, level: L } = G, cos = Math.cos(c.dir), sin = Math.sin(c.dir); sfx('chain');
  const m = L.mons.filter((q) => alive(q) && !q.hidden).map((q) => ({ m: q, along: (q.x - p.x) * cos + (q.y - p.y) * sin, off: Math.abs((q.y - p.y) * cos - (q.x - p.x) * sin) })).filter((q) => q.along > -0.2 && q.along < HOOK.range + q.m.r && q.off < q.m.r + HOOK.wide && clearShot(L, p.x, p.y, q.m.x, q.m.y, q.m)).sort((a, b) => a.along - b.along)[0]?.m;
  if (!m) { let d = HOOK.range; while (d > 0.5 && !hasLOS(L, p.x, p.y, p.x + cos * d, p.y + sin * d)) d -= 0.25; beam(G, p.x, p.y, p.x + cos * d, p.y + sin * d, STEEL, 0.22, { w: 2, jag: 0, as: 'links' }); return; }
  const d = dist(m, p), near = m.r + p.r + HOOK.gap, small = light(m) && c.f !== 2, also = besides(G, m, light, (c.f === 1 ? V.three.n - 1 : 0) + perk(G, 'plusone')); beam(G, p.x, p.y, m.x, m.y, STEEL, small ? 0.45 : 0.28, { w: 2, jag: 0, as: 'links' }); { const f = G.fx.at(-1); if (f?.as === 'links') f.to = m; } /* only here: a monster must never go into a message */ burst(G, m.x, m.y, STEEL, 6, { glow: true, z: 16, speed: 3 }); const k = hard(c.S, 'hookline', c.l) * fury(p); landed(G, true);
  hurtMonster(G, m, weaponHit(c.S, k), { src: 'player', weapon: true, stun: small ? HOOK.stun : 0, pull: small && d > near ? { x: p.x + ((m.x - p.x) / d) * near, y: p.y + ((m.y - p.y) / d) * near } : undefined });
  for (const q of also) { const to = c.f === 2 ? m : p, e = dist(q, to), by = q.r + to.r + HOOK.gap; /* with a Zip Line it waits where you are going */ beam(G, p.x, p.y, q.x, q.y, STEEL, 0.45, { w: 2, jag: 0, as: 'links' }); { const f = G.fx.at(-1); if (f?.as === 'links') f.to = q; } hurtMonster(G, q, weaponHit(c.S, k * V.three.share), { src: 'player', weapon: true, stun: HOOK.stun, pull: e > by ? { x: to.x + ((q.x - to.x) / e) * by, y: to.y + ((q.y - to.y) / e) * by } : undefined }); }
  if (small) return; if (c.f === 2 && d <= near + 0.2) arrive(G); if (!alive(m)) return; if (d > near + 0.2) p.reel = { m, x: m.x, y: m.y, t: 0.7, gap: near, zip: c.f === 2 };
  if (m.def.boss && !G.level.arena) p.hook = { m, t: HOOK.hold, x: m.x, y: m.y };
}
/** One step of a monster on its way to whoever hooked it. Only where the monsters are decided. False once it is there, or something is in the way. */
export function drawn(G, m, dt) {
  const q = m.reel, dx = q.x - m.x, dy = q.y - m.y, d = Math.hypot(dx, dy), step = Math.min(d, HOOK.fly * dt); q.t -= dt;
  if (d < 0.08 || q.t <= 0 || moveBody(G.level, m, (dx / d) * step, (dy / d) * step) < step * 0.3) { m.reel = null; return false; } m.state = 'chase'; m.t = 0; return true;
}
/** The chain in a boss. You go where it goes. Walk away from it, or let anything come in between, and it snaps. */
function hold(G, dt) {
  const { p, level: L } = G, h = p.hook, { m } = h, moved = Math.hypot(m.x - h.x, m.y - h.y), d = dist(m, p), near = m.r + p.r + HOOK.slack; h.t -= dt; h.x = m.x; h.y = m.y;
  if (h.t <= 0 || p.dead || !alive(m) || m.hidden || !L.mons.includes(m) || d > HOOK.range + m.r + 1 || !hasLOS(L, p.x, p.y, m.x, m.y)) { snap(G); return; }
  if (d <= near || p.reel || p.dash) return; const step = Math.min(d - near, moved * 1.2); if (step > 0.001 && moveBody(L, p, ((m.x - p.x) / d) * step, ((m.y - p.y) / d) * step) < step * 0.3 && (h.stuck = (h.stuck || 0) + dt) > 0.2) snap(G);
}
function snap(G) { const { p } = G, { m } = p.hook; p.hook = null; if (p.dead) return; burst(G, p.x + (m.x - p.x) * 0.4, p.y + (m.y - p.y) * 0.4, STEEL, 7, { glow: true, z: 18, speed: 2.4 }); sfx('snap', undefined, 0.8, p); }

/** Every chain there is to draw: from where, and to where. Yours, your friends', and one that was thrown just now, which follows whatever it caught. */
export function chains(G) {
  const out = [], { mons } = G.level, mine = G.p.hook?.m || G.p.reel?.m; if (mine) out.push([G.p, mine]); for (const a of G.allies || []) { const m = a.p.line && !a.p.dead && mons.find((q) => q.id === a.p.line); if (m) out.push([a.p, m]); }
  for (const f of G.fx || []) if (f.as === 'links') if (!f.to || f.to !== mine) out.push([f, f.to && !f.to.hidden && mons.includes(f.to) ? f.to : { x: f.x1, y: f.y1 }]);
  return out;
}

// ---------- Brace ----------

/** Whether a blow is stopped by somebody who was ready for it. Only one from close by: not a shot, a blast, a charge, or anything on the ground. */
export function parried(G, m, o) {
  const { p, S } = G, a = p.act, f = S.form('brace'); if (a?.id === 'brace' && o.shot && f === 2) { const to = Number.isFinite(m?.x) ? Math.atan2(m.y - p.y, m.x - p.x) : p.face, x = p.x + Math.cos(to) * 0.5, y = p.y + Math.sin(to) * 0.5; p.face = to; gain(p, 1); flash(G, x, y, 1.1, '#fff0b8', 0.14); burst(G, x, y, '#fff0b8', 8, { glow: true, z: 20, speed: 4 }); sfx('parry', 0.6, 1.2); return true; }
  if (a?.id !== 'brace' || o.dot || o.area || o.shot || o.rush || !m?.def || !Number.isFinite(m.x) || dist(m, p) > m.r + p.r + (m.def.range || 1) + BRACE.reach) return false;
  const hot = fury(p); p.act = null; p.face = Math.atan2(m.y - p.y, m.x - p.x); gain(p, BRACE.gain); p.answer = G.time; const l = S.skill('brace'), cos = Math.cos(p.face), sin = Math.sin(p.face), x = p.x + cos * 0.5, y = p.y + sin * 0.5;
  flash(G, x, y, 1.7, '#fff0b8', 0.16); ring(G, x, y, 0.9, '#ffe9a0', 0.25, { thick: true }); burst(G, x, y, '#fff0b8', 14, { glow: true, z: 20, speed: 5 }); float(G, p.x, p.y, 'Answered', '#ffe9a0', 13); sfx('parry'); G.shake = Math.max(G.shake, 4); G.rumble?.(0.5, 0.6, 120);
  if (alive(m)) hurtMonster(G, m, weaponHit(S, hard(S, 'brace', l) * hot * (f === 1 ? V.riposte.k : 1)), { src: 'player', weapon: true, stun: BRACE.stun, knock: { x: cos, y: sin, d: 0.4 } });
  const all = perk(G, 'backhand'); if (all) { ring(G, p.x, p.y, K.backhand.reach, '#fff0b8', 0.3, { thick: true }); hitProps(G, p.x, p.y, K.backhand.reach * 0.7); for (const q of foesIn(G, p.x, p.y, K.backhand.reach)) if (q !== m && canSee(G, p, q)) { const e = dist(q, p) || 1; hurtMonster(G, q, weaponHit(S, (hard(S, 'brace', l) * hot * all) / 100), { src: 'player', weapon: true, stun: BRACE.stun, knock: { x: (q.x - p.x) / e, y: (q.y - p.y) / e, d: 0.4 } }); } } return true;
}

// ---------- Breakthrough ----------

/** Something that keeps its front covered, or its plates shut. */
export const armoured = (m) => Boolean(m.def?.guard || m.def?.governs);
export const isLoose = (G, m) => m.loose > G.time;
/** Its armour is open for a moment, whoever is hitting it. told: this came from somebody else. */
export function loosen(G, m, told = false) {
  if (!m || !armoured(m)) return; m.loose = G.time + BREAK.loose; if (told) return; G.party?.wire('loose', m.id);
  ring(G, m.x, m.y, m.r + 0.7, '#ffe0a0', 0.4, { thick: true }); burst(G, m.x, m.y, '#ffe0a0', 22, { glow: true, z: 22, speed: 5, up: 90 }); chips(G, m.x, m.y, 'metal', 6); float(G, m.x, m.y - 0.7, 'Wide open', '#ffe0a0', 14); sfx('shell_open', undefined, 1, m);
}
/** Hot sparks out of armour that is open. */
export function gape(G, m, dt) { if (isLoose(G, m) && rng.chance(dt * 14)) burst({ fx: G.fx, floats: G.floats, level: G.level, time: G.time }, m.x + Math.cos(m.face) * m.r * 0.8, m.y + Math.sin(m.face) * m.r * 0.8, HOT, 2, { glow: true, z: 22, speed: 1.6 }); }

// ---------- crowds ----------

const GRIT = '#b8a888';
/** Scatter. Everything in front of you gets it in the face, unless it stands behind something. */
export function scatter(G, c) {
  const { p } = G, cos = Math.cos(c.dir), sin = Math.sin(c.dir), k = hard(c.S, 'scatter', c.l) * (c.f === 2 ? V.heavy.share : 1) * fury(p) * (1 + (perk(G, 'grist') * beatsOf(p)) / 100), hit = [];
  for (const m of foesIn(G, p.x, p.y, SCATTER.reach)) if ((dist(m, p) < m.r + p.r + 0.2 || Math.abs(angleDiff(c.dir, Math.atan2(m.y - p.y, m.x - p.x))) < SCATTER.wide) && canSee(G, p, m)) { hit.push(m); hurtMonster(G, m, weaponHit(c.S, k), { src: 'player', weapon: true, stun: SCATTER.stun, knock: { x: cos, y: sin, d: c.f === 2 ? V.heavy.back : SCATTER.back } }); }
  if (hit.length) landed(G, true); if (c.f === 1) blinded(G, hit); chips(G, p.x + cos * 0.7, p.y + sin * 0.7, 'stone', 6); burst(G, p.x + cos * 0.4, p.y + sin * 0.4, GRIT, 26, { dir: c.dir, spread: SCATTER.wide, speed: 8, up: 46, z: 5, life: 0.4 }); smoke(G, p.x + cos * 1.6, p.y + sin * 1.6, 5, '#8a7a66'); for (let d = 1.1; d < SCATTER.reach; d += 1) { const at = { x: p.x + cos * d, y: p.y + sin * d }; if (d > 2 && !canSee(G, p, at)) break; hitProps(G, at.x, at.y, 0.35 + d * 0.3, 2); } sfx('rock_kick'); G.shake = Math.max(G.shake, 2);
}
/** Shoulder Through: off you go. The rest is in through. */
export function shoulder(G, c) {
  const { p } = G, d = Math.min(SHOULDER.range, Math.max(2, Math.hypot(c.x - p.x, c.y - p.y))), v = SHOULDER.speed; p.dash = { ram: true, f: c.f, x0: p.x, y0: p.y, vx: Math.cos(c.dir) * v, vy: Math.sin(c.dir) * v, t: d / v, hit: new Set(), k: hard(c.S, 'shoulder', c.l) * fury(p) }; sfx('charge_ram');
}
/** One step of that run. Anything that can break does, fallen stones included, and only rock or a locked door stops it. */
export function through(G, dt) {
  const { p, S, level: L } = G, d = p.dash, cos = Math.cos(Math.atan2(d.vy, d.vx)), sin = Math.sin(Math.atan2(d.vy, d.vx)), step = SHOULDER.speed * dt; d.t -= dt; clearWay(G, cos, sin);
  const moved = moveBody(L, p, cos * step, sin * step); if (rng.chance(dt * 22)) smoke(G, p.x - cos * 0.5, p.y - sin * 0.5, 1, '#8a7a66'); if (rng.chance(dt * 30)) chips(G, p.x, p.y, 'stone', 1);
  for (const m of foesIn(G, p.x, p.y, SHOULDER.wide)) {
    if (d.hit.has(m)) continue; if (!d.hit.size) landed(G, true); d.hit.add(m); const side = (m.x - p.x) * -sin + (m.y - p.y) * cos < 0 ? -1 : 1;
    if (d.f === 2) { const wall = walled(G, m, cos, sin); hurtMonster(G, m, weaponHit(S, d.k), { src: 'player', weapon: true, stun: SHOULDER.stun + (wall ? V.ram.stun : 0), knock: { x: cos, y: sin, d: V.ram.back } }); if (wall && alive(m)) { hurtMonster(G, m, weaponHit(S, d.k * V.ram.share), { src: 'player', weapon: true, proc: true }); chips(G, m.x + cos * m.r, m.y + sin * m.r, 'stone', 6); sfx('rock_break', 0.6, 0.9, m); } }
    else hurtMonster(G, m, weaponHit(S, d.k), { src: 'player', weapon: true, stun: SHOULDER.stun, knock: { x: -sin * side * 0.8 + cos * 0.6, y: cos * side * 0.8 + sin * 0.6, d: SHOULDER.aside } }); G.shake = Math.max(G.shake, 4);
  }
  hitProps(G, p.x, p.y, 0.5, 0); if (d.t > 0 && moved >= step * 0.3) return; p.dash = null; const again = perk(G, 'stampede'); if (again && d.hit.size >= again && p.cds.shoulder > 0) { p.cds.shoulder = 0; float(G, p.x, p.y, 'Again', '#ffe9a0', 13); }
  if (d.f === 1) { const len = Math.hypot(p.x - d.x0, p.y - d.y0); if (len > 1) p.tunnel = { x: (p.x + d.x0) / 2, y: (p.y + d.y0) / 2, cos, sin, len, t: V.tunnel.t, level: L }; } // the way you came
}
/** Breaks what is right in front of you: scenery, a cracked wall, and stones that came down. Whose stones may go is for the host to say. */
function clearWay(G, cos, sin) {
  const { p, level: L } = G; for (const far of [0.5, 0.9]) for (const s of [0, 0.28, -0.28]) {
    const x = p.x + cos * far - sin * s, y = p.y + sin * far + cos * s, o = L.objs.find((q) => SCENERY[q.type] && q.solid && !q.gone && (q.x | 0) === (x | 0) && (q.y | 0) === (y | 0)), q = pileAt(L, x, y); if (o) { G.dent(o, 99); G.shake = Math.max(G.shake, 6); G.rumble?.(0.7, 0.5, 140); }
    if (q) { if (G.auth) dugOut(G, q); else { G.party.tell('ram', (q.y | 0) * L.w + (q.x | 0)); slump(G, q); } }
  }
}
/** Bring It Down. The host's browser lets the roof go. What it does to monsters is worked out by whoever pulled it, when it lands: see land in seam.js. */
export function bringDown(G, c) {
  const { p } = G; p.pulled = [...(p.pulled || []).filter((q) => q.until > G.time), { x: c.x, y: c.y, k: hard(c.S, 'bringdown', c.l) * fury(p) * (c.f === 2 ? V.cave.share : 1), until: G.time + BRING.warn + 3 }];
  smoke(G, c.x, c.y, 3, '#8a7a66'); sfx('chain_roof'); if (G.party && !G.auth) G.party.tell('bring', [c.x, c.y, c.f]); else letGo(G, c.x, c.y, c.f);
}
/** The host lets it go. f: which version. */
export const letGo = (G, x, y, f) => giveWay(G, x, y, f === 2 ? V.cave.r : BRING.r, false, BRING.warn, 1 + f);

// ---------- breaking fallen stones ----------

/** Whether these stones are something you can break. */
export const canDig = (G, q) => isHewer(G) && !G.level.arena && !G.level.town && q.f > 0 && standing(q);
/** Every stone of one fall. Only where the monsters are decided. Returns what it is worth to whoever did it. */
export function clearFall(G, f) {
  const all = G.level.piles.filter((q) => q.f === f && standing(q)); if (!all.length) return 0; const worth = all.some((q) => q.xp); for (const q of all) dugOut(G, q); return worth ? FIX_XP * scale(G.level.mlvl).xp : 0;
}
/** A swing that hit nobody, but reaches fallen stones. Two of them clear the whole fall. Swings that hit somebody leave the stones alone, so a wall you brought down on purpose stays up in a fight. */
export function hack(G, x, y, r) {
  const { p, level: L } = G, far = (o) => Math.hypot(o.x - x, o.y - y), q = L.piles.filter((o) => canDig(G, o) && far(o) < r + 0.5).sort((a, b) => far(a) - far(b))[0]; if (!q) return;
  const n = (p.hacked?.f === q.f ? p.hacked.n : 0) + 1; p.hacked = { f: q.f, n }; q.hitT = G.time; chips(G, q.x, q.y, 'stone', 5); smoke(G, q.x, q.y, 1, '#8a7a66'); sfx('rock_dig', 0.9, 1, q); G.shake = Math.max(G.shake, 2);
  if (n < DIGOUT.blows) return; p.hacked = null; if (G.party && !G.auth) G.party.tell('dig', q.f); else paid(G, q, clearFall(G, q.f));
}
/** The experience for it, for the one who did it. */
export function paid(G, at, xp) {
  smoke(G, at.x, at.y, 4, '#8a7a66'); const n = xp > 0 && G.hero.level < MAX_LEVEL ? G.learn(xp, G.level.mlvl) : 0; if (n) float(G, at.x, at.y - 0.5, `+${n} XP`, '#7dffb0', 13);
}
