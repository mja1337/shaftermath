// The daily shift. Everything about it comes from the date, so everyone who plays that day gets the same mine, monsters and contract
// without any server. It is timed from your first step into the mine until the contract is done and the Foreman is dead.
import { RNG } from '../core/util.js';
import { RULES } from './rules.js';
import { JOBS, PAY } from './contracts.js';
import { TIER_NAMES } from './monsters.js';

/** A day as it is written in saves: 2026-12-23. It follows the clock on the wall where you are. */
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const knownDay = (v) => (typeof v === 'string' && /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v) ? v : null);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dayName = (day) => { const [, m, d] = day.split('-').map(Number); return `${d} ${MONTHS[m - 1]}`; };

/** That day's shift: its seed, two special rules, and a contract that pays extra. */
export function dailyShift(day) {
  let n = 2166136261; for (const c of `shaftermath ${day}`) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0;
  const r = new RNG(n), seed = Math.floor(r.next() * 2 ** 32) >>> 0;
  return { day, seed, rules: r.shuffle(Object.keys(RULES)).slice(0, 2), job: { id: r.pick(Object.keys(JOBS)), pay: r.pick(Object.keys(PAY)), big: true } };
}

const whole = (v, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(0, Math.round(v))) : 0);
/** Reads a character's record of the latest daily shift they played. paid: they have had that day's pay. */
export function cleanDaily(d) {
  const day = knownDay(d?.day); if (!day) return null; const b = d.best;
  return { day, paid: d.paid === true, best: b && b.secs > 0 ? { secs: whole(b.secs, 360000), deaths: whole(b.deaths, 999), crew: Math.max(1, whole(b.crew, 6)), tier: Math.max(1, whole(b.tier, TIER_NAMES.length - 1)) } : null };
}
/** A higher Threat Level beats any time on a lower one. */
export const beats = (a, b) => !b || a.tier > b.tier || (a.tier === b.tier && a.secs < b.secs);

/** 754 is 12:34. */
export const clockText = (secs) => { const s = Math.floor(secs), h = Math.floor(s / 3600), p = (n) => String(n).padStart(2, '0'); return h ? `${h}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`; };
/** A result in a few words. Without the time: how it was done. */
export const howDone = (b) => [TIER_NAMES[b.tier], b.deaths ? `${b.deaths} death${b.deaths > 1 ? 's' : ''}` : 'no deaths', b.crew > 1 ? `${b.crew} players` : ''].filter(Boolean).join(', ');
/** Something to paste to a friend. */
export const boast = (d) => `Shaftermath daily shift, ${dayName(d.day)}: ${clockText(d.best.secs)} (${howDone(d.best)})`;
