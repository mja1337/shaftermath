// Picks a renderer: 3D when the graphics card can do it, the classic 2D one otherwise.
import { Renderer } from './renderer.js';
import { GLRenderer } from './gl/renderer.js';
import { settings } from '../core/save.js';

export const GRAPHICS = { auto: 'Auto', ultra: 'Ultra', high: 'High', medium: 'Medium', low: 'Low', classic: 'Classic 2D' };
/** ok turns false once 3D has failed on this computer; it is then left alone until the page is reloaded. */
export const support = { ok: true, why: '' };
let solid = null, flat = null;

/** again is called if the graphics card gives up part-way through, so the game can carry on in 2D. */
export function createRenderer(canvas, again) {
  const want = settings.graphics in GRAPHICS ? settings.graphics : 'auto', q = want === 'auto' ? 'high' : want;
  const fail = (e) => { if (!support.ok) return; support.ok = false; support.why = String(e?.message || e || 'The graphics card stopped responding'); console.warn('3D graphics unavailable, using classic:', support.why); again?.(); };
  if (want !== 'classic' && support.ok) {
    try {
      if (solid) { if (solid.quality !== q) solid.setQuality(q); } else { solid = new GLRenderer(canvas, q); solid.onLost = fail; solid.loading.catch(fail); }
      solid.auto = want === 'auto'; solid.cap = 3; solid.view.hidden = false; document.body.classList.add('solid'); return solid;
    } catch (e) { again = null; fail(e); document.getElementById('view')?.remove(); solid = null; }
  }
  if (solid) solid.view.hidden = true; document.body.classList.remove('solid'); return (flat ||= new Renderer(canvas));
}
