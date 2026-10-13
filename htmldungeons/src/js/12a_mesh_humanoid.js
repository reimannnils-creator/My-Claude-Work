// Figuren-Meshes (Paket humanoid): Kopf mit Gesicht, Frisuren, Bärte, Körper, Arme, Hände, Beine, Stiefel.
// Jedes Teil wird je Aussehen EINMAL gebaut (ID = 'hum_' + Teil + Hash der relevanten Optionen) und danach instanziert.
// Maße in Einheiten der Grundfigur (scale 1, Kopf 0.56); humanoidDef (07_models.js) skaliert über ms.
// Koordinaten je Teil = Gelenkraum: +Y oben, +Z vorn (Gesicht), rechte Körperseite = +X (links wird gespiegelt).

// ---------- Grundwerkzeuge ----------
function humHash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + s.length.toString(36); }
// Mesh-ID für Teil 'kind' mit Parametern p (Baufunktion HUM_B[kind] wird einmal registriert, gebaut beim ersten Zeichnen)
function humMesh(kind, p) {
  const id = 'hum_' + kind + '_' + humHash(JSON.stringify(p));
  if (!MESHES[id]) { const fn = HUM_B[kind]; regMesh(id, (m) => { fn(m, p); }); }
  return id;
}
const hrgb = (c, d) => (c ? hexRGB(c) : hexRGB(d || '#808080'));
const cMul = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
const cMix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cLum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
function humC(m, c, em = 0) { m.col = c; m.em = em; return m; }
// +Y des lokalen Raums auf Richtung n drehen
function humAlignY(m, n) { m.ry(Math.atan2(n[0], n[2])).rx(Math.acos(clamp(n[1], -1, 1))); return m; }
// +Z des lokalen Raums auf Richtung n drehen
function humAlignZ(m, n) { m.ry(Math.atan2(n[0], n[2])).rx(-Math.asin(clamp(n[1], -1, 1))); return m; }

// Parametrische Fläche fn(u,v) → [x,y,z] mit glatten (numerischen) Normalen.
// o: closeU (Ring), flip, col(u,v,p) → [r,g,b]|null, wind(u,v,p), ao(u,v,p), uvs (Kachelung)
function humSurf(m, nu, nv, fn, o = {}) {
  const W = nu + 1, H = nv + 1, n = W * H, cu = !!o.closeU, sg = o.flip ? -1 : 1;
  const P = new Array(n), N = new Array(n);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) P[j * W + i] = fn(i / nu, j / nv);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let i0 = i - 1, i1 = i + 1;
    if (cu) { if (i0 < 0) i0 = nu - 1; if (i1 > nu) i1 = 1; } else { if (i0 < 0) i0 = 0; if (i1 > nu) i1 = nu; }
    const j0 = j > 0 ? j - 1 : 0, j1 = j < nv ? j + 1 : nv;
    const a = P[j * W + i0], b = P[j * W + i1], c = P[j0 * W + i], d = P[j1 * W + i];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
    const nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux, l = Math.hypot(nx, ny, nz);
    N[j * W + i] = l > 1e-10 ? [nx / l * sg, ny / l * sg, nz / l * sg] : null;
  }
  // Pole: Mittel der Nachbarzeile
  for (let j = 0; j < H; j++) {
    let miss = false; for (let i = 0; i < W; i++) if (!N[j * W + i]) { miss = true; break; }
    if (!miss) continue;
    const jj = j === 0 ? 1 : j === nv ? nv - 1 : j + 1; let ax = 0, ay = 0, az = 0;
    for (let i = 0; i < W; i++) { const q = N[jj * W + i]; if (q) { ax += q[0]; ay += q[1]; az += q[2]; } }
    const l = Math.hypot(ax, ay, az) || 1;
    for (let i = 0; i < W; i++) if (!N[j * W + i]) N[j * W + i] = [ax / l, ay / l, az / l];
  }
  // UV über Bogenlänge (Meter)
  const U = new Float32Array(n), V = new Float32Array(n), us = o.uvs || 1;
  for (let j = 0; j < H; j++) for (let i = 1; i < W; i++) { const a = P[j * W + i - 1], b = P[j * W + i]; U[j * W + i] = U[j * W + i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); }
  for (let i = 0; i < W; i++) for (let j = 1; j < H; j++) { const a = P[(j - 1) * W + i], b = P[j * W + i]; V[j * W + i] = V[(j - 1) * W + i] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); }
  const C = new Array(n), Wd = new Array(n), A = new Array(n);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, u = i / nu, v = j / nv;
    C[k] = o.col ? o.col(u, v, P[k], N[k]) : null; Wd[k] = o.wind ? o.wind(u, v, P[k]) : null; A[k] = o.ao ? o.ao(u, v, P[k]) : 1;
  }
  const put = (k) => { const p = P[k], q = N[k]; m.v(p[0], p[1], p[2], q[0], q[1], q[2], U[k] * us, V[k] * us, A[k], C[k], Wd[k]); };
  const same = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-7;
  const tri = (a, b, c) => { if (same(P[a], P[b]) || same(P[b], P[c]) || same(P[a], P[c])) return; put(a); put(b); put(c); };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * W + i, b = a + 1, c = a + W + 1, d = a + W;
    const pa = P[a], pb = P[b], pc = P[c], pd = P[d];
    const e1 = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]], e2 = [pd[0] - pb[0], pd[1] - pb[1], pd[2] - pb[2]];
    const fx = e1[1] * e2[2] - e1[2] * e2[1], fy = e1[2] * e2[0] - e1[0] * e2[2], fz = e1[0] * e2[1] - e1[1] * e2[0];
    const na = N[a], nc = N[c];
    if (fx * (na[0] + nc[0]) + fy * (na[1] + nc[1]) + fz * (na[2] + nc[2]) >= 0) { tri(a, b, c); tri(a, c, d); } else { tri(a, c, b); tri(a, d, c); }
  }
  return m;
}
// Querschnitte (unten → oben oder beliebig): [{y, rx, rz, x, z, e (Superellipse), f(a) radialer Faktor}]
// o: wie humSurf + seg, a0 (Startwinkel), capB/capT (Deckel), warp(p, a, j) verformt Punkte
function humLoft(m, secs, seg, o = {}) {
  const n = secs.length;
  const pt = (s, a, j) => {
    const c = Math.cos(a), si = Math.sin(a), e = 2 / (s.e || o.e || 2), r = s.f ? s.f(a) : 1;
    const p = [(s.x || 0) + s.rx * r * Math.sign(c) * Math.pow(Math.abs(c), e), s.y, (s.z || 0) + s.rz * r * Math.sign(si) * Math.pow(Math.abs(si), e)];
    return o.warp ? o.warp(p, a, j) : p;
  };
  const a0 = o.a0 || 0, span = o.span || TAU;
  humSurf(m, seg, n - 1, (u, v) => { const j = Math.round(v * (n - 1)); return pt(secs[j], a0 + u * span, j); },
    Object.assign({}, o, { closeU: span >= TAU - 1e-6, col: o.col ? (u, v, p, q) => o.col(u, Math.round(v * (n - 1)), p, q, a0 + u * span) : null }));
  for (const [cap, j] of [[o.capB, 0], [o.capT, n - 1]]) {
    if (!cap) continue;
    const s = secs[j], cy = s.y, cx = s.x || 0, cz = s.z || 0, up = (j === 0) === (secs[0].y < secs[n - 1].y) ? -1 : 1;
    const cc = o.capCol || null;
    for (let i = 0; i < seg; i++) {
      const p0 = pt(s, a0 + i / seg * span, j), p1 = pt(s, a0 + (i + 1) / seg * span, j);
      if (up > 0) { m.v(cx, cy, cz, 0, 1, 0, 0.5, 0.5, 1, cc); m.v(p1[0], p1[1], p1[2], 0, 1, 0, p1[0], p1[2], 1, cc); m.v(p0[0], p0[1], p0[2], 0, 1, 0, p0[0], p0[2], 1, cc); }
      else { m.v(cx, cy, cz, 0, -1, 0, 0.5, 0.5, 1, cc); m.v(p0[0], p0[1], p0[2], 0, -1, 0, p0[0], p0[2], 1, cc); m.v(p1[0], p1[1], p1[2], 0, -1, 0, p1[0], p1[2], 1, cc); }
    }
  }
  return m;
}
// Verformte Kugel: fn(dx,dy,dz,u,v) → Punkt; θ von t0 (unten, 0) bis t1 (oben, π); t0f(a) variable Untergrenze; a0/a1 Winkelbereich
function humBlob(m, fn, nu, nv, o = {}) {
  const a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU, t1 = o.t1 ?? Math.PI;
  humSurf(m, nu, nv, (u, v) => {
    const a = a0 + (a1 - a0) * u, t0 = o.t0f ? o.t0f(a) : (o.t0 ?? 0), tt = o.t1f ? o.t1f(a) : t1, th = t0 + (tt - t0) * (o.vmap ? o.vmap(v) : v);
    return fn(Math.sin(th) * Math.cos(a), -Math.cos(th), Math.sin(th) * Math.sin(a), u, v, a);
  }, Object.assign({ closeU: a1 - a0 >= TAU - 1e-6 }, o));
  return m;
}
// Flache, leicht gewölbte Haarsträhne entlang eines Pfades (breiter als eine Röhre, wirkt wie fallendes Haar)
function humRibbon(m, pts, wf, c, seed = 0) {
  const P = (v) => splinePoint(pts, clamp(v, 0, 1));
  humSurf(m, 4, 6, (u, v) => {
    const p = P(v), q = P(v + 0.02), t = V3.norm([q[0] - p[0], q[1] - p[1], q[2] - p[2]]);
    const out = V3.norm([p[0], 0, p[2] + 0.02]), side = V3.norm(V3.cross(t, out)), w = wf(v), b = Math.sin(u * Math.PI) * 0.022 * (1 - v * 0.5);
    return [p[0] + side[0] * (u - 0.5) * w + out[0] * b, p[1] + side[1] * (u - 0.5) * w, p[2] + side[2] * (u - 0.5) * w + out[2] * b];
  }, { col: (u, v) => humStrand(c, u * 9 + seed, 1 - v), wind: (u, v) => v * 0.35 });
}
// Sich verjüngende Strähne/Röhre mit Spitze
function humLock(m, pts, r0, r1 = 0.004, seg = 5) { m.tube(pts, (t) => lerp(r0, r1, t * t * 0.4 + t * 0.6), seg); return m; }

