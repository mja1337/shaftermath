// The Kettle at work: pressure, the valves that let it out, the whistle, and the steam that comes up through the grating. And the Training Wing, where your own accidents are on show.
//   L.psi      from 0 to 100, and -1 on every other floor
//   L.whistle  seconds until the steam comes, while the whistle blows
//   L.steam    seconds of steam still to come
//   L.shows    the exhibits of the Training Wing: [{ id, who, x, y, w, h, done }]
// The host's browser decides how high the pressure is and when the whistle goes. Every browser works out what steam does to its own player, and the host's what it does to monsters.
import { GRATE, PRESSURE, RICH, HEAT, CLINKER, VALVE, SCALD, LAGGING, REGULATOR, STAGE, SHOWS } from '../data/kettle.js';
import { MEMOS, STANDARD } from '../data/memos.js';
import { scale, ELITE_MODS } from '../data/monsters.js';
import { hurtPlayer, hurtPet, hurtMonster, blastPlayers, foesIn, area, alive } from './combat.js';
import { those, certify, heading, wording } from './memos.js';
import { RUIN, ruin } from './traps.js';
import { rollDrops } from './loot.js';
import { add } from './contract.js';
import { flowField, isFree } from './path.js';
import { burst, float, quake, ring, smoke } from './fx.js';
import { sfx } from '../core/audio.js';
import { RNG, clamp, rng } from '../core/util.js';

/** STEAM is for anything bright. In a cloud, where the light falls on it, it is PUFF. */
export const STEAM = '#e8f4f2', PUFF = '#8c9b98', GREEN = '#7dffb0';
export const boils = (L) => L.psi >= 0;
export const low = (L) => boils(L) && L.psi < PRESSURE.low && !(L.steam > 0);
export const high = (L) => L.psi >= PRESSURE.high;
/** Whether steam can reach you here: only through the grating. */
export const grated = (L, x, y) => L.kind[(y | 0) * L.w + (x | 0)] === GRATE;
/** What stands on this floor, in a line for the list under the map: { name, say, bad }. Null on floors without any pressure. */
export function gaugeLine(L) {
  if (!boils(L)) return null; if (L.steam > 0) return { name: 'Steam', bad: true, say: `Stay off the grating for ${Math.ceil(L.steam)} s` };
  if (L.whistle > 0) return { name: 'The whistle', bad: true, say: `Get onto solid floor. Steam comes through the grating in ${Math.ceil(L.whistle)} s` };
  const hot = high(L), at = L.mons.find((m) => m.def.governs && alive(m) && m.state !== 'sleep'); if (at) return { name: `Pressure ${Math.floor(L.psi)}%`, bad: false, say: hot ? 'The Regulator’s plates are open. Hit it now, and mind the whistle at 100%' : `The Regulator’s plates open at ${PRESSURE.high}%. Until then little gets through` };
  return { name: `Pressure ${Math.floor(L.psi)}%`, bad: hot, say: hot ? 'Monsters are faster and drop much more. At 100% there is steam. A valve lets some out' : low(L) ? 'Monsters are slow and tough, and drop the usual' : 'Rising. High pressure means more loot, then steam. A valve lets some out' };
}

// ---------- pressure ----------

