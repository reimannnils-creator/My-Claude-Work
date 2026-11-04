// DashGL – GLSL-ES-1.00-Bausteine (alle selbst geschrieben).

// Gleiche Standard-Genauigkeit in Vertex- und Fragment-Shader (sonst Link-Fehler bei geteilten Uniforms)
export const PRELUDE = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

export const COMMON = `
#ifndef DD_COMMON
#define DD_COMMON
#define DD_PI 3.14159265
// Pseudo-Zufall 0..1 (eigene Konstruktion: zwei Faltungsrunden)
float hash12(vec2 p) {
  vec2 q = fract(p * vec2(0.1180340, 0.1414214) + vec2(0.2, 0.6));
  float s = q.x * 47.3 + q.y * 31.7;
  float t = q.x * q.y * 113.9;
  return fract(s * fract(t + s * 0.37) + t);
}
float hash13(vec3 p) { return hash12(vec2(hash12(p.xy) * 61.3 + p.z * 1.37, p.z + p.x * 0.21)); }
// Wertrauschen 0..1
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 w = f * f * (3.0 - 2.0 * f);
  float a = hash12(i), b = hash12(i + vec2(1.0, 0.0)), c = hash12(i + vec2(0.0, 1.0)), d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, w.x), mix(c, d, w.x), w.y);
}
// 3D: zwei versetzte 2D-Schichten entlang z überblendet
float noise3(vec3 p) {
  float k = floor(p.z), f = fract(p.z);
  f = f * f * (3.0 - 2.0 * f);
  float a = noise2(p.xy + vec2(k * 17.13, k * 31.71));
  float b = noise2(p.xy + vec2((k + 1.0) * 17.13, (k + 1.0) * 31.71));
  return mix(a, b, f);
}
float fbm3(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * noise3(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; }
  return s / 0.96875;
}
vec3 dd_toLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
#endif
`;

export const BEND = `
#ifndef DD_BEND
#define DD_BEND
uniform vec4 uBend;
vec4 dd_bend(vec4 wp) {
  float d = max(0.0, (uBend.z - wp.z) - uBend.w);
  wp.x += uBend.x * d * d;
  wp.y += uBend.y * d * d;
  return wp;
}
#endif
`;

// Nebel: uFogParams = (near, far, Dichte, Modus 0 aus / 1 linear / 2 exp2)
export const FOG = `
#ifndef DD_FOG
#define DD_FOG
uniform vec3 uFogColor;
uniform vec4 uFogParams;
float fogAmount(float depth) {
  if (uFogParams.w < 0.5) return 0.0;
  if (uFogParams.w < 1.5) return clamp((depth - uFogParams.x) / max(uFogParams.y - uFogParams.x, 1e-3), 0.0, 1.0);
  float k = uFogParams.z * depth;
  return 1.0 - exp(-k * k);
}
vec3 applyFog(vec3 col, float depth) { return mix(col, uFogColor, fogAmount(depth)); }
#endif
`;

// Ausgabe je nach Pfad: 0 = lineares HDR, 1 = kodiert in RGBA8, 2 = direkt (Tonemapping + sRGB)
export const OUTPUT = `
#ifndef DD_OUTPUT_INC
#define DD_OUTPUT_INC
uniform float uExposure;
vec3 dd_tonemap(vec3 x) {
  // eigene Filmkurve: (x² + 0.1x) / (x² + 0.1733x + 0.2017) – Fußbereich, weiche Schulter, Grenzwert 1
  return (x * (x + 0.1)) / (x * (x + 0.1733) + 0.2017);
}
vec3 dd_toSRGB(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(0.41666)) - 0.055, step(0.0031308, c));
}
vec3 dd_encode(vec3 c) { c = max(c, 0.0); return sqrt(c / (1.0 + c)); }
vec3 dd_decode(vec3 e) { e = min(e * e, 0.985); return e / (1.0 - e); }
vec4 dd_output(vec4 c) {
#if DD_OUT == 1
#ifdef ADDITIVE
  // Additiv im kodierten Raum: Zuwachs näherungsweise linear (Steigung der Kodierung bei mittlerer Helligkeit)
  c.rgb = max(c.rgb, 0.0) * 0.4;
#else
  c.rgb = dd_encode(c.rgb);
#endif
#elif DD_OUT == 2
  c.rgb = dd_toSRGB(dd_tonemap(max(c.rgb, 0.0) * uExposure));
  c.rgb += (hash12(gl_FragCoord.xy) - 0.5) / 255.0;
#endif
  return c;
}
#endif
`;

