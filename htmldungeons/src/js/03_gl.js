// WebGL2-Grundlagen: Shader-Quellen, Programme, Framebuffer. Eigener Code, keine Bibliothek.

const GLSL_LIGHT = `
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyCol;
uniform vec3 uGroundCol;
uniform vec3 uFogCol;
uniform float uFogDen;
uniform float uFogHeight;
uniform vec3 uCamPos;
uniform mat4 uShadowMat;
uniform highp sampler2DShadow uShadow;
uniform float uShadowOn;
uniform vec4 uLightPos[16];
uniform vec4 uLightCol[16];
uniform int uLightN;
uniform float uTime;

float shadowAt(vec3 wp, vec3 n) {
  vec4 sp = uShadowMat * vec4(wp + n * 0.06, 1.0);
  vec3 p = sp.xyz / sp.w * 0.5 + 0.5;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
  vec2 ts = 1.0 / vec2(textureSize(uShadow, 0));
  float s = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) s += texture(uShadow, vec3(p.xy + vec2(x, y) * ts * 1.2, p.z - 0.0012));
  return s / 9.0;
}

vec3 shade(vec3 albedo, vec3 n, vec3 wp, float ao, float emis) {
  float ndl = max(dot(n, uSunDir), 0.0);
  float sh = uShadowOn > 0.5 ? shadowAt(wp, n) : 1.0;
  vec3 hemi = mix(uGroundCol, uSkyCol, n.y * 0.5 + 0.5);
  vec3 light = hemi * ao + uSunCol * ndl * sh * (0.55 + 0.45 * ao);
  for (int i = 0; i < 16; i++) {
    if (i >= uLightN) break;
    vec3 d = uLightPos[i].xyz - wp;
    float dist = length(d);
    float att = clamp(1.0 - dist / uLightPos[i].w, 0.0, 1.0);
    att *= att;
    light += uLightCol[i].rgb * att * (max(dot(n, d / max(dist, 0.001)), 0.0) * 0.75 + 0.25) * ao;
  }
  return albedo * light + albedo * emis * 2.2;
}

vec3 applyFog(vec3 col, vec3 wp) {
  float d = length(wp - uCamPos);
  float f = 1.0 - exp(-pow(d * uFogDen, 2.0));
  float hf = clamp((uFogHeight - wp.y) * 0.08, 0.0, 0.6) * clamp(d * 0.02, 0.0, 1.0);
  return mix(col, uFogCol, clamp(max(f, hf), 0.0, 1.0));
}

float bayer4(vec2 p) {
  int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0));
  int idx = x + y * 4;
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return (m[idx] + 0.5) / 16.0;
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
  float em = vEm;
  if (em > 0.0) em *= 0.85 + 0.15 * sin(uTime * 2.0 + vWP.x * 0.7 + vWP.z * 0.5);
  vec3 f = fract(vWP + 0.0001);
  vec2 uv = abs(n.y) > 0.5 ? vec2(f.x, f.z) : (abs(n.x) > 0.5 ? vec2(f.z, 1.0 - f.y) : vec2(f.x, 1.0 - f.y));
  if (n.x < -0.5 || n.z > 0.5) uv.x = 1.0 - uv.x;
  vec3 t = texture(uTex, vec3(uv, vLayer)).rgb;
  vec3 alb = t * t * vCol;
  vec3 c = shade(alb, n, vWP, vAO, em);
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
  if (vMat > -0.5) { vec3 t = texture(uTex, vec3(vUV, vMat)).rgb; alb *= t * t * 2.6; }
  vec3 c = shade(alb, n, vWP, vAO, vEm);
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
out vec4 outCol;
void main() {
  if (vExt.y < 0.999 && vExt.y < bayer4(gl_FragCoord.xy)) discard;
  vec3 n = normalize(vN);
  if (!gl_FrontFacing && dot(n, uCamPos - vWP) < 0.0) n = -n;
  vec3 alb = vCol;
  if (vMat > -0.5) { vec3 t = texture(uTex, vec3(vUV, vMat)).rgb; alb *= t * t * 2.6; }
  float em = vEm;
  if (em > 0.0) em *= 0.9 + 0.1 * sin(uTime * 2.3 + vWP.x * 0.9 + vWP.y * 0.6);
  vec3 c = shade(alb, n, vWP, vAO, em);
  vec3 v = normalize(uCamPos - vWP);
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  c += uSkyCol * alb * rim * 0.35 * vAO;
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
  p.y += sin(uTime * 1.6 + p.x * 0.9 + p.z * 0.6) * 0.04;
  vWP = p; vCol = vec4(pow(aCol.rgb, vec3(2.2)), aCol.a);
  gl_Position = uViewProj * vec4(p, 1.0);
}`,
    fs: `#version 300 es
precision highp float;
${GLSL_LIGHT}
in vec3 vWP; in vec4 vCol;
out vec4 outCol;
void main() {
  float t = uTime;
  vec3 n = normalize(vec3(sin(vWP.x * 1.7 + t * 1.3) * 0.08 + sin(vWP.z * 2.3 - t) * 0.05, 1.0, cos(vWP.z * 1.9 + t * 1.1) * 0.08));
  vec3 v = normalize(uCamPos - vWP);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  vec3 h = normalize(uSunDir + v);
  float spec = pow(max(dot(n, h), 0.0), 80.0) * 2.0;
  float sh = uShadowOn > 0.5 ? shadowAt(vWP, n) : 1.0;
  vec3 base = vCol.rgb * (uSkyCol * 0.6 + uSunCol * 0.5 * sh);
  vec3 c = mix(base, uSkyCol * 1.2, fres * 0.6) + uSunCol * spec * sh;
  float glow = vCol.a < 0.5 ? 0.0 : 0.0;
  float caust = sin(vWP.x * 3.0 + t * 2.0) * sin(vWP.z * 3.0 - t * 1.7);
  c += vCol.rgb * smoothstep(0.6, 1.0, caust) * 0.3;
  outCol = vec4(applyFog(c, vWP), clamp(0.62 + fres * 0.3, 0.0, 0.92));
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
out vec2 vUV; out vec4 vCol; out float vShape;
void main() {
  float c = cos(iExt.y), s = sin(iExt.y);
  vec2 q = vec2(aCorner.x * c - aCorner.y * s, aCorner.x * s + aCorner.y * c);
  vec3 p = iPos.xyz + (uCamRight * q.x + uCamUp * q.y) * iPos.w;
  vUV = aCorner; vCol = iCol; vShape = iExt.x;
  gl_Position = uViewProj * vec4(p, 1.0);
}`,
    fs: `#version 300 es
precision mediump float;
in vec2 vUV; in vec4 vCol; in float vShape;
out vec4 o;
void main() {
  float a = 1.0;
  if (vShape > 0.5 && vShape < 1.5) { float d = length(vUV); a = smoothstep(1.0, 0.0, d); a *= a; }
  else if (vShape > 1.5) { float d = length(vUV); a = smoothstep(1.0, 0.6, d) * smoothstep(0.3, 0.75, d); }
  else { vec2 e = abs(vUV); a = step(max(e.x, e.y), 0.85); }
  o = vec4(vCol.rgb * vCol.a * a, vCol.a * a);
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
  if (t < 0.5) { a = smoothstep(1.0, 0.2, d) * 0.55; }                       // Schatten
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
  o = vec4(vCol.rgb * vCol.a * a, vCol.a * a * (t < 0.5 ? 1.0 : 1.0));
}`,
  },
  sky: {
    vs: `#version 300 es
layout(location=0) in vec2 aPos;
out vec2 vP;
void main() { vP = aPos; gl_Position = vec4(aPos, 0.9999, 1.0); }`,
    fs: `#version 300 es
precision highp float;
in vec2 vP;
uniform mat4 uInvViewProj;
uniform vec3 uSunDir; uniform vec3 uSunCol;
uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uFogCol;
uniform float uStars; uniform float uTime;
out vec4 o;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec4 a = uInvViewProj * vec4(vP, -1.0, 1.0);
  vec4 b = uInvViewProj * vec4(vP, 1.0, 1.0);
  vec3 dir = normalize(b.xyz / b.w - a.xyz / a.w);
  float y = dir.y;
  vec3 c = mix(uHorizon, uZenith, smoothstep(-0.05, 0.6, y));
  c = mix(uFogCol, c, smoothstep(-0.25, 0.08, y));
  float sd = max(dot(dir, uSunDir), 0.0);
  c += uSunCol * (pow(sd, 400.0) * 6.0 + pow(sd, 12.0) * 0.25);
  // Wolkenbänder
  vec2 cp = dir.xz / max(y + 0.15, 0.05) * 1.5 + vec2(uTime * 0.01, 0.0);
  float cl = sin(cp.x * 1.3 + sin(cp.y * 0.7)) * sin(cp.y * 1.1 + cp.x * 0.3);
  c = mix(c, uHorizon * 1.15 + uSunCol * 0.1, smoothstep(0.55, 0.95, cl) * smoothstep(0.0, 0.3, y) * 0.35 * (1.0 - uStars));
  if (uStars > 0.0 && y > 0.0) {
    vec2 g = floor(dir.xz / (y + 0.3) * 120.0);
    float s = step(0.996, h21(g)) * (0.5 + 0.5 * sin(uTime * 2.0 + h21(g + 3.0) * 30.0));
    c += vec3(s) * uStars * smoothstep(0.0, 0.3, y);
  }
  o = vec4(c, 1.0);
}`,
  },
  // Postprocessing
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
  c *= 0.25;
  float l = max(max(c.r, c.g), c.b);
  float k = clamp((l - uThreshold) / max(l, 0.001), 0.0, 1.0);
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
  composite: {
    vs: null,
    fs: `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uScene; uniform sampler2D uB1; uniform sampler2D uB2; uniform sampler2D uB3;
uniform float uBloom; uniform float uExposure; uniform float uSat; uniform float uVignette;
uniform vec3 uTint; uniform float uHurt; uniform float uGray; uniform float uFlash; uniform float uPaint;
uniform float uTime; uniform float uHdr;
out vec4 o;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 sampleScene(vec2 uv) { return texture(uScene, uv).rgb; }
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
  vec3 c = uPaint > 0.5 ? kuwahara(vUV) : sampleScene(vUV);
  vec3 bl = texture(uB1, vUV).rgb * 0.5 + texture(uB2, vUV).rgb * 0.8 + texture(uB3, vUV).rgb * 1.1;
  c += bl * uBloom;
  c *= uExposure * uTint;
  c = uHdr > 0.5 ? aces(c) : clamp(c, 0.0, 1.0);
  c = pow(c, vec3(1.0 / 2.2));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat * (1.0 - uGray));
  vec2 q = vUV - 0.5;
  float vig = 1.0 - dot(q, q) * uVignette;
  c *= vig;
  float edge = smoothstep(0.25, 0.75, length(q) * 1.4);
  c = mix(c, vec3(0.75, 0.05, 0.05), edge * uHurt);
  c = mix(c, vec3(1.0), uFlash);
  if (uPaint > 0.5) { c = mix(c, c * vec3(1.05, 0.98, 0.9), 0.5); float g = fract(sin(dot(floor(vUV * 600.0), vec2(12.9898, 78.233))) * 43758.5453); c *= 0.96 + g * 0.06; }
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
function freeTarget(gl, t) {
  if (!t) return;
  gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); if (t.rb) gl.deleteRenderbuffer(t.rb);
  if (t.msfb) gl.deleteFramebuffer(t.msfb); if (t.msrb) gl.deleteRenderbuffer(t.msrb); if (t.msdb) gl.deleteRenderbuffer(t.msdb);
}
