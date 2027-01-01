// Co-op under strain: bots share a mine over a bad connection while everything that can go wrong does.
// node tools/stress.mjs [players] [game minutes for each part] [tiers] [first seed]      or one part: --one <seed> <players> <from> <to> <tier> <minutes> [only these troubles,...]
// The connection is late, uneven, and loses position updates. Players refresh, crash, freeze, join late, split up, go to town, trade, duel and start new shifts.
// All the while it compares every player's floor with the host's, and counts everyone's gear. A difference that does not clear by itself is a fault.
import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { promisify } from 'node:util';
import { Game } from '../src/game/world.js';
import { createHero, equipFromGrid, xpFor } from '../src/game/hero.js';
import { autoPlace, removeItem } from '../src/game/grid.js';
import { rollItem, makeUnique, makeSetPiece } from '../src/game/items.js';
import { UNIQUES, SETS } from '../src/data/named.js';
import { BASES } from '../src/data/bases.js';
import { alive } from '../src/game/combat.js';
import { showMonsters } from '../src/game/monsters.js';
import { nearestFree } from '../src/game/path.js';
import { standing } from '../src/game/seam.js';
import { floorLevel } from '../src/data/monsters.js';
import { CAUSES } from '../src/data/memos.js';
import { ARENA } from '../src/data/depth.js';
import { CYCLE } from '../src/data/office.js';
import { Host, Guest } from '../src/net/party.js';
import { Link } from '../src/net/link.js';
import { VERSION, packLook, PROPS } from '../src/net/pack.js';
import { dist } from '../src/core/util.js';
import { think, newMind, manage, restock } from './bot.mjs';

const DT = 1 / 30, NAMES = ['Ash', 'Bo', 'Cass', 'Dee', 'Eli', 'Fay'], CREW = ['marine', 'psion', 'engineer', 'marine'];
/** How long a difference may last before it counts, in seconds, on top of the connection's own delay. */
const PATIENCE = 3;
const still = (G) => ({ move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } });

/** Two ends of a bad line. Messages on the sure channel come late but in order. Positions come late, in any order, or never. */
export function rough(net, now, rand = Math.random) {
  const A = new Link(null), B = new Link(null), ends = [[A, B], [B, A]].map(([me, to]) => {
    const end = { me, to, post: [], last: 0, sure: 0, fast: 0, biggest: 0, dead: false };
    me.send = (l) => { if (me.closed || end.dead) return; const s = JSON.stringify(l); end.sure += s.length; end.biggest = Math.max(end.biggest, s.length); let at = now() + net.lag + rand() * net.jitter; while (rand() < net.loss) at += 0.25; end.last = Math.max(at, end.last); end.post.push([end.last, s, false]); };
    me.fast = (d) => { if (me.closed || end.dead) return; const s = JSON.stringify(d); end.fast += s.length; if (rand() >= net.loss) end.post.push([now() + net.lag + rand() * net.jitter, s, true]); };
    me.close = () => { if (me.closed) return; me.closed = true; end.post.push([Math.max(end.last, now() + net.lag), null]); };
    return end;
  });
  return { A, B, ends,
    carry() { for (const e of ends) { const due = e.post.filter((q) => q[0] <= now()); if (!due.length) continue; e.post = e.post.filter((q) => q[0] > now()); for (const [, s, fast] of due) if (s === null) e.to.closed = true; else if (!e.to.closed && !e.dead) e.to.take(s, fast); } },
    /** The computer at the other end has gone, and nobody was told. */
    cut() { for (const e of ends) { e.dead = true; e.post = []; } } };
}

/** Something close to what a player who had got this far would be: right level, skills learned, and in every place a rare, or a unique so that what those do is tried out too. One in three wears a full set. */
export function dress(G, level) {
  const h = G.hero; if (h.level < level) { const n = level - h.level; h.level = level; h.xp = 0; h.attrPoints += n * 5; h.skillPoints += n; if (h.xp >= xpFor(level)) h.xp = 0; } manage(G);
  for (const type of ['helm', 'chest', 'gloves', 'boots', 'belt', 'implant', 'module', ...(h.cls === 'marine' ? (Math.random() < 0.5 ? ['pistol', 'pistol'] : ['rifle']) : h.cls === 'miner' ? ['pick', 'pick'] : [{ psion: 'focus', engineer: 'tool' }[h.cls]])]) for (let i = 0; i < 25; i++) { const named = UNIQUES.filter((u) => BASES[u.base].type === type && u.lvl <= level), it = named.length && Math.random() < 0.6 ? makeUnique(named[Math.floor(Math.random() * named.length)].id, level) : rollItem({ ilvl: level, rarity: 'rare', type }); it.known = true; if (!autoPlace(h.inv, it)) break; const ok = equipFromGrid(h, G.S, h.inv, it).ok; if (!ok) removeItem(h.inv, it); G.refresh(); if (ok) break; }
  const suits = SETS.filter((s) => s.lvl <= level); if (suits.length && Math.random() < 0.34) for (const q of suits[Math.floor(Math.random() * suits.length)].pieces) { const it = makeSetPiece(q.id, level); it.known = true; if (autoPlace(h.inv, it)) { if (!equipFromGrid(h, G.S, h.inv, it).ok) removeItem(h.inv, it); G.refresh(); } }
  if (!h.book.length) h.book = CAUSES.filter(() => Math.random() < 0.4).map((id, i) => ({ id, rev: 1 + Math.floor(Math.random() * 3), cert: Math.random() < 0.2, floor: 1 + Math.floor(Math.random() * level * 0.7), by: 'a Skitter', seed: 1, at: i + 1, n: 1, w: 0 }));
  restock(G); G.p.life = G.S.maxLife; G.p.energy = G.S.maxEnergy;
}

