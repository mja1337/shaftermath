// All shaders. World space is tiles: x and y along the floor, z up. The camera looks down the fixed isometric diagonal.
export const CAM = `
const vec3 VR=vec3(.70710678,-.70710678,0.),VU=vec3(-.35355339,-.35355339,.8660254),VC=vec3(.61237244,.61237244,.5);
uniform vec4 uCam; uniform float uD0; uniform float uTime; uniform float uFr; uniform float uFine;
vec4 proj(vec3 p){ return vec4((dot(p,VR)-uCam.x)*uCam.z,(dot(p,VU)-uCam.y)*uCam.w,(uD0-dot(p,VC))/40.,1.); }
vec3 unproj(vec2 n,float z){ return VR*(n.x/uCam.z+uCam.x)+VU*(n.y/uCam.w+uCam.y)+VC*(uD0-(z*2.-1.)*40.); }
float sat(float x){return clamp(x,0.,1.);} vec3 sat(vec3 x){return clamp(x,0.,1.);}
vec2 oct(vec3 n){ n/=abs(n.x)+abs(n.y)+abs(n.z); vec2 s=vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.); return n.z>=0.?n.xy:(1.-abs(n.yx))*s; }
vec3 deoct(vec2 e){ vec3 n=vec3(e,1.-abs(e.x)-abs(e.y)); if(n.z<0.){ vec2 s=vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.); n.xy=(1.-abs(n.yx))*s; } return normalize(n); }
float ign(vec2 p){ p+=uFr*5.588238; return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }`;
const GOUT = `layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
void put(vec3 alb,float ao,vec3 n,float rough,float metal,vec3 em,float vis){ o0=vec4(sqrt(sat(alb)),ao); o1=vec4(oct(n),rough,metal); o2=vec4(sqrt(sat(em/12.)),vis); o3=vec4(0); }`;
const TRIPLANAR = `uniform sampler2DArray uAlb,uNrm;
void tri(float l,vec3 p,vec3 n,out vec4 a,out vec3 b,out vec2 rm){ vec3 w=pow(abs(n),vec3(5.)); w/=w.x+w.y+w.z; vec4 A=vec4(0),N;b=vec3(0);rm=vec2(0);
  vec3 dx=dFdx(p)*uFine,dy=dFdy(p)*uFine;
  if(w.x>.02){ A+=textureGrad(uAlb,vec3(p.yz,l),dx.yz,dy.yz)*w.x; N=textureGrad(uNrm,vec3(p.yz,l),dx.yz,dy.yz); b+=vec3(0,N.xy*2.-1.)*w.x; rm+=N.zw*w.x; }
  if(w.y>.02){ A+=textureGrad(uAlb,vec3(p.xz,l),dx.xz,dy.xz)*w.y; N=textureGrad(uNrm,vec3(p.xz,l),dx.xz,dy.xz); b+=vec3(N.x*2.-1.,0,N.y*2.-1.)*w.y; rm+=N.zw*w.y; }
  if(w.z>.02){ A+=textureGrad(uAlb,vec3(p.xy,l),dx.xy,dy.xy)*w.z; N=textureGrad(uNrm,vec3(p.xy,l),dx.xy,dy.xy); b+=vec3(N.xy*2.-1.,0)*w.z; rm+=N.zw*w.z; } a=A; }`;
const BRDF = `
float D(float nh,float a){ float a2=a*a,d=nh*nh*(a2-1.)+1.; return a2/(3.14159*d*d); }
float G(float nv,float nl,float a){ float k=(a+1.)*(a+1.)*.125; return .25/max((nv*(1.-k)+k)*(nl*(1.-k)+k),1e-3); }
vec3 brdf(vec3 alb,float rough,float metal,vec3 N,vec3 V,vec3 L,float wrap){ vec3 H=normalize(L+V); float nl=sat((dot(N,L)+wrap)/(1.+wrap)),nv=max(dot(N,V),.08),nh=sat(dot(N,H)),vh=sat(dot(V,H)); vec3 f0=mix(vec3(.04),alb,metal),F=f0+(1.-f0)*pow(1.-vh,5.); float a=max(rough*rough,.012);
  return (alb*(1.-metal)*(1.-F)*.3183+min(D(nh,a),60.)*G(nv,sat(dot(N,L)),rough)*F)*nl; }
// Flesh and shell: light creeps round the edges, shines through thin parts, and a wet film adds a tight highlight. s is how fleshy it is.
vec3 flesh(vec3 alb,float s,vec3 N,vec3 V,vec3 L){ float nl=dot(N,L); vec3 H=normalize(L+V); float w=sat((nl+.55)/1.55)-sat((nl+.12)/1.12),back=pow(sat(dot(V,-normalize(L+N*.35))),2.5); vec3 red=alb*vec3(1.12,.66,.56)+vec3(.012,.003,.002)*s; float nh=sat(dot(N,H)),vh=sat(dot(V,H)); float coat=min(D(nh,.03),30.)*(.045+.955*pow(1.-vh,5.))*sat(nl*1.6)*.3; return red*s*(w*.34+back*.22)+vec3(coat)*(1.-s*.55); }
vec3 envir(vec3 d,float rough,vec3 up,vec3 side){ float z=d.z; vec3 c=mix(side*.35,up,smoothstep(-.2,.9,z)); float band=exp(-pow((z-.42)/(.09+rough*.35),2.))/(1.+rough*3.); c+=side*band*3.; c*=mix(1.,.35,smoothstep(.1,-.6,z)); return c; }`;

