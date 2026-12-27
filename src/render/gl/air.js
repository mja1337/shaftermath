// Ultra only, and only down the mine: air that moves. Mist lies along the floor and smoke hangs over a fight. Both drift, are pushed aside by whatever runs,
// flies or goes off, go round walls and close again behind it. The town has no such air, because it has the least time to spare.
// It is only looks. It stays low and thin, warnings on the ground are drawn on top of it, and nothing you cannot see ever stirs it.
import { CAM, BASE_FS, FINAL_FS } from './shaders.js';
import { TRI } from './bake.js';

/** cell: tiles to a spot on the grid. most: spots at the very most. rounds: how often the pressure is evened out each time, which is what makes it swirl. stirs: things that can push it at once. hots: places the air shimmers over at once. */
export const AIR = { cell: 0.17, most: 64e3, rounds: 5, stirs: 32, hots: 8 };
/** What the air of each zone is like. mist: how thick it lies. high: how far up it reaches, in tiles. patch: how much of the floor is without it. wind: where it drifts, tiles a second. gust: how restless it is. wet: how much more lies over water. tint: its colour. hang: seconds until smoke has thinned to about a third. */
export const MISTS = {
  slum: { mist: 0.95, high: 0.17, patch: 0.43, wind: [0.16, 0.05], gust: 0.5, wet: 0, tint: [0.8, 0.86, 0.84], hang: 8 }, 1: { mist: 1.1, high: 0.16, patch: 0.36, wind: [0.1, -0.06], gust: 0.34, wet: 0.5, tint: [0.72, 0.9, 0.88], hang: 8 },
  2: { mist: 0, high: 0.1, patch: 0.6, wind: [0.05, 0], gust: 0.2, wet: 0, tint: [0.9, 0.9, 0.88], hang: 6 }, 3: { mist: 1.15, high: 0.18, patch: 0.4, wind: [-0.12, 0.05], gust: 0.4, wet: 0.2, tint: [0.92, 0.82, 0.76], hang: 10 },
  4: { mist: 0.85, high: 0.15, patch: 0.43, wind: [0.08, 0.1], gust: 0.45, wet: 0, tint: [0.88, 0.92, 0.94], hang: 7 },
};
export const mistOf = (L) => (L.town || L.arena ? null : MISTS[L.slum ? 'slum' : L.zone] || MISTS[3]);

const { min, max, hypot } = Math, Q = Math.SQRT1_2;
/**
 * Everything that pushes the air this time, nearest first: [x0, y0, x1, y1, vx, vy, out, r, smoke, clear, 0, 0]. Whoever moves drags it along, shots cut through it, and blasts throw it outwards.
 * What you cannot see leaves it alone, or the mist would give away what is hiding in it. was: where everything was the last time. blasts: { x, y, r, out, smoke }
 */
export function stirs(G, seen, near, was, dt, blasts = []) {
  const L = G.level, p = G.p, out = [], go = (o, r, k = 1) => {
    const w = was.get(o); was.set(o, [o.x, o.y]); if (!w || dt <= 0) return; const dx = o.x - w[0], dy = o.y - w[1], d = hypot(dx, dy), v = d / dt; if (v < 0.35 || d > 2.5) return; // standing still, or it has just been put somewhere else
    out.push([w[0], w[1], o.x, o.y, (dx / dt) * k, (dy / dt) * k, 0.5 * k, r, 0, min(0.85, v * dt * 2.6), 0, 0]);
  };
  for (const b of blasts) if (seen(b) && near(b, 2)) out.push([b.x, b.y, b.x, b.y, 0, 0, b.out, b.r, b.smoke || 0, b.out > 1 ? 0.75 : 0, 0, 0]); blasts.length = 0; const first = out.length;
  if (!p.dead) go(p, 0.48); for (const a of G.allies || []) if (seen(a.p) && near(a.p, 1)) go(a.p, 0.48); for (const q of [...G.pets, ...(G.allies || []).flatMap((a) => a.pets)]) if (seen(q) && near(q, 1)) go(q, q.kind === 'drone' ? 0.3 : 0.44, q.kind === 'drone' ? 0.6 : 1);
  for (const m of L.mons) { if (m.hidden || !(m.life > 0) || !seen(m) || !near(m, 1)) { was.delete(m); continue; } go(m, 0.32 + 0.2 * m.def.size, m.def.floats ? 0.5 : 1); }
  for (const b of L.projs) if (seen(b) && near(b, 1)) { const w = was.get(b); was.set(b, [b.x, b.y]); const v = hypot(b.vx || 0, b.vy || 0) || 1; out.push([w ? w[0] : b.x, w ? w[1] : b.y, b.x, b.y, ((b.vx || 0) / v) * min(v, 5) * 0.55, ((b.vy || 0) / v) * min(v, 5) * 0.55, 1.1, 0.26, b.look === 'fire' || b.look === 'steam' ? 0.02 : 0.004, 0.3, 0, 0]); }
  const far = (s) => hypot(s[2] - p.x, s[3] - p.y); return [...out.slice(0, first), ...out.slice(first).sort((a, b) => far(a) - far(b))].slice(0, AIR.stirs);
}

