// The part that keeps the game at 60 frames a second, and the numbers on the performance display.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Pace, RUNGS, CALM, PACE, bear } from '../src/render/pace.js';
import { START } from '../src/render/create.js';
import { cardName, summary, report } from '../src/ui/perf.js';

/** A pretend graphics card: whole is how long the full picture takes it, in ms, and rest what it needs whatever the size. The screen shows a frame only on its beat. */
const play = (pace, whole, { rest = 3, js = 3, secs = 10, beat = 1000 / 60 } = {}) => {
  const out = []; for (let t = 0; t < secs * 1000;) { const [a, b] = RUNGS[pace.rung], ms = Math.ceil((rest + whole * (0.55 * a * a + 0.45 * b * b)) / beat - 0.001) * beat; t += ms; const d = pace.frame(ms, js); out.push({ ms, rung: pace.rung, d }); } return out;
};
const late = (frames) => frames.filter((f) => f.ms > 21.5).length / frames.length;

test('every step draws fewer pixels than the one before, and never a blur', () => {
  for (let i = 1; i < RUNGS.length; i++) for (const k of [0, 1]) assert.ok(RUNGS[i][k] < RUNGS[i - 1][k]); for (const [a, b] of RUNGS) assert.ok(a <= b && a >= 0.4);
});
test('a big screen starts smaller, and a small one at full size', () => {
  const p = new Pace(); p.start(7.4, 7.4); assert.ok(p.rung >= 2 && p.rung <= 5, `step ${p.rung}`); p.start(2.1, 2.1); assert.equal(p.rung, 0); p.start(7.4, 7.4, 1); assert.equal(p.rung, 1, 'and goes back to what suited it before'); p.start(7.4, 7.4, 99); assert.ok(p.rung < RUNGS.length);
});
test('it gets out of trouble within two seconds and stays out', () => {
  const p = new Pace(), first = play(p, 34, { secs: 3 }), then = play(p, 34, { secs: 20 }); assert.ok(late(first.slice(-20)) === 0, 'smooth after three seconds'); assert.ok(late(then) < 0.08, `${late(then)} late`);
});
test('a steady share of late frames is dealt with too, not only a bad patch', () => {
  const p = new Pace(); let n = 0, moved = 0; for (let i = 0; i < 200; i++) if (p.frame(++n % 8 ? 16.7 : 33.3, 3) > 0) moved++; assert.ok(moved > 0); const q = new Pace(); for (let i = 0; i < 2000; i++) q.frame(i % 90 ? 16.7 : 33.3, 3); assert.equal(q.rung, 0, 'but one hiccup now and then is not');
});
test('two late frames every second are not lived with', () => { const p = new Pace(); let i = 0; while (!p.rung && i < 1200) p.frame(++i % 30 ? 16.7 : 33.3, 3); assert.equal(p.rung, 1); assert.ok(i < 420, `${i} frames`); for (let k = 0; k < 600; k++) p.frame(16.7, 3); assert.equal(p.rung, 1, 'and it does not go straight back'); });
test('it does not hunt up and down: a step that failed is tried less and less often', () => {
  const p = new Pace(); play(p, 34, { secs: 30 }); const a = play(p, 34, { secs: 120 }), moves = a.filter((f) => f.d).length; assert.ok(moves <= 8, `${moves} changes in two minutes`); assert.ok(late(a) < 0.03);
});
test('a step up that fails is over in a fifth of a second', () => {
  const p = new Pace(); play(p, 34, { secs: 5 }); const a = play(p, 34, { secs: 200 }), ups = a.flatMap((f, i) => (f.d < 0 ? [i] : [])); for (const i of ups) { let ms = 0, k = i + 1; while (k < a.length && !(a[k].d > 0) && ms < 3000) ms += a[k++].ms; assert.ok(ms > 2900 || ms < 520, `${ms} ms`); } assert.ok(ups.length < 6);
});
test('it climbs back to full size when the fight is over', () => { const p = new Pace(); play(p, 34, { secs: 6 }); assert.ok(p.rung > 1); play(p, 6, { secs: 60 }); assert.equal(p.rung, 0); });
test('on a new floor it is back at full size within ten seconds, however often it failed before', () => {
  const p = new Pace(); play(p, 34, { secs: 90 }); const was = p.rung; assert.ok(was > 1 && p.wait >= PACE.sorry); p.fresh(); play(p, 6, { secs: 10 }); assert.equal(p.rung, 0, `from step ${was}`);
  const q = new Pace(); play(q, 34, { secs: 90 }); q.fresh(); assert.ok(late(play(q, 34, { secs: 20 })) < 0.05, 'and hardly a frame is lost if it is just as heavy');
});
test('fewer pixels are not the answer when the script is slow', () => { const p = new Pace(); for (let i = 0; i < 400; i++) p.frame(33, 28); assert.equal(p.rung, 0); });
test('a pause, a new floor or a hidden tab does not count', () => { const p = new Pace(); for (let i = 0; i < 40; i++) { p.frame(400, 2); for (let k = 0; k < 12; k++) p.frame(16.7, 2); } assert.equal(p.rung, 0); });
test('a screen that shows 30 a second gets its full picture back', () => {
  const p = new Pace(); play(p, 4, { secs: 12, beat: 1000 / 30 }); assert.equal(p.rung, 0); assert.ok(p.beat > 30); const more = play(p, 4, { secs: 60, beat: 1000 / 30 }); assert.ok(more.every((f) => f.rung === 0), 'and keeps it'); const after = play(p, 34, { secs: 150 }); assert.ok(p.rung > 1 && p.beat === PACE.beat && late(after.slice(-600)) < 0.08, 'until the screen is quick again');
});
test('a card that is slow at any size is told so, once in a while', () => { const p = new Pace(), a = play(p, 90, { rest: 22, secs: 12 }); assert.equal(p.rung, RUNGS.length - 1); assert.ok(a.some((f) => f.d === 'worse')); });
test('an iPad stays in 3D when only its browser is uneven, and gives it up when it really cannot do it', () => {
  const M = (1180 * 746) / 1e6, Q = { low: [0.6, 1.15], medium: [0.8, 1.6] }, on = START(true, true), stay = (frame) => { const p = new Pace(on.room, on.last, true); let q = 'medium', behind = 0, seed = 7; const go = () => p.start(M * Q[q][0] ** 2, M * Q[q][1] ** 2), r = () => (seed = (seed * 16807) % 2147483647) / 2147483647; go(); assert.ok(p.rung < on.last - 2, 'there is something left to save'); for (let i = 0; i < 4000 && q !== 'classic'; i++) if (p.frame(frame(r), 6) === 'worse' && !bear(q === 'low', p.avg)) { if (q === 'medium') { q = 'low'; go(); } else if (++behind > 1) q = 'classic'; } return [q, p.rung]; };
  for (const [why, f] of [['uneven, but 60 a second', (r) => (r() < 0.6 ? 12.5 : 23)], ['waits for the script first', (r) => 19.7 + r() * 5], ['the battery saver', () => 33.3]]) { const [q, rung] = stay(f); assert.equal(q, 'medium', why); assert.ok(rung < 3, `${why}, and stays sharp: step ${rung}`); } assert.equal(stay((r) => 60 + r() * 20)[0], 'classic', '14 a second');
});
test('a fast screen is not held to a faster beat than 60', () => { const p = new Pace(); play(p, 9, { secs: 10, beat: 1000 / 144 }); assert.equal(p.rung, 0, '72 a second is plenty'); play(p, 12, { secs: 10, beat: 1000 / 144 }); assert.ok(p.rung > 0, '48 is not'); });