// ---------------------------------------------------------------- Oberflächen (Lit/Unlit)
export const SURFACE_VS = `
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
attribute vec3 color;
#ifdef INSTANCED
attribute mat4 instanceMatrix;
attribute vec3 instanceColor;
#endif
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform mat4 normalMatrix;
uniform vec3 cameraPosition;
uniform float uTime;
uniform vec4 uMapXform;
uniform vec3 uSunDir;
#ifdef USE_SHADOW
uniform mat4 uShadowMatrix;
uniform float uShadowNormal;
varying vec3 vShadow;
#endif
varying vec3 vNormal;
varying vec3 vViewDir;
varying vec2 vUv;
varying vec3 vColor;
varying float vFogDepth;
#ifdef NEED_WORLDPOS
varying vec3 vWorldPos;
#endif
#ifdef NEED_OBJ
varying vec3 vObjPos;
varying vec3 vObjNormal;
#endif
${BEND}
/*HOOK_VERTEX_HEAD*/
void main() {
  vec3 pos = position;
  vec3 nrm = normal;
  vUv = uv * uMapXform.xy + uMapXform.zw;
  vColor = vec3(1.0);
#ifdef USE_VCOLOR
  vColor = color;
#endif
  /*HOOK_VERTEX*/
#ifdef NEED_OBJ
  vObjPos = pos;
  vObjNormal = nrm;
#endif
#ifdef INSTANCED
  vColor *= instanceColor;
  vec4 wp = modelMatrix * (instanceMatrix * vec4(pos, 1.0));
  // exakt für Drehung·Skalierung: M·(n / s²)
  vec3 c0 = instanceMatrix[0].xyz, c1 = instanceMatrix[1].xyz, c2 = instanceMatrix[2].xyz;
  vec3 inrm = mat3(c0, c1, c2) * (nrm / vec3(dot(c0, c0), dot(c1, c1), dot(c2, c2)));
  vec3 wn = normalize((normalMatrix * vec4(inrm, 0.0)).xyz);
#else
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vec3 wn = normalize((normalMatrix * vec4(nrm, 0.0)).xyz);
#endif
#ifdef NEED_WORLDPOS
  vWorldPos = wp.xyz;
#endif
#ifdef USE_SHADOW
  float nl = clamp(dot(wn, uSunDir), 0.0, 1.0);
  vShadow = (uShadowMatrix * vec4(wp.xyz + wn * (uShadowNormal * (1.25 - nl)), 1.0)).xyz;
#endif
#ifndef NO_BEND
  float bd = max(0.0, (uBend.z - wp.z) - uBend.w);
  wp.x += uBend.x * bd * bd;
  wp.y += uBend.y * bd * bd;
  // Normale der gebogenen Fläche (inverse Transponierte der Biege-Ableitung)
  wn = normalize(vec3(wn.x, wn.y, wn.z + 2.0 * bd * (uBend.x * wn.x + uBend.y * wn.y)));
#endif
  vNormal = wn;
  vViewDir = cameraPosition - wp.xyz;
  vec4 mv = viewMatrix * wp;
  vFogDepth = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

export const SURFACE_FS = `
uniform vec3 cameraPosition;
uniform float uTime;
uniform vec3 uColor;
uniform float uOpacity;
uniform vec3 uEmissive;
uniform float uAlphaTest;
#ifdef USE_MAP
uniform sampler2D map;
#endif
#ifdef USE_EMISSIVEMAP
uniform sampler2D emissiveMap;
#endif
#ifdef LIT
uniform float uRough;
uniform float uMetal;
uniform float uEnvInt;
uniform vec4 uRim;
uniform vec2 uCoat;
uniform vec2 uNormalScale;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uHemiSky;
uniform vec3 uHemiGround;
uniform vec3 uEnvTop;
uniform vec3 uEnvHor;
uniform vec3 uEnvBot;
uniform vec3 uEnvSun;
uniform vec4 uEnvP;
uniform float uRecvShadow;
#ifdef USE_NORMALMAP
uniform sampler2D normalMap;
#endif
#ifdef USE_ROUGHMAP
uniform sampler2D roughnessMap;
#endif
#ifdef USE_POINTLIGHTS
uniform vec4 uPLPos[4];
uniform vec4 uPLCol[4];
#endif
#ifdef USE_SHADOW
uniform sampler2D uShadowMap;
uniform vec4 uShadowP;
varying vec3 vShadow;
#endif
#endif
varying vec3 vNormal;
varying vec3 vViewDir;
varying vec2 vUv;
varying vec3 vColor;
varying float vFogDepth;
#ifdef NEED_WORLDPOS
varying vec3 vWorldPos;
#endif
#ifdef NEED_OBJ
varying vec3 vObjPos;
varying vec3 vObjNormal;
#endif
${COMMON}
${FOG}
${OUTPUT}

