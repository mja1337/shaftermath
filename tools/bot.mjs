// Plays the game without a screen to measure balance: node tools/bot.mjs [runs] [startTier] [tiers] [class] [jobs,star]
// jobs: takes a contract every shift. star: has an Employee of the Month waiting in every shift, or star:loader for one kind. folk: breaks out whoever is knocking
// class: marine, psion, engineer, miner (a Hewer with the skills for single fights), or brawler (a Marine who fights hand to hand), sapper (an Engineer who lays mines) rocker (a Hewer with the skills for crowds) or bracer (a Hewer who stands and answers)
// v0, v1, v2: never chooses a version of a skill, or always the first or the second. Otherwise it picks at random, so that a batch covers both
// over: once the tiers are done, goes into Overtime three times, each time until it dies
import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { promisify } from 'node:util';
import { Game } from '../src/game/world.js';
import { createHero, learnSkill, equipFromGrid, slotFor, computeStats, skillLock, swapSets, pickForm } from '../src/game/hero.js';
import { SKILLS, classSkills, droneCount, turretCount, sd } from '../src/data/classes.js';
import { V, picksOf } from '../src/data/forms.js';
import { hasLOS, clearShot, isFree, findPath, nearestFree } from '../src/game/path.js';
import { alive } from '../src/game/combat.js';
import { sellPrice } from '../src/game/items.js';
import { removeItem, sortGrid } from '../src/game/grid.js';
import { angleDiff, dist } from '../src/core/util.js';
import { BRING, RHYTHM, SCATTER, SHOULDER } from '../src/data/hewer.js';
import { hire } from '../src/game/star.js';
import { MONSTERS, floorLevel } from '../src/data/monsters.js';
import { canHold } from '../src/data/star.js';
import { FIRST, FLOORS, nth } from '../src/data/depth.js';
import { wetAt } from '../src/game/water.js';
import { beneath, standing } from '../src/game/seam.js';
import { armoured, beatsOf, canDig, isLoose, light } from '../src/game/hewer.js';
import { grated } from '../src/game/kettle.js';
import { makeMonster, under } from '../src/game/monsters.js';

// skills: one point in each, in this order. main: where the rest go, and in what proportion. bar: the five on the action bar, since more than five can be learned
export const PLAN = {
  marine: { skills: ['burst', 'stims', 'grenade', 'plating', 'rally', 'rail'], main: { burst: 1, plating: 1, rail: 1 }, attr: ['reflex', 'vitality', 'reflex', 'vitality', 'might'], types: ['pistol', 'rifle', 'shotgun'], bar: ['burst', 'grenade', 'rail', 'stims', 'rally'] },
  brawler: { cls: 'marine', skills: ['strike', 'stims', 'charge', 'plating', 'slam', 'rally'], main: { strike: 1, plating: 1, slam: 1 }, attr: ['might', 'vitality', 'might', 'vitality', 'reflex'], types: ['blade', 'hammer'], bar: ['strike', 'charge', 'slam', 'stims', 'rally'] },
  psion: { skills: ['ember', 'shard', 'immolate', 'nova', 'barrier', 'flare', 'spark'], main: { ember: 1, barrier: 1, flare: 1, immolate: 1 }, attr: ['focus', 'vitality', 'focus', 'vitality', 'might'], types: ['focus'], bar: ['ember', 'immolate', 'nova', 'barrier', 'flare'] },
  engineer: { skills: ['drone', 'turret', 'mine', 'repair', 'flamer', 'gas', 'walker', 'pylon', 'overclock'], main: { drone: 1, turret: 1, walker: 1, repair: 1 }, attr: ['focus', 'vitality', 'focus', 'vitality', 'might'], types: ['tool'], bar: ['drone', 'turret', 'walker', 'pylon', 'overclock'] },
  miner: { skills: ['twincut', 'secondwind', 'hookline', 'brace', 'scatter', 'breakthrough'], main: { twincut: 1, secondwind: 1, breakthrough: 1 }, attr: ['might', 'vitality', 'might', 'vitality', 'reflex'], types: ['pick'], bar: ['twincut', 'hookline', 'breakthrough', 'brace', 'scatter'] },
  rocker: { cls: 'miner', skills: ['twincut', 'secondwind', 'scatter', 'hookline', 'shoulder', 'brace', 'bringdown', 'doubleshift'], main: { bringdown: 1, secondwind: 1, scatter: 1, twincut: 1 }, attr: ['might', 'vitality', 'might', 'vitality', 'reflex'], types: ['pick'], bar: ['twincut', 'scatter', 'shoulder', 'bringdown', 'brace'] },
  bracer: { cls: 'miner', skills: ['twincut', 'secondwind', 'brace', 'hookline', 'doubleshift', 'scatter'], main: { brace: 1, secondwind: 1, twincut: 1, doubleshift: 0.4 }, attr: ['might', 'vitality', 'might', 'vitality', 'reflex'], types: ['pick'], bar: ['twincut', 'brace', 'hookline', 'doubleshift', 'scatter'] },
  sapper: { cls: 'engineer', skills: ['mine', 'turret', 'gas', 'drone', 'flamer', 'pylon', 'repair', 'walker'], main: { mine: 2, gas: 2, turret: 1 }, attr: ['focus', 'vitality', 'focus', 'vitality', 'might'], types: ['tool'], bar: ['mine', 'gas', 'turret', 'pylon', 'walker'] },
};
const planOf = (h) => PLAN[h.style || h.cls];
const power = (h) => { const S = computeStats(h); return S.dps * 2.2 * (planOf(h).types.includes(S.weapon.type) ? 1 : 0.1) * (S.spellMult + S.minionMult) + S.maxLife * 1.4 + S.armour * 0.8 + (S.res.heat + S.res.toxin + S.res.volt + S.res.cryo) * 0.25 + S.maxEnergy * 0.6; };

