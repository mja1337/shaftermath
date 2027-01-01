// Sharp pieces for the three best tiers, and the materials and shapes they share. Clay (sculpt.js) is sampled on a grid, so a thin line or an edge between two materials comes out torn. Lines, horns, blades and small plates are built here instead, straight from triangles:
// each has corners of its own, so its edge is as clean as the screen allows, and it costs a fraction of the triangles.
import { M } from './sculpt.js';
import { cloth } from './heroes.js';

const { abs, max, min, sqrt, cos, sin, atan2, PI, ceil } = Math, TAU = PI * 2, hyp = (x, y, z = 0) => sqrt(x * x + y * y + z * z);
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = hyp(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
/** Out of a turned shape's own space: the way back from Clay.turn. */
export const turned = (rot, [x, y, z]) => { if (!rot) return [x, y, z]; const [a, b, g = 0] = rot, y1 = y * cos(a) - z * sin(a), z2 = y * sin(a) + z * cos(a), x1 = x * cos(b) + z2 * sin(b), z1 = -x * sin(b) + z2 * cos(b); return [x1 * cos(g) - y1 * sin(g), x1 * sin(g) + y1 * cos(g), z1]; };

/** One piece being built: places, normals, how near an edge each corner is (edges catch the light, and have a little of their own: lit, 1 if left out), how much it glows compared with its material, and triangles. */
class Piece {
  constructor(m) { this.m = m; this.p = []; this.n = []; this.e = []; this.g = []; this.i = []; }
  dot(p, n, e = 0, g = 1) { this.p.push(...p); this.n.push(...n); this.e.push(e); this.g.push(g); return this.e.length - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  /** A flat face with corners of its own. bend: how much its light is rounded off towards the corners, so that a whole face never flashes at once. */
  face(l, n, e = [], bend = 0) { const c = bend && [0, 1, 2].map((j) => l.reduce((s, p) => s + p[j], 0) / l.length), k = l.map((p, i) => this.dot(p, bend ? unit(add(n, unit(sub(p, c)), bend)) : n, e[i] || 0)); for (let i = 2; i < k.length; i++) this.tri(k[0], k[i - 1], k[i]); }
  /** Rows of corners joined up into a skin. shut: the last of a row joins the first. */
  skin(rows, n, shut) { for (let j = 1; j < rows; j++) for (let i = 0; i < (shut ? n : n - 1); i++) { const a = (j - 1) * n + i, b = (j - 1) * n + ((i + 1) % n), c = a + n, d = b + n; this.tri(a, b, c); this.tri(b, d, c); } }
  /** The same on the other side of the body. */
  twin() { const q = new Piece(this.m); q.p = this.p.map((v, i) => (i % 3 === 1 ? -v : v)); q.n = this.n.map((v, i) => (i % 3 === 1 ? -v : v)); q.e = this.e; q.g = this.g; q.i = this.i; return q; }
}
/** Cuts a flat outline, which may bend inwards, into triangles. */
function triangles(P) {
  const l = P.map((_, i) => i), out = [], area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let guard = 0; l.length > 3 && guard < 400; guard++) { let best = -1, most = -1; for (let i = 0; i < l.length; i++) { const a = P[l[(i + l.length - 1) % l.length]], b = P[l[i]], c = P[l[(i + 1) % l.length]], A = area(a, b, c); if (A <= 1e-9) continue; if (l.some((k) => { const q = P[k]; return q !== a && q !== b && q !== c && area(a, b, q) >= 0 && area(b, c, q) >= 0 && area(c, a, q) >= 0; })) continue; const s = A / (hyp(a[0] - c[0], a[1] - c[1]) ** 2 + 1e-6); if (s > most) { most = s; best = i; } } if (best < 0) best = 0; out.push([l[(best + l.length - 1) % l.length], l[best], l[(best + 1) % l.length]]); l.splice(best, 1); }
  out.push(l); return out;
}

/** Teaches a lump of clay to take sharp pieces as well. What they are made from decides: light (wire) is always sharp, metal (hard) is where it is thin. cut and k keep a shape clay. */
export function forge(C) {
  if (C.mesh) return C; C.mesh = []; const fine = C.cell < 0.0135, clay = Object.getPrototypeOf(C), put = (q, o) => { C.mesh.push(q); if (o?.m) C.mesh.push(q.twin()); return C; }, sharp = (m, o) => m && (m.wire || m.hard) && !o.cut && !o.k && !o.clay;
  /** A tube through points. r(t): how thick; flat: how much thinner it is along `up`. Its ends close to a point. */
  C.tube = (pts, r, m, o = {}) => {
    const n = pts.length, shut = o.shut, R = max(r(0), r(0.5), r(1)), S = o.sides || (fine ? (R > 0.02 ? 10 : R > 0.01 ? 7 : 6) : R > 0.016 ? 5 : R > 0.0062 ? 4 : 3), q = new Piece(m), T = pts.map((_, i) => unit(sub(pts[shut ? (i + 1) % n : min(n - 1, i + 1)], pts[shut ? (i + n - 1) % n : max(0, i - 1)]))); let U = o.up ? unit(add(o.up, T[0], -dot(o.up, T[0]))) : unit(cross(T[0], abs(T[0][2]) < 0.8 ? [0, 0, 1] : [1, 0, 0])), rows = 0;
    const ring = (c, t, k, tip = 0) => { U = unit(add(o.up || U, t, -dot(o.up || U, t))); const V = cross(t, U), rr = r(k) * (tip ? 0.02 : 1), s = o.flat || 1; for (let i = 0; i < S; i++) { const a = ((i + 0.5) / S) * TAU, x = cos(a), y = sin(a), N = unit(add(add([0, 0, 0], U, x / s), V, y)); q.dot(add(add(c, U, x * rr * s), V, y * rr), tip ? unit(add(N, t, tip * 1.2)) : N, 0, m.tip ? max(0, (k - 0.5) * 2) ** 1.6 : 1); } rows++; };
    if (shut) for (let i = 0; i <= n; i++) ring(pts[i % n], T[i % n], i / n); else { const cap = o.cap ?? 0.8; ring(add(pts[0], T[0], -r(0) * cap), T[0], 0, -1); for (let i = 0; i < n; i++) ring(pts[i], T[i], i / (n - 1)); ring(add(pts[n - 1], T[n - 1], r(1) * cap), T[n - 1], 1, 1); }
    q.skin(rows, S, true); return put(q, o);
  };
  C.rod = function (a, b, r1, m, o = {}) { if (!sharp(m, o)) return clay.rod.call(C, a, b, r1, m, o); const r2 = o.r2 ?? r1; return C.tube([a, b], (t) => r1 + (r2 - r1) * t, m, o); };
  C.curve = function (pts, r, m, o = {}) {
    if (!sharp(m, o)) return clay.curve.call(C, pts, r, m, o); const r2 = o.r2 ?? r, n = max(fine ? 3 : 2, ceil((o.n || (pts.length - 1) * 3) * (fine ? 1 : 0.55))), at = (t) => { const q = min(pts.length - 1.0001, max(0, t * (pts.length - 1))), i = Math.floor(q), f = q - i, g = (k) => pts[max(0, min(pts.length - 1, k))], [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)); };
    return C.tube(Array.from({ length: n + 1 }, (_, i) => at(i / n)), (t) => r + (r2 - r) * t, m, o);
  };
  /** arc: only from one angle to another. */
  C.ring = function (c, R, r, m, o = {}) {
    if (!sharp(m, o)) return clay.ring.call(C, c, R, r, m, o); const ax = o.ax ?? 2, [a, b] = o.arc || [0, TAU], n = max(5, ceil(((b - a) * R) / (fine ? 0.011 + R * 0.05 : 0.026 + R * 0.11))), at = (g) => add(c, turned(o.rot, ax === 2 ? [cos(g) * R, sin(g) * R, 0] : ax === 1 ? [cos(g) * R, 0, sin(g) * R] : [0, cos(g) * R, sin(g) * R])), up = turned(o.rot, [ax === 0 ? 1 : 0, ax === 1 ? 1 : 0, ax === 2 ? 1 : 0]);
    return C.tube(Array.from({ length: o.arc ? n + 1 : n }, (_, i) => at(a + ((b - a) * i) / n)), () => r, m, { ...o, shut: !o.arc, up, flat: o.sq || 1 });
  };
  C.egg = function (c, r, m, o = {}) {
    if (!sharp(m, o) || (!m.wire && max(...r) > 0.03)) return clay.egg.call(C, c, r, m, o); const q = new Piece(m), A = fine ? 10 : 6, B = fine ? 7 : 4; for (let j = 0; j <= B; j++) for (let i = 0; i < A; i++) { const u = (j / B) * PI, v = (i / A) * TAU, d = [sin(u) * cos(v), sin(u) * sin(v), cos(u)]; q.dot(add(c, turned(o.rot, d.map((x, k) => x * r[k]))), unit(turned(o.rot, d.map((x, k) => x / r[k])))); } q.skin(B + 1, A, true); return put(q, o);
  };
  C.ball = function (c, r, m, o = {}) { return sharp(m, o) && (m.wire || r <= 0.03) ? C.egg(c, [r, r, r], m, o) : clay.ball.call(C, c, r, m, o); };
  /** Light in a hole: the hole is dark, with a coal at the bottom of it. */
  C.can = function (a, b, r1, m, o = {}) { if (!m?.wire) return clay.can.call(C, a, b, r1, m, o); if (!o.cut) return C.tube([a, b], (t) => r1 + ((o.r2 ?? r1) - r1) * t, m, { ...o, cap: 0.25 }); const d = unit(sub(b, a)); clay.can.call(C, a, b, r1, m.dark, o); return C.tube([add(a, d, -0.002), add(a, d, 0.002)], () => r1 * 0.8, m, { m: o.m, cap: 0.5 }); };
  /** Light: a bar, or a layer between two plates that shows round its rim. Metal: a block with its edges taken off, if it is not too round for that. */
  C.box = function (c, h, m, o = {}) {
    if (!sharp(m, o) || (!m.wire && (o.r ?? 0.012) > 0.0125)) return clay.box.call(C, c, h, m, o); const ax = [0, 1, 2].sort((i, j) => h[j] - h[i]), W = (v) => add(c, turned(o.rot, v)), q = new Piece(m), e = (i, k = 1) => { const v = [0, 0, 0]; v[i] = k; return v; };
    if (m.wire && h[ax[1]] < 0.021) { const l = h[ax[0]] - h[ax[1]] * 0.5; return C.tube([-1, -0.45, 0.45, 1].map((k) => W(e(ax[0], k * l))), (t) => h[ax[1]] * (t > 0.2 && t < 0.8 ? 1 : 0.72), m, { m: o.m, up: turned(o.rot, e(ax[2])), flat: h[ax[2]] / h[ax[1]] }); }
    if (m.wire) { // a layer
      const [x, y, z] = ax, k = min(h[x], h[y]) * 0.3, P = [[1, -1, 0], [1, 1, 0], [1, 1, 1], [-1, 1, 1], [-1, 1, 0], [-1, -1, 0], [-1, -1, 1], [1, -1, 1]], rim = P.map(([a, b, s]) => { const v = [0, 0, 0]; v[x] = a * (h[x] - (s ? k : 0)); v[y] = b * (h[y] - (s ? 0 : k)); return v; });
      for (const w of [-1, 0, 1]) for (const v of rim) { const a = v.slice(), n = [0, 0, 0]; a[z] = w * h[z]; for (const j of [x, y]) { a[j] *= w ? 1 - h[z] / h[j] : 1; n[j] = v[j] / h[j]; } const s = hyp(...n); n[x] /= s; n[y] /= s; n[z] = w * 1.6; q.dot(W(a), unit(turned(o.rot, n))); } q.skin(3, 8, true); for (const w of [-1, 1]) q.face(rim.map((v) => { const a = v.slice(); a[z] = w * h[z] * 0.9; return W(a); }), turned(o.rot, e(z, w))); return put(q, o);
    }
    q.lit = 0.82; const r = min(o.r ?? 0.012, h[0] * 0.6, h[1] * 0.6, h[2] * 0.6), at = (s, j) => W(s.map((v, i) => v * (h[i] - (i === j ? 0 : r))));
    if (!fine) { for (let j = 0; j < 3; j++) { const [u, v] = [(j + 1) % 3, (j + 2) % 3]; for (const s of [-1, 1]) q.face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const g = [0, 0, 0]; g[j] = s * h[j]; g[u] = a * (h[u] - r * 0.3); g[v] = b * (h[v] - r * 0.3); return W(g); }), turned(o.rot, e(j, s)), [0.8, 0.8, 0.8, 0.8], 0.4); } return put(q, o); } // the simple version is a plain block
    for (let j = 0; j < 3; j++) { const [u, v] = [(j + 1) % 3, (j + 2) % 3]; for (const s of [-1, 1]) { const p = (a, b) => { const g = [0, 0, 0]; g[j] = s; g[u] = a; g[v] = b; return g; }; q.face([p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)].map((g) => at(g, j)), turned(o.rot, e(j, s)), [0.45, 0.45, 0.45, 0.45], 0.3); for (const s2 of [-1, 1]) { const g = (k) => { const w = [0, 0, 0]; w[j] = s; w[u] = s2; w[v] = k; return w; }, n = [0, 0, 0]; n[j] = s; n[u] = s2; q.face([at(g(-1), j), at(g(1), j), at(g(1), u), at(g(-1), u)], unit(turned(o.rot, n)), [1, 1, 1, 1]); } } }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) q.face([0, 1, 2].map((j) => at([x, y, z], j)), unit(turned(o.rot, [x, y, z])), [1, 1, 1]); return put(q, o);
  };
  /** A block with flat faces, like a cut stone or a lump of ice. pts: its corners, in any order; what lies inside is left out. Each face has a narrow pale rim (rim: how wide) round a deep middle, and the sharper the crease the paler. dull: the side it stands on, where no face is needed. */
  C.gem = (pts, m, o = {}) => {
    const q = new Piece(m), made = [], near = 2e-6, edge = {}, n = pts.length; q.lit = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
      let N = cross(sub(pts[j], pts[i]), sub(pts[k], pts[i])); if (hyp(...N) < 1e-7) continue; N = unit(N); const far = pts.map((p) => dot(N, sub(p, pts[i]))); if (max(...far) > near) { if (min(...far) < -near) continue; N = N.map((v) => -v); } if (made.some((f) => f.all.includes(i) && f.all.includes(j) && f.all.includes(k))) continue;
      const on = pts.map((_, a) => a).filter((a) => abs(far[a]) <= near), c = [0, 1, 2].map((a) => on.reduce((s, p) => s + pts[p][a], 0) / on.length), U = unit(sub(pts[on[0]], c)), V = cross(N, U), turn = (p) => atan2(dot(sub(pts[p], c), V), dot(sub(pts[p], c), U)); on.sort((a, b) => turn(a) - turn(b)); const all = on.slice(); for (let a = 0; a < on.length && on.length > 3; a++) { const [x, y, z] = [on[(a + on.length - 1) % on.length], on[a], on[(a + 1) % on.length]].map((p) => pts[p]); if (dot(cross(sub(y, x), sub(z, y)), N) < 1e-9) { on.splice(a, 1); a = -1; } } /* a corner that lies within the face, or along its rim, is no corner of it */ made.push({ N, on, c, all }); on.forEach((a, b) => { const e = on[(b + 1) % on.length]; (edge[a < e ? a * 99 + e : e * 99 + a] ||= []).push(N); });
    }
    for (const { N, on, c } of made) {
      if (o.dull && dot(N, o.dull) > 0.86) continue; const l = on.map((a) => pts[a]); if (!fine) { q.face(l, N, l.map(() => 0.3), 0.15); continue; }
      const mid = l.map((p) => { const d = sub(c, p); return add(p, d, min(0.42, (o.rim || 0.007) / (hyp(...d) || 1))); }), at = mid.map((p) => q.dot(p, N, 0)); for (let b = 2; b < l.length; b++) q.tri(at[0], at[b - 1], at[b]);
      l.forEach((p, b) => { const e = (b + 1) % l.length, x = on[b], y = on[e], [f, g = f] = edge[x < y ? x * 99 + y : y * 99 + x], s = max(0.1, min(1, (1 - dot(f, g)) * 4.5)), u = q.dot(p, unit(add(N, unit(sub(p, c)), 0.14)), s), v = q.dot(l[e], unit(add(N, unit(sub(l[e], c)), 0.14)), s); q.tri(u, v, at[b]); q.tri(v, at[e], at[b]); });
    }
    return put(q, o);
  };
  /** A plate cut to an outline, which thins towards its edge. Options as for slab in apex.js. edge: what runs round its edge as a line, el: how thick. */
  C.plate = (c, U, V, W, pts, h, m, o = {}) => {
    let P = pts.slice(), A = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; A += p[0] * q[1] - q[0] * p[1]; }); if (A < 0) P.reverse(); const n = P.length, lip = o.s ? 0.0012 : h * 0.55, want = o.s ? (h - 0.0012) / o.s : 0.0045, bow = o.bow || 0, q = new Piece(m), to = (a, w) => { const b = w + bow * a[0] * a[0]; return [0, 1, 2].map((i) => c[i] + U[i] * a[0] + V[i] * a[1] + W[i] * b); };
    // How far in the flat part begins: no further than there is room for
    const inner = P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], e1 = unit([p[0] - a[0], p[1] - a[1], 0]), e2 = unit([b[0] - p[0], b[1] - p[1], 0]), d = unit([-e1[1] - e2[1], e1[0] + e2[0], 0]), k = max(0.35, d[0] * -e1[1] + d[1] * e1[0]); let room = 9; for (let j = 0; j < n; j++) { const s = P[j], t = P[(j + 1) % n]; if (j === i || (j + 1) % n === i) continue; const ex = t[0] - s[0], ey = t[1] - s[1], det = d[0] * -ey + d[1] * ex; if (abs(det) < 1e-9) continue; const x = s[0] - p[0], y = s[1] - p[1], l = (x * -ey + y * ex) / det, u = (d[0] * y - d[1] * x) / det; if (l > 1e-5 && u >= -0.01 && u <= 1.01) room = min(room, l); } const l = min(want / k, room * 0.42); return [p[0] + d[0] * l, p[1] + d[1] * l, min(h, lip + l * k * (o.s || 1))]; });
    for (const s of [-1, 1]) { const top = inner.map((v) => to(v, s * v[2])), rim = P.map((v) => to(v, s * lip)), mid = [0, 1, 2].map((j) => top.reduce((a, p) => a + p[j], 0) / n); for (const t of triangles(inner)) { const N = unit(cross(sub(top[t[1]], top[t[0]]), sub(top[t[2]], top[t[0]]))), k = dot(N, W) * s < 0 ? -1 : 1; const A = N.map((v) => v * k); t.forEach((i) => q.dot(top[i], unit(add(A, unit(sub(top[i], mid)), 0.28)), 0.45)); const l = q.e.length; q.tri(l - 3, l - 2, l - 1); } P.forEach((_, i) => { const j = (i + 1) % n, N = unit(cross(sub(rim[j], rim[i]), sub(top[i], rim[i]))), k = dot(N, W) * s < 0 ? -1 : 1; q.face([rim[i], rim[j], top[j], top[i]], N.map((v) => v * k), [1, 1, 0.45, 0.45]); }); }
    if (lip > 0.002) P.forEach((p, i) => { const j = (i + 1) % n, r = P[j], N = unit(add(add([0, 0, 0], U, r[1] - p[1]), V, p[0] - r[0])); q.face([to(p, -lip), to(r, -lip), to(r, lip), to(p, lip)], N, [1, 1, 1, 1]); });
    put(q, o); if (o.edge) { const l = o.run ? P.slice(o.run[0], o.run[1] + 1) : P; C.tube(l.map((p) => to(p, 0)), () => o.el || 0.0042, o.edge, { m: o.m, shut: !o.run }); } return C;
  };
  return C;
}
/** Moves and turns over every sharp piece from number `from` on, for parts that are used twice. */
const shifted = (C, from, d, flip) => { for (const q of C.mesh.slice(from)) { q.p = q.p.map((v, i) => (i % 3 === 1 ? v * flip : v) + d[i % 3]); q.n = q.n.map((v, i) => (i % 3 === 1 ? v * flip : v)); } };