// ---------- solid surfaces ----------
export const FLOOR_VS = `${CAM} layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aW; layout(location=3) in vec4 aX; uniform sampler2D uVis; uniform vec2 uLevel;
out vec3 vP; out vec3 vN; out vec4 vW; out vec4 vX; void main(){ vP=aP; vN=aN.xyz; vW=aW; vX=aX; gl_Position=proj(aP); }`;
export const FLOOR_FS = `${CAM}${GOUT} in vec3 vP; in vec3 vN; in vec4 vW; in vec4 vX; uniform sampler2DArray uAlb,uNrm; uniform sampler3D uNoise; uniform sampler2D uVis,uBlood,uWater; uniform vec2 uLevel; uniform float uWet; uniform vec4 uLay,uSea,uCoat; uniform float uHall; uniform vec3 uUnder; // uHall: this is Head Office, where floors are laid flat and to a line, or at 2 the Kettle, where they are too, and uUnder is the light that comes up through the grating. uSea: waterworks or not, how live the water is, the flash as it strikes, whether there is any
#ifdef DEEP
// See shape.js. uSort: where to find floor plate, grating and gravel. uCell: how the pieces of each kind of floor are laid, and from what point on they come loose. uPipes: the colour of what runs below, and how wet it is there
uniform vec3 uSort; uniform vec4 uCell[4]; uniform float uCrack; uniform vec4 uPipes; const float DROP=1.2247449; // how far the line of sight travels along each axis for every tile it goes down
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float loose(vec2 P,vec4 C){ vec2 g=P*C.xy; float s=C.z*mod(floor(g.y),2.)*.5; g.x+=s; vec2 id=floor(g); return step(C.w,texture(uNoise,vec3((id+.5-vec2(s,0.))/C.xy*.083+.17,.66)).x+h21(id)*.13); }
// Pipes one way, pipes the other way under them, and a dark bed under those: what you see through a grating. No two stretches are alike
void below(vec2 P,out vec3 c,out vec3 n,out vec2 rm,out float bed){ bed=0.; for(int i=0;i<2;i++){ vec2 q=P-DROP*(i==0?.17:.33); if(i==1) q=q.yx; float r=q.y*(i==0?2.3:1.7)+.21,id=floor(r),f=fract(r)-.5,k=h21(vec2(id,floor(q.x/5.)+float(i)*17.)),k2=fract(k*7.31),w=.15+.25*k2; if(k>.36&&abs(f)<w){ float a=f/w,j=fract(q.x*.8+k2*3.); bool ring=j<.07; n=normalize(vec3(0.,a,sqrt(max(1.-a*a,.02)))); if(i==1) n=n.yxz; c=mix(uPipes.rgb,mix(vec3(.1,.105,.11),vec3(.2,.09,.05),step(.62,k2)),step(.45,fract(k*3.7)))*(ring?1.5:1.)*(1.-.35*float(i)); rm=vec2(.62,.25); return; } }
  vec2 q=P-DROP*.5; vec4 z=texture(uNoise,vec3(q*.9,.4)); float w=uPipes.w*smoothstep(.62,.5,z.x+(1.-uPipes.w)*.2); bed=1.; c=mix(vec3(.034,.031,.028)*(.5+z.y),vec3(.008,.014,.014),w); n=normalize(vec3((z.zw-.5)*mix(1.4,.0,w),1.)); if(w>.1){ vec4 r=texture(uNoise,vec3(q*1.3,uTime*.08)); n=normalize(vec3((r.xy-.5)*.22,1.)); } rm=vec2(mix(.9,.2,w),0.); }
#endif
void main(){
  float vis=texture(uVis,vP.xy*uLevel).r; if(vis<.004) discard;
  vec2 P=vP.xy; vec4 nz=texture(uNoise,vec3(P*.11,.31)),nf=texture(uNoise,vec3(P*.47,.77));
  // where the water lies, how deep, and how its surface moves: what is under it is seen through the ripples
  float wd=0.,deep=0.,shore=0.; vec2 rip=vec2(0); if(uSea.w>.5){ vec2 wt=texture(uWater,P*uLevel).rg; shore=wt.r+((nf.z-.5)*.34+(nz.w-.5)*.2)*smoothstep(0.,.35,wt.r)*smoothstep(1.,.65,wt.r); wd=smoothstep(.47,.53,shore); deep=wt.g; if(wd>0.){ vec3 r1=texture(uNoise,vec3(P*.31+uTime*.012,uTime*.05)).xyz,r2=texture(uNoise,vec3(P*.83+r1.xy*.25,uTime*.11+.4)).xyz; rip=((r1.xy-.5)*.5+(r2.xy-.5)*.42)*wd; } }
  vec2 uv=(P+rip*.18)*.5,dx=dFdx(P*.5)*uFine,dy=dFdy(P*.5)*uFine;
  vec4 w=vW+vec4(0,.0,0,0); w*=1.+ (nf.x-.5)*(uHall>.5?.0:.9)*vec4(1,-1,1,1); vec4 hh=vec4(0); vec4 A[4],N[4]; float L[4]; L[0]=uLay.x; L[1]=uLay.y; L[2]=uLay.z; L[3]=uLay.w;
  float gr=step(.86,fract(sin(dot(floor(vP.xy)+floor(vX.y*2.),vec2(12.9898,78.233)))*43758.5453)); if(uSea.x>.5) gr=step(.5,vX.z); 
#ifdef DEEP
  L[1]=uHall>.5?uLay.y:mix(uSort.x,uSort.y,gr);
#else
  L[1]=uHall>.5?uLay.y:mix(2.,3.,gr);
#endif
  for(int i=0;i<4;i++){ A[i]=vec4(0); N[i]=vec4(.5,.5,.8,0); if(w[i]>.02){ A[i]=textureGrad(uAlb,vec3(uv,L[i]),dx,dy); N[i]=textureGrad(uNrm,vec3(uv,L[i]),dx,dy);
      if(uHall>.5?i==0:uSea.x>.5?i==2:i!=1){ vec2 q=mat2(.79,.61,-.61,.79)*uv*.73+.37; mat2 R=mat2(.79,.61,-.61,.79); float t=smoothstep(.42,.58,nz.y); if(t>.01){ vec4 a2=textureGrad(uAlb,vec3(q,L[i]),R*dx*.73,R*dy*.73),n2=textureGrad(uNrm,vec3(q,L[i]),R*dx*.73,R*dy*.73); n2.xy=(transpose(R)*(n2.xy*2.-1.))*.5+.5; A[i]=mix(A[i],a2,t); N[i]=mix(N[i],n2,t); } }
      hh[i]=w[i]+A[i].a*(uHall>.5&&i>0?.1:.45); } }
#ifdef DEEP
  float gv=uSort.z;
#else
  const float gv=1.;
#endif
  if(vX.z>.02&&uSea.x<.5){ vec4 g=textureGrad(uAlb,vec3(uv*1.2,gv),dx*1.2,dy*1.2),n=textureGrad(uNrm,vec3(uv*1.2,gv),dx*1.2,dy*1.2); float t=smoothstep(.35,.6,vX.z+(g.a-.5)*.5); A[0]=mix(A[0],g,t); N[0]=mix(N[0],n,t); }
  float m=max(max(hh.x,hh.y),max(hh.z,hh.w))-.16; vec4 b=max(hh-m,0.); b/=b.x+b.y+b.z+b.w+1e-4;
  vec4 a=A[0]*b.x+A[1]*b.y+A[2]*b.z+A[3]*b.w,n=N[0]*b.x+N[1]*b.y+N[2]*b.z+N[3]*b.w; vec3 alb=a.rgb*a.rgb; float rough=n.z,metal=n.w,h=a.a;
  if(uHall>1.5){ alb=mix(alb,mix(vec3(dot(alb,vec3(.33))),alb,.35)*1.9+vec3(.02,.026,.022),b.z); alb=mix(alb,vec3(.62,.27,.12)*(.35+h*.9),vX.z*b.w); metal=mix(metal,.85,vX.z*b.w); rough=mix(rough,.34,max(b.z*.7,vX.z*b.w)); }
  alb*=uHall>1.5?.86+.28*nz.x:.72+.56*nz.x; // broad stains so nothing looks tiled
  float hz=vX.y*(uHall>.5?b.w:b.y); if(hz>.02){ float q=abs(fract(vP.x*2.)-.5),s=smoothstep(.235,.265,q),wear=1.-smoothstep(.5,.66,nf.y*.55+nf.z*.45+(1.-h)*.2-(uHall>1.5?.13:0.)); vec3 p=uHall>1.5?mix(vec3(.02,.2,.1),vec3(.5,.54,.5),s):mix(vec3(.62,.36,.03),vec3(.018),s); float k=hz*wear; alb=mix(alb,p,k); metal*=1.-k; rough=mix(rough,.6,k); }
  vec3 nn=vec3(n.xy*2.-1.,1.); float pit=0.;
#ifdef DEEP
  if(wd<.99){
    // old floors crack, right across whatever was laid on them
    float cw=uCrack*smoothstep(.5,.72,nz.y)*(1.-b.z*step(uSea.x,.5)*step(uHall,.5)); if(cw>.01){ vec4 kz=texture(uNoise,vec3(P*.16+(nf.yz-.5)*.16,.83)); float c1=abs(kz.y-.5)+(h-.5)*.012,line=smoothstep(.013*cw,.003*cw,c1); alb*=1.-.82*line; rough=mix(rough,.95,line); metal*=1.-line; h-=line*.25; float lip=smoothstep(.03,.013,c1)*(1.-line)*cw; alb*=1.+lip*.3; }
    // and here and there a piece has come away. You see the edge of what is left, and the bed it lay in
    int k=b.x>.5?0:b.y>.5?1:b.z>.5?2:3; vec4 C=uCell[k]; if(C.w>0.&&b[k]>.5&&loose(P,C)>.5){ vec2 q=P-DROP*.05; float in1=loose(q,C); vec3 bed=vec3(.1,.092,.08)*(.45+1.1*nf.x)*(.8+.5*texture(uNoise,vec3(q*2.7,.2)).x); if(in1>.5){ float under=1.-loose(P+vec2(.05,.05),C); alb=bed*(1.-.35*under); nn=vec3((nf.xy-.5)*.7,1.); h=.12; rough=.94; pit=1.; } else { alb=alb*.4+bed*.35; nn=vec3(.8,.8,.5); h=.3; rough=.8; pit=.4; } metal=0.; }
  }
#endif
  // standing water collects in the low spots
  float pud=smoothstep(.55,.66,nz.z*.75+nz.w*.35-h*.22+uWet)*(1.-vX.z)*step(.3,b.x+b.y+b.z*.6)*(1.-wd); alb*=1.-.5*smoothstep(0.,.5,pud); rough=mix(rough,.07,pud); nn.xy*=1.-pud*.93; metal*=1.-pud*.9; nn.xy+=pud*.02*(texture(uNoise,vec3(vP.xy*.9,uTime*.12)).xy-.5);
  // a film of rain or a coat of polish. uCoat: how much of it each of the four kinds of floor gets
  float co=dot(b,uCoat)*(1.-wd); if(co>.01){ co*=uHall>.5?.8+.2*nf.y:smoothstep(.18,.55,nz.y*.6+nf.x*.4+co*.3-h*.12); alb*=1.-(uHall>.5?.08:.34)*co*(1.-pud); rough=mix(rough,uHall>.5?.17:.2,co*.9); nn.xy*=1.-.62*co; metal*=1.-co*.6; }
  float open=0.; vec3 em=uHall>1.5?uUnder*b.y*smoothstep(.55,.12,h)*(.75+.5*texture(uNoise,vec3(P*.35,uTime*.09)).y):vec3(0);
#ifdef DEEP
  float gw=b.y*(uHall>1.5?1.:uHall>.5?0.:gr); em=vec3(0); if(gw>.05){ open=gw*(1.-smoothstep(.08,.4,A[1].a))*(1.-wd); if(open>.01){ vec3 c,m; vec2 rm; float bed; below(P,c,m,rm,bed); if(uHall>1.5){ em=uUnder*open*(bed*(.75+.6*texture(uNoise,vec3((P-DROP*.5)*.35,uTime*.09)).y)+.05*m.z); c*=.8; } alb=mix(alb,c*.62,open); nn=mix(nn,m,open); rough=mix(rough,rm.x,open); metal=mix(metal,rm.y,open); } }
#endif
  vec4 bl=texture(uBlood,vP.xy*uLevel)*(1.-open); float amt=smoothstep(.2,.4,bl.a+(nf.w-.5)*.35-(h-.5)*.25); if(bl.a>.01){ vec3 bc=bl.rgb/max(bl.a,.01); float wet=smoothstep(.01,.06,dot(bc,vec3(.4))); alb=mix(alb,bc*bc*(.45+.5*h),amt*.92); rough=mix(rough,mix(.95,.16,wet),amt); metal*=1.-amt; nn.xy=mix(nn.xy,nn.xy*.35+(nf.xy-.5)*.35,amt*wet); }
  if(shore>.1){
    float damp=smoothstep(.12,.47,shore)*(1.-wd); alb*=1.-.45*damp; rough=mix(rough,.16,damp*.8);
    if(wd>0.){ float c1=abs(texture(uNoise,vec3(P*.42+rip*.6,uTime*.06)).w-.5),c2=abs(texture(uNoise,vec3(P*.7-rip,uTime*.08+.5)).x-.5),cau=smoothstep(.06,0.,c1)*.7+smoothstep(.045,0.,c2)*.6; // light dancing on the bottom
      vec3 under=alb*mix(vec3(.36,.62,.58),vec3(.09,.27,.28),deep)*(1.+cau*1.1*(1.-deep*.4))+vec3(.002,.024,.027)*(.45+deep); float foam=smoothstep(.5,.55,shore)*smoothstep(.86,.58,shore)*smoothstep(.44,.6,texture(uNoise,vec3(P*1.1+rip*2.,uTime*.05)).y);
      under=mix(under,vec3(.4,.52,.5),foam*.5); alb=mix(alb,under,wd); rough=mix(rough,mix(.085,.5,foam),wd); metal*=1.-wd; nn.xy=mix(nn.xy,rip*.85*(1.-foam*.5),wd); em=vec3(0.,.012,.014)*(deep+cau*.6)*wd;
      if(uSea.y+uSea.z>.001){ float arc=smoothstep(.04,0.,abs(texture(uNoise,vec3(P*.9+rip,uTime*1.7)).z-.5)); em+=wd*(vec3(.1,.38,.8)*uSea.y*(.34+.2*sin(uTime*24.))+vec3(.6,.9,1.)*arc*uSea.y*uSea.y*3.+vec3(.5,.82,1.)*uSea.z*(1.1+4.*arc)); } } }
  vec3 gn=normalize(vN); gn.xy*=1.-wd; vec3 N3=normalize(vec3(gn.xy*1.3+nn.xy,gn.z));
  float ao=vX.x*mix(1.,h*.6+.55,.6*(1.-wd))*(1.-.3*open)*(1.-.25*pit); put(alb*(.55+.45*vX.x),ao,N3,sat(rough),metal,em,vis); }`;

