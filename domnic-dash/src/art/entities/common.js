// Gemeinsame Bausteine für alle Entities: Geometrie-Generatoren (abgerundete Boxen mit
// frei wählbarer Unterteilung für die Curved-World-Biegung), ein "Parts"-Builder, der viele
// Einzelteile pro Material zu EINER Geometrie verschmilzt (wenige Draw-Calls), prozedurale
// Texturen (Canvas, offline) und Material-Fabriken mit Cache.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patchShader } from '../../core/bend.js';

// ---------------------------------------------------------------- Cache
const CACHE = new Map();
export function cached(key, fn) {
  let v = CACHE.get(key);
  if (v === undefined) { v = fn(); CACHE.set(key, v); }
  return v;
}

export const _c = new THREE.Color();
/** sRGB-Hex → lineare Farbe * k (für HDR-Vertexfarben). */
export function lin(hex, k = 1) { return new THREE.Color(hex).multiplyScalar(k); }

// ---------------------------------------------------------------- Geometrie
/**
 * Abgerundete Box mit getrennter Unterteilung der flachen Bereiche (divX/divY/divZ),
 * damit lange Objekte entlang Z fein genug für die Biegung sind.
 */
export function roundedBox(w, h, d, r = 0.05, seg = 3, divX = 1, divY = 1, divZ = 1) {
  r = Math.max(0, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
  if (r < 1e-4) seg = 0;
  const half = [w / 2, h / 2, d / 2];
  const B = half.map((x) => x - r);
  const divs = [divX, divY, divZ];
  const samples = half.map((H, a) => {
    const s = [];
    for (let k = seg; k >= 1; k--) s.push(-(B[a] + r * Math.tan((k / seg) * Math.PI / 4)));
    for (let i = 0; i <= divs[a]; i++) s.push(-B[a] + 2 * B[a] * (i / divs[a]));
    for (let k = 1; k <= seg; k++) s.push(B[a] + r * Math.tan((k / seg) * Math.PI / 4));
    return s;
  });
  const pos = [], nor = [], idx = [];
  const p = [0, 0, 0], q = [0, 0, 0], n = [0, 0, 0];
  const faces = [[0, 1, 2], [1, 2, 0], [2, 0, 1]]; // [normalAxis, uAxis, vAxis]
  for (const [a, u, v] of faces) {
    for (const sign of [1, -1]) {
      const su = samples[u], sv = samples[v];
      const base = pos.length / 3;
      for (let j = 0; j < sv.length; j++) {
        for (let i = 0; i < su.length; i++) {
          p[a] = sign * half[a]; p[u] = su[i]; p[v] = sv[j];
          let len = 0;
          for (let k = 0; k < 3; k++) { q[k] = Math.max(-B[k], Math.min(B[k], p[k])); n[k] = p[k] - q[k]; len += n[k] * n[k]; }
          len = Math.sqrt(len) || 1;
          for (let k = 0; k < 3; k++) n[k] /= len;
          if (r < 1e-4) { n[0] = n[1] = n[2] = 0; n[a] = sign; }
          pos.push(q[0] + n[0] * r, q[1] + n[1] * r, q[2] + n[2] * r);
          nor.push(n[0], n[1], n[2]);
        }
      }
      const nu = su.length;
      for (let j = 0; j < sv.length - 1; j++) {
        for (let i = 0; i < nu - 1; i++) {
          const i0 = base + j * nu + i, i1 = i0 + 1, i2 = i0 + nu, i3 = i2 + 1;
          // Orientierung: (u × v) zeigt in +a für die zyklische Achsen-Reihenfolge
          if (sign > 0) idx.push(i0, i1, i3, i0, i3, i2);
          else idx.push(i0, i3, i1, i0, i2, i3);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** Extrudierte Form (Shape in XY) entlang Z, zentriert, mit weicher Fase. */
export function extrudeShape(shape, depth, bevel = 0.03, bevelSeg = 2, curveSeg = 12, steps = 1) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, depth - bevel * 2), steps, curveSegments: curveSeg,
    bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.9, bevelSegments: bevelSeg,
  });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return g;
}

export function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export function polyShape(pts) {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  return s;
}

/** Facettierter Kristall (Bipyramide mit Mittelband), flach schattiert. */
export function crystalGeo(radius = 0.15, top = 0.25, bottom = 0.25, band = 0.07, sides = 6, twist = 0.35) {
  const verts = [];
  const ring = (y, a0, r) => { const out = []; for (let i = 0; i < sides; i++) { const a = a0 + (i / sides) * Math.PI * 2; out.push([Math.cos(a) * r, y, Math.sin(a) * r]); } return out; };
  const up = ring(band, twist, radius), lo = ring(-band, 0, radius * 0.96);
  const T = [0, top, 0], Bm = [0, -bottom, 0];
  const tri = (a, b, c) => verts.push(...a, ...b, ...c);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    tri(T, up[j], up[i]);
    tri(up[i], up[j], lo[j]); tri(up[i], lo[j], lo[i]);
    tri(Bm, lo[i], lo[j]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.computeVertexNormals();
  return g;
}

/** Fügt eine Vertex-Attribut-"phase" hinzu (für Lauflichter). */
export function withAttr(geo, name, value, itemSize = 1) {
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * itemSize).fill(value);
  geo.setAttribute(name, new THREE.BufferAttribute(a, itemSize));
  return geo;
}

// ---------------------------------------------------------------- Parts-Builder
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

function normalizeGeo(geo, extra) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && !(extra && extra.includes(k))) g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count;
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  g.morphAttributes = {};
  g.clearGroups();
  return g;
}

