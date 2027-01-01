// What each skill does. Keys match data/classes.js. ctx: { l: level, S, p, x, y: aim point, dir, target, f: which version (see data/forms.js, 0 before you choose), sk: the skill as that version has it, k: how far it was charged, 0 to 1 }
import { V, heavyBase, kitOf } from '../data/forms.js';
import { K } from '../data/knacks.js';
import { sd, hard, machineSd, SKILLS, breakPct, droneCount, turretCount, PYLON_SLOW, MINE_STUN, LANDING } from '../data/classes.js';
import { weaponHit, hurtMonster, foesIn, shoot, sooner, lob, area, explode, frostNova, chainArc, cloud, el, alive, hitProps, canSee, pierces } from './combat.js';
import { burst, ring, flash, swing, beam, smoke, decal } from './fx.js';
import { nearestFree, moveBody, hasLOS, isRock, clearShot, walkLine, findPath } from './path.js';
import { RUIN, seep } from './traps.js';
import { sfx } from '../core/audio.js';
import { MACHINE_NOISE } from '../data/senses.js';
import { calm } from './senses.js';
import { crewed, onWreck } from './knacks.js';
import { armoured, beatsOf, bringDown, fury, gain, hack, hookLine, landed, loosen, perk, scatter, shoulder, spend } from './hewer.js';
import { BREAK, HEAT, heatOf, RHYTHM } from '../data/hewer.js';
import { burning, crackle, crawl, fault, fence, ignite, implode, landing, rockburst, roll, runOn, scatterBombs, seeker, shootDown, shove, splinter, tickForms, wave, weaken, wounded, wrecked } from './forms.js';
import { rng, dist, angleDiff } from '../core/util.js';

/** Where a shot starts: at the end of the barrel, or at the player when something is so close that the barrel is already past it. */
const muzzle = (G, p, dir, aside = 0) => { const k = foesIn(G, p.x, p.y, 0.3).length ? 0 : 0.45, m = { x: p.x + Math.cos(dir) * k, y: p.y + Math.sin(dir) * k }, x = m.x - Math.sin(dir) * aside, y = m.y + Math.cos(dir) * aside; return aside && k && !isRock(G.level, x, y) ? { x, y } : m; };
const SHOT_LOOK = { pistol: ['bullet', '#ffe2a0', 17], rifle: ['bullet', '#ffd070', 20], shotgun: ['bullet', '#ffc07a', 16], focus: ['bolt', '#c9a2ff', 13] };

/** @param again the shot this one is a copy of: { side } */
export function fireWeapon(G, dir, mult = 1, extra = {}, again = null) {
  const { S, p } = G, w = S.weapon, side = w.hands ? again?.side ?? (p.side = p.side === 0 ? 1 : 0) : 0, hand = w.hands?.[side] || w; // two pistols take turns, the main hand first
  if (S.knack?.double && !again && (!w.hands || hand.own === 'double')) G.after(0.09, () => { if (!G.p.dead) fireWeapon(G, dir, mult, extra, { side }); });
  const [look, color, speed] = SHOT_LOOK[w.type] || SHOT_LOOK.pistol, m = muzzle(G, p, dir, w.hands ? (side ? -0.1 : 0.1) : 0);
  for (let i = 0; i < w.pellets; i++) {
    const spread = w.pellets > 1 ? (i - (w.pellets - 1) / 2) * 0.11 + rng.range(-0.03, 0.03) : rng.range(-0.015, 0.015);
    shoot(G, { ...m, dir: dir + spread, speed: speed * rng.range(0.95, 1.05), range: w.range + 1.5, team: 'p', dmg: () => weaponHit(S, mult, hand), weapon: true, pierce: pierces(S), heft: w.pellets > 1 ? 0.4 : 1, look, color, ...extra });
  }
  flash(G, m.x, m.y, 0.8, color, 0.08);
  if (w.gun) burst(G, m.x, m.y, '#ffcf7a', 3, { dir, spread: 0.5, speed: 4, life: 0.15, glow: true, up: 10 });
  sfx(`shot_${w.type}`, hand.grade);
}
/** What an Engineer's tool does besides hitting: a spark from there to one more enemy the swing did not reach. */
const SPARK = { r: 3.4, dmg: 0.6 };
function spark(G, hit, mult) {
  const from = hit[0], next = G.level.mons.filter((m) => alive(m) && !m.hidden && !hit.includes(m) && dist(m, from) < SPARK.r && canSee(G, from, m)).sort((a, b) => dist(a, from) - dist(b, from))[0]; burst(G, from.x, from.y, '#a8f4ff', 5, { speed: 3, z: 22, life: 0.25, glow: true });
  if (!next) return; const { min, max } = G.S.weapon; beam(G, from.x, from.y, next.x, next.y, '#a8f4ff', 0.18, { w: 2, as: 'spike' }); hurtMonster(G, next, el('volt', ((min + max) / 2) * mult * SPARK.dmg), { src: 'player', proc: true });
}
/** The colour of a Hewer's swing: dull steel at first, white hot with every beat there is. */
const heat = (p) => HEAT[heatOf(beatsOf(p))];
/** Melee arc. Hits everything in front, not just the one target. */
export function meleeSwing(G, dir, mult = 1, o = {}) {
  const { S, p } = G, w = S.weapon, reach = w.range + 0.35 + (o.reach || 0), hand = w.hands?.[o.side ?? (p.side = p.side === 0 ? 1 : 0)]; // two picks take turns, the main hand first
  const own = w.type === 'pick'; swing(G, p.x, p.y, dir, reach, o.color || (w.arc ? '#a8f4ff' : own ? heat(p) : '#dfe9ff'), o.round ? 0.24 : 0.18, o.round ? 6.28 : 1.9, o.look || (own ? (p.side ? 'cutB' : 'cut') : undefined));
  sfx(['blade', 'hammer', 'tool', 'pick'].includes(w.type) ? `swing_${w.type}` : 'swing', w.type === 'fist' ? 0.5 : hand?.grade || w.grade);
  let n = 0; const hit = []; if (own) mult *= fury(p);
  for (const m of foesIn(G, p.x, p.y, reach)) {
    if (!o.round && Math.abs(angleDiff(dir, Math.atan2(m.y - p.y, m.x - p.x))) > (o.even || 1.05) && dist(m, p) > 0.6) continue;
    hurtMonster(G, m, weaponHit(S, mult * (n && !o.round && !o.even ? 0.6 : 1), hand), { src: 'player', weapon: true, knock: { x: Math.cos(dir), y: Math.sin(dir), d: 0.12 }, ...o });
    n++; hit.push(m);
  }
  if (own && beatsOf(p) >= RHYTHM.most) { const v = perk(G, 'crack'); if (v) runOn(G, dir, (mult * v) / 100, hand, hit); }
  if (n) landed(G); if (w.arc && n) spark(G, hit, mult);
  hitProps(G, p.x + Math.cos(dir) * reach * 0.7, p.y + Math.sin(dir) * reach * 0.7, 0.7, { hammer: 2.5, fist: 0.5 }[w.type] || 1.2);
  if (n) G.shake = Math.max(G.shake, 1.5); else hack(G, p.x + Math.cos(dir) * reach * 0.7, p.y + Math.sin(dir) * reach * 0.7, 0.7); o.caught?.push(...hit);
  return n;
}

/** How far apart the canisters of several drones land, in tiles. Close enough that whatever is in the middle is in all of them. */
const GAS_SPREAD = 0.6;
const spell = (c, base) => sd(base, c.l) * c.S.spellMult * (c.b || 1);
/** What a power of your gear is worth, if you have it. Not in a duel. */
const gift = (G, id) => (G.level.arena ? 0 : G.S.knack?.[id] || 0);
/** Longshot: harder for each one it has been through already. */
const through = (G, n) => 1 + (Math.min(n, K.longshot.most) * gift(G, 'longshot')) / 100;

