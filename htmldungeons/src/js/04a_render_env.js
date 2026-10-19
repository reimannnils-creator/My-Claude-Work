// Renderer-Hilfen: Ableitung der Umgebungswerte (Standardwerte für neue, optionale env-Felder) und
// Material-/Blockparameter (Glanz, Transluzenz, Metall, Lava-Fluss, Nässe) als kleine Datentextur.
// Alle Funktionen laufen erst zur Laufzeit (B aus 05_voxel.js, MATERIALS aus 06_textures.js sind dann da).

// Materialparameter je Name (MATERIALS): [Glanz, Glanz-Exponent, Transluzenz, Randlicht, Metall, Fluss, Nässe]
const RENV_MAT = {
  cloth: [0.04, 8, 0.22, 0.7, 0, 0, 0], leather: [0.16, 26, 0, 0.55, 0, 0, 0], chain: [0.55, 40, 0, 0.6, 1, 0, 0],
  plate: [0.85, 64, 0, 0.75, 1, 0, 0], wood: [0.06, 12, 0, 0.4, 0, 0, 0], fur: [0.02, 6, 0.12, 1.0, 0, 0, 0],
  bone: [0.16, 22, 0.1, 0.45, 0, 0, 0], skin: [0.12, 18, 0.22, 0.65, 0, 0, 0], stone: [0.07, 14, 0, 0.3, 0, 0, 0],
  leaf: [0.14, 22, 0.5, 0.5, 0, 0, 0], scale: [0.45, 40, 0, 0.6, 0, 0, 0], crystal: [1.0, 110, 0.35, 0.9, 0, 0, 0],
  robe: [0.04, 8, 0.2, 0.65, 0, 0, 0], gold: [1.0, 64, 0, 0.75, 1, 0, 0], hair: [0.3, 34, 0.15, 0.75, 0, 0, 0],
  bark: [0.03, 8, 0, 0.35, 0, 0, 0], glow: [0.25, 24, 0.3, 0.6, 0, 0, 0], feather: [0.1, 16, 0.22, 0.75, 0, 0, 0],
  slime: [0.8, 80, 0.45, 0.7, 0, 0, 0.4], rune: [0.3, 30, 0, 0.45, 0, 0, 0], brick: [0.04, 10, 0, 0.3, 0, 0, 0],
  thatch: [0.02, 6, 0.15, 0.35, 0, 0, 0], moss: [0.03, 6, 0.2, 0.45, 0, 0, 0], ice: [0.9, 96, 0.35, 0.85, 0, 0, 0.3],
  sand: [0.03, 8, 0, 0.3, 0, 0, 0], metal: [0.8, 52, 0, 0.65, 1, 0, 0], gem: [1.0, 128, 0.3, 0.9, 0, 0, 0],
  paper: [0.03, 6, 0.4, 0.45, 0, 0, 0], rope: [0.03, 8, 0, 0.35, 0, 0, 0], shingle: [0.12, 20, 0, 0.35, 0, 0, 0],
  plank: [0.06, 14, 0, 0.35, 0, 0, 0], cobble: [0.08, 16, 0, 0.3, 0, 0, 0], marble: [0.5, 64, 0.1, 0.45, 0, 0, 0],
  dirt: [0.02, 6, 0, 0.3, 0, 0, 0], snow: [0.25, 22, 0.15, 0.45, 0, 0, 0], lava: [0.4, 40, 0, 0.3, 0, 1, 0],
  smooth: [0.35, 40, 0, 0.55, 0, 0, 0], fabric: [0.05, 10, 0.22, 0.65, 0, 0, 0], wicker: [0.04, 10, 0.1, 0.35, 0, 0, 0],
  ornate: [0.6, 52, 0, 0.65, 1, 0, 0],
};
const RENV_MAT_DEF = [0.08, 16, 0, 0.3, 0, 0, 0];
// Blockparameter (Voxel-Gelände) je Blockname aus B
const RENV_BLOCK = {
  GRASS: [0.05, 10, 0.06, 0.25, 0, 0, 0], FLOWERS: [0.05, 10, 0.06, 0.25, 0, 0, 0], DARKGRASS: [0.05, 10, 0.06, 0.25, 0, 0, 0],
  SWAMPGRASS: [0.18, 30, 0.04, 0.25, 0, 0, 0.25], PRISMGRASS: [0.2, 30, 0.08, 0.35, 0, 0, 0],
  ICE: [0.9, 96, 0.3, 0.6, 0, 0, 0.35], CRYSTAL: [1.0, 110, 0.35, 0.6, 0, 0, 0], LAVA: [0.4, 40, 0, 0.1, 0, 1, 0],
  LEAVES: [0.1, 18, 0.4, 0.3, 0, 0, 0], LEAVES2: [0.1, 18, 0.4, 0.3, 0, 0, 0], PINKLEAVES: [0.1, 18, 0.4, 0.3, 0, 0, 0],
  METAL: [0.8, 52, 0, 0.4, 1, 0, 0], GOLD: [1.0, 64, 0, 0.5, 1, 0, 0], SNOW: [0.28, 24, 0.12, 0.35, 0, 0, 0],
  MUD: [0.3, 40, 0, 0.15, 0, 0, 0.55], STONE: [0.07, 14, 0, 0.2, 0, 0, 0], COBBLE: [0.08, 16, 0, 0.2, 0, 0, 0],
  BRICK: [0.06, 14, 0, 0.2, 0, 0, 0], SANDSTONE: [0.05, 12, 0, 0.2, 0, 0, 0], SAND: [0.03, 8, 0, 0.2, 0, 0, 0],
  PRISMSTONE: [0.35, 44, 0.05, 0.35, 0, 0, 0], RUNE: [0.35, 40, 0, 0.3, 0, 0, 0], BARRIER: [0.6, 60, 0.3, 0.5, 0, 0, 0],
  MOSS: [0.04, 8, 0.1, 0.25, 0, 0, 0.1], GLOWMOSS: [0.1, 16, 0.2, 0.3, 0, 0, 0.1], LANTERN: [0.3, 30, 0.3, 0.3, 0, 0, 0],
  PLANKS: [0.06, 14, 0, 0.2, 0, 0, 0], WOOD: [0.05, 12, 0, 0.2, 0, 0, 0], ROOF: [0.12, 20, 0, 0.2, 0, 0, 0],
  CLOTH: [0.04, 8, 0.15, 0.3, 0, 0, 0], CLOTH2: [0.04, 8, 0.15, 0.3, 0, 0, 0], BONE: [0.16, 22, 0.08, 0.25, 0, 0, 0],
  DARK: [0.1, 20, 0, 0.2, 0, 0, 0], ASH: [0.03, 8, 0, 0.2, 0, 0, 0], REDROCK: [0.06, 12, 0, 0.2, 0, 0, 0],
  PATH: [0.04, 10, 0, 0.2, 0, 0, 0], DIRT: [0.03, 8, 0, 0.2, 0, 0, 0],
};
// Blöcke mit Vorzugsrichtung der Textur (Planken, Ziegel, Dach …): in der Zelle nur spiegeln, nicht drehen
const RENV_NOROT = { PLANKS: 1, BRICK: 1, ROOF: 1, WOOD: 1, RUNE: 1, GOLD: 1, METAL: 1, BARRIER: 1, LANTERN: 1, CLOTH: 1, CLOTH2: 1, BONE: 1, SANDSTONE: 1, REDROCK: 1 };
const RENV_BLOCK_DEF = [0.06, 12, 0, 0.2, 0, 0, 0];

