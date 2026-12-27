"""Trainingsschleife für Kern (Vortraining und SFT), JAX, ein Host, beliebig viele Chips.

Beispiel (lokal, winziges Modell auf der CPU):
    python -m kern.train --preset test --data data/test --out out/test --total-tokens 2e6

Wichtige Eigenschaften
* FSDP: Gewichte + Optimiererzustand sind über alle Chips verteilt.
* Gradientenakkumulation über Mikro-Batches mit `lax.scan`.
* Zeitbudget: speichert rechtzeitig vor dem Sitzungsende (Kaggle) und kann
  mit `--resume` exakt dort weitermachen (Daten-Cursor inklusive).
"""
from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import sys
import time
from functools import partial
from typing import Dict, Optional, Tuple

import numpy as np

import jax
import jax.numpy as jnp
import optax
from jax.sharding import Mesh, NamedSharding, PartitionSpec as P

from .config import PRESETS, ModelConfig, TrainConfig, save_json
from .data import MixtureLoader, RowLoader
from .model_jax import init_params, loss_fn, param_count, logits_fn
from .optim import build_optimizer, current_lr

PEAK_FLOPS = {"TPU v5 lite": 197e12, "TPU v5e": 197e12, "TPU v4": 275e12, "TPU v6 lite": 918e12,
              "TPU v5": 459e12, "cpu": 1e12}


def log(msg: str) -> None:
    print(time.strftime("%H:%M:%S"), msg, flush=True)


# ============================================================================ Sharding-Helfer
def tree_specs(tree, n_shards: int, fsdp: bool = True):
    """PartitionSpec je Blatt. Gestapelte Schichtgewichte (Pfad enthält 'layers')
    werden nie entlang der Schicht-Achse geteilt."""

    def spec(path, x):
        shape = getattr(x, "shape", ())
        if not fsdp or len(shape) < 2:
            return P()
        names = [str(getattr(k, "key", getattr(k, "name", k))) for k in path]
        stacked = "layers" in names
        dims = list(range(1, len(shape))) if stacked else list(range(len(shape)))
        for d in sorted(dims, key=lambda d: -shape[d]):
            if shape[d] % n_shards == 0 and shape[d] >= n_shards:
                s = [None] * len(shape)
                s[d] = "data"
                return P(*s)
        return P()

    return jax.tree_util.tree_map_with_path(spec, tree)


def to_shardings(mesh, specs):
    return jax.tree.map(lambda s: NamedSharding(mesh, s), specs, is_leaf=lambda x: isinstance(x, P))


# ============================================================================ Checkpoints
def _flat(tree) -> Dict[str, np.ndarray]:
    leaves, _ = jax.tree_util.tree_flatten_with_path(tree)
    out = {}
    for path, x in leaves:
        key = "/".join(str(getattr(k, "key", getattr(k, "idx", getattr(k, "name", k)))) for k in path)
        out[key] = np.asarray(jax.device_get(x))
    return out


def save_checkpoint(ckpt_dir: str, params, opt_state, meta: Dict) -> None:
    tmp = ckpt_dir + ".tmp"
    if os.path.exists(tmp):
        shutil.rmtree(tmp)
    os.makedirs(tmp)
    np.savez(os.path.join(tmp, "params.npz"), **_flat(params))
    opt_leaves = [np.asarray(jax.device_get(x)) for x in jax.tree.leaves(opt_state)]
    np.savez(os.path.join(tmp, "opt.npz"), *opt_leaves)
    save_json(meta, os.path.join(tmp, "meta.json"))
    old = ckpt_dir + ".old"
    if os.path.exists(ckpt_dir):
        if os.path.exists(old):
            shutil.rmtree(old)
        os.replace(ckpt_dir, old)
    os.replace(tmp, ckpt_dir)
    if os.path.exists(old):
        shutil.rmtree(old)


def load_params_npz(path: str, like) -> Dict:
    """Lädt params.npz in die Struktur von `like` (gleiche Schlüssel)."""
    z = np.load(path)
    leaves, treedef = jax.tree_util.tree_flatten_with_path(like)
    out = []
    for p, x in leaves:
        key = "/".join(str(getattr(k, "key", getattr(k, "idx", getattr(k, "name", k)))) for k in p)
        a = z[key]
        if a.shape != x.shape:
            raise ValueError(f"Form passt nicht für {key}: {a.shape} vs {x.shape}")
        out.append(a.astype(np.float32))
    return jax.tree_util.tree_unflatten(treedef, out)


