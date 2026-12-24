// HTML for each panel. Anything clickable has data-act, and data-nav lets the pad reach it.
import { RULES } from '../data/rules.js';
import { JOBS, PAY, BIG, finished, jobFloors, jobDesc } from '../data/contracts.js';
import { CLASSES, SKILLS, classSkills, RESPEC_COST } from '../data/classes.js';
import { SLOT_NAME, TYPE_WEIGHT, BASES } from '../data/bases.js';
import { CHIPS, CHIP, PROTOCOLS } from '../data/named.js';
import { TIER_NAMES, floorLevel, MONSTERS, ELITE_MODS } from '../data/monsters.js';
import { STAR, TITLE, WHY } from '../data/star.js';
import { fmtStat, fmtProc } from '../data/stats.js';
import { baseOf, itemColor, itemName, itemLines, canReroll, rerollPrice, canDrill, drillPrice } from '../game/items.js';
import { FOLK, MEALS, mealPrice, surveyPrice } from '../data/folk.js';
import { sought } from '../game/folk.js';
import { xpFor, skillLock, equipProblem, setPieces, filledBy, ATTRS } from '../game/hero.js';
import { FLOOR_NAMES, FLOORS, ZONES, ARENA, FIRST, nth, floorLabel } from '../data/depth.js';
import { OVER, rulesOn } from '../data/overtime.js';
import { dayKey, dayName, dailyShift, clockText, howDone } from '../data/daily.js';
import { itemUrl, glyph, CELL } from '../render/icons.js';
import { slotNames } from './controls.js';
import { esc, linesHtml } from './tooltip.js';

const btn = (act, label, o = {}) => `<button class="btn ${o.cls || ''}" data-nav data-act="${act}" ${Object.entries(o.d || {}).map(([k, v]) => `data-${k}="${v}"`).join(' ')} ${o.off ? 'aria-disabled="true"' : ''}>${label}</button>`;
const panel = (side, title, body, sub = '') => `<section class="panel ${side}"><header><h2>${title}</h2>${sub ? `<span class="sub">${sub}</span>` : ''}<button class="x" data-act="close" aria-label="Close">×</button></header>${body}</section>`;

const itemDiv = (it, x, y, bad, w = 0, h = 0) => {
  const b = baseOf(it), bw = b.w * CELL, bh = b.h * CELL;
  const ox = w ? (w - bw) / 2 : 0, oy = h ? (h - bh) / 2 : 0;
  return `<div class="it r-${it.chip ? 'chip' : it.protocol ? 'protocol' : it.rarity} ${it.known ? '' : 'unknown'} ${bad ? 'cant' : ''}" style="left:${x + ox}px;top:${y + oy}px;width:${bw}px;height:${bh}px;background-image:url(${itemUrl(it)})">${it.sockets ? `<i class="sock">${Array.from({ length: it.sockets }, (_, i) => `<b class="${it.chips[i] ? 'on' : ''}"></b>`).join('')}</i>` : ''}</div>`;
};
export function gridHtml(G, name, grid) {
  let cells = '';
  for (let y = 0; y < grid.h; y++) for (let x = 0; x < grid.w; x++) cells += `<div class="cell" data-nav data-act="cell" data-c="${name}" data-x="${x}" data-y="${y}" style="left:${x * CELL}px;top:${y * CELL}px"></div>`;
  const items = grid.items.map((e) => itemDiv(e.it, e.x * CELL, e.y * CELL, !e.it.chip && e.it.known && equipProblem(G.hero, G.S, e.it))).join('');
  return `<div class="grid" data-grid="${name}" style="width:${grid.w * CELL}px;height:${grid.h * CELL}px">${items}${cells}<div class="ghost"></div><div class="mark"></div></div>`;
}

