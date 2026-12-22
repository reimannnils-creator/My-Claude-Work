// WebGL2 renderer. Runs identically on a real GPU and on SwiftShader (software GPU on the CPU).
import { mul, lookAt, persp, ortho, sub, add, mulS, norm, len } from './mat.js';

const VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU; layout(location=3) in vec4 aC; layout(location=4) in vec2 aL;
uniform mat4 uVP; out vec3 vP; out vec3 vN; out vec2 vU; out vec4 vC; out vec2 vL;
void main(){ vP=aP; vN=aN; vU=aU; vC=aC; vL=aL; gl_Position=uVP*vec4(aP,1.); }`;
const SHADOW_FS = `#version 300 es
precision highp float; in vec2 vU; uniform sampler2D uTex; uniform vec4 uUV; uniform float uCut; void main(){ if(texture(uTex,vU*uUV.zw+uUV.xy).a<uCut) discard; }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vP; in vec3 vN; in vec2 vU; in vec4 vC; in vec2 vL; out vec4 o;
uniform sampler2D uTex,uTex2,uMers,uNrm; uniform sampler2DShadow uShadow; uniform mat4 uSVP; uniform vec4 uUV,uUV2; uniform float uMix;
uniform int uMode,uMethod,uHasMers,uHasNrm,uUnlit; uniform vec4 uMersC; uniform vec3 uEye,uDir,uSun,uAmb,uZen,uHor; uniform vec4 uOver; uniform float uSky,uDesat,uDay; uniform vec2 uTexel; uniform int uMask; uniform vec4 uFog; uniform vec2 uFogR;
vec3 lin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
float curve(float l){ return l/((1.-l)*3.+1.); }
vec3 skyCol(vec3 d){ return mix(uHor,uZen,smoothstep(0.,.55,max(d.y,0.)))*uSky*mix(.35,1.,smoothstep(-.4,.05,d.y)); }
vec3 haze(vec3 c,vec3 f){ return uFogR.y<=0.?c:mix(c,f,clamp((length(vP.xz-uEye.xz)-uFogR.x)/(uFogR.y-uFogR.x),0.,1.)); }
float shadow(vec3 n){ vec4 q=uSVP*vec4(vP+n*.03,1.); vec3 s=q.xyz/q.w*.5+.5; if(any(lessThan(s,vec3(0.)))||any(greaterThan(s,vec3(1.)))) return 1.; float r=0.; for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) r+=texture(uShadow,vec3(s.xy+vec2(x,y)/2048.*1.2,s.z-.0008)); return r/9.; }
void main(){
  vec2 uv=vU*uUV.zw+uUV.xy; vec4 t=texture(uTex,uv); if(uMix>0.) t=mix(t,texture(uTex2,vU*uUV2.zw+uUV2.xy),uMix);
  if((uMethod==1||uMethod==2||uMethod==3)&&t.a<.5) discard; if(uMethod>=6&&t.a<.004) discard;
  vec3 N=normalize(vN); if(!gl_FrontFacing&&uMethod!=0) N=-N;
  vec3 base=t.rgb*(uMask==1||uMethod==7?mix(vec3(1.),vC.rgb,t.a):vC.rgb); base=mix(base,uOver.rgb,uOver.a);
  float glow=uMethod==5?1.:uMethod==6?1.-t.a:0.; float alpha=uMethod==4?t.a*vC.a:1.;
  if(uUnlit==1){ o=vec4(uMode==1?lin(base):base,alpha); return; }
  if(uMode==0){ // classic: gamma space, fixed face shades, light level curve
    float b=max(curve(vL.x),curve(vL.y)*uDay); b=max(b,.04); o=vec4(mix(base*vC.a*b,base,glow),alpha); if(uMethod==4) o.rgb=base*b*(uFogR.y>0.?vC.a:1.); o.rgb=haze(o.rgb,uFog.rgb); return; }
  vec4 m=uHasMers>0?texture(uMers,uv):uMersC; float metal=m.r,emis=m.g,rough=clamp(m.b,.045,1.),sss=uHasMers==2?0.:m.a;
  if(uHasNrm>0){ vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 du1=dFdx(vU),du2=dFdy(vU); vec3 p2=cross(dp2,N),p1=cross(N,dp1); vec3 T=p2*du1.x+p1*du2.x,B=p2*du1.y+p1*du2.y; float k=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20)); T*=k;B*=k; vec3 q;
    if(uHasNrm==1){ q=texture(uNrm,uv).xyz*2.-1.; q.y=-q.y; } else { float h=texture(uNrm,uv).r; q=vec3(h-texture(uNrm,uv+vec2(uTexel.x,0.)).r,h-texture(uNrm,uv+vec2(0.,uTexel.y)).r,.5); }
    N=normalize(T*q.x+B*q.y+N*max(q.z,.05)); }
  vec3 alb=lin(base),V=normalize(uEye-vP),L=normalize(uDir),H=normalize(V+L); float nl=max(dot(N,L),0.),nv=max(dot(N,V),1e-3),nh=max(dot(N,H),0.),vh=max(dot(V,H),0.);
  vec3 F0=mix(vec3(.04),alb,metal),F=F0+(1.-F0)*pow(1.-vh,5.); float a=rough*rough,a2=a*a,d=nh*nh*(a2-1.)+1.; float D=a2/(3.14159265*d*d),k=(rough+1.)*(rough+1.)/8.,G=1./((nv*(1.-k)+k)*(nl*(1.-k)+k)*4.);
  float sh=shadow(normalize(vN))*(vL.y>.01?1.:0.); vec3 dif=alb*(1.-metal);
  vec3 c=((dif*(1.-F)/3.14159265+F*min(D*G,64.))*nl+dif*sss*.12*pow(max(dot(-V,L),0.)*.5+.5,3.))*uSun*sh;
  float ao=vC.a; vec3 R=reflect(-V,N),Fa=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.);
  c+=(dif*(mix(skyCol(N),(uHor+uZen)*.5*uSky,.65)*.55+uAmb)+Fa*mix(skyCol(R),skyCol(N),rough)*.6)*ao*max(vL.y*vL.y,.02);
  c+=dif*vec3(1.,.72,.44)*vL.x*vL.x*1.1*ao;
  vec3 ec=mix(alb,vec3(dot(alb,vec3(.2126,.7152,.0722))),uDesat); c=mix(c,ec*1.6,glow); c+=ec*emis*5.; c=haze(c,skyCol(normalize(vP-uEye))); o=vec4(c,alpha);
}`;
const QUAD = `#version 300 es
out vec2 u; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); u=p; gl_Position=vec4(p*2.-1.,.99999,1.); }`;
const SKY_FS = `#version 300 es
precision highp float; in vec2 u; out vec4 o; uniform mat4 uInv; uniform vec3 uEye,uZen,uHor,uDir,uSun,uBg; uniform float uSky,uMie,uGlare; uniform int uMode; uniform sampler2D uSunT,uMoonT; uniform vec3 uSunD,uOrb; uniform vec2 uBody;
vec4 body(sampler2D t,vec3 d,vec3 D,float size,vec4 uv){ float k=dot(d,D); if(k<=0.) return vec4(0.); vec2 p=vec2(dot(d,cross(uOrb,D)),dot(d,uOrb))/k/size; return any(greaterThan(abs(p),vec2(1.)))?vec4(0.):textureLod(t,(p*.5+.5)*uv.zw+uv.xy,0.); } // square 100 blocks away, added to the sky
vec3 bodies(vec3 d){ vec4 s=uBody.x>0.?body(uSunT,d,uSunD,.3,vec4(0.,0.,1.,1.)):vec4(0.),m=uBody.y>0.?body(uMoonT,d,-uSunD,.2,vec4(0.,0.,.25,.5)):vec4(0.); return s.rgb*s.a*uBody.x+m.rgb*m.a*uBody.y; }
void main(){ if(uMode==0){ o=vec4(uBg,1.); return; } vec4 q=uInv*vec4(u*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-uEye); if(uMode==2){ o=vec4(mix(uHor,uZen,smoothstep(.02,.42,d.y))*uSky+bodies(d),1.); return; } vec3 c=mix(uHor,uZen,smoothstep(0.,.55,max(d.y,0.)))*uSky; float s=max(dot(d,normalize(uDir)),0.); vec3 b=bodies(d); c+=uSun*(uBody.x>0.?vec3(0.):vec3(smoothstep(.9994,.9997,s)*3.))+b*b+uSun*(pow(s,64.)*.10*(uMie+.25)+pow(s,8.)*uGlare*.5); o=vec4(c*mix(.55,1.,smoothstep(-.25,.02,d.y)),1.); }`;
const POST_FS = `#version 300 es
precision highp float; in vec2 u; out vec4 o; uniform sampler2D uHdr; uniform int uMode,uTone,uSS; uniform float uExp,uHi,uLo; uniform vec3 uWb; uniform mat3x3 uM0,uM1,uM2,uM3,uM4; uniform vec2 uPx;
vec3 grade(vec3 c,int i){ float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,uM0[i]),0.); c=pow(c/.18,uM1[i])*.18; return max(c*uM2[i]+uM3[i],0.); }
vec3 hab(vec3 x){ return ((x*(.15*x+.05)+.004)/(x*(.15*x+.5)+.06))-.0666667; }
vec3 tone(vec3 c){ float l=max(dot(c,vec3(.2126,.7152,.0722)),1e-5);
  if(uTone==1) return c/(1.+c); if(uTone==2) return c*(1./(1.+l)); if(uTone==3) return c*(l*(1.+l/16.)/(1.+l)/l);
  if(uTone==4) return hab(c*2.)/hab(vec3(11.2)); vec3 a=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.); if(uTone==5) return a;
  float la=max(dot(a,vec3(.2126,.7152,.0722)),1e-5); return mix(a,clamp(c/l*la,0.,1.),.35); }
