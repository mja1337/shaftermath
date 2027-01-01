// HTML for each panel. Anything clickable has data-act, and data-nav lets the pad reach it.
import { fmtKnack } from '../data/knacks.js';
import { CLASSES, SKILLS, MAX_LEVEL, classSkills, recharge, setupTime } from '../data/classes.js';
import { SLOT_NAME, TYPE_WEIGHT, BASES, barred } from '../data/bases.js';
import { CHIPS, CHIP, PROTOCOLS, powersOf } from '../data/named.js';
import { MONSTERS, ELITE_MODS } from '../data/monsters.js';
import { STAR, TITLE, WHY } from '../data/star.js';
import { fmtStat, fmtProc } from '../data/stats.js';
import { baseOf, itemColor, itemName, itemLines, canReroll, rerollPrice, canDrill, drillPrice, isCorker, openTo, enough } from '../game/items.js';
import { FOLK, MEALS, mealPrice, surveyPrice } from '../data/folk.js';
import { sought } from '../game/folk.js';
import { resetCost, xpFor, skillLock, equipProblem, setPieces, filledBy, ATTRS } from '../game/hero.js';
import { FLOOR_NAMES, ARENA, nth, floorLabel } from '../data/depth.js';
import { shiftOf } from '../data/overtime.js';
import { dayKey, dayName, clockText, howDone } from '../data/daily.js';
import { itemUrl, glyph, sign, CELL, CHIP_HUE } from '../render/icons.js';
import { FORMS, FORM_AT, canPick, formOf, picksOf, skillIn } from '../data/forms.js';
import { tabsOf, stashFor, tabPrice, TAB_PRICES } from '../core/save.js';
import { STACK, countOf, tabName } from '../game/tray.js';
import { slotNames } from './controls.js';
import { GRADES, gradeName, gradeText, soldGrade } from '../data/supplies.js';
import { kin, piecesOf } from './pieces.js';
import { esc, linesHtml, better, itemTip } from './tooltip.js';
import { cap } from './buttons.js';

export const btn = (act, label, o = {}) => `<button class="btn ${o.cls || ''}" data-nav data-act="${act}" ${Object.entries(o.d || {}).map(([k, v]) => `data-${k}="${v}"`).join(' ')} ${o.off ? 'aria-disabled="true"' : ''}>${label}</button>`;
export const panel = (side, title, body, sub = '') => `<section class="panel ${side}"><header><h2>${title}</h2>${sub ? `<span class="sub">${sub}</span>` : ''}<button class="x" data-act="close" aria-label="Close">×</button></header>${body}</section>`;

/** of: how many pieces of its set you own, if there are more than this one. */
const itemDiv = (it, x, y, bad, w = 0, h = 0, up = false, of = '') => {
  const b = baseOf(it), bw = b.w * CELL, bh = b.h * CELL;
  const ox = w ? (w - bw) / 2 : 0, oy = h ? (h - bh) / 2 : 0;
  return `<div class="it r-${it.chip ? 'chip' : it.relic ? 'relic' : it.protocol ? 'protocol' : isCorker(it) ? 'corker' : it.rarity} ${it.known ? '' : 'unknown'} ${bad ? 'cant' : ''}" ${it.set && it.known ? `data-kit="${it.set}" ` : ''}style="left:${x + ox}px;top:${y + oy}px;width:${bw}px;height:${bh}px;background-image:url(${itemUrl(it)})">${it.sockets ? `<i class="sock">${Array.from({ length: it.sockets }, (_, i) => `<b class="${it.chips[i] ? 'on' : ''}"></b>`).join('')}</i>` : ''}${up ? '<i class="up"></i>' : ''}${of ? `<i class="of">${of}</i>` : ''}</div>`;
};
export function gridHtml(G, name, grid) {
  let cells = ''; const all = name === 'shop' ? {} : piecesOf(G.hero);
  for (let y = 0; y < grid.h; y++) for (let x = 0; x < grid.w; x++) cells += `<div class="cell" data-nav data-act="cell" data-c="${name}" data-x="${x}" data-y="${y}" style="left:${x * CELL}px;top:${y * CELL}px"></div>`;
  const items = grid.items.map((e) => itemDiv(e.it, e.x * CELL, e.y * CELL, !e.it.chip && !e.it.relic && e.it.known && equipProblem(G.hero, G.S, e.it), 0, 0, better(G.hero, e.it), kin(all, e.it))).join('');
  return `<div class="grid" data-grid="${name}" style="width:${grid.w * CELL}px;height:${grid.h * CELL}px">${items}${cells}<div class="ghost"></div><div class="mark"></div></div>`;
}

