// What players send each other, and the checks on everything that arrives. Nothing from another computer is used as it came.
import { knownRules } from '../data/rules.js';
import { knownJob, JOBS } from '../data/contracts.js';
import { HOLDS } from '../game/contract.js';
import { BASES } from '../data/bases.js';
import { CLASSES, SKILLS } from '../data/classes.js';
import { STATS } from '../data/stats.js';
import { MONSTERS, ELITE_MODS } from '../data/monsters.js';
import { STAR, cleanStar } from '../data/star.js';
import { MEMOS, cleanBook, cleanForce } from '../data/memos.js';
import { PRESSURE, SHOWS, VALVE } from '../data/kettle.js';
import { hurry } from '../game/memos.js';
import { FOLK, knownFolk } from '../data/folk.js';
import { RELICS } from '../data/relics.js';
import { person } from '../game/folk.js';
import { bestTricks } from '../game/staff.js';
import { TRICKS } from '../data/office.js';
import { SCENERY } from '../data/scenery.js';
import { KINDS, SWITCHES } from '../game/traps.js';
import { stuffOf } from '../game/fx.js';
import { UNIQUE, SET, SET_PIECE, CHIP, PROTOCOL } from '../data/named.js';
import { RARITY } from '../game/items.js';
import { makeMonster } from '../game/monsters.js';
import { blank } from '../game/mapgen.js';
import { ARENA, DEEPEST, likeness, floorName, zoneOf, inSlums, MIDNIGHT } from '../data/depth.js';
import { CYCLE } from '../data/office.js';
import { knownDay } from '../data/daily.js';
import { cleanDead } from '../game/hero.js';
import { uid } from '../core/util.js';
import { TALK } from '../data/motes.js';
import { RHYTHM } from '../data/hewer.js';

/** Raise this when the messages change, so two versions of the game never try to play together. */
export const VERSION = 21;
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
export const num = (v, lo = -1e6, hi = 1e6, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
export const int = (v, lo, hi, d = lo) => Math.round(num(v, lo, hi, d));
/** Town, a floor of the mine, or the arena. */
export const floor = (v) => (v === ARENA ? ARENA : int(v, 0, DEEPEST));
export const hue = (v, d = '#ffffff') => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) ? v : d);
const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
export const text = (v, max = 60) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max) : '');
/** What somebody typed: one line, without marks that turn writing round or pile up over other lines. Cut between letters, never through the middle of one. */
export const line = (v, max = TALK.max) => (typeof v === 'string' ? [...v.slice(0, max * 8).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/([\u0300-\u036f\u0483-\u0489\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]{2})[\u0300-\u036f\u0483-\u0489\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]+/g, '$1').replace(/\s+/g, ' ').trim()].slice(0, max).join('') : '');
const round = (v) => Math.round(v * 1000) / 1000;
/** Shortens numbers and drops anything that is not plain data. */
export const neat = (v) => (typeof v === 'number' ? round(v) : Array.isArray(v) ? v.map(neat) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && typeof x !== 'function').map(([k, x]) => [k, neat(x)])) : typeof v === 'function' || v === undefined ? null : v);
export const cleanDmg = (d) => { const o = {}; for (const k of ['phys', 'heat', 'cryo', 'volt', 'toxin']) if (d?.[k]) o[k] = num(d[k], 0); return o; };
export const cleanStats = (s) => { const o = {}; if (s && typeof s === 'object') for (const k of Object.keys(s)) if (has(STATS, k)) o[k] = num(s[k], -9999, 9999); return o; };
export const cleanPoint = (q) => ({ floor: int(q?.floor, 0, DEEPEST), x: num(q?.x, 0, 200), y: num(q?.y, 0, 200) });

// ---------- effects ----------

