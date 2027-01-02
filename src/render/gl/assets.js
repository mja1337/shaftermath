// Loads every model through a few background workers and keeps them on the graphics card.
import { MODELS, UI_MODELS, YOURS } from './models.js';

class Pool {
  constructor(most) {
    this.n = Math.max(most <= 2 ? most : 1, Math.min(most, (navigator.hardwareConcurrency || 4) - 2)); this.idle = []; this.queue = []; this.jobs = new Map(); this.id = 0; this.all = [];
    for (let i = 0; i < this.n; i++) {
      const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      w.onmessage = ({ data }) => { const j = this.jobs.get(data.id); if (!j) return; if (data.p !== undefined && data.r === undefined && !data.error) { j.step?.(data.p); return; } this.jobs.delete(data.id); this.idle.push(w); this.next(); if (data.error) j.no(new Error(data.error)); else j.ok(data.r); };
      w.onerror = (e) => { for (const j of this.jobs.values()) j.no(new Error(e.message || 'Worker failed to start')); this.jobs.clear(); for (const j of this.queue) j.no(new Error('Worker failed to start')); this.queue = []; };
      this.idle.push(w); this.all.push(w);
    }
  }
  run(msg, first, step) { return new Promise((ok, no) => { const j = { msg: { ...msg, id: ++this.id }, ok, no, step }; if (first) this.queue.unshift(j); else this.queue.push(j); this.next(); }); }
  /** Once every model is made, two workers stay on a phone, so a late gear sculpt cannot hold up the next floor. */
  rest() { while (this.idle.length > 2) { const w = this.idle.pop(); w.terminate(); this.all.splice(this.all.indexOf(w), 1); } }
  next() { while (this.idle.length && this.queue.length) { const j = this.queue.shift(), w = this.idle.pop(); this.jobs.set(j.msg.id, j); w.postMessage(j.msg); } }
}