// The grid is turned by 45 degrees, so it lies along the screen and none of it is wasted on a wide one
const GRID = `uniform vec2 uOrg,uInv; const float Q=.70710678; vec2 onGrid(vec2 p){ return (vec2(p.x-p.y,p.x+p.y)*Q-uOrg)*uInv; } vec2 onFloor(vec2 u){ vec2 g=uOrg+u/uInv; return vec2(g.x+g.y,g.y-g.x)*Q; }`;
// x and y: how it moves, z: mist, w: smoke. What the pressure takes off is taken off here, just before it moves on
const FLOW_FS = `in vec2 uv; uniform sampler2D uS,uP,uSolid,uWater; uniform sampler3D uNoise; ${GRID} uniform vec2 uCell,uMoved,uLevel,uWind; uniform vec4 uMist; uniform float uDt,uTime,uKeep,uFade; uniform int uN; uniform vec4 uA[${AIR.stirs}],uB[${AIR.stirs}],uC[${AIR.stirs}]; out vec4 o;
vec2 push(vec2 u){ return .5*vec2(texture(uP,u+vec2(uCell.x,0)).r-texture(uP,u-vec2(uCell.x,0)).r,texture(uP,u+vec2(0,uCell.y)).r-texture(uP,u-vec2(0,uCell.y)).r); }
void main(){ vec2 w=onFloor(uv),g=uOrg+uv/uInv; bool wall=texture(uSolid,w*uLevel).r>.5; vec3 n=texture(uNoise,vec3(w*.085,uTime*.013)).xyz,n2=texture(uNoise,vec3(w*.23-uWind*uTime*.2,uTime*.03+.4)).xyz; vec2 wind=uWind+(n2.xy-.5)*2.2*uMist.z;
  float want=uMist.x*smoothstep(uMist.y-.16,uMist.y+.3,n.x*.62+n2.z*.38)+uMist.w*texture(uWater,w*uLevel).r; if(uKeep<.5){ o=vec4(wall?vec2(0):wind,want,0.); return; }
  vec2 u=uv+uMoved,v0=texture(uS,u).xy-push(u),b=u-v0*uDt*uInv; vec4 s=texture(uS,b); s.xy-=push(b); if(any(lessThan(b,vec2(0)))||any(greaterThan(b,vec2(1)))) s=vec4(wind,want,0.);
  s.xy=mix(s.xy,wind,1.-exp(-uDt*1.3)); s.z=mix(s.z,want,1.-exp(-uDt*.42)); s.w*=uFade;
  for(int i=0;i<uN;i++){ vec4 a=uA[i],k=uB[i],c=uC[i]; vec2 d=a.zw-a.xy,e=g-a.xy; e-=d*clamp(dot(e,d)/max(dot(d,d),1e-5),0.,1.); float l=length(e),f=exp(-l*l/(k.w*k.w)); if(f<.004) continue; float along=min(1.,length(k.xy)); s.xy=mix(s.xy,k.xy,f*.7*along)+e/max(l,.04)*k.z*f; s.z*=1.-c.y*f; s.w+=c.x*f; }
  float l=length(s.xy); s.xy*=min(1.,9./max(l,1e-3)); if(wall){ s.xy=vec2(0); s.w*=.9; } o=vec4(s.xy,min(s.z,2.),min(s.w,1.4)); }`;
