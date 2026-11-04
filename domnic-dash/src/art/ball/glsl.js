// Gemeinsame GLSL-Bausteine (GLSL ES 1.00) für die Kugel – alles eigene Konstruktionen.
// Präfix "dd"/"sd", damit nichts mit den Engine-Snippets kollidiert.

export const GLSL_HASH = /* glsl */ `
// Zelle -> drei Pseudozufallszahlen 0..1: in unregelmäßige Brüche falten, dann zweimal quer mischen
vec3 ddHash33(vec3 c) {
  vec3 q = fract(c * vec3(0.1291, 0.1517, 0.1733) + vec3(0.371, 0.713, 0.137));
  q += dot(q, q.zxy * 41.7 + 19.31);
  q = fract(q * vec3(13.17, 11.71, 17.13) + q.yzx * q.zxy * 37.9);
  q += dot(q, q.yzx * 29.3 + 7.77);
  return fract(q.zxy * vec3(23.71, 19.37, 31.13) + q * q.yzx * 5.3);
}
float ddHash13(vec3 c) { vec3 h = ddHash33(c + 11.3); return fract(h.x + h.y * 0.6180339 + h.z * 0.3819660); }
float ddHash12(vec2 c) { return ddHash33(vec3(c, 5.17)).y; }
vec2 ddRot2(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
vec3 ddRotX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
vec3 ddRotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
vec3 ddRotZ(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z); }
// weiche Linie: 1 auf der Linie (|d| < w), Kantenbreite aa
float ddLine(float d, float w, float aa) { return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }
// Farbton 0..1 -> gesättigte RGB-Farbe (stückweise lineare Rampen)
vec3 ddHue(float h) {
  float x = fract(h) * 6.0;
  return clamp(vec3(abs(x - 3.0) - 1.0, 2.0 - abs(x - 2.0), 2.0 - abs(x - 4.0)), 0.0, 1.0);
}
`;

// Gradienten-Gitterrauschen: zufälliger Gradient je Gitterpunkt, quintische Überblendung. Werte ca. [-1, 1]
export const GLSL_NOISE = /* glsl */ `
float ddCorner(vec3 cell, vec3 off) { return dot(ddHash33(cell) * 2.0 - 1.0, off); }
float ddNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = p - i;
  vec3 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float n000 = ddCorner(i, f);
  float n100 = ddCorner(i + vec3(1.0, 0.0, 0.0), f - vec3(1.0, 0.0, 0.0));
  float n010 = ddCorner(i + vec3(0.0, 1.0, 0.0), f - vec3(0.0, 1.0, 0.0));
  float n110 = ddCorner(i + vec3(1.0, 1.0, 0.0), f - vec3(1.0, 1.0, 0.0));
  float n001 = ddCorner(i + vec3(0.0, 0.0, 1.0), f - vec3(0.0, 0.0, 1.0));
  float n101 = ddCorner(i + vec3(1.0, 0.0, 1.0), f - vec3(1.0, 0.0, 1.0));
  float n011 = ddCorner(i + vec3(0.0, 1.0, 1.0), f - vec3(0.0, 1.0, 1.0));
  float n111 = ddCorner(i + vec3(1.0, 1.0, 1.0), f - vec3(1.0, 1.0, 1.0));
  float lo = mix(mix(n000, n100, w.x), mix(n010, n110, w.x), w.y);
  float hi = mix(mix(n001, n101, w.x), mix(n011, n111, w.x), w.y);
  return mix(lo, hi, w.z) * 1.85;
}
float ddFbm(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * ddNoise(p); p = p * 2.03 + vec3(1.7, 9.2, 4.1); a *= 0.5; }
  return s;
}
float ddFbm3(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 3; i++) { s += a * ddNoise(p); p = p * 2.07 + vec3(5.3, 1.3, 7.7); a *= 0.5; }
  return s;
}
`;

