// Duels between teammates, in an arena of their own.
// Each opponent has a stand-in among the arena's monsters, so every skill, drone and turret can hit them with the same rules.
// A hit on a stand-in is sent to that player, and their own computer works out what it does. src/net/referee.js, on the host, decides who is in and who has won.
import { ARENA } from './mapgen.js';
import { nearestFree } from './path.js';
import { hurtPlayer, hurtPet } from './combat.js';
import { autoPlace } from './grid.js';
import { MELEE_TYPES } from '../data/bases.js';
import { flash, ring, burst } from './fx.js';
import { sfx } from '../core/audio.js';
import * as K from '../net/pack.js';
import { SEATS } from '../net/digits.js';

/** count: seconds before a duel starts. rest: seconds between the last hit and the trip home. scale: how much of a normal hit reaches another player. machines: how much of that an Engineer's machines do, since they never miss. wreck: how much lands on a machine. cap: the most of your life one hit can take. supplies: stims and energy cells each player gets. */
export const DUEL = { count: 3, rest: 4.5, limit: 150, ask: 25, scale: 0.35, machines: 0.5, wreck: 1, cap: 0.25, supplies: 2 };
const KIT = ['stims', 'cells', 'beacons', 'scans'], HUES = { bell: '#ffd27a', win: '#ffe45c', out: '#ff9a8a', info: '#9fe8ff' };

export const nameOf = (G, seat) => (seat === G.me ? G.hero.name : G.party?.team.get(seat)?.hero.name || 'Someone');
export const names = (G, seats) => { const l = seats.map((s) => (s === G.me ? 'you' : nameOf(G, s))); return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] || ''; };
export const fighting = (G) => G.duel?.phase === 'fight' && !G.p.dead;

/** Places the stand-ins where your opponents and their machines are. */
export function standIns(G) {
  const L = G.level, D = G.duel, old = new Map(L.mons.map((m) => [m.key, m])), list = [];
  const put = (key, a, body, r, size, pid) => {
    const m = old.get(key) || { key, rival: a.seat, pid, name: nameOf(G, a.seat), lvl: a.hero.level, r, res: {}, mods: [], elite: 0, state: 'chase', stun: 0, frozen: 0, slow: 0, flash: 0, dmgK: 1, maxLife: 100, def: { name: 'Duelist', title: '', look: 'rival', blood: pid ? '#ffc46b' : '#b3262a', machine: Boolean(pid), size, speed: 0 } };
    list.push(Object.assign(m, { x: body.x, y: body.y, life: body.dead || body.life <= 0 ? 0 : Math.max(0.01, body.life * 100), hidden: D?.phase !== 'fight' }));
  };
  for (const a of G.allies) if (D?.seats.includes(a.seat)) {
    put(`p${a.seat}`, a, a.p, a.p.r, 1, 0);
    for (const t of a.pets) if (!t.untargetable && !t.fly) put(`${a.seat}:${t.pid}`, a, t, t.r, 0.8, t.pid);
  }
  L.mons = list;
}

/** Weapons that hit from close by. A Hewer can brace against those. */
const CLOSE = [...MELEE_TYPES, 'tool', 'fist'];
/** Another player has hit you or one of your machines. kind: 0 a direct hit, 1 a blast, 2 damage over time or thorns. */
export function struck(G, [from, pid, dmg, kind, slow]) {
  if (!fighting(G) || !G.level.arena || from === G.me || !G.duel.seats.includes(from) || G.duel.out.has(from)) return;
  const hit = K.cleanDmg(dmg); for (const e in hit) hit[e] *= pid ? DUEL.wreck : DUEL.scale; // machines break as easily as they would in the mine
  const m = G.level.mons.find((q) => q.key === `p${from}`) || null; G.live(true); G.spot = G.p;
  if (pid) { const t = G.pets.find((q) => q.pid === pid && q.life > 0); if (t) hurtPet(G, t, hit); } else {
    hurtPlayer(G, hit, m, { area: kind === 1, dot: kind === 2, shot: !CLOSE.includes(G.allies.find((a) => a.seat === from)?.S?.weapon.type), cap: DUEL.cap }); if (slow && !G.p.dead && !(G.p.barrier > 0)) G.p.chill = Math.max(G.p.chill, 0.8);
  }
  G.live(false);
}

/** You are out of the duel. It costs nothing, even for a Hardcore character. */
export function knockedOut(G, by) {
  const { p } = G; Object.assign(p, { dead: true, life: 0, act: null, dash: null, intent: null, path: null, barrier: 0, stimT: 0, cellT: 0, chill: 0, buffs: [], rv: 0 });
  burst(G, p.x, p.y, '#b3262a', 30, { up: 120 }); sfx('death'); G.shake = 10; G.rumble(1, 1, 400); G.pets.forEach((t) => { t.life = 0; }); G.refresh();
  G.party?.duel('out', G.duel?.id || 0, by?.rival ?? -1);
}

