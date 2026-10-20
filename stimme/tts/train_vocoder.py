"""Vokoder-Training (ARCHITEKTUR.md §7).

    python -m stimme.tts.train_vocoder --run NAME --threads 2 --max-hours 4 [--resume] [--stage mel|gan]
                                       [--init CKPT] [--mel-source DIR] [--config configs/vocoder_main.json]
                                       [--set train.batch_size=32 ...] [--data DIR] [--bench-steps N]

Stufe ``mel``: Mel-L1 + Multi-Resolution-STFT auf zufälligen Wellenform-Segmenten, Eingabe-Mel mit Störungen (Rauschen,
Glättung, Tilt) als Robustheit gegenüber unperfekten vorhergesagten Mels. Stufe ``gan``: Feintuning mit
Multi-Resolution-Spektrogramm-Diskriminator (Hinge/LSGAN + Feature-Matching) ab ``--init`` (Ergebnis der Stufe ``mel``).

Segment-Ausrichtung: Ein Segment startet bei ``k*hop`` und hat ``S = seg//hop`` Frames; Eingabe sind die Mel-Frames ``k..k+S``
(``S+1`` Stück, Frame ``t`` ist auf Sample ``t*hop`` zentriert), Ziel die Samples ``[k*hop, (k+S)*hop)``. Die iSTFT liefert
genau ``S*hop`` Samples -> exakte Ausrichtung ohne Versatz; die Ränder sehen echten Kontext (aus ``mel.f16``).

``--mel-source DIR`` (Feintuning auf vorhergesagten Mels des Akustikmodells): ``DIR/mel.f16`` hat **dasselbe Layout wie**
``tts/mel.f16`` (float16 ``[Σ n_frames, 80]``, gleiche ``manifest.jsonl``/``mel_offset``/``n_frames``, Frame-genau gleich lang,
also mit Referenzdauern erzeugt) und enthält statt des echten das vorhergesagte (rohe, denormalisierte) Log-Mel. Optional
``DIR/valid.u8`` (uint8 je Manifest-Zeile, 1 = vorhanden) wenn nur eine Teilmenge berechnet wurde. Optional ``DIR/f0.f16`` (Layout wie
``tts/f0.f16``) mit dem vom Akustikmodell vorhergesagten F0 (für F0-konditionierte Modelle; sonst das echte F0).
Ziel bleibt immer die echte Wellenform. Mit Wahrscheinlichkeit ``aug.mel_source_mix`` wird je Segment das vorhergesagte Mel
statt des gestörten echten benutzt.
"""
from __future__ import annotations

import argparse
import copy
import json
import math
import os
import signal
import time
from pathlib import Path

# Bei überbelegten Kernen (mehrere Agenten/Trainings) bremsen wartende OpenMP-Threads durch Busy-Waiting alle aus
# (gemessen: 2 Threads unter Last 0,29 it/s mit Standard-Spin vs. 0,95 it/s mit PASSIVE) -> vor dem Laden von torch setzen.
os.environ.setdefault("OMP_WAIT_POLICY", "PASSIVE")

import numpy as np  # noqa: E402
import torch  # noqa: E402

from stimme.audio.features import tts_mel  # noqa: E402
from stimme.config import RUNS, TTS, TTS_DATA
from stimme.tts.losses import (MultiResDiscriminator, MultiResSTFTLoss, d_loss, feature_matching, g_adv_loss,
                               mel_l1)
from stimme.tts.vocoder import build_vocoder, count_params, save_checkpoint

REPO_CONFIG = Path(__file__).resolve().parents[2] / "configs" / "vocoder_main.json"

DEFAULT_CFG: dict = {
    "model": {},  # Standardwerte aus stimme.tts.vocoder.DEFAULT_MODEL_CFG
    "train": {"segment_samples": 16384, "batch_size": 16, "seed": 1234,
              "warm_start": None},  # Pfad eines ConvNeXt-Vokoder-Checkpoints: Backbone-Gewichte für model.type='sf' ($STIMME_DATA wird ersetzt)
    "aug": {"p_noise": 0.8, "noise_max": 0.12, "p_blur": 0.35, "blur_max": 0.3, "tilt_max": 0.05, "mel_source_mix": 0.5,
            "f0_drop": 0.25, "f0_jitter": 0.03,
            # nur model.type='sf' (augment_f0_sf): glatte relative F0-Verschiebung, Stimmhaft-Fehler (Streifen von ~7 Frames)
            "f0_shift": 0.01, "f0_vuv_rows": 0.5, "f0_vuv_start": 0.012},
    "loss": {"w_mel": 15.0, "w_stft": 1.0, "stft_fft": [512, 1024, 2048], "w_adv": 1.0, "w_fm": 2.0, "adv": "hinge",
             "stft_on_pred": True},  # False: MR-STFT nur auf Segmenten mit echtem Mel/F0 (vorhergesagtes F0 passt nicht zu den Obertönen der Aufnahme)
    "optim": {"lr": 6e-4, "min_lr_frac": 0.02, "warmup_steps": 300, "betas": [0.9, 0.99], "weight_decay": 0.01,
              "grad_clip": 10.0, "ema_decay": 0.999},
    "gan": {"lr": 2e-4, "lr_d": 2e-4, "min_lr_frac": 0.1, "warmup_steps": 100, "betas": [0.8, 0.99], "d_channels": 16,
            "d_batch": 8, "d_bf16": True},
    "val": {"every_s": 300, "n_segments": 32, "segment_samples": 32768},
    "ckpt_minutes": 8,
    "log_seconds": 30,
}


