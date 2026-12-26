// The Accident Book: a memo as it is stamped, the tab at Dot's desk, and the board at the start of a floor. HTML, like panels.js.
import { MEMOS } from '../data/memos.js';
import { heading, wording } from '../game/memos.js';
import { floorLabel } from '../data/depth.js';
import { panel } from './panels.js';
import { esc } from './tooltip.js';
import { MEMO_SIGN, shapeOf } from '../render/mapicons.js';

/** The things that can be counted on a floor. */
const COUNT = { boss: 'aidbox', crowd: 'barrier', big: 'mirror', heat: 'extinguisher', volt: 'fusebox', toxin: 'maskbox', shot: 'sandbag', crush: 'hatstand', cold: 'heater' };

const more = (s) => s[0].toUpperCase() + s.slice(1);
/** What a memo does, for better and for worse, beside a picture of the thing to look for. L: the floor, to say how many of it are there. */
const terms = (m, L) => {
  const M = MEMOS[m.id], n = L && COUNT[m.id] ? L.objs.filter((o) => o.type === COUNT[m.id]).length / (m.id === 'shot' ? 3 : 1) : undefined;
  return `<div class="deal"><svg viewBox="-6 -6 12 12" aria-hidden="true"><path fill-rule="evenodd" d="${shapeOf(MEMO_SIGN[m.id])}"/></svg><div><div class="up"><em>You get</em>${M.help(m.rev, n || undefined)}.</div><div class="${m.cert ? 'off' : 'down'}"><em>The catch</em>${m.cert ? 'None. You are certified' : `${M.bad(m.rev)}.`}</div></div></div>`;
};
/** The sheet on the death screen. d: what file() in game/memos.js returned. */
export function memoSheet({ memo: m, kind }, you) {
  if (kind === 'again') return `<p class="note center">Dot has already written you up for that this shift.</p>`;
  const M = MEMOS[m.id]; return `<div class="memo" style="--c:${M.color}"><b>${heading(m)}</b><i>${{ new: 'Filed', revised: 'Revised', withdrawn: 'Certificate withdrawn' }[kind]}</i><small class="why">Because you were: ${M.was.toLowerCase()}. From the next new floor on:</small>${terms(m)}<p>${esc(wording(m, you))}</p></div>`;
}
/** Everything that has ever happened to you, latest first. */
export function bookTab(ui, G) {
  const { hero: h } = G, list = [...h.book].sort((a, b) => b.at - a.at);
  return { body: `<p class="note">Each way you have died has changed the mine: something that helps, and a catch. Your newest is on every new floor, with up to two of the others.</p>${list.map((m, i) => `<div class="memo thin" style="--c:${MEMOS[m.id].color}"><b>${heading(m)}</b><i>${m.cert ? 'Certified' : i ? '' : 'Newest'}</i>${terms(m)}<p>${esc(wording(m, h.name))}</p><small>${MEMOS[m.id].was} on ${floorLabel(m.floor).replace('Floor', 'floor')}${m.n > 1 ? `, ${m.n} times in all` : ''}</small></div>`).join('')}` };
}
/** The board by the way in: what is different about this floor, and whose fault it is. */
export function noticePanel(ui, G) {
  return panel('left', 'Safety Notices', `<p class="note">What is different on this floor, because of how ${G.party?.size > 1 ? 'you and your team have' : 'you have'} died. Each one helps, and each has a catch.</p><div class="scroll">${G.level.memos.map((m) => `<div class="memo thin" style="--c:${MEMOS[m.id].color}"><b>${heading(m)}</b><i>${m.who ? `Thanks to ${esc(m.who)}` : MEMOS[m.id].was}</i>${terms(m, G.level)}</div>`).join('') || '<div class="note center">Nothing to report.</div>'}</div>`, more(floorLabel(G.level.floor)));
}
