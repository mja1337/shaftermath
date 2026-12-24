// Turns a level's tiles into 3D geometry: sculpted rock, panelled walls, buildings, rails and debris.
// Pure number crunching with no page access, so it runs in a background worker.
import { noise3, TEX } from './sculpt.js';

const { min, max, abs, floor, hypot } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const hash = (x, y, s) => { let h = Math.imul(x * 374761 + y * 668265 + s * 1274126 + 911, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const CH = 10; // chunk size in tiles

/** Growable vertex store: position, normal, colour, extra. 24 bytes each. */
class Mesh {
  constructor() { this.cap = 4096; this.n = 0; this.buf = new ArrayBuffer(this.cap * 24); this.view(); this.idx = []; this.chunks = []; }
  view() { this.f = new Float32Array(this.buf); this.i8 = new Int8Array(this.buf); this.u8 = new Uint8Array(this.buf); }
  v(x, y, z, nx, ny, nz, c0, c1, c2, c3, e0, e1, e2, e3) {
    if (this.n === this.cap) { this.cap *= 2; const b = new ArrayBuffer(this.cap * 24); new Uint8Array(b).set(this.u8); this.buf = b; this.view(); }
    const i = this.n++, f = i * 6, b = i * 24; this.f[f] = x; this.f[f + 1] = y; this.f[f + 2] = z; this.i8[b + 12] = nx * 127; this.i8[b + 13] = ny * 127; this.i8[b + 14] = nz * 127;
    const u = this.u8; u[b + 16] = clamp(c0, 0, 1) * 255; u[b + 17] = clamp(c1, 0, 1) * 255; u[b + 18] = clamp(c2, 0, 1) * 255; u[b + 19] = clamp(c3, 0, 1) * 255; u[b + 20] = clamp(e0, 0, 1) * 255; u[b + 21] = e1; u[b + 22] = clamp(e2, 0, 1) * 255; u[b + 23] = clamp(e3, 0, 1) * 255;
    return i;
  }
  open(x, y) { this.at = { first: this.idx.length, x, y }; }
  close() { const n = this.idx.length - this.at.first; if (n) this.chunks.push({ first: this.at.first, count: n, x: this.at.x, y: this.at.y }); }
  done() { return { data: this.u8.slice(0, this.n * 24), index: new Uint32Array(this.idx), chunks: this.chunks }; }

  /** Box with chamfered edges, so every edge catches light. c is 0..1 with .5 as neutral. */
  box(x0, y0, z0, x1, y1, z1, layer, c, o = {}) {
    const b = min(o.b ?? 0.018, (x1 - x0) / 2.1, (y1 - y0) / 2.1, (z1 - z0) / 2.1), g = o.glow || 0, mt = o.metal || 0, vis = o.vis ?? 1, k = this.idx, aoAt = (z) => (o.ao ?? 1) * mix(0.55, 1, smooth(0, 0.35, z));
    const X = [x0, x1], Y = [y0, y1], Z = [z0, z1], id = {};
    const vert = (a, i, j, l) => { const s = [i ? 1 : -1, j ? 1 : -1, l ? 1 : -1], p = [X[i], Y[j], Z[l]], n = [0, 0, 0]; for (let q = 0; q < 3; q++) if (q === a) n[q] = s[q]; else p[q] -= s[q] * b; return this.v(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], g, aoAt(p[2]), layer, vis, mt); };
    for (let a = 0; a < 3; a++) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let l = 0; l < 2; l++) id[`${a}${i}${j}${l}`] = vert(a, i, j, l);
    const V = (a, i, j, l) => id[`${a}${i}${j}${l}`];
    for (let s = 0; s < 2; s++) { if (s === 0 && z0 <= 0.01) { /* bottom unseen */ } k.push(V(0, s, 0, 0), V(0, s, 1, 0), V(0, s, 1, 1), V(0, s, 0, 0), V(0, s, 1, 1), V(0, s, 0, 1), V(1, 0, s, 0), V(1, 1, s, 0), V(1, 1, s, 1), V(1, 0, s, 0), V(1, 1, s, 1), V(1, 0, s, 1)); if (s || z0 > 0.01) k.push(V(2, 0, 0, s), V(2, 1, 0, s), V(2, 1, 1, s), V(2, 0, 0, s), V(2, 1, 1, s), V(2, 0, 1, s)); }
    if (b > 0.004) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      k.push(V(0, i, j, 0), V(0, i, j, 1), V(1, i, j, 1), V(0, i, j, 0), V(1, i, j, 1), V(1, i, j, 0)); k.push(V(0, i, 0, j), V(0, i, 1, j), V(2, i, 1, j), V(0, i, 0, j), V(2, i, 1, j), V(2, i, 0, j)); k.push(V(1, 0, i, j), V(1, 1, i, j), V(2, 1, i, j), V(1, 0, i, j), V(2, 1, i, j), V(2, 0, i, j));
      k.push(V(0, i, j, 0), V(1, i, j, 0), V(2, i, j, 0), V(0, i, j, 1), V(1, i, j, 1), V(2, i, j, 1));
    }
  }
  /** Round pipe. */
  pipe(a, b, r, layer, c, o = {}) {
    const n = o.n || 10, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d) || 1, w = d.map((v) => v / l), h = abs(w[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], u = [w[1] * h[2] - w[2] * h[1], w[2] * h[0] - w[0] * h[2], w[0] * h[1] - w[1] * h[0]], ul = hypot(...u), U = u.map((v) => v / ul), V = [w[1] * U[2] - w[2] * U[1], w[2] * U[0] - w[0] * U[2], w[0] * U[1] - w[1] * U[0]], s0 = this.n, r2 = o.r2 ?? r, g = o.glow || 0, mt = o.metal ?? 0.8, vis = o.vis ?? 1;
    for (let i = 0; i <= n; i++) { const t = (i / n) * 6.28319, cs = Math.cos(t), sn = Math.sin(t), nn = [0, 1, 2].map((q) => U[q] * cs + V[q] * sn); for (const [p, q] of [[a, r], [b, r2]]) this.v(p[0] + nn[0] * q, p[1] + nn[1] * q, p[2] + nn[2] * q, nn[0], nn[1], nn[2], c[0], c[1], c[2], g, o.ao ?? 0.95, layer, vis, mt); }
    for (let i = 0; i < n; i++) { const q = s0 + i * 2; this.idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
    for (const [p, q, sg] of [[a, r, -1], [b, r2, 1]]) { const m = this.v(p[0], p[1], p[2], w[0] * sg, w[1] * sg, w[2] * sg, c[0], c[1], c[2], g, 0.9, layer, vis, mt), e = this.n; for (let i = 0; i <= n; i++) { const t = (i / n) * 6.28319, cs = Math.cos(t) * q, sn = Math.sin(t) * q; this.v(p[0] + U[0] * cs + V[0] * sn, p[1] + U[1] * cs + V[1] * sn, p[2] + U[2] * cs + V[2] * sn, w[0] * sg, w[1] * sg, w[2] * sg, c[0], c[1], c[2], g, 0.9, layer, vis, mt); } for (let i = 0; i < n; i++) this.idx.push(m, e + i, e + i + 1); }
  }
}