function summon(G, kind, c, o, max) {
  const at = nearestFree(G.level, c.x, c.y, 0.3) || { x: G.p.x, y: G.p.y };
  const same = G.pets.filter((t) => t.kind === kind && t.life > 0);
  while (same.length >= max) Object.assign(same.shift(), { life: 0, spent: true });
  if (kind !== 'mine') touchDown(G, at, c);
  const life = o.life || 1;
  G.pets.push({ kind, form: c.f || 0, pid: ++G.ids.n, l: c.l, ...at, r: 0.3, face: G.p.face, cd: rng.range(0, 0.4), life, maxLife: life, t: 0, walk: 0, ...o });
  flash(G, at.x, at.y, 1, '#8df0ff', 0.3, 'lit'); ring(G, at.x, at.y, 0.7, '#8df0ff', 0.3, { as: 'build' }); sfx('summon');
}
/** A machine arriving on top of a crowd hurts it and buys you a moment. Unlike a blast it leaves scenery alone, and wakes only what it lands on. */
function touchDown(G, at, c) {
  const hit = foesIn(G, at.x, at.y, LANDING.r).filter((m) => hasLOS(G.level, at.x, at.y, m.x, m.y)); if (!hit.length) return; const dmg = machineSd(LANDING.dmg, c.l) * c.S.minionMult;
  for (const m of hit) { const a = Math.atan2(m.y - at.y, m.x - at.x); hurtMonster(G, m, el('phys', dmg), { src: 'pet', stun: LANDING.stun, knock: { x: Math.cos(a), y: Math.sin(a), d: 0.35 } }); }
  ring(G, at.x, at.y, LANDING.r, '#ffd9a0', 0.35, { thick: true, as: 'thud' }); smoke(G, at.x, at.y, 3); G.shake = Math.max(G.shake, 3); sfx('slam', 0.6, 1, at);
}
/** A flame that stays on something wears it down, about once a second. */
const singe = (G, t, x, y, r) => { if (G.time - (t.singed ?? -9) < 0.9) return; t.singed = G.time; hitProps(G, x, y, r, 1, false); };
const petLife = (c, base) => machineSd(base, c.l) * c.S.minionLifeMult;

