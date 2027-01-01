// Builds levels. The same seed always gives the same floor, so a body left behind can be found again.
import { RNG } from '../core/util.js';
import { flowField } from './path.js';
import { PLAIN } from '../data/rules.js';
import { FLOORS, ZONES, ARENA, FIRST, FLOOR_NAMES, nth, likeness, floorName, zoneOf, bossOf, inSlums } from '../data/depth.js';
import { HOURS } from '../data/office.js';
import { SKULLY } from '../data/skully.js';
import { GRATE, ENAMEL, REFUGE, COPPER, PRESSURE, PADS, SHOWS } from '../data/kettle.js';

export { FLOORS, ARENA, FLOOR_NAMES };
/** Floor looks: 0 dirt, 1 metal plate, 2 rails, 3 hive creep, 4 town ground, 5 hazard stripe, in the waterworks 6 glazed tile, 7 iron grating, 8 wet brick, 9 weed, in Head Office 13 carpet, 14 lino, 15 parquet, under the Lid 16 street, with 0 as mud, and in the Kettle 17 to 19, see data/kettle.js. In town 10 to 12 are buildings. */

export function blank(id, w, h) {
  const n = w * h;
  return { id, w, h, rules: PLAIN, tiles: new Uint8Array(n), kind: new Uint8Array(n), block: new Uint8Array(n), seen: new Uint8Array(n), explored: new Uint8Array(n), water: new Uint8Array(n), tide: 0, swell: 0, psi: -1, whistle: 0, steam: 0, shows: [], clock: -1, glow: 0, zone: 0, slum: false, rooms: [], objs: [], mons: [], items: [], projs: [], areas: [], traps: [], falls: [], piles: [], bits: [], vaults: [], decals: [], memos: [], fuse: 0, mapDirty: true };
}
const addObj = (L, type, x, y, o = {}) => {
  const ob = { type, x: x + 0.5, y: y + 0.5, r: 0.45, ...o };
  if (ob.solid) L.block[y * L.w + x] = 1;
  L.objs.push(ob);
  return ob;
};

/** @param rules the shift's rules added up. They only ever add to a floor: a seed gives the same rooms, hidden rooms, props and hazards with or without them, so a mine holds its shape when the twist changes. */
export function generateFloor(floor, seed, rules = PLAIN) {
  for (let attempt = 0; ; attempt++) {
    const L = tryFloor(floor, new RNG((seed ^ Math.imul(floor, 0x9e3779b1)) + attempt * 7919), rules);
    if (L) { L.floor = floor; L.like = likeness(floor); L.zone = zoneOf(floor); L.slum = inSlums(floor); L.name = floorName(floor); if (floor > 1 && ZONES.some((z) => z.from === floor)) stairsUp(L); return L; }
  }
}

/** The eight tiles round one, in order. */
const ROUND8 = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
/**
 * The first floor of a zone has its lift right where you come in, and this puts the stairs back up beside it. You come down in front of them.
 * It is the last thing to go in and leaves everything else where it was, so a floor somebody is halfway through does not change.
 */
export function stairsUp(L) {
  const at = (x, y) => y * L.w + x, lift = L.objs.find((o) => o.type === 'lift'), cx = lift.x | 0, cy = lift.y | 0, free = (x, y) => Boolean(L.tiles[at(x, y)]) && !L.block[at(x, y)];
  const near = (q, x, y, d) => Math.hypot(q.x - x - 0.5, q.y - y - 0.5) < d, room = L.rooms.find((o) => o.role === 'start'), inside = (x, y) => x >= room.x && y >= room.y && x < room.x + room.w && y < room.y + room.h, ways = [...L.objs.filter((o) => ['crack', 'shutter', 'relief', 'chest'].includes(o.type)), ...L.vaults.map((v) => ({ x: v.door.x + 0.5, y: v.door.y + 0.5 }))];
  /** How good a tile is, or nothing if it would close a way through: what is solid around it has to be all on one side. */
  const worth = (x, y) => {
    if (!free(x, y) || !free(x, y + 1) || (L.zone === 4 && [-1, 0, 1].some((i) => free(x + i, y + 1) && L.kind[at(x + i, y + 1)] === GRATE)) /* steam comes up there */ || L.traps.some((t) => near(t, x, y + 1, t.r + 1)) || ways.some((o) => near(o, x, y, 2.3))) return 0;
    const ring = ROUND8.map(([i, j]) => free(x + i, y + j)), turns = ring.filter((v, i) => v !== ring[(i + 1) % 8]).length, dx = Math.abs(x - cx), dy = Math.abs(y - cy); if (turns > 2) return 0;
    return 100 - Math.abs(dx - 3) * 6 - dy * 5 - Math.max(0, 3 - dx - dy) * 9 - ring.filter((v) => !v).length * 2 - (y > cy ? 6 : 0) - (inside(x, y) && inside(x, y + 1) ? 0 : 25) - (L.water[at(x, y + 1)] ? 1 : 0);
  };
  let best = null; for (let y = cy - 6; y <= cy + 6; y++) for (let x = cx - 6; x <= cx + 6; x++) if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) > 1) { const w = worth(x, y); if (w > 0 && !(best?.w >= w)) best = { x, y, w }; }
  if (!best) return null; const { x, y } = best; for (let j = -1; j <= 2; j++) for (let i = -1; i <= 1; i++) L.water[at(x + i, y + j)] = 0; // nobody arrives with wet feet
  L.start = { x: x + 0.5, y: y + 1.5 }; return addObj(L, 'up', x, y, { solid: true, r: 0.8 });
}

/** What rooms are like in each zone. n: how far down the zone you are, from 1 to 4. A seed picks by position, so the order matters. */
const STYLES = [
  (n) => [{ s: 'cave', w: 4 + n }, { s: 'plate', w: 6 - n }, { s: 'store', w: 3 }, { s: 'hive', w: n * 1.2 }],
  (n) => [{ s: 'cistern', w: 2 + n }, { s: 'tiled', w: 7 - n }, { s: 'works', w: n === 2 ? 7 : 3 }, { s: 'bloom', w: n * 1.2 }],
  (n) => [{ s: 'cubes', w: [0, 4, 9, 3, 4][n] }, { s: 'files', w: [0, 2, 2, 9, 3][n] }, { s: 'lounge', w: [0, 6, 2, 2, 3][n] }, { s: 'seep', w: n }],
  (n) => [{ s: 'cave', w: [0, 6, 3, 6, 5][n] }, { s: 'plate', w: [0, 5, 2, 1, 2][n] }, { s: 'store', w: 2 }, { s: 'stable', w: [0, 1, 9, 1, 1][n] }, { s: 'face', w: [0, 2, 3, 6, 5][n] }, { s: 'hive', w: 1 }],
  (n) => [{ s: 'boiler', w: [0, 6, 4, 4, 5][n] }, { s: 'turbine', w: [0, 1, 9, 1, 2][n] }, { s: 'control', w: [0, 3, 1, 3, 3][n] }, { s: 'mess', w: [0, 3, 1, 2, 2][n] }, { s: 'supply', w: 2 }],
];
/** The same for the slums. */
const SLUMS = (n) => [{ s: 'camp', w: [0, 8, 6, 2, 3][n] }, { s: 'yard', w: [0, 4, 7, 4, 4][n] }, { s: 'railyard', w: [0, 1, 2, 9, 3][n] }, { s: 'lockup', w: 3 }, { s: 'nest', w: n * 1.1 }];
const GROUND = { camp: 16, yard: 0, railyard: 0, lockup: 1, nest: 3, cave: 0, plate: 1, store: 1, hive: 3, arena: 5, cistern: 8, tiled: 6, works: 7, bloom: 9, tank: 6, cubes: 13, files: 14, lounge: 14, seep: 0, board: 15, stable: 0, face: 0, boiler: GRATE, turbine: GRATE, kettle: GRATE, control: ENAMEL, mess: ENAMEL, supply: ENAMEL };
/** Rooms with uneven, rounded walls. */
const ROUND = ['cave', 'hive', 'cistern', 'bloom', 'seep', 'yard', 'nest', 'face'];
const FILL = {
  cave: [{ t: 'rock', w: 6 }, { t: 'crate', w: 2 }, { t: 'cart', w: 1 }], plate: [{ t: 'crate', w: 5 }, { t: 'barrel', w: 3 }],
  store: [{ t: 'crate', w: 9 }, { t: 'barrel', w: 3 }], hive: [{ t: 'spine', w: 4 }, { t: 'rock', w: 2 }], arena: [{ t: 'barrel', w: 1 }, { t: 'rock', w: 1 }],
  cistern: [{ t: 'rock', w: 4 }, { t: 'pipe', w: 4 }, { t: 'crate', w: 2 }], tiled: [{ t: 'locker', w: 5 }, { t: 'crate', w: 4 }, { t: 'barrel', w: 2 }],
  works: [{ t: 'valve', w: 4 }, { t: 'pipe', w: 2 }, { t: 'crate', w: 4 }, { t: 'barrel', w: 3 }], bloom: [{ t: 'coral', w: 6 }, { t: 'rock', w: 2 }], tank: [{ t: 'pipe', w: 1 }],
  stable: [{ t: 'crate', w: 4 }, { t: 'manger', w: 2 }, { t: 'barrel', w: 1 }], face: [{ t: 'rock', w: 5 }, { t: 'lode', w: 3 }, { t: 'cart', w: 2 }, { t: 'crate', w: 1 }],
};

