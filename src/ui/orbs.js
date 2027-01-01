// The life and energy orbs: glass globes with swirling liquid, drawn by a small shader of their own.
const VS = '#version 300 es\nvoid main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.; gl_Position=vec4(p,0.,1.); }';
const FS = `#version 300 es
precision highp float; out vec4 o; uniform vec2 uAt; uniform float uSize,uT,uFill,uGhost,uSlosh,uShield,uLow; uniform vec3 uDeep,uMid,uHot;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*n(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s/.9375; }
void main(){
  vec2 p=(gl_FragCoord.xy-uAt)/(uSize*.5); float r=length(p); if(r>1.) discard; float z=sqrt(max(0.,1.-r*r)); vec3 N=vec3(p,z);
  // Liquid that turns slowly and folds into itself, bent by the glass
  vec2 q=p*(1.35-.45*z); float s=sin(uT*.11),c=cos(uT*.11); q=mat2(c,s,-s,c)*q*(1.+.25*r);
  float a=fbm(q*2.1+vec2(uT*.09,-uT*.13)),b=fbm(q*2.1+3.6*vec2(a,a*.8)+vec2(-uT*.12,uT*.07)),d=fbm(q*4.2+vec2(b*4.,a*3.)-uT*.1);
  vec3 liq=mix(uDeep,uMid,smoothstep(.28,.72,b)); float vein=pow(1.-abs(2.*d-1.),7.); liq+=uHot*vein*(.35+.9*smoothstep(.4,.8,b)); liq*=.34+.95*z; liq+=uMid*.55*pow(max(0.,1.-length(p-vec2(.1,-.35))),2.);
  liq*=1.+uLow*(.35+.45*sin(uT*7.));
  for(int i=0;i<9;i++){ float f=float(i),sp=.16+.2*h(vec2(f,2.)),y=fract(uT*sp+h(vec2(f,7.)))*2.1-1.05; vec2 e=p-vec2((h(vec2(f,1.))-.5)*1.3+sin(uT*2.+f)*.03,y); float l=length(e),R=.018+.03*h(vec2(f,4.)); liq+=uHot*(smoothstep(R,R*.6,l)*.22+smoothstep(R*.35,0.,abs(l-R*.85))*.5); }
  // The surface is a disc seen slightly from above
  float lv=clamp(uFill*2.-1.,-1.,1.),w=sqrt(max(0.,1.-lv*lv)),wave=(sin(p.x*7.+uT*2.3)*.008+sin(p.x*4.-uT*1.6)*.01+sin(p.x*5.+uT*9.)*.05*uSlosh)*w,dip=.13*sqrt(max(0.,w*w-p.x*p.x)),front=lv-dip+wave,back=lv+dip+wave*.4;
  vec3 air=vec3(.018,.02,.026)+uDeep*.16+uMid*.05*(1.-z),col;
  if(uFill<=.001) col=air; else if(p.y<front) col=liq; else if(p.y<back){ float k=(p.y-front)/max(.001,back-front); col=mix(uMid*1.15+uHot*.35,uDeep*1.1+uMid*.3,k)+uHot*.4*pow(n(vec2(p.x*9.,k*3.+uT)),3.); } else { col=air; float g=uGhost*2.-1.; if(p.y<g) col+=uHot*.5*(.5+.5*z); }
  if(uFill>.001){ col+=uHot*(exp(-abs(p.y-front)*70.)*1.1+exp(-abs(p.y-back)*90.)*.35)*step(abs(p.x),w); }
  // Barrier: a honeycomb of light over the glass
  if(uShield>0.){ vec2 u=p/(.55+.6*z)*5.5; vec2 g=vec2(1.,1.732),e1=mod(u,g)-g*.5,e2=mod(u-g*.5,g)-g*.5,e=dot(e1,e1)<dot(e2,e2)?e1:e2; e=abs(e); float x=max(dot(e,normalize(g)),e.x); float cell=smoothstep(.4,.5,x); col=mix(col,col*.86+vec3(.3,.75,1.)*(cell*.5+.05+.1*n(u+uT)+pow(1.-z,2.)*1.2),uShield); }
  // Glass
  col*=.42+.58*smoothstep(1.,.72,r); float fr=pow(1.-z,3.); col+=mix(vec3(.5,.6,.75),uHot,.35)*fr*.32; vec3 L=normalize(vec3(-.48,.62,.62)); float sp=max(0.,dot(N,L)); col+=vec3(1.,.98,.94)*(pow(sp,90.)*1.1+pow(sp,9.)*.13);
  float arch=smoothstep(.05,0.,abs(r-.84))*smoothstep(.25,.95,dot(normalize(p+1e-4),normalize(vec2(-.6,.8)))); col+=arch*.22; float low=smoothstep(.09,0.,abs(r-.88))*smoothstep(.6,1.,dot(normalize(p+1e-4),vec2(.45,-.89))); col+=vec3(1.,.62,.25)*low*.4;
  // Years of knocks: fine scratches that catch the light, and dirt in the corner where the glass meets the ring
  float sd=uDeep.b>.05?11.:0.,sc=0.; for(int i=0;i<9;i++){ float f=float(i)+sd,an=h(vec2(f,3.))*3.1416; vec2 dr=vec2(cos(an),sin(an)); float al=dot(p,dr)-(h(vec2(f,8.))-.5)*.9,dd=abs(dot(p,vec2(-dr.y,dr.x))-(h(vec2(f,5.))-.5)*1.5+al*al*.15),ln=.12+.3*h(vec2(f,6.)); sc+=smoothstep(.011,.002,dd)*smoothstep(ln,ln*.4,abs(al))*(.35+.65*h(vec2(f,9.))); }
  col+=vec3(1.,.93,.82)*sc*(.07+.22*pow(sp,2.)); float dirt=fbm(p*5.+sd); col=mix(col,vec3(.035,.026,.018),smoothstep(.66,1.02,r+(dirt-.5)*.42)*.72); col+=vec3(.5,.42,.3)*.035*smoothstep(.5,.8,fbm(p*3.+sd+4.))*z;
  col=col/(1.+col*.28); o=vec4(pow(col,vec3(.4545*1.35)),1.)*smoothstep(1.,.975,r); }`;