export function manage(G) {
  const h = G.hero, plan = planOf(h);
  while (h.attrPoints) { const k = plan.attr[(h.attrPoints + h.level) % 5]; h.attrs[k]++; h.attrPoints--; }
  for (let i = 0; i < 30 && h.skillPoints; i++) { const id = plan.skills.find((s) => !h.skills[s] && !skillLock(h, s)) || Object.keys(plan.main).filter((s) => !skillLock(h, s)).sort((a, b) => (h.skills[a] || 0) / plan.main[a] - (h.skills[b] || 0) / plan.main[b])[0] || classSkills(h.cls).map((s) => s.id).find((s) => !skillLock(h, s)); if (!id || !learnSkill(h, id)) break; }
  if (h.versions !== 0) for (const id of picksOf(h)) { const f = typeof h.versions === 'object' ? h.versions[id] : h.versions || 1 + Math.floor(Math.random() * 2); if (f) pickForm(h, id, f); }
  h.slots = ['attack', ...plan.bar.filter((id) => h.skills[id]), null, null, null, null, null].slice(0, 6);
  G.refresh();
  for (const e of [...h.inv.items]) {
    const it = e.it; it.known = true; if (it.chip || !h.inv.items.includes(e)) continue;
    const type = it.base.replace(/\d/, ''), before = JSON.stringify([h.equip, h.inv]), p0 = power(h);
    if (slotFor(h, it) === 'weapon' && !plan.types.includes(type)) continue;
    if (h.cls === 'miner' && it.base.startsWith('shield')) continue; // a pick in each hand
    let best = p0, keep = before; for (const slot of h.cls === 'miner' && type === 'pick' && h.equip.offhand ? ['weapon', 'offhand'] : [undefined]) { [h.equip, h.inv] = JSON.parse(before); const mine = h.inv.items.find((e) => e.it.uid === it.uid); if (!mine || !equipFromGrid(h, G.S, h.inv, mine.it, slot).ok) continue; G.refresh(); if (power(h) > best) { best = power(h); keep = JSON.stringify([h.equip, h.inv]); } }
    [h.equip, h.inv] = JSON.parse(keep);
    G.refresh();
  }
  // Spare chips go too. A bag full of them once left the bot waiting for ever beside loot it could not carry.
  let chips = 0; for (const e of [...h.inv.items]) if (!e.it.chip || ++chips > 10) { h.credits += sellPrice(e.it); removeItem(h.inv, e.it); }
  sortGrid(h.inv); G.refresh();
}

export function restock(G) { const h = G.hero, p = 18 * (1 + (h.level - 1) * 0.09); while (h.stims < G.S.stimCap && h.credits > p) { h.stims++; h.credits -= p; } while (h.cells < G.S.stimCap && h.credits > p) { h.cells++; h.credits -= p; } }

