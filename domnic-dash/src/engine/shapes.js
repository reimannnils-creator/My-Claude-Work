// DashGL – 2D-Formen, eigene Triangulierung (Ohren-Abschneiden mit Loch-Brücken) und Extrusion.
import { Vector2 } from './math.js';
import { Builder } from './geometry.js';

// ---------------------------------------------------------------- Shape
export class Shape {
  constructor(points) {
    this.cmds = [];   // [typ, ...parameter]
    this.holes = [];
    this.cx = 0; this.cy = 0;
    this._started = false;
    if (points && points.length) {
      this.moveTo(points[0].x ?? points[0][0], points[0].y ?? points[0][1]);
      for (let i = 1; i < points.length; i++) this.lineTo(points[i].x ?? points[i][0], points[i].y ?? points[i][1]);
    }
  }
  moveTo(x, y) { this.cmds.push(['M', x, y]); this.cx = x; this.cy = y; this._started = true; return this; }
  lineTo(x, y) { if (!this._started) return this.moveTo(x, y); this.cmds.push(['L', x, y]); this.cx = x; this.cy = y; return this; }
  quadraticCurveTo(qx, qy, x, y) { this.cmds.push(['Q', this.cx, this.cy, qx, qy, x, y]); this.cx = x; this.cy = y; return this; }
  bezierCurveTo(ax, ay, bx, by, x, y) { this.cmds.push(['C', this.cx, this.cy, ax, ay, bx, by, x, y]); this.cx = x; this.cy = y; return this; }
  // Kreisbogen um (cx, cy) – absolute Mitte. ccw=true: gegen den Uhrzeigersinn (steigender Winkel)
  arc(cx, cy, r, a0, a1, ccw = true) {
    const sx = cx + Math.cos(a0) * r, sy = cy + Math.sin(a0) * r;
    if (!this._started) this.moveTo(sx, sy);
    else if (Math.abs(sx - this.cx) > 1e-9 || Math.abs(sy - this.cy) > 1e-9) this.lineTo(sx, sy);
    let d = a1 - a0;
    if (Math.abs(d) >= Math.PI * 2 - 1e-9) d = ccw ? Math.PI * 2 : -Math.PI * 2;
    else if (ccw && d <= 0) d += Math.PI * 2;
    else if (!ccw && d >= 0) d -= Math.PI * 2;
    this.cmds.push(['A', cx, cy, r, a0, d]);
    this.cx = cx + Math.cos(a0 + d) * r; this.cy = cy + Math.sin(a0 + d) * r;
    return this;
  }
  absarc(cx, cy, r, a0, a1, ccw = true) { return this.arc(cx, cy, r, a0, a1, ccw); }
  ellipse(cx, cy, rx, ry, a0 = 0, a1 = Math.PI * 2, ccw = true) {
    let d = a1 - a0;
    if (Math.abs(d) >= Math.PI * 2 - 1e-9) d = ccw ? Math.PI * 2 : -Math.PI * 2;
    const sx = cx + Math.cos(a0) * rx, sy = cy + Math.sin(a0) * ry;
    if (!this._started) this.moveTo(sx, sy); else this.lineTo(sx, sy);
    this.cmds.push(['E', cx, cy, rx, ry, a0, d]);
    this.cx = cx + Math.cos(a0 + d) * rx; this.cy = cy + Math.sin(a0 + d) * ry;
    return this;
  }
  closePath() { return this; } // Konturen sind immer geschlossen
  // Punktliste (ohne doppelten Endpunkt)
  getPoints(curveSegments = 12) {
    const pts = [];
    const push = (x, y) => {
      const l = pts[pts.length - 1];
      if (!l || Math.abs(l.x - x) > 1e-9 || Math.abs(l.y - y) > 1e-9) pts.push(new Vector2(x, y));
    };
    for (const c of this.cmds) {
      switch (c[0]) {
        case 'M': case 'L': push(c[1], c[2]); break;
        case 'Q': for (let i = 1; i <= curveSegments; i++) {
          const t = i / curveSegments, u = 1 - t;
          push(u * u * c[1] + 2 * u * t * c[3] + t * t * c[5], u * u * c[2] + 2 * u * t * c[4] + t * t * c[6]);
        } break;
        case 'C': for (let i = 1; i <= curveSegments; i++) {
          const t = i / curveSegments, u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
          push(a * c[1] + b * c[3] + d * c[5] + e * c[7], a * c[2] + b * c[4] + d * c[6] + e * c[8]);
        } break;
        case 'A': case 'E': {
          const ell = c[0] === 'E', cx = c[1], cy = c[2], rx = c[3], ry = ell ? c[4] : c[3], a0 = ell ? c[5] : c[4], d = ell ? c[6] : c[5];
          const n = Math.max(2, Math.ceil(curveSegments * Math.abs(d) / Math.PI));
          for (let i = 1; i <= n; i++) { const a = a0 + d * i / n; push(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry); }
        } break;
      }
    }
    if (pts.length > 1) { const a = pts[0], b = pts[pts.length - 1]; if (Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9) pts.pop(); }
    return pts;
  }
}
export const Path = Shape;

