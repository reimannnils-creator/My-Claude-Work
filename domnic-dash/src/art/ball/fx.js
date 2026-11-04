// Zustands-Effekte rund um die Kugel: Schild-Blase, Dash-Aura + Streaks, Magnet-Feld, x2-Orbs,
// Homing-Klingenring, Schrumpf-Energiering. Additive E.ShaderMaterials (mit Curved-World-Biegung),
// Geometrien geteilt, Materialien pro Kugel (eigene Intensitäten). Keine Allokationen pro Frame.
import * as E from '../../engine/index.js';
import { GLSL_HASH, GLSL_NOISE, GLSL_SDF } from './glsl.js';

const MESH_VERT = /* glsl */ `
${E.glsl.bend}
varying vec3 vP;
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
void main() {
  vP = position;
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vN = normalize((normalMatrix * vec4(normal, 0.0)).xyz);
  vV = cameraPosition - wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * dd_bend(wp);
}`;

const COMMON_FRAG = /* glsl */ `
${GLSL_HASH}
${GLSL_NOISE}
${GLSL_SDF}
uniform float uBT;
uniform float uAlpha;
uniform vec3 uCol;
uniform vec3 uCol2;
varying vec3 vP;
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
float fresnelF() { return 1.0 - abs(dot(normalize(vN), normalize(vV))); }
`;

const SHIELD_FRAG = COMMON_FRAG + /* glsl */ `
void main() {
  float fr = fresnelF();
  vec3 p = normalize(vP);
  float lat = asin(clamp(p.x, -1.0, 1.0));
  float lon = atan(p.y, p.z + 1e-6);
  vec4 h = ddHexGrid(vec2(lon * 2.4, lat * 2.8));
  float e = ddHexEdge(h.xy);
  float line = 1.0 - smoothstep(0.025, 0.07, e);
  float cellH = ddHash12(h.zw + 3.0);
  float flick = pow(0.5 + 0.5 * sin(uBT * 2.5 + cellH * 40.0), 10.0) * step(0.6, cellH);
  float wave = pow(0.5 + 0.5 * sin(p.y * 5.0 + p.z * 2.0 - uBT * 3.5), 8.0);
  float shimmer = 0.5 + 0.5 * ddNoise(p * 3.0 + uBT * 0.6);
  float I = fr * fr * 1.1 + line * (0.12 + 0.9 * fr) * (0.5 + 0.9 * wave) + flick * 0.18 * (1.0 - line) + shimmer * 0.04;
  vec3 col = mix(uCol, uCol2, wave * line);
  gl_FragColor = vec4(col * I * uAlpha, 1.0);
}`;

const DASH_FRAG = COMMON_FRAG + /* glsl */ `
void main() {
  float fr = fresnelF();
  float r = max(length(vP.xy), 1e-4);
  vec2 dir = vP.xy / r;
  float z = vP.z;  // -1 vorn .. +1 hinten
  float s1 = ddNoise(vec3(dir * 2.2, z * 1.4 - uBT * 7.0));
  float s2 = ddNoise(vec3(dir * 5.0, z * 2.0 - uBT * 11.0));
  float streak = pow(clamp(0.55 + 0.5 * s1 + 0.3 * s2, 0.0, 1.0), 3.0);
  float tail = smoothstep(1.0, 0.1, z);
  float I = (pow(fr, 1.6) * 0.8 + streak * (0.25 + fr) * 1.3) * tail;
  vec3 col = mix(uCol, uCol2, streak * 0.6);
  gl_FragColor = vec4(col * I * uAlpha, 1.0);
}`;

const RING_FRAG = COMMON_FRAG + /* glsl */ `
uniform float uMode;  // 0 Magnet, 1 Homing-Klinge, 2 Schrumpf
uniform float uSpeed;
void main() {
  float u = vUv.x;
  float v = vUv.y;
  float I;
  if (uMode < 0.5) {
    float ph = fract(u * 10.0 - uBT * uSpeed);
    I = 0.35 + 1.4 * smoothstep(0.2, 0.5, ph) * smoothstep(0.95, 0.6, ph);
  } else if (uMode < 1.5) {
    I = 0.4 + 1.8 * pow(fract(u * 14.0 + uBT * uSpeed), 3.0);
  } else {
    I = 0.6 + 1.2 * step(0.5, fract(u * 24.0 + uBT * uSpeed));
  }
  float tube = 1.0 - abs(fract(v) - 0.5) * 2.0;
  I *= 0.4 + 0.6 * tube;
  vec3 col = mix(uCol, uCol2, clamp(I - 1.0, 0.0, 1.0));
  gl_FragColor = vec4(col * I * uAlpha, 1.0);
}`;

