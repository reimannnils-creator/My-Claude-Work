// Zone 1 – Sonnenriff: türkise Lagune, weiße Sandstein-Viadukte, Palmeninseln, Felsbögen, Leuchttürme, Segelboote.
export const theme = {
  id: 'sunreef',
  sky: {
    zenith: '#1d63c9', mid: '#53b2ee', horizon: '#c4ecf6', midH: 0.28,
    sunDir: [24, 17], sunColor: '#fff1cf', sunSize: 0.032, sunGlow: 1.0, sunHalo: 0.8, sunInt: 1.0,
    horizonGlow: 0.18, horizonGlowCol: '#fff0c8',
    clouds: 0.5, cloudLit: '#ffffff', cloudShade: '#9fbfe2', cloudScale: 0.55, cloudSharp: 0.14, cloudSpeed: 0.012,
    ground: '#2fb8c0',
  },
  fog: { color: '#c4ecf6', near: 45, far: 300 },
  light: {
    sun: '#fff0d6', sunInt: 3.1, sunDir: [128, 54],
    hemiSky: '#bfe6ff', hemiGround: '#5cc7c4', hemiInt: 1.15,
    fill: '#9ad9ff', fillInt: 0.55, fillDir: [-35, 18],
    exposure: 1.0, env: 0.85, glowMul: 1.0,
  },
  grade: { saturation: 1.14, contrast: 1.06, tint: '#fffaf2', lift: '#000000', vignette: 0.26, ca: 0.0010 },
  bloom: { strength: 0.42, radius: 0.5, threshold: 0.95 },
  bend: { h: 0.0017, vMin: -0.0017, vMax: -0.0002, len: 380 },
  ground: { type: 'water', y: -7, colors: ['#0b74b0', '#2fd3cf', '#d9fff8', '#f3dfaa'] },
  ambient: { shape: 'dot', color: '#fff6d8', color2: '#bff8ff', count: 160, size: 0.12, vel: [0.4, 0.3, 0], yMin: -2, box: [70, 22, 220], intensity: 1.6, wobble: 0.8, opacity: 0.7 },
  backdrop: [
    { kind: 'mountains', seed: 4, top: '#7fb7d3', bottom: '#b7e0ee', h: 0.42, freq: 1.6, fog: 0.45 },
    { kind: 'islands', seed: 9, top: '#3f9a85', bottom: '#86c7b6', h: 0.4, fog: 0.22 },
  ],
  envAccents: [
    { color: '#fff3d0', intensity: 3, az: 128, el: 54, w: 18, h: 18, dist: 40 },
    { color: '#40d8d0', intensity: 0.8, az: 0, el: -25, w: 80, h: 20 },
  ],
};

