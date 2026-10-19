// Figuren-Meshes, Teil 2 (Paket humanoid): Kleidung und Ausrüstung als eigene Schichten –
// Roben, Umhänge (mehrteilig), Kapuzen, Hüte, Kronen, Helme aller Stile, Federn, Schulterplatten, Brustpanzer, Gürtel, Rucksack, Kern.
//
// Helmstile (look.helm.style): helm hood hat cap crown horns mask band visor antlers
//   + neu: turban (Wickeltuch mit Juwel), federhut (Krempenhut mit Feder), kranz (Blätterkranz), tiara (Stirnreif mit Stein),
//          muetze (Strickmütze mit Bommel), fluegel (Flügelhelm), schaedel (Tierschädel-Helm), kapuzenhelm (Helm unter Kapuze).
//   Unbekannte Stile fallen auf 'helm' zurück. Felder: col, col2 (Zweitfarbe: Hörner/Visier/Steine), crest (Helmbusch), mat, em, feather, tip.

// Rumpf-Vorderseite (z) in Höhe y (für Spangen, Knöpfe, Gurte)
function humTorsoZ(B, y, grow = 0) {
  const S = humTorsoSecs(B, grow), w = humTorsoWarp(B);
  let k = 0; while (k < S.length - 2 && S[k + 1].y < y) k++;
  const a = S[k], b = S[k + 1], t = clamp((y - a.y) / (b.y - a.y || 1), 0, 1);
  return w([0, y, lerp(a.rz, b.rz, t)], Math.PI / 2)[2];
}
function humTorsoRX(B, y) { const S = humTorsoSecs(B); let k = 0; while (k < S.length - 2 && S[k + 1].y < y) k++; const a = S[k], b = S[k + 1]; return lerp(a.rx, b.rx, clamp((y - a.y) / (b.y - a.y || 1), 0, 1)); }
// Niete
function humRivet(m, x, y, z, r = 0.012) { m.save().t(x, y, z); m.sphere(r, { seg: 5, rings: 3 }); m.restore(); }

