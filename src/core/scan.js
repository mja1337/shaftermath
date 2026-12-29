// Finds a QR code in a picture from a camera and reads it. For the codes this game draws (qr.js), so only plain text, sizes up to 20 and the two lower kinds of spare.
import { BIGGEST, EXP, LOG, MASKS, formAt, formOf, frame, shares, times, trail } from './qr.js';

/** Black or white, by comparing each spot with what is around it, so that a shadow or a bright corner does not matter. */
function ink(g, w, h, dark) {
  const sum = new Uint32Array((w + 1) * (h + 1)), out = new Uint8Array(w * h), R = Math.max(8, Math.round(Math.min(w, h) / 14)); for (let y = 0; y < h; y++) for (let x = 0, s = 0; x < w; x++) { s += g[y * w + x]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + s; }
  for (let y = 0; y < h; y++) { const t = Math.max(0, y - R) * (w + 1), b = Math.min(h, y + R + 1) * (w + 1), k = (b - t) / (w + 1); for (let x = 0; x < w; x++) { const l = Math.max(0, x - R), r = Math.min(w, x + R + 1); out[y * w + x] = g[y * w + x] * (r - l) * k * dark < sum[b + r] - sum[b + l] - sum[t + r] + sum[t + l] ? 1 : 0; } } return out;
}
/** One black, one white, three black, one white, one black: a line through any of the three corners looks like that, at every angle. Returns how wide it is, or 0. */
const corner = (r) => { const all = r[0] + r[1] + r[2] + r[3] + r[4], u = all / 7; return all > 6 && Math.abs(r[0] - u) < u * 0.7 && Math.abs(r[1] - u) < u * 0.7 && Math.abs(r[2] - 3 * u) < u * 1.6 && Math.abs(r[3] - u) < u * 0.7 && Math.abs(r[4] - u) < u * 0.7 ? all : 0; };
function corners(m, w, h) {
  const found = [], line = (x, y, dx, dy) => { // looks both ways from a spot in the middle. Returns how wide the corner is that way, and how far off its middle the spot was
    const at = (i) => { const X = x + dx * i, Y = y + dy * i; return X < 0 || Y < 0 || X >= w || Y >= h ? -1 : m[Y * w + X]; }, r = [0, 0, 0, 0, 0]; let i = 0, j = 1; if (at(0) !== 1) return null;
    for (; at(i) === 1; i--) r[2]++; for (; at(i) === 0; i--) r[1]++; for (; at(i) === 1; i--) r[0]++; for (; at(j) === 1; j++) r[2]++; const right = j; for (; at(j) === 0; j++) r[3]++; for (; at(j) === 1; j++) r[4]++; const all = corner(r); return all ? { all, off: right - r[2] / 2 - 0.5 } : null; };
  for (let y = 0; y < h; y += 2) { const r = [0, 0, 0, 0, 0]; let last = 0; for (let x = 0; x <= w; x++) { const c = x < w ? m[y * w + x] : 1 - last; if (c === last) { r[4]++; continue; }
    if (last === 1 && corner(r)) { const X = Math.round(x - r[4] - r[3] - r[2] / 2 - 0.5), v = line(X, y, 0, 1), Y = v && Math.round(y + v.off), q = v && line(X, Y, 1, 0); if (q && line(Math.round(X + q.off), Y, 1, 1)) { const cx = X + q.off, cy = y + v.off, size = (v.all + q.all) / 14, old = found.find((f) => Math.hypot(f.x - cx, f.y - cy) < f.size * 1.3 && Math.abs(f.size - size) < f.size * 0.3); if (old) { const n = old.n++; old.x = (old.x * n + cx) / (n + 1); old.y = (old.y * n + cy) / (n + 1); old.size = (old.size * n + size) / (n + 1); } else found.push({ x: cx, y: cy, size, n: 1 }); } }
    r.shift(); r.push(1); last = c; } }
  return found.sort((a, b) => b.n - a.n).slice(0, 9);
}
/** Every three that could be the corners of one code, the likeliest first, as top left, top right and bottom left. */
function threes(l) {
  const out = []; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) for (let k = j + 1; k < l.length; k++) {
    const p = [l[i], l[j], l[k]], d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), s = [[0, 1, 2], [1, 0, 2], [2, 0, 1]].map(([a, b, c]) => ({ a: p[a], b: p[b], c: p[c], far: d(p[b], p[c]) })).sort((x, y) => y.far - x.far)[0], { a, far } = s; let { b, c } = s; const ab = d(a, b), ac = d(a, c); if ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0) [b, c] = [c, b];
    const sizes = p.map((q) => q.size), odd = Math.abs(ab - ac) / (ab + ac) + Math.abs(far / Math.hypot(ab, ac) - 1) + (Math.max(...sizes) / Math.min(...sizes) - 1) * 0.5; if (odd < 1.1 && ab > a.size * 9) out.push({ a, b, c, odd }); }
  return out.sort((x, y) => x.odd - y.odd).slice(0, 6);
}
/** Turns a place in a flat square into a place in the picture, from what became of four points of it. */
function tilt(from, to) {
  const A = []; from.forEach(([x, y], i) => { const [X, Y] = to[i]; A.push([x, y, 1, 0, 0, 0, -x * X, -y * X, X], [0, 0, 0, x, y, 1, -x * Y, -y * Y, Y]); });
  for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; if (Math.abs(A[c][c]) < 1e-12) return null; for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; } }
  const q = A.map((r, i) => r[8] / r[i]); return (x, y) => { const z = q[6] * x + q[7] * y + 1; return [(q[0] * x + q[1] * y + q[2]) / z, (q[3] * x + q[4] * y + q[5]) / z]; };
}
/** Puts right up to half as many wrong bytes as there are spare ones. Returns whether it could. */
function mend(b, per) {
  const n = b.length, S = Array.from({ length: per }, (_, i) => b.reduce((s, x) => times(s, EXP[i]) ^ x, 0)); if (S.every((x) => !x)) return true;
  let C = [1], B = [1], L = 0, m = 1, last = 1; for (let i = 0; i < per; i++) { let d = S[i]; for (let j = 1; j <= L; j++) d ^= times(C[j] || 0, S[i - j]); if (!d) { m++; continue; } const f = EXP[LOG[d] + 255 - LOG[last]], T = C.slice(); for (let j = 0; j < B.length; j++) C[j + m] = (C[j + m] || 0) ^ times(f, B[j]); for (let j = 0; j < C.length; j++) C[j] ||= 0; if (2 * L <= i) { L = i + 1 - L; B = T; last = d; m = 1; } else m++; }
  if (L > per / 2) return false; const W = Array.from({ length: per }, (_, i) => { let s = 0; for (let j = 0; j <= i && j < C.length; j++) s ^= times(C[j], S[i - j]); return s; }); let hit = 0;
  for (let i = 0; i < n; i++) { const back = (255 - i) % 255, at = (l) => l.reduce((s, c, k) => s ^ (c ? EXP[(LOG[c] + back * k) % 255] : 0), 0); if (at(C)) continue; let slope = 0; for (let k = 1; k < C.length; k += 2) slope ^= C[k] ? EXP[(LOG[C[k]] + back * (k - 1)) % 255] : 0; if (!slope) return false; const o = at(W); if (o) b[n - 1 - i] ^= EXP[(LOG[o] + 255 - LOG[slope] + i) % 255]; hit++; }
  return hit === L && Array.from({ length: per }, (_, i) => b.reduce((s, x) => times(s, EXP[i]) ^ x, 0)).every((x) => !x);
}
/** What the squares say. sq(x, y): whether that one is black. Returns nothing if it makes no sense. */
function words(v, sq) {
  const n = v * 4 + 17; let best = { off: 4 }; for (const l of formAt(n)) { let got = 0; l.forEach(([x, y], i) => { got |= sq(x, y) << i; }); for (const level of ['L', 'M']) for (let mask = 0; mask < 8; mask++) { let off = 0; for (let d = got ^ formOf(level, mask); d; d &= d - 1) off++; if (off < best.off) best = { off, level, mask }; } } if (!best.level) return null;
  const { per, blocks } = shares(v, best.level), flip = MASKS[best.mask], bytes = []; trail(frame(v)).forEach((i, k) => { const x = i % n, y = Math.floor(i / n), on = sq(x, y) ^ (flip(x, y) ? 0 : 1); if (k & 7) bytes[k >> 3] = (bytes[k >> 3] << 1) | on; else bytes.push(on); });
  const parts = blocks.map(() => []); let at = 0; for (let i = 0; i < Math.max(...blocks); i++) blocks.forEach((len, b) => { if (i < len) parts[b].push(bytes[at++]); }); for (let i = 0; i < per; i++) for (const p of parts) p.push(bytes[at++]); if (!parts.every((p) => mend(p, per))) return null;
  const all = parts.flatMap((p) => p.slice(0, p.length - per)), bit = (i) => (all[i >> 3] >> (7 - (i & 7))) & 1; let q = 0; const take = (k) => { let s = 0; while (k--) s = s * 2 + bit(q++); return s; }, out = []; while (q + 4 <= all.length * 8) { const kind = take(4); if (!kind) break; if (kind !== 4) return null; const len = take(v < 10 ? 8 : 16); if (q + len * 8 > all.length * 8) return null; for (let i = 0; i < len; i++) out.push(take(8)); }
  return new TextDecoder().decode(Uint8Array.from(out));
}
/**
 * @param g how bright each spot is, from 0 to 255, row by row
 * @param dark how much darker than its surroundings a spot has to be to count as black. With a camera, try another one on every other picture
 * @returns what the code says, or null if there is none that can be read. It takes about 10 ms for a picture of 720 by 720
 */