def load_opt_npz(path: str, like):
    z = np.load(path)
    leaves, treedef = jax.tree_util.tree_flatten(like)
    arrs = [z[f"arr_{i}"] for i in range(len(leaves))]
    for a, x in zip(arrs, leaves):
        if tuple(a.shape) != tuple(x.shape):
            raise ValueError("Optimiererzustand passt nicht zur Konfiguration")
    return jax.tree_util.tree_unflatten(treedef, arrs)


# ============================================================================ Training
def build_step_fns(mcfg: ModelConfig, tc: TrainConfig, tx, mesh, param_sh, opt_sh, accum: int):
    act_spec = NamedSharding(mesh, P("data", None, None)) if mesh.size > 1 else None
    batch_sh = NamedSharding(mesh, P(None, "data", None))

    def micro_loss(params, tok, msk):
        inp, tgt, m = tok[:, :-1], tok[:, 1:], msk[:, 1:]
        total, (nll, ntok) = loss_fn(params, inp, tgt, m, mcfg, z_loss=tc.z_loss, remat=tc.remat,
                                     act_spec=act_spec)
        return total * ntok, (nll * ntok, ntok)

    grad_fn = jax.value_and_grad(micro_loss, has_aux=True)

    def train_step(params, opt_state, tokens, masks):
        def body(carry, xs):
            g_acc, nll_acc, n_acc = carry
            tok, msk = xs
            (_, (nll_sum, ntok)), g = grad_fn(params, tok, msk)
            g_acc = jax.tree.map(lambda a, b: a + b.astype(jnp.float32), g_acc, g)
            return (g_acc, nll_acc + nll_sum, n_acc + ntok), None

        g0 = jax.tree.map(lambda p: jnp.zeros(p.shape, jnp.float32), params)
        g0 = jax.lax.with_sharding_constraint(g0, param_sh)
        (g, nll_sum, ntok), _ = jax.lax.scan(body, (g0, jnp.float32(0), jnp.float32(0)), (tokens, masks))
        g = jax.tree.map(lambda x: x / ntok, g)
        gnorm = optax.global_norm(g)
        updates, opt_state = tx.update(g, opt_state, params)
        params = optax.apply_updates(params, updates)
        return params, opt_state, {"loss": nll_sum / ntok, "gnorm": gnorm, "ntok": ntok}

    train_step = jax.jit(train_step, in_shardings=(param_sh, opt_sh, batch_sh, batch_sh),
                         out_shardings=(param_sh, opt_sh, None), donate_argnums=(0, 1))

    eval_sh = NamedSharding(mesh, P("data", None))

    def eval_step(params, tok, msk):
        inp, tgt, m = tok[:, :-1], tok[:, 1:], msk[:, 1:]
        _, (nll, ntok) = loss_fn(params, inp, tgt, m, mcfg, z_loss=0.0, remat="none", act_spec=act_spec)
        return nll, ntok

    eval_step = jax.jit(eval_step, in_shardings=(param_sh, eval_sh, eval_sh))
    return train_step, eval_step, batch_sh, eval_sh


