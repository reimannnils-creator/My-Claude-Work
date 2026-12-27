// Eigene Inferenz fuer alphart und visot (WASM SIMD). Gewichte int8 je Zeile, Aktivierungen int16.
//   clang --target=wasm32 -O3 -msimd128 -mbulk-memory -nostdlib -Wl,--no-entry -Wl,--max-memory=4294967296 -o kern.wasm kern.c
#include <wasm_simd128.h>
#define EX(n) __attribute__((export_name(#n)))
typedef unsigned long usize;
extern unsigned char __heap_base;
static usize hp;
EX(alloc) void *alloc(usize n) {
  if (!hp) hp = (usize)&__heap_base;
  usize p = (hp + 15) & ~15UL; hp = p + n;
  usize need = (hp + 65535) >> 16, have = __builtin_wasm_memory_size(0);
  if (need > have && __builtin_wasm_memory_grow(0, need - have) == (usize)-1) return 0;
  return (void *)p;
}

typedef struct { const signed char *w; const float *s; int r, c; } Mat;
typedef struct { const float *g1, *g2, *g3; Mat q, kv, o, w1, w2, cq, ckv, co; } Schicht;
static Schicht S[3][16];                       // 0 alphart, 1 visot-Encoder, 2 visot-Decoder
static Mat E, CONV[3];
static const float *SLOT, *CB[3], *POS, *GN[2];  // GN: 0 Ausgang, 1 Encoder
static int D, H, FF, NL, NE, ND, TXT, MAXP;
static float *COS, *SIN, *KC, *VC, *CK, *CV, *ENC, *LOG;

EX(set_mat) void set_mat(int g, int l, int f, const signed char *w, const float *s, int r, int c) {
  Mat m = {w, s, r, c};
  if (g == 3) { if (f == 0) E = m; else CONV[f - 1] = m; return; }
  Mat *p = &S[g][l].q; p[f] = m;
}
EX(set_vec) void set_vec(int g, int l, int f, const float *p) {
  if (g == 3) { if (f == 0) SLOT = p; else if (f == 1) POS = p; else if (f < 4) GN[f - 2] = p; else CB[f - 4] = p; return; }
  (&S[g][l].g1)[f] = p;
}

static inline v128_t vexp(v128_t x) {
  x = wasm_f32x4_max(wasm_f32x4_min(x, wasm_f32x4_splat(88.f)), wasm_f32x4_splat(-87.f));
  v128_t k = wasm_f32x4_nearest(wasm_f32x4_mul(x, wasm_f32x4_splat(1.44269504f)));
  v128_t r = wasm_f32x4_sub(wasm_f32x4_sub(x, wasm_f32x4_mul(k, wasm_f32x4_splat(0.693359375f))), wasm_f32x4_mul(k, wasm_f32x4_splat(-2.12194440e-4f)));
  v128_t p = wasm_f32x4_splat(1.f / 720);
  const float co[6] = {1.f / 120, 1.f / 24, 1.f / 6, .5f, 1.f, 1.f};
  for (int i = 0; i < 6; i++) p = wasm_f32x4_add(wasm_f32x4_mul(p, r), wasm_f32x4_splat(co[i]));
  v128_t e = wasm_i32x4_shl(wasm_i32x4_add(wasm_i32x4_trunc_sat_f32x4(k), wasm_i32x4_splat(127)), 23);
  return wasm_f32x4_mul(p, e);
}
static inline float fexp(float x) { return wasm_f32x4_extract_lane(vexp(wasm_f32x4_splat(x)), 0); }
static inline float summe(v128_t a) { return wasm_f32x4_extract_lane(a, 0) + wasm_f32x4_extract_lane(a, 1) + wasm_f32x4_extract_lane(a, 2) + wasm_f32x4_extract_lane(a, 3); }
static float dot(const float *a, const float *b, int n) {
  v128_t s = wasm_f32x4_splat(0);
  for (int i = 0; i < n; i += 4) s = wasm_f32x4_add(s, wasm_f32x4_mul(wasm_v128_load(a + i), wasm_v128_load(b + i)));
  return summe(s);
}

