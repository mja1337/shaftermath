// The parts of the skill versions that go on after the button: shots that jump or steer, ground that stays behind, and what happens when something hits you or dies.
// The numbers are in data/forms.js, and the skills themselves in game/skills.js. All of it is worked out by the player whose skill it is.
import { V, kitOf, plateDmg } from '../data/forms.js';
import { K } from '../data/knacks.js';
import { SKILLS, sd, machineSd, droneCount } from '../data/classes.js';
import { alive, canSee, cloud, el, explode, foesIn, frostNova, hitProps, hurtMonster, lob, shoot, sooner, weaponHit, afflict } from './combat.js';
import { beam, burst, chips, flash, float, ring, smoke, decal } from './fx.js';
import { hasLOS, isFree, moveBody } from './path.js';
import { crewed } from './knacks.js';
import { calm } from './senses.js';
import { sfx } from '../core/audio.js';
import { rng, dist, angleDiff } from '../core/util.js';
import { beatsOf, gain, onShift } from './hewer.js';

const TAU = Math.PI * 2, spell = (S, base, l) => sd(base, l) * S.spellMult;
/** Pushes, slows or stops a monster without a scratch on it. Never another player. */
export const shove = (G, m, blow) => { if (m.rival !== undefined || !alive(m)) return; if (G.auth) afflict(G, m, blow); else { if (blow.slow) m.slow = blow.slow; G.party.hurt(m, 0, blow); } };
/** It takes more damage from you and your machines for a while. k: a share. */
export function weaken(G, m, t, k) { if (m.rival !== undefined) return; if (!(m.frail > G.time)) float(G, m.x, m.y - 0.6, 'Shaken', '#ffc27a', 12); m.frail = Math.max(m.frail || 0, G.time + t); m.frailK = Math.max(m.frailK || 0, k); }
export const frailty = (G, m) => (m.frail > G.time ? 1 + m.frailK : 1);
const nearest = (G, x, y, r, not) => { const at = { x, y }; return foesIn(G, x, y, r).filter((m) => !not?.has(m) && canSee(G, at, m)).sort((a, b) => dist(a, at) - dist(b, at))[0] || null; };

