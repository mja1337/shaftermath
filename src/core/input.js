// Mouse, keyboard, gamepad and touch (which is in touch.js). Xbox pads report the standard layout in Chrome, Edge and Safari, wired or Bluetooth.
import { Touch } from './touch.js';

export const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const DEAD = 0.22;
const WALK = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0], arrowup: [0, -1], arrowleft: [-1, 0], arrowdown: [0, 1], arrowright: [1, 0] };
/** Digits by their place on the keyboard, so Shift does not turn 1 into ! and leave it stuck. */
const named = (e) => (/^Digit\d$/.test(e.code) ? e.code[5] : e.key.toLowerCase());
const stick = (x, y) => { const m = Math.hypot(x, y); if (m < DEAD) return { x: 0, y: 0, m: 0 }; const k = Math.min(1, (m - DEAD) / (0.95 - DEAD)); return { x: (x / m) * k, y: (y / m) * k, m: k }; };

export class Input {
  constructor(canvas) {
    this.mouse = { x: 0, y: 0, left: false, right: false, leftHit: false, rightHit: false, shift: false };
    this.keys = new Set(); this.hits = new Set();
    this.device = 'mouse'; this.onWheel = null; this.onDevice = null; this.onPad = null; this.capture = false;
    this.pad = { on: false, l: { x: 0, y: 0, m: 0 }, r: { x: 0, y: 0, m: 0 }, held: new Array(17).fill(false), hit: new Array(17).fill(false), raw: null }; this.touch = new Touch();
    const m = this.mouse, move = (e) => { if (this.touch.echo()) return; if (Math.abs(e.clientX - m.x) + Math.abs(e.clientY - m.y) > 2) this.use('mouse'); m.x = e.clientX; m.y = e.clientY; m.shift = e.shiftKey; };
    addEventListener('mousemove', move);
    addEventListener('mousedown', move, true); // a click can arrive without a move first
    canvas.addEventListener('mousedown', (e) => { if (this.touch.echo()) return; move(e); this.use('mouse'); if (e.button === 0) m.left = m.leftHit = true; if (e.button === 2) m.right = m.rightHit = true; });
    addEventListener('mouseup', (e) => { if (e.button === 0) m.left = false; if (e.button === 2) m.right = false; });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => this.onWheel?.(e), { passive: false });
    addEventListener('blur', () => { m.left = m.right = false; this.keys.clear(); });
    addEventListener('keydown', (e) => {
      m.shift = e.shiftKey;
      if (e.target.tagName === 'INPUT' && e.key !== 'Escape' && e.key !== 'Enter') return;
      if (['Tab', ' ', 'ArrowUp', 'ArrowDown'].includes(e.key)) e.preventDefault();
      if (e.metaKey || e.ctrlKey || e.repeat) return;
      const k = named(e); this.keys.add(k); this.hits.add(k); if (WALK[k] || k === ' ' || k === 'shift') this.use('mouse');
    });
    addEventListener('keyup', (e) => { m.shift = e.shiftKey; if (e.key === ' ' && e.target.tagName !== 'INPUT') e.preventDefault(); // Space attacks, so it must not press a button that was clicked earlier
      if (e.key === 'Meta' || e.key === 'Alt') this.keys.clear(); else this.keys.delete(named(e)); }); // a Mac hides key releases while Cmd is down
    addEventListener('gamepadconnected', (e) => this.onPad?.(true, e.gamepad));
    addEventListener('gamepaddisconnected', (e) => this.onPad?.(false, e.gamepad));
  }
  use(d) { if (this.device !== d) { this.device = d; this.onDevice?.(d); } }
  poll() {
    const p = this.pad, g = [...(navigator.getGamepads?.() || [])].find((x) => x && x.connected && x.buttons.length >= 12);
    p.on = Boolean(g); p.raw = g || null;
    if (!g) { p.held.fill(false); p.hit.fill(false); p.l = p.r = { x: 0, y: 0, m: 0 }; return; }
    p.l = stick(g.axes[0] || 0, g.axes[1] || 0); p.r = stick(g.axes[2] || 0, g.axes[3] || 0);
    for (let i = 0; i < 17; i++) { const b = g.buttons[i], on = Boolean(b && (b.pressed || b.value > 0.35)); p.hit[i] = on && !p.held[i]; p.held[i] = on; }
    if (p.l.m || p.r.m || p.hit.some(Boolean)) this.use('pad');
  }
  /** Which way the walking keys point on the screen, or null. */
  walk() { let x = 0, y = 0; for (const k of this.keys) if (WALK[k]) { x += WALK[k][0]; y += WALK[k][1]; } x = Math.sign(x); y = Math.sign(y); const m = Math.hypot(x, y); return m ? { x: x / m, y: y / m } : null; }
  /** Call at the end of a frame. */
  clear() { this.hits.clear(); this.mouse.leftHit = this.mouse.rightHit = false; }
  rumble(strong, weak, ms) { if (this.device === 'pad') this.pad.raw?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch?.(() => {}); }
}