def deep_update(base: dict, new: dict) -> dict:
    for k, v in new.items():
        if isinstance(v, dict) and isinstance(base.get(k), dict):
            deep_update(base[k], v)
        else:
            base[k] = v
    return base


def load_config(path: str | Path | None, overrides: list[str] | None = None) -> dict:
    cfg = copy.deepcopy(DEFAULT_CFG)
    p = Path(path) if path else REPO_CONFIG
    if p.is_file():
        deep_update(cfg, json.loads(p.read_text()))
    for o in overrides or []:
        key, _, val = o.partition("=")
        try:
            v = json.loads(val)
        except json.JSONDecodeError:
            v = val
        d = cfg
        parts = key.split(".")
        for q in parts[:-1]:
            d = d.setdefault(q, {})
        d[parts[-1]] = v
    return cfg


# --------------------------------------------------------------------------------------------------
# Daten
# --------------------------------------------------------------------------------------------------
class TTSData:
    """Memmap-Zugriff auf ``tts/{manifest.jsonl, wav22k.i16, mel.f16}`` (+ optional vorhergesagte Mels)."""

    def __init__(self, data_dir: str | Path = TTS_DATA, mel_source: str | Path | None = None):
        d = Path(data_dir)
        self.rows = [json.loads(line) for line in (d / "manifest.jsonl").read_text().splitlines() if line.strip()]
        self.wav = np.memmap(d / "wav22k.i16", dtype=np.int16, mode="r")
        self.mel = np.memmap(d / "mel.f16", dtype=np.float16, mode="r").reshape(-1, TTS.n_mels)
        f0_path = d / "f0.f16"
        self.f0 = np.memmap(f0_path, dtype=np.float16, mode="r") if f0_path.is_file() else None  # [Σ n_frames] Hz, 0 = stimmlos
        if self.f0 is not None and self.f0.shape[0] != self.mel.shape[0]:
            raise ValueError(f"f0.f16 ({self.f0.shape[0]} Frames) passt nicht zu mel.f16 ({self.mel.shape[0]} Frames)")
        self.pred = None
        self.pred_f0 = None
        self.pred_valid = np.ones(len(self.rows), dtype=bool)
        if mel_source:
            ms = Path(mel_source)
            self.pred = np.memmap(ms / "mel.f16", dtype=np.float16, mode="r").reshape(-1, TTS.n_mels)
            if self.pred.shape != self.mel.shape:
                raise ValueError(f"--mel-source: Form {self.pred.shape} passt nicht zu tts/mel.f16 {self.mel.shape}")
            if (ms / "f0.f16").is_file():  # optional: vom Akustikmodell vorhergesagtes F0 (Layout wie tts/f0.f16)
                self.pred_f0 = np.memmap(ms / "f0.f16", dtype=np.float16, mode="r")
                if self.pred_f0.shape != (self.mel.shape[0],):
                    raise ValueError("--mel-source: f0.f16 passt nicht zu mel.f16")
            if (ms / "valid.u8").is_file():
                self.pred_valid = np.fromfile(ms / "valid.u8", dtype=np.uint8).astype(bool)

    def split(self, name: str) -> list[int]:
        return [i for i, r in enumerate(self.rows) if r["split"] == name]