#ifdef LIT
// Analytische Umgebung: Himmelsverlauf + Horizont + Sonnenhof; Rauheit verwischt Richtung Mittelwert
vec3 dd_env(vec3 R, float rough) {
  float y = R.y;
  float w = 0.03 + rough * 0.7;
  vec3 sky = mix(uEnvHor, uEnvTop, smoothstep(0.0, 0.45 + w, y));
  vec3 gnd = mix(uEnvHor, uEnvBot, smoothstep(0.0, 0.18 + w, -y));
  vec3 c = mix(gnd, sky, smoothstep(-w * 0.3, w * 0.3, y));
  vec3 avg = (uEnvTop + uEnvHor * 2.0 + uEnvBot) * 0.25;
  c = mix(c, avg, rough * rough * 0.8);
  float s = max(dot(R, uSunDir), 0.0);
  c += uEnvSun * (pow(s, mix(64.0, 3.0, rough)) * mix(0.6, 0.1, rough));
  return c * uEnvP.y;
}
// GGX-Verteilung, Schlick-Smith-Sichtbarkeit, Schlick-Fresnel
float dd_D(float NoH, float a) { float a2 = a * a; float d = NoH * NoH * (a2 - 1.0) + 1.0; return a2 / (DD_PI * d * d + 1e-7); }
float dd_V(float NoV, float NoL, float a) { float k = a * 0.5 + 0.0001; return 0.25 / ((NoV * (1.0 - k) + k) * (NoL * (1.0 - k) + k)); }
vec3 dd_F(vec3 F0, float x) { float f = 1.0 - x; float f2 = f * f; return F0 + (1.0 - F0) * (f2 * f2 * f); }
// Beitrag einer Lichtquelle (radiance = Farbe · Intensität · Schatten)
vec3 dd_light(vec3 N, vec3 V, vec3 L, vec3 radiance, vec3 diffCol, vec3 F0, float a, float NoV) {
  float NoL = dot(N, L);
  if (NoL <= 0.0) return vec3(0.0);
  vec3 H = normalize(L + V);
  float NoH = max(dot(N, H), 0.0), VoH = max(dot(V, H), 0.0);
  vec3 F = dd_F(F0, VoH);
  vec3 spec = min(F * (dd_D(NoH, a) * dd_V(NoV, NoL, a) * DD_PI), vec3(80.0));
  return (diffCol * (1.0 - F) + spec) * radiance * NoL;
}
#ifdef USE_SHADOW
float dd_shDepth(vec2 uv) {
#ifdef SHADOW_PACKED
  return dot(texture2D(uShadowMap, uv), vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0));
#else
  return texture2D(uShadowMap, uv).r;
