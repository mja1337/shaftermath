// Sculpts one item in the background.
import { carve } from '../../src/render/gl/sculpt.js';
import { GEAR } from './gear.js';
import { FROST } from './frost.js';
import { ICE } from './parts.js';
/** What is left of a model when its ice has melted. */
const melted = (make, cell) => carve((C) => { const add = C.add.bind(C); C.add = (f, c, R, mat, o) => (mat?.tex === ICE ? C : add(f, c, R, mat, o)); make(C); }, cell);
self.onmessage = ({ data: { id, type, tier, v, fine } }) => {
  try { const q = GEAR[type], make = (C) => q.make(C, tier, v), r = carve(make, q.cell / fine); if (tier === 5 && FROST[type]) r.inner = melted(make, q.cell); self.postMessage({ id, r }, [r, r.inner].filter(Boolean).flatMap((m) => [m.data.buffer, m.index.buffer])); } catch (e) { self.postMessage({ id, error: String(e?.stack || e) }); }
};