class SegmentSampler:
    """Zufällige, Frame-ausgerichtete Segmente ``(mel_in [B, S+1, 80], mel_pred_flag, wav [B, S*hop])``."""

    def __init__(self, data: TTSData, split: str, seg_samples: int, seed: int):
        self.data, self.hop = data, TTS.hop
        self.S = seg_samples // self.hop
        idx = [i for i in data.split(split) if data.rows[i]["n_frames"] - 1 >= self.S]
        if not idx:
            raise ValueError(f"Keine Äusserung im Split '{split}' mit >= {seg_samples} Samples")
        self.idx = np.array(idx)
        w = np.array([data.rows[i]["n_frames"] - self.S for i in idx], dtype=np.float64)
        self.p = w / w.sum()
        self.rng = np.random.default_rng(seed)
        self.pred_idx = np.array([data.pred_valid[i] for i in self.idx])

    def _cut(self, i: int, k: int, use_pred: bool) -> tuple[np.ndarray, np.ndarray, np.ndarray | None]:
        r, S = self.data.rows[i], self.S
        m0 = r["mel_offset"] + k
        src = self.data.pred if (use_pred and self.data.pred is not None) else self.data.mel
        w0 = r["wav_offset"] + k * self.hop
        f0_src = self.data.pred_f0 if (use_pred and self.data.pred_f0 is not None) else self.data.f0
        f0 = None if f0_src is None else f0_src[m0:m0 + S + 1]
        return src[m0:m0 + S + 1], self.data.wav[w0:w0 + S * self.hop], f0

    def batch(self, B: int, pred_mix: float = 0.0) -> tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor | None]:
        """-> (mel_in float32 [B, S+1, 80], wav float32 [B, S*hop], is_pred bool [B], f0 float32 [B, S+1] | None)."""
        sel = self.rng.choice(len(self.idx), size=B, p=self.p)
        mels = np.empty((B, self.S + 1, TTS.n_mels), dtype=np.float32)
        wavs = np.empty((B, self.S * self.hop), dtype=np.float32)
        f0s = None if self.data.f0 is None else np.empty((B, self.S + 1), dtype=np.float32)
        is_pred = np.zeros(B, dtype=bool)
        for b, j in enumerate(sel):
            i = int(self.idx[j])
            r = self.data.rows[i]
            k = int(self.rng.integers(0, r["n_frames"] - self.S))
            use_pred = bool(self.data.pred is not None and self.pred_idx[j] and self.rng.random() < pred_mix)
            m, w, f = self._cut(i, k, use_pred)
            mels[b], wavs[b] = m, w
            if f0s is not None:
                f0s[b] = f
            is_pred[b] = use_pred
        wavs *= np.float32(1.0 / 32768.0)
        return (torch.from_numpy(mels), torch.from_numpy(wavs), torch.from_numpy(is_pred),
                None if f0s is None else torch.from_numpy(f0s))

    def fixed(self, n: int, seed: int = 4321) -> tuple[torch.Tensor, torch.Tensor, torch.Tensor | None]:
        """Feste Validierungssegmente (Mitte jeder gewählten Äusserung): (Mel, Wellenform, F0 | None)."""
        rng = np.random.default_rng(seed)
        sel = rng.permutation(len(self.idx))[:n]
        mels, wavs, f0s = [], [], []
        for j in sorted(sel):
            i = int(self.idx[j])
            r = self.data.rows[i]
            k = (r["n_frames"] - 1 - self.S) // 2
            m, w, f = self._cut(i, k, False)
            mels.append(np.asarray(m, dtype=np.float32))
            wavs.append(np.asarray(w, dtype=np.float32) / 32768.0)
            if f is not None:
                f0s.append(np.asarray(f, dtype=np.float32))
        return (torch.from_numpy(np.stack(mels)), torch.from_numpy(np.stack(wavs)),
                torch.from_numpy(np.stack(f0s)) if f0s else None)


def augment_mel(mel: torch.Tensor, cfg: dict, gen: torch.Generator, fixed: bool = False) -> torch.Tensor:
    """Störungen am Log-Mel ``[B, T, 80]`` (simulieren Fehler eines Akustikmodells).

    Rauschen (Std je Beispiel in ``[0, noise_max]``), Glättung entlang Frequenz und Zeit (``[a, 1-2a, a]``, a ≤ blur_max),
    schwacher zufälliger Tilt/Gain über die Mel-Achse. ``fixed=True``: feste mittlere Stärke (für reproduzierbare Validierung).
    """
    B, T, M = mel.shape
    if fixed:
        sig = torch.full((B, 1, 1), 0.08)
        a = torch.full((B, 1, 1), 0.15)
        tilt = torch.zeros(B, 1, 1)
    else:
        u = lambda *s: torch.rand(*s, generator=gen)  # noqa: E731
        sig = u(B, 1, 1) * cfg["noise_max"] * (u(B, 1, 1) < cfg["p_noise"]).float()
        a = u(B, 1, 1) * cfg["blur_max"] * (u(B, 1, 1) < cfg["p_blur"]).float()
        tilt = (u(B, 1, 1) * 2 - 1) * cfg["tilt_max"]
    x = mel
    if float(a.max()) > 0:
        fl, fr = torch.cat([x[..., :1], x[..., :-1]], -1), torch.cat([x[..., 1:], x[..., -1:]], -1)
        x = (1 - 2 * a) * x + a * (fl + fr)
        tl, tr = torch.cat([x[:, :1], x[:, :-1]], 1), torch.cat([x[:, 1:], x[:, -1:]], 1)
        x = (1 - 2 * a) * x + a * (tl + tr)
    x = x + sig * torch.randn(B, T, M, generator=gen) + tilt * torch.linspace(-1, 1, M).view(1, 1, M)
    return x


def augment_f0(f0: torch.Tensor, cfg: dict, gen: torch.Generator) -> torch.Tensor:
    """F0-Störungen für das Training: Frequenz-Jitter (glatt, Std je Segment U(0, f0_jitter)) auf stimmhaften Frames und mit
    Wahrscheinlichkeit ``f0_drop`` je Segment komplettes Weglassen (NaN = unbekannt), damit der Vokoder auch ohne F0 funktioniert."""
    B, T = f0.shape
    sig = torch.rand(B, 1, generator=gen) * cfg["f0_jitter"]
    noise = torch.randn(B, T, generator=gen)
    noise = torch.nn.functional.avg_pool1d(noise.unsqueeze(1), 5, 1, 2, count_include_pad=False).squeeze(1) * 2.0  # glatt
    out = torch.where(f0 > 0, f0 * torch.exp(sig * noise), f0)
    drop = torch.rand(B, 1, generator=gen) < cfg["f0_drop"]
    return torch.where(drop, torch.full_like(out, float("nan")), out)


