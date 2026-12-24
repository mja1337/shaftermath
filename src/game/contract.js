// How contract jobs play: what is placed on each floor, how it gets done, and what it pays. The jobs themselves are in data/contracts.js.
// A floor with something to do on it has L.task:
//   id  the job    at  the thing itself, one of L.objs    k  how far along: 0 to 1 for a pump, tiles rolled for a cart    on  it has been started
//   hold  why it is waiting ('far': nobody close enough, 'foe': something is attacking)    done    quiet  no guard has woken yet
// In co-op the host's browser decides all of this, and the others are told.
import { jobText, PUMP, CART, BOX, finished, jobFloors } from '../data/contracts.js';
import { GLOW, NOTICE } from '../data/senses.js';
import { CROWD, MONSTERS } from '../data/monsters.js';
import { flowField, hasLOS, isFree, nearestFree } from './path.js';
import { makeMonster, locals, movers } from './monsters.js';
import { rollItem, makeChip } from './items.js';
import { CHIPS } from '../data/named.js';
import { hear, calm } from './senses.js';
import { nth } from '../data/depth.js';
import { clockText } from '../data/daily.js';
import { overLine } from './overtime.js';
import { clockLine } from './office.js';
import { motionLine } from './staff.js';
import { alive } from './combat.js';
import { burst, flash, ring, smoke } from './fx.js';
import { sfx } from '../core/audio.js';
import { RNG, rng, dist, clamp } from '../core/util.js';

export const HOLDS = ['', 'far', 'foe'];

// ---------- placing ----------

/** Puts the job's things on a freshly dug floor. It has its own dice, so a mine has the same shape with or without a contract. */
export function placeJob(L, run) {
  const job = run.job; if (!job || !jobFloors(job).includes(L.floor)) return;
  const r = new RNG((run.seed ^ Math.imul(L.floor + 7, 0x85ebca6b)) >>> 0), T = L.task = { id: job.id, at: null, k: 0, on: false, hold: '', done: job.done.includes(L.floor), quiet: true, wave: 0, beat: 0 };
  PLACE[job.id](L, r, T);
}
const add = (L, type, x, y, o) => { const ob = { type, x: x + 0.5, y: y + 0.5, r: 0.45, ...o }; if (ob.solid) L.block[y * L.w + x] = 1; L.objs.push(ob); return ob; };
const DOORS = ['lift', 'up', 'down', 'sealed', 'crack'];
/** True if something can stand here without being in anyone's way: open on all sides, and clear of doors and hazards. */
function roomy(L, x, y) {
  for (let j = y - 1; j <= y + 1; j++) for (let i = x - 1; i <= x + 1; i++) if (!L.tiles[j * L.w + i] || L.block[j * L.w + i]) return false;
  const far = (o, d) => Math.hypot(o.x - x - 0.5, o.y - y - 0.5) > d;
  return L.objs.every((o) => !DOORS.includes(o.type) || far(o, 2.9)) && L.traps.every((o) => far(o, o.r + 0.9));
}
const spotsIn = (L, o) => { const out = []; for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) if (roomy(L, x, y)) out.push([x, y]); return out; };
/** The spot nearest the middle of a room, or null. */
const middle = (L, o, r) => { const c = r.next(); return spotsIn(L, o).map(([x, y]) => [Math.hypot(x - o.cx, y - o.cy) + ((x * 7 + y * 13 + c * 97) % 5) * 0.2, x, y]).sort((a, b) => a[0] - b[0])[0]?.slice(1) || null; };
/** Rooms worth going to, furthest from the way in first choice. If every one of them is full, anywhere will do. */
function rooms(L, r, ok = () => true) {
  const from = flowField(L, L.start.x, L.start.y, null, 400), free = L.rooms.filter((o) => !o.role), d = (o) => from[o.cy * L.w + o.cx];
  return [...r.shuffle(free.filter((o) => d(o) > 13 && ok(o))), ...r.shuffle(free.filter((o) => !(d(o) > 13 && ok(o)))), ...L.rooms.filter((o) => o.role && o.role !== 'start' && o.role !== 'boss')];
}

