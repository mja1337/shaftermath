// What you can hear from where you stand. It only watches the game, so the rules never wait for sound, and in co-op
// everyone hears their own surroundings.
import { ear, mood, setRoom, setMuffle, sfx, heard, loops } from '../core/audio.js';
import { hasLOS } from '../game/path.js';
import { FIRST, nth, MIDNIGHT } from '../data/depth.js';
import { clamp, lerp } from '../core/util.js';
import { pulse, HAZARDS } from '../game/traps.js';
import { BUGS } from '../game/monsters.js';
import { wetAt } from '../game/water.js';
import { working, late } from '../game/office.js';
import { GRATE } from '../data/kettle.js';

const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
const FLOOR = { 1: 'metal', 2: 'metal', 3: 'flesh', 5: 'metal', 6: 'tile', 7: 'metal', 9: 'flesh', 13: 'carpet', 14: 'tile', 15: 'tile', 17: 'tile', 18: 'tile', 19: 'metal' };
/** The same under the Lid: 0 is the town. Trains overhead, and somebody else's radio. */
const UNDER = {
  0: ['far_train', 'far_train', 'far_radio', 'far_tannoy', 'far_clang', 'far_drip'],
  1: ['far_train', 'far_radio', 'far_radio', 'far_drip', 'far_buzz', 'far_steam'],
  2: ['far_buzz', 'far_buzz', 'far_radio', 'far_train', 'far_creak', 'far_skitter'],
  3: ['far_train', 'far_clang', 'far_clang', 'far_creak', 'far_howl', 'far_steam'],
  4: ['far_heave', 'far_heave', 'far_pump', 'far_howl', 'far_creak'],
};
/** What goes on in the distance, floor by floor. Listed twice means twice as often. */
const DISTANT = {
  0: ['far_gust', 'far_gust', 'far_radio', 'far_tannoy', 'far_clang'],
  1: ['far_drip', 'far_drip', 'far_clang', 'far_steam', 'far_buzz', 'far_creak'],
  2: ['far_clang', 'far_steam', 'far_buzz', 'far_creak', 'far_skitter', 'far_drip'],
  3: ['far_drip', 'far_rocks', 'far_rocks', 'far_creak', 'far_skitter', 'far_howl', 'far_gust'],
  4: ['far_heave', 'far_heave', 'far_rocks', 'far_howl', 'far_creak'],
  5: ['far_drip', 'far_drip', 'far_drip', 'far_slosh', 'far_steam', 'far_creak'],
  6: ['far_pump', 'far_pump', 'far_steam', 'far_drip', 'far_clang', 'far_slosh'],
  7: ['far_bubbles', 'far_slosh', 'far_moan', 'far_drip', 'far_creak'],
  8: ['far_moan', 'far_moan', 'far_slosh', 'far_pump', 'far_bubbles'],
  9: ['far_phone', 'far_phone', 'far_typing', 'far_tannoy', 'far_cough', 'far_hum'],
  10: ['far_typing', 'far_typing', 'far_phone', 'far_cough', 'far_radio', 'far_hum'],
  11: ['far_hum', 'far_door', 'far_typing', 'far_creak', 'far_cough'],
  12: ['far_phone', 'far_hum', 'far_door', 'far_tannoy', 'far_creak'],
  13: ['far_picks', 'far_picks', 'far_picks', 'far_creak', 'far_rocks', 'far_steam'],
  14: ['far_hooves', 'far_hooves', 'far_picks', 'far_creak', 'far_drip', 'far_gust'],
  15: ['far_creak', 'far_creak', 'far_rocks', 'far_rocks', 'far_picks', 'far_drill'],
  16: ['far_drill', 'far_drill', 'far_picks', 'far_steam', 'far_heave', 'far_rocks'],
  17: ['far_kettle', 'far_mop', 'far_mop', 'far_steam', 'far_tannoy', 'far_furnace'],
  18: ['far_turbine', 'far_turbine', 'far_turbine', 'far_furnace', 'far_steam', 'far_clang'],
  19: ['far_mop', 'far_tannoy', 'far_kettle', 'far_door', 'far_cough', 'far_steam'],
  20: ['far_kettle', 'far_kettle', 'far_heave', 'far_furnace', 'far_steam', 'far_turbine'],
};
/** Head Office once everyone should have gone home. */
const AFTER = ['far_hum', 'far_door', 'far_door', 'far_creak', 'far_cough', 'far_phone', 'far_howl'];
const HEAVY = { loader: 0.8, cutter: 0.7, foreman: 1, shellback: 0.7, angler: 0.6, officer: 1, guard: 0.42, chair: 0.9, treasurer: 0.6, pony: 0.32, timberman: 0.8, lagger: 0.72, stoker: 0.8, regulator: 1 };
const LOOPS = ['portal', 'fire', 'gas', 'sac', 'machine', 'water', 'boss', 'boil'];
export const kin = (m) => (m.def.governs ? 'machine' : m.def.brittle ? 'cinder' : m.def.floors[0] > 16 && !m.def.machine ? 'stoke' : m.def.shrieks || m.def.spawns === 'canary' ? 'bird' : m.def.charges ? 'pony' : m.def.machine ? 'machine' : BUGS.includes(m.def.look) || m.def.look === 'stalker' ? 'bug' : m.def.floats ? 'jelly' : m.def.floors[0] > 12 && !m.def.unique && !m.def.boss ? 'crew' : m.def.floors[0] > 8 ? 'staff' : m.def.floors[0] > 4 ? 'wet' : 'flesh');
const REACH = 13;

