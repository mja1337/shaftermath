// What a fight does to the place it happens in, on Ultra: light that runs over the floor and catches every brick, sparks that bounce off
// walls and light what they pass, metal that glows where it was hit, frost and cracks, and pieces that tumble and stay where they land.
// How each skill puts these together is in looks.js. All of it is only for looks: nothing here can be stood on, hit or walked into.
import { CAM } from './shaders.js';
import { lin, place } from './core.js';
import { LOOKS, ADDS } from './looks.js';

const { sin, cos, max, min, abs, floor, atan2, random: R } = Math, hyp = Math.hypot, rr = (a, b) => a + R() * (b - a), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), PX = 1 / 39.2;

/** The kinds of mark, as MARK_FS knows them. */
export const MARK = { glint: 0, hot: 1, wave: 2, crack: 3, frost: 4, volt: 5, ember: 6, scan: 7, pull: 8, fault: 9 };
/** The most there may be of each at once. The oldest make room. */
export const MOST = { marks: 72, sparks: 420, glints: 40, hot: 40, arcs: 26, loose: 90, rest: 130, ice: 90 };

// ---------- marks: drawn onto whatever surface is there, wall, floor or machine, not on a flat sheet above it ----------
const MARK_VS = `${CAM} layout(location=0) in vec4 iP; layout(location=1) in vec4 iC; layout(location=2) in vec4 iX; flat out vec4 fP; flat out vec4 fC; flat out vec4 fX;
void main(){ fP=iP; fC=iC; fX=iX; float R=iP.w; vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1); if(iX.x==1.&&iX.w>.5) R*=1.8; vec2 lo=vec2(-R),hi=vec2(R); if(iX.x>1.5){ lo=vec2(-R,-.5*R-.06); hi=vec2(R,.5*R+(iX.x>2.5&&iX.x<6.5||iX.x>8.5?.35:1.25)); }
  vec2 c=vec2(dot(iP.xyz,VR),dot(iP.xyz,VU))+mix(lo,hi,q); gl_Position=vec4((c-uCam.xy)*uCam.zw,0.,1.); }`;