/**
 * Sammelt Einzelteile (Geometrie + Material + Transform + Farbe) und verschmilzt sie pro Material.
 * Alle Teile erhalten ein 'color'-Attribut (Vertexfarbe, linear, darf > 1 sein = HDR-Glühen).
 * UVs werden standardmäßig welt-maßstäblich per Box-Projektion erzeugt (Texturen passen überall).
 */
export class Parts {
  constructor(uvScale = 1) { this.groups = new Map(); this.uvScale = uvScale; this.extraAttrs = null; }
  /**
   * @param {THREE.BufferGeometry} geo
   * @param {THREE.Material} mat
   * @param {object} o { p:[x,y,z], r:[x,y,z], s:number|[x,y,z], c: color|hex, k: Farb-Multiplikator, uv:'keep'|'box', attrs:{name:value} }
   */
  add(geo, mat, o = {}) {
    const g = normalizeGeo(geo, this.extraAttrs);
    const p = o.p || [0, 0, 0], r = o.r || [0, 0, 0];
    const s = o.s === undefined ? [1, 1, 1] : (typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s);
    _e.set(r[0], r[1], r[2], o.order || 'XYZ');
    _q.setFromEuler(_e);
    _m.compose(_v.set(p[0], p[1], p[2]), _q, _s.set(s[0], s[1], s[2]));
    if (o.m) _m.premultiply(o.m);
    g.applyMatrix4(_m);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    _c.set(o.c === undefined ? 0xffffff : o.c);
    if (o.k) _c.multiplyScalar(o.k);
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (o.uv !== 'keep') boxUV(g, (o.uvs || 1) * this.uvScale);
    if (this.extraAttrs) {
      for (const name of this.extraAttrs) {
        if (!g.attributes[name]) withAttr(g, name, (o.attrs && o.attrs[name]) || 0);
      }
    }
    let list = this.groups.get(mat);
    if (!list) { list = []; this.groups.set(mat, list); }
    list.push(g);
    return this;
  }
  /** Liefert [{ geometry, material }] – eine Geometrie pro Material. */
  build() {
    const out = [];
    for (const [mat, list] of this.groups) {
      const geo = list.length === 1 ? list[0] : mergeGeometries(list, false);
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
      out.push({ geometry: geo, material: mat });
    }
    return out;
  }
}

/** Box-projizierte Welt-UVs (1 UV-Einheit = 1 m * scale). */
export function boxUV(g, scale = 1) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array;
  for (let i = 0, n = g.attributes.position.count; i < n; i++) {
    const ax = Math.abs(N[i * 3]), ay = Math.abs(N[i * 3 + 1]), az = Math.abs(N[i * 3 + 2]);
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    if (ax >= ay && ax >= az) { U[i * 2] = z * scale; U[i * 2 + 1] = y * scale; }
    else if (ay >= az) { U[i * 2] = x * scale; U[i * 2 + 1] = z * scale; }
    else { U[i * 2] = x * scale; U[i * 2 + 1] = y * scale; }
  }
  g.attributes.uv.needsUpdate = true;
}

