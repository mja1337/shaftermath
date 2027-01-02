// The interface: HUD, panels, held item, tooltips, and moving around menus with a pad.
import { BTN } from '../core/input.js';
import { sfx, setVolume, setScore, initAudio, freshen } from '../core/audio.js';
import { settings, saveSettings, saveHero, deleteHero, tabsOf, stashFor, tabPrice, buyTab, TAB_PRICES, saveStash, exportSave, importSave, loadHeroes, forLink, fromLink, against, takeIn, goBack } from '../core/save.js';
import { pack, unpack, page, copy, kindOf } from '../core/code.js';
import { hold, since } from '../core/keep.js';
import { setAside, points } from '../core/restore.js';
import { savesScreen, arriveScreen } from './saves.js';
import { homeScreen } from './iphone.js';
import { support } from '../render/create.js';
import { handheld } from '../core/touch.js';
import { baseOf, itemPrice, sellPrice, itemName, itemColor, rollItem, socketChip, canSocket, makeChip, RARITY, canReroll, rerollPrice, reroll, canDrill, drillPrice, drill, isCorker, CORKER_COLOR, LOOT_CUE, lootFilters } from '../game/items.js';
import { speak, news, hear, retell, chapters } from '../game/folk.js';
import { mealPrice, surveyPrice } from '../data/folk.js';
import { openCrate } from '../game/gamble.js';
import { makeGrid, entryAt, overlapping, inBounds, autoPlace, removeItem, sortGrid } from '../game/grid.js';
import { pairFor, barred } from '../data/bases.js';
import { createHero, untried, equipItem, equipFromGrid, equipProblem, slotAccepts, filledBy, pairs, spareEmpty, fuse, unspent, changeClass, learnSkill, pickForm, resetCost, respec, xpFor } from '../game/hero.js';
import { SKILLS, recharge } from '../data/classes.js';
import { FORMS, canPick, picksOf } from '../data/forms.js';
import { reshape } from '../game/forms.js';
import { CHIPS } from '../data/named.js';
import { itemUrl, supplyUrl, glyph, sign, CELL } from '../render/icons.js';
import { drawHero, drawMonster, drawNpc } from '../render/actors.js';
import { makeMonster } from '../game/monsters.js';
import { TITLE } from '../data/star.js';
import { Orbs } from './orbs.js';
import { slotNames } from './controls.js';
import { Talk } from './talk.js';
import { BUTTONS, cap, signs, usePad } from './buttons.js';
import { itemTip, esc, advised, better, fitWords } from './tooltip.js';
import { fitFor } from '../game/fit.js';
import { STACK, countOf, knows, learn, stow, stowAll, takeOut, cleanName, tabCalled } from '../game/tray.js';
import { RELICS, NOTES } from '../data/relics.js';
import { bookPanel, transferScreen } from './assay.js';
import { registerScreen } from './register.js';
import { joins } from './pieces.js';
import { PARTS, counts, enter, enterAll, partOf, titleAt } from '../game/register.js';
import { PACES, SPREE, paceOf } from '../game/spree.js';
import { liftPanel, deskPanel, deskTabs, deskTier, raisePanel, leaving } from './shift.js';
import { noticePanel } from './book.js';
import { MEMOS } from '../data/memos.js';
import { peril } from './ears.js';
import * as P from './panels.js';
import * as T from './title.js';
import { redraw } from './redraw.js';
import { Thumbs } from './thumbs.js';
import { report } from './perf.js';
import { machine } from '../net/journal.js';
import { CLASSES } from '../data/classes.js';
import { findGames } from '../net/lobby.js';
import { readInvite } from '../net/invite.js';
import { report as trails } from '../net/trace.js';
import { addressOf, SEATS } from '../net/digits.js';
import { Eye } from './eye.js';
import { ARENA, floorLabel } from '../data/depth.js';
import { shiftOf } from '../data/overtime.js';
import { boast } from '../data/daily.js';
import { DUEL, nameOf, names, giveBack } from '../game/duel.js';
import { NOTICE, LOUDEST } from '../data/senses.js';
import { TIER_NAMES } from '../data/monsters.js';
import { HINT, nextHint } from './hints.js';
import { Lesson, begin, firstTime, taught } from './lessons.js';
import { goals } from '../game/goals.js';
import { gradeMark, gradeName, gradeText, soldGrade } from '../data/supplies.js';
import { SHRINES } from '../data/shrines.js';
import { rng, clamp } from '../core/util.js';

