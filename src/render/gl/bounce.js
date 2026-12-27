// Ultra only: light that bounces off what it lands on, and reflections. Both come from the picture itself. Rays leave every spot on a coarse grid,
// and whatever they meet lends it the colour it had a frame ago, so light that has bounced can bounce again.
import { CAM, BASE_FS } from './shaders.js';
import { TRI } from './bake.js';

/** How many pixels share one spot on the grid, and how many in town, where there are more frames that look alike to add up. most: a grid never has more spots than this, because on a very large picture more of them cost a lot and show nothing. */
const CELL = 3.2, CALM = 4, MOST = 260e3;
/** What each zone is like. coat: how wet or polished the four kinds of floor it has are (uLay in renderer.js). pools: how many more puddles. warm: how much more light its surfaces hand on than they really would. shine: how much stronger wet and polished floors reflect. dim: what is left of the flat light that stood in for all this. */
export const ZONES = {
  slum: { coat: [0.8, 0.8, 0, 0.85], pools: 0.07, warm: 5, shine: 5.5, dim: 0.68 }, 1: { coat: [0.75, 0.65, 0.2, 0.9], pools: 0.06, warm: 4.5, shine: 5, dim: 0.72 }, 2: { coat: [0, 0.8, 0, 1], pools: 0, warm: 5, shine: 5, dim: 0.7 },
  3: { coat: [0.7, 0.7, 0.5, 0.4], pools: 0.1, warm: 5, shine: 4.5, dim: 0.9 }, 4: { coat: [0.3, 0.5, 0.95, 0.7], pools: 0, warm: 4, shine: 4.5, dim: 0.72 },
};
export const airOf = (L) => ZONES[L.slum ? 'slum' : L.zone] || ZONES[3];

// A small copy of the scene: how far, which way it faces and how rough it is, and its colour a frame ago
const SMALL_FS = `${CAM} in vec2 uv; uniform sampler2D g1,g2,g3,gz,uPrev; uniform vec2 uPan,uPx; layout(location=0) out float oZ; layout(location=1) out vec4 oN; layout(location=2) out vec4 oC;
vec3 was(vec2 u){ return min(max(textureLod(uPrev,u,0.).rgb,0.),vec3(9.)); }
void main(){ float z=textureLod(gz,uv,0.).r; vec4 b=textureLod(g1,uv,0.); if(b.z>3.) b.z-=4.; oZ=z; oN=vec4(b.xy,b.z,textureLod(g2,uv,0.).a); vec2 p=uv-uPan-textureLod(g3,uv,0.).xy; oC=vec4(.25*(was(p+uPx*vec2(.25,.25))+was(p+uPx*vec2(-.25,.25))+was(p+uPx*vec2(.25,-.25))+was(p-uPx*.25)),1.); }`;
// The camera has no perspective, so a straight line in the world is one on the screen too
const GATHER_FS = `${CAM} in vec2 uv; uniform sampler2D uZ,uN,uC; layout(location=0) out vec4 oD; layout(location=1) out vec4 oS; layout(location=2) out float oT;
vec3 A,B; vec3 spot(vec3 p){ vec4 c=proj(p); return vec3(c.xy*.5+.5,(c.z*.5+.5)*80.); }
bool march(vec3 P,vec3 d,float len,int n,float j,out vec2 at,out float far){ far=0.; A=spot(P); B=spot(P+d)-A; float lt=0.; at=vec2(0); for(int i=0;i<n;i++){ float k=(float(i)+j)/float(n),t=len*k*k+.05; vec3 s=A+B*t; if(any(lessThan(s.xy,vec2(0)))||any(greaterThan(s.xy,vec2(1)))) return false; float dz=s.z-textureLod(uZ,s.xy,0.).r*80.;
  if(dz>.05&&dz<.55+(t-lt)*.7){ float a=lt,b=t; for(int r=0;r<3;r++){ float m=(a+b)*.5; vec3 q=A+B*m; if(q.z-textureLod(uZ,q.xy,0.).r*80.>.04) b=m; else a=m; } at=(A+B*b).xy; far=b; if(dot(deoct(textureLod(uN,at,0.).xy),d)<.12) return true; } lt=t; } return false; }
void main(){ float z=textureLod(uZ,uv,0.).r; vec4 b=textureLod(uN,uv,0.); oD=vec4(0,0,0,z); oS=vec4(0); oT=0.; if(z>=.9999||b.w<.01) return; float far; vec3 N=deoct(b.xy),P=unproj(uv*2.-1.,z)+N*.05; float r0=ign(gl_FragCoord.xy),r1=ign(gl_FragCoord.yx+vec2(47.3,17.9)); vec2 at;
  vec3 T=normalize(abs(N.z)<.9?vec3(N.y,-N.x,0.):vec3(0.,N.z,-N.y)),U=cross(N,T); vec3 D=vec3(0);
  for(int i=0;i<2;i++){ float u=fract(r0+float(i)*.5),v=(fract(r1+float(i)*.618)+float(i))*3.14159,r=sqrt(u); vec3 d=T*cos(v)*r+U*sin(v)*r+N*sqrt(1.-u); if(march(P,d,4.5,10,fract(r1*7.13+float(i)*.37),at,far)) D+=textureLod(uC,at,0.).rgb; } oD.rgb=D*.5;
  float ro=b.z; if(ro<.6){ float a=ro*ro,u=r1*.75,ct=sqrt((1.-u)/(1.+(a*a-1.)*u)),st=sqrt(max(0.,1.-ct*ct)),ph=r0*6.2832; vec3 H=T*cos(ph)*st+U*sin(ph)*st+N*ct,d=reflect(-VC,H); if(dot(d,N)>.02&&march(P,d,8.,20,fract(r0*5.31+r1),at,far)){ vec2 e=smoothstep(vec2(0),vec2(.04),at)*smoothstep(vec2(0),vec2(.04),1.-at); vec3 c=textureLod(uC,at,0.).rgb; oS=vec4(c/(1.+dot(c,vec3(.3,.59,.11))),1.)*e.x*e.y*smoothstep(.6,.42,ro); oT=far*oS.a; } } }`;