#endif
}
// Vergleich mit bilinearer Gewichtung der 4 Nachbar-Texel -> glatte Kanten
float dd_shTap(vec2 uv, float z) {
  vec2 st = uv * uShadowP.w - 0.5;
  vec2 f = fract(st);
  vec2 b = (floor(st) + 0.5) * uShadowP.x;
  float t = uShadowP.x;
  float a0 = step(z, dd_shDepth(b));
  float a1 = step(z, dd_shDepth(b + vec2(t, 0.0)));
  float a2 = step(z, dd_shDepth(b + vec2(0.0, t)));
  float a3 = step(z, dd_shDepth(b + vec2(t, t)));
  return mix(mix(a0, a1, f.x), mix(a2, a3, f.x), f.y);
}
float dd_shadow(vec3 sc, float NoL) {
  vec2 e = min(sc.xy, 1.0 - sc.xy);
  float edge = min(e.x, e.y);
  if (edge <= 0.0 || sc.z >= 1.0) return 1.0;
  float z = sc.z - uShadowP.y * (1.0 + 2.0 * (1.0 - clamp(NoL, 0.0, 1.0)));
  // Spiral-Muster (goldener Winkel), pro Pixel gedreht
  float ang = hash12(gl_FragCoord.xy) * 6.2831853;
  vec2 dir = vec2(cos(ang), sin(ang));
  float r = uShadowP.z * uShadowP.x;
  float sum = 0.0;
  // erst 4 äußere Abfragen: sind sie sich einig (voll Licht / voll Schatten), ist der Rest unnötig
  vec2 d4 = dir;
  for (int i = 0; i < 4; i++) {
    sum += dd_shTap(sc.xy + d4 * r, z);
    d4 = vec2(-d4.y, d4.x);
  }
  float fade = smoothstep(0.0, 0.06, edge);
  if (sum < 0.001 || sum > 3.999) return mix(1.0, sum * 0.25, fade);
  for (int i = 0; i < SHADOW_TAPS; i++) {
    float rr = sqrt((float(i) + 0.5) / float(SHADOW_TAPS)) * r;
    sum += dd_shTap(sc.xy + dir * rr, z);
    dir = vec2(dir.x * -0.7373688 - dir.y * 0.6754903, dir.x * 0.6754903 + dir.y * -0.7373688);
  }
  return mix(1.0, sum / float(SHADOW_TAPS + 4), fade);
}
#endif
#if defined(USE_NORMALMAP) || defined(USE_FLAT)
// Tangentenraum aus Bildschirm-Ableitungen (2×2-System gelöst, dann orthogonalisiert)
vec3 dd_perturb(vec3 N, vec3 p, vec2 uv, vec3 tn) {
  vec3 q1 = dFdx(p), q2 = dFdy(p);
  vec2 s1 = dFdx(uv), s2 = dFdy(uv);
  float det = s1.x * s2.y - s1.y * s2.x;
  if (abs(det) < 1e-14) return N;
  float sg = det < 0.0 ? -1.0 : 1.0;
  vec3 T = q1 * s2.y - q2 * s1.y;
  vec3 B = q2 * s1.x - q1 * s2.x;
  T = T - N * dot(N, T); B = B - N * dot(N, B);
  T *= sg * inversesqrt(max(dot(T, T), 1e-20));
  B *= sg * inversesqrt(max(dot(B, B), 1e-20));
  return normalize(T * tn.x + B * tn.y + N * tn.z);
}
#endif
#endif
/*HOOK_FRAGMENT_HEAD*/
void main() {
  vec3 albedo = uColor * vColor;
  float alpha = uOpacity;
  vec3 emissive = uEmissive;
#ifdef USE_MAP
  vec4 tx = texture2D(map, vUv);
#ifdef MAP_SRGB
  tx.rgb = dd_toLinear(tx.rgb);
#endif
  albedo *= tx.rgb;
  alpha *= tx.a;
#endif
#ifdef USE_EMISSIVEMAP
  vec3 ex = texture2D(emissiveMap, vUv).rgb;
#ifdef EMAP_SRGB
  ex = dd_toLinear(ex);
#endif
  emissive *= ex;
#endif
  vec3 N = normalize(vNormal);
#ifdef DOUBLE_SIDED
  N = gl_FrontFacing ? N : -N;
#endif
  vec3 V = normalize(vViewDir);
#ifdef LIT
  float rough = uRough;
  float metal = uMetal;
#ifdef USE_ROUGHMAP
  rough *= texture2D(roughnessMap, vUv).g;
#endif
#ifdef USE_FLAT
  N = normalize(cross(dFdx(vViewDir), dFdy(vViewDir)));
#endif
  vec3 Ng = N;
#ifdef USE_NORMALMAP
  vec3 tn = texture2D(normalMap, vUv).xyz * 2.0 - 1.0;
  tn.xy *= uNormalScale;
  N = dd_perturb(N, cameraPosition - vViewDir, vUv, normalize(tn));
#endif
#else
  float rough = 1.0;
  float metal = 0.0;
#endif
  /*HOOK_FRAGMENT*/
#ifdef USE_ALPHATEST
  if (alpha < uAlphaTest) discard;
#endif
#ifdef LIT
  rough = clamp(rough, 0.035, 1.0);
  metal = clamp(metal, 0.0, 1.0);
  float NoV = max(dot(N, V), 1e-4);
  float a = rough * rough;
  vec3 F0 = mix(vec3(0.04), albedo, metal);
  vec3 diffCol = albedo * (1.0 - metal);
  vec3 col = vec3(0.0);
  // Sonne (+ weicher Schatten); Sonnengröße verbreitert den Glanzpunkt
  float sh = 1.0;
  float NoLs = dot(Ng, uSunDir);
#ifdef USE_SHADOW
  if (uRecvShadow > 0.5) sh = dd_shadow(vShadow, NoLs);
#endif
  col += dd_light(N, V, uSunDir, uSunColor * sh, diffCol, F0, max(a, uEnvP.x), NoV);
#ifdef USE_POINTLIGHTS
  vec3 P = cameraPosition - vViewDir;
  for (int i = 0; i < 4; i++) {
    if (uPLCol[i].w < 0.5) continue;
    vec3 Lv = uPLPos[i].xyz - P;
    float d2 = dot(Lv, Lv);
    float x = d2 * uPLPos[i].w * uPLPos[i].w;
    float win = clamp(1.0 - x * x, 0.0, 1.0);
    col += dd_light(N, V, Lv * inversesqrt(d2), uPLCol[i].rgb * (win * win / (1.0 + d2)), diffCol, F0, a, NoV);
  }
#endif
  // Hemisphären-Umgebungslicht (diffus)
  vec3 hemi = mix(uHemiGround, uHemiSky, N.y * 0.5 + 0.5);
  col += diffCol * hemi;
  // Spiegelung der analytischen Umgebung; Horizont-Abschattung gegen Lecks unter die Fläche
  vec3 R = reflect(-V, N);
  float hz = clamp(1.0 + 1.3 * dot(R, Ng), 0.0, 1.0);
  vec3 Fr = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - NoV, 5.0);
  col += dd_env(R, rough) * Fr * (uEnvInt * hz * hz) * mix(1.0, 0.6 + 0.4 * sh, 0.5 * (1.0 - rough));