// ---------- Kopfform ----------
const HUM_HEAD = { cy: 0.31, rx: 0.272, ry: 0.292, rz: 0.27 };
// Punkt auf der Kopfoberfläche für Einheitsrichtung (dx,dy,dz); jaw = Kieferverjüngung, s = Schalenfaktor (Haare, Helme)
function humHeadPt(dx, dy, dz, jaw = 0.17, s = 1) {
  let x = dx, y = dy, z = dz;
  if (y < 0) { const t = y * y; x *= 1 - jaw * t * (0.6 + 0.4 * Math.max(0, z)); z *= 1 - 0.05 * t; }
  if (z < 0) z *= 1.07 + 0.05 * Math.max(0, y); else z *= 1 - 0.09 * z * z * z;
  if (y < -0.55 && z > 0) z += (-y - 0.55) * 0.12 * z; // Kinn
  y *= 1 + 0.03 * Math.max(0, y); // Oberkopf etwas höher
  return [x * HUM_HEAD.rx * s, HUM_HEAD.cy + y * HUM_HEAD.ry * s, z * HUM_HEAD.rz * s];
}
// Richtung aus Azimut (0 = vorn, + = rechts/+X) und Höhe (rad)
function humDir(az, el) { return [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)]; }
function humHP(az, el, s = 1, jaw) { const d = humDir(az, el); return humHeadPt(d[0], d[1], d[2], jaw, s); }
function humHN(p) { return V3.norm([p[0] / (HUM_HEAD.rx * HUM_HEAD.rx), (p[1] - HUM_HEAD.cy) / (HUM_HEAD.ry * HUM_HEAD.ry), p[2] / (HUM_HEAD.rz * HUM_HEAD.rz)]); }
// Gesichtspunkt mit Normale und Ausrichtung (für Augen/Brauen)
function humFace(az, el, push = 0, jaw) { const p = humHP(az, el, 1, jaw), n = humHN(p); return { p: [p[0] + n[0] * push, p[1] + n[1] * push, p[2] + n[2] * push], n, ry: Math.atan2(n[0], n[2]), rx: -Math.asin(clamp(n[1], -1, 1)) }; }
// Augen-/Brauenlagen (vom Rig benutzt)
const HUM_FACE = { eyeAz: 0.36, eyeEl: -0.06, browAz: 0.36, browEl: 0.2 };

// Iris sichtbar machen: dunkle Augenfarben aufhellen
function humIris(c) {
  const mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]);
  if (mx - mn < 0.035) return [0.42, 0.27, 0.15];
  const f = clamp(0.62 / Math.max(mx, 0.02), 1, 4.5); return [Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f)];
}

