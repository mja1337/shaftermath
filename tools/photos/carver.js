// Sculpts one item in the background.
import { carve } from '../../src/render/gl/sculpt.js';
import { GEAR } from './gear.js';
self.onmessage = ({ data: { id, type, tier, v, fine } }) => {
  try { const q = GEAR[type], r = carve((C) => q.make(C, tier, v), q.cell / fine); self.postMessage({ id, r }, [r.data.buffer, r.index.buffer]); } catch (e) { self.postMessage({ id, error: String(e?.stack || e) }); }
};
