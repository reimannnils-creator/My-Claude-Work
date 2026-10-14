// WebGL2-Grundlagen: Shader-Quellen, Programme, Framebuffer. Eigener Code, keine Bibliothek.
// Licht: Sonne (gewickeltes Lambert + Blinn-Phong je Material), Himmel/Boden-Halbkugel mit Bodenrückstrahlung,
// bis zu 16 Punktlichter, Transluzenz (Blätter/Stoff im Wind), Metall-Spiegelung, Randlicht, Wolkenschatten.
// Schatten: Kaskaden-Schattenkarte (Texture-Array, 1–2 Ebenen) mit gedrehtem Poisson-PCF.
// Nebel: Entfernungsnebel + Höhennebel (Integral entlang des Sehstrahls) + Lichtstreuung in Sonnenrichtung.
// Voxel: Zellen-Variation (Spiegeln/Drehen je Zelle, außer Muster mit Vorzugsrichtung -> 04a RENV_NOROT) und weiche Kantenfase, blendet in der Ferne aus.
// Partikel-Formen 0..5 (siehe 08_particles.js).

const GLSL_COMMON = `
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float bayer4(vec2 p) {
  int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0));
  int idx = x + y * 4;
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return (m[idx] + 0.5) / 16.0;
}
`;

const GLSL_LIGHT = `
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyCol;
uniform vec3 uGroundCol;
uniform vec3 uFogCol;
uniform float uFogDen;
uniform float uFogHeight;
uniform vec4 uFogP;      // x Höhennebel-Dichte, y Sonnenstreuung, z Höhen-Abfall, w Wolkenschatten
uniform vec4 uCloudP;    // xy Wolkenversatz (Wind), z Wolkendichte, w frei
uniform vec3 uCamPos;
uniform mat4 uShadowMat[2];
uniform highp sampler2DArrayShadow uShadow;
uniform float uShadowOn;
uniform vec4 uShadowP;   // x Kaskaden, y Weichheit K0 (UV), z Weichheit K1 (UV), w Abtastungen
uniform vec4 uShadowB;   // x Normalversatz K0, y K1, z Tiefen-Bias K0, w K1
uniform vec4 uLightPos[16];
uniform vec4 uLightCol[16];
uniform int uLightN;
uniform float uTime;
uniform float uQ;
uniform mediump sampler2D uLayerP; // Zeile 0: Glanz, Glanzschärfe, Transluzenz, Randlicht · Zeile 1: Metall, Fluss, Nässe, frei
${GLSL_COMMON}
const vec2 PD[12] = vec2[12](vec2(-0.326, -0.406), vec2(-0.840, -0.074), vec2(-0.696, 0.457), vec2(-0.203, 0.621),
  vec2(0.962, -0.195), vec2(0.473, -0.480), vec2(0.519, 0.767), vec2(0.185, -0.893), vec2(0.507, 0.064), vec2(0.896, 0.412),
  vec2(-0.322, -0.933), vec2(-0.792, -0.598));

float shadowTaps(vec3 p, float layer, float rad, float rot) {
  float c = cos(rot), s = sin(rot);
  mat2 R = mat2(c, s, -s, c);
  int n = int(uShadowP.w);
  float acc = 0.0;
  for (int i = 0; i < 12; i++) {
    if (i >= n) break;
    acc += texture(uShadow, vec4(p.xy + R * PD[i] * rad, layer, p.z));
  }
  return acc / float(n);
}
float shadowAt(vec3 wp, vec3 n) {
  if (uShadowOn < 0.5) return 1.0;
  float rot = ign(gl_FragCoord.xy) * 6.2831853;
  vec3 p0 = (uShadowMat[0] * vec4(wp + n * uShadowB.x, 1.0)).xyz * 0.5 + 0.5;
  vec2 e0 = abs(p0.xy - 0.5);
  float m0 = max(e0.x, e0.y);
  if (uShadowP.x < 1.5) {
    if (m0 > 0.5 || p0.z > 1.0) return 1.0;
    float s = shadowTaps(vec3(p0.xy, p0.z - uShadowB.z), 0.0, uShadowP.y, rot);
    return mix(s, 1.0, smoothstep(0.43, 0.5, m0));
  }
  float s0 = 1.0, s1 = 1.0, k = smoothstep(0.38, 0.47, m0);
  if (m0 < 0.47 && p0.z < 1.0) s0 = shadowTaps(vec3(p0.xy, p0.z - uShadowB.z), 0.0, uShadowP.y, rot);
  if (k > 0.0) {
    vec3 p1 = (uShadowMat[1] * vec4(wp + n * uShadowB.y, 1.0)).xyz * 0.5 + 0.5;
    vec2 e1 = abs(p1.xy - 0.5);
    float m1 = max(e1.x, e1.y);
    if (m1 < 0.5 && p1.z < 1.0) s1 = mix(shadowTaps(vec3(p1.xy, p1.z - uShadowB.w), 1.0, uShadowP.z, rot), 1.0, smoothstep(0.43, 0.5, m1));
  }
  return mix(s0, s1, k);
}

// Wolkenschatten auf dem Boden (wandernde weiche Flecken)
float cloudShadow(vec3 wp) {
  if (uFogP.w <= 0.0) return 1.0;
  float c = vnoise(wp.xz * 0.028 + uCloudP.xy * 3.2) * 0.65 + vnoise(wp.xz * 0.071 + uCloudP.xy * 5.1) * 0.35;
  return 1.0 - uFogP.w * smoothstep(0.42, 0.72, c);
}

// mp: Glanz, Glanzschärfe (0..1 -> Exponent 2..2048), Transluzenz, Randlicht; mf: Metall, Fluss, Nässe; rimK: Randlicht-Faktor des Shaders
vec3 shadeFull(vec3 alb, vec3 n, vec3 wp, float ao, float emis, vec4 mp, vec4 mf, float rimK) {
  vec3 v = normalize(uCamPos - wp);
  float ndl = dot(n, uSunDir);
  float sh = (ndl > -0.15 || mp.z > 0.02) ? shadowAt(wp, n) : 0.0;
  sh *= cloudShadow(wp);
  float dif = clamp((ndl + 0.18) / 1.18, 0.0, 1.0);
  dif = mix(dif, dif * dif * (3.0 - 2.0 * dif), 0.35);
  // Umgebung: Halbkugel + warme Rückstrahlung des sonnenbeschienenen Bodens auf Unterseiten
  vec3 hemi = mix(uGroundCol, uSkyCol, n.y * 0.5 + 0.5);
  hemi += uGroundCol * uSunCol * (0.16 * clamp(0.5 - n.y * 0.5, 0.0, 1.0) * max(uSunDir.y, 0.0));
  float aoc = ao * ao * (3.0 - 2.0 * ao);
  vec3 light = hemi * aoc + uSunCol * dif * sh * (0.55 + 0.45 * ao);
  float gls = exp2(mp.y * 11.0 + 1.0);
  float nrm = (gls + 8.0) / 40.0;
  vec3 h = normalize(uSunDir + v);
  vec3 spec = uSunCol * (pow(max(dot(n, h), 0.0), gls) * nrm * mp.x * sh * step(0.0, ndl));
  for (int i = 0; i < 16; i++) {
    if (i >= uLightN) break;
    vec3 d = uLightPos[i].xyz - wp;
    float dist = length(d);
    float att = clamp(1.0 - dist / uLightPos[i].w, 0.0, 1.0);
    att *= att;
    if (att <= 0.0) continue;
    vec3 l = d / max(dist, 0.001);
    float nl = dot(n, l);
    light += uLightCol[i].rgb * att * (max(nl, 0.0) * 0.75 + 0.25) * ao;
    if (mp.x > 0.04) spec += uLightCol[i].rgb * (att * pow(max(dot(n, normalize(l + v)), 0.0), gls) * nrm * mp.x * 0.6);
    if (mp.z > 0.02) light += uLightCol[i].rgb * (att * mp.z * max(-nl, 0.0) * 0.35);
  }
  // Durchscheinen (Blätter, Stoff, Haut): Licht von hinten + Vorwärtsstreuung
  if (mp.z > 0.02) {
    float back = max(-ndl, 0.0);
    float fwd = pow(max(dot(-v, uSunDir), 0.0), 4.0);
    light += uSunCol * (mp.z * (back * 0.45 + fwd * 0.7) * mix(0.3, 1.0, sh));
  }
  vec3 c = alb * light;
  // Metall: Spiegelung von Himmel/Boden, Glanz in Eigenfarbe
  if (mf.x > 0.5) {
    vec3 r = reflect(-v, n);
    vec3 env = mix(uGroundCol * 0.7, uSkyCol * 1.5 + uSunCol * 0.12, smoothstep(-0.25, 0.55, r.y));
    c = c * 0.6 + alb * env * (0.75 * aoc);
    spec *= alb * 2.2 + 0.15;
  }
  // Nässe: schärferer Zusatzglanz
  if (mf.z > 0.02) spec += uSunCol * (pow(max(dot(n, h), 0.0), 120.0) * 2.4 * mf.z * sh);
  c += spec * ao;
  // Randlicht: Himmel + Gegenlicht der Sonne -> plastische Silhouetten
  float ndv = max(dot(n, v), 0.0);
  float rim = pow(1.0 - ndv, 3.0) * rimK * mp.w;
  vec3 rimCol = uSkyCol * 0.45 + uSunCol * (0.55 * pow(max(dot(-v, uSunDir) * 0.5 + 0.5, 0.0), 2.5));
  c += rimCol * (alb * 0.75 + 0.06) * rim * aoc;
  return c + alb * emis * 2.2;
}
vec3 shade(vec3 albedo, vec3 n, vec3 wp, float ao, float emis) {
  return shadeFull(albedo, n, wp, ao, emis, vec4(0.08, 0.35, 0.0, 0.3), vec4(0.0), 0.0);
}

vec3 applyFog(vec3 col, vec3 wp) {
  vec3 dv = wp - uCamPos;
  float d = length(dv);
  float f = 1.0 - exp(-pow(d * uFogDen, 2.0));
  float hf = 0.0;
  if (uFogP.x > 0.0) {
    float k = uFogP.z;
    float y0 = uCamPos.y - uFogHeight, y1 = wp.y - uFogHeight;
    float dy = y1 - y0;
    float integ = abs(dy) > 0.01 ? (exp(-k * y0) - exp(-k * y1)) / (k * dy) : exp(-k * y0);
    hf = (1.0 - exp(-uFogP.x * d * min(integ, 3.0))) * 0.8;
  }
  float amt = clamp(1.0 - (1.0 - f) * (1.0 - hf), 0.0, 1.0);
  vec3 rd = dv / max(d, 0.001);
  float sd = max(dot(rd, uSunDir), 0.0);
  vec3 fc = uFogCol + uSunCol * (uFogP.y * (pow(sd, 6.0) * 0.22 + pow(sd, 24.0) * 0.25));
  return mix(col, fc, amt);
}
`;

