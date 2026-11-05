// Zone 5 – Wolkenhain: schwebender Marmorpfad über einem Wolkenmeer. Schwebende Inseln mit Blütenbäumen
// und Wasserfällen ins Nichts, Wolkenballen, Pastellhimmel, treibende Blütenblätter. Hügeliger Verlauf.
export const theme = {
  id: 'cloud',
  sky: {
    zenith: '#3f8fea', mid: '#8ccaf6', horizon: '#ffdcec', midH: 0.3,
    sunDir: [-28, 24], sunColor: '#fff6e2', sunSize: 0.03, sunGlow: 1.2, sunHalo: 1.0, sunInt: 1.0,
    horizonGlow: 0.3, horizonGlowCol: '#ffd0e6',
    clouds: 0.38, cloudLit: '#ffffff', cloudShade: '#d8c4ec', cloudScale: 0.45, cloudSharp: 0.2, cloudSpeed: 0.01,
  },
  fog: { color: '#f0d2e8', near: 60, far: 340 },
  light: {
    sun: '#fff2e2', sunInt: 2.0, sunDir: [-115, 52],
    hemiSky: '#b8dcff', hemiGround: '#f0c8e0', hemiInt: 0.7,
    exposure: 0.92, env: 0.55, glowMul: 1.0,
  },
  env: { top: '#6fb0f0', bottom: '#f6e6f2', sunInt: 3 },
  grade: { saturation: 1.24, contrast: 1.12, tint: '#fff8f6', vignette: 0.24, ca: 0.1 },
  bloom: { strength: 0.45, radius: 0.7, threshold: 1.8 },
  bend: { h: 0.0018, vMin: -0.0024, vMax: 0.0005, len: 300 },
  ground: { type: 'clouds', y: -30, colors: ['#ffffff', '#b4a6e0', '#ffc6e2', '#ffffff'], fogK: 0.95 },
  ambient: { shape: 'petal', color: '#ffc4e0', color2: '#ffffff', count: 260, size: 0.16, vel: [1.2, -0.4, 0.6], yMin: -3, box: [70, 22, 220], intensity: 1.3, wobble: 1.4, opacity: 0.85, additive: false },
  backdrop: [
    { kind: 'floating', seed: 91, top: '#b4c4e8', bottom: '#f6e6f2', tree: '#c0d0ee', h: 0.6, fog: 0.55 },
    { kind: 'floating', seed: 97, top: '#93a8d8', bottom: '#ffffff', tree: '#a6bce4', h: 0.5, fog: 0.35 },
  ],
};