const MARK_FS = `${CAM} uniform sampler2D g0,g1,g2,gz; uniform sampler3D uNoise; uniform vec2 uRes; flat in vec4 fP; flat in vec4 fC; flat in vec4 fX; out vec4 o;
float h11(float n){ return fract(sin(n*91.345+.7)*47453.545); }
vec3 ember(float T){ T=sat(T); return vec3(1.,.07+.6*T*T,.015+.42*T*T*T*T)*T*T; } // hot metal: dull red, then orange, then almost white
// how near a point is to one of n cracks that run outwards from the middle
float cracks(vec2 d,float n,float len,float seed){ float r=length(d); if(r>len) return 0.; float jag=(texture(uNoise,vec3(d*2.1,seed*3.)).y-.5)*.34*smoothstep(0.,.5,r),an=(atan(d.y,d.x)/6.2831853+.5)*n,s=floor(an),v=0.; for(float i=-1.;i<=1.;i++){ float k=mod(s+i+n,n),at=s+i+.5+(h11(k+seed*17.)-.5)*.7,far=len*(.5+.5*h11(k*3.1+seed)),bend=(texture(uNoise,vec3(d*.42,seed+k*.13)).x-.5)*.75*smoothstep(0.,.9,r); float w=.055*(1.-r/far)+.006,x=abs((an-at)*6.2831853/n*r+bend*r*.4+jag); if(r<far) v=max(v,smoothstep(w,w*.3,x)); } return v; }
void main(){ ivec2 ic=ivec2(gl_FragCoord.xy); float z=texelFetch(gz,ic,0).r; if(z>=.9999) discard; vec4 e=texelFetch(g2,ic,0); if(e.a<.004) discard;
  vec3 P=unproj(gl_FragCoord.xy/uRes*2.-1.,z),D=P-fP.xyz; int t=int(fX.x+.5); if(t==1&&fX.w>.5) D*=fX.w<1.5?vec3(.3,1.,1.):vec3(1.,.3,1.); float R=fP.w,r=length(D.xy)/R; /* a wall is not flat: a hit on one reaches a little way in */ if(t<2?dot(D,D)>R*R:r>1.) discard;
  vec4 a=texelFetch(g0,ic,0),b=texelFetch(g1,ic,0); b.z-=step(3.,b.z)*4.; vec3 N=deoct(b.xy),al=a.rgb*a.rgb,c=vec3(0); float metal=max(b.w,0.),cover=0.,k=fC.a,f=fX.y;
  if(t==0){ float d2=dot(D,D),w=sat(1.-d2/(R*R)); vec3 l=-D/sqrt(d2+1e-5); c=(al*(1.+metal)+.012)*fC.rgb*k*sat(dot(N,l)*.75+.25)*w*w/(d2*5.+.05); } // the light of one spark
  else if(t==1){ float d=length(D)/R,n=texture(uNoise,P*1.9+fX.z*7.).x,T=k*(1.-smoothstep(.1,1.,d+(n-.5)*.55)); c=ember(T)*vec3(1.2,.8,.5)*mix(.55,1.5,sat(metal*1.6))*3.; } // where something hit
  else if(t==2){ float n=texture(uNoise,vec3(P.xy*.45,fX.z)).x,d=r+(n-.5)*.09,x=d-f,g=x>0.?exp(-x*x*R*R*34.):exp(x*R*3.6)*(.42+.58*exp(x*R*7.)); vec2 u=D.xy/(r*R+1e-4); vec3 l=normalize(vec3(-u*x*R,.2)); g*=exp(-P.z*1.5); c=(al*(1.+metal*.6)+.006)*fC.rgb*k*g*sat(dot(N,l)*.85+.15)*13.; } // a sheet of light that runs outwards just above the floor
  else if(t==3||t==9){ float v,far; vec2 d=D.xy; if(t==3){ v=max(cracks(d,7.,R,fX.z),.7*cracks(d,12.,R*.55,fX.z+.37)); far=r; } else { vec2 u=vec2(cos(fX.w),sin(fX.w)); float s=dot(d,u),q=dot(d,vec2(-u.y,u.x)),n1=texture(uNoise,vec3(s*.32,fX.z,.3)).x-.5,n2=texture(uNoise,vec3(s*1.1,fX.z*3.,.6)).x-.5; far=s/R*.5+.5; float w=.15*sin(sat(far)*3.14159)*(.6+n2)+.012,m=abs(q-n1*.95-n2*.16); v=smoothstep(w,w*.45,m); float s2=fract(s*1.3+fX.z)-.5,b2=abs(m-abs(s2)*.9-.02); v=max(v,.75*smoothstep(.028,.008,b2)*step(m,.42)*step(.35,h11(floor(s*1.3+fX.z)))); }
    v*=smoothstep(f+.02,f-.05,far)*smoothstep(.14,.06,P.z); c=ember((t==3?max(0.,k*1.5-.62):k)*(.75+.5*texture(uNoise,vec3(P.xy*1.6,uTime*.2)).x))*fC.rgb*v*(t==3?1.9:2.4); cover=v*.9*(t==3?fX.w:1.)*min(1.,k*4.); }
  else if(t==4){ float an=atan(D.y,D.x),n=texture(uNoise,vec3(P.xy*.7,fX.z)).x,m=texture(uNoise,vec3(P.xy*2.1,P.z+fX.z)).y,d=r+(n-.5)*.42,in1=smoothstep(f,f-.16,d)*sat(1.15-P.z*1.1); float fern=texture(uNoise,vec3(vec2(cos(an),sin(an))*1.15,r*R*.3+fX.z)).y,g=smoothstep(.07,0.,abs(fern-.5))*.8+smoothstep(.05,0.,abs(m-.5))*.55; float x=(d-f)/.05,rim=exp(-x*x)*smoothstep(.98,.7,f); c=mix(fC.rgb,vec3(.8,.92,1.),.35)*k*(in1*(.05+.09*m+.3*g*(.35+.65*sat(N.z)))+rim*.3+in1*smoothstep(.8,.95,m*g+m*.45)*.35); cover=in1*k*(.5+.3*g); } // ice that grows over the floor and up the foot of a wall
  else if(t==5){ float an=atan(D.y,D.x),q=r*R; vec3 s=vec3(vec2(cos(an),sin(an))*1.3,q*.34+fX.z*5.); float n1=abs(texture(uNoise,s).x-.5),n2=abs(texture(uNoise,s*1.7+.37).y-.5),in1=smoothstep(1.,.45,r)*smoothstep(f+.03,f-.06,r); float v=smoothstep(.022+.02*(1.-r),0.,n1)+.6*smoothstep(.02,0.,n2)*smoothstep(.8,.3,r),h=smoothstep(.13,0.,n1)*.22; c=(fC.rgb*(v*1.25+h)+vec3(v*v*.3))*k*in1*exp(-P.z*2.2); } // branches of lightning that crawl over the ground
  else if(t==6){ vec2 e=mat2(.8,.6,-.6,.8)*P.xy; float n=texture(uNoise,vec3(P.xy*.31,fX.z)).x; vec3 a1=texture(uNoise,vec3(e*.83+n*.5,fX.z)).xyz,a2=texture(uNoise,vec3(e.yx*1.7+a1.xy*.4,fX.z*3.+uTime*.03)).xyz; float mask=smoothstep(1.,.35,r+(a1.z-.5)*.85+(n-.5)*.35)*smoothstep(.3,0.,P.z),v=smoothstep(.02+.075*k,0.,abs(a1.x-.5))+.7*smoothstep(.015+.06*k,0.,abs(a2.y-.5)),bed=smoothstep(.62-.2*k,.95,a2.x*.6+a1.y*.5)*k; c=ember(min(.72,mask*(v*(.3+.42*k)+bed*.7)))*fC.rgb*1.9; cover=mask*.68*min(1.,k*3.); } // scorched ground, still glowing here and there
  else if(t==7){ float x=(P.z-f*1.7)/.028,line=exp(-x*x)*step(.04,P.z),glow=exp(-abs(P.z-f*1.7)*7.)*.12; vec2 q=abs(fract(P.xy*5.)-.5); float grid=smoothstep(.44,.49,max(q.x,q.y))*step(P.z,.05)*smoothstep(1.,.2,r)*step(r,f*2.2+.1); c=fC.rgb*k*((line*1.5+glow)*smoothstep(1.,.8,r)+grid*.32*(1.-f)); } // a machine being put together from the feet up
  else { float an=atan(D.y,D.x),s=texture(uNoise,vec3(vec2(cos(an),sin(an))*2.3,r*R*.16+uTime*1.1)).x,x=r-f,g=x<0.?exp(-x*x*R*R*26.):exp(-x*R*3.)*.8; vec2 u=D.xy/(r*R+1e-4); vec3 l=normalize(vec3(-u*.8,.35)); c=((al+.008)*sat(dot(N,l)*.8+.2)*9.*g+vec3(.05)*g*smoothstep(.52,.72,s))*fC.rgb*k*exp(-P.z*1.4); } // everything is drawn inwards
  o=vec4(c*e.a,sat(cover)*e.a); }`;

