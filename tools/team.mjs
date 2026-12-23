// The balance bot, in co-op: one to four of them share a mine through the real co-op code. node tools/team.mjs [runs] [tiers]
// hurt: how many full life bars each player lost on the floor. It should be about the same for every group size.
import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { promisify } from 'node:util';
import { Game } from '../src/game/world.js';
import { createHero } from '../src/game/hero.js';
import { alive } from '../src/game/combat.js';
import { Host, Guest } from '../src/net/party.js';
import { pair } from '../src/net/link.js';
import { VERSION, packLook } from '../src/net/pack.js';
import { CROWD } from '../src/data/monsters.js';
import { dist } from '../src/core/util.js';
import { think, newMind, manage, restock } from './bot.mjs';

const DT = 1 / 30, CREW = ['marine', 'psion', 'engineer', 'marine'], still = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } }), ui = { died() {}, openPanel() {}, save() {} };

function crew(n, first) {
  const cls = CREW.map((_, i) => CREW[(i + first) % 3]), H = new Game(createHero('Bot0', cls[0]), ui); H.party = new Host(H); const all = [H];
  for (let i = 1; i < n; i++) { const hero = createHero(`Bot${i}`, cls[i]), [a, b] = pair(); H.party.knock(a); b.send([['hi', VERSION, packLook(hero)]]); H.update(DT, still(H)); const w = b.drain().find((m) => m[0] === 'welcome')[1]; all.push(new Game(hero, ui, (g) => new Guest(g, b, w))); }
  return all;
}
function play(n, first, tiers) {
  const all = crew(n, first), H = all[0], rows = [], step = (ctl) => all.forEach((G, i) => G.update(DT, ctl[i])), rest = (s) => { for (let t = 0; t < s; t += DT) step(all.map(still)); };
  for (let k = 0; k < tiers * 4; k++) {
    const f = (k % 4) + 1, tier = 1 + Math.floor(k / 4); if (f === 1 && tier > 1) { H.enter(0); H.hero.tierUnlocked = tier; H.newShift(tier); rest(0.3); }
    all.forEach((G) => G.enter(f)); rest(0.3); const minds = all.map(newMind), downT = all.map(() => 0), before = all.map((G) => G.hero.deaths); let t = 0, up = 0, gaveUp = 0, boss = 0, hurt = 0, was = all.map((G) => G.p.life);
    for (; t < 900 && gaveUp < 12 * n && H.levels[f].mons.some((m) => alive(m) && (!m.vault || m.state !== 'sleep')); t += DT) { // gives up on a floor as bot.mjs does
      if (H.levels[f].mons.some((m) => m.def.boss && m.state !== 'sleep' && alive(m))) boss += DT;
      step(all.map((G, i) => {
        if (G.p.dead) {
          downT[i] += DT; if (downT[i] < 15 && all.some((o) => !o.p.dead)) return still(G);
          gaveUp++; downT[i] = 0; const keep = { ...G.hero.equip }; if (G.down) G.down = null; G.hero.equip = keep; G.p.dead = false; G.pets = []; G.refresh(); restock(G); G.p.life = G.S.maxLife; G.p.energy = G.S.maxEnergy; Object.assign(G.p, { x: G.level.start.x, y: G.level.start.y, safe: 1.2 }); if (!G.guest) G.bodies = []; minds[i] = newMind(); return still(G);
        }
        if (downT[i]) { up++; downT[i] = 0; minds[i] = newMind(); }
        const fallen = all.filter((o) => o.p.dead && o !== G).sort((a, b) => dist(a.p, G.p) - dist(b.p, G.p))[0], lead = all.find((o) => !o.p.dead); return think(G, minds[i], DT, fallen?.p || (lead !== G ? lead?.p : null)) || still(G);
      }));
      all.forEach((G, i) => { hurt += Math.max(0, was[i] - G.p.life) / G.S.maxLife; was[i] = G.p.life; });
      if (t % 10 < DT) all.forEach(manage);
    }
    rows.push({ tier, floor: f, mins: t / 60, boss, hurt: hurt / n, downs: all.reduce((s, G, i) => s + G.hero.deaths - before[i], 0) / n, helped: up / n, gaveUp: gaveUp / n, lvl: all.reduce((s, G) => s + G.hero.level, 0) / n, left: H.levels[f].mons.filter((m) => !m.vault || m.state !== 'sleep').length });
    all.forEach((G) => { manage(G); restock(G); });
  }
  return rows;
}

const [, file, a, b, c, d, scale] = process.argv;
if (scale) Object.assign(CROWD, JSON.parse(scale)); // to try other numbers
if (a === '--one') console.log(JSON.stringify(play(+b, +c, +d))); else {
  const runs = +a || 6, tiers = +b || 2, exec = promisify(execFile), jobs = [4, 3, 2, 1].flatMap((n) => Array.from({ length: runs }, (_, i) => ({ n, i }))), queue = [...jobs], out = {};
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 2) }, async () => { for (let j; (j = queue.shift());) j.out = JSON.parse((await exec(process.execPath, [file, '--one', j.n, j.i, tiers], { maxBuffer: 1e8 })).stdout); }));
  for (let f = 0; f < tiers * 4; f++) for (const n of [1, 2, 3, 4]) { const mine = jobs.filter((j) => j.n === n).map((j) => j.out[f]); out[`T${mine[0].tier} F${mine[0].floor}, ${n} player${n > 1 ? 's' : ''}`] = Object.fromEntries(['mins', 'boss', 'hurt', 'downs', 'helped', 'gaveUp', 'lvl', 'left'].map((k) => [k, +(mine.reduce((s, r) => s + r[k], 0) / mine.length).toFixed(1)])); }
  console.table(out);
}
