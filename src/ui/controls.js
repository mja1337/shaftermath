// Turns mouse or pad input into orders for the player. Both devices drive the same six skill slots.
import { BTN } from '../core/input.js';
import { alive } from '../game/combat.js';
import { hasLOS, clearShot } from '../game/path.js';
import { dist, angleDiff } from '../core/util.js';

export const PAD_SLOTS = [BTN.A, BTN.X, BTN.Y, BTN.B, BTN.RB, BTN.RT];
export const PAD_LABEL = ['A', 'X', 'Y', 'B', 'RB', 'RT'], KEY_LABEL = ['LMB', 'RMB', '1', '2', '3', '4'];
const USABLE = ['npc', 'stash', 'fabricator', 'lift', 'up', 'down', 'chest', 'corpse', 'portal', 'sealed'];
const usable = (o) => USABLE.includes(o.type) && !o.gone && !(o.type === 'chest' && o.open);
const HIT = { npc: [30, 26], lift: [34, 40], stash: [22, 24], fabricator: [26, 24], portal: [28, 22], down: [4, 28], up: [12, 24], sealed: [30, 28] };
const TAP = 0.3;
/** Screen directions to ground directions: the world is turned 45 degrees under the camera. */
const turn = (s) => ({ x: (s.x + s.y) * 0.7071, y: (s.y - s.x) * 0.7071 });
const orderFor = (o) => (o.def ? { type: 'use', slot: 0, target: o } : o.breakable ? { type: 'use', slot: 0, target: o } : o.uidG ? { type: 'pick', g: o } : { type: 'talk', o });

export class Controls {
  constructor(input, renderer) { this.input = input; this.r = renderer; this.focus = null; this.drag = null; this.swallow = false; this.moveT = 0; this.tap = [0, 0, 0, 0, 0, 0]; }