export function scan(g, w, h, dark = 1.16) {
  const m = ink(g, w, h, dark), at = (x, y) => { const X = Math.round(x), Y = Math.round(y); return X < 0 || Y < 0 || X >= w || Y >= h ? 0 : m[Y * w + X]; };
  for (const { a, b, c } of threes(corners(m, w, h))) {
    // How big it is: the dotted lines between the corners have to come out as black, white, black
    const tries = []; for (let v = 1; v <= BIGGEST; v++) { const n = v * 4 + 17, k = n - 7, to = (x, y) => [a.x + ((x - 3) * (b.x - a.x) + (y - 3) * (c.x - a.x)) / k, a.y + ((x - 3) * (b.y - a.y) + (y - 3) * (c.y - a.y)) / k], est = (a.size + b.size + c.size) / 3 / (Math.hypot(b.x - a.x, b.y - a.y) / k); if (est < 0.55 || est > 1.9) continue; let good = 0; for (let i = 8; i < n - 8; i++) good += (at(...to(i, 6)) === 1 - (i % 2)) + (at(...to(6, i)) === 1 - (i % 2)); tries.push({ v, n, k, to, good: good / (n - 16) / 2 }); }
    for (const { v, n, k, to } of tries.sort((x, y) => y.good - x.good).slice(0, 3)) {
      // The small square near the fourth corner says how far the code is tilted away
      const ends = [], dx = [(b.x - a.x) / k, (b.y - a.y) / k], dy = [(c.x - a.x) / k, (c.y - a.y) / k];
      if (v > 1) { const [px, py] = to(n - 7, n - 7), R = Math.max(4, n * 0.16), S = 0.34, hits = []; for (let j = -R; j <= R; j += S) for (let i = -R; i <= R; i += S) { const x = px + dx[0] * i + dy[0] * j, y = py + dx[1] * i + dy[1] * j; if (!at(x, y)) continue; let s = 0; for (let q = -2; q < 3; q++) for (let p = -2; p < 3; p++) s += at(x + dx[0] * p + dy[0] * q, y + dx[1] * p + dy[1] * q) === (Math.max(Math.abs(p), Math.abs(q)) !== 1 ? 1 : 0) ? 1 : 0; if (s > 20) hits.push({ x, y, s, far: Math.hypot(i, j) }); }
        const groups = []; for (const q of hits.sort((x, y) => y.s - x.s)) { const g_ = groups.find((o) => Math.hypot(o.x / o.n - q.x, o.y / o.n - q.y) < Math.hypot(...dx) * 1.5); if (!g_) groups.push({ x: q.x, y: q.y, n: 1, s: q.s, far: q.far }); else if (q.s === g_.s) { g_.x += q.x; g_.y += q.y; g_.n++; } } for (const o of groups.sort((x, y) => y.s - y.far * 0.2 - (x.s - x.far * 0.2)).slice(0, 4)) ends.push([[n - 7, n - 7], [o.x / o.n, o.y / o.n]]); }
      ends.push([[n - 4, n - 4], to(n - 4, n - 4)]);
      for (const [p, q] of ends) { const place = tilt([[3, 3], [n - 4, 3], [3, n - 4], p], [[a.x, a.y], [b.x, b.y], [c.x, c.y], q]); if (!place) continue; const said = words(v, (x, y) => { let s = 0; for (const [i, j] of [[0, 0], [0.22, 0], [-0.22, 0], [0, 0.22], [0, -0.22]]) s += at(...place(x + i, y + j)); return s > 2 ? 1 : 0; }); if (said !== null) return said; }
    }
  }
  return null;
}
