// Umgebungs-Partikel (Wetter/Atmosphäre) pro Zone: Funkeln, Glühwürmchen-Motes, Regen, Glut, Blüten, Schnee.
// GPU-animiert (Points-Shader), umlaufend in einer Box um die Kamera, scrollen mit der Welt mit.
import * as THREE from 'three';
import { BEND_GLSL, bendUniform } from '../core/bend.js';
import { U } from './materials.js';
import { rng } from './util.js';

const SHAPES = { dot: 0, streak: 1, flake: 2, petal: 3, ember: 4 };

export function createAmbient(def, maxCount = 1600) {
  const r = rng(def.seed || 9);
  const n = maxCount;
  const pos = new Float32Array(n * 3);
  const rnd = new Float32Array(n);
  const box = def.box || [90, 40, 260];
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (r() - 0.5) * box[0];
    pos[i * 3 + 1] = r() * box[1] + (def.yMin ?? -6);
    pos[i * 3 + 2] = -r() * box[2] + 20;
    rnd[i] = r();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const additive = def.additive !== false;
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uColor: { value: new THREE.Color(def.color || '#ffffff') },
      uColor2: { value: new THREE.Color(def.color2 || def.color || '#ffffff') },
      uSize: { value: def.size ?? 0.25 },
      uVel: { value: new THREE.Vector3(...(def.vel || [0, 0, 0])) },
      uBox: { value: new THREE.Vector3(box[0], box[1], box[2]) },
      uYMin: { value: def.yMin ?? -6 },
      uOpacity: { value: 0 },
      uIntensity: { value: def.intensity ?? 1.5 },
      uWobble: { value: def.wobble ?? 0.5 },
      uPR: { value: 1 },
      uScrollK: { value: def.scrollK ?? 1 },
    }]),
    defines: { SHAPE: SHAPES[def.shape || 'dot'] },
    vertexShader: /* glsl */`
      ${BEND_GLSL}
      #include <fog_pars_vertex>
      attribute float aRnd;
      uniform float uTime, uScroll, uSize, uYMin, uWobble, uPR, uScrollK;
      uniform vec3 uVel, uBox;
      varying float vRnd;
      varying float vFade;
      void main() {
        vRnd = aRnd;
        vec3 p = position;
        p += uVel * uTime * (0.7 + 0.6 * aRnd);
        p.z += uScroll * uScrollK;
        p.x += sin(uTime * (0.6 + aRnd) + aRnd * 40.0) * uWobble;
        p.y += cos(uTime * (0.5 + aRnd * 0.7) + aRnd * 17.0) * uWobble * 0.5;
        // in Box umlaufen (relativ zur Kamera)
        vec3 lo = vec3(cameraPosition.x - uBox.x * 0.5, uYMin, cameraPosition.z - uBox.z + 20.0);
        p = mod(p - lo, uBox) + lo;
        vec4 wp = dd_bend(vec4(p, 1.0));
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        float dist = -mvPosition.z;
        vFade = smoothstep(0.0, 6.0, dist) * smoothstep(uBox.z, uBox.z * 0.6, dist);
        gl_PointSize = uSize * (0.6 + 0.8 * aRnd) * uPR * 600.0 / max(dist, 0.5);
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      #include <fog_pars_fragment>
      uniform vec3 uColor, uColor2;
      uniform float uOpacity, uIntensity, uTime;
      varying float vRnd;
      varying float vFade;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float a;
      #if SHAPE == 1
        a = smoothstep(0.08, 0.0, abs(c.x)) * smoothstep(0.5, 0.1, abs(c.y));
      #elif SHAPE == 2
        float rr = length(c);
        a = smoothstep(0.5, 0.15, rr);
      #elif SHAPE == 3
        vec2 q = vec2(c.x * 1.6 + c.y * 0.5, c.y * 0.9);
        a = smoothstep(0.42, 0.3, length(q));
      #elif SHAPE == 4
        float rr = length(c);
        a = smoothstep(0.5, 0.0, rr);
        a *= a;
      #else
        float rr = length(c);
        a = smoothstep(0.5, 0.0, rr); a = a * a;
      #endif
        float tw = 0.65 + 0.35 * sin(uTime * (2.0 + vRnd * 5.0) + vRnd * 30.0);
        vec3 col = mix(uColor, uColor2, vRnd) * uIntensity * tw;
        gl_FragColor = vec4(col, a * uOpacity * vFade);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true, depthWrite: false, fog: true,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  mat.uniforms.uTime = U.uTime;
  mat.uniforms.uScroll = U.uScroll;
  mat.uniforms.uBend = bendUniform;
  mat.userData.noBend = true;
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  pts.visible = false;
  pts.name = 'ambient-' + (def.shape || 'dot');
  const baseCount = Math.min(n, def.count || 600);
  return {
    points: pts, material: mat,
    setWeight(w, density = 1) {
      mat.uniforms.uOpacity.value = w * (def.opacity ?? 1);
      pts.visible = w > 0.003;
      g.setDrawRange(0, Math.min(n, Math.floor(baseCount * density)));
    },
    setPixelRatio(pr) { mat.uniforms.uPR.value = pr; },
  };
}
