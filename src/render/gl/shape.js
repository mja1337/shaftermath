// Ultra only, and only down the mine: floors and walls with real depth, and something to see beyond them.
// The camera never turns, so what a rough surface hides from it never changes either. That is worked out once for each surface, when a zone is first drawn:
// for every spot, follow the line of sight down until it meets the stone, and keep what it meets. Drawing it afterwards costs no more than a flat picture.
import { TRI } from './bake.js';
import { FLOOR_VS, FLOOR_FS, WALL_VS, WALL_FS, JOIN_FS } from './shaders.js';
import { TEX as T } from './sculpt.js';

/** How deep each surface is, in tiles, between its lowest and its highest point, and at what height it lies level with the floor or wall it is on. */
const FLOORS = { [T.rock]: [0.26, 0.45], [T.gravel]: [0.12, 0.5], [T.plate]: [0.1, 0.6], [T.grate]: [0.055, 0.62], [T.hive]: [0.22, 0.5], [T.dust]: [0.12, 0.55], [T.tile]: [0.13, 0.62], [T.paver]: [0.17, 0.58], [T.weed]: [0.2, 0.5], [T.carpet]: [0.07, 0.55], [T.lino]: [0.08, 0.55], [T.parquet]: [0.08, 0.58], [T.street]: [0.2, 0.56], [T.mud]: [0.22, 0.42], [T.concrete]: [0.12, 0.56] };
const WALLS = { [T.panel]: [0.12, 0.6], [T.wood]: [0.11, 0.55], [T.glaze]: [0.12, 0.6], [T.brick]: [0.17, 0.56], [T.plaster]: [0.05, 0.56], [T.panelling]: [0.11, 0.6], [T.tin]: [0.18, 0.6], [T.concrete]: [0.13, 0.56] };
const NO = [1, 1, 0, 0];
/** What each zone is made of. lay: its four kinds of floor. cell: how the pieces of each kind are laid (across, down, shifted every other row) and from what point on they come loose, 0 for never. crack: how cracked it all is.
    pipes: the colour of what runs under a grating. wet: whether there is water down there. far: which picture lies below, its size, how much of it is seen, and how fast it moves against the floor. */
export const PLACES = {
  slum: { lay: [T.mud, T.plate, T.hive, T.street], walls: [T.tin, T.wood, T.panel], cell: [NO, NO, NO, NO], crack: 0.7, pipes: [0.3, 0.17, 0.09], wet: 0.4, far: [0, 2.1, 0.36, 0.55] },
  water: { lay: [T.paver, T.plate, T.weed, T.tile], walls: [T.glaze, T.brick], cell: [[2, 4, 1, 0.735], NO, NO, [3, 3, 0, 0.71]], crack: 1, pipes: [0.13, 0.25, 0.2], wet: 1, far: [1, 2, 0.34, 0.55] },
  office: { lay: [T.rock, T.parquet, T.carpet, T.lino], walls: [T.plaster, T.panelling], cell: [NO, NO, [2, 2, 0, 0.73], [2, 2, 0, 0.72]], crack: 0.5, pipes: [0.2, 0.2, 0.2], wet: 0, far: [2, 2, 0.5, 0.55] },
  seam: { lay: [T.rock, T.plate, T.hive, T.dust], walls: [T.concrete, T.panel, T.brick], cell: [NO, NO, NO, NO], crack: 0.6, pipes: [0.24, 0.13, 0.07], wet: 0.6, far: [3, 1.9, 0.46, 0.55] },
  kettle: { lay: [T.concrete, T.grate, T.tile, T.plate], walls: [T.glaze, T.concrete], cell: [NO, NO, NO, NO], crack: 0, pipes: [0.5, 0.24, 0.11], wet: 0, far: [4, 1.8, 0.36, 0.55] },
};
export const placeOf = (L) => (L.town || L.arena ? null : L.slum ? 'slum' : L.zone === 1 ? 'water' : L.zone === 2 ? 'office' : L.zone === 4 ? 'kettle' : 'seam');
/** Every surface a place needs worked out: [which, seen on a wall?]. */
export function layersOf(place) { const p = PLACES[place], floor = [...new Set([...p.lay, T.plate, T.grate, T.gravel])]; return [...floor.map((l) => [l, false]), ...p.walls.map((l) => [l, true])]; }

