"""Kern-Training mit PyTorch (Kaggle 2x T4, beliebige CUDA-GPUs oder CPU).

Start auf 2 GPUs:
    torchrun --nproc_per_node 2 -m kern.train_torch --preset small --data data --out out ...
Einzelprozess (CPU/1 GPU):
    python -m kern.train_torch --preset test ...

Gleiche Daten, gleiche Lernratenpläne und gleiches Gewichtsformat wie das
JAX-Training (params.npz ist austauschbar).
"""
from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import time
from contextlib import nullcontext
from typing import Dict, List, Optional, Sequence

import numpy as np
import torch
import torch.distributed as dist
import torch.nn.functional as F

from .config import PRESETS, ModelConfig, TrainConfig, save_json
from .data import MixtureLoader, RowLoader
from .model_torch import KernModel, jax_to_torch_state, torch_to_jax_params

GPU_PEAK = {"T4": 65e12, "P100": 18.7e12, "V100": 125e12, "A100": 312e12, "L4": 121e12, "H100": 990e12,
            "A10": 125e12, "L40": 181e12, "RTX": 80e12}


def log(msg: str) -> None:
    if int(os.environ.get("RANK", "0")) == 0:
        print(time.strftime("%H:%M:%S"), msg, flush=True)


# ============================================================================ Muon
@torch.no_grad()
def newton_schulz(G: torch.Tensor, steps: int = 5, eps: float = 1e-7) -> torch.Tensor:
    a, b, c = 3.4445, -4.7750, 2.0315
    dt = torch.float16 if G.is_cuda else torch.float32
    X = G.to(torch.float32)
    transposed = X.shape[0] > X.shape[1]
    if transposed:
        X = X.T
    X = (X / (X.norm() + eps)).to(dt)
    for _ in range(steps):
        A = X @ X.T
        B = b * A + c * (A @ A)
        X = a * X + B @ X
    if transposed:
        X = X.T
    return X.to(torch.float32)


class Muon(torch.optim.Optimizer):
    """Momentum + Orthogonalisierung (Keller Jordan). Gewichte im PyTorch-Format
    [out, in]; Skalierung sqrt(max(1, out/in)). Entkoppelter Gewichtsverfall."""

    def __init__(self, params, lr=0.02, momentum=0.95, nesterov=True, ns_steps=5, weight_decay=0.0):
        super().__init__(params, dict(lr=lr, momentum=momentum, nesterov=nesterov, ns_steps=ns_steps,
                                      weight_decay=weight_decay))

    @torch.no_grad()
    def step(self):
        for group in self.param_groups:
            lr, mom = group["lr"], group["momentum"]
            for p in group["params"]:
                if p.grad is None:
                    continue
                g = p.grad.float()
                st = self.state[p]
                if "buf" not in st:
                    st["buf"] = torch.zeros_like(g)
                buf = st["buf"]
                buf.lerp_(g, 1 - mom)
                u = g.lerp(buf, mom) if group["nesterov"] else buf
                o = newton_schulz(u.view(u.shape[0], -1), group["ns_steps"])
                scale = max(1.0, p.shape[0] / p[0].numel()) ** 0.5
                if group["weight_decay"]:
                    p.mul_(1 - lr * group["weight_decay"])
                p.add_(o.view_as(p).to(p.dtype), alpha=-lr * scale)


def wsd(step: int, warmup: int, total: int, decay_frac: float, min_frac: float = 0.0) -> float:
    """Faktor 0..1 für Warmup-Stable-Decay (gleich wie optim.wsd_schedule)."""
    warm = min(1.0, (step + 1) / max(1, warmup))
    ds = int(total * (1 - decay_frac))
    if step < ds:
        return warm
    frac = min(1.0, max(0.0, (step - ds) / max(1, total - ds)))
    return min(warm, 1.0 - frac * (1.0 - min_frac))


