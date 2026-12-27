"""Grober Speicher- und Durchsatzschätzer für das JAX-Training auf einer TPU v5e-8.

Alle Speicherangaben in GiB (2^30 Byte); eine TPU v5e hat 16 GiB HBM je Chip.

Annahmen (passend zu kern/train.py):
* FSDP über alle Chips: Gewichte (fp32), Optimiererzustand (AdamW: m + v in fp32, mit
  extra["adam_moments_dtype"] = "bfloat16" in bf16) und Gradienten-Akkumulator (fp32) liegen
  gleichmäßig verteilt; dazu pro Mikro-Batch noch einmal fp32-Gradienten und die bf16-Kopie
  der Gewichte für die Rechnung.
* Je Schicht werden die Gewichte zum Rechnen eingesammelt (bf16, aktuelle + vorgeladene
  Schicht) und ihr fp32-Gradient vor dem Verteilen kurz ungeteilt gehalten; ebenso
  Embedding und LM-Kopf.
* remat "block": gespeichert wird nur die Eingabe jeder Schicht (bf16); beim Rückwärtslauf
  wird eine Schicht neu gerechnet. Attention über jax.nn.dot_product_attention (XLA, ohne
  Flash-Kern) hält die Score-Matrix [B, H, T, T] (fp32-Logits + bf16-Wahrscheinlichkeiten +
  fp32-Gradient, ca. 10 Byte je Eintrag) - bei T = 2048 der größte Posten der Aktivierungen.
* Verlust stückweise über 512 Token (Logits fp32 [B, 512, V]).
* Durchsatz: angenommene MFU (Standard 35 %, --mfu) - eine Annahme, keine Messung; echte Werte
  liefert der Messlauf (kern/kaggle/jobs/tpu_smoke_job.py) bzw. die MFU-Spalte im Trainingslog.
Alles ist eine Abschätzung mit Sicherheitsabstand, keine Messung; XLA kann Puffer
zusammenlegen oder zusätzliche anlegen. Die Empfehlung lässt deshalb 8 % Luft.

    python -m kern.tpu_plan --d-model 2560 --layers 27 --heads 32 --kv-heads 8 --ffn 9728 --vocab 49152
    python -m kern.tpu_plan --config aqua_init/config.json --layers 30,32,34 --moments bf16
"""
from __future__ import annotations

import argparse
import json
from typing import Dict, List, Optional

from .config import ModelConfig

GIB = float(2 ** 30)
V5E8 = {"chips": 8, "hbm_gib": 16.0, "peak_flops": 197e12}
SAFETY = 0.92  # nutzbarer Anteil des HBM für die Empfehlung
RESERVE_GIB = 0.6  # Laufzeit, Programmcode, Kommunikationspuffer
SESSION_H = 8.5  # nutzbare Trainingszeit einer 9-h-Kaggle-Sitzung


def hidden_params(cfg: ModelConfig) -> int:
    """Parameter der Schicht-Matrizen (ohne Normen, Embedding, Kopf)."""
    d = cfg.d_model
    return cfg.n_layers * (2 * d * cfg.q_dim + 2 * d * cfg.kv_dim + 3 * d * cfg.ffn_dim)


def opt_bytes(cfg: ModelConfig, optimizer: str = "adamw", moments: str = "fp32") -> float:
    """Optimiererzustand in Byte: AdamW m + v (je 4 Byte, bf16 je 2) für alle Parameter;
    Muon: Momentum (fp32) für die Schicht-Matrizen, AdamW für den Rest."""
    N, Nh = cfg.num_params(True), hidden_params(cfg)
    per = 4 if moments == "bf16" else 8
    return float(per * N if optimizer == "adamw" else 4 * Nh + per * (N - Nh))


