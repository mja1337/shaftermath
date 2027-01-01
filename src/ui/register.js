// The Asset Register, from the menu: what there is to find, what you have found, and how much of it that is.
import { BASES, TYPE_WEIGHT } from '../data/bases.js';
import { UNIQUE, UNIQUES, SETS, SET, SET_PIECE, PROTOCOL, PROTOCOLS, CHIP, powersOf } from '../data/named.js';
import { fmtKnack } from '../data/knacks.js';
import { fmtStat, fmtProc } from '../data/stats.js';
import { CLASSES } from '../data/classes.js';
import { RELICS } from '../data/relics.js';
import { CORKER_COLOR, EPIC_COLOR, PROTOCOL_COLOR } from '../game/items.js';
import { PARTS, counts, entered, titleAt } from '../game/register.js';
import { knows } from '../game/tray.js';
import { stashFor } from '../core/save.js';
import { itemUrl } from '../render/icons.js';
import { btn } from './panels.js';
import { esc } from './tooltip.js';
import { show, stats, from } from './assay.js';
import { placesOf } from './pieces.js';

const KINDS = Object.keys(TYPE_WEIGHT), kind = (u) => KINDS.indexOf(BASES[u.base].type), sorted = (l) => l.sort((a, b) => kind(a) - kind(b) || a.lvl - b.lvl);
const TOP = (p) => Math.max(...p.chips.map((c) => CHIP[c].lvl));
/** In what order they stand: by kind, and then by how deep you have to go. */
const ROWS = { unique: sorted(UNIQUES.filter((u) => !u.corker)).map((u) => u.id), corker: sorted(UNIQUES.filter((u) => u.corker)).map((u) => u.id), set: [...SETS].sort((a, b) => a.lvl - b.lvl).map((s) => s.id), proto: [...PROTOCOLS].sort((a, b) => TOP(a) - TOP(b)).map((p) => p.id) };
/** How many fit on a page. */
const fit = (touch) => ({ unique: touch ? 36 : 72, corker: touch ? 36 : 72, set: touch ? 6 : 10, proto: touch ? 18 : 36 });
const COLOR = { unique: RELICS.unique.color, corker: CORKER_COLOR, set: RELICS.set.color, proto: PROTOCOL_COLOR };
const small = (list, cls = '') => list.filter(Boolean).map((t) => `<small class="${cls}">${esc(t)}</small>`).join('');
const bar = (c) => `<span class="done ${c.pct === 100 ? 'all' : ''}"><i style="width:${c.pct}%"></i></span>`;
const picture = (part, q) => itemUrl(part === 'set' ? show(q.base, { rarity: 'set', set: q.set.id, piece: q.id }) : show(q.base, { rarity: 'unique', unique: q.id }));

/** What is known about the one that is picked. Until you have had it, that is what kind of thing it is and where it turns up, unless Tolliver has the page. */
function about(G, g, part, id) {
  const h = G.hero, got = entered(g, part, id);
  if (part === 'proto') {
    const p = PROTOCOL[id], open = got || TOP(p) <= h.level + 7;
    return `<b style="color:${p.epic ? EPIC_COLOR : PROTOCOL_COLOR}">${esc(open || p.epic ? p.name : 'Encrypted')}</b><em>${p.epic ? 'Epic Protocol' : 'Protocol'}${got ? '' : ', not built yet'}</em>${open ? `<p class="chipset">${p.chips.map((c) => `<i class="chip got">${c}</i>`).join('')}</p>${small([`${p.where}, ${p.chips.length} sockets`])}${small(powersOf(p).map(fmtKnack), 'knack')}<p>${small([...(p.procs || []).map(fmtProc), ...Object.entries(p.stats).map(([k, v]) => fmtStat(k, v))])}</p>` : small([`${p.where}. Sable can read it once you are level ${TOP(p) - 7}`])}`;
  }
  if (part === 'set') {
    const q = SET_PIECE[id], s = q.set, b = BASES[q.base], read = got || knows(g, 'set'), now = placesOf(h, s.id)[id];
    return `<b style="color:${COLOR.set}">${esc(read ? q.name : `Set ${b.type === 'chest' ? 'body armour' : b.name.toLowerCase()}`)}</b><em>${esc(s.name)}${s.only ? `, for a${s.only === 'engineer' ? 'n' : ''} ${CLASSES[s.only].name}` : ''}${got ? '' : ', not found yet'}</em>${now ? small([`Yours is ${now.at}`], 'here') : ''}${read ? `<p>${small(stats(q.stats))}</p>` : ''}${s.pieces.some((p) => entered(g, 'set', p.id)) || knows(g, 'set') ? small([...Object.entries(s.bonus).map(([n, v]) => `${n} worn: ${stats(v).join(', ')}`), ...powersOf(s).map((k) => `All ${s.pieces.length}: ${fmtKnack(k)}`)], 'knack') : ''}${from(h, s.lvl, b.from)}`;
  }
  const u = UNIQUE[id], b = BASES[u.base], read = got || knows(g, part);
  return `<b style="color:${COLOR[part]}">${esc(read ? u.name : part === 'corker' ? 'One of a Kind' : 'Unique')}</b><em>${esc(b.name)}${u.only ? `, for a${u.only === 'engineer' ? 'n' : ''} ${CLASSES[u.only].name}` : ''}${got ? '' : ', not found yet'}</em>${read ? `<p>${small([...stats(u.stats), ...(u.procs || []).map(fmtProc)])}</p>${small(powersOf(u).map(fmtKnack), 'knack')}<small class="fl">${esc(u.flavour)}</small>` : ''}${from(h, u.lvl, Math.max(u.from || 1, b.from || 1))}`;
}

