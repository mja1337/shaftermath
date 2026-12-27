// Ultra only: the last coat. Every place has colours of its own, laid over the finished picture. How dark a place is does not change, only what colour the dark has.
import { FINAL_FS } from './shaders.js';
import { TRI } from './bake.js';
import { nth } from '../../data/depth.js';

/**
 * shade: what the dark parts lean towards, light: what the bright parts do. rich: how much more colour pale things get, while neon, which has plenty, keeps what it has.
 * punch: how much further apart bright and dark are. rim: how dark the corners get. bloom: how far bright things glow.
 */
export const COATS = {
  town: { shade: [0.82, 0.97, 1.26], light: [1.07, 1, 0.89], rich: 0.35, punch: 0.05, rim: 0.5, bloom: 0.12 }, // a wet night, and lamps
  slum: { shade: [0.8, 1.05, 1.12], light: [1.09, 1, 0.84], rich: 0.32, punch: 0.05, rim: 0.52, bloom: 0.12 }, // green pipes in the dark, sodium light
  1: { shade: [0.72, 1.02, 1.2], light: [1.03, 1.02, 0.9], rich: 0.35, punch: 0.05, rim: 0.52, bloom: 0.13 }, // under water, or nearly
  2: { shade: [0.88, 0.96, 1.24], light: [0.97, 1.03, 0.94], rich: 0.22, punch: 0.06, rim: 0.46, bloom: 0.1 }, // tube light on paper, and clean
  3: { shade: [0.78, 0.97, 1.3], light: [1.07, 1, 0.88], rich: 0.26, punch: 0.06, rim: 0.54, bloom: 0.11 }, // cold rock, and a lamp you carry
  4: { shade: [1.12, 0.92, 1.02], light: [1.09, 1, 0.82], rich: 0.32, punch: 0.05, rim: 0.52, bloom: 0.13 }, // a furnace next door
  over: { shade: [0.98, 0.9, 1.32], light: [1.05, 0.99, 0.94], rich: 0.3, punch: 0.06, rim: 0.56, bloom: 0.13 }, // an hour that should not be on the clock
};
export const coatOf = (L) => COATS[L.town || L.arena ? 'town' : nth(L.floor) ? 'over' : L.slum ? 'slum' : L.zone] || COATS[3];

export class Coat {
  constructor(x) { this.x = x; this.final = x.program(TRI, FINAL_FS, '#define COAT'); this.list = [this.final]; }
  get ready() { const { gl, par } = this.x; return (this.built ||= this.list.every((p) => p.u || !par || gl.getProgramParameter(p.p, par.COMPLETION_STATUS_KHR))); }
  /** What the last pass needs to know about this place. */
  of(L) { const c = coatOf(L); return { uShade: c.shade, uBright: c.light, uMix: [c.rich, c.punch, c.rim, c.bloom] }; }
  free() { for (const p of this.list) this.x.gl.deleteProgram(p.p); }
}
