// QR codes, drawn by the game itself. What the squares mean is an open standard (ISO 18004). Reading one from a camera is in scan.js, which shares the first half of this.
/** How many letters of spare every block has, and how many blocks there are, for sizes 1 to 20. L survives about 7% of damage, M about 15%. */
export const SPARE = { L: [[7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28], [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8]], M: [[10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26], [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16]] };
export const BIGGEST = 20, MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];
/** Sums in which every number is a byte. EXP and LOG turn times into plus. */
export const EXP = new Uint8Array(512), LOG = new Uint8Array(256); for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x <<= 1; if (x > 255) x ^= 0x11d; }
export const times = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
/** What is left after dividing by a fixed number, put behind the bits: how the size and the pattern are written, so that they can be read with a few squares wrong. */
const tail = (n, by, bits) => { let r = n << bits; for (let i = 31; i >= bits; i--) if ((r >>> i) & 1) r ^= by << (i - bits); return (n << bits) | r; };
export const formOf = (level, mask) => tail(((level === 'L' ? 1 : 0) << 3) | mask, 0x537, 10) ^ 0x5412;

/** Where the small squares go that help a camera with a code held at an angle. */
export function helpers(v) { if (v === 1) return []; const n = Math.floor(v / 7) + 2, step = Math.floor((v * 8 + n * 3 + 5) / (n * 4 - 4)) * 2, l = [6]; for (let i = n - 2; i >= 0; i--) l.push(v * 4 + 10 - i * step); return l; }
/** Everything in a code of this size that is always the same. dark: the squares. set: which of them are taken. */
export function frame(v) {
  const n = v * 4 + 17, dark = new Uint8Array(n * n), set = new Uint8Array(n * n), put = (x, y, on) => { if (x >= 0 && y >= 0 && x < n && y < n) { dark[y * n + x] = on ? 1 : 0; set[y * n + x] = 1; } };
  for (let i = 0; i < n; i++) { put(6, i, i % 2 === 0); put(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let y = -4; y < 5; y++) for (let x = -4; x < 5; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); put(cx + x, cy + y, d !== 2 && d !== 4); }
  const l = helpers(v); l.forEach((cx, i) => l.forEach((cy, j) => { if ((!i && !j) || (!i && j === l.length - 1) || (i === l.length - 1 && !j)) return; for (let y = -2; y < 3; y++) for (let x = -2; x < 3; x++) put(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1); }));
  for (const [x, y] of formAt(n).flat()) put(x, y, false); put(8, n - 8, true);
  if (v > 6) { const bits = tail(v, 0x1f25, 12); for (let i = 0; i < 18; i++) { const a = n - 11 + (i % 3), b = Math.floor(i / 3), on = (bits >> i) & 1; put(a, b, on); put(b, a, on); } }
  return { n, dark, set };
}
/** Where the 15 squares are that say how the rest is written, twice. */
export const formAt = (n) => [Array.from({ length: 15 }, (_, i) => (i < 6 ? [8, i] : i < 8 ? [8, i + 1] : i === 8 ? [7, 8] : [14 - i, 8])), Array.from({ length: 15 }, (_, i) => (i < 8 ? [n - 1 - i, 8] : [8, n - 15 + i]))];
/** The free squares in the order they are filled: up and down in columns of two, from the bottom right. */
export function trail({ n, set }) { const l = []; for (let r = n - 1; r >= 1; r -= 2) { if (r === 6) r = 5; for (let k = 0; k < n; k++) for (let j = 0; j < 2; j++) { const x = r - j, y = ((r + 1) & 2) === 0 ? n - 1 - k : k; if (!set[y * n + x]) l.push(y * n + x); } } return l; }
/** How the bytes are shared out. Returns the length of each block without its spare, the spare each has, and all of it together. */
export function shares(v, level) { const free = frame(v).set.reduce((s, x) => s + !x, 0) >> 3, per = SPARE[level][0][v - 1], many = SPARE[level][1][v - 1], short = many - (free % many), len = Math.floor(free / many) - per; return { free, per, blocks: Array.from({ length: many }, (_, i) => len + (i >= short ? 1 : 0)) }; }

