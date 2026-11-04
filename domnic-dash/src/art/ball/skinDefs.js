// Optik aller 13 Kugel-Skins: Shell-Shader (GLSL ES 1.00), Material-Parameter, Gesicht/Visor, Akzentfarben, Extras.
// Konvention: c.p = Punkt auf der Einheitskugel (Objektraum der rollenden Hülle), c.rd = Blickstrahl im Objektraum,
// c.fres = Fresnel (0 Mitte .. 1 Rand), c.px = Pixelgröße in Objekt-Einheiten. Farben linear.
// Jeder Skin definiert DDSurf ddSkin(DDCtx c) und float ddHeight(vec3 p, float px) (Relief, Objekt-Einheiten)
// oder #define DD_NO_BUMP. Emissive > ~1.6 erzeugt Bloom.

// ───────────────────────────── DOMNIC ─────────────────────────────
// Kobalt-Metalliclack, Tennisball-Naht mit pulsierender Cyan-Energie, feine Zierlinien
const DOMNIC = /* glsl */ `
// x = Abstand zur Naht, y = Abstand zur Zierlinie, z = Seite (f)
vec3 ddSeam(vec3 p) {
  const float K = 0.8;
  float f = p.x * p.x - p.y * p.y + K * p.z;
  vec3 g = vec3(2.0 * p.x, -2.0 * p.y, K);
  float gl = max(length(g - dot(g, p) * p), 0.08);
  return vec3(abs(f) / gl, abs(abs(f) - 0.42) / gl, f);
}
float ddHeight(vec3 p, float px) {
  vec3 s = ddSeam(p);
  float pin = 1.0 - smoothstep(0.004, 0.012 + px, s.y);
  return -0.02 * smoothstep(0.058, 0.022, s.x) + 0.0025 * pin;
}
DDSurf ddSkin(DDCtx c) {
  DDSurf s = ddSurfDefault();
  vec3 p = c.p;
  vec3 sm = ddSeam(p);
  float d = sm.x;
  float aa = c.px * 1.3;
  float side = step(0.0, sm.z);
  float groove = 1.0 - smoothstep(0.056 - aa, 0.056 + aa, d);
  float core = 1.0 - smoothstep(0.0, 0.024 + aa, d);
  float pin = 1.0 - smoothstep(0.006, 0.006 + aa * 1.2, sm.y);
  vec3 fl = ddHash33(floor(p * 120.0));
  float flakeVis = 1.0 - smoothstep(0.004, 0.012, c.px);
  vec3 cobalt = vec3(0.012, 0.15, 1.0);
  vec3 deep = vec3(0.004, 0.035, 0.36);
  vec3 base = mix(deep, cobalt, side) * (0.88 + 0.12 * p.y);
  s.albedo = base * (1.0 + (fl.x - 0.5) * 0.35 * flakeVis);
  s.metal = 0.6;
  s.rough = 0.28 + (fl.y - 0.5) * 0.14 * flakeVis;
  s.albedo = mix(s.albedo, vec3(0.55, 0.85, 1.0), pin * 0.9);
  s.metal = mix(s.metal, 1.0, pin);
  s.rough = mix(s.rough, 0.18, pin);
  s.albedo = mix(s.albedo, vec3(0.01, 0.015, 0.03), groove);
  s.rough = mix(s.rough, 0.5, groove);
  float t = atan(p.y, p.x + 1e-6);
  float pulse = pow(0.5 + 0.5 * sin(t * 3.0 - uBT * 3.4), 10.0);
  float breathe = 0.8 + 0.2 * sin(uBT * 2.4);
  vec3 cyan = vec3(0.05, 0.78, 1.0);
  s.emissive = cyan * core * (2.6 * breathe + 5.5 * pulse) + cyan * groove * 0.35 * breathe;
  return s;
}`;

// ───────────────────────────── MAGMA ─────────────────────────────
// Basalt-Platten, dazwischen fließende, pulsierende Lava-Risse
const MAGMA = /* glsl */ `
vec3 ddMagmaQ(vec3 p) {
  vec3 w = vec3(ddNoise(p * 1.9 + 3.1), ddNoise(p * 1.9 + 7.7), ddNoise(p * 1.9 + 1.3));
  return p * 2.7 + w * 0.34;
}
float ddHeight(vec3 p, float px) {
  vec3 cc = ddCells(ddMagmaQ(p), 0.95);
  float edge = (cc.y - cc.x) * 0.5;
  float rock = ddNoise(p * 9.0) * (1.0 - smoothstep(0.004, 0.012, px));
  return 0.03 * smoothstep(0.0, 0.3, edge) - 0.012 * (1.0 - smoothstep(0.0, 0.06, edge)) + 0.006 * rock;
}
DDSurf ddSkin(DDCtx c) {
  DDSurf s = ddSurfDefault();
  vec3 p = c.p;
  vec3 cp;
  vec3 v = ddVoronoi(ddMagmaQ(p), 0.95, cp);
  float edge = v.x;
  float cw = 0.04 + 0.06 * (0.5 + 0.5 * ddNoise(p * 3.3 + 11.0));
  float aa = c.px * 2.7;
  float crack = 1.0 - smoothstep(cw * 0.3, cw + aa, edge);
  float coreC = 1.0 - smoothstep(0.0, cw * 0.55 + aa, edge);
  float rock = ddFbm(p * 7.0);
  vec3 basalt = mix(vec3(0.022, 0.018, 0.017), vec3(0.09, 0.064, 0.05), clamp(0.5 + 0.6 * rock, 0.0, 1.0));
  basalt *= 0.8 + 0.4 * v.z;
  s.albedo = mix(basalt, vec3(0.06, 0.01, 0.0), crack);
  s.rough = 0.82;
  s.metal = 0.0;
  float flow = 0.5 + 0.5 * ddNoise(p * 4.0 + vec3(0.0, uBT * 0.35, uBT * 0.2));
  float throb = 0.75 + 0.25 * sin(uBT * 2.2 + v.z * 6.28);
  float heat = coreC * (0.5 + 0.5 * flow) * throb;
  vec3 lava = mix(vec3(0.55, 0.03, 0.0), vec3(1.0, 0.3, 0.02), smoothstep(0.1, 0.55, heat));
  lava = mix(lava, vec3(1.0, 0.78, 0.35), smoothstep(0.7, 1.0, heat));
  s.emissive = lava * (crack * 0.8 + heat * 3.8);
  s.emissive += vec3(0.6, 0.06, 0.0) * exp(-edge / 0.07) * 0.35 * throb;
  float ember = smoothstep(0.84, 0.97, v.z) * (0.5 + 0.5 * ddNoise(p * 9.0 + uBT * 0.6));
  s.emissive += vec3(0.8, 0.14, 0.0) * ember * 0.45 * smoothstep(0.0, 0.3, edge);
  return s;
}`;

