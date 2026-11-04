// DashGL – Nachbearbeitung: Bloom-Kette (Hell-Pass mit weichem Knie, Herunter-/Hochskalieren mit
// eigenen Filtern), Composite (Belichtung, Filmkurve, Farbkorrektur, Vignette, Speedlines, radiale
// Unschärfe, chromatische Aberration, Blitz, Körnung, Dithering) und ein günstiges Overlay für "low".
import { PRELUDE, COMMON, OUTPUT } from './glsl.js';
import { Geometry } from './geometry.js';
import { RenderTarget } from './texture.js';
import { Color } from './math.js';

const VS = `
attribute vec2 position;
varying vec2 vUv;
void main() { vUv = position * 0.5 + 0.5; gl_Position = vec4(position, 0.0, 1.0); }
`;
// Lesen/Schreiben je nach Zielformat (HDR-Float oder kodiertes RGBA8)
const IO = `
${COMMON}
${OUTPUT}
vec3 rd(sampler2D t, vec2 uv) {
  vec3 c = texture2D(t, uv).rgb;
#ifdef LDR
  c = dd_decode(c);
#endif
  return c;
}
vec4 wr(vec3 c) {
#ifdef LDR
  return vec4(dd_encode(c), 1.0);
#else
  return vec4(c, 1.0);
#endif
}
`;

const PREFILTER = `
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform vec4 uThresh; // Schwelle, Knie, Obergrenze
varying vec2 vUv;
${IO}
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
void main() {
  vec3 a = rd(tSrc, vUv + uTexel * vec2(-1.0, -1.0));
  vec3 b = rd(tSrc, vUv + uTexel * vec2(1.0, -1.0));
  vec3 c = rd(tSrc, vUv + uTexel * vec2(-1.0, 1.0));
  vec3 d = rd(tSrc, vUv + uTexel * vec2(1.0, 1.0));
  // helligkeitsgewichtet: einzelne grelle Pixel flackern nicht
  float wa = 1.0 / (1.0 + lum(a)), wb = 1.0 / (1.0 + lum(b)), wc = 1.0 / (1.0 + lum(c)), wd = 1.0 / (1.0 + lum(d));
  vec3 col = (a * wa + b * wb + c * wc + d * wd) / (wa + wb + wc + wd);
  float l = max(col.r, max(col.g, col.b));
  float k = max(uThresh.y, 1e-3);
  float s = clamp(l - uThresh.x + k, 0.0, 2.0 * k);
  s = s * s / (4.0 * k);
  col *= max(s, l - uThresh.x) / max(l, 1e-4);
  gl_FragColor = wr(min(col, vec3(uThresh.z)));
}
`;
const DOWN = `
uniform sampler2D tSrc;
uniform vec2 uTexel;
varying vec2 vUv;
${IO}
void main() {
  vec3 c = rd(tSrc, vUv) * 0.5;
  c += rd(tSrc, vUv + uTexel * vec2(-1.0, -1.0)) * 0.125;
  c += rd(tSrc, vUv + uTexel * vec2(1.0, -1.0)) * 0.125;
  c += rd(tSrc, vUv + uTexel * vec2(-1.0, 1.0)) * 0.125;
  c += rd(tSrc, vUv + uTexel * vec2(1.0, 1.0)) * 0.125;
  gl_FragColor = wr(c);
}
`;
// up = aktuelle Stufe + Zelt-Filter(nächstkleinere Stufe) · Radius
const UP = `
uniform sampler2D tLow;
uniform sampler2D tCur;
uniform vec2 uTexel;
uniform float uRadius;
varying vec2 vUv;
${IO}
void main() {
  vec2 t = uTexel;
#ifdef TENT9
  vec3 s = rd(tLow, vUv) * 4.0;
  s += (rd(tLow, vUv + vec2(t.x, 0.0)) + rd(tLow, vUv - vec2(t.x, 0.0)) + rd(tLow, vUv + vec2(0.0, t.y)) + rd(tLow, vUv - vec2(0.0, t.y))) * 2.0;
  s += rd(tLow, vUv + t) + rd(tLow, vUv - t) + rd(tLow, vUv + vec2(t.x, -t.y)) + rd(tLow, vUv + vec2(-t.x, t.y));
  s /= 16.0;
#else
  vec3 s = (rd(tLow, vUv + t * 0.5) + rd(tLow, vUv - t * 0.5) + rd(tLow, vUv + vec2(t.x, -t.y) * 0.5) + rd(tLow, vUv + vec2(-t.x, t.y) * 0.5)) * 0.25;
#endif
  gl_FragColor = wr(rd(tCur, vUv) + s * uRadius);
}
`;

