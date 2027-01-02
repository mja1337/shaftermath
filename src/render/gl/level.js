// Turns a level's tiles into 3D geometry: sculpted rock, panelled walls, buildings, rails and debris.
// Pure number crunching with no page access, so it runs in a background worker.
import { noise3, TEX } from './sculpt.js';
import { dresser } from './dress.js';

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

/** Wall looks that are built rather than dug: 1 panels, 3 glazed tile, 4 brick, in Head Office 5 plaster, 6 panelling, under the Lid 7 patched tin, 8 works concrete, and in the Kettle 13 white tile and green enamel. 9 is a heap of junk, which is shaped the way rock is. */
const built = (l) => l === 1 || (l > 2 && l !== 9);

/** Every light costs the graphics card time, and a street of signs has a lot of them. Neighbours of about the same colour become one light between them. */
const fewer = (lights) => {
  const out = [], rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); for (const l of lights) {
    const c = rgb(l.c), k = l.blink ? null : out.find((q) => !q.blink && hypot(q.p[0] - l.p[0], q.p[1] - l.p[1], q.p[2] - l.p[2]) < 1.7 && c.reduce((a, v, i) => a + abs(v - q.k[i]), 0) < 170); if (!k) { out.push({ ...l, p: [...l.p], k: c }); continue; }
    const w = l.i / (l.i + k.i); for (let i = 0; i < 3; i++) k.p[i] = mix(k.p[i], l.p[i], w); k.i = min(3.4, k.i + l.i * 0.55); k.r = min(4, max(k.r, l.r) + 0.12);
  } for (const l of out) { delete l.k; l.r *= 0.88; } return out;
};
/** zone: 1 is the waterworks and 2 Head Office, where each kind of floor stands for something else. 3 is the Deep Seam, which is mostly rock with something growing in it, and 4 the Kettle, where every wall is built and wiped down daily. fine: on Ultra the tops of built walls are a mesh of their own, made piece by piece (dress.js), in place of the plain lids. */
export async function buildLevel({ w, h, tiles, kind, wall, look, rail, town, zone, slum, seed, objs, no = 0, fine = false }, step) {
  const deep = zone === 1, office = zone === 2, seam = zone === 3, kettle = zone === 4, busy = new Set(objs.map((o) => `${floor(o[0])},${floor(o[1])}`));
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? tiles[y * w + x] : 0), K = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? kind[y * w + x] : 0), L = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? look[y * w + x] : 0), W = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? wall[y * w + x] : 0);
  const floorM = new Mesh(), wallM = new Mesh(), topM = fine ? new Mesh() : null, extras = [], lights = [], lid = (...a) => { if (!fine) wallM.box(...a); }, dress = fine && dresser({ m: topM, at, W, L, hash, seed });
  // Which solid tiles are bare rock or hive, how high they stand, and how fleshy they are
  const P = 4, gw = w + P * 2, gh = h + P * 2, H = new Float32Array(gw * gh), F = new Float32Array(gw * gh), solid = new Uint8Array(gw * gh), near = new Uint8Array(gw * gh), g = (x, y) => (y + P) * gw + x + P;
  for (let y = -P; y < h + P; y++) for (let x = -P; x < w + P; x++) {
    const i = g(x, y); if (at(x, y)) continue;
    let n = 5; for (let k = 1; k <= 4 && n === 5; k++) if (at(x - k, y - k) || at(x - k, y - k + 1) || at(x - k + 1, y - k)) n = k;
    H[i] = [0.3, 0.55, 1.05, 1.6, 2.05][n - 1] * (n > 2 ? 0.85 + 0.35 * hash(x, y, 3) : 1); if (town) H[i] *= n > 2 ? 1.15 : 0.9; if (slum && n > 2 && L(x, y) === 9) H[i] *= 0.85;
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
  /** Junk is not worn smooth like rock: it is a pile of things with corners. */
  const junk = (x, y, z, e, top, n1, n2, n3) => {
    const u = x * 0.8 + y * 0.6 + n1 * 0.25, v = y * 0.8 - x * 0.6, k1 = hash(floor(u * 2.1), floor(v * 2.1), floor(z * 2.6) + 40), k2 = hash(floor(u * 4.3) + 9, floor(v * 4.3), floor(z * 4.7) + 80), t = clamp(z / max(top, 0.3), 0, 1.2), side = -e - 0.03 + (k1 - 0.5) * 0.3 + (k2 - 0.5) * 0.13 + n2 * 0.08 + t * t * 0.3 - Math.exp(-z * 5) * 0.12, cap = z - top + n1 * 0.2 + (k1 - 0.5) * 0.24 * min(1, top) + n3 * 0.05;
    return max(side, cap);
  };
  const bodyAt = (x, y, z, e, top, fl) => {
    const n1 = noise3(x * 0.9 + seed, y * 0.9, z * 0.7), n2 = noise3(x * 2.3, y * 2.3 + seed, z * 2.1 + 5), n3 = noise3(x * 5.1, y * 5.1, z * 4.7);
    if (slum && fl < 0.5) return junk(x, y, z, e, top, n1, n2, n3);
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
      const top = bil(H, x, y) * (e > 0 ? 1 : 1) + (e < 0.5 && solid[q] === 1 ? 0 : 0), t2 = min(1.98, max(top, solid[q] ? H[q] * 0.7 : 0.2)), fl = bil(F, x, y), sunk = solid[q] === 2 || ((office || slum || kettle) && at(X, Y) && clad(x, y)) ? 0.55 : 0; // rock sits behind panelled walls
      for (let k = 0; k < NZ; k++) { const z = (k - 1) * C; let v; if (z > t2 + 0.5) v = 0.5; else if (e > 0.75 && z < t2 - 0.6) v = -0.5; else v = bodyAt(x, y, z, e - sunk, t2, fl); if (k >= NZ - 2) v = 0.3; fld[(k * N + j) * N + i] = v; }
    }
    const v = new Float32Array(8);
    for (let k = 0; k < NZ - 1; k++) for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      const c = (k * N + j) * N + i; let m = 0; for (let q = 0; q < 8; q++) { v[q] = fld[c + cor[q]]; if (v[q] < 0) m |= 1 << q; } if (m === 0 || m === 255) continue;
      let px = 0, py = 0, pz = 0, n = 0; for (let q = 0; q < 24; q += 2) { const a = ED[q], b = ED[q + 1]; if ((v[a] < 0) === (v[b] < 0)) continue; const t = v[a] / (v[a] - v[b]); px += (a & 1) + ((b & 1) - (a & 1)) * t; py += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; pz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
      let nx = v[1] - v[0] + v[3] - v[2] + v[5] - v[4] + v[7] - v[6], ny = v[2] - v[0] + v[3] - v[1] + v[6] - v[4] + v[7] - v[5], nz = v[4] - v[0] + v[5] - v[1] + v[6] - v[2] + v[7] - v[3]; const l = hypot(hypot(nx, ny), nz) || 1; nx /= l; ny /= l; nz /= l;
      const x = cx + (i - 1 + px / n) * C, y = cy + (j - 1 + py / n) * C, z = max(-0.05, (k - 1 + pz / n) * C), gi = clamp(Math.round(i + nx * 2.4), 0, N - 1), gj = clamp(Math.round(j + ny * 2.4), 0, N - 1), gk = clamp(Math.round(k + nz * 2.4), 0, NZ - 1), op = clamp(fld[(gk * N + gj) * N + gi] / 0.3, 0, 1), fl = bil(F, x, y), tn = noise3(x * 0.35 + seed, y * 0.35, 3) * 0.06;
      const c0 = deep ? [0.4 + tn, 0.5, 0.47 - tn] : fl > 0.5 ? [0.5, 0.47, 0.48] : town ? [0.52, 0.47, 0.44] : [0.5 + tn, 0.49, 0.49 - tn];
      ids[c] = wallM.v(x, y, z, nx, ny, nz, c0[0], c0[1], c0[2], 0, mix(0.35, 1, op) * mix(0.7, 1, smooth(0, 0.3, z)), fl > 0.5 && !deep ? TEX.rib : slum ? TEX.scrap : TEX.cliff, 1, 0);
    }
    const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) wallM.idx.push(a, c, b, b, c, d); else wallM.idx.push(a, b, c, c, b, d); }, sz = N * N;
    for (let k = 1; k < NZ - 1; k++) for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const c = (k * N + j) * N + i, s = fld[c] < 0; if (i < N - 2 && s !== fld[c + 1] < 0) quad(ids[c - N - sz], ids[c - sz], ids[c - N], ids[c], !s); if (j < N - 2 && s !== fld[c + N] < 0) quad(ids[c - 1 - sz], ids[c - 1], ids[c - sz], ids[c], !s); if (s !== fld[c + sz] < 0) quad(ids[c - 1 - N], ids[c - N], ids[c - 1], ids[c], !s); }
  };

  // ---------- which floor this is ----------
  const PLACE = [[0, 1, 2, 4, 5, 6], [2, 5], [0, 2, 3, 4, 6], [0, 2, 3, 5, 6], [1, 2, 3, 5], [0, 1, 3, 5, 6], [0, 1, 3, 4, 5, 6], [0, 2, 5], [0, 1, 2, 3, 4, 5, 6], [0, 1, 2, 3, 5, 6]], STROKE = [[0, 0.5, 0.9, 1], [0, 0.1, 0.535, 0.885], [0.4, 0.5, 0.535, 0.885], [0, 0.5, 0.45, 0.55], [0, 0.1, 0.115, 0.465], [0.4, 0.5, 0.115, 0.465], [0, 0.5, 0, 0.1]], marks = [];
  /** A number as it comes off a stencil, with a gap wherever two strokes meet. a: its middle, z: its foot, s: its height. */
  const digits = (B, num, a, z, s, dep, col, o = {}) => { const t = String(num), step = s * 0.68; [...t].forEach((c, i) => { const a0 = a - (t.length * step - s * 0.18) / 2 + i * step; for (const k of PLACE[+c]) { const [u0, u1, v0, v1] = STROKE[k]; B(a0 + u0 * s, a0 + u1 * s, z + v0 * s, z + v1 * s, dep, TEX.paint, col, { b: 0.002, ...o }); } }); };
  /** The number of the floor, on a wall with nothing else on it: never two close together, and each zone has its own way of putting it up. */
  const numbered = (x, y, d, style) => {
    if (!no || marks.some(([a, b]) => hypot(a - x, b - y) < 9) || hash(x * 3 + d, y, seed + 95) > 0.6) return; marks.push([x, y, d]); const { B } = face(x, y, d), S = TEX.steel, P = TEX.paint, a = 0.5, flat = -0.013, wide = String(no).length;
    if (style === 'tin') digits(B, no, a, 0.42, 0.5, flat, [0.7, 0.67, 0.58]); // slapped on by hand, a long time ago
    else if (style === 'works') { digits(B, no, a, 0.25, 0.46, flat, [0.66, 0.5, 0.2]); B(0.14, 0.86, 0.19, 0.21, flat, P, [0.66, 0.5, 0.2], { b: 0.002 }); } else if (style === 'panel') digits(B, no, a, 0.5, 0.4, flat, [0.62, 0.63, 0.62]);
    else if (style === 'tile') { const w1 = 0.17 + wide * 0.09; B(a - w1, a + w1, 0.62, 1.02, 0.01, S, [0.46, 0.4, 0.26], { metal: 0.7, b: 0.012 }); B(a - w1 + 0.025, a + w1 - 0.025, 0.645, 0.995, 0.016, P, [0.72, 0.72, 0.64], { b: 0.004 }); digits(B, no, a, 0.7, 0.24, 0.02, [0.12, 0.27, 0.36]); } // enamel, screwed to the tiles
    else if (style === 'brick') { digits(B, no, a, 0.44, 0.46, flat, [0.66, 0.63, 0.56]); B(0.16, 0.84, 1.0, 1.025, flat, P, [0.62, 0.36, 0.14], { b: 0.002 }); } else if (style === 'plaster') { const w1 = 0.1 + wide * 0.06; B(a - w1, a + w1, 0.88, 1.12, 0.012, P, [0.15, 0.17, 0.18], { b: 0.006 }); digits(B, no, a, 0.93, 0.14, 0.017, [0.78, 0.68, 0.42]); }
    else if (style === 'wood') digits(B, no, a, 0.95, 0.22, 0.004, [0.72, 0.56, 0.28], { metal: 0.9 }); else { const w1 = 0.13 + wide * 0.055; B(a - w1, a + w1, 0.79, 1.06, 0.01, S, [0.72, 0.42, 0.26], { metal: 0.9, b: 0.012 }); B(a - w1 + 0.02, a + w1 - 0.02, 0.81, 1.04, 0.016, P, [0.86, 0.85, 0.78], { b: 0.004 }); digits(B, no, a, 0.85, 0.15, 0.02, [0.13, 0.28, 0.21]); }
  };

  // ---------- panelled walls ----------
  const DARK = [0.34, 0.35, 0.37], STEEL = [0.46, 0.48, 0.5], AMB = [0.78, 0.56, 0.2];
  const panelWall = (x, y) => {
    const low = W(x, y) === 2, z = low ? 0.34 : 1.5, r = hash(x, y, seed), c = [0.5, 0.5, 0.5];
    wallM.box(x + 0.02, y + 0.02, 0, x + 0.98, y + 0.98, z, low ? TEX.steel : TEX.panel, low ? [0.37, 0.39, 0.41] : c, { b: 0.03 });
    if (low) { lid(x - 0.01, y - 0.01, z - 0.05, x + 1.01, y + 1.01, z + 0.03, TEX.steel, DARK, { metal: 0.8, b: 0.02 }); return; }
    lid(x - 0.01, y - 0.01, z - 0.02, x + 1.01, y + 1.01, z + 0.1, TEX.steel, DARK, { metal: 0.8, b: 0.03 });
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
      else if (q < 0.68) { B(0.34, 0.68, 0.55, 1.0, 0.08, TEX.paint, [0.52, 0.5, 0.42], { b: 0.02 }); B(0.4, 0.46, 0.88, 0.93, 0.095, TEX.paint, q < 0.62 ? [0.3, 1, 0.5] : [1, 0.35, 0.2], { glow: 0.7, b: 0.004 }); wallM.pipe(Q(0.5, 0.98, 0.04), Q(0.5, z - 0.1, 0.04), 0.022, TEX.steel, DARK); } else numbered(x, y, d, 'panel');
    }
  };

  // ---------- walls of the waterworks: glazed tile, brick, and brass that has gone green ----------
  const BRASS = [0.56, 0.44, 0.24], VERD = [0.3, 0.46, 0.4], GREEN = [0.17, 0.32, 0.29];
  const oldWall = (x, y) => {
    const low = W(x, y) === 2, tiled = L(x, y) === 3, z = low ? 0.34 : 1.5, r = hash(x, y, seed), tone = 0.46 + r * 0.07, c = [tone, tone, tone], skin = tiled ? TEX.glaze : TEX.brick, cap = tiled ? TEX.paint : TEX.brick, capC = tiled ? GREEN : [0.4, 0.4, 0.4], S = TEX.steel;
    wallM.box(x + 0.02, y + 0.02, 0, x + 0.98, y + 0.98, z, skin, c, { b: 0.025 }); lid(x - 0.015, y - 0.015, z - 0.05, x + 1.015, y + 1.015, z + (low ? 0.035 : 0.09), cap, capC, { b: 0.022 }); if (low) return;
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
      } else if (q < 0.6) { wallM.pipe(Q(0.5, 0.95, 0), Q(0.5, 0.95, 0.075), 0.13, S, brass, { n: 18 }); wallM.pipe(Q(0.5, 0.95, 0.04), Q(0.5, 0.95, 0.083), 0.105, TEX.paint, [0.86, 0.84, 0.74], { n: 18, metal: 0, glow: 0.012 }); B(0.492, 0.508, 0.95, 1.035, 0.09, TEX.paint, [0.75, 0.12, 0.08], { b: 0.002 }); wallM.pipe(Q(0.5, 0.11, 0.05), Q(0.5, 0.83, 0.05), 0.022, S, brass, { n: 8 }); } else if (q < 0.72) { extras.push({ m: 'polyp', p: Q(0.3 + r * 0.4, 0.35 + r * 0.5, 0), pitch: 1.57, yaw: d ? 1.57 : 0, s: 0.75 + r * 0.5, glow: '#5fffd8', vis: d ? [x + 0.5, y + 1.3] : [x + 1.3, y + 0.5] }); lights.push({ p: Q(0.5, 0.5, 0.35), c: '#4fe8c8', r: 1.8, i: 0.9 }); } else numbered(x, y, d, tiled ? 'tile' : 'brick');
    }
  };

  // ---------- Head Office: painted plaster, or panelling for people who count ----------
  const GILT = [0.72, 0.56, 0.28], FRAME = [0.36, 0.25, 0.17], SHEETS = [[0.9, 0.88, 0.8], [0.94, 0.86, 0.5], [0.74, 0.86, 0.9], [0.92, 0.7, 0.66]];
  /** Which thing hangs on a stretch of office wall. Never the same one twice in a row, apart from windows and radiators: two ways out side by side look like a mistake. */
  const HUNG = [0.15, 0.28, 0.4, 0.52, 0.6, 0.71, 0.745, 0.8], hung = (x, y, d) => { const at1 = (u, v) => hash(u + d * 31, v, seed + 9), kind = (q) => HUNG.findIndex((t) => q < t), q = at1(x, y), k = kind(q); return k >= 0 && k !== 3 && k !== 5 && k === kind(d ? at1(x - 1, y) : at1(x, y - 1)) ? 0.9 : q; };
  const officeWall = (x, y) => {
    const low = W(x, y) === 2, wood = L(x, y) === 6, z = low ? 0.34 : 1.5, r = hash(x, y, seed), tone = 0.48 + r * 0.05, c = [tone, tone, tone], S = TEX.steel, P = TEX.paint, T = TEX.wood, cap = wood ? T : P, capC = wood ? FRAME : [0.37, 0.385, 0.36];
    wallM.box(x + 0.02, y + 0.02, 0, x + 0.98, y + 0.98, z, wood ? TEX.panelling : TEX.plaster, c, { b: 0.012 }); lid(x - 0.004, y - 0.004, z - 0.04, x + 1.004, y + 1.004, z + (low ? 0.03 : 0.07), cap, capC, { b: 0.014 }); if (low) return;
    for (const d of [0, 1]) {
      if (!(d ? at(x, y + 1) : at(x + 1, y))) continue;
      const B = (a0, a1, z0, z1, dep, layer, col, o) => (d ? wallM.box(x + a0, y + 0.94, z0, x + a1, y + 1 + dep, z1, layer, col, o) : wallM.box(x + 0.94, y + 1 - a1, z0, x + 1 + dep, y + 1 - a0, z1, layer, col, o)), Q = (a, z0, dep) => (d ? [x + a, y + 1 + dep, z0] : [x + 1 + dep, y + 1 - a, z0]), q = wood ? hash(x + d * 31, y, seed + 9) : hung(x, y, d), n = (i) => hash(x * 7 + i, y * 3 + d, 61);
      B(-0.005, 1.005, 0, 0.1, 0.03, cap, wood ? FRAME : [0.2, 0.24, 0.23], { b: 0.012 });
      if (wood) { B(-0.005, 1.005, 0.735, 0.765, 0.026, S, GILT, { metal: 0.9, b: 0.008 }); B(-0.005, 1.005, 1.38, 1.47, 0.045, T, FRAME, { b: 0.018 }); if ((d ? x : y) & 1) B(-0.07, 0.07, 0, 1.47, 0.045, T, [0.42, 0.3, 0.2], { b: 0.014 }); } else B(-0.005, 1.005, 0.61, 0.66, 0.026, P, [0.68, 0.65, 0.56], { b: 0.01 });
      if (busy.has(`${x},${y}`)) continue; // a strip light hangs here
      if (wood) {
        if (q < 0.34) { // a founder
          B(0.24, 0.76, 0.84, 1.33, 0.045, S, GILT, { metal: 0.8, b: 0.016 }); B(0.29, 0.71, 0.89, 1.28, 0.05, P, [0.22, 0.17, 0.13], { b: 0.004 }); wallM.pipe(Q(0.5, 1.13, 0.045), Q(0.5, 1.13, 0.056), 0.075, P, [0.72, 0.56, 0.45], { n: 14, metal: 0 }); B(0.36, 0.64, 0.89, 1.03, 0.055, P, n(1) < 0.5 ? [0.16, 0.17, 0.22] : [0.32, 0.14, 0.13], { b: 0.004 }); B(0.485, 0.515, 0.93, 1.04, 0.06, P, [0.85, 0.82, 0.74], { b: 0.003 }); B(0.42, 0.58, 0.8, 0.825, 0.04, S, GILT, { metal: 1, b: 0.004 });
        } else if (q < 0.58) { wallM.pipe(Q(0.5, 1.06, 0.02), Q(0.5, 1.06, 0.12), 0.02, S, GILT, { n: 8 }); wallM.pipe(Q(0.5, 1.05, 0.12), Q(0.5, 1.2, 0.12), 0.05, P, [1, 0.82, 0.55], { n: 12, r2: 0.075, glow: 0.3, metal: 0 }); lights.push({ p: Q(0.5, 1.2, 0.3), c: '#ffc98a', r: 2.3, i: 1.3 }); } else numbered(x, y, d, 'wood');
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
      } else if (q < 0.8) { wallM.pipe(Q(0.5, 0.36, 0.09), Q(0.5, 0.72, 0.09), 0.066, P, [0.8, 0.17, 0.12], { n: 14, metal: 0 }); wallM.pipe(Q(0.5, 0.72, 0.09), Q(0.5, 0.79, 0.09), 0.066, P, [0.8, 0.17, 0.12], { n: 14, r2: 0.022, metal: 0 }); wallM.pipe(Q(0.5, 0.79, 0.09), Q(0.5, 0.83, 0.09), 0.024, S, DARK, { n: 8 }); wallM.pipe(Q(0.5, 0.82, 0.09), Q(0.6, 0.62, 0.13), 0.013, TEX.rib, [0.1, 0.1, 0.1], { n: 6, metal: 0 }); B(0.38, 0.62, 0.94, 1.18, 0.03, P, [0.78, 0.18, 0.14], { b: 0.003 }); B(0.42, 0.58, 1.04, 1.06, 0.033, P, [0.92, 0.9, 0.84], { b: 0.002 }); } else numbered(x, y, d, 'plaster');
    }
  };

  // ---------- under the Lid: patched tin, works concrete, neon, and junk ----------
  const NEON = [[1, 0.26, 0.56], [0.2, 0.82, 1], [0.42, 1, 0.62], [1, 0.62, 0.18]], NEONS = ['#ff4f9a', '#3fe0ff', '#7dffb0', '#ffb03a'], TINS = [[0.52, 0.5, 0.48], [0.56, 0.5, 0.4], [0.43, 0.5, 0.54], [0.55, 0.43, 0.38], [0.46, 0.51, 0.43]], KETTLE = [0.36, 1, 0.5], WIRE = [0.13, 0.13, 0.14];
  /** Somewhere to draw on a wall. d = 0 faces +x, d = 1 faces +y. a runs along it, dep is how far it sticks out. */
  const face = (x, y, d) => ({ B: (a0, a1, z0, z1, dep, layer, col, o) => (d ? wallM.box(x + a0, y + 0.94, z0, x + a1, y + 1 + dep, z1, layer, col, o) : wallM.box(x + 0.94, y + 1 - a1, z0, x + 1 + dep, y + 1 - a0, z1, layer, col, o)), Q: (a, z, dep) => (d ? [x + a, y + 1 + dep, z] : [x + 1 + dep, y + 1 - a, z]) });
  /** A row of letters nobody can read, in lit tube. Every sign in the slums says something different. */
  const glyphs = (B, a0, a1, z0, z1, dep, c, n, key, up) => {
    const S = TEX.paint, w1 = up ? a1 - a0 : (a1 - a0) / n, h1 = up ? (z1 - z0) / n : z1 - z0, t = 0.017, o = { glow: 0.62, b: 0.003 };
    for (let i = 0; i < n; i++) {
      const u0 = (up ? a0 : a0 + i * w1) + w1 * 0.14, u1 = u0 + w1 * 0.72, v0 = (up ? z1 - (i + 1) * h1 : z0) + h1 * 0.14, v1 = v0 + h1 * 0.72, um = (u0 + u1) / 2, vm = (v0 + v1) / 2, k = floor(hash(key + i * 7, i, 91) * 64) | (i % 2 ? 9 : 18);
      if (k & 1) B(u0, u1, v1 - t, v1, dep, S, c, o); if (k & 2) B(u0, u0 + t, v0, v1, dep, S, c, o); if (k & 4) B(u0, u1, vm - t / 2, vm + t / 2, dep, S, c, o); if (k & 8) B(um - t / 2, um + t / 2, v0, v1, dep, S, c, o); if (k & 16) B(u0, u1, v0, v0 + t, dep, S, c, o); if (k & 32) B(u1 - t, u1, v0, k & 1 ? v1 : vm, dep, S, c, o);
    }
  };
  const shackWall = (x, y) => {
    const low = W(x, y) === 2, hut = (q) => hash(x >> 1, y >> 1, seed + q), z = low ? 0.34 : 1.38 + hut(4) * 0.24, c = TINS[floor(hut(2) * 5)], S = TEX.steel, P = TEX.paint, T = TEX.wood;
    wallM.box(x + 0.02, y + 0.02, 0, x + 0.98, y + 0.98, z, TEX.tin, c, { b: 0.012 });
    if (low) { lid(x - 0.01, y - 0.01, z - 0.04, x + 1.01, y + 1.01, z + 0.025, T, [0.34, 0.29, 0.25], { b: 0.012 }); return; }
    wallM.box(x - 0.02, y - 0.02, z - 0.02, x + 1.13, y + 1.13, z + 0.035, TEX.corrugated, c.map((v) => v * 0.86), { b: 0.01 });
    for (const d of [0, 1]) {
      if (!(d ? at(x, y + 1) : at(x + 1, y))) continue; const { B, Q } = face(x, y, d), q = hash(x + d * 31, y, seed + 9), n = (i) => hash(x * 7 + i, y * 3 + d, 61), odd = (d ? x : y) & 1, hue = floor(n(1) * 4), lamp = (a, zz, dep, col, r, i) => lights.push({ p: Q(a, zz, dep), c: col, r, i });
      B(-0.005, 1.005, 0, 0.07, 0.05, TEX.concrete, [0.4, 0.4, 0.4], { b: 0.012 }); if (odd) B(-0.045, 0.045, 0, z, 0.05, T, [0.36, 0.29, 0.23], { b: 0.01 });
      wallM.pipe(Q(0, z - 0.1, 0.035), Q(0.5, z - 0.15, 0.045), 0.009, P, WIRE, { n: 5, metal: 0 }); wallM.pipe(Q(0.5, z - 0.15, 0.045), Q(1, z - 0.1, 0.035), 0.009, P, WIRE, { n: 5, metal: 0 });
      if (q < 0.17) { // somebody is in
        B(0.16, 0.84, 0.56, 1.14, 0.03, T, [0.3, 0.24, 0.2], { b: 0.008 }); B(0.22, 0.78, 0.62, 1.08, 0.036, P, [1, 0.66, 0.3], { glow: 0.13, b: 0.003 }); B(0.22, 0.44, 0.62, 1.08, 0.041, TEX.cloth, [0.62, 0.3, 0.24], { glow: 0.035, b: 0.003 }); for (const a of [0.36, 0.5, 0.64]) B(a - 0.011, a + 0.011, 0.6, 1.1, 0.055, S, DARK, { b: 0.003, metal: 0.7 }); B(0.1, 0.9, 1.17, 1.2, 0.2, TEX.corrugated, c.map((v) => v * 0.8), { b: 0.006 }); lamp(0.5, 0.85, 0.35, '#ffb060', 2.3, 1.25);
      } else if (q < 0.35) { // a sign over a door that is shut
        const col = NEON[hue]; B(0.2, 0.8, 0.02, 0.86, 0.02, S, [0.32, 0.33, 0.34], { b: 0.008 }); for (let i = 0; i < 6; i++) B(0.23, 0.77, 0.06 + i * 0.13, 0.16 + i * 0.13, 0.034, S, [0.36, 0.34, 0.33], { b: 0.01 }); B(0.06, 0.94, 0.94, 1.27, 0.07, S, [0.16, 0.16, 0.18], { b: 0.012 }); B(0.085, 0.915, 0.965, 1.245, 0.076, P, col.map((v) => v * 0.32), { glow: 0.02, b: 0.003 }); glyphs(B, 0.11, 0.89, 0.985, 1.225, 0.092, col, 4, x * 13 + y, false); lamp(0.5, 1.08, 0.4, NEONS[hue], 3, 2.3);
      } else if (q < 0.47) { // one that hangs out over the street
        const col = NEON[hue], U = (z0, z1, d0, d1, w, l, cc, o) => (d ? wallM.box(x + 0.5 - w, y + 1 + d0, z0, x + 0.5 + w, y + 1 + d1, z1, l, cc, o) : wallM.box(x + 1 + d0, y + 0.5 - w, z0, x + 1 + d1, y + 0.5 + w, z1, l, cc, o)); U(1.27, 1.3, -0.04, 0.36, 0.012, S, DARK, { b: 0.004 }); U(0.52, 1.28, 0.05, 0.33, 0.045, S, [0.16, 0.16, 0.18], { b: 0.01 }); U(0.545, 1.255, 0.07, 0.31, 0.05, P, col.map((v) => v * 0.34), { glow: 0.022, b: 0.003 });
        for (let i = 0; i < 3; i++) { const z0 = 1.035 - i * 0.23, k = floor(n(i + 4) * 8), o = { glow: 0.62, b: 0.003 }, up = (e, a, b) => U(z0 + a, z0 + b, e, e + 0.02, 0.06, P, col, o), bar = (z1, a, b) => U(z0 + z1, z0 + z1 + 0.02, a, b, 0.06, P, col, o); if (k !== 3) bar(0.15, 0.1, 0.28); if (k & 1) up(0.1, 0, 0.17); if (k & 2) up(0.26, 0, 0.17); if (!(k & 1)) up(0.18, 0, 0.17); if (k & 4) bar(0.075, 0.1, 0.28); if (k % 3 === 0) bar(0, 0.1, 0.28); } lamp(0.5, 0.9, 0.45, NEONS[hue], 2.8, 2);
      } else if (q < 0.58) { // whatever keeps the place cool
        B(0.18, 0.74, 0.66, 1.08, 0.2, P, [0.55, 0.54, 0.5], { b: 0.016 }); wallM.pipe(Q(0.46, 0.87, 0.19), Q(0.46, 0.87, 0.212), 0.165, S, DARK, { n: 18 }); for (let i = 0; i < 4; i++) { const a = i * 0.785 + n(2); wallM.pipe(Q(0.46 - Math.cos(a) * 0.14, 0.87 - Math.sin(a) * 0.14, 0.216), Q(0.46 + Math.cos(a) * 0.14, 0.87 + Math.sin(a) * 0.14, 0.216), 0.008, S, STEEL, { n: 4 }); } wallM.pipe(Q(0.62, 0.68, 0.1), Q(0.66, 0.02, 0.07), 0.016, P, WIRE, { n: 6, metal: 0 }); extras.push({ drip: Q(0.3, 0.64, 0.14) }); for (const a of [0.24, 0.68]) B(a - 0.015, a + 0.015, 0.5, 0.67, 0.16, S, DARK, { b: 0.004 });
      } else if (q < 0.7) { // posters, mostly from the company
        for (let i = 0; i < 3; i++) { const a = 0.1 + i * 0.29 + n(i) * 0.04, b = 0.5 + n(i + 5) * 0.22, k = n(i + 9), col = k < 0.3 ? [0.62, 0.2, 0.17] : k < 0.55 ? [0.2, 0.38, 0.46] : k < 0.8 ? [0.72, 0.66, 0.5] : [0.66, 0.47, 0.14]; B(a, a + 0.23, b, b + 0.36, 0.012 + i * 0.002, P, col, { b: 0.002 }); B(a + 0.03, a + 0.2, b + 0.04, b + 0.09, 0.016 + i * 0.002, P, [0.82, 0.78, 0.66], { b: 0.001 }); if (k < 0.55) wallM.pipe(Q(a + 0.115, b + 0.22, 0.01 + i * 0.002), Q(a + 0.115, b + 0.22, 0.018 + i * 0.002), 0.07, P, [0.84, 0.76, 0.56], { n: 14, metal: 0 }); }
      } else if (q < 0.8) { // washing
        wallM.pipe(Q(0.02, 1.2, 0.03), Q(0.98, 1.16, 0.2), 0.006, P, WIRE, { n: 4, metal: 0 }); for (let i = 0; i < 4; i++) { const a = 0.12 + i * 0.21, l = 0.24 + n(i) * 0.24, col = [[0.55, 0.52, 0.46], [0.24, 0.36, 0.46], [0.56, 0.24, 0.2], [0.48, 0.42, 0.24]][floor(n(i + 3) * 4)], dep = 0.05 + a * 0.16; d ? wallM.box(x + a, y + 1 + dep, 1.19 - l, x + a + 0.16, y + 1.014 + dep, 1.19, TEX.cloth, col, { b: 0.003 }) : wallM.box(x + 1 + dep, y + 1 - a - 0.16, 1.19 - l, x + 1.014 + dep, y + 1 - a, 1.19, TEX.cloth, col, { b: 0.003 }); }
      } else if (q < 0.9) { wallM.pipe(Q(0.7, 0, 0.08), Q(0.7, z - 0.05, 0.08), 0.05, S, [0.44, 0.36, 0.3], { n: 10 }); wallM.pipe(Q(0.7, 0.5, 0.08), Q(0.7, 0.56, 0.08), 0.068, S, DARK, { n: 10 }); B(0.16, 0.5, 0.62, 1.06, 0.09, P, [0.42, 0.45, 0.4], { b: 0.012 }); for (let i = 0; i < 3; i++) { wallM.pipe(Q(0.24 + i * 0.09, 0.97, 0.08), Q(0.24 + i * 0.09, 0.97, 0.1), 0.03, P, [0.75, 0.74, 0.66], { n: 10, metal: 0 }); wallM.pipe(Q(0.24 + i * 0.09, 1.06, 0.05), Q(0.2 + i * 0.13, z - 0.08, 0.04), 0.008, P, WIRE, { n: 4, metal: 0 }); } B(0.2, 0.24, 0.68, 0.72, 0.1, P, [1, 0.3, 0.16], { glow: 0.6, b: 0.003 }); if (n(3) < 0.45) extras.push({ smoke: Q(0.7, 0.62, 0.16) }); } else numbered(x, y, d, 'tin');
    }
  };
  /** Company walls. Every stretch along one line shares the same pipes, so they run from room to room. */
  const worksWall = (x, y) => {
    const low = W(x, y) === 2, z = low ? 0.34 : 1.5, tone = 0.47 + hash(x, y, seed) * 0.05, c = [tone, tone, tone * 1.01], S = TEX.steel, P = TEX.paint, AM = [0.7, 0.46, 0.1];
    wallM.box(x + 0.02, y + 0.02, 0, x + 0.98, y + 0.98, z, TEX.concrete, c, { b: 0.018 }); lid(x - 0.015, y - 0.015, z - 0.05, x + 1.015, y + 1.015, z + (low ? 0.03 : 0.08), low ? TEX.concrete : S, low ? [0.42, 0.42, 0.42] : DARK, { metal: low ? 0 : 0.7, b: 0.016 }); if (low) return;
    for (const d of [0, 1]) {
      if (!(d ? at(x, y + 1) : at(x + 1, y))) continue; const { B, Q } = face(x, y, d), u = d ? x : y, line = hash(d ? y : x, d * 3 + 1, seed + 70), q = hash(x + d * 31, y, seed + 9), n = (i) => hash(x * 7 + i, y * 3 + d, 61), odd = u & 1;
      B(-0.005, 1.005, 0, 0.12, 0.05, TEX.concrete, [0.36, 0.36, 0.36], { b: 0.014 }); if (odd) B(-0.1, 0.1, 0, z + 0.02, 0.09, TEX.concrete, c.map((v) => v * 0.94), { b: 0.02 });
      if (line < 0.62) { // it goes all the way down, and it is warm
        const hot = line < 0.4, zz = 1.12, col = hot ? [0.26, 0.36, 0.31] : [0.44, 0.35, 0.3]; wallM.pipe(Q(0, zz, 0.13), Q(1, zz, 0.13), 0.1, S, col, { n: 14 }); wallM.pipe(Q(0, zz - 0.2, 0.08), Q(1, zz - 0.2, 0.08), 0.04, S, [0.4, 0.42, 0.44], { n: 8 }); for (const a of [0.05, 0.55]) wallM.pipe(Q(a, zz, 0.13), Q(a + 0.05, zz, 0.13), 0.124, S, DARK, { n: 14 });
        if (hot && u % 3 === 0) { wallM.pipe(Q(0.2, zz, 0.13), Q(0.46, zz, 0.13), 0.106, P, KETTLE, { n: 14, glow: 0.2, metal: 0 }); for (const a of [0.19, 0.32, 0.45]) wallM.pipe(Q(a, zz, 0.13), Q(a + 0.02, zz, 0.13), 0.112, S, DARK, { n: 14 }); lights.push({ p: Q(0.33, zz - 0.06, 0.5), c: '#6dff9a', r: 2.8, i: 1.25 }); }
      }
      if (q < 0.09) { // which way is down
        B(0.1, 0.9, 0.36, 0.7, 0.05, S, [0.13, 0.14, 0.14], { b: 0.01 }); glyphs(B, 0.13, 0.66, 0.42, 0.64, 0.062, KETTLE, 4, x * 5 + y * 3, false); B(0.755, 0.785, 0.42, 0.64, 0.062, P, KETTLE, { glow: 0.6, b: 0.003 }); for (let i = 0; i < 3; i++) B(0.77 - 0.075 + i * 0.022, 0.77 + 0.075 - i * 0.022, 0.475 - i * 0.022, 0.49 - i * 0.022, 0.062, P, KETTLE, { glow: 0.6, b: 0.003 }); lights.push({ p: Q(0.5, 0.52, 0.4), c: '#6dff9a', r: 2.2, i: 1.1 });
      } else if (q < 0.24) { B(0.2, 0.8, 0.22, 0.74, 0.03, S, DARK, { metal: 0.7, b: 0.01 }); for (let i = 0; i < 6; i++) B(0.25, 0.75, 0.27 + i * 0.075, 0.305 + i * 0.075, 0.05, S, [0.3, 0.31, 0.32], { b: 0.008 }); if (n(1) < 0.5) extras.push({ smoke: Q(0.5, 0.5, 0.14) }); } else if (q < 0.4) { // a bulkhead light
        B(0.3, 0.7, 0.66, 0.8, 0.07, S, DARK, { b: 0.012 }); B(0.34, 0.66, 0.69, 0.77, 0.085, P, [1, 0.72, 0.4], { glow: 0.55, b: 0.008 }); lights.push({ p: Q(0.5, 0.7, 0.35), c: '#ffb264', r: 2.8, i: 1.9 });
      } else if (q < 0.52) { wallM.pipe(Q(0.36, 0, 0.09), Q(0.36, 0.86, 0.09), 0.055, S, [0.44, 0.35, 0.3], { n: 10 }); wallM.pipe(Q(0.36, 0.44, 0.09), Q(0.36, 0.44, 0.2), 0.02, S, STEEL, { n: 6 }); wallM.pipe(Q(0.36, 0.44, 0.185), Q(0.36, 0.44, 0.205), 0.095, P, [0.7, 0.2, 0.13], { n: 14, metal: 0 }); extras.push({ drip: Q(0.36, 0.8, 0.17) }); } else if (q > 0.7) numbered(x, y, d, 'works');
    }
  };
  /** The Kettle: white tile to the waist, green enamel above, copper on everything, and a word of advice wherever there was room for one. */
  const kettleWall = (x, y) => {
    const low = W(x, y) === 2, z = low ? 0.34 : 1.5, r = hash(x, y, seed), S = TEX.steel, P = TEX.paint, COP = [0.72, 0.42, 0.26], ENA = [0.2, 0.42, 0.32], ENB = [0.13, 0.28, 0.21], TIL = [0.74, 0.76, 0.72], HAZ = [0.86, 0.66, 0.14], tone = 0.96 + r * 0.06;
    wallM.box(x + 0.02, y + 0.02, 0, x + 0.98, y + 0.98, low ? z : 0.7, TEX.glaze, TIL.map((v) => v * tone), { b: 0.012 }); lid(x - 0.008, y - 0.008, z - 0.05, x + 1.008, y + 1.008, z + (low ? 0.03 : 0.07), P, low ? ENB : [0.1, 0.19, 0.15], { b: 0.016 }); if (low) return;
    wallM.box(x + 0.02, y + 0.02, 0.68, x + 0.98, y + 0.98, z, P, ENA.map((v) => v * tone), { b: 0.012 });
    for (const d of [0, 1]) {
      if (!(d ? at(x, y + 1) : at(x + 1, y))) continue; const { B, Q } = face(x, y, d), u = d ? x : y, line = hash(d ? y : x, d * 3 + 1, seed + 70), q = hash(x + d * 31, y, seed + 9), n = (i) => hash(x * 7 + i, y * 3 + d, 61), odd = u & 1;
      B(-0.005, 1.005, 0, 0.1, 0.045, P, ENB, { b: 0.014 }); B(-0.005, 1.005, 0.665, 0.715, 0.03, S, COP, { metal: 0.9, b: 0.01 }); B(-0.005, 1.005, 1.36, 1.45, 0.04, P, ENB, { b: 0.014 }); B(-0.005, 1.005, 1.49, 1.55, 0.03, S, COP, { metal: 0.9, b: 0.012 }); if (odd) { B(-0.075, 0.075, 0, z + 0.03, 0.075, P, ENB, { b: 0.02 }); for (const k of [0.2, 0.9, 1.28]) wallM.pipe(Q(0, k, 0.07), Q(0, k, 0.09), 0.024, S, COP, { n: 8 }); }
      const busyHere = busy.has(`${x + (d ? 0 : 1)},${y + (d ? 1 : 0)}`); if (line < 0.72) { // the big main, on its way in. It is what everything upstairs runs on
        const zz = 1.2; wallM.pipe(Q(0, zz, 0.13), Q(1, zz, 0.13), 0.1, P, [0.22, 0.5, 0.34], { n: 16, metal: 0.1 }); for (const a of [0.02, 0.52]) wallM.pipe(Q(a, zz, 0.13), Q(a + 0.05, zz, 0.13), 0.122, S, COP, { n: 16 });
        if (u % 3 === 0) { wallM.pipe(Q(0.17, zz, 0.13), Q(0.43, zz, 0.13), 0.106, P, KETTLE, { n: 16, glow: 0.24, metal: 0 }); for (const a of [0.16, 0.29, 0.42]) wallM.pipe(Q(a, zz, 0.13), Q(a + 0.018, zz, 0.13), 0.112, S, COP, { n: 16 }); lights.push({ p: Q(0.3, zz - 0.06, 0.5), c: '#6dff9a', r: 2.9, i: 1.3, main: 1 }); }
      } else { wallM.pipe(Q(0, 1.24, 0.07), Q(1, 1.24, 0.07), 0.045, S, COP, { n: 12 }); wallM.pipe(Q(0, 1.12, 0.06), Q(1, 1.12, 0.06), 0.03, S, COP, { n: 10 }); }
      if (busyHere) continue; if (q < 0.15) { // a way to look at the fire
        wallM.pipe(Q(0.5, 0.88, 0.0), Q(0.5, 0.88, 0.075), 0.17, S, COP, { n: 20 }); wallM.pipe(Q(0.5, 0.88, 0.03), Q(0.5, 0.88, 0.084), 0.125, P, [1, 0.52, 0.16], { n: 20, glow: 0.3, metal: 0 }); for (let i = 0; i < 6; i++) { const a = i * 1.047; wallM.pipe(Q(0.5 + Math.cos(a) * 0.148, 0.88 + Math.sin(a) * 0.148, 0.06), Q(0.5 + Math.cos(a) * 0.148, 0.88 + Math.sin(a) * 0.148, 0.09), 0.014, S, DARK, { n: 6 }); } lights.push({ p: Q(0.5, 0.85, 0.35), c: '#ff9a4c', r: 2.6, i: 1.7 });
      } else if (q < 0.37) { // advice. All of it is in the same handwriting
        const m = 1 + floor(n(1) * 3); for (let i = 0; i < m; i++) { const a = 0.5 - m * 0.14 + i * 0.29 + n(i + 2) * 0.03, zz = 0.76 + n(i + 5) * 0.05, col = [HAZ, [0.16, 0.5, 0.32], [0.74, 0.17, 0.12], [0.2, 0.38, 0.62]][floor(n(i + 8) * 4)]; B(a, a + 0.24, zz, zz + 0.28, 0.02, P, [0.9, 0.9, 0.86], { b: 0.004 }); B(a + 0.012, a + 0.228, zz + 0.2, zz + 0.268, 0.025, P, col, { b: 0.002 }); for (let k = 0; k < 4; k++) B(a + 0.03, a + 0.13 + n(i * 5 + k + 12) * 0.08, zz + 0.155 - k * 0.036, zz + 0.167 - k * 0.036, 0.024, P, [0.1, 0.1, 0.11], { b: 0.001 }); }
      } else if (q < 0.5) { for (const [a, k] of [[0.3, 0.88], [0.64, 0.92]]) { wallM.pipe(Q(a, k, 0), Q(a, k, 0.07), 0.105, S, COP, { n: 18 }); wallM.pipe(Q(a, k, 0.04), Q(a, k, 0.078), 0.085, P, [0.92, 0.9, 0.82], { n: 18, metal: 0, glow: 0.02 }); const t = 0.5 + n(3 + a * 9) * 2; wallM.pipe(Q(a, k, 0.084), Q(a + Math.cos(t) * 0.062, k + Math.sin(t) * 0.062, 0.084), 0.006, P, [0.75, 0.12, 0.08], { n: 5, metal: 0 }); wallM.pipe(Q(a, k - 0.1, 0.05), Q(a, 0.1, 0.05), 0.02, S, COP, { n: 8 }); } } else if (q < 0.6) { // a wheel nobody is to touch
        wallM.pipe(Q(0.5, 0.1, 0.08), Q(0.5, 1.12, 0.08), 0.05, P, ENB, { n: 12, metal: 0.1 }); wallM.pipe(Q(0.5, 0.86, 0.08), Q(0.5, 0.86, 0.19), 0.02, S, STEEL, { n: 8 }); wallM.pipe(Q(0.5, 0.86, 0.175), Q(0.5, 0.86, 0.195), 0.11, P, [0.76, 0.19, 0.13], { n: 18, metal: 0 }); wallM.pipe(Q(0.5, 0.86, 0.19), Q(0.5, 0.86, 0.206), 0.04, S, COP, { n: 10 }); if (n(1) < 0.4) extras.push({ smoke: Q(0.5, 1.0, 0.2) }); } else if (q < 0.68) { B(0.28, 0.72, 0.76, 0.88, 0.06, S, DARK, { b: 0.012 }); B(0.31, 0.69, 0.785, 0.855, 0.072, P, [1, 0.86, 0.64], { glow: 0.5, b: 0.008 }); lights.push({ p: Q(0.5, 0.82, 0.35), c: '#ffe0b0', r: 2.8, i: 1.7 }); } else numbered(x, y, d, 'enamel');
    }
  };
  /** Things sticking out of the junk heaps, which are shaped like rock. */
  const poke = (x, y) => {
    const low = W(x, y) === 2, n = (i) => hash(x * 9 + i, y * 5 + 1, seed + 33), P = TEX.paint, S = TEX.steel;
    for (let i = 0; i < (low ? 2 : 4); i++) {
      const d = at(x + 1, y) && (n(i) < 0.5 || !at(x, y + 1)) ? 0 : 1, a = 0.1 + n(i + 7) * 0.8, z = low ? 0.05 + n(i + 13) * 0.14 : 0.05 + n(i + 13) * 1.05, k = n(i + 19), s = 0.1 + n(i + 23) * 0.13, X = low ? x + a : d ? x + a : x + 0.93, Y = low ? y + n(i + 29) : d ? y + 0.93 : y + a, col = [[0.5, 0.36, 0.28], [0.42, 0.47, 0.5], [0.56, 0.48, 0.3], [0.3, 0.42, 0.42], [0.55, 0.53, 0.48]][floor(n(i + 31) * 5)];
      if (k < 0.34) wallM.box(X - s, Y - s * 0.9, z - s * 0.7, X + s, Y + s, z + s * 0.8, k < 0.17 ? TEX.tin : TEX.corrugated, col, { b: 0.016, ao: 0.9 }); else if (k < 0.62) { const dz = n(i + 37) * 0.4 - 0.1, l = 0.24 + n(i + 41) * 0.26, t = (n(i + 43) - 0.5) * 0.7; wallM.pipe([X - (d ? t : 0.2), Y - (d ? 0.2 : t), z], [X + (d ? t : l), Y + (d ? l : t), z + dz], 0.022 + n(i + 47) * 0.03, S, k < 0.5 ? [0.46, 0.3, 0.22] : STEEL, { n: 8 }); } else if (k < 0.82) { const f = d ? [0, 1] : [1, 0], r = 0.13 + n(i + 53) * 0.05; wallM.pipe([X, Y, z], [X + f[0] * 0.13, Y + f[1] * 0.13, z + 0.03], r, P, [0.16, 0.16, 0.17], { n: 16, metal: 0 }); wallM.pipe([X + f[0] * 0.12, Y + f[1] * 0.12, z + 0.03], [X + f[0] * 0.137, Y + f[1] * 0.137, z + 0.034], r * 0.55, S, [0.3, 0.27, 0.25], { n: 12 }); } else if (!low) { // a screen that still works
        const f = d ? 1 : 0, q = NEON[1]; wallM.box(X - (f ? s : 0.12), Y - (f ? 0.12 : s), z, X + (f ? s : 0.12), Y + (f ? 0.12 : s), z + s * 1.5, P, [0.34, 0.33, 0.3], { b: 0.016 }); if (n(i + 59) < 0.4) { const g = s * 0.72; f ? wallM.box(X - g, Y + 0.1, z + 0.04, X + g, Y + 0.127, z + s * 1.3, P, q, { glow: 0.1, b: 0.004 }) : wallM.box(X + 0.1, Y - g, z + 0.04, X + 0.127, Y + g, z + s * 1.3, P, q, { glow: 0.1, b: 0.004 }); lights.push({ p: [X + (f ? 0 : 0.4), Y + (f ? 0.4 : 0), z + s], c: '#6fd8ff', r: 1.9, i: 0.8 }); }
      }
    }
  };
  /** Shacks on top of shacks, seen over the wall. They stand only where they cannot hide any floor. */
  const roofs = (x, y) => {
    if (hash(x >> 1, y >> 1, seed + 60) > 0.7) return; const n = (i) => hash(x * 3 + i, y * 11, seed + 61), h1 = min(H[g(x, y)] * 1.05, 1.3 + n(0) * 1.0), z = max(0.5, h1), c = TINS[floor(hash(x >> 1, y >> 1, seed + 62) * 5)], S = TEX.steel, P = TEX.paint, vis = town ? 0.8 : 1;
    wallM.box(x + 0.03, y + 0.03, 0, x + 0.97, y + 0.97, z, TEX.tin, c, { b: 0.012, vis }); wallM.box(x - 0.05, y - 0.05, z - 0.01, x + 1.07, y + 1.07, z + 0.04, TEX.corrugated, c.map((v) => v * 0.8), { b: 0.01, vis });
    if (z > 1.5 && n(1) < 0.5) for (const d of [0, 1]) if (n(2 + d) < 0.6) { const { B, Q } = face(x, y, d), w = n(4 + d) < 0.7 ? [1, 0.64, 0.3] : [0.4, 0.84, 1]; B(0.3, 0.7, z - 0.42, z - 0.12, 0.0, P, w, { glow: 0.16, b: 0.003, vis }); lights.push({ p: Q(0.5, z - 0.25, 0.4), c: w[2] > 0.5 ? '#6fd8ff' : '#ffb060', r: 1.8, i: 0.7 }); }
    const k = n(8); if (k < 0.2) { wallM.pipe([x + 0.5, y + 0.5, z], [x + 0.5, y + 0.5, z + 0.5], 0.27, TEX.corrugated, [0.5, 0.45, 0.4], { n: 16, vis }); wallM.pipe([x + 0.5, y + 0.5, z + 0.5], [x + 0.5, y + 0.5, z + 0.62], 0.29, S, DARK, { n: 16, r2: 0.05, vis }); } else if (k < 0.36) { wallM.pipe([x + 0.4, y + 0.6, z], [x + 0.4, y + 0.6, z + 0.8], 0.014, S, STEEL, { n: 5, vis }); for (let i = 0; i < 3; i++) wallM.pipe([x + 0.24 + i * 0.03, y + 0.6, z + 0.46 + i * 0.13], [x + 0.56 - i * 0.03, y + 0.6, z + 0.46 + i * 0.13], 0.009, S, STEEL, { n: 4, vis }); } else if (k < 0.5) { wallM.pipe([x + 0.6, y + 0.4, z], [x + 0.6, y + 0.4, z + 0.42], 0.07, S, [0.42, 0.36, 0.32], { n: 10, vis }); if (!town) extras.push({ smoke: [x + 0.6, y + 0.4, z + 0.5] }); } else if (k < 0.62) wallM.box(x + 0.2, y + 0.25, z, x + 0.7, y + 0.7, z + 0.26, P, [0.5, 0.5, 0.47], { b: 0.02, vis });
  };
  /** One leg of the Lid. It goes up out of sight, so it only stands where there is nothing behind it. */
  const leg = (x, y, z, n) => {
    const S = TEX.steel, P = TEX.paint, C = TEX.concrete, up = [0.5, 0.5, 0.5]; wallM.box(x - 0.15, y - 0.15, 0, x + 2.15, y + 2.15, 0.7, C, [0.42, 0.42, 0.42], { b: 0.06 }); wallM.box(x + 0.1, y + 0.1, 0, x + 1.9, y + 1.9, z, C, up, { b: 0.05 }); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) wallM.box(x + 0.02 + a * 1.66, y + 0.02 + b * 1.66, 0, x + 0.3 + a * 1.66, y + 0.3 + b * 1.66, z, S, [0.36, 0.33, 0.31], { metal: 0.6, b: 0.02 });
    for (let k = 1.7; k < z; k += 1.15) wallM.box(x, y, k, x + 2, y + 2, k + 0.14, S, [0.38, 0.34, 0.31], { metal: 0.6, b: 0.02 });
    for (const d of [0, 1]) { const { B, Q } = face(x + (d ? 0 : 1), y + (d ? 1 : 0), d), w = d ? 0.5 : -0.5; for (let i = 0; i < 6; i++) B(w - 0.55 + i * 0.19, w - 0.45 + i * 0.19, 0.98, 1.16, -0.06, P, [0.75, 0.5, 0.1], { b: 0.003 }); // its number
      if (z > 2.9) digits(B, n, w, 1.95, 0.8, -0.07, [0.74, 0.72, 0.64], { b: 0.004 });
      wallM.pipe(Q(w + 0.66, 0.7, -0.02), Q(w + 0.66, z, -0.02), 0.06, S, [0.3, 0.38, 0.33], { n: 10 }); }
    const top = min(z - 0.2, 3.25); wallM.box(x + 1.86, y + 1.86, top, x + 1.98, y + 1.98, top + 0.12, P, [1, 0.24, 0.14], { glow: 0.9, b: 0.01 }); lights.push({ p: [x + 2.2, y + 2.2, top], c: '#ff4a30', r: 2.6, i: 1.4, blink: 1 });
  };
  /** A cable across a street, with a few lanterns on it. */
  const cable = (a, b, sag, lit) => {
    const n = 7, P = (t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t) - Math.sin(t * Math.PI) * sag]; for (let i = 0; i < n; i++) wallM.pipe(P(i / n), P((i + 1) / n), 0.009, TEX.paint, WIRE, { n: 4, metal: 0 });
    for (let i = 0; i < lit; i++) { const t = (i + 0.7) / (lit + 0.4), p = P(t), k = hash(floor(a[0] * 3) + i, floor(a[1] * 3), 71), c = k < 0.62 ? [1, 0.5, 0.16] : k < 0.84 ? [1, 0.24, 0.2] : [1, 0.8, 0.44]; wallM.pipe([p[0], p[1], p[2]], [p[0], p[1], p[2] - 0.05], 0.007, TEX.paint, WIRE, { n: 4, metal: 0 }); wallM.pipe([p[0], p[1], p[2] - 0.05], [p[0], p[1], p[2] - 0.12], 0.045, TEX.paint, c, { n: 10, r2: 0.078, glow: 0.3, metal: 0 }); wallM.pipe([p[0], p[1], p[2] - 0.12], [p[0], p[1], p[2] - 0.2], 0.078, TEX.paint, c, { n: 10, r2: 0.045, glow: 0.3, metal: 0 }); wallM.pipe([p[0], p[1], p[2] - 0.2], [p[0], p[1], p[2] - 0.225], 0.03, TEX.steel, DARK, { n: 8 }); lights.push({ p: [p[0], p[1], p[2] - 0.2], c: k < 0.62 ? '#ff9a4a' : k < 0.84 ? '#ff5a44' : '#ffd08a', r: 2.9, i: 1.35 }); }
  };

  /** What has been put on top of a building in town since: another floor, a tank, and a sign that costs more than the shop makes. */
  const upstairs = (x0, y0, x1, y1, z, style) => {
    const S = TEX.steel, P = TEX.paint, m = wallM, n = (i) => hash(x0 * 5 + i, y0, 73), c = [[0.46, 0.5, 0.52], [0.55, 0.49, 0.4], [0.45, 0.5, 0.43]][style], ax = x0 + 0.25, ay = y0 + 0.2, bx = x1 - (x1 - x0 > 3 ? 1.7 : 0.75), by = y1 - (y1 - y0 > 3 ? 1.6 : 0.7), top = z + 0.92, hue = [3, 1, 0][style], col = NEON[hue];
    m.box(ax, ay, z, bx, by, top, TEX.tin, c, { b: 0.014 }); m.box(ax - 0.1, ay - 0.1, top, bx + 0.16, by + 0.16, top + 0.05, TEX.corrugated, c.map((v) => v * 0.82), { b: 0.01 });
    for (let a = ax + 0.25; a < bx - 0.4; a += 0.85) { m.box(a, by - 0.02, z + 0.3, a + 0.46, by + 0.02, z + 0.7, P, n(a) < 0.6 ? [1, 0.66, 0.3] : [0.42, 0.82, 1], { glow: 0.15, b: 0.003 }); m.box(a + 0.215, by, z + 0.28, a + 0.245, by + 0.035, z + 0.72, S, DARK, { b: 0.003 }); }
    for (let b = ay + 0.25; b < by - 0.4; b += 0.85) { m.box(bx - 0.02, b, z + 0.3, bx + 0.02, b + 0.46, z + 0.7, P, n(b) < 0.7 ? [1, 0.66, 0.3] : [0.42, 0.82, 1], { glow: 0.15, b: 0.003 }); m.box(bx, b + 0.215, z + 0.28, bx + 0.035, b + 0.245, z + 0.72, S, DARK, { b: 0.003 }); }
    for (const [p, q] of [[[ax, y1 - 0.12], [x1 - 0.12, y1 - 0.12]], [[x1 - 0.12, ay], [x1 - 0.12, y1 - 0.12]]]) { m.pipe([...p, z + 0.34], [...q, z + 0.34], 0.016, S, STEEL, { n: 6 }); const l = hypot(q[0] - p[0], q[1] - p[1]); for (let i = 0; i <= l; i += 0.6) { const t = min(1, i / l); m.pipe([mix(p[0], q[0], t), mix(p[1], q[1], t), z], [mix(p[0], q[0], t), mix(p[1], q[1], t), z + 0.34], 0.013, S, DARK, { n: 5 }); } } // a rail, for the look of it
    m.pipe([ax + 0.5, ay + 0.5, top + 0.05], [ax + 0.5, ay + 0.5, top + 0.6], 0.32, TEX.corrugated, [0.5, 0.45, 0.4], { n: 18 }); m.pipe([ax + 0.5, ay + 0.5, top + 0.6], [ax + 0.5, ay + 0.5, top + 0.76], 0.35, S, DARK, { n: 18, r2: 0.05 }); m.pipe([bx - 0.2, ay + 0.3, top], [bx - 0.2, ay + 0.3, top + 1], 0.016, S, STEEL, { n: 5 }); for (let i = 0; i < 4; i++) m.pipe([bx - 0.42 + i * 0.03, ay + 0.3, top + 0.5 + i * 0.14], [bx + 0.02 - i * 0.03, ay + 0.3, top + 0.5 + i * 0.14], 0.01, S, STEEL, { n: 4 });
    m.pipe([x1 - 0.5, y0 + 0.45, z], [x1 - 0.5, y0 + 0.45, z + 0.5], 0.08, S, [0.44, 0.37, 0.32], { n: 10 }); extras.push({ smoke: [x1 - 0.5, y0 + 0.45, z + 0.6] });
    // Over the shop, along the front
    const w = min(2.1, x1 - x0 - 0.5), a0 = (x0 + x1) / 2 - w / 2, B = (a, b, c0, c1, dep, l, cc, q) => m.box(a0 + a, y1 - 0.02, c0, a0 + b, y1 + 0.06 + dep, c1, l, cc, q), z0 = z - 0.3; B(0, w, z0, z0 + 0.5, 0.04, S, [0.15, 0.15, 0.17], { b: 0.016 }); B(0.04, w - 0.04, z0 + 0.04, z0 + 0.46, 0.05, P, col.map((v) => v * 0.3), { glow: 0.018, b: 0.004 }); glyphs(B, 0.1, w - 0.1, z0 + 0.09, z0 + 0.41, 0.07, col, floor(w * 2.6), x0 * 7 + y0, false); lights.push({ p: [(x0 + x1) / 2, y1 + 0.6, z0 + 0.2], c: NEONS[hue], r: 3.6, i: 2.6 });
    // and one down the corner
    const V = (c0, c1, d0, d1, t, l, cc, q) => m.box(x1 + d0, y1 - 0.5 - t, c0, x1 + d1, y1 - 0.5 + t, c1, l, cc, q), h2 = (hue + 2) % 4, col2 = NEON[h2]; V(0.5, z + 0.5, 0.06, 0.44, 0.05, S, [0.15, 0.15, 0.17], { b: 0.012 }); V(0.54, z + 0.46, 0.09, 0.41, 0.056, P, col2.map((v) => v * 0.3), { glow: 0.02, b: 0.003 }); for (let i = 0; i < 5; i++) { const u = z + 0.2 - i * 0.27, k = floor(n(i + 11) * 8), o = { glow: 0.62, b: 0.003 }; V(u + 0.17, u + 0.194, 0.13, 0.37, 0.066, P, col2, o); if (k & 1) V(u, u + 0.194, 0.13, 0.154, 0.066, P, col2, o); else V(u, u + 0.194, 0.24, 0.264, 0.066, P, col2, o); if (k & 2) V(u, u + 0.194, 0.346, 0.37, 0.066, P, col2, o); if (k & 4) V(u + 0.085, u + 0.109, 0.13, 0.37, 0.066, P, col2, o); } lights.push({ p: [x1 + 0.7, y1 - 0.4, 1], c: NEONS[h2], r: 2.9, i: 1.8 });
  };
  // ---------- town buildings ----------
  const building = (x0, y0, x1, y1, style) => {
    const Z = [1.5, 1.42, 1.62][style], skin = slum ? [TEX.tin, TEX.concrete, TEX.tin][style] : [TEX.corrugated, TEX.panel, TEX.corrugated][style], col = slum ? [[0.55, 0.5, 0.42], [0.48, 0.5, 0.5], [0.53, 0.44, 0.42]][style] : [[0.62, 0.52, 0.36], [0.46, 0.54, 0.6], [0.66, 0.42, 0.3]][style], trim = [[0.36, 0.33, 0.28], [0.34, 0.38, 0.42], [0.36, 0.27, 0.23]][style], w0 = x1 - x0, d0 = y1 - y0, S = TEX.steel, m = wallM;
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
    if (slum) { upstairs(x0, y0, x1, y1, Z + 0.1, style); return; }
    // Rooftop clutter
    const R = Z + 0.12, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    m.box(cx - 0.75, cy - 0.35, R, cx - 0.1, cy + 0.3, R + 0.34, TEX.panel, [0.52, 0.54, 0.54], { b: 0.03 }); m.pipe([cx - 0.42, cy, R + 0.34], [cx - 0.42, cy, R + 0.4], 0.22, S, DARK, { n: 16 });
    m.pipe([cx + 0.55, cy - 0.5, R], [cx + 0.55, cy - 0.5, R + 0.62], 0.08, S, [0.5, 0.45, 0.4], { n: 12 }); m.pipe([cx + 0.55, cy - 0.5, R + 0.6], [cx + 0.55, cy - 0.5, R + 0.68], 0.13, S, DARK, { n: 12, r2: 0.05 }); extras.push({ smoke: [cx + 0.55, cy - 0.5, R + 0.75] });
    if (style === 0) { m.pipe([cx + 0.4, cy + 0.9, R], [cx + 0.4, cy + 0.9, R + 0.62], 0.33, TEX.corrugated, [0.55, 0.5, 0.45], { n: 20 }); m.pipe([cx + 0.4, cy + 0.9, R + 0.62], [cx + 0.4, cy + 0.9, R + 0.78], 0.35, S, DARK, { n: 20, r2: 0.06 }); }
    if (style === 1) { m.pipe([x1 - 0.5, y0 + 0.5, R], [x1 - 0.5, y0 + 0.5, R + 1.3], 0.03, S, STEEL); for (let i = 0; i < 3; i++) m.box(x1 - 0.72 + i * 0.05, y0 + 0.48, R + 0.7 + i * 0.22, x1 - 0.28 - i * 0.05, y0 + 0.52, R + 0.73 + i * 0.22, S, STEEL, { metal: 0.8, b: 0.006 }); m.box(x1 - 0.53, y0 + 0.47, R + 1.3, x1 - 0.47, y0 + 0.53, R + 1.36, S, [1, 0.25, 0.15], { glow: 1, b: 0.01 }); lights.push({ p: [x1 - 0.5, y0 + 0.5, R + 1.5], c: '#ff4a30', r: 1.6, i: 0.9, blink: 1 }); }
    if (style === 2 && !slum) { m.box(x0 + 0.3, y1 + 0.02, Z - 0.34, x1 - 0.3, y1 + 0.12, Z + 0.3, S, DARK, { b: 0.02 }); m.box(x0 + 0.38, y1 + 0.1, Z - 0.26, x1 - 0.38, y1 + 0.14, Z + 0.22, TEX.paint, [1, 0.35, 0.55], { glow: 0.09, b: 0.01 }); for (let i = 0, a = x0 + 0.5; a < x1 - 0.62; i++) { const q = 0.07 + hash(x0 + i, y0, 88) * 0.1; if (i !== 3) { m.box(a, y1 + 0.13, Z - 0.12, a + 0.035, y1 + 0.155, Z + 0.1, S, [0.1, 0.05, 0.08], { b: 0.004 }); m.box(a, y1 + 0.13, Z + (i % 2 ? 0.07 : -0.12), a + q, y1 + 0.155, Z + (i % 2 ? 0.1 : -0.09), S, [0.1, 0.05, 0.08], { b: 0.004 }); if (i % 3) m.box(a + q - 0.035, y1 + 0.13, Z - 0.12, a + q, y1 + 0.155, Z + 0.1, S, [0.1, 0.05, 0.08], { b: 0.004 }); } a += q + 0.07; } lights.push({ p: [(x0 + x1) / 2, y1 + 0.5, Z], c: '#ff5c9a', r: 2.6, i: 1.6 }); }
  };

  // ---------- floor ----------
  const fk = new Uint8Array(gw * gh); for (let y = -P; y < h + P; y++) for (let x = -P; x < w + P; x++) { let k = K(x, y); if (!at(x, y)) { k = town && !slum ? 4 : 0; let best = 9; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (at(x + a, y + b) && abs(a) + abs(b) < best) { best = abs(a) + abs(b); k = K(x + a, y + b); } if (k === 2) k = 0; } fk[g(x, y)] = k; }
  const wt = (x, y, out) => { // rock, plate, hive, dust, hazard, gravel
    out.fill(0); const u = x - 0.5, v = y - 0.5, X = floor(u), Y = floor(v), e = kettle ? 0.42 : deep || office ? 0.36 : 0.12, a = smooth(e, 1 - e, u - X), b = smooth(e, 1 - e, v - Y); // laid floors end in a cleaner line
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const q = (i ? a : 1 - a) * (j ? b : 1 - b), k = fk[g(clamp(X + i, -P, w + P - 1), clamp(Y + j, -P, h + P - 1))]; if (kettle) { if (k === 7) out[1] += q; else if (k === 17) out[2] += q; else if (k > 17) out[3] += q; else out[0] += q; if (k === 18) out[4] += q; if (k === 19) out[5] += q; continue; } if (office) { if (k === 15) out[1] += q; else if (k === 13) out[2] += q; else if (k) out[3] += q; else out[0] += q; if (k === 5) out[4] += q; continue; } if (deep) { if (k === 7 || k === 5 || k === 1) out[1] += q; else if (k === 9) out[2] += q; else if (k === 6) out[3] += q; else out[0] += q; if (k === 5) out[4] += q; if (k === 7) out[5] += q; continue; } if (k === 1 || k === 5) out[1] += q; else if (k === 3) out[2] += q; else if (k === 4 || k === 16) out[3] += q; else out[0] += q; if (k === 5) out[4] += q; if (k === 2) out[5] += q; }
  };
  const t6 = new Float32Array(6), hgt = (x, y, o) => kettle ? -0.028 * o[1] - 0.004 : office ? (noise3(x * 1.3 + 9, y * 1.3, seed) * 0.035 + noise3(x * 3.7, y * 3.7, 2) * 0.012 - 0.012) * o[0] : (noise3(x * 1.3 + 9, y * 1.3, seed) * 0.035 + noise3(x * 3.7, y * 3.7, 2) * 0.012) * (1 - o[1]) * (1 - o[5] * 0.7) + o[1] * 0.012 - 0.012 + o[2] * 0.02 * noise3(x * 2.1, y * 2.1, 8);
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
  const done = new Set(), taken = new Set();
  // The legs of the Lid, well apart and out of the way, and cables wherever a street is narrow enough for one
  const legs = []; if (slum) for (let y = 1; y < h - 2; y++) for (let x = 1; x < w - 2; x++) {
    if (legs.length > (town ? 1 : 5)) break; let ok = near[g(x, y)] + near[g(x + 1, y)] + near[g(x, y + 1)] + near[g(x + 1, y + 1)] > 1, tall = 6; for (let b = 0; b < 2 && ok; b++) for (let a = 0; a < 2; a++) if (at(x + a, y + b) || W(x + a, y + b) || K(x + a, y + b) >= 10) ok = false; if (!ok) continue;
    for (let q = 1; q < 8 && tall === 6; q++) for (let s = -1; s <= 2; s++) if (at(x - q + max(0, s), y - q + max(0, -s + 1)) || at(x - q, y - q + s) || at(x - q + s, y - q)) { tall = q * 0.72 + 0.2; break; }
    if (tall < 3 || legs.some((l) => hypot(l[0] - x, l[1] - y) < 13)) continue; legs.push([x, y, min(5.4, tall)]); for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) taken.add(g(x + a, y + b));
  }
  const cols = Math.ceil((w + P * 2) / CH), rows = Math.ceil((h + P * 2) / CH), chunks = cols * rows; let chunksDone = 0; step?.(0.02);
  for (let cy = -P; cy < h + P; cy += CH) for (let cx = -P; cx < w + P; cx += CH) {
    floorM.open(cx, cy); wallM.open(cx, cy); topM?.open(cx, cy); buildFloor(cx, cy); buildRock(cx, cy);
    for (let y = max(0, cy); y < min(h, cy + CH); y++) for (let x = max(0, cx); x < min(w, cx + CH); x++) {
      const k = K(x, y); if (W(x, y) && built(look[y * w + x])) ({ 1: panelWall, 5: officeWall, 6: officeWall, 7: shackWall, 8: worksWall, 13: kettleWall }[look[y * w + x]] || oldWall)(x, y); if (fine && W(x, y)) dress(x, y);
      if (slum && !at(x, y) && k < 10) { if (W(x, y) && look[y * w + x] === 9) poke(x, y); else if (!W(x, y) && near[g(x, y)] && !taken.has(g(x, y))) roofs(x, y); }
      if (town && k >= 10 && !done.has(g(x, y))) { let x1 = x, y1 = y; while (K(x1, y) === k) x1++; while (K(x, y1) === k) y1++; for (let b = y; b < y1; b++) for (let a = x; a < x1; a++) done.add(g(a, b)); building(x, y, x1, y1, k - 10); }
    }
    for (const [i, l] of legs.entries()) if (l[0] >= cx && l[0] < cx + CH && l[1] >= cy && l[1] < cy + CH) leg(...l, no || 1 + ((seed + i * 3) % 9));
    if (town && slum) for (const [a, b, n] of [[[9, 13.4, 1.62], [12.55, 9.6, 1.74], 3], [[12.6, 9.55, 1.74], [19.5, 9.55, 1.74], 5], [[19.6, 9.6, 1.74], [24, 11, 1.7], 3], [[10.6, 17.6, 1.74], [15.5, 21.5, 1.74], 4], [[15.7, 21.5, 1.74], [21.5, 18.6, 1.74], 4]]) if (a[0] >= cx && a[0] < cx + CH && a[1] >= cy && a[1] < cy + CH) cable(a, b, 0.42, n); // lamp post to lamp post, round the square
    if (slum && !town) for (let y = max(1, cy); y < min(h - 1, cy + CH); y++) for (let x = max(1, cx); x < min(w - 1, cx + CH); x++) for (const d of [0, 1]) { // from one wall to the wall across the street
      if (at(x, y) || W(x, y) !== 1) continue; let n = 0; while (n < 5 && at(x + (d ? 0 : n + 1), y + (d ? n + 1 : 0))) n++; if (n < 2 || n > 4 || hash(x + d * 9, y, seed + 81) > (K(x + (d ? 0 : 1), y + (d ? 1 : 0)) === 16 ? 0.3 : 0.12)) continue; const q = d ? [x + 0.5, y + n + 1.3] : [x + n + 1.3, y + 0.5]; if (hash(x, y, seed + 82) < 0.85) cable([x + (d ? 0.5 : 1.02), y + (d ? 1.02 : 0.5), 1.42], [...q, 1.5], 0.24, n - 1);
    }
    floorM.close(); wallM.close(); topM?.close(); if (step) { step(0.02 + 0.9 * (++chunksDone / chunks)); await new Promise((ok) => setTimeout(ok, 0)); }
  }
  // Small debris: never in the way, mostly along the walls
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!at(x, y)) { // crystals growing out of the rock face
      if (!slum && !kettle && solid[g(x, y)] === 1 && W(x, y) === 1 && F[g(x, y)] < 0.3 && hash(x, y, 41) < (town ? 0.03 : seam ? 0.2 : 0.1)) { const d = at(x + 1, y) ? 0 : at(x, y + 1) ? 1 : -1; if (d >= 0) { const hue = (deep ? ['#5fffd8', '#6fd8ff', '#5fffd8', '#9dff9a'] : office ? ['#ffd76a', '#ff9a6a', '#6fd8ff', '#ffd76a'] : seam ? ['#8dffb0', '#8dffb0', '#5dff8e', '#ffd76a'] : ['#6fd8ff', '#6fd8ff', '#c98bff', '#7dffb0'])[floor(hash(x, y, 42) * 4)], p = d ? [x + 0.5, y + 1.0, 0.5 + hash(x, y, 43) * 0.5] : [x + 1.0, y + 0.5, 0.5 + hash(x, y, 43) * 0.5]; extras.push({ m: deep ? 'polyp' : 'crystalS', p, pitch: 1.1, yaw: d ? 1.57 : 0, s: 0.7 + hash(x, y, 44) * 0.5, glow: hue, vis: d ? [x + 0.5, y + 1.3] : [x + 1.3, y + 0.5] }); lights.push({ p: d ? [p[0], p[1] + 0.45, p[2]] : [p[0] + 0.45, p[1], p[2]], c: hue, r: 2.2, i: 1.3 }); } }
      continue;
    }
    if (busy.has(`${x},${y}`)) continue; const k = K(x, y); let side = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!at(x + a, y + b)) side++;
    const n = side ? 3 : 1; for (let i = 0; i < n; i++) {
      const q = hash(x * 5 + i, y, 51 + seed), a = hash(x, y * 5 + i, 52), b = hash(x + i * 17, y, 53), s = 0.7 + hash(x, y + i * 13, 54) * 0.7; if (q > (side ? 0.55 : 0.16)) continue;
      if (office && k > 12 && q > (side ? 0.3 : 0.07)) continue; if (kettle && q > 0.035) continue; // somebody does sweep
      const type = kettle ? (k === 7 ? 'bolts' : ['cups', 'memos', 'cable'][floor(b * 3)]) : office && k > 12 ? (k === 15 ? ['memos', 'binder', 'memos', 'memos', 'cups'] : ['memos', 'memos', 'cups', 'binder', 'memos'])[floor(b * 5)] : deep ? { 9: ['kelp', 'kelp', 'polyp', 'pebbles', 'kelp'], 6: ['shards', 'shards', 'pebbles', 'bolts', 'shards'], 7: ['scrap', 'bolts', 'cable', 'bolts', 'scrap'], 5: ['scrap', 'bolts', 'cable', 'bolts', 'scrap'] }[k]?.[floor(b * 5)] || ['pebbles', 'shards', 'bones', 'kelp', 'pebbles'][floor(b * 5)] : k === 3 ? ['egg', 'tendril', 'bones', 'egg', 'pebbles'][floor(b * 5)] : k === 1 || k === 5 ? ['scrap', 'bolts', 'scrap', 'cable'][floor(b * 4)] : slum ? ['scrap', 'cups', 'memos', 'cable', 'bolts', 'shards', 'scrap', 'tuft'][floor(b * 8)] : town ? ['pebbles', 'pebbles', 'scrap', 'tuft'][floor(b * 4)] : ['pebbles', 'pebbles', 'pebbles', 'scrap', 'bones', 'pebbles', 'tuft'][floor(b * 7)];
      extras.push({ m: type, p: [x + 0.15 + a * 0.7, y + 0.15 + hash(x + i, y, 55) * 0.7, 0], yaw: a * 6.28, s, glow: deep ? '#5fffd8' : k === 3 ? '#ff8a5c' : '#7dffb0' });
    }
  }
  step?.(1); return { marks, floor: floorM.done(), wall: wallM.done(), top: topM?.done(), extras, lights: slum ? fewer(lights) : lights };
}