const OPT = { z: 1, z1: 1, speed: 1, up: 1, g: 1, life: 1, size: 1, spread: 1, dir: 1, jag: 1, w: 1, glow: 1, thick: 1, to: 1 };
/** The name of a look, or nothing. */
const tag = (v) => (typeof v === 'string' && /^[a-z]{2,12}$/.test(v) ? v : undefined);
const extras = (o) => { const out = {}; if (o && typeof o === 'object') for (const k of Object.keys(o)) if (has(OPT, k)) out[k] = typeof o[k] === 'boolean' ? o[k] : num(o[k], -500, 500); if (tag(o?.as)) out.as = o.as; return out; };
/** One entry per kind of effect: turns received arguments into safe ones for the function of the same name in fx.js. */
export const EFFECTS = {
  burst: (x, y, c, n, o) => [num(x), num(y), hue(c), int(n, 0, 40), extras(o)],
  ring: (x, y, r, c, life, o) => [num(x), num(y), num(r, 0, 20), hue(c), num(life, 0.01, 3), extras(o)],
  flash: (x, y, r, c, life, as) => [num(x), num(y), num(r, 0, 20), hue(c), num(life, 0.01, 3), tag(as)],
  swing: (x, y, dir, reach, c, life, arc, as) => [num(x), num(y), num(dir), num(reach, 0, 10), hue(c), num(life, 0.01, 2), num(arc, 0, 7), tag(as)],
  beam: (x0, y0, x1, y1, c, life, o) => [num(x0), num(y0), num(x1), num(y1), hue(c), num(life, 0.01, 2), extras(o)],
  smoke: (x, y, n, c) => [num(x), num(y), int(n, 0, 20), hue(c, '#555555')],
  chips: (x, y, stuff, n) => [num(x), num(y), stuffOf(int(stuff, 0, 9)), int(n, 0, 20)],
  decal: (x, y, c, s) => [num(x), num(y), hue(c, '#5e1414'), num(s, 0, 4)],
};
const LOOKS = ['bullet', 'bolt', 'fire', 'ice', 'spark', 'acid', 'anchor', 'memo', 'steam', 'ball'];
export const cleanShot = (o) => ({ x: num(o?.x), y: num(o?.y), dir: num(o?.dir), speed: num(o?.speed, 0.5, 40, 14), range: num(o?.range, 0.1, 40, 10), r: num(o?.r, 0.05, 1, 0.16), z: num(o?.z, 0, 80, 17), pierce: int(o?.pierce, 0, 50), look: LOOKS.includes(o?.look) ? o.look : 'bullet', color: hue(o?.color, '#ffe2a0'), erratic: Boolean(o?.erratic), fan: Boolean(o?.fan) });
export const cleanLob = (o) => ({ x: num(o?.x), y: num(o?.y), x1: num(o?.x1), y1: num(o?.y1), z: num(o?.z, 0, 80, 16), color: hue(o?.color, '#6d7a5a') });
export const cleanArea = (o) => { const t = num(o?.t, 0.01, 30); return { x: num(o?.x), y: num(o?.y), r: num(o?.r, 0.1, 10, 1), t, life: t, el: ['toxin', 'cryo', 'haven'].includes(o?.el) ? o.el : 'heat', marker: Boolean(o?.marker), meteor: Boolean(o?.meteor), color: hue(o?.color, '#ff8a3c'), team: 'x', dps: 0, harm: num(o?.harm, 0, 1e4), foe: num(o?.foe, 0, 1e6), tick: 0 }; };

// ---------- items ----------

/** Rebuilds an item from its known parts. Returns null if it is not a real one. */
export function cleanItem(d) {
  if (!d || !has(BASES, d.base) || !has(RARITY, d.rarity)) return null;
  const it = { uid: uid(), base: d.base, ilvl: int(d.ilvl, 1, 99), rarity: d.rarity, known: d.known !== false, stats: cleanStats(d.stats), sockets: int(d.sockets, 0, 6), chips: list(d.chips, 6).filter((c) => has(CHIP, c)) };
  const base = BASES[d.base];
  if (base.dmg) it.dmg = [num(d.dmg?.[0], 0, 9999, base.dmg[0]), num(d.dmg?.[1], 0, 9999, base.dmg[1])];
  if (base.armour) it.armour = num(d.armour, 0, 9999);
  if (d.name) it.name = text(d.name, 48);
  if (['Mil-Spec', 'Salvaged'].includes(d.quality)) it.quality = d.quality;
  if (d.base === 'chip') { if (!has(CHIP, d.chip)) return null; it.chip = d.chip; }
  if (d.base === 'relic') { if (!has(RELICS, d.relic)) return null; it.relic = d.relic; }
  if (d.rarity === 'unique') { if (!has(UNIQUE, d.unique)) return null; it.unique = d.unique; }
  if (d.rarity === 'set') { if (!has(SET, d.set) || !has(SET_PIECE, d.piece)) return null; it.set = d.set; it.piece = d.piece; }
  if (has(PROTOCOL, d.protocol)) it.protocol = d.protocol; if (d.was) it.was = int(d.was, 0, 6);
  return it;
}