const COMPOSITE = `
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform vec2 uRes;
uniform float uTime;
uniform vec4 uP1;       // Belichtung, Bloom-Stärke (normiert), Sättigung, Kontrast
uniform vec4 uP2;       // Vignette, Speed, Aberration, Körnung
uniform vec3 uTint;
uniform vec3 uVigColor; // sRGB
uniform vec4 uFlash;    // sRGB + Alpha
uniform vec3 uMode;     // x: Bloom vorhanden, y: Alpha aus Szene, z: Leuchtendes zählt als Deckkraft
varying vec2 vUv;
${IO}
void main() {
  vec2 uv = vUv;
  vec2 p = uv - 0.5;
  vec2 pa = vec2(p.x * uRes.x / uRes.y, p.y);
  float r = length(pa);
  float speed = uP2.y;
  float ca = uP2.z + speed * 0.5;
  vec3 col;
  if (speed > 0.001) {
    // radiale Unschärfe zum Rand (Richtung Bildmitte) + Farbsäume
    float amt = speed * 0.06 * smoothstep(0.12, 0.85, r);
    vec2 cs = p * (ca * 0.014 * r);
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      vec2 q = 0.5 + p * (1.0 - amt * float(i) / 7.0);
      acc += vec3(rd(tScene, q - cs).r, rd(tScene, q).g, rd(tScene, q + cs).b);
    }
    col = acc * 0.125;
  } else if (ca > 0.001) {
    vec2 cs = p * (ca * 0.014 * r);
    col = vec3(rd(tScene, uv - cs).r, rd(tScene, uv).g, rd(tScene, uv + cs).b);
  } else col = rd(tScene, uv);
  if (uMode.x > 0.5) col += rd(tBloom, uv) * uP1.y;
  col *= uTint * uP1.x;
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = max(mix(vec3(l), col, uP1.z), 0.0);
  col = dd_toSRGB(dd_tonemap(col));
  col = clamp((col - 0.5) * uP1.w + 0.5, 0.0, 1.0);
  if (speed > 0.001) {
    // Speedlines: schmale, flackernde Strahlen am Bildrand
    float ang = atan(pa.y, pa.x) * 25.0;
    float seg = floor(ang);
    float h = hash12(vec2(seg, floor(uTime * 16.0)));
    float th = 1.0 - 0.4 * speed;
    float on = clamp((h - th) / max(1.0 - th, 1e-3), 0.0, 1.0);
    float w = 1.0 - smoothstep(0.06, 0.35, abs(fract(ang) - 0.5) * 2.0 * (0.6 + r));
    col = mix(col, vec3(1.0), clamp(on * 1.6, 0.0, 1.0) * w * smoothstep(0.3, 0.9, r) * speed * 0.85);
  }
  float v = smoothstep(0.3, 1.0, r * 1.05);
  col = mix(col, uVigColor, clamp(v * v * uP2.x * 1.6, 0.0, 1.0));
  col = mix(col, uFlash.rgb, uFlash.a);
  float alpha = 1.0;
  if (uMode.y > 0.5) {
    // transparentes Bild: Hintergrund ist schwarz -> Farbe wirkt vormultipliziert; Glühen (additiv) erhält Deckkraft
    float a0 = clamp(texture2D(tScene, uv).a, 0.0, 1.0);
    alpha = uMode.z > 0.5 ? max(a0, clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0)) : a0;
    col = clamp(col / max(alpha, 1e-3), 0.0, 1.0);
  } else {
    float n = hash12(gl_FragCoord.xy + fract(uTime * 7.31) * 157.0);
    col += (n - 0.5) * uP2.w * 0.14;
    col += (hash12(gl_FragCoord.yx * 1.37 + 3.1) + n - 1.0) / 255.0;
  }
  gl_FragColor = vec4(col, alpha);
}
`;

