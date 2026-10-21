"""CTC-Aligner für das TTS-Akustikmodell: rohe Log-Mel -> Phonem-CTC-Verteilung auf voller Frame-Rate.

Konventionen (siehe docs/TTS_ALIGNER.md):

* Ausgabedimension = ``N_SYMBOLS``; Klasse 0 ist zugleich ``<pad>`` und CTC-Blank (ARCHITEKTUR §4:
  Blank = 0, echte Token ab 1). ``<pad>`` kommt nie als Ziel vor.
* Das Akustikmodell bekommt ``wrap_ids(text_to_ids(text))``: vorn und hinten wird ein ``<sp>`` angehängt,
  damit Anfangs-/Endstille eine eigene Dauer bekommt.
* Der Aligner arbeitet intern bei halber Frame-Rate (Conformer-Kern bei 43 fps), liefert aber am Ausgang
  wieder jede Mel-Frame (86 fps) – CTC-Spitzen können damit frame-genau liegen.
* Checkpoint: ``{"config": {"model": {...}, "features": {...}}, "state_dict": ..., "meta": {...}}``;
  Mel-Mittelwert/-Std stehen als Buffer im Modell (Eingabe sind **rohe** Log-Mels).
"""
from __future__ import annotations

import importlib
import math
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import torch
import torch.nn.functional as F
from torch import nn

BLANK = 0
DEFAULT_SP_ID = 2  # nur Notnagel, solange stimme.text nicht importierbar ist

DEFAULT_CONFIG: dict = dict(
    n_symbols=64,
    n_mels=80,
    c_front=96,  # Kanäle der Frame-genauen Rand-Convs
    d_model=192,
    n_layers=4,
    n_heads=4,
    ff_mult=4,
    conv_kernel=15,
    stride=2,  # 1 = Conformer bei voller Rate, 2 = bei halber Rate (Standard)
    dropout=0.05,
    aux_head=False,  # zusätzlicher blank-freier Frame-Klassifikator (dichte Ziele aus dem CTC-Alignment)
)


# --------------------------------------------------------------------------------------------------
# Text-Frontend-Anbindung (Besitzer: Text-Agent) – tolerant gegenüber der Modulaufteilung
# --------------------------------------------------------------------------------------------------
_TEXT_API: SimpleNamespace | None = None  # Cache der aktuellen Sprache (Feld LANG)


def set_language(lang: str) -> None:
    """Setzt die Frontend-Sprache für alle Module, die ``text_api()`` ohne ``lang`` benutzen (Trainings-CLIs: ``--lang``)."""
    from stimme.text.frontend import set_default_lang

    set_default_lang(lang)


def text_api(refresh: bool = False, lang: str | None = None) -> SimpleNamespace:
    """Sammelt ``SYMBOLS, N_SYMBOLS, PAD, text_to_ids`` des Text-Frontends der Sprache ``lang`` (Standard: aktuelle Sprache)."""
    global _TEXT_API
    from stimme.text.frontend import default_lang

    lang = lang or default_lang()
    if _TEXT_API is not None and not refresh and getattr(_TEXT_API, "LANG", lang) == lang:
        return _TEXT_API
    if lang != "de":
        from stimme.text.frontend import get_frontend

        fe = get_frontend(lang)
        _TEXT_API = SimpleNamespace(SYMBOLS=list(fe.symbols), N_SYMBOLS=fe.n_symbols, PAD=fe.pad,
                                    text_to_ids=fe.text_to_ids, SP_ID=fe.sp, LANG=lang)
        return _TEXT_API
    found: dict = {}
    for modname in ("stimme.text", "stimme.text.phonemes", "stimme.text.g2p"):
        try:
            mod = importlib.import_module(modname)
        except Exception:  # noqa: BLE001 - Modul fehlt oder hat Importfehler: nächster Kandidat
            continue
        for name in ("SYMBOLS", "N_SYMBOLS", "PAD", "text_to_ids"):
            if name not in found and hasattr(mod, name):
                found[name] = getattr(mod, name)
    syms = found.get("SYMBOLS")
    sp_id = None
    if syms is not None and "<sp>" in syms:
        sp_id = list(syms).index("<sp>")
    _TEXT_API = SimpleNamespace(
        SYMBOLS=list(syms) if syms is not None else None,
        N_SYMBOLS=found.get("N_SYMBOLS", len(syms) if syms is not None else None),
        PAD=found.get("PAD", 0),
        text_to_ids=found.get("text_to_ids"),
        SP_ID=sp_id,
        LANG="de",
    )
    return _TEXT_API