// ---------- Baufunktionen ----------
const HUM_B = {
  // Kopf: Schädel, Hals, Ohren, Nase, Mund, Wangen. p: {skin, mat, jaw, ears, nose, kind, fem, age, cheek}
  head(m, p) {
    if (p.kind === 'skelett') return humSkull(m, p);
    if (p.kind === 'puppe') return humSackHead(m, p);
    const skin = hrgb(p.skin), cry = p.kind === 'kristall', jaw = p.jaw;
    m.mat(p.mat || 'skin');
    const blush = cMix(skin, [0.9, 0.42, 0.38], 0.5), dark = cMul(skin, 0.82);
    // Hals
    humC(m, dark); m.save().t(0, -0.1, 0.0); m.cyl(0.09, 0.083, 0.2, 10, { caps: false }); m.restore();
    // Schädel
    humBlob(m, (dx, dy, dz) => humHeadPt(dx, dy, dz, jaw), cry ? 9 : 16, cry ? 7 : 12, {
      col: (u, v, P) => {
        let c = skin;
        if (!cry && p.cheek !== 0) { const w = Math.exp(-((Math.abs(P[0]) - 0.15) ** 2 + (P[1] - 0.225) ** 2) / 0.0035) * (P[2] > 0.1 ? 1 : 0); c = cMix(c, blush, w * 0.55); }
        if (P[2] < -0.05) c = cMul(c, 0.96);
        if (p.stubble && P[1] < 0.2 && P[2] > -0.1 && !(Math.abs(P[0]) < 0.06 && P[1] > 0.12)) c = cMix(c, hrgb(p.stubble), 0.35);
        return c;
      },
      ao: (u, v, P) => (P[1] < 0.06 ? 0.75 : 1),
    });
    if (cry) { // Kristallkopf: Facetten + Splitter statt Ohren
      humC(m, cMul(skin, 1.15), 0.25).mat('crystal');
      for (let i = 0; i < 5; i++) { const az = (i - 2) * 0.5 + Math.PI, el = 0.7 + (i % 2) * 0.25; const pp = humHP(az, el, 0.95), n = humHN(pp); m.save().t(pp[0], pp[1], pp[2]); humAlignY(m, V3.norm([n[0], n[1] + 0.6, n[2] - 0.3])); m.crystal(0.05 + (i % 3) * 0.01, 0.2 + (i % 2) * 0.1); m.restore(); }
      return;
    }
    // Ohren
    if (p.ears) {
      for (const sx of [-1, 1]) {
        const e = humFace(sx * 1.52, -0.04, -0.01, jaw);
        m.save().t(e.p[0], e.p[1], e.p[2]).ry(sx * 0.35);
        if (p.ears === 'spitz') {
          humC(m, skin); m.save().rz(-sx * 0.5).s(0.45, 1, 0.75); m.sphere(0.06, { seg: 7, rings: 5 }); m.restore();
          m.tube([[0, 0.02, -0.01], [sx * 0.04, 0.09, -0.04], [sx * 0.07, 0.17, -0.07]], (t) => lerp(0.038, 0.004, t), 6);
        } else {
          humC(m, skin); m.save().rz(-sx * 0.15).s(0.42, 1, 0.72); m.sphere(0.064, { seg: 8, rings: 5 }); m.restore();
        }
        humC(m, cMul(blush, 0.78)); m.save().t(sx * 0.016, -0.004, 0.008).s(0.3, 0.75, 0.5); m.sphere(0.05, { seg: 6, rings: 3 }); m.restore();
        m.restore();
      }
    }
    // Nase (klein; große Dorfnasen sind ein eigenes Teil)
    if (p.nose) {
      const nt = humFace(0, -0.24, 0.006, jaw);
      humC(m, cMix(skin, blush, 0.12));
      m.save().t(nt.p[0], nt.p[1], nt.p[2]).s(1.0, 0.85, 0.85); m.sphere(0.04, { seg: 8, rings: 5 }); m.restore();
      const nb = humFace(0, -0.05, -0.012, jaw);
      humC(m, skin); m.tube([nb.p, [0, (nb.p[1] + nt.p[1]) / 2, nt.p[2] - 0.005], [0, nt.p[1] + 0.02, nt.p[2] + 0.005]], [0.022, 0.03, 0.035], 7, { caps: false });
      humC(m, cMul(skin, 0.45));
      for (const sx of [-1, 1]) { m.save().t(sx * 0.018, nt.p[1] - 0.03, nt.p[2] + 0.012).s(1, 0.6, 1); m.sphere(0.011, { seg: 4, rings: 2 }); m.restore(); }
    }
    // Mund: Lächeln + Unterlippe
    const mouth = p.mouth || 'laecheln';
    const lipC = cMix(skin, [0.62, 0.22, 0.2], 0.45), lineC = cMix(cMul(skin, 0.35), [0.3, 0.06, 0.06], 0.4);
    const mp = []; for (let i = 0; i <= 6; i++) { const t = i / 6 - 0.5; const curve = mouth === 'ernst' ? 0.0 : mouth === 'grimmig' ? -0.05 : 0.07; const f = humFace(t * 0.48, -0.47 + curve * t * t * 4, 0.003, jaw); mp.push(f.p); }
    humC(m, lineC); m.tube(mp, (t) => 0.0085 * (1 - Math.abs(t - 0.5) * 0.8), 4);
    const lp = []; for (let i = 0; i <= 4; i++) { const t = i / 4 - 0.5; lp.push(humFace(t * 0.28, -0.53, 0.0, jaw).p); }
    humC(m, lipC); m.tube(lp, (t) => 0.016 * (1 - Math.abs(t - 0.5)), 5);
    if (p.age) { // Falten an Stirn und Augen
      humC(m, cMul(skin, 0.78));
      for (const el of [0.42, 0.5]) { const lp2 = []; for (let i = 0; i <= 4; i++) lp2.push(humFace((i / 4 - 0.5) * 0.7, el, 0.001, jaw).p); m.tube(lp2, 0.005, 4); }
    }
  },
  // Auge (Sklera, Iris, Pupille, Glanzpunkt) oder leuchtendes Auge. p: {iris, em, kind}
  eye(m, p) {
    const ic = hrgb(p.iris, '#2a2a2a');
    m.mat('smooth');
    if (p.em > 0) {
      humC(m, cMix(ic, [1, 1, 1], 0.15), Math.min(2.5, p.em)); m.save().t(0, 0, -0.008).s(1.15, 0.72, 0.45); m.sphere(0.056, { seg: 12, rings: 6 }); m.restore();
      humC(m, cMix(ic, [1, 1, 1], 0.7), Math.min(2.55, p.em * 1.4)); m.save().t(0, 0, 0.012).s(1.2, 0.6, 0.4); m.sphere(0.03, { seg: 8, rings: 5 }); m.restore();
      return;
    }
    if (p.kind === 'knopf') { // Knopfaugen (Puppe)
      humC(m, [0.12, 0.1, 0.1]); m.save().rx(Math.PI / 2); m.cyl(0.05, 0.05, 0.02, 12); m.restore();
      humC(m, [0.3, 0.28, 0.26]); for (const [x, y] of [[-0.015, 0.015], [0.015, 0.015], [-0.015, -0.015], [0.015, -0.015]]) { m.save().t(x, y, 0.022); m.sphere(0.007, { seg: 5, rings: 3 }); m.restore(); }
      return;
    }
    humC(m, [0.96, 0.94, 0.9]); m.save().t(0, 0, -0.014).s(1, 1.16, 0.52); m.sphere(0.056, { seg: 12, rings: 6 }); m.restore();
    // Iris als Fächer (Mitte hell, Rand dunkel), Pupille, Glanzpunkte
    const ir = humIris(ic), rimC = cMul(ir, 0.5), z0 = 0.0145, n = 12;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * TAU, a1 = (i + 1) / n * TAU, R = 0.036, sy = 1.12;
      m.v(0.002, -0.005, z0 + 0.003, 0, 0, 1, 0.5, 0.5, 1, cMix(ir, [1, 1, 1], 0.15));
      m.v(0.002 + Math.cos(a0) * R, -0.005 + Math.sin(a0) * R * sy, z0, 0, 0, 1, 0, 0, 1, rimC);
      m.v(0.002 + Math.cos(a1) * R, -0.005 + Math.sin(a1) * R * sy, z0, 0, 0, 1, 1, 0, 1, rimC);
    }
    humC(m, [0.03, 0.03, 0.04]); m.save().t(0.002, -0.005, z0 + 0.0035).rx(Math.PI / 2); m.s(1, 1, 1.12); m.disc(0.018, 10); m.restore();
    humC(m, [1, 1, 1], 0.9); m.save().t(0.016, 0.014, 0.022); m.sphere(0.0095, { seg: 5, rings: 3 }); m.restore();
    m.save().t(-0.012, -0.022, 0.02); m.sphere(0.005, { seg: 4, rings: 2 }); m.restore();
  },
  // Oberlid (bewegt sich beim Blinzeln) mit Wimpernlinie. p: {skin, mat, fem}
  lid(m, p) {
    const skin = hrgb(p.skin);
    m.mat(p.mat || 'skin'); humC(m, cMul(skin, 0.95));
    m.save().rx(-0.78); // Ruhelage: offen (Blinzeln dreht um +2.3 rad)
    m.save().t(0, 0, -0.008).s(1.12, 1.08, 0.9); m.sphere(0.068, { seg: 12, rings: 3, hemi: true }); m.restore();
    humC(m, [0.08, 0.06, 0.06]).mat(-1);
    const lp = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; lp.push([Math.cos(a) * 0.076, 0.0, Math.sin(a) * 0.053 - 0.008]); }
    m.tube(lp, (t) => 0.0055 * (0.6 + Math.sin(t * Math.PI) * 0.5), 3);
    if (p.fem) for (const k of [0, 1, 2]) { const a = 0.12 + k * 0.18; m.save().t(Math.cos(a) * 0.074, 0, Math.sin(a) * 0.05 - 0.008).rz(-0.9 - k * 0.15).ry(-0.4); m.cone(0.008, 0.035, 4); m.restore(); }
    m.restore();
  },
  // Augenbraue (rechte Seite, Innenende bei -X). p: {col, w}
  brow(m, p) {
    humC(m, hrgb(p.col)).mat('hair'); const w = p.w || 1;
    m.tube([[-0.05, -0.006, 0.004], [-0.015, 0.006, 0.008], [0.025, 0.008, 0.004], [0.055, -0.004, -0.006]], (t) => 0.013 * w * (1.1 - t * 0.6), 5);
  },
  // Große Dorfnase (eigenes Teil 'nose'). p: {col}
  bignose(m, p) {
    const c = hrgb(p.col); m.mat('skin');
    humC(m, c); m.tube([[0, 0.03, -0.03], [0, 0.0, 0.03], [0, -0.06, 0.07], [0, -0.12, 0.085]], (t) => 0.034 + t * 0.016, 9);
    m.save().t(0, -0.125, 0.08).s(1.05, 0.95, 1); m.sphere(0.052, { seg: 10, rings: 7 }); m.restore();
    humC(m, cMul(c, 0.4)); for (const sx of [-1, 1]) { m.save().t(sx * 0.022, -0.16, 0.085).s(1, 0.6, 1); m.sphere(0.012, { seg: 6, rings: 4 }); m.restore(); }
  },
  // Haare (Kappe + Stil). p: {col, style, skin, under}
  hair(m, p) { humHairCap(m, p); },
  // Hängende Haare am eigenen Gelenk (schwingen): lang, zopf, pony. p: {col, style}
  hairback(m, p) { humHairBack(m, p); },
  // Bart. p: {col, style, skin}
  beard(m, p) { humBeard(m, p); },
  // Rumpf mit Hemd/Jacke. p: {B, shirt, mat, skin, neck, cape, capeEm, kind, trim}
  torso(m, p) { humTorso(m, p); },
  // Becken/Hosenbund. p: {B, pants, mat, kind}
  hips(m, p) {
    const B = p.B, c = hrgb(p.pants);
    if (p.kind === 'skelett') { humC(m, hrgb(p.bone)).mat('bone'); m.save().t(0, -0.06, -0.02).s(1.3, 0.7, 0.8); m.sphere(0.13, { seg: 10, rings: 6 }); m.restore(); m.save().t(0, -0.06, 0.04).s(1, 1, 0.5); m.torus(0.1, 0.035, 10, 5); m.restore(); return; }
    const xs = B.bw / 0.6 * (B.fem ? 1.06 : 1), zs = B.bd / 0.34;
    m.mat(p.mat || 'cloth'); humC(m, c);
    humLoft(m, [{ y: -0.23, rx: 0.17 * xs, rz: 0.12 * zs }, { y: -0.17, rx: 0.235 * xs, rz: 0.148 * zs }, { y: -0.06, rx: 0.25 * xs, rz: 0.155 * zs }, { y: 0.07, rx: 0.243 * xs, rz: 0.152 * zs }], 14, { e: 2.4, capB: true, col: (u, j) => (j === 0 ? cMul(c, 0.8) : null), ao: (u, v, P) => (P[1] < -0.15 ? 0.7 : 1) });
  },
  // Oberarm (rechts). p: {B, sleeve, mat, skin, short, kind}
  uarm(m, p) { humUpperArm(m, p); },
  // Unterarm (rechts). p: {B, sleeve, mat, skin, short, cuff, bracer, kind}
  farm(m, p) { humForeArm(m, p); },
  // Hand (rechts, Faust um einen Griff entlang Z). p: {skin, glove, gmat, s, kind}
  hand(m, p) { humHand(m, p); },
  // Oberschenkel (rechts). p: {B, pants, mat, kind}
  thigh(m, p) { humThigh(m, p); },
  // Unterschenkel mit Stiefelschaft. p: {B, pants, mat, shoes, smat, kind}
  shin(m, p) { humShin(m, p); },
  // Stiefel. p: {B, shoes, smat, kind}
  foot(m, p) { humFoot(m, p); },
};