const PRESS_FS = `in vec2 uv; uniform sampler2D uS,uP; uniform vec2 uCell,uMoved; uniform float uFirst; out float o;
void main(){ vec2 x=vec2(uCell.x,0),y=vec2(0,uCell.y); float d=.5*(texture(uS,uv+x).x-texture(uS,uv-x).x+texture(uS,uv+y).y-texture(uS,uv-y).y); vec2 u=uv+uMoved*uFirst; o=(texture(uP,u+x).r+texture(uP,u-x).r+texture(uP,u+y).r+texture(uP,u-y).r-d)*.25*mix(1.,.8,uFirst); }`;
// How much light there is at knee height, so that mist takes on the colour of whatever lamp it drifts past, and lamps cut the shadows of people and pillars into it
const GLOW_VS = `${GRID}
#ifdef SHADOW
uniform vec4 uL,uLC;
#else
layout(location=0) in vec4 iL; layout(location=1) in vec4 iC;
#endif
flat out vec4 fL; flat out vec4 fC; out vec2 g;
void main(){
#ifdef SHADOW
  fL=uL; fC=uLC;
#else
  fL=iL; fC=iC;
#endif
  g=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec2 c=vec2(fL.x-fL.y,fL.x+fL.y)*Q+g*fL.w; gl_Position=vec4((c-uOrg)*uInv*2.-1.,0.,1.); g=c; }`;
const GLOW_FS = `flat in vec4 fL; flat in vec4 fC; in vec2 g; out vec4 o;
#ifdef SHADOW
uniform sampler2DShadow uAtlas; uniform vec4 uSlot; uniform float uSpread;
float clear1(vec3 p){ float w=fL.z-p.z; if(w<.13) return 1.; vec2 q=(p.xy-fL.xy)/(uSpread*w); if(max(abs(q.x),abs(q.y))>.985) return 1.; float n=.12,f=fL.z+.6,z=((w*(f+n)-2.*f*n)/(f-n))/w*.5+.5; return texture(uAtlas,vec3(uSlot.xy+(q*.5+.5)*uSlot.zw,z-.0009)); }
#endif
void main(){ vec3 P=vec3(vec2(g.x+g.y,g.y-g.x)*.70710678,.3),L=fL.xyz-P; float d2=dot(L,L),w=d2/(fL.w*fL.w); w=clamp(1.-w*w,0.,1.); if(w<=0.) discard; float s=1.;
#ifdef SHADOW
  s=0.; for(int i=0;i<4;i++) s+=clear1(P+vec3(float(i&1)-.5,float(i>>1)-.5,0.)*.16)*.25;
#endif
  o=vec4(fC.rgb*(w*w/(d2*.9+.8)*s*mix(.35,1.,clamp(fC.a,0.,1.))),0.); }`;
