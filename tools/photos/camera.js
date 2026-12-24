// Photographs the items for the bag. Only used to make img/items.webp, never by the game itself: open tools/photos/index.html through `npm start`.
// Every picture is the average of a few hundred, each with one light and its hard shadow. Together they make soft shadows, soft light and smooth edges.
import { GLX } from '../../src/render/gl/core.js';
import { bakeSurfaces } from '../../src/render/gl/bake.js';
import { GEAR, LOOKS, JOBS } from './gear.js';

const VS = `layout(location=0) in vec3 aP; layout(location=1) in vec2 aN; layout(location=2) in vec4 aC; layout(location=3) in vec4 aM; layout(location=4) in vec4 aA; uniform mat4 uCam; out vec3 vP; out vec3 vN; out vec4 vC; out vec4 vM; out vec3 vA; flat out float fL; invariant gl_Position;
void main(){ vP=aP; vN=vec3(aN,1.-abs(aN.x)-abs(aN.y)); if(vN.z<0.) vN.xy=(1.-abs(vN.yx))*vec2(vN.x<0.?-1.:1.,vN.y<0.?-1.:1.); vC=vec4(pow(aC.rgb,vec3(2.2)),aC.a); vM=aM; fL=floor(aM.w*255.+.5); vA=aA.xyz; gl_Position=uCam*vec4(aP,1.); }`;
const FS = `layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; in vec3 vP; in vec3 vN; in vec4 vC; in vec4 vM; in vec3 vA; flat in float fL;
uniform sampler2DArray uAlb,uNrm; uniform sampler3D uNoise; uniform sampler2DShadow uSh; uniform mat4 uShM; uniform vec3 uEye,uL,uLC,uKey,uRim,uLow,uUp,uTint,uGlow,uGP; uniform float uKind,uN,uSN,uGK,uTexK;
#define sat(x) clamp(x,0.,1.)
void tri(float l,vec3 p,vec3 n,out vec4 a,out vec3 b,out vec2 rm){ vec3 w=pow(abs(n),vec3(6.)); w/=w.x+w.y+w.z; vec3 dx=dFdx(p)*.6,dy=dFdy(p)*.6; a=vec4(0); b=vec3(0); rm=vec2(0); vec4 N;
  a+=textureGrad(uAlb,vec3(p.yz,l),dx.yz,dy.yz)*w.x; N=textureGrad(uNrm,vec3(p.yz,l),dx.yz,dy.yz); b+=vec3(0,N.xy*2.-1.)*w.x; rm+=N.zw*w.x;
  a+=textureGrad(uAlb,vec3(p.xz,l),dx.xz,dy.xz)*w.y; N=textureGrad(uNrm,vec3(p.xz,l),dx.xz,dy.xz); b+=vec3(N.x*2.-1.,0,N.y*2.-1.)*w.y; rm+=N.zw*w.y;
  a+=textureGrad(uAlb,vec3(p.xy,l),dx.xy,dy.xy)*w.z; N=textureGrad(uNrm,vec3(p.xy,l),dx.xy,dy.xy); b+=vec3(N.xy*2.-1.,0)*w.z; rm+=N.zw*w.z; }
float D(float nh,float a){ float a2=a*a,d=nh*nh*(a2-1.)+1.; return a2/(3.14159*d*d); }
float G(float nv,float nl,float a){ float k=(a+1.)*(a+1.)*.125; return .25/max((nv*(1.-k)+k)*(nl*(1.-k)+k),1e-3); }
float lobe(vec3 d,vec3 c,float w,float r){ float s=.05+r*.55; return smoothstep(w-s,w+s,dot(d,c))/(1.+r*1.6); }
// What shiny things reflect: a warm window up and to the left, a cool strip on the right, a low amber glow, and darkness between them
vec3 env(vec3 d,float r){ float z=dot(d,uUp); vec3 c=mix(vec3(.05,.055,.07),vec3(.34,.4,.52),smoothstep(-.35,1.,z)); c+=vec3(3.4,3.15,2.75)*lobe(d,uKey,.8,r); c+=vec3(1.2,1.9,2.9)*lobe(d,uRim,.82,r); c+=vec3(1.5,.85,.42)*lobe(d,uLow,.8,r); c+=vec3(1.,1.02,1.08)*exp(-pow((z-.28)/(.07+r*.4),2.))/(1.+r*5.); return c; }
void main(){
  vec3 on=normalize(vN),V=uEye; vec4 a; vec3 b; vec2 rm; tri(fL,vP*uTexK*(fL==11.?2.6:fL==19.?1.5:1.),on,a,b,rm); vec3 nz=texture(uNoise,vP*.55+fL*.13).xyz,n2=texture(uNoise,vP*2.3+.4).xyz;
  bool gem=fL==23.,cloth=fL==11.||fL==19.,wood=fL==15.; float glow=vM.z,metal=vM.y,ao=mix(1.,vA.x,.6);
  vec3 base=vC.rgb*mix(vec3(1),uTint,vC.a),alb=base*min(mix(vec3(1),a.rgb*a.rgb*2.,wood?1.:cloth?.9:.7),vec3(1.7)); float rough=sat(mix(vM.x,rm.x,.35)+(n2.x-.5)*.12);
  // paint and polish wear off the edges, and dirt stays in the corners
  float wear=smoothstep(.42,.95,vA.y*1.0+(a.a-.5)*.5+(n2.y-.5)*.7+(nz.x-.5)*.45)*(1.-min(1.,glow*2.)); if(gem) wear=0.;
  if(cloth||wood){ alb*=1.+wear*.55; } else { alb=mix(alb,mix(alb*1.5+.05,vec3(.6,.58,.55),metal>.5?.45:.8),wear*.85); metal=mix(metal,1.,wear*.8); rough=mix(rough,.3,wear*.6); }
  float dirt=sat(vA.z*1.1*(.6+nz.y)+smoothstep(.62,.8,nz.z+n2.z*.25)*.22)*(1.-min(1.,glow*2.))*(gem?0.:1.); alb=mix(alb,vec3(.018,.013,.01),dirt*.7); rough=mix(rough,.92,dirt*.7); metal*=1.-dirt*.6;
  vec3 N=normalize(on+b*(cloth?.8:wood?.6:gem?.05:.42)); if(dot(N,V)<0.) N=normalize(N-V*dot(N,V)*1.05); float nv=max(dot(N,V),.04),fr=pow(1.-nv,5.);
  vec3 gc=mix(vC.rgb,uGlow,vC.a),f0=mix(vec3(gem?.09:.04),alb,metal),R=reflect(-V,N); if(gem) rough=.07;
  vec4 q=uShM*vec4(vP+on*.012,1.); q.xyz=q.xyz*.5+.5; float sh=texture(uSh,vec3(q.xy,q.z-.0022)); float nl=dot(N,uL); vec3 c=vec3(0);
  vec3 dif=alb*(1.-metal)*(gem?.25:1.);
  if(uKind<.5){ vec3 H=normalize(uL+V); float l=sat(nl); vec3 F=f0+(1.-f0)*pow(1.-sat(dot(V,H)),5.); float al=max(rough*rough,.03); c+=(dif*.3183*(1.-F)+min(D(sat(dot(N,H)),al),40.)*G(nv,l,rough)*F)*l*sh*uLC; if(cloth) c+=alb*pow(1.-nv,2.5)*.12*uLC*sat(nl+.4)*sh; }
  else { c+=dif*sat(nl)*sh*uLC*ao; float k=mix(9.,2.,rough),w=(k+1.)*2.*pow(max(dot(uL,R),0.),k)*uSN; c+=env(R,rough)*(f0+(max(vec3(1.-rough),f0)-f0)*fr)*w*sh*mix(.6,1.,ao); }
  // what glows lights up what is next to it
  vec3 gd=uGP-vP; float d2=dot(gd,gd); vec3 gl=gd/sqrt(d2+1e-5); float g=uGK/(d2+.012); vec3 H=normalize(gl+V); float gn=sat(dot(N,gl)*.8+.2); c+=uGlow*(dif*.32+f0*min(D(sat(dot(N,H)),max(rough*rough,.12)),4.)*.35)*gn*g*uN;
  vec3 em=vec3(0); if(gem){ vec3 Q=refract(-V,N,.66); float in1=texture(uNoise,vP*.9+Q*.35).x,in2=texture(uNoise,vP*2.6+Q*.8).y; float x=pow(sat(in1*1.25-.12),2.)*1.5+pow(sat(in2),4.)*1.1; em=(gc*gc*.4+gc*.6)*glow*(.16+x*1.1+pow(1.-nv,2.)*.85)+mix(gc,vec3(1),.6)*pow(sat(in1*in2*2.3-.32),2.)*2.2*glow; }
  else if(glow>.02) em=mix(gc*gc*.35+gc*.65,vec3(1.),.14*smoothstep(.55,1.,glow)*pow(nv,1.5))*glow*(1.35+.6*(nz.x-.5));
  o0=vec4(c+em*uN,uN); o1=vec4(em*uN,uN); }`;