/** The Regulator is dead, and nothing puts the pressure up any more. */
const over = (L) => Boolean(L.bossAt) && !L.mons.some((m) => m.def.governs && alive(m)) && !L.born.some((m) => m.def.governs);
/** Lets more in, or some out. Only where the host's browser runs the floor, and not while the whistle blows. */
export function press(G, n) { const L = G.level; if (!G.auth || !boils(L) || L.whistle > 0 || L.steam > 0 || (n > 0 && over(L))) return; L.psi = clamp(L.psi + n, 0, 100); }
/** What a floor of the Kettle adds to your finds at high pressure. */
export const rich = (L) => (high(L) ? RICH : null);
/** Does something here without telling the others, because their own browsers do it too. */
function here(G, fn) { if (!G.here) return; const wire = G.wire; G.wire = null; fn(); G.wire = wire; }
/** Everyone hears what the host has decided, also between steps, which is when a click on a valve is dealt with. */
const tell = (G) => { const L = G.level; if (G.auth) G.party?.wireFor(G)?.('psi', L.psi, L.whistle, L.steam); };
/** The whistle, the steam and the quiet after it, as you see and hear them. */
function hear(G, whistled, steamed) {
  const L = G.level; here(G, () => {
    if (L.whistle > 0 && !whistled) { sfx('whistle'); G.shake = Math.max(G.shake, 3); G.banner('The Whistle', 'Get onto solid floor. Steam comes up through the grating', '#ffe45c'); }
    else if (L.steam > 0 && !steamed) { sfx('steam_up'); G.shake = Math.max(G.shake, 9); G.rumble?.(0.8, 0.8, 300); } else if (steamed && !(L.steam > 0)) sfx('steam_down');
  });
}
/** What the host says. */
export function heedSteam(G, psi, whistle, steam) { const L = G.level, w = L.whistle > 0, s = L.steam > 0; if (!boils(L)) return; Object.assign(L, { psi: clamp(psi, 0, 100), whistle: clamp(whistle, 0, PRESSURE.warn), steam: clamp(steam, 0, PRESSURE.blow) }); hear(G, w, s); }

/** One step for the pipes of a floor. Runs in every browser that is on it, and in the host's. */
export function tickKettle(G, dt) {
  const L = G.level; if (!boils(L)) return; const w = L.whistle > 0, s = L.steam > 0; let news = false; if (w && G.auth && over(L)) { L.whistle = 0; tell(G); return; } // nobody is left to blow it
  if (s) {
    L.steam = Math.max(G.auth ? 0 : 0.001, L.steam - dt); L.psi = Math.max(PRESSURE.after, L.psi - (dt * (100 - PRESSURE.after)) / PRESSURE.blow); scald(G, dt); if (!L.steam) news = true;
  } else if (w) {
    L.whistle = Math.max(G.auth ? 0 : 0.001, L.whistle - dt); if (!L.whistle) { L.steam = PRESSURE.blow; L.scaldT = 0; news = true; } // the others wait for the host to say so
  } else if (G.auth) {
    const boss = L.mons.find((m) => m.def.governs && alive(m)); L.psi += PRESSURE.rise * (boss ? (boss.state === 'sleep' ? 0 : PRESSURE.boss) : over(L) ? -PRESSURE.fall : 1) * dt; if (L.psi < 0) L.psi = 0; // off the boil for good, once it is dead
    if (L.psi >= 100) { L.psi = 100; L.whistle = PRESSURE.warn; news = true; }
  }
  if (news) { tell(G); hear(G, w, s); }
  const quiet = !high(L), read = L.traps.some((t) => t.read) && !L.mons.some((m) => m.def.governs && alive(m)); for (const t of L.traps) if (t.read) t.hush = read; else if (t.kind === 'steam') t.hush = quiet; // only pipes that are full can leak, and what the Regulator had put in goes when it does
  for (const o of those(L, 'relief')) { o.cool = Math.max(0, (o.cool || 0) - dt); if (o.jet > 0) { o.jet -= dt; jet(G, o, dt); } }
  if (G.auth) for (const m of L.mons) if (m.def.lagged && !m.bare && m.life < m.maxLife * LAGGING.off) strip(G, m);
  if (G.auth) L.shows.forEach((q, i) => { if (!q.done && !L.mons.some((m) => m.show === i && alive(m)) && !L.born.some((m) => m.show === i)) { G.wire?.('show', i); passed(G, i); } });
}
/** Steam through the grating, on everybody who is standing on it. */
function scald(G, dt) {
  const L = G.level, k = scale(L.mlvl), { p } = G; if ((L.scaldT = (L.scaldT || 0) - dt) > 0) return; L.scaldT = PRESSURE.every;
  if (G.here !== false && !p.dead && !p.dash && grated(L, p.x, p.y)) hurtPlayer(G, { heat: PRESSURE.hit * k.dmg }, { name: 'Loose Steam', lvl: L.mlvl, def: {}, slow: 0, hazard: true }, { dot: true, area: true });
  for (const t of G.pets) if (t.life > 0 && !t.untargetable && grated(L, t.x, t.y)) ruin(G, t, 'heat', RUIN.loose * PRESSURE.every);
  if (G.auth) for (const m of [...L.mons]) if (alive(m) && m.state !== 'sleep' && !m.hidden && m.def.speed && grated(L, m.x, m.y)) { G.spot = m; soften(G, m); hurtMonster(G, m, { heat: PRESSURE.foe * k.life }, { src: 'env', dot: true }); }
}