// ───────────────────────────── FROST ─────────────────────────────
// Klares Eis mit Bruchflächen, leuchtendem Schneeflocken-Kern, Raureif-Farnen und Funkeln
const FROST = /* glsl */ `
float ddFlake(vec2 q) {
  float r = length(q);
  float a = atan(q.y, q.x + 1e-6);
  const float SEC = 1.0471976;
  a = mod(a + SEC * 0.5, SEC) - SEC * 0.5;
  vec2 f = vec2(cos(a), abs(sin(a))) * r;
  float d = sdSeg(f, vec2(0.0), vec2(0.47, 0.0)) - 0.018;
  d = min(d, sdSeg(f, vec2(0.15, 0.0), vec2(0.25, 0.09)) - 0.012);
  d = min(d, sdSeg(f, vec2(0.27, 0.0), vec2(0.36, 0.07)) - 0.010);
  d = min(d, sdSeg(f, vec2(0.38, 0.0), vec2(0.44, 0.04)) - 0.008);
  d = min(d, abs(r - 0.085) - 0.008);
  return d;
}
float ddRime(vec3 p, float px) {
  vec3 w = vec3(ddNoise(p * 3.0), ddNoise(p * 3.0 + 5.0), ddNoise(p * 3.0 + 9.0));
  float fern = 1.0 - abs(ddNoise(p * 10.0 + w * 1.2));
  float patchM = smoothstep(0.0, 0.4, ddFbm3(p * 2.4 + 1.0));
  return patchM * smoothstep(0.72, 0.95, fern) * (1.0 - 0.5 * smoothstep(0.006, 0.02, px));
}
float ddHeight(vec3 p, float px) { return ddRime(p, px) * 0.012; }
DDSurf ddSkin(DDCtx c) {
  DDSurf s = ddSurfDefault();
  vec3 p = c.p;
  vec3 rd = refract(c.rd, p, 1.0 / 1.31);
  float chord = max(-2.0 * dot(p, rd), 0.0);
  vec3 qm = p + rd * chord * 0.3;
  float cloud = 0.5 + 0.5 * ddFbm3(qm * 2.8 + 4.0);
  vec3 cc = ddCells(p * 2.3 + rd * 0.4, 1.0);
  float fracture = 1.0 - smoothstep(0.0, 0.045 + c.px * 2.3, cc.y - cc.x);
  float flake = 0.0, fglow = 0.0;
  if (abs(rd.z) > 1e-3) {
    float th = -p.z / rd.z;
    if (th > 0.0 && th < chord) {
      vec3 h = p + rd * th;
      float fd = ddFlake(h.xy * 0.8);
      float faa = c.px * 1.6;
      flake = 1.0 - smoothstep(-faa, faa, fd);
      fglow = exp(-max(fd, 0.0) * 20.0) * smoothstep(0.75, 0.15, length(h.xy));
    }
  }
  float depth = chord * 0.5;
  vec3 inner = mix(vec3(0.3, 0.68, 1.0), vec3(0.01, 0.1, 0.36), smoothstep(0.2, 1.0, depth));
  vec3 em = inner * (0.14 + 0.3 * cloud) + vec3(0.6, 0.85, 1.0) * fracture * 0.4;
  em += vec3(0.75, 0.92, 1.0) * (flake * 2.6 + fglow * 0.8);
  float coreD = length(cross(rd, -p));
  em += vec3(0.3, 0.6, 1.0) * exp(-coreD * coreD * 8.0) * 0.45;
  float rime = ddRime(p, c.px);
  float haze = smoothstep(0.0, 0.4, ddFbm3(p * 2.4 + 1.0)) * 0.4;
  float frostAmt = clamp(rime + haze * 0.6, 0.0, 1.0);
  s.albedo = mix(vec3(0.02, 0.05, 0.09), vec3(0.78, 0.9, 1.0), frostAmt);
  s.rough = mix(0.05, 0.62, clamp(rime + haze, 0.0, 1.0));
  s.metal = 0.0;
  em *= 1.0 - 0.75 * frostAmt;
  vec3 gc = floor(p * 70.0);
  float gh = ddHash13(gc);
  float tw = pow(max(0.0, sin(uBT * (2.0 + gh * 4.0) + gh * 40.0)), 16.0);
  vec3 gq = fract(p * 70.0) - 0.5;
  float glint = step(0.9, gh) * tw * smoothstep(0.3, 0.0, length(gq)) * (rime + haze);
  em += vec3(1.0) * glint * 4.0;
  em += vec3(0.45, 0.75, 1.0) * pow(c.fres, 3.0) * 0.55;
  s.emissive = em;
  return s;
}`;