/** How much life is worth worrying about: 0 from 40% up, 1 at 8%. */
export const peril = (G) => (!G || G.p.dead ? 0 : clamp((0.4 - G.p.life / G.S.maxLife) / 0.32, 0, 1));

export class Ears {
  constructor() { this.feet = new WeakMap(); this.was = new WeakMap(); this.level = null; this.distant = 2; this.vocal = 1; this.beat = 0; this.pulse = 0; this.near = 0; this.tolls = 0; this.toll = 0; }

  /** @param G the game, or null on the title screen @param still true while a menu holds the game */
  update(G, dt, still) {
    this.pulse = Math.max(0, this.pulse - dt * 2.6);
    if (!G) { this.level = null; setRoom('town'); setMuffle(0); this.quiet(); mood({ place: 'town', title: true, floor: 0, tier: 1, danger: 0, boss: 0 }, dt); return; }
    const { p, level: L } = G, low = peril(G);
    ear.x = p.x; ear.y = p.y; ear.wall = this.blocked ||= (x, y) => !hasLOS(this.G.level, this.G.p.x, this.G.p.y, x, y); this.G = G;
    if (L !== this.level) this.arrive(G, L);
    const t = this.threat(G);
    mood({ place: L.town ? 'town' : 'mine', slum: L.slum, floor: nth(L.floor) ? FIRST : L.like, tier: G.run.tier, psi: L.psi, office: L.clock < 0 ? 0 : late(L) ? 2 : 1, danger: p.dead ? 0 : t.danger, boss: p.dead ? 0 : t.boss, calm: still || p.dead }, dt);
    setMuffle(p.dead ? 0.8 : low * 0.42);
    if (still) return;
    if (low > 0) { if ((this.beat -= dt) <= 0) { this.beat = lerp(1.05, 0.52, low); this.pulse = 1; sfx('heart', low, 0.35 + low * 0.65); } } else this.beat = 0;
    this.steps(G); this.monsters(G, dt, t); this.traps(G);
    if ((this.near -= dt) <= 0) { this.near = 0.1; this.nearby(G); }
    if ((this.distant -= dt) <= 0) { this.distant = rnd(2.4, 7) * (1 + t.danger); const a = rnd(0, 6.28), d = rnd(4, 10); sfx(pick(late(L) ? AFTER : (L.slum && UNDER[L.like]) || DISTANT[L.like] || DISTANT[1]), undefined, rnd(0.5, 1), { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d }); }
    if (this.tolls > 0 && (this.toll -= dt) <= 0) { this.toll = 2.1; this.tolls--; sfx('far_bell', undefined, 0.5, { x: p.x - 5, y: p.y - 5 }); }
  }
  arrive(G, L) {
    this.level = L; this.distant = 2.5; this.vocal = 1; setRoom(L.town ? 'town' : L.like > 2 && L.zone !== 2 ? 'pit' : 'mine'); this.quiet();
    // At Threat Level Midnight the clock strikes as you go down: all twelve on the first floor, once on the others. The same again when Overtime starts
    this.tolls = !L.town && !L.arena && G.run.tier === MIDNIGHT ? (L.floor === 1 || L.floor === FIRST ? 12 : 1) : 0; this.toll = 1.6;
  }
  quiet() { for (const k of LOOPS) loops(k, 0); }

