// Shell-Materialien der Kugel: MeshPhysicalMaterial + prozeduraler Oberflächen-Shader pro Skin.
// Muster liegen im Objektraum der (rollenden) Kugel. Bei schneller Rotation werden mehrere
// Rotations-Samples gemittelt (Bewegungsunschärfe entlang der Rollrichtung).
import * as THREE from 'three';
import { patchShader } from '../../core/bend.js';
import { GLSL_LIB } from './glsl.js';

// Global geteilte Uniforms (alle Kugel-Materialien)
export const U = {
  time: { value: 0 },
  blur: { value: 0 },      // Rotationswinkel (rad), über den gemittelt wird
  blurN: { value: 1 },     // Anzahl Samples (1..5)
  hurt: { value: 0 },      // Treffer-Blitz 0..1
  glow: { value: 1 },      // Emissive-Verstärkung (Dash etc.)
};

const VERT_DECL = /* glsl */ `
varying vec3 vBallPos;
varying vec3 vBallRay;
`;
const VERT_MAIN = /* glsl */ `
vBallPos = position;
vBallRay = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
`;

const FRAG_DECL = /* glsl */ `
uniform mat3 normalMatrix;
uniform float uTime;
uniform float uBlur;
uniform int uBlurN;
uniform float uHurt;
uniform float uGlow;
uniform float uBump;
varying vec3 vBallPos;
varying vec3 vBallRay;
struct DDSurf { vec3 albedo; float rough; float metal; vec3 emissive; float height; vec3 nObj; float nMix; float aux; };
struct DDCtx { vec3 p; vec3 rd; float fres; float px; };
DDSurf ddSurfDefault() { return DDSurf(vec3(0.5), 0.5, 0.0, vec3(0.0), 0.0, vec3(0.0), 0.0, 0.0); }
`;

const FRAG_EVAL = /* glsl */ `
DDSurf ddEval(float fres) {
  vec3 p0 = normalize(vBallPos);
  vec3 rd0 = normalize(vBallRay);
  float px = max(length(fwidth(vBallPos)), 1e-4);
  DDSurf acc = DDSurf(vec3(0.0), 0.0, 0.0, vec3(0.0), 0.0, vec3(0.0), 0.0, 0.0);
  int n = max(uBlurN, 1);
  float fn = float(n);
  for (int i = 0; i < 5; i++) {
    if (i >= n) break;
    float a = n > 1 ? uBlur * (float(i) / (fn - 1.0) - 0.5) : 0.0;
    DDCtx c = DDCtx(ddRotX(p0, a), ddRotX(rd0, a), fres, px + abs(uBlur) * 0.15);
    DDSurf s = ddSkin(c);
    acc.albedo += s.albedo; acc.rough += s.rough; acc.metal += s.metal; acc.emissive += s.emissive;
    acc.height += s.height; acc.nObj += ddRotX(s.nObj, -a) * s.nMix; acc.nMix += s.nMix; acc.aux += s.aux;
  }
  float inv = 1.0 / fn;
  acc.albedo *= inv; acc.rough *= inv; acc.metal *= inv; acc.emissive *= inv; acc.height *= inv; acc.aux *= inv;
  acc.nMix *= inv;
  return acc;
}
vec3 ddPerturb(vec3 surfPos, vec3 n, vec2 dHdxy, float faceDir) {
  vec3 sx = dFdx(surfPos), sy = dFdy(surfPos);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * n - grad);
}
`;

const APPLY_SURFACE = /* glsl */ `
float ddFres = 1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);
DDSurf dd = ddEval(ddFres);
// Schutz gegen NaN/Inf (würde den Bloom "aufblasen")
if (any(isnan(dd.emissive)) || any(isinf(dd.emissive))) dd.emissive = vec3(0.0);
dd.emissive = min(dd.emissive, vec3(24.0));
if (isnan(dd.height) || isinf(dd.height)) dd.height = 0.0;
if (any(isnan(dd.albedo))) dd.albedo = vec3(0.5);
if (any(isnan(dd.nObj))) { dd.nObj = vec3(0.0); dd.nMix = 0.0; }
diffuseColor.rgb = dd.albedo;
`;
const APPLY_RM = /* glsl */ `
roughnessFactor = clamp(dd.rough, 0.0, 1.0);
metalnessFactor = clamp(dd.metal, 0.0, 1.0);
`;
const APPLY_NORMAL = /* glsl */ `
{
  vec3 ddN = normal;
  if (dd.nMix > 0.001) ddN = normalize(mix(ddN, normalize(normalMatrix * dd.nObj), clamp(dd.nMix, 0.0, 1.0)));
  vec2 ddH = vec2(dFdx(dd.height), dFdy(dd.height)) * uBump;
  normal = ddPerturb(-vViewPosition, ddN, ddH, faceDirection);
}
`;
const APPLY_EMISSIVE = /* glsl */ `
totalEmissiveRadiance = dd.emissive * uGlow + uHurt * vec3(2.4, 0.28, 0.16) * (0.35 + 0.9 * ddFres * ddFres);
`;

function replaceOnce(src, needle, add, after = true) {
  if (!src.includes(needle)) throw new Error('Kugel-Shader: Chunk fehlt: ' + needle);
  return src.replace(needle, after ? needle + '\n' + add : add + '\n' + needle);
}

/**
 * Baut ein Shell-Material.
 * def = { id, params (MeshPhysicalMaterial-Optionen), glsl (definiert DDSurf ddSkin(DDCtx c)),
 *         bump, uniforms, physicalHook (GLSL nach lights_physical_fragment, Zugriff auf `material` + `dd`) }
 */
export function makeShellMaterial(def) {
  const mat = new THREE.MeshPhysicalMaterial(Object.assign({ color: 0xffffff, roughness: 0.5, metalness: 0 }, def.params || {}));
  mat.name = 'ball-shell-' + def.id;
  const uniforms = {
    uTime: U.time, uBlur: U.blur, uBlurN: U.blurN, uHurt: U.hurt, uGlow: U.glow,
    uBump: { value: def.bump ?? 1 },
    ...(def.uniforms || {}),
  };
  mat.userData.ddUniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    let vs = shader.vertexShader;
    vs = replaceOnce(vs, '#include <common>', VERT_DECL);
    vs = replaceOnce(vs, '#include <begin_vertex>', VERT_MAIN);
    shader.vertexShader = vs;
    let fs = shader.fragmentShader;
    fs = replaceOnce(fs, '#include <common>', FRAG_DECL + GLSL_LIB + (def.glslPre || '') + def.glsl + FRAG_EVAL);
    fs = replaceOnce(fs, '#include <map_fragment>', APPLY_SURFACE);
    fs = replaceOnce(fs, '#include <metalnessmap_fragment>', APPLY_RM);
    fs = replaceOnce(fs, '#include <normal_fragment_maps>', APPLY_NORMAL);
    fs = replaceOnce(fs, '#include <emissivemap_fragment>', APPLY_EMISSIVE);
    if (def.physicalHook) fs = replaceOnce(fs, '#include <lights_physical_fragment>', def.physicalHook);
    shader.fragmentShader = fs;
    patchShader(shader, mat);
  };
  // Eindeutiger Programm-Schlüssel (sonst teilen sich Skins fälschlich ein Programm)
  mat.customProgramCacheKey = () => 'b|ddball-shell-' + def.id;
  return mat;
}