def run(tc: TrainConfig, mcfg: ModelConfig, mixture: Dict[str, float], tok_path: str = "",
        sample_prompts: Optional[list] = None, anneal_mixture: Optional[Dict[str, float]] = None) -> str:
    t_start = time.time()
    os.makedirs(tc.out_dir, exist_ok=True)
    devices = jax.devices()
    n_dev = len(devices)
    mesh = Mesh(np.array(devices), ("data",))
    kind = devices[0].device_kind
    peak = PEAK_FLOPS.get(kind, PEAK_FLOPS.get(devices[0].platform, 1e12))
    log(f"Geräte: {n_dev} x {kind}  (JAX {jax.__version__})")

    assert tc.global_batch_seqs % tc.micro_batch_seqs == 0
    assert tc.micro_batch_seqs % n_dev == 0, "micro_batch_seqs muss durch Gerätezahl teilbar sein"
    accum = tc.global_batch_seqs // tc.micro_batch_seqs
    tokens_per_step = tc.global_batch_seqs * tc.seq_len
    total_steps = max(1, int(math.ceil(tc.total_tokens / tokens_per_step)))

    # ---------------- Daten
    sft = tc.loss_mask
    if sft:
        loader = RowLoader(tc.data_dir, seed=tc.seed)
        assert loader.T1 == tc.seq_len + 1, f"SFT-Zeilenlänge {loader.T1} != seq_len+1"
    else:
        loader = MixtureLoader(tc.data_dir, tc.seq_len, mixture, seed=tc.seed)
        log(f"Mischung: { {k: round(v, 3) for k, v in loader.weights.items()} }")

    # ---------------- Parameter + Optimierer (direkt verteilt erzeugen)
    key = jax.random.PRNGKey(tc.seed)
    abstract = jax.eval_shape(lambda k: init_params(mcfg, k), key)
    p_specs = tree_specs(abstract, n_dev, tc.fsdp)
    param_sh = to_shardings(mesh, p_specs)
    tx = build_optimizer(tc, total_steps, abstract)
    opt_abstract = jax.eval_shape(tx.init, abstract)
    opt_sh = to_shardings(mesh, tree_specs(opt_abstract, n_dev, tc.fsdp))

    step = 0
    tokens_seen = 0
    resume_meta = None
    ckpt_dir = os.path.join(tc.out_dir, "checkpoint")
    if tc.resume_from:
        rdir = os.path.join(tc.resume_from, "checkpoint") if not tc.resume_from.endswith("checkpoint") else tc.resume_from
        with open(os.path.join(rdir, "meta.json")) as f:
            resume_meta = json.load(f)
        params = jax.device_put(load_params_npz(os.path.join(rdir, "params.npz"), abstract), param_sh)
        opt_state = jax.device_put(load_opt_npz(os.path.join(rdir, "opt.npz"), opt_abstract), opt_sh)
        step = int(resume_meta["step"])
        tokens_seen = int(resume_meta["tokens_seen"])
        loader.load_state_dict(resume_meta["loader"])
        log(f"Fortsetzen ab Schritt {step} ({tokens_seen / 1e9:.2f} Mrd. Token)")
    else:
        if tc.init_from:
            src = tc.init_from
            if os.path.isdir(src):
                cand = [os.path.join(src, "checkpoint", "params.npz"), os.path.join(src, "params.npz"),
                        os.path.join(src, "model", "params.npz")]
                src = next(c for c in cand if os.path.exists(c))
            params = jax.device_put(load_params_npz(src, abstract), param_sh)
            log(f"Gewichte geladen aus {src}")
        else:
            params = jax.jit(lambda k: init_params(mcfg, k), out_shardings=param_sh)(key)
        opt_state = jax.jit(tx.init, out_shardings=opt_sh)(params)

    n_params = param_count(abstract)
    fpt = mcfg.flops_per_token(tc.seq_len)
    log(f"Modell: {n_params / 1e6:.1f}M Parameter ({mcfg.num_params(False) / 1e6:.1f}M ohne Embeddings), "
        f"{fpt / 1e9:.2f} GFLOP/Token")
    log(f"Batch: {tc.global_batch_seqs} x {tc.seq_len} = {tokens_per_step / 1e6:.2f}M Token/Schritt, "
        f"Akkumulation {accum}, Schritte gesamt {total_steps}")

    train_step, eval_step, batch_sh, eval_sh = build_step_fns(mcfg, tc, tx, mesh, param_sh, opt_sh, accum)

    # ---------------- Validierung
    if sft:
        vb = loader.val_batch()
        val_sets = {"sft": vb} if vb is not None else {}
    else:
        val_sets = {k: (v, np.ones_like(v, dtype=np.uint8)) for k, v in loader.val_batches(n_dev * 4).items()}

    def run_eval() -> Dict[str, float]:
        res = {}
        for name, (vt, vm) in val_sets.items():
            n = (vt.shape[0] // n_dev) * n_dev
            if n == 0:
                continue
            tot, cnt = 0.0, 0.0
            for i in range(0, n, n_dev * 4):
                sl = slice(i, min(n, i + n_dev * 4))
                k = ((sl.stop - sl.start) // n_dev) * n_dev
                if k == 0:
                    continue
                t = jax.device_put(vt[sl.start:sl.start + k].astype(np.int32), eval_sh)
                m = jax.device_put(vm[sl.start:sl.start + k].astype(np.int32), eval_sh)
                nll, nt = eval_step(params, t, m)
                tot += float(nll) * float(nt)
                cnt += float(nt)
            res[name] = tot / max(cnt, 1)
        return res

    # ---------------- Proben-Generierung (Plausibilitätscheck)
    tok = None
    if tok_path and os.path.exists(tok_path):
        from .tokenizer import Tokenizer
        tok = Tokenizer.load(tok_path)
    sample_prompts = sample_prompts or []
    samp_len = 96
    rep_sh = NamedSharding(mesh, P())
    samp_fn = jax.jit(lambda p, t: logits_fn(p, t, mcfg), in_shardings=(param_sh, rep_sh))

    def run_samples(n_new: int = 40):
        if tok is None or not sample_prompts:
            return []
        outs = []
        for pr in sample_prompts:
            ids = tok.encode(pr) if isinstance(pr, str) else list(pr)
            ids = ids[-(samp_len - n_new):]
            L = len(ids)
            buf = np.full((1, samp_len), tok.pad_id, dtype=np.int32)
            buf[0, :L] = ids
            for j in range(n_new):
                lg = samp_fn(params, jax.device_put(buf, rep_sh))
                nxt = int(jnp.argmax(lg[0, L + j - 1]))
                buf[0, L + j] = nxt
                if nxt in (tok.eot_id, tok.im_end_id):
                    break
            outs.append(tok.decode(buf[0, L:L + n_new].tolist()))
        return outs

    tokens0 = tokens_seen  # Stand zu Beginn dieser Sitzung (für Durchsatzschätzung bei Fortsetzung)
    meta_base = {"model": mcfg.to_dict(), "train": tc.to_dict(), "mixture": mixture, "total_steps": total_steps}
    save_json(meta_base, os.path.join(tc.out_dir, "run_config.json"))
    metrics_f = open(os.path.join(tc.out_dir, "metrics.jsonl"), "a")

    def checkpoint(reason: str):
        if os.environ.get("KERN_NO_CKPT"):  # Messläufe: nichts speichern
            return
        t0 = time.time()
        meta = dict(meta_base, step=step, tokens_seen=tokens_seen, loader=loader.state_dict(),
                    elapsed_s=time.time() - t_start, session_tokens=tokens_seen - tokens0, reason=reason)
        save_checkpoint(ckpt_dir, params, opt_state, meta)
        log(f"Checkpoint gespeichert (Schritt {step}, {reason}) in {time.time() - t0:.0f}s")

    if anneal_mixture and not sft:
        decay_start = int(total_steps * (1 - float(tc.extra.get("anneal_frac", tc.decay_frac))))
    else:
        decay_start = None
    annealed = False

    last_ckpt = time.time()
    t_log = time.time()
    tok_log = 0
    first = True
    stop_reason = "fertig"
    while step < total_steps:
        if decay_start is not None and not annealed and step >= decay_start:
            loader.set_weights(anneal_mixture)
            annealed = True
            log(f"Abkühlphase: Mischung jetzt { {k: round(v, 3) for k, v in loader.weights.items()} }")
        if sft:
            toks, msks = loader.next_batch(tc.global_batch_seqs)
        else:
            toks = loader.next_batch(tc.global_batch_seqs)
            msks = np.ones_like(toks, dtype=np.int32)
        toks = toks.reshape(accum, tc.micro_batch_seqs, tc.seq_len + 1)
        msks = msks.reshape(accum, tc.micro_batch_seqs, tc.seq_len + 1).astype(np.int32)
        tb = jax.device_put(toks, batch_sh)
        mb = jax.device_put(msks, batch_sh)
        if first:
            log("Kompiliere Trainingsschritt ...")
            tc0 = time.time()
        params, opt_state, m = train_step(params, opt_state, tb, mb)
        step += 1
        if first:
            jax.block_until_ready(m["loss"])
            log(f"Kompiliert in {time.time() - tc0:.0f}s")
            first = False
            t_log = time.time()
            tok_log = 0
        else:
            tok_log += tokens_per_step
        tokens_seen += tokens_per_step

        if step % tc.log_every == 0 or step == total_steps:
            loss = float(m["loss"])
            gn = float(m["gnorm"])
            dt = time.time() - t_log
            tps = tok_log / dt if dt > 0 and tok_log else 0.0
            mfu = tps * fpt / (peak * n_dev) if tps else 0.0
            lr = current_lr(tc, total_steps, step)
            eta = (total_steps - step) * tokens_per_step / tps / 3600 if tps else 0
            log(f"Schritt {step}/{total_steps}  Verlust {loss:.4f}  |g| {gn:.3f}  lr {lr:.2e}  "
                f"{tps / 1e3:.1f}k Tok/s  MFU {mfu * 100:.1f}%  {tokens_seen / 1e9:.3f} Mrd. Token  "
                f"Rest {eta:.2f} h")
            if os.environ.get("KERN_MEMLOG"):
                try:
                    ms = jax.local_devices()[0].memory_stats() or {}
                    log(f"Speicher Gerät 0: Spitze {ms.get('peak_bytes_in_use', 0) / 2**30:.2f} GiB, "
                        f"jetzt {ms.get('bytes_in_use', 0) / 2**30:.2f} GiB, Grenze {ms.get('bytes_limit', 0) / 2**30:.2f} GiB")
                except Exception as e:  # nicht jedes Backend liefert Werte
                    log(f"Speicher: keine Angabe ({e})")
            metrics_f.write(json.dumps({"step": step, "loss": loss, "gnorm": gn, "lr": lr, "tps": tps,
                                        "mfu": mfu, "tokens": tokens_seen, "t": time.time() - t_start}) + "\n")
            metrics_f.flush()
            t_log = time.time()
            tok_log = 0
            if not math.isfinite(loss):
                stop_reason = "NaN"
                log("Verlust ist NaN/Inf - Abbruch ohne Speichern")
                metrics_f.close()
                raise SystemExit(3)

        if step % tc.eval_every == 0 or step == total_steps:
            ev = run_eval()
            smp = run_samples()
            log("Validierung: " + "  ".join(f"{k} {v:.4f}" for k, v in sorted(ev.items())))
            for pr, s in zip(sample_prompts, smp):
                log(f"  Probe: {pr[:40]!r} -> {s[:160]!r}")
            metrics_f.write(json.dumps({"step": step, "val": ev, "samples": smp}) + "\n")
            metrics_f.flush()
            t_log = time.time()
            tok_log = 0

        elapsed = time.time() - t_start
        if elapsed > tc.time_budget_s:
            stop_reason = "zeitbudget"
            log(f"Zeitbudget erreicht ({elapsed / 3600:.2f} h)")
            break
        if time.time() - last_ckpt > tc.ckpt_every_s:
            checkpoint("periodisch")
            last_ckpt = time.time()
            t_log = time.time()
            tok_log = 0

    checkpoint(stop_reason)
    if step >= total_steps:
        # Endgültige Gewichte zusätzlich separat (für Export/SFT)
        mdir = os.path.join(tc.out_dir, "model")
        os.makedirs(mdir, exist_ok=True)
        np.savez(os.path.join(mdir, "params.npz"), **_flat(params))
        save_json(mcfg.to_dict(), os.path.join(mdir, "config.json"))
        if tok_path and os.path.exists(tok_path):
            shutil.copy(tok_path, os.path.join(mdir, "tokenizer.json"))
        log(f"Fertiges Modell gespeichert in {mdir}")
    metrics_f.close()
    return stop_reason


def main(argv=None):
    ap = argparse.ArgumentParser(description="Kern trainieren")
    ap.add_argument("--preset", default="base", choices=sorted(PRESETS))
    ap.add_argument("--model-json", default="", help="ModelConfig als JSON (überschreibt Felder)")
    ap.add_argument("--train-json", default="", help="TrainConfig als JSON (überschreibt Felder)")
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
    anneal = json.loads(a.anneal_mixture) if a.anneal_mixture else None
    run(tc, mcfg, json.loads(a.mixture), a.tokenizer, json.loads(a.prompts), anneal)


if __name__ == "__main__":
    main()