/** depth: the real floor number. floor: which one it is shaped like, which only differs in Overtime. n: how far down its zone that is. */
function tryFloor(depth, r, rules) {
  const floor = likeness(depth), zone = zoneOf(depth), deep = zone === 1, office = zone === 2, seam = zone === 3, kettle = zone === 4, slum = inSlums(depth), n = floor - ZONES[zone].from + 1, over = nth(depth) > 0, boss = Boolean(bossOf(depth)), W = 60, H = 60, L = blank(depth, W, H);
  const at = (x, y) => y * W + x;
  const carve = (x, y, k) => { if (x > 0 && y > 0 && x < W - 1 && y < H - 1) { L.tiles[at(x, y)] = 1; L.kind[at(x, y)] = k; } };

  // Rooms
  const rooms = [], target = boss ? 9 : ((office || kettle) && n === 2) || slum ? 11 : 13, [least, most] = (office || kettle) && n === 2 ? [8, 13] : slum ? [8, 13] : [6, 12]; // the Open Plan is just that, and so are the yards and squares under the Lid
  const fits = (q) => q.x > 1 && q.y > 1 && q.x + q.w < W - 2 && q.y + q.h < H - 2 && rooms.every((o) => q.x > o.x + o.w + 1 || o.x > q.x + q.w + 1 || q.y > o.y + o.h + 1 || o.y > q.y + q.h + 1);
  if (boss) rooms.push(office ? { x: 19, y: 21, w: 21, h: 17, style: 'board' } : deep ? { x: 20, y: 20, w: 19, h: 19, style: 'tank' } : kettle ? { x: 20, y: 20, w: 19, h: 19, style: 'kettle' } : { x: 21, y: 21, w: 17, h: 17, style: 'arena' });
  for (let i = 0; i < 400 && rooms.length < target; i++) {
    const w = r.int(least, most), h = r.int(least, most), q = { x: r.int(2, W - w - 3), y: r.int(2, H - h - 3), w, h };
    q.style = r.weighted((slum ? SLUMS : STYLES[zone])(n)).s;
    if (fits(q)) rooms.push(q);
  }
  if (rooms.length < target - 3) return null;
  for (const o of rooms) { o.cx = o.x + (o.w >> 1); o.cy = o.y + (o.h >> 1); }

  // Corridors: shortest links first so everything connects, then a few loops. Some in the waterworks are flooded, and some of those have a dry walkway down the middle
  const under = kettle ? GRATE : office ? 14 : deep ? 8 : slum && n < 3 ? 16 : 0;
  const link = (a, b) => {
    const wide = slum ? (r.chance(0.75) ? 2 : 1) : r.chance(0.35) ? 2 : 1, horiz = r.chance(0.5), rail = r.chance(slum && n < 3 ? 0.25 : 0.5) ? (kettle ? GRATE : office ? 13 : deep ? 7 : 2) : under, mid = slum && wide === 2 ? 1 : 0 /* rails run down the middle of a street */, flood = deep && r.chance(0.5) ? 1 : 0;
    const dig = (x, y) => { for (let i = 0; i <= wide; i++) for (let j = 0; j <= wide; j++) if (!L.tiles[at(x + i, y + j)]) { carve(x + i, y + j, under); L.water[at(x + i, y + j)] = flood; } if (L.tiles[at(x + mid, y + mid)] && L.kind[at(x + mid, y + mid)] === under) L.kind[at(x + mid, y + mid)] = rail; if (L.kind[at(x, y)] === 7) L.water[at(x, y)] = 0; };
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
    const k = GROUND[o.style];
    const bumps = Array.from({ length: 8 }, () => r.range(0.78, 1.12));
    for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) {
      if (ROUND.includes(o.style)) {
        const dx = (x + 0.5 - o.x - o.w / 2) / (o.w / 2), dy = (y + 0.5 - o.y - o.h / 2) / (o.h / 2);
        const a = ((Math.atan2(dy, dx) / (Math.PI * 2) + 1) % 1) * 8, i = a | 0, lim = bumps[i] + (bumps[(i + 1) % 8] - bumps[i]) * (a - i);
        if (Math.hypot(dx, dy) > lim) continue;
      }
      if (o.style === 'kettle' && Math.hypot(x - o.cx, y - o.cy) > 9.4) continue; // the one round room
      const edge = x === o.x || y === o.y || x === o.x + o.w - 1 || y === o.y + o.h - 1;
      carve(x, y, o.style === 'arena' ? (edge ? 5 : 1) : o.style === 'board' && edge ? 13 : k); L.water[at(x, y)] = 0;
    }
  }
  L.rooms = rooms; if (deep) for (const o of rooms) POOLS[o.style](L, r, o);
  const relay = (o, style, k) => { o.style = style; for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) if (L.tiles[at(x, y)]) L.kind[at(x, y)] = k; };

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
  const spot = (o, tries = 40, q = r) => { for (let i = 0; i < tries; i++) { const x = q.int(o.x + 1, o.x + o.w - 2), y = q.int(o.y + 1, o.y + o.h - 2); if (open(x, y)) return [x, y]; } return null; };

  const top = depth === FIRST || ZONES.some((z) => z.from === depth); if (top) addObj(L, 'lift', start.cx, start.cy, { floor: depth, solid: true, r: 0.8 });
  else addObj(L, 'up', start.cx, start.cy, { solid: true, r: 0.8 });
  reserve(start.cx, start.cy, 2);
  reserve(exit.cx, exit.cy, 2);
  const drain = (x, y) => { for (let j = y - 2; j <= y + 2; j++) for (let i = x - 2; i <= x + 2; i++) L.water[at(i, j)] = 0; }; // nobody arrives with wet feet
  if (kettle) { relay(start, 'control', ENAMEL); if (boss) for (const [x, y] of PADS) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { L.kind[at(exit.cx + x + i, exit.cy + y + j)] = COPPER; reserved.add(at(exit.cx + x + i, exit.cy + y + j)); } } // the first room is always a safe one
  if (deep) { drain(start.cx, start.cy); if (boss) for (const [x, y] of ISLANDS) reserve(exit.cx + x, exit.cy + y, 1); else drain(exit.cx, exit.cy); }
  if (boss) { L.bossAt = { x: exit.cx + 0.5, y: exit.cy + (office ? -1.5 : 0.5) }; addObj(L, 'sealed', exit.cx, exit.y + 1, { solid: true, r: 0.8 }); reserve(exit.cx, exit.y + 1, 2); }
  else { const o = addObj(L, over ? 'sealed' : 'down', exit.cx, exit.cy, { solid: true, r: 0.8 }); if (!over) L.exit = { x: o.x, y: o.y + 1 }; }

  const middle = rooms.filter((o) => !o.role);
  if (!top) {
    const o = middle.sort((a, b) => Math.abs(gap(a, start) - 18) - Math.abs(gap(b, start) - 18))[0];
    addObj(L, 'lift', o.cx, o.cy, { floor: depth, solid: true, r: 0.8 }); o.role = 'lift'; reserve(o.cx, o.cy, 2); if (deep) drain(o.cx, o.cy);
  }
  if (n === 2) { // somebody with a name lives here
    const o = middle.filter((m) => !m.role).sort((a, b) => b.w * b.h - a.w * a.h)[0];
    if (!o) return null;
    o.role = 'den'; L.den = { key: kettle ? 'stoker' : seam ? 'mole' : office ? 'double' : deep ? 'angler' : 'cutter', x: o.cx + 0.5, y: o.cy + 0.5 }; if (deep) reserve(o.cx, o.cy, 1);
    for (let i = 0; i < (deep || office || seam || kettle ? 6 : 16); i++) L.decals.push({ x: r.range(o.x + 1, o.x + o.w - 1), y: r.range(o.y + 1, o.y + o.h - 1), s: r.range(0.5, 1.3), c: kettle ? '#1c1714' : office || seam ? '#3a2a1c' : '#5e1414', a: r.next() * 6 });
  }

  if (kettle && n === 3) for (const o of r.shuffle(middle.filter((m) => !m.role && m.w * m.h >= 42)).slice(0, SHOWS)) { relay(o, 'exhibit', ENAMEL); o.role = 'show'; o.quiet = true; } // what goes in them depends on whose floor it is, see stage() in kettle.js
  if (office) { hazards(L, r, rooms, n, reserved, at, 1, deep, office); for (const t of L.traps) reserve(t.x | 0, t.y | 0, 2); }
  if (seam) shore(L, r, rooms, n, reserved, reserve, at);
  if (office) for (const o of rooms) furnish(L, r, o, { at, reserved, reserve, spot }); else if (slum) for (const o of rooms) clutter(L, r, o, { at, reserved, spot }); else if (seam) for (const o of rooms) kitOut(L, r, o, n, { at, reserved, spot }); else if (kettle) { valves(L, r, rooms, n, at); for (const o of rooms) plumb(L, r, o, { at, reserved, spot }); stoke(L, r, rooms, n === 2 ? 6 : 1, spot); } else for (const o of rooms) {
    const area = o.w * o.h, many = Math.round(area / 16), pit = o.style === 'arena' || o.style === 'tank';
    const lamps = ['plate', 'store', 'tiled', 'works'].includes(o.style) ? 2 : pit ? 4 : 1;
    for (let i = 0; i < lamps; i++) { const s = spot(o); if (s) addObj(L, o.style === 'hive' ? 'glowsac' : o.style === 'bloom' || (o.style === 'cistern' && r.chance(0.7)) ? 'bulb' : o.style === 'cave' && r.chance(0.55) ? 'crystal' : 'lamp', ...s, { solid: true, seed: r.next(), hue: r.pick(['#6fd8ff', '#c98bff', '#7dffb0']) }); }
    for (let i = 0; i < many; i++) {
      const s = spot(o); if (!s) continue;
      const type = r.weighted(FILL[o.style]).t;
      if (pit && r.chance(deep ? 0.7 : 0.5)) continue;
      addObj(L, type, ...s, { solid: true, breakable: type === 'crate' || type === 'barrel', seed: r.next() });
    }
  }
  const chestRooms = r.shuffle(rooms.filter((o) => o.role !== 'start' && o.role !== 'boss' && o.role !== 'show')).slice(0, r.int(2, 4));
  for (const o of chestRooms) { const s = spot(o, slum ? 160 : 40); if (s) addObj(L, 'chest', ...s, { solid: true, seed: r.next() }); }
  if (!office) hazards(L, r, rooms, n, reserved, at, 1, deep, office, slum, kettle);
  vaults(L, r, rooms, reserved, at, deep, office, slum, kettle); if (kettle) { refuges(L); L.psi = PRESSURE.start; }
  if (office) { shutters(L, r, rooms, reserved, at); strips(L, r, at); L.clock = HOURS.first; L.glow = 1; }
  twist(L, new RNG((r.next() * 2 ** 32) >>> 0), rules, rooms, chestRooms, spot, (q) => hazards(L, q, rooms, n, reserved, at, 1, deep, office, slum, kettle, 200));
  return L;
}
/** What a shift's rules add to a floor once everything else is in its place. It has its own dice, so nothing that was there before moves. */
function twist(L, r, rules, rooms, had, spot, hazards) {
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), lift = L.objs.find((o) => o.type === 'lift'), clear = (q) => !lift || gap(lift, L.start) > 6 || gap(q, lift) > 11; // the stairs back up still have to go in beside it, see stairsUp
  const ways = L.objs.filter((o) => ['crack', 'shutter', 'chest', 'relief', 'lift', 'up', 'down', 'sealed'].includes(o.type)), was = L.traps.length, most = Math.round(was * rules.hazards), safe = (t) => { for (let y = Math.floor(t.y - t.r); y <= t.y + t.r; y++) for (let x = Math.floor(t.x - t.r); x <= t.x + t.r; x++) if (L.kind[y * L.w + x] === REFUGE) return true; return false; };
  for (let i = 0; i < 8 && L.traps.length < most; i++) { hazards(r); L.traps = L.traps.filter((t, k) => k < was || (clear(t) && !safe(t) && ways.every((o) => gap(o, t) > t.r + 1.3))).slice(0, most); }
  let n = rules.chests; for (const o of r.shuffle(rooms.filter((q) => !['start', 'boss', 'show'].includes(q.role) && !had.includes(q)))) { if (n <= 0) break; const s = spot(o, 160, r); if (!s || !clear({ x: s[0], y: s[1] }) || L.kind[s[1] * L.w + s[0]] === REFUGE || ways.some((o) => gap(o, { x: s[0] + 0.5, y: s[1] + 0.5 }) < 2.3) || L.traps.some((t) => gap(t, { x: s[0] + 0.5, y: s[1] + 0.5 }) < t.r + 0.9)) continue; addObj(L, 'chest', ...s, { solid: true, seed: r.next() }); n--; }
}

