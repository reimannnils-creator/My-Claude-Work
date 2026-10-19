"""Neuronaler Vokoder (Vocos-artig): Log-Mel -> ConvNeXt-Backbone -> STFT-Betrag/Phase -> iSTFT -> Wellenform.

Konventionen (ARCHITEKTUR.md §4/§5b):
* Eingabe: rohe Log-Mel ``[B, T, 80]`` (ln, wie ``stimme.audio.features.tts_mel``), 22,05 kHz, hop 256.
* Ausgabe: Wellenform ``[B, (T-1)*256]`` (iSTFT mit ``center=True``; passt zu ``n_frames = len//hop + 1``).
* Backbone in bf16-Autocast (Residualstrom bleibt fp32), Kopf + iSTFT immer in fp32.
* Phase: Der Kopf liefert je Bin ein (Re, Im)-Paar; ``(Re, Im)/|(Re, Im)|`` ist mathematisch ``cos/sin(atan2(Im, Re))``
  ohne die Kosten und Unstetigkeit eines expliziten ``atan2``.

Chunking: Der Backbone hat einen endlichen Empfangsbereich (``receptive_radius`` Frames je Seite). Lange Mels werden in
Kernstücke mit ausreichend Kontext zerlegt; die Kern-Spektren werden zusammengesetzt und **einmal** invertiert. Das Ergebnis
ist (bis auf Rundungsfehler) identisch mit der Verarbeitung am Stück -> keine Nähte, kein Überblenden nötig.
"""
from __future__ import annotations

import argparse
import math
import time
import warnings
from pathlib import Path
from typing import Any

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

from stimme.config import MODELS, TTS

DEFAULT_PATH = MODELS / "tts" / "vocoder.pt"

DEFAULT_MODEL_CFG: dict[str, Any] = {
    "n_mels": TTS.n_mels,
    "dim": 384,
    "intermediate_mult": 3,
    "num_layers": 8,
    "kernel_size": 7,
    "n_fft": TTS.n_fft,
    "hop": TTS.hop,
    "mag_max": 1000.0,  # Obergrenze des vorhergesagten STFT-Betrags (ungenormtes Hann-STFT: Sinus der Amplitude 1 -> 512)
    "in_mean": -7.0,  # feste Eingangs-Normierung der rohen Log-Mel (nur Konditionierung, keine Datensatzstatistik)
    "in_std": 2.5,
    "layer_scale_init": None,  # None -> 1/num_layers
    # Phasen-Parametrisierung: "if" = Netz sagt den Phasenvorschub je Frame (Momentanfrequenz-Abweichung) voraus, die Phase
    # entsteht per cumsum über die Zeit (harmonische Phasenkohärenz ist dann Architektur statt Lernaufgabe);
    # "direct" = absolute Phase als (Re, Im)-Paar je Frame (Vocos).
    "phase": "if",
    # Optionale F0-Konditionierung (3 zusätzliche Eingangskanäle: ln(f0/125)/0,25 | stimmhaft | bekannt). Fehlt F0 (None/NaN), ist
    # "bekannt"=0 und die Kanäle sind 0; das Training würfelt F0 zufällig weg, damit der Vokoder auch ohne F0 funktioniert.
    "f0_cond": False,
}


def model_cfg(cfg: dict | None) -> dict:
    """Modell-Konfiguration aus einem Checkpoint-``config`` (``{"model": {...}}``) oder einem flachen Dict; füllt Standardwerte."""
    out = dict(DEFAULT_MODEL_CFG)
    if cfg:
        sub = cfg.get("model", cfg)
        out.update(sub)
        if "model" in cfg and "phase" not in sub:  # Checkpoints vor Einführung des Feldes: direkte Phase
            out["phase"] = "direct"
    out = {k: out[k] for k in DEFAULT_MODEL_CFG}
    if out["phase"] not in ("if", "direct"):
        raise ValueError(f"model.phase muss 'if' oder 'direct' sein, nicht {out['phase']!r}")
    return out


