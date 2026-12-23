// Plays the game without a screen to measure balance: node tools/bot.mjs [runs] [startTier] [tiers] [class]
import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { promisify } from 'node:util';
import { Game } from '../src/game/world.js';
import { createHero, learnSkill, equipFromGrid, slotFor, computeStats, skillLock } from '../src/game/hero.js';
import { SKILLS, classSkills, droneCount } from '../src/data/classes.js';
import { hasLOS, clearShot, isFree, findPath, nearestFree } from '../src/game/path.js';
import { alive } from '../src/game/combat.js';
import { sellPrice } from '../src/game/items.js';
import { removeItem, sortGrid } from '../src/game/grid.js';
import { dist } from '../src/core/util.js';

const PLAN = {
  marine: { skills: ['burst', 'stims', 'grenade', 'plating', 'rally', 'rail'], main: ['burst', 'plating', 'rail'], attr: ['reflex', 'vitality', 'reflex', 'vitality', 'might'], types: ['pistol', 'rifle', 'shotgun'] },
  psion: { skills: ['ember', 'shard', 'immolate', 'nova', 'barrier', 'flare', 'spark'], main: ['ember', 'barrier', 'flare', 'immolate'], attr: ['focus', 'vitality', 'focus', 'vitality', 'might'], types: ['focus'] },
  engineer: { skills: ['drone', 'turret', 'mine', 'repair', 'flamer', 'walker', 'pylon'], main: ['drone', 'turret', 'walker', 'repair'], attr: ['focus', 'vitality', 'focus', 'vitality', 'might'], types: ['tool'] },
};
const power = (h) => { const S = computeStats(h); return S.dps * 2.2 * (S.weapon.type === 'fist' ? 0.1 : 1) * (S.spellMult + S.minionMult) + S.maxLife * 1.4 + S.armour * 0.8 + (S.res.heat + S.res.toxin + S.res.volt + S.res.cryo) * 0.25 + S.maxEnergy * 0.6; };

export function manage(G) {
  const h = G.hero, plan = PLAN[h.cls];
  while (h.attrPoints) { const k = plan.attr[(h.attrPoints + h.level) % 5]; h.attrs[k]++; h.attrPoints--; }
  for (let i = 0; i < 30 && h.skillPoints; i++) { const id = plan.skills.find((s) => !h.skills[s] && !skillLock(h, s)) || plan.main.filter((s) => !skillLock(h, s)).sort((a, b) => (h.skills[a] || 0) - (h.skills[b] || 0))[0] || classSkills(h.cls).map((s) => s.id).find((s) => !skillLock(h, s)); if (!id || !learnSkill(h, id)) break; }
  G.refresh();
  for (const e of [...h.inv.items]) {
    const it = e.it; it.known = true; if (it.chip || !h.inv.items.includes(e)) continue;
    const type = it.base.replace(/\d/, ''), before = JSON.stringify([h.equip, h.inv]), p0 = power(h);
    if (slotFor(h, it) === 'weapon' && !plan.types.includes(type)) continue;
    if (!equipFromGrid(h, G.S, h.inv, it).ok) continue;
    if (power(h) <= p0) [h.equip, h.inv] = JSON.parse(before);
    G.refresh();
  }
  // Spare chips go too. A bag full of them once left the bot waiting for ever beside loot it could not carry.
  let chips = 0; for (const e of [...h.inv.items]) if (!e.it.chip || ++chips > 10) { h.credits += sellPrice(e.it); removeItem(h.inv, e.it); }
  sortGrid(h.inv); G.refresh();
}

export function restock(G) { const h = G.hero, p = 18 * (1 + (h.level - 1) * 0.09); while (h.stims < G.S.stimCap && h.credits > p) { h.stims++; h.credits -= p; } while (h.cells < G.S.stimCap && h.credits > p) { h.cells++; h.credits -= p; } }

