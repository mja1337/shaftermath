// The ring of gestures and the chat line. Both only exist while you play with others.
// The ring opens while something is held: the middle mouse button, V, or down on the D-pad. Point at one and let go. On a phone a button opens it and a tap picks.
import { MOTES, TALK } from '../data/motes.js';
import { CLASSES } from '../data/classes.js';
import { gesture, speak } from '../game/talk.js';
import { line } from '../net/pack.js';
import { settings } from '../core/save.js';
import { sfx } from '../core/audio.js';
import { BTN } from '../core/input.js';

/** How far the signs are from the middle, how far you point before it counts, how long D-pad down is held before it is not a tap for the map, and how long a choice made with a stick is kept after it springs back. */
export const RING = { r: 98, slack: 26, hold: 0.24, keep: 0.4 };
/** Which of the eight something points at, 0 at the top and then clockwise. x and y as on a screen. */
export const pointed = (x, y) => (Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 2 + 8) % 8;
const sign = (m) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${m.art}"/></svg>`;

export class Talk {
  constructor(ui) {
    Object.assign(this, { ui, ring: null, down: 0, typing: false, lines: [], tall: 0 });
    const add = (id, html) => { const d = document.createElement('div'); d.id = id; d.innerHTML = html; d.hidden = true; document.getElementById('ui').append(d); return d; }, r = (i) => [Math.cos((i - 2) * Math.PI / 4), Math.sin((i - 2) * Math.PI / 4)].map((v) => `${Math.round(v * RING.r)}px`);
    this.wheel = add('ring', `${MOTES.map((m, i) => `<button data-m="${i}" style="left:${r(i)[0]};top:${r(i)[1]}">${sign(m)}<span>${m.name}</span></button>`).join('')}<b data-act="type"></b>`); this.mid = this.wheel.querySelector('b');
    this.box = add('chat', '<div class="log" role="log"></div><label><span></span><input id="say" maxlength="140" autocomplete="off" autocapitalize="sentences" enterkeyhint="send" spellcheck="false" aria-label="Say something to the others"></label>'); this.log = this.box.firstChild; this.input = this.box.querySelector('input');
    this.input.addEventListener('blur', () => { if (document.hasFocus()) this.stop(); }); // clicked back into the game. In another window it waits
  }
  /** Whether there is anybody to talk to, and nothing over the game. While you are down you can still call for help. */
  get can() { const { G, screen, tale } = this.ui; return Boolean(G?.party) && (!screen || screen === 'death') && !tale; }
  get chatty() { return this.can && settings.chat !== false; }

  // ---------- the ring ----------
  /** @param by what is held: 'mouse', 'key', 'pad', or 'touch' for one that stays until you tap */
  open(by) {
    const { mouse } = this.ui.input, w = innerWidth, h = innerHeight, mid = by === 'pad' || by === 'touch', edge = RING.r + 58, x = mid ? w / 2 : Math.min(w - edge, Math.max(edge, mouse.x)), y = mid ? h / 2 : Math.min(h - edge, Math.max(edge, mouse.y));
    this.ring = { by, x0: mouse.x, y0: mouse.y, pick: -1, was: 0 }; this.wheel.style.transform = `translate(${x}px,${y}px)`; this.wheel.hidden = false; this.wheel.classList.toggle('taps', by === 'touch'); this.pick(-1, true); sfx('ui');
  }
  pick(i, force) { const r = this.ring; if (r.pick === i && !force) return; r.pick = i; this.wheel.querySelectorAll('button').forEach((b, n) => b.classList.toggle('on', n === i)); this.mid.textContent = i >= 0 ? MOTES[i].name : r.by === 'touch' ? (this.chatty ? 'Type' : 'Close') : 'Cancel'; }
  /** @param i one of the eight, or -1 for none of them */
  close(i = -1) { if (!this.ring) return; this.ring = null; this.wheel.hidden = true; const { G } = this.ui; if (i >= 0 && G && !gesture(G, i)) sfx('error'); }
  /** D-pad down: a tap is still for the map. */
  held(dt) {
    const { pad } = this.ui.input; if (this.down && !pad.held[BTN.DOWN]) { if (!this.ring && this.can) this.ui.cycleMap(); this.down = 0; } else if (this.down) { this.down += dt; if (this.down > RING.hold && !this.ring && this.can) this.open('pad'); }
  }
  point(dt) {
    const r = this.ring, { input } = this.ui, { mouse, pad } = input;
    if (!this.can) { this.close(); return; }
    if (r.by === 'touch') return;
    if (r.by === 'pad') {
      const s = pad.r.m > pad.l.m ? pad.r : pad.l; if (s.m > 0.45) { this.pick(pointed(s.x, s.y)); r.was = RING.keep; } else if ((r.was -= dt) <= 0) this.pick(-1); if (!pad.held[BTN.DOWN]) this.close(r.pick); return;
    }
    const x = mouse.x - r.x0, y = mouse.y - r.y0; this.pick(Math.hypot(x, y) > RING.slack ? pointed(x, y) : -1); if (!(r.by === 'mouse' ? mouse.mid : input.keys.has('v'))) this.close(r.pick);
  }