def build_optimizers(model: KernModel, tc: TrainConfig):
    hidden, embed, head, norms = [], [], [], []
    for name, p in model.named_parameters():
        if name.startswith("layers.") and p.ndim == 2:
            hidden.append(p)
        elif name.startswith("embed"):
            embed.append(p)
        elif name.startswith("lm_head"):
            head.append(p)
        else:
            norms.append(p)
    head_lr = float(tc.extra.get("head_lr", tc.embed_lr))
    norm_lr = float(tc.extra.get("norm_lr", tc.embed_lr))
    fused = torch.cuda.is_available()
    if tc.optimizer == "muon":
        mu = Muon(hidden, lr=tc.muon_lr, momentum=tc.muon_momentum, weight_decay=tc.weight_decay)
        groups = [{"params": embed, "lr": tc.embed_lr, "base_lr": tc.embed_lr, "weight_decay": 0.0}]
        if head:
            groups.append({"params": head, "lr": head_lr, "base_lr": head_lr, "weight_decay": 0.0})
        groups.append({"params": norms, "lr": norm_lr, "base_lr": norm_lr, "weight_decay": 0.0})
        ad = torch.optim.AdamW(groups, betas=(tc.beta1, tc.beta2), eps=1e-8, fused=fused)
        for g in mu.param_groups:
            g["base_lr"] = tc.muon_lr
        return [mu, ad]
    # reines AdamW
    groups = [{"params": hidden + embed + head, "lr": tc.lr, "base_lr": tc.lr, "weight_decay": tc.weight_decay},
              {"params": norms, "lr": tc.lr, "base_lr": tc.lr, "weight_decay": 0.0}]
    return [torch.optim.AdamW(groups, betas=(tc.beta1, tc.beta2), eps=1e-8, fused=fused)]


# ============================================================================ Checkpoints
def save_ckpt(path: str, model, opts, scaler, meta: Dict, cfg: ModelConfig) -> None:
    tmp = path + ".tmp"
    if os.path.exists(tmp):
        shutil.rmtree(tmp)
    os.makedirs(tmp)
    raw = model.module if hasattr(model, "module") else model
    torch.save({"model": raw.state_dict(), "opts": [o.state_dict() for o in opts],
                "scaler": scaler.state_dict() if scaler is not None else None}, os.path.join(tmp, "state.pt"))
    save_json(meta, os.path.join(tmp, "meta.json"))
    old = path + ".old"
    if os.path.exists(path):
        if os.path.exists(old):
            shutil.rmtree(old)
        os.replace(path, old)
    os.replace(tmp, path)
    if os.path.exists(old):
        shutil.rmtree(old)


# Herkunftsangaben übernommener Gewichte (kern.donor legt DONOR_LICENSE und donor_report.json neben das Modell,
# NOTICE kann man selbst dazulegen). Sie wandern bei jedem Training ins fertige Modell weiter, damit der Export
# (kern.export --notice-file/--license-file, kaggle/jobs/export_job.py) sie nach Vortraining und SFT noch findet.
PROVENANCE_FILES = ("DONOR_LICENSE", "NOTICE", "donor_report.json")


def provenance_dirs(tc: TrainConfig) -> List[str]:
    """Verzeichnisse, aus denen Herkunftsangaben übernommen werden: das Modell aus init_from und beim Fortsetzen
    das Modellverzeichnis neben dem Checkpoint (``.../out/checkpoint`` -> ``.../out/model``)."""
    dirs = []
    if tc.init_from:
        src = tc.init_from
        dirs += [os.path.dirname(src)] if src.endswith(".npz") else [os.path.join(src, "model"), src]
    if tc.resume_from:
        r = tc.resume_from.rstrip("/")
        base = os.path.dirname(r) if os.path.basename(r) == "checkpoint" else r
        dirs.append(os.path.join(base, "model"))
    return [d for d in dirs if os.path.isdir(d)]


def copy_provenance(src_dirs: Sequence[str], out_dir: str) -> List[str]:
    """Kopiert DONOR_LICENSE, NOTICE und donor_report.json aus dem ersten Verzeichnis, das sie hat, nach out_dir."""
    copied = []
    for fname in PROVENANCE_FILES:
        dst = os.path.join(out_dir, fname)
        for d in src_dirs:
            src = os.path.join(d, fname)
            if os.path.isfile(src):
                if os.path.abspath(src) != os.path.abspath(dst):
                    shutil.copyfile(src, dst)
                copied.append(fname)
                break
    return copied


