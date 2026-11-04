// Zone 6 – Frostgipfel: Eisgrat-Bahn in polarer Nacht unter Polarlicht. Verschneite Tannen, Eisspitzen,
// Schneewechten, Eisbögen über der Bahn, gefrorene Seen tief unten, Schneefall.
export const theme = {
  id: 'frost',
  sky: {
    zenith: '#020616', mid: '#0a2546', horizon: '#2f7090', midH: 0.26,
    sunDir: [0, -30], sunColor: '#000000', sunSize: 0.0, sunGlow: 0, sunHalo: 0, sunInt: 0,
    horizonGlow: 0.35, horizonGlowCol: '#5fe8c8',
    moonDir: [34, 23], moonColor: '#eef6ff', moonSize: 0.05, moonPhase: 0.0, moonRing: 0,
    stars: 1.0, aurora: 1.25, aurA: '#3dffb0', aurB: '#b06bff',
    clouds: 0.14, cloudLit: '#4a8ab0', cloudShade: '#0a1a30', cloudScale: 0.5, cloudSharp: 0.3, cloudSpeed: 0.006,
  },
  fog: { color: '#28627e', near: 35, far: 270 },
  light: {
    sun: '#cfe4ff', sunInt: 1.25, sunDir: [32, 50],
    hemiSky: '#5ac8c0', hemiGround: '#9ec4ff', hemiInt: 0.6,
    exposure: 1.0, env: 0.8, glowMul: 1.2,
  },
  env: { top: '#1a5a70', horizon: '#3ab89a', bottom: '#c8dcff', sun: '#d8ecff', sunInt: 2, sunSize: 0.06 },
  grade: { saturation: 1.1, contrast: 1.06, tint: '#f2f8ff', vignette: 0.32, ca: 0.12 },
  bloom: { strength: 0.7, radius: 0.8, threshold: 1.4 },
  bend: { h: 0.0017, vMin: -0.0019, vMax: -0.0002, len: 360 },
  ground: { type: 'snow', y: -10, colors: ['#e8f2ff', '#4a6a9a', '#3a8aa8', '#ffffff'] },
  ambient: { shape: 'flake', color: '#ffffff', color2: '#cfe6ff', count: 1200, size: 0.09, vel: [0.8, -2.2, 1.0], yMin: -4, box: [60, 24, 150], intensity: 1.4, wobble: 0.9, opacity: 0.85, additive: false },
  backdrop: [
    { kind: 'peaks', seed: 111, top: '#2a5a7a', bottom: '#3d7896', h: 0.8, fog: 0.4, snow: '#cfe6f6' },
    { kind: 'peaks', seed: 123, top: '#173a56', bottom: '#2a5a76', h: 0.6, fog: 0.15, snow: '#e8f4ff', freq: 3.2 },
  ],
};

