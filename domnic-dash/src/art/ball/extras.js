// Skin-Extras: kamerazugewandte Halo-Billboards (Solaris-Korona, Phantom-Schattenaura).
// Hängen am nicht rollenden Rig (Einheitskugel-Raum, Radius 1 = Kugelradius).
import * as E from '../../engine/index.js';
import { GLSL_HASH, GLSL_NOISE } from './glsl.js';
import { U } from './shell.js';

export const BILLBOARD_VERT = /* glsl */ `
${E.glsl.bend}
uniform float uSize;
uniform float uPush;
varying vec2 vQ;
void main() {
  vQ = (uv * 2.0 - 1.0) * uSize;
  vec4 c = dd_bend(modelMatrix * vec4(0.0, 0.0, 0.0, 1.0));
  vec4 mv = viewMatrix * c;
  float sc = length(modelMatrix[0].xyz);
  mv.xy += vQ * sc;
  mv.z -= uPush * sc;
  gl_Position = projectionMatrix * mv;
}`;

const CORONA_FRAG = /* glsl */ `
${GLSL_HASH}
${GLSL_NOISE}
uniform float uBT;
uniform float uAlpha;
varying vec2 vQ;
void main() {
  float r = length(vQ);
  vec2 dir = vQ / max(r, 1e-4);
  float n = ddFbm3(vec3(dir * 1.6, r * 1.2 - uBT * 0.55));
  float n2 = ddNoise(vec3(dir * 4.0, uBT * 0.4));
  float reach = 0.32 + 0.28 * n + 0.12 * n2;
  float x = max(r - 0.97, 0.0) / max(reach, 0.05);
  float flame = exp(-x * 2.6) * smoothstep(0.9, 1.0, r);
  float halo = exp(-max(r - 1.0, 0.0) * 3.2) * 0.35 * smoothstep(0.92, 1.02, r);
  vec3 col = mix(vec3(1.0, 0.85, 0.45), vec3(1.0, 0.32, 0.02), clamp(x * 0.8, 0.0, 1.0));
  float I = (flame * 1.4 + halo) * uAlpha * smoothstep(1.85, 1.35, r) * smoothstep(-1.05, -0.45, vQ.y);
  gl_FragColor = vec4(col * I, 1.0);
}`;

const SHADE_FRAG = /* glsl */ `
${GLSL_HASH}
${GLSL_NOISE}
uniform float uBT;
uniform float uAlpha;
varying vec2 vQ;
void main() {
  float r = length(vQ);
  vec2 q = vQ;
  vec3 sp = vec3(q * 1.4 + vec2(0.0, -uBT * 0.55), uBT * 0.25);
  float n = ddFbm3(sp) * 0.5 + 0.5;
  float n2 = ddFbm3(sp * 2.1 + 7.0) * 0.5 + 0.5;
  float up = smoothstep(-0.6, 1.4, q.y);
  float reach = 0.35 + 0.5 * n * (0.6 + 0.8 * up);
  float x = max(r - 0.92, 0.0) / reach;
  float dens = exp(-x * 2.2) * smoothstep(0.86, 1.0, r) * smoothstep(0.25, 0.75, n * 0.7 + n2 * 0.5);
  float rimGlow = exp(-abs(r - 1.0) * 14.0) * (0.5 + 0.5 * n2);
  vec3 smokeC = mix(vec3(0.02, 0.0, 0.05), vec3(0.18, 0.06, 0.4), n2);
  vec3 col = smokeC + vec3(0.55, 0.25, 1.0) * rimGlow * 0.9;
  float alpha = clamp(dens * 0.85 + rimGlow * 0.4, 0.0, 1.0) * uAlpha * smoothstep(1.95, 1.45, r) * smoothstep(-1.05, -0.5, vQ.y);
  gl_FragColor = vec4(col, alpha);
}`;

let quadGeo = null;
function getQuad() { if (!quadGeo) quadGeo = E.geo.planeXY(1, 1); return quadGeo; }

const matCache = new Map();
function getExtraMaterial(kind) {
  if (matCache.has(kind)) return matCache.get(kind);
  const corona = kind === 'corona';
  const m = new E.ShaderMaterial({
    uniforms: { uBT: U.time, uSize: { value: corona ? 1.9 : 2.0 }, uPush: { value: 0 }, uAlpha: { value: 1 } },
    vertex: BILLBOARD_VERT,
    fragment: corona ? CORONA_FRAG : SHADE_FRAG,
    // ohne Tiefentest: innen (r < 0.9) leer, außen nie hart am Boden abgeschnitten
    transparent: true, depthWrite: false, depthTest: false, blending: corona ? 'additive' : 'normal', side: 'double',
  });
  m.name = 'ball-extra-' + kind;
  matCache.set(kind, m);
  return m;
}

/** Erzeugt ein Extra-Objekt (Mesh) für den Skin. */
export function createExtra(kind) {
  const mesh = new E.Mesh(getQuad(), getExtraMaterial(kind));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.name = 'ball-extra-' + kind;
  return mesh;
}