// ---------- materials ----------
/** Metal that is always cut sharp, and light. tint lays the wearer's or the item's colour over what is there. */
export const metal = (c, rough, k = 0.85, o = {}) => ({ ...M(c, rough, k, { keep: 2, ...o }), hard: 1 }), light = (glow, dark) => ({ ...M('#000000', 0.4, 0, { keep: 2, glow, tint: 0.1 }), wire: 1, dark });
export const rubber = M('#0c0d0f', 0.78, 0, { keep: 2 }), suit = { ...cloth('#0d0d10') }; suit.tex = (suit.tex & 63) + 128;
// The wearer's colour: in dark lacquer, as a sharp mark, and as cloth and its darker kin
export const E = metal('#0b0a0d', 0.24, 0.5, { tint: 0.085 }), EM = { ...M('#000000', 0.4, 0.1, { keep: 2, tint: 0.95 }), wire: 1 }, TC = M('#040305', 0.95, 0, { tint: 0.085, tex: 'cloth', keep: 2 }), TCD = M('#030204', 0.95, 0, { tint: 0.04, tex: 'cloth', keep: 2 });
/** How the Hewer's picks heat up (see models.js), and the grip of a gun. */
export const HOT1 = M('#e8e8e8', 0.36, 1, { tint: 1, glow: 0.28 }), HOT2 = M('#e8e8e8', 0.36, 1, { tint: 1, glow: 0.85 }), grip = (C, m) => C.box([-0.012, 0, -0.035], [0.015, 0.013, 0.05], m, { r: 0.008, rot: [0, 0.25, 0] });