const RED = { uDeep: [0.09, 0.002, 0.004], uMid: [0.66, 0.028, 0.02], uHot: [1, 0.3, 0.12] }, BLUE = { uDeep: [0.003, 0.012, 0.09], uMid: [0.02, 0.17, 0.72], uHot: [0.3, 0.72, 1] };

export class Orbs {
  /** ok is false when this browser cannot draw them; the plain orbs in the style sheet are used then. */
  constructor(canvas) {
    this.c = canvas; this.t = 0; this.s = [{ v: 1, g: 1, sl: 0 }, { v: 1, g: 1, sl: 0 }]; const gl = this.gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) return;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ok = false; }); canvas.addEventListener('webglcontextrestored', () => this.pour()); this.pour();
  }
  /** Everything that lives on the graphics card. Again, if the browser had taken it away. */
  pour() {
    const { gl } = this;
    const p = gl.createProgram(); for (const [k, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s)); gl.attachShader(p, s); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return;
    this.p = p; this.u = {}; for (const n of ['uAt', 'uSize', 'uT', 'uFill', 'uGhost', 'uSlosh', 'uShield', 'uLow', 'uDeep', 'uMid', 'uHot']) this.u[n] = gl.getUniformLocation(p, n); this.vao = gl.createVertexArray(); this.ok = true;
  }
  /** Every second frame is enough for liquid, and this second drawing surface costs the graphics card more than its size suggests. Shares are 0 to 1. The two globes sit at the left and right ends of the canvas. */
  draw(dt, life, energy, shield) {
    const { gl, c, u } = this; if (!this.ok) return; if ((this.odd = !this.odd)) { this.owed = dt; return; } dt += this.owed || 0; this.t += dt; const k = Math.min(2, devicePixelRatio || 1) * Math.max(1, +getComputedStyle(document.documentElement).getPropertyValue('--hs') || 1), W = Math.round(c.clientWidth * k), H = Math.round(c.clientHeight * k); if (!W) return; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    gl.viewport(0, 0, W, H); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST); gl.useProgram(this.p); gl.bindVertexArray(this.vao);
    [[life, RED, shield, life < 0.3 && life > 0 ? 1 : 0], [energy, BLUE, 0, 0]].forEach(([v, col, sh, low], i) => {
      const s = this.s[i], x = i ? W - H : 0, was = s.v; s.v += (v - s.v) * Math.min(1, dt * 12); s.sl = Math.min(1, Math.max(0, s.sl * Math.exp(-dt * 2.2) + Math.abs(s.v - was) * 5)); s.g = Math.max(s.v, s.g - dt * (s.g - s.v > 0.02 ? 0.45 : 1));
      gl.scissor(x, 0, H, H); gl.uniform2f(u.uAt, x + H / 2, H / 2); gl.uniform1f(u.uSize, H); gl.uniform1f(u.uT, this.t + i * 40); gl.uniform1f(u.uFill, s.v); gl.uniform1f(u.uGhost, s.g); gl.uniform1f(u.uSlosh, s.sl); gl.uniform1f(u.uShield, sh); gl.uniform1f(u.uLow, low); for (const n in col) gl.uniform3fv(u[n], col[n]); gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
  }
}
