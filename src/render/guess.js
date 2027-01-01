// What Auto starts on, before a single frame has been drawn. It goes by what the browser says the graphics chip is, and by what suited this computer last time. pace.js then measures the real thing. All of it stays on this computer. No page needed here, so tests can run it.
const STEPS = ['low', 'medium', 'high', 'ultra'];
/** Chips from about 2015 and before, which were not made for this. raw: the name as the browser gives it. Gives 'classic' if there is no chip at all and the processor only pretends, 'low' for an old one, or nothing for the rest and for names that say too little. */
export function guess(raw = '') {
  if (/swiftshader|llvmpipe|softpipe|basic render|software/i.test(raw)) return 'classic'; if (/sandy ?bridge|ivy ?bridge|haswell/i.test(raw)) return 'low';
  const intel = /\b(U?)HD Graphics(?: Family)?(?:\s+P?(\d{3,4}))?/i.exec(raw); if (intel) { const n = +intel[2] || 0; if (intel[1]) return n === 600 || n === 605 ? 'low' : ''; if (/or similar/i.test(raw) && n) return ''; return n < 520 || n > 999 ? 'low' : ''; } // Firefox calls everything from 2015 on a 400
  const nv = /GeForce\s+(?:([RGMTXS]+)\s*)?(\d{3,4})\s*(MX|M|A)?\b/i.exec(raw); if (nv) { const kind = (nv[1] || '').toUpperCase(), n = +nv[2]; if (kind === 'RTX' || kind === 'MX') return ''; if (n > 999) return n >= 8000 ? 'low' : ''; return (nv[3] ? (kind === 'GTX' ? n <= 670 : n < 940) : kind !== 'GTX' && n <= 730) ? 'low' : ''; }
  const amd = /Radeon(?:\(TM\)|™)?\s+(?:HD\s*(\d{4})([MG])?|R[2-5]\b)/i.exec(raw); if (amd) { const n = +amd[1] || 0; return !n || n < 5000 || n % 1000 < (amd[2] ? 800 : 700) ? 'low' : ''; } return '';
}
/** Chips that can carry Ultra: GeForce RTX 2080, 3070, 4060 and up, in a laptop a step higher because those are slower under the same name, Radeon RX 6800, 7700 and 9060 and up, and the big Apple ones. raw: the name as the browser gives it. If one of them turns out not to, pace.js notices and it goes down to High. */
export function strong(raw = '') {
  if (/or similar/i.test(raw)) return false; // Firefox says this for many different ones
  const nv = /GeForce RTX\s+(\d)0(\d0)\b/i.exec(raw); if (nv) { const gen = +nv[1], n = +nv[2], lap = /laptop|max-q|mobile/i.test(raw); return n >= (lap ? (gen < 4 ? 80 : 70) : gen < 3 ? 80 : gen < 4 ? 70 : 60); }
  const amd = /Radeon(?:\(TM\)|™)?\s+RX\s+(\d)(\d)\d0(M|S)?\b/i.exec(raw); if (amd) return !amd[3] && +amd[2] >= ({ 6: 8, 7: 7, 9: 0 }[amd[1]] ?? 99);
  return /Apple M([3-9]|\d\d)\s+Max\b|Apple M\d+\s+Ultra\b/i.test(raw);
}
/** Million pixels such a chip begins with, so the first minute is not spent finding out that it can draw all of them. */
const ROOM = 24;
/** How long what suited it last time is trusted: a computer that was only busy that day gets another chance. */
export const TRUST = 3 * 864e5;
/** Where Auto starts and how far up it may go. usual: { q, cap } if nothing is known. kept: { q, at } from last time. name: asks for the chip, only if it is needed. */
export function firstGo(usual, kept, name, now = Date.now()) {
  const fits = (q) => ({ ...usual, q, cap: Math.max(0, STEPS.indexOf(q)) }); if (kept && now >= kept.at && now - kept.at < TRUST && (kept.q === 'classic' || STEPS.includes(kept.q))) return fits(kept.q);
  const chip = name(), q = guess(chip); return q ? fits(q) : strong(chip) ? { ...fits('ultra'), room: ROOM } : usual;
}
