#include "metal_shim.h"
#include "kernels.inc"
#include <ucontext.h>
#include <vector>
#include <cstdio>
#include <cstdlib>
#include "include/emu.h"

typedef void (*KFn)(uchar*, uchar*, uchar*, uchar*, uchar*, const KParams&, uint3, uint3, uint3, uint, uint);
static KFn g_kernels[] = { matmul, rms_norm, rope, store_half, attention, silu_mul, gelu_mul, add_inplace, matmul_mm };

enum St { RUN, WTG, WSIMD, DONE };
struct ET { ucontext_t ctx; St st; uint3 tp; uint sg, ln; char* stack; };
static ucontext_t g_sched;
static ET* g_cur = nullptr;
static ET g_threads[1024];
static int g_n = 0;
static KFn g_fn; static uchar* g_b[5]; static KParams g_p; static uint3 g_tg, g_tn;
static float g_slots[32][32];
static long long g_runs = 0;
static const size_t STACK = 128 * 1024;

static void entry() {
    ET* t = g_cur;
    g_fn(g_b[0], g_b[1], g_b[2], g_b[3], g_b[4], g_p, g_tg, t->tp, g_tn, t->sg, t->ln);
    t->st = DONE;
    swapcontext(&t->ctx, &g_sched);
}

void threadgroup_barrier(int) { ET* t = g_cur; t->st = WTG; swapcontext(&t->ctx, &g_sched); }
static void simd_barrier() { ET* t = g_cur; t->st = WSIMD; swapcontext(&t->ctx, &g_sched); }
static int lanes(uint sg) { int n = g_n - (int)sg * 32; return n > 32 ? 32 : n; }
float simd_sum(float v) {
    ET* t = g_cur; g_slots[t->sg][t->ln] = v; simd_barrier();
    float s = 0; int n = lanes(t->sg);
    for (int i = 0; i < n; i++) s += g_slots[t->sg][i];
    simd_barrier(); return s;
}
float simd_max(float v) {
    ET* t = g_cur; g_slots[t->sg][t->ln] = v; simd_barrier();
    float s = -INFINITY; int n = lanes(t->sg);
    for (int i = 0; i < n; i++) s = std::max(s, g_slots[t->sg][i]);
    simd_barrier(); return s;
}

static void run_group() {
    for (int i = 0; i < g_n; i++) {
        ET& t = g_threads[i];
        if (!t.stack) t.stack = (char*)malloc(STACK);
        getcontext(&t.ctx);
        t.ctx.uc_stack.ss_sp = t.stack; t.ctx.uc_stack.ss_size = STACK; t.ctx.uc_link = nullptr;
        makecontext(&t.ctx, entry, 0);
        t.st = RUN;
        t.tp = uint3{ (uint)(i % g_tn.x), (uint)((i / g_tn.x) % g_tn.y), (uint)(i / (g_tn.x * g_tn.y)) };
        t.sg = i / 32; t.ln = i % 32;
    }
    g_runs += g_n;
    for (;;) {
        bool any = false;
        for (int i = 0; i < g_n; i++) if (g_threads[i].st == RUN) { g_cur = &g_threads[i]; swapcontext(&g_sched, &g_threads[i].ctx); any = true; }
        bool released = false;
        int nsg = (g_n + 31) / 32;
        for (int s = 0; s < nsg; s++) {
            int waiting = 0, live = 0;
            for (int i = s * 32; i < s * 32 + lanes(s); i++) { if (g_threads[i].st != DONE) live++; if (g_threads[i].st == WSIMD) waiting++; }
            if (live > 0 && waiting == live) { for (int i = s * 32; i < s * 32 + lanes(s); i++) if (g_threads[i].st == WSIMD) g_threads[i].st = RUN; released = true; }
        }
        int live = 0, wtg = 0;
        for (int i = 0; i < g_n; i++) { if (g_threads[i].st != DONE) live++; if (g_threads[i].st == WTG) wtg++; }
        if (live == 0) break;
        if (wtg == live) { for (int i = 0; i < g_n; i++) g_threads[i].st = RUN; released = true; }
        if (!any && !released) { fprintf(stderr, "EMU DEADLOCK\n"); abort(); }
    }
}

extern "C" void emu_dispatch(int k, void * const * buffers, const void * params, int gx, int gy, int gz, int tx, int ty, int tz) {
    g_fn = g_kernels[k];
    for (int i = 0; i < 5; i++) g_b[i] = (uchar*)buffers[i];
    memcpy(&g_p, params, sizeof(KParams));
    g_tn = uint3{ (uint)tx, (uint)ty, (uint)tz };
    g_n = tx * ty * tz;
    if (g_n > 1024) { fprintf(stderr, "too many threads\n"); abort(); }
    for (int z = 0; z < gz; z++) for (int y = 0; y < gy; y++) for (int x = 0; x < gx; x++) {
        g_tg = uint3{ (uint)x, (uint)y, (uint)z };
        run_group();
    }
}
extern "C" long long emu_thread_runs(void) { return g_runs; }
