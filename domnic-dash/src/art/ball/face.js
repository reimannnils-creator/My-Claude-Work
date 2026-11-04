// Nicht mitrollende Gesichts-Ebene: dunkles Glas-Visor mit leuchtenden SDF-Augen (vorn, -Z)
// und ein Rücklicht-Pod (hinten unten, +Z). Kugel-Hülle mit Radius 1.035 (Einheitskugel-Raum);
// alles außerhalb von Visor/Pod wird verworfen. Rahmen-Relief über Differenzen der Höhenfunktion.
import * as E from '../../engine/index.js';
import { GLSL_HASH, GLSL_SDF } from './glsl.js';
import { BALL_VERT_HEAD, BALL_VERT, BALL_FRAG_DECL } from './shell.js';

const FRAG_HEAD = /* glsl */ `
struct DDFace { vec3 albedo; float alpha; float rough; float metal; vec3 emissive; };
const float DD_RIM = 0.034;
const float DD_PRIM = 0.026;
// Gesichts-Koordinaten (Bogenmaß): vorn / hinten
vec2 ddFrontUV(vec3 p) { float e = asin(clamp(p.y, -1.0, 1.0)); return vec2(atan(p.x, -p.z + 1e-6) * cos(e), e); }
vec2 ddBackUV(vec3 p) { float e = asin(clamp(p.y, -1.0, 1.0)); return vec2(atan(p.x, p.z + 1e-6) * cos(e), e + 0.2); }
float ddVisorD(vec2 f) {
  vec2 fp = f - vec2(0.0, uVisor.z);
  float dv = sdRoundBox(fp, uVisor.xy, uVisor.w);
  // leichte "Stirn"-Absenkung in der Mitte (Charakter)
  return dv + 0.035 * (1.0 - smoothstep(0.0, 0.32, abs(fp.x))) * smoothstep(0.0, 0.3, fp.y);
}
float ddPodD(vec2 b) { return sdRoundBox(b, vec2(0.46, 0.085), 0.085); }
// Relief der Rahmen (gewölbt)
float ddFaceHeight(vec3 p) {
  float dv = ddVisorD(ddFrontUV(p));
  float dp = ddPodD(ddBackUV(p));
  float rr = clamp(dv / DD_RIM, 0.0, 1.0) * 2.0 - 1.0;
  float pr = clamp(dp / DD_PRIM, 0.0, 1.0) * 2.0 - 1.0;
  float hv = dv > 0.0 && dv < DD_RIM ? sqrt(max(0.0, 1.0 - rr * rr)) : 0.0;
  float hp = dp > 0.0 && dp < DD_PRIM ? sqrt(max(0.0, 1.0 - pr * pr)) : 0.0;
  return 0.012 * max(hv, hp) - 0.004 * step(dv, 0.0);
}
float ddEyeBase(vec2 q, float shape) {
  if (shape < 0.5) return sdRoundBox(q, vec2(0.05, 0.092), 0.05);
  if (shape < 1.5) return length(q * vec2(1.0, 0.92)) - 0.074;
  if (shape < 2.5) { float d = sdRoundBox(q, vec2(0.07, 0.07), 0.03); return max(d, (q.y - 0.018 + 0.55 * q.x) * 0.87); }
  if (shape < 3.5) return (abs(q.x) / 0.07 + abs(q.y) / 0.098 - 1.0) * 0.042;
  if (shape < 4.5) return sdStar4(q, 0.105, 0.03);
  if (shape < 5.5) return sdRoundBox(q, vec2(0.064, 0.064), 0.006);
  if (shape < 6.5) { vec2 r = ddRot2(q, 0.32); return (length(r / vec2(0.1, 0.03)) - 1.0) * 0.03; }
  float a = length(q) - 0.078;
  float b = length(q - vec2(-0.03, -0.045)) - 0.07;
  return max(a, -b);
}
float ddEye(vec2 q) {
  float wN = clamp(1.0 - uMood.x - uMood.y - uMood.z - uMood.w, 0.0, 1.0);
  float dN = ddEyeBase(q, uEyeShape);
  float dH = sdArcUp(q - vec2(0.0, -0.035), 0.075, 1.05, 0.022);
  float dHu = min(sdSeg(q, vec2(0.06, 0.075), vec2(-0.045, 0.0)), sdSeg(q, vec2(-0.045, 0.0), vec2(0.06, -0.075))) - 0.022;
  float dF = max(ddEyeBase(q * vec2(1.0, 1.45), uEyeShape) / 1.45, (q.y - 0.012 + 0.45 * q.x) * 0.9);
  vec2 sq = ddRot2(q, -uFT * 7.0);
  float sr = length(sq);
  float sa = atan(sq.y, sq.x + 1e-6);
  const float SB = 0.016;
  float k = sr / (6.2831853 * SB) - sa / 6.2831853;
  float dD = max(abs(fract(k) - 0.5) * 6.2831853 * SB - 0.009, sr - 0.085);
  float d = dN * wN + dH * uMood.x + dHu * uMood.y + dF * uMood.z + dD * uMood.w;
  float open = 1.0 - uBlink;
  return max(d, abs(q.y + 0.004) - max(open * 0.13, 0.007));
}
DDFace ddFace(vec3 p, float aa) {
  DDFace o = DDFace(vec3(0.0), 0.0, 0.5, 0.0, vec3(0.0));
  vec2 f = ddFrontUV(p);
  float dv = ddVisorD(f);
  float glass = 1.0 - smoothstep(-aa, aa, dv);
  float rim = (1.0 - smoothstep(DD_RIM - aa, DD_RIM + aa, dv)) * (1.0 - glass);
  vec2 b = ddBackUV(p);
  float dp = ddPodD(b);
  float pod = 1.0 - smoothstep(-aa, aa, dp);
  float podRim = (1.0 - smoothstep(DD_PRIM - aa, DD_PRIM + aa, dp)) * (1.0 - pod);
  o.alpha = max(max(glass, rim), max(pod, podRim));
  // Rahmen: Metall
  o.albedo = uRimCol;
  o.metal = 1.0;
  o.rough = 0.22;
  // Glas
  float glassAll = max(glass, pod);
  o.albedo = mix(o.albedo, uTint, glassAll);
  o.metal = mix(o.metal, 0.0, glassAll);
  o.rough = mix(o.rough, 0.06, glassAll);
  // Leuchtkante innen am Rahmen
  float edgeGlow = exp(-abs(dv) / 0.007) * glass + exp(-abs(dv) / 0.005) * rim * 0.4;
  o.emissive += uRimGlow * edgeGlow * 1.0 * uFaceGlow;
  // feine Scanlines im unteren Glas
  float scan = 0.5 + 0.5 * sin(f.y * 260.0 - uFT * 2.0);
  o.emissive += uRimGlow * glass * 0.03 * scan * (1.0 - smoothstep(-0.2, 0.25, f.y - uVisor.z)) * (1.0 - smoothstep(0.002, 0.006, aa));
  // Glanzstreifen im Glas (gebogen, oben)
  float hlY = f.y - (uVisor.z + uVisor.y * 0.55) + 0.1 * f.x * f.x;
  float hl = exp(-hlY * hlY / 0.0006) * (1.0 - smoothstep(0.25, 0.85, abs(f.x + 0.15)));
  o.emissive += vec3(0.85, 0.92, 1.0) * hl * glass * 0.16;
  // Augen
  vec2 look = uLook * vec2(0.085, 0.05);
  float side = f.x < 0.0 ? -1.0 : 1.0;
  vec2 q = f - vec2(side * 0.3, 0.035 + uVisor.z) - look;
  q.x *= side;
  float de = ddEye(q * 0.86) / 0.86;
  float fill = 1.0 - smoothstep(-aa, aa, de);
  float inner = smoothstep(0.0, -0.035, de);
  vec3 ec = uEyeCol;
  if (uRainbow > 0.5) ec = mix(ddHue(uFT * 0.15 + f.x * 0.6 + f.y), vec3(1.0), 0.3);
  vec3 col = mix(ec, uEyeHot, inner * 0.75);
  float halo = exp(-max(de, 0.0) * 26.0) * (1.0 - fill);
  o.emissive += (col * fill * uEyeI + ec * halo * 0.45) * uFaceGlow * glass;
  o.albedo = mix(o.albedo, ec * 0.2, fill * glass);
  // Rücklicht: segmentierte LEDs mit Lauflicht
  float u = (b.x / 0.46) * 0.5 + 0.5;
  float si = floor(u * 7.0);
  float sf = fract(u * 7.0);
  float led = smoothstep(0.0, 0.12, sf) * smoothstep(1.0, 0.88, sf);
  float chase = pow(0.5 + 0.5 * cos((abs(si - 3.0) - uRear.y) * 1.3), 6.0);
  float lv = uRear.x * (0.55 + 0.45 * chase) * (0.85 + 0.15 * uRear.w) + uRear.z * 1.4;
  float vy = 1.0 - smoothstep(0.02, 0.07, abs(b.y));
  o.emissive += uRearCol * pod * (led * lv * vy * 2.4 + 0.08);
  o.emissive += vec3(2.0, 0.15, 0.1) * uHurtF * glassAll * 0.6;
  return o;
}
`;

