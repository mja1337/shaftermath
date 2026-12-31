// The heavy soundtrack: plays src/data/riffs.js. Clean guitars, a voice and a light drummer while it is quiet; two low guitars, a bass and the whole kit in a fight.
// Every sound is recorded once, in the background, by a string, an amplifier and a loudspeaker made here. After that a note is only a recording played back, so the busiest riff costs next to nothing.
import { clamp, glide } from './util.js';
import { handheld } from './touch.js';
import { heavyFor, tuning } from '../data/riffs.js';
import { chordAt, sounding } from '../data/songs.js';

const hz = (n) => 440 * 2 ** ((n - 69) / 12), rnd = (a, b) => a + Math.random() * (b - a);
/** What comes after what while it is quiet. */
const QUIET = ['clean', 'full', 'rest', 'full'], TOWN = ['clean', 'full', 'rest'], TITLE = ['clean', 'full', 'chorus', 'riff', 'chorus', 'full'];
/** And in a fight, by how deep you are: tunes near the top, breakdowns near the bottom. A new fight carries on in the list where the last one stopped, so short fights do not all sound the same. */
const FIGHTS = [['riff', 'chorus', 'groove', 'chorus', 'riff', 'drop'], ['riff', 'groove', 'chorus', 'drop', 'groove', 'riff', 'chorus', 'drop'], ['riff', 'drop', 'groove', 'chorus', 'drop', 'groove', 'drop']], fights = (H) => FIGHTS[H.depth < 0.35 ? 0 : H.depth < 0.7 ? 1 : 2];
const LOUD = new Set(['build', 'riff', 'groove', 'chorus', 'drop']);
/** What the drummer does just before something new. The last letter is the last sixteenth: s snare, t tom, k both feet. */
const FILLS = ['s.s.sstt', '....sstt', 's.ts.tst', '..s.sttt', 'k.ks.stt'];
/** Strings to record: [heights, seconds, how each is played, how many takes]. The two guitars play different takes, which is what makes them wide. ring: seconds for the note to die away. edge: seconds for its brightness to go. A palm on the strings takes the edge off at once and leaves the thump. */
const LOW = [25, 28, 31, 34, 37, 40, 44, 49];
const STRINGS = {
  chug: [LOW, 0.42, { ring: 0.8, edge: 0.13, pick: 0.13, soft: 0.42, amp: 'high', hold: 0.1, tail: 0.07, thump: 0.5 }, 2], ring: [LOW, 2.6, { ring: 7, edge: 2.4, pick: 0.16, soft: 0.34, amp: 'high', hold: 2, tail: 0.5, thump: 0.25 }, 2],
  power: [[25, 29, 33, 37, 41], 4.6, { ring: 9, edge: 3, pick: 0.18, soft: 0.36, amp: 'high', also: [7, 12], hold: 1.6, tail: 1.3, thump: 0.25 }, 2], bass: [[25, 29, 33, 37, 42], 1.8, { ring: 3.4, edge: 0.7, pick: 0.16, soft: 0.5, amp: 'bass', deep: 0.6 }, 1],
  clean: [[35, 39, 43, 47, 51, 55, 59, 63], 3.2, { ring: 5.5, edge: 1.15, pick: 0.3, soft: 0.3, amp: 'clean' }, 1],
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

/** A recording as it is kept. On a phone that is every other sample, which its speaker cannot tell apart, because the browser there closes a page that holds too much. */
export function thin(ctx, buf, small = handheld()) {
  if (!small) return buf; const d = buf.getChannelData(0), n = d.length >> 1, out = ctx.createBuffer(1, n, buf.sampleRate / 2), q = out.getChannelData(0); for (let i = 0; i < n; i++) q[i] = d[i * 2] * 0.5 + (d[i * 2 + 1] + (i ? d[i * 2 - 1] : 0)) * 0.25; return out;
}
export class Heavy {
  /** @param score the Score, which lends its choir and voices @param old see Score */
  constructor(ctx, B, score, old) {
    const { gain, filter } = B, side = (p, to) => { const n = ctx.createStereoPanner(); n.pan.value = p; n.connect(to); return n; };
    Object.assign(this, { ctx, B, score, tapes: {}, kind: 'rest', bar: 0, at: 0, count: 0, next: 0, hot: false, turn: { quiet: 0, fight: 0 }, was: '', phase: 0, since: 0, H: heavyFor({ place: 'town' }), root: tuning({ place: 'town' }) }); if (old) { this.tapes = old.tapes; this.ready = old.ready; }
    // The top half of the guitars goes round the compressor as well, or the bottom string and the kick would push the bite down with them
    this.out = gain(1, B.music); this.squash = ctx.createDynamicsCompressor(); for (const [k, v] of [['threshold', -22], ['knee', 8], ['ratio', 3], ['attack', 0.012], ['release', 0.13]]) this.squash[k].value = v; this.squash.connect(this.out); this.loud = gain(0, this.squash); this.drums = gain(0.54, this.loud); this.drums.connect(gain(0.16, B.musicSend)); this.low = gain(0.72, this.loud); this.amps = [gain(1.05, this.loud), gain(1.05, this.loud)]; this.grit = gain(0, this.out); this.edge = gain(0, filter('highpass', 620, 0.7, this.grit)); for (const g of this.amps) g.connect(this.edge); this.guitars = [side(-0.85, this.amps[0]), side(0.85, this.amps[1])]; this.front = gain(0.46, this.loud); this.front.connect(gain(0.5, B.musicSend));
    this.sky = gain(0, this.out); this.sky.connect(gain(0.9, B.musicSend)); this.soft = gain(0, this.sky); this.under = gain(0.5, this.sky);
    // The clean guitar goes left and right, each a little out of step with the other, and comes back three sixteenths later
    this.picked = gain(1, null); for (const [p, ms, rate] of [[-0.6, 0.011, 0.31], [0.6, 0.017, 0.43]]) { const d = ctx.createDelay(0.1), o = ctx.createOscillator(); d.delayTime.value = ms; o.frequency.value = rate; o.connect(gain(0.0016, d.delayTime)); o.start(); this.picked.connect(d); d.connect(side(p, this.sky)); }
    const echo = this.echo = ctx.createDelay(1.5), back = gain(0.36, echo), dull = filter('lowpass', 2600, 0.5, back); this.picked.connect(gain(0.5, echo)); echo.connect(dull); dull.connect(gain(0.75, this.sky)); this.front.connect(gain(0.3, echo)); // the tune goes in here too
    this.far = filter('lowpass', 420, 0.8, gain(0.5, this.out)); // the low guitars, when they are still behind a wall
  }

  // ---------- making the recordings ----------
  /** One string. A plectrum pushes it aside and lets go, which sends two dents round it for as long as the note lasts; a little of the pick's scrape goes with them. pick: how near the end it is struck. soft: how blunt the dents are, in thousandths of a second. */
  string(f, sec, { ring, edge, pick, soft }) {
    const rate = this.ctx.sampleRate, w = (2 * Math.PI * 1000) / rate, K = (10 ** (6 / (edge * f)) - 1) / (w * w), dull = K < 1e-6 ? 1 : (Math.sqrt(1 + 4 * K) - 1) / (2 * K), slow = (1 - dull) / dull; // how much of the top is lost each time round
    const n = Math.max(4, Math.floor(rate / f - slow)), len = Math.floor(sec * rate), d = new Float32Array(len), keep = 0.001 ** (1 / (f * ring)), wide = Math.max(1.5, (soft / 1000) * rate), dent = (i, at) => { const x = (((i - at + n * 1.5) % n) - n / 2) / wide; return Math.exp(-x * x); };
    let lp = 0, mean = 0, e = 0, y = 0; const gap = n * pick, first = wide * 2.5; for (let i = 0; i < n; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.3; d[i] = dent(i, first) - dent(i, first + gap) + lp * 0.16 * Math.exp(-i / (0.004 * rate)); mean += d[i] / n; }
    for (let i = 0; i < n; i++) { d[i] -= mean; e += d[i] * d[i] / n; } const k = 0.2 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= k; for (let i = n; i < len; i++) { y += (d[i - n] - y) * dull; d[i] = y * keep; } return { d, f: rate / (n + slow) };
  }
  /** Through the amplifier and out of the loudspeaker. The low end is taken off before the distortion and put back after it: that is what keeps a string this low tight. */
  amp(x, kind) {
    const f = (type, hzs, q, to, g) => { const n = x.createBiquadFilter(); n.type = type; n.frequency.value = hzs; n.Q.value = q; if (g) n.gain.value = g; n.connect(to); return n; }, gain = (v, to) => { const g = x.createGain(); g.gain.value = v; g.connect(to); return g; };
    const bend = (k, lean, to) => { const w = x.createWaveShaper(), c = new Float32Array(4097); for (let i = 0; i < 4097; i++) c[i] = Math.tanh((i / 2048 - 1) * k + lean) - Math.tanh(lean); w.curve = c; w.oversample = '4x'; w.connect(to); return w; }, out = x.destination;
    if (kind === 'clean') return f('highpass', 95, 0.7, gain(1.5, bend(1.5, 0.08, f('peaking', 240, 0.8, f('peaking', 1900, 0.8, f('lowpass', 3900, 0.7, f('lowpass', 5200, 0.6, out)), 2), 2.5))));
    if (kind === 'bass') { const mix = gain(1, out), dirt = f('highpass', 220, 0.7, bend(9, 0.1, f('peaking', 1500, 0.9, f('lowpass', 2100, 0.7, gain(0.34, mix)), 3))), both = x.createGain(); both.connect(f('lowpass', 210, 0.7, bend(1.6, 0, gain(1.7, mix)))); both.connect(dirt); return both; }
    // Two valves in a row, the second one flat out, so the note stays at one level for as long as the string gives it anything. Then a big closed cabinet: a lump at the bottom, plenty of wood above it, bite at 2 kHz and nothing past 5
    const cab = f('highpass', 62, 0.9, f('highpass', 50, 0.7, f('peaking', 104, 1.1, f('peaking', 330, 0.7, f('peaking', 1100, 0.8, f('peaking', 2250, 1, f('lowpass', 4100, 0.9, f('lowpass', 4600, 0.6, f('lowpass', 5800, 0.6, out))), 5.5), 3), 3), 4)));
    return f('highpass', 105, 0.8, f('peaking', 760, 0.6, gain(7, bend(2.6, 0.16, f('highpass', 110, 0.7, f('lowpass', 4800, 0.7, gain(6, bend(2.4, -0.1, cab)))))), 7));
  }
  /** Records everything, one after the other, the most needed first. Whatever is not ready yet is simply not played. */
  async record() {
    if (this.ready) return this.ready; const Off = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext, rate = this.ctx.sampleRate; if (!Off) return (this.ready = Promise.resolve());
    const even = (buf, want, from, to) => { const d = buf.getChannelData(0), a = Math.floor(from * rate), z = Math.min(d.length, Math.floor(to * rate)); let e = 0; for (let i = a; i < z; i++) e += d[i] * d[i]; const k = want / Math.sqrt(e / (z - a) + 1e-12); for (let i = 0; i < d.length; i++) d[i] *= k; return buf; }; // the same loudness for each, whatever the string did
    const string = async (name, n, take) => {
      const [, sec, how] = STRINGS[name], x = new Off(1, Math.ceil(sec * rate), rate), into = this.amp(x, how.amp); let f = 0;
      for (const up of [0, ...(how.also || [])]) { const s = this.string(hz(n + up), sec, how), b = x.createBuffer(1, s.d.length, rate), q = x.createBufferSource(); f ||= s.f; b.copyToChannel(s.d, 0); q.buffer = b; q.playbackRate.value = up ? hz(n + up) / s.f : 1; q.connect(into); q.start(); }
      if (how.deep) for (const [type, up, v] of [['triangle', 0, how.deep], ['sine', 12, how.deep * 0.6]]) { const o = x.createOscillator(), g = x.createGain(); o.type = type; o.frequency.value = hz(n + up); g.gain.setValueAtTime(v, 0); g.gain.exponentialRampToValueAtTime(v * 0.1, sec); o.connect(g); g.connect(x.destination); o.start(); } // the weight under the string
      const buf = await x.startRendering(), d = buf.getChannelData(0); if (how.hold) { // a compressor that holds the note level, the thump of the palm on the bridge, and a gate that shuts behind it
        const a = Math.exp(-1 / (0.012 * rate)), from = Math.floor(0.03 * rate); let e = 0, top = 0; for (let i = 0; i < from; i++) top += d[i] * d[i]; const want = Math.sqrt(top / from); e = want * want;
        for (let i = 0; i < d.length; i++) { const T = i / rate; e = e * a + d[i] * d[i] * (1 - a); d[i] *= Math.min(4, (want / (Math.sqrt(e) + want * 0.02)) ** 0.75); if (how.thump) d[i] += Math.sin(2 * Math.PI * (78 * T + 0.62 * (1 - Math.exp(-T / 0.018)))) * want * 1.6 * how.thump * Math.exp(-T / 0.05) * Math.min(1, T / 0.003); if (T > how.hold) d[i] *= Math.exp(-(T - how.hold) / how.tail); }
      } const soften = Math.floor((how.amp === 'clean' ? 0.004 : 0.0015) * rate); for (let i = 0; i < soften; i++) d[i] *= i / soften; this.tapes[name + n + (take ? 'b' : '')] = { buf: thin(this.ctx, even(buf, 0.2, 0, Math.min(sec, name === 'chug' ? 0.1 : 0.3))), f };
    };
    const drum = async (name) => {
      const [sec, play] = KIT[name], x = new Off(1, Math.ceil(sec * rate), rate), glue = x.createWaveShaper(), c = new Float32Array(1025); for (let i = 0; i < 1025; i++) c[i] = Math.tanh((i / 512 - 1) * 1.5); glue.curve = c; glue.connect(x.destination);
      const fall = (v, d) => { const g = x.createGain(); g.gain.setValueAtTime(v, 0); g.gain.exponentialRampToValueAtTime(0.0001, d); g.connect(glue); return g; }, pass = (type, f, q, to) => { const n = x.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
      play({ tone(type, a, b, quick, d, v) { const o = x.createOscillator(); o.type = type; o.frequency.setValueAtTime(a, 0); o.frequency.exponentialRampToValueAtTime(b, quick); o.connect(fall(v, d)); o.start(); }, air: (type, f, q, d, v) => { const s = x.createBufferSource(); s.buffer = this.B.noise; s.connect(pass(type, f, q, fall(v, d))); s.start(0, Math.random()); }, metal(base, f, d, v) { const to = pass('bandpass', f, 0.6, pass('highpass', f * 0.6, 0.7, fall(v * 0.4, d))); for (const m of [1, 1.342, 1.721, 2.283, 2.963, 3.557, 4.111]) { const o = x.createOscillator(); o.type = 'square'; o.frequency.value = base * m; o.connect(to); o.start(); } } });
      const buf = await x.startRendering(), d = buf.getChannelData(0); let top = 0; for (let i = 0; i < d.length; i++) top = Math.max(top, Math.abs(d[i])); for (let i = 0; i < d.length; i++) d[i] *= 0.9 / top; this.tapes[name] = { buf: thin(this.ctx, buf), f: 1 };
    };
    const lead = async (n) => { // a note that never ends, for the tune
      const x = new Off(1, Math.ceil((HELD + SEAM) * rate), rate), into = this.amp(x, 'high'); for (const w of [-0.04, 0.05]) { const o = x.createOscillator(), g = x.createGain(); o.type = 'sawtooth'; o.frequency.value = hz(n + w); g.gain.value = 0.05; o.connect(g); g.connect(into); o.start(); }
      const buf = await x.startRendering(), d = buf.getChannelData(0), seam = Math.floor(SEAM * rate), end = Math.floor(HELD * rate); for (let i = 0; i < seam && end + i < d.length; i++) { const q = i / seam; d[i] = d[i] * Math.sqrt(q) + d[end + i] * Math.sqrt(1 - q); } this.tapes[`lead${n}`] = { buf: thin(this.ctx, even(buf, 0.2, 0.5, 1.5)), f: hz(n) };
    };
    return (this.ready = (async () => {
      try {
        for (const n of STRINGS.clean[0]) await string('clean', n, 0); for (const k of ['kick', 'snare', 'china', 'crash', 'hat']) await drum(k); for (const take of [0, 1]) for (const n of STRINGS.chug[0]) await string('chug', n, take); for (const n of STRINGS.bass[0]) await string('bass', n, 0);
        for (const take of [0, 1]) for (const name of ['ring', 'power']) for (const n of STRINGS[name][0]) await string(name, n, take); for (const k in KIT) if (!this.tapes[k]) await drum(k); for (const n of LEAD) await lead(n);
        { const { buf } = this.tapes.crash, back = this.ctx.createBuffer(1, buf.length, buf.sampleRate); back.copyToChannel(buf.getChannelData(0).slice().reverse(), 0); this.tapes.rise = { buf: back, f: 1 }; } // a crash played backwards, to lead into something
      } catch (e) { console.warn('Some of the music cannot be played here:', e); }
    })());
  }

  // ---------- playing them ----------
  hit(name, t, v, rate = 1, to = this.drums) { if (METAL.has(name)) v *= 0.55; const q = this.tapes[name]; if (!q || v < 0.01) return; const s = this.ctx.createBufferSource(); s.buffer = q.buf; s.playbackRate.value = rate; s.connect(this.score.plug(v, to, t + q.buf.duration / rate)); s.start(t); }
  /** A note from the recordings, cut off when its time is up. bend: when it starts to climb a half step, in seconds, or 0. */
  strike(name, t, n, d, v, to, bend = 0, take = '', cut = 0.014) {
    const at = STRINGS[name][0].reduce((p, q) => (Math.abs(q - n) < Math.abs(p - n) ? q : p)), q = this.tapes[name + at + take]; if (!q) return; const s = this.ctx.createBufferSource(), g = this.score.plug(v, to, t + d + 0.02), rate = hz(n) / q.f; s.buffer = q.buf; s.playbackRate.setValueAtTime(rate, t);
    if (bend) { s.playbackRate.setValueAtTime(rate, t + bend); s.playbackRate.linearRampToValueAtTime(rate * 2 ** (1 / 12), t + d); } g.gain.setValueAtTime(v, t + Math.max(0.01, d - cut)); g.gain.linearRampToValueAtTime(0, t + Math.max(0.012, d)); s.connect(g); s.start(t); s.stop(t + d + 0.02);
  }
  /** Both guitars and the bass. */
  both(t, n, d, v, name, bend) { this.guitars.forEach((g, i) => this.strike(name, t + (i ? 0.0035 : 0), n, d, v, g, bend, i ? 'b' : '')); this.strike('bass', t, n, d, v * 0.9, this.low, bend); }
  /** A dead string: only the click of the pick. */
  click(t, n) { this.guitars.forEach((g, i) => this.strike('chug', t, n + 5, 0.04, 0.4, g, 0, i ? 'b' : '', 0.02)); }
  sing(t, n, d, v) {
    const at = LEAD.reduce((p, q) => (Math.abs(q - n) < Math.abs(p - n) ? q : p)), q = this.tapes[`lead${at}`]; if (!q) return; const { ctx, B } = this, s = ctx.createBufferSource(), g = this.score.plug(0, this.front, t + d + 0.3), p = g.gain, rate = hz(n) / q.f; s.buffer = q.buf; s.loop = true; s.loopEnd = HELD; s.playbackRate.setValueAtTime(rate * 0.944, t); s.playbackRate.setTargetAtTime(rate, t, 0.018); // slides up into the note
    if (s.detune && d > 0.3) { const o = ctx.createOscillator(), w = B.gain(0, s.detune); o.frequency.value = 5.4; w.gain.setValueAtTime(0, t + 0.18); w.gain.linearRampToValueAtTime(18, t + Math.max(0.32, d * 0.8)); o.connect(w); o.start(t); o.stop(t + d + 0.3); } p.setValueAtTime(0, t); p.linearRampToValueAtTime(v, t + 0.012); p.setValueAtTime(v, t + d * 0.92); p.setTargetAtTime(0, t + d * 0.92, 0.05); s.connect(g); s.start(t, Math.random()); s.stop(t + d + 0.3);
  }

  /** The backwards crash, timed to be over when the next part starts. d: seconds until then. */
  rise(t, d, v) { const q = this.tapes.rise; if (!q) return; const s = this.ctx.createBufferSource(), from = Math.max(0, q.buf.duration - d); s.buffer = q.buf; s.connect(this.score.plug(v, this.drums, t + d)); s.start(t, from); s.stop(t + d); }

  // ---------- what to play ----------
  /** Somebody has chosen the other soundtrack. */
  hush() { const t = this.ctx.currentTime; for (const g of [this.loud, this.grit, this.sky]) glide(g.gain, 0, t, 0.2); this.was = ''; this.kind = 'rest'; this.hot = false; }
  /** Call every frame. h: how much trouble there is. on: false when the place wants something else, such as the lift music. */
  set(s, h, on) {
    const t = this.ctx.currentTime, was = `${s.place} ${s.floor} ${Boolean(s.title)}`; this.s = s;
    if (was !== this.was) { // another floor, another piece: the old one fades before the new one begins
      const before = this.was; this.was = was; this.hot = false; this.phase = 0; this.turn.quiet = 0; const wait = before ? 1.5 : 0.15; if (before) { const g = this.out.gain; g.cancelScheduledValues(t); g.setTargetAtTime(0, t, 0.3); g.setValueAtTime(1, t + wait); } this.begin(s.title || !before ? 'clean' : 'rest', t); this.brief = true; this.next = t + wait;
    }
    const loud = LOUD.has(this.kind), k = s.calm ? 0.45 : 1, f = (g, v, c) => glide(g.gain, v * k, t, c), tense = clamp((h - 0.12) * 3.6, 0, 1); this.h = h; this.tense = this.hot ? 0 : tense; const push = on && loud ? (this.kind === 'build' || s.title ? 1 : 0.9 + clamp((h - 0.35) / 0.55, 0, 1) * 0.3) : 0; f(this.loud, push, loud ? 0.06 : 0.5); f(this.grit, push, loud ? 0.06 : 0.5); // the worse it gets, the harder they play
    f(this.sky, on ? (loud ? 0.55 : 0.85) : 0, loud ? 0.45 : 0.6); f(this.soft, 0.34 + tense * 0.5, 0.3);
    if (!on || !s.place) { this.next = t + 0.1; this.hot = false; return; } if (this.next < t - 0.5) this.next = t + 0.05;
    while (this.next < t + 0.3) { this.len = 15 / (this.H.bpm + ((s.tier || 1) - 1) * 2 + (s.boss > 1 ? (s.boss - 1) * 4 : 0)); this.step(this.next, this.len); this.next += this.len; }
  }
  /** Every part keeps the piece, the speed and the tuning it began with, whatever happens meanwhile. */
  begin(kind, t) { const s = LOUD.has(kind) ? this.s : { ...this.s, boss: 0 }; this.H = heavyFor(s); this.root = tuning(s); this.kind = kind; for (const g of this.amps) g.gain.setTargetAtTime(1.15 + 0.5 * this.H.depth, t, 0.05); this.edge.gain.setTargetAtTime(0.6 + 0.5 * this.H.depth, t, 0.05); this.brief = this.tail = false; this.bar = this.at = this.count = 0; if (this.len) this.echo.delayTime.setTargetAtTime(this.len * 3, t, 0.05); }
  /** Which of its bars is next, how long that is, and how many there are in all. */
  shape() {
    const { kind, bar, H } = this; if (kind === 'rest') return { size: 16, bars: this.brief ? 1 : 3 }; if (kind === 'build') return { size: 8, bars: 1 }; if (kind === 'chorus') return { size: 16, bars: 8 };
    if (kind === 'clean' || kind === 'full') return { size: H.clean.pick[bar % H.clean.pick.length].size, bars: kind === 'full' ? 16 : 12 }; const { low } = H[kind]; return { size: low[bar % low.length].size, bars: low.length };
  }
  step(t, len) {
    const { s, h } = this, want = Boolean(s.boss) || h > (this.hot ? 0.27 : 0.45), beat = this.at % 4 === 0;
    if (want && beat && (!this.hot || (s.boss && s.boss !== this.phase && this.kind !== 'build'))) { this.lead(s.boss && !this.hot && this.phase !== s.boss ? 'drop' : this.hot ? 'drop' : this.choose(), t); this.hot = true; } // trouble does not wait for the bar line, only for the beat. A boss that has had enough gets a breakdown
    else if (this.at === 0 && this.count) {
      if (!want && this.hot && this.since > 3) { this.hot = false; this.end(t, this.root); } else if (this.bar >= this.shape().bars) {
        if (this.kind === 'build') this.start(this.then, t); else if (this.hot) this.start(this.choose(), t); else { const list = s.title ? TITLE : s.place === 'town' ? TOWN : QUIET, next = list[this.turn.quiet++ % list.length]; LOUD.has(next) ? (LOUD.has(this.kind) ? this.start(next, t) : this.lead(next, t)) : LOUD.has(this.kind) ? this.end(t, this.root, next) : this.begin(next, t); }
      }
    }
    if (beat) this.phase = s.boss || 0; const { size, bars } = this.shape(), { root } = this; if (s.psi >= 0) this.score.gauge(t, this.count, root + (root < 31 ? 6 : 0)); this[this.kind](t, len, this.H, root, size, bars); this.count++; if (++this.at >= size) { this.at = 0; this.bar++; this.since++; }
  }
  /** The next part of a fight. */
  choose() { const list = fights(heavyFor(this.s)); return list[this.turn.fight++ % list.length]; }
  /** Two beats that lead from quiet into something loud: the guitars and the drums come up from nothing, on the way to the first note. */
  lead(then, t) { const { count, len } = this; this.begin('build', t); this.then = then; this.since = 0; if (count) this.rise(t, (len || 0.13) * 8, 0.5); }
  build(t, len, H, root, size) { const { at } = this, k = (at + 1) / size; if (at % 2 === 0 || at > 4) this.both(t, root, len * 0.8, 0.25 + k * 0.6, 'chug', 0); this.hit(at < 4 ? 'tom' : 'snare', t, 0.12 + k * k * 0.6, at < 4 ? 0.9 : 1); if (at % 2 === 0) this.hit('kick', t, 0.3 + k * 0.45); }
  start(kind, t) { const from = this.kind; this.begin(kind, t); this.hit('crash', t, 0.42); if (from === 'build' || kind === 'drop') this.hit('fall', t, kind === 'drop' ? 0.75 : 0.45); }
  /** The last chord is left to ring, and the clean guitar comes in under it. */
  end(t, root, next = 'clean') { this.begin(next, t); this.tail = true; this.hit('crash', t, 0.3, 0.94, this.sky); this.hit('kick', t, 0.5, 1, this.sky); for (const take of ['', 'b']) this.strike('power', t, root, 4.4, 0.15, this.sky, 0, take, 3.4); this.strike('bass', t, root, 1.7, 0.3, this.under, 0, '', 1.2); }

  rest(t, len, H, root) { if (this.at === 0 && this.bar === 0 && !this.brief) this.score.ghosts(t, [0, 7, 12, 14].map((n) => root + 24 + n), len * 40, 0.09); }
  /** Rounds of four bars, one shape to a bar, that take turns with a second set of shapes. Each round adds something: a voice, a drummer, a higher line. Further down there is a growl underneath. As trouble comes nearer, so do the low guitars. */
  clean(t, len, H, root, size, bars, full) {
    const { at, bar, tense } = this, C = H.clean, round = bar >> 2, second = round % 2 === 1, shape = (second ? C.b : C.a)[bar % 4], pick = C.pick[bar % C.pick.length].notes, q = pick.find((o) => o.at === at), on = (full && round > 0) || tense > 0.1, swell = [0.7, 0.88, 0.8, 1][round] * (0.92 + (bar % 4) * 0.03) * (this.tail && bar < 2 ? 0.4 + bar * 0.35 : 1) * (bar === bars - 1 ? 1 - (at / size) * 0.4 : 1);
    if (q) { const n = root + 12 + shape[q.n], late = t + rnd(0, 0.009); this.strike('clean', late, n, Math.min(3, len * 9), (at ? 0.5 : 0.66) * rnd(0.82, 1) * swell, this.picked, 0, '', 0.4); if (round > 0 && bar % 4 === 3 && at > size - 5) this.strike('clean', late, n + 12, len * 5, 0.22 * swell, this.picked, 0, '', 0.25); }
    if (at === 0) { this.score.ghosts(t, shape.slice(1, 4).map((n) => root + 24 + n), len * size, (full ? 0.1 : 0.07) * swell); if (H.depth > 0.4 && bar % 4 === 0 && round > 0) for (const take of ['', 'b']) this.strike('power', t, root + (shape[0] % 12 > 6 ? (shape[0] % 12) - 12 : shape[0] % 12), Math.min(4.4, len * size * 2), 0.05 * H.depth, this.sky, 0, take, 2); }
    if (full) { if (round > 0 && (at === 0 || (q && q.n < 2 && at > size / 2))) this.strike('bass', t, root + (shape[0] < -4 ? shape[0] + 12 : shape[0]), len * (at ? 3 : size * 0.45), 0.5 * swell, this.under, 0, '', 0.08); const line = round === 1 || round === 3 ? C.high : round === 2 ? C.sing : null; if (line) for (const o of line[bar % 4]) if (o.at === at) this.score.hold('voice', t, root + 24 + o.n, len * o.len * 0.98, (round === 1 ? 0.2 : 0.3) * swell, this.picked, 2200, 0.16); }
    if (on) { const k = (full ? 0.55 + round * 0.15 : tense), to = this.soft; if (at === 0 || (q && q.n === 0)) this.hit('kick', t, 0.8 * k, 1, to); if (at === (size >> 3) * 4) this.hit(tense > 0.5 || (full && round === 3) ? 'snare' : 'rim', t, 0.8 * k, 1, to); else if (q && q.n === 2 && at % 4 === 2) this.hit('soft', t, 0.28 * k, 1, to); if (at % 2 === 0) this.hit(round > 1 && full ? 'ride' : 'hat', t, (at % 4 ? 0.22 : 0.4) * k * rnd(0.75, 1), 1, to); }
    if (tense > 0.1 && at % 2 === 0) this.strike('chug', t, root, len * 0.8, tense * (at % 4 ? 0.5 : 0.8), this.far);
  }
  full(...a) { this.clean(...a, true); }

  /** The notes the low string plays, with the kick drum on every one of them. */
  chugs(t, len, notes, root, k = 1) { const q = notes.find((o) => o.at === this.at); if (!q) return false; if (q.n === null) { this.click(t, root); return true; } const long = q.len > 1; this.both(t, root + q.n, len * (long ? q.len * 0.96 : 0.9), (this.at ? rnd(0.84, 0.94) : 1) * k, long ? 'ring' : 'chug', q.bend * len); this.hit('kick', t, (this.at ? 0.7 : 0.85) * k); return true; }
  /** The last bar of a part: a crash backwards from its first beat, and a fill at the end of it. True while the drummer is busy with that. */
  fill(t, len, left, size) { if (left === size) this.rise(t, len * size, 0.42); const c = FILLS[(this.turn.fight + this.turn.quiet) % FILLS.length][8 - left]; if (left > 8 || (left > 4 && c === '.')) return false; if (c === 's' || c === 't') this.hit(c === 's' ? 'snare' : 'tom', t, 0.45 + (8 - left) * 0.05, c === 's' ? 1 : 0.8 + left * 0.08); else if (c === 'k') this.hit('kick', t, 0.7); return left <= 4 || c !== '.'; }
  high(t, len, notes, root, v) { const q = notes.find((o) => o.at === this.at); if (!q || q.n === null) return; let n = root + 36 + q.n; while (n > 82) n -= 12; this.sing(t, n, len * q.len * 0.9, v); }
  /** The odd one. It starts with the hats shut, opens up in the middle, and from halfway down the mine the feet never stop in its last bars. */
  riff(t, len, H, root, size, bars) {
    const { at, bar } = this, sn = H.riff.snare[bar % H.riff.snare.length][at], last = bar === bars - 1 && this.fill(t, len, size - at, size), part = bar >> 2, hit = this.chugs(t, len, H.riff.low[bar].notes, root, part ? 1 : 0.94);
    if (!last && sn && sn !== '.') this.hit(sn === 's' ? 'snare' : 'soft', t, sn === 's' ? 0.85 : 0.4); if (!hit && H.depth > 0.5 && part && bar % 4 === 3) this.hit('kick', t, 0.42); if (at % 2 === 0 && !last) this.hit(at % 4 ? (part > 1 ? 'open' : 'hat') : part === 1 ? 'ride' : part > 1 ? 'china' : 'hat', t, at % 4 ? 0.22 : 0.38); if (at === 0 && bar === 4) this.hit('crash', t, 0.3);
  }
  groove(t, len, H, root, size, bars) { const { at, bar } = this, G = H.groove, last = bar === bars - 1 && this.fill(t, len, size - at, size), part = bar >> 2; this.chugs(t, len, G.low[bar].notes, root); if (part) this.high(t, len, G.high[bar % 2].notes, root + (part > 1 && H.depth < 0.5 ? 12 : 0), part > 1 ? 0.5 : 0.6); if (at === 8 && !last) this.hit('snare', t, 0.9); if (at === 14 && bar % 2 && !last) this.hit('soft', t, 0.4); if (at % 4 === 0 && !last) this.hit(part ? 'china' : 'open', t, at ? 0.34 : 0.42); }
  /** The breakdown. Half speed, the crash on every beat, and nothing at all in the gaps. The second time round the bottom falls out again. */
  drop(t, len, H, root, size, bars) { const { at, bar } = this, last = bar === bars - 1 && this.fill(t, len, size - at, size); this.chugs(t, len, H.drop.low[bar].notes, root); if (at === 8 && !last) this.hit('snare', t, 1); if (at % 4 === 0 && !last) this.hit('china', t, 0.4); if (bar === 4 && at === 0) { this.hit('fall', t, 0.6); this.hit('crash', t, 0.36); } if (bar > 3 && at === 0) this.score.ghosts(t, [root + 36, root + 37], len * 15, 0.3); }
  /** The tune of the quiet piece at full height, over its own bass. */
  chorus(t, len, H, root, size, bars) {
    const { at, bar } = this, S = H.song, chord = chordAt(S, bar, at), fresh = at === 0 || (at === 8 && chordAt(S, bar, 0) !== chord), second = bar > 3, last = bar === bars - 1 && this.fill(t, len, size - at, size);
    if (fresh) { const n = chord[0] % 12, under = root + (n > 7 ? n - 12 : n), whole = at === 0 && chordAt(S, bar, 8) === chord; this.both(t, under < 24 ? under + 12 : under, len * (whole ? 15.8 : 7.9), 0.8, 'power'); this.score.ghosts(t, chord.map((c) => root + 24 + (c % 12)), len * (whole ? 16 : 8), 0.2); }
    const a = sounding(S.a, bar, at), b = sounding(S.b, bar, at); if (a.at === at && a.n !== null) this.sing(t, root + 24 + a.n + (Math.max(...S.a.flat().map((q) => q.n ?? 0)) < 13 ? 12 : 0), len * a.len * 0.97, 0.9); if (second && b.at === at && b.n !== null) this.score.hold('voice', t, root + 24 + b.n, len * b.len, 0.5, this.front, 3000, 0.05);
    if ([0, 3, 6, 10, 11].includes(at) || (second && at % 2 === 0 && bar % 4 === 3)) this.hit('kick', t, at ? 0.62 : 0.8); if (at === 8 && !last) this.hit('snare', t, 0.9); if (at % 4 === 0 && !last) this.hit(second ? 'crash' : 'ride', t, second ? 0.26 : 0.5);
  }
}