// ---------- shots ----------
/** Ricochet: a round that stopped in a monster goes on to another. */
export function hop(G, b, m) {
  const q = nearest(G, b.x, b.y, V.hop.reach, new Set([...b.hits, m])); if (!q) return; const { hop: k, dmg } = b; burst(G, b.x, b.y, '#fff0b8', 3, { glow: true, speed: 3, life: 0.2 });
  shoot(G, { x: b.x, y: b.y, dir: Math.atan2(q.y - b.y, q.x - b.x), speed: 19, range: V.hop.reach + 1, team: 'p', weapon: true, heft: b.heft, look: b.look, color: '#fff0b8', hits: new Set([m]), dmg: () => { const d = dmg(); for (const e in d) d[e] *= k; return d; } });
}
/** Splitting Ember: the pieces each look for somebody else, and fan out if there is nobody. */
export function splinter(G, x, y, dir, hit, d) {
  const taken = new Set(hit ? [hit] : []); for (let i = 0; i < V.split.n; i++) {
    const q = nearest(G, x, y, V.split.reach, taken); if (q) taken.add(q); const a = q ? Math.atan2(q.y - y, q.x - x) : dir + (hit ? 0 : Math.PI) + (i - (V.split.n - 1) / 2) * 0.7;
    shoot(G, { x, y, dir: a, speed: 10, range: V.split.reach, r: 0.12, team: 'p', dmg: () => el('heat', d * V.split.share), look: 'fire', color: '#ff8a3c', hits: new Set(hit ? [hit] : []), onHit: (u, v) => flash(G, u, v, 0.6, '#ff8a3c', 0.25, 'ember') });
  }
}
/** Seekers: turns a shot towards whatever is nearest to where it is heading. */
export const seeker = (G) => function steer(dt) {
  if (!(this.prey && alive(this.prey) && !this.hits.has(this.prey)) || (this.look2 = (this.look2 || 0) - dt) <= 0) { this.look2 = 0.15; const to = Math.atan2(this.vy, this.vx); this.prey = foesIn(G, this.x, this.y, 5).filter((m) => !this.hits.has(m) && !calm(m) && canSee(G, this, m)).sort((a, b) => dist(a, this) + Math.abs(angleDiff(to, Math.atan2(a.y - this.y, a.x - this.x))) * 1.5 - dist(b, this) - Math.abs(angleDiff(to, Math.atan2(b.y - this.y, b.x - this.x))) * 1.5)[0]; }
  if (!this.prey) return; const v = Math.hypot(this.vx, this.vy), a = Math.atan2(this.vy, this.vx), off = angleDiff(a, Math.atan2(this.prey.y - this.y, this.prey.x - this.x)), to = a + Math.max(-V.seek.turn * dt, Math.min(V.seek.turn * dt, off)); this.vx = Math.cos(to) * v; this.vy = Math.sin(to) * v;
};
/** Ball Lightning: strikes what it passes. */
export const crackle = (G, d) => function strike(dt) {
  this.next = (this.next ?? 0.1) - dt; if (this.next > 0) return; this.next = V.ball.every; let n = 0;
  for (const m of foesIn(G, this.x, this.y, V.ball.r).filter((q) => canSee(G, this, q)).sort((a, b) => dist(a, this) - dist(b, this)).slice(0, V.ball.most)) { n++; beam(G, this.x, this.y, m.x, m.y, '#cbb0ff', 0.18, { w: 2, as: 'spike' }); hurtMonster(G, m, el('volt', d), { src: 'player', proc: true }); }
  if (n) sfx('volt', 0.4, 1, this); else burst(G, this.x, this.y, '#cbb0ff', 2, { glow: true, speed: 2, z: 18 });
};
/** Runaway Rock: leaves fire behind it, and throws aside what it meets. */
export function roll(G, x, y, dir, r, d) {
  shoot(G, { x, y, dir, speed: V.roll.speed, range: V.roll.far, r: V.roll.r, z: 10, team: 'p', pierce: 99, heft: 3, look: 'fire', color: '#ff8a3c', dmg: () => el('heat', d * V.roll.share), onHit: (u, v, m) => { flash(G, u, v, 1.6, '#ff8a3c', 0.25, 'ember'); if (m) shove(G, m, { knock: { x: Math.cos(dir), y: Math.sin(dir), d: 0.7 } }); },
    tick(dt) { this.lay = (this.lay || 0) + dt * V.roll.speed; if (this.lay > 1) { this.lay = 0; cloud(G, this.x, this.y, 0.7, d * 0.12, 2, 'heat'); G.shake = Math.max(G.shake, 1.5); } } });
}

