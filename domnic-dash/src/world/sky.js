// Himmelskuppel als eigenes ShaderMaterial: Verlauf, Sonne + Glow, Mond/Ringplanet, Sterne,
// Polarlicht, stilisierte Wolken, Horizont-Glühen. Alle Parameter sind Uniforms und werden
// zwischen Zonen weich überblendet (applySky / lerpSky).
import * as THREE from 'three';
import { NOISE_GLSL } from './materials.js';

const SKY_KEYS_COLOR = ['zenith', 'mid', 'horizon', 'ground', 'sunColor', 'horizonGlowCol', 'moonColor', 'aurA', 'aurB', 'cloudLit', 'cloudShade', 'ringColor'];
const SKY_KEYS_NUM = ['midH', 'sunSize', 'sunGlow', 'sunHalo', 'horizonGlow', 'moonSize', 'moonPhase', 'moonRing', 'stars', 'aurora', 'clouds', 'cloudScale', 'cloudSharp', 'cloudSpeed', 'cloudHeight', 'sunInt'];

export function dirFromAzEl(az, el, out = new THREE.Vector3()) {
  const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
  return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}

/** Normalisiert eine Zonen-Himmel-Definition in einen flachen Parametersatz (Farben als THREE.Color) */
export function skyParams(def) {
  const p = {
    zenith: '#2a6fd0', mid: '#6db8f0', horizon: '#cfeaf5', ground: '#40707a', midH: 0.25,
    sunDir: [25, 15], sunColor: '#fff2d8', sunSize: 0.03, sunGlow: 1, sunHalo: 0.5, sunInt: 1,
    horizonGlow: 0.2, horizonGlowCol: '#ffd9a8',
    moonDir: [-25, 20], moonColor: '#e8f0ff', moonSize: 0.0, moonPhase: 0.0, moonRing: 0.0, ringColor: '#ffd9f0',
    stars: 0, aurora: 0, aurA: '#3dffb0', aurB: '#b06bff',
    clouds: 0.4, cloudLit: '#ffffff', cloudShade: '#a8c4e4', cloudScale: 0.8, cloudSharp: 0.15, cloudSpeed: 0.01, cloudHeight: 1.0,
    ...def,
  };
  const out = {};
  for (const k of SKY_KEYS_COLOR) out[k] = new THREE.Color(p[k]);
  for (const k of SKY_KEYS_NUM) out[k] = p[k];
  out.sunDir = dirFromAzEl(p.sunDir[0], p.sunDir[1]);
  out.moonDir = dirFromAzEl(p.moonDir[0], p.moonDir[1]);
  return out;
}

export function lerpSkyParams(out, a, b, t) {
  for (const k of SKY_KEYS_COLOR) out[k].copy(a[k]).lerp(b[k], t);
  for (const k of SKY_KEYS_NUM) out[k] = a[k] + (b[k] - a[k]) * t;
  out.sunDir.copy(a.sunDir).lerp(b.sunDir, t).normalize();
  out.moonDir.copy(a.moonDir).lerp(b.moonDir, t).normalize();
  return out;
}

export function cloneSkyParams(p) {
  const o = {};
  for (const k of SKY_KEYS_COLOR) o[k] = p[k].clone();
  for (const k of SKY_KEYS_NUM) o[k] = p[k];
  o.sunDir = p.sunDir.clone(); o.moonDir = p.moonDir.clone();
  return o;
}