#ifdef USE_CLEARCOAT
  float Fc = 0.04 + 0.96 * pow(1.0 - dot(Ng, V) * 0.999, 5.0);
  col *= 1.0 - uCoat.x * Fc;
  col += uCoat.x * dd_light(Ng, V, uSunDir, uSunColor * sh, vec3(0.0), vec3(0.04), 0.0025, max(dot(Ng, V), 1e-4));
  col += uCoat.x * Fc * dd_env(reflect(-V, Ng), 0.05) * uEnvInt;
#endif
#ifdef USE_SHEEN
  float sr = pow(1.0 - NoV, 3.0);
  col += uCoat.y * sr * mix(albedo, vec3(1.0), 0.35) * (hemi + uSunColor * sh * clamp(NoLs * 0.5 + 0.5, 0.0, 1.0) * 0.6);
#endif
#ifdef USE_RIM
  col += uRim.rgb * pow(1.0 - NoV, uRim.w);
#endif
  col += emissive;
#else
  vec3 col = albedo + emissive;
#endif
  /*HOOK_FRAGMENT_END*/
#ifdef USE_FOG
#ifdef ADDITIVE
  alpha *= 1.0 - fogAmount(vFogDepth);
#else
  col = applyFog(col, vFogDepth);
#endif
#endif
#ifndef TRANSPARENT
  alpha = 1.0;
#endif
  gl_FragColor = dd_output(vec4(col, alpha));
}
`;

// ---------------------------------------------------------------- Partikel
export const POINTS_VS = `
attribute vec3 position;
attribute vec3 color;
attribute float size;
attribute float alpha;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform float uPointScale;
uniform float uSize;
uniform float uMaxPoint;
uniform float uTime;
varying vec3 vColor;
varying float vAlpha;
varying float vFogDepth;
${BEND}
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
#ifndef NO_BEND
  wp = dd_bend(wp);
