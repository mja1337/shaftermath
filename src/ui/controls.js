// Turns mouse, pad or touch input into orders for the player. All of them drive the same six skill slots.
import { BTN } from '../core/input.js';
import { cap } from './buttons.js';
import { Touch, TOUCH } from '../core/touch.js';
import { alive } from '../game/combat.js';
import { hasLOS, clearShot } from '../game/path.js';
import { GLOW } from '../data/senses.js';
import { wanted } from '../game/contract.js';
import { canDisarm, REACH } from '../game/traps.js';
import { canDig } from '../game/hewer.js';
import { stands } from '../game/player.js';
import { findSpot } from '../game/grid.js';
import { dull } from '../game/hero.js';
import { formOf, skillIn } from '../data/forms.js';
import { RARITY } from '../game/items.js';
import { dist, angleDiff } from '../core/util.js';

export const PAD_SLOTS = [BTN.A, BTN.X, BTN.Y, BTN.B, BTN.RB, BTN.RT];
export const KEY_LABEL = ['LMB', 'RMB', '1', '2', '3', '4'], TYPED_LABEL = ['Space', 'Shift', '1', '2', '3', '4'], TOUCH_LABEL = ['Attack', '1', '2', '3', '4', '5'];
/** What to call the six skill slots, going by what the player is attacking with. */
export const slotNames = (ui) => (ui.touch ? TOUCH_LABEL : ui.pad ? ['A', 'X', 'Y', 'B', 'RB', 'RT'].map(cap) : ui.typed ? TYPED_LABEL : KEY_LABEL);
const USABLE = ['npc', 'stash', 'fabricator', 'board', 'lift', 'up', 'down', 'chest', 'shrine', 'corpse', 'portal', 'sealed', 'notice', 'aidbox', 'fusebox', 'maskbox', 'relief', 'placard'];
const usable = (o) => (USABLE.includes(o.type) && !o.gone && !((o.type === 'chest' || o.type === 'shrine' || o.type === 'fusebox') && o.open) && !o.used) || wanted(o);
const HIT = { npc: [30, 26], lift: [34, 40], stash: [22, 24], fabricator: [26, 24], board: [22, 30], portal: [28, 22], down: [4, 28], up: [12, 24], sealed: [30, 28], pump: [24, 30], box: [14, 20], shrine: [20, 34], notice: [22, 26], aidbox: [28, 20], fusebox: [28, 20], maskbox: [24, 26], extinguisher: [16, 22], relief: [26, 24], placard: [22, 24], crack: [20, 26] };
/** Things that are there to be hit: crates, barrels, cracked walls, and fallen stones for a Hewer. */
const hittable = (G, o) => Boolean(o) && (((o.breakable || o.type === 'crack') && stands(o)) || canDig(G, o));
/** How near a cracked wall has to be before it can be pointed at. From further off it has to be spotted by eye. */
const WALL = 3.2;
const TAP = 0.3, NONE = { x: 0, y: 0, m: 0 };
/** Skills that go off once and then recharge, or have to be set up, and need a place or a direction. On a touch screen these wait to see whether you drag. */
const placed = (s) => Boolean((s.cd || s.setup) && s.aim !== 'self');
/** Screen directions to ground directions: the world is turned 45 degrees under the camera. */
const turn = (s) => ({ x: (s.x + s.y) * 0.7071, y: (s.y - s.x) * 0.7071 });
/** What an attack can be pointed at besides monsters: lights to put out, and props to bring down. */
const AIMED = (o) => GLOW[o.type] || o.type === 'timber';
const orderFor = (G, o) => (o.def || hittable(G, o) ? { type: 'use', slot: 0, target: o } : o.uidG ? { type: 'pick', g: o } : { type: 'talk', o });

export class Controls {
  constructor(input, renderer) { this.input = input; this.r = renderer; this.focus = null; this.drag = null; this.swallow = false; this.moveT = 0; this.tap = [0, 0, 0, 0, 0, 0]; }