const CARVE_FS = `in vec2 uv; uniform sampler2DArray uAlb,uNrm; uniform vec4 uHow; uniform float uDeep; layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; // uHow: how far the picture shifts from the highest point to the lowest, what lies level, which layer. uDeep: that depth in repeats of the picture
// A grating is laid anew, from flat bars on edge with rods across them, so that there is more hole than steel. Each plate has a frame
float H(vec2 u){ if(uHow.w!=3.) return textureLod(uAlb,vec3(u,uHow.w),0.).a; vec2 p=fract(u*2.)-.5; float f=max(abs(p.x),abs(p.y)); if(f>.485) return .3; if(f>.435) return .62; float bar=abs(fract(p.y*6.)-.5),rod=abs(fract(p.x*3.+.5)-.5); return bar<.105?.62:rod<.035?.5:0.; }
void main(){
  float h=1.,st=1./80.; vec2 u=uv; for(int i=0;i<80;i++){ u=uv+uHow.xy*(uHow.z-h); if(H(u)>=h) break; h-=st; } float a=h,b=h+st; for(int i=0;i<6;i++){ h=(a+b)*.5; u=uv+uHow.xy*(uHow.z-h); if(H(u)>=h) a=h; else b=h; }
  vec4 c=textureLod(uAlb,vec3(u,uHow.w),0.),n=textureLod(uNrm,vec3(u,uHow.w),0.); float shut=0.,edge=0.; for(int i=0;i<16;i++){ float t=float(i)*2.39996,r=(i&1)==0?.006:.017; float d=(H(u+vec2(cos(t),sin(t))*r)-c.a)*uDeep; shut+=clamp(d/r,0.,3.); edge+=clamp(-d/r,0.,1.); }
  float ao=1./(1.+shut*.16); c.rgb*=mix(.42,1.,ao)*(1.+.2*smoothstep(.1,.45,edge/16.)*ao); // dark in the joints, and rubbed pale along the edges
  if(uHow.w==3.){ float g=H(u); vec4 s=textureLod(uAlb,vec3(uv,14.),0.),r=textureLod(uAlb,vec3(uv*2.,13.),0.); float rust=smoothstep(.5,.75,r.a); c=vec4(mix(s.rgb*.56,r.rgb*.46,rust)*(h>.56?1.:.55),g); n=vec4(.5,h>.56?.5:.78,mix(.5,.85,rust),mix(.6,.15,rust)); if(g<.1) c=vec4(0); }
  oA=vec4(min(c.rgb,1.),c.a); oN=n; }`;
// Out of focus, as anything that far down would be
const SOFT_FS = `in vec2 uv; uniform sampler2D uRaw; out vec4 o; void main(){ vec4 s=vec4(0); float w=0.; for(int i=0;i<40;i++){ float r=sqrt((float(i)+.5)/40.)*4.6,t=float(i)*2.39996,k=exp(-r*r*.09); vec4 c=textureLod(uRaw,uv+vec2(cos(t),sin(t))*r/vec2(2048.,1024.),0.); s+=vec4(c.rgb*c.rgb,c.a)*k; w+=k; } s/=w; o=vec4(sqrt(s.rgb),s.a); }`;

