// The tutorial: a new character's first trip down and back, one step at a time. Each step stays on a card until it is done, and an arrow points the way.
// How far somebody has come is kept on the character, as hero.lesson: { did: ['walk', ...], off }. A character without it is not being taught.
import { sfx } from '../core/audio.js';
import { settings, saveSettings } from '../core/save.js';
import { dist, rng } from '../core/util.js';
import { CELL } from '../render/icons.js';
import { baseOf, rollItem } from '../game/items.js';
import { equipProblem } from '../game/hero.js';
import { alive } from '../game/combat.js';
import { findPath } from '../game/path.js';
import { SKILLS } from '../data/classes.js';
import { cap, signs } from './buttons.js';
import { esc } from './tooltip.js';

/** What a character is being taught, or null. */
export const learning = (hero) => { const l = hero?.lesson; return l && Array.isArray(l.did) && !l.off ? l : null; };
export const begin = (hero) => { hero.lesson = { did: [], off: false }; };
/** Whether a new character starts with it: until somebody has finished or skipped it in this browser. */
export const firstTime = () => !settings.told?.lessons;
export const taught = () => { (settings.told ||= {}).lessons = true; saveSettings(); };

/** How to use something that stands there. */
const use = (c, what) => (c.touch ? `tap ${what}` : c.pad ? `stand by ${what} and press [${cap('A')}]` : `click ${what}`), Use = (c, what) => use(c, what).replace(/^./, (s) => s.toUpperCase());
const follow = (c, what) => (c.pad ? `Follow the arrow to it, and press [${cap('A')}]` : `Follow the arrow, then ${c.touch ? 'tap' : 'click'} the ${what}`);
const thing = (c, type, own = false) => c.G.level.objs.find((o) => o.type === type && (!own || o.seat === c.G.me)) || null;
/** One of a leader's pack, or worse. */
const tough = (m) => Boolean(m.elite || m.def.unique || m.star);
/** How good a first monster this is: the closest, but an ordinary one if there is one. */
const fair = (G, m) => dist(m, G.p) + (tough(m) ? 25 : 0);
/** Where to walk next to get to it: the next corner on the way round the walls. */
const toward = (G, m) => { const { p } = G, way = m && (findPath(G.level, p.x, p.y, m.x, m.y, p.r + 0.12) || findPath(G.level, p.x, p.y, m.x, m.y)); return way?.find((q) => dist(q, p) > 1.2) || m; };
/** The best first monster that is not walled in, seen or not. */
const nearest = (G) => { let best = null, d = 1e9; for (const m of G.level.mons) if (alive(m) && !m.hidden && !m.vault && m.rival === undefined) { const q = fair(G, m); if (q < d) { d = q; best = m; } } return best; };
const portal = (c) => thing(c, 'portal', true) || thing(c, 'portal'), above = (o, z) => o && { x: o.x, y: o.y, z };
const inBag = (h, it) => h.inv.items.find((e) => e.it === it);
/** Something unscanned that you could wear at once. */
const fits = (G, it) => !it.chip && !it.known && !equipProblem(G.hero, G.S, { ...it, known: true });
const could = (G, it) => it.known && !it.chip && it.rarity !== 'normal' && !equipProblem(G.hero, G.S, it), saved = (h) => { h.lesson.lent ||= {}; return h.lesson.lent; };
/** What a step uses up is free: there is one to use, and it is given back. */
const lend = (c, key) => { const { hero } = c.G; if (key in saved(hero)) return; const none = hero[key] < 1; if (none) hero[key] = 1; saved(hero)[key] = none ? -1 : hero[key]; };
const back = (c, key) => { const { hero } = c.G, had = saved(hero)[key]; if (had > 0 && hero[key] < had) hero[key]++; saved(hero)[key] = -1; };
/** Something plain to see on the floor that needs scanning and has an empty place to go. */
export function present(G) {
  const h = G.hero, type = ['helm', 'gloves', 'boots', 'belt'].find((s) => !h.equip[s]) || 'helm'; let it = null; for (let i = 0; i < 60 && !(it && fits(G, it)); i++) it = rollItem({ ilvl: 1, rarity: 'magic', type });
  G.scatter([{ kind: 'item', it }], G.p.x + rng.pick([-1, 1]), G.p.y + 0.6);
}
const lying = (c) => c.G.level.items.filter((g) => g.kind === 'item' && !g.gone && fits(c.G, g.it)).sort((a, b) => dist(a, c.G.p) - dist(b, c.G.p))[0] || null;
const secondary = (c) => SKILLS[c.G.hero.slots[1]] || null;
const openBag = (c) => (c.touch ? 'Tap Bag at the top right' : `Press [${c.pad ? cap('View') : 'I'}] to open your bag`);
/** Where an item in your bag is, on the screen: its square, or the button that does it once it is picked. */
const itemAt = (c, act) => { const e = c.s.it && inBag(c.G.hero, c.s.it); return c.ui.bag ? { it: e, then: c.touch ? `[data-act="t-${act}"]:not([aria-disabled="true"])` : '' } : { el: '.tabs button:nth-child(1)' }; };

