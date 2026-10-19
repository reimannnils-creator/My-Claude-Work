// Levelgenerator – Raumformen: Umriss (Polarfunktion) + Innenausbau.
// lichtung (naturbelassen, Hügel, Pfad) · hoehle (wilder Umriss, Felssäulen, Pfützen) · platz (Achteck, Pflasterringe, Mittelstück)
// terrasse (erhöhte Ebenen mit Treppen und Brüstung) · arena (Kreis, Ringpflaster, Säulenkranz, Sitzstufen) · hof (Innenhof mit Zinnenmauern,
// Torpfosten, Ecktürmen) · halle (Ruinenhalle mit Säulengängen, Balken) · teich (Teich/See mit Steg und Ufer).
// Die Mitte und die Bahnen zu den Ausgängen bleiben immer eben und frei (keep & 1).

function lgPick(r, w) { const ks = Object.keys(w).filter((k) => w[k] > 0); if (!ks.length) return null; return r.weighted(ks, (k) => w[k]); }
// Winkelabstand zum nächsten Ausgang
function lgExitGap(ro, a) { let m = 9; for (const ex of ro.exits) m = Math.min(m, Math.abs(angDiff(a, ex.a))); return m; }
// Größte Lücke zwischen den Ausgängen: { a: Mitte, half: halbe Breite }
function lgBiggestGap(ro) {
  if (!ro.exits.length) return { a: 0, half: Math.PI };
  const as = ro.exits.map((e) => ((e.a % TAU) + TAU) % TAU).sort((a, b) => a - b);
  let best = { a: as[0] + Math.PI, half: Math.PI };
  if (as.length > 1) {
    best = { a: 0, half: -1 };
    for (let i = 0; i < as.length; i++) { const a0 = as[i], a1 = i + 1 < as.length ? as[i + 1] : as[0] + TAU, g = a1 - a0; if (g / 2 > best.half) best = { a: a0 + g / 2, half: g / 2 }; }
  }
  return best;
}
// Über alle Zellen eines Raums laufen: fn(k, x, z, d, a)
function lgEachCell(C, ro, fn, pad = 1.35) {
  const { W, D, region } = C, R = ro.r * pad + 1;
  const x0 = Math.max(0, Math.floor(ro.x - R)), x1 = Math.min(W - 1, Math.ceil(ro.x + R)), z0 = Math.max(0, Math.floor(ro.z - R)), z1 = Math.min(D - 1, Math.ceil(ro.z + R));
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const k = z * W + x; if (region[k] !== ro.id) continue;
    const dx = x + 0.5 - ro.x, dz = z + 0.5 - ro.z;
    fn(k, x, z, Math.hypot(dx, dz), Math.atan2(dz, dx));
  }
}
// Flüssigkeit in eine Bodenzelle setzen (abgesenkt, watbar; Eis bleibt eben)
function lgSetLiquid(C, k, kind) {
  if (C.floor[k] < 0 || (C.keep[k] & 4)) return;
  if (kind === 'eis') { C.surf[k] = B.ICE; C.keep[k] |= 4; return; }
  C.floor[k] -= 1; C.liq[k] = kind === 'lava' ? B.LAVA : B.WATER; C.keep[k] |= 4;
  C.region[k] = -2; C.isCorr[k] = 0; C.surf[k] = kind === 'lava' ? B.DARK : (C.bio.id === 'moorgrund' ? B.MUD : C.bio.under);
}
function lgShoreBlock(C, kind) { return kind === 'lava' ? (C.bio.id === 'riss' ? B.DARK : B.ASH) : kind === 'eis' ? B.SNOW : C.bio.id === 'moorgrund' ? B.MUD : C.bio.cave ? B.STONE : C.bio.id === 'prismawelt' ? B.PRISMSTONE : B.SAND; }
function lgPondKind(C) { const s = C.st; if (s.pond) return s.pond; if (s.river) return s.river.kind; return C.bio.liquid === B.LAVA ? 'lava' : C.bio.liquid === B.ICE ? 'eis' : 'wasser'; }
// Kleiner Tümpel (Lichtung/Höhle)
function lgPuddle(C, ro, cx, cz, rad, kind) {
  const { W, D, keep, region, nseed } = C;
  const cells = [];
  for (let z = Math.floor(cz - rad - 1); z <= cz + rad + 1; z++) for (let x = Math.floor(cx - rad - 1); x <= cx + rad + 1; x++) {
    if (x < 1 || z < 1 || x >= W - 1 || z >= D - 1) continue;
    const k = z * W + x; if (region[k] !== ro.id || keep[k]) continue;
    if (Math.hypot(x + 0.5 - cx, z + 0.5 - cz) > rad * (0.75 + 0.5 * valueNoise2(x * 0.5, z * 0.5, nseed + 17))) continue;
    cells.push(k);
  }
  if (cells.length < 4) return;
  const sh = lgShoreBlock(C, kind);
  for (const k of cells) { const x = k % W, z = (k / W) | 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (z + dz) * W + x + dx; if (region[j] === ro.id && !(keep[j] & 4) && !C.surf[j]) C.surf[j] = sh; } }
  for (const k of cells) lgSetLiquid(C, k, kind);
  C.pools.push({ x: cx, z: cz, r: rad, lava: kind === 'lava' });
  if (kind === 'lava') C.lights.push([cx, C.floor[cells[0]] + 1.2, cz, 7, 2.0, 0.8, 0.3]);
}
// freie Randposition im Raum (zwischen den Ausgängen)
function lgEdgeSlot(C, ro, dmin, dmax, gapMin = 0.55) {
  for (let t = 0; t < 30; t++) {
    const a = C.r.range(0, TAU); if (lgExitGap(ro, a) < gapMin + 1.6 / ro.r) continue;
    const d = ro.r * lgEdge(ro, a) * C.r.range(dmin, dmax);
    return [ro.x + Math.cos(a) * d, ro.z + Math.sin(a) * d, a];
  }
  return null;
}
function lgCellFree(C, x, z, ro, rad = 0) {
  const { W, D } = C;
  for (let dz = -Math.ceil(rad); dz <= Math.ceil(rad); dz++) for (let dx = -Math.ceil(rad); dx <= Math.ceil(rad); dx++) {
    if (dx * dx + dz * dz > rad * rad + 0.6) continue;
    const xx = Math.floor(x) + dx, zz = Math.floor(z) + dz; if (xx < 1 || zz < 1 || xx >= W - 1 || zz >= D - 1) return false;
    const k = zz * W + xx; if (C.floor[k] < 0 || C.keep[k] || (ro && C.region[k] !== ro.id)) return false;
  }
  return true;
}