// ---------- hand to hand ----------
/** Dig In: how much faster the next burst is, going by how many you have fired from this spot. */
export function rush(G) {
  const { p } = G, d = p.dug, still = d && G.time - d.at < V.dig.gap && Math.hypot(p.x - d.x, p.y - d.y) < 0.12, n = still ? Math.min(V.dig.most, d.n + 1) : 0; p.dug = { x: p.x, y: p.y, n, at: G.time };
  if (n) ring(G, p.x, p.y, 0.4 + n * 0.09, n < V.dig.most ? '#d9a860' : '#ffe08a', 0.22); if (n === V.dig.most && d.n < V.dig.most) { float(G, p.x, p.y - 0.6, 'Dug in', '#ffe08a', 13); sfx('ratchet'); } return 1 + V.dig.per * n;
}
/** Dig In: how much less everything hurts, in percent, for as long as you hold your ground. */
export const braced = ({ p, time }) => (p.dug && time - p.dug.at < V.dig.gap && Math.hypot(p.x - p.dug.x, p.y - p.dug.y) < 0.12 ? V.dig.guard * p.dug.n : 0);
/** Something that travels along the floor and hits each monster once, a step at a time. tame: it leaves scenery and props alone. */
function crack(G, dir, from, far, wide, step, hit, look, tame = false) {
  const { p } = G, x0 = p.x, y0 = p.y, c = Math.cos(dir), s = Math.sin(dir), done = new Set(); for (let d = from; d <= far; d += 0.6) { const x = x0 + c * d, y = y0 + s * d; if (!hasLOS(G.level, x0, y0, x, y)) break; G.after((d - from) * step, () => { G.spot = { x, y }; look(x, y); if (!tame) hitProps(G, x, y, 0.4, 1); for (const m of foesIn(G, x, y, wide)) if (!done.has(m)) { done.add(m); hit(m); } }); }
}
/** Shockwave: runs on from a Power Strike. hit: what the blow itself already caught. */
export function wave(G, c, k, caught) {
  crack(G, c.dir, 0.9, V.wave.far, V.wave.wide, 0.05, (m) => { if (!caught.includes(m)) hurtMonster(G, m, weaponHit(c.S, k * V.wave.share), { src: 'player', weapon: true, stun: 0.3 }); }, (x, y) => { ring(G, x, y, 0.75, '#ffd27a', 0.22, { as: 'ripple' }); smoke(G, x, y, 1, '#8a7a66'); burst(G, x, y, '#ffd27a', 3, { up: 70, speed: 1.2, glow: true, z: 2 }); });
}
export function fault(G, c, k) {
  crack(G, c.dir, 0.4, V.fault.far, V.fault.wide, 0.035, (m) => { hurtMonster(G, m, weaponHit(c.S, k * V.fault.share), { src: 'player', weapon: true, stun: 1 }); if (!G.level.arena) sooner(G.p, G.S.knack?.landslide, 'slam', 'charge'); }, (x, y) => { decal(G, x, y, '#0c0a08', 0.75); burst(G, x, y, '#ff9a4c', 5, { up: 130, speed: 1, glow: true, z: 2, as: 'fault', to: c.dir }); burst(G, x, y, '#8a7a66', 4, { up: 150, speed: 1.6, z: 2 }); smoke(G, x, y, 1, '#6b6154'); G.shake = Math.max(G.shake, 5); });
}
/** The furthest open floor you can see that way, up to d tiles off. Never inside rock or in a room you have not seen. */
export function landing(G, dir, d) { const { p, level: L } = G; for (let k = d; k > 0.5; k -= 0.25) { const x = p.x + Math.cos(dir) * k, y = p.y + Math.sin(dir) * k; if (isFree(L, x, y, 0.32) && L.explored[(y | 0) * L.w + (x | 0)] && hasLOS(L, p.x, p.y, x, y)) return { x, y }; } return null; }
/** Hold the Line, from yourself or a friend. The kind that comes from a spot on the floor lasts a moment at a time, and must not cut a longer one short. */
export function stood(G, t, stats) { if (t > 2 || !(G.p.buffs.find((b) => b.id === 'rally')?.t > 1.2)) G.buff('rally', t, stats); }
/** Boost Jump, from the moment your feet leave the floor. */
export function fly(G, dt) {
  const { p } = G, d = p.dash, k = Math.min(1, 1 - (d.t -= dt) / d.dur); p.x = d.x0 + (d.x1 - d.x0) * k; p.y = d.y0 + (d.y1 - d.y0) * k; p.lift = Math.sin(k * Math.PI) * V.leap.high; if (k < 0.5) burst(G, p.x, p.y, '#ff9a4c', 2, { glow: true, speed: 1.2, z: 10 + p.lift * 40, as: 'thrust', to: Math.atan2(d.y0 - d.y1, d.x0 - d.x1) }); if (d.t > 0) return;
  p.dash = null; p.lift = 0; const r = V.leap.r; ring(G, p.x, p.y, r, '#ffcf8a', 0.4, { thick: true, as: 'land' }); flash(G, p.x, p.y, r, '#ff9a4c', 0.25, 'lit'); burst(G, p.x, p.y, '#8a7a66', 22, { speed: r * 2, up: 110 }); smoke(G, p.x, p.y, 7, '#6b6154'); decal(G, p.x, p.y, '#15110d', r * 0.5);
  for (const m of foesIn(G, p.x, p.y, r)) { const a = Math.atan2(m.y - p.y, m.x - p.x); hurtMonster(G, m, weaponHit(G.S, d.k * V.leap.share), { src: 'player', weapon: true, stun: V.leap.stun, knock: { x: Math.cos(a), y: Math.sin(a), d: 0.4 } }); }
  hitProps(G, p.x, p.y, r, 2); G.shake = 8; G.rumble?.(1, 0.5, 200); sfx('slam');
}