// How far each reflection reaches (oT) is kept as well: with that, the lighting step can read a smooth floor's reflection from the full-size picture, bent by every tread and ripple.
// Reflections are averaged as c/(1+c), so that one ray that happens to hit a lamp does not flash. The lighting step turns them back.
// A frame has only a few rays for each spot, so they are added up over about a quarter of a second. What no longer fits in with its neighbours is let go sooner
const KEEP_FS = `${CAM} in vec2 uv; uniform sampler2D uA,uB,uT,uOA,uOB,uOT,g3; uniform vec2 uPx; uniform vec3 uGone; uniform float uKeep; layout(location=0) out vec4 oD; layout(location=1) out vec4 oS; layout(location=2) out float oT;
void main(){ vec4 a=texture(uA,uv),b=texture(uB,uv); vec2 p=uv-uGone.xy-textureLod(g3,uv,0.).xy; oD=a; oS=b; oT=texture(uT,uv).r; if(uKeep<.5||any(lessThan(p,vec2(0)))||any(greaterThan(p,vec2(1)))) return;
  vec3 m=vec3(0),q=vec3(0); vec4 n=vec4(0),k=vec4(0); for(int i=0;i<5;i++){ vec2 u=uv+(i==4?vec2(0):vec2((i&1)*2-1,(i>>1)*2-1)*uPx*1.7); vec3 c=texture(uA,u).rgb; m+=c; q+=c*c; vec4 s=texture(uB,u); n+=s; k+=s*s; } m*=.2; vec3 dev=sqrt(max(q*.2-m*m,0.))*1.7+.01;
  vec4 o=texture(uOA,p); oD.rgb=mix(a.rgb,clamp(o.rgb,m-dev,m+dev),abs(o.a+uGone.z-a.a)*80.<.35?.93:.4); n*=.2; k=sqrt(max(k*.2-n*n,0.))*1.8+.01; vec4 was=texture(uOB,p),in4=clamp(was,n-k,n+k); oS=mix(b,in4,.94); oT=mix(oT,texture(uOT,p).r*in4.a/max(was.a,.01),.94); }`;
const SMOOTH_FS = `${CAM} in vec2 uv; uniform sampler2D uA,uB,uT,uN; uniform vec2 uPx; uniform float uStep; layout(location=0) out vec4 oD; layout(location=1) out vec4 oS; layout(location=2) out float oT;
void main(){ vec4 a=texture(uA,uv),b=textureLod(uN,uv,0.); vec3 N=deoct(b.xy),D=vec3(0); vec4 S=vec4(0); float W=0.,V=0.,F=0.,tight=mix(3.2,.25,smoothstep(.08,.45,b.z))*uStep; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ if(abs(x)+abs(y)>2) continue; float r=float(x*x+y*y); vec2 u=uv+vec2(x,y)*uPx*uStep; vec4 c=texture(uA,u); vec4 n=textureLod(uN,u,0.); float f=sat(dot(N,deoct(n.xy))),w=exp(-r*.25-abs(c.a-a.a)*200.)*f*f*f*f+1e-5,v=w*exp(-r*tight); D+=c.rgb*w; W+=w; S+=texture(uB,u)*v; F+=texture(uT,u).r*v; V+=v; } oD=vec4(D/W,a.a); oS=S/V; oT=F/V; }`;

