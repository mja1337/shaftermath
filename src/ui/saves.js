// Everything about keeping characters safe and moving them: the Saves screen, and the card for one that has just arrived in a link.
import { CLASSES } from '../data/classes.js';
import { loadHeroes, canSave } from '../core/save.js';
import { device, forgets, lastBackup, due, ago, since } from '../core/keep.js';
import { esc } from './tooltip.js';

const b = (act, label, cls = '', d = '') => `<button class="btn ${cls}" data-nav data-act="${act}" ${d}>${label}</button>`;
const what = (h) => `Level ${h.level} ${CLASSES[h.cls].name}${h.hardcore ? ' · Hardcore' : ''}`;
const who = (d) => (d.safari ? 'Safari' : 'This browser');
const face = (h) => `<i style="background:${CLASSES[h.cls].color}"></i><span><b>${esc(h.name)}</b><small>${h.dead ? 'Lost in the mine at level ' + h.level : what(h)}</small></span>`;

/** One line on the title screen, only when somebody has a good deal to lose. */
export function reminder(heroes) {
  if (!canSave()) return ''; const h = due(heroes); if (!h) return '';
  return b('saves', `Back up ${esc(h.name)}<small>${forgets() ? `${who(device())} deletes saves you leave for a week` : lastBackup() ? `The last backup was ${ago(lastBackup())}` : 'There is no copy of this character yet'}</small>`, 'wide remind');
}
/** What this browser does with saves, in plain words, and what to do about it. */
function safety() {
  const d = device(); if (!canSave()) return '<p class="problem">This browser will not let the game save. Back up before you close the page, or allow cookies and site data for it.</p>';
  if (forgets(d)) return `<p class="problem">${who(d)} deletes a page’s saves if you go about a week without opening it. ${d.ios ? 'Back up now and then, or play from your Home Screen: tap Share, then Add to Home Screen. The game starts empty there, so send your character to yourself first and paste the link in.' : 'Back up now and then, or choose File, then Add to Dock. The game starts empty there, so copy your character’s link first and paste it in.'}</p>`;
  return `<p class="note">Characters are kept in this ${d.app ? 'app' : 'browser'}, on this device. Clearing its data deletes them.</p>`;
}
/** The older copies the game keeps by itself. Only from the title screen, because a character who is being played would be saved over them. */
function older(ui) {
  if (ui.G) return '<p class="note">The game saves every 20 seconds, and keeps older copies too. You can go back to one from the title screen.</p>'; const l = ui.points || []; if (!l.length) return '';
  const names = (w) => { const s = w.slice(0, 3).map((h) => `${esc(h.name)} level ${Number(h.level) || 1}`).join(', '); return w.length > 3 ? `${s} and ${w.length - 3} more` : s; };
  return `<h3 class="sec">Go back</h3><p class="note">The game keeps older copies by itself, in case something goes wrong. Characters you made since then stay.</p><div class="olds">${l.map((q) => { const sure = ui.confirm === String(q.at); return `<div class="hero-row"><div class="hero still"><span><b>${since(q.at)}</b><small>${names(q.who || [])}</small></span></div>${b('goback', sure ? 'Sure?' : 'Go back', sure ? 'primary' : '', `data-at="${q.at}" aria-label="Go back to ${since(q.at)}"`)}</div>`; }).join('')}</div>`;
}
/** From the title screen, or from the menu while playing. A character that is being played could not be replaced, so letting others in is for the title screen. */
export function savesScreen(ui) {
  const heroes = loadHeroes(), send = ui.touch && navigator.share, at = lastBackup();
  const list = heroes.map((h) => `<div class="hero-row"><div class="hero still">${face(h)}</div>${h.dead ? '' : b('send', send ? 'Send' : 'Copy link', '', `data-id="${h.id}" aria-label="${send ? 'Send' : 'Copy a link to'} ${esc(h.name)}"`)}</div>`).join('');
  return `<div class="modal small saves"><h2>Saves</h2>${safety()}${heroes.length ? `${b('export', 'Back up everything', 'primary wide')}<p class="note center">${at ? `Last backup: ${ago(at)}.` : 'No backup yet.'} One file, with every character and the stash.</p><h3 class="sec">Move a character</h3><div class="heroes">${list}</div><p class="note">Open the link in the browser you want to play in. The character stays here too, without the stash, and the copy you played last wins.</p>` : ''}
    ${ui.G ? '' : `<h3 class="sec">Bring one in</h3><input id="paste" type="text" inputmode="none" placeholder="Paste a character’s link here" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Paste a character’s link here"><p class="problem" id="pasted" role="alert" ${ui.problem ? '' : 'hidden'}>${esc(ui.problem || '')}</p>${b('import', 'Open a backup file', 'wide')}`}${older(ui)}${b('savesback', 'Back', 'wide')}</div>`;
}
/** Somebody has arrived in a link. how: compared with the copy that is here, see against() in save.js. */
export function arriveScreen(ui) {
  const { hero: h, how, mine } = ui.arrived;
  return `<div class="modal small arrive"><h2>${how === 'older' ? 'Already here' : 'Someone has arrived'}</h2><div class="hero still">${face(h)}</div><p>${how === 'older' ? `The copy of ${esc(h.name)} on this device is as new, or newer (level ${mine.level}). It stays as it is.` : how === 'newer' ? `This replaces the level ${mine.level} copy on this device.` : 'Everything they wear and carry comes too.'}</p>${how === 'older' ? b('notnow', 'All right', 'primary wide') : `${b('takein', `Bring ${esc(h.name)} in`, 'primary wide')}${b('notnow', 'Not now', 'wide')}`}</div>`;
}
