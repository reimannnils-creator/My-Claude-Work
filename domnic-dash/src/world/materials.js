// Geteilte Materialien der Welt (DashGL). Biegung übernimmt die Engine.
import * as E from '../engine/index.js';

/** Gemeinsame Uniform-Objekte (werden von world.update gesetzt) */
export const U = {
  uScroll: { value: 0 },      // gelaufene Distanz (für Boden-/Partikel-Muster)
  uGlowMul: { value: 1 },     // globale Leuchtkraft (z. B. Nacht-Zonen stärker)
};

const PROP_VERTEX_HEAD = /* glsl */`
attribute float aGlow;
attribute float aSway;
varying float vGlow;
`;
const PROP_VERTEX = /* glsl */`
vGlow = aGlow;
{
#ifdef INSTANCED
  vec3 ip = instanceMatrix[3].xyz;
#else
  vec3 ip = vec3(0.0);
#endif
  float ph = ip.x * 0.131 + ip.z * 0.071;
  if (uSpin > 0.0) {
    float sg = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453) > 0.5 ? 1.0 : -1.0;
    float an = uTime * uSpin * sg;
    float cs = cos(an), sn = sin(an);
    pos.xy = vec2(cs * pos.x - sn * pos.y, sn * pos.x + cs * pos.y);
    nrm.xy = vec2(cs * nrm.x - sn * nrm.y, sn * nrm.x + cs * nrm.y);
  }
  if (aSway > 0.0) {
    float w = sin(uTime * 1.35 + ph) * 0.65 + sin(uTime * 2.9 + ph * 1.7) * 0.22;
    pos.x += aSway * w;
    pos.z += aSway * cos(uTime * 1.1 + ph * 1.3) * 0.35;
  }
  if (uBob > 0.0) pos.y += sin(uTime * uBobSpeed + ph * 3.0) * uBob;
}
`;

/**
 * Deko-Material: Vertex-Farben, per-Vertex-Leuchten (aGlow), Wind (aSway),
 * optional Schweben (bob) und Drehung um lokale Z-Achse (spin) – alles im Shader.
 */
export function propMaterial({
  roughness = 0.85, metalness = 0, flat = false, glow = 1, bob = 0, bobSpeed = 0.7, spin = 0,
  side = 'front', envIntensity = 1, transparent = false, opacity = 1, rim = null, clearcoat = 0, sheen = 0, color = 0xffffff,
} = {}) {
  return new E.LitMaterial({
    color, roughness, metalness, flatShading: flat, side, envIntensity, transparent, opacity,
    vertexColors: true, rim: rim || undefined, clearcoat, sheen, depthWrite: !transparent,
    hooks: {
      uniforms: {
        uGlow: { value: glow }, uGlowMul: U.uGlowMul, uBob: { value: bob }, uBobSpeed: { value: bobSpeed }, uSpin: { value: spin },
      },
      vertexHead: PROP_VERTEX_HEAD,
      vertex: PROP_VERTEX,
      fragmentHead: 'varying float vGlow;\n',
      fragment: 'emissive += albedo * vGlow * uGlow * uGlowMul;\n',
    },
  });
}

/** Leuchtendes, unbeleuchtetes Material (Halos, Streifen); intensity > 1 → Bloom. */
export function glowMaterial(color, intensity = 2, { additive = true, opacity = 1, side = 'front', depthWrite = false, vertexColors = false } = {}) {
  return new E.UnlitMaterial({
    color, intensity, transparent: additive || opacity < 1, opacity, blending: additive ? 'additive' : 'normal',
    depthWrite, side, vertexColors,
  });
}

/** Eigene GLSL-Rauschfunktionen (Präfix dd_, kollidiert nicht mit Engine-Helfern) */
export const NOISE_GLSL = /* glsl */`
float dd_h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float dd_h13(vec3 p3){ p3 = fract(p3 * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
vec2 dd_h22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float dd_noise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(dd_h12(i), dd_h12(i + vec2(1.0, 0.0)), u.x), mix(dd_h12(i + vec2(0.0, 1.0)), dd_h12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float dd_fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * dd_noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
float dd_fbm3o(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { s += a * dd_noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s / 0.875; }
vec2 dd_voronoi(vec2 p){
  vec2 n = floor(p); vec2 f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 o = dd_h22(n + g);
    vec2 r = g + o - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return sqrt(vec2(d1, d2));
}
`;