export const EFFECT = {
  attack: (G, c) => (c.S.weapon.ranged ? fireWeapon(G, c.dir) : meleeSwing(G, c.dir)),

  // Marine
  burst(G, c) {
    const k = hard(c.S, 'burst', c.l), more = c.f === 1 ? { hop: V.hop.share } : {};
    for (let i = 0; i < 3; i++) G.after(i * 0.07, () => fireWeapon(G, c.dir + rng.range(-0.05, 0.05), k, more));
  },
  grenade(G, c) {
    const r = 2 + c.l * 0.04, d = spell(c, 14);
    const go = (x, y, k = 1) => explode(G, x, y, r, { heat: d * 0.6 * k, phys: d * 0.4 * k }, { as: 'frag' });
    lob(G, { x: G.p.x, y: G.p.y, x1: c.x, y1: c.y, land: (x, y) => { if (c.f === 2) implode(G, x, y, r, () => go(x, y)); else if (c.f === 1) { go(x, y, V.cluster.main); scatterBombs(G, x, y, r, d * V.cluster.share); } else go(x, y); } });
    for (let i = 0, n = gift(G, 'grenadier'); i < n; i++) { const a = c.dir + 1.57 + (i / n) * 6.283 + (n % 2 ? 0 : 0.4), x1 = c.x + Math.cos(a) * K.grenadier.out, y1 = c.y + Math.sin(a) * K.grenadier.out, to = hasLOS(G.level, G.p.x, G.p.y, x1, y1) ? { x1, y1 } : { x1: c.x, y1: c.y }; G.after(0.09 * (i + 1), () => lob(G, { x: G.p.x, y: G.p.y, ...to, land: (x, y) => go(x, y, K.grenadier.share) })); }
    sfx('throw');
  },
  rail(G, c) {
    const k = hard(c.S, 'rail', c.l), p = G.p, cos = Math.cos(c.dir), sin = Math.sin(c.dir);
    flash(G, p.x + cos * 0.5, p.y + sin * 0.5, 1.4, '#a8d8ff', 0.15); if (c.f === 1) { bank(G, c, k); return; }
    let len = 13;
    for (let d = 0.4; d < 13; d += 0.2) if (!hasLOS(G.level, p.x, p.y, p.x + cos * d, p.y + sin * d)) { len = d; break; }
    if (c.f === 2) { // stops in the first one it meets
      const hit = G.level.mons.filter((m) => alive(m) && !m.hidden).map((m) => ({ m, along: (m.x - p.x) * cos + (m.y - p.y) * sin, off: Math.abs((p.x - m.x) * sin + (m.y - p.y) * cos) })).filter((q) => q.along > 0 && q.along < len && q.off < q.m.r + 0.35).sort((a, b) => a.along - b.along)[0]; if (hit) len = hit.along;
      const x = p.x + cos * len, y = p.y + sin * len, one = c.S.weapon.pellets > 1 ? 2.2 : 1; beam(G, p.x + cos * 0.5, p.y + sin * 0.5, x, y, '#ffe0a8', 0.34, { jag: 0, w: 8, as: 'rail' }); ring(G, x, y, V.breaker.r, '#ffd9a0', 0.35, { thick: true, as: 'breaker' }); flash(G, x, y, 2.6, '#ffd9a0', 0.3, 'lit'); burst(G, x, y, '#ffd9a0', 16, { speed: 5, glow: true });
      if (hit) hurtMonster(G, hit.m, weaponHit(c.S, k * one * V.breaker.main), { src: 'player', weapon: true, stun: 0.4, knock: { x: cos, y: sin, d: 0.5 } }); for (const m of foesIn(G, x, y, V.breaker.r)) if (m !== hit?.m) hurtMonster(G, m, weaponHit(c.S, k * one * V.breaker.share), { src: 'player', weapon: true, stun: V.breaker.stun, knock: { x: cos, y: sin, d: 0.4 } });
      for (let d = 1; d < len; d += 0.6) hitProps(G, p.x + cos * d, p.y + sin * d, 0.2); hitProps(G, x, y, 0.6, 3); G.shake = Math.max(G.shake, 7); sfx('rail'); sfx('slam', 0.5, 1, { x, y }); return;
    }
    beam(G, p.x + cos * 0.5, p.y + sin * 0.5, p.x + cos * len, p.y + sin * len, '#a8d8ff', 0.3, { jag: 0, w: 5, as: 'rail' });
    let n = 0; for (const m of [...G.level.mons].sort((a, b) => dist(a, p) - dist(b, p))) {
      if (!alive(m)) continue;
      const dx = m.x - p.x, dy = m.y - p.y, along = dx * cos + dy * sin;
      if (along > 0 && along < len && Math.abs(-dx * sin + dy * cos) < m.r + 0.35) hurtMonster(G, m, weaponHit(c.S, k * (c.S.weapon.pellets > 1 ? 2.2 : 1) * through(G, n++)), { src: 'player', weapon: true, stun: 0.25 });
    }
    for (let d = 1; d < len; d += 0.6) hitProps(G, p.x + cos * d, p.y + sin * d, 0.2);
    G.shake = Math.max(G.shake, 5); sfx('rail');
  },
  strike(G, c) {
    const k = hard(c.S, 'strike', c.l), caught = [], n = c.f === 1 ? meleeSwing(G, c.dir, k * V.full.share, { stun: V.full.stun, color: '#ffd27a', reach: V.full.reach, round: true, look: 'strike' }) : meleeSwing(G, c.dir, k, { stun: 0.6, color: '#ffd27a', reach: 0.1, caught, look: 'strike' });
    if (c.f === 2) wave(G, c, k, caught); if (n || c.f === 2) { sfx('slam', 0.5); G.shake = Math.max(G.shake, 3); }
  },
  charge(G, c) {
    const p = G.p, d = Math.min(7, Math.max(2, Math.hypot(c.x - p.x, c.y - p.y)));
    if (c.f === 2) { const at = landing(G, c.dir, d) || { x: p.x, y: p.y }; p.dash = { leap: true, x0: p.x, y0: p.y, x1: at.x, y1: at.y, t: V.leap.t, dur: V.leap.t, k: hard(c.S, 'charge', c.l) }; p.safe = Math.max(p.safe, V.leap.t + 0.05); p.intent = null; p.path = null; burst(G, p.x, p.y, '#ff9a4c', 16, { glow: true, up: 40, speed: 3, as: 'thrust', to: c.dir + Math.PI }); smoke(G, p.x, p.y, 4); sfx('charge'); return; }
    p.dash = { vx: Math.cos(c.dir) * 17, vy: Math.sin(c.dir) * 17, t: d / 17, hit: new Set(), k: hard(c.S, 'charge', c.l), trail: c.f === 1 ? 0 : undefined };
    sfx('charge');
  },
  slam(G, c) {
    const r = 2.5 + 0.06 * c.l, p = G.p, k = hard(c.S, 'slam', c.l);
    if (c.f === 2) { fault(G, c, k); G.shake = 8; G.rumble?.(1, 0.5, 220); sfx('slam'); return; }
    if (c.f === 1) { const { x, y } = p; V.after.wider.forEach((w, i) => G.after(V.after.wait * (i + 1), () => { G.spot = { x, y }; ring(G, x, y, r * w, '#ffcf8a', 0.4, { thick: true, as: 'after' }); smoke(G, x, y, 5, '#6b6154'); for (const m of foesIn(G, x, y, r * w)) hurtMonster(G, m, weaponHit(G.S, k * V.after.share), { src: 'player', weapon: true, stun: V.after.stun }); hitProps(G, x, y, r * w, 1); G.shake = Math.max(G.shake, 5); sfx('slam', 0.6, 0.8, { x, y }); })); }
    ring(G, p.x, p.y, r, '#ffcf8a', 0.4, { thick: true, as: 'slam' }); burst(G, p.x, p.y, '#8a7a66', 26, { speed: r * 2, up: 110 }); smoke(G, p.x, p.y, 8, '#6b6154'); decal(G, p.x, p.y, '#15110d', r * 0.5);
    for (const m of foesIn(G, p.x, p.y, r)) { hurtMonster(G, m, weaponHit(c.S, c.f === 1 ? k * V.after.main : k), { src: 'player', weapon: true, stun: 1 }); sooner(p, gift(G, 'landslide'), 'slam', 'charge'); }
    hitProps(G, p.x, p.y, r, 3); G.shake = 9; G.rumble?.(1, 0.5, 220); sfx('slam');
  },
  stims(G, c) { if (c.f !== 2) G.p.life = Math.max(1, G.p.life - c.S.maxLife * (c.f ? V.overdose.cost : 0.06)); G.buff('stims', c.sk.dur(c.l), c.sk.buff(c.l)); flash(G, G.p.x, G.p.y, c.f === 1 ? 1.8 : 1.2, c.f === 1 ? '#ffd060' : c.f === 2 ? '#8dffc0' : '#7dff9a', 0.25, c.f === 1 ? 'overdose' : c.f === 2 ? 'calm' : 'stims'); sfx('stim'); },
  rally(G, c) { if (c.f === 2) { G.p.stand = { x: G.p.x, y: G.p.y, t: V.stand.t, l: c.l, level: G.level }; area(G, { x: G.p.x, y: G.p.y, r: V.stand.r, t: V.stand.t, el: 'haven', team: 'p', color: '#ffb347' }); } else { G.buff('rally', 20, SKILLS.rally.buff(c.l)); G.wire?.('aid', G.p.x, G.p.y, 8, 'rally', 20, SKILLS.rally.buff(c.l)); } if (c.f === 1) { ring(G, G.p.x, G.p.y, V.nerve.r, '#ffc27a', 0.6, { thick: true, as: 'nerve' }); for (const m of foesIn(G, G.p.x, G.p.y, V.nerve.r)) { weaken(G, m, V.nerve.t, V.nerve.k); hurtMonster(G, m, { phys: 1 }, { src: 'env', slow: V.nerve.slow }); } } ring(G, G.p.x, G.p.y, 4, '#ffb347', 0.5, { thick: true, as: 'rally' }); for (const m of foesIn(G, G.p.x, G.p.y, 4)) hurtMonster(G, m, { phys: 1 }, { src: 'env', stun: 1 }); G.shake = 5; sfx('shout'); },

  // Hewer
  twincut(G, c) {
    const k = hard(c.S, 'twincut', c.l), deep = c.f === 2 && [], cut = (side) => { meleeSwing(G, c.dir, k * (c.f === 1 ? V.wide.share : 1), { side, look: side ? 'cutB' : 'cut', color: heat(G.p), ...(c.f === 1 && { even: V.wide.arc, reach: V.wide.reach }), ...(deep && side && { caught: deep }) }); if (deep && side) for (const m of deep) wounded(G, m, ((G.S.weapon.min + G.S.weapon.max) / 2) * k); };
    cut(0); G.after(0.26 / c.S.weapon.speed, () => { if (!G.p.dead && !G.p.reel) cut(1); });
  },
  hookline(G, c) { hookLine(G, c); },
  breakthrough(G, c) {
    const { p } = G, [n, gone] = spend(G), [base, each] = breakPct(c.l).map((v) => v * c.S.boost('breakthrough')), caught = [], full = n >= RHYTHM.most, x = p.x + Math.cos(c.dir) * 1.1, y = p.y + Math.sin(c.dir) * 1.1;
    meleeSwing(G, c.dir, (base + each * gone) / 100, { reach: 0.3, stun: 0.3, look: 'heavy', color: heat({ beats: n }), caught }); p.beats = 0; /* it does not count as a beat of its own */ { const left = Math.min(n, BREAK.leave + perk(G, 'refrain')); if (left) gain(p, left); }
    G.shake = Math.max(G.shake, 2 + n * 0.5); if (n > 3) { burst(G, x, y, '#ffe0a0', 6 + n * 2, { glow: true, speed: 3 + n * 0.4, z: 16, dir: c.dir, spread: 1.1 }); sfx('slam_split', n / 10); G.rumble?.(0.3 + n * 0.05, 0.4, 120); }
    if (c.f === 1 && gone > 1) for (const m of caught) { const back = Math.floor(gone * V.clean.back); if (alive(m)) m.clean = { till: G.time + 1, n: back }; else { gain(p, back); break; } } if (c.f === 2 && gone) rockburst(G, (base + each * gone) / 100, caught); // for a guest the word that it died comes later, see felled in forms.js
    if (full) for (const m of caught) if (alive(m) && armoured(m)) loosen(G, m);
  },
  brace(G) { ring(G, G.p.x, G.p.y, 0.6, '#d3e27c', 0.3); sfx('swing_brace'); }, // what it stops, it stops from the moment you press it: see parried in hewer.js
  doubleshift(G, c) { const { p } = G; G.buff('doubleshift', c.sk.dur(c.l), {}); p.chill = 0; if (p.beats > 0) p.beatT = RHYTHM.idle; ring(G, p.x, p.y, 1.1, '#ffb45a', 0.35, { thick: true }); burst(G, p.x, p.y, '#ffd08a', 18, { glow: true, up: 90, speed: 2.4, z: 12 }); sfx('swing_clash'); },
  scatter(G, c) { scatter(G, c); },
  shoulder(G, c) { shoulder(G, c); },
  bringdown(G, c) { bringDown(G, c); },

  // Psion
  ember(G, c) {
    const k = c.k || 0, h = V.held, d = spell(c, 7.7) * (c.f === 1 ? V.split.main : 1 + h.dmg * k), wide = h.r[0] + (h.r[1] - h.r[0]) * k, near = h.splash[0] + (h.splash[1] - h.splash[0]) * k;
    shoot(G, { ...muzzle(G, G.p, c.dir), dir: c.dir, speed: 12, range: 11, r: 0.22 + 0.2 * k, team: 'p', pierce: pierces(c.S), dmg: () => el('heat', d), look: 'fire', color: '#ff8a3c',
      onHit: (x, y, hit) => { if (hit) sooner(G.p, gift(G, 'kindling'), 'flare'); flash(G, x, y, 1.1 + 1.4 * k, '#ff8a3c', 0.25, 'ember'); burst(G, x, y, '#ffb060', 8 + Math.round(12 * k), { glow: true, speed: 2.5 + 2 * k }); if (k > 0.5) { ring(G, x, y, wide, '#ff8a3c', 0.3, { thick: true, as: 'flame' }); G.shake = Math.max(G.shake, 3 * k); sfx('explode', 0.4 * k, 1, { x, y }); } for (const m of foesIn(G, x, y, wide)) if (m !== hit) hurtMonster(G, m, el('heat', d * near), { src: 'player', proc: true }); hitProps(G, x, y, 0.3 + 0.5 * k, k > 0.5 ? 1 : 0); if (c.f === 1) splinter(G, x, y, c.dir, hit, spell(c, 7.7)); } });
    sfx('fire');
  },
  immolate(G, c) {
    const d = spell(c, 6.5), w = V.wall; if (c.f === 2) { for (let i = 0; i < w.n; i++) { const o = (i - (w.n - 1) / 2) * w.gap, x = c.x - Math.sin(c.dir) * o, y = c.y + Math.cos(c.dir) * o; if (hasLOS(G.level, c.x, c.y, x, y)) { cloud(G, x, y, w.r, d, w.t, 'heat'); flash(G, x, y, 1.2, '#ff8a3c', 0.25, 'ignite'); hitProps(G, x, y, 0.7, 0); } } sfx('fire'); return; }
    if (c.f === 1) burning(G, c.x, c.y, 1.8, d, 4); else cloud(G, c.x, c.y, 1.8, d, 4, 'heat'); flash(G, c.x, c.y, 2.4, '#ff8a3c', 0.25, 'ignite'); sfx('fire'); hitProps(G, c.x, c.y, 1.2, 0); },
  flare(G, c) {
    const r = 2.5 + 0.04 * c.l, d = spell(c, 30), { x, y } = c, w = V.shower;
    if (c.f === 1) { // they land one after the other, the first where you aimed
      for (let i = 0; i < w.n; i++) G.after((i / w.n) * w.over + 0.01, () => { const a = rng.range(0, 6.28), q = i ? Math.sqrt(rng.next()) * w.out : 0, far = q && hasLOS(G.level, x, y, x + Math.cos(a) * q, y + Math.sin(a) * q) ? q : 0, u = x + Math.cos(a) * far, v = y + Math.sin(a) * far; G.spot = { x: u, y: v }; area(G, { x: u, y: v, r: r * w.r, t: 0.6, marker: true, color: '#ff8a3c', meteor: true, team: 'p' }); G.after(0.6, () => { G.spot = { x: u, y: v }; explode(G, u, v, r * w.r, { heat: d * w.share }, { as: 'rock' }); }); });
      sfx('charge'); return;
    }
    area(G, { x: c.x, y: c.y, r, t: 0.75, marker: true, color: '#ff8a3c', meteor: true, team: 'p' });
    if (c.f === 2) { G.after(0.75, () => { G.spot = { x, y }; explode(G, x, y, r * 0.85, { heat: d * V.roll.main }, { as: 'skyfall' }); G.rumble?.(0.9, 0.5, 250); roll(G, x, y, c.dir, r, d); }); sfx('charge'); return; }
    G.after(0.75, () => { explode(G, c.x, c.y, r, { heat: d }, { as: 'skyfall' }); cloud(G, c.x, c.y, r * 0.6, d * 0.15, 2, 'heat'); G.rumble?.(0.9, 0.5, 250); });
    sfx('charge');
  },
  shard(G, c) {
    const n = 3 + Math.floor(c.l / 6), d = spell(c, 4), all = n * 2 + V.ringed.more;
    if (c.f === 1) { shoot(G, { ...muzzle(G, G.p, c.dir), dir: c.dir, speed: 17, range: 11, r: 0.28, team: 'p', pierce: 50, heft: 1.5, dmg: () => el('cryo', d * n * V.icicle.share), slow: 3, look: 'ice', color: '#c8f2ff' }); sfx('ice', 0.7); return; }
    if (c.f === 2) { for (let i = 0; i < all; i++) shoot(G, { x: G.p.x, y: G.p.y, dir: c.dir + (i / all) * 6.283, speed: 12, range: 6, team: 'p', pierce: pierces(c.S), heft: 0.5, dmg: () => el('cryo', d * V.ringed.share), slow: 2, look: 'ice', color: '#9be4ff' }); ring(G, G.p.x, G.p.y, 1, '#9be4ff', 0.25, { as: 'chill' }); sfx('ice', 0.6); return; }
    for (let i = 0; i < n; i++) shoot(G, { ...muzzle(G, G.p, c.dir), dir: c.dir + (i - (n - 1) / 2) * 0.13, speed: 14, range: 9, team: 'p', pierce: pierces(c.S), heft: 0.5, dmg: () => el('cryo', d), slow: 2, look: 'ice', color: '#9be4ff' });
    sfx('ice', 0.5);
  },
  nova(G, c) {
    const [x, y, r] = c.f === 1 ? [c.x, c.y, V.front.r] : [G.p.x, G.p.y, 3.4]; if (c.f === 1) { beam(G, G.p.x, G.p.y, x, y, '#c8f2ff', 0.22, { w: 3, jag: 3, as: 'cold' }); G.spot = { x, y }; } frostNova(G, x, y, r, spell(c, 9), 0.9 + 0.06 * c.l); if (c.f === 2) cloud(G, x, y, r * 0.95, spell(c, 9) * V.black.share, V.black.t, 'cryo');
    const n = gift(G, 'icicles'), d = sd(4, Math.max(c.l, c.S.skill('shard'))) * c.S.spellMult * c.S.boost('shard'); for (let i = 0; i < n; i++) shoot(G, { x, y, dir: c.dir + (i / n) * 6.283, speed: 13, range: 8, team: 'p', pierce: pierces(c.S), heft: 0.5, dmg: () => el('cryo', d), slow: 2, look: 'ice', color: '#9be4ff' });
  },
  barrier(G, c) { G.p.barrier = G.p.barrierMax = SKILLS.barrier.absorb(c.l) * (c.f === 2 ? V.mirror.share : 1) * (1 + (c.S.spellMult - 1) * 0.5); G.p.barrierT = 30; ring(G, G.p.x, G.p.y, 1.2, '#c8f2ff', 0.4, { as: 'barrier' }); sfx('ice'); },
  spark(G, c) {
    const n = 3 + Math.floor(c.l / 3), d = spell(c, 4.2), live = gift(G, 'live'), l = Math.max(c.l, c.S.skill('chain')), onHit = live ? (x, y, m) => { if (m && rng.chance(live / 100)) { G.spot = { x, y }; chainArc(G, x, y, 3 + Math.floor(l / 2), sd(14, l) * c.S.spellMult * c.S.boost('chain') * K.live.share, { proc: true }); } } : undefined;
    if (c.f === 1) { const few = 2 + Math.floor(c.l / 4), tick = seeker(G); for (let i = 0; i < few; i++) shoot(G, { ...muzzle(G, G.p, c.dir), dir: c.dir + (few > 1 ? i / (few - 1) - 0.5 : 0) * 1.1, speed: 8.5, range: 10, team: 'p', pierce: 1 + pierces(c.S), heft: 0.4, dmg: () => el('volt', d * V.seek.share), look: 'spark', color: '#a8c8ff', tick, onHit }); sfx('volt', 0.5); return; }
    if (c.f === 2) { shoot(G, { ...muzzle(G, G.p, c.dir), dir: c.dir, speed: V.ball.speed, range: V.ball.far, r: 0.4, z: 22, team: 'p', pierce: 99, heft: 0.2, dmg: () => el('volt', d), look: 'ball', color: '#cbb0ff', tick: crackle(G, d * n * V.ball.share), onHit }); sfx('volt', 0.7); return; }
    for (let i = 0; i < n; i++) shoot(G, { ...muzzle(G, G.p, c.dir), dir: c.dir + rng.range(-0.35, 0.35), speed: rng.range(6, 8), range: 9, team: 'p', pierce: pierces(c.S), heft: 0.4, dmg: () => el('volt', d), look: 'spark', color: '#c9a2ff', erratic: true, onHit });
    sfx('volt', 0.5);
  },
  blink(G, c) {
    const p = G.p, max = 5 + 0.25 * c.l, d = Math.min(max, Math.hypot(c.x - p.x, c.y - p.y));
    const back = c.f === 2 && p.mark?.free ? p.mark : null, at = back ? { x: back.x, y: back.y } : landing(G, c.dir, d), from = { x: p.x, y: p.y };
    if (!at) return; const clap = (q) => { G.spot = q; ring(G, q.x, q.y, V.clap.r, '#c9a2ff', 0.35, { thick: true, as: 'clap' }); flash(G, q.x, q.y, 2.4, '#c9a2ff', 0.3, 'lit'); for (const m of foesIn(G, q.x, q.y, V.clap.r)) hurtMonster(G, m, el('volt', spell(c, V.clap.base)), { src: 'player', proc: true, stun: V.clap.stun }); hitProps(G, q.x, q.y, 1, 1); };
    burst(G, p.x, p.y, '#c9a2ff', 14, { glow: true }); flash(G, p.x, p.y, 1.2, '#c9a2ff', 0.25, 'gone');
    Object.assign(p, at); p.intent = null; p.path = null;
    burst(G, p.x, p.y, '#c9a2ff', 14, { glow: true }); flash(G, p.x, p.y, 1.4, '#e0c8ff', 0.25, 'here'); sfx('blink');
    if (c.f === 1) { clap(from); clap({ x: p.x, y: p.y }); G.shake = Math.max(G.shake, 4); sfx('volt', 0.8); } if (c.f === 2) p.mark = back ? null : { ...from, t: V.back.t, level: G.level, slot: c.slot, free: false };
  },
  chain(G, c) {
    const near = G.level.mons.filter((m) => alive(m) && !m.hidden && dist(m, { x: c.x, y: c.y }) < 2 && dist(m, G.p) < 10 && canSee(G, G.p, m)).sort((a, b) => dist(a, c) - dist(b, c))[0];
    const q = V.charged, d = spell(c, 14), more = c.f === 1 ? { loop: V.loop.most } : {}, hit = []; if (c.f === 2) more.each = (m) => hit.push(m);
    const n = chainArc(G, G.p.x, G.p.y, 3 + Math.floor(c.l / 2), d * (c.f === 1 ? V.loop.share : c.f === 2 ? q.main : 1), { first: c.target || near, ...more });
    for (const m of hit) { ring(G, m.x, m.y, m.r + 0.3, '#cbb0ff', q.wait, { as: 'charged' }); G.after(q.wait + rng.range(0, 0.15), () => { const at = { x: m.x, y: m.y }; G.spot = at; ring(G, at.x, at.y, q.r, '#c9a2ff', 0.25, { as: 'static' }); flash(G, at.x, at.y, 1.6, '#c9a2ff', 0.29, 'lit'); burst(G, at.x, at.y, '#cbb0ff', 8, { glow: true, speed: 4 }); sfx('volt', 0.3, 1, at); hitProps(G, at.x, at.y, q.r * 0.7); for (const o of foesIn(G, at.x, at.y, q.r)) hurtMonster(G, o, el('volt', d * q.share), { src: 'player', proc: true, conducted: true }); }); }
    if (!n) { beam(G, G.p.x, G.p.y, G.p.x + Math.cos(c.dir) * 4, G.p.y + Math.sin(c.dir) * 4, '#cbb0ff', 0.18, { as: 'spike' }); sfx('volt'); }
  },

  // Engineer
  drone: (G, c) => summon(G, 'drone', c, { life: petLife(c, 29), fly: true }, crewed(G, droneCount(c.l))),
  walker: (G, c) => summon(G, 'walker', c, { life: petLife(c, 100 * (kitOf('walker', c.f).life || 1)), r: 0.42, taunt: c.f !== 2 }, crewed(G, 1)),
  turret: (G, c) => summon(G, 'turret', c, { life: petLife(c, 30 * (kitOf('turret', c.f).life || 1)), ttl: c.f === 2 ? 45 : 25, fixed: c.f !== 1 }, crewed(G, c.f === 2 ? 1 : turretCount(c.l))),
  flamer: (G, c) => summon(G, 'flamer', c, { life: petLife(c, 45), ttl: 25, fixed: true }, crewed(G, turretCount(c.l))),
  pylon: (G, c) => summon(G, 'pylon', c, { life: petLife(c, 34), ttl: 25, fixed: true }, crewed(G, turretCount(c.l))),
  mine(G, c) {
    const lay = (x, y, k, most) => summon(G, 'mine', { ...c, x, y }, { life: 1, ttl: 60, fixed: true, untargetable: true, arm: 0.4, dmg: spell(c, 17) * k }, most + more * 6), w = V.field, more = gift(G, 'minefield');
    if (c.f === 2) for (let i = 0; i < w.n; i++) { const a = c.dir + (i / w.n) * 6.283, x = c.x + Math.cos(a) * w.out, y = c.y + Math.sin(a) * w.out; if (hasLOS(G.level, c.x, c.y, x, y)) lay(x, y, w.share, w.most); else lay(c.x, c.y, w.share, w.most); } else lay(c.x, c.y, c.f === 1 ? V.crawl.share : 1, 6);
    for (let i = 0; i < more; i++) { const a = c.dir + 1.57 + (i / more) * 6.283, x = c.x + Math.cos(a) * K.minefield.out, y = c.y + Math.sin(a) * K.minefield.out, ok = hasLOS(G.level, c.x, c.y, x, y); lay(ok ? x : c.x, ok ? y : c.y, c.f === 1 ? V.crawl.share : c.f === 2 ? w.share : 1, c.f === 2 ? w.most : 6); }
  },
  /** With drones out, each of them drops a canister and you keep your hands free. They share the damage, so more drones cover more ground rather than hit harder. */
  gas(G, c) {
    const crew = G.pets.filter((t) => t.kind === 'drone' && t.life > 0), n = crew.length || 1, d = spell(c, 6) / n, turn = Math.atan2(c.y - G.p.y, c.x - G.p.x), out = n > 1 ? GAS_SPREAD : 0;
    (crew.length ? crew : [G.p]).forEach((from, i) => {
      const a = turn + (i / n) * 6.283, x1 = c.x + Math.cos(a) * out, y1 = c.y + Math.sin(a) * out; if (from !== G.p) { from.face = Math.atan2(y1 - from.y, x1 - from.x); from.shot = 0.12; }
      lob(G, { x: from.x, y: from.y, x1, y1, z: from === G.p ? 16 : 26, color: '#9be564', land: (x, y) => { cloud(G, x, y, 2.2, d * (c.f === 2 ? V.nerveGas.share : 1), 5, 'toxin', c.f === 1 ? { gas: d } : c.f === 2 ? { slow: V.nerveGas.slow, mark: (m) => weaken(G, m, 0.7, V.nerveGas.k) } : {}); burst(G, x, y, '#9be564', Math.ceil(12 / n), { as: 'gas' }); if (!i) sfx('gas'); } });
    }); sfx('throw');
  },
  overclock(G, c) {
    if (c.f) for (const t of G.pets) { if (t.life <= 0 || t.kind === 'mine') continue; const at = { x: t.x, y: t.y }; if (c.f === 2) { t.life = Math.min(t.maxLife, t.life + t.maxLife * V.patch.heal(c.l)); t.steel = G.time + V.patch.safe; if (t.ttl) t.ttl += V.patch.more; ring(G, t.x, t.y, 0.8, '#8dffc0', 0.5, { as: 'patch' }); continue; }
      ring(G, at.x, at.y, V.overload.r, '#c9a2ff', 0.35, { thick: true, as: 'overload' }); flash(G, at.x, at.y, V.overload.r, '#c9a2ff', 0.3, 'lit'); hitProps(G, at.x, at.y, V.overload.r * 0.8, 2); for (const m of foesIn(G, at.x, at.y, V.overload.r)) if (hasLOS(G.level, at.x, at.y, m.x, m.y)) hurtMonster(G, m, el('volt', machineSd(V.overload.base, c.l) * c.S.minionMult), { src: 'pet', proc: true, stun: V.overload.stun }); }
    if (c.f === 1 && G.pets.length) { sfx('volt', 1); G.shake = Math.max(G.shake, 4); }
    G.buff('overclock', SKILLS.overclock.dur(c.l), SKILLS.overclock.buff(c.l)); for (const t of G.pets) flash(G, t.x, t.y, 1, '#ffb347', 0.25, 'overclock'); flash(G, G.p.x, G.p.y, 1.2, '#ffb347', 0.25, 'overclock'); sfx('stim'); },
};

