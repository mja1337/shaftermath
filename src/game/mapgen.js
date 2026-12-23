// Builds levels. The same seed always gives the same floor, so a body left behind can be found again.
import { RNG } from '../core/util.js';
import { flowField } from './path.js';
import { PLAIN } from '../data/rules.js';
import { FLOORS, ARENA, FIRST, FLOOR_NAMES, nth, likeness, floorName } from '../data/depth.js';

export { FLOORS, ARENA, FLOOR_NAMES };
/** Floor looks: 0 dirt, 1 metal plate, 2 rails, 3 hive creep, 4 town ground, 5 hazard stripe. */

export function blank(id, w, h) {
  const n = w * h;
  return { id, w, h, rules: PLAIN, tiles: new Uint8Array(n), kind: new Uint8Array(n), block: new Uint8Array(n), seen: new Uint8Array(n), explored: new Uint8Array(n), rooms: [], objs: [], mons: [], items: [], projs: [], areas: [], traps: [], bits: [], vaults: [], decals: [], mapDirty: true };
}
const addObj = (L, type, x, y, o = {}) => {
  const ob = { type, x: x + 0.5, y: y + 0.5, r: 0.45, ...o };
  if (ob.solid) L.block[y * L.w + x] = 1;
  L.objs.push(ob);
  return ob;
};

/** @param rules the shift's rules added up. Without any, a seed always gives the mine it gave before there were rules. */
export function generateFloor(floor, seed, rules = PLAIN) {
  for (let attempt = 0; ; attempt++) {
    const L = tryFloor(floor, new RNG((seed ^ Math.imul(floor, 0x9e3779b1)) + attempt * 7919), rules);
    if (L) { L.floor = floor; L.like = likeness(floor); L.name = floorName(floor); return L; }
  }
}

