// DashGL – Curved World. Alle Standard-Shader biegen die Weltposition abhängig von der
// Entfernung vor der Referenz (Kamera-z):  d = max(0, (refZ - z) - start);  x += h·d²;  y += v·d²
export const bend = { h: 0, v: -0.0011, refZ: 7.2, start: 5 };

/** CPU-Variante (mutiert v). */
export function bendPoint(v) {
  const d = Math.max(0, (bend.refZ - v.z) - bend.start);
  v.x += bend.h * d * d;
  v.y += bend.v * d * d;
  return v;
}

/** Wie weit sich eine Kugel (Mittelpunkt cz, Radius r) durch die Biegung zusätzlich ausdehnt. */
export function bendSpread(cz, r) {
  const d = Math.max(0, (bend.refZ - cz) - bend.start);
  const k = Math.hypot(bend.h, bend.v);
  return k * (2 * d * r + r * r);
}
