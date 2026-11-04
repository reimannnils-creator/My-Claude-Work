// Zone 2 – Kristallschlucht: violette Dämmerung in einer tiefen Schlucht, leuchtende Kristallcluster,
// Ringplanet am Himmel, Felsbrücken über der Bahn, leuchtender Kristallfluss tief unten.
export const theme = {
  id: 'crystal',
  sky: {
    zenith: '#120a33', mid: '#4a2580', horizon: '#c76fa6', midH: 0.3,
    sunDir: [12, 3], sunColor: '#ffb27a', sunSize: 0.03, sunGlow: 1.4, sunHalo: 1.2, sunInt: 1.0,
    horizonGlow: 0.55, horizonGlowCol: '#ff9a6a',
    moonDir: [-24, 19], moonColor: '#ffd8f0', moonSize: 0.12, moonPhase: 0.0, moonRing: 1.0, ringColor: '#ffc6e8',
    stars: 0.55,
    clouds: 0.32, cloudLit: '#ffb0cc', cloudShade: '#4a2a72', cloudScale: 0.42, cloudSharp: 0.22, cloudSpeed: 0.008,
  },
  fog: { color: '#a85d98', near: 35, far: 270 },
  light: {
    sun: '#ffc4dc', sunInt: 1.5, sunDir: [-62, 48],
    hemiSky: '#8a6be0', hemiGround: '#3a1d52', hemiInt: 0.75,
    exposure: 1.08, env: 0.7, glowMul: 1.15,
  },
  env: { top: '#4a2a90', bottom: '#241238', sun: '#ffb0d0', sunInt: 2.2 },
  grade: { saturation: 1.15, contrast: 1.06, tint: '#fff4fb', vignette: 0.32, ca: 0.14 },
  bloom: { strength: 0.75, radius: 0.75, threshold: 1.25 },
  bend: { h: 0.0021, vMin: -0.0016, vMax: -0.0003, len: 330 },
  ground: { type: 'canyon', y: -38, colors: ['#1a1030', '#3a2058', '#46e8ff', '#d07aff'] },
  ambient: { shape: 'dot', color: '#7ff0ff', color2: '#ff8af0', count: 420, size: 0.16, vel: [0.2, 0.35, 0], yMin: -4, box: [70, 26, 230], intensity: 3.0, wobble: 1.2, opacity: 0.9 },
  backdrop: [
    { kind: 'spires', seed: 21, top: '#5a3582', bottom: '#9c5c9c', h: 0.62, fog: 0.42, glow: 0.0 },
    { kind: 'spires', seed: 33, top: '#2e1a4a', bottom: '#6a3a78', h: 0.5, fog: 0.15, glow: 2.5 },
  ],
};