def augment_f0_sf(f0: torch.Tensor, cfg: dict, gen: torch.Generator) -> torch.Tensor:
    """F0-Störungen für den Quelle-Filter-Vokoder (kein NaN): glatte relative Verschiebung (je Segment Amplitude U(0, f0_shift),
    ~1 % -> Obertöne bei 5 kHz wandern um bis zu 50 Hz) und mit Wahrscheinlichkeit ``f0_vuv_rows`` Stimmhaft-Fehler: zufällige
    ~7-Frame-Streifen werden stimmlos gesetzt bzw. stimmlose Frames bekommen ein Pseudo-F0 (Segmentmittel der stimmhaften Frames)."""
    B, T = f0.shape
    f0 = torch.nan_to_num(f0.float(), nan=0.0)
    amp = torch.rand(B, 1, generator=gen) * cfg["f0_shift"]
    sm = torch.randn(B, T, generator=gen)
    sm = torch.nn.functional.avg_pool1d(sm.unsqueeze(1), 15, 1, 7, count_include_pad=False).squeeze(1)
    sm = (sm / sm.std(dim=1, keepdim=True).clamp_min(1e-6)).clamp(-2, 2) * 0.5
    bias = torch.rand(B, 1, generator=gen) * 2 - 1
    out = torch.where(f0 > 0, f0 * torch.exp(amp * (sm + bias).clamp(-1, 1)), f0)
    rows = (torch.rand(B, 1, generator=gen) < cfg["f0_vuv_rows"])
    start = (torch.rand(B, T, generator=gen) < cfg["f0_vuv_start"]).float().unsqueeze(1)
    region = (torch.nn.functional.max_pool1d(start, 7, 1, 3).squeeze(1) > 0) & rows
    fill = (out * (out > 0)).sum(1, keepdim=True) / (out > 0).sum(1, keepdim=True).clamp_min(1)
    fill = torch.where(fill > 0, fill, torch.full_like(fill, 120.0))
    kind = torch.rand(B, 1, generator=gen) < 0.5  # Zeile: Löcher in stimmhaften Bereichen oder Pseudo-Stimmhaft in stimmlosen
    out = torch.where(region & kind & (out > 0), torch.zeros_like(out), out)
    out = torch.where(region & ~kind & (out == 0), fill, out)
    return out


def make_synthetic_data(out_dir: str | Path, n_utts: int = 12, seconds: tuple[float, float] = (1.5, 3.0), seed: int = 0) -> Path:
    """Synthetische Sprach-ähnliche Daten im ``tts/``-Format (Entwicklung/Tests): Harmonische mit F0-Verlauf, Formanten, Pausen."""
    rng = np.random.default_rng(seed)
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    sr, hop = TTS.sr, TTS.hop
    wavs, mels, rows, f0s = [], [], [], []
    w_off = m_off = 0
    for i in range(n_utts):
        n = int(rng.uniform(*seconds) * sr) // hop * hop + int(rng.integers(0, hop))
        t = np.arange(n) / sr
        f0 = 100 + 40 * np.sin(2 * np.pi * rng.uniform(0.3, 1.2) * t + rng.uniform(0, 6)) + 15 * np.sin(2 * np.pi * 5 * t)
        ph = 2 * np.pi * np.cumsum(f0) / sr
        form = rng.uniform(400, 2500, size=3)
        sig = np.zeros(n)
        for k in range(1, 70):
            fk = k * f0
            amp = sum(np.exp(-0.5 * ((fk - f) / 350.0) ** 2) for f in form) / k ** 0.5
            sig += amp * np.sin(k * ph) * (fk < sr / 2 - 500)
        env = np.clip(np.sin(2 * np.pi * rng.uniform(0.8, 2.0) * t + rng.uniform(0, 6)) * 2, 0, 1)
        sig = sig * env / (np.abs(sig).max() + 1e-9) * 0.4 + 0.004 * rng.standard_normal(n)
        w16 = np.clip(np.rint(sig * 32768), -32768, 32767).astype(np.int16)
        mel = tts_mel(w16).numpy().astype(np.float16)
        fr = np.arange(mel.shape[0]) * hop
        f0_fr = np.where(env[np.minimum(fr, n - 1)] > 0.3, f0[np.minimum(fr, n - 1)], 0.0).astype(np.float16)
        f0s.append(f0_fr)
        split = "val" if i % 6 == 5 else "train"
        rows.append({"id": f"syn{i:04d}", "text": "synthetisch", "split": split, "n_samples": n, "wav_offset": w_off,
                     "n_frames": mel.shape[0], "mel_offset": m_off})
        wavs.append(w16)
        mels.append(mel)
        w_off += n
        m_off += mel.shape[0]
    np.concatenate(wavs).tofile(out / "wav22k.i16")
    np.concatenate(mels).tofile(out / "mel.f16")
    np.concatenate(f0s).tofile(out / "f0.f16")
    (out / "manifest.jsonl").write_text("\n".join(json.dumps(r) for r in rows) + "\n")
    (out / "meta.json").write_text(json.dumps({"synthetic": True, "n_utts": n_utts}))
    return out


