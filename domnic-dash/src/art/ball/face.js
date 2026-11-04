// Nicht mitrollende Gesichts-Ebene: dunkles Glas-Visor mit leuchtenden SDF-Augen (vorn, -Z)
// und ein Rücklicht-Pod (hinten, +Z). Eine Kugel-Hülle mit Radius 1.035 (Einheitskugel-Raum),
// alles außerhalb von Visor/Pod wird verworfen.
import * as THREE from 'three';
import { patchShader } from '../../core/bend.js';
import { GLSL_HASH, GLSL_SDF } from './glsl.js';

const VERT_DECL = 'varying vec3 vFacePos;\n';
const VERT_MAIN = 'vFacePos = position;\n';

const FRAG_DECL = /* glsl */ `
varying vec3 vFacePos;
uniform float uTime;
uniform vec3 uEyeCol;
uniform vec3 uEyeHot;
uniform float uEyeShape;
uniform float uEyeI;
uniform float uRainbow;
uniform vec3 uTint;
uniform vec3 uRimCol;
uniform vec3 uRimGlow;
uniform vec3 uRearCol;
uniform vec4 uVisor;   // Halbbreite, Halbhöhe, Mitte-y, Eckenradius
uniform vec4 uMood;    // happy, hurt, focused, dizzy (normal = Rest)
uniform float uBlink;  // 0 offen .. 1 zu
uniform vec2 uLook;    // Blickrichtung (-1..1)
uniform vec4 uRear;    // x Intensität, y Lauflicht-Phase, z Dash, w Puls
uniform float uFaceGlow;
uniform float uHurtF;
struct DDFace { vec3 albedo; float alpha; float rough; float metal; vec3 emissive; float height; };

float ddEyeBase(vec2 q, float shape) {
  if (shape < 0.5) return sdRoundBox(q, vec2(0.05, 0.092), 0.05);
  if (shape < 1.5) return length(q * vec2(1.0, 0.92)) - 0.074;
  if (shape < 2.5) { float d = sdRoundBox(q, vec2(0.07, 0.07), 0.03); return max(d, (q.y - 0.018 + 0.55 * q.x) * 0.87); }
  if (shape < 3.5) return (abs(q.x) / 0.07 + abs(q.y) / 0.098 - 1.0) * 0.042;
  if (shape < 4.5) return sdStar4(q, 0.1, 0.028);
  if (shape < 5.5) return sdRoundBox(q, vec2(0.064, 0.064), 0.006);
  if (shape < 6.5) { vec2 r = ddRot2(q, 0.32); return max(length(r / vec2(0.1, 0.03)) - 1.0, -1.0) * 0.03; }
  // Sichel: Kreis minus versetzter Kreis
  float a = length(q) - 0.078;
  float b = length(q - vec2(-0.03, -0.045)) - 0.07;
  return max(a, -b);
}
float ddEye(vec2 q) {
  float wN = clamp(1.0 - uMood.x - uMood.y - uMood.z - uMood.w, 0.0, 1.0);
  float dN = ddEyeBase(q, uEyeShape);
  // fröhlich: Bogen "^"
  float dH = sdArc(q - vec2(0.0, -0.035), vec2(0.866, 0.5), 0.075, 0.022);
  // getroffen: Chevron (zeigt zur Mitte)
  float dHu = min(sdSeg(q, vec2(0.06, 0.075), vec2(-0.045, 0.0)), sdSeg(q, vec2(-0.045, 0.0), vec2(0.06, -0.075))) - 0.022;
  // fokussiert: verengt, schräger Lidschnitt (innen tiefer)
  float dF = max(ddEyeBase(q * vec2(1.0, 1.45), uEyeShape) / 1.45, (q.y - 0.012 + 0.45 * q.x) * 0.9);
  // schwindelig: Spirale
  vec2 sq = ddRot2(q, -uTime * 7.0);
  float sr = length(sq);
  float sa = atan(sq.y, sq.x + 1e-7);
  float b = 0.016;
  float k = (sr / (6.2831853 * b)) - sa / 6.2831853;
  float dD = abs(fract(k) - 0.5) * 6.2831853 * b - 0.009;
  dD = max(dD, sr - 0.085);
  float d = dN * wN + dH * uMood.x + dHu * uMood.y + dF * uMood.z + dD * uMood.w;
  float open = 1.0 - uBlink;
  d = max(d, abs(q.y + 0.004) - max(open * 0.13, 0.007));
  return d;
}

DDFace ddFace() {
  DDFace o = DDFace(vec3(0.0), 0.0, 0.5, 0.0, vec3(0.0), 0.0);
  vec3 p = normalize(vFacePos);
  float e = asin(clamp(p.y, -1.0, 1.0));
  float ce = cos(e);
  // ── Visor vorn ──
  vec2 f = vec2(atan(p.x, -p.z) * ce, e);
  vec2 fp = f - vec2(0.0, uVisor.z);
  float dv = sdRoundBox(fp, uVisor.xy, uVisor.w);
  // leichte "Stirn"-Absenkung in der Mitte (Charakter)
  dv += 0.035 * (1.0 - smoothstep(0.0, 0.32, abs(fp.x))) * smoothstep(0.0, 0.3, fp.y);
  float aa = max(fwidth(dv), 1e-4);
  const float RIM = 0.034;
  float glass = 1.0 - smoothstep(-aa, aa, dv);
  float rim = (1.0 - smoothstep(RIM - aa, RIM + aa, dv)) * (1.0 - glass);
  // ── Rücklicht-Pod hinten ──
  vec2 b = vec2(atan(p.x, p.z) * ce, e + 0.2);
  float dp = sdRoundBox(b, vec2(0.46, 0.085), 0.085);
  float aap = max(fwidth(dp), 1e-4);
  float pod = 1.0 - smoothstep(-aap, aap, dp);
  float podRim = (1.0 - smoothstep(0.026 - aap, 0.026 + aap, dp)) * (1.0 - pod);

  o.alpha = max(max(glass, rim), max(pod, podRim));

  // Rahmen (metallisch, gewölbt)
  float rr = clamp(dv / RIM, 0.0, 1.0);
  float rimProfile = sqrt(max(0.0, 1.0 - (rr * 2.0 - 1.0) * (rr * 2.0 - 1.0)));
  float pr = clamp(dp / 0.026, 0.0, 1.0);
  float podProfile = sqrt(max(0.0, 1.0 - (pr * 2.0 - 1.0) * (pr * 2.0 - 1.0)));
  float rimAll = max(rim, podRim);
  o.albedo = uRimCol;
  o.metal = 1.0;
  o.rough = 0.22;
  o.height = 0.012 * (rim * rimProfile + podRim * podProfile);

  // Glas
  float glassAll = max(glass, pod);
  o.albedo = mix(o.albedo, uTint, glassAll);
  o.metal = mix(o.metal, 0.0, glassAll);
  o.rough = mix(o.rough, 0.06, glassAll);

  // Leuchtkante innen am Rahmen
  float edgeGlow = exp(-abs(dv) / 0.006) * glass + exp(-abs(dv) / 0.004) * rim * 0.5;
  o.emissive += uRimGlow * edgeGlow * 0.9 * uFaceGlow;
  // feine Scanlines im Glas
  float scan = 0.5 + 0.5 * sin(f.y * 260.0 - uTime * 2.0);
  o.emissive += uRimGlow * glass * 0.025 * scan * (1.0 - smoothstep(-0.2, 0.25, fp.y));

  // Augen (ohne Verzweigung, damit fwidth überall definiert ist)
  {
    vec2 look = uLook * vec2(0.085, 0.05);
    float side = f.x < 0.0 ? -1.0 : 1.0;
    vec2 q = f - vec2(side * 0.3, 0.035 + uVisor.z) - look;
    q.x *= side; // +x zeigt nach außen
    float de = ddEye(q);
    float eaa = max(fwidth(de), 1e-4);
    float fill = 1.0 - smoothstep(-eaa, eaa, de);
    float inner = smoothstep(0.0, -0.035, de);
    vec3 ec = uEyeCol;
    if (uRainbow > 0.5) ec = mix(ddHueF(fract(uTime * 0.15 + f.x * 0.6 + f.y)), vec3(1.0), 0.35);
    vec3 col = mix(ec, uEyeHot, inner * 0.75);
    float halo = exp(-max(de, 0.0) * 26.0) * (1.0 - fill);
    o.emissive += (col * fill * uEyeI + ec * halo * 0.4) * uFaceGlow * glass;
    o.albedo = mix(o.albedo, ec * 0.2, fill * glass);
  }

  // Rücklicht: segmentierte LEDs mit Lauflicht
  {
    float segs = 7.0;
    float u = (b.x / 0.46) * 0.5 + 0.5;           // 0..1 über die Breite
    float si = floor(u * segs);
    float sf = fract(u * segs);
    float led = smoothstep(0.0, 0.12, sf) * smoothstep(1.0, 0.88, sf);
    float mid = abs(si - 3.0);
    float chase = pow(0.5 + 0.5 * cos((mid - uRear.y) * 1.3), 6.0);
    float lv = uRear.x * (0.55 + 0.45 * chase) * (0.85 + 0.15 * uRear.w) + uRear.z * 1.4;
    float vy = 1.0 - smoothstep(0.02, 0.07, abs(b.y));
    o.emissive += uRearCol * pod * (led * lv * vy * 2.2 + 0.08);
  }
  // Treffer: rotes Aufblitzen im Glas
  o.emissive += vec3(2.0, 0.15, 0.1) * uHurtF * glassAll * 0.6;
  return o;
}
vec3 ddPerturbF(vec3 surfPos, vec3 n, vec2 dHdxy, float faceDir) {
  vec3 sx = dFdx(surfPos), sy = dFdy(surfPos);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * n - grad);
}
`;