// ───────────────────────────── VOLT ─────────────────────────────
// Schwarzes Carbon mit gelbem Zickzack-Blitzband, Strompuls im Band, flackernde Lichtbögen
const VOLT = /* glsl */ `
vec2 ddVoltBand(vec3 p) {
  float lat = asin(clamp(p.x, -1.0, 1.0));
  float lon = atan(p.y, p.z + 1e-6);
  float zig = (abs(fract(lon * 9.0 / 6.2831853) - 0.5) * 4.0 - 1.0) * 0.14;
  return vec2(abs(lat - zig) * 0.78, lon);
}
float ddHeight(vec3 p, float px) {
  vec2 b = ddVoltBand(p);
  float band = 1.0 - smoothstep(0.1 - px, 0.1 + px, b.x);
  float rim = ddLine(b.x - 0.14, 0.011, px);
  return 0.008 * band + 0.004 * rim;
}
DDSurf ddSkin(DDCtx c) {
  DDSurf s = ddSurfDefault();
  vec3 p = c.p;
  float aa = c.px * 1.3;
  vec2 b = ddVoltBand(p);
  float band = 1.0 - smoothstep(0.1 - aa, 0.1 + aa, b.x);
  float rim = ddLine(b.x - 0.14, 0.011, aa);
  vec3 cu = ddCubeUV(p);
  vec4 hx = ddHexGrid(cu.xy * 13.0);
  float he = ddHexEdge(hx.xy);
  float hexVis = 1.0 - smoothstep(0.004, 0.012, c.px);
  float hexL = (1.0 - smoothstep(0.0, 0.07 + c.px * 16.0, he)) * hexVis;
  vec3 black = vec3(0.01, 0.01, 0.013) * (1.0 + 1.2 * hexL);
  vec3 yellow = vec3(1.0, 0.6, 0.0);
  float yel = max(band, rim);
  s.albedo = mix(black, yellow, yel);
  s.metal = mix(0.25, 0.15, yel);
  s.rough = mix(0.3 + 0.2 * hexL, 0.26, yel);
  float run = pow(0.5 + 0.5 * sin(b.y * 3.0 + uBT * 7.0), 10.0);
  s.emissive = yellow * yel * (0.2 + 1.8 * run);
  float tq = floor(uBT * 13.0);
  vec3 o = vec3(tq * 1.37, tq * 0.71, tq * 2.13);
  vec3 q = p * 2.0;
  q += vec3(ddNoise(q * 1.7 + o * 0.11), ddNoise(q * 1.7 + o * 0.13 + 5.0), ddNoise(q * 1.7 + o * 0.07 + 9.0)) * 0.22;
  float n1 = abs(ddNoise(q + o * 0.05));
  float mask = smoothstep(0.15, 0.5, ddNoise(p * 1.3 + o * 0.37));
  float arc = (1.0 - smoothstep(0.0, 0.028 + aa * 2.0, n1)) * mask;
  float arcGlow = exp(-n1 * 16.0) * mask;
  s.emissive += (vec3(1.0, 0.95, 0.75) * arc * 4.5 + vec3(1.0, 0.62, 0.04) * arcGlow * 0.5) * (1.0 - yel);
  return s;
}`;

// ───────────────────────────── TOXIN ─────────────────────────────
// Dunkler, nasser Schleim mit neongrünen Blasen, die wachsen und platzen
const TOXIN = /* glsl */ `
// x = innen, y = Kuppelhöhe, z = Kern, w = Rand
vec4 ddBubbles(vec3 p, float px) {
  float inside = 0.0, h = 0.0, core = 0.0, rimS = 0.0;
  for (int L = 0; L < 2; L++) {
    float fl = float(L);
    float sc = mix(3.1, 6.4, fl);
    vec3 v = ddCells(p * sc + fl * 7.3, 0.85);
    float ph = fract(uBT * (0.12 + 0.18 * v.z) * (1.0 + 0.8 * fl) + v.z * 7.0);
    float grow = smoothstep(0.0, 0.8, ph) * (1.0 - smoothstep(0.93, 1.0, ph));
    float r = (0.16 + 0.3 * fract(v.z * 13.0)) * grow * mix(1.0, 0.85, fl);
    float dd = (v.x - r) / sc;
    float ins = 1.0 - smoothstep(-px * 1.4, px * 1.4, dd);
    float rr = clamp(v.x / max(r, 1e-3), 0.0, 1.0);
    inside = max(inside, ins);
    h += ins * sqrt(max(0.0, 1.0 - rr * rr)) * r / sc;
    core = max(core, ins * (1.0 - rr * rr));
    rimS = max(rimS, ins * smoothstep(0.6, 1.0, rr));
  }
  return vec4(inside, h, core, rimS);
}
float ddHeight(vec3 p, float px) { return ddBubbles(p, px).y * 0.9; }
DDSurf ddSkin(DDCtx c) {
  DDSurf s = ddSurfDefault();
  vec3 p = c.p;
  float goo = ddFbm3(p * 2.6 + vec3(0.0, uBT * 0.12, 0.0));
  vec4 b = ddBubbles(p, c.px);
  vec3 acid = vec3(0.3, 1.0, 0.02);
  vec3 base = mix(vec3(0.004, 0.022, 0.006), vec3(0.02, 0.08, 0.015), clamp(0.5 + 0.6 * goo, 0.0, 1.0));
  s.albedo = mix(base, vec3(0.1, 0.4, 0.02), b.x);
  s.rough = mix(0.16, 0.06, b.x);
  s.metal = 0.0;
  float veins = smoothstep(0.25, 0.55, goo);
  s.emissive = acid * (b.x * (0.9 + 2.0 * b.z) + b.w * 1.3) + acid * veins * 0.12 * (1.0 - b.x);
  s.emissive += acid * pow(c.fres, 3.0) * 0.25;
  return s;
}`;