// ---------- ground that does something ----------
/** Implosion: everything near slides into the middle, and then it goes off. */
export function implode(G, x, y, r, go) {
  const reach = r + V.implode.more; G.wire?.('ring', x, y, reach, '#c9a2ff', 0.3, {}); sfx('charge', 0.6, 1.2, { x, y });
  for (let i = 0; i < 4; i++) G.after(i * 0.14 + 0.01, () => { G.spot = { x, y }; ring(G, x, y, reach * (1 - i * 0.22), '#c9a2ff', 0.22, { thick: true, as: 'pull' }); for (const m of foesIn(G, x, y, reach)) { const d = dist(m, { x, y }); if (d > 0.5) shove(G, m, { knock: { x: (x - m.x) / d, y: (y - m.y) / d, d: Math.min(0.75, d - 0.4) } }); } });
  G.after(V.implode.wait, () => { G.spot = { x, y }; go(); });
}
export function scatterBombs(G, x, y, r, d) {
  for (let i = 0; i < V.cluster.n; i++) { const a = (i / V.cluster.n) * TAU + rng.range(-0.4, 0.4), k = rng.range(...V.cluster.out), at = hasLOS(G.level, x, y, x + Math.cos(a) * k, y + Math.sin(a) * k) ? { x: x + Math.cos(a) * k, y: y + Math.sin(a) * k } : { x, y }; lob(G, { x, y, x1: at.x, y1: at.y, z: 4, land: (u, v) => explode(G, u, v, r * V.cluster.r, { heat: d * 0.6, phys: d * 0.4 }, { as: 'bomb' }) }); }
}
/** Wildfire: whatever burns to death leaves a fire of its own. */
export const catches = (G, dps) => (m) => { if (m.rival === undefined) m.wild = { till: G.time + 0.5, dps }; };
export function burning(G, x, y, r, dps, t) { cloud(G, x, y, r, dps, t, 'heat', { mark: catches(G, dps) }); }
/** Flammable: a blast at x, y sets off your gas near it, one patch after another. */
export function ignite(G, x, y, r) {
  for (const a of G.level.areas) if (a.gas && a.t > 0 && Math.hypot(a.x - x, a.y - y) < r + a.r * 0.8) { a.t = 0; const { x: u, y: v, gas } = a; a.gas = 0; G.after(0.08, () => { G.spot = { x: u, y: v }; explode(G, u, v, V.flammable.r, { heat: gas * V.flammable.k }); flash(G, u, v, 5, '#9be564', 0.3); }); }
}
/** A monster has died near you. mine is not asked: what matters is that your fire was on it. */
export function fallen(G, m) { felled(G, m); const w = m.wild; if (!w || w.till < G.time || G.level.areas.filter((a) => a.mark).length >= V.wild.most) return; burning(G, m.x, m.y, V.wild.r, w.dps * V.wild.share, V.wild.t); flash(G, m.x, m.y, 1.6, '#ff8a3c', 0.25, 'ignite'); sfx('fire', undefined, 0.8, m); }