// ---------- the office ----------

const run = (k, type, dir, x = 0, y = 0) => Array.from({ length: k }, (_, i) => (dir ? [x, y + i, type, 1] : [x + i, y, type, 0]));
/** Desks and the partitions round them, as [x, y, what, which way it runs]. There is always a way in to sit down. */
const CUBES = [
  [...run(3, 'partition', 0), [0, 1, 'desk', 0], [2, 1, 'desk', 0]], [...run(3, 'partition', 1), [1, 0, 'desk', 1], [1, 2, 'desk', 1]],
  [...run(2, 'partition', 0), [0, 1, 'desk', 0]], [...run(2, 'partition', 1), [1, 0, 'desk', 1]], [[0, 0, 'desk', 0], [1, 0, 'desk', 0]], [[0, 0, 'desk', 1], [0, 1, 'desk', 1]],
];
/** Finds a place for a few things that belong together and puts them there. They need clear floor all the way round. */
function grouped(L, r, o, reserved, at, cells, add) {
  const w = Math.max(...cells.map((c) => c[0])), h = Math.max(...cells.map((c) => c[1]));
  for (let i = 0; i < 30; i++) {
    const x = r.int(o.x + 1, o.x + o.w - 2 - w), y = r.int(o.y + 1, o.y + o.h - 2 - h); let ok = true;
    for (let b = y - 1; b <= y + h + 1 && ok; b++) for (let a = x - 1; a <= x + w + 1 && ok; a++) ok = Boolean(L.tiles[at(a, b)]) && !L.block[at(a, b)] && !(a >= x && a <= x + w && b >= y && b <= y + h && reserved.has(at(a, b)));
    if (ok) { for (const [a, b, type, dir] of cells) add(type, x + a, y + b, dir); return true; }
  }
  return false;
}
const COMFORTS = [{ t: 'sofa', w: 5 }, { t: 'plant', w: 4 }, { t: 'cooler', w: 3 }, { t: 'vending', w: 3 }, { t: 'crate', w: 2 }];
/** Puts the furniture in a room. A group of things needs clear floor all the way round it, so nothing is ever walled in. */
function furnish(L, r, o, { at, reserved, reserve, spot }) {
  const area = o.w * o.h, add = (type, x, y, dir = 0) => addObj(L, type, x, y, { solid: true, breakable: type === 'crate' || type === 'barrel', seed: r.next(), dir });
  const group = (cells) => grouped(L, r, o, reserved, at, cells, add);
  const some = (n, list) => { for (let i = 0; i < n; i++) { const s = spot(o); if (s) add(r.weighted(list).t, ...s, r.int(0, 1)); } };
  if (o.style === 'board') { // the long table, with the Board behind it
    for (let x = -4; x <= 4; x++) add('table', o.cx + x, o.cy, 0); reserve(o.cx, o.cy - 2, 2); reserve(o.cx - 3, o.cy - 2, 2); reserve(o.cx + 3, o.cy - 2, 2);
    for (const [x, y] of [[2, 2], [o.w - 3, 2], [2, o.h - 3], [o.w - 3, o.h - 3]]) add('plant', o.x + x, o.y + y); some(3, [{ t: 'cabinet', w: 1 }]); return;
  }
  if (o.style === 'cubes') { for (let i = Math.round(area / 13); i > 0; i--) group(r.pick(CUBES)); some(Math.round(area / 45), [{ t: 'plant', w: 2 }, { t: 'cabinet', w: 2 }, { t: 'crate', w: 3 }, { t: 'cooler', w: 1 }]); }
  if (o.style === 'files') { const dir = r.int(0, 1); for (let i = Math.round(area / 9); i > 0; i--) group(run(r.int(2, 4), 'cabinet', dir)); some(Math.round(area / 40), [{ t: 'crate', w: 4 }, { t: 'desk', w: 1 }]); }
  if (o.style === 'lounge') some(Math.round(area / 12), COMFORTS);
  if (o.style === 'seep') { some(1, [{ t: 'crystal', w: 1 }]); some(Math.round(area / 15), [{ t: 'rock', w: 6 }, { t: 'desk', w: 2 }, { t: 'cabinet', w: 2 }, { t: 'spine', w: 2 }, { t: 'barrel', w: 1 }]); for (const q of L.objs) if (q.type === 'crystal' && !q.hue) q.hue = r.pick(['#ffd76a', '#ff9a6a']); }
}

