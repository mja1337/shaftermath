// Ultra only, and only down the mine: the tops of built walls. Everywhere else a wall ends in one flat lid. Here it looks like something that was built, used and
// neglected: stones laid one by one, plaster broken back to the brick, and the pipes and cables that run along the top from room to room.
// Pure number crunching, like level.js, which calls it. Nothing stands higher than HIGH above the wall, or it would hide what is behind.
import { noise3, TEX } from './sculpt.js';

export const HIGH = 0.26;
const { min, max, hypot, abs, floor } = Math, mix = (a, b, t) => a + (b - a) * t, step = (a, b, v) => { v = min(1, max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
const S = TEX.steel, P = TEX.paint, B = TEX.brick, C = TEX.concrete, T = TEX.wood, DARK = [0.34, 0.35, 0.37], IRON = [0.44, 0.45, 0.46], WIRE = [0.15, 0.15, 0.16], COP = [0.72, 0.42, 0.26], VERD = [0.3, 0.46, 0.4], RUST = [0.46, 0.34, 0.27];

/** What each kind of wall is topped with. rim: what its face is made of, bite: how far that has broken away, core: what is inside, lay: laid stone by stone instead, run: what may run along the top. */
const TOPS = {
  1: { plates: [S, [0.36, 0.38, 0.41], 0.7], core: [S, [0.2, 0.2, 0.21]], run: ['cables', 'pipes', 'cables', ''], spill: 0.5 },
  3: { lay: [P, [0.19, 0.34, 0.31], 2, 0.27], core: [B, [0.32, 0.33, 0.31]], run: ['brass', '', 'brass'], spill: 0.12 }, 4: { lay: [B, [0.42, 0.4, 0.38], 4, 0.23], core: [B, [0.33, 0.31, 0.3]], run: ['brass', '', ''], spill: 0.3 },
  5: { rim: [TEX.plaster, [0.5, 0.5, 0.48], 0.07], bite: 0.1, core: [B, [0.38, 0.36, 0.35]], run: ['duct', 'conduit', 'cables', 'conduit'], spill: 0.2 }, 6: { rim: [T, [0.36, 0.25, 0.17], 0.09], bite: 0, core: [T, [0.26, 0.22, 0.19]], run: ['conduit', ''], spill: 0 },
  7: { planks: [T, [0.38, 0.32, 0.27]], core: [T, [0.16, 0.14, 0.13]], run: [], spill: 0 }, 8: { rim: [C, [0.46, 0.46, 0.46], 0.12], bite: 0.16, core: [C, [0.34, 0.33, 0.32]], run: ['pipes', 'cables', 'pipes'], spill: 0.45, bars: 0.5 },
  13: { plates: [P, [0.13, 0.27, 0.21], 0.05], trim: COP, core: [P, [0.05, 0.09, 0.07]], run: ['copper', 'copper', ''], spill: 0 },
};
export const topped = (l) => Boolean(TOPS[l]);

/** Gives a function that dresses the top of one wall. m: the mesh to add to, at, W and L: open floor, how tall a wall stands and what it is made of, all by tile. */
export function dresser({ m, at, W, L, hash, seed }) {
  const like = (x, y, w) => W(x, y) === w && topped(L(x, y)), tall = (x, y) => like(x, y, 1) && L(x, y) !== 7;
  /** A flat piece with its own normal, turned the way of up. */
  const quad = (a, b, c, d, up, layer, col, ao, mt = 0) => {
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = hypot(...n) || 1, s = (n[0] * up[0] + n[1] * up[1] + n[2] * up[2] < 0 ? -1 : 1) / l; n = n.map((q) => q * s);
    const k = [a, b, c, d].map((p, i) => m.v(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], 0, ao[i] ?? ao[0], layer, 1, mt)); m.idx.push(k[0], k[1], k[2], k[0], k[2], k[3]);
  };
  /** How much has broken off the edge at a spot: mostly nothing, then a bite. It depends only on the place, so two pieces that meet agree. */
  const bitten = (x, y) => step(0.12, 0.34, noise3(x * 1.7 + seed, y * 1.7, 4.4)) * (0.45 + 0.55 * hash(Math.round(x * 24), Math.round(y * 24), 7)) + 0.09 * hash(Math.round(x * 24), Math.round(y * 24), 8);
  /** The skin of the wall, standing up round what is inside it. side: 0 +x, 1 -x, 2 +y, 3 -y. */
  const rim = (x, y, z, side, open, top, low) => {
    const [layer, col, t] = top.rim, N = 9, d = side > 1, out = side & 1 ? -1 : 1, ov = 0.004, n = d ? [0, out, 0] : [out, 0, 0], e0 = open[d ? 1 : 3] ? -ov : 0, e1 = open[d ? 0 : 2] ? 1 + ov : 1, r = 0.014, bite = top.bite * (low ? 0.5 : 1);
    const at3 = (u, inn, h) => { const o = out > 0 ? 1 + ov - inn : inn - ov; return d ? [x + u, y + o, h] : [x + o, y + u, h]; }; let was = null; for (let i = 0; i <= N; i++) {
      const u = mix(e0, e1, i / N), p = at3(u, 0, 0), b = bitten(p[0], p[1]) * bite, h = z + 0.035 - b, eat = b * 0.42, now = [at3(u, -0.001, z - 0.14), at3(u, eat, h - r), at3(u, eat + r, h), at3(u, max(t, eat + r + 0.01), h - b * 0.3), at3(u, max(t, eat + r + 0.01) + 0.004, z - 0.05)];
      if (was) { const raw = b > 0.022 || was.b > 0.022, l2 = raw ? top.core[0] : layer, c2 = raw ? top.core[1].map((v) => v * 1.18) : col; quad(was.q[0], now[0], now[1], was.q[1], n, layer, col, [0.95]); quad(was.q[1], now[1], now[2], was.q[2], [n[0], n[1], 1], l2, c2, [1]); quad(was.q[2], now[2], now[3], was.q[3], [0, 0, 1], l2, c2, [1]); quad(was.q[3], now[3], now[4], was.q[4], [-n[0], -n[1], 0.2], l2, c2.map((v) => v * 0.8), [0.8, 0.8, 0.35, 0.35]); } was = { q: now, b };
    }
  };
  /** What is inside: rough, a little sunken, and dark where it meets the skin. */
  const core = (x, y, z, open, top, amp, sink) => {
    const [layer, col] = top.core, N = 5, zz = (u, v) => { const X = x + u, Y = y + v; return z - sink + noise3(X * 2.7, Y * 2.7, seed) * amp + noise3(X * 7.1, Y * 7.1, 3) * amp * 0.5; }, far = (u, v) => min(open[0] ? 1 - u : 1, open[1] ? u : 1, open[2] ? 1 - v : 1, open[3] ? v : 1), id = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = i / N, v = j / N, h = zz(u, v), e = 0.06, nx = (h - zz(u + e, v)) / e, ny = (h - zz(u, v + e)) / e, l = hypot(nx, ny, 1), k = 0.9 + 0.25 * noise3((x + u) * 1.1, (y + v) * 1.1, 9); id.push(m.v(x + u, y + v, h, nx / l, ny / l, 1 / l, col[0] * k, col[1] * k, col[2] * k, 0, mix(0.4, 1, step(0.03, 0.24, far(u, v))), layer, 1, layer === S ? 0.5 : 0)); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; m.idx.push(id[a], id[a + 1], id[a + N + 1], id[a + N + 1], id[a + 1], id[a + N + 2]); }
  };
  /** Stones laid along the edge, each a little off from the next. Now and then one is gone. */
  const stones = (x, y, z, side, open, top, low) => {
    const [layer, col, n, deep] = top.lay, d = side > 1, out = side & 1 ? -1 : 1, a0 = open[d ? 1 : 3] && !d ? deep : 0, a1 = open[d ? 0 : 2] && !d ? 1 - deep : 1; for (let i = 0; i < n; i++) { // the two sides along x stop where those along y begin
      const q = (k) => hash(x * 11 + i * 3 + side, y * 7 + k, seed + 21), u0 = mix(a0, a1, i / n), u1 = mix(a0, a1, (i + 1) / n), gap = 0.006 + q(1) * 0.006; if (!low && q(2) < 0.05) continue;
      const o0 = -0.012 - q(3) * 0.01, o1 = deep - q(4) * 0.02, lo = out > 0 ? 1 - o1 : o0, hi = out > 0 ? 1 - o0 : o1, k = 0.88 + q(5) * 0.24, up = z + 0.045 + q(6) * 0.022, c = col.map((v) => v * k), b = 0.016 + q(7) * 0.014, go = (e0, e1, h) => (d ? m.box(x + e0, y + lo, z - 0.06, x + e1, y + hi, h, layer, c, { b, ao: 0.97 }) : m.box(x + lo, y + e0, z - 0.06, x + hi, y + e1, h, layer, c, { b, ao: 0.97 }));
      if (q(8) < 0.16) { const s = mix(u0, u1, 0.35 + q(9) * 0.3); go(u0 + gap, s - 0.008, up); go(s + 0.008, u1 - gap, up - 0.012 - q(10) * 0.02); } else go(u0 + gap, u1 - gap, up); // this one has cracked in two
    }
  };
  /** Cover plates, each fixed on its own. On clean walls they all lie true. */
  const plates = (x, y, z, open, top, low) => {
    const [layer, col, mt] = top.plates, neat = Boolean(top.trim), q = (k) => hash(x * 13 + k, y * 5, seed + 27), ov = 0.012, e = [open[0] ? 1 + ov : 1, open[1] ? -ov : 0, open[2] ? 1 + ov : 1, open[3] ? -ov : 0], g = 0.007, half = q(1) < 0.5, cut = 0.5 + (neat ? 0 : (q(2) - 0.5) * 0.3);
    for (const i of [0, 1]) { if (!neat && !low && q(3 + i) < 0.07) continue; const jz = neat ? 0 : (q(5 + i) - 0.5) * 0.02, k = neat ? 1 : 0.86 + q(7 + i) * 0.26, x0 = half && i ? x + cut + g : x + e[1] + g, x1 = half && !i ? x + cut - g : x + e[0] - g, y0 = !half && i ? y + cut + g : y + e[3] + g, y1 = !half && !i ? y + cut - g : y + e[2] - g, h = z + (low ? 0.03 : 0.05) + jz; m.box(x0, y0, z - 0.05, x1, y1, h, layer, col.map((v) => v * k), { metal: mt, b: 0.014 }); for (const a of [x0 + 0.055, x1 - 0.055]) for (const b of [y0 + 0.055, y1 - 0.055]) m.pipe([a, b, h - 0.004], [a, b, h + 0.011], 0.017, S, neat ? COP : IRON, { n: 6, metal: 0.9 }); }
    if (neat) for (let s = 0; s < 4; s++) if (open[s]) { const o = s & 1 ? -0.012 : 1.012, a = s > 1 ? [x + (open[1] ? -0.012 : 0), y + o] : [x + o, y + (open[3] ? -0.012 : 0)], b = s > 1 ? [x + (open[0] ? 1.012 : 1), y + o] : [x + o, y + (open[2] ? 1.012 : 1)], h = z + (low ? 0.012 : 0.03); m.pipe([...a, h], [...b, h], 0.018, S, top.trim, { n: 8, metal: 0.9 }); }
  };
  /** A boardwalk: boards laid side by side, always with the grain, which runs along x. Where they are long their ends are never in line. Each is made once, at the tile it starts on. */
  const planks = (x, y, z, top) => {
    const [layer, col] = top.planks, ok = (v) => like(v, y, 2) && L(v, y) === L(x, y), wide = ok(x - 1) || ok(x + 1);
    for (let i = 0; i < 4; i++) {
      const q = (k) => hash(y * 9 + i, k, seed + 31), shift = floor(q(1) * 3), joint = (v) => wide && (v + shift) % 3 === 0, off = 0.12 + q(2) * 0.76, a = y + i / 4 + 0.004 + q(3) * 0.009, b = y + (i + 1) / 4 - 0.004 - q(4) * 0.009, end = (v) => { while (ok(v) && !joint(v)) v++; return ok(v) ? v + off - 0.006 : v + 0.005 + hash(y * 9 + i, 5, seed) * 0.05; };
      const lay = (from, to, id) => { const k = hash(y * 9 + i, id, seed + 33), h = z + 0.01 + hash(y * 9 + i, id, seed + 34) * 0.024; m.box(from, a, z - 0.045, to, b, h, layer, col.map((v) => v * (0.76 + k * 0.42)), { b: 0.008 }); };
      if (!ok(x - 1)) lay(x - 0.005 - hash(y * 9 + i, 6, seed) * 0.05, joint(x) ? x + off - 0.006 : end(x + 1), x * 2); if (joint(x)) lay(x + off + 0.006, end(x + 1), x * 2 + 1);
    }
  };

  // ---------- what runs along the top ----------
  const bar = (a, b, r, layer, col, o) => m.pipe(a, b, r, layer, col, o);
  /** From the middle of one wall to the middle of the next. off: how far to one side it lies. */
  const run = (kind, x, y, d, z, q) => {
    const go = (off, h, r, layer, col, o) => (d ? bar([x + 0.5 + off, y + 0.5, h], [x + 0.5 + off, y + 1.5, h], r, layer, col, o) : bar([x + 0.5, y + 0.5 + off, h], [x + 1.5, y + 0.5 + off, h], r, layer, col, o)), clip = (off, h, r, u, w, col) => (d ? bar([x + 0.5 + off, y + 0.5 + u, h], [x + 0.5 + off, y + 0.5 + u + w, h], r, S, col, { n: 10 }) : bar([x + 0.5 + u, y + 0.5 + off, h], [x + 0.5 + u + w, y + 0.5 + off, h], r, S, col, { n: 10 })), wide = (off, half, z0, z1, u0, u1, layer, col, o) => (d ? m.box(x + 0.5 + off - half, y + 0.5 + u0, z0, x + 0.5 + off + half, y + 0.5 + u1, z1, layer, col, o) : m.box(x + 0.5 + u0, y + 0.5 + off - half, z0, x + 0.5 + u1, y + 0.5 + off + half, z1, layer, col, o));
    const u = (d ? y : x), odd = u % 2 === 0; if (kind === 'pipes') { go(0.1, z + 0.075, 0.055, S, RUST, { n: 12 }); go(-0.06, z + 0.05, 0.032, S, IRON, { n: 8 }); if (odd) clip(0.1, z + 0.075, 0.07, 0.4, 0.06, DARK); wide(0.02, 0.17, z, z + 0.045, 0.12, 0.17, S, DARK, { metal: 0.7, b: 0.006 }); }
    else if (kind === 'brass') { go(-0.02, z + 0.07, 0.05, S, q < 0.5 ? [0.56, 0.44, 0.24] : VERD, { n: 12 }); if (odd) for (const k of [0.3, 0.38]) clip(-0.02, z + 0.07, 0.066, k, 0.035, [0.5, 0.42, 0.26]); } else if (kind === 'copper') { go(0.1, z + 0.085, 0.034, S, COP, { n: 12 }); go(0.0, z + 0.085, 0.034, S, COP, { n: 12 }); go(-0.11, z + 0.08, 0.026, P, [0.8, 0.78, 0.7], { n: 10, metal: 0 }); wide(-0.005, 0.18, z + 0.03, z + 0.062, 0.24, 0.29, P, [0.1, 0.19, 0.15], { b: 0.006 }); }
    else if (kind === 'conduit') { for (const [o, r] of [[-0.09, 0.02], [-0.03, 0.02], [0.05, 0.028]]) go(o, z + 0.03 + r, r, S, IRON, { n: 8, metal: 0.8 }); wide(-0.02, 0.13, z, z + 0.045, 0.2, 0.235, S, DARK, { metal: 0.7, b: 0.004 }); if (odd) wide(0.05, 0.06, z + 0.01, z + 0.1, 0.62, 0.74, S, [0.42, 0.43, 0.42], { metal: 0.6, b: 0.012 }); } else if (kind === 'duct') { wide(0, 0.17, z - 0.02, z + 0.13, -0.002, 1.002, S, [0.47, 0.49, 0.5], { metal: 0.75, b: 0.014 }); wide(0, 0.186, z - 0.02, z + 0.143, -0.018, 0.018, S, [0.43, 0.445, 0.455], { metal: 0.75, b: 0.006 }); }
    else for (let i = 0; i < 5; i++) { // cables, slack between their ties
      const o = -0.09 + i * 0.045, sway = (t) => o + noise3((u + t) * 0.9, i * 3.3, d * 7 + 1) * 0.07, col = [WIRE, WIRE, [0.36, 0.13, 0.1], WIRE, [0.4, 0.34, 0.14]][i], r = 0.013 + (i % 2) * 0.004; for (let k = 0; k < 3; k++) { const p = (t) => (d ? [x + 0.5 + sway(t), y + 0.5 + t, z + 0.022 + (i % 2) * 0.012] : [x + 0.5 + t, y + 0.5 + sway(t), z + 0.022 + (i % 2) * 0.012]); bar(p(k / 3), p((k + 1) / 3), r, P, col, { n: 5, metal: 0 }); } }
  };
  /** Three walls in a row at least: a pipe two paces long goes nowhere. */
  const far = (x, y, d) => { let n = 1; for (const s of [1, -1]) for (let i = 1; i < 3 && (d ? tall(x, y + s * i) : tall(x + s * i, y)); i++) n++; return n > 2; };
  const lineOf = (x, y, d) => { if (!far(x, y, d)) return ''; const top = TOPS[L(x, y)], a = top.run; return a.length ? a[floor(hash(d ? x : y, d * 5 + 2, seed + 41) * a.length)] : ''; };
  const runs = (x, y, z) => {
    const has = [0, 1].map((d) => { const n = d ? [x, y + 1] : [x + 1, y], b = d ? [x, y - 1] : [x - 1, y]; const on = (p, q) => (tall(...p) && tall(...q) ? lineOf(...p, d) : ''); return [on([x, y], n), on(b, [x, y])]; }); for (const d of [0, 1]) if (has[d][0]) run(has[d][0], x, y, d, z, hash(d ? x : y, 3, seed + 43));
    const [[e, w], [s, n]] = has, count = [e, w, s, n].filter(Boolean).length, turns = Boolean((e || w) && (s || n)); if (!count) return; const X = x + 0.5, Y = y + 0.5, neat = L(x, y) === 13;
    if (turns) { m.box(X - 0.2, Y - 0.2, z - 0.01, X + 0.2, Y + 0.2, z + 0.15, neat ? P : S, neat ? [0.14, 0.3, 0.23] : [0.38, 0.39, 0.4], { metal: neat ? 0.05 : 0.7, b: 0.018 }); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.pipe([X + a * 0.155, Y + b * 0.155, z + 0.146], [X + a * 0.155, Y + b * 0.155, z + 0.16], 0.016, S, neat ? COP : IRON, { n: 6 }); } else if (count === 1) m.box(X - 0.15, Y - 0.15, z - 0.02, X + 0.15, Y + 0.15, z + 0.135, neat ? P : S, neat ? [0.14, 0.3, 0.23] : DARK, { metal: neat ? 0.05 : 0.7, b: 0.02 }); // where it goes down into the wall
  };
  /** Bits that came off, and what grows out of broken concrete. */
  const spill = (x, y, z, top) => { const q = (k) => hash(x * 17 + k, y * 13, seed + 47), n = q(0) < top.spill ? 2 + floor(q(1) * 4) : 0; for (let i = 0; i < n; i++) { const a = x + 0.12 + q(i * 5 + 2) * 0.76, b = y + 0.12 + q(i * 5 + 3) * 0.76, s = 0.018 + q(i * 5 + 4) * 0.038, l = top.core[0] === S ? TEX.cliff : top.core[0]; m.box(a - s, b - s * 0.8, z - 0.05, a + s, b + s * 0.8, z + s * 0.7, l, top.core[1].map((v) => max(0.3, v) * (0.95 + q(i + 40) * 0.3)), { b: s * 0.5 }); } if (top.bars && q(60) < top.bars) for (let i = 0; i < 3; i++) { const a = x + 0.2 + q(61 + i) * 0.6, b = y + 0.2 + q(65 + i) * 0.6, h = z + 0.04 + q(69 + i) * 0.1; m.pipe([a, b, z - 0.05], [a + 0.01, b, h], 0.01, S, RUST, { n: 5 }); m.pipe([a + 0.01, b, h], [a + 0.01 + (q(73 + i) - 0.5) * 0.16, b + (q(77 + i) - 0.5) * 0.16, h + 0.03], 0.01, S, RUST, { n: 5 }); } };

  return (x, y) => {
    const kind = L(x, y), w = W(x, y), top = TOPS[kind], low = w === 2, z = (low ? 0.34 : 1.5) + (top?.planks ? 0 : 0.034); if (!top || (kind === 7 && !low)) return;
    const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => !(like(x + a, y + b, w) && (low || L(x + a, y + b) !== 7)));
    if (top.planks) { planks(x, y, z, top); return; } if (top.plates) { core(x, y, z, open, top, 0.01, 0.03); plates(x, y, z, open, top, low); } else { core(x, y, z, open, top, low ? 0.014 : 0.03, low ? 0.006 : 0.02); for (let s = 0; s < 4; s++) if (open[s]) (top.lay ? stones : rim)(x, y, z, s, open, top, low); }
    const up = top.plates ? z + 0.05 : z - 0.012; if (!low) { runs(x, y, up); spill(x, y, up, top); }
  };
}