/** depth: the real floor number. floor: which of the four it is shaped like, which only differs in Overtime. */
function tryFloor(depth, r, rules) {
  const floor = likeness(depth), over = nth(depth) > 0, boss = floor === FLOORS, W = 60, H = 60, L = blank(depth, W, H);
  const at = (x, y) => y * W + x;
  const carve = (x, y, k) => { if (x > 0 && y > 0 && x < W - 1 && y < H - 1) { L.tiles[at(x, y)] = 1; L.kind[at(x, y)] = k; } };

  // Rooms
  const rooms = [], target = boss ? 9 : 13;
  const fits = (n) => n.x > 1 && n.y > 1 && n.x + n.w < W - 2 && n.y + n.h < H - 2 && rooms.every((o) => n.x > o.x + o.w + 1 || o.x > n.x + n.w + 1 || n.y > o.y + o.h + 1 || o.y > n.y + n.h + 1);
  if (boss) rooms.push({ x: 21, y: 21, w: 17, h: 17, style: 'arena' });
  for (let i = 0; i < 400 && rooms.length < target; i++) {
    const w = r.int(6, 12), h = r.int(6, 12), n = { x: r.int(2, W - w - 3), y: r.int(2, H - h - 3), w, h };
    n.style = r.weighted([{ s: 'cave', w: 4 + floor }, { s: 'plate', w: 6 - floor }, { s: 'store', w: 3 }, { s: 'hive', w: floor * 1.2 }]).s;
    if (fits(n)) rooms.push(n);
  }
  if (rooms.length < target - 3) return null;
  for (const o of rooms) { o.cx = o.x + (o.w >> 1); o.cy = o.y + (o.h >> 1); }

  // Corridors: shortest links first so everything connects, then a few loops
  const link = (a, b) => {
    const wide = r.chance(0.35) ? 2 : 1, horiz = r.chance(0.5), rail = r.chance(0.5) ? 2 : 0;
    const dig = (x, y) => { for (let i = 0; i <= wide; i++) for (let j = 0; j <= wide; j++) if (!L.tiles[at(x + i, y + j)]) carve(x + i, y + j, i === 0 && j === 0 ? 0 : 0); L.kind[at(x, y)] = L.tiles[at(x, y)] && L.kind[at(x, y)] === 0 ? rail : L.kind[at(x, y)]; };
    let x = a.cx, y = a.cy;
    const goX = () => { while (x !== b.cx) { dig(x, y); x += Math.sign(b.cx - x); } };
    const goY = () => { while (y !== b.cy) { dig(x, y); y += Math.sign(b.cy - y); } };
    if (horiz) { goX(); goY(); } else { goY(); goX(); }
    dig(x, y);
  };
  const joined = [rooms[0]], left = rooms.slice(1);
  const gap = (a, b) => Math.hypot(a.cx - b.cx, a.cy - b.cy);
  while (left.length) {
    let best = [Infinity];
    for (const a of joined) for (const b of left) { const d = gap(a, b); if (d < best[0]) best = [d, a, b]; }
    link(best[1], best[2]); joined.push(best[2]); left.splice(left.indexOf(best[2]), 1);
  }
  for (let i = 0; i < 3; i++) { const a = r.pick(rooms), b = r.pick(rooms); if (a !== b && gap(a, b) < 28) link(a, b); }

  // Carve rooms over corridors
  for (const o of rooms) {
    const k = { cave: 0, plate: 1, store: 1, hive: 3, arena: 5 }[o.style];
    const bumps = Array.from({ length: 8 }, () => r.range(0.78, 1.12));
    for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) {
      if (o.style === 'cave' || o.style === 'hive') {
        const dx = (x + 0.5 - o.x - o.w / 2) / (o.w / 2), dy = (y + 0.5 - o.y - o.h / 2) / (o.h / 2);
        const a = ((Math.atan2(dy, dx) / (Math.PI * 2) + 1) % 1) * 8, i = a | 0, lim = bumps[i] + (bumps[(i + 1) % 8] - bumps[i]) * (a - i);
        if (Math.hypot(dx, dy) > lim) continue;
      }
      const edge = x === o.x || y === o.y || x === o.x + o.w - 1 || y === o.y + o.h - 1;
      carve(x, y, o.style === 'arena' ? (edge ? 5 : 1) : k);
    }
  }
  L.rooms = rooms;

  // Start in one corner of the network, leave at the far end of it
  let start, exit;
  if (boss) {
    exit = rooms[0];
    start = rooms.slice(1).sort((a, b) => gap(b, exit) - gap(a, exit))[0];
  } else {
    start = r.pick(rooms);
    const f = flowField(L, start.cx + 0.5, start.cy + 0.5, null, 400);
    exit = rooms.filter((o) => o !== start).sort((a, b) => f[at(b.cx, b.cy)] - f[at(a.cx, a.cy)])[0];
  }
  start.role = 'start'; exit.role = boss ? 'boss' : 'exit';
  L.start = { x: start.cx + 0.5, y: start.cy + 1.5 };
  const reach = flowField(L, start.cx + 0.5, start.cy + 0.5, null, 400);
  if (rooms.some((o) => reach[at(o.cx, o.cy)] < 0)) return null;

  // Anything solid needs open floor on all eight sides, so props can never seal a passage
  const reserved = new Set();
  const reserve = (x, y, n = 1) => { for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) reserved.add(at(x + i, y + j)); };
  const open = (x, y) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = at(x + i, y + j); if (!L.tiles[k] || L.block[k]) return false; }
    return !reserved.has(at(x, y));
  };
  const spot = (o, tries = 40) => { for (let i = 0; i < tries; i++) { const x = r.int(o.x + 1, o.x + o.w - 2), y = r.int(o.y + 1, o.y + o.h - 2); if (open(x, y)) return [x, y]; } return null; };

  const top = depth === 1 || depth === FIRST; if (top) addObj(L, 'lift', start.cx, start.cy, { floor: depth, solid: true, r: 0.8 });
  else addObj(L, 'up', start.cx, start.cy, { solid: true, r: 0.8 });
  reserve(start.cx, start.cy, 2);
  reserve(exit.cx, exit.cy, 2);
  if (boss) { L.bossAt = { x: exit.cx + 0.5, y: exit.cy + 0.5 }; addObj(L, 'sealed', exit.cx, exit.y + 1, { solid: true, r: 0.8 }); reserve(exit.cx, exit.y + 1, 2); }
  else { const o = addObj(L, over ? 'sealed' : 'down', exit.cx, exit.cy, { solid: true, r: 0.8 }); if (!over) L.exit = { x: o.x, y: o.y + 1 }; }

  const middle = rooms.filter((o) => !o.role);
  if (!top) {
    const o = middle.sort((a, b) => Math.abs(gap(a, start) - 18) - Math.abs(gap(b, start) - 18))[0];
    addObj(L, 'lift', o.cx, o.cy, { floor: depth, solid: true, r: 0.8 }); o.role = 'lift'; reserve(o.cx, o.cy, 2);
  }
  if (floor === 2) {
    const o = middle.filter((m) => !m.role).sort((a, b) => b.w * b.h - a.w * a.h)[0];
    if (!o) return null;
    o.role = 'cutter'; L.cutterAt = { x: o.cx + 0.5, y: o.cy + 0.5 };
    for (let i = 0; i < 16; i++) L.decals.push({ x: r.range(o.x + 1, o.x + o.w - 1), y: r.range(o.y + 1, o.y + o.h - 1), s: r.range(0.5, 1.3), c: '#5e1414', a: r.next() * 6 });
  }

  for (const o of rooms) {
    const area = o.w * o.h, n = Math.round(area / 16);
    const lamps = o.style === 'plate' || o.style === 'store' ? 2 : o.style === 'arena' ? 4 : 1;
    for (let i = 0; i < lamps; i++) { const s = spot(o); if (s) addObj(L, o.style === 'hive' ? 'glowsac' : o.style === 'cave' && r.chance(0.55) ? 'crystal' : 'lamp', ...s, { solid: true, seed: r.next(), hue: r.pick(['#6fd8ff', '#c98bff', '#7dffb0']) }); }
    for (let i = 0; i < n; i++) {
      const s = spot(o); if (!s) continue;
      const type = r.weighted({
        cave: [{ t: 'rock', w: 6 }, { t: 'crate', w: 2 }, { t: 'cart', w: 1 }], plate: [{ t: 'crate', w: 5 }, { t: 'barrel', w: 3 }, { t: 'console', w: 1 }],
        store: [{ t: 'crate', w: 9 }, { t: 'barrel', w: 3 }], hive: [{ t: 'spine', w: 4 }, { t: 'rock', w: 2 }], arena: [{ t: 'barrel', w: 1 }, { t: 'rock', w: 1 }],
      }[o.style]).t;
      if (o.style === 'arena' && r.chance(0.5)) continue;
      addObj(L, type, ...s, { solid: true, breakable: type === 'crate' || type === 'barrel', seed: r.next() });
    }
  }
  const chestRooms = r.shuffle(rooms.filter((o) => o.role !== 'start' && o.role !== 'boss')).slice(0, r.int(2, 4) + rules.chests);
  for (const o of chestRooms) { const s = spot(o); if (s) addObj(L, 'chest', ...s, { solid: true, seed: r.next() }); }
  hazards(L, r, rooms, floor, reserved, at, rules.hazards);
  vaults(L, r, rooms, reserved, at);
  return L;
}