  /** Hands off. Used in co-op while a menu is open, because the game does not stop. */
  none(G) { this.drag = null; this.focus = null; this.tap.fill(0); return { move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } }; }
  /** @param blocked true while a panel or menu has the pad */
  read(G, dt, blocked) {
    const none = { move: null, held: [false, false, false, false, false, false], aim: { x: G.p.x, y: G.p.y, target: null } };
    if (G.p.dead) { this.focus = null; return none; }
    if (G.p.act !== this.lastAct) { this.lastAct = G.p.act; if (G.p.act) this.tap.fill(0); }
    const ctl = this.input.device === 'pad' ? this.readPad(G, blocked, none) : this.readMouse(G, dt, none);
    // A quick tap counts for a moment, so presses during another attack are not lost
    this.tap.forEach((t, i) => { if (t > 0) { this.tap[i] = t - dt; ctl.held[i] = true; } });
    return ctl;
  }

  /** The thing to pick up or use within arm's reach, good loot first. */
  near(G) {
    const { p, level: L } = G; let near = null, nd = Infinity;
    const consider = (o, reach, bias) => { const d = dist(o, p); if (d < reach && d - bias < nd) { nd = d - bias; near = o; } };
    for (const g of L.items) if (g.kind === 'item' && g.t > 0.4) consider(g, 1.9, g.beam ? 1 : 0.2);
    for (const o of L.objs) if (usable(o)) consider(o, 2.1, 0);
    return near;
  }
  /** Picks it up or uses it on the spot. True if you can keep walking. */
  use(G, o) { if (o.uidG) { G.pickUp(o); return true; } G.interact(o); return false; }

  hover(G) {
    const { x, y } = this.input.mouse, L = G.level, Z = this.r.zoom, seen = (e) => L.seen[(e.y | 0) * L.w + (e.x | 0)];
    const label = this.r.labels.find((l) => Math.abs(x - l.x) < l.w / 2 && Math.abs(y - l.y) < l.h / 2);
    if (label) return label.g;
    let best = null, bd = 1;
    for (const m of L.mons) { if (!alive(m) || !seen(m)) continue; const q = this.r.toPage(m.x, m.y, 18 * m.def.size), d = Math.hypot((x - q.x) / 22, (y - q.y) / 30) / (Z * m.def.size); if (d < bd) { bd = d; best = m; } }
    if (best) return best;
    for (const o of L.objs) { if ((!usable(o) && !o.breakable) || !seen(o)) continue; const [z, r] = HIT[o.type] || [12, 20], q = this.r.toPage(o.x, o.y, z), d = Math.hypot(x - q.x, (y - q.y) * 0.75) / (r * Z); if (d < bd) { bd = d; best = o; } }
    return best;
  }

  readMouse(G, dt, ctl) {
    const { mouse: m, keys } = this.input, w = this.r.toWorld(m.x, m.y);
    const over = this.focus = this.overUi ? null : this.hover(G), walk = this.input.walk();
    ctl.aim = { x: w.x, y: w.y, target: over?.def ? over : null };
    if (walk) this.byKeys = true; else if (m.leftHit) this.byKeys = false;
    if (this.byKeys) { // the keys do the walking, so what is close by lights up and F uses it
      const near = this.near(G); if (!over && !this.overUi) this.focus = near;
      if (near && this.input.hits.has('f')) { this.input.hits.delete('f'); if (!this.use(G, near)) return ctl; }
    }
    if (walk) {
      // Clicking never walks you off course: it uses what is in reach, and otherwise attacks towards the cursor
      ctl.move = turn(walk); this.drag = null;
      const thing = over && !over.def && !over.breakable ? over : null;
      if (m.leftHit && thing) { this.busyHand = true; if (dist(thing, G.p) < 2.1 && !this.use(G, thing)) return { ...ctl, move: null }; }
      if (!m.left) this.busyHand = false; else if (!this.busyHand && !thing) ctl.held[0] = true;
      if (over?.breakable) ctl.aim = { x: over.x, y: over.y, target: over }; else if (over?.def) ctl.aim = { x: over.x, y: over.y, target: G.S.weapon.melee && dist(over, G.p) < 2 ? over : null };
    } else if (m.leftHit && !m.shift) { this.drag = over ? { on: over } : { ground: true }; ctl.order = over ? orderFor(over) : { type: 'move', ...w }; this.moveT = 0.12; } else if (m.left && !m.shift && this.drag) {
      if (this.drag.ground) { if ((this.moveT -= dt) <= 0) { this.moveT = 0.1; ctl.order = { type: 'move', ...w }; ctl.keepPath = true; } } else {
        const t = this.drag.on;
        if ((t.def && !alive(t)) || (t.breakable && t.gone)) { if (over?.def) this.drag.on = over; } else if ((t.def || t.breakable) && !G.p.intent && !G.p.act) ctl.order = orderFor(t);
      }
    }
    if (!m.left) this.drag = null;
    if (!walk) ctl.held[0] = m.left && m.shift; ctl.held[1] = m.right;
    for (let i = 0; i < 4; i++) { ctl.held[i + 2] = keys.has(String(i + 1)); if (this.input.hits.has(String(i + 1))) this.tap[i + 2] = TAP; }
    if (m.rightHit) this.tap[1] = TAP;
    return ctl;
  }

  readPad(G, blocked, ctl) {
    const pad = this.input.pad, { p, level: L } = G, seen = (e) => L.seen[(e.y | 0) * L.w + (e.x | 0)];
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
    this.last = target;
    ctl.aim = target ? { x: target.x, y: target.y, target } : { x: p.x + Math.cos(dir) * 4.5, y: p.y + Math.sin(dir) * 4.5, target: null };

    const near = this.near(G);
    const danger = target && target.state !== 'sleep' && dist(target, p) < 3.2;
    this.focus = near && !danger ? near : target;
    const held = pad.held;
    // Already in reach on a pad, so it happens at once and never fights the stick
    if (pad.hit[BTN.A] && near && !danger) { this.swallow = true; pad.hit[BTN.A] = false; if (!this.use(G, near)) return { ...ctl, move: null }; }
    if (!held[BTN.A]) this.swallow = false;
    PAD_SLOTS.forEach((b, i) => { const ok = !(i === 0 && this.swallow); ctl.held[i] = held[b] && ok; if (pad.hit[b] && ok) this.tap[i] = TAP; });
    return ctl;
  }
}
