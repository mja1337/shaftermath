// What the sculptures in gear.js and deep.js are made of: metals, lights, and shapes that are needed again and again.
import { M } from '../../src/render/gl/sculpt.js';
const { cos, sin, PI, abs, max, hypot } = Math;

export const st = M('#c9cdd1', 0.3, 1), dk = M('#565b62', 0.4, 1), gm = M('#2c2f35', 0.36, 1), rb = M('#15161a', 0.8), br = M('#c8963e', 0.3, 1), cu = M('#b86b40', 0.35, 1), ir = M('#6a625a', 0.7, 0.8, { tex: 'rust' });
export const T = M('#f4f4f4', 0.32, 1, { tint: 1 }), TD = M('#8d8d8d', 0.4, 1, { tint: 1 }), TP = M('#ffffff', 0.4, 0.12, { tint: 1 });
export const G = M('#ffffff', 0.3, 0, { glow: 1, tint: 1 }), Gs = M('#ffffff', 0.3, 0, { glow: 0.5, tint: 1 }), GEM = M('#ffffff', 0.08, 0, { glow: 1, tint: 1, tex: 'glaze' }), GEMs = M('#ffffff', 0.08, 0, { glow: 0.55, tint: 1, tex: 'glaze' });
export const cloth = (c) => M(c, 0.95, 0, { tex: 'cloth' }), wood = (c) => M(c, 0.6, 0, { tex: 'wood' }), paint = (c, r = 0.42) => M(c, r, 0.1), lamp = (c, g = 1) => M(c, 0.3, 0, { glow: g });
export const hide = (c) => M(c, 0.72, 0, { tex: 'hide' }), lea = hide('#74492a'), leaD = hide('#432a19'), web = cloth('#4a4a3a'), blk = cloth('#23262b'), oak = wood('#8a5a34'), haz = paint('#e8a81c'), red = paint('#b8301f'), wht = paint('#e4e6e8', 0.3);

/** What the camera treats in a way of its own instead of giving it a surface: ice, which it looks into, and steel with frost on its edges. */
export const ICE = 200, RIME = 201;
/** Set pieces and uniques of something that has no bare metal take their colour here instead. */
export const own = (v, m) => (v ? { ...m, c: M('#f4f4f4').c, tint: 1 } : m);

