// Tolliver's book: every kind of gear, from which floor it turns up, and, once their missing pages are found, every unique, set and One of a Kind.
// And the form that changes your class, because it is the other thing that is used once from the bag.
import { BASES, TYPE_WEIGHT } from '../data/bases.js';
import { CLASSES } from '../data/classes.js';
import { UNIQUES, SETS, SET, powersOf } from '../data/named.js';
import { fmtKnack } from '../data/knacks.js';
import { fmtStat, fmtProc, STATS } from '../data/stats.js';
import { RELICS, firstFloor } from '../data/relics.js';
import { THREATS, MIDNIGHT } from '../data/depth.js';
import { TIER_NAMES } from '../data/monsters.js';
import { CORKER_COLOR, reqLevel } from '../game/items.js';
import { equipProblem, shed, newPoints } from '../game/hero.js';
import { knows } from '../game/tray.js';
import { stashFor } from '../core/save.js';
import { itemUrl } from '../render/icons.js';
import { itemName } from '../game/items.js';
import { btn, panel } from './panels.js';
import { esc } from './tooltip.js';

const TABS = [['base', 'Gear'], ['unique', 'Uniques'], ['set', 'Sets'], ['corker', 'One of a Kind']], KINDS = Object.keys(TYPE_WEIGHT);
const NAMES = { pistol: 'Pistols', rifle: 'Rifles', shotgun: 'Shotguns', blade: 'Blades', hammer: 'Hammers', focus: 'Psi focuses', tool: 'Engineer tools', pick: 'Picks', shield: 'Shields', relay: 'Relays', helm: 'Helmets', chest: 'Body armour', gloves: 'Gloves', belt: 'Belts', boots: 'Boots', implant: 'Implants', module: 'Modules' };
const typeOf = (u) => BASES[u.base].type, tiers = (type) => Object.values(BASES).filter((b) => b.type === type).sort((a, b) => a.tier - b.tier);
/** An item only for looking at: as it would be with nothing rolled on it yet. */
export const show = (base, more = {}) => ({ uid: `book-${base}`, base, ilvl: BASES[base].lvl, rarity: 'normal', known: true, stats: {}, sockets: 0, chips: [], ...more });

/** A stat with the least and the most it can be: +15-25% Skill Damage. */
export function spread(k, [a, b]) { const t = fmtStat(k, b).replace('+-', '-'); return a === b ? t : t.replace(String(Math.abs(b)), `${Math.abs(a)}-${Math.abs(b)}`); }
export const stats = (s) => Object.entries(s).map(([k, v]) => spread(k, Array.isArray(v) ? v : [v, v]));
/** From which floor ordinary monsters drop things of this level, on each Threat Level. */
export const from = (h, lvl, least = 1) => `<div class="from">${THREATS.map((t) => { const f = firstFloor(lvl, t, 20, least); return `<span class="${h.tierUnlocked < t ? 'far' : ''}"><i>${t === MIDNIGHT ? 'Midnight' : `<u>Threat </u>${t}`}</i>${f === null ? 'never' : f === 1 ? 'any floor' : `floor ${f}`}</span>`; }).join('')}</div>`;
const card = (pic, name, color, sub, lines, foot = '', cls = '') => `<div class="asy ${cls}"><img src="${pic}" alt=""><div><b style="color:${color}">${esc(name)}</b><em>${sub}</em>${lines}</div>${foot}</div>`;
const small = (list, cls = '') => list.filter(Boolean).map((t) => `<small class="${cls}">${esc(t)}</small>`).join('');
const needs = (b, lvl) => [lvl > 1 ? `level ${lvl}` : '', ...Object.entries(b.req).map(([k, v]) => `${v} ${STATS[k](0).slice(3)}`)].filter(Boolean).join(', ');