export const WALL_VS = `${CAM}
#ifdef DEEP
uniform float uAs[64]; flat out float vS;
#endif
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aC; layout(location=3) in vec4 aX; out vec3 vP; out vec3 vN; out vec4 vC; out vec4 vX; flat out float vL;
void main(){ vP=aP; vN=aN.xyz; vC=aC; vX=aX; vL=floor(aX.y*255.+.5); gl_Position=proj(aP);
#ifdef DEEP
  vS=uAs[int(vL)];
#endif
}`;
export const WALL_FS = `${CAM}${GOUT}${TRIPLANAR}
#ifdef DEEP
uniform sampler2DArray uSeA,uSeN; flat in float vS;
// The two upright faces the camera sees, from pictures that already have their depth in them (shape.js)
void seen(vec3 p,vec3 n,out vec4 a,out vec3 b,out vec2 rm){ vec2 u=n.x>n.y?p.yz:p.xz; vec2 dx=dFdx(u)*uFine,dy=dFdy(u)*uFine; a=textureGrad(uSeA,vec3(u,vS),dx,dy); vec4 N=textureGrad(uSeN,vec3(u,vS),dx,dy); N.xy=N.xy*2.-1.; b=n.x>n.y?vec3(0,N.xy):vec3(N.x,0,N.y); rm=N.zw; }
#endif
in vec3 vP; in vec3 vN; in vec4 vC; in vec4 vX; flat in float vL; uniform sampler3D uNoise; uniform sampler2D uVis; uniform vec2 uLevel; uniform float uDeep,uPower; uniform vec3 uMain;
void main(){
  float vis=max(texture(uVis,vP.xy*uLevel).r,0.)*vX.z; if(vis<.004) discard;
  vec3 gn=normalize(vN); bool soft=vL==6.||vL==8.; if(soft){ vec3 f=normalize(cross(dFdx(vP),dFdy(vP))); f*=sign(dot(f,VC)); gn=normalize(mix(gn,f,.45)); }
  vec3 p=vP*.5; if(!soft) p.z=vP.z*.39; else if(vL==8.) p=p.xyz*.9; vec4 a; vec3 b; vec2 rm;
#ifdef DEEP
  if(vS>=0.&&max(gn.x,gn.y)>.96) seen(p,gn,a,b,rm); else
#endif
  tri(vL,p,gn,a,b,rm); vec3 alb=a.rgb*a.rgb*vC.rgb*vC.rgb*4.; float h=a.a,rough=rm.x,metal=rm.y;
  vec4 nz=texture(uNoise,vP*vec3(.17,.17,.3)); alb*=.7+.6*nz.x; vec3 N=normalize(gn+b*(soft?1.25:.9));
  // dust settles on ledges, damp runs down the faces
  float up=smoothstep(.55,.9,gn.z+(h-.5)*.3); if(soft&&vL==6.){ alb=mix(alb,mix(vec3(.2,.16,.125),vec3(.05,.105,.07),uDeep)*(.7+.6*nz.y),up*.55); rough=mix(rough,.95,up*.6); float damp=smoothstep(.56,.68,texture(uNoise,vec3(vP.xy*.3,vP.z*.07)).z)*(1.-up); alb*=1.-damp*.45; rough=mix(rough,.24,damp*.8); }
  float low=smoothstep(.55,.0,vP.z); alb*=1.-low*.38; if(uDeep>.5&&vC.a<.01){ float mark=smoothstep(.5,.12,vP.z+(nz.y-.5)*.7)*(1.-metal); alb=mix(alb,alb*vec3(.45,.62,.5)+vec3(.003,.01,.006),mark*.75); rough=mix(rough,.22,mark*.5); } metal=max(metal,vX.w*(1.-smoothstep(.5,.7,rough)*.5)); vec3 em=vC.rgb*vC.rgb; if(uMain.r>0.&&vC.a>.2&&vC.a<.28&&vC.g>vC.r*1.6) em=uMain*.9; else em*=uPower; put(alb,mix(vX.x*(.45+.55*h+.1),1.,vC.a),N,sat(rough),metal,em*vC.a*8.,vis); }`;