def sp_id() -> int:
    """ID des Pausen-/Wortgrenzsymbols ``<sp>`` (aus SYMBOLS, sonst Notnagel-Konstante)."""
    api = text_api()
    return api.SP_ID if api.SP_ID is not None else DEFAULT_SP_ID


def wrap_ids(ids, sp: int | None = None) -> list[int]:
    """Konvention Akustikmodell/Aligner: ``[<sp>] + ids + [<sp>]`` (Anfangs-/Endstille bekommt eigene Dauer).

    ``<sp>`` hat in beiden Sprachen die ID 2; ohne ``sp`` wird sie aus dem Frontend der aktuellen Sprache gelesen."""
    s = sp_id() if sp is None else int(sp)
    return [s] + [int(i) for i in ids] + [s]


STRESS_MARKS = "ˈˌ"
KIND_NORMAL, KIND_PAUSE, KIND_MARKER = 0, 1, 2


def symbol_kinds(symbols: list[str] | None, n: int) -> np.ndarray:
    """int8[n]: 0 = Phonem, 1 = Pausenklasse (``<sp>`` und Interpunktion), 2 = Marker ohne eigene Akustik (Betonungszeichen).

    ``<pad>``/``<unk>`` zählen als normal. Ohne SYMBOLS (Text-Frontend fehlt) ist nur ``<sp>`` (Notnagel-ID) eine Pause.
    """
    kinds = np.zeros(n, dtype=np.int8)
    if symbols is None:
        kinds[DEFAULT_SP_ID] = KIND_PAUSE
        return kinds
    for i, s in enumerate(symbols[:n]):
        if s == "<sp>":
            kinds[i] = KIND_PAUSE
        elif s and all(ch in STRESS_MARKS for ch in s):
            kinds[i] = KIND_MARKER
        elif s and not s.startswith("<") and not any(ch.isalnum() for ch in s) and s != "'":  # Apostroph gehört zum Wort
            kinds[i] = KIND_PAUSE
    return kinds


def pause_symbol_mask(symbols: list[str] | None, n: int) -> np.ndarray:
    """bool[n]: Pausenklasse (``<sp>`` und reine Interpunktionssymbole)."""
    return symbol_kinds(symbols, n) == KIND_PAUSE


# --------------------------------------------------------------------------------------------------
# Modell
# --------------------------------------------------------------------------------------------------
def _rope_tables(t: int, dim: int, device, dtype) -> tuple[torch.Tensor, torch.Tensor]:
    inv = 1.0 / (10000 ** (torch.arange(0, dim, 2, device=device, dtype=torch.float32) / dim))
    ang = torch.arange(t, device=device, dtype=torch.float32)[:, None] * inv[None, :]
    return ang.cos().to(dtype), ang.sin().to(dtype)


def _rope(x: torch.Tensor, cos: torch.Tensor, sin: torch.Tensor) -> torch.Tensor:
    x1, x2 = x.chunk(2, dim=-1)
    cos, sin = cos.to(x.dtype), sin.to(x.dtype)
    return torch.cat([x1 * cos - x2 * sin, x1 * sin + x2 * cos], dim=-1)


class _FFN(nn.Module):
    def __init__(self, d: int, mult: int, drop: float):
        super().__init__()
        self.ln = nn.LayerNorm(d)
        self.w1 = nn.Linear(d, d * mult)
        self.w2 = nn.Linear(d * mult, d)
        self.drop = nn.Dropout(drop)

    def forward(self, x):
        return self.drop(self.w2(self.drop(F.silu(self.w1(self.ln(x))))))