/** Wall looks that are built rather than dug: 1 panels, 3 glazed tile, 4 brick, and in Head Office 5 plaster, 6 panelling. */
const built = (l) => l === 1 || l > 2;

/** zone: 1 is the waterworks and 2 Head Office, where each kind of floor stands for something else. */
export function buildLevel({ w, h, tiles, kind, wall, look, rail, town, zone, seed, objs }) {
  const deep = zone === 1, office = zone === 2, busy = new Set(objs.map((o) => `${floor(o[0])},${floor(o[1])}`));
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? tiles[y * w + x] : 0), K = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? kind[y * w + x] : 0), L = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? look[y * w + x] : 0), W = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? wall[y * w + x] : 0);
  const floorM = new Mesh(), wallM = new Mesh(), extras = [], lights = [];
  // Which solid tiles are bare rock or hive, how high they stand, and how fleshy they are
  const P = 4, gw = w + P * 2, gh = h + P * 2, H = new Float32Array(gw * gh), F = new Float32Array(gw * gh), solid = new Uint8Array(gw * gh), near = new Uint8Array(gw * gh), g = (x, y) => (y + P) * gw + x + P;
  for (let y = -P; y < h + P; y++) for (let x = -P; x < w + P; x++) {
    const i = g(x, y); if (at(x, y)) continue;
    let n = 5; for (let k = 1; k <= 4 && n === 5; k++) if (at(x - k, y - k) || at(x - k, y - k + 1) || at(x - k + 1, y - k)) n = k;
    H[i] = [0.3, 0.55, 1.05, 1.6, 2.05][n - 1] * (n > 2 ? 0.85 + 0.35 * hash(x, y, 3) : 1); if (town) H[i] *= n > 2 ? 1.15 : 0.9;
    solid[i] = built(L(x, y)) || (town && K(x, y) >= 10) ? 2 : 1;
    let hv = 0, cnt = 0; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { if (at(x + a, y + b)) { near[i] = max(near[i], 3 - max(abs(a), abs(b))); cnt++; if (K(x + a, y + b) === (deep ? 9 : 3)) hv++; } } F[i] = cnt ? hv / cnt : 0;
  }
  const bil = (A, x, y) => { x -= 0.5; y -= 0.5; const X = clamp(floor(x), -P, w + P - 2), Y = clamp(floor(y), -P, h + P - 2), u = clamp(x - X, 0, 1), v = clamp(y - Y, 0, 1), i = g(X, Y); return mix(mix(A[i], A[i + 1], u), mix(A[i + gw], A[i + gw + 1], u), v); };
  /** Distance to the edge of the open floor: positive inside the rock. */
  const edge = (x, y) => {
    const X = floor(x), Y = floor(y), inside = at(X, Y) ? 1 : 0; let d = 1.5;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if ((a || b) && Boolean(at(X + a, Y + b)) !== Boolean(inside)) { const dx = max(X + a - x, 0, x - X - a - 1), dy = max(Y + b - y, 0, y - Y - b - 1); d = min(d, hypot(dx, dy)); } }
    return inside ? -d : d;
  };
  /** Whether the wall nearest to a spot on the floor is a built one, which keeps the rock behind it from bulging through. */
  const clad = (x, y) => { const X = floor(x), Y = floor(y), a = x - X < 0.5 ? -1 : 1, b = y - Y < 0.5 ? -1 : 1, s = (p, q) => solid[g(clamp(X + p, -P, w + P - 1), clamp(Y + q, -P, h + P - 1))]; return s(a, 0) === 2 || s(0, b) === 2 || (!s(a, 0) && !s(0, b) && s(a, b) === 2); };
  const bodyAt = (x, y, z, e, top, fl) => {
    const n1 = noise3(x * 0.9 + seed, y * 0.9, z * 0.7), n2 = noise3(x * 2.3, y * 2.3 + seed, z * 2.1 + 5), n3 = noise3(x * 5.1, y * 5.1, z * 4.7);
    const lay = abs(((z * 2.3 + n1 * 0.8 + 40) % 1) - 0.5) * 2, t = clamp(z / max(top, 0.3), 0, 1.2);
    const rock = n1 * 0.16 + n2 * 0.13 + n3 * 0.05 + lay * 0.07 + t * t * 0.16 - Math.exp(-z * 6) * 0.1;
    const rib = Math.sin((x - y) * 7 + n1 * 5) * Math.sin(z * 5 + n2 * 3), hive = n1 * 0.12 - abs(n2) * 0.2 + rib * 0.06 + t * 0.05 - Math.exp(-z * 4) * 0.18 + 0.05;
    const side = -e - 0.03 + mix(rock, hive, fl), cap = z - top + (n1 * 0.22 + n2 * 0.12) * min(1, top * 0.8) + n3 * 0.03, k = 0.16, q = max(k - abs(side - cap), 0) / k;
    return max(side, cap) + q * q * k * 0.25;
  };

  // ---------- rock and hive ----------
  const C = 1 / 7, NZ = 19, N = CH * 7 + 3, fld = new Float32Array(N * N * NZ), ids = new Int32Array(N * N * NZ), cor = [0, 1, N, N + 1, N * N, N * N + 1, N * N + N, N * N + N + 1], ED = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
  const buildRock = (cx, cy) => {
    let any = false; for (let y = cy - 1; y <= cy + CH && !any; y++) for (let x = cx - 1; x <= cx + CH; x++) if (near[g(clamp(x, -P, w + P - 1), clamp(y, -P, h + P - 1))]) { any = true; break; }
    if (!any) return; fld.fill(1); ids.fill(-1);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = cx + (i - 1) * C, y = cy + (j - 1) * C, X = clamp(floor(x), -P, w + P - 1), Y = clamp(floor(y), -P, h + P - 1), q = g(X, Y); if (!at(X, Y) && !near[q]) { for (let k = 0; k < NZ; k++) fld[(k * N + j) * N + i] = k >= NZ - 2 ? 0.3 : (k - 1) * C - min(2, bil(H, x, y)); continue; }
      const e = edge(x, y); if (e < -0.45) continue;
      const top = bil(H, x, y) * (e > 0 ? 1 : 1) + (e < 0.5 && solid[q] === 1 ? 0 : 0), t2 = min(1.98, max(top, solid[q] ? H[q] * 0.7 : 0.2)), fl = bil(F, x, y), sunk = solid[q] === 2 || (office && at(X, Y) && clad(x, y)) ? 0.55 : 0; // rock sits behind panelled walls
      for (let k = 0; k < NZ; k++) { const z = (k - 1) * C; let v; if (z > t2 + 0.5) v = 0.5; else if (e > 0.75 && z < t2 - 0.6) v = -0.5; else v = bodyAt(x, y, z, e - sunk, t2, fl); if (k >= NZ - 2) v = 0.3; fld[(k * N + j) * N + i] = v; }
    }
    const v = new Float32Array(8);
    for (let k = 0; k < NZ - 1; k++) for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      const c = (k * N + j) * N + i; let m = 0; for (let q = 0; q < 8; q++) { v[q] = fld[c + cor[q]]; if (v[q] < 0) m |= 1 << q; } if (m === 0 || m === 255) continue;
      let px = 0, py = 0, pz = 0, n = 0; for (let q = 0; q < 24; q += 2) { const a = ED[q], b = ED[q + 1]; if ((v[a] < 0) === (v[b] < 0)) continue; const t = v[a] / (v[a] - v[b]); px += (a & 1) + ((b & 1) - (a & 1)) * t; py += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; pz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
      let nx = v[1] - v[0] + v[3] - v[2] + v[5] - v[4] + v[7] - v[6], ny = v[2] - v[0] + v[3] - v[1] + v[6] - v[4] + v[7] - v[5], nz = v[4] - v[0] + v[5] - v[1] + v[6] - v[2] + v[7] - v[3]; const l = hypot(hypot(nx, ny), nz) || 1; nx /= l; ny /= l; nz /= l;
      const x = cx + (i - 1 + px / n) * C, y = cy + (j - 1 + py / n) * C, z = max(-0.05, (k - 1 + pz / n) * C), gi = clamp(Math.round(i + nx * 2.4), 0, N - 1), gj = clamp(Math.round(j + ny * 2.4), 0, N - 1), gk = clamp(Math.round(k + nz * 2.4), 0, NZ - 1), op = clamp(fld[(gk * N + gj) * N + gi] / 0.3, 0, 1), fl = bil(F, x, y), tn = noise3(x * 0.35 + seed, y * 0.35, 3) * 0.06;
      const c0 = deep ? [0.4 + tn, 0.5, 0.47 - tn] : fl > 0.5 ? [0.5, 0.47, 0.48] : town ? [0.52, 0.47, 0.44] : [0.5 + tn, 0.49, 0.49 - tn];
      ids[c] = wallM.v(x, y, z, nx, ny, nz, c0[0], c0[1], c0[2], 0, mix(0.35, 1, op) * mix(0.7, 1, smooth(0, 0.3, z)), fl > 0.5 && !deep ? TEX.rib : TEX.cliff, 1, 0);
    }
    const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) wallM.idx.push(a, c, b, b, c, d); else wallM.idx.push(a, b, c, c, b, d); }, sz = N * N;
    for (let k = 1; k < NZ - 1; k++) for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const c = (k * N + j) * N + i, s = fld[c] < 0; if (i < N - 2 && s !== fld[c + 1] < 0) quad(ids[c - N - sz], ids[c - sz], ids[c - N], ids[c], !s); if (j < N - 2 && s !== fld[c + N] < 0) quad(ids[c - 1 - sz], ids[c - 1], ids[c - sz], ids[c], !s); if (s !== fld[c + sz] < 0) quad(ids[c - 1 - N], ids[c - N], ids[c - 1], ids[c], !s); }
  };

  // ---------- panelled walls ----------
  const DARK = [0.34, 0.35, 0.37], STEEL = [0.46, 0.48, 0.5], AMB = [0.78, 0.56, 0.2];
  const panelWall = (x, y) => {
    const low = W(x, y) === 2, z = low ? 0.34 : 1.5, r = hash(x, y, seed), c = [0.5, 0.5, 0.5];
    wallM.box(x + 0.02, y + 0.02, 0, x + 0.98, y + 0.98, z, low ? TEX.steel : TEX.panel, low ? [0.37, 0.39, 0.41] : c, { b: 0.03 });
    if (low) { wallM.box(x - 0.01, y - 0.01, z - 0.05, x + 1.01, y + 1.01, z + 0.03, TEX.steel, DARK, { metal: 0.8, b: 0.02 }); return; }
    wallM.box(x - 0.01, y - 0.01, z - 0.02, x + 1.01, y + 1.01, z + 0.1, TEX.steel, DARK, { metal: 0.8, b: 0.03 });
    // Trim on the two faces you can see: d = 0 faces +x, d = 1 faces +y
    for (const d of [0, 1]) {
      if (!(d ? at(x, y + 1) : at(x + 1, y))) continue;
      const B = (a0, a1, z0, z1, dep, layer, col, o) => (d ? wallM.box(x + a0, y + 0.94, z0, x + a1, y + 1 + dep, z1, layer, col, o) : wallM.box(x + 0.94, y + a0, z0, x + 1 + dep, y + a1, z1, layer, col, o)), Q = (a, z0, dep) => (d ? [x + a, y + 1 + dep, z0] : [x + 1 + dep, y + a, z0]);
      B(-0.01, 1.01, 0, 0.16, 0.05, TEX.steel, DARK, { metal: 0.6 }); B(-0.01, 1.01, z - 0.2, z - 0.1, 0.04, TEX.steel, DARK, { metal: 0.8 });
      const q = hash(x + d * 31, y, seed + 9), odd = (d ? x : y) & 1;
      if (odd) { B(-0.09, 0.09, 0, z + 0.06, 0.09, TEX.steel, [0.4, 0.42, 0.45], { metal: 0.7, b: 0.03 }); B(-0.05, 0.05, 0.5, 0.62, 0.105, TEX.paint, AMB, {}); }
      if (q < 0.2) { B(0.2, 0.85, 1.04, 1.1, 0.045, TEX.steel, DARK, {}); B(0.24, 0.81, 1.055, 1.085, 0.058, TEX.steel, [0.62, 0.86, 1], { glow: 0.85, b: 0.006 }); lights.push({ p: Q(0.52, 1.07, 0.3), c: '#7fd0ff', r: 2.3, i: 1.5 }); }
      else if (q < 0.42) { wallM.pipe(Q(0, 0.94, 0.08), Q(1, 0.94, 0.08), 0.045, TEX.steel, [0.5, 0.44, 0.36]); wallM.pipe(Q(0, 0.82, 0.07), Q(1, 0.82, 0.07), 0.03, TEX.steel, [0.42, 0.46, 0.5]); B(0.44, 0.54, 0.76, 1.02, 0.12, TEX.steel, DARK, { metal: 0.7 }); }
      else if (q < 0.56) { B(0.25, 0.8, 0.42, 0.9, 0.035, TEX.steel, DARK, { metal: 0.7 }); for (let i = 0; i < 5; i++) B(0.3, 0.75, 0.48 + i * 0.08, 0.51 + i * 0.08, 0.055, TEX.steel, [0.24, 0.25, 0.27], { b: 0.008 }); }
      else if (q < 0.68) { B(0.34, 0.68, 0.55, 1.0, 0.08, TEX.paint, [0.52, 0.5, 0.42], { b: 0.02 }); B(0.4, 0.46, 0.88, 0.93, 0.095, TEX.paint, q < 0.62 ? [0.3, 1, 0.5] : [1, 0.35, 0.2], { glow: 0.7, b: 0.004 }); wallM.pipe(Q(0.5, 0.98, 0.04), Q(0.5, z - 0.1, 0.04), 0.022, TEX.steel, DARK); }
    }
  };

  // ---------- walls of the waterworks: glazed tile, brick, and brass that has gone green ----------
  const BRASS = [0.56, 0.44, 0.24], VERD = [0.3, 0.46, 0.4], GREEN = [0.17, 0.32, 0.29];
  const oldWall = (x, y) => {
    const low = W(x, y) === 2, tiled = L(x, y) === 3, z = low ? 0.34 : 1.5, r = hash(x, y, seed), tone = 0.46 + r * 0.07, c = [tone, tone, tone], skin = tiled ? TEX.glaze : TEX.brick, cap = tiled ? TEX.paint : TEX.brick, capC = tiled ? GREEN : [0.4, 0.4, 0.4], S = TEX.steel;
    wallM.box(x + 0.02, y + 0.02, 0, x + 0.98, y + 0.98, z, skin, c, { b: 0.025 }); wallM.box(x - 0.015, y - 0.015, z - 0.05, x + 1.015, y + 1.015, z + (low ? 0.035 : 0.09), cap, capC, { b: 0.022 }); if (low) return;
    for (const d of [0, 1]) {
      if (!(d ? at(x, y + 1) : at(x + 1, y))) continue;
      const B = (a0, a1, z0, z1, dep, layer, col, o) => (d ? wallM.box(x + a0, y + 0.94, z0, x + a1, y + 1 + dep, z1, layer, col, o) : wallM.box(x + 0.94, y + a0, z0, x + 1 + dep, y + a1, z1, layer, col, o)), Q = (a, z0, dep) => (d ? [x + a, y + 1 + dep, z0] : [x + 1 + dep, y + a, z0]);
      B(-0.01, 1.01, 0, 0.11, 0.045, cap, capC, { b: 0.015 }); B(-0.01, 1.01, z - 0.17, z - 0.1, 0.035, cap, capC, { b: 0.012 });
      const q = hash(x + d * 31, y, seed + 9), odd = (d ? x : y) & 1, brass = hash(x, y + d * 17, 77) < 0.5 ? BRASS : VERD;
      if (odd) B(-0.1, 0.1, 0, z + 0.05, 0.085, skin, c.map((v) => v * 1.06), { b: 0.025 });
      if (q < 0.17) { // a round window with lit water behind it
        wallM.pipe(Q(0.5, 0.9, -0.02), Q(0.5, 0.9, 0.07), 0.225, S, brass, { n: 20 }); wallM.pipe(Q(0.5, 0.9, 0.03), Q(0.5, 0.9, 0.082), 0.165, TEX.paint, [0.16, 0.62, 0.52], { n: 20, glow: 0.075, metal: 0 }); for (let i = 0; i < 6; i++) { const a = i * 1.047; wallM.pipe(Q(0.5 + Math.cos(a) * 0.195, 0.9 + Math.sin(a) * 0.195, 0.05), Q(0.5 + Math.cos(a) * 0.195, 0.9 + Math.sin(a) * 0.195, 0.09), 0.018, S, STEEL, { n: 6 }); }
        lights.push({ p: Q(0.5, 0.9, 0.34), c: '#6fffe0', r: 2.6, i: 1.7 });
      } else if (q < 0.37) { wallM.pipe(Q(0, 1.2, 0.09), Q(1, 1.2, 0.09), 0.055, S, brass, { n: 12 }); wallM.pipe(Q(0, 1.05, 0.07), Q(1, 1.05, 0.07), 0.032, S, VERD); for (const a of [0.28, 0.78]) { wallM.pipe(Q(a, 1.2, 0.09), Q(a + 0.07, 1.2, 0.09), 0.074, S, brass, { n: 12 }); B(a - 0.02, a + 0.02, 0.98, 1.3, 0.06, S, DARK, { metal: 0.7, b: 0.008 }); } } else if (q < 0.5) { // a down pipe with a wheel on it, dripping
        wallM.pipe(Q(0.62, 0, 0.09), Q(0.62, z - 0.06, 0.09), 0.062, S, brass, { n: 12 }); for (const k of [0.3, 1.12]) wallM.pipe(Q(0.62, k, 0.09), Q(0.62, k + 0.07, 0.09), 0.084, S, brass, { n: 12 }); wallM.pipe(Q(0.62, 0.72, 0.09), Q(0.62, 0.72, 0.2), 0.022, S, STEEL, { n: 8 }); wallM.pipe(Q(0.62, 0.72, 0.18), Q(0.62, 0.72, 0.205), 0.1, TEX.paint, [0.72, 0.2, 0.13], { n: 14, metal: 0 }); extras.push({ drip: Q(0.62, 1.1, 0.17) });
      } else if (q < 0.6) { wallM.pipe(Q(0.5, 0.95, 0), Q(0.5, 0.95, 0.075), 0.13, S, brass, { n: 18 }); wallM.pipe(Q(0.5, 0.95, 0.04), Q(0.5, 0.95, 0.083), 0.105, TEX.paint, [0.86, 0.84, 0.74], { n: 18, metal: 0, glow: 0.012 }); B(0.492, 0.508, 0.95, 1.035, 0.09, TEX.paint, [0.75, 0.12, 0.08], { b: 0.002 }); wallM.pipe(Q(0.5, 0.11, 0.05), Q(0.5, 0.83, 0.05), 0.022, S, brass, { n: 8 }); } else if (q < 0.72) { extras.push({ m: 'polyp', p: Q(0.3 + r * 0.4, 0.35 + r * 0.5, 0), pitch: 1.57, yaw: d ? 1.57 : 0, s: 0.75 + r * 0.5, glow: '#5fffd8', vis: d ? [x + 0.5, y + 1.3] : [x + 1.3, y + 0.5] }); lights.push({ p: Q(0.5, 0.5, 0.35), c: '#4fe8c8', r: 1.8, i: 0.9 }); }
    }
  };

  // ---------- Head Office: painted plaster, or panelling for people who count ----------
  const GILT = [0.72, 0.56, 0.28], FRAME = [0.36, 0.25, 0.17], SHEETS = [[0.9, 0.88, 0.8], [0.94, 0.86, 0.5], [0.74, 0.86, 0.9], [0.92, 0.7, 0.66]];
  const officeWall = (x, y) => {
    const low = W(x, y) === 2, wood = L(x, y) === 6, z = low ? 0.34 : 1.5, r = hash(x, y, seed), tone = 0.48 + r * 0.05, c = [tone, tone, tone], S = TEX.steel, P = TEX.paint, T = TEX.wood, cap = wood ? T : P, capC = wood ? FRAME : [0.37, 0.385, 0.36];
    wallM.box(x + 0.02, y + 0.02, 0, x + 0.98, y + 0.98, z, wood ? TEX.panelling : TEX.plaster, c, { b: 0.012 }); wallM.box(x - 0.004, y - 0.004, z - 0.04, x + 1.004, y + 1.004, z + (low ? 0.03 : 0.07), cap, capC, { b: 0.014 }); if (low) return;
    for (const d of [0, 1]) {
      if (!(d ? at(x, y + 1) : at(x + 1, y))) continue;
      const B = (a0, a1, z0, z1, dep, layer, col, o) => (d ? wallM.box(x + a0, y + 0.94, z0, x + a1, y + 1 + dep, z1, layer, col, o) : wallM.box(x + 0.94, y + 1 - a1, z0, x + 1 + dep, y + 1 - a0, z1, layer, col, o)), Q = (a, z0, dep) => (d ? [x + a, y + 1 + dep, z0] : [x + 1 + dep, y + 1 - a, z0]), q = hash(x + d * 31, y, seed + 9), n = (i) => hash(x * 7 + i, y * 3 + d, 61);
      B(-0.005, 1.005, 0, 0.1, 0.03, cap, wood ? FRAME : [0.2, 0.24, 0.23], { b: 0.012 });
      if (wood) { B(-0.005, 1.005, 0.735, 0.765, 0.026, S, GILT, { metal: 0.9, b: 0.008 }); B(-0.005, 1.005, 1.38, 1.47, 0.045, T, FRAME, { b: 0.018 }); if ((d ? x : y) & 1) B(-0.07, 0.07, 0, 1.47, 0.045, T, [0.42, 0.3, 0.2], { b: 0.014 }); } else B(-0.005, 1.005, 0.61, 0.66, 0.026, P, [0.68, 0.65, 0.56], { b: 0.01 });
      if (busy.has(`${x},${y}`)) continue; // a strip light hangs here
      if (wood) {
        if (q < 0.34) { // a founder
          B(0.24, 0.76, 0.84, 1.33, 0.045, S, GILT, { metal: 0.8, b: 0.016 }); B(0.29, 0.71, 0.89, 1.28, 0.05, P, [0.22, 0.17, 0.13], { b: 0.004 }); wallM.pipe(Q(0.5, 1.13, 0.045), Q(0.5, 1.13, 0.056), 0.075, P, [0.72, 0.56, 0.45], { n: 14, metal: 0 }); B(0.36, 0.64, 0.89, 1.03, 0.055, P, n(1) < 0.5 ? [0.16, 0.17, 0.22] : [0.32, 0.14, 0.13], { b: 0.004 }); B(0.485, 0.515, 0.93, 1.04, 0.06, P, [0.85, 0.82, 0.74], { b: 0.003 }); B(0.42, 0.58, 0.8, 0.825, 0.04, S, GILT, { metal: 1, b: 0.004 });
        } else if (q < 0.58) { wallM.pipe(Q(0.5, 1.06, 0.02), Q(0.5, 1.06, 0.12), 0.02, S, GILT, { n: 8 }); wallM.pipe(Q(0.5, 1.05, 0.12), Q(0.5, 1.2, 0.12), 0.05, P, [1, 0.82, 0.55], { n: 12, r2: 0.075, glow: 0.3, metal: 0 }); lights.push({ p: Q(0.5, 1.2, 0.3), c: '#ffc98a', r: 2.3, i: 1.3 }); }
      } else if (q < 0.15) { // notices, some of them about the notices
        B(0.12, 0.88, 0.76, 1.3, 0.03, T, FRAME, { b: 0.01 }); B(0.16, 0.84, 0.8, 1.26, 0.036, TEX.cloth, [0.66, 0.5, 0.33], { b: 0.003 }); for (let i = 0; i < 6; i++) { const a = 0.18 + (i % 3) * 0.215 + n(i) * 0.05, b = 0.82 + (i > 2 ? 0.215 : 0) + n(i + 9) * 0.05; if (n(i + 20) < 0.85) B(a, a + 0.13 + n(i + 5) * 0.04, b, b + 0.16, 0.041 + i * 0.001, P, SHEETS[floor(n(i + 30) * 4)], { b: 0.002 }); }
      } else if (q < 0.28) { // something to aspire to
        const hue = [[0.3, 0.44, 0.6], [0.62, 0.4, 0.26], [0.24, 0.46, 0.4]][floor(n(2) * 3)]; B(0.22, 0.78, 0.74, 1.36, 0.032, P, [0.12, 0.13, 0.14], { b: 0.008 }); B(0.26, 0.74, 0.93, 1.32, 0.037, P, hue, { b: 0.003 }); B(0.26, 0.74, 0.93, 1.05, 0.04, P, hue.map((v) => v * 0.45), { b: 0.003 }); wallM.pipe(Q(0.36 + n(3) * 0.28, 1.21, 0.03), Q(0.36 + n(3) * 0.28, 1.21, 0.042), 0.05, P, [0.96, 0.86, 0.6], { n: 14, metal: 0 }); B(0.34, 0.66, 0.855, 0.885, 0.037, P, [0.9, 0.88, 0.8], { b: 0.002 }); B(0.3, 0.7, 0.8, 0.812, 0.037, P, [0.7, 0.69, 0.64], { b: 0.002 });
      } else if (q < 0.4) { // a door. It is locked, and nobody has the key
        B(0.13, 0.87, 0, 1.26, 0.032, P, [0.6, 0.58, 0.5], { b: 0.01 }); B(0.19, 0.81, 0.01, 1.2, 0.044, T, [0.5, 0.35, 0.22], { b: 0.008 }); B(0.29, 0.71, 0.66, 1.1, 0.05, P, [0.12, 0.13, 0.13], { b: 0.004 }); B(0.31, 0.69, 0.68, 1.08, 0.054, P, [0.62, 0.74, 0.72], { b: 0.003, glow: 0.012 }); B(0.38, 0.62, 0.86, 0.9, 0.058, P, [0.12, 0.13, 0.13], { b: 0.002 }); wallM.pipe(Q(0.74, 0.55, 0.03), Q(0.74, 0.55, 0.1), 0.026, S, GILT, { n: 10 }); B(0.24, 0.76, 0.04, 0.16, 0.05, S, GILT, { metal: 0.9, b: 0.004 });
      } else if (q < 0.52) { for (let i = 0; i < 8; i++) B(0.14 + i * 0.092, 0.205 + i * 0.092, 0.12, 0.54, 0.1, P, [0.7, 0.68, 0.6], { b: 0.02 }); wallM.pipe(Q(0.08, 0.2, 0.05), Q(0.92, 0.2, 0.05), 0.022, P, [0.7, 0.68, 0.6], { metal: 0 }); wallM.pipe(Q(0.92, 0, 0.05), Q(0.92, 0.22, 0.05), 0.02, S, [0.56, 0.44, 0.3]); } else if (q < 0.6) { // it is always five to five
        wallM.pipe(Q(0.5, 1.08, 0), Q(0.5, 1.08, 0.045), 0.165, P, [0.14, 0.15, 0.15], { n: 22, metal: 0 }); wallM.pipe(Q(0.5, 1.08, 0.03), Q(0.5, 1.08, 0.05), 0.142, P, [0.9, 0.89, 0.82], { n: 22, metal: 0 }); for (let i = 0; i < 12; i++) { const a = i * 0.5236; wallM.pipe(Q(0.5 + Math.sin(a) * 0.118, 1.08 + Math.cos(a) * 0.118, 0.045), Q(0.5 + Math.sin(a) * 0.118, 1.08 + Math.cos(a) * 0.118, 0.053), 0.008, P, [0.1, 0.1, 0.1], { n: 5, metal: 0 }); } for (const [a, l, w1] of [[2.58, 0.075, 0.011], [5.76, 0.108, 0.008]]) wallM.pipe(Q(0.5, 1.08, 0.056), Q(0.5 + Math.sin(a) * l, 1.08 + Math.cos(a) * l, 0.056), w1, P, [0.1, 0.1, 0.1], { n: 5, metal: 0 });
      } else if (q < 0.71) { // a window, with a view of the rock
        B(0.12, 0.88, 0.7, 1.32, 0.03, P, [0.66, 0.65, 0.58], { b: 0.01 }); B(0.17, 0.83, 0.75, 1.27, 0.034, TEX.cliff, [0.2, 0.2, 0.21], { b: 0.003 }); B(0.08, 0.92, 0.67, 0.71, 0.075, P, [0.66, 0.65, 0.58], { b: 0.01 }); const m = n(4) < 0.5 ? 9 : 5; for (let i = 0; i < m; i++) B(0.17, 0.83 - (i === 4 ? 0.06 : 0), 1.235 - i * 0.052, 1.252 - i * 0.052, 0.06, P, [0.78, 0.76, 0.66], { b: 0.004 }); B(0.16, 0.84, 1.25, 1.29, 0.066, P, [0.7, 0.68, 0.6], { b: 0.008 });
      } else if (q < 0.745) { // the way out, supposedly. It has its own battery, so it stays on After Hours
        B(0.22, 0.78, 1.12, 1.32, 0.06, P, [0.2, 0.22, 0.22], { b: 0.012 }); B(0.25, 0.75, 1.145, 1.295, 0.066, P, [0.1, 0.46, 0.25], { b: 0.004, glow: 0.1 }); for (const [a, b, z0, z1] of [[0.3, 0.33, 1.17, 1.27], [0.3, 0.38, 1.17, 1.19], [0.3, 0.37, 1.21, 1.23], [0.3, 0.38, 1.25, 1.27], [0.51, 0.54, 1.17, 1.27], [0.63, 0.66, 1.17, 1.27], [0.585, 0.705, 1.25, 1.27]]) B(a, b, z0, z1, 0.069, P, [0.9, 1, 0.92], { b: 0.002, glow: 0.35 }); for (const e of [-1, 1]) for (let i = 0; i < 5; i++) B(0.436 + e * (i - 2) * 0.012 - 0.01, 0.436 + e * (i - 2) * 0.012 + 0.01, 1.17 + i * 0.02, 1.19 + i * 0.02, 0.069, P, [0.9, 1, 0.92], { b: 0.002, glow: 0.35 }); lights.push({ p: Q(0.5, 1.08, 0.4), c: '#5fffa0', r: 2.2, i: 0.6 });
      } else if (q < 0.8) { wallM.pipe(Q(0.5, 0.36, 0.09), Q(0.5, 0.72, 0.09), 0.066, P, [0.8, 0.17, 0.12], { n: 14, metal: 0 }); wallM.pipe(Q(0.5, 0.72, 0.09), Q(0.5, 0.79, 0.09), 0.066, P, [0.8, 0.17, 0.12], { n: 14, r2: 0.022, metal: 0 }); wallM.pipe(Q(0.5, 0.79, 0.09), Q(0.5, 0.83, 0.09), 0.024, S, DARK, { n: 8 }); wallM.pipe(Q(0.5, 0.82, 0.09), Q(0.6, 0.62, 0.13), 0.013, TEX.rib, [0.1, 0.1, 0.1], { n: 6, metal: 0 }); B(0.38, 0.62, 0.94, 1.18, 0.03, P, [0.78, 0.18, 0.14], { b: 0.003 }); B(0.42, 0.58, 1.04, 1.06, 0.033, P, [0.92, 0.9, 0.84], { b: 0.002 }); }
    }
  };

  // ---------- town buildings ----------
  const building = (x0, y0, x1, y1, style) => {
    const Z = [1.5, 1.42, 1.62][style], skin = [TEX.corrugated, TEX.panel, TEX.corrugated][style], col = [[0.62, 0.52, 0.36], [0.46, 0.54, 0.6], [0.66, 0.42, 0.3]][style], trim = [[0.36, 0.33, 0.28], [0.34, 0.38, 0.42], [0.36, 0.27, 0.23]][style], w0 = x1 - x0, d0 = y1 - y0, S = TEX.steel, m = wallM;
    m.box(x0 + 0.03, y0 + 0.03, 0, x1 - 0.03, y1 - 0.03, Z, skin, col, { b: 0.02 }); m.box(x0 - 0.02, y0 - 0.02, 0, x1 + 0.02, y1 + 0.02, 0.14, TEX.steel, DARK, { b: 0.03 });
    m.box(x0 - 0.1, y0 - 0.1, Z, x1 + 0.1, y1 + 0.1, Z + 0.09, S, trim, { metal: 0.6, b: 0.03 }); m.box(x0 + 0.06, y0 + 0.06, Z + 0.06, x1 - 0.06, y1 - 0.06, Z + 0.13, TEX.corrugated, col.map((v) => v * 0.8), { b: 0.02 });
    for (const [a, b] of [[x1, y0], [x1, y1], [x0, y1]]) m.box(a - 0.09, b - 0.09, 0, a + 0.05, b + 0.05, Z + 0.02, S, trim, { metal: 0.6, b: 0.02 });
    for (const d of [0, 1]) { // the two sides facing the camera
      const len = d ? w0 : d0, o = d ? x0 : y0, B = (a0, a1, z0, z1, dep, l, c, q) => (d ? m.box(o + a0, y1 - 0.06, z0, o + a1, y1 + dep, z1, l, c, q) : m.box(x1 - 0.06, o + a0, z0, x1 + dep, o + a1, z1, l, c, q)), door = d ? floor(len / 2) : 1;
      for (let i = 0; i < len; i++) {
        const q = hash(x0 + i, y0 + d * 7, 21);
        if (i === door && style !== 1 ? d === 0 : i === door && d === 1) { B(i + 0.12, i + 0.88, 0, 1.18, 0.05, S, trim, { metal: 0.7 }); B(i + 0.2, i + 0.8, 0.02, 1.08, 0.07, TEX.paint, [0.4, 0.42, 0.44], { b: 0.02 }); for (let k = 0; k < 4; k++) B(i + 0.24, i + 0.76, 0.14 + k * 0.23, 0.17 + k * 0.23, 0.085, S, DARK, { b: 0.008 }); B(i + 0.3, i + 0.7, 1.22, 1.27, 0.1, S, [1, 0.78, 0.45], { glow: 0.9, b: 0.01 }); lights.push({ p: d ? [o + i + 0.5, y1 + 0.35, 1.15] : [x1 + 0.35, o + i + 0.5, 1.15], c: '#ffc37a', r: 2.8, i: 2.2 }); } else if (q < 0.75) {
          B(i + 0.16, i + 0.84, 0.5, 1.1, 0.045, S, trim, { metal: 0.6 }); B(i + 0.22, i + 0.78, 0.56, 1.04, 0.055, TEX.paint, q < 0.5 ? [1, 0.74, 0.38] : [0.55, 0.82, 1], { glow: q < 0.5 ? 0.16 : 0.11, b: 0.006 }); B(i + 0.485, i + 0.515, 0.56, 1.04, 0.07, S, trim, { b: 0.006 }); B(i + 0.22, i + 0.78, 0.78, 0.805, 0.07, S, trim, { b: 0.006 }); B(i + 0.12, i + 0.88, 1.12, 1.16, 0.22, TEX.corrugated, col.map((v) => v * 0.9), { b: 0.01 });
          if (q < 0.5) lights.push({ p: d ? [o + i + 0.5, y1 + 0.4, 0.8] : [x1 + 0.4, o + i + 0.5, 0.8], c: '#ffb867', r: 2.1, i: 1.1 });
        } else { B(i + 0.3, i + 0.75, 0.35, 0.95, 0.12, TEX.paint, [0.5, 0.52, 0.48], { b: 0.02 }); B(i + 0.62, i + 0.68, 0.84, 0.89, 0.135, S, [0.4, 1, 0.6], { glow: 0.7, b: 0.004 }); }
      }
      const p = (a, z, dep) => (d ? [o + a, y1 + dep, z] : [x1 + dep, o + a, z]); m.pipe(p(0.05, 1.3, 0.06), p(len - 0.05, 1.3, 0.06), 0.03, S, [0.42, 0.42, 0.42]); m.pipe(p(len - 0.14, 0, 0.07), p(len - 0.14, 1.3, 0.07), 0.035, S, [0.5, 0.4, 0.3]);
    }
    // Rooftop clutter
    const R = Z + 0.12, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    m.box(cx - 0.75, cy - 0.35, R, cx - 0.1, cy + 0.3, R + 0.34, TEX.panel, [0.52, 0.54, 0.54], { b: 0.03 }); m.pipe([cx - 0.42, cy, R + 0.34], [cx - 0.42, cy, R + 0.4], 0.22, S, DARK, { n: 16 });
    m.pipe([cx + 0.55, cy - 0.5, R], [cx + 0.55, cy - 0.5, R + 0.62], 0.08, S, [0.5, 0.45, 0.4], { n: 12 }); m.pipe([cx + 0.55, cy - 0.5, R + 0.6], [cx + 0.55, cy - 0.5, R + 0.68], 0.13, S, DARK, { n: 12, r2: 0.05 }); extras.push({ smoke: [cx + 0.55, cy - 0.5, R + 0.75] });
    if (style === 0) { m.pipe([cx + 0.4, cy + 0.9, R], [cx + 0.4, cy + 0.9, R + 0.62], 0.33, TEX.corrugated, [0.55, 0.5, 0.45], { n: 20 }); m.pipe([cx + 0.4, cy + 0.9, R + 0.62], [cx + 0.4, cy + 0.9, R + 0.78], 0.35, S, DARK, { n: 20, r2: 0.06 }); }
    if (style === 1) { m.pipe([x1 - 0.5, y0 + 0.5, R], [x1 - 0.5, y0 + 0.5, R + 1.3], 0.03, S, STEEL); for (let i = 0; i < 3; i++) m.box(x1 - 0.72 + i * 0.05, y0 + 0.48, R + 0.7 + i * 0.22, x1 - 0.28 - i * 0.05, y0 + 0.52, R + 0.73 + i * 0.22, S, STEEL, { metal: 0.8, b: 0.006 }); m.box(x1 - 0.53, y0 + 0.47, R + 1.3, x1 - 0.47, y0 + 0.53, R + 1.36, S, [1, 0.25, 0.15], { glow: 1, b: 0.01 }); lights.push({ p: [x1 - 0.5, y0 + 0.5, R + 1.5], c: '#ff4a30', r: 1.6, i: 0.9, blink: 1 }); }
    if (style === 2) { m.box(x0 + 0.3, y1 + 0.02, Z - 0.34, x1 - 0.3, y1 + 0.12, Z + 0.3, S, DARK, { b: 0.02 }); m.box(x0 + 0.38, y1 + 0.1, Z - 0.26, x1 - 0.38, y1 + 0.14, Z + 0.22, TEX.paint, [1, 0.35, 0.55], { glow: 0.09, b: 0.01 }); for (let i = 0, a = x0 + 0.5; a < x1 - 0.62; i++) { const q = 0.07 + hash(x0 + i, y0, 88) * 0.1; if (i !== 3) { m.box(a, y1 + 0.13, Z - 0.12, a + 0.035, y1 + 0.155, Z + 0.1, S, [0.1, 0.05, 0.08], { b: 0.004 }); m.box(a, y1 + 0.13, Z + (i % 2 ? 0.07 : -0.12), a + q, y1 + 0.155, Z + (i % 2 ? 0.1 : -0.09), S, [0.1, 0.05, 0.08], { b: 0.004 }); if (i % 3) m.box(a + q - 0.035, y1 + 0.13, Z - 0.12, a + q, y1 + 0.155, Z + 0.1, S, [0.1, 0.05, 0.08], { b: 0.004 }); } a += q + 0.07; } lights.push({ p: [(x0 + x1) / 2, y1 + 0.5, Z], c: '#ff5c9a', r: 2.6, i: 1.6 }); }
  };

  // ---------- floor ----------
  const fk = new Uint8Array(gw * gh); for (let y = -P; y < h + P; y++) for (let x = -P; x < w + P; x++) { let k = K(x, y); if (!at(x, y)) { k = town ? 4 : 0; let best = 9; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (at(x + a, y + b) && abs(a) + abs(b) < best) { best = abs(a) + abs(b); k = K(x + a, y + b); } if (k === 2) k = 0; } fk[g(x, y)] = k; }
  const wt = (x, y, out) => { // rock, plate, hive, dust, hazard, gravel
    out.fill(0); const u = x - 0.5, v = y - 0.5, X = floor(u), Y = floor(v), e = deep || office ? 0.36 : 0.12, a = smooth(e, 1 - e, u - X), b = smooth(e, 1 - e, v - Y); // laid floors end in a cleaner line
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const q = (i ? a : 1 - a) * (j ? b : 1 - b), k = fk[g(clamp(X + i, -P, w + P - 1), clamp(Y + j, -P, h + P - 1))]; if (office) { if (k === 15) out[1] += q; else if (k === 13) out[2] += q; else if (k) out[3] += q; else out[0] += q; if (k === 5) out[4] += q; continue; } if (deep) { if (k === 7 || k === 5 || k === 1) out[1] += q; else if (k === 9) out[2] += q; else if (k === 6) out[3] += q; else out[0] += q; if (k === 5) out[4] += q; if (k === 7) out[5] += q; continue; } if (k === 1 || k === 5) out[1] += q; else if (k === 3) out[2] += q; else if (k === 4) out[3] += q; else out[0] += q; if (k === 5) out[4] += q; if (k === 2) out[5] += q; }
  };
  const t6 = new Float32Array(6), hgt = (x, y, o) => office ? (noise3(x * 1.3 + 9, y * 1.3, seed) * 0.035 + noise3(x * 3.7, y * 3.7, 2) * 0.012 - 0.012) * o[0] : (noise3(x * 1.3 + 9, y * 1.3, seed) * 0.035 + noise3(x * 3.7, y * 3.7, 2) * 0.012) * (1 - o[1]) * (1 - o[5] * 0.7) + o[1] * 0.012 - 0.012 + o[2] * 0.02 * noise3(x * 2.1, y * 2.1, 8);
  const SUB = 4, buildFloor = (cx, cy) => {
    for (let y = cy; y < cy + CH; y++) for (let x = cx; x < cx + CH; x++) {
      if (x < -1 || y < -1 || x > w || y > h || (!at(x, y) && !(near[g(x, y)] >= 2))) continue; const s = floorM.n;
      for (let j = 0; j <= SUB; j++) for (let i = 0; i <= SUB; i++) {
        const px = x + i / SUB, py = y + j / SUB; wt(px + 0.05, py, t6); const zx = hgt(px + 0.05, py, t6); wt(px, py + 0.05, t6); const zy = hgt(px, py + 0.05, t6); wt(px, py, t6); const z = hgt(px, py, t6), nx = (z - zx) / 0.05, ny = (z - zy) / 0.05, l = hypot(hypot(nx, ny), 1), e = edge(clamp(px, x + 0.001, x + 0.999), clamp(py, y + 0.001, y + 0.999)), ao = e > 0 ? 0.3 : mix(0.38, 1, smooth(0, 0.75, -e));
        floorM.v(px, py, z, nx / l, ny / l, 1 / l, t6[0], t6[1], t6[2], t6[3], ao, clamp(t6[4], 0, 1) * 255, t6[5], 1);
      }
      for (let j = 0; j < SUB; j++) for (let i = 0; i < SUB; i++) { const a = s + j * (SUB + 1) + i; floorM.idx.push(a, a + 1, a + SUB + 1, a + SUB + 1, a + 1, a + SUB + 2); }
      if (rail[y * w + x] && at(x, y)) rails(x, y, rail[y * w + x]);
    }
  };
  const rails = (x, y, dir) => {
    const both = dir === 3; for (const d of both ? [1, 2] : [dir]) {
      const B = (a0, b0, z0, a1, b1, z1, l, c, o) => (d === 1 ? wallM.box(x + a0, y + b0, z0, x + a1, y + b1, z1, l, c, o) : wallM.box(x + b0, y + a0, z0, x + b1, y + a1, z1, l, c, o));
      if (!both) for (let i = 0; i < 3; i++) { const j = (hash(x * 3 + i, y, 5) - 0.5) * 0.05, q = 0.8 + hash(x, y * 3 + i, 6) * 0.35; B(0.1 + i * 0.333, 0.1 + j, -0.02, 0.23 + i * 0.333, 0.9 + j, 0.035, TEX.wood, [0.42 * q, 0.34 * q, 0.27 * q], { b: 0.01 }); }
      for (const v of [0.26, 0.74]) { B(-0.002, v - 0.045, 0.02, 1.002, v + 0.045, 0.045, TEX.steel, [0.3, 0.27, 0.25], { metal: 0.6, b: 0.006 }); B(-0.002, v - 0.018, 0.04, 1.002, v + 0.018, 0.085, TEX.steel, [0.56, 0.54, 0.52], { metal: 1, b: 0.01 }); }
    }
  };

  // ---------- put it together ----------
  const done = new Set();
  for (let cy = -P; cy < h + P; cy += CH) for (let cx = -P; cx < w + P; cx += CH) {
    floorM.open(cx, cy); wallM.open(cx, cy); buildFloor(cx, cy); buildRock(cx, cy);
    for (let y = max(0, cy); y < min(h, cy + CH); y++) for (let x = max(0, cx); x < min(w, cx + CH); x++) {
      const k = K(x, y); if (W(x, y) && built(look[y * w + x])) (look[y * w + x] === 1 ? panelWall : look[y * w + x] > 4 ? officeWall : oldWall)(x, y);
      if (town && k >= 10 && !done.has(g(x, y))) { let x1 = x, y1 = y; while (K(x1, y) === k) x1++; while (K(x, y1) === k) y1++; for (let b = y; b < y1; b++) for (let a = x; a < x1; a++) done.add(g(a, b)); building(x, y, x1, y1, k - 10); }
    }
    floorM.close(); wallM.close();
  }
  // Small debris: never in the way, mostly along the walls
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!at(x, y)) { // crystals growing out of the rock face
      if (solid[g(x, y)] === 1 && W(x, y) === 1 && F[g(x, y)] < 0.3 && hash(x, y, 41) < (town ? 0.03 : 0.1)) { const d = at(x + 1, y) ? 0 : at(x, y + 1) ? 1 : -1; if (d >= 0) { const hue = (deep ? ['#5fffd8', '#6fd8ff', '#5fffd8', '#9dff9a'] : office ? ['#ffd76a', '#ff9a6a', '#6fd8ff', '#ffd76a'] : ['#6fd8ff', '#6fd8ff', '#c98bff', '#7dffb0'])[floor(hash(x, y, 42) * 4)], p = d ? [x + 0.5, y + 1.0, 0.5 + hash(x, y, 43) * 0.5] : [x + 1.0, y + 0.5, 0.5 + hash(x, y, 43) * 0.5]; extras.push({ m: deep ? 'polyp' : 'crystalS', p, pitch: 1.1, yaw: d ? 1.57 : 0, s: 0.7 + hash(x, y, 44) * 0.5, glow: hue, vis: d ? [x + 0.5, y + 1.3] : [x + 1.3, y + 0.5] }); lights.push({ p: d ? [p[0], p[1] + 0.45, p[2]] : [p[0] + 0.45, p[1], p[2]], c: hue, r: 2.2, i: 1.3 }); } }
      continue;
    }
    if (busy.has(`${x},${y}`)) continue; const k = K(x, y); let side = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!at(x + a, y + b)) side++;
    const n = side ? 3 : 1; for (let i = 0; i < n; i++) {
      const q = hash(x * 5 + i, y, 51 + seed), a = hash(x, y * 5 + i, 52), b = hash(x + i * 17, y, 53), s = 0.7 + hash(x, y + i * 13, 54) * 0.7; if (q > (side ? 0.55 : 0.16)) continue;
      if (office && k > 12 && q > (side ? 0.3 : 0.07)) continue; // somebody does sweep
      const type = office && k > 12 ? (k === 15 ? ['memos', 'binder', 'memos', 'memos', 'cups'] : ['memos', 'memos', 'cups', 'binder', 'memos'])[floor(b * 5)] : deep ? { 9: ['kelp', 'kelp', 'polyp', 'pebbles', 'kelp'], 6: ['shards', 'shards', 'pebbles', 'bolts', 'shards'], 7: ['scrap', 'bolts', 'cable', 'bolts', 'scrap'], 5: ['scrap', 'bolts', 'cable', 'bolts', 'scrap'] }[k]?.[floor(b * 5)] || ['pebbles', 'shards', 'bones', 'kelp', 'pebbles'][floor(b * 5)] : k === 3 ? ['egg', 'tendril', 'bones', 'egg', 'pebbles'][floor(b * 5)] : k === 1 || k === 5 ? ['scrap', 'bolts', 'scrap', 'cable'][floor(b * 4)] : town ? ['pebbles', 'pebbles', 'scrap', 'tuft'][floor(b * 4)] : ['pebbles', 'pebbles', 'pebbles', 'scrap', 'bones', 'pebbles', 'tuft'][floor(b * 7)];
      extras.push({ m: type, p: [x + 0.15 + a * 0.7, y + 0.15 + hash(x + i, y, 55) * 0.7, 0], yaw: a * 6.28, s, glow: deep ? '#5fffd8' : k === 3 ? '#ff8a5c' : '#7dffb0' });
    }
  }
  return { floor: floorM.done(), wall: wallM.done(), extras, lights };
}