static short qx[4096] __attribute__((aligned(16)));
static float quant(const float *x, int n) {
  float m = 0; int i = 0; v128_t mx = wasm_f32x4_splat(0);
  for (; i + 4 <= n; i += 4) mx = wasm_f32x4_max(mx, wasm_f32x4_abs(wasm_v128_load(x + i)));
  for (int k = 0; k < 4; k++) { float v = ((float *)&mx)[k]; if (v > m) m = v; }
  for (; i < n; i++) { float v = __builtin_fabsf(x[i]); if (v > m) m = v; }
  if (!(m > 0)) { for (i = 0; i < n; i++) qx[i] = 0; return 0; }
  float inv = 16000.f / m; v128_t vi = wasm_f32x4_splat(inv);
  for (i = 0; i + 8 <= n; i += 8) {
    v128_t a = wasm_i32x4_trunc_sat_f32x4(wasm_f32x4_nearest(wasm_f32x4_mul(wasm_v128_load(x + i), vi)));
    v128_t b = wasm_i32x4_trunc_sat_f32x4(wasm_f32x4_nearest(wasm_f32x4_mul(wasm_v128_load(x + i + 4), vi)));
    wasm_v128_store(qx + i, wasm_i16x8_narrow_i32x4(a, b));
  }
  for (; i < n; i++) qx[i] = (short)__builtin_nearbyintf(x[i] * inv);
  return m / 16000.f;
}
static inline int isum(v128_t a) { return wasm_i32x4_extract_lane(a, 0) + wasm_i32x4_extract_lane(a, 1) + wasm_i32x4_extract_lane(a, 2) + wasm_i32x4_extract_lane(a, 3); }
#define MAC(acc, wp) { v128_t w_ = wasm_v128_load((wp) + i); \
  acc = wasm_i32x4_add(acc, wasm_i32x4_dot_i16x8(wasm_i16x8_extend_low_i8x16(w_), qa)); \
  acc = wasm_i32x4_add(acc, wasm_i32x4_dot_i16x8(wasm_i16x8_extend_high_i8x16(w_), qb)); }
static void matvec(const Mat *M, const float *x, float *y, int rows) {
  int n = M->c, n16 = n & ~15; float xs = quant(x, n); int r = 0;
  for (; r + 4 <= rows; r += 4) {
    const signed char *w0 = M->w + (usize)r * n, *w1 = w0 + n, *w2 = w1 + n, *w3 = w2 + n;
    v128_t a = wasm_i32x4_splat(0), b = a, c = a, d = a; int i = 0;
    for (; i < n16; i += 16) { v128_t qa = wasm_v128_load(qx + i), qb = wasm_v128_load(qx + i + 8); MAC(a, w0) MAC(b, w1) MAC(c, w2) MAC(d, w3) }
    int s0 = isum(a), s1 = isum(b), s2 = isum(c), s3 = isum(d);
    for (; i < n; i++) { s0 += w0[i] * qx[i]; s1 += w1[i] * qx[i]; s2 += w2[i] * qx[i]; s3 += w3[i] * qx[i]; }
    y[r] = s0 * xs * M->s[r]; y[r + 1] = s1 * xs * M->s[r + 1]; y[r + 2] = s2 * xs * M->s[r + 2]; y[r + 3] = s3 * xs * M->s[r + 3];
  }
  for (; r < rows; r++) {
    const signed char *w0 = M->w + (usize)r * n; v128_t a = wasm_i32x4_splat(0); int i = 0;
    for (; i < n16; i += 16) { v128_t qa = wasm_v128_load(qx + i), qb = wasm_v128_load(qx + i + 8); MAC(a, w0) }
    int s0 = isum(a); for (; i < n; i++) s0 += w0[i] * qx[i];
    y[r] = s0 * xs * M->s[r];
  }
}

static void norm(const float *g, const float *x, float *y, int n) {
  float s = 1.f / __builtin_sqrtf(dot(x, x, n) / n + 1e-6f); v128_t vs = wasm_f32x4_splat(s);
  for (int i = 0; i < n; i += 4) wasm_v128_store(y + i, wasm_f32x4_mul(wasm_v128_load(g + i), wasm_f32x4_mul(wasm_v128_load(x + i), vs)));
}
static void plus(float *x, const float *y, int n) { for (int i = 0; i < n; i += 4) wasm_v128_store(x + i, wasm_f32x4_add(wasm_v128_load(x + i), wasm_v128_load(y + i))); }
static void zeile(const Mat *m, int t, float *y) { const signed char *w = m->w + (usize)t * m->c; for (int i = 0; i < m->c; i++) y[i] = w[i] * m->s[t]; }

static float hb[4096] __attribute__((aligned(16))), ub[4096] __attribute__((aligned(16))), ob[2048] __attribute__((aligned(16)));
static float qb_[1024] __attribute__((aligned(16))), kvb[2048] __attribute__((aligned(16))), sc[1024];

