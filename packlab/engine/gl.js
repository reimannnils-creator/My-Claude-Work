// WebGL2 renderer. Runs identically on a real GPU and on SwiftShader (software GPU on the CPU).
import { mul, lookAt, persp, sub, len, trans } from './mat.js';
import { Vibrant, invert } from './vvgl.js';
import { mips } from './mips.js';
import { inside } from './cull.js';
import { cloudBoxes, starSquares, CLOUD } from './weather.js';

const VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU; layout(location=3) in vec4 aC; layout(location=4) in vec2 aL;
uniform mat4 uVP; out vec3 vP; out vec3 vN; out vec2 vU; out vec4 vC; out vec2 vL;
void main(){ vP=aP; vN=aN; vU=aU; vC=aC; vL=aL; gl_Position=uVP*vec4(aP,1.); }`;
const FS = `#version 300 es
precision highp float;
in vec3 vP; in vec3 vN; in vec2 vU; in vec4 vC; in vec2 vL; out vec4 o;
uniform sampler2D uTex,uTex2; uniform vec4 uUV,uUV2; uniform float uMix; uniform int uMethod,uUnlit,uMask; uniform vec3 uEye; uniform vec4 uOver; uniform vec3 uDay; uniform vec4 uFog,uDawn; uniform vec3 uSunD; uniform vec2 uFogR;
float curve(float l){ return l/((1.-l)*3.+1.); }
vec3 haze(vec3 c){ if(uFogR.y<=uFogR.x) return c; vec3 v=vP-uEye; vec3 f=mix(uFog.rgb,uDawn.rgb,uDawn.a*pow(max(dot(normalize(v),uSunD),0.),2.)); return mix(c,f,clamp((mix(length(v.xz),length(v),uFog.a)-uFogR.x)/(uFogR.y-uFogR.x),0.,1.)); }
void main(){ // gamma space, fixed face shades, light level curve
  vec2 uv=vU*uUV.zw+uUV.xy; vec4 t=texture(uTex,uv,-.5); if(uMix>0.) t=mix(t,texture(uTex2,vU*uUV2.zw+uUV2.xy,-.5),uMix);
  if((uMethod==1||uMethod==2||uMethod==3)&&t.a<.5) discard; if(uMethod>=6&&t.a<.004) discard;
  vec3 base=t.rgb*(uMask==1||uMethod==7?mix(vec3(1.),vC.rgb,t.a):vC.rgb); base=mix(base,uOver.rgb,uOver.a);
  float glow=uMethod==5?1.:uMethod==6?1.-t.a:0.; float alpha=uMethod==4?t.a*vC.a:1.;
  if(uUnlit==1){ o=vec4(base,alpha); return; }
  vec3 b=max(max(vec3(curve(vL.x)),curve(vL.y)*uDay),vec3(.04)); o=vec4(mix(base*vC.a*b,base,glow),alpha); if(uMethod==4) o.rgb=base*b*(uFogR.y>0.?vC.a:1.); o.rgb=haze(o.rgb);
}`;
const QUAD = `#version 300 es
out vec2 u; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); u=p; gl_Position=vec4(p*2.-1.,.99999,1.); }`;
const SKY_FS = `#version 300 es
precision highp float; in vec2 u; out vec4 o; uniform mat4 uInv; uniform vec3 uEye,uZen,uHor,uBg; uniform int uMode; uniform sampler2D uSunT,uMoonT; uniform vec3 uSunD,uOrb; uniform vec2 uBody; uniform vec4 uDawn; uniform samplerCube uCube; uniform float uCubeOn;
vec4 body(sampler2D t,vec3 d,vec3 D,float size,vec4 uv){ float k=dot(d,D); if(k<=0.) return vec4(0.); vec2 p=vec2(dot(d,cross(uOrb,D)),dot(d,uOrb))/k/size; return any(greaterThan(abs(p),vec2(1.)))?vec4(0.):textureLod(t,(p*.5+.5)*uv.zw+uv.xy,0.); } // square 100 blocks away, added to the sky
void main(){ if(uMode==0){ o=vec4(uBg,1.); return; } vec4 q=uInv*vec4(u*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-uEye),c=mix(uHor,uZen,smoothstep(.02,.42,d.y)); if(uCubeOn>0.){ vec4 k=textureLod(uCube,d,0.); c=mix(c,k.rgb*uCubeOn,k.a); }
  vec2 h=normalize(d.xz+1e-5); float w=uDawn.a*smoothstep(-.35,1.,dot(h,normalize(uSunD.xz+1e-5)))*(1.-smoothstep(0.,.42,abs(d.y))); c=mix(c,uDawn.rgb,w);
  vec4 s=uBody.x>0.?body(uSunT,d,uSunD,.3,vec4(0.,0.,1.,1.)):vec4(0.),m=uBody.y>0.?body(uMoonT,d,-uSunD,.2,vec4(0.,0.,.25,.5)):vec4(0.); o=vec4(c+s.rgb*s.a*uBody.x+m.rgb*m.a*uBody.y,1.); }`;
const POINT_VS = `#version 300 es
layout(location=0) in vec4 aP; uniform mat4 uVP; uniform vec3 uOff; uniform vec3 uFace[6]; out vec3 vP; flat out vec3 vC; void main(){ vP=aP.xyz+uOff; vC=uFace[int(aP.w)]; gl_Position=uVP*vec4(vP,1.); }`;
const POINT_FS = `#version 300 es
precision highp float; in vec3 vP; flat in vec3 vC; out vec4 o; uniform vec3 uEye; uniform vec3 uFade; void main(){ o=vec4(vC,uFade.z*(1.-smoothstep(uFade.x,uFade.y,length(vP.xz-uEye.xz)))); }`;
const POST_FS = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D uHdr; uniform int uSS; void main(){ vec3 s=vec3(0.); ivec2 b=ivec2(gl_FragCoord.xy)*uSS; for(int y=0;y<uSS;y++) for(int x=0;x<uSS;x++) s+=texelFetch(uHdr,b+ivec2(x,y),0).rgb; o=vec4(s/float(uSS*uSS),1.); }`;
const METHODS = { opaque: 0, alpha_test: 1, double_sided: 2, alpha_test_ss: 3, blend: 4, emissive: 5, emissive_alpha: 6, mask_color: 7 };