// ---------- Sonderköpfe ----------
function humSkull(m, p) {
  const bone = hrgb(p.skin, '#e8e2d0'), dk = [0.08, 0.06, 0.06];
  m.mat('bone'); humC(m, bone);
  m.save().t(0, -0.06, 0); m.cyl(0.04, 0.04, 0.16, 6); m.restore();
  for (let i = 0; i < 2; i++) { m.save().t(0, -0.02 + i * 0.06, -0.01).s(1, 0.5, 1); m.sphere(0.055, { seg: 8, rings: 4 }); m.restore(); }
  humBlob(m, (dx, dy, dz) => { const q = humHeadPt(dx, dy, dz, 0.32, 0.97); if (dy < -0.35) q[1] += 0.03; return q; }, 16, 12, { t0: 0.55, col: (u, v, P) => (P[1] < 0.2 ? cMul(bone, 0.9) : bone) });
  // Kiefer
  humC(m, cMul(bone, 0.92)); m.save().t(0, 0.1, 0.06).s(1, 0.55, 1.05); m.sphere(0.16, { seg: 12, rings: 6, hemi: false }); m.restore();
  // Augenhöhlen + Nasenloch
  humC(m, dk).mat(-1);
  for (const sx of [-1, 1]) { const e = humFace(sx * 0.36, -0.06, -0.012, 0.32); m.save().t(e.p[0], e.p[1], e.p[2]).ry(e.ry).s(1.1, 1, 0.55); m.sphere(0.068, { seg: 10, rings: 6 }); m.restore(); }
  const nz = humFace(0, -0.3, -0.006, 0.32); m.save().t(nz.p[0], nz.p[1], nz.p[2]).rz(Math.PI).s(0.6, 1, 0.35); m.cone(0.05, 0.07, 3); m.restore();
  // Zähne
  humC(m, cMul(bone, 1.08)).mat('bone');
  for (let i = -3; i <= 3; i++) { const f = humFace(i * 0.085, -0.56, -0.004, 0.32); m.save().t(f.p[0], f.p[1], f.p[2]).ry(f.ry); m.box(0.024, 0.04, 0.02, { bevel: 0.006 }); m.restore(); }
  // Risse
  humC(m, cMul(bone, 0.6)).mat(-1); m.tube([humHP(0.5, 0.9, 1.0), humHP(0.7, 0.7, 1.0), humHP(0.65, 0.5, 1.0)], 0.006, 3);
}
function humSackHead(m, p) {
  const c = hrgb(p.skin), st = cMul(c, 0.45);
  m.mat('cloth'); humC(m, cMul(c, 0.9));
  m.save().t(0, -0.1, 0); m.cyl(0.085, 0.09, 0.2, 10, { caps: false }); m.restore();
  humBlob(m, (dx, dy, dz) => { const q = humHeadPt(dx, dy, dz, 0.05, 1.0 + (fbm3(dx * 2, dy * 2, dz * 2, 3) - 0.5) * 0.12); return q; }, 16, 12, { col: (u, v, P) => cMul(c, 0.92 + hash3(Math.floor(u * 16), Math.floor(v * 12), 2) * 0.12) });
  // Nähte
  humC(m, st).mat(-1);
  const seam = []; for (let i = 0; i <= 8; i++) seam.push(humHP(0, -1.2 + i / 8 * 2.6, 1.012)); m.tube(seam, 0.007, 4);
  for (let i = 1; i < 8; i++) { const a = humHP(-0.06, -1.1 + i / 8 * 2.4, 1.01), b = humHP(0.06, -1.1 + i / 8 * 2.4 + 0.04, 1.01); m.tube([a, b], 0.006, 3); }
  // Mund als Zickzack-Naht
  const mz = []; for (let i = 0; i <= 8; i++) mz.push(humFace((i / 8 - 0.5) * 0.5, -0.45 + (i % 2) * 0.05, 0.004, 0.05).p); m.tube(mz, 0.007, 3);
  // Schnur am Hals
  humC(m, [0.55, 0.45, 0.3]).mat('rope'); m.save().t(0, 0.03, 0); m.torus(0.1, 0.02, 12, 5); m.restore();
}