// ---------- players ----------

const WORN = ['weapon', 'offhand', 'chest', 'helm', 'gloves', 'belt', 'boots'];
/** How a character looks to others: enough to draw them, nothing else. */
export const packLook = (h) => ({ tricks: h.skills ? bestTricks(h) : h.tricks || [], star: h.star || null, book: h.book || [], folk: h.folk || [], lost: (h.search?.who || []).filter((k) => !h.folk?.includes(k)), name: h.name, cls: h.cls, level: h.level, hardcore: Boolean(h.hardcore), equip: Object.fromEntries(WORN.map((s) => [s, h.equip[s] && { base: h.equip[s].base, rarity: h.equip[s].rarity, protocol: Boolean(h.equip[s].protocol) }])), back: h.alt?.weapon ? { base: h.alt.weapon.base, rarity: h.alt.weapon.rarity } : null });
const cleanWorn = (d) => { const equip = {}; for (const s of WORN) { const i = d?.[s]; equip[s] = i && has(BASES, i.base) && has(RARITY, i.rarity) ? { base: i.base, rarity: i.rarity, protocol: Boolean(i.protocol) } : null; } return equip; };
const knownTricks = (d) => list(d, 2).filter((k) => has(TRICKS, k));
/** What the Replacement has copied. */
const cleanKit = (d) => { if (!has(CLASSES, d?.cls)) return undefined; const equip = cleanWorn(d.equip); return { name: text(d.name, 14) || 'Someone', cls: d.cls, equip, weapon: equip.weapon ? BASES[equip.weapon.base].type : 'fist', tricks: knownTricks(d.tricks) }; };
export function cleanLook(d) {
  if (!has(CLASSES, d?.cls)) return null;
  const equip = cleanWorn(d.equip);
  return { hero: { name: text(d.name, 14) || 'Someone', cls: d.cls, back: cleanWorn({ weapon: d.back }).weapon, level: int(d.level, 1, 99), hardcore: Boolean(d.hardcore), equip, tricks: knownTricks(d.tricks), star: cleanStar(d.star), book: cleanBook(d.book), folk: knownFolk(d.folk), search: { who: knownFolk(d.lost) } }, S: { weapon: { type: equip.weapon ? BASES[equip.weapon.base].type : 'fist' }, lightRadius: 7 } };
}
const PETS = ['drone', 'walker', 'turret', 'flamer', 'pylon', 'mine'], ACTS = ['swing', 'shoot', 'cast'], DEEDS = ['attack', 'fix', ...Object.keys(SKILLS)]; // what somebody is doing, so that friends see the right movement
export function packBody(G) {
  const { p, S } = G, a = p.act;
  return neat([p.x, p.y, p.face, p.walk, (p.moving ? 1 : 0) + (p.dead ? 2 : 0) + (p.dash ? 4 : 0), p.life / S.maxLife, p.barrier > 0 ? p.barrier / p.barrierMax : 0, p.hurt, a ? a.t : -1, a ? a.dur : 0, a ? ACTS.indexOf(a.look) : 0, p.rv || 0,
    G.pets.filter((t) => t.life > 0).map((t) => [t.pid, PETS.indexOf(t.kind), t.x, t.y, t.face, t.walk, t.life / t.maxLife, t.shot > 0 ? 1 : 0, t.form || 0]), p.gait || 0, p.lit, p.mole || 0, a ? DEEDS.indexOf(a.id) : 0, p.lift || 0, Math.floor(p.beats || 0), p.hook?.m.id || p.reel?.m?.id || 0, S.knack?.orbit || 0]);
}
/** Moves a teammate towards what they last told us. far: they went through a door, so jump there. */
export function heedBody(a, d, due, far) {
  const p = a.p, x = num(d[0], 0, 200), y = num(d[1], 0, 200), bits = int(d[4], 0, 7), t = num(d[8], -1, 9);
  if (far || Math.hypot(x - p.x, y - p.y) > 3) Object.assign(p, { x, y, face: num(d[2]), walk: num(d[3]) });
  Object.assign(p, { tx: x, ty: y, tface: num(d[2]), twalk: num(d[3]), due, moving: Boolean(bits & 1), dead: Boolean(bits & 2), life: num(d[5], 0, 1), barrier: num(d[6], 0, 1), barrierMax: 1, hurt: num(d[7], 0, 1), rv: num(d[11], 0, 1) });
  const dur = num(d[9], 0.05, 5, 0.4); const look = ACTS[int(d[10], 0, 2)], id = DEEDS[int(d[16], 0, DEEDS.length - 1)]; p.act = t >= 0 ? { t, dur, fireAt: dur * (look === 'shoot' ? 0.15 : 0.38), look, id } : null; p.gait = num(d[13], -2, 2); p.lit = num(d[14], 0, 11); p.mole = num(d[15], 0, 60); p.lift = num(d[17], 0, 2); p.beats = int(d[18], 0, RHYTHM.most); p.line = int(d[19], 0, 1e9); p.shards = int(d[20], 0, 6); // a chain, and which monster it is in
  const old = new Map(a.pets.map((q) => [q.pid, q]));
  a.pets = list(d[12], 24).map((e) => {
    const pid = int(e?.[0], 0, 1e9), kind = PETS[int(e?.[1], 0, 5)], px = num(e?.[2], 0, 200), py = num(e?.[3], 0, 200), life = num(e?.[6], 0, 1), q = old.get(pid) || { pid, kind, seat: a.seat, x: px, y: py, r: kind === 'walker' ? 0.42 : 0.3, face: num(e?.[4]), walk: num(e?.[5]), maxLife: 1, form: int(e?.[8], 0, 2), taunt: kind === 'walker' && e?.[8] !== 2, untargetable: kind === 'mine', fly: kind === 'drone', flash: 0 };
    if (life < q.life - 0.001) q.flash = 0.1; if (e?.[7]) q.shot = 0.08;
    return Object.assign(q, { tx: px, ty: py, tface: num(e?.[4]), twalk: num(e?.[5]), due, life });
  });
}