// ---------- shapes ----------
/** How far a point is from an outline, below 0 inside it. */
const outline = (P) => { const e = P.map((p, i) => { const q = P[(i + P.length - 1) % P.length], x = q[0] - p[0], y = q[1] - p[1]; return [p[0], p[1], q[1], x, y, 1 / (x * x + y * y)]; }); return (x, y) => { let d = 1e9, s = 1; for (const [px, py, qy, ex, ey, k] of e) { const wx = x - px, wy = y - py; let t = (wx * ex + wy * ey) * k; t = t < 0 ? 0 : t > 1 ? 1 : t; const bx = wx - ex * t, by = wy - ey * t, q = bx * bx + by * by; if (q < d) d = q; const a = y >= py, b = y < qy, c = ex * wy > ey * wx; if (a === b && b === c) s = -s; } return s * sqrt(d); }; };
/** A plate cut to an outline: pts are drawn in the plane of u and v through c, h is half its thickness. s: how steeply it thickens from a sharp edge. bow: how much it curves along u. */
export const slab = (C, c, u, v, pts, h, m, o = {}) => {
  const U = unit(u), W = unit(cross(U, v)), V = cross(W, U); if (!o.cut) return C.plate(c, U, V, W, pts, h, m, o);
  const f = outline(pts), s = o.s || 0, bow = o.bow || 0, k = s || bow ? 0.82 : 1, R = max(...pts.map((p) => hyp(p[0], p[1]) + abs(bow) * p[0] * p[0])) + h;
  return C.add((x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const a = x * U[0] + y * U[1] + z * U[2], b = x * V[0] + y * V[1] + z * V[2], w = abs(x * W[0] + y * W[1] + z * W[2] - bow * a * a) - h, q = f(a, b), n = s ? max(w, w + h - 0.0035 + q * s) : w; return (q > 0 && n > 0 ? hyp(q, n) : max(q, n)) * k; }, c, R, m, o);
};
/** A horn or a spike through a few points, sharp at the end. */
export const horn = (C, pts, r, m, o) => C.curve(pts, r, m, { r2: 0.0034, n: (pts.length - 1) * 2 + 1, ...o });
/** Draws part of a model somewhere else, and turned over if flip is -1. */
export const moved = (C, d, fn, flip = 1) => { const lo = C.lo, hi = C.hi, n = C.s.length, from = C.mesh.length; C.lo = [9, 9, 9]; C.hi = [-9, -9, -9]; fn(C); shifted(C, from, d, flip); for (const s of C.s.slice(n)) { const f = s.f; s.f = (x, y, z) => f(x - d[0], (y - d[1]) * flip, z - d[2]); s.cx += d[0]; s.cy = s.cy * flip + d[1]; s.cz += d[2]; } const a = C.lo, b = C.hi; C.lo = lo.map((v, i) => min(v, (i === 1 && flip < 0 ? -b[1] : a[i]) + d[i])); C.hi = hi.map((v, i) => max(v, (i === 1 && flip < 0 ? -a[1] : b[i]) + d[i])); return C; };

/** Nobody is inside: an opening straight down, r wide and h deep either way. */
export const hollow = (C, c, r, h) => C.can([c[0], c[1], c[2] - h], [c[0], c[1], c[2] + h], r, rubber, { cut: 1, r: 0.004 });
/** The Hewer's bare arms, and the coil of chain on their hip: the hook at its end is a part of its own, see heroes.js. */
export const SKIN = M('#a8714f', 0.52, 0, { tex: 'skin' }), coil = (C, a, b) => C.rows(4, (i) => C.ring([-0.012, -0.122 - i * 0.0145, -0.052], 0.062 - (i % 2) * 0.006, 0.0105, i % 2 ? a : b, { ax: 1 })).box([-0.012, -0.142, 0.008], [0.014, 0.036, 0.011], a, { r: 0.004 }).box([-0.012, -0.142, -0.112], [0.01, 0.034, 0.009], a, { r: 0.004 });