const SH_VS = `layout(location=0) in vec3 aP; uniform mat4 uShM; void main(){ gl_Position=uShM*vec4(aP,1.); }`, NONE = `void main(){}`;

const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((a) => a / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const lin = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
/** Evenly spread numbers from 0 to 1, better than random ones for averaging. */
const spread = (i, b) => { let f = 1, r = 0; for (let n = i + 1; n > 0; n = Math.floor(n / b)) { f /= b; r += f * (n % b); } return r; };
/** Looking along -E with R to the right and U up. */
const look = (R, U, E, c, hx, hy, deep) => new Float32Array([R[0] / hx, U[0] / hy, -E[0] / deep, 0, R[1] / hx, U[1] / hy, -E[1] / deep, 0, R[2] / hx, U[2] / hy, -E[2] / deep, 0, -dot(c, R) / hx, -dot(c, U) / hy, dot(c, E) / deep, 1]);

const canvas = document.createElement('canvas'), x = new GLX(canvas), { gl } = x, surf = bakeSurfaces(x, 1024), main = x.program(VS, FS), shade = x.program(SH_VS, NONE), dark = x.target(1536, 1536, [], { depth: 'd24', compare: true });

export async function photograph(m, look_, view, w, h, n = 260) {
  const [eye, roll, fill = 1] = view, E = norm(eye), R0 = norm(cross([0, 0, 1], E)), U0 = cross(E, R0), c = Math.cos(roll), s = Math.sin(roll), R = R0.map((v, i) => v * c - U0[i] * s), U = R0.map((v, i) => v * s + U0[i] * c), rel = (a, b, d) => norm([0, 1, 2].map((i) => R[i] * a + U[i] * b + E[i] * d));
  const f = new Float32Array(m.data.buffer), u8 = m.data, count = m.verts; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; const lit = []; let bright = 0;
  for (let i = 0; i < count; i++) { const p = [f[i * 7], f[i * 7 + 1], f[i * 7 + 2]], q = [dot(p, R), dot(p, U), dot(p, E)]; for (let k = 0; k < 3; k++) { if (q[k] < lo[k]) lo[k] = q[k]; if (q[k] > hi[k]) hi[k] = q[k]; } if (u8[i * 28 + 22] > 70) { bright += u8[i * 28 + 22] / 255; if (i % 17 === 0) lit.push(p); } }
  const mid = lo.map((v, i) => (v + hi[i]) / 2), C = [0, 1, 2].map((i) => R[i] * mid[0] + U[i] * mid[1] + E[i] * mid[2]), wide = (hi[0] - lo[0]) / 2, tall = (hi[1] - lo[1]) / 2, k = Math.max(wide / (w * 0.455 * fill), tall / (h * 0.46 * fill)), hx = (k * w) / 2, hy = (k * h) / 2, ball = Math.hypot(wide, tall, (hi[2] - lo[2]) / 2) * 1.03;
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const vb = x.buffer(m.data); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.SHORT, true, 28, 12); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.UNSIGNED_BYTE, true, 28, 16 + i * 4); }
  const ib = x.buffer(m.index, gl.ELEMENT_ARRAY_BUFFER), type = m.index instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, draw = () => { gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, m.index.length, type, 0); };
  const t = x.target(w, h, ['rgba16f', 'rgba16f'], { depth: 'd24', nearest: true }), sum = [new Float32Array(w * h * 4), new Float32Array(w * h * 4)], px = new Float32Array(w * h * 4), BATCH = 20, key = rel(-0.62, 0.66, 0.5), rim = rel(0.86, 0.3, 0.08), low = rel(0.35, -0.85, 0.32), share = [0.3, 0.14, 0.1, 0.46], kind = [], seen = [0, 0, 0, 0];
  { const acc = share.map(() => 0); for (let i = 0; i < n; i++) { let best = 0; share.forEach((v, j) => { acc[j] += v; if (acc[j] > acc[best]) best = j; }); acc[best]--; kind.push(best); } } const many = share.map((_, j) => kind.filter((q) => q === j).length);
  const power = [[9.5, 8.9, 7.9], [4.2, 6.2, 9], [4.4, 2.7, 1.5]], dirs = [key, rim, low], size = [0.3, 0.24, 0.3];
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.CULL_FACE); gl.clearDepth(1);
  for (let i = 0; i < n; i++) {
    const j = kind[i], q = seen[j]++, a = spread(q, 2), b = spread(q, 3); let L, col;
    if (j < 3) { const r = Math.sqrt(a) * size[j], th = b * 6.2832, A = norm(cross(dirs[j], [0.3, 0.2, 0.9])), B = cross(dirs[j], A); L = norm(dirs[j].map((v, o) => v + A[o] * r * Math.cos(th) + B[o] * r * Math.sin(th))); col = power[j].map((v) => v / many[j]); }
    else { const z = 1 - 2 * a, th = b * 6.2832, r = Math.sqrt(1 - z * z); L = rel(r * Math.cos(th), z, r * Math.sin(th)); const up = 0.5 + 0.5 * z; col = [0.34 + 0.7 * up, 0.36 + 0.86 * up, 0.42 + 1.12 * up].map((v) => (v * 1.35) / many[3]); }
    const A = norm(cross(Math.abs(L[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], L)), B = cross(L, A), S = look(A, B, L, C, ball, ball, ball * 1.05);
    gl.disable(gl.BLEND); gl.depthFunc(gl.LESS); gl.depthMask(true); x.bind(dark); gl.colorMask(false, false, false, false); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.2, 2); x.use(shade, { uShM: S }); draw(); gl.disable(gl.POLYGON_OFFSET_FILL);
    // a hair's breadth to one side each time, which smooths the edges
    const jx = (spread(i, 5) + spread(i, 11) - 1) * 0.95, jy = (spread(i, 7) + spread(i, 13) - 1) * 0.95, cam = look(R, U, E, C, hx, hy, ball * 1.1); cam[12] += (jx * 2) / w; cam[13] += (jy * 2) / h; const g = lit.length ? lit[Math.floor(spread(i, 2) * lit.length)] : [0, 0, 0];
    x.bind(t); if (i % BATCH === 0) { gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.colorMask(false, false, false, false); gl.clear(gl.DEPTH_BUFFER_BIT); const v = { uCam: cam, uShM: S, uSh: dark.depth, uAlb: surf.alb, uNrm: surf.nrm, uNoise: surf.noise, uEye: E, uL: L, uLC: col, uKey: key, uRim: rim, uLow: low, uUp: U, uTint: lin(look_.tint), uGlow: lin(look_.glow), uGP: g, uGK: lit.length ? Math.min(0.5, 0.00001 * bright * 1.2 + 0.05) : 0, uKind: j === 3 ? 1 : 0, uN: 1 / n, uSN: 1 / many[3], uTexK: view[3] || 0.5 };
    // the reflections come only with the light from all round, so those pictures carry them for the rest
    x.use(main, v); draw(); gl.colorMask(true, true, true, true); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); draw(); gl.disable(gl.BLEND); gl.depthMask(true);
    if (i % BATCH === BATCH - 1 || i === n - 1) { for (let o = 0; o < 2; o++) { gl.readBuffer(gl.COLOR_ATTACHMENT0 + o); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, px); const d = sum[o]; for (let e = 0; e < d.length; e++) d[e] += px[e]; } gl.finish(); await new Promise((ok) => setTimeout(ok)); }
  }
  x.free(t); gl.deleteVertexArray(vao); gl.deleteBuffer(vb); gl.deleteBuffer(ib); return develop(sum, w, h);
}

