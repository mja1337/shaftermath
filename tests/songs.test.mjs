// The written music has to add up: whole bars, voices that fit the chords and each other, and a song for every place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, CHORDS, chordAt, sounding, songFor } from '../src/data/songs.js';

const VOICES = ['a', 'b', 'c'], mod = (n) => ((n % 12) + 12) % 12, each = (f) => { for (const [k, s] of Object.entries(SONGS)) for (let bar = 0; bar < 4; bar++) for (let step = 0; step < 16; step += 4) f(k, s, bar, step, `${k}, bar ${bar + 1}, beat ${step / 4 + 1}`); };
test('every ground and every strain is four whole bars', () => {
  for (const [k, s] of Object.entries(SONGS)) { assert.equal(s.harmony.length, 8, k); for (const c of s.harmony) assert.ok(CHORDS[c], `${k} asks for the chord ${c}`); for (const v of [...VOICES, 'bass']) { assert.equal(s[v].length, 4, `${k} ${v}`); for (const [i, b] of s[v].entries()) assert.equal(b.reduce((a, q) => a + q.len, 0), 16, `${k} ${v}, bar ${i + 1}`); } for (const v of VOICES) for (const q of s[v].flat()) assert.ok(q.n === null || (q.n >= -5 && q.n <= 23), `${k} ${v}: ${q.n}`); }
});
test('the bass belongs to its chord, and so does nearly every note a voice lands on', () => {
  let on = 0, all = 0; const off = [];
  each((k, s, bar, step, where) => { const chord = chordAt(s, bar, step).map(mod), low = sounding(s.bass, bar, step); if (step % 8 === 0) assert.ok(chord.includes(mod(low.n)), `bass of ${where}`); for (const v of VOICES) { const q = sounding(s[v], bar, step); if (q?.n == null || q.at !== step) continue; all++; if (chord.includes(mod(q.n))) on++; else off.push(`${where} (${v} ${q.n})`); } });
  assert.ok(on / all > 0.94, `${on} of ${all}: ${off.join('; ')}`);
});
/** A note kept over from the chord before that then steps down: a suspension, and most of the charm. */
const held = (v, bar, step) => { const q = sounding(v, bar, step), next = q.at + q.len < 16 ? sounding(v, bar, q.at + q.len) : v[(bar + 1) % 4][0]; return q.at < step && next.n !== null && q.n - next.n > 0 && q.n - next.n < 3; };
test('any two voices sound well together: no rubbing half steps, no marching in fifths or octaves', () => {
  for (const [x, y] of [['a', 'b'], ['a', 'c'], ['b', 'c'], ['a', 'bass'], ['b', 'bass']]) {
    let last = {}; each((k, s, bar, step, where) => {
      const p = sounding(s[x], bar, step)?.n, q = sounding(s[y], bar, step)?.n; if (p == null || q == null) { last = {}; return; } const gap = mod(Math.abs(p - q)); if (step % 8 === 0 && !held(s[x], bar, step)) assert.ok(gap !== 1 && gap !== 11, `${x} against ${y} in ${where}`);
      if (last.k === k && x + y === 'ab') assert.ok(!((gap === 7 || gap === 0) && last.gap === gap && last.p !== p && last.q !== q && Math.sign(p - last.p) === Math.sign(q - last.q)), `${x} and ${y} in step at ${where}`); last = { k, gap, p, q };
    });
  }
});
test('every place has its own song', () => {
  const at = (floor, o = {}) => songFor({ place: 'mine', floor, ...o }), names = [1, 5, 9, 13, 17].map((f) => at(f).name); assert.equal(new Set(names).size, 5); for (let z = 0; z < 5; z++) for (let f = 1; f <= 4; f++) assert.equal(at(z * 4 + f).name, names[z]);
  assert.equal(at(4, { boss: 1 }), SONGS.boss); assert.equal(at(25), SONGS.main); assert.equal(songFor({ place: 'town', floor: 0 }), SONGS.main);
});
