// Node-Tests für DashGL: Mathe (Inverse, compose/Euler, lookAt, Projektion, Quaternion, Farbe),
// Triangulierung (Flächensumme, Löcher) und Geometrie-Generatoren (Umlaufsinn nach außen).
// Aufruf: node tools/engine-test.mjs
import { Vector3, Matrix4, Quaternion, Color, Frustum } from '../src/engine/math.js';
import { Shape, triangulate, signedArea, extrude } from '../src/engine/shapes.js';
import { geoBasic as G } from '../src/engine/geometry.js';
import { bend, bendPoint } from '../src/engine/bend.js';

let fails = 0, passes = 0;
const ok = (cond, msg) => { if (cond) passes++; else { fails++; console.log('FEHLER:', msg); } };
const near = (a, b, e = 1e-4) => Math.abs(a - b) <= e;
const matNear = (A, B, e = 1e-4) => A.elements.every((v, i) => near(v, B.elements[i], e));
const rnd = (() => { let s = 12345; return () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296); })();

// ---------------------------------------------------------------- Matrix-Inverse
for (let k = 0; k < 200; k++) {
  const m = new Matrix4().compose(new Vector3(rnd() * 10 - 5, rnd() * 10 - 5, rnd() * 10 - 5), new Vector3(rnd() * 6, rnd() * 6, rnd() * 6), new Vector3(0.2 + rnd() * 3, 0.2 + rnd() * 3, 0.2 + rnd() * 3));
  const inv = m.clone().invert();
  ok(matNear(new Matrix4().multiplyMatrices(m, inv), new Matrix4(), 1e-4), 'M·M⁻¹ = I (' + k + ')');
}
{ // allgemeine Matrix (mit Perspektive)
  const m = new Matrix4().makePerspective(60, 1.5, 0.1, 100);
  ok(matNear(new Matrix4().multiplyMatrices(m, m.clone().invert()), new Matrix4(), 1e-4), 'Projektion invertierbar');
}

// ---------------------------------------------------------------- compose = T·Rx·Ry·Rz·S
for (let k = 0; k < 50; k++) {
  const p = new Vector3(rnd() * 4, rnd() * 4, rnd() * 4), r = new Vector3(rnd() * 6 - 3, rnd() * 6 - 3, rnd() * 6 - 3), s = new Vector3(0.5 + rnd(), 0.5 + rnd(), 0.5 + rnd());
  const ref = new Matrix4().makeTranslation(p.x, p.y, p.z)
    .multiply(new Matrix4().makeRotationX(r.x)).multiply(new Matrix4().makeRotationY(r.y)).multiply(new Matrix4().makeRotationZ(r.z))
    .multiply(new Matrix4().makeScale(s.x, s.y, s.z));
  ok(matNear(new Matrix4().compose(p, r, s), ref, 1e-5), 'compose entspricht T·Rx·Ry·Rz·S');
  // Euler zurückgewinnen
  const e = new Matrix4().compose(new Vector3(), r, new Vector3(1, 1, 1)).extractEuler(new Vector3());
  ok(matNear(new Matrix4().compose(new Vector3(), e, new Vector3(1, 1, 1)), new Matrix4().compose(new Vector3(), r, new Vector3(1, 1, 1)), 1e-5), 'extractEuler rundet');
  // Quaternion aus Euler = gleiche Drehung
  const q = new Quaternion().setFromEuler(r);
  ok(matNear(new Matrix4().composeQuaternion(new Vector3(), q, new Vector3(1, 1, 1)), new Matrix4().compose(new Vector3(), r, new Vector3(1, 1, 1)), 1e-5), 'Quaternion.setFromEuler');
  const v = new Vector3(rnd(), rnd(), rnd());
  ok(v.clone().applyQuaternion(q).distanceTo(v.clone().applyMatrix4(new Matrix4().compose(new Vector3(), r, new Vector3(1, 1, 1)))) < 1e-5, 'applyQuaternion');
}

// ---------------------------------------------------------------- Normalenmatrix
{
  const m = new Matrix4().compose(new Vector3(1, 2, 3), new Vector3(0.3, -0.7, 1.1), new Vector3(2, 0.5, 1.5));
  const ref = m.clone().invert().transpose();
  const nm = new Matrix4().makeNormalMatrix(m);
  ok([0, 1, 2, 4, 5, 6, 8, 9, 10].every((i) => near(nm.elements[i], ref.elements[i], 1e-5)), 'Normalenmatrix = (M⁻¹)ᵀ');
}

