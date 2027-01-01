// Digital clay. Models are described as solid shapes that merge, cut and blend, then turned into a mesh
// with smooth normals, baked shading in the creases, and edges marked so paint can wear off them.
import { rgb } from './core.js';

/** Texture layers baked in bake.js, by name. */
export const TEX = { rock: 0, gravel: 1, plate: 2, grate: 3, hive: 4, dust: 5, cliff: 6, panel: 7, rib: 8, corrugated: 9, paint: 10, cloth: 11, skin: 12, rust: 13, steel: 14, wood: 15, shell: 16, flesh: 17, bone: 18, hide: 19, tile: 20, paver: 21, weed: 22, glaze: 23, brick: 24, carpet: 25, lino: 26, plaster: 27, panelling: 28, parquet: 29, street: 30, mud: 31, tin: 32, scrap: 33, concrete: 34 };
/** A material. tint: takes the wearer's colour. glow: gives off light. keep: well looked after, so its paint hardly wears off the edges; 2: one of the three best tiers, which do not wear at all and have a shading of their own (see fine in shaders.js); 3: the ice of tier 6, or if it is metal, steel with frost on its edges. */
export const M = (c, rough = 0.6, metal = 0, o = {}) => ({ c: rgb(c), rough, metal, glow: o.glow || 0, tint: o.tint || 0, tex: TEX[o.tex || (metal > 0.5 ? 'steel' : 'paint')] + (o.keep > 2 ? 192 : o.keep > 1 ? 128 : o.keep ? 64 : 0) });

// Small lattice noise for organic shapes
const P = new Float32Array(4096); { let s = 12345; for (let i = 0; i < 4096; i++) { s = (Math.imul(s, 1664525) + 1013904223) | 0; P[i] = (s >>> 8) / 8388608 - 1; } }
const at = (x, y, z) => P[((x & 15) << 8) | ((y & 15) << 4) | (z & 15)];
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let u = x - xi, v = y - yi, w = z - zi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const a = at(xi, yi, zi) * (1 - u) + at(xi + 1, yi, zi) * u, b = at(xi, yi + 1, zi) * (1 - u) + at(xi + 1, yi + 1, zi) * u, c = at(xi, yi, zi + 1) * (1 - u) + at(xi + 1, yi, zi + 1) * u, d = at(xi, yi + 1, zi + 1) * (1 - u) + at(xi + 1, yi + 1, zi + 1) * u;
  return (a * (1 - v) + b * v) * (1 - w) + (c * (1 - v) + d * v) * w;
}

const { abs, max, min, sqrt } = Math, hypot = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z); // Math.hypot is many times slower

