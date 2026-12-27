// Loads every model through a few background workers and keeps them on the graphics card.
import { MODELS, UI_MODELS } from './models.js';

class Pool {
  constructor() {
    this.n = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 2)); this.idle = []; this.queue = []; this.jobs = new Map(); this.id = 0; this.all = [];
    for (let i = 0; i < this.n; i++) {
      const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      w.onmessage = ({ data }) => { const j = this.jobs.get(data.id); this.jobs.delete(data.id); this.idle.push(w); this.next(); if (data.error) j.no(new Error(data.error)); else j.ok(data.r); };
      w.onerror = (e) => { for (const j of this.jobs.values()) j.no(new Error(e.message || 'Worker failed to start')); this.jobs.clear(); for (const j of this.queue) j.no(new Error('Worker failed to start')); this.queue = []; };
      this.idle.push(w); this.all.push(w);
    }
  }
  run(msg, first) { return new Promise((ok, no) => { const j = { msg: { ...msg, id: ++this.id }, ok, no }; if (first) this.queue.unshift(j); else this.queue.push(j); this.next(); }); }
  next() { while (this.idle.length && this.queue.length) { const j = this.queue.shift(), w = this.idle.pop(); this.jobs.set(j.msg.id, j); w.postMessage(j.msg); } }
}

export class Assets {
  constructor(x) { this.x = x; this.pool = new Pool(); this.m = {}; this.done = 0; this.total = Object.keys(MODELS).length; }
  /** Resolves when every model is ready to draw. */
  load(onStep) {
    const names = Object.keys(MODELS).sort((a, b) => MODELS[a][0] - MODELS[b][0]);
    const world = Promise.all(names.map(async (n) => { const [hi, lo] = await Promise.all([this.pool.run({ model: n }), this.pool.run({ model: n, k: MODELS[n][2] || 2.1 })]); this.m[n] = { hi: this.upload(hi), lo: this.upload(lo.tris ? lo : hi), lo3: hi.lo, hi3: hi.hi }; this.done++; onStep?.(this.done / this.total); }));
    this.ui = Promise.all(Object.keys(UI_MODELS).map(async (n) => { const r = await this.pool.run({ model: n }), hi = this.upload(r); this.m[n] = { hi, lo: hi, lo3: r.lo, hi3: r.hi }; })); this.ui.catch(() => {});
    return world;
  }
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
  level(data) { return this.pool.run({ level: data }, true); }
}
/** Level geometry on the card, in chunks that can be skipped when off screen. */
export function uploadLevel(x, r) {
  const { gl } = x, up = (m) => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const vb = x.buffer(m.data); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 24, 12); for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.UNSIGNED_BYTE, true, 24, 16 + i * 4); } const ib = x.buffer(m.index, gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); return { vao, vb, ib, chunks: m.chunks }; };
  return { floor: up(r.floor), wall: up(r.wall), top: r.top && up(r.top), extras: r.extras, lights: r.lights, free() { for (const m of [this.floor, this.wall, this.top]) if (m) { gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); } } };
}