/**
 * here: whether it can be done where you are. past: whether it is done, even if nobody has said anything about it yet. first: once, when it comes up. each: every frame while it is up.
 * say: the card. to: what the arrow points at, a place { x, y, z }, a button { el } or an item in the bag { it }. at: the panel it happens in. told: the hints it takes the place of.
 */
export const LESSONS = [
  { id: 'walk', told: ['move'], here: () => true, past: (c) => c.s.walked > 2, 
    say: (c) => (c.touch ? 'Put your left thumb down on the left side, and slide it to walk' : c.pad ? 'Walk around with the left stick' : 'Click the ground to walk there, or hold [W] [A] [S] [D]') },
  { id: 'lift', told: ['lift'], here: (c) => c.town, past: (c) => !c.town, at: 'lift', to: (c) => (c.ui.left === 'lift' ? { el: '#panels [data-act="ride"]' } : above(thing(c, 'lift'), 100)),
    say: (c) => (c.ui.left === 'lift' ? `The big button at the top takes you down. ${c.touch ? 'Tap it' : c.pad ? `Press [${cap('A')}]` : 'Click it'}` : `The Mine Lift takes you down to the monsters. ${follow(c, 'lift')}`) },
  { id: 'fight', told: ['fight'], here: (c) => !c.town, past: (c) => (c.s.hit && c.kills > 0) || c.kills > 5, to: (c) => (c.s.near ? above(c.s.near, 70) : above(c.s.way, 20)),
    say: (c) => `${c.s.near ? 'That is a monster.' : 'Follow the arrow to the first monster.'} ${c.touch ? 'Hold the big button to attack. It aims by itself' : c.pad ? `Face it and hold [${cap('A')}] to attack` : 'Click it to attack, and keep the button down'}` },
  { id: 'skill', here: (c) => !c.town, past: (c) => c.s.skill || !secondary(c), to: () => ({ el: '.hs:nth-child(2)' }),
    say: (c) => { const k = secondary(c), set = k.setup; return `${set ? `Now build a helper: ${k.name}.` : `You can do more than that. Your skill is ${k.name}.`} ${c.touch ? (set ? 'Hold the button beside the big one until the bar is full' : 'Hold the button beside the big one') : `${c.pad ? 'Hold' : 'Hold the right mouse button, or'} [${c.pad ? cap('X') : 'Shift'}]${set ? ', and stand still until the bar is full' : ''}`}`; } },
  { id: 'heal', here: (c) => !c.town, first: (c) => lend(c, 'stims'), past: (c) => c.s.stim, done: (c) => back(c, 'stims'), to: () => ({ el: '.sup.stim' }),
    say: (c) => `The red bar is your life. When it gets low, ${c.touch ? 'tap the red stim' : `press [${c.pad ? cap('LB') : 'Q'}]`} to heal. Try it now` },
  { id: 'loot', told: ['loot'], here: (c) => !c.town, past: (c) => c.G.hero.inv.items.some((e) => fits(c.G, e.it)), each: (c) => { if (!lying(c) && !c.G.p.dead && c.s.t > (c.s.gift || 0)) { c.s.gift = c.s.t + 6; present(c.G); } }, to: (c) => above(lying(c), 26),
    say: (c) => `Monsters drop things you can use. ${c.pad ? `Walk up to the blue name on the floor and press [${cap('A')}]` : Use(c, 'the blue name on the floor')} to pick it up` },
  { id: 'scan', told: ['scan'], here: (c) => c.did('loot'), first: (c) => lend(c, 'scans'), past: (c) => c.did('loot') && !c.G.hero.inv.items.some((e) => fits(c.G, e.it)), done: (c) => back(c, 'scans'), at: 'bag', to: (c) => itemAt(c, 'scan'),
    say: (c) => (c.ui.bag ? `Nobody knows what this is until you scan it. ${c.touch ? 'Tap it, then tap Scan' : c.pad ? `Go to it and press [${cap('X')}]` : 'Right click it'}` : `You found something. ${openBag(c)}, and have a look`) },
  { id: 'wear', told: ['wear'], here: (c) => c.did('scan'), past: (c) => c.did('scan') && !(c.s.it && inBag(c.G.hero, c.s.it) && !equipProblem(c.G.hero, c.G.S, c.s.it)), at: 'bag', to: (c) => itemAt(c, 'wear'),
    say: (c) => (c.ui.bag ? `Now you can see what it does. ${c.touch ? 'Tap Equip to put it on' : c.pad ? `Press [${cap('X')}] on it to put it on` : 'Right click it again to put it on'}` : `Put on what you found. ${openBag(c)}`) },
  { id: 'beacon', here: (c) => !c.town, first: (c) => lend(c, 'beacons'), past: (c) => c.town && (c.s.opened || (c.s.was === 'beacon' && Boolean(thing(c, 'portal')))), done: (c) => back(c, 'beacons'), to: (c) => (c.G.portals[c.G.me] && thing(c, 'portal', true) ? above(thing(c, 'portal', true), 84) : { el: '.kit .beacons' }),
    say: (c) => (thing(c, 'portal', true) ? `That light is your way back to town. ${Use(c, 'it')} to step through` : `A beacon takes you home from anywhere. ${c.touch ? 'Tap the beacon at the top left' : `Press [${c.pad ? 'D-pad up' : 'T'}]`}. This one is free`) },
  { id: 'stash', here: (c) => c.town || c.did('beacon'), past: (c) => (c.s.stashed && c.ui.left !== 'stash') || (!c.town && c.s.was === 'stash' && c.s.up > 9), at: 'stash', to: (c) => (c.town && c.ui.left !== 'stash' ? above(thing(c, 'stash'), 66) : null),
    say: (c) => { const all = `all your ${c.G.hero.hardcore ? 'Hardcore ' : ''}characters`; if (!c.town) return `The Stash Locker in town keeps things safe, for ${all}. Have a look next time you are there`; if (c.ui.left !== 'stash') return `The Stash Locker keeps things safe for you. ${follow(c, 'locker')}`;
      return `What you leave here is safe, and ${all} can use it. ${c.G.hero.inv.items.length ? `To put something in, ${c.touch ? 'tap Your bag, tap it and choose Stash' : c.pad ? `press [${cap('X')}] on it in your bag` : 'right click it in your bag'}. Then close this` : `Close this with ${shut(c)}`}`; } },
  { id: 'again', here: (c) => c.town && c.did('beacon'), past: (c) => !c.town && c.did('beacon'), at: 'lift', to: (c) => (portal(c) ? above(portal(c), 84) : above(thing(c, 'lift'), 100)),
    say: (c) => (portal(c) ? `Your light is still open. ${Use(c, 'it')} to go back to where you were` : `Ready for more? The Mine Lift takes you back down. ${follow(c, 'lift')}`) },
];
const shut = (c) => (c.touch ? 'the × at the top' : c.pad ? `[${cap('B')}]` : '[Esc]');
/** For somebody who is in town, by whatever way, with things left to learn in the mine. */
const DOWN = { id: 'down', here: () => true, past: () => false, at: 'lift', to: (c) => (portal(c) ? above(portal(c), 84) : above(thing(c, 'lift'), 100)), say: (c) => (portal(c) ? `There is more to learn down there. ${Use(c, 'the light')} to go back` : `There is more to learn down there. Take the Mine Lift when you are ready`) };
/** The last card. How long it stays, and how long a step says it is done, in seconds. */
const BYE = 10, OK = 0.9;