/** What a sensible player would press now, or null when the floor is clear. st remembers the route between calls. follow: a teammate to stay near. */
export function think(G, st, dt, follow = null) { const ctl = steer(G, st, dt, follow); if (ctl && !ctl.move && G.level.motion?.k === 'still' && G.level.motion.t > 0) { st.pace = (st.pace || 0) + dt; const a = st.pace * 2.4; if (isFree(G.level, G.p.x + Math.cos(a) * 0.4, G.p.y + Math.sin(a) * 0.4, 0.3)) ctl.move = { x: Math.cos(a), y: Math.sin(a) }; } return ctl; } // looks busy when the Board says so
function steer(G, st, dt, follow) {
  // The whistle: after a moment to notice, get onto solid floor by the shortest way, and stay on it until the steam is over
  { const L = G.level, p = G.p; st.hot = L.whistle > 0 || L.steam > 0 ? (st.hot || 0) + dt : 0; if (st.hot > 0.5) { const idle = { move: null, held: [false, false, false, false, false, false], aim: { x: p.x, y: p.y, target: null } }; st.path = null;
    if (!grated(L, p.x, p.y)) { st.dry = null; const ctl = decide(G, st, dt, follow) || idle; if (ctl.move && grated(L, p.x + ctl.move.x * 0.6, p.y + ctl.move.y * 0.6)) ctl.move = null; st.path = null; return ctl; }
    if (!st.dry) { let best = null, n = 1e9; for (let y = (p.y | 0) - 9; y <= (p.y | 0) + 9; y++) for (let x = (p.x | 0) - 9; x <= (p.x | 0) + 9; x++) if (x > 0 && y > 0 && x < L.w && y < L.h && Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) < Math.min(n, 9) && isFree(L, x + 0.5, y + 0.5, 0.3) && !grated(L, x, y)) { const w = findPath(L, p.x, p.y, x + 0.5, y + 0.5); if (w?.length) { let d = 0, a = p; for (const q of w) { d += dist(a, q); a = q; } if (d < n) { n = d; best = w; } } } st.dry = best || []; }
    while (st.dry.length > 1 && dist(st.dry[0], p) < 0.25) st.dry.shift(); const q = st.dry[0]; if (q) { const a = Math.atan2(q.y - p.y, q.x - p.x); idle.move = { x: Math.cos(a), y: Math.sin(a) }; } if (p.life < G.S.maxLife * 0.45) G.useStim('stim'); return idle; } st.dry = null; }
  // The roof is about to come down, or there is dynamite at its feet: after a moment to notice, walk out of it by the shortest way
  st.creak = danger(G.level, G.p, 0.35) && !(G.S.knack?.ownrisk && G.level.falls.some((f) => G.p.pulled?.some((q) => Math.hypot(q.x - f.x, q.y - f.y) < 0.3))) ? (st.creak || 0) + dt : 0; if (st.creak >= 0.35) { st.out ||= wayOut(G); if (st.out) { const ctl = decide(G, st, dt, follow) || { held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } }; while (st.out.length > 1 && dist(st.out[0], G.p) < 0.25) st.out.shift(); const a = Math.atan2(st.out[0].y - G.p.y, st.out[0].x - G.p.x); ctl.move = { x: Math.cos(a), y: Math.sin(a) }; st.path = null; return ctl; } } else st.out = null;
  // The water is about to go live: after a moment to notice, get out of it, and then stay out until it has gone off
  const L = G.level, p = G.p, live = L.mons.some((m) => m.state === 'surge' && alive(m) && dist(m, p) < 16); st.alarm = live ? (st.alarm || 0) + dt : 0; if (st.alarm < 0.45) { st.shore = null; return decide(G, st, dt, follow); }
  if (!wetAt(L, p.x, p.y)) { const ctl = decide(G, st, dt, follow); if (ctl) ctl.move = null; st.path = null; return ctl; }
  if (!st.shore) { let best = null, d = 1e9; for (let y = (p.y | 0) - 9; y <= (p.y | 0) + 9; y++) for (let x = (p.x | 0) - 9; x <= (p.x | 0) + 9; x++) if (x > 0 && y > 0 && x < L.w && y < L.h && L.tiles[y * L.w + x] && !wetAt(L, x, y) && Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) < d && isFree(L, x + 0.5, y + 0.5, 0.3)) { d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y); best = { x: x + 0.5, y: y + 0.5 }; } st.shore = (best && findPath(L, p.x, p.y, best.x, best.y)) || []; }
  while (st.shore.length && dist(st.shore[0], p) < 0.25) st.shore.shift(); const q = st.shore[0]; st.path = null; const a = q ? Math.atan2(q.y - p.y, q.x - p.x) : 0; return { move: q ? { x: Math.cos(a), y: Math.sin(a) } : null, held: [false, false, false, false, false, false], aim: { x: p.x, y: p.y, target: null } };
}
function decide(G, st, dt, follow) {
  const L = G.level, p = G.p, h = G.hero, ctl = { move: null, held: [false, false, false, false, false, false], aim: { x: p.x, y: p.y, target: null } }, live = L.mons.filter((m) => alive(m) && (!m.vault || m.state !== 'sleep') && !st.shun?.has(m)), up = live.filter((m) => !under(m)), job = L.task && !L.task.done ? L.task : null, call = st.folk && !live.length && !job ? cry(L) : null; if (!live.length && !job && !call) return null;
  if (st.from) { st.stuck += Math.hypot(p.x - st.from.x, p.y - st.from.y) < 0.02 ? 0.2 : 0; st.from = null; }
  if (p.life < G.S.maxLife * 0.45) G.useStim('stim');
  if (p.energy < 9) G.useStim('cell');
  // A fight that goes nowhere for 40 seconds is left for a while when there is a job to do, as a player would
  if (st.live !== live.length) { st.live = live.length; st.dull = 0; } else st.dull = (st.dull || 0) + dt;
  const leave = job && st.dull > 40 && st.dull % 40 < 25;
  if (L.quota && st.dull > 40) { st.dull = 0; const m = live.filter((o) => o.state !== 'sleep').sort((a, b) => dist(a, p) - dist(b, p))[0]; if (m) (st.shun ||= new Set()).add(m); } // in Overtime it only needs most of them
  if (p.act?.set && !(p.life < G.S.maxLife * 0.3) && !live.some((m) => m.state !== 'sleep' && dist(m, p) < 1.3)) { st.path = null; return ctl; } // hands full
  let foe = !leave && up.filter((m) => m.state !== 'sleep' && dist(m, p) < 9 && hasLOS(L, p.x, p.y, m.x, m.y)).sort((a, b) => dist(a, p) - dist(b, p))[0];
  if (foe && h.cls === 'miner' && beatsOf(p) >= 10) foe = up.find((m) => armoured(m) && !isLoose(G, m) && m.state !== 'sleep' && dist(m, p) < m.r + p.r + 1.2) || foe; // all ten beats are for whoever hides behind armour
  const blocked = foe && G.S.weapon.ranged && !clearShot(L, p.x, p.y, foe.x, foe.y); // cover in the way: step round it
  if (blocked && foe.def.speed && dist(foe, p) < 5 && !follow?.dead) { // sidestep to where the shot is clear, and never closer to it. Something that cannot move has to be walked up to
    st.side = (st.sideT = (st.sideT || 0) - dt) > 0 ? st.side : (st.sideT = 0.7, sidestep(L, p, foe)); if (st.side) { st.path = null; ctl.move = { x: Math.cos(st.side.a), y: Math.sin(st.side.a) }; return ctl; }
  }
  if (foe && !blocked && !(follow?.dead && dist(foe, p) > 3.5)) {
    st.path = null; ctl.aim = { x: foe.x, y: foe.y, target: foe };
    const use = p.act?.charge && !p.act.fired && p.act.k < 1 ? p.act.slot : pick(G, foe, live, ctl); // holds on until it is as strong as it gets
    // Backs off like a cautious player when something gets close
    if (G.S.weapon.melee && st.kite <= 0 && p.life > G.S.maxLife * 0.3) ctl.held[Math.max(0, use)] = true; // hand to hand it stands its ground, unless it is badly hurt
    else if (st.kite > 0 || (dist(foe, p) < 2.2 && !p.act && Math.random() < 0.05 && foe.def.speed < 3)) { st.kite = st.kite > 0 ? st.kite - dt : 0.5; const a = Math.atan2(p.y - foe.y, p.x - foe.x); ctl.move = { x: Math.cos(a), y: Math.sin(a) }; } else {
      ctl.held[use >= 0 ? use : 0] = true;
      if (G.S.weapon.ranged && dist(foe, p) < 4) { const a = Math.atan2(p.y - foe.y, p.x - foe.x); ctl.move = { x: Math.cos(a), y: Math.sin(a) }; } // gives ground while shooting, as a player can
    }
    return ctl;
  }
  if (h.cls === 'engineer' && !live.some((m) => m.state !== 'sleep' && dist(m, p) < 8)) { const k = missing(G); if (k > 0) { st.path = null; ctl.held[k] = true; return ctl; } } // puts back what it lost, while it is quiet
  if (call && (call.lost ? dist(call, p) < 1.6 : dist(call.front, p) < 0.8)) { st.path = null; if (call.lost) G.interact(call); else { ctl.aim = { x: call.x, y: call.y, target: null }; ctl.held[0] = true; } return ctl; } // breaking somebody out
  if (h.cls === 'miner' && !p.act && !follow?.dead) { const q = L.piles.find((o) => standing(o) && dist(o, p) < 1.5 && !o.by && canDig(G, o)); if (q) { ctl.held[0] = true; ctl.aim = { x: q.x, y: q.y, target: null }; st.path = null; return ctl; } } // breaks the stones beside it, once it is quiet
  if (follow?.dead && dist(follow, p) < 1.1) return ctl; // helping them up
  if (st.gate && (st.gate.o.type !== 'shutter' || st.gate.o.open)) { st.gate = null; st.path = null; }
  if (st.gate && dist(st.gate.front, p) < 0.6) { st.path = null; ctl.aim = { x: st.gate.o.x, y: st.gate.o.y, target: null }; ctl.held[0] = true; return ctl; }
  const loot = L.items.find((g) => dist(g, p) < 2 && g.t > 0.5 && g.kind === 'item'); if (loot && !G.pickUp(loot)) (st.manage || manage)(G);
  const goal = L.items.filter((g) => g.kind === 'item' && dist(g, p) < 14).sort((a, b) => dist(a, p) - dist(b, p))[0] || L.objs.filter((o) => o.type === 'chest' && !o.open && !o.rich).sort((a, b) => dist(a, p) - dist(b, p))[0];
  if (goal?.type === 'chest' && dist(goal, p) < 1.8) G.interact(goal);
  const holy = L.objs.find((o) => o.type === 'shrine' && !o.open && dist(o, p) < 9); if (holy && dist(holy, p) < 1.9) G.interact(holy);
  const valve = L.psi > 72 && L.objs.filter((o) => o.type === 'relief' && !(o.cool > 0) && dist(o, p) < 13).sort((a, b) => dist(a, p) - dist(b, p))[0]; if (valve && dist(valve, p) < 1.7) { G.interact(valve); st.path = null; } // lets some steam out before it is let out for it
  // A contract's job is done when the bot comes across it, or once the floor is clear. While it is going, it stays with it
  const work = job && !follow?.dead && (job.on || leave || !live.length || dist(job.at, p) < 14) ? job.at : null;
  if (work && !job.on && work.type !== 'haul' && dist(work, p) < 1.9) G.interact(work);
  if (work && dist(work, p) < (work.type === 'haul' ? 1.7 : job.on ? 3 : 1.6)) { st.path = null; return ctl; }
  const to = st.gate ? st.gate.front : follow?.dead || (follow && dist(follow, p) > 5) ? follow : work ? work : holy && !holy.open ? holy : goal && dist(goal, p) < 14 ? goal : valve && !(valve.cool > 0) ? valve : follow && dist(follow, p) > 2.5 ? follow : live.sort((a, b) => dist(a, p) - dist(b, p))[0] || (call.lost ? call : call.front);
  if (follow && to === follow && (st.again = (st.again || 0) - dt) <= 0) { st.again = 0.5; st.path = null; }
  if (job?.on && work === to && work.type === 'haul' && (st.again = (st.again || 0) - dt) <= 0) { st.again = 0.5; st.path = null; }
  if (!st.path?.length || st.stuck > 1) { const n = nearestFree(L, to.x, to.y, 0.3); st.path = n && findPath(L, p.x, p.y, n.x, n.y); st.stuck = 0; if (!st.path) { if (L.piles.some(standing)) return ctl; if ((st.gate = shutIn(L, p, to))) return ctl; // stones in the way slump by themselves
      if (to.def && G.auth) { if (G.party) G.leave(to); else to.life = 0; } else L.items = L.items.filter((g) => g !== to); return ctl; } }
  while (st.path.length && dist(st.path[0], p) < 0.25) st.path.shift();
  if (st.path.length) { const a = Math.atan2(st.path[0].y - p.y, st.path[0].x - p.x); ctl.move = { x: Math.cos(a), y: Math.sin(a) }; st.from = { x: p.x, y: p.y }; }
  return ctl;
}
/** Whether the roof is coming down here, or a Shotfirer's dynamite is about to go off. */
const danger = (L, q, pad) => L.falls.some((f) => beneath(L, f, q, pad)) || (L.zone > 2 && L.areas.some((a) => a.marker && a.team === 'm' && Math.hypot(a.x - q.x, a.y - q.y) < a.r + pad));
/** The way to the nearest spot that is safe from both. */
function wayOut(G) {
  const L = G.level, p = G.p; let best = null, d = 1e9; for (let y = (p.y | 0) - 5; y <= (p.y | 0) + 5; y++) for (let x = (p.x | 0) - 5; x <= (p.x | 0) + 5; x++) { const q = { x: x + 0.5, y: y + 0.5 }, far = dist(q, p); if (far < d && isFree(L, q.x, q.y, 0.3) && !danger(L, q, 0.4)) { const way = findPath(L, p.x, p.y, q.x, q.y); if (way?.length) { d = far; best = way; } } }
  return best;
}
/** The shutter to break when one has come down between the bot and where it is going, and the floor in front of it. */
function shutIn(L, p, to) {
  for (const o of L.objs.filter((q) => q.type === 'shutter' && !q.open).sort((a, b) => dist(a, p) + dist(a, to) - dist(b, p) - dist(b, to))) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const front = { x: o.x + x, y: o.y + y }; if (isFree(L, front.x, front.y, 0.3) && findPath(L, p.x, p.y, front.x, front.y)) return { o, front }; }
  return null;
}
/** The wall somebody is knocking on, or the person once it is down. front: the open floor before it. */
export function cry(L) {
  const o = L.objs.find((q) => q.lost); if (!o) return null; const c = L.objs.filter((q) => q.knock && q.type === 'crack').sort((a, b) => dist(a, o) - dist(b, o))[0]; if (!c) return o;
  c.front ||= [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => ({ x: c.x + x, y: c.y + y })).find((q) => L.tiles[(q.y | 0) * L.w + (q.x | 0)] && findPath(L, L.start.x, L.start.y, q.x, q.y)); return c;
}
/** The direction whose next step or two has the clearest shot, keeping away from the monster. */
function sidestep(L, p, foe) {
  let best = null, top = -1e9; const d0 = dist(foe, p);
  for (let i = 0; i < 12; i++) { const a = i * 0.5236; for (const r of [0.7, 1.4]) { const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r; if (!isFree(L, x, y, 0.3) || !isFree(L, p.x + Math.cos(a) * 0.4, p.y + Math.sin(a) * 0.4, 0.3)) break; const d = Math.hypot(foe.x - x, foe.y - y), v = (clearShot(L, x, y, foe.x, foe.y) ? 3 : 0) + Math.min(d, 5) - r * 0.4 - (d < d0 - 0.2 ? 2 : 0); if (v > top) { top = v; best = { a }; } } }
  return best;
}
export const newMind = () => ({ path: null, stuck: 0, kite: 0, from: null });