/** Collects shapes. Options on each: m mirror left-right, k blend width, cut subtract, stain only recolours (the number is how ragged its edge is), rot [x,y,z] turns, r rounding. */
class Clay {
  constructor() { this.s = []; this.lo = [9, 9, 9]; this.hi = [-9, -9, -9]; }
  add(f, c, R, mat, o = {}) {
    if (!o.cut && !o.only && o.stain === undefined) for (let i = 0; i < 3; i++) { const e = i === 1 && o.m ? abs(c[1]) : 0; this.lo[i] = min(this.lo[i], (e ? -e : c[i]) - R - (o.k || 0) * 0.3); this.hi[i] = max(this.hi[i], (e || c[i]) + R + (o.k || 0) * 0.3); }
    this.s.push({ f, mat, k: o.k || 0, op: o.cut ? 1 : o.only ? 2 : o.stain !== undefined ? 4 : 0, ragged: o.stain, a: o.a ?? 1, m: Boolean(o.m), cx: c[0], cy: c[1], cz: c[2], R }); return this;
  }
  turn(c, rot, f) {
    if (!rot) return (x, y, z) => f(x - c[0], y - c[1], z - c[2]);
    const [a, b, g] = rot, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g || 0), sg = Math.sin(g || 0);
    return (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const x1 = x * cg + y * sg, y1 = -x * sg + y * cg, x2 = x1 * cb - z * sb, z2 = x1 * sb + z * cb, y3 = y1 * ca + z2 * sa, z3 = -y1 * sa + z2 * ca; return f(x2, y3, z3); };
  }
  ball(c, r, mat, o = {}) { return this.add(this.turn(c, null, (x, y, z) => hypot(x, y, z) - r), c, r, mat, o); }
  egg(c, r, mat, o = {}) { const [a, b, d] = r, s = min(a, b, d); return this.add(this.turn(c, o.rot, (x, y, z) => { const k = hypot(x / a, y / b, z / d); if (k < 1e-4) return -s; const g = hypot(x / (a * a), y / (b * b), z / (d * d)); return (k * (k - 1)) / g; }), c, max(a, b, d), mat, o); }
  box(c, h, mat, o = {}) { const r = min(o.r ?? 0.012, h[0], h[1], h[2]), [a, b, d] = [h[0] - r, h[1] - r, h[2] - r]; return this.add(this.turn(c, o.rot, (x, y, z) => { const p = abs(x) - a, q = abs(y) - b, s = abs(z) - d; return hypot(max(p, 0), max(q, 0), max(s, 0)) + min(max(p, q, s), 0) - r; }), c, hypot(...h), mat, o); }
  /** Rod from a to b, radius r1 at a and r2 at b. */
  rod(a, b, r1, mat, o = {}) {
    const r2 = o.r2 ?? r1, bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l = bx * bx + by * by + bz * bz || 1e-6, c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    return this.add((x, y, z) => { x -= a[0]; y -= a[1]; z -= a[2]; let t = (x * bx + y * by + z * bz) / l; t = t < 0 ? 0 : t > 1 ? 1 : t; return (hypot(x - bx * t, y - by * t, z - bz * t) - r1 - (r2 - r1) * t) * 0.96; }, c, sqrt(l) / 2 + max(r1, r2), mat, o);
  }
  /** Flat-ended cylinder or cone. */
  can(a, b, r1, mat, o = {}) {
    const r2 = o.r2 ?? r1, bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], L = hypot(bx, by, bz), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], e = o.r ?? 0.008, sl = 1 / sqrt(1 + ((r2 - r1) / L) ** 2);
    return this.add((x, y, z) => { x -= a[0]; y -= a[1]; z -= a[2]; const t = (x * bx + y * by + z * bz) / L, q = sqrt(max(0, x * x + y * y + z * z - t * t)), p = (q - (r1 + ((r2 - r1) * t) / L)) * sl + e, s = abs(t - L / 2) - L / 2 + e; return hypot(max(p, 0), max(s, 0)) + min(max(p, s), 0) - e; }, c, hypot(L / 2, max(r1, r2)), mat, o);
  }
  /** Ring around axis ax: 0 x, 1 y, 2 z. */
  ring(c, R, r, mat, o = {}) { const ax = o.ax ?? 2, z1 = o.sq || 1; return this.add(this.turn(c, o.rot, (x, y, z) => { const [u, v, w] = ax === 2 ? [x, y, z] : ax === 1 ? [x, z, y] : [y, z, x]; return (hypot(hypot(u, v) - R, w / z1) - r) * min(1, z1); }), c, R + r * max(1, z1), mat, o); }
  /** Smooth tube through a list of points, r thick at the start and o.r2 at the end. */
  curve(pts, r, mat, o = {}) {
    const n = o.n || (pts.length - 1) * 3, r2 = o.r2 ?? r, at = (t) => { const q = min(pts.length - 1.0001, max(0, t * (pts.length - 1))), i = Math.floor(q), f = q - i, g = (k) => pts[max(0, min(pts.length - 1, k))], [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)); }, w = (t) => (r + (r2 - r) * t) * (o.bulge ? 1 + o.bulge * Math.sin(t * Math.PI) : 1);
    for (let i = 0; i < n; i++) this.rod(at(i / n), at((i + 1) / n), w(i / n), mat, { r2: w((i + 1) / n), m: o.m, k: i ? max(0.004, w(i / n) * 0.35) : o.k || 0 }); return this;
  }
  /** Limits the space that is worked through, for wide flat things. */
  within(lo, hi) { for (let i = 0; i < 3; i++) { this.lo[i] = max(this.lo[i], lo[i]); this.hi[i] = min(this.hi[i], hi[i]); } return this; }
  rows(n, fn) { for (let i = 0; i < n; i++) fn(i, n > 1 ? i / (n - 1) : 0.5, (i / n) * 6.28319); return this; }
  /** Roughens everything so far. */
  rough(amp, freq, o = {}) { this.s.push({ op: 3, amp, freq, z0: o.above ?? -99, seed: o.seed || 0, ridge: o.ridge || 0 }); return this; }

  /** Keeps only the shapes that matter within R of a point. Call with nothing to bring them all back. */
  focus(x, y, z, R) {
    this.all ||= this.s; this.s = this.all; if (x === undefined) return; if (this.K === undefined) { this.K = 0; for (const s of this.all) if (s.k > this.K) this.K = s.k; }
    const far = this.dist(x, y, z) + 2 * R + 2 * this.K, list = []; for (const s of this.all) { if (s.op === 3 || s.op === 2) { list.push(s); continue; } const n = hypot(x - s.cx, (s.m && y < 0 ? -y : y) - s.cy, z - s.cz) - s.R, m = s.m ? hypot(x - s.cx, abs(y) - s.cy, z - s.cz) - s.R : n; if (min(n, m) < (s.op ? R + this.K + 0.01 : far) + (s.m ? R : 0)) list.push(s); } this.s = list;
  }
  dist(x, y, z) {
    let d = 1e3;
    for (const s of this.s) {
      if (s.op === 4) continue; if (s.op === 3) { if (z > s.z0 && d < s.amp * 4) { let n = noise3(x * s.freq + s.seed, y * s.freq, z * s.freq) + 0.5 * noise3(x * s.freq * 2.1, y * s.freq * 2.1 + s.seed, z * s.freq * 2.1); if (s.ridge) n = 1 - abs(n) * 2; d += n * s.amp; } continue; }
      const Y = s.m && y < 0 ? -y : y, near = hypot(x - s.cx, Y - s.cy, z - s.cz) - s.R;
      if (s.op === 0) { if (near > d + s.k) continue; const e = s.f(x, Y, z); if (s.k > 0) { const h = max(s.k - abs(d - e), 0) / s.k; d = min(d, e) - h * h * s.k * 0.25; } else if (e < d) d = e; } else if (s.op === 1) { if (-near < d - s.k) continue; const e = -s.f(x, Y, z); if (s.k > 0) { const h = max(s.k - abs(d - e), 0) / s.k; d = max(d, e) + h * h * s.k * 0.25; } else if (e > d) d = e; } else d = max(d, s.f(x, Y, z));
    }
    return d;
  }
  /** Material at a surface point: [r, g, b, rough, metal, glow, tint, tex]. */
  look(x, y, z, out) {
    let d = 1e3, tex = 0, best = 1e3;
    for (const s of this.s) {
      if (s.op === 3) continue;
      const Y = s.m && y < 0 ? -y : y, near = hypot(x - s.cx, Y - s.cy, z - s.cz) - s.R;
      if (s.op === 4) { if (near > s.ragged) continue; const e = s.f(x, Y, z) + (s.ragged ? (noise3(x * 38, y * 38 + 3, z * 38) + 0.6 * noise3(x * 90, y * 90, z * 90 + 7)) * s.ragged : 0), t = min(1, max(0, 0.5 - e / 0.006)) * s.a, m = s.mat; if (t > 0) { for (let i = 0; i < 3; i++) out[i] += (m.c[i] - out[i]) * t; out[3] += (m.rough - out[3]) * t; out[4] += (m.metal - out[4]) * t; out[5] += (m.glow - out[5]) * t; out[6] += (m.tint - out[6]) * t; if (t > 0.5 && s.a === 1) tex = m.tex; } continue; }
      if (s.op === 0) {
        if (near > d + s.k) continue; const e = s.f(x, Y, z), t = s.k > 0 ? min(1, max(0, 0.5 + (0.5 * (d - e)) / s.k)) : e < d ? 1 : 0, m = s.mat;
        if (t > 0) { for (let i = 0; i < 3; i++) out[i] += (m.c[i] - out[i]) * t; out[3] += (m.rough - out[3]) * t; out[4] += (m.metal - out[4]) * t; out[5] += (m.glow - out[5]) * t; out[6] += (m.tint - out[6]) * t; if (t > 0.5) tex = m.tex; }
        d = min(d, e);
      } else if (s.op === 1) { const e = -s.f(x, Y, z); if (e > d) { d = e; if (s.mat && e > -0.02) { const m = s.mat; out[0] = m.c[0]; out[1] = m.c[1]; out[2] = m.c[2]; out[3] = m.rough; out[4] = m.metal; out[5] = m.glow; out[6] = m.tint; tex = m.tex; } } } else d = max(d, s.f(x, Y, z));
      best = min(best, d);
    }
    out[7] = tex; return out;
  }
}

