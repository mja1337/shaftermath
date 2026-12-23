// Sculpts models and levels away from the page, so nothing stutters.
import { carve } from './sculpt.js';
import { MODELS, UI_MODELS } from './models.js';
import { buildLevel } from './level.js';

self.onmessage = ({ data: q }) => {
  try {
    if (q.level) { const r = buildLevel(q.level); self.postMessage({ id: q.id, r }, [r.floor.data.buffer, r.floor.index.buffer, r.wall.data.buffer, r.wall.index.buffer]); return; }
    const [cell, fn] = MODELS[q.model] || UI_MODELS[q.model], r = carve(fn, cell * (q.k || 1)), i = r.index;
    self.postMessage({ id: q.id, r }, [r.data.buffer, i.buffer]);
  } catch (e) { self.postMessage({ id: q.id, error: String(e?.stack || e) }); }
};