  /** Hands off. Used in co-op while a menu is open, because the game does not stop. */
  none(G) { this.drag = null; this.focus = null; this.eyed = null; this.tap.fill(0); return { move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } }; }
  /** @param blocked true while a panel or menu has the pad */
  read(G, dt, blocked) {
    const none = { move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } };
    if (G.p.dead) { this.focus = null; this.input.touch?.letGo(); return none; }
    if (G.p.act !== this.lastAct) { this.lastAct = G.p.act; if (G.p.act) this.tap.fill(0); }
    const ctl = this.input.device === 'pad' ? this.readPad(G, blocked, none) : this.input.device === 'touch' ? this.readTouch(G, blocked, none) : this.readMouse(G, dt, none);
    // A quick tap counts for a moment, so presses during another attack are not lost
    this.tap.forEach((t, i) => { if (t > 0) { this.tap[i] = t - dt; ctl.held[i] = true; } });
    return ctl;
  }

  /** The thing to pick up or use within arm's reach, good loot first. */
  near(G) {
    const { p, level: L } = G; let near = null, nd = Infinity;
    const consider = (o, reach, bias) => { const d = dist(o, p); if (d < reach && d - bias < nd) { nd = d - bias; near = o; } };
    for (const g of L.items) if (g.kind === 'item' && g.t > 0.4 && dist(g, p) < 1.9) consider(g, 1.9, !G.placeFor(g.it) && !findSpot(G.hero.inv, g.it) ? -4 : G.threw?.has(g.it.uid) ? -3 : g.beam ? 1 : dull(G.hero, G.S, g.it) ? -1.2 : 0.2 + (g.it.chip ? 1 : RARITY[g.it.rarity].rank) * 0.2); // what you have no room for, or have just thrown away, must not stand in the way of the rest of a heap
    for (const o of L.objs) if (usable(o)) consider(o, 2.1, 0);
    if (!p.act?.fix) for (const o of L.traps) if (canDisarm(G, o)) consider(o, o.r + REACH, -1); // anything else in reach comes first
    return near;
  }
  /** Picks it up or uses it on the spot. True if you can keep walking. */
  use(G, o) { if (o.uidG) { G.pickUp(o); return true; } G.interact(o); return false; }

  /** @param at where on the page @param ease how far beside a thing still counts. A finger needs more than a mouse */
  hover(G, at = this.input.mouse, ease = 1) {
    const { x, y } = at, L = G.level, Z = this.r.zoom, seen = (e) => L.seen[(e.y | 0) * L.w + (e.x | 0)];
    const label = this.r.labels.find((l) => Math.abs(x - l.x) < l.w / 2 && Math.abs(y - l.y) < l.h / 2);
    if (label) return label.g;
    let best = null, bd = ease;
    for (const m of L.mons) { if (!alive(m) || !seen(m) || m.hidden) continue; const q = this.r.toPage(m.x, m.y, 18 * m.def.size), d = Math.hypot((x - q.x) / 22, (y - q.y) / 30) / (Z * m.def.size); if (d < bd) { bd = d; best = m; } }
    if (best) return L.objs.find((o) => o.type === 'crack' && this.under(G, o, x, y) < bd) || best; // close by, the cracked wall you point at comes before the monster beside it
    // Loot itself, and not only its name. With the keys a click is also a shot, so then only what is in reach
    for (const { g } of this.r.labels) { if (this.byKeys && dist(g, G.p) > 2.1) continue; const q = this.r.toPage(g.x, g.y, 3), d = Math.hypot(x - q.x, (y - q.y) * 1.5) / (26 * Z); if (d < bd) { bd = d; best = g; } }
    if (best) return best;
    for (const o of L.objs) { if ((!usable(o) && !hittable(G, o)) || !seen(o)) continue; const d = this.under(G, o, x, y); if (d < bd) { bd = d; best = o; } }
    // Traps an Engineer can click. With the keys, F does that instead, so you can still shoot across one
    if (!best && !this.byKeys) for (const o of L.traps) if (canDisarm(G, o) && seen(o)) { const q = this.r.toPage(o.x, o.y, 0), d = Math.hypot(x - q.x, (y - q.y) * 2) / (Math.min(o.r, 1.1) * 45 * Z); if (d < bd) { bd = d; best = o; } }
    if (!best) for (const o of L.piles) if (canDig(G, o) && seen(o)) { const q = this.r.toPage(o.x, o.y, 14), d = Math.hypot(x - q.x, (y - q.y) * 1.5) / (26 * Z); if (d < bd) { bd = d; best = o; } } // and the stones a Hewer can break
    return best;
  }

  /** How far a point on the page is from a thing, as a share of its size: under 1 is on it. */
  under(G, o, x, y) { if (o.type === 'crack' && dist(o, G.p) > WALL) return Infinity; const [z, r] = HIT[o.type] || [12, 20], q = this.r.toPage(o.x, o.y, z); return Math.hypot(x - q.x, (y - q.y) * 0.75) / (r * this.r.zoom); }
  /** Stone to swing at, for a pad or a thumb. A cracked wall you face comes before a monster, unless that one is in between. Fallen stones only come up if there is nobody to hit. */
  stone(G, dir, foe) {
    const { p, level: L } = G, off = (o) => Math.abs(angleDiff(dir, Math.atan2(o.y - p.y, o.x - p.x))), wall = L.objs.find((o) => o.type === 'crack' && dist(o, p) < (G.S.weapon.melee ? 2.3 : WALL) && off(o) < 0.5);
    if (wall && !(foe && off(foe) < 0.5 && dist(foe, p) < dist(wall, p) + 0.2)) return wall; if (foe) return null;
    return L.piles.filter((q) => canDig(G, q) && dist(q, p) < 1.9 && off(q) < 0.9).sort((a, b) => dist(a, p) - dist(b, p))[0] || null;
  }
  /** The mine lamp, other light or pit prop under the cursor. It stands well above its foot, which is where a shot has to go. */
  light(G) {
    const { x, y } = this.input.mouse, L = G.level, Z = this.r.zoom; if (L.town || L.arena) return null;
    return L.objs.find((o) => { if (!AIMED(o) || !L.seen[(o.y | 0) * L.w + (o.x | 0)]) return false; const tall = o.type === 'lamp' || o.type === 'timber', q = this.r.toPage(o.x, o.y, tall ? 34 : 14); return Math.hypot((x - q.x) / 18, (y - q.y) / (tall ? 34 : 22)) < Z; }) || null;
  }
  /**
   * Shift is the second attack. It also goes with a click, to attack without moving, so for people who walk by clicking
   * it waits a moment to see whether a click follows. R does the same without the wait: on Windows, five quick taps of Shift open a system box.
   */
  second(dt) {
    const { mouse: m, keys, hits } = this.input; if (hits.has('r') || (this.byKeys && hits.has('shift'))) this.tap[1] = TAP;
    if (keys.has('shift')) { this.shiftT = (this.shiftT || 0) + dt; if (m.left && !this.byKeys) this.shiftClick = true; } else { if (this.shiftT > 0 && this.shiftT <= 0.2 && !this.byKeys && !this.shiftClick) this.tap[1] = TAP; this.shiftT = 0; this.shiftClick = false; }
    return keys.has('r') || (keys.has('shift') && !this.shiftClick && (this.byKeys || this.shiftT > 0.2));
  }
  readMouse(G, dt, ctl) {
    const { mouse: m, keys, hits } = this.input, w = this.r.toWorld(m.x, m.y);
    const over = this.focus = this.overUi ? null : this.hover(G), walk = this.input.walk();
    ctl.aim = { x: w.x, y: w.y, target: over?.def ? over : null }; const bulb = !over && !this.overUi && this.light(G); this.eyed = bulb || null; if (bulb) ctl.aim = { x: bulb.x, y: bulb.y, target: null };
    if (walk) this.byKeys = true; else if (m.leftHit) this.byKeys = false;
    const first = keys.has(' '), second = this.second(dt); if (hits.has(' ')) this.tap[0] = TAP; if (first || second) this.typed = true; else if (m.left || m.right) this.typed = false;
    if (this.byKeys || hits.has('f')) { // the keys do the walking, so what is close by lights up. F uses it
      const near = this.near(G); if (!over && !this.overUi && this.byKeys) this.focus = near;
      if (near && hits.has('f')) { hits.delete('f'); if (!this.use(G, near)) return ctl; }
    }
    const firing = !walk && this.byKeys && (first || (m.left && !this.drag && !this.busyHand)); // let go of the keys and you stand still, but keep shooting
    if (walk || firing) {
      // Clicking never walks you off course: it uses what is in reach, and otherwise attacks towards the cursor
      ctl.move = walk ? turn(walk) : null; this.drag = null;
      const thing = over && !over.def && !hittable(G, over) ? over : null;
      if (m.leftHit && thing) { this.busyHand = true; if (dist(thing, G.p) < 2.1 && !this.use(G, thing)) return { ...ctl, move: null }; }
      if (!m.left) this.busyHand = false; else if (!this.busyHand && !thing) ctl.held[0] = true;
      if (hittable(G, over)) ctl.aim = { x: over.x, y: over.y, target: over.breakable ? over : null }; else if (over?.def) ctl.aim = { x: over.x, y: over.y, target: G.S.weapon.melee && dist(over, G.p) < 2 ? over : null };
    } else if (m.leftHit && !m.shift) { this.drag = over ? { on: over } : { ground: true }; ctl.order = over ? orderFor(G, over) : { type: 'move', ...w }; this.moveT = 0.12; } else if (m.left && !m.shift && this.drag) {
      if (this.drag.ground) { if ((this.moveT -= dt) <= 0) { this.moveT = 0.1; ctl.order = { type: 'move', ...w }; ctl.keepPath = true; } } else {
        const t = this.drag.on;
        if (t.def ? !alive(t) : (t.breakable || t.type === 'rubble' || t.f) && !stands(t)) { if (over?.def) this.drag.on = over; } else if ((t.def || hittable(G, t)) && !G.p.intent && !G.p.act) ctl.order = orderFor(G, t);
      }
    }
    if (!m.left) this.drag = null;
    if (!walk && !firing) ctl.held[0] = m.left && m.shift; if (first) { ctl.held[0] = true; if (hittable(G, over)) ctl.aim = { x: over.x, y: over.y, target: over.breakable ? over : null }; } ctl.held[1] = m.right || second;
    for (let i = 0; i < 4; i++) { ctl.held[i + 2] = keys.has(String(i + 1)); if (hits.has(String(i + 1))) this.tap[i + 2] = TAP; }
    if (m.rightHit) this.tap[1] = TAP;
    return ctl;
  }

  /** @param pad what is pressed. A touch screen hands in its own, shaped the same way */
  readPad(G, blocked, ctl, pad = this.input.pad) {
    const { p, level: L } = G, seen = (e) => L.seen[(e.y | 0) * L.w + (e.x | 0)];
    if (blocked) { this.focus = null; this.swallow = true; this.tap.fill(0); return ctl; }
    if (pad.l.m) ctl.move = turn(pad.l);
    const free = pad.r.m > 0.3 ? turn(pad.r) : null, dir = free ? Math.atan2(free.y, free.x) : ctl.move ? Math.atan2(ctl.move.y, ctl.move.x) : p.face;
    let target = null, best = Infinity;
    for (const m of L.mons) {
      if (!alive(m) || !seen(m) || m.hidden) continue;
      const d = dist(m, p); if (d > 11) continue;
      const off = Math.abs(angleDiff(dir, Math.atan2(m.y - p.y, m.x - p.x)));
      if (free && off > 0.45) continue;
      const score = d + off * (free ? 9 : 2.4) + (m.state === 'sleep' ? 2 : 0) - (m === this.last ? 0.8 : 0) + (G.S.weapon.ranged && !clearShot(L, p.x, p.y, m.x, m.y, m) ? 5 : 0); // behind cover comes last
      if (score < best && hasLOS(L, p.x, p.y, m.x, m.y)) { best = score; target = m; }
    }
    this.last = target; const foe = target, stone = this.stone(G, dir, foe); if (stone) target = null; const bulb = this.eyed = !target && !stone && free && L.objs.find((o) => AIMED(o) && dist(o, p) < 9 && Math.abs(angleDiff(dir, Math.atan2(o.y - p.y, o.x - p.x))) < 0.2 && hasLOS(L, p.x, p.y, o.x, o.y));
    ctl.aim = target || bulb || stone ? { x: (target || bulb || stone).x, y: (target || bulb || stone).y, target } : { x: p.x + Math.cos(dir) * 4.5, y: p.y + Math.sin(dir) * 4.5, target: null };

    const near = this.near(G);
    const danger = foe && foe.state !== 'sleep' && dist(foe, p) < 3.2;
    this.focus = near && !danger ? near : stone && (free || stone.f || stone.hp !== undefined || stone.knock) ? stone : target; this.handy = near && !danger ? near : null;
    const held = pad.held;
    // Already in reach on a pad, so it happens at once and never fights the stick
    if (pad.hit[BTN.A] && near && !danger) { this.swallow = true; pad.hit[BTN.A] = false; if (!this.use(G, near)) return { ...ctl, move: null }; }
    if (!held[BTN.A]) this.swallow = false;
    PAD_SLOTS.forEach((b, i) => { const ok = !(i === 0 && this.swallow); ctl.held[i] = held[b] && ok; if (pad.hit[b] && ok) this.tap[i] = TAP; });
    return ctl;
  }

  /**
   * Thumbs on glass. The stick and the big button are a pad's left stick and A, so aiming, picking up and talking are the same code.
   * The other buttons fire while they are held, and a drag aims them. One that recharges or has to be set up goes off when you let go instead, so there is time to aim it. Slide back to the button to call it off, or hold still to have it aimed for you.
   */
  readTouch(G, blocked, ctl) {
    const T = this.input.touch, { p, hero } = G, pad = { l: T.l, r: NONE, held: new Array(17).fill(false), hit: new Array(17).fill(false) }; this.reticle = this.handy = null;
    if (blocked) { T.letGo(); this.thrown = null; return this.readPad(G, true, ctl, pad); }
    const { fresh, done, taps } = T.take(), press = (i, hit) => { pad.held[PAD_SLOTS[i]] = true; if (hit) pad.hit[PAD_SLOTS[i]] = true; }; let pull = null, by = null, brace = false;
    if (this.thrown && !(this.tap[this.thrown.i] > 0)) this.thrown = null; if (this.thrown) { pull = this.thrown.pull; by = this.thrown.s; } // still on its way, so it keeps the aim it was given
    for (const f of [...T.held.values(), ...done]) {
      const i = f.slot, s = hero.slots[i] && skillIn(hero.slots[i], formOf(hero, hero.slots[i])), up = done.includes(f), drag = Touch.pull(f), aims = () => { if (drag) { pull = drag; by = s; } }; if (!s) continue;
      if (!i || !placed(s)) { if (!up || fresh.includes(i)) press(i, fresh.includes(i)); if (!up) aims(); continue; }
      if (!up) { if (!f.on && f.far < TOUCH.far && T.age(f) > TOUCH.hold) { f.on = true; press(i, true); } if (f.on) { press(i); brace ||= Boolean(s.setup); } aims(); continue; } // a thumb resting on the stick must not undo what the other one is building
      if (f.on || (f.far >= TOUCH.far && !drag)) continue; pad.hit[PAD_SLOTS[i]] = true; if (drag) { this.thrown = { i, pull: drag, s }; pull = drag; by = s; }
    }
    if (brace) pad.l = NONE; if (pull) pad.r = { x: pull.x, y: pull.y, m: 1 };
    const out = this.readPad(G, false, ctl, pad);
    if (pull) {
      if (by.aim === 'point') { const a = turn(pull), d = Math.max(0.8, pull.k * (by.range || 8)), at = { x: p.x + a.x * d, y: p.y + a.y * d }; out.aim = { ...at, target: G.level.mons.find((m) => alive(m) && !m.hidden && dist(m, at) < 0.8) || null }; }
      if (!this.thrown) this.reticle = { x: out.aim.x, y: out.aim.y };
    }
    for (const q of taps) { // a tap on the picture itself: whatever it lands on is picked up, used or attacked, from any distance. A tap on bare ground is a missed button, so it does nothing
      const o = this.touched(G, q); if (!o) continue; if (!o.def && !hittable(G, o) && dist(o, p) < 2.1) { if (!this.use(G, o)) return { ...out, move: null }; } else if (!out.move) out.order = orderFor(G, o);
    }
    return out;
  }
  /** What a finger points at. It is less exact than a mouse, so near enough will do. */
  touched(G, q) {
    this.byKeys = false; const L = this.r.labels.filter((l) => Math.abs(q.x - l.x) < l.w / 2 + 8 && Math.abs(q.y - l.y) < l.h / 2 + 10).sort((a, b) => Math.abs(q.y - a.y) - Math.abs(q.y - b.y))[0]; if (L) return L.g;
    return this.hover(G, q, 1.6);
  }
}
