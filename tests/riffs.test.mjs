// The heavy soundtrack has to count: odd bars that are really odd, breakdowns that are really in four, and lines that fit their chords.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HEAVY, heavyFor, tuning } from '../src/data/riffs.js';
import { SONGS } from '../src/data/songs.js';

const all = Object.entries(HEAVY), mod = (n) => ((n % 12) + 12) % 12, sizes = (part) => part.map((b) => b.size);
test('riffs are in odd time, grooves and breakdowns are in four', () => {
  for (const [k, h] of all) {
    assert.ok(sizes(h.riff.low).some((n) => n % 16), `${k}: ${sizes(h.riff.low)}`); for (const p of [h.groove.low, h.groove.high, h.drop.low]) assert.deepEqual(sizes(p), [16, 16], k);
    h.riff.low.forEach((b, i) => { const s = h.riff.snare[i % h.riff.snare.length]; assert.equal(s.length, b.size, `${k}: the snare in bar ${i + 1}`); assert.match(s, /^[.sg]+$/); assert.ok(s.includes('s')); });
    for (const p of [h.riff.low, h.groove.low, h.drop.low]) { assert.deepEqual([p[0].notes[0].at, p[0].notes[0].n], [0, 0], `${k} starts on the beat, on the lowest string`); for (const b of p) for (const q of b.notes) assert.ok(q.n === null || (q.n >= 0 && q.n <= 15), `${k}: ${q.n}`); }
  }
  assert.ok(new Set(all.map(([, h]) => sizes(h.riff.low).join())).size >= 6, 'nearly every riff has its own time');
});
test('a breakdown leaves room', () => { for (const [k, h] of all) { const held = h.drop.low.flatMap((b) => b.notes).reduce((a, q) => a + q.len, 0); assert.ok(held <= 23, `${k}: ${held} of 32 steps are filled`); } });
test('clean parts are in odd time, with four shapes and a voice that belongs to them', () => {
  for (const [k, h] of all) {
    if (!h.clean) { assert.equal(k, 'boss'); continue; } const { shapes, pick, sing } = h.clean; assert.equal(shapes.length, 4, k); assert.equal(sing.length, 4, k); assert.ok(sizes(pick).some((n) => n % 16), k);
    shapes.forEach((shape, i) => { assert.equal(shape?.length, 5, k); assert.equal(sing[i].reduce((a, q) => a + q.len, 0), pick[i % pick.length].size, `${k}: the voice in bar ${i + 1}`); for (const q of sing[i]) assert.ok(shape.map(mod).includes(mod(q.n)), `${k}, bar ${i + 1}: ${q.n}`); });
    for (const b of pick) for (const q of b.notes) assert.ok(q.n >= 0 && q.n < 5, k);
  }
});
test('every place has a heavy piece with the same tune as its quiet one, low enough and not too fast', () => {
  for (const [k, h] of all) { assert.equal(h.song, SONGS[k]); assert.ok(h.bpm >= 100 && h.bpm <= 135); assert.ok(h.key >= 28 && h.key <= 33); }
  assert.equal(heavyFor({ place: 'town', floor: 0 }), HEAVY.main); assert.equal(heavyFor({ place: 'mine', floor: 25 }), HEAVY.main); assert.equal(heavyFor({ place: 'mine', floor: 20, boss: 1 }), HEAVY.boss);
  for (let f = 1; f <= 20; f++) { const s = { place: 'mine', floor: f }; assert.equal(heavyFor(s), HEAVY[Math.ceil(f / 4)]); assert.ok(tuning(s) >= 27 && tuning(s) <= 33); }
});
