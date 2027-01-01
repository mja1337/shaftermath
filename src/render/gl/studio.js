// Takes pictures of the real 3D models: item icons, skill icons, class portraits and the metal of the interface.
import { S_PROGRAM } from './shaders.js';
import { mat } from './core.js';
import { Rig, npc, pet } from './rig.js';
import { hero } from './body.js';
import { monster } from './beasts.js';
import { makeCanvas } from '../iso.js';

const norm = (v) => { const l = Math.hypot(...v); return v.map((a) => a / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], WHITE = [1, 1, 1];
// Where the camera stands, and how far the item is turned on the picture
const HELD = [0.22, -1, 0.34], WORN = [1, 0.5, 0.36], FLAT = [1, 0.32, 0.36];
const VIEW = { pistol: [HELD, 0.5], rifle: [HELD, 0.95], shotgun: [HELD, 0.95], blade: [HELD, 1.5], hammer: [[0.4, -1, 0.3], 1.25], focus: [HELD, 1.5], tool: [HELD, 1.5], pick: [HELD, 1.5], shield: [[1, 0.35, 0.22], 0], relay: [WORN, 0], helm: [WORN, 0], chest: [[1, 0.35, 0.2], 0], gloves: [WORN, 0], belt: [[1, 0.25, 0.5], 0], boots: [WORN, 0], implant: [FLAT, 0], module: [FLAT, 0], chip: [[1, 0.12, 0.12], 0] };

export class Studio {
  constructor(r) { this.r = r; this.x = r.x; this.prog = this.x.program(S_PROGRAM[0], S_PROGRAM[1], '#define STUDIO'); this.t = this.x.target(512, 512, ['rgba8'], { depth: 'd24' }); this.buf = r.gl.createBuffer(); this.tmp = makeCanvas(512, 512); this.tmp.getContext('2d', { willReadFrequently: true }); this.px = new Uint8Array(512 * 512 * 4); }
  /** Draws [name, placement, tint, glow, strength] on a clear background. Returns the part of the picture that is filled. */
  shoot(list, eye, roll, centre, half, o = {}) {
    const { x, r, prog } = this, { gl } = r, t = o.t || this.t, W = t.w, H = t.h, tmp = o.tmp || this.tmp, px = o.px || this.px, E = norm(eye), R0 = norm(cross([0, 0, 1], E)), U0 = cross(E, R0), c = Math.cos(roll), s = Math.sin(roll), R = R0.map((v, i) => v * c - U0[i] * s), U = R0.map((v, i) => v * s + U0[i] * c), hx = half, hy = (half * H) / W;
    const M = new Float32Array([R[0] / hx, U[0] / hy, -E[0] / 5, 0, R[1] / hx, U[1] / hy, -E[1] / 5, 0, R[2] / hx, U[2] / hy, -E[2] / 5, 0, -dot(centre, R) / hx, -dot(centre, U) / hy, dot(centre, E) / 5, 1]);
    x.bind(t); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.disable(gl.CULL_FACE); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    x.use(prog, { uStudio: M, uEye: E, uKey: o.key || [-0.55, 0.35, 0.9], uOld: o.old || 0, uAlb: r.surf.alb, uNrm: r.surf.nrm, uNoise: r.surf.noise, uFine: 1 });
    const d = new Float32Array(24 * list.length); list.forEach(([, m, tint, glow, gk = 1], i) => { d.set(m, i * 24); d.set([...(tint || WHITE), 0, 0, 0, 0, 0, ...(glow || WHITE), gk], i * 24 + 12); }); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STREAM_DRAW);
    list.forEach(([n], i) => { const m = r.assets.m[n]?.hi; if (!m) return; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); for (let k = 0; k < 9; k++) gl.vertexAttribPointer(5 + k, 4, gl.FLOAT, false, 96, i * 96 + (k % 6) * 16); gl.drawElementsInstanced(gl.TRIANGLES, m.count, m.type, 0, 1); });
    gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); const g = tmp.getContext('2d'), img = g.createImageData(W, H); let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let yy = 0; yy < H; yy++) { const q = (H - 1 - yy) * W * 4; img.data.set(px.subarray(q, q + W * 4), yy * W * 4); for (let xx = 0; xx < W; xx++) if (px[q + xx * 4 + 3]) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; } }
    g.putImageData(img, 0, 0); return [x0, y0, Math.max(1, x1 - x0 + 1), Math.max(1, y1 - y0 + 1)];
  }
  box(name) { const m = this.r.assets.m[name]; return m && { c: [0, 1, 2].map((i) => (m.lo3[i] + m.hi3[i]) / 2), half: Math.hypot(...[0, 1, 2].map((i) => (m.hi3[i] - m.lo3[i]) / 2)) * 1.02 }; }
  /** One model on its own, cropped to its outline. */
  cut(name, look = {}, eye = WORN, roll = 0) { const b = this.box(name); if (!b) return null; return this.crop(this.shoot([[name, mat(0, 0, 0, 0), look.tint, look.glow, look.gk ?? 0.8]], eye, roll, b.c, b.half, { key: look.key })); }
  /** A deployed machine, put together the way the game does it. */
  machine(kind, face = 0.45, eye = [1, 0, 0.42]) { const list = []; pet(new Rig((...a) => list.push(a)), { kind, x: 0, y: 0, face, t: 5, life: 1, maxLife: 1, shot: 0, walk: 0.6 }, 1.3, 0); return this.crop(this.shoot(list, eye, 0, [0, 0, 0.55], 1)); }
  crop(b) { const c = makeCanvas(b[2], b[3]); c.getContext('2d').drawImage(this.tmp, ...b, 0, 0, b[2], b[3]); return c; }

  /** An item, fitted into a w x h picture. */
  icon(name, look, type, w, h) {
    const [eye, roll] = VIEW[type] || VIEW.chest, c = this.cut(name, look, eye, roll); if (!c) return null;
    const out = makeCanvas(w, h), g = out.getContext('2d'), k = Math.min((w * 0.9) / c.width, (h * 0.92) / c.height), W = c.width * k, H = c.height * k; g.imageSmoothingQuality = 'high'; g.shadowColor = 'rgba(0,0,0,.85)'; g.shadowBlur = w * 0.05; g.shadowOffsetY = w * 0.02; g.drawImage(c, (w - W) / 2, (h - H) / 2, W, H); return out;
  }
  /** A flat piece of the interface, w x h units around (0, z), at the given number of picture pixels per unit. */
  plate(name, w, h, z, ppu, tint) {
    const { x } = this, W = Math.round(w * ppu * 2), H = Math.round(h * ppu * 2), t = x.target(W, H, ['rgba8'], { depth: 'd24' }), tmp = makeCanvas(W, H), out = makeCanvas(W / 2, H / 2);
    this.shoot(Array.isArray(name) ? name : [[name, mat(0, 0, 0, 0), tint, WHITE, 1]], [1, 0, 0], 0, [0, 0, z], w / 2, { t, tmp, px: new Uint8Array(W * H * 4), key: [0.62, -0.42, 0.78], old: 1 }); x.free(t); const g = out.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(tmp, 0, 0, W / 2, H / 2); return out;
  }
  /** A posed character, drawn into the given canvas. */
  portrait(canvas, G, face = 0.35) {
    const list = [], R = new Rig((...a) => list.push(a), this.r.have); hero(R, { ...G, p: { ...G.p, x: 0, y: 0, face } }, {}); this.print(canvas, this.shoot(list, [1, 0, 0.2], 0, [0, 0, 0.78], 0.95));
  }
  /** Somebody in town, standing where you can see all of them: up close the faces are too rough. */
  sitter(canvas, o, face = 0.35) { const list = []; npc(new Rig((...a) => list.push(a)), { ...o, x: 0, y: 0, face }, 1); this.print(canvas, this.shoot(list, [1, 0, 0.24], 0, [0, 0, 0.82], 0.9)); }
  /** One of the swarm, posing for its picture. */
  mugshot(canvas, m, face = 0.5) {
    const k = m.def.size * 1.18, q = { ...m, x: 0, y: 0, face }; let list = []; const R = new Rig((...a) => list.push(a)); for (const t of [5, 5.04, 5.08]) { list = []; monster(R, q, t, 0, null); }
    this.print(canvas, this.shoot(list, [1, 0, 0.26], 0, [0, 0, 0.5 * k], 0.95 * k), 0.9);
  }
  /** Puts the last picture on a canvas, standing on a soft shadow. Safari copies from a canvas later than it is told to, unless the processor paints it, and by then the next picture was on it: every class had the face of the one after. So tmp says that it is read often. */
  print(canvas, b) {
    const g = canvas.getContext('2d'), { width: w, height: h } = canvas; g.clearRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; const s = g.createRadialGradient(w / 2, h * 0.93, 0, w / 2, h * 0.93, w * 0.3); s.addColorStop(0, 'rgba(0,0,0,.6)'); s.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.translate(0, h * 0.93); g.scale(1, 0.25); g.translate(0, -h * 0.93); g.fillStyle = s; g.fillRect(0, 0, w, h * 2); g.restore(); const k = Math.min((h * 0.94) / b[3], (w * 0.98) / b[2]); g.drawImage(this.tmp, ...b, (w - b[2] * k) / 2, h * 0.97 - b[3] * k, b[2] * k, b[3] * k);
  }
}
