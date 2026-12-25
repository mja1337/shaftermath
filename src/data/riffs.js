// The heavy soundtrack, as riffs: clean guitars in odd bars while it is quiet, and low, tightly cut ones in a fight. All of it is our own.
// Each piece shares its name and its tune with the one in songs.js: the tune there is what the lead plays in the chorus here.
import { SONGS } from './songs.js';

/** What the clean guitar lays its hand on, as steps up from the key note, lowest string first. */
export const SHAPES = { i9: [0, 7, 12, 14, 15], I7: [0, 7, 11, 14, 16], II9: [2, 9, 14, 16, 18], III9: [3, 10, 15, 17, 19], iv9: [5, 12, 15, 19, 20], IV9: [-7, 0, 7, 9, 12], v7: [-5, 2, 5, 10, 14], VI7: [-4, 3, 7, 12, 14], VII2: [-2, 5, 10, 12, 17] };
/**
 * One letter is a sixteenth, so the length of a bar is the time it is in: 14 letters are 7/8, 16 are 4/4, 23 are 23/16.
 * low: 0 to 9 and a to w are steps up from the lowest string, cut short. '-' lets it ring on, '^' rings on and bends up, x is a dead string, '.' is silence. The kick drum plays along.
 * snare: s is a hit, g a soft one. pick: which string of the shape. sing: step up from the key note : length.
 * clean: while nothing is wrong. riff: the odd one. groove: short and stuttering, over a straight four. drop: the breakdown, always in 4/4 at half speed.
 */