const MODEL_IN = `layout(location=0) in vec3 aP; layout(location=1) in vec2 aN; layout(location=2) in vec4 aC; layout(location=3) in vec4 aM; layout(location=4) in vec4 aA; layout(location=5) in vec4 i0; layout(location=6) in vec4 i1; layout(location=7) in vec4 i2; layout(location=8) in vec4 iT; layout(location=9) in vec4 iR; layout(location=10) in vec4 iG;`;
const PREV_IN = `layout(location=11) in vec4 h0; layout(location=12) in vec4 h1; layout(location=13) in vec4 h2; uniform vec2 uPan; out vec2 vMv;`;
export const MODEL_VS = `${CAM}${MODEL_IN}
#ifndef STUDIO
${PREV_IN}
#endif
#ifdef FIGURES
flat out int fW; // whose part this is: their column in the table that figures.js fills in
#endif
uniform sampler2D uVis; uniform vec2 uLevel; uniform mat4 uStudio;
out vec3 vP; out vec3 vN; out vec3 vO; out vec4 vC; out vec4 vM; out vec4 vA; flat out vec4 fT; flat out vec4 fR; flat out vec4 fG; flat out vec3 r0; flat out vec3 r1; flat out vec3 r2; flat out float fV; flat out float fL; flat out float fK;
void main(){ vec4 p=vec4(aP,1.); vP=vec3(dot(i0,p),dot(i1,p),dot(i2,p)); vO=aP; vN=vec3(aN,1.-abs(aN.x)-abs(aN.y)); if(vN.z<0.) vN.xy=(1.-abs(vN.yx))*vec2(vN.x<0.?-1.:1.,vN.y<0.?-1.:1.); vN=normalize(vN); r0=i0.xyz; r1=i1.xyz; r2=i2.xyz; vC=vec4(pow(aC.rgb,vec3(2.2)),aC.a); vM=aM; fL=floor(aM.w*255.+.5); fK=1.; if(fL>191.){ fL-=192.; fK=.02; } else if(fL>127.){ fL-=128.; fK=.05; } else if(fL>63.){ fL-=64.; fK=.3; } vA=aA; fT=iT; fR=iR; fG=iG;
#ifdef FIGURES
  float q=floor(iR.a*.125+.001); fR.a=iR.a-q*8.; fW=int(q+.5);
#endif
#ifdef STUDIO
  fV=1.; gl_Position=uStudio*vec4(vP,1.);
#else
  fV=textureLod(uVis,vec2(i0.w,i1.w)*uLevel,0.).r; gl_Position=proj(vP); vec3 mv=vP-vec3(dot(h0,p),dot(h1,p),dot(h2,p)); vMv=vec2(dot(mv,VR),dot(mv,VU))*uCam.zw*.5;
#endif
}`;
export const MODEL_FS = `${CAM}${TRIPLANAR}${BRDF}
#ifdef STUDIO
out vec4 oC; uniform vec3 uEye,uKey; uniform float uOld; // old: the interface, whose edges are rubbed to a dull brown instead of bare steel, by warm light
#else
${GOUT}
in vec2 vMv;
#define uEye VC
#endif
in vec3 vP; in vec3 vN; in vec3 vO; in vec4 vC; in vec4 vM; in vec4 vA; flat in vec4 fT; flat in vec4 fR; flat in vec4 fG; flat in vec3 r0; flat in vec3 r1; flat in vec3 r2; flat in float fV; flat in float fL; flat in float fK; uniform sampler3D uNoise;
#ifdef FIGURES
uniform sampler2D uWho; flat in int fW; vec4 w0,w1,w2,w3; // the light behind them and their soot; where it comes from and how bright it is; how high they are wet, how much, their dust, and who; the colour of the dust and what still glows
// How far a bump of this noise leans, for folds and dents. l: the size of a step
vec3 lean(vec3 p,float l){ float h=texture(uNoise,p).x; return (vec3(texture(uNoise,p+vec3(l,0,0)).x,texture(uNoise,p+vec3(0,l,0)).x,texture(uNoise,p+vec3(0,0,l)).x)-h)/l; }
#endif
void main(){
  if(fV<.02) discard; vec3 on=normalize(vN); vec4 a; vec3 b; vec2 rm; tri(fL,vO*2.1,on,a,b,rm);
  bool shell=fL==16.,meat=fL==17.,horn=fL==18.,organic=fL==12.||fL==4.||fL==8.||(fL>15.&&fL<25.); vec3 nz=texture(uNoise,vO*1.7+fL).xyz; vec3 base=vC.rgb*mix(vec3(1),fT.rgb,vC.a); vec3 alb=base*min(a.rgb*a.rgb*2.,vec3(1.6)); float rough=sat(mix(vM.x,rm.x,.45)),metal=vM.y,ao=vA.x; float glow=vM.z;
  bool fine=fK<.1; if(fine){ base=vC.rgb+fT.rgb*vC.a; alb=base*(.55+.9*a.r)*(1.+1.5*smoothstep(.5,1.,vA.y)*(1.-glow)); rough=sat(mix(vM.x,rm.x,.15)); } // tiers 5 to 7: colour is laid over the metal and not mixed into it, so there is no pale seam between them, and the edges are polished
  bool cold=fK<.03,clear=cold&&metal<.5; vec3 cool=vec3(0);
  if(clear){ // ice: the colour of its light, deep where you look into a face, pale at the rims, in the cracks inside and where snow lies on it. What it is painted with only says how pale it is
    vec3 w3=normalize(vec3(dot(r0,on),dot(r1,on),dot(r2,on))),see=r0*uEye.x+r1*uEye.y+r2*uEye.z,q=(vO-see*.03)*13.; float nv=abs(dot(w3,uEye)),rim=smoothstep(.08,.95,vA.y),c1=abs(fract(dot(q,vec3(.8,.5,.33))+nz.y*.8)-.5)*2.,c2=abs(fract(dot(q,vec3(-.45,.8,.4))*.7+nz.x)-.5)*2.,cloud=texture(uNoise,(vO-see*.06)*2.6).y;
    float sky=dot(reflect(-uEye,w3),vec3(-.28,.35,.894)),p=sat(vC.r*.5+.4*rim+.5*smoothstep(.1,1.,sky)-.22*smoothstep(.3,-.7,sky)+.11*(smoothstep(.86,1.,c1)+smoothstep(.9,1.,c2))+(cloud-.5)*1.1);
    vec3 g=mix(fG.rgb,vec3(dot(fG.rgb,vec3(.3,.45,.25))),.1); alb=p<.4?mix(g*g*.08+g*.015,g*(.24+.2*g),p/.4):mix(g*(.24+.2*g),mix(g,vec3(1),.72)*.8,(p-.4)/.6); cool=(alb*1.15+g*g*.14)*glow; glow=0.; rough=.14+.2*rim; metal=.3; ao=.85; }
  else if(cold){ float w=smoothstep(.72,1.,vA.y+(nz.x-.5)*.5)*(.3+.7*sat(dot(r2,on)/max(length(r2),1e-3)*1.5)); alb=mix(alb,vec3(.34,.45,.5),w*.6); metal*=1.-w*.7; rough=mix(rough,.8,w); } // steel in the cold: frost along its edges, most of it where snow would lie
  // bare metal shows on the edges, dirt gathers in the creases
  float wear=smoothstep(.34,.72,vA.y+(a.a-.5)*.55+(nz.x-.5)*.5)*(1.-glow)*fK; 
#ifdef STUDIO
  if(uOld>0.&&(fL==10.||fL==14.)){ float w=wear*smoothstep(.3,.66,nz.y+.25*(a.a-.5)); alb=mix(alb*(.75+.5*nz.x),alb*1.7+vec3(.05,.036,.02),w*.8); rough=clamp(rough+.1-.24*w+.2*(nz.z-.5),.3,1.); } else
#endif
  if(fL==10.||fL==14.){ alb=mix(alb,vec3(.42,.41,.4)*(.8+.4*nz.y),wear*.8); metal=mix(metal,1.,wear*.85); rough=mix(rough,.36,wear*.7); }
  if(organic){ alb*=mix(vec3(.5,.42,.48),vec3(1.12),sat(ao*1.25-.12)); if(!horn) rough=mix(rough,meat?.2:.28,.45*a.a);
    // a finer second layer: pores, fibres and ridges that hold up close to
    vec3 q=abs(on); vec2 fp=q.x>q.y&&q.x>q.z?vO.yz:q.y>q.z?vO.xz:vO.xy; float fl=shell?16.:horn?18.:meat?17.:19.; fp*=horn?5.:6.7; vec4 fa=texture(uAlb,vec3(fp,fl),-.6*step(uFine,.99)),fn=texture(uNrm,vec3(fp,fl)); vec2 fb=(fn.xy*2.-1.)*.75; b+=q.x>q.y&&q.x>q.z?vec3(0,fb):q.y>q.z?vec3(fb.x,0,fb.y):vec3(fb,0); alb*=.62+.76*fa.a; ao*=.7+.3*smoothstep(.2,.6,fa.a);
    // plates and horns are pale and dry where they rub, dark and wet in the joints
    if(shell||horn){ float rub=smoothstep(.25,.8,vA.y+(a.a-.5)*.4+(nz.x-.5)*.35); alb=mix(alb,min(alb*2.1+vec3(.03,.026,.022),vec3(.75)),rub*.62); rough=mix(rough,.46,rub*.5); }
  }
  float grime=sat((1.-ao)*1.1+vA.z*.35)*(organic?.35:.6)*(.6+.8*nz.y); alb=mix(alb,alb*vec3(.22,.17,.13),grime*(1.-glow)); rough=mix(rough,.9,grime*.5);
  vec3 n=on+(clear?(nz-.5)*.16:b*(organic?.8:fL==11.?.55:.4)); bool who=fR.a>3.;
#ifdef FIGURES
  w0=texelFetch(uWho,ivec2(fW,0),0); w1=texelFetch(uWho,ivec2(fW,1),0); w2=texelFetch(uWho,ivec2(fW,2),0); w3=texelFetch(uWho,ivec2(fW,3),0); bool fig=fW>0,cloth=fL==11.; float shine=fL==14.?1.:fL==10.?.42:fL==16.?.4:organic?.2:0.,dusty=0.,id=abs(w2.w),damp=0.,burnt=0.,hot=0.,fuzz=0.;
  if(fig){ who=who||w2.w<0.;
    if(cloth){ // it hangs in folds, which are darker inside, and has a nap that catches the light
      vec3 q=vec3(vO.x*1.5+vO.z*1.6,vO.y*1.5-vO.z*1.2,vO.z*2.4+vO.x*1.3)+id,g=lean(q,.012); float f=texture(uNoise,q).x-.5,cr=1.-smoothstep(0.,.1,abs(f)); g*=sign(f)*(1.-smoothstep(.02,.2,abs(f))); g=vec3(g.x*1.5+g.z*1.3,g.y*1.5,g.x*1.6-g.y*1.2+g.z*2.4); g-=dot(g,on)*on; n-=g*.09; alb*=1.08-.36*cr; ao*=1.-.4*cr; fuzz=1.; }
    else if(fL==14.||fL==10.){ // scratches, dents, and corners polished by use
      vec3 g=lean(vO*2.3+id,.02); g-=dot(g,on)*on; n-=g*.075; float s=texture(uNoise,vO*vec3(9.,1.3,2.1)+id).y; float cut=smoothstep(.62,.7,s)*(1.-glow); alb=mix(alb,fL==10.?vec3(.4,.39,.38):alb*1.5+.04,cut*.24*fK); rough=clamp(rough*(fL==10.?.62:.55)+.16*(nz.y-.5),.1,1.); alb*=mix(.72,1.18,smoothstep(.3,.75,vA.y+.4*(nz.z-.5))); }
    // what the place has left on them. Up: the part that faces the sky, where dust lies
    float up=dot(r2,on)/max(length(r2),1e-3),z=vP.z;
    dusty=w2.z*sat(.3+.75*max(up,0.)+.5*(1.-smoothstep(.05,.42,z))+(nz.x-.5)*1.1+(1.-ao)*.5)*(1.-glow); 
    float wetA=floor(w3.a*.5+.01)*.05; hot=fract(w3.a*.5)*2.; float rim=w2.x+(nz.y-.5)*.09; damp=max(w2.y*(1.-smoothstep(rim-.03,rim+.035,z)),wetA*(.82+.18*smoothstep(.35,.6,nz.x)))*(1.-glow);
    burnt=w0.a*smoothstep(.62-.42*w0.a,.92-.42*w0.a,texture(uNoise,vO*1.35+id*2.).y+.35*nz.x)*(1.-glow);
    alb=mix(alb,w3.rgb*(.7+.6*nz.y),dusty*.72); rough=mix(rough,.95,dusty*.8); metal*=1.-dusty*.7;
    alb=mix(alb,vec3(.012,.01,.009),burnt*.86); rough=mix(rough,.88,burnt*.7); metal*=1.-burnt*.75;
    alb*=1.-damp*(cloth?.66:.42); rough=mix(rough,.22,damp*.9); n=mix(n,on+(nz-.5)*.1,damp*.6); shine=max(shine,damp*.9); }
#endif
  float fz=who?fR.a-4.:fR.a; if(fz>.01){ float ice=sat(fz*1.3-.35*nz.z); alb=mix(alb,vec3(.42,.66,.8)*(.7+.5*nz.x),ice*.85); rough=mix(rough,.1,ice); metal*=1.-ice; n+=(nz-.5)*.6*ice; }
  vec3 N=normalize(vec3(dot(r0,n),dot(r1,n),dot(r2,n))); float fr=pow(1.-sat(dot(N,VC)),2.5);
  vec3 gc=fine?fG.rgb:mix(vC.rgb,fG.rgb,vC.a); float face=sat(dot(N,VC)); float body=organic?.2*(.1+1.3*face*face)*(1.-.7*smoothstep(.48,.76,a.a))*(.5+nz.y):1.; if(organic){ gc=mix(gc*gc*.9,gc*1.05+vec3(.05,.04,.015)*face*face,face); alb=mix(alb,gc*(.1+.4*a.a),sat(glow*2.2)); } vec3 em=gc*glow*6.*fG.a*(.75+.5*nz.x)*body+fR.rgb*fr*(.75+.5*nz.y)+vec3(1.,.85,.7)*fT.a*(1.6+3.*fr)+vec3(.25,.6,.9)*fz*fr*1.2;
  // their light is hottest along the middle and dies towards the edge, where it is nearly dark
  em+=cool*6.*fG.a; if(fine&&!cold){ float h=smoothstep(.25,.97,abs(dot(normalize(vec3(dot(r0,on),dot(r1,on),dot(r2,on))),VC))),w=1.+.9*sat(1.-3.*dot(gc,vec3(.2,.7,.1))); em+=((gc*(.06+.94*h)+gc.r*vec3(0,.17,.01)*h*h)*glow*w+gc*pow(vA.w,5.)*.1*w)*6.*fG.a-gc*glow*6.*fG.a*(.75+.5*nz.x)*body; }
#ifdef FIGURES
  if(fig){ vec3 S=normalize(vec3(dot(r0,on),dot(r1,on),dot(r2,on))); float turn=1.-sat(dot(S,VC)),side=sat(dot(S,w1.xyz)*.8+.3); // the edge itself: thin, only on the side the light comes from, and on paint in the colour of the paint, or a blue marine turns white
    em+=w0.rgb*(fL==10.?.35+alb*1.3:vec3(1.))*smoothstep(.56,.93,turn)*side*(.5+.5*ao)*(1.+.8*damp)*(1.-.6*burnt)*1.5; em+=w0.rgb*alb*fuzz*turn*turn*side*1.4*(1.-damp);
    if(shine>0.){ float sp=pow(sat(dot(reflect(-VC,N),w1.xyz)),mix(90.,14.,sat(rough*1.6))); em+=w0.rgb*mix(fL==10.?alb*1.6+.12:vec3(1.),alb*2.,metal)*sp*shine*2.6*(.3+.7*ao)*(1.-dusty)*(1.-burnt); } // the lamp itself, seen in polished metal
    if(hot>.01) { float q=burnt*(1.-burnt)*4.,s=texture(uNoise,vO*9.+id).x; em+=vec3(1.,.17,.02)*q*q*hot*hot*smoothstep(.64,.78,s)*2.2; } }
#endif
#ifdef STUDIO
  vec3 V=uEye,c=gc*gc*glow*2.6+gc*glow*.55+cool*1.6; if(fine&&!cold){ float h=smoothstep(.25,.97,abs(dot(normalize(vec3(dot(r0,on),dot(r1,on),dot(r2,on))),V))); c=(gc*(.05+.95*h)+gc.r*vec3(0,.17,.01)*h*h)*glow*1.5+gc*pow(vA.w,5.)*.17; } fr=pow(1.-sat(dot(N,V)),2.5);
  c+=brdf(alb,rough,metal,N,V,normalize(uKey),.1)*vec3(1.,.93,.82)*5.*(.35+.65*ao); c+=brdf(alb,rough,metal,N,V,normalize(vec3(.9,.4,.15)),.2)*mix(vec3(.45,.65,1.)*4.,vec3(1.,.72,.45)*1.7,uOld); c+=brdf(alb,rough,metal,N,V,normalize(vec3(.1,-.9,.5)),.2)*vec3(1.,.8,.6)*2.;
  vec3 f0=mix(vec3(.04),alb,metal); c+=(alb*(1.-metal)*vec3(.34,.38,.46)+envir(reflect(-V,N),rough,mix(vec3(.55,.6,.7),vec3(.46,.39,.3),uOld),mix(vec3(.75,.7,.62),vec3(.62,.5,.36),uOld))*(f0+(1.-f0)*fr*.6*(1.-rough)))*ao; c+=mix(vec3(.3,.5,.75)*.25,vec3(.5,.36,.2)*.08,uOld)*fr;
  c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14); oC=vec4(pow(sat(c),vec3(1./2.2)),1.);
#else
  put(alb,ao*mix(1.,a.a*.5+.6,.5),N,sat(rough),organic?-(meat?.95:shell?.4:horn?.45:.65)*(1.-fz):metal,em,fV); if(who) o1.z+=4.; o3=vec4(vMv,0.,1.);
#endif
}`;

