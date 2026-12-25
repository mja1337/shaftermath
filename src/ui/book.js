// The Accident Book: a memo as it is stamped, the tab at Dot's desk, and the board at the start of a floor. HTML, like panels.js.
import { MEMOS } from '../data/memos.js';
import { heading, wording } from '../game/memos.js';
import { floorLabel } from '../data/depth.js';
import { panel } from './panels.js';
import { esc } from './tooltip.js';

const more = (s) => s[0].toUpperCase() + s.slice(1);
/** What a memo does, for better and for worse. */
const terms = (m) => { const M = MEMOS[m.id]; return `<div class="up">${M.help(m.rev)}.</div><div class="${m.cert ? 'off' : 'down'}">${m.cert ? 'You are certified, so there is no catch' : `${M.bad(m.rev)}.`}</div>`; };
/** The sheet on the death screen. d: what file() in game/memos.js returned. */
export function memoSheet({ memo: m, kind }, you) {
  if (kind === 'again') return `<p class="note center">Dot has already written you up for that this shift.</p>`;
  const M = MEMOS[m.id]; return `<div class="memo" style="--c:${M.color}"><b>${heading(m)}</b><i>${{ new: 'Filed', revised: 'Revised', withdrawn: 'Certificate withdrawn' }[kind]}</i><p>${esc(wording(m, you))}</p>${terms(m)}<small>In force on every floor you have not dug yet</small></div>`;
}
/** Everything that has ever happened to you, latest first. */
export function bookTab(ui, G) {
  const { hero: h } = G, list = [...h.book].sort((a, b) => b.at - a.at);
  return { body: `<p class="note">Your newest memo is in force on every floor, along with up to two others that the floor picks.</p>${list.map((m, i) => `<div class="memo thin" style="--c:${MEMOS[m.id].color}"><b>${heading(m)}</b><i>${m.cert ? 'Certified' : i ? '' : 'Newest'}</i><p>${esc(wording(m, h.name))}</p>${terms(m)}<small>${MEMOS[m.id].was} on ${floorLabel(m.floor).replace('Floor', 'floor')}${m.n > 1 ? `, ${m.n} times in all` : ''}</small></div>`).join('')}` };
}
/** The board by the way in: what is different about this floor, and whose fault it is. */
export function noticePanel(ui, G) {
  return panel('left', 'Safety Notices', `<p class="say">“For your own good.”</p><div class="scroll">${G.level.memos.map((m) => `<div class="memo thin" style="--c:${MEMOS[m.id].color}"><b>${heading(m)}</b>${m.who ? `<i>Thanks to ${esc(m.who)}</i>` : ''}${terms(m)}</div>`).join('') || '<div class="note center">Nothing to report.</div>'}</div>`, more(floorLabel(G.level.floor)));
}
