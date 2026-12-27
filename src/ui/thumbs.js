// The interface on a phone: what is under each finger, the stick and buttons, and panels that fill the screen one at a time. Everything here waits for a first touch, and css/touch.css does the layout.
import { sfx } from '../core/audio.js';
import { TOUCH } from '../core/touch.js';
import { settings, saveSettings } from '../core/save.js';
import { baseOf, itemPrice, sellPrice } from '../game/items.js';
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
export const verbFor = (o) => (!o ? '' : o.uidG ? 'Pick up' : VERB[o.type] || (o.type ? 'Use' : 'Disarm'));
/** Panels with a second column, which says what you tapped and what you can do with it. */
const DETAIL = ['quartermaster', 'stash', 'skills'];
const NAME = { quartermaster: 'Buy', stash: 'Stash', archivist: 'Sable', broker: 'Finch', fabricator: 'Fabricator' };
/** How much bigger than on a desktop the squares of a bag are drawn, so that each is a fingertip wide (44 px). side: the narrowest the second column may get. */
export const gridScale = (wide, side = 182) => Math.min(1.2, Math.max(0.9, (wide - side - 32) / (10 * CELL)));

export class Thumbs {
  constructor(ui) { this.ui = ui; this.sel = null; this.side = 'left'; this.shown = ''; this.scale = 1; }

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
    const { ui } = this, el = target.closest ? target : target.parentElement; if (!el || el.closest('#boot, a, input')) return { leave: true };
    if (document.activeElement?.tagName === 'INPUT') document.activeElement.blur(); // puts the keyboard away
    if (ui.talk.ring) { const m = el.closest('#ring [data-m]'); return el.closest('#ring b') ? { sheet: true } : { act: m || this.el }; }
    if (!ui.G || ui.busy || ui.upright) return { sheet: true };
    const b = el.closest('.hs, .sup, [data-t], [data-act]') || this.close(x, y); if (b?.classList.contains('hs')) return { slot: +b.dataset.i };
    return b ? { act: b } : { stick: x < innerWidth * 0.46 };
  }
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
    const { ui } = this, el = document.elementFromPoint(x, y)?.closest('[data-act]'); if (!el || (ui.upright && !el.closest('#turn'))) return; const d = el.dataset, held = ui.G?.hero.held;
    if (d.act.startsWith('t-')) { if (el.getAttribute('aria-disabled') === 'true') sfx('error'); else this.run(d.act.slice(2), d); return; }
    if (!['cell', 'slot', 'learn', 'keep'].includes(d.act)) { ui.act(el, false); return; }
    if (held) { const it = this.itemAt(el); if (it?.sockets) ui.act(el, false); else { sfx('error'); ui.G.warn('Tap an item with an empty socket'); } return; }
    const it = this.itemAt(el); this.sel = d.act === 'learn' ? { id: d.id } : it ? { it } : null; this.got = null; sfx('ui'); this.restore(); this.lies = ui.hover ? ui.key(ui.hover) : ''; ui.showTip();
  }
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
    for (const e of panels.querySelectorAll('.grid, .doll')) e.style.marginBottom = `${Math.round(e.offsetHeight * (this.scale - 1)) + 8}px`;
    const three = [...panels.querySelectorAll('[data-act="keep"]')].map((e) => this.itemAt(e)); if (three.length && !three.includes(this.sel?.it)) this.sel = { it: three[0] }; // the first of the three is open to read
    if (p) p.scrollTop = at === this.shown ? scroll : 0; this.shown = at; tip.classList.toggle('side', Boolean(p && this.two)); if (!p) this.sel = null; this.restore();
    const el = this.ui.hover, key = el && this.sel?.it ? this.ui.key(el) : ''; if (key && this.lies && key !== this.lies) el.scrollIntoView({ block: 'nearest' }); this.lies = key; // put on, taken off or sorted, so it follows
  }
  /** Finds what was picked. Nothing if it was sold, dropped or put where it cannot be seen. */
  restore() {
    const { ui, sel } = this, { panels } = ui.els; let el = null; if (sel?.id) el = panels.querySelector(`[data-act="learn"][data-id="${sel.id}"]`); else if (sel?.it) el = [...panels.querySelectorAll('[data-act="cell"], [data-act="slot"], [data-act="keep"]')].find((e) => this.itemAt(e) === sel.it) || null;
    if (!el) this.sel = null; panels.querySelector('.picked')?.classList.remove('picked'); el?.classList.add('picked'); ui.setHover(el);
  }
  /** The second column: what it is, and what you can do with it. */
  detail(html) {
    const { ui } = this, { tip } = ui.els, { G } = ui, h = G?.hero, el = ui.hover, p = ui.els.panels.firstElementChild; tip.hidden = !(p && this.two) || Boolean(ui.bind); if (tip.hidden) return; const d = el?.dataset, it = el ? this.sel?.it : null, acts = []; // it may have just moved, and not be found again until the panel is redrawn
    const put = (act, label, o) => acts.push(btn(`t-${act}`, label, o));
    if (h.held) { html = `<p class="note">Tap an item with an empty socket. ${h.held.chip} stays in it for good.</p>`; put('unhold', 'Not now'); } else if (it && d.act === 'slot') put('off', 'Take off'); else if (it && d.act === 'keep') { const full = !findSpot(h.inv, it); put('keep', full ? 'No room in your bag' : 'Keep this one', { cls: 'primary', off: full }); } else if (it && d.c === 'shop') { const p = it.back ?? itemPrice(it); const short = p - h.credits, full = !findSpot(h.inv, it); put('buy', short > 0 ? `${short.toLocaleString()} credits short` : full ? 'No room in your bag' : `Buy for ${p.toLocaleString()}`, { cls: 'primary', off: short > 0 || full }); } else if (it && d.c === 'stash') put('take', 'Put in bag', { cls: 'primary' });
    else if (it) {
      if (ui.left === 'quartermaster') put('sell', `Sell for ${sellPrice(it).toLocaleString()}`, { cls: 'primary' }); if (ui.left === 'stash') put('stash', 'Stash', { cls: 'primary' });
      if (!it.known) put('scan', `Scan (${h.scans} left)`, { cls: acts.length ? '' : 'primary', off: h.scans < 1 }); else if (it.chip) { if (!this.list) put('fit', 'Put in a socket', { cls: acts.length ? '' : 'primary' }); } else put('wear', 'Equip', { cls: acts.length ? '' : 'primary', off: Boolean(equipProblem(h, G.S, it)) }); if (!this.list) put('drop', 'Drop');
    } else if (d?.act === 'learn') { const s = SKILLS[d.id], wait = canPick(h, d.id); if (wait) put('form', 'Choose a version', { cls: 'primary' }); put('learn', 'Learn', { cls: wait ? '' : 'primary', off: wait || Boolean(skillLock(h, d.id)) }); if (formOf(h, d.id)) put('form', G.level.town ? 'Change version' : 'Versions'); if (s.type !== 'passive') put('bind', 'Choose a button', { off: !h.skills[d.id] }); }
    if (this.list && !it && this.got) { const it = this.got, on = !h.inv.items.some((e) => e.it === it); html = `<p class="note got">${on ? 'You are wearing it now.' : 'It is in your bag.'}</p>${itemTip(G, it, { worn: on })}`; if (!on && it.known && !it.chip && !equipProblem(h, G.S, it)) put('don', 'Equip it now', { cls: 'primary' }); } // straight from the counter
    if (this.list && this.side === 'bag' && ui.shop.items.some((e) => e.it === this.sold)) put('undo', 'Undo last sale');
    const was = tip.querySelector('.cards'), top = was && this.last === this.sel ? was.scrollTop : 0; this.last = this.sel; tip.innerHTML = `<div class="cards">${html || `<p class="note">${ui.left === 'skills' ? 'Tap a skill to read about it, learn it, or choose its button.' : 'Tap an item to see what it is and what you can do with it.'}</p>`}</div><div class="acts">${acts.join('')}</div>`; tip.firstChild.scrollTop = top;
  }
  run(act, d) {
    const { ui } = this, { G } = ui, h = G?.hero, it = this.sel?.it;
    switch (act) {
      case 'go': ui.dropHeldBack(); ui.bag = d.k === 'bag'; ui.left = d.k === 'bag' ? null : d.k; this.was = ui.left; this.sel = null; sfx('ui'); break;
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
      case 'sell': { // the next one is picked for you, so a whole bag goes with one button. A finger that bounces does not sell two
        const now = performance.now(); if (now - (this.soldAt ?? -1e9) < 250) return; this.soldAt = now; const next = this.after(it); ui.sell(it); this.sold = it; this.sel = next; break;
      }
      case 'undo': ui.buy(this.sold); this.sel = { it: this.sold }; this.sold = null; break;
      case 'stash': { const next = this.after(it); ui.quick('inv', h.inv, it); if (!h.inv.items.some((e) => e.it === it)) this.sel = next; break; }
      case 'take': { const next = this.after(it), from = ui.stash; ui.quick('stash', from, it); if (!from.items.some((e) => e.it === it)) this.sel = next; break; }
      case 'wear': ui.wear(h.inv, it); break;
      case 'scan': ui.scan(it); break;
      case 'fit': removeItem(h.inv, it); h.held = it; this.sel = null; sfx('pickup'); break;
      case 'unhold': ui.dropHeldBack(); sfx('ui'); break;
      case 'drop': removeItem(h.inv, it); G.dropItem(it); G.save(); break;
      case 'full': if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); ui.screen = null; sfx('ui'); break;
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
    const css = getComputedStyle(document.documentElement), px = (n) => parseFloat(css.getPropertyValue(n)) || 0, wide = innerWidth - px('--sl') - px('--sr') - 12; this.scale = Math.round(gridScale(wide) * 1000) / 1000; const root = document.documentElement.style;
    root.setProperty('--gz', this.scale); root.setProperty('--u', Math.min(1.2, Math.max(0.88, innerHeight / 390))); return { w: 116, h: 78, right: px('--sr') + 106, top: 6, left: px('--sl') };
  }
}