// ---------- shadows: each lamp looks straight down from above ----------
const SHADOW_BODY = `uniform vec4 uL; uniform float uSpread; uniform mat4 uSun; uniform bool uIsSun;
void put(vec3 p){ if(uIsSun){ gl_Position=uSun*vec4(p,1.); return; } float w=uL.z-p.z,n=.12,f=uL.z+.6; gl_Position=vec4((p.xy-uL.xy)/uSpread,(w*(f+n)-2.*f*n)/(f-n),w); }`;
export const SHADOW_LEVEL_VS = `layout(location=0) in vec3 aP; ${SHADOW_BODY} void main(){ put(aP); }`;
export const SHADOW_MODEL_VS = `${MODEL_IN} ${SHADOW_BODY} void main(){ vec4 p=vec4(aP,1.); put(vec3(dot(i0,p),dot(i1,p),dot(i2,p))); }`;
export const SHADOW_FS = `void main(){}`;

// ---------- light ----------
const GREAD = `uniform sampler2D g0,g1,g2,gz; uniform sampler3D uNoise;`;
export const AO_FS = `${CAM} uniform sampler2D g1,gz; uniform vec2 uPx; in vec2 uv; out float o;
void main(){ float z=texture(gz,uv).r; if(z>=.9999){o=1.;return;} vec3 P=unproj(uv*2.-1.,z),N=deoct(texture(g1,uv).xy); float a=ign(gl_FragCoord.xy)*6.2832,occ=0.; for(int i=0;i<10;i++){ float r=(float(i)+.6)/10.; r=r*r*.62+.03; a+=2.39996; vec2 s=uv+vec2(cos(a),sin(a))*r*.5*uCam.zw; float z2=texture(gz,s).r; vec3 v=unproj(s*2.-1.,z2)-P; float l=length(v); occ+=max(0.,dot(N,v)/(l+.02)-.12)*smoothstep(.75,.1,l); } o=sat(1.-occ*.2); }`;
export const BASE_FS = `${CAM}${GREAD}${BRDF} uniform sampler2D uAO; uniform vec2 uPx; uniform vec3 uSky,uSide,uVoid; uniform vec4 uSunDir; uniform vec3 uSunCol; uniform sampler2DShadow uSunMap; uniform mat4 uSun; uniform sampler2D uStrips; uniform vec4 uHall; uniform vec2 uLevel; uniform float uLid; uniform vec4 uGap[6]; in vec2 uv; out vec4 o;
#ifdef BOUNCE
uniform sampler2D uBounce,uMirror,uReach,uPrev; uniform vec2 uGrid,uPan; uniform vec3 uGive,uGone; // uGone: how far the camera went since the grid was worked out, which in town is only every other frame
#ifdef AIR
uniform sampler2D uSteam; vec4 steam=vec4(0); // mist and smoke in front of each spot (air.js)
#define STEAM(q,v) steam+=texelFetch(uSteam,q,0)*(v)
// What lies far below, where there is no floor (shape.js). It moves slower than the floor as you walk, so it looks as deep as it is. murk: slow banks of darkness, which also hide where the picture comes round again
uniform sampler2D uFarPic; uniform vec4 uFar; uniform float uFarKind;
vec3 beyond(vec2 ndc,float f){ vec2 s=uCam.xy*uFar.x+ndc/uCam.zw,u=s*uFar.yz; vec4 t=textureLod(uFarPic,u,0.); vec3 c=t.rgb*t.rgb; if(t.a>.02){ float k; if(uFarKind>.5&&uFarKind<1.5) k=.35+1.6*texture(uNoise,vec3(s.x*1.9,s.y*.22+uTime*.55,.3)).x*texture(uNoise,vec3(s.x*4.1,s.y*.4+uTime*.9,.7)).y*2.; else k=.72+.5*texture(uNoise,vec3(floor(s*2.)*.37,uTime*.35)).x; c*=mix(1.,k,t.a); } float murk=smoothstep(.34,.66,texture(uNoise,vec3(s*mat2(.83,-.56,.56,.83)*.0171,uTime*.004)).x); return c*uFar.w*(.35+1.5*f)*(.16+1.25*murk)+uVoid*f*f*2.; }
#else
#define STEAM(q,v)
#endif
// The grid is coarse, so of the four spots around a pixel only those on the same surface count, or light would leak round the edges
void around(float z,out vec3 d,out vec4 m,out float t,out float sure){ t=0.; float t2=0.; vec2 p=(uv-uGone.xy)*uGrid-.5,f=fract(p); ivec2 b=ivec2(floor(p)),mx=ivec2(uGrid)-1; vec4 s=vec4(0),r=vec4(0); float w=0.; for(int i=0;i<4;i++){ ivec2 k=ivec2(i&1,i>>1),q=clamp(b+k,ivec2(0),mx); vec4 c=texelFetch(uBounce,q,0); vec2 g=mix(1.-f,f,vec2(k)); float v=(g.x*g.y+.002)*exp(-abs(c.a+uGone.z-z)*260.); s+=c*v; STEAM(q,v); r+=texelFetch(uMirror,q,0)*v; float h=texelFetch(uReach,q,0).r/max(texelFetch(uMirror,q,0).a,.02); t+=h*v; t2+=h*h*v; w+=v; } d=s.rgb/max(w,1e-6); m=r/max(w,1e-6); t/=max(w,1e-6); sure=exp(-max(t2/max(w,1e-6)-t*t,0.)*5.); 
#ifdef AIR
  steam/=max(w,1e-6);
#endif
  vec3 q=m.rgb/max(m.a,.004); m.rgb=q/max(1.-dot(q,vec3(.3,.59,.11)),.09)*m.a; if(w<1e-6){ d=vec3(0); m=vec4(0); } }
#endif
// uLid: daylight only comes through the gaps in uGap. uHall: the colour of the strip lights, and how bright they are. uStrips: how much of that reaches each tile
void main(){ float z=texture(gz,uv).r; vec2 ndc=uv*2.-1.;
  if(z>=.9999){ vec3 q=unproj(ndc,.5); float f=texture(uNoise,vec3(q.xy*.05,uTime*.012)).x*texture(uNoise,vec3(q.xy*.13+.3,uTime*.02)).y;
#ifdef AIR
    o=vec4(beyond(ndc,f),0.); return;
#endif
    o=vec4(uVoid*f*f*2.,0.); return; }
  vec4 a=texture(g0,uv),b=texture(g1,uv),e=texture(g2,uv); if(b.z>3.) b.z-=4.; vec3 alb=a.rgb*a.rgb,N=deoct(b.xy),P=unproj(ndc,z),V=VC; float ao=0.; for(int i=0;i<4;i++) ao+=texture(uAO,uv+(vec2(i&1,i>>1)*2.-1.)*uPx*1.0).r; ao*=.25; float occ=a.a*ao;
  vec3 up=mix(uSide*.45,uSky,N.z*.5+.5),env=vec3(0); if(uHall.w>.004){ float k=texture(uStrips,P.xy*uLevel).r*uHall.w; env=uHall.rgb*k; up+=env*(.26+.74*sat(N.z*.62+.38)); } float nv=sat(dot(N,V)); float mt=max(b.w,0.),ss=max(-b.w,0.); vec3 f0=mix(vec3(.04),alb,mt),F=f0+(max(vec3(1.-b.z),f0)-f0)*pow(1.-nv,5.);
  vec3 far=envir(reflect(-V,N),b.z,uSky*1.5+env*1.3,uSide*1.3+env*.5)*F*occ*mix(1.,ao,.5);
#ifdef BOUNCE
  vec3 near; vec4 mir; float reach,sure; around(z,near,mir,reach,sure);
  float clear=smoothstep(.36,.14,b.z)*smoothstep(.1,.5,mir.a)*sure*.8; if(clear>0.){ vec3 M=N.z>.6?normalize(vec3(N.xy*.35,N.z)):N; vec2 at=proj(P+reflect(-V,M)*reach).xy*.5+.5-uPan; vec2 in2=smoothstep(vec2(0),vec2(.03),at)*smoothstep(vec2(0),vec2(.03),1.-at); mir.rgb=mix(mir.rgb,min(max(textureLod(uPrev,at,0.).rgb,0.),vec3(7.))*mir.a,clear*in2.x*in2.y); } vec3 give=alb*uGive.x/(1.+alb*(uGive.x-1.)); // never more than came in, or it would build up for ever
  up*=uGive.z; far=far*(1.-mir.a)+mir.rgb*min(F*mix(uGive.y*mix(.55,1.,smoothstep(.05,.13,b.z))*mix(1.,.6,smoothstep(.13,.28,b.z)),1.,mt),vec3(.8))*mix(1.,a.a,.5); vec3 c=alb*(1.-mt)*up*occ+give*(1.-mt)*near*mix(1.,occ,.6)+far;
#else
  vec3 c=alb*(1.-mt)*up*occ+far;
#endif
  if(ss>0.){ float ed=pow(1.-nv,3.); c+=ss*alb*vec3(.4,.16,.14)*uSky*occ+envir(reflect(-V,N),.2,uSky*1.8,uSide*1.6)*(.035+.5*ed)*occ+(alb+.03)*uSky*ed*sat(N.z*.6+.5)*2.2*ao; }
  // moonlight. Under the roof hardly any gets through, so there is next to nothing to soften and three samples do
  if(uSunDir.w>0.){ vec4 s=uSun*vec4(P+N*.05,1.); vec3 q=s.xyz*.5+.5; float sh=0.,g=1.,r0=ign(gl_FragCoord.xy)*6.28; if(uLid>.5){ g=0.; vec2 q2=P.xy-uSunDir.xy/uSunDir.z*P.z; for(int i=0;i<6;i++){ vec2 d=q2-uGap[i].xy; d=vec2(d.x*.8+d.y*.6,d.y*.8-d.x*.6); vec2 e2=uGap[i].zw-abs(d); g=max(g,smoothstep(0.,.3,e2.x)*smoothstep(0.,.3,e2.y)*(.35+.65*smoothstep(.06,.14,abs(fract(d.x*1.1)-.5)))); } g=.05+.95*g; }
    int n=g>.06?10:3; for(int i=0;i<n;i++){ float t=sqrt((float(i)+.5)/float(n))*1.6/2048.*1.6; r0+=2.39996; sh+=texture(uSunMap,vec3(q.xy+vec2(cos(r0),sin(r0))*t,q.z-.0012)); } sh*=g*10./float(n); c+=brdf(alb,b.z,mt,N,V,uSunDir.xyz,.1)*uSunCol*sh*.1*mix(1.,ao,.6); }
  c+=e.rgb*e.rgb*12.;
#ifdef AIR
  c=c*(1.-steam.a)+steam.rgb;
#endif
#ifdef AIR
  if(e.a<.16){ vec3 q=unproj(ndc,.5); float f=texture(uNoise,vec3(q.xy*.05,uTime*.012)).x*texture(uNoise,vec3(q.xy*.13+.3,uTime*.02)).y,k=1.-smoothstep(0.,.16,e.a); o=vec4(c*e.a+beyond(ndc,f)*k*k,0.); return; } // the last of the floor fades into what is below it
#endif
  o=vec4(c*e.a,0.); }`;
