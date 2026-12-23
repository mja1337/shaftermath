// Builds levels. The same seed always gives the same floor, so a body left behind can be found again.
import { RNG } from '../core/util.js';
import { flowField } from './path.js';

export const FLOORS = 4;
/** Floor looks: 0 dirt, 1 metal plate, 2 rails, 3 hive creep, 4 town ground, 5 hazard stripe. */
export const FLOOR_NAMES = { 0: 'Cinder Point', 1: 'Upper Works', 2: 'Sorting Level', 3: 'Collapsed Drifts', 4: "The Foreman's Pit" };

export function blank(id, w, h) {
  const n = w * h;
  return { id, w, h, tiles: new Uint8Array(n), kind: new Uint8Array(n), block: new Uint8Array(n), seen: new Uint8Array(n), explored: new Uint8Array(n), rooms: [], objs: [], mons: [], items: [], projs: [], areas: [], decals: [], mapDirty: true };
}
const addObj = (L, type, x, y, o = {}) => {
  const ob = { type, x: x + 0.5, y: y + 0.5, r: 0.45, ...o };
  if (ob.solid) L.block[y * L.w + x] = 1;
  L.objs.push(ob);
  return ob;
};

export function generateFloor(floor, seed) {
  for (let attempt = 0; ; attempt++) {
    const L = tryFloor(floor, new RNG((seed ^ Math.imul(floor, 0x9e3779b1)) + attempt * 7919));
    if (L) { L.floor = floor; L.name = FLOOR_NAMES[floor]; return L; }
  }
}

function tryFloor(floor, r) {
  const boss = floor === FLOORS, W = 60, H = 60, L = blank(floor, W, H);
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

  if (floor === 1) addObj(L, 'lift', start.cx, start.cy, { floor: 1, solid: true, r: 0.8 });
  else addObj(L, 'up', start.cx, start.cy, { solid: true, r: 0.8 });
  reserve(start.cx, start.cy, 2);
  reserve(exit.cx, exit.cy, 2);
  if (boss) { L.bossAt = { x: exit.cx + 0.5, y: exit.cy + 0.5 }; addObj(L, 'sealed', exit.cx, exit.y + 1, { solid: true, r: 0.8 }); reserve(exit.cx, exit.y + 1, 2); }
  else { const o = addObj(L, 'down', exit.cx, exit.cy, { solid: true, r: 0.8 }); L.exit = { x: o.x, y: o.y + 1 }; }

  const middle = rooms.filter((o) => !o.role);
  if (floor > 1) {
    const o = middle.sort((a, b) => Math.abs(gap(a, start) - 18) - Math.abs(gap(b, start) - 18))[0];
    addObj(L, 'lift', o.cx, o.cy, { floor, solid: true, r: 0.8 }); o.role = 'lift'; reserve(o.cx, o.cy, 2);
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
  const chestRooms = r.shuffle(rooms.filter((o) => o.role !== 'start' && o.role !== 'boss')).slice(0, r.int(2, 4));
  for (const o of chestRooms) { const s = spot(o); if (s) addObj(L, 'chest', ...s, { solid: true, seed: r.next() }); }
  return L;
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
  addObj(L, 'fabricator', 11, 22, { name: 'Fabricator', solid: true, r: 0.6 });
  addObj(L, 'stash', 18, 17, { name: 'Stash Locker', solid: true, r: 0.6 });
  for (const [x, y] of [[12, 9], [19, 9], [10, 17], [21, 18], [15, 21], [6, 17], [25, 16], [13, 25]]) addObj(L, 'lamp', x, y, { solid: true, seed: 0.5 });
  for (const [x, y, t] of [[8, 9, 'crate'], [9, 9, 'crate'], [22, 20, 'crate'], [23, 21, 'barrel'], [17, 24, 'cart'], [20, 23, 'crate'], [25, 19, 'rock'], [7, 24, 'rock'], [14, 6 + 21, 'rock']]) if (L.tiles[at(x, y)]) addObj(L, t, x, y, { solid: true, seed: r.next() });
  L.start = { x: 15.5, y: 15.5 }; L.town = true; L.floor = 0; L.name = FLOOR_NAMES[0];
  L.explored.fill(1);
  return L;
}
