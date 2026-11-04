// Baukasten, den jede Zonen-Datei bekommt: Deck-Materialien, Geländer-Helfer, Zeichen-Helfer.
import * as THREE from 'three';
import { Geo, longBox, longCyl, rockGeo, crystalGeo, cone, blob, arc, curvedTrunk, frond, vStrip } from './geo.js';
import { propMaterial, glowMaterial, U } from './materials.js';
import { deckGeometry } from './track.js';
import * as T from './tex.js';
import { rng, noise2, noise3, fbm2, fbm3, hash1 } from './util.js';

export const SEG = 20;      // Segmentlänge
export const HALF = 4.2;    // Fahrbahn-Halbbreite

/** Drei Canvas (Farbe 1024², Höhe 512², ORM 512²) + optionale Emissive-Canvas für das Fahrbahn-Deck */
export function deckCanvases({ emissive = false, W = 1024 } = {}) {
  const col = T.cvs(W, W);
  const hgt = T.cvs(512, 512);
  const orm = T.cvs(512, 512);
  const emi = emissive ? T.cvs(512, 512) : null;
  return {
    col, hgt, orm, emi,
    L: T.deckLayout(W, W),
    Lh: T.deckLayout(512, 512),
  };
}

/**
 * Zeichnet ein Rechteck in Meter-Koordinaten in alle übergebenen Ebenen (kachelnd in Y).
 * layers: [{ g, L, fill }]
 */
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

/** Fahrbahn-Materialien [oben, Seite] aus Canvases */
export function deckMaterials({ col, hgt, orm, emi, normalStrength = 2.0, normalScale = 1.0, emissive = '#ffffff', emissiveIntensity = 1.5,
  roughness = 1, metalness = 1, side, envMapIntensity = 1 }) {
  const map = T.toTex(col.c, { srgb: true });
  const nrm = T.toTex(T.heightToNormal(hgt.c, normalStrength), { srgb: false });
  const ormT = T.toTex(orm.c, { srgb: false });
  const top = new THREE.MeshStandardMaterial({
    map, normalMap: nrm, normalScale: new THREE.Vector2(normalScale, normalScale),
    roughnessMap: ormT, metalnessMap: ormT, roughness, metalness, envMapIntensity,
  });
  if (emi) {
    top.emissiveMap = T.toTex(emi.c, { srgb: true });
    top.emissive = new THREE.Color(emissive);
    top.emissiveIntensity = emissiveIntensity;
  }
  // Polygon-Offset: Deck minimal nach hinten → kein Z-Fighting mit Bodenmarken anderer Module
  top.polygonOffset = true; top.polygonOffsetFactor = 1; top.polygonOffsetUnits = 1;
  let sideMat;
  if (side) {
    sideMat = new THREE.MeshStandardMaterial({
      map: T.toTex(side.col.c, { srgb: true }),
      normalMap: side.hgt ? T.toTex(T.heightToNormal(side.hgt.c, side.normalStrength ?? 2), { srgb: false }) : null,
      roughness: side.roughness ?? 0.85, metalness: side.metalness ?? 0, envMapIntensity,
    });
    if (side.emi) {
      sideMat.emissiveMap = T.toTex(side.emi.c, { srgb: true });
      sideMat.emissive = new THREE.Color(side.emissive || '#ffffff');
      sideMat.emissiveIntensity = side.emissiveIntensity ?? 1.5;
    }
  } else sideMat = new THREE.MeshStandardMaterial({ color: '#888', roughness: 0.8 });
  return [top, sideMat];
}

/** Seiten-Canvas (512×256: 10 m × Dicke) */
export function sideCanvases({ emissive = false } = {}) {
  return { col: T.cvs(512, 256), hgt: T.cvs(512, 256), emi: emissive ? T.cvs(512, 256) : null };
}

/** Wiederholt fn(z) entlang des Segments (z von +10 bis -10) im Abstand step, Start-Offset off */
export function along(step, fn, off = 0) {
  for (let z = SEG / 2 - off; z > -SEG / 2 - 1e-6; z -= step) fn(z);
}

export function makeKit(extra = {}) {
  return {
    THREE, Geo, longBox, longCyl, rockGeo, crystalGeo, cone, blob, arc, curvedTrunk, frond, vStrip,
    propMaterial, glowMaterial, U, deckGeometry, T, rng, noise2, noise3, fbm2, fbm3, hash1,
    deckCanvases, mRect, deckMaterials, sideCanvases, along, SEG, HALF,
    ...extra,
  };
}