// ---------- valves ----------

/** The floor a valve's jet covers: a line along the wall it is on, both ways, until something is in the way. Worked out once. */
export function lane(L, o) {
  if (o.lane) return o.lane; const x = o.x | 0, y = o.y | 0, reach = (s) => { let n = 0; while (n < VALVE.reach) { const a = x + (o.dir ? 0 : s * (n + 1)), b = y + (o.dir ? s * (n + 1) : 0); if (!L.tiles[b * L.w + a]) break; n++; } return n + 0.5; };
  return (o.lane = { x: x + 0.5 + (o.dir ? 0.35 : 0), y: y + 0.5 + (o.dir ? 0 : 0.35), back: reach(-1), on: reach(1) });
}
/** How far along the jet of a valve something is, or null if it is not in it. */
export function inJet(L, o, e) { const q = lane(L, o), u = o.dir ? e.y - q.y : e.x - q.x, v = Math.abs(o.dir ? e.x - q.x : e.y - q.y); return v < VALVE.r + (e.r || 0.3) * 0.4 && Math.abs(u) > VALVE.near && u < q.on && u > -q.back ? u : null; }
function jet(G, o, dt) {
  const L = G.level, k = scale(L.mlvl), { p } = G; if ((o.jetT = (o.jetT || 0) - dt) > 0) return; o.jetT = 0.25;
  if (G.here !== false && !p.dead && !p.dash && inJet(L, o, p) !== null) hurtPlayer(G, { heat: VALVE.hit * 0.25 * k.dmg }, { name: 'Loose Steam', lvl: L.mlvl, def: {}, slow: 0, hazard: true }, { dot: true, area: true });
  if (G.here !== false) for (const t of G.pets) if (t.life > 0 && !t.untargetable && inJet(L, o, t) !== null) ruin(G, t, 'heat', RUIN.loose * 0.25);
  if (G.auth) for (const m of [...L.mons]) if (alive(m) && !m.hidden && inJet(L, o, m) !== null) { G.spot = m; soften(G, m); hurtMonster(G, m, { heat: VALVE.foe * 0.25 * k.life }, { src: 'env', dot: true, slow: 0.8 }); }
}
/** Somebody has turned it. */
export function vent(G, o) {
  if (o.cool > 0) return; const L = G.level; o.cool = VALVE.cool; o.jet = VALVE.time; o.jetT = 0;
  if (G.auth && !(L.steam > 0)) { const late = L.whistle > 0; L.whistle = 0; L.psi = clamp(L.psi - VALVE.vents, 0, 100); tell(G); if (late) hear(G, true, false); }
  here(G, () => { sfx('vent', undefined, 1, o); burst(G, o.x, o.y, STEAM, 16, { speed: 3, up: 60, z: 22 }); G.shake = Math.max(G.shake, 3); });
}
export function useValve(G, o) { if (o.cool > 0) { G.warn(`That valve is too hot to touch for ${Math.ceil(o.cool)} s`); return; } const late = G.level.whistle > 0; G.party?.wire('valve', o.i); vent(G, o); float(G, G.p.x, G.p.y, late ? 'Just in time' : 'Vented', GREEN, 13); }

// ---------- what pressure does to monsters ----------

