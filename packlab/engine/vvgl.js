// Vibrant Visuals: own shaders that follow the behaviour Microsoft documents for Bedrock's deferred renderer.
// Passes: shadow maps -> sky and solid things -> copy -> water -> see-through things -> clouds -> fog with light shafts -> bloom, grading, tone mapping.
import { mul, lookAt, persp, ortho, sub, add, mulS, norm, len, dot } from './mat.js';
import { FAR_VS, FAR_FS, FAR_DEPTH_FS, HORIZON_FS } from './far.js';

const SUN = 1.55, SHADE = 1.95; // strength of 100 lux and of the light of the sky: sunny grass as on the documentation's pictures, shade a little lighter than there
const GLOW = .4, CALM = .4; // strength of the haze round sun and moon; how far the light of the sky loses its colour on surfaces
const VIVID = .42; // how much stronger the colours of the finished picture are
const FAR = 90, NEAR = 22, SIZE = 2048, REACH = 150; // shadow cascades: half width in blocks, texels, depth on both sides
const VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU; layout(location=3) in vec4 aC; layout(location=4) in vec2 aL;
uniform mat4 uVP; out vec3 vP; out vec3 vN; out vec2 vU; out vec4 vC; out vec2 vL;
void main(){ vP=aP; vN=aN; vU=aU; vC=aC; vL=aL; gl_Position=uVP*vec4(aP,1.); }`;
const DEPTH_FS = `#version 300 es
precision highp float; in vec2 vU; uniform sampler2D uTex; uniform vec4 uUV; uniform float uCut; void main(){ if(uCut>0.&&texture(uTex,vU*uUV.zw+uUV.xy,-.5).a<uCut) discard; }`;
const COMMON = `#version 300 es
precision highp float; precision highp sampler2DShadow; precision highp sampler3D; precision highp usampler3D;
uniform vec3 uEye,uDir,uSun,uZen,uHor,uSunD,uSunL,uMoonL; uniform vec4 uStops,uMie; uniform float uSky; uniform vec3 uIrU,uIrH,uIrD;
uniform sampler2DShadow uShadow; uniform sampler2D uTall,uDeep; uniform vec4 uLandR; uniform mat4 uS0,uS1; uniform float uBlocky; uniform vec2 uFogR,uCasc; const float PI=3.14159265;
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
vec3 lin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
// stops: from min to max the horizon runs into the zenith, "start" says how early; the haze round sun and moon fades above mie_start
vec3 skyCol(vec3 d){ float h=(d.y-uStops.x)/max(uStops.w-uStops.x,1e-3),r=clamp(h,0.,1.),w=1.-pow(1.-r,.8/max(uStops.y,.05)); vec3 c=mix(uHor,uZen,w)*uSky*(.6+.04*uMie.w);
  float k=1.-smoothstep(uStops.z,uStops.z+1.,h),e=1./(uMie.z+.03); return c+(uSunL*uMie.x*pow(max(dot(d,uSunD)*.5+.5,0.),e)+uMoonL*uMie.y*pow(max(-dot(d,uSunD)*.5+.5,0.),e)*.05)*k*${GLOW}; }
float lampK(float sky){ return mix(1.,.38,sky*sky*clamp(lum(uSun)/3.,0.,1.)); } // the eye is used to the day outside: lamps hardly show there
vec3 irr(vec3 n){ return n.y>0.?mix(uIrH,uIrU,n.y):mix(uIrH,uIrD,-n.y); }
float hg(float c,float g){ return (1.-g*g)/pow(max(1.+g*g-2.*g*c,1e-3),1.5); }
bool in01(vec3 s,float m){ return all(greaterThan(s,vec3(m)))&&all(lessThan(s,vec3(1.-m))); }
float land(vec3 P){ if(uLandR.w<=0.) return 1.; return smoothstep(-.6,1.2,P.y-textureLod(uTall,(P.xz-uLandR.xy)*uLandR.z,0.).r); } // shadow of the land from its map of heights; for the wide view
float tap(vec3 s,float o){ return texture(uShadow,vec3((s.x+o)*.5,s.y,s.z)); }
float lit1(vec3 P){ float far=land(P+uDir*160.); vec3 a=(uS0*vec4(P,1.)).xyz*.5+.5; if(in01(a,.004)) return tap(a-vec3(0.,0.,.0002),0.)*far; a=(uS1*vec4(P,1.)).xyz*.5+.5; return in01(a,.004)?tap(a-vec3(0.,0.,.0004),1.)*far:land(P); }
float shadow(vec3 P,vec3 n){ if(uBlocky>0.){ P=(floor((P+n*.02)*uBlocky)+.5)/uBlocky; return lit1(P+n*.03); }
  vec3 a=(uS0*vec4(P+n*.045,1.)).xyz*.5+.5; float o=0.,k=uCasc.x; if(!in01(a,.012)){ a=(uS1*vec4(P+n*.12,1.)).xyz*.5+.5; o=1.; k=uCasc.y; if(!in01(a,.006)) return land(P+n*1.2); }
  float turn=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),far=0.,hit=0.; // the farther away the thing that throws the shadow, the softer its edge
  for(int i=0;i<6;i++){ float q=turn+float(i)*2.39996,s=sqrt((float(i)+.5)/6.)*.3*k; vec2 p=a.xy+vec2(cos(q),sin(q))*s; float z=textureLod(uDeep,vec2((p.x+o)*.5,p.y),0.).r,g=(a.z-z)*${2 * REACH}.; if(g>.12+.3*o){ far+=g; hit+=1.; } }
  float R=hit>0.?clamp(far/hit*.02,.035,.26)*k:.035*k,r=0.; R=max(R,1.3/${SIZE}.); vec3 b=((o>0.?uS1:uS0)*vec4(P+n*(.03+.07*o+R/k*.9),1.)).xyz*.5+.5;
  for(int i=0;i<12;i++){ float q=turn+float(i)*2.39996,s=sqrt((float(i)+.5)/12.)*R; r+=tap(vec3(b.xy+vec2(cos(q),sin(q))*s,b.z-(o>0.?.0005:.0003)),o); } return r/12.*land(P+uDir*160.); }