// Point lights are boxes on screen, so each one only costs the pixels it can reach
export const LIGHT_VS = `${CAM}
#ifdef SHADOW
uniform vec4 uL; uniform vec4 uLC;
#else
layout(location=0) in vec4 iL; layout(location=1) in vec4 iC;
#endif
flat out vec4 fL; flat out vec4 fC;
void main(){
#ifdef SHADOW
  fL=uL; fC=uLC;
#else
  fL=iL; fC=iC;
#endif
  vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec2 c=vec2((dot(fL.xyz,VR)-uCam.x)*uCam.z,(dot(fL.xyz,VU)-uCam.y)*uCam.w); gl_Position=vec4(c+q*fL.w*uCam.zw,0.,1.); }`;
export const LIGHT_FS = `${CAM}${GREAD}${BRDF} uniform vec2 uRes; uniform float uFog; flat in vec4 fL; flat in vec4 fC; out vec4 o;
#ifdef SHADOW
uniform float uNear; uniform sampler2DShadow uAtlas; uniform vec4 uSlot; uniform float uSpread; uniform float uSoft;
float lit(vec3 p,float j){ float w=fL.z-p.z; if(w<.13) return 1.; vec2 q=(p.xy-fL.xy)/(uSpread*w); if(max(abs(q.x),abs(q.y))>.985) return 1.; float n=.12,f=fL.z+.6,z=((w*(f+n)-2.*f*n)/(f-n))/w*.5+.5; float s=0.; q=q*.5+.5; float r=j*6.2832; for(int i=0;i<TAPS;i++){ float t=sqrt((float(i)+.5)/float(TAPS))*uSoft; r+=2.39996; vec2 u=clamp(q+vec2(cos(r),sin(r))*t,.004,.996); s+=texture(uAtlas,vec3(uSlot.xy+u*uSlot.zw,z-.0009)); } return s/float(TAPS); }
// One sample is enough for light in the air
float clear1(vec3 p){ float w=fL.z-p.z; if(w<.13) return 1.; vec2 q=(p.xy-fL.xy)/(uSpread*w); if(max(abs(q.x),abs(q.y))>.985) return 1.; float n=.12,f=fL.z+.6,z=((w*(f+n)-2.*f*n)/(f-n))/w*.5+.5; return texture(uAtlas,vec3(uSlot.xy+(q*.5+.5)*uSlot.zw,z-.0009)); }
#endif
void main(){ vec2 uv=gl_FragCoord.xy/uRes; float z=texture(gz,uv).r; if(z>=.9999) discard; vec4 e=texture(g2,uv); if(e.a<.004) discard; vec3 P=unproj(uv*2.-1.,z); vec3 L=fL.xyz-P; float R=fL.w,d2=dot(L,L),who=-1.; vec3 c=vec3(0);
  float j=ign(gl_FragCoord.xy);
  if(d2<R*R){ vec4 a=texture(g0,uv),b=texture(g1,uv); who=step(3.,b.z); b.z-=who*4.; vec3 N=deoct(b.xy); float w=d2/(R*R); w=sat(1.-w*w); float at=w*w/(d2*.9+.35); vec3 l=normalize(L); float s=1.;
#ifdef SHADOW
    at=w*w/(d2*.9+uNear);     s=dot(N,l)>-.12||b.w<-.01?lit(P+N*.045+l*.02,j):0.;
#endif
    vec3 al=a.rgb*a.rgb; if(s>0.) c=brdf(al,b.z,max(b.w,0.),N,VC,l,.12)*fC.rgb*at*s*mix(.55,1.,a.a); if(b.w<-.01) c+=flesh(al,-b.w,N,VC,l)*fC.rgb*at*mix(.35,1.,s)*mix(.4,1.,a.a); }
  // glow in the dusty air between the camera and the surface
  float t0=dot(P-fL.xyz,VC); vec3 cr=P-fL.xyz-VC*t0; float h2=dot(cr,cr),k=sat(1.-h2/(R*R)); if(k>.004&&uFog*fC.a>.0002){ float h=sqrt(h2+.09),far=R*.9,x0=clamp(t0,-far,far); float I=(atan(far/h)-atan(x0/h))/h; vec3 mid=P+VC*max(0.,-t0)*.6; float dust=.35+1.3*texture(uNoise,mid*.21+vec3(uTime*.02,uTime*.013,-uTime*.03)).x*texture(uNoise,mid*.07-uTime*.01).y*2.;
#ifdef SHADOW
    if(uFog*fC.a>.0004){ float v=0.,top=min(max(-t0,0.)+1.8,4.); for(int i=0;i<5;i++) v+=clear1(P+VC*(top*(float(i)+j)/5.)); dust*=v/5.; }
#endif
    if(who<0.) who=step(3.,texture(g1,uv).z); c+=fC.rgb*I*k*k*uFog*fC.a*dust*(1.-.7*who); }
  o=vec4(c*e.a,0.); }`;

// ---------- Gaussian splats: smoke, fire, sparks, plasma ----------
export const SPLAT_VS = `${CAM} layout(location=0) in vec4 iP; layout(location=1) in vec4 iA; layout(location=2) in vec4 iC; layout(location=3) in vec4 iX; uniform vec4 uLP[12]; uniform vec4 uLK[12]; uniform vec3 uSky; out vec2 q; flat out vec4 fC; flat out vec4 fX; out float vD;
void main(){ q=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.); vec2 a=vec2(dot(iA.xyz,VR),dot(iA.xyz,VU)); float b=iA.w,l=length(a),mj=sqrt(l*l+b*b); vec2 d=l>1e-4?a/l:vec2(cos(iX.y*6.28),sin(iX.y*6.28)); vec2 o=(d*q.x*mj+vec2(-d.y,d.x)*q.y*b)*2.2;
  vec4 p=proj(iP.xyz); p.xy+=o*uCam.zw; gl_Position=p; vD=dot(iP.xyz,VC); vec3 c=iC.rgb; if(iX.x>.5){ vec3 s=uSky*2.2; for(int i=0;i<12;i++){ vec3 v=uLP[i].xyz-iP.xyz; float dd=dot(v,v),w=sat(1.-dd/(uLP[i].w*uLP[i].w)); s+=uLK[i].rgb*w*w/(dd*.9+.6)*.24; } c*=s; } fC=vec4(c,iC.a); fX=iX; }`;
export const SPLAT_FS = `${CAM} uniform sampler2D gz; uniform sampler3D uNoise; uniform vec2 uRes; in vec2 q; flat in vec4 fC; flat in vec4 fX; in float vD; out vec4 o;
void main(){ float r=dot(q,q); if(r>1.) discard; float g=exp(-4.6*r)-.01; if(fX.z>0.){ vec3 n=texture(uNoise,vec3(q*.42+fX.y*7.,fX.y*3.+uTime*.25)).xyz; g*=smoothstep(fX.z*.75,fX.z*.75+.3,n.x*.75+n.y*.35+g*.35); } float z=texture(gz,gl_FragCoord.xy/uRes).r,sd=uD0-(z*2.-1.)*40.; float f=sat((vD-sd)/fX.w+.55); float a=g*fC.a*f; if(a<.0015) discard;
  // x: 0 glows and adds light, 1 lit smoke that hides what is behind it
  // glowing splats partly cover each other, so a pile of them settles on a colour and does not burn out to white
  if(fX.x>.5) o=vec4(fC.rgb*a,a); else { float A=1.-exp(-a*.9); vec3 c=fC.rgb*(fX.z>0.?.55+1.5*A*A:.8+1.5*A); if(fX.z>0.) c.g+=c.r*A*A*.16; o=vec4(c*A,A*(fX.z>0.?.72:.4)); } }`;