const DOLL = { helm: [160, 0, 80, 80], implant: [252, 36, 44, 44], weapon: [18, 28, 80, 120], chest: [160, 88, 80, 120], offhand: [302, 28, 80, 120], gloves: [18, 164, 80, 80], module1: [110, 210, 44, 44], belt: [160, 216, 80, 40], module2: [246, 210, 44, 44], boots: [302, 164, 80, 80] };
export function invPanel(ui, G) {
  const h = G.hero, all = piecesOf(h), doll = Object.entries(DOLL).map(([s, [x, y, w, hh]]) => { const from = filledBy(h, s), it = h.equip[from]; return `<div class="slot ${from === s ? '' : 'twin'}" data-nav data-act="slot" data-s="${s}" style="left:${x}px;top:${y}px;width:${w}px;height:${hh}px">${it ? '' : `<span>${SLOT_NAME[s]}</span>`}${it ? itemDiv(it, 0, 0, false, w, hh, false, kin(all, it)) : ''}</div>`; }).join('');
  const sets = [18, 302].map((x) => `<div class="sets" style="left:${x}px">${['I', 'II'].map((n, i) => `<button data-nav data-act="set" data-i="${i}" data-s="${x}" class="${Boolean(i) === Boolean(h.set2) ? 'on' : ''}" aria-label="Weapon set ${i + 1}" title="Weapon set ${i + 1} (${ui.pad ? 'click the right stick' : 'X'} swaps)">${n}</button>`).join('')}</div>`).join('') + `<div class="swaps">${ui.pad ? cap('RS') : 'X'} swaps</div>`, spare = ui.touch ? btn('t-swap', `Weapon set ${h.set2 ? 'II' : 'I'}`) : '';
  return panel('right', 'Inventory', `<div class="doll">${doll}${sets}</div>${gridHtml(G, 'inv', h.inv)}
    <div class="row money"><span class="cr">${h.credits.toLocaleString()} cr</span><span title="Scan charges">Scans <b>${h.scans}</b></span><span title="Recall beacons">Beacons <b>${h.beacons}</b></span>${spare}${btn('sort', ui.pad ? `Sort (${cap('Y')})` : 'Sort')}</div>${ui.touch ? '<p class="note wearing">What you wear. Tap anything to read about it.</p>' : ''}`);
}
/** Protocols your chips would be enough for, on a plain item your class can use. */
export const ready = (h) => { const have = chipsOf(h); return PROTOCOLS.filter((p) => enough(p, have, 0) && !p.types.every((t) => barred(h.cls, t))); };
/** What a chip does, in few words: [in a weapon, in armour]. */
const does = (c) => [c.weapon, c.armour].map((o) => Object.entries(o).map(([k, v]) => fmtStat(k, v)).join(', '));
/** What a chip does, how many there are, and the Protocols it would complete right now. */
export function chipTip(G, id, hint) {
  const n = countOf(stashFor(G.hero), id), can = ready(G.hero).filter((p) => p.chips.includes(id)), to = CHIPS[CHIPS.findIndex((c) => c.id === id) + 1];
  return itemTip(G, { uid: `tray-${id}`, base: 'chip', chip: id, ilvl: 1, rarity: 'normal', known: true, stats: {}, sockets: 0, chips: [] }, { hint }).replace(/<\/div>\s*$/, `<div class="tcount">${n} of ${STACK} here${to ? `. The Fabricator makes three into one ${to.id}` : ''}</div>${can.length ? `<div class="tcan">You have the chips for ${can.slice(0, 3).map((p) => `${p.name} (${p.chips.join(' · ')})`).join(', ')}${can.length > 3 ? ` and ${can.length - 3} more` : ''}</div>` : ''}</div>`);
}
/** The Chips tab: every kind always in the same place, with how many there are. */
function trayHtml(ui, G) {
  const g = stashFor(G.hero), cards = CHIPS.map((c, i) => { const n = countOf(g, c.id), [w, a] = does(c); return `<div class="tc ${n ? '' : 'none'} ${n >= STACK ? 'full' : ''}" style="--h:${CHIP_HUE[i]}"><button class="tcard" data-nav data-act="chip" data-id="${c.id}" aria-label="${c.id}, ${n} of ${STACK}"><img src="${itemUrl({ base: 'chip', chip: c.id, rarity: 'normal' })}" alt=""><b>${c.id}</b><em>${n}</em><small>${w}</small><small class="arm">${a}</small></button></div>`; }).join('');
  return `<div class="grid tray" data-grid="stash">${cards}</div>`;
}
/** The Chips tab, then up to five ordinary ones. The one after the last you own shows what it costs instead of what is in it. */
export function stashPanel(ui, G) {
  const all = tabsOf(G.hero), own = all.length, price = tabPrice(G.hero), at = ui.tab, short = price - G.hero.credits, n = TAB_PRICES.length + 1;
  const tabs = `<div class="stabs named"><button data-nav data-act="stab" data-i="-1" class="chips ${at < 0 ? 'on' : ''}">Chips</button>${Array.from({ length: n }, (_, i) => `<button data-nav data-act="stab" data-i="${i}" class="${i === at ? 'on' : ''} ${i >= own ? 'shut' : ''}" ${i > own ? 'aria-disabled="true"' : ''} aria-label="${i < own ? `Tab ${i + 1}${all[i].name ? `, ${esc(all[i].name)}` : ''}${i === at ? '. Press again to name it' : ''}` : `Tab ${i + 1}, not bought yet`}">${i < own ? esc(tabName(all[i], i)) : i === own ? `${i + 1} · ${TAB_PRICES[i - 1] / 1000}k` : i + 1}</button>`).join('')}</div>`;
  if (at < 0) { const bag = G.hero.inv.items.filter((e) => e.it.chip && countOf(stashFor(G.hero), e.it.chip) < STACK).length, can = ready(G.hero), names = can.slice(0, 3).map((p) => p.name).join(', '); return panel('left locker trays', 'Stash Locker', `${tabs}${trayHtml(ui, G)}<div class="row"><span class="note">${can.length ? `You have the chips for ${names}${can.length > 3 ? ` and ${can.length - 3} more Protocols` : ''}. Sable knows how` : `Up to ${STACK} of each, and they take no space`}</span>${btn('stowall', ui.touch ? `Put in ${bag || ''}` : bag > 1 ? `Put in all ${bag}` : bag ? 'Put in 1' : 'None in your bag', { off: !bag })}</div>`); }
  if (at >= own) return panel('left locker', 'Stash Locker', `${tabs}<div class="newtab"><h3 class="sec">Tab ${at + 1}</h3><p>Another 100 squares, for all your ${G.hero.hardcore ? 'Hardcore' : 'normal'} characters, for good.</p><p class="cost">${price.toLocaleString()} credits</p>${btn('buytab', 'Buy it', { cls: 'primary', off: short > 0 })}<p class="note">${short > 0 ? `You are ${short.toLocaleString()} credits short` : `You have ${G.hero.credits.toLocaleString()}`}</p></div>`);
  return panel('left locker', 'Stash Locker', `${tabs}${gridHtml(G, 'stash', ui.stash)}<div class="row"><span class="note">Shared by all your ${G.hero.hardcore ? 'Hardcore' : 'normal'} characters${ui.pad ? ` · ${cap('LB')} and ${cap('RB')} change tab` : ''}</span>${ui.touch ? '' : btn('renametab', 'Rename')}${btn('sortstash', 'Sort')}</div>`);
}