const DOLL = { helm: [160, 0, 80, 80], implant: [252, 36, 44, 44], weapon: [18, 28, 80, 120], chest: [160, 88, 80, 120], offhand: [302, 28, 80, 120], gloves: [18, 164, 80, 80], module1: [110, 210, 44, 44], belt: [160, 216, 80, 40], module2: [246, 210, 44, 44], boots: [302, 164, 80, 80] };
export function invPanel(ui, G) {
  const h = G.hero, doll = Object.entries(DOLL).map(([s, [x, y, w, hh]]) => { const from = filledBy(h, s), it = h.equip[from]; return `<div class="slot ${from === s ? '' : 'twin'}" data-nav data-act="slot" data-s="${s}" style="left:${x}px;top:${y}px;width:${w}px;height:${hh}px">${it ? '' : `<span>${SLOT_NAME[s]}</span>`}${it ? itemDiv(it, 0, 0, false, w, hh) : ''}</div>`; }).join('');
  const sets = [18, 302].map((x) => `<div class="sets" style="left:${x}px">${['I', 'II'].map((n, i) => `<button data-nav data-act="set" data-i="${i}" data-s="${x}" class="${Boolean(i) === Boolean(h.set2) ? 'on' : ''}" aria-label="Weapon set ${i + 1}" title="Weapon set ${i + 1} (${ui.pad ? 'click the right stick' : 'X'} swaps)">${n}</button>`).join('')}</div>`).join('') + `<div class="swaps">${ui.pad ? 'RS' : 'X'} swaps</div>`;
  return panel('right', 'Inventory', `<div class="doll">${doll}${sets}</div>${gridHtml(G, 'inv', h.inv)}
    <div class="row money"><span class="cr">${h.credits.toLocaleString()} cr</span><span title="Scan charges">Scans <b>${h.scans}</b></span><span title="Recall beacons">Beacons <b>${h.beacons}</b></span>${btn('sort', ui.pad ? 'Sort (Y)' : 'Sort')}</div>`);
}
export function stashPanel(ui, G) { return panel('left', 'Stash Locker', `${gridHtml(G, 'stash', ui.stash)}<div class="row"><span class="note">Shared by all your ${G.hero.hardcore ? 'Hardcore' : 'normal'} characters</span>${btn('sortstash', 'Sort')}</div>`); }

export function charPanel(ui, G) {
  const h = G.hero, S = G.S, c = CLASSES[h.cls], r = (k, v, cls = '') => `<div class="kv ${cls}"><span>${k}</span><b>${v}</b></div>`;
  const desc = { might: 'Melee damage, heavy gear', reflex: 'Gun damage, crit, armour', vitality: 'Life', focus: 'Energy, skill and machine damage' };
  const attrs = ATTRS.map((k) => `<div class="attr"><div><b>${k}</b><small>${desc[k]}</small></div><strong class="${S[k] > h.attrs[k] ? 'up' : ''}">${S[k]}</strong>${h.attrPoints ? `<button class="plus" data-nav data-act="attr" data-k="${k}" aria-label="Add ${k}">+</button>` : ''}</div>`).join('');
  const w = S.weapon, g = (k) => S[k] || 0;
  return panel('left', esc(h.name), `<div class="scroll">
    <div class="kv wide"><span>Level ${h.level} ${c.name}${h.hardcore ? ' · Hardcore' : ''}</span><b>${h.xp.toLocaleString()} / ${xpFor(h.level).toLocaleString()} XP</b></div>
    ${h.attrPoints ? `<div class="points">${h.attrPoints} attribute point${h.attrPoints > 1 ? 's' : ''} to spend <small>${ui.pad ? 'X' : 'Right click'} adds 5</small></div>` : ''}${attrs}
    <div class="cols"><div>${r('Damage', `${Math.round(w.min)}-${Math.round(w.max)}${w.pellets > 1 ? ` ×${w.pellets}` : ''}`)}${r('Attacks / sec', w.speed.toFixed(2))}${r('Weapon DPS', S.dps)}${r('Critical', `${S.crit.toFixed(0)}% ×${S.critMult.toFixed(1)}`)}${r('Skill damage', `+${Math.round((S.spellMult - 1) * 100)}%`)}${r('Machine damage', `+${Math.round((S.minionMult - 1) * 100)}%`)}${r('Cast speed', `+${g('fcr')}%`)}${r('Life stolen', `${g('lifeSteal')}%`)}${r('Pierce chance', `${g('pierce')}%`)}</div>
    <div>${r('Life', S.maxLife)}${r('Energy', S.maxEnergy)}${r('Armour', S.armour)}${r('Block', `${S.block}%`)}${r('Move speed', `+${g('move')}%`)}${r('Rare tech', `+${g('mf')}%`)}${r('Credits', `+${g('cf')}%`)}${r('Life / sec', S.lifeRegen.toFixed(1))}${r('Cold slows you', `${(1.5 * (1 - Math.max(0, S.res.cryo) / 100)).toFixed(1)}s`)}</div></div>
    <div class="res"><span class="heat">Heat <b>${S.res.heat}%</b></span><span class="cryo">Cryo <b>${S.res.cryo}%</b></span><span class="volt">Volt <b>${S.res.volt}%</b></span><span class="toxin">Toxin <b>${S.res.toxin}%</b></span></div>
    <div class="kv dimrow"><span>Kills ${h.kills.toLocaleString()}</span><span>Deaths ${h.deaths}</span><span>Uniques found ${h.found.unique}</span><span>Set items ${h.found.set}</span></div></div>`);
}