// ---------- when something hits you ----------
/** Burst Shell: the shell is gone, whether it was broken or ran out. */
export function shellGone(G) { const { p, S } = G; if (S.form('barrier') !== 1 || p.dead) return; frostNova(G, p.x, p.y, V.shell.r, spell(S, V.shell.base, S.skill('barrier')), V.shell.freeze, { proc: true }); hitProps(G, p.x, p.y, V.shell.r * 0.8); }
/** Mirror Ice: sends a shot back where it came from. */
export function mirrored(G, m) {
  const { p, S } = G; if (S.form('barrier') !== 2 || !Number.isFinite(m?.x)) return; const a = Math.atan2(m.y - p.y, m.x - p.x), d = spell(S, V.mirror.base, S.skill('barrier')); shoot(G, { x: p.x + Math.cos(a) * 0.4, y: p.y + Math.sin(a) * 0.4, dir: a, speed: 16, range: 12, team: 'p', dmg: () => el('cryo', d), look: 'ice', color: '#c8f2ff' }); flash(G, p.x + Math.cos(a) * 0.5, p.y + Math.sin(a) * 0.5, 0.9, '#c8f2ff', 0.15); sfx('ice', 0.4);
}
/** Reactive Plates: a plate blows outwards. */
export function struck(G) {
  const { p, S } = G; if (S.form('plating') !== 1 || G.level.arena || p.dead || G.time - (p.plateAt ?? -9) < V.react.wait) return; p.plateAt = G.time; const k = plateDmg(S.skill('plating')) / 100, r = V.react.r;
  ring(G, p.x, p.y, r, '#ffcf8a', 0.3, { thick: true, as: 'plates' }); burst(G, p.x, p.y, '#dfe6ea', 12, { speed: r * 2.4, up: 60, life: 0.35 }); sfx('shell', undefined, 0.9); hitProps(G, p.x, p.y, r * 0.8); for (const m of foesIn(G, p.x, p.y, r)) { const a = Math.atan2(m.y - p.y, m.x - p.x); hurtMonster(G, m, weaponHit(S, k), { src: 'player', proc: true, knock: { x: Math.cos(a), y: Math.sin(a), d: 0.3 } }); }
}