/** What a sensible player would press now, or null when the floor is clear. st remembers the route between calls. follow: a teammate to stay near. */
export function think(G, st, dt, follow = null) {
  const L = G.level, p = G.p, ctl = { move: null, held: [false, false, false, false, false, false], aim: { x: p.x, y: p.y, target: null } }, live = L.mons.filter((m) => alive(m) && (!m.vault || m.state !== 'sleep')); if (!live.length) return null;
  if (st.from) { st.stuck += Math.hypot(p.x - st.from.x, p.y - st.from.y) < 0.02 ? 0.2 : 0; st.from = null; }
  if (p.life < G.S.maxLife * 0.45) G.useStim('stim');
  if (p.energy < 9) G.useStim('cell');
  const foe = live.filter((m) => m.state !== 'sleep' && dist(m, p) < 9 && hasLOS(L, p.x, p.y, m.x, m.y)).sort((a, b) => dist(a, p) - dist(b, p))[0];
  const blocked = foe && G.S.weapon.ranged && !clearShot(L, p.x, p.y, foe.x, foe.y); // cover in the way: step round it
  if (blocked && dist(foe, p) < 5 && !follow?.dead) { // sidestep to where the shot is clear, and never closer to it
    st.side = (st.sideT = (st.sideT || 0) - dt) > 0 ? st.side : (st.sideT = 0.7, sidestep(L, p, foe)); if (st.side) { st.path = null; ctl.move = { x: Math.cos(st.side.a), y: Math.sin(st.side.a) }; return ctl; }
  }
  if (foe && !blocked && !(follow?.dead && dist(foe, p) > 3.5)) {
    st.path = null; ctl.aim = { x: foe.x, y: foe.y, target: foe };
    const use = pick(G, foe, live);
    // Backs off like a cautious player when something gets close
    if (st.kite > 0 || (dist(foe, p) < 2.2 && !p.act && Math.random() < 0.05 && foe.def.speed < 3)) { st.kite = st.kite > 0 ? st.kite - dt : 0.5; const a = Math.atan2(p.y - foe.y, p.x - foe.x); ctl.move = { x: Math.cos(a), y: Math.sin(a) }; } else if (use >= 0) ctl.held[use] = true; else ctl.held[0] = true;
    return ctl;
  }
  if (follow?.dead && dist(follow, p) < 1.1) return ctl; // helping them up
  const loot = L.items.find((g) => dist(g, p) < 2 && g.t > 0.5 && g.kind === 'item'); if (loot && !G.pickUp(loot)) manage(G);
  const goal = L.items.filter((g) => g.kind === 'item' && dist(g, p) < 14).sort((a, b) => dist(a, p) - dist(b, p))[0] || L.objs.filter((o) => o.type === 'chest' && !o.open && !o.rich).sort((a, b) => dist(a, p) - dist(b, p))[0];
  if (goal?.type === 'chest' && dist(goal, p) < 1.8) G.interact(goal);
  const to = follow?.dead || (follow && dist(follow, p) > 5) ? follow : goal && dist(goal, p) < 14 ? goal : follow && dist(follow, p) > 2.5 ? follow : live.sort((a, b) => dist(a, p) - dist(b, p))[0];
  if (follow && to === follow && (st.again = (st.again || 0) - dt) <= 0) { st.again = 0.5; st.path = null; }
  if (!st.path?.length || st.stuck > 1) { const n = nearestFree(L, to.x, to.y, 0.3); st.path = n && findPath(L, p.x, p.y, n.x, n.y); st.stuck = 0; if (!st.path) { if (to.def && G.auth) to.life = 0; else L.items = L.items.filter((g) => g !== to); return ctl; } }
  while (st.path.length && dist(st.path[0], p) < 0.25) st.path.shift();
  if (st.path.length) { const a = Math.atan2(st.path[0].y - p.y, st.path[0].x - p.x); ctl.move = { x: Math.cos(a), y: Math.sin(a) }; st.from = { x: p.x, y: p.y }; }
  return ctl;
}
/** The direction whose next step or two has the clearest shot, keeping away from the monster. */
function sidestep(L, p, foe) {
  let best = null, top = -1e9; const d0 = dist(foe, p);
  for (let i = 0; i < 12; i++) { const a = i * 0.5236; for (const r of [0.7, 1.4]) { const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r; if (!isFree(L, x, y, 0.3) || !isFree(L, p.x + Math.cos(a) * 0.4, p.y + Math.sin(a) * 0.4, 0.3)) break; const d = Math.hypot(foe.x - x, foe.y - y), v = (clearShot(L, x, y, foe.x, foe.y) ? 3 : 0) + Math.min(d, 5) - r * 0.4 - (d < d0 - 0.2 ? 2 : 0); if (v > top) { top = v; best = { a }; } } }
  return best;
}
export const newMind = () => ({ path: null, stuck: 0, kite: 0, from: null });

