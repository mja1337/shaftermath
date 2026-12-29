export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
export const angleDiff = (a, b) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

export class RNG {
  constructor(seed) { this.s = seed >>> 0; }
  next() {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return a + Math.floor(this.next() * (b - a + 1)); }
  chance(p) { return this.next() < p; }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  weighted(arr, w = (o) => o.w ?? 1) {
    let total = 0;
    for (const o of arr) total += w(o);
    let r = this.next() * total;
    for (const o of arr) { r -= w(o); if (r < 0) return o; }
    return arr[arr.length - 1];
  }
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

/** Shared gameplay dice. Map generation uses its own seeded RNG so floors can be rebuilt. */
export const rng = new RNG((Math.random() * 2 ** 32) >>> 0);

/** Runs something with the shared dice set to a seed, so it comes out the same everywhere. The dice then go back to how they were. */
export function seeded(seed, fn) { const was = rng.s; rng.s = seed >>> 0; try { return fn(); } finally { rng.s = was; } }

export const newSeed = () => (Math.random() * 2 ** 32) >>> 0;
let uidN = 0;
export const uid = () => Date.now().toString(36) + (uidN++).toString(36) + Math.floor(Math.random() * 1296).toString(36);

const dials = new WeakMap();
/** Moves one of the sound's dials towards v, but only if that makes a difference. A dial that is touched every frame never comes to rest, and then the browser works it out again for every single sample. */
export function glide(dial, v, t, k, near = 0.02 * Math.abs(v)) { const was = dials.get(dial); if (v === was || (v && was && Math.abs(v - was) < near)) return; dials.set(dial, v); dial.setTargetAtTime(v, t, k); }
