// Geteilte Materialien der Welt. Alle biegen sich mit der Curved World (patchShader).
import * as THREE from 'three';
import { patchShader, BEND_GLSL, bendUniform } from '../core/bend.js';

/** Gemeinsame Uniforms (werden von world.update gesetzt) */
export const U = {
  uTime: { value: 0 },
  uScroll: { value: 0 },      // gelaufene Distanz (für Boden-Muster)
  uGlowMul: { value: 1 },     // globale Leuchtkraft (z. B. Nacht-Zonen stärker)
};

/**
 * Deko-Material: Vertex-Farben, per-Vertex-Leuchten (aGlow), Wind (aSway),
 * optional Auf/Ab-Schweben (bob) und Drehung um lokale Z-Achse (spin) pro Instanz – alles im Shader.
 */
export function propMaterial({
  roughness = 0.85, metalness = 0, flat = false, glow = 1, bob = 0, bobSpeed = 0.7, spin = 0,
  side = THREE.FrontSide, envMapIntensity = 1, transparent = false, opacity = 1, emissive = null,
} = {}) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness, metalness, flatShading: flat, side, transparent, opacity, envMapIntensity,
  });
  if (emissive) m.emissive = new THREE.Color(emissive);
  m.userData.uGlow = { value: glow };
  m.userData.uBob = { value: bob };
  m.userData.uBobSpeed = { value: bobSpeed };
  m.userData.uSpin = { value: spin };
  m.defines = {};
  if (bob) m.defines.DD_BOB = '';
  if (spin) m.defines.DD_SPIN = '';
  m.onBeforeCompile = function (shader) {
    shader.uniforms.uTime = U.uTime;
    shader.uniforms.uGlow = this.userData.uGlow;
    shader.uniforms.uGlowMul = U.uGlowMul;
    shader.uniforms.uBob = this.userData.uBob;
    shader.uniforms.uBobSpeed = this.userData.uBobSpeed;
    shader.uniforms.uSpin = this.userData.uSpin;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aGlow;
attribute float aSway;
varying float vGlow;
uniform float uTime, uBob, uBobSpeed, uSpin;
vec3 ddInstPos() {
#ifdef USE_INSTANCING
  return vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
#else
  return vec3(0.0);
#endif
}
`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
#ifdef DD_SPIN
  {
    vec3 ip0 = ddInstPos();
    float sgn = fract(sin(dot(ip0.xz, vec2(12.9898, 78.233))) * 43758.5453) > 0.5 ? 1.0 : -1.0;
    float an = uTime * uSpin * sgn;
    float cs = cos(an), sn = sin(an);
    objectNormal.xy = mat2(cs, sn, -sn, cs) * objectNormal.xy;
  }
#endif
`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vGlow = aGlow;
{
  vec3 ip = ddInstPos();
  float ph = ip.x * 0.131 + ip.z * 0.071;
#ifdef DD_SPIN
  float sgn2 = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453) > 0.5 ? 1.0 : -1.0;
  float an2 = uTime * uSpin * sgn2;
  float cs2 = cos(an2), sn2 = sin(an2);
  transformed.xy = mat2(cs2, sn2, -sn2, cs2) * transformed.xy;
#endif
  if (aSway > 0.0) {
    float w = sin(uTime * 1.35 + ph) * 0.65 + sin(uTime * 2.9 + ph * 1.7) * 0.22;
    transformed.x += aSway * w;
    transformed.z += aSway * cos(uTime * 1.1 + ph * 1.3) * 0.35;
  }
#ifdef DD_BOB
  transformed.y += sin(uTime * uBobSpeed + ph * 3.0) * uBob;
#endif
}
`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vGlow;
uniform float uGlow, uGlowMul;
`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += diffuseColor.rgb * vGlow * uGlow * uGlowMul;
`);
    patchShader(shader, this);
  };
  return m;
}

/** Leuchtendes, unbeleuchtetes Material (Halos, Leuchtstreifen); Farbe darf > 1 sein (Bloom). */
export function glowMaterial(color, intensity = 2, { additive = true, opacity = 1, side = THREE.FrontSide, depthWrite = false, vertexColors = false } = {}) {
  const c = new THREE.Color(color).multiplyScalar(intensity);
  return new THREE.MeshBasicMaterial({
    color: c, transparent: additive || opacity < 1, opacity, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    depthWrite, side, vertexColors, toneMapped: true,
  });
}

/** Gemeinsame GLSL-Rauschfunktionen für eigene Shader */
export const NOISE_GLSL = /* glsl */`
float dd_h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float dd_h13(vec3 p3){ p3 = fract(p3 * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
vec2 dd_h22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
float dd_noise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(dd_h12(i), dd_h12(i+vec2(1,0)), u.x), mix(dd_h12(i+vec2(0,1)), dd_h12(i+vec2(1,1)), u.x), u.y);
}
float dd_fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*dd_noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=0.5; } return s; }
float dd_fbm3o(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<3;i++){ s+=a*dd_noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=0.5; } return s/0.875; }
// Zellrauschen (Voronoi): x = Abstand nächster Punkt, y = Abstand zweiter Punkt
vec2 dd_voronoi(vec2 p){
  vec2 n = floor(p); vec2 f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 g = vec2(float(i), float(j));
    vec2 o = dd_h22(n + g);
    vec2 r = g + o - f;
    float d = dot(r, r);
    if(d < d1){ d2 = d1; d1 = d; } else if(d < d2){ d2 = d; }
  }
  return sqrt(vec2(d1, d2));
}
`;

export { BEND_GLSL, bendUniform };

/** Vertex-Shader-Bausteine für eigene ShaderMaterials mit Biegung + Nebel */
export const VERT_BENT_HEAD = /* glsl */`
${BEND_GLSL}
#include <fog_pars_vertex>
`;