// ---------- shapes drawn on the ground ----------
export const GROUND_VS = `${CAM} layout(location=0) in vec4 iP; layout(location=1) in vec4 iC; layout(location=2) in vec4 iX; out vec2 q; out vec3 vP; flat out vec4 fC; flat out vec4 fX; flat out float fR; void main(){ q=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*1.25; vP=iP.xyz+vec3(q*iP.w,0.); fR=iP.w; fC=iC; fX=iX; gl_Position=proj(vP); }`;
export const GROUND_FS = `${CAM} uniform sampler2D gz; uniform sampler3D uNoise; uniform vec2 uRes; in vec2 q; in vec3 vP; flat in vec4 fC; flat in vec4 fX; flat in float fR; out vec4 o;
void main(){ float r=length(q),an=atan(q.y,q.x),z=texture(gz,gl_FragCoord.xy/uRes).r,sd=uD0-(z*2.-1.)*40.,dv=dot(vP,VC)-sd; int t=int(fX.x+.5); float a=0.,k=fX.y,cover=0.; vec3 c=fC.rgb; float px=fwidth(r); vec3 n=texture(uNoise,vec3(vP.xy*.55,uTime*.35)).xyz,n2=texture(uNoise,vec3(vP.xy*1.3+n.xy*.2,-uTime*.5)).xyz; float show=t==4?sat(dv*4.+1.):smoothstep(-.32,-.12,dv);
  if(t==0){ float w=mix(.02,.12,fX.z)*(1.-k*.6); a=exp(-pow((r-.96)/w,2.))+.35*smoothstep(.3,.96,r)*step(r,.96)*fX.z; a*=.55+.9*n.x; } // shock ring
  else if(t==1){ float e=smoothstep(px*2.+.012,0.,abs(r-.985)); float hex=smoothstep(.42,.5,abs(fract(r*4.-uTime*1.2)-.5)); float tick=step(.5,fract(an*3.8197+uTime*.5))*step(.9,r)*step(r,.96); a=e*1.6+step(r,.98)*(.09+.1*hex)+step(r,k)*.2+smoothstep(.06,0.,abs(r-k))*.8+tick*.9; a*=step(r,1.); } // danger marker, fills as it counts down
  else if(t==2){ float f=smoothstep(1.02,.55,r+(n.x-.5)*.7); float hot=smoothstep(.45,.8,n2.x*.7+n.y*.5); c=mix(vec3(.8,.1,.01),vec3(1.,.42,.08),hot); a=f*(.1+.75*hot)*k; cover=f*.6*k; } // burning ground
  else if(t==3){ float f=smoothstep(1.02,.72,r+(n.x-.5)*.45); float bub=smoothstep(.62,.7,n2.y)*smoothstep(.8,.7,n2.y); a=f*(.28+.35*n.y+1.1*bub)*k; cover=f*.5*k;
    if(fX.z>.5){ vec2 e=mat2(.8,.6,-.6,.8)*vP.xy; vec3 g1=texture(uNoise,vec3(e*.27,uTime*.05)).xyz,g2=texture(uNoise,vec3(e.yx*.71+g1.xy*.5,uTime*.09)).xyz; float edge=r+(g1.x-.5)*.35,s=smoothstep(.34,.72,g2.x*.6+g1.y*.45); vec2 b=e*4.,id=floor(b); float h=fract(sin(dot(id,vec2(12.99,78.23)))*43758.55),ph=fract(uTime*(.35+h*.5)+h*7.),d=length(fract(b)-.5-(fract(h*vec2(17.3,41.7))-.5)*.4),ring=smoothstep(.045,0.,abs(d-ph*.27))*(1.-ph)*step(.55,h);
      f=smoothstep(1.02,.9,edge); c*=mix(vec3(.55,.75,.5),vec3(1.15,1.05,1.),s); a=f*(.05+.24*s*s+.55*ring+.3*smoothstep(.66,.97,edge))*k; cover=f*.6*k; } } // acid pool. On Ultra it swirls, bubbles pop in it and its edge is clear
  else if(t==9){ float f=smoothstep(1.02,.8,r+(n.x-.5)*.4); float cr=smoothstep(.035,.0,abs(n2.x-.5))+.6*smoothstep(.03,.0,abs(n.y-.52)); float gl=smoothstep(.72,.95,n2.z); c=mix(vec3(.05,.13,.2),vec3(.5,.85,1.),clamp(cr*.8+gl,0.,1.)); a=f*(.32+.9*cr+.8*gl)*k; cover=f*.5*k; } // frozen ground
  else if(t==4){ float d=mod(an-fX.y+6.28318*2.,6.28318); float arc=fX.z,s=d/arc; float in1=step(d,arc); float rad=smoothstep(.5,.97,r)*smoothstep(1.02,.96,r); float st=.45+.9*texture(uNoise,vec3(r*3.,s*.7,fX.w)).x; a=in1*rad*rad*pow(s,2.2)*st*.9+in1*smoothstep(.05,0.,abs(r-.95))*pow(s,1.5)*1.6; } // blade trail
  else if(t==5){ float e=smoothstep(px*1.6+.05,.0,abs(r-.93)); a=e*step(.42,fract(an*1.2732+uTime*.35))*1.3+.12*smoothstep(1.,.5,r)*step(r,.95); } // target ring
  else if(t==6){ float e=exp(-pow((r-.86)/.09,2.)); float ru=step(.35,fract(an*2.5465-uTime*.25))*smoothstep(.07,.02,abs(r-.7)); a=(e*(.5+.8*n.x)+ru*.7+smoothstep(.95,0.,r)*.22)*(.8+.2*sin(uTime*4.)); } // elite aura
  else if(t==10){ float w=.035/fR; a=exp(-pow((r-.97)/(w+px),2.)); } // how near is too near: one soft line
  else if(t==11){ float k2=fract(k),k3=fract(k+.5); a=(exp(-pow((r-k2)/.05,2.))*pow(1.-k2,1.5)+exp(-pow((r-k3)/.05,2.))*pow(1.-k3,1.5))*(.6+.8*n.x); } // ripples
  else if(t==12){ float f=smoothstep(1.02,.7,r+(n.y-.5)*.3); float w1=smoothstep(.016,0.,abs(n2.x-.5)),w2=smoothstep(.013,0.,abs(texture(uNoise,vec3(vP.xy*1.1,uTime*1.3)).y-.5)); a=f*(.05+(w1*.9+w2*1.6)*k)*(.75+.25*sin(uTime*37.)); } // live water
  else if(t==13){ float g=mod(an-fX.y+9.424778,6.2831853)-3.1415927,u=(g/fX.z*.5+.5)*4.; float d=u<1.?mix(fC.r,fC.g,u):u<2.?mix(fC.g,fC.b,u-1.):u<3.?mix(fC.b,fC.a,u-2.):mix(fC.a,fX.w,u-3.); a=smoothstep(1.,.78,abs(g)/fX.z)*smoothstep(d+.015,d-.05,r)*smoothstep(1.05,.1,r)*smoothstep(.0,.09,r)*(.62+.3*smoothstep(.8,.9,1.-abs(abs(g)/fX.z-.55)))*(.9+.2*n.x); o=vec4(vec3(1.,.93,.7)*a*.42*show,0.); return; } // a torch: how far it gets at five angles is in the colour
  else if(t==8){ o=vec4(0,0,0,.62*pow(sat(1.-r),1.4)*fC.a*show); return; } // contact shadow
  else { a=exp(-3.2*r*r); } // soft pool of light
  a*=fC.a*show; o=vec4(c*a*2.2,sat(cover)*fC.a*show); }`;
export const SHELL_FS = `${CAM} uniform sampler2D gz; uniform sampler3D uNoise; uniform vec2 uRes; in vec3 vP; in vec3 vN; in vec3 vO; flat in vec4 fT; flat in vec4 fG; flat in vec3 r0; flat in vec3 r1; flat in vec3 r2; out vec4 o;
void main(){ vec3 n=normalize(vec3(dot(r0,vN),dot(r1,vN),dot(r2,vN))); float f=pow(1.-abs(dot(n,VC)),2.2); float z=texture(gz,gl_FragCoord.xy/uRes).r,sd=uD0-(z*2.-1.)*40.; float hid=dot(vP,VC)<sd-.02?0.:1.; vec2 h=vec2(atan(vO.y,vO.x)*2.8,vO.z*7.); h.x+=mod(floor(h.y),2.)*.5; vec2 c=abs(fract(h)-.5); float cell=smoothstep(.4,.5,max(c.x*1.15,c.y)); float w=texture(uNoise,vO*1.3+vec3(0,0,-uTime*.5)).x; o=vec4(fG.rgb*(f*1.5+cell*(.12+.5*w)*(.3+f)+.03)*fG.a*hid,0.); }`;

// ---------- finishing ----------
export const DOWN_FS = `in vec2 uv; uniform sampler2D uT; uniform vec2 uPx; uniform float uFirst; out vec4 o; vec3 s(float x,float y){ return texture(uT,uv+vec2(x,y)*uPx).rgb; }
void main(){ vec3 a=s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.),b=s(-2.,-2.)+s(2.,-2.)+s(-2.,2.)+s(2.,2.),c=s(0.,-2.)+s(0.,2.)+s(-2.,0.)+s(2.,0.); vec3 r=a*.125+b*.03125+c*.0625+s(0.,0.)*.125; if(uFirst>0.){ float l=max(r.r,max(r.g,r.b)); r*=smoothstep(.55,2.2,l); r=min(r,vec3(24.)); } o=vec4(r,1.); }`;
export const UP_FS = `in vec2 uv; uniform sampler2D uT; uniform vec2 uPx; uniform float uK; out vec4 o; vec3 s(float x,float y){ return texture(uT,uv+vec2(x,y)*uPx).rgb; } void main(){ vec3 c=s(0.,0.)*4.+(s(1.,0.)+s(-1.,0.)+s(0.,1.)+s(0.,-1.))*2.+s(1.,1.)+s(-1.,1.)+s(1.,-1.)+s(-1.,-1.); o=vec4(c/16.*uK,1.); }`;
export const FINAL_FS = `${CAM} in vec2 uv; uniform sampler2D uT,uB; uniform vec4 uShock[6]; uniform vec3 uTint,uLift; uniform float uExp,uHurt,uSat; uniform vec2 uAsp,uPx,uGone; uniform float uSharp,uGrain,uPush; uniform vec2 uLean; out vec4 o; // uPush: how much of the picture is shown, when it is enlarged, and uLean: which part
#ifdef AIR
uniform sampler2D uHeat; uniform vec2 uLag; uniform sampler3D uNoise;
#endif
#ifdef COAT
uniform vec3 uShade,uBright; uniform vec4 uMix; // see coat.js
#endif
vec3 aces(vec3 x){ mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=a*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081); return sat(b*x); }
void main(){ vec2 at=uPush==1.?uv:.5+(uv-.5)*uPush+uLean,u=at; for(int i=0;i<6;i++){ if(uShock[i].w==0.) continue; vec2 d=(at-uShock[i].xy)*uAsp; d.y*=1.7; float l=length(d),e=(l-uShock[i].z)/.03; u-=normalize(d+1e-5)*exp(-e*e)*uShock[i].w*.012/uAsp; }
#ifdef AIR
  float hot=texture(uHeat,at-uLag).r; if(hot>.01){ vec2 w=(at*2.-1.)/uCam.zw+uCam.xy; vec3 n=texture(uNoise,vec3(w*vec2(1.15,.6)-vec2(0,uTime*.55),uTime*.21)).xyz; u+=(n.xy-.5)*hot*uAsp.yx*vec2(.0042/uAsp.x,.0034/uAsp.x); } // the air over a fire bends what is behind it
#endif
  vec2 v=(uv-.5); float ca=(.0008+uHurt*.006)*dot(v,v)*4.; vec3 c=vec3(texture(uT,u+v*ca).r,texture(uT,u).g,texture(uT,u-v*ca).b); vec3 nb=texture(uT,u+vec2(uPx.x,0)).rgb+texture(uT,u-vec2(uPx.x,0)).rgb+texture(uT,u+vec2(0,uPx.y)).rgb+texture(uT,u-vec2(0,uPx.y)).rgb; vec3 df=c-nb*.25; float lc=dot(c,vec3(.3,.59,.11)); c=max(c+df*uSharp/(1.+4.*abs(dot(df,vec3(.33)))/(lc+.03)),0.); vec3 bl=texture(uB,u-uGone).rgb;
#ifdef COAT
  c+=bl*uMix.w; c*=uExp*uTint; c=pow(aces(c),vec3(1./2.2)); float l=dot(c,vec3(.3,.59,.11)),sa=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)); c=sat(mix(vec3(l),c,uSat*(1.+uMix.x*(1.-sa)*(1.-sa))));
  c=mix(c,c*c*(3.-2.*c),.32+uMix.y*smoothstep(.08,.4,l)); vec3 g=c*mix(uShade,uBright,smoothstep(.06,.6,l)); c=g*dot(c,vec3(.3,.59,.11))/max(dot(g,vec3(.3,.59,.11)),1e-4); /* another colour, and exactly as bright */ c+=uLift*(1.-c)*(1.-c); c*=1.-smoothstep(.35,1.05,length(v*vec2(1.05,1.15))*1.35)*uMix.z;
#else
  c=c+bl*.11; c*=uExp*uTint; c=aces(c); c=pow(c,vec3(1./2.2)); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,uSat); c=mix(c,c*c*(3.-2.*c),.32); c+=uLift*(1.-c)*(1.-c); c*=1.-smoothstep(.35,1.05,length(v*vec2(1.05,1.15))*1.35)*.5;
#endif
  c+=(ign(gl_FragCoord.xy+fract(uTime)*61.)-.5)*uGrain; o=vec4(c,1.); }`;