export function charPanel(ui, G) {
  const h = G.hero, S = G.S, c = CLASSES[h.cls], r = (k, v, cls = '') => `<div class="kv ${cls}"><span>${k}</span><b>${v}</b></div>`;
  const desc = { might: 'Melee damage, heavy gear', reflex: 'Gun damage, crit, armour', vitality: 'Life', focus: 'Energy, skill and machine damage' };
  const attrs = ATTRS.map((k) => `<div class="attr"><div><b>${k}</b><small>${desc[k]}</small></div><strong class="${S[k] > h.attrs[k] ? 'up' : ''}">${S[k]}</strong>${h.attrPoints ? `<button class="plus" data-nav data-act="attr" data-k="${k}" aria-label="Add ${k}">+</button>${ui.touch && h.attrPoints > 4 ? `<button class="plus" data-act="t-five" data-k="${k}" aria-label="Add 5 ${k}">+5</button>` : ''}` : ''}</div>`).join('');
  const w = S.weapon, g = (k) => S[k] || 0;
  return panel('left who', esc(h.name), `<div class="scroll">
    <div class="kv wide"><span>Level ${h.level} ${c.name}${h.hardcore ? ' · Hardcore' : ''}</span><b>${h.level >= MAX_LEVEL ? 'The highest there is' : `${h.xp.toLocaleString()} / ${xpFor(h.level).toLocaleString()} XP`}</b></div>
    <div>${h.attrPoints ? `<div class="points">${h.attrPoints} attribute point${h.attrPoints > 1 ? 's' : ''} to spend${ui.touch ? '' : ` <small>${ui.pad ? cap('X') : 'Right click'} adds 5</small>`}</div>` : ''}${attrs}</div>
    <div><div class="cols"><div>${r('Damage', (w.hands || [w]).map((q) => `${Math.round(q.min)}-${Math.round(q.max)}`).join(' · ') + (w.pellets > 1 ? ` ×${w.pellets}` : ''))}${r('Attacks / sec', w.speed.toFixed(2))}${r('Weapon DPS', S.dps)}${r('Critical', `${S.crit.toFixed(0)}% ×${S.critMult.toFixed(1)}`)}${r('Skill damage', `+${Math.round((S.spellMult - 1) * 100)}%`)}${r('Machine damage', `+${Math.round((S.minionMult - 1) * 100)}%`)}${r('Cast speed', `+${g('fcr')}%`)}${r('Life stolen', `${g('lifeSteal')}%`)}${r('Pierce chance', `${g('pierce')}%`)}</div>
    <div>${r('Life', S.maxLife)}${r('Energy', S.maxEnergy)}${r('Armour', S.armour)}${r('Block', `${S.block}%`)}${r('Move speed', `+${g('move')}%`)}${r('Rare tech', `+${g('mf')}%`)}${r('Credits', `+${g('cf')}%`)}${r('Life / sec', S.lifeRegen.toFixed(1))}${r('Cold slows you', `${(1.5 * (1 - Math.max(0, S.res.cryo) / 100)).toFixed(1)}s`)}</div></div>
    <div class="res"><span class="heat">Heat <b>${S.res.heat}%</b></span><span class="cryo">Cryo <b>${S.res.cryo}%</b></span><span class="volt">Volt <b>${S.res.volt}%</b></span><span class="toxin">Toxin <b>${S.res.toxin}%</b></span></div>
    <div class="kv dimrow"><span>Kills ${h.kills.toLocaleString()}</span><span>Deaths ${h.deaths}</span><span>Uniques found ${h.found.unique}</span><span>Set items ${h.found.set}</span></div></div></div>`);
}