function blur(src, w, h, s) {
  const r = Math.ceil(s * 2.6), k = []; let t = 0; for (let i = -r; i <= r; i++) { const v = Math.exp((-i * i) / (2 * s * s)); k.push(v); t += v; } const ch = src.length / (w * h), a = new Float32Array(src.length), b = new Float32Array(src.length);
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) for (let c = 0; c < ch; c++) { let v = 0; for (let d = -r; d <= r; d++) { const q = i + d; if (q >= 0 && q < w) v += src[(y * w + q) * ch + c] * k[d + r]; } a[(y * w + i) * ch + c] = v / t; }
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) for (let c = 0; c < ch; c++) { let v = 0; for (let d = -r; d <= r; d++) { const q = y + d; if (q >= 0 && q < h) v += a[(q * w + i) * ch + c] * k[d + r]; } b[(y * w + i) * ch + c] = v / t; } return b;
}
const film = (c) => Math.min(1, Math.max(0, (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14))) ** (1 / 2.2);
/** Adds the glow and the shadow it throws on the bag, and turns light into colours. */
function develop([col, em], w, h) {
  const k = w / 80 > 0 ? Math.min(w, h) / 120 : 1, e3 = new Float32Array(w * h * 3), cov = new Float32Array(w * h); for (let i = 0; i < w * h; i++) { cov[i] = Math.min(1, col[i * 4 + 3]); for (let c = 0; c < 3; c++) e3[i * 3 + c] = Math.min(4, em[i * 4 + c]); }
  const halo = [[1.4, 0.22], [4, 0.2], [10, 0.22]].map(([s, a]) => [blur(e3, w, h, s * k), a]), shadow = blur(cov, w, h, 3.2 * k), out = new ImageData(w, h), rgb = new Float32Array(w * h * 3), off = Math.round(3 * k);
  for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) { const a = cov[i]; let g = 0; for (const [b, m] of halo) g += b[i * 3 + c] * m; rgb[i * 3 + c] = a > 0.002 ? film((col[i * 4 + c] / a) * 0.62 + g) : film(g); }
  const soft = blur(rgb, w, h, 0.9);
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    const i = y * w + xx, a = cov[i], o = ((h - 1 - y) * w + xx) * 4; let gl_ = 0; const g = [0, 1, 2].map((c) => { let v = 0; for (const [b, m] of halo) v += b[i * 3 + c] * m; v = film(v * 1.1); gl_ = Math.max(gl_, v); return v; });
    const ys = y + off, sh = ys < h ? shadow[ys * w + Math.max(0, xx - (off >> 1))] * 0.85 : 0, edge = Math.min(1, Math.min(xx, w - 1 - xx, y, h - 1 - y) / (3 * k)), ga = Math.max(0, gl_ - 0.05) * edge, back = 1 - (1 - sh * edge) * (1 - ga), A = a + (1 - a) * back;
    for (let c = 0; c < 3; c++) { const v = Math.min(1, Math.max(0, rgb[i * 3 + c] + (a > 0.98 ? (rgb[i * 3 + c] - soft[i * 3 + c]) * 0.55 : 0))); out.data[o + c] = A > 0 ? Math.min(255, ((v * a + (1 - a) * g[c] * edge) / A) * 255) : 0; } out.data[o + 3] = Math.round(A * 255);
  }
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').putImageData(out, 0, 0); return cv;
}