export function build(k) {
  const { E, Geo, longBox, rockGeo, crystalGeo, propMaterial, T, rng, along, SEG, HALF, noise2 } = k;
  const r = rng(202);

  // ---------------- Fahrbahn: dunkle Schiefer-Sechsecke, leuchtende Risse, violette Spurlinien ----------------
  const D = k.deckCanvases({ emissive: true });
  const { col, hgt, orm, emi, L, Lh } = D;
  T.rect(col.g, 0, 0, col.w, col.h, '#130c22');
  T.rect(hgt.g, 0, 0, 512, 512, '#000');
  T.rect(orm.g, 0, 0, 512, 512, 'rgb(255,150,0)');
  // Sechseck-Platten
  const hexR = 0.34;
  const hexW = Math.sqrt(3) * hexR, hexH = 1.5 * hexR;
  const hexPath = (g, LL, cx, cy, rr) => {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i * Math.PI) / 3;
      const x = LL.X(cx + Math.cos(a) * rr), y = LL.Y(cy + Math.sin(a) * rr * (LL.len / 10));
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.closePath();
  };
  for (let row = -1; row * hexH < 10 + hexH; row++) {
    for (let c = -1; c * hexW < 8.4 + hexW; c++) {
      const cx = -4.2 + c * hexW + (row % 2 ? hexW / 2 : 0);
      const cy = row * hexH;
      const f = T.jit(r, r() < 0.15 ? '#3a2a5e' : '#2a1f45', 0.04, 0.05, 0.02);
      const hv = 170 + (r() * 80 | 0);
      const rough = r() < 0.3 ? 70 : 140;
      for (const off of [0, -10, 10]) {
        hexPath(col.g, L, cx, cy + off, hexR * 0.93); col.g.fillStyle = f; col.g.fill();
        hexPath(hgt.g, Lh, cx, cy + off, hexR * 0.9); hgt.g.fillStyle = `rgb(${hv},0,0)`; hgt.g.fill();
        hexPath(orm.g, Lh, cx, cy + off, hexR * 0.93); orm.g.fillStyle = `rgb(255,${rough},0)`; orm.g.fill();
      }
    }
  }
  T.blotch(col.g, col.w, col.h, { cell: 8, alpha: 0.35, op: 'overlay', seed: 41 });
  T.grain(col.g, col.w, col.h, { alpha: 0.12, op: 'overlay', seed: 7 });
  // Leuchtende Risse
  const crack = (g, LL, x, y, len, w, colr) => {
    g.strokeStyle = colr; g.lineWidth = w; g.lineCap = 'round';
    g.beginPath(); g.moveTo(LL.X(x), LL.Y(y));
    let cx = x, cy = y;
    for (let i = 0; i < 6; i++) { cx += (r() - 0.5) * 0.5; cy += len / 6; g.lineTo(LL.X(cx), LL.Y(cy)); }
    g.stroke();
  };
  for (let i = 0; i < 14; i++) {
    const x = -3.4 + r() * 6.8, y = r() * 8.5, len = 0.6 + r() * 1.4;
    if (Math.abs(Math.abs(x) - 1.2) < 0.3) continue;
    crack(col.g, L, x, y, len, 2.2, '#c86bff');
    crack(emi.g, Lh, x, y, len, 1.4, '#a14dff');
  }
  // Spurtrenner: gestrichelte violette Lichtbahnen (2 m Strich, 0.5 m Lücke)
  for (const dx of [-1.2, 1.2]) {
    k.mRect([{ g: col.g, L, fill: '#0c0716' }, { g: hgt.g, L: Lh, fill: '#000' }, { g: orm.g, L: Lh, fill: 'rgb(255,60,0)' }], dx - 0.14, 0, 0.28, 10);
    for (let y = 0; y < 10; y += 2.5) {
      k.mRect([{ g: col.g, L, fill: '#e8b6ff' }, { g: emi.g, L: Lh, fill: '#c070ff' }, { g: hgt.g, L: Lh, fill: '#888' }], dx - 0.07, y + 0.2, 0.14, 2.0);
    }
  }
  // Außenlinien: durchgehend cyan
  for (const dx of [-3.6, 3.6]) {
    k.mRect([{ g: col.g, L, fill: '#b8f6ff' }, { g: emi.g, L: Lh, fill: '#3fdcff' }, { g: orm.g, L: Lh, fill: 'rgb(255,50,0)' }], dx - 0.05, 0, 0.1, 10);
  }
  // Randstreifen: rauer Fels mit Kristall-Einlagen
  for (const sgn of [-1, 1]) {
    const x0 = sgn < 0 ? -4.2 : 3.68;
    k.mRect([{ g: col.g, L, fill: '#1c1330' }, { g: hgt.g, L: Lh, fill: '#555' }, { g: orm.g, L: Lh, fill: 'rgb(255,220,0)' }], x0, 0, 0.52, 10);
    for (let y = 0.4; y < 10; y += 1.0 + r() * 0.6) {
      const cx = x0 + 0.26, c = r() < 0.5 ? ['#7af0ff', '#2bc9ff'] : ['#ff9cf2', '#ff4fd8'];
      for (const [g, LL, fill] of [[col.g, L, c[0]], [emi.g, Lh, c[1]]]) {
        g.fillStyle = fill;
        for (const off of [0, -10, 10]) {
          g.beginPath(); g.moveTo(LL.X(cx), LL.Y(y + off - 0.12)); g.lineTo(LL.X(cx + 0.09), LL.Y(y + off)); g.lineTo(LL.X(cx), LL.Y(y + off + 0.12)); g.lineTo(LL.X(cx - 0.09), LL.Y(y + off)); g.fill();
        }
      }
    }
  }
  hgt.g.filter = 'blur(1.4px)'; hgt.g.drawImage(hgt.c, 0, 0); hgt.g.filter = 'none';
  emi.g.filter = 'blur(1px)'; emi.g.drawImage(emi.c, 0, 0); emi.g.filter = 'none';

  // Seiten: geschichteter Fels mit Kristalladern
  const S = k.sideCanvases({ emissive: true });
  T.vgrad(S.col.g, 0, 0, 512, 256, [[0, '#2a1d44'], [1, '#160e26']]);
  for (let y = 10; y < 256; y += 14 + r() * 18) { S.col.g.fillStyle = T.jit(r, '#3a2858', 0.06); S.col.g.fillRect(0, y, 512, 3 + r() * 5); }
  T.blotch(S.col.g, 512, 256, { cell: 5, alpha: 0.4, op: 'overlay', seed: 9 });
  T.rect(S.hgt.g, 0, 0, 512, 256, '#444');
  T.blotch(S.hgt.g, 512, 256, { cell: 3, alpha: 0.8, op: 'source-over', seed: 13 });
  for (let i = 0; i < 9; i++) {
    const x = r() * 512;
    S.emi.g.strokeStyle = r() < 0.5 ? '#7fe8ff' : '#e07aff'; S.emi.g.lineWidth = 2;
    S.emi.g.beginPath(); S.emi.g.moveTo(x, 0); let cx = x;
    for (let y = 0; y < 256; y += 24) { cx += (r() - 0.5) * 30; S.emi.g.lineTo(cx, y); }
    S.emi.g.stroke();
  }
  const deckMats = k.deckMaterials({ ...D, normalStrength: 3.0, emissive: '#ffffff', emissiveIntensity: 2.6, side: { ...S, roughness: 0.75, emissive: '#ffffff', emissiveIntensity: 1.6 } });

  // ---------------- Geländer: Felsblöcke mit Kristallspitzen ----------------
  const rail = new Geo();
  for (const sx of [-1, 1]) {
    const x = sx * (HALF + 0.35);
    rail.add(longBox(0.62, 0.32, SEG, 2), { pos: [x, 0.16, 0], color: '#2a1d42', jitter: 0.06 });
    along(2.5, (z) => {
      rail.add(rockGeo(0.42 + r() * 0.12, 0, 300 + z * 7 + sx, 0.25, 1.4, [1.2, 0.8, 1.4]), { pos: [x, 0.35, z], color: '#33244f', flat: true, jitter: 0.08 });
    }, 1.25);
    along(5, (z) => {
      const c = r() < 0.5 ? '#6ff3ff' : '#ff7ef0';
      for (let i = 0; i < 3; i++) {
        rail.add(crystalGeo(0.07 + r() * 0.05, 0.4 + r() * 0.5, 0.6, 5), { pos: [x + (r() - 0.5) * 0.3, 0.42, z + (r() - 0.5) * 0.6], rot: [(r() - 0.5) * 0.7, r() * 3, (r() - 0.5) * 0.7], color: c, glow: 1.4, flat: true });
      }
    }, 2.5);
  }
  const railMat = propMaterial({ roughness: 0.5, glow: 1.8 });

  // ---------------- Stützen: Felssäulen mit hängenden Kristallen ----------------
  const sup = new Geo();
  sup.add(rockGeo(3.2, 1, 77, 0.22, 0.9, [1, 6, 1]), { pos: [0, -20, 0], color: '#2a1c40', colorFn: (x, y) => (y > -6 ? '#3a2856' : y > -20 ? '#2a1c40' : '#1d1430'), flat: true, jitter: 0.05 });
  for (let i = 0; i < 6; i++) {
    const a = r() * Math.PI * 2;
    sup.add(crystalGeo(0.2 + r() * 0.15, 1.2 + r(), 0.5, 6), { pos: [Math.cos(a) * 2.6, -4 - r() * 14, Math.sin(a) * 2.6], rot: [Math.PI + (r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8], color: r() < 0.5 ? '#6ff3ff' : '#d98bff', glow: 1.3, flat: true });
  }
  const supMat = propMaterial({ roughness: 0.7, glow: 1.6 });

  // ---------------- Deko ----------------
  // Schluchtwand (lang, entlang Z unterteilt), Innenseite zur Bahn
  function wallGeo(seed, len = 40, h = 46) {
    const g = new Geo();
    const rr = rng(seed);
    const segZ = Math.ceil(len / 2.5), segY = 14;
    const pos = [], idx = [];
    const wallX = (z, y) => {
      const t = (y + 40) / (h + 40);
      const n = noise2(z * 0.08 + seed, y * 0.07) * 7 + noise2(z * 0.3 + seed, y * 0.25) * 2.2;
      return n + Math.sin(t * Math.PI) * 2.5 - (t > 0.9 ? (t - 0.9) * 40 : 0);
    };
    for (let j = 0; j <= segY; j++) {
      for (let i = 0; i <= segZ; i++) {
        const z = -len / 2 + (len * i) / segZ, y = -40 + ((h + 40) * j) / segY;
        pos.push(wallX(z, y), y, z);
      }
    }
    const row = segZ + 1;
    for (let j = 0; j < segY; j++) for (let i = 0; i < segZ; i++) {
      const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    const geo = new E.Geometry();
    geo.setAttribute('position', new Float32Array(pos), 3);
    geo.setIndex(idx);
    g.add(geo, { flat: true, color: '#3a2758', colorFn: (x, y) => {
      const band = Math.floor((y + 40) / 5.5 + noise2(x, y * 0.1) * 0.7) % 3;
      return y > h - 3 ? '#5b3f86' : band === 0 ? '#4a2f6e' : band === 1 ? '#3b2660' : '#5a3170';
    }, jitter: 0.05 });
    // Kristalladern in der Wand
    for (let i = 0; i < 4; i++) {
      const z = (rr() - 0.5) * len * 0.9, y = -12 + rr() * 30;
      for (let c = 0; c < 3; c++) {
        const zz = z + (rr() - 0.5) * 1.2, yy = y + (rr() - 0.5) * 1.2;
        g.add(crystalGeo(0.25 + rr() * 0.3, 0.8 + rr() * 1.4, 0.5, 6), { pos: [wallX(zz, yy) - 0.3, yy, zz], rot: [(rr() - 0.5) * 0.5, 0, 0.5 + rr() * 0.6], color: rr() < 0.5 ? '#6ff3ff' : '#e58bff', glow: 1.2, flat: true });
      }
    }
    return g.build();
  }
  // Kristall-Cluster (leuchtend)
  function clusterGeo(seed, big = false) {
    const g = new Geo();
    const rr = rng(seed);
    g.add(rockGeo(big ? 1.6 : 0.8, 1, seed, 0.3, 1.2, [1.2, 0.5, 1.2]), { pos: [0, 0, 0], color: '#2c1f44', flat: true, jitter: 0.06 });
    const n = big ? 9 : 6;
    for (let i = 0; i < n; i++) {
      const a = rr() * Math.PI * 2, d = rr() * (big ? 1.2 : 0.6);
      const h = (big ? 2.2 : 1.0) + rr() * (big ? 4 : 1.8);
      const tilt = 0.15 + rr() * 0.45;
      g.add(crystalGeo((big ? 0.35 : 0.18) + rr() * (big ? 0.35 : 0.15), h, 0.45, 6), {
        pos: [Math.cos(a) * d, 0.1, Math.sin(a) * d], rot: [Math.sin(a) * tilt, rr() * 3, -Math.cos(a) * tilt],
        color: '#ffffff', colorFn: (x, y) => (y < 0.4 ? '#9a8ac8' : '#ffffff'), glowFn: (x, y) => 0.35 + Math.min(1, y / h) * 0.9, flat: true,
      });
    }
    return g.build();
  }
  // Felsbrücke über der Bahn
  function bridgeGeo(seed) {
    const g = new Geo();
    const rr = rng(seed);
    const n = 13;
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = -26 + 52 * t, y = 18 + Math.sin(t * Math.PI) * 7;
      g.add(rockGeo(2.6 + rr() * 1.2 - Math.sin(t * Math.PI) * 0.8, 1, seed + i, 0.3, 1.1, [1, 0.8, 1.1]), { pos: [x, y, 0], color: '#3d2a5c', colorFn: (xx, yy) => (yy > y + 1.6 ? '#5b4085' : '#36244f'), flat: true, jitter: 0.06 });
    }
    for (let i = 0; i < 8; i++) {
      const x = -16 + rr() * 32;
      g.add(crystalGeo(0.15 + rr() * 0.2, 1 + rr() * 2, 0.5, 6), { pos: [x, 16 + Math.sin(((x + 26) / 52) * Math.PI) * 7 - 1.8, (rr() - 0.5) * 2], rot: [Math.PI, 0, (rr() - 0.5) * 0.6], color: rr() < 0.5 ? '#6ff3ff' : '#ef8bff', glow: 1.3, flat: true });
    }
    return g.build();
  }
  // schwebende Felsbrocken mit Kristallen
  function floatGeo(seed) {
    const g = new Geo();
    const rr = rng(seed);
    g.add(rockGeo(2.2, 1, seed, 0.3, 1, [1.3, 0.8, 1.1]), { color: '#3a2858', flat: true, jitter: 0.06 });
    for (let i = 0; i < 4; i++) g.add(crystalGeo(0.25 + rr() * 0.2, 1 + rr() * 1.5, 0.5, 6), { pos: [(rr() - 0.5) * 2, 1.0, (rr() - 0.5) * 2], rot: [(rr() - 0.5) * 0.6, 0, (rr() - 0.5) * 0.6], color: rr() < 0.5 ? '#6ff3ff' : '#ef8bff', glow: 1.2, flat: true });
    return g.build();
  }

  const wallMat = propMaterial({ roughness: 0.82, glow: 1.6 });
  const crysMat = propMaterial({ roughness: 0.18, metalness: 0.1, glow: 1.9, clearcoat: 0.6 });
  const floatMat = propMaterial({ roughness: 0.6, glow: 1.6, bob: 0.8, bobSpeed: 0.5 });
  const side = (rr) => (rr() < 0.5 ? -1 : 1);

  return {
    track: [
      ...k.deckParts(deckMats, { thick: 1.6 }),
      { name: 'rail', geo: rail.build(), mat: railMat, castShadow: true },
      { name: 'pillar', geo: sup.build(), mat: supMat, every: 2, receiveShadow: false },
    ],
    decor: [
      { name: 'wallL', geo: wallGeo(5), mat: wallMat, spacing: 38, dense: false, jitter: 0, maxPer: 1, ahead: 330,
        place: (rr, s, emit) => emit(-(19 + rr() * 6), 0, 0, Math.PI, 1, 0.8 + rr() * 0.5, 1) },
      { name: 'wallR', geo: wallGeo(17), mat: wallMat, spacing: 38, dense: false, jitter: 0, maxPer: 1, ahead: 330,
        place: (rr, s, emit) => emit(19 + rr() * 6, 0, 0, 0, 1, 0.8 + rr() * 0.5, 1) },
      { name: 'clusterS', geo: clusterGeo(3), mat: crysMat, spacing: 9, maxPer: 1,
        colors: ['#7ff6ff', '#ff8cf2', '#b48cff', '#8cffd8'],
        place: (rr, s, emit) => { const sd = side(rr); emit(sd * (6 + rr() * 9), -0.5 - rr() * 3, 0, rr() * 6.28, 0.8 + rr() * 0.7); } },
      { name: 'clusterB', geo: clusterGeo(11, true), mat: crysMat, spacing: 34, maxPer: 1,
        colors: ['#6ff3ff', '#ff7ef0', '#a88bff'],
        place: (rr, s, emit) => { const sd = side(rr); emit(sd * (11 + rr() * 6), -3 - rr() * 6, 0, rr() * 6.28, 1 + rr() * 0.8); } },
      { name: 'bridge', geo: bridgeGeo(51), mat: wallMat, spacing: 210, maxPer: 1, ahead: 340,
        place: (rr, s, emit) => emit(0, 2 + rr() * 6, 0, (rr() - 0.5) * 0.3, 1) },
      { name: 'float', geo: floatGeo(61), mat: floatMat, spacing: 30, maxPer: 1,
        place: (rr, s, emit) => { const sd = side(rr); emit(sd * (13 + rr() * 6), 12 + rr() * 16, 0, rr() * 6.28, 0.5 + rr() * 0.6); } },
    ],
  };
}