const SHADERS = {
  voxel: {
    vs: `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec4 aCol;
layout(location=3) in vec4 aExtra;
uniform mat4 uViewProj;
out vec3 vWP; out vec3 vN; out vec3 vCol; out float vAO; out float vEm; flat out float vLayer;
void main() {
  vWP = aPos; vN = aNor; vCol = aCol.rgb * 2.0; vEm = aCol.a; vAO = aExtra.x; vLayer = floor(aExtra.y * 255.0 + 0.5);
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`,
    fs: `#version 300 es
precision highp float;
precision highp sampler2DArray;
${GLSL_LIGHT}
uniform sampler2DArray uTex;
in vec3 vWP; in vec3 vN; in vec3 vCol; in float vAO; in float vEm; flat in float vLayer;
out vec4 outCol;
void main() {
  vec3 n = normalize(vN);
  ivec2 li = ivec2(int(vLayer), 0);
  vec4 mp = texelFetch(uLayerP, li, 0);
  vec4 mf = texelFetch(uLayerP, li + ivec2(0, 1), 0);
  float em = vEm;
  vec3 f = fract(vWP * ${VOX}.0 + 0.0001);
  vec2 uv = abs(n.y) > 0.5 ? vec2(f.x, f.z) : (abs(n.x) > 0.5 ? vec2(f.z, 1.0 - f.y) : vec2(f.x, 1.0 - f.y));
  if (n.x < -0.5 || n.z > 0.5) uv.x = 1.0 - uv.x;
  // Zellen-Variation: jede Zelle spiegelt/dreht ihre Textur zufällig (bricht Kachelmuster); Muster mit Vorzugsrichtung (mf.w) nur gespiegelt
  vec3 cell = floor(vWP * ${VOX}.0 - n * 0.5 + 0.0001);
  float ch = hash12(cell.xz * 1.37 + cell.y * 17.31 + 3.7);
  vec2 uvT = uv;
  if (ch > 0.5) uvT.x = 1.0 - uvT.x;
  if (mf.w < 0.5 && abs(n.y) > 0.5) { float q = floor(fract(ch * 7.13) * 4.0); if (q > 2.5) uvT = vec2(1.0 - uvT.y, uvT.x); else if (q > 1.5) uvT = 1.0 - uvT; else if (q > 0.5) uvT = vec2(uvT.y, 1.0 - uvT.x); }
  vec3 t = texture(uTex, vec3(uvT, vLayer)).rgb;
  vec3 alb = t * t * vCol;
  alb *= 0.93 + 0.14 * fract(ch * 31.7);
  // Weiche Block-Kanten: Fase mit Licht oben/links und Schatten unten/rechts, blendet in der Ferne aus
  {
    vec2 ed = min(uv, 1.0 - uv);
    float w = max(fwidth(uv.x), fwidth(uv.y));
    float fade = 1.0 - smoothstep(0.12, 0.3, w);
    float e = min(ed.x, ed.y);
    float rimW = 0.09;
    float bev = (1.0 - smoothstep(0.0, rimW, e)) * fade;
    float lit = abs(n.y) > 0.5 ? 0.0 : ((ed.y == uv.y) ? 0.5 : -0.5); // Seitenflächen: obere Kante hell, untere dunkel
    alb *= 1.0 - bev * 0.2 + bev * lit * 0.16 * (abs(n.y) > 0.5 ? 0.0 : 1.0);
    if (abs(n.y) > 0.5) alb *= 1.0 + bev * 0.06;
  }
  // Großflächige Farbvariation gegen den Kachel-Eindruck
  vec2 mz = vWP.xz + vWP.y * vec2(0.37, 0.61);
  float mv = vnoise(mz * 0.13) * 0.65 + vnoise(mz * 0.47) * 0.35;
  alb *= 0.9 + 0.2 * mv;
  if (n.y > 0.5) alb *= mix(vec3(1.0), vec3(1.08, 1.04, 0.84), smoothstep(0.5, 0.85, vnoise(mz * 0.19 + 7.3)) * 0.55);
  if (mf.y > 0.5) {
    // Fließende Lava: wandernde Kruste, pulsierende Glut
    vec2 fp = vWP.xz * 0.8 + vec2(uTime * 0.13, uTime * 0.05);
    float fl = vnoise(fp) * 0.6 + vnoise(fp * 2.7 - uTime * 0.21) * 0.4;
    float crust = smoothstep(0.5, 0.74, fl);
    alb = mix(alb, alb * vec3(0.32, 0.22, 0.2), crust);
    em *= mix(1.45, 0.18, crust) * (0.88 + 0.24 * sin(uTime * 1.7 + fl * 7.0));
  } else if (em > 0.0) em *= 0.85 + 0.15 * sin(uTime * 2.0 + vWP.x * 0.7 + vWP.z * 0.5);
  vec3 c = shadeFull(alb, n, vWP, vAO, em, mp, mf, 0.3);
  outCol = vec4(applyFog(c, vWP), 1.0);
}`,
  },
  box: {
    vs: `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec4 iM0;
layout(location=3) in vec4 iM1;
layout(location=4) in vec4 iM2;
layout(location=5) in vec4 iM3;
layout(location=6) in vec4 iCol;
layout(location=7) in vec4 iExt;
uniform mat4 uViewProj;
out vec3 vWP; out vec3 vN; out vec3 vCol; out float vEm; out vec2 vExt; out float vAO; out vec3 vLocal; out vec2 vUV; flat out float vMat;
void main() {
  mat4 M = mat4(iM0, iM1, iM2, iM3);
  vec4 wp = M * vec4(aPos, 1.0);
  vWP = wp.xyz;
  vN = normalize(mat3(M) * aNor);
  vCol = pow(iCol.rgb, vec3(2.2));
  vEm = iCol.a;
  vExt = iExt.xy;
  vMat = iExt.z;
  vAO = 0.78 + 0.22 * (aNor.y * 0.5 + 0.5) - (aPos.y < 0.0 ? 0.06 : 0.0);
  vLocal = aPos;
  vec3 sz = vec3(length(iM0.xyz), length(iM1.xyz), length(iM2.xyz));
  vec3 lp = (aPos + 0.5) * sz * 2.0;
  vUV = abs(aNor.y) > 0.5 ? lp.xz : (abs(aNor.x) > 0.5 ? vec2(lp.z, -lp.y) : vec2(lp.x, -lp.y));
  gl_Position = uViewProj * wp;
}`,
    fs: `#version 300 es
precision highp float;
precision highp sampler2DArray;
${GLSL_LIGHT}
uniform sampler2DArray uTex;
in vec3 vWP; in vec3 vN; in vec3 vCol; in float vEm; in vec2 vExt; in float vAO; in vec3 vLocal; in vec2 vUV; flat in float vMat;
out vec4 outCol;
void main() {
  if (vExt.y < 0.999 && vExt.y < bayer4(gl_FragCoord.xy)) discard;
  vec3 n = normalize(vN);
  vec3 a = abs(vLocal);
  float edge = 1.0 - smoothstep(0.42, 0.5, min(min(a.x + a.y, a.x + a.z), a.y + a.z) - 0.5);
  vec3 alb = vCol * (0.9 + 0.1 * edge);
  vec4 mp = vec4(0.1, 0.35, 0.0, 0.6), mf = vec4(0.0);
  if (vMat > -0.5) {
    vec3 t = texture(uTex, vec3(vUV, vMat)).rgb; alb *= t * t * 2.6;
    ivec2 li = ivec2(int(vMat + 0.5), 0);
    mp = texelFetch(uLayerP, li, 0); mf = texelFetch(uLayerP, li + ivec2(0, 1), 0);
  }
  float em = vEm;
  if (em > 0.0) em *= 0.88 + 0.12 * sin(uTime * 2.4 + vWP.x * 0.8 + vWP.y * 0.7);
  vec3 c = shadeFull(alb, n, vWP, vAO, em, mp, mf, 0.8);
  c = mix(c, vec3(2.4, 2.2, 2.0), vExt.x);
  outCol = vec4(applyFog(c, vWP), 1.0);
}`,
  },
  // Echte Modelle (MeshBuilder 11_mesh.js): Vertex 0 pos, 1 normal, 2 uv, 3 farbe(rgb, leuchten), 4 extra(material+1, wind, ao)
  // Instanz 5..8 Matrix, 9 tint rgb + leuchten, 10 blitz, alpha, frei, frei. Statische Batches nutzen konstante Attribute.
  mesh: {
    vs: `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec2 aUV;
layout(location=3) in vec4 aCol;
layout(location=4) in vec4 aExtra;
layout(location=5) in vec4 iM0;
layout(location=6) in vec4 iM1;
layout(location=7) in vec4 iM2;
layout(location=8) in vec4 iM3;
layout(location=9) in vec4 iTint;
layout(location=10) in vec4 iExt;
uniform mat4 uViewProj;
uniform float uTime;
uniform float uWind;
uniform float uMatBase;
out vec3 vWP; out vec3 vN; out vec3 vCol; out float vEm; out vec2 vUV; out float vAO; out vec2 vExt; flat out float vMat;
out float vWind; flat out float vPh;
void main() {
  mat4 M = mat4(iM0, iM1, iM2, iM3);
  vec4 wp = M * vec4(aPos, 1.0);
  float w = aExtra.y;
  if (w > 0.0) {
    float ph = uTime * 1.9 + wp.x * 0.45 + wp.z * 0.37;
    wp.xyz += vec3(sin(ph) + 0.4 * sin(ph * 2.7 + 1.3), 0.0, cos(ph * 0.8) + 0.3 * sin(ph * 3.1)) * w * 0.09 * uWind;
  }
  vWP = wp.xyz;
  vN = normalize(mat3(M) * aNor);
  vCol = pow(aCol.rgb * 1.275 * iTint.rgb, vec3(2.2));
  vEm = aCol.a * 2.55 + iTint.a;
  vUV = aUV * 2.0;
  vAO = aExtra.z;
  vExt = iExt.xy;
  vWind = w;
  vPh = fract(sin(dot(iM3.xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453) * 6.2831853;
  float m = floor(aExtra.x * 255.0 + 0.5) - 1.0;
  vMat = m >= 0.0 ? uMatBase + m : -1.0;
  gl_Position = uViewProj * wp;
}`,
    fs: `#version 300 es
precision highp float;
precision highp sampler2DArray;
${GLSL_LIGHT}
uniform sampler2DArray uTex;
in vec3 vWP; in vec3 vN; in vec3 vCol; in float vEm; in vec2 vUV; in float vAO; in vec2 vExt; flat in float vMat;
in float vWind; flat in float vPh;
out vec4 outCol;
void main() {
  if (vExt.y < 0.999 && vExt.y < bayer4(gl_FragCoord.xy)) discard;
  vec3 n = normalize(vN);
  if (!gl_FrontFacing && dot(n, uCamPos - vWP) < 0.0) n = -n;
  vec3 alb = vCol;
  vec4 mp = vec4(0.12, 0.4, 0.0, 0.6), mf = vec4(0.0);
  if (vMat > -0.5) {
    vec3 t = texture(uTex, vec3(vUV, vMat)).rgb; alb *= t * t * 2.6;
    ivec2 li = ivec2(int(vMat + 0.5), 0);
    mp = texelFetch(uLayerP, li, 0); mf = texelFetch(uLayerP, li + ivec2(0, 1), 0);
  }
  // Blätter und Stoff im Wind lassen Licht durch
  mp.z = max(mp.z, min(vWind, 1.0) * 0.55);
  float em = vEm;
  if (em > 0.0) em *= 0.8 + 0.2 * sin(uTime * 2.6 + vPh + vWP.y * 1.3);
  vec3 c = shadeFull(alb, n, vWP, vAO, em, mp, mf, 1.0);
  c = mix(c, vec3(2.4, 2.2, 2.0), vExt.x);
  outCol = vec4(applyFog(c, vWP), 1.0);
}`,
  },
  shadowMesh: {
    vs: `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=4) in vec4 aExtra;
layout(location=5) in vec4 iM0;
layout(location=6) in vec4 iM1;
layout(location=7) in vec4 iM2;
layout(location=8) in vec4 iM3;
layout(location=10) in vec4 iExt;
uniform mat4 uViewProj;
uniform float uTime;
uniform float uWind;
out float vA;
void main() {
  vec4 wp = mat4(iM0, iM1, iM2, iM3) * vec4(aPos, 1.0);
  float w = aExtra.y;
  if (w > 0.0) {
    float ph = uTime * 1.9 + wp.x * 0.45 + wp.z * 0.37;
    wp.xyz += vec3(sin(ph) + 0.4 * sin(ph * 2.7 + 1.3), 0.0, cos(ph * 0.8) + 0.3 * sin(ph * 3.1)) * w * 0.09 * uWind;
  }
  vA = iExt.y;
  gl_Position = uViewProj * wp;
}`,
    fs: `#version 300 es
precision mediump float;
in float vA;
out vec4 o; void main() { if (vA < 0.5) discard; o = vec4(1.0); }`,
  },
  water: {
    vs: `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=2) in vec4 aCol;
uniform mat4 uViewProj;
uniform float uTime;
out vec3 vWP; out vec4 vCol;
void main() {
  vec3 p = aPos;
  p.y += sin(uTime * 1.6 + p.x * 0.9 + p.z * 0.6) * 0.035 + sin(uTime * 2.3 - p.x * 0.5 + p.z * 1.1) * 0.02;
  vWP = p; vCol = vec4(pow(aCol.rgb, vec3(2.2)), aCol.a);
  gl_Position = uViewProj * vec4(p, 1.0);
}`,
    fs: `#version 300 es
precision highp float;
${GLSL_LIGHT}
uniform highp sampler2D uDepthTex;
uniform sampler2D uRefr;
uniform vec4 uWaterP;   // x Klarheit, y Schaum, z Refraktion an, w Tiefe an
uniform vec2 uCamNF;
uniform vec2 uInvRes;
uniform vec3 uZenith; uniform vec3 uHorizon;
uniform vec4 uWaterDeep; // rgb Tiefenfarbe, a an
in vec3 vWP; in vec4 vCol;
out vec4 outCol;
float linZ(float d) { float z = d * 2.0 - 1.0; return 2.0 * uCamNF.x * uCamNF.y / (uCamNF.y + uCamNF.x - z * (uCamNF.y - uCamNF.x)); }
vec2 waveGrad(vec2 p, float t) {
  vec2 g = vec2(0.0);
  vec2 d1 = vec2(0.8, 0.6), d2 = vec2(-0.55, 0.83), d3 = vec2(0.96, -0.28), d4 = vec2(-0.24, -0.97);
  g += d1 * cos(dot(d1, p) * 1.3 + t * 1.1) * 0.075;
  g += d2 * cos(dot(d2, p) * 2.2 - t * 1.4) * 0.07;
  g += d3 * cos(dot(d3, p) * 3.7 + t * 1.9) * 0.06;
  g += d4 * cos(dot(d4, p) * 5.9 - t * 2.4) * 0.05;
  vec2 q = p * 3.1 + vec2(t * 0.35, -t * 0.27);
  float e = 0.08, n0 = vnoise(q);
  g += vec2(vnoise(q + vec2(e, 0.0)) - n0, vnoise(q + vec2(0.0, e)) - n0) / e * 0.06;
  return g;
}
float caustic(vec2 p, float t) {
  vec2 q = p + vec2(sin(p.y * 1.3 + t * 0.9), cos(p.x * 1.1 - t * 0.8)) * 0.4;
  float a = abs(sin(q.x * 2.1 + t * 0.6) + sin(q.y * 2.3 - t * 0.5) + sin((q.x + q.y) * 1.7 + t * 0.7));
  return pow(max(1.0 - a * 0.5, 0.0), 5.0);
}
void main() {
  vec3 vd = uCamPos - vWP;
  float dist = length(vd);
  vec3 v = vd / dist;
  vec2 g = waveGrad(vWP.xz, uTime) * mix(1.0, 0.35, clamp(dist / 60.0, 0.0, 1.0));
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
  vec2 suv = gl_FragCoord.xy * uInvRes;
  float fragZ = linZ(gl_FragCoord.z);
  float depthV = 1.1;
  if (uWaterP.w > 0.5) depthV = max(linZ(texture(uDepthTex, suv).r) - fragZ, 0.0);
  float sh = shadowAt(vWP, vec3(0.0, 1.0, 0.0)) * cloudShadow(vWP);
  vec3 wc = uWaterDeep.a > 0.5 ? uWaterDeep.rgb : vCol.rgb;
  vec3 amb = uSkyCol * 0.75 + uSunCol * (0.32 * sh * max(uSunDir.y, 0.2));
  vec3 deepCol = wc * 0.3 * amb;
  float trans = exp(-depthV * 0.5 / max(uWaterP.x, 0.05));
  vec3 refr = deepCol;
  if (uWaterP.z > 0.5) {
    vec2 ruv = suv + n.xz * (0.04 * clamp(depthV, 0.0, 1.0));
    if (linZ(texture(uDepthTex, ruv).r) < fragZ) ruv = suv;
    vec3 bottom = texture(uRefr, ruv).rgb;
    vec3 bp = vWP - v * depthV;
    bottom *= 1.0 + caustic(bp.xz * 1.4, uTime) * 1.3 * trans * sh;
    vec3 tintW = mix(vec3(1.0), wc * 1.7 + vec3(0.05, 0.12, 0.1), 1.0 - exp(-depthV * 0.9));
    refr = mix(deepCol, bottom * tintW, trans);
  } else {
    refr = mix(deepCol, wc * amb * 0.9, trans * 0.6);
  }
  // Himmelsspiegelung mit Fresnel
  vec3 r = reflect(-v, n);
  vec3 skyR = mix(uHorizon, uZenith, smoothstep(0.0, 0.65, r.y));
  skyR += uSunCol * pow(max(dot(r, uSunDir), 0.0), 12.0) * 0.25;
  float ndv = max(dot(n, v), 0.0);
  float fres = clamp(0.03 + 0.97 * pow(1.0 - ndv, 5.0), 0.0, 1.0);
  fres = mix(fres, 1.0, 0.08) * 0.92;
  vec3 c = mix(refr, skyR, fres);
  // stilisiertes Lichtnetz auf der Oberfläche
  float web = caustic(vWP.xz * 0.75 + g * 2.5, uTime * 0.7);
  c += (uSkyCol * 0.3 + uSunCol * (0.28 * sh)) * web * 0.4 * (1.0 - fres);
  // Sonnenglanz und Lichtreflexe
  vec3 h = normalize(uSunDir + v);
  float nh = max(dot(n, h), 0.0);
  c += uSunCol * (pow(nh, 320.0) * 5.0 + pow(nh, 48.0) * 0.14) * sh;
  for (int i = 0; i < 16; i++) {
    if (i >= uLightN) break;
    vec3 d = uLightPos[i].xyz - vWP;
    float ld = length(d);
    float att = clamp(1.0 - ld / uLightPos[i].w, 0.0, 1.0);
    if (att <= 0.0) continue;
    c += uLightCol[i].rgb * (att * att * pow(max(dot(n, normalize(d / ld + v)), 0.0), 90.0) * 2.5);
    c += uLightCol[i].rgb * (att * att * 0.06) * wc;
  }
  // Uferschaum: weiche Linien entlang flacher Stellen und Kanten
  float foam = 0.0;
  if (uWaterP.w > 0.5) {
    float shore = 1.0 - smoothstep(0.0, 0.7, depthV);
    float fn = vnoise(vWP.xz * 2.6 + vec2(uTime * 0.3, -uTime * 0.21)) * 0.6 + vnoise(vWP.xz * 6.5 - uTime * 0.4) * 0.4;
    float bands = 0.5 + 0.5 * sin(depthV * 15.0 - uTime * 2.1 + fn * 5.0);
    foam = smoothstep(0.5, 0.8, fn * 0.55 + bands * 0.55) * shore + smoothstep(0.8, 1.0, shore) * 0.75;
    foam = clamp(foam * uWaterP.y, 0.0, 1.0);
  }
  vec3 foamCol = uSkyCol * 0.9 + uSunCol * (0.75 * sh) + 0.05;
  c = mix(c, foamCol, foam * 0.9);
  float alpha = uWaterP.z > 0.5 ? 1.0 : clamp(0.55 + (1.0 - trans) * 0.4 + fres * 0.3 + foam, 0.0, 0.94);
  if (uWaterP.w > 0.5) alpha *= smoothstep(0.0, 0.07, depthV);
  outCol = vec4(applyFog(c, vWP), alpha);
}`,
  },
  shadowVoxel: {
    vs: `#version 300 es
layout(location=0) in vec3 aPos;
uniform mat4 uViewProj;
void main() { gl_Position = uViewProj * vec4(aPos, 1.0); }`,
    fs: `#version 300 es
precision mediump float;
out vec4 o; void main() { o = vec4(1.0); }`,
  },
  shadowBox: {
    vs: `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=2) in vec4 iM0;
layout(location=3) in vec4 iM1;
layout(location=4) in vec4 iM2;
layout(location=5) in vec4 iM3;
layout(location=7) in vec4 iExt;
uniform mat4 uViewProj;
out float vA;
void main() { vA = iExt.y; gl_Position = uViewProj * (mat4(iM0, iM1, iM2, iM3) * vec4(aPos, 1.0)); }`,
    fs: `#version 300 es
precision mediump float;
in float vA;
out vec4 o; void main() { if (vA < 0.5) discard; o = vec4(1.0); }`,
  },
  particle: {
    vs: `#version 300 es
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 iPos;   // xyz, size
layout(location=2) in vec4 iCol;   // rgba (linear-ish)
layout(location=3) in vec4 iExt;   // shape, rot, glow, unused
uniform mat4 uViewProj;
uniform vec3 uCamRight; uniform vec3 uCamUp;
out vec2 vUV; out vec4 vCol; out float vShape; out float vZ; out float vSize; out float vRot; out float vSeed;
void main() {
  vRot = iExt.y; vSeed = fract(dot(iPos.xyz, vec3(12.9898, 78.233, 37.719)) * 0.137);
  float c = cos(iExt.y), s = sin(iExt.y);
  vec2 q = vec2(aCorner.x * c - aCorner.y * s, aCorner.x * s + aCorner.y * c);
  vec3 p = iPos.xyz + (uCamRight * q.x + uCamUp * q.y) * iPos.w;
  vUV = aCorner; vCol = iCol; vShape = iExt.x; vSize = iPos.w;
  gl_Position = uViewProj * vec4(p, 1.0);
  vZ = gl_Position.w;
}`,
    fs: `#version 300 es
precision mediump float;
uniform highp sampler2D uDepthTex;
uniform vec4 uSoftP; // x an, y nah, z fern
in vec2 vUV; in vec4 vCol; in float vShape; in float vZ; in float vSize; in float vRot; in float vSeed;
out vec4 o;
float ph(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ph(i), ph(i + vec2(1.0, 0.0)), f.x), mix(ph(i + vec2(0.0, 1.0)), ph(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  // Formen: 0 Splitter (Quadrat), 1 weicher Punkt, 2 Ring, 3 Funkenstern, 4 Wolke/Rauch (unregelmäßig), 5 Blatt/Raute
  float a = 1.0; vec3 tintK = vec3(1.0);
  if (vShape > 0.5 && vShape < 1.5) { float d = length(vUV); a = smoothstep(1.0, 0.0, d); a *= a; a += 0.35 * pow(max(1.0 - d, 0.0), 6.0); }
  else if (vShape > 4.5) { vec2 q = abs(vUV); float d = q.x * 0.8 + q.y * 1.5; a = smoothstep(1.0, 0.82, d); tintK = vec3(1.0 - 0.28 * smoothstep(0.0, 1.0, vUV.x * 0.6 + 0.5 - q.y * 0.3)); }
  else if (vShape > 3.5) {
    float cr = cos(vRot), sr = sin(vRot); vec2 q = vec2(vUV.x * cr + vUV.y * sr, -vUV.x * sr + vUV.y * cr);
    float d = length(vUV); float n = pn(q * 2.3 + vSeed * 40.0) * 0.6 + pn(q * 5.1 + vSeed * 17.0) * 0.4;
    a = smoothstep(1.0, 0.25, d + (n - 0.5) * 0.7); a *= 0.55 + 0.45 * n;
    tintK = vec3(1.15 - 0.3 * smoothstep(-0.8, 0.8, q.y + (n - 0.5) * 0.6)); // Oberseite heller, Unterseite schattiger
  }
  else if (vShape > 2.5) { vec2 q = vUV; float d = length(q); float cross = 1.0 / (1.0 + 30.0 * abs(q.x * q.y)); a = smoothstep(1.0, 0.0, d) * (0.3 + 0.7 * cross) + pow(max(1.0 - d, 0.0), 5.0) * 0.9; }
  else if (vShape > 1.5) { float d = length(vUV); a = smoothstep(1.0, 0.6, d) * smoothstep(0.3, 0.75, d); }
  else { vec2 e = abs(vUV); a = step(max(e.x, e.y), 0.85); }
  if (uSoftP.x > 0.5 && vShape > 0.5) {
    float d = texelFetch(uDepthTex, ivec2(gl_FragCoord.xy), 0).r * 2.0 - 1.0;
    float sz = 2.0 * uSoftP.y * uSoftP.z / (uSoftP.z + uSoftP.y - d * (uSoftP.z - uSoftP.y));
    a *= clamp((sz - vZ) / max(vSize * 0.6, 0.12), 0.0, 1.0);
  }
  o = vec4(vCol.rgb * tintK * vCol.a * a, vCol.a * a);
}`,
  },
  decal: {
    vs: `#version 300 es
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 iPos;   // x,y,z, radius
layout(location=2) in vec4 iCol;
layout(location=3) in vec4 iP;     // type, progress, angle, arc/len
uniform mat4 uViewProj;
out vec2 vUV; out vec4 vCol; out vec4 vP;
void main() {
  vec2 q = aCorner * iPos.w;
  if (iP.x > 2.5 && iP.x < 3.5) { // Linie: Länge in Blickrichtung
    float c = cos(iP.z), s = sin(iP.z);
    vec2 l = vec2(aCorner.x * 0.5 * iPos.w, (aCorner.y * 0.5 + 0.5) * iP.w);
    q = vec2(l.x * c + l.y * s, -l.x * s + l.y * c);
  }
  vUV = aCorner; vCol = iCol; vP = iP;
  gl_Position = uViewProj * vec4(iPos.x + q.x, iPos.y, iPos.z + q.y, 1.0);
}`,
    fs: `#version 300 es
precision mediump float;
in vec2 vUV; in vec4 vCol; in vec4 vP;
uniform float uTime;
out vec4 o;
void main() {
  float d = length(vUV);
  float t = vP.x;
  float a = 0.0;
  if (t < 0.5) { a = smoothstep(1.0, 0.1, d); a = a * a * (3.0 - 2.0 * a) * 0.6; }   // Schatten
  else if (t < 1.5) {                                                        // Kreis-Warnung
    if (d > 1.0) discard;
    float ring = smoothstep(0.86, 0.93, d) * smoothstep(1.0, 0.97, d);
    float fill = step(d, vP.y) * 0.35 + 0.12;
    a = max(ring, fill);
  } else if (t < 2.5) {                                                      // Kegel-Warnung
    if (d > 1.0) discard;
    float ang = atan(vUV.x, vUV.y);
    float da = abs(mod(ang - vP.z + 3.14159, 6.28318) - 3.14159);
    if (da > vP.w * 0.5) discard;
    float edge = smoothstep(vP.w * 0.5 - 0.05, vP.w * 0.5, da) + smoothstep(0.92, 1.0, d);
    a = max(min(edge, 1.0), step(d, vP.y) * 0.35 + 0.12);
  } else if (t < 3.5) {                                                      // Linien-Warnung
    float side = smoothstep(0.85, 0.98, abs(vUV.x));
    float fill = step((vUV.y * 0.5 + 0.5), vP.y) * 0.35 + 0.12;
    a = max(side, fill);
  } else if (t < 4.5) {                                                      // leuchtender Ring
    if (d > 1.0) discard;
    float r = 0.8 + 0.06 * sin(uTime * 4.0);
    a = smoothstep(0.12, 0.0, abs(d - r)) + smoothstep(1.0, 0.0, d) * 0.15;
  } else {                                                                   // Runenkreis
    if (d > 1.0) discard;
    float ang = atan(vUV.y, vUV.x) + uTime * 0.6;
    float r1 = smoothstep(0.05, 0.0, abs(d - 0.92));
    float r2 = smoothstep(0.04, 0.0, abs(d - 0.7));
    float runes = step(0.5, fract(ang * 3.0 / 3.14159)) * step(0.72, d) * step(d, 0.9) * 0.6;
    float star = smoothstep(0.04, 0.0, abs(sin(ang * 2.5) * d - 0.0)) * step(d, 0.7) * 0.5;
    a = max(max(r1, r2), max(runes, star));
  }
  o = vec4(vCol.rgb * vCol.a * a, vCol.a * a);
}`,
  },
  // Himmel: wird NACH der undurchsichtigen Geometrie gezeichnet (Tiefentest), damit nur freie Pixel rechnen.
  sky: {
    vs: `#version 300 es
layout(location=0) in vec2 aPos;
out vec2 vP;
void main() { vP = aPos; gl_Position = vec4(aPos, 0.99999, 1.0); }`,
    fs: `#version 300 es
precision highp float;
in vec2 vP;
uniform mat4 uInvViewProj;
uniform vec3 uSunDir; uniform vec3 uSunCol;
uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uFogCol;
uniform float uStars; uniform float uTime; uniform float uQ;
uniform vec4 uSkyP;    // x Wolken, y Wolkenzeit, z Sonnengröße, w Mond
uniform vec4 uSkyP2;   // x Berge, y Polarlicht, z Nebelschleier (Nacht), w Sonnenhelligkeit
uniform vec3 uCloudCol; uniform vec3 uAuroraCol; uniform vec3 uMtnCol;
out vec4 o;
${GLSL_COMMON}
float fbm(vec2 p, int oct) {
  float a = 0.5, s = 0.0;
  mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 6; i++) { if (i >= oct) break; s += a * vnoise(p); p = r * p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
float ridge(vec2 p, float seed) {
  float h = 0.0, a = 0.55;
  for (int i = 0; i < 4; i++) { h += a * (1.0 - abs(vnoise(p + seed) * 2.0 - 1.0)); p *= 2.1; a *= 0.45; }
  return h;
}
void main() {
  vec4 a = uInvViewProj * vec4(vP, -1.0, 1.0);
  vec4 b = uInvViewProj * vec4(vP, 1.0, 1.0);
  vec3 dir = normalize(b.xyz / b.w - a.xyz / a.w);
  float y = dir.y;
  int oct = uQ > 1.5 ? 5 : uQ > 0.5 ? 4 : 3;
  // Grundverlauf: Horizont -> Zenit, weich gekrümmt
  float gy = clamp(y, 0.0, 1.0);
  vec3 zp = pow(max(uZenith, vec3(1e-4)), vec3(1.45));
  vec3 zen = zp * (dot(uZenith, vec3(0.2126, 0.7152, 0.0722)) / max(dot(zp, vec3(0.2126, 0.7152, 0.0722)), 1e-4));
  vec3 c = mix(uHorizon, zen, pow(smoothstep(0.0, 0.55, gy), 0.55));
  float sd = dot(dir, uSunDir);
  float sdp = max(sd, 0.0);
  float sunVis = uSkyP2.w;
  // Lichthof um die Sonne / den Mond
  c += uSunCol * ((pow(sdp, 5.0) * 0.16 + pow(sdp, 48.0) * 0.3) * (1.0 - uSkyP.w * 0.7) * sunVis);
  c += uHorizon * (0.25 * pow(1.0 - gy, 6.0)) * (1.0 - uSkyP.w);
  // Nebelschleier und Sterne bei Nacht
  if (uSkyP2.z > 0.0 && y > -0.05) {
    vec2 np = dir.xz / (y + 0.6) * 2.2 + vec2(uTime * 0.004, 0.0);
    float nb = fbm(np, oct);
    float nb2 = fbm(np * 1.7 + 4.0, oct - 1);
    vec3 ncol = mix(uHorizon * 2.2, uSunCol * 0.6 + uZenith, smoothstep(0.35, 0.7, nb2));
    c += ncol * smoothstep(0.45, 0.85, nb) * uSkyP2.z * 0.55 * smoothstep(-0.05, 0.25, y);
  }
  if (uStars > 0.0 && y > 0.0) {
    for (int L = 0; L < 2; L++) {
      float sc = L == 0 ? 150.0 : 70.0;
      vec2 g = dir.xz / (y + 1.0) * sc;
      vec2 cell = floor(g), f = fract(g);
      float hsh = hash12(cell + float(L) * 31.0);
      vec2 sp = vec2(hash12(cell + 7.1), hash12(cell + 3.7)) * 0.7 + 0.15;
      float dd = length(f - sp);
      float th = L == 0 ? 0.9 : 0.965;
      float st = step(th, hsh) * smoothstep(0.12 + 0.08 * float(L), 0.0, dd);
      float tw = 0.6 + 0.4 * sin(uTime * (1.5 + hsh * 3.0) + hsh * 40.0);
      vec3 scol = mix(vec3(0.75, 0.85, 1.2), vec3(1.2, 1.0, 0.75), hash12(cell + 9.9));
      c += scol * st * tw * uStars * smoothstep(0.0, 0.25, y) * (L == 0 ? 1.0 : 1.8);
    }
  }
  // Polarlicht
  if (uSkyP2.y > 0.0 && y > 0.02) {
    vec2 ap = dir.xz / (y + 0.25);
    float band = sin(ap.x * 1.3 + fbm(ap * 0.8 + uTime * 0.03, 3) * 4.0 + uTime * 0.12);
    float curtain = smoothstep(0.75, 1.0, band) * smoothstep(0.05, 0.3, y) * smoothstep(0.85, 0.35, y);
    float rays = 0.6 + 0.4 * sin(ap.x * 22.0 + fbm(ap * 3.0, 2) * 6.0);
    c += mix(uAuroraCol, uAuroraCol.bgr, smoothstep(0.2, 0.6, y)) * curtain * rays * uSkyP2.y * 1.2;
  }
  // Sonnen- bzw. Mondscheibe
  float rad = 0.0185 * uSkyP.z * (1.0 + uSkyP.w * 0.6);
  float ca = acos(clamp(sd, -1.0, 1.0));
  float disc = smoothstep(rad, rad * 0.82, ca);
  if (uSkyP.w > 0.5) {
    vec3 tu = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.001)));
    vec3 tv = cross(tu, uSunDir);
    vec2 mp = vec2(dot(dir, tu), dot(dir, tv)) / rad;
    float cr = vnoise(mp * 3.0 + 2.0) * 0.6 + vnoise(mp * 7.0) * 0.4;
    vec3 moon = vec3(1.05, 1.08, 1.15) * (1.1 - cr * 0.45) * (0.9 + 0.25 * clamp(-mp.x * 0.5 + 0.5, 0.0, 1.0));
    c = mix(c, moon * 1.6, disc);
    c += vec3(0.6, 0.7, 0.9) * pow(sdp, 220.0) * 0.6;
  } else {
    c += uSunCol * (disc * 7.0 * sunVis + pow(sdp, 900.0) * 3.0 * sunVis);
  }
  // Wolken: zwei Schichten, sonnenbeschienen mit Silberrand
  if (uSkyP.x > 0.0 && y > 0.0) {
    float fade = smoothstep(0.015, 0.2, y);
    vec2 cp = dir.xz / (y + 0.07) * 0.75 + vec2(uSkyP.y * 0.9, uSkyP.y * 0.35);
    cp += vec2(vnoise(cp * 0.6 + 3.1), vnoise(cp * 0.6 + 8.7)) * 0.7;
    float n1 = fbm(cp, oct);
    float thr = mix(0.74, 0.3, uSkyP.x);
    float dens = smoothstep(thr, thr + 0.17, n1);
    if (dens > 0.0) {
      float n2 = fbm(cp + uSunDir.xz * 0.16, oct - 1);
      float lit = clamp(0.6 + (n1 - n2) * 4.5, 0.0, 1.0);
      vec3 dark = mix(zen, uHorizon, 0.5) * 0.8 + uCloudCol * 0.14;
      vec3 bright = uCloudCol * (0.75 + 0.5 * uSunCol * sunVis);
      vec3 cc = mix(dark, bright, lit);
      float edge = (1.0 - dens) * dens * 4.0;
      cc += uSunCol * (edge * pow(sdp, 6.0) * 0.9 * sunVis);
      cc = mix(cc, uHorizon, (1.0 - fade) * 0.6);
      c = mix(c, cc, dens * fade * 0.96);
    }
    // feine Federwolken in großer Höhe
    vec2 hp = dir.xz / (y + 0.2) * vec2(0.35, 1.4) + vec2(uSkyP.y * 0.5, 0.0);
    float ci = smoothstep(0.55, 0.9, fbm(hp, oct - 1));
    c += (uCloudCol * 0.6 + uSunCol * 0.12 * sunVis) * ci * 0.22 * uSkyP.x * fade;
  }
  // Ferne Bergketten am Horizont (zwei Lagen mit Luftperspektive)
  if (uSkyP2.x > 0.0 && y < 0.2) {
    vec2 az = normalize(dir.xz + 1e-5);
    vec2 sxz = normalize(uSunDir.xz + 1e-5);
    float h1 = 0.012 + 0.085 * ridge(az * 2.2, 3.0) * uSkyP2.x;
    float h2 = -0.005 + 0.055 * ridge(az * 4.3 + 9.0, 11.0) * uSkyP2.x;
    vec2 az2 = normalize(az + vec2(-az.y, az.x) * 0.02);
    float s1 = (0.085 * ridge(az2 * 2.2, 3.0) - (h1 - 0.012)) * 40.0 * dot(vec2(-az.y, az.x), sxz);
    vec3 m1 = mix(uMtnCol, uHorizon, 0.32) * (0.95 + clamp(s1, -0.15, 0.25));
    vec3 m2 = uMtnCol * (0.78 + clamp(s1 * 0.5, -0.1, 0.14));
    float snow = smoothstep(0.075, 0.095, h1) * smoothstep(h1 - 0.012, h1 - 0.002, y) * uSkyP2.x;
    m1 = mix(m1, uHorizon * 1.15 + 0.05, snow * 0.7);
    float e1 = smoothstep(h1 + 0.0015, h1 - 0.0015, y);
    float e2 = smoothstep(h2 + 0.0015, h2 - 0.0015, y);
    c = mix(c, mix(m1, uFogCol, smoothstep(h1, -0.03, y) * 0.45), e1);
    c = mix(c, mix(m2, uFogCol, smoothstep(h2, -0.03, y) * 0.35), e2);
  }
  // unter dem Horizont: Nebel
  c = mix(uFogCol, c, smoothstep(-0.22, 0.03, y));
  c += (hash12(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.004;
  o = vec4(max(c, 0.0), 1.0);
}`,
  },
  // ---------- Nachbearbeitung ----------
  bright: {
    vs: null,
    fs: `#version 300 es
precision highp float;
in vec2 vUV; uniform sampler2D uTex; uniform float uThreshold;
out vec4 o;
void main() {
  vec2 ts = 1.0 / vec2(textureSize(uTex, 0));
  vec3 c = texture(uTex, vUV + ts * vec2(-0.5, -0.5)).rgb + texture(uTex, vUV + ts * vec2(0.5, -0.5)).rgb
         + texture(uTex, vUV + ts * vec2(-0.5, 0.5)).rgb + texture(uTex, vUV + ts * vec2(0.5, 0.5)).rgb;
  c = min(c * 0.25, vec3(40.0));
  float l = max(max(c.r, c.g), c.b);
  float knee = uThreshold * 0.5;
  float soft = clamp(l - uThreshold + knee, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee + 1e-4);
  float k = max(soft, l - uThreshold) / max(l, 1e-4);
  o = vec4(c * k, 1.0);
}`,
  },
  blur: {
    vs: null,
    fs: `#version 300 es
precision highp float;
in vec2 vUV; uniform sampler2D uTex; uniform vec2 uDir;
out vec4 o;
void main() {
  vec2 ts = uDir / vec2(textureSize(uTex, 0));
  vec3 c = texture(uTex, vUV).rgb * 0.227027;
  c += (texture(uTex, vUV + ts * 1.384615).rgb + texture(uTex, vUV - ts * 1.384615).rgb) * 0.316216;
  c += (texture(uTex, vUV + ts * 3.230769).rgb + texture(uTex, vUV - ts * 3.230769).rgb) * 0.070270;
  o = vec4(c, 1.0);
}`,
  },
  // Lichtstrahlen (Bildschirmraum): radiale Abtastung des Himmels Richtung Sonne, Viertelauflösung
  rays: {
    vs: null,
    fs: `#version 300 es
precision highp float;
in vec2 vUV;
uniform highp sampler2D uDepthTex;
uniform vec2 uSunUV;
uniform vec4 uRayP; // x Stärke, y Abklingen, z Länge, w Seitenverhältnis
out vec4 o;
${GLSL_COMMON}
void main() {
  vec2 d = uSunUV - vUV;
  vec2 st = d * uRayP.z / 26.0;
  vec2 uv = vUV + st * ign(gl_FragCoord.xy);
  float w = 1.0, acc = 0.0;
  for (int i = 0; i < 26; i++) {
    float m = step(0.99999, texture(uDepthTex, uv).r);
    vec2 q = (uv - uSunUV) * vec2(uRayP.w, 1.0);
    acc += m * w * (1.0 / (1.0 + dot(q, q) * 18.0));
    w *= uRayP.y; uv += st;
  }
  acc /= 26.0;
  vec2 dl = d * vec2(uRayP.w, 1.0);
  o = vec4(vec3(acc * uRayP.x / (1.0 + dot(dl, dl) * 3.0)), 1.0);
}`,
  },
  // Umgebungsverdeckung im Bildschirmraum (Stufe 2): halbe Auflösung, Spiralabtastung, Ausgabe AO + lineare Tiefe
  ssao: {
    vs: null,
    fs: `#version 300 es
precision highp float;
in vec2 vUV;
uniform highp sampler2D uDepthTex;
uniform vec4 uProjP;  // x 1/P00, y 1/P11, z nah, w fern
uniform vec4 uAoP;    // x Radius (m), y Stärke, z Abtastungen, w Ausblend-Entfernung
out vec4 o;
${GLSL_COMMON}
float linZ(float d) { float z = d * 2.0 - 1.0; return 2.0 * uProjP.z * uProjP.w / (uProjP.w + uProjP.z - z * (uProjP.w - uProjP.z)); }
vec3 vpos(vec2 uv) { float z = linZ(texture(uDepthTex, uv).r); return vec3((uv * 2.0 - 1.0) * uProjP.xy * z, z); }
void main() {
  float d0 = texture(uDepthTex, vUV).r;
  if (d0 >= 0.99999) { o = vec4(1.0, 1.0, 0.0, 1.0); return; }
  vec3 P = vpos(vUV);
  vec2 ts = 2.0 / vec2(textureSize(uDepthTex, 0));
  vec3 px = vpos(vUV + vec2(ts.x, 0.0)), nx = vpos(vUV - vec2(ts.x, 0.0));
  vec3 py = vpos(vUV + vec2(0.0, ts.y)), ny = vpos(vUV - vec2(0.0, ts.y));
  vec3 dx = abs(px.z - P.z) < abs(P.z - nx.z) ? px - P : P - nx;
  vec3 dy = abs(py.z - P.z) < abs(P.z - ny.z) ? py - P : P - ny;
  vec3 N = normalize(cross(dx, dy));
  if (dot(N, P) > 0.0) N = -N;
  float rad = uAoP.x;
  vec2 ruv = 0.5 / uProjP.xy * rad / P.z;
  float rot = ign(gl_FragCoord.xy) * 6.2831853;
  int n = int(uAoP.z);
  float acc = 0.0;
  for (int i = 0; i < 16; i++) {
    if (i >= n) break;
    float fi = (float(i) + 0.5) / float(n);
    float an = rot + float(i) * 2.39996;
    vec2 off = vec2(cos(an), sin(an)) * sqrt(fi) * ruv;
    vec3 V = vpos(vUV + off) - P;
    float vl = length(V);
    float occ = max(dot(V, N) / max(vl, 1e-3) - 0.08, 0.0);
    acc += occ * smoothstep(rad * 2.2, rad * 0.6, vl);
  }
  float ao = clamp(1.0 - uAoP.y * acc / float(n) * 1.6, 0.0, 1.0);
  ao = mix(ao, 1.0, smoothstep(uAoP.w * 0.6, uAoP.w, P.z));
  o = vec4(ao, P.z / uProjP.w, 0.0, 1.0);
}`,
  },
  aoBlur: {
    vs: null,
    fs: `#version 300 es
precision highp float;
in vec2 vUV; uniform sampler2D uTex; uniform vec2 uDir;
out vec4 o;
void main() {
  vec2 ts = uDir / vec2(textureSize(uTex, 0));
  vec2 c = texture(uTex, vUV).rg;
  float sum = c.r, wsum = 1.0;
  for (int i = -3; i <= 3; i++) {
    if (i == 0) continue;
    vec2 s = texture(uTex, vUV + ts * float(i)).rg;
    float dz = abs(s.g - c.g) / max(c.g, 1e-4);
    float w = max(0.0, 1.0 - dz * 12.0) * exp(-float(i * i) * 0.18);
    sum += s.r * w; wsum += w;
  }
  o = vec4(sum / wsum, c.g, 0.0, 1.0);
}`,
  },
  // AO multiplikativ auf die Szene (Mischung DST_COLOR * src)
  aoApply: {
    vs: null,
    fs: `#version 300 es
precision mediump float;
in vec2 vUV; uniform sampler2D uTex;
out vec4 o;
void main() { float a = texture(uTex, vUV).r; o = vec4(vec3(a), 1.0); }`,
  },
  composite: {
    vs: null,
    fs: `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uScene; uniform sampler2D uB1; uniform sampler2D uB2; uniform sampler2D uB3; uniform sampler2D uB4;
uniform sampler2D uRays; uniform sampler2D uDof; uniform highp sampler2D uDepthTex;
uniform float uBloom; uniform float uExposure; uniform float uSat; uniform float uVignette;
uniform vec3 uTint; uniform float uHurt; uniform float uGray; uniform float uFlash; uniform float uPaint;
uniform float uTime; uniform float uHdr;
uniform vec4 uFx;      // x Schärfe, y Farbsaum, z Körnung, w Strahlen an
uniform vec3 uRayCol;
uniform vec4 uDofP;    // x an, y Fokus (m), z Bereich (m), w Stärke
uniform vec2 uCamNF;
uniform vec4 uBloomW;  // Gewichte der 4 Bloom-Stufen
uniform vec4 uGrade;   // x Kontrast, y Sättigung, z Teiltonung, w Lebendigkeit
uniform vec3 uLift; uniform vec3 uGain; uniform vec3 uShTint; uniform vec3 uHiTint;
out vec4 o;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 sampleScene(vec2 uv) { return texture(uScene, uv).rgb; }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 kuwahara(vec2 uv) {
  vec2 ts = 1.0 / vec2(textureSize(uScene, 0));
  const int R = 4;
  vec3 m[4]; vec3 s[4];
  for (int k = 0; k < 4; k++) { m[k] = vec3(0.0); s[k] = vec3(0.0); }
  for (int j = -R; j <= 0; j++) for (int i = -R; i <= 0; i++) {
    vec3 c; c = sampleScene(uv + vec2(i, j) * ts * 1.6); m[0] += c; s[0] += c * c;
    c = sampleScene(uv + vec2(-i, j) * ts * 1.6); m[1] += c; s[1] += c * c;
    c = sampleScene(uv + vec2(i, -j) * ts * 1.6); m[2] += c; s[2] += c * c;
    c = sampleScene(uv + vec2(-i, -j) * ts * 1.6); m[3] += c; s[3] += c * c;
  }
  float n = float((R + 1) * (R + 1));
  float best = 1e9; vec3 res = vec3(0.0);
  for (int k = 0; k < 4; k++) {
    vec3 mm = m[k] / n; vec3 ss = abs(s[k] / n - mm * mm);
    float sig = ss.r + ss.g + ss.b;
    if (sig < best) { best = sig; res = mm; }
  }
  return res;
}
void main() {
  vec2 q = vUV - 0.5;
  vec3 c;
  if (uPaint > 0.5) c = kuwahara(vUV);
  else {
    c = sampleScene(vUV);
    if (uFx.y > 0.0) {
      vec2 off = q * uFx.y * 0.035;
      c.r = sampleScene(vUV - off).r; c.b = sampleScene(vUV + off).b;
    }
    if (uFx.x > 0.0) {
      vec2 ts = 1.0 / vec2(textureSize(uScene, 0));
      vec3 nb = sampleScene(vUV + vec2(ts.x, 0.0)) + sampleScene(vUV - vec2(ts.x, 0.0)) + sampleScene(vUV + vec2(0.0, ts.y)) + sampleScene(vUV - vec2(0.0, ts.y));
      c = max(c + (c - nb * 0.25) * uFx.x, vec3(0.0));
    }
  }
  if (uDofP.x > 0.5) {
    float d = texture(uDepthTex, vUV).r * 2.0 - 1.0;
    float z = 2.0 * uCamNF.x * uCamNF.y / (uCamNF.y + uCamNF.x - d * (uCamNF.y - uCamNF.x));
    float coc = clamp((abs(z - uDofP.y) - uDofP.z * 0.3) / max(uDofP.z, 0.01), 0.0, 1.0) * uDofP.w;
    c = mix(c, texture(uDof, vUV).rgb, coc);
  }
  vec3 bl = texture(uB1, vUV).rgb * uBloomW.x + texture(uB2, vUV).rgb * uBloomW.y + texture(uB3, vUV).rgb * uBloomW.z;
  if (uBloomW.w > 0.0) bl += texture(uB4, vUV).rgb * uBloomW.w;
  c += bl * uBloom;
  if (uFx.w > 0.5) c += texture(uRays, vUV).r * uRayCol;
  c *= uExposure * uTint;
  c = uHdr > 0.5 ? aces(c) : clamp(c, 0.0, 1.0);
  c = pow(c, vec3(1.0 / 2.2));
  // Farbgradierung: Teiltonung (Schatten kühl, Lichter warm), S-Kurve, Lift/Gain, Sättigung + Lebendigkeit
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c += uShTint * ((1.0 - smoothstep(0.0, 0.55, l)) * uGrade.z) + uHiTint * (smoothstep(0.45, 1.0, l) * uGrade.z);
  c = clamp(c, 0.0, 1.0);
  c = mix(c, c * c * (3.0 - 2.0 * c), uGrade.x);
  c = c * uGain + uLift * (1.0 - c);
  l = dot(c, vec3(0.299, 0.587, 0.114));
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  float vib = 1.0 + uGrade.w * (1.0 - (mx - mn));
  c = mix(vec3(l), c, uSat * uGrade.y * vib * (1.0 - uGray));
  vec2 vq = q * vec2(1.0 + uHurt * 0.3, 1.0);
  float vig = 1.0 - dot(vq, vq) * (uVignette + uHurt * 0.6);
  c *= clamp(vig, 0.0, 1.0);
  float edge = smoothstep(0.25, 0.75, length(q) * 1.4);
  c = mix(c, vec3(0.75, 0.05, 0.05), edge * uHurt);
  c = mix(c, vec3(1.0), uFlash);
  if (uPaint > 0.5) { c = mix(c, c * vec3(1.05, 0.98, 0.9), 0.5); float g = fract(sin(dot(floor(vUV * 600.0), vec2(12.9898, 78.233))) * 43758.5453); c *= 0.96 + g * 0.06; }
  c += (hash12(gl_FragCoord.xy + fract(uTime * 7.31) * 113.0) - 0.5) * uFx.z;
  o = vec4(c, 1.0);
}`,
  },
  copy: {
    vs: null,
    fs: `#version 300 es
precision mediump float;
in vec2 vUV; uniform sampler2D uTex; out vec4 o;
void main() { o = texture(uTex, vUV); }`,
  },
};
const FULLSCREEN_VS = `#version 300 es
layout(location=0) in vec2 aPos;
out vec2 vUV;
void main() { vUV = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

class GLProgram {
  constructor(gl, vsSrc, fsSrc, name) {
    this.gl = gl; this.name = name;
    const vs = this.compile(gl.VERTEX_SHADER, vsSrc);
    const fs = this.compile(gl.FRAGMENT_SHADER, fsSrc);
    const p = gl.createProgram();
    gl.attachShader(p, vs); gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Shader-Link ${name}: ${gl.getProgramInfoLog(p)}`);
    this.p = p; this.u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      const nm = info.name.replace(/\[0\]$/, '');
      this.u[nm] = gl.getUniformLocation(p, info.name);
    }
  }
  compile(type, src) {
    const gl = this.gl, s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      throw new Error(`Shader ${this.name} (${type === gl.VERTEX_SHADER ? 'VS' : 'FS'}): ${log}`);
    }
    return s;
  }
  use() { this.gl.useProgram(this.p); return this; }
  f1(n, v) { const l = this.u[n]; if (l) this.gl.uniform1f(l, v); }
  i1(n, v) { const l = this.u[n]; if (l) this.gl.uniform1i(l, v); }
  v2(n, a, b) { const l = this.u[n]; if (l) this.gl.uniform2f(l, a, b); }
  v3(n, v) { const l = this.u[n]; if (l) this.gl.uniform3f(l, v[0], v[1], v[2]); }
  v4(n, a, b, c, d) { const l = this.u[n]; if (l) this.gl.uniform4f(l, a, b, c, d); }
  v3a(n, arr) { const l = this.u[n]; if (l) this.gl.uniform3fv(l, arr); }
  v4a(n, arr) { const l = this.u[n]; if (l) this.gl.uniform4fv(l, arr); }
  m4(n, m) { const l = this.u[n]; if (l) this.gl.uniformMatrix4fv(l, false, m); }
}

// Render-Ziel mit Farbtextur (optional Tiefe)
function makeTarget(gl, w, h, { float = false, depth = false, filter = null } = {}) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  const f = filter || gl.LINEAR;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  let rb = null;
  if (depth) {
    rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
  }
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { tex, fb, rb, w, h, ok };
}
// Reines Tiefen-Ziel (Tiefentextur, für Kopien der Szenentiefe: Wasser, weiche Partikel, AO, Strahlen, Tiefenunschärfe)
function makeDepthTarget(gl, w, h) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { tex, fb, rb: null, w, h, ok };
}
function freeTarget(gl, t) {
  if (!t) return;
  gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); if (t.rb) gl.deleteRenderbuffer(t.rb);
  if (t.msfb) gl.deleteFramebuffer(t.msfb); if (t.msrb) gl.deleteRenderbuffer(t.msrb); if (t.msdb) gl.deleteRenderbuffer(t.msdb);
}