const crew = Array.from({ length: Math.max(1, Math.min(6, navigator.hardwareConcurrency - 3)) }, () => new Worker(new URL('./carver.js', import.meta.url), { type: 'module' })), idle = [...crew], queue = [], jobs = new Map(); let ids = 0;
const next = () => { while (idle.length && queue.length) { const w = idle.pop(), j = queue.shift(); jobs.set(j.id, [j, w]); w.postMessage(j); } };
for (const w of crew) { w.onmessage = ({ data }) => { const [j] = jobs.get(data.id); jobs.delete(data.id); idle.push(w); next(); if (data.error) j.no(new Error(data.error)); else j.ok(data.r); }; w.onerror = (e) => { console.error('carver', e.message, e.filename, e.lineno); }; }
const carved = (o) => new Promise((ok, no) => { const j = { ...o, id: ++ids }; queue.push(Object.defineProperties(j, { ok: { value: ok }, no: { value: no } })); next(); });

/** Takes one picture. cell: how many dots across for each square of the bag. */
export async function take(job, { cell = 100, n = 220, fine = 1 } = {}) {
  const q = GEAR[job.type], m = await carved({ type: job.type, tier: job.tier, v: job.v, fine }), view = Array.isArray(q.view) ? q.view : q.view(job.tier); return photograph(m, job.look || LOOKS(job), view, q.w * cell, q.h * cell, n);
}
/** Puts pictures side by side on one sheet, tallest first, and says where each one is. */
export function sheet(list, W = 2540) {
  const at = {}, left = [...list].sort((a, b) => b[1].height - a[1].height || b[1].width - a[1].width), gap = 2; let x = 0, y = 0, row = 0; for (const [key, c] of left) { if (x + c.width > W) { x = 0; y += row + gap; row = 0; } at[key] = [x, y]; x += c.width + gap; row = Math.max(row, c.height); }
  const out = document.createElement('canvas'); out.width = W; out.height = y + row; const g = out.getContext('2d'); for (const [key, c] of left) g.drawImage(c, ...at[key]); return { at, canvas: out };
}
/** Photographs everything, or only the types asked for. */
export async function shoot(types, tell) { const jobs = JOBS.filter((j) => !types || types.includes(j.type)); let done = 0; return Promise.all(jobs.map(async (j) => { const c = await take(j); tell?.(++done / jobs.length); return [j.key, c]; })); }
/** size: of the finished file, so that a browser never pairs an old sheet with a new list. */
export const listing = (at, size, cell = 100) => `// Made by tools/photos. Where the picture of each item is on the sheet, and how many dots there are to a square of the bag.\nexport const SHEET = 'img/items.webp?${size}', DOTS = ${cell};\nexport const PICTURES = ${JSON.stringify(at)};\n`;
Object.assign(globalThis, { take, shoot, sheet, listing, GEAR, JOBS, studioReady: true });

// Opened by hand: a button that takes them all and offers the two files to save.
const go = document.getElementById('go'), say = document.getElementById('say');
if (go) go.onclick = async () => {
  go.disabled = true; const { at, canvas: c } = sheet(await shoot(null, (k) => { say.textContent = `${Math.round(k * 100)}%`; })); document.body.append(c); say.textContent = '';
  const save = (name, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.textContent = `Save ${name}`; a.style.cssText = 'color:#ffcf8a;margin-right:16px'; say.append(a); }; c.toBlob((b) => { save('items.webp', b); save('pictures.js', new Blob([listing(at, b.size)], { type: 'text/javascript' })); }, 'image/webp', 0.88);
};
