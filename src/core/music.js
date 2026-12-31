// The score and the background of each place, written as it plays. Town has plucked strings. The mine has separate
// layers (drone, bells, bass, drums, brass) that come and go with how much trouble you are in.
// Now and then a harpsichord or an organ plays the small piece that goes with the place (src/data/songs.js), with ghosts behind it.
import { clamp, glide } from './util.js';
import { chordAt, songFor, sounding } from '../data/songs.js';
import { tuning } from '../data/riffs.js';
import { Heavy, thin } from './heavy.js';

const hz = (n) => 440 * 2 ** ((n - 69) / 12), pick = (a) => a[Math.floor(Math.random() * a.length)], rnd = (a, b) => a + Math.random() * (b - a), odds = (p) => Math.random() < p;
const DORIAN = [0, 2, 3, 5, 7, 9, 10], AEOLIAN = [0, 2, 3, 5, 7, 8, 10], LYDIAN = [0, 2, 4, 6, 7, 9, 11], MIXO = [0, 2, 4, 5, 7, 9, 10], PHRYGIAN = [0, 1, 3, 5, 7, 8, 10], LOCRIAN = [0, 1, 3, 5, 6, 8, 10], HARSH = [0, 1, 4, 5, 7, 8, 10];
/** Deeper floors are lower and sourer. `move` is where the bass goes, four bars at a time. */
const FLOORS = {
  1: { root: 38, scale: AEOLIAN, move: [0, 0, -4, -2], bpm: 84 },
  2: { root: 36, scale: PHRYGIAN, move: [0, 1, 0, -2], bpm: 88 },
  3: { root: 35, scale: LOCRIAN, move: [0, 0, 1, 6], bpm: 82 },
  4: { root: 33, scale: HARSH, move: [0, 1, 0, 1], bpm: 92 },
  5: { root: 40, scale: DORIAN, move: [0, 0, -2, 3], bpm: 80 }, // the waterworks: slower and more open, until they are not
  6: { root: 37, scale: AEOLIAN, move: [0, -4, 0, -2], bpm: 92 },
  7: { root: 34, scale: LOCRIAN, move: [0, 0, 6, 1], bpm: 76 },
  8: { root: 32, scale: HARSH, move: [0, 1, 0, 6], bpm: 95 },
  9: { root: 36, scale: DORIAN, move: [0, 0, 5, 3], bpm: 92 }, // Head Office, under the lift music
  10: { root: 38, scale: AEOLIAN, move: [0, -2, 0, 3], bpm: 98 },
  11: { root: 33, scale: PHRYGIAN, move: [0, 1, 0, -2], bpm: 86 },
  12: { root: 31, scale: HARSH, move: [0, 1, 0, 5], bpm: 100 },
  13: { root: 38, scale: DORIAN, move: [0, 0, -5, -2], bpm: 76 }, // the Deep Seam: a work song, with the picks landing on the beat
  14: { root: 36, scale: AEOLIAN, move: [0, 3, 0, -2], bpm: 88 },
  15: { root: 33, scale: LOCRIAN, move: [0, 0, 1, -1], bpm: 80 },
  16: { root: 31, scale: HARSH, move: [0, 1, -2, 1], bpm: 104 },
  17: { root: 41, scale: LYDIAN, move: [0, 0, 2, -3], bpm: 72 }, // the Kettle: the only place down here that sounds pleased to see you. A gauge ticks through all of it, faster as the pressure climbs
  18: { root: 38, scale: MIXO, move: [0, -2, 0, 5], bpm: 96 },
  19: { root: 36, scale: LYDIAN, move: [0, 2, 0, -1], bpm: 80 },
  20: { root: 34, scale: HARSH, move: [0, 1, 0, 6], bpm: 106 },
  21: { root: 31, scale: PHRYGIAN, move: [0, 0, 1, -1], bpm: 98 }, // Overtime
};
/** A nursery tune for a place that only wants what is good for you: sixteenths and scale steps, two bars at a time. */
const LULLABY = [[[0, 4], [4, 2], [8, 4], [12, 7]], [[0, 6], [6, 4], [8, 2]], [[0, 1], [4, 2], [8, 4], [12, 2]], [[0, 0]], [], []];
// The music they play in the lift: a chord a bar over the root, a rhythm to play it to, and a few tunes. It carries on After Hours, though nobody is looking after the tape.
const EASY = [[0, 16, 19, 23, 26], [-3, 16, 19, 22, 25], [2, 17, 21, 24, 28], [-5, 17, 21, 23, 28], [0, 16, 19, 23, 26], [5, 16, 21, 24, 28], [2, 17, 21, 24, 26], [-5, 17, 20, 23, 27]];
const COMP = [[0, 3, 6, 10, 13], [0, 4, 7, 10, 14], [2, 5, 8, 12]], TUNES = [[[0, 31], [3, 28], [6, 31], [10, 33]], [[2, 36], [6, 35], [8, 31]], [[4, 28], [6, 31], [8, 33], [12, 31]], [[0, 38], [6, 36], [12, 33]], [], []];
// Town: a chord a bar as steps up from D, and ways to pick it. Rests are nulls.
const CHORDS = [[0, 7, 12, 15, 19], [0, 7, 12, 14, 17], [-4, 3, 8, 12, 15], [-2, 5, 10, 14, 17], [-7, 0, 5, 9, 12], [0, 7, 12, 15, 22], [-4, 3, 8, 15, 17], [-5, 2, 7, 10, 14]];
const PICKING = [[0, null, 2, 3, 1, null, 4, 3], [0, 2, 1, 3, null, 4, 2, null], [0, null, 1, 2, 3, 2, 4, null], [0, 1, 2, null, 4, null, 3, 1], [0, null, null, 2, null, 3, null, null]];
const PHRASES = [[[0, 24], [6, 26], [8, 27], [14, 26]], [[4, 31], [8, 29], [12, 27]], [[0, 22], [2, 24], [10, 19]], [[6, 27], [10, 26], [12, 22], [15, 24]], []];
/** Bass figures over a bar of sixteenths: a scale step, or null to rest. Later ones are busier. */
const BASS = [[0, null, null, null, null, null, 0, null, null, null, 0, null, null, null, null, null], [0, null, 0, null, null, 0, null, 0, null, null, 0, null, 1, null, 0, null], [0, 0, null, 0, 0, null, 0, 0, null, 0, 0, null, 1, 1, 0, null]];