/**
 * Hidden rooms. Each is cut into solid rock and joined to a room by a short passage, whose mouth is a cracked piece of wall.
 * The cracked tile counts as rock until someone breaks it, so nothing sees, walks or shoots through before then.
 */
function vaults(L, r, rooms, reserved, at) {
  const { w: W, h: H } = L, want = Math.max(1, (r.chance(0.85) ? 1 : 0) + (r.chance(0.35) ? 1 : 0)); // always one, in case somebody has to be found in it
  const solid = (x0, y0, x1, y1) => { if (x0 < 2 || y0 < 2 || x1 > W - 3 || y1 > H - 3) return false; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (L.tiles[at(x, y)]) return false; return true; };
  for (let i = 0; i < 600 && L.vaults.length < want; i++) {
    const o = r.pick(rooms); if (o.role === 'start' || o.role === 'boss') continue;
    // The two walls that face the camera are tried first, so the crack can be seen
    const [dx, dy] = r.pick(i < 400 ? [[0, -1], [-1, 0]] : [[0, 1], [1, 0]]), w = r.int(5, 7), h = r.int(5, 7);
    let x = dx ? o.cx : r.int(o.x + 1, o.x + o.w - 2), y = dy ? o.cy : r.int(o.y + 1, o.y + o.h - 2); if (!L.tiles[at(x, y)]) continue;
    while (L.tiles[at(x, y)]) { x += dx; y += dy; }
    const front = at(x - dx, y - dy), px = x + dx, py = y + dy; if (L.block[front] || reserved.has(front) || L.traps.some((t) => Math.hypot(t.x - x - 0.5, t.y - y - 0.5) < t.r + 1)) continue;
    // Rock on both sides of the crack and the passage, and all round the hidden room
    if (!solid(Math.min(x, px) - Math.abs(dy), Math.min(y, py) - Math.abs(dx), Math.max(x, px) + Math.abs(dy), Math.max(y, py) + Math.abs(dx))) continue;
    const slide = r.int(-1, 1), v = { w, h, x: dx ? (dx > 0 ? px + 1 : px - w) : px - (w >> 1) + slide, y: dy ? (dy > 0 ? py + 1 : py - h) : py - (h >> 1) + slide };
    if (!solid(v.x - (dx > 0 ? 1 : 2), v.y - (dy > 0 ? 1 : 2), v.x + w - 1 + (dx < 0 ? 1 : 2), v.y + h - 1 + (dy < 0 ? 1 : 2))) continue;
    const kind = r.pick([0, 1, 3]), carve = (a, b, k) => { L.tiles[at(a, b)] = 1; L.kind[at(a, b)] = k; };
    for (let b = v.y; b < v.y + h; b++) for (let a = v.x; a < v.x + w; a++) carve(a, b, kind);
    carve(px, py, 0); L.kind[at(x, y)] = 0;
    Object.assign(v, { cx: v.x + (w >> 1), cy: v.y + (h >> 1), door: { x, y } }); L.vaults.push(v);
    addObj(L, 'crack', x, y, { solid: true, r: 0.7, seed: r.next(), dir: dx ? 1 : 0 });
    // The far wall holds the prize, with a light in two corners
    const far = [v.cx + dx * ((w >> 1) - 1), v.cy + dy * ((h >> 1) - 1)]; addObj(L, 'chest', ...far, { solid: true, seed: r.next(), rich: true });
    for (const [a, b] of [[v.x, v.y], [v.x + w - 1, v.y + h - 1]]) addObj(L, kind === 3 ? 'glowsac' : 'crystal', a, b, { solid: true, seed: r.next(), hue: r.pick(['#ffd76a', '#c98bff', '#7dffb0']) });
    for (const [a, b] of [[v.x + w - 1, v.y], [v.x, v.y + h - 1]]) if (r.chance(0.7)) addObj(L, 'crate', a, b, { solid: true, breakable: true, seed: r.next() });
  }
}