/** Their pace, next to the usual one. */
export function pep(L, m) { if (!boils(L)) return 1; const t = m.def.brittle ? CLINKER : HEAT; return low(L) ? t.low.pace : high(L) ? t.high.pace : 1; }
/** The share of a hit that gets through. */
export function temper(L, m) {
  if (!boils(L)) return 1; if (m.def.governs) return high(L) || L.steam > 0 ? REGULATOR.open : REGULATOR.sealed; const t = m.def.brittle ? CLINKER : HEAT;
  return (low(L) ? t.low.takes : high(L) ? t.high.takes : 1) * (m.def.lagged && !m.bare ? LAGGING.takes : 1);
}
/** Lagging does not survive steam. */
const soften = (G, m) => { if (m.def.lagged && !m.bare) strip(G, m); };
export function strip(G, m) { m.bare = true; burst(G, m.x, m.y, '#e6dcc0', 26, { speed: 3, up: 90, z: 26 }); smoke(G, m.x, m.y, 5, '#efe6cf'); float(G, m.x, m.y - 0.6, 'Lagging off', '#ffe9b0', 13); sfx('strip', undefined, 1, m); }
/** What is left of a Boilerhand: a good deal of steam, a moment later. It does not care who is standing there. */
export function burstPipe(G, m) {
  const { x, y } = m, k = scale(m.lvl).life, d = rng.range(0.85, 1.15) * SCALD.hit * m.dmgK; area(G, { x, y, r: SCALD.r, t: 0.55, marker: true, color: STEAM, team: 'm' }); sfx('hiss', undefined, 1, m);
  G.after(0.55, () => { ring(G, x, y, SCALD.r, STEAM, 0.4, { thick: true }); burst(G, x, y, STEAM, 26, { speed: 4, up: 110 }); smoke(G, x, y, 8, '#dfe9e6'); sfx('jet', 1, 1, { x, y }); for (const q of foesIn(G, x, y, SCALD.r)) { soften(G, q); hurtMonster(G, q, { heat: SCALD.foe * k }, { src: 'env' }); } blastPlayers(G, x, y, SCALD.r, { heat: d }, null); });
}

// ---------- the Training Wing ----------