// Zellen-Muster. ddVoronoi: x = Abstand zur nächsten Zellgrenze (über die Mittelebenen zu den Nachbarpunkten),
// y = Abstand zum eigenen Merkmalspunkt, z = Zufallswert der Zelle; cellPos = Merkmalspunkt.
export const GLSL_VORONOI = /* glsl */ `
vec3 ddCellPt(vec3 cell, float jitter) { return cell + 0.5 + jitter * (ddHash33(cell) - 0.5); }
vec3 ddVoronoi(vec3 x, float jitter, out vec3 cellPos) {
  vec3 base = floor(x);
  float best = 1e9;
  vec3 bestPt = vec3(0.0), bestCell = vec3(0.0);
  for (int k = 0; k < 3; k++)
  for (int j = 0; j < 3; j++)
  for (int i = 0; i < 3; i++) {
    vec3 cell = base + vec3(float(i) - 1.0, float(j) - 1.0, float(k) - 1.0);
    vec3 pt = ddCellPt(cell, jitter);
    vec3 dv = pt - x;
    float d2 = dot(dv, dv);
    if (d2 < best) { best = d2; bestPt = pt; bestCell = cell; }
  }
  float edge = 1e9;
  for (int k = 0; k < 3; k++)
  for (int j = 0; j < 3; j++)
  for (int i = 0; i < 3; i++) {
    vec3 cell = bestCell + vec3(float(i) - 1.0, float(j) - 1.0, float(k) - 1.0);
    vec3 pt = ddCellPt(cell, jitter);
    vec3 n = pt - bestPt;
    float l2 = dot(n, n);
    if (l2 > 1e-6) edge = min(edge, dot(0.5 * (pt + bestPt) - x, n) * inversesqrt(l2));
  }
  cellPos = bestPt;
  return vec3(edge, sqrt(best), ddHash33(bestCell + 17.0).x);
}
// schneller: x = F1, y = F2, z = Zufallswert der nächsten Zelle
vec3 ddCells(vec3 x, float jitter) {
  vec3 base = floor(x);
  float f1 = 1e9, f2 = 1e9, id = 0.0;
  for (int k = 0; k < 3; k++)
  for (int j = 0; j < 3; j++)
  for (int i = 0; i < 3; i++) {
    vec3 cell = base + vec3(float(i) - 1.0, float(j) - 1.0, float(k) - 1.0);
    vec3 dv = ddCellPt(cell, jitter) - x;
    float d2 = dot(dv, dv);
    if (d2 < f1) { f2 = f1; f1 = d2; id = ddHash33(cell + 17.0).x; }
    else if (d2 < f2) { f2 = d2; }
  }
  return vec3(sqrt(f1), sqrt(f2), id);
}
`;

export const GLSL_SDF = /* glsl */ `
// Abgerundetes Rechteck (Halbmaße hs, Eckenradius r), negativ innen
float sdRoundBox(vec2 p, vec2 hs, float r) {
  vec2 d = abs(p) - (hs - vec2(r));
  return length(max(d, vec2(0.0))) + min(max(d.x, d.y), 0.0) - r;
}
// Abstand zu einer Strecke a-b
float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0);
  return length(p - (a + ab * t));
}
// Bogen nach oben offen nach unten ("^"-Lächeln-Auge): Radius rad, halber Öffnungswinkel ab der Senkrechten, Dicke th
float sdArcUp(vec2 p, float rad, float halfAng, float th) {
  vec2 q = vec2(abs(p.x), p.y);
  float ang = atan(q.x, q.y + 1e-6);
  if (ang <= halfAng) return abs(length(q) - rad) - th;
  return length(q - vec2(sin(halfAng), cos(halfAng)) * rad) - th;
}
// 4-zackiger Funkelstern: Radius schwankt mit dem Winkel (näherungsweiser Abstand)
float sdStar4(vec2 p, float r, float inner) {
  float ang = atan(p.y, p.x + 1e-6);
  float k = pow(abs(cos(2.0 * ang)), 4.0);
  return (length(p) - mix(inner, r, k)) * 0.75;
}
// Sechseck-Gitter (Spitzen oben, Zellabstand 1 in x): xy = Lage relativ zur Zellmitte, zw = Zellen-Id
vec4 ddHexGrid(vec2 p) {
  p *= 1.7320508;
  float q = 0.57735027 * p.x - 0.33333333 * p.y;
  float r = 0.66666667 * p.y;
  vec3 cube = vec3(q, r, -q - r);
  vec3 rc = floor(cube + 0.5);
  vec3 df = abs(rc - cube);
  if (df.x > df.y && df.x > df.z) rc.x = -rc.y - rc.z;
  else if (df.y > df.z) rc.y = -rc.x - rc.z;
  vec2 c = vec2(1.7320508 * rc.x + 0.8660254 * rc.y, 1.5 * rc.y);
  return vec4((p - c) / 1.7320508, rc.xy);
}
// Abstand zur Sechseck-Kante (0.5 in der Mitte, 0 am Rand)
float ddHexEdge(vec2 h) {
  h = abs(h) * 1.7320508;
  return (0.8660254 - max(h.x, dot(h, vec2(0.5, 0.8660254)))) / 1.7320508;
}
// Würfel-Kugel-Koordinaten mit gleichmäßigen Winkeln: xy in [-1,1], z = Fläche 0..5
vec3 ddCubeUV(vec3 p) {
  vec3 a = abs(p);
  vec2 uv; float face;
  if (a.x >= a.y && a.x >= a.z) { uv = vec2(p.z * sign(p.x), p.y) / a.x; face = p.x > 0.0 ? 0.0 : 1.0; }
  else if (a.y >= a.z) { uv = vec2(p.x * sign(p.y), p.z) / a.y; face = p.y > 0.0 ? 2.0 : 3.0; }
  else { uv = vec2(-p.x * sign(p.z), p.y) / a.z; face = p.z > 0.0 ? 4.0 : 5.0; }
  uv = atan(uv) * 1.2732395;
  return vec3(uv, face);
}
`;

export const GLSL_LIB = GLSL_HASH + GLSL_NOISE + GLSL_VORONOI + GLSL_SDF;
