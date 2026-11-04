// Partikel-Effekte (GPU-freundlich): wenige Draw-Calls.
//  - PointPool (additiv)   : Glühen, Funken-Streifen (geschwindigkeits-gestreckt), Sterne, Ringe, Hex-Splitter
//  - PointPool (normal)    : Rauch, Staub, Konfetti
//  - Ring-Pool (Instanced) : Schockwellen (Boden oder zur Kamera)
//  - Debris-Pool (Instanced): herausfliegende Kristall-/Glut-Splitter mit Schwerkraft & Abprallen
// Alle Shader machen die Curved-World-Biegung mit (BEND_GLSL / dd_bend). Partikel wandern mit scroll (+Z).
import * as THREE from 'three';
import { BEND_GLSL, bendUniform, patchShader } from '../core/bend.js';

// ---------------------------------------------------------------- Point-Shader
const POINT_VERT = /* glsl */`
${BEND_GLSL}
attribute vec4 aColor;
attribute vec4 aMisc;   // x = Größe (m), y = Form, z = Rotation, w = aux (Streckung / Flip)
attribute vec3 aVel;
uniform float uScale;
uniform vec2 uViewport;
varying vec4 vColor;
varying float vShape;
varying vec2 vRot;
varying float vAux;
#include <fog_pars_vertex>
void main() {
  vec4 wp = dd_bend(modelMatrix * vec4(position, 1.0));
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  float dist = max(0.05, -mvPosition.z);
  float px = aMisc.x * uScale / dist;
  float ang = aMisc.z;
  float aux = aMisc.w;
  if (aMisc.y > 0.5 && aMisc.y < 1.5) {
    // Funken-Streifen: Richtung = projizierte Geschwindigkeit
    vec4 wp2 = dd_bend(modelMatrix * vec4(position + aVel * 0.016, 1.0));
    vec4 c2 = projectionMatrix * viewMatrix * wp2;
    vec2 d = (c2.xy / max(c2.w, 0.01) - gl_Position.xy / max(gl_Position.w, 0.01)) * uViewport * 0.5;
    float len = length(d) * aMisc.w;
    if (len > 0.01) ang = atan(d.y, d.x);
    float st = clamp(1.0 + len / max(px, 1.0), 1.0, 10.0);
    aux = st;
    px *= st;
  }
  gl_PointSize = clamp(px, 0.0, 600.0);
  vColor = aColor;
  vShape = aMisc.y;
  vRot = vec2(cos(ang), sin(ang));
  vAux = aux;
  #include <fog_vertex>
}`;