export function skillsPanel(ui, G) {
  const h = G.hero, c = CLASSES[h.cls], all = classSkills(h.cls);
  const cols = c.branches.map((b, i) => `<div class="branch"><h3>${b}</h3>${all.filter((s) => s.branch === i).map((s) => {
    const pts = h.skills[s.id] || 0, lock = skillLock(h, s.id), slot = h.slots.indexOf(s.id), eff = G.S.skill(s.id);
    return `${s.req ? `<i class="link ${h.skills[s.req] ? 'on' : ''}"></i>` : ''}<button class="skill ${pts ? 'known' : ''} ${lock ? '' : 'can'}" data-nav data-act="learn" data-id="${s.id}">${glyph(s.icon, s.el)}<span class="lvl ${eff > pts ? 'up' : ''}">${eff || pts}</span>${slot > 0 ? `<span class="key">${slotNames(ui)[slot]}</span>` : ''}</button><div class="sname">${s.name}</div>`;
  }).join('')}</div>`).join('');
  return panel('left', 'Skills', `<div class="points ${h.skillPoints ? '' : 'none'}">${h.skillPoints} skill point${h.skillPoints === 1 ? '' : 's'} to spend</div><div class="tree">${cols}</div><div class="note center">${ui.pad ? 'A learn · X assign to a button' : 'Click to learn · Right click or 1-4 to assign'}</div>`);
}
export function skillTip(ui, G, id) {
  const s = SKILLS[id], h = G.hero, pts = h.skills[id] || 0, l = pts ? G.S.skill(id) : 0, bonus = G.S.skillBonus, lock = skillLock(h, id);
  const block = (lv, t) => `<div class="t-hint">${t}</div>${s.info(lv, G.S).map((x) => `<div class="t-stat">${esc(x)}</div>`).join('')}${s.type === 'passive' ? '' : `<div class="t-dim">Energy: ${Math.round(s.cost(lv))}</div>`}`;
  return `<div class="card"><div style="color:#ffe0a0">${s.name}</div><div class="t-dim">${s.type === 'passive' ? 'Passive' : s.needs === 'gun' ? 'Needs a gun' : s.needs === 'melee' ? 'Needs a melee weapon' : 'Active'}</div><div class="t-flavour">${esc(s.desc)}</div>${l ? block(l, `Level ${l}${bonus ? ` (${pts} + ${bonus})` : ''}`) : ''}${pts < s.max ? block((pts ? l : bonus) + 1, 'Next level') : ''}${lock ? `<div class="t-bad">${lock}</div>` : ''}</div>`;
}

// ---------- town ----------
export function shopPanel(ui, G) { return panel('left', 'Voss', `<p class="say">${ui.line}</p>${gridHtml(G, 'shop', ui.shop)}<div class="row"><span class="note">${ui.pad ? 'A buy · X sells from your bag' : 'Click to buy · Right click your bag to sell'}</span></div>`, 'Quartermaster'); }