// ---------------------------------------------------------------- Triangulierung
export function signedArea(pts) {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j].x * pts[i].y - pts[i].x * pts[j].y);
  return a / 2;
}

/**
 * Trianguliert eine Kontur mit Löchern.
 * contour: Vector2[] (beliebige Orientierung), holes: Vector2[][]
 * Rückgabe: Indexliste (Tripel) in das Feld [...contour, ...holes[0], ...holes[1], …], Dreiecke gegen den Uhrzeigersinn.
 */
export function triangulate(contour, holes = []) {
  const P = [];
  const ring = (pts, wantCCW) => {
    const base = P.length;
    for (const p of pts) P.push(p);
    const ids = pts.map((_, i) => base + i);
    const ccw = signedArea(pts) > 0;
    if (ccw !== wantCCW) ids.reverse();
    return ids;
  };
  let poly = ring(contour, true);
  const holeRings = holes.filter((h) => h.length >= 3).map((h) => ring(h, false));
  if (poly.length < 3) return [];
  // Löcher von rechts nach links einbinden
  const maxX = (r) => r.reduce((m, k) => Math.max(m, P[k].x), -Infinity);
  holeRings.sort((a, b) => maxX(b) - maxX(a));
  for (const h of holeRings) poly = bridgeHole(P, poly, h);
  return earClip(P, poly);
}

const cross3 = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const same = (a, b) => Math.abs(a.x - b.x) < 1e-10 && Math.abs(a.y - b.y) < 1e-10;
function inTri(a, b, c, p) { // inklusive Kanten
  return cross3(a, b, p) >= -1e-12 && cross3(b, c, p) >= -1e-12 && cross3(c, a, p) >= -1e-12;
}

// Loch (im Uhrzeigersinn) über eine Brückenkante mit dem Polygon verbinden
function bridgeHole(P, poly, hole) {
  // rechtester Loch-Punkt M
  let mi = 0;
  for (let i = 1; i < hole.length; i++) if (P[hole[i]].x > P[hole[mi]].x) mi = i;
  const M = P[hole[mi]];
  // Strahl nach +x: nächste Schnittkante
  let best = Infinity, bi = -1, ix = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = P[poly[i]], b = P[poly[(i + 1) % poly.length]];
    if ((a.y <= M.y && b.y >= M.y) || (b.y <= M.y && a.y >= M.y)) {
      const x = a.y === b.y ? Math.max(a.x, b.x) : a.x + (M.y - a.y) * (b.x - a.x) / (b.y - a.y);
      if (x >= M.x - 1e-12 && x < best) { best = x; bi = i; ix = x; }
    }
  }
  if (bi < 0) return poly; // Loch liegt nicht im Polygon
  const ia = poly[bi], ib = poly[(bi + 1) % poly.length];
  let pk = P[ia].x > P[ib].x ? bi : (bi + 1) % poly.length;
  if (same(P[poly[bi]], { x: ix, y: M.y })) pk = bi;
  else if (same(P[poly[(bi + 1) % poly.length]], { x: ix, y: M.y })) pk = (bi + 1) % poly.length;
  else {
    // reflexe Ecken im Dreieck (M, I, Pk) verdecken ggf. die Sicht -> die mit kleinstem Winkel nehmen
    const I = { x: ix, y: M.y }, Pp = P[poly[pk]];
    let bestAng = Infinity, bestD = Infinity;
    for (let i = 0; i < poly.length; i++) {
      if (i === pk) continue;
      const c = P[poly[i]], pr = P[poly[(i - 1 + poly.length) % poly.length]], nx = P[poly[(i + 1) % poly.length]];
      if (cross3(pr, c, nx) > 0) continue; // konvex -> egal
      const tri = cross3(M, I, Pp) > 0 ? inTri(M, I, Pp, c) : inTri(M, Pp, I, c);
      if (!tri || same(c, M)) continue;
      const dx = c.x - M.x, dy = c.y - M.y, ang = Math.abs(Math.atan2(dy, dx)), d = dx * dx + dy * dy;
      if (ang < bestAng - 1e-12 || (Math.abs(ang - bestAng) <= 1e-12 && d < bestD)) { bestAng = ang; bestD = d; pk = i; }
    }
  }
  const out = poly.slice(0, pk + 1);
  for (let k = 0; k <= hole.length; k++) out.push(hole[(mi + k) % hole.length]);
  out.push(poly[pk]);
  for (let i = pk + 1; i < poly.length; i++) out.push(poly[i]);
  return out;
}