export function registerScreen(ui) {
  const { G } = ui, g = stashFor(G.hero), c = counts(g), at = (ui.reg ||= { tab: 'unique', page: 0, pick: null }), part = at.tab, rows = ROWS[part], per = fit(ui.touch && innerHeight < 600)[part], pages = Math.ceil(rows.length / per), page = Math.min(at.page, pages - 1), here = rows.slice(page * per, (page + 1) * per);
  const ids = part === 'set' ? here.flatMap((s) => SET[s].pieces.map((p) => p.id)) : here, pick = ids.includes(at.pick) ? at.pick : ids.find((id) => entered(g, part, id)) || ids[0];
  const d = (id) => `data-nav data-act="regpick" data-v="${id}" class="${entered(g, part, id) ? 'got' : ''} ${id === pick ? 'on' : ''}"`;
  const tile = (q) => { const got = entered(g, part, q.id); return `<button ${d(q.id)} aria-label="${esc(got ? q.name : `${BASES[q.base].name}, not found yet`)}"><img src="${picture(part, q)}" alt=""></button>`; };
  const body = part === 'proto' ? `<div class="reg names">${here.map((id) => { const p = PROTOCOL[id], seen = entered(g, part, id) || p.epic || TOP(p) <= G.hero.level + 7; return `<button ${d(id)}${p.epic ? ' data-epic' : ''}>${esc(seen ? p.name : 'Encrypted')}</button>`; }).join('')}</div>`
    : part === 'set' ? `<div class="reg suits">${here.map((id) => { const s = SET[id], n = s.pieces.filter((p) => entered(g, 'set', p.id)).length; return `<div class="${n === s.pieces.length ? 'whole' : ''}"><em>${esc(s.name)}<i>${n}/${s.pieces.length}</i></em><span>${s.pieces.map((p) => tile(SET_PIECE[p.id])).join('')}</span></div>`; }).join('')}</div>`
      : `<div class="reg">${here.map((id) => tile(UNIQUE[id])).join('')}</div>`;
  const words = about(G, g, part, pick);
  const tabs = Object.entries(PARTS).map(([id, q]) => `<button data-nav data-act="regtab" data-v="${id}" class="${id === part ? 'on' : ''} ${c[id].pct === 100 ? 'full' : ''}">${q.name}<small>${c[id].n}/${c[id].all}</small></button>`).join('');
  return `<div class="modal register ${c.total.pct === 100 ? 'all' : ''}"><header><h2>Asset Register</h2><p><b>${c.total.pct}%</b> ${c.total.n} of ${c.total.all}. ${esc(titleAt(c.total.pct))}</p>${bar(c.total)}${btn('registerback', 'Back')}</header><div class="stabs regs">${tabs}</div><div class="shelf for-${part}">${body}<div class="about ${words.replace(/<[^>]*>/g, '').length > (part === 'proto' ? 200 : 330) ? 'long' : ''}">${words}</div></div><footer>${pages > 1 ? `${btn('regpage', '‹', { d: { d: -1 }, off: !page })}<span>Page ${page + 1} of ${pages}</span>${btn('regpage', '›', { d: { d: 1 }, off: page === pages - 1 })}` : ''}<span class="note">${G.hero.spree ? `Most kills in a row: ${G.hero.spree.toLocaleString()}. ` : ''}${part === 'proto' ? 'A Protocol counts once you have built it.' : 'Anything you have had in your hands counts, once it is scanned.'} All your ${G.hero.hardcore ? 'Hardcore ' : ''}characters fill in the same register.</span></footer></div>`;
}
