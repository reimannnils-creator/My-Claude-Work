#ifndef EMU_H
#define EMU_H
#ifdef __cplusplus
extern "C" {
#endif
void emu_dispatch(int kernel, void * const * buffers, const void * params, int gx, int gy, int gz, int tx, int ty, int tz);
long long emu_thread_runs(void);
#ifdef __cplusplus
}
#endif
#endif
