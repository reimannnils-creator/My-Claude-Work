// Fahrbahn: 20-m-Segmente, recycelt. Jede Zone liefert "Teile" (Deck-Oberseite, Deck-Seiten, Geländer,
// Stützen, …), die je Zone als InstancedMesh gezeichnet werden (1 Instanz pro Segment) → wenige Draw-Calls.
import * as E from '../engine/index.js';
import { SEGMENT_LENGTH, TRACK_HALF_WIDTH } from '../core/config.js';

function geomFrom(pos, nor, uv, idx) {
  const g = new E.Geometry();
  g.setAttribute('position', new Float32Array(pos), 3);
  g.setAttribute('normal', new Float32Array(nor), 3);
  g.setAttribute('uv', new Float32Array(uv), 2);
  g.setIndex(idx);
  g.computeBounds();
  return g;
}

/**
 * Deck-Geometrie: { top } Oberseite (UV: u quer 0..1, v längs = Meter/texLen),
 * { side } Fase + Seiten + Unterseite (UV: u längs, v nach unten). Entlang Z fein unterteilt.
 */
export function deckGeometry({ half = TRACK_HALF_WIDTH, len = SEGMENT_LENGTH, thick = 1.0, seg = 10, texLen = 10, sideTexLen = 10, bevel = 0.06 } = {}) {
  const zs = [];
  for (let i = 0; i <= seg; i++) zs.push(len / 2 - (len * i) / seg);
  const vAt = (z) => (len / 2 - z) / texLen;
  // Oberseite
  const tp = [], tn = [], tu = [], ti = [];
  const cols = 4;
  for (let j = 0; j <= seg; j++) {
    for (let i = 0; i <= cols; i++) {
      const x = -half + (2 * half * i) / cols;
      tp.push(x, 0, zs[j]); tn.push(0, 1, 0); tu.push(i / cols, vAt(zs[j]));
    }
  }
  for (let j = 0; j < seg; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
    ti.push(a, b, c, b, d, c);
  }
  // Seiten (Profil: Fase, Wand, untere Kante) + Unterseite
  const sp = [], sn = [], su = [], si = [];
  const prof = [[half, 0, 0.0], [half + bevel, -bevel, 0.06], [half + bevel, -thick + bevel, 0.94], [half, -thick, 1.0]];
  for (const side of [-1, 1]) {
    const base = sp.length / 3;
    for (let j = 0; j <= seg; j++) {
      for (let k = 0; k < prof.length; k++) {
        const [px, py, pv] = prof[k];
        const nx = k === 0 ? 0.7 : k === 3 ? 0.4 : 1;
        const ny = k === 0 ? 0.7 : k === 3 ? -0.6 : 0;
        const l = Math.hypot(nx, ny);
        sp.push(px * side, py, zs[j]); sn.push((nx / l) * side, ny / l, 0);
        su.push((len / 2 - zs[j]) / sideTexLen, pv);
      }
    }
    const n = prof.length;
    for (let j = 0; j < seg; j++) for (let k = 0; k < n - 1; k++) {
      const a = base + j * n + k, b = a + 1, c = a + n, d = c + 1;
      if (side > 0) si.push(a, b, c, b, d, c); else si.push(a, c, b, b, c, d);
    }
  }
  const base = sp.length / 3;
  for (let j = 0; j <= seg; j++) {
    for (const x of [-half, half]) { sp.push(x, -thick, zs[j]); sn.push(0, -1, 0); su.push((x + half) / (2 * half), vAt(zs[j])); }
  }
  for (let j = 0; j < seg; j++) {
    const a = base + j * 2, b = a + 1, c = a + 2, d = a + 3;
    si.push(a, c, b, b, c, d);
  }
  return { top: geomFrom(tp, tn, tu, ti), side: geomFrom(sp, sn, su, si) };
}

export function createTrack(root, { ahead = 280, behind = 30 } = {}) {
  const L = SEGMENT_LENGTH;
  const cap = Math.ceil((ahead + behind) / L) + 3;
  const zoneParts = new Map(); // zoneId -> [{mesh, every, offset, y}]
  let segs = []; // [{k, zone}]
  let origin = 0;
  let dirty = true;

  function register(zoneId, parts) {
    const list = [];
    for (const p of parts) {
      const mesh = new E.InstancedMesh(p.geo, p.mat, cap);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = !!p.castShadow;
      mesh.receiveShadow = p.receiveShadow !== false;
      mesh.name = `track-${zoneId}-${p.name || 'part'}`;
      mesh.visible = false;
      if (p.renderOrder !== undefined) mesh.renderOrder = p.renderOrder;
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
        if ((((sg.k % p.every) + p.every) % p.every) !== p.offset % p.every) continue;
        p.mesh.setTransformAt(p.mesh.count++, 0, p.y, zc);
      }
    }
    for (const list of zoneParts.values()) for (const p of list) {
      p.mesh.visible = p.mesh.count > 0;
      p.mesh.needsUpdate = true;
    }
    dirty = false;
  }

  return {
    register,
    has: (zoneId) => zoneParts.has(zoneId),
    get segments() { return segs; },
    setOrigin(o) { origin = o; dirty = true; },
    clear() { segs = []; dirty = true; },
    restyleFrom(sFrom, zoneId) {
      for (const sg of segs) if (sg.k * L >= sFrom) sg.zone = zoneId;
      dirty = true;
    },
    update(s, styleAt) {
      const lo = Math.floor((s - behind) / L);
      const hi = Math.floor((s + ahead) / L);
      while (segs.length && segs[0].k < lo) { segs.shift(); dirty = true; }
      let next = segs.length ? segs[segs.length - 1].k + 1 : lo;
      while (next <= hi) { segs.push({ k: next, zone: styleAt(next * L + 0.01) }); next++; dirty = true; }
      if (dirty) rebuild();
    },
  };
}
