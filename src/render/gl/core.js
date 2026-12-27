// Thin WebGL2 layer: programs, textures, render targets.
/** Lets the page draw and answer the mouse before carrying on. A hidden page has its timers slowed to one a second, so there it only waits its turn. */
export const pause = (ms = 0) => new Promise((ok) => { if (ms || !document.hidden) { setTimeout(ok, ms); return; } const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); });
export class GLX {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 is not available');
    this.thin = gl.getExtension('EXT_color_buffer_float') ? 'r11' : 'rgba16f'; if (this.thin !== 'r11' && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('No HDR render targets'); // half the memory traffic, where the card can draw into it
    gl.getExtension('OES_texture_float_linear'); this.par = gl.getExtension('KHR_parallel_shader_compile');
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.maxAniso = this.aniso ? gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1;
    this.empty = gl.createVertexArray();
  }

  program(vs, fs, defs = '') {
    const { gl } = this, head = `#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DArray;precision highp sampler3D;precision highp sampler2DShadow;\n${defs}\n`;
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, head + src); gl.compileShader(s); return s; };
    const p = gl.createProgram(), v = make(gl.VERTEX_SHADER, vs), f = make(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
    return { p, u: null, units: new Map(), check: () => {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        const log = [gl.getShaderInfoLog(v), gl.getShaderInfoLog(f), gl.getProgramInfoLog(p)].filter(Boolean).join('\n'), src = (head + (gl.getShaderParameter(v, gl.COMPILE_STATUS) ? fs : vs)).split('\n'), at = /0:(\d+)/.exec(log);
        throw new Error(`Shader: ${log}\n${at ? src.slice(Math.max(0, at[1] - 3), +at[1] + 1).join('\n') : ''}`);
      }
      gl.deleteShader(v); gl.deleteShader(f); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace(/\[0\]$/, '')] = { at: gl.getUniformLocation(p, a.name), type: a.type, n: a.size }; }
      return u;
    } };
  }

  /** Waits until the graphics card has built these programs. Using one any sooner freezes the page until it is done, which can take seconds on a first visit. */
  async settle(list, tell) {
    const { gl, par } = this, left = new Set(list);
    while (left.size) {
      if (gl.isContextLost()) throw new Error('The graphics card stopped responding');
      for (const p of left) if (p.u || !par || gl.getProgramParameter(p.p, par.COMPLETION_STATUS_KHR)) { p.u ||= p.check(); left.delete(p); tell?.(1 - left.size / list.length); await pause(); }
      if (left.size) await pause(16);
    }
  }

  /** Bind a program and set uniforms by name. Textures are given as { tex, target }. */
  use(prog, values = {}) { prog.u ||= prog.check(); if (this.cur !== prog) { this.gl.useProgram(prog.p); this.cur = prog; } this.set(values); return prog; }
  set(values) {
    const { gl, cur } = this;
    for (const k in values) {
      const u = cur.u[k]; if (!u) continue; const v = values[k];
      switch (u.type) {
        case gl.FLOAT: if (v.length) gl.uniform1fv(u.at, v); else gl.uniform1f(u.at, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.at, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.at, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.at, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.at, false, v); break;
        case gl.INT: case gl.BOOL: gl.uniform1i(u.at, v); break;
        default: { // samplers keep one unit each per program
          let unit = cur.units.get(k); if (unit === undefined) { unit = cur.units.size; cur.units.set(k, unit); gl.uniform1i(u.at, unit); }
          gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(v.target, v.tex);
        }
      }
    }
  }

  texture(w, h, fmt, o = {}) {
    const { gl } = this, F = this.formats[fmt], target = o.layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, tex = gl.createTexture();
    gl.bindTexture(target, tex);
    const levels = o.mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
    if (o.layers) gl.texStorage3D(target, levels, gl[F[0]], w, h, o.layers); else gl.texStorage2D(target, levels, gl[F[0]], w, h);
    const filter = o.nearest || fmt === 'r32f' ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, o.mips ? gl.LINEAR_MIPMAP_LINEAR : filter);
    const wrap = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap);
    if (o.compare) { gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(target, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
    if (o.mips && this.aniso) gl.texParameterf(target, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, this.maxAniso));
    return { tex, target, w, h, fmt };
  }
  formats = { rgba8: ['RGBA8'], rgba16f: ['RGBA16F'], r11: ['R11F_G11F_B10F'], r8: ['R8'], rg8: ['RG8'], rg16f: ['RG16F'], r16f: ['R16F'], r32f: ['R32F'], d24: ['DEPTH_COMPONENT24'], d16: ['DEPTH_COMPONENT16'] };

  /** A framebuffer over existing or new textures. */
  target(w, h, fmts, o = {}) {
    const { gl } = this, fbo = gl.createFramebuffer(), tex = fmts.map((f) => (typeof f === 'string' ? this.texture(w, h, f, o) : f));
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    tex.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.tex, 0));
    let depth = null;
    if (o.depth) { depth = typeof o.depth === 'object' ? o.depth : this.texture(w, h, o.depth, { nearest: !o.compare, compare: o.compare }); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.tex, 0); }
    if (tex.length) gl.drawBuffers(tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
    const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`Framebuffer ${fmts} incomplete: ${st}`);
    return { fbo, tex, depth, w, h, own: tex.filter((_, i) => typeof fmts[i] === 'string'), ownDepth: typeof o.depth === 'string' };
  }
  free(t) { if (!t) return; const { gl } = this; gl.deleteFramebuffer(t.fbo); t.own.forEach((x) => gl.deleteTexture(x.tex)); if (t.ownDepth) gl.deleteTexture(t.depth.tex); }
  bind(t, w, h) { const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null); gl.viewport(0, 0, t ? t.w : w, t ? t.h : h); }
  /** Copies one target over another of the same size, k times as big from the middle out (or as small), for everything that was built up over many frames. */
  scale(from, to, k) {
    const { gl } = this, { w, h } = from, n = from.tex.length, mid = (s) => { const a = Math.round((w * (1 - s)) / 2), b = Math.round((h * (1 - s)) / 2); return [a, b, w - a, h - b]; }, all = [0, 0, w, h], src = k > 1 ? mid(1 / k) : all, dst = k > 1 ? all : mid(k);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo); gl.viewport(0, 0, w, h); for (let i = 0; i < n; i++) gl.clearBufferfv(gl.COLOR, i, [0, 0, 0, 0]);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.fbo); for (let i = 0; i < n; i++) { gl.readBuffer(gl.COLOR_ATTACHMENT0 + i); gl.drawBuffers(to.tex.map((_, j) => (j === i ? gl.COLOR_ATTACHMENT0 + j : gl.NONE))); gl.blitFramebuffer(...src, ...dst, gl.COLOR_BUFFER_BIT, gl.LINEAR); }
    gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.drawBuffers(to.tex.map((_, j) => gl.COLOR_ATTACHMENT0 + j));
  }
  /** One triangle over the whole target. */
  full() { const { gl } = this; gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  buffer(data, target = this.gl.ARRAY_BUFFER, usage = this.gl.STATIC_DRAW) { const b = this.gl.createBuffer(); this.gl.bindBuffer(target, b); this.gl.bufferData(target, data, usage); return b; }
}