const HAZARD_MIX = {
  cave: [{ k: 'fire', w: 5 }, { k: 'ice', w: 4 }, { k: 'spikes', w: 1 }], plate: [{ k: 'spikes', w: 6 }, { k: 'ice', w: 3 }, { k: 'fire', w: 2 }],
  store: [{ k: 'spikes', w: 5 }, { k: 'ice', w: 4 }], hive: [{ k: 'fire', w: 4 }, { k: 'ice', w: 2 }], arena: [{ k: 'spikes', w: 1 }],
};
/** Ground that hurts. It is placed last, so a mine dug before hazards existed keeps its exact shape. */
function hazards(L, r, rooms, floor, reserved, at, more) {
  const fits = (x, y, rad) => {
    if (Math.hypot(x - L.start.x, y - L.start.y) < 7 || L.traps.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + rad + 0.5)) return false;
    for (let j = Math.floor(y - rad); j <= Math.floor(y + rad); j++) for (let i = Math.floor(x - rad); i <= Math.floor(x + rad); i++) { const k = at(i, j); if (!L.tiles[k] || L.block[k] || reserved.has(k)) return false; }
    return true;
  };
  const put = (kind, x, y, rad) => { if (!fits(x, y, rad)) return false; L.traps.push({ kind, x, y, r: rad, beat: r.next() }); return true; };
  for (const o of rooms) {
    if (o.role || !r.chance((0.42 + floor * 0.06) * more)) continue;
    const kind = r.weighted(HAZARD_MIX[o.style]).k, most = Math.round(r.int(1, o.w * o.h > 90 ? 3 : 2) * more);
    for (let i = 0, n = 0; i < 24 && n < most; i++) if (put(kind, r.int(o.x + 1, o.x + o.w - 2) + 0.5, r.int(o.y + 1, o.y + o.h - 2) + 0.5, kind === 'spikes' ? 0.95 : r.range(1, 1.45))) n++;
  }
  // Spikes in the tunnels, where the way past is to time it
  const inRoom = (x, y) => rooms.some((o) => x >= o.x - 1 && y >= o.y - 1 && x <= o.x + o.w && y <= o.y + o.h);
  for (let i = 0, n = 0, most = Math.round(r.int(1, 1 + Math.min(2, floor)) * more); i < 400 && n < most; i++) { const x = r.int(2, L.w - 3), y = r.int(2, L.h - 3); if (L.tiles[at(x, y)] && !inRoom(x, y) && put('spikes', x, y, 0.95)) n++; }
}