/** Keys drawn in a sentence: 'Press [Q] to heal'. */
export const keyed = (text) => signs(text.split(/\[(.+?)\]/).map((s, i) => (i % 2 ? `<kbd>${esc(s)}</kbd>` : esc(s))).join(''));

/** Which step is up, and what it says. Nothing here needs a page. */
export class Course {
  constructor() { this.s = { t: 0, walked: 0, up: 0 }; this.on = null; this.ok = 0; this.bye = 0; this.G = null; }
  watch(G, dt) {
    const { s } = this, { p, hero } = G; if (this.G !== G) { this.G = G; Object.assign(this, { on: null, ok: 0, bye: 0, s: { t: 0, walked: 0, up: 0, from: hero.kills, stimAt: p.stimAt, spare: p.spare } }); return this.watch(G, 0); }
    s.t += dt; if (s.L === G.level) { const d = Math.hypot(p.x - s.x, p.y - s.y); if (d < 1) s.walked += d; } s.L = G.level; s.x = p.x; s.y = p.y;
    if (s.making && p.act !== s.making) { if (s.making.t >= s.making.fireAt) { s.skill = true; (hero.told ||= {}).setup = true; } s.making = null; } // a machine counts once it is finished
    if (p.act?.id === 'attack') s.hit = true; else if (p.act?.set) s.making = p.act; else if (p.act?.slot !== undefined && SKILLS[p.act.id]) s.skill = true;
    if (p.stimAt !== s.stimAt || p.spare !== s.spare) s.stim = true; if (G.portals[G.me]) s.opened = true;
    const fresh = hero.inv.items.find((e) => fits(G, e.it)); if (fresh) s.it = fresh.it; else if (!s.it) s.it = hero.inv.items.find((e) => could(G, e.it))?.it;
    s.near = G.level.town ? null : G.level.mons.filter((m) => alive(m) && !m.hidden && !m.vault && m.rival === undefined && G.level.seen[(m.y | 0) * G.level.w + (m.x | 0)] && dist(m, p) < 14).sort((a, b) => fair(G, a) - fair(G, b))[0] || null;
    const easy = !G.level.town && (!s.near || (tough(s.near) && dist(s.near, p) > 6)) && this.on?.id === 'fight' ? nearest(G) : null; if (easy && s.near && !tough(easy)) s.near = null; // nobody who has never played should have to search for the first one, or start with the worst
    if (!easy || s.near) { s.way = null; s.seek = 0; } else if (s.t >= (s.seek || 0)) { s.seek = s.t + 0.4; s.way = toward(G, easy); }
  }
  /** @returns what to show: { id, n, of, text, to, ok }, or null */
  step(G, ui, dt = 0) {
    const L = learning(G.hero); if (!L) { this.on = null; this.G = null; if (this.bye > 0 && (this.bye -= dt) > 0) return { id: 'bye', text: this.last, bye: true }; return null; } if (G.p.dead || G.duel || G.level.arena) return null;
    this.watch(G, dt); const { s } = this, c = { G, ui, s, touch: ui.touch, pad: ui.pad, town: Boolean(G.level.town), kills: G.hero.kills - s.from, did: (id) => L.did.includes(id) }, of = LESSONS.length; if (ui.left === 'stash') s.stashed = true;
    // What is done is done, whether it was asked for yet or not
    for (const l of LESSONS) if (!c.did(l.id) && l.past(c)) { L.did.push(l.id); l.done?.(c); for (const id of l.told || []) (settings.told ||= {})[id] = true; if (l === this.on && s.up > 0.6) { this.ok = OK; sfx('equip'); } this.moved = true; }
    if (this.moved) { this.moved = false; saveSettings(); G.save(); }
    if (this.ok > 0) { this.ok -= dt; if (this.ok > 0) return { id: this.on.id, n: L.did.length, of, text: 'Well done', ok: true }; }
    if (L.did.length >= of) { delete G.hero.lesson; taught(); G.save(); this.bye = BYE; this.last = `That is all there is to it. Go down, take what you can, and come home when it gets rough. Good luck, ${G.hero.name}`; return { id: 'bye', text: this.last, bye: true }; }
    const todo = LESSONS.filter((l) => !c.did(l.id)), now = (ui.left === 'stash' && todo.find((l) => l.id === 'stash')) || todo.find((l) => l.here(c)) || DOWN; if (now !== this.on) { this.on = now; s.up = 0; now.first?.(c); } s.up += dt; s.was = now.id; now.each?.(c);
    const open = ui.left || (ui.bag ? 'bag' : ''), mine = !open || now.at === open || (now.at === 'bag' && ui.bag);
    return { id: now.id, n: L.did.length + 1, of, text: mine ? now.say(c) : `When you are done here, close this with ${shut(c)}`, to: mine ? now.to?.(c) || null : { el: '#panels [data-act="close"]' } };
  }
}