// ---------- Haare ----------
// Untere Haargrenze (dy) je Azimut a (Kopfring: a = π/2 vorn) und Stil
function humHairMin(st, a) {
  const f = Math.sin(a);
  const front = st === 'bob' ? 0.3 : st === 'seite' ? 0.36 : st === 'dutt' || st === 'knoten' || st === 'pony' ? 0.5 : 0.44;
  const side = st === 'lang' ? -0.5 : st === 'bob' ? -0.45 : st === 'locken' ? -0.2 : st === 'zopf' || st === 'pony' ? 0.0 : -0.02;
  const back = st === 'lang' ? -0.62 : st === 'bob' ? -0.55 : st === 'locken' ? -0.62 : st === 'knoten' ? -0.35 : -0.5;
  if (f > 0) return lerp(side, front, smooth(clamp((f - 0.5) / 0.42, 0, 1)));
  return lerp(side, back, smooth(clamp(-f / 0.75, 0, 1)));
}
function humStrand(c, a, v, seed = 0) { const s = 0.8 + 0.3 * (0.5 + 0.5 * Math.sin(a * 17 + seed + Math.sin(a * 5) * 2)) + (v > 0.55 && v < 0.8 ? 0.12 : 0); return cMul(c, s); }
function humHairCap(m, p) {
  const st = p.style, c = hrgb(p.col);
  m.mat('hair');
  if (st === 'glatze') return;
  if (st === 'kranz') { // Haarkranz um Hinterkopf
    humC(m, c);
    humBlob(m, (dx, dy, dz) => humHeadPt(dx, dy, dz, 0.17, 1.06), 14, 3, { a0: Math.PI / 2 + 1.0, a1: Math.PI / 2 + TAU - 1.0, t0: Math.acos(0.45), t1: Math.acos(-0.2), col: (u, v, P, n) => humStrand(c, u * 9, v) });
    return;
  }
  const vol = st === 'locken' ? 1.08 : st === 'bob' ? 1.1 : st === 'irokese' ? 1.012 : st === 'knoten' ? 1.05 : 1.085;
  const capC = st === 'irokese' ? cMix(hrgb(p.skin), c, 0.45) : c;
  const sfun = (v) => lerp(1.012, vol, smooth(clamp(v / 0.16, 0, 1))) + (st === 'irokese' ? 0 : 0.035 * v);
  humBlob(m, (dx, dy, dz, u, v) => {
    const q = humHeadPt(dx, dy, dz, 0.17, sfun(v));
    if (st === 'bob' && v < 0.3) { const k = 1 - v / 0.3; q[0] *= 1 + 0.12 * k; q[2] *= 1 + 0.06 * k * (dz < 0 ? 1 : 0); }
    if (st === 'lang' && v < 0.35 && dz < 0.2) { const k = 1 - v / 0.35; q[0] *= 1 + 0.06 * k; }
    return q;
  }, 22, 10, { t0f: (a) => Math.acos(-humHairMin(st, a)), col: (u, v, P) => humStrand(capC, u * TAU, v), ao: (u, v) => (v < 0.08 ? 0.75 : 1) });
  const hp = (az, el, s) => humHP(az, el, s);
  humC(m, c);
  // Strähnen auf der Kappe (zurückgekämmt nach hinten bzw. vom Wirbel aus)
  if (st !== 'irokese' && st !== 'locken') {
    const back = st === 'pony' || st === 'dutt' || st === 'knoten' || st === 'zopf';
    for (let i = 0; i < (back ? 9 : 6); i++) {
      const az = (i / (back ? 8 : 5) - 0.5) * (back ? 2.2 : 3.6) + (back ? 0 : Math.PI);
      const pts = []; for (let k = 0; k <= 4; k++) { const el = back ? lerp(humHairMin(st, Math.PI / 2 - az) + 0.25, 1.35, k / 4) : lerp(1.3, 0.2, k / 4); const q = humHP(back ? az * (1 - k * 0.12) : az, el, (st === 'bob' ? 1.1 : 1.085) + 0.035 * Math.min(1, el / 1.2) + 0.004); pts.push(q); }
      humC(m, cMul(c, i % 2 ? 0.78 : 1.18)); m.tube(pts, (t) => 0.014 * (1 - t * 0.6), 3, { caps: false });
    }
  }
  if (st === 'kurz' || st === 'stachel' || st === 'locken' || st === 'lang' || st === 'bob' || st === 'seite' || st === 'zopf' || st === 'puffs') {
    // Pony/Stirnfransen
    if (st === 'bob') { for (let k = -3; k <= 3; k++) { const az = k * 0.17; humC(m, humStrand(c, k, 0.5)); humLock(m, [hp(az, 0.78, 1.08), hp(az * 1.05, 0.55, 1.1), hp(az * 1.08, 0.32, 1.06)], 0.05, 0.02, 5); } }
    else if (st === 'seite') { humC(m, cMul(c, 1.05)); humLock(m, [hp(-0.55, 0.8, 1.08), hp(-0.1, 0.72, 1.14), hp(0.3, 0.55, 1.12), hp(0.62, 0.36, 1.07)], 0.085, 0.02, 7); humLock(m, [hp(-0.3, 0.9, 1.1), hp(0.15, 0.78, 1.14), hp(0.5, 0.6, 1.1)], 0.06, 0.015, 6); }
    else if (st !== 'locken' && st !== 'puffs') { for (let k = -2; k <= 2; k++) { const az = k * 0.27; humC(m, humStrand(c, k * 2, 0.4)); humLock(m, [hp(az - 0.05, 0.78, 1.08), hp(az + 0.06, 0.6, 1.11), hp(az + 0.17, 0.42, 1.07)], 0.052, 0.008, 5); } }
  }
  if (st === 'kurz' || st === 'zopf') { for (let i = 0; i < 9; i++) { const az = (hash3(i, 3, 1) - 0.5) * 4.6 + (i % 2 ? Math.PI : 0), el = 0.55 + hash3(i, 3, 2) * 0.7; const q = hp(az, el, 1.07), n = humHN(q); humC(m, humStrand(c, i, 0.7)); m.save().t(q[0], q[1], q[2]); humAlignY(m, V3.norm([n[0], n[1] + 0.4, n[2] - 0.5])); m.cone(0.055, 0.1, 5); m.restore(); } }
  if (st === 'stachel') { for (let i = 0; i < 11; i++) { const az = (i / 11 - 0.5) * 4.2 + Math.PI, el = 0.45 + (i % 3) * 0.3; const q = hp(az + (i % 2) * 0.3, el, 1.05), n = humHN(q); humC(m, humStrand(c, i, 0.8)); m.save().t(q[0], q[1], q[2]); humAlignY(m, V3.norm([n[0], n[1] + 0.5, n[2] - 0.6])); m.cone(0.07, 0.2 + (i % 3) * 0.04, 5); m.restore(); } }
  if (st === 'locken') { for (let i = 0; i < 24; i++) { const az = (hash3(i, 7, 1) - 0.5) * 5.6 + (i < 6 ? 0 : Math.PI) * (i % 2), el = -0.3 + hash3(i, 7, 2) * 1.6; if (Math.sin(el) < humHairMin('locken', Math.PI / 2 - az) + 0.05) continue; const q = hp(az, el, 1.11); humC(m, humStrand(c, i * 3, hash3(i, 7, 3))); m.save().t(q[0], q[1], q[2]); m.sphere(0.068 + hash3(i, 7, 4) * 0.02, { seg: 7, rings: 5 }); m.restore(); } }
  if (st === 'irokese') { for (let i = 0; i < 8; i++) { const ps = 0.95 - i * 0.36; const d = [0, Math.cos(ps), Math.sin(ps)], q = humHeadPt(d[0], d[1], d[2], 0.17, 1.0); const n = humHN(q); humC(m, humStrand(c, i, 0.7)); m.save().t(q[0], q[1], q[2]); humAlignY(m, V3.norm([n[0], n[1] + 0.2, n[2] - 0.35])); m.s(0.38, 1, 1); m.cone(0.1, 0.2 + Math.sin(i / 7 * Math.PI) * 0.08, 6); m.restore(); } }
  if (st === 'dutt') { const q = hp(Math.PI, 0.6, 1.3); humC(m, cMul(c, 1.05)); m.save().t(q[0], q[1], q[2]); humBun(m, c, 0.12); m.restore(); }
  if (st === 'knoten') { const q = hp(Math.PI, 1.2, 1.18); m.save().t(q[0], q[1] + 0.02, q[2]); humBun(m, c, 0.1); m.restore(); }
  if (st === 'puffs') { for (const sx of [-1, 1]) { const q = hp(sx * 1.0, 0.8, 1.22); m.save().t(q[0], q[1], q[2]).rz(-sx * 0.5); humBun(m, c, 0.135); m.restore(); } }
  if (st === 'pony') { const q = hp(Math.PI, 0.55, 1.1); humC(m, [0.55, 0.2, 0.2]).mat('cloth'); m.save().t(q[0], q[1], q[2]).rx(1.1); m.torus(0.055, 0.02, 10, 5); m.restore(); }
  if (st === 'zopf') { const q = hp(Math.PI, 0.25, 1.06); humC(m, c).mat('hair'); m.save().t(q[0], q[1], q[2]); m.sphere(0.07, { seg: 8, rings: 5 }); m.restore(); }
  if (st === 'lang') { // Seitensträhnen vor den Schultern
    m.mat('hair');
    for (const sx of [-1, 1]) for (let k = 0; k < 2; k++) {
      const az = sx * (1.05 + k * 0.2), q0 = hp(az, 0.25, 1.06);
      humRibbon(m, [q0, [q0[0] * 1.05, q0[1] - 0.2, q0[2] - 0.01], [q0[0] * 1.1, q0[1] - 0.42, q0[2] - 0.05 * k], [q0[0] * 1.12 + sx * 0.02, q0[1] - 0.6, q0[2] - 0.06]], (t) => (0.13 - k * 0.025) * (1 - t * 0.55), c, sx * 3 + k);
    }
  }
}
function humBun(m, c, r) {
  humC(m, cMul(c, 1.04)).mat('hair'); m.sphere(r, { seg: 10, rings: 7 });
  humC(m, cMul(c, 0.8)); m.save().t(0, -r * 0.55, 0); m.torus(r * 0.75, r * 0.2, 10, 4); m.restore();
  m.save().ry(0.6).rz(0.3); m.torus(r * 0.98, r * 0.08, 12, 3); m.restore();
}
// Gelenk 'hairBack' liegt bei HUM_HAIRBACK (Kopfraum); Geometrie relativ dazu
const HUM_HAIRBACK = { lang: [0, 0.44, -0.2], pony: [0, 0.45, -0.28], zopf: [0, 0.24, -0.28] };
function humHairBack(m, p) {
  const st = p.style, c = hrgb(p.col), P0 = HUM_HAIRBACK[st] || HUM_HAIRBACK.lang;
  m.mat('hair'); m.save().t(-P0[0], -P0[1], -P0[2]);
  if (st === 'lang') {
    const len = p.len || 0.95;
    humSurf(m, 12, 6, (u, v) => {
      const a = -Math.PI / 2 + (u - 0.5) * 2.7, top = humHeadPt(Math.cos(a), 0.35, Math.sin(a), 0.17, 1.1);
      const y = lerp(top[1], top[1] - len * (1 + 0.07 * Math.sin(u * TAU * 3) ** 2), v);
      const rr = lerp(1, 1.12, v) + 0.06 * Math.sin(v * Math.PI);
      const z = lerp(top[2], Math.sin(a) * 0.26 - 0.06, smooth(v)) * (1 + 0.1 * v);
      return [top[0] * rr, y, z - 0.06 * v];
    }, { col: (u, v) => humStrand(c, u * 12, 1 - v), wind: (u, v) => v * 0.55 });
  } else if (st === 'pony') {
    humC(m, c);
    const path = [[0, 0, 0], [0, -0.03, -0.1], [0, -0.17, -0.16], [0, -0.34, -0.14], [0, -0.5, -0.1]];
    m.tube(path, (t) => 0.07 * (1 - t * 0.55) + 0.02 * Math.sin(t * Math.PI), 8);
    for (let k = 0; k < 4; k++) { humC(m, humStrand(c, k, 0.5)); m.save().t((k - 1.5) * 0.02, -0.48, -0.1).rz((k - 1.5) * 0.25).rx(0.15); m.s(1, -1, 1); m.cone(0.03, 0.14, 5); m.restore(); }
  } else if (st === 'zopf') {
    for (let i = 0; i < 8; i++) { const y = -0.04 - i * 0.075, side = i % 2 ? 1 : -1, r = 0.058 - i * 0.003; humC(m, humStrand(c, i, 0.5)); m.save().t(side * 0.012, y, -0.04 - Math.sin(i / 8 * 2) * 0.03).rz(side * 0.5).s(1, 1.45, 0.9); m.sphere(r, { seg: 8, rings: 5 }); m.restore(); }
    humC(m, [0.62, 0.2, 0.22]).mat('cloth'); m.save().t(0, -0.64, -0.05); m.torus(0.04, 0.018, 8, 4); m.restore();
    humC(m, c).mat('hair'); m.save().t(0, -0.66, -0.05).s(1, -1, 1); m.cone(0.045, 0.12, 6); m.restore();
  }
  m.restore();
}
function humBeard(m, p) {
  const st = p.style || 'voll', c = hrgb(p.col);
  m.mat('hair');
  const jaw = p.jaw ?? 0.17;
  if (st === 'voll' || st === 'lang') {
    humBlob(m, (dx, dy, dz) => {
      const q = humHeadPt(dx, dy, dz, jaw, 1.04 + 0.16 * Math.max(0, -dy) * Math.max(0, dz) + 0.03 * Math.max(0, dz));
      return q;
    }, 14, 6, { a0: Math.PI / 2 - 1.5, a1: Math.PI / 2 + 1.5, t0: 0.15, t1f: (a) => Math.acos(lerp(0.1, 0.6, smooth(clamp((Math.sin(a) - 0.55) / 0.38, 0, 1)))), col: (u, v) => humStrand(c, u * 14, v * 0.5), ao: (u, v) => (v < 0.2 ? 0.8 : 1) });
    // Bartgrenze oben ausblenden: Wangen-Kappe nur bis Mundhöhe vorn
    humC(m, c);
    m.save().t(0, 0.03, 0.17).s(1.3, 0.75, 1); m.sphere(0.12, { seg: 12, rings: 7 }); m.restore();
    if (st === 'lang') { humC(m, cMul(c, 1.04)); m.save().s(1, 1, 0.65); m.tube([[0, 0.04, 0.29], [0, -0.12, 0.33], [0, -0.3, 0.3], [0, -0.48, 0.26]], (t) => lerp(0.13, 0.01, t), 9); m.restore(); }
  }
  if (st === 'kinn') { humC(m, c); m.save().t(0, 0.02, 0.2); m.s(1, -1, 0.8); m.cone(0.07, 0.16, 8); m.restore(); m.save().t(0, 0.05, 0.21).s(1.3, 0.8, 0.8); m.sphere(0.06, { seg: 8, rings: 5 }); m.restore(); }
  // Schnurrbart
  const big = st === 'schnurr';
  humC(m, cMul(c, 1.06));
  for (const sx of [-1, 1]) {
    const a = humFace(sx * 0.02, -0.36, 0.012, jaw).p, b = humFace(sx * 0.2, -0.43, 0.02, jaw).p, d = humFace(sx * 0.36, -0.55, 0.015, jaw).p;
    const pts = big ? [a, b, d, [d[0] + sx * 0.05, d[1] + 0.05, d[2] - 0.02]] : [a, b, d];
    humLock(m, pts, big ? 0.04 : 0.032, 0.01, 6);
  }
}