vec3 haze(vec3 c,vec3 P){ if(uFogR.y<=0.) return c; vec3 v=P-uEye; return mix(c,skyCol(normalize(v)),smoothstep(uFogR.x,uFogR.y,length(v.xz))); }
`;
const FS = COMMON + `in vec3 vP; in vec3 vN; in vec2 vU; in vec4 vC; in vec2 vL; out vec4 o;
uniform sampler2D uTex,uTex2,uMers,uNrm,uWaterD,uCauT,uLampP; uniform sampler3D uLampC; uniform usampler3D uLampI; uniform vec4 uUV,uUV2,uMersC,uOver,uCau; uniform float uMix,uDesat,uTime,uGlow; uniform int uMethod,uHasMers,uHasNrm,uUnlit,uMask,uLamps,uSeaOn; uniform vec2 uTexel; uniform vec3 uAmb,uLampLo,uLampDim,uSeaA; uniform mat4 uS2;
vec2 rnd(vec2 p){ vec3 q=fract(p.xyx*vec3(.1031,.103,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float net(vec2 p,float t){ vec2 i=floor(p),f=p-i; float a=9.,b=9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),q=g+.5+.42*sin(t+6.283*rnd(i+g))-f; float d=dot(q,q); if(d<a){ b=a; a=d; } else if(d<b) b=d; } return sqrt(b)-sqrt(a); }
float caustic(vec2 p){ if(uCau.x<=0.) return 1.; p=floor(p*16.)/16.*uCau.x; float v; if(uCau.w>0.){ float n=uCau.w; v=texture(uCauT,vec2(fract(p.x*.25),(fract(p.y*.25)+mod(floor(uTime/uCau.y),n))/n)).r*2.2; } else { float t=floor(uTime/uCau.y)*.11; v=pow(1.-smoothstep(0.,.42,min(net(p*4.4,t*2.),net(p*4.1+vec2(7.3,3.1),t*1.6+2.)+.05)),3.)*1.8+.26; } return pow(v,uCau.z); }
float ggx(float nh,float nl,float nv,float r){ float a2=r*r*r*r,d=nh*nh*(a2-1.)+1.,k=(r+1.)*(r+1.)/8.; return min(a2/(PI*d*d)/((nv*(1.-k)+k)*(nl*(1.-k)+k)*4.),64.); }
void main(){
  vec2 uv=vU*uUV.zw+uUV.xy; vec4 t=texture(uTex,uv,-.5); if(uMix>0.) t=mix(t,texture(uTex2,vU*uUV2.zw+uUV2.xy,-.5),uMix);
  if((uMethod==1||uMethod==2||uMethod==3)&&t.a<.5) discard; if(uMethod>=6&&t.a<.004) discard;
  vec3 G=normalize(vN); if(!gl_FrontFacing&&uMethod!=0&&G.y<.999) G=-G; vec3 N=G;
  vec3 base=t.rgb*(uMask==1||uMethod==7?mix(vec3(1.),vC.rgb,t.a):vC.rgb); base=mix(base,uOver.rgb,uOver.a);
  float glow=uMethod==5?1.:uMethod==6?1.-t.a:0.,alpha=uMethod==4?t.a*vC.a:1.; vec3 alb=lin(base);
  if(uUnlit==1){ o=vec4(alb*uGlow,alpha); return; }
  vec4 m=uHasMers>0?texture(uMers,uv):uMersC; float metal=m.r,emis=m.g,rough=clamp(m.b,.045,1.),sss=uHasMers==2?0.:m.a; if(metal>sss) sss=0.; else metal=0.; // one or the other per pixel
  if(uHasNrm>0){ vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 du1=dFdx(vU),du2=dFdy(vU); vec3 p2=cross(dp2,N),p1=cross(N,dp1); vec3 T=p2*du1.x+p1*du2.x,B=p2*du1.y+p1*du2.y; float k=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20)); T*=k;B*=k; vec3 q;
    if(uHasNrm==1){ q=texture(uNrm,uv).xyz*2.-1.; q.y=-q.y; } else { float h=texture(uNrm,uv).r; q=vec3(h-texture(uNrm,uv+vec2(uTexel.x,0.)).r,h-texture(uNrm,uv+vec2(0.,uTexel.y)).r,.5); }
    N=normalize(T*q.x+B*q.y+N*max(q.z,.05)); }
  vec3 V=normalize(uEye-vP),L=uDir,H=normalize(V+L); float nl=max(dot(N,L),0.),nv=max(dot(N,V),1e-3),nh=max(dot(N,H),0.),vh=max(dot(V,H),0.);
  vec3 F0=mix(vec3(.04),alb,metal),F=F0+(1.-F0)*pow(1.-vh,5.),dif=alb*(1.-metal),sun=uSun; float open=vL.y>.01?1.:0.,sh=open>0.&&nl>0.?shadow(vP,G):0.;
  if(uSeaOn==1){ vec3 q=(uS2*vec4(vP+G*.05,1.)).xyz*.5+.5; if(in01(q,.002)){ float d=(q.z-textureLod(uWaterD,q.xy,0.).r)*${2 * REACH}.; if(d>.02) sun*=exp(-uSeaA*d)*mix(1.,caustic((vP+L*d).xz),clamp(d*2.,0.,.65)); } }
  vec3 c=(dif*(1.-F)/PI+F*ggx(nh,nl,nv,rough))*nl*sun*sh;
  if(sss>0.) c+=dif*sss*sun/PI*open*lit1(vP+L*1.02)*(.35*max(dot(-N,L),0.)+.22+.5*pow(max(dot(-V,L),0.),6.)); // light that shines through up to a block of leaves, skin, ice
  float ao=mix(1.,vC.a,.6),up=max(pow(vL.y,1.4),.015); vec3 R=reflect(-V,N),Fa=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.)*(uMethod>0&&uMethod<4?.12:1.); // leaves and grass stand up everywhere: no shine at a flat angle
  c+=(dif*irr(N)+Fa*mix(R.y<0.?uIrD:skyCol(R),irr(N),rough*rough)*mix(1.,.55,rough))*ao*up+dif*uAmb*ao;
  vec3 lc=vec3(1.05,.76,.46)*lampK(vL.y); float part=1.; if(uLamps==1){ vec3 g=vP+G*.5-uLampLo; if(all(greaterThan(g,vec3(0.)))&&all(lessThan(g,uLampDim))){ vec4 q=texture(uLampC,g/uLampDim); if(q.r+q.g+q.b>0.){ lc=q.rgb*1.1*lampK(vL.y); part=q.a; } uvec4 id=texelFetch(uLampI,ivec3(g),0);
      for(int i=0;i<4;i++){ uint n=id[i]; if(n==0u) continue; vec4 lp=texelFetch(uLampP,ivec2(int(n),0),0); vec3 l=lp.xyz-vP,ad=abs(floor(g+uLampLo)+.5-lp.xyz); float d2=dot(l,l),d=sqrt(d2),fade=max(1.-d/(lp.w+1.),0.); l/=max(d,1e-3); float gate=clamp(1.-(lp.w-ad.x-ad.y-ad.z-vL.x*15.-1.)/3.,0.,1.); vec3 h=normalize(V+l); float pl=max(dot(N,l),0.)*.85+.15,ln=max(dot(N,l),0.);
        vec3 pc=texelFetch(uLampP,ivec2(int(n),1),0).rgb*5.2*fade*fade*gate/(1.+d2*.55); c+=(dif*pl+F0*ggx(max(dot(N,h),0.),ln,nv,max(rough,.12))*PI*ln)*pc*lampK(vL.y)*mix(1.,ao,.6); } } }
  c+=dif*lc*vL.x*vL.x*1.05*ao*part;
  vec3 ec=mix(alb,vec3(lum(alb)),uDesat); c=mix(c,ec*uGlow,glow); c+=ec*emis*3.6*uGlow; o=vec4(haze(c,vP),alpha);
}`;
const QUAD = `#version 300 es
out vec2 u; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); u=p; gl_Position=vec4(p*2.-1.,.9999999,1.); }`;
const SKY_FS = COMMON + `in vec2 u; out vec4 o; uniform mat4 uInv; uniform sampler2D uSunT,uMoonT; uniform vec3 uOrb; uniform vec2 uBody; uniform samplerCube uCube; uniform vec4 uCubeL;
vec4 body(sampler2D t,vec3 d,vec3 D,float size,vec4 uv){ float k=dot(d,D); if(k<=0.) return vec4(0.); vec2 p=vec2(dot(d,cross(uOrb,D)),dot(d,uOrb))/k/size; return any(greaterThan(abs(p),vec2(1.)))?vec4(0.):textureLod(t,(p*.5+.5)*uv.zw+uv.xy,0.); }
void main(){ vec4 q=uInv*vec4(u*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-uEye),c=skyCol(d); vec4 s=uBody.x>0.?body(uSunT,d,uSunD,.3,vec4(0.,0.,1.,1.)):vec4(0.),m=uBody.y>0.?body(uMoonT,d,-uSunD,.2,vec4(0.,0.,.25,.5)):vec4(0.);
  if(uCubeL.w>0.){ vec4 k=textureLod(uCube,vec3(d.x,d.y,d.z),0.); vec3 kc=lin(k.rgb)*(uCubeL.x+uCubeL.y+uCubeL.z*uSun/PI); c=mix(c,kc,k.a); }
  c+=lin(s.rgb)*s.a*uBody.x*mix(vec3(lum(uSunL)),uSunL,.3)+lin(m.rgb)*m.a*uBody.y; o=vec4(c,1.); }`;
const SEA_VS = `#version 300 es
precision highp float; layout(location=0) in ivec3 aI; layout(location=2) in uvec4 aE; uniform mat4 uVP; uniform vec3 uOff; uniform float uCell; out vec3 vP; out vec3 vN; out vec2 vU; out vec4 vC; out vec2 vL;
void main(){ int k=gl_VertexID; vec2 c=vec2(k==1||k==2||k==4?1.:0.,k==2||k==4||k==5?1.:0.)*vec2(aE.xy)*uCell; vU=vec2(aI.xz)+c; vP=vec3(aI)+vec3(c.x,.888,c.y)+uOff; vN=vec3(0.,1.,0.); vC=vec4(1.); vL=vec2(0.,float(aE.w)/15.); gl_Position=uVP*vec4(vP,1.); }`;
// Water like in the game: a flat surface (Mojang's water has its waves switched off) with the moving picture in the colour of the biome, as see-through as the biome says; its relief breaks up the reflection.
const WATER_FS = COMMON + `precision highp sampler2DArray; in vec3 vP; in vec3 vN; in vec2 vU; in vec4 vC; in vec2 vL; out vec4 o; uniform sampler2D uScene,uDepth; uniform sampler2DArray uWat,uNrm,uMers,uDye; uniform vec3 uFrame,uClear; uniform vec4 uLand; uniform mat4 uVP,uInv; uniform vec2 uSize; uniform vec3 uAbs,uScat,uAmb; uniform vec4 uTint; uniform float uTime,uIn; uniform int uHasNrm,uHasMers; uniform vec4 uW0,uW1,uW2;
vec3 at(vec2 uv,float z){ vec4 q=uInv*vec4(uv*2.-1.,z*2.-1.,1.); return q.xyz/q.w; }
vec4 film(sampler2DArray t){ float n=float(textureSize(t,0).z); return mix(texture(t,vec3(vU,mod(uFrame.x,n))),texture(t,vec3(vU,mod(uFrame.y,n))),uFrame.z); }
vec3 waves(vec2 p){ // overlapping swells that push the next one along: frequency, speed, depth, octaves | shape, pull, mix, turn | frequency and speed scaling
  float f=uW0.x,s=uW0.y,w=1.,sum=0.,a=0.; vec2 g=vec2(0.); for(int i=0;i<int(uW0.w);i++){ vec2 d=vec2(sin(a),cos(a)); float x=dot(d,p)*f+uTime*s,e=exp(uW1.x*(sin(x)-1.)),k=e*uW1.x*cos(x); g+=d*k*f*w; p-=d*k*w*uW1.y; sum+=w; w=mix(w,0.,uW1.z); f*=uW2.x; s*=uW2.y; a+=uW1.w; } g*=uW0.z/max(sum,1e-3); return normalize(vec3(-g.x,1.,-g.y)); }
