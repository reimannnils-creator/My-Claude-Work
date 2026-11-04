// Leucht-Trail hinter der Kugel: Band aus Weltpunkten, das mit st.scroll nach +Z wandert.
// Das Mesh hängt an object3d (nur Translation); Vertex-Positionen = Weltpunkt - Kugelposition.
// Das Band richtet sich im Vertex-Shader zur Kamera aus. Keine Allokationen pro Frame.
import * as THREE from 'three';
import { BEND_GLSL } from '../../core/bend.js';

const N = 44;

const VERT = /* glsl */ `
${BEND_GLSL}
attribute vec3 aNext;
attribute float aSide;
attribute float aT;
uniform float uWidth;
varying float vT;
varying float vSide;
void main() {
  vec4 w0 = modelMatrix * vec4(position, 1.0);
  vec4 w1 = modelMatrix * vec4(aNext, 1.0);
  vec3 tang = w1.xyz - w0.xyz;
  if (dot(tang, tang) < 1e-8) tang = vec3(0.0, 0.0, 1.0);
  tang = normalize(tang);
  vec3 toCam = normalize(cameraPosition - w0.xyz);
  vec3 side = cross(tang, toCam);
  float sl = length(side);
  side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0);
  float w = uWidth * pow(1.0 - aT, 0.6) * smoothstep(0.0, 0.04, aT + 0.02);
  vec4 wp = vec4(w0.xyz + side * aSide * w, 1.0);
  wp = dd_bend(wp);
  vT = aT;
  vSide = aSide;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG = /* glsl */ `
uniform vec3 uCol;
uniform vec3 uCol2;
uniform float uAlpha;
uniform float uTime;
varying float vT;
varying float vSide;
void main() {
  float across = 1.0 - abs(vSide);
  float core = pow(across, 6.0);
  float soft = pow(across, 1.6);
  float fade = pow(clamp(1.0 - vT, 0.0, 1.0), 1.7);
  float flick = 0.85 + 0.15 * sin(vT * 40.0 - uTime * 30.0);
  vec3 col = mix(uCol, uCol2, smoothstep(0.0, 0.9, vT));
  vec3 c = col * soft * 0.9 * flick + vec3(1.0) * core * 0.9 * (1.0 - vT);
  gl_FragColor = vec4(c * fade * uAlpha, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createTrail(timeUniform) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 2 * 3);
  const nxt = new Float32Array(N * 2 * 3);
  const side = new Float32Array(N * 2);
  const tt = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { side[i * 2] = -1; side[i * 2 + 1] = 1; }
  const idx = [];
  for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const posAttr = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  const nxtAttr = new THREE.BufferAttribute(nxt, 3).setUsage(THREE.DynamicDrawUsage);
  const tAttr = new THREE.BufferAttribute(tt, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('aNext', nxtAttr);
  geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
  geo.setAttribute('aT', tAttr);
  geo.setIndex(idx);
  const uniforms = {
    uCol: { value: new THREE.Color('#39e6ff') }, uCol2: { value: new THREE.Color('#1f6bff') },
    uAlpha: { value: 0 }, uWidth: { value: 0.3 }, uTime: timeUniform,
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  mat.name = 'ball-trail';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.name = 'ball-trail';

  // Weltpunkte (Ringpuffer als einfache Arrays, Index 0 = neuester)
  const px = new Float32Array(N), py = new Float32Array(N), pz = new Float32Array(N);
  let count = 0;
  let alpha = 0;

  function reset() { count = 0; }

  /**
   * @param ax,ay,az  Anker in Weltkoordinaten (Trail-Startpunkt)
   * @param ox,oy,oz  Position von object3d (Bezug für lokale Vertex-Koordinaten)
   */
  function update(dt, scroll, ax, ay, az, ox, oy, oz, visible, maxLen, width, intensity) {
    alpha += ((visible ? intensity : 0) - alpha) * (1 - Math.exp(-8 * dt));
    if (count > 0) {
      // Sprung erkannt (Teleport/Reset) → neu beginnen
      const jx = ax - px[0], jy = ay - py[0], jz = az - (pz[0] + scroll);
      if (jx * jx + jy * jy + jz * jz > 9) count = 0;
    }
    for (let i = 0; i < count; i++) pz[i] += scroll;
    const n = Math.min(count + 1, N);
    for (let i = n - 1; i > 0; i--) { px[i] = px[i - 1]; py[i] = py[i - 1]; pz[i] = pz[i - 1]; }
    px[0] = ax; py[0] = ay; pz[0] = az;
    count = n;
    // kumulative Länge → t
    let acc = 0, last = 0;
    for (let i = 0; i < N; i++) {
      const j = Math.min(i, count - 1);
      if (i > 0 && i < count) {
        const dx = px[i] - px[i - 1], dy = py[i] - py[i - 1], dz = pz[i] - pz[i - 1];
        acc += Math.sqrt(dx * dx + dy * dy + dz * dz);
      }
      let t = i < count ? Math.min(1, acc / maxLen) : 1;
      if (i >= count) t = 1;
      last = t;
      const k = Math.max(0, Math.min(j, count - 1));
      const kn = Math.max(0, k - 1); // Nachbar Richtung Kugel
      const lx = px[k] - ox, ly = py[k] - oy, lz = pz[k] - oz;
      let nx = px[kn] - ox, ny = py[kn] - oy, nz = pz[kn] - oz;
      if (k === 0) { // Tangente am Kopf: vom zweiten Punkt aus extrapolieren
        const k2 = Math.min(1, count - 1);
        nx = lx + (lx - (px[k2] - ox)); ny = ly + (ly - (py[k2] - oy)); nz = lz + (lz - (pz[k2] - oz));
        if (k2 === 0) { nx = lx; ny = ly; nz = lz - 0.1; }
      }
      for (let s = 0; s < 2; s++) {
        const v = (i * 2 + s) * 3;
        pos[v] = lx; pos[v + 1] = ly; pos[v + 2] = lz;
        nxt[v] = nx; nxt[v + 1] = ny; nxt[v + 2] = nz;
        tt[i * 2 + s] = t;
      }
    }
    void last;
    posAttr.needsUpdate = true; nxtAttr.needsUpdate = true; tAttr.needsUpdate = true;
    uniforms.uAlpha.value = alpha;
    uniforms.uWidth.value = width;
    mesh.visible = alpha > 0.01 && count > 1;
  }

  function setColors(a, b) { uniforms.uCol.value.set(a); uniforms.uCol2.value.set(b); }
  function dispose() { geo.dispose(); mat.dispose(); }
  return { mesh, update, reset, setColors, dispose };
}