const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22L2.5 10.5H8V2h8v8.5h5.5z"/></svg>';
/** The card and the arrow. */
export class Lesson {
  constructor(ui) { this.ui = ui; this.course = new Course(); this.shown = ''; }
  /** The step that is up, for the hints to keep out of its way. */
  get on() { return this.course.on?.id || ''; }
  build() {
    const box = document.getElementById('ui'), add = (id, html) => { const d = document.createElement('div'); d.id = id; d.hidden = true; d.innerHTML = html; box.append(d); return d; };
    this.arrow = add('pointer', `<i>${ARROW}</i>`); this.card = add('lesson', '<b></b><p role="status"></p><button data-act="skiplesson">Skip</button>');
  }
  /** @param toPage where a place in the world is on the screen */
  update(dt, G, toPage) {
    const { ui } = this, hide = !G || ui.screen || ui.tale || ui.bind || ui.els.hud.hidden || ui.upright, q = G && (learning(G.hero) || this.course.bye > 0) ? (hide ? null : this.course.step(G, ui, dt)) : null;
    if (!q) { if (this.shown) { this.shown = ''; this.card.hidden = this.arrow.hidden = true; document.body.classList.remove('taught', 'taught-in'); } return; }
    if (!this.card) this.build(); const [n, p, skip] = this.card.children, key = `${q.id}|${q.text}|${q.n}|${q.ok}|${ui.busy}|${innerWidth}|${G.party?.size || 0}`; document.body.classList.toggle('taught-in', ui.busy);
    if (key !== this.shown) { const was = this.shown.split('|')[0]; this.shown = key; this.card.hidden = false; n.textContent = q.ok ? '✓' : q.bye ? '' : `${q.n} of ${q.of}`; n.hidden = Boolean(q.bye); p.innerHTML = keyed(q.text); skip.hidden = Boolean(q.ok || q.bye); this.card.className = q.ok ? 'ok' : ''; if (was !== q.id) { this.card.classList.remove('new'); void this.card.offsetWidth; this.card.classList.add('new'); if (!q.ok && !q.bye) sfx('ui'); } document.body.classList.add('taught'); const lh = `${this.card.offsetHeight}px`; if (ui.touch && ui.busy && this.lh !== lh + ui.busy) ui.dirty = true; this.lh = lh + ui.busy; document.documentElement.style.setProperty('--lh', lh); /* the panel under it has to fit what is left */ this.floor = this.card.offsetTop + this.card.offsetHeight; const r = this.card.getBoundingClientRect(); this.sides = [r.left - 20, r.right + 20]; }
    this.point(G, q.to, toPage);
  }
  point(G, to, toPage) {
    const at = to && this.find(G, to, toPage); this.arrow.hidden = !at; if (at) this.arrow.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) rotate(${(at.a || 0).toFixed(3)}rad)`;
  }
  /** Where the tip of the arrow goes, and which way it points. a: 0 is down. */
  find(G, to, toPage) {
    let e = null;
    if (to.el) e = document.querySelector(to.el); else if ('it' in to) {
      if (!to.it) return null; e = to.then && document.querySelector(to.then); if (!e || !e.offsetWidth) { const sq = (x, y) => document.querySelector(`#panels [data-act="cell"][data-c="inv"][data-x="${x}"][data-y="${y}"]`)?.getBoundingClientRect(), b = baseOf(to.it.it), a = sq(to.it.x, to.it.y), z = sq(to.it.x + b.w - 1, to.it.y + b.h - 1); return a && z && a.width ? { x: (a.left + z.right) / 2, y: a.top + Math.min(14, CELL / 3) } : null; }
    }
    if (e) { const r = e.getBoundingClientRect(); if (!r.width) return null; const x = r.left + r.width / 2; return r.top < 100 ? { x, y: r.bottom + 4, a: Math.PI } : { x, y: r.top - 6 }; } if (to.x === undefined) return null;
    const w = innerWidth, h = innerHeight, q = toPage(to.x, to.y, to.z || 0), side = this.ui.touch ? 0.7 : 0.93, me = toPage(G.p.x, G.p.y, 24); if (q.x > w * 0.07 && q.x < w * (q.y > h * 0.4 ? side : 0.93) && q.y < h * (this.ui.touch ? 0.94 : 0.8)) { if (q.y > this.floor + 44 || (q.y > 60 && (q.x < this.sides[0] || q.x > this.sides[1]))) return q; const f = toPage(to.x, to.y, 0); if (f.y > this.floor + 8) return { x: f.x, y: f.y + 14, a: Math.PI }; } // the card is over it, so it points up from below
    const f = toPage(to.x, to.y, 24), dx = f.x - me.x, dy = f.y - me.y, d = Math.hypot(dx, dy) || 1, r = Math.min(w, h) * 0.27; return { x: me.x + (dx / d) * r, y: me.y + (dy / d) * r, a: Math.atan2(-dx, dy) }; // out of sight, so it circles you and points the way
  }
}