// From every spot up to the camera through what lies in between: mist near the floor, smoke above it
const MIST_FS = `${CAM} in vec2 uv; uniform sampler2D uZ,uAir,uGlow; uniform sampler3D uNoise; ${GRID} uniform vec4 uLook; uniform vec3 uTint,uSky; uniform vec2 uWind; uniform vec4 uHot[${AIR.hots}]; uniform int uHots; layout(location=0) out vec4 o; layout(location=1) out float oH;
void main(){ o=vec4(0); oH=0.; float z=textureLod(uZ,uv,0.).r; if(z>=.9999) return; vec3 P=unproj(uv*2.-1.,z); vec2 S=vec2(dot(P,VR),dot(P,VU));
  for(int i=0;i<uHots;i++){ vec4 h=uHot[i]; vec2 d=S-vec2(dot(h.xyz,VR),dot(h.xyz,VU)); float r=abs(h.w); d/=r; float up=d.y; oH+=exp(-d.x*d.x*1.6/(1.+max(up,0.)*.35))*smoothstep(-.35,.15,up)*smoothstep(3.,.6,up); } oH=min(oH,1.);
  float low=max(P.z,0.); if(low>1.3) return; float j=ign(gl_FragCoord.xy),A=0.; vec3 C=vec3(0); float past=0.;
  for(int i=0;i<6;i++){ float a=(float(i)+j)/6.,h=low+(1.3-low)*a*a,step0=2.*a*(1.3-low)/6./VC.z; vec3 q=P+VC*((h-P.z)/VC.z); vec2 u=onGrid(q.xy); vec4 s=textureLod(uAir,u,0.); vec3 n=textureLod(uNoise,vec3((q.xy-uWind*uTime-s.xy*.22)*.62,q.z*.55-uTime*.035),0.).xyz; float k=n.x*.6+n.y*.4;
    float mist=s.z*exp(-h/uLook.x)*smoothstep(.22,.72,k)*1.5,e=(h-.55)/.42,smoke=s.w*exp(-e*e)*smoothstep(.3,.66,k+s.w*.06); float v=(mist*uLook.y+smoke*uLook.z)*step0; vec3 l=textureLod(uGlow,u,0.).rgb; l=l/(1.+dot(l,vec3(.3,.59,.11))*.16)+uSky; C+=l*(uTint*mist*uLook.y+vec3(.62,.58,.55)*smoke*uLook.z)*step0; A+=v; }
  float a=1.-exp(-A); a=min(a,uLook.w); o=vec4(C/max(A,1e-4)*a*.32,a); }`;