// ---------- the arena ----------

/** A round pit with the same cover on every side, so nobody starts with better ground. */
export function buildArena(seed) {
  const N = 32, C = 16, L = blank('arena', N, N), r = new RNG(seed), at = (x, y) => y * N + x;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.hypot(x + 0.5 - C, y + 0.5 - C); if (d > 11.4) continue;
    L.tiles[at(x, y)] = 1; L.kind[at(x, y)] = d < 3.2 ? 5 : d < 7 ? 1 : 0;
  }
  // One quarter is laid out, then turned three times
  const four = (dx, dy, fn) => { for (let i = 0; i < 4; i++) { fn(dx, dy); [dx, dy] = [-1 - dy, dx]; } }, taken = [];
  const free = (dx, dy, gap) => { const d = Math.hypot(dx + 0.5, dy + 0.5), a = Math.atan2(dy + 0.5, dx + 0.5); return d < 10.2 && !(d > 6.6 && Math.abs(a - 0.785) < 0.3) && taken.every(([x, y]) => Math.max(Math.abs(x - dx), Math.abs(y - dy)) > gap); };
  const place = (type, near, far, gap, o = {}) => { for (let i = 0; i < 60; i++) { const a = r.range(0, 1.5708), d = r.range(near, far), dx = Math.floor(Math.cos(a) * d), dy = Math.floor(Math.sin(a) * d); if (!free(dx, dy, gap)) continue; const seedy = r.next(); four(dx, dy, (x, y) => { taken.push([x, y]); addObj(L, type, C + x, C + y, { solid: true, seed: seedy, ...o }); }); return; } };
  place('lamp', 7.5, 9.5, 1); place('lamp', 3.4, 4.6, 1); place(r.pick(['console', 'cart']), 4, 7, 1);
  for (let i = 0; i < 3; i++) place('rock', 3.6, 9.6, 1); place('spine', 6, 9.8, 1); place('barrel', 4, 9, 1, { breakable: true });
  const mid = r.pick(['fire', 'ice', 'spikes']); L.traps.push({ kind: mid, x: C, y: C, r: mid === 'spikes' ? 0.95 : 1.5, beat: r.next() });
  Object.assign(L, { arena: true, floor: ARENA, like: 3, name: 'The Knockout Pit', start: { x: C, y: C }, ring: 8.6 }); return L;
}