// ---------- Rumpf ----------
// Grundquerschnitte des Rumpfes (für bw 0.6 / bd 0.34): [y, rx, rz]
const HUM_TORSO = [[-0.02, 0.262, 0.163], [0.08, 0.247, 0.155], [0.22, 0.25, 0.157], [0.4, 0.274, 0.167], [0.55, 0.292, 0.175], [0.65, 0.3, 0.173], [0.715, 0.288, 0.162], [0.76, 0.225, 0.13], [0.79, 0.12, 0.09]];
function humTorsoSecs(B, grow = 0) {
  const xs = B.bw / 0.6, zs = B.bd / 0.34;
  return HUM_TORSO.map(([y, rx, rz]) => {
    let fx = 1, fz = 1;
    if (B.fem) { if (y > 0.1 && y < 0.35) fx = 0.88; if (y > 0.6) fx = 0.93; }
    if (B.bulky && y > 0.1 && y < 0.5) fz = 1.08;
    return { y: y * B.th, rx: rx * xs * fx + grow, rz: rz * zs * fz + grow, e: 2.5 };
  });
}
function humTorsoWarp(B) {
  return (p, a) => {
    const fr = Math.max(0, Math.sin(a)), y = p[1] / B.th;
    if (B.fem) { const k = Math.exp(-((y - 0.5) ** 2) / 0.008) * Math.exp(-((Math.abs(p[0]) - 0.1 * B.bw / 0.6) ** 2) / 0.006); p[2] += 0.05 * k * fr; }
    if (B.bulky) { const k = Math.exp(-((y - 0.28) ** 2) / 0.02); p[2] += 0.05 * k * fr * fr; }
    if (!B.fem && !B.thin) { const k = Math.exp(-((y - 0.56) ** 2) / 0.012); p[2] += 0.018 * k * fr; } // Brust
    if (Math.sin(a) < 0) { const k = Math.exp(-((y - 0.6) ** 2) / 0.02); p[2] -= 0.012 * k; } // Schulterblätter
    return p;
  };
}
function humTorso(m, p) {
  const B = p.B;
  if (p.kind === 'skelett') return humRibcage(m, p);
  const c = hrgb(p.shirt), skin = hrgb(p.skin), mat = p.mat || 'cloth', trim = p.trim ? hrgb(p.trim) : cMul(c, 0.72);
  const secs = humTorsoSecs(B);
  const tunic = mat !== 'plate';
  if (tunic) secs.unshift({ y: -0.14, rx: secs[0].rx * 1.09, rz: secs[0].rz * 1.12, e: 2.3, f: (a) => 1 + 0.025 * Math.sin(a * 7) });
  else secs.unshift({ y: -0.08, rx: secs[0].rx * 1.04, rz: secs[0].rz * 1.06, e: 2.4 });
  const neck = p.neck || (mat === 'cloth' || mat === 'robe' || mat === 'fabric' ? 'v' : mat === 'leather' ? 'schnur' : 'rund');
  const th = B.th;
  m.mat(mat); humC(m, c);
  humLoft(m, secs, 18, {
    capT: true, capCol: cMul(c, 0.6), warp: humTorsoWarp(B),
    col: (u, j, P, n, a) => {
      const y = P[1] / th, fr = Math.sin(a);
      if (j <= 1) return trim; // Saum
      if (neck === 'v' && fr > 0.5 && y > 0.6 && Math.abs(P[0]) < (y - 0.6) * 0.75) return cMul(skin, 0.92);
      if (neck === 'schnur' && fr > 0.5 && Math.abs(P[0]) < 0.012 && y > 0.25) return cMul(c, 0.55);
      if (mat === 'plate' && fr > 0.8 && Math.abs(P[0]) < 0.02) return cMul(c, 1.22); // Grat
      if (mat === 'plate' && (Math.abs(y - 0.18) < 0.02 || Math.abs(y - 0.3) < 0.015)) return cMul(c, 0.7);
      if (Math.abs(Math.cos(a)) > 0.985) return cMul(c, 0.82); // Seitennaht
      return null;
    },
    ao: (u, v, P) => (P[1] < 0.02 ? 0.82 : 1),
  });
  // Kragen
  if (mat === 'plate') { humC(m, cMul(c, 1.05)).mat('plate'); m.save().t(0, 0.735 * th, 0); m.lathe([[0.18, 0], [0.165, 0.04], [0.13, 0.075], [0.115, 0.09]], 14); m.restore(); }
  else { humC(m, neck === 'v' ? trim : cMul(c, 0.85)).mat(mat === 'chain' || mat === 'scale' ? 'leather' : mat); m.save().t(0, 0.775 * th, 0).s(1, 1, 0.85); m.torus(0.122, 0.03, 14, 5); m.restore(); }
  // Verschnürung (Stoff) / Schnallen (Leder)
  if (neck === 'v') { humC(m, cMul(trim, 0.7)).mat('rope'); for (let k = 0; k < 3; k++) { const y = (0.64 + k * 0.045) * th, w = (y / th - 0.6) * 0.75; m.tube([[-w, y, 0.168 * B.bd / 0.34 + 0.008], [w, y + 0.03, 0.17 * B.bd / 0.34 + 0.008]], 0.006, 3); } }
  if (neck === 'schnur') { humC(m, cMul(c, 0.55)).mat('leather'); for (let k = 0; k < 3; k++) { const y = (0.32 + k * 0.14) * th; m.save().t(0, y, 0.172 * B.bd / 0.34 + (k === 1 ? 0.012 : 0.006)); m.box(0.12 * B.bw / 0.6, 0.028, 0.015, { bevel: 0.006 }); humC(m, [0.75, 0.68, 0.5]).mat('metal'); m.t(0.035, 0, 0.008); m.box(0.032, 0.036, 0.01, { bevel: 0.004 }); m.restore(); humC(m, cMul(c, 0.55)).mat('leather'); } }
  if (mat === 'scale' || mat === 'chain') { humC(m, mat === 'scale' ? [0.85, 0.66, 0.25] : cMul(trim, 0.8)).mat(mat === 'scale' ? 'gold' : 'leather'); m.save().t(0, -0.13 * th, 0).s(secs[0].rx / 0.28, 1, secs[0].rz / 0.18); m.torus(0.28, 0.014, 18, 4); m.restore(); }
  if (mat === 'robe' || mat === 'fabric') { humC(m, cMul(trim, 0.9)).mat('cloth'); m.save().t(0, 0.42 * th, 0.02).rz(0.55).s(1, 0.32, 0.62); m.torus(0.27 * B.bw / 0.6, 0.03, 16, 4); m.restore(); }
  // Schürze (Schmied) mit Nackenband
  if (p.apron) {
    const ac = hrgb(p.apron), hw = 0.2 * B.bw / 0.6;
    m.mat('leather'); humC(m, ac);
    const ap = (u, v) => { const y = lerp(0.6, -0.36, v) * th, x = (u - 0.5) * 2 * hw * (y < 0.25 ? 1.12 : 0.9 + 0.22 * (0.6 - y) / 0.35); const zt = humTorsoZ(B, Math.max(-0.02, Math.min(0.75, y))); const z = (y > 0 ? zt : humTorsoZ(B, -0.02) - y * 0.12) + 0.014 - Math.abs(u - 0.5) * 0.03 * (y > 0.2 ? 1 : 0); return [x, y, z]; };
    humSurf(m, 6, 8, ap, { col: (u, v) => (v > 0.96 || u < 0.04 || u > 0.96 ? cMul(ac, 0.7) : cMul(ac, 0.95 + 0.08 * Math.sin(v * 9))), wind: (u, v) => Math.max(0, v - 0.6) * 0.3 });
    const tl = ap(0, 0), tr = ap(1, 0);
    humC(m, cMul(ac, 0.6)); m.tube([tl, [tl[0] * 0.7, 0.79 * th, 0.06], [0, 0.82 * th, -0.08], [tr[0] * 0.7, 0.79 * th, 0.06], tr], 0.011, 4);
    humC(m, [0.6, 0.6, 0.62]).mat('metal'); m.save().t(hw * 0.5, 0.18 * th, humTorsoZ(B, 0.18) + 0.03); m.cyl(0.012, 0.012, 0.16, 6); m.restore();
    humC(m, [0.4, 0.28, 0.18]).mat('wood'); m.save().t(hw * 0.5, 0.33 * th, humTorsoZ(B, 0.33) + 0.03); m.cyl(0.02, 0.02, 0.08, 6); m.restore();
  }
  // Umhang-Schulterteil + Spangen
  if (p.cape) {
    const cc = hrgb(p.cape), em = p.capeEm || 0, xs = B.bw / 0.6, zs = B.bd / 0.34;
    m.mat('cloth'); humC(m, cc, em * 0.5);
    humLoft(m, [{ y: 0.6 * th, rx: 0.33 * xs, rz: 0.205 * zs, f: (a) => 1 + 0.03 * Math.sin(a * 9) }, { y: 0.69 * th, rx: 0.325 * xs, rz: 0.195 * zs }, { y: 0.765 * th, rx: 0.25 * xs, rz: 0.15 * zs }, { y: 0.8 * th, rx: 0.135, rz: 0.1 }], 18, { e: 2.3, col: (u, j) => (j === 0 ? cMul(cc, 0.75) : null) });
    humC(m, [0.92, 0.72, 0.3], 0.2 + em).mat('gold');
    for (const sx of [-1, 1]) { m.save().t(sx * 0.1 * xs, 0.66 * th, 0.18 * zs + 0.02).rx(Math.PI / 2); m.cyl(0.035, 0.035, 0.02, 10); m.restore(); }
    humC(m, [0.8, 0.62, 0.25]); m.tube([[-0.1 * xs, 0.66 * th, 0.2 * zs + 0.02], [0, 0.63 * th, 0.205 * zs + 0.025], [0.1 * xs, 0.66 * th, 0.2 * zs + 0.02]], 0.007, 4);
  }
}
function humRibcage(m, p) {
  const bone = hrgb(p.bone || p.shirt, '#e0dac8'), th = p.B.th, dk = cMul(bone, 0.8);
  m.mat('bone');
  // Wirbelsäule
  humC(m, dk); for (let i = 0; i < 9; i++) { m.save().t(0, (i * 0.085 - 0.02) * th, -0.06); m.box(0.07, 0.05, 0.07, { bevel: 0.015 }); m.restore(); }
  // Rippen
  humC(m, bone);
  for (let k = 0; k < 5; k++) {
    const y = (0.36 + k * 0.08) * th, w = 0.2 - Math.abs(k - 2.6) * 0.022, d = 0.13 - Math.abs(k - 2.5) * 0.012;
    for (const sx of [-1, 1]) m.tube([[0, y, -0.06], [sx * w * 0.8, y + 0.01, -0.07], [sx * w, y - 0.02, 0.02], [sx * w * 0.6, y - 0.05, d], [sx * 0.025, y - 0.04, d + 0.01]], 0.017, 5);
  }
  // Brustbein, Schlüsselbeine
  m.save().t(0, 0.42 * th, 0.13).rx(-0.08); m.capsule(0.022, 0.3 * th, 6); m.restore();
  for (const sx of [-1, 1]) m.tube([[0, 0.74 * th, 0.08], [sx * 0.14, 0.76 * th, 0.06], [sx * 0.29, 0.71 * th, 0.0]], 0.02, 5);
  // Lumpenreste
  if (p.rag) { humC(m, hrgb(p.rag)).mat('cloth').wind(0.6); m.save().t(0, 0.0, 0.09).rx(0.15); m.card(0.3, 0.25, { bend: 0.02 }); m.restore(); m.wind(0); }
}

