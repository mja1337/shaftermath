// The heavy soundtrack has to count: odd bars that are really odd, breakdowns that are really in four, and lines that fit their chords.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HEAVY, heavyFor, tuning } from '../src/data/riffs.js';
import { SONGS } from '../src/data/songs.js';

const all = Object.entries(HEAVY), mod = (n) => ((n % 12) + 12) % 12, sizes = (part) => part.map((b) => b.size);
const bars = (part) => part.map((b) => JSON.stringify(b));
test('riffs are in odd time, grooves and breakdowns are in four', () => {
  for (const [k, h] of all) {
    assert.ok(sizes(h.riff.low).some((n) => n % 16), `${k}: ${sizes(h.riff.low)}`); for (const p of [h.groove.low, h.groove.high, h.drop.low]) assert.ok(sizes(p).every((n) => n === 16), `${k}: ${sizes(p)}`);
    h.riff.low.forEach((b, i) => { const s = h.riff.snare[i % h.riff.snare.length]; assert.equal(s.length, b.size, `${k}: the snare in bar ${i + 1}`); assert.match(s, /^[.sg]+$/); assert.ok(s.includes('s')); });
    for (const p of [h.riff.low, h.groove.low, h.drop.low]) { assert.deepEqual([p[0].notes[0].at, p[0].notes[0].n], [0, 0], `${k} starts on the beat, on the lowest string`); for (const b of p) for (const q of b.notes) assert.ok(q.n === null || (q.n >= 0 && q.n <= 15), `${k}: ${q.n}`); }
  }
  assert.ok(new Set(all.map(([, h]) => sizes(h.riff.low).join())).size >= 12, 'nearly every riff has its own time');
});
test('phrases are long, and no four bars of one are like the four before', () => {
  for (const [k, h] of all) for (const [name, p, least] of [['riff', h.riff.low, 8], ['groove', h.groove.low, 12], ['drop', h.drop.low, 8]]) { assert.ok(p.length >= least, `${k} ${name}: ${p.length} bars`); for (let i = 4; i + 4 <= p.length; i += 4) assert.notDeepEqual(bars(p.slice(i, i + 4)), bars(p.slice(i - 4, i)), `${k} ${name}, bar ${i + 1}`); }
});
test('a breakdown leaves room', () => { for (const [k, h] of all) { const held = h.drop.low.flatMap((b) => b.notes).reduce((a, q) => a + q.len, 0) / sizes(h.drop.low).reduce((a, b) => a + b, 0); assert.ok(held <= 0.8, `${k}: ${held.toFixed(2)} of it is filled`); } });
test('clean parts are in odd time, with two rounds of four shapes and voices that belong to them', () => {
  for (const [k, h] of all) {
    if (!h.clean) { assert.equal(k, 'boss'); continue; } const { a, b, pick, sing, high } = h.clean; assert.ok(sizes(pick).some((n) => n % 16) || +k >= 14, k); assert.notDeepEqual(a, b, k);
    for (const [shapes, line] of [[a, sing], [b, high]]) { assert.equal(shapes.length, 4, k); assert.equal(line.length, 4, k); shapes.forEach((shape, i) => { assert.equal(shape?.length, 5, k); assert.ok(line[i].reduce((n, q) => n + q.len, 0) <= pick[i % pick.length].size, `${k}: the voice in bar ${i + 1}`); for (const q of line[i]) assert.ok(shape.map(mod).includes(mod(q.n)), `${k}, bar ${i + 1}: ${q.n}`); }); }
    for (const b of pick) for (const q of b.notes) assert.ok(q.n >= 0 && q.n < 5, k);
  }
});
test('every floor has a piece of its own, lower and heavier the deeper it is, with the tune of its zone', () => {
  const at = (floor, more = {}) => heavyFor({ place: 'mine', floor, ...more }), low = (floor, more = {}) => tuning({ place: 'mine', floor, ...more });
  for (const [k, h] of all) { assert.equal(h.song, SONGS[k === 'main' || k === 'boss' ? k : Math.ceil(k / 4)], k); assert.ok(h.bpm >= 100 && h.bpm <= 135, k); assert.ok(h.key >= 25 && h.key <= 33, k); }
  for (let f = 1; f <= 20; f++) { assert.equal(at(f), HEAVY[f]); if (f > 1) { assert.ok(HEAVY[f].key <= HEAVY[f - 1].key, `floor ${f}`); assert.ok(HEAVY[f].depth > HEAVY[f - 1].depth); } } assert.equal(new Set(Array.from({ length: 20 }, (_, i) => JSON.stringify(HEAVY[i + 1].riff.low))).size, 20);
  assert.equal(heavyFor({ place: 'town', floor: 0 }), HEAVY.main); assert.equal(at(20, { boss: 1 }), HEAVY.boss); assert.ok(low(20, { boss: 1 }) < low(4, { boss: 1 })); assert.equal(new Set([21, 22, 23, 24].map(at)).size, 4, 'Overtime goes round the last four'); assert.equal(at(25), at(21));
});
