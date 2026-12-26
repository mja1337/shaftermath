// The heavy soundtrack, played without a sound: what comes when, on every floor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Heavy } from '../src/core/heavy.js';

const hollow = () => new Proxy(function () {}, { get: (o, k) => (k in o ? o[k] : (o[k] = hollow())), set: (o, k, v) => ((o[k] = v), true), apply: () => hollow() }), LOUD = ['riff', 'groove', 'chorus', 'drop'];
/** A player with nothing to play through. It writes down each part, when it began and on which step of the bar the last one stopped. */
function player() {
  const ctx = new Proxy({ currentTime: 0, sampleRate: 48000 }, { get: (o, k) => (k in o ? o[k] : hollow()) }), log = [], notes = [], score = { ghosts() {}, hold() {}, gauge() {} }, h = new Heavy(ctx, { gain: hollow, filter: hollow, music: hollow(), musicSend: hollow() }, score), begin = h.begin.bind(h);
  h.begin = (kind, t) => { log.push({ kind, t, cut: h.at }); begin(kind, t); }; h.hit = (name, t) => notes.push({ name, t, kind: h.kind }); h.strike = (name, t, n, d) => { assert.ok(Number.isFinite(t + n + d) && d > 0, `${name} ${t} ${n} ${d}`); notes.push({ name, t, n, d, kind: h.kind }); }; h.sing = (t, n, d) => { assert.ok(n >= 48 && n <= 84 && d > 0, `the lead at ${n}`); notes.push({ name: 'lead', t, n, kind: h.kind }); };
  const play = (s, heat, sec, on = true) => { for (const end = ctx.currentTime + sec; ctx.currentTime < end; ctx.currentTime += 0.05) h.set({ tier: 1, boss: 0, psi: -1, office: 0, ...s }, heat, on); }; return { h, log, notes, play, ctx };
}
const floors = Array.from({ length: 24 }, (_, i) => ({ place: 'mine', floor: i + 1 }));
test('nothing heavy is played while nothing is wrong, and the clean parts come round', () => {
  for (const s of [...floors, { place: 'town', floor: 0 }]) { const p = player(); p.play(s, 0, 90); const kinds = new Set(p.log.map((q) => q.kind)); assert.ok(kinds.has('clean') && kinds.has('full'), `floor ${s.floor}`); assert.ok(!LOUD.some((k) => kinds.has(k)), `floor ${s.floor}`); assert.ok(!p.notes.some((q) => ['chug', 'ring'].includes(q.name))); }
});
test('trouble is answered on the next beat, goes through every part, and lets the clean guitar back in soon after', () => {
  for (const s of floors) {
    const p = player(); p.play(s, 0, 21.3); const at = p.ctx.currentTime, was = p.log.length; p.play(s, 0.9, 130); const heavy = p.log.slice(was); assert.equal(heavy[0].kind, 'build', 'two beats that lead into it'); assert.ok(LOUD.includes(heavy[1].kind) && heavy[1].kind !== 'chorus'); assert.ok(heavy[0].t - at < 1 && heavy[1].t - at < 2.2, `floor ${s.floor}: ${heavy[1].t - at} s`); assert.equal(heavy[0].cut % 4, 0); assert.ok(heavy.slice(1).every((q) => q.kind !== 'build' && q.cut === 0), 'after that every part is played to its end'); assert.deepEqual([...new Set(heavy.slice(1).map((q) => q.kind))].sort(), [...LOUD].sort(), `floor ${s.floor}`);
    const calm = p.log.length, then = p.ctx.currentTime; p.play(s, 0.1, 14); assert.equal(p.log[calm].kind, 'clean'); assert.ok(p.log[calm].t - then < 4, `floor ${s.floor}: loud for ${p.log[calm].t - then} s more`); assert.ok(p.notes.some((q) => q.name === 'power' && q.t >= p.log[calm].t - 0.01 && q.d > 3), 'the last chord rings on under it');
  }
});
test('fights that follow each other do not all begin alike', () => { const p = player(), s = floors[0], first = []; for (let i = 0; i < 4; i++) { p.play(s, 0.1, 9); const n = p.log.length; p.play(s, 0.9, 6); first.push(p.log[n + 1].kind); } assert.ok(new Set(first).size > 1, first.join()); });
test('a boss can turn up in the middle of any bar, and drops into the breakdown when it changes', () => {
  for (const [i, s] of floors.entries()) for (const quiet of [11, 17.3 + i * 0.13]) { const p = player(); p.play(s, 0, quiet); p.play({ ...s, boss: 1 }, 0.9, 9.4); const n = p.log.length, t = p.ctx.currentTime; p.play({ ...s, boss: 2 }, 0.9, 3); const next = p.log.slice(n).find((q) => q.kind === 'drop'); assert.ok(next && next.t - t < 2.2, `floor ${s.floor}`); p.play(s, 0, 20); assert.ok(['clean', 'full', 'rest'].includes(p.h.kind)); }
});
test('the title opens clean and gets loud, and the lift music has the office to itself', () => {
  const p = player(); p.play({ place: 'town', floor: 0, title: true }, 0, 120); const kinds = p.log.map((q) => q.kind).filter((k) => k !== 'rest'); assert.equal(kinds[0], 'clean'); assert.ok(kinds.includes('chorus') && kinds.includes('riff')); const q = player(); q.play({ ...floors[8], office: 1 }, 0.1, 30, false); assert.equal(q.notes.length, 0);
});
test('the kick drum lands with the low strings, and every string is within reach of a recording', () => {
  for (const s of floors) { const p = player(); p.play(s, 0.9, 90); const kicks = new Set(p.notes.filter((q) => q.name === 'kick').map((q) => q.t.toFixed(3))), low = p.notes.filter((q) => q.name === 'bass' && ['riff', 'groove', 'drop'].includes(q.kind)); assert.ok(low.length > 40 && low.every((q) => kicks.has(q.t.toFixed(3))), `floor ${s.floor}`); for (const q of p.notes) if (['chug', 'ring', 'power'].includes(q.name)) assert.ok(q.n >= 21 && q.n <= 50, `${q.name} ${q.n}`); }
});
test('another floor is another piece: the old one fades, and the new one starts on its own', () => {
  const p = player(); p.play(floors[0], 0, 9); const was = p.h.H; p.play(floors[1], 0, 0.2); assert.equal(p.h.kind, 'rest'); p.play(floors[1], 0, 12); assert.notEqual(p.h.H, was); assert.ok(['clean', 'full'].includes(p.h.kind));
  const quiet = p.log.length; p.play(floors[2], 0.9, 6); assert.ok(p.log.slice(quiet).some((q) => LOUD.includes(q.kind)), 'arriving in trouble does not wait for the clean guitar');
});