export function playFloor(G, floor, log) {
  G.enter(floor); const dt = 1 / 30, L = G.level, p = G.p, h = G.hero, t0 = G.time, d0 = h.deaths, n0 = L.mons.length; let st = newMind(), boss = 0;
  while (G.time - t0 < 600) {
    if (p.dead) { log.killers[G.lastKiller] = (log.killers[G.lastKiller] || 0) + 1; const body = h.run.corpses.pop(); if (body) h.equip = { ...h.equip, ...body.items }; h.run.corpses = []; p.dead = false; G.refresh(); restock(G); p.life = G.S.maxLife; p.energy = G.S.maxEnergy; G.level = L; p.x = L.start.x; p.y = L.start.y; st = newMind(); if (h.deaths - d0 > 12) break; }
    if (L.mons.some((m) => alive(m) && m.def.boss && m.state !== 'sleep')) boss += dt;
    const ctl = think(G, st, dt); if (!ctl) break; G.update(dt, ctl);
  }
  log.floors.push({ boss: Math.round(boss), floor, tier: h.run.tier, mins: +((G.time - t0) / 60).toFixed(1), n: n0, deaths: h.deaths - d0, lvl: h.level, life: G.S.maxLife, dps: G.S.dps, left: L.mons.length, stims: h.stims, cr: Math.round(h.credits) });
  manage(G); restock(G);
}
function pick(G, foe, live) {
  const h = G.hero, near = live.filter((m) => m.state !== 'sleep' && dist(m, foe) < 2.2).length, ok = (id) => { const s = SKILLS[id], l = G.S.skill(id); return l && !(G.p.cds[id] > 0) && G.p.energy >= s.cost(l) && h.slots.includes(id) ? h.slots.indexOf(id) : -1; };
  const count = (k) => G.pets.filter((t) => t.kind === k).length, buff = (id) => G.p.buffs.some((b) => b.id === id), tries = [];
  if (h.cls === 'marine') { if (!buff('stims') && near > 2) tries.push('stims'); if (!buff('rally')) tries.push('rally'); if (near > 2) tries.push('grenade', 'rail'); tries.push('burst'); }
  if (h.cls === 'psion') { if (G.p.barrier <= 0) tries.push('barrier'); if (dist(foe, G.p) < 2.4) tries.push('nova'); if (near > 2) tries.push('flare', 'immolate'); tries.push('ember'); }
  if (h.cls === 'engineer') { const l = G.S.skill('drone'); if (count('drone') < droneCount(l)) tries.push('drone'); if (!count('walker')) tries.push('walker'); if (count('turret') < 2) tries.push('turret'); if (count('pylon') < 2) tries.push('pylon'); if (near > 2) tries.push('mine'); }
  for (const id of tries) { const s = ok(id); if (s > 0) return s; }
  return -1;
}

function oneRun(cls, from, tiers) {
  const found = { unique: 0, set: 0, rare: 0, total: 0 }, log = { floors: [], killers: {} };
  const hero = createHero('Bot', cls), G = new Game(hero, { died: (d) => { G.lastKiller = d.killer || 'blast'; }, openPanel() {} });
  const sc = G.scatter.bind(G); G.scatter = (d, x, y) => { for (const i of d) if (i.kind === 'item' && !i.it.chip) { found.total++; if (found[i.it.rarity] !== undefined) found[i.it.rarity]++; } sc(d, x, y); };
  for (let t = from; t < from + tiers; t++) { if (t > 1) { hero.tierUnlocked = t; G.newShift(t); } for (let f = 1; f <= 4; f++) playFloor(G, f, log); }
  return { floors: log.floors, killers: log.killers, found };
}

if (process.argv[1].endsWith('bot.mjs')) {
  const [, file, a, b, c, d] = process.argv;
  if (a === '--one') console.log(JSON.stringify(oneRun(b, +c, +d))); else {
    // Every run is its own process, so a batch takes about as long as its slowest run. Two cores stay free.
    const runs = +a || 3, from = +b || 1, tiers = +c || 1, classes = d ? [d] : Object.keys(PLAN), exec = promisify(execFile);
    const jobs = classes.flatMap((cls) => Array.from({ length: runs }, () => ({ cls }))), queue = [...jobs];
    await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 2) }, async () => { for (let j; (j = queue.shift());) j.out = JSON.parse((await exec(process.execPath, [file, '--one', j.cls, from, tiers], { maxBuffer: 1e8 })).stdout); }));
    for (const cls of classes) {
      const mine = jobs.filter((j) => j.cls === cls).map((j) => j.out), rows = {}, killers = {}, found = {};
      for (const o of mine) { for (const x of o.floors) (rows[`T${x.tier} F${x.floor}`] ||= []).push(x); for (const k in o.killers) killers[k] = (killers[k] || 0) + o.killers[k]; for (const k in o.found) found[k] = (found[k] || 0) + o.found[k]; }
      const avg = (list, k) => +(list.reduce((s, x) => s + x[k], 0) / list.length).toFixed(1);
      console.log(`\n${cls}`); console.table(Object.fromEntries(Object.entries(rows).map(([k, list]) => [k, Object.fromEntries(['mins', 'n', 'boss', 'deaths', 'lvl', 'life', 'dps', 'left', 'stims', 'cr'].map((x) => [x, avg(list, x)]))])));
      console.log('killed by', killers, 'items per run', Object.fromEntries(Object.entries(found).map(([k, v]) => [k, +(v / runs).toFixed(1)])));
    }
  }
}