void main(){ vec3 s=vec3(0.); ivec2 b=ivec2(gl_FragCoord.xy)*uSS; float avg=dot(textureLod(uHdr,vec2(.5),20.).rgb,vec3(.2126,.7152,.0722))*uExp;
  for(int y=0;y<uSS;y++) for(int x=0;x<uSS;x++){ vec3 c=texelFetch(uHdr,b+ivec2(x,y),0).rgb;
    if(uMode==1){ c*=uExp*uWb; float l=dot(c,vec3(.2126,.7152,.0722)); int z=l>uHi*avg?1:l<uLo*avg?2:0; c=pow(clamp(tone(grade(c,z)),0.,1.),1./max(uM4[z],vec3(.05))); } s+=c; }
  o=vec4(s/float(uSS*uSS),1.); }`;
const METHODS = { opaque: 0, alpha_test: 1, double_sided: 2, alpha_test_ss: 3, blend: 4, emissive: 5, emissive_alpha: 6, mask_color: 7 }, TONES = { reinhard: 1, reinhard_luma: 2, reinhard_luminance: 3, hable: 4, aces: 5, generic: 6 };

function kelvin(k) { // white point tint relative to 6500 K
  const f = T => { const t = T / 100, r = t <= 66 ? 255 : 329.7 * (t - 60) ** -.1332, g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -.0755, b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04; return [r, g, b].map(v => (Math.min(255, Math.max(1, v)) / 255) ** 2.2); };
  const a = f(k), w = f(6500); return a.map((v, i) => v / w[i]);
}
function invert(m) { // general 4x4 inverse
  const a = []; for (let r = 0; r < 4; r++) { a.push([0, 1, 2, 3].map(c => m[c * 4 + r]).concat([0, 1, 2, 3].map(c => +(c === r)))); }
  for (let i = 0; i < 4; i++) { let p = i; for (let r = i; r < 4; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r; [a[i], a[p]] = [a[p], a[i]]; const d = a[i][i] || 1e-12; a[i] = a[i].map(v => v / d); for (let r = 0; r < 4; r++) if (r !== i) { const f = a[r][i]; a[r] = a[r].map((v, k) => v - f * a[i][k]); } }
  return Array.from({ length: 16 }, (_, i) => a[i % 4][4 + (i >> 2)]);
}

export class Renderer {
  constructor(canvas) {
    const g = this.g = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, premultipliedAlpha: false }); if (!g) throw new Error('WebGL 2 ist nicht verfügbar');
    g.getExtension('EXT_color_buffer_float'); g.getExtension('OES_texture_float_linear'); this.canvas = canvas; this.textures = new Map(); this.meshes = [];
    this.main = this.prog(VS, FS); this.depth = this.prog(VS, SHADOW_FS); this.sky = this.prog(QUAD, SKY_FS); this.post = this.prog(QUAD, POST_FS); this.empty = g.createVertexArray();
    this.white = this.upload({ w: 1, h: 1, data: new Uint8Array([255, 255, 255, 255]) }); const c = new Uint8Array(16 * 16 * 4); for (let i = 0; i < 256; i++) { const on = ((i >> 3) ^ (i >> 7)) & 1; c.set(on ? [255, 40, 90, 255] : [30, 26, 34, 255], i * 4); } this.missing = this.upload({ w: 16, h: 16, data: c });
    this.sm = g.createTexture(); g.bindTexture(g.TEXTURE_2D, this.sm); g.texStorage2D(g.TEXTURE_2D, 1, g.DEPTH_COMPONENT32F, 2048, 2048); for (const [k, v] of [[g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE], [g.TEXTURE_COMPARE_FUNC, g.LEQUAL], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v);
    this.sfb = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, this.sfb); g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, this.sm, 0); g.drawBuffers([g.NONE]);
  }
  prog(vs, fs) { const g = this.g, p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]]) { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(h)); g.attachShader(p, h); } g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(p, i).name; u[n] = g.getUniformLocation(p, n); } return { p, u }; }
  upload(t) { const g = this.g, x = g.createTexture(); g.bindTexture(g.TEXTURE_2D, x); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, t.w, t.h, 0, g.RGBA, g.UNSIGNED_BYTE, t.data); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST); x.w = t.w; x.h = t.h; return x; }
  async texture(stack, path) { if (!path) return this.missing; if (!this.textures.has(path)) this.textures.set(path, stack.rgba(path).then(t => t ? this.upload(t) : this.missing)); return this.textures.get(path); }
  /** Colour texture plus PBR layers. */
  async material(stack, m) {
    const key = `${m.tex}|${m.method}|${m.flip ? m.flip.flipbook_texture : ''}${m.mask ? '|mask' : ''}`; this.mats ||= new Map(); if (this.mats.has(key)) return this.mats.get(key);
    const r = { key, method: METHODS[m.method] ?? 0, tex: await this.texture(stack, m.tex), flip: null, mask: m.mask, mers: null, mersC: [0, 0, 1, 0], nrm: null, nk: 0 };
    if (m.flip) { const f = m.flip, n = Math.max(1, Math.floor(r.tex.h / (r.tex.w / (f.replicate > 1 ? 1 : 1)))); r.flip = { n, frames: f.frames || Array.from({ length: n }, (_, i) => i), ticks: f.ticks_per_frame || 1, blend: f.blend_frames !== false }; }
    const s = m.tex && await stack.textureSet(m.tex); if (s) { if (s.mers) r.mers = await this.texture(stack, s.mers); if (s.mersColor) r.mersC = s.mersColor; r.noSss = !s.sss; if (s.normal) { r.nrm = await this.texture(stack, s.normal); r.nk = 1; } else if (s.heightmap) { r.nrm = await this.texture(stack, s.heightmap); r.nk = 2; } if (s.colorValue && r.tex === this.missing) r.tex = this.upload({ w: 1, h: 1, data: new Uint8Array(s.colorValue) }); }
    this.mats.set(key, r); return r;
  }
  mesh(v, mat, extra = {}) { // v: Float32Array, 14 floats per vertex, triangles
    const g = this.g, m = { vao: g.createVertexArray(), vbo: g.createBuffer(), n: v.length / 14, mat, ...extra }; g.bindVertexArray(m.vao); g.bindBuffer(g.ARRAY_BUFFER, m.vbo); g.bufferData(g.ARRAY_BUFFER, v, g.DYNAMIC_DRAW);
    let o = 0; [3, 3, 2, 4, 2].forEach((s, i) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, s, g.FLOAT, false, 56, o); o += s * 4; }); g.bindVertexArray(null); return m;
  }
  free(m) { this.g.deleteBuffer(m.vbo); this.g.deleteVertexArray(m.vao); }
  target(w, h) { if (this.tw === w && this.thh === h) return; const g = this.g; if (this.hdr) { g.deleteTexture(this.hdr); g.deleteRenderbuffer(this.zb); g.deleteFramebuffer(this.fb); } this.tw = w; this.thh = h; this.hdr = g.createTexture(); g.bindTexture(g.TEXTURE_2D, this.hdr); g.texStorage2D(g.TEXTURE_2D, 1 + Math.floor(Math.log2(Math.max(w, h))), g.RGBA16F, w, h); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_NEAREST); this.zb = g.createRenderbuffer(); g.bindRenderbuffer(g.RENDERBUFFER, this.zb); g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT32F, w, h); this.fb = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, this.fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, this.hdr, 0); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, this.zb); }
  frames(mat, t) { if (!mat.flip) return [[0, 0, 1, 1], null, 0]; const f = mat.flip, x = t * 20 / f.ticks, i = Math.floor(x), h = 1 / f.n, r = k => [0, f.frames[k % f.frames.length] * h, 1, h]; return [r(i), r(i + 1), f.blend ? x - i : 0]; }
  render(meshes, cam, o) {
    const g = this.g, W = this.canvas.width, H = this.canvas.height, ss = o.ssaa || 2, vv = o.mode === 'vv', E = o.env; this.target(W * ss, H * ss);
    const eye = cam.pos, far = o.far || Math.max(200, o.radius * 12), view = lookAt(eye, cam.at, cam.up), VP = mul(persp(cam.fov || 60, W / H, .05, far), view), HVP = cam.handFov ? mul(persp(cam.handFov, W / H, .05, far), view) : VP; // the hand keeps its own field of view
    let SVP = VP; g.enable(g.DEPTH_TEST); g.depthMask(true); g.depthFunc(g.LEQUAL);
    if (vv) { const d = norm(E.dir), R = o.radius * 1.15, up = Math.abs(d[1]) > .99 ? [0, 0, 1] : [0, 1, 0]; SVP = mul(ortho(R, .1, R * 4), lookAt(add(o.center, mulS(d, R * 2)), o.center, up)); g.bindFramebuffer(g.FRAMEBUFFER, this.sfb); g.viewport(0, 0, 2048, 2048); g.clear(g.DEPTH_BUFFER_BIT); g.disable(g.CULL_FACE); g.useProgram(this.depth.p); g.uniformMatrix4fv(this.depth.u.uVP, false, SVP); g.activeTexture(g.TEXTURE0); g.uniform1i(this.depth.u.uTex, 0);
      for (const m of meshes) { if (m.noShadow || m.mat.method === 4) continue; g.bindTexture(g.TEXTURE_2D, m.mat.tex); g.uniform1f(this.depth.u.uCut, m.mat.method === 0 || m.mat.method === 5 ? -1 : m.mat.method >= 6 ? .004 : .5); g.uniform4fv(this.depth.u.uUV, this.frames(m.mat, o.t)[0]); g.bindVertexArray(m.vao); g.drawArrays(g.TRIANGLES, 0, m.n); } }
    g.bindFramebuffer(g.FRAMEBUFFER, this.fb); g.viewport(0, 0, W * ss, H * ss); g.clear(g.DEPTH_BUFFER_BIT); g.disable(g.BLEND); g.disable(g.CULL_FACE); g.depthMask(false); g.useProgram(this.sky.p); let u = this.sky.u; const sunC = vv ? mulS(E.light, Math.PI * Math.min(1.2, E.lux / 100)) : [0, 0, 0];
    g.uniform1i(u.uMode, vv && !o.flatBackground ? 1 : o.sky && !vv ? 2 : 0); g.uniform3fv(u.uBg, o.background || [.13, .14, .16]); if (o.sky && !vv) { g.uniformMatrix4fv(u.uInv, false, invert(VP)); g.uniform3fv(u.uEye, eye); g.uniform3fv(u.uZen, o.sky.zenith); g.uniform3fv(u.uHor, o.sky.horizon); g.uniform1f(u.uSky, o.dayLight ?? 1); } if (vv) { g.uniformMatrix4fv(u.uInv, false, invert(VP)); g.uniform3fv(u.uEye, eye); g.uniform3fv(u.uZen, E.zenith); g.uniform3fv(u.uHor, E.horizon); g.uniform3fv(u.uDir, E.dir); g.uniform3fv(u.uSun, sunC); g.uniform1f(u.uSky, E.sky); g.uniform1f(u.uMie, E.mie); g.uniform1f(u.uGlare, E.glare); }
    { const B = o.bodies || {}, on = (vv && !o.flatBackground) || !!o.sky; g.uniform1i(u.uSunT, 0); g.uniform1i(u.uMoonT, 1); [B.sun, B.moon].forEach((t, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t || this.white); }); g.uniform3fv(u.uSunD, B.dir || [0, 1, 0]); g.uniform3fv(u.uOrb, B.axis || [0, 0, 1]); g.uniform2f(u.uBody, on && B.sun ? vv ? 2 : 1 : 0, on && B.moon ? 1 : 0); }
    g.bindVertexArray(this.empty); g.drawArrays(g.TRIANGLES, 0, 3); g.depthMask(true);
    g.useProgram(this.main.p); u = this.main.u; g.uniformMatrix4fv(u.uVP, false, VP); g.uniform1i(u.uMode, vv ? 1 : 0); g.uniform3fv(u.uEye, eye); g.uniform1i(u.uTex, 0); g.uniform1i(u.uTex2, 1); g.uniform1i(u.uMers, 2); g.uniform1i(u.uNrm, 3); g.uniform1i(u.uShadow, 4); g.uniformMatrix4fv(u.uSVP, false, SVP); g.uniform1f(u.uDay, o.dayLight ?? 1); g.uniform2f(u.uFogR, o.fog?.start || 0, o.fog?.end || 0); if (o.sky) g.uniform4fv(u.uFog, [...o.sky.horizon.map(v => v * (o.dayLight ?? 1)), 1]);
    if (vv) { g.uniform3fv(u.uDir, E.dir); g.uniform3fv(u.uSun, sunC); g.uniform3fv(u.uAmb, E.ambient); g.uniform3fv(u.uZen, E.zenith); g.uniform3fv(u.uHor, E.horizon); g.uniform1f(u.uSky, E.sky); g.uniform1f(u.uDesat, E.desat); }
    const bind = (n, t) => { g.activeTexture(g.TEXTURE0 + n); g.bindTexture(g.TEXTURE_2D, t); }; bind(4, this.sm);
    const dist = m => m.center ? len(sub(m.center, eye)) : 0, clear = m => m.mat.method === 4, list = [...meshes].sort((a, b) => !!a.front - !!b.front || (a.front ? 0 : clear(a) - clear(b) || (clear(a) ? dist(b) - dist(a) : 0)));
    for (const m of list) { if (m.front) g.uniformMatrix4fv(u.uVP, false, HVP); const M = m.mat, [a, b, mix] = this.frames(M, o.t), bl = M.method === 4; m.noDepth ? g.disable(g.DEPTH_TEST) : g.enable(g.DEPTH_TEST); bl ? (g.enable(g.BLEND), g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA), g.depthMask(false)) : (g.disable(g.BLEND), g.depthMask(true)); if ((M.method === 0 || M.method === 3) && !m.two) g.enable(g.CULL_FACE); else g.disable(g.CULL_FACE);
      bind(0, M.tex); bind(1, M.tex); bind(2, M.mers || this.white); bind(3, M.nrm || this.white); const ua = m.uvAnim; g.uniform4fv(u.uUV, ua ? [...ua.offset, ...ua.scale] : a); g.uniform4fv(u.uUV2, b || a); g.uniform1f(u.uMix, b ? mix : 0); g.uniform1i(u.uMethod, M.method); g.uniform1i(u.uMask, M.mask ? 1 : 0); g.uniform1i(u.uHasMers, M.mers ? (M.noSss ? 2 : 1) : 0); g.uniform4fv(u.uMersC, M.mersC); g.uniform1i(u.uHasNrm, M.nk); if (M.nrm) g.uniform2f(u.uTexel, 1 / M.nrm.w, 1 / M.nrm.h); g.uniform4fv(u.uOver, m.overlay || [0, 0, 0, 0]); g.uniform1i(u.uUnlit, m.unlit ? 1 : 0);
      g.bindVertexArray(m.vao); g.drawArrays(g.TRIANGLES, 0, m.n); }
    g.depthMask(true); g.disable(g.BLEND); g.disable(g.CULL_FACE); g.disable(g.DEPTH_TEST); g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, W, H); g.useProgram(this.post.p); u = this.post.u; bind(0, this.hdr); if (vv) g.generateMipmap(g.TEXTURE_2D); g.uniform1i(u.uHdr, 0); g.uniform1i(u.uMode, vv ? 1 : 0); g.uniform1i(u.uSS, ss);
    if (vv) { const lx = Math.max(E.lux / 100, 1e-4); g.uniform1f(u.uExp, o.exposure ?? .9 * Math.min(6, lx ** -.35)); g.uniform1i(u.uTone, TONES[E.tone] || 6); g.uniform1f(u.uHi, E.hiMin); g.uniform1f(u.uLo, E.loMax); let wb = kelvin(E.kelvin); if (!E.wb) wb = wb.map(v => 1 / v); g.uniform3fv(u.uWb, wb); ['saturation', 'contrast', 'gain', 'offset', 'gamma'].forEach((k, i) => g.uniformMatrix3fv(u['uM' + i], false, [...E.grade[k], ...E.hi[k], ...E.lo[k]])); }
    g.bindVertexArray(this.empty); g.drawArrays(g.TRIANGLES, 0, 3); g.bindVertexArray(null); const err = g.getError(); if (err) throw new Error('WebGL-Fehler ' + err);
  }
}
