// What somebody on an iPhone or iPad has to know, said by the game itself, so that nobody has to talk them through it. Other phones only see how to turn the picture.
import { device } from '../core/keep.js';
import { esc } from './tooltip.js';

const b = (act, label, cls = '') => `<button class="btn ${cls}" data-nav data-act="${act}">${label}</button>`;
const SHARE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M8 6.5L12 2.5l4 4M8 10H5v11h14V10h-3"/></svg>';
/** iPads have said that they are Macs for years. */
export const thing = (w = globalThis) => (/iPhone|iPod/.test(w.navigator?.userAgent || '') ? 'iPhone' : 'iPad');
/** css/touch.css is one rule with all the others inside it. Safari before 16.5 (an iPhone 6s or 7) and Chrome before 112 skip a rule inside a rule, so they get it written out in full. */
export function flat(css, up = '') {
  let own = '', out = ''; const s = up ? css : css.replace(/\/\*[\s\S]*?\*\//g, ''), to = (i, ends) => { let deep = 0, q = ''; for (; i < s.length; i++) { const c = s[i]; if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (!deep && ends.includes(c)) break; else if ('({['.includes(c)) deep++; else if (')}]'.includes(c)) deep--; } return i; };
  for (let i = 0; i < s.length;) {
    const j = to(i, '{;'), head = s.slice(i, j).trim(); if (s[j] !== '{') { if (head) own += `${head}; `; i = j + 1; continue; } const k = to(j + 1, '}'), body = s.slice(j + 1, k); i = k + 1;
    if (head[0] === '@') { out += /^@(media|supports)/.test(head) ? `${head} { ${flat(body, up)} }\n` : `${head} { ${body} }\n`; continue; }
    const parts = []; for (let a = 0; a < head.length;) { const b = comma(head, a); parts.push(head.slice(a, b).trim()); a = b + 1; } const top = up.includes(',') ? `:is(${up})` : up; out += flat(body, up ? parts.map((p) => (p.includes('&') ? p.split('&').join(top) : `${top} ${p}`)).join(', ') : parts.join(', '));
  }
  return (own && up ? `${up} { ${own}}\n` : own) + out;
}
const comma = (s, i) => { for (let deep = 0; i < s.length; i++) { if ('(['.includes(s[i])) deep++; else if (')]'.includes(s[i])) deep--; else if (s[i] === ',' && !deep) break; } return i; };
/** Does that for a browser that needs it. Any other never fetches anything here. */
export async function oldSheet(w = globalThis) {
  if (!w.CSS?.supports || w.CSS.supports('selector(&)')) return false; const old = w.document.querySelector('link[href*="touch.css"]'); if (!old) return false;
  try { const r = await w.fetch(old.href); if (!r.ok) return false; const s = w.document.createElement('style'); s.textContent = flat(await r.text()); old.after(s); old.remove(); return true; } catch { return false; }
}
const LOCK = 'If the picture does not turn, swipe down from the top right corner of the screen and tap the padlock with an arrow round it.';
const SPIN = 'If the picture does not turn, swipe down from the top of the screen and switch on Auto-rotate. On some phones that button says Portrait.';
const list = (steps) => `<ol class="steps">${steps.map((s) => `<li>${s}</li>`).join('')}</ol>`;

/** Whether to bring up the Home Screen: only an iPhone or iPad hides the address bar that way, and only until it has been done. */
export const homeless = (d = device()) => d.ios && !d.app;
/** Getting the game onto the Home Screen. what: 'iPhone' or 'iPad'. */
const home = (what) => `<p>Do this once. The game then fills the whole screen, and your characters are safe there. In a browser, an ${what} deletes them after a week away.</p>${list([
  `Open this page in <b>Safari</b>, if you are in another browser. ${b('copypage', 'Copy the address')}`,
  `Tap <b>Share</b> ${SHARE}. On newer versions it is behind the three dots. Scroll down, tap <b>Add to Home Screen</b>, then <b>Add</b>. If it offers Open as Web App, leave that on.`,
  'From now on, open <b>Shaftermath</b> from your Home Screen.',
  `Hold it sideways. ${LOCK}`])}`;
const carry = (some) => (some ? '<p class="note">The game starts empty there. To bring a character along, open Saves here first and send it to yourself. Then copy that link, and paste it under Saves in the new one.</p>' : '');

/** The same steps from the title screen. some: whether there are characters here to bring along. */
export const homeScreen = (some, what = thing()) => `<div class="modal small friends"><h2>Playing on an ${what}</h2>${home(what)}${carry(some)}${b('title', 'Back', 'wide')}</div>`;
/** What a phone held upright says. by: who has sent an invitation, if that is how they got here. */
export function turned(ui, d = device(), what = thing()) {
  const turn = `<i></i><b>Turn your ${d.ios ? what : 'phone'} sideways</b>`, by = ui.joining?.by && ui.joining.name; if (!d.ios) return `${turn}${by ? `<p>${esc(by)} has invited you.</p>` : ''}<p>${SPIN}</p>`;
  if (ui.G || d.app) return `${turn}<p>${LOCK}</p>`;
  if (by) return `${turn}<p>${esc(by)} has invited you. Turn it sideways to join here.</p><p>${LOCK}</p><div class="box"><b>Is Shaftermath on your Home Screen?</b><p>Then your characters are there and not here. Open the game from the Home Screen, tap <b>Join a friend</b>, then <b>Scan a QR code</b>. If you were sent a link, copy it here and paste it there.</p>${b('copyinvite', 'Copy the invitation')}</div>`;
  return `<div class="box"><b>Playing on an ${what}</b>${home(what)}</div><p>Or turn it sideways now, to play in this browser.</p>`;
}
/** For somebody who opened an invitation here, but plays from the Home Screen. */
export const elsewhere = (d = device()) => (homeless(d) ? `<p class="note center">Is the game on your Home Screen? Your characters are there. Open the game from there, tap Join a friend, then Scan a QR code. Or copy this and paste it there.</p>${b('copyinvite', 'Copy the invitation')}` : '');
/** How to answer an invitation, step by step, or nothing on other devices. */
export function joinSteps(d = device(), what = thing()) {
  if (!d.ios) return '';
  return list(['Your friend opens the menu in their game, picks <b>Play with friends</b> and sends you a link. You both have to be on the same Wi-Fi.', d.app ? 'Press and hold that link, and choose <b>Copy</b>. Do not tap it: that opens the browser, which has none of your characters.' : 'Tap that link. If it opens somewhere else than here, press and hold it instead and choose <b>Copy</b>.', `Come back here and paste it. If the ${what} asks, allow it.`, 'Pick a character. Then show your friend the code that comes up, or send it as a link and come <b>straight back</b> here.']);
}
