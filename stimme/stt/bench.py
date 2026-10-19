"""Mikro-Benchmark für Trainings-Durchsatz (Audiosekunden/s) und Speicher des Conformer-CTC.

Eine Messung = ein Prozess (saubere Thread-/Speicherzahlen). Beispiel:
  python -m stimme.stt.bench --d_model 256 --layers 12 --strides 2,2,2 --threads 2 --batch_frames 24000
Ausgabe: eine JSON-Zeile. ``--profile`` druckt zusätzlich die teuersten Operatoren.
"""
from __future__ import annotations

import argparse
import json
import resource
import time

import torch

from stimme.stt.model import build_model, count_params, ctc_loss_sum


def make_batch(batch_frames: int, utt_frames: int, vocab: int, sub: int, seed: int = 0):
    g = torch.Generator().manual_seed(seed)
    B = max(1, batch_frames // utt_frames)
    x = torch.randn(B, utt_frames, 80, generator=g)
    x_len = torch.full((B,), utt_frames, dtype=torch.long)
    n_tok = max(4, int(utt_frames / sub * 0.5))
    y_len = torch.full((B,), n_tok, dtype=torch.long)
    y = torch.randint(1, vocab, (int(y_len.sum()),), generator=g)
    return x, x_len, y, y_len


def run(args) -> dict:
    torch.set_num_threads(args.threads)
    torch.manual_seed(0)
    cfg = dict(
        d_model=args.d_model, n_layers=args.layers, n_heads=args.heads, conv_kernel=args.kernel,
        strides=[int(s) for s in args.strides.split(",")], vocab_size=args.vocab, ffn_mult=args.ffn_mult,
        inter_ctc_layer=args.inter, conv_norm=args.conv_norm, dropout=args.dropout,
        pos=args.pos, attn_impl=args.attn, fp32_residual=bool(args.fp32res),
    )
    model = build_model(cfg)
    model.train()
    fwd = model
    if args.compile:
        fwd = torch.compile(model, dynamic=False)
    opt = torch.optim.AdamW(model.parameters(), lr=1e-4)
    x, x_len, y, y_len = make_batch(args.batch_frames, args.utt_frames, args.vocab, model.subsampling)
    audio_s = float(x_len.sum()) / 100.0

    def step():
        with torch.autocast("cpu", dtype=torch.bfloat16, enabled=bool(args.bf16)):
            logits, ol, aux = fwd(x, x_len, return_aux=True)
        loss = ctc_loss_sum(logits, ol, y, y_len) / y_len.sum()
        if "inter_logits" in aux:
            loss = loss + 0.3 * ctc_loss_sum(aux["inter_logits"], ol, y, y_len) / y_len.sum()
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()
        return float(loss.detach())

    t0 = time.time()
    step()  # Warmup (bei compile: Kompilierzeit)
    warm = time.time() - t0
    for _ in range(max(0, args.warmup - 1)):
        step()
    times, cpus = [], []
    t_end = time.time() + args.max_seconds
    for _ in range(args.iters):
        t, c = time.time(), time.process_time()
        step()
        times.append(time.time() - t)
        cpus.append(time.process_time() - c)
        if time.time() > t_end and len(times) >= 2:
            break
    if args.profile:
        from torch.profiler import ProfilerActivity, profile

        with profile(activities=[ProfilerActivity.CPU]) as prof:
            step()
        print(prof.key_averages().table(sort_by="self_cpu_time_total", row_limit=18, max_name_column_width=44))
    ts = sorted(times)
    med = ts[len(ts) // 2]
    mean = sum(times) / len(times)
    sd = (sum((t - mean) ** 2 for t in times) / max(1, len(times) - 1)) ** 0.5
    return dict(
        d_model=args.d_model, layers=args.layers, strides=args.strides, sub=model.subsampling,
        params_M=round(count_params(model) / 1e6, 2), threads=args.threads, bf16=args.bf16, compile=args.compile,
        batch=int(x.size(0)), utt_frames=args.utt_frames, batch_audio_s=audio_s,
        step_s_med=round(med, 3), step_s_min=round(ts[0], 3), step_s_sd=round(sd, 3),
        audio_s_per_s=round(audio_s / med, 1), audio_s_per_s_best=round(audio_s / ts[0], 1),
        peak_rss_gb=round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1e6, 2),
        warmup_s=round(warm, 1), n_iter=len(times), inter=args.inter, conv_norm=args.conv_norm,
        kernel=args.kernel, heads=args.heads, pos=args.pos, attn=args.attn, fp32res=args.fp32res,
        dropout=args.dropout, cpu_s_med=round(sorted(cpus)[len(cpus) // 2], 3),
    )


def probe(threads: int, n: int = 8) -> dict:
    """Operator-Mikrobenchmarks (bf16/AMX-Auslastung): GFLOP/s bzw. GB/s je Operatorklasse."""
    import torch.nn.functional as F

    torch.set_num_threads(threads)
    B, T, d = 8, 190, 256
    M = B * T
    out: dict = {}

    def tm(f):
        f(), f()
        ts = []
        for _ in range(n):
            t = time.perf_counter()
            f()
            ts.append(time.perf_counter() - t)
        return sorted(ts)[len(ts) // 2]

    bf = torch.bfloat16
    for name, k, nn_ in [("matmul 1520x256x1024", 256, 1024), ("matmul 1520x1024x256", 1024, 256), ("matmul 1520x256x256", 256, 256)]:
        a, w = torch.randn(M, k, dtype=bf), torch.randn(k, nn_, dtype=bf)
        out[name + " bf16 [GFLOP/s]"] = round(2 * M * k * nn_ / tm(lambda: a @ w) / 1e9)
        a32, w32 = a.float(), w.float()
        out[name + " fp32 [GFLOP/s]"] = round(2 * M * k * nn_ / tm(lambda: a32 @ w32) / 1e9)
    lin = torch.nn.Linear(d, 4 * d)
    x = torch.randn(M, d, requires_grad=True)

    def lin_fb():
        with torch.autocast("cpu", dtype=bf):
            y = lin(x)
        y.float().sum().backward()

    out["Linear 256->1024 autocast fwd+bwd [GFLOP/s]"] = round(6 * M * d * 4 * d / tm(lin_fb) / 1e9)
    h = torch.randn(B, T, 4 * d, dtype=bf)
    out["SiLU bf16 fwd [GB/s]"] = round(2 * h.numel() * 2 / tm(lambda: F.silu(h)) / 1e9, 1)
    out["Elementwise add bf16 [GB/s]"] = round(3 * h.numel() * 2 / tm(lambda: h + h) / 1e9, 1)
    xh = torch.randn(B, T, d, dtype=bf)
    ln = torch.nn.LayerNorm(d)
    out["LayerNorm bf16 fwd [GB/s]"] = round(2 * xh.numel() * 2 / tm(lambda: ln(xh)) / 1e9, 1)
    out["cast bf16->fp32 [GB/s]"] = round(xh.numel() * 6 / tm(lambda: xh.float()) / 1e9, 1)
    for dt_name, dt in [("bf16", bf), ("fp32", torch.float32)]:
        dw = torch.nn.Conv1d(d, d, 15, padding=7, groups=d).to(dt)
        xc = torch.randn(B, d, T, dtype=dt)
        out[f"Depthwise Conv1d k15 {dt_name} fwd [GFLOP/s]"] = round(2 * B * d * T * 15 / tm(lambda: dw(xc)) / 1e9, 1)
    q = torch.randn(B, 4, T, 64, dtype=bf)
    out["SDPA flash bf16 fwd [GFLOP/s]"] = round(4 * B * 4 * T * T * 64 / tm(lambda: F.scaled_dot_product_attention(q, q, q)) / 1e9)
    out["manual attn bf16 fwd [GFLOP/s]"] = round(
        4 * B * 4 * T * T * 64 / tm(lambda: torch.matmul(F.softmax(torch.matmul(q, q.transpose(-1, -2)), -1), q)) / 1e9)
    out["dropout F.dropout bf16 [GB/s]"] = round(2 * h.numel() * 2 / tm(lambda: F.dropout(h, 0.1, True)) / 1e9, 2)
    return out


def main():
    if "--probe" in __import__("sys").argv:
        thr = 1
        if "--threads" in __import__("sys").argv:
            thr = int(__import__("sys").argv[__import__("sys").argv.index("--threads") + 1])
        print(json.dumps(probe(thr), indent=1))
        return
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--d_model", type=int, default=256)
    p.add_argument("--layers", type=int, default=12)
    p.add_argument("--heads", type=int, default=4)
    p.add_argument("--kernel", type=int, default=15)
    p.add_argument("--ffn_mult", type=int, default=4)
    p.add_argument("--strides", default="2,2,2")
    p.add_argument("--vocab", type=int, default=512)
    p.add_argument("--inter", type=int, default=0)
    p.add_argument("--conv_norm", default="layer")
    p.add_argument("--dropout", type=float, default=0.1)
    p.add_argument("--pos", default="rope")
    p.add_argument("--attn", default="auto")
    p.add_argument("--fp32res", type=int, default=0)
    p.add_argument("--threads", type=int, default=2)
    p.add_argument("--bf16", type=int, default=1)
    p.add_argument("--compile", type=int, default=0)
    p.add_argument("--batch_frames", type=int, default=24000, help="Frames (10 ms) je Batch")
    p.add_argument("--utt_frames", type=int, default=1500)
    p.add_argument("--iters", type=int, default=6)
    p.add_argument("--warmup", type=int, default=2)
    p.add_argument("--max_seconds", type=float, default=30.0)
    p.add_argument("--profile", action="store_true")
    print(json.dumps(run(p.parse_args())))


if __name__ == "__main__":
    main()
