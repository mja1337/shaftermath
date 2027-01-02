// The shape of the mine on Ultra: wall tops made piece by piece, floors with depth in them, and what lies below. It is for looks only, so nothing that any other setting shows may go missing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLevel } from '../src/render/gl/level.js';
import { HIGH, topped } from '../src/render/gl/dress.js';
import { PLACES, placeOf, layersOf } from '../src/render/gl/shape.js';
import { TEX } from '../src/render/gl/sculpt.js';

/** A room with a wall round it, a low wall across part of it and a pillar in the middle, all of one kind. */
const room = async (look, o = {}) => {
  const w = 14, h = 12, n = w * h, tiles = new Uint8Array(n), wall = new Uint8Array(n), at = (x, y) => y * w + x;
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) tiles[at(x, y)] = 1; tiles[at(7, 6)] = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!tiles[at(x, y)]) wall[at(x, y)] = y >= h - 2 ? 2 : 1;
  return buildLevel({ w, h, tiles, kind: new Uint8Array(n), wall, look: new Uint8Array(n).fill(look), rail: new Uint8Array(n), town: false, zone: 0, slum: false, seed: 5, objs: [], ...o });
};
const corners = (m) => { const f = new Float32Array(m.data.buffer, m.data.byteOffset, m.data.byteLength >> 2), out = []; for (let i = 0; i < f.length; i += 6) out.push([f[i], f[i + 1], f[i + 2]]); return out; };
const KINDS = [1, 3, 4, 5, 6, 7, 8, 13];

test('only Ultra asks for the tops, and nobody else gets a different wall or floor for it', async () => {
  for (const k of KINDS) { const a = await room(k), b = await room(k, { fine: true }); assert.equal(a.top, undefined, `look ${k}`); assert.ok(b.top.index.length > 300, `look ${k} has a top`); assert.deepEqual(a.floor.data, b.floor.data); assert.ok(b.wall.index.length <= a.wall.index.length, 'the flat lid is gone'); assert.deepEqual(a.extras, b.extras); assert.deepEqual(a.lights, b.lights); }
});

test('every top is sound: no holes in the numbers, nothing taller than it may be, and all of it above its own wall', async () => {
  for (const k of KINDS) {
    const { top } = await room(k, { fine: true }), P = corners(top), n = P.length; assert.ok(topped(k)); for (const i of top.index) if (i >= n) assert.fail(`look ${k}: corner ${i} of ${n}`);
    for (const [x, y, z] of P) { if (!Number.isFinite(x + y + z)) assert.fail(`look ${k}: not a number`); if (z > 1.5 + HIGH + 1e-4 || z < 0.1) assert.fail(`look ${k}: ${z.toFixed(3)} high`); if (x < -0.4 || y < -0.4 || x > 14.4 || y > 12.4) assert.fail(`look ${k}: out over the edge at ${x}, ${y}`); }
    const low = P.filter(([, y]) => y > 11.2), hi = Math.max(...low.map((p) => p[2])); if (low.length) assert.ok(hi < 0.34 + HIGH, `look ${k}: a low wall stays low, not ${hi}`);
  }
});

test('the tops hardly reach out over the floor, so they never hide what stands there', async () => {
  for (const k of KINDS) for (const [x, y, z] of corners((await room(k, { fine: true })).top)) if (z > 0.6 && x > 2.09 && x < 11.91 && y > 2.09 && y < 9.91 && !(x > 6.9 && x < 8.1 && y > 5.9 && y < 7.1)) assert.fail(`look ${k}: something hangs over the floor at ${x.toFixed(2)}, ${y.toFixed(2)}`);
});

test('the same floor always gets the same tops, and another floor gets others', async () => {
  const a = (await room(5, { fine: true })).top, b = (await room(5, { fine: true })).top, c = (await room(5, { fine: true, seed: 8 })).top; assert.deepEqual(a.data, b.data); assert.notDeepEqual(a.data, c.data);
});

test('every place in the mine has its surfaces and its view, and the town and the arena have neither', () => {
  const far = new Set(); for (let z = 0; z <= 4; z++) { const k = placeOf({ zone: z, slum: z === 0 }), p = PLACES[k]; assert.ok(p, `zone ${z}`); far.add(p.far[0]); const list = layersOf(k); assert.ok(list.length <= 10, 'it stays small'); assert.ok(list.some(([l]) => l === TEX.grate)); assert.equal(new Set(list.map(String)).size, list.length); assert.ok(p.far[2] < 0.6, 'only a hint'); assert.ok(p.far[3] < 1, 'it moves slower than the floor'); assert.equal(p.cell.length, 4); }
  assert.equal(far.size, 5, 'each has a view of its own'); assert.equal(placeOf({ town: true, slum: true, zone: 0 }), null); assert.equal(placeOf({ arena: true, zone: 1 }), null);
});
