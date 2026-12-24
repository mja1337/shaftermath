// Paints 35 tileable surface materials on the graphics card at startup: colour, height, normal, roughness and wear.
const TRI = `out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;
const NOISE = `
uvec2 pcg(uvec2 v){ v=v*1664525u+1013904223u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; return v; }
uniform float uSeed;
vec2 h2(vec2 p,float per){ p=mod(p,per); return vec2(pcg(uvec2(p+uSeed*37.+500.)))/4294967295.; }
float h1(vec2 p,float per){ return h2(p,per).x; }
float vn(vec2 p,float per){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  vec2 a=h2(i,per)*2.-1.,b=h2(i+vec2(1,0),per)*2.-1.,c=h2(i+vec2(0,1),per)*2.-1.,d=h2(i+1.,per)*2.-1.; vec2 g=fract(p);
  return mix(mix(dot(a,g),dot(b,g-vec2(1,0)),f.x),mix(dot(c,g-vec2(0,1)),dot(d,g-1.),f.x),f.y); }
float fbm(vec2 u,float per,int n){ float s=0.,a=.5; for(int i=0;i<n;i++){ s+=a*vn(u*per,per); per*=2.; a*=.5; } return s*1.4+.5; }
float ridge(vec2 u,float per,int n){ float s=0.,a=.5; for(int i=0;i<n;i++){ s+=a*(1.-abs(vn(u*per,per))*2.2); per*=2.; a*=.5; } return s; }
vec3 vor(vec2 u,float per,float j){ vec2 p=u*per,i=floor(p),f=fract(p); float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=h2(i+g,per); float d=length(g+.5+(o-.5)*j-f); if(d<a){b=a;a=d;id=fract(o.x*7.31+o.y*3.7);}else if(d<b)b=d; } return vec3(a,b,id); }
float sat(float x){return clamp(x,0.,1.);} float ss(float a,float b,float x){return smoothstep(a,b,x);}
float boxd(vec2 p,vec2 h){ vec2 q=abs(p)-h; return length(max(q,0.))+min(max(q.x,q.y),0.); }`;
const PAINT = `${NOISE}
in vec2 uv; uniform int uMat; layout(location=0) out vec4 oAlb; layout(location=1) out vec4 oSurf;
void main(){
  vec2 u=uv; float h=.5,rough=.8,metal=0.,ao=1.; vec3 c=vec3(.5); float g=fbm(u+uSeed,8.,5),fine=fbm(u,64.,3),big=fbm(u,3.,4);
  if(uMat==0){ // rock floor: packed dirt with stones pressed in
    vec2 w=u+vec2(fbm(u,5.,5),fbm(u+.37,5.,5))*.13; vec3 b=vor(w,4.,.95),v=vor(w*1.+.13,11.,1.),s=vor(u+.21,30.,1.); float tone=fbm(u+.6,2.,6),grit=fbm(u+.1,40.,4);
    float gap=(1.-ss(.0,.075+.05*g,b.y-b.x))*ss(.38,.6,fbm(u+.44,4.,4)),step1=b.z*.16; // broken slabs of bedrock, each at its own height
    float r1=.2+.24*v.z,d1=v.x+(grit-.5)*.12,st=step(.52,v.z)*(1.-ss(r1-.03,r1+.02,d1)),dome=sqrt(max(0.,1.-d1*d1/(r1*r1)))*st; // stones, rounded and half buried
    float r2=.16+.2*s.z,d2=s.x+(fine-.5)*.1,pb=step(.58,s.z)*(1.-ss(r2-.04,r2+.03,d2)),dome2=sqrt(max(0.,1.-d2*d2/(r2*r2)))*pb*(1.-st);
    h=.3+step1+(tone-.5)*.22+(g-.5)*.2+(grit-.5)*.13-gap*.2+dome*.24+dome2*.1;
    c=mix(vec3(.088,.068,.052),vec3(.2,.158,.12),sat(tone*.75+grit*.45-.1))*(.86+.28*b.z); c=mix(c,vec3(.17,.098,.055),ss(.58,.78,fbm(u+.8,5.,5))*.5);
    c=mix(c,mix(vec3(.15,.135,.12),vec3(.25,.225,.2),v.z)*(.62+.38*dome)*(.75+.5*grit),st*.85); c=mix(c,vec3(.23,.2,.17)*(.55+.45*dome2)*(.7+.5*fract(s.z*9.)),pb*(1.-st)*.7); c*=1.-gap*.55; c*=.72+.55*grit;
    rough=.9-.22*st*dome-.12*ss(.6,.4,tone); ao=(.5+.5*ss(.2,.5,h))*(1.-.45*gap)*(1.-.35*(1.-st)*(1.-ss(r1,r1+.13,d1))*step(.52,v.z));
  }else if(uMat==1){ // gravel
    vec3 v=vor(u,20.,1.),s=vor(u+.4,44.,1.); float a=ss(.0,.28,v.y-v.x); h=.2+a*(.45+.35*v.z)*(1.-v.x*.5)+(1.-a)*.2*ss(0.,.3,s.y-s.x); c=mix(vec3(.13,.11,.095),vec3(.36,.33,.3)*(.55+.7*v.z),a)*(.8+.4*fine); rough=.9; ao=.35+.65*a;
  }else if(uMat==2){ // floor plates, four different panels in each repeat
    vec2 q=u*2.,id=floor(q),p=fract(q)-.5; float k=h1(id+3.,2.),e=boxd(p,vec2(.485))+.02,sm=ss(-.012,.006,e); h=.6; metal=.85; rough=.46+.2*g;
    c=mix(vec3(.2,.22,.24),vec3(.3,.32,.34),g*.6+k*.4); float tread=0.; if(k<.55){ vec2 t=p*13.; vec2 ti=floor(t); t=fract(t)-.5; if(mod(ti.x+ti.y,2.)<.5)t=vec2(t.y,-t.x); t=mat2(.7071,.7071,-.7071,.7071)*t; tread=1.-ss(.0,.09,length(t*vec2(1.,3.4))-.33); tread*=step(boxd(p,vec2(.42)),0.); h+=tread*.12; }
    else { float in2=boxd(p,vec2(.34,.3)); h-=.07*(1.-ss(-.012,.0,in2)); h+=.05*(1.-ss(.0,.012,abs(in2-.03))); float ln=abs(fract(p.x*9.)-.5); if(in2<-.03&&k>.78) h-=.1*(1.-ss(.1,.17,ln)); }
    vec2 b=abs(p)-.44; float bolt=length(b); h+=.13*(1.-ss(.018,.026,bolt)); h-=.06*(1.-ss(.004,.006,abs(b.x+b.y*.3)))*step(bolt,.018);
    h-=sm*.45; float wear=ss(.5,.75,fbm(u,24.,4)+tread*.2-abs(p.x*p.y)*.4), rst=ss(.56,.72,fbm(u+.13,7.,5)+sm*.12); c=mix(c,vec3(.42,.43,.44),wear*.45); rough=mix(rough,.3,wear*.6); c=mix(c,vec3(.24,.115,.05)*(.6+.8*fine),rst*.75); metal*=1.-rst*.85; rough=mix(rough,.92,rst); ao=1.-sm*.7; c*=1.-sm*.6; float scr=ss(.6,.63,ridge(u*vec2(1.,3.),9.,3)-.18); h-=scr*.02;
  }else if(uMat==3){ // open grating
    vec2 q=u*2.,p=fract(q)-.5,t=fract(p*vec2(7.,14.))-.5; float e=boxd(p,vec2(.45)),hole=(1.-ss(-.02,.03,boxd(t,vec2(.36,.3))))*step(e,-.02); h=.62-hole*.6; metal=.9*(1.-hole); rough=.42+.3*g; c=mix(vec3(.29,.3,.31)*(.7+.5*g),vec3(.012),hole); float rst=ss(.55,.75,fbm(u,8.,5)); c=mix(c,vec3(.22,.1,.045),rst*.7*(1.-hole)); metal*=1.-rst*.7; ao=1.-hole*.9; h-=.2*ss(.45,.47,max(abs(p.x),abs(p.y)));
  }else if(uMat==4){ // living floor
    vec2 w=u+vec2(fbm(u,4.,4),fbm(u+.5,4.,4))*.16; vec3 v=vor(w,7.,.95); float cell=ss(0.,.35,v.y-v.x),vein=1.-ss(.0,.09,abs(ridge(w,3.,4)-.55)); h=.25+cell*.4*(1.-v.x*.6)+vein*.3+(fine-.5)*.08;
    c=mix(vec3(.11,.035,.05),vec3(.3,.1,.115),cell*(.5+.5*v.z)); c=mix(c,vec3(.46,.16,.15),vein*.65); c+=vec3(.12,.05,.02)*ss(.7,.95,v.z)*cell; rough=.34+.3*fine-.12*vein; ao=.4+.6*cell;
  }else if(uMat==5){ // town dust: hard ground, tyre tracks, grit
    float tr=fract(u.x*2.+vn(u*3.,3.)*.12); float track=ss(.12,.16,tr)*ss(.34,.3,tr)+ss(.62,.66,tr)*ss(.84,.8,tr); float lug=ss(.35,.5,abs(fract(u.y*24.+abs(tr-.5)*2.)-.5)); vec3 s=vor(u,34.,1.); float pb=ss(.05,.3,s.y-s.x)*step(.8,s.z);
    h=.5+big*.2+(fine-.5)*.15-track*(.08+.1*lug)*ss(.35,.6,fbm(u+.7,3.,3))+pb*.18; c=mix(vec3(.27,.2,.145),vec3(.4,.31,.225),big*.6+fine*.4); c*=1.-track*.18; c=mix(c,vec3(.42,.37,.31),pb*.7); rough=.93; ao=.75+.25*h;
  }else if(uMat==6){ // cliff
    vec2 w=u+vec2(fbm(u,4.,5),fbm(u+.31,4.,5))*.16; float lay=fbm(vec2(w.x,w.y*3.),3.,5),grit=fbm(u+.1,36.,4); vec3 a=vor(w,3.,1.),b=vor(w*1.+.17,8.,1.),d=vor(w+.4,19.,1.); // split blocks within blocks, each face broken at its own angle
    float face=a.z*.3+b.z*.2*(1.-b.x*.7)+d.z*.09*(1.-d.x),lip=1.-ss(0.,.09,a.y-a.x),cr=(1.-ss(0.,.045+.04*g,b.y-b.x))*ss(.47,.62,fbm(u+.52,5.,4)); h=.2+face+(lay-.5)*.4+(g-.5)*.22+(grit-.5)*.12-lip*.12-cr*.14;
    c=mix(vec3(.105,.083,.068),vec3(.25,.205,.168),sat(lay*.8+grit*.45-.12))*(.84+.2*a.z+.16*b.z); c=mix(c,vec3(.19,.105,.06),ss(.56,.76,fbm(vec2(u.x*2.,u.y)+.8,4.,5))*.45); c=mix(c,vec3(.33,.285,.24),ss(.62,.9,h)*.5); c*=1.-.4*cr-.22*lip; c*=.75+.5*grit;
    float ore=ss(.8,.9,fbm(u+.77,10.,4)); c=mix(c,vec3(.12,.15,.17),ore*.8); metal=ore*.6; rough=.88-ore*.45-.1*grit; ao=(.45+.55*ss(.15,.6,h))*(1.-.4*cr);
  }else if(uMat==7){ // wall panels
    vec2 q=u*vec2(2.,2.),id=floor(q),p=fract(q)-.5; float k=h1(id+9.,2.),e=boxd(p,vec2(.48,.485)),sm=ss(-.014,.004,e); h=.6-.4*sm; metal=.8; rough=.5+.15*g; c=mix(vec3(.17,.195,.215),vec3(.255,.28,.3),g*.6+k*.4);
    float inn=boxd(p-vec2(0,.02),vec2(.36,.34)); if(k<.5){ h+=.08*(1.-ss(-.02,.0,inn)); float s=abs(fract((p.y+.5)*8.)-.5); if(inn<-.05&&p.y>-.1) h-=.16*ss(.24,.32,s); } else { h-=.1*(1.-ss(-.02,.0,inn)); h+=.09*(1.-ss(.0,.014,abs(abs(p.x)-.16)))*step(inn,0.); }
    vec2 b=abs(p)-.435; h+=.12*(1.-ss(.016,.024,length(b))); float str=fbm(vec2(u.x*1.,u.y*.12),24.,4),rst=ss(.55,.8,str*.7+fbm(u,6.,4)*.45+sm*.1); c=mix(c,vec3(.21,.1,.045)*(.7+.6*fine),rst*.7); metal*=1.-rst*.8; rough=mix(rough,.9,rst); ao=1.-sm*.65; c*=1.-sm*.55;
  }else if(uMat==8){ // hive ribs
    vec2 w=u+vec2(fbm(u,4.,3),0.)*.12; float r=abs(fract(w.y*5.+vn(u*4.,4.)*.5)-.5)*2.; vec3 v=vor(w,12.,.9); h=.2+.55*pow(1.-r,.7)+.18*ss(0.,.3,v.y-v.x)+(fine-.5)*.06; c=mix(vec3(.09,.035,.05),vec3(.33,.14,.14),sat(h*1.1-.15)); c=mix(c,vec3(.42,.28,.2),ss(.75,.95,h)*.6); rough=.36+.25*fine; ao=.35+.65*ss(.2,.6,h);
  }else if(uMat==9){ // corrugated sheet
    float s=sin(u.x*6.28318*14.); h=.5+.3*s; float seam=ss(.485,.5,abs(fract(u.y*2.)-.5)); h-=seam*.2; metal=.35; c=vec3(.52)*(.82+.3*g); float str=fbm(vec2(u.x,u.y*.14),30.,4),rst=ss(.52,.76,str*.75+fbm(u,5.,5)*.4+seam*.15); c=mix(c,vec3(.27,.13,.06)*(.7+.7*fine),rst*.85); rough=mix(.5,.93,rst); metal*=1.-rst*.6; ao=.65+.35*ss(.2,.6,h);
  }else if(uMat==10){ // chipped paint, multiplied by the model colour
    float ch=ss(.62,.7,fbm(u,14.,5)),scr=ss(.6,.66,ridge(u*vec2(1.,1.),6.,2)-.36+fine*.1); h=.6-ch*.12-scr*.03+(fine-.5)*.03; c=vec3(.5)*(.9+.2*g)*(1.-ch*.22); rough=.42+.25*g+ch*.2; ao=1.;
  }else if(uMat==11){ // woven cloth
    vec2 t=u*48.; float a=sin(t.x*6.28318)*.5+.5,b=sin(t.y*6.28318)*.5+.5,ck=mod(floor(t.x)+floor(t.y),2.); float fold=fbm(u,4.,3); h=.3+.25*mix(a,b,ck)+.35*fold; c=vec3(.5)*(.72+.3*fold+.18*mix(a,b,ck))*(.9+.2*fine); rough=.95;
  }else if(uMat==12){ // skin and chitin
    vec2 w=u+fbm(u,5.,3)*.05; vec3 v=vor(w,15.,.9),s=vor(w,36.,1.); h=.3+.38*ss(0.,.35,v.y-v.x)+.14*ss(0.,.3,s.y-s.x)+.12*g; c=vec3(.5)*(.72+.4*ss(0.,.3,v.y-v.x))*(.85+.3*v.z); rough=.42+.25*fine; ao=.55+.45*ss(.0,.2,v.y-v.x);
  }else if(uMat==13){ // rust
    h=.4+fbm(u,12.,5)*.4; c=mix(vec3(.55,.33,.2),vec3(.42,.5,.55),ss(.45,.7,g)); c*=.7+.6*fine; rough=.9-.2*g; 
  }else if(uMat==14){ // brushed steel
    float br=fbm(vec2(u.x*.06,u.y),96.,3),scr=ss(.58,.62,ridge(u,7.,2)-.4+fine*.06); h=.5+(br-.5)*.14-scr*.05; c=vec3(.5)*(.86+.2*br+.1*g); rough=.4+.22*br+.12*g; c*=1.-.25*ss(.6,.8,fbm(u+.2,6.,4));
  }else if(uMat==16){ // shell: growth ridges, pits and pale worn patches
    vec2 w=u+vec2(fbm(u,5.,4),fbm(u+.4,5.,4))*.09; float gr=fbm(vec2(w.x*2.,w.y),9.,3),ln=.5+.5*sin((w.y*26.+gr*7.)*6.28318*.5); vec3 v=vor(w,34.,1.),q=vor(w+.3,11.,1.); float pit=(1.-ss(.0,.3,v.x))*step(.72,v.z),pl=ss(.0,.05,q.y-q.x);
    h=.42+.16*ln+.2*pl*(1.-q.x*.5)-.3*pit+(fine-.5)*.12; float pale=ss(.5,.72,fbm(u+.71,6.,5)); c=vec3(.5)*(.5+.34*ln*pl+.3*fine)*(.8+.35*q.z); c=mix(c,vec3(.74,.68,.6),pale*.28*pl); c*=1.-.5*pit; rough=.3+.2*fine+.2*pale; ao=.5+.5*pl-.4*pit;
  }else if(uMat==17){ // flesh: bundles of muscle under a net of veins
    vec2 w=u+vec2(fbm(u,3.,4),fbm(u+.6,3.,4))*.22; float fb=.5+.5*sin((w.y*22.+fbm(vec2(w.x*3.,w.y),6.,3)*5.)*6.28318*.5),fb2=fbm(vec2(w.x*2.,w.y*6.),16.,3); float ve=ridge(w+.2,4.,4)-.42,vn1=ss(.2,.42,ve),vs=ss(.12,.36,ridge(w+.7,9.,3)-.5); vec3 v=vor(w,24.,1.);
    h=.34+.2*fb+.14*fb2+.34*vn1+.12*vs+.05*ss(0.,.3,v.y-v.x); c=vec3(.56,.5,.5)*(.62+.42*fb+.3*fb2); c=mix(c,vec3(.44,.2,.27),vn1*.6); c=mix(c,vec3(.62,.34,.32),vs*.35*(1.-vn1)); rough=.3+.22*fine-.1*vn1; ao=.45+.55*ss(.2,.6,h);
  }else if(uMat==18){ // bone and horn: long grain, cracks, old stains
    vec2 w=u+fbm(u,4.,3)*.03; float gr=fbm(vec2(w.x*1.,w.y*9.),7.,4),cr=1.-ss(0.,.035,abs(ridge(w*vec2(1.,3.),5.,3)-.58)),st=ss(.45,.75,fbm(u+.3,5.,5)); h=.55+(gr-.5)*.3-cr*.25; c=vec3(.52,.5,.47)*(.75+.4*gr); c=mix(c,vec3(.3,.21,.13),st*.55); c*=1.-.6*cr; rough=.42+.2*st; ao=1.-.5*cr;
  }else if(uMat==19){ // hide: pores, creases and blotches
    vec2 w=u+vec2(fbm(u,7.,3),fbm(u+.5,7.,3))*.05; float cr=1.-ss(0.,.09,abs(ridge(w,11.,3)-.6)); vec3 v=vor(w,52.,1.); float po=1.-ss(.0,.26,v.x); float bl=fbm(u+.2,5.,5); h=.55-.2*cr-.16*po+.12*g; c=vec3(.52,.5,.49)*(.74+.4*g); c=mix(c,vec3(.6,.34,.32),ss(.52,.75,bl)*.45); c=mix(c,vec3(.34,.36,.3),ss(.5,.25,bl)*.35); c*=1.-.3*cr; rough=.46+.2*fine; ao=1.-.35*cr-.2*po;
  }else if(uMat==20){ // glazed floor tiles, light and dark by turns: some cracked, some gone
    vec2 q=u*6.,id=floor(q),p=fract(q)-.5; float k=h1(id+11.,6.),k2=h1(id+31.,6.),gr=ss(-.03,.02,boxd(p,vec2(.462))),ck=mod(id.x+id.y,2.),gone=step(k,.05),crk=step(.05,k)*step(k,.2); vec2 dr=normalize(vec2(k2-.5,fract(k2*13.)-.5)+1e-3); float ln=abs(dot(p-(vec2(k2,fract(k2*7.))-.5)*.4,dr)+(fine-.5)*.09),cr=crk*(1.-ss(.0,.02,ln))*(1.-gr),mort=max(gr,gone);
    float dirt=ss(.47,.74,fbm(u+.3,5.,5)+gr*.12); c=mix(vec3(.205,.24,.208),vec3(.034,.09,.082),ck)*(.84+.3*k2)*(.92+.16*fine); c=mix(c,vec3(.06,.062,.052)*(.6+.8*fine),mort); c=mix(c,vec3(.045,.052,.034),dirt*.62*(1.-mort*.5)); c*=1.-.6*cr;
    h=.62+(k2-.5)*.06-gr*.3-gone*(.3-.14*fine)-cr*.16+(big-.5)*.1; rough=mix(.2+.14*fine,.9,max(mort,dirt*.7)); ao=1.-.45*gr-.25*gone;
  }else if(uMat==21){ // wet brick paving
    vec2 q=u*vec2(4.,8.); q.x+=.5*mod(floor(q.y),2.); vec2 id=floor(q),p=fract(q)-.5; id.x=mod(id.x,4.); float k=h1(id+17.,8.),k2=fract(k*7.3),e=boxd(vec2(p.x*2.,p.y),vec2(.86,.36))-.08+(fine-.5)*.07,gr=ss(-.05,.03,e); float slime=ss(.5,.74,fbm(u+.6,4.,5)+gr*.16);
    c=mix(vec3(.075,.06,.054),vec3(.155,.108,.086),k)*(.66+.62*g)*(.85+.3*fine); c=mix(c,vec3(.036,.066,.04)*(.7+.6*fine),slime*.72); c=mix(c,vec3(.026,.03,.027),gr*.82);
    h=.56+(k-.5)*.16+(k2-.5)*p.x*.14+(fine-.5)*.14-gr*.34; rough=.6+.2*fine-.24*slime; ao=1.-.5*gr;
  }else if(uMat==22){ // a mat of weed
    vec2 w=u+vec2(fbm(u,5.,4),fbm(u+.5,5.,4))*.2; vec3 v=vor(w,14.,1.),s=vor(w+.3,30.,1.); float fr=ss(.3,.85,ridge(w,8.,4)),mud=ss(.55,.7,fbm(u+.2,3.,5)); h=.24+.3*(1.-v.x)+.28*fr*(1.-mud)+.1*(1.-s.x);
    c=mix(vec3(.014,.04,.03),vec3(.06,.15,.085),sat(h*1.35-.32)); c=mix(c,vec3(.17,.23,.1),ss(.72,.92,h)*.5); c=mix(c,vec3(.085,.072,.054)*(.6+.8*fine),mud*.6); c+=vec3(.02,.15,.12)*step(.86,s.z)*(1.-ss(.0,.3,s.x)); rough=.5-.18*fr+.2*mud; ao=.35+.65*sat(h*1.2);
  }else if(uMat==23){ // glazed wall tiles: dark up to the knee, a stripe, then pale
    vec2 q=u*vec2(8.,20.); q.x+=.5*mod(floor(q.y),2.); vec2 id=floor(q),p=fract(q)-.5; id.x=mod(id.x,8.); float k=h1(id+5.,20.),e=boxd(vec2(p.x*2.5,p.y),vec2(1.16,.42)),gr=ss(-.04,.03,e),gone=step(k,.025),dome=1.-ss(-.36,-.02,e),row=id.y;
    c=row<4.?vec3(.028,.092,.082):row<5.?vec3(.3,.2,.07):vec3(.22,.255,.22); c*=.82+.34*fract(k*5.7); float run=fbm(vec2(u.x,u.y*.1),26.,4),st=ss(.56,.8,run*.75+fbm(u+.4,6.,4)*.4+gr*.08); c=mix(c,vec3(.05,.052,.04),max(gr*.85,gone)); c=mix(c,vec3(.09,.062,.03)*(.7+.6*fine),st*.6);
    h=.5+.12*dome-gr*.24-gone*.26; rough=mix(.17+.1*fine,.88,max(max(gr,gone),st*.75)); ao=1.-.4*gr-.3*gone;
  }else if(uMat==24){ // brick wall
    vec2 q=u*vec2(6.,24.); q.x+=.5*mod(floor(q.y),2.); vec2 id=floor(q),p=fract(q)-.5; id.x=mod(id.x,6.); float k=h1(id+23.,24.),e=boxd(vec2(p.x*3.,p.y),vec2(1.34,.34))-.06+(fine-.5)*.12,gr=ss(-.05,.04,e),slime=ss(.54,.78,fbm(vec2(u.x,u.y*.3)+.6,9.,5)+gr*.1),lime=ss(.66,.8,fbm(vec2(u.x*2.,u.y*.25)+.1,11.,4));
    c=mix(vec3(.082,.058,.05),vec3(.19,.118,.09),k)*(.66+.6*g)*(.8+.4*fine); c=mix(c,vec3(.1,.097,.086)*(.7+.6*fine),gr*.75); c=mix(c,vec3(.034,.068,.046),slime*.65); c=mix(c,vec3(.27,.275,.25),lime*.4); h=.54+(k-.5)*.2+(fine-.5)*.16-gr*.3; rough=.74-.28*slime; ao=1.-.45*gr;
  }else if(uMat==25){ // carpet tiles, laid every other way round, and what has been spilt on them
    vec2 q=u*4.,id=floor(q),p=fract(q)-.5; float ck=mod(id.x+id.y,2.),k=h1(id+41.,4.),pile=.5+.5*sin((ck>.5?u.x:u.y)*6.28318*72.),tuft=fbm(u,64.,3),sm=ss(.482,.5,max(abs(p.x),abs(p.y))),odd=step(k,.12),st=ss(.6,.78,fbm(u+.3,3.,5)),bald=ss(.62,.8,fbm(u+.72,4.,5));
    c=mix(vec3(.062,.084,.112),vec3(.118,.108,.084),odd)*(.62+.34*pile+.9*(tuft-.3))*(.88+.24*ck); c=mix(c,vec3(.13,.125,.11)*(.7+.6*fine),bald*.4); c=mix(c,vec3(.04,.028,.02),st*.6); c*=1.-.5*sm; h=.5+.16*pile+(tuft-.5)*.3-sm*.24-bald*.1; rough=.96-.2*st; ao=1.-.45*sm;
  }else if(uMat==26){ // lino: two tones, a polish that has mostly gone, and scuffs from trolleys
    vec2 q=u*4.,id=floor(q),p=fract(q)-.5; float ck=mod(id.x+id.y,2.),k=h1(id+61.,4.),sm=ss(.486,.5,max(abs(p.x),abs(p.y)))*.8,lost=step(k,.05),worn=ss(.46,.7,fbm(u+.4,3.,5)); vec3 s=vor(u,58.,1.); float fl=step(.74,s.z)*(1.-ss(.1,.34,s.x)),scr=ss(.64,.68,ridge(u*vec2(1.,2.)+.2,5.,3)-.2);
    c=mix(vec3(.225,.21,.165),vec3(.088,.112,.106),ck)*(.86+.26*k)*(.93+.14*fine); c=mix(c,c*(ck>.5?2.1:.52),fl*.5); c=mix(c,vec3(.1,.094,.08)*(.6+.8*fine),max(lost*.9,worn*.4)); c*=1.-.65*sm; c*=1.-.35*scr; h=.55+(k-.5)*.04-sm*.3-lost*.18+(fine-.5)*.05*(worn+lost); rough=mix(.24+.12*fine,.72,max(worn*.8,lost)); ao=1.-.35*sm;
  }else if(uMat==27){ // office wall: gloss paint up to the rail, cream above it, both older than anyone here
    float up=ss(.2445,.2465,u.y),run=fbm(vec2(u.x,u.y*.1),22.,4),nic=fbm(u+.35,3.,5),damp=ss(.56,.8,run*.7+fbm(u+.15,5.,4)*.45),chip=ss(.66,.7,fbm(u+.5,11.,5)+(1.-ss(.0,.09,u.y))*.12),crk=(1.-ss(0.,.02,abs(ridge(u+.21,3.,5)-.52)))*ss(.5,.64,fbm(u+.61,3.,3));
    c=mix(vec3(.058,.098,.09),vec3(.33,.3,.225)*(.74+.52*nic),up)*(.92+.16*fine); c=mix(c,vec3(.19,.125,.055)*(.7+.6*fine),damp*.5*up); c=mix(c,vec3(.31,.3,.275)*(.7+.5*fine),chip); c*=1.-.6*crk*up; h=.56-chip*.16-crk*.2+(g-.5)*.06+(fine-.5)*.03; rough=mix(mix(.3,.66,up)+.14*fine,.92,chip); ao=1.-.3*crk;
  }else if(uMat==28){ // panelling, for people who count
    float x=(fract(u.x*4.)-.5)*.25,lo=boxd(vec2(x,u.y-.153),vec2(.093,.095)),hi=boxd(vec2(x,u.y-.435),vec2(.093,.112)),e=min(lo,hi),gro=ss(-.0,-.006,e)*(1.-ss(-.018,-.028,e)),mid=ss(-.018,-.028,e),gr=fbm(vec2(u.x*8.,u.y)+.1*fine,6.,5),k=h1(vec2(floor(u.x*4.),u.y<.29?1.:2.),16.),joint=ss(.492,.5,abs(fract(u.x*4.)-.5));
    c=mix(vec3(.082,.036,.016),vec3(.225,.104,.048),sat(gr*.95+k*.2-.05))*(.8+.35*fine); c*=1.-.62*gro-.5*joint; c=mix(c,vec3(.03,.018,.012),ss(.6,.8,fbm(u+.4,5.,5))*.35); h=.6-.3*gro+.08*mid+(gr-.5)*.07-joint*.2; rough=.26+.26*gr+.1*fine; ao=1.-.5*gro-.3*joint;
  }else if(uMat==29){ // parquet
    vec2 q=u*8.,id=floor(q),p=fract(q); float ck=mod(id.x+id.y,2.); vec2 t=ck>.5?p.yx:p; float pl=floor(t.x*2.),k=h1(id*2.+vec2(pl,ck),16.),sm=max(ss(.44,.5,abs(fract(t.x*2.)-.5)),ss(.475,.5,abs(t.y-.5))),gr=fbm(ck>.5?vec2(u.x,u.y*8.):vec2(u.x*8.,u.y),8.,4),worn=ss(.5,.75,fbm(u+.31,3.,5));
    c=mix(vec3(.088,.042,.019),vec3(.245,.128,.06),sat(k*.55+gr*.6-.1))*(.88+.24*fine); c=mix(c,vec3(.2,.15,.1)*(.7+.5*gr),worn*.35); c*=1.-.6*sm; h=.58+(k-.5)*.07+(gr-.5)*.05-sm*.28; rough=mix(.2+.16*gr,.6,worn); ao=1.-.35*sm;
  }else if(uMat==30){ // street: old tar, patched more often than swept
    float tone=fbm(u+.6,3.,6),grit=fbm(u+.1,44.,4); vec3 s=vor(u,64.,1.),f=vor(u+.33,19.,1.); float tn=fbm(u+.66,2.,2)+(fine-.5)*.012,tar=ss(.6,.615,tn),lip=ss(.588,.6,tn)*(1.-tar),cr=(1.-ss(0.,.02,abs(ridge(u+.17,4.,5)-.5)))*ss(.44,.6,fbm(u+.3,3.,4))*(1.-tar),pot=ss(.66,.74,fbm(u+.81,5.,4)),st=step(.6,s.z)*(1.-ss(.1,.3,s.x));
    h=.56+(tone-.5)*.14+(grit-.5)*.16+st*.1*(1.-tar)+lip*.06-cr*.26-pot*.24-tar*.02; c=mix(vec3(.034,.037,.044),vec3(.092,.093,.1),sat(tone*.8+grit*.45-.12)); c=mix(c,vec3(.15,.15,.15),st*.4*(1.-tar)); c=mix(c,vec3(.024,.026,.031)*(.8+.5*grit),tar*.7); c=mix(c,vec3(.085,.068,.05)*(.6+.8*grit),pot*.8);
    float lit=step(.975,f.z)*(1.-ss(.1,.17,f.x)); c=mix(c,mix(vec3(.4,.36,.28),mix(vec3(.4,.08,.07),vec3(.06,.22,.3),step(.5,fract(f.z*140.))),step(.35,fract(f.z*311.))),lit*.75); h+=lit*.05; // what people drop
    c*=1.-.6*cr; rough=mix(.72,.42,tar)-.1*fine; ao=1.-.5*cr-.25*pot;
  }else if(uMat==31){ // mud, with everything that has been trodden into it
    vec2 w=u+vec2(fbm(u,5.,5),fbm(u+.37,5.,5))*.1; float tone=fbm(u+.6,2.,6),grit=fbm(u+.1,40.,4),tr=fract(w.x*2.+vn(u*3.,3.)*.14),track=(ss(.14,.18,tr)*ss(.36,.32,tr)+ss(.6,.64,tr)*ss(.82,.78,tr))*ss(.42,.56,fbm(u+.7,3.,3)),lug=ss(.3,.45,abs(fract(w.y*26.+abs(tr-.5)*2.)-.5)); vec3 v=vor(w,21.,1.),s=vor(u+.21,38.,1.);
    float r1=.13+.14*fract(v.z*5.),d1=v.x+(grit-.5)*.16,junk=step(.86,v.z)*(1.-ss(r1-.03,r1+.02,d1)),pb=step(.62,s.z)*(1.-ss(.12,.24,s.x+(fine-.5)*.1)),rst=step(.5,fract(v.z*17.));
    h=.4+(tone-.5)*.34+(g-.5)*.24+(grit-.5)*.16-track*(.1+.12*lug)+junk*.12+pb*.08; c=mix(vec3(.028,.027,.026),vec3(.092,.082,.07),sat(tone*.75+grit*.5-.14)); c*=1.-track*.3; c=mix(c,mix(vec3(.13,.135,.14),vec3(.105,.062,.04),rst)*(.5+.7*grit),junk*.6); c=mix(c,vec3(.115,.11,.1)*(.6+.6*fine),pb*(1.-junk)*.6);
    float oil=ss(.62,.76,fbm(u+.91,3.,5)); c=mix(c,vec3(.012,.012,.015),oil*.75); metal=junk*(1.-rst)*.5; rough=mix(.88-.2*junk,.22,oil*.85); ao=.55+.45*ss(.2,.5,h);
  }else if(uMat==32){ // patched tin: whatever sheet was going, nailed over the last one
    vec2 q=u*vec2(3.,5.); q.x+=.37*mod(floor(q.y),2.); vec2 id=floor(q),p=fract(q)-.5; id.x=mod(id.x,3.); float k=h1(id+13.,15.),k2=h1(id+47.,15.),k3=fract(k*9.7),tilt=(k2-.5)*.09; p+=vec2(p.y,-p.x)*tilt; float e=boxd(p,vec2(.47,.462)),sm=ss(-.012,.01,e),typ=floor(k3*3.);
    float wave=typ<1.?.5+.5*sin(u.x*6.28318*30.):typ<2.?.5+.5*sin(u.y*6.28318*30.):0.; vec3 hue=k<.18?vec3(.12,.2,.225):k<.34?vec3(.235,.15,.06):k<.46?vec3(.22,.07,.05):k<.62?vec3(.115,.15,.115):k<.8?vec3(.19,.19,.185):vec3(.125,.12,.125);
    float str=fbm(vec2(u.x,u.y*.14),30.,4),rst=ss(.5,.74,str*.7+fbm(u+k,6.,5)*.42+sm*.16),pe=ss(.58,.64,fbm(u+.4,13.,5)); h=.42+k2*.26+wave*.2-sm*.36+(fine-.5)*.04; vec2 b=abs(p)-vec2(.42,.41); float nail=1.-ss(.012,.02,length(b)); h+=nail*.1;
    c=hue*(.78+.44*g); c=mix(c,vec3(.24,.235,.225),pe*.55); c=mix(c,vec3(.2,.088,.036)*(.6+.8*fine),rst*.86); c*=1.-.72*sm; metal=.55*(1.-rst)*(.4+.6*pe); rough=mix(.48+.12*g,.93,rst); ao=(1.-.65*sm)*(.7+.3*wave+(typ<2.?0.:.3));
  }else if(uMat==33){ // a heap of junk, pressed together by its own weight: sheets, bars and boxes lying across each other
    h=.12+(fbm(u,9.,5)-.5)*.2; c=vec3(.03,.026,.023)*(.6+.8*fine); rough=.95; float rst=ss(.46,.72,fbm(u+.8,7.,5)),lastk=0.;
    for(int i=0;i<7;i++){ float f=float(i),per=i<2?3.:i<4?5.:8.; vec2 o2=vec2(h1(vec2(f,3.),64.),h1(vec2(f,9.),64.)),p=(u+o2)*per,id=floor(p); for(int k=0;k<2;k++){ vec2 id2=id+vec2(float(k),0.),r1=h2(id2+f*7.,per*1.),r2=h2(id2+f*13.+3.,per); if(r2.x>.78) continue; vec2 q=p-id2-.5-(r1-.5)*.35; float an=(r2.y-.5)*3.1; q=mat2(cos(an),sin(an),-sin(an),cos(an))*q; vec2 hs=r2.x<.3?vec2(.5,.045+.03*r1.x):vec2(.24+.2*r1.x,.13+.16*r1.y); float e=boxd(q,hs); if(e<.05){ float in1=1.-ss(-.012,.008,e),lift=.24+.62*(f+r1.y)/7.5+q.x*(r1.x-.5)*.35; float sh=ss(.05,0.,e)*(1.-in1); c*=1.-.6*sh; if(in1>.01){
      float typ=fract(r1.x*7.7+r1.y*3.1),rib=typ>.6?.5+.5*sin(q.x*per*.0+q.x*70.):.5; vec3 cc=typ<.16?vec3(.03,.03,.033):typ<.36?vec3(.17,.172,.178):typ<.5?vec3(.088,.132,.145):typ<.6?vec3(.175,.125,.045):typ<.78?vec3(.15,.145,.13):typ<.88?vec3(.145,.05,.042):vec3(.085,.105,.08);
      cc=mix(cc*(.6+.75*g)*(.8+.4*rib),vec3(.135,.062,.03)*(.5+.9*fine),rst*(.45+.5*r2.y)); c=mix(c,cc,in1); h=mix(h,lift+(rib-.5)*.09,in1); metal=mix(metal,(1.-rst)*step(.16,typ)*step(typ,.5)*.6,in1); rough=mix(rough,.55+.35*rst,in1); } } } }
    ao=.3+.7*ss(.12,.6,h);
  }else if(uMat==34){ // poured concrete, with the marks of the boards it was poured between
    vec2 q=u*vec2(2.,2.),p=fract(q)-.5; float sm=ss(.484,.5,max(abs(p.x),abs(p.y))),bd=abs(fract(u.y*12.)-.5),brd=ss(.47,.5,bd),k=h1(vec2(floor(u.y*12.),1.),12.),tie=1.-ss(.018,.026,length(abs(p)-.3)),run=fbm(vec2(u.x,u.y*.09),24.,4),st=ss(.52,.8,run*.72+fbm(u+.4,5.,4)*.42+sm*.06),chip=ss(.66,.72,fbm(u+.5,9.,5)),cr=(1.-ss(0.,.018,abs(ridge(u+.21,3.,5)-.52)))*ss(.5,.64,fbm(u+.61,3.,3));
    c=mix(vec3(.15,.152,.15),vec3(.27,.268,.255),sat(g*.7+k*.3))*(.85+.3*fine); c=mix(c,vec3(.05,.047,.04),st*.66); c=mix(c,vec3(.3,.29,.27)*(.6+.6*fine),chip*.5); c=mix(c,vec3(.17,.08,.035),tie*.7+ss(.7,.86,run)*.4*step(.5,fbm(u+.2,4.,3))); c*=1.-.5*sm-.6*cr-.5*tie; h=.56+(k-.5)*.05-brd*.07-sm*.26-tie*.24-chip*.14-cr*.2+(fine-.5)*.06; rough=mix(.84,.4,st*.7); ao=1.-.45*sm-.4*tie-.3*cr;
  }else { // planks
    float n=4.,pl=floor(u.y*n),sm=ss(.47,.495,abs(fract(u.y*n)-.5)); float gr=fbm(vec2(u.x+h1(vec2(pl),4.),u.y*7.),6.,5); h=.55+(gr-.5)*.25-sm*.4; c=vec3(.5)*(.68+.55*gr)*(.85+.3*h1(vec2(pl,3.),4.))*(1.-sm*.6); rough=.85; ao=1.-sm*.6; }
  oAlb=vec4(sqrt(max(c,0.)),sat(h)); oSurf=vec4(sat(h),sat(rough),sat(metal),sat(ao));
}`;
const FINISH = `in vec2 uv; uniform sampler2D uSurf; uniform float uStep,uBump; out vec4 o;
void main(){ float l=texture(uSurf,uv-vec2(uStep,0)).x,r=texture(uSurf,uv+vec2(uStep,0)).x,d=texture(uSurf,uv-vec2(0,uStep)).x,t=texture(uSurf,uv+vec2(0,uStep)).x; vec4 s=texture(uSurf,uv);
  vec3 n=normalize(vec3((l-r)*uBump,(d-t)*uBump,1.)); o=vec4(n.xy*.5+.5,s.y,s.z); }`;

/** The two programs that paint surfaces, so they can be built ahead of time. */
export const painters = (x) => [x.program(TRI, PAINT), x.program(TRI, FINISH)];
/** Paints every surface in small steps, so the page can breathe in between. Each step gives how far along it is, and the last one the surfaces. */
export function* paintSurfaces(x, size = 512, [paint, fin] = painters(x)) {
  const { gl } = x, N = 35, alb = x.texture(size, size, 'rgba8', { layers: N, mips: true, repeat: true }), nrm = x.texture(size, size, 'rgba8', { layers: N, mips: true, repeat: true });
  const tmpA = x.texture(size, size, 'rgba8'), tmpS = x.texture(size, size, 'rgba16f', { repeat: true }), work = x.target(size, size, [tmpA, tmpS]), out = gl.createFramebuffer();
  const BUMP = [7, 6, 5, 6, 6, 3.5, 8, 5, 6, 5, 2, 2.4, 4, 3, 1.3, 3, 4.5, 5, 3, 2.6, 4, 6, 5.5, 3, 6, 3.4, 1.7, 2.2, 4, 2.2, 5, 6.5, 5, 8, 4];
  for (let i = 0; i < N; i++) {
    yield (i / N) * 0.9; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.colorMask(true, true, true, true);
    x.bind(work); x.use(paint, { uMat: i, uSeed: 3 + i }); x.full();
    // Colour goes straight across; height becomes a normal map
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, work.fbo); gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, alb.tex); gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, 0, 0, size, size);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, nrm.tex, 0, i); gl.viewport(0, 0, size, size); x.use(fin, { uSurf: tmpS, uStep: 1 / size, uBump: BUMP[i] * (size / 512) }); x.full();
  }
  for (const t of [alb, nrm]) { yield t === alb ? 0.9 : 0.93; gl.bindTexture(gl.TEXTURE_2D_ARRAY, t.tex); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
  gl.deleteFramebuffer(out); x.free(work); gl.deleteTexture(tmpA.tex); gl.deleteTexture(tmpS.tex); gl.deleteProgram(paint.p); gl.deleteProgram(fin.p); yield 0.96;
  // A small block of tiling 3D noise for fog, fire and puddles
  const n = 32, d = new Uint8Array(n * n * n * 4), lat = (p) => { const v = new Float32Array(p * p * p); let s = p * 977; for (let i = 0; i < v.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) | 0; v[i] = (s >>> 8) / 16777216; } return (a, b, c) => { const A = Math.floor(a), B = Math.floor(b), C = Math.floor(c); let f = a - A, g = b - B, h = c - C; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); h = h * h * (3 - 2 * h); const q = (i, j, k) => v[(((i % p) + p) % p) + p * ((((j % p) + p) % p) + p * (((k % p) + p) % p))]; const m = (u, w, t) => u + (w - u) * t; return m(m(m(q(A, B, C), q(A + 1, B, C), f), m(q(A, B + 1, C), q(A + 1, B + 1, C), f), g), m(m(q(A, B, C + 1), q(A + 1, B, C + 1), f), m(q(A, B + 1, C + 1), q(A + 1, B + 1, C + 1), f), g), h); }; };
  const oct = [4, 8, 16].map(lat); let i = 0;
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let q = 0; q < n; q++) for (let c = 0; c < 4; c++) d[i++] = 255 * oct.reduce((s, f, o) => { const p = [4, 8, 16][o]; return s + f((q / n) * p + c * 1.37, (y / n) * p + c * 2.1, (z / n) * p + c * 0.7) * [0.57, 0.28, 0.15][o]; }, 0);
  const vol = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, vol); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, n, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, p, gl.LINEAR); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, gl.REPEAT);
  return { alb, nrm, noise: { tex: vol, target: gl.TEXTURE_3D } };
}
/** All of it at once, for when the graphics setting changes. */
export function bakeSurfaces(x, size) { const g = paintSurfaces(x, size); for (;;) { const s = g.next(); if (s.done) return s.value; } }
export { TRI };