// A place far below, drawn once for each zone, that repeats without a seam. Nothing in it says anything about the floor you are on.
const FAR_FS = `in vec2 uv; uniform float uKind; uniform vec2 uPart; out vec4 o;
const vec3 VR=vec3(.70710678,-.70710678,0.),VU=vec3(-.35355339,-.35355339,.8660254),VC=vec3(.61237244,.61237244,.5); const float C=4.;
float h3(vec3 p){ uvec3 q=uvec3(ivec3(p)+4096); q=q*1664525u+1013904223u; q.x+=q.y*q.z; q.y+=q.z*q.x; q.z+=q.x*q.y; q^=q>>16u; q.x+=q.y*q.z; q.y+=q.z*q.x; q.z+=q.x*q.y; return float(q.x>>8u)/16777216.; }
vec2 same(vec2 c,float m){ float u=mod(c.x+c.y,2.*m),v=mod(c.x-c.y,2.*m); return vec2(floor((u+v)*.5),floor((u-v)*.5)); } // cells that are one and the same where the picture repeats
float rnd(vec2 c,float s){ return h3(vec3(same(c,8.),s+uKind*31.)); }
float run(vec2 c,float s){ vec2 r=same(c,8.); return h3(vec3(floor(r.x/3.),r.y,s+uKind*31.)); } float run2(vec2 c,float s){ vec2 r=same(c,8.); return h3(vec3(r.x,floor(r.y/3.),s+uKind*31.)); }
float bump(vec2 p,float per){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float m=per*8.,a=h3(vec3(same(i,m),9.)),b=h3(vec3(same(i+vec2(1,0),m),9.)),c=h3(vec3(same(i+vec2(0,1),m),9.)),d=h3(vec3(same(i+1.,m),9.)); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
float box(vec3 p,vec3 b){ vec3 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.); }
vec4 best; void put(float d,float m,float g){ if(d<best.x) best=vec4(d,m,g,0.); } // m: 0 stone, 1 steel, 2 wood, 3 water, 4 copper, 5 a wall with windows, 6 falling water, 7 a lamp
vec3 lampAt(vec2 c){ return vec3((c+.5)*C+(vec2(rnd(c,40.),rnd(c,41.))-.5)*(uKind>1.5&&uKind<2.5?0.:2.4),uKind<.5?-5.-6.*rnd(c,42.):uKind<1.5?-4.-3.5*rnd(c,42.):uKind<2.5?-6.4:-3.5-4.*rnd(c,42.)); }
float lampOn(vec2 c){ return step(uKind<.5?.42:uKind<1.5?.66:uKind<2.5?.8:.6,rnd(c,43.)); }
vec3 lampHue(vec2 c){ float k=rnd(c,44.); return uKind<.5?(k<.6?vec3(1.,.5,.18):k<.85?vec3(.25,.85,.75):vec3(1.,.16,.2)):uKind<1.5?vec3(.2,.85,.66):uKind<2.5?vec3(.62,.8,1.):uKind<3.5?(k<.6?vec3(1.,.58,.22):vec3(.15,.8,.6)):vec3(1.,.44,.12); }
void map(vec3 p){ best=vec4(1e3,0,0,0); vec2 c=floor(p.xy/C),q=p.xy-(c+.5)*C; float k=rnd(c,1.),k2=rnd(c,2.);
  float bed=uKind<.5?-13.:uKind<1.5?-9.5:uKind<2.5?-9.:uKind<3.5?-9.+3.2*bump(p.xy*.5,2.)+1.3*bump(p.xy*1.5,6.):-12.; put((p.z-bed)*(uKind>2.5&&uKind<3.5?.55:1.),uKind>.5&&uKind<1.5?3.:0.,0.);
  // girders, pipes and posts, along both ways
  float many=uKind<.5?.62:uKind<1.5?.72:uKind<2.5?.9:uKind<3.5?.7:.66,m=uKind>2.5&&uKind<3.5?2.:1.; if(run(c,3.)>many){ vec3 g=vec3(0,q.y-.6,p.z+3.4); put(min(box(g,vec3(9,.17,.03)),min(box(g-vec3(0,0,.26),vec3(9,.17,.03)),box(g-vec3(0,0,.13),vec3(9,.03,.13)))),m,0.); } if(run2(c,4.)>many){ vec3 g=vec3(q.x+.4,0,p.z+4.6); put(min(box(g,vec3(.17,9,.03)),min(box(g-vec3(0,0,.26),vec3(.17,9,.03)),box(g-vec3(0,0,.13),vec3(.03,9,.13)))),m,0.); }
  if(k2>.74){ vec3 g=vec3(q-vec2(1.2,-1.1),0); put(box(g,vec3(.15,.15,99.)),m,0.); }
  float pipes=uKind<.5?.8:uKind<1.5?.66:uKind<2.5?2.:uKind<3.5?.9:.36; if(run(c,5.)>pipes){ float r=uKind>3.5?.3+.55*run(c,6.):.26,z=-6.3-run(c,7.)*1.6; float d=length(vec2(q.y+.9,p.z-z))-r,ring=abs(abs(q.x)-1.)-.1; put(d-(ring<0.?.07:0.),uKind>3.5?4.:1.,0.); } if(run2(c,8.)>pipes){ float r=uKind>3.5?.25+.4*run2(c,9.):.2,z=-4.9-run2(c,10.)*2.; float d=length(vec2(q.x-1.,p.z-z))-r,ring=abs(abs(q.y)-1.)-.08; put(d-(ring<0.?.06:0.),uKind>3.5?4.:1.,0.); }
  // a gangway with a rail
  if(uKind<4.5&&uKind!=2.&&run(c,11.)>.76){ float z=uKind>3.5?-4.2:-7.; put(box(vec3(0,q.y,p.z-z),vec3(9,.55,.05)),m,1.); put(box(vec3(0,abs(q.y)-.54,p.z-z-.5),vec3(9,.02,.025)),m,0.); put(box(vec3(mod(q.x+.5,1.)-.5,abs(q.y)-.54,p.z-z-.25),vec3(.02,.02,.25)),m,0.); }
  // houses, blocks and machines
  if(uKind<.5&&k>.34){ vec2 s=vec2(.8+.8*k2,.8+.7*rnd(c,12.)); float t=-12.4+3.4*rnd(c,13.); put(box(vec3(q,p.z-(t-9.)),vec3(s,9.)),5.,k2); put(box(vec3(q,p.z-t-.05+q.x*.12),vec3(s+.12,.05)),1.,2.); }
  if(uKind>1.5&&uKind<2.5){ // more of the same offices, storeys down: partitions, desks, and a few strip lights that nobody has turned off
    vec2 g=mod(q,2.)-1.,gi=c*2.+floor(q*.5); float w1=h3(vec3(same(gi,16.),71.)),w2=h3(vec3(same(gi,16.),72.)),w3=h3(vec3(same(gi,16.),73.)); if(w1>.42) put(box(vec3(g.x+.98,g.y,p.z+8.55),vec3(.035,1.,.45)),0.,0.); if(w2>.42) put(box(vec3(g.x,g.y+.98,p.z+8.55),vec3(1.,.035,.45)),0.,0.);
    if(w3>.35){ put(box(vec3(g-vec2(-.35,-.5),p.z+8.62),vec3(.5,.24,.025)),2.,0.); put(box(vec3(g-vec2(-.35,-.5),p.z+8.8),vec3(.42,.2,.18)),0.,0.); if(w3>.7) put(box(vec3(g-vec2(-.3,-.58),p.z+8.44),vec3(.12,.1,.13)),1.,0.); } if(k>.93) put(box(vec3(q,p.z+7.),vec3(1.9,1.9,2.)),0.,0.); }
  if(uKind>3.5&&k>.5){ vec2 s=vec2(1.+.6*k2,1.+.6*rnd(c,12.)); float t=-11.+4.*rnd(c,13.); put(box(vec3(q,p.z-(t-9.)),vec3(s,9.)),5.,k2); put(length(vec2(length(q)-.55,p.z-t))-.12,4.,0.); }
  if(uKind>.5&&uKind<1.5&&k>.8){ put(box(vec3(q-vec2(0,.6),p.z+6.7),vec3(.55,.05+.03*sin(q.x*9.),2.9)),6.,0.); put(box(vec3(q-vec2(0,.9),p.z+3.6),vec3(.8,.34,.22)),0.,0.); }
  if(lampOn(c)>.5){ vec3 l=lampAt(c)-vec3((c+.5)*C,0.); p-=vec3((c+.5)*C,0.)+l; put(uKind>1.5&&uKind<2.5?(rnd(c,47.)<.5?box(p,vec3(.35+.7*rnd(c,48.),.05,.03)):box(p,vec3(.05,.35+.7*rnd(c,48.),.03))):length(p)-(uKind<2.5?.06:.09),7.,0.); } }
void main(){ if(uv.y<uPart.x||uv.y>uPart.y) discard; vec2 s=uv*vec2(45.254834,22.627417); vec3 p=vec3(VR.xy*s.x-1.41421356*s.y,0.),d=-VC,halo=vec3(0); float t=3.,hit=0.;
  for(int i=0;i<150;i++){ vec3 q=p+d*t; map(q); if(best.x<.012){ hit=1.; break; } vec2 c=floor(q.xy/C),e=min(q.xy-c*C,(c+1.)*C-q.xy); float wall=min(e.x,e.y)/.612+.03; vec3 l=lampAt(c); if(lampOn(c)>.5){ vec3 v=q-l; halo+=lampHue(c)*min(best.x,wall)*.035/(.03+dot(v,v)*1.4); } t+=min(max(best.x,.012),wall); if(q.z<-16.) break; }
  vec3 q=p+d*t; map(q); float m=best.y,g=best.z; vec2 e=vec2(.02,0); float b0=best.x; vec3 n; map(q+e.xyy); n.x=best.x-b0; map(q+e.yxy); n.y=best.x-b0; map(q+e.yyx); n.z=best.x-b0; n=normalize(n+1e-5);
  float gr=.75+.5*bump(q.xy*3.+q.z*2.,12.); vec3 a=m<.5?vec3(.16,.14,.125):m<1.5?vec3(.13,.135,.14):m<2.5?vec3(.2,.13,.08):m<3.5?vec3(.02,.05,.05):m<4.5?vec3(.42,.2,.1):m<5.5?vec3(.13,.12,.12):m<6.5?vec3(.3,.42,.42):vec3(0); if(uKind>3.5&&m>4.5&&m<5.5) a=vec3(.06,.13,.1); a*=gr; vec2 c=floor(q.xy/C); vec3 em=vec3(0); float alive=0.;
  if(m>4.5&&m<5.5&&abs(n.z)<.5){ float along=abs(n.x)>.5?q.y:q.x; vec2 w=vec2(along*(uKind<.5?1.7:uKind<2.5?2.6:1.1),q.z*(uKind<.5?1.5:uKind<2.5?1.9:1.)),wi=floor(w),wf=abs(fract(w)-.5); float on=h3(vec3(same(c,8.)*17.+wi.yx,60.+abs(n.x)*3.)),lit=uKind<.5?.74:uKind<2.5?.8:.84,win=step(wf.x,.3)*step(wf.y,uKind<2.5?.28:.16); if(win>.5){ a=vec3(.015); if(on>lit){ em=(uKind<.5?mix(vec3(1.,.55,.2),vec3(.35,.9,.85),step(.94,on)):uKind<2.5?vec3(.65,.82,1.):vec3(1.,.38,.08))*(.25+.75*fract(on*37.)); alive=step(.9,fract(on*91.)); } } }
  if(m>6.5){ em=lampHue(c)*(uKind>1.5&&uKind<2.5?.25+1.1*rnd(c,46.)*rnd(c,46.):3.); alive=step(.8,rnd(c,45.)); } vec3 L=vec3(.012,.013,.015)*(1.+n.z); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 k=c+vec2(i,j); if(lampOn(k)<.5) continue; vec3 v=lampAt(k)-q; float r=dot(v,v); L+=lampHue(k)*(.25+max(dot(n,v)/sqrt(r+.01),0.))*1.5/(1.+r*.55); if(m>2.5&&m<3.5){ vec3 R=reflect(d,vec3((bump(q.xy*2.25,9.)-.5)*.3,(bump(q.yx*2.25+5.,9.)-.5)*.3,1.)),v2=v/sqrt(r); em+=lampHue(k)*pow(max(dot(normalize(R),v2),0.),60.)*.8; } }
  if(m>5.5&&m<6.5) alive=1.; float deep=clamp(-q.z/15.,0.,1.); vec3 col=(a*L+em*.6)*mix(1.,.34,deep)+halo*.5; if(hit<.5) col=halo*.5; o=vec4(sqrt(clamp(col,0.,1.)),alive); }`;

