// What players show and say to each other: the ring of gestures, and chat. None of it makes a noise that monsters hear, and nothing here changes the game.
import { MOTES, TALK, linesOf } from '../data/motes.js';
import { floorLabel } from '../data/depth.js';
import { ARENA } from './mapgen.js';
import { sfx } from '../core/audio.js';

/** Whether somebody may go again: at most n times in so many seconds. l: when they last did, which this keeps up to date. */
export function may(l, now, n, over) { while (l.length && (now - l[0] > over || l[0] > now)) l.shift(); if (l.length >= n) return false; l.push(now); return true; }
const place = (f) => (f === ARENA ? 'in the arena' : f ? `on ${floorLabel(f).replace('Floor', 'floor')}` : 'in town');

/** Somebody does one of the eight. a: them, as { p, hero }. n: which of its lines. floor: where they are. */
export function show(G, a, i, n, floor) {
  const m = MOTES[i]; if (!m) return; const { p, hero } = a, l = linesOf(m, hero.cls), text = l[n % l.length], mine = p === G.p;
  if (floor === G.level.floor) {
    p.say = { text, art: m.art, t: G.time, for: Math.max(3, m.dur + 0.8) }; if (!p.dead) p.mote = { id: m.id === 'taunt' ? `taunt_${hero.cls}` : m.id, t: G.time, dur: m.dur }; if (m.mark) p.ping = G.time; sfx(m.sound, mine ? 0.5 : 1);
  } else if (m.mark) { G.message(`${hero.name}: ${text.replace('!', '')}, ${place(floor)}!`, '#ffcf8a'); sfx(m.sound, 0.4); }
}
/** Breaks what somebody said into lines for the bubble over their head. wide: how wide some text is. */
export function wrap(text, most, wide, rows = 5) {
  const out = []; let at = ''; const put = (w) => { const next = at ? `${at} ${w}` : w; if (wide(next) <= most) { at = next; return; } if (at) { out.push(at); at = ''; } if (wide(w) <= most) { at = w; return; } for (const c of w) if (at && wide(at + c) > most) { out.push(at); at = c; } else at += c; };
  for (const w of text.split(' ')) put(w); if (at) out.push(at); if (out.length > rows) { out.length = rows; out[rows - 1] = `${out[rows - 1].replace(/.{2}$/u, '')}…`; } return out;
}
/** You do one of them. Somebody who is down can still call for help. Returns whether it went out. */
export function gesture(G, i) {
  const m = MOTES[i]; if (!m || !G.party || (G.p.dead && !m.mark) || !may(G.moted ||= [], G.time, 1, TALK.gap)) return false;
  const n = Math.floor(Math.random() * linesOf(m, G.hero.cls).length); show(G, { p: G.p, hero: G.hero }, i, n, G.level.floor); G.party.mote(i, n); return true;
}
/** Somebody says something. Over their head if they are here, and in the chat wherever they are. */
export function hears(G, a, text, floor) {
  if (floor === G.level.floor) a.p.say = { text, t: G.time, for: Math.min(9, 3 + text.length * 0.05) }; G.ui.chat?.({ name: a.hero.name, cls: a.hero.cls, text, mine: a.p === G.p });
}
/** You say something. Returns whether it went out. */
export function speak(G, text) { if (!text || !G.party || !may(G.spoke ||= [], G.time, TALK.many, TALK.over)) return false; hears(G, { p: G.p, hero: G.hero }, text, G.level.floor); G.party.chat(text); return true; }
/** Walking, fighting or being hit ends a gesture. What was said stays up a little longer. */
export function tickTalk(G, p) {
  const m = p.mote, t = G.time; if (m && (t - m.t > m.dur || p.dead || p.hurt > 0.12 || ((p === G.p || t - m.t > 0.3) && (p.moving || p.act || p.dash)))) p.mote = null; // a friend's last step can arrive just after their wave
  if (p.say && t - p.say.t > p.say.for) p.say = null; if (t - p.ping > TALK.mark) p.ping = undefined;
}
