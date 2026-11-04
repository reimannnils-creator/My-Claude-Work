// Baukasten, den jede Zonen-Datei bekommt: Deck-Materialien, Geländer-Helfer, Zeichen-Helfer.
import * as E from '../engine/index.js';
import { Geo, longBox, longCyl, rockGeo, crystalGeo, cone, curvedTrunk, frond, tris, vStrip } from './geo.js';
import { propMaterial, glowMaterial, U, NOISE_GLSL } from './materials.js';
import { deckGeometry } from './track.js';
import * as T from './tex.js';
import { rng, noise2, noise3, fbm2, fbm3, hash1 } from './util.js';

export const SEG = 20;      // Segmentlänge
export const HALF = 4.2;    // Fahrbahn-Halbbreite

/** Canvas-Ebenen für das Fahrbahn-Deck: Farbe 1024², Höhe 512², Rauheit/Metall 512² (G/B), optional Leuchten */
export function deckCanvases({ emissive = false, W = 1024 } = {}) {
  const col = T.cvs(W, W);
  const hgt = T.cvs(512, 512);
  const orm = T.cvs(512, 512);
  const emi = emissive ? T.cvs(512, 512) : null;
  if (emi) T.rect(emi.g, 0, 0, 512, 512, '#000');
  return { col, hgt, orm, emi, L: T.deckLayout(W, W), Lh: T.deckLayout(512, 512) };
}

/** Rechteck in Meter-Koordinaten in alle Ebenen (kachelnd in Y). layers: [{ g, L, fill }] */
export function mRect(layers, x0, y0, w, h) {
  for (const { g, L, fill } of layers) {
    if (fill == null) continue;
    g.fillStyle = fill;
    const X = L.X(x0), W = L.pxW(w), Hh = L.pxH(h);
    for (const off of [-L.len, 0, L.len]) {
      const Y = L.Y(y0 + off);
      if (Y + Hh < 0 || Y > L.H) continue;
      g.fillRect(X, Y, W, Hh);
    }
  }
}

// Metall aus dem B-Kanal der Rauheits-Textur (G = Rauheit, wie üblich)
const METAL_FROM_B = {
  fragment: '#ifdef USE_ROUGHMAP\n  metal *= texture2D(roughnessMap, vUv).b;\n#endif\n',
};

/** Fahrbahn-Materialien { top, side } aus Canvases */
export function deckMaterials({ col, hgt, orm, emi, normalStrength = 2.0, normalScale = 1.0, emissive = '#ffffff', emissiveIntensity = 1.5,
  roughness = 1, metalness = 1, side, envIntensity = 1, clearcoat = 0, hooks = null }) {
  const top = new E.LitMaterial({
    map: T.toTex(col.c, { srgb: true }),
    normalMap: T.toTex(T.heightToNormal(hgt.c, normalStrength), { srgb: false }),
    normalScale, roughnessMap: T.toTex(orm.c, { srgb: false }), roughness, metalness, envIntensity, clearcoat,
    hooks: hooks || METAL_FROM_B,
  });
  if (emi) {
    top.emissiveMap = T.toTex(emi.c, { srgb: true });
    top.emissive = new E.Color(emissive);
    top.emissiveIntensity = emissiveIntensity;
  }
  // Polygon-Offset: Deck minimal nach hinten → kein Z-Fighting mit flachen Objekten anderer Module
  top.polygonOffset = true; top.polygonOffsetFactor = 1; top.polygonOffsetUnits = 2;
  let sideMat;
  if (side) {
    sideMat = new E.LitMaterial({
      map: T.toTex(side.col.c, { srgb: true }),
      normalMap: side.hgt ? T.toTex(T.heightToNormal(side.hgt.c, side.normalStrength ?? 2), { srgb: false }) : null,
      roughness: side.roughness ?? 0.85, metalness: side.metalness ?? 0, envIntensity,
    });
    if (side.emi) {
      sideMat.emissiveMap = T.toTex(side.emi.c, { srgb: true });
      sideMat.emissive = new E.Color(side.emissive || '#ffffff');
      sideMat.emissiveIntensity = side.emissiveIntensity ?? 1.5;
    }
  } else sideMat = new E.LitMaterial({ color: '#888888', roughness: 0.8 });
  return { top, side: sideMat };
}

/** Seiten-Canvas (512×256: 10 m × Dicke) */
export function sideCanvases({ emissive = false } = {}) {
  const s = { col: T.cvs(512, 256), hgt: T.cvs(512, 256), emi: emissive ? T.cvs(512, 256) : null };
  if (s.emi) T.rect(s.emi.g, 0, 0, 512, 256, '#000');
  return s;
}

/** Deck-Teile (Oberseite + Seiten) für die Track-Registrierung */
export function deckParts(mats, opts = {}) {
  const g = deckGeometry(opts);
  return [
    { name: 'deck', geo: g.top, mat: mats.top, receiveShadow: true },
    { name: 'deckSide', geo: g.side, mat: mats.side, receiveShadow: true },
  ];
}

/** Wiederholt fn(z) entlang des Segments (z von +10 bis -10) im Abstand step, Start-Offset off */
export function along(step, fn, off = 0) {
  for (let z = SEG / 2 - off; z > -SEG / 2 - 1e-6; z -= step) fn(z);
}

export function makeKit(extra = {}) {
  return {
    E, Geo, longBox, longCyl, rockGeo, crystalGeo, cone, curvedTrunk, frond, tris, vStrip,
    propMaterial, glowMaterial, U, NOISE_GLSL, deckGeometry, deckParts, T, rng, noise2, noise3, fbm2, fbm3, hash1,
    deckCanvases, mRect, deckMaterials, sideCanvases, along, SEG, HALF,
    ...extra,
  };
}