const $ = (id) => document.getElementById(id), CALM = matchMedia('(prefers-reduced-motion: reduce)');
const svg = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const KIT = { lamp: svg('<path d="M9 18h6M10 21h4M8.2 14.2a5.6 5.6 0 1 1 7.6 0c-.8.7-1 1.3-1 1.8H9.2c0-.5-.2-1.1-1-1.8z"/>'), noise: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/>'), beacon: svg('<path d="M12 11v10M8 21h8M8.5 14.5a5 5 0 1 1 7 0M5.6 17.4a9 9 0 1 1 12.8 0"/><circle cx="12" cy="11" r="1.6" fill="currentColor"/>'), scan: svg('<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M3 12h18"/><path d="M8 9h8v6H8z" stroke-width="1.6"/>') };
const PANEL = { quartermaster: P.shopPanel, medic: P.medicPanel, archivist: P.codexPanel, broker: P.brokerPanel, promoter: P.duelPanel, stash: P.stashPanel, fabricator: P.fabPanel, board: P.boardPanel, wick: P.surveyPanel, brannigan: P.drillPanel, pom: P.mealPanel, quill: P.rerollPanel, tolliver: bookPanel, lift: liftPanel, raise: raisePanel, clerk: deskPanel, notice: noticePanel, char: P.charPanel, skills: P.skillsPanel };
/** How good a thing looks at a glance: by rarity, and one of a kind above all. */
const worth = (it) => RARITY[it.rarity].rank + (isCorker(it) ? 1 : 0);
/** How many seconds an upgrade is offered for. */
const SWAP = 9;
const alt2 = (pad) => (pad ? cap('X') : 'Right click');
const WITH_BAG = ['quartermaster', 'stash', 'archivist', 'broker', 'fabricator'];

/** What somebody can type in, on a menu. */
const BOXES = ['hero-name', 'digits', 'room-code', 'paste', 'address', 'tab-name'];
/** Seconds left on a boost. One that comes from where you stand is renewed all the time, so a number would only flicker. */
const left = (b) => (b.dur < 2 ? '' : Math.ceil(b.t));
/** Whether a code made from this says where this device is. Once the camera has been allowed it does, with the camera off as well. */
const shows = (sdp) => { const ways = String(sdp || '').match(/^a=candidate:.*$/gm) || []; return ways.length > 0 && !ways.every((w) => /\.local /.test(w)); };

export class UI {
  constructor(input, hooks) {
    Object.assign(this, { input, hooks, G: null, left: null, bag: false, screen: 'title', create: null, confirm: null, bind: null, dirty: true, hover: null, navKey: null, shop: null, line: '', reel: null, death: null, deaths: [], arrived: null, links: {}, asked: null, invite: null, reply: null, passed: null, repeat: 0, toasts: [], hud: {}, found: null, joining: null, hosting: null, problem: '', lookT: 0, sitOut: new Set(), tale: null });
    this.els = { dare: $('dare'), swap: $('swap'), panels: $('panels'), modal: $('modal'), tip: $('tooltip'), cursor: $('cursor'), banner: $('banner'), toasts: $('toasts'), hud: $('hud'), mapframe: $('mapframe'), party: $('party'), edges: $('edges'), task: $('task') }; this.thumbs = new Thumbs(this); this.talk = new Talk(this); this.lesson = new Lesson(this);
    const root = $('ui');
    root.addEventListener('mousemove', (e) => { if (this.input.touch.echo()) return; if (this.input.device !== 'pad') this.setHover(e.target.closest('[data-act]')); });
    root.addEventListener('mouseleave', () => { if (this.input.device !== 'pad') this.setHover(null); }); // a mouse lying still counts as leaving when a window closes under it
    root.addEventListener('mousedown', (e) => {
      if (this.input.touch.echo()) return;
      const el = e.target.closest('[data-act]');
      if (!el || e.target.tagName === 'INPUT') return;
      e.preventDefault(); initAudio(); this.input.use('mouse');
      if (e.button === 0 || e.button === 2) this.act(el, e.button === 2, e);
    });
    // A name somebody else made up is out of the way as soon as you go to type your own, and comes back if you do not
    const named = (e, on) => { const c = this.create; if (e.target.id !== 'hero-name' || !c) return; c.typing = on; if (!c.own.trim()) { c.own = ''; e.target.value = on ? '' : c.name; } };
    root.addEventListener('focusin', (e) => named(e, true)); root.addEventListener('focusout', (e) => named(e, false));
    root.addEventListener('keydown', (e) => { if (e.target.id === 'hero-name' && e.key === 'Enter') { e.preventDefault(); e.target.blur(); } if (e.target.id === 'tab-name' && e.key === 'Enter') { e.preventDefault(); this.run('tabsave'); } if (e.target.id === 'digits' && e.key === 'Enter' && !this.knocking) { e.preventDefault(); this.run('knock'); } if (e.target.id === 'room-code' && e.key === 'Enter') { e.preventDefault(); this.run('joinonline'); } });
    root.addEventListener('input', (e) => { if (e.target.id === 'hero-name' && this.create) this.create.own = e.target.value; if (e.target.id === 'digits') this.digits = e.target.value; if (e.target.id === 'room-code') this.roomCode = e.target.value.toUpperCase(); if (e.target.id === 'tab-name' && this.naming) this.naming.text = e.target.value; if (e.target.id === 'paste' && e.target.value.trim().length > 12) { const v = e.target.value; e.target.value = ''; this.arrive(v); } if (e.target.id === 'address' && this.invite) { this.invite.address = e.target.value; for (const s of this.invite.slots) if (s.i) { s.sent = false; this.seal(s); } } });
    $('file').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const n = importSave(await f.text()); if (n && this.screen === 'saves') this.run('savesback'); this.toast(n ? `Imported ${n} character${n > 1 ? 's' : ''}` : 'Nothing newer in that file', '#9fe8ff'); } catch { this.toast('That file is not a Shaftermath save', '#ff9a8a'); } this.dirty = true; });
    input.onDevice = (d) => { const was = document.body.dataset.device; document.body.dataset.device = d; this.dirty = true; if (d === 'mouse') this.navKey = null; if (d === 'touch') { this.navKey = null; this.thumbs.build(); } if (d === 'touch' || was === 'touch') { this.hud = {}; this.hooks.layout(); } };
    input.onPad = (on, g) => { this.toast(on ? 'Controller connected' : 'Controller disconnected', '#9fe8ff'); if (on && g.mapping !== 'standard') this.toast('This browser does not know this controller’s layout. Try Chrome, Edge or Safari.', '#ffcf8a'); };
    input.onKind = (id) => { if (usePad(id)) { this.hud = {}; this.dirty = true; } }; // another make of controller has other buttons
    this.buildHud();
  }
  get pad() { return this.input.device === 'pad'; }
  get touch() { return this.input.device === 'touch'; }
  /** Never in co-op: the others are still playing. On a phone a panel covers the whole mine, so the mine waits for you. */
  /** Held upright, where the game does not fit. A code to show somebody does. */
  get upright() { return Boolean(this.tall) && this.screen !== 'reply'; }
  get paused() { return !this.G?.party && (this.screenStops || (this.touch && (this.busy || this.upright))); }
  get screenStops() { return this.screen === 'pause' || this.screen === 'register' || this.screen === 'friends' || this.screen === 'title' || this.screen === 'create' || this.screen === 'perf' || this.screen === 'loot' || this.screen === 'saves' || this.screen === 'arrive' || this.screen === 'joinin' || this.screen === 'iphone' || this.screen === 'passed' || this.screen === 'bench' || (this.screen === 'controls' && this.back !== null); }
  /** A panel or menu is open, so the pad drives that instead of the player. */
  get busy() { return Boolean(this.screen || this.left || this.bag || this.bind); }
  /** The stash tab that is open. */
  /** The ordinary tab that is open. With the Chips tab open, which is number -1, things go to the first. */
  get stash() { const all = tabsOf(this.G.hero); return all[Math.max(0, Math.min(this.tab, all.length - 1))]; }

  attach(G) { this.G = G; this.reading(); this.assay = this.move = null; this.offers = []; this.talk.clear(); this.tab = 0; this.left = null; this.bag = false; this.screen = null; this.reel = null; this.shop = null; this.bind = null; if (G.hero.held) { const it = G.hero.held; G.hero.held = null; if (!autoPlace(G.hero.inv, it)) G.dropItem(it); } this.hud = {}; this.death = null; this.joining = null; this.problem = ''; this.reg = null; this.stocktake(); this.dirty = true; }

  /** Puts an older copy of everything back. What there is now is set aside first, so this can be undone the same way. */
  async turnBack(q) {
    await setAside(true); if (this.G) return; try { goBack(q.text); this.toast(`Back to the copy from ${since(q.at)}. What you had until now is in the same list`, '#9fe8ff'); sfx('lift'); } catch { this.toast('That copy cannot be read. Try another one', '#ff9a8a'); }
    this.points = await points(); this.wrap(); this.dirty = true;
  }
  // ---------- callbacks from the game ----------
  changed() { this.dirty = true; }
  message(text, color) { this.toast(text, color); }
  chat(m) { this.talk.add(m); }
  toast(text, color = '#dfe9ef') { const d = document.createElement('div'); d.textContent = text; d.style.color = color; this.els.toasts.append(d); while (this.els.toasts.children.length > 5) this.els.toasts.firstChild.remove(); setTimeout(() => d.classList.add('out'), 3400); setTimeout(() => d.remove(), 4000); }
  /** Tells a new player one thing at a time. See hints.js. */
  coach(dt) {
    const { G } = this, { p } = G, at = this.stood; if (at?.L !== G.level && G.level.town) this.visits = (this.visits || 0) + 1; this.here = at?.L === G.level ? this.here + dt : 0; this.still = at?.L === G.level && Math.hypot(p.x - at.x, p.y - at.y) < 0.05 ? this.still + dt : 0; this.stood = { L: G.level, x: p.x, y: p.y };
    this.hintT = (this.hintT ?? 2) - dt; if (this.busy || this.screen) return;
    // The next Threat Level has just been opened, by you and in your own mine: said once, in town
    if (this.here > 2.8 && G.level.town && !G.guest && !G.duel && !p.dead && !G.hero.lesson && untried(G.hero) > (G.hero.raised || 1)) { G.hero.raised = untried(G.hero); if (G.hero.renamed) G.hero.renamed = 1; this.openPanel('raise'); sfx('level'); G.save(); return; }
    // Somebody from when there were three Threat Levels: what they knew as Midnight has another name. If a new one is open to them as well, that panel says so
    if (G.hero.renamed && this.here > 2.8 && G.level.town && this.left !== 'raise') { if (G.hero.renamed === true) this.toast(`What was Threat Level Midnight until now is ${TIER_NAMES[3]}. A new Midnight waits above it`, '#ffd27a'); delete G.hero.renamed; G.save(); }
    const told = (settings.told ||= settings.toldSets ? { sets: true } : {}), h = nextHint(G, this, told, this.hintT <= 0 && !this.els.toasts.childElementCount); if (!h) return;
    if (h.id === 'saved') this.nagged = { level: G.hero.level, visit: G.level.town ? this.visits : this.nagged?.visit }; else if (h.keep === 'hero') (G.hero.told ||= {})[h.id] = true; else { told[h.id] = true; saveSettings(); }
    this.hint(h.say(G, this.pad, this.touch)); this.hintT = HINT.gap;
  }
  /** A message with keys drawn in it: 'Press [Q] to heal'. */
  hint(text) {
    for (const o of this.els.toasts.querySelectorAll('.hint')) o.remove(); const d = document.createElement('div'); d.className = 'hint';
    text.split(/\[(.+?)\]/).forEach((s, i) => { if (i % 2) { const k = document.createElement('kbd'); k.innerHTML = signs(esc(s)); d.append(k); } else d.append(s); });
    this.els.toasts.append(d); sfx('ui'); setTimeout(() => d.classList.add('out'), HINT.show * 1000 - 600); setTimeout(() => d.remove(), HINT.show * 1000);
  }
  banner(title, sub, color = '#e8dcc0') { const b = this.els.banner; b.innerHTML = `${title ? `<b style="color:${color}">${esc(title)}</b>` : ''}<span>${esc(sub || '')}</span>`; b.classList.remove('show'); b.classList.toggle('over', Boolean(this.bag || this.left)); void b.offsetWidth; b.classList.add('show'); }
  rumble(a, b, c) { this.input.rumble(a, b, c); }
  save(hero) { if (!saveHero(hero) && !this.saveWarned) { this.saveWarned = true; this.toast('This browser is blocking saves. Export yours from the menu.', '#ff9a8a'); } }
  /** down: teammates can still help. The button waits a moment, so a press meant for the fight does not give up. */
  died(info) { this.deaths.push({ by: info.killer || 'the mine', floor: this.G.level.floor, level: this.G.hero.level }); this.closeAll(); this.death = { ...info, wait: info.down }; this.screen = null; setTimeout(() => { if (!this.G?.p.dead) return; this.screen = 'death'; this.navKey = null; this.dirty = true; }, 1100); setTimeout(() => { if (this.death?.wait) { this.death.wait = false; this.dirty = true; } }, 3500); /* only then: drawing it again would file the memo twice */ }
  revived() { if (this.screen === 'death') this.screen = null; this.death = null; this.confirm = null; this.toast('You are back on your feet', '#7dffb0'); this.dirty = true; }
  /** Hardcore: nobody is left standing. Who they were stays on the screen, also after the others have gone. */
  wiped() { const { G } = this, all = [{ hero: G.hero, floor: G.level.floor }, ...G.party.team.values()]; this.death = { ...this.death, down: false, wait: false, team: all.map((a) => ({ name: a.hero.name, level: a.hero.level, cls: a.hero.cls, floor: a.floor })) }; this.confirm = this.navKey = null; this.closeAll(); this.screen = 'death'; this.dirty = true; }
  hostGone(why) { if (this.G?.wiped) return; this.hooks.alone(why); }
  /** News about a duel. When one starts, whatever you had open closes. */
  duel(what) { if (what === 'start' && this.G.duel) { this.closeAll(); if (this.screen === 'pause' || this.screen === 'register' || this.screen === 'controls' || this.screen === 'friends') this.screen = null; } this.dirty = true; }
  /** The card that asks you to a duel. It stays out of the way, so you can finish a fight before answering. */
  dareCard() {
    const { G, els: { dare: el } } = this, D = G?.dare; this.set('dare', D ? `${D.id}|${this.input.device}|${this.busy}` : '', (v) => {
      el.hidden = !v; if (!v) return; const others = D.seats.filter((s) => s !== G.me), k = this.touch ? ['', ''] : !this.pad ? ['Y', 'N'] : this.busy ? [cap('RT'), cap('LT')] : ['D-pad up', 'D-pad down'];
      el.innerHTML = `<b>${esc(nameOf(G, D.by))} challenges you to a duel</b><small>${others.length ? `${esc(names(G, others))} ${others.length > 1 ? 'are' : 'is'} invited too. ` : ''}Nothing is at stake.${G.level.town ? '' : ' A beacon will mark your place in the mine.'}</small><div class="row"><button class="btn" data-act="dareyes">Accept <em>${k[0]}</em></button><button class="btn" data-act="dareno">Decline <em>${k[1]}</em></button></div><i></i>`;
    }); if (D) this.set('daret', Math.round((D.t / DUEL.ask) * 100), (v) => { const bar = el.querySelector(':scope > i'); if (bar) bar.style.width = `${v}%`; });
  }
  /** What you have just picked up or scanned, if it beats what you wear. One press puts it on, and what it replaces goes into your bag. It waits while a window is open. */
  upgrades(dt) {
    const { G, els: { swap: el } } = this, h = G?.hero; if (G?.fresh?.length) { const has = new Set(h.inv.items.map((e) => e.it)); for (const it of G.fresh.splice(0)) if (advised() && has.has(it) && better(h, it)) this.offers = [...this.offers.filter((o) => o.it !== it), { it, t: SWAP }].slice(-5); }
    const quiet = !G || this.busy || G.p.dead || G.duel || G.dare || G.level.arena; if (!quiet && this.offers.length) { this.offers = this.offers.filter((o) => h.inv.items.some((e) => e.it === o.it) && better(h, o.it)); const o = this.offers.at(-1); if (o && (o.t -= dt) <= 0) this.offers.pop(); }
    const now = this.swap = quiet ? null : this.offers.at(-1) || null; this.late = now ? 0.7 : Math.max(0, (this.late || 0) - dt);
    this.set('swap', now ? `${now.it.uid}|${this.input.device}` : '', (v) => {
      el.hidden = !v; if (!v) return; const f = fitFor(h, now.it), old = h.equip[filledBy(h, f.slot)], key = this.touch ? '' : this.pad ? 'D-pad up' : 'G';
      el.innerHTML = `<img src="${itemUrl(now.it)}" alt=""><span><b style="color:${itemColor(now.it)}">${esc(itemName(now.it))}</b><small>${old ? `Better than your ${esc(itemName(old))}` : 'Better than what you have'}</small><small class="nums">${esc(fitWords(f))}</small></span><button class="btn" data-act="puton">Put it on${key ? ` <em>${key}</em>` : ''}</button><i></i>`;
    }); if (now) this.set('swapt', Math.round((now.t / SWAP) * 100), (v) => { const bar = el.querySelector(':scope > i'); if (bar) bar.style.width = `${v}%`; });
  }
  putOn() {
    const { G, swap: o } = this; if (!o) return; const h = G.hero, f = fitFor(h, o.it), old = f && h.equip[filledBy(h, f.slot)]; this.offers = this.offers.filter((q) => q !== o);
    if (this.wear(h.inv, o.it)) { this.toast(`Now ${['weapon', 'offhand'].includes(f.slot) ? 'using' : 'wearing'}: ${itemName(o.it)}${old ? `. Your ${itemName(old)} is in your bag` : ''}`, itemColor(o.it)); G.save(); } this.dirty = true;
  }
  answerDuel(yes) { const { G } = this, D = G?.dare; if (!D) return; if (yes && G.p.dead) { G.warn('You are down'); return; } G.dare = null; G.party.duel('answer', D.id, yes); if (yes && !G.duel) this.toast('You accepted. Waiting for the others', '#9fe8ff'); sfx(yes ? 'equip' : 'close'); this.dirty = true; }
  /** told: they have just told you a story, so the next one waits for another visit. */
  openPanel(id, told = false) {
    this.confirm = null; this.fusable = null; this.reel = id === 'broker' && this.G.hero.crate ? { ...this.G.hero.crate, t: 1 } : null; this.pick = null; this.tier = undefined; this.desk = 'job'; this.offer = 0; this.left = id; this.bag = WITH_BAG.includes(id); this.tale = null;
    if (id === 'medic') { this.G.p.life = this.G.S.maxLife; this.G.p.energy = this.G.S.maxEnergy; sfx('stim'); }
    // The first thing anyone does is tell you their story. Their panel opens after it
    const pages = !told && this.standing(id) && hear(this.G.hero, id, shiftOf(this.G.run)); if (pages) { this.tellTale(pages); this.bag = false; this.G.save(); return; }
    const said = speak(this.G.hero, id, shiftOf(this.G.run)); if (said) this.line = esc(said);
    if (id === 'quartermaster' && !this.shop) this.stockShop(); if (id === 'clerk') { const m = [...this.G.hero.book].sort((a, b) => b.at - a.at)[0]; this.dot = m ? MEMOS[m.id].dot : ''; }
    this.navKey = null; sfx('open'); this.dirty = true;
  }

  standing(id) { return this.G.level.objs.find((o) => o.npc === id && !o.lost); }
  /** pages: what they say. Without it, everything they have told you so far, with a list to choose from (at -1) if that is more than one chapter. */
  tellTale(pages) {
    const { G, left } = this, o = this.standing(left); if (!o) return; const list = pages ? [] : chapters(G.hero, left), one = list.length < 2;
    this.tale = { who: left, o, list: one ? [] : list, pages: pages || list[0]?.pages || [], at: one ? 0 : -1, again: !pages }; if (one && !this.tale.pages.length) this.tale = null; this.navKey = null; sfx('open'); this.dirty = true;
  }
  /** Plays one from the list. */
  pickTale(i) { const { tale: T } = this; if (!T?.list[i]) return; Object.assign(T, { pages: T.list[i].pages, at: 0, last: i }); this.navKey = null; this.dirty = true; sfx('ui'); }
  /** Turns the page. After the last one their panel opens, or the list if it came from there. */
  turnPage(d) {
    const { tale: T } = this; if (!T || T.at < 0) return; const at = T.at + d, list = T.list.length > 0; if (at < 0 && !list) return; this.navKey = null; this.dirty = true; sfx('ui');
    if (at < T.pages.length && at >= 0) T.at = at; else if (list) T.at = -1; else if (T.again) this.tale = null; else this.openPanel(T.who, true);
  }

  stockShop() {
    const lvl = this.G.hero.level; this.shop = makeGrid(10, 10); this.shopLvl = lvl;
    for (let i = 0; i < 18; i++) { const it = rollItem({ ilvl: lvl + 1, cls: this.G.hero.cls, threat: this.G.run.tier, rarity: rng.chance(0.42) ? 'magic' : 'normal' }); it.known = true; autoPlace(this.shop, it); }
    for (let i = 0; i < 2; i++) { const c = makeChip(CHIPS[rng.int(0, Math.min(3, 1 + Math.floor(lvl / 4)))].id); autoPlace(this.shop, c); }
  }

  // ---------- opening and closing ----------
  toggle(what) {
    if (!this.G || this.screen) return;
    this.bind = null; this.confirm = null;
    if (what === 'bag') { this.bag = !this.bag; if (!this.bag && WITH_BAG.includes(this.left)) this.left = null; } else this.left = this.left === what ? null : what;
    if (!this.busy) this.dropHeldBack();
    this.navKey = null; sfx((what === 'bag' ? this.bag : this.left) ? 'open' : 'close'); this.dirty = true;
  }
  closeAll() { this.left = null; this.tale = null; this.bag = false; this.bind = null; this.confirm = null; this.reel = null; this.dropHeldBack(); this.setHover(null); this.dirty = true; }
  dropHeldBack() { const h = this.G?.hero; if (!h?.held) return; const it = h.held; h.held = null; if (!autoPlace(h.inv, it)) this.G.dropItem(it); }
  escape() {
    if (this.talk.ring) this.talk.close(); else if (this.talk.typing) this.talk.stop(); else if (this.bind) { this.bind = null; this.dirty = true; } else if (this.screen === 'controls') this.run('controlsback'); else if (this.screen === 'friends') this.run('friendsback'); else if (this.screen === 'perf') this.run('perfback'); else if (this.screen === 'loot') this.run('lootback'); else if (this.screen === 'saves') this.run('savesback'); else if (this.screen === 'arrive') this.run('notnow'); else if (this.screen === 'bench') this.run('benchstop'); else if (this.screen === 'join' || this.screen === 'joinin' || this.screen === 'passed') this.run('title'); else if (this.screen === 'connecting' || this.screen === 'reply') this.run('joincancel'); else if (this.screen === 'pause') this.run('resume'); else if (this.screen === 'create') this.run('back'); else if (this.screen === 'tabname') this.run('tabcancel'); else if (this.screen === 'transfer') this.run('movecancel'); else if (this.screen === 'register') this.run('registerback');
    else if (this.screen) return; else if (this.left || this.bag) { this.closeAll(); sfx('close'); } else { this.screen = 'pause'; this.navKey = null; this.dirty = true; sfx('ui'); freshen(); }
  }

  // ---------- every frame ----------
  update(dt) {
    const { input, G } = this, k = input.hits, pad = input.pad;
    if (k.has('escape')) this.escape(); if (k.has('p') && this.screen !== 'create') this.run('perfshow');
    if (k.has('enter') && this.screen === 'create') this.run('start');
    if (this.tale && !this.screen && k.delete('enter')) this.turnPage(1); // and it does not open the chat as well
    if (G?.dare) { if (k.has('y')) this.answerDuel(true); else if (k.has('n')) this.answerDuel(false); }
    if (G && !this.screen) {
      if (k.has('i') || k.has('b')) this.toggle('bag');
      if (k.has('c')) this.toggle('char');
      if (k.has('k')) this.toggle('skills'); if (k.has('x')) { G.swapWeapons(this.bag); this.dirty = true; }
      if (k.has('tab') || k.has('m')) this.cycleMap();
      if (k.has('g')) this.putOn(); if (k.has('q')) G.useStim('stim'); if (k.has('e')) G.useStim('cell'); if (k.has('t')) G.openBeacon(); if (k.has('l')) G.toggleLamp();
      const hs = this.hover?.dataset;
      if (this.left === 'skills' && hs?.act === 'learn') for (let i = 1; i <= 4; i++) if (k.has(String(i))) this.bindSkill(hs.id, i + 1);
    }
    if (pad.on && this.pad) this.padInput(dt); this.talk.update(dt);
    if (G && this.shop && this.shopLvl !== G.hero.level && this.left !== 'quartermaster') this.shop = null;
    this.lookForGames(dt);
    if (this.dirty) this.render();
    if (G) { this.updateHud(dt); this.dareCard(); } this.upgrades(dt); this.els.party.hidden = !G?.party?.team.size || this.els.hud.hidden || this.noTeam; this.els.mapframe.hidden = !(G && settings.map === 1 && !G.level.town) || this.noMap;
    this.els.task.hidden = !G || this.els.hud.hidden || this.noMap || !this.els.task.textContent; this.els.task.classList.toggle('up', this.els.mapframe.hidden);
    this.placeCursor();
  }
  /** Panels open in the middle, so on a narrow window they reach what is in the corners: the map on the right, and your team on the left. */
  crowded() {
    const { panels } = this.els, side = (s) => { const w = panels.querySelector(`.panel.${s}`)?.offsetWidth; return w ? innerWidth / 2 - (panels.childElementCount > 1 ? 18 : 56) - w * (this.scale || 1) : Infinity; };
    this.noMap = !this.touch && side('right') < 240; this.noTeam = !this.touch && side('left') < 210;
  }
  /** Watches for a friend's open game while the title is up, and checks once whether this computer could host. */
  lookForGames(dt) {
    if (this.found?.off || (this.G && this.found) || (this.G && this.screen !== 'friends') || (!this.G && this.screen !== 'title' && this.screen !== 'join') || (this.lookT -= dt) > 0) return;
    this.lookT = 3; findGames().then((f) => {
      const was = JSON.stringify(this.found); this.found = { ...f, host: f.host ?? this.found?.host }; if (this.screen === 'join' && f.game && !this.joining?.by && !this.joining?.line) this.joining = f.game;
      if (this.screen === 'join' && !f.game && !this.problem && !this.joining?.by && !this.joining?.line) { this.problem = 'That game is closed.'; this.dirty = true; } if (JSON.stringify(this.found) !== was) this.dirty = true;
    });
  }
  cycleMap() { settings.map = (settings.map + 1) % 3; saveSettings(); }

  padInput(dt) {
    const { pad } = this.input, h = pad.hit;
    if (this.G?.dare) { const [yes, no] = this.busy ? [BTN.RT, BTN.LT] : [BTN.UP, BTN.DOWN]; if (h[yes] || h[no]) { this.answerDuel(Boolean(h[yes])); return; } } // in a window the D-pad is for moving about
    if (!this.busy) {
      if (h[BTN.MENU]) this.escape();
      if (h[BTN.VIEW]) this.toggle('bag'); if (h[BTN.LEFT]) this.toggle('char'); if (h[BTN.RIGHT]) this.toggle('skills');
      if (h[BTN.RS]) this.G?.swapWeapons(); if (h[BTN.LS]) this.G?.toggleLamp(); if (h[BTN.DOWN]) { if (this.talk.can) this.talk.down = 0.001; else this.cycleMap(); } if (h[BTN.UP]) { if (this.swap) this.putOn(); else if (!(this.late > 0)) this.G?.openBeacon(); } // just too late for the offer is not asking for a beacon
       if (h[BTN.LB]) this.G?.useStim('stim'); if (h[BTN.LT]) this.G?.useStim('cell');
      return;
    }
    // Direction, with a delay before it repeats
    const s = pad.l, dx = pad.held[BTN.RIGHT] || s.x > 0.6 ? 1 : pad.held[BTN.LEFT] || s.x < -0.6 ? -1 : 0, dy = pad.held[BTN.DOWN] || s.y > 0.6 ? 1 : pad.held[BTN.UP] || s.y < -0.6 ? -1 : 0;
    const dir = dx || dy ? `${dx},${dy}` : null;
    if (dir !== this.padDir) { this.padDir = dir; this.repeat = 0.32; if (dir) this.nav(dx, dy); } else if (dir && (this.repeat -= dt) <= 0) { this.repeat = 0.085; this.nav(dx, dy); }
    if (pad.r.m > 0.3) { const sc = this.hover?.closest('.scroll') || this.els.panels.querySelector('.scroll'); if (sc) sc.scrollTop += pad.r.y * 700 * dt; }
    if (h[BTN.RS] && this.G && !this.screen) { this.G.swapWeapons(true); this.dirty = true; return; } // the inventory says so, and there it has to work
    if (h[BTN.A] && this.hover) this.act(this.hover, false);
    else if (h[BTN.X] && this.hover) this.act(this.hover, true);
    else if (h[BTN.Y] && this.G) { if (this.G.hero.held) { this.G.dropItem(this.G.hero.held); this.G.hero.held = null; this.dirty = true; } else if (this.bag) this.run('sort'); }
    else if (h[BTN.B]) { if (this.G?.hero.held) { this.dropHeldBack(); this.dirty = true; } else this.escape(); } else if (h[BTN.MENU] || h[BTN.VIEW]) this.escape();
    else if (this.tale && (h[BTN.LB] || h[BTN.RB])) this.turnPage(h[BTN.RB] ? 1 : -1);
    else if (this.left === 'clerk' && !this.screen && (h[BTN.LB] || h[BTN.RB])) { // step through the tabs on Dot's desk
      const all = deskTabs(this.G), n = all.length; if (!this.G.guest && n) { this.desk = all[(all.indexOf(this.desk) + (h[BTN.RB] ? 1 : n - 1)) % n]; this.navKey = null; this.dirty = true; sfx('ui'); }
    } else if (this.left === 'stash' && !this.screen && (h[BTN.LB] || h[BTN.RB])) { const n = Math.min(tabsOf(this.G.hero).length, TAB_PRICES.length) + 2; this.openTab((this.tab + 1 + (h[BTN.RB] ? 1 : n - 1)) % n - 1);
    } else if (!this.screen && !this.bind && (h[BTN.LB] || h[BTN.RB])) { // step through the main panels
      const order = ['char', 'skills', 'bag'], at = this.left === 'char' ? 0 : this.left === 'skills' ? 1 : 2, to = order[(at + (h[BTN.RB] ? 1 : 2)) % 3];
      this.dropHeldBack(); this.left = to === 'bag' ? null : to; this.bag = to === 'bag'; this.navKey = null; this.dirty = true; sfx('ui');
    }
  }

  scope() { return this.els.modal.childElementCount ? this.els.modal : this.els.panels; }
  /** Where the highlight starts in the shop and the stash: the first square of your own bag. */
  homeOf(all) { return ['quartermaster', 'stash'].includes(this.left) && !this.tale ? all.find((e) => e.dataset.c === 'inv' && e.dataset.x === '0' && e.dataset.y === '0') : null; }
  key(el) { const d = el.dataset; return [d.act, d.c, d.x, d.y, d.s, d.id, d.k, d.t, d.f, d.i, d.d, d.v].join('|'); }
  /** The box a cell stands for: the whole item if one covers it. */
  rectOf(el) {
    if (el.dataset.act === 'cell') { const g = this.gridOf(el.dataset.c), e = g && entryAt(g, +el.dataset.x, +el.dataset.y); if (e) { const box = el.parentElement.getBoundingClientRect(), k = box.width / (g.w * CELL), b = baseOf(e.it); return { left: box.left + e.x * CELL * k, top: box.top + e.y * CELL * k, width: b.w * CELL * k, height: b.h * CELL * k, item: e.it }; } }
    return el.getBoundingClientRect();
  }
  nav(dx, dy) {
    const all = [...this.scope().querySelectorAll('[data-nav]')].filter((e) => e.offsetParent !== null);
    if (!all.length) return;
    if (!this.hover || !all.includes(this.hover)) { this.focusEl(this.homeOf(all) || all[0]); return; }
    const a = this.G?.hero.held ? this.hover.getBoundingClientRect() : this.rectOf(this.hover), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bs = Infinity;
    for (const el of all) {
      if (el === this.hover) continue;
      if (a.item && el.dataset.act === 'cell' && el.dataset.c === this.hover.dataset.c && entryAt(this.gridOf(el.dataset.c), +el.dataset.x, +el.dataset.y)?.it === a.item) continue;
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2 - ax, y = r.top + r.height / 2 - ay;
      const along = dx ? x * dx : y * dy, off = dx ? Math.abs(y) : Math.abs(x);
      const edge = dx ? (dx > 0 ? r.left - (a.left + a.width) : a.left - (r.left + r.width)) : dy > 0 ? r.top - (a.top + a.height) : a.top - (r.top + r.height);
      if (along <= 2 || edge < -Math.min(r.width, r.height) * 0.6) continue;
      const lap = dx ? Math.max(0, Math.abs(y) - (a.height + r.height) / 2) : Math.max(0, Math.abs(x) - (a.width + r.width) / 2), score = Math.max(0, edge) + lap * 3 + off * 0.35;
      if (score < bs) { bs = score; best = el; }
    }
    if (best) { this.focusEl(best); sfx('ui'); }
  }
  focusEl(el) { this.navKey = this.key(el); el.scrollIntoView?.({ block: 'nearest' }); this.setHover(el); }
  setHover(el) {
    if (el === this.hover) { if (el) this.moveTip(); return; }
    this.hover?.classList.remove('focus'); this.hover = el; el?.classList.add('focus'); this.showTip();
  }

  // ---------- grids and held item ----------
  gridOf(c) { return c === 'inv' ? this.G.hero.inv : c === 'stash' ? this.stash : c === 'shop' ? this.shop : null; }
  /** Top-left cell for the held item, centred on the mouse or anchored on the pad's cell. */
  spotFor(el) {
    const held = this.G.hero.held, b = baseOf(held), g = this.gridOf(el.dataset.c); let x = +el.dataset.x, y = +el.dataset.y;
    if (!this.pad) { const box = el.parentElement.getBoundingClientRect(), k = box.width / (g.w * CELL); x = Math.round((this.input.mouse.x - box.left) / (CELL * k) - b.w / 2); y = Math.round((this.input.mouse.y - box.top) / (CELL * k) - b.h / 2); }
    return { x: clamp(x, 0, g.w - b.w), y: clamp(y, 0, g.h - b.h) };
  }
  clickCell(el, second) {
    const { G } = this, h = G.hero, c = el.dataset.c, g = this.gridOf(c), e = entryAt(g, +el.dataset.x, +el.dataset.y);
    if (c === 'shop') { if (h.held) this.sell(h.held, true); else if (e) this.buy(e.it); return; }
    if (h.held) {
      if (h.held.chip && e && !e.it.chip && e.it.sockets) { this.socket(e.it); return; }
      if (c === 'stash' && stow(stashFor(h), h.held)) { G.message(`${h.held.chip} is in your Chips tab`); h.held = null; sfx('drop_chip'); this.stored(c); return; }
      const { x, y } = this.spotFor(el), hit = overlapping(g, h.held, x, y);
      if (!inBounds(g, h.held, x, y) || hit.length > 1) { sfx('error'); return; }
      const it = h.held; h.held = null;
      if (hit.length) { removeItem(g, hit[0].it); h.held = hit[0].it; }
      g.items.push({ it, x, y }); sfx('equip'); this.stored(c); return;
    }
    if (!e) return;
    if (!second) { removeItem(g, e.it); h.held = e.it; sfx('pickup'); this.stored(c); return; }
    this.quick(c, g, e.it);
  }
  /** Right click or X: whatever makes sense for where you are. */
  quick(c, g, it) {
    const { G } = this, h = G.hero;
    if (c === 'stash') { if (autoPlace(h.inv, it)) { removeItem(g, it); sfx('equip'); this.stored(c); } else G.warn('No room in your bag'); return; }
    if (this.left === 'quartermaster') { this.sell(it); return; }
    if (this.left === 'stash') { // chips on their stacks, and the rest in the open tab first, then any other with room
      if (stow(stashFor(h), it)) { removeItem(g, it); sfx('drop_chip'); if (this.tab >= 0) G.message(`${it.chip} is in your Chips tab`); this.stored('stash'); return; }
      const all = tabsOf(h), to = [this.stash, ...all].find((q) => autoPlace(q, it)); if (!to) { G.warn(tabPrice(h) ? 'The stash is full. You can buy another tab' : 'The stash is full'); return; }
      removeItem(g, it); sfx('equip'); if (to !== this.stash || this.tab < 0) G.message(`Put in ${tabCalled(to, all.indexOf(to))}`); this.stored('stash'); return;
    }
    if (!it.known) { this.scan(it); return; }
    if (it.chip) { G.warn(this.pad ? `Pick it up with ${cap('A')}, then place it on a socketed item` : 'Pick it up, then click a socketed item'); return; }
    if (it.relic) { this.use(it); return; }
    this.wear(g, it);
  }
  /** Paperwork from the bag: pages for Tolliver's book are read at once, and a Transfer Order asks first. */
  use(it) {
    const { G } = this, h = G.hero, q = RELICS[it.relic]; if (!h.inv.items.some((e) => e.it === it)) return;
    if (!q.book) { if (!G.level.town || G.duel || G.p.dead) { G.warn('Hand this in at Cinder Point, not down here'); return; } this.move = { it, cls: null }; this.confirm = null; this.screen = 'transfer'; this.navKey = null; this.dirty = true; sfx('ui'); return; }
    if (!h.folk.includes('tolliver')) { G.warn('This is for an assayer. There may still be one alive, walled in below floor 5'); return; }
    if (!learn(stashFor(h), it.relic)) { G.warn('Tolliver has those pages already. Voss would buy them'); return; }
    removeItem(h.inv, it); this.stored('stash'); this.reading(); sfx('job_done'); G.banner(q.name, q.does, q.color);
  }
  /** Nobody finds pages they have read already. */
  reading() { const { G } = this; if (G) G.skip = NOTES.filter((id) => knows(stashFor(G.hero), id)); }
  wear(g, it) { const { G } = this, fit = advised() ? fitFor(G.hero, it) : null, r = equipFromGrid(G.hero, G.S, g, it, fit?.two ? fit.slot : undefined); if (r.ok) { sfx('equip'); G.refresh(); } else if (r.why) G.warn(r.why); return r.ok; }
  /** One kind in the Chips tab: takes one, puts the one you hold on its stack, or sends one to your bag. */
  clickChip(id, second) {
    const { G } = this, h = G.hero, g = stashFor(h);
    if (h.held) { if (!h.held.chip) { G.warn('Only chips go in this tab'); return; } if (!stow(g, h.held)) { G.warn(`There are ${STACK} ${h.held.chip} already`); return; } h.held = null; sfx('drop_chip'); this.stored('stash'); return; }
    const it = takeOut(g, id); if (!it) { sfx('error'); return; } if (!second) { h.held = it; sfx('pickup'); } else if (autoPlace(h.inv, it)) sfx('equip'); else { stow(g, it); G.warn('No room in your bag'); return; } this.stored('stash');
  }
  /** Another tab of the stash. The first one not bought yet can be looked at, the ones after it cannot. */
  openTab(i) { if (i === this.tab && i >= 0 && i < tabsOf(this.G.hero).length && !this.pad && !this.G.hero.held) { this.run('renametab'); return; } if (i > Math.min(tabsOf(this.G.hero).length, TAB_PRICES.length)) { sfx('error'); return; } this.tab = i; this.dirty = true; sfx('ui'); }
  stored(c) { if (c === 'stash') { saveStash(); this.G.save(); } this.dirty = true; } // both, so an item is never in two places or none
  scan(it) {
    const { G } = this;
    if (G.hero.scans < 1) { G.warn('No scan charges. Sable scans for free in town.'); return; }
    G.hero.scans--; this.reveal(it); G.refresh();
  }
  /** It is yours now, and it counts. */
  claim(it) { it.known = true; this.G.got(it); const f = this.G.hero.found; if (it.unique) f.unique++; if (it.set) f.set++; if (it.unique || it.set) news(this.G.hero, 'gem', itemName(it)); }
  /** Something of yours that may be new to the Asset Register. */
  tally(it) { const q = partOf(it); if (q) this.record(...q); }
  record(part, id) {
    const g = stashFor(this.G.hero), was = counts(g); if (!enter(g, part, id)) return; const now = counts(g), { total } = now; saveStash(); this.toast(`Asset Register: ${total.n} of ${total.all}, ${total.pct}%`, '#e6c98a');
    if (now[part].pct === 100) this.banner(`${PARTS[part].name}: all found`, `Asset Register, ${total.pct}% complete`, '#ffd76a'); else if (titleAt(total.pct) !== titleAt(was.total.pct)) this.banner(titleAt(total.pct), `Asset Register, ${total.pct}% complete`, '#ffd76a'); else return; sfx('job_done');
  }
  /** What you already own goes into the register by itself. */
  stocktake() { const { hero } = this.G, g = stashFor(hero), first = !g.seen, n = enterAll(g, [...P.owned(hero), ...this.G.bodies.flatMap((c) => Object.values(c.items || {})).filter(Boolean)]); if (!n) return; saveStash(); if (first && hero.level > 3) this.toast(`The Asset Register is in the menu. ${n} thing${n === 1 ? '' : 's'} you own ${n === 1 ? 'is' : 'are'} in it already`, '#e6c98a'); }
  /** The sound of a good one, and a banner for the best there are. */
  cheer(it) { sfx(isCorker(it) ? 'drop_corker' : it.unique ? 'drop_unique' : it.set ? 'drop_set' : it.rarity === 'rare' ? 'drop_rare' : 'drop_magic'); if (isCorker(it)) { this.banner(itemName(it), 'One of a Kind', CORKER_COLOR); this.G.rumble(1, 1, 700); } }
  reveal(it) { this.claim(it); this.cheer(it); if (!isCorker(it) && RARITY[it.rarity].rank > 1) this.toast(`${RARITY[it.rarity].name}: ${itemName(it)}`, itemColor(it)); const more = joins(this.G.hero, it); if (more) this.toast(more, RARITY.set.color); }
  socket(it) {
    const { G } = this, h = G.hero;
    if (!canSocket(it, h.held)) { G.warn(it.known ? 'No empty sockets' : 'Scan it first'); return; }
    const p = socketChip(it, h.held); h.held = null; sfx('equip');
    if (p) { this.record('proto', p.id); h.found.protocol++; news(h, 'proto', p.name); sfx('protocol'); this.banner(p.name, 'Protocol running', '#ff9d5c'); G.rumble(0.5, 1, 400); }
    G.refresh(); G.save();
  }
  buy(it) {
    const { G } = this, h = G.hero, p = it.back ?? itemPrice(it);
    if (h.credits < p) { G.warn('Not enough credits'); return; }
    if (!autoPlace(h.inv, it)) { G.warn('No room in your bag'); return; }
    h.credits -= p; removeItem(this.shop, it); delete it.back; sfx('credits'); this.dirty = true;
  }
  sell(it, held = false) {
    const h = this.G.hero; it.back = sellPrice(it); h.credits += it.back; // sold by mistake: buy it back for the same
    if (held) h.held = null; else removeItem(h.inv, it);
    while (!autoPlace(this.shop, it)) { const old = this.shop.items.find((e) => e.it.back !== undefined) || this.shop.items[0]; if (!old) break; removeItem(this.shop, old.it); } // no shelf left: what you sold longest ago goes, so the last thing sold can always be bought back
    sfx('credits'); this.dirty = true;
  }
  clickSlot(s, second) {
    const { G } = this, h = G.hero, it = h.held?.chip ? null : h.held;
    if (!it) s = filledBy(h, s); else if (s === 'offhand' && (baseOf(it).hands === 2 || (pairs(it) && (!h.equip.weapon || baseOf(h.equip.weapon).hands === 2)))) s = 'weapon'; // both slots stand for a two-handed weapon, and a pistol or a pick on its own goes in the main hand
    const cur = h.equip[s];
    if (h.held) {
      if (h.held.chip && cur?.sockets) { this.socket(cur); return; }
      if (!slotAccepts(s, h.held, h)) { G.warn(s === 'offhand' && pairs(it) ? (barred(h.cls, baseOf(it).type) ? equipProblem(h, G.S, { ...it, known: true }) : pairFor(baseOf(it).type).cls === h.cls ? `It only goes with another ${baseOf(it).type}` : 'Only a Marine can hold two pistols') : 'That does not go there'); return; }
      const r = equipItem(h, G.S, h.held, s); if (!r.ok) { G.warn(r.why); return; }
      h.held = r.out || null; sfx('equip');
    } else if (cur) { if (second) { if (!autoPlace(h.inv, cur)) { G.warn('No room in your bag'); return; } } else h.held = cur; h.equip[s] = null; sfx('pickup'); }
    G.refresh();
  }
  /** How many of a supply are worth buying: what is missing, or one if that is all it takes to have a better grade. */
  wants(G, k, key) { return Math.max(G.S.stimCap - G.hero[key], soldGrade(G.hero, G.run) > G.hero.grades[k] ? 1 : 0); }
  fillCost(G) { const grade = soldGrade(G.hero, G.run); return [['stim', 'stims'], ['cell', 'cells']].reduce((sum, [k, key]) => sum + this.wants(G, k, key) * P.supplyPrice(G.hero, k, grade), 0); }
  /** Buys one from Doc Imre. False if you cannot pay. */
  supply(G, k) { const h = G.hero, key = P.SUPPLIES[k][3], grade = soldGrade(h, G.run), p = P.supplyPrice(h, k, grade); if (h.credits < p) return false; h.credits -= p; if (h.grades[k]) G.upgrade(k, grade); h[key] = Math.max(h[key], Math.min(P.supplyCap(G, k), h[key] + 1)); return true; }

  gamble(type) {
    const { G } = this, h = G.hero, price = P.gamblePrice(h, type); if (this.reel?.spin) return;
    if (h.crate) { G.warn('Choose one of these three first'); return; } if (h.credits < price) { G.warn('Not enough credits'); return; }
    // The roll is already decided and saved. The reels only reveal it.
    h.credits -= price; h.crate = openCrate(h.level, type, h.cls, G.run.tier); G.save();
    this.reel = { ...h.crate, spin: true, t: 0, stop: [0.7, 1.15, 1.75], shown: [0, 0, 0], tick: 0 }; this.dirty = true;
  }
  spinReels(dt) {
    const r = this.reel; if (!r) return; r.t += dt; if (!r.spin) return; const cells = this.els.panels.querySelectorAll('.reel'); if (!cells.length) return; r.tick -= dt;
    if (r.tick <= 0) { r.tick = 0.06 + r.t * 0.05; cells.forEach((c, i) => { if (r.shown[i]) return; const q = rng.pick(['magic', 'rare', 'magic', 'set', 'unique']); c.innerHTML = `<img src="${itemUrl({ base: `${r.type}1`, rarity: q })}" alt="">`; c.style.setProperty('--w', RARITY[q].color); }); sfx('reel'); }
    r.items.forEach((it, i) => { if (r.t < r.stop[i] || r.shown[i]) return; r.shown[i] = 1; this.dirty = true; sfx('reel_stop', i / 2); if (RARITY[it.rarity].rank > 1) this.cheer(it); });
    if (r.t <= 1.95) return; const top = r.items.reduce((a, b) => (worth(b) > worth(a) ? b : a)); r.spin = false; r.t = 0; this.dirty = true; this.navKey = this.key({ dataset: { act: 'keep', i: '0' } });
    this.line = { magic: '“Better than nothing. Barely.”', rare: '“Now that is worth the walk.”', set: '“There are more of those out there.”', unique: isCorker(top) ? '“No. No, no, no. Give that back.”' : '“...I should have charged more.”' }[top.rarity];
  }
  /** Takes one thing out of an open crate. The rest are gone. */
  keep(i) {
    const { G } = this, h = G.hero, r = this.reel, it = h.crate?.items[i]; if (!it || !r || r.spin || r.t < 0.25) return; // a moment's grace, for anyone still pressing the button that rolled
    if (!autoPlace(h.inv, it)) { G.warn('No room in your bag. The crate can wait'); return; }
    if (h.crate.items.some((o) => worth(o) > worth(it))) this.line = '“You are leaving that one here? I accept.”'; h.crate = null; r.took = i; this.claim(it); sfx('equip'); this.navKey = this.key({ dataset: { act: 'gamble', t: r.type } }); G.refresh(); G.save(); this.dirty = true;
  }

  // ---------- actions ----------
  /** The choice has only just opened. Whoever was still pressing the button that spent the points has not seen it yet, so nothing is picked for a moment. */
  get settling() { return performance.now() - (this.chose ?? -1e9) < 600; }
  /** Opens the two versions of a skill. */
  choose(id) { this.bind = id; this.forms = true; this.chose = performance.now(); this.navKey = null; sfx('ui'); this.dirty = true; }
  bindSkill(id, slot) {
    const h = this.G.hero; if (id !== 'attack' && (!h.skills[id] || SKILLS[id].type === 'passive')) { this.G.warn('Learn it first'); return; }
    const old = h.slots.indexOf(id); if (old >= 0) h.slots[old] = h.slots[slot];
    h.slots[slot] = id; this.bind = null; sfx('equip'); this.dirty = true;
  }
  run(act, data = {}) { this.act({ dataset: { act, ...data }, getAttribute: () => null }, false); }
  act(el, second) {
    const d = el.dataset, { G } = this, h = G?.hero;
    if (el.getAttribute('aria-disabled') === 'true') { sfx('error'); return; }
    if (!['delete', 'respec', 'giveup', 'goback', 'movesign', 'mine'].includes(d.act)) this.confirm = null; // these ask twice
    const click = () => sfx('ui');
    switch (d.act) {
      case 'cell': this.clickCell(el, second); break;
      case 'slot': this.clickSlot(d.s, second); break;
      case 'close': this.closeAll(); click(); break;
      case 'beacon': G.openBeacon(); break;
      case 'lamp': G.toggleLamp(); break;
      case 'set': if (Boolean(+d.i) !== Boolean(h.set2)) G.swapWeapons(true); break;
      case 'sort': sortGrid(h.inv); sfx('equip'); break;
      case 'sortstash': sortGrid(this.stash); saveStash(); sfx('equip'); break;
      case 'stab': this.openTab(+d.i); break;
      case 'chip': this.clickChip(d.id, second); break;
      case 'stowall': { const n = stowAll(stashFor(h), h.inv); if (!n) { sfx('error'); break; } sfx('drop_chip'); G.message(`${n} chip${n > 1 ? 's' : ''} put in your Chips tab`); this.stored('stash'); break; }
      case 'renametab': if (this.tab < 0 || this.tab >= tabsOf(h).length) break; this.naming = { g: this.stash, i: this.tab, text: cleanName(this.stash.name) }; this.screen = 'tabname'; sfx('ui'); break;
      case 'codex': this.codex = d.k; click(); break;
      case 'assay': this.assay[d.k] = d.v; click(); break;
      case 'moveto': this.move.cls = d.k; this.confirm = null; click(); break;
      case 'movecancel': this.move = this.screen = this.confirm = null; click(); break;
      case 'movesign': {
        const { it, cls } = this.move || {}; if (!cls) break; if (this.confirm !== 'move') { this.confirm = 'move'; click(); break; } this.confirm = null; const at = h.inv.items.find((e) => e.it === it); if (!at || !G.level.town) { this.move = this.screen = null; break; }
        removeItem(h.inv, it); if (!changeClass(h, cls)) { h.inv.items.push(at); sfx('error'); this.toast('Make some room in your bag first', '#ffcf8a'); break; }
        this.move = this.screen = null; G.retrained(); sfx('level'); G.banner(CLASSES[cls].name, 'Every point is yours to spend again', CLASSES[cls].trim); this.left = 'skills'; this.hud = {}; break;
      }
      case 'buytab': if (buyTab(h)) { G.save(); sfx('credits'); G.message(`Stash tab ${this.tab + 1} is yours`, '#ffd76a'); } else sfx('error'); break;
      case 'attr': { const n = Math.min(second ? 5 : 1, h.attrPoints); h.attrPoints -= n; h.attrs[d.k] += n; click(); G.refresh(); break; }
      case 'learn': if (!second && canPick(h, d.id)) { this.choose(d.id); break; } if (second) { if (h.skills[d.id] && SKILLS[d.id].type !== 'passive') { this.bind = d.id; this.forms = false; this.navKey = null; click(); } else G.warn(SKILLS[d.id].type === 'passive' ? 'Passives are always on' : 'Learn it first'); } else if (learnSkill(h, d.id)) { sfx('drop_magic'); G.refresh(); if (canPick(h, d.id)) this.choose(d.id); } else sfx('error'); break;
      case 'form': this.choose(d.id); break;
      case 'formset': if (this.settling) break; if (pickForm(h, d.id, +d.i, G.level.town && !G.duel)) { this.bind = null; reshape(G, d.id); sfx('protocol'); G.message(`${SKILLS[d.id].name}: ${FORMS[d.id][d.i - 1].name}`, '#8fd6ff'); G.save(); } else sfx('error'); break;
      case 'bindto': this.bindSkill(this.bind, +d.i); break;
      case 'bindcancel': this.bind = null; click(); break;
      case 'bar': this.toggle('skills'); break;
      case 'open': this.toggle(d.p); break;
      case 'menu': this.escape(); break;
      case 'page': this.turnPage(+d.d); break;
      case 'retell': this.tellTale(); break;
      case 'chapter': this.pickTale(+d.i); break;
      case 'told': this.tale = null; this.navKey = null; this.dirty = true; sfx('ui'); break;
      case 'supply': if (this.supply(G, d.k)) sfx('credits'); break;
      case 'fill': for (const [k, key] of [['stim', 'stims'], ['cell', 'cells']]) while (this.wants(G, k, key) > 0 && this.supply(G, k)); sfx('credits'); break;
      case 'respec': if (this.confirm !== 'respec') { this.confirm = 'respec'; click(); } else { this.confirm = null; h.credits -= resetCost(h); respec(h); G.pets = []; sfx('level'); G.refresh(); this.toast('All points refunded', '#9fe8ff'); } break;
      case 'scanall': { for (const it of [...h.inv.items.map((e) => e.it), ...Object.values(h.equip), ...Object.values(h.alt || {})]) if (it && !it.known) { this.reveal(it); } G.refresh(); break; }
      case 'gamble': this.gamble(d.t); break;
      case 'keep': this.keep(+d.i); break;
      case 'survey': { const p = surveyPrice(h); if (h.credits >= p && h.survey !== G.run.seed) { h.credits -= p; h.survey = G.run.seed; sfx('credits'); this.toast('Hidden rooms are on your map of this mine', '#c98bff'); G.save(); } break; }
      case 'meal': { const p = mealPrice(h); if (h.credits >= p && !(h.meal?.seed === shiftOf(G.run) && h.meal.id === d.k)) { h.credits -= p; h.meal = { id: d.k, seed: shiftOf(G.run) }; sfx('stim'); G.refresh(); G.save(); } break; }
      case 'choose': this.pick = P.workable(G, this.left)[+d.i] || null; click(); break;
      case 'work': { // Brannigan's drill or Quill's bench, on the item picked from the list
        const it = this.pick, dig = this.left === 'brannigan', p = it && (dig ? drillPrice(it) : rerollPrice(it)); if (!it || !(dig ? canDrill(it) : canReroll(it)) || !P.workable(G, this.left).includes(it) || h.credits < p) break;
        h.credits -= p; if (dig) { drill(it); sfx('hit_metal'); sfx('equip'); } else { reroll(it, undefined, h.cls); sfx('reel_stop', 1); sfx(it.rarity === 'rare' ? 'drop_rare' : 'drop_magic'); } G.refresh(); G.save(); break;
      }
      case 'pick': { const s = +d.i; if (!this.sitOut.delete(s)) this.sitOut.add(s); click(); break; }
      case 'dare': G.party?.duel('ask', [...G.party.team.keys()].filter((s) => !this.sitOut.has(s))); sfx('bell'); break;
      case 'daroff': if (G.wait) G.party?.duel('cancel', G.wait.id); click(); break;
      case 'puton': this.putOn(); break;
      case 'dareyes': case 'dareno': this.answerDuel(d.act === 'dareyes'); break;
      case 'fuse': { const tabs = tabsOf(h), r = fuse([h.inv, ...tabs], d.id, stashFor(h)), n = r && !r.stacked ? tabs.indexOf(r.to) + 1 : 0; if (!r) break; sfx('drop_chip'); if (r.stacked) G.message(`${r.it.chip} is in your Chips tab`); else if (n) G.message(`${r.it.chip} is in ${tabs.length > 1 ? tabCalled(r.to, n - 1) : 'your stash'}`); if (r.from.some((g) => g !== h.inv)) this.stored('stash'); break; }
      case 'ride': { const f = +d.f; this.closeAll(); sfx('lift'); if (G.level.floor === 0 && f) this.shop = null; G.enter(f, 'lift'); break; }
      case 'mine': { // to another Threat Level. Twice, if somebody else would notice
        const k = d.k === 'over' ? 'over' : +d.k, was = h.run; if (leaving(G).length && this.confirm !== `mine${k}`) { this.confirm = `mine${k}`; click(); break; }
        this.closeAll(); this.shop = null; sfx('lift'); G.changeMine(k); if (h.run !== was) this.openPanel('lift'); break;
      }
      case 'desk': this.openPanel('clerk'); break;
      case 'tab': this.desk = d.k; click(); break;
      case 'tier': this.tier = +d.t; click(); break;
      case 'offer': this.offer = +d.i; click(); break;
      case 'newshift': case 'plainshift': {
        const t = deskTier(this, G), was = shiftOf(h.run), kind = this.desk, o = d.act === 'newshift' ? G.offers(t)[this.offer ?? 0] : null; this.closeAll(); this.shop = null; sfx('lift');
        if (kind === 'daily') G.dailyShift(t); else if (kind === 'over') G.overShift(); else if (o) G.takeJob(t, o); else G.newShift(t);
        if (shiftOf(h.run) !== was) this.openPanel('lift'); break; // you are standing at it, so it is ready to go
      }
      case 'boast': { const said = () => this.toast('Copied. Paste it to a friend', '#9fe8ff'), not = () => this.toast(boast(h.daily), '#ffe45c'); click(); if (h.daily?.best) navigator.clipboard?.writeText(boast(h.daily)).then(said, not) ?? not(); break; }
      case 'collect': G.collect(); break;
      case 'resume': this.screen = null; click(); break;
      case 'controls': this.back = this.screen; this.screen = 'controls'; click(); break;
      case 'controlsback': this.screen = this.back; click(); break;
      case 'register': this.screen = 'register'; click(); break;
      case 'registerback': this.screen = 'pause'; click(); break;
      case 'regtab': this.reg = { tab: d.v, page: 0, pick: null }; click(); break;
      case 'regpage': this.reg.page = Math.max(0, this.reg.page + +d.d); this.reg.pick = null; click(); break;
      case 'regpick': this.reg.pick = d.v; click(); break;
      case 'vol': if (settings.muted) settings.muted = false; settings.volume = clamp(Math.round(settings.volume * 10 + +d.d) / 10, 0, 1); setVolume(settings.volume, settings.volume === 0); saveSettings(); click(); break;
      case 'music': settings.music = clamp(Math.round(settings.music * 10 + +d.d) / 10, 0, 1); setVolume(settings.volume, settings.muted, settings.music); saveSettings(); click(); break;
      case 'score': settings.score = settings.score === 'heavy' ? 'baroque' : 'heavy'; setScore(settings.score); saveSettings(); click(); break;
      case 'graphics': { const all = ['classic', 'low', 'medium', 'high', 'ultra', 'auto'], i = Math.max(0, all.indexOf(settings.graphics)); settings.graphics = settings.graphics === 'auto' && d.d < 0 && support.now ? support.now : all[clamp(i + +d.d, 0, all.length - 1)]; delete settings.auto; if (support.gone) { support.ok = true; support.gone = false; } saveSettings(); // choosing Auto again makes it look again
         this.hooks.graphics?.(); click(); break; }
      case 'perf': this.perfBack = this.screen; this.screen = 'perf'; click(); break;
      case 'perfback': this.screen = this.perfBack; click(); break;
      case 'loot': this.lootBack = this.screen; this.screen = 'loot'; click(); break;
      case 'lootback': this.screen = this.lootBack || 'pause'; click(); break;
      case 'lootcue': { const k = d.k, f = (settings.loot = lootFilters(settings.loot)); if (Object.hasOwn(LOOT_CUE, k)) { f[k] = !f[k]; saveSettings(); } click(); break; }
      case 'perfshow': settings.perf = !settings.perf; saveSettings(); click(); break;
      case 'moves': settings.moves = !(settings.moves ?? !CALM.matches); saveSettings(); this.hooks.graphics?.(); click(); break;
      case 'pixels': settings.pixels = settings.pixels === 'full' ? 'auto' : 'full'; saveSettings(); this.hooks.graphics?.(); click(); break;
      case 'bench': if (G?.party) break; click(); this.screen = 'bench'; this.hooks.bench(); break;
      case 'benchstop': this.hooks.benchStop(); break;
      case 'benchcopy': { const text = report(this.bench, machine().replace(/, window.*/, '')), said = () => this.toast('Copied', '#9fe8ff'), not = () => this.toast('The browser would not copy it', '#ff9a8a'); click(); navigator.clipboard?.writeText(text).then(said, not) ?? not(); break; }
      case 'type': this.talk.close(); this.talk.type(); break;
      case 'chat': settings.chat = settings.chat === false; saveSettings(); click(); break;
      case 'buttons': { const l = Object.keys(BUTTONS); settings.buttons = l[(l.indexOf(settings.buttons || 'auto') + 1) % l.length]; saveSettings(); this.hud = {}; click(); break; }
      case 'advice': settings.advice = advised() ? 'classic' : 'fit'; saveSettings(); click(); break;
      case 'numbers': settings.numbers = !settings.numbers; saveSettings(); click(); break;
      case 'export': if (G) G.save(); hold(true); exportSave().then((ok) => { if (ok) { this.toast('Backed up. Keep the file somewhere other than this device', '#9fe8ff'); this.dirty = true; } }); break;
      case 'saves': if (G) G.save(); this.savesBack = this.screen; this.problem = ''; this.screen = 'saves'; this.wrap(); this.confirm = null; if (!G) points().then((l) => { this.points = l; this.dirty = true; }); click(); break;
      case 'goback': { const q = this.points?.find((e) => String(e.at) === d.at); click(); if (!q || G) break; if (this.confirm !== d.at) { this.confirm = d.at; break; } this.confirm = null; this.turnBack(q); break; }
      case 'iphone': this.screen = 'iphone'; click(); break;
      case 'lighter': settings.graphics = 'low'; saveSettings(); this.cut = null; this.hooks.graphics?.(); this.toast('Graphics are on Low now', '#9fe8ff'); click(); break;
      case 'copypage': copy(page()).then((ok) => this.toast(ok ? 'Copied. Open Safari and paste it at the top' : 'The browser would not copy it', ok ? '#9fe8ff' : '#ff9a8a')); click(); break;
      case 'copyinvite': copy(this.joining.url).then((ok) => this.toast(ok ? 'Copied. Open the game from your Home Screen' : 'The browser would not copy it', ok ? '#9fe8ff' : '#ff9a8a')); click(); break;
      case 'joinin': if (this.joining?.spent) this.joining = null; this.problem = ''; this.byLink = false; this.roomCode ||= settings.roomCode || ''; this.screen = 'joinin'; if (!this.touch) setTimeout(() => $('room-code')?.select()); click(); break;
      case 'rejoin': if (this.rejoining || !this.rejoinCode || !G) break; this.rejoining = true; G.save(); click(); this.hooks.rejoin(G.hero.id, this.rejoinCode).catch((e) => { this.toast(e?.message || 'Could not rejoin that room', '#ff9a8a'); }).finally(() => { this.rejoining = false; this.dirty = true; }); break;
      case 'joinonline': { const code = String(this.roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); this.problem = ''; if (!/^[A-Z0-9]{4,8}$/.test(code)) { this.problem = 'Enter a 4 to 8 character room code'; click(); break; } this.roomCode = code; this.joining = { name: `Room ${code}`, players: 1, hardcore: false, online: true, code }; this.screen = 'join'; click(); break; }
      case 'bylink': this.problem = ''; this.byLink = !this.byLink; click(); break;
      case 'knock': this.knock(); click(); break;
      case 'unknock': this.knocking = false; this.hooks.away(); this.hooks.ready(); click(); break;
      case 'pastein': click(); navigator.clipboard.readText().then((t) => this.arrive(t), () => { this.problem = 'The browser would not hand it over. Press and hold the box, and choose Paste'; this.dirty = true; }); break;
      case 'savesback': this.screen = this.savesBack; this.problem = ''; click(); break;
      case 'send': this.send(d.id); click(); break;
      case 'takein': { const { hero: a } = this.arrived; if (takeIn(a)) this.toast(`${a.name} is here`, '#9fe8ff'); this.arrived = null; this.screen = this.joining ? 'join' : 'title'; sfx('lift'); break; }
      case 'notnow': this.arrived = null; this.screen = this.joining ? 'join' : 'title'; click(); break;
      case 'report': copy(this.hooks.report()).then((ok) => this.toast(ok ? 'Copied. Add what went wrong and send it' : 'The browser would not copy it', ok ? '#9fe8ff' : '#ff9a8a')); click(); break;
      case 'import': $('file').click(); break;
      case 'quit': this.rejoinCode = null; this.leaveGame(); click(); break;
      case 'giveup': if (h.hardcore && this.confirm !== 'giveup') { this.confirm = 'giveup'; click(); break; } this.confirm = null; if (h.hardcore) this.leaveGame(); else { this.screen = null; G.respawn(); } break;
      case 'friends': this.problem = ''; this.friendsMode = null; this.screen = 'friends'; this.lookT = 0; click(); break;
      case 'friendsonline': this.problem = ''; this.friendsMode = 'online'; click(); break;
      case 'friendslocal': this.problem = ''; this.friendsMode = 'local'; click(); break;
      case 'friendsroot': this.problem = ''; this.friendsMode = null; click(); break;
      case 'friendsback': if (this.friendsMode && !this.hosting && !this.invite) { this.friendsMode = null; this.problem = ''; click(); break; } this.screen = this.hosting || G.party ? null : 'pause'; this.problem = ''; click(); break;
      case 'onlinehost': this.problem = ''; this.rejoinCode = null; this.hosting = {}; click(); this.hooks.onlineHost().then((l) => { this.hosting = l; }, (e) => { this.hosting = null; this.problem = e.message; }).finally(() => { this.navKey = null; this.dirty = true; }); break;
      case 'copycode': copy(this.hosting?.code || '').then((ok) => this.toast(ok ? 'Copied room code' : 'The browser would not copy it', ok ? '#9fe8ff' : '#ff9a8a')); click(); break;
      case 'host': this.problem = ''; this.hosting = {}; click(); this.hooks.host().then((l) => { this.hosting = l; this.helper = false; }, (e) => { this.hosting = null; this.helper = Boolean(e.helper); this.problem = e.message; }).finally(() => { this.navKey = null; this.dirty = true; }); break;
      case 'unhost': this.hooks.unhost(); this.hosting = null; this.invite = null; this.friendsMode = null; click(); break;
      case 'invite': this.problem = ''; this.invite ||= { slots: Array.from({ length: SEATS - 1 }, (_, i) => ({ n: i + 1 })) }; click(); break;
      case 'nohelp': this.invite.help = !this.invite.help; click(); break;
      case 'again': this.invite.last = null; this.problem = ''; this.els.modal.firstElementChild?.scrollTo?.(0, 0); click(); break;
      case 'bare': this.invite.bare = true; this.problem = ''; click(); break;
      case 'trail': this.trail = !this.trail; click(); break;
      case 'copytrail': copy(trails()).then((ok) => this.toast(ok ? 'Copied. Paste it into a message' : 'The browser would not copy it', ok ? '#9fe8ff' : '#ff9a8a')); click(); break;
      case 'links': this.invite.links = !this.invite.links; this.problem = ''; click(); break;
      case 'lens': this.problem = ''; this.eye ||= new Eye((t) => this.seen(t), () => { if (this.eye?.state === 'off') { if (this.eye.problem && this.invite) this.invite.bare = true; this.problem = this.eye.problem || this.problem; this.eye = null; } this.dirty = true; }); click(); break;
      case 'lensnext': this.eye?.next(); click(); break;
      case 'lensoff': this.eye?.close(); click(); break;
      case 'sendinvite': { const s = this.invite.slots[d.i - 1]; if (s.failed) { s.failed = false; this.problem = ''; } else { this.pass(s.url, `Copied. Send it to friend ${s.n}, and open what they send back`); s.sent = true; } click(); break; }
      case 'copyreply': this.pass(this.passed.url, 'Copied. Paste it under Play with friends, in the browser with your game in it'); click(); break;
      case 'sendreply': this.pass(this.reply.url, `Copied. Send it to ${this.joining.name}, and keep this page open`); click(); break;
      case 'kick': { const a = G.party?.team.get(+d.i); if (a) { a.link.send([['bye', 'removed']]); setTimeout(() => G.party?.lose(a), 100); } click(); break; }
      case 'joinlist': this.joining = this.found.game; this.problem = ''; this.screen = 'join'; click(); break;
      case 'title': this.joining?.line?.close(); this.knocking = false; this.hooks.away(); this.joining = this.asked = this.passed = null; this.problem = ''; this.screen = 'title'; click(); break;
      case 'join': this.connect(d.id); click(); break;
      case 'joincancel': this.attempt = null; if (this.joining.line) { this.joining.line.close(); this.joining = null; this.run('joinin'); break; } this.reply?.close(); if (this.reply) { this.joining.spent = true; this.joining.trace = this.reply.trace; } this.problem = this.reply ? `You stopped waiting. ${this.anew()}` : ''; this.reply = null; this.screen = 'join'; click(); break;
      case 'respawn': this.screen = null; G.respawn(); break;
      case 'play': click(); this.hooks.play(d.id); break;
      case 'delete': if (this.confirm === d.id) { deleteHero(d.id); this.confirm = null; } else this.confirm = d.id; click(); break;
      case 'tabcall': this.naming.text = d.k; $('tab-name')?.blur(); this.run('tabsave'); break;
      case 'tabsave': { const { g, text } = this.naming || {}, name = cleanName(text); if (g) { if (name) g.name = name; else delete g.name; saveStash(); sfx('equip'); } this.naming = this.screen = null; break; }
      case 'tabcancel': this.naming = this.screen = null; click(); break;
      case 'create': this.create = { cls: 'marine', name: T.randomName(), own: '', typing: false, hardcore: Boolean(this.joining?.hardcore), lesson: firstTime() }; this.screen = 'create'; click(); break;
      case 'lesson': this.create.lesson = !this.create.lesson; click(); break;
      case 'skiplesson': { const l = h?.lesson; if (!l) break; l.off = !l.off; if (l.off) { taught(); this.toast('No more tutorial. The menu brings it back', '#9fe8ff'); } G.save(); click(); if (this.screen) this.screen = null; break; }
      case 'pickclass': this.create.cls = d.k; click(); break;
      case 'reroll': $('hero-name')?.blur(); this.create.name = T.randomName(); this.create.own = ''; click(); break;
      case 'hardcore': this.create.hardcore = !this.create.hardcore; click(); break;
      case 'back': this.screen = this.joining ? 'join' : 'title'; click(); break;
      case 'start': { const c = this.create, hero = createHero(c.own.trim() || c.name, c.cls, c.hardcore); if (c.lesson) begin(hero); else taught(); saveHero(hero); sfx('lift'); if (this.joining) this.connect(hero.id); else this.hooks.play(hero.id); break; }
      default: return;
    }
    if (['create', 'back', 'register', 'registerback', 'controls', 'controlsback', 'quit', 'resume', 'friends', 'friendsonline', 'friendslocal', 'friendsroot', 'friendsback', 'onlinehost', 'perf', 'perfback', 'loot', 'lootback', 'bench', 'benchstop', 'unhost', 'joinlist', 'title', 'joinin', 'joinonline', 'iphone', 'lighter', 'join', 'joincancel', 'saves', 'savesback', 'takein', 'notnow'].includes(d.act)) this.navKey = null;
    this.dirty = true;
  }

  /** Puts every character into a link while the Saves screen is open, because a browser only shares or copies right after a press. */
  wrap() { const links = this.links = {}; for (const h of loadHeroes()) if (!h.dead) pack('hero', forLink(h)).then((code) => { links[h.id] = page() + code; }); }
  send(id) {
    this.pass(this.links[id], 'Copied. Send it to yourself and open it on the other device');
  }
  /** Hands a link over: a phone asks where it should go, anything else copies it. */
  pass(url, said) {
    if (!url) return; const put = () => copy(url).then((ok) => this.toast(ok ? said : 'The browser would not copy it', ok ? '#9fe8ff' : '#ff9a8a'));
    if (this.touch && navigator.share) navigator.share({ title: 'Shaftermath', url }).catch((e) => { if (e.name !== 'AbortError') put(); }); else put();
  }
  // ---------- inviting by link ----------
  /** Keeps a link ready for everybody who is still to come, three at most, each for one friend. It looks again whenever the screen is drawn: a friend who has left, or a try that failed, makes room for a new link. */
  fill() {
    const v = this.invite, { G } = this; if (!v || !G || G.guest) return; const team = G.party ? [...G.party.team.values()] : [];
    v.slots = v.slots.map((s) => { s.who = s.link && team.find((a) => a.link === s.link); if (s.who) s.in = true; return s.link && !s.who && (s.in || s.link.closed) ? { n: s.n } : s; });
    for (const a of team) if (!v.slots.some((s) => s.who === a)) { const s = v.slots.find((q) => !q.link && !q.sent) || v.slots.find((q) => !q.link); if (s) Object.assign(s, { link: a.link, who: a, in: true, i: null }); }
    for (const s of v.slots) if (!s.link && !s.failed) { if (!s.making && (!s.i || (!s.near && !s.sent && this.eye?.state === 'on'))) this.ask(s); else if (s.url && !s.sent && s.size !== team.length) this.seal(s); }
  }
  /** Makes the link for one of them, and another once the camera is on: a page that may use the camera is also told this device's real address, and some networks pass on nothing else. Whoever has scanned the first one can still use it. */
  async ask(s) { const was = s.i || null, near = this.eye?.state === 'on'; s.making = true; try { const i = await this.hooks.invite(); if (!s.link) { s.i = i; s.was = was; } await this.seal(s); s.near = near || shows(i.pc?.localDescription?.sdp); } catch (e) { s.near = near; if (!was) { s.failed = true; s.i = null; this.problem = e.message; } } s.making = false; this.dirty = true; }
  /** Draws again when there is something new to say about an attempt to connect, or at every line while the details are open. */
  follow(t) { let was = ''; if (t) t.changed = () => { const now = t.state + t.said; if (now === was && !this.trail) return; was = now; this.dirty = true; }; return t || null; }
  /** Puts an invitation into a link, again if an address was typed in or somebody has joined since. The address field is being typed in, so that is not drawn. */
  async seal(s) { const { i } = s; if (!i) return; s.size = this.G?.party?.team.size || 0; const code = await this.hooks.sealed(i, this.invite?.address); if (s.i === i) s.url = page() + code; }
  /** A friend's reply. It may have been opened in a new tab, which then hands it to the one with the game in it. text: the link as it came. */
  async answered(json, text = '') {
    const d = JSON.parse(json); if (!this.G || this.G.guest) { const said = await this.hooks.handOver(json); if (this.G) this.toast(said === 'taken' ? 'Passed on to your game in the other tab' : 'That reply is not for this game', '#ffcf8a'); else { this.passed = { said, url: page() + text.slice(text.indexOf('#')) }; this.screen = 'passed'; } return; }
    const v = this.invite, s = v?.slots.find((q) => !q.busy && [q.i, q.was].some((i) => i && i.id === d?.id)); if (!s || !this.hooks.waiting(d.id)) { this.problem = v && !v.links ? 'That code has been used already. Ask them to scan the one that is here now' : 'That reply is for a link that has been used already. Send that friend a link of their own'; this.dirty = true; if (this.screen !== 'friends') this.toast('That link has been used already', '#ff9a8a'); return; }
    s.busy = true; s.trace = this.follow([s.i, s.was].find((i) => i?.id === d.id)?.trace); v.last = null; s.slow = false; setTimeout(() => { if (s.busy) { s.slow = true; this.dirty = true; } }, 2500); this.problem = ''; this.dirty = true;
    try { s.link = await this.hooks.letIn(d); s.i = s.was = null; s.busy = false; if (this.screen !== 'friends') this.toast(`Friend ${s.n} is connected`, '#9fe8ff'); } catch (e) { v.slots = v.slots.map((q) => (q === s ? { n: s.n } : q)); v.help = true; v.last = e.trace || s.trace; this.problem = `${e.message}. There is a new ${v.links ? 'link' : 'code'} for friend ${s.n}, to try again`; }
    this.navKey = null; this.dirty = true;
  }
  /** Somebody comes in by link, from the address bar or pasted under Join a friend or Saves. While a game is running they wait at the title screen. */
  async arrive(text) {
    this.problem = ''; try {
      const { kind, json } = await unpack(text); if (kind === 'reply') { await this.answered(json, text); this.navKey = null; this.dirty = true; return; }
      if (kind === 'back') { if (!this.hooks.knocked(JSON.parse(json))) throw new Error('That one is too old. Type the code again'); return; }
      if (kind === 'join' && this.screen === 'friends') throw new Error(this.invite && !this.invite.links ? 'That is an invitation. They pick a character first, and then their screen has a code for you' : 'That is an invitation, for a friend to open. Paste what they send back');
      if (kind === 'join') { this.asked = readInvite(JSON.parse(json)); this.asked.url = page() + text.slice(text.indexOf('#')); if (this.G) this.toast(`Save and quit to the title screen to join ${this.asked.name}`, '#9fe8ff'); else this.welcome(); this.navKey = null; this.dirty = true; return; }
      this.arrived = { hero: fromLink(json) };
      if (this.G) this.toast(`${this.arrived.hero.name} is waiting at the title screen`, '#9fe8ff'); else this.welcome();
    } catch (e) { if (!this.G && this.screen === 'title' && kindOf(text) === 'join') { this.byLink = false; this.screen = 'joinin'; this.hooks.ready(); } /* it stays up, and there is a way to try again */ if (['saves', 'friends', 'joinin'].includes(this.screen)) this.problem = e.message; else this.toast(e.message, '#ff9a8a'); }
    this.navKey = null; this.dirty = true;
  }
  /** What the camera has read, from a friend's screen. */
  seen(text) { if (!kindOf(text)) { this.problem = 'That code is not from this game'; this.dirty = true; return false; } sfx('equip'); this.arrive(text); return true; }
  welcome() { if (this.asked) { this.joining = this.asked; this.asked = null; this.problem = ''; this.screen = 'join'; if (this.upright) this.hooks.layout?.(); return; } // an upright phone says something else then
    const a = this.arrived; if (!a) return; a.how = against(a.hero); a.mine = loadHeroes().find((h) => h.id === a.hero.id); this.screen = 'arrive'; }
  /** The benchmark is over. R: what it found, or nothing if it was stopped. */
  benched(R) { if (R) this.bench = R; this.screen = 'perf'; this.navKey = null; this.dirty = true; }
  leaveGame() { const { G } = this; this.closeAll(); this.offers = []; if (G) { G.dare = null; this.dareCard(); if (G.duel) giveBack(G); } if (G && !G.hero.dead) { if (G.p.dead) G.respawn(); G.save(); } this.hooks.quit(); this.G = null; this.hosting = this.invite = null; this.death = null; this.screen = 'title'; this.welcome(); this.lookT = 0; }
  /** Six digits from the host's screen. The window that finds the host has to open right here, while the browser still counts it as part of the click. */
  knock() {
    const code = String(this.digits || '').replace(/\D/g, ''); this.problem = ''; if (!addressOf(code)) { this.problem = code.length === 6 ? 'That is not a code from the game. Check the digits' : 'The code has six digits'; return; }
    const going = this.knocking = {}, mine = () => this.knocking === going; this.hooks.knock(code).then((game) => { if (!mine()) { game.line.close(); return; } settings.code = code; saveSettings(); this.joining = game; this.screen = 'join'; }, (e) => { if (mine()) { this.problem = e.message.replace(/\.$/, ''); this.hooks.ready(); } }).finally(() => { if (mine()) { this.knocking = false; this.navKey = null; this.dirty = true; } });
  }
  /** Every invitation works once, so another try needs another one. */
  anew() { return `To try again, scan the code that is on ${this.joining.name}’s screen now, or ask for a new link`; }
  /** Goes into a friend's game with this character. */
  connect(id) {
    const attempt = this.attempt = {}; this.joining.trace = null; this.problem = ''; this.reply = null; this.screen = 'connecting';
    const wanted = () => this.attempt === attempt, by = this.joining.by, no = (e) => { if (!wanted()) return; this.problem = by && !/full/.test(e.message) ? `${e.message.replace(/\.$/, '')}. ${this.anew()}` : e.message.replace(/\.$/, ''); this.joining.trace = e.trace || this.reply?.trace || null; if (by) this.joining.spent = true; this.reply = null; this.screen = 'join'; this.navKey = null; this.dirty = true; };
    if (this.joining.online) this.hooks.joinOnline(id, this.joining.code, wanted).catch(no);
    else if (this.joining.line) this.hooks.enter(id, this.joining.line, wanted).catch((e) => { if (!wanted()) return; this.joining.line.close(); this.joining = null; this.run('joinin'); this.problem = e.message.replace(/\.$/, ''); this.navKey = null; this.dirty = true; });
    else if (by) this.hooks.answer(id, by, wanted, (a) => { this.reply = { url: page() + a.code, close: a.close, trace: this.follow(a.trace) }; this.screen = 'reply'; this.navKey = null; this.dirty = true; }).catch(no); else this.hooks.join(id, wanted).catch(no);
  }

  // ---------- drawing ----------
  render() {
    this.dirty = false; document.body.classList.toggle('upright', this.upright);
    const { panels, modal } = this.els, G = this.G, scroll = [...panels.querySelectorAll('.scroll, .crates')].map((s) => s.scrollTop), sheet = panels.firstElementChild?.scrollTop || 0, typing = BOXES.find((i) => document.activeElement?.id === i), box = typing ? document.activeElement : this.pressed && performance.now() - this.pressed.at < 1000 ? this.pressed.el : null;
    this.hover = null; if (this.bind) this.was = this.bind; else if (this.was) { if (this.pad && this.left === 'skills') this.navKey = this.key({ dataset: { act: 'learn', id: this.was } }); this.was = null; } // back to the skill it was about
    if (this.tale?.who !== this.left) this.tale = null; const mine = this.left && (this.tale ? P.talePanel(this) : PANEL[this.left](this, G));
    const open = mine ? (!this.tale && this.standing(this.left) && retell(G.hero, this.left).length ? P.withStory(mine) : mine) : '', bag = this.bag ? P.invPanel(this, G) : '';
    panels.innerHTML = signs(G && !this.screen ? (this.touch && (open || bag) ? this.thumbs.sheet(open, bag) : `${open && !bag && !this.tale && P.PAID.includes(this.left) ? P.withPurse(open, G.hero) : open}${bag}`) : ''); panels.classList.toggle('two', panels.childElementCount > 1); this.crowded();
    [...panels.querySelectorAll('.scroll, .crates')].forEach((s, i) => { s.scrollTop = scroll[i] || 0; }); if (this.reveals) { panels.querySelector(this.reveals)?.scrollIntoView({ block: 'nearest' }); this.reveals = null; }
    if (this.screen === 'friends') this.fill(); const html = this.screen === 'title' ? T.titleScreen(this) : this.screen === 'create' ? T.createScreen(this) : this.screen === 'controls' ? T.controlsScreen(this.touch) : this.screen === 'pause' ? T.pauseScreen(this) : this.screen === 'friends' ? T.friendsScreen(this) : this.screen === 'perf' ? T.perfScreen(this) : this.screen === 'loot' ? T.lootScreen(this) : this.screen === 'saves' ? savesScreen(this) : this.screen === 'arrive' ? arriveScreen(this) : this.screen === 'bench' ? T.benchScreen(this) : this.screen === 'tabname' ? T.tabScreen(this) : this.screen === 'transfer' ? transferScreen(this) : this.screen === 'register' ? registerScreen(this) : this.screen === 'joinin' ? T.joinInScreen(this) : this.screen === 'iphone' ? homeScreen(loadHeroes().length > 0) : this.screen === 'join' ? T.joinScreen(this) : this.screen === 'connecting' ? T.connectingScreen(this) : this.screen === 'reply' ? T.replyScreen(this) : this.screen === 'passed' ? T.passedScreen(this) : this.screen === 'death' ? T.deathScreen(this) : this.bind ? (this.forms ? P.formPicker(this, G) : P.bindPicker(this, G)) : '';
    const kept = box && html && modal.contains(box) && redraw(modal, signs(html), box); if (!kept) modal.innerHTML = signs(html); /* the box somebody is typing in stays: a new one would close a phone's keyboard, and turning the phone or the keyboard itself is enough to draw all this again */ modal.className = html ? (['title', 'create', 'join', 'connecting', 'reply', 'passed'].includes(this.screen) ? 'full' : this.screen === 'bench' || (this.screen === 'death' && this.death.down) ? 'dimmed low' : 'dimmed') : '';
    if (this.screen === 'create' || this.left === 'board' || this.tale) this.portraits();
    if (typing && !kept) { const i = $(typing); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
    this.els.hud.hidden = !G || Boolean(this.screen && !['pause', 'register', 'friends', 'perf', 'loot', 'saves', 'death', 'tabname', 'transfer'].includes(this.screen));
    this.hudDirty = true;
    // Put the highlight back where it was
    if (this.pad && this.busy) { const all = [...this.scope().querySelectorAll('[data-nav]')]; const el = all.find((e) => this.key(e) === this.navKey) || this.homeOf(all) || all.find((e) => e.dataset.first) || all.find((e) => !['slot', 'retell'].includes(e.dataset.act) && e.getAttribute('aria-disabled') !== 'true') || all[0]; if (el) this.focusEl(el); } else if (this.touch) this.thumbs.settle(sheet); else if (!this.pad) { const el = document.elementFromPoint(this.input.mouse.x, this.input.mouse.y)?.closest?.('[data-act]'); this.setHover(el || null); }
    this.showTip();
  }
  portraits() {
    document.querySelectorAll('[data-portrait]').forEach((c) => {
      if (c.dataset.portrait === 'star') { this.mugshot(c); return; }
      if (c.dataset.portrait === 'folk') { this.sitter(c); return; }
      const g = c.getContext('2d'), cls = c.dataset.portrait, type = { marine: 'rifle', psion: 'focus', engineer: 'tool', miner: 'pick' }[cls], look = { time: 1, p: { face: 0.1, walk: 0, moving: false, act: null, hurt: 0, barrier: 0 }, hero: { cls, equip: { weapon: { base: `${type}2` }, offhand: cls === 'miner' ? { base: `${type}2` } : null, chest: { base: 'chest2' }, helm: { base: 'helm2' } } }, S: { weapon: { type } } };
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); if (this.hooks.portrait?.(c, look)) return;
      { const k = c.width / 240; g.setTransform(3.6 * k, 0, 0, 3.6 * k, 120 * k, 205 * k); } drawHero(g, 0, 0, look);
    });
  }
  /** Whoever is telling you a story. */
  sitter(c) {
    const { o } = this.tale; if (this.hooks.portrait?.(c, o)) return; const g = c.getContext('2d'), k = c.height / 66;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(k, 0, 0, k, c.width / 2, c.height * 0.9); drawNpc(g, 0, 0, { ...o, face: 0.6 }, 1);
  }
  /** The picture in the frame on the notice board. */
  mugshot(c) {
    const s = this.G.hero.star, m = s && makeMonster(s.key, 1, 0, 0, { elite: 2, mods: s.mods }); if (!m || this.hooks.portrait?.(c, m)) return;
    const g = c.getContext('2d'), k = (c.width / 62) / Math.max(0.9, m.def.size); m.face = 0.8; g.setTransform(k, 0, 0, k, c.width / 2, c.height * 0.88); g.clearRect(-200, -200, 400, 400); drawMonster(g, 0, 0, m, 1);
  }
  /** Lights up the whole item under the cursor, not just the one cell of it. */
  mark(el) {
    document.querySelectorAll('.mark.on, .cell.whole').forEach((e) => e.classList.remove('on', 'whole')); if (el?.dataset.act !== 'cell' || !el.isConnected) return;
    const g = this.gridOf(el.dataset.c), held = this.G?.hero.held, e = g && entryAt(g, +el.dataset.x, +el.dataset.y); if (held && !held.chip) { el.classList.add('whole'); return; } if (!e) return;
    const b = baseOf(e.it), m = el.parentElement.querySelector('.mark'); if (!m) return; el.classList.add('whole'); m.classList.add('on'); m.style.cssText = `left:${e.x * CELL}px;top:${e.y * CELL}px;width:${b.w * CELL}px;height:${b.h * CELL}px`;
  }
  /** While you look at a piece of a set, the others light up, in your bag, in the stash and on you. */
  kinOf(it) { const set = it?.known ? it.set : null; for (const e of this.els.panels.querySelectorAll('[data-kit]')) e.classList.toggle('kin', e.dataset.kit === set); }
  showTip() {
    const { tip } = this.els, el = this.hover, G = this.G; let html = '', seen = null; this.mark(el);
    if (el && el.isConnected) {
      const d = el.dataset, pad = this.pad;
      if (G && (d.act === 'cell' || d.act === 'slot') && !G.hero.held) {
        const it = d.act === 'slot' ? G.hero.equip[filledBy(G.hero, d.s)] : entryAt(this.gridOf(d.c), +d.x, +d.y)?.it, alt = pad ? cap('X') : 'Right click';
        seen = it; if (it) { const why = !it.chip && equipProblem(G.hero, G.S, it); const hint = this.touch ? null : d.act === 'slot' ? `${alt}: take off` : d.c === 'shop' ? `${pad ? cap('A') : 'Click'}: buy` : d.c === 'stash' ? `${alt}: move to bag` : this.left === 'quartermaster' ? `${alt}: sell` : this.left === 'stash' ? `${alt}: stash` : !it.known ? `${alt}: scan (${G.hero.scans} left)` : it.chip ? null : it.relic ? `${alt}: use` : why ? null : `${alt}: equip`; html = itemTip(G, it, { worn: d.act === 'slot', price: d.c === 'shop' ? it.back ?? itemPrice(it) : 0, sell: this.left === 'quartermaster' && d.c === 'inv', hint, chips: P.chipsOf(G.hero) }); }
      } else if (G && d.act === 'chip' && !G.hero.held) { const n = countOf(stashFor(G.hero), d.id); html = P.chipTip(G, d.id, this.touch || !n ? null : `${pad ? cap('A') : 'Click'}: take one · ${alt2(pad)}: one to your bag`); } else if (G && d.act === 'cell' && G.hero.held?.chip) { const it = entryAt(this.gridOf(d.c), +d.x, +d.y)?.it; if (it?.sockets) html = itemTip(G, it, { worn: true, hint: this.touch ? null : it.chips.length < it.sockets ? `${pad ? cap('A') : 'Click'}: slot ${G.hero.held.chip} for good` : 'No empty sockets' }); } else if (G && d.act === 'learn') html = P.skillTip(this, G, d.id);
      else if (G && d.act === 'keep' && G.hero.crate?.items[+d.i]) html = itemTip(G, G.hero.crate.items[+d.i], { hint: this.touch ? null : `${pad ? cap('A') : 'Click'}: keep this one`, chips: P.chipsOf(G.hero) });
      else if (G && d.act === 'bar' && G.hero.slots[+d.i]) { const s = SKILLS[G.hero.slots[+d.i]]; html = s.cls ? P.skillTip(this, G, s.id) : `<div class="card"><div style="color:#ffe0a0">Attack</div><div class="t-dim">${G.S.weapon.name}, ${G.S.dps} DPS</div></div>`; }
    }
    this.kinOf(seen); if (this.touch) { tip.style.cssText = ''; this.thumbs.detail(html); return; } if (tip.className) tip.className = '';
    tip.innerHTML = signs(html); tip.hidden = !html;
    if (html) this.moveTip();
  }
  moveTip() {
    const { tip } = this.els; if (this.touch || tip.hidden || !this.hover) return;
    const r = this.rectOf(this.hover), w = tip.offsetWidth, h = tip.offsetHeight, right = r.left + r.width + 12, x = right + w < innerWidth - 6 ? right : r.left - w - 12;
    tip.style.left = `${clamp(x, 6, Math.max(6, innerWidth - w - 6))}px`; tip.style.top = `${clamp(r.top + r.height / 2 - h / 2, 6, Math.max(6, innerHeight - h - 6))}px`;
  }
  placeCursor() {
    const { cursor } = this.els, it = this.touch ? null : this.G?.hero.held; cursor.hidden = !it;
    document.querySelectorAll('.ghost.on').forEach((g) => { g.className = 'ghost'; });
    if (!it) return;
    const b = baseOf(it), k = this.scale || 1, w = b.w * CELL * k, h = b.h * CELL * k; let { x, y } = this.input.mouse;
    if (this.pad && this.hover) { const r = this.hover.getBoundingClientRect(); x = r.left + w / 2 + 6; y = r.top + h / 2 - 8; }
    cursor.style.cssText = `width:${w}px;height:${h}px;transform:translate(${x - w / 2}px,${y - h / 2}px);background-image:url(${itemUrl(it)})`;
    if (this.hover?.dataset.act === 'cell' && this.hover.dataset.c !== 'shop') { const g = this.gridOf(this.hover.dataset.c), s = this.spotFor(this.hover), el = this.hover.parentElement.querySelector('.ghost'), n = overlapping(g, it, s.x, s.y).length; el.className = `ghost on ${n > 1 ? 'bad' : n ? 'swap' : ''}`; el.style.cssText = `left:${s.x * CELL}px;top:${s.y * CELL}px;width:${b.w * CELL}px;height:${b.h * CELL}px`; }
  }

  /** What there is to do, under the map. Each entry stays put while its numbers change, and lights up when it is new. */
  agenda(todo) {
    const box = this.els.task, old = new Map([...box.children].map((e) => [e.dataset.k, e]));
    const put = (n, v) => { if (n.textContent !== v) n.textContent = v; }; let at = box.firstChild; // only what changed is touched: a line that is put back plays its entrance again
    for (const { k, name, say, bad } of todo) {
      let e = old.get(k); old.delete(k); if (!e) { e = document.createElement('div'); e.dataset.k = k; e.innerHTML = '<b></b><span></span>'; } put(e.firstChild, name); e.classList.toggle('bad', Boolean(bad));
      const s = e.lastChild, bits = say.split(/(\d+%)/); if (s.childNodes.length !== bits.length) s.replaceChildren(...bits.map((v, i) => { if (!(i % 2)) return document.createTextNode(v); const q = document.createElement('i'); q.textContent = v; return q; })); else bits.forEach((v, i) => put(s.childNodes[i], v));
      while (at && !todo.some((q) => q.k === at.dataset.k)) at = at.nextSibling; if (e === at) at = at.nextSibling; else box.insertBefore(e, at);
    }
    for (const e of old.values()) e.remove();
  }

  /** Called when the 3D pictures are ready, so everything on screen uses them. */
  reskin() { this.look = (this.look || 0) + 1; this.dirty = true; }
  buildHud() {
    this.els.hud.innerHTML = `<canvas id="orbs"></canvas><div class="orb life"><i></i><u></u><span></span></div><div class="deck"><div class="kit"><div class="noise">${KIT.noise}<i></i><i></i><i></i><i></i></div><button data-act="lamp" class="lamp">${KIT.lamp}<b></b></button><button data-act="beacon" class="beacons">${KIT.beacon}<b></b></button><div class="scans">${KIT.scan}<b></b></div></div><div class="xp"><i></i></div><div class="bar">${[0, 1, 2, 3, 4, 5].map((i) => `<button class="hs" data-act="bar" data-i="${i}"><em></em><div class="g"></div><u></u><b></b></button>`).join('')}<div class="sup stim"><em></em><b></b></div><div class="sup power"><em></em><b></b></div></div><div class="tabs"><button data-act="open" data-p="bag">Bag<em></em></button><button data-act="open" data-p="char">Character<em></em></button><button data-act="open" data-p="skills">Skills<em></em></button><button data-act="menu">Menu<em></em></button></div></div><div class="orb energy"><i></i><span></span></div><div id="target"><b></b><small></small><div><u></u><i></i></div></div><div id="spree" hidden><b></b><span></span><i><u></u></i></div><div id="buffs"></div>`;
    const q = (s) => this.els.hud.querySelector(s);
    this.h = { life: q('.life i'), shield: q('.life u'), lifeT: q('.life span'), en: q('.energy i'), enT: q('.energy span'), xp: q('.xp i'), noise: q('.noise'), lamp: q('.lamp'), beacons: q('.beacons'), scans: q('.scans'), slots: [...this.els.hud.querySelectorAll('.hs')], stim: q('.stim'), cell: q(".power"), tabs: [...this.els.hud.querySelectorAll('.tabs button')], target: q('#target'), buffs: q('#buffs'), spree: q('#spree') };
    this.orbs = handheld() ? null : new Orbs(q('#orbs')); this.els.hud.classList.add('liquid'); this.hud = {}; // a phone or tablet shows two bars, and does without another drawing surface
    for (const el of this.h.slots) el.addEventListener('animationend', () => el.classList.remove('ready'));
  }
  /** Teammates: who, where, and how they are doing. */
  updateParty() {
    const { G } = this, team = [...G.party.team.values()].sort((a, b) => a.seat - b.seat), at = (a) => (a.p.dead ? (a.floor === ARENA ? 'Out' : 'Down') : a.floor < 0 ? 'On the way' : a.floor === ARENA ? 'Dueling' : a.floor ? floorLabel(a.floor) : 'Town'), box = this.els.party;
    this.set('team', team.map((a) => [a.seat, a.hero.name, a.hero.cls, a.hero.level, at(a), a.floor === G.level.floor].join('|')).join('/'), () => {
      box.innerHTML = team.map((a) => `<div class="mate ${a.p.dead ? 'down' : a.floor === G.level.floor ? '' : 'away'}" style="--cc:${CLASSES[a.hero.cls].color}"><b>${a.hero.level}</b><span>${esc(a.hero.name)}<small>${at(a)}</small></span><div><i></i></div></div>`).join('');
      for (const a of team) delete this.hud[`mate${a.seat}`]; if (this.screen === 'friends') this.dirty = true;
    });
    team.forEach((a, i) => this.set(`mate${a.seat}`, a.p.dead ? 0 : Math.round(a.p.life * 100), (v) => { box.children[i].querySelector('i').style.width = `${v}%`; }));
  }
  set(key, val, fn) { if (this.hud[key] !== val) { this.hud[key] = val; fn(val); } }
  /** One of the small counters above the bar. */
  count(el, n, what, key) { el.querySelector('b').textContent = n; const k = el.querySelector('em'); if (k) k.textContent = key.replace('D-pad up', '▲'); el.classList.toggle('empty', !n); el.title = `${n} ${what}${n === 1 ? '' : 's'}${key ? ` (${key})` : ''}`; el.setAttribute('aria-label', el.title); }
  /** Red closes in from the edges as life runs out, and throbs with the heartbeat. @param pulse 1 on a beat, fading to 0 */
  edges(pulse) {
    const k = this.screen === 'death' ? 0 : peril(this.G), v = k ? Math.round((0.3 + k * 0.55 + (CALM.matches ? 0 : pulse * (0.08 + k * 0.12))) * 100) / 100 : 0;
    this.set('peril', v, () => { this.els.edges.style.opacity = v; });
  }
  updateHud(dt = 1 / 60) {
    const { G, h: E, pad } = this, { p, S, hero } = G;
    if (this.reel) this.spinReels(1 / 60);
    if (G.party) this.updateParty();
    if (this.death?.down) { const up = T.standing(G); if (up !== this.death.up) { this.death.up = up; this.dirty = true; } const el = this.els.modal.querySelector('.help i'); if (el) el.style.width = `${(p.rv || 0) * 100}%`; }
    if (this.touch) { /* two plain bars, see css/touch.css */ } else if (this.set('dry', !(this.orbs ||= new Orbs(this.els.hud.querySelector('#orbs'))).ok, (v) => this.els.hud.classList.toggle('liquid', !v)), this.orbs.ok) this.orbs.draw(dt, clamp(p.life / S.maxLife, 0, 1), clamp(p.energy / S.maxEnergy, 0, 1), p.barrier > 0 ? clamp(0.4 + 0.6 * (p.barrier / p.barrierMax), 0, 1) : 0);
    this.set('life', Math.round((p.life / S.maxLife) * 200) / 2, (v) => { E.life.style.height = `${clamp(v, 0, 100)}%`; E.life.style.setProperty('--k', clamp(v, 0, 100) / 100); });
    this.set('lt', `${Math.max(0, Math.ceil(p.life))}/${S.maxLife}`, (v) => { E.lifeT.textContent = v; });
    this.set('sh', p.barrier > 0 ? Math.round((p.barrier / p.barrierMax) * 100) : 0, (v) => { E.shield.style.opacity = v ? 0.35 + v / 200 : 0; });
    this.set('en', Math.round((p.energy / S.maxEnergy) * 200) / 2, (v) => { E.en.style.height = `${clamp(v, 0, 100)}%`; E.en.style.setProperty('--k', clamp(v, 0, 100) / 100); });
    this.set('et', `${Math.floor(p.energy)}/${S.maxEnergy}`, (v) => { E.enT.textContent = v; });
    this.set('xp', Math.round((hero.xp / xpFor(hero.level)) * 1000) / 10, (v) => { E.xp.style.width = `${v}%`; });
    this.coach(dt); const lab = slotNames(this);
    E.slots.forEach((el, i) => {
      const id = hero.slots[i], s = id && S.sk(id), l = s ? (id === 'attack' ? 1 : S.skill(id)) : 0;
      const arm = id === 'attack' ? S.weapon.type : ''; this.set(`s${i}`, `${id}|${lab[i]}|${arm}|${this.look}|${s?.form?.name}`, () => { el.querySelector('em').innerHTML = signs(lab[i]); el.querySelector('.g').innerHTML = s ? glyph(s.icon, s.el, arm) + (s.form ? sign(s.form.sign) : '') : ''; });
      const no = s && (p.energy < s.cost(l || 1) || (s.needs === 'gun' && !S.weapon.gun) || (s.needs === 'melee' && !S.weapon.melee)); this.set(`n${i}`, Boolean(no), (v) => el.classList.toggle('no', v));
      const cd = s?.cd && p.cds[id] > 0 ? Math.round(clamp(p.cds[id] / recharge(s, S), 0, 1) * 100) : 0; this.set(`c${i}`, cd, (v) => { const was = el.dataset.cd; el.dataset.cd = v; el.style.setProperty('--cd', v); if (!v && was > 0) el.classList.add('ready'); });
      this.set(`t${i}`, cd && p.cds[id] > 1 ? Math.ceil(p.cds[id]) : '', (v) => { el.querySelector('b').textContent = v; });
    });
    const spare = !spareEmpty(hero); this.set('spare', spare ? (pad ? cap('RS') : 'X') : '', (v) => { if (v) E.slots[0].dataset.swap = `⇄ ${v}`; else delete E.slots[0].dataset.swap; });
    for (const [k, n, key] of [['stim', hero.stims, pad ? cap('LB') : 'Q'], ['cell', hero.cells, pad ? cap('LT') : 'E']]) { const q = G.grade(k); this.set(k, `${n}|${pad}|${q}|${this.look}`, () => { const pic = supplyUrl(k, q); E[k].innerHTML = `<em>${key}</em><i>${gradeMark(q)}</i><b>${n}</b>`; E[k].classList.toggle('empty', !n); E[k].classList.toggle('pic', Boolean(pic)); if (pic) E[k].style.setProperty('--pic', `url(${pic})`); E[k].title = `${gradeName(k, q)}. ${gradeText(k, q)}`; }); }
    this.set('beacons', `${hero.beacons}|${pad}`, () => this.count(E.beacons, hero.beacons, 'recall beacon', pad ? 'D-pad up' : 'T'));
    const below = !G.level.town && !G.level.arena, lamp = !below ? '' : p.lamp ? 'Lit' : p.shown > NOTICE.dark ? 'In light' : 'Dark';
    this.set('lamp', `${lamp}|${pad}`, () => { E.lamp.hidden = E.noise.hidden = !below; E.lamp.className = `lamp ${lamp === 'Dark' ? 'dark' : lamp === 'In light' ? 'caught' : ''}`; E.lamp.querySelector('b').textContent = lamp === 'In light' ? '!' : ''; E.lamp.title = { Lit: 'Your lamp is on. They see you coming', Dark: 'Your lamp is out. They notice you only up close', 'In light': 'Your lamp is out, but something else is lighting you up' }[lamp] || ''; if (lamp) E.lamp.title += `. ${pad ? 'Click the left stick' : 'Press L'} to switch it`; E.lamp.setAttribute('aria-label', E.lamp.title); });
    this.set('noise', Math.ceil((G.loud / LOUDEST) * 4 - 0.15), (n) => { E.noise.title = E.noise.ariaLabel = n > 0 ? 'Noise you are making' : 'Quiet'; [...E.noise.querySelectorAll('i')].forEach((b, i) => b.classList.toggle('on', i < n)); });
    this.set('scans', hero.scans, () => this.count(E.scans, hero.scans, 'scan charge'));
    const spend = unspent(hero), learn = spend.skills > 0 || picksOf(hero).length > 0; this.set('tabs', `${pad}|${spend.attrs}|${spend.skills}|${learn}`, () => { for (const [i, n] of [[1, spend.attrs], [2, spend.skills]]) if (n) E.tabs[i].dataset.n = n; else delete E.tabs[i].dataset.n; const k = pad ? [cap('View'), '◄', '►', cap('Menu')] : ['I', 'C', 'K', 'Esc']; E.tabs.forEach((t, i) => { t.querySelector('em').textContent = k[i]; }); E.tabs[1].classList.toggle('new', hero.attrPoints > 0); E.tabs[2].classList.toggle('new', learn); });
    const todo = goals(G); this.set('task', JSON.stringify(todo), () => this.agenda(todo));
    const f = this.focus, m = f?.def && f.life > 0 ? f : G.level.mons.find((o) => o.def.boss && o.state !== 'sleep' && o.life > 0) || G.lastHit?.m;
    this.set('tn', m ? `${m.name}|${m.mods}|${m.lvl}` : '', (v) => { E.target.hidden = !v; if (!m) return; E.target.className = m.def.boss || m.def.unique ? 'boss' : m.star ? 'leader star' : m.elite === 2 ? 'leader' : m.elite ? 'champ' : ''; E.target.querySelector('b').textContent = m.name; E.target.querySelector('small').textContent = [m.star ? TITLE : m.def.title, ...m.mods.map((x) => x[0].toUpperCase() + x.slice(1)), m.elite === 2 ? m.def.name : '', `Level ${m.lvl}`].filter(Boolean).join(' · '); });
    if (m) this.set('tl', Math.round((m.life / m.maxLife) * 200) / 2, (v) => { for (const e of E.target.querySelectorAll('i, u')) e.style.width = `${clamp(v, 0, 100)}%`; });
    // How many have died in a row, and how long is left to add to it
    const run = G.spree, kills = run && run.n >= SPREE.show && !G.level.town && !G.level.arena ? run.n : 0, step = paceOf(kills); this.set('kn', kills, (v) => { E.spree.hidden = !v; E.spree.firstChild.textContent = v; E.spree.classList.toggle('big', v >= 100); });
    if (kills) { this.set('kp', step, (i) => { const q = PACES[i]; E.spree.style.setProperty('--c', q?.color || '#b9c6ce'); E.spree.children[1].textContent = q ? `${q.name}${i && q.move === PACES[i - 1].move ? '' : ` +${q.move}% speed`}` : 'in a row'; E.spree.classList.remove('up'); void E.spree.offsetWidth; if (q) E.spree.classList.add('up'); }); this.set('kt', Math.round(clamp(run.t / SPREE.wait, 0, 1) * 60), (v) => { E.spree.lastChild.firstChild.style.transform = `scaleX(${v / 60})`; }); } else this.hud.kp = undefined;
    this.set('bf', p.buffs.map((b) => `${b.id}${left(b)}`).join(), () => { E.buffs.innerHTML = p.buffs.map((b) => { const s = SHRINES.find((q) => q.id === b.id) || SKILLS[{ streak: 'overclock', bolt: 'charge', mask: 'gas' }[b.id] || b.id]; return `<div>${glyph(s?.icon || 'stims', s?.el)}<b>${left(b)}</b></div>`; }).join(''); });
  }
}
