// The sound on a computer that is short of time: nothing silent is worked out, and there is less to hear before it breaks up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initAudio, parts, loops, tend, sfx, setMuffle, mood, setVolume, tap } from '../src/core/audio.js';
import { glide } from '../src/core/util.js';
import { MODELS } from '../src/render/gl/models.js';
import { KEPT } from '../src/render/gl/assets.js';

/** Just enough of a browser's sound: every part remembers what it was joined to and what its dials were told. */
function desk() {
  const dial = () => ({ value: 0, automationRate: 'a-rate', told: 0, setTargetAtTime(v) { this.told++; this.last = v; }, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = (more = {}) => { const n = { to: new Set(), connect(q) { this.to.add(q); return q; }, disconnect() { this.to.clear(); }, start() {}, stop() {}, setPeriodicWave() {} }; for (const k of ['gain', 'frequency', 'Q', 'detune', 'pan', 'delayTime', 'playbackRate', 'threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = dial(); return Object.assign(n, more); };
  const buffer = (c, n, rate) => ({ length: n, sampleRate: rate, duration: n / rate, getChannelData: () => new Float32Array(n), copyToChannel() {} });
  return new Proxy({ currentTime: 0, sampleRate: 8000, state: 'running', destination: node(), createBuffer: buffer, createPeriodicWave: () => ({}), woken: 0, resume() { this.woken++; this.state = 'running'; } }, { get: (o, k) => (k in o ? o[k] : typeof k === 'string' && k.startsWith('create') ? () => node() : undefined) });
}

test('a loop is only plugged in while there is something to hear', () => {
  const ctx = desk(); initAudio(ctx); const { near } = parts().score; assert.ok(Object.values(near).every((n) => n.pan.to.size === 0), 'silent from the start');
  loops('fire', 0.4, 0.2); assert.equal(near.fire.pan.to.size, 2); assert.equal(near.gas.pan.to.size, 0); loops('fire', 0); assert.equal(near.fire.pan.to.size, 2, 'it fades first'); ctx.currentTime = 2; loops('fire', 0); assert.equal(near.fire.pan.to.size, 0);
  loops('fire', 0.4); assert.equal(near.fire.pan.to.size, 2, 'and it comes back'); loops('fire', 0); loops('fire', 0.3); ctx.currentTime = 9; loops('fire', 0.3); assert.equal(near.fire.pan.to.size, 2, 'changing your mind keeps it');
});

test('a dial that has nothing new to do is left alone', () => {
  let n = 0; const dial = { setTargetAtTime() { n++; } }; for (let i = 0; i < 100; i++) glide(dial, 0.5, i, 1); assert.equal(n, 1); glide(dial, 0.505, 0, 1); assert.equal(n, 1); glide(dial, 0.52, 0, 1); assert.equal(n, 2); glide(dial, 0, 0, 1); assert.equal(n, 3, 'silence is always reached'); glide(dial, 0.001, 0, 1); assert.equal(n, 4);
  const ctx = desk(); initAudio(ctx); const { B } = parts(); setVolume(0.5); for (let i = 0; i < 200; i++) { mood({ place: 'town', floor: 0, tier: 1, danger: 0, boss: 0 }, 1 / 60); setMuffle(0); } assert.equal(B.muffle.frequency.told, 1); assert.equal(B.muffle.frequency.automationRate, 'k-rate');
});

test('when the sound falls behind there is less of it, and all of it comes back', () => {
  const ctx = desk(); initAudio(ctx); const P = parts(); let now = 0; const pass = (s, speed) => { for (let t = 0; t < s; t += 0.05) { now += 50; ctx.currentTime += 0.05 * speed; tend(now); } };
  pass(1.5, 0.2); assert.equal(P.strain, 0, 'the first moment does not count'); pass(10, 1); assert.equal(P.strain, 0); loops('water', 0.3); pass(2, 0.5); assert.equal(P.strain, 1); ctx.currentTime += 2; loops('water', 0.3); ctx.currentTime += 2; loops('water', 0.3); assert.equal(P.score.near.water.pan.to.size, 0);
  now += 5000; pass(3, 1); pass(3, 0.5); assert.equal(P.strain, 2); assert.equal(P.B.echo.to.size, 0); pass(400, 1); assert.equal(P.strain, 0); assert.ok(P.B.echo.to.has(P.B.wet));
  now += 60000; pass(2, 1); assert.equal(P.strain, 0, 'a page that was away has not fallen behind');
});

test('what is low gets overtones for small speakers, and full volume is not a shout', () => {
  const ctx = desk(); initAudio(ctx); const { B } = parts(); assert.equal(B.fx.to.size, 2, 'the sounds go into the mix and into the part that thickens them'); assert.equal(B.music.to.size, 2);
  const at = (v) => { setVolume(v, false); return B.master.gain.last; }; let was = 0; assert.equal(at(0), 0); for (let v = 0.05; v <= 1.001; v += 0.05) { const g = at(v); assert.ok(g > was, `louder at ${v}`); was = g; } assert.ok(was < 0.75); setVolume(0.5, true); assert.equal(B.master.gain.last, 0); setVolume(0.5, false);
});

test('no more sounds at once than there is room for, not even the big ones', () => {
  tap.at = null; const ctx = desk(); initAudio(ctx); const P = parts(); for (let i = 0; i < 4000; i++) { ctx.currentTime += 0.05; for (const n of ['explode', 'shot', 'hit', 'level', 'death', 'bell']) sfx(n, 1); } assert.ok(P.voices > 40 && P.voices < 220, `${P.voices}`);
});

test('a phone keeps in full only what it would miss, and every name on that list is real', () => {
  for (const n of KEPT) assert.ok(MODELS[n], n); assert.ok(KEPT.size > 60 && KEPT.size < Object.keys(MODELS).length / 3, `${KEPT.size}`); for (const n of ['up', 'boiler', 'chest2', 'rifle3']) assert.ok(KEPT.has(n), n);
  const src = readFileSync(new URL('../src/core/audio.js', import.meta.url), 'utf8'); assert.match(src, /ctx\.state !== 'running'\) ctx\.resume\(\)/, 'an interrupted iPhone wakes up again');
});