  /** How much trouble is close, from 0 to 1, and the boss's phase if one is up. */
  threat(G) {
    let sum = 0, boss = 0;
    for (const m of G.level.mons) {
      if (m.life <= 0 || m.state === 'sleep') continue; if (m.rival !== undefined) { sum += m.hidden ? 0.3 : 1; continue; } const d = Math.hypot(m.x - G.p.x, m.y - G.p.y); if (m.def.boss && d < 24) boss = 1 + (m.phase || 0);
      if (d < REACH) sum += (m.state === 'search' ? 0.35 : 1) * (m.def.boss || m.def.unique ? 1.4 : m.elite === 2 ? 0.55 : m.elite ? 0.32 : 0.07 + m.def.size * 0.06) * clamp(1.3 - d / REACH, 0, 1);
    }
    return { danger: 1 - Math.exp(-1.35 * (sum + (G.p.hurt > 0 && sum ? 0.2 : 0))), boss };
  }

  /** Footsteps, by how far each body has really moved. */
  walked(o, stride) {
    const f = this.feet.get(o); if (!f) { this.feet.set(o, { x: o.x, y: o.y, d: 0 }); return false; }
    const d = Math.hypot(o.x - f.x, o.y - f.y); f.x = o.x; f.y = o.y; if (d > 1.5) return false; f.d += d; if (f.d < stride) return false; f.d -= stride; return true;
  }
  steps(G) {
    const L = G.level, wet = (o) => wetAt(L, o.x, o.y), on = (o) => { const k = L.kind[(o.y | 0) * L.w + (o.x | 0)]; return `step_${(k === GRATE && L.zone === 4 && 'grate') || FLOOR[k] || 'rock'}`; };
    const tread = (p, cls, k) => { if (p.dead || p.dash || !this.walked(p, 0.95)) return; const v = cls === 'marine' ? 0.75 : cls === 'psion' ? 0.4 : cls === 'miner' ? 0.65 : 0.55; if (!wet(p)) sfx(on(p), v, k, p); if (cls === 'marine') sfx('servo', v, k, p); };
    tread(G.p, G.hero.cls, 1); for (const a of G.allies) tread(a.p, a.hero.cls, 0.7);
  }
  /** Whatever comes and goes gives a warning first: spikes click, cables spit, vents rattle. */
  traps(G) {
    for (const o of G.level.traps) {
      if (o.off || !HAZARDS[o.kind].beat || Math.hypot(o.x - G.p.x, o.y - G.p.y) > 9) continue; const s = pulse(o, G.time), now = s.out ? 2 : s.warn ? 1 : 0, was = this.was.get(o); this.was.set(o, now);
      if (was !== undefined && now > was) sfx(now === 2 ? o.kind : `${o.kind}_warn`, undefined, 0.7, o);
    }
  }
  /** They notice you, mutter, bite and stomp. */
  monsters(G, dt, { danger }) {
    const { p } = G, about = [];
    for (const m of G.level.mons) {
      if (m.life <= 0 || m.rival !== undefined) continue; const was = this.was.get(m), d = Math.hypot(m.x - p.x, m.y - p.y); this.was.set(m, m.state);
      if (m.state === 'sleep' || d > REACH) continue; about.push(m);
      if (m.state === 'search') { if (was === 'sleep') sfx(`voice_${kin(m)}`, undefined, 0.8, m); continue; } // it heard something
      if (was === 'sleep' || was === 'search') sfx(m.elite === 2 || m.def.unique ? 'alert_elite' : `alert_${kin(m)}`, undefined, 0.9, m);
      if (was === 'wind' && m.state !== 'wind' && d < 9 && !m.def.ranged && !HEAVY[m.def.look]) sfx(`bite_${kin(m) === 'bug' ? 'bug' : 'flesh'}`, undefined, 0.8, m);
      const w = HEAVY[m.def.look]; if (w && this.walked(m, 0.95 * Math.max(1, m.def.size * 0.7))) sfx('stomp', w, 1, m);
    }
    if (about.length && (this.vocal -= dt) <= 0) { this.vocal = rnd(0.5, 1.7) / (0.6 + danger); const m = pick(about); if (!m.def.spawns) sfx(`voice_${kin(m)}`, undefined, 0.8, m); }
  }
  /** Loops for things that keep making a noise. Only the nearest of each kind is heard. */
  nearby(G) {
    const { level: L, p } = G, best = {}, add = (k, o, reach, loud) => { const d = Math.hypot(o.x - p.x, o.y - p.y); if (d < reach && d < (best[k]?.d ?? Infinity)) best[k] = { o, d, k: loud * (1 - d / reach) ** 1.4 }; };
    for (const o of L.objs) if (o.type === 'firedrum') add('fire', o, 6, 0.16); else if (o.type === 'conduit' || o.type === 'main') add('machine', o, 5, 0.09); else if (o.type === 'furnace') add('fire', o, 8, 0.42); else if (o.type === 'boiler' || o.type === 'turbine') add('machine', o, 7, o.type === 'boiler' ? 0.14 : 0.24); else if (o.type === 'portal') add('portal', o, 9, 0.2); else if (o.type === 'lift' && !L.town) add('machine', o, 6, 0.1);
    for (const o of L.traps) if (o.off || o.hush) continue; else if (HAZARDS[o.kind].hours) { if (working(L)) add('machine', o, 8, 0.32); } else if (!HAZARDS[o.kind].beat) add(o.kind === 'fire' ? 'fire' : 'gas', o, 9, o.kind === 'fire' ? 0.45 : 0.1);
    for (const a of L.areas) if (a.dps || a.harm) add(a.el === 'heat' ? 'fire' : 'gas', a, 12, a.el === 'heat' ? 0.55 : 0.2);
    for (const m of L.mons) if (m.life > 0) { if (m.def.boss) { add('boss', m, 15, 0.6); if (m.def.drills && m.state !== 'sleep') add('machine', m, 16, 0.5); } else if (m.def.spawns) { if (!m.def.machine) add('sac', m, 7, 0.5); } else if (m.def.machine && m.rival === undefined && m.state !== 'sleep') add('machine', m, 9, 0.2); }
    if (L.zone === 1) for (let y = (p.y | 0) - 5; y <= (p.y | 0) + 5; y++) for (let x = (p.x | 0) - 5; x <= (p.x | 0) + 5; x++) if (x > 0 && y > 0 && x < L.w && y < L.h && wetAt(L, x, y)) add('water', { x: x + 0.5, y: y + 0.5 }, 6, 0.24);
    if (L.psi >= 0) best.boil = { o: p, d: 0, k: L.steam > 0 ? 0.5 : L.whistle > 0 ? 0.3 : 0.02 + (L.psi / 100) ** 2 * 0.2 }; // in every pipe of the floor, louder as it fills
    for (const k of LOOPS) { const b = best[k]; loops(k, b ? b.k : 0, b ? heard(b.o).pan : 0); }
  }
}