// ---------- Gliedmaßen ----------
// Bauform B: {bw, bd, lw, aw, arm, leg, th, elb, fem, thin, bulky}
function humUpperArm(m, p) {
  const B = p.B, r = B.aw / 2, sl = hrgb(p.sleeve), skin = hrgb(p.skin), elb = B.elb, mat = p.mat || 'cloth';
  if (p.kind === 'skelett') { const b = hrgb(p.bone, '#e0dac8'); m.mat('bone'); humC(m, b); m.save().t(0, 0.02, 0); m.sphere(0.055, { seg: 8, rings: 6 }); m.restore(); m.tube([[0, 0, 0], [0, -elb * 0.5, 0.005], [0, -elb, 0]], (t) => 0.03 + Math.abs(t - 0.5) * 0.03, 6); return; }
  m.mat(mat); humC(m, sl);
  const sh = p.short ? -elb * 0.42 : null;
  humLoft(m, [{ y: -elb - 0.015, rx: r * 0.8, rz: r * 0.82 }, { y: -elb * 0.7, rx: r * 0.86, rz: r * 0.88 }, { y: -elb * 0.35, rx: r * 0.95, rz: r * 0.96 }, { y: 0, rx: r * 1.02, rz: r * 1.0 }, { y: 0.05, rx: r * 0.92, rz: r * 0.9 }, { y: 0.085, rx: r * 0.6, rz: r * 0.6 }, { y: 0.1, rx: r * 0.12, rz: r * 0.12 }], 12, {
    warp: (q) => { if (B.bulky && q[1] < 0 && q[1] > -elb * 0.8) q[0] *= 1.06; return q; },
    col: (u, j, P) => (sh !== null && P[1] < sh ? skin : null), ao: (u, v, P) => (P[1] > 0.06 ? 0.85 : 1),
  });
  if (sh !== null) { humC(m, cMul(sl, 0.75)); m.save().t(0, sh, 0); m.torus(r * 0.93, 0.018, 12, 4); m.restore(); }
  else if (mat === 'cloth' || mat === 'fabric' || mat === 'robe') { humC(m, cMul(sl, 0.78)); m.save().t(0, -elb * 0.5, 0); m.torus(r * 0.93, 0.008, 12, 3); m.restore(); }
}
function humForeArm(m, p) {
  const B = p.B, r = B.aw / 2, sl = hrgb(p.sleeve), skin = hrgb(p.skin), len = B.arm - 0.1 - B.elb, mat = p.mat || 'cloth';
  if (p.kind === 'skelett') { const b = hrgb(p.bone, '#e0dac8'); m.mat('bone'); humC(m, b); m.sphere(0.04, { seg: 7, rings: 5 }); m.tube([[0.012, 0, 0], [0.012, -len + 0.05, 0]], 0.018, 5); m.tube([[-0.014, 0, 0], [-0.014, -len + 0.05, 0.01]], 0.015, 5); return; }
  const bare = p.short;
  m.mat(bare ? (p.smat || 'skin') : mat); humC(m, bare ? skin : sl);
  humLoft(m, [{ y: -len + 0.03, rx: r * 0.62, rz: r * 0.58 }, { y: -len * 0.6, rx: r * 0.74, rz: r * 0.7 }, { y: -len * 0.25, rx: r * 0.8, rz: r * 0.78 }, { y: 0.02, rx: r * 0.8, rz: r * 0.8 }, { y: 0.06, rx: r * 0.55, rz: r * 0.55 }], 10, { capB: true });
  // Elbogen-Kugel gegen Lücken
  humC(m, bare ? skin : sl); m.save().t(0, 0.0, 0); m.sphere(r * 0.8, { seg: 8, rings: 4 }); m.restore();
  if (p.bracer) { // Armschiene
    const bc = hrgb(p.bracer), plate = p.bmat === 'plate' || p.bmat === 'gold';
    humC(m, bc).mat(p.bmat || 'leather');
    humLoft(m, [{ y: -len + 0.02, rx: r * 0.74, rz: r * 0.7 }, { y: -len * 0.55, rx: r * 0.84, rz: r * 0.8 }, { y: -len * 0.2, rx: r * 0.9, rz: r * 0.88 }], 10, { col: (u, j) => (plate && j === 2 ? cMul(bc, 1.2) : j === 0 ? cMul(bc, 0.8) : null) });
    if (!plate) { humC(m, cMul(bc, 0.6)); for (const y of [-len * 0.35, -len * 0.7]) { m.save().t(0, y, 0); m.torus(r * 0.86, 0.01, 10, 3); m.restore(); } }
    else { humC(m, cMul(bc, 1.25)); m.save().t(r * 0.85, -len * 0.45, 0).s(0.6, 1.4, 0.6); m.sphere(0.03, { seg: 6, rings: 4 }); m.restore(); }
  } else if (!bare) { humC(m, cMul(sl, 0.78)); m.save().t(0, -len + 0.06, 0); m.torus(r * 0.68, 0.022, 10, 3); m.restore(); }
}
function humHand(m, p) {
  const s = p.s || 1, g = !!p.glove, c = g ? hrgb(p.glove) : hrgb(p.skin);
  m.save().s(s, s, s);
  if (p.kind === 'skelett') {
    const b = hrgb(p.skin, '#e0dac8'); m.mat('bone'); humC(m, b);
    m.save().t(0, -0.02, 0); m.box(0.07, 0.07, 0.08, { bevel: 0.02 }); m.restore();
    for (let i = 0; i < 4; i++) m.tube([[0.02, -0.05, -0.03 + i * 0.022], [0.035, -0.09, -0.03 + i * 0.022], [0.0, -0.11, -0.03 + i * 0.022]], 0.009, 4);
    m.tube([[-0.03, -0.03, 0.03], [-0.04, -0.03, 0.07], [-0.02, -0.04, 0.09]], 0.01, 4);
    m.restore(); return;
  }
  m.mat(g ? (p.gmat || 'leather') : (p.smat || 'skin')); humC(m, c);
  // Handgelenk
  m.save().t(0, 0.0, 0); m.cyl(0.05, 0.045, 0.06, 8, { caps: false }); m.restore();
  // Handfläche/Rücken
  m.save().t(0.004, -0.04, 0); m.box(0.1, 0.11, 0.115, { bevel: 0.035 }); m.restore();
  // gekrümmte Finger um den Griff
  humC(m, cMul(c, 0.97));
  m.save().t(0.012, -0.095, 0.004); m.box(0.105, 0.06, 0.122, { bevel: 0.026 }); m.restore();
  // Knöchel
  humC(m, cMul(c, g ? 1.1 : 1.04));
  m.tube([[0.048, -0.078, -0.05], [0.052, -0.08, 0.0], [0.048, -0.078, 0.05]], 0.021, 6);
  // Daumen
  humC(m, c); m.tube([[-0.04, -0.02, 0.03], [-0.052, -0.04, 0.066], [-0.035, -0.066, 0.085]], [0.026, 0.023, 0.019], 6);
  if (g && p.gmat === 'plate') { humC(m, cMul(c, 1.15)).mat('plate'); m.save().t(0.03, -0.035, 0).rz(-0.2); m.box(0.05, 0.1, 0.12, { bevel: 0.02 }); m.restore(); m.save().t(0, 0.03, 0); m.lathe([[0.055, -0.02], [0.068, 0.04], [0.064, 0.07]], 10); m.restore(); }
  else if (g) { humC(m, cMul(c, 0.75)); m.save().t(0, 0.02, 0); m.torus(0.056, 0.012, 10, 4); m.restore(); }
  m.restore();
}
function humThigh(m, p) {
  const B = p.B, r = B.lw / 2, c = hrgb(p.pants), kl = B.leg * 0.5, mat = p.mat || 'cloth';
  if (p.kind === 'skelett') { const b = hrgb(p.bone, '#e0dac8'); m.mat('bone'); humC(m, b); m.sphere(0.05, { seg: 8, rings: 5 }); m.tube([[0, 0, 0], [0, -kl * 0.5, 0.01], [0, -kl, 0]], (t) => 0.032 + Math.abs(t - 0.5) * 0.03, 6); return; }
  m.mat(mat); humC(m, c);
  humLoft(m, [{ y: -kl - 0.03, rx: r * 0.82, rz: r * 0.85 }, { y: -kl * 0.7, rx: r * 0.92, rz: r * 0.95 }, { y: -kl * 0.3, rx: r * 1.02, rz: r * 1.05 }, { y: 0.0, rx: r * 1.06, rz: r * 1.08 }, { y: 0.06, rx: r * 0.95, rz: r * 0.95 }, { y: 0.1, rx: r * 0.5, rz: r * 0.5 }], 12, {
    col: (u, j, P, n, a) => (mat === 'plate' && Math.sin(a) > 0.85 && Math.abs(P[1] + kl * 0.4) < kl * 0.35 ? cMul(c, 1.15) : Math.abs(Math.cos(a)) > 0.97 ? cMul(c, 0.8) : null),
  });
  if (mat === 'plate' || mat === 'gold') { humC(m, cMul(c, 1.1)); m.save().t(0, -kl * 0.15, 0.02); m.lathe([[r * 1.12, -0.12], [r * 1.16, 0], [r * 1.05, 0.05]], 12); m.restore(); }
}
function humShin(m, p) {
  const B = p.B, r = B.lw / 2, c = hrgb(p.pants), sc = hrgb(p.shoes), len = B.leg * 0.5 - 0.07, mat = p.mat || 'cloth', smat = p.smat || 'leather';
  if (p.kind === 'skelett') { const b = hrgb(p.bone, '#e0dac8'); m.mat('bone'); humC(m, b); m.sphere(0.045, { seg: 8, rings: 5 }); m.tube([[0.01, 0, 0], [0.01, -len, 0]], 0.022, 5); m.tube([[-0.018, -0.02, -0.005], [-0.018, -len, -0.005]], 0.015, 5); return; }
  const plate = smat === 'plate' || smat === 'gold', bootTop = plate ? -0.04 : smat === 'fur' ? -0.07 : -0.11;
  m.mat(mat); humC(m, c);
  humLoft(m, [{ y: bootTop - 0.02, rx: r * 0.76, rz: r * 0.78 }, { y: -len * 0.3, rx: r * 0.86, rz: r * 0.9 }, { y: 0.02, rx: r * 0.86, rz: r * 0.88 }], 12);
  m.save().t(0, 0.01, 0.01); m.sphere(r * 0.88, { seg: 8, rings: 4 }); m.restore(); // Knie
  // Stiefelschaft
  m.mat(smat); humC(m, sc);
  const cuff = smat === 'fur' ? 1.25 : plate ? 1.0 : 1.12;
  humLoft(m, [{ y: -len - 0.02, rx: r * 0.78, rz: r * 0.82 }, { y: -len * 0.75, rx: r * 0.8, rz: r * 0.82 }, { y: bootTop - 0.03, rx: r * 0.86, rz: r * 0.9 }, { y: bootTop, rx: r * 0.92 * cuff, rz: r * 0.96 * cuff }, { y: bootTop + 0.035, rx: r * 0.94 * cuff, rz: r * 0.98 * cuff }, { y: bootTop + 0.036, rx: r * 0.7, rz: r * 0.72 }], 12, {
    col: (u, j, P, n, a) => (j >= 3 ? cMul(sc, smat === 'fur' ? 1.15 : 1.12) : plate && Math.sin(a) > 0.85 ? cMul(sc, 1.2) : null),
  });
  if (plate) { humC(m, cMul(sc, 1.15)); m.save().t(0, 0.01, r * 0.75).s(1, 1, 0.6); m.sphere(r * 0.6, { seg: 8, rings: 5 }); m.restore(); }
  else if (smat === 'leather') { humC(m, [0.7, 0.62, 0.45]).mat('metal'); m.save().t(r * 0.85, bootTop - 0.05, 0).ry(Math.PI / 2); m.box(0.035, 0.03, 0.01); m.restore(); }
}
function humFoot(m, p) {
  const B = p.B, sc = hrgb(p.shoes), smat = p.smat || 'leather', w = B.lw * 0.54, plate = smat === 'plate' || smat === 'gold';
  if (p.kind === 'skelett') { const b = hrgb(p.bone, '#e0dac8'); m.mat('bone'); humC(m, b); m.save().t(0, -0.04, 0.0); m.box(0.08, 0.05, 0.12, { bevel: 0.02 }); m.restore(); for (let i = 0; i < 4; i++) m.tube([[-0.03 + i * 0.02, -0.05, 0.05], [-0.03 + i * 0.02, -0.06, 0.13]], 0.009, 4); return; }
  m.mat(smat); humC(m, sc);
  // Schuh als Querschnitte entlang Z (Ferse → Spitze)
  const Z = [[-0.135, 0.55, -0.045, 0.03], [-0.12, 0.85, -0.05, 0.06], [-0.07, 1.0, -0.052, 0.075], [0.0, 1.0, -0.052, 0.062], [0.07, 1.02, -0.053, 0.03], [0.13, 0.95, -0.053, 0.012], [0.17, 0.75, -0.05, 0.0], [0.19, 0.4, -0.045, -0.015]];
  humSurf(m, 10, Z.length - 1, (u, v) => {
    const s = Z[Math.round(v * (Z.length - 1))], a = u * TAU, c = Math.cos(a), si = Math.sin(a);
    const yc = (s[2] + s[3]) / 2, ry = (s[3] - s[2]) / 2;
    return [w * s[1] * Math.sign(c) * Math.pow(Math.abs(c), 0.8), yc + ry * Math.sign(si) * Math.pow(Math.abs(si), 0.8), s[0]];
  }, { closeU: true, col: (u, v, P) => (plate && Math.abs(P[0]) < 0.015 && P[1] > 0 ? cMul(sc, 1.2) : P[2] > 0.13 ? cMul(sc, 1.07) : null) });
  // Sohle + Absatz
  humC(m, cMul(sc, 0.45)).mat('leather');
  m.save().t(0, -0.062, 0.025); m.box(w * 2.1, 0.022, 0.33, { bevel: 0.009, skipBottom: true }); m.restore();
  m.save().t(0, -0.06, -0.095); m.box(w * 1.8, 0.03, 0.08); m.restore();
  if (smat === 'leather') { humC(m, [0.82, 0.74, 0.58]).mat('rope'); for (let k = 0; k < 3; k++) { const z = 0.0 + k * 0.035; m.tube([[-w * 0.55, 0.045 - k * 0.012, z], [w * 0.55, 0.05 - k * 0.012, z + 0.02]], 0.006, 3); } }
  if (plate) { humC(m, cMul(sc, 0.75)).mat('plate'); for (let k = 0; k < 3; k++) { m.save().t(0, -0.02 + k * 0.01, 0.06 + k * 0.035).s(1, 0.5, 0.6); m.torus(w * 0.95, 0.008, 10, 3); m.restore(); } }
}