const POINTS_VERT = /* glsl */ `
${E.glsl.bend}
attribute vec4 aSeed;   // x Phase, y Tempo, z Höhe, w Schweif-Index
uniform float uBT;
uniform float uMode;    // 0 Magnet-Funken, 1 x2-Orbs
uniform float uPointScale;
varying float vA;
void main() {
  vec3 pos;
  float size;
  if (uMode < 0.5) {
    float t = fract(uBT * (0.55 + 0.4 * aSeed.y) + aSeed.x);
    float ang = aSeed.x * 6.2831 + t * 5.5;
    float r = mix(2.3, 1.05, t * t);
    pos = vec3(cos(ang) * r, (aSeed.z - 0.5) * 1.6 * (1.0 - t), sin(ang) * r);
    size = 0.09 * (0.5 + t);
    vA = smoothstep(0.0, 0.2, t) * smoothstep(1.0, 0.85, t);
  } else {
    float ang = (uBT - aSeed.w * 0.11) * 3.2 + aSeed.x * 3.14159;
    pos = vec3(cos(ang) * 1.45, 0.25 + 0.12 * sin(ang * 2.0 + aSeed.x * 3.0), sin(ang) * 1.45);
    size = 0.16 * (1.0 - aSeed.w * 0.13);
    vA = 1.0 - aSeed.w * 0.15;
  }
  vec4 mv = viewMatrix * dd_bend(modelMatrix * vec4(pos, 1.0));
  float sc = length(modelMatrix[0].xyz);
  gl_PointSize = max(size * sc * uPointScale / max(-mv.z, 0.1), 1.0);
  gl_Position = projectionMatrix * mv;
}`;
const POINTS_FRAG = /* glsl */ `
uniform vec3 uCol;
uniform vec3 uCol2;
uniform float uAlpha;
varying float vA;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r = dot(c, c);
  if (r > 1.0) discard;
  float core = exp(-r * 7.0);
  float glow = exp(-r * 2.2) * 0.5;
  vec3 col = mix(uCol2, uCol, smoothstep(0.0, 0.6, r));
  gl_FragColor = vec4(col * (core * 2.6 + glow) * vA * uAlpha, 1.0);
}`;

const STREAK_VERT = /* glsl */ `
${E.glsl.bend}
attribute vec3 aLine;   // x Winkel, y Phase, z Länge
uniform float uBT;
varying float vA;
varying float vU;
void main() {
  float t = fract(uBT * 2.6 + aLine.y);
  float r = 1.35 + 0.25 * fract(aLine.y * 7.0);
  float zc = mix(-0.6, 3.2, t);
  vec3 pos = vec3(cos(aLine.x) * r, sin(aLine.x) * r * 0.85 + 0.1, zc + position.y * aLine.z);
  vec4 mv = viewMatrix * dd_bend(modelMatrix * vec4(pos, 1.0));
  vec3 dirV = normalize((viewMatrix * (modelMatrix * vec4(0.0, 0.0, 1.0, 0.0))).xyz);
  vec3 side = cross(dirV, normalize(mv.xyz));
  float sl = length(side);
  side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0);
  mv.xyz += side * position.x * 0.022 * length(modelMatrix[0].xyz);
  vA = sin(t * 3.14159);
  vU = position.y;
  gl_Position = projectionMatrix * mv;
}`;
const STREAK_FRAG = /* glsl */ `
uniform vec3 uCol;
uniform float uAlpha;
varying float vA;
varying float vU;
void main() {
  float f = smoothstep(0.0, 0.25, vU) * smoothstep(1.0, 0.4, vU);
  gl_FragColor = vec4(uCol * f * vA * 1.7 * uAlpha, 1.0);
}`;