# --------------------------------------------------------------------------------------------------
# Netz
# --------------------------------------------------------------------------------------------------
class ConvNeXtBlock1d(nn.Module):
    """Depthwise-Conv (k) -> LayerNorm -> Linear -> GELU -> Linear -> Layer-Scale -> Residual (Daten als ``[B, T, C]``)."""

    def __init__(self, dim: int, inter: int, kernel_size: int, layer_scale: float):
        super().__init__()
        self.dwconv = nn.Conv1d(dim, dim, kernel_size, padding=kernel_size // 2, groups=dim)
        self.norm = nn.LayerNorm(dim, eps=1e-6)
        self.pw1 = nn.Linear(dim, inter)
        self.pw2 = nn.Linear(inter, dim)
        self.gamma = nn.Parameter(layer_scale * torch.ones(dim))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        h = self.dwconv(x.transpose(1, 2)).transpose(1, 2)
        h = self.pw2(F.gelu(self.pw1(self.norm(h))))
        return x + self.gamma * h  # gamma ist fp32 -> der Residualstrom bleibt auch unter Autocast fp32


class VocoderNet(nn.Module):
    """Log-Mel ``[B, T, 80]`` -> Wellenform ``[B, (T-1)*hop]``."""

    def __init__(self, cfg: dict | None = None):
        super().__init__()
        c = model_cfg(cfg)
        self.cfg = c
        self.n_fft, self.hop = int(c["n_fft"]), int(c["hop"])
        dim, k, L = int(c["dim"]), int(c["kernel_size"]), int(c["num_layers"])
        self.num_layers, self.kernel_size = L, k
        self.n_bins = self.n_fft // 2 + 1
        ls = c["layer_scale_init"] if c["layer_scale_init"] is not None else 1.0 / L
        self.register_buffer("in_mean", torch.tensor(float(c["in_mean"])), persistent=False)
        self.register_buffer("in_std", torch.tensor(float(c["in_std"])), persistent=False)
        self.register_buffer("window", torch.hann_window(self.n_fft, periodic=True), persistent=False)
        self.f0_cond = bool(c["f0_cond"])
        self.embed = nn.Conv1d(int(c["n_mels"]) + (3 if self.f0_cond else 0), dim, k, padding=k // 2)
        self.norm_in = nn.LayerNorm(dim, eps=1e-6)
        self.blocks = nn.ModuleList(
            [ConvNeXtBlock1d(dim, int(c["intermediate_mult"]) * dim, k, ls) for _ in range(L)]
        )
        self.norm_out = nn.LayerNorm(dim, eps=1e-6)
        self.phase_mode = c["phase"]
        # direct: [log-Betrag | Re | Im];  if: [log-Betrag | Phasenvorschub u]
        self.head = nn.Linear(dim, (3 if self.phase_mode == "direct" else 2) * self.n_bins)
        self.mag_log_max = math.log(float(c["mag_max"]))
        self.apply(self._init)
        with torch.no_grad():
            self.head.bias[: self.n_bins].fill_(-4.0)  # leise starten (sonst lautes Rauschen zu Beginn)
            self.head.weight[: self.n_bins].mul_(0.5)

    @staticmethod
    def _init(m: nn.Module) -> None:
        if isinstance(m, (nn.Conv1d, nn.Linear)):
            nn.init.trunc_normal_(m.weight, std=0.02)
            if m.bias is not None:
                nn.init.zeros_(m.bias)

    @property
    def receptive_radius(self) -> int:
        """Frames je Seite, von denen ein Ausgabe-Frame des Backbones abhängt (Embedding + alle Depthwise-Convs)."""
        return (1 + self.num_layers) * (self.kernel_size // 2)

    @staticmethod
    def f0_features(f0: torch.Tensor | None, like: torch.Tensor) -> torch.Tensor:
        """``f0`` ``[B, T]`` in Hz (0 = stimmlos, NaN = unbekannt) -> ``[B, T, 3]``; ``None`` = überall unbekannt."""
        if f0 is None:
            return like.new_zeros(like.shape[0], like.shape[1], 3)
        f0 = f0.to(like.dtype)
        known = (~torch.isnan(f0)).to(like.dtype)
        voiced = (f0 > 0).to(like.dtype)
        lf0 = torch.where(f0 > 0, torch.log(f0.clamp_min(30.0) / 125.0) / 0.25, torch.zeros_like(f0))
        return torch.stack((lf0, voiced, known), dim=-1)

    def backbone(self, logmel: torch.Tensor, f0: torch.Tensor | None = None) -> torch.Tensor:
        """``[B, T, 80]`` (+ optional ``f0 [B, T]``) -> ``[B, T, dim]`` (Autocast-fähig)."""
        x = (logmel - self.in_mean) / self.in_std
        if self.f0_cond:
            x = torch.cat([x, self.f0_features(f0, x)], dim=-1)
        x = self.embed(x.transpose(1, 2)).transpose(1, 2)
        x = self.norm_in(x)
        for blk in self.blocks:
            x = blk(x)
        return self.norm_out(x)

    def frame_params(self, logmel: torch.Tensor, f0: torch.Tensor | None = None) -> tuple[torch.Tensor, torch.Tensor, torch.Tensor | None]:
        """``[B, T, 80]`` -> ``(log-Betrag, a, b)`` je ``[B, T, F]`` (fp32; b nur im Modus ``direct``). Rein lokal (endlicher Empfangsbereich)."""
        h = self.backbone(logmel, f0)
        with torch.autocast("cpu", enabled=False):
            o = self.head(h.float())
        F_ = self.n_bins
        if self.phase_mode == "direct":
            return o[..., :F_], o[..., F_:2 * F_], o[..., 2 * F_:]
        return o[..., :F_], o[..., F_:], None

    def compose(self, logmag: torch.Tensor, a: torch.Tensor, b: torch.Tensor | None = None) -> torch.Tensor:
        """Frame-Parameter (über die **gesamte** Sequenz) -> komplexes STFT ``[B, n_bins, T]``.

        ``direct``: Phase = Winkel von ``(a, b)``. ``if``: ``phase[t,k] = pi*k + 2*pi*(k*t*hop mod n_fft)/n_fft + cumsum_t(a)``
        (Bin-Mittenfrequenz-Vorschub exakt per Ganzzahlarithmetik, Netz liefert nur die Abweichung ``a``); die Zeit-Kumulation
        erfolgt hier, nicht im Backbone -> beim Chunking erst nach dem Zusammensetzen.
        """
        with torch.autocast("cpu", enabled=False):
            mag = torch.exp(logmag.clamp(max=self.mag_log_max))
            if self.phase_mode == "direct":
                ri = torch.stack((a, b), dim=-1)
                ri = ri / ri.norm(dim=-1, keepdim=True).clamp_min(1e-6)  # == (cos, sin)(atan2(Im, Re))
                cos, sin = ri[..., 0], ri[..., 1]
            else:
                T = a.shape[1]
                t = torch.arange(T, device=a.device, dtype=torch.int64)[:, None]
                k = torch.arange(self.n_bins, device=a.device, dtype=torch.int64)[None, :]
                theta = (2 * math.pi / self.n_fft) * ((k * t * self.hop) % self.n_fft).to(torch.float32) + math.pi * (k % 2).to(torch.float32)
                ph = theta.unsqueeze(0) + torch.cumsum(a, dim=1)
                cos, sin = torch.cos(ph), torch.sin(ph)
            spec = torch.complex(mag * cos, mag * sin)
        return spec.transpose(1, 2)

    def spectrum(self, logmel: torch.Tensor, f0: torch.Tensor | None = None) -> torch.Tensor:
        """``[B, T, 80]`` -> komplexes STFT ``[B, n_bins, T]`` (fp32; Backbone unter dem äusseren Autocast-Kontext)."""
        return self.compose(*self.frame_params(logmel, f0))

    def istft(self, spec: torch.Tensor) -> torch.Tensor:
        """Komplexes STFT ``[B, n_bins, T]`` -> Wellenform ``[B, (T-1)*hop]`` (fp32, ``center=True``)."""
        with torch.autocast("cpu", enabled=False):
            return torch.istft(spec, self.n_fft, self.hop, self.n_fft, self.window, center=True)

    def forward(self, logmel: torch.Tensor, f0: torch.Tensor | None = None) -> torch.Tensor:
        return self.istft(self.spectrum(logmel, f0))


def build_vocoder(cfg: dict | None = None) -> VocoderNet:
    """``cfg``: Modell-Dict oder Checkpoint-Config ``{"model": {...}}``; fehlende Felder -> ``DEFAULT_MODEL_CFG``."""
    return VocoderNet(cfg)


def count_params(m: nn.Module) -> int:
    return sum(p.numel() for p in m.parameters())


# --------------------------------------------------------------------------------------------------
# Inferenz-Hülle
# --------------------------------------------------------------------------------------------------
def _clean_state(sd: dict) -> dict:
    return {k.removeprefix("_orig_mod.").removeprefix("module."): v.float() for k, v in sd.items()}


class Vocoder:
    """Inferenz-Hülle um :class:`VocoderNet`: ``mel_to_wav(logmel[T, 80]) -> float32[(T-1)*256]``."""

    sr = TTS.sr
    hop = TTS.hop
    is_fallback = False

    def __init__(
        self,
        net: VocoderNet,
        device: str | torch.device = "cpu",
        precision: str = "bf16",
        chunk_frames: int = 400,
        meta: dict | None = None,
    ):
        self.device = torch.device(device)
        self.net = net.to(self.device).eval()
        for p in self.net.parameters():
            p.requires_grad_(False)
        self.precision = precision
        self.chunk_frames = int(chunk_frames)
        self.meta = meta or {}

    @torch.inference_mode()
    def _spec_chunked(self, mel: torch.Tensor, f0: torch.Tensor | None) -> torch.Tensor:
        T = mel.shape[0]
        r = self.net.receptive_radius
        use_bf16 = self.precision == "bf16"
        core = max(self.chunk_frames, 1)

        def run(lo: int, hi: int) -> tuple[torch.Tensor, ...]:
            f = None if f0 is None else f0[lo:hi].unsqueeze(0)
            with torch.autocast("cpu", dtype=torch.bfloat16, enabled=use_bf16):
                return tuple(None if x is None else x[0] for x in self.net.frame_params(mel[lo:hi].unsqueeze(0), f))

        if T <= core + 2 * r:
            parts = [run(0, T)]
        else:
            parts = []
            for a in range(0, T, core):
                b = min(a + core, T)
                lo, hi = max(a - r, 0), min(b + r, T)
                parts.append(tuple(None if x is None else x[a - lo:b - lo] for x in run(lo, hi)))
        cat = [None if parts[0][i] is None else torch.cat([p[i] for p in parts], dim=0).unsqueeze(0) for i in range(3)]
        return self.net.compose(*cat)[0]  # [F, T]

    @torch.inference_mode()
    def mel_to_wav(self, logmel: np.ndarray | torch.Tensor, f0: np.ndarray | torch.Tensor | None = None) -> np.ndarray:
        """Log-Mel ``[T, 80]`` (roh, ln) -> ``np.float32[(T-1)*256]`` in [-1, 1].

        ``f0`` (optional, nur für Modelle mit ``f0_cond``): ``[T]`` in Hz je Mel-Frame, 0 = stimmlos; ohne F0 arbeitet auch ein
        F0-konditioniertes Modell (schlechter, siehe docs/TTS_VOKODER.md)."""
        mel = torch.as_tensor(logmel, dtype=torch.float32)
        if mel.dim() == 3 and mel.shape[0] == 1:
            mel = mel[0]
        if mel.dim() != 2 or mel.shape[1] != self.net.cfg["n_mels"]:
            raise ValueError(f"Log-Mel muss die Form [T, {self.net.cfg['n_mels']}] haben, ist {tuple(mel.shape)}")
        if mel.shape[0] < 2:
            return np.zeros(0, dtype=np.float32)
        mel = mel.to(self.device)
        f0t = None
        if f0 is not None and self.net.f0_cond:
            f0t = torch.as_tensor(np.asarray(f0, dtype=np.float32)).reshape(-1).to(self.device)
            if abs(f0t.shape[0] - mel.shape[0]) > 2:
                raise ValueError(f"f0 hat {f0t.shape[0]} Frames, das Mel {mel.shape[0]}")
            f0t = torch.nn.functional.pad(f0t, (0, max(0, mel.shape[0] - f0t.shape[0])))[:mel.shape[0]]
        spec = self._spec_chunked(mel, f0t).unsqueeze(0)
        wav = self.net.istft(spec)[0]
        return wav.clamp(-1.0, 1.0).cpu().numpy().astype(np.float32)

    __call__ = mel_to_wav


class GriffinLimVocoder:
    """Fallback ohne Gewichte: ``stimme.audio.features.griffin_lim`` (deutlich schlechtere Qualität, nur für Tests/Notfälle)."""

    sr = TTS.sr
    hop = TTS.hop
    is_fallback = True
    meta: dict = {"fallback": "griffin_lim"}

    def __init__(self, n_iter: int = 60):
        self.n_iter = n_iter

    def mel_to_wav(self, logmel: np.ndarray | torch.Tensor, f0: np.ndarray | None = None) -> np.ndarray:
        try:
            from stimme.audio.features import griffin_lim
        except ImportError as e:  # pragma: no cover - nur wenn auch das Audio-Modul fehlt
            raise RuntimeError(
                "Weder ein trainierter Vokoder (models/tts/vocoder.pt) noch der Griffin-Lim-Fallback "
                "(stimme.audio.features.griffin_lim) ist verfügbar."
            ) from e
        mel = torch.as_tensor(logmel, dtype=torch.float32)
        n = (mel.shape[0] - 1) * TTS.hop
        wav = np.asarray(griffin_lim(mel, n_iter=self.n_iter), dtype=np.float32)
        if len(wav) != n:
            wav = np.pad(wav, (0, max(0, n - len(wav))))[:n]
        return wav

    __call__ = mel_to_wav


def load_vocoder(
    path: str | Path | None = None,
    device: str | torch.device = "cpu",
    precision: str = "bf16",
    chunk_frames: int = 400,
    allow_fallback: bool = True,
) -> Vocoder | GriffinLimVocoder:
    """Lädt den Vokoder (Standard ``MODELS/tts/vocoder.pt``).

    Fehlt die Datei und ``allow_fallback``, wird mit Warnung auf Griffin-Lim zurückgefallen (``.is_fallback == True``).
    ``precision``: ``"bf16"`` (AMX, schnell) oder ``"fp32"``.
    """
    p = Path(path) if path is not None else DEFAULT_PATH
    if not p.is_file():
        msg = (
            f"Kein neuronaler Vokoder gefunden ({p}). Es wird der Griffin-Lim-Fallback benutzt (hörbar schlechter, langsamer). "
            "Trainieren: python -m stimme.tts.train_vocoder --run vocoder --threads 2 --max-hours 4"
        )
        if not allow_fallback:
            raise FileNotFoundError(msg)
        warnings.warn(msg, RuntimeWarning, stacklevel=2)
        return GriffinLimVocoder()
    ck = torch.load(p, map_location="cpu", weights_only=True)
    net = build_vocoder(ck["config"])
    net.load_state_dict(_clean_state(ck["state_dict"]))
    return Vocoder(net, device=device, precision=precision, chunk_frames=chunk_frames, meta=ck.get("meta", {}))


def save_checkpoint(path: str | Path, net: nn.Module, meta: dict | None = None, fp16: bool = False,
                    extra: dict | None = None) -> None:
    """Schreibt ``{"config", "state_dict", "meta"}`` atomar (tmp + rename). ``fp16``: Release-Gewichte (inference-only)."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    sd = {k: (v.half() if fp16 and v.is_floating_point() else v).detach().cpu().clone() for k, v in net.state_dict().items()}
    obj: dict[str, Any] = {"config": {"model": dict(net.cfg), "features": TTS.__dict__.copy()}, "state_dict": sd, "meta": meta or {}}
    if extra:
        obj.update(extra)
    tmp = path.with_name(path.name + ".tmp")
    torch.save(obj, tmp)
    tmp.replace(path)


def export_inference(ckpt: str | Path, out: str | Path = DEFAULT_PATH, fp16: bool = True) -> Path:
    """Trainings-Checkpoint (``ckpt_best.pt``/``ckpt_last.pt``; ``state_dict`` = EMA) -> kleine Inferenz-Datei."""
    ck = torch.load(ckpt, map_location="cpu", weights_only=True)
    net = build_vocoder(ck["config"])
    net.load_state_dict(_clean_state(ck["state_dict"]))
    meta = dict(ck.get("meta", {}))
    meta["exported_from"] = str(ckpt)
    save_checkpoint(out, net, meta, fp16=fp16)
    return Path(out)


# --------------------------------------------------------------------------------------------------
# Kommandozeile: Messung der Inferenz-Echtzeitfaktoren / Export
# --------------------------------------------------------------------------------------------------
def bench_inference(cfgs: list[dict], threads: int, seconds: float = 6.0, repeats: int = 5, precision: str = "bf16") -> list[dict]:
    """Misst den Echtzeitfaktor (RTF = Audiosekunden / Rechensekunden; >1 = schneller als Echtzeit) mit Zufalls-Gewichten."""
    torch.set_num_threads(threads)
    T = int(seconds * TTS.sr / TTS.hop) + 1
    g = torch.Generator().manual_seed(0)
    mel = torch.randn(T, TTS.n_mels, generator=g) * 2.0 - 5.0
    res = []
    for cfg in cfgs:
        net = build_vocoder(cfg)
        voc = Vocoder(net, precision=precision)
        voc.mel_to_wav(mel[:100])  # Aufwärmen
        ts = []
        for _ in range(repeats):
            t0 = time.perf_counter()
            voc.mel_to_wav(mel)
            ts.append(time.perf_counter() - t0)
        audio_s = (T - 1) * TTS.hop / TTS.sr
        rtf = [audio_s / t for t in ts]
        res.append({"cfg": {k: net.cfg[k] for k in ("dim", "num_layers", "intermediate_mult")}, "params_M": count_params(net) / 1e6,
                    "threads": threads, "precision": precision, "rtf_median": float(np.median(rtf)),
                    "rtf_min": float(min(rtf)), "rtf_max": float(max(rtf)), "audio_s": audio_s})
    return res


def _main() -> None:
    ap = argparse.ArgumentParser(description="Vokoder: Inferenz-Benchmark (bench) oder Export (export)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("bench", help="RTF mit Zufalls-Gewichten messen")
    b.add_argument("--dims", type=int, nargs="+", default=[256, 384, 512])
    b.add_argument("--layers", type=int, nargs="+", default=[6, 8, 10])
    b.add_argument("--threads", type=int, default=1)
    b.add_argument("--precision", default="bf16", choices=["bf16", "fp32"])
    b.add_argument("--seconds", type=float, default=6.0)
    b.add_argument("--repeats", type=int, default=5)
    e = sub.add_parser("export", help="Trainings-Checkpoint -> fp16-Inferenzgewichte (Standard: models/tts/vocoder.pt)")
    e.add_argument("ckpt")
    e.add_argument("--out", default=str(DEFAULT_PATH))
    e.add_argument("--fp32", action="store_true")
    a = ap.parse_args()
    if a.cmd == "bench":
        import json
        cfgs = [{"dim": d, "num_layers": n} for d in a.dims for n in a.layers]
        for r in bench_inference(cfgs, a.threads, a.seconds, a.repeats, a.precision):
            print(json.dumps(r))
    else:
        print("exportiert:", export_inference(a.ckpt, a.out, fp16=not a.fp32))


if __name__ == "__main__":
    _main()
