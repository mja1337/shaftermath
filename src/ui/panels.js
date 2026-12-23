// HTML for each panel. Anything clickable has data-act, and data-nav lets the pad reach it.
import { CLASSES, SKILLS, classSkills, RESPEC_COST } from '../data/classes.js';
import { SLOT_NAME, TYPE_WEIGHT, BASES } from '../data/bases.js';
import { CHIPS, CHIP, PROTOCOLS } from '../data/named.js';
import { TIER_NAMES, floorLevel } from '../data/monsters.js';
import { fmtStat, fmtProc } from '../data/stats.js';
import { baseOf, itemColor, itemName } from '../game/items.js';
import { xpFor, skillLock, equipProblem, ATTRS } from '../game/hero.js';
import { FLOOR_NAMES, FLOORS } from '../game/mapgen.js';
import { itemUrl, glyph, CELL } from '../render/icons.js';
import { PAD_LABEL, KEY_LABEL } from './controls.js';
import { esc } from './tooltip.js';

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
  const h = G.hero, doll = Object.entries(DOLL).map(([s, [x, y, w, hh]]) => { const it = h.equip[s]; return `<div class="slot" data-nav data-act="slot" data-s="${s}" style="left:${x}px;top:${y}px;width:${w}px;height:${hh}px">${it ? '' : `<span>${SLOT_NAME[s]}</span>`}${it ? itemDiv(it, 0, 0, false, w, hh) : ''}</div>`; }).join('');
  const sets = [18, 302].map((x) => `<div class="sets" style="left:${x}px">${['I', 'II'].map((n, i) => `<button data-nav data-act="set" data-i="${i}" data-s="${x}" class="${Boolean(i) === Boolean(h.set2) ? 'on' : ''}" aria-label="Weapon set ${i + 1}" title="Weapon set ${i + 1} (${ui.pad ? 'click the right stick' : 'X'} swaps)">${n}</button>`).join('')}</div>`).join('');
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
    return `${s.req ? `<i class="link ${h.skills[s.req] ? 'on' : ''}"></i>` : ''}<button class="skill ${pts ? 'known' : ''} ${lock ? '' : 'can'}" data-nav data-act="learn" data-id="${s.id}">${glyph(s.icon, s.el)}<span class="lvl ${eff > pts ? 'up' : ''}">${eff || pts}</span>${slot > 0 ? `<span class="key">${(ui.pad ? PAD_LABEL : KEY_LABEL)[slot]}</span>` : ''}</button><div class="sname">${s.name}</div>`;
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
  const W = G.wait, team = [...(G.party?.team.values() || [])].sort((a, b) => a.seat - b.seat), where = (a) => (a.p.dead ? 'Down' : a.floor > FLOORS ? 'In the arena' : a.floor > 0 ? `In the mine, floor ${a.floor}` : 'In town');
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
export function liftPanel(ui, G) {
  const run = G.run, here = G.level.floor, tier = ui.tier ?? run.tier;
  const floors = [0, ...Array.from({ length: FLOORS }, (_, i) => i + 1)].map((f) => { const open = f === 0 || run.lifts.includes(f); return btn('ride', `<b>${f ? `Floor ${f}` : 'Town'}</b> ${open ? FLOOR_NAMES[f] : 'Lift not found yet'}${f === here && !(f && here === 0) ? ' · You are here' : ''}`, { d: { f }, off: !open || f === here, cls: 'wide left-t' }); }).join('');
  const town = here === 0 && G.guest ? '<div class="note">This is the host’s mine. Only they can start a new shift.</div>' : here === 0 ? `<h3 class="sec">New shift</h3><div class="note">Digs a fresh mine with new monsters and loot. Lifts must be found again.${G.party?.size > 1 ? ' Everyone goes back to town.' : ''}${run.corpses.length ? ' Your body will be brought up to town.' : ''}</div><div class="tiers">${[1, 2, 3].map((t) => btn('tier', `${TIER_NAMES[t]}<small>${t > G.hero.tierUnlocked ? 'Kill the Foreman first' : `Monsters level ${floorLevel(1, t)}-${floorLevel(FLOORS, t) + 1}`}</small>`, { d: { t }, off: t > G.hero.tierUnlocked, cls: t === tier ? 'sel' : '' })).join('')}</div><div class="row">${btn('newshift', 'Start a new shift', { cls: 'wide primary' })}</div>` : '';
  return panel('left', 'Mine Lift', `<div class="note">Current run: ${TIER_NAMES[run.tier]}</div>${floors}${town}`);
}
export function bindPicker(ui, G) {
  const s = SKILLS[ui.bind];
  return `<div class="modal small"><h2>Assign ${s.name}</h2><div class="binds">${(ui.pad ? PAD_LABEL : KEY_LABEL).map((k, i) => { const cur = G.hero.slots[i]; return `<button class="bindbtn" data-nav data-act="bindto" data-i="${i}"><em>${k}</em>${cur ? glyph(SKILLS[cur].icon, SKILLS[cur].el, cur === 'attack' ? G.S.weapon.type : '') : ''}<small>${cur ? SKILLS[cur].name : 'Empty'}</small></button>`; }).join('')}</div>${btn('bindcancel', 'Cancel')}</div>`;
}