const HOTS = new Set(['#ffd9a0', '#ffcf7a', '#ffe2a0', '#ffc46b', '#ffd27a', '#ffcf8a', '#ffd070', '#ffc07a', '#fff0b8', '#ffe08a']), kinds = new Map();
/** What a glowing bit is made of, told by its colour: hot metal cools from white to red, ice glints, lightning jumps about, slime drips and light just fades. */
export function kindOf(color) {
  let k = kinds.get(color); if (k) return k; const [r, g, b] = lin(color); k = HOTS.has(color) || (r > b * 2.2 && r > g * 1.1) ? 'hot' : g > b * 2 && g > r * 0.9 ? 'slime' : b > 0.8 && g > 0.7 && r > 0.3 ? 'ice' : b > g * 1.25 && b > 0.55 ? 'volt' : 'mote'; kinds.set(color, k); return k;
}
/** The colour of metal at a heat from 0 to 1. The same as ember() above. */
const heat = (T) => [T * T, (0.07 + 0.6 * T * T) * T * T, (0.015 + 0.42 * T ** 4) * T * T];

/** A path with one big bounce and a small one. Returns how far along it is, 0 to 1, and how high, for a throw of height 1. */
const hops = (u) => { const a = u < 0.55, q = a ? u / 0.55 : (u - 0.55) / 0.45; return [a ? q * 0.78 : 0.78 + q * 0.22, 4 * q * (1 - q) * (a ? 1 : 0.2)]; };
/** Where a bit the game has knocked loose is, on its way from what it came off to where it will lie. b: one of the level's bits. */
export function thrown(b, s, since) {
  const len = 0.5 + b.v * 0.5, u = min(1, since / len), [k, h] = hops(u), spin = (1 - u) * (6 + b.v * 9); return place(b.from[0] + (b.x - b.from[0]) * k, b.from[1] + (b.y - b.from[1]) * k, h * (0.35 + b.v * 0.5) + (1 - k) * 0.3, spin, b.a, spin * 0.6, s);
}
/** The same for a piece of scenery that has just broken: from where it stood down to its place in the heap. */
export function tumble(o, a, x, y, z, s, since) {
  const v = (((a * 7.3) % 1) + 1) % 1, u = min(1, since / (0.55 + v * 0.6)), [k, h] = hops(u), spin = (1 - u) * (4 + v * 7); return place(o.x + (x - o.x) * (0.25 + k * 0.75), o.y + (y - o.y) * (0.25 + k * 0.75), z + h * (0.2 + v * 0.45) + (1 - u) ** 2 * (0.25 + v * 0.5), spin, a, spin * 0.5, s);
}

export class Fights {
  constructor(x, vao) { this.x = x; this.vao = vao; this.mark1 = x.program(MARK_VS, MARK_FS); this.list = [this.mark1]; this.buf = new Float32Array(12 * 200); this.rest = new WeakMap(); this.reset(); }
  get ready() { const { gl, par } = this.x; return (this.built ||= this.list.every((p) => p.u || !par || gl.getProgramParameter(p.p, par.COMPLETION_STATUS_KHR))); }
  reset() { this.marks = []; this.bits = []; this.arcs = []; this.loose = []; this.ice = []; this.live = new Set(); this.L = null; this.beat = 0; }
  free() { const { gl } = this.x; for (const p of this.list) gl.deleteProgram(p.p); }