def estimate(cfg: ModelConfig, micro_batch_seqs: int, seq_len: int = 2048, n_chips: int = 8,
             hbm_gib: float = 16.0, optimizer: str = "adamw", remat: str = "block", attention: str = "xla",
             mfu: float = 0.35, peak_flops: float = 197e12, global_batch_seqs: int = 256,
             loss_chunk: int = 512, moments: str = "fp32") -> Dict:
    """Speicher je Chip (GiB, Spitze) und Durchsatz (bei angenommener MFU) für eine Konfiguration.
    moments: "fp32" oder "bf16" (extra["adam_moments_dtype"])."""
    if moments not in ("fp32", "bf16"):
        raise ValueError("moments muss fp32 oder bf16 sein")
    if micro_batch_seqs % n_chips:
        raise ValueError("micro_batch_seqs muss durch die Chipzahl teilbar sein")
    N = cfg.num_params(True)
    Nh = hidden_params(cfg)
    c = n_chips
    D, F, L, T = cfg.d_model, cfg.ffn_dim, cfg.n_layers, seq_len
    qd, kvd, H, V = cfg.q_dim, cfg.kv_dim, cfg.n_heads, cfg.vocab_size
    b = micro_batch_seqs // c  # Sequenzen je Chip und Mikro-Batch

    m: Dict[str, float] = {}
    m["gewichte_fp32"] = 4 * N / c
    m["optimierer"] = opt_bytes(cfg, optimizer, moments) / c
    m["grad_akkumulator"] = 4 * N / c
    m["grad_mikro"] = 4 * N / c
    m["gewichte_bf16"] = 2 * N / c
    layer = Nh // L
    m["schicht_eingesammelt"] = layer * (2 + 2 + 4)
    m["embed_kopf_eingesammelt"] = V * D * (2 + 4) * (1 if cfg.tie_embeddings else 2)
    per_block = b * T * 4 * (3 * D + 3 * qd + 4 * kvd + 3 * F)  # bf16 vorwärts + rückwärts einer Schicht
    scores = b * H * T * T * 10 if attention == "xla" else b * T * H * cfg.head_dim * 2 * 4
    if remat == "block":
        m["aktiv_gespeichert"] = L * b * T * D * 2
        m["aktiv_schicht"] = per_block
        m["attention_scores"] = scores
    else:
        m["aktiv_gespeichert"] = L * (per_block / 2 + (b * H * T * T * 6 if attention == "xla" else 0))
        m["aktiv_schicht"] = per_block
        m["attention_scores"] = scores
    m["verlust"] = b * min(loss_chunk, T) * V * 4 * 3 + b * T * D * (2 + 4)
    static = m["gewichte_fp32"] + m["optimierer"] + m["grad_akkumulator"]
    back = sum(m.values())
    update = static + 2 * 4 * N / c  # Updates + Zwischenwerte im Optimiererschritt (fp32)
    peak = max(back, update) + RESERVE_GIB * GIB

    fpt = cfg.flops_per_token(T)
    tps = mfu * peak_flops * n_chips / fpt
    return {
        "params": N, "params_hidden": Nh, "micro_batch_seqs": micro_batch_seqs, "seqs_per_chip": b,
        "parts_gib": {k: v / GIB for k, v in m.items()}, "peak_gib": peak / GIB, "hbm_gib": hbm_gib,
        "fits": peak <= SAFETY * hbm_gib * GIB, "moments": moments,
        "flops_per_token": fpt, "mfu_assumed": mfu, "tok_s": tps, "step_s": global_batch_seqs * T / tps,
        "tokens_per_session": tps * SESSION_H * 3600, "hours_per_1b": 1e9 / tps / 3600,
        "ckpt_params_gib": 4 * N / GIB, "ckpt_opt_gib": opt_bytes(cfg, optimizer, moments) / GIB,
    }


def micro_candidates(n_chips: int, global_batch_seqs: int) -> List[int]:
    out, m = [], n_chips
    while m <= global_batch_seqs:
        if global_batch_seqs % m == 0:
            out.append(m)
        m *= 2
    return out