// ---------- the slums ----------

/** Somewhere to sit by a fire: old tyres across from the drum, with room to get to it. */
const HEARTHS = [[[0, 0, 'tyres', 0], [0, 2, 'firedrum', 0]], [[0, 0, 'tyres', 1], [2, 0, 'firedrum', 0]], [[0, 0, 'tyres', 0], [1, 0, 'tyres', 0], [0, 2, 'firedrum', 0]], [[0, 0, 'firedrum', 0]]];
const NEON = ['#ff4f9a', '#3fe0ff', '#7dffb0', '#ffb03a'];
/** What stands about in each kind of place under the Lid, besides what comes in groups. */
const LITTER = {
  camp: [{ t: 'crate', w: 6 }, { t: 'barrel', w: 2 }, { t: 'cart', w: 2 }, { t: 'tyres', w: 1 }], yard: [{ t: 'heap', w: 6 }, { t: 'tyres', w: 4 }, { t: 'crate', w: 3 }, { t: 'barrel', w: 3 }, { t: 'cart', w: 1 }], railyard: [{ t: 'crate', w: 5 }, { t: 'heap', w: 3 }, { t: 'barrel', w: 3 }, { t: 'cart', w: 1 }],
  lockup: [{ t: 'crate', w: 8 }, { t: 'barrel', w: 3 }], nest: [{ t: 'spine', w: 4 }, { t: 'heap', w: 2 }], arena: [{ t: 'barrel', w: 1 }, { t: 'heap', w: 1 }],
};
/** What is left lying in rows in a camp: this is still a mine, whoever moved in. */
const ROWS = ['conduit', 'cart', 'heap', 'skip', 'conduit', 'heap', 'cart'];
/** Fills a camp, scrapyard, railyard, lock-up or nest. */
function clutter(L, r, o, { at, reserved, spot }) {
  const area = o.w * o.h, add = (type, x, y, dir = 0) => addObj(L, type, x, y, { solid: true, breakable: type === 'crate' || type === 'barrel', seed: r.next(), dir, hue: type === 'neon' ? r.pick(NEON) : undefined }), pit = o.style === 'arena';
  const group = (cells) => grouped(L, r, o, reserved, at, cells, add), some = (n, list) => { for (let i = 0; i < n; i++) { const s = spot(o); if (s) add(r.weighted(list).t, ...s, r.int(0, 1)); } }, one = (t) => [{ t, w: 1 }];
  if (o.style === 'railyard') { // sidings, with whatever was on them when everything stopped
    const dir = o.h > o.w ? 1 : 0, wide = dir ? o.w : o.h, long = dir ? o.h : o.w;
    for (let v = 2; v < wide - 2; v += 3) {
      const cell = (u) => (dir ? [o.x + v, o.y + u] : [o.x + u, o.y + v]); for (let u = 0; u < long; u++) L.kind[at(...cell(u))] = 2;
      for (let u = r.int(1, 3); u < long - 3; u += r.int(2, 4)) { const n = r.int(2, 3); let k = 0; while (k < n && u + k < long - 1 && clearAround(L, reserved, at, ...cell(u + k), dir, k)) add('wagon', ...cell(u + k++), dir); u += k; }
    }
  }
  if (o.style === 'camp') { for (let i = Math.round(area / 24); i > 0; i--) group(run(r.int(1, 3), ROWS[(o.x + o.y * 2 + i) % ROWS.length], r.int(0, 1))); if (r.chance(0.7)) group(r.pick(HEARTHS)); some(r.int(1, 2), one('neon')); }
  if (o.style === 'yard') { if (r.chance(0.75)) group(r.pick(HEARTHS)); if (r.chance(0.6)) group(run(r.int(2, 4), 'conduit', r.int(0, 1))); some(1, one(r.chance(0.5) ? 'skip' : 'lamp')); }
  if (o.style === 'lockup') { group(run(r.int(2, 3), 'conduit', r.int(0, 1))); some(1, one('neon')); }
  some(o.style === 'camp' || o.style === 'railyard' || o.style === 'lockup' ? 2 : pit ? 4 : 1, one(o.style === 'nest' ? 'glowsac' : 'lamp'));
  for (let i = Math.round(area / (o.style === 'railyard' || o.style === 'camp' ? 24 : 16)); i > 0; i--) if (!pit || r.chance(0.5)) some(1, LITTER[o.style]);
}
/** Whether the next wagon can stand here. The one before it may touch it, and nothing else may. */
function clearAround(L, reserved, at, x, y, dir, k) {
  if (reserved.has(at(x, y))) return false; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = at(x + a, y + b); if (!L.tiles[q] || (L.block[q] && !(k && (dir ? !a && b === -1 : !b && a === -1)))) return false; } return true;
}

// ---------- the Deep Seam ----------

/** Fills a room of the real mine: what the night shift left where it was, chips still in the rock, and the green main that gets fatter and warmer all the way down. */
function kitOut(L, r, o, n, { at, reserved, spot }) {
  const area = o.w * o.h, pit = o.style === 'arena', add = (type, x, y, dir = 0) => addObj(L, type, x, y, { solid: true, breakable: type === 'crate' || type === 'barrel', seed: r.next(), dir, hue: type === 'crystal' ? r.pick(['#7dffb0', '#7dffb0', '#ffd76a', '#6fd8ff']) : undefined });
  const group = (cells) => grouped(L, r, o, reserved, at, cells, add), some = (k, list) => { for (let i = 0; i < k; i++) { const s = spot(o); if (s) add(r.weighted(list).t, ...s, r.int(0, 1)); } }, one = (t) => [{ t, w: 1 }];
  if (o.style === 'stable') { const dir = r.int(0, 1); for (let i = Math.round(area / 22); i > 0; i--) group(run(r.int(2, 3), 'manger', dir)); }
  if (o.style === 'face') for (let i = Math.round(area / 30); i > 0; i--) group(run(r.int(2, 4), 'lode', r.int(0, 1)));
  if (!pit && r.chance([0, 0.2, 0.35, 0.5, 0.75][n])) group(run(r.int(2, 4), 'main', r.int(0, 1)));
  some(pit ? 4 : ['plate', 'store', 'stable'].includes(o.style) ? 2 : 1, one(o.style === 'hive' ? 'glowsac' : o.style === 'cave' && r.chance(0.5) ? 'crystal' : 'lamp'));
  if (!pit) some(Math.round(area / (o.style === 'cave' || o.style === 'hive' ? 16 : 20)), FILL[o.style]);
}
/** Where the props stand in the last room, from its middle. All of them are well clear of the walls, and none of them is in front of the way out. */
export const STANDS = [[-5, -4], [5, -4], [-5, 0], [5, 0], [-5, 4], [5, 4], [-2, 5], [2, 5]];
/** Props go in first, and a tile all round each is kept clear, so there is always a way out from under one. The further down, the worse the roof. */
function shore(L, r, rooms, n, reserved, reserve, at) {
  const clear = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = at(x + i, y + j); if (!L.tiles[k] || L.block[k] || (!i && !j && reserved.has(k))) return false; } return Math.hypot(x + 0.5 - L.start.x, y + 0.5 - L.start.y) > 6 && L.objs.every((o) => o.type !== 'timber' || Math.hypot(o.x - x - 0.5, o.y - y - 0.5) > 4); };
  const add = (x, y) => { addObj(L, 'timber', x, y, { solid: true, r: 0.3, seed: r.next() }); reserve(x, y); };
  for (const o of rooms) {
    if (o.role === 'boss') { for (const [x, y] of STANDS) add(o.cx + x, o.cy + y); continue; } if (o.role === 'start') continue;
    const want = Math.max(n === 3 ? 1 : 0, Math.round(((o.w * o.h) / 90) * [0, 0.9, 1.1, 2.2, 1.4][n] + r.range(-0.3, 0.6)));
    for (let i = 0, k = 0; i < 60 && k < want; i++) { const x = r.int(o.x + 1, o.x + o.w - 2), y = r.int(o.y + 1, o.y + o.h - 2); if (clear(x, y)) { add(x, y); k++; } }
  }
}