const POINT_FRAG = /* glsl */`
varying vec4 vColor;
varying float vShape;
varying vec2 vRot;
varying float vAux;
#include <fog_pars_fragment>
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  p.y = -p.y;
  vec2 q = vec2(p.x * vRot.x + p.y * vRot.y, -p.x * vRot.y + p.y * vRot.x);
  float d = length(p);
  float a = 0.0;
  vec3 col = vColor.rgb;
  int shape = int(vShape + 0.5);
  if (shape == 0) {            // weiches Glühen mit heißem Kern
    a = exp(-d * d * 5.0) * (1.0 - smoothstep(0.85, 1.0, d));
    col *= 1.0 + 1.5 * exp(-d * d * 30.0);
  } else if (shape == 1) {     // Funken-Streifen
    vec2 s = vec2(q.x, q.y * vAux);
    float e = length(s);
    a = (1.0 - smoothstep(0.25, 1.0, e)) * smoothstep(-1.0, 0.2, q.x);
    col *= 1.0 + 1.2 * (1.0 - smoothstep(0.0, 0.5, e));
  } else if (shape == 2) {     // 4-Strahl-Stern
    float c1 = max(0.0, 1.0 - abs(q.y) * 9.0) * (1.0 - smoothstep(0.0, 1.0, abs(q.x)));
    float c2 = max(0.0, 1.0 - abs(q.x) * 9.0) * (1.0 - smoothstep(0.0, 1.0, abs(q.y)));
    a = clamp(c1 + c2 + exp(-d * d * 18.0), 0.0, 1.0);
    col *= 1.0 + 2.0 * exp(-d * d * 40.0);
  } else if (shape == 3) {     // Rauch / Staub (weich, leicht schattiert)
    float n = sin(q.x * 7.0 + vRot.x * 3.0) * sin(q.y * 6.0 - vRot.y * 2.0) * 0.08;
    a = 1.0 - smoothstep(0.35 + n, 1.0, d);
    col *= 0.82 + 0.3 * clamp(0.5 + 0.6 * p.y, 0.0, 1.0);
  } else if (shape == 4) {     // Konfetti (Rechteck mit Flip)
    vec2 r = abs(q) - vec2(0.85, 0.42 * abs(vAux) + 0.06);
    a = 1.0 - smoothstep(-0.06, 0.04, max(r.x, r.y));
    col *= 0.75 + 0.35 * abs(vAux);
  } else if (shape == 5) {     // Ring
    a = (1.0 - smoothstep(0.0, 0.16, abs(d - 0.72))) + 0.25 * exp(-d * d * 6.0);
  } else {                     // Hex-/Rauten-Splitter
    float h = max(abs(q.x) * 0.866 + abs(q.y) * 0.5, abs(q.y));
    a = 1.0 - smoothstep(0.55, 0.75, h);
    col *= 0.8 + 0.8 * (1.0 - smoothstep(0.0, 0.6, h)) + 0.4 * step(0.6, h);
  }
  a *= vColor.a;
  if (a < 0.004) discard;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogF = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogF = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    #ifdef ADDITIVE
      col *= 1.0 - fogF;
    #else
      col = mix(col, fogColor, fogF);
    #endif
  #endif
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const _vp = new THREE.Vector2();
function makePointsMaterial(additive) {
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uScale: { value: 600 }, uViewport: { value: new THREE.Vector2(1280, 720) } }]);
  uniforms.uBend = bendUniform;
  const m = new THREE.ShaderMaterial({
    uniforms, vertexShader: POINT_VERT, fragmentShader: POINT_FRAG,
    transparent: true, depthWrite: false, fog: true,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    defines: additive ? { ADDITIVE: 1 } : {},
  });
  return m;
}

export const SHAPE = { glow: 0, streak: 1, star: 2, smoke: 3, confetti: 4, ring: 5, hex: 6 };

/**
 * Pool aus Punkt-Partikeln (CPU-Simulation, ein Draw-Call). Swap-Remove, drawRange = aktive Anzahl.
 * spawn(o): o = { x,y,z, vx,vy,vz, life, size0, size1, r,g,b, a, shape, rot, spin, aux, grav, drag, bounce, fade, scroll }
 */
export class PointPool {
  constructor(capacity, additive) {
    this.cap = capacity; this.n = 0;
    const N = capacity;
    this.P = new Float32Array(N * 3); this.V = new Float32Array(N * 3);
    this.C = new Float32Array(N * 4);   // rgb + a0
    this.L = new Float32Array(N * 4);   // age, life, size0, size1
    this.M = new Float32Array(N * 4);   // shape, rot, spin, aux
    this.F = new Float32Array(N * 4);   // grav, drag, bounce, fade
    this.S = new Float32Array(N);       // scroll-Faktor
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aMisc = new THREE.BufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aVel = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos); g.setAttribute('aColor', this.aCol);
    g.setAttribute('aMisc', this.aMisc); g.setAttribute('aVel', this.aVel);
    g.setDrawRange(0, 0);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.material = makePointsMaterial(additive);
    const pts = new THREE.Points(g, this.material);
    pts.frustumCulled = false;
    pts.renderOrder = additive ? 20 : 19;
    const u = this.material.uniforms;
    pts.onBeforeRender = (renderer, scene, camera) => {
      renderer.getDrawingBufferSize(_vp);
      const rt = renderer.getRenderTarget();
      if (rt) _vp.set(rt.width, rt.height);
      u.uViewport.value.copy(_vp);
      u.uScale.value = _vp.y * 0.5 * camera.projectionMatrix.elements[5];
    };
    this.points = pts;
    this.geometry = g;
  }
  spawn(o) {
    let i = this.n;
    if (i >= this.cap) i = (Math.random() * this.cap) | 0; // voll: zufälligen überschreiben
    else this.n++;
    const i3 = i * 3, i4 = i * 4;
    this.P[i3] = o.x; this.P[i3 + 1] = o.y; this.P[i3 + 2] = o.z;
    this.V[i3] = o.vx || 0; this.V[i3 + 1] = o.vy || 0; this.V[i3 + 2] = o.vz || 0;
    this.C[i4] = o.r; this.C[i4 + 1] = o.g; this.C[i4 + 2] = o.b; this.C[i4 + 3] = o.a === undefined ? 1 : o.a;
    this.L[i4] = 0; this.L[i4 + 1] = o.life || 0.5; this.L[i4 + 2] = o.size0 || 0.2; this.L[i4 + 3] = o.size1 === undefined ? (o.size0 || 0.2) : o.size1;
    this.M[i4] = o.shape || 0; this.M[i4 + 1] = o.rot || 0; this.M[i4 + 2] = o.spin || 0; this.M[i4 + 3] = o.aux || 0;
    this.F[i4] = o.grav || 0; this.F[i4 + 1] = o.drag || 0; this.F[i4 + 2] = o.bounce || 0; this.F[i4 + 3] = o.fade || 0;
    this.S[i] = o.scroll === undefined ? 1 : o.scroll;
  }
  _kill(i) {
    const j = --this.n;
    if (i === j) return;
    const i3 = i * 3, j3 = j * 3, i4 = i * 4, j4 = j * 4;
    for (let k = 0; k < 3; k++) { this.P[i3 + k] = this.P[j3 + k]; this.V[i3 + k] = this.V[j3 + k]; }
    for (let k = 0; k < 4; k++) { this.C[i4 + k] = this.C[j4 + k]; this.L[i4 + k] = this.L[j4 + k]; this.M[i4 + k] = this.M[j4 + k]; this.F[i4 + k] = this.F[j4 + k]; }
    this.S[i] = this.S[j];
  }
  update(dt, scroll) {
    const { P, V, C, L, M, F, S } = this;
    const ap = this.aPos.array, ac = this.aCol.array, am = this.aMisc.array, av = this.aVel.array;
    let i = 0;
    while (i < this.n) {
      const i3 = i * 3, i4 = i * 4;
      const age = L[i4] + dt, life = L[i4 + 1];
      if (age >= life) { this._kill(i); continue; }
      L[i4] = age;
      const t = age / life;
      const drag = F[i4 + 1];
      const damp = drag > 0 ? Math.max(0, 1 - drag * dt) : 1;
      V[i3] *= damp; V[i3 + 1] = (V[i3 + 1] - F[i4] * dt) * damp; V[i3 + 2] *= damp;
      P[i3] += V[i3] * dt; P[i3 + 1] += V[i3 + 1] * dt; P[i3 + 2] += V[i3 + 2] * dt + scroll * S[i];
      if (F[i4 + 2] > 0 && P[i3 + 1] < 0.03) { P[i3 + 1] = 0.03; V[i3 + 1] = Math.abs(V[i3 + 1]) * F[i4 + 2]; V[i3] *= 0.7; V[i3 + 2] *= 0.7; }
      M[i4 + 1] += M[i4 + 2] * dt;
      // Alpha-Kurven: 0 = linear aus, 1 = Rauch (ein-/ausblenden), 2 = Funkeln, 3 = spät ausblenden
      const fm = F[i4 + 3];
      let al;
      if (fm === 1) al = Math.min(1, t * 6) * (1 - t) * (1 - t);
      else if (fm === 2) al = (1 - t) * (0.6 + 0.4 * Math.sin(age * 40 + i));
      else if (fm === 3) al = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      else al = (1 - t) * (1 - t * 0.5);
      const e = 1 - (1 - t) * (1 - t);
      const size = L[i4 + 2] + (L[i4 + 3] - L[i4 + 2]) * e;
      const o = i * 3, o4 = i * 4;
      ap[o] = P[i3]; ap[o + 1] = P[i3 + 1]; ap[o + 2] = P[i3 + 2];
      av[o] = V[i3]; av[o + 1] = V[i3 + 1]; av[o + 2] = V[i3 + 2];
      ac[o4] = C[i4]; ac[o4 + 1] = C[i4 + 1]; ac[o4 + 2] = C[i4 + 2]; ac[o4 + 3] = C[i4 + 3] * al;
      am[o4] = size; am[o4 + 1] = M[i4]; am[o4 + 2] = M[i4 + 1];
      am[o4 + 3] = M[i4] === 4 ? Math.cos(M[i4 + 1] * 1.7 + i) : M[i4 + 3];
      i++;
    }
    const n = this.n;
    this.geometry.setDrawRange(0, n);
    if (n > 0) {
      for (const [a, s] of [[this.aPos, 3], [this.aCol, 4], [this.aMisc, 4], [this.aVel, 3]]) {
        a.clearUpdateRanges(); a.addUpdateRange(0, n * s); a.needsUpdate = true;
      }
    }
  }
  clear() { this.n = 0; this.geometry.setDrawRange(0, 0); }
}

// ---------------------------------------------------------------- Ring-Pool (Schockwellen)
const RING_VERT = /* glsl */`
${BEND_GLSL}
attribute vec4 iColor;
attribute vec2 iParam;
varying vec2 vUv;
varying vec4 vCol;
varying vec2 vParam;
#include <fog_pars_vertex>
void main() {
  vUv = uv; vCol = iColor; vParam = iParam;
  vec4 wp = dd_bend(modelMatrix * instanceMatrix * vec4(position, 1.0));
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const RING_FRAG = /* glsl */`
varying vec2 vUv;
varying vec4 vCol;
varying vec2 vParam;
#include <fog_pars_fragment>
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float th = vParam.x;
  float ring = smoothstep(1.0 - th, 1.0 - th * 0.35, d) * (1.0 - smoothstep(0.97, 1.0, d));
  float inner = (1.0 - smoothstep(0.0, 1.0 - th, d)) * vParam.y;
  float a = (ring + inner * 0.25) * vCol.a;
  if (a < 0.004) discard;
  vec3 col = vCol.rgb * (1.0 + ring * 0.8);
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogF = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogF = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    col *= 1.0 - fogF;
  #endif
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const Q_GROUND = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const Q_FACE = new THREE.Quaternion();

class RingPool {
  constructor(cap) {
    this.cap = cap; this.n = 0;
    this.D = new Float32Array(cap * 12); // x,y,z, r0,r1, age,life, r,g,b,a, orient
    this.T = new Float32Array(cap * 2);  // thickness, fill
    const geo = new THREE.PlaneGeometry(1, 1);
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog]);
    uniforms.uBend = bendUniform;
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: RING_VERT, fragmentShader: RING_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true });
    this.iColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.iParam = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iColor', this.iColor); geo.setAttribute('iParam', this.iParam);
    const mesh = new THREE.InstancedMesh(geo, mat, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 21;
    this.mesh = mesh;
  }
  spawn(x, y, z, r0, r1, life, r, g, b, a, orient, thick = 0.18, fill = 0.4) {
    let i = this.n;
    if (i >= this.cap) i = 0; else this.n++;
    const D = this.D, k = i * 12;
    D[k] = x; D[k + 1] = y; D[k + 2] = z; D[k + 3] = r0; D[k + 4] = r1; D[k + 5] = 0; D[k + 6] = life;
    D[k + 7] = r; D[k + 8] = g; D[k + 9] = b; D[k + 10] = a; D[k + 11] = orient;
    this.T[i * 2] = thick; this.T[i * 2 + 1] = fill;
  }
  update(dt, scroll) {
    const D = this.D, T = this.T, mesh = this.mesh, col = this.iColor.array, par = this.iParam.array;
    let i = 0;
    while (i < this.n) {
      const k = i * 12;
      D[k + 5] += dt;
      if (D[k + 5] >= D[k + 6]) {
        const j = --this.n;
        if (j !== i) { for (let q = 0; q < 12; q++) D[k + q] = D[j * 12 + q]; T[i * 2] = T[j * 2]; T[i * 2 + 1] = T[j * 2 + 1]; }
        continue;
      }
      D[k + 2] += scroll;
      const t = D[k + 5] / D[k + 6];
      const e = 1 - Math.pow(1 - t, 3);
      const r = D[k + 3] + (D[k + 4] - D[k + 3]) * e;
      _p.set(D[k], D[k + 1], D[k + 2]);
      _s.set(r * 2, r * 2, 1);
      _m4.compose(_p, D[k + 11] > 0.5 ? Q_FACE : Q_GROUND, _s);
      mesh.setMatrixAt(i, _m4);
      const al = D[k + 10] * (1 - t) * (1 - t * 0.3);
      col[i * 4] = D[k + 7]; col[i * 4 + 1] = D[k + 8]; col[i * 4 + 2] = D[k + 9]; col[i * 4 + 3] = al;
      par[i * 2] = T[i * 2] * (1 - t * 0.5); par[i * 2 + 1] = T[i * 2 + 1] * (1 - t);
      i++;
    }
    mesh.count = this.n;
    if (this.n) { mesh.instanceMatrix.needsUpdate = true; this.iColor.needsUpdate = true; this.iParam.needsUpdate = true; }
  }
  clear() { this.n = 0; this.mesh.count = 0; }
}

// ---------------------------------------------------------------- Debris-Pool (Kristall-/Glut-Splitter)
const _e = new THREE.Euler(), _c = new THREE.Color();
class DebrisPool {
  constructor(cap) {
    this.cap = cap; this.n = 0;
    this.D = new Float32Array(cap * 16); // x,y,z, vx,vy,vz, rx,ry,rz, wx,wy,wz, age,life,size,bounce
    this.Col = new Float32Array(cap * 3);
    // facettierter Splitter (Bipyramide)
    const g = new THREE.OctahedronGeometry(0.5, 0);
    g.scale(0.55, 1.0, 0.55);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 1.3, roughness: 0.15, metalness: 0.3, flatShading: true });
    mat.onBeforeCompile = (shader) => {
      patchShader(shader, mat);
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n#if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)\n totalEmissiveRadiance *= vColor.rgb;\n#endif');
    };
    mat.customProgramCacheKey = () => 'b|fxDebris';
    const mesh = new THREE.InstancedMesh(g, mat, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0; mesh.frustumCulled = false;
    this.mesh = mesh;
  }
  spawn(x, y, z, vx, vy, vz, size, life, r, g, b, bounce = 0.45) {
    let i = this.n;
    if (i >= this.cap) i = (Math.random() * this.cap) | 0; else this.n++;
    const D = this.D, k = i * 16;
    D[k] = x; D[k + 1] = y; D[k + 2] = z; D[k + 3] = vx; D[k + 4] = vy; D[k + 5] = vz;
    D[k + 6] = Math.random() * 6; D[k + 7] = Math.random() * 6; D[k + 8] = Math.random() * 6;
    D[k + 9] = (Math.random() - 0.5) * 18; D[k + 10] = (Math.random() - 0.5) * 18; D[k + 11] = (Math.random() - 0.5) * 18;
    D[k + 12] = 0; D[k + 13] = life; D[k + 14] = size; D[k + 15] = bounce;
    this.Col[i * 3] = r; this.Col[i * 3 + 1] = g; this.Col[i * 3 + 2] = b;
  }
  update(dt, scroll) {
    const D = this.D, mesh = this.mesh, C = this.Col, ic = mesh.instanceColor.array;
    let i = 0;
    while (i < this.n) {
      const k = i * 16;
      D[k + 12] += dt;
      if (D[k + 12] >= D[k + 13]) {
        const j = --this.n;
        if (j !== i) { for (let q = 0; q < 16; q++) D[k + q] = D[j * 16 + q]; C[i * 3] = C[j * 3]; C[i * 3 + 1] = C[j * 3 + 1]; C[i * 3 + 2] = C[j * 3 + 2]; }
        continue;
      }
      D[k + 4] -= 22 * dt;
      const damp = 1 - 0.6 * dt;
      D[k + 3] *= damp; D[k + 5] *= damp;
      D[k] += D[k + 3] * dt; D[k + 1] += D[k + 4] * dt; D[k + 2] += D[k + 5] * dt + scroll;
      if (D[k + 1] < 0.06 && D[k + 15] > 0) { D[k + 1] = 0.06; D[k + 4] = Math.abs(D[k + 4]) * D[k + 15]; D[k + 3] *= 0.6; D[k + 5] *= 0.6; D[k + 9] *= 0.6; D[k + 11] *= 0.6; }
      D[k + 6] += D[k + 9] * dt; D[k + 7] += D[k + 10] * dt; D[k + 8] += D[k + 11] * dt;
      const t = D[k + 12] / D[k + 13];
      const sc = D[k + 14] * (t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25);
      _e.set(D[k + 6], D[k + 7], D[k + 8]);
      _q.setFromEuler(_e);
      _p.set(D[k], D[k + 1], D[k + 2]);
      _s.set(sc, sc, sc);
      _m4.compose(_p, _q, _s);
      mesh.setMatrixAt(i, _m4);
      ic[i * 3] = C[i * 3]; ic[i * 3 + 1] = C[i * 3 + 1]; ic[i * 3 + 2] = C[i * 3 + 2];
      i++;
    }
    mesh.count = this.n;
    if (this.n) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
  }
  clear() { this.n = 0; this.mesh.count = 0; }
}

// ---------------------------------------------------------------- Hilfen
const rnd = (a, b) => a + Math.random() * (b - a);
const _dir = new THREE.Vector3();
function randDir(out, upBias = 0) {
  const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
  out.set(r * Math.cos(th), u, r * Math.sin(th));
  if (upBias) { out.y = Math.abs(out.y) * upBias + out.y * (1 - upBias); out.normalize(); }
  return out;
}
function toColor(c, def) {
  if (c === undefined || c === null) return _c.set(def);
  if (c.isColor) return _c.copy(c);
  return _c.set(c);
}

/** Lokaler Emitter (z. B. für den Boss): Points-Objekte in Objekt-Koordinaten, ohne scroll. */
export function createEmitter(capacity = 256) {
  const add = new PointPool(capacity, true);
  const norm = new PointPool(Math.max(32, capacity >> 1), false);
  const group = new THREE.Group();
  group.add(add.points, norm.points);
  return {
    group, add, norm,
    update(dt) { add.update(dt, 0); norm.update(dt, 0); },
    clear() { add.clear(); norm.clear(); },
  };
}

// ---------------------------------------------------------------- FX-System
export function createFX(scene) {
  const add = new PointPool(3200, true);
  const norm = new PointPool(1400, false);
  const rings = new RingPool(32);
  const debris = new DebrisPool(220);
  const group = new THREE.Group();
  group.name = 'fx';
  group.add(norm.points, add.points, rings.mesh, debris.mesh);
  if (scene) scene.add(group);

  const pending = [];
  const tmpC = new THREE.Color(), tmpC2 = new THREE.Color();

  // --- Grundbausteine
  function glow(p, n, col, { size = [0.15, 0.3], size1 = 0, speed = [1, 3], life = [0.3, 0.6], drag = 3, grav = 0, up = 0, spread = 0, shape = 0, fade = 0, k = 1, a = 1, bounce = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      randDir(_dir, up);
      const sp = rnd(speed[0], speed[1]);
      const s0 = rnd(size[0], size[1]);
      add.spawn({
        x: p.x + (spread ? (Math.random() - 0.5) * spread : 0), y: p.y + (spread ? (Math.random() - 0.5) * spread : 0), z: p.z + (spread ? (Math.random() - 0.5) * spread : 0),
        vx: _dir.x * sp, vy: _dir.y * sp, vz: _dir.z * sp,
        life: rnd(life[0], life[1]), size0: s0, size1: size1 ? s0 * size1 : s0 * 0.3,
        r: col.r * k, g: col.g * k, b: col.b * k, a, shape, rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 6,
        aux: shape === 1 ? 1.0 : 0, grav, drag, bounce, fade,
      });
    }
  }
  function sparks(p, n, col, { speed = [5, 10], life = [0.3, 0.6], size = [0.05, 0.09], grav = 18, up = 0.4, k = 2.5, stretch = 1.2, bounce = 0.35, drag = 0.8 } = {}) {
    for (let i = 0; i < n; i++) {
      randDir(_dir, up);
      const sp = rnd(speed[0], speed[1]);
      add.spawn({
        x: p.x, y: p.y, z: p.z, vx: _dir.x * sp, vy: _dir.y * sp, vz: _dir.z * sp,
        life: rnd(life[0], life[1]), size0: rnd(size[0], size[1]), size1: size[0] * 0.5,
        r: col.r * k, g: col.g * k, b: col.b * k, a: 1, shape: 1, aux: stretch, grav, drag, bounce, fade: 0,
      });
    }
  }
  function smoke(p, n, col, { size = [0.5, 0.9], grow = 2.4, speed = [0.5, 1.6], life = [0.8, 1.4], up = 0.7, rise = -1.5, spread = 0.4, a = 0.75, drag = 1.8 } = {}) {
    for (let i = 0; i < n; i++) {
      randDir(_dir, up);
      const sp = rnd(speed[0], speed[1]);
      const s0 = rnd(size[0], size[1]);
      const sh = rnd(0.8, 1.15);
      norm.spawn({
        x: p.x + (Math.random() - 0.5) * spread, y: p.y + (Math.random() - 0.5) * spread * 0.5, z: p.z + (Math.random() - 0.5) * spread,
        vx: _dir.x * sp, vy: _dir.y * sp, vz: _dir.z * sp, life: rnd(life[0], life[1]),
        size0: s0, size1: s0 * grow, r: col.r * sh, g: col.g * sh, b: col.b * sh, a,
        shape: 3, rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 1.5, grav: rise, drag, fade: 1,
      });
    }
  }
  function flash(p, col, size, life = 0.14, k = 3) {
    add.spawn({ x: p.x, y: p.y, z: p.z, life, size0: size, size1: size * 1.3, r: col.r * k, g: col.g * k, b: col.b * k, a: 1, shape: 0, fade: 0 });
  }
  function ring(p, col, r0, r1, life, orient, k = 2.2, thick = 0.2, fill = 0.35) {
    rings.spawn(p.x, orient ? p.y : Math.max(0.04, p.y), p.z, r0, r1, life, col.r * k, col.g * k, col.b * k, 1, orient, thick, fill);
  }
  function shards(p, n, col, { speed = [3, 7], up = 0.7, size = [0.12, 0.22], life = [0.9, 1.4], k = 1, bounce = 0.45, back = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      randDir(_dir, up);
      const sp = rnd(speed[0], speed[1]);
      debris.spawn(p.x, p.y, p.z, _dir.x * sp, _dir.y * sp + 2, _dir.z * sp + back, rnd(size[0], size[1]), rnd(life[0], life[1]), col.r * k, col.g * k, col.b * k, bounce);
    }
  }

  // --- Rezepte
  const RECIPES = {
    shard(p, o) {
      const c = toColor(o.color, '#2fe6ff'); tmpC.copy(c);
      flash(p, tmpC2.copy(tmpC).lerp(_c.set('#ffffff'), 0.5), 0.9 * o.scale, 0.12, 2.5);
      glow(p, Math.round(9 * o.n), tmpC, { size: [0.08, 0.16].map((v) => v * o.scale), speed: [2, 4.5], life: [0.25, 0.45], drag: 4, k: 2.5, up: 0.3 });
      glow(p, Math.round(3 * o.n), tmpC2.set('#ffffff'), { size: [0.25, 0.4].map((v) => v * o.scale), speed: [0.5, 1.5], life: [0.3, 0.45], shape: 2, size1: 0.2, k: 2.4 });
      ring(p, tmpC, 0.12 * o.scale, 0.7 * o.scale, 0.26, 1, 2.0, 0.22, 0.1);
    },
    prism(p, o) {
      flash(p, _c.set('#ffffff'), 1.8 * o.scale, 0.18, 2.6);
      for (let i = 0; i < Math.round(28 * o.n); i++) {
        tmpC.setHSL(Math.random(), 1, 0.6);
        glow(p, 1, tmpC, { size: [0.1, 0.22].map((v) => v * o.scale), speed: [2.5, 6], life: [0.4, 0.8], drag: 3, k: 2.6 });
      }
      for (let i = 0; i < 8; i++) { tmpC.setHSL(i / 8, 1, 0.65); glow(p, 1, tmpC, { size: [0.4, 0.6].map((v) => v * o.scale), speed: [1, 2.5], life: [0.5, 0.7], shape: 2, k: 2.5, size1: 0.2 }); }
      for (let i = 0; i < 3; i++) { tmpC.setHSL(i / 3, 1, 0.6); ring(p, tmpC, 0.2, (1.2 + i * 0.5) * o.scale, 0.35 + i * 0.08, 1, 2.2, 0.15, 0.05); }
      for (let i = 0; i < Math.round(6 * o.n); i++) { tmpC.setHSL(Math.random(), 1, 0.6); shards(p, 1, tmpC, { size: [0.08, 0.14], speed: [3, 5], k: 1.6 }); }
    },
    scatter(p, o) {
      const n = Math.max(4, Math.min(40, Math.round(o.count || 14)));
      const c = toColor(o.color, '#2fe6ff'); tmpC.copy(c);
      flash(p, _c.set('#ff5040'), 2.2 * o.scale, 0.16, 2.2);
      shards(p, n, tmpC, { speed: [4, 8], up: 0.8, size: [0.16, 0.26].map((v) => v * o.scale), life: [1.0, 1.6], k: 1.3, back: 3 });
      glow(p, Math.round(n * 1.2), tmpC, { size: [0.08, 0.16], speed: [3, 7], life: [0.3, 0.6], drag: 2.5, k: 2.6, up: 0.5 });
      ring(p, _c.set('#ff4a3a'), 0.3, 2.0 * o.scale, 0.35, 1, 2.0, 0.2, 0.2);
    },
    explosion(p, o) {
      const s = o.scale;
      const c = toColor(o.color, '#ff8a2a'); tmpC.copy(c);
      flash(p, _c.set('#fff2c0'), 3.2 * s, 0.14, 3.2);
      glow(p, Math.round(16 * o.n), tmpC, { size: [0.5, 0.9].map((v) => v * s), size1: 1.6, speed: [1.5, 4.5].map((v) => v * s), life: [0.35, 0.6], drag: 4.5, k: 2.6, spread: 0.4 * s });
      glow(p, Math.round(8 * o.n), _c.set('#ffd25a'), { size: [0.3, 0.5].map((v) => v * s), size1: 1.4, speed: [0.5, 2], life: [0.2, 0.35], drag: 4, k: 3.2 });
      sparks(p, Math.round(26 * o.n), _c.set('#ffb347'), { speed: [6, 13].map((v) => v * s), life: [0.4, 0.9], k: 2.8 });
      smoke(p, Math.round(9 * o.n), _c.set('#3a3438'), { size: [0.6, 1.0].map((v) => v * s), grow: 2.6, speed: [0.8, 2.2].map((v) => v * s), life: [0.9, 1.6], spread: 0.6 * s, a: 0.7 });
      ring(p, tmpC, 0.3 * s, 3.2 * s, 0.42, 0, 2.2, 0.16, 0.25);
      ring(p, _c.set('#ffe0a0'), 0.2 * s, 2.2 * s, 0.25, 1, 1.8, 0.12, 0.1);
      shards(p, Math.round(7 * o.n), _c.set('#ff6a1a'), { speed: [4, 9].map((v) => v * s), size: [0.1, 0.2].map((v) => v * s), k: 1.4, life: [0.7, 1.2] });
    },
    bigExplosion(p, o) {
      const s = o.scale;
      flash(p, _c.set('#ffffff'), 9 * s, 0.25, 3.5);
      RECIPES.explosion(p, { ...o, scale: 2.0 * s, n: 2 * o.n });
      ring(p, _c.set('#ff7a2a'), 0.5 * s, 9 * s, 0.7, 0, 2.6, 0.12, 0.2);
      ring(p, _c.set('#fff0c8'), 0.5 * s, 7 * s, 0.5, 1, 2.2, 0.1, 0.15);
      smoke(p, Math.round(26 * o.n), _c.set('#2d282c'), { size: [1.2, 2.0].map((v) => v * s), grow: 2.4, speed: [1.5, 4].map((v) => v * s), life: [1.6, 2.6], spread: 2 * s, a: 0.75 });
      for (let i = 0; i < 5; i++) {
        pending.push({ kind: 'explosion', x: p.x + (Math.random() - 0.5) * 4 * s, y: p.y + (Math.random() - 0.3) * 2.5 * s, z: p.z + (Math.random() - 0.5) * 2 * s, delay: 0.12 + i * 0.16, o: { scale: s * rnd(0.9, 1.4), n: 1 } });
      }
    },
    dust(p, o) {
      const c = toColor(o.color, '#d8c7a8');
      smoke(p, Math.round(7 * o.n), c, { size: [0.25, 0.45].map((v) => v * o.scale), grow: 2.6, speed: [0.6, 1.8], life: [0.5, 0.9], up: 0.6, rise: -0.6, spread: 0.3, a: 0.55 });
    },
    spark(p, o) {
      const c = toColor(o.color, '#ffd27a');
      flash(p, c, 0.7 * o.scale, 0.08, 2.5);
      sparks(p, Math.round(14 * o.n), c, { speed: [5, 10].map((v) => v * o.scale), life: [0.25, 0.55], k: 3 });
    },
    powerup(p, o) {
      const c = toColor(o.color, '#ffc531'); tmpC.copy(c);
      flash(p, tmpC2.copy(tmpC).lerp(_c.set('#ffffff'), 0.4), 2.4 * o.scale, 0.18, 2.8);
      ring(p, tmpC, 0.3, 2.4 * o.scale, 0.45, 1, 2.4, 0.18, 0.15);
      ring(p, tmpC, 0.3, 2.0 * o.scale, 0.5, 0, 2.0, 0.2, 0.2);
      glow(p, Math.round(30 * o.n), tmpC, { size: [0.08, 0.18], speed: [1.5, 4], life: [0.5, 0.9], drag: 1.5, grav: -4, k: 2.6, up: 0.6, spread: 0.6 });
      glow(p, Math.round(8 * o.n), tmpC2.copy(tmpC).lerp(_c.set('#ffffff'), 0.6), { size: [0.35, 0.55], speed: [1, 3], life: [0.4, 0.7], shape: 2, size1: 0.2, k: 2.6 });
    },
    shieldBreak(p, o) {
      const c = toColor(o.color, '#56b8ff'); tmpC.copy(c);
      flash(p, _c.set('#e0f4ff'), 3 * o.scale, 0.16, 2.8);
      ring(p, tmpC, 0.5, 3.0 * o.scale, 0.4, 1, 2.4, 0.14, 0.2);
      glow(p, Math.round(34 * o.n), tmpC, { size: [0.14, 0.26].map((v) => v * o.scale), size1: 0.6, speed: [4, 9], life: [0.4, 0.8], drag: 2, grav: 6, shape: 6, k: 2.4 });
      shards(p, Math.round(14 * o.n), tmpC2.copy(tmpC).lerp(_c.set('#ffffff'), 0.4), { speed: [4, 8], size: [0.12, 0.22], k: 1.2, life: [0.7, 1.1] });
    },
    confetti(p, o) {
      const cols = ['#ff3d63', '#ffc531', '#2fe6ff', '#7dff6a', '#b35cff', '#ffffff', '#ff8a2a'];
      const n = Math.round(90 * o.n);
      for (let i = 0; i < n; i++) {
        randDir(_dir, 0.9);
        const sp = rnd(4, 9) * o.scale;
        _c.set(cols[i % cols.length]);
        norm.spawn({
          x: p.x + (Math.random() - 0.5) * 0.6, y: p.y, z: p.z + (Math.random() - 0.5) * 0.6,
          vx: _dir.x * sp * 0.8, vy: Math.abs(_dir.y) * sp + 2, vz: _dir.z * sp * 0.8,
          life: rnd(2.2, 3.4), size0: rnd(0.12, 0.18) * o.scale, size1: rnd(0.12, 0.18) * o.scale,
          r: _c.r, g: _c.g, b: _c.b, a: 1, shape: 4, rot: Math.random() * 6.28, spin: rnd(-8, 8), grav: 7, drag: 1.6, fade: 3,
        });
      }
      glow(p, Math.round(12 * o.n), _c.set('#fff2c0'), { size: [0.3, 0.5], speed: [2, 5], life: [0.5, 0.9], shape: 2, k: 2.4, up: 0.7, size1: 0.3 });
    },
    speedpad(p, o) {
      const c = toColor(o.color, '#2ff3ff'); tmpC.copy(c);
      flash(p, tmpC, 1.6 * o.scale, 0.12, 2.4);
      for (let i = 0; i < Math.round(22 * o.n); i++) {
        add.spawn({ x: p.x + rnd(-1, 1), y: p.y + rnd(-0.3, 0.6), z: p.z + rnd(-0.5, 0.5), vx: rnd(-0.6, 0.6), vy: rnd(0.2, 1.2), vz: rnd(10, 22), life: rnd(0.25, 0.45), size0: rnd(0.05, 0.09), size1: 0.03, r: tmpC.r * 3, g: tmpC.g * 3, b: tmpC.b * 3, a: 1, shape: 1, aux: 1.6, drag: 0.5 });
      }
      ring(p, tmpC, 0.4, 2.2 * o.scale, 0.3, 0, 2.4, 0.18, 0.2);
    },
    trick(p, o) {
      const c = toColor(o.color, '#ffd23a'); tmpC.copy(c);
      glow(p, Math.round(12 * o.n), tmpC2.copy(tmpC).lerp(_c.set('#ffffff'), 0.3), { size: [0.3, 0.55].map((v) => v * o.scale), speed: [2, 4.5], life: [0.4, 0.7], drag: 3, shape: 2, k: 2.6, size1: 0.2, fade: 2 });
      glow(p, Math.round(14 * o.n), tmpC, { size: [0.08, 0.15], speed: [2, 5], life: [0.3, 0.6], drag: 3, k: 2.6 });
      ring(p, tmpC, 0.3, 1.6 * o.scale, 0.3, 1, 2.0, 0.15, 0.05);
    },
    dashBurst(p, o) {
      const c = toColor(o.color, '#7fd8ff'); tmpC.copy(c);
      flash(p, _c.set('#ffffff'), 3.0 * o.scale, 0.14, 2.6);
      ring(p, tmpC, 0.4, 4.5 * o.scale, 0.35, 1, 2.6, 0.12, 0.1);
      ring(p, _c.set('#ffffff'), 0.3, 3.0 * o.scale, 0.25, 1, 2.0, 0.08, 0.0);
      for (let i = 0; i < Math.round(36 * o.n); i++) {
        const a = Math.random() * Math.PI * 2, sp = rnd(9, 16) * o.scale;
        add.spawn({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rnd(3, 8), life: rnd(0.2, 0.4), size0: rnd(0.06, 0.1), size1: 0.03, r: tmpC.r * 3, g: tmpC.g * 3, b: tmpC.b * 3, a: 1, shape: 1, aux: 1.3, drag: 3 });
      }
    },
    landing(p, o) {
      const c = tmpC.copy(toColor(o.color, '#e6dccb'));
      ring({ x: p.x, y: 0.05, z: p.z }, _c.set('#ffffff'), 0.3, 1.7 * o.scale, 0.3, 0, 1.4, 0.16, 0.15);
      for (let i = 0; i < Math.round(10 * o.n); i++) {
        const a = Math.random() * Math.PI * 2, sp = rnd(1.5, 3.2) * o.scale;
        const s0 = rnd(0.22, 0.36) * o.scale;
        norm.spawn({ x: p.x + Math.cos(a) * 0.3, y: 0.12, z: p.z + Math.sin(a) * 0.3, vx: Math.cos(a) * sp, vy: rnd(0.3, 1.0), vz: Math.sin(a) * sp, life: rnd(0.45, 0.75), size0: s0, size1: s0 * 2.6, r: c.r, g: c.g, b: c.b, a: 0.5, shape: 3, rot: Math.random() * 6, spin: rnd(-1, 1), drag: 3.5, grav: -0.5, fade: 1 });
      }
    },
    homingHit(p, o) {
      const c = toColor(o.color, '#3dffb4'); tmpC.copy(c);
      flash(p, tmpC2.copy(tmpC).lerp(_c.set('#ffffff'), 0.5), 2.8 * o.scale, 0.14, 3);
      ring(p, tmpC, 0.2, 2.2 * o.scale, 0.3, 1, 2.6, 0.16, 0.15);
      sparks(p, Math.round(18 * o.n), tmpC, { speed: [6, 12], life: [0.25, 0.5], k: 3, grav: 6 });
      glow(p, Math.round(6 * o.n), tmpC2.copy(tmpC).lerp(_c.set('#ffffff'), 0.5), { size: [0.45, 0.7], speed: [1, 3], life: [0.3, 0.5], shape: 2, k: 2.6, size1: 0.2 });
    },
  };

  const _pp = new THREE.Vector3();
  const api = {
    group,
    /** burst(kind, position, { color, count, scale }) */
    burst(kind, position, opts = {}) {
      const fn = RECIPES[kind];
      if (!fn || !position) return;
      const scale = opts.scale || 1;
      const o = { color: opts.color, count: opts.count, scale, n: kind === 'scatter' ? 1 : (opts.count ? Math.max(0.2, opts.count / 10) : 1) };
      _pp.set(position.x, position.y, position.z);
      fn(_pp, o);
    },
    update(dt, scroll = 0) {
      if (!(dt > 0)) dt = 0;
      for (let i = pending.length - 1; i >= 0; i--) {
        const e = pending[i];
        e.z += scroll;
        e.delay -= dt;
        if (e.delay <= 0) { pending.splice(i, 1); _pp.set(e.x, e.y, e.z); RECIPES[e.kind](_pp, e.o); }
      }
      add.update(dt, scroll);
      norm.update(dt, scroll);
      rings.update(dt, scroll);
      debris.update(dt, scroll);
    },
    clear() { pending.length = 0; add.clear(); norm.clear(); rings.clear(); debris.clear(); },
    get count() { return add.n + norm.n + rings.n + debris.n; },
    dispose() { group.removeFromParent(); },
  };
  return api;
}