/** What a tier is worth: its damage or armour, and what it always has. */
function worth(b) {
  const out = []; if (b.dmg) { const [lo, hi] = b.dmg, n = b.pellets || 1; out.push(`Damage ${lo}-${hi}${n > 1 ? ` × ${n}` : ''}, ${b.speed} a second: about ${Math.round(((lo + hi) / 2) * n * b.speed)} DPS`); }
  if (b.armour) out.push(`Armour ${b.armour[0]}-${b.armour[1]}`); const always = [...stats(b.implicit || {}).filter((t) => !/^\+0/.test(t)), b.sockets ? `up to ${b.sockets} sockets` : ''].filter(Boolean).join(', '); if (always) out.push(always[0].toUpperCase() + always.slice(1)); return out;
}
function baseCards(G, type) {
  const h = G.hero, all = tiers(type), can = all.filter((b) => !equipProblem(h, G.S, show(b.id))), best = can.at(-1);
  return all.map((b) => { const why = equipProblem(h, G.S, show(b.id)), need = needs(b, b.reqLvl), one = all.length < 2; return card(itemUrl(show(b.id, one ? { rarity: 'rare' } : {})), b.name, one || b !== best ? '#e8e2d0' : '#7dffa8', one ? 'One kind only' : `Tier ${b.tier + 1} of ${all.length}${b === best ? ', the best you can use' : ''}`, `${small(worth(b))}${one ? '<small>What it does is all in its stats, and deeper floors roll better ones</small>' : ''}${need ? `<small class="${why ? 'no' : ''}">Needs ${esc(need)}</small>` : ''}`, from(h, b.lvl, b.from), `tier ${b === best && !one ? 'best' : ''}`); }).join('');
}
function uniqueCard(G, u) {
  const b = BASES[u.base], it = show(u.base, { rarity: 'unique', unique: u.id });
  return card(itemUrl(it), u.name, u.corker ? CORKER_COLOR : RELICS.unique.color, b.name, `<p>${small([...stats(u.stats), ...(u.procs || []).map(fmtProc)])}${small(powersOf(u).map(fmtKnack), 'knack')}</p>${small([`Needs ${needs(b, reqLevel(it)) || 'nothing'}${u.only ? `. Only a${u.only === 'engineer' ? 'n' : ''} ${CLASSES[u.only].name} finds it` : ''}`], equipProblem(G.hero, G.S, it) ? 'no' : '')}<small class="fl">${esc(u.flavour)}</small>`, from(G.hero, u.lvl, Math.max(u.from || 1, b.from || 1)));
}
function setCards(G, s) {
  const bonus = [...Object.entries(s.bonus).map(([n, v]) => `${n} worn: ${stats(v).join(', ')}`), ...powersOf(s).map((k) => `All ${s.pieces.length}: ${fmtKnack(k)}`)];
  return `<div class="asy whole"><div><b style="color:${RELICS.set.color}">${esc(s.name)}</b><em>${s.pieces.length} pieces${s.only ? `, only for a${s.only === 'engineer' ? 'n' : ''} ${CLASSES[s.only].name}` : ''}</em>${small(bonus)}</div>${from(G.hero, s.lvl, Math.max(...s.pieces.map((p) => BASES[p.base].from || 1)))}</div>${s.pieces.map((p) => { const it = show(p.base, { rarity: 'set', set: s.id, piece: p.id }); return card(itemUrl(it), p.name, RELICS.set.color, BASES[p.base].name, `<p>${small(stats(p.stats))}</p>${small([`Needs ${needs(BASES[p.base], reqLevel(it))}`], equipProblem(G.hero, G.S, it) ? 'no' : '')}`); }).join('')}`;
}
/** Where the pages that are missing from the book turn up. */
function missing(id) {
  const q = RELICS[id], t = THREATS.find((n) => firstFloor(q.lvl, n)), f = firstFloor(q.lvl, t), rare = { unique: 'They are rare.', set: 'They are very rare.', corker: 'They are so rare that Tolliver is not sure they exist.' }[id];
  return `<div class="gone"><h3 class="sec">These pages are missing</h3><p>${esc(q.does)}, if you find the ${esc(q.name.split(': ')[1])} pages of the Assay Notes.</p><p>Look from floor ${f} of ${TIER_NAMES[t]} down. Bosses, pack leaders and hidden rooms are your best chance. ${rare}</p><p class="note">Use them from your bag, and they count for all your characters.</p></div>`;
}
export function bookPanel(ui, G) {
  const at = (ui.assay ||= { tab: 'base', base: BASES[G.hero.equip.weapon?.base]?.type || 'helm' }), g = stashFor(G.hero), open = (id) => id === 'base' || knows(g, id);
  const tabs = `<div class="stabs wide">${TABS.map(([id, name]) => `<button data-nav data-act="assay" data-k="tab" data-v="${id}" class="${id === at.tab ? 'on' : ''} ${open(id) ? '' : 'shut'}">${name}</button>`).join('')}</div>`;
  const pick = (k, v, pic, name, on) => `<button data-nav data-act="assay" data-k="${k}" data-v="${v}" class="${on ? 'on' : ''}" title="${esc(name)}" aria-label="${esc(name)}">${pic ? `<img src="${pic}" alt="">` : esc(name)}</button>`;
  let row = '', cards = '', key = at.tab;
  if (!open(at.tab)) return panel('left assay', 'Tolliver', `<p class="say">${ui.line}</p>${tabs}${missing(at.tab)}`, 'Assayer');
  if (at.tab === 'base' || at.tab === 'unique') {
    const type = at.base; key += type; row = KINDS.map((t) => pick('base', t, itemUrl(at.tab === 'base' ? show(tiers(t).at(-1).id, tiers(t).length < 2 ? { rarity: 'rare' } : {}) : show(tiers(t).at(-1).id, { rarity: 'unique' })), NAMES[t], t === type)).join('');
    cards = at.tab === 'base' ? baseCards(G, type) : UNIQUES.filter((u) => !u.corker && typeOf(u) === type).sort((a, b) => a.lvl - b.lvl).map((u) => uniqueCard(G, u)).join('');
  } else if (at.tab === 'set') { const s = SET[at.set] || SETS[0]; key += s.id; row = SETS.map((q) => pick('set', q.id, '', q.name, q === s)).join(''); cards = setCards(G, s); } else {
    const all = UNIQUES.filter((u) => u.corker).sort((a, b) => a.lvl - b.lvl), u = all.find((q) => q.id === at.corker) || all[0]; key += u.id; row = all.map((q) => pick('corker', q.id, itemUrl(show(q.base, { rarity: 'unique', unique: q.id })), q.name, q === u)).join(''); cards = uniqueCard(G, u);
  }
  return panel('left assay', 'Tolliver', `<p class="say">${ui.line}</p>${tabs}<div class="picker ${{ set: 'words', corker: 'many' }[at.tab] || ''}">${row}</div><div class="scroll ledger ${at.tab === 'corker' ? 'one' : ''}" data-page="${key}">${cards}</div><p class="note">Floors are for ordinary monsters. Pack leaders, bosses and hidden rooms are up to three levels ahead of them.</p>`, 'Assayer');
}