def export_npz(model, cfg: ModelConfig, out_dir: str, tok_path: str = "",
               provenance_from: Sequence[str] = ()) -> None:
    """Schreibt params.npz, config.json und tokenizer.json nach out_dir, dazu die Herkunftsangaben
    (PROVENANCE_FILES) aus ``provenance_from``, falls vorhanden."""
    raw = model.module if hasattr(model, "module") else model
    os.makedirs(out_dir, exist_ok=True)
    params = torch_to_jax_params(raw.state_dict(), cfg)
    np.savez(os.path.join(out_dir, "params.npz"), **params)
    save_json(cfg.to_dict(), os.path.join(out_dir, "config.json"))
    if tok_path and os.path.exists(tok_path):
        shutil.copy(tok_path, os.path.join(out_dir, "tokenizer.json"))
    copy_provenance(provenance_from, out_dir)


# ============================================================================ Training
def run(tc: TrainConfig, mcfg: ModelConfig, mixture: Dict[str, float], tok_path: str = "",
        prompts: Optional[List[str]] = None, anneal: Optional[Dict[str, float]] = None) -> str:
    t_start = time.time()
    world = int(os.environ.get("WORLD_SIZE", "1"))
    rank = int(os.environ.get("RANK", "0"))
    local = int(os.environ.get("LOCAL_RANK", "0"))
    ddp = world > 1
    if ddp:
        dist.init_process_group("nccl" if torch.cuda.is_available() else "gloo")
    if torch.cuda.is_available():
        torch.cuda.set_device(local)
        device = torch.device("cuda", local)
        cap = torch.cuda.get_device_capability(local)
        amp_dtype = torch.bfloat16 if cap[0] >= 8 else torch.float16
        name = torch.cuda.get_device_name(local)
        peak = next((v for k, v in GPU_PEAK.items() if k in name), 65e12)
    else:
        device = torch.device("cpu")
        amp_dtype = None
        name, peak = "cpu", 1e12
    torch.backends.cuda.matmul.allow_tf32 = True
    torch.backends.cudnn.allow_tf32 = True
    os.makedirs(tc.out_dir, exist_ok=True)
    log(f"Geräte: {world} x {name}, AMP {amp_dtype}")

    micro = tc.micro_batch_seqs  # pro Gerät
    assert tc.global_batch_seqs % (micro * world) == 0, "global_batch_seqs muss Vielfaches von micro*world sein"
    accum = tc.global_batch_seqs // (micro * world)
    tokens_per_step = tc.global_batch_seqs * tc.seq_len
    total_steps = max(1, int(math.ceil(tc.total_tokens / tokens_per_step)))

    sft = tc.loss_mask
    loader = RowLoader(tc.data_dir, seed=tc.seed) if sft else MixtureLoader(tc.data_dir, tc.seq_len, mixture, seed=tc.seed)
    if not sft:
        log(f"Mischung: { {k: round(v, 3) for k, v in loader.weights.items()} }")

    torch.manual_seed(tc.seed)
    model = KernModel(mcfg)
    model.init_weights(tc.seed)
    if tc.init_from:
        src = tc.init_from
        npz = src if src.endswith(".npz") else next(p for p in [os.path.join(src, "model", "params.npz"),
                                                                 os.path.join(src, "params.npz")] if os.path.exists(p))
        z = np.load(npz)
        model.load_state_dict(jax_to_torch_state({k: z[k] for k in z.files}, mcfg), strict=not mcfg.tie_embeddings)
        log(f"Gewichte geladen aus {npz}")
    model.to(device)
    model.grad_checkpointing = tc.remat == "block"
    opts = build_optimizers(model, tc)
    scaler = torch.amp.GradScaler("cuda", enabled=(amp_dtype == torch.float16))

    step, tokens_seen = 0, 0
    ckpt_dir = os.path.join(tc.out_dir, "checkpoint")
    if tc.resume_from:
        rdir = tc.resume_from if tc.resume_from.endswith("checkpoint") else os.path.join(tc.resume_from, "checkpoint")
        st = torch.load(os.path.join(rdir, "state.pt"), map_location=device, weights_only=False)
        model.load_state_dict(st["model"])
        for o, s in zip(opts, st["opts"]):
            o.load_state_dict(s)
        if st.get("scaler") and scaler is not None:
            scaler.load_state_dict(st["scaler"])
        with open(os.path.join(rdir, "meta.json")) as f:
            meta = json.load(f)
        step, tokens_seen = int(meta["step"]), int(meta["tokens_seen"])
        loader.load_state_dict(meta["loader"])
        log(f"Fortsetzen ab Schritt {step} ({tokens_seen / 1e9:.3f} Mrd. Token)")

    if tc.extra.get("compile", False) and torch.cuda.is_available():
        try:
            for layer in model.layers:  # blockweise kompilieren (verträglich mit DDP)
                layer.compile()
            if tc.extra.get("compile_loss", True):
                from . import model_torch as _mt
                _mt._chunk_ce = torch.compile(_mt._chunk_ce, dynamic=False)
            log("torch.compile aktiv (je Block + Verlust)")
        except Exception as e:  # pragma: no cover
            log(f"torch.compile nicht möglich: {e}")
    fwd_model = model
    if ddp:
        # DDP synchronisiert Gradienten über forward(); forward() liefert hier den Verlust.
        def _fwd(tok, msk):
            return model.loss(tok[:, :-1], tok[:, 1:], msk[:, 1:], z_loss=tc.z_loss)
        model.forward = _fwd  # type: ignore[assignment]
        fwd_model = torch.nn.parallel.DistributedDataParallel(
            model, device_ids=[local] if device.type == "cuda" else None)

    n_params = sum(p.numel() for p in model.parameters())
    fpt = mcfg.flops_per_token(tc.seq_len)
    log(f"Modell: {n_params / 1e6:.1f}M Parameter, {fpt / 1e9:.2f} GFLOP/Token; Batch {tokens_per_step / 1e6:.2f}M "
        f"Token/Schritt (Mikro {micro}/Gerät, Akkumulation {accum}); Schritte gesamt {total_steps}")

    # Validierung
    if sft:
        vb = loader.val_batch()
        val_sets = {"sft": vb} if vb is not None else {}
    else:
        val_sets = {k: (v, np.ones_like(v, dtype=np.uint8)) for k, v in loader.val_batches(32).items()}

    @torch.no_grad()
    def run_eval():
        model.eval()
        res = {}
        for name, (vt, vm) in val_sets.items():
            tot, cnt = 0.0, 0.0
            for i in range(0, vt.shape[0], micro):
                t = torch.from_numpy(vt[i:i + micro].astype(np.int64)).to(device)
                m = torch.from_numpy(vm[i:i + micro].astype(np.float32)).to(device)
                ctx = torch.autocast(device.type, dtype=amp_dtype) if amp_dtype is not None else nullcontext()
                with ctx:
                    _, nll, nt = model.loss(t[:, :-1], t[:, 1:], m[:, 1:], z_loss=0.0)
                tot += float(nll) * float(nt)
                cnt += float(nt)
            res[name] = tot / max(cnt, 1)
        model.train()
        return res

    tok = None
    if tok_path and os.path.exists(tok_path):
        from .tokenizer import Tokenizer
        tok = Tokenizer.load(tok_path)

    @torch.no_grad()
    def run_samples(n_new=48):
        if tok is None or not prompts:
            return []
        from .generate import generate
        model.eval()
        outs = []
        for pr in prompts:
            # Im Chat-Training (SFT) als Chat-Gespräch fragen, sonst Text fortsetzen
            ids = tok.render_chat([{"role": "user", "content": pr}], add_generation_prompt=True) if sft else tok.encode(pr)
            out = generate(model, ids, max_new_tokens=n_new * (3 if sft else 1), temperature=0.0,
                           stop_ids={tok.eot_id, tok.im_end_id}, device=device, amp_dtype=amp_dtype)
            outs.append(tok.decode(out))
        model.train()
        return outs

    meta_base = {"model": mcfg.to_dict(), "train": tc.to_dict(), "mixture": mixture, "total_steps": total_steps,
                 "framework": "torch"}
    if rank == 0:
        save_json(meta_base, os.path.join(tc.out_dir, "run_config.json"))
    metrics_f = open(os.path.join(tc.out_dir, "metrics.jsonl"), "a") if rank == 0 else None

    def checkpoint(reason):
        if rank == 0:
            t0 = time.time()
            meta = dict(meta_base, step=step, tokens_seen=tokens_seen, loader=loader.state_dict(),
                        elapsed_s=time.time() - t_start, reason=reason)
            save_ckpt(ckpt_dir, model, opts, scaler, meta, mcfg)
            log(f"Checkpoint (Schritt {step}, {reason}) in {time.time() - t0:.0f}s")
        if ddp:
            dist.barrier()

    anneal_frac = float(tc.extra.get("anneal_frac", tc.decay_frac))
    decay_start = int(total_steps * (1 - anneal_frac)) if (anneal and not sft) else None
    annealed = False
    model.train()
    last_ckpt = time.time()
    t_log, tok_log = time.time(), 0
    stop_reason = "fertig"
    mom_warm = int(tc.extra.get("muon_momentum_warmup", 300))
    while step < total_steps:
        if decay_start is not None and not annealed and step >= decay_start:
            loader.set_weights(anneal)
            annealed = True
            log(f"Abkühlphase: Mischung { {k: round(v, 3) for k, v in loader.weights.items()} }")
        f = wsd(step, tc.warmup_steps, total_steps, tc.decay_frac, tc.min_lr_frac)
        for o in opts:
            for g in o.param_groups:
                g["lr"] = g["base_lr"] * f
            if isinstance(o, Muon):
                w = min(1.0, step / max(1, mom_warm))
                for g in o.param_groups:
                    g["momentum"] = 0.85 + (tc.muon_momentum - 0.85) * w
        if sft:
            toks, msks = loader.next_batch(tc.global_batch_seqs)
        else:
            toks = loader.next_batch(tc.global_batch_seqs)
            msks = np.ones_like(toks, dtype=np.uint8)
        # gleicher globaler Batch auf allen Rängen, jeder nimmt seinen Teil
        toks = toks.reshape(world, accum, micro, -1)[rank]
        msks = msks.reshape(world, accum, micro, -1)[rank]
        ntok_total = float(msks[:, :, 1:].sum())
        if ddp:
            t = torch.tensor([ntok_total], device=device)
            dist.all_reduce(t)
            ntok_total = float(t.item()) / world  # Mittel je Rang, da DDP Gradienten mittelt
        loss_acc = torch.zeros((), device=device)
        nll_acc = torch.zeros((), device=device)
        for a in range(accum):
            tb = torch.from_numpy(toks[a].astype(np.int64)).to(device, non_blocking=True)
            mb = torch.from_numpy(msks[a].astype(np.float32)).to(device, non_blocking=True)
            sync = (a == accum - 1) or not ddp
            ctx = fwd_model.no_sync() if (ddp and not sync) else nullcontext()
            with ctx:
                actx = torch.autocast(device.type, dtype=amp_dtype) if amp_dtype is not None else nullcontext()
                with actx:
                    if ddp:
                        total, nll, nt = fwd_model(tb, mb)
                    else:
                        total, nll, nt = model.loss(tb[:, :-1], tb[:, 1:], mb[:, 1:], z_loss=tc.z_loss)
                l = total * nt / max(ntok_total, 1.0)
                scaler.scale(l).backward()
            nll_acc += nll.detach() * nt.detach()
        for o in opts:
            scaler.unscale_(o)
        gnorm = torch.nn.utils.clip_grad_norm_(model.parameters(), tc.grad_clip if tc.grad_clip > 0 else 1e9)
        # Bei fp16-Überlauf überspringt der Scaler den Schritt (Muon ebenso)
        found_inf = not torch.isfinite(gnorm)
        for o in opts:
            if isinstance(o, Muon):
                if not found_inf:
                    o.step()
            else:
                scaler.step(o)
        scaler.update()
        for o in opts:
            o.zero_grad(set_to_none=True)
        step += 1
        tokens_seen += tokens_per_step
        tok_log += tokens_per_step

        if step % tc.log_every == 0 or step == total_steps:
            nll_v = nll_acc.clone()
            if ddp:
                dist.all_reduce(nll_v)
                nll_v /= world
            loss = float(nll_v) / max(ntok_total, 1.0)
            dt = time.time() - t_log
            tps = tok_log / dt if dt > 0 else 0
            mfu = tps * fpt / (peak * world)
            eta = (total_steps - step) * tokens_per_step / tps / 3600 if tps else 0
            log(f"Schritt {step}/{total_steps}  Verlust {loss:.4f}  |g| {float(gnorm):.3f}  "
                f"lr×{f:.3f}  {tps / 1e3:.1f}k Tok/s  MFU {mfu * 100:.1f}%  {tokens_seen / 1e9:.3f} Mrd. Token  "
                f"Rest {eta:.2f} h  scale {scaler.get_scale() if scaler.is_enabled() else 1:.0f}")
            if metrics_f:
                metrics_f.write(json.dumps({"step": step, "loss": loss, "gnorm": float(gnorm), "lr_factor": f,
                                            "tps": tps, "mfu": mfu, "tokens": tokens_seen,
                                            "t": time.time() - t_start}) + "\n")
                metrics_f.flush()
            t_log, tok_log = time.time(), 0
            if not math.isfinite(loss):
                log("Verlust NaN/Inf - Abbruch")
                raise SystemExit(3)

        if step % tc.eval_every == 0 or step == total_steps:
            if rank == 0:
                ev = run_eval()
                smp = run_samples()
                log("Validierung: " + "  ".join(f"{k} {v:.4f}" for k, v in sorted(ev.items())))
                for pr, s in zip(prompts or [], smp):
                    log(f"  Probe: {pr[:40]!r} -> {s[:160]!r}")
                metrics_f.write(json.dumps({"step": step, "val": ev, "samples": smp}) + "\n")
                metrics_f.flush()
            if ddp:
                dist.barrier()
            t_log, tok_log = time.time(), 0

        stop = time.time() - t_start > tc.time_budget_s
        if ddp:
            t = torch.tensor([1.0 if stop else 0.0], device=device)
            dist.all_reduce(t)
            stop = t.item() > 0
        if stop:
            stop_reason = "zeitbudget"
            log(f"Zeitbudget erreicht ({(time.time() - t_start) / 3600:.2f} h)")
            break
        if time.time() - last_ckpt > tc.ckpt_every_s:
            checkpoint("periodisch")
            last_ckpt = time.time()
            t_log, tok_log = time.time(), 0

    checkpoint(stop_reason)
    if rank == 0:
        # Immer ein ladbares Modell hinterlassen - auch wenn das Zeitbudget vor dem Ende griff
        export_npz(model, mcfg, os.path.join(tc.out_dir, "model"), tok_path, provenance_from=provenance_dirs(tc))
        if step >= total_steps:
            log(f"Fertiges Modell: {os.path.join(tc.out_dir, 'model')}")
        else:
            log(f"Zwischenmodell (Schritt {step}/{total_steps}, Zeitbudget) gespeichert: {os.path.join(tc.out_dir, 'model')}")
    if metrics_f:
        metrics_f.close()
    if ddp:
        dist.destroy_process_group()
    return stop_reason