// ---------------------------------------------------------------- lookAt (Kamera blickt entlang -Z auf das Ziel)
{
  const eye = new Vector3(3, 4, 5), target = new Vector3(-1, 0.5, -2), up = new Vector3(0, 1, 0);
  const m = new Matrix4().makeLookAt(eye, target, up);
  const fwd = new Vector3(-m.elements[8], -m.elements[9], -m.elements[10]);
  ok(fwd.distanceTo(target.clone().sub(eye).normalize()) < 1e-5, 'lookAt: -Z zeigt zum Ziel');
  const xAxis = new Vector3(m.elements[0], m.elements[1], m.elements[2]);
  ok(near(xAxis.y, 0, 1e-6), 'lookAt: X-Achse waagerecht');
  // View-Matrix bildet Ziel auf negative z ab
  m.elements[12] = eye.x; m.elements[13] = eye.y; m.elements[14] = eye.z;
  const view = m.clone().invert();
  const t = target.clone().applyMatrix4(view);
  ok(near(t.x, 0) && near(t.y, 0) && t.z < 0, 'View: Ziel auf -Z-Achse');
}

// ---------------------------------------------------------------- Projektion
{
  const P = new Matrix4().makePerspective(90, 2, 1, 10);
  const a = new Vector3(0, 0, -1).applyMatrix4(P), b = new Vector3(0, 0, -10).applyMatrix4(P);
  ok(near(a.z, -1) && near(b.z, 1), 'Perspektive: near→-1, far→+1');
  const c = new Vector3(2, 1, -1).applyMatrix4(P);
  ok(near(c.x, 1) && near(c.y, 1), 'Perspektive: Ränder bei fov 90 / aspect 2');
  const O = new Matrix4().makeOrthographic(-2, 2, 1, -1, 0.5, 10);
  const o = new Vector3(2, -1, -10).applyMatrix4(O);
  ok(near(o.x, 1) && near(o.y, -1) && near(o.z, 1), 'Orthografisch');
  // Frustum
  const F = new Frustum().setFromMatrix(P);
  ok(F.intersectsSphere(0, 0, -5, 0.1) && !F.intersectsSphere(0, 0, 5, 1) && !F.intersectsSphere(30, 0, -5, 1) && F.intersectsSphere(10.5, 0, -5, 1), 'Frustum-Test');
}

// ---------------------------------------------------------------- Farbe
{
  const c = new Color(0x808080);
  ok(near(c.r, 0.21586, 1e-4), 'sRGB 0x80 → linear 0.2159');
  ok(c.getHex() === 0x808080, 'getHex rundet zurück');
  ok(new Color('#f80').getHex() === 0xff8800 && new Color('rgb(255, 136, 0)').getHex() === 0xff8800, 'CSS-Formate');
  ok(new Color().setHSL(0, 1, 0.5).getHex() === 0xff0000 && new Color().setHSL(1 / 3, 1, 0.5).getHex() === 0x00ff00, 'setHSL');
  ok(new Color(1, 0.5, 0).getHex() === 0xff8000, 'Color(r,g,b) sRGB');
}

// ---------------------------------------------------------------- Biegung
{
  bend.h = 0.002; bend.v = -0.001; bend.refZ = 7; bend.start = 5;
  const p = bendPoint(new Vector3(1, 2, -98));
  ok(near(p.x, 1 + 0.002 * 100 * 100) && near(p.y, 2 - 0.001 * 10000), 'bendPoint');
  const q = bendPoint(new Vector3(1, 2, 3));
  ok(near(q.x, 1) && near(q.y, 2), 'bendPoint: nah = ungebogen');
}

