// Renderer: every output frame is the mean of many jittered samples in linear light. That one idea gives motion blur, depth of field,
// soft shadows and smooth edges at once; glow, tone curve and lens effects follow on the finished mean.
import * as THREE from 'three';
import { clamp, RAD, TAU, hash } from './core.js';
export { THREE };

const V3 = () => new THREE.Vector3(), V4 = () => new THREE.Vector4(), PL = 8;
const slot = () => ({ m: { value: new THREE.Matrix4() }, c: { value: V3() }, d: { value: V3() }, k: { value: V4() }, t: { value: null } });
export const G = {
  uPass: { value: 0 }, uEye: { value: V3() }, uUp: { value: V3() }, uDn: { value: V3() }, uJit: { value: V4() }, uTexel: { value: 1 / 1024 },
  uPl: { value: Array.from({ length: PL }, V4) }, uPlc: { value: Array.from({ length: PL }, V3) }, uPln: { value: 0 },
  uRim: { value: V3() }, uFog: { value: V3() }, uFogD: { value: V4() }, uTime: { value: 0 }, uGlintMap: { value: null }
};
const S = [slot(), slot()];
S.forEach((s, i) => { for (const [k, v] of Object.entries(s)) G[`uS${i}${k}`] = v; });

const VERT = `
#ifdef ARR
in float layer; flat out float vL;
#endif
out vec3 vN, vP, vC; out vec2 vUv;
uniform vec4 uvBox;
void main() {
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  #endif
  vec4 w = m * vec4(position, 1.); vP = w.xyz; vN = mat3(m) * normal; vUv = uvBox.xy + uv * uvBox.zw; vC = vec3(1.);
  #ifdef USE_COLOR
  vC = color;
  #endif
  #ifdef USE_INSTANCING_COLOR
  vC *= instanceColor;
  #endif
  #ifdef ARR
  vL = layer;
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = `
precision highp float; precision highp int; precision highp sampler2DArray;
#ifdef ARR
uniform sampler2DArray map; flat in float vL;
#else
uniform sampler2D map;
#endif
#ifdef BACK
uniform sampler2D back; uniform vec3 backTint;
#endif
in vec3 vN, vP, vC; in vec2 vUv; out vec4 o;
uniform vec4 tint, flash, clip; uniform float glow, cut, gloss, unlit, glint, lift, add, rim, bias; uniform vec3 glowTint;
uniform int uPass, uPln; uniform vec3 uEye, uUp, uDn, uRim, uFog; uniform vec4 uJit, uFogD; uniform float uTexel, uTime; uniform vec4 uPl[${PL}]; uniform vec3 uPlc[${PL}]; uniform sampler2D uGlintMap;
uniform mat4 uS0m, uS1m; uniform vec3 uS0c, uS1c, uS0d, uS1d; uniform vec4 uS0k, uS1k; uniform sampler2D uS0t, uS1t;
float dark(sampler2D t, mat4 M, float bias, vec3 n) {
  vec4 q = M * vec4(vP + n * .012, 1.); vec3 p = q.xyz / q.w * .5 + .5; if (p.x <= 0. || p.x >= 1. || p.y <= 0. || p.y >= 1. || p.z >= 1.) return 1.;
  vec2 a = uJit.zw * uTexel * 1.3, b = vec2(-a.y, a.x); p.z -= bias;
  return .25 * (step(p.z, texture(t, p.xy + a).r) + step(p.z, texture(t, p.xy - a).r) + step(p.z, texture(t, p.xy + b).r) + step(p.z, texture(t, p.xy - b).r));
}
vec3 sl(int i, vec3 n, vec3 v) { // shadow light: k = kind (0 off, 1 sun, 2 spot), cos outer, cos inner, bias
  vec4 k = i == 0 ? uS0k : uS1k; if (k.x == 0.) return vec3(0.); vec3 d = i == 0 ? uS0d : uS1d, c = i == 0 ? uS0c : uS1c, l; float f = 1.;
  if (k.x == 1.) l = d; else { vec3 e = d - vP; float r = length(e); l = e / r; vec3 ax = i == 0 ? vec3(uS0m[0][3], uS0m[1][3], uS0m[2][3]) : vec3(uS1m[0][3], uS1m[1][3], uS1m[2][3]); f = smoothstep(k.y, k.z, dot(-l, normalize(ax))) * 30. / (r * r + 1.); }
  float w = max(dot(n, l), 0.); if (w * f <= 0.) return vec3(0.); float s = i == 0 ? dark(uS0t, uS0m, k.w, n) : dark(uS1t, uS1m, k.w, n);
  float h = gloss > 0. ? gloss * pow(max(dot(n, normalize(l + v)), 0.), 40.) * 3. : 0.;
  return c * f * s * (w + h);
}
void main() {
  #ifdef ARR
  vec4 a = texture(map, vec3(vUv, vL));
  #elif defined(BACK)
  vec4 a = gl_FrontFacing ? texture(map, vUv, bias) : texture(back, vUv, bias) * vec4(backTint, 1.);
  #else
  vec4 a = texture(map, vUv, bias);
  #endif
  #ifdef INK
  a.rgb = mix(a.rgb / 12.92, pow((a.rgb + .055) / 1.055, vec3(2.4)), step(.04045, a.rgb)); if (cut < .01) a.a = 1. - pow(1. - a.a, 2.2);
  #endif
  if (dot(vP, clip.xyz) > clip.w) discard; a *= tint; a.rgb *= vC; if (a.a < cut) discard; if (uPass == 1) { o = vec4(1.); return; }
  vec3 n = normalize(gl_FrontFacing ? vN : -vN), e = uEye - vP; float D = length(e); vec3 v = e / D, alb = mix(a.rgb, flash.rgb, flash.a);
  vec3 L = mix(uDn, uUp, n.y * .5 + .5) * (1. + lift) + sl(0, n, v) + sl(1, n, v);
  for (int i = 0; i < ${PL}; i++) { if (i >= uPln) break; vec3 q = uPl[i].xyz - vP; float r = dot(q, q), R = uPl[i].w; float f = clamp(1. - r / (R * R), 0., 1.); L += uPlc[i] * f * f / (r * .6 + .25) * (max(dot(n, q / sqrt(r + 1e-5)), 0.) * .85 + .15); }
  float fr = pow(1. - max(dot(n, v), 0.), 3.); vec3 c = alb * mix(L, vec3(1.), unlit) + uRim * fr * rim * (1. - unlit) * (.3 + alb) + a.rgb * glowTint * glow;
  if (glint > 0.) { vec2 g = vUv * 1.6 + vec2(uTime * .07, uTime * .11); vec3 q = texture(uGlintMap, g).rgb + texture(uGlintMap, vec2(-g.y, g.x) * .7 - uTime * .05).rgb; c += q * vec3(.55, .28, 1.) * glint; }
  float fg = uFogD.x > 0. ? 1. - exp(-pow(max(D - uFogD.y, 0.) * uFogD.x, uFogD.z)) : 0.; c = mix(c, uFog, fg * (1. - uFogD.w * step(1.5, glow)));
  if (cut > .01) a.a = tint.a; // cut-out pictures are solid up to the edge, also over a transparent ground
  o = vec4(min(c, 24.) * a.a, a.a * (1. - add));
}`;

const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.colorSpace = THREE.SRGBColorSpace; white.needsUpdate = true;
/** Material of everything in a scene. Colours are linear light; glow adds light of its own. ink: the picture comes from tex(…, { ink: true }), so that thin dark strokes stay dark when they get small. */
export function mat(o = {}) {
  const { map = white, back, backTint = [1, 1, 1], tint = [1, 1, 1], alpha = 1, cut = .5, glow = 0, glowTint = [1, 1, 1], gloss = 0, unlit = 0, glint = 0, lift = 0, rim = 1, bias = 0, flash = [1, 0, 0, 0], add = 0, side = THREE.FrontSide, array, vertexColors = false, depthTest = true } = o;
  const see = o.blend || alpha < 1 || add > 0, u = { map: { value: map || (array ? null : white) }, tint: { value: new THREE.Vector4(...tint.slice(0, 3), alpha) }, flash: { value: new THREE.Vector4(...flash) }, glow: { value: glow }, glowTint: { value: new THREE.Vector3(...glowTint) }, cut: { value: see ? .004 : cut }, gloss: { value: gloss }, unlit: { value: unlit }, glint: { value: glint }, lift: { value: lift }, rim: { value: rim }, bias: { value: bias }, add: { value: add }, uvBox: { value: new THREE.Vector4(0, 0, 1, 1) }, clip: { value: new THREE.Vector4(0, 0, 0, 1) } };
  if (back) { u.back = { value: back }; u.backTint = { value: new THREE.Vector3(...backTint) }; }
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...u, ...G }, defines: { ...(array && { ARR: 1 }), ...(back && { BACK: 1 }), ...(o.ink && { INK: 1 }) }, side, vertexColors, transparent: !!see, depthWrite: o.depthWrite ?? !see, depthTest,
    blending: see ? THREE.CustomBlending : THREE.NoBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
  m.u = m.uniforms; return m;
}
/** Colour, alpha, flash ... of one material at run time. */
export function setMat(m, { tint, alpha, flash, glow, glint, unlit, lift, rim, glowTint, clip } = {}) { const u = m.uniforms; if (tint) u.tint.value.set(...tint, u.tint.value.w); if (alpha !== undefined) u.tint.value.w = alpha; if (flash) u.flash.value.set(...flash); if (clip) u.clip.value.set(...clip); if (glowTint) u.glowTint.value.set(...glowTint); for (const [k, v] of Object.entries({ glow, glint, unlit, lift, rim })) if (v !== undefined) u[k].value = v; return m; }

// --- full-screen passes -----------------------------------------------------------------------
const TRI = new THREE.BufferGeometry(); TRI.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const cam0 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
class Pass {
  constructor(frag, uniforms = {}, blend) {
    this.u = uniforms; const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, depthTest: false, depthWrite: false, vertexShader: 'out vec2 uvs; void main(){ uvs = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'precision highp float; in vec2 uvs; out vec4 o;\n' + frag,
      blending: blend ? THREE.CustomBlending : THREE.NoBlending, blendSrc: blend === 'erase' ? THREE.ZeroFactor : THREE.OneFactor, blendDst: blend === 'add' ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor, transparent: !!blend });
    const q = new THREE.Mesh(TRI, m); q.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(q);
  }
  run(r, target) { r.setRenderTarget(target); r.render(this.scene, cam0); }
}
const U = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));
const POST = `
uniform sampler2D tex, b0, b1, b2, b3, b4; uniform vec2 px; uniform vec3 bg, lo, hi, ghost; uniform float expo, bloom, tone, con, sat, vig, vigR, vigA, grain, seed, chroma, opac, zoom, scan, edge, clear, gamma, aspect, halo; uniform vec4 fade, bend; uniform vec2 luma, slide;
vec4 at(vec2 p) { return texture(tex, p); }
vec3 aces(vec3 x) { x *= .72; return clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.); }
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 1e-6), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
float rnd(vec2 p) { p = fract(p * vec2(.1031, .1030) + seed * .0137); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
float lum(vec3 c) { return dot(c, vec3(.3, .59, .11)); }
void main() {
  vec2 p = uvs, q = p - .5; if (bend.w != 0.) { float r = dot(q * vec2(aspect, 1.), q * vec2(aspect, 1.)); p = .5 + q * (1. + bend.w * (r - .35)); q = p - .5; }
  vec4 c;
  if (slide.x != 0. || slide.y > 0.) { c = vec4(0.); for (int i = 0; i < 24; i++) c += at(vec2(fract(p.x - slide.x + slide.y * ((float(i) + rnd(gl_FragCoord.xy)) / 24. - .5)), p.y)); c /= 24.; }
  else if (zoom > 0.) { c = vec4(0.); for (int i = 0; i < 14; i++) { float k = (float(i) + rnd(gl_FragCoord.xy)) / 14.; c += at(.5 + q * (1. - zoom * k)); } c /= 14.; }
  else if (chroma > 0.) { vec2 d = q * chroma * (.25 + dot(q, q) * 3.); vec4 m = at(p); c = vec4(at(p + d).r, m.g, at(p - d).b, m.a); } else c = at(p);
  if (edge > 0.) { float g = 0.; vec2 e = px; vec3 X = at(p + vec2(e.x, 0.)).rgb - at(p - vec2(e.x, 0.)).rgb, Y = at(p + vec2(0., e.y)).rgb - at(p - vec2(0., e.y)).rgb; g = sqrt(dot(X, X) + dot(Y, Y)); c = mix(c, vec4(vec3(smoothstep(.06, 1.1, g) * 1.5), 1.), edge); }
  vec3 B = (texture(b0, p).rgb * .3 + texture(b1, p).rgb * .27 + texture(b2, p).rgb * .22 + texture(b3, p).rgb * .13 + texture(b4, p).rgb * .08);
  vec3 col = c.rgb + B * bloom; float al = clear > 0. ? clamp(c.a + lum(B) * bloom * halo, 0., 1.) : 1.; if (clear == 0.) col += bg * (1. - c.a);
  col *= expo; float v = 1. - vig * smoothstep(vigR, vigR + .75, length(q * vec2(mix(1., aspect, vigA), 1.)) * 1.25); col *= v; float ka = max(al, 1e-4); if (clear > 0.) col /= ka;
  col = tone > .5 ? aces(col) : clamp(col, 0., 1.);
  float l = lum(col); col = mix(vec3(l), col, sat); col = pow(max(col, 0.), vec3(gamma)); col = (col - .18) * con + .18; col = max(col, 0.); col = col * mix(lo, hi, smoothstep(0., .6, lum(col)));
  col = srgb(clamp(col, 0., 1.));
  if (scan > 0.) col *= 1. - scan * (.5 + .5 * sin(gl_FragCoord.y * 1.5708)) * .5;
  col += (rnd(gl_FragCoord.xy) - .5) * grain; col = mix(col, fade.rgb, fade.a); if (clear > 0.) al = mix(al, 1., fade.a * step(1.5, clear)); if (luma.y > 0.) al *= smoothstep(luma.x - luma.y, luma.x + luma.y, lum(col)); o = vec4(clamp(col, 0., 1.), al * opac);
}`;
const DOWN = `uniform sampler2D tex; uniform vec2 px; uniform float thr, knee; void main() { vec4 s = vec4(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture(tex, uvs + vec2(x, y) * px) * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); s /= 16.;
  if (thr >= 0.) { float l = max(s.r, max(s.g, s.b)); s.rgb *= smoothstep(thr, thr + knee, l); } o = s; }`;
const BLUR = `uniform sampler2D tex; uniform vec2 dir; void main() { vec4 s = texture(tex, uvs) * .19648; s += (texture(tex, uvs + dir * 1.41176) + texture(tex, uvs - dir * 1.41176)) * .29690; s += (texture(tex, uvs + dir * 3.29412) + texture(tex, uvs - dir * 3.29412)) * .09447; s += (texture(tex, uvs + dir * 5.17647) + texture(tex, uvs - dir * 5.17647)) * .01038; o = s; }`;

const CLEAN = () => ({ exposure: 1, bloom: .25, thr: .9, knee: .8, tone: 1, contrast: 1, sat: 1.08, gamma: 1, vig: .35, vigR: .35, vigA: .45, grain: .012, chroma: 0, zoom: 0, scan: 0, edge: 0, bend: 0, halo: .9, opacity: 1, cover: false, lo: [1, 1, 1], hi: [1, 1, 1], fade: [0, 0, 0, 0], bg: [0, 0, 0], luma: [0, 0], slide: [0, 0] });
export class Stage {
  constructor(canvas, w, h) {
    this.w = w; this.h = h; this.r = new THREE.WebGLRenderer({ canvas, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false, powerPreference: 'high-performance' });
    const r = this.r; r.autoClear = false; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.setPixelRatio(1); r.setClearColor(0, 0); r.info.autoReset = false; r.sortObjects = true;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(50, w / h, .05, 600); this.lens = { size: 0, focus: 5 }; this.post = CLEAN(); this.clear = false; this.shutter = .5; this.jit = [0, 0]; this.shadowSize = 1024; this.layers = [];
    this.sun = null; this.spot = null; this.points = []; this.ambient = [[.35, .4, .5], [.16, .15, .15]]; this.rim = [0, 0, 0]; this.fog = null; this.look = new THREE.Vector3();
    const T = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });
    this.T = T; this.sh = [0, 1].map(() => null); this.shCam = [new THREE.OrthographicCamera(), new THREE.PerspectiveCamera()];
    this.add = new Pass('uniform sampler2D tex; uniform float k; void main() { o = min(texture(tex, uvs), vec4(32.)) * k; }', U({ tex: null, k: 1 }), 'add');
    this.over = new Pass('uniform sampler2D tex; uniform float gain, alpha; void main() { vec4 c = texture(tex, uvs); o = vec4(c.rgb * c.a * gain, c.a) * alpha; }', U({ tex: null, gain: 1, alpha: 1 }), 'over');
    this.erase = new Pass('uniform sampler2D tex; uniform float gain, alpha; void main() { o = vec4(texture(tex, uvs).a * alpha); }', U({ tex: null, gain: 1, alpha: 1 }), 'erase');
    this.down = new Pass(DOWN, U({ tex: null, px: new THREE.Vector2(), thr: -1, knee: 1 })); this.blur = new Pass(BLUR, U({ tex: null, dir: new THREE.Vector2() }));
    this.fin = new Pass(POST, U({ tex: null, b0: null, b1: null, b2: null, b3: null, b4: null, px: new THREE.Vector2(), bg: V3(), lo: V3(), hi: V3(), ghost: V3(), expo: 1, bloom: 0, tone: 1, con: 1, sat: 1, vig: 0, vigR: .4, vigA: .45, grain: 0, seed: 0, chroma: 0, zoom: 0, scan: 0, edge: 0, clear: 0, gamma: 1, aspect: w / h, halo: 1, opac: 1, fade: V4(), bend: V4(), slide: new THREE.Vector2(), luma: new THREE.Vector2() }));
    this.size(w, h);
  }
  size(w, h) {
    this.w = w; this.h = h; this.r.setSize(w, h, false); this.cam.aspect = w / h; for (const t of [this.one, this.acc, ...(this.mip || []).flat()]) t?.dispose(); const T = this.T;
    this.one = T(w, h, { depthBuffer: true }); this.acc = T(w, h); this.mip = [2, 4, 8, 16, 32].map(d => [0, 1].map(() => T(Math.max(2, w / d | 0), Math.max(2, h / d | 0))));
  }
  /** 2D drawing over (or under) the 3D picture; draw(ctx, t) works in pixels of a 1920 wide sheet. erase: what is drawn becomes a hole. */
  layer(draw, { under = false, gain = 1, w = 1920, erase = false } = {}) { const l = { draw, under, gain, erase, alpha: 1, on: true, W: w }; this.layers.push(l); return l; }
  shadows(i, j) {
    const L = i ? this.spot : this.sun, k = S[i], c = this.shCam[i]; if (!L || L.off) { k.k.value.set(0, 0, 0, 0); return; }
    const n = L.map || this.shadowSize; if (this.sh[i]?.width !== n) { this.sh[i]?.dispose(); const t = this.sh[i] = new THREE.WebGLRenderTarget(n, n, { depthBuffer: true }); t.depthTexture = new THREE.DepthTexture(n, n); k.t.value = t.depthTexture; }
    const at = new THREE.Vector3(...(L.at || [0, 0, 0])), soft = L.soft ?? .02, a = j.a * TAU, s = Math.sqrt(j.b) * soft; c.up.set(0, 1, 0);
    if (i) { c.fov = (L.angle || 40) * 2; c.near = .2; c.far = L.range || 60; c.aspect = 1; c.position.set(...L.pos); const q = c.position; q.x += Math.cos(a) * s * 8; q.y += Math.sin(a) * s * 8; if (Math.abs(at.x - q.x) + Math.abs(at.z - q.z) < .01) c.up.set(0, 0, 1); c.lookAt(at); k.d.value.copy(q); k.k.value.set(2, Math.cos((L.angle || 40) * RAD), Math.cos((L.angle || 40) * (L.edge ?? .6) * RAD), L.bias ?? .0006); }
    else { const d = new THREE.Vector3(...L.dir).normalize(), u = new THREE.Vector3(0, 1, 0).cross(d).normalize(), v = d.clone().cross(u); if (!u.lengthSq()) { u.set(1, 0, 0); v.set(0, 0, 1); c.up.set(0, 0, 1); } d.addScaledVector(u, Math.cos(a) * s).addScaledVector(v, Math.sin(a) * s).normalize(); const z = L.size || 14, f = L.far || 60; Object.assign(c, { left: -z, right: z, top: z, bottom: -z, near: 0, far: 2 * f }); c.position.copy(at).addScaledVector(d, f); c.lookAt(at); k.d.value.copy(d); k.k.value.set(1, 0, 0, L.bias ?? .0012 * 60 / f * z / 14); }
    c.updateProjectionMatrix(); c.updateMatrixWorld(); k.m.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); k.c.value.set(...L.col); G.uTexel.value = 1 / n;
    G.uPass.value = 1; const r = this.r, held = S.map(s => s.t.value); S.forEach(s => { s.t.value = white; }); r.setRenderTarget(this.sh[i]); r.clear(); const off = []; this.scene.traverseVisible(o => { if (o.isMesh && (o.noShadow || o.material.transparent && !o.castAnyway)) { off.push(o); } }); for (const o of off) o.visible = false; r.render(this.scene, c); for (const o of off) o.visible = true; G.uPass.value = 0; S.forEach((s, i) => { s.t.value = held[i]; });
  }
  sample(i, n, seed) {
    const h = (b, i) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }, sh = hash(seed, 3) * 0; const x = (h(2, i + 1) + sh) % 1, y = (h(3, i + 1) + sh) % 1;
    const c = this.cam, r = this.r; c.updateMatrixWorld(); c.updateProjectionMatrix(); G.uEye.value.setFromMatrixPosition(c.matrixWorld);
    G.uUp.value.set(...this.ambient[0]); G.uDn.value.set(...this.ambient[1]); G.uRim.value.set(...this.rim); const f = this.fog; G.uFog.value.set(...(f?.col || [0, 0, 0])); G.uFogD.value.set(f?.density || 0, f?.start || 0, f?.pow || 1, f?.through || 0);
    G.uPln.value = Math.min(PL, this.points.length); this.points.slice(0, PL).forEach((p, i) => { G.uPl.value[i].set(...p.pos, p.r || 8); const k = p.k ?? 1; G.uPlc.value[i].set(p.col[0] * k, p.col[1] * k, p.col[2] * k); });
    const ja = h(5, i + 1), a2 = h(7, i + 1); G.uJit.value.set(0, 0, Math.cos(ja * TAU) * (.4 + a2), Math.sin(ja * TAU) * (.4 + a2)); this.shadows(0, { a: ja, b: a2 }); this.shadows(1, { a: a2, b: ja });
    const P = c.projectionMatrix.elements; P[8] -= (x - .5) * 2 / this.w; P[9] -= (y - .5) * 2 / this.h; const keep = c.matrixWorld.clone(), lens = this.lens;
    if (lens.size > 0 && n > 1) { const a = h(11, i + 1) * TAU, q = Math.sqrt((i + .5) / n) * lens.size, dx = Math.cos(i * 2.39996 + a * 0) * q, dy = Math.sin(i * 2.39996) * q; const X = V3(), Y = V3(), Z = V3(); c.matrixWorld.extractBasis(X, Y, Z); c.matrixWorld.setPosition(V3().setFromMatrixPosition(c.matrixWorld).addScaledVector(X, dx).addScaledVector(Y, dy)); P[8] -= P[0] * dx / lens.focus; P[9] -= P[5] * dy / lens.focus; }
    c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false;
    r.setRenderTarget(this.one); r.clear(); this.paint(true); r.setRenderTarget(this.one); r.render(this.scene, c); this.paint(false); c.matrixWorld.copy(keep); c.matrixAutoUpdate = true; c.matrixWorldAutoUpdate = true;
    this.add.u.tex.value = this.one.texture; this.add.u.k.value = 1 / n; this.add.run(r, this.acc);
  }
  paint(under) {
    for (const l of this.layers) {
      if (l.under !== under || !l.on || l.alpha <= 0) continue;
      if (!l.c || l.c.width !== this.w) { l.c = document.createElement('canvas'); l.c.width = this.w; l.c.height = this.h; l.x = l.c.getContext('2d', { willReadFrequently: false }); l.tex?.dispose(); l.tex = new THREE.CanvasTexture(l.c); l.tex.colorSpace = THREE.SRGBColorSpace; l.tex.generateMipmaps = false; l.tex.minFilter = THREE.LinearFilter; }
      const x = l.x, k = this.w / l.W; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.filter = 'none'; x.clearRect(0, 0, this.w, this.h); x.setTransform(k, 0, 0, k, 0, 0); x.imageSmoothingEnabled = false; l.draw(x, this.now, l.W, l.W * this.h / this.w); l.tex.needsUpdate = true;
      const P = l.erase ? this.erase : this.over; P.u.tex.value = l.tex; P.u.gain.value = l.gain; P.u.alpha.value = l.alpha; P.run(this.r, this.one);
    }
  }
  /** One finished frame at time t, as the mean of n samples across the open shutter. */
  frame(t, fps, n, update) {
    const r = this.r; r.info.reset(); r.setRenderTarget(this.acc); r.clear(); this.prep?.(t);
    const open = typeof this.shutter === 'function' ? this.shutter(t) : this.shutter;
    const lo = Math.max(0, ...(this.cuts || []).filter(c => c <= t + 1e-3).map(c => c + 1e-4)), hi = Math.min(1e9, ...(this.cuts || []).filter(c => c > t + 1e-3)) - 1e-4; // a frame never mixes two shots
    for (let i = 0; i < n; i++) { const q = Math.min(hi, Math.max(lo, t + ((i + .5) / n - .5) * open / fps)); this.now = q; const r5 = Math.sqrt((i + .5) / n), a5 = i * 2.39996; this.jit = [Math.cos(a5) * r5, Math.sin(a5) * r5]; G.uTime.value = q; this.post = CLEAN(); update(q); this.scene.updateMatrixWorld(); this.sample(i, n, 1); }
    t = Math.min(hi, Math.max(lo, t)); this.now = t; this.jit = [0, 0]; this.post = CLEAN(); update(t); this.finish(t, fps);
  }
  finish(t, fps) {
    const r = this.r, p = this.post, u = this.fin.u; let src = this.acc; const pass = (P, target) => P.run(r, target);
    if (p.bloom > 0) this.mip.forEach(([a, b], i) => { const d = this.down.u; d.tex.value = src.texture; d.px.value.set(1 / src.width, 1 / src.height); d.thr.value = i ? -1 : p.thr; d.knee.value = p.knee; pass(this.down, a); const q = this.blur.u; for (let k = 0; k < 2; k++) { q.tex.value = a.texture; q.dir.value.set(1 / a.width, 0); pass(this.blur, b); q.tex.value = b.texture; q.dir.value.set(0, 1 / a.height); pass(this.blur, a); } src = a; });
    u.tex.value = this.acc.texture; this.mip.forEach(([a], i) => u['b' + i].value = a.texture); u.px.value.set(1 / this.w, 1 / this.h); u.bg.value.set(...p.bg); u.lo.value.set(...p.lo); u.hi.value.set(...p.hi); u.fade.value.set(...p.fade); u.luma.value.set(...p.luma); u.slide.value.set(...p.slide); u.bend.value.set(0, 0, 0, p.bend);
    for (const [k, v] of Object.entries({ expo: p.exposure, bloom: p.bloom, tone: p.tone, con: p.contrast, sat: p.sat, vig: p.vig, vigR: p.vigR, vigA: p.vigA, grain: p.grain, seed: Math.round(t * fps) % 997, chroma: p.chroma, zoom: p.zoom, scan: p.scan, edge: p.edge, clear: this.clear ? p.cover ? 2 : 1 : 0, gamma: p.gamma, aspect: this.w / this.h, halo: p.halo, opac: p.opacity })) u[k].value = v;
    r.setRenderTarget(null); r.clear(); pass(this.fin, null);
  }
}