  // ---------- what looks.js builds with ----------
  /** o: life, how long it stays. from and to: how far it has spread at the start and the end, 0 to 1. fast: how quickly it gets there. dir: which way it runs. m: a monster it sticks to. */
  mark(kind, x, y, z, r, c, a, o = {}) { const M = this.marks, m = { kind: MARK[kind], x, y, z, r, c, a, t: 0, life: 0.5, from: 0, to: 1, fast: 3, fade: 1, seed: R(), dir: 0, ...o }; if (m.kind === 1 && M.filter((q) => q.kind === 1).length >= MOST.hot) M.splice(M.findIndex((q) => q.kind === 1), 1); else if (M.length >= MOST.marks) M.shift(); M.push(m); return m; }
  /** n sparks. dir and spread aim them, v is how fast they go outwards and up how fast they rise. lit: the share of them that light what they pass. */
  spray(x, y, z, n, kind, c, o = {}) {
    const { dir, spread = 1, v = [1.5, 4], up = [0.8, 3], life = [0.35, 0.9], size = 1, g = 9, lit = 0.35, heat: h = 1 } = o, N = Math.round(n * (this.fx.amount || 1)); for (let i = 0; i < N; i++) { if (this.bits.length >= MOST.sparks) return; const a = dir === undefined ? R() * 6.283 : dir + (R() + R() - 1) * spread, s = rr(...v); this.bits.push({ x, y, z, vx: cos(a) * s, vy: sin(a) * s, vz: rr(...up), g, t: 0, life: rr(...life), kind, c, size: size * rr(0.7, 1.25), lit: R() < lit, h: h * rr(0.8, 1.05), s: R() }); }
  }
  /** Bits of stone or scrap that fly, tumble and stay where they come to rest. hot: how much they glow at first. */
  throw(x, y, z, n, name, s, o = {}) { const { v = [1, 3], up = [1.5, 4], dir, spread = 1, hot = 0, tint, out = 0 } = o; for (let i = 0; i < n; i++) { if (this.loose.length >= MOST.loose) return; const a = dir === undefined ? R() * 6.283 : dir + (R() - 0.5) * 2 * spread, q = rr(...v), d = out * R(); this.loose.push({ name: Array.isArray(name) ? name[i % name.length] : name, x: x + cos(a) * d, y: y + sin(a) * d, z, vx: cos(a) * q, vy: sin(a) * q, vz: rr(...up), a: [R() * 6.28, R() * 6.28, R() * 6.28], w: [rr(-14, 14), rr(-9, 9), rr(-14, 14)], s: rr(...s), t: 0, hot, tint }); } }
  /** Lightning from one place to another that keeps changing its path for a while. side: how many branches come off it. */
  arc(x0, y0, z0, x1, y1, z1, c, o = {}) { if (this.arcs.length >= MOST.arcs) this.arcs.shift(); this.arcs.push({ p: [x0, y0, z0, x1, y1, z1], c, t: 0, life: 0.2, w: 0.012, jag: 0.1, a: 1.3, side: 0, seed: R() * 99, ...o }); }
  arcsRound(x, y, z, n, r, c, o = {}) { for (let i = 0; i < n; i++) { const a = R() * 6.283, d = r * rr(0.45, 1); this.arc(x, y, z, x + cos(a) * d, y + sin(a) * d, o.high ? z + rr(-0.3, 0.6) : 0.03, c, { life: rr(0.1, 0.3), ...o }); } }
  /** Dust that rolls outwards along the floor, like a curtain, and not a disc. */
  dust(x, y, r, n, c, o = {}) { const N = n * this.fx.amount; for (let i = 0; i < N; i++) { const a = ((i + R()) / N) * 6.283, v = r * rr(1.9, 2.9) * (o.v || 1), d = o.out || 0.25; this.fx.part({ x: x + cos(a) * d, y: y + sin(a) * d, z: rr(0.05, 0.16), vx: cos(a) * v, vy: sin(a) * v, vz: rr(0.15, 0.7) * (o.up || 1), drag: 3.4, r0: rr(0.09, 0.17), r1: rr(0.32, 0.58) * (o.size || 1), life: rr(0.7, 1.5), c, a: o.a || 0.36, lit: 1, noise: 0.6 }); } }
  /** A wave of light over the floor, and the bump in the air that goes with it. */
  wave(x, y, r, c, a = 1, life = 0.42, bend = 0.6) { this.mark('wave', x, y, 0, r * 1.12, c, a, { life, from: 0.05, to: 0.95 }); if (bend) this.bend(x, y, r, bend); }
  bend(x, y, r, k = 1) { const { fx } = this; fx.puff(x, y, min(2.6, r * 0.7), 5 * k, 0.2); fx.shocks.push({ x, y, r, t: 0, k }); if (fx.shocks.length > 4) fx.shocks.shift(); }
  flash(x, y, z, r, c, k, life = 0.22) { this.glows ||= []; if (this.glows.length > 14) this.glows.shift(); this.glows.push({ x, y, z, r, c, k, t: 0, life }); }
  /** A blast with a body: a white heart, lobes of fire that roll up and outwards in a dome, black smoke that follows, and hot bits that fly on. */
  blast(x, y, r, o = {}) {
    const { fx } = this, k = fx.amount, { tint = [1, 0.2, 0.03], up = 1, smoke = 1, sparks = 1, scorch = 1.6 + r * 0.7 } = o, B = 6 + r * 6; fx.folk?.burn(x, y, r * 1.1, 0.55);
    fx.part({ x, y, z: 0.25, vz: 0.6, r0: r * 0.16, r1: r * 0.3, life: 0.1, c: [1, 0.78, 0.46], a: 1.5, soft: 0.5 });
    for (let i = 0; i < B * k * 1.7; i++) { const a = R() * 6.283, e = Math.asin(R() ** 0.7), v = r * rr(1.5, 3.4), h = cos(e), u = R(), soot = i % 5 > 2; fx.part({ x: x + cos(a) * r * 0.12, y: y + sin(a) * r * 0.12, z: 0.14 + u * 0.2, vx: cos(a) * h * v, vy: sin(a) * h * v, vz: (sin(e) * v * 0.62 + 0.4) * up, drag: 5.2, r0: r * rr(0.07, 0.12), r1: r * rr(0.17, 0.3), life: rr(0.24, 0.55), c: soot ? [0.2, 0.05, 0.012] : [1, 0.3 * u + tint[1], 0.07 * u + tint[2]], c1: soot ? [0.03, 0.015, 0.01] : [tint[0] * 0.34, tint[1] * 0.12, 0], a: soot ? 1.3 : rr(0.55, 1.05), noise: rr(0.6, 0.82), wait: soot ? rr(0.01, 0.06) : 0 }); }
    for (let i = 0; i < (6 + r * 5) * k * smoke; i++) { const a = R() * 6.283, v = r * rr(0.4, 1.7); fx.part({ x: x + cos(a) * r * 0.25, y: y + sin(a) * r * 0.25, z: rr(0.2, 0.6), vx: cos(a) * v, vy: sin(a) * v, vz: rr(0.6, 1.7) * up, drag: 2.1, r0: r * 0.14, r1: r * rr(0.34, 0.52), life: rr(0.8, 1.9), c: o.dirt || [0.06, 0.052, 0.047], a: 0.46, noise: 0.62, lit: 1, wait: rr(0.05, 0.16) }); }
    this.spray(x, y, 0.2, (12 + r * 8) * sparks, 'hot', null, { v: [r * 1.2, r * 3.4], up: [1.2, 5.2], life: [0.5, 1.3], lit: 0.4 });
    for (let i = 0; i < 9 * sparks * k; i++) { const a = R() * 6.283, v = r * rr(5, 9); fx.part({ x, y, z: 0.3, vx: cos(a) * v, vy: sin(a) * v, vz: rr(0.4, 3), drag: 5, r0: 0.014, life: rr(0.1, 0.22), c: [1, 0.6, 0.28], a: 1.9, streak: 0.024 }); } // shrapnel, too quick to follow
    this.mark('ember', x, y, 0, r * 0.8, [1, 1, 1], 1, { life: scorch, from: 1, fade: 1.4 }); this.wave(x, y, r * 1.35, [1, 0.5, 0.2], 0.6, 0.36, o.bend ?? 1); this.flash(x + 0.1, y + 0.1, 0.8, r * 3, [1, 0.42, 0.13], 12 + r * 5, 0.34); this.haze(x, y, 0.4, r * 0.5, 0.9);
  }
  /** Hot air that hangs about for a moment. */
  haze(x, y, z, r, life) { this.hazes ||= []; if (this.hazes.length > 7) this.hazes.shift(); this.hazes.push({ x, y, z, r, t: 0, life }); }
  /** Splinters of ice that shoot up out of the floor, stand a moment and drop back. wait: how long before each comes. */
  spike(x, y, s, o = {}) { if (this.ice.length < MOST.ice) this.ice.push({ x, y, s, a: o.dir ?? R() * 6.28, lean: o.lean ?? rr(-0.3, 0.3), roll: rr(-0.3, 0.3), slim: rr(0.55, 1.05), tall: rr(0.7, 1.6), t: -(o.wait || 0), life: o.life || rr(0.7, 1.1) }); }