void main(){
  vec3 G=normalize(vN); if(!gl_FrontFacing&&abs(G.y)<.5||G.y>.5&&uEye.y<vP.y) G=-G; vec3 N=G,E=vP-uEye,V=-normalize(E); float far=length(E); vec4 T=film(uWat); vec3 dye=uLand.w>0.?texture(uDye,vec3((vP.xz-uLand.xy)*uLand.z,5.)).rgb:vC.rgb;
  if(uW0.w>0.&&abs(G.y)>.5){ N=waves(vP.xz); if(G.y<0.) N=-N; N=normalize(mix(N,G,clamp(far/400.,0.,.8))); }
  else if(uHasNrm>0){ vec3 q=film(uNrm).xyz*2.-1.; q.xy*=.6/(1.+far*.02); N=abs(G.y)>.5?normalize(vec3(q.x,G.y,q.y)):normalize(G+vec3(q.x*G.z,q.y,q.x*G.x)); }
  float rough=max(uHasMers>0?film(uMers).b:.08,.06)+min(far*.0012,.12),nv=max(dot(N,V),.02); vec2 px=gl_FragCoord.xy/uSize,sh=(N.xz-G.xz)*.35/max(far,1.); vec2 at2=clamp(px+vec2(dot(sh,vec2(V.z,-V.x)),sh.x*V.x+sh.y*V.z),.001,.999); float z=textureLod(uDepth,at2,0.).r; if(z<gl_FragCoord.z){ at2=px; z=textureLod(uDepth,px,0.).r; }
  vec3 B=at(at2,z),back=textureLod(uScene,at2,0.).rgb; float path=min(length(B-vP),160.); if(z>=1.) path=uIn>0.?0.:60.;
  float light=vL.y*vL.y,sun=shadow(vP,abs(G.y)>.5?vec3(0.,1.,0.):G)*(vL.y>.01?1.:0.); vec3 day=irr(vec3(0.,1.,0.))*max(light,.015)+uSun/PI*max(uDir.y,0.)*sun+uAmb+vec3(1.,.72,.44)*vL.x*vL.x;
  vec3 tr=uIn>0.?vec3(1.):exp(-uAbs*path),own=mix(uScat/(uScat+uAbs)*2.4,uTint.rgb*.35,uTint.a)*(uIn>0.?0.:1.); vec3 under=back*mix(vec3(1.),uTint.rgb,uTint.a*.6*(1.-exp(-path)))*tr+own*day*(1.-tr);
  under=mix(under,lin(T.rgb*dye)*mix(vec3(1.),uTint.rgb*1.6,uTint.a)*day,T.a*uClear.x);
  vec3 R=reflect(-V,N); if(G.y>0.&&R.y<.02) R=normalize(vec3(R.x,.02,R.z)); vec3 refl=skyCol(R)*max(light,.015);
  if(uIn<=0.&&uClear.y>0.){ float s=.35; vec3 p=vP+G*.02; float old=0.; for(int i=0;i<30;i++){ vec3 q=p+R*s; vec4 h=uVP*vec4(q,1.); if(h.w<=0.) break; vec3 n=h.xyz/h.w*.5+.5; if(any(lessThan(n.xy,vec2(0.)))||any(greaterThan(n.xy,vec2(1.)))||s>400.) break; float d=textureLod(uDepth,n.xy,0.).r;
      if(d<n.z){ float a=old,b=s; for(int j=0;j<5;j++){ float c=(a+b)*.5; vec4 g=uVP*vec4(p+R*c,1.); vec3 e=g.xyz/g.w*.5+.5; if(textureLod(uDepth,e.xy,0.).r<e.z) b=c; else a=c; } h=uVP*vec4(p+R*b,1.); n=h.xyz/h.w*.5+.5; float dz=textureLod(uDepth,n.xy,0.).r; vec3 hit=at(n.xy,dz); if(length(hit-(p+R*b))<max(.6,b*.12)){ vec2 m=min(n.xy,1.-n.xy); refl=mix(refl,textureLod(uScene,n.xy,0.).rgb,clamp(min(m.x,m.y)*12.,0.,1.)); break; } }
      old=s; s*=1.24; s+=.08; } }
  float F=.02+.6*pow(1.-nv,5.)*(1.-rough*.5); vec3 H=normalize(V+uDir); float nl=max(dot(N,uDir),0.),nh=max(dot(N,H),0.),a2=rough*rough*rough*rough,dd=nh*nh*(a2-1.)+1.; vec3 gl=uSun*sun*nl*min(a2/(PI*dd*dd),70.)*(.02+.98*pow(1.-max(dot(V,H),0.),5.))/(4.*max(nl*nv,.08));
  vec3 c=mix(under,refl,uIn>0.?F*.5:F)+gl; o=vec4(haze(c,vP),1.); }`;
const CLOUD_VS = `#version 300 es
layout(location=0) in vec4 aP; uniform mat4 uVP; uniform vec3 uOff; uniform vec3 uFace[6]; out vec3 vP; flat out vec3 vC; void main(){ vP=aP.xyz+uOff; vC=uFace[int(aP.w)]; gl_Position=uVP*vec4(vP,1.); }`;
const CLOUD_FS = `#version 300 es
precision highp float; in vec3 vP; flat in vec3 vC; out vec4 o; uniform vec3 uEye; uniform vec3 uFade; void main(){ o=vec4(vC,uFade.z*(1.-smoothstep(uFade.x,uFade.y,length(vP.xz-uEye.xz)))); }`;
const FOG_FS = COMMON + `in vec2 u; out vec4 o; uniform sampler2D uDepth; uniform mat4 uInv; uniform vec4 uAir; uniform vec3 uScat,uAbs; uniform vec2 uHigh; uniform float uLen,uY; uniform vec2 uWet; 
float dens(float y){ if(uAir.y>0.) return uAir.x; float a=uHigh.x,b=uHigh.y; return uAir.x*(abs(a-b)<.01?step(y,a):clamp((y-a)/(b-a),0.,1.)); } // from zero_density_height to max_density_height
void main(){ float z=textureLod(uDepth,u,0.).r; vec4 q=uInv*vec4(u*2.-1.,z*2.-1.,1.); vec3 P=q.xyz/q.w,d=P-uEye; float l=min(length(d),uLen); d=normalize(d); if(z>=1.) l=uLen; const int n=18; float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec3 S=vec3(0.),T=vec3(1.); float ph=hg(dot(d,uDir),uAir.z);
  vec3 sky=uWet.x>0.?uIrU:mix(uIrU,uIrH,.5); float a0=0.; for(int i=0;i<n;i++){ float b=(float(i)+1.)/float(n); b=b*b*l; float s=b-a0; vec3 p=uEye+d*(a0+s*j); a0=b; float k=dens(p.y+uY); if(k<=0.) continue; vec3 sc=uScat*k,ex=sc+uAbs*k,L=uSun/PI*ph*.25*lit1(p)*uAir.w; if(uWet.x>0.) L*=exp(-uAbs*max(uWet.y-p.y,0.)/max(uDir.y,.2)); vec3 e=exp(-ex*s); S+=T*sc*(L+sky)*(1.-e)/max(ex,vec3(1e-5)); T*=e; }
  o=vec4(S,lum(T)); }`;
const POST_VS = `#version 300 es
precision highp float; out vec2 u; flat out float vMean; uniform highp sampler2D uHdr; uniform float uExp; // mean brightness, added up over a small mip level: the last levels of odd picture sizes count some pixels twice. Bright sky and the disc of the sun count only up to a middle grey, or the ground would go dark whenever they come into view
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); u=p; gl_Position=vec4(p*2.-1.,0.,1.); int l=max(0,int(floor(log2(float(textureSize(uHdr,0).y)/16.)))); ivec2 n=textureSize(uHdr,l); float s=0.; for(int y=0;y<n.y;y++) for(int x=0;x<n.x;x++) s+=min(dot(texelFetch(uHdr,ivec2(x,y),l).rgb,vec3(.2126,.7152,.0722)),.55/uExp); vMean=s/float(n.x*n.y); }`;
const POST_FS = `#version 300 es
precision highp float; in vec2 u; flat in float vMean; out vec4 o; uniform sampler2D uHdr,uFog,uDepth; uniform int uTone,uSS,uFogOn; uniform float uExp,uHi,uLo,uBloom,uAdapt; uniform vec3 uWb; uniform mat3x3 uM0,uM1,uM2,uM3,uM4; uniform vec2 uNF; const vec3 W=vec3(.2126,.7152,.0722);
vec3 grade(vec3 c,int i,float avg){ float l=dot(c,W); c=max(mix(vec3(l),c,uM0[i]),0.); c=pow(c/.18,uM1[i])*.18; return max(c*uM2[i]+uM3[i]*avg,0.); }
vec3 hab(vec3 x){ return ((x*(.15*x+.05)+.004)/(x*(.15*x+.5)+.06))-.0666667; }
// generic: a film curve with a soft foot, so that shade keeps its drawing; the colour stays with the brightness
vec3 tone(vec3 c){ float l=max(dot(c,W),1e-5);
  if(uTone==1) return c/(1.+c); if(uTone==2) return c*(1./(1.+l)); if(uTone==3) return c*(l*(1.+l/16.)/(1.+l)/l);
  if(uTone==4) return hab(c*2.)/hab(vec3(11.2)); vec3 a=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.); if(uTone==5) return a;
  vec3 s=c*1.7; a=mix(a,s*(1.+s/16.)/(1.+s),.6); float la=max(dot(a,W),1e-5); return mix(a,clamp(c/l*la,0.,1.),.75); }