static void ffn(const Schicht *s, float *x) {
  norm(s->g2, x, hb, D); matvec(&s->w1, hb, ub, 2 * FF);
  v128_t one = wasm_f32x4_splat(1.f);
  for (int i = 0; i < FF; i += 4) {
    v128_t g = wasm_v128_load(ub + i), u = wasm_v128_load(ub + FF + i);
    v128_t sig = wasm_f32x4_div(one, wasm_f32x4_add(one, vexp(wasm_f32x4_neg(g))));
    wasm_v128_store(ub + i, wasm_f32x4_mul(wasm_f32x4_mul(g, sig), u));
  }
  matvec(&s->w2, ub, ob, D); plus(x, ob, D);
}
static void drehe(float *x, int pos) {
  int hd = D / H; const float *c = COS + (usize)pos * (hd / 2), *s = SIN + (usize)pos * (hd / 2);
  for (int h = 0; h < H; h++) for (int i = 0; i < hd / 2; i++) { float a = x[h * hd + 2 * i], b = x[h * hd + 2 * i + 1]; x[h * hd + 2 * i] = a * c[i] - b * s[i]; x[h * hd + 2 * i + 1] = a * s[i] + b * c[i]; }
}
// Aufmerksamkeit: q (D) ueber n Schluessel/Werte (je D), Ergebnis in out
static void schau(const float *q, const float *K, const float *V, int n, float *out) {
  int hd = D / H; float f = 1.f / __builtin_sqrtf((float)hd);
  for (int h = 0; h < H; h++) {
    float mx = -1e30f;
    for (int t = 0; t < n; t++) { sc[t] = dot(q + h * hd, K + (usize)t * D + h * hd, hd) * f; if (sc[t] > mx) mx = sc[t]; }
    float z = 0; for (int t = 0; t < n; t++) { sc[t] = fexp(sc[t] - mx); z += sc[t]; }
    float *o = out + h * hd; for (int i = 0; i < hd; i++) o[i] = 0;
    for (int t = 0; t < n; t++) {
      v128_t p = wasm_f32x4_splat(sc[t] / z); const float *v = V + (usize)t * D + h * hd;
      for (int i = 0; i < hd; i += 4) wasm_v128_store(o + i, wasm_f32x4_add(wasm_v128_load(o + i), wasm_f32x4_mul(p, wasm_v128_load(v + i))));
    }
  }
}
static float attb[1024] __attribute__((aligned(16)));
static void selbst(const Schicht *s, float *x, float *K, float *V, int pos) {
  norm(s->g1, x, hb, D); matvec(&s->q, hb, qb_, D); matvec(&s->kv, hb, kvb, 2 * D);
  drehe(qb_, pos); drehe(kvb, pos);
  __builtin_memcpy(K + (usize)pos * D, kvb, D * 4); __builtin_memcpy(V + (usize)pos * D, kvb + D, D * 4);
  schau(qb_, K, V, pos + 1, attb); matvec(&s->o, attb, ob, D); plus(x, ob, D);
}

static float xb[1024] __attribute__((aligned(16))), nb[1024] __attribute__((aligned(16)));
static int CACHES;
// Aufbau: art 0 = alphart, 1 = visot. caches = Anzahl paralleler Folgen.
EX(aufbau) float *aufbau(int art, int d, int h, int ff, int nl, int ne, int txt, int maxp, int caches) {
  D = d; H = h; FF = ff; NL = nl; NE = ne; TXT = txt; MAXP = maxp; CACHES = caches;
  usize je = (usize)nl * maxp * d;
  KC = alloc(je * caches * 4); VC = alloc(je * caches * 4);
  COS = alloc((usize)maxp * (d / h / 2) * 4); SIN = alloc((usize)maxp * (d / h / 2) * 4);
  LOG = alloc((usize)txt * 4);
  if (art == 1) { CK = alloc((usize)nl * 256 * d * 4); CV = alloc((usize)nl * 256 * d * 4); ENC = alloc((usize)256 * d * 4); }
  return LOG;
}
EX(cos_tab) float *cos_tab(void) { return COS; }
EX(sin_tab) float *sin_tab(void) { return SIN; }
EX(kopiere) void kopiere(int von, int nach, int n) {
  for (int l = 0; l < NL; l++) {
    usize a = ((usize)von * NL + l) * MAXP * D, b = ((usize)nach * NL + l) * MAXP * D;
    __builtin_memcpy(KC + b, KC + a, (usize)n * D * 4); __builtin_memcpy(VC + b, VC + a, (usize)n * D * 4);
  }
}

// ein Token alphart -> Logits (TXT0 Stueck)
EX(schritt_a) float *schritt_a(int token, int slot, int pos, int cache) {
  zeile(&E, token, xb); for (int i = 0; i < D; i++) xb[i] += SLOT[slot * D + i];
  for (int l = 0; l < NL; l++) {
    usize o = ((usize)cache * NL + l) * MAXP * D;
    selbst(&S[0][l], xb, KC + o, VC + o, pos); ffn(&S[0][l], xb);
  }
  norm(GN[0], xb, nb, D); matvec(&E, nb, LOG, TXT);
  return LOG;
}

