// Fahrbahn: 20-m-Segmente, recycelt. Jede Zone liefert "Teile" (Deck, Geländer, Stützen, …),
// die je Zone als InstancedMesh gezeichnet werden (1 Instanz pro Segment) → wenige Draw-Calls.
import * as THREE from 'three';
import { SEGMENT_LENGTH, TRACK_HALF_WIDTH } from '../core/config.js';

/**
 * Deck-Geometrie: Oberseite (Gruppe 0, UV: u quer 0..1, v längs = Meter/texLen),
 * Seiten + Unterseite (Gruppe 1, UV: u längs, v nach unten). Entlang Z fein unterteilt.
 */
export function deckGeometry({ half = TRACK_HALF_WIDTH, len = SEGMENT_LENGTH, thick = 1.0, seg = 10, texLen = 10, sideTexLen = 10, bevel = 0.06 } = {}) {
  const pos = [], nor = [], uv = [], idxTop = [], idxSide = [];
  const zs = [];
  for (let i = 0; i <= seg; i++) zs.push(len / 2 - (len * i) / seg);
  const vAt = (z) => (len / 2 - z) / texLen;
  // Oberseite: 4 Spalten quer (bessere Normalen-Interpolation an den Rändern)
  const cols = 4;
  let base = pos.length / 3;
  for (let j = 0; j <= seg; j++) {
    for (let i = 0; i <= cols; i++) {
      const x = -half + (2 * half * i) / cols;
      pos.push(x, 0, zs[j]); nor.push(0, 1, 0); uv.push(i / cols, vAt(zs[j]));
    }
  }
  for (let j = 0; j < seg; j++) for (let i = 0; i < cols; i++) {
    const a = base + j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
    idxTop.push(a, b, c, b, d, c);
  }
  // Fase (kleine abgeschrägte Kante) + Seiten + Unterseite als Profil
  const prof = [
    [half, 0, 0.0], [half + bevel, -bevel, 0.06], [half + bevel, -thick + bevel, 0.94], [half, -thick, 1.0],
  ];
  for (const side of [-1, 1]) {
    base = pos.length / 3;
    for (let j = 0; j <= seg; j++) {
      for (let k = 0; k < prof.length; k++) {
        const [px, py, pv] = prof[k];
        const nx = k === 0 ? 0.7 : k === 3 ? 0.4 : 1;
        const ny = k === 0 ? 0.7 : k === 3 ? -0.6 : 0;
        const l = Math.hypot(nx, ny);
        pos.push(px * side, py, zs[j]); nor.push((nx / l) * side, ny / l, 0);
        uv.push((len / 2 - zs[j]) / sideTexLen, pv);
      }
    }
    const n = prof.length;
    for (let j = 0; j < seg; j++) for (let k = 0; k < n - 1; k++) {
      const a = base + j * n + k, b = a + 1, c = a + n, d = c + 1;
      if (side > 0) idxSide.push(a, b, c, b, d, c); else idxSide.push(a, c, b, b, c, d);
    }
  }
  // Unterseite
  base = pos.length / 3;
  for (let j = 0; j <= seg; j++) {
    for (const x of [-half, half]) { pos.push(x, -thick, zs[j]); nor.push(0, -1, 0); uv.push((x + half) / (2 * half), vAt(zs[j])); }
  }
  for (let j = 0; j < seg; j++) {
    const a = base + j * 2, b = a + 1, c = a + 2, d = a + 3;
    idxSide.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([...idxTop, ...idxSide]);
  g.addGroup(0, idxTop.length, 0);
  g.addGroup(idxTop.length, idxSide.length, 1);
  g.computeBoundingSphere();
  return g;
}

const _m = new THREE.Matrix4();

export function createTrack(root, { ahead = 280, behind = 30 } = {}) {
  const L = SEGMENT_LENGTH;
  const cap = Math.ceil((ahead + behind) / L) + 3;
  const zoneParts = new Map(); // zoneId -> [{mesh, every, offset, count}]
  let segs = []; // [{k, zone}]
  let kLo = 0, kHi = -1;
  let origin = 0;
  let dirty = true;

  function register(zoneId, parts) {
    const list = [];
    for (const p of parts) {
      const mesh = new THREE.InstancedMesh(p.geo, p.mat, cap);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = !!p.castShadow;
      mesh.receiveShadow = p.receiveShadow !== false;
      mesh.name = `track-${zoneId}-${p.name || 'part'}`;
      mesh.visible = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      root.add(mesh);
      list.push({ mesh, every: p.every || 1, offset: p.offset || 0, y: p.y || 0 });
    }
    zoneParts.set(zoneId, list);
  }

  function rebuild() {
    for (const list of zoneParts.values()) for (const p of list) p.mesh.count = 0;
    for (const sg of segs) {
      const list = zoneParts.get(sg.zone);
      if (!list) continue;
      const zc = -((sg.k + 0.5) * L - origin);
      for (const p of list) {
        if (((sg.k % p.every) + p.every) % p.every !== p.offset % p.every) continue;
        _m.makeTranslation(0, p.y, zc);
        p.mesh.setMatrixAt(p.mesh.count++, _m);
      }
    }
    for (const list of zoneParts.values()) for (const p of list) {
      p.mesh.visible = p.mesh.count > 0;
      p.mesh.instanceMatrix.needsUpdate = true;
    }
    dirty = false;
  }

  return {
    register,
    has: (zoneId) => zoneParts.has(zoneId),
    get segments() { return segs; },
    setOrigin(o) { origin = o; dirty = true; },
    /** alle Segmente neu (z. B. reset/instant) */
    clear() { segs = []; kLo = 0; kHi = -1; dirty = true; },
    /** restyle: Segmente ab k mit neuer Zone versehen */
    restyleFrom(sFrom, zoneId) {
      for (const sg of segs) if (sg.k * L >= sFrom) sg.zone = zoneId;
      dirty = true;
    },
    update(s, styleAt) {
      const lo = Math.floor((s - behind) / L);
      const hi = Math.floor((s + ahead) / L);
      if (segs.length === 0) { kLo = lo; kHi = lo - 1; }
      // hinten entfernen
      while (segs.length && segs[0].k < lo) { segs.shift(); dirty = true; }
      kLo = segs.length ? segs[0].k : lo;
      // vorne anfügen
      let next = segs.length ? segs[segs.length - 1].k + 1 : lo;
      while (next <= hi) { segs.push({ k: next, zone: styleAt(next * L + 0.01) }); next++; dirty = true; }
      kHi = next - 1;
      if (dirty) rebuild();
    },
  };
}
