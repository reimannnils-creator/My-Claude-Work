// Minimaler Metal-Shim: kompiliert die MSL-Kernel als C++ und führt sie auf der CPU aus.
#pragma once
#include <cstdint>
#include <cmath>
#include <cstring>
#include <algorithm>
typedef unsigned char uchar;
typedef unsigned short ushort;
typedef unsigned int uint;
typedef _Float16 half;
struct uint3 { uint x, y, z; };
#ifdef SHIM_ADDRESS_SPACES
#define device __attribute__((address_space(1)))
#define constant const __attribute__((address_space(2)))
#else
#define device
#define constant const
#endif
#define kernel
#define thread
#define threadgroup static
namespace metal {}
namespace mem_flags { enum : int { mem_none = 0, mem_device = 1, mem_threadgroup = 2, mem_texture = 4 }; }
void threadgroup_barrier(int flags);
float simd_sum(float v);
float simd_max(float v);
template<typename T, typename U> inline T as_type(U v) { static_assert(sizeof(T) == sizeof(U), "size"); T t; memcpy(&t, &v, sizeof(T)); return t; }
inline float rsqrt(float x) { return 1.0f / std::sqrt(x); }
inline float clamp(float x, float a, float b) { return x < a ? a : (x > b ? b : x); }
using std::min; using std::max; using std::exp; using std::tanh;

// Simdgruppen-Matrizen: in der Emulation hält jeder Thread die ganze 8×8-Matrix
// (alle Lanes rechnen identisch, daher ist das Ergebnis gleich).
struct ulong2 { unsigned long x, y; ulong2(unsigned long a = 0, unsigned long b = 0) : x(a), y(b) {} };
struct simdgroup_float8x8 { float m[64]; };
template<typename T, int N> inline simdgroup_float8x8 make_filled_simdgroup_matrix(float v) { simdgroup_float8x8 r; for (int i = 0; i < 64; i++) r.m[i] = v; return r; }
inline void simdgroup_load(simdgroup_float8x8& d, const float* src, unsigned long stride = 8, ulong2 origin = ulong2(), bool transpose = false) {
    for (int i = 0; i < 8; i++) for (int j = 0; j < 8; j++) d.m[i * 8 + j] = transpose ? src[j * stride + i] : src[i * stride + j];
}
inline void simdgroup_store(const simdgroup_float8x8& s, float* dst, unsigned long stride = 8, ulong2 origin = ulong2(), bool transpose = false) {
    for (int i = 0; i < 8; i++) for (int j = 0; j < 8; j++) { if (transpose) dst[j * stride + i] = s.m[i * 8 + j]; else dst[i * stride + j] = s.m[i * 8 + j]; }
}
inline void simdgroup_multiply_accumulate(simdgroup_float8x8& d, const simdgroup_float8x8& a, const simdgroup_float8x8& b, const simdgroup_float8x8& c) {
    simdgroup_float8x8 r;
    for (int i = 0; i < 8; i++) for (int j = 0; j < 8; j++) { float acc = c.m[i * 8 + j]; for (int k = 0; k < 8; k++) acc += a.m[i * 8 + k] * b.m[k * 8 + j]; r.m[i * 8 + j] = acc; }
    d = r;
}
