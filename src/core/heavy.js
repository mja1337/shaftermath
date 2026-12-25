// The heavy soundtrack: plays src/data/riffs.js. Clean guitars, a voice and a light drummer while it is quiet; two low guitars, a bass and the whole kit in a fight.
// Every sound is recorded once, in the background, by a string, an amplifier and a loudspeaker made here. After that a note is only a recording played back, so the busiest riff costs next to nothing.
import { clamp } from './util.js';
import { heavyFor, tuning } from '../data/riffs.js';
import { chordAt, sounding } from '../data/songs.js';

const hz = (n) => 440 * 2 ** ((n - 69) / 12), rnd = (a, b) => a + Math.random() * (b - a);
/** What comes after what. The score's own drones have the rests to themselves. A new fight carries on in the list where the last one stopped, so short fights do not all sound the same. */
const QUIET = ['rest', 'clean', 'full', 'rest', 'full', 'clean'], TOWN = ['clean', 'full', 'rest'], TITLE = ['clean', 'full', 'chorus', 'riff', 'chorus', 'full'], FIGHT = ['riff', 'groove', 'chorus', 'drop', 'groove', 'riff', 'chorus', 'drop'];
const LOUD = new Set(['riff', 'groove', 'chorus', 'drop']);
/** Strings to record: [heights, seconds, how each is played, how many takes]. The two guitars play different takes, which is what makes them wide. */
const STRINGS = {
  chug: [[27, 30, 33, 36, 39, 42], 0.5, { ring: 0.42, dull: 0.32, pick: 0.09, amp: 'high' }, 2], ring: [[27, 30, 33, 36, 39, 42], 2.4, { ring: 5, dull: 0.72, pick: 0.13, amp: 'high' }, 2],
  power: [[27, 31, 35, 39], 2.8, { ring: 6, dull: 0.75, pick: 0.16, amp: 'high', also: [7, 12] }, 2], bass: [[27, 31, 35, 39], 1.6, { ring: 2.6, dull: 0.8, pick: 0.12, amp: 'bass', deep: 0.6 }, 1],
  clean: [[35, 39, 43, 47, 51, 55, 59, 63], 2.6, { ring: 3.6, dull: 0.78, pick: 0.21, amp: 'clean' }, 1],
};
const LEAD = [54, 62, 70, 78], HELD = 2.2, SEAM = 0.4;
/** The kit: [seconds, how to hit it]. Skins are a falling tone and a crack, metal is a crowd of tones that do not agree with each other. */
const KIT = {
  kick: [0.4, (k) => { k.tone('sine', 150, 52, 0.045, 0.3, 1.1); k.tone('sine', 66, 50, 0.1, 0.36, 0.8); k.tone('triangle', 3400, 900, 0.006, 0.012, 0.7); k.air('bandpass', 3600, 0.8, 0.012, 0.9); k.air('lowpass', 420, 0.7, 0.05, 0.35); }],
  snare: [0.5, (k) => { k.tone('triangle', 268, 206, 0.03, 0.16, 0.9); k.tone('sine', 412, 338, 0.02, 0.1, 0.45); k.air('bandpass', 2300, 0.45, 0.17, 1.2); k.air('highpass', 5600, 0.7, 0.2, 0.55); k.air('bandpass', 950, 1, 0.05, 0.8); }],
  soft: [0.22, (k) => { k.tone('triangle', 246, 212, 0.02, 0.07, 0.6); k.air('bandpass', 2600, 0.6, 0.075, 0.6); }],
  rim: [0.12, (k) => { k.tone('triangle', 1720, 1660, 0.02, 0.028, 0.8); k.tone('sine', 520, 480, 0.02, 0.05, 0.6); k.air('bandpass', 2900, 1.4, 0.014, 0.6); }],
  tom: [0.6, (k) => { k.tone('sine', 188, 112, 0.09, 0.42, 1); k.tone('triangle', 260, 170, 0.05, 0.12, 0.3); k.air('bandpass', 1500, 0.8, 0.03, 0.5); }],
  hat: [0.09, (k) => { k.metal(410, 7600, 0.05, 0.7); k.air('highpass', 9000, 0.7, 0.03, 0.35); }], open: [0.5, (k) => { k.metal(410, 7000, 0.36, 0.7); k.air('highpass', 8600, 0.7, 0.3, 0.3); }],
  crash: [2.4, (k) => { k.metal(287, 4700, 1.9, 0.8); k.metal(431, 7400, 1.3, 0.5); k.air('highpass', 5200, 0.6, 1.2, 0.5); }], china: [1.1, (k) => { k.metal(233, 3300, 0.6, 1); k.metal(347, 5600, 0.42, 0.7); k.air('bandpass', 4200, 0.8, 0.3, 0.7); }],
  ride: [1, (k) => { k.metal(522, 5200, 0.7, 0.4); k.tone('sine', 3150, 3140, 0.1, 0.42, 0.3); k.air('highpass', 7000, 0.7, 0.05, 0.4); }], fall: [1.8, (k) => { k.tone('sine', 96, 30, 0.9, 1.7, 1.2); }],
};
/** Cymbals stay well back: this is where shots and warnings are heard. */
const METAL = new Set(['hat', 'open', 'crash', 'china', 'ride']);