// ───────────────────────────── CHROME ─────────────────────────────
// Spiegelmetall mit drei präzise gefrästen Rillen
const CHROME = /* glsl */ `
vec3 ddChromeP(vec3 p) { return ddRotZ(ddRotY(p, 0.62), 0.48); }
float ddChromeG(vec3 q, float aa) { return max(max(ddLine(q.x, 0.011, aa), ddLine(q.y, 0.011, aa)), ddLine(q.z, 0.011, aa)); }
float ddHeight(vec3 p, float px) {
  vec3 q = ddChromeP(p);
  float g = ddChromeG(q, px);
  float bevel = max(max(ddLine(abs(q.x) - 0.022, 0.006, px), ddLine(abs(q.y) - 0.022, 0.006, px)), ddLine(abs(q.z) - 0.022, 0.006, px));
  return -0.008 * g - 0.002 * bevel;
}
DDSurf ddSkin(DDCtx c) {
  DDSurf s = ddSurfDefault();
  vec3 q = ddChromeP(c.p);
  float g = ddChromeG(q, c.px * 1.2);
  s.albedo = mix(vec3(0.96, 0.965, 0.98), vec3(0.12), g);
  s.metal = 1.0;
  s.rough = mix(0.04, 0.4, g);
  s.emissive = vec3(0.45, 0.75, 1.0) * g * 0.35;
  return s;
}`;

// ───────────────────────────── NEBULA ─────────────────────────────
// Glaskugel mit drehender Spiralgalaxie, Nebelwolken in mehreren Tiefen und funkelnden Sternen
const NEBULA = /* glsl */ `
#define DD_NO_BUMP
DDSurf ddSkin(DDCtx c) {
  DDSurf s = ddSurfDefault();
  vec3 p = c.p;
  vec3 rd = refract(c.rd, p, 1.0 / 1.2);
  float chord = max(-2.0 * dot(p, rd), 0.0);
  vec3 em = vec3(0.0);
  float tr = 1.0;
  for (int i = 0; i < 4; i++) {
    float t = chord * (0.1 + 0.24 * float(i));
    vec3 q = p + rd * t;
    q = ddRotY(q, uBT * 0.1 * (1.2 - 0.5 * length(q)));
    float r = length(q.xz);
    float th = atan(q.z, q.x + 1e-6);
    float arms = 0.5 + 0.5 * sin(2.0 * th - log(r + 0.04) * 4.2);
    float disk = exp(-q.y * q.y * 14.0);
    float dens = smoothstep(0.0, 0.55, ddFbm3(q * 2.5 + vec3(3.0, 0.0, 1.0)));
    float galaxy = disk * (0.25 + 0.75 * arms * arms) * exp(-r * 1.5);
    vec3 col = mix(vec3(0.32, 0.04, 0.85), vec3(1.0, 0.18, 0.55), clamp(0.5 + 0.6 * ddNoise(q * 1.6 + 9.0), 0.0, 1.0));
    col = mix(col, vec3(0.08, 0.45, 1.0), smoothstep(0.45, 0.95, r));
    em += col * (dens * 0.5 + galaxy * 1.3) * tr * 0.38;
    tr *= 0.8;
  }
  float coreD = length(cross(rd, -p));
  em += vec3(1.0, 0.72, 0.95) * exp(-coreD * coreD * 45.0) * 2.2;
  for (int L = 0; L < 2; L++) {
    vec3 q = p + rd * chord * (0.15 + 0.4 * float(L));
    float sc = 8.0 + 10.0 * float(L);
    vec3 cell = floor(q * sc);
    vec3 hh = ddHash33(cell + float(L) * 31.0);
    vec3 sp = (cell + 0.25 + 0.5 * hh) / sc;
    float d = length(q - sp) * sc;
    float bright = step(0.5, hh.z) * (0.55 + 0.45 * sin(uBT * (1.0 + 3.0 * hh.x) + hh.y * 30.0));
    em += mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.8, 0.95), hh.x) * bright * exp(-d * d * 50.0) * 3.4;
  }
  vec3 sc2 = floor(p * 45.0);
  vec3 h2 = ddHash33(sc2);
  float d2 = length(fract(p * 45.0) - 0.25 - 0.5 * h2);
  em += vec3(0.9, 0.9, 1.0) * step(0.8, h2.z) * exp(-d2 * d2 * 120.0) * 1.6 * (0.6 + 0.4 * sin(uBT * 3.0 + h2.x * 40.0));
  em += vec3(0.55, 0.2, 1.0) * pow(c.fres, 2.5) * 0.7;
  s.albedo = vec3(0.004, 0.002, 0.01);
  s.rough = 0.06;
  s.metal = 0.0;
  s.emissive = em;
  return s;
}`;

