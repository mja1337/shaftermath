// The heavy soundtrack, as riffs: clean guitars in odd bars while it is quiet, and low, tightly cut ones in a fight. Every floor has a piece of its own, tuned lower and played harder the deeper it is. All of it is our own.
// The floors of a zone share the tune in songs.js: that is what the lead plays in the chorus here.
import { SONGS } from './songs.js';

/** What the clean guitar lays its hand on, as steps up from the key note, lowest string first. The last four are for further down. */
export const SHAPES = { i9: [0, 7, 12, 14, 15], I7: [0, 7, 11, 14, 16], II9: [2, 9, 14, 16, 18], III9: [3, 10, 15, 17, 19], iv9: [5, 12, 15, 19, 20], IV9: [-7, 0, 7, 9, 12], v7: [-5, 2, 5, 10, 14], VI7: [-4, 3, 7, 12, 14], VII2: [-2, 5, 10, 12, 17],
  N7: [1, 8, 12, 13, 17], mM: [0, 7, 11, 15, 19], o7: [0, 6, 9, 12, 15], s4: [0, 7, 12, 15, 18] };
/**
 * One letter is a sixteenth, so the length of a bar is the time it is in: 14 letters are 7/8, 16 are 4/4, 23 are 23/16. Spaces are only there to help you count.
 * 0 to 9 and a to w are steps up from the lowest string, cut short. '-' lets it ring on, '^' rings on and bends up, x is a dead string, '.' is silence. The kick drum plays along.
 * clean: while nothing is wrong. pick: which string of the shape. a and b: two rounds of four shapes.
 * riff: the odd one, two bars and their answer. snare: s is a hit, g a soft one. groove: short and stuttering, over a straight four. high: the lead above it. drop: the breakdown, always in 4/4 at half speed.
 */