/** News from the referee. */
export function news(G, [what, ...d]) {
  const list = (v) => (Array.isArray(v) ? v.slice(0, SEATS).map((s) => K.int(s, 0, SEATS - 1)) : []);
  switch (what) {
    case 'asked': {
      const id = K.int(d[0], 0, 1e9), by = K.int(d[1], 0, SEATS - 1), seats = list(d[2]); if (G.p.dead || G.duel) { G.party.duel('answer', id, false); break; }
      G.dare = { id, by, seats, t: DUEL.ask }; sfx('bell'); G.rumble(0.4, 0.4, 200); break;
    }
    case 'waiting': G.wait = { id: K.int(d[0], 0, 1e9), seats: list(d[1]), yes: list(d[2]), no: list(d[3]), t: G.wait?.t ?? DUEL.ask }; break;
    case 'off': { const why = K.text(d[0], 80); if (why && (G.dare || G.wait)) G.message(why, HUES.out); G.dare = G.wait = null; break; }
    case 'start': begin(G, K.int(d[0], 0, 1e9), list(d[1]), K.int(d[2], 0, 2 ** 31)); break;
    case 'fell': { const seat = K.int(d[0], 0, SEATS - 1), by = K.int(d[1], -1, SEATS - 1); if (!G.duel) break; G.duel.out.add(seat); G.message(by >= 0 && by !== seat ? `${nameOf(G, by)} knocked out ${nameOf(G, seat)}` : `${nameOf(G, seat)} is out`, HUES.out); break; }
    case 'won': {
      const seat = K.int(d[0], -1, SEATS - 1), wins = K.int(d[1], 0, 999), late = d[2] === true; if (seat >= 0) G.wins[seat] = wins; const D = G.duel, who = seat < 0 ? '' : nameOf(G, seat);
      if (!D) { G.message(seat < 0 ? 'The duel ended in a draw' : `${who} won the duel`, HUES.info); break; }
      Object.assign(D, { phase: 'over', t: DUEL.rest, winner: seat }); sfx('bell'); G.level.projs = []; G.level.areas = [];
      G.banner(seat < 0 ? 'A Draw' : seat === G.me ? 'You Win' : `${who} Wins`, late ? 'Time is up. Most life left wins.' : 'Back to town in a moment', seat === G.me ? HUES.win : HUES.bell);
      if (seat === G.me) { sfx('level'); ring(G, G.p.x, G.p.y, 3, HUES.win, 0.8, { thick: true, as: 'glad' }); flash(G, G.p.x, G.p.y, 3.4, '#ffe9a0', 0.7); } break;
    }
    default:
  }
  G.ui.duel?.(what); G.ui.changed?.();
}

/** Everyone who said yes goes to a new arena at the same time, rested and ready. */
function begin(G, id, seats, seed) {
  const { p, hero } = G; G.dare = G.wait = null; G.pit = seed; delete G.levels[ARENA];
  if (!seats.includes(G.me)) { G.message(`${names(G, seats)} are dueling`, HUES.info); return; }
  if (p.dead) { G.party.duel('out', id, -1); return; }
  // Taken from the mine: a free beacon marks the place, so you can walk straight back
  if (!G.level.town && !G.level.arena) G.setPortal(G.me, { floor: G.level.floor, x: p.x, y: p.y, name: hero.name });
  G.duel = { id, seats, phase: 'count', t: DUEL.count + 0.6, out: new Set(), tick: 9, bag: [], kit: Object.fromEntries(KIT.map((k) => [k, hero[k]])) };
  hero.stims = hero.cells = DUEL.supplies; ready(G); const L = G.floorAt(ARENA), a = (seats.indexOf(G.me) / seats.length) * 6.2832 + 0.785, at = { x: L.start.x + Math.cos(a) * L.ring, y: L.start.y + Math.sin(a) * L.ring };
  G.enter(ARENA, nearestFree(L, at.x, at.y, 0.35) || at); p.face = a + Math.PI;
}
const ready = (G) => { const { p } = G; Object.assign(p, { dead: false, rv: 0, buffs: [], barrier: 0, stimT: 0, cellT: 0, chill: 0, cds: {}, act: null, dash: null }); G.refresh(); p.life = G.S.maxLife; p.energy = G.S.maxEnergy; };

/** Supplies used in a duel come back. */
export function giveBack(G) { const D = G.duel; if (!D) return; Object.assign(G.hero, D.kit); G.duel = null; for (const it of D.bag) if (!autoPlace(G.hero.inv, it)) G.dropItem(it); }
export function goHome(G) {
  const D = G.duel; if (!D) return; const bag = D.bag; D.bag = []; giveBack(G); ready(G); G.pets = [];
  G.enter(0, { x: 19.5, y: 22 }); delete G.levels[ARENA]; for (const it of bag) if (!autoPlace(G.hero.inv, it)) G.dropItem(it); G.save();
}

export function tickDuel(G, dt) {
  if (G.dare && (G.dare.t -= dt) <= 0) { G.dare = null; G.ui.changed?.(); } if (G.wait) G.wait.t -= dt;
  const D = G.duel; if (!D) return; D.t -= dt;
  if (D.phase === 'count') {
    const n = Math.ceil(D.t); if (n !== D.tick && n <= DUEL.count) { D.tick = n; if (n > 0) { G.banner(String(n), `Against ${names(G, D.seats.filter((s) => s !== G.me))}`, HUES.bell); sfx('ui'); } }
    if (D.t <= 0) { D.phase = 'fight'; G.banner('Fight', '', '#ff8a5c'); sfx('bell'); }
  } else if (D.phase === 'over' && D.t <= 0) goHome(G);
}
