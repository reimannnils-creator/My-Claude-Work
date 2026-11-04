// Gemeinsame GLSL-Bausteine für die Kugel (Rauschen, Voronoi, SDFs, Hilfsfunktionen).
// Alle Funktionen tragen das Präfix "dd" bzw. "sd", um Kollisionen mit three.js-Chunks zu vermeiden.
import * as THREE from 'three';

/** '#rrggbb' (sRGB) -> GLSL vec3 im linearen Farbraum (für Shader-Konstanten). */
export function lin(hex, mul = 1) {
  const c = new THREE.Color(hex); // three wandelt sRGB-Hex in den linearen Arbeitsfarbraum
  const f = (v) => (v * mul).toFixed(4);
  return `vec3(${f(c.r)}, ${f(c.g)}, ${f(c.b)})`;
}

export const GLSL_HASH = /* glsl */ `
vec3 ddHash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
float ddHash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float ddHash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 ddRot2(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
vec3 ddRotX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
vec3 ddRotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
vec3 ddRotZ(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z); }
float ddSat(float x) { return clamp(x, 0.0, 1.0); }
// weiche Linie: 1 auf der Linie (|d| < w), AA-Breite aa
float ddLine(float d, float w, float aa) { return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }
vec3 ddHue(float h) { return clamp(abs(fract(h + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
`;

// 3D-Simplex-Rauschen (nach Ashima Arts / Stefan Gustavson, MIT) – Werte ca. [-1, 1]
export const GLSL_NOISE = /* glsl */ `
vec3 dd_mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 dd_mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 dd_permute(vec4 x) { return dd_mod289(((x * 34.0) + 1.0) * x); }
vec4 dd_tis(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float ddNoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = dd_mod289(i);
  vec4 p = dd_permute(dd_permute(dd_permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = dd_tis(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
float ddFbm(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * ddNoise(p); p = p * 2.03 + vec3(1.7, 9.2, 4.1); a *= 0.5; }
  return s;
}
float ddFbm3(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 3; i++) { s += a * ddNoise(p); p = p * 2.07 + vec3(5.3, 1.3, 7.7); a *= 0.5; }
  return s;
}
`;

// Voronoi (3D) mit echter Randdistanz (nach Inigo Quilez). Rückgabe: x = Randabstand, y = F1, z = Zellen-Hash
export const GLSL_VORONOI = /* glsl */ `
vec3 ddVoronoi(vec3 x, float jitter, out vec3 cellPos) {
  vec3 p = floor(x);
  vec3 f = fract(x);
  vec3 mb = vec3(0.0); vec3 mr = vec3(0.0);
  float md = 8.0;
  for (int k = -1; k <= 1; k++)
  for (int j = -1; j <= 1; j++)
  for (int i = -1; i <= 1; i++) {
    vec3 b = vec3(float(i), float(j), float(k));
    vec3 r = b + 0.5 + jitter * (ddHash33(p + b) - 0.5) - f;
    float d = dot(r, r);
    if (d < md) { md = d; mr = r; mb = b; }
  }
  float bd = 8.0;
  for (int k = -1; k <= 1; k++)
  for (int j = -1; j <= 1; j++)
  for (int i = -1; i <= 1; i++) {
    vec3 b = mb + vec3(float(i), float(j), float(k));
    vec3 r = b + 0.5 + jitter * (ddHash33(p + b) - 0.5) - f;
    vec3 dv = r - mr;
    float l2 = dot(dv, dv);
    if (l2 > 1e-5) bd = min(bd, dot(0.5 * (mr + r), dv * inversesqrt(l2)));
  }
  cellPos = p + mb + 0.5 + jitter * (ddHash33(p + mb) - 0.5);
  return vec3(bd, sqrt(md), ddHash13(p + mb));
}
// schnelles F1/F2 ohne Randdistanz: x = F1, y = F2, z = Hash der nächsten Zelle
vec3 ddCells(vec3 x, float jitter) {
  vec3 p = floor(x);
  vec3 f = fract(x);
  float f1 = 8.0, f2 = 8.0, id = 0.0;
  for (int k = -1; k <= 1; k++)
  for (int j = -1; j <= 1; j++)
  for (int i = -1; i <= 1; i++) {
    vec3 b = vec3(float(i), float(j), float(k));
    vec3 r = b + 0.5 + jitter * (ddHash33(p + b) - 0.5) - f;
    float d = dot(r, r);
    if (d < f1) { f2 = f1; f1 = d; id = ddHash13(p + b); }
    else if (d < f2) { f2 = d; }
  }
  return vec3(sqrt(f1), sqrt(f2), id);
}
`;

export const GLSL_SDF = /* glsl */ `
float sdRoundBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
float sdArc(vec2 p, vec2 sc, float ra, float rb) {
  p.x = abs(p.x);
  return ((sc.y * p.x > sc.x * p.y) ? length(p - sc * ra) : abs(length(p) - ra)) - rb;
}
float sdStar4(vec2 p, float r, float inner) {
  // 4-zackiger Stern (Funkel-Form)
  p = abs(p);
  if (p.y > p.x) p = p.yx;
  vec2 a = vec2(r, 0.0), b = vec2(inner, inner);
  vec2 e = b - a; vec2 w = p - a;
  float h = clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
  float d = length(w - e * h);
  float s = sign(e.x * w.y - e.y * w.x);
  return d * -s;
}
// Hexagon-Gitter: xy = lokale Koordinate in der Zelle, zw = Zellen-Id
vec4 ddHexGrid(vec2 p) {
  const vec2 s = vec2(1.0, 1.7320508);
  vec4 hC = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
  vec4 h = vec4(p - hC.xy * s, p - (hC.zw + 0.5) * s);
  return dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, hC.xy) : vec4(h.zw, hC.zw + 0.5);
}
float ddHexEdge(vec2 h) { h = abs(h); return 0.5 - max(dot(h, vec2(0.5, 0.8660254)), h.x); }
// Würfel-Kugel-Koordinaten mit gleichmäßigen Winkeln: xy in [-1,1], z = Fläche 0..5
vec3 ddCubeUV(vec3 p) {
  vec3 a = abs(p);
  vec2 uv; float face;
  if (a.x >= a.y && a.x >= a.z) { uv = vec2(p.z * sign(p.x), p.y) / a.x; face = p.x > 0.0 ? 0.0 : 1.0; }
  else if (a.y >= a.z) { uv = vec2(p.x * sign(p.y), p.z) / a.y; face = p.y > 0.0 ? 2.0 : 3.0; }
  else { uv = vec2(-p.x * sign(p.z), p.y) / a.z; face = p.z > 0.0 ? 4.0 : 5.0; }
  uv = atan(uv) * 1.2732395; // 4/pi: gleichwinklig
  return vec3(uv, face);
}
`;

export const GLSL_LIB = GLSL_HASH + GLSL_NOISE + GLSL_VORONOI + GLSL_SDF;

// ACES (wie three.js) + sRGB für eigene Composite-Pässe
export const GLSL_TONEMAP = /* glsl */ `
vec3 ddRRT(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 ddACES(vec3 color, float exposure) {
  const mat3 IN = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 OUT = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  color *= exposure / 0.6;
  color = IN * color;
  color = ddRRT(color);
  color = OUT * color;
  return clamp(color, 0.0, 1.0);
}
vec3 ddToSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
`;