export function skillsPanel(ui, G) {
  const h = G.hero, c = CLASSES[h.cls], all = classSkills(h.cls);
  const cols = c.branches.map((b, i) => `<div class="branch"><h3>${b}</h3>${all.filter((s) => s.branch === i).map((s) => {
    const pts = h.skills[s.id] || 0, lock = skillLock(h, s.id), slot = h.slots.indexOf(s.id), eff = G.S.skill(s.id);
    return `${s.req ? `<i class="link ${h.skills[s.req] ? 'on' : ''}"></i>` : ''}<div class="sk"><button class="skill ${pts ? 'known' : ''} ${lock ? '' : 'can'}" data-nav data-act="learn" data-id="${s.id}">${glyph(s.icon, s.el)}<span class="lvl ${eff > pts ? 'up' : ''}">${pts}${eff > pts ? `<i>+${eff - pts}</i>` : ''}</span>${slot > 0 ? `<span class="key">${slotNames(ui)[slot]}</span>` : ''}</button><div class="sname">${s.name.replace('kth', 'k&shy;th')}</div>${s.soon ? '<span class="ver soon">Not ready yet</span>' : version(ui, h, s.id)}</div>`;
  }).join('')}</div>`).join(''), wait = picksOf(h);
  return panel('left', 'Skills', `<div class="tops"><div class="points ${h.skillPoints ? '' : 'none'}">${h.skillPoints} skill point${h.skillPoints === 1 ? '' : 's'} to spend</div>${wait.length ? `<button class="points choose" data-nav data-act="form" data-id="${wait[0]}">${wait.length > 1 ? `${wait.length} skills can work in a new way` : `${SKILLS[wait[0]].name} can work in a new way`}. Choose how</button>` : ''}</div><div class="tree">${cols}</div>${ui.touch ? '' : `<div class="note center">${ui.pad ? `${cap('A')} learn · ${cap('X')} assign to a button` : 'Click to learn · Right click or 1-4 to assign'}</div>`}`);
}
/** Under a skill's name: the version you chose, or that there is one to choose. */
function version(ui, h, id) {
  const f = formOf(h, id), q = f && FORMS[id][f - 1], wait = canPick(h, id); if (!f && !wait) return ''; const inner = f ? `${sign(q.sign)}${q.name}` : 'Choose', cls = `ver ${wait ? 'wait' : ''}`;
  return ui.touch ? `<span class="${cls}">${inner}</span>` : `<button class="${cls}" data-nav data-act="form" data-id="${id}">${inner}</button>`;
}
/** The two versions side by side, with what each does in a sentence and its numbers below. */
export function formPicker(ui, G) {
  const id = ui.bind, h = G.hero, now = formOf(h, id), free = G.level.town && !G.duel, l = G.S.skill(id), s = SKILLS[id];
  const cards = FORMS[id].map((q, i) => { const k = skillIn(id, i + 1), on = now === i + 1, off = !on && now && !free; return `<button class="form ${on ? 'on' : ''}" data-nav data-act="formset" data-id="${id}" data-i="${i + 1}" ${on || off ? 'aria-disabled="true"' : ''}><span class="top"><i>${sign(q.sign)}</i><b>${q.name}</b></span><span class="what">${esc(q.desc)}</span><span class="nums">${k.info(l, G.S).map((t) => `<small>${esc(t)}</small>`).join('')}${s.cost(l) ? `<small>Energy: ${Math.round(k.cost(l))}${recharge(k, G.S) ? `. Recharges in ${Math.round(recharge(k, G.S) * 10) / 10} seconds` : ''}</small>` : ''}</span><em>${on ? 'You use this one' : off ? 'Change it in town' : now ? 'Change to this' : 'Choose'}</em></button>`; }).join('');
  return `<div class="modal forms"><div class="fh">${glyph(s.icon, s.el)}<div><h2>${s.name}</h2><p>${now ? 'It works in one of two ways.' : 'You know it well enough to make it your own. Pick one of two ways it can work.'}</p></div></div><div class="pair ${ui.settling ? 'fresh' : ''}">${cards}</div><div class="row"><span class="note">${now && !free ? 'You can change it in town. It costs nothing.' : 'You can change your mind in town at any time. It costs nothing.'}</span>${btn('bindcancel', now ? 'Close' : 'Not now')}</div></div>`;
}
export function skillTip(ui, G, id) {
  const s = G.S.sk(id), h = G.hero, q = s.form, two = FORMS[id], ways = two && !q ? `<div class="t-hint">${canPick(h, id) ? (ui.touch ? 'Ready: choose one' : `Ready: ${ui.pad ? `press ${cap('A')}` : 'click'} to choose one`) : `At ${FORM_AT} points${G.S.skillBonus ? ' of your own' : ''} you choose one${G.S.skillBonus ? `. You have ${h.skills[id] || 0}, and levels from gear do not count` : ''}`}</div>${two.map((v) => `<div class="t-way">${sign(v.sign)}<span><b>${v.name}</b> ${esc(v.desc)}</span></div>`).join('')}` : '', pts = h.skills[id] || 0, l = pts ? G.S.skill(id) : 0, bonus = G.S.extra(id), hit = s.type === 'passive' ? 0 : Math.round((G.S.boost(id) - 1) * 100), lock = skillLock(h, id);
  if (s.soon) return `<div class="card"><div style="color:#ffe0a0">${s.name}</div><div class="t-flavour">${esc(s.desc)}</div><div class="t-bad">Not ready yet</div></div>`;
  const out = G.pets.filter((t) => t.kind === id && t.life > 0).length, block = (lv, t, later) => `<div class="t-hint">${t}</div>${s.info(lv, G.S).map((x, i) => `<div class="${later ? 't-dim' : 't-stat'}">${esc(x)}${!later && !i && out && /^Up to/.test(x) ? `, ${out} out now` : ''}</div>`).join('')}${hit && !later ? `<div class="t-stat">+${hit}% damage on top, from your gear</div>` : ''}${s.type === 'passive' ? '' : `<div class="t-dim">Energy: ${Math.round(s.cost(lv))}</div>${s.setup ? `<div class="t-dim">Takes ${Math.round(setupTime(s, G.S) * 10) / 10} seconds to set up, standing still</div>` : ''}${s.cd ? `<div class="t-dim">Recharges in ${Math.round(recharge(s, G.S) * 10) / 10} seconds</div>` : ''}`}`;
  return `<div class="card"><div style="color:#ffe0a0">${s.name}</div><div class="t-dim">${s.type === 'passive' ? 'Passive' : s.needs === 'gun' ? 'Needs a gun' : s.needs === 'melee' ? 'Needs a melee weapon' : 'Active'}</div>${q ? `<div class="t-way on">${sign(q.sign)}<span><b>${q.name}</b> ${esc(q.desc)}</span></div>` : `<div class="t-flavour">${esc(s.desc)}</div>`}${l ? block(l, `Level ${l}${bonus ? ` (${pts} + ${bonus})` : ''}`) : ''}${pts < s.max ? block((pts ? l : bonus) + 1, pts ? 'With one more point' : 'With your first point', pts > 0) : ''}${ways}${lock ? `<div class="t-bad">${lock}</div>` : ''}</div>`;
}