export class Shape {
  constructor(x) {
    this.x = x; const D = '#define DEEP'; this.floor = x.program(FLOOR_VS, FLOOR_FS, D); this.wall = x.program(WALL_VS, WALL_FS, D); this.join = x.program(TRI, JOIN_FS, D); this.carve = x.program(TRI, CARVE_FS); this.view = x.program(TRI, FAR_FS); this.soft = x.program(TRI, SOFT_FS); this.list = [this.floor, this.wall, this.join, this.carve, this.view, this.soft]; this.pics = new Map();
  }
  get ready() { const { gl, par } = this.x; return (this.built ||= this.list.every((p) => p.u || !par || gl.getProgramParameter(p.p, par.COMPLETION_STATUS_KHR))); }
  /** Works out the surfaces of a place, unless it was the last one asked for. */
  set(place, surf) {
    if (this.place === place && this.from === surf) return; this.place = place; this.from = surf; const { x } = this, { gl } = x, P = PLACES[place], list = layersOf(place), size = surf.alb.w; this.drop();
    const o = { layers: list.length, mips: true, repeat: true }, alb = this.alb = x.texture(size, size, 'rgba8', o), nrm = this.nrm = x.texture(size, size, 'rgba8', o), fbo = gl.createFramebuffer(); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.colorMask(true, true, true, true); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    list.forEach(([l, wall], i) => { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, alb.tex, 0, i); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, nrm.tex, 0, i); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.viewport(0, 0, size, size); const [d, top] = (wall ? WALLS : FLOORS)[l]; x.use(this.carve, { uAlb: surf.alb, uNrm: surf.nrm, uHow: wall ? [-0.5 * d, -0.3184 * d, top, l] : [-0.61237 * d, -0.61237 * d, top, l], uDeep: d * 0.5 }); x.full(); });
    for (const t of [alb, nrm]) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, t.tex); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); } gl.deleteFramebuffer(fbo);
    const at = (l, wall = false) => list.findIndex((v) => v[0] === l && v[1] === wall), as = new Float32Array(64).fill(-1); for (const l of P.walls) as[l] = at(l, true); this.pic = this.picture(P.far[0]);
    this.onFloor = { uAlb: alb, uNrm: nrm, uLay: P.lay.map((l) => at(l)), uSort: [at(T.plate), at(T.grate), at(T.gravel)], uCell: new Float32Array(P.cell.flat()), uCrack: P.crack, uPipes: [...P.pipes, P.wet] }; this.onWall = { uSeA: alb, uSeN: nrm, uAs: as }; this.beyond = { uFarPic: this.pic, uFar: [P.far[3], P.far[1] / 45.254834, P.far[1] / 22.627417, P.far[2]], uFarKind: P.far[0] };
  }
  /** The place far below, a strip at a time so that no single piece of work is long. */
  picture(kind) {
    if (this.pics.has(kind)) return this.pics.get(kind); const { x } = this, { gl } = x, t = x.texture(2048, 1024, 'rgba8', { repeat: true }), raw = x.target(2048, 1024, ['rgba8'], { repeat: true }), f = x.target(2048, 1024, [t]); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); x.bind(raw); gl.enable(gl.SCISSOR_TEST); for (let i = 0; i < 8; i++) { gl.scissor(0, i * 128, 2048, 128); x.use(this.view, { uKind: kind, uPart: [i / 8, (i + 1) / 8] }); x.full(); gl.flush(); } gl.disable(gl.SCISSOR_TEST); x.bind(f); x.use(this.soft, { uRaw: raw.tex[0] }); x.full(); x.free(raw);
    x.free(f); this.pics.set(kind, t); return t;
  }
  drop() { const { gl } = this.x; for (const t of [this.alb, this.nrm]) if (t) gl.deleteTexture(t.tex); this.alb = this.nrm = null; }
  free() { const { gl } = this.x; this.drop(); for (const t of this.pics.values()) gl.deleteTexture(t.tex); this.pics.clear(); for (const p of this.list) gl.deleteProgram(p.p); this.place = this.from = null; }
}