/** Lowers a shutter in a doorway. It counts as wall while it is down, see isRock in path.js. dir: 1 if you walk through it along x. */
const hang = (L, x, y, dir) => { addObj(L, 'shutter', x, y, { solid: true, r: 0.7, dir }); L.block[y * L.w + x] = 2; L.kind[y * L.w + x] = 5; };
/**
 * Short cuts between rooms that are a long walk apart, and store rooms, all behind shutters that only go up After Hours.
 * The floor is already joined up without them, so nobody ever has to wait for one.
 */
function shutters(L, r, rooms, reserved, at) {
  const { w: W, h: H } = L, taken = (x, y) => L.block[at(x, y)] || reserved.has(at(x, y)) || L.traps.some((t) => Math.hypot(t.x - x - 0.5, t.y - y - 0.5) < t.r + 1) || L.vaults.some((v) => Math.hypot(v.door.x - x, v.door.y - y) < 3);
  const rock = (x0, y0, x1, y1) => { if (x0 < 2 || y0 < 2 || x1 > W - 3 || y1 > H - 3) return false; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (L.tiles[at(x, y)]) return false; return true; };
  const far = (x, y) => L.objs.every((o) => o.type !== 'shutter' || Math.hypot(o.x - x - 0.5, o.y - y - 0.5) > 6), carve = (x, y, k) => { L.tiles[at(x, y)] = 1; L.kind[at(x, y)] = k; };
  const want = r.int(2, 3); let cuts = 0;
  for (let i = 0; i < 900 && cuts < want; i++) {
    const o = r.pick(rooms); if (o.role === 'boss') continue; const [dx, dy] = r.pick([[1, 0], [0, 1]]), x0 = r.int(o.x, o.x + o.w - 1), y0 = r.int(o.y, o.y + o.h - 1); let x = x0, y = y0; if (!L.tiles[at(x, y)]) continue;
    while (L.tiles[at(x, y)]) { x += dx; y += dy; } const a = [x - dx, y - dy]; if (taken(...a)) continue; let n = 0; while (n < 11 && x > 1 && y > 1 && x < W - 2 && y < H - 2 && !L.tiles[at(x, y)]) { x += dx; y += dy; n++; }
    if (n < 3 || n > 10 || !L.tiles[at(x, y)] || taken(x, y)) continue; const mid = [a[0] + dx * ((n >> 1) + 1), a[1] + dy * ((n >> 1) + 1)];
    if (!rock(a[0] + dx - dy, a[1] + dy - dx, x - dx + dy, y - dy + dx) || !far(...mid) || rooms.some((q) => q.role === 'boss' && x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h)) continue;
    if (flowField(L, a[0] + 0.5, a[1] + 0.5, null, 400)[at(x, y)] < n + 14) continue; // not much of a short cut
    for (let k = 1; k <= n; k++) carve(a[0] + dx * k, a[1] + dy * k, 14); hang(L, ...mid, dx); cuts++;
  }
  const stores = r.int(1, 2); L.closets = [];
  for (let i = 0; i < 600 && L.closets.length < stores; i++) {
    const o = r.pick(rooms); if (o.role === 'start' || o.role === 'boss') continue; const [dx, dy] = r.pick(i < 400 ? [[0, -1], [-1, 0]] : [[0, 1], [1, 0]]), w = r.int(4, 5), h = r.int(4, 5); let x = r.int(o.x + 1, o.x + o.w - 2), y = r.int(o.y + 1, o.y + o.h - 2); if (!L.tiles[at(x, y)]) continue;
    while (L.tiles[at(x, y)]) { x += dx; y += dy; } if (taken(x - dx, y - dy) || !far(x, y)) continue;
    const v = { w, h, x: dx ? (dx > 0 ? x + 1 : x - w) : x - (w >> 1), y: dy ? (dy > 0 ? y + 1 : y - h) : y - (h >> 1) }; if (!rock(x - Math.abs(dy), y - Math.abs(dx), x + Math.abs(dy), y + Math.abs(dx)) || !rock(v.x - 1, v.y - 1, v.x + w, v.y + h)) continue;
    for (let b = v.y; b < v.y + h; b++) for (let a = v.x; a < v.x + w; a++) carve(a, b, 14); L.tiles[at(x, y)] = 1; hang(L, x, y, Math.abs(dx));
    Object.assign(v, { cx: v.x + (w >> 1), cy: v.y + (h >> 1) }); L.closets.push(v); const back = dx ? [[dx > 0 ? v.x + w - 1 : v.x, v.y], [dx > 0 ? v.x + w - 1 : v.x, v.y + h - 1]] : [[v.x, dy > 0 ? v.y + h - 1 : v.y], [v.x + w - 1, dy > 0 ? v.y + h - 1 : v.y]];
    addObj(L, 'chest', ...back[0], { solid: true, seed: r.next() }); addObj(L, r.chance(0.5) ? 'crate' : 'cabinet', ...back[1], { solid: true, seed: r.next() }); const last = L.objs.at(-1); last.breakable = last.type === 'crate';
  }
}
/** Strip lights, on the walls that face you, until no lit part of the floor is far from one. dir: 1 if the wall runs along y. */
function strips(L, r, at) {
  const spots = []; for (let y = 1; y < L.h - 1; y++) for (let x = 1; x < L.w - 1; x++) if (!L.tiles[at(x, y)] && !L.block[at(x, y)]) { const south = L.tiles[at(x, y + 1)] && !L.block[at(x, y + 1)], east = L.tiles[at(x + 1, y)] && !L.block[at(x + 1, y)]; if (south !== east) spots.push([x, y, east ? 1 : 0]); }
  const hid = (x, y) => L.vaults.some((v) => x >= v.x - 1 && x <= v.x + v.w && y >= v.y - 1 && y <= v.y + v.h) || L.vaults.some((v) => Math.hypot(v.door.x - x, v.door.y - y) < 1.6), all = [];
  for (const [x, y, dir] of r.shuffle(spots)) if (!hid(x, y) && all.every(([a, b]) => Math.hypot(a - x, b - y) > 5.2)) { all.push([x, y]); addObj(L, 'strip', x, y, { solid: true, r: 0.4, dir, seed: r.next() }); }
}

// ---------- the Kettle ----------

