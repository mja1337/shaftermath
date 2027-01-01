// The interface on a phone: what is under each finger, the stick and buttons, and panels that fill the screen one at a time. Everything here waits for a first touch, and css/touch.css does the layout.
import { sfx } from '../core/audio.js';
import { TOUCH } from '../core/touch.js';
import { settings, saveSettings, stashFor } from '../core/save.js';
import { countOf } from '../game/tray.js';
import { CHIPS } from '../data/named.js';
import { baseOf, itemPrice, makeChip, sellPrice } from '../game/items.js';
import { findSpot, removeItem } from '../game/grid.js';
import { equipProblem, filledBy, skillLock, spareEmpty } from '../game/hero.js';
import { SKILLS } from '../data/classes.js';
import { canPick, formOf, picksOf } from '../data/forms.js';
import { CELL } from '../render/icons.js';
import { btn, withStory, withPurse, PAID } from './panels.js';
import { buyList, sellList } from './wares.js';
import { itemTip } from './tooltip.js';
import { turned } from './iphone.js';

/** What the big button says when there is something in reach. */
const VERB = { npc: 'Talk', lift: 'Lift', stash: 'Stash', board: 'Read', notice: 'Read', placard: 'Read', down: 'Go down', up: 'Go up', portal: 'Enter', chest: 'Open', fabricator: 'Use', corpse: 'Take back', sealed: 'Look', shrine: 'Touch' };
export const verbFor = (o) => (!o ? '' : o.uidG ? 'Pick up' : VERB[o.type] || (o.type ? 'Use' : o.f ? 'Dig out' : 'Disarm'));
/** Panels with a second column, which says what you tapped and what you can do with it. */
const DETAIL = ['quartermaster', 'stash', 'skills'];
const NAME = { quartermaster: 'Buy', stash: 'Stash', archivist: 'Sable', broker: 'Finch', fabricator: 'Fabricator' };
/** How much bigger than on a desktop the squares of a bag are drawn, so that each is a fingertip wide (44 px). side: the narrowest the second column may get. */
export const gridScale = (wide, side = 182) => Math.min(1.2, Math.max(0.9, (wide - side - 32) / (10 * CELL)));
/** Below this height it is a phone on its side, and panels are laid out in columns so that nothing is off the screen. The same number is in css/touch.css. */
export const SHORT = 560;
/** Lists that can be longer than any screen. They come a page at a time. */
const LISTS = '.heroes, .olds, .wares, .protos, .picks, .book, .ledger';
/** Which page each thing in a list goes on. rows: [top, bottom, is it a heading] of each, in order. Things side by side stay together, and a heading stays with what is under it. */
export function paginate(rows, room) {
  const lines = [], of = rows.map(([top, low, head]) => { let l = lines.at(-1); if (l && (l.last === top || l.head)) l.low = Math.max(l.low, low); else lines.push(l = { top, low }); l.last = top; l.head = head; return l; });
  let page = 0, from = rows[0]?.[0]; for (const l of lines) { if (l.low - from > room && l.top > from) { page++; from = l.top; } l.page = page; } return of.map((l) => l.page);
}

export class Thumbs {
  constructor(ui) { this.ui = ui; this.sel = null; this.side = 'left'; this.shown = ''; this.scale = 1; this.page = {}; }

  /** Adds the parts only a touch screen has, the first time they are needed. */
  build() {
    if (this.el) return; const { hud } = this.ui.els, el = this.el = document.createElement('div'); el.id = 'thumbs';
    el.innerHTML = '<div class="ring"><i></i></div><button class="tb swap" data-t="swap" aria-label="Swap weapon set"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4L3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7"/></svg></button><button class="mapkey" data-t="map" aria-label="Map"></button><button class="mote" data-t="mote" aria-label="Wave, call for help or chat" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4.5h16v11.5h-8.5L7 20v-4H4zM8.5 10.2v.1M12 10.2v.1M15.5 10.2v.1"/></svg></button><span class="verb"></span>';
    hud.append(el); const q = (s) => el.querySelector(s); this.ring = q('.ring'); this.knob = q('.ring i'); this.swap = q('.swap'); this.map = q('.mapkey'); this.verb = q('.verb'); this.mote = q('.mote'); hud.querySelector('.hs').append(this.verb);
    const ui = document.getElementById('ui'), add = (id, html = '') => { const d = document.createElement('div'); d.id = id; d.innerHTML = html; ui.append(d); return d; };
    this.aim = add('aim'); this.turn = add('turn', '<div></div>').firstChild;
    this.round = [...hud.querySelectorAll('.hs, .sup'), this.swap];
  }