export function playFloor(G, floor, log) {
  G.enter(floor); const dt = 1 / 30, L = G.level, p = G.p, h = G.hero, t0 = G.time, d0 = h.deaths, n0 = L.mons.length; let st = { ...newMind(), folk: log.folk }, boss = 0, job = 0; const star = L.mons.find((m) => m.star), duel = star && { key: star.key, mods: star.mods.join(' '), secs: 0, kills: 0 };
  while (G.time - t0 < 600) {
    if (nth(floor) && (p.dead || !L.quota)) break; // on to the next one as soon as the way down is open
    if (p.dead) { if (duel && G.lastKiller === star.name) duel.kills++; log.killers[G.lastKiller] = (log.killers[G.lastKiller] || 0) + 1; const body = h.run.corpses.pop(); if (body) h.equip = { ...h.equip, ...body.items }; h.run.corpses = []; p.dead = false; G.refresh(); restock(G); p.life = G.S.maxLife; p.energy = G.S.maxEnergy; G.level = L; p.x = L.start.x; p.y = L.start.y; p.safe = 1.2; st = { ...newMind(), folk: log.folk }; if (h.deaths - d0 > 12) break; }
    if (L.mons.some((m) => alive(m) && m.def.boss && m.state !== 'sleep')) boss += dt; if (L.task?.on && !L.task.done) job += dt; if (duel && alive(star) && star.life < star.maxLife) duel.secs += dt;
    const ctl = think(G, st, dt); if (!ctl) break; G.update(dt, ctl);
  }
  log.floors.push({ star: duel && { ...duel, secs: Math.round(duel.secs), done: !alive(star) }, boss: Math.round(boss), job: Math.round(job), task: L.task ? { id: L.task.id, done: L.task.done, quiet: L.task.quiet } : null, rules: h.run.rules, floor, tier: h.run.tier, mins: +((G.time - t0) / 60).toFixed(1), n: n0, deaths: h.deaths - d0, lvl: h.level, life: G.S.maxLife, dps: G.S.dps, left: L.mons.length, lost: Boolean(cry(L)), folk: h.folk.length, stims: h.stims, cr: Math.round(h.credits) });
  manage(G); restock(G);
}
/** The bar slot of a machine there is room for and energy to build, or -1. */
function missing(G) {
  const more = G.S.knack?.crew || 0, n = (k) => G.pets.filter((t) => t.kind === k && t.life > 0).length; for (const [k, most] of [['walker', 1], ['drone', droneCount(G.S.skill('drone'))]]) { const l = G.S.skill(k), s = G.hero.slots.indexOf(k); if (l && s > 0 && n(k) < most + more && G.p.energy >= SKILLS[k].cost(l)) return s; } return -1;
}
function pick(G, foe, live, ctl = {}) { // it may aim somewhere else than at the nearest one
  const h = G.hero, near = live.filter((m) => m.state !== 'sleep' && dist(m, foe) < 2.2).length, ok = (id) => { const s = G.S.sk(id), l = G.S.skill(id); return l && !(G.p.cds[id] > 0) && G.p.energy >= s.cost(l) && h.slots.includes(id) ? h.slots.indexOf(id) : -1; };
  const count = (k) => G.pets.filter((t) => t.kind === k && dist(t, G.p) < 10).length, /* one left three rooms back is no use */ buff = (id) => G.p.buffs.some((b) => b.id === id), tries = [], ver = (id, a, b) => [1, a, b][G.S.form(id)]; // what a version does to the damage, roughly
  if (h.cls === 'marine') { // whatever does the most damage a second right now, going by what the tooltips say
    if (!buff('stims') && near > 2) tries.push('stims'); if (!buff('rally') && !G.p.stand) tries.push('rally');
    const S = G.S, w = S.weapon, hit = S.dps / w.speed, l = (id) => S.skill(id), a = Math.atan2(foe.y - G.p.y, foe.x - G.p.x), awake = live.filter((m) => m.state !== 'sleep'), worth = [];
    const lane = awake.filter((m) => { const dx = m.x - G.p.x, dy = m.y - G.p.y, d = dx * Math.cos(a) + dy * Math.sin(a); return d > 0 && d < 11 && Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) < m.r + 0.3; }).length, round = awake.filter((m) => dist(m, G.p) < 2.5).length;
    if (w.gun) worth.push(['burst', (3 * SKILLS.burst.pct(l('burst')) / 100) * S.dps * ver('burst', near > 1 ? 1.4 : 1, 1.4)], ['rail', ((SKILLS.rail.pct(l('rail')) / 100) * hit * (w.pellets > 1 ? 2.2 / w.pellets : 1) * (S.form('rail') === 2 ? 1.8 + 0.45 * (near - 1) : lane) * S.castMult) / 0.6]);
    if (w.melee) { worth.push(['strike', (SKILLS.strike.pct(l('strike')) / 100) * S.dps * ver('strike', round > 1 ? 1.8 : 0.8, near > 1 ? 1.2 : 1)], ['slam', ((SKILLS.slam.pct(l('slam')) / 100) * hit * (S.form('slam') === 2 ? lane * 1.3 : round * ver('slam', 1.4, 1)) * S.castMult) / 0.55]); if (dist(foe, G.p) > 3 && dist(foe, G.p) < 7) tries.push('charge'); }
    worth.push(['grenade', (sd(14, l('grenade')) * S.spellMult * near * S.castMult) / 0.5]); tries.push(...worth.filter((q) => q[1] > S.dps).sort((x, y) => y[1] - x[1]).map((q) => q[0]));
  }
  if (h.cls === 'psion') { if (G.p.barrier <= 0) tries.push('barrier'); if (dist(foe, G.p) < 2.4 && !(foe.frozen > 0.15)) tries.push('nova'); 
    const S = G.S, l = (id) => S.skill(id), burning = G.level.areas.some((z) => z.team === 'p' && z.dps > 0 && dist(z, foe) < 1.2), worth = [['ember', (sd(7.7, l('ember')) * ver('ember', 1, 1.1) * (1 + 0.4 * (near - 1))) / SKILLS.ember.time], ['flare', (sd(30, l('flare')) * near * 0.7) / SKILLS.flare.time]]; // Skyfall lands late, so some of it misses
    if (!burning) worth.push(['immolate', (sd(6.5, l('immolate')) * 2 * near) / SKILLS.immolate.time]); tries.push(...worth.sort((x, y) => y[1] - x[1]).map((q) => q[0]));
  }
  if (h.cls === 'engineer') { const l = G.S.skill('drone'); if (live.filter((m) => m.state !== 'sleep' && !(m.stun > 0) && dist(m, G.p) < 3.2).length > 1) tries.push('turret'); // hemmed in: drop one on them
     const more = G.S.knack?.crew || 0; if (dist(foe, G.p) > 3.5) { if (count('walker') < 1 + more) tries.push('walker'); if (count('drone') < droneCount(l) + more) tries.push('drone'); } for (const k of ['turret', 'pylon']) if (count(k) < (k === 'turret' && G.S.form(k) === 2 ? 1 : turretCount(G.S.skill(k))) + more) tries.push(k); if (!buff('overclock') && G.pets.length > (G.S.form('turret') === 2 ? 1 : 2)) tries.push('overclock');
    const S = G.S, gassed = G.level.areas.some((z) => z.team === 'p' && z.dps > 0 && dist(z, foe) < 1.4), worth = [['mine', count('mine') < (G.S.form('mine') === 2 ? 12 : 6) ? (sd(17, S.skill('mine')) * S.spellMult * near) / SKILLS.mine.time : 0], ['gas', gassed ? 0 : (sd(6, S.skill('gas')) * S.spellMult * 2.5 * near) / SKILLS.gas.time]];
    tries.push(...worth.filter((q) => q[1] > S.dps).sort((x, y) => y[1] - x[1]).map((q) => q[0]));
  }
  if (h.cls === 'miner') {
    const p = G.p, d = dist(foe, p), big = foe.def.boss || foe.def.unique || foe.elite, beats = beatsOf(p), S = G.S, hit = S.dps / S.weapon.speed;
    // Sees a blow coming, and after a moment to notice gets the picks up, seven times out of ten
    const blow = live.find((m) => m.state === 'wind' && !m.def.ranged && !m.trick && dist(m, p) < m.r + p.r + 1 && m.t > 0.2); if (blow && (blow.nerve ??= Math.random()) < 0.7) tries.push('brace'); for (const m of live) if (m.state !== 'wind') m.nerve = undefined;
    const awake = live.filter((m) => m.state !== 'sleep' && !under(m) && dist(m, p) < 9), at = {}, a = Math.atan2(foe.y - p.y, foe.x - p.x), front = awake.filter((m) => dist(m, p) < SCATTER.reach + m.r - 0.2 && Math.abs(angleDiff(a, Math.atan2(m.y - p.y, m.x - p.x))) < SCATTER.wide);
    if (blow && blow.t > 0.2 && front.includes(blow) && !blow.def.boss && !blow.elite) tries.push('scatter'); // stones in the face stop a blow as well
    const safe = S.knack?.ownrisk, tin = S.knack?.tinopener; if (ok('bringdown') > 0 && (safe || tin) && d < BRING.range && (big || safe && front.length > 2) && !(tin && isLoose(G, foe)) && (safe || d > 1.6) && !G.level.falls.length) { at.bringdown = foe; tries.push('bringdown'); } // what they wear makes it worth pulling the roof down on something big, and on yourself
    else if (ok('bringdown') > 0 && !blow) { const wide = S.form('bringdown') === 2 ? V.cave.r : BRING.r, pile = awake.filter((m) => { const e = dist(m, p); return e > wide + 0.5 && e < BRING.range && hasLOS(G.level, p.x, p.y, m.x, m.y); }).map((m) => [m, awake.filter((o) => dist(o, m) < wide).length + (m.def.ranged || m.def.boss ? 1 : 0)]).sort((x, y) => y[1] - x[1])[0]; if (pile?.[1] > 1) { at.bringdown = pile[0]; tries.push('bringdown'); } }
    if (!buff('doubleshift') && beats >= 4 && (awake.length > 3 || big || p.chill > 0)) tries.push('doubleshift');
    if (d > 2.6 && d < 6.5 && clearShot(G.level, p.x, p.y, foe.x, foe.y)) tries.push('hookline'); if (foe.def.boss && !p.hook) tries.push('hookline');
    if (beats >= RHYTHM.alone && d < 2.4 && foe.life > hit * 3 && (beats < RHYTHM.most - 1 || (p.hotT || 0) < 1)) { if (front.length) tries.push('scatter'); tries.push('hookline'); } // swings alone get it no further, so it reaches for something else
    if (beats >= 10 && d < 2.4 && (armoured(foe) ? !isLoose(G, foe) : (big || foe.life > hit * 4) && !live.some((m) => armoured(m) && dist(m, p) < 6))) tries.push('breakthrough');
    if (front.length > 2 || (front.length > 1 && front.some((m) => m.def.ranged))) tries.push('scatter');
    if (ok('shoulder') > 0 && !blow) { const far = awake.filter((m) => m.def.ranged && dist(m, p) > 2.4 && dist(m, p) < SHOULDER.range + 0.5 && clearShot(G.level, p.x, p.y, m.x, m.y)).sort((x, y) => dist(x, p) - dist(y, p))[0] || (d > 2.6 && d < SHOULDER.range ? foe : null); if (far && !G.level.falls.some((f) => dist(f, far) < f.r + 1)) { at.shoulder = far; tries.push('shoulder'); } } // gets among those who shoot
    tries.push('twincut'); for (const id of tries) { const s = ok(id); if (s > 0) { if (at[id]) ctl.aim = { x: at[id].x, y: at[id].y, target: at[id] }; return s; } } return -1;
  }
  for (const id of tries) { const s = ok(id); if (s > 0) return s; }
  return -1;
}