// ---------- 3x4 matrices, row by row, for placing model parts ----------
export const mat = (a = 0, x = 0, y = 0, z = 0, s = 1) => { const c = Math.cos(a) * s, n = Math.sin(a) * s; return [c, -n, 0, x, n, c, 0, y, 0, 0, s, z]; };
export const mul = (A, B) => {
  const o = new Array(12);
  for (let r = 0; r < 12; r += 4) { const a = A[r], b = A[r + 1], c = A[r + 2]; o[r] = a * B[0] + b * B[4] + c * B[8]; o[r + 1] = a * B[1] + b * B[5] + c * B[9]; o[r + 2] = a * B[2] + b * B[6] + c * B[10]; o[r + 3] = a * B[3] + b * B[7] + c * B[11] + A[r + 3]; }
  return o;
};
export const apply = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2] + M[3], M[4] * v[0] + M[5] * v[1] + M[6] * v[2] + M[7], M[8] * v[0] + M[9] * v[1] + M[10] * v[2] + M[11]];
/** Rotation by pitch (about y), roll (about x), yaw (about z), then a move. */
export const place = (x, y, z, pitch = 0, yaw = 0, roll = 0, s = 1) => {
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll);
  return [cy * cp * s, (cy * sp * sr - sy * cr) * s, (cy * sp * cr + sy * sr) * s, x, sy * cp * s, (sy * sp * sr + cy * cr) * s, (sy * sp * cr - cy * sr) * s, y, -sp * s, cp * sr * s, cp * cr * s, z];
};
/** Matrix for a limb modelled hanging down -z with length len, stretched from a to b. `pole` picks where its front faces. */
export function bone(a, b, len, pole = [1, 0, 0], w = 1) {
  let zx = a[0] - b[0], zy = a[1] - b[1], zz = a[2] - b[2]; const l = Math.hypot(zx, zy, zz) || 1e-4; zx /= l; zy /= l; zz /= l;
  let d = pole[0] * zx + pole[1] * zy + pole[2] * zz, xx = pole[0] - d * zx, xy = pole[1] - d * zy, xz = pole[2] - d * zz, n = Math.hypot(xx, xy, xz);
  if (n < 1e-3) { d = zx; xx = 1 - d * zx; xy = -d * zy; xz = -d * zz; n = Math.hypot(xx, xy, xz) || 1; }
  xx /= n; xy /= n; xz /= n;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx, k = l / len;
  return [xx * w, yx * w, zx * k, a[0], xy * w, yy * w, zy * k, a[1], xz * w, yz * w, zz * k, a[2]];
}
/** Middle joint of a two-part limb reaching from a towards c. Bends towards `pole`. */
export function joint(a, c, l1, l2, pole) {
  const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2], d = Math.min(Math.hypot(dx, dy, dz) || 1e-4, (l1 + l2) * 0.999), k = 1 / (Math.hypot(dx, dy, dz) || 1e-4), ux = dx * k, uy = dy * k, uz = dz * k;
  const m = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - m * m)), q = pole[0] * ux + pole[1] * uy + pole[2] * uz;
  let px = pole[0] - q * ux, py = pole[1] - q * uy, pz = pole[2] - q * uz; const n = Math.hypot(px, py, pz) || 1; px /= n; py /= n; pz /= n;
  return [a[0] + ux * m + px * h, a[1] + uy * m + py * h, a[2] + uz * m + pz * h];
}
const rgbCache = new Map();
/** '#rrggbb' to 0..1 values. */
export function rgb(c) { let v = rgbCache.get(c); if (!v) { const h = c.length === 4 ? `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}` : c; v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); rgbCache.set(c, v); } return v; }
export function lin(c) { const k = `l${c}`; let v = rgbCache.get(k); if (!v) { v = rgb(c).map((x) => x ** 2.2); rgbCache.set(k, v); } return v; }