/** A cut crystal: flat sides round a line from a to b, coming to a point at the far end and, less sharply, at the near one. */
export const crystal = (C, a, b, r, mat, o = {}) => {
  const n = o.n || 6, d = b.map((v, i) => v - a[i]), L = hypot(...d), e = d.map((v) => v / L), h = abs(e[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; let u = cr(e, h); const l = hypot(...u); u = u.map((v) => v / l); const w = cr(e, u), tip = o.tip ?? r * 1.6, tail = o.tail ?? r * 0.8, ht = hypot(tip, r), hb = hypot(tail, r), A = Array.from({ length: n }, (_, i) => (i / n) * 2 * PI + (o.turn || 0)), cs = A.map((q) => [cos(q), sin(q)]);
  return C.add((x, y, z) => { x -= a[0]; y -= a[1]; z -= a[2]; const t = x * e[0] + y * e[1] + z * e[2], p = x * u[0] + y * u[1] + z * u[2], q = (x * w[0] + y * w[1] + z * w[2]) * (o.flat || 1); let m = -1e9; for (const [c, s] of cs) { const v = p * c + q * s; if (v > m) m = v; } return max(m - r, (m * tip + (t - L) * r) / ht, (m * tail - t * r) / hb) * 0.9; }, a.map((v, i) => (v + b[i]) / 2), L / 2 + r * 0.4, mat, o);
};
/** A smooth pipe through a list of points, r thick at the start and o.r2 at the end. */
export const tube = (C, pts, r, mat, o = {}) => {
  const n = o.n || (pts.length - 1) * 7, r2 = o.r2 ?? r, last = pts.length - 1, at = (t) => { const q = Math.min(last - 1e-4, t * last), i = Math.floor(q), f = q - i, g = (k) => pts[max(0, Math.min(last, k))], [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)); };
  for (let i = 0; i < n; i++) C.rod(at(i / n), at((i + 1) / n), r + (r2 - r) * (i / n), mat, { r2: r + (r2 - r) * ((i + 1) / n), m: o.m }); return C;
};
/** How far a point is from the edge of a flat outline, less than nothing inside it. */
export const outline = (pts) => (u, v) => { let d = 1e9, s = 1; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [ax, ay] = pts[i], [bx, by] = pts[j], ex = bx - ax, ey = by - ay, wx = u - ax, wy = v - ay, q = Math.min(1, max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey))), qx = wx - ex * q, qy = wy - ey * q; d = Math.min(d, qx * qx + qy * qy); const c1 = v >= ay, c2 = v < by, c3 = ex * wy > ey * wx; if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s; } return s * Math.sqrt(d); };
/** A sheet facing forwards, cut to an outline of [side, up] points, th thick each way and bent back at the sides. o.hole leaves only a frame. */
export const plate = (C, pts, x0, th, bend, mat, o = {}) => { const f = outline(pts), h = o.hole && outline(o.hole), y0 = o.y || 0, z0 = o.z || 0, R = max(...pts.map((p) => hypot(p[0], p[1]))) + th + bend, r = o.r ?? 0.015; return C.add((x, y, z) => { const e = f(y - y0, z - z0), g = h ? max(e, -h(y - y0, z - z0)) : e, b = (abs(x - x0 + bend * y * y) - th) / Math.sqrt(1 + 4 * bend * bend * y * y), p = g + r, q = b + r; return Math.min(max(p, q), 0) + hypot(max(p, 0), max(q, 0)) - r; }, [x0, y0, z0], R, mat, o); };
export const screw = (C, x, y, z, r = 0.04, m = st) => C.can([x, y - 0.03, z], [x, y + 0.016, z], r, m, { m: 1, r: 0.007 }).box([x, y + 0.02, z], [r * 0.7, 0.01, 0.007], rb, { m: 1, cut: 1, r: 0, rot: [0, 0.7, 0] });
export const slots = (C, n, x, y, z, dx, h, lean = 0.3, w = 0.017) => C.rows(n, (i) => C.box([x + i * dx, y, z], [w, 0.035, h], rb, { m: 1, cut: 1, r: 0.008, rot: [0, lean, 0] }));
export const strip = (C, x, y, z, w, h = 0.022, m = G, rot) => C.box([x, y, z], [w + 0.022, 0.02, h + 0.022], gm, { m: 1, r: 0.01, rot }).box([x, y + 0.012, z], [w, 0.018, h], m, { m: 1, r: 0.01, rot });
export const guard = (C, x, z, r = 0.15, m = gm) => C.ring([x, 0, z], r, 0.024, m, { ax: 1 }).rod([x - 0.02, 0, z + 0.12], [x + 0.03, 0, z - 0.07], 0.022, st);
export const handle = (C, x, z, h, m, o = {}) => { const a = o.lean ?? 0.28, d = o.w || 0.15, y = o.y || 0.12; C.box([x, 0, z], [d, y, h], m, { r: 0.06, rot: [0, a, 0] }); C.rows(o.n ?? 5, (i, t) => { const q = (t - 0.5) * h * 1.3; C.box([x + sin(a) * q, y, z + cos(a) * q], [d * 0.82, 0.012, 0.012], rb, { m: 1, cut: 1, r: 0.004, rot: [0, a, 0] }); }); C.box([x - sin(a) * h, 0, z - cos(a) * h], [d * 1.12, y * 1.12, 0.035], o.cap || gm, { r: 0.02, rot: [0, a, 0] }); };
export const sight = (C, x, z) => C.box([x, 0, z], [0.045, 0.02, 0.05], gm, { r: 0.012 });
/** Rounds in a row, points up or forwards. */
export const shell = (C, a, b, r, m = br) => { const d = [0, 1, 2].map((i) => b[i] - a[i]); C.can(a, b, r, m, { r: 0.008 }).can(a, a.map((v, i) => v + d[i] * 0.12), r * 1.14, br, { r: 0.006 }); return C; };
/** A band that goes round in an oval, th thick and h tall each way. */
export const hoop = (C, c, rx, ry, h, th, mat, o = {}) => C.add((x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const k = hypot(x / rx, y / ry), g = hypot(x / (rx * rx), y / (ry * ry)) || 1, e = (k * (k - 1)) / g, p = abs(e) - th + 0.015, q = abs(z) - h + 0.015; return (Math.min(max(p, q), 0) + hypot(max(p, 0), max(q, 0)) - 0.015) * 0.9; }, c, hypot(max(rx, ry) + th, h), mat, o);
/** Stands things round an oval, facing out: fn gets the place and the turn. */
export const round = (rx, ry, list, fn) => { for (const a of list) fn([rx * cos(a), ry * sin(a)], Math.atan2(sin(a) / ry, cos(a) / rx), a); };