export class Heavy {
  /** @param score the Score, which lends its choir and voices */
  constructor(ctx, B, score) {
    const { gain, filter } = B, side = (p, to) => { const n = ctx.createStereoPanner(); n.pan.value = p; n.connect(to); return n; };
    Object.assign(this, { ctx, B, score, tapes: {}, kind: 'rest', bar: 0, at: 0, count: 0, next: 0, hot: false, turn: { quiet: 0, fight: 0 }, was: '', phase: 0 });
    this.out = gain(1, B.music); this.loud = gain(0, this.out); this.drums = gain(0.54, this.loud); this.drums.connect(gain(0.16, B.musicSend)); this.low = gain(0.8, this.loud); this.guitars = [side(-0.85, gain(0.78, this.loud)), side(0.85, gain(0.78, this.loud))]; this.front = gain(0.46, this.loud); this.front.connect(gain(0.5, B.musicSend));
    this.sky = gain(0, this.out); this.sky.connect(gain(0.9, B.musicSend)); this.soft = gain(0, this.sky); this.under = gain(0.5, this.sky);
    // The clean guitar goes left and right, each a little out of step with the other, and comes back three sixteenths later
    this.picked = gain(1, null); for (const [p, ms, rate] of [[-0.6, 0.011, 0.31], [0.6, 0.017, 0.43]]) { const d = ctx.createDelay(0.1), o = ctx.createOscillator(); d.delayTime.value = ms; o.frequency.value = rate; o.connect(gain(0.0016, d.delayTime)); o.start(); this.picked.connect(d); d.connect(side(p, this.sky)); }
    const echo = this.echo = ctx.createDelay(1.5), back = gain(0.36, echo), dull = filter('lowpass', 2600, 0.5, back); this.picked.connect(gain(0.5, echo)); echo.connect(dull); dull.connect(gain(0.75, this.sky)); this.front.connect(gain(0.3, echo)); // the tune goes in here too
    this.far = filter('lowpass', 420, 0.8, gain(0.5, this.out)); // the low guitars, when they are still behind a wall
  }