// ---------- floors ----------

export const PROPS = ['rock', 'crate', 'barrel', 'cart', 'console', 'spine', 'crystal', 'glowsac', 'lamp', 'chest', 'lift', 'up', 'down', 'sealed', 'rubble', 'crack', 'pump', 'haul', 'box', 'npc', 'valve', 'pipe', 'locker', 'coral', 'bulb', 'desk', 'partition', 'cabinet', 'plant', 'cooler', 'vending', 'sofa', 'table', 'shutter', 'strip', 'stall', 'wagon', 'conduit', 'skip', 'tyres', 'firedrum', 'neon', 'heap', 'timber', 'lode', 'main', 'manger', 'shrine', 'notice', 'aidbox', 'barrier', 'mirror', 'extinguisher', 'fusebox', 'maskbox', 'sandbag', 'cage', 'hatstand', 'heater', 'boiler', 'turbine', 'furnace', 'gauge', 'wetsign', 'relief', 'placard', 'dummy'];
const code = (a) => Array.from(a, (v) => v.toString(36)).join('');
export const packMonster = (m) => neat({ id: m.id, key: m.key, lvl: m.lvl, x: m.x, y: m.y, face: m.face, elite: m.elite, mods: m.mods, kin: m.kin, star: m.star || undefined, name: m.name, life: m.life, maxLife: m.maxLife, dmgK: m.dmgK, loot: m.loot, xp: m.xp, noLoot: Boolean(m.noLoot), quota: m.quota ? true : undefined, risen: m.risen ? true : undefined, bare: m.bare ? true : undefined, kit: m.kit, copy: m.copy ? true : undefined, up: m.state !== 'sleep' });
function cleanMonster(d) {
  if (!has(MONSTERS, d?.key)) return null;
  const m = makeMonster(d.key, int(d.lvl, 1, 2 * DEEPEST + 99), num(d.x, 0, 200), num(d.y, 0, 200), { elite: int(d.elite, 0, 2), mods: list(d.mods, STAR.mods).filter((k) => has(ELITE_MODS, k)), name: text(d.name, 32), kin: d.kin === true, star: text(d.star, 40) || null }), max = num(d.maxLife, 1, 1e9, m.maxLife);
  return Object.assign(m, { id: int(d.id, 0, 1e9), face: num(d.face), maxLife: max, life: num(d.life, 0.001, max, max), dmgK: num(d.dmgK, 0, 1e4, 1), loot: num(d.loot, 0, 5, 1), xp: num(d.xp, 0, 1e6), noLoot: Boolean(d.noLoot), quota: d.quota === true, state: d.up ? 'chase' : 'sleep', risen: d.risen === true, bare: d.bare === true, copy: d.copy === true, kit: m.key === 'double' ? cleanKit(d.kit) : undefined, hidden: Boolean(m.def.lurks) && !d.up });
}
export const cleanMonsters = (d) => list(d, 400).map(cleanMonster).filter(Boolean);