function earClip(P, poly) {
  const n = poly.length, prev = new Int32Array(n), next = new Int32Array(n), tris = [];
  for (let i = 0; i < n; i++) { prev[i] = (i - 1 + n) % n; next[i] = (i + 1) % n; }
  let count = n, cur = 0, guard = 0;
  const isEar = (i) => {
    const a = P[poly[prev[i]]], b = P[poly[i]], c = P[poly[next[i]]];
    if (cross3(a, b, c) <= 1e-14) return false;
    for (let j = next[next[i]]; j !== prev[i]; j = next[j]) {
      const p = P[poly[j]];
      if (same(p, a) || same(p, b) || same(p, c)) continue;
      // nur reflexe Ecken können im Ohr liegen
      if (cross3(P[poly[prev[j]]], p, P[poly[next[j]]]) > 0) continue;
      if (inTri(a, b, c, p)) return false;
    }
    return true;
  };
  while (count > 3 && guard < n * n + 10) {
    let found = false;
    for (let k = 0, i = cur; k < count; k++, i = next[i]) {
      if (isEar(i)) {
        tris.push(poly[prev[i]], poly[i], poly[next[i]]);
        next[prev[i]] = next[i]; prev[next[i]] = prev[i]; count--; cur = next[i]; found = true; break;
      }
    }
    if (!found) { // entartet: kollineare/doppelte Ecke entfernen, sonst Notschnitt
      let i = cur, k = 0, rm = -1;
      for (; k < count; k++, i = next[i]) {
        const a = P[poly[prev[i]]], b = P[poly[i]], c = P[poly[next[i]]];
        if (Math.abs(cross3(a, b, c)) <= 1e-14) { rm = i; break; }
      }
      if (rm < 0) { rm = cur; tris.push(poly[prev[rm]], poly[rm], poly[next[rm]]); }
      next[prev[rm]] = next[rm]; prev[next[rm]] = prev[rm]; count--; cur = next[rm];
    }
    guard++;
  }
  if (count === 3) {
    const a = poly[prev[cur]], b = poly[cur], c = poly[next[cur]];
    if (Math.abs(cross3(P[a], P[b], P[c])) > 1e-14) tris.push(a, b, c);
  }
  return tris;
}

// ---------------------------------------------------------------- Extrusion
// Kontur-Daten: Punkte, Kanten-Normalen (nach außen = rechts der Laufrichtung), Gehrung, harte Ecken
function contourInfo(pts) {
  const n = pts.length, en = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    let dx = b.x - a.x, dy = b.y - a.y; const l = Math.hypot(dx, dy) || 1;
    en.push([dy / l, -dx / l]);
  }
  const vtx = [];
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const n1 = en[(i - 1 + n) % n], n2 = en[i];
    const d = n1[0] * n2[0] + n1[1] * n2[1];
    let mx = n1[0] + n2[0], my = n1[1] + n2[1];
    const k = 1 + d;
    if (k < 1e-4) { mx = n2[0]; my = n2[1]; } else { mx /= k; my /= k; }
    const ml = Math.hypot(mx, my); if (ml > 3) { mx *= 3 / ml; my *= 3 / ml; }
    const sl = Math.hypot(n1[0] + n2[0], n1[1] + n2[1]) || 1;
    vtx.push({ p: pts[i], miter: [mx, my], hard: d < 0.866, nIn: n1, nOut: n2, nSmooth: [(n1[0] + n2[0]) / sl, (n1[1] + n2[1]) / sl], u: acc });
    const b = pts[(i + 1) % n]; acc += Math.hypot(b.x - pts[i].x, b.y - pts[i].y);
  }
  return { vtx, len: acc };
}