const TEACUPS = [{ t: 'locker', w: 4 }, { t: 'crate', w: 4 }, { t: 'cooler', w: 2 }, { t: 'wetsign', w: 3 }];
/** What each room is for. The machinery is on grating, and people are only expected where there is a floor. */
function plumb(L, r, o, { at, reserved, spot }) {
  const area = o.w * o.h, add = (type, x, y, dir = 0) => addObj(L, type, x, y, { solid: true, breakable: type === 'crate' || type === 'barrel', seed: r.next(), dir });
  const group = (cells) => grouped(L, r, o, reserved, at, cells, add), some = (k, list) => { for (let i = 0; i < k; i++) { const s = spot(o); if (s) add(r.weighted(list).t, ...s, r.int(0, 1)); } }, one = (t) => [{ t, w: 1 }];
  if (o.style === 'kettle') { for (const [x, y] of [[-5, -5], [5, -5], [-7, 2], [7, 2]]) add('lamp', o.cx + x, o.cy + y); for (const [x, y] of [[-3, 8], [3, 8]]) add('gauge', o.cx + x, o.cy + y); return; }
  if (o.style === 'boiler') { const dir = r.int(0, 1); for (let i = Math.round(area / 30); i > 0; i--) group(run(r.int(1, 3), 'boiler', dir)); if (r.chance(0.6)) group(run(r.int(2, 3), 'main', 1 - dir)); }
  if (o.style === 'turbine') { const dir = o.h > o.w ? 1 : 0; for (let i = Math.round(area / 26); i > 0; i--) group(run(r.int(2, 4), 'turbine', dir)); }
  if (o.style === 'control') { group(run(r.int(2, 3), 'gauge', r.int(0, 1))); some(1, one('wetsign')); }
  if (o.style === 'mess') { const dir = r.int(0, 1); for (let i = Math.round(area / 30); i > 0; i--) group(run(r.int(2, 3), 'table', dir)); }
  some(['control', 'mess', 'supply', 'exhibit'].includes(o.style) ? 2 : 1, one('lamp')); if (o.role === 'show') return;
  if (o.style !== 'supply' && o.style !== 'mess') some(1, one('gauge'));
  if (o.style === 'supply') some(Math.round(area / 14), [{ t: 'crate', w: 7 }, { t: 'barrel', w: 3 }, { t: 'locker', w: 2 }]);
  else if (o.style === 'control' || o.style === 'mess') some(Math.round(area / 30), TEACUPS); else some(Math.round(area / 26), [{ t: 'barrel', w: 4 }, { t: 'crate', w: 4 }, { t: 'pipe', w: 3 }]);
}
/** Furnaces, one to a room: where the Stoker goes to work. */
function stoke(L, r, rooms, want, spot) {
  const hot = rooms.filter((o) => !['start', 'boss', 'show'].includes(o.role)).sort((a, b) => (GROUND[b.style] === GRATE) - (GROUND[a.style] === GRATE)); let n = 0; // where there is grating first
  for (const o of hot) { if (n >= Math.max(want, 3)) break; const s = spot(o, 120); if (s) { addObj(L, 'furnace', ...s, { solid: true, r: 0.5, seed: r.next() }); n++; } }
}
/** Relief valves, on the walls of the halls where a jet has somewhere to go. dir: 1 if the wall runs along y. The first floor has one just outside the first room. */
function valves(L, r, rooms, n, at) {
  const inside = (x, y) => rooms.some((o) => x >= o.x && y >= o.y && x < o.x + o.w && y < o.y + o.h), long = (x, y, dx, dy) => { let k = 0; while (k < 9 && L.tiles[at(x + dx * (k + 1), y + dy * (k + 1))]) k++; return k; }, spots = [];
  for (let y = 2; y < L.h - 2; y++) for (let x = 2; x < L.w - 2; x++) {
    if (!L.tiles[at(x, y)] || inside(x, y)) continue; const flat = !L.tiles[at(x, y - 1)] && !L.tiles[at(x - 1, y - 1)] && !L.tiles[at(x + 1, y - 1)], tall = !L.tiles[at(x - 1, y)] && !L.tiles[at(x - 1, y - 1)] && !L.tiles[at(x - 1, y + 1)]; if (flat === tall) continue;
    const a = flat ? long(x, y, 1, 0) : long(x, y, 0, 1), b = flat ? long(x, y, -1, 0) : long(x, y, 0, -1); if (a + b >= 7) spots.push({ x, y, dir: flat ? 0 : 1, v: Math.min(a, b) + r.next() * 4 });
  }
  const got = [], put = (s) => { got.push(s); L.objs.push({ type: 'relief', x: s.x + (s.dir ? 0.14 : 0.5), y: s.y + (s.dir ? 0.5 : 0.14), r: 0.4, dir: s.dir, seed: r.next() }); }, far = (a, x, y) => Math.hypot(a.x - x, a.y - y), start = rooms.find((o) => o.role === 'start');
  if (n === 1) { const s = [...spots].sort((a, b) => far(a, start.cx, start.cy) - far(b, start.cx, start.cy))[0]; if (s) put(s); }
  const want = [0, 5, 6, 5, 4][n]; for (const gap of [15, 10, 5]) for (const s of [...spots].sort((a, b) => b.v - a.v)) if (got.length < want && got.every((g) => far(g, s.x, s.y) > gap)) put(s);
}
/** Paints a patch of solid floor wherever the nearest is too far to run to while the whistle blows. */
function refuges(L) {
  const { w: W, h: H } = L, d = new Int16Array(W * H), open = (i) => L.tiles[i] && !L.block[i];
  for (let turn = 0; turn < 80; turn++) {
    d.fill(-1); const q = []; for (let i = 0; i < W * H; i++) if (open(i) && L.kind[i] !== GRATE) { d[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) for (const k of [1, -1, W, -W]) { const j = q[h] + k; if (d[j] < 0 && open(j)) { d[j] = d[q[h]] + 1; q.push(j); } }
    let far = -1, most = PRESSURE.walk; for (let i = 0; i < W * H; i++) if (open(i)) { const v = d[i] < 0 ? 999 : d[i]; if (v > most) { most = v; far = i; } } if (far < 0) return;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (L.tiles[far + b * W + a]) L.kind[far + b * W + a] = REFUGE;
  }
}

// ---------- water ----------

/** The dry platforms in the Settling Tank, from its middle. Each is three tiles across. */
export const ISLANDS = [[-5, -5], [5, -5], [-5, 5], [5, 5]];
const pool = (L, o, x, y, rad, w = 1) => { for (let j = o.y; j < o.y + o.h; j++) for (let i = o.x; i < o.x + o.w; i++) if (L.tiles[j * L.w + i] && Math.hypot(i + 0.5 - x, j + 0.5 - y) < rad) L.water[j * L.w + i] = w; };
/** Where the water lies in each kind of room. */
const POOLS = {
  /** A deep basin with a rim to walk round, and often a walkway straight over it. */
  cistern(L, r, o) {
    const mx = o.x + o.w / 2, my = o.y + o.h / 2, rx = o.w / 2 - 1.3, ry = o.h / 2 - 1.3, across = r.chance(0.6) ? r.pick(['x', 'y']) : '';
    for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) {
      const i = y * L.w + x; if (!L.tiles[i]) continue; if (across && (across === 'x' ? y === o.cy : x === o.cx)) { L.kind[i] = 7; continue; }
      if (Math.hypot((x + 0.5 - mx) / rx, (y + 0.5 - my) / ry) < 1) L.water[i] = 1;
    }
  },
  /** Puddles where the pipes have given up. */
  tiled(L, r, o) { for (let k = r.int(1, 2); k > 0; k--) pool(L, o, r.range(o.x + 1.5, o.x + o.w - 1.5), r.range(o.y + 1.5, o.y + o.h - 1.5), r.range(1.4, 2.6)); },
  /** A channel through the machine hall, with one way across. */
  works(L, r, o) {
    if (!r.chance(0.65)) return; const flat = r.chance(0.5), a = flat ? r.int(o.y + 1, o.y + o.h - 3) : r.int(o.x + 1, o.x + o.w - 3), gate = flat ? r.int(o.x + 1, o.x + o.w - 3) : r.int(o.y + 1, o.y + o.h - 3);
    for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) { const u = flat ? y : x, v = flat ? x : y; if ((u === a || u === a + 1) && v !== gate && v !== gate + 1) { L.water[y * L.w + x] = 1; L.kind[y * L.w + x] = 8; } }
  },
  /** Weed, shallow nearly everywhere. */
  bloom(L, r, o) { const a = r.range(0, 6), b = r.range(0, 6), c = r.range(0, 6); for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) if (L.tiles[y * L.w + x] && Math.sin(x * 0.9 + a) + Math.sin(y * 0.8 + b) + Math.sin((x + y) * 0.55 + c) > -0.2) L.water[y * L.w + x] = 1; },
  /** The Settling Tank. A ring of water to begin with, then all but the walkways, then all but the platforms. */
  tank(L, r, o) {
    for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) {
      const i = y * L.w + x, dx = x - o.cx, dy = y - o.cy, d = Math.hypot(dx, dy), edge = Math.max(Math.abs(dx), Math.abs(dy)) === o.w >> 1;
      const dry = ISLANDS.some(([a, b]) => Math.abs(dx - a) < 2 && Math.abs(dy - b) < 2), path = edge || Math.abs(dx) < 2 || Math.abs(dy) < 2;
      L.water[i] = dry ? 0 : path ? 3 : d > 2.9 && d < 5.2 ? 1 : 2; L.kind[i] = dry ? 7 : edge ? 5 : path ? 6 : 8;
    }
  },
};