const packTask = (T) => (T ? neat({ id: T.id, i: T.at?.i ?? -1, k: T.k, on: T.on, hold: HOLDS.indexOf(T.hold), done: T.done, quiet: T.quiet, track: T.track }) : null);
/** The floor's part of a contract. Its track has to run over open ground, one tile at a time. */
function cleanTask(d, L) {
  if (!has(JOBS, d?.id)) return undefined; const at = L.objs.find((o) => o.i === d.i && ['pump', 'haul', 'box'].includes(o.type)) || null, track = d.id === 'cart' ? list(d.track, 200).map((q) => [int(q?.[0], 0, L.w - 1), int(q?.[1], 0, L.h - 1)]) : null;
  if (track && (track.length < 2 || at?.type !== 'haul' || track.some(([x, y], i) => !L.tiles[y * L.w + x] || (i && Math.abs(x - track[i - 1][0]) + Math.abs(y - track[i - 1][1]) !== 1)))) return undefined;
  return { id: d.id, at, track, k: num(d.k, 0, track ? track.length - 1 : 1), on: d.on === true, hold: HOLDS[int(d.hold, 0, 2)], done: d.done === true, quiet: d.quiet === true, wave: 0, beat: 0 };
}

/** A floor as it stands now. have: the other side already knows its shape. */
export function packFloor(L, have) {
  const d = { floor: L.floor, objs: L.objs.filter((o) => PROPS.includes(o.type)).map((o) => neat({ i: o.i, type: o.type, x: o.x, y: o.y, r: o.r, solid: o.solid, breakable: o.breakable, seed: o.seed, hue: o.hue, floor: o.floor, open: o.open, hp: o.hp, was: o.was, rich: o.rich, dir: o.dir, on: o.on, face: o.face, npc: o.npc, knock: o.knock, w: o.w, h: o.h, cool: o.cool > 0 ? o.cool : undefined })), memos: L.memos, fuse: neat(L.fuse), task: packTask(L.task), quota: L.quota || null, tide: L.tide, clock: neat(L.clock), psi: neat([L.psi, L.whistle, L.steam]), shows: L.shows.map((q) => [q.id, q.who, q.x, q.y, q.w, q.h, q.done]), held: Boolean(L.held), traps: neat(L.traps.map((o) => [KINDS.indexOf(o.kind), o.x, o.y, o.r, o.beat, ...(o.off || o.read ? [(o.off ? 1 : 0) + (o.read ? 2 : 0)] : [])])), falls: neat(L.falls.map((f) => [f.x, f.y, f.r, f.t])), piles: neat(L.piles.map((q) => [q.x | 0, q.y | 0, q.t, q.s, q.f || 0, q.by || 0, q.xp ? 1 : 0])), mons: L.mons.filter((m) => m.life > 0).map(packMonster), decals: L.decals.slice(-60).map(({ x, y, c, s, a }) => neat({ x, y, c, s, a })) }; // only what is listed: the picture code keeps its own things on these
  if (!have) Object.assign(d, { w: L.w, h: L.h, tiles: code(L.tiles), kind: code(L.kind), water: code(L.water), start: neat(L.start), exit: L.exit ? neat(L.exit) : null, mlvl: L.mlvl });
  return d;
}
export function unpackFloor(d, old) {
  const floor = int(d?.floor, 1, DEEPEST); let L = old;
  if (d.tiles) {
    const w = int(d.w, 8, 128), h = int(d.h, 8, 128), n = w * h; if (typeof d.tiles !== 'string' || typeof d.kind !== 'string' || d.tiles.length !== n || d.kind.length !== n || typeof d.water !== 'string' || d.water.length !== n) return null;
    L = blank(floor, w, h); for (let i = 0; i < n; i++) { L.tiles[i] = d.tiles[i] === '1' ? 1 : 0; L.kind[i] = int(parseInt(d.kind[i], 36), 0, 19); L.water[i] = int(parseInt(d.water[i], 36), 0, 3); }
    const spot = (q) => ({ x: num(q?.x, 1, w - 1), y: num(q?.y, 1, h - 1) });
    Object.assign(L, { floor, like: likeness(floor), zone: zoneOf(floor), slum: inSlums(floor), name: floorName(floor), start: spot(d.start), exit: d.exit ? spot(d.exit) : undefined, mlvl: int(d.mlvl, 1, 2 * DEEPEST + 99) });
  }
  if (!L) return null; L.tide = int(d.tide, 0, 2); L.clock = L.zone === 2 ? num(d.clock, 0, CYCLE - 0.001) : -1; [L.psi, L.whistle, L.steam] = L.zone === 4 ? [num(d.psi?.[0], 0, 100), num(d.psi?.[1], 0, PRESSURE.warn), num(d.psi?.[2], 0, PRESSURE.blow)] : [-1, 0, 0]; L.held = d.held === true; L.bright = null; L.memos = cleanForce(d.memos); L.fuse = num(d.fuse, 0, 99); if (d.tiles) L.swell = L.tide;
  L.objs = list(d.objs, 600).filter((o) => PROPS.includes(o?.type) && (o.type !== 'npc' || has(FOLK, o.npc))).map((o) => ({ i: int(o.i, 0, 1e4), type: o.type, x: num(o.x, 0, L.w - 0.01), y: num(o.y, 0, L.h - 0.01), r: num(o.r, 0, 3, 0.45), solid: Boolean(o.solid), breakable: Boolean(o.breakable), seed: num(o.seed, 0, 1, 0.5), hue: hue(o.hue, '#6fd8ff'), floor: int(o.floor, 0, DEEPEST), open: Boolean(o.open), hp: has(SCENERY, o.type) && o.hp ? num(o.hp, 0.01, 20) : undefined, was: has(SCENERY, o.was) ? o.was : 'rock', rich: o.rich === true, dir: int(o.dir, 0, 1), on: o.on === true, face: num(o.face, -7, 7), knock: o.knock === true, w: int(o.w, 0, 12), h: int(o.h, 0, 12), cool: num(o.cool, 0, VALVE.cool), ...(o.type === 'npc' ? person(o.npc, num(o.x, 0, L.w - 0.01), num(o.y, 0, L.h - 0.01), { lost: true }) : {}) }));
  for (const o of L.objs) if (o.was === 'crack' && o.type === 'rubble') { const i = (o.y | 0) * L.w + (o.x | 0); if (!L.tiles[i]) { L.tiles[i] = 1; if (L.view) L.view.stale = true; } } // broken while you were elsewhere
  L.traps = list(d.traps, 80).filter((q) => Array.isArray(q) && KINDS[q[0]]).map(([k, x, y, r, beat, off]) => ({ kind: KINDS[k], off: Boolean(off & 1) && SWITCHES.includes(KINDS[k]), read: Boolean(off & 2), x: num(x, 0, L.w), y: num(y, 0, L.h), r: num(r, 0.2, 3, 1), beat: num(beat, 0, 1) })); hurry(L);
  L.shows = list(d.shows, SHOWS).filter((q) => Array.isArray(q) && has(MEMOS, q[0])).map(([id, who, x, y, w, h, done]) => ({ id, who: text(who, 60), x: int(x, 0, L.w - 1), y: int(y, 0, L.h - 1), w: int(w, 1, 30), h: int(h, 1, 30), done: done === true }));
  L.block.fill(0); for (const o of L.objs) if (o.solid) L.block[(o.y | 0) * L.w + (o.x | 0)] = o.type === 'shutter' ? 2 : 1;
  L.falls = list(d.falls, 20).map((f) => ({ x: num(f?.[0], 0, L.w), y: num(f?.[1], 0, L.h), r: num(f?.[2], 0.5, 4, 2), t: num(f?.[3], 0, 5) })); L.piles = [];
  for (const q of list(d.piles, 200)) { const x = int(q?.[0], 0, L.w - 1), y = int(q?.[1], 0, L.h - 1), i = y * L.w + x, t = num(q?.[2], 0, 30); if (!L.tiles[i] || L.block[i]) continue; if (t > 0) L.block[i] = 2; L.piles.push({ x: x + 0.5, y: y + 0.5, t, s: num(q?.[3], 0, 1), f: int(q?.[4], 0, 1e9), r: 0.5, by: int(q?.[5], 0, 3), xp: q?.[6] === 1 }); }
  L.quota = d.quota && typeof d.quota === 'object' ? { n: int(d.quota.n, 0, 1e4), need: int(d.quota.need, 0, 1e4), boss: d.quota.boss === true } : null; const down = L.objs.find((o) => o.type === 'down'); if (down && !L.exit) L.exit = { x: down.x, y: down.y + 1 };
  L.task = cleanTask(d.task, L); L.mons = cleanMonsters(d.mons); L.born = []; L.items = L.items.filter((g) => !g.sid); L.mapDirty = true;
  L.decals = list(d.decals, 60).map((q) => ({ x: num(q?.x), y: num(q?.y), c: hue(q?.c, '#5e1414'), s: num(q?.s, 0, 4), a: num(q?.a) }));
  return L;
}
export const packRun = (r) => ({ seed: r.seed, shift: r.shift || 0, tier: r.tier, rules: knownRules(r.rules), job: knownJob(r.job), lifts: r.lifts.slice(-60), cleared: cleanDead(r.cleared), over: r.over, dig: r.dig, met: r.met, daily: r.daily, clock: neat(r.clock), deaths: r.deaths, finish: r.finish });
export const cleanRun = (d) => ({ seed: int(d?.seed, 0, 2 ** 32, 1), shift: int(d?.shift, 0, 2 ** 32), tier: int(d?.tier, 1, MIDNIGHT), rules: knownRules(d?.rules), job: knownJob(d?.job), lifts: list(d?.lifts, 60).map((f) => int(f, 1, DEEPEST)), cleared: cleanDead(d?.cleared), corpses: [],
  over: d?.over === true, dig: int(d?.dig, 0, 1e6), met: int(d?.met, 0, DEEPEST), daily: knownDay(d?.daily), clock: num(d?.clock, 0, 1e6), deaths: int(d?.deaths, 0, 999), finish: int(d?.finish, 0, 1e6) });