  // ---------- every frame ----------
  /** Takes over an effect of the game, or leaves it to effects.js (false). f._gl is set once it has been seen. */
  take(f, fresh, k, c) {
    const look = LOOKS[f.as];
    if (f.k === 'p') { if (fresh && look) look(this, f, c); if (!f.glow) return false; if (fresh) { const kind = kindOf(f.color); if (this.bits.length < MOST.sparks) this.bits.push({ x: f.x, y: f.y, z: f.z * PX + 0.03, vx: f.vx * 1.15, vy: f.vy * 1.15, vz: f.vz * PX * 1.35, g: f.g * PX * 1.5, t: 0, life: f.life * 1.35, kind, c, size: clamp(f.size / 2.4, 0.7, 1.5), lit: R() < 0.22, h: 0.95, s: R() }); } return true; }
    if (look) { if (fresh) look(this, f, c); return !ADDS.has(f.as); }
    if (f.k === 'ring' && f.thick && f.as !== 'tell') { if (fresh) LOOKS.wave(this, f, c); return true; }
    if (f.k === 'flash' && f.as === 'lit') { this.fx.light(f.x + 0.15, f.y + 0.15, 0.7, max(2.2, f.r * 2.2), c, (1 - k) * (3 + f.r * 2.2), 0.7); return true; }
    return false;
  }
  /** A shot has ended here. What it leaves depends on what it was, and on what it hit. */
  impact(b, L) {
    const v = hyp(b.vx, b.vy) || 1, ux = b.vx / v, uy = b.vy / v, z = (b.z + (b.h || 0)) * PX + 0.1, open = (x, y) => L.tiles[(y | 0) * L.w + (x | 0)]; let x = b.x, y = b.y, nx = -ux, ny = -uy, m = null, wall = false;
    if (!open(x, y)) { wall = true; for (let i = 0; i < 12 && !open(x, y); i++) { x -= ux * 0.05; y -= uy * 0.05; } const sx = !open(x + ux * 0.07, y), sy = !open(x, y + uy * 0.07); nx = sx || !sy ? -Math.sign(ux) : 0; ny = sy && !sx ? -Math.sign(uy) : 0; if (nx) x = nx > 0 ? floor(x) : Math.ceil(x); else y = ny > 0 ? floor(y) : Math.ceil(y); }
    else { m = L.mons.find((q) => hyp(q.x - x, q.y - y) < q.r + b.r + 0.25); if (!m && b.life > -0.5 && b._left > 0.05) { const o = L.objs.find((q) => !q.gone && hyp(q.x - x, q.y - y) < 0.75); if (!o) return; } else if (!m) return; x -= ux * 0.1; y -= uy * 0.1; }
    const back = atan2(ny, nx), away = wall ? atan2(uy - 2 * (ux * nx + uy * ny) * ny, ux - 2 * (ux * nx + uy * ny) * nx) : back, metal = !m || m.def.machine, side = wall ? (nx ? 1 : 2) : 0, big = clamp(b.r / 0.2, 1, 2);
    if (b.look === 'bullet' || !b.look) { if (!metal) return; this.spray(x + nx * 0.03, y + ny * 0.03, z, wall ? 4 : 5, 'hot', null, { dir: away, spread: 0.8, v: [1.5, 5], up: [0.2, 2.6], life: [0.25, 0.7], lit: 0.5 }); this.hit(x, y, z, 0.11 * big, 1, 1.9, m, side); if (wall) this.fx.part({ x: x + nx * 0.06, y: y + ny * 0.06, z, vx: nx * 0.7, vy: ny * 0.7, vz: 0.25, drag: 2.5, r0: 0.04, r1: 0.2, life: 0.7, c: [0.2, 0.18, 0.16], a: 0.34, lit: 1, noise: 0.55 }); }
    else if (b.look === 'fire') { this.fx.folk?.burn(x, y, 0.6, 0.3); this.hit(x, y, z, 0.24 * big, 0.9, 2.2, m, side); this.haze(x, y, z, 0.3 * big, 0.5); }
    else if (b.look === 'ice') { this.mark('frost', x, y, 0, 0.42 * big, [0.5, 0.82, 1], 0.85, { life: 1.9, fast: 7, fade: 1.6 }); this.spray(x, y, z, 5, 'ice', [0.7, 0.92, 1], { dir: away, spread: 1.1, v: [0.8, 3.2], up: [0.3, 2.2], life: [0.4, 0.9], lit: 0 }); }
    else if (b.look === 'spark') { this.mark('volt', x, y, 0, 0.7, lin(b.color), 0.9, { life: 0.26, fast: 6 }); this.arcsRound(x, y, z, 2, 0.45, lin(b.color), { life: 0.16, w: 0.008 }); if (metal) this.hit(x, y, z, 0.07, 0.7, 0.9, m, side); }
    else if (b.look === 'bolt') { this.arcsRound(x, y, z, 2, 0.3, lin(b.color), { life: 0.12, w: 0.008, high: 1 }); if (metal) this.hit(x, y, z, 0.08, 0.8, 1, m, side); }
  }
  /** A glowing spot that cools. On a machine it goes along with it. side: 1 or 2 for a wall that faces along x or y. */
  hit(x, y, z, r, h, life, m, side = 0) { const o = { life, from: 1, fade: 0.8, dir: side }; if (m) Object.assign(o, { m, dx: (x - m.x) * cos(m.face) + (y - m.y) * sin(m.face), dy: -(x - m.x) * sin(m.face) + (y - m.y) * cos(m.face) }); this.mark('hot', x, y, z, r, [1, 1, 1], h, o); }