const RENV = {
  lum(c) { return c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722; },
  // Farbton ohne Helligkeit, mittelwertfrei (für Teiltonung)
  hueTint(c, out) {
    const m = Math.max(c[0], c[1], c[2], 1e-4);
    const r = c[0] / m, g = c[1] / m, b = c[2] / m, a = (r + g + b) / 3;
    out[0] = r - a; out[1] = g - a; out[2] = b - a; return out;
  },
  set3(out, v) { out[0] = v[0]; out[1] = v[1]; out[2] = v[2]; return out; },
  mix3(out, a, b, t) { out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = a[2] + (b[2] - a[2]) * t; return out; },
  // Vorab angelegtes Ergebnisobjekt (keine Allokation pro Bild)
  create() {
    return {
      clouds: 0, cloudSpeed: 1, cloudCol: [1, 1, 1], cloudShadow: 0, sunSize: 1, moon: 0, sunVis: 1,
      mountains: 0, mtnCol: [0.4, 0.45, 0.5], aurora: 0, auroraCol: [0.3, 1, 0.6], nebula: 0,
      fogSun: 0.6, heightFog: 0, heightFall: 0.35, godRays: 0, exposure: 1, ao: 1,
      waterDeep: [0, 0, 0, 0], waterClarity: 1, foam: 1,
      contrast: 0.2, gsat: 1, split: 0.05, vibrance: 0.15, lift: [0, 0, 0], gain: [1, 1, 1], shTint: [0, 0, 0], hiTint: [0, 0, 0],
      zenith: [0.3, 0.5, 0.9], horizon: [0.7, 0.8, 1],
    };
  },
  // env -> X (Standardwerte aus vorhandenen Feldern abgeleitet, damit alte Biome ohne neue Felder gut aussehen)
  derive(env, X) {
    const sun = env.sunCol, hz = env.horizon || env.fogCol, zen = env.zenith || env.skyCol, stars = env.stars || 0;
    RENV.set3(X.zenith, zen); RENV.set3(X.horizon, hz);
    const sunL = RENV.lum(sun), hzL = RENV.lum(hz), zenL = RENV.lum(zen);
    const skyL = (hzL + zenL) * 0.5;
    const day = clamp((skyL - 0.12) / 0.3, 0, 1) * (1 - clamp(stars * 1.6 - 0.25, 0, 1));
    const sunUp = clamp(env.sunDir[1] * 3, 0, 1);
    X.clouds = env.clouds ?? (0.18 + 0.38 * day) * (stars >= 0.9 ? 0 : 1);
    X.cloudSpeed = env.cloudSpeed ?? 1;
    if (env.cloudCol) RENV.set3(X.cloudCol, env.cloudCol);
    else { RENV.mix3(X.cloudCol, hz, [1, 1, 1], 0.45 + 0.3 * day); if (day < 0.3) RENV.mix3(X.cloudCol, X.cloudCol, zen, 0.5); }
    X.cloudShadow = env.cloudShadow ?? X.clouds * 0.42 * day * sunUp;
    X.sunSize = env.sunSize ?? 1;
    X.moon = env.moon ?? (stars >= 0.5 ? 1 : 0);
    X.sunVis = env.sunVisible ?? clamp(sunL / 1.2, 0.15, 1);
    X.mountains = env.mountains ?? (hzL > 0.28 ? 1 : 0);
    if (env.mountainCol) RENV.set3(X.mtnCol, env.mountainCol);
    else { RENV.mix3(X.mtnCol, zen, env.fogCol, 0.4); X.mtnCol[0] *= 0.66; X.mtnCol[1] *= 0.72; X.mtnCol[2] *= 0.84; }
    X.aurora = env.aurora ?? 0;
    if (env.auroraCol) RENV.set3(X.auroraCol, env.auroraCol);
    X.nebula = env.nebula ?? (stars >= 0.45 ? stars * 0.65 : 0);
    X.fogSun = env.fogSun ?? 0.7 * clamp(sunL / 1.4, 0, 1);
    X.heightFog = env.heightFog ?? (env.fogHeight != null && env.fogHeight > -50 ? 0.014 : 0);
    X.heightFall = env.heightFogFalloff ?? 0.3;
    X.godRays = env.godRays ?? 0.55 * day * clamp(sunL - 0.6, 0, 1);
    X.exposure = env.exposure ?? 1;
    X.ao = env.ao ?? 1;
    if (env.waterCol) { X.waterDeep[0] = Math.pow(env.waterCol[0], 2.2); X.waterDeep[1] = Math.pow(env.waterCol[1], 2.2); X.waterDeep[2] = Math.pow(env.waterCol[2], 2.2); X.waterDeep[3] = 1; }
    else X.waterDeep[3] = 0;
    X.waterClarity = env.waterClarity ?? 1;
    X.foam = env.foam ?? 1;
    const g = env.grade || null;
    X.contrast = g && g.contrast != null ? g.contrast : 0.2;
    X.gsat = g && g.sat != null ? g.sat : 1.0;
    X.split = g && g.split != null ? g.split : 0.05;
    X.vibrance = g && g.vibrance != null ? g.vibrance : 0.14;
    if (g && g.lift) RENV.set3(X.lift, g.lift); else X.lift[0] = X.lift[1] = X.lift[2] = 0;
    if (g && g.gain) RENV.set3(X.gain, g.gain); else X.gain[0] = X.gain[1] = X.gain[2] = 1;
    if (g && g.shadows) RENV.set3(X.shTint, g.shadows); else RENV.hueTint(env.skyCol, X.shTint);
    if (g && g.highlights) RENV.set3(X.hiTint, g.highlights); else RENV.hueTint(sun, X.hiTint);
    return X;
  },
  // Parameter-Textur (256×2, RGBA8): je Texturebene Zeile 0 = Glanz, Glanzschärfe, Transluzenz, Randlicht; Zeile 1 = Metall, Fluss, Nässe
  layerData: null,
  buildLayerData() {
    const d = RENV.layerData || (RENV.layerData = new Uint8Array(256 * 2 * 4));
    const put = (layer, p, noRot) => {
      if (layer < 0 || layer > 255) return;
      const o = layer * 4, o2 = (256 + layer) * 4;
      d[o] = Math.round(clamp(p[0], 0, 1) * 255);
      d[o + 1] = Math.round(clamp((Math.log2(Math.max(p[1], 2)) - 1) / 11, 0, 1) * 255);
      d[o + 2] = Math.round(clamp(p[2], 0, 1) * 255);
      d[o + 3] = Math.round(clamp(p[3], 0, 1) * 255);
      d[o2] = p[4] ? 255 : 0; d[o2 + 1] = p[5] ? 255 : 0; d[o2 + 2] = Math.round(clamp(p[6], 0, 1) * 255); d[o2 + 3] = noRot ? 255 : 0; // frei -> Vorzugsrichtung: Textur in der Zelle nicht drehen
    };
    for (let i = 0; i < 256; i++) put(i, RENV_BLOCK_DEF);
    if (typeof B !== 'undefined') {
      for (const [name, id] of Object.entries(B)) {
        if (!id || id === B.WATER) continue;
        const p = RENV_BLOCK[name] || RENV_BLOCK_DEF;
        const grassy = name === 'GRASS' || name === 'FLOWERS' || name === 'DARKGRASS' || name === 'SWAMPGRASS' || name === 'PRISMGRASS';
        const nr = RENV_NOROT[name] ? 1 : 0;
        for (let f = 0; f < 3; f++) put(TEX.blockLayer[id * 3 + f], grassy && f !== 0 ? RENV_BLOCK.DIRT : p, nr);
      }
    }
    if (typeof MATERIALS !== 'undefined') MATERIALS.forEach((m, i) => put(TEX.matBase + i, RENV_MAT[m] || RENV_MAT_DEF));
    return d;
  },
};