/** @param opts 'jobs' takes a contract every shift, 'star' has an Employee of the Month waiting in every shift */
function oneRun(cls, from, tiers, opts = '') {
  const jobs = opts.includes('jobs'), locals = Object.keys(MONSTERS).filter(canHold), any = (l) => l[Math.floor(Math.random() * l.length)];
  const found = { unique: 0, set: 0, rare: 0, total: 0 }, log = { floors: [], killers: {}, folk: opts.includes('folk') };
  const hero = createHero('Bot', PLAN[cls].cls || cls); const v = opts.match(/v([012])/); if (v) hero.versions = +v[1]; if (PLAN[cls].cls) { hero.style = cls; if (!PLAN[cls].types.includes(computeStats(hero).weapon.type)) swapSets(hero); }
  const G = new Game(hero, { died: (d) => { G.lastKiller = d.killer || 'blast'; }, openPanel() {} });
  const sc = G.scatter.bind(G); G.scatter = (d, x, y) => { for (const i of d) if (i.kind === 'item' && !i.it.chip) { found.total++; if (found[i.it.rarity] !== undefined) found[i.it.rarity]++; } sc(d, x, y); };
  manage(G);
  for (let t = from; t < from + tiers; t++) {
    if (opts.includes('star')) { const floor = 1 + Math.floor(Math.random() * FLOORS), only = opts.match(/star:(\w+)/)?.[1], key = only || any(locals.filter((k) => MONSTERS[k].floors[0] <= floor)); hero.star = hire(makeMonster(key, floorLevel(floor, t), 0, 0), { floor, seed: 0, lost: 0 }).star; }
    if (t > 1 || opts) { hero.tierUnlocked = t; const o = jobs ? G.offers(t)[Math.floor(Math.random() * 3)] : null; G.enter(0); G.newShift(t, o?.rules, o); }
    for (let f = 1; f <= FLOORS; f++) playFloor(G, f, log);
    if (jobs) { G.enter(0); while (hero.owed?.length) { G.collect(); for (const g of [...G.level.items]) G.pickUp(g); manage(G); } }
  }
  if (opts.includes('over')) {
    // A real player goes down with full pockets
    const home = JSON.stringify(hero); G.enter(0); log.over = [];
    for (let i = 0; i < 3; i++) {
      for (const k of Object.keys(hero)) delete hero[k]; Object.assign(hero, JSON.parse(home), { stims: 99, cells: 99 }); hero.tierUnlocked = TIER_NAMES.length - 1; G.p.dead = false; G.refresh(); hero.stims = hero.cells = G.S.stimCap; G.overShift(); G.p.life = G.S.maxLife; const t = G.time, from = log.floors.length;
      let f = FIRST; for (; f < FIRST + 40; f++) { playFloor(G, f, log); if (G.p.dead || (G.level.quota && G.level.floor === f)) break; }
      log.over.push({ deep: hero.deep, lvl: hero.level, mins: +((G.time - t) / 60).toFixed(1), end: G.p.dead ? G.lastKiller : 'gave up', dps: Math.round(G.S.dps), life: G.S.maxLife }); log.floors.length = from;
    }
  }
  return { floors: log.floors, killers: log.killers, found, over: log.over };
}