def recommend(cfg: ModelConfig, global_batch_seqs: int = 256, **kw) -> Dict:
    """Größter Mikro-Batch (Vielfaches der Chipzahl, teilt den globalen Batch), der passt."""
    n_chips = kw.get("n_chips", 8)
    rows = [estimate(cfg, m, global_batch_seqs=global_batch_seqs, **kw) for m in micro_candidates(n_chips, global_batch_seqs)]
    ok = [r for r in rows if r["fits"]]
    kw_flash = dict(kw, attention="flash")
    flash = [m for m in micro_candidates(n_chips, global_batch_seqs)
             if estimate(cfg, m, global_batch_seqs=global_batch_seqs, **kw_flash)["fits"]]
    return {"rows": rows, "micro_batch_seqs": ok[-1]["micro_batch_seqs"] if ok else None,
            "micro_batch_seqs_flash": flash[-1] if flash else None}


def report(cfg: ModelConfig, global_batch_seqs: int = 256, **kw) -> str:
    r = recommend(cfg, global_batch_seqs, **kw)
    first = r["rows"][0]
    seq = kw.get("seq_len", 2048)
    mom = kw.get("moments", "fp32")
    lines = [f"Modell: {cfg.n_layers} Schichten, d_model {cfg.d_model}, Köpfe {cfg.n_heads}/{cfg.n_kv_heads} "
             f"(hd {cfg.head_dim}), ffn {cfg.ffn_dim}, Vokabular {cfg.vocab_size}, "
             f"{'gebunden' if cfg.tie_embeddings else 'ungebunden'}",
             f"  Parameter: {first['params'] / 1e9:.3f} Mrd. (Schicht-Matrizen {first['params_hidden'] / 1e9:.3f} Mrd.); "
             f"Checkpoint: Gewichte fp32 {first['ckpt_params_gib']:.1f} GiB, Optimierer {first['ckpt_opt_gib']:.1f} GiB "
             f"(Tausch braucht kurz 2 x: nur Gewichte {2 * first['ckpt_params_gib']:.1f} GiB, "
             f"mit Optimierer {2 * (first['ckpt_params_gib'] + first['ckpt_opt_gib']):.1f} GiB)",
             f"  {kw.get('n_chips', 8)} Chips x {kw.get('hbm_gib', 16.0):.0f} GiB HBM, seq_len {seq}, "
             f"globaler Batch {global_batch_seqs} Sequenzen, remat {kw.get('remat', 'block')}, "
             f"Optimierer {kw.get('optimizer', 'adamw')}"
             + (f" (Momente {mom})" if kw.get("optimizer", "adamw") == "adamw" or mom != "fp32" else "")]
    too_big = 0
    for row in r["rows"]:
        if too_big >= 2:  # weitere (noch größere) Mikro-Batches passen erst recht nicht
            break
        too_big = 0 if row["fits"] else too_big + 1
        p = row["parts_gib"]
        static = p["gewichte_fp32"] + p["optimierer"] + p["grad_akkumulator"] + p["grad_mikro"] + p["gewichte_bf16"]
        gath = p["schicht_eingesammelt"] + p["embed_kopf_eingesammelt"]
        act = p["aktiv_gespeichert"] + p["aktiv_schicht"] + p["attention_scores"] + p["verlust"]
        lines.append(f"  micro_batch_seqs {row['micro_batch_seqs']:4d} ({row['seqs_per_chip']}/Chip): Spitze "
                     f"{row['peak_gib']:5.1f} GiB = Zustand {static:.1f} (davon Optimierer {p['optimierer']:.1f}) "
                     f"+ eingesammelt {gath:.1f} + Aktivierungen {act:.1f} (davon Attention "
                     f"{p['attention_scores']:.1f}) + Reserve {RESERVE_GIB:.1f} -> {'passt' if row['fits'] else 'zu groß'}")
    lines.append(f"  Durchsatz bei ANGENOMMENER MFU {kw.get('mfu', 0.35) * 100:.0f} % (Annahme, keine Messung): "
                 f"{first['tok_s'] / 1e3:.1f}k Tok/s "
                 f"({first['flops_per_token'] / 1e9:.1f} GFLOP/Token), {first['step_s']:.1f} s/Schritt, "
                 f"{first['tokens_per_session'] / 1e9:.2f} Mrd. Token je Sitzung ({SESSION_H:.1f} h), "
                 f"{first['hours_per_1b']:.1f} h je Mrd. Token")
    rec = r["micro_batch_seqs"]
    if rec:
        hint = ("kleinste Stufe (1 Sequenz je Chip): bei Speichermangel nur noch seq_len/Schichten verringern"
                if rec == kw.get("n_chips", 8) else "der TPU-Job halbiert bei Speichermangel automatisch")
        lines.append(f"  Empfehlung: micro_batch_seqs = {rec} (Akkumulation {global_batch_seqs // rec}); {hint}")
    else:
        lines.append("  Empfehlung: passt selbst mit 1 Sequenz je Chip nicht - weniger Schichten/kürzere Sequenzen")
    if r["micro_batch_seqs_flash"] and r["micro_batch_seqs_flash"] != rec:
        lines.append(f"  (mit Flash-/Splash-Attention ohne T x T-Matrix wären {r['micro_batch_seqs_flash']} möglich)")
    return "\n".join(lines)


