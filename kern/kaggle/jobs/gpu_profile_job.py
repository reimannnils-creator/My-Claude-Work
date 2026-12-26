# Kaggle-GPU-Profiling: Laufzeit der Bausteine auf einer T4 (1 GPU), Attention-Backend, compile.
import json, os, sys, time
import torch, torch.nn.functional as F
from kern.config import ModelConfig, PRESETS
from kern.model_torch import KernModel, Block
import kern.model_torch as mt

dev = torch.device("cuda")
torch.backends.cuda.matmul.allow_tf32 = True
print(torch.__version__, torch.cuda.get_device_name(0), flush=True)
R = {}

def bench(name, fn, warm=3, it=8):
    for _ in range(warm):
        fn()
    torch.cuda.synchronize(); t = time.time()
    for _ in range(it):
        fn()
    torch.cuda.synchronize()
    dt = (time.time() - t) / it
    R[name] = dt
    print(f"{name:55s} {dt*1000:8.1f} ms", flush=True)
    return dt

# 1) Reiner GEMM-Durchsatz (fp16)
a = torch.randn(8192, 1024, device=dev, dtype=torch.float16); b = torch.randn(1024, 4096, device=dev, dtype=torch.float16)
dt = bench("GEMM 8192x1024x4096 fp16", lambda: a @ b, it=50)
print(f"  -> {2*8192*1024*4096/dt/1e12:.1f} TFLOPs", flush=True)

# 2) Attention-Backends
from torch.nn.attention import sdpa_kernel, SDPBackend
for hd, H in ((64, 16), (128, 8)):
    q = torch.randn(4, H, 2048, hd, device=dev, dtype=torch.float16, requires_grad=True)
    k = torch.randn_like(q, requires_grad=True); v = torch.randn_like(q, requires_grad=True)
    for be in (SDPBackend.EFFICIENT_ATTENTION, SDPBackend.MATH, SDPBackend.FLASH_ATTENTION):
        try:
            def f():
                with sdpa_kernel(be):
                    o = F.scaled_dot_product_attention(q, k, v, is_causal=True)
                o.sum().backward()
            bench(f"SDPA fwd+bwd hd={hd} {be.name}", f)
        except Exception as e:
            print(f"SDPA hd={hd} {be.name}: nicht verfügbar ({str(e)[:120]})", flush=True)
    def fdef():
        o = F.scaled_dot_product_attention(q, k, v, is_causal=True); o.sum().backward()
    bench(f"SDPA fwd+bwd hd={hd} Standardwahl", fdef)

# 3) Block / Modell fwd+bwd, eager vs compile, hd 64 vs 128
def model_step(cfg, micro, compile_=False, remat=False, loss_compile=False):
    torch.manual_seed(0)
    m = KernModel(cfg).to(dev); m.init_weights(0); m.train(); m.grad_checkpointing = remat
    if compile_:
        for l in m.layers:
            l.compile()
    ce = mt._chunk_ce
    if loss_compile:
        mt._chunk_ce = torch.compile(ce, dynamic=False)
    x = torch.randint(0, cfg.vocab_size, (micro, cfg.max_seq_len + 1), device=dev)
    def f():
        with torch.autocast("cuda", dtype=torch.float16):
            l, _, _ = m.loss(x[:, :-1], x[:, 1:])
        l.backward()
    torch.cuda.reset_peak_memory_stats()
    try:
        dt = bench(f"{cfg.d_model}x{cfg.n_layers} hd{cfg.head_dim} micro{micro} compile={compile_} remat={remat} lc={loss_compile}", f, warm=2, it=4)
        tps = micro * cfg.max_seq_len / dt
        mem = torch.cuda.max_memory_allocated() / 1e9
        mfu = tps * cfg.flops_per_token() / 65e12
        print(f"  -> {tps/1e3:.1f}k Tok/s/GPU, Speicher {mem:.1f} GB, MFU {mfu*100:.1f}%", flush=True)
        R[f"tps_{cfg.d_model}_{cfg.head_dim}_{micro}_{compile_}_{remat}_{loss_compile}"] = (tps, mem)
    except torch.OutOfMemoryError:
        print("  -> OOM", flush=True)
    finally:
        mt._chunk_ce = ce
        del m
        torch.cuda.empty_cache()

d16 = PRESETS["d16"]
d16_64 = ModelConfig.from_dict({**d16.to_dict(), "head_dim": 64, "n_heads": 16, "n_kv_heads": 16})
for cfg in (d16, d16_64):
    model_step(cfg, 4)
    model_step(cfg, 4, compile_=True, loss_compile=True)
    model_step(cfg, 8, remat=True)
    model_step(cfg, 8, compile_=True, remat=True, loss_compile=True)
model_step(PRESETS["d12"], 8, compile_=True, loss_compile=True)
model_step(PRESETS["d20"], 4, compile_=True, remat=True, loss_compile=True)
json.dump({k: v for k, v in R.items()}, open("/kaggle/working/profile.json", "w"), indent=1)
print("FERTIG", flush=True)