#endif
  vec4 mv = viewMatrix * wp;
  gl_Position = projectionMatrix * mv;
  float s = uSize * size;
#ifdef ATTEN
  s *= uPointScale / max(-mv.z, 0.05);
#endif
  float a = alpha * smoothstep(0.15, 0.9, -mv.z);
  if (s < 1.5) { a *= s / 1.5; s = 1.5; }
  gl_PointSize = min(s, uMaxPoint);
  vColor = color;
  vAlpha = a;
  vFogDepth = length(mv.xyz);
}
`;
export const POINTS_FS = `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uSoft;
#ifdef USE_MAP
uniform sampler2D map;
#endif
varying vec3 vColor;
varying float vAlpha;
varying float vFogDepth;
${COMMON}
${FOG}
${OUTPUT}
void main() {
  vec3 col = uColor * vColor;
  float a = uOpacity * vAlpha;
#ifdef USE_MAP
  vec4 t = texture2D(map, vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y));
#ifdef MAP_SRGB
  t.rgb = dd_toLinear(t.rgb);
#endif
  col *= t.rgb; a *= t.a;
#else
  float r = length(gl_PointCoord * 2.0 - 1.0);
  float m = 1.0 - smoothstep(1.0 - uSoft, 1.0, r);
  float core = 1.0 - smoothstep(0.0, 0.45, r);
  a *= m * m;
  col *= 1.0 + core * 0.6;
#endif
  if (a < 0.002) discard;
#ifdef USE_FOG
#ifdef ADDITIVE
  a *= 1.0 - fogAmount(vFogDepth);
#else
  col = applyFog(col, vFogDepth);
#endif
#endif
  gl_FragColor = dd_output(vec4(col, a));
}
`;

// ---------------------------------------------------------------- Schatten-Tiefe (ungebogen)
export const DEPTH_VS = `
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
attribute vec3 color;
#ifdef INSTANCED
attribute mat4 instanceMatrix;
attribute vec3 instanceColor;
#endif
uniform mat4 modelMatrix;
uniform mat4 uLightVP;
uniform float uTime;
uniform vec4 uMapXform;
uniform vec3 cameraPosition;
/*DEPTH_STD*/
varying vec2 vUv;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vViewDir;
varying float vFogDepth;
varying vec3 vWorldPos;
varying vec3 vObjPos;
varying vec3 vObjNormal;
/*HOOK_VERTEX_HEAD*/
void main() {
  vec3 pos = position;
  vec3 nrm = normal;
  vUv = uv * uMapXform.xy + uMapXform.zw;
  vColor = color;
  /*HOOK_VERTEX*/
#ifdef INSTANCED
  vec4 wp = modelMatrix * (instanceMatrix * vec4(pos, 1.0));
#else
  vec4 wp = modelMatrix * vec4(pos, 1.0);
#endif
  gl_Position = uLightVP * wp;
}
`;
export const DEPTH_FS = `
#ifdef USE_ALPHAMAP
uniform sampler2D map;
uniform float uAlphaTest;
uniform float uOpacity;
#endif
varying vec2 vUv;
vec4 dd_pack(float v) {
  v = clamp(v, 0.0, 0.99999);
  float x = v * 255.0; float d0 = floor(x);
  x = (x - d0) * 255.0; float d1 = floor(x);
  x = (x - d1) * 255.0; float d2 = floor(x);
  x = (x - d2) * 255.0;
  return vec4(d0, d1, d2, floor(x)) / 255.0;
}
void main() {
#ifdef USE_ALPHAMAP
  if (texture2D(map, vUv).a * uOpacity < uAlphaTest) discard;
#endif
#ifdef SHADOW_PACKED
  gl_FragColor = dd_pack(gl_FragCoord.z);
#else
  gl_FragColor = vec4(1.0);
#endif
}
`;

// Öffentliche Snippets für eigene Shader
export const glsl = {
  bend: BEND,
  fog: FOG,
  common: COMMON,
  output: OUTPUT,
};