function extrudeInto(B, shape, o) {
  const cs = o.curveSegments;
  let outer = shape.getPoints(cs);
  let holes = (shape.holes || []).map((h) => h.getPoints(cs)).filter((h) => h.length >= 3);
  if (outer.length < 3) return;
  if (signedArea(outer) < 0) outer = outer.slice().reverse();
  holes = holes.map((h) => (signedArea(h) > 0 ? h.slice().reverse() : h));
  const tris = triangulate(outer, holes);
  const contours = [outer, ...holes].map(contourInfo);
  const d = o.depth, bevel = o.bevel, bs = bevel ? o.bevelSize : 0, bt = bevel ? o.bevelThickness : 0, S = bevel ? Math.max(1, o.bevelSegments) : 0;
  // Profil-Ringe: { inset, z, no (Anteil nach außen), nz }
  const rings = [];
  if (bevel) {
    for (let k = 0; k <= S; k++) { const t = (k / S) * Math.PI / 2, s = Math.sin(t), c = Math.cos(t); let a = s / bs, b = -c / bt; const l = Math.hypot(a, b) || 1; rings.push([bs * (1 - s), -d / 2 - bt * c, a / l, b / l]); }
    for (let k = S; k >= 0; k--) { const t = (k / S) * Math.PI / 2, s = Math.sin(t), c = Math.cos(t); let a = s / bs, b = c / bt; const l = Math.hypot(a, b) || 1; rings.push([bs * (1 - s), d / 2 + bt * c, a / l, b / l]); }
  } else {
    rings.push([0, -d / 2, 1, 0], [0, d / 2, 1, 0]);
  }
  const zf = d / 2 + bt;
  // Seitenwände
  if (d + 2 * bt > 1e-9) for (const ci of contours) {
    const V = ci.vtx, n = V.length;
    const ids = []; // ids[r][i] = [vor, nach]
    for (const [inset, z, no, nz] of rings) {
      const row = [];
      for (let i = 0; i < n; i++) {
        const v = V[i], px = v.p.x - v.miter[0] * inset, py = v.p.y - v.miter[1] * inset;
        if (v.hard) {
          const a = B.v(px, py, z, v.nIn[0] * no, v.nIn[1] * no, nz, v.u, z);
          const b = B.v(px, py, z, v.nOut[0] * no, v.nOut[1] * no, nz, v.u, z);
          row.push([a, b]);
        } else {
          const a = B.v(px, py, z, v.nSmooth[0] * no, v.nSmooth[1] * no, nz, v.u, z);
          row.push([a, a]);
        }
      }
      // Naht: letzter Punkt bekommt eigene u-Koordinate (Umfang)
      ids.push(row);
    }
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = ids[r][i][1], b = ids[r][j][0], c = ids[r + 1][j][0], e = ids[r + 1][i][1];
      B.t(a, b, c); B.t(a, c, e);
    }
  }
  // Deckel (eingerückt um bevelSize)
  const all = []; for (const ci of contours) for (const v of ci.vtx) all.push(v);
  for (const front of [true, false]) {
    const base = B.p.length / 3, z = front ? zf : -zf, nz = front ? 1 : -1;
    for (const v of all) { const x = v.p.x - v.miter[0] * bs, y = v.p.y - v.miter[1] * bs; B.v(x, y, z, 0, 0, nz, x, y); }
    for (let t = 0; t < tris.length; t += 3) front ? B.t(base + tris[t], base + tris[t + 1], base + tris[t + 2]) : B.t(base + tris[t], base + tris[t + 2], base + tris[t + 1]);
    if (d + 2 * bt <= 1e-9) break; // flache Form: nur Vorderseite
  }
}

export function extrude(shapes, opts = {}) {
  const o = { depth: 1, bevel: false, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 3, curveSegments: 12, ...opts };
  if (o.bevelEnabled !== undefined) o.bevel = o.bevelEnabled;
  const B = new Builder();
  for (const s of Array.isArray(shapes) ? shapes : [shapes]) extrudeInto(B, s, o);
  return B.build();
}

// Flache Form in der XY-Ebene (Normale +Z)
export function shapeGeometry(shapes, curveSegments = 12) {
  return extrude(shapes, { depth: 0, bevel: false, curveSegments });
}
