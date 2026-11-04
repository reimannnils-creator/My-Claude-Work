// Zonen-Tor an der Grenze zweier Zonen: zwei Pylone, großer Ring, rotierender Innenring mit
// schwebenden Splittern, Energie-Membran (Shader) und Lichtsäulen. Farben = UI-Farben der neuen Zone.
import * as E from '../engine/index.js';
import { Geo, crystalGeo } from './geo.js';
import { propMaterial, NOISE_GLSL } from './materials.js';

export function createGate() {
  const group = new E.Group();
  group.name = 'zone-gate';
  const RING_Y = 3.2, RING_R = 8.7;

  // --- Rahmen (Pylone + Ring) ---
  const frameMat = propMaterial({ roughness: 0.3, metalness: 0.7, glow: 2.6 });
  const frame = new Geo();
  for (const sx of [-1, 1]) {
    const x = sx * 7.6;
    frame.add(E.geo.cylinder(0.9, 1.25, 15, 6, 6), { pos: [x, 1.2, 0], color: '#3a3f55', flat: true });
    frame.add(E.geo.cylinder(1.35, 1.35, 0.5, 6), { pos: [x, -5.9, 0], color: '#2a2e40', flat: true });
    frame.add(E.geo.cylinder(1.15, 0.9, 1.2, 6), { pos: [x, 9.3, 0], color: '#2a2e40', flat: true });
    for (const y of [-2.5, 1.5, 5.5]) frame.add(E.geo.cylinder(1.1, 1.1, 0.22, 6), { pos: [x, y, 0], color: '#ffffff', glow: 1, flat: true });
    frame.add(crystalGeo(0.55, 1.6, 0.6, 6), { pos: [x, 9.9, 0], color: '#ffffff', glow: 1.2, flat: true });
  }
  frame.add(E.geo.torus(RING_R, 0.55, 10, 72), { pos: [0, RING_Y, 0], color: '#454b66' });
  frame.add(E.geo.torus(RING_R - 0.62, 0.12, 6, 72), { pos: [0, RING_Y, 0.25], color: '#ffffff', glow: 1 });
  frame.add(E.geo.torus(RING_R - 0.62, 0.12, 6, 72), { pos: [0, RING_Y, -0.25], color: '#ffffff', glow: 1 });
  const frameMesh = new E.Mesh(frame.build(), frameMat);
  frameMesh.frustumCulled = false;
  group.add(frameMesh);

  // --- rotierender Innenring + Splitter (Drehung im Shader, um lokale Z) ---
  const innerMat = propMaterial({ roughness: 0.2, metalness: 0.3, glow: 3.0, spin: 0.35 });
  const inner = new Geo();
  const N = 18;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const r = RING_R - 1.5;
    inner.add(crystalGeo(0.16, 0.7, 0.5, 4), { pos: [Math.cos(a) * r, Math.sin(a) * r, 0], rot: [0, 0, a - Math.PI / 2], color: '#ffffff', glow: 1 });
  }
  inner.add(E.geo.torus(RING_R - 2.1, 0.05, 4, 90), { color: '#ffffff', glow: 1 });
  const innerMesh = new E.Mesh(inner.build(), innerMat);
  innerMesh.position.y = RING_Y;
  innerMesh.frustumCulled = false;
  group.add(innerMesh);

  // --- Membran ---
  const memMat = new E.ShaderMaterial({
    uniforms: { uC1: { value: new E.Color() }, uC2: { value: new E.Color() }, uNear: { value: 1 } },
    noBend: true,
    vertex: /* glsl */`
      ${E.glsl.bend}
      varying vec2 vUv;
      varying float vFogDepth;
      void main() {
        vUv = uv;
        vec4 wp = dd_bend(modelMatrix * vec4(position, 1.0));
        vec4 mv = viewMatrix * wp;
        vFogDepth = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragment: /* glsl */`
      ${NOISE_GLSL}
      ${E.glsl.fog}
      uniform vec3 uC1, uC2; uniform float uNear;
      varying vec2 vUv;
      varying float vFogDepth;
      void main() {
        vec2 c = vUv - 0.5;
        float r = length(c) * 2.0;
        float a = atan(c.y, c.x);
        float t = mod(uTime, 600.0);
        float sw = dd_fbm(vec2(a * 1.5 + r * 2.5 - t * 0.7, r * 3.0 - t * 0.9));
        float sw2 = dd_noise(vec2(a * 6.0 - t * 1.3, r * 10.0 - t * 2.0));
        float edge = smoothstep(0.55, 0.98, r) * (1.0 - smoothstep(0.985, 1.0, r));
        float rings = smoothstep(0.92, 1.0, sin(r * 22.0 - t * 4.0) * 0.5 + 0.5) * smoothstep(0.3, 0.9, r);
        float core = 0.06 + 0.22 * smoothstep(0.45, 0.8, sw) + 0.12 * sw2 * r;
        vec3 col = mix(uC1, uC2, smoothstep(0.3, 0.75, sw + r * 0.3));
        float alpha = (edge * 1.1 + core + rings * 0.35) * uNear * (1.0 - fogAmount(vFogDepth));
        gl_FragColor = vec4(col * 2.2, clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true, depthWrite: false, blending: 'additive', side: 'double', fog: false,
  });
  const memGeo = E.geo.disc(RING_R - 0.4, 64);
  memGeo.rotateX(Math.PI / 2);
  const membrane = new E.Mesh(memGeo, memMat);
  membrane.position.y = RING_Y;
  membrane.frustumCulled = false;
  membrane.renderOrder = 10;
  group.add(membrane);

  // --- Lichtsäulen über den Pylonen ---
  const beamMat = new E.ShaderMaterial({
    uniforms: { uC: { value: new E.Color() } },
    noBend: true,
    vertex: /* glsl */`
      ${E.glsl.bend}
      varying vec2 vUv;
      varying float vFogDepth;
      void main() { vUv = uv; vec4 wp = dd_bend(modelMatrix * vec4(position, 1.0)); vec4 mv = viewMatrix * wp; vFogDepth = length(mv.xyz); gl_Position = projectionMatrix * mv; }
    `,
    fragment: /* glsl */`
      ${E.glsl.fog}
      uniform vec3 uC; varying vec2 vUv; varying float vFogDepth;
      void main() {
        float a = (1.0 - vUv.y) * (1.0 - vUv.y) * (0.75 + 0.25 * sin(mod(uTime, 600.0) * 3.0 + vUv.y * 10.0));
        gl_FragColor = vec4(uC * 1.6, a * 0.8 * (1.0 - fogAmount(vFogDepth) * 0.7));
      }
    `,
    transparent: true, depthWrite: false, blending: 'additive', side: 'double', fog: false,
  });
  const beamGeo = E.geo.cylinder(0.5, 0.9, 60, 12, 1, true);
  beamGeo.translate(0, 30, 0);
  for (const sx of [-1, 1]) {
    const b = new E.Mesh(beamGeo, beamMat);
    b.position.set(sx * 7.6, 10.5, 0);
    b.frustumCulled = false;
    b.renderOrder = 9;
    group.add(b);
  }

  group.visible = false;
  const cA = new E.Color(), cB = new E.Color(), white = new E.Color(1, 1, 1);
  let gateS = null, origin = 0;

  return {
    group,
    get s() { return gateS; },
    setOrigin(o) { origin = o; if (gateS !== null) group.position.z = -(gateS - origin); },
    show(s, colors) {
      gateS = s;
      cA.set(colors[0]); cB.set(colors[1]);
      frameMat.color.copy(cA).lerp(white, 0.35);
      innerMat.color.copy(cB).lerp(white, 0.2);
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
      memMat.uniforms.uNear.value = E.MathUtils.smoothstep(d, 1.5, 22);
    },
  };
}