// ---------- comparing notes ----------

const mix = (n) => Math.imul(n ^ (n >>> 15), 2654435761) >>> 0;
const total = (l, f) => { let h = 0; for (const o of l) h = (h + mix(f(o))) >>> 0; return h; };
/** What each number in a digest is about. */
export const SAME = ['monsters', 'scenery', 'walls', 'traps', 'things on the ground', 'lifts and shafts'];
/**
 * A floor in six numbers, to tell whether two computers see the same one. They are sums, so something that only one side has makes the same difference every time,
 * while what is still on its way makes a different one each time. @param ground ids of what was dropped from bags
 */
export const digest = (L, run, ground) => [
  total(L.mons.filter((m) => m.life > 0), (m) => m.id), total(L.objs.filter((o) => o.i !== undefined && PROPS.includes(o.type)), (o) => o.i * 512 + PROPS.indexOf(o.type) * 4 + (o.solid ? 1 : 0) + (o.open && o.type !== 'rubble' ? 2 : 0)),
  L.tiles.reduce((a, b) => a + b, 0), total(L.traps.keys(), (i) => i * 2 + (L.traps[i].off ? 1 : 0)), total(ground, (sid) => sid), (total(new Set(run.lifts), (f) => f) + Object.keys(run.cleared).length * 997 + run.met * 7919) >>> 0];
