// Picks a renderer: 3D when the graphics card can do it, the classic 2D one otherwise.
import { FlatRenderer } from './flat.js';
import { GLRenderer } from './gl/renderer.js';
import { settings, saveSettings, loadHeroes } from '../core/save.js';
import { handheld } from '../core/touch.js';
import { firstGo } from './guess.js';

export const GRAPHICS = { auto: 'Auto', ultra: 'Ultra', high: 'High', medium: 'Medium', low: 'Low', classic: 'Classic 2D' };
/** ok turns false once 3D has failed on this computer; it is then left alone until the page is reloaded. now: what Auto has picked. gone: it failed only because the chip was taken away too often, so whoever picks another setting may try again. */
export const support = { ok: true, why: '', now: '', gone: false };
let solid = null, flat = null;
/**
 * An iPad or iPhone takes the graphics chip away from a page that has been in the background, and any browser does when its driver has crashed. The game then builds 3D again by itself, and Classic 2D stands in until it is ready.
 * waits: ms before each try. most: this many times within so many ms, with the page in view all along, and it is too much for the chip. back: how long after coming back it still counts as having been away.
 */
export const MEND = { waits: [150, 1000, 3000, 8000, 20000], most: 3, within: 6e5, back: 5000 };
/** What Auto settled on for a phone or tablet before it stopped giving up so easily (see bear in pace.js) has no such number, and is not trusted. */
const KEPT = 2;
/** The models, on a tablet, so that this takes one second and not six. */
const made = new Map();
let mending = null, seen = -1e9, losses = []; globalThis.document?.addEventListener?.('visibilitychange', () => { seen = performance.now(); });
/** What Auto starts from, how far up it may go (see GLRenderer.steps), how many million pixels to begin with, and the lowest of the RUNGS in pace.js it may go down to. A phone has a small screen, a battery and a much slower graphics chip. pace.js finds the sharpness that suits it from there, but on a screen that small the lowest steps save next to nothing and turn everybody into a smudge. A tablet has four times the screen and a quicker chip, so it begins with more and has further to go down. */
export const START = (phone, tablet = false) => (phone ? { q: 'medium', cap: 1, room: tablet ? 2.6 : 2, last: tablet ? 5 : 3 } : { q: 'high', cap: 2 });
export const isTablet = (w = globalThis) => handheld(w) && Math.min(w.screen?.width || 0, w.screen?.height || 0) >= 700;
/** The size of picture that suited each window before, so the next visit starts there instead of finding it again. Only the last few are kept. */
const settle = (key, rung) => { const all = { ...settings.sizes }; delete all[key]; all[key] = rung; settings.sizes = Object.fromEntries(Object.entries(all).slice(-12)); for (const r of [solid, flat]) if (r) r.known = settings.sizes; saveSettings(); };

/** What the browser calls the graphics chip. */
const chip = () => { try { const gl = solid?.gl || document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' }), e = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); if (gl !== solid?.gl) gl.getExtension('WEBGL_lose_context')?.loseContext(); return name; } catch { return ''; } };
/** again is called if the graphics card gives up part-way through, or with 'slow' if it cannot keep up, so the game can carry on in 2D. With 'lost' when 3D has to be built again, and 'back' when it has been. */
export function createRenderer(canvas, again) {
  const want = settings.graphics in GRAPHICS ? settings.graphics : 'auto', auto = want === 'auto', phone = handheld(), usual = START(phone, isTablet()), A = auto ? firstGo(usual, phone && settings.auto?.v !== KEPT ? null : settings.auto, phone ? () => '' : chip) : usual, q = auto ? A.q : want; support.now = auto ? q : '';
  const fail = (e) => { if (!support.ok) return; support.ok = false; support.why = String(e?.message || e || 'The graphics card stopped responding'); console.warn('3D graphics unavailable, using classic:', support.why); again?.(); };
  const down = (to) => { settings.auto = { q: to, at: Date.now(), v: KEPT }; support.now = to; saveSettings(); if (to === 'classic') again?.('slow'); };
  const make = () => { const r = new GLRenderer(canvas, q, settings.sizes, A.room, A.last, isTablet() ? made : null); r.onSettled = settle; r.onDown = down; r.onLost = (e) => (e ? fail(e) : lost(r)); return r; };
  /** The chip is gone, and everything on it. */
  const lost = (r) => {
    if (r !== solid) return; r.view.remove(); r.assets.end(); solid = null; const now = performance.now();
    if (!document.hidden && now - seen > MEND.back) { losses = [...losses.filter((t) => now - t < MEND.within), now]; if (losses.length >= MEND.most) { losses = []; support.gone = true; return fail('The browser took the graphics chip away again and again'); } if (losses.length > 1 && auto && q !== 'low') { down('low'); } }
    const M = mending = { n: 0 }; again?.('lost'); mend(M);
  };
  const mend = (M) => {
    if (mending !== M) return; if (document.hidden) { document.addEventListener('visibilitychange', () => mend(M), { once: true }); return; } // it would only be taken away again
    if (M.n >= MEND.waits.length) { mending = null; support.gone = true; fail('The graphics chip did not come back'); return; }
    setTimeout(() => {
      if (mending !== M) return; if (document.hidden) { M.n--; mend(M); return; } let r = null, over = false; const next = () => { if (over) return; over = true; r?.view.remove(); r?.assets.end(); mend(M); };
      try { r = make(); } catch { document.getElementById('view')?.remove(); next(); return; } r.view.hidden = true; r.onLost = next;
      r.loading.then(() => { if (over) return; if (r.lost || mending !== M) { next(); return; } over = true; mending = null; solid = r; r.onLost = (e) => (e ? fail(e) : lost(r)); again?.('back'); }, next);
    }, MEND.waits[M.n++]);
  };
  if (q === 'classic') mending = null;
  if (q !== 'classic' && support.ok && !mending) {
    flat?.leave(); try {
      if (solid) { if (solid.quality !== q) solid.setQuality(q); } else { solid = make(); solid.loading.catch(fail); solid.soon(loadHeroes()[0]); }
      solid.auto = auto; solid.cap = A.cap; if (solid.full !== (settings.pixels === 'full')) { solid.full = settings.pixels === 'full'; solid.targets(); } solid.view.hidden = false; document.body.classList.add('solid'); return solid;
    } catch (e) { again = null; fail(e); document.getElementById('view')?.remove(); solid = null; }
  }
  if (solid) solid.view.hidden = true; document.body.classList.remove('solid'); if (flat) flat.back(); else flat = new FlatRenderer(canvas, settings.sizes, settle); return flat;
}
