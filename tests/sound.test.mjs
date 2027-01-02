// The sound on a computer that is short of time: nothing silent is worked out, and there is less to hear before it breaks up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { initAudio, parts, loops, tend, sfx, setMuffle, mood, setVolume, tap, sleep, health, setRoom } from '../src/core/audio.js';
import { glide } from '../src/core/util.js';
import { MODELS } from '../src/render/gl/models.js';
import { KEPT } from '../src/render/gl/assets.js';

/** Just enough of a browser's sound: every part remembers what it was joined to and what its dials were told. */
function desk(made = []) {
  const dial = () => ({ value: 0, automationRate: 'a-rate', told: 0, setTargetAtTime(v) { this.told++; this.last = v; }, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = (more = {}) => { const n = { to: new Set(), connect(q) { this.to.add(q); return q; }, disconnect() { this.to.clear(); }, start() {}, stop() {}, setPeriodicWave() {} }; for (const k of ['gain', 'frequency', 'Q', 'detune', 'pan', 'delayTime', 'playbackRate', 'threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = dial(); return Object.assign(n, more); };
  const buffer = (c, n, rate) => ({ length: n, sampleRate: rate, duration: n / rate, getChannelData: () => new Float32Array(n), copyToChannel() {} });
  return new Proxy({ currentTime: 0, sampleRate: 8000, state: 'running', destination: node(), createBuffer: buffer, createPeriodicWave: () => ({}), woken: 0, resume() { this.woken++; if (!this.stubborn) this.state = 'running'; }, suspend() { this.state = 'suspended'; }, close() { this.state = 'closed'; } }, { get: (o, k) => (k in o ? o[k] : typeof k === 'string' && k.startsWith('create') ? () => { const n = node(); made.push(n); return n; } : undefined), set: (o, k, v) => { o[k] = v; return true; } });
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

const offline = () => function (c, n, rate) { const x = desk(); x.startRendering = () => Promise.resolve(x.createBuffer(c, n, rate)); return x; };

test('no more sounds at once than there is room for, not even the big ones', () => {
  tap.at = null; const ctx = desk(); initAudio(ctx); const P = parts(); for (let i = 0; i < 4000; i++) { ctx.currentTime += 0.05; for (const n of ['explode', 'shot', 'hit', 'level', 'death', 'bell']) sfx(n, 1); } assert.ok(P.voices > 0 && P.voices <= P.cap * 2, `${P.voices}`);
});

test('a flood of combat sounds stays under the voice cap, and a shot still plays after loot', async () => {
  const was = globalThis.OfflineAudioContext; globalThis.OfflineAudioContext = offline();
  try {
    tap.at = null; const ctx = desk(); initAudio(ctx); const P = parts(); await P.bake();
    for (let i = 0; i < 80; i++) { ctx.currentTime += 0.05; sfx('hit', 1); sfx('explode', 1); sfx('die', 1); sfx('hit_bug', 1); sfx('die_bug', 1); }
    assert.ok(P.voices <= P.cap, `${P.voices} voices`);
    for (let i = 0; i < 12; i++) { ctx.currentTime += 0.21; sfx('drop_unique'); sfx('drop_corker'); sfx('hit', 1); }
    assert.ok(P.voices <= P.cap, `${P.voices} voices after loot`);
    const before = P.voices; sfx('shot_rifle', 1); assert.ok(P.voices > before, `the next shot still plays (${before} -> ${P.voices})`);
  } finally { globalThis.OfflineAudioContext = was; initAudio(desk()); }
});

test('a baked combat sound counts as one voice and frees it when it ends', async () => {
  const was = globalThis.OfflineAudioContext; globalThis.OfflineAudioContext = offline();
  try {
    tap.at = null; const ctx = desk(); initAudio(ctx); const P = parts(); await P.bake();
    assert.ok(P.baked.includes('shot_rifle') && P.baked.includes('hit'), P.baked.join());
    const before = P.voices; sfx('shot_rifle', 1); assert.equal(P.voices, before + 1, 'baked playback is one voice');
    ctx.currentTime += 3; P.reclaim(); assert.equal(P.voices, before, 'and that voice is free once the take is over');
  } finally { globalThis.OfflineAudioContext = was; initAudio(desk()); }
});

test('a voice whose source never ends is recovered from the scheduled stop', () => {
  tap.at = null; const ctx = desk(); initAudio(ctx); const P = parts(); sfx('hit', 1); assert.ok(P.voices > 0);
  ctx.currentTime += 3; P.reclaim(); assert.equal(P.voices, 0);
});

const offline = () => function (c, n, rate) { const x = desk(); x.startRendering = () => Promise.resolve(x.createBuffer(c, n, rate)); return x; };

test('a flood of combat sounds stays under the voice cap, and a shot still plays after loot', async () => {
  const was = globalThis.OfflineAudioContext; globalThis.OfflineAudioContext = offline();
  try {
    tap.at = null; const ctx = desk(); initAudio(ctx); const P = parts(); await P.bake();
    for (let i = 0; i < 80; i++) { ctx.currentTime += 0.05; sfx('hit', 1); sfx('explode', 1); sfx('die', 1); sfx('hit_bug', 1); sfx('die_bug', 1); }
    assert.ok(P.voices <= P.cap, `${P.voices} voices`);
    for (let i = 0; i < 12; i++) { ctx.currentTime += 0.21; sfx('drop_unique'); sfx('drop_corker'); sfx('hit', 1); }
    assert.ok(P.voices <= P.cap, `${P.voices} voices after loot`);
    const before = P.voices; sfx('shot_rifle', 1); assert.ok(P.voices > before, `the next shot still plays (${before} -> ${P.voices})`);
  } finally { globalThis.OfflineAudioContext = was; initAudio(desk()); }
});

test('a baked combat sound counts as one voice and frees it when it ends', async () => {
  const was = globalThis.OfflineAudioContext; globalThis.OfflineAudioContext = offline();
  try {
    tap.at = null; const ctx = desk(); initAudio(ctx); const P = parts(); await P.bake();
    assert.ok(P.baked.includes('shot_rifle') && P.baked.includes('hit'), P.baked.join());
    const before = P.voices; sfx('shot_rifle', 1); assert.equal(P.voices, before + 1, 'baked playback is one voice');
    ctx.currentTime += 3; P.reclaim(); assert.equal(P.voices, before, 'and that voice is free once the take is over');
  } finally { globalThis.OfflineAudioContext = was; initAudio(desk()); }
});

test('a phone keeps in full only what it would miss, and every name on that list is real', () => {
  for (const n of KEPT) assert.ok(MODELS[n], n); assert.ok(KEPT.size > 60 && KEPT.size < Object.keys(MODELS).length / 3, `${KEPT.size}`); for (const n of ['up', 'boiler', 'chest2', 'rifle3']) assert.ok(KEPT.has(n), n);
});

test('a note is unplugged once it is over, whoever played it', () => {
  tap.at = null; const made = [], ctx = desk(made); initAudio(ctx); const P = parts(), { B, score } = P, into = new Set([B.fx, B.ui, B.amb, B.echo, ...Object.values(score.L)]), there = () => made.filter((n) => [...n.to].some((q) => into.has(q))).length, rest = there();
  const S = { place: 'mine', floor: 6, tier: 2, danger: 0.9, boss: 0, office: 0, psi: -1 }; score.style('baroque'); for (let i = 0; i < 3000; i++) { ctx.currentTime += 0.016; mood(S, 0.016); if (i % 9 === 0) sfx(['explode', 'shot_rifle', 'level'][i % 3], 1); } const busy = there(); assert.ok(busy > rest + 5, `${busy}`); assert.ok(busy < 400, `${busy} are still plugged in`);
  ctx.currentTime += 200; mood({ ...S, place: null }, 0.016); assert.equal(there(), rest, 'and in the end nothing is left but the desk'); score.style('heavy');
});

test('sound that has stopped is started again, first the same and then a new one', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const ctx = desk(), was = globalThis.AudioContext, made = []; globalThis.AudioContext = function () { made.push(desk()); return made.at(-1); }; t.after(() => { globalThis.AudioContext = was; });
  initAudio(ctx); setRoom('pit'); let now = 1e6; const pass = (s, c, speed) => { for (let i = 0; i < s * 20; i++) { now += 50; c.currentTime += 0.05 * speed; t.mock.timers.tick(50); tend(now); } }; pass(5, ctx, 1); assert.ok(!/off and on/.test(health())); const { tapes, strings, heavy } = parts().score;
  pass(3.6, ctx, 0); assert.match(health(), /off and on: 1/, 'its clock stands still, whatever it says'); assert.equal(ctx.woken, 1); pass(4, ctx, 1); assert.doesNotMatch(health(), /stuck/, 'that was enough'); assert.equal(parts().ctx, ctx);
  pass(9, ctx, 0); assert.match(health(), /stuck/); assert.equal(made.length, 0, 'a new one has to wait for a touch'); initAudio(); assert.equal(made.length, 1); assert.equal(ctx.state, 'closed'); const P = parts(); assert.equal(P.ctx, made[0]); assert.equal(P.score.tapes, tapes); assert.equal(P.score.strings, strings); assert.equal(P.score.heavy.tapes, heavy.tapes, 'nothing is recorded twice'); assert.ok(P.B.echo.buffer, 'in the same place'); assert.match(health(), /anew: 1/); assert.doesNotMatch(health(), /stuck/); assert.equal(P.strain, 0);
  initAudio(); assert.equal(made.length, 1, 'once is enough'); initAudio(ctx);
});

test('an interrupted iPhone wakes up again, and one that will not gets a new sound', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const ctx = desk(), was = globalThis.AudioContext; let made = 0; globalThis.AudioContext = function () { made++; return desk(); }; t.after(() => { globalThis.AudioContext = was; });
  initAudio(ctx); ctx.state = 'interrupted'; initAudio(); assert.equal(ctx.state, 'running'); assert.equal(ctx.woken, 1);
  sleep(true); assert.equal(ctx.state, 'suspended'); for (let i = 0; i < 20; i++) tend(performance.now() + i * 1000); assert.doesNotMatch(health(), /stuck/, 'asleep is not stuck'); sleep(false); assert.equal(ctx.state, 'running');
  ctx.stubborn = true; ctx.state = 'interrupted'; initAudio(); tend(performance.now() + 1000); initAudio(); assert.equal(made, 0, 'give it a moment'); tend(performance.now() + 6000); initAudio(); assert.equal(made, 1); initAudio(desk());
});
