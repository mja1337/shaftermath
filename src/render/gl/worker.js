// Sculpts models and levels away from the page, so nothing stutters.
import { carve } from './sculpt.js';
import { MODELS, UI_MODELS } from './models.js';
import { buildLevel } from './level.js';

let best = null; // tiers 5 to 7, which are fetched the first time one of them is asked for
self.onmessage = async ({ data: q }) => {
  try {
    if (q.level) { const r = await buildLevel(q.level, (p) => self.postMessage({ id: q.id, p })); self.postMessage({ id: q.id, r }, [r.floor, r.wall, r.top].flatMap((m) => (m ? [m.data.buffer, m.index.buffer] : []))); return; }
    const [cell, fn, lo] = MODELS[q.model] || UI_MODELS[q.model] || (best ||= (await import('./apex.js')).apex)[q.model], r = carve(fn, cell * (q.k === 'lo' ? lo || 2.1 : q.k || 1)), i = r.index;
    self.postMessage({ id: q.id, r }, [r.data.buffer, i.buffer]);
  } catch (e) { self.postMessage({ id: q.id, error: String(e?.stack || e) }); }
};