// ---------- the Hewer ----------
/** Deep Cuts: a wound that bleeds. A new one takes the place of the last, unless that one was worse. */
export function wounded(G, m, d) { if (m.rival !== undefined || !alive(m)) return; const per = (d * V.deep.share * V.deep.every) / V.deep.t; m.bleed = { t: V.deep.t, per: m.bleed?.t > 0 ? Math.max(per, m.bleed.per) : per, next: V.deep.every }; }
/** Three Hooks: the small ones next to what the first chain caught. */
export const besides = (G, m, small, n = V.three.n - 1) => foesIn(G, m.x, m.y, V.three.r).filter((q) => q !== m && small(q) && canSee(G, G.p, q)).sort((a, b) => dist(a, m) - dist(b, m)).slice(0, n);
/** Common Ground: a swing that goes on along the floor. It hits what the swing itself did not. With several a second it would have every prop down and the roof with it, so it goes round those. */
export function runOn(G, dir, k, hand, caught) {
  crack(G, dir, 1, K.crack.far, K.crack.wide, 0.03, (m) => { if (!caught.includes(m)) hurtMonster(G, m, weaponHit(G.S, k, hand), { src: 'player', weapon: true, proc: true }); }, (x, y) => { burst(G, x, y, '#ffd08a', 1, { up: 90, speed: 1, glow: true, z: 2 }); burst(G, x, y, '#8a7a66', 1, { up: 110, speed: 1.4, z: 2 }); }, true);
}
/** Zip Line: you are there. */
export function arrive(G) { const { p } = G, r = V.zip.r; ring(G, p.x, p.y, r, '#cfd6c0', 0.3, { thick: true }); burst(G, p.x, p.y, '#8a7a66', 14, { speed: r * 2, up: 70 }); sfx('slam', 0.5, 1.2); G.shake = Math.max(G.shake, 4); hitProps(G, p.x, p.y, r * 0.8); for (const m of foesIn(G, p.x, p.y, r)) shove(G, m, { stun: V.zip.stun }); }
/** Rockburst: what goes into the ground. caught: whoever the blow itself hit. */
export function rockburst(G, k, caught) {
  const { p, S } = G, r = V.rock.r; ring(G, p.x, p.y, r, '#ffcf8a', 0.35, { thick: true, as: 'ripple' }); chips(G, p.x, p.y, 'stone', 10); smoke(G, p.x, p.y, 4, '#8a7a66'); hitProps(G, p.x, p.y, r, 1);
  for (const m of foesIn(G, p.x, p.y, r)) if (!caught.includes(m) && canSee(G, p, m)) hurtMonster(G, m, weaponHit(S, k * V.rock.share), { src: 'player', weapon: true, stun: 0.3 });
}
const beside = (G, a) => !a.p.dead && dist(a.p, G.p) < V.breath.r;
/** Second Wind: how much more or less of it there is, going by the version. */
export function windy(G) { const f = G.S.form('secondwind'); return f === 2 ? (G.p.life < G.S.maxLife * V.hungry.below ? V.hungry.k : 0) : f === 1 && !(G.allies || []).some((a) => beside(G, a)) ? V.breath.alone : 1; }
/** Wall of Picks: covers whoever stands beside you, from the moment you press it. */
export function cover(G) { const { p } = G; G.wire?.('aid', p.x, p.y, V.picks.r, 'brace', V.picks.window, { guard: V.picks.guard }); ring(G, p.x, p.y, V.picks.r, '#d3e27c', 0.4); }
/** Grit in the Eye: whether this blow or shot goes past you. */
export function missed(G, m, o) { if (!(m?.grit > G.time) || m.def?.boss || o.dot || o.area || !rng.chance(V.grit.miss)) return false; float(G, G.p.x, G.p.y, 'Missed', '#d8c8a8', 12); return true; }
/** They have grit in their eyes. told: this came from somebody else. */
export function blinded(G, list, told = false) { const all = list.filter((m) => m && alive(m) && !m.def.boss && m.rival === undefined); for (const m of all) m.grit = G.time + V.grit.t; if (!told && all.length) G.party?.wire('grit', all.map((m) => m.id).slice(0, 16)); }
/** Battering Ram: whether there is a wall right behind it, seen from you. */
export const walled = (G, m, cos, sin) => !hasLOS(G.level, m.x, m.y, m.x + cos * (m.r + V.ram.look), m.y + sin * (m.r + V.ram.look));
/** Something died near you: Clean Cut and Piece Rate. */
function felled(G, m) {
  const { p, S } = G; if (p.dead) return; if (m.clean?.till > G.time) { gain(p, m.clean.n); float(G, p.x, p.y - 0.4, 'Clean', '#ffe0a0', 13); m.clean = null; }
  if (S.form('doubleshift') === 1 && onShift(p)) { const b = p.buffs.find((q) => q.id === 'doubleshift'), more = Math.min(V.piece.per, V.piece.most - (p.paid || 0)); if (more > 0) { b.t += more; b.dur = Math.max(b.dur, b.t); p.paid = (p.paid || 0) + more; } }
}
/** One moment of what the versions leave behind: wounds, the shift that ends, a tunnel, and breath for your friends. */
function tickHewing(G, dt) {
  const { p, S, level: L } = G; if (S.form('twincut') === 2) for (const m of [...L.mons]) if (m.bleed?.t > 0) { m.bleed.t -= dt; if ((m.bleed.next -= dt) <= 0) { m.bleed.next += V.deep.every; if (!m.hidden) hurtMonster(G, m, { phys: m.bleed.per }, { src: 'player', dot: true, proc: true }); } }
  const on = !p.dead && onShift(p); if (p.shift && !on && !p.dead && S.form('doubleshift') === 2) clockOff(G); if (!p.shift && on) p.paid = 0; p.shift = on;
  const z = p.tunnel; if (z && ((z.t -= dt) <= 0 || z.level !== L || p.dead)) p.tunnel = null; else if (z && (z.beat = (z.beat || 0) - dt) <= 0) {
    z.beat = V.tunnel.every; const stats = { move: V.tunnel.move }, r = z.len / 2 + V.tunnel.wide, t = V.tunnel.every + 0.25; G.wire?.('aid', z.x, z.y, r, 'shoulder', t, stats); if (dist(z, p) < r) G.buff('shoulder', t, stats); for (let k = -0.5; k <= 0.5; k += 0.25) ring(G, z.x + z.cos * z.len * k, z.y + z.sin * z.len * k, 0.5, '#d8c8a8', 0.5);
  }
  if (S.form('secondwind') === 1 && p.breath > 0 && (p.breathT = (p.breathT || 0) - dt) <= 0) { p.breathT = V.breath.every; const rate = Math.round((p.breath * V.breath.share * 10) / V.breath.every) / 10; p.breath = 0; if (rate > 0 && (G.allies || []).some((a) => beside(G, a))) G.wire?.('aid', p.x, p.y, V.breath.r, 'secondwind', V.breath.every + 0.2, { lifeRegen: rate }); }
}
/** Clocking Off: every beat at once. */
function clockOff(G) {
  const { p, S } = G, n = beatsOf(p), r = V.clock.r; if (!n) return; p.beats = 0; ring(G, p.x, p.y, r, '#ffb45a', 0.4, { thick: true, as: 'land' }); flash(G, p.x, p.y, r, '#ffb45a', 0.25, 'lit'); burst(G, p.x, p.y, '#ffd08a', 12 + n * 2, { glow: true, speed: r * 2, up: 80, z: 12 }); sfx('slam_split', 0.5 + n * 0.05); G.shake = Math.max(G.shake, 2 + n * 0.4); hitProps(G, p.x, p.y, r, 1);
  for (const m of foesIn(G, p.x, p.y, r)) if (canSee(G, p, m)) { const a = Math.atan2(m.y - p.y, m.x - p.x); hurtMonster(G, m, weaponHit(S, n * V.clock.per), { src: 'player', weapon: true, knock: { x: Math.cos(a), y: Math.sin(a), d: 0.3 } }); }
}
/** Help from a teammate that lasts a moment at a time: breath, cover, or the way they cleared. */
export const AIDS = { secondwind: 1, brace: 1, shoulder: 1 };