// ─── geteilte Geometrien ───
let G = null;
function geos() {
  if (G) return G;
  const sphere = E.geo.sphere(1, 40, 28);
  const torus = E.geo.torus(1, 0.028, 8, 128);
  const torusThick = E.geo.torus(1, 0.06, 6, 128);
  const points = (n, fill) => {
    const g = new E.Geometry();
    const seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) fill(i, seed);
    g.setAttribute('position', new Float32Array(n * 3), 3);
    g.setAttribute('aSeed', seed, 4);
    return g;
  };
  const spark = points(36, (i, s) => { s[i * 4] = (i * 0.618034) % 1; s[i * 4 + 1] = (i * 0.37) % 1; s[i * 4 + 2] = (i * 0.7548) % 1; s[i * 4 + 3] = 0; });
  const orb = points(14, (i, s) => { s[i * 4] = Math.floor(i / 7); s[i * 4 + 3] = i % 7; });
  const nL = 14;
  const pos = [], line = [], idx = [];
  for (let i = 0; i < nL; i++) {
    const a = (i / nL) * Math.PI * 2 + (i % 3) * 0.3, ph = (i * 0.618034) % 1, len = 1.2 + (i % 4) * 0.35;
    const b = i * 4;
    for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(x, y, 0); line.push(a, ph, len); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const streaks = new E.Geometry();
  streaks.setAttribute('position', new Float32Array(pos), 3);
  streaks.setAttribute('aLine', new Float32Array(line), 3);
  streaks.setIndex(new Uint16Array(idx));
  G = { sphere, torus, torusThick, spark, orb, streaks };
  return G;
}

function fxMat(frag, uniforms, vert = MESH_VERT, extra = {}) {
  return new E.ShaderMaterial({
    uniforms, vertex: vert, fragment: frag,
    transparent: true, depthWrite: false, blending: 'additive', ...extra,
  });
}

function damp(cur, target, rate, dt) { return target + (cur - target) * Math.exp(-rate * dt); }
const WHITE = new E.Color('#ffffff');