// ---------- town ----------
/** Somebody in town telling you their story, a page at a time. */
export function talePanel({ tale: { pages, at, o, list, last: heard = 0 } }) {
  const face = '<div class="sitter"><canvas data-portrait="folk" width="432" height="240"></canvas></div>';
  if (at < 0) return panel('left tale', esc(o.name), `${face}<h3 class="sec">Hear it again</h3><div class="chapters">${list.map((c, i) => btn('chapter', esc(c.title), { d: { i, ...(i === heard ? { first: 1 } : {}) } })).join('')}</div><div class="row end">${btn('told', 'Done', { cls: 'primary' })}</div>`, esc(o.title));
  const { title, text } = pages[at], last = at === pages.length - 1;
  return panel('left tale', esc(o.name), `${face}<h3 class="sec">${esc(title)}</h3><p class="tell">${esc(text)}</p><div class="row">${btn('page', 'Back', { d: { d: -1 }, off: !at && !list.length })}<span class="dots" aria-label="Page ${at + 1} of ${pages.length}">${pages.map((_, i) => `<i class="${i === at ? 'on' : ''}"></i>`).join('')}</span>${btn('page', last ? 'Done' : 'Next', { d: { d: 1, first: 1 }, cls: 'primary' })}</div>`, esc(o.title));
}
/** Puts the Story button at the top of somebody's panel. */
/** Who takes credits. What you have is at the top of their panel, unless your bag is open next to it and says so already. */
export const PAID = ['quartermaster', 'medic', 'broker', 'stash', 'wick', 'brannigan', 'pom', 'quill'];
export const withPurse = (html, h) => html.replace('<button class="x"', `<span class="cr purse" title="Your credits">${h.credits.toLocaleString()} cr</span><button class="x"`);
export const withStory = (html) => html.replace('<button class="x"', `${btn('retell', 'Story', { cls: 'retell' })}<button class="x"`);
export function shopPanel(ui, G) { return panel('left', 'Voss', `<p class="say">${ui.line}</p>${gridHtml(G, 'shop', ui.shop)}<div class="row"><span class="note">${ui.pad ? `${cap('A')} buy · ${cap('X')} sells from your bag` : 'Click to buy · Right click your bag to sell'}</span></div>`, 'Quartermaster'); }