const gearOf = (h) => [...Object.values(h.equip), ...Object.values(h.alt || {}), ...h.inv.items.map((e) => e.it), h.held, ...[...(h.run?.corpses || []), ...(h.away || [])].flatMap((c) => Object.values(c.items))].filter(Boolean);
const ids = (h) => new Set(gearOf(h).filter((it) => !it.chip).map((it) => it.uid));

/** One long session. @returns what went wrong and how it went */
export function session({ cast = CREW.slice(0, 3), seed = 1, players = 3, from = 1, to = 16, tier = 1, minutes = 10, only = null, net: rest = { lag: 0.05, jitter: 0.06, loss: 0.03 } }) {
  let a = seed >>> 0; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const net = { ...rest }, steps = [], faults = new Map(), count = {}, slow = []; let T = 0, bytes = 0; const chance = (perMinute) => Math.random() < (perMinute / 60) * DT, pick = (l) => l[Math.floor(Math.random() * l.length)], tally = (k, n = 1) => { count[k] = (count[k] || 0) + n; };
  const fault = (kind, detail) => { const f = faults.get(kind) || { n: 0, first: `${Math.floor(T / 60)}:${String(Math.floor(T % 60)).padStart(2, '0')} ${detail}` }; f.n++; faults.set(kind, f); globalThis.onFault?.(kind, detail, T); };
  const ui = (P) => ({ died: () => tally('downs'), revived: () => tally('picked up by a teammate'), openPanel() {}, changed() {}, banner() {}, message() {}, rumble() {}, save(h) { P.saved = JSON.stringify(h); }, hostGone(why) { P.over = why; } });
  const crew = NAMES.slice(0, players).map((name, i) => ({ i, name, cls: cast[(i + seed) % cast.length], mind: null, saved: null, frozen: 0, back: 0, G: null, line: null, trip: null, body: null, owned: null, over: null })), H0 = crew[0];
  const lines = new Set(), goal = { floor: from, t: 0 }, trades = [], since = new Map();
  let shiftT = 0, calmT = 0, duel = null;

  console.error = (e) => fault(`error: ${e?.message || e}`, String(e?.stack).split('\n').slice(1, 4).map((l) => l.trim().replace(/\(?file:.*\/(src|tools)\//, '($1/')).join(' < '));
  const seat = (P) => P.G?.me, here = (P) => P.G && !P.frozen && !P.over;
  function open(P, hero) { P.G = new Game(hero, ui(P)); P.G.party = new Host(P.G); P.G.party.journal = { tick() {}, close() {}, add(t) { globalThis.onNote?.(t, T); if (t.startsWith('OUT OF STEP')) { tally('floors sent again'); steps.push(`${Math.floor(T / 60)}:${String(Math.floor(T % 60)).padStart(2, '0')} ${t.slice(13)}`); } else if (t.startsWith('STRAY')) { tally('strays announced'); steps.push(`${Math.floor(T / 60)}:${String(Math.floor(T % 60)).padStart(2, '0')} ${t}`); } else if (t.startsWith('ERROR')) fault('error in the log', t.slice(0, 300)); } }; P.G.hero.tierUnlocked = 3; P.G.run.tier = tier; for (const f of [1, 5, 9, 13, 17]) if (!P.G.run.lifts.includes(f)) P.G.run.lifts.push(f); }
  /** Starts joining: says hello, and then the welcome has to come back. */
  function knock(P) {
    const hero = P.saved ? JSON.parse(P.saved) : createHero(P.name, P.cls); P.line = rough(net, () => T); lines.add(P.line); P.G = null; P.over = null; P.hero = hero; P.asked = T; H0.G.party.knock(P.line.A); P.line.B.send([['hi', VERSION, packLook(hero)]]);
  }
  function joining(P) {
    const l = P.line.B.drain(), at = l.findIndex((m) => m[0] === 'welcome' || m[0] === 'no');
    if (at >= 0 && l[at][0] === 'welcome') {
      P.line.B.inbox.unshift(...l.slice(at + 1)); const had = ids(P.hero); P.G = new Game(P.hero, ui(P), (g) => new Guest(g, P.line.B, l[at][1])); tally('joins'); since.clear(); P.trip = null; P.mind = { ...newMind(), manage: () => { stocktake(P); if (!duel) tidy(P); /* selling would look like the duel had paid somebody */ } }; const lost = [...had].filter((u) => !ids(P.G.hero).has(u)); if (lost.length) fault('gear lost by joining', `${P.name}: ${lost.length}`); P.owned = ids(P.G.hero);
      if (P.G.hero.level < floorLevel(goal.floor, tier)) outfit(P, floorLevel(goal.floor, tier)); if (P.G.p.dead) fault('joined dead', P.name);
    } else if (at >= 0) { tally(`turned away: ${l[at][1]}`); P.line = null; P.back = T + 3; } else if (P.line.B.closed || T - P.asked > 10 + net.lag * 4) { tally('join timed out'); P.line = null; P.back = T + 2; }
  }
  /** Everything this player had, which must still be somewhere. */
  function stocktake(P) {
    if (!P.G || !P.owned || P.G.duel) return; if (P.G.level.town && P.G.level.mons.length) fault('monsters in town', `${P.name}: ${P.G.level.mons.map((m) => m.key).join()}`); const all = gearOf(P.G.hero), now = ids(P.G.hero); for (const u of P.owned) if (!now.has(u)) { fault('gear vanished', `${P.name} on floor ${P.G.level.floor}: ${P.what?.get(u)}, ${P.last || 'nothing special happened'}`); break; } P.owned = now; P.what = new Map(all.map((it) => [it.uid, `${it.name || it.base} (${it.rarity})`]));
  }
  /** Wears the best and sells the rest, as people do, but keeps what is being traded. */
  function tidy(P) { aside(P, () => manage(P.G)); }
  function outfit(P, level) { aside(P, () => dress(P.G, level)); }
  function aside(P, fn) { const { inv } = P.G.hero, kept = inv.items.map((e) => e.it).filter((it) => trades.some((t) => t.name === it.name && !t.done && !t.off)); for (const it of kept) removeItem(inv, it); fn(); for (const it of kept) if (!autoPlace(P.G.hero.inv, it)) trades.find((t) => t.name === it.name).off = true; P.owned = ids(P.G.hero); }
  function leave(P, how) {
    if (!P.G) return; stocktake(P); tally(how);
    if (how === 'refreshes') { if (P.G.duel) P.G.party.close(); if (P.G.down) P.G.payDeath(P.G.down.lost); P.G.save(); if (P.G.party) P.G.party.close(); } else if (how === 'crashes') P.line?.cut();
    P.G = null; P.body = null; P.back = T + 2 + Math.random() * 9; for (const t of trades) t.off = true;
  }

  // ---------- comparing notes ----------
  function differ(key, bad, wait, say) { if (!bad) { since.delete(key); return; } const t0 = since.get(key); if (t0 === undefined) since.set(key, T); else if (t0 !== -1 && T - t0 > wait) { since.set(key, -1); fault(key.replace(/^[^:]*:/, '').replace(/:.*/, ''), `${say()} (trouble: ${net.lag > 0.3 ? 'lag spike' : 'normal line'})`); } }
  function compare() {
    const H = H0.G, wait = PATIENCE + net.lag * 4 + (T < calmT ? 5 : 0); if (!H || H0.frozen) { since.clear(); return; }
    for (const P of crew) {
      const { G } = P; if (P === H0) continue; if (!G || P.frozen || P.over) { for (const k of since.keys()) if (k.startsWith(P.name + ':')) since.delete(k); continue; }
      const ally = H.party.team.get(G.me), k = P.name; differ(`${k}:host does not know them`, !ally, wait, () => k); if (!ally) continue;
      differ(`${k}:stuck between floors`, G.party.going, 5 + net.lag * 6, () => `${k} to floor ${G.party.going?.floor}`);
      differ(`${k}:waiting for a floor that never came`, G.party.asked && !G.party.going, 5 + net.lag * 6, () => `${k} on ${G.level.floor}, ${G.party.asked} to come`);
      const settled = !G.party.going && ally.sub === (G.level.floor); differ(`${k}:host has them on another floor`, !G.party.going && ally.sub !== G.level.floor, wait, () => `${k} is on ${G.level.floor}, host says ${ally.sub}`);
      const far = settled && Math.hypot(ally.p.x - G.p.x, ally.p.y - G.p.y); differ(`${k}:host sees them in the wrong place`, settled && far > 3.5 + net.lag * 7, wait, () => `${k} off by ${far.toFixed(1)}`); differ(`${k}:host wrong about them being down`, settled && ally.p.dead !== Boolean(G.p.dead), wait, () => k);
      for (const Q of crew) if (Q !== P && here(Q)) { const o = G.party.team.get(seat(Q)); differ(`${k}:does not know ${Q.name}`, !o, wait, () => k); if (o) differ(`${k}:has a friend on the wrong floor:${Q.name}`, o.floor !== Q.G.level.floor && !Q.G.party.going, wait, () => `${k} thinks ${Q.name} is on ${o.floor}, but it is ${Q.G.level.floor}`); }
      differ(`${k}:a friend who is not there`, [...G.party.team.keys()].some((s) => s !== 0 && !H.party.team.has(s)), wait, () => k);
      const r = G.run, R = H.run; differ(`${k}:different shift`, r.seed !== R.seed || r.tier !== R.tier || r.met !== R.met || JSON.stringify(r.cleared) !== JSON.stringify(R.cleared), wait, () => `${k} ${JSON.stringify([r.seed, r.tier, r.met, r.cleared])} host ${JSON.stringify([R.seed, R.tier, R.met, R.cleared])}`);
      differ(`${k}:different lifts`, [...R.lifts].sort().join() !== [...r.lifts].sort().join(), wait, () => `${k} ${r.lifts} host ${R.lifts}`); const gates = (g) => Object.keys(g.portals).sort().map((s) => `${s}@${g.portals[s].floor}`).join(); differ(`${k}:different beacons`, gates(G) !== gates(H), wait, () => `${k} ${gates(G)} host ${gates(H)}`);
      if (!settled || !G.level.floor || G.level.arena) { for (const q of since.keys()) if (q.startsWith(`${k}:on the floor`)) since.delete(q); continue; }
      const L = G.level, M = H.levels[L.floor], on = (what, bad, say) => differ(`${k}:on the floor, ${what}`, bad, wait, () => `floor ${L.floor}, ${k}: ${say()}`); if (!M) { on('host has no such floor', true, () => ''); continue; }
      const mine = new Map(L.mons.filter(alive).map((m) => [m.id, m])), theirs = new Map(M.mons.filter(alive).map((m) => [m.id, m]));
      for (const [id, m] of theirs) { const o = mine.get(id); on(`a monster is missing:${id}`, !o, () => `${m.key} #${id} (${m.state})`); if (!o) continue; const d = dist(o, m); on(`a monster is in the wrong place:${id}`, d > 3 + net.lag * 3, () => `${m.key} #${id} off by ${d.toFixed(1)} (${m.state}, sent ${JSON.stringify(showMonsters(M).find((e) => e[0] === id))}, asked ${G.party.asked}, last ${G.party.last} of ${H.party.n})`); on(`a monster has the wrong life:${id}`, Math.abs(o.life / o.maxLife - m.life / m.maxLife) > 0.08, () => `${m.key} ${(o.life / o.maxLife).toFixed(2)}, really ${(m.life / m.maxLife).toFixed(2)}`); }
      for (const [id, m] of mine) if (!theirs.has(id)) on(`a monster that is dead:${id}`, true, () => `${m.key} #${id} (${m.state}, asked ${G.party.asked}, last ${G.party.last} of ${H.party.n})`); else since.delete(`${k}:on the floor, a monster that is dead:${id}`);
      const props = (l) => new Map(l.objs.filter((o) => PROPS.includes(o.type) && o.i !== undefined).map((o) => [o.i, `${o.type}${o.solid ? ' solid' : ''}${o.open && o.type !== 'rubble' ? ' open' : ''}${o.on ? ' on' : ''}`])), p = props(L), q = props(M); let odd = null; for (const [i, s] of q) if (p.get(i) !== s) odd = `#${i}: host has ${s}, they have ${p.get(i)}`; for (const i of p.keys()) if (!q.has(i)) odd = `#${i}: they have ${p.get(i)}, host has nothing`; on('scenery', odd, () => odd);
      let bits = 0; for (let i = 0; i < M.tiles.length; i++) if (M.tiles[i] !== L.tiles[i]) bits++; on('walls', bits, () => `${bits} tiles`); on('a trap is on for one and off for the other', L.traps.length !== M.traps.length || L.traps.some((t, i) => Boolean(t.off) !== Boolean(M.traps[i].off)), () => ''); on('tide', L.tide !== M.tide, () => `${L.tide}, host ${M.tide}`);
      if (M.clock >= 0) { const d = Math.abs(L.clock - M.clock); on('office clock', Math.min(d, CYCLE - d) > 1.5 + net.lag, () => `${L.clock?.toFixed(1)}, host ${M.clock.toFixed(1)}`); }
      const memos = (l) => l.memos.map((q) => `${q.id}${q.rev}${q.cert ? 'c' : ''}`).join(' '), shows = (l) => l.shows.map((q) => `${q.id} ${q.done}`).join(', '), blow = (l) => (l.whistle > 0 ? 'whistle' : l.steam > 0 ? 'steam' : 'quiet'); on('memos', memos(L) !== memos(M), () => `${memos(L)}, host ${memos(M)}`); on('exhibits', shows(L) !== shows(M), () => `${shows(L)}, host ${shows(M)}`); on('fuse', L.fuse > 0 !== M.fuse > 0, () => `${L.fuse}, host ${M.fuse}`);
      if (M.psi >= 0) { tally('looks at the pressure'); on('pressure', Math.abs(L.psi - M.psi) > 8 && blow(M) === 'quiet', () => `${L.psi.toFixed(1)}, host ${M.psi.toFixed(1)}`); on('steam', blow(L) !== blow(M), () => `${blow(L)}, host ${blow(M)}`); }
      const heaps = (l) => l.piles.filter(standing).map((o) => `${o.x | 0},${o.y | 0}`), my = heaps(L), its = heaps(M); for (const at of new Set([...my, ...its])) on(`fallen rock:${at}`, my.filter((q) => q === at).length !== its.filter((q) => q === at).length, () => `${at}: [${my.join(' ')}], host [${its.join(' ')}]`); // stone by stone, as they go one after the other
      for (const q of since.keys()) if (q.startsWith(`${k}:on the floor, fallen rock:`) && !my.includes(q.split(':').pop()) && !its.includes(q.split(':').pop())) since.delete(q);
      const job = (t) => (t ? `${t.id} ${Boolean(t.done)}` : ''); on('contract', job(L.task) !== job(M.task), () => `${job(L.task)}, host ${job(M.task)}`); on('quota', (L.quota?.n || 0) !== (M.quota?.n || 0), () => `${L.quota?.n}, host ${M.quota?.n}`);
      const left = (l) => l.sort((x, y) => x - y).join(); on('things on the ground', left([...(M.ground || new Map()).keys()]) !== left(L.items.filter((g) => g.sid && !g.gone).map((g) => g.sid)), () => `${left(L.items.filter((g) => g.sid && !g.gone).map((g) => g.sid))}, host ${left([...(M.ground || new Map()).keys()])}`);
    }
  }
  function sane(P) {
    const { G } = P, { p, hero, level: L } = G, bad = [p.x, p.y, p.life, p.energy, hero.credits, hero.xp, G.S.maxLife].some((v) => !Number.isFinite(v)); if (bad) fault('not a number', `${P.name} ${JSON.stringify([p.x, p.y, p.life, p.energy, hero.credits, hero.xp])}`);
    differ(`${P.name}:inside a wall`, !L.tiles[(p.y | 0) * L.w + (p.x | 0)], 1, () => `${P.name} floor ${L.floor} at ${p.x.toFixed(1)},${p.y.toFixed(1)}, ${P.last || ''}`); if (L.town && p.dead) differ(`${P.name}:dead in town`, true, 2, () => P.name); else since.delete(`${P.name}:dead in town`); if (hero.credits < 0) fault('less than no credits', P.name);
    for (const m of L.mons) if (!Number.isFinite(m.x + m.y + m.life)) { fault('a monster is not a number', m.key); break; }
  }
  /** Something thrown on the ground that everyone grabs at once must end up with exactly one of them. */
  function settleTrades() {
    for (const t of trades) { if (crew.some((P) => P.frozen)) t.at += DT * 15; /* nothing moves while somebody's computer is stuck */ if (t.off || T - t.at < 6 + net.lag * 8 || t.done) continue; t.done = true; let n = 0; for (const P of crew) if (P.G) n += gearOf(P.G.hero).filter((it) => it.name === t.name).length; for (const L of Object.values(H0.G?.levels || {})) for (const g of (L.ground || new Map()).values()) if (g.it.name === t.name) n++; if (n !== 1) fault(n ? 'an item was copied' : 'an item was lost between players', `${t.name}: ${n} of it`); else tally('trades that came out right'); }
  }

  // ---------- what goes wrong ----------
  const troubles = {
    refresh: [0.5, () => { const P = pick(crew.slice(1)); if (here(P)) leave(P, 'refreshes'); }], crash: [0.4, () => { const P = pick(crew.slice(1)); if (here(P)) leave(P, 'crashes'); }],
    freeze: [0.8, () => { const P = pick(crew); if (here(P)) { P.frozen = 1 + Math.random() * 7; tally('short freezes'); } }], sleep: [0.15, () => { const P = pick(crew.slice(1)); if (here(P)) { P.frozen = 13 + Math.random() * 8; tally('long freezes'); for (const t of trades) t.off = true; } }],
    hostfreeze: [0.05, () => { H0.frozen = 14; tally('long host freezes'); for (const t of trades) t.off = true; }], hostreload: [0.07, () => { if (duel) return; const { G } = H0; stocktake(H0); if (G.down) G.payDeath(G.down.lost); G.save(); G.party.close(); tally('host reloads'); for (const t of trades) t.off = true; open(H0, JSON.parse(H0.saved)); H0.owned = ids(H0.G.hero); H0.trip = null; }],
    lag: [0.5, () => { if (net.until) return; Object.assign(net, { lag: 0.4 + Math.random() * 0.8, jitter: 0.4, loss: 0.2, until: T + 6 + Math.random() * 6 }); tally('lag spikes'); }],
    town: [0.9, () => { const P = pick(crew); if (here(P) && !P.trip && !P.G.p.dead && !P.G.level.town && !P.G.level.arena && !P.G.party.going && P.G.hero.beacons) { P.G.openBeacon(); P.trip = { kind: 'town', t: 0 }; tally('trips to town'); } }],
    split: [0.7, () => { const P = pick(crew); if (here(P) && !P.trip && !P.G.p.dead) { P.trip = { kind: 'split', floor: pick([...Array(to - from + 1).keys()].map((i) => from + i)), t: 12 + Math.random() * 20 }; tally('players going off alone'); } }],
    trade: [1.5, () => { const P = pick(crew); if (!here(P) || P.G.p.dead || P.G.level.arena || P.G.party.going) return; const it = rollItem({ ilvl: 9, rarity: 'rare' }); it.known = false; it.name = `Trade ${trades.length + 1}`; P.G.dropItem(it); trades.push({ name: it.name, at: T, floor: P.G.level.floor }); }],
    shift: [0.12, () => { const { G } = H0; if (!here(H0) || duel || G.p.dead || shiftT > T) return; shiftT = T + 60; const o = G.offers(tier)[Math.floor(Math.random() * 3)]; G.enter(0); const same = Math.random() < 0.6; if (same) G.takeJob(tier, o); else G.newShift(tier, o?.rules, o); for (const f of [5, 9, 13, 17]) if (!G.run.lifts.includes(f)) { G.run.lifts.push(f); G.party.tell('lift', f); } tally(same ? 'contracts in the same mine' : 'new shifts'); for (const t of trades) t.off = true; for (const P of crew) P.trip = null; }],
    duel: [0.12, () => { if (duel || crew.some((P) => !here(P) || P.G.p.dead)) return; duel = { phase: 'gather', t: 0 }; }],
  };
  function runDuel() {
    if (!duel) return; duel.t += DT; const all = crew.filter((P) => P.G);
    if (duel.phase === 'gather') { for (const P of all) if (here(P) && !P.G.level.town && !P.G.p.dead && !P.G.party.going) P.G.enter(0); if (duel.t > 4 + net.lag * 6 && all.length > 1 && all.every((P) => here(P) && P.G.level.town && P.G.party.size > 1)) { const by = pick(all); by.G.party.duel('ask', all.filter((P) => P !== by).map(seat)); duel = { phase: 'ask', t: 0, kit: new Map(all.map((P) => [P.G, JSON.stringify([P.G.hero.equip, P.G.hero.stims, P.G.hero.credits])])) }; } else if (duel.t > 20) duel = null; }
    else if (duel.phase === 'ask') { for (const P of all) if (here(P) && P.G.dare && Math.random() < 0.05) { const { id } = P.G.dare; P.G.dare = null; P.G.party.duel('answer', id, Math.random() < 0.9); } if (all.some((P) => P.G.duel)) { for (const P of all) if (!P.G.duel) duel.kit.delete(P.G); duel.phase = 'fight'; duel.t = 0; tally('duels'); } else if (duel.t > 40) duel = null; }
    else if (all.every((P) => !P.G.duel && !P.G.level.arena)) { for (const P of all) if (duel.kit.has(P.G) && JSON.stringify([P.G.hero.equip, P.G.hero.stims, P.G.hero.credits]) !== duel.kit.get(P.G)) fault('a duel cost somebody something', `${P.name} ${JSON.stringify([P.G.hero.stims, P.G.hero.credits])}, was ${duel.kit.get(P.G).slice(-12)}`); duel = null; } else if (duel.t > 200) { fault('a duel that never ended', all.map((P) => `${P.name}:${P.G.duel?.phase}`).join()); duel = null; }
  }

  // ---------- playing ----------
  /** What one player does now. */
  function act(P) {
    const { G } = P, { p } = G; if (G.duel || G.level.arena) { const foe = G.level.mons.find((m) => m.rival !== undefined && alive(m)); return foe ? { move: { x: Math.sign(foe.x - p.x) * 0.7, y: Math.sign(foe.y - p.y) * 0.7 }, held: [true, false, false, false, false, false], aim: { x: foe.x, y: foe.y, target: foe } } : still(G); }
    if (duel && duel.phase !== 'fight') return still(G);
    if (p.dead) { P.downT = (P.downT || 0) + DT; if (P.downT > 9 && G.level.floor) { P.owned = ids(G.hero); const had = P.owned; G.respawn(); P.last = 'after giving up'; const lost = [...had].filter((u) => !ids(G.hero).has(u)); if (lost.length) fault('gear lost by dying', P.name); P.owned = ids(G.hero); P.downT = 0; P.trip = null; tally('gave up and went to town'); } return still(G); }
    P.downT = 0; if (G.party.going) return still(G);
    const body = G.bodies[0]; if (body && !P.trip) { if (body.floor && !G.reachable(body.floor)) { /* a new shift will bring it up */ } else if (G.level.floor !== body.floor) { if ((P.wait = (P.wait || 0) + DT) > 2) { P.wait = 0; G.enter(body.floor); } return still(G); } else { const o = G.level.objs.find((q) => q.type === 'corpse' && q.corpse === body); if (!o) fault('a body that cannot be found', `${P.name} floor ${body.floor}`); else { const at = nearestFree(G.level, o.x, o.y, 0.32) || o; Object.assign(p, { x: at.x, y: at.y, safe: 2 }); G.interact(o); if (G.bodies.includes(body)) tidy(P); else tally('bodies recovered'); P.last = 'after getting their body back'; } } }
    if (P.trip?.kind === 'town') { P.trip.t += DT; const mine = G.level.objs.find((o) => o.type === 'portal' && o.seat === G.me); if (G.level.floor && P.trip.t > 1) { if (mine) G.interact(mine); else P.trip = null; } else if (G.level.town && P.trip.t > 7) { if (mine) G.interact(mine); P.trip = null; } return still(G); }
    const want = P.trip?.kind === 'split' ? P.trip.floor : goal.floor; if (P.trip && (P.trip.t -= DT) <= 0) P.trip = null;
    if (G.level.floor !== want && (P !== H0 || !duel)) { if ((P.wait = (P.wait || 0) + DT) > 0.8) { P.wait = 0; if (G.reachable(want)) G.enter(want, 'start'); else goal.t = 1e9; } return still(G); }
    for (const g of G.level.items) if (g.sid && !g.gone && g.t > 0.4 && T > (P.grabT || 0)) { P.grabT = T + 0.7; Object.assign(p, { x: g.x, y: g.y }); G.pickUp(g); P.last = 'after picking up something from a friend'; }
    const fallen = crew.find((Q) => Q !== P && Q.G?.p.dead && Q.G.level.floor === G.level.floor), lead = crew.find((Q) => Q !== P && here(Q) && !Q.G.p.dead && Q.G.level.floor === G.level.floor && Q.i < P.i); return think(G, P.mind, DT, fallen?.G.p || lead?.G.p || null) || still(G);
  }

  H0.mind = { ...newMind(), manage: () => { stocktake(H0); if (!duel) tidy(H0); } }; open(H0, createHero(H0.name, H0.cls)); dress(H0.G, floorLevel(from, tier)); H0.owned = ids(H0.G.hero); crew.slice(1).forEach((P, i) => { P.back = 0.5 + i * 8; }); // they turn up one after the other
  const t0 = performance.now();
  for (let n = 0; T < minutes * 60; n++) {
    T += DT; for (const l of lines) { l.carry(); if (l.A.closed && l.B.closed && !l.ends.some((e) => e.post.length)) { bytes += l.ends[0].sure + l.ends[0].fast + l.ends[1].sure + l.ends[1].fast; lines.delete(l); } } if (net.until && T > net.until) { Object.assign(net, rest, { until: 0 }); calmT = T + 8; }
    for (const P of crew) {
      if (P.frozen > 0) { P.frozen = Math.max(0, P.frozen - DT); if (P.frozen) continue; since.clear(); }
      if (!P.G) { if (P.line && !P.line.B.closed && P.asked !== undefined && P.hero) { joining(P); if (P.G) P.hero = null; else continue; } else { if (T > P.back && H0.G && !H0.frozen) knock(P); continue; } }
      if (P.over) { tally(`sent home: ${P.over}`); for (const t of trades) t.off = true; /* one that was changing hands may be in both places, which beats losing it */ stocktake(P); if (P.G.p.dead) P.G.revive(); P.G.save(); const had = ids(P.G.hero), own = new Game(P.G.hero, ui(P)); if ([...had].some((u) => !ids(own.hero).has(u))) fault('gear lost on being sent home', P.name); own.save(); P.G = null; P.line = null; P.over = null; P.trip = null; P.back = T + 2 + Math.random() * 4; continue; }
      const s = performance.now(), level = P.G.level; try { P.G.update(DT, act(P)); } catch (e) { fault(`error: ${e.message}`, `${P.name} ${String(e.stack).split('\n').slice(1, 4).map((l) => l.trim().replace(/\(?file:.*\/(src|tools)\//, '($1/')).join(' < ')}`); } const ms = performance.now() - s; if (T > 5 && P.G?.level === level) slow.push(ms);
      if (P.G) { sane(P); if (n % 30 === P.i) { stocktake(P); if (!duel) tidy(P); if (P.G.level.town && !duel) restock(P.G); if (P.G.hero.beacons < 2) P.G.hero.beacons = 2; } }
    }
    if (n % 15 === 0) { compare(); settleTrades(); } runDuel();
    for (const [k, [rate, fn]] of Object.entries(troubles)) if (T > 25 && (!only || only.includes(k)) && chance(rate)) { try { fn(); } catch (e) { fault(`error in ${k}: ${e.message}`, String(e.stack).split('\n').slice(1, 4).map((l) => l.trim().replace(/\(?file:.*\/(src|tools)\//, '($1/')).join(' < ')); } }
    // On to the next floor when this one is clear, or after a while
    if (H0.G && !duel) { const L = H0.G.levels[goal.floor]; goal.t += DT; if (goal.t > 75 || (L && goal.t > 12 && !L.mons.some((m) => alive(m) && !m.vault))) { tally('floors played'); if (L && !L.mons.some((m) => alive(m) && !m.vault)) tally('floors cleared'); goal.floor = goal.floor >= to ? from : goal.floor + 1; goal.t = 0; for (const P of crew) if (P.G && P.G.hero.level < floorLevel(goal.floor, tier)) { stocktake(P); const lv = floorLevel(goal.floor, tier); if (P.G.level.floor !== goal.floor && !P.G.duel && !P.G.p.dead) outfit(P, lv); } } }
  }
  for (const l of lines) bytes += l.ends[0].sure + l.ends[0].fast + l.ends[1].sure + l.ends[1].fast; slow.sort((x, y) => x - y);
  return { steps, seed, players, floors: `${from}-${to}`, tier, minutes, faults: Object.fromEntries([...faults].sort((x, y) => y[1].n - x[1].n)), count, kbPerSecond: +(bytes / 1024 / T).toFixed(1), slowestMs: +(slow.at(-1) || 0).toFixed(1), usualMs: +(slow[slow.length >> 1] || 0).toFixed(2), most: +(slow[Math.floor(slow.length * 0.999)] || 0).toFixed(1), took: +((performance.now() - t0) / 1000).toFixed(1), memory: Math.round(process.memoryUsage().heapUsed / 1e6) };
}

if (process.argv[1]?.endsWith('stress.mjs')) {
  const [, file, a, ...r] = process.argv;
  if (a === '--one') console.log(JSON.stringify(session({ seed: +r[0], players: +r[1], from: +r[2], to: +r[3], tier: +r[4], minutes: +r[5], only: r[6]?.split(',') })));
  else {
    const players = +a || 3, minutes = +r[0] || 8, tiers = +r[1] || 4, exec = promisify(execFile), parts = []; for (let t = 1; t <= tiers; t++) for (const from of [1, 5, 9, 13, 17]) parts.push([(+r[2] || 0) + t * 100 + from, players, from, from + 3, t, minutes]);
    const queue = [...parts], out = []; await Promise.all(Array.from({ length: Math.max(1, Math.min(7, availableParallelism() - 2)) }, async () => { for (let p; (p = queue.shift());) try { out.push(JSON.parse((await exec(process.execPath, [file, '--one', ...p], { maxBuffer: 1e8 })).stdout)); } catch (e) { out.push({ floors: `${p[2]}-${p[3]}`, tier: p[4], faults: { [`stopped: ${String(e.stderr || e).slice(-400)}`]: { n: 1, first: '' } }, count: {} }); } }));
    const all = {}, total = {}; for (const o of out) { for (const [k, f] of Object.entries(o.faults)) { const q = all[k] ||= { n: 0, parts: 0, first: `[seed ${o.seed}, floors ${o.floors}, level ${o.tier}] ${f.first}` }; q.n += f.n; q.parts++; } for (const [k, v] of Object.entries(o.count)) total[k] = (total[k] || 0) + v; }
    console.log(`${players} players, ${out.length} sessions, ${out.reduce((s, o) => s + (o.minutes || 0), 0)} minutes of play`); console.table(total); console.log(`network ${Math.max(...out.map((o) => o.kbPerSecond || 0))} KB a second at most, usual step ${Math.max(...out.map((o) => o.usualMs || 0))} ms, 999 in 1000 under ${Math.max(...out.map((o) => o.most || 0))} ms, slowest session took ${Math.max(...out.map((o) => o.took || 0))} s, memory ${Math.max(...out.map((o) => o.memory || 0))} MB`);
    for (const o of out) for (const s of (o.steps || []).slice(0, 2)) console.log(`sent again, seed ${o.seed}: ${s}`);
    for (const [k, f] of Object.entries(all).sort((x, y) => y[1].n - x[1].n)) console.log(`FAULT ${k}: ${f.n} times in ${f.parts} sessions. First: ${f.first}`); if (!Object.keys(all).length) console.log('No faults.'); process.exit(Object.keys(all).length ? 1 : 0);
  }
}