// ---------- machines ----------

/** How the Siege Walker gets about: it follows at your heel and stands still when you do, walks up to what it is shelling, and takes its time to start, stop and turn. from and to: how far off you are when it sets out, and when it is content. reach: the same for a target. grip: how fast it picks up speed. turn: radians a second. */
const GAIT = { from: 2.3, to: 1.5, near: 0.8, reach: [3.7, 3], top: 4.4, grip: 6, turn: 4.5, run: 3.1, hunt: 7 };
/** The versions that walk: the Crusher runs in, the Howitzer never leaves you for a target, and turrets on legs keep up with you. */
const GAITS = { walker1: { ...GAIT, reach: [1.3, 1], run: 4.2, hunt: 7.5 }, walker2: { ...GAIT, hunt: 0 }, turret1: { ...GAIT, from: 2, to: 1.3, near: 0.7, hunt: 0, top: 4.8, grip: 8, turn: 8 } };
function stroll(G, t, foe, dt) {
  const { p, level: L } = G, far = dist(t, p), g = GAITS[t.kind + (t.form || '')] || GAIT; t.vx ||= 0; t.vy ||= 0;
  if (far > 13) { Object.assign(t, nearestFree(L, p.x, p.y, 0.42) || {}, { vx: 0, vy: 0, route: null }); flash(G, t.x, t.y, 0.8, '#8df0ff'); }
  const near = foe ? dist(foe, t) : 0, hunt = foe && far < g.hunt && near > (t.hunt ? g.reach[1] : g.reach[0]); t.hunt = Boolean(hunt); t.go = !hunt && far > (t.go ? g.to : g.from);
  let gx = t.x, gy = t.y, v = 0; const wet = L.traps.find((o) => RUIN[o.kind] && !o.off && !o.hush && Math.hypot(o.x - t.x, o.y - t.y) < o.r + 0.4), other = G.pets.find((q) => q !== t && (q.kind === 'walker' || (q.kind === 'turret' && !q.fixed)) && q.life > 0 && dist(q, t) < 0.35 + t.r + q.r);
  if (hunt) { gx = foe.x; gy = foe.y; v = Math.min(g.run, 1 + (near - g.reach[1]) * 2); }
  else if (t.go) { gx = p.x; gy = p.y; v = Math.min(g.top, 1.2 + (far - g.to) * 1.7); }
  else { const q = wet || (far < g.near ? p : other); if (q) { const d = Math.hypot(t.x - q.x, t.y - q.y), a = d > 0.05 ? Math.atan2(t.y - q.y, t.x - q.x) : p.face + 1.6; gx = t.x + Math.cos(a); gy = t.y + Math.sin(a); v = wet ? 2.4 : 1.3; } } // it does not stand about in a hazard, or on your feet
  if (v && !walkLine(L, t.x, t.y, gx, gy, 0.3)) { // something is in the way, so it goes round
    if (!t.route?.length || (t.routeT -= dt) <= 0) { t.route = findPath(L, t.x, t.y, gx, gy, 0.42) || findPath(L, t.x, t.y, gx, gy); t.routeT = 0.6; } while (t.route?.length && Math.hypot(t.route[0].x - t.x, t.route[0].y - t.y) < 0.3) t.route.shift(); if (t.route?.length) { gx = t.route[0].x; gy = t.route[0].y; }
  } else t.route = null;
  const m = Math.hypot(gx - t.x, gy - t.y) || 1, k = Math.min(1, dt * g.grip); t.vx += (((gx - t.x) / m) * v - t.vx) * k; t.vy += (((gy - t.y) / m) * v - t.vy) * k; const s = Math.hypot(t.vx, t.vy), moved = s > 0.04 ? moveBody(L, t, t.vx * dt, t.vy * dt) : 0; t.walk += moved * 3; seep(G, t, moved < 0.4 * dt, dt);
  const want = foe ? Math.atan2(foe.y - t.y, foe.x - t.x) : s > 0.3 ? Math.atan2(t.vy, t.vx) : t.face; t.face += Math.max(-g.turn * dt, Math.min(g.turn * dt, angleDiff(t.face, want)));
  t.stuck = v > 1 && moved < s * dt * 0.2 && far > 2.5 ? (t.stuck || 0) + dt : 0; if (t.stuck > 1.5) { Object.assign(t, nearestFree(L, p.x, p.y, 0.42) || {}, { vx: 0, vy: 0, route: null, stuck: 0 }); flash(G, t.x, t.y, 0.8, '#8df0ff'); }
}
/** ring: how far from you a drone keeps. grip: how hard it is pulled to its place there. top: tiles a second. turn: how quickly it faces something. */
const AIR = { ring: 1.2, grip: 4.2, top: 8, turn: 9 };
/** A drone hangs in its own place in a slow ring around you, like a weight on a soft spring, and goes along with you. So it never stops dead, jumps or snaps round. k: which part of the ring is its own, 0 to 1. */
function hover(G, t, k, foe, dt) {
  const { p, level: L } = G, back = () => Object.assign(t, nearestFree(L, p.x, p.y, 0.3) || {}, { vx: 0, vy: 0, stuck: 0 }); t.vx ||= 0; t.vy ||= 0; if (!(dt > 0)) return;
  if (dist(t, p) > 13) { back(); flash(G, t.x, t.y, 0.8, '#8df0ff'); }
  const mx = (p.x - (t.px ?? p.x)) / dt, my = (p.y - (t.py ?? p.y)) / dt, fast = Math.max(1, Math.hypot(mx, my) / AIR.top), e = Math.min(1, dt * 10); t.px = p.x; t.py = p.y; t.lx = (t.lx || 0) + (mx / fast - (t.lx || 0)) * e; t.ly = (t.ly || 0) + (my / fast - (t.ly || 0)) * e;
  const out = t.form === 1 && foe && dist(foe, p) < kitOf('drone', 1).sight ? foe : p, a = k * Math.PI * 2 + G.time * (out === p ? 0.25 : 0.9), r = (out === p ? AIR.ring : 1.7) + Math.sin(G.time * 0.7 + k * 9) * 0.12, dx = out.x + Math.cos(a) * r - t.x, dy = out.y + Math.sin(a) * r - t.y, g = AIR.grip; // Hunters circle their prey instead of you
  t.vx += (dx * g * g + (t.lx - t.vx) * 2 * g) * dt; t.vy += (dy * g * g + (t.ly - t.vy) * 2 * g) * dt; const over = Math.max(1, Math.hypot(t.vx, t.vy) / AIR.top); t.vx /= over; t.vy /= over;
  const s = Math.hypot(t.vx, t.vy), x = t.x, y = t.y, moved = moveBody(L, t, t.vx * dt, t.vy * dt); t.walk += moved * 3; if (moved < s * dt * 0.9) { t.vx = (t.x - x) / dt; t.vy = (t.y - y) / dt; }
  const want = foe ? Math.atan2(foe.y - t.y, foe.x - t.x) : s > 0.8 ? Math.atan2(t.vy, t.vx) : t.face; t.face += angleDiff(t.face, want) * Math.min(1, dt * AIR.turn);
  t.stuck = Math.hypot(dx, dy) > 2.5 && moved < s * dt * 0.2 ? (t.stuck || 0) + dt : 0; if (t.stuck > 1.2) back(); // caught behind a corner: it hops to you rather than getting lost
}