// ---------- the Transfer Order ----------
const A = (name) => (/^[AEIOU]/.test(name) ? 'an' : 'a');
/** Which class, what comes back, what comes off, and then one more question, because it cannot be undone. */
export function transferScreen(ui) {
  const { G, move } = ui, h = G.hero, to = CLASSES[move.cls], same = move.cls === h.cls;
  const cards = Object.entries(CLASSES).map(([id, c]) => `<button class="job ${id === move.cls ? 'on' : ''}" style="--cc:${c.color}" data-nav data-act="moveto" data-k="${id}"><b>${c.name}</b><small>${id === h.cls ? 'What you are now' : esc(c.branches.join(' · '))}</small></button>`).join('');
  let say = '<p>Pick what you want to be from now on. Picking what you already are gives every point back, and nothing else changes.</p>';
  if (to) { const all = shed(h, move.cls).map(([set, s]) => itemName(set[s])), off = [...new Set(all)].map((n) => (all.filter((q) => q === n).length > 1 ? `${all.filter((q) => q === n).length} × ${n}` : n)), p = newPoints(h, move.cls); say = `<p><b>${same ? `You stay ${A(to.name)} ${to.name}` : `You become ${A(to.name)} ${to.name}`}, level ${h.level}.</b> You get ${p.skills} skill point${p.skills === 1 ? '' : 's'} and ${p.attrs} attribute point${p.attrs === 1 ? '' : 's'} to spend again.</p><p>You keep your level, gear, credits, stash, contracts and everybody you rescued.${off.length ? ` ${esc(off.join(' and '))} go${all.length === 1 ? 'es' : ''} into your bag, because ${A(to.name)} ${to.name} cannot use ${all.length === 1 ? 'it' : 'them'} like that.` : ''}</p>`; }
  return `<div class="modal transfer"><h2>Transfer Order</h2><div class="jobs">${cards}</div><div class="said">${say}</div><div class="row"><span class="note">The form is used up, and this cannot be undone.</span>${btn('movecancel', 'Not now')}${btn('movesign', ui.confirm === 'move' ? 'Yes, I am sure' : 'Sign it', { cls: 'primary', off: !to })}</div></div>`;
}
