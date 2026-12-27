// Ultra only: people and monsters. A thin edge of light, cloth that folds, metal that has been used, and what the place has left on them: water, dust and soot.
// Looks only. Each player's game works all of this out for itself from what it can see anyway, and none of it changes who sees whom.
import { MODEL_VS, MODEL_FS } from './shaders.js';

const { min, max, abs, hypot: hyp, exp } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** most: figures at once. The table has a column for each, and column 0 is everything that is not a figure. */
const MOST = 255, ROWS = 4;
/** Towards the camera, and the way light has to come from to catch the far edge of somebody: from behind and above. */
const VIEW = [0.61237, 0.61237, 0.5], BACK = [-0.45, -0.45, 0.77];

/** What hangs in the air of each kind of place and settles on whoever walks there. cap: how much of it at most, time: seconds until then. */
export const DUST = {
  town: { cap: 0, time: 200, c: [0.1, 0.09, 0.08] }, slum: { cap: 0.3, time: 160, c: [0.085, 0.07, 0.055] }, 1: { cap: 0.24, time: 160, c: [0.1, 0.085, 0.062] },
  2: { cap: 0.16, time: 200, c: [0.42, 0.4, 0.36] }, 3: { cap: 1, time: 110, c: [0.032, 0.03, 0.03] }, 4: { cap: 0.72, time: 130, c: [0.3, 0.27, 0.245] },
};
export const dustOf = (L) => DUST[L.town || L.arena ? 'town' : L.slum ? 'slum' : L.zone] || DUST[1];
/** How long, in seconds, water, soot and a glow take to go. */
export const GONE = { wet: 38, soot: 75, hot: 1.6 };
/** Some are never dry, and some never clean. */
const ALWAYS = { drowned: { wet: 0.9 }, nipper: { wet: 0.75 }, gulper: { wet: 0.85 }, shellback: { wet: 0.7 }, clutch: { wet: 0.8 }, angler: { wet: 0.85 }, jelly: { wet: 0.9 }, officer: { wet: 0.7 }, leak: { wet: 0.8 }, stoker: { soot: 0.6 }, boilerhand: { soot: 0.35 }, clinker: { soot: 0.5 }, shotfirer: { soot: 0.45 }, lagger: { dust: 0.6 } };

/** What somebody carries about with them from the places they have been. line: how far up the water came. wet: how wet they still are. dc: the colour of the dust on them. */
export const fresh = () => ({ line: 0, wet: 0, dust: 0, dc: [0.1, 0.09, 0.08], soot: 0, hot: 0 });
/** dt seconds in a place. depth: how deep in water, 0 to 1, and tall: how high that comes on them. air: one of DUST. heat: how hard fire has just caught them, 0 to 1. */
export function wear(w, dt, { depth = 0, tall = 0.34, air = DUST.town, heat = 0, moving = false } = {}) {
  if (depth > 0.03) { w.line = max(w.wet > 0.05 ? w.line : 0, tall * depth); w.wet = min(1, w.wet + dt * 6 * depth); w.dust *= exp(-dt * 0.7 * depth); w.soot *= exp(-dt * 0.35 * depth); } else w.wet = max(0, w.wet - dt / GONE.wet);
  if (w.dust < air.cap) { const d = min(air.cap - w.dust, (air.cap * dt * (moving ? 1.25 : 0.7)) / air.time), k = d / max(w.dust + d, 1e-4); w.dust += d; for (let i = 0; i < 3; i++) w.dc[i] += (air.c[i] - w.dc[i]) * k; } else w.dust = max(air.cap, w.dust - dt / 220);
  if (heat > 0) { w.soot = min(1, w.soot + heat); w.hot = min(1, w.hot + heat * 1.6); w.wet = max(0, w.wet - heat * 0.8); } else { w.soot = max(0, w.soot - dt / GONE.soot); w.hot = max(0, w.hot - dt / GONE.hot); }
  return w;
}

/**
 * The light that catches the far edge of somebody at (x, y): its colour (c), where it comes from (d), and how bright it is there altogether (k). Lamps behind them count for most.
 * least: what they would get anywhere. Monsters get none, so one that stands in the dark is no easier to see than on any other setting.
 */
export function edgeAt(x, y, z, lights, least, sky, out = { c: [0, 0, 0], d: [0, 0, 1], k: 0 }) {
  let r = 0, g = 0, b = 0, dx = 0, dy = 0, dz = 0, all = 0;
  for (const l of lights) {
    const X = l.x - x, Y = l.y - y, Z = l.z - z, q = X * X + Y * Y + Z * Z, R = l.r * l.r; if (q >= R) continue;
    const u = 1 - (q / R) ** 2, at = (u * u) / (q * 0.9 + 0.35), n = 1 / Math.sqrt(q + 1e-6), far = -(X * VIEW[0] + Y * VIEW[1]) * n, s = at * (0.22 + 0.78 * clamp(far * 1.3 + 0.3, 0, 1)), top = max(l.c[0], l.c[1], l.c[2]), m = top * s;
    r += l.c[0] * s; g += l.c[1] * s; b += l.c[2] * s; dx += X * n * m; dy += Y * n * m; dz += Z * n * m; all += at * top;
  }
  const m = max(r, g, b), k = m > 0 ? 1.15 / (m + 1.5) : 0, N = hyp(dx, dy, dz) || 1, t = (m / (m + 1.2)) * 0.6; // it never outshines the lamp it comes from, however near that is
  out.c[0] = r * k + sky[0] * least; out.c[1] = g * k + sky[1] * least; out.c[2] = b * k + sky[2] * least; out.k = all / (all + 2.5);
  const a = (dx / N) * t + BACK[0], c = (dy / N) * t + BACK[1], e = (dz / N) * t + BACK[2], n = hyp(a, c, e) || 1; out.d[0] = a / n; out.d[1] = c / n; out.d[2] = e / n; return out;
}