// ───────────────────────────── AURUM ─────────────────────────────
// Poliertes Gold: sechs Medaillons mit Sonnenstrahl-Gravur und Cabochon, dazwischen Schuppen-Guilloché,
// erhabene Leisten auf den Würfelkanten
const AURUM = /* glsl */ `
// x = Höhe, y = Gravurfeld (0..1, für dunkle Vertiefung), z = Cabochon, w = Medaillon innen
vec4 ddAurum(vec3 p, float px) {
  vec3 cu = ddCubeUV(p);
  vec2 uv = cu.xy;
  float aa = px * 1.6 + 0.002;
  float r = length(uv);
  float ang = atan(uv.y, uv.x + 1e-6);
  const float MR = 0.56;
  float inMed = 1.0 - smoothstep(MR - aa, MR + aa, r);
  float ring1 = ddLine(r - MR, 0.034, aa);
  float ring2 = ddLine(r - (MR - 0.095), 0.012, aa);
  float fine = 1.0 - smoothstep(0.006, 0.02, aa);
  // Sonnenstrahlen: keilförmige Rillen, nach innen auslaufend
  float rays = smoothstep(0.55, 0.95, abs(sin(ang * 12.0))) * smoothstep(0.16, 0.3, r) * fine;
  // Schuppen-Guilloché außen: versetzte Halbkreise
  vec2 sg = uv * vec2(6.0, 7.0);
  sg.x += 0.5 * mod(floor(sg.y), 2.0);
  vec2 sf = fract(sg) - vec2(0.5, 0.0);
  float scale = abs(length(sf) - 0.5);
  float scaleLine = (1.0 - smoothstep(0.04, 0.1, scale)) * fine;
  float edgeD = 1.0 - max(abs(uv.x), abs(uv.y));
  float strap = 1.0 - smoothstep(0.05 - aa, 0.05 + aa, edgeD);
  float strapLine = ddLine(edgeD - 0.024, 0.007, aa);
  float cab = 1.0 - smoothstep(0.14 - aa, 0.14 + aa, r);
  float cabH = sqrt(max(0.0, 1.0 - (r / 0.14) * (r / 0.14)));
  float raised = max(max(ring1, strap), cab);
  float field = 1.0 - raised;
  float engr = field * (inMed * (1.0 - ring2) * rays + (1.0 - inMed) * scaleLine);
  float h = 0.012 * strap + 0.012 * ring1 - 0.005 * ring2 - 0.004 * strapLine + 0.022 * cab * cabH - 0.004 * engr;
  return vec4(h, engr + ring2 + strapLine, cab, inMed);
}
float ddHeight(vec3 p, float px) { return ddAurum(p, px).x; }
DDSurf ddSkin(DDCtx c) {
  DDSurf s = ddSurfDefault();
  vec4 a = ddAurum(c.p, c.px);
  vec3 gold = vec3(1.0, 0.7, 0.24);
  vec3 rose = vec3(1.0, 0.56, 0.26);
  s.albedo = mix(gold, rose, a.w * (1.0 - a.z) * 0.35) * (1.0 - 0.45 * clamp(a.y, 0.0, 1.0));
  s.metal = 1.0;
  s.rough = mix(0.16, 0.38, clamp(a.y, 0.0, 1.0)) - 0.1 * a.z;
  vec3 cu = ddCubeUV(c.p);
  float tw = pow(max(0.0, sin(uBT * 1.3 + cu.z * 1.7)), 30.0);
  s.emissive = vec3(1.0, 0.8, 0.45) * a.z * tw * 2.0 + gold * (0.07 + 0.06 * pow(c.fres, 2.0)) * (1.0 - 0.6 * clamp(a.y, 0.0, 1.0));
  return s;
}`;

// ───────────────────────────── GRIDLINE ─────────────────────────────
// Schwarzes Glas mit Neon-Gitteradern, laufenden Pulsen, blinkenden Knoten und tieferer Gitter-Ebene
const GRIDLINE = /* glsl */ `
#define DD_NO_BUMP
float ddGridD(vec3 p, float cells) {
  vec3 cu = ddCubeUV(p);
  vec2 g = cu.xy * cells * 0.5;
  vec2 gf = abs(fract(g + 0.5) - 0.5);
  vec2 dist = gf / (cells * 0.5) * 0.785;
  return min(dist.x, dist.y);
}
DDSurf ddSkin(DDCtx c) {
  DDSurf s = ddSurfDefault();
  vec3 p = c.p;
  float aa = c.px * 1.2;
  float d = ddGridD(p, 8.0);
  float line = 1.0 - smoothstep(0.0045 - aa, 0.0045 + aa, d);
  float halo = exp(-d / 0.018);
  vec3 cu = ddCubeUV(p);
  float face = cu.z;
  vec2 g = cu.xy * 4.0;
  vec2 gfa = abs(fract(g + 0.5) - 0.5);
  bool onX = gfa.x < gfa.y;
  float idx = onX ? floor(g.x + 0.5) : floor(g.y + 0.5) + 50.0;
  float along = onX ? g.y : g.x;
  float hsh = ddHash12(vec2(idx, face * 7.0 + 3.0));
  float pul = pow(fract(along * 0.22 - uBT * (0.35 + 0.5 * hsh) + hsh * 9.0), 18.0) * step(0.35, hsh);
  float nh = ddHash12(floor(g + 0.5) + face * 13.0);
  float blink = step(0.72, nh) * (0.5 + 0.5 * sin(uBT * (2.0 + 3.0 * nh) + nh * 20.0));
  float node = (1.0 - smoothstep(0.07, 0.07 + aa * 6.0, max(gfa.x, gfa.y))) * blink;
  vec3 cyan = vec3(0.0, 0.85, 1.0);
  vec3 em = cyan * (line * (1.1 + 5.0 * pul) + halo * 0.18 + node * 2.8);
  vec3 rd = refract(c.rd, p, 1.0 / 1.45);
  float b = dot(p, rd);
  float disc = b * b - (1.0 - 0.72 * 0.72);
  if (disc > 0.0) {
    float t = -b - sqrt(disc);
    vec3 q = (p + rd * t) / 0.72;
    float d2 = ddGridD(q, 6.0);
    float l2 = 1.0 - smoothstep(0.003, 0.012 + aa * 1.5, d2);
    em += vec3(0.15, 0.25, 1.0) * l2 * 0.55;
  }
  em += vec3(0.0, 0.5, 1.0) * pow(c.fres, 3.0) * 0.35;
  s.albedo = vec3(0.003, 0.004, 0.007);
  s.rough = 0.05;
  s.metal = 0.0;
  s.emissive = em;
  return s;
}`;