/** What the exhibits are about: causes from the books of whoever is here, not yet certified, newest first and turn about. Then the standard ones. */
export function repertoire(books, n) {
  const many = books.length > 1, l = books.map(({ name, book }) => ({ name, l: (book || []).filter((m) => !m.cert).sort((a, b) => b.at - a.at) })), out = [];
  for (let i = 0; out.length < n && l.some((b) => b.l[i]); i++) for (const b of l) { const m = b.l[i], had = m && out.find((q) => q.id === m.id); if (!m) continue; if (had) { if (many && !had.who.includes(b.name)) had.who.push(b.name); } else if (out.length < n) out.push({ id: m.id, who: [b.name] }); }
  for (const id of STANDARD) if (out.length < n && !out.some((q) => q.id === id)) out.push({ id, who: [] }); return out;
}
const TRAP_R = { live: 1.3, spikes: 0.95 };
/** Puts the exhibits up. Each has a placard at the way in, dummies dressed as whoever it happened to, and what did it. */
export function stage(L, books, seed) {
  const rooms = L.rooms.filter((o) => o.role === 'show'); if (!rooms.length) return; const r = new RNG((seed ^ Math.imul(L.floor + 211, 0x51ed270b)) >>> 0), from = flowField(L, L.start.x, L.start.y, null, 900), far = (o) => from[o.cy * L.w + o.cx];
  const list = repertoire(books, Math.min(SHOWS, rooms.length)); rooms.sort((a, b) => far(a) - far(b));
  rooms.forEach((o, i) => { const s = list[i]; if (!s) { o.quiet = false; return; } L.shows.push({ id: s.id, who: s.who.join(' and '), x: o.x, y: o.y, w: o.w, h: o.h, done: false }); furnish(L, r, o, s, from); });
}
function furnish(L, r, o, { id }, from) {
  const S = STAGE[id], tiles = r.shuffle(Array.from({ length: o.w * o.h }, (_, i) => [o.x + (i % o.w), o.y + ((i / o.w) | 0)])), keep = (x, y, d) => !L.task?.track?.some(([a, b]) => Math.abs(a - x) < 2 && Math.abs(b - y) < 2) && L.objs.every((q) => Math.hypot(q.x - x - 0.5, q.y - y - 0.5) > (q.type === 'crack' || q.type === 'pump' || q.type === 'box' || q.type === 'shrine' ? 2.2 : d));
  const clear = (x, y, d = 1) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const k = (y + b) * L.w + x + a; if (!L.tiles[k] || L.block[k]) return false; } return keep(x, y, d) && L.traps.every((t) => Math.hypot(t.x - x - 0.5, t.y - y - 0.5) > t.r + 0.7); };
  const inner = ([x, y]) => x > o.x && y > o.y && x < o.x + o.w - 1 && y < o.y + o.h - 1, near = [...tiles].filter(inner).sort((a, b) => from[a[1] * L.w + a[0]] - from[b[1] * L.w + b[0]]);
  const sign = near.find(([x, y]) => clear(x, y)); if (sign) add(L, 'placard', ...sign, { solid: true, r: 0.4, seed: r.next() });
  if (S.traps) { const [kind, n] = S.traps; let k = 0; for (const [x, y] of tiles) { if (k >= n) break; const rad = TRAP_R[kind] || r.range(1, 1.4), c = { x: x + 0.5, y: y + 0.5 }; if (inner([x, y]) && isFree(L, c.x, c.y, 0.4) && keep(x, y, rad + 0.3) && L.traps.every((t) => Math.hypot(t.x - c.x, t.y - c.y) > t.r + rad + 0.5)) { L.traps.push({ kind, ...c, r: rad, beat: r.next() }); k++; } } }
  if (S.bags) for (let g = 0; g < 2; g++) { const s = tiles.find(([x, y]) => inner([x, y]) && inner([x + 2, y]) && [0, 1, 2].every((i) => clear(x + i, y, 1.4))); if (s) for (let i = 0; i < 3; i++) add(L, 'sandbag', s[0] + i, s[1], { solid: true, r: 0.46, dir: 0, seed: r.next() }); }
  for (let i = 0, k = 0; i < tiles.length && k < (S.barrels || 0); i++) if (inner(tiles[i]) && clear(...tiles[i], 1.2)) { add(L, 'barrel', ...tiles[i], { solid: true, breakable: true, seed: r.next() }); k++; }
  for (let i = 0, k = 0; i < tiles.length && k < 3; i++) if (inner(tiles[i]) && clear(...tiles[i], 1.3)) { add(L, 'dummy', ...tiles[i], { solid: true, r: 0.32, seed: r.next(), dir: r.int(0, 1) }); k++; }
}
/** Who is in an exhibit, for spawnFloor: [key, how many, options]. */
export function castOf(id, mods) { const S = STAGE[id]; return S.mons.map(([key, n], i) => [key, n, i || !S.lead ? null : { elite: 2, mods: [...new Set([...(Object.hasOwn(ELITE_MODS, S.lead) ? [S.lead] : []), ...mods])] }]); }
/** An exhibit has been dealt with. Whoever has that memo gets a certificate, and everybody gets something out of the case. */
export function passed(G, i) {
  const L = G.level, q = L.shows[i]; if (!q || q.done) return; q.done = true; const at = L.objs.find((o) => o.type === 'placard' && o.x > q.x && o.x < q.x + q.w && o.y > q.y && o.y < q.y + q.h); if (at) at.open = true; if (!G.here) return;
  const { hero } = G, x = q.x + q.w / 2, y = q.y + q.h / 2, m = hero.book?.find((v) => v.id === q.id), won = certify(hero, q.id);
  here(G, () => { sfx('job_done'); G.scatter(rollDrops('vault', L.mlvl, G.luck()), x, y); burst(G, x, y, '#ffe9a0', 26, { glow: true, up: 130 }); });
  if (won) { G.banner('Certificate of Competence', `${heading(m)}: you keep the help, and the catch is gone`, GREEN); } else G.message(`Exhibit passed: ${MEMOS[q.id].name}`, GREEN); G.save();
}
/** What it says on a placard. */
export function readPlacard(G, o) {
  const q = G.level.shows.find((s) => o.x > s.x && o.x < s.x + s.w && o.y > s.y && o.y < s.y + s.h); if (!q) return; const own = G.hero.book?.find((m) => m.id === q.id && !m.cert);
  G.message(q.done ? `${MEMOS[q.id].name}. Passed` : `Exhibit: ${MEMOS[q.id].name}. DO NOT DO THIS. ${own ? 'Beat everything in here for a certificate: you keep what helps, and lose the catch' : 'Beat everything in here for what is in the case'}`, MEMOS[q.id].color); if (own && !q.done) G.message(wording(own, G.hero.name), '#e8dcc0');
}
/** The name of an exhibit, by where you stand. */
export const exhibitAt = (L, p) => L.shows.find((s) => p.x > s.x && p.x < s.x + s.w && p.y > s.y && p.y < s.y + s.h) || null;