/** Makes the finished picture as big as the screen when fewer pixels were drawn. Left to the browser it would only be smeared out. This looks at which way an edge runs, takes more from
    along it than from across it, and then brings the fine detail back up. uOff: the part of a pixel the camera has moved that the picture has not. */
export const FIT_FS = `in vec2 uv; uniform sampler2D uT; uniform vec2 uIn,uOff; uniform float uSharp,uGrain,uTime; out vec4 o;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); } float lum(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
ivec2 b,mx; vec3 at(int x,int y){ return texelFetch(uT,clamp(b+ivec2(x,y),ivec2(0),mx),0).rgb; }
vec2 f,R; float reach; vec2 str; vec3 sum; float W;
void add(vec2 q,vec3 c){ vec2 d=q-f; d=vec2(dot(d,R),dot(d,vec2(-R.y,R.x)))*str; float r=min(dot(d,d),reach),a=.4*r-1.,e=(reach==4.?.25:1./reach)*r-1.; a*=a; e*=e; float w=(1.5625*a-.5625)*e; sum+=c*w; W+=w; }
void main(){ vec2 p=(uv+uOff)*uIn-.5; b=ivec2(floor(p)); f=fract(p); mx=ivec2(uIn)-1;
  float grain=(ign(gl_FragCoord.xy+fract(uTime)*61.)-.5)*uGrain;
  vec3 F=at(0,0),G=at(1,0),J=at(0,1),K=at(1,1),lo4=min(min(F,G),min(J,K)),hi4=max(max(F,G),max(J,K)),near=mix(mix(F,G,f.x),mix(J,K,f.x),f.y),df=hi4-lo4; if(max(df.r,max(df.g,df.b))<.02){ o=vec4(near+grain,1.); return; } // nothing to see between these four, as in most of a dark mine: this saves nine tenths of the work
  vec3 B=at(0,-1),C=at(1,-1),E=at(-1,0),H=at(2,0),I=at(-1,1),L=at(2,1),N=at(0,2),O=at(1,2);
  float lb=lum(B),lc=lum(C),le=lum(E),lf=lum(F),lg=lum(G),lh=lum(H),li=lum(I),lj=lum(J),lk=lum(K),ll=lum(L),ln=lum(N),lo=lum(O); vec4 w=vec4((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y);
  vec4 gx=vec4(lg-le,lh-lf,lk-li,ll-lj),gy=vec4(lj-lb,lk-lc,ln-lf,lo-lg),mxx=max(abs(vec4(lg-lf,lh-lg,lk-lj,ll-lk)),abs(vec4(lf-le,lg-lf,lj-li,lk-lj))),mxy=max(abs(vec4(lj-lf,lk-lg,ln-lj,lo-lk)),abs(vec4(lf-lb,lg-lc,lj-lf,lk-lg)));
  vec4 sx=clamp(abs(gx)/(mxx+1e-4),0.,1.),sy=clamp(abs(gy)/(mxy+1e-4),0.,1.); vec2 g=vec2(dot(gx,w),dot(gy,w)); float edge=dot(sx*sx+sy*sy,w)*.5; edge*=edge; // a clean edge is 1, a mess is 0
  float l2=dot(g,g); R=l2<3e-5?vec2(1,0):g/sqrt(l2); float st=1./max(abs(R.x),abs(R.y)); str=vec2(1.+(st-1.)*edge,1.-.5*edge); reach=1./(.5-.29*edge); sum=vec3(0); W=0.;
  add(vec2(0,-1),B); add(vec2(1,-1),C); add(vec2(-1,0),E); add(vec2(0,0),F); add(vec2(1,0),G); add(vec2(2,0),H); add(vec2(-1,1),I); add(vec2(0,1),J); add(vec2(1,1),K); add(vec2(2,1),L); add(vec2(0,2),N); add(vec2(1,2),O);
  vec3 c=clamp(sum/W,lo4,hi4),soft=(B+C+E+H+I+L+N+O)*.0625+near*.5; vec3 room=(hi4-lo4)*.22+.012; float d=lum(c-soft); // a little past the brightest and darkest neighbour, but no halo
  c=clamp(c+(c-soft)*uSharp/(1.+3.*abs(d)),lo4-room,hi4+room); o=vec4(c+grain,1.); }`;
/** Joins many frames into one sharp, steady picture. Each frame is drawn from a slightly different spot, smaller than the screen; this
    pass lines the last picture up with this one, using how far everything moved, and adds the new samples to it. */
export const JOIN_FS = `in vec2 uv; uniform sampler2D uT,uOld,uMv,gz; uniform vec2 uIn,uOut,uJit,uPan; uniform float uKeep; out vec4 o;
#ifdef DEEP
uniform float uSlow; // what lies far below goes past slower than the floor does
#endif
float lum(vec3 c){ return dot(c,vec3(.25,.5,.25)); } vec3 ycc(vec3 c){ return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25))); } vec3 rgb(vec3 c){ return vec3(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z); }
float sat1(float x){ return clamp(x,0.,1.); } vec3 sq(vec3 c){ return c/(1.+lum(c)); } vec3 un(vec3 c){ return c/max(1.-lum(c),1e-3); }
void main(){
  vec2 x=uv*uIn+uJit,c0=floor(x)+.5; ivec2 ic=ivec2(c0),mx=ivec2(uIn)-1;
  float k=uOut.x/uIn.x; vec3 sum=vec3(0),m1=vec3(0),m2=vec3(0); float W=0.,best=0.,zb=2.,re=0.; ivec2 at=ic;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ ivec2 q=clamp(ic+ivec2(i,j),ivec2(0),mx); vec4 t=texelFetch(uT,q,0); vec3 c=ycc(sq(max(t.rgb,0.))); vec2 d=(c0+vec2(i,j)-x); float r=dot(d,d),w=exp(-2.3*r*max(1.,k*.8)); sum+=c*w; W+=w; best=max(best,exp(-2.*r*k*k)); m1+=c; m2+=c*c; re=max(re,t.a*step(r,1.2)); float z=texelFetch(gz,q,0).r; if(z<zb){ zb=z; at=q; } }
  vec3 cur=sum/W; m1/=9.; vec3 dev=sqrt(max(m2/9.-m1*m1,0.)); vec4 mv=texelFetch(uMv,at,0); 
#ifdef DEEP
  vec2 pv=uv-uPan*(zb>=.9999?uSlow:1.)-mv.xy;
#else
  vec2 pv=uv-uPan-mv.xy;
#endif
   float still=1.-smoothstep(.0,.004,length(mv.xy)),moves=step(1.5,length(mv.xy*uOut));
  if(uKeep<.5||any(lessThan(pv,vec2(0)))||any(greaterThan(pv,vec2(1)))){ o=vec4(un(rgb(cur)),1.+moves*64.); return; }
  // The last picture. The camera moves in whole pixels, so whatever stands still is copied exactly, however long you walk. What moves is looked up between the pixels, as sharply as that can be done
  vec2 p=pv*uOut,wh=floor(p)+.5; vec4 h; if(all(lessThan(abs(p-wh),vec2(.02)))) h=texelFetch(uOld,ivec2(p),0); else { vec2 f=fract(p-.5),t1=floor(p-.5)+.5,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2,t12=(t1+w2/w12)/uOut,t0=(t1-1.)/uOut,t3=(t1+2.)/uOut;
  h=texture(uOld,vec2(t12.x,t0.y))*(w12.x*w0.y)+texture(uOld,vec2(t0.x,t12.y))*(w0.x*w12.y)+texture(uOld,t12)*(w12.x*w12.y)+texture(uOld,vec2(t3.x,t12.y))*(w3.x*w12.y)+texture(uOld,vec2(t12.x,t3.y))*(w12.x*w3.y); h/=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y; }
  float was=step(40.,h.a); h.a-=was*64.; // 64 more: something was moving here. When it has gone, what it left behind is not the floor
  float gone=step(.5,was-moves);
  vec3 old=ycc(sq(max(h.rgb,0.))),e=dev*mix(mix(1.05,1.6,still),.45,gone)+.004,d=old-m1,u=abs(d/e); float mxu=max(u.x,max(u.y,u.z)); if(mxu>1.) old=m1+d/mxu;
  float n=min(max(h.a,1.),mix(mix(9.,22.,still),1.5,gone)); n=mix(n,1.5,sat1(re)); float a=(.35+.65*best)/(n*mix(.35,1.,best)+1.); a=clamp(a,.03,1.); vec3 c=mix(old,cur,a); o=vec4(un(rgb(c)),mix(n+best,n*.6,step(1.4,mxu)*(1.-still))+moves*64.); }`;
/** Blood, scorch and slime, stamped into a texture that covers the level. */
export const STAMP_VS = `layout(location=0) in vec4 iP; layout(location=1) in vec4 iC; uniform vec2 uLevel; out vec2 q; flat out vec4 fC; flat out float fS; void main(){ q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; fC=iC; fS=iP.w; gl_Position=vec4((iP.xy+q*iP.z)*uLevel*2.-1.,0.,1.); }`;
export const STAMP_FS = `in vec2 q; flat in vec4 fC; flat in float fS; uniform sampler3D uNoise; out vec4 o; void main(){ float r=length(q),an=atan(q.y,q.x); float n=texture(uNoise,vec3(q*.35+fS*3.1,fS)).x,sp=texture(uNoise,vec3(cos(an)*.5,sin(an)*.5,fS*1.7)).y; float a=smoothstep(1.,.15,r/(.45+sp*.75)+(n-.5)*.5); a*=fC.a; o=vec4(fC.rgb*a,a); }`;

export const S_PROGRAM = [MODEL_VS, MODEL_FS];