const PLACE = {
  pumps(L, r, T) {
    for (const o of rooms(L, r)) { const s = middle(L, o, r); if (s) { T.at = add(L, 'pump', ...s, { solid: true, r: 0.7, seed: r.next(), on: T.done }); break; } }
    if (T.done) T.k = 1;
  },
  /** The cart waits in a far room. Its track is worked out from the lift backwards, keeping straight, off hazards and out of anyone's den. */
  cart(L, r, T) {
    const lift = L.objs.find((o) => o.type === 'lift'), track = tracks(L, lift), good = [], short = [], long = [];
    for (const o of rooms(L, r)) { const s = middle(L, o, r), t = s && track(...s); if (t) (t.length <= 16 ? short : t.length > CART.longest ? long : good).push(t); }
    T.track = good.sort((a, b) => b.length - a.length)[r.int(0, Math.min(2, Math.max(0, good.length - 1)))] || long.sort((a, b) => a.length - b.length)[0] || short.sort((a, b) => b.length - a.length)[0];
    for (const [x, y] of T.track) L.kind[y * L.w + x] = 2;
    T.k = T.done ? T.track.length - 1 : 0; T.at = add(L, 'haul', ...T.track[0], { r: 0.5, seed: r.next() }); roll(T);
  },
  /** The box and its guards. Of all the places that fit, it takes the one that is easiest to sneak up on: dark, with the guards well off the way in. */
  boxes(L, r, T) {
    if (T.done) return;
    const way = wayIn(L), size = (o) => o.w * o.h, order = rooms(L, r, (o) => size(o) >= 70); let best = null;
    for (const [n, o] of order.entries()) {
      if (n > 5 && best) break; // six rooms is plenty to choose from, unless none of them had space for the guards
      for (const [x, y] of r.shuffle(spotsIn(L, o)).slice(0, 14)) { const path = way(x, y).slice(0, 14).map((q) => ({ ...q, seen: 1.3 + (lit(L, q) ? NOTICE.glow : NOTICE.dark) })); for (let i = 0; i < 8; i++) {
        const a = i * 0.7854, d = BOX.gap + 1.5, p = { x: x + 0.5 + Math.cos(a) * d, y: y + 0.5 + Math.sin(a) * d }; if (!isFree(L, p.x, p.y, 0.42) || !hasLOS(L, x + 0.5, y + 0.5, p.x, p.y)) continue;
        const safe = Math.min(...path.map((q) => Math.hypot(q.x - p.x, q.y - p.y) - q.seen)), v = Math.min(safe, 0.6) + r.next() * 0.2;
        if (!best || v > best.v) best = { v, safe, x, y, p, o };
      } }
      if (best?.safe > 0.3) break;
    }
    if (!best) { for (const o of order) { const s = middle(L, o, r); if (s) { best = { x: s[0], y: s[1], o }; break; } } }
    T.at = add(L, 'box', best.x, best.y, { solid: true, r: 0.45, seed: r.next() }); T.safe = best.safe; best.o.quiet = true; // nobody but the guards sleeps in this room
    if (best.p) L.post = { ...best.p, box: T.at };
  },
};
const lit = (L, p) => L.objs.some((o) => GLOW[o.type] && Math.hypot(o.x - p.x, o.y - p.y) < GLOW[o.type] && hasLOS(L, o.x, o.y, p.x, p.y));
/** The tiles between a spot and the way down from the last floor, nearest first. */
function wayIn(L) {
  const f = flowField(L, L.start.x, L.start.y, null, 400), W = L.w;
  return (x, y) => {
    const out = [{ x: x + 0.5, y: y + 0.5 }]; let at = Infinity;
    for (let n = 0; n < 40; n++) { let next = null; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const v = f[(y + j) * W + x + i]; if ((i || j) && v >= 0 && v < at) { at = v; next = [x + i, y + j]; } } if (!next) break; [x, y] = next; out.push({ x: x + 0.5, y: y + 0.5 }); }
    return out;
  };
}
/** Works out the best track from anywhere to the lift. Returns (x, y) => [[x, y], ...] ending beside the lift, or null. */
function tracks(L, lift) {
  const W = L.w, N = W * L.h, free = (x, y) => L.tiles[y * W + x] && !L.block[y * W + x], lx = lift.x | 0, ly = lift.y | 0, cost = new Int32Array(N * 4).fill(1e9), from = new Int32Array(N * 4).fill(-1), STEP = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const den = L.rooms.find((o) => o.role === 'den'), dear = new Uint8Array(N);
  for (const t of L.traps) for (let y = Math.floor(t.y - t.r); y <= t.y + t.r; y++) for (let x = Math.floor(t.x - t.r); x <= t.x + t.r; x++) dear[y * W + x] = 12;
  if (den) for (let y = den.y - 1; y <= den.y + den.h; y++) for (let x = den.x - 1; x <= den.x + den.w; x++) dear[y * W + x] = 10;
  const line = [], put = (c, i, d, p) => { const s = i * 4 + d; if (c >= cost[s]) return; cost[s] = c; from[s] = p; (line[c] ||= []).push(s); };
  for (const gap of [2, 1]) { STEP.forEach(([dx, dy], d) => { let ok = true; for (let g = 1; g <= gap; g++) ok &&= free(lx + dx * g, ly + dy * g); if (ok) put(gap === 2 ? 0 : 6, (ly + dy * gap) * W + lx + dx * gap, d, -1); }); }
  for (let c = 0; c < line.length; c++) for (const s of line[c] || []) {
    if (cost[s] !== c) continue; const i = s >> 2, x = i % W, y = (i / W) | 0;
    STEP.forEach(([dx, dy], d) => { if (!free(x + dx, y + dy) || Math.abs(d - (s & 3)) === 2) return; const j = i + dy * W + dx; put(c + (L.kind[j] === 2 ? 2 : 3) + (d === (s & 3) ? 0 : 6) + dear[j], j, d, s); });
  }
  return (x, y) => {
    let s = [0, 1, 2, 3].map((d) => (y * W + x) * 4 + d).sort((a, b) => cost[a] - cost[b])[0]; if (cost[s] >= 1e9) return null;
    const out = []; for (; s >= 0; s = from[s]) { const i = s >> 2; out.push([i % W, (i / W) | 0]); } return out.length > 1 ? out : null;
  };
}