export const HEAVY = {
  main: {
    key: 30, bpm: 112, clean: { shapes: 'i9 VII2 VI7 v7', pick: '0..3..1..4.2.3.. | 0..3..1.4.2.3.', sing: '7:16 | 5:8 10:6 | 3:10 2:6 | 2:8 -2:6' }, // 15/8, as 8 and 7
    riff: { low: '0-.0.x0-3-.0.0x.5-.3-.0.1. | 0-.0.x0-3-.0.0x.a-.8-.7.5.', snare: '........s.......s.....s...' }, // 13/8
    groove: { low: '0-0..00.0-0..00. | 0-0..00.8-7-5-3-', high: '................ | ........f-e-c-a-' }, drop: '0-..00..0-..0.0. | 0-..00..0-^-1---',
  },
  1: { // a bounce with a missing half beat
    key: 30, bpm: 118, clean: { shapes: 'i9 VI7 III9 VII2', pick: '0..3..1.4.2.3. | 0..3..1.4.3.2.', sing: '7:8 3:6 | 2:8 3:6 | 5:8 7:6 | 10:8 5:6' }, // 7/8
    riff: { low: '0-.0x0.3-.0x5- | 0-.0x0.3-.6-5- | 0-.0x0.3-.0x5- | 0-.0x0..a-8-7-5-', snare: '....s.....s... | ....s.....s... | ....s.....s... | ....s.......s.gs' }, // three of 7/8 and one of 4/4
    groove: { low: '000.000.0.000.1. | 000.000.f-e-c-1.', high: '........7.6.3.1. | ................' }, drop: '0-..0.00..0-1-.. | 0-..0.00..3-^-1-',
  },
  2: { // slow, with bends that sink
    key: 32, bpm: 104, clean: { shapes: 'i9 IV9 VII2 III9', pick: '0...2.4.3...1.4.2.3.', sing: '7:12 3:8 | 9:12 7:8 | 5:12 0:8 | 7:20' }, // 5/4
    riff: { low: '0--.0.0-^-..3-.0.1-. | 0--.0.0-^-..6-.5.3-.', snare: '........s.......s...' }, // 5/4
    groove: { low: '0-0.00.x0-0.00.. | 3-0.00.x6-5-3-1-', high: 'c---a---9---7--- | ................' }, drop: '0---..0-1---..0. | 0---..0-^---....',
  },
  3: { // everything on time and nothing where you expect it
    key: 29, bpm: 126, clean: { shapes: 'i9 iv9 VII2 VI7', pick: '0.3.1.4.2.3.0.4.2.3.1.', sing: '15:12 14:10 | 12:12 15:10 | 10:12 12:10 | 14:22' }, // 11/8
    riff: { low: '0.00.00.3.00.00.6.5.1. | 0.00.00.3.00.00.c-b-a-', snare: '....s.......s.....s...' }, // 11/8
    groove: { low: '0.0.00.0.0.00.0. | 0.0.00.0.d.cc.b.', high: 'c.f.c.j.c.f.c.i. | ................' }, drop: '00..0..0..00..1- | 00..0..0..6-5-1-',
  },
  4: { // a hammer, a pause, a hammer
    key: 28, bpm: 110, clean: { shapes: 'i9 v7 VI7 iv9', pick: '0.....2...1...2...', sing: '0:10 3:8 | 5:10 2:8 | 3:10 0:8 | 7:10 5:8' }, // 9/8
    riff: { low: '0-.0-.0.x0.3-.5-3. | 0-.0-.0.x0.3-.1--.', snare: '......s.....s.....' }, // 9/8
    groove: { low: '0-00x0-00x0-00x. | 3-33x3-33x1-1-1.', high: '................ | c--.a--.7--.5-3-' }, drop: '0-.0-.0-..0.00.. | 0-.0-.0-..3-1-0-',
  },
  5: { // cheerful, for something with a sixteenth missing
    key: 31, bpm: 132, clean: { shapes: 'I7 II9 iv9 I7', pick: '0.2.4.0.3.4.1.2', sing: '7:9 11:6 | 9:9 6:6 | 8:9 5:6 | 4:15' }, // 15/16
    riff: { low: '0.0x0.4.0x0.6.7 | 0.0x0.4.0x0.d-c', snare: '....s.......s..' }, // 15/16
    groove: { low: '0.00.0.00.0.00.. | 4.44.4.44.6.7.d.', high: 'c.g.j.g.c.g.i.g. | ................' }, drop: '0..0..0.00..0.1. | 0..0..0.00..4-6-',
  },
  boss: {
    key: 28, bpm: 124, clean: null, riff: { low: '0.0.00x0-1-.0.00x0-6-.. | 0.0.00x0-1-.0.00x0-d-c-', snare: '........s.......s....ss' }, // 23/16
    groove: { low: '000x000x000x0.1. | 000x000x6-5-1-0.', high: 'd-c-d-c-d-c-f-d- | ................' }, drop: '0-.00.0-....0.1- | 0-.00.0-....d-c-',
  },
};
const split = (text) => text.split('|').map((b) => b.trim());
/** One bar of letters as notes: { at, n (null for a dead string), len, bend: when it starts to bend, in steps, or 0 }. */
const strum = (bar) => { const out = []; [...bar].forEach((c, at) => { const q = out.at(-1); if (c === '-') q.len++; else if (c === '^') { q.bend = at - q.at; q.len++; } else if (c !== '.') out.push({ at, n: c === 'x' ? null : parseInt(c, 36), len: 1, bend: 0 }); }); return { size: bar.length, notes: out }; };
const line = (text) => split(text).map((b) => { let at = 0; return b.split(/\s+/).map((w) => { const [n, len] = w.split(':').map(Number), o = { at, n, len }; at += len; return o; }); });
for (const [k, h] of Object.entries(HEAVY)) {
  h.name = SONGS[k].name; h.song = SONGS[k]; h.riff = { low: split(h.riff.low).map(strum), snare: split(h.riff.snare) }; h.groove = { low: split(h.groove.low).map(strum), high: split(h.groove.high).map(strum) }; h.drop = { low: split(h.drop).map(strum) };
  if (h.clean) h.clean = { shapes: h.clean.shapes.split(' ').map((s) => SHAPES[s]), pick: split(h.clean.pick).map(strum), sing: line(h.clean.sing) };
}
/** Which piece goes with a place. s is what the score is told, see Score.set. */
export const heavyFor = (s) => HEAVY[s.place === 'town' || (s.floor > 20 && !s.boss) ? 'main' : s.boss ? 'boss' : Math.ceil((s.floor || 1) / 4)] || HEAVY[1];
/** The lowest string on a floor. Neighbouring floors are tuned a little apart. */
export const tuning = (s) => heavyFor(s).key + (s.place === 'mine' && !s.boss ? [0, 1, 0, -1][((s.floor || 1) - 1) % 4] : 0);