test('graphics cards go by their own names', () => {
  for (const [raw, name] of [['ANGLE (Apple, ANGLE Metal Renderer: Apple M4, Unspecified Version)', 'Apple M4'], ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'NVIDIA GeForce RTX 3060'], ['ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel(R) UHD Graphics 620'], ['Apple GPU', 'Apple GPU'], ['', 'Unknown']]) assert.equal(cardName(raw), name);
});
test('the slowest hundredth is what stutter feels like', () => { const s = summary([...Array(198).fill(16), 50, 50]); assert.equal(Math.round(s.low), 20); assert.equal(s.worst, 50); assert.ok(s.fps > 59 && s.fps < 62); assert.equal(summary([]).fps, 0); });
test('a benchmark result can be read by a person', () => {
  const t = report({ scenes: [{ name: 'Cinder Point', hd: 10, full: 25 }], hd: 10, full: 25, rules: 0.4, draw: 2.5, window: [5120, 1440, 1], size: [5120, 1440], card: 'Apple M4' }, 'Chrome on a Mac');
  assert.match(t, /1080p: 100 fps \(10\.0 ms\)/); assert.match(t, /5120 x 1440: 40 fps/); assert.match(t, /Cinder Point: 100 \/ 40 fps/); assert.ok(!/undefined|NaN/.test(t));
});

test('every floor has a finish of its own, and none of them makes it brighter than the flat light it takes away', async () => {
  const { ZONES, airOf } = await import('../src/render/gl/bounce.js'), { generateFloor } = await import('../src/game/mapgen.js');
  for (const z of Object.values(ZONES)) { assert.equal(z.coat.length, 4); assert.ok([...z.coat, z.pools, z.dim].every((v) => v >= 0 && v <= 1)); assert.ok(z.dim < 1 && z.warm >= 1 && z.shine >= 1); }
  const seen = new Set([2, 6, 10, 14, 18].map((f) => airOf(generateFloor(f, 7)))); assert.equal(seen.size, 5, 'each of the five zones has its own');
});

test('in town the finished picture stays at full size for as long as it can, and a step that suited is left alone', () => {
  assert.equal(CALM.length, RUNGS.length); for (let i = 1; i < CALM.length; i++) assert.ok(CALM[i][0] < CALM[i - 1][0] && CALM[i][1] <= CALM[i - 1][1]); assert.ok(CALM.filter(([, b]) => b === 1).length >= 5); assert.deepEqual(CALM.at(-1), RUNGS.at(-1), 'a slow computer can still go as low as before');
  const p = new Pace(); p.start(3.6, 7.4, undefined, CALM); assert.equal(p.size[1], 1, 'even the first picture is a full one'); p.start(3.6, 7.4, 4, CALM); assert.equal(p.rung, 4); assert.equal(p.wait, PACE.stay);
  for (let t = 0; t < 1000; t += 25) p.frame(25, 3); assert.ok(p.rung > 4 && p.wait === PACE.most, 'after a step down it stays there'); p.start(3.6, 7.4); assert.equal(p.steps, RUNGS); assert.equal(p.wait, PACE.wait);
});

test('in town a few late frames do not blur the picture, but a computer that cannot keep up still gets the last step', () => {
  const low = CALM.length - 2, p = new Pace(); p.start(3.6, 7.4, low, CALM); for (let i = 0; i < 2400; i++) p.frame(i % 5 ? 16.7 : 28, 3); assert.equal(p.rung, low, 'one frame in five late'); assert.ok(p.size[1] > 0.75);
  for (let i = 0; i < 200; i++) p.frame(40, 3); assert.equal(p.rung, CALM.length - 1);
  const q = new Pace(); q.start(3.6, 7.4, low); for (let i = 0; i < 2400; i++) q.frame(i % 5 ? 16.7 : 28, 3); assert.equal(q.rung, RUNGS.length - 1, 'down the mine speed comes first, as before');
});