// ---------------------------------------------------------------- Triangulierung
const triArea = (P, idx) => { let a = 0; for (let i = 0; i < idx.length; i += 3) { const A = P[idx[i]], B = P[idx[i + 1]], C = P[idx[i + 2]]; a += ((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x)) / 2; } return a; };
const allCCW = (P, idx) => { for (let i = 0; i < idx.length; i += 3) { const A = P[idx[i]], B = P[idx[i + 1]], C = P[idx[i + 2]]; if ((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) < -1e-12) return false; } return true; };
function checkShape(name, shape, cs = 12) {
  const outer = shape.getPoints(cs), holes = shape.holes.map((h) => h.getPoints(cs));
  const idx = triangulate(outer, holes);
  const P = [...outer, ...holes.flat()];
  const want = Math.abs(signedArea(outer)) - holes.reduce((s, h) => s + Math.abs(signedArea(h)), 0);
  const got = triArea(P, idx);
  ok(near(got, want, Math.abs(want) * 1e-6 + 1e-9), `${name}: Fläche ${got.toFixed(6)} = ${want.toFixed(6)}`);
  ok(allCCW(P, idx), `${name}: alle Dreiecke gegen den Uhrzeigersinn`);
  ok(idx.length / 3 === P.length - 2 + 2 * holes.length, `${name}: Dreiecksanzahl n-2+2h (${idx.length / 3})`);
}
{
  const sq = new Shape().moveTo(0, 0).lineTo(4, 0).lineTo(4, 3).lineTo(0, 3);
  checkShape('Rechteck', sq);
  const cw = new Shape().moveTo(0, 0).lineTo(0, 3).lineTo(4, 3).lineTo(4, 0); // im Uhrzeigersinn
  checkShape('Rechteck (CW)', cw);
  // U-Form (konkav)
  checkShape('U-Form', new Shape([[0, 0], [5, 0], [5, 4], [4, 4], [4, 1], [1, 1], [1, 4], [0, 4]]));
  // Stern
  const star = new Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.4 : 1; i ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  checkShape('Stern', star);
  // Rechteck mit zwei Löchern
  const pl = new Shape().moveTo(-3, -2).lineTo(3, -2).lineTo(3, 2).lineTo(-3, 2);
  const h1 = new Shape(); h1.arc(-1.5, 0, 0.8, 0, Math.PI * 2, true);
  const h2 = new Shape().moveTo(0.5, -1).lineTo(2.5, -1).lineTo(2.5, 1).lineTo(0.5, 1);
  pl.holes.push(h1, h2);
  checkShape('Platte mit 2 Löchern', pl);
  // Ring (Kreis mit Kreisloch)
  const ring = new Shape(); ring.arc(0, 0, 2, 0, Math.PI * 2);
  const rh = new Shape(); rh.arc(0, 0, 1, 0, Math.PI * 2, false); ring.holes.push(rh);
  checkShape('Kreisring', ring, 24);
  // Kurven
  const blob = new Shape().moveTo(0, 0).bezierCurveTo(1, -1, 3, -1, 4, 0).quadraticCurveTo(5, 2, 2, 3).lineTo(0, 2);
  checkShape('Bezier-Form', blob);
  // Zufällige sternförmige Polygone mit Loch in der Mitte
  for (let k = 0; k < 20; k++) {
    const s = new Shape(); const n = 8 + Math.floor(rnd() * 30);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, r = 2 + rnd() * 2; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const h = new Shape(); h.arc(rnd() * 0.4, rnd() * 0.4, 0.6 + rnd() * 0.6, 0, Math.PI * 2); s.holes.push(h);
    checkShape('Zufall ' + k, s, 10);
  }
}