def main(argv=None):
    ap = argparse.ArgumentParser(description="Aqua 2.0 mit PyTorch trainieren (Paket kern)")
    ap.add_argument("--preset", default="small", choices=sorted(PRESETS))
    ap.add_argument("--model-json", default="")
    ap.add_argument("--train-json", default="")
    ap.add_argument("--data", default="data")
    ap.add_argument("--out", default="out")
    ap.add_argument("--tokenizer", default="")
    ap.add_argument("--mixture", default='{"en": 1.0}')
    ap.add_argument("--anneal-mixture", default="")
    ap.add_argument("--total-tokens", type=float, default=None)
    ap.add_argument("--resume", default="")
    ap.add_argument("--sft", action="store_true")
    ap.add_argument("--prompts", default="[]")
    a = ap.parse_args(argv)
    mcfg = PRESETS[a.preset]
    if a.model_json:
        mcfg = ModelConfig.from_dict({**mcfg.to_dict(), **json.loads(a.model_json)})
    tc = TrainConfig(preset=a.preset, data_dir=a.data, out_dir=a.out, seq_len=mcfg.max_seq_len)
    if a.train_json:
        tc = TrainConfig.from_dict({**tc.to_dict(), **json.loads(a.train_json)})
    if a.total_tokens is not None:
        tc.total_tokens = a.total_tokens
    if a.resume:
        tc.resume_from = a.resume
    if a.sft:
        tc.loss_mask = True
    run(tc, mcfg, json.loads(a.mixture), a.tokenizer, json.loads(a.prompts),
        json.loads(a.anneal_mixture) if a.anneal_mixture else None)


if __name__ == "__main__":
    main()