// ───────────────────────────── DISCO ─────────────────────────────
// Ringe facettierter Spiegelkacheln (leicht verkippt, zart getönt) mit funkelnden Sternen
const DISCO = /* glsl */ `
#define DD_NO_BUMP
DDSurf ddSkin(DDCtx c) {
  DDSurf s = ddSurfDefault();
  vec3 p = c.p;
  float lat = asin(clamp(p.x, -1.0, 1.0));
  float lon = atan(p.y, p.z + 1e-6);
  const float N = 28.0;
  const float HP = 1.5707963;
  float st = 3.1415927 / N;
  float ring = floor((lat + HP) / st);
  float latC = (ring + 0.5) * st - HP;
  float cnt = max(3.0, floor(6.2831853 * cos(latC) / st + 0.5));
  float ls = 6.2831853 / cnt;
  float ofs = ddHash12(vec2(ring, 3.0)) * ls;
  float lo = lon + 3.1415927 + ofs;
  float cell = floor(lo / ls);
  float lonC = (cell + 0.5) * ls - 3.1415927 - ofs;
  float du = (lat - latC) / st;
  float dv = lo / ls - cell - 0.5;
  float aa = c.px / st * 1.4;
  float gap = 0.075;
  float tile = (1.0 - smoothstep(0.5 - gap - aa, 0.5 - gap + aa, abs(du))) * (1.0 - smoothstep(0.5 - gap - aa, 0.5 - gap + aa, abs(dv)));
  vec3 h = ddHash33(vec3(ring, cell, 7.0));
  vec3 nC = vec3(sin(latC), cos(latC) * sin(lonC), cos(latC) * cos(lonC));
  nC = normalize(nC + (h - 0.5) * 0.07);
  vec3 tint = mix(vec3(1.0), ddHue(h.x), 0.16 * step(0.45, h.y));
  s.albedo = mix(vec3(0.03), vec3(0.93) * tint, tile);
  s.metal = tile;
  s.rough = mix(0.7, 0.04 + 0.04 * h.z, tile);
  s.nObj = nC;
  s.nMix = tile;
  float tw = pow(max(0.0, sin(uBT * (1.5 + 3.0 * h.z) + h.x * 60.0)), 24.0) * step(0.8, h.y);
  float star = 1.0 - smoothstep(-0.02, 0.03, sdStar4(vec2(du, dv), 0.48, 0.07));
  vec3 sc = mix(vec3(1.0, 0.31, 0.85), vec3(0.6, 0.9, 1.0), step(0.5, h.x));
  s.emissive = mix(vec3(1.0), sc, 0.5) * star * tw * 6.0 + vec3(1.0, 0.31, 0.85) * tile * 0.03;
  return s;
}`;

// ───────────────────────────── PRISMA ─────────────────────────────
// Geschliffener Kristall: unregelmäßige Facetten, jede mit eigener Dünnfilm-Farbe (blickwinkelabhängig),
// funkelnde Regenbogen-Kanten
const PRISMA = /* glsl */ `
#define DD_NO_BUMP
DDSurf ddSkin(DDCtx c) {
  DDSurf s = ddSurfDefault();
  vec3 p = c.p;
  vec3 cp;
  vec3 v = ddVoronoi(p * 3.0, 0.8, cp);
  float aa = c.px * 3.0 * 1.4;
  float edge = 1.0 - smoothstep(0.0, 0.03 + aa, v.x);
  vec3 fn = normalize(cp + 1e-4);
  s.nObj = fn;
  s.nMix = 0.9 * (1.0 - edge);
  // Dünnfilm-Näherung: Schichtdicke je Facette, optischer Weg hängt vom Blickwinkel ab
  float cosT = clamp(abs(dot(c.rd, fn)), 0.0, 1.0);
  float thick = 0.35 + 0.9 * fract(v.z * 3.7 + 0.12 * sin(uBT * 0.7 + v.z * 20.0));
  float phase = thick * (0.55 + 0.45 * cosT) * 2.2 + uBT * 0.03;
  vec3 film = ddHue(phase);
  film = mix(vec3(1.0), film, 0.75);
  s.albedo = film * 0.95;
  s.metal = 0.75;
  s.rough = 0.05;
  vec3 rainbow = ddHue(fract(v.z + uBT * 0.04 + dot(p, vec3(0.25, 0.4, 0.15))));
  float tw = pow(max(0.0, sin(uBT * (1.0 + 2.0 * v.z) + v.z * 50.0)), 20.0);
  s.emissive = rainbow * (0.08 + 0.3 * pow(c.fres, 2.0)) + mix(vec3(1.0), rainbow, 0.5) * edge * 1.6 + rainbow * tw * 1.6 * (1.0 - edge) + vec3(0.8, 0.9, 1.0) * pow(c.fres, 4.0) * 0.5;
  return s;
}`;