export const SUPPLIES = { stim: ['', '', 18, 'stims'], cell: ['', '', 15, 'cells'], scan: ['Scan Charge', 'Reveals one unscanned item in the field', 20, 'scans'], beacon: ['Recall Beacon', 'Opens a way to town and back', 35, 'beacons'] };
export const supplyPrice = (h, k, grade = 1) => Math.round(SUPPLIES[k][2] * (1 + (h.level - 1) * 0.09) * (GRADES[k]?.[grade - 1].price || 1));
export const supplyCap = (G, k) => ({ stim: G.S.stimCap, cell: G.S.stimCap, scan: 20, beacon: 10 })[k];
export function medicPanel(ui, G) {
  const h = G.hero, sold = soldGrade(h, G.run), rows = Object.entries(SUPPLIES).map(([k, [n, d, , key]]) => { const cap = supplyCap(G, k), graded = GRADES[k], better = graded && sold > h.grades[k], full = h[key] >= cap, p = supplyPrice(h, k, sold); return `<div class="offer"><div><b>${graded ? gradeName(k, sold) : n}</b><small>${graded ? gradeText(k, sold) : d}${better ? '. One of these brings all of yours up to the same' : ''}</small></div><span class="have">${h[key]}/${cap}</span>${btn('supply', full && !better ? 'Full' : `${p} cr`, { d: { k }, off: (full && !better) || h.credits < p })}</div>`; }).join('');
  const cost = resetCost(h);
  return panel('left pairs', 'Doc Imre', `<p class="say">${ui.line}</p>${rows}<div class="offer all"><div><b>Fill Everything</b><small>Tops up stims and cells, all of the best grade</small></div>${btn('fill', `${ui.fillCost(G)} cr`, { off: !ui.fillCost(G) || h.credits < 1 })}</div>
    <div class="offer"><div><b>Neural Reset</b><small>Refunds every skill and attribute point${cost ? '' : '. The first one is free: a Hewer’s skills work differently now'}</small></div>${btn('respec', ui.confirm === 'respec' ? 'Sure?' : cost ? `${cost} cr` : 'Free', { off: h.credits < cost })}</div>`, 'Medic');
}
/** The kinds of item each class gets the most from. Anybody can wear a helmet or body armour. */
const SUITS = { marine: [...['pistol', 'rifle', 'shotgun', 'blade', 'hammer'], 'shield'], psion: ['focus', 'relay', 'shield'], engineer: ['tool', 'relay', 'shield'], miner: ['pick', 'blade', 'hammer', 'shield'] };
const CODEX = [['you', 'For You', (p, h) => p.types.some((t) => [...SUITS[h.cls], 'helm', 'chest'].includes(t))], ['weapon', 'Weapons', (p) => p.types.some((t) => BASES[`${t}1`].slot === 'weapon')], ['offhand', 'Off-Hand', (p) => p.types.some((t) => BASES[`${t}1`].slot === 'offhand')], ['armour', 'Armour', (p) => p.types.some((t) => t === 'helm' || t === 'chest')], ['epic', 'Epic', (p) => p.epic], ['all', 'All', () => true]];
/** Everything you own: worn, carried or put away. */
export const owned = (h) => [...h.inv.items.map((e) => e.it), ...tabsOf(h).flatMap((g) => g.items.map((e) => e.it)), ...Object.values(h.equip), ...Object.values(h.alt || {}), h.held].filter(Boolean);
/** The chips you own, { id: how many }. */
export const chipsOf = (h) => { const n = {}; for (const it of owned(h)) if (it.chip) n[it.chip] = (n[it.chip] || 0) + 1; for (const [id, k] of Object.entries(stashFor(h).chips || {})) n[id] = (n[id] || 0) + k; return n; };
export function codexPanel(ui, G) {
  const h = G.hero, lvl = h.level, un = h.inv.items.filter((e) => !e.it.known).length + [...Object.values(h.equip), ...Object.values(h.alt || {})].filter((i) => i && !i.known).length;
  const have = chipsOf(h), plain = owned(h).map((it) => [it, openTo(it)]).filter(([, l]) => l.length), tab = CODEX.find((c) => c[0] === ui.codex) || CODEX[0], topOf = (p) => Math.max(...p.chips.map((c) => CHIP[c].lvl));
  const all = PROTOCOLS.filter((p) => tab[2](p, h) && !p.types.every((t) => barred(h.cls, t))).map((p) => { const home = plain.filter(([, l]) => l.includes(p)).sort((a, b) => b[0].chips.length - a[0].chips.length || b[0].ilvl - a[0].ilvl)[0]?.[0], left = { ...have }, got = p.chips.map((c, i) => (home && i < home.chips.length ? true : left[c] > 0 && left[c]-- > 0)), top = topOf(p), full = got.every(Boolean); return { p, home, got, top, full, rank: full ? (home ? 0 : 1) : 2 }; }).sort((a, b) => a.rank - b.rank || a.top - b.top);
  const open = all.filter((q) => q.top <= lvl + 7 || q.full || tab[0] === 'epic'), shut = all.filter((q) => !open.includes(q)), rows = open.map(({ p, home, got, full }) => `<div class="proto ${full ? 'ready' : ''} ${p.epic ? 'epic' : ''}" data-nav data-act="none" tabindex="-1"><div class="ph"><b>${p.name}</b><span>${p.chips.map((c, i) => `<i class="chip ${got[i] ? 'got' : ''}">${c}</i>`).join('')}</span></div><small>${p.where}, ${ui.touch ? '' : 'exactly '}${p.chips.length} sockets</small>${full ? `<small class="can">${home ? `You have the chips, and your ${esc(itemName(home))} would take it` : `You have the chips. You need a plain item with ${p.chips.length} sockets`}</small>` : ''}${powersOf(p).map((k) => `<small class="does">${fmtKnack(k)}</small>`).join('')}<small class="stats">${[...(p.procs || []).map(fmtProc), ...Object.entries(p.stats).map(([k, v]) => fmtStat(k, v))].join(' · ')}</small></div>`).join('');
  const tabs = `<div class="stabs wide">${CODEX.map(([id, name]) => `<button data-nav data-act="codex" data-k="${id}" class="${id === tab[0] ? 'on' : ''}">${name}</button>`).join('')}</div>`, more = shut.length ? `<div class="note">${shut.length} more still encrypted. The next ${shut.filter((q) => q.top === shut[0].top).length > 1 ? 'ones open' : 'one opens'} at level ${shut[0].top - 7}.</div>` : '';
  return panel('left codex', 'Sable', `<p class="say">${ui.line}</p><div class="row">${btn('scanall', un ? `Scan ${un} item${un > 1 ? 's' : ''}, free` : 'Nothing to scan', { off: !un, cls: 'wide' })}</div><h3 class="sec">Protocols</h3><div class="note">Fill every socket of a plain item (not magic, rare, set or unique) with these chips, in this order. Bright chips are ones you own.</div>${tabs}<div class="scroll protos">${rows}${more}</div>`, 'Archivist');
}
export const gamblePrice = (h, type) => Math.round((55 + h.level * 24 + h.level ** 1.7 * 3) * (['implant', 'module'].includes(type) ? 1.7 : ['belt', 'gloves', 'boots', 'helm'].includes(type) ? 0.85 : 1.1));
const TYPE_LABEL = { focus: 'Psi Focus', tool: 'Engineer Tool', pick: 'Pick' };
export function brokerPanel(ui, G) {
  const h = G.hero, reel = ui.reel, wait = Boolean(h.crate), choose = wait && !reel?.spin, took = reel?.items[reel.took];
  const face = (it, i) => { const inner = `<img src="${itemUrl(it)}" alt=""><b>${esc(itemName(it))}</b>${choose && better(h, it) ? '<i class="up"></i>' : ''}`, on = `class="reel stop ${took ? (i === reel.took ? 'kept' : 'passed') : ''}" data-reel="${i}" style="--w:${itemColor(it)}"`; return choose ? `<button ${on} data-nav data-act="keep" data-i="${i}">${inner}</button>` : `<div ${on}>${inner}</div>`; };
  const reels = [0, 1, 2].map((i) => (reel?.items[i] && (!reel.spin || reel.shown[i]) ? face(reel.items[i], i) : reel && !reel.spin ? '' : `<div class="reel" data-reel="${i}"></div>`)).join('');
  const items = Object.keys(TYPE_WEIGHT).filter((t) => !barred(h.cls, t)).map((t) => { const p = gamblePrice(h, t); return `<button class="crate" data-nav data-act="gamble" data-t="${t}" ${h.credits < p || wait ? 'aria-disabled="true"' : ''}><img src="${itemUrl({ base: `${t}1`, rarity: 'normal' })}" alt=""><b>${TYPE_LABEL[t] || BASES[`${t}1`].type}</b><small>${p.toLocaleString()} cr</small></button>`; }).join('');
  const say = took ? `<b style="color:${itemColor(took)}">${esc(itemName(took))}</b> is in your bag` : choose ? '<b class="pick">Choose one to keep.</b> The others go back in the crate.' : reel?.spin ? '' : 'Pick a crate. There are three things in each, all at least magic, and you keep one.';
  return panel(`left market ${choose ? 'choose' : ''}`, 'Mr. Finch', `<p class="say">${ui.line}</p><div class="reels ${took ? 'done' : ''}" style="${took ? `--w:${itemColor(took)}` : ''}">${reels}</div><p class="won">${say}</p>${ui.touch && took ? `<div class="card prize">${linesHtml(itemLines(took, { level: h.level, attrs: G.S, setPieces: (id) => setPieces(h, id) }))}</div>` : ''}<div class="crates">${items}</div>`, 'Black Market');
}
/** The fight promoter: pick teammates, and see what they answer. */
export function duelPanel(ui, G) {
  const W = G.wait, team = [...(G.party?.team.values() || [])].sort((a, b) => a.seat - b.seat), where = (a) => (a.p.dead ? 'Down' : a.floor === ARENA ? 'In the arena' : a.floor > 0 ? `In the mine, ${nth(a.floor) ? floorLabel(a.floor) : `floor ${a.floor}`}` : 'In town');
  const row = (a) => { const wins = G.wins[a.seat] || 0, off = ui.sitOut.has(a.seat), say = W && (W.yes.includes(a.seat) ? '<b class="yes">Ready</b>' : W.no.includes(a.seat) ? '<b class="no">Said no</b>' : W.seats.includes(a.seat) ? 'Thinking' : ''), text = `<b style="color:${CLASSES[a.hero.cls].trim}">${esc(a.hero.name)}</b><small>Level ${a.hero.level} ${CLASSES[a.hero.cls].name} · ${where(a)}${wins ? ` · ${wins} win${wins > 1 ? 's' : ''}` : ''}</small>`;
    return W ? `<div class="offer"><div>${text}</div><span class="have">${say}</span></div>` : btn('pick', `<i class="tick">${off ? '' : '✓'}</i><span>${text}</span>`, { d: { i: a.seat }, cls: `wide left-t rival ${off ? '' : 'sel'}` }); };
  const on = team.filter((a) => !ui.sitOut.has(a.seat)).length, mine = G.wins[G.me] || 0;
  return panel('left', 'Mags Haymaker', `<p class="say">${ui.line}</p>${team.length ? `<div class="scroll">${team.map(row).join('')}</div>` : '<p class="note">There is nobody here to fight. Teammates can join from the menu.</p>'}<div class="row">${W ? btn('daroff', 'Call it off', { cls: 'wide', off: W.yes[0] !== G.me }) : btn('dare', on > 1 ? `Challenge ${on} players` : 'Challenge', { cls: 'wide', off: !on })}</div><div class="note">The last one standing wins. Nobody loses gear or credits, the supplies you use come back, and Hardcore characters live to fight again.${mine ? ` You have ${mine} win${mine > 1 ? 's' : ''} so far.` : ''}</div>`, 'Fight Promoter');
}
export function fabPanel(ui, G) {
  const n = {}, far = {}, count = (g, to) => { for (const { it } of g.items) if (it.chip) to[it.chip] = (to[it.chip] || 0) + 1; }; for (const g of [G.hero.inv, ...tabsOf(G.hero)]) { count(g, n); if (g !== G.hero.inv) count(g, far); } for (const [id, k] of Object.entries(stashFor(G.hero).chips || {})) { n[id] = (n[id] || 0) + k; far[id] = (far[id] || 0) + k; }
  const ready = (ui.fusable ||= CHIPS.filter((c) => n[c.id] >= 3).map((c) => c.id)); // these come first on a phone, and stay there while it is open, so that a second tap never lands on another kind
  const where = (id) => (!far[id] ? '' : far[id] === n[id] ? `, ${n[id] > 1 ? 'all ' : ''}in your stash` : `, ${far[id]} in your stash`);
  const rows = CHIPS.slice(0, -1).map((c, i) => [c, i]).sort(([a], [b]) => (ui.touch ? ready.includes(b.id) - ready.includes(a.id) : 0)).map(([c, i]) => `<div class="offer ${n[c.id] ? '' : 'faint'}"><div><b class="chipname">3 × ${c.id}</b><small>You have ${n[c.id] || 0}${where(c.id)}</small></div><span class="have">makes ${CHIPS[i + 1].id}</span>${btn('fuse', 'Fuse', { d: { id: c.id }, off: (n[c.id] || 0) < 3 })}</div>`).join('');
  return panel('left pairs fab', 'Fabricator', `<p class="say">Three matching chips fuse into the next one up. The ones in your stash count too.</p><div class="scroll">${rows}</div>`);
}
// The people you rescue. Each has one thing to offer
export function surveyPanel(ui, G) {
  const h = G.hero, p = surveyPrice(h), on = h.survey === G.run.seed;
  return panel('left', 'Wick', `<p class="say">${ui.line}</p><div class="offer"><div><b>Survey This Mine</b><small>Marks every hidden room on your map, on every floor</small></div>${btn('survey', on ? 'Marked' : `${p} cr`, { off: on || h.credits < p })}</div><div class="note"><b style="color:#c98bff">Violet</b> is a hidden room. Shoot or hit the cracked wall to get in.</div>`, 'Surveyor');
}
export function mealPanel(ui, G) {
  const h = G.hero, p = mealPrice(h), had = h.meal?.seed === shiftOf(G.run) ? h.meal.id : null;
  const rows = Object.entries(MEALS).map(([k, m]) => `<div class="offer"><div><b>${m.name}</b><small>${m.desc}</small><small class="stats">${Object.entries(m.stats).map(([s, v]) => fmtStat(s, v)).join(' · ')}</small></div>${btn('meal', had === k ? 'Eaten' : `${p} cr`, { d: { k }, off: had === k || h.credits < p })}</div>`).join('');
  return panel('left', 'Auntie Pom', `<p class="say">${ui.line}</p>${rows}<div class="note">One meal at a time. It lasts until you die or the shift ends.</div>`, 'Canteen Cook');
}
/** What Brannigan or Quill can work on: what you wear first, then your bag. */
export function workable(G, who) { const h = G.hero, ok = who === 'brannigan' ? canDrill : canReroll; return [...Object.values(h.equip), ...Object.values(h.alt || {}), ...h.inv.items.map((e) => e.it)].filter((it) => it && ok(it)); }
function workPanel(ui, G, { who, title, sub, verb, price, empty, note }) {
  const h = G.hero, list = workable(G, who), it = ui.pick, on = list.includes(it), worn = [...Object.values(h.equip), ...Object.values(h.alt || {})];
  const rows = list.map((q, i) => btn('choose', `<img src="${itemUrl(q)}" alt=""><span><b style="color:${itemColor(q)}">${esc(itemName(q))}</b><small>${worn.includes(q) ? 'Worn' : 'In your bag'}${q.sockets ? ` · ${q.sockets} socket${q.sockets > 1 ? 's' : ''}` : ''}</small></span>`, { d: { i }, cls: `wide left-t pick ${q === it ? 'sel' : ''}` })).join('');
  const card = it ? `<div class="card work">${linesHtml(itemLines(it, { level: h.level, attrs: G.S, setPieces: (id) => setPieces(h, id) }))}</div><div class="row">${btn('work', on ? `${verb} for ${price(it).toLocaleString()} cr` : 'Nothing more to do', { cls: 'wide', off: !on || h.credits < price(it) })}</div>` : list.length ? `<div class="note center">${note}</div>` : '';
  return panel('left works', title, `<p class="say">${ui.line}</p>${list.length ? `<div class="scroll picks ${it ? 'few' : ''}">${rows}</div>` : `<p class="note">${empty}</p>`}${card}`, sub);
}
export const drillPanel = (ui, G) => workPanel(ui, G, { who: 'brannigan', title: 'Brannigan', sub: 'Driller', verb: 'Drill a socket', price: drillPrice, empty: 'Bring something with room for a socket. Plain weapons, armour, helmets and shields are best.', note: 'Plain items can be filled with sockets. Anything better has room for one.' });
export const rerollPanel = (ui, G) => workPanel(ui, G, { who: 'quill', title: 'Quill', sub: 'Tinkerer', verb: 'Roll new stats', price: rerollPrice, empty: 'Bring a scanned magic or rare item with no chips in it.', note: 'The item stays the same. All its stats are rolled again, for better or worse.' });
/** Your records, for the notice board. */
function records(G) {
  const h = G.hero, d = h.daily, today = dayKey(), rows = [];
  if (d?.best) rows.push(`<div class="offer"><div><b>Daily shift, ${dayName(d.day)}</b><small>${clockText(d.best.secs)}, ${howDone(d.best)}</small></div>${btn('boast', 'Copy')}</div>`);
  if (d?.day !== today || !d.best) rows.push(`<div class="note"><b>Daily shift, ${dayName(today)}</b>. No time yet. Dot can start you on it.</div>`);
  if (h.deep) rows.push(`<div class="note"><b>Overtime</b>, deepest quota met: <b style="color:#ffcf8a">Overtime ${h.deep}</b></div>`);
  return `<h3 class="sec">Records</h3>${rows.join('')}`;
}
/** Who is still down there, for the notice board. */
function missing(G) {
  const h = G.hero, near = sought(h, shiftOf(G.run)), gone = Object.keys(FOLK).filter((k) => !h.folk.includes(k)), quiet = gone.filter((k) => !near.includes(k)); if (!gone.length) return '';
  return `<h3 class="sec">Missing</h3>${near.map((k) => `<div class="note"><b>${FOLK[k].name}</b>, ${FOLK[k].title}. <span class="heard">Knocking heard on floor ${FOLK[k].floor}</span></div>`).join('')}${quiet.length ? `<div class="note"><b>${quiet.map((k) => FOLK[k].name).join(', ').replace(/, (?=[^,]*$)/, ' and ')}</b>. No word yet</div>` : ''}`;
}
/** The notice board in town: who has the award, where it is, and what beating it is worth. */
export function boardPanel(ui, G) {
  const h = G.hero, s = h.star, past = h.fired ? `<div class="note center">Let go so far: ${h.fired}</div>` : '', top = (pic) => `<div class="award ${pic ? '' : 'empty'}"><b>${TITLE}</b><div>${pic || '<span>Vacant</span>'}</div></div>`;
  if (!s) return panel('left board', 'Staff Notices', `<div>${top('')}<p class="note center">${h.hardcore ? 'Hardcore characters only die once, so nobody ever gets to claim this.' : 'Whatever kills you next gets the job. It will have a new power, and it will be waiting in your next mine.'}</p>${past}</div><div class="scroll">${records(G)}${missing(G)}</div>`);
  const next = s.seed === shiftOf(G.run), off = !next && G.bare, odds = STAR.named[s.floor], place = `floor ${s.floor}, ${FLOOR_NAMES[s.floor]}`;
  return panel('left board', 'Staff Notices', `<div>${top('<canvas data-portrait="star" width="300" height="300"></canvas>')}<div class="holder"><b>${esc(s.name)}</b><small>${MONSTERS[s.key].name}</small><p class="say">“${WHY[s.key]}”</p></div></div><div class="scroll">
    <div class="note"><b>${next ? 'Starts next shift' : off ? 'Has the day off' : 'On duty'}</b> ${off ? `and is back on ${place}, on your next ordinary shift` : next ? `on ${place}. Killing it before then will not stop the paperwork.` : `on ${place}`}</div>
    ${s.mods.map((k) => `<div class="note"><b style="color:${ELITE_MODS[k].color}">${ELITE_MODS[k].name}</b> ${ELITE_MODS[k].desc}${k === s.gain ? ' <i class="fresh">New</i>' : ''}</div>`).join('')}
    <div class="note"><b style="color:#ffe45c">Beat it for</b> ${[s.lost ? `your ${s.lost.toLocaleString()} credits back` : '', 'a good chip', odds < 1 ? `a rare item (${odds * 100}% of the time a set or unique one)` : 'a set or unique item'].filter(Boolean).join(', ').replace(/, (?=[^,]*$)/, ' and ')}</div>${records(G)}${missing(G)}</div>${past}`);
}
export function bindPicker(ui, G) {
  const s = SKILLS[ui.bind];
  return `<div class="modal small"><h2>Assign ${s.name}</h2><div class="binds">${slotNames(ui).map((k, i) => { const cur = G.hero.slots[i]; return `<button class="bindbtn" data-nav data-act="bindto" data-i="${i}"><em>${k}</em>${cur ? glyph(SKILLS[cur].icon, SKILLS[cur].el, cur === 'attack' ? G.S.weapon.type : '') : ''}<small>${cur ? SKILLS[cur].name : 'Empty'}</small></button>`; }).join('')}</div>${btn('bindcancel', 'Cancel')}</div>`;
}