export function build(k) {
  const { E, Geo, longBox, rockGeo, propMaterial, T, rng, along, SEG, HALF, vStrip, NOISE_GLSL } = k;
  const r = rng(505);

  // ---------------- Fahrbahn: Marmor, Gold-Intarsien, Graskante ----------------
  const D = k.deckCanvases({ emissive: false });
  const { col, hgt, orm, L, Lh } = D;
  T.rect(col.g, 0, 0, col.w, col.h, '#d9cfc4');
  T.rect(hgt.g, 0, 0, 512, 512, '#000');
  T.rect(orm.g, 0, 0, 512, 512, 'rgb(255,90,0)');
  for (let lane = 0; lane < 3; lane++) {
    const x0 = -3.6 + lane * 2.4;
    for (let y = -1.25; y < 10; y += 1.25) for (let c = 0; c < 2; c++) {
      const f = T.jit(r, (c + Math.round(y / 1.25)) % 2 ? '#ebe2d6' : '#ddd0d6', 0.02, 0.02, 0.01);
      k.mRect([{ g: col.g, L, fill: f }, { g: hgt.g, L: Lh, fill: '#e0e0e0' }], x0 + c * 1.2 + 0.02, y + 0.02, 1.16, 1.21);
    }
  }
  // Marmor-Adern
  col.g.save(); col.g.globalAlpha = 0.35; col.g.lineWidth = 1.4;
  for (let i = 0; i < 40; i++) {
    col.g.strokeStyle = r() < 0.5 ? '#b9aec8' : '#cfc0b8';
    let x = r() * col.w, y = r() * col.h;
    col.g.beginPath(); col.g.moveTo(x, y);
    for (let j = 0; j < 8; j++) { x += (r() - 0.5) * 60; y += 10 + r() * 30; col.g.lineTo(x, y); }
    col.g.stroke();
  }
  col.g.restore();
  T.blotch(col.g, col.w, col.h, { cell: 9, alpha: 0.12, op: 'overlay', seed: 51 });
  // Gold-Intarsien (Spurtrenner) mit Rauten
  for (const dx of [-1.2, 1.2]) {
    k.mRect([{ g: col.g, L, fill: '#e2b04a' }, { g: hgt.g, L: Lh, fill: '#fff' }, { g: orm.g, L: Lh, fill: 'rgb(255,60,235)' }], dx - 0.05, 0, 0.1, 10);
    for (let y = 0; y < 10; y += 1.25) {
      for (const [g, LL, fill] of [[col.g, L, '#f0c35c'], [orm.g, Lh, 'rgb(255,50,235)'], [hgt.g, Lh, '#fff']]) {
        g.fillStyle = fill;
        for (const off of [0, -10, 10]) { g.beginPath(); g.moveTo(LL.X(dx), LL.Y(y + off - 0.22)); g.lineTo(LL.X(dx + 0.16), LL.Y(y + off)); g.lineTo(LL.X(dx), LL.Y(y + off + 0.22)); g.lineTo(LL.X(dx - 0.16), LL.Y(y + off)); g.fill(); }
      }
    }
  }
  // Außenlinien: Flieder
  for (const dx of [-3.6, 3.6]) k.mRect([{ g: col.g, L, fill: '#a8b8ff' }, { g: orm.g, L: Lh, fill: 'rgb(255,70,0)' }], dx - 0.07, 0, 0.14, 10);
  // Graskante
  for (const sgn of [-1, 1]) {
    const x0 = sgn < 0 ? -4.2 : 3.68;
    k.mRect([{ g: col.g, L, fill: '#6fbf4a' }, { g: orm.g, L: Lh, fill: 'rgb(255,240,0)' }, { g: hgt.g, L: Lh, fill: '#777' }], x0, 0, 0.52, 10);
    for (let i = 0; i < 900; i++) {
      const x = x0 + r() * 0.52, y = r() * 10;
      k.mRect([{ g: col.g, L, fill: r() < 0.5 ? '#8fd85a' : '#4f9f3a' }], x, y, 0.015, 0.06);
    }
    for (let i = 0; i < 40; i++) {
      const x = x0 + 0.05 + r() * 0.42, y = r() * 10;
      k.mRect([{ g: col.g, L, fill: r() < 0.5 ? '#ffd0e8' : '#fff4a0' }], x, y, 0.05, 0.05);
    }
  }
  hgt.g.filter = 'blur(1px)'; hgt.g.drawImage(hgt.c, 0, 0); hgt.g.filter = 'none';
  // Seite: Felsboden mit Gras oben
  const S = k.sideCanvases();
  T.vgrad(S.col.g, 0, 0, 512, 256, [[0, '#7a6a5e'], [1, '#4e4048']]);
  T.blotch(S.col.g, 512, 256, { cell: 4, alpha: 0.45, op: 'overlay', seed: 52 });
  T.rect(S.col.g, 0, 0, 512, 34, '#6fbf4a');
  for (let x = 0; x < 512; x += 3) T.rect(S.col.g, x, 30, 2, 6 + r() * 14, r() < 0.5 ? '#5aa83c' : '#7fcf52');
  T.rect(S.hgt.g, 0, 0, 512, 256, '#666');
  T.blotch(S.hgt.g, 512, 256, { cell: 3, alpha: 0.9, op: 'source-over', seed: 53 });
  const deckMats = k.deckMaterials({ ...D, normalStrength: 1.6, normalScale: 0.7, side: { ...S, roughness: 0.9 } });

  // ---------------- Geländer: Hecken mit Blüten + weiße Pfosten mit Goldkappe ----------------
  const rail = new Geo();
  for (const sx of [-1, 1]) {
    const x = sx * (HALF + 0.35);
    along(1.0, (z) => {
      rail.add(E.geo.icosphere(0.42 + r() * 0.1, 1, true), { pos: [x, 0.3, z], scale: [1, 0.85, 1.25], color: '#4fa848', colorFn: (xx, y) => (y > 0.45 ? '#6cc256' : '#3f8f3c'), jitter: 0.08, sway: 0.03 });
      if (r() < 0.55) rail.add(E.geo.icosphere(0.08, 0, true), { pos: [x + (r() - 0.5) * 0.4, 0.62, z + (r() - 0.5) * 0.6], color: r() < 0.5 ? '#ffb0d8' : '#fff2a0', glow: 0.25 });
    }, 0.5);
    along(5, (z) => {
      rail.add(E.geo.cylinder(0.14, 0.17, 1.1, 10), { pos: [x, 0.55, z], color: '#f6f2ea' });
      rail.add(E.geo.sphere(0.18, 10, 8), { pos: [x, 1.18, z], color: '#e8b84a' });
    }, 2.5);
  }
  const railMat = propMaterial({ roughness: 0.65, metalness: 0.0, glow: 1 });
  // Unterseite: Fels mit Wurzeln (pro Segment)
  const under = new Geo();
  under.add(rockGeo(1, 2, 7, 0.2, 1.4, [4.4, 2.6, 11.5]), { pos: [0, -4.3, 0], color: '#7a6658', colorFn: (x, y) => (y > -2.2 ? '#5a8f44' : y > -4 ? '#8a7464' : '#6a5664'), flat: true, jitter: 0.05 });
  for (let i = 0; i < 6; i++) {
    const x = (r() - 0.5) * 6, z = (r() - 0.5) * 16, h = 2 + r() * 4;
    under.add(E.geo.cylinder(0.05, 0.12, h, 4), { pos: [x, -4 - h / 2, z], color: '#5a7a3a', sway: 0.15 });
  }
  const underMat = propMaterial({ roughness: 0.9 });

  // ---------------- Deko ----------------
  function treeInto(g, x, y, z, s, rr) {
    g.add(E.geo.cylinder(0.12 * s, 0.22 * s, 2.4 * s, 6), { pos: [x, y + 1.2 * s, z], color: '#7a5a48' });
    const blossom = rr() < 0.6;
    for (let i = 0; i < 4; i++) {
      g.add(E.geo.icosphere((0.9 + rr() * 0.5) * s, 1, true), {
        pos: [x + (rr() - 0.5) * 1.4 * s, y + (2.6 + rr() * 1.0) * s, z + (rr() - 0.5) * 1.4 * s],
        color: blossom ? '#ffb6d6' : '#7ccf5a', colorFn: (xx, yy) => (blossom ? (yy > y + 3 * s ? '#ffd2e6' : '#f39cc4') : (yy > y + 3 * s ? '#9be070' : '#5fae48')),
        jitter: 0.06, sway: 0.08,
      });
    }
  }
  function islandGeo(seed, R, nTrees) {
    const g = new Geo();
    const rr = rng(seed);
    // Grasdeckel + umgedrehter Felskegel
    g.add(rockGeo(R, 2, seed, 0.12, 0.9, [1, 0.28, 1]), { pos: [0, 0, 0], color: '#6cc256', colorFn: (x, y) => (y > 0.1 ? '#79ca5a' : '#8a7262'), jitter: 0.05 });
    g.add(rockGeo(R * 0.92, 2, seed + 3, 0.22, 1.1, [1, 1.5, 1]), { pos: [0, -R * 0.75, 0], color: '#8a7262', colorFn: (x, y) => (y > -R * 0.3 ? '#9a8070' : y > -R * 1.2 ? '#7c6476' : '#6a5878'), flat: true, jitter: 0.05 });
    g.add(rockGeo(R * 0.4, 1, seed + 5, 0.3, 1.2, [1, 2.2, 1]), { pos: [R * 0.1, -R * 2.0, 0], color: '#6a5878', flat: true });
    for (let i = 0; i < nTrees; i++) {
      const a = rr() * Math.PI * 2, d = rr() * R * 0.6;
      treeInto(g, Math.cos(a) * d, 0.2, Math.sin(a) * d, 0.8 + rr() * 0.7, rr);
    }
    for (let i = 0; i < 5; i++) {
      const a = rr() * Math.PI * 2, d = R * (0.5 + rr() * 0.4);
      g.add(E.geo.icosphere(0.5 + rr() * 0.4, 0, true), { pos: [Math.cos(a) * d, 0.35, Math.sin(a) * d], color: '#4f9f44', jitter: 0.1 });
    }
    // kleiner Teich + Felsen
    g.add(E.geo.disc(R * 0.18, 12), { pos: [R * 0.3, 0.32, R * 0.2], color: '#7fd8ff', glow: 0.2 });
    return g.build();
  }
  // Wasserfall ins Nichts (Shader, fließt und löst sich unten auf)
  const fallMat = new E.LitMaterial({
    color: '#ffffff', roughness: 0.2, transparent: true, depthWrite: false, side: 'double', envIntensity: 0.5,
    hooks: {
      fragmentHead: NOISE_GLSL,
      fragment: `
        float t = mod(uTime, 1000.0);
        float n = dd_fbm(vec2(vUv.x * 5.0, vUv.y * 2.5 + t * 1.3));
        float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
        float fade = smoothstep(0.0, 0.7, vUv.y);
        albedo = mix(vec3(0.55, 0.85, 1.0), vec3(1.0), smoothstep(0.4, 0.8, n));
        emissive += vec3(0.25, 0.35, 0.45) * n;
        alpha = edge * fade * (0.55 + 0.45 * n);
      `,
    },
  });
  const fallG = new Geo({ uv: true });
  fallG.add(vStrip(2.4, 30, 10), { pos: [7.9, 0.3, 0], rot: [0, Math.PI / 2, 0], color: '#ffffff' });
  // Wolkenballen
  function puffGeo(seed) {
    const g = new Geo();
    const rr = rng(seed);
    for (let i = 0; i < 7; i++) {
      const s = 2.4 + rr() * 2.6;
      g.add(E.geo.icosphere(s, 2, false), { pos: [(rr() - 0.5) * 10, rr() * 2.5, (rr() - 0.5) * 6], scale: [1, 0.7, 1], color: '#ffffff', colorFn: (x, y) => (y < 0.4 ? '#e6dcf6' : '#ffffff'), glowFn: (x, y) => 0.12 + Math.max(0, y) * 0.05 });
    }
    return g.build();
  }
  // Steinbogen mit Ranken (über der Bahn)
  const arch = new Geo();
  for (const sx of [-1, 1]) {
    arch.add(E.geo.cylinder(0.55, 0.65, 7, 12), { pos: [sx * 6.2, 3.5, 0], color: '#f4efe6' });
    arch.add(E.geo.box(1.6, 0.5, 1.6), { pos: [sx * 6.2, 0.25, 0], color: '#e8dfd2' });
  }
  arch.add(E.geo.torus(6.2, 0.45, 10, 40, Math.PI), { pos: [0, 7, 0], color: '#f4efe6' });
  for (let i = 0; i < 18; i++) {
    const a = (i / 17) * Math.PI;
    arch.add(E.geo.icosphere(0.22 + (i % 3) * 0.06, 1, true), { pos: [Math.cos(a) * 6.2, 7 + Math.sin(a) * 6.2 - 0.25, 0.42], color: i % 4 ? '#5fae48' : '#ffb6d6', jitter: 0.1, sway: 0.04 });
    arch.add(E.geo.icosphere(0.18, 1, true), { pos: [Math.cos(a + 0.09) * 6.5, 7 + Math.sin(a + 0.09) * 6.5, -0.38], color: i % 3 ? '#6cc256' : '#fff2a0', jitter: 0.1 });
  }

  const isleMat = propMaterial({ roughness: 0.85, bob: 0.9, bobSpeed: 0.45 });
  const puffMat = propMaterial({ roughness: 1.0, glow: 1.0, bob: 0.6, bobSpeed: 0.3, sheen: 0.6 });
  const archMat = propMaterial({ roughness: 0.5 });
  const side = (rr) => (rr() < 0.5 ? -1 : 1);

  return {
    track: [
      ...k.deckParts(deckMats, { thick: 0.9 }),
      { name: 'hedge', geo: rail.build(), mat: railMat, castShadow: true },
      { name: 'under', geo: under.build(), mat: underMat, receiveShadow: false },
    ],
    decor: [
      { name: 'isleBig', geo: islandGeo(11, 9, 5), mat: isleMat, spacing: 60, maxPer: 1, ahead: 330,
        companions: [{ geo: fallG.build(), mat: fallMat, renderOrder: 3 }],
        place: (rr, s, emit) => { const sd = side(rr); emit(sd * (32 + rr() * 50), -6 + rr() * 22, 0, rr() * 6.28, 0.8 + rr() * 0.6); } },
      { name: 'isleSmall', geo: islandGeo(23, 4, 2), mat: isleMat, spacing: 22, maxPer: 1,
        place: (rr, s, emit) => { const sd = side(rr); emit(sd * (12 + rr() * 30), -4 + rr() * 14, 0, rr() * 6.28, 0.7 + rr() * 0.6); } },
      { name: 'puff', geo: puffGeo(31), mat: puffMat, spacing: 18, maxPer: 1, ahead: 330,
        place: (rr, s, emit) => { const sd = side(rr); emit(sd * (14 + rr() * 70), -22 + rr() * 30, 0, rr() * 6.28, 0.8 + rr() * 1.2); } },
      { name: 'arch', geo: arch.build(), mat: archMat, spacing: 130, maxPer: 1, ahead: 330, castShadow: true, receiveShadow: true,
        place: (rr, s, emit) => emit(0, 0, 0, 0, 1) },
    ],
  };
}
