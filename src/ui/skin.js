// Dresses the interface in metal photographed from the 3D models. Until that is ready, or in Classic 2D, the plain style sheet look is used.
import { lin, pause } from '../render/gl/core.js';
import { glyph } from '../render/icons.js';
import { SKILLS } from '../data/classes.js';

let done = false; const SAME = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], MIRROR = [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0];
const PIECES = { // name: [model, width, height, middle, picture pixels per unit, tint]
  hud: [[['hudDeck', SAME], ['hudOrb', SAME], ['hudOrb', MIRROR]], 8.2, 1.62, 0.81, 200], frame: ['uiFrame', 1.3, 1.3, 0, 200], well: ['uiWell', 0.82, 0.82, 0, 200], bar: ['uiBar', 2.8, 0.34, 0, 200], sheet: ['uiSheet', 4.6, 6.4, 0, 100],
  key: ['uiKey', 1.02, 0.52, 0, 200, '#4f565d'], 'key-gold': ['uiKey', 1.02, 0.52, 0, 200, '#f0a63c'], 'key-red': ['uiKey', 1.02, 0.52, 0, 200, '#b8402f'],
};
/** Evens out the middle of a button from side to side, so that wide buttons show no stretched marks. */
function even(c) { const g = c.getContext('2d'), { width: w, height: h } = c, a = Math.round(w * 0.13), t = document.createElement('canvas'); t.width = 1; t.height = h; const q = t.getContext('2d'), n = 24; for (let i = 0; i < n; i++) { q.globalAlpha = 1 / (i + 1); q.drawImage(c, a + ((w - 2 * a) * i) / n, 0, 1, h, 0, 0, 1, h); } g.imageSmoothingEnabled = false; g.drawImage(t, 0, 0, 1, h, a, 0, w - 2 * a, h); return c; }
export async function dress(studio) {
  if (done) return; await studio.r.assets.ui; if (done) return; done = true; const root = document.documentElement.style, put = (k, c) => new Promise((ok) => { c.toBlob((b) => { root.setProperty(`--p-${k}`, `url(${URL.createObjectURL(b)})`); ok(); }); });
  const all = []; for (const [k, [m, w, h, z, ppu, tint]] of Object.entries(PIECES)) { const c = studio.plate(m, w, h, z, ppu, tint && lin(tint)); all.push(put(k, m === 'uiKey' ? even(c) : c)); await pause(); }
  for (const [k, c] of [['stim', '#ff3b2e'], ['cell', '#3b9dff']]) all.push(put(k, studio.icon('stim', { tint: lin(c), glow: lin(c), gk: 1.1 }, 'shield', 104, 104))); await Promise.all(all);
  document.body.classList.add('skinned');
}
/** Paints the skill icons one at a time, so that opening a panel never waits for them. gap: how long to rest after each, in milliseconds. */
export async function paintIcons(gap) {
  const jobs = [...Object.values(SKILLS).filter((k) => k.icon !== 'attack').map((k) => [k.icon, k.el]), ...['pistol', 'rifle', 'shotgun', 'blade', 'hammer', 'focus', 'tool', 'pick'].map((w) => ['attack', SKILLS.attack.el, w])];
  for (const j of jobs) { try { glyph(...j); } catch (e) { console.warn('Skill icon failed:', j[0], e); } await pause(gap()); }
}