// ---------------------------------------------------------------- Geometrie: Umlaufsinn & Normalen
function outward(name, g, center = new Vector3()) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, idx = g.index ? g.index.array : null;
  const cnt = idx ? idx.length : p.length / 3;
  let good = 0, bad = 0, nbad = 0;
  for (let t = 0; t < cnt; t += 3) {
    const a = idx ? idx[t] : t, b = idx ? idx[t + 1] : t + 1, c = idx ? idx[t + 2] : t + 2;
    const A = new Vector3(p[a * 3], p[a * 3 + 1], p[a * 3 + 2]), B = new Vector3(p[b * 3], p[b * 3 + 1], p[b * 3 + 2]), C = new Vector3(p[c * 3], p[c * 3 + 1], p[c * 3 + 2]);
    const fn = new Vector3().subVectors(B, A).cross(new Vector3().subVectors(C, A));
    if (fn.lengthSq() < 1e-14) continue;
    const m = A.clone().add(B).add(C).multiplyScalar(1 / 3).sub(center);
    if (fn.dot(m) >= 0) good++; else bad++;
    // Vertex-Normalen zeigen in dieselbe Richtung wie die Fläche
    const vn = new Vector3(n[a * 3] + n[b * 3] + n[c * 3], n[a * 3 + 1] + n[b * 3 + 1] + n[c * 3 + 1], n[a * 3 + 2] + n[b * 3 + 2] + n[c * 3 + 2]);
    if (vn.dot(fn) < 0) nbad++;
  }
  ok(bad === 0, `${name}: ${bad} von ${good + bad} Dreiecken zeigen nach innen`);
  ok(nbad === 0, `${name}: ${nbad} Normalen gegen den Umlauf`);
  ok(g.boundingSphere && g.boundingSphere.radius > 0, `${name}: Hüllkugel`);
}
outward('box', G.box(1, 2, 3, 2, 3, 4));
outward('roundedBox', G.roundedBox(1, 2, 3, 0.2, 3));
outward('sphere', G.sphere(1, 16, 8));
outward('sphere-teil', G.sphere(1, 16, 8, 0, Math.PI, 0.3, 1.5));
outward('icosphere', G.icosphere(1, 2));
outward('icosphere flach', G.icosphere(1, 1, true));
outward('cylinder', G.cylinder(0.5, 1, 2, 16, 3));
outward('cone', G.cone(1, 2, 16));
outward('capsule', G.capsule(0.5, 1, 6, 12));
outward('lathe', G.lathe([[0.001, -1], [1, -0.5], [0.8, 0.5], [0.001, 1]], 16));
outward('octahedron', G.octahedron(1));
outward('crystal', G.crystal(0.5, 2, 7), new Vector3(0, 0.04, 0));
// Torus: nach außen bezogen auf den Rohr-Mittelkreis
{
  const g = G.torus(2, 0.5, 8, 24); const p = g.attributes.position.array, idx = g.index.array; let bad = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const v = [0, 1, 2].map((k) => new Vector3(p[idx[t + k] * 3], p[idx[t + k] * 3 + 1], p[idx[t + k] * 3 + 2]));
    const fn = new Vector3().subVectors(v[1], v[0]).cross(new Vector3().subVectors(v[2], v[0]));
    if (fn.lengthSq() < 1e-14) continue;
    const m = v[0].clone().add(v[1]).add(v[2]).multiplyScalar(1 / 3);
    const ring = new Vector3(m.x, m.y, 0).normalize().multiplyScalar(2);
    if (fn.dot(m.clone().sub(ring)) < 0) bad++;
  }
  ok(bad === 0, 'torus: Dreiecke nach außen');
}
// Tube (Kreis-Bahn): nach außen bezogen auf die Bahn
{
  const path = (t) => new Vector3(Math.cos(t * Math.PI * 2) * 3, Math.sin(t * Math.PI * 2) * 3, 0);
  const g = G.tube(path, 40, 0.4, 8, true); const p = g.attributes.position.array, idx = g.index.array; let bad = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const v = [0, 1, 2].map((k) => new Vector3(p[idx[t + k] * 3], p[idx[t + k] * 3 + 1], p[idx[t + k] * 3 + 2]));
    const fn = new Vector3().subVectors(v[1], v[0]).cross(new Vector3().subVectors(v[2], v[0]));
    const m = v[0].clone().add(v[1]).add(v[2]).multiplyScalar(1 / 3);
    const c = new Vector3(m.x, m.y, 0).normalize().multiplyScalar(3);
    if (fn.dot(m.clone().sub(c)) < 0) bad++;
  }
  ok(bad === 0, 'tube: Dreiecke nach außen');
}
// Flächen: Normale +Y bzw. +Z
for (const [name, g, axis] of [['plane', G.plane(2, 3, 2, 2), 1], ['disc', G.disc(1, 12), 1], ['ring', G.ring(0.5, 1, 12), 1], ['planeXY', G.planeXY(2, 2), 2]]) {
  const p = g.attributes.position.array, idx = g.index.array; let bad = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const v = [0, 1, 2].map((k) => new Vector3(p[idx[t + k] * 3], p[idx[t + k] * 3 + 1], p[idx[t + k] * 3 + 2]));
    const fn = new Vector3().subVectors(v[1], v[0]).cross(new Vector3().subVectors(v[2], v[0]));
    if ([fn.x, fn.y, fn.z][axis] <= 0) bad++;
  }
  ok(bad === 0, `${name}: Vorderseite zeigt zur Normalen`);
}
// Extrusion mit Loch: geschlossen, nach außen, Volumen
{
  const s = new Shape().moveTo(-1, -1).lineTo(1, -1).lineTo(1, 1).lineTo(-1, 1);
  const h = new Shape(); h.arc(0, 0, 0.5, 0, Math.PI * 2); s.holes.push(h);
  for (const bevel of [false, true]) {
    const g = extrude(s, { depth: 0.5, bevel, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 3, curveSegments: 24 });
    const p = g.attributes.position.array, idx = g.index.array;
    let vol = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const A = new Vector3(p[idx[t] * 3], p[idx[t] * 3 + 1], p[idx[t] * 3 + 2]), B = new Vector3(p[idx[t + 1] * 3], p[idx[t + 1] * 3 + 1], p[idx[t + 1] * 3 + 2]), C = new Vector3(p[idx[t + 2] * 3], p[idx[t + 2] * 3 + 1], p[idx[t + 2] * 3 + 2]);
      vol += A.dot(new Vector3().crossVectors(B, C)) / 6;
    }
    const area = 4 - Math.abs(signedArea(h.getPoints(24)));
    const want = bevel ? null : area * 0.5;
    ok(vol > 0, `extrude(bevel=${bevel}): Volumen positiv (${vol.toFixed(4)})`);
    if (want) ok(near(vol, want, 1e-4), `extrude: Volumen ${vol.toFixed(4)} = ${want.toFixed(4)}`);
    g.computeBounds();
    ok(near(g.boundingBox.min.z, -(0.25 + (bevel ? 0.1 : 0))) && near(g.boundingBox.max.z, 0.25 + (bevel ? 0.1 : 0)), 'extrude: mittig in Z');
  }
}

console.log(`\nDashGL-Tests: ${passes} bestanden, ${fails} fehlgeschlagen`);
process.exit(fails ? 1 : 0);