// low: nur Vignette/Blitz/Speedlines als überblendete Schicht (Farben bereits sRGB)
const OVERLAY = `
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uP;        // Vignette, Speed
uniform vec3 uVigColor;
uniform vec4 uFlash;
varying vec2 vUv;
${COMMON}
void main() {
  vec2 p = vUv - 0.5;
  vec2 pa = vec2(p.x * uRes.x / uRes.y, p.y);
  float r = length(pa);
  float v = smoothstep(0.3, 1.0, r * 1.05);
  vec4 o = vec4(uVigColor, clamp(v * v * uP.x * 1.6, 0.0, 1.0));
  if (uP.y > 0.001) {
    float ang = atan(pa.y, pa.x) * 25.0;
    float h = hash12(vec2(floor(ang), floor(uTime * 16.0)));
    float th = 1.0 - 0.32 * uP.y;
    float on = clamp((h - th) / max(1.0 - th, 1e-3), 0.0, 1.0) * (1.0 - smoothstep(0.08, 0.4, abs(fract(ang) - 0.5) * 2.0 * (0.6 + r)));
    float la = on * smoothstep(0.35, 0.95, r) * uP.y * 0.7;
    o = vec4(mix(o.rgb * o.a, vec3(1.0), la) / max(o.a + la * (1.0 - o.a), 1e-4), o.a + la * (1.0 - o.a));
  }
  float fa = uFlash.a;
  float a = fa + o.a * (1.0 - fa);
  vec3 c = (uFlash.rgb * fa + o.rgb * o.a * (1.0 - fa)) / max(a, 1e-4);
  gl_FragColor = vec4(c, a);
}
`;

const srgb = Color.linearToSrgb;