function spareOf(data, per) {
  let by = [1]; for (let i = 0; i < per; i++) { const next = Array(by.length + 1).fill(0); by.forEach((c, j) => { next[j] ^= c; next[j + 1] ^= times(c, EXP[i]); }); by = next; }
  const r = Array(per).fill(0); for (const b of data) { const f = b ^ r.shift(); r.push(0); if (f) for (let i = 0; i < per; i++) r[i] ^= times(by[i + 1], f); } return r;
}
/** How hard a pattern would be to read: long runs, blocks of one shade, shapes like the three corners, and too much black or white. */
function muddle(m, n) {
  let bad = 0, black = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = m[y * n + x]; black += c; if (x && y && m[y * n + x - 1] === c && m[(y - 1) * n + x] === c && m[(y - 1) * n + x - 1] === c) bad += 3; }
  for (const at of [(a, b) => m[a * n + b], (a, b) => m[b * n + a]]) for (let a = 0; a < n; a++) { let run = 0, last = -1, bits = 0; for (let b = 0; b < n; b++) { const c = at(a, b); if (c === last) { run++; if (run === 5) bad += 3; else if (run > 5) bad++; } else { run = 1; last = c; } bits = ((bits << 1) | c) & 0x7ff; if (b > 9 && (bits === 0x5d0 || bits === 0x05d)) bad += 40; } }
  return bad + Math.floor(Math.abs((black * 20) / (n * n) - 10)) * 10;
}
/** @returns {{ n: number, dark: Uint8Array, v: number }} the squares of the smallest code this text fits in, or null if it is too long. It takes the sturdier kind if that is no bigger. */
export function qr(text) {
  const raw = new TextEncoder().encode(text), room = (v, l) => shares(v, l).blocks.reduce((s, x) => s + x, 0) - (v < 10 ? 2 : 3); let v = 1; while (v <= BIGGEST && room(v, 'L') < raw.length) v++; if (v > BIGGEST) return null; const level = room(v, 'M') >= raw.length ? 'M' : 'L';
  const { blocks, per } = shares(v, level), size = blocks.reduce((s, x) => s + x, 0), bits = [], add = (x, k) => { for (let i = k - 1; i >= 0; i--) bits.push((x >> i) & 1); }; add(4, 4); add(raw.length, v < 10 ? 8 : 16); for (const b of raw) add(b, 8); add(0, Math.min(4, size * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const all = Array.from({ length: bits.length / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((s, b) => s * 2 + b, 0)); for (let p = 0; all.length < size; p++) all.push(p % 2 ? 0x11 : 0xec);
  let at = 0; const data = blocks.map((k) => all.slice(at, at += k)), spare = data.map((d) => spareOf(d, per)), mixed = []; for (const set of [data, spare]) for (let i = 0; i < Math.max(...set.map((d) => d.length)); i++) for (const d of set) if (i < d.length) mixed.push(d[i]);
  const F = frame(v), { n } = F, path = trail(F); let best = null; path.forEach((i, k) => { F.dark[i] = (mixed[k >> 3] >> (7 - (k & 7))) & 1; });
  for (let q = 0; q < 8; q++) { const dark = F.dark.slice(); for (const i of path) if (!MASKS[q](i % n, Math.floor(i / n))) dark[i] ^= 1; const form = formOf(level, q); for (const l of formAt(n)) l.forEach(([x, y], i) => { dark[y * n + x] = (form >> i) & 1; }); const bad = muddle(dark, n); if (!best || bad < best.bad) best = { bad, dark }; }
  return { n, v, level, dark: best.dark };
}
const drawn = new Map();
/** The same as a picture, sharp at any size, with the white edge that a camera needs. Empty if the text does not fit. */
export function qrPicture(text, label) {
  if (!drawn.has(text)) { const q = qr(text); let d = ''; if (q) for (let y = 0; y < q.n; y++) for (let x = 0, w; x < q.n; x += w) { w = 1; if (!q.dark[y * q.n + x]) continue; while (x + w < q.n && q.dark[y * q.n + x + w]) w++; d += `M${x + 4} ${y + 4}h${w}v1h-${w}z`; } if (drawn.size > 8) drawn.clear(); drawn.set(text, q ? [q.n + 8, d] : null); }
  const p = drawn.get(text); return p ? `<svg class="qr" viewBox="0 0 ${p[0]} ${p[0]}" shape-rendering="crispEdges" role="img" aria-label="${label}"><path fill="#fff" d="M0 0h${p[0]}v${p[0]}H0z"/><path fill="#000" d="${p[1]}"/></svg>` : '';
}