export class Renderer {
  constructor(canvas) {
    const g = this.g = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, premultipliedAlpha: false }); if (!g) throw new Error('WebGL 2 ist nicht verfügbar');
    g.getExtension('EXT_color_buffer_float'); g.getExtension('OES_texture_float_linear'); this.canvas = canvas; this.textures = new Map(); this.meshes = [];
    this.main = this.prog(VS, FS); this.points = this.prog(POINT_VS, POINT_FS); this.sky = this.prog(QUAD, SKY_FS); this.post = this.prog(QUAD, POST_FS); this.empty = g.createVertexArray();
    this.white = this.upload({ w: 1, h: 1, data: new Uint8Array([255, 255, 255, 255]) }); const c = new Uint8Array(16 * 16 * 4); for (let i = 0; i < 256; i++) { const on = ((i >> 3) ^ (i >> 7)) & 1; c.set(on ? [255, 40, 90, 255] : [30, 26, 34, 255], i * 4); } this.missing = this.upload({ w: 16, h: 16, data: c });
  }
  prog(vs, fs) { const g = this.g, p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]]) { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(h)); g.attachShader(p, h); } g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = g.getUniformLocation(p, n); } return { p, u }; }
  upload(t, small = []) { const g = this.g, x = g.createTexture(); g.bindTexture(g.TEXTURE_2D, x); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); [t, ...small].forEach((l, i) => g.texImage2D(g.TEXTURE_2D, i, g.RGBA8, l.w, l.h, 0, g.RGBA, g.UNSIGNED_BYTE, l.data)); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAX_LEVEL, small.length); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, small.length ? g.NEAREST_MIPMAP_LINEAR : g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST); x.w = t.w; x.h = t.h; return x; }
  /** small: options for the copies used at a distance (mips.js), nothing for one size only. */
  async texture(stack, path, small) { if (!path) return this.missing; const key = small ? path + JSON.stringify(small) : path; if (!this.textures.has(key)) this.textures.set(key, stack.rgba(path).then(t => t ? this.upload(t, small ? mips(t, small) : []) : this.missing)); return this.textures.get(key); }
  /** Colour texture plus PBR layers. */
  async material(stack, m, kind = 'blocks') {
    const plain = this.fallback?.[kind], far = this.mips && kind === 'blocks' && m.tex && !/textures\/(entity|particle|items)\//.test(m.tex), key = `${far ? 'far|' : ''}${kind === 'blocks' ? '' : kind + '|'}${m.tex}|${m.method}|${m.flip ? m.flip.flipbook_texture : ''}${m.mask ? '|mask' : ''}`; this.mats ||= new Map(); if (this.mats.has(key)) return this.mats.get(key);
    const size = far && m.flip ? await stack.rgba(m.tex) : null, frames = size ? Math.max(1, Math.floor(size.h / size.w)) : 1, cut = !m.mask && /^(alpha_test|double_sided|alpha_test_ss|blend)$/.test(m.method || ''), small = c => far ? { frames, cut: !!c, ...(c && /leaves/.test(m.tex) ? { dark: .6 } : {}) } : undefined;
    const r = { key, method: METHODS[m.method] ?? 0, tex: await this.texture(stack, m.tex, small(cut)), flip: null, mask: m.mask, mers: null, mersC: plain || [0, 0, 1, 0], nrm: null, nk: 0, gate: /(^|\/)end_(portal|gateway)$/.test(m.tex || ''), water: /(^|\/)water_(still|flow)(_grey)?$/.test(m.tex || '') };
    if (m.flip) { const f = m.flip, n = Math.max(1, Math.floor(r.tex.h / (r.tex.w / (f.replicate > 1 ? 1 : 1)))); r.flip = { n, frames: f.frames || Array.from({ length: n }, (_, i) => i), ticks: f.ticks_per_frame || 1, blend: f.blend_frames !== false }; }
    const s = m.tex && await stack.textureSet(m.tex); if (s) { if (s.mers) r.mers = await this.texture(stack, s.mers, small()); if (s.mersColor) r.mersC = s.mersColor; r.noSss = !s.sss; if (s.normal) { r.nrm = await this.texture(stack, s.normal, small()); r.nk = 1; } else if (s.heightmap) { r.nrm = await this.texture(stack, s.heightmap, small()); r.nk = 2; } if (s.colorValue && r.tex === this.missing) r.tex = this.upload({ w: 1, h: 1, data: new Uint8Array(s.colorValue) }); }
    if (r.water) { const strip = async f => { const t = f && await stack.rgba(f); return t ? this.strip(t) : null; }; r.reel = { color: await strip(m.tex) || this.strip({ w: 1, h: 1, data: new Uint8Array([255, 255, 255, 255]) }), mers: await strip(s?.mers), nrm: await strip(s?.normal) }; }
    this.mats.set(key, r); return r;
  }
  mesh(v, mat, extra = {}) { // v: Float32Array, 14 floats per vertex, triangles
    const g = this.g, m = { vao: g.createVertexArray(), vbo: g.createBuffer(), n: v.length / 14, mat, ...extra }; g.bindVertexArray(m.vao); g.bindBuffer(g.ARRAY_BUFFER, m.vbo); g.bufferData(g.ARRAY_BUFFER, v, g.DYNAMIC_DRAW);
    let o = 0; [3, 3, 2, 4, 2].forEach((s, i) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, s, g.FLOAT, false, 56, o); o += s * 4; }); g.bindVertexArray(null); return m;
  }
  /** Draws the parts of a mesh that a view can show. P: planes(VP) */
  show(m, P) {
    const g = this.g; if (!m.cells || !P) { g.drawArrays(g.TRIANGLES, 0, m.n); return; }
    let from = 0, n = 0; for (const c of m.cells) { if (!inside(P, c.lo, c.hi)) continue; if (n && c.from === from + n) n += c.n; else { if (n) g.drawArrays(g.TRIANGLES, from, n); from = c.from; n = c.n; } } if (n) g.drawArrays(g.TRIANGLES, from, n);
  }
  free(m) { this.g.deleteBuffer(m.vbo); this.g.deleteVertexArray(m.vao); }
  target(w, h) { if (this.tw === w && this.thh === h) return; const g = this.g; if (this.hdr) { g.deleteTexture(this.hdr); g.deleteRenderbuffer(this.zb); g.deleteFramebuffer(this.fb); } this.tw = w; this.thh = h; this.hdr = g.createTexture(); g.bindTexture(g.TEXTURE_2D, this.hdr); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA16F, w, h); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); this.zb = g.createRenderbuffer(); g.bindRenderbuffer(g.RENDERBUFFER, this.zb); g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT32F, w, h); this.fb = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, this.fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, this.hdr, 0); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, this.zb); }
  /** The pictures of a flipbook, one below the other, as layers with mipmaps: calm at a distance. */
  strip(t) { const g = this.g, A = g.TEXTURE_2D_ARRAY, n = Math.max(1, Math.floor(t.h / t.w)), h = Math.min(t.w, t.h), x = g.createTexture(); g.bindTexture(A, x); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texStorage3D(A, 1 + Math.floor(Math.log2(t.w)), g.RGBA8, t.w, h, n); g.texSubImage3D(A, 0, 0, 0, 0, t.w, h, n, g.RGBA, g.UNSIGNED_BYTE, t.data.subarray(0, t.w * h * n * 4)); g.generateMipmap(A); g.texParameteri(A, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(A, g.TEXTURE_MAG_FILTER, g.NEAREST); return x; }
  /** Two layers of a flipbook and how far the second one shows. */
  step(mat, t) { if (!mat.flip) return [0, 0, 0]; const f = mat.flip, x = t * 20 / f.ticks, i = Math.floor(x), k = i => f.frames[i % f.frames.length]; return [k(i), k(i + 1), f.blend ? x - i : 0]; }
  frames(mat, t) { if (!mat.flip) return [[0, 0, 1, 1], null, 0]; const f = mat.flip, x = t * 20 / f.ticks, i = Math.floor(x), h = 1 / f.n, r = k => [0, f.frames[k % f.frames.length] * h, 1, h]; return [r(i), r(i + 1), f.blend ? x - i : 0]; }
  clouds(prog, c, VP, eye, faces, alpha) { // c: {map, base, shift, center}: picture, lower side, way the wind has pushed them, place of the scene in the world
    const g = this.g, wx = eye[0] + c.center[0] + c.shift, wz = eye[2] + c.center[2] + 4, cx = Math.floor(wx / CLOUD.CELL), cz = Math.floor(wz / CLOUD.CELL), far = c.reach || CLOUD.REACH, key = `${cx},${cz},${far}`; if (this.cl?.key !== key || this.cl.map !== c.map) { if (this.cl) this.free(this.cl); this.cl = { ...this.points4(cloudBoxes(c.map, cx, cz, far)), key, map: c.map }; } if (!this.cl.n) return;
    const u = prog.u, R = far * CLOUD.CELL; g.useProgram(prog.p); g.uniformMatrix4fv(u.uVP, false, VP); g.uniform3fv(u.uEye, eye); g.uniform3f(u.uOff, eye[0] - wx + cx * CLOUD.CELL, c.base, eye[2] - wz + cz * CLOUD.CELL); g.uniform3fv(u.uFace, faces); g.uniform3f(u.uFade, R * .55, R * .97, alpha); g.enable(g.DEPTH_TEST); g.enable(g.CULL_FACE); g.bindVertexArray(this.cl.vao);
    g.depthMask(true); g.colorMask(false, false, false, false); if (u.uFirst) g.uniform1f(u.uFirst, 1); g.drawArrays(g.TRIANGLES, 0, this.cl.n); g.colorMask(true, true, true, true); if (u.uFirst) g.uniform1f(u.uFirst, 0); g.depthMask(false); g.enable(g.BLEND); g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA); g.drawArrays(g.TRIANGLES, 0, this.cl.n); g.disable(g.BLEND); g.depthMask(true); g.disable(g.CULL_FACE); // nearest side only
  }
  stars(o, VP, eye, color) { const g = this.g, u = this.points.u, B = o.bodies, D = B.dir, A = B.axis, S = [D[1] * A[2] - D[2] * A[1], D[2] * A[0] - D[0] * A[2], D[0] * A[1] - D[1] * A[0]], k = o.starReach || 50; this.st ||= this.points4(starSquares()); g.useProgram(this.points.p); g.uniformMatrix4fv(u.uVP, false, mul(mul(VP, trans(...eye)), [...S.map(v => v * k), 0, ...D.map(v => v * k), 0, ...A.map(v => v * k), 0, 0, 0, 0, 1])); g.uniform3fv(u.uEye, [0, 0, 0]); g.uniform3f(u.uOff, 0, 0, 0); g.uniform3fv(u.uFace, Array(6).fill(color).flat()); g.uniform3f(u.uFade, 1e8, 2e8, 1); g.disable(g.CULL_FACE); g.disable(g.DEPTH_TEST); g.depthMask(false); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); g.bindVertexArray(this.st.vao); g.drawArrays(g.TRIANGLES, 0, this.st.n); g.disable(g.BLEND); g.enable(g.DEPTH_TEST); }
  points4(v) { const g = this.g, m = { vao: g.createVertexArray(), vbo: g.createBuffer(), n: v.length / 4 }; g.bindVertexArray(m.vao); g.bindBuffer(g.ARRAY_BUFFER, m.vbo); g.bufferData(g.ARRAY_BUFFER, v, g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 4, g.FLOAT, false, 16, 0); g.bindVertexArray(null); return m; }
  /** Six pictures of a pack's sky box as one texture: 0 north, 1 east, 2 south, 3 west, 4 up, 5 down. */
  cube(pics) {
    const g = this.g, t = g.createTexture(), n = Math.max(...pics.map(p => p.w)); g.bindTexture(g.TEXTURE_CUBE_MAP, t); const turn = (p, f) => { const d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const [a, b] = f(x, y), i = (Math.floor(b * p.h / n) * p.w + Math.floor(a * p.w / n)) * 4; d.set(p.data.subarray(i, i + 4), (y * n + x) * 4); } return d; }, e = n - 1, side = (x, y) => [e - x, y], flat = (x, y) => [x, e - y], F = [[1, side, g.TEXTURE_CUBE_MAP_POSITIVE_X], [3, side, g.TEXTURE_CUBE_MAP_NEGATIVE_X], [4, flat, g.TEXTURE_CUBE_MAP_POSITIVE_Y], [5, flat, g.TEXTURE_CUBE_MAP_NEGATIVE_Y], [2, side, g.TEXTURE_CUBE_MAP_POSITIVE_Z], [0, side, g.TEXTURE_CUBE_MAP_NEGATIVE_Z]];
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1); for (const [i, f, face] of F) g.texImage2D(face, 0, g.RGBA8, n, n, 0, g.RGBA, g.UNSIGNED_BYTE, turn(pics[i], f)); for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_CUBE_MAP, k, g.LINEAR); return t;
  }
  vv() { return this.vibrant ||= new Vibrant(this); }
  render(meshes, cam, o) {
    if (o.mode === 'vv') return this.vv().render(meshes, cam, o);
    const g = this.g, W = this.canvas.width, H = this.canvas.height, ss = o.ssaa || 2; this.target(W * ss, H * ss);
    const eye = cam.pos, far = o.far || Math.max(200, o.radius * 12), view = lookAt(eye, cam.at, cam.up), VP = mul(persp(cam.fov || 60, W / H, .05, far), view), HVP = cam.handFov ? mul(persp(cam.handFov, W / H, .05, far), view) : VP, bind = (n, t, k) => { g.activeTexture(g.TEXTURE0 + n); g.bindTexture(k || g.TEXTURE_2D, t); }; // the hand keeps its own field of view
    g.enable(g.DEPTH_TEST); g.depthMask(true); g.depthFunc(g.LEQUAL); g.bindFramebuffer(g.FRAMEBUFFER, this.fb); g.viewport(0, 0, W * ss, H * ss); g.clear(g.DEPTH_BUFFER_BIT); g.disable(g.BLEND); g.disable(g.CULL_FACE); g.depthMask(false); g.useProgram(this.sky.p); let u = this.sky.u; const B = o.bodies || {}, S = o.sky, dawn = o.dawn || [0, 0, 0, 0];
    g.uniform1i(u.uMode, S ? 1 : 0); g.uniform3fv(u.uBg, o.background || [.13, .14, .16]); g.uniformMatrix4fv(u.uInv, false, invert(VP)); g.uniform3fv(u.uEye, eye); g.uniform3fv(u.uZen, S?.zenith || [0, 0, 0]); g.uniform3fv(u.uHor, S?.horizon || [0, 0, 0]); g.uniform4fv(u.uDawn, dawn);
    g.uniform1i(u.uSunT, 0); g.uniform1i(u.uMoonT, 1); g.uniform1i(u.uCube, 2); bind(0, B.sun || this.white); bind(1, B.moon || this.white); bind(2, o.cube || null, g.TEXTURE_CUBE_MAP); g.uniform1f(u.uCubeOn, o.cube ? Math.max(.12, o.dayLight ?? 1) : 0); g.uniform3fv(u.uSunD, B.dir || [0, 1, 0]); g.uniform3fv(u.uOrb, B.axis || [0, 0, 1]); const see = o.rain ? 0 : 1; g.uniform2f(u.uBody, S && B.sun ? see : 0, S && B.moon ? see : 0);
    g.bindVertexArray(this.empty); g.drawArrays(g.TRIANGLES, 0, 3); if (o.stars && S) this.stars(o, VP, eye, [o.stars, o.stars, o.stars]); g.depthMask(true);
    if (o.clouds) { const k = o.cloudLight ?? 1; this.clouds(this.points, o.clouds, VP, eye, [1, .75, .9, .9, .8, .8].flatMap(v => [v * k, v * k, v * Math.min(1, k + .03)]), .75); }
    g.useProgram(this.main.p); u = this.main.u; g.uniformMatrix4fv(u.uVP, false, VP); g.uniform3fv(u.uEye, eye); g.uniform1i(u.uTex, 0); g.uniform1i(u.uTex2, 1); const dl = Math.max(0, ((o.dayLight ?? 1) - .2) / .8); g.uniform3f(u.uDay, .3 + .7 * dl, .3 + .7 * dl, .48 + .52 * dl); /* night is bluish */ g.uniform2f(u.uFogR, o.fog?.start || 0, o.fog?.end || 0); g.uniform4fv(u.uFog, [...(o.fog?.color || S?.horizon || [0, 0, 0]), o.fog?.color ? 1 : 0]); g.uniform4fv(u.uDawn, dawn); g.uniform3fv(u.uSunD, B.dir || [0, 1, 0]);
    const dist = m => m.center ? len(sub(m.center, eye)) : 0, clear = m => m.sprite ? 2 : m.mat.method === 4 ? 1 : 0, list = [...meshes].sort((a, b) => !!a.front - !!b.front || (a.front ? 0 : clear(a) - clear(b) || (clear(a) ? dist(b) - dist(a) : 0)));
    for (const m of list) { if (m.front) g.uniformMatrix4fv(u.uVP, false, HVP); const M = m.mat, [a, b, mix] = this.frames(M, o.t), bl = M.method === 4; m.noDepth ? g.disable(g.DEPTH_TEST) : g.enable(g.DEPTH_TEST); bl ? (g.enable(g.BLEND), g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA), g.depthMask(false)) : (g.disable(g.BLEND), g.depthMask(true)); if ((M.method === 0 || M.method === 3) && !m.two) g.enable(g.CULL_FACE); else g.disable(g.CULL_FACE);
      bind(0, M.tex); bind(1, M.tex); const ua = m.uvAnim; g.uniform4fv(u.uUV, ua ? [...ua.offset, ...ua.scale] : a); g.uniform4fv(u.uUV2, b || a); g.uniform1f(u.uMix, b ? mix : 0); g.uniform1i(u.uMethod, M.method); g.uniform1i(u.uMask, M.mask ? 1 : 0); g.uniform4fv(u.uOver, m.overlay || [0, 0, 0, 0]); g.uniform1i(u.uUnlit, m.unlit ? 1 : 0);
      g.bindVertexArray(m.vao); g.drawArrays(g.TRIANGLES, 0, m.n); }
    g.depthMask(true); g.disable(g.BLEND); g.disable(g.CULL_FACE); g.disable(g.DEPTH_TEST); g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, W, H); g.useProgram(this.post.p); u = this.post.u; bind(0, this.hdr); g.uniform1i(u.uHdr, 0); g.uniform1i(u.uSS, ss);
    g.bindVertexArray(this.empty); g.drawArrays(g.TRIANGLES, 0, 3); g.bindVertexArray(null); const err = g.getError(); if (err) throw new Error('WebGL-Fehler ' + err);
  }
}