/** Four bars at a time: which strains of the piece are heard. Nothing is the place on its own. */
const PASSES = ['', 'a', 'ab', 'b', '', '', 'c', 'ac', 'ab', ''], TITLE = ['', 'c', 'ac', 'ab', 'bc', 'b', ''], TROUBLE = ['c', 'ac', 'bc', 'ab'];
/** Voices recorded once at three heights and then held for as long as needed: the pitches that ring in the mouth, as [pitch, how narrow, how loud]. */
const MOUTHS = { choir: [[640, 5, 1], [1080, 7, 0.5], [2650, 9, 0.16]], voice: [[430, 5, 1], [780, 6, 0.5], [2500, 9, 0.08]] }, HEIGHTS = [45, 57, 69], HELD = 2.4, SEAM = 0.5;

export class Score {
  /** @param old a score whose sound has stopped for good. Its recordings are as good as new */
  constructor(ctx, B, old) {
    this.old = old; this.ctx = ctx; this.B = B; this.step = 0; this.bar = 0; this.next = 0; this.heat = 0; this.strings = {}; this.s = {}; this.voices = 0;
    const layer = (send) => { const g = B.gain(0, B.music); g.connect(B.gain(send, B.musicSend)); return g; };
    this.L = { drone: layer(0.4), bells: layer(1.6), bass: layer(0.15), drums: layer(0.45), brass: layer(0.9), town: layer(0.55), lift: layer(0.7), keys: layer(0.75), ghost: layer(1.5) };
    this.pipes = ctx.createPeriodicWave(new Float32Array(17), Float32Array.from([0, 1, 0.8, 0.55, 0.6, 0, 0.32, 0, 0.4, 0, 0.12, 0, 0.16, 0, 0, 0, 0.14])); this.tapes = {}; this.slack = []; this.part = '';
    this.wow = B.gain(8, ctx.createGain()); for (const [f, v] of [[0.23, 1], [0.61, 0.5]]) { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(B.gain(v, this.wow)); o.start(); } // the tape everything but the harpsichord is on does not run straight
    if (old) Object.assign(this, { tapes: old.tapes, strings: old.strings, ready: old.ready }); else this.ready = this.record(); this.bed();
  }
  /** name: 'heavy' or 'baroque'. The guitars are only made if somebody wants to hear them. */
  style(name) { this.metal = name === 'heavy'; if (!this.metal) return this.heavy?.hush(); this.heavy ||= new Heavy(this.ctx, this.B, this, this.old?.heavy); this.old = null; this.heavy.record(); }