// ---------- playing ----------

/** Puts the cart where its track says. far: how many tiles it has rolled. */
export function roll(T, far = T.k) {
  const t = T.track, end = t.length - 1, k = clamp(far, 0, end), i = Math.min(end - 1, Math.floor(k)), [a, b] = [t[i], t[i + 1]], f = k - i;
  Object.assign(T.at, { x: a[0] + 0.5 + (b[0] - a[0]) * f, y: a[1] + 0.5 + (b[1] - a[1]) * f, face: Math.atan2(b[1] - a[1], b[0] - a[0]) });
}
/** How far along the floor's task is, from 0 to 1. */
export const progress = (T) => (T.done ? 1 : T.track ? T.k / (T.track.length - 1) : T.k);
/** The colour of its light: amber until someone starts it, blue while it runs, green once it is done. */
export const jobHue = (L, o) => (L.task?.done ? '#7dffb0' : L.task?.on && o === L.task.at ? '#6fd8ff' : '#ffb347');
/** True if using it would do something. */
export const wanted = (o) => (o.type === 'pump' ? !o.on : o.type === 'box');

/** One step of the floor's task. Only where the monsters are decided. Returns true when that finishes it. */
export function tickJob(G, dt) {
  const T = G.level.task; if (!T || T.done || !T.at) return false;
  const was = `${T.on}${T.hold}`; G.spot = T.at; STEP[T.id](G, T, T.at, dt); T.ask = false;
  if (`${T.on}${T.hold}` !== was || T.done || (T.on && (T.tell = (T.tell || 0) - dt) <= 0)) { T.tell = 0.15; G.wire?.('task', T.k, T.on, HOLDS.indexOf(T.hold), T.done, T.quiet); }
  if (T.done) { const { x, y } = T.at; settle(G, T); ring(G, x, y, 2.6, '#7dffb0', 0.8, { thick: true }); flash(G, x, y, 2.6, '#7dffb0', 0.5); sfx('job_step', undefined, 1, T.at); }
  return T.done;
}
/** Loud enough to wake the neighbours, every other beat. */
const beat = (G, T, dt, gap, name, reach) => { if ((T.beat -= dt) > 0) return; T.beat = gap; T.n = (T.n || 0) + 1; sfx(name, progress(T), 1, T.at); if (T.n % 2) hear(G, T.at.x, T.at.y, reach); };
const waves = (G, T, at) => { if (T.wave < at.length && progress(T) >= at[T.wave]) { T.wave++; ambush(G, T.at); } };