// ---------- town ----------

export function buildTown() {
  const W = 32, H = 32, L = blank('town', W, H), r = new RNG(77), at = (x, y) => y * W + x;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = Math.hypot((x - 15.5) / 13, (y - 15.5) / 13) + Math.sin(x * 1.7 + y * 0.9) * 0.03 + Math.cos(y * 1.3 - x) * 0.03;
    if (d < 1) { L.tiles[at(x, y)] = 1; L.kind[at(x, y)] = 4; }
  }
  for (let y = 9; y < 23; y++) for (let x = 9; x < 23; x++) L.kind[at(x, y)] = Math.hypot(x - 15.5, y - 15.5) < 6.6 ? 1 : 4;
  for (let x = 13; x < 19; x++) for (let y = 10; y < 14; y++) L.kind[at(x, y)] = 5;
  // Buildings are solid tiles with their own look, so they sort correctly against people walking past
  const building = (x, y, w, h, style) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { L.tiles[at(i, j)] = 0; L.kind[at(i, j)] = 10 + style; } };
  building(6, 11, 3, 5, 0); building(11, 4, 5, 3, 1); building(19, 5, 4, 3, 2); building(5, 19, 3, 4, 1); building(24, 9, 3, 4, 2);

  addObj(L, 'lift', 15, 11, { floor: 0, solid: true, r: 0.9, name: 'Mine Lift' });
  const npc = (id, name, title, x, y, look, face) => addObj(L, 'npc', x, y, { npc: id, name, title, look, face, solid: true });
  npc('quartermaster', 'Voss', 'Quartermaster', 9, 13, 'soldier', 0);
  npc('medic', 'Doc Imre', 'Medic', 21, 9, 'medic', 1.9);
  npc('archivist', 'Sable', 'Archivist', 9, 20, 'robed', -0.4);
  npc('broker', 'Mr. Finch', 'Black Market', 23, 14, 'dealer', 2.8);
  addObj(L, 'board', 18, 11, { name: 'Staff Notices', solid: true, r: 0.5 });
  addObj(L, 'fabricator', 11, 22, { name: 'Fabricator', solid: true, r: 0.6 });
  addObj(L, 'stash', 18, 17, { name: 'Stash Locker', solid: true, r: 0.6 });
  for (const [x, y] of [[12, 9], [19, 9], [10, 17], [21, 18], [15, 21], [6, 17], [25, 16], [13, 25]]) addObj(L, 'lamp', x, y, { solid: true, seed: 0.5 });
  for (const [x, y, t] of [[8, 9, 'crate'], [9, 9, 'crate'], [22, 20, 'crate'], [23, 21, 'barrel'], [17, 24, 'cart'], [20, 23, 'crate'], [25, 19, 'rock'], [7, 24, 'rock'], [14, 6 + 21, 'rock']]) if (L.tiles[at(x, y)]) addObj(L, t, x, y, { solid: true, seed: r.next() });
  L.start = { x: 15.5, y: 15.5 }; L.town = true; L.floor = L.like = 0; L.name = FLOOR_NAMES[0];
  L.explored.fill(1);
  return L;
}