export const HEAVY = {
  main: { key: 30, bpm: 112, zone: 'main', clean: { pick: '0..3..1. .4.2.3.. | 0..3..1. 4.2.3.', a: 'i9 VII2 VI7 v7', b: 'III9 VII2 iv9 v7' },
    riff: ['0-.0.x0- 3-.0.0x. 5-.3-.0.1. | 0-.0.x0- 3-.0.0x. a-.8-.7.5.', '5-.5.x5- 3-.3.3x. 1-.0-.0.0. | 3-.3.x3- 5-.3.3x. 8-.7-.5.3.'], snare: '........ s....... s.....s...',
    groove: ['0-0. .00. 0-0. .00. | 0-0. .00. 8-7- 5-3-', '5-5. .55. 3-3. .33. | 1-1. .11. 0.0. 0000'], high: 'f--- e--- c--- a--- | 7-a- c--- a--- 7---', drop: ['0-.. 00.. 0-.. 0.0. | 0-.. 00.. 0-^- 1---', '0--- .... 0-0- .... | 0-.. 00.. 6--- 5---'] },
  // The Undercity: a bounce with something missing
  1: { key: 33, bpm: 118, clean: { pick: '0..3..1.4.2.3. | 0..3..1.4.3.2.', a: 'i9 VI7 III9 VII2', b: 'iv9 VI7 i9 v7' }, riff: ['0-.0 x0.3 -.0x5- | 0-.0 x0.3 -.6-5-', '5-.5 x5.3 -.3x2- | 3-.3 x3.2 -.0.0.'], snare: '....s.....s...',
    groove: ['000. 000. 0.00 0.1. | 000. 000. f-e- c-1.', '333. 333. 3.33 3.5. | 111. 111. 7-5- 3-1.'], high: 'c--- a--- 7--- 5--- | 3--- 5--- 7-a- 7---', drop: ['0-.. 0.00 ..0- 1-.. | 0-.. 0.00 ..3- ^-1-', '0--- .... 0-0- .... | 0-.. 00.. 6--- 5---'] },
  2: { key: 33, bpm: 114, clean: { pick: '0...3.1.4.2.3. | 0...3.1.4.3.2.1.', a: 'i9 VII2 VI7 v7', b: 'III9 VII2 iv9 v7' }, riff: ['0-.0.x0- 3-.0.0x. 5-.3-.0.1. | 0-.0.x0- 3-.0.0x. a-.8-.7.5.', '3-.3.x3- 5-.3.3x. 8-.7-.5.3. | 1-.1.x1- 3-.1.1x. 0-.0-.0.0.'], snare: '........ s....... s.....s...',
    groove: ['0-0. .00. 0-0. .00. | 0-0. .00. 8-7- 5-3-', '5-5. .55. 3-3. .33. | 1-1. .11. 0.0. 0000'], high: 'f--- e--- c--- a--- | 7-a- c--- ---- ....', drop: ['0-.. 00.. 0-.. 0.0. | 0-.. 00.. 0-^- 1---', '0-.. .0.. 00.. 3--- | 0-.. .0.. 00.. 1---'] },
  3: { key: 32, bpm: 122, clean: { pick: '0.2.4.1.3.2.4.3 | 0.2.4.1.3.4.2.1', a: 'i9 iv9 VI7 v7', b: 'VI7 III9 iv9 VII2' }, riff: ['0.00.0x0 .3-.1-. | 0.00.0x0 .6-5-3-', '1.11.1x1 .3-.5-. | 0.00.0x0 .0.0.0.'], snare: '....s... ....s..',
    groove: ['0.0x 0.0. 00.0 x00. | 0.0x 0.0. 3-1- 0-..', '0.0x 0.0. 5-3- 1-.. | 0.0x 0.0. 0000 0.1-'], high: '.... c-b- ...a -7-- | .... 8-7- ...3 ----', drop: ['0--. .0-- .... 1-0- | 0--. .0-- .... 3-1-', '0--- ---. 00.. 0... | 0--- ---. 6--- 1---'] },
  4: { key: 32, bpm: 116, clean: { pick: '0.3.1.4.2.3.0.4.2.3.1.', a: 'i9 VI7 iv9 v7', b: 'III9 VI7 iv9 o7' }, riff: ['0.00.0x0 .3-.0.0x .6-5-. | 0.00.0x0 .3-.0.0x .1-0-.', '6-.6.6x6 .5-.3.3x .1---. | 0.00.0x0 .3-.6.5. 3.1.0.'], snare: '....s... ....s... ..s...',
    groove: ['0-00 x0-0 0x0- 1-.. | 0-00 x0-0 0x0- 6-5-', '3-33 x3-3 3x1- 1-.. | 0-00 x0-0 d-c- 6-5-'], high: 'c-.. c-.. f-e- c--- | c-.. c-.. a-8- 6---', drop: ['0-.0 -... 0-.0 -.1- | 0-.0 -... 0-^- --..', '0-.. ..00 0-.. .... | 0-.. ..00 6-^- 5---'] },
  // The Waterworks: slow bends that sink
  5: { key: 31, bpm: 104, clean: { pick: '0...2.4.3...1.4.2.3.', a: 'i9 IV9 VII2 III9', b: 'iv9 VII2 III9 v7' }, riff: ['0--.0.0- ^-..3- .0.1-. | 0--.0.0- ^-..6- .5.3-.', '5--.5.5- ^-..3- .3.1-. | 1--.1.1- ^-..0- .0.0x.'], snare: '........ s..... ..s...',
    groove: ['0-0. 00.x 0-0. 00.. | 3-0. 00.x 6-5- 3-1-', '5-5. 55.x 3-3. 33.. | 1-1. 11.x 0-^- --..'], high: 'c--- a--- 9--- 7--- | 5--- 7--- 9--- ----', drop: ['0--- ..0- 1--- ..0. | 0--- ..0- ^--- ....', '0--- ---- ..00 0-.. | 0--- ---- 6-^- 5---'] },
  6: { key: 31, bpm: 108, clean: { pick: '0..2..4..1.3.4.2..', a: 'i9 VII2 IV9 v7', b: 'VI7 VII2 iv9 i9' }, riff: ['0-^-.0.0x0 3-.1-.0. | 0-^-.0.0x0 8-.7-.5.', '7-^-.5.5x5 3-.3-.1. | 1-^-.0.0x0 0-.0.00.'], snare: '....s..... s.....s.',
    groove: ['0-.0 0-.0 0-.0 x0x. | 0-.0 0-.0 5-3- 1-0-', '3-.3 3-.3 3-.3 x3x. | 1-.1 1-.1 8-7- 5-3-'], high: 'f--- ---- e--- c--- | a--- ---- c--- ----', drop: ['0-^- .... 0.0. 1--- | 0-^- .... 0.0. ....', '0-^- .... 3-^- .... | 1-^- .... 0--- ----'] },
  7: { key: 30, bpm: 112, clean: { pick: '0..1..2..3..4.2.1', a: 'i9 N7 VII2 s4', b: 'iv9 N7 VI7 o7' }, riff: ['0.0.0-1- .0.0x0.6- | 0.0.0-1- .0.0x5-3-', '6.6.6-5- .3.3x3.1- | 0.0.0-^- --..00.0x'], snare: '....s... ....s....',
    groove: ['00.0 .00. 0.0x 1-0- | 00.0 .00. 0.0x 6-^-', '11.1 .11. 1.1x 3-1- | 00.0 .00. 7-6- 3-1-'], high: 'i--- h--- f--- c--- | d--- c--- 9--- 6---', drop: ['0--0 --.. 0--1 --.. | 0--0 --.. 6--- ^---', '0... 0... 0.00 0--- | 0... 0... 0.00 1-^-'] },
  8: { key: 30, bpm: 110, clean: { pick: '0...4.3.1...4.3.2..', a: 'i9 VI7 N7 v7', b: 'iv9 s4 N7 o7' }, riff: ['0-00x0.0 1-.0-.0x3-. | 0-00x0.0 6-.5-.3-1-.', '3-33x3.3 1-.1-.1x0-. | 0-00x0.0 d-.c-.0x0x.'], snare: '....s... ..s.....s..',
    groove: ['0x00 .0x0 0.0x 00.. | 0x00 .0x0 d-c- 1-0-', '0x00 .0x0 3-^- 1-.. | 0x00 .0x0 6-6- 5-5-'], high: 'd-c- .... d-c- .... | d-c- a-9- 6--- ----', drop: ['0--- .00. ..0- --.. | 0--- .00. ..1- ^-..', '0--- ---- .... 0.0. | 6--- ---- 5--- ^---'] },
  // Head Office: everything on time and nothing where you expect it
  9: { key: 30, bpm: 126, clean: { pick: '0.3.1.4.2.3.0.4.2.3.1.', a: 'i9 iv9 VII2 VI7', b: 'III9 II9 VI7 v7' }, riff: ['0.00.0 0.3.00 .00.6.5.1. | 0.00.0 0.3.00 .00.c-b-a-', '3.33.3 3.6.33 .33.5.3.1. | 1.11.1 1.3.11 .00.0.0.0.'], snare: '....s. ....s. ......s...',
    groove: ['0.0. 00.0 .0.0 0.0. | 0.0. 00.0 .d.c c.b.', '3.3. 33.3 .3.3 3.3. | 1.1. 11.1 .6.5 5.3.'], high: 'c.f. c.j. c.f. c.i. | c.f. c.h. c.f. a.9.', drop: ['00.. 0..0 ..00 ..1- | 00.. 0..0 ..6- 5-1-', '00.. .... 00.. ..00 | .... 00.. 1--- ^---'] },
  10: { key: 29, bpm: 130, clean: { pick: '0.1.2.3.4.3.2. | 0.1.2.4.3.4.1.', a: 'i9 s4 VI7 v7', b: 'iv9 N7 VII2 mM' }, riff: ['00.0 0.0x .00.1. | 00.0 0.0x .66.5.', '33.3 3.3x .55.3. | 11.1 1.1x .0000.'], snare: '....s.....s...',
    groove: ['000x 000x 0.00 0x1. | 000x 000x 0.00 6.5.', '0x00 0x00 0x33 3x1. | 0x00 0x00 d.d. c.c.'], high: 'c.c. f.c. i.c. h.c. | c.c. f.c. 9.9. 8.8.', drop: ['0..0 ..0. .00. .... | 0..0 ..0. .66. 5-..', '0-.. ..0- .... 1-.. | 0-.. ..0- .... 6---'] },
  11: { key: 29, bpm: 120, clean: { pick: '0..4..1..3..2..', a: 'mM N7 VI7 o7', b: 'iv9 mM N7 v7' }, riff: ['0.0x0 0.1.0 0x0.3 | 0.0x0 0.1.0 6.5.1', '0.0x0 0.6.0 0x0.5 | 1.1x1 1.3.1 0.0.0'], snare: '....s ..... s....',
    groove: ['0.00 .00. 00.0 0.1. | 0.00 .00. c.b. 1.0.', '6.66 .66. 55.5 5.3. | 1.11 .11. 00.0 0xx.'], high: 'i--- ---- f--- c--- | d--- ---- c--- 6---', drop: ['0--. 0--. 00.. .... | 0--. 0--. 00.. 1-0-', '0--. ..00 ..0- -... | 0--. ..00 ..d- c-..'] },
  12: { key: 29, bpm: 118, clean: { pick: '0..3.4..1.2..', a: 'i9 N7 o7 v7', b: 'VI7 N7 iv9 s4' }, riff: ['0.00x0.0 0x0.1-0. 0.00x0.6-. | 0.00x0.0 0x0.1-0. d-c-.6-5-.', '6.66x6.6 5x5.3-1. 0.00x0.0x. | 1.11x1.1 0x0.0-0. 0000.0000.'], snare: '....s... ....s... ....s.....',
    groove: ['0x0x 00.0 0x0x 00.. | 0x0x 00.0 1-0- 6-..', '0x0x 33.3 0x0x 11.. | 0x0x 00.0 d-d- c-c-'], high: 'd--- c--- d--- c--- | 9--- 6--- ---- ....', drop: ['0-.0 .... 0-.0 .00. | 0-.0 .... 1-^- --..', '0--- .... .... 0000 | 0--- .... 6--- 5---'] },
  // The Deep Seam: a hammer, a pause, a hammer
  13: { key: 28, bpm: 110, clean: { pick: '0.....2...1...2...', a: 'i9 v7 VI7 iv9', b: 'VII2 v7 N7 i9' }, riff: ['0-.0-. 0.x0.3 -.5-3. | 0-.0-. 0.x0.3 -.1--.', '5-.5-. 5.x3.3 -.1-0. | 0-.0-. 0.x0.0 x0x0x.'], snare: '......s.....s.....',
    groove: ['0-00 x0-0 0x0- 00x. | 3-33 x3-3 3x1- 1-1.', '0-00 x0-0 0x5- 3-1. | 0-00 x0-0 0x0- ^---'], high: 'c--. a--. 7--. 5-3- | 3--. 5--. 7--- ----', drop: ['0-.0 -.0- ..0. 00.. | 0-.0 -.0- ..3- 1-0-', '0--- ..0- --.. 0... | 0--- ..0- --.. 1---'] },
  14: { key: 28, bpm: 106, clean: { pick: '0...1...3...2.4.3', a: 'i9 N7 iv9 s4', b: 'VI7 o7 N7 v7' }, riff: ['0-00.0-0 x.0-1-.0 .00x. | 0-00.0-0 x.0-3-.1 .0xx.', '3-33.3-3 x.1-1-.1 .11x. | 0-00.0-0 x.6-^--- ..00.'], snare: '....s... ....s... ..s..',
    groove: ['00x0 0x00 x00x 1-.. | 00x0 0x00 x00x 3-1-', '00x0 0x00 6-6- 5-.. | 00x0 0x00 1-^- ---.'], high: 'f--- ---- e--- ---- | c--- ---- 9--- 8---', drop: ['0--- --.0 0... 1--- | 0--- --.0 0... ....', '0--- --.0 00.. 6--- | 6-^- ..00 00.. 1---'] },
  15: { key: 27, bpm: 112, clean: { pick: '0.....4...3.1.....2.', a: 'i9 N7 o7 N7', b: 's4 VI7 N7 mM' }, riff: ['0.00.00x0. 1-.0-.00x. | 0.00.00x0. 6-.5-.1-0.', '1.11.11x1. 3-.1-.11x. | 0.00.00x0. 0x0x0x0x0.'], snare: '....s..... s.....s...',
    groove: ['0000 .000 x000 .1-. | 0000 .000 x0d- c-1-', '0000 .000 6-5- 1-0- | 0000 .000 x000 0000'], high: 'd-c- d-c- .... .... | d-c- d-c- 9-8- 6-5-', drop: ['0-.. .... 0-0- ..0. | 0-.. .... 1--- ^-..', '0--- ---- --.. 00.. | 6--- ---- ^--- ----'] },
  16: { key: 27, bpm: 108, clean: { pick: '0...2...4...1..', a: 'mM N7 s4 o7', b: 'iv9 N7 o7 mM' }, riff: ['0-0x00.0 x0-1-.00 x0.6-5- | 0-0x00.0 x0-1-.00 x0.0-^-', '6-6x66.6 x5-3-.33 x1.1-0- | 0-0x00.0 d-c-.00x 0000xx.'], snare: '....s... ....s... ..s....',
    groove: ['0x0. 0x0. 00x0 0x1- | 0x0. 0x0. 00x0 6-5-', '1x1. 1x1. 11x1 1x0- | 0x0. 0x0. d-d- d-c-'], high: 'd--- ---- c--- ---- | d--- ---- ---- c---', drop: ['0--- .... 0.0. 0--- | 0--- .... 0.0. 1-^-', '0--- .... .... .... | 0-0- 0-0- 6--- 5---'] },
  // The Kettle: cheerful, with a sixteenth missing, until it is not cheerful at all
  17: { key: 27, bpm: 132, clean: { pick: '0.2.4.0.3.4.1.2', a: 'I7 II9 iv9 I7', b: 'I7 N7 II9 mM' }, riff: ['0.0x0.4. 0x0.6.7 | 0.0x0.4. 0x0.d-c', '3.3x3.4. 6x6.7.6 | 1.1x1.4. 0x0x00.'], snare: '....s... ....s..',
    groove: ['0.00 .0.0 0.00 .6-. | 4.44 .4.4 4.6. 7.d.', '0.00 .0.0 d.d. c.6. | 1.11 .1.1 1.00 0000'], high: 'c.g. j.g. c.g. i.g. | c.g. j.g. h.g. d.c.', drop: ['0..0 ..0. 00.. 0.1. | 0..0 ..0. 00.. 4-6-', '0-.. 0-.. 0000 .... | 0-.. 0-.. d--- c---'] },
  18: { key: 26, bpm: 128, clean: { pick: '0.3.4.2.3.1.4', a: 'I7 mM N7 o7', b: 'II9 iv9 N7 I7' }, riff: ['0.00x0 .0x1-0. | 0.00x0 .0x6-5.', '4.44x4 .4x3-1. | 1.11x1 .0x0000'], snare: '....s. ...s...',
    groove: ['00x0 00x0 00x0 1-6- | 00x0 00x0 d-c- 6-1-', '0000 x000 x000 x1-. | 0000 x000 x6-5 -1-.'], high: 'd.d. c.c. j.j. i.i. | d.d. c.c. 6--- ----', drop: ['0-.. ..00 ..0- .... | 0-.. ..00 ..1- ^---', '0--- 0--- .... ...0 | 0--- 0--- 1--- 1---'] },
  19: { key: 26, bpm: 124, clean: { pick: '0...3.4.1...4.3.2', a: 'mM N7 o7 I7', b: 's4 N7 mM o7' }, riff: ['0000x0.0 00x0.1-6. | 0000x0.0 00x0.d-c.', '1111x1.1 11x1.0-0. | 0000x0.6 .5.4.3.1.'], snare: '....s... ....s....',
    groove: ['0x00 0x00 0x00 1--- | 0x00 0x00 d--- c---', '0x00 0x00 6-6- 6-5- | 0x00 0x00 0000 0000'], high: 'd--- ---- j--- i--- | d--- ---- 7--- 6---', drop: ['0--- ..0. 0... 0.00 | 0--- ..0. 0... 1-^-', '0--- ---- .... 0... | 6--- ---- .... 5...'] },
  20: { key: 25, bpm: 120, clean: { pick: '0....3....1...4....', a: 'mM N7 o7 N7', b: 's4 o7 N7 mM' }, riff: ['0-00x0.0 0x0.1-0- 00x0.6-5 -.00x | 0-00x0.0 0x0.1-0- 00x0.d-c -.xx.', '6-66x6.6 5x5.5-4- 33x3.1-0 -.00x | 0-00x0.0 0000x000 0x0.1-^- --...'], snare: '....s... ....s... ....s... ..s..',
    groove: ['0000 x000 0x00 1-.. | 0000 x000 0x00 d-c-', '0000 x000 6--- 5--- | 1111 x111 0x00 0000'], high: 'd-c- d-c- j-i- d-c- | f-e- d-c- 7-6- 1---', drop: ['0--- .... ..00 0-.. | 0--- .... ..00 1-^-', '0--- ---- ---- .... | 1--- ---- 0--- ----'] },
  boss: { key: 29, bpm: 124, zone: 'boss', clean: null, riff: ['0.0.00x0 -1-.0.00 x0-6-.. | 0.0.00x0 -1-.0.00 x0-d-c-', '6.6.66x6 -5-.3.33 x1-1-.. | 0.0.00x0 0000x000 0x0-1--'], snare: '....s... ....s... ..s....',
    groove: ['000x 000x 000x 0.1. | 000x 000x 6-5- 1-0.', '000x 000x d-c- 6-5- | 111x 111x 0000 0000'], high: 'd-c- d-c- d-c- f-d- | d-c- d-c- j-i- d-c-', drop: ['0-.0 0.0- .... 0.1- | 0-.0 0.0- .... d-c-', '0--- .... 0--- .... | 0-0- .... 6--- ^---'] },
};