export function createSkyMaterial({ env = false } = {}) {
  const uniforms = {
    uTime: { value: 0 }, uEnv: { value: env ? 1 : 0 }, uYaw: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0, 0.3, -1).normalize() },
    uMoonDir: { value: new THREE.Vector3(0, 0.3, -1).normalize() },
  };
  for (const k of SKY_KEYS_COLOR) uniforms['u_' + k] = { value: new THREE.Color() };
  for (const k of SKY_KEYS_NUM) uniforms['u_' + k] = { value: 0 };
  const m = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * viewMatrix * vec4(cameraPosition + position * 50.0, 1.0);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: /* glsl */`
      ${NOISE_GLSL}
      varying vec3 vDir;
      uniform float uTime, uEnv, uYaw;
      uniform vec3 uSunDir, uMoonDir;
      uniform vec3 u_zenith, u_mid, u_horizon, u_ground, u_sunColor, u_horizonGlowCol, u_moonColor, u_aurA, u_aurB, u_cloudLit, u_cloudShade, u_ringColor;
      uniform float u_midH, u_sunSize, u_sunGlow, u_sunHalo, u_horizonGlow, u_moonSize, u_moonPhase, u_moonRing, u_stars, u_aurora, u_clouds, u_cloudScale, u_cloudSharp, u_cloudSpeed, u_cloudHeight, u_sunInt;

      vec3 starLayer(vec3 d, float scale, float thresh, float size) {
        vec3 p = d * scale;
        vec3 c = floor(p);
        float h = dd_h13(c);
        if (h < thresh) return vec3(0.0);
        vec3 o = vec3(dd_h13(c + 11.1), dd_h13(c + 23.7), dd_h13(c + 37.3)) * 0.6 + 0.2;
        float dist = length(fract(p) - o);
        float b = smoothstep(size, 0.0, dist);
        float tw = 0.65 + 0.35 * sin(uTime * (1.5 + h * 4.0) + h * 50.0);
        vec3 tint = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.9, 0.75), dd_h13(c + 5.0));
        return tint * b * tw * (h - thresh) / (1.0 - thresh) * 3.0;
      }

      void main() {
        vec3 d = normalize(vDir);
        float e = d.y;
        // Gier-Drehung (Kurvenfahrt) für Wolken/Polarlicht
        float cy = cos(uYaw), sy = sin(uYaw);
        vec3 dr = vec3(cy * d.x - sy * d.z, d.y, sy * d.x + cy * d.z);

        // --- Grundverlauf ---
        float eu = max(e, 0.0);
        vec3 col = mix(u_horizon, u_mid, smoothstep(0.0, u_midH, eu));
        col = mix(col, u_zenith, smoothstep(u_midH * 0.6, 1.0, eu));
        float sunF = max(dot(d, uSunDir), 0.0);
        // Horizont-Glühen, zur Sonne hin stärker
        float hg = exp(-abs(e) * 9.0) * (0.35 + 0.65 * pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0), 3.0));
        col += u_horizonGlowCol * u_horizonGlow * hg;

        // --- Sterne ---
        if (u_stars > 0.001 && e > 0.0) {
          vec3 st = starLayer(dr, 160.0, 0.965, 0.32) + starLayer(dr, 60.0, 0.985, 0.22) * 1.6;
          col += st * u_stars * smoothstep(0.02, 0.3, e);
        }

        // --- Polarlicht (stilisierte Vorhänge) ---
        if (u_aurora > 0.001 && e > 0.0) {
          float az = atan(dr.x, -dr.z);
          vec3 aur = vec3(0.0);
          for (int i = 0; i < 3; i++) {
            float fi = float(i);
            float base = 0.16 + fi * 0.07 + 0.05 * sin(az * (1.3 + fi * 0.4) + uTime * 0.05 + fi * 2.0)
                       + 0.035 * (dd_noise(vec2(az * 3.0 + fi * 7.0, uTime * 0.08)) - 0.5);
            float above = e - base;
            float curtain = smoothstep(-0.012, 0.01, above) * exp(-max(above, 0.0) * (7.0 - fi * 1.5));
            float rays = 0.45 + 0.55 * dd_noise(vec2(az * 38.0 + fi * 13.0, uTime * 0.35 + fi));
            rays *= 0.6 + 0.4 * dd_noise(vec2(az * 9.0 - uTime * 0.12, fi * 3.0));
            float mask = smoothstep(0.15, 0.55, dd_noise(vec2(az * 1.7 + fi * 3.3 + uTime * 0.02, fi)));
            vec3 c = mix(u_aurA, u_aurB, smoothstep(0.0, 0.22, above));
            aur += c * curtain * rays * mask * (1.0 - fi * 0.22);
          }
          col += aur * u_aurora * smoothstep(0.0, 0.08, e);
        }

        // --- Mond / Ringplanet ---
        if (u_moonSize > 0.001) {
          float md = acos(clamp(dot(d, uMoonDir), -1.0, 1.0));
          vec3 T = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)));
          vec3 B = cross(T, uMoonDir);
          vec2 q = vec2(dot(d, T), dot(d, B)) / u_moonSize;
          float disc = smoothstep(1.0, 0.97, length(q)) * step(0.0, dot(d, uMoonDir));
          // Phase: verschobene Scheibe abziehen
          float shadow = smoothstep(1.0, 0.9, length(q - vec2(u_moonPhase * 1.2, u_moonPhase * 0.25)));
          float lit = disc * (1.0 - shadow * step(0.001, u_moonPhase) * 0.92);
          float crater = 0.82 + 0.18 * dd_fbm3o(q * 3.0 + 7.0);
          float bands = 1.0;
          if (u_moonRing > 0.001) bands = 0.85 + 0.15 * sin(q.y * 9.0 + dd_noise(q * 4.0) * 2.0);
          vec3 mc = u_moonColor * crater * bands * (0.55 + 0.45 * smoothstep(1.0, -0.4, q.x + q.y * 0.5));
          col = mix(col, mc * 1.4, lit);
          col = mix(col, col * 0.7 + u_moonColor * 0.05, disc * (1.0 - lit) * 0.6);
          // Ring
          if (u_moonRing > 0.001) {
            vec2 rq = vec2(q.x * 0.92 + q.y * 0.39, (-q.x * 0.39 + q.y * 0.92) * 4.2);
            float rr = length(rq);
            float ring = smoothstep(1.45, 1.5, rr) * smoothstep(2.35, 2.25, rr);
            ring *= 0.65 + 0.35 * sin(rr * 28.0);
            float behind = step(0.0, rq.y) * disc;
            col += u_ringColor * ring * (1.0 - behind) * u_moonRing * 0.9 * step(0.0, dot(d, uMoonDir));
          }
          col += u_moonColor * exp(-md / u_moonSize * 0.9) * 0.14;
        }

        // --- Wolken ---
        float cloudA = 0.0;
        if (u_clouds > 0.001 && e > 0.0) {
          vec2 uv = dr.xz / (e + 0.08) * u_cloudScale * u_cloudHeight;
          uv += vec2(uTime * u_cloudSpeed, uTime * u_cloudSpeed * 0.4);
          float n = dd_fbm(uv);
          float thr = 1.0 - u_clouds;
          cloudA = smoothstep(thr * 0.75, thr * 0.75 + u_cloudSharp, n * 0.95);
          vec2 sdir = normalize(uSunDir.xz + 1e-4) * 0.12;
          float n2 = dd_fbm(uv + sdir);
          float lightAmt = clamp(0.55 + (n - n2) * 4.0, 0.0, 1.0);
          vec3 cc = mix(u_cloudShade, u_cloudLit, lightAmt);
          cc += u_sunColor * pow(sunF, 6.0) * 0.6 * (1.0 - cloudA * 0.6);
          float fade = smoothstep(0.0, 0.16, e);
          cloudA *= fade;
          cc = mix(u_horizon, cc, smoothstep(0.0, 0.25, e) * 0.85 + 0.15);
          col = mix(col, cc, cloudA);
        }

        // --- Sonne ---
        float sd = acos(clamp(dot(d, uSunDir), -1.0, 1.0));
        float disc = smoothstep(u_sunSize, u_sunSize * 0.86, sd);
        vec3 sunCol = u_sunColor * u_sunInt;
        col += sunCol * disc * 9.0 * (1.0 - cloudA * 0.85);
        col += sunCol * (exp(-sd / (u_sunSize * 2.2)) * 0.9 * u_sunGlow + exp(-sd * 3.2) * 0.22 * u_sunHalo) * (1.0 - cloudA * 0.5);

        // --- unter dem Horizont ---
        if (e < 0.0) {
          vec3 below = (uEnv > 0.5) ? mix(u_horizon, u_ground, smoothstep(0.0, -0.22, e)) : u_horizon;
          col = mix(col, below, smoothstep(0.0, -0.035, e));
        }
        // Dither gegen Banding
        col += (dd_h12(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 255.0;
        gl_FragColor = vec4(max(col, 0.0), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
  });
  m.userData.noBend = true;
  return m;
}

export function applySky(material, p) {
  const u = material.uniforms;
  for (const k of SKY_KEYS_COLOR) u['u_' + k].value.copy(p[k]);
  for (const k of SKY_KEYS_NUM) u['u_' + k].value = p[k];
  u.uSunDir.value.copy(p.sunDir);
  u.uMoonDir.value.copy(p.moonDir);
}

export function createSkyMesh(material) {
  const g = new THREE.SphereGeometry(1, 48, 24);
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  mesh.matrixAutoUpdate = false;
  mesh.name = 'sky';
  return mesh;
}
