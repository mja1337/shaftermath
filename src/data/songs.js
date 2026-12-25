// The written music: a small piece for each zone, one for bosses, and the main theme for the title screen, town and Overtime. All of it is our own.
// Each is a ground, the way it was done around 1700: four bars of bass that go round, and three strains that all fit over it, alone or together. So the score can add a voice or take one away on any bar.
/** Chords as steps up from the key note. Small letters are minor, iio is diminished. */
export const CHORDS = { i: [0, 3, 7], I: [0, 4, 7], bII: [1, 5, 8], II: [2, 6, 9], iio: [2, 5, 8], III: [3, 7, 10], iv: [5, 8, 12], IV: [5, 9, 12], v: [7, 10, 14], V: [7, 11, 14], VI: [8, 12, 15], VII: [10, 14, 17] };
/**
 * A tune is step up from the key note : length, in sixteenths of a bar. '.' is a rest.
 * chords: two to a bar. bass: the ground. a: the tune. b: a slower voice that answers it. c: running notes. who: what plays each when nothing is wrong.
 */
export const SONGS = {
  // The main theme: a lament, with the bass coming down by half steps
  main: {
    name: 'Shaftermath', who: { a: 'keys', b: 'flute', c: 'string' }, chords: 'i V | v IV | VI iv | V V', bass: '0:8 -1:8 | -2:8 -3:8 | -4:8 -7:8 | -5:16',
    a: '7:12 5:2 3:2 | 2:6 3:2 5:4 0:4 | 3:6 5:2 8:6 7:2 | 0:8 -1:8', b: '.:4 12:4 14:4 11:4 | 10:6 12:2 9:4 12:4 | 12:6 14:2 17:4 12:4 | 14:6 12:2 14:8',
    c: '7:2 3:2 0:2 3:2 2:2 -1:2 2:2 7:2 | 10:2 7:2 2:2 7:2 9:2 5:2 0:2 5:2 | 8:2 3:2 0:2 3:2 5:2 0:2 5:2 8:2 | 7:2 2:2 -1:2 2:2 7:2 5:2 2:2 -1:2',
  },
  1: { // the slums: hands in pockets, in no hurry
    name: 'Rent Is Due', who: { a: 'keys', b: 'glass', c: 'string' }, chords: 'i i | iv iv | VI iio | V V', bass: '0:12 -5:4 | -7:12 -7:4 | -4:8 2:8 | -5:12 -1:4',
    a: '.:4 0:2 3:2 7:6 5:2 | 8:6 7:2 5:8 | 3:4 8:4 5:6 3:2 | 2:6 0:2 -1:8', b: '12:8 15:4 14:4 | 12:12 .:4 | 12:4 15:4 14:8 | 11:4 14:4 17:4 14:4',
    c: '0:2 2:2 3:2 5:2 7:2 5:2 3:2 2:2 | 0:2 3:2 5:2 7:2 8:2 7:2 5:2 3:2 | 3:2 5:2 8:2 7:2 5:2 3:2 2:2 0:2 | -1:2 2:2 7:2 5:2 2:2 0:2 -1:2 2:2',
  },
  2: { // the Waterworks: glass, and a chord that never quite closes
    name: 'What the Pumps Say', who: { a: 'glass', b: 'flute', c: 'string' }, chords: 'i i | IV IV | VII III | v v', bass: '0:16 | -3:16 | -2:8 3:8 | -5:16',
    a: '7:12 9:4 | 12:8 9:4 5:4 | 10:6 5:2 7:8 | 2:12 .:4', b: '.:8 15:4 14:4 | 17:12 14:4 | 14:8 15:8 | 14:4 10:4 7:8',
    c: '0:2 3:2 7:2 3:2 12:2 7:2 3:2 7:2 | 9:2 5:2 0:2 5:2 9:2 5:2 0:2 5:2 | 10:2 5:2 2:2 5:2 7:2 3:2 10:2 7:2 | 2:2 7:2 10:2 7:2 2:2 -2:2 -5:2 -2:2',
  },
  3: { // Head Office: everything in order, round the circle of fifths, over an organ that holds each note too long
    name: 'Minutes of the Last Meeting', who: { a: 'keys', b: 'organ', c: 'keys' }, chords: 'i iv | VII III | VI iio | V V', bass: '0:8 5:8 | -2:8 3:8 | -4:8 2:8 | -5:16',
    a: '7:4 3:4 8:6 7:2 | 5:4 2:4 7:6 5:2 | 3:4 0:4 5:6 3:2 | 2:4 7:4 -1:8', b: '15:16 | 14:16 | 12:16 | 11:8 14:8',
    c: '0:2 2:2 3:2 7:2 8:2 7:2 5:2 3:2 | 2:2 0:2 -2:2 2:2 7:2 5:2 3:2 2:2 | 0:2 -2:2 -4:2 0:2 5:2 3:2 2:2 0:2 | -1:2 0:2 2:2 5:2 7:2 5:2 2:2 0:2',
  },
  4: { // the Deep Seam: a work song. One voice asks, and the shift answers
    name: 'Four Hundred Picks', who: { a: 'voice', b: 'voice', c: 'string' }, chords: 'i i | VII VII | iv iv | i v', bass: '0:16 | -2:16 | -7:16 | 0:8 -5:8',
    a: '7:6 5:2 3:8 | 5:6 3:2 -2:8 | 0:4 5:4 8:6 7:2 | 3:6 2:2 -2:8', b: '12:12 10:4 | 10:8 14:8 | 12:16 | 7:8 14:8',
    c: '0:2 0:2 7:2 5:2 3:2 2:2 0:2 -2:2 | -2:2 -2:2 5:2 3:2 2:2 0:2 -2:2 2:2 | 0:2 0:2 5:2 7:2 8:2 7:2 5:2 3:2 | 3:2 2:2 0:2 3:2 2:2 0:2 -2:2 2:2',
  },
  5: { // the Kettle: a polite little dance, with one chord in it that is not well
    name: 'Now Wash Your Hands', who: { a: 'box', b: 'glass', c: 'box' }, chords: 'I I | II II | iv iv | I V', bass: '0:16 | 2:16 | -4:16 | -5:16',
    a: '7:4 4:2 6:2 7:8 | 9:6 7:2 6:8 | 8:6 7:2 5:8 | 4:4 7:4 2:8', b: '12:12 11:4 | 14:12 .:4 | 17:8 12:8 | 12:8 11:8',
    c: '0:2 4:2 7:2 4:2 12:2 7:2 4:2 7:2 | 2:2 6:2 9:2 6:2 14:2 9:2 6:2 9:2 | 8:2 5:2 0:2 5:2 8:2 5:2 0:2 5:2 | 4:2 0:2 4:2 7:2 2:2 -1:2 2:2 7:2',
  },
  boss: { // all the stops out
    name: 'Grievance Procedure', who: { a: 'organ', b: 'organ', c: 'keys' }, chords: 'i i | i VI | bII bII | V V', bass: '0:16 | 0:8 -4:8 | 1:8 -7:8 | -5:16',
    a: '12:4 15:4 19:6 17:2 | 15:4 12:4 20:6 19:2 | 17:4 13:4 20:8 | 19:4 14:4 23:8', b: '7:8 3:8 | 7:8 12:8 | 8:8 5:8 | 11:8 14:8',
    c: '0:2 3:2 7:2 3:2 12:2 7:2 3:2 7:2 | 0:2 3:2 7:2 3:2 8:2 3:2 0:2 3:2 | 1:2 5:2 8:2 5:2 13:2 8:2 5:2 8:2 | -1:2 2:2 7:2 2:2 11:2 7:2 2:2 7:2',
  },
};
const bars = (text) => text.split('|').map((b) => { let at = 0; return b.trim().split(/\s+/).map((w) => { const [n, len] = w.split(':'), o = { at, n: n === '.' ? null : +n, len: +len }; at += o.len; return o; }); });
for (const s of Object.values(SONGS)) { for (const k of ['a', 'b', 'c', 'bass']) s[k] = bars(s[k]); s.harmony = s.chords.split(/[\s|]+/); }
/** What sounds at a step of one of the four bars: a note { at, n, len } of a voice, or undefined. */
export const sounding = (voice, bar, step) => voice[bar % 4].find((q) => q.at <= step && step < q.at + q.len);
export const chordAt = (song, bar, step) => CHORDS[song.harmony[(bar % 4) * 2 + (step > 7 ? 1 : 0)]];
/** Which song goes with a place. s is what the score is told, see Score.set. */
export const songFor = (s) => (s.place === 'town' ? SONGS.main : s.boss ? SONGS.boss : s.floor > 20 ? SONGS.main : SONGS[Math.ceil((s.floor || 1) / 4)] || SONGS[1]);