/**
 * Hidden rooms. Each is cut into solid rock and joined to a room by a short passage, whose mouth is a cracked piece of wall.
 * The cracked tile counts as rock until someone breaks it, so nothing sees, walks or shoots through before then.
 */
function vaults(L, r, rooms, reserved, at, deep, office, slum, kettle) {
  const { w: W, h: H } = L, want = Math.max(1, (r.chance(0.85) ? 1 : 0) + (r.chance(0.35) ? 1 : 0)); // always one, in case somebody has to be found in it
  const solid = (x0, y0, x1, y1) => { if (x0 < 2 || y0 < 2 || x1 > W - 3 || y1 > H - 3) return false; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (L.tiles[at(x, y)]) return false; return true; };
  for (let i = 0; i < 600 || !L.vaults.length; i++) { if (L.vaults.length >= want || i > 9000) break; const tight = i >= 600; // no room found yet: a smaller one, on any side, for as long as it takes
    const o = r.pick(rooms); if (o.role === 'start' || o.role === 'boss') continue;
    // The two walls that face the camera are tried first, so the crack can be seen
    const [dx, dy] = r.pick(tight ? [[0, -1], [-1, 0], [0, 1], [1, 0]] : i < 400 ? [[0, -1], [-1, 0]] : [[0, 1], [1, 0]]), w = tight ? r.int(4, 5) : r.int(5, 7), h = tight ? r.int(4, 5) : r.int(5, 7);
    let x = dx && !tight ? o.cx : r.int(o.x + 1, o.x + o.w - 2), y = dy && !tight ? o.cy : r.int(o.y + 1, o.y + o.h - 2); if (!L.tiles[at(x, y)]) continue;
    while (L.tiles[at(x, y)]) { x += dx; y += dy; }
    const front = at(x - dx, y - dy), px = x + dx, py = y + dy; if (L.block[front] || reserved.has(front) || L.traps.some((t) => Math.hypot(t.x - x - 0.5, t.y - y - 0.5) < t.r + 1)) continue;
    // Rock on both sides of the crack and the passage, and all round the hidden room
    if (!solid(Math.min(x, px) - Math.abs(dy), Math.min(y, py) - Math.abs(dx), Math.max(x, px) + Math.abs(dy), Math.max(y, py) + Math.abs(dx))) continue;
    const slide = r.int(-1, 1), v = { w, h, x: dx ? (dx > 0 ? px + 1 : px - w) : px - (w >> 1) + slide, y: dy ? (dy > 0 ? py + 1 : py - h) : py - (h >> 1) + slide };
    if (!solid(v.x - (dx > 0 ? 1 : 2), v.y - (dy > 0 ? 1 : 2), v.x + w - 1 + (dx < 0 ? 1 : 2), v.y + h - 1 + (dy < 0 ? 1 : 2))) continue;
    const kind = r.pick(kettle ? [COPPER] : office ? [0, 13, 0] : deep ? [8, 6, 9] : slum ? [16, 1, 3] : [0, 1, 3]), carve = (a, b, k) => { L.tiles[at(a, b)] = 1; L.kind[at(a, b)] = k; };
    for (let b = v.y; b < v.y + h; b++) for (let a = v.x; a < v.x + w; a++) carve(a, b, kind);
    carve(px, py, kettle ? ENAMEL : office ? 14 : deep ? 8 : 0); L.kind[at(x, y)] = kettle ? ENAMEL : office ? 14 : deep ? 8 : 0;
    Object.assign(v, { cx: v.x + (w >> 1), cy: v.y + (h >> 1), door: { x, y } }); L.vaults.push(v);
    addObj(L, 'crack', x, y, { solid: true, r: 0.7, seed: r.next(), dir: dx ? 1 : 0 });
    // The far wall holds the prize, with a light in two corners
    const far = [v.cx + dx * ((w >> 1) - 1), v.cy + dy * ((h >> 1) - 1)]; addObj(L, 'chest', ...far, { solid: true, seed: r.next(), rich: true });
    for (const [a, b] of [[v.x, v.y], [v.x + w - 1, v.y + h - 1]]) addObj(L, kind === 3 ? 'glowsac' : kind === 9 ? 'bulb' : kettle ? 'lamp' : slum ? 'neon' : 'crystal', a, b, { solid: true, seed: r.next(), hue: r.pick(['#ffd76a', '#c98bff', '#7dffb0']) });
    for (const [a, b] of [[v.x + w - 1, v.y], [v.x, v.y + h - 1]]) if (r.chance(0.7)) addObj(L, 'crate', a, b, { solid: true, breakable: true, seed: r.next() });
  }
}

/**
 * Skully's office: a hidden room like the others, but big enough for a fight, with cabinets along the far wall. It goes in after everything else and leaves it all where it was.
 * @returns the room, or null if there is no rock left to put one in
 */
export function lair(L, seed) {
  const r = new RNG(seed ^ 0x5c0117), W = L.w, H = L.h, at = (x, y) => y * W + x, near = (q, x, y, d) => Math.hypot(q.x - x - 0.5, q.y - y - 0.5) < d, rooms = L.rooms.filter((o) => o.role !== 'start' && o.role !== 'boss'), walk = flowField(L, L.start.x, L.start.y, null, 999);
  const solid = (x0, y0, x1, y1) => { if (x0 < 2 || y0 < 2 || x1 > W - 3 || y1 > H - 3) return false; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (L.tiles[at(x, y)]) return false; return true; };
  for (const [long, deep] of SKULLY.room) for (let i = 0; i < 1500; i++) {
    const o = r.pick(rooms), [dx, dy] = r.pick(i < 700 ? [[0, -1], [-1, 0]] : [[0, 1], [1, 0], [0, -1], [-1, 0]]), w = dx ? deep : long, h = dx ? long : deep; let x = r.int(o.x, o.x + o.w - 1), y = r.int(o.y, o.y + o.h - 1); if (!L.tiles[at(x, y)]) continue;
    while (L.tiles[at(x, y)]) { x += dx; y += dy; } const px = x + dx, py = y + dy, front = [x - dx, y - dy];
    if (L.block[at(...front)] || walk[at(...front)] < 0) continue;
    if (!solid(Math.min(x, px) - Math.abs(dy), Math.min(y, py) - Math.abs(dx), Math.max(x, px) + Math.abs(dy), Math.max(y, py) + Math.abs(dx))) continue;
    const most = ((long - 1) >> 1) - 1, slide = r.int(-most, most), v = { w, h, x: dx ? (dx > 0 ? px + 1 : px - w) : px - (w >> 1) + slide, y: dy ? (dy > 0 ? py + 1 : py - h) : py - (h >> 1) + slide };
    if (!solid(v.x - (dx > 0 ? 1 : 2), v.y - (dy > 0 ? 1 : 2), v.x + w - 1 + (dx < 0 ? 1 : 2), v.y + h - 1 + (dy < 0 ? 1 : 2))) continue;
    if (L.traps.some((t) => near(t, x, y, t.r + 1)) || L.objs.some((q) => near(q, x, y, 1.5) || (q.solid && near(q, ...front, 1.2)))) continue; // last, because it takes the longest
    const carve = (a, b, k) => { L.tiles[at(a, b)] = 1; L.kind[at(a, b)] = k; L.water[at(a, b)] = 0; }; for (let b = v.y; b < v.y + h; b++) for (let a = v.x; a < v.x + w; a++) carve(a, b, 13); carve(px, py, 14); L.kind[at(x, y)] = 14;
    Object.assign(v, { cx: v.x + (w >> 1), cy: v.y + (h >> 1), door: { x, y }, who: SKULLY.key, lair: true }); L.vaults.push(v); L.lair = true; addObj(L, 'crack', x, y, { solid: true, r: 0.7, seed: r.next(), dir: dx ? 1 : 0 });
    // Files along the far wall, with the prize in the middle of them. A lamp in each corner by the door
    const wall = (k, d = 0) => (dx ? [dx > 0 ? v.x + w - 1 - d : v.x + d, v.y + k] : [v.x + k, dy > 0 ? v.y + h - 1 - d : v.y + d]), mid = long >> 1; addObj(L, 'chest', ...wall(mid), { solid: true, seed: r.next(), rich: true });
    for (let k = 0; k < long; k++) if (Math.abs(k - mid) > 1) addObj(L, k === 0 || r.chance(0.82) ? 'cabinet' : 'plant', ...wall(k), { solid: true, seed: r.next(), dir: dx ? 1 : 0 });
    for (const k of [0, long - 1]) addObj(L, 'lamp', ...wall(k, deep - 1), { solid: true, seed: r.next(), hue: '#ffd76a' }); addObj(L, 'desk', ...wall(r.chance(0.5) ? 0 : long - 1, 2), { solid: true, seed: r.next(), dir: dx ? 0 : 1 }); return v;
  }
  return null;
}