export class Post {
  constructor(core) {
    this.core = core;
    this.tri = new Geometry().setAttribute('position', new Float32Array([-1, -1, 3, -1, -1, 3]), 2);
    this.chains = new Map();
    this._v4 = [0, 0, 0, 0];
  }
  prog(name, src, defs = '') {
    const ldr = this.core.hdr ? '' : '#define LDR\n';
    return this.core.getProgram('post|' + name + '|' + ldr + defs, () => ({ vs: PRELUDE + VS, fs: '#define DD_OUT 0\n' + ldr + defs + PRELUDE + src }));
  }
  _quad(p) {
    const core = this.core;
    core.bindGeometry(this.tri, p, null);
    core.gl.drawArrays(core.gl.TRIANGLES, 0, 3);
  }
  _set(p, name, v) { const r = p.uniforms.get(name); if (r) this.core.setUniform(r, v); }
  _target(rt) {
    const g = this.core.setupRT(rt);
    this.core.bindFramebuffer(g.fb);
    this.core.viewport(0, 0, rt.width, rt.height);
    return g;
  }
  _chain(w, h, levels) {
    const lc = this._lastChain;
    if (lc && lc.w === w && lc.h === h && lc.levels === levels) return lc.c;
    const key = w + 'x' + h + 'x' + levels;
    let c = this.chains.get(key);
    if (c) { this._lastChain = { w, h, levels, c }; return c; }
    if (this.chains.size > 3) { for (const old of this.chains.values()) for (const rt of [...old.down, ...old.up]) this.core.deleteRT(rt); this.chains.clear(); this._lastChain = null; }
    c = { down: [], up: [] };
    let cw = Math.max(1, Math.round(w / 2)), ch = Math.max(1, Math.round(h / 2));
    for (let i = 0; i < levels; i++) {
      c.down.push(new RenderTarget(cw, ch, { float: true, depth: false }));
      if (i < levels - 1) c.up.push(new RenderTarget(cw, ch, { float: true, depth: false }));
      cw = Math.max(1, cw >> 1); ch = Math.max(1, ch >> 1);
      if (cw < 4 || ch < 4) break;
    }
    this.chains.set(key, c);
    this._lastChain = { w, h, levels, c };
    return c;
  }
  // Bloom aus der Szenentextur; liefert die Ergebnis-Textur (Texture) und die Normierung
  bloom(sceneTex, w, h, post, q) {
    const core = this.core;
    core.setBlend(0); core.setDepth(false, false); core.setCull(0); core.setPolygonOffset(false); core.setColorMask(true);
    const c = this._chain(w, h, q.bloomLevels);
    const L = c.down.length;
    // Hell-Pass + erste Verkleinerung
    let p = this.prog('pre', PREFILTER);
    core.useProgram(p);
    this._target(c.down[0]);
    this._set(p, 'tSrc', sceneTex);
    this._set(p, 'uTexel', this._v2(1 / w, 1 / h));
    this._set(p, 'uThresh', this._v4set(post.bloomThreshold, Math.max(0.05, post.bloomThreshold * 0.5), 64, 0));
    this._quad(p);
    p = this.prog('down', DOWN);
    core.useProgram(p);
    for (let i = 1; i < L; i++) {
      const src = c.down[i - 1];
      this._target(c.down[i]);
      this._set(p, 'tSrc', src.texture);
      this._set(p, 'uTexel', this._v2(1 / src.width, 1 / src.height));
      this._quad(p);
    }
    p = this.prog(q.tent9 ? 'up9' : 'up4', UP, q.tent9 ? '#define TENT9\n' : '');
    core.useProgram(p);
    const r = Math.max(0, Math.min(1.5, post.bloomRadius));
    for (let i = L - 2; i >= 0; i--) {
      const low = i === L - 2 ? c.down[L - 1] : c.up[i + 1];
      this._target(c.up[i]);
      this._set(p, 'tLow', low.texture);
      this._set(p, 'tCur', c.down[i].texture);
      this._set(p, 'uTexel', this._v2(1 / low.width, 1 / low.height));
      this._set(p, 'uRadius', r);
      this._quad(p);
    }
    let norm = 0; for (let i = 0; i < L; i++) norm += Math.pow(r, i);
    return { tex: L > 1 ? c.up[0].texture : c.down[0].texture, norm: norm || 1 };
  }
  composite(sceneTex, bloom, post, fb, w, h, time, alphaFromScene) {
    const core = this.core;
    core.setBlend(0); core.setDepth(false, false); core.setCull(0); core.setPolygonOffset(false); core.setColorMask(true);
    core.bindFramebuffer(fb);
    core.viewport(0, 0, w, h);
    const p = this.prog('comp', COMPOSITE);
    core.useProgram(p);
    this._set(p, 'tScene', sceneTex);
    this._set(p, 'tBloom', bloom ? bloom.tex : null);
    this._set(p, 'uRes', this._v2(w, h));
    this._set(p, 'uTime', time % 1000);
    this._set(p, 'uP1', this._v4set(post.exposure, bloom ? post.bloomStrength / bloom.norm : 0, post.saturation, post.contrast));
    this._set(p, 'uP2', this._v4set(post.vignette, Math.max(0, Math.min(1, post.speed)), post.aberration, post.grain));
    this._set(p, 'uTint', post.tint);
    const vc = post.vignetteColor, fc = post.flashColor;
    this._set(p, 'uVigColor', this._v3(srgb(vc.r), srgb(vc.g), srgb(vc.b)));
    this._set(p, 'uFlash', this._v4set(srgb(fc.r), srgb(fc.g), srgb(fc.b), Math.max(0, Math.min(1, post.flashAlpha))));
    this._set(p, 'uMode', this._v3(bloom ? 1 : 0, alphaFromScene ? 1 : 0, alphaFromScene === 2 ? 1 : 0));
    this._quad(p);
  }
  // nur für den Direkt-Pfad (low): Vignette/Blitz/Speedlines überblenden
  overlay(post, w, h, time) {
    const core = this.core;
    if (post.vignette <= 0.001 && post.flashAlpha <= 0.001 && post.speed <= 0.001) return;
    core.setBlend(1); core.setDepth(false, false); core.setCull(0); core.setPolygonOffset(false); core.setColorMask(true);
    const p = this.prog('overlay', OVERLAY);
    core.useProgram(p);
    const vc = post.vignetteColor, fc = post.flashColor;
    this._set(p, 'uRes', this._v2(w, h));
    this._set(p, 'uTime', time % 1000);
    this._set(p, 'uP', this._v2(post.vignette, Math.max(0, Math.min(1, post.speed))));
    this._set(p, 'uVigColor', this._v3(srgb(vc.r), srgb(vc.g), srgb(vc.b)));
    this._set(p, 'uFlash', this._v4set(srgb(fc.r), srgb(fc.g), srgb(fc.b), Math.max(0, Math.min(1, post.flashAlpha))));
    this._quad(p);
  }
  _v2(x, y) { const v = this.__v2 || (this.__v2 = [0, 0]); v[0] = x; v[1] = y; return v; }
  _v3(x, y, z) { const v = this.__v3 || (this.__v3 = [0, 0, 0]); v[0] = x; v[1] = y; v[2] = z; return v; }
  _v4set(x, y, z, w) { const v = this._v4; v[0] = x; v[1] = y; v[2] = z; v[3] = w; return v; }
  dispose() {
    for (const c of this.chains.values()) for (const rt of [...c.down, ...c.up]) this.core.deleteRT(rt);
    this.chains.clear();
  }
}