export function build(k) {
  const { THREE, Geo, longBox, rockGeo, cone, curvedTrunk, frond, propMaterial, T, rng, along, SEG, HALF } = k;
  const r = rng(101);

  // ---------------- Fahrbahn-Textur: Sandsteinplatten, Türkis-Mosaik, Goldbänder ----------------
  const D = k.deckCanvases({ emissive: false });
  const { col, hgt, orm, L, Lh } = D;
  T.rect(col.g, 0, 0, col.w, col.h, '#e9dcc2');
  T.rect(hgt.g, 0, 0, 512, 512, '#000');
  T.rect(orm.g, 0, 0, 512, 512, 'rgb(255,214,0)'); // G = Rauheit 0.84, B = Metall 0
  const groutM = 0.035;
  for (let lane = 0; lane < 3; lane++) {
    const x0 = -3.6 + lane * 2.4;
    const off = (lane % 2) * 1.25;
    for (let y = -2.5 + off; y < 10; y += 2.5) {
      for (let c = 0; c < 2; c++) {
        const sx = x0 + c * 1.2 + 0.09 * (c === 0 ? 1 : 0), sw = 1.2 - 0.09;
        const fill = T.jit(r, lane === 1 ? '#efe5cf' : '#e8dabd', 0.035, 0.03, 0.01);
        k.mRect([{ g: col.g, L, fill }, { g: hgt.g, L: Lh, fill: `rgb(${200 + r() * 55 | 0},0,0)` }], sx + groutM, y + groutM, sw - groutM * 2, 2.5 - groutM * 2);
      }
    }
  }
  // Fugen-Farbe (unter den Platten bleibt Grundfarbe sichtbar → dunkler machen)
  col.g.globalCompositeOperation = 'destination-over';
  T.rect(col.g, 0, 0, col.w, col.h, '#bba98a');
  col.g.globalCompositeOperation = 'source-over';
  // Verwitterung
  T.blotch(col.g, col.w, col.h, { cell: 10, alpha: 0.22, op: 'multiply', seed: 4 });
  T.blotch(col.g, col.w, col.h, { cell: 3, alpha: 0.12, op: 'overlay', seed: 8 });
  T.grain(col.g, col.w, col.h, { alpha: 0.10, op: 'overlay', seed: 3 });
  T.speckle(col.g, col.w, col.h, 900, ['#d4c29f', '#f6efe0', '#c9b48e'], 0.5, 1.6, 21, 0.5);
  // Mosaik-Trenner (Spurgrenzen)
  const mosaic = ['#1fb5c2', '#39d0cf', '#0f93ae', '#6ce3d6', '#e7c46a'];
  for (const dx of [-1.2, 1.2]) {
    k.mRect([{ g: col.g, L, fill: '#d9a748' }, { g: hgt.g, L: Lh, fill: '#aaa' }, { g: orm.g, L: Lh, fill: 'rgb(255,90,200)' }], dx - 0.13, 0, 0.26, 10);
    for (let y = 0; y < 10; y += 0.11) {
      for (let c = 0; c < 2; c++) {
        const fill = mosaic[(r() * (r() < 0.12 ? 5 : 4)) | 0];
        k.mRect([{ g: col.g, L, fill }, { g: hgt.g, L: Lh, fill: '#fff' }, { g: orm.g, L: Lh, fill: 'rgb(255,60,0)' }], dx - 0.1 + c * 0.1 + 0.01, y + 0.01, 0.08, 0.09);
      }
    }
  }
  // Goldbänder außen + Türkis-Rauten
  for (const dx of [-3.6, 3.6]) {
    k.mRect([{ g: col.g, L, fill: '#d8a64a' }, { g: hgt.g, L: Lh, fill: '#bbb' }, { g: orm.g, L: Lh, fill: 'rgb(255,95,210)' }], dx - 0.07, 0, 0.14, 10);
    for (let y = 0.625; y < 10; y += 1.25) {
      for (const lay of [{ g: col.g, L, fill: '#2cc6c9' }, { g: orm.g, L: Lh, fill: 'rgb(255,50,0)' }]) {
        const { g, L: LL } = lay;
        g.fillStyle = lay.fill;
        for (const off of [0, -10, 10]) {
          const cx = LL.X(dx), cy = LL.Y(y + off), rx = LL.pxW(0.13), ry = LL.pxH(0.2);
          g.beginPath(); g.moveTo(cx, cy - ry); g.lineTo(cx + rx, cy); g.lineTo(cx, cy + ry); g.lineTo(cx - rx, cy); g.closePath(); g.fill();
        }
      }
    }
  }
  // Randsteine (Bordsteine)
  for (const sgn of [-1, 1]) {
    const x0 = sgn < 0 ? -4.2 : 3.67;
    for (let y = 0; y < 10; y += 1.0) {
      k.mRect([{ g: col.g, L, fill: T.jit(r, '#d6c39c', 0.03) }, { g: hgt.g, L: Lh, fill: '#ddd' }], x0 + 0.03, y + 0.03, 0.5, 0.94);
    }
  }
  hgt.g.filter = 'blur(1.2px)'; hgt.g.drawImage(hgt.c, 0, 0); hgt.g.filter = 'none';
  T.grain(hgt.g, 512, 512, { alpha: 0.18, op: 'overlay', seed: 5 });

  // Seiten: Quadermauerwerk mit Türkis-Fliesenfries oben
  const S = k.sideCanvases();
  T.rect(S.col.g, 0, 0, 512, 256, '#cdbb98');
  T.rect(S.hgt.g, 0, 0, 512, 256, '#000');
  for (let row = 0; row < 5; row++) {
    const y = 56 + row * 40;
    const off = (row % 2) * 32;
    for (let x = -64 + off; x < 512; x += 64) {
      const f = T.jit(r, '#ddcca8', 0.05, 0.03);
      S.col.g.fillStyle = f; S.col.g.fillRect(x + 2, y + 2, 60, 36);
      S.hgt.g.fillStyle = '#fff'; S.hgt.g.fillRect(x + 2, y + 2, 60, 36);
    }
  }
  // Fries
  T.rect(S.col.g, 0, 0, 512, 52, '#e9dcc2');
  for (let x = 0; x < 512; x += 16) { S.col.g.fillStyle = (x / 16) % 2 ? '#1ab1c0' : '#3fd2cc'; S.col.g.fillRect(x + 1, 14, 14, 24); }
  T.rect(S.col.g, 0, 10, 512, 3, '#d8a64a'); T.rect(S.col.g, 0, 39, 512, 3, '#d8a64a');
  T.blotch(S.col.g, 512, 256, { cell: 6, alpha: 0.25, op: 'multiply', seed: 12 });
  S.hgt.g.filter = 'blur(1px)'; S.hgt.g.drawImage(S.hgt.c, 0, 0); S.hgt.g.filter = 'none';

  const deckMats = k.deckMaterials({ ...D, normalStrength: 2.2, normalScale: 0.9, side: { ...S, roughness: 0.85 } });
  const deckGeo = k.deckGeometry({ thick: 1.4, sideTexLen: 10 });

  // ---------------- Geländer: Sandstein-Brüstung mit Laternen ----------------
  const stone = '#e6d6b6', stone2 = '#d3bf98';
  const rail = new Geo();
  for (const sx of [-1, 1]) {
    const x = sx * (HALF + 0.27);
    rail.add(longBox(0.48, 0.42, SEG, 2), { pos: [x, 0.21, 0], color: stone2, jitter: 0.02 });
    rail.add(longBox(0.62, 0.11, SEG, 2), { pos: [x, 0.47, 0], color: stone, jitter: 0.02 });
    rail.add(longBox(0.2, 0.36, SEG, 2), { pos: [sx * (HALF + 0.05), -0.32, 0], color: '#1fb6c3' }); // Fliesenband außen (Gesims)
    rail.add(longBox(0.75, 0.16, SEG, 2), { pos: [sx * (HALF + 0.2), -0.08, 0], color: stone });
    along(5, (z) => {
      rail.add(new THREE.BoxGeometry(0.7, 0.85, 0.7), { pos: [x, 0.43, z], color: stone, jitter: 0.03 });
      rail.add(new THREE.BoxGeometry(0.8, 0.1, 0.8), { pos: [x, 0.9, z], color: stone2 });
    });
    along(10, (z) => {
      rail.add(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 6), { pos: [x, 1.2, z], color: '#8a6a3a' });
      rail.add(new THREE.CylinderGeometry(0.17, 0.2, 0.34, 6), { pos: [x, 1.55, z], color: '#ffd98a', glow: 2.4 });
      rail.add(new THREE.ConeGeometry(0.24, 0.22, 6), { pos: [x, 1.83, z], color: '#1a9fb0' });
    }, 2.5);
  }
  const railMat = propMaterial({ roughness: 0.8 });

  // ---------------- Viadukt-Bögen ----------------
  const shape = new THREE.Shape();
  const top = -1.4, bot = -15, spring = -9.5, crown = -3.4, pier = 1.6, half = SEG / 2;
  shape.moveTo(-half, top);
  for (let z = -half + 2; z < half; z += 2) shape.lineTo(z, top);
  shape.lineTo(half, top);
  shape.lineTo(half, crown);
  const span = half - pier, rise = crown - spring;
  for (let i = 1; i <= 14; i++) { const t = (i / 14) * Math.PI / 2; shape.lineTo(half - span * Math.sin(t), spring + rise * Math.cos(t)); }
  shape.lineTo(pier, bot); shape.lineTo(-pier, bot); shape.lineTo(-pier, spring);
  for (let i = 1; i <= 14; i++) { const t = (1 - i / 14) * Math.PI / 2; shape.lineTo(-half + span * Math.sin(t), spring + rise * Math.cos(t)); }
  shape.lineTo(-half, top);
  const arcGeo = new THREE.ExtrudeGeometry(shape, { depth: 6.6, bevelEnabled: false, curveSegments: 4 });
  arcGeo.rotateY(Math.PI / 2);
  arcGeo.translate(-3.3, 0, 0);
  const sup = new Geo();
  sup.add(arcGeo, { color: '#dccaa6', colorFn: (x, y) => (y < -6.6 ? '#9fa58f' : y < -6 ? '#c4b28c' : '#dccaa6'), jitter: 0.02 });
  // Pfeiler-Vorsprung (Wellenbrecher)
  sup.add(new THREE.CylinderGeometry(2.1, 2.5, 9, 6, 1), { pos: [0, -10, 0], color: '#cbb994', colorFn: (x, y) => (y < -6.7 ? '#8f9a86' : '#cbb994'), flat: true });
  sup.add(new THREE.CylinderGeometry(2.3, 2.3, 0.35, 6), { pos: [0, -5.3, 0], color: '#e6d6b6', flat: true });
  const supMat = propMaterial({ roughness: 0.88 });

  // ---------------- Deko ----------------
  const WATER = -7;
  const sand = '#f1dca8', wetSand = '#c9b07a';
  function palmInto(g, px, pz, h, bend, rot, seed) {
    const { geo: trunk, top } = curvedTrunk(h, bend, 0.32, 0.18, 9, 7);
    trunk.rotateY(rot);
    trunk.translate(px, 0, pz);
    g.add(trunk, { color: '#9a7046', colorFn: (x, y) => (Math.floor(y * 2.2) % 2 ? '#8d6440' : '#a97d50'), swayFn: (x, y) => Math.pow(y / h, 2) * 0.25 });
    const tx = px + Math.cos(rot) * top.x, tz = pz - Math.sin(rot) * top.x;
    const nF = 8;
    for (let i = 0; i < nF; i++) {
      const a = (i / nF) * Math.PI * 2 + seed;
      const fr = frond(2.6 + (i % 3) * 0.35, 0.55, 1.1 + (i % 2) * 0.4, 6);
      fr.rotateZ(0.25 - (i % 2) * 0.2);
      fr.rotateY(a);
      fr.translate(tx, top.y, tz);
      g.add(fr, { color: i % 2 ? '#2f9a3f' : '#3fb24a', colorFn: (x, y, z) => (Math.hypot(x - tx, z - tz) > 1.8 ? '#58c24f' : '#2c8c3d'), swayFn: (x, y, z) => 0.18 + Math.hypot(x - tx, z - tz) * 0.12 });
    }
    // Kokosnüsse
    for (let i = 0; i < 3; i++) g.add(new THREE.SphereGeometry(0.16, 6, 4), { pos: [tx + Math.cos(i * 2.1) * 0.25, top.y - 0.25, tz + Math.sin(i * 2.1) * 0.25], color: '#5a3e22', sway: 0.25 });
  }
  function islet(g, rad, nPalms, seed) {
    const rr = rng(seed);
    g.add(rockGeo(rad, 2, seed, 0.12, 0.8, [1, 0.22, 1]), { pos: [0, 0.2, 0], color: sand, colorFn: (x, y) => (y < 0.15 ? wetSand : y < 0.45 ? '#e9d29a' : sand), jitter: 0.03 });
    g.add(rockGeo(rad * 0.55, 1, seed + 1, 0.2, 1.1, [1, 0.35, 1]), { pos: [rad * 0.2, 0.55, -rad * 0.1], color: '#6fae4c', colorFn: (x, y) => (y < 0.75 ? '#9bbf5c' : '#5fa648'), jitter: 0.05 });
    for (let i = 0; i < nPalms; i++) {
      const a = rr() * Math.PI * 2, d = rr() * rad * 0.4;
      palmInto(g, Math.cos(a) * d, Math.sin(a) * d, 6.5 + rr() * 3.5, 1.2 + rr() * 1.8, rr() * Math.PI * 2, rr() * 6);
    }
    for (let i = 0; i < 4; i++) {
      const a = rr() * Math.PI * 2, d = rad * (0.6 + rr() * 0.4);
      g.add(rockGeo(0.5 + rr() * 0.7, 0, seed + 10 + i, 0.25), { pos: [Math.cos(a) * d, 0.1, Math.sin(a) * d], color: '#b9a586', flat: true, jitter: 0.05 });
    }
    for (let i = 0; i < 5; i++) {
      const a = rr() * Math.PI * 2, d = rad * rr() * 0.6;
      g.add(new THREE.IcosahedronGeometry(0.45 + rr() * 0.4, 0), { pos: [Math.cos(a) * d, 0.75, Math.sin(a) * d], scale: [1, 0.7, 1], color: '#3d9b46', jitter: 0.08, sway: 0.05 });
    }
  }
  const isleA = new Geo(); islet(isleA, 5.5, 3, 7);
  const isleB = new Geo(); islet(isleB, 3.2, 1, 19);

  // Felsbogen (Sandstein)
  const archG = new Geo();
  {
    const arcR = 7, n = 9;
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * Math.PI;
      const x = Math.cos(t) * arcR, y = Math.sin(t) * arcR * 1.15;
      const s = 2.3 + (i === 0 || i === n ? 1.1 : 0) - Math.sin(t) * 0.5;
      archG.add(rockGeo(s, 1, 30 + i, 0.25, 1.2, [1, 0.9, 0.9]), {
        pos: [x, y, 0], color: '#e2c79c',
        colorFn: (xx, yy) => (yy < 0.5 ? '#9a9a84' : yy < 3 ? '#d6b386' : yy > arcR * 1.1 ? '#86b45a' : (Math.floor(yy * 1.3) % 2 ? '#e6cca2' : '#d9b98c')), jitter: 0.04, flat: true,
      });
    }
    for (let i = 0; i < 4; i++) archG.add(rockGeo(2 + i * 0.5, 1, 50 + i, 0.3), { pos: [arcR + 2 + i * 1.5, 0, (i - 1.5) * 2], color: '#d4b385', flat: true, jitter: 0.05 });
    for (let i = 0; i < 6; i++) archG.add(new THREE.IcosahedronGeometry(0.9, 0), { pos: [-2 + i * 0.9, arcR * 1.15 + 1.6, (i % 2) - 0.5], color: '#4fa04a', jitter: 0.1 });
  }

  // Leuchtturm
  const lhG = new Geo();
  lhG.add(rockGeo(4.2, 1, 61, 0.25, 1, [1, 0.5, 1]), { pos: [0, 0.4, 0], color: '#bda88a', colorFn: (x, y) => (y < 0.4 ? '#8c8f7c' : '#c4ad8a'), flat: true });
  lhG.add(new THREE.CylinderGeometry(1.05, 1.5, 11, 14, 11), { pos: [0, 7, 0], color: '#fbf6ee', colorFn: (x, y) => (Math.floor((y - 1.5) / 1.6) % 2 ? '#1aa9bb' : '#fbf6ee') });
  lhG.add(new THREE.CylinderGeometry(1.5, 1.5, 0.3, 14), { pos: [0, 12.6, 0], color: '#2b3a4a' });
  lhG.add(new THREE.CylinderGeometry(0.75, 0.75, 1.3, 10), { pos: [0, 13.4, 0], color: '#fff3c0', glow: 3.5 });
  lhG.add(new THREE.ConeGeometry(1.1, 1.3, 10), { pos: [0, 14.7, 0], color: '#e0553a' });
  lhG.add(new THREE.BoxGeometry(2.2, 1.6, 2.4), { pos: [2.2, 2.2, 0.5], color: '#f4ece0' });
  lhG.add(new THREE.ConeGeometry(1.8, 1.0, 4), { pos: [2.2, 3.5, 0.5], rot: [0, Math.PI / 4, 0], color: '#e0553a', flat: true });

  // Segelboot
  const boatG = new Geo();
  {
    const hull = new THREE.CylinderGeometry(0.9, 0.55, 4.2, 8, 1, false, 0, Math.PI);
    hull.rotateZ(Math.PI / 2); hull.rotateX(Math.PI / 2); hull.rotateY(Math.PI / 2);
    boatG.add(hull, { pos: [0, 0.6, 0], scale: [1, 1, 1], color: '#ffffff', colorFn: (x, y) => (y > 0.4 ? '#ffffff' : '#e85c3f'), flat: true });
    boatG.add(new THREE.BoxGeometry(1.5, 0.12, 3.8), { pos: [0, 0.6, 0], color: '#b58a5a' });
    boatG.add(new THREE.CylinderGeometry(0.06, 0.07, 5.5, 5), { pos: [0, 3.3, 0.3], color: '#7a5a3a' });
    const sail = new THREE.BufferGeometry();
    sail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.9, 0.35, 0, 5.8, 0.35, 0, 0.9, -1.9, 0, 0.9, 0.35, 0, 0.9, -1.9, 0, 5.8, 0.35], 3));
    sail.computeVertexNormals();
    boatG.add(sail, { color: '#fffaf0' });
    const jib = new THREE.BufferGeometry();
    jib.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.9, 0.5, 0, 0.9, 2.0, 0, 5.2, 0.4, 0, 0.9, 0.5, 0, 5.2, 0.4, 0, 0.9, 2.0], 3));
    jib.computeVertexNormals();
    boatG.add(jib, { color: '#22b8c4' });
  }

  // Felsnadeln (fern)
  const stackG = new Geo();
  for (let i = 0; i < 3; i++) {
    const h = 9 + i * 5;
    stackG.add(rockGeo(2.4 - i * 0.4, 1, 70 + i, 0.22, 0.9, [1, h / 4, 1]), {
      pos: [i * 2.8 - 2.8, h * 0.45, (i % 2) * 2], color: '#d9bf92',
      colorFn: (x, y) => (y < 0.6 ? '#8e957f' : y > h * 0.82 ? '#5ea24c' : (Math.floor(y * 0.9) % 2 ? '#dcc297' : '#ceb084')), flat: true,
    });
  }

  // Bojen nahe der Bahn
  const buoyG = new Geo();
  buoyG.add(new THREE.CylinderGeometry(0.45, 0.6, 1.0, 8), { pos: [0, 0.3, 0], color: '#e8503a', colorFn: (x, y) => (y > 0.45 ? '#ffffff' : '#e8503a') });
  buoyG.add(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 5), { pos: [0, 1.4, 0], color: '#444' });
  buoyG.add(new THREE.SphereGeometry(0.18, 8, 6), { pos: [0, 2.05, 0], color: '#ffe08a', glow: 3 });

  const propMat = propMaterial({ roughness: 0.82 });
  const swayMat = propMaterial({ roughness: 0.75 });
  const bobMat = propMaterial({ roughness: 0.6, bob: 0.22, bobSpeed: 1.1 });
  const glossMat = propMaterial({ roughness: 0.35, metalness: 0.0 });
  const side = (r) => (r() < 0.5 ? -1 : 1);

  return {
    track: [
      { name: 'deck', geo: deckGeo, mat: deckMats, receiveShadow: true },
      { name: 'rail', geo: rail.build(), mat: railMat, castShadow: true, receiveShadow: true },
      { name: 'arches', geo: sup.build(), mat: supMat, receiveShadow: false },
    ],
    decor: [
      { name: 'isleA', geo: isleA.build(), mat: swayMat, spacing: 34, maxPer: 1,
        place: (r, s, emit) => { const sd = side(r); emit(sd * (16 + r() * 55), WATER, 0, r() * 6.28, 0.8 + r() * 0.6); } },
      { name: 'isleB', geo: isleB.build(), mat: swayMat, spacing: 26, maxPer: 1,
        place: (r, s, emit) => { const sd = side(r); emit(sd * (11 + r() * 30), WATER, 0, r() * 6.28, 0.8 + r() * 0.5); } },
      { name: 'arch', geo: archG.build(), mat: propMat, spacing: 150, maxPer: 1, ahead: 340,
        place: (r, s, emit) => { const sd = side(r); emit(sd * (42 + r() * 50), WATER - 0.5, 0, (r() - 0.5) * 1.2 + (sd < 0 ? 0.3 : -0.3), 1.0 + r() * 0.7); } },
      { name: 'lighthouse', geo: lhG.build(), mat: glossMat, spacing: 300, maxPer: 1, ahead: 340,
        place: (r, s, emit) => { const sd = side(r); emit(sd * (30 + r() * 30), WATER, 0, r() * 6.28, 1.1); } },
      { name: 'boat', geo: boatG.build(), mat: bobMat, spacing: 40, maxPer: 1,
        colors: ['#ffffff', '#fff0e0', '#e8fbff'],
        place: (r, s, emit) => { const sd = side(r); emit(sd * (16 + r() * 60), WATER, 0, r() * 6.28, 0.9 + r() * 0.4); } },
      { name: 'stacks', geo: stackG.build(), mat: propMat, spacing: 70, maxPer: 2, ahead: 340,
        place: (r, s, emit) => { emit(-(70 + r() * 80), WATER, 0, r() * 6.28, 1 + r() * 1.2); if (r() < 0.7) emit(70 + r() * 80, WATER, 20, r() * 6.28, 1 + r() * 1.2); } },
      { name: 'buoy', geo: buoyG.build(), mat: bobMat, spacing: 36, maxPer: 2,
        place: (r, s, emit) => { emit(-(8 + r() * 3), WATER, 0, 0, 1); emit(8 + r() * 3, WATER, 18, 0, 1); } },
    ],
  };
}