export class Air {
  constructor(x) {
    this.x = x; const P = (f, d) => x.program(TRI, f, d); this.flow = P(FLOW_FS); this.press = P(PRESS_FS); this.mist = P(MIST_FS); this.glow = x.program(GLOW_VS, GLOW_FS); this.glowSh = x.program(GLOW_VS, GLOW_FS, '#define SHADOW'); this.base = P(BASE_FS, '#define BOUNCE\n#define AIR'); this.final = P(FINAL_FS, '#define AIR\n#define COAT');
    this.list = [this.flow, this.press, this.mist, this.glow, this.glowSh, this.base, this.final]; this.was = new WeakMap(); this.n = this.due = 0; this.A = new Float32Array(AIR.stirs * 4); this.B = this.A.slice(); this.C = this.A.slice(); this.H = new Float32Array(AIR.hots * 4);
  }
  get ready() { const { gl, par } = this.x; return (this.built ||= this.list.every((p) => p.u || !par || gl.getProgramParameter(p.p, par.COMPLETION_STATUS_KHR))); }
  /** halfA and halfB: how far the screen reaches across and down, in tiles. */
  size(halfA, halfB) {
    const { x } = this, W0 = halfA * 2 + 1.5, H0 = halfB * 2 + 3.5, c = max(AIR.cell, Math.sqrt((W0 * H0) / AIR.most)), w = Math.ceil(W0 / c), h = Math.ceil(H0 / c); if (this.S && this.S[0].w === w && this.S[0].h === h && Math.abs(this.c - c) < 1e-6) return; this.drop(); this.c = c;
    this.S = [0, 1].map(() => x.target(w, h, ['rgba16f'])); this.P = [0, 1].map(() => x.target(w, h, ['r16f'])); this.G = x.target(Math.ceil(w / 2), Math.ceil(h / 2), [x.thin]);
  }
  /** Where walls are. It is looked at again each time, because some of them can be knocked down. */
  walls(L) {
    const { x } = this, { gl } = x, n = L.w * L.h; if (this.L !== L) { if (this.solid) gl.deleteTexture(this.solid.tex); this.solid = x.texture(L.w, L.h, 'r8', { nearest: true }); this.data = new Uint8Array(n).fill(9); this.L = L; this.had = false; }
    let new1 = false; const d = this.data; for (let i = 0; i < n; i++) { const v = L.tiles[i] ? 0 : 255; if (d[i] !== v) { d[i] = v; new1 = true; } } if (!new1) return;
    gl.bindTexture(gl.TEXTURE_2D, this.solid.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, L.w, L.h, gl.RED, gl.UNSIGNED_BYTE, d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }
  /** One step of the air, and the light in it. list: from stirs(). lamps: draws them all into whatever is bound, given the two programs and what both need. */
  step(L, look, at, dt, time, list, water, noise, sky, lamps) {
    const { x } = this, { gl } = x; this.walls(L); const { S, P, G, c } = this, w = S[0].w, h = S[0].h, snap = (v) => Math.round(v / c) * c, org = [snap((at.x - at.y) * Q) - (w >> 1) * c, snap((at.x + at.y) * Q + 0.8) - (h >> 1) * c], old = this.org || org, inv = [1 / (w * c), 1 / (h * c)], moved = [(org[0] - old[0]) * inv[0], (org[1] - old[1]) * inv[1]], keep = this.had && Math.abs(moved[0]) + Math.abs(moved[1]) < 0.5; this.org = org; this.inv = inv;
    const { A, B, C } = this, turn = (a, b) => [(a - b) * Q, (a + b) * Q]; list.forEach((s, i) => { A.set([...turn(s[0], s[1]), ...turn(s[2], s[3])], i * 4); B.set([...turn(s[4], s[5]), s[6], s[7]], i * 4); C.set([s[8], s[9], 0, 0], i * 4); });
    const grid = { uOrg: org, uInv: inv, uCell: [1 / w, 1 / h], uMoved: keep ? moved : [0, 0] }, now = S[this.n & 1], was = S[1 - (this.n & 1)]; this.n++; gl.disable(gl.BLEND);
    x.bind(now); x.use(this.flow, { ...grid, uS: was.tex[0], uP: P[0].tex[0], uSolid: this.solid, uWater: water, uNoise: noise, uLevel: [1 / L.w, 1 / L.h], uWind: turn(...look.wind), uMist: [look.mist, look.patch, look.gust, look.wet], uDt: min(dt, 0.05), uTime: time, uKeep: keep ? 1 : 0, uFade: Math.exp(-dt / look.hang), uN: list.length, uA: A, uB: B, uC: C }); x.full();
    if (!keep) for (const t of P) { x.bind(t); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    for (let i = 0; i < AIR.rounds; i++) { x.bind(P[1]); x.use(this.press, { ...grid, uS: now.tex[0], uP: P[0].tex[0], uFirst: i ? 0 : 1 }); x.full(); P.reverse(); }
    this.now = now; this.had = true; x.bind(G); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); lamps(this.glow, this.glowSh, { uOrg: org, uInv: inv }); gl.disable(gl.BLEND); this.sky = sky; this.look = look;
  }
  /** Draws it as seen from the camera, on the coarse grid that the bounced light uses. Until the first step there is nothing to draw. */
  draw(cam, uZ, w, h, noise, hots) {
    const { x } = this, { gl } = x; if (!this.M || this.M.w !== w || this.M.h !== h) { x.free(this.M); this.M = x.target(w, h, ['rgba16f', 'r8']); } x.bind(this.M); if (!this.now) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return this.M; }
    const look = this.look, H = this.H, n = min(hots.length, AIR.hots); for (let i = 0; i < n; i++) H.set(hots[i], i * 4); x.use(this.mist, { ...cam, uZ, uAir: this.now.tex[0], uGlow: this.G.tex[0], uNoise: noise, uOrg: this.org, uInv: this.inv, uLook: [look.high, 0.8, 0.85, 0.34], uTint: look.tint, uSky: this.sky, uWind: [look.wind[0], look.wind[1]], uHot: H, uHots: n }); x.full(); return this.M;
  }
  /** Lets go of the grid, but not of what was drawn last: a frame on which the rays rest still shows that. */
  drop() { for (const t of [...(this.S || []), ...(this.P || []), this.G]) this.x.free(t); this.S = this.P = this.G = this.now = null; this.had = false; }
  clear() { this.drop(); this.x.free(this.M); this.M = null; }
  free() { const { gl } = this.x; this.clear(); if (this.solid) gl.deleteTexture(this.solid.tex); this.solid = this.L = null; for (const p of this.list) gl.deleteProgram(p.p); }
}