# --------------------------------------------------------------------------------------------------
# Hilfen
# --------------------------------------------------------------------------------------------------
def lr_at(base: float, step: int, frac: float, warmup: int, min_frac: float) -> float:
    """Zeitbasierter Plan: kurzes lineares Warmup (Schritte), danach Cosine über den Wall-Clock-Anteil ``frac`` in [0, 1]."""
    warm = min(1.0, (step + 1) / max(warmup, 1))
    cos = min_frac + (1.0 - min_frac) * 0.5 * (1.0 + math.cos(math.pi * min(max(frac, 0.0), 1.0)))
    return base * warm * cos


@torch.no_grad()
def ema_update(ema: torch.nn.Module, model: torch.nn.Module, decay: float) -> None:
    ep, mp = list(ema.parameters()), list(model.parameters())
    torch._foreach_mul_(ep, decay)
    torch._foreach_add_(ep, mp, alpha=1.0 - decay)


def fmt_time(s: float) -> str:
    s = int(max(s, 0))
    return f"{s // 3600}:{s % 3600 // 60:02d}:{s % 60:02d}"


class RunLog:
    def __init__(self, run_dir: Path, quiet: bool = False):
        self.dir = run_dir
        self.quiet = quiet
        run_dir.mkdir(parents=True, exist_ok=True)

    def line(self, s: str) -> None:
        stamp = time.strftime("%H:%M:%S")
        if not self.quiet:
            print(f"{stamp} {s}", flush=True)
            with open(self.dir / "log.txt", "a") as f:
                f.write(f"{stamp} {s}\n")

    def metrics(self, d: dict) -> None:
        if not self.quiet:
            with open(self.dir / "metrics.jsonl", "a") as f:
                f.write(json.dumps(d) + "\n")


@torch.no_grad()
def evaluate(net: torch.nn.Module, stft_loss: MultiResSTFTLoss, val: tuple, aug_cfg: dict, chunk: int = 8) -> dict:
    """Val-Metriken auf festen Segmenten: Mel-L1 und MR-STFT (sc, mag), sauber und mit fester Störung."""
    mel, wav, f0v = val
    out = {}
    for tag, noisy in (("", False), ("_noisy", True)):
        gen = torch.Generator().manual_seed(99)
        ml, sc, mg = [], [], []
        for i in range(0, mel.shape[0], chunk):
            m, w = mel[i:i + chunk], wav[i:i + chunk]
            f = f0v[i:i + chunk] if (f0v is not None and net.f0_cond) else None
            if noisy:
                m = augment_mel(m, aug_cfg, gen, fixed=True)
            kw = {"generator": torch.Generator().manual_seed(5 + i)} if getattr(net, "is_sf", False) else {}  # reproduzierbares Rauschen
            with torch.autocast("cpu", dtype=torch.bfloat16):
                spec = net.spectrum(m, f, **kw)
            y = net.istft(spec)
            ml.append(mel_l1(y, tts_mel(w)).item())
            st = stft_loss(y, w)
            sc.append(st["sc"].item())
            mg.append(st["mag"].item())
        out[f"val_mel_l1{tag}"] = float(np.mean(ml))
        out[f"val_stft{tag}"] = float(np.mean(sc) + np.mean(mg))
        if not noisy:
            out["val_sc"], out["val_mag"] = float(np.mean(sc)), float(np.mean(mg))
    return out