/** What the skill pictures are made from, so these are always sculpted in full. */
const POSED = ['boots', 'chest2', 'gloves', 'grenade', 'marineHelm', 'meteor', 'module', 'psionHood', 'shield3', 'stim', 'blade3', 'hammer3', 'rifle3', 'tool3'];
/** Models with rails, wires or mesh that go missing when they are made simpler: each loses about a hundredth of its surface or more. */
const THIN = ['adder', 'assembly', 'bench', 'birdcage', 'blackbox', 'boiler', 'cageSide', 'clawFarm', 'clinkLegL', 'drillCar', 'drownFarm', 'flap', 'generator', 'gulpSeg', 'heater', 'lostbox', 'manger', 'maptable', 'nipL', 'offSign', 'partition', 'pipe', 'plant', 'queueBelt', 'regCore', 'relay', 'relief', 'scales', 'scytheL', 'shovel', 'skip', 'spikes', 'stalkJaw', 'stall0', 'stall1', 'stall2', 'stepShin', 'treHead', 'trolley', 'up', 'valve', 'vent', 'wagon'];
/** What a phone gets in full. Everything else is simple there: a third of the triangles, and on a screen that small nobody can tell. */
export const KEPT = new Set([...THIN, ...YOURS]);
/** How much coarser the models are on a phone. */
const LEAN = 1.35;
export class Assets {
  /** lean: for a phone, whose browser closes the page without a word if it holds too much. Fewer models are made at once, and each is a little coarser, which its small screen does not show. made: where to keep the models as they come from the workers, about 32 MB, for something that has the room and may have to build all this again. */
  constructor(x, lean = false, made = null) { this.made = made; this.x = x; this.lean = lean; this.pool = new Pool(lean ? 2 : 6); this.m = {}; this.rough = new Set(); this.specks = new Set(); this.late = new Set(); this.bare = false; this.whole = false; this.done = 0; this.total = Object.keys(MODELS).length; }
  /** Resolves when every model is ready to draw. rough: only the simple ones, for a quality that draws no others. That is a fifth of the work, which on an old laptop is the difference between seconds and a minute. kept: the names of those that are made in full all the same. */
  load(onStep, only = false, kept = null) {
    const names = Object.keys(MODELS).sort((a, b) => MODELS[a][0] - MODELS[b][0]);
    const world = Promise.all(names.map(async (n) => { const rough = only && !kept?.has(n); let [hi, lo] = await Promise.all([rough ? null : this.full(n), this.sculpt({ model: n, k: MODELS[n][2] || 2.1 })]); if (rough && !lo.tris) hi = await this.full(n); const best = hi || lo; this.m[n] = { hi: hi && this.upload(hi), lo: this.upload(lo.tris ? lo : hi), lo3: best.lo, hi3: best.hi }; if (!hi) { this.m[n].hi = this.m[n].lo; this.rough.add(n); } this.done++; onStep?.(this.done / this.total); }));
    const posed = only ? world.then(() => this.finish(POSED)) : null; this.ui = Promise.all([posed, ...Object.keys(UI_MODELS).map(async (n) => { const r = await this.sculpt({ model: n }), hi = this.upload(r); this.m[n] = { hi, lo: hi, lo3: r.lo, hi3: r.hi }; })]); this.ui.catch(() => {});
    world.then(() => this.whole && this.finish(), () => {}); if (this.lean) Promise.all([world, this.ui]).then(() => this.pool.rest(), () => {}); return world;
  }
  full(n) { return this.sculpt({ model: n, k: this.lean ? LEAN : 1 }); }
  async sculpt(msg, first) { const key = `${msg.model} ${msg.k}`, had = this.made?.get(key); if (had) return had; const r = await this.pool.run(msg, first); this.made?.set(key, r); return r; }
  /** Whether these models of the best gear are ready to draw. Whatever is missing is made now, before anything else that waits. They are never made when the game starts, so nobody waits for them: only once somebody near you wears, holds or drops one. */
  have(names) { let all = true; for (const n of names) if (!this.m[n]) { all = false; if (!this.late.has(n)) { this.late.add(n); this.fetch(n); } } return all; }
  /** bare: this quality draws only simple models. */
  async fetch(n) {
    try { const rough = this.bare, [hi, lo] = await Promise.all([rough ? null : this.sculpt({ model: n, k: this.lean ? LEAN : 1 }, true), this.sculpt({ model: n, k: 'lo' }, true)]), best = hi || lo; if (!this.pool.all.length) return; const low = this.upload(lo); this.m[n] = { hi: hi ? this.upload(hi) : low, lo: low, lo3: best.lo, hi3: best.hi }; if (rough) { this.rough.add(n); if (!this.bare) this.finish([]); } } catch (e) { if (!this.pool.all.length) return; console.warn(`${n} is not ready:`, e.message); setTimeout(() => this.late.delete(n), 9000); } // the file did not arrive: the old one stays up, and it is asked for again later
  }
  /** The card is gone, and nobody is waiting for these any more. */
  end() { for (const w of this.pool.all) w.terminate(); this.pool.all = []; this.pool.idle = []; this.pool.queue = []; }
  /** Sculpts what was left simple, for a higher quality. Until each is there, the simple one is drawn. */
  finish(names) { if (!names) { this.whole = true; names = [...this.rough]; } else names = [...names, ...this.late]; return Promise.all(names.filter((n) => this.rough.delete(n)).map(async (n) => { this.m[n].hi = this.upload(await this.full(n)); })); }
  /** Simpler still, for bits that are only a few dots wide on the screen and lie about by the hundred. The name of each ends in ~. Until it is there, the usual simple one is drawn. */
  tiny(names) { for (const n of names) if (!this.specks.has(n)) { this.specks.add(n); this.pool.run({ model: n, k: 5 }).then((r) => { const m = this.upload(r); this.m[`${n}~`] = { hi: m, lo: m, lo3: r.lo, hi3: r.hi }; }, () => {}); } }
  /** Mesh plus the slots that per-copy data will be plugged into. */
  upload(r) {
    const { gl } = this.x, vb = this.x.buffer(r.data), vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.SHORT, true, 28, 12);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.UNSIGNED_BYTE, true, 28, 16 + i * 4); }
    for (let i = 5; i < 14; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    const ib = this.x.buffer(r.index, gl.ELEMENT_ARRAY_BUFFER);
    // A second, slimmer set-up for shadows: position and placement only
    const shadow = gl.createVertexArray(); gl.bindVertexArray(shadow); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); for (let i = 5; i < 8; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bindVertexArray(null);
    return { vao, shadow, vb, ib, count: r.index.length, type: r.index instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT };
  }
  level(data, step) { return this.pool.run({ level: data }, true, step); }
}
/** Level geometry on the card, in chunks that can be skipped when off screen. */
export function uploadLevel(x, r) {
  const { gl } = x, up = (m) => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const vb = x.buffer(m.data); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 24, 12); for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.UNSIGNED_BYTE, true, 24, 16 + i * 4); } const ib = x.buffer(m.index, gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); return { vao, vb, ib, chunks: m.chunks }; };
  return { floor: up(r.floor), wall: up(r.wall), top: r.top && up(r.top), extras: r.extras, lights: r.lights, free() { for (const m of [this.floor, this.wall, this.top]) if (m) { gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); } } };
}