vec3 vivid(vec3 c){ float l=dot(c,W),a=max(c.r,max(c.g,c.b)),s=a>1e-5?1.-min(c.r,min(c.g,c.b))/a:0.; return max(mix(vec3(l),c,1.+${VIVID}*(1.-.9*s)),0.); } // pale colours gain more than strong ones
float ld(float z){ return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); }
vec4 fog(vec2 p,float z){ vec2 s=vec2(textureSize(uFog,0)),q=p*s-.5,f=fract(q); ivec2 b=ivec2(floor(q)); vec4 r=vec4(0.); float w=0.; z=ld(z); for(int y=-1;y<=2;y++) for(int x=-1;x<=2;x++){ ivec2 i=clamp(b+ivec2(x,y),ivec2(0),ivec2(s)-1); float d=ld(textureLod(uDepth,(vec2(i)+.5)/s,0.).r),k=exp(-dot(vec2(x,y)-f,vec2(x,y)-f)*.6)/(.02+abs(d-z)/z); r+=texelFetch(uFog,i,0)*k; w+=k; } return r/w; }
vec3 wide(float l){ vec2 s=1./vec2(textureSize(uHdr,int(l))); vec3 c=vec3(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) c+=textureLod(uHdr,u+vec2(x,y)*s,l).rgb*float((2-abs(x))*(2-abs(y))); return c/16.; }
void main(){ vec3 s=vec3(0.); ivec2 b=ivec2(gl_FragCoord.xy)*uSS; float mean=max(vMean,1e-6),ex=uExp*mix(1.,clamp(pow(.27/(mean*uExp),.5),.6,2.),uAdapt),avg=mean*ex; vec3 bloom=uBloom>0.?(wide(2.)*.3+wide(4.)*.35+wide(6.)*.35):vec3(0.); vec4 f=vec4(0.,0.,0.,1.); if(uFogOn==1) f=fog(u,texelFetch(uDepth,b,0).r);
  for(int y=0;y<uSS;y++) for(int x=0;x<uSS;x++){ vec3 c=mix(min(texelFetch(uHdr,b+ivec2(x,y),0).rgb,vec3(60.)),bloom,uBloom)*f.a+f.rgb; c*=ex*uWb; float l=dot(c,W); int z=l>uHi*avg?1:l<uLo*avg?2:0; s+=pow(clamp(vivid(tone(grade(c,z,avg))),0.,1.),1./max(uM4[z],vec3(.05))); }
  o=vec4(s/float(uSS*uSS),1.); }`;
const TONES = { reinhard: 1, reinhard_luma: 2, reinhard_luminance: 3, hable: 4, aces: 5, generic: 6 };

export function kelvin(k) { // white point tint relative to 6500 K
  const f = T => { const t = T / 100, r = t <= 66 ? 255 : 329.7 * (t - 60) ** -.1332, g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -.0755, b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04; return [r, g, b].map(v => (Math.min(255, Math.max(1, v)) / 255) ** 2.2); };
  const a = f(k), w = f(6500); return a.map((v, i) => v / w[i]);
}
export function invert(m) { // general 4x4 inverse
  const a = []; for (let r = 0; r < 4; r++) { a.push([0, 1, 2, 3].map(c => m[c * 4 + r]).concat([0, 1, 2, 3].map(c => +(c === r)))); }
  for (let i = 0; i < 4; i++) { let p = i; for (let r = i; r < 4; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r; [a[i], a[p]] = [a[p], a[i]]; const d = a[i][i] || 1e-12; a[i] = a[i].map(v => v / d); for (let r = 0; r < 4; r++) if (r !== i) { const f = a[r][i]; a[r] = a[r].map((v, k) => v - f * a[i][k]); } }
  return Array.from({ length: 16 }, (_, i) => a[i % 4][4 + (i >> 2)]);
}
/** The sky of the shader once more in JavaScript, for the light it throws on surfaces. */
export function skyAt(E, d) {
  const s = E.stops, h = (d[1] - s[0]) / Math.max(s[3] - s[0], 1e-3), r = Math.max(0, Math.min(1, h)), w = 1 - (1 - r) ** (.8 / Math.max(s[1], .05)), q = Math.max(0, Math.min(1, h - s[2])), k = (1 - q * q * (3 - 2 * q)) * GLOW, e = 1 / (E.glare + .03), c = dot(d, E.sunDir);
  return E.horizon.map((v, i) => (v + (E.zenith[i] - v) * w) * E.sky * (.6 + .04 * E.rayleigh) + (E.sunLight[i] * E.mie * Math.max(0, c * .5 + .5) ** e + E.moonLight[i] * E.moonMie * .05 * Math.max(0, .5 - c * .5) ** e) * k);
}
function light(E) { // mean light of the sky from above, from the side and thrown back by the ground
  const U = [0, 0, 0], H = [0, 0, 0]; let u = 0, n = 0; for (let i = 0; i < 6; i++) for (let j = 0; j < 12; j++) { const y = (i + .5) / 6, r = Math.sqrt(1 - y * y), a = (j + .5) / 12 * 2 * Math.PI, c = skyAt(E, [Math.cos(a) * r, y, Math.sin(a) * r]); for (let k = 0; k < 3; k++) { U[k] += c[k] * y; H[k] += c[k] * r; } u += y; n += r; }
  const up = U.map(v => v / u * SHADE), sun = mulS(E.light, SUN * Math.min(1.2, E.lux / 100) * Math.max(0, E.dir[1])), D = up.map((v, i) => (v + sun[i]) * [.10, .11, .07][i]), calm = c => { const l = c[0] * .2126 + c[1] * .7152 + c[2] * .0722; return c.map(v => v + (l - v) * CALM); }; return { U: calm(up), H: calm(H.map((v, i) => v / n * .5 * SHADE + D[i] * .5 + up[i] * .1)), D };
}

export class Vibrant {
  constructor(r) {
    this.r = r; const g = this.g = r.g; this.depth = r.prog(VS, DEPTH_FS); this.main = r.prog(VS, FS); this.sky = r.prog(QUAD, SKY_FS); this.water = r.prog(VS, WATER_FS); this.cloud = r.prog(CLOUD_VS, CLOUD_FS); this.fogp = r.prog(QUAD, FOG_FS); this.post = r.prog(POST_VS, POST_FS); this.farp = r.prog(FAR_VS, COMMON + FAR_FS); this.farDepth = r.prog(FAR_VS, FAR_DEPTH_FS); this.farSea = r.prog(SEA_VS, WATER_FS); this.horizon = r.prog(QUAD, HORIZON_FS);
    const dt = (w, h, cmp) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.DEPTH_COMPONENT32F, w, h); for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], ...(cmp ? [[g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE], [g.TEXTURE_COMPARE_FUNC, g.LEQUAL], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]] : [[g.TEXTURE_MIN_FILTER, g.NEAREST], [g.TEXTURE_MAG_FILTER, g.NEAREST]])]) g.texParameteri(g.TEXTURE_2D, k, v); const f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, t, 0); g.drawBuffers([g.NONE]); return { t, f }; };
    this.raw = g.createSampler(); for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.samplerParameteri(this.raw, k, g.NEAREST); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.samplerParameteri(this.raw, k, g.CLAMP_TO_EDGE); // reads the shadow map as plain depth
    this.sm = dt(SIZE * 2, SIZE, true); this.sea = dt(1024, 1024, false); this.dt = dt;
    const v3 = (i, d) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_3D, t); g.texStorage3D(g.TEXTURE_3D, 1, i, 1, 1, 1); g.texParameteri(g.TEXTURE_3D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_3D, g.TEXTURE_MAG_FILTER, g.NEAREST); void d; return t; }; this.noC = v3(g.RGBA8); this.noI = v3(g.RGBA8UI); this.no2 = g.createTexture(); g.bindTexture(g.TEXTURE_2D_ARRAY, this.no2); g.texStorage3D(g.TEXTURE_2D_ARRAY, 1, g.RGBA8, 1, 1, 1); this.lamps = null;
  }
  target(w, h) {
    if (this.w === w && this.h === h) return; const g = this.g; for (const t of this.T || []) g.deleteTexture(t); for (const f of this.F || []) g.deleteFramebuffer(f); this.T = []; this.F = []; this.w = w; this.h = h;
    const col = (w, h, mip) => { const t = g.createTexture(); this.T.push(t); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, mip ? 1 + Math.floor(Math.log2(Math.max(w, h))) : 1, g.RGBA16F, w, h); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mip ? g.LINEAR_MIPMAP_NEAREST : g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); return t; }, fb = (c, d) => { const f = g.createFramebuffer(); this.F.push(f); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, c, 0); if (d) g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, d, 0); return f; };
    const z = () => { const d = this.dt(w, h, false); this.T.push(d.t); g.deleteFramebuffer(d.f); return d.t; }; this.hdr = col(w, h, true); this.z = z(); this.fb = fb(this.hdr, this.z); this.copy = col(w, h); this.cz = z(); this.cfb = fb(this.copy, this.cz); this.fw = Math.max(1, w >> 2); this.fh = Math.max(1, h >> 2); this.fog = col(this.fw, this.fh); this.ffb = fb(this.fog);
  }
  /** Colours of light sources: a volume with the mixed hue of every cell and up to four point lights that reach it. */
  setLamps(list, table) {
    const g = this.g; if (this.lamps) { g.deleteTexture(this.lamps.c); g.deleteTexture(this.lamps.i); g.deleteTexture(this.lamps.p); this.lamps = null; } const plain = [1, .72, .44], L = list.map(l => ({ ...l, ...(table[l.id] || { color: plain, point: false, plain: true }) })); if (!L.some(l => !l.plain)) return;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const l of L) if (!l.plain) l.p.forEach((v, i) => { lo[i] = Math.min(lo[i], Math.floor(v) - l.level); hi[i] = Math.max(hi[i], Math.floor(v) + l.level + 1); }); for (let i = 0; i < 3; i++) if (hi[i] - lo[i] > 176) { const m = Math.max(lo[i] + 88, Math.min(hi[i] - 88, 0)); lo[i] = m - 88; hi[i] = m + 88; }
    const [X, Y, Z] = hi.map((v, i) => v - lo[i]), n = X * Y * Z, C = new Float32Array(n * 4), I = new Uint8Array(n * 4), S = new Float32Array(n * 4), points = L.filter(l => l.point).sort((a, b) => len(a.p) - len(b.p)).slice(0, 255); points.forEach((l, i) => { l.n = i + 1; }); const P = new Float32Array(256 * 2 * 4); for (const l of points) { P.set([...l.p, l.level], l.n * 4); P.set([...l.color, 1], (256 + l.n) * 4); }
    for (const l of L) { const c = l.p.map((v, i) => Math.floor(v) - lo[i]), R = l.level; for (let z = Math.max(0, c[2] - R); z <= Math.min(Z - 1, c[2] + R); z++) { const r1 = R - Math.abs(z - c[2]); for (let y = Math.max(0, c[1] - r1); y <= Math.min(Y - 1, c[1] + r1); y++) { const r2 = r1 - Math.abs(y - c[1]); for (let x = Math.max(0, c[0] - r2); x <= Math.min(X - 1, c[0] + r2); x++) {
      const w = (r2 - Math.abs(x - c[0]) + 1) ** 2, i = (z * Y + y) * X + x, a = i * 4; C[a] += l.color[0] * w; C[a + 1] += l.color[1] * w; C[a + 2] += l.color[2] * w; C[a + 3] += w; if (!l.n) continue; let k = 0; for (let j = 1; j < 4; j++) if (S[a + j] < S[a + k]) k = j; if (w > S[a + k]) { S[a + k] = w; I[a + k] = l.n; } } } } }
    const out = new Uint8Array(n * 4); for (let a = 0; a < n * 4; a += 4) if (C[a + 3]) { const m = Math.max(C[a], C[a + 1], C[a + 2], 1e-6); for (let k = 0; k < 3; k++) out[a + k] = Math.max(1, C[a + k] / m * 255); out[a + 3] = 255 * Math.max(0, 1 - (S[a] + S[a + 1] + S[a + 2] + S[a + 3]) / C[a + 3]); }
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1); const vol = (f, d, fmt, lin) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_3D, t); g.texStorage3D(g.TEXTURE_3D, 1, f, X, Y, Z); g.texSubImage3D(g.TEXTURE_3D, 0, 0, 0, 0, X, Y, Z, fmt, g.UNSIGNED_BYTE, d); for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_3D, k, lin ? g.LINEAR : g.NEAREST); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T, g.TEXTURE_WRAP_R]) g.texParameteri(g.TEXTURE_3D, k, g.CLAMP_TO_EDGE); return t; }, p = g.createTexture(); g.bindTexture(g.TEXTURE_2D, p); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, 256, 2, 0, g.RGBA, g.FLOAT, P); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);
    this.lamps = { c: vol(g.RGBA8, out, g.RGBA, true), i: vol(g.RGBA8UI, I, g.RGBA_INTEGER, false), p, lo, dim: [X, Y, Z] };
  }
  bind(n, t, kind) { const g = this.g; g.activeTexture(g.TEXTURE0 + n); g.bindTexture(kind || g.TEXTURE_2D, t); }
  render(meshes, cam, o) {
    const g = this.g, r = this.r, W = r.canvas.width, H = r.canvas.height, ss = o.ssaa || 2, E = o.env; this.target(W * ss, H * ss);
    const eye = cam.pos, near = o.land ? .1 : .05, far = o.far || Math.max(200, o.radius * 12), view = lookAt(eye, cam.at, cam.up), VP = mul(persp(cam.fov || 60, W / H, near, far), view), HVP = cam.handFov ? mul(persp(cam.handFov, W / H, near, far), view) : VP, INV = invert(VP), I = light(E), sunC = mulS(E.light, Math.PI * SUN * Math.min(1.2, E.lux / 100)), wet = o.surface !== undefined && o.surface !== null;
    const d = norm(E.dir), up = Math.abs(d[1]) > .99 ? [0, 0, 1] : [0, 1, 0], cascade = (c, R) => { const base = lookAt(d, [0, 0, 0], up), t = 2 * R / SIZE, q = [0, 1].map(i => { const v = base[i] * c[0] + base[4 + i] * c[1] + base[8 + i] * c[2]; return Math.round(v / t) * t - v; }), s = add(c, add(mulS([base[0], base[4], base[8]], q[0]), mulS([base[1], base[5], base[9]], q[1]))); return mul(ortho(R, 0, REACH * 2), lookAt(add(s, mulS(d, REACH)), s, up)); }; // moves in whole texels, so edges stay calm in a film
    const small = o.radius * 1.15 < NEAR, R0 = small ? o.radius * 1.15 : NEAR, R1 = Math.max(small ? o.radius * 2 : FAR, 4), S0 = cascade(o.center, R0), S1 = cascade(o.center, R1), S2 = cascade(o.center, Math.min(FAR, Math.max(4, o.radius * 1.6))), cut = m => m.method === 0 || m.method === 5 ? -1 : m.method >= 6 ? .004 : .5, water = meshes.filter(m => m.mat.water), list = meshes.filter(m => !m.mat.water && !m.sprite), solid = list.filter(m => m.mat.method !== 4), clear = list.filter(m => m.mat.method === 4), land = o.land, wide = land ? land.seen('sea', VP, eye) : [], sea = water.length > 0;
    g.enable(g.DEPTH_TEST); g.depthMask(true); g.depthFunc(g.LEQUAL); g.disable(g.BLEND); g.disable(g.CULL_FACE); g.bindFramebuffer(g.FRAMEBUFFER, this.sm.f); g.viewport(0, 0, SIZE * 2, SIZE); g.clear(g.DEPTH_BUFFER_BIT); let u = this.depth.u; g.useProgram(this.depth.p); g.uniform1i(u.uTex, 0);
    if (E.lux > 0) [S0, S1].forEach((M, i) => { g.viewport(i * SIZE, 0, SIZE, SIZE); g.uniformMatrix4fv(u.uVP, false, M); for (const m of solid) { if (m.noShadow) continue; this.bind(0, m.mat.tex); g.uniform1f(u.uCut, cut(m.mat)); g.uniform4fv(u.uUV, r.frames(m.mat, o.t)[0]); g.bindVertexArray(m.vao); g.drawArrays(g.TRIANGLES, 0, m.n); } if (land) { const v = this.farDepth.u; g.useProgram(this.farDepth.p); g.uniformMatrix4fv(v.uVP, false, M); g.uniform1i(v.uInfo, 0); this.bind(0, land.info); land.draw('faces', land.seen('faces', M), v); g.useProgram(this.depth.p); } });
    const tall = land && E.lux > 0 ? land.horizon(this.horizon, d) : null, rim = land ? [land.off[0] - land.side / 2, land.off[2] - land.side / 2, 1 / land.side, 1] : [0, 0, 0, 0];
    if (sea) { g.useProgram(this.depth.p); g.disable(g.CULL_FACE); g.bindFramebuffer(g.FRAMEBUFFER, this.sea.f); g.viewport(0, 0, 1024, 1024); g.clear(g.DEPTH_BUFFER_BIT); g.uniformMatrix4fv(u.uVP, false, S2); g.uniform1f(u.uCut, -1); this.bind(0, r.white); for (const m of water) { g.bindVertexArray(m.vao); g.drawArrays(g.TRIANGLES, 0, m.n); } }
    const common = p => { const u = p.u; g.useProgram(p.p); const v3 = (n, v) => u[n] && g.uniform3fv(u[n], v), m4 = (n, v) => u[n] && g.uniformMatrix4fv(u[n], false, v); v3('uEye', eye); v3('uDir', d); v3('uSun', sunC); v3('uZen', E.zenith); v3('uHor', E.horizon); v3('uSunD', E.sunDir); v3('uSunL', E.sunLight); v3('uMoonL', E.moonLight); v3('uIrU', I.U); v3('uIrH', I.H); v3('uIrD', I.D); if (u.uStops) g.uniform4fv(u.uStops, E.stops); if (u.uMie) g.uniform4f(u.uMie, E.mie, E.moonMie, E.glare, E.rayleigh); if (u.uSky) g.uniform1f(u.uSky, E.sky); m4('uS0', S0); m4('uS1', S1); if (u.uBlocky) g.uniform1f(u.uBlocky, o.globals?.blocky || 0); if (u.uFogR) g.uniform2f(u.uFogR, o.fog?.start || 0, o.fog?.end || 0); if (u.uShadow) { g.uniform1i(u.uShadow, 4); this.bind(4, this.sm.t); } if (u.uDeep) { g.uniform1i(u.uDeep, 13); this.bind(13, this.sm.t); g.bindSampler(13, this.raw); g.uniform2f(u.uCasc, .5 / R0, .5 / R1); } if (u.uTall) { g.uniform1i(u.uTall, 10); this.bind(10, tall || r.white); g.uniform4fv(u.uLandR, tall ? rim : [0, 0, 0, 0]); } if (u.uLand) { g.uniform4fv(u.uLand, rim); g.uniform1i(u.uDye, 11); this.bind(11, land ? land.dye : this.no2, g.TEXTURE_2D_ARRAY); } return u; };
    // sky
    g.bindFramebuffer(g.FRAMEBUFFER, this.fb); g.viewport(0, 0, this.w, this.h); g.clearBufferfv(g.COLOR, 0, [...(o.background || [.13, .14, .16]), 1]); g.clear(g.DEPTH_BUFFER_BIT); g.depthMask(false);
    if (!o.flatBackground) { u = common(this.sky); const B = o.bodies || {}; g.uniformMatrix4fv(u.uInv, false, INV); g.uniform1i(u.uSunT, 0); g.uniform1i(u.uMoonT, 1); g.uniform1i(u.uCube, 5); this.bind(0, B.sun || r.white); this.bind(1, B.moon || r.white); this.bind(5, o.cube || null, g.TEXTURE_CUBE_MAP); g.uniform3fv(u.uOrb, B.axis || [0, 0, 1]); const clear = o.rain ? 0 : 1; g.uniform2f(u.uBody, B.sun && !E.end && !E.nether ? 14 * clear : 0, B.moon && !E.end && !E.nether ? 1.2 * clear : 0); const cl = E.cubemap; g.uniform4f(u.uCubeL, cl.ambient / 100, cl.sky * E.sky, cl.direct, o.cube ? 1 : 0); g.bindVertexArray(r.empty); g.drawArrays(g.TRIANGLES, 0, 3); }
    if (o.stars) r.stars(o, VP, eye, mulS([.55, .6, .75], o.stars * .05));
    g.depthMask(true);
    // things
    const start = () => { u = common(this.main); for (const [n, k] of [['uTex', 0], ['uTex2', 1], ['uMers', 2], ['uNrm', 3], ['uWaterD', 5], ['uCauT', 6], ['uLampP', 7], ['uLampC', 8], ['uLampI', 9]]) if (u[n]) g.uniform1i(u[n], k); g.uniformMatrix4fv(u.uVP, false, VP); g.uniform3fv(u.uAmb, E.ambient); g.uniform1f(u.uDesat, E.desat); g.uniform1f(u.uTime, o.t); g.uniform1f(u.uGlow, 1.6); const La = this.lamps, C = E.water.caustics; g.uniform1i(u.uLamps, La ? 1 : 0); this.bind(8, La?.c || this.noC, g.TEXTURE_3D); this.bind(9, La?.i || this.noI, g.TEXTURE_3D); this.bind(7, La?.p || r.white); if (La) { g.uniform3fv(u.uLampLo, La.lo); g.uniform3fv(u.uLampDim, La.dim); }
      g.uniform1i(u.uSeaOn, sea ? 1 : 0); this.bind(5, this.sea.t); this.bind(6, o.caustics || r.white); g.uniform3fv(u.uSeaA, add(E.water.absorb, E.water.scatter)); g.uniformMatrix4fv(u.uS2, false, S2); g.uniform4f(u.uCau, C ? C.scale : 0, Math.max(.01, C?.frame || .05), C?.power || 1, o.caustics ? Math.max(1, Math.round(o.caustics.h / o.caustics.w)) : 0); };
    const draw = m => { const M = m.mat, [a, b, mix] = r.frames(M, o.t), ua = m.uvAnim; g.uniformMatrix4fv(u.uVP, false, m.front ? HVP : VP); m.noDepth ? g.disable(g.DEPTH_TEST) : g.enable(g.DEPTH_TEST); if ((M.method === 0 || M.method === 3) && !m.two) g.enable(g.CULL_FACE); else g.disable(g.CULL_FACE); this.bind(0, M.tex); this.bind(1, M.tex); this.bind(2, M.mers || r.white); this.bind(3, M.nrm || r.white); g.uniform4fv(u.uUV, ua ? [...ua.offset, ...ua.scale] : a); g.uniform4fv(u.uUV2, b || a); g.uniform1f(u.uMix, b ? mix : 0); g.uniform1i(u.uMethod, M.method); g.uniform1i(u.uMask, M.mask ? 1 : 0); g.uniform1i(u.uHasMers, M.mers ? (M.noSss ? 2 : 1) : 0); g.uniform4fv(u.uMersC, M.mersC); g.uniform1i(u.uHasNrm, M.nk); if (M.nrm) g.uniform2f(u.uTexel, 1 / M.nrm.w, 1 / M.nrm.h); g.uniform4fv(u.uOver, m.overlay || [0, 0, 0, 0]); g.uniform1i(u.uUnlit, m.unlit ? 1 : 0); g.bindVertexArray(m.vao); g.drawArrays(g.TRIANGLES, 0, m.n); };
    { // depth first: every pixel is then lit only once
      g.colorMask(false, false, false, false); g.useProgram(this.depth.p); u = this.depth.u; g.uniform1i(u.uTex, 0); g.uniformMatrix4fv(u.uVP, false, VP); for (const m of solid) { const M = m.mat, f = r.frames(M, o.t), c = cut(M); if (m.front || m.noDepth || m.uvAnim || f[1] && c > 0) continue; if ((M.method === 0 || M.method === 3) && !m.two) g.enable(g.CULL_FACE); else g.disable(g.CULL_FACE); this.bind(0, M.tex); g.uniform1f(u.uCut, c); g.uniform4fv(u.uUV, f[0]); g.bindVertexArray(m.vao); g.drawArrays(g.TRIANGLES, 0, m.n); }
      g.colorMask(true, true, true, true);
    }
    start(); for (const m of solid) if (!m.front) draw(m); g.disable(g.CULL_FACE); g.enable(g.DEPTH_TEST);
    if (land) { u = common(this.farp); g.uniform1i(u.uArr, 12); this.bind(12, land.tex, g.TEXTURE_2D_ARRAY); g.uniform1i(u.uInfo, 0); this.bind(0, land.info); g.uniformMatrix4fv(u.uVP, false, VP); g.uniform3fv(u.uAmb, E.ambient); g.uniform3fv(u.uSeaA, add(E.water.absorb, E.water.scatter)); g.uniform1f(u.uSea, land.sea ?? -1e9); land.draw('faces', land.seen('faces', VP, eye), u); land.draw('plants', land.seen('plants', VP, eye, o.plants || 280), u, 12); }
    if (o.clouds) this.drawClouds(o, VP, eye, E, I);
    if (sea || wide.length) {
      g.bindFramebuffer(g.READ_FRAMEBUFFER, this.fb); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, this.cfb); g.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT, g.NEAREST); g.bindFramebuffer(g.FRAMEBUFFER, this.fb);
      const w = E.water, v = w.waves, wash = p => { u = common(p); for (const [n, k] of [['uWat', 1], ['uMers', 2], ['uNrm', 3], ['uScene', 5], ['uDepth', 6]]) g.uniform1i(u[n], k); this.bind(5, this.copy); this.bind(6, this.cz); g.uniformMatrix4fv(u.uVP, false, VP); g.uniformMatrix4fv(u.uInv, false, INV); g.uniform2f(u.uSize, this.w, this.h); g.uniform3fv(u.uAbs, w.absorb); g.uniform3fv(u.uScat, w.scatter); g.uniform3fv(u.uAmb, E.ambient); g.uniform4fv(u.uTint, [...w.tint, w.share]); g.uniform1f(u.uTime, o.t); g.uniform1f(u.uIn, wet ? 1 : 0); g.uniform4f(u.uW0, v?.frequency || 0, v?.speed || 0, (v?.depth || 0) * .55, v?.octaves || 0); g.uniform4f(u.uW1, v?.shape || 1, v?.pull || 0, v?.mix || 0, v?.turn || 0); g.uniform4f(u.uW2, v?.fs || 1, v?.ss || 1, 0, 0); }, wear = (M, near) => { const A = M.reel; this.bind(1, A.color, g.TEXTURE_2D_ARRAY); this.bind(2, A.mers || this.no2, g.TEXTURE_2D_ARRAY); this.bind(3, A.nrm || this.no2, g.TEXTURE_2D_ARRAY); g.uniform1i(u.uHasNrm, A.nrm ? 1 : 0); g.uniform1i(u.uHasMers, A.mers ? 1 : 0); g.uniform3fv(u.uFrame, r.step(M, o.t)); g.uniform3f(u.uClear, w.opacity, near, 0); };
      if (sea) { wash(this.water); for (const m of water) { wear(m.mat, 1); g.bindVertexArray(m.vao); g.drawArrays(g.TRIANGLES, 0, m.n); } }
      if (wide.length && land.water) { wash(this.farSea); wear(land.water, 1); land.draw('sea', wide, u); }
    }
    start(); g.enable(g.BLEND); g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA); g.depthMask(false); const dist = m => m.center ? len(sub(m.center, eye)) : 0; for (const m of clear.filter(m => !m.front).sort((a, b) => dist(b) - dist(a))) draw(m); for (const m of meshes.filter(m => m.sprite)) draw(m); g.disable(g.BLEND); g.depthMask(true);
    // fog with light shafts, a quarter of the size
    const air = E.air, A = wet ? E.waterFog : air, on = !o.flatBackground && o.haze !== false && (wet || air.density > 0); if (on) { g.disable(g.DEPTH_TEST); g.disable(g.CULL_FACE); g.bindFramebuffer(g.FRAMEBUFFER, this.ffb); g.viewport(0, 0, this.fw, this.fh); u = common(this.fogp); g.uniform1i(u.uDepth, 0); this.bind(0, this.z); g.uniformMatrix4fv(u.uInv, false, INV); const w = E.water, own = wet && !(A.given && A.density > 0); g.uniform4f(u.uAir, own ? 1 : A.density, own || A.uniform ? 1 : 0, A.g, wet ? 1 : .5); g.uniform3fv(u.uScat, own ? w.scatter.map((v, i) => v * 6 + w.tint[i] * .02) : A.scatter); g.uniform3fv(u.uAbs, own ? w.absorb : [A.absorb, A.absorb, A.absorb]); g.uniform2f(u.uHigh, A.zero, A.full); g.uniform1f(u.uLen, wet ? 60 : 260); g.uniform1f(u.uY, o.level || 0); g.uniform2f(u.uWet, wet ? 1 : 0, o.surface || 0); g.bindVertexArray(r.empty); g.drawArrays(g.TRIANGLES, 0, 3); g.bindFramebuffer(g.FRAMEBUFFER, this.fb); g.viewport(0, 0, this.w, this.h); g.enable(g.DEPTH_TEST); }
    const hand = solid.filter(m => m.front).concat(clear.filter(m => m.front)); if (hand.length) { start(); for (const m of hand) { const b = m.mat.method === 4; b ? (g.enable(g.BLEND), g.depthMask(false)) : (g.disable(g.BLEND), g.depthMask(true)); draw(m); } g.disable(g.BLEND); g.depthMask(true); }
    g.disable(g.CULL_FACE); g.disable(g.DEPTH_TEST); g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, W, H); g.useProgram(this.post.p); u = this.post.u; this.bind(0, this.hdr); g.generateMipmap(g.TEXTURE_2D); this.bind(1, this.fog); this.bind(2, this.z); g.uniform1i(u.uHdr, 0); g.uniform1i(u.uFog, 1); g.uniform1i(u.uDepth, 2); g.uniform1i(u.uFogOn, on ? 1 : 0); g.uniform1i(u.uSS, ss); g.uniform2f(u.uNF, near, far); g.uniform1f(u.uBloom, o.flatBackground ? 0 : .045); g.uniform1f(u.uAdapt, o.flatBackground || o.exposure ? 0 : 1);
    const lx = Math.max(E.glow / 100, 1e-4); g.uniform1f(u.uExp, o.exposure ?? (E.nether || E.end ? .9 : .9 * Math.min(4.5, lx ** -.35))); g.uniform1i(u.uTone, TONES[E.tone] || 6); g.uniform1f(u.uHi, E.hiMin); g.uniform1f(u.uLo, E.loMax); let wb = kelvin(E.kelvin); if (E.wb) wb = wb.map(v => 1 / v); { const l = wb[0] * .2126 + wb[1] * .7152 + wb[2] * .0722; wb = wb.map(v => v / l); } // "color_temperature": ice has 10000 K, desert 4400 K in Mojang's files, so a high number is cool (the documentation's sentence says the opposite)
     g.uniform3fv(u.uWb, wb); ['saturation', 'contrast', 'gain', 'offset', 'gamma'].forEach((k, i) => g.uniformMatrix3fv(u['uM' + i], false, [...E.grade[k], ...E.hi[k], ...E.lo[k]]));
    g.bindVertexArray(r.empty); g.drawArrays(g.TRIANGLES, 0, 3); g.bindVertexArray(null); const err = g.getError(); if (err) throw new Error('WebGL-Fehler ' + err);
  }
  drawClouds(o, VP, eye, E, I) { // lit like a surface that lets some light through
    const s = mulS(E.light, SUN * Math.min(1.2, E.lux / 100)), n = [[0, 1, 0], [0, -1, 0], [0, 0, -1], [0, 0, 1], [1, 0, 0], [-1, 0, 0]], f = n.flatMap(v => { const nl = Math.max(0, dot(v, E.dir)), thr = .18 * Math.max(0, .4 - dot(v, E.dir)); return [0, 1, 2].map(i => .82 * ((v[1] > 0 ? I.U[i] : v[1] < 0 ? (I.U[i] + E.horizon[i] * E.sky) * .42 : (I.U[i] + I.H[i]) * .5) + s[i] * (nl * .75 + thr))); }); this.r.clouds(this.cloud, o.clouds, VP, eye, f, .82);
  }
}