// ---------- machines ----------
/** Interceptors: shoots down one shot that is on its way to you. */
export function shootDown(G, t, dt, haste) {
  t.guard = (t.guard || 0) - dt * haste; if (t.guard > 0) return; const { p } = G, b = G.level.projs.find((q) => q.team === 'm' && !q.lob && q.life > 0 && q.look !== 'anchor' && Math.hypot(q.x - p.x, q.y - p.y) < V.shootDown.reach && (p.x - q.x) * q.vx + (p.y - q.y) * q.vy > 0); if (!b) return;
  b.life = 0; t.guard = V.shootDown.every; t.shot = 0.08; beam(G, t.x, t.y, b.x, b.y, '#8fd8ff', 0.16, { w: 2, jag: 0, z: 26 }); burst(G, b.x, b.y, '#cfeaff', 8, { glow: true, speed: 3 }); sfx('shell', 0.5, 1.4, b);
}
/** Feedback: a hit by one of your machines gives a little life back. */
export function feed(G) { const { p, S } = G; if (S.form('repair') !== 2 || p.dead || G.time - (p.fedAt ?? -9) < V.feed.gap) return; p.fedAt = G.time; p.life = Math.min(S.maxLife, p.life + (S.maxLife * V.feed.at(S.skill('repair'))) / 100); }
/** Self-Assembly: remembers what was destroyed. */
export function wrecked(G, t) { if (G.S.form('repair') !== 1 || !['drone', 'walker'].includes(t.kind) || t.spent || G.p.dead || G.level.arena) return; (G.p.rebuild ||= []).push({ kind: t.kind, t: V.rebuild.wait }); }
/** Fence: walls of lightning between pylons, each to the one put down before it. Three or more close the circle. */
export function fence(G, dt) {
  const { p, S, level: L } = G, all = G.pets.filter((t) => t.kind === 'pylon' && t.form === 1 && t.life > 0); if (all.length < 2 || (p.fenceT = (p.fenceT || 0) - dt) > 0) return; p.fenceT = V.fence.every;
  const pairs = all.slice(1).map((b, i) => [all[i], b]); if (all.length > 2) pairs.push([all[all.length - 1], all[0]]); let n = 0;
  for (const [a, b] of pairs) {
    const len = dist(a, b); if (n >= V.fence.most || len > V.fence.reach || len < 0.3 || !hasLOS(L, a.x, a.y, b.x, b.y)) continue; n++; const c = (b.x - a.x) / len, s = (b.y - a.y) / len, d = machineSd(kitOf('pylon', 1).base, a.l) * S.minionMult * V.fence.share; beam(G, a.x, a.y, b.x, b.y, '#b99aff', V.fence.every + 0.06, { z: 20, z1: 20, w: 2.5, as: 'fence' });
    for (const m of [...L.mons]) { if (!alive(m) || m.hidden) continue; const along = (m.x - a.x) * c + (m.y - a.y) * s, off = Math.abs((m.x - a.x) * s - (m.y - a.y) * c); if (along > -0.2 && along < len + 0.2 && off < m.r + 0.3) hurtMonster(G, m, el('volt', d), { src: 'pet', slow: 1, proc: true }); }
  }
}
/** Crawlers: an armed mine makes for the nearest enemy. */
export function crawl(G, t, dt) { const foe = foesIn(G, t.x, t.y, V.crawl.sight).filter((m) => !calm(m) && hasLOS(G.level, t.x, t.y, m.x, m.y)).sort((a, b) => dist(a, t) - dist(b, t))[0]; if (!foe) return; const d = dist(foe, t) || 1, v = V.crawl.speed * dt; t.face = Math.atan2(foe.y - t.y, foe.x - t.x); t.walk += moveBody(G.level, t, ((foe.x - t.x) / d) * v, ((foe.y - t.y) / d) * v) * 3; }