export class Bounce {
  constructor(x) {
    this.x = x; const P = (f, d) => x.program(TRI, f, d); Object.assign(this, { small: P(SMALL_FS), gather: P(GATHER_FS), keep: P(KEEP_FS), smooth: P(SMOOTH_FS), base: P(BASE_FS, '#define BOUNCE') }); this.list = [this.small, this.gather, this.keep, this.smooth, this.base]; this.n = this.d0 = 0; this.gone = [0, 0, 0];
  }
  /** Whether the graphics card has built it all. Until then the picture is lit the old way, because waiting for it would freeze the game. */
  get ready() { const { gl, par } = this.x; return (this.built ||= this.list.every((p) => p.u || !par || gl.getProgramParameter(p.p, par.COMPLETION_STATUS_KHR))); }
  size(w, h, calm) {
    const { x } = this, c = Math.max(calm ? CALM : CELL, Math.sqrt((w * h) / MOST)), W = Math.max(64, Math.round(w / c)), H = Math.max(40, Math.round(h / c)); if (this.S?.w === W && this.S.h === H) return; this.clear();
    this.S = x.target(W, H, ['r32f', 'rgba16f', x.thin]); this.R = [0, 1, 2, 3].map(() => x.target(W, H, ['rgba16f', 'rgba16f', 'r16f']));
  }
  /** One frame of it. g: the surfaces, prev: the last picture, pan: how far the camera went, rest: the last result will do, moved along with the camera. mist: draws what hangs in the air, given how far away everything is. Returns what the lighting step needs. */
  run(cam, g, prev, pan, kept, air, rest, mist) {
    const go = this.gone, d0 = cam.uD0; go[0] += pan[0]; go[1] += pan[1]; go[2] += (d0 - this.d0) / 80; this.d0 = d0; if (rest && kept && this.had && Boolean(mist) === Boolean(this.last.uSteam)) return { ...this.last, uPrev: prev.tex[0], uPan: pan, uGone: go };
    const { x, R } = this, S = this.S, now = R[this.n & 1], old = R[1 - (this.n & 1)], uPx = [1 / S.w, 1 / S.h], [uZ, uN, uC] = S.tex, seen = { g3: g.tex[3] }; this.n++;
    x.bind(S); x.use(this.small, { ...cam, ...seen, uPan: pan, g1: g.tex[1], g2: g.tex[2], gz: g.depth, uPrev: prev.tex[0], uPx }); x.full(); const M = mist?.(uZ, S.w, S.h);
    x.bind(R[2]); x.use(this.gather, { ...cam, uZ, uN, uC }); x.full();
    x.bind(now); x.use(this.keep, { ...cam, ...seen, uA: R[2].tex[0], uB: R[2].tex[1], uT: R[2].tex[2], uOA: old.tex[0], uOB: old.tex[1], uOT: old.tex[2], uPx, uGone: go, uKeep: kept && this.had ? 1 : 0 }); x.full(); this.had = true;
    let from = now; for (const [to, uStep] of [[R[2], 1], [R[3], 2.6]]) { x.bind(to); x.use(this.smooth, { ...cam, uA: from.tex[0], uB: from.tex[1], uT: from.tex[2], uN, uPx, uStep }); x.full(); from = to; }
    this.gone = [0, 0, 0]; return this.last = { uBounce: from.tex[0], uMirror: from.tex[1], uReach: from.tex[2], uPrev: prev.tex[0], uPan: pan, uGone: this.gone, ...(M ? { uSteam: M.tex[0], uHeat: M.tex[1] } : {}), uGrid: [S.w, S.h], uGive: [air.warm, air.shine, air.dim] };
  }
  /** The view is k times closer from now on. What was gathered comes along, so the light does not flicker. */
  recast(k) { const { R, n } = this; if (!R || !this.had) return; const a = 1 - (n & 1), b = n & 1; this.x.scale(R[a], R[b], k); [R[a], R[b]] = [R[b], R[a]]; }
  clear() { for (const t of [this.S, ...(this.R || [])]) this.x.free(t); this.S = this.R = null; this.had = false; }
  free() { this.clear(); for (const p of this.list) this.x.gl.deleteProgram(p.p); }
}