  // ---------- making the recordings ----------
  /** One string: a burst of noise going round a loop as long as the note. ring: seconds to die away. dull: how much edge it keeps each time round. pick: how near the end it is struck. */
  string(f, sec, { ring, dull, pick }) {
    const rate = this.ctx.sampleRate, slow = (1 - dull) / dull, n = Math.max(2, Math.floor(rate / f - slow)), len = Math.floor(sec * rate), d = new Float32Array(len), keep = 0.001 ** (1 / (f * ring)), burst = new Float32Array(n); let lp = 0, y = 0;
    for (let i = 0; i < n; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.75; burst[i] = lp; } const gap = Math.max(1, Math.floor(n * pick)); let mean = 0; for (let i = 0; i < n; i++) { d[i] = burst[i] - burst[(i + n - gap) % n]; mean += d[i] / n; } for (let i = 0; i < n; i++) d[i] -= mean;
    for (let i = n; i < len; i++) { y += (d[i - n] - y) * dull; d[i] = y * keep; } return { d, f: rate / (n + slow) };
  }
  /** Through the amplifier and out of the loudspeaker. The low end is taken off before the distortion and put back after it: that is what keeps a string this low tight. */
  amp(x, kind) {
    const f = (type, hzs, q, to, g) => { const n = x.createBiquadFilter(); n.type = type; n.frequency.value = hzs; n.Q.value = q; if (g) n.gain.value = g; n.connect(to); return n; }, gain = (v, to) => { const g = x.createGain(); g.gain.value = v; g.connect(to); return g; };
    const bend = (k, lean, to) => { const w = x.createWaveShaper(), c = new Float32Array(4097); for (let i = 0; i < 4097; i++) c[i] = Math.tanh((i / 2048 - 1) * k + lean) - Math.tanh(lean); w.curve = c; w.oversample = '4x'; w.connect(to); return w; }, out = x.destination;
    if (kind === 'clean') return f('highpass', 110, 0.7, bend(1.4, 0, f('peaking', 2700, 0.9, f('peaking', 420, 0.8, f('lowpass', 6200, 0.7, out), -3), 5)));
    if (kind === 'bass') { const mix = gain(1, out), dirt = f('highpass', 220, 0.7, bend(9, 0.1, f('peaking', 1500, 0.9, f('lowpass', 2100, 0.7, gain(0.16, mix)), 4))), both = x.createGain(); both.connect(f('lowpass', 210, 0.7, bend(1.6, 0, gain(1.7, mix)))); both.connect(dirt); return both; }
    const cab = f('highpass', 72, 0.8, f('peaking', 125, 0.8, f('lowshelf', 260, 0.7, f('peaking', 520, 0.9, f('peaking', 2600, 1.2, f('lowpass', 3500, 0.75, f('lowpass', 5200, 0.6, out)), 0.5), -4), 6), 7));
    return f('highpass', 170, 0.7, f('peaking', 820, 0.7, gain(5, bend(3.2, 0.12, f('highpass', 90, 0.7, gain(2.2, bend(2.6, -0.08, cab))))), 9));
  }
  /** Records everything, one after the other, the most needed first. Whatever is not ready yet is simply not played. */
  async record() {
    if (this.ready) return this.ready; const Off = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext, rate = this.ctx.sampleRate; if (!Off) return (this.ready = Promise.resolve());
    const even = (buf, want, from, to) => { const d = buf.getChannelData(0), a = Math.floor(from * rate), z = Math.min(d.length, Math.floor(to * rate)); let e = 0; for (let i = a; i < z; i++) e += d[i] * d[i]; const k = want / Math.sqrt(e / (z - a) + 1e-12); for (let i = 0; i < d.length; i++) d[i] *= k; return buf; }; // the same loudness for each, whatever the string did
    const string = async (name, n, take) => {
      const [, sec, how] = STRINGS[name], x = new Off(1, Math.ceil(sec * rate), rate), into = this.amp(x, how.amp); let f = 0;
      for (const up of [0, ...(how.also || [])]) { const s = this.string(hz(n + up), sec, how), b = x.createBuffer(1, s.d.length, rate), q = x.createBufferSource(); f ||= s.f; b.copyToChannel(s.d, 0); q.buffer = b; q.playbackRate.value = up ? hz(n + up) / s.f : 1; q.connect(into); q.start(); }
      if (how.deep) for (const [type, up, v] of [['triangle', 0, how.deep], ['sine', 12, how.deep * 0.6]]) { const o = x.createOscillator(), g = x.createGain(); o.type = type; o.frequency.value = hz(n + up); g.gain.setValueAtTime(v, 0); g.gain.exponentialRampToValueAtTime(v * 0.1, sec); o.connect(g); g.connect(x.destination); o.start(); } // the weight under the string
      const buf = even(await x.startRendering(), 0.2, 0, Math.min(sec, 0.3)), d = buf.getChannelData(0); if (how.amp === 'high') for (let i = 0; i < 0.08 * rate; i++) d[i] *= 1 + (name === 'chug' ? 1.1 : 0.7) * Math.exp(-i / (0.011 * rate)); this.tapes[name + n + (take ? 'b' : '')] = { buf, f }; // the pick, a little harder than the amplifier leaves it
    };
    const drum = async (name) => {
      const [sec, play] = KIT[name], x = new Off(1, Math.ceil(sec * rate), rate), glue = x.createWaveShaper(), c = new Float32Array(1025); for (let i = 0; i < 1025; i++) c[i] = Math.tanh((i / 512 - 1) * 1.5); glue.curve = c; glue.connect(x.destination);
      const fall = (v, d) => { const g = x.createGain(); g.gain.setValueAtTime(v, 0); g.gain.exponentialRampToValueAtTime(0.0001, d); g.connect(glue); return g; }, pass = (type, f, q, to) => { const n = x.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
      play({ tone(type, a, b, quick, d, v) { const o = x.createOscillator(); o.type = type; o.frequency.setValueAtTime(a, 0); o.frequency.exponentialRampToValueAtTime(b, quick); o.connect(fall(v, d)); o.start(); }, air: (type, f, q, d, v) => { const s = x.createBufferSource(); s.buffer = this.B.noise; s.connect(pass(type, f, q, fall(v, d))); s.start(0, Math.random()); }, metal(base, f, d, v) { const to = pass('bandpass', f, 0.6, pass('highpass', f * 0.6, 0.7, fall(v * 0.4, d))); for (const m of [1, 1.342, 1.721, 2.283, 2.963, 3.557, 4.111]) { const o = x.createOscillator(); o.type = 'square'; o.frequency.value = base * m; o.connect(to); o.start(); } } });
      const buf = await x.startRendering(), d = buf.getChannelData(0); let top = 0; for (let i = 0; i < d.length; i++) top = Math.max(top, Math.abs(d[i])); for (let i = 0; i < d.length; i++) d[i] *= 0.9 / top; this.tapes[name] = { buf, f: 1 };
    };
    const lead = async (n) => { // a note that never ends, for the tune
      const x = new Off(1, Math.ceil((HELD + SEAM) * rate), rate), into = this.amp(x, 'high'); for (const w of [-0.04, 0.05]) { const o = x.createOscillator(), g = x.createGain(); o.type = 'sawtooth'; o.frequency.value = hz(n + w); g.gain.value = 0.05; o.connect(g); g.connect(into); o.start(); }
      const buf = await x.startRendering(), d = buf.getChannelData(0), seam = Math.floor(SEAM * rate), end = Math.floor(HELD * rate); for (let i = 0; i < seam && end + i < d.length; i++) { const q = i / seam; d[i] = d[i] * Math.sqrt(q) + d[end + i] * Math.sqrt(1 - q); } this.tapes[`lead${n}`] = { buf: even(buf, 0.2, 0.5, 1.5), f: hz(n) };
    };
    return (this.ready = (async () => {
      try {
        for (const n of STRINGS.clean[0]) await string('clean', n, 0); for (const k of ['kick', 'snare', 'china', 'crash', 'hat']) await drum(k); for (const take of [0, 1]) for (const n of STRINGS.chug[0]) await string('chug', n, take); for (const n of STRINGS.bass[0]) await string('bass', n, 0);
        for (const take of [0, 1]) for (const name of ['ring', 'power']) for (const n of STRINGS[name][0]) await string(name, n, take); for (const k in KIT) if (!this.tapes[k]) await drum(k); for (const n of LEAD) await lead(n);
      } catch (e) { console.warn('Some of the music cannot be played here:', e); }
    })());
  }

  // ---------- playing them ----------
  hit(name, t, v, rate = 1, to = this.drums) { if (METAL.has(name)) v *= 0.55; const q = this.tapes[name]; if (!q || v < 0.01) return; const s = this.ctx.createBufferSource(); s.buffer = q.buf; s.playbackRate.value = rate; s.connect(this.B.gain(v, to)); s.start(t); }
  /** A note from the recordings, cut off when its time is up. bend: when it starts to climb a half step, in seconds, or 0. */
  strike(name, t, n, d, v, to, bend = 0, take = '', cut = 0.006) {
    const at = STRINGS[name][0].reduce((p, q) => (Math.abs(q - n) < Math.abs(p - n) ? q : p)), q = this.tapes[name + at + take]; if (!q) return; const s = this.ctx.createBufferSource(), g = this.B.gain(v, to), rate = hz(n) / q.f; s.buffer = q.buf; s.playbackRate.setValueAtTime(rate, t);
    if (bend) { s.playbackRate.setValueAtTime(rate, t + bend); s.playbackRate.linearRampToValueAtTime(rate * 2 ** (1 / 12), t + d); } g.gain.setValueAtTime(v, t + Math.max(0.01, d - cut)); g.gain.linearRampToValueAtTime(0, t + Math.max(0.012, d)); s.connect(g); s.start(t); s.stop(t + d + 0.02);
  }
  /** Both guitars and the bass. */
  both(t, n, d, v, name, bend) { this.guitars.forEach((g, i) => this.strike(name, t + (i ? 0.0035 : 0), n, d, v, g, bend, i ? 'b' : '')); this.strike('bass', t, n, d, v * 0.9, this.low, bend); }
  /** A dead string: only the click of the pick. */
  click(t, n) { this.guitars.forEach((g, i) => this.strike('chug', t, n + 7, 0.028, 0.45, g, 0, i ? 'b' : '')); }
  sing(t, n, d, v) {
    const at = LEAD.reduce((p, q) => (Math.abs(q - n) < Math.abs(p - n) ? q : p)), q = this.tapes[`lead${at}`]; if (!q) return; const { ctx, B } = this, s = ctx.createBufferSource(), g = B.gain(0, this.front), p = g.gain, rate = hz(n) / q.f; s.buffer = q.buf; s.loop = true; s.loopEnd = HELD; s.playbackRate.setValueAtTime(rate * 0.944, t); s.playbackRate.setTargetAtTime(rate, t, 0.018); // slides up into the note
    if (s.detune && d > 0.3) { const o = ctx.createOscillator(), w = B.gain(0, s.detune); o.frequency.value = 5.4; w.gain.setValueAtTime(0, t + 0.18); w.gain.linearRampToValueAtTime(18, t + Math.max(0.32, d * 0.8)); o.connect(w); o.start(t); o.stop(t + d + 0.3); } p.setValueAtTime(0, t); p.linearRampToValueAtTime(v, t + 0.012); p.setValueAtTime(v, t + d * 0.92); p.setTargetAtTime(0, t + d * 0.92, 0.05); s.connect(g); s.start(t, Math.random()); s.stop(t + d + 0.3);
  }

  // ---------- what to play ----------
  /** Somebody has chosen the other soundtrack. */
  hush() { const t = this.ctx.currentTime; for (const g of [this.loud, this.sky]) g.gain.setTargetAtTime(0, t, 0.2); this.was = ''; this.kind = 'rest'; this.hot = false; }
  /** Call every frame. h: how much trouble there is. on: false when the place wants something else, such as the lift music. */
  set(s, h, on) {
    const t = this.ctx.currentTime, was = `${s.place} ${s.floor} ${Boolean(s.title)}`; this.s = s; if (was !== this.was) { this.was = was; this.hot = false; this.phase = 0; this.turn.quiet = s.title || s.place === 'town' ? 0 : 1; this.begin('rest', t); this.next = t + (s.title ? 0.15 : 1); if (s.title) this.begin('clean', t); }
    const loud = LOUD.has(this.kind), k = s.calm ? 0.45 : 1, f = (g, v, c) => g.gain.setTargetAtTime(v * k, t, c), tense = clamp((h - 0.12) * 3.6, 0, 1); this.h = h; this.tense = this.hot ? 0 : tense; f(this.loud, on && loud ? 1 : 0, loud ? 0.008 : 0.25); f(this.sky, on ? (loud ? 0.55 : 0.85) : 0, loud ? 0.1 : 0.5); f(this.soft, 0.34 + tense * 0.5, 0.3);
    if (!on || !s.place) { this.next = t + 0.1; this.hot = false; return; } if (this.next < t - 0.5) this.next = t + 0.05;
    while (this.next < t + 0.3) { this.len = 15 / (heavyFor(s).bpm + ((s.tier || 1) - 1) * 2 + (s.boss > 1 ? (s.boss - 1) * 4 : 0)); this.step(this.next, this.len); this.next += this.len; }
  }
  /** Every part keeps the piece and the tuning it began with, whatever happens meanwhile. */
  begin(kind, t) { this.H = heavyFor(this.s); this.root = tuning(this.s); this.kind = kind; this.brief = false; this.bar = this.at = this.count = 0; if (this.len) this.echo.delayTime.setValueAtTime(this.len * 3, t); }
  /** Which of its bars is next, how long that is, and how many there are in all. */
  shape() {
    const { kind, bar, H } = this; if (kind === 'rest') return { size: 16, bars: this.brief ? 2 : 4 }; if (kind === 'chorus') return { size: 16, bars: 8 }; if (kind === 'clean' || kind === 'full') return { size: H.clean.pick[bar % H.clean.pick.length].size, bars: 8 }; const low = H[kind].low, once = low.reduce((a, b) => a + b.size, 0); return { size: low[bar % low.length].size, bars: low.length * Math.max(1, Math.round((kind === 'riff' ? 116 : 128) / once)) };
  }
  step(t, len) {
    const { s, h } = this, want = Boolean(s.boss) || h > (this.hot ? 0.27 : 0.45);
    if (want && !this.hot && this.at % 4 === 0) { this.hot = true; if (s.title !== true) { let k = FIGHT[this.turn.fight++ % FIGHT.length]; if (k === 'chorus') k = FIGHT[this.turn.fight++ % FIGHT.length]; this.start(k, t); } } // trouble does not wait for the bar line, only for the beat
    else if (this.hot && s.boss && s.boss !== this.phase && this.at % 4 === 0) this.start('drop', t); // a boss, or a boss that has had enough
    else if (this.at === 0 && this.count) { if (!want && this.hot) { this.hot = false; this.end(t, this.root); } else if (this.bar >= this.shape().bars) { const list = this.hot ? FIGHT : s.title ? TITLE : s.place === 'town' ? TOWN : QUIET, k = this.hot ? 'fight' : 'quiet', next = list[this.turn[k]++ % list.length]; LOUD.has(next) ? this.start(next, t) : this.begin(next, t); } }
    if (this.at % 4 === 0) this.phase = s.boss || 0; const { size, bars } = this.shape(), { root } = this; if (s.psi >= 0) this.score.gauge(t, this.count, root + (root < 31 ? 6 : 0)); this[this.kind](t, len, this.H, root, size, bars); this.count++; if (++this.at >= size) { this.at = 0; this.bar++; }
  }
  start(kind, t) { const quiet = !LOUD.has(this.kind); this.begin(kind, t); this.hit('crash', t, 0.42); if (quiet || kind === 'drop') this.hit('fall', t, kind === 'drop' ? 0.75 : 0.5); }
  /** The last chord is left to ring. */
  end(t, root) { this.begin('rest', t); this.brief = true; this.hit('crash', t, 0.3, 0.94, this.sky); this.hit('kick', t, 0.5, 1, this.sky); for (const take of ['', 'b']) this.strike('power', t, root, 2.6, 0.12, this.sky, 0, take, 2.3); }

  rest() {}
  /** Four shapes, one to a bar. In the full version the bass, a light drummer and the voice join in. As trouble comes nearer, so do the low guitars. */
  clean(t, len, H, root, size, bars, full) {
    const { at, bar, tense } = this, C = H.clean, shape = C.shapes[bar % 4], pick = C.pick[bar % C.pick.length].notes, q = pick.find((o) => o.at === at), on = full || tense > 0.1;
    if (q) { const n = root + 12 + shape[q.n], late = t + rnd(0, 0.007); this.strike('clean', late, n, Math.min(2.4, len * 7), (at ? 0.5 : 0.66) * rnd(0.85, 1), this.picked, 0, '', 0.25); if (bar % 4 === 3 && at > size - 5) this.strike('clean', late, n + 12, len * 4, 0.24, this.picked, 0, '', 0.2); }
    if (at === 0) this.score.ghosts(t, shape.slice(1, 4).map((n) => root + 24 + n), len * size, full ? 0.1 : 0.07);
    if (full) { if (at === 0 || (q && q.n < 2 && at > size / 2)) this.strike('bass', t, root + (shape[0] < -4 ? shape[0] + 12 : shape[0]), len * (at ? 3 : size * 0.45), 0.5, this.under, 0, '', 0.08); for (const o of C.sing[bar % 4]) if (o.at === at && bar > 3) this.score.hold('voice', t, root + 24 + o.n, len * o.len * 0.98, 0.3, this.picked, 2600, 0.12); }
    if (on) { const k = full ? 1 : tense, to = this.soft; if (at === 0 || (q && q.n === 0)) this.hit('kick', t, 0.8 * k, 1, to); if (at === (size >> 3) * 4) this.hit(tense > 0.5 ? 'snare' : 'rim', t, 0.8 * k, 1, to); else if (q && q.n === 2 && at % 4 === 2) this.hit('soft', t, 0.28 * k, 1, to); if (at % 2 === 0) this.hit(bar > 3 && full ? 'ride' : 'hat', t, (at % 4 ? 0.22 : 0.4) * k * rnd(0.8, 1), 1, to); }
    if (tense > 0.1 && at % 2 === 0) this.strike('chug', t, root, len * 0.8, tense * (at % 4 ? 0.5 : 0.8), this.far);
  }
  full(...a) { this.clean(...a, true); }

  /** The notes the low string plays, with the kick drum on every one of them. */
  chugs(t, len, notes, root) { const q = notes.find((o) => o.at === this.at); if (!q) return; if (q.n === null) { this.click(t, root); return; } const long = q.len > 1; this.both(t, root + q.n, len * (long ? q.len * 0.96 : 0.82), this.at ? 0.92 : 1, long ? 'ring' : 'chug', q.bend * len); this.hit('kick', t, this.at ? 0.72 : 0.85); }
  /** Four sixteenths round the drums, before something new. */
  fill(t, left) { if (left > 4) return false; this.hit(left > 2 ? 'snare' : 'tom', t, 0.5 + (4 - left) * 0.08, left > 2 ? 1 : left === 2 ? 1.15 : 0.9); return true; }
  high(t, len, notes, root, v) { const q = notes.find((o) => o.at === this.at); if (q && q.n !== null) this.sing(t, root + 36 + (q.n > 12 ? q.n - 12 : q.n), len * q.len * 0.9, v); }
  riff(t, len, H, root, size, bars) { const { at, bar } = this, low = H.riff.low[bar % H.riff.low.length], sn = H.riff.snare[bar % H.riff.snare.length][at], last = bar === bars - 1 && this.fill(t, size - at); this.chugs(t, len, low.notes, root); if (!last && sn !== '.') this.hit(sn === 's' ? 'snare' : 'soft', t, sn === 's' ? 0.85 : 0.4); if (at % 2 === 0 && !last) this.hit(at % 4 ? 'hat' : bar % 4 > 1 ? 'open' : 'hat', t, at % 4 ? 0.22 : 0.36); }
  groove(t, len, H, root, size, bars) { const { at, bar } = this, G = H.groove, last = bar === bars - 1 && this.fill(t, size - at); this.chugs(t, len, G.low[bar % 2].notes, root); if (bar > 3) this.high(t, len, G.high[bar % 2].notes, root, 0.6); if (at === 8 && !last) this.hit('snare', t, 0.9); if (at % 4 === 0 && !last) this.hit(bar > 3 ? 'china' : 'open', t, at ? 0.34 : 0.42); }
  /** The breakdown. Half speed, the crash on every beat, and nothing at all in the gaps. */
  drop(t, len, H, root, size, bars) { const { at, bar } = this, last = bar === bars - 1 && this.fill(t, size - at); this.chugs(t, len, H.drop.low[bar % 2].notes, root); if (at === 8 && !last) this.hit('snare', t, 1); if (at % 4 === 0 && !last) this.hit('china', t, 0.4); if (bar > 3 && at === 0) this.score.ghosts(t, [root + 36, root + 37], len * 15, 0.3); }
  /** The tune of the quiet piece at full height, over its own bass. */
  chorus(t, len, H, root, size, bars) {
    const { at, bar } = this, S = H.song, chord = chordAt(S, bar, at), fresh = at === 0 || (at === 8 && chordAt(S, bar, 0) !== chord), second = bar > 3, last = bar === bars - 1 && this.fill(t, size - at);
    if (fresh) { const n = chord[0] % 12, under = root + (n > 7 ? n - 12 : n), whole = at === 0 && chordAt(S, bar, 8) === chord; this.both(t, under < 26 ? under + 12 : under, len * (whole ? 15.8 : 7.9), 0.8, 'power'); this.score.ghosts(t, chord.map((c) => root + 24 + (c % 12)), len * (whole ? 16 : 8), 0.2); }
    const a = sounding(S.a, bar, at), b = sounding(S.b, bar, at); if (a.at === at && a.n !== null) this.sing(t, root + 24 + a.n + (Math.max(...S.a.flat().map((q) => q.n ?? 0)) < 13 ? 12 : 0), len * a.len * 0.97, 0.9); if (second && b.at === at && b.n !== null) this.score.hold('voice', t, root + 24 + b.n, len * b.len, 0.5, this.front, 3000, 0.05);
    if ([0, 3, 6, 10, 11].includes(at) || (second && at % 2 === 0 && bar % 4 === 3)) this.hit('kick', t, at ? 0.62 : 0.8); if (at === 8 && !last) this.hit('snare', t, 0.9); if (at % 4 === 0 && !last) this.hit(second ? 'crash' : 'ride', t, second ? 0.26 : 0.5);
  }
}
