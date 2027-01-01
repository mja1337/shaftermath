// Skully at work. The host's browser decides what he does. Each browser sees to its own player's paperwork: whether they stood in the circle, and which of their skills is out of date.
import { SKULLY, SAYS, MUTTERS, BONE, PASS, FAIL } from '../data/skully.js';
import { SKILLS } from '../data/classes.js';
import { pickTarget, chase, hitDmg } from './monsters.js';
import { shoot, area, hurtTarget, hurtPlayer, alive } from './combat.js';
import { hasLOS, isFree, findPath } from './path.js';
import { burst, ring, flash, float, swing, smoke, quake } from './fx.js';
import { sfx } from '../core/audio.js';
import { rng, dist, angleDiff } from '../core/util.js';

const toward = (a, b) => Math.atan2(b.y - a.y, b.x - a.x), look = (m, a, dt, k = 6) => { m.face += angleDiff(m.face, a) * Math.min(1, dt * k); };
const roll = (m, k = 1) => rng.range(...m.def.dmg) * m.dmgK * k;
/** He says it, and everybody on the floor reads it. Never the same line twice running. */
function says(G, m, what, color = '#ffe9b0') { const all = SAYS[what].filter((s) => s !== m.saidLast); m.saidLast = rng.pick(all); G.shout(m.name, `“${m.saidLast}”`, color); }
/** Whether he can see them. Out of his sight, nothing is overdue. */
const sees = (G, m, p) => !p.dead && dist(p, m) < SKULLY.reach && hasLOS(G.level, m.x, m.y, p.x, p.y), near = (G, m) => G.crew.filter((p) => sees(G, m, p));

/** How much of a hit he feels: next to nothing as a heap of bones, and more than usual while he sulks. */
export const brittle = (m) => (m.state === 'heap' ? SKULLY.heap.hurt : m.state === 'sulk' ? SKULLY.sulk.hurt : 1);

/** True if that was all for this step. */
export function skullyAI(G, m, dt) {
  if (m.def.look !== 'skully') return false; const t = pickTarget(G, m), L = G.level, hp = m.life / m.maxLife; m.phase ||= 0; m.t += dt;
  if (m.state !== 'heap' && m.phase < SKULLY.heap.at.length && hp < SKULLY.heap.at[m.phase]) { m.phase++; L.train = null; m.state = 'heap'; m.t = 0; says(G, m, 'heap', BONE); sfx('bones', undefined, 1, m); burst(G, m.x, m.y, BONE, 34, { speed: 4.5, up: 130, life: 1 }); smoke(G, m.x, m.y, 6, '#cfc8b4'); quake(G, 5); return true; }
  if (m.state === 'heap') { if (m.t > SKULLY.heap.time) { m.state = 'chase'; m.special = 0.3; m.turn = 1; m.cd = 0.5; sfx('bones', 0.6, 1, m); ring(G, m.x, m.y, 1.3, BONE, 0.4); } return true; }
  if (m.state === 'sulk') { if (m.t > SKULLY.sulk.time) { m.state = 'chase'; m.special = 1; m.cd = 0.4; } return true; }
  if (!t) return true; const a = toward(m, t), d = dist(m, t) - t.r, mad = 1 + m.phase * 0.18, see = hasLOS(L, m.x, m.y, t.x, t.y);
  if (m.state === 'call') { // pointing at the circle, and throwing things if you dawdle
    const T = L.train; look(m, T ? toward(m, T) : a, dt, 4); if (!T) { m.state = 'chase'; m.cd = 0.4; } else if (G.time > T.until) marked(G, m, T); else if (m.phase && m.t > 1.5 && !m.threw) { m.threw = true; sheaf(G, m, a); } return true;
  }
  if (m.state === 'aim') { look(m, a, dt, 8); if (m.t < SKULLY.forms.aim / mad + m.sent * SKULLY.forms.gap) return true; sheaf(G, m, a); if (++m.sent >= SKULLY.forms.sheaves) { m.state = 'chase'; m.cd = 0.7; } return true; }
  if (m.state === 'wind') { look(m, a, dt, 5); if (m.t < m.def.wind) return true; m.state = 'chase'; m.cd = m.def.cd / mad; swing(G, m.x, m.y, m.face, m.def.range + 0.6, '#ff8a7a', 0.2); sfx('stamp', undefined, 1, m); if (d < m.def.range + 0.4 && Math.abs(angleDiff(m.face, a)) < 1.1) hurtTarget(G, t, hitDmg(m), m); return true; }
  look(m, a, dt, 7); m.special = (m.special ?? 1.4) - dt * mad;
  if (m.special <= 0 && see && d < 11) {
    m.special = SKULLY.gap; const next = ['sop', 'train', 'forms'][(m.turn = (m.turn ?? -1) + 1) % 3]; m.t = 0;
    if (next === 'forms') { m.state = 'aim'; m.sent = 0; says(G, m, 'forms', BONE); sfx('paper', undefined, 1, m); return true; }
    if (next === 'sop') { says(G, m, 'sop', FAIL); const n = m.phase > 1 ? 2 : 1; G.wire?.('sop', n, m.id); outdated(G, n, m); return true; }
    if (enrol(G, m, t)) return true;
  }
  if (d < m.def.range) { if (m.cd <= 0) { m.state = 'wind'; m.t = 0; } return true; }
  chase(G, m, t, dt); return true;
}
/** A sheaf of forms, spread out. Close up they count as one, see FAN. */
function sheaf(G, m, a) {
  const { sheets: n, k } = SKULLY.forms; sfx('paper', undefined, 1, m);
  for (let i = 0; i < n; i++) shoot(G, { x: m.x + Math.cos(a) * 0.45, y: m.y + Math.sin(a) * 0.45, dir: a + (i - (n - 1) / 2) * 0.27, speed: 6.8, range: 10, team: 'm', dmg: { phys: roll(m, k) }, look: 'memo', color: '#f4f0e0', r: 0.2, src: m, fan: true });
}