// ───────────────────────────── SOLARIS ─────────────────────────────
// Kleine Sonne: Granulation, Plasmaströme, Sonnenflecken, Filamente (+ Korona als Extra)
const SOLARIS = /* glsl */ `
#define DD_NO_BUMP
DDSurf ddSkin(DDCtx c) {
  DDSurf s = ddSurfDefault();
  vec3 p = c.p;
  vec3 wq = vec3(ddNoise(p * 2.5 + uBT * 0.15), ddNoise(p * 2.5 + 4.0 - uBT * 0.12), ddNoise(p * 2.5 + 8.0));
  vec3 g1 = ddCells(p * 6.5 + wq * 0.4 + vec3(0.0, 0.0, uBT * 0.2), 0.95);
  float gran = smoothstep(0.0, 0.45, g1.y - g1.x);
  float pl = ddFbm(p * 2.2 + vec3(uBT * 0.07, -uBT * 0.05, 0.0));
  float pl2 = ddFbm3(p * 4.5 - vec3(0.0, uBT * 0.14, 0.0));
  float heat = 0.5 + 0.32 * pl + 0.18 * pl2 + 0.22 * gran;
  float spot = smoothstep(0.5, 0.7, ddNoise(p * 1.4 + 4.0));
  heat -= spot * 0.45;
  heat *= 0.8 + 0.2 * (1.0 - c.fres);
  vec3 col = mix(vec3(0.9, 0.12, 0.0), vec3(1.0, 0.42, 0.02), smoothstep(0.15, 0.45, heat));
  col = mix(col, vec3(1.0, 0.78, 0.25), smoothstep(0.45, 0.7, heat));
  col = mix(col, vec3(1.0, 0.95, 0.75), smoothstep(0.72, 0.95, heat));
  float fil = max(1.0 - abs(ddNoise(p * 3.2 + vec3(uBT * 0.25, 0.0, -uBT * 0.2))), 0.0);
  s.emissive = col * (0.7 + 1.6 * clamp(heat, 0.0, 1.2)) + vec3(1.0, 0.75, 0.35) * pow(fil, 14.0) * 1.8;
  s.albedo = vec3(0.25, 0.1, 0.01);
  s.rough = 0.85;
  s.metal = 0.0;
  return s;
}`;

// ───────────────────────────── PHANTOM ─────────────────────────────
// Dunkelviolett mit wirbelndem Rauch, leuchtenden Schleiern und Samt-Glanz (+ Schatten-Aura als Extra)
const PHANTOM = /* glsl */ `
#define DD_NO_BUMP
DDSurf ddSkin(DDCtx c) {
  DDSurf s = ddSurfDefault();
  vec3 p = c.p;
  vec3 q = p * 1.9;
  vec3 w1 = vec3(ddFbm3(q + vec3(0.0, uBT * 0.15, 0.0)), ddFbm3(q + vec3(5.2, 1.3 - uBT * 0.1, 2.8)), ddFbm3(q + vec3(2.1, 7.7, uBT * 0.12)));
  float smoke = ddFbm(q + w1 * 2.2 + vec3(0.0, -uBT * 0.22, 0.0));
  float wisp = smoothstep(0.0, 0.7, smoke);
  float fil = clamp(1.0 - abs(smoke * 4.0 - 0.8), 0.0, 1.0);
  fil = pow(fil, 9.0);
  float fil2 = pow(clamp(1.0 - abs(smoke * 4.0 + 0.6), 0.0, 1.0), 14.0);
  s.albedo = mix(vec3(0.005, 0.002, 0.012), vec3(0.045, 0.02, 0.09), wisp);
  s.rough = mix(0.55, 0.35, wisp);
  s.metal = 0.0;
  vec3 violet = vec3(0.36, 0.1, 1.0);
  s.emissive = (violet * wisp * wisp * 0.3 + vec3(0.75, 0.45, 1.0) * fil * 1.6 + vec3(0.3, 0.2, 0.9) * fil2 * 0.8) * (0.7 + 0.3 * sin(uBT * 1.3 + smoke * 4.0));
  return s;
}`;