/** You chose a version just now. What is already out changes with it, or makes room for the new kind. */
export function reshape(G, id) {
  const { p } = G; G.refresh(); Object.assign(p, { mark: null, stand: null, dug: null, tunnel: null }); const f = G.S.form(id);
  for (const t of G.pets) if (t.kind === id) { if (id === 'drone' || id === 'walker') { t.form = f; if (id === 'walker') t.taunt = f !== 2; flash(G, t.x, t.y, 1, '#8df0ff', 0.3); } else { t.life = 0; t.spent = true; } }
}

// ---------- once a frame ----------
/** build: puts a machine down without paying for it. held: whether a bar slot is being held. */
export function tickForms(G, dt, build) {
  const { p, S, level: L } = G; G.spot = p; if (G.hero.cls === 'miner') tickHewing(G, dt); if (p.barrier > 0) p.shelled = true; else if (p.shelled) { p.shelled = false; shellGone(G); }
  if (p.mark && ((p.mark.t -= dt) <= 0 || p.mark.level !== L)) p.mark = null; if (p.mark && (p.mark.beat = (p.mark.beat || 0) - dt) <= 0) { p.mark.beat = 0.5; ring(G, p.mark.x, p.mark.y, 0.55, '#c9a2ff', 0.5); }
  const z = p.stand; if (z && ((z.t -= dt) <= 0 || z.level !== L || p.dead)) p.stand = null; else if (z && (z.beat = (z.beat || 0) - dt) <= 0) { z.beat = 0.6; const b = SKILLS.rally.buff(z.l), stats = { allDmg: Math.round(b.allDmg * V.stand.k), lifeRegen: Math.round(b.lifeRegen * 2), guard: 15 }; G.wire?.('aid', z.x, z.y, V.stand.r, 'rally', 1.1, stats); if (dist(z, p) < V.stand.r) stood(G, 1.1, stats); }
  if (p.rebuild?.length) for (const r of p.rebuild) { r.t -= dt; if (r.t > 0) continue; r.gone = true; const l = S.skill(r.kind), most = crewed(G, r.kind === 'drone' ? droneCount(l) : 1); if (!l || p.dead || G.pets.filter((t) => t.kind === r.kind && t.life > 0).length >= most) continue; build(r.kind, l); float(G, p.x, p.y - 0.6, 'Rebuilt', '#7dffd8', 13); }
  if (p.rebuild?.length) p.rebuild = p.rebuild.filter((r) => !r.gone && !p.dead);
  for (const m of L.mons) if (m.frail > G.time && !m.hidden && (m.frailT = (m.frailT || 0) - dt) <= 0) { m.frailT = 0.6; ring(G, m.x, m.y, m.r + 0.25, '#ffc27a', 0.45); }
}