  /** The air of a place: rumble and wind, both slowly wandering, and the loops of things close by. */
  bed() {
    const { ctx, B } = this, loop = () => { const s = ctx.createBufferSource(); s.buffer = B.noise; s.loop = true; s.start(0, Math.random()); return s; };
    const osc = (type, f, to) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(); return o; };
    const wander = (param, rate, depth) => { const o = ctx.createOscillator(), g = B.gain(depth, param); o.frequency.value = rate; o.connect(g); o.start(); };
    this.rumble = B.gain(0, B.amb); const rf = B.filter('lowpass', 150, 0.8, this.rumble); loop().connect(rf); wander(rf.frequency, 0.07, 60); wander(rf.frequency, 0.19, 25);
    this.hum = B.gain(0, B.amb); const hf = B.filter('lowpass', 380, 1, this.hum); this.humA = osc('sawtooth', 46, hf); this.humB = osc('sawtooth', 46.35, hf);
    this.wind = B.gain(0, B.amb); const wg = B.gain(0.6, this.wind), wf = B.filter('bandpass', 420, 1.1, wg); loop().connect(wf); wander(wf.frequency, 0.05, 190); wander(wf.frequency, 0.13, 90); wander(wg.gain, 0.083, 0.35);
    // Things near you: each is one loop, turned up and moved to wherever the nearest one is
    const near = (make) => { const pan = ctx.createStereoPanner(), g = B.gain(0, pan); make(g); return { g, pan, to: [B.amb, B.gain(0.2, B.echo)], on: false, off: 0 }; }; // not plugged in until there is something to hear: a silent loop is as much work as a loud one
    this.near = {
      portal: near((g) => { const f = B.filter('bandpass', 420, 2, g), a = B.gain(0.5, f); osc('sawtooth', 110, a); osc('sawtooth', 165.6, a); osc('sawtooth', 110.8, a); wander(f.frequency, 0.6, 240); }),
      fire: near((g) => { const a = B.gain(0.6, g), f = B.filter('lowpass', 700, 0.7, a); loop().connect(f); wander(a.gain, 7.3, 0.22); wander(a.gain, 11.9, 0.18); wander(f.frequency, 3.1, 260); }),
      gas: near((g) => { const f = B.filter('highpass', 3400, 0.7, g); loop().connect(f); wander(f.frequency, 0.9, 900); }),
      sac: near((g) => { const a = B.gain(0.25, g), f = B.filter('lowpass', 210, 3, a); loop().connect(f); osc('sine', 52, a); wander(a.gain, 1.15, 0.5); }),
      machine: near((g) => { const f = B.filter('lowpass', 420, 2, g); osc('sawtooth', 58, f); osc('square', 87.4, f); wander(f.frequency, 5.2, 130); }),
      water: near((g) => { const a = B.gain(0.5, g), f = B.filter('bandpass', 520, 0.9, a); loop().connect(f); wander(f.frequency, 0.31, 230); wander(f.frequency, 0.83, 120); wander(a.gain, 0.47, 0.3); }),
      boil: near((g) => { const a = B.gain(0.6, g), f = B.filter('bandpass', 900, 0.8, a), h = B.filter('highpass', 4200, 0.6, B.gain(0.35, a)); loop().connect(f); loop().connect(h); wander(f.frequency, 0.23, 320); wander(a.gain, 1.7, 0.16); }),
      boss: near((g) => { const a = B.gain(0.35, g), f = B.filter('bandpass', 190, 2.2, a); loop().connect(f); osc('sawtooth', 37, f); wander(a.gain, 0.42, 0.6); }),
    };
  }
  /** @param k loudness 0 to 1 @param pan -1 to 1 */
  loop(name, k, pan = 0) {
    const n = this.near[name], t = this.ctx.currentTime, heard = k > 0.004 && !this.lean; if (!heard && !n.on) return;
    if (!n.on) { n.on = true; for (const to of n.to) n.pan.connect(to); } glide(n.g.gain, heard ? k : 0, t, 0.15); if (heard) { n.off = 0; glide(n.pan.pan, pan, t, 0.15, 0.03); } else if (!n.off) n.off = t + 1.2; else if (t > n.off) { n.on = false; n.off = 0; n.pan.disconnect(); }
  }

  /**
   * Call every frame.
   * @param s { title: true behind the title screen, office: 0, 1 in Office Hours or 2 After Hours, place: 'town' | 'mine' | null, slum: true under the Lid, psi: the Kettle's pressure from 0 to 100, or -1, floor, tier, danger 0 to 1, boss 0 (none) or its phase, calm: true while a menu holds the game }
   */
  set(s, dt) {
    const t = this.ctx.currentTime;
    if (s.place !== this.s.place || s.floor !== this.s.floor || s.tier !== this.s.tier || s.title !== this.s.title) { this.part = ''; this.drift = 0; this.stringUp(s); this.step = 0; this.bar = 0; this.next = t + (this.s.place === undefined ? 0.15 : 1.1); this.heat = 0; }
    this.s = s; const want = s.boss ? 1 : s.danger || 0;
    this.heat += (want - this.heat) * (1 - Math.exp(-dt / (want > this.heat ? 0.9 : 5.5)));
    const h = this.heat, mine = s.place === 'mine', deep = mine ? s.floor : 0, up = (a, b) => clamp((h - a) / (b - a), 0, 1), L = this.L, fade = (g, v, k = 0.6) => glide(g.gain, v * (s.calm ? 0.45 : 1), t, k);
    const { metal } = this, tape = s.office === 1 && !s.boss && h < 0.45; if (metal) this.heavy.set(s, h, !tape); // in Office Hours there is only the lift music, until there is trouble
    fade(L.town, s.place === 'town' && !metal ? 1.8 : 0, 0.9); fade(L.drone, mine ? (metal ? (this.heavy.hot ? 0.06 : 0.3) : this.part && this.drift ? 0.1 : 0.42 + h * 0.2) : 0, metal && h > 0.4 ? 0.2 : 1.2); fade(L.bells, mine ? 1.9 * (1 - up(0.25, 0.6)) : 0, 1);
    fade(L.lift, mine && s.office ? (s.office === 2 ? 0.75 : 1) * (1 - up(0.3, 0.75)) * (s.boss ? 0 : 1) : 0, 0.8);
    fade(L.bass, mine && !metal ? up(0.1, 0.4) * 2.3 : 0); fade(L.drums, mine && !metal ? up(0.2, 0.62) : 0); fade(L.brass, mine && !metal ? (s.boss ? 1.9 : up(0.62, 0.95) * 1.5) : 0);
    fade(L.keys, s.place && !metal ? (mine ? 1.45 + up(0.3, 0.8) * 0.35 : s.title ? 1.25 : 2) : 0, 0.4); fade(L.ghost, s.place ? (metal ? 1.1 : mine ? 1.3 - up(0.3, 0.8) * 0.6 : 1.2) : 0, 1); glide(this.wow.gain, mine ? 7 + Math.min(deep, 20) * 0.8 + (s.office === 2 ? 14 : 0) : 6, t, 2);
    if (this.slack.length && !metal) this.harp(this.slack.pop()); // one string a frame
    fade(this.rumble, mine ? 0.42 + Math.min(deep, 5) * 0.05 : s.place ? 0.05 : 0, 1.2); fade(this.wind, s.place === 'town' ? 0.3 : mine ? 0.09 : 0, 1.2); fade(this.hum, mine ? 0.034 : s.place ? 0.014 : 0, 1.2);
    const hum = mine ? hz((FLOORS[deep] || FLOORS[1]).root - 12) * 1.25 : 49; glide(this.humA.frequency, hum, t, 1, 0); glide(this.humB.frequency, hum * 1.008, t, 1, 0);
    if (!s.place) return;
    if (this.next < t - 0.5) this.next = t + 0.05; // the page was away: carry on from now
    while (this.next < t + 0.3) { const len = this.beat(); mine ? this.mine(this.next, len) : this.town(this.next, len); this.next += len; if (++this.step === 16) { this.step = 0; this.bar++; } }
  }
  /** The length of one sixteenth. Tempo only changes at the start of a bar. */
  beat() {
    const { s } = this; if (this.step === 0 || !this.len) { const f = FLOORS[s.floor] || FLOORS[1]; this.len = 15 / (s.place === 'town' ? (s.title ? 76 : 68) : (s.boss ? 118 + s.boss * 7 : f.bpm + this.heat * 26) + ((s.tier || 1) - 1) * 4); }
    return this.len;
  }

  // ---------- town ----------
  town(t, len) {
    const { step, bar, s } = this, chord = CHORDS[(bar + (bar >> 3)) % CHORDS.length], late = () => rnd(0, 0.018), song = songFor(s);
    if (this.metal) { if (step === 0 && bar % 4 === 0 && odds(0.5)) this.halo(t, tuning(s) + 36 + pick([0, 3, 7]), len * 60, 0.03); return; }
    if (step === 0) this.part = s.title ? TITLE[(bar >> 2) % TITLE.length] : bar % 24 > 15 ? (bar % 24 > 19 ? 'ab' : 'a') : ''; // in town, somebody plays the whole thing once in a while
    if (step === 0 && bar % 4 === 0 && (s.title || odds(0.5))) this.halo(t, 38 + 36 + pick([0, 3, 7]), len * 60, s.title ? 0.05 : 0.025);
    if (s.title && step === 0 && bar % 4 === 0) { this.pad(this.L.town, [38, 45, 50], t, len * 65, 0.05, 420); if (!this.part) this.ghosts(t, [38, 45, 53], len * 62, 0.16); }
    if (this.part) { this.piece(t, len, song, 38, false); if (!s.title && step % 2 === 0) this.arp(this.L.town, 50 + chordAt(song, bar, step)[0] % 12, t, len, 0.014); }
    if (this.part || s.title) return;
    if (step % 2 === 0) this.arp(this.L.town, 50 + chord[0], t, len, 0.028); // the signs, buzzing along
    if (step === 0) { this.line = PICKING[(bar >> 1) % 4 === 3 ? 4 : Math.floor(Math.random() * 4)]; this.tune = bar % 8 < 2 ? [] : pick(PHRASES); this.pad(this.L.town, chord.slice(0, 3).map((n) => 50 + n), t, len * 16.5, 0.045, 620); this.pluck(this.L.town, 38 + chord[0], t, 0.34); }
    if (step % 2 === 0) { const i = this.line[step / 2]; if (i !== null && !odds(0.08)) { const n = 50 + chord[i], v = (step === 0 ? 0.3 : 0.2) * rnd(0.75, 1.1), at = t + late(); this.pluck(this.L.town, n, at, v); this.pluck(this.L.town, n + 12, at + 0.012, v * 0.3); } } // two strings to a note, like a twelve-string
    for (const [at, n] of this.tune) if (at === step) { const w = t + late(); this.pluck(this.L.town, 50 + n, w, 0.3); this.pluck(this.L.town, 50 + n + 0.07, w + 0.01, 0.2); }
  }

  /** Up and down a chord on a cheap synthesiser: the sound of the streets under the Lid. */
  arp(to, root, t, len, v) { const i = (this.step >> 1) + (this.bar % 2) * 3, n = [0, 7, 12, 19, 24, 19, 12, 7][i % 8]; this.note(to, hz(root + n), t, len * 1.7, v * (i % 4 ? 0.7 : 1), 'square', 900 + Math.sin(this.bar * 0.7 + this.step * 0.1) * 420, 5, 0.008); }

  // ---------- the mine ----------
  mine(t, len) {
    const { step, bar, s, heat: h, L } = this, { metal } = this, home = FLOORS[s.floor] || FLOORS[1], F = (this.F = metal ? { ...home, root: tuning(s) + 12, move: [0, 0, 0, 0] } : home), alone = !metal || this.heavy.kind === 'rest', move = F.move[(bar >> 2) % 4], song = songFor(s), deg = (d) => F.scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
    if (step === 0) this.part = metal ? '' : h > 0.4 || s.boss ? TROUBLE[(bar >> 2) % 4] : s.office === 1 ? '' : PASSES[(bar >> 2) % PASSES.length]; // it can only change its mind at a bar line, and the ground is the same either way
    const { part } = this, hot = h > 0.4 || s.boss, chord = chordAt(song, bar, step), low = F.root + (part ? sounding(song.bass, bar, step).n : move), root = low < 26 ? low + 12 : low;
    if (s.office && !s.boss && h < 0.75 && !part && (alone || s.office === 1)) this.easy(t, len);
    if (step === 0) {
      if (bar % 4 === 0) { const root = F.root + (part ? 0 : move); this.drift = part ? 0 : move; if (!part && odds(metal ? 0.4 : 0.7)) this.halo(t + len * pick([0, 8, 16]), F.root + 36 + deg(pick([0, 2, 4])), len * 44, 0.05); this.pad(L.drone, [root, root + 7, root + 12, ...(!part && odds(0.5) ? [root + 12 + pick([1, 3, 6])] : [])], t, len * 66, 0.09, 420 + h * 520); this.sub(t, root, len * 60); }
      this.fig = BASS[s.boss ? 2 : h > 0.7 ? 2 : h > 0.4 ? 1 : 0]; this.fill = bar % 4 === 3; this.ring = odds(part ? 0.2 : 0.55) ? [pick([0, 3, 6]), pick([8, 10, 13])] : [];
    }
    if (part) this.piece(t, len, song, F.root, hot);
    if (alone && s.slum && h < 0.5 && step % 2 === 0 && bar % 8 > 1 && !part.includes('c')) this.arp(L.bells, F.root + 24 + (part ? chord[0] % 12 : move), t, len, (part ? 0.022 : 0.05) * (1 - h * 2));
    if (alone && s.floor > 12 && s.floor < 17 && h < 0.5 && step % 8 === 0 && bar % 8 > 1) this.clank(t, 0.1 * (1 - h * 2)); // four hundred picks, a long way off
    if (s.psi >= 0 && alone) { // the gauge, whatever else is going on, and the tune, until there is trouble
      const root = F.root + (part ? 0 : move); if (!metal) this.gauge(t, step, root);
      if (step === 0) this.hush = !part && bar % 8 < 6 ? LULLABY[bar % 8 < 4 ? bar % 4 : bar % 2] : []; if (h < 0.55) for (const [at, d] of this.hush || []) if (at === step) this.vibe(t + rnd(0, 0.015), root + 36 + deg(d) + (s.psi > 60 ? (s.psi - 60) * 0.012 : 0), 0.07 * (1 - h), 1.6, L.bells);
    }
    if (alone && h < 0.6 && s.office !== 1 && this.ring.includes(step)) { const n = F.root + 36 + (part ? pick(chord) % 12 : deg(pick([0, 1, 2, 4, 6, 7]))); odds(0.5) ? this.bell(t, n, 0.11) : this.pluck(L.bells, n - 12, t, 0.3); }
    if (metal) return; // the rest is the guitars' business
    if (h > 0.1) { const d = this.fig[step]; if (d !== null) this.note(L.bass, hz(root + deg(d)), t, len * 1.5, 0.3 * (step % 4 ? 0.8 : 1), 'sawtooth', 200 + h * 1100, 4); }
    if (h > 0.22) {
      const hard = h > 0.72 || s.boss, kick = hard ? [0, 3, 6, 8, 11, 14] : h > 0.45 ? [0, 6, 10] : [0, 8];
      if (kick.includes(step)) this.kick(t, step ? 0.6 : 0.8);
      if (step === 4 || step === 12) h > 0.4 ? this.clank(t, 0.3) : this.tom(t, 41, 0.35);
      if (h > 0.5 && (hard || step % 2 === 0)) this.tick(t, step % 4 === 2 ? 0.09 : 0.05);
      if (this.fill && step > 11) this.tom(t, 50 - (step - 12) * 3, 0.45);
    }
    if ((h > 0.62 || s.boss) && (step === 0 || (step === 10 && bar % 2) || (s.boss > 1 && step === 6))) { const n = F.root + 12 + (chord[0] > 7 ? chord[0] - 12 : chord[0]); for (const q of [n, n + 7, n + (s.boss ? 13 : 12)]) this.note(L.brass, hz(q) * rnd(0.996, 1.004), t, len * (step ? 1.6 : 5), 0.26, 'sawtooth', 1500, 0.8, 0.03); }
  }

  /** The Kettle's pressure, ticking: faster and higher as it climbs. */
  gauge(t, step, root) { const { psi } = this.s, every = psi > 85 ? 1 : psi >= 68 ? 2 : psi >= 35 ? 4 : 8; if (step % every === 0) this.vibe(t, root + 48 + (step % 8 ? 0 : 7) + Math.floor(psi / 25), 0.018 + psi * 0.0003, 0.07, this.L.bells); }
  /** One step of the written piece: the strains in `part`, the ground under them, and the ghosts behind. hot: in a fight, when the organ takes over and the running notes double. */
  piece(t, len, song, root, hot) {
    const { step, bar, part, heat } = this, { L } = this, chord = chordAt(song, bar, step), low = sounding(song.bass, bar, step), top = root + 24, hard = hot && (heat > 0.7 || this.s.boss);
    for (const v of part) {
      const q = sounding(song[v], bar, step); if (q.n === null) continue; const run = v === 'c', who = hot ? (run ? 'keys' : 'organ') : song.who[v], loud = (run ? 0.55 : v === 'b' ? 0.7 : 1) * (step % 8 ? 0.85 : 1);
      if (q.at === step) this.say(who, t + (hot ? 0 : rnd(0, 0.014)), top + q.n, len * q.len, loud, !hot && !run); else if (hard && run && step % 2) this.say(who, t, top + (chord[2] % 12), len, loud * 0.6);
    }
    if (hot) return; if (low.at === step) this.pluck(L.keys, root + low.n + (root + low.n < 34 ? 12 : 0), t, 0.3);
    if (step === 0 || (step === 8 && chordAt(song, bar, 0) !== chord)) { const whole = step === 0 && chordAt(song, bar, 8) === chord; this.ghosts(t, chord.map((n) => root + 12 + (n % 12)), len * (whole ? 16 : 8), part.length > 1 ? 0.1 : 0.14); }
  }
  /** Whoever has a line plays one note of it. fancy: long notes on the harpsichord may get a little turn. */
  say(who, t, n, d, v, fancy) {
    const to = this.L.keys;
    if (who === 'keys') { const turn = fancy && d > 0.9 && odds(0.4); this.key(n, t, v * 0.34); if (turn) { this.key(n - 1, t + 0.075, v * 0.2); this.key(n, t + 0.15, v * 0.3); } }
    else if (who === 'string') this.pluck(to, n - 12, t, v * 0.42);
    else if (who === 'box') this.vibe(t, n + 12, v * 0.14, 1.5, to);
    else if (who === 'glass') this.glass(t, n, v * 0.12, Math.max(1.6, d * 1.3));
    else if (who === 'voice') this.hold('voice', t, n - 12, d, v * 0.33, this.L.ghost, 2400, 0.07);
    else this.pipe(t, n, d, v * (who === 'organ' ? 0.085 : 0.11), who === 'organ' ? this.pipes : null);
  }

  /** Lift music. After Hours the tape runs slow, wanders off the note, and sometimes plays the wrong one. */
  easy(t, len) {
    const { step, bar, s, L } = this, off = s.office === 2, { F } = this, chord = EASY[bar % 8], bend = off ? -0.55 + Math.sin(t * 0.7) * 0.35 : 0, slip = () => (off && odds(0.16) ? pick([-1, 1]) : 0);
    if (step === 0) { this.comp = pick(COMP); this.air = bar % 2 ? this.air : pick(TUNES); }
    if (step % 8 === 0) this.note(L.lift, hz(F.root + 12 + chord[0] + (step ? 7 : 0) + bend), t, len * 5, 0.2, 'triangle', 700, 0.7, 0.02);
    if (this.comp.includes(step)) for (const n of chord.slice(1)) this.vibe(t + rnd(0, 0.012), F.root + 12 + n + bend + slip(), step ? 0.045 : 0.06, 0.9);
    for (const [at, n] of this.air || []) if (at === step) this.vibe(t, F.root + 24 + n - 12 + bend + slip(), 0.1, 1.5);
    if (!off && step % 2 === 0) this.brush(t, step % 8 === 4 ? 0.05 : 0.022);
  }

  // ---------- instruments ----------
  /** A harpsichord: two strings to a key, the second an octave up. */
  key(n, t, v) { for (const [m, k] of [[n, 1], [n + 12, 0.3]]) { const s = this.ctx.createBufferSource(), { buf, f } = this.harp(m); s.buffer = buf; s.playbackRate.value = hz(m) / f; s.connect(this.plug(v * k, this.L.keys, t + (buf.duration * f) / hz(m))); s.start(t); } }
  harp(n) { return (this.strings[`k${n}`] ||= this.string(hz(n), true)); }
  /** Making a string takes a moment, so the harpsichord is strung while the place is still quiet. */
  stringUp(s) { this.slack = []; if (!s.place) return; const song = songFor(s), root = s.place === 'town' ? 38 : (FLOORS[s.floor] || FLOORS[1]).root, all = new Set(); for (const v of ['a', 'c']) if (song.who[v] === 'keys' || v === 'c') for (const q of song[v].flat()) if (q.n !== null) all.add(root + 24 + q.n).add(root + 36 + q.n); this.slack = [...all].filter((n) => !this.strings[`k${n}`]); }
  /** An organ pipe, or a flute if no wave is given. The wind behind it shakes a little. */
  pipe(t, n, d, v, wave) { const o = this.ctx.createOscillator(), end = t + d, g = this.plug(0, this.L.keys, end + 0.6), p = g.gain; if (wave) o.setPeriodicWave(wave); else o.type = 'triangle'; o.frequency.value = hz(n); this.wow.connect(o.detune); o.connect(g); const a = wave ? 0.02 : 0.09; p.setValueAtTime(0, t); p.linearRampToValueAtTime(v, t + a); p.setValueAtTime(v, Math.max(t + a, end - 0.05)); p.setTargetAtTime(0, Math.max(t + a, end - 0.05), wave ? 0.05 : 0.12); this.play(o, t, end + 0.6); }
  /** A wet finger on the rim of a glass. */
  glass(t, n, v, d) { const g = this.plug(0, this.L.keys, t + d + 0.05), p = g.gain; p.setValueAtTime(0.0001, t); p.exponentialRampToValueAtTime(v, t + 0.05); p.exponentialRampToValueAtTime(0.0001, t + d); for (const [m, k] of [[0, 1], [0.08, 0.7], [12.03, 0.22], [27.9, 0.05]]) { const o = this.ctx.createOscillator(); o.frequency.value = hz(n + m); this.wow.connect(o.detune); o.connect(this.B.gain(k, g)); this.play(o, t, t + d + 0.05); } }
  /** One high note, not quite in tune with itself, that slides a half step away and comes back. */
  halo(t, n, d, v) { const g = this.plug(0, this.L.ghost, t + d + 0.1), p = g.gain, off = pick([-1, 1, -1]); p.setValueAtTime(0, t); p.linearRampToValueAtTime(v, t + d * 0.35); p.setValueAtTime(v, t + d * 0.6); p.linearRampToValueAtTime(0, t + d); for (const [m, k] of [[0, 1], [0.13, 0.8], [-11.94, 0.5]]) { const o = this.ctx.createOscillator(), f = o.frequency; f.setValueAtTime(hz(n + m), t); f.setTargetAtTime(hz(n + m + off), t + d * 0.42, 0.5); f.setTargetAtTime(hz(n + m), t + d * 0.66, 0.7); this.wow.connect(o.detune); o.connect(this.B.gain(k, g)); this.play(o, t, t + d + 0.1); } }
  /** A choir a long way off that breathes in and out of a chord. */
  ghosts(t, notes, d, v) { for (const n of notes) this.hold('choir', t, n, d, v, this.L.ghost, 1100, Math.min(1.1, d * 0.4)); }
  /** One held voice from the recordings, a seconds to come up. */
  hold(name, t, n, d, v, to, cut, a) {
    const at = HEIGHTS.reduce((p, q) => (Math.abs(q - n) < Math.abs(p - n) ? q : p)), b = this.tapes[name + at]; if (!b) return; const s = this.ctx.createBufferSource(), g = this.plug(0, to, t + d + 1.8), p = g.gain, down = t + Math.max(a, d - 0.15); s.buffer = b; s.loop = true; s.loopEnd = HELD; s.playbackRate.value = 2 ** ((n - at) / 12); if (s.detune) this.wow.connect(s.detune); s.connect(this.B.filter('lowpass', cut, 0.6, g));
    p.setValueAtTime(0, t); p.linearRampToValueAtTime(v, t + a); p.setValueAtTime(v, down); p.setTargetAtTime(0, down, Math.min(0.5, d * 0.2)); this.play(s, t, t + d + 1.8, Math.random() * 1.5);
  }
  /** Makes the recordings, one after the other. Whatever is not ready yet is simply not played. */
  async record() {
    const rate = this.ctx.sampleRate, Off = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext, many = 6; if (!Off) return;
    try {
      for (const k in MOUTHS) for (const n of HEIGHTS) {
        const x = new Off(1, Math.ceil((HELD + SEAM) * rate), rate), gain = (v, to) => { const g = x.createGain(); g.gain.value = v; g.connect(to); return g; }, throat = x.createGain(); for (const [f, q, v] of MOUTHS[k]) { const b = x.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; throat.connect(b); b.connect(gain(v, x.destination)); }
        for (let i = 0; i < many; i++) { const o = x.createOscillator(), v = x.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(n + (i / (many - 1) - 0.5) * 0.36); v.frequency.value = 4.6 + i * 0.27; v.connect(gain(14, o.detune)); o.connect(gain(0.3, throat)); o.start(); v.start(); }
        const buf = await x.startRendering(), d = buf.getChannelData(0), seam = Math.floor(SEAM * rate), end = Math.floor(HELD * rate); let top = 0; for (let i = 0; i < seam && end + i < d.length; i++) { const q = i / seam; d[i] = d[i] * Math.sqrt(q) + d[end + i] * Math.sqrt(1 - q); } // the end runs into the beginning, so it can go round for as long as it likes
        for (let i = 0; i < d.length; i++) top = Math.max(top, Math.abs(d[i])); for (let i = 0; i < d.length; i++) d[i] *= 0.6 / (top || 1); this.tapes[k + n] = thin(this.ctx, buf);
      }
    } catch (e) { console.warn('Some of the music cannot be played here:', e); }
  }
  /** A soft struck bar with a slow shake to it. */
  vibe(t, n, v, d, to = this.L.lift) { const { ctx, B } = this, f = hz(n), g = this.plug(0, to, t + d + 0.05), a = ctx.createOscillator(), b = ctx.createOscillator(), bg = B.gain(0.16, g); a.frequency.value = f; b.frequency.value = f * 3.98; a.connect(g); b.connect(bg); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(v * 0.45, t + d * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + d); this.play(a, t, t + d + 0.05); this.play(b, t, t + d * 0.5); }
  brush(t, v) { const s = this.ctx.createBufferSource(), g = this.plug(0, this.L.lift, t + 0.12), c = this.B.filter('highpass', 6200, 0.6, g); s.buffer = this.B.noise; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09); s.connect(c); this.play(s, t, t + 0.12, Math.random()); }
  play(n, t, end, off) { n.start(t, off); n.stop(end); }
  /** Where a note goes into its layer, until it is over. */
  plug(v, to, end) { const g = this.B.gain(v, to); this.B.until(end + 0.05, g); return g; }
  note(to, f, t, d, v, type, cut, q = 1, a = 0.006) {
    const o = this.ctx.createOscillator(), g = this.plug(0, to, t + a + d + 0.05), c = this.B.filter('lowpass', cut, q, g), p = g.gain; o.type = type; o.frequency.value = f; o.connect(c);
    c.frequency.setValueAtTime(cut, t); c.frequency.exponentialRampToValueAtTime(Math.max(90, cut * 0.35), t + a + d); p.setValueAtTime(0.0001, t); p.exponentialRampToValueAtTime(v, t + a); p.exponentialRampToValueAtTime(0.0001, t + a + d); this.play(o, t, t + a + d + 0.05);
  }
  pad(to, notes, t, d, v, cut) {
    const rise = Math.min(2.4, d * 0.3), g = this.plug(0, to, t + d + rise), c = this.B.filter('lowpass', cut, 0.7, g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + rise); g.gain.setValueAtTime(v, t + d - rise * 0.4); g.gain.linearRampToValueAtTime(0, t + d + rise * 0.6);
    c.frequency.setValueAtTime(cut * 0.6, t); c.frequency.linearRampToValueAtTime(cut * 1.5, t + d * 0.5); c.frequency.linearRampToValueAtTime(cut * 0.6, t + d);
    for (const n of notes) for (const w of [-0.06, 0.07]) { const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(n + w); o.connect(c); this.play(o, t, t + d + rise); }
  }
  sub(t, n, d) { const o = this.ctx.createOscillator(), g = this.plug(0, this.L.drone, t + d + 0.1); o.frequency.value = hz(n); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3, t + 2); g.gain.linearRampToValueAtTime(0, t + d); o.connect(g); this.play(o, t, t + d + 0.1); }
  bell(t, n, v) { const { ctx, B } = this, f = hz(n), o = ctx.createOscillator(), m = ctx.createOscillator(), mg = B.gain(0, o.frequency), g = this.plug(0, this.L.bells, t + 2.9); o.frequency.value = f; m.frequency.value = f * 2.76; mg.gain.setValueAtTime(f * 1.4, t); mg.gain.exponentialRampToValueAtTime(1, t + 1.4); m.connect(mg); o.connect(g); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8); this.play(o, t, t + 2.9); this.play(m, t, t + 2.9); }
  hit(t, f0, f1, d, v) { const o = this.ctx.createOscillator(), g = this.plug(0, this.L.drums, t + d + 0.03); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d * 0.6); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); this.play(o, t, t + d + 0.03); }
  hiss(t, f, q, d, v, type) { const s = this.ctx.createBufferSource(), g = this.plug(0, this.L.drums, t + d + 0.03), c = this.B.filter(type, f, q, g); s.buffer = this.B.noise; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(c); this.play(s, t, t + d + 0.03, Math.random()); }
  kick(t, v) { this.hit(t, 140, 40, 0.3, v); this.hiss(t, 1800, 0.7, 0.02, v * 0.3, 'lowpass'); }
  tom(t, n, v) { this.hit(t, hz(n) * 1.7, hz(n), 0.34, v); this.hiss(t, 700, 1, 0.05, v * 0.3, 'bandpass'); }
  tick(t, v) { this.hiss(t, 7600, 0.8, 0.035, v, 'highpass'); }
  clank(t, v) { this.hiss(t, 1900, 1.4, 0.13, v * 1.5, 'bandpass'); this.hit(t, 420, 190, 0.09, v * 0.7); this.hit(t, 1130, 1090, 0.12, v * 0.16); this.hit(t, 1690, 1650, 0.1, v * 0.12); }
  /** A plucked string: a burst of noise going round a loop as long as the note, losing its edge each time. Kept once made. */
  pluck(to, n, t, v) {
    const key = Math.round(n), s = this.ctx.createBufferSource(), { buf, f } = (this.strings[key] ||= this.string(hz(key))), g = this.plug(v * 1.5, to, t + (buf.duration * f) / hz(n)); s.buffer = buf; s.playbackRate.value = hz(n) / f; s.connect(g); s.start(t);
  }
  /** bright: plucked with a quill, near the end of the string. */
  string(f, bright) {
    const rate = this.ctx.sampleRate, w = bright ? 0.22 : 0.5, n = Math.max(2, Math.floor(rate / f - w)), len = Math.floor(rate * (bright ? 1.9 : 2.6)), buf = this.ctx.createBuffer(1, len, rate), d = buf.getChannelData(0), keep = 0.001 ** (1 / (f * clamp(5.2 - f / 260, 1.6, 4.6)));
    let lp = 0, top = 0; for (let i = 0; i < n; i++) { lp += (Math.random() * 2 - 1 - lp) * (bright ? 0.7 : 0.45); d[i] = lp; } if (bright) { const at = Math.max(1, Math.floor(n * 0.13)), was = d.slice(0, n); for (let i = 0; i < n; i++) d[i] = was[i] - 0.8 * was[(i + n - at) % n]; } let mean = 0; for (let i = 0; i < n; i++) mean += d[i] / n; for (let i = 0; i < n; i++) d[i] -= mean;
    for (let i = n; i < len; i++) d[i] = keep * ((1 - w) * d[i - n] + w * (i > n ? d[i - n - 1] : d[0])); // w: how much edge it loses each time round
    for (let i = 0; i < len; i++) top = Math.max(top, Math.abs(d[i])); const end = rate * 0.4; for (let i = 0; i < len; i++) d[i] = (d[i] / top) * 0.5 * Math.min(1, i / 60) * Math.min(1, (len - i) / end);
    return { buf: thin(this.ctx, buf), f: rate / (n + w) };
  }
}
