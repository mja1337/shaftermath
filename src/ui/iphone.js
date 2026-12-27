// What somebody on an iPhone or iPad has to know, said by the game itself, so that nobody has to talk them through it. No other device sees any of this.
import { device } from '../core/keep.js';
import { esc } from './tooltip.js';

const b = (act, label, cls = '') => `<button class="btn ${cls}" data-nav data-act="${act}">${label}</button>`;
const SHARE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M8 6.5L12 2.5l4 4M8 10H5v11h14V10h-3"/></svg>';
/** iPads have said that they are Macs for years. */
export const thing = (w = globalThis) => (/iPhone|iPod/.test(w.navigator?.userAgent || '') ? 'iPhone' : 'iPad');
const LOCK = 'If the picture does not turn, swipe down from the top right corner of the screen and tap the padlock with an arrow round it.';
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
  const turn = `<i></i><b>Turn your ${d.ios ? what : 'phone'} sideways</b>`; if (!d.ios) return turn; const by = ui.joining?.by && ui.joining.name;
  if (ui.G || d.app) return `${turn}<p>${LOCK}</p>`;
  if (by) return `${turn}<p>${esc(by)} has invited you. Turn it sideways to join here.</p><p>${LOCK}</p><div class="box"><b>Is Shaftermath on your Home Screen?</b><p>Then your characters are there and not here. Copy the invitation, open the game from the Home Screen, tap <b>Join a friend</b> and paste it.</p>${b('copyinvite', 'Copy the invitation')}</div>`;
  return `<div class="box"><b>Playing on an ${what}</b>${home(what)}</div><p>Or turn it sideways now, to play in this browser.</p>`;
}
/** For somebody who opened an invitation here, but plays from the Home Screen. */
export const elsewhere = (d = device()) => (homeless(d) ? `<p class="note center">Is the game on your Home Screen? Your characters are there. Copy this, open the game from there, tap Join a friend and paste it.</p>${b('copyinvite', 'Copy the invitation')}` : '');
/** How to answer an invitation, step by step, or nothing on other devices. */
export function joinSteps(d = device(), what = thing()) {
  if (!d.ios) return '';
  return list(['Your friend opens the menu in their game, picks <b>Play with friends</b> and sends you a link. You both have to be on the same Wi-Fi.', d.app ? 'Press and hold that link, and choose <b>Copy</b>. Do not tap it: that opens the browser, which has none of your characters.' : 'Tap that link. If it opens somewhere else than here, press and hold it instead and choose <b>Copy</b>.', `Come back here and paste it. If the ${what} asks, allow it.`, 'Pick a character, and send your friend the reply. Then come <b>straight back</b> here, and wait for them to open it.']);
}