const split = (text) => text.split('|').map((b) => b.replace(/\s/g, ''));
/** One bar of letters as notes: { at, n (null for a dead string), len, bend: when it starts to bend, in steps, or 0 }. */
const strum = (bar) => { const out = []; [...bar].forEach((c, at) => { const q = out.at(-1); if (c === '-' && q) q.len++; else if (c === '^' && q) { q.bend = at - q.at; q.len++; } else if (c !== '.' && c !== '-' && c !== '^') out.push({ at, n: c === 'x' ? null : parseInt(c, 36), len: 1, bend: 0 }); }); return { size: bar.length, notes: out }; };
// What a player does with a phrase the next time round: another ending, more notes, or a sudden stop
const ENDS = [['3-1-', '5-3-', 'xx0.', '00x0'], ['6-5-', '1--.', 'x0x0', '3-^-'], ['1-^-', 'd-c-', '6-^-', '0000']], ending = (bar, t) => bar.slice(0, -4) + t, denser = (bar) => { let n = 0; return bar.replace(/0\.(?=[0x])/g, (m) => (n++ < 2 ? '00' : m)); }, stop = (bar) => `${bar.slice(0, -6).replace(/[-^]+$/, '')}`.padEnd(bar.length, '.');
/** Two bars and their answer become a phrase of eight or twelve bars, in which no four are the same. */
function phrase([a, b], ends, long) {
  const [a1, a2] = split(a), [b1, b2] = split(b), all = [a1, a2, a1, ending(a2, ends[0]), b1, b2, denser(a1), ending(a2, ends[1])]; if (long) all.push(b1, ending(b2, ends[2]), a1, a2); all[all.length - 1] = stop(ending(all.at(-1), ends[3])); return all.map(strum);
}
/** A line for the voice: the nearest note of each shape to an arch that climbs for three bars and comes down in the fourth. */
const voice = (shapes, pick, lift) => shapes.map((shape, i) => { const size = pick[i % pick.length].size, first = Math.round(size * 0.6), near = (to) => shape.flatMap((n) => [n - 12, n, n + 12, n + 24]).reduce((p, q) => (Math.abs(q - to) < Math.abs(p - to) ? q : p)), top = [7, 10, 14, 10][i] + lift, one = near(top); let two = near(top + [-3, 4, -4, -5][i]); if (two === one) two = near(one - 4); return [{ at: 0, n: one, len: first }, { at: first, n: two, len: size - first }]; });
for (const [k, h] of Object.entries(HEAVY)) {
  const f = +k || 0, zone = h.zone || Math.ceil(f / 4); h.depth = f ? (f - 1) / 19 : k === 'boss' ? 0.75 : 0.25; const ends = ENDS[h.depth < 0.35 ? 0 : h.depth < 0.7 ? 1 : 2]; h.name = SONGS[zone].name; h.song = SONGS[zone];
  const size = split(h.riff[0])[0].length; h.riff = { low: phrase(h.riff, ends, size < 18), snare: split(h.snare) }; h.groove = { low: phrase(h.groove, ends, true), high: split(h.high).map(strum) }; { const [a1, a2] = split(h.drop[0]), [b1, b2] = split(h.drop[1]); const turn = ends.map((e) => ending(a2, e)).find((e) => e !== a2); h.drop = { low: [a1, a2, b1, b2, a1, turn, b1, b2].map(strum) }; }
  if (h.clean) { const pick = split(h.clean.pick).map(strum), hand = (s) => s.split(' ').map((n) => SHAPES[n]), a = hand(h.clean.a), b = hand(h.clean.b); h.clean = { pick, a, b, sing: voice(a, pick, 0), high: voice(b, pick, 3) }; }
}
/** Which piece goes with a place. s is what the score is told, see Score.set. Below floor 20 the last floors take turns. */
export const heavyFor = (s) => HEAVY[s.place === 'town' ? 'main' : s.boss ? 'boss' : s.floor > 20 ? 20 - ((s.floor - 21) % 4) : s.floor || 1] || HEAVY[1];
/** The lowest string on a floor. A boss is a little lower each time. */
export const tuning = (s) => heavyFor(s).key - (s.boss ? Math.min(4, Math.max(0, Math.ceil((s.floor || 1) / 4) - 1)) : 0);