const APPLY_SURFACE = /* glsl */ `
DDFace fo = ddFace();
if (fo.alpha < 0.002) discard;
if (any(isnan(fo.emissive)) || any(isinf(fo.emissive))) fo.emissive = vec3(0.0);
fo.emissive = min(fo.emissive, vec3(24.0));
if (isnan(fo.height)) fo.height = 0.0;
diffuseColor = vec4(fo.albedo, fo.alpha);
`;
const APPLY_RM = /* glsl */ `
roughnessFactor = fo.rough;
metalnessFactor = fo.metal;
`;
const APPLY_NORMAL = /* glsl */ `
normal = ddPerturbF(-vViewPosition, normal, vec2(dFdx(fo.height), dFdy(fo.height)) * 1.4, faceDirection);
`;
const APPLY_EMISSIVE = 'totalEmissiveRadiance = fo.emissive;\n';

function rep(src, needle, add) {
  if (!src.includes(needle)) throw new Error('Gesichts-Shader: Chunk fehlt: ' + needle);
  return src.replace(needle, needle + '\n' + add);
}

let faceGeo = null;
export function getFaceGeometry() {
  if (!faceGeo) faceGeo = new THREE.SphereGeometry(1.035, 72, 40);
  return faceGeo;
}

/** Ein Gesichts-Material pro Kugel-Instanz (eigene Uniforms für Stimmung, Blinzeln, Blick). */
export function createFaceMaterial(timeUniform) {
  const uniforms = {
    uTime: timeUniform,
    uEyeCol: { value: new THREE.Color('#5ff4ff') },
    uEyeHot: { value: new THREE.Color('#ffffff') },
    uEyeShape: { value: 0 },
    uEyeI: { value: 2.5 },
    uRainbow: { value: 0 },
    uTint: { value: new THREE.Color('#020611') },
    uRimCol: { value: new THREE.Color('#9fb6d8') },
    uRimGlow: { value: new THREE.Color('#29c8ff') },
    uRearCol: { value: new THREE.Color('#39e6ff') },
    uVisor: { value: new THREE.Vector4(0.98, 0.33, 0.03, 0.26) },
    uMood: { value: new THREE.Vector4(0, 0, 0, 0) },
    uBlink: { value: 0 },
    uLook: { value: new THREE.Vector2(0, 0) },
    uRear: { value: new THREE.Vector4(1, 0, 0, 0) },
    uFaceGlow: { value: 1 },
    uHurtF: { value: 0 },
  };
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.1, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04,
    transparent: true, depthWrite: true,
  });
  mat.name = 'ball-face';
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = rep(rep(shader.vertexShader, '#include <common>', VERT_DECL), '#include <begin_vertex>', VERT_MAIN);
    let fs = shader.fragmentShader;
    fs = rep(fs, '#include <common>', GLSL_HASH + GLSL_SDF + 'vec3 ddHueF(float h) { return clamp(abs(fract(h + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }\n' + FRAG_DECL);
    fs = rep(fs, '#include <map_fragment>', APPLY_SURFACE);
    fs = rep(fs, '#include <metalnessmap_fragment>', APPLY_RM);
    fs = rep(fs, '#include <normal_fragment_maps>', APPLY_NORMAL);
    fs = rep(fs, '#include <emissivemap_fragment>', APPLY_EMISSIVE);
    shader.fragmentShader = fs;
    patchShader(shader, mat);
  };
  mat.customProgramCacheKey = () => 'b|ddball-face';
  mat.userData.ddUniforms = uniforms;
  return { material: mat, uniforms };
}

/** Überträgt die Gesichts-Konfiguration eines Skins in die Uniforms. */
export function applyFaceConfig(uniforms, face, accent) {
  uniforms.uEyeCol.value.set(face.eye);
  uniforms.uEyeHot.value.set(face.eyeHot || '#ffffff');
  uniforms.uEyeShape.value = face.shape || 0;
  uniforms.uEyeI.value = face.eyeI ?? 2.5;
  uniforms.uRainbow.value = face.rainbow ? 1 : 0;
  uniforms.uTint.value.set(face.tint);
  uniforms.uRimCol.value.set(face.rim);
  uniforms.uRimGlow.value.set(face.rimGlow);
  uniforms.uRearCol.value.set(accent);
  const v = face.visor || [0.98, 0.33, 0.03, 0.26];
  uniforms.uVisor.value.set(v[0], v[1], v[2], v[3]);
}