# --------------------------------------------------------------------------------------------------
# Training
# --------------------------------------------------------------------------------------------------
def train(args: argparse.Namespace) -> dict:
    cfg = load_config(args.config, args.set)
    tcfg, ocfg, lcfg, gcfg, acfg, vcfg = (cfg[k] for k in ("train", "optim", "loss", "gan", "aug", "val"))
    torch.set_num_threads(args.threads)
    try:
        torch.set_num_interop_threads(1)
    except RuntimeError:
        pass
    torch.manual_seed(tcfg["seed"])
    run_dir = Path(args.run_dir) if args.run_dir else RUNS / args.run
    bench = args.bench_steps > 0
    log = RunLog(run_dir, quiet=bench)
    stage = args.stage
    B, seg = int(tcfg["batch_size"]), int(tcfg["segment_samples"])
    hop = TTS.hop

    net = build_vocoder(cfg)
    ema = copy.deepcopy(net).requires_grad_(False)
    disc = opt_d = None
    base_lr = gcfg["lr"] if stage == "gan" else ocfg["lr"]
    min_frac = gcfg["min_lr_frac"] if stage == "gan" else ocfg["min_lr_frac"]
    warmup = gcfg["warmup_steps"] if stage == "gan" else ocfg["warmup_steps"]
    betas = tuple(gcfg["betas"] if stage == "gan" else ocfg["betas"])
    opt = torch.optim.AdamW(net.parameters(), lr=base_lr, betas=betas, weight_decay=ocfg["weight_decay"])
    if stage == "gan":
        disc = MultiResDiscriminator(tuple(lcfg["stft_fft"]), gcfg["d_channels"])
        opt_d = torch.optim.AdamW(disc.parameters(), lr=gcfg["lr_d"], betas=tuple(gcfg["betas"]), weight_decay=0.0)
    stft_loss = MultiResSTFTLoss(tuple(lcfg["stft_fft"]))

    step, elapsed, best_val = 0, 0.0, float("inf")
    ckpt_last = run_dir / "ckpt_last.pt"
    if args.resume and ckpt_last.is_file():
        ck = torch.load(ckpt_last, map_location="cpu", weights_only=True)
        ts = ck["train_state"]
        if ts["stage"] != stage:
            raise SystemExit(f"--resume: Checkpoint ist Stufe '{ts['stage']}', gewünscht '{stage}'.")
        net.load_state_dict(ts["model"])
        ema.load_state_dict(ck["state_dict"])
        opt.load_state_dict(ts["opt"])
        if disc is not None and "disc" in ts:
            disc.load_state_dict(ts["disc"])
            opt_d.load_state_dict(ts["opt_d"])
        step, elapsed, best_val = int(ts["step"]), float(ts["elapsed"]), float(ts["best_val"])
        log.line(f"Fortgesetzt von {ckpt_last}: Schritt {step}, {fmt_time(elapsed)} gerechnet")
    elif args.resume:
        log.line("--resume gewünscht, aber kein ckpt_last.pt: Start von vorn")
    elif args.init:
        ck = torch.load(args.init, map_location="cpu", weights_only=True)
        sd = {k: v.float() for k, v in ck["state_dict"].items()}
        net.load_state_dict(sd)
        ema.load_state_dict(sd)
        log.line(f"Gewichte initialisiert aus {args.init} (Stufe {ck.get('meta', {}).get('stage', '?')}, "
                 f"Schritt {ck.get('meta', {}).get('step', '?')})")
    elif tcfg.get("warm_start") and getattr(net, "is_sf", False):
        from stimme.config import DATA
        from stimme.tts.vocoder import warm_start_backbone

        ws = Path(str(tcfg["warm_start"]).replace("$STIMME_DATA", str(DATA)))
        info = warm_start_backbone(net, ws)
        ema.load_state_dict(net.state_dict())
        log.line(f"Warmstart Backbone aus {ws}: {len(info['geladen'])} Tensoren geladen, neu: {', '.join(info['übersprungen'])}")
    elif stage == "gan":
        log.line("WARNUNG: Stufe gan ohne --init/--resume (der Generator sollte vorher in Stufe mel trainiert werden).")

    # Daten
    if bench:
        data = sampler = val = None
    else:
        data = TTSData(args.data or TTS_DATA, args.mel_source)
        sampler = SegmentSampler(data, "train", seg, tcfg["seed"] + step)
        val_seg = int(vcfg["segment_samples"])
        val = SegmentSampler(data, "val", val_seg, 0).fixed(int(vcfg["n_segments"]))
        log.line(f"Daten: {len(sampler.idx)} Train-Äusserungen (F0: {'ja' if data.f0 is not None else 'nein'}, f0_cond={net.f0_cond}, type={net.cfg["type"]}), Val {val[0].shape[0]} x {val_seg} Samples; "
                 f"Modell {count_params(net) / 1e6:.2f} M Parameter; Stufe {stage}; Batch {B} x {seg} Samples; "
                 f"Threads {args.threads}; max {args.max_hours} h")
    gen = torch.Generator().manual_seed(tcfg["seed"] + 7 * step)
    total_s = args.max_hours * 3600.0

    stop = {"flag": False}

    def _sig(*_):
        stop["flag"] = True

    signal.signal(signal.SIGTERM, _sig)
    signal.signal(signal.SIGINT, _sig)

    def save(path: Path, best: bool = False, val_metrics: dict | None = None) -> None:
        meta = {"stage": stage, "step": step, "elapsed_s": elapsed, "val": val_metrics or {}, "best_val": best_val,
                "params_M": count_params(net) / 1e6, "train_cfg": cfg}
        extra = {}
        if not best:
            ts = {"stage": stage, "model": net.state_dict(), "opt": opt.state_dict(), "step": step, "elapsed": elapsed,
                  "best_val": best_val}
            if disc is not None:
                ts["disc"], ts["opt_d"] = disc.state_dict(), opt_d.state_dict()
            extra["train_state"] = ts
        save_checkpoint(path, ema, meta, extra=extra)

    is_sf = bool(getattr(net, "is_sf", False))

    def one_step(mel_in: torch.Tensor, wav: torch.Tensor, lr_now: float, f0: torch.Tensor | None = None,
                 is_pred: torch.Tensor | None = None) -> dict:
        for g_ in opt.param_groups:
            g_["lr"] = lr_now
        with torch.autocast("cpu", dtype=torch.bfloat16):
            spec = net.spectrum(mel_in, f0, random_phase=True) if is_sf else net.spectrum(mel_in, f0)
        y = net.istft(spec)
        with torch.no_grad():
            mel_t = tts_mel(wav)
        l_mel = mel_l1(y, mel_t)
        keep = None
        if is_pred is not None and not lcfg.get("stft_on_pred", True) and bool(is_pred.any()):
            keep = ~is_pred  # Segmente mit vorhergesagtem Mel/F0: nur Mel-L1 (die Harmonischen der Aufnahme sind dort nicht vorhersagbar)
        if keep is not None and bool(keep.any()):
            st = stft_loss(y[keep], wav[keep])
        elif keep is not None:
            z = y.sum() * 0.0
            st = {"loss": z, "sc": z.detach(), "mag": z.detach()}
        else:
            st = stft_loss(y, wav)
        loss = lcfg["w_mel"] * l_mel + lcfg["w_stft"] * st["loss"]
        out = {"mel": l_mel.item(), "sc": st["sc"].item(), "mag": st["mag"].item()}
        if stage == "gan":
            db = min(int(gcfg["d_batch"]), y.shape[0])
            for g_ in opt_d.param_groups:
                g_["lr"] = lr_now * gcfg["lr_d"] / gcfg["lr"]
            with torch.autocast("cpu", dtype=torch.bfloat16, enabled=bool(gcfg["d_bf16"])):
                ro, rf = disc(wav[:db])
                fo, _ = disc(y[:db].detach())
            ld = d_loss(ro, fo, lcfg["adv"])
            opt_d.zero_grad(set_to_none=True)
            ld.backward()
            opt_d.step()
            disc.requires_grad_(False)  # beim G-Schritt keine D-Gewichtsgradienten berechnen (spart Rechenzeit)
            with torch.autocast("cpu", dtype=torch.bfloat16, enabled=bool(gcfg["d_bf16"])):
                fo, ff = disc(y[:db])
            disc.requires_grad_(True)
            adv = g_adv_loss(fo, lcfg["adv"])
            fm = feature_matching(rf, ff)
            loss = loss + lcfg["w_adv"] * adv + lcfg["w_fm"] * fm
            out.update(d=ld.item(), adv=adv.item(), fm=fm.item())
        opt.zero_grad(set_to_none=True)
        loss.backward()
        gn = float(torch.nn.utils.clip_grad_norm_(net.parameters(), ocfg["grad_clip"]))
        out["loss"], out["gn"] = loss.item(), gn
        if math.isfinite(gn) and math.isfinite(out["loss"]):
            opt.step()
        else:  # nicht-endlicher Gradient/Verlust: Schritt verwerfen (schützt lange Läufe)
            opt.zero_grad(set_to_none=True)
            out["skipped"] = 1.0
        return out

    if bench:
        g = torch.Generator().manual_seed(0)
        S = seg // hop
        mel_in = torch.randn(B, S + 1, TTS.n_mels, generator=g) * 2 - 5
        t_ = torch.arange(seg) / TTS.sr
        wav = (0.1 * torch.sin(2 * math.pi * 140 * t_) + 0.01 * torch.randn(B, seg, generator=g)).clamp(-1, 1)
        ts_, cs_ = [], []
        f0_b = torch.full((B, S + 1), 120.0) if net.f0_cond else None
        for i in range(args.bench_steps + 2):
            t0, c0 = time.perf_counter(), time.process_time()
            mi = augment_mel(mel_in, acfg, gen)
            one_step(mi, wav, 1e-5, None if f0_b is None else (augment_f0_sf if is_sf else augment_f0)(f0_b, acfg, gen))
            ema_update(ema, net, 0.999)
            if i >= 2:
                ts_.append(time.perf_counter() - t0)
                cs_.append(time.process_time() - c0)
        return {"stage": stage, "dim": net.cfg["dim"], "layers": net.cfg["num_layers"], "batch": B, "seg": seg,
                "threads": args.threads, "step_median_s": float(np.median(ts_)), "step_min_s": float(min(ts_)),
                "step_max_s": float(max(ts_)), "step_cpu_median_s": float(np.median(cs_)), "audio_s_per_s": B * seg / TTS.sr / float(np.median(ts_)),
                "params_M": count_params(net) / 1e6}

    # --- Hauptschleife ---
    t_loop0 = time.time()
    elapsed0 = elapsed
    last_log = last_val = last_ckpt = time.time()
    acc: dict[str, float] = {}
    n_acc = 0
    n_seg_acc = 0
    last_val_metrics: dict = {}
    first_val = True
    n_skipped = 0
    while True:
        elapsed = elapsed0 + (time.time() - t_loop0)
        frac = elapsed / total_s
        if stop["flag"] or frac >= 1.0:
            break
        mel_in, wav, is_pred, f0 = sampler.batch(B, acfg["mel_source_mix"] if args.mel_source else 0.0)
        aug = augment_mel(mel_in, acfg, gen)
        mel_in = torch.where(is_pred.view(-1, 1, 1), mel_in, aug)
        if net.f0_cond:
            if f0 is None:
                raise SystemExit("model.f0_cond=true, aber tts/f0.f16 fehlt")
            f0 = augment_f0_sf(f0, acfg, gen) if is_sf else augment_f0(f0, acfg, gen)
        else:
            f0 = None
        m = one_step(mel_in, wav, lr_at(base_lr, step, frac, warmup, min_frac), f0, is_pred)
        if m.get("skipped"):
            n_skipped += 1
            log.line(f"WARNUNG: nicht-endlicher Verlust/Gradient bei Schritt {step} verworfen (gesamt {n_skipped})")
            if n_skipped > 100:
                save(run_dir / "ckpt_diverged.pt")
                raise SystemExit("Training divergiert (>100 verworfene Schritte); letzter Stand in ckpt_diverged.pt, ckpt_last.pt unverändert")
            continue
        step += 1
        ema_update(ema, net, min(ocfg["ema_decay"], (1 + step) / (10 + step)))
        for k_, v_ in m.items():
            acc[k_] = acc.get(k_, 0.0) + v_
        n_acc += 1
        n_seg_acc += B
        now = time.time()
        if now - last_log >= cfg["log_seconds"]:
            dt = now - last_log
            avg = {k_: v_ / n_acc for k_, v_ in acc.items()}
            lr_now = lr_at(base_lr, step, frac, warmup, min_frac)
            eta = max(total_s - elapsed, 0)
            extra = f" | d {avg['d']:.3f} adv {avg['adv']:.3f} fm {avg['fm']:.3f}" if stage == "gan" else ""
            log.line(f"[{stage}] step {step} | loss {avg['loss']:.3f} | mel {avg['mel']:.4f} | sc {avg['sc']:.3f} "
                     f"mag {avg['mag']:.3f}{extra} | gn {avg['gn']:.2f} | lr {lr_now:.2e} | {n_acc / dt:.2f} it/s "
                     f"{n_seg_acc * seg / TTS.sr / dt:.1f} Audio-s/s | {fmt_time(elapsed)} / Rest {fmt_time(eta)}")
            log.metrics({"t": round(elapsed, 1), "step": step, "stage": stage, "lr": lr_now, "it_per_s": n_acc / dt,
                         **{k_: round(v_, 5) for k_, v_ in avg.items()}})
            acc, n_acc, n_seg_acc, last_log = {}, 0, 0, now
        if now - last_val >= vcfg["every_s"] or first_val and step == 200:
            first_val = False
            last_val_metrics = evaluate(ema, stft_loss, val, acfg)
            log.line("VAL " + " ".join(f"{k_} {v_:.4f}" for k_, v_ in last_val_metrics.items()))
            log.metrics({"t": round(elapsed, 1), "step": step, "stage": stage, **last_val_metrics})
            score = last_val_metrics["val_mel_l1"] + 0.5 * last_val_metrics["val_mel_l1_noisy"]
            if score < best_val:
                best_val = score
                save(run_dir / "ckpt_best.pt", best=True, val_metrics=last_val_metrics)
            last_val = time.time()
        if time.time() - last_ckpt >= cfg["ckpt_minutes"] * 60:
            save(ckpt_last, val_metrics=last_val_metrics)
            last_ckpt = time.time()

    elapsed = elapsed0 + (time.time() - t_loop0)
    last_val_metrics = evaluate(ema, stft_loss, val, acfg)
    log.line("VAL (Ende) " + " ".join(f"{k_} {v_:.4f}" for k_, v_ in last_val_metrics.items()))
    log.metrics({"t": round(elapsed, 1), "step": step, "stage": stage, "final": True, **last_val_metrics})
    score = last_val_metrics["val_mel_l1"] + 0.5 * last_val_metrics["val_mel_l1_noisy"]
    if score < best_val:
        best_val = score
        save(run_dir / "ckpt_best.pt", best=True, val_metrics=last_val_metrics)
    save(ckpt_last, val_metrics=last_val_metrics)
    log.line(f"Fertig: Schritt {step}, {fmt_time(elapsed)}; ckpt_last.pt / ckpt_best.pt in {run_dir}")
    return {"step": step, "elapsed": elapsed, "val": last_val_metrics, "run_dir": str(run_dir)}


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    ap = argparse.ArgumentParser(description="Vokoder trainieren (Vocos-artig, CPU)")
    ap.add_argument("--run", default="vocoder", help="Laufname -> $STIMME_DATA/runs/NAME")
    ap.add_argument("--run-dir", default=None, help="Ausgabeverzeichnis statt runs/NAME (Tests)")
    ap.add_argument("--threads", type=int, default=2)
    ap.add_argument("--max-hours", type=float, default=4.0, help="Wall-Clock-Budget; der LR-Plan läuft darüber")
    ap.add_argument("--resume", action="store_true")
    ap.add_argument("--stage", choices=["mel", "gan"], default="mel")
    ap.add_argument("--init", default=None, help="Checkpoint, aus dem die Generator-Gewichte geladen werden (z. B. Ende Stufe mel)")
    ap.add_argument("--mel-source", default=None, help="Verzeichnis mit vorhergesagten Mels (Layout wie tts/mel.f16)")
    ap.add_argument("--config", default=None, help="JSON-Konfiguration (Standard: configs/vocoder_main.json)")
    ap.add_argument("--set", nargs="*", default=[], metavar="a.b=wert", help="Konfigurationswerte überschreiben")
    ap.add_argument("--data", default=None, help="Datenverzeichnis (Standard: $STIMME_DATA/tts)")
    ap.add_argument("--bench-steps", type=int, default=0, help="nur N Schritte mit Zufallsdaten messen, JSON ausgeben")
    return ap.parse_args(argv)


def main(argv: list[str] | None = None) -> None:
    args = parse_args(argv)
    res = train(args)
    if args.bench_steps:
        print(json.dumps(res))


if __name__ == "__main__":
    main()
