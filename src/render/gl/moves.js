// Ultra only: small camera moves for big moments. The finished picture is enlarged a little and slides towards what matters, inside the view you had already: nothing comes into
// sight that was not there, nothing is drawn twice, and aiming follows along (see toWorld in ../renderer.js).
import { isoX, isoY } from '../iso.js';

/** push: how much closer. lean: how much of the way towards it, as far as the closer view leaves room for. stay: seconds before it goes back. pace: how quickly it moves, more being quicker. reach: how near you have to be, in tiles. */
export const MOVES = {
  down: { push: 1.075, lean: 0.4, stay: 1.7, pace: 3.6, reach: 14 }, // the last boss of a floor falls
  wake: { push: 1.045, lean: 0.35, stay: 0.8, pace: 5, reach: 13 }, // a boss has seen you
  end: { push: 1.09, lean: 0, stay: Infinity, pace: 0.7, reach: Infinity }, // you are down, and nobody is coming
  here: 1.05, back: 2.4, // a new floor starts this close, and how quickly every move goes back
};
const living = (m) => m.life > 0;

export class Moves {
  constructor() { this.reset(null); }
  reset(L) { this.level = L; this.boss = new Map(); this.now = null; this.t = 0; this.push = 1; this.x = this.y = 0; this.v = [0, 0, 0]; }
  get still() { return this.push === 1 && !this.x && !this.y; }
  start(kind, at = null) { this.now = { ...MOVES[kind], kind, at }; this.t = 0; }
  /** What has just happened, told from the monsters alone, so it works the same for someone who joined. */
  watch(G) {
    const { level: L, p } = G, near = (m, k) => Math.hypot(m.x - p.x, m.y - p.y) < MOVES[k].reach; let fell = null;
    for (const m of L.mons) if (m.def.boss && living(m)) { const up = m.state !== 'sleep' && !m.hidden, was = this.boss.get(m); this.boss.set(m, up); if (was === false && up && near(m, 'wake') && !this.now) this.start('wake', m); }
    for (const m of this.boss.keys()) if (!living(m)) { this.boss.delete(m); fell = m; } if (fell && !this.boss.size && near(fell, 'down')) this.start('down', fell);
    const alone = p.dead && !G.party; if (alone && this.now?.kind !== 'end') this.start('end'); else if (!alone && this.now?.kind === 'end') this.now = null;
  }
  /** One frame. w and h: half the view, in the units of the ground. on: whether the player wants any of this. */
  step(G, dt, w, h, on = true) {
    if (G.level !== this.level) { this.reset(G.level); if (on) this.push = MOVES.here; } if (!on) { if (!this.still || this.now) this.reset(G.level); return; }
    this.watch(G); const n = this.now, p = G.p; this.t += dt; if (n && this.t > n.stay) this.now = null; const go = this.now, to = [go ? go.push : 1, 0, 0], k = go ? go.pace : MOVES.back; if (!go && this.still) return;
    if (go?.at) { to[1] = (isoX(go.at.x, go.at.y) - isoX(p.x, p.y)) * go.lean; to[2] = (isoY(go.at.x, go.at.y) - isoY(p.x, p.y)) * go.lean; }
    // Each part is drawn to its place by a spring that never swings past it, so one move can take over from another at any moment
    const at = [this.push, this.x, this.y], v = this.v; for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) { const s = Math.min(left, 1 / 120); for (let i = 0; i < 3; i++) { v[i] += (k * k * (to[i] - at[i]) - 2 * k * v[i]) * s; at[i] += v[i] * s; } }
    this.push = Math.max(1, at[0]); const room = 1 - 1 / this.push; this.x = Math.max(-w * room, Math.min(w * room, at[1])); this.y = Math.max(-h * room, Math.min(h * room, at[2]));
    if (!go && this.push < 1.0004 && Math.abs(v[0]) < 0.004) { this.push = 1; this.x = this.y = 0; v.fill(0); }
  }
}