  update(G, dt, seen) {
    const L = G.level, { fx } = this; if (this.L !== L) { const keep = this.rest; this.reset(); this.rest = keep; this.L = L; } this.beat += dt;
    const now = new Set(); for (const b of L.projs) if (!b.lob && b.look !== 'memo' && b.look !== 'anchor' && b.look !== 'steam') { now.add(b); b._left = b.life; } for (const b of this.live) if (!now.has(b) && (b._left > dt * 1.5 || b.life === 0) && seen(b, 1)) this.impact(b, L); this.live = now;
    const solid = (x, y) => { const i = (y | 0) * L.w + (x | 0); return L.tiles[i] === 0; }, P = this.bits; let j = 0, g = 0; this.pool = [];
    for (let i = 0; i < P.length; i++) { const p = P[i]; p.t += dt; if (p.t >= p.life) continue; P[j++] = p; const volt = p.kind === 'volt'; if (volt && R() < dt * 26) { const a = R() * 6.283, v = hyp(p.vx, p.vy); p.vx = cos(a) * v; p.vy = sin(a) * v; } p.vz -= p.g * dt * (volt ? 0.5 : p.kind === 'mote' ? 0.35 : 1); const X = p.x + p.vx * dt, Y = p.y + p.vy * dt;
      if (p.z < 1.5 && solid(X, Y)) { if (solid(X, p.y)) p.vx *= -0.55; if (solid(p.x, Y)) p.vy *= -0.55; } else { p.x = X; p.y = Y; } p.z += p.vz * dt; if (p.z < 0.015) { p.z = 0.015; const live = p.kind === 'hot' ? 0.46 : p.kind === 'ice' ? 0.34 : p.kind === 'slime' ? 0 : 0.3; p.vz = abs(p.vz) < 0.35 ? 0 : -p.vz * live; const f = live ? 0.72 : 0.1; p.vx *= f; p.vy *= f; }
      const k = p.t / p.life, r = 0.0105 * p.size, s = 0.013; if (p.kind === 'hot') { const T = p.h * (1 - k * 0.72), c = heat(min(1, T * 1.08)); fx.splat(p.x, p.y, p.z, r, c, 3.6 * (1 - k ** 4), { ax: p.vx * s, ay: p.vy * s, az: p.vz * s, soft: 0.08 }); if (p.lit && g < MOST.glints) { g++; this.pool.push([p.x, p.y, p.z + 0.03, 0.72, c[0] * 0.9, c[1], c[2], 0.34, 0, 0, 0, 0]); } }
      else if (p.kind === 'ice') { const tw = 0.5 + 0.5 * sin(p.t * 41 + p.s * 40); fx.splat(p.x, p.y, p.z, r * 1.15, [0.62, 0.86, 1], (0.55 + 2.2 * tw ** 6) * (1 - k * k), { ax: p.vx * 0.006, ay: p.vy * 0.006, az: p.vz * 0.006, soft: 0.08 }); }
      else if (p.kind === 'slime') fx.splat(p.x, p.y, p.z, r * 1.7, p.c, 1.3 * (1 - k * k), { ax: p.vx * 0.012, ay: p.vy * 0.012, az: p.vz * 0.012, soft: 0.1 });
      else { const a = (volt ? 2.6 : 2) * (1 - k * k); fx.splat(p.x, p.y, p.z, r, [p.c[0] * 0.8 + 0.2, p.c[1] * 0.8 + 0.2, p.c[2] * 0.8 + 0.2], a, { ax: p.vx * s, ay: p.vy * s, az: p.vz * s, soft: 0.08 }); if (p.lit && g < MOST.glints) { g++; this.pool.push([p.x, p.y, p.z + 0.03, 0.62, ...p.c, 0.2 * (1 - k), 0, 0, 0, 0]); } } }
    P.length = j;
    this.arcs = this.arcs.filter((a) => { a.t += dt; if (a.t >= a.life) return false; if (a.wait > 0) { a.wait -= dt; a.t = 0; return true; } const k = 1 - a.t / a.life, s = a.seed + floor(a.t * 34) * 7.3, q = a.p; fx.bolt(...q, a.c, a.w * (0.5 + 0.5 * k), s, a.jag, a.a * k ** 0.6); for (let i = 0; i < a.side; i++) { const u = 0.2 + 0.7 * ((s * (i + 1) * 0.317) % 1), x = q[0] + (q[3] - q[0]) * u, y = q[1] + (q[4] - q[1]) * u, z = q[2] + (q[5] - q[2]) * u, w = s * (i + 2) * 1.7; fx.bolt(x, y, z, x + sin(w) * 0.55, y + cos(w * 1.3) * 0.55, i % 2 ? 0.03 : max(0.03, z + sin(w * 2.1) * 0.4), a.c, a.w * 0.5, s + i, a.jag * 0.7, a.a * k * 0.7); } return true; });
    for (const q of (this.glows ||= [])) { q.t += dt; const k = max(0, 1 - q.t / q.life); fx.light(q.x, q.y, q.z, q.r, q.c, q.k * k * k, 0.7); } this.glows = this.glows.filter((q) => q.t < q.life);
    for (const q of (this.hazes ||= [])) { q.t += dt; const k = max(0, 1 - q.t / q.life); fx.hot(q.x, q.y, q.z + q.t * 0.6, q.r * (0.5 + 0.5 * k) * min(1, k * 3) + 0.01); } this.hazes = this.hazes.filter((q) => q.t < q.life);
    const M = this.marks; j = 0; for (let i = 0; i < M.length; i++) { const m = M[i]; if (m.wait > 0) { m.wait -= dt; M[j++] = m; continue; } m.t += dt; if (m.t >= m.life || (m.m && m.m.life <= 0)) continue; M[j++] = m; if (m.m) { const f = m.m.face, C = cos(f), S = sin(f); m.x = m.m.x + m.dx * C - m.dy * S; m.y = m.m.y + m.dx * S + m.dy * C; } } M.length = j;
    this.fly(L, dt);
  }
  /** Loose pieces fall, bounce, roll over and lie still. What has come to rest belongs to that floor. */
  fly(L, dt) {
    let rest = this.rest.get(L); if (!rest) this.rest.set(L, rest = []); const solid = (x, y) => !L.tiles[(y | 0) * L.w + (x | 0)];
    this.loose = this.loose.filter((q) => { q.t += dt; q.vz -= 11 * dt; const X = q.x + q.vx * dt, Y = q.y + q.vy * dt; if (solid(X, Y)) { if (solid(X, q.y)) q.vx *= -0.4; if (solid(q.x, Y)) q.vy *= -0.4; } else { q.x = X; q.y = Y; } q.z += q.vz * dt; for (let i = 0; i < 3; i++) q.a[i] += q.w[i] * dt;
      if (q.z < 0) { q.z = 0; if (abs(q.vz) > 1) { q.vz *= -0.32; q.vx *= 0.6; q.vy *= 0.6; q.w = q.w.map((v) => v * 0.55); if (R() < 0.4) this.fx.part({ x: q.x, y: q.y, z: 0.03, vz: 0.15, r0: 0.03, r1: 0.12, life: 0.5, c: [0.2, 0.18, 0.15], a: 0.25, lit: 1, noise: 0.5 }); } else { q.vz = 0; q.vx *= 0.8; q.vy *= 0.8; q.a[0] *= 0.7; q.a[2] *= 0.7; q.w = [0, q.w[1] * 0.8, 0]; if (hyp(q.vx, q.vy) < 0.05) { rest.push(q); if (rest.length > MOST.rest) rest.shift(); return false; } } } return q.t < 6; });
    this.ice = this.ice.filter((q) => (q.t += dt) < q.life); this.still = rest;
  }
  /** Puts the solid pieces into the scene. put: the renderer's own. */
  models(put, near, dt) {
    const one = (q) => { const h = max(0, 1 - q.t / 1.6) * q.hot, rim = h > 0.02 ? heat(h).map((v) => v * 2.2) : null; put(q, `${q.name}~`, place(q.x, q.y, q.z + q.s * 0.02, q.a[0], q.a[1], q.a[2], q.s), q.tint || [1, 1, 1], [1, 1, 1], 0.3, 0, rim); }; for (const q of this.loose) one(q); for (const q of this.still || []) if (near(q, 0)) { if (q.hot) q.t += dt; one(q); }
    for (const q of this.ice) if (q.t > 0) { const up = min(1, q.t / 0.07), out = max(0, (q.t - q.life * 0.7) / (q.life * 0.3)), h = up * (1 - out * out); const M = place(q.x, q.y, -0.02 - 0.34 * q.s * q.tall * (1 - h), q.lean, q.a, q.roll, q.s * (0.55 + 0.45 * up)); for (const i of [0, 4, 8]) { M[i] *= q.slim; M[i + 1] *= q.slim; M[i + 2] *= q.tall; } put(q, 'crystalS~', M, [0.45, 0.62, 0.72], [0.35, 0.72, 1], 0.32); }
  }
  /** Fills in and draws every mark. They come before the warnings, so none of them can hide one. */
  draw(cam, G4, noise, res, quads, near) {
    const D = this.buf; let n = 0; const add = (...v) => { if (n < 200) D.set(v, 12 * n++); }; for (const m of this.marks) { if (m.wait > 0 || !near(m, m.r)) continue; const k = m.t / m.life, f = m.from + (m.to - m.from) * (1 - (1 - min(1, k)) ** m.fast), a = m.kind === 1 ? m.a * (1 - k) ** m.fade : m.a * (1 - k) ** m.fade; add(m.x, m.y, m.z, m.r, ...m.c, a, m.kind, f, m.seed, m.dir); } for (const g of this.pool || []) add(...g); if (!n) return;
    this.x.use(this.mark1, { ...cam, ...G4, uNoise: noise, uRes: res }); quads(this.vao, D.subarray(0, n * 12), n);
  }
}