// ---------- training ----------

/** Picks a spot you can walk to in time and can see from where you are. */
function enrol(G, m, t) {
  const L = G.level, { time, r, each, far } = SKULLY.train, R = r + each * Math.max(0, near(G, m).length - 1); let at = null;
  for (let i = 0; i < 60 && !at; i++) { const a = rng.range(0, 6.28), d = rng.range(...far), x = t.x + Math.cos(a) * d, y = t.y + Math.sin(a) * d; if (!isFree(L, x, y, 0.5) || !hasLOS(L, t.x, t.y, x, y) || !hasLOS(L, m.x, m.y, x, y)) continue; const way = findPath(L, t.x, t.y, x, y); if (way?.length && way.length < 9) at = { x, y }; }
  at ||= { x: t.x, y: t.y }; m.state = 'call'; m.t = 0; m.threw = false; says(G, m, 'train', PASS); area(G, { ...at, r: R, t: time, marker: true, color: PASS, team: 'm' }); G.wire?.('train', at.x, at.y, R, time, m.id); training(G, at.x, at.y, R, time, m); return true;
}
/** A session has started, and this is where. */
export function training(G, x, y, r, t, m) { const { wire } = G; G.level.train = { x, y, r, t, m, until: G.time + t + 0.1 }; G.wire = null; float(G, x, y, 'STAND HERE', PASS, 15); ring(G, x, y, r, PASS, 0.6, { thick: true, as: 'glad' }); G.wire = wire; sfx('bell', 0.5, 1, { x, y }); }
const inside = (T, p) => Math.hypot(p.x - T.x, p.y - T.y) < T.r + p.r * 0.6;
export function tickTraining(G, dt) {
  const L = G.level, T = L.train, { p } = G; if (!T || T.done) return; if (!T.m || !(T.m.life > 0)) { L.train = null; return; } T.t -= dt; if (T.t > 0) return; T.done = true; if (!G.auth) L.train = null;
  if (sees(G, T.m, p)) {
    if (inside(T, p)) { float(G, p.x, p.y, 'Certified', PASS, 15); flash(G, p.x, p.y, 1.6, PASS, 0.4); sfx('job_step'); }
    else { float(G, p.x, p.y, 'NON-COMPLIANT', FAIL, 15); sfx('stamp'); hurtPlayer(G, { phys: 1e7 }, T.m, { area: true, cap: SKULLY.train.hurt }); }
  }
}
/** And this is what he makes of it. */
function marked(G, m, T) {
  const all = near(G, m); G.level.train = null; m.t = 0; m.special = SKULLY.gap;
  if (all.length && all.every((q) => inside(T, q))) { m.state = 'sulk'; says(G, m, 'pass', PASS); sfx('bones', 0.5, 1, m); } else { m.state = 'chase'; m.cd = 0.3; says(G, m, 'fail', FAIL); }
}
/** For the list under the map: { name, say, bad }, or null. */
export const trainLine = (G) => { const T = G.level.train; return T?.t > 0 ? { name: 'Mandatory training', bad: !inside(T, G.p), say: inside(T, G.p) ? `Stay where you are, for ${Math.ceil(T.t)} s` : `Get into the green circle within ${Math.ceil(T.t)} s` } : null; };

// ---------- procedures ----------

/** Skills of yours that he has found to be out of date. They cannot be used until he has looked at them, and the time is on their icon. */
export function outdated(G, n, m) {
  const { hero, p } = G; if (!m || !sees(G, m, p)) return;
  const all = rng.shuffle([...new Set(hero.slots)].filter((id) => id && id !== 'attack' && SKILLS[id] && !(p.cds[id] > 2))).slice(0, n); if (!all.length || G.S.ready) { float(G, p.x, p.y, 'Exempt', PASS, 14); return; }
  for (const id of all) p.cds[id] = SKULLY.sop.time; sfx('stamp'); ring(G, p.x, p.y, 1, FAIL, 0.5, { thick: true, as: 'tell' }); float(G, p.x, p.y, all.map((id) => SKILLS[id].name).join(', '), FAIL, 15);
  G.message(`${all.map((id) => SKILLS[id].name).join(' and ')}: procedure out of date. Withdrawn for ${SKULLY.sop.time} seconds`, '#ff9a8a');
}

// ---------- before and after ----------

/** Stamping and muttering that comes through the cracked wall. Each player hears it from where they stand. */
export function muttering(G, dt) {
  const L = G.level, m = L.lair && L.mons.find((q) => q.key === SKULLY.key); if (!m || m.state !== 'sleep' || G.p.dead || (G.mutterT = (G.mutterT ?? 1) - dt) > 0) return; G.mutterT = 3.1;
  const wall = L.objs.filter((o) => o.type === 'crack' && !o.knock).sort((a, b) => dist(a, m) - dist(b, m))[0]; if (!wall || dist(wall, m) > 9 || dist(wall, G.p) > SKULLY.hears) return;
  sfx('stamp_far', undefined, 1, wall); float(G, wall.x, wall.y, MUTTERS[(G.mutter = ((G.mutter ?? -1) + 1) % MUTTERS.length)], BONE, 13);
}
export function lastWords(G, m) { G.level.train = null; sfx('bones', undefined, 1, m); burst(G, m.x, m.y, BONE, 46, { speed: 5, up: 170, life: 1.2 }); if (G.auth) G.shout(m.name, `“${SAYS.dead}”`, BONE); }