export function build(k) {
  const { E, Geo, longBox, rockGeo, crystalGeo, cone, propMaterial, T, rng, along, SEG, HALF } = k;
  const r = rng(606);

  // ---------------- Fahrbahn: gepresster Schnee, Eis-Spuren, leuchtende Eislinien ----------------
  const D = k.deckCanvases({ emissive: true });
  const { col, hgt, orm, emi, L, Lh } = D;
  T.rect(col.g, 0, 0, col.w, col.h, '#d4e1f0');
  T.blotch(col.g, col.w, col.h, { cell: 8, alpha: 0.3, op: 'multiply', seed: 61, tint: '#c8d8f0' });
  T.grain(col.g, col.w, col.h, { alpha: 0.18, op: 'overlay', seed: 62 });
  T.rect(hgt.g, 0, 0, 512, 512, '#808080');
  T.blotch(hgt.g, 512, 512, { cell: 4, alpha: 0.8, op: 'source-over', seed: 63 });
  T.rect(orm.g, 0, 0, 512, 512, 'rgb(255,200,0)');
  // Eisfläche in jeder Spur (glatt, bläulich, mit Rissen)
  for (const lx of [-2.4, 0, 2.4]) {
    k.mRect([{ g: col.g, L, fill: '#bcd8ec' }, { g: orm.g, L: Lh, fill: 'rgb(255,40,0)' }, { g: hgt.g, L: Lh, fill: '#9a9a9a' }], lx - 0.95, 0, 1.9, 10);
    col.g.save(); col.g.strokeStyle = '#eaf6ff'; col.g.globalAlpha = 0.7; col.g.lineWidth = 1.2;
    for (let i = 0; i < 9; i++) {
      let x = lx - 0.8 + r() * 1.6, y = r() * 10;
      col.g.beginPath(); col.g.moveTo(L.X(x), L.Y(y));
      for (let j = 0; j < 4; j++) { x = Math.max(lx - 0.9, Math.min(lx + 0.9, x + (r() - 0.5) * 0.5)); y += 0.2 + r() * 0.5; col.g.lineTo(L.X(x), L.Y(y)); }
      col.g.stroke();
    }
    col.g.restore();
  }
  T.blotch(col.g, col.w, col.h, { cell: 3, alpha: 0.15, op: 'overlay', seed: 64 });
  // Spurtrenner: Schneewall-Streifen mit blauer Leuchtlinie
  for (const dx of [-1.2, 1.2]) {
    k.mRect([{ g: col.g, L, fill: '#f4f9ff' }, { g: hgt.g, L: Lh, fill: '#d0d0d0' }, { g: orm.g, L: Lh, fill: 'rgb(255,220,0)' }], dx - 0.24, 0, 0.48, 10);
    k.mRect([{ g: col.g, L, fill: '#a8ecff' }, { g: emi.g, L: Lh, fill: '#3fc8ff' }, { g: orm.g, L: Lh, fill: 'rgb(255,30,0)' }], dx - 0.04, 0, 0.08, 10);
    for (let y = 0.6; y < 10; y += 1.25) {
      for (const [g, LL, fill] of [[col.g, L, '#e0fbff'], [emi.g, Lh, '#7fe6ff']]) {
        g.fillStyle = fill;
        for (const off of [0, -10, 10]) { g.beginPath(); g.moveTo(LL.X(dx), LL.Y(y + off - 0.16)); g.lineTo(LL.X(dx + 0.09), LL.Y(y + off)); g.lineTo(LL.X(dx), LL.Y(y + off + 0.16)); g.lineTo(LL.X(dx - 0.09), LL.Y(y + off)); g.fill(); }
      }
    }
  }
  for (const dx of [-3.6, 3.6]) k.mRect([{ g: col.g, L, fill: '#b6f0ff' }, { g: emi.g, L: Lh, fill: '#5fe0d0' }], dx - 0.05, 0, 0.1, 10);
  for (const sgn of [-1, 1]) {
    const x0 = sgn < 0 ? -4.2 : 3.66;
    k.mRect([{ g: col.g, L, fill: '#f6faff' }, { g: hgt.g, L: Lh, fill: '#e0e0e0' }, { g: orm.g, L: Lh, fill: 'rgb(255,235,0)' }], x0, 0, 0.54, 10);
  }
  hgt.g.filter = 'blur(1.6px)'; hgt.g.drawImage(hgt.c, 0, 0); hgt.g.filter = 'none';
  emi.g.filter = 'blur(1.2px)'; emi.g.drawImage(emi.c, 0, 0); emi.g.filter = 'none';
  // Seite: Eiswand mit Schneekappe
  const S = k.sideCanvases({ emissive: true });
  T.vgrad(S.col.g, 0, 0, 512, 256, [[0, '#9fd0ea'], [0.5, '#4a8ab0'], [1, '#1e4a6a']]);
  T.rect(S.col.g, 0, 0, 512, 30, '#f4f9ff');
  for (let x = 0; x < 512; x += 6) T.rect(S.col.g, x, 28, 6, 4 + r() * 12, '#f4f9ff');
  for (let i = 0; i < 12; i++) { const x = r() * 512; S.emi.g.fillStyle = '#3aa8d8'; S.emi.g.fillRect(x, 40 + r() * 150, 2, 20 + r() * 50); }
  T.blotch(S.col.g, 512, 256, { cell: 4, alpha: 0.3, op: 'overlay', seed: 65 });
  T.rect(S.hgt.g, 0, 0, 512, 256, '#777');
  const deckMats = k.deckMaterials({ ...D, normalStrength: 1.8, normalScale: 0.8, emissive: '#ffffff', emissiveIntensity: 2.2, side: { ...S, roughness: 0.25, emissive: '#ffffff', emissiveIntensity: 1.4 } });

  // ---------------- Geländer: Schneewall mit Eisblöcken + Eislaternen ----------------
  const rail = new Geo();
  for (const sx of [-1, 1]) {
    const x = sx * (HALF + 0.38);
    along(1.25, (z) => rail.add(E.geo.icosphere(0.48 + r() * 0.1, 1, false), { pos: [x, 0.12, z], scale: [1.1, 0.7, 1.6], color: '#f2f8ff', jitter: 0.03 }), 0.6);
    along(4, (z) => {
      rail.add(E.geo.box(0.5, 0.6 + r() * 0.3, 0.6), { pos: [x + sx * 0.05, 0.35, z + (r() - 0.5)], rot: [0, r(), (r() - 0.5) * 0.3], color: '#9fd6f0', flat: true });
    }, 2);
    along(10, (z) => {
      rail.add(crystalGeo(0.16, 1.2, 0.5, 6), { pos: [x, 0.3, z], color: '#8ff0ff', glow: 1.4, flat: true });
      rail.add(E.geo.sphere(0.12, 8, 6), { pos: [x, 1.85, z], color: '#d8fbff', glow: 3.0 });
    }, 5);
  }
  const railMat = propMaterial({ roughness: 0.3, glow: 1.6, clearcoat: 0.4 });
  // Schneegrat unter der Bahn: Hänge fallen zu beiden Seiten ab (kachelt alle 20 m)
  const slopeY = (ax) => -0.6 - (ax - 4.7) * 0.34 - Math.max(0, ax - 18) * 0.12;
  const slope = new Geo();
  {
    const xs = [4.7, 5.6, 7, 9, 11.5, 14.5, 18, 22, 27, 33, 40, 48];
    const nz = 8;
    for (const sx of [-1, 1]) {
      const pos = [], idx = [];
      for (let j = 0; j <= nz; j++) {
        const z = SEG / 2 - (SEG * j) / nz;
        for (let i = 0; i < xs.length; i++) {
          const ax = xs[i];
          const wob = i === 0 ? 0 : Math.sin((z / SEG) * Math.PI * 2 + ax * 0.7) * 0.5 * Math.min(1, ax / 10) + Math.sin((z / SEG) * Math.PI * 4 + ax) * 0.25;
          pos.push(sx * ax, slopeY(ax) + wob, z);
        }
      }
      const n = xs.length;
      for (let j = 0; j < nz; j++) for (let i = 0; i < n - 1; i++) {
        const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
        if (sx > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
      }
      const g = new E.Geometry();
      g.setAttribute('position', new Float32Array(pos), 3);
      g.setIndex(idx);
      g.computeVertexNormals();
      slope.add(g, { color: '#e6eef8', colorFn: (x, y, z, nx, ny) => (ny > 0.8 ? '#e8f0fa' : ny > 0.6 ? '#cadcf0' : '#93b2d8') });
    }
  }
  const supMat = propMaterial({ roughness: 0.8, sheen: 0.4 });

  // ---------------- Deko ----------------
  const GROUND = -10;
  function firGeo(seed) {
    const g = new Geo();
    const rr = rng(seed);
    g.add(E.geo.cylinder(0.18, 0.28, 1.6, 6), { pos: [0, 0.8, 0], color: '#4a3226' });
    const tiers = 4;
    for (let i = 0; i < tiers; i++) {
      const y = 1.2 + i * 1.25, rad = 1.9 - i * 0.38, h = 2.0 - i * 0.2;
      g.add(cone(rad, 0.05, h, 8), { pos: [0, y, 0], rot: [0, rr() * 2, 0], color: '#2a6050', colorFn: (x, yy, z, nx, ny) => ((yy - y) > h * 0.45 ? '#eef6ff' : (yy - y) < h * 0.2 ? '#1c4438' : '#2c6a56'), flat: true, jitter: 0.06 });
    }
    return g.build();
  }
  function spireGeo(seed) {
    const g = new Geo();
    const rr = rng(seed);
    for (let i = 0; i < 5; i++) {
      const a = rr() * Math.PI * 2, d = rr() * 2;
      const h = 4 + rr() * 9, rad = 0.6 + rr() * 0.9;
      g.add(crystalGeo(rad, h, 0.4, 6), { pos: [Math.cos(a) * d, -0.5, Math.sin(a) * d], rot: [(rr() - 0.5) * 0.35, rr() * 3, (rr() - 0.5) * 0.35], color: '#9fe2ff', colorFn: (x, y) => (y < 1 ? '#5aa8d8' : y > h * 0.85 ? '#ffffff' : '#a8e6ff'), glowFn: (x, y) => 0.08 + Math.max(0, y / h) * 0.3, flat: true });
    }
    g.add(rockGeo(2.4, 1, seed, 0.3, 1, [1.2, 0.4, 1.2]), { color: '#f2f8ff', flat: true });
    return g.build();
  }
  function ridgeGeo(seed) {
    const g = new Geo();
    g.add(rockGeo(1, 2, seed, 0.3, 1.0, [16, 13, 22]), { color: '#eaf3ff', colorFn: (x, y, z, nx, ny) => (ny < 0.35 ? '#6a8cb0' : ny < 0.6 ? '#b8cfe8' : '#f4f9ff'), flat: true, jitter: 0.03 });
    return g.build();
  }
  const arch = new Geo();
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI;
    arch.add(E.geo.icosphere(1.2 + (i % 3) * 0.25, 1, true), { pos: [Math.cos(a) * 8.5, Math.sin(a) * 9.5 - 1.0, (i % 2) * 0.4 - 0.2], color: '#a8e4ff', colorFn: (x, y, z, nx, ny) => (ny > 0.5 ? '#f6fbff' : '#8fd2f0'), glow: 0.15, flat: true });
  }
  for (let i = 0; i < 12; i++) {
    const a = 0.25 + (i / 11) * (Math.PI - 0.5);
    arch.add(crystalGeo(0.08, 0.6 + r() * 0.9, 0.5, 5), { pos: [Math.cos(a) * 8.0, Math.sin(a) * 9.0 - 2.4, 0], rot: [Math.PI, 0, 0], color: '#d8f6ff', glow: 0.4, flat: true });
  }
  const boulder = new Geo();
  boulder.add(rockGeo(1.6, 1, 21, 0.3, 1.2, [1.2, 0.8, 1]), { color: '#5a6a80', colorFn: (x, y, z, nx, ny) => (ny > 0.45 ? '#f4f9ff' : '#5a6a80'), flat: true });

  const firMat = propMaterial({ roughness: 0.85 });
  const iceMat = propMaterial({ roughness: 0.12, metalness: 0.0, glow: 1.4, clearcoat: 0.8 });
  const snowMat = propMaterial({ roughness: 0.75, sheen: 0.3 });
  const side = (rr) => (rr() < 0.5 ? -1 : 1);

  return {
    track: [
      ...k.deckParts(deckMats, { thick: 1.4 }),
      { name: 'rail', geo: rail.build(), mat: railMat, castShadow: true },
      { name: 'slope', geo: slope.build(), mat: supMat, receiveShadow: true },
    ],
    decor: [
      { name: 'firNear', geo: firGeo(3), mat: firMat, spacing: 3.2, maxPer: 1,
        place: (rr, s, emit) => { const sd = side(rr); const ax = 7.5 + rr() * 24; emit(sd * ax, slopeY(ax) - 0.6, 0, rr() * 6.28, 0.7 + Math.min(1, (ax - 7) / 10) * 0.6 + rr() * 0.4); } },
      { name: 'firFar', geo: firGeo(9), mat: firMat, spacing: 3.0, maxPer: 1, ahead: 320,
        place: (rr, s, emit) => { const sd = side(rr); emit(sd * (30 + rr() * 70), GROUND + rr() * 3, 0, rr() * 6.28, 1.2 + rr() * 1.4); } },
      { name: 'spire', geo: spireGeo(41), mat: iceMat, spacing: 24, maxPer: 1,
        place: (rr, s, emit) => { const sd = side(rr); const ax = 11 + rr() * 28; emit(sd * ax, slopeY(ax) - 0.5, 0, rr() * 6.28, 0.8 + rr() * 0.8); } },
      { name: 'ridge', geo: ridgeGeo(77), mat: snowMat, spacing: 42, maxPer: 2, ahead: 330, dense: false,
        place: (rr, s, emit) => { emit(-(42 + rr() * 30), GROUND - 4, 0, rr() * 6.28, 1 + rr() * 0.8, 0.8 + rr() * 0.9, 1 + rr() * 0.6); emit(42 + rr() * 30, GROUND - 4, 21, rr() * 6.28, 1 + rr() * 0.8, 0.8 + rr() * 0.9, 1 + rr() * 0.6); } },
      { name: 'iceArch', geo: arch.build(), mat: iceMat, spacing: 160, maxPer: 1, ahead: 330, place: (rr, s, emit) => emit(0, 0, 0, 0, 1) },
      { name: 'boulder', geo: boulder.build(), mat: snowMat, spacing: 12, maxPer: 1,
        place: (rr, s, emit) => { const sd = side(rr); const ax = 6.5 + rr() * 9; emit(sd * ax, slopeY(ax) - 0.2, 0, rr() * 6.28, 0.6 + rr() * 1.0); } },
    ],
  };
}