if (process.argv[1].endsWith('bot.mjs')) {
  const [, file, a, b, c, d, e] = process.argv;
  if (a === '--one') console.log(JSON.stringify(oneRun(b, +c, +d, e))); else {
    // Every run is its own process, so a batch takes about as long as its slowest run. Two cores stay free.
    const runs = +a || 3, from = +b || 1, tiers = +c || 1, opts = /jobs|star|over|folk|v\d/.test(d) ? d : e || '', classes = d && d !== opts ? [d] : Object.keys(PLAN), exec = promisify(execFile);
    const jobs = classes.flatMap((cls) => Array.from({ length: runs }, () => ({ cls }))), queue = [...jobs];
    await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 2) }, async () => { for (let j; (j = queue.shift());) j.out = JSON.parse((await exec(process.execPath, [file, '--one', j.cls, from, tiers, opts], { maxBuffer: 1e8 })).stdout); }));
    for (const cls of classes) {
      const mine = jobs.filter((j) => j.cls === cls).map((j) => j.out), rows = {}, killers = {}, found = {};
      for (const o of mine) { for (const x of o.floors) (rows[`T${x.tier} F${x.floor}`] ||= []).push(x); for (const k in o.killers) killers[k] = (killers[k] || 0) + o.killers[k]; for (const k in o.found) found[k] = (found[k] || 0) + o.found[k]; }
      const avg = (list, k) => +(list.reduce((s, x) => s + x[k], 0) / list.length).toFixed(1);
      console.log(`\n${cls}`); console.table(Object.fromEntries(Object.entries(rows).map(([k, list]) => [k, Object.fromEntries(['mins', 'n', 'boss', 'job', 'deaths', 'lvl', 'life', 'dps', 'left', 'stims', 'cr'].map((x) => [x, avg(list, x)]))])));
      if (mine[0].over) console.log('Overtime', mine.flatMap((o) => o.over).map((o) => `${o.deep} floors in ${o.mins} min at level ${o.lvl} (${o.end})`));
      console.log('killed by', killers, 'items per run', Object.fromEntries(Object.entries(found).map(([k, v]) => [k, +(v / runs).toFixed(1)])));
    }
  }
}