static inline float gelu(float x) {   // exakt ueber erf (Abramowitz/Stegun 7.1.26)
  float z = __builtin_fabsf(x) * 0.70710678f, t = 1.f / (1.f + 0.3275911f * z);
  float e = 1.f - ((((1.061405429f * t - 1.453152027f) * t + 1.421413741f) * t - 0.284496736f) * t + 0.254829592f) * t * fexp(-z * z);
  return 0.5f * x * (1.f + (x < 0 ? -e : e));
}
static void falte(int k, const float *in, int ci, int n, float *out) {   // 3x3, Schritt 2, Rand 1
  static float patch[4096] __attribute__((aligned(16))), res[1024] __attribute__((aligned(16)));
  int m = n / 2, co = CONV[k].r;
  for (int y = 0; y < m; y++) for (int x = 0; x < m; x++) {
    int p = 0;
    for (int c = 0; c < ci; c++) for (int ky = -1; ky <= 1; ky++) for (int kx = -1; kx <= 1; kx++) {
      int yy = 2 * y + ky, xx = 2 * x + kx;
      patch[p++] = (yy < 0 || xx < 0 || yy >= n || xx >= n) ? 0 : in[((usize)c * n + yy) * n + xx];
    }
    matvec(&CONV[k], patch, res, co);
    for (int c = 0; c < co; c++) { float v = res[c] + CB[k][c]; out[((usize)c * m + y) * m + x] = k < 2 ? gelu(v) : v; }
  }
}
// Bild 3x128x128 (-1..1) -> Encoder + Quer-Schluessel
EX(kodiere_bild) void kodiere_bild(const float *bild) {
  static float *a, *b, *c, *K, *V, *Q;
  if (!a) { a = alloc((usize)CONV[0].r * 64 * 64 * 4); b = alloc((usize)CONV[1].r * 32 * 32 * 4); c = alloc((usize)D * 16 * 16 * 4); K = alloc((usize)256 * D * 4); V = alloc((usize)256 * D * 4); Q = alloc((usize)256 * D * 4); }
  falte(0, bild, 3, 128, a); falte(1, a, CONV[0].r, 64, b); falte(2, b, CONV[1].r, 32, c);
  for (int i = 0; i < 256; i++) for (int j = 0; j < D; j++) ENC[i * D + j] = c[j * 256 + i] + POS[i * D + j];
  for (int l = 0; l < NE; l++) {
    const Schicht *s = &S[1][l];
    for (int i = 0; i < 256; i++) {
      norm(s->g1, ENC + i * D, hb, D); matvec(&s->q, hb, Q + i * D, D); matvec(&s->kv, hb, kvb, 2 * D);
      __builtin_memcpy(K + i * D, kvb, D * 4); __builtin_memcpy(V + i * D, kvb + D, D * 4);
    }
    for (int i = 0; i < 256; i++) { schau(Q + i * D, K, V, 256, attb); matvec(&s->o, attb, ob, D); plus(ENC + i * D, ob, D); ffn(s, ENC + i * D); }
  }
  for (int i = 0; i < 256; i++) { norm(GN[1], ENC + i * D, nb, D); __builtin_memcpy(ENC + i * D, nb, D * 4); }
  for (int l = 0; l < NL; l++) for (int i = 0; i < 256; i++) {
    matvec(&S[2][l].ckv, ENC + i * D, kvb, 2 * D);
    __builtin_memcpy(CK + ((usize)l * 256 + i) * D, kvb, D * 4); __builtin_memcpy(CV + ((usize)l * 256 + i) * D, kvb + D, D * 4);
  }
}
// ein Token visot -> Logits (ganzes Textvokabular)
EX(schritt_b) float *schritt_b(int token, int pos, int cache) {
  zeile(&E, token, xb);
  for (int l = 0; l < NL; l++) {
    const Schicht *s = &S[2][l]; usize o = ((usize)cache * NL + l) * MAXP * D;
    selbst(s, xb, KC + o, VC + o, pos);
    norm(s->g3, xb, hb, D); matvec(&s->cq, hb, qb_, D);
    schau(qb_, CK + (usize)l * 256 * D, CV + (usize)l * 256 * D, 256, attb); matvec(&s->co, attb, ob, D); plus(xb, ob, D);
    ffn(s, xb);
  }
  norm(GN[0], xb, nb, D); matvec(&E, nb, LOG, TXT);
  return LOG;
}
