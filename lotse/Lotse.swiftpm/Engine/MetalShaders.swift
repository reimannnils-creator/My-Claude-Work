// MetalShaders.swift – Metal-Kernel der lokalen KI-Engine.
// Wird zur Laufzeit mit MTLDevice.makeLibrary(source:) kompiliert (funktioniert
// ohne Xcode, also auch in Swift Playgrounds).
// Alle Kernel teilen dieselbe Signatur (KARGS) und dieselbe Parameter-Struktur,
// damit der Host-Code einfach bleibt. Parameterbelegung steht bei jedem Kernel.

enum MetalShaders {
    /// Gemeinsame Definitionen (Parameter, Hilfsfunktionen, Dequantisierung).
    static let common: String = #"""
#include <metal_stdlib>
using namespace metal;

struct KParams {
    uint u[16];
    float f[8];
};

#define KARGS device uchar* B0 [[buffer(0)]], device uchar* B1 [[buffer(1)]], device uchar* B2 [[buffer(2)]], device uchar* B3 [[buffer(3)]], device uchar* B4 [[buffer(4)]], constant KParams& P [[buffer(5)]], uint3 tg [[threadgroup_position_in_grid]], uint3 tp [[thread_position_in_threadgroup]], uint3 tn [[threads_per_threadgroup]], uint sg [[simdgroup_index_in_threadgroup]], uint ln [[thread_index_in_simdgroup]]

#define T_F32 0u
#define T_F16 1u
#define T_Q4_0 2u
#define T_Q4_1 3u
#define T_Q5_0 6u
#define T_Q5_1 7u
#define T_Q8_0 8u
#define T_Q2_K 10u
#define T_Q3_K 11u
#define T_Q4_K 12u
#define T_Q5_K 13u
#define T_Q6_K 14u
#define T_IQ4_NL 20u
#define T_IQ4_XS 23u
#define T_BF16 30u

constant float kIQ4NL[16] = {-127.0f, -104.0f, -83.0f, -65.0f, -49.0f, -35.0f, -22.0f, -10.0f, 1.0f, 13.0f, 25.0f, 38.0f, 53.0f, 69.0f, 89.0f, 113.0f};

inline float ld_half(device const uchar* p) {
    ushort v = ushort(p[0]) | (ushort(p[1]) << 8);
    return float(as_type<half>(v));
}

inline uint ld_u32(device const uchar* p) {
    return uint(p[0]) | (uint(p[1]) << 8) | (uint(p[2]) << 16) | (uint(p[3]) << 24);
}

inline void scale_min_k4(uint j, device const uchar* q, thread float& sc, thread float& mn) {
    if (j < 4) {
        sc = float(q[j] & 63);
        mn = float(q[j + 4] & 63);
    } else {
        sc = float((q[j + 4] & 15) | ((q[j - 4] >> 6) << 4));
        mn = float((q[j + 4] >> 4) | ((q[j] >> 6) << 4));
    }
}

// Dequantisiert den Teilblock `sb` (32 Werte) einer Zeile nach w[0..31].
inline void dq32(uint type, device const uchar* row, uint sb, thread float* w) {
    if (type == T_Q8_0) {
        device const uchar* b = row + sb * 34;
        float d = ld_half(b);
        device const char* qs = (device const char*)(b + 2);
        for (uint i = 0; i < 32; i++) w[i] = float(qs[i]) * d;
    } else if (type == T_Q4_0) {
        device const uchar* b = row + sb * 18;
        float d = ld_half(b);
        device const uchar* qs = b + 2;
        for (uint j = 0; j < 16; j++) {
            w[j] = (float(qs[j] & 15) - 8.0f) * d;
            w[j + 16] = (float(qs[j] >> 4) - 8.0f) * d;
        }
    } else if (type == T_Q4_1) {
        device const uchar* b = row + sb * 20;
        float d = ld_half(b);
        float m = ld_half(b + 2);
        device const uchar* qs = b + 4;
        for (uint j = 0; j < 16; j++) {
            w[j] = float(qs[j] & 15) * d + m;
            w[j + 16] = float(qs[j] >> 4) * d + m;
        }
    } else if (type == T_Q5_0) {
        device const uchar* b = row + sb * 22;
        float d = ld_half(b);
        uint qh = ld_u32(b + 2);
        device const uchar* qs = b + 6;
        for (uint j = 0; j < 16; j++) {
            uint xh0 = ((qh >> j) << 4) & 16u;
            uint xh1 = (qh >> (j + 12)) & 16u;
            w[j] = (float((uint(qs[j]) & 15u) | xh0) - 16.0f) * d;
            w[j + 16] = (float((uint(qs[j]) >> 4) | xh1) - 16.0f) * d;
        }
    } else if (type == T_Q5_1) {
        device const uchar* b = row + sb * 24;
        float d = ld_half(b);
        float m = ld_half(b + 2);
        uint qh = ld_u32(b + 4);
        device const uchar* qs = b + 8;
        for (uint j = 0; j < 16; j++) {
            uint xh0 = ((qh >> j) << 4) & 16u;
            uint xh1 = (qh >> (j + 12)) & 16u;
            w[j] = float((uint(qs[j]) & 15u) | xh0) * d + m;
            w[j + 16] = float((uint(qs[j]) >> 4) | xh1) * d + m;
        }
    } else if (type == T_Q4_K) {
        uint s = sb % 8;
        device const uchar* b = row + (sb / 8) * 144;
        float d = ld_half(b);
        float dmin = ld_half(b + 2);
        float sc; float mn;
        scale_min_k4(s, b + 4, sc, mn);
        float d1 = d * sc;
        float m1 = dmin * mn;
        device const uchar* q = b + 16 + 32 * (s / 2);
        uint shift = (s % 2) * 4;
        for (uint l = 0; l < 32; l++) w[l] = d1 * float((q[l] >> shift) & 15) - m1;
    } else if (type == T_Q5_K) {
        uint s = sb % 8;
        device const uchar* b = row + (sb / 8) * 176;
        float d = ld_half(b);
        float dmin = ld_half(b + 2);
        float sc; float mn;
        scale_min_k4(s, b + 4, sc, mn);
        float d1 = d * sc;
        float m1 = dmin * mn;
        device const uchar* qh = b + 16;
        device const uchar* ql = b + 48 + 32 * (s / 2);
        uint shift = (s % 2) * 4;
        uint bit = 1u << s;
        for (uint l = 0; l < 32; l++) {
            float v = float((ql[l] >> shift) & 15) + ((uint(qh[l]) & bit) != 0 ? 16.0f : 0.0f);
            w[l] = d1 * v - m1;
        }
    } else if (type == T_Q6_K) {
        uint s = sb % 8;
        device const uchar* b = row + (sb / 8) * 210;
        uint half_ = s / 4;
        uint qq = s % 4;
        device const uchar* ql = b + 64 * half_ + ((qq == 1 || qq == 3) ? 32 : 0);
        device const uchar* qh = b + 128 + 32 * half_;
        device const char* scales = (device const char*)(b + 192) + 8 * half_ + 2 * qq;
        float d = ld_half(b + 208);
        uint nshift = (qq >= 2) ? 4 : 0;
        uint hshift = 2 * qq;
        for (uint l = 0; l < 32; l++) {
            int q = int(((ql[l] >> nshift) & 15) | (((qh[l] >> hshift) & 3) << 4)) - 32;
            w[l] = d * float(scales[l / 16]) * float(q);
        }
    } else if (type == T_Q2_K) {
        uint s = sb % 8;
        device const uchar* b = row + (sb / 8) * 84;
        uint n = s / 4;
        uint j = s % 4;
        device const uchar* q = b + 16 + 32 * n;
        float d = ld_half(b + 80);
        float dmin = ld_half(b + 82);
        uint sc0 = b[8 * n + 2 * j];
        uint sc1 = b[8 * n + 2 * j + 1];
        uint shift = 2 * j;
        for (uint l = 0; l < 16; l++) {
            w[l] = d * float(sc0 & 15) * float((q[l] >> shift) & 3) - dmin * float(sc0 >> 4);
            w[l + 16] = d * float(sc1 & 15) * float((q[l + 16] >> shift) & 3) - dmin * float(sc1 >> 4);
        }
    } else if (type == T_Q3_K) {
        uint s = sb % 8;
        device const uchar* b = row + (sb / 8) * 110;
        uint n = s / 4;
        uint j = s % 4;
        device const uchar* hm = b;
        device const uchar* q = b + 32 + 32 * n;
        device const uchar* raw = b + 96;
        float d = ld_half(b + 108);
        uint i0 = 8 * n + 2 * j;
        uint i1 = i0 + 1;
        uint lo0 = i0 < 8 ? (raw[i0] & 15) : (raw[i0 - 8] >> 4);
        uint hi0 = (raw[8 + (i0 % 4)] >> (2 * (i0 / 4))) & 3;
        uint lo1 = i1 < 8 ? (raw[i1] & 15) : (raw[i1 - 8] >> 4);
        uint hi1 = (raw[8 + (i1 % 4)] >> (2 * (i1 / 4))) & 3;
        float dl0 = d * float(int(lo0 | (hi0 << 4)) - 32);
        float dl1 = d * float(int(lo1 | (hi1 << 4)) - 32);
        uint m = 1u << (4 * n + j);
        uint shift = 2 * j;
        for (uint l = 0; l < 16; l++) {
            int v0 = int((q[l] >> shift) & 3) - ((uint(hm[l]) & m) != 0 ? 0 : 4);
            int v1 = int((q[l + 16] >> shift) & 3) - ((uint(hm[l + 16]) & m) != 0 ? 0 : 4);
            w[l] = dl0 * float(v0);
            w[l + 16] = dl1 * float(v1);
        }
    } else if (type == T_IQ4_NL) {
        device const uchar* b = row + sb * 18;
        float d = ld_half(b);
        device const uchar* qs = b + 2;
        for (uint j = 0; j < 16; j++) {
            w[j] = d * kIQ4NL[qs[j] & 15];
            w[j + 16] = d * kIQ4NL[qs[j] >> 4];
        }
    } else if (type == T_IQ4_XS) {
        uint s = sb % 8;
        device const uchar* b = row + (sb / 8) * 136;
        float d = ld_half(b);
        uint sh = uint(b[2]) | (uint(b[3]) << 8);
        uint ls = ((b[4 + s / 2] >> (4 * (s % 2))) & 15) | (((sh >> (2 * s)) & 3) << 4);
        float dl = d * float(int(ls) - 32);
        device const uchar* qs = b + 8 + 16 * s;
        for (uint j = 0; j < 16; j++) {
            w[j] = dl * kIQ4NL[qs[j] & 15];
            w[j + 16] = dl * kIQ4NL[qs[j] >> 4];
        }
    } else if (type == T_F16) {
        device const half* p = (device const half*)(row) + sb * 32;
        for (uint i = 0; i < 32; i++) w[i] = float(p[i]);
    } else if (type == T_BF16) {
        device const ushort* p = (device const ushort*)(row) + sb * 32;
        for (uint i = 0; i < 32; i++) w[i] = as_type<float>(uint(p[i]) << 16);
    } else {
        device const float* p = (device const float*)(row) + sb * 32;
        for (uint i = 0; i < 32; i++) w[i] = p[i];
    }
}

"""#

    /// Hauptkernel (laufen auf jeder Metal-GPU).
    static let kernels: String = #"""
// Y[t][row] = W[row] · X[t] (+ bias[row])
// u0 nIn, u1 nOut, u2 nTok, u3 type, u4 rowBytes, u5 yStride, u6 hasBias, u7 xStride
// B0 W, B1 X(float), B2 Y(float), B3 bias(float)
// Threadgruppe: 4 Simdgruppen (128 Threads), je Simdgruppe eine Zeile und bis zu 8 Token.
kernel void matmul(KARGS) {
    const uint row = tg.x * 4 + sg;
    const uint t0 = tg.y * 8;
    if (row >= P.u[1] || t0 >= P.u[2]) return;
    const uint nt = min(8u, P.u[2] - t0);
    device const uchar* wr = B0 + row * P.u[4];
    device const float* X = (device const float*)B1;
    const uint xs = P.u[7];
    float acc[8];
    for (uint t = 0; t < 8; t++) acc[t] = 0.0f;
    float w[32];
    const uint nsb = P.u[0] / 32;
    for (uint sb = ln; sb < nsb; sb += 32) {
        dq32(P.u[3], wr, sb, w);
        for (uint t = 0; t < 8; t++) {
            if (t < nt) {
                device const float* xr = X + (t0 + t) * xs + sb * 32;
                float s = 0.0f;
                for (uint i = 0; i < 32; i++) s += w[i] * xr[i];
                acc[t] += s;
            }
        }
    }
    device float* Y = (device float*)B2;
    device const float* bias = (device const float*)B3;
    for (uint t = 0; t < 8; t++) {
        if (t < nt) {
            float s = simd_sum(acc[t]);
            if (ln == 0) {
                if (P.u[6] != 0) s += bias[row];
                Y[(t0 + t) * P.u[5] + row] = s;
            }
        }
    }
}

// RMS-Norm je Zeile: out = x / sqrt(mean(x²) + eps) * w
// u0 n, f0 eps; B0 in, B1 weight (Länge n), B2 out. Eine Threadgruppe je Zeile.
kernel void rms_norm(KARGS) {
    const uint n = P.u[0];
    device const float* x = (device const float*)B0 + tg.x * n;
    device float* y = (device float*)B2 + tg.x * n;
    device const float* w = (device const float*)B1;
    threadgroup float part[32];
    float s = 0.0f;
    for (uint i = tp.x; i < n; i += tn.x) { float v = x[i]; s += v * v; }
    s = simd_sum(s);
    if (ln == 0) part[sg] = s;
    threadgroup_barrier(mem_flags::mem_threadgroup);
    const uint nsg = (tn.x + 31) / 32;
    if (sg == 0) {
        float v = ln < nsg ? part[ln] : 0.0f;
        v = simd_sum(v);
        if (ln == 0) part[0] = v;
    }
    threadgroup_barrier(mem_flags::mem_threadgroup);
    const float scale = rsqrt(part[0] / float(n) + P.f[0]);
    for (uint i = tp.x; i < n; i += tn.x) y[i] = x[i] * scale * w[i];
}

// RoPE in-place mit vorberechneter cos/sin-Tabelle.
// u0 heads, u1 headDim, u2 nRot, u3 neox; B0 Daten [T][heads][headDim], B1 Tabelle [T][nRot/2][2]
// Gitter: (1, heads, T), Threads: nRot/2
kernel void rope(KARGS) {
    const uint half_ = P.u[2] / 2;
    const uint i = tp.x;
    if (i >= half_) return;
    const uint h = tg.y;
    const uint t = tg.z;
    device float* p = (device float*)B0 + (t * P.u[0] + h) * P.u[1];
    device const float* tab = (device const float*)B1 + (t * half_ + i) * 2;
    const float c = tab[0];
    const float s = tab[1];
    const uint i0 = P.u[3] != 0 ? i : 2 * i;
    const uint i1 = P.u[3] != 0 ? i + half_ : 2 * i + 1;
    const float x0 = p[i0];
    const float x1 = p[i1];
    p[i0] = x0 * c - x1 * s;
    p[i1] = x0 * s + x1 * c;
}

// float -> half kopieren (KV-Cache). u0 Anzahl; B0 Quelle, B1 Ziel
kernel void store_half(KARGS) {
    const uint i = tg.x * tn.x + tp.x;
    if (i >= P.u[0]) return;
    ((device half*)B1)[i] = half(((device const float*)B0)[i]);
}

// Kausale Attention mit GQA und optionalem Sliding Window.
// u0 nHead, u1 nHeadKV, u2 hd, u3 hdV, u4 startPos, u5 T, u6 window, u7 scoreStride; f0 scale, f1 softcap
// B0 Q [T][nHead*hd], B1 K-Cache half [ctx][nHeadKV*hd], B2 V-Cache half [ctx][nHeadKV*hdV], B3 Out [T][nHead*hdV], B4 Scores
// Gitter: (nHead, T), 256 Threads
kernel void attention(KARGS) {
    const uint nHead = P.u[0];
    const uint nKV = P.u[1];
    const uint hd = P.u[2];
    const uint hdV = P.u[3];
    const uint h = tg.x;
    const uint t = tg.y;
    const uint pos = P.u[4] + t;
    const uint window = P.u[6];
    const uint first = (window > 0 && pos + 1 > window) ? pos + 1 - window : 0;
    const uint kvh = h / (nHead / nKV);
    const uint kvDim = nKV * hd;
    const uint vDim = nKV * hdV;
    const float scale = P.f[0];
    const float softcap = P.f[1];
    threadgroup float qs[512];
    threadgroup float red[32];
    device const float* q = (device const float*)B0 + (t * nHead + h) * hd;
    device const half* Kc = (device const half*)B1;
    device const half* Vc = (device const half*)B2;
    device float* sc = (device float*)B4 + (t * nHead + h) * P.u[7];
    for (uint d = tp.x; d < hd; d += tn.x) qs[d] = q[d];
    threadgroup_barrier(mem_flags::mem_threadgroup);

    float mx = -1e30f;
    for (uint j = first + tp.x; j <= pos; j += tn.x) {
        device const half* kr = Kc + j * kvDim + kvh * hd;
        float s = 0.0f;
        for (uint d = 0; d < hd; d++) s += qs[d] * float(kr[d]);
        s *= scale;
        if (softcap > 0.0f) s = tanh(clamp(s / softcap, -12.0f, 12.0f)) * softcap;
        sc[j] = s;
        mx = max(mx, s);
    }
    const uint nsg = (tn.x + 31) / 32;
    mx = simd_max(mx);
    if (ln == 0) red[sg] = mx;
    threadgroup_barrier(mem_flags::mem_threadgroup);
    if (sg == 0) {
        float v = ln < nsg ? red[ln] : -1e30f;
        v = simd_max(v);
        if (ln == 0) red[0] = v;
    }
    threadgroup_barrier(mem_flags::mem_threadgroup);
    mx = red[0];
    threadgroup_barrier(mem_flags::mem_threadgroup);

    float sum = 0.0f;
    for (uint j = first + tp.x; j <= pos; j += tn.x) {
        float e = exp(sc[j] - mx);
        sc[j] = e;
        sum += e;
    }
    sum = simd_sum(sum);
    if (ln == 0) red[sg] = sum;
    threadgroup_barrier(mem_flags::mem_threadgroup | mem_flags::mem_device);
    if (sg == 0) {
        float v = ln < nsg ? red[ln] : 0.0f;
        v = simd_sum(v);
        if (ln == 0) red[0] = v;
    }
    threadgroup_barrier(mem_flags::mem_threadgroup | mem_flags::mem_device);
    const float inv = 1.0f / red[0];

    device float* out = (device float*)B3 + (t * nHead + h) * hdV;
    for (uint d = tp.x; d < hdV; d += tn.x) {
        float acc = 0.0f;
        device const half* vb = Vc + kvh * hdV + d;
        for (uint j = first; j <= pos; j++) acc += sc[j] * float(vb[j * vDim]);
        out[d] = acc * inv;
    }
}

// G = silu(G) * U. u0 n
kernel void silu_mul(KARGS) {
    const uint i = tg.x * tn.x + tp.x;
    if (i >= P.u[0]) return;
    device float* g = (device float*)B0;
    device const float* u = (device const float*)B1;
    const float x = g[i];
    g[i] = x / (1.0f + exp(clamp(-x, -80.0f, 80.0f))) * u[i];
}

// G = gelu_tanh(G) * U. u0 n
kernel void gelu_mul(KARGS) {
    const uint i = tg.x * tn.x + tp.x;
    if (i >= P.u[0]) return;
    device float* g = (device float*)B0;
    device const float* u = (device const float*)B1;
    const float x = g[i];
    // tanh-Argument begrenzen: schnelles tanh liefert bei großen Werten sonst NaN
    const float t = clamp(0.7978845608f * (x + 0.044715f * x * x * x), -12.0f, 12.0f);
    const float y = 0.5f * x * (1.0f + tanh(t));
    g[i] = y * u[i];
}

// X += Y. u0 n
kernel void add_inplace(KARGS) {
    const uint i = tg.x * tn.x + tp.x;
    if (i >= P.u[0]) return;
    device float* x = (device float*)B0;
    device const float* y = (device const float*)B1;
    x[i] = x[i] + y[i];
}
"""#

    /// Schneller Prefill-Kernel mit Simdgruppen-Matrizen (wird separat kompiliert, optional).
    static let matrix: String = #"""
// Prefill-Matrixmultiplikation mit Simdgroup-Matrizen (Apple7+, z. B. M1/M2/A14+).
// Y[t][n] = W[n] · X[t] für eine Kachel aus 32 Zeilen × 32 Token.
// u0 nIn, u1 nOut, u2 nTok, u3 type, u4 rowBytes, u5 yStride, u6 hasBias, u7 xStride
// Gitter: (ceil(nOut/32), ceil(nTok/32)), 128 Threads (4 Simdgruppen à 16×16).
kernel void matmul_mm(KARGS) {
    threadgroup float Ws[1024];
    threadgroup float Xs[1024];
    threadgroup float Cs[1024];
    const uint n0 = tg.x * 32;
    const uint t0 = tg.y * 32;
    const uint tid = tp.x;
    const uint nIn = P.u[0];
    const uint nOut = P.u[1];
    const uint nTok = P.u[2];
    device const float* X = (device const float*)B1;
    const uint sr = (sg / 2) * 16;
    const uint st = (sg % 2) * 16;
    simdgroup_float8x8 c00 = make_filled_simdgroup_matrix<float, 8>(0.0f);
    simdgroup_float8x8 c01 = make_filled_simdgroup_matrix<float, 8>(0.0f);
    simdgroup_float8x8 c10 = make_filled_simdgroup_matrix<float, 8>(0.0f);
    simdgroup_float8x8 c11 = make_filled_simdgroup_matrix<float, 8>(0.0f);
    float w[32];
    const uint nsb = nIn / 32;
    for (uint sb = 0; sb < nsb; sb++) {
        if (tid < 32) {
            const uint row = n0 + tid;
            if (row < nOut) {
                dq32(P.u[3], B0 + row * P.u[4], sb, w);
                for (uint i = 0; i < 32; i++) Ws[tid * 32 + i] = w[i];
            } else {
                for (uint i = 0; i < 32; i++) Ws[tid * 32 + i] = 0.0f;
            }
        }
        for (uint i = tid; i < 1024; i += 128) {
            const uint t = i / 32;
            const uint k = i % 32;
            Xs[i] = (t0 + t < nTok) ? X[(t0 + t) * P.u[7] + sb * 32 + k] : 0.0f;
        }
        threadgroup_barrier(mem_flags::mem_threadgroup);
        for (uint kk = 0; kk < 32; kk += 8) {
            simdgroup_float8x8 a0;
            simdgroup_float8x8 a1;
            simdgroup_float8x8 b0;
            simdgroup_float8x8 b1;
            simdgroup_load(a0, Ws + sr * 32 + kk, 32);
            simdgroup_load(a1, Ws + (sr + 8) * 32 + kk, 32);
            simdgroup_load(b0, Xs + st * 32 + kk, 32, 0, true);
            simdgroup_load(b1, Xs + (st + 8) * 32 + kk, 32, 0, true);
            simdgroup_multiply_accumulate(c00, a0, b0, c00);
            simdgroup_multiply_accumulate(c01, a0, b1, c01);
            simdgroup_multiply_accumulate(c10, a1, b0, c10);
            simdgroup_multiply_accumulate(c11, a1, b1, c11);
        }
        threadgroup_barrier(mem_flags::mem_threadgroup);
    }
    simdgroup_store(c00, Cs + sr * 32 + st, 32);
    simdgroup_store(c01, Cs + sr * 32 + st + 8, 32);
    simdgroup_store(c10, Cs + (sr + 8) * 32 + st, 32);
    simdgroup_store(c11, Cs + (sr + 8) * 32 + st + 8, 32);
    threadgroup_barrier(mem_flags::mem_threadgroup);
    device float* Y = (device float*)B2;
    device const float* bias = (device const float*)B3;
    for (uint i = tid; i < 1024; i += 128) {
        const uint n = i / 32;
        const uint t = i % 32;
        if (n0 + n < nOut && t0 + t < nTok) {
            float v = Cs[i];
            if (P.u[6] != 0) v += bias[n0 + n];
            Y[(t0 + t) * P.u[5] + n0 + n] = v;
        }
    }
}
"""#

    static var source: String { common + "\n" + kernels }
    static var matrixSource: String { common + "\n" + matrix }


    static let kernelNames = ["matmul", "rms_norm", "rope", "store_half", "attention", "silu_mul", "gelu_mul", "add_inplace"]
}