Object.assign(HUM_B, {
  // ---------- Robe (Drehkörper-Rock mit Falten, Saum flattert im Wind). p: {B, col, mat, trim, len}
  robe(m, p) {
    const B = p.B, c = hrgb(p.col), xs = B.bw / 0.6, zs = B.bd / 0.34, L = p.len || B.leg - 0.1, trim = p.trim ? hrgb(p.trim) : cMul(c, 0.68);
    m.mat(p.mat || 'robe');
    const secs = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6, y = 0.08 - t * (L + 0.08);
      const fold = 0.015 + 0.07 * t;
      secs.push({ y, rx: (0.262 + 0.15 * t * t + 0.03 * t) * xs, rz: (0.165 + 0.13 * t * t + 0.04 * t) * zs, e: 2.2, f: (a) => 1 + fold * Math.sin(a * 9 + t * 0.6) + 0.5 * fold * Math.sin(a * 4 + 1) });
    }
    secs.reverse();
    humLoft(m, secs, 26, {
      warp: (q, a, j) => { if (j === 0) q[1] += 0.025 * Math.sin(a * 9); return q; },
      col: (u, j, P) => (j === 0 || (P[1] < -L + 0.07) ? trim : cMul(c, 0.94 + 0.08 * Math.sin(u * TAU * 9))),
      wind: (u, v) => (1 - v) * (1 - v) * 0.55, ao: (u, v) => 0.72 + 0.28 * v,
    });
    humC(m, cMul(trim, 1.1)); m.save().t(0, 0.06, 0).s(xs, 1, zs * 1.1); m.torus(0.26, 0.022, 18, 4); m.restore();
  },
  // ---------- Umhang-Segment (Außenstoff + Futter). p: {col, lin, em, w0, w1, len, k (0..2), last}
  cape(m, p) {
    const c = hrgb(p.col), lin = p.lin ? hrgb(p.lin) : cMix(cMul(c, 0.55), [0.5, 0.12, 0.1], 0.3), em = p.em || 0, L = p.len, k = p.k;
    m.mat('cloth');
    const z0 = 0.09 - k * 0.03, z1 = 0.06 - k * 0.025;
    const pt = (u, v, off) => {
      const w = lerp(p.w0, p.w1, v), x = (u - 0.5) * w, q = (2 * x / w) ** 2;
      let y = 0.04 - v * (L + 0.04);
      if (p.last && v > 0.99) y -= 0.03 * Math.abs(Math.sin(u * Math.PI * 5));
      const z = lerp(z0, z1, v) * q - 0.012 - 0.02 * (1 - q) * v + 0.012 * Math.sin(u * TAU * 3) * v + off;
      return [x, y, z];
    };
    const wnd = (u, v) => (p.last ? 0.25 + 0.55 * v : k * 0.2 + 0.2 * v);
    humC(m, c, em);
    humSurf(m, 10, 3, (u, v) => pt(u, v, -0.012), { col: (u, v) => cMul(c, 0.92 + 0.1 * Math.cos(u * TAU * 3)), wind: wnd, ao: (u, v) => (k === 0 && v < 0.15 ? 0.85 : 1) });
    humC(m, lin, em * 0.4);
    humSurf(m, 10, 3, (u, v) => pt(u, v, 0.0), { flip: true, wind: wnd });
    // Kanten
    humC(m, cMul(c, 0.75), em);
    for (const u of [0, 1]) { const a = pt(u, 0, -0.006), b = pt(u, 0.5, -0.006), d = pt(u, 1, -0.006); m.tube([a, b, d], 0.008, 4, { caps: false }); }
    if (p.last) { const pts = []; for (let i = 0; i <= 10; i++) pts.push(pt(i / 10, 1, -0.006)); humC(m, p.trim ? hrgb(p.trim) : cMul(c, 0.7), em); m.tube(pts, 0.011, 4); }
  },
  // ---------- Kapuze (Schale um den Kopf, Gesichtsöffnung mit Wulst, Kragen auf den Schultern). p: {col, mat, tip, rim}
  hood(m, p) {
    const c = hrgb(p.col), rim = p.rim ? hrgb(p.rim) : cMul(c, 0.8);
    m.mat(p.mat || 'cloth');
    const vH = 0.3, front = Math.PI / 2;
    const half = (v) => (v < vH ? lerp(0.32, 0.62, v / vH) : v < 0.82 ? 0.78 : lerp(0.78, 0.0, (v - 0.82) / 0.18));
    const P = (u, v) => {
      const d = half(v), a = front + d + u * (TAU - 2 * d);
      const ca = Math.cos(a), sa = Math.sin(a);
      if (v >= vH) {
        const th = lerp(0.62, Math.PI, (v - vH) / (1 - vH)), dir = [Math.sin(th) * ca, -Math.cos(th), Math.sin(th) * sa];
        const q = humHeadPt(dir[0], dir[1], dir[2], 0.04, 1.17);
        if (dir[2] < 0) q[2] -= 0.03 * (1 - Math.abs(dir[1]));
        return q;
      }
      const t = v / vH, th = 0.62, top = humHeadPt(Math.sin(th) * ca, -Math.cos(th), Math.sin(th) * sa, 0.04, 1.17);
      const bot = [ca * 0.34, -0.12, sa * 0.26 - 0.03];
      return [lerp(bot[0], top[0], smooth(t)), lerp(bot[1], top[1], t), lerp(bot[2], top[2], smooth(t))];
    };
    humC(m, c);
    humSurf(m, 22, 12, P, { col: (u, v, q) => cMul(c, 0.9 + 0.12 * Math.sin(u * TAU * 5 + v * 3)), ao: (u, v) => (v < 0.1 ? 0.8 : 1) });
    // Wulst um die Öffnung
    const edge = []; for (let i = 0; i <= 12; i++) edge.push(P(0, i / 12)); for (let i = 12; i >= 0; i--) edge.push(P(1, i / 12));
    humC(m, rim); m.tube(edge.filter((q, i) => i % 2 === 0 || i === edge.length - 1), 0.022, 5);
    if (p.tip) { humC(m, c); const b0 = humHP(Math.PI, 0.75, 1.15); m.tube([b0, [0, b0[1] - 0.03, b0[2] - 0.12], [0, b0[1] - 0.12, b0[2] - 0.22], [0, b0[1] - 0.26, b0[2] - 0.26]], (t) => lerp(0.1, 0.01, t), 8); }
  },
  // Dunkles Kapuzeninneres (Gesicht im Schatten). p: {col}
  hoodface(m, p) { humC(m, hrgb(p.col, '#1a1418')).mat(-1); m.save().t(0, 0.29, 0.12).s(1.05, 1.15, 0.72); m.sphere(0.24, { seg: 14, rings: 8 }); m.restore(); },
  // ---------- Hüte
  // Spitzhut: Krempe + Band; Kegel (hatTop) und Spitze (hatTip) sind eigene Gelenke. p: {col, part}
  hat(m, p) {
    const c = hrgb(p.col), band = p.band ? hrgb(p.band) : cMix(cMul(c, 0.5), [0.6, 0.45, 0.2], 0.4);
    m.mat(p.mat || 'cloth');
    if (p.part === 'brim') {
      humC(m, c);
      humSurf(m, 24, 3, (u, v) => { const a = u * TAU, r = lerp(0.22, 0.5, v), y = -0.07 * v * v + 0.015 * Math.sin(a * 3) * v; return [Math.cos(a) * r, y, Math.sin(a) * r * 1.02]; }, { closeU: true, col: (u, v) => (v > 0.9 ? cMul(c, 0.78) : cMul(c, 0.95 + 0.06 * Math.sin(u * 18))) });
      humC(m, cMul(c, 0.82)); m.save().t(0, -0.012, 0); m.disc(0.22, 16); m.restore();
      humC(m, band); m.save().t(0, 0.0, 0); m.cyl(0.235, 0.225, 0.07, 18, { caps: false }); m.restore();
      humC(m, [0.88, 0.72, 0.3]).mat('gold'); m.save().t(0, 0.035, 0.232); m.box(0.07, 0.06, 0.014, { bevel: 0.008 }); m.restore();
      humC(m, cMul(band, 0.6)); m.save().t(0, 0.035, 0.238); m.box(0.035, 0.03, 0.01); m.restore();
    } else if (p.part === 'top') {
      humC(m, c); m.lathe([[0.225, 0], [0.2, 0.12], [0.165, 0.24], [0.13, 0.33]], 16);
      humC(m, cMul(c, 0.8)); m.tube([[0.2, 0.05, 0.08], [0.16, 0.2, 0.06]], 0.008, 3);
      if (p.star) { humC(m, hrgb(p.star), 1.2).mat('glow'); m.save().t(0.07, 0.17, 0.17).rx(-0.2); m.extrude([[0, 0.045], [0.012, 0.012], [0.045, 0.01], [0.016, -0.008], [0.028, -0.042], [0, -0.02], [-0.028, -0.042], [-0.016, -0.008], [-0.045, 0.01], [-0.012, 0.012]], 0.01); m.restore(); }
    } else {
      humC(m, c); m.tube([[0, 0, 0], [0, 0.12, -0.03], [0, 0.2, -0.1], [0, 0.22, -0.2], [0, 0.17, -0.27]], (t) => lerp(0.13, 0.012, t), 10);
    }
  },
  // Kappe/Schirmmütze. p: {col}
  cap(m, p) {
    const c = hrgb(p.col);
    m.mat(p.mat || 'cloth'); humC(m, c);
    humBlob(m, (dx, dy, dz) => { const q = humHeadPt(dx, dy, dz, 0.17, 1.12); q[1] += 0.02; return q; }, 18, 6, { t0: Math.acos(-0.3), col: (u) => cMul(c, (Math.floor(u * 6) % 2 ? 0.94 : 1.0)) });
    humC(m, cMul(c, 0.7)); for (let i = 0; i < 6; i++) { const az = i / 6 * TAU; const pts = []; for (let k = 0; k <= 4; k++) { const q = humHP(az, 0.3 + k * 0.32, 1.125); q[1] += 0.02; pts.push(q); } m.tube(pts, 0.006, 3); }
    const top = humHP(0, Math.PI / 2, 1.13); humC(m, cMul(c, 0.8)); m.save().t(top[0], top[1] + 0.025, top[2]); m.sphere(0.03, { seg: 8, rings: 5 }); m.restore();
    humC(m, cMul(c, 0.85));
    for (const off of [0, -0.014]) humSurf(m, 10, 2, (u, v) => { const az = (u - 0.5) * 2.0, q = humHP(az, 0.3, 1.12); const n = humHN(q); return [q[0] + n[0] * v * 0.15, q[1] + 0.02 - v * 0.04 + off - v * v * 0.02, q[2] + n[2] * v * 0.17]; }, { col: (u, v) => (v > 0.85 ? cMul(c, 0.7) : null) });
  },
  // Krone (Reif mit Zacken, Edelsteinen, Samtkappe). p: {col, gem, em, velvet}
  crown(m, p) {
    const c = hrgb(p.col, '#e8b830'), em = p.em ?? 0.3, gem = p.gem ? hrgb(p.gem) : [0.9, 0.15, 0.25];
    m.mat('gold');
    if (p.velvet) { humC(m, hrgb(p.velvet)).mat('fabric'); humBlob(m, (dx, dy, dz) => { const q = humHeadPt(dx, dy, dz, 0.17, 1.07); return q; }, 14, 4, { t0: Math.acos(-0.5) }); m.mat('gold'); }
    humC(m, c, em * 0.5);
    m.save().t(0, 0.5, -0.01); m.lathe([[0.245, 0], [0.252, 0.03], [0.25, 0.1], [0.262, 0.12]], 20); m.restore();
    humC(m, cMul(c, 0.8), em * 0.4); m.save().t(0, 0.5, -0.01); m.torus(0.25, 0.012, 20, 4); m.save().t(0, 0.12, 0); m.torus(0.262, 0.01, 20, 4); m.restore(); m.restore();
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + Math.PI / 2, x = Math.cos(a) * 0.255, z = Math.sin(a) * 0.255 - 0.01, h = i % 2 ? 0.1 : 0.15;
      humC(m, c, em * 0.5); m.save().t(x, 0.61, z).ry(-a + Math.PI / 2).s(1, 1, 0.3); m.cone(0.04, h, 6); m.restore();
      humC(m, i % 2 ? [1, 0.95, 0.8] : gem, em + 0.6); m.save().t(x * 1.0, 0.61 + h + 0.012, z); m.sphere(0.018, { seg: 6, rings: 4 }); m.restore();
      if (!(i % 2)) { humC(m, gem, em + 0.5).mat('gem'); m.save().t(Math.cos(a) * 0.262, 0.56, Math.sin(a) * 0.262 - 0.01).ry(-a + Math.PI / 2).s(1, 1.3, 0.5); m.sphere(0.022, { seg: 6, rings: 4, flat: true }); m.restore(); m.mat('gold'); }
    }
  },
  // ---------- Helme. p: {style, col, col2, mat, em}
  helm(m, p) { humHelm(m, p); },
  // Helmbusch / Kamm (eigenes Gelenk oben am Kopf, wippt). p: {col}
  crest(m, p) {
    const c = hrgb(p.col); m.mat('fur');
    for (let i = 0; i < 9; i++) {
      const ps = 0.9 - i * 0.24, d = [0, Math.cos(ps), Math.sin(ps)], q = humHeadPt(d[0], d[1], d[2], 0.17, 1.2);
      q[1] -= 0.62; const h = 0.12 + Math.sin(i / 8 * Math.PI) * 0.1;
      humC(m, cMul(c, 0.85 + (i % 2) * 0.2)); m.save().t(q[0], q[1], q[2]); humAlignY(m, V3.norm([0, d[1] + 0.35, d[2] - 0.6])); m.s(0.3, 1, 1); m.wind(0.15); m.cone(0.08, h, 6); m.wind(0); m.restore();
    }
    humC(m, cMul(c, 0.6)).mat('metal'); m.save().t(0, -0.01, -0.05).s(0.5, 0.4, 2.2); m.sphere(0.06, { seg: 8, rings: 4 }); m.restore();
  },
  // Horn (rechts; links gespiegelt). p: {col, tip, kind ('widder'|'stier'|'teufel')}
  horn(m, p) {
    const c = hrgb(p.col), tip = p.tip ? hrgb(p.tip) : cMul(c, 0.6); m.mat('bone');
    const pts = p.kind === 'widder' ? [[0, 0, 0], [0.08, 0.08, -0.05], [0.16, 0.06, -0.14], [0.17, -0.06, -0.12], [0.12, -0.1, -0.02], [0.13, -0.06, 0.05]]
      : p.kind === 'teufel' ? [[0, 0, 0], [0.04, 0.08, 0.0], [0.06, 0.17, -0.03], [0.05, 0.25, -0.08]]
        : [[0, 0, 0], [0.1, 0.05, 0.0], [0.18, 0.14, 0.02], [0.22, 0.27, 0.0], [0.2, 0.36, -0.03]];
    const n = 16, dense = []; for (let i = 0; i <= n; i++) dense.push(splinePoint(pts, i / n));
    for (let i = 0; i < n; i++) { const t = i / n; humC(m, cMix(c, tip, t * t) .map((x, k) => x * (i % 2 ? 0.92 : 1.04))); m.tube([dense[i], dense[i + 1]], [lerp(0.06, 0.008, t) * (p.kind === 'teufel' ? 0.8 : 1), lerp(0.06, 0.008, (i + 1) / n) * (p.kind === 'teufel' ? 0.8 : 1)], 8, { caps: i === 0 || i === n - 1 }); }
  },
  // Feder (Kiel + Fahne, flattert). p: {col, len}
  feather(m, p) {
    const c = hrgb(p.col), L = p.len || 0.4; m.mat('feather');
    const spine = (v) => [0, v * L, -0.06 * Math.sin(v * 2.2) * L * 2 - v * v * 0.08];
    humC(m, cMix(c, [1, 1, 1], 0.5)); m.tube([spine(0), spine(0.33), spine(0.66), spine(1)], (t) => lerp(0.012, 0.003, t), 4);
    humC(m, c);
    humSurf(m, 4, 9, (u, v) => { const s = spine(v), w = Math.sin(Math.min(1, v * 1.15) * Math.PI) * 0.06 * (v < 0.15 ? v / 0.15 : 1); const notch = (Math.floor(v * 9) % 3 === 1 && u > 0.8) ? 0.75 : 1; return [(u - 0.5) * 2 * w * notch, s[1] + Math.abs(u - 0.5) * -0.03, s[2] + Math.abs(u - 0.5) * 0.02]; }, { col: (u, v) => cMul(c, v > 0.85 ? 1.15 : 0.88 + 0.2 * Math.abs(u - 0.5)), wind: (u, v) => v * 0.5 });
  },
  // Visierschlitz (leuchtfähig). p: {col, em}
  visor(m, p) {
    humC(m, hrgb(p.col, '#151515'), p.em || 0).mat(-1);
    humSurf(m, 12, 1, (u, v) => { const az = (u - 0.5) * 1.9, q = humHP(az, -0.02 + (v - 0.5) * 0.12, 1.19, 0.0); return q; }, {});
    humC(m, cMul(hrgb(p.col, '#151515'), 0.6)); for (let k = 0; k < 3; k++) for (const sx of [-1, 1]) { const q = humHP(sx * (0.25 + k * 0.12), -0.38, 1.185, 0.0); m.save().t(q[0], q[1], q[2]); m.sphere(0.012, { seg: 5, rings: 3 }); m.restore(); }
  },
  // Gesichtsmaske (untere Hälfte) mit Riemen; em → leuchtende Linien. p: {col, col2, mat, em}
  mask(m, p) {
    const c = hrgb(p.col), c2 = p.col2 ? hrgb(p.col2) : cMul(c, 0.6), em = p.em || 0;
    m.mat(p.mat || 'cloth'); humC(m, c);
    humBlob(m, (dx, dy, dz) => humHeadPt(dx, dy, dz, 0.15, 1.06 + 0.02 * Math.max(0, dz)), 12, 6, { a0: Math.PI / 2 - 1.35, a1: Math.PI / 2 + 1.35, t0: 0.4, t1: Math.acos(0.2), col: (u, v) => cMul(c, 0.92 + 0.1 * Math.sin(u * 20)) });
    humC(m, cMul(c, 0.7)); const st = []; for (let i = 0; i <= 12; i++) st.push(humHP(1.25 + i / 12 * (TAU - 2.5), -0.08, 1.05)); m.tube(st, 0.016, 4);
    if (em > 0) { humC(m, c2, em).mat('glow'); for (const sx of [-1, 1]) m.tube([humHP(sx * 0.15, -0.35, 1.075), humHP(sx * 0.45, -0.5, 1.07), humHP(sx * 0.7, -0.6, 1.06)], 0.008, 3); }
    else { humC(m, c2); for (let k = -2; k <= 2; k++) m.tube([humHP(k * 0.12, -0.3, 1.075), humHP(k * 0.12, -0.7, 1.07)], 0.006, 3); }
  },
  // Stirnband mit Knoten; Bänder (bandTail) flattern. p: {col, em, gem, part}
  band(m, p) {
    const c = hrgb(p.col); m.mat('cloth');
    if (p.part === 'tail') { humC(m, c); for (const sx of [-1, 1]) { m.save().ry(sx * 0.35).rx(-0.25); m.wind(0.5); m.card(0.07, 0.28, { bend: -0.04, windTop: 0.9 }); m.wind(0); m.restore(); } return; }
    humC(m, c, (p.em || 0) * 0.3);
    humBlob(m, (dx, dy, dz) => humHeadPt(dx, dy, dz, 0.17, 1.06), 20, 1, { t0: Math.acos(-0.3), t1: Math.acos(-0.52), col: (u) => cMul(c, 0.9 + 0.12 * Math.sin(u * 40)) });
    const k = humHP(Math.PI, 0.5, 1.07); humC(m, cMul(c, 0.9)); m.save().t(k[0], k[1], k[2] - 0.02).s(1.3, 1, 0.9); m.sphere(0.045, { seg: 8, rings: 5 }); m.restore();
    if (p.em || p.gem) { const f = humHP(0, 0.48, 1.075); humC(m, p.gem ? hrgb(p.gem) : cMix(c, [1, 1, 1], 0.5), (p.em || 0) + 0.6).mat('gem'); m.save().t(f[0], f[1], f[2]).s(1, 1.2, 0.6); m.sphere(0.03, { seg: 6, rings: 4, flat: true }); m.restore(); }
  },
  // Geweih (rechts; links gespiegelt). p: {col}
  antler(m, p) {
    const c = hrgb(p.col); m.mat('wood'); humC(m, c);
    const main = [[0, 0, 0], [0.06, 0.1, 0], [0.12, 0.22, -0.03], [0.16, 0.36, -0.06], [0.15, 0.48, -0.1]];
    m.tube(main, (t) => lerp(0.035, 0.01, t), 6);
    humC(m, cMul(c, 1.08));
    m.tube([[0.08, 0.13, -0.01], [0.04, 0.24, 0.05], [0.03, 0.3, 0.08]], (t) => lerp(0.022, 0.006, t), 5);
    m.tube([[0.13, 0.27, -0.04], [0.22, 0.33, 0.0], [0.27, 0.36, 0.02]], (t) => lerp(0.02, 0.005, t), 5);
    m.tube([[0.155, 0.38, -0.07], [0.1, 0.46, -0.03], [0.08, 0.52, -0.02]], (t) => lerp(0.016, 0.004, t), 5);
    humC(m, cMul(c, 0.7)); m.save().t(0, 0, 0); m.sphere(0.045, { seg: 7, rings: 5 }); m.restore();
  },
  // ---------- Schulterplatte (rechts; links gespiegelt). p: {col, mat, em, B}
  pad(m, p) {
    const c = hrgb(p.col), mat = p.mat || 'plate', em = p.em || 0, r = Math.max(0.13, p.B.aw * 0.68);
    if (mat === 'fur') {
      m.mat('fur'); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; humC(m, cMul(c, 0.85 + hash3(i, 2, 2) * 0.3)); m.save().t(Math.cos(a) * r * 0.55 + 0.02, 0.06 + Math.sin(i * 2.3) * 0.02, Math.sin(a) * r * 0.55); m.sphere(r * 0.55, { seg: 7, rings: 5 }); m.restore(); }
      return;
    }
    m.mat(mat);
    const trim = mat === 'gold' ? cMul(c, 1.2) : mat === 'leather' ? cMul(c, 0.6) : cMix(c, [0.9, 0.72, 0.35], 0.35);
    for (let L = 2; L >= 0; L--) {
      const rr = r * (1 - L * 0.06), y0 = 0.03 - L * 0.055;
      humC(m, cMul(c, 1 - L * 0.06), em * 0.5);
      humBlob(m, (dx, dy, dz) => [dx * rr * 1.05 + 0.025, y0 + dy * rr * 0.75, dz * rr], 14, 4, {
        t0f: (a) => (L === 0 ? 1.2 - 0.55 * Math.max(0, Math.cos(a)) : 1.45 - 0.35 * Math.max(0, Math.cos(a))), t1: L === 0 ? Math.PI : 2.0,
        a0: L === 0 ? 0 : -1.5, a1: L === 0 ? TAU : 1.5,
        col: (u, v) => (v < 0.2 ? trim : null),
      });
    }
    humC(m, trim, em); for (let i = 0; i < 4; i++) { const a = -0.9 + i * 0.6; humRivet(m, Math.cos(a) * r * 0.78 + 0.025, 0.03 + r * 0.42, Math.sin(a) * r * 0.78, 0.013); }
    if (em > 0) { humC(m, cMix(c, [1, 1, 1], 0.4), em + 0.5).mat('glow'); m.save().t(r * 0.4 + 0.03, r * 0.62 + 0.03, 0).rz(-0.6); m.sphere(0.022, { seg: 6, rings: 4 }); m.restore(); }
  },
  // ---------- Brustpanzer (Vorder- + Rückenplatte, Grat, Niete, Gurte, Bauchreifen). p: {B, col, mat, em}
  chest(m, p) {
    const B = p.B, c = hrgb(p.col), mat = p.mat || 'plate', em = p.em || 0, th = B.th;
    const S = humTorsoSecs(B, 0.024).filter((s) => s.y >= 0.2 * th && s.y <= 0.72 * th);
    m.mat(mat); humC(m, c, em * 0.3);
    humLoft(m, S, 20, {
      warp: humTorsoWarp(B),
      col: (u, j, P, n, a) => { const fr = Math.sin(a); if (j === 0 || j === S.length - 1) return cMul(c, 0.72); if (fr > 0.9 && Math.abs(P[0]) < 0.02) return cMul(c, 1.25); if (Math.abs(Math.cos(a)) > 0.93) return cMul(c, 0.55); return cMul(c, 0.94 + 0.12 * fr); },
    });
    // Rand oben (Halsausschnitt) + Niete
    humC(m, cMul(c, 0.85), em * 0.3);
    const yT = S[S.length - 1].y, zT = humTorsoZ(B, yT, 0.026);
    for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) humRivet(m, sx * (0.06 + k * 0.06) * B.bw / 0.6, yT - 0.035, zT - 0.008 - k * 0.012, 0.012);
    // Bauchreifen
    for (let k = 0; k < 2; k++) {
      const y = (0.16 - k * 0.09) * th, rx = humTorsoRX(B, y) + 0.03 + k * 0.006, rz = humTorsoZ(B, y) + 0.025 + k * 0.006;
      humC(m, cMul(c, 0.9 - k * 0.07), em * 0.3);
      humLoft(m, [{ y: y - 0.045, rx: rx * 1.02, rz: rz * 1.02, e: 2.4 }, { y: y + 0.04, rx, rz, e: 2.4 }], 18, { col: (u, j) => (j === 0 ? cMul(c, 0.65) : null) });
    }
    // Seitengurte
    humC(m, [0.36, 0.24, 0.14]).mat('leather');
    for (const sx of [-1, 1]) for (const y of [0.32, 0.5]) { const x = humTorsoRX(B, y * th) + 0.03; m.save().t(sx * x, y * th, 0.0); m.box(0.02, 0.035, 0.12, { bevel: 0.006 }); m.restore(); humC(m, [0.75, 0.68, 0.5]).mat('metal'); m.save().t(sx * (x + 0.008), y * th, 0.03); m.box(0.012, 0.03, 0.025); m.restore(); humC(m, [0.36, 0.24, 0.14]).mat('leather'); }
    if (em > 0) { humC(m, cMix(c, [1, 1, 1], 0.5), em + 0.7).mat('glow'); const pts = []; for (let i = 0; i <= 6; i++) { const y = (0.3 + i * 0.06) * th; pts.push([0, y, humTorsoZ(B, y, 0.027) + 0.004]); } m.tube(pts, 0.009, 4); }
  },
  // ---------- Gürtel mit Schnalle, Beuteln und Fläschchen. p: {B, col, buckle, pouch}
  belt(m, p) {
    const B = p.B, c = hrgb(p.col), y0 = 0.08 * B.th, rx = humTorsoRX(B, y0) + 0.014, rz = humTorsoZ(B, y0) + 0.012, bk = p.buckle ? hrgb(p.buckle) : [0.82, 0.7, 0.4];
    m.mat('leather'); humC(m, c);
    humLoft(m, [{ y: -0.038, rx: rx, rz: rz, e: 2.4 }, { y: 0.038, rx: rx * 0.995, rz: rz * 0.995, e: 2.4 }], 20, { col: (u, j) => cMul(c, 0.95 + 0.08 * Math.sin(u * 50)) });
    humC(m, cMul(c, 0.7)); for (const y of [-0.03, 0.03]) { m.save().t(0, y, 0).s(rx / 0.25, 1, rz / 0.25); m.torus(0.252, 0.005, 20, 3); m.restore(); }
    // Schnalle
    humC(m, bk).mat('metal'); m.save().t(0, 0, rz + 0.01); m.box(0.085, 0.07, 0.016, { bevel: 0.01 }); m.restore();
    humC(m, cMul(c, 0.8)).mat('leather'); m.save().t(0, 0, rz + 0.019); m.box(0.05, 0.036, 0.008); m.restore();
    humC(m, bk).mat('metal'); m.save().t(0, 0, rz + 0.024); m.box(0.012, 0.04, 0.006); m.restore();
    // Beutel rechts + hinten links, Fläschchen links
    const pc = p.pouch ? hrgb(p.pouch) : cMix(c, [0.55, 0.42, 0.28], 0.5);
    const pouch = (x, z, ry, s) => {
      m.save().t(x, -0.07 * s, z).ry(ry).s(s, s, s);
      humC(m, pc).mat('leather'); m.box(0.1, 0.11, 0.065, { bevel: 0.025 });
      humC(m, cMul(pc, 0.8)); m.save().t(0, 0.04, 0.008).rx(0.12); m.box(0.105, 0.05, 0.07, { bevel: 0.018 }); m.restore();
      humC(m, bk).mat('metal'); m.save().t(0, 0.02, 0.043); m.sphere(0.01, { seg: 5, rings: 3 }); m.restore();
      m.restore();
    };
    pouch(rx * 0.82, rz * 0.62, 0.75, 1); pouch(-rx * 0.62, -rz * 0.85, Math.PI + 0.6, 0.85);
    m.save().t(-rx * 0.95, -0.08, rz * 0.35).rz(0.1);
    humC(m, [0.55, 0.75, 0.82]).mat('crystal'); m.cyl(0.032, 0.03, 0.08, 8); m.save().t(0, 0.08, 0); m.cyl(0.03, 0.015, 0.03, 8); m.restore();
    humC(m, [0.55, 0.38, 0.22]).mat('wood'); m.save().t(0, 0.105, 0); m.cyl(0.016, 0.014, 0.025, 6); m.restore();
    m.restore();
  },
  // ---------- Rucksack mit Deckel, Tasche, Schlafrolle und Trageriemen. p: {B, col, roll}
  pack(m, p) {
    const B = p.B, c = hrgb(p.col), roll = p.roll ? hrgb(p.roll) : [0.62, 0.55, 0.4], s = B.bw / 0.6, zf = humTorsoZ(B, 0.55) + B.bd / 2;
    m.mat('leather'); humC(m, c);
    m.save().t(0, -0.02, -0.11); m.box(0.36 * s, 0.4, 0.19, { bevel: 0.05 }); m.restore();
    humC(m, cMul(c, 0.82)); m.save().t(0, 0.15, -0.11).rx(-0.08); m.box(0.37 * s, 0.1, 0.205, { bevel: 0.035 }); m.restore();
    m.save().t(0, -0.09, -0.215); m.box(0.24 * s, 0.17, 0.06, { bevel: 0.025 }); m.restore();
    humC(m, [0.8, 0.68, 0.4]).mat('metal'); for (const sx of [-1, 1]) { m.save().t(sx * 0.09 * s, 0.07, -0.22); m.box(0.03, 0.025, 0.01, { bevel: 0.004 }); m.restore(); }
    humC(m, cMul(c, 0.6)).mat('leather'); for (const sx of [-1, 1]) { m.save().t(sx * 0.09 * s, 0.1, -0.215); m.box(0.022, 0.1, 0.008); m.restore(); }
    // Schlafrolle
    humC(m, roll).mat('cloth'); m.save().t(0, 0.25, -0.1).rz(Math.PI / 2); m.cyl(0.075, 0.075, 0.46 * s, 12, { caps: true }); m.restore();
    humC(m, cMul(roll, 0.7)); for (const sx of [-1, 1]) { m.save().t(sx * 0.24 * s, 0.25, -0.1).rz(Math.PI / 2); m.disc(0.06, 10); m.restore(); }
    humC(m, cMul(c, 0.55)).mat('leather'); for (const sx of [-1, 1]) { m.save().t(sx * 0.12 * s, 0.25, -0.1).rz(Math.PI / 2); m.cyl(0.08, 0.08, 0.025, 12, { caps: false }); m.restore(); }
    // Trageriemen über die Schultern bis vorn
    humC(m, cMul(c, 0.7));
    for (const sx of [-1, 1]) m.tube([[sx * 0.12 * s, 0.17, -0.03], [sx * 0.14 * s, 0.28, 0.06], [sx * 0.13 * s, 0.24, zf * 0.8], [sx * 0.12 * s, 0.05, zf + 0.012], [sx * 0.12 * s, -0.22, zf - 0.02]], 0.017, 4);
    // Becher
    humC(m, [0.6, 0.6, 0.62]).mat('metal'); m.save().t(0.2 * s, -0.12, -0.12); m.cyl(0.04, 0.035, 0.07, 8); m.restore();
  },
  // ---------- Leuchtkern in der Brust. p: {col}
  core(m, p) {
    const c = hrgb(p.col);
    humC(m, [0.25, 0.22, 0.24]).mat('metal'); m.save().rx(Math.PI / 2); m.torus(0.09, 0.022, 14, 5); m.restore();
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.78; m.save().t(Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.005).rz(a - Math.PI / 2); m.cone(0.02, 0.05, 4); m.restore(); }
    humC(m, c, 2.2).mat('glow'); m.save().t(0, 0, 0.015).s(1, 1.2, 0.7); m.sphere(0.065, { seg: 4, rings: 3, flat: true }); m.restore();
    humC(m, cMix(c, [1, 1, 1], 0.6), 2.5); m.save().t(0, 0, 0.05); m.sphere(0.025, { seg: 6, rings: 4 }); m.restore();
  },
});