  // ---------- chat ----------
  type() { if (!this.chatty || this.typing) return; this.close(); this.typing = true; this.ui.input.keys.clear(); this.box.classList.add('open'); this.box.hidden = false; this.box.querySelector('label span').textContent = `${this.ui.G.hero.name}:`; this.input.focus({ preventScroll: true }); this.log.scrollTop = 1e6; this.fit(); }
  /** @param send whether what was typed goes out. Otherwise it is still there the next time */
  stop(send) {
    if (!this.typing) return; if (send) { const text = line(this.input.value); if (text && !speak(this.ui.G, text)) { sfx('error'); this.input.classList.remove('no'); void this.input.offsetWidth; this.input.classList.add('no'); return; } this.input.value = ''; }
    this.typing = false; this.box.classList.remove('open'); if (document.activeElement === this.input) this.input.blur(); this.fit();
  }
  /** Somebody said something. Only ever put on the page as plain text. */
  add({ name, cls, text, mine }) {
    if (settings.chat === false && !mine) return; const d = document.createElement('div'), b = document.createElement('b'); b.textContent = `${name}: `; b.style.color = CLASSES[cls]?.trim || '#fff'; d.append(b, text); d.dataset.t = performance.now(); this.log.append(d); while (this.log.children.length > TALK.keep) this.log.firstChild.remove(); if (!mine) sfx('chat'); this.log.scrollTop = 1e6; this.fit();
  }
  clear() { this.close(); this.stop(); this.input.value = ''; this.log.replaceChildren(); this.down = 0; this.fit(); }
  /** Older lines go after a while, unless you are typing. The game's own messages move up to make room. */
  fit() {
    const now = performance.now(); let any = this.typing; for (const d of this.log.children) { const old = now - d.dataset.t > TALK.fade * 1000; if (d.classList.contains('old') !== old) d.classList.toggle('old', old); any ||= !old; }
    if (this.box.hidden === any) this.box.hidden = !any; const h = any && !(this.typing && this.ui.touch) ? this.box.offsetHeight : 0; /* on a phone you type at the top, clear of the keyboard */ if (h !== this.tall) { this.tall = h; document.body.style.setProperty('--chat', `${h ? h + 6 : 0}px`); }
  }

  /** Every frame. */
  update(dt) {
    const { ui } = this, { input } = ui, k = input.hits; if (!ui.G?.party) { if (this.log.childElementCount || this.ring || this.typing) this.clear(); return; }
    if (this.typing && !this.chatty) this.stop();
    if (k.has('enter')) { if (this.typing) this.stop(true); else this.type(); }
    this.held(dt); if (!this.ring && !this.typing && this.can) { if (input.mouse.midHit) this.open('mouse'); else if (k.has('v')) this.open('key'); }
    if (this.ring) this.point(dt); this.fit();
  }
}