const STEP = {
  pumps(G, T, o, dt) {
    if (T.ask && !T.on) { T.on = o.on = true; sfx('pump_start', undefined, 1, o); G.shout(jobText(G.run.job).begin, 'Stay close and keep them off you', '#6fd8ff'); }
    if (!T.on) return;
    T.hold = G.crew.some((p) => dist(p, o) < PUMP.near) ? '' : 'far'; if (T.hold) return;
    T.k = Math.min(1, T.k + dt / PUMP.time); beat(G, T, dt, 1, 'pump', PUMP.noise); waves(G, T, PUMP.waves); T.done = T.k >= 1;
  },
  cart(G, T, o, dt) {
    const hands = G.crew.filter((p) => dist(p, o) < CART.near).length, end = T.track.length - 1;
    T.hold = !hands ? 'far' : G.level.mons.some((m) => alive(m) && !calm(m) && dist(m, o) < CART.clear) ? 'foe' : ''; if (T.hold) return;
    if (!T.on) { T.on = true; G.shout(jobText(G.run.job).begin, 'Stay beside it all the way to the lift', '#ffb347'); }
    T.k = Math.min(end, T.k + (CART.speed + CART.extra * (hands - 1)) * dt); roll(T); beat(G, T, dt, 0.8, 'cart_roll', CART.noise); waves(G, T, CART.waves); T.done = T.k >= end;
  },
  boxes(G, T) {
    if (T.quiet && G.level.mons.some((m) => m.post && !calm(m))) T.quiet = false;
    if (T.ask) T.done = true;
  },
};
/** A few of them dig their way up around the job. They have already noticed you. */
function ambush(G, at) {
  const L = G.level, key = rng.weighted(movers(locals(L.floor))).key, n = rng.int(...MONSTERS[key].pack) + Math.round((G.crew.length - 1) * CROWD.adds * 0.5); let up = 0;
  for (let i = 0; i < 60 && up < n; i++) {
    const a = rng.range(0, 6.28), d = rng.range(3.4, 6.5), s = nearestFree(L, at.x + Math.cos(a) * d, at.y + Math.sin(a) * d, 0.42, 1);
    if (!s || !hasLOS(L, s.x, s.y, at.x, at.y) || G.crew.some((p) => dist(p, s) < 2.4)) continue;
    const m = makeMonster(key, L.mlvl, s.x, s.y); Object.assign(m, { state: 'chase', cd: rng.range(0.6, 1.4), xp: m.xp * 0.6, loot: m.loot * 0.6 }); L.born.push(m); up++;
    burst(G, s.x, s.y, '#6b5a48', 12, { up: 90 }); smoke(G, s.x, s.y, 2, '#6b6154');
  }
  if (up) { sfx('rock_break', undefined, 1, at); G.shake = Math.max(G.shake, 3); G.wire?.('shake', 3); }
}