// ---------- Helmformen ----------
function humHelm(m, p) {
  const st = p.style || 'helm', c = hrgb(p.col, '#a0a4ac'), c2 = p.col2 ? hrgb(p.col2) : null, mat = p.mat || 'plate', em = p.em || 0;
  const rimC = mat === 'gold' ? cMul(c, 1.2) : cMul(c, 0.72);
  const dome = (tf, s = 1.14, colf) => humBlob(m, (dx, dy, dz) => humHeadPt(dx, dy, dz, 0.05, s), 20, 8, { t0f: tf, col: colf });
  const rimRing = (tf, s, r) => { const pts = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * TAU, t0 = tf(a), d = [Math.sin(t0) * Math.cos(a), -Math.cos(t0), Math.sin(t0) * Math.sin(a)]; pts.push(humHeadPt(d[0], d[1], d[2], 0.05, s + 0.01)); } m.tube(pts, r, 5); };
  m.mat(mat);
  if (st === 'helm' || st === 'horns' || st === 'fluegel' || st === 'kapuzenhelm') {
    const tf = (a) => Math.acos(-lerp(0.02, 0.4, smooth(clamp((Math.sin(a) - 0.35) / 0.55, 0, 1))));
    humC(m, c, em * 0.2); dome(tf, 1.14, (u, v) => cMul(c, 0.92 + 0.14 * v + (Math.abs(Math.cos(u * TAU)) > 0.985 ? 0.15 : 0)));
    humC(m, rimC, em); rimRing(tf, 1.14, 0.03);
    // Kamm, Nasenschutz, Wangenklappen, Nackenschutz
    humC(m, cMul(c, 1.1), em * 0.2); const ridge = []; for (let i = 0; i <= 8; i++) { const ps = 0.95 - i * 0.28; ridge.push(humHeadPt(0, Math.cos(ps), Math.sin(ps), 0.05, 1.165)); } m.tube(ridge, 0.018, 5);
    if (st !== 'kapuzenhelm') { const n0 = humHP(0, 0.42, 1.18, 0.05), n1 = humHP(0, -0.18, 1.2, 0.05); humC(m, cMul(c, 1.05)); m.tube([n0, [0, (n0[1] + n1[1]) / 2, n1[2] + 0.005], n1], [0.022, 0.02, 0.016], 4); }
    humC(m, cMul(c, 0.95), em * 0.2);
    for (const sx of [-1, 1]) humSurf(m, 4, 5, (u, v) => { const az = sx * lerp(0.95, 1.65, u), el = lerp(0.12, -0.72, v); const q = humHP(az, el, 1.16 + 0.02 * v, 0.05); return q; }, { col: (u, v) => (v > 0.85 || u < 0.12 ? rimC : null) });
    humSurf(m, 8, 3, (u, v) => { const az = Math.PI + (u - 0.5) * 2.6, q = humHP(az, lerp(0.02, -0.5, v), 1.15 + 0.12 * v, 0.05); return q; }, { col: (u, v) => (v > 0.7 ? rimC : null) });
    humC(m, rimC, em); for (let i = 0; i < 10; i++) { const az = (i / 10 - 0.5) * 3.6 + (i >= 5 ? 0.3 : -0.3); const q = humHP(az, i === 0 || i === 9 ? 0.1 : 0.3, 1.2, 0.05); humRivet(m, q[0], q[1] - 0.02, q[2], 0.013); }
    if (st === 'fluegel') { m.mat('feather'); for (const sx of [-1, 1]) { const q = humHP(sx * 1.45, 0.35, 1.18); for (let k = 0; k < 4; k++) { humC(m, cMul(c2 || [0.95, 0.95, 0.92], 1 - k * 0.06)); m.save().t(q[0], q[1] + 0.02 * k, q[2] - 0.02 * k).ry(sx * (1.5 + k * 0.12)).rz(-sx * (0.5 + k * 0.25)).rx(-0.2); m.s(sx, 1, 1); m.card(0.07, 0.28 - k * 0.04, { bend: 0.03, windTop: 0.2 }); m.restore(); } } }
    return;
  }
  if (st === 'visor') {
    humC(m, c, em * 0.2);
    humLoft(m, [{ y: -0.04, rx: 0.33, rz: 0.33, e: 2.2 }, { y: 0.1, rx: 0.315, rz: 0.322, e: 2.2 }, { y: 0.32, rx: 0.312, rz: 0.322, e: 2.2 }, { y: 0.48, rx: 0.302, rz: 0.31, e: 2.2 }, { y: 0.58, rx: 0.26, rz: 0.27 }, { y: 0.65, rx: 0.17, rz: 0.18 }, { y: 0.68, rx: 0.02, rz: 0.02 }], 20, {
      col: (u, j, P, n, a) => (j === 0 ? rimC : Math.sin(a) > 0.96 ? cMul(c, 1.2) : cMul(c, 0.95 + 0.05 * j)),
    });
    humC(m, rimC, em); m.save().t(0, -0.035, 0).s(1, 1, 1); m.torus(0.335, 0.02, 20, 4); m.restore();
    m.save().t(0, 0.47, 0); m.torus(0.305, 0.014, 20, 4); m.restore();
    humC(m, cMul(c, 1.1)); m.tube([[0, 0.0, 0.332], [0, 0.25, 0.333], [0, 0.5, 0.31], [0, 0.64, 0.19]], 0.016, 4);
    for (const sx of [-1, 1]) for (const y of [0.05, 0.42]) humRivet(m, sx * 0.31, y, 0.06, 0.014);
    return;
  }
  if (st === 'schaedel') { // Tierschädel als Helm
    const b = c2 || [0.9, 0.86, 0.76]; m.mat('bone');
    humC(m, b); humBlob(m, (dx, dy, dz) => { const q = humHeadPt(dx, dy, dz, 0.05, 1.16); if (dz > 0.3) q[2] += 0.08 * dz * (1 - Math.abs(dy)); return q; }, 18, 7, { t0: Math.acos(-0.2), col: (u, v) => cMul(b, 0.9 + 0.12 * v) });
    humC(m, [0.06, 0.05, 0.05]).mat(-1); for (const sx of [-1, 1]) { const q = humHP(sx * 0.42, 0.42, 1.2); m.save().t(q[0], q[1], q[2] + 0.04).s(1, 0.75, 0.4); m.sphere(0.06, { seg: 8, rings: 5 }); m.restore(); }
    humC(m, cMul(b, 1.05)).mat('bone'); for (let i = -3; i <= 3; i++) { const q = humHP(i * 0.13, 0.12, 1.24); m.save().t(q[0], q[1] + 0.02, q[2] + 0.05).s(1, -1, 1); m.cone(0.022, 0.07, 4); m.restore(); }
    humC(m, c); m.mat(mat === 'plate' ? 'fur' : mat); m.save().t(0, 0.2, -0.12); humLoft(m, [{ y: -0.32, rx: 0.36, rz: 0.24, f: (a) => 1 + 0.08 * Math.sin(a * 11) }, { y: -0.1, rx: 0.33, rz: 0.24 }, { y: 0.15, rx: 0.3, rz: 0.24 }], 16, { span: Math.PI * 1.2, a0: Math.PI * 0.9, wind: (u, v) => (1 - v) * 0.4 }); m.restore();
    return;
  }
  if (st === 'turban') {
    const cc = c; m.mat('fabric');
    for (let k = 0; k < 5; k++) { humC(m, cMul(cc, 0.9 + (k % 2) * 0.12)); m.save().t(0, 0.47 + k * 0.045, -0.02 - k * 0.005).rx(-0.18 + k * 0.05).rz((k % 2 ? 0.1 : -0.1)).s(1, 0.6, 1.02); m.torus(0.27 - k * 0.022, 0.055, 18, 6); m.restore(); }
    humC(m, cc); m.save().t(0, 0.58, -0.02).s(1, 0.7, 1); m.sphere(0.21, { seg: 14, rings: 6, hemi: true }); m.restore();
    humC(m, c2 || [0.3, 0.6, 0.9], em + 0.6).mat('gem'); m.save().t(0, 0.56, 0.3).s(1, 1.3, 0.6); m.sphere(0.035, { seg: 6, rings: 4, flat: true }); m.restore();
    humC(m, [0.95, 0.8, 0.35]).mat('gold'); m.save().t(0, 0.56, 0.287).rx(Math.PI / 2); m.torus(0.04, 0.008, 10, 3); m.restore();
    humC(m, [0.95, 0.95, 0.9]).mat('feather'); m.save().t(0, 0.62, 0.28).rx(-0.4); m.wind(0.4); m.card(0.05, 0.18, { bend: -0.05, windTop: 0.7 }); m.wind(0); m.restore();
    return;
  }
  if (st === 'federhut') {
    m.mat(mat === 'plate' ? 'fabric' : mat); humC(m, c);
    humSurf(m, 24, 3, (u, v) => { const a = u * TAU, r = lerp(0.24, 0.52, v), up = Math.max(0, Math.cos(a)) * 0.12 * v * v; return [Math.cos(a) * r, 0.5 - 0.03 * v + up, Math.sin(a) * r * 1.05 - 0.01]; }, { closeU: true, col: (u, v) => (v > 0.9 ? cMul(c, 0.75) : null) });
    m.save().t(0, 0.5, -0.01); m.lathe([[0.245, 0], [0.24, 0.1], [0.215, 0.18], [0.14, 0.23], [0.0, 0.235]], 16); m.restore();
    humC(m, c2 || cMul(c, 0.5)); m.save().t(0, 0.5, -0.01); m.cyl(0.25, 0.244, 0.06, 16, { caps: false }); m.restore();
    humC(m, [0.9, 0.75, 0.35]).mat('gold'); m.save().t(0.0, 0.53, 0.245); m.box(0.05, 0.05, 0.012, { bevel: 0.008 }); m.restore();
    return;
  }
  if (st === 'kranz') {
    m.mat('leaf'); m.wind(0.15);
    humC(m, cMul(c, 0.6)).mat('wood'); m.save().t(0, 0.5, -0.01).rx(-0.12); m.torus(0.255, 0.016, 20, 4); m.restore();
    m.mat('leaf');
    for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, x = Math.cos(a) * 0.26, z = Math.sin(a) * 0.26 - 0.01, y = 0.5 - Math.sin(a) * 0.03; humC(m, cMul(c, 0.85 + hash3(i, 1, 9) * 0.3)); m.save().t(x, y, z).ry(-a).rx(0.5).rz((i % 2 ? 0.6 : -0.6)); m.s(1, 1, 1); m.card(0.06, 0.1, { bend: 0.02, windTop: 0.3 }); m.restore(); }
    if (c2) { humC(m, c2, em + 0.3); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; m.save().t(Math.cos(a) * 0.27, 0.52, Math.sin(a) * 0.27 - 0.01); m.sphere(0.022, { seg: 6, rings: 4 }); m.restore(); } }
    m.wind(0);
    return;
  }
  if (st === 'tiara') {
    m.mat(mat === 'plate' ? 'gold' : mat); humC(m, c, em * 0.4);
    const pts = []; for (let i = 0; i <= 20; i++) { const az = (i / 20 - 0.5) * 4.4; pts.push(humHP(az, 0.42 - Math.cos(az * 0.5) * 0.04, 1.03)); } m.tube(pts, 0.012, 4);
    const f = humHP(0, 0.45, 1.06); m.save().t(f[0], f[1] + 0.04, f[2]).s(1, 1, 0.35); m.cone(0.05, 0.1, 6); m.restore();
    humC(m, c2 || [0.4, 0.8, 1], em + 0.8).mat('gem'); m.save().t(f[0], f[1] + 0.035, f[2] + 0.02).s(1, 1.3, 0.6); m.sphere(0.028, { seg: 6, rings: 4, flat: true }); m.restore();
    return;
  }
  if (st === 'muetze') {
    m.mat('cloth'); humC(m, c);
    humBlob(m, (dx, dy, dz) => { const q = humHeadPt(dx, dy, dz, 0.17, 1.1); if (dy > 0.5 && dz < 0.2) { q[1] += (dy - 0.5) * 0.12; q[2] -= (dy - 0.5) * 0.1; } return q; }, 18, 7, { t0: Math.acos(-0.38), col: (u, v) => cMul(c, Math.floor(u * 24) % 2 ? 0.92 : 1.04) });
    humC(m, c2 || cMul(c, 0.8)); m.save().t(0, 0.43, -0.01).s(1, 1, 1.02); m.torus(0.268, 0.035, 20, 5); m.restore();
    humC(m, c2 || [0.95, 0.95, 0.92]).mat('fur'); const tp = humHP(Math.PI, 1.3, 1.25); m.save().t(tp[0], tp[1] + 0.04, tp[2] - 0.03); m.sphere(0.07, { seg: 8, rings: 6, noise: 0.25, seed: 4 }); m.restore();
    return;
  }
  // Rückfall: Helm
  humHelm(m, Object.assign({}, p, { style: 'helm' }));
}
