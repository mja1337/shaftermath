// Water on the floor of the waterworks. Three rules: wading is slow, wading can be heard, and volts run through it.
// L.water says how deep the tide has to be before a tile is wet: 0 never, 1 always, 2 and 3 once a pit has begun to flood. L.tide is where it stands.
import { burst, ring } from './fx.js';
import { sfx } from '../core/audio.js';
import { clamp } from '../core/util.js';

/** slow: the pace of anyone wading who was not made for it. stride: tiles between splashes. heard: how far off one is noticed. */
export const WADE = { slow: 0.74, stride: 1.05, heard: 4.5 };
/** A volt hit on something standing in water also does a share of its damage to others in the water around it, and hits you harder there. */
export const CONDUCT = { reach: 2.6, share: 0.4, most: 6, you: 1.25 };

export const wetAt = (L, x, y) => { const w = L.water[(y | 0) * L.w + (x | 0)]; return w > 0 && w <= 1 + L.tide; };
/** How fast a monster goes where it stands, as a share of its own pace. Some are quicker in water than out of it. */
export const stroke = (L, m) => { const s = m.def.swims; return wetAt(L, m.x, m.y) ? (s ? s[0] : WADE.slow) : s ? s[1] : 1; };

/** Each step through water makes a splash that can be heard, unless your boots know better. moved: how far you just went. */
export function splash(G, moved) {
  const { p } = G; if (!wetAt(G.level, p.x, p.y)) { p.stride = WADE.stride * 0.6; return; }
  if ((p.stride = (p.stride || 0) + moved) < WADE.stride) return; p.stride = 0;
  ring(G, p.x, p.y, 0.7, '#8fe6e0', 0.45); burst(G, p.x, p.y, '#a8f0ea', 3, { up: 60, speed: 1, z: 2 }); if (G.S.wade) return; sfx('slosh', undefined, 1, p); G.noise(WADE.heard, p);
}

/** Lets water into a pit, or out of it. Everyone on the floor sees it rise. */
export function setTide(G, n) { const L = G.level; if (L.tide === n) return; L.tide = n; L.mapDirty = true; G.wire?.('tide', n); sfx('sluice'); }
/** What you see follows the real level more slowly. */
export const swell = (L, dt) => { L.swell += clamp(L.tide - L.swell, -dt * 0.9, dt * 0.9); };