/** least: the edge they have even where no lamp reaches. edge: how strong it is altogether. tall: how high a wade comes up on them. clear: the glow round a lamp does not hide them. dust: how much of it shows on them, so that you can still tell who is who. */
const KINDS = { player: { least: 0.5, edge: 1, tall: 0.42, dust: 0.62 }, folk: { least: 0.8, edge: 1.15, tall: 0.3, clear: true, dust: 0.6 }, pet: { least: 0.3, edge: 0.75, tall: 0.24, dust: 0.7 }, foe: { least: 0, edge: 0.8, tall: 0.36, dust: 0.4 }, body: { least: 0, edge: 0, tall: 0.2, dust: 0.8 } };

export class Figures {
  constructor(x) { this.x = x; this.model = x.program(MODEL_VS, MODEL_FS, '#define FIGURES'); this.list = [this.model]; this.worn = new WeakMap(); this.data = new Float32Array((MOST + 1) * ROWS * 4); this.who = []; this.fires = []; this.next = []; this.tex = null; this.edge = { c: [0, 0, 0], d: [0, 0, 1], k: 0 }; }
  get ready() { const { gl, par } = this.x; return (this.built ||= this.list.every((p) => p.u || !par || gl.getProgramParameter(p.p, par.COMPLETION_STATUS_KHR))); }
  free() { const { gl } = this.x; for (const p of this.list) gl.deleteProgram(p.p); if (this.tex) gl.deleteTexture(this.tex); this.tex = null; }

  /** Fire that catches whoever stands near it. k: how hard, 0 to 1. */
  burn(x, y, r, k) { if (k > 0 && this.next.length < 40) this.next.push([x, y, r, k]); }
  begin(L, dt, fx) { this.who.length = 0; [this.fires, this.next] = [this.next, this.fires]; this.next.length = 0; this.fx = fx; this.air = dustOf(L); this.dt = dt; }
  /** Somebody is about to be drawn. Returns their column in the table. o: them, kind: one of KINDS, depth: how deep they stand in water, size: how big they are. */
  add(o, kind, depth = 0, moving = false, size = 1) {
    if (this.who.length >= MOST) return 0; const K = KINDS[kind], { dt, air } = this; let w = this.worn.get(o), heat = 0;
    if (!w) { this.worn.set(o, w = fresh()); w.id = abs((o.id || 0) * 0.618 + (o.x || 0) * 0.37) % 1; w.always = ALWAYS[o.def?.look] || {}; if (o.def) { w.dust = air.cap * (0.45 + 0.5 * w.id); w.dc = [...air.c]; } } // a monster has been down here for a while
    for (const [x, y, r, k] of this.fires) { const d = hyp(o.x - x, o.y - y); if (d < r) heat += k * (1 - (d / r) ** 2); }
    if (dt > 0) { wear(w, dt, { depth, tall: K.tall * size, air, heat, moving }); if (w.wet > 0.72 && depth < 0.2) this.fx.every(w, 26 * (w.wet - 0.66), dt, () => { const a = Math.random() * 6.283, d = 0.13 * size; this.fx.part({ x: o.x + Math.cos(a) * d, y: o.y + Math.sin(a) * d, z: w.line * (0.35 + 0.65 * Math.random()), vx: 0, vy: 0, vz: -0.1, g: 5, r0: 0.0085, life: 0.34, c: [0.34, 0.46, 0.46], a: 0.85, streak: 0.03 }); }); } // it drips for the first few seconds
    this.who.push([o, K, w, size]); return this.who.length;
  }
  /** Everybody is in and every lamp is known: fills in the table. sky: the colour of the light that is everywhere. */
  finish(lights, sky) {
    const D = this.data, W = MOST + 1, { gl } = this.x, n = this.who.length, s = max(sky[0], sky[1], sky[2], 0.01), cool = [0.1 + 0.4 * (sky[0] / s), 0.16 + 0.42 * (sky[1] / s), 0.22 + 0.46 * (sky[2] / s)], put = (r, c, x, y, z, q) => { const j = (r * W + c) * 4; D[j] = x; D[j + 1] = y; D[j + 2] = z; D[j + 3] = q; };
    for (let i = 0; i < n; i++) {
      const [o, K, w, size] = this.who[i], c = i + 1, E = edgeAt(o.x, o.y, 0.6 * size, lights, K.least, cool, this.edge), e = K.edge * (o.elite || o.def?.unique ? 0.5 : 1), a = w.always; // the colour round an elite has to stay plain to see
      put(0, c, E.c[0] * e, E.c[1] * e, E.c[2] * e, max(w.soot, a.soot || 0)); put(1, c, E.d[0], E.d[1], E.d[2], E.k); put(2, c, w.wet > 0.01 ? w.line : -1, w.wet, max(w.dust, a.dust || 0) * K.dust, (1 + w.id) * (K.clear ? -1 : 1)); put(3, c, w.dc[0], w.dc[1], w.dc[2], w.hot * 0.99 + 2 * Math.round((a.wet || 0) * 20));
    }
    gl.activeTexture(gl.TEXTURE0); if (!this.tex) { this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, W, ROWS); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); } else gl.bindTexture(gl.TEXTURE_2D, this.tex);
    for (let r = 0; n && r < ROWS; r++) gl.texSubImage2D(gl.TEXTURE_2D, 0, 1, r, n, 1, gl.RGBA, gl.FLOAT, D, (r * W + 1) * 4); return { uWho: { tex: this.tex, target: gl.TEXTURE_2D } };
  }
}