/** Erzeugt aus gebauten Teilen Meshes in eine Gruppe. */
export function meshesFrom(built, parent, { cast = true, receive = false, castFor = null } = {}) {
  const list = [];
  for (const { geometry, material } of built) {
    const m = new THREE.Mesh(geometry, material);
    const isGlow = material.userData.glow;
    m.castShadow = castFor ? castFor(material) : (cast && !isGlow && !material.transparent);
    m.receiveShadow = receive && !isGlow;
    parent.add(m);
    list.push(m);
  }
  return list;
}

/** Parts einmal bauen (gecacht) und als Meshes in parent einhängen. */
export function cachedParts(key, buildFn, parent, opts) {
  const built = cached('parts|' + key, () => { const P = buildFn(); return P.build(); });
  return meshesFrom(built, parent, opts);
}

// ---------------------------------------------------------------- Prozedurale Texturen
function hash2(i, j, seed) {
  let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n ^= n >>> 16;
  return (n & 0xffff) / 0xffff;
}
function vnoise(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const P = period;
  const w = (i, j) => hash2(((i % P) + P) % P, ((j % P) + P) % P, seed);
  const a = w(xi, yi), b = w(xi + 1, yi), c = w(xi, yi + 1), d = w(xi + 1, yi + 1);
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** Kachelbares fBm-Rauschen; x,y in [0,1). */
export function fbm(x, y, base = 4, oct = 4, seed = 1) {
  let sum = 0, amp = 0.5, norm = 0, f = base;
  for (let o = 0; o < oct; o++) { sum += amp * vnoise(x * f, y * f, f, seed + o * 17); norm += amp; amp *= 0.5; f *= 2; }
  return sum / norm;
}

function canvasTex(size, painter, { srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  painter(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
function pixelTex(size, fn, opts) {
  return canvasTex(size, (g, S) => {
    const img = g.createImageData(S, S);
    const d = img.data;
    const out = [0, 0, 0];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      fn(x / S, y / S, out);
      const i = (y * S + x) * 4;
      d[i] = out[0] * 255; d[i + 1] = out[1] * 255; d[i + 2] = out[2] * 255; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, opts);
}
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const mix = (a, b, t) => a + (b - a) * t;

export const TEX = {
  noise: () => cached('tex|noise', () => pixelTex(256, (x, y, o) => { const v = fbm(x, y, 4, 5, 3); o[0] = o[1] = o[2] = v; }, { srgb: false })),
  sand: () => cached('tex|sand', () => pixelTex(256, (x, y, o) => {
    const n = fbm(x, y, 4, 5, 11), strata = 0.5 + 0.5 * Math.sin((y * 9 + n * 1.6) * Math.PI * 2);
    const speck = hash2((x * 256) | 0, (y * 256) | 0, 5) > 0.93 ? -0.12 : 0;
    const v = clamp01(0.78 + 0.16 * n + 0.08 * strata + speck);
    o[0] = v; o[1] = v * 0.93; o[2] = v * 0.82;
  })),
  wood: () => cached('tex|wood', () => pixelTex(256, (x, y, o) => {
    const n = fbm(x, y, 2, 4, 21);
    const g = 0.5 + 0.5 * Math.sin((y * 24 + n * 5 + Math.sin(x * 6.28) * 0.6) * Math.PI);
    const crack = Math.pow(1 - Math.abs(Math.sin((y * 12 + n * 2) * Math.PI)), 30) * 0.35;
    const v = clamp01(0.62 + 0.22 * g + 0.12 * n - crack);
    o[0] = v * 0.95; o[1] = v * 0.88; o[2] = v * 0.78;
  })),
  rock: () => cached('tex|rock', () => pixelTex(256, (x, y, o) => {
    const n = fbm(x, y, 4, 6, 31), m = fbm(x + 0.3, y, 8, 3, 33);
    const cr = Math.pow(1 - Math.abs(m * 2 - 1), 18) * 0.5;
    const v = clamp01(0.55 + 0.45 * n - cr);
    o[0] = o[1] = o[2] = v;
  })),
  marble: () => cached('tex|marble', () => pixelTex(512, (x, y, o) => {
    const n = fbm(x, y, 3, 6, 41);
    const vein = Math.pow(1 - Math.abs(Math.sin((x * 3 + y * 2 + n * 4) * Math.PI)), 24);
    const vein2 = Math.pow(1 - Math.abs(Math.sin((x * 7 - y * 5 + n * 6) * Math.PI)), 40) * 0.6;
    const v = clamp01(0.96 - 0.05 * n - 0.3 * vein - 0.18 * vein2);
    o[0] = v; o[1] = v * 0.985; o[2] = v * 0.97;
  })),
  ice: () => cached('tex|ice', () => pixelTex(256, (x, y, o) => {
    const n = fbm(x, y, 3, 5, 51), m = fbm(x, y, 6, 3, 53);
    const cr = Math.pow(1 - Math.abs(m * 2 - 1), 28);
    const v = clamp01(0.72 + 0.2 * n + 0.35 * cr);
    o[0] = v * 0.9; o[1] = v * 0.97; o[2] = v;
  })),
  snow: () => cached('tex|snow', () => pixelTex(128, (x, y, o) => { const v = 0.9 + 0.1 * fbm(x, y, 8, 3, 61); o[0] = v; o[1] = v; o[2] = v; })),
  metal: () => cached('tex|metal', () => canvasTex(256, (g, S) => {
    // Gebürstetes Blech mit Panel-Fugen und Nieten
    const img = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      const v = 0.72 + 0.12 * fbm(x / S, y / S * 0.05, 32, 2, 71) + 0.06 * fbm(x / S, y / S, 4, 3, 72);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = clamp01(v) * 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    g.strokeStyle = 'rgba(20,20,22,0.85)'; g.lineWidth = 3;
    g.strokeRect(1.5, 1.5, S - 3, S - 3);
    g.beginPath(); g.moveTo(0, S / 2); g.lineTo(S, S / 2); g.stroke();
    for (const yy of [10, S / 2 - 10, S / 2 + 10, S - 10]) for (let xx = 12; xx < S; xx += 30) {
      g.fillStyle = 'rgba(30,30,32,0.9)'; g.beginPath(); g.arc(xx, yy, 3.4, 0, 6.3); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(xx - 1, yy - 1, 1.5, 0, 6.3); g.fill();
    }
  })),
  corrugated: () => cached('tex|corr', () => pixelTex(256, (x, y, o) => {
    const r = 0.5 + 0.5 * Math.cos(x * Math.PI * 2 * 16);
    const n = fbm(x, y, 4, 4, 81);
    const rust = clamp01((fbm(x, y, 3, 5, 82) - 0.62) * 4);
    const v = clamp01(0.55 + 0.35 * r + 0.1 * n);
    o[0] = mix(v, v * 0.9 + 0.12, rust); o[1] = mix(v, v * 0.6, rust); o[2] = mix(v, v * 0.45, rust);
  })),
  hazard: (a = '#ffc81e', b = '#16161a') => cached('tex|hz|' + a + b, () => canvasTex(128, (g, S) => {
    g.fillStyle = b; g.fillRect(0, 0, S, S);
    g.fillStyle = a;
    for (let k = -2; k < 3; k++) {
      g.beginPath();
      g.moveTo(k * S / 2, S); g.lineTo(k * S / 2 + S / 4, S); g.lineTo(k * S / 2 + S / 4 + S, 0); g.lineTo(k * S / 2 + S, 0);
      g.closePath(); g.fill();
    }
    // leichte Abnutzung
    const img = g.getImageData(0, 0, S, S);
    for (let i = 0; i < img.data.length; i += 4) {
      const x = (i / 4) % S, y = Math.floor(i / 4 / S);
      const w = fbm(x / S, y / S, 8, 3, 91);
      const f = 0.88 + 0.12 * w;
      img.data[i] *= f; img.data[i + 1] *= f; img.data[i + 2] *= f;
    }
    g.putImageData(img, 0, 0);
  })),
  chevron: () => cached('tex|chev', () => {
    const t = canvasTex(128, (g, S) => {
      g.clearRect(0, 0, S, S);
      // Pfeil zeigt in UV +v (wird auf -Z gelegt)
      const grd = g.createLinearGradient(0, S, 0, 0);
      grd.addColorStop(0, 'rgba(255,255,255,0.15)');
      grd.addColorStop(1, 'rgba(255,255,255,1)');
      g.fillStyle = grd;
      g.beginPath();
      g.moveTo(S * 0.08, S * 0.78); g.lineTo(S * 0.5, S * 0.36); g.lineTo(S * 0.92, S * 0.78);
      g.lineTo(S * 0.92, S * 0.98); g.lineTo(S * 0.5, S * 0.58); g.lineTo(S * 0.08, S * 0.98);
      g.closePath(); g.fill();
    });
    t.colorSpace = THREE.NoColorSpace;
    return t;
  }),
  panelGlow: () => cached('tex|pglow', () => canvasTex(128, (g, S) => {
    // Bildschirm-/Werbetafel-Raster (für Neon)
    const grd = g.createLinearGradient(0, 0, 0, S);
    grd.addColorStop(0, '#ff2fd0'); grd.addColorStop(1, '#5a1cff');
    g.fillStyle = grd; g.fillRect(0, 0, S, S);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (let y = 0; y < S; y += 4) g.fillRect(0, y, S, 1);
  })),
};

// ---------------------------------------------------------------- Shader-Patches
/** Fresnel-Rand (Rim-Light) als Emissive-Zugabe; optional Emissive aus Vertexfarbe. */
export function patchRim(mat, { color = '#ffffff', power = 2.5, strength = 1, vcolorEmissive = false, key = '' } = {}) {
  const u = { uRimColor: { value: new THREE.Color(color) }, uRimPower: { value: power }, uRimStrength: { value: strength } };
  mat.userData.rim = u;
  mat.onBeforeCompile = (shader) => {
    patchShader(shader, mat);
    Object.assign(shader.uniforms, u);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimColor; uniform float uRimPower; uniform float uRimStrength;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      ${vcolorEmissive ? '#if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)\n totalEmissiveRadiance *= vColor.rgb;\n#endif' : ''}
      { float ddRim = pow(1.0 - saturate(abs(dot(normalize(normal), normalize(vViewPosition)))), uRimPower);
        totalEmissiveRadiance += uRimColor * ddRim * uRimStrength; }`);
  };
  mat.customProgramCacheKey = () => (mat.userData.noBend ? 'nb|' : 'b|') + 'rim' + (vcolorEmissive ? 'v' : '') + key;
  return mat;
}

/** Emissive *= Vertexfarbe (für mehrfarbig leuchtende, aber beleuchtete Teile). */
export function patchVColorEmissive(mat, key = '') {
  mat.onBeforeCompile = (shader) => {
    patchShader(shader, mat);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n#if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)\n totalEmissiveRadiance *= vColor.rgb;\n#endif');
  };
  mat.customProgramCacheKey = () => (mat.userData.noBend ? 'nb|' : 'b|') + 'vce' + key;
  return mat;
}

// ---------------------------------------------------------------- Materialien
/** Selbstleuchtend, unbeleuchtet; Farbe = Vertexfarbe (HDR > 1 erlaubt → Bloom). */
export function glowMat(key = 'default', extra = {}) {
  return cached('mat|glow|' + key, () => {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, ...extra });
    m.userData.glow = true;
    return m;
  });
}
/** Additiver Glow (Halos, Strahlen) – Vertexfarbe. */
export function additiveMat(key = 'default', extra = {}) {
  return cached('mat|add|' + key, () => {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...extra });
    m.userData.glow = true;
    return m;
  });
}
export function paintMat(key = 'default', extra = {}) {
  return cached('mat|paint|' + key, () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.1, clearcoat: 0.6, clearcoatRoughness: 0.25, ...extra }));
}
export function metalMat(key = 'default', extra = {}) {
  return cached('mat|metal|' + key, () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.9, ...extra }));
}
export function chromeMat() {
  return cached('mat|chrome', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 1.0 }));
}
export function rubberMat() {
  return cached('mat|rubber', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.0 }));
}
export function darkMat() {
  return cached('mat|dark', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.6 }));
}
export function stripeMat(a, b) {
  return cached('mat|stripe|' + a + b, () => {
    const m = new THREE.MeshStandardMaterial({ map: TEX.hazard(a, b), roughness: 0.5, metalness: 0.1, vertexColors: true });
    return m;
  });
}