export function createBallFX(timeUniform) {
  const g = geos();
  const group = new E.Group();
  group.name = 'ball-fx';
  const col = (c) => ({ value: new E.Color(c) });
  const mesh = (geo, mat, order) => { const m = new E.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; return m; };

  const shieldU = { uBT: timeUniform, uAlpha: { value: 0 }, uCol: col('#5fd8ff'), uCol2: col('#e6fbff') };
  const shield = mesh(g.sphere, fxMat(SHIELD_FRAG, shieldU), 6);
  shield.scale.setScalar(1.6);

  const dashU = { uBT: timeUniform, uAlpha: { value: 0 }, uCol: col('#39e6ff'), uCol2: col('#ffffff') };
  const dash = mesh(g.sphere, fxMat(DASH_FRAG, dashU), 5);
  dash.scale.set(1.28, 1.28, 2.3); dash.position.z = 1.05;
  const streakU = { uBT: timeUniform, uAlpha: { value: 0 }, uCol: col('#9ff4ff') };
  const streaks = mesh(g.streaks, fxMat(STREAK_FRAG, streakU, STREAK_VERT, { side: 'double' }), 5);

  const magU = { uBT: timeUniform, uAlpha: { value: 0 }, uCol: col('#c04bff'), uCol2: col('#ffb8f4'), uMode: { value: 0 }, uSpeed: { value: 1.6 } };
  const magMat = fxMat(RING_FRAG, magU);
  const magnet = new E.Group();
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const piv = new E.Group();
    const r = mesh(g.torus, magMat, 5);
    r.scale.setScalar(1.75 + i * 0.12);
    piv.rotation.set(i * 1.05 + 0.3, i * 0.7, i * 0.45);
    piv.add(r); magnet.add(piv); rings.push(piv);
  }
  const sparkU = { uBT: timeUniform, uAlpha: { value: 0 }, uCol: col('#c04bff'), uCol2: col('#fff0ff'), uMode: { value: 0 } };
  const sparks = new E.Points(g.spark, fxMat(POINTS_FRAG, sparkU, POINTS_VERT));
  sparks.renderOrder = 6;
  magnet.add(sparks);

  const orbU = { uBT: timeUniform, uAlpha: { value: 0 }, uCol: col('#ffb020'), uCol2: col('#fff6d0'), uMode: { value: 1 } };
  const orbs = new E.Points(g.orb, fxMat(POINTS_FRAG, orbU, POINTS_VERT));
  orbs.renderOrder = 6;

  const homU = { uBT: timeUniform, uAlpha: { value: 0 }, uCol: col('#39e6ff'), uCol2: col('#ffffff'), uMode: { value: 1 }, uSpeed: { value: 3.0 } };
  const homing = mesh(g.torusThick, fxMat(RING_FRAG, homU), 5);
  homing.scale.setScalar(1.3);

  const shrU = { uBT: timeUniform, uAlpha: { value: 0 }, uCol: col('#39e6ff'), uCol2: col('#ffffff'), uMode: { value: 2 }, uSpeed: { value: 1.5 } };
  const shrink = mesh(g.torus, fxMat(RING_FRAG, shrU), 5);
  shrink.rotation.x = Math.PI / 2;

  const all = [shield, dash, streaks, magnet, orbs, homing, shrink];
  group.add(...all);
  for (const o of all) o.visible = false;

  const lv = { shield: 0, dash: 0, magnet: 0, mult: 0, homing: 0, shrinkRing: 0 };
  let prevShrink = 0, shrinkPulse = 0;

  function setAccent(a, a2) {
    dashU.uCol.value.set(a); streakU.uCol.value.set(a).lerp(WHITE, 0.35);
    homU.uCol.value.set(a); shrU.uCol.value.set(a);
    dashU.uCol2.value.set(a2 || '#ffffff').lerp(WHITE, 0.5);
  }

  function update(dt, st, roll, time) {
    lv.shield = damp(lv.shield, st.shield ? 1 : 0, st.shield ? 10 : 6, dt);
    lv.dash = damp(lv.dash, st.dash ? 1 : 0, st.dash ? 9 : 5, dt);
    lv.magnet = damp(lv.magnet, st.magnet ? 1 : 0, 6, dt);
    const mul = st.multiplier;
    lv.mult = damp(lv.mult, mul === true || mul > 1 ? 1 : 0, 5, dt);
    lv.homing = damp(lv.homing, st.homing ? 1 : 0, st.homing ? 14 : 7, dt);
    const sh = st.shrink || 0;
    if (sh > prevShrink + 0.001) shrinkPulse = Math.min(1, shrinkPulse + (sh - prevShrink) * 3);
    prevShrink = sh;
    shrinkPulse = damp(shrinkPulse, 0, 3, dt);
    lv.shrinkRing = damp(lv.shrinkRing, sh > 0.05 ? 0.45 + shrinkPulse : shrinkPulse, 10, dt);

    shield.visible = lv.shield > 0.01;
    if (shield.visible) {
      shieldU.uAlpha.value = lv.shield * (0.85 + 0.15 * Math.sin(time * 5));
      shield.scale.setScalar(1.6 + (1 - lv.shield) * 0.5);
    }
    dash.visible = streaks.visible = lv.dash > 0.01;
    if (dash.visible) { dashU.uAlpha.value = lv.dash; streakU.uAlpha.value = lv.dash; }
    magnet.visible = lv.magnet > 0.01;
    if (magnet.visible) {
      magU.uAlpha.value = lv.magnet * 0.8; sparkU.uAlpha.value = lv.magnet;
      for (let i = 0; i < 3; i++) { rings[i].rotation.y += dt * (0.9 + i * 0.5) * (i % 2 ? -1 : 1); rings[i].rotation.x += dt * 0.4; }
      magnet.scale.setScalar(1 + 0.04 * Math.sin(time * 6));
    }
    orbs.visible = lv.mult > 0.01;
    if (orbs.visible) orbU.uAlpha.value = lv.mult * 0.9;
    homing.visible = lv.homing > 0.01;
    if (homing.visible) { homU.uAlpha.value = lv.homing; homing.rotation.z = -time * 9; homing.rotation.x = -0.35; homing.scale.setScalar(1.32 + (1 - lv.homing) * 0.6); }
    shrink.visible = lv.shrinkRing > 0.01;
    if (shrink.visible) {
      shrU.uAlpha.value = Math.min(1, lv.shrinkRing);
      const s = 1.35 + shrinkPulse * 1.2 + 0.05 * Math.sin(time * 9);
      shrink.scale.set(s, s, 1);
    }
  }

  function dispose() {
    for (const m of [shield.material, dash.material, streaks.material, magMat, sparks.material, orbs.material, homing.material, shrink.material]) m.dispose();
  }
  return { group, update, setAccent, dispose, levels: lv };
}