const FRAG_MAIN = /* glsl */ `
{
  vec3 fp = normalize(vObjPos);
  float fpx = ddPixelObj();
  DDFace fo = ddFace(fp, max(fpx * 1.1, 0.0015));
  if (fo.alpha < 0.002) discard;
  albedo = fo.albedo;
  alpha = fo.alpha;
  rough = fo.rough;
  metal = fo.metal;
  emissive = fo.emissive;
  vec3 t1, t2;
  ddTangents(fp, t1, t2);
  float e = max(fpx * 0.75, 0.002);
  float h0 = ddFaceHeight(fp);
  float h1 = ddFaceHeight(normalize(fp + t1 * e));
  float h2 = ddFaceHeight(normalize(fp + t2 * e));
  vec3 g = (t1 * (h1 - h0) + t2 * (h2 - h0)) / e;
  N = ddToWorldN(normalize(fp - g * 1.4));
}
`;

let faceGeo = null;
export function getFaceGeometry() {
  if (!faceGeo) faceGeo = E.geo.sphere(1.035, 72, 40);
  return faceGeo;
}

/** Ein Gesichts-Material pro Kugel-Instanz (eigene Uniforms für Stimmung, Blinzeln, Blick). */
export function createFaceMaterial(timeUniform) {
  const uniforms = {
    uFT: timeUniform,
    uEyeCol: { value: new E.Color('#5ff4ff') },
    uEyeHot: { value: new E.Color('#ffffff') },
    uEyeShape: { value: 0 },
    uEyeI: { value: 2.5 },
    uRainbow: { value: 0 },
    uTint: { value: new E.Color('#020611') },
    uRimCol: { value: new E.Color('#9fb6d8') },
    uRimGlow: { value: new E.Color('#29c8ff') },
    uRearCol: { value: new E.Color('#39e6ff') },
    uVisor: { value: new E.Vector4(0.98, 0.33, 0.03, 0.26) },
    uMood: { value: new E.Vector4(0, 0, 0, 0) },
    uBlink: { value: 0 },
    uLook: { value: new E.Vector2(0, 0) },
    uRear: { value: new E.Vector4(1, 0, 0, 0) },
    uFaceGlow: { value: 1 },
    uHurtF: { value: 0 },
  };
  const mat = new E.LitMaterial({
    color: 0xffffff, roughness: 0.1, metalness: 0, clearcoat: 1,
    transparent: true, depthWrite: true,
    hooks: {
      uniforms,
      vertexHead: BALL_VERT_HEAD,
      vertex: BALL_VERT,
      fragmentHead: BALL_FRAG_DECL + GLSL_HASH + GLSL_SDF + FRAG_HEAD,
      fragment: FRAG_MAIN,
    },
  });
  mat.name = 'ball-face';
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
