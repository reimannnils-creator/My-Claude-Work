// Shell-Materialien der Kugel: E.LitMaterial + prozeduraler Oberflächen-Hook pro Skin.
// Muster liegen im Objektraum der (rollenden) Hülle. Bei schneller Rotation werden mehrere
// Rotations-Samples gemittelt (Bewegungsunschärfe entlang der Rollrichtung).
// Normalen: Höhenfunktion des Skins (ddHeight) per Differenzen im Objektraum, optional Facetten (nObj).
import * as E from '../../engine/index.js';
import { GLSL_LIB } from './glsl.js';

// Global geteilte Uniform-Objekte (alle Kugel-Materialien lesen dieselben Werte)
export const U = {
  time: { value: 0 },
  blur: { value: 0 },      // Rotationswinkel (rad), über den gemittelt wird
  blurN: { value: 1 },     // Anzahl Samples (1..5)
  hurt: { value: 0 },      // Treffer-Blitz 0..1
  glow: { value: 1 },      // Emissive-Verstärkung (Dash etc.)
};

// Vertex: Spalten der Normalenmatrix (Kofaktoren der Modellmatrix) + Pixelmaß der Kamera.
// Achtung: läuft auch im Schatten-Tiefenshader (dort fehlen LIT und projectionMatrix).
export const BALL_VERT_HEAD = /* glsl */ `
varying vec3 vBN0;
varying vec3 vBN1;
varying vec3 vBN2;
varying float vBPx;
#ifndef LIT
uniform mat4 projectionMatrix;
#endif
`;
export const BALL_VERT = /* glsl */ `
{
  vec3 m0 = modelMatrix[0].xyz, m1 = modelMatrix[1].xyz, m2 = modelMatrix[2].xyz;
  float det = dot(m0, cross(m1, m2));
  float inv = 1.0 / (abs(det) > 1e-12 ? det : 1e-12);
  vBN0 = cross(m1, m2) * inv;
  vBN1 = cross(m2, m0) * inv;
  vBN2 = cross(m0, m1) * inv;
  vBPx = 2.0 / max(abs(projectionMatrix[1][1]), 1e-3);
}
`;
export const BALL_FRAG_DECL = /* glsl */ `
varying vec3 vBN0;
varying vec3 vBN1;
varying vec3 vBN2;
varying float vBPx;
uniform vec2 uResolution;
// Objektraum -> Welt (Normalen) bzw. Welt -> Objektraum (Richtungen)
vec3 ddToWorldN(vec3 n) { return normalize(vBN0 * n.x + vBN1 * n.y + vBN2 * n.z); }
vec3 ddToObjDir(vec3 d) { return normalize(vec3(dot(vBN0, d), dot(vBN1, d), dot(vBN2, d))); }
// Größe eines Bildschirmpixels in Objekt-Einheiten
float ddPixelObj() { return length(vViewDir) * vBPx / max(uResolution.y, 1.0) * length(vBN0); }
// Tangentialbasis auf der Einheitskugel
void ddTangents(vec3 p, out vec3 t1, out vec3 t2) {
  t1 = normalize(cross(p, abs(p.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  t2 = cross(p, t1);
}
`;

const FRAG_DECL = /* glsl */ `
struct DDSurf { vec3 albedo; float rough; float metal; vec3 emissive; vec3 nObj; float nMix; };
struct DDCtx { vec3 p; vec3 rd; float fres; float px; };
DDSurf ddSurfDefault() { return DDSurf(vec3(0.5), 0.5, 0.0, vec3(0.0), vec3(0.0), 0.0); }
`;

const FRAG_EVAL = /* glsl */ `
DDSurf ddEval(vec3 p0, vec3 rd0, float fres, float px) {
  DDSurf acc = DDSurf(vec3(0.0), 0.0, 0.0, vec3(0.0), vec3(0.0), 0.0);
  float n = max(uBlurN, 1.0);
  // Sample-Winkel pro Pixel versetzt: statt sichtbarer Kopien entsteht feines Bewegungsrauschen
  float jit = ddHash12(floor(gl_FragCoord.xy));
  for (int i = 0; i < 5; i++) {
    if (float(i) >= n) break;
    float a = n > 1.5 ? uBlur * ((float(i) + jit) / n - 0.5) : 0.0;
    DDSurf s = ddSkin(DDCtx(ddRotX(p0, a), ddRotX(rd0, a), fres, px + abs(uBlur) * 0.05));
    acc.albedo += s.albedo; acc.rough += s.rough; acc.metal += s.metal; acc.emissive += s.emissive;
    acc.nObj += ddRotX(s.nObj, -a) * s.nMix; acc.nMix += s.nMix;
  }
  float inv = 1.0 / n;
  acc.albedo *= inv; acc.rough *= inv; acc.metal *= inv; acc.emissive *= inv; acc.nMix *= inv;
  return acc;
}
`;

const FRAG_MAIN = /* glsl */ `
{
  vec3 ddP = normalize(vObjPos);
  float ddFres = 1.0 - clamp(dot(N, V), 0.0, 1.0);
  float ddPx = ddPixelObj();
  DDSurf dd = ddEval(ddP, ddToObjDir(-V), ddFres, ddPx);
  albedo = dd.albedo;
  rough = dd.rough;
  metal = dd.metal;
  emissive = dd.emissive * uGlow + uHurt * vec3(2.4, 0.28, 0.16) * (0.35 + 0.9 * ddFres * ddFres);
  vec3 ddNo = ddP;
#ifndef DD_NO_BUMP
  {
    vec3 t1, t2;
    ddTangents(ddP, t1, t2);
    float e = max(ddPx * 0.75, 0.0015);
    float h0 = ddHeight(ddP, ddPx);
    float h1 = ddHeight(normalize(ddP + t1 * e), ddPx);
    float h2 = ddHeight(normalize(ddP + t2 * e), ddPx);
    vec3 g = (t1 * (h1 - h0) + t2 * (h2 - h0)) / e;
    ddNo = normalize(ddP - g * uBump / (1.0 + uBlur * 4.0));
  }
#endif
  if (dd.nMix > 0.001) ddNo = normalize(mix(ddNo, normalize(dd.nObj + 1e-5), clamp(dd.nMix, 0.0, 1.0)));
  N = ddToWorldN(ddNo);
}
`;

/**
 * Baut ein Shell-Material.
 * def = { id, params (LitMaterial-Optionen), glsl (definiert DDSurf ddSkin(DDCtx c) und float ddHeight(vec3 p, float px)
 *         bzw. #define DD_NO_BUMP), bump, uniforms }
 */
export function makeShellMaterial(def) {
  const hooks = {
    uniforms: {
      uBT: U.time, uBlur: U.blur, uBlurN: U.blurN, uHurt: U.hurt, uGlow: U.glow,
      uBump: { value: def.bump ?? 1 },
      ...(def.uniforms || {}),
    },
    vertexHead: BALL_VERT_HEAD,
    vertex: BALL_VERT,
    fragmentHead: BALL_FRAG_DECL + GLSL_LIB + FRAG_DECL + def.glsl + FRAG_EVAL,
    fragment: FRAG_MAIN,
  };
  const mat = new E.LitMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0, ...(def.params || {}), hooks });
  mat.name = 'ball-shell-' + def.id;
  return mat;
}