// Augen-Formen: 0 Pille, 1 rund, 2 schräg/entschlossen, 3 Raute, 4 Stern, 5 Pixel-Quadrat, 6 Schlitz, 7 Sichel
export const SKIN_ART = {
  domnic: {
    shell: { glsl: DOMNIC, bump: 1.0, params: { clearcoat: 1, envIntensity: 1.0 } },
    face: { eye: '#5ff4ff', eyeHot: '#e8ffff', shape: 0, eyeI: 2.8, tint: '#020611', rim: '#9fb6d8', rimGlow: '#29c8ff', visor: [0.98, 0.33, 0.03, 0.26] },
    accent: '#39e6ff', accent2: '#1f6bff',
  },
  magma: {
    shell: { glsl: MAGMA, bump: 1.2, params: { envIntensity: 0.6 } },
    face: { eye: '#ffb030', eyeHot: '#fff3c0', shape: 2, eyeI: 3.0, tint: '#0a0302', rim: '#3a2620', rimGlow: '#ff5a1f', visor: [0.98, 0.3, 0.02, 0.18] },
    accent: '#ff5a1f', accent2: '#ffb020',
  },
  frost: {
    shell: { glsl: FROST, bump: 0.8, params: { clearcoat: 1, envIntensity: 1.2 } },
    face: { eye: '#bff3ff', eyeHot: '#ffffff', shape: 1, eyeI: 2.6, tint: '#03101e', rim: '#d8f1ff', rimGlow: '#8fe0ff', visor: [0.96, 0.33, 0.03, 0.3] },
    accent: '#7fd4ff', accent2: '#e0f6ff',
  },
  volt: {
    shell: { glsl: VOLT, bump: 1.0, params: { clearcoat: 0.8 } },
    face: { eye: '#ffe23a', eyeHot: '#fffbe0', shape: 2, eyeI: 3.0, tint: '#050505', rim: '#2a2a30', rimGlow: '#ffd21a', visor: [0.98, 0.31, 0.03, 0.12] },
    accent: '#ffe23a', accent2: '#ffffff',
  },
  toxin: {
    shell: { glsl: TOXIN, bump: 1.0, params: { clearcoat: 1 } },
    face: { eye: '#9dff3a', eyeHot: '#f0ffd0', shape: 7, eyeI: 2.8, tint: '#020a03', rim: '#24402a', rimGlow: '#7dff3a', visor: [0.97, 0.33, 0.03, 0.3] },
    accent: '#7dff3a', accent2: '#d4ff4a',
  },
  chrome: {
    shell: { glsl: CHROME, bump: 1.0, params: { envIntensity: 1.25 } },
    face: { eye: '#9fd8ff', eyeHot: '#ffffff', shape: 0, eyeI: 2.6, tint: '#04060a', rim: '#e6e9ef', rimGlow: '#9fd8ff', visor: [0.98, 0.32, 0.03, 0.22] },
    accent: '#c9d6ff', accent2: '#8a93a6',
  },
  nebula: {
    shell: { glsl: NEBULA, bump: 0, params: { clearcoat: 1 } },
    face: { eye: '#f1a8ff', eyeHot: '#ffffff', shape: 1, eyeI: 2.7, tint: '#07031a', rim: '#4a3a78', rimGlow: '#c45bff', visor: [0.97, 0.33, 0.03, 0.3] },
    accent: '#c45bff', accent2: '#5b8bff',
  },
  aurum: {
    shell: { glsl: AURUM, bump: 1.0, params: { envIntensity: 1.25 } },
    face: { eye: '#ffd96b', eyeHot: '#fffbe8', shape: 3, eyeI: 2.6, tint: '#0b0702', rim: '#ffd34d', rimGlow: '#ffb22e', visor: [0.98, 0.31, 0.03, 0.2] },
    accent: '#ffd34d', accent2: '#ff9f2a',
  },
  gridline: {
    shell: { glsl: GRIDLINE, bump: 0, params: { clearcoat: 1 } },
    face: { eye: '#00f0ff', eyeHot: '#d8ffff', shape: 5, eyeI: 2.8, tint: '#010306', rim: '#1a2630', rimGlow: '#00f0ff', visor: [0.98, 0.3, 0.03, 0.06] },
    accent: '#00f0ff', accent2: '#3d5bff',
  },
  disco: {
    shell: { glsl: DISCO, bump: 0, params: { envIntensity: 1.35 } },
    face: { eye: '#ff7be6', eyeHot: '#ffffff', shape: 4, eyeI: 3.0, tint: '#0a030c', rim: '#e8e8f2', rimGlow: '#ff4fd8', visor: [0.98, 0.33, 0.03, 0.28] },
    accent: '#ff4fd8', accent2: '#7af7ff',
  },
  prisma: {
    shell: { glsl: PRISMA, bump: 0, params: { clearcoat: 1, sheen: 0.4, envIntensity: 1.2 } },
    face: { eye: '#ffffff', eyeHot: '#ffffff', shape: 3, eyeI: 2.5, tint: '#060812', rim: '#f4f6ff', rimGlow: '#7af7ff', visor: [0.97, 0.33, 0.03, 0.28], rainbow: 1 },
    accent: '#7af7ff', accent2: '#ff7be6',
  },
  solaris: {
    shell: { glsl: SOLARIS, bump: 0, params: { envIntensity: 0.3 } },
    face: { eye: '#fff6c8', eyeHot: '#ffffff', shape: 2, eyeI: 2.4, tint: '#1a0700', rim: '#ff9a2a', rimGlow: '#fff3a0', visor: [0.97, 0.3, 0.03, 0.2] },
    accent: '#ffb020', accent2: '#fff3a0',
    extras: ['corona'],
  },
  phantom: {
    shell: { glsl: PHANTOM, bump: 0, params: { sheen: 1, clearcoat: 0.4 } },
    face: { eye: '#d9b8ff', eyeHot: '#ffffff', shape: 6, eyeI: 2.8, tint: '#030108', rim: '#2b1c48', rimGlow: '#8f5bff', visor: [0.97, 0.3, 0.03, 0.24] },
    accent: '#8f5bff', accent2: '#3b1a7a',
    extras: ['shade'],
  },
};
