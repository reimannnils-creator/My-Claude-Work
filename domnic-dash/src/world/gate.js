// Zonen-Tor an der Grenze zweier Zonen: zwei Pylone, großer Ring, rotierender Innenring mit
// schwebenden Splittern, Energie-Membran (Shader) und Lichtsäulen. Farben = UI-Farben der neuen Zone.
import * as THREE from 'three';
import { Geo, crystalGeo } from './geo.js';
import { propMaterial, NOISE_GLSL, U } from './materials.js';
import { BEND_GLSL, bendUniform } from '../core/bend.js';

export function createGate() {
  const group = new THREE.Group();
  group.name = 'zone-gate';
  const RING_Y = 3.2, RING_R = 8.7;

  // --- Rahmen (Pylone + Ring), Farben per Vertex: Weiß/Grau → per Instanz-Material getönt ---
  const frameMat = propMaterial({ roughness: 0.35, metalness: 0.65, glow: 2.2 });
  const frame = new Geo();
  for (const sx of [-1, 1]) {
    const x = sx * 7.6;
    frame.add(new THREE.CylinderGeometry(0.9, 1.25, 15, 6, 6), { pos: [x, 1.2, 0], color: '#3a3f55', flat: true });
    frame.add(new THREE.CylinderGeometry(1.35, 1.35, 0.5, 6), { pos: [x, -5.9, 0], color: '#2a2e40', flat: true });
    frame.add(new THREE.CylinderGeometry(1.15, 0.9, 1.2, 6), { pos: [x, 9.3, 0], color: '#2a2e40', flat: true });
    // Leuchtbänder (Farbe A)
    for (const y of [-2.5, 1.5, 5.5]) frame.add(new THREE.CylinderGeometry(1.1, 1.1, 0.22, 6), { pos: [x, y, 0], color: '#ffffff', glow: 1 });
    // Spitze (Kristall)
    frame.add(crystalGeo(0.55, 1.6, 0.6, 6), { pos: [x, 9.9, 0], color: '#ffffff', glow: 1.2 });
  }
  frame.add(new THREE.TorusGeometry(RING_R, 0.55, 10, 72), { pos: [0, RING_Y, 0], color: '#454b66' });
  frame.add(new THREE.TorusGeometry(RING_R - 0.62, 0.12, 6, 72), { pos: [0, RING_Y, 0.25], color: '#ffffff', glow: 1 });
  frame.add(new THREE.TorusGeometry(RING_R - 0.62, 0.12, 6, 72), { pos: [0, RING_Y, -0.25], color: '#ffffff', glow: 1 });
  const frameGeo = frame.build();
  const frameMesh = new THREE.Mesh(frameGeo, frameMat);
  frameMesh.castShadow = false;
  frameMesh.frustumCulled = false;
  group.add(frameMesh);

  // --- rotierender Innenring + Splitter ---
  const innerMat = propMaterial({ roughness: 0.2, metalness: 0.3, glow: 3.0, spin: 0.35 });
  const inner = new Geo();
  const N = 18;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const r = RING_R - 1.5;
    inner.add(crystalGeo(0.16, 0.7, 0.5, 4), { pos: [Math.cos(a) * r, Math.sin(a) * r, 0], rot: [0, 0, a - Math.PI / 2], color: '#ffffff', glow: 1 });
  }
  inner.add(new THREE.TorusGeometry(RING_R - 2.1, 0.05, 4, 90), { color: '#ffffff', glow: 1 });
  const innerMesh = new THREE.Mesh(inner.build(), innerMat);
  innerMesh.position.y = RING_Y;
  innerMesh.frustumCulled = false;
  group.add(innerMesh);

  // --- Membran ---
  const memMat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uNear: { value: 1 },
    }]),
    vertexShader: /* glsl */`
      ${BEND_GLSL}
      #include <fog_pars_vertex>
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = dd_bend(modelMatrix * vec4(position, 1.0));
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      ${NOISE_GLSL}
      #include <fog_pars_fragment>
      uniform vec3 uC1, uC2; uniform float uTime, uNear;
      varying vec2 vUv;
      void main() {
        vec2 c = vUv - 0.5;
        float r = length(c) * 2.0;
        float a = atan(c.y, c.x);
        float sw = dd_fbm(vec2(a * 1.5 + r * 2.5 - uTime * 0.7, r * 3.0 - uTime * 0.9));
        float sw2 = dd_noise(vec2(a * 6.0 - uTime * 1.3, r * 10.0 - uTime * 2.0));
        float edge = smoothstep(0.55, 0.98, r) * (1.0 - smoothstep(0.985, 1.0, r));
        float rings = smoothstep(0.92, 1.0, sin(r * 22.0 - uTime * 4.0) * 0.5 + 0.5) * smoothstep(0.3, 0.9, r);
        float core = 0.06 + 0.22 * smoothstep(0.45, 0.8, sw) + 0.12 * sw2 * r;
        vec3 col = mix(uC1, uC2, smoothstep(0.3, 0.75, sw + r * 0.3));
        float alpha = (edge * 1.1 + core + rings * 0.35) * uNear;
        gl_FragColor = vec4(col * 2.2 * alpha, 1.0);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true,
  });
  memMat.uniforms.uTime = U.uTime;
  memMat.uniforms.uBend = bendUniform;
  memMat.userData.noBend = true;
  const memGeo = new THREE.CircleGeometry(RING_R - 0.4, 64, 0, Math.PI * 2);
  const membrane = new THREE.Mesh(memGeo, memMat);
  membrane.position.y = RING_Y;
  membrane.frustumCulled = false;
  membrane.renderOrder = 10;
  group.add(membrane);

  // --- Lichtsäulen über den Pylonen ---
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color() }, uBend: bendUniform, uTime: U.uTime },
    vertexShader: /* glsl */`
      ${BEND_GLSL}
      varying vec2 vUv;
      void main() { vUv = uv; vec4 wp = dd_bend(modelMatrix * vec4(position, 1.0)); gl_Position = projectionMatrix * viewMatrix * wp; }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uC; uniform float uTime; varying vec2 vUv;
      void main() {
        float a = (1.0 - vUv.y) * (1.0 - vUv.y) * (0.75 + 0.25 * sin(uTime * 3.0 + vUv.y * 10.0));
        float side = 1.0 - abs(vUv.x - 0.5) * 2.0;
        gl_FragColor = vec4(uC * a * side * 1.6, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  beamMat.userData.noBend = true;
  const beamGeo = new THREE.CylinderGeometry(0.9, 0.5, 60, 12, 1, true);
  beamGeo.translate(0, 30, 0);
  for (const sx of [-1, 1]) {
    const b = new THREE.Mesh(beamGeo, beamMat);
    b.position.set(sx * 7.6, 10.5, 0);
    b.frustumCulled = false;
    b.renderOrder = 9;
    group.add(b);
  }

  group.visible = false;
  const cA = new THREE.Color(), cB = new THREE.Color();
  let gateS = null, origin = 0;

  return {
    group,
    get s() { return gateS; },
    setOrigin(o) { origin = o; if (gateS !== null) group.position.z = -(gateS - origin); },
    show(s, colors) {
      gateS = s;
      cA.set(colors[0]); cB.set(colors[1]);
      frameMat.emissive = new THREE.Color(0, 0, 0);
      frameMat.color.copy(cA).lerp(new THREE.Color(1, 1, 1), 0.35);
      innerMat.color.copy(cB).lerp(new THREE.Color(1, 1, 1), 0.2);
      memMat.uniforms.uC1.value.copy(cA);
      memMat.uniforms.uC2.value.copy(cB);
      beamMat.uniforms.uC.value.copy(cA);
      group.position.set(0, 0, -(s - origin));
      group.visible = true;
    },
    hide() { gateS = null; group.visible = false; },
    update(sNow) {
      if (gateS === null) return;
      const d = gateS - sNow + 7.2; // Entfernung Kamera → Tor
      memMat.uniforms.uNear.value = THREE.MathUtils.smoothstep(d, 1.5, 22);
    },
  };
}