class _MHSA(nn.Module):
    def __init__(self, d: int, heads: int, drop: float):
        super().__init__()
        self.ln = nn.LayerNorm(d)
        self.qkv = nn.Linear(d, 3 * d)
        self.out = nn.Linear(d, d)
        self.h = heads
        self.drop = nn.Dropout(drop)

    def forward(self, x, cos, sin, key_mask):
        b, t, d = x.shape
        q, k, v = self.qkv(self.ln(x)).view(b, t, 3, self.h, d // self.h).permute(2, 0, 3, 1, 4)
        q, k = _rope(q, cos, sin), _rope(k, cos, sin)
        y = F.scaled_dot_product_attention(q, k, v, attn_mask=key_mask)
        return self.drop(self.out(y.transpose(1, 2).reshape(b, t, d)))


class _ConvModule(nn.Module):
    def __init__(self, d: int, k: int, drop: float):
        super().__init__()
        self.ln = nn.LayerNorm(d)
        self.pw1 = nn.Linear(d, 2 * d)
        self.dw = nn.Conv1d(d, d, k, padding=k // 2, groups=d)
        self.ln2 = nn.LayerNorm(d)
        self.pw2 = nn.Linear(d, d)
        self.drop = nn.Dropout(drop)

    def forward(self, x, valid):
        y = F.glu(self.pw1(self.ln(x)), dim=-1) * valid
        with torch.autocast("cpu", enabled=False):  # Depthwise-Conv ist in bf16 auf CPU langsam
            y = self.dw(y.float().transpose(1, 2)).transpose(1, 2)
        y = F.silu(self.ln2(y.to(x.dtype)))
        return self.drop(self.pw2(y))


class _Block(nn.Module):
    def __init__(self, d: int, heads: int, ff_mult: int, k: int, drop: float):
        super().__init__()
        self.ff1 = _FFN(d, ff_mult, drop)
        self.att = _MHSA(d, heads, drop)
        self.conv = _ConvModule(d, k, drop)
        self.ff2 = _FFN(d, ff_mult, drop)
        self.ln = nn.LayerNorm(d)

    def forward(self, x, cos, sin, key_mask, valid):
        x = x + 0.5 * self.ff1(x)
        x = x + self.att(x, cos, sin, key_mask)
        x = x + self.conv(x, valid)
        x = x + 0.5 * self.ff2(x)
        return self.ln(x)


class AlignerModel(nn.Module):
    """Mel[B,T,80] (roh) -> Logits[B,T,N_SYMBOLS] bei voller Frame-Rate (Klasse 0 = Blank)."""

    def __init__(self, cfg: dict):
        super().__init__()
        c = {**DEFAULT_CONFIG, **cfg}
        self.cfg = c
        self.n_symbols = int(c["n_symbols"])
        self.stride = int(c["stride"])
        assert self.stride in (1, 2)
        cf, d = int(c["c_front"]), int(c["d_model"])
        self.register_buffer("feat_mean", torch.zeros(c["n_mels"]))
        self.register_buffer("feat_std", torch.ones(c["n_mels"]))
        self.front1 = nn.Conv1d(c["n_mels"], cf, 5, padding=2)
        self.front2 = nn.Conv1d(cf, cf, 5, padding=2)
        if self.stride == 2:
            self.down = nn.Conv1d(cf, d, 4, stride=2, padding=1)
            self.up = nn.ConvTranspose1d(d, cf, 2, stride=2)
        else:
            self.down = nn.Conv1d(cf, d, 1)
            self.up = nn.Conv1d(d, cf, 1)
        self.blocks = nn.ModuleList(
            [_Block(d, c["n_heads"], c["ff_mult"], c["conv_kernel"], c["dropout"]) for _ in range(c["n_layers"])]
        )
        self.head1 = nn.Conv1d(cf, cf, 5, padding=2)
        self.head2 = nn.Conv1d(cf, cf, 5, padding=2)
        self.norm_head = nn.LayerNorm(cf)
        self.out = nn.Linear(cf, self.n_symbols)
        self.aux = nn.Linear(cf, self.n_symbols) if c["aux_head"] else None
        self.d_head = d // c["n_heads"]

    def set_stats(self, mean, std) -> None:
        self.feat_mean.copy_(torch.as_tensor(np.asarray(mean), dtype=torch.float32))
        self.feat_std.copy_(torch.as_tensor(np.asarray(std), dtype=torch.float32).clamp_min(1e-3))

    @staticmethod
    def _valid(lengths: torch.Tensor, t: int) -> torch.Tensor:
        return (torch.arange(t, device=lengths.device)[None, :] < lengths[:, None])

    def forward(self, x: torch.Tensor, lengths: torch.Tensor, return_aux: bool = False):
        b, t, _ = x.shape
        valid = self._valid(lengths, t)  # [B,T]
        x = (x - self.feat_mean) / self.feat_std
        x = x * valid[:, :, None]
        h = x.transpose(1, 2)  # [B,80,T]
        vt = valid[:, None, :]
        h = F.gelu(self.front1(h)) * vt
        h = F.gelu(self.front2(h)) * vt
        skip = h
        t2 = t
        if self.stride == 2 and t % 2 == 1:
            h = F.pad(h, (0, 1))
            t2 = t + 1
        z = self.down(h)  # [B,d,T/s]
        z = z.transpose(1, 2).float()  # Residualstrom in fp32
        if self.stride == 2:
            lens_s = (lengths + 1) // 2
            ts = t2 // 2
        else:
            lens_s, ts = lengths, t
        valid_s = self._valid(lens_s, ts)
        z = z * valid_s[:, :, None]
        cos, sin = _rope_tables(ts, self.d_head, z.device, torch.float32)
        key_mask = valid_s[:, None, None, :]
        vmask = valid_s[:, :, None].to(z.dtype)
        for blk in self.blocks:
            z = blk(z, cos, sin, key_mask, vmask)
        u = self.up(z.transpose(1, 2))[:, :, :t]  # [B,cf,T]
        u = (u + skip) * vt
        u = F.gelu(self.head1(u)) * vt
        u = F.gelu(self.head2(u)) + u
        hn = self.norm_head(u.transpose(1, 2))
        if return_aux:
            return self.out(hn), (self.aux(hn) if self.aux is not None else None)
        return self.out(hn)

    @torch.no_grad()
    def log_probs_both(self, mel: torch.Tensor | np.ndarray) -> tuple[torch.Tensor, torch.Tensor | None]:
        """Einzelne Äußerung: (CTC-Log-Wahrscheinlichkeiten[T,V], Aux-Frame-Log-Wahrscheinlichkeiten[T,V] oder None)."""
        m = torch.as_tensor(np.asarray(mel), dtype=torch.float32)[None]
        lens = torch.tensor([m.shape[1]])
        with torch.autocast("cpu", dtype=torch.bfloat16):
            lg, ax = self(m, lens, return_aux=True)
        return F.log_softmax(lg.float(), dim=-1)[0], (F.log_softmax(ax.float(), dim=-1)[0] if ax is not None else None)

    @torch.no_grad()
    def log_probs(self, mel: torch.Tensor | np.ndarray) -> torch.Tensor:
        """Einzelne Äußerung: Log-Mel[T,80] (roh) -> Log-Wahrscheinlichkeiten[T,V] (fp32)."""
        m = torch.as_tensor(np.asarray(mel), dtype=torch.float32)[None]
        lens = torch.tensor([m.shape[1]])
        with torch.autocast("cpu", dtype=torch.bfloat16):
            lg = self(m, lens)
        return F.log_softmax(lg.float(), dim=-1)[0]


def count_parameters(model: nn.Module) -> int:
    return sum(p.numel() for p in model.parameters())


def build_aligner(cfg: dict) -> AlignerModel:
    """``cfg`` = Modell-Dict (oder das komplette Checkpoint-``config`` mit Schlüssel ``model``)."""
    if "model" in cfg and isinstance(cfg["model"], dict):
        cfg = cfg["model"]
    return AlignerModel(cfg)


def load_aligner(path: str | Path, device: str = "cpu") -> tuple[AlignerModel, dict]:
    """Lädt Checkpoint -> (Modell im eval-Modus, meta). Das Modell entsteht nur aus ``config``."""
    ck = torch.load(str(path), map_location=device, weights_only=False)
    model = build_aligner(ck["config"])
    model.load_state_dict(ck["state_dict"])
    return model.to(device).eval(), ck.get("meta", {})


# --------------------------------------------------------------------------------------------------
# CTC-Hilfen: Greedy-Dekodierung, Editierdistanz
# --------------------------------------------------------------------------------------------------
def greedy_collapse(frame_ids: np.ndarray, blank: int = BLANK) -> list[int]:
    out: list[int] = []
    prev = -1
    for i in frame_ids.tolist():
        if i != prev and i != blank:
            out.append(i)
        prev = i
    return out


def edit_distance(a: list[int], b: list[int]) -> int:
    """Levenshtein-Distanz (Einheitskosten)."""
    if not a:
        return len(b)
    if not b:
        return len(a)
    prev = np.arange(len(b) + 1)
    for i, x in enumerate(a, 1):
        cur = np.empty_like(prev)
        cur[0] = i
        for j, y in enumerate(b, 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x != y))
        prev = cur
    return int(prev[-1])


def load_mel_stats(meta: dict | None) -> tuple[np.ndarray, np.ndarray] | None:
    """Sucht Mel-Mittelwert/-Std (je 80 Werte) in ``tts/meta.json`` – tolerant gegenüber Schlüsselnamen."""
    if not meta:
        return None
    found: dict[str, np.ndarray] = {}

    def walk(d, path=""):
        if isinstance(d, dict):
            for k, v in d.items():
                walk(v, f"{path}/{k}".lower())
        elif isinstance(d, list) and len(d) == 80 and all(isinstance(x, (int, float)) for x in d):
            found[path] = np.asarray(d, dtype=np.float32)

    walk(meta)
    mean = next((v for k, v in found.items() if "mean" in k), None)
    std = next((v for k, v in found.items() if "std" in k), None)
    if mean is None or std is None:
        return None
    return mean, std