const HAZARD_MIX = {
  camp: [{ k: 'steam', w: 5 }, { k: 'fire', w: 2 }], yard: [{ k: 'fire', w: 5 }, { k: 'spikes', w: 3 }, { k: 'ice', w: 2 }], railyard: [{ k: 'spikes', w: 4 }, { k: 'steam', w: 3 }, { k: 'fire', w: 2 }], lockup: [{ k: 'spikes', w: 5 }, { k: 'steam', w: 2 }, { k: 'ice', w: 3 }], nest: [{ k: 'fire', w: 4 }, { k: 'ice', w: 2 }],
  cave: [{ k: 'fire', w: 5 }, { k: 'ice', w: 4 }, { k: 'spikes', w: 1 }], plate: [{ k: 'spikes', w: 6 }, { k: 'ice', w: 3 }, { k: 'fire', w: 2 }],
  store: [{ k: 'spikes', w: 5 }, { k: 'ice', w: 4 }], hive: [{ k: 'fire', w: 4 }, { k: 'ice', w: 2 }], arena: [{ k: 'spikes', w: 1 }],
  cistern: [{ k: 'live', w: 6 }, { k: 'ice', w: 2 }], tiled: [{ k: 'live', w: 4 }, { k: 'steam', w: 5 }], works: [{ k: 'steam', w: 6 }, { k: 'spikes', w: 2 }, { k: 'live', w: 2 }], bloom: [{ k: 'live', w: 4 }, { k: 'ice', w: 2 }],
  boiler: [{ k: 'steam', w: 6 }, { k: 'fire', w: 3 }], turbine: [{ k: 'steam', w: 5 }, { k: 'spikes', w: 4 }], supply: [{ k: 'spikes', w: 1 }],
  stable: [{ k: 'fire', w: 4 }, { k: 'ice', w: 2 }], face: [{ k: 'steam', w: 5 }, { k: 'spikes', w: 3 }, { k: 'fire', w: 2 }],
  cubes: [{ k: 'shredder', w: 1 }], files: [{ k: 'shredder', w: 1 }], lounge: [{ k: 'shredder', w: 5 }, { k: 'ice', w: 2 }], seep: [{ k: 'fire', w: 4 }, { k: 'shredder', w: 3 }],
};
/** How wide each hazard is. Live cables only do harm in water, so they are never put anywhere else. */
const SIZE = { shredder: () => 1, spikes: () => 0.95, steam: () => 1.05, live: (r) => r.range(1.4, 1.8) };
/** Ground that hurts. It is placed last, so a mine dug before hazards existed keeps its exact shape. */
function hazards(L, r, rooms, low, reserved, at, more, deep, office, slum, kettle, tries = 24) {
  const fits = (x, y, rad) => {
    if (Math.hypot(x - L.start.x, y - L.start.y) < 7 || L.traps.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + rad + 0.5)) return false;
    for (let j = Math.floor(y - rad); j <= Math.floor(y + rad); j++) for (let i = Math.floor(x - rad); i <= Math.floor(x + rad); i++) { const k = at(i, j); if (!L.tiles[k] || L.block[k] || reserved.has(k)) return false; }
    return true;
  };
  const wet = (x, y, rad) => { let n = 0; for (let i = 0; i < 8; i++) if (L.water[at(Math.floor(x + Math.cos(i * 0.785) * rad * 0.8), Math.floor(y + Math.sin(i * 0.785) * rad * 0.8))]) n++; return n > 4 && L.water[at(Math.floor(x), Math.floor(y))] > 0; };
  const loose = (x, y, rad) => Math.hypot(x - L.start.x, y - L.start.y) > 7 && L.traps.every((o) => Math.hypot(o.x - x, o.y - y) > o.r + rad + 0.5) && !L.block[at(x | 0, y | 0)] && !reserved.has(at(x | 0, y | 0)); // a cable can lie among the pipes
  const put = (kind, x, y, rad) => { if (kind === 'live' ? !loose(x, y, rad) || !wet(x, y, rad) : !fits(x, y, kind === 'shredder' ? rad + 0.9 : rad)) return false; // a shredder runs for most of a minute, so there has to be room to walk round it
    L.traps.push({ kind, x, y, r: rad, beat: r.next() }); return true; };
  for (const o of rooms) {
    if (o.role || !r.chance((0.42 + low * 0.06) * more) || !HAZARD_MIX[o.style]) continue;
    const kind = r.weighted(HAZARD_MIX[o.style]).k, most = Math.round(r.int(1, o.w * o.h > 90 ? 3 : 2) * more);
    for (let i = 0, n = 0; i < tries && n < most; i++) if (put(kind, r.int(o.x + 1, o.x + o.w - 2) + 0.5, r.int(o.y + 1, o.y + o.h - 2) + 0.5, SIZE[kind] ? SIZE[kind](r) : r.range(1, 1.45))) n++;
  }
  if (office && tries < 25) return; // a twist comes after the furniture, which leaves no room for another shredder, so there it is the pipes over the corridors that failed
  // Spikes in the tunnels, or steam in the streets and the waterworks, where the way past is to time it
  const inRoom = (x, y) => rooms.some((o) => x >= o.x - 1 && y >= o.y - 1 && x <= o.x + o.w && y <= o.y + o.h);
  for (let i = 0, n = 0, most = Math.round(r.int(1, 1 + Math.min(2, low)) * more); i < 400 && n < most; i++) { const x = r.int(2, L.w - 3), y = r.int(2, L.h - 3); if (L.tiles[at(x, y)] && !inRoom(x, y) && put(deep || kettle || office || (slum && r.chance(0.65)) ? 'steam' : 'spikes', x, y, 0.95)) n++; }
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
  place('lamp', 7.5, 9.5, 1); place('lamp', 3.4, 4.6, 1); place('cart', 4, 7, 1);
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
  npc('clerk', 'Dot', 'Shift Clerk', 12, 12, 'clerk', 0.9); addObj(L, 'clockdesk', 13, 11, { solid: true, r: 0.5, turn: 0.7854 });
  addObj(L, 'board', 18, 11, { name: 'Staff Notices', solid: true, r: 0.5 });
  addObj(L, 'fabricator', 11, 22, { name: 'Fabricator', solid: true, r: 0.6 });
  addObj(L, 'stash', 18, 17, { name: 'Stash Locker', solid: true, r: 0.6 });
  for (const [x, y] of [[12, 9], [19, 9], [10, 17], [21, 18], [15, 21], [6, 17], [25, 16], [13, 25]]) addObj(L, 'lamp', x, y, { solid: true, seed: 0.5 });
  // The market is one row between two buildings, with its counters to the square. The vending machine has its back to a wall, next to the fuse boxes
  for (const [x, y, t, dir] of [[7, 8, 'crate'], [7, 7, 'crate'], [22, 20, 'crate'], [23, 21, 'barrel'], [20, 23, 'crate'], [25, 19, 'heap'], [7, 24, 'heap'], [14, 27, 'heap'], [17, 25, 'firedrum'], [17, 27, 'sofa', 1], [19, 25, 'tyres'], [8, 21, 'vending', 1], [4, 14, 'tyres'], [8, 8, 'stall'], [9, 8, 'stall'], [10, 8, 'stall'], [11, 8, 'stall'], [4, 17, 'skip', 1], [21, 26, 'neon'], [17, 7, 'neon']]) if (L.tiles[at(x, y)]) addObj(L, t, x, y, { solid: true, seed: r.next(), dir: dir || 0, hue: t === 'neon' ? (x > 18 ? '#3fe0ff' : '#ff4f9a') : undefined });
  L.start = { x: 15.5, y: 15.5 }; L.town = L.slum = true; L.floor = L.like = 0; L.name = FLOOR_NAMES[0];
  L.explored.fill(1);
  return L;
}