export const SUPPLIES = { stim: ['Stim', 'Restores half your life over 2 seconds', 18, 'stims'], cell: ['Energy Cell', 'Restores half your energy', 15, 'cells'], scan: ['Scan Charge', 'Reveals one unscanned item in the field', 20, 'scans'], beacon: ['Recall Beacon', 'Opens a way to town and back', 35, 'beacons'] };
export const supplyPrice = (h, k) => Math.round(SUPPLIES[k][2] * (1 + (h.level - 1) * 0.09));
export const supplyCap = (G, k) => ({ stim: G.S.stimCap, cell: G.S.stimCap, scan: 20, beacon: 10 })[k];
export function medicPanel(ui, G) {
  const h = G.hero, rows = Object.entries(SUPPLIES).map(([k, [n, d, , key]]) => { const cap = supplyCap(G, k), full = h[key] >= cap, p = supplyPrice(h, k); return `<div class="offer"><div><b>${n}</b><small>${d}</small></div><span class="have">${h[key]}/${cap}</span>${btn('supply', full ? 'Full' : `${p} cr`, { d: { k }, off: full || h.credits < p })}</div>`; }).join('');
  const cost = RESPEC_COST(h.level);
  return panel('left', 'Doc Imre', `<p class="say">${ui.line}</p>${rows}<div class="offer"><div><b>Fill Everything</b><small>Tops up stims and cells</small></div>${btn('fill', `${ui.fillCost(G)} cr`, { off: !ui.fillCost(G) || h.credits < 1 })}</div>
    <div class="offer"><div><b>Neural Reset</b><small>Refunds every skill and attribute point</small></div>${btn('respec', ui.confirm === 'respec' ? 'Sure?' : `${cost} cr`, { off: h.credits < cost })}</div>`, 'Medic');
}
export function codexPanel(ui, G) {
  const un = G.hero.inv.items.filter((e) => !e.it.known).length + [...Object.values(G.hero.equip), ...Object.values(G.hero.alt || {})].filter((i) => i && !i.known).length, lvl = G.hero.level;
  const rows = PROTOCOLS.map((p) => { const top = Math.max(...p.chips.map((c) => CHIP[c].lvl)), known = top <= lvl + 7; return `<div class="proto ${known ? '' : 'hidden-p'}" data-nav data-act="none" tabindex="-1"><div class="ph"><b>${known ? p.name : 'Encrypted'}</b><span>${p.chips.map((c) => `<i class="chip">${known ? c : '???'}</i>`).join('')}</span></div>${known ? `<small>${p.where}, exactly ${p.chips.length} sockets</small><small class="stats">${[...Object.entries(p.stats).map(([k, v]) => fmtStat(k, v)), ...(p.procs || []).map(fmtProc)].join(' · ')}</small>` : `<small>Decrypts at level ${top - 7}</small>`}</div>`; }).join('');
  return panel('left', 'Sable', `<p class="say">${ui.line}</p><div class="row">${btn('scanall', un ? `Scan ${un} item${un > 1 ? 's' : ''}, free` : 'Nothing to scan', { off: !un, cls: 'wide' })}</div><h3 class="sec">Protocols</h3><div class="note">Slot chips into a plain socketed item, in this exact order.</div><div class="scroll protos">${rows}</div>`, 'Archivist');
}
export const gamblePrice = (h, type) => Math.round((55 + h.level * 24 + h.level ** 1.7 * 3) * (['implant', 'module'].includes(type) ? 1.7 : ['belt', 'gloves', 'boots', 'helm'].includes(type) ? 0.85 : 1.1));
const TYPE_LABEL = { focus: 'Psi Focus', tool: 'Engineer Tool' };
export function brokerPanel(ui, G) {
  const h = G.hero, reel = ui.reel;
  const items = Object.keys(TYPE_WEIGHT).map((t) => { const p = gamblePrice(h, t); return `<button class="crate" data-nav data-act="gamble" data-t="${t}" ${h.credits < p || reel?.spin ? 'aria-disabled="true"' : ''}><img src="${itemUrl({ base: `${t}1`, rarity: 'normal' })}" alt=""><b>${TYPE_LABEL[t] || BASES[`${t}1`].type}</b><small>${p.toLocaleString()} cr</small></button>`; }).join('');
  return panel('left', 'Mr. Finch', `<p class="say">${ui.line}</p><div class="reels ${reel?.done ? 'done' : ''}" style="${reel?.done ? `--w:${itemColor(reel.it)}` : ''}">${[0, 1, 2].map((i) => `<div class="reel" data-reel="${i}"></div>`).join('')}</div><p class="won">${reel?.done ? `<b style="color:${itemColor(reel.it)}">${itemName(reel.it)}</b> is in your bag` : reel?.spin ? '' : 'Pick a crate. Every crate is at least magic.'}</p><div class="crates">${items}</div>`, 'Black Market');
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
  const n = {}; for (const e of G.hero.inv.items) if (e.it.chip) n[e.it.chip] = (n[e.it.chip] || 0) + 1;
  const rows = CHIPS.slice(0, -1).map((c, i) => `<div class="offer ${n[c.id] ? '' : 'faint'}"><div><b class="chipname">3 × ${c.id}</b><small>You have ${n[c.id] || 0}</small></div><span class="have">makes ${CHIPS[i + 1].id}</span>${btn('fuse', 'Fuse', { d: { id: c.id }, off: (n[c.id] || 0) < 3 })}</div>`).join('');
  return panel('left', 'Fabricator', `<p class="say">Three matching chips fuse into the next one up.</p><div class="scroll">${rows}</div>`);
}
// The people you rescue. Each has one thing to offer
export function surveyPanel(ui, G) {
  const h = G.hero, p = surveyPrice(h), on = h.survey === G.run.seed;
  return panel('left', 'Wick', `<p class="say">${ui.line}</p><div class="offer"><div><b>Survey This Shift</b><small>Marks every hidden room and chest on your map, on every floor</small></div>${btn('survey', on ? 'Marked' : `${p} cr`, { off: on || h.credits < p })}</div><div class="note"><b style="color:#c98bff">Violet</b> is a hidden room. Shoot or hit the cracked wall to get in. <b style="color:#d9a441">Gold</b> is a chest.</div>`, 'Surveyor');
}
export function mealPanel(ui, G) {
  const h = G.hero, p = mealPrice(h), had = h.meal?.seed === G.run.seed ? h.meal.id : null;
  const rows = Object.entries(MEALS).map(([k, m]) => `<div class="offer"><div><b>${m.name}</b><small>${m.desc}</small><small class="stats">${Object.entries(m.stats).map(([s, v]) => fmtStat(s, v)).join(' · ')}</small></div>${btn('meal', had === k ? 'Eaten' : `${p} cr`, { d: { k }, off: had === k || h.credits < p })}</div>`).join('');
  return panel('left', 'Auntie Pom', `<p class="say">${ui.line}</p>${rows}<div class="note">One meal at a time. It lasts until you die or the shift ends.</div>`, 'Canteen Cook');
}
/** What Brannigan or Quill can work on: what you wear first, then your bag. */
export function workable(G, who) { const h = G.hero, ok = who === 'brannigan' ? canDrill : canReroll; return [...Object.values(h.equip), ...Object.values(h.alt || {}), ...h.inv.items.map((e) => e.it)].filter((it) => it && ok(it)); }
function workPanel(ui, G, { who, title, sub, verb, price, empty, note }) {
  const h = G.hero, list = workable(G, who), it = ui.pick, on = list.includes(it), worn = [...Object.values(h.equip), ...Object.values(h.alt || {})];
  const rows = list.map((q, i) => btn('choose', `<img src="${itemUrl(q)}" alt=""><span><b style="color:${itemColor(q)}">${esc(itemName(q))}</b><small>${worn.includes(q) ? 'Worn' : 'In your bag'}${q.sockets ? ` · ${q.sockets} socket${q.sockets > 1 ? 's' : ''}` : ''}</small></span>`, { d: { i }, cls: `wide left-t pick ${q === it ? 'sel' : ''}` })).join('');
  const card = it ? `<div class="card work">${linesHtml(itemLines(it, { level: h.level, attrs: G.S, setPieces: (id) => setPieces(h, id) }))}</div><div class="row">${btn('work', on ? `${verb} for ${price(it).toLocaleString()} cr` : 'Nothing more to do', { cls: 'wide', off: !on || h.credits < price(it) })}</div>` : list.length ? `<div class="note center">${note}</div>` : '';
  return panel('left', title, `<p class="say">${ui.line}</p>${list.length ? `<div class="scroll picks ${it ? 'few' : ''}">${rows}</div>` : `<p class="note">${empty}</p>`}${card}`, sub);
}
export const drillPanel = (ui, G) => workPanel(ui, G, { who: 'brannigan', title: 'Brannigan', sub: 'Driller', verb: 'Drill a socket', price: drillPrice, empty: 'Bring something with room for a socket. Plain weapons, armour, helmets and shields are best.', note: 'Plain items can be filled with sockets. Anything better has room for one.' });
export const rerollPanel = (ui, G) => workPanel(ui, G, { who: 'quill', title: 'Quill', sub: 'Tinkerer', verb: 'Roll new stats', price: rerollPrice, empty: 'Bring a scanned magic or rare item with no chips in it.', note: 'The item stays the same. All its stats are rolled again, for better or worse.' });
/** Your records, for the notice board. */
function records(G) {
  const h = G.hero, d = h.daily, today = dayKey(), rows = [];
  if (d?.best) rows.push(`<div class="offer"><div><b>Daily shift, ${dayName(d.day)}</b><small>${clockText(d.best.secs)}, ${howDone(d.best)}</small></div>${btn('boast', 'Copy')}</div>`);
  if (d?.day !== today || !d.best) rows.push(`<div class="note"><b>Daily shift, ${dayName(today)}</b>. No time yet. It is at the lift.</div>`);
  if (h.deep) rows.push(`<div class="note"><b>Overtime</b>, deepest quota met: <b style="color:#ffcf8a">Overtime ${h.deep}</b></div>`);
  return `<h3 class="sec">Records</h3>${rows.join('')}`;
}
/** Who is still down there, for the notice board. */
function missing(G) {
  const h = G.hero, near = sought(h, G.run.seed), gone = Object.keys(FOLK).filter((k) => !h.folk.includes(k)), quiet = gone.filter((k) => !near.includes(k)); if (!gone.length) return '';
  return `<h3 class="sec">Missing</h3>${near.map((k) => `<div class="note"><b>${FOLK[k].name}</b>, ${FOLK[k].title}. <span class="heard">Knocking heard on floor ${FOLK[k].floor}</span></div>`).join('')}${quiet.length ? `<div class="note"><b>${quiet.map((k) => FOLK[k].name).join(', ').replace(/, (?=[^,]*$)/, ' and ')}</b>. No word yet</div>` : ''}`;
}
/** The notice board in town: who has the award, where it is, and what beating it is worth. */
export function boardPanel(ui, G) {
  const h = G.hero, s = h.star, past = h.fired ? `<div class="note center">Let go so far: ${h.fired}</div>` : '', top = (pic) => `<div class="award ${pic ? '' : 'empty'}"><b>${TITLE}</b><div>${pic || '<span>Vacant</span>'}</div></div>`;
  if (!s) return panel('left', 'Staff Notices', `${top('')}<p class="note center">${h.hardcore ? 'Hardcore characters only die once, so nobody ever gets to claim this.' : 'Whatever kills you next gets the job. It will have a new power, and it will be waiting in your next mine.'}</p>${past}<div class="scroll">${records(G)}${missing(G)}</div>`);
  const next = s.seed === G.run.seed, off = !next && G.bare, odds = STAR.named[s.floor], place = `floor ${s.floor}, ${FLOOR_NAMES[s.floor]}`;
  return panel('left', 'Staff Notices', `${top('<canvas data-portrait="star" width="300" height="300"></canvas>')}<div class="holder"><b>${esc(s.name)}</b><small>${MONSTERS[s.key].name}</small><p class="say">“${WHY[s.key]}”</p></div><div class="scroll">
    <div class="note"><b>${next ? 'Starts next shift' : off ? 'Has the day off' : 'On duty'}</b> ${off ? `and is back on ${place}, on your next ordinary shift` : next ? `on ${place}. Killing it before then will not stop the paperwork.` : `on ${place}`}</div>
    ${s.mods.map((k) => `<div class="note"><b style="color:${ELITE_MODS[k].color}">${ELITE_MODS[k].name}</b> ${ELITE_MODS[k].desc}${k === s.gain ? ' <i class="fresh">New</i>' : ''}</div>`).join('')}
    <div class="note"><b style="color:#ffe45c">Beat it for</b> ${[s.lost ? `your ${s.lost.toLocaleString()} credits back` : '', 'a good chip', odds < 1 ? `a rare item (${odds * 100}% of the time a set or unique one)` : 'a set or unique item'].filter(Boolean).join(', ').replace(/, (?=[^,]*$)/, ' and ')}</div>${records(G)}${missing(G)}</div>${past}`);
}
const ruleName = (id) => `<b style="color:${RULES[id].color}">${RULES[id].name}</b>`;
/** One contract on the board. Only the one you have picked says everything. */
function offerCard(o, i, on) {
  const J = JOBS[o.id], pay = PAY[o.pay], more = on ? `<small>${jobDesc(o)}</small>${o.rules.map((id) => `<small>${ruleName(id)} ${RULES[id].desc}</small>`).join('')}<small><b style="color:${pay.color}">Pays</b> ${pay.desc}${o.big ? `. ${BIG}` : ''}</small>` : '';
  return btn('offer', `<span><b>${J.name}</b>${on ? '' : `<em style="color:${pay.color}">${pay.name}${o.big ? ' +' : ''}</em>`}</span>${on ? more : `<small>${o.zone ? `<i class="deep">${ZONES[o.zone].name}</i> · ` : ''}${o.rules.map(ruleName).join(' and ')}</small>`}`, { d: { i }, cls: `wide left-t job ${on ? 'sel' : ''}` });
}
/** Where the two special shifts sit in the list of offers, after the three contracts. */
export const DAILY = 3, OVERTIME = 4;
/** The daily shift. The same card on every computer, all day. */
function dailyCard(G, on) {
  const d = dailyShift(dayKey()), J = JOBS[d.job.id], pay = PAY[d.job.pay], mine = G.hero.daily?.day === d.day ? G.hero.daily : null, best = mine?.best;
  return btn('offer', `<span><b>Daily shift, ${dayName(d.day)}</b>${on ? '' : `<em style="color:#ffe45c">${best ? clockText(best.secs) : 'New'}</em>`}</span>${on ? `<small>The same mine, monsters and contract for everyone, all day. It is timed until the contract is done and the Foreman is dead.</small><small><b style="color:#f2ead8">${J.name}</b> ${jobDesc({ id: d.job.id })}</small>${d.rules.map((id) => `<small>${ruleName(id)} ${RULES[id].desc}</small>`).join('')}<small><b style="color:${pay.color}">Pays</b> ${pay.desc}${mine?.paid ? '. You have had today’s extra' : `. ${BIG}`}</small><small><b style="color:#ffe45c">Your best</b> ${best ? `${clockText(best.secs)}, ${howDone(best)}` : 'No time yet'}</small>` : `<small>${J.name}, ${d.rules.map(ruleName).join(' and ')}</small>`}`, { d: { i: DAILY }, cls: `wide left-t job ${on ? 'sel' : ''}` });
}
/** Straight to Overtime. Only on Threat Level Midnight, once the last boss there has been beaten. */
function overCard(G, on) {
  const deep = G.hero.deep; return btn('offer', `<span><b>Overtime</b>${on ? '' : `<em style="color:#ffcf8a">${deep ? `Best ${deep}` : 'No end'}</em>`}</span>${on ? `<small>Straight to the bottom of the deep shaft. Every floor is harder than the last, and pays more. Kill ${Math.round(OVER.quota * 100)}% of a floor to open the way down.</small><small>It ends when you die, and the next time starts from the top. Your body is brought up to town.</small><small><b style="color:#ffcf8a">Your record</b> ${deep ? `Overtime ${deep}` : 'None yet'}</small>` : '<small>Endless floors, each harder than the last</small>'}`, { d: { i: OVERTIME }, cls: `wide left-t job ${on ? 'sel' : ''}` });
}
export function liftPanel(ui, G) {
  const run = G.run, h = G.hero, here = G.level.floor, tier = ui.tier ?? run.tier, job = run.job, over = finished(job), extra = tier === 3 && Boolean(h.quests.over), pick = ui.offer === OVERTIME && !extra ? 0 : ui.offer ?? 0;
  // Of the lifts in Overtime, the first and the deepest few
  const deep = run.lifts.filter(nth).sort((a, b) => a - b), stops = [...(run.over ? [0] : [0, ...Array.from({ length: run.daily ? ZONES[0].to : FLOORS }, (_, i) => i + 1)]), ...deep.filter((f, i) => f === FIRST || i >= deep.length - 3)];
  const floors = stops.filter((f) => f || here).map((f) => { const open = f === 0 || run.lifts.includes(f); return btn('ride', `<b>${f ? floorLabel(f) : 'Town'}</b><small>${f && f === here ? 'You are here' : !open ? 'Lift not found yet' : nth(f) ? (run.met >= f ? 'Quota met' : 'Quota not met') : FLOOR_NAMES[f]}</small>`, { d: { f }, off: !open || f === here, cls: 'left-t' }); }).join('');
  const owed = here === 0 && h.owed?.length ? `<div class="offer paid"><div><b>Contract done</b><small>${h.owed.map((e) => `${PAY[e.pay]?.name || 'Pay'}${e.big ? ' +' : ''}`).join(', ')}</small></div>${btn('collect', 'Collect your pay', { cls: 'primary' })}</div>` : '';
  const left = job && !over && job.done.length ? ' The contract you are on will be lost.' : '';
  const town = here !== 0 ? '' : G.guest ? '<div class="note">This is the host’s mine. Only they can start a new shift.</div>' : `<h3 class="sec">New shift</h3><div class="note">A fresh mine, and one contract to take down with you.${left}${G.party?.size > 1 ? ' Everyone goes back to town, and everyone gets paid.' : ''}${run.corpses.length ? ' Your body will be brought up to town.' : ''}</div><div class="tiers">${[1, 2, 3].map((t) => btn('tier', `${TIER_NAMES[t]}<small>${t > h.tierUnlocked ? 'Kill the Safety Officer first' : `Monsters level ${floorLevel(1, t)}-${floorLevel(FLOORS, t) + 1}`}</small>`, { d: { t }, off: t > h.tierUnlocked, cls: t === tier ? 'sel' : '' })).join('')}</div>${G.offers(tier).map((o, i) => offerCard(o, i, i === pick)).join('')}${dailyCard(G, pick === DAILY)}${extra ? overCard(G, pick === OVERTIME) : ''}`, go = here !== 0 || G.guest ? '' : `<div class="row">${btn('newshift', pick === DAILY ? 'Start the daily shift' : pick === OVERTIME ? 'Start Overtime' : 'Take the contract', { cls: 'primary' })}${btn('plainshift', 'Just a shift')}</div>`;
  const now = `<div class="note">This shift: ${run.daily ? `the daily for ${dayName(run.daily)}, ` : ''}${run.over ? 'Overtime, ' : ''}${TIER_NAMES[run.tier]}${job ? `. <b>${JOBS[job.id].name}</b> ${over ? '(done)' : `${job.done.length} of ${jobFloors(job).length}`}` : ''}</div>${rulesOn(run, here).map((id) => `<div class="note">${ruleName(id)} ${RULES[id].desc}</div>`).join('')}`;
  return panel('left', 'Mine Lift', `${owed}<div class="scroll">${now}<div class="rides${stops.length > 6 ? ' many' : ''}">${floors}</div>${town}</div>${go}`);
}
export function bindPicker(ui, G) {
  const s = SKILLS[ui.bind];
  return `<div class="modal small"><h2>Assign ${s.name}</h2><div class="binds">${slotNames(ui).map((k, i) => { const cur = G.hero.slots[i]; return `<button class="bindbtn" data-nav data-act="bindto" data-i="${i}"><em>${k}</em>${cur ? glyph(SKILLS[cur].icon, SKILLS[cur].el, cur === 'attack' ? G.S.weapon.type : '') : ''}<small>${cur ? SKILLS[cur].name : 'Empty'}</small></button>`; }).join('')}</div>${btn('bindcancel', 'Cancel')}</div>`;
}
