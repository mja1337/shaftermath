// Picks a renderer: 3D when the graphics card can do it, the classic 2D one otherwise.
import { Renderer } from './renderer.js';
import { GLRenderer } from './gl/renderer.js';
import { settings, saveSettings } from '../core/save.js';
import { handheld } from '../core/touch.js';

export const GRAPHICS = { auto: 'Auto', ultra: 'Ultra', high: 'High', medium: 'Medium', low: 'Low', classic: 'Classic 2D' };
/** ok turns false once 3D has failed on this computer; it is then left alone until the page is reloaded. */
export const support = { ok: true, why: '' };
let solid = null, flat = null;
/** What Auto starts from, how far up it may go (see GLRenderer.steps), how many million pixels to begin with, and the lowest of the RUNGS in pace.js it may go down to. A phone has a small screen, a battery and a much slower graphics chip. pace.js finds the sharpness that suits it from there, but on a screen that small the lowest steps save next to nothing and turn everybody into a smudge. */
export const START = (phone) => (phone ? { q: 'medium', cap: 1, room: 2, last: 3 } : { q: 'high', cap: 2 });
/** The size of picture that suited each window before, so the next visit starts there instead of finding it again. Only the last few are kept. */
const settle = (key, rung) => { const all = { ...settings.sizes }; delete all[key]; all[key] = rung; settings.sizes = Object.fromEntries(Object.entries(all).slice(-12)); solid.known = settings.sizes; saveSettings(); };

/** again is called if the graphics card gives up part-way through, so the game can carry on in 2D. */
export function createRenderer(canvas, again) {
  const want = settings.graphics in GRAPHICS ? settings.graphics : 'auto', A = START(handheld()), q = want === 'auto' ? A.q : want;
  const fail = (e) => { if (!support.ok) return; support.ok = false; support.why = String(e?.message || e || 'The graphics card stopped responding'); console.warn('3D graphics unavailable, using classic:', support.why); again?.(); };
  if (want !== 'classic' && support.ok) {
    try {
      if (solid) { if (solid.quality !== q) solid.setQuality(q); } else { solid = new GLRenderer(canvas, q, settings.sizes, A.room, A.last); solid.onSettled = settle; solid.onLost = fail; solid.loading.catch(fail); }
      solid.auto = want === 'auto'; solid.cap = A.cap; if (solid.full !== (settings.pixels === 'full')) { solid.full = settings.pixels === 'full'; solid.targets(); } solid.view.hidden = false; document.body.classList.add('solid'); return solid;
    } catch (e) { again = null; fail(e); document.getElementById('view')?.remove(); solid = null; }
  }
  if (solid) solid.view.hidden = true; document.body.classList.remove('solid'); return (flat ||= new Renderer(canvas));
}