/** Builds mesh arrays from a sculpting function. cell is the size of the smallest detail, in tiles. */
export function carve(fn, cell) {
  const C = new Clay(); C.cell = cell; fn(C); if (!C.s.length) { C.lo = [0, 0, 0]; C.hi = [0, 0, 0]; }
  const lo = C.lo.map((v) => v - cell * 2.5), n = C.hi.map((v, i) => Math.ceil((v + cell * 2.5 - lo[i]) / cell) + 1), [nx, ny, nz] = n, field = new Float32Array(nx * ny * nz).fill(9), B = 6, reach = B * cell * 1.05;
  // Only look closely near the surface
  for (let bz = 0; bz < nz; bz += B) for (let by = 0; by < ny; by += B) for (let bx = 0; bx < nx; bx += B) {
    C.focus(); const px = lo[0] + (bx + B / 2) * cell, py = lo[1] + (by + B / 2) * cell, pz = lo[2] + (bz + B / 2) * cell, d = C.dist(px, py, pz), far = abs(d) > reach; if (!far) C.focus(px, py, pz, reach);
    for (let z = bz; z < min(nz, bz + B); z++) for (let y = by; y < min(ny, by + B); y++) { const row = (z * ny + y) * nx; for (let x = bx; x < min(nx, bx + B); x++) field[row + x] = far ? d : C.dist(lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell); }
  }
  C.focus(); const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [], sy = nx, sz = nx * ny, corner = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1], ED = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Float32Array(8);
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const i = z * sz + y * sy + x; let mask = 0; for (let c = 0; c < 8; c++) { v[c] = field[i + corner[c]]; if (v[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let px = 0, py = 0, pz = 0, k = 0;
    for (const [a, b] of ED) { if ((v[a] < 0) === (v[b] < 0)) continue; const t = v[a] / (v[a] - v[b]); px += (a & 1) + ((b & 1) - (a & 1)) * t; py += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; pz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; k++; }
    id[i] = pos.length / 3; pos.push(lo[0] + (x + px / k) * cell, lo[1] + (y + py / k) * cell, lo[2] + (z + pz / k) * cell);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, c, b, d); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const i = z * sz + y * sy + x, s = field[i] < 0;
    if (s !== field[i + 1] < 0) quad(id[i - sy - sz], id[i - sz], id[i - sy], id[i], !s);
    if (s !== field[i + sy] < 0) quad(id[i - 1 - sz], id[i - 1], id[i - sz], id[i], !s);
    if (s !== field[i + sz] < 0) quad(id[i - 1 - sy], id[i - sy], id[i - 1], id[i], !s);
  }
  // position 3f | normal folded into 2i16 | colour rgb + tint | rough metal glow tex | ao edge cavity 0
  const extra = C.mesh || [], count = pos.length / 3, all = extra.reduce((n, q) => n + q.e.length, count), data = new ArrayBuffer(all * 28), f = new Float32Array(data), i16 = new Int16Array(data), u8 = new Uint8Array(data), m = new Array(8), e = cell * 0.6, w = max(cell * 1.6, 0.02), G = 0.06, cells = new Map(); let last = -1;
  for (let i = 0; i < count; i++) {
    let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; const gx = Math.floor((x - lo[0]) / G), gy = Math.floor((y - lo[1]) / G), gz = Math.floor((z - lo[2]) / G), key = gx + gy * 512 + gz * 262144;
    if (key !== last) { last = key; const c = cells.get(key); if (c) C.s = c; else { C.focus(lo[0] + (gx + 0.5) * G, lo[1] + (gy + 0.5) * G, lo[2] + (gz + 0.5) * G, G * 0.87 + w * 6 + cell); cells.set(key, C.s); } }
    let nx1 = 0, ny1 = 0, nz1 = 1;
    for (let pass = 0; pass < 2; pass++) {
      nx1 = C.dist(x + e, y, z) - C.dist(x - e, y, z); ny1 = C.dist(x, y + e, z) - C.dist(x, y - e, z); nz1 = C.dist(x, y, z + e) - C.dist(x, y, z - e); const l = hypot(nx1, ny1, nz1) || 1; nx1 /= l; ny1 /= l; nz1 /= l;
      if (!pass) { const d = max(-cell, min(cell, C.dist(x, y, z))) * 0.8; x -= nx1 * d; y -= ny1 * d; z -= nz1 * d; }
    }
    const o1 = C.dist(x + nx1 * w, y + ny1 * w, z + nz1 * w), o2 = C.dist(x + nx1 * w * 3, y + ny1 * w * 3, z + nz1 * w * 3), o3 = C.dist(x + nx1 * w * 6, y + ny1 * w * 6, z + nz1 * w * 6), inn = C.dist(x - nx1 * w, y - ny1 * w, z - nz1 * w);
    const ao = 1 - min(1, (max(0, w - o1) * 1.4 + max(0, w * 3 - o2) * 0.55 + max(0, w * 6 - o3) * 0.22) / w / 1.6), edge = min(1, max(0, (w + inn) / w) * 3), cav = min(1, max(0, (w - o1) / w) * 2);
    m[0] = 0.5; m[1] = 0.5; m[2] = 0.5; m[3] = 0.6; m[4] = m[5] = m[6] = m[7] = 0; C.look(x, y, z, m);
    const q = i * 7, b = i * 28; f[q] = x; f[q + 1] = y; f[q + 2] = z;
    let u = nx1 / (abs(nx1) + abs(ny1) + abs(nz1)), t = ny1 / (abs(nx1) + abs(ny1) + abs(nz1)); if (nz1 < 0) { const a = u; u = (1 - abs(t)) * (a < 0 ? -1 : 1); t = (1 - abs(a)) * (t < 0 ? -1 : 1); } i16[i * 14 + 6] = Math.round(u * 32767); i16[i * 14 + 7] = Math.round(t * 32767);
    for (let c = 0; c < 3; c++) u8[b + 16 + c] = m[c] * 255; u8[b + 19] = m[6] * 255; u8[b + 20] = m[3] * 255; u8[b + 21] = m[4] * 255; u8[b + 22] = min(1, m[5]) * 255; u8[b + 23] = m[7];
    u8[b + 24] = ao * 255; u8[b + 25] = edge * 255; u8[b + 26] = cav * 255;
  }
  let v0 = count; // the sharp pieces of the best gear (forge.js), which are not clay
  for (const s of extra) {
    const { m: a, p, n, e: rim, g } = s; for (let i = 0; i < rim.length; i++) { const k = v0 + i, q = k * 7, b = k * 28, x = n[i * 3], y = n[i * 3 + 1], z = n[i * 3 + 2], l = abs(x) + abs(y) + abs(z) || 1; let u = x / l, t = y / l; if (z < 0) { const w = u; u = (1 - abs(t)) * (w < 0 ? -1 : 1); t = (1 - abs(w)) * (t < 0 ? -1 : 1); } for (let c = 0; c < 3; c++) { f[q + c] = p[i * 3 + c]; C.lo[c] = min(C.lo[c], p[i * 3 + c]); C.hi[c] = max(C.hi[c], p[i * 3 + c]); u8[b + 16 + c] = a.c[c] * 255; } i16[k * 14 + 6] = Math.round(u * 32767); i16[k * 14 + 7] = Math.round(t * 32767); u8[b + 19] = a.tint * 255; u8[b + 20] = a.rough * 255; u8[b + 21] = a.metal * 255; u8[b + 22] = min(1, a.glow * g[i]) * 255; u8[b + 23] = a.tex; u8[b + 24] = 255; u8[b + 25] = rim[i] * 255; u8[b + 27] = rim[i] > 0.9 ? (s.lit ?? 1) * 255 : 0; }
    for (const i of s.i) idx.push(v0 + i); v0 += rim.length;
  }
  return { data: u8, index: all < 65536 ? new Uint16Array(idx) : new Uint32Array(idx), tris: idx.length / 3, verts: all, lo: C.lo, hi: C.hi };
}