/** Leaves everything as it should be once it is finished, for each player on the floor. */
function settle(G, T) {
  const o = T.at, L = G.level; T.k = T.track ? T.track.length - 1 : 1; T.hold = '';
  if (o.type === 'pump') o.on = true; if (o.type === 'haul') roll(T);
  if (o.type === 'box') { G.clearProp(o); if (T.quiet && G.here) { const n = Math.round((60 + L.mlvl * 22) * rng.range(0.9, 1.1)); G.message('Nobody noticed a thing. There is a bonus for that', '#ffd76a'); G.scatter([1, 2, 3].map(() => ({ kind: 'credits', n: Math.ceil(n / 3) })), o.x, o.y); } }
}
/** News of the task from the host. */
export function heedJob(G, [k, on, hold, over, quiet]) {
  const T = G.level.task; if (!T?.at || T.done) return;
  Object.assign(T, { k: clamp(k, 0, T.track ? T.track.length - 1 : 1), on: Boolean(on), hold: HOLDS[hold] || '', quiet: Boolean(quiet) }); if (T.at.type === 'pump') T.at.on = T.on;
  if (over) { T.done = true; settle(G, T); }
}
/** Rolls the cart smoothly between news. For those who joined. */
export function glideJob(L, dt) { const T = L.task; if (!T?.track || !T.at) return; T.seen = (T.seen ?? T.k) + (T.k - (T.seen ?? T.k)) * Math.min(1, dt * 7); roll(T, T.seen); }

// ---------- words and pay ----------

/** Why nothing is happening, in a few words. */
export const HOLD_TEXT = { pumps: { far: 'Stay close' }, cart: { far: 'Stand beside it', foe: 'Clear them off first' } };
/** The line under the map: what to do next, with the time on a daily shift, and in Head Office how long until the lights change. Empty if there is nothing to say. */
export function jobLine(G) {
  const { run, level: L } = G; if (L.arena) return ''; const daily = run.daily && (run.finish ? `Daily shift done in ${clockText(run.finish)}` : clockText(run.clock)), line = nth(L.floor) ? overLine(L) : run.finish ? '' : taskLine(G);
  return [daily, motionLine(L) || clockLine(L), line].filter(Boolean).join(' · ');
}
function taskLine(G) {
  const job = G.run.job, T = G.level.task; if (!job) return '';
  const J = jobText(job), floors = jobFloors(job), n = `${job.done.length}/${floors.length}`; if (finished(job)) return G.run.daily && !G.run.cleared.foreman ? 'Contract done. Now the Foreman' : 'Contract done. Dot in town has your pay';
  if (T && !T.done) { const pct = `${Math.floor(progress(T) * 100)}%`, wait = T.on && HOLD_TEXT[T.id]?.[T.hold]; return `${n} · ${T.on && T.id !== 'boxes' ? `${J.thing} ${pct}` : J.find}${wait ? `. ${wait}` : ''}`; }
  return `${J.short} ${n}. Next: floor ${floors.find((f) => !job.done.includes(f))}`;
}

/** One of the five best kinds of chip that turn up at this level. */
export const goodChip = (lvl, r = rng) => makeChip(r.weighted(CHIPS.filter((c) => c.lvl <= lvl + 4).slice(-5)).id);
/** What a finished contract drops, rolled when it is collected. @param e { pay, big, lvl } */
export function payDrops(e, r = rng) {
  const { lvl, big } = e, out = [], item = (rarity) => out.push({ kind: 'item', it: rollItem({ ilvl: lvl + 3, rarity, r }) });
  if (e.pay === 'cash') { const n = 3 * (55 + lvl * 24 + lvl ** 1.7 * 3) * (big ? 1.5 : 1) * r.range(0.92, 1.08); for (let i = 0; i < 6; i++) out.push({ kind: 'credits', n: Math.ceil(n / 6) }); }
  if (e.pay === 'gear') for (let i = 0; i < (big ? 5 : 3); i++) { const q = r.next(); item(q < 0.08 ? 'unique' : q < 0.22 ? 'set' : 'rare'); }
  if (e.pay === 'chips') for (let i = 0; i < (big ? 6 : 4); i++) out.push({ kind: 'item', it: goodChip(lvl, r) });
  if (big) item(r.chance(0.5) ? 'unique' : 'set');
  return out;
}
