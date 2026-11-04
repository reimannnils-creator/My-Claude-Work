// Zustands-Effekte rund um die Kugel: Schild-Blase, Dash-Aura + Streaks, Magnet-Feld, x2-Orbs,
// Homing-Klingenring, Schrumpf-Energiering. Alles additive ShaderMaterials (mit Curved-World-Biegung),
// Geometrien geteilt, Materialien pro Kugel (eigene Intensitäten). Keine Allokationen pro Frame.
import * as THREE from 'three';
import { BEND_GLSL } from '../../core/bend.js';
import { GLSL_HASH, GLSL_NOISE, GLSL_SDF } from './glsl.js';

const MESH_VERT = /* glsl */ `
${BEND_GLSL}
varying vec3 vP;
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
void main() {
  vP = position;
  vUv = uv;
  vec4 wp = dd_bend(modelMatrix * vec4(position, 1.0));
  vec4 mv = viewMatrix * wp;
  vN = normalize(normalMatrix * normal);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const COMMON_FRAG = /* glsl */ `
${GLSL_HASH}
${GLSL_NOISE}
${GLSL_SDF}
uniform float uTime;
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
  float lon = atan(p.y, p.z);
  vec2 uv = vec2(lon * 2.4, lat * 2.8);
  vec4 h = ddHexGrid(uv);
  float e = ddHexEdge(h.xy);
  float aa = fwidth(e) * 1.2 + 1e-4;
  float line = 1.0 - smoothstep(0.02, 0.05 + aa, e);
  float cellH = ddHash12(h.zw + 3.0);
  float flick = pow(0.5 + 0.5 * sin(uTime * 2.5 + cellH * 40.0), 10.0) * step(0.6, cellH);
  float wave = pow(0.5 + 0.5 * sin(p.y * 5.0 + p.z * 2.0 - uTime * 3.5), 8.0);
  float shimmer = 0.5 + 0.5 * ddNoise(p * 3.0 + uTime * 0.6);
  float I = fr * fr * 1.1 + line * (0.12 + 0.9 * fr) * (0.5 + 0.9 * wave) + flick * 0.35 * (1.0 - line) + shimmer * 0.06;
  vec3 col = mix(uCol, uCol2, wave * line);
  gl_FragColor = vec4(col * I * uAlpha, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const DASH_FRAG = COMMON_FRAG + /* glsl */ `
void main() {
  float fr = fresnelF();
  float ang = atan(vP.y, vP.x);
  float z = vP.z;  // -1 vorn .. +1 hinten
  float s1 = ddNoise(vec3(cos(ang) * 2.2, sin(ang) * 2.2, z * 1.4 - uTime * 7.0));
  float s2 = ddNoise(vec3(cos(ang) * 5.0, sin(ang) * 5.0, z * 2.0 - uTime * 11.0));
  float streak = pow(clamp(0.55 + 0.5 * s1 + 0.3 * s2, 0.0, 1.0), 3.0);
  float tail = smoothstep(1.0, 0.1, z);
  float I = (pow(fr, 1.6) * 0.8 + streak * (0.25 + fr) * 1.3) * tail;
  vec3 col = mix(uCol, uCol2, streak * 0.6);
  gl_FragColor = vec4(col * I * uAlpha, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const RING_FRAG = COMMON_FRAG + /* glsl */ `
uniform float uMode;  // 0 Magnet, 1 Homing-Klinge, 2 Schrumpf
uniform float uSpeed;
void main() {
  float u = vUv.x;
  float v = vUv.y;
  float I;
  if (uMode < 0.5) {
    float dash = smoothstep(0.2, 0.5, fract(u * 10.0 - uTime * uSpeed)) * smoothstep(0.95, 0.6, fract(u * 10.0 - uTime * uSpeed));
    I = 0.35 + 1.4 * dash;
  } else if (uMode < 1.5) {
    float saw = fract(u * 14.0 + uTime * uSpeed);
    I = 0.4 + 1.8 * pow(saw, 3.0);
  } else {
    float dash = step(0.5, fract(u * 24.0 + uTime * uSpeed));
    I = 0.6 + 1.2 * dash;
  }
  float tube = 1.0 - abs(v - 0.5) * 2.0;
  I *= 0.4 + 0.6 * tube;
  vec3 col = mix(uCol, uCol2, clamp(I - 1.0, 0.0, 1.0));
  gl_FragColor = vec4(col * I * uAlpha, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const POINTS_VERT = /* glsl */ `
${BEND_GLSL}
attribute vec4 aSeed;   // x Phase, y Radius-Faktor, z Höhe, w Typ
uniform float uTime;
uniform float uMode;    // 0 Magnet-Funken, 1 x2-Orbs
uniform float uScale;
varying float vA;
varying float vT;
void main() {
  vec3 pos;
  float size;
  if (uMode < 0.5) {
    float t = fract(uTime * (0.55 + 0.4 * aSeed.y) + aSeed.x);
    float ang = aSeed.x * 6.2831 + t * 5.5;
    float r = mix(2.3, 1.05, t * t);
    pos = vec3(cos(ang) * r, (aSeed.z - 0.5) * 1.6 * (1.0 - t), sin(ang) * r);
    size = 0.07 * (0.5 + t);
    vA = smoothstep(0.0, 0.2, t) * smoothstep(1.0, 0.85, t);
  } else {
    float lag = aSeed.w * 0.11;
    float ang = (uTime - lag) * 3.2 + aSeed.x * 3.14159;
    pos = vec3(cos(ang) * 1.45, 0.25 + 0.12 * sin(ang * 2.0 + aSeed.x * 3.0), sin(ang) * 1.45);
    size = 0.12 * (1.0 - aSeed.w * 0.14);
    vA = 1.0 - aSeed.w * 0.15;
  }
  vT = aSeed.w;
  vec4 wp = dd_bend(modelMatrix * vec4(pos, 1.0));
  vec4 mv = viewMatrix * wp;
  float sc = length(modelMatrix[0].xyz);
  gl_PointSize = size * sc * uScale / max(-mv.z, 0.1);
  gl_Position = projectionMatrix * mv;
}`;
const POINTS_FRAG = /* glsl */ `
uniform vec3 uCol;
uniform vec3 uCol2;
uniform float uAlpha;
varying float vA;
varying float vT;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r = dot(c, c);
  if (r > 1.0) discard;
  float core = exp(-r * 7.0);
  float glow = exp(-r * 2.2) * 0.5;
  vec3 col = mix(uCol2, uCol, smoothstep(0.0, 0.6, r));
  gl_FragColor = vec4(col * (core * 2.4 + glow) * vA * uAlpha, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const STREAK_VERT = /* glsl */ `
${BEND_GLSL}
attribute vec3 aLine;   // x Winkel, y Phase, z Länge
uniform float uTime;
varying float vA;
varying float vU;
void main() {
  float t = fract(uTime * 2.6 + aLine.y);
  float r = 1.35 + 0.25 * fract(aLine.y * 7.0);
  float zc = mix(-0.6, 3.2, t);
  vec3 pos = vec3(cos(aLine.x) * r, sin(aLine.x) * r * 0.85 + 0.1, zc + position.y * aLine.z);
  vec4 wp = dd_bend(modelMatrix * vec4(pos, 1.0));
  vec4 mv = viewMatrix * wp;
  vec3 dirV = normalize((viewMatrix * modelMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
  vec3 side = normalize(cross(dirV, normalize(mv.xyz)));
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
  gl_FragColor = vec4(uCol * f * vA * 1.6 * uAlpha, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ─── geteilte Geometrien ───
let G = null;
function geos() {
  if (G) return G;
  const sphere = new THREE.SphereGeometry(1, 40, 28);
  const torus = new THREE.TorusGeometry(1, 0.028, 8, 128);
  const torusThick = new THREE.TorusGeometry(1, 0.06, 6, 128);
  // Magnet-Funken
  const nSp = 36;
  const spark = new THREE.BufferGeometry();
  const sp = new Float32Array(nSp * 3), ss = new Float32Array(nSp * 4);
  for (let i = 0; i < nSp; i++) { ss[i * 4] = (i * 0.618034) % 1; ss[i * 4 + 1] = ((i * 0.37) % 1); ss[i * 4 + 2] = ((i * 0.7548) % 1); ss[i * 4 + 3] = 0; }
  spark.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  spark.setAttribute('aSeed', new THREE.BufferAttribute(ss, 4));
  // x2-Orbs mit Schweif (2 Orbs × 7 Punkte)
  const orb = new THREE.BufferGeometry();
  const op = new Float32Array(14 * 3), os = new Float32Array(14 * 4);
  for (let o = 0; o < 2; o++) for (let k = 0; k < 7; k++) { const i = o * 7 + k; os[i * 4] = o; os[i * 4 + 3] = k; }
  orb.setAttribute('position', new THREE.BufferAttribute(op, 3));
  orb.setAttribute('aSeed', new THREE.BufferAttribute(os, 4));
  // Dash-Streaks: 14 Linien-Quads
  const nL = 14;
  const st = new THREE.BufferGeometry();
  const pos = [], line = [], idx = [];
  for (let i = 0; i < nL; i++) {
    const a = (i / nL) * Math.PI * 2 + (i % 3) * 0.3, ph = (i * 0.618034) % 1, len = 1.2 + (i % 4) * 0.35;
    const b = i * 4;
    for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(x, y, 0); line.push(a, ph, len); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  st.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  st.setAttribute('aLine', new THREE.Float32BufferAttribute(line, 3));
  st.setIndex(idx);
  G = { sphere, torus, torusThick, spark, orb, streaks: st };
  return G;
}

function fxMat(frag, uniforms, vert = MESH_VERT, extra = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms, vertexShader: vert, fragmentShader: frag,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...extra,
  });
  return m;
}

function damp(cur, target, rate, dt) { return target + (cur - target) * Math.exp(-rate * dt); }

export function createBallFX(timeUniform) {
  const g = geos();
  const group = new THREE.Group();
  group.name = 'ball-fx';
  const col = (c) => ({ value: new THREE.Color(c) });

  // Schild
  const shieldU = { uTime: timeUniform, uAlpha: { value: 0 }, uCol: col('#5fd8ff'), uCol2: col('#e6fbff') };
  const shield = new THREE.Mesh(g.sphere, fxMat(SHIELD_FRAG, shieldU));
  shield.scale.setScalar(1.6); shield.renderOrder = 6; shield.frustumCulled = false;

  // Dash-Aura + Streaks
  const dashU = { uTime: timeUniform, uAlpha: { value: 0 }, uCol: col('#39e6ff'), uCol2: col('#ffffff') };
  const dash = new THREE.Mesh(g.sphere, fxMat(DASH_FRAG, dashU));
  dash.scale.set(1.28, 1.28, 2.3); dash.position.z = 1.05; dash.renderOrder = 5; dash.frustumCulled = false;
  const streakU = { uTime: timeUniform, uAlpha: { value: 0 }, uCol: col('#9ff4ff') };
  const streaks = new THREE.Mesh(g.streaks, fxMat(STREAK_FRAG, streakU, STREAK_VERT, { side: THREE.DoubleSide }));
  streaks.renderOrder = 5; streaks.frustumCulled = false;

  // Magnet: 3 Ringe + Funken
  const magU = { uTime: timeUniform, uAlpha: { value: 0 }, uCol: col('#c04bff'), uCol2: col('#ffb8f4'), uMode: { value: 0 }, uSpeed: { value: 1.6 } };
  const magMat = fxMat(RING_FRAG, magU);
  const magnet = new THREE.Group();
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const piv = new THREE.Group();
    const r = new THREE.Mesh(g.torus, magMat);
    r.scale.setScalar(1.75 + i * 0.12);
    r.frustumCulled = false; r.renderOrder = 5;
    piv.rotation.set(i * 1.05 + 0.3, i * 0.7, i * 0.45);
    piv.add(r); magnet.add(piv); rings.push(piv);
  }
  const sparkU = { uTime: timeUniform, uAlpha: { value: 0 }, uCol: col('#c04bff'), uCol2: col('#fff0ff'), uMode: { value: 0 }, uScale: { value: 900 } };
  const sparks = new THREE.Points(g.spark, fxMat(POINTS_FRAG, sparkU, POINTS_VERT));
  sparks.frustumCulled = false; sparks.renderOrder = 6;
  magnet.add(sparks);

  // x2-Orbs
  const orbU = { uTime: timeUniform, uAlpha: { value: 0 }, uCol: col('#ffb020'), uCol2: col('#fff6d0'), uMode: { value: 1 }, uScale: { value: 900 } };
  const orbs = new THREE.Points(g.orb, fxMat(POINTS_FRAG, orbU, POINTS_VERT));
  orbs.frustumCulled = false; orbs.renderOrder = 6;

  // Homing-Klingenring (in der YZ-Ebene, dreht mit der Rollrichtung)
  const homU = { uTime: timeUniform, uAlpha: { value: 0 }, uCol: col('#39e6ff'), uCol2: col('#ffffff'), uMode: { value: 1 }, uSpeed: { value: 3.0 } };
  const homing = new THREE.Mesh(g.torusThick, fxMat(RING_FRAG, homU));
  homing.rotation.y = Math.PI / 2; homing.scale.setScalar(1.3); homing.frustumCulled = false; homing.renderOrder = 5;

  // Schrumpf-Ring (horizontal)
  const shrU = { uTime: timeUniform, uAlpha: { value: 0 }, uCol: col('#39e6ff'), uCol2: col('#ffffff'), uMode: { value: 2 }, uSpeed: { value: 1.5 } };
  const shrink = new THREE.Mesh(g.torus, fxMat(RING_FRAG, shrU));
  shrink.rotation.x = Math.PI / 2; shrink.frustumCulled = false; shrink.renderOrder = 5;

  group.add(shield, dash, streaks, magnet, orbs, homing, shrink);
  for (const o of [shield, dash, streaks, magnet, orbs, homing, shrink]) o.visible = false;

  const lv = { shield: 0, dash: 0, magnet: 0, mult: 0, homing: 0, shrinkRing: 0 };
  let prevShrink = 0, shrinkPulse = 0;

  function setAccent(a, a2) {
    dashU.uCol.value.set(a); streakU.uCol.value.set(a).lerp(new THREE.Color('#ffffff'), 0.35);
    homU.uCol.value.set(a); shrU.uCol.value.set(a);
    dashU.uCol2.value.set(a2 || '#ffffff').lerp(new THREE.Color('#ffffff'), 0.5);
  }

  function update(dt, st, roll, time) {
    lv.shield = damp(lv.shield, st.shield ? 1 : 0, st.shield ? 10 : 6, dt);
    lv.dash = damp(lv.dash, st.dash ? 1 : 0, st.dash ? 9 : 5, dt);
    lv.magnet = damp(lv.magnet, st.magnet ? 1 : 0, 6, dt);
    lv.mult = damp(lv.mult, (st.multiplier || 1) > 1 ? 1 : 0, 5, dt);
    lv.homing = damp(lv.homing, st.homing ? 1 : 0, st.homing ? 14 : 7, dt);
    const sh = st.shrink || 0;
    if (sh > prevShrink + 0.001) shrinkPulse = Math.min(1, shrinkPulse + (sh - prevShrink) * 3);
    prevShrink = sh;
    shrinkPulse = damp(shrinkPulse, 0, 3, dt);
    lv.shrinkRing = damp(lv.shrinkRing, sh > 0.05 ? 0.45 + shrinkPulse : shrinkPulse, 10, dt);

    // Schild: Aufbau-Puls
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
    if (homing.visible) { homU.uAlpha.value = lv.homing; homing.rotation.x = roll * 0.5; homing.scale.setScalar(1.3 + (1 - lv.homing) * 0.6); }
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