// Zuordnung der Formen
function lgAssignForms(C) {
  const { r, st, spec } = C;
  let prev = null;
  for (const ro of C.rooms) {
    let f;
    if (ro.kind === 'start') f = st.startForm;
    else if (ro.kind === 'end') f = spec.boss || spec.arena ? st.bossForm : r.pick(st.endForm);
    else if (ro.kind === 'side') f = lgPick(r, st.sideForms);
    else { for (let t = 0; t < 4; t++) { f = lgPick(r, st.forms); if (f !== prev) break; } }
    ro.form = LG_FORMS[f] ? f : 'lichtung'; prev = ro.form;
  }
}

const LG_FORMS = {
  lichtung: {
    edge: (C, ro, a) => 0.84 + 0.32 * valueNoise2(Math.cos(a) * 2 + ro.id * 7, Math.sin(a) * 2, C.nseed),
    build(C, ro) {
      const { nseed, floor, keep, surf } = C;
      // sanfte Hügel am Rand
      lgEachCell(C, ro, (k, x, z, d) => {
        if (keep[k] || d < ro.r * 0.45) return;
        const n = fbm2(x * 0.13, z * 0.13, nseed + 9, 3);
        if (n > 0.6) { floor[k] = ro.h + 1; if (n > 0.66) surf[k] = C.st.ground2; }
      });
      lgTrail(C, ro);
      const pk = lgPondKind(C);
      if (ro.kind !== 'start' && C.r.chance(0.25 + C.st.extraPools)) { const s = lgEdgeSlot(C, ro, 0.5, 0.65); if (s) lgPuddle(C, ro, s[0], s[1], C.r.range(1.6, 2.6), pk); }
    },
  },
  hoehle: {
    edge: (C, ro, a) => 0.76 + 0.3 * valueNoise2(Math.cos(a) * 1.6 + ro.id * 5, Math.sin(a) * 1.6, C.nseed + 1) + 0.16 * valueNoise2(Math.cos(a) * 4 + ro.id * 3, Math.sin(a) * 4, C.nseed + 2),
    build(C, ro) {
      const { nseed, floor, keep, r } = C;
      lgEachCell(C, ro, (k, x, z, d) => {
        if (keep[k] || d < ro.r * 0.35) return;
        const n = fbm2(x * 0.15, z * 0.15, nseed + 13, 3);
        if (n > 0.62) floor[k] = ro.h + 1;
      });
      lgTrail(C, ro);
      // Pfützen in Senken
      if (ro.kind !== 'start' && r.chance(0.55)) { const s = lgEdgeSlot(C, ro, 0.45, 0.7); if (s) lgPuddle(C, ro, s[0], s[1], r.range(1.5, 2.6), lgPondKind(C) === 'lava' ? 'lava' : 'wasser'); }
      // Felssäulen (Tropfsteinsäulen) – vom Boden bis weit hinauf
      const n = ro.r > 8.5 ? r.int(1, 3) : r.int(0, 1);
      for (let i = 0; i < n; i++) {
        const s = lgEdgeSlot(C, ro, 0.42, 0.72, 0.5); if (!s) continue;
        const rad = r.range(0.9, 1.7);
        if (!lgCellFree(C, s[0], s[1], ro, rad + 0.6)) continue;
        lgReserve(C, s[0], s[1], rad + 0.4);
        C.jobs.push({ tag: 'felssaeule', fn: () => lgRockColumn(C, s[0], s[1], rad, ro.h, ro.h + (C.st.cave ? r.int(9, 14) : r.int(4, 7))) });
      }
    },
  },
  platz: {
    init: (C, ro) => { ro.rot = C.r.range(0, TAU / 8); },
    edge: (C, ro, a) => { const s = TAU / 8, aa = ((a - ro.rot) % s + s) % s - s / 2; return 0.97 * Math.cos(Math.PI / 8) / Math.cos(aa); },
    build(C, ro) {
      const { surf, keep, r } = C, M = C.st.mat;
      lgEachCell(C, ro, (k, x, z, d, a) => {
        const e = ro.r * lgEdge(ro, a), rel = d / e;
        if (rel > 0.94) return;
        const spoke = Math.abs(((a - ro.rot + TAU / 16) % (TAU / 8) + TAU) % (TAU / 8) - TAU / 16) * d < 0.55;
        surf[k] = rel > 0.84 ? M.trim : rel < 0.2 ? M.pave[1] : rel < 0.27 ? M.trim : (spoke || Math.abs(rel - 0.6) < 0.05) ? M.pave[1] : M.pave[0];
      });
      // Mittelstück
      if ((ro.kind === 'room' || ro.kind === 'side')) {
        const big = ro.r >= 10 && r.chance(0.6);
        lgReserve(C, ro.x, ro.z, big ? 2.6 : 1.6, true);
        C.jobs.push({ tag: 'mitte', fn: () => (big ? LG_MARKS.brunnen.build(C, ro, ro.x, ro.z, 0, { big: true }) : LG_MARKS[r.pick(['sockel', 'brunnen', 'obelisk'])].build(C, ro, ro.x, ro.z, 0, { small: true })) });
      }
      // Laternen-/Säulenkranz
      const n = Math.max(4, Math.round(ro.r * 0.7)), ph = r.range(0, TAU), kind = r.chance(0.5) ? 'laterne' : 'saeule';
      for (let i = 0; i < n; i++) {
        const a = ph + i / n * TAU; const d = ro.r * lgEdge(ro, a) * 0.74, x = ro.x + Math.cos(a) * d, z = ro.z + Math.sin(a) * d;
        if (!lgCellFree(C, x, z, ro, 0.5)) continue;
        lgReserve(C, x, z, 0.5);
        C.jobs.push({ tag: 'kranz', fn: () => (kind === 'laterne' ? LG_MARKS.laterne.build(C, ro, x, z, a, { stone: true }) : lgPillar(C, Math.floor(x), Math.floor(z), C.floor[Math.floor(z) * C.W + Math.floor(x)], r.chance(0.25) ? r.int(1, 2) : r.int(3, 4), M.pillar, M.cap)) });
      }
    },
  },
  terrasse: {
    edge: (C, ro, a) => 0.94 + 0.14 * valueNoise2(Math.cos(a) * 2 + ro.id * 3, Math.sin(a) * 2, C.nseed + 4),
    build(C, ro) {
      const { floor, keep, surf, faceB, faceY, r, W } = C, M = C.st.mat;
      const g = lgBiggestGap(ro);
      const half = Math.min(g.half - 0.5 - 2 / ro.r, 1.3);
      if (half < 0.35) { LG_FORMS.lichtung.build(C, ro); return; }
      const s1 = ro.r * 0.42, rise1 = r.chance(0.6) ? 2 : 3, two = ro.r >= 8.5 && r.chance(0.65);
      const s2 = ro.r * 0.7, half2 = half * 0.62, rise2 = 2;
      const ca = Math.cos(g.a), sa = Math.sin(g.a);
      const lane = (x, z) => { const px = x + 0.5 - ro.x, pz = z + 0.5 - ro.z; return { t: px * ca + pz * sa, v: -px * sa + pz * ca }; };
      // Stufenbahn: bei zweiter Ebene seitlich versetzt
      const vOff2 = (r.chance(0.5) ? 1 : -1) * Math.min(ro.r * 0.32, s2 * Math.tan(half2) * 0.6);
      ro.terrace = { a: g.a, half, s1, s2: two ? s2 : 0, half2, top: ro.h + rise1 + (two ? rise2 : 0) };
      lgEachCell(C, ro, (k, x, z, d, a) => {
        if (keep[k] & 1) return;
        const da = Math.abs(angDiff(a, g.a));
        const { t, v } = lane(x, z);
        let hh = ro.h;
        if (da < half && d > s1) hh = ro.h + rise1;
        if (two && da < half2 && d > s2) hh = ro.h + rise1 + rise2;
        // Treppe 1 (Mitte), Treppe 2 (versetzt)
        if (Math.abs(v) < 1.6 && t > s1 - rise1 && t <= s1 + 0.5 && da < half) hh = ro.h + clamp(Math.floor(t - (s1 - rise1)) + 1, 1, rise1);
        if (two && Math.abs(v - vOff2) < 1.6 && t > s2 - rise2 && t <= s2 + 0.5 && da < half2) hh = ro.h + rise1 + clamp(Math.floor(t - (s2 - rise2)) + 1, 1, rise2);
        if (hh !== ro.h) {
          floor[k] = hh;
          faceB[k] = M.wall; faceY[k] = ro.h - 1;
          const stair = (Math.abs(v) < 1.6 && t <= s1 + 0.5) || (two && Math.abs(v - vOff2) < 1.6 && t <= s2 + 0.5 && t > s2 - rise2);
          surf[k] = stair ? M.stair : (hh === ro.h + rise1 + rise2 && two) ? M.pave[0] : (fbm2(x * 0.2, z * 0.2, C.nseed + 5, 2) > 0.55 ? C.st.ground2 : 0);
          if (stair) keep[k] |= 1;
        }
      });
      // Brüstung (Zinnen) an der Oberkante jeder Ebene
      C.jobs.push({ tag: 'bruestung', fn: () => {
        lgEachCell(C, ro, (k, x, z) => {
          if (keep[k] & 1) return;
          const h = floor[k]; if (h <= ro.h) return;
          let edge = false;
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = k + dx + dz * W; if (floor[j] >= 0 && floor[j] < h - 1 && !(keep[j] & 1)) edge = true; if (floor[j] >= 0 && floor[j] < h - 1 && (keep[j] & 1) && C.region[j] === ro.id) edge = true; }
          if (!edge) return;
          lgPut(C, x, h, z, (x + z) % 2 ? M.trim : M.wall);
          if ((x + z) % 2 === 0 && (x * 7 + z * 3) % 5 !== 0) lgPut(C, x, h + 1, z, M.trim);
          keep[k] |= 2;
        });
      } });
      lgTrail(C, ro);
      // Auf der obersten Ebene: Landmarke
      const top = ro.terrace;
      const ta = g.a + r.range(-0.3, 0.3) * top.half, td = (two ? (s2 + ro.r * 0.95) / 2 : (s1 + ro.r * 0.92) / 2) + 0.5;
      const tx = ro.x + Math.cos(ta) * td, tz = ro.z + Math.sin(ta) * td;
      ro.topSlot = [tx, tz, ta];
    },
  },
  arena: {
    edge: () => 1,
    build(C, ro) {
      const { surf, r } = C, M = C.st.mat;
      lgEachCell(C, ro, (k, x, z, d, a) => {
        const rel = d / ro.r;
        const spoke = Math.abs(((a + 0.2) % (TAU / 8) + TAU) % (TAU / 8) - TAU / 16) * d < 0.55 && rel > 0.3;
        surf[k] = rel < 0.22 ? M.pave[0] : rel < 0.3 ? M.trim : rel > 0.86 ? M.trim : spoke ? M.trim : (Math.floor(d / 2.6) % 2 ? M.pave[1] : M.pave[0]);
      });
      // Säulenkranz mit Kohlebecken
      const big = ro.r >= 12, n = Math.max(6, Math.round(TAU * ro.r * 0.86 / (big ? 6 : 5))), ph = r.range(0, TAU);
      for (let i = 0; i < n; i++) {
        const a = ph + i / n * TAU, d = ro.r * 0.84, x = ro.x + Math.cos(a) * d, z = ro.z + Math.sin(a) * d;
        if (lgExitGap(ro, a) < (4 / ro.r)) continue;
        if (!lgCellFree(C, x, z, ro, big ? 1.1 : 0.6)) continue;
        lgReserve(C, x, z, big ? 1.1 : 0.6);
        const fire = i % 2 === 1 || C.st.lights === 'feuer';
        C.jobs.push({ tag: 'arenasaeule', fn: () => {
          const xx = Math.floor(x), zz = Math.floor(z), fh = C.floor[zz * C.W + xx];
          if (fire && i % 2 === 1) { lgBrazier(C, x, z, fh); return; }
          const broken = r.chance(0.25);
          if (big) { for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) lgPillar(C, xx + dx, zz + dz, fh, broken ? r.int(2, 4) : 6, M.pillar, broken ? 0 : M.cap); }
          else lgPillar(C, xx, zz, fh, broken ? r.int(2, 3) : r.int(5, 6), M.pillar, broken ? 0 : M.cap);
        } });
      }
    },
  },
  hof: {
    init: (C, ro) => { ro.rot = 0; },
    edge: (C, ro, a) => { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), p = 8; return 0.86 / Math.pow(Math.pow(c, p) + Math.pow(s, p), 1 / p); },
    build(C, ro) {
      const { surf, r } = C, M = C.st.mat;
      lgEachCell(C, ro, (k, x, z) => {
        const gx = (x - Math.floor(ro.x) + 400) % 4, gz = (z - Math.floor(ro.z) + 400) % 4;
        surf[k] = gx === 0 || gz === 0 ? M.trim : (hash3(x >> 2, 0, z >> 2, C.nseed) < 0.3 ? M.pave[1] : M.pave[0]);
      });
      if (ro.kind === 'room' || ro.kind === 'side') {
        lgReserve(C, ro.x, ro.z, 1.6, true);
        C.jobs.push({ tag: 'mitte', fn: () => LG_MARKS[r.pick(['brunnen', 'sockel', 'banner'])].build(C, ro, ro.x, ro.z, 0, { small: true }) });
      }
      C.jobs.push({ tag: 'hofmauer', floor: false, fn: () => lgCourtWalls(C, ro) });
    },
  },
  halle: {
    init: (C, ro) => {
      // Achse: entlang der beiden Hauptausgänge
      if (ro.exits.length >= 2) { const a = ro.exits[0].a, b = ro.exits[1].a; ro.axis = Math.abs(angDiff(a, b)) > 1.6 ? a : (a + b) / 2 + Math.PI / 2; }
      else ro.axis = ro.exits.length ? ro.exits[0].a : C.r.range(0, TAU);
      ro.axis = Math.round(ro.axis / (Math.PI / 2)) * (Math.PI / 2); // achsparallel wirkt in Blöcken am saubersten
    },
    edge: (C, ro, a) => { const c = Math.abs(Math.cos(a - ro.axis)), s = Math.abs(Math.sin(a - ro.axis)), p = 6; return 1 / Math.pow(Math.pow(c / 1.12, p) + Math.pow(s / 0.76, p), 1 / p); },
    build(C, ro) {
      const { surf, r, W } = C, M = C.st.mat;
      const ca = Math.cos(ro.axis), sa = Math.sin(ro.axis);
      lgEachCell(C, ro, (k, x, z) => {
        const px = x + 0.5 - ro.x, pz = z + 0.5 - ro.z, u = px * ca + pz * sa, v = -px * sa + pz * ca;
        const edge = Math.abs(v) > ro.r * 0.76 - 1.3 || Math.abs(u) > ro.r * 1.12 - 1.3;
        surf[k] = edge ? M.trim : ((Math.floor(x / 2) + Math.floor(z / 2)) % 2 ? M.pave[1] : M.pave[0]);
      });
      const vOff = ro.r * 0.76 - 2.2, uMax = ro.r * 1.12 - 2.2;
      const pairs = [];
      for (let u = -uMax; u <= uMax + 0.01; u += 3) {
        const pr = [];
        for (const sgn of [-1, 1]) {
          const x = ro.x + ca * u - sa * vOff * sgn, z = ro.z + sa * u + ca * vOff * sgn;
          if (!lgCellFree(C, x, z, ro, 0.4)) { pr.push(null); continue; }
          lgReserve(C, x, z, 0.4);
          const broken = r.chance(0.3);
          pr.push({ x, z, broken });
        }
        pairs.push(pr);
      }
      C.jobs.push({ tag: 'saeulengang', fn: () => {
        for (const pr of pairs) {
          for (const p of pr) {
            if (!p) continue;
            const xx = Math.floor(p.x), zz = Math.floor(p.z), fh = C.floor[zz * W + xx];
            lgPillar(C, xx, zz, fh, p.broken ? r.int(1, 3) : 6, M.pillar, p.broken ? 0 : M.cap, true);
            if (p.broken && r.chance(0.6)) { // umgestürzte Trommel daneben
              const dx = r.pick([-1, 1]) * (Math.abs(ca) > 0.5 ? 1 : 0), dz = Math.abs(ca) > 0.5 ? 0 : r.pick([-1, 1]);
              for (let i = 1; i <= 2; i++) { const fx = xx + dx * i + (dx ? 0 : 0), fz = zz + dz * i; const k = fz * W + fx; if (C.floor[k] === fh && !(C.keep[k] & 3)) { lgPut(C, fx, fh, fz, M.pillar); C.keep[k] |= 2; } }
            }
          }
          // Querbalken (hoch genug für die Kamera)
          if (pr[0] && pr[1] && !pr[0].broken && !pr[1].broken && r.chance(0.4)) {
            const ax = Math.floor(pr[0].x), az = Math.floor(pr[0].z), bx = Math.floor(pr[1].x), bz = Math.floor(pr[1].z);
            const fh = C.floor[az * W + ax], n = Math.max(Math.abs(bx - ax), Math.abs(bz - az));
            for (let i = 0; i <= n; i++) lgPut(C, Math.round(lerp(ax, bx, i / n)), fh + 6, Math.round(lerp(az, bz, i / n)), i === 0 || i === n ? M.cap : M.wall);
          }
        }
        // Kohlebecken an den Stirnseiten
        for (const sgn of [-1, 1]) { const x = ro.x + ca * (uMax + 0.6) * sgn, z = ro.z + sa * (uMax + 0.6) * sgn; if (lgCellFree(C, x, z, ro, 0.5)) lgBrazier(C, x, z, C.floor[Math.floor(z) * W + Math.floor(x)]); }
      } });
    },
  },
  teich: {
    edge: (C, ro, a) => 0.9 + 0.26 * valueNoise2(Math.cos(a) * 1.8 + ro.id * 11, Math.sin(a) * 1.8, C.nseed + 6),
    build(C, ro) {
      const { W, floor, keep, surf, region, r, nseed, faceB, faceY } = C;
      const kind = lgPondKind(C);
      const g = lgBiggestGap(ro);
      const off = ro.r * r.range(0.28, 0.4), cx = ro.x + Math.cos(g.a) * off, cz = ro.z + Math.sin(g.a) * off;
      const rx = ro.r * r.range(0.42, 0.56), rz = ro.r * r.range(0.36, 0.5), rot = r.range(0, Math.PI);
      const cr = Math.cos(rot), sr = Math.sin(rot);
      const water = [], walk = [];
      lgEachCell(C, ro, (k, x, z) => {
        const px = x + 0.5 - cx, pz = z + 0.5 - cz, u = (px * cr + pz * sr) / rx, v = (-px * sr + pz * cr) / rz;
        const q = Math.hypot(u, v) * (0.85 + 0.3 * valueNoise2(x * 0.3, z * 0.3, nseed + 19));
        if (q >= 1) return;
        if (keep[k] & 1) walk.push(k); else water.push(k);
      });
      if (water.length < 6) { LG_FORMS.lichtung.build(C, ro); return; }
      const sh = lgShoreBlock(C, kind), M = C.st.mat;
      // Ufer
      for (const k of water) { const x = k % W, z = (k / W) | 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const j = (z + dz) * W + x + dx; if (region[j] === ro.id && !surf[j]) surf[j] = sh; } }
      for (const k of water) lgSetLiquid(C, k, kind);
      // Stege über Bahnen, die durchs Wasser führen
      for (const k of walk) { surf[k] = kind === 'lava' ? M.trim : M.plank; keep[k] |= 8; }
      // Steg ins Wasser
      if (kind !== 'lava') {
        const sa = g.a + Math.PI + r.range(-0.6, 0.6);
        let x = cx + Math.cos(sa) * rx * 1.1, z = cz + Math.sin(sa) * rx * 1.1;
        for (let i = 0; i < 7; i++) {
          x -= Math.cos(sa) * 0.8; z -= Math.sin(sa) * 0.8;
          const k = Math.floor(z) * W + Math.floor(x);
          if (floor[k] < 0) break;
          if (C.liq[k]) { floor[k] += 1; C.liq[k] = 0; C.keep[k] = (C.keep[k] & ~4) | 8; region[k] = ro.id; }
          surf[k] = M.plank; faceB[k] = M.wood; faceY[k] = floor[k] - 2;
        }
      }
      C.pools.push({ x: cx, z: cz, r: (rx + rz) / 2, lava: kind === 'lava' });
      if (kind === 'lava') { C.lights.push([cx, ro.h + 1.5, cz, 9, 2.2, 0.9, 0.35]); }
      lgTrail(C, ro);
      ro.pond = { x: cx, z: cz, rx, rz, kind };
    },
  },
};