  // ---------- fingers ----------
  /** What is under a finger. See Touch.listen. */
  zone(target, x, y) {
    const { ui } = this, el = target.closest ? target : target.parentElement; if (!el || el.closest('#boot, a, input')) { ui.pressed = el?.tagName === 'INPUT' ? { el, at: performance.now() } : null; return { leave: true }; }
    if (ui.talk.ring) { const m = el.closest('#ring [data-m]'); return el.closest('#ring b') ? { sheet: true } : { act: m || this.el }; }
    if (!ui.G || ui.busy || ui.upright) return { sheet: true };
    this.typed(); const b = el.closest('.hs, .sup, [data-t], [data-act]') || this.close(x, y); if (b?.classList.contains('hs')) return { slot: +b.dataset.i };
    return b ? { act: b } : { stick: x < innerWidth * 0.46 };
  }
  /** Puts the keyboard away. On an iPhone the page can stay pushed up after it, and then every tap lands beside what it was meant for. */
  typed() { const el = document.activeElement; if (el?.tagName !== 'INPUT') return; el.blur(); scrollTo(0, 0); }
  /** The round button a finger just missed. */
  close(x, y) {
    let best = null, bd = 10; for (const b of this.round) { const r = b.getBoundingClientRect(); if (!r.width) continue; const d = Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) - r.width / 2; if (d < bd) { bd = d; best = b; } }
    return best;
  }
  /** One of the buttons that do something at once. */
  press(el) {
    const { ui } = this, { G } = ui, t = el.dataset.t; if (ui.talk.ring) { ui.talk.close(+(el.dataset.m ?? -1)); return; } if (t === 'mote') { ui.talk.open('touch'); return; }
    if (el.classList.contains('stim')) G.useStim('stim'); else if (el.classList.contains('power')) G.useStim('cell');
    else if (t === 'swap') { G.swapWeapons(); ui.dirty = true; } else if (t === 'map') { settings.map = settings.map === 2 ? 1 : 2; saveSettings(); sfx('ui'); } else ui.act(el, false);
  }
  /** A tap on a panel or a menu. Items and skills are looked at first, and their buttons do the rest. */
  tap(x, y) {
    this.fill(); const { ui } = this, at = document.elementFromPoint(x, y), el = at?.closest('[data-act]'), box = !el && at?.closest('label')?.querySelector('input'); if (box) { box.focus(); return; } // the word next to a box is as good as the box
    this.typed(); if (!el || (ui.upright && !el.closest('#turn'))) return; const d = el.dataset, held = ui.G?.hero.held;
    if (d.act.startsWith('t-')) { if (el.getAttribute('aria-disabled') === 'true') sfx('error'); else this.run(d.act.slice(2), d); return; }
    if (!['cell', 'slot', 'learn', 'keep', 'chip'].includes(d.act)) { ui.act(el, false); return; }
    if (held) { const it = this.itemAt(el); if (it?.sockets) ui.act(el, false); else { sfx('error'); ui.G.warn('Tap an item with an empty socket'); } return; }
    const it = this.itemAt(el); this.sel = d.act === 'learn' ? { id: d.id } : d.act === 'chip' ? { chip: d.id } : it ? { it } : null; this.got = null; sfx('ui'); this.restore(); this.lies = ui.hover ? ui.key(ui.hover) : ''; ui.showTip();
  }
  /** A finger that slid over a list turns the page. */
  flick(x, y, dx, dy) {
    const on = (e) => e?.querySelector('.pager'), at = document.elementFromPoint(x, y), box = at?.closest('.panel, .modal, .title'); if (!on(box) || Math.hypot(dx, dy) < 40 || at.closest('.cards')) return;
    const b = [...box.querySelectorAll('.pager button')].find((e) => +e.dataset.d === ((Math.abs(dx) > Math.abs(dy) ? dx : dy) < 0 ? 1 : -1)); if (b && b.getAttribute('aria-disabled') !== 'true') this.run('page', b.dataset);
  }
  /** A phone's browser keeps a fifth of a short screen for itself. The first tap on a menu takes it, unless somebody has left full screen from the menu before. */
  fill() {
    if (this.filled || innerHeight > SHORT) return; this.filled = true;
    if (settings.fill !== false && document.fullscreenEnabled && !document.fullscreenElement && !matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) this.widen();
  }
  widen() { document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); }
  /** What to pick after this one goes: the one under it in the list, or the one before if it was the last. */
  after(it) {
    const all = [...new Set([...this.ui.els.panels.querySelectorAll('.ware, .cell')].map((e) => this.itemAt(e)).filter(Boolean))], i = all.indexOf(it), to = all[i + 1] || all[i - 1]; return to ? { it: to } : null;
  }
  itemAt(el) { const { ui } = this, h = ui.G.hero, d = el.dataset; if (d.act === 'slot') return h.equip[filledBy(h, d.s)]; if (d.act === 'keep') return h.crate?.items[+d.i]; const g = d.act === 'cell' && ui.gridOf(d.c); return g ? g.items.find((e) => { const b = baseOf(e.it); return +d.x >= e.x && +d.y >= e.y && +d.x < e.x + b.w && +d.y < e.y + b.h; })?.it : null; }

  // ---------- panels, one at a time ----------
  /** The panel to show, of the one that is open and the bag beside it, with tabs to reach the other. */
  sheet(left, bag) {
    const { ui } = this, h = ui.G.hero, tab = (act, k, name, on, dot) => `<button data-act="t-${act}" data-k="${k}" class="${on ? 'on' : ''}">${name}${dot ? '<i></i>' : ''}</button>`;
    if (ui.left !== this.was) { this.was = ui.left; this.side = 'left'; this.sel = this.got = this.sold = null; } const inBag = bag && (!left || this.side === 'bag'), own = !ui.tale && (!left || ui.left === 'char' || ui.left === 'skills');
    const nav = own ? tab('go', 'bag', 'Bag', inBag) + tab('go', 'char', 'Character', ui.left === 'char', h.attrPoints) + tab('go', 'skills', 'Skills', ui.left === 'skills', h.skillPoints || picksOf(h).length) : left && bag ? tab('side', 'left', NAME[ui.left], !inBag) + tab('side', 'bag', ui.left === 'quartermaster' ? 'Sell' : 'Your bag', inBag) : '';
    const voss = this.list = ui.left === 'quartermaster' && !ui.tale; if (voss) left = left.includes('data-act="retell"') ? withStory(buyList(ui, ui.G)) : buyList(ui, ui.G);
    this.two = Boolean(inBag || ((DETAIL.includes(ui.left) || left?.includes('data-act="keep"')) && !ui.tale)); let html = !inBag ? left : voss ? sellList(ui, ui.G) : bag; if (nav) html = html.replace(/<h2>.*?<\/h2>/, `<nav class="flip">${nav}</nav>`);
    return PAID.includes(ui.left) && !ui.tale && (voss || !inBag) ? withPurse(html, h) : html;
  }
  /** After a panel is drawn: the squares at their size, and the same thing still picked, wherever it has gone. */
  settle(scroll) {
    const { panels, tip } = this.ui.els, at = this.ui.busy ? `${this.ui.left}|${this.side}|${this.ui.bag}` : '', p = panels.firstElementChild; panels.classList.toggle('detail', Boolean(p && this.two)); panels.classList.toggle('list', Boolean(p && this.list)); tip.classList.toggle('wide', Boolean(p && this.list));
    if (at !== this.shown) { for (const t of this.ui.els.toasts.children) t.classList.add('old'); if (p && this.list && !this.sel) { const e = panels.querySelector('.ware'); if (e) this.sel = { it: this.itemAt(e) }; } } // what was said before is out of the way, and the first thing is open to read
    const { wide, sl } = this.room, card = document.body.classList.contains('taught-in') ? parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--lh')) + 3 || 0 : 0, high = this.room.high - card; // the tutorial's card is over the panel
    const k = this.short && panels.querySelector('[data-grid="stash"]') ? Math.round(Math.min(1.2, Math.max(0.6, (high - 56) / 400)) * 1000) / 1000 : this.scale, root = document.documentElement.style, /* the stash comes whole */ dw = Math.round(this.short && ui.left === 'skills' ? wide * 0.63 : 400 * k + 26 + (this.short && panels.querySelector('.locker') && this.side === 'left' ? 56 : 0));
    root.setProperty('--gz', k); root.setProperty('--dw', `${dw}px`);
    for (const e of panels.querySelectorAll('.grid, .doll')) e.style.marginBottom = `${Math.round(e.offsetHeight * (k - 1)) + 8}px`;
    if (this.short && panels.querySelector('.doll')) { const free = wide - dw - 8, dk = Math.min(1.1, free / 400, (high - 34) / 270); root.setProperty('--dk', dk.toFixed(3)); root.setProperty('--dl', `${Math.round(sl + 6 + dw + 8 + (free - 400 * dk) / 2)}px`); root.setProperty('--dt', `${Math.round(4 + card + (high - 34 - 270 * dk) / 2)}px`); }
    const three = [...panels.querySelectorAll('[data-act="keep"]')].map((e) => this.itemAt(e)); if (three.length && !three.includes(this.sel?.it)) this.sel = { it: three[0] }; // the first of the three is open to read
    if (p) p.scrollTop = at === this.shown ? scroll : 0; if (at !== this.shown) this.page = {}; this.shown = at; tip.classList.toggle('side', Boolean(p && this.two)); if (!p) this.sel = null; this.restore(); this.pages();
    const el = this.ui.hover, key = el && this.sel?.it ? this.ui.key(el) : ''; if (key && this.lies && key !== this.lies) el.scrollIntoView({ block: 'nearest' }); this.lies = key; // put on, taken off or sorted, so it follows
  }
  /** Shows one page of every list that is too long, and puts the buttons for the others at the top of the panel, or next to the list's heading in a menu. */
  pages() {
    const { ui } = this; if (ui.screen !== this.on) { this.on = ui.screen; this.page = {}; } for (const list of document.querySelectorAll(`#panels :is(${LISTS}), #modal :is(${LISTS})`)) {
      const rows = [...list.children]; if (!rows.length || !list.clientHeight || list.scrollHeight <= list.clientHeight + 2) continue; const key = list.className.split(' ').find((c) => LISTS.includes(`.${c}`)) + (list.dataset.page || ui.codex || ''), panel = list.closest('.panel'), bar = document.createElement('span'); bar.className = 'pager';
      let head = list.previousElementSibling; if (head && !head.matches('h3')) head = head.previousElementSibling?.matches('h3') ? head.previousElementSibling : null;
      if (panel) panel.querySelector('header').insertBefore(bar, panel.querySelector('header :is(.purse, .x)')); else if (head) head.append(bar); else { list.after(bar); list.style.maxHeight = `${list.clientHeight - 44}px`; }
      const on = paginate(rows.map((e) => [e.offsetTop, e.offsetTop + e.offsetHeight, e.matches('h3')]), list.clientHeight), last = on.at(-1), sel = rows.findIndex((e) => e.matches('.picked')), moved = sel >= 0 && this.sel?.it !== this.seen; if (moved) { this.seen = this.sel.it; this.page[key] = on[sel]; }
      const at = this.page[key] = Math.min(last, this.page[key] || 0); rows.forEach((e, i) => e.classList.toggle('off', on[i] !== at)); list.classList.add('paged'); list.classList.toggle('tall', list.scrollHeight > list.clientHeight + 12); list.scrollTop = 0; // one that is taller than the screen can still be read to its end
      const turn = (d, sign, name) => `<button data-act="t-page" data-k="${key}" data-d="${d}" aria-label="${name}" ${at + d < 0 || at + d > last ? 'aria-disabled="true"' : ''}>${sign}</button>`; bar.innerHTML = `${turn(-1, '‹', 'Previous page')}<b>${at + 1} / ${last + 1}</b>${turn(1, '›', 'Next page')}`;
      if (this.pick && key === 'wares') { this.sel = { it: this.itemAt(rows[on.indexOf(at)].matches('h3') ? rows[on.indexOf(at) + 1] : rows[on.indexOf(at)]) }; this.seen = this.sel.it; this.restore(); } this.pick = false;
    }
  }
  /** Finds what was picked. Nothing if it was sold, dropped or put where it cannot be seen. */
  restore() {
    const { ui, sel } = this, { panels } = ui.els; let el = null; if (sel?.id) el = panels.querySelector(`[data-act="learn"][data-id="${sel.id}"]`); else if (sel?.chip) el = panels.querySelector(`[data-act="chip"][data-id="${sel.chip}"]`); else if (sel?.it) el = [...panels.querySelectorAll('[data-act="cell"], [data-act="slot"], [data-act="keep"]')].find((e) => this.itemAt(e) === sel.it) || null;
    if (!el) this.sel = null; panels.querySelector('.picked')?.classList.remove('picked'); el?.classList.add('picked'); ui.setHover(el);
  }
  /** The second column: what it is, and what you can do with it. */
  detail(html) {
    const { ui } = this, { tip } = ui.els, { G } = ui, h = G?.hero, el = ui.hover, p = ui.els.panels.firstElementChild; const d = el?.dataset, it = el ? this.sel?.it : null, acts = [], worn = this.short && Boolean(p?.querySelector('.doll')); tip.hidden = !(p && this.two) || Boolean(ui.bind) || (worn && !it && !h.held); tip.classList.toggle('low', worn && Boolean(h?.held)); if (tip.hidden) return; // it may have just moved, and not be found again until the panel is redrawn
    const put = (act, label, o) => acts.push(btn(`t-${act}`, label, o));
    if (h.held) { html = `<p class="note">Tap an item with an empty socket. ${h.held.chip} stays in it for good.</p>`; put('unhold', 'Not now'); } else if (it && d.act === 'slot') put('off', 'Take off'); else if (it && d.act === 'keep') { const full = !findSpot(h.inv, it); put('keep', full ? 'No room in your bag' : 'Keep this one', { cls: 'primary', off: full }); } else if (it && d.c === 'shop') { const p = it.back ?? itemPrice(it); const short = p - h.credits, full = !findSpot(h.inv, it); put('buy', short > 0 ? `${short.toLocaleString()} credits short` : full ? 'No room in your bag' : `Buy for ${p.toLocaleString()}`, { cls: 'primary', off: short > 0 || full }); } else if (it && d.c === 'stash') put('take', 'Put in bag', { cls: 'primary' });
    else if (it) {
      if (ui.left === 'quartermaster') put('sell', `Sell for ${sellPrice(it).toLocaleString()}`, { cls: 'primary' }); if (ui.left === 'stash') put('stash', 'Stash', { cls: 'primary' });
      if (!it.known) put('scan', `Scan (${h.scans} left)`, { cls: acts.length ? '' : 'primary', off: h.scans < 1 }); else if (it.relic) put('use', 'Use it', { cls: acts.length ? '' : 'primary' }); else if (it.chip) { if (!this.list) put('fit', 'Put in a socket', { cls: acts.length ? '' : 'primary' }); } else put('wear', 'Equip', { cls: acts.length ? '' : 'primary', off: Boolean(equipProblem(h, G.S, it)) }); if (!this.list) put('drop', 'Drop');
    } else if (d?.act === 'chip') { const n = countOf(stashFor(h), d.id), to = CHIPS[CHIPS.findIndex((c) => c.id === d.id) + 1]; put('chipout', n && !findSpot(h.inv, makeChip(d.id)) ? 'No room in your bag' : 'Put one in bag', { cls: 'primary', off: !n || !findSpot(h.inv, makeChip(d.id)) }); if (to) put('chipfuse', `Fuse 3 into ${to.id}`, { off: n < 3 }); } else if (d?.act === 'learn') { const s = SKILLS[d.id], wait = canPick(h, d.id); if (wait) put('form', 'Choose a version', { cls: 'primary' }); put('learn', 'Learn', { cls: wait ? '' : 'primary', off: wait || Boolean(skillLock(h, d.id)) }); if (formOf(h, d.id)) put('form', G.level.town ? 'Change version' : 'Versions'); if (s.type !== 'passive') put('bind', 'Choose a button', { off: !h.skills[d.id] }); }
    if (this.list && !it && this.got) { const it = this.got, on = !h.inv.items.some((e) => e.it === it); html = `<p class="note got">${on ? 'You are wearing it now.' : 'It is in your bag.'}</p>${itemTip(G, it, { worn: on })}`; if (!on && it.known && !it.chip && !equipProblem(h, G.S, it)) put('don', 'Equip it now', { cls: 'primary' }); } // straight from the counter
    if (this.list && this.side === 'bag' && ui.shop.items.some((e) => e.it === this.sold)) put('undo', 'Undo last sale');
    if (worn && it) put('unpick', 'What you wear'); const was = tip.querySelector('.cards'), top = was && this.last === this.sel ? was.scrollTop : 0; this.last = this.sel; tip.innerHTML = `<div class="cards">${html || `<p class="note">${ui.left === 'skills' ? 'Tap a skill to read about it, learn it, or choose its button.' : ui.left === 'stash' && ui.tab < 0 && this.side === 'left' ? 'Tap a chip to see what it does, take one out, or fuse three.' : 'Tap an item to see what it is and what you can do with it.'}</p>`}</div><div class="acts">${acts.join('')}</div>`; tip.firstChild.scrollTop = top;
    tip.classList.remove('snug', 'tight', 'split', 'versus'); if (this.short) for (const c of ['snug', 'tight']) if (tip.firstChild.scrollHeight > tip.firstChild.clientHeight + 2) tip.classList.add(c); // smaller print, rather than something out of sight
    if (it !== this.weighed) { this.weighed = it; this.versus = false; } tip.classList.toggle('versus', Boolean(this.versus)); const split = this.short && tip.querySelector('.worns') && (this.versus || tip.firstChild.scrollHeight > tip.firstChild.clientHeight + 2); tip.classList.toggle('split', Boolean(split)); // both do not fit, so it is one or the other
    if (split) tip.lastChild.insertAdjacentHTML('beforeend', btn('t-versus', this.versus ? 'Back to this one' : 'Compare'));
  }
  run(act, d) {
    const { ui } = this, { G } = ui, h = G?.hero, it = this.sel?.it;
    switch (act) {
      case 'go': ui.dropHeldBack(); ui.bag = d.k === 'bag'; ui.left = d.k === 'bag' ? null : d.k; this.was = ui.left; this.sel = null; sfx('ui'); break;
      case 'page': { this.page[d.k] = (this.page[d.k] || 0) + +d.d; sfx('ui'); if (d.k !== 'wares') break; this.pick = true; break; } // in a shop, the first thing on the page is open to read
      case 'versus': this.versus = !this.versus; sfx('ui'); break;
      case 'unpick': this.sel = null; sfx('ui'); break;
      case 'keep': ui.keep(h.crate?.items.indexOf(it)); this.sel = null; break;
      case 'side': ui.dropHeldBack(); this.side = d.k; this.sel = this.got = null; sfx('ui'); break;
      case 'swap': G.swapWeapons(true); break;
      case 'five': { const n = Math.min(5, h.attrPoints); h.attrPoints -= n; h.attrs[d.k] += n; sfx('ui'); G.refresh(); break; }
      case 'learn': ui.run('learn', { id: this.sel.id }); break;
      case 'form': ui.choose(this.sel.id); break;
      case 'bind': ui.bind = this.sel.id; ui.forms = false; sfx('ui'); break;
      case 'off': ui.clickSlot(ui.hover.dataset.s, true); break;
      case 'buy': ui.buy(it); if (h.inv.items.some((e) => e.it === it)) { this.sel = null; this.got = it; } break;
      case 'don': ui.wear(h.inv, this.got); break;
      case 'use': ui.use(it); break;
      case 'sell': { // the next one is picked for you, so a whole bag goes with one button. A finger that bounces does not sell two
        const now = performance.now(); if (now - (this.soldAt ?? -1e9) < 250) return; this.soldAt = now; const next = this.after(it); ui.sell(it); this.sold = it; this.sel = next; break;
      }
      case 'undo': ui.buy(this.sold); this.sel = { it: this.sold }; this.sold = null; break;
      case 'stash': { const next = this.after(it); ui.quick('inv', h.inv, it); if (!h.inv.items.some((e) => e.it === it)) this.sel = next; break; }
      case 'take': { const next = this.after(it), from = ui.stash; ui.quick('stash', from, it); if (!from.items.some((e) => e.it === it)) this.sel = next; break; }
      case 'chipout': ui.clickChip(this.sel.chip, true); break;
      case 'chipfuse': ui.run('trayfuse', { id: this.sel.chip }); break;
      case 'wear': ui.wear(h.inv, it); if (this.short && !h.inv.items.some((e) => e.it === it)) this.sel = null; break; // on a phone, back to everything you wear
      case 'scan': ui.scan(it); break;
      case 'fit': removeItem(h.inv, it); h.held = it; this.sel = null; sfx('pickup'); break;
      case 'unhold': ui.dropHeldBack(); sfx('ui'); break;
      case 'drop': removeItem(h.inv, it); G.dropItem(it); G.save(); break;
      case 'full': settings.fill = !document.fullscreenElement; saveSettings(); if (document.fullscreenElement) document.exitFullscreen(); else this.widen(); ui.screen = null; sfx('ui'); break;
      default: return;
    }
    ui.dirty = true;
  }

  // ---------- every frame ----------
  /** @param C the controls, for what is in reach and where you are aiming @param toPage from the ground to the page */
  update(C, toPage) {
    const { ui } = this, { G } = ui; if (!this.el || !G) return; const T = ui.input.touch, f = T.stick;
    ui.set('stick', f ? `${Math.round(f.cx)},${Math.round(f.cy)},${Math.round(f.x - f.cx)},${Math.round(f.y - f.cy)}` : '', (v) => { const [x, y, dx, dy] = v ? v.split(',') : []; this.ring.classList.toggle('on', Boolean(v)); this.ring.style.cssText = v ? `left:${x - TOUCH.ring}px;top:${y - TOUCH.ring}px;right:auto;bottom:auto` : ''; this.knob.style.transform = v ? `translate(${dx}px,${dy}px)` : ''; });
    ui.set('downs', [...T.held.keys()].join(), () => ui.h.slots.forEach((el, i) => el.classList.toggle('down', T.held.has(i)))); ui.set('bare', G.hero.slots.map((s) => (s ? 1 : 0)).join(''), () => ui.h.slots.forEach((el, i) => el.classList.toggle('bare', i > 0 && !G.hero.slots[i])));
    ui.set('verb', verbFor(C.handy), (v) => { this.verb.textContent = v; this.verb.parentElement.classList.toggle('says', Boolean(v)); }); ui.set('swapt', !spareEmpty(G.hero), (v) => { this.swap.hidden = !v; }); ui.set('motet', Boolean(G.party), (v) => { this.mote.hidden = !v; });
    ui.set('mapt', `${Boolean(G.level.town)}|${settings.map === 2}`, () => { this.map.hidden = Boolean(G.level.town); this.map.textContent = settings.map === 2 ? 'Close map' : ''; document.body.classList.toggle('bigmap', settings.map === 2 && !G.level.town); });
    const r = !ui.busy && C.reticle, q = r && toPage(r.x, r.y); this.aim.classList.toggle('on', Boolean(q)); if (q) this.aim.style.transform = `translate(${q.x}px,${q.y}px)`;
  }
  /** The window has changed: how big the squares may be, and where the corner map goes. */
  layout() {
    if (this.ui.upright && this.turn) this.turn.innerHTML = turned(this.ui);
    const css = getComputedStyle(document.documentElement), px = (n) => parseFloat(css.getPropertyValue(n)) || 0, wide = innerWidth - px('--sl') - px('--sr') - 12, high = innerHeight - 8, cut = (k) => Math.round(k * 1000) / 1000; this.short = innerHeight < SHORT; this.room = { wide, high, sl: px('--sl') };
    this.scale = cut(this.short ? Math.min(1.2, Math.max(0.85, Math.min((wide * 0.58 - 26) / 400, (high - 110) / 160))) : gridScale(wide)); const root = document.documentElement.style;
    root.setProperty('--gz', this.scale); root.setProperty('--u', Math.min(1.2, Math.max(0.88, innerHeight / 390))); return { w: 116, h: 78, right: px('--sr') + 106, top: 6, left: px('--sl') };
  }
}