export function updatePets(G, dt) {
  const { p, S, level: L } = G, haste = 1 + (S.minionSpeed || 0) / 100, crew = G.pets.filter((t) => t.kind === 'drone' && t.life > 0), first = S.knack?.mark ? p.kn?.mark : null;
  G.pets.forEach((t, i) => {
    G.spot = t;
    t.t += dt; t.cd -= dt * haste; t.flash = Math.max(0, (t.flash || 0) - dt);
    if (t.ttl && t.t > t.ttl) t.life = 0;
    if (t.life <= 0) return; // nothing below may heal a wreck back to life
    if (t.kind === 'mine') {
      if (t.form === 1 && t.t > t.arm) crawl(G, t, dt);
      if ((t.t > t.arm && foesIn(G, t.x, t.y, 0.9).length) || (t.trip && G.time > t.trip)) { t.life = 0; t.done = true; if (t.form === 2) for (const q of G.pets) if (q !== t && q.kind === 'mine' && q.form === 2 && q.life > 0 && !q.trip && dist(q, t) < V.field.link) q.trip = G.time + 0.1; explode(G, t.x, t.y, 1.8, { phys: t.dmg * 0.7, heat: t.dmg * 0.3 }, { stun: MINE_STUN, as: 'mine' }); }
      return;
    }
    if (S.minionRegen) t.life = Math.min(t.maxLife, t.life + (t.maxLife * S.minionRegen * dt) / 100);
    const f = t.form || 0, d = kitOf(t.kind, f), sight = (d.sight || d.range) + 1.5, foe = L.mons.filter((m) => alive(m) && !m.hidden && !calm(m) && dist(m, t) < sight).sort((a, b) => (t.kind === 'pylon' && f === 2 ? (dist(b, t) < d.range) - (dist(a, t) < d.range) || b.life - a.life : 0) || dist(a, t) - dist(b, t) - (a === first ? 99 : 0) + (b === first ? 99 : 0)).find((m) => (t.kind === 'drone' || t.kind === 'turret' ? clearShot : hasLOS)(L, t.x, t.y, m.x, m.y));
    if (t.kind === 'walker') stroll(G, t, foe, dt); else if (foe && t.fixed) t.face = Math.atan2(foe.y - t.y, foe.x - t.x);
    if (t.kind === 'turret' && !t.fixed) stroll(G, t, foe, dt); if (t.kind === 'drone' && f === 2 && !L.arena) shootDown(G, t, dt, haste); if (t.kind === 'flamer' && f === 1 && foe) t.face += dt * 7;
    if (t.kind === 'drone') hover(G, t, crew.indexOf(t) / Math.max(1, crew.length), foe, dt);
    if (!foe || t.cd > 0) return;
    const dmg = machineSd(t.kind === 'turret' && f === 2 ? heavyBase(t.l, S) : d.base, t.l) * S.minionMult * S.boost(t.kind), dst = dist(foe, t);
    if (dst > d.range + (f && t.kind === 'walker' ? foe.r : 0)) return;
    t.cd = 1 / d.rate; t.shot = 0.08; G.noise(MACHINE_NOISE[t.kind], t);
    if (t.kind === 'turret' && f === 2) { const to = Math.atan2(foe.y - t.y, foe.x - t.x), x = t.x + Math.cos(to) * 0.6, y = t.y + Math.sin(to) * 0.6; t.shot = 0.14; shoot(G, { x, y, dir: to, speed: 24, range: d.range + 2, r: 0.24, team: 'p', src: 'pet', pierce: d.pierce, heft: 2, dmg: () => el('phys', dmg), color: '#ffe2a0', z: 20, onHit: (u, v, m) => { if (m) shove(G, m, { stun: d.stun, knock: { x: Math.cos(to), y: Math.sin(to), d: d.back } }); } }); flash(G, x, y, 1.5, '#ffd070', 0.1, 'cannon'); burst(G, x, y, '#ffcf7a', 7, { dir: to, spread: 0.5, speed: 6, life: 0.2, glow: true, up: 10, z: 20 }); sfx('shot_rifle', 1, 0.7, t); }
    else if (t.kind === 'walker' && f === 1) { ring(G, t.x, t.y, d.r, '#ffcf8a', 0.3, { thick: true, as: 'stamp' }); smoke(G, t.x, t.y, 3, '#6b6154'); t.shot = 0.14; G.shake = Math.max(G.shake, 2); sfx('slam', 0.4, 1, t); for (const m of foesIn(G, t.x, t.y, d.r)) { const a = Math.atan2(m.y - t.y, m.x - t.x); hurtMonster(G, m, el('phys', dmg), { src: 'pet', stun: d.stun, knock: { x: Math.cos(a), y: Math.sin(a), d: 0.2 } }); } hitProps(G, t.x, t.y, d.r * 0.7, 1); for (let i = 1; i <= gift(G, 'salvo'); i++) G.after(0.22 * i, () => { if (t.life <= 0) return; G.spot = t; ring(G, t.x, t.y, d.r, '#ffcf8a', 0.25, { thick: true, as: 'stamp' }); t.shot = 0.14; sfx('slam', 0.3, 1, t); for (const m of foesIn(G, t.x, t.y, d.r)) hurtMonster(G, m, el('phys', dmg * K.salvo.share), { src: 'pet' }); }); }
    else if (t.kind === 'flamer' && f === 1) { for (const m of foesIn(G, t.x, t.y, d.range)) if (hasLOS(L, t.x, t.y, m.x, m.y)) hurtMonster(G, m, el('heat', dmg), { src: 'pet', dot: true }); ignite(G, t.x, t.y, d.range * 0.6); singe(G, t, t.x, t.y, d.range * 0.6); for (const a of [0, 2.09, 4.19]) burst(G, t.x + Math.cos(t.face + a) * 0.3, t.y + Math.sin(t.face + a) * 0.3, rng.pick(['#ff8a3c', '#ffd060', '#ff5a2c']), 2, { dir: t.face + a, spread: 0.5, speed: 6.2, life: 0.45, g: 20, up: 14, size: 4.5, glow: true, z: 12 }); if (rng.chance(0.2)) sfx('flame'); }
    else if (t.kind === 'flamer' && f === 2) { lob(G, { x: t.x, y: t.y, x1: foe.x, y1: foe.y, color: '#ff8a3c', z: 16, land: (x, y) => { cloud(G, x, y, d.r, dmg, d.t, 'heat', { by: 'pet' }); flash(G, x, y, 1.4, '#ff8a3c', 0.25, 'ignite'); ignite(G, x, y, d.r); } }); sfx('flame'); }
    else if (t.kind === 'pylon' && f === 2) { const c = V.capacitor; beam(G, t.x, t.y, foe.x, foe.y, '#e6d4ff', 0.3, { z: 40, w: 5, as: 'bolt' }); flash(G, foe.x, foe.y, 1.9, '#c9a2ff', 0.3, 'lit'); hurtMonster(G, foe, el('volt', dmg), { src: 'pet', stun: c.stun, slow: PYLON_SLOW }); for (const m of foesIn(G, foe.x, foe.y, c.r)) if (m !== foe) hurtMonster(G, m, el('volt', dmg * c.share), { src: 'pet', proc: true, conducted: true }); hitProps(G, foe.x, foe.y, c.r * 0.6); sfx('volt', 1, 0.8, t); }
    else if (t.kind === 'drone' || t.kind === 'turret') { const to = Math.atan2(foe.y - t.y, foe.x - t.x); shoot(G, { x: t.x + Math.cos(to) * 0.3, y: t.y + Math.sin(to) * 0.3, dir: to + rng.range(-0.04, 0.04), speed: 17, range: d.range + 2, team: 'p', src: 'pet', heft: 0.3, dmg: () => el('phys', dmg), color: '#9dffe0', z: t.fly ? 26 : 14 }); sfx('shot_drone'); }
    else if (t.kind === 'walker') { lob(G, { x: t.x, y: t.y, x1: foe.x, y1: foe.y, color: '#d8a24a', z: 26, land: (x, y) => explode(G, x, y, d.r || 1.6, { heat: dmg }, { src: 'pet', as: 'shell' }) }); sfx('throw'); for (let i = 1, n = gift(G, 'salvo'); i <= n; i++) G.after(0.14 * i, () => { if (t.life <= 0) return; const a = t.face + i * 2.4; G.spot = t; lob(G, { x: t.x, y: t.y, x1: foe.x + Math.cos(a) * K.salvo.out, y1: foe.y + Math.sin(a) * K.salvo.out, color: '#d8a24a', z: 26, land: (x, y) => explode(G, x, y, d.r || 1.6, { heat: dmg * K.salvo.share }, { src: 'pet', as: 'shell' }) }); }); }
    else if (t.kind === 'flamer') { for (const m of foesIn(G, t.x, t.y, d.range)) if (Math.abs(angleDiff(t.face, Math.atan2(m.y - t.y, m.x - t.x))) < 0.6) hurtMonster(G, m, el('heat', dmg), { src: 'pet', dot: true }); ignite(G, t.x + Math.cos(t.face) * 1.5, t.y + Math.sin(t.face) * 1.5, 0.8); singe(G, t, t.x + Math.cos(t.face) * 1.5, t.y + Math.sin(t.face) * 1.5, 0.8); burst(G, t.x + Math.cos(t.face) * 0.3, t.y + Math.sin(t.face) * 0.3, rng.pick(['#ff8a3c', '#ffd060', '#ff5a2c']), 4, { dir: t.face, spread: 0.7, speed: 6.5, life: 0.45, g: 20, up: 14, size: 4.5, glow: true, z: 12 }); if (rng.chance(0.2)) sfx('flame'); }
    else if (t.kind === 'pylon') { const hit = foesIn(G, t.x, t.y, d.range).filter((m) => !calm(m) && hasLOS(L, t.x, t.y, m.x, m.y)).slice(0, d.most || 4); for (const m of hit) { beam(G, t.x, t.y, m.x, m.y, '#cbb0ff', 0.2, { z: 40, as: 'spike' }); hurtMonster(G, m, el('volt', dmg), { src: 'pet', slow: PYLON_SLOW }); } sfx('volt', 0.4); }
  });
  for (const t of G.pets) if (t.life <= 0 && !t.done) { t.done = true; burst(G, t.x, t.y, '#ffc46b', 12, { glow: true }); smoke(G, t.x, t.y, 3); sfx('petdie'); onWreck(G, t); if (!(t.ttl && t.t > t.ttl)) wrecked(G, t); }
  G.pets = G.pets.filter((t) => t.life > 0); fence(G, dt);
  tickForms(G, dt, (kind, l) => { const c = { l, S, x: p.x + Math.cos(p.face + 2) * 0.9, y: p.y + Math.sin(p.face + 2) * 0.9, f: S.form(kind) }; EFFECT[kind](G, c); const t = G.pets.at(-1); t.life = t.maxLife * V.rebuild.life; });
}

