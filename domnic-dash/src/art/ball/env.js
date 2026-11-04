// Fallback-Umgebung (HDR-Studio, prozedural) für Kugel-Materialien, falls scene.environment fehlt.
// three.js wandelt die Equirect-Textur beim ersten Rendern selbst in eine PMREM um.
import * as THREE from 'three';

let fallbackTex = null;
const envMaterials = new Set();
let fallbackActive = false;

function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

function buildStudio() {
  const W = 512, H = 256;
  const data = new Uint16Array(W * H * 4);
  const toHalf = THREE.DataUtils.toHalfFloat;
  // Softboxen: [Richtung (normiert), Halbgröße (rad), Intensität RGB]
  const boxes = [
    { d: [-0.55, 0.62, -0.56], s: [0.42, 0.22], c: [7.0, 6.6, 6.0] },  // Key vorn links oben (warm)
    { d: [0.75, 0.35, 0.55], s: [0.10, 0.45], c: [3.0, 4.2, 6.0] },    // Rim hinten rechts (kühl)
    { d: [-0.8, 0.3, 0.5], s: [0.10, 0.40], c: [4.5, 3.6, 3.0] },      // Rim hinten links (warm)
    { d: [0.0, 1.0, 0.0], s: [0.5, 0.5], c: [2.6, 2.7, 3.0] },         // Decke
    { d: [0.7, 0.25, -0.65], s: [0.25, 0.12], c: [2.2, 2.6, 3.2] },    // Fill vorn rechts
  ].map((b) => { const l = Math.hypot(...b.d); return { ...b, d: b.d.map((v) => v / l) }; });
  // three.js-Equirect-Konvention: u = atan(z, x) / 2pi + 0.5, v = asin(y) / pi + 0.5 (Zeile 0 = unten)
  for (let y = 0; y < H; y++) {
    const lat = ((y + 0.5) / H - 0.5) * Math.PI;
    const cl = Math.cos(lat);
    for (let x = 0; x < W; x++) {
      const phi = ((x + 0.5) / W - 0.5) * Math.PI * 2;
      const dx = Math.cos(phi) * cl, dy = Math.sin(lat), dz = Math.sin(phi) * cl;
      let r, g, b;
      if (dy >= 0) {
        const t = Math.pow(dy, 0.55);
        r = 0.55 * (1 - t) + 0.16 * t; g = 0.6 * (1 - t) + 0.24 * t; b = 0.72 * (1 - t) + 0.48 * t;
      } else {
        const t = smooth(0, 0.25, -dy);
        r = 0.32 * (1 - t) + 0.035 * t; g = 0.3 * (1 - t) + 0.032 * t; b = 0.3 * (1 - t) + 0.035 * t;
      }
      // Horizont-Glanzband
      const hb = Math.exp(-Math.pow(dy / 0.05, 2)) * 0.9;
      r += hb; g += hb * 0.95; b += hb * 0.9;
      for (const bx of boxes) {
        // lokales Koordinatensystem um die Boxrichtung
        const dot = dx * bx.d[0] + dy * bx.d[1] + dz * bx.d[2];
        if (dot <= 0) continue;
        let ux = -bx.d[2], uz = bx.d[0]; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
        const vx = bx.d[1] * uz, vy = bx.d[2] * ux - bx.d[0] * uz, vz = -bx.d[1] * ux;
        const a = Math.atan2(dx * ux + dz * uz, dot), c = Math.atan2(dx * vx + dy * vy + dz * vz, dot);
        const m = (1 - smooth(bx.s[0] * 0.85, bx.s[0], Math.abs(a))) * (1 - smooth(bx.s[1] * 0.85, bx.s[1], Math.abs(c)));
        if (m > 0) { r += bx.c[0] * m; g += bx.c[1] * m; b += bx.c[2] * m; }
      }
      const i = (y * W + x) * 4;
      data[i] = toHalf(r); data[i + 1] = toHalf(g); data[i + 2] = toHalf(b); data[i + 3] = toHalf(1);
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.flipY = false;
  tex.needsUpdate = true;
  tex.name = 'ball-fallback-env';
  return tex;
}

export function getFallbackEnv() {
  if (!fallbackTex) fallbackTex = buildStudio();
  return fallbackTex;
}

/** Material registrieren: bekommt die Fallback-Umgebung, solange keine Szenen-Umgebung existiert. */
export function registerEnvMaterial(mat) {
  envMaterials.add(mat);
  mat.envMap = fallbackActive ? getFallbackEnv() : null;
}

/** true = Fallback-Studio verwenden (keine scene.environment), false = Szenen-Umgebung nutzen */
export function setFallbackEnv(on) {
  on = !!on;
  if (on === fallbackActive) return;
  fallbackActive = on;
  const tex = on ? getFallbackEnv() : null;
  for (const m of envMaterials) { m.envMap = tex; m.needsUpdate = true; }
}
export function isFallbackEnv() { return fallbackActive; }

/** Sucht die Szene über die Eltern-Kette und meldet, ob sie eine Umgebung hat. */
export function sceneHasEnvironment(obj) {
  let o = obj;
  while (o && o.parent) o = o.parent;
  return !!(o && o.isScene && o.environment);
}