def _int_list(s: str) -> List[int]:
    return [int(x) for x in str(s).split(",") if x.strip()]


def main(argv: Optional[List[str]] = None) -> None:
    ap = argparse.ArgumentParser(description="Speicher/Durchsatz für TPU v5e-8 schätzen")
    ap.add_argument("--config", default="", help="config.json (ModelConfig) als Ausgangspunkt")
    ap.add_argument("--d-model", type=int, default=2560)
    ap.add_argument("--layers", default="", help="Schichtzahl oder Liste, z. B. 24,27,30 (Standard 27 bzw. aus --config)")
    ap.add_argument("--heads", type=int, default=32)
    ap.add_argument("--kv-heads", type=int, default=8)
    ap.add_argument("--head-dim", type=int, default=128)
    ap.add_argument("--ffn", type=int, default=9728)
    ap.add_argument("--vocab", type=int, default=49152)
    ap.add_argument("--tied", action="store_true", help="Embedding und Kopf gebunden (Standard: ungebunden)")
    ap.add_argument("--seq-len", type=int, default=2048)
    ap.add_argument("--global-batch", type=int, default=256)
    ap.add_argument("--chips", type=int, default=V5E8["chips"])
    ap.add_argument("--hbm-gib", type=float, default=V5E8["hbm_gib"], help="HBM je Chip in GiB")
    ap.add_argument("--peak-tflops", type=float, default=V5E8["peak_flops"] / 1e12)
    ap.add_argument("--mfu", type=float, default=0.35, help="angenommene MFU für die Durchsatzschätzung")
    ap.add_argument("--optimizer", default="adamw", choices=["adamw", "muon"])
    ap.add_argument("--moments", default="fp32", choices=["fp32", "bf16", "both"],
                    help="AdamW-Momente (extra.adam_moments_dtype); both = beide nacheinander")
    ap.add_argument("--remat", default="block", choices=["block", "none"])
    ap.add_argument("--attention", default="xla", choices=["xla", "flash"])
    a = ap.parse_args(argv)
    if a.config:
        with open(a.config, encoding="utf-8") as f:
            base = json.load(f)
    else:
        base = {"d_model": a.d_model, "n_heads": a.heads, "n_kv_heads": a.kv_heads, "head_dim": a.head_dim,
                "ffn_dim": a.ffn, "vocab_size": a.vocab, "tie_embeddings": a.tied, "max_seq_len": a.seq_len}
    layers = _int_list(a.layers) if a.layers else ([None] if a.config else [27])
    moments = ["fp32", "bf16"] if a.moments == "both" else [a.moments]
    i = 0
    for L in layers:
        cfg = ModelConfig.from_dict(dict(base, **({"n_layers": L} if L else {})))
        for mom in moments:
            if i:
                print()
            i += 1
            print(report(cfg, a.global_batch, seq_len=a.seq_len, n_chips=a.chips, hbm_gib=a.hbm_gib,
                         peak_flops=a.peak_tflops * 1e12, mfu=a.mfu, optimizer=a.optimizer, remat=a.remat,
                         attention=a.attention, moments=mom))


if __name__ == "__main__":
    main()