/** Railshot off the walls: marches along in small steps and turns back at each wall. Every leg can hit everything on it once. */
function bank(G, c, k) {
  const { p, level: L } = G, one = c.S.weapon.pellets > 1 ? 2.2 : 1; let x = p.x + Math.cos(c.dir) * 0.3, y = p.y + Math.sin(c.dir) * 0.3, vx = Math.cos(c.dir) * 0.1, vy = Math.sin(c.dir) * 0.1, left = 13; if (isRock(L, x, y)) { x = p.x; y = p.y; }
  for (let leg = 0; leg <= V.bank.turns && left > 0.5; leg++) {
    const x0 = x, y0 = y, hit = new Set(), share = leg ? V.bank.share : 1; let i = 0;
    for (; left > 0; left -= 0.1, i++) {
      const nx = x + vx, ny = y + vy; if (isRock(L, nx, ny)) { const a = isRock(L, nx, y), b = isRock(L, x, ny); if (a || !b) vx = -vx; if (b || !a) vy = -vy; G.scar(x, y, 3); burst(G, x, y, '#a8d8ff', 8, { glow: true, speed: 4 }); break; }
      x = nx; y = ny; for (const m of L.mons) if (alive(m) && !m.hidden && !hit.has(m) && Math.hypot(m.x - x, m.y - y) < m.r + 0.3) { hurtMonster(G, m, weaponHit(c.S, k * one * share * through(G, hit.size)), { src: 'player', weapon: true, stun: 0.25 }); hit.add(m); } if (i % 6 === 0) hitProps(G, x, y, 0.2);
    }
    beam(G, x0, y0, x, y, '#a8d8ff', 0.3 + leg * 0.05, { jag: 0, w: 5 - leg, as: 'rail' }); left = Math.max(left, leg < V.bank.turns ? 7 : 0);
  }
  G.shake = Math.max(G.shake, 5); sfx('rail');
}
