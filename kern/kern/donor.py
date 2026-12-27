"""Spender-Gewichte: Teile eines offenen Qwen3-Modells für Aqua-2.0 übernehmen.

Aqua-2.0 übernimmt nur *Teile* eines offenen Modells (eine Auswahl der
Transformer-Schichten). Tokenizer, Vokabular, Embeddings und LM-Kopf sind eigen:
die Embeddings werden aus dem Spender auf unser Vokabular übertragen
("Transplantation") und danach auf eigenen Daten weitertrainiert ("Heilen").

Ablauf (auch als Kommandozeile, siehe unten)
--------------------------------------------
1. :func:`download_hf` lädt die Dateien von huggingface.co (mit Wiederholung bei
   429/5xx und Fortsetzen abgebrochener Downloads).
2. :func:`read_hf_checkpoint` liest (geshardete) safetensors in bf16/f16/f32.
   Standardmäßig *verzögert*: ein Tensor wird erst beim Zugriff gelesen und in
   float32 gewandelt (spart Speicher bei großen Spendern).
3. :func:`block_influence` bzw. :func:`block_influence_hf` messen je Schicht die
   "Block Influence" (ShortGPT): BI = 1 - mittlere Kosinus-Ähnlichkeit zwischen
   Residualstrom vor und nach der Schicht. :func:`choose_layers` behält die
   wichtigsten Schichten (erste und letzte immer). Alternative (``--select block``):
   :func:`layer_stats` misst zusätzlich Winkelabstände zwischen h_l und h_{l+n};
   :func:`choose_block` entfernt den zusammenhängenden Block mit dem kleinsten
   Abstand (bei Qwen3-0.6B vor dem Heilen deutlich besser, siehe tests/test_donor.py).
4. :func:`hf_qwen3_to_params` bildet HF-Namen/-Layout auf unser Layout ab
   (Matrizen als ``x @ W``, also transponiert gegenüber HF ``[out, in]``) und
   behält nur die gewählten Schichten (Reihenfolge bleibt erhalten).
5. :func:`transplant_vocab` baut Embeddings und LM-Kopf für unser Vokabular:
   exakte Treffer im Spender-Vokabular werden kopiert. Für die übrigen Token gibt
   es zwei Verfahren:

   * ``method="mean"``: das Token wird mit dem Spender-BPE zerlegt, die
     Teil-Embeddings werden gemittelt.
   * ``method="omp"`` (Orthogonal Matching Pursuit, OMP-Transplantation wie mergekit
     ``tokensurgeon``, 2025): ein *Hilfsmodell*, das unseren Tokenizer
     kennt (unser eigenes vortrainiertes Modell), liefert einen zweiten
     Einbettungsraum. Dort wird jedes fehlende Token als dünn besetzte
     Linearkombination von ``k`` gemeinsamen Token dargestellt
     (:func:`omp_sparse_codes`); dieselben Koeffizienten, angewandt auf die
     Spender-Zeilen dieser gemeinsamen Token, ergeben die neue Spender-Zeile.
     Für den LM-Kopf dasselbe mit den Kopf-Spalten des Hilfsmodells. Beide Räume
     werden dabei zentriert (Mittel der gemeinsamen Token abziehen und wieder
     addieren): sonst skaliert Σ α_i (bei Qwen3-0.6B-Base im Median 2,4) den
     gemeinsamen Anteil der Spender-Zeilen (~30 % ihrer Norm) mit, und OMP wird
     schlechter als der Mittelwert. Gemessen (Qwen3-0.6B-Base, Mittel der bpb
     DE/EN/Code, Hilfsmodell d16): Mittelwert 1,31, OMP zentriert 1,22, OMP
     unzentriert 1,73 (siehe tests/test_donor.py).

   Untrainierte Spender-Zeilen (bei Qwen3-*-Base alle Sondertoken außer
   ``<|endoftext|>``, siehe :func:`untrained_rows`) werden nie kopiert: sie
   bekommen das Mittel der BPE-Zerlegung ihres Texts plus eine kleine,
   deterministische Störung je Token (keine zwei Sondertoken gleich).

Kommandozeile::

    python -m kern.donor --repo Qwen/Qwen3-4B-Base --download VERZ --keep 32 --select block \\
        --method omp --omp-helper UNSER_MODELL --calib-texts a.txt b.md c.py --out ZIEL

schreibt ``ZIEL/config.json``, ``ZIEL/params.npz`` (float32), ``ZIEL/tokenizer.json``
(unserer), ``ZIEL/donor_report.json`` und – falls vorhanden – die Lizenz des
Spenders als ``ZIEL/DONOR_LICENSE`` (Apache-2.0 verlangt, sie mitzugeben). Fehlt
die Lizenzdatei, gibt es eine deutliche Warnung (auch im Bericht). Beim Laden wird
außerdem die Lizenzangabe der Modellkarte (HF-API, ``cardData.license``) mit
``--license`` verglichen.

Abhängigkeiten: numpy; torch (für Block Influence, OMP und Auswertung);
``tokenizers`` (Hugging Face) für den Spender-Tokenizer – fehlt es, wird ein
eingebauter BPE (gleiches Ergebnis, langsamer) verwendet.
"""
from __future__ import annotations

import argparse
import dataclasses
import glob
import http.client
import json
import math
import os
import re
import shutil
import socket
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import zlib
from collections import Counter
from collections.abc import Mapping
from typing import Callable, Dict, Iterable, Iterator, List, Optional, Sequence, Tuple, Union

import numpy as np

from .config import ModelConfig, save_json
from .export import _HF_LAYER, _LAYER_MATS, _LAYER_NORMS, _Formatter, _Parser
from .tokenizer import PATTERN, Tokenizer, bytes_to_unicode
from .weights import _to_f32

HF_BASE_URL = "https://huggingface.co"
USER_AGENT = "aqua-donor/1.0"
LICENSE_DEFAULT = "Apache-2.0"
MAX_SEQ_LEN_DEFAULT = 4096  # Kontextlänge in unserer config.json (Spender: 32768, nur im Bericht)

# Dateien, die ohne ausdrückliche Liste geladen werden (Gewichte kommen dazu).
_REQUIRED_FILES = ("config.json",)
_OPTIONAL_FILES = ("tokenizer.json", "tokenizer_config.json", "generation_config.json", "LICENSE")
_RETRY_CODES = (408, 429, 500, 502, 503, 504)

_REPO_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*/[A-Za-z0-9][A-Za-z0-9._-]*$")
_FILE_RE = re.compile(r"^[A-Za-z0-9_][A-Za-z0-9_.-]*(?:/[A-Za-z0-9_][A-Za-z0-9_.-]*)*$")

# Unsere Sondertoken -> Sondertoken des Spenders (Qwen). Nicht aufgeführte (z. B. <|pad|>,
# <|reserved_i|>) bekommen das Mittel aller regulären Spender-Embeddings.
DONOR_SPECIAL_MAP: Dict[str, str] = {
    "<|endoftext|>": "<|endoftext|>",
    "<|im_start|>": "<|im_start|>",
    "<|im_end|>": "<|im_end|>",
    "<|tool_call|>": "<tool_call>",
    "<|/tool_call|>": "</tool_call>",
    "<|tool_result|>": "<tool_response>",
    "<|/tool_result|>": "</tool_response>",
}


def _log(msg: str, verbose: bool = True) -> None:
    if verbose:
        print(msg, flush=True)


def _warn(msg: str) -> None:
    """Deutliche Warnung (stderr, unabhängig von verbose)."""
    bar = "!" * 78
    print(f"{bar}\nWARNUNG: {msg}\n{bar}", file=sys.stderr, flush=True)


# ============================================================================ Download
def _check_repo(repo: str) -> str:
    if not _REPO_RE.match(repo or "") or ".." in repo:
        raise ValueError(f"Ungültiger Repository-Name: {repo!r} (erwartet: besitzer/name)")
    return repo


def _check_file_name(name: str) -> str:
    """Nur einfache relative Pfade (keine '..', kein absoluter Pfad, keine versteckten Teile)."""
    if not isinstance(name, str) or not _FILE_RE.match(name) or any(p in ("", ".", "..") for p in name.split("/")):
        raise ValueError(f"Ungültiger Dateiname: {name!r}")
    return name


def _hf_url(repo: str, fname: str, base_url: Optional[str] = None, revision: str = "main") -> str:
    base = (base_url or HF_BASE_URL).rstrip("/")
    return f"{base}/{repo}/resolve/{urllib.parse.quote(revision)}/{urllib.parse.quote(fname)}"


def _retry_after(err: urllib.error.HTTPError, default: float) -> float:
    try:
        v = float(err.headers.get("Retry-After", ""))
        return max(0.0, min(v, 300.0))
    except (TypeError, ValueError):
        return default


def _open(url: str, headers: Dict[str, str], retries: int, timeout: float, backoff: float, verbose: bool):
    """urlopen mit Wiederholung bei 429/5xx und Netzfehlern (exponentielles Warten)."""
    delay = backoff
    for attempt in range(retries + 1):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=timeout)
        except urllib.error.HTTPError as e:
            if e.code in _RETRY_CODES and attempt < retries:
                wait = _retry_after(e, delay)
                _log(f"  HTTP {e.code}, neuer Versuch in {wait:.0f} s ({attempt + 1}/{retries})", verbose)
                e.close()
                time.sleep(wait)
                delay = min(delay * 2, 120.0)
                continue
            raise
        except (urllib.error.URLError, socket.timeout, ConnectionError, http.client.HTTPException) as e:
            if attempt < retries:
                _log(f"  Netzfehler ({e}), neuer Versuch in {delay:.0f} s ({attempt + 1}/{retries})", verbose)
                time.sleep(delay)
                delay = min(delay * 2, 120.0)
                continue
            raise
    raise RuntimeError("unerreichbar")  # pragma: no cover


def _download_file(url: str, dst: str, retries: int = 6, timeout: float = 60.0, backoff: float = 2.0,
                   verbose: bool = True) -> int:
    """Lädt url nach dst (über dst.part, Fortsetzen per Range-Anfrage). Gibt die Größe zurück."""
    part = dst + ".part"
    delay = backoff
    for attempt in range(retries + 1):
        have = os.path.getsize(part) if os.path.exists(part) else 0
        headers = {"User-Agent": USER_AGENT}
        if have:
            headers["Range"] = f"bytes={have}-"
        try:
            resp = _open(url, headers, retries, timeout, backoff, verbose)
        except urllib.error.HTTPError as e:
            if e.code == 416 and have:  # Range nicht erfüllbar: .part ist schon vollständig?
                total = (e.headers.get("Content-Range") or "").rpartition("/")[2]
                e.close()
                if total.isdigit() and int(total) == have:
                    os.replace(part, dst)
                    return have
                os.remove(part)  # kaputter Rest: neu beginnen
                continue
            raise
        expected = None
        with resp:
            status = getattr(resp, "status", 200)
            if have and status != 206:  # Server ignoriert Range: von vorn
                have = 0
            cl = resp.headers.get("Content-Length")
            if cl is not None and cl.isdigit():
                expected = have + int(cl)
            t0, last = time.time(), 0.0
            try:
                with open(part, "ab" if have else "wb") as f:
                    done = have
                    while True:
                        chunk = resp.read(1 << 20)
                        if not chunk:
                            break
                        f.write(chunk)
                        done += len(chunk)
                        now = time.time()
                        if verbose and expected and expected > (64 << 20) and now - last > 15:
                            last = now
                            rate = (done - have) / max(1e-6, now - t0) / 1e6
                            _log(f"  {os.path.basename(dst)}: {done / 1e9:.2f}/{expected / 1e9:.2f} GB "
                                 f"({rate:.0f} MB/s)", verbose)
            except (OSError, http.client.HTTPException, socket.timeout) as e:
                if attempt < retries:
                    _log(f"  Abbruch beim Lesen ({e}), setze fort in {delay:.0f} s", verbose)
                    time.sleep(delay)
                    delay = min(delay * 2, 120.0)
                    continue
                raise
        size = os.path.getsize(part)
        if expected is not None and size != expected:
            if attempt < retries:
                _log(f"  unvollständig ({size} von {expected} Byte), setze fort", verbose)
                continue
            raise IOError(f"Download unvollständig: {url} ({size} von {expected} Byte)")
        os.replace(part, dst)
        return size
    raise IOError(f"Download fehlgeschlagen: {url}")


def _safe_join(dest: str, fname: str) -> str:
    p = os.path.normpath(os.path.join(dest, fname))
    root = os.path.normpath(os.path.abspath(dest))
    if os.path.commonpath([os.path.abspath(p), root]) != root:
        raise ValueError(f"Dateiname führt aus dem Zielordner: {fname!r}")
    return p


def download_hf(repo: str, dest: str, files: Optional[Sequence[str]] = None, retries: int = 6,
                timeout: float = 60.0, backoff: float = 2.0, base_url: Optional[str] = None,
                verbose: bool = True) -> List[str]:
    """Lädt Dateien von ``https://huggingface.co/<repo>/resolve/main/<datei>`` nach ``dest``.

    ``files=None``: config.json, die Gewichte (``model.safetensors.index.json`` + alle
    Shards bzw. ``model.safetensors``) und – falls vorhanden – tokenizer.json,
    tokenizer_config.json, generation_config.json und LICENSE. Bereits vorhandene
    Dateien werden übersprungen; abgebrochene Downloads (``*.part``) werden
    fortgesetzt. Gibt die lokalen Pfade zurück.
    """
    _check_repo(repo)
    os.makedirs(dest, exist_ok=True)
    paths: List[str] = []

    def fetch(fname: str, optional: bool = False) -> Optional[str]:
        _check_file_name(fname)
        dst = _safe_join(dest, fname)
        if os.path.exists(dst):
            return dst
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        _log(f"Lade {repo}/{fname}", verbose)
        try:
            _download_file(_hf_url(repo, fname, base_url), dst, retries, timeout, backoff, verbose)
        except urllib.error.HTTPError as e:
            if optional and e.code == 404:
                _log(f"  {fname} gibt es nicht (übersprungen)", verbose)
                return None
            raise
        return dst

    if files is not None:
        for f in files:
            paths.append(fetch(f))
        return paths
    for f in _REQUIRED_FILES:
        paths.append(fetch(f))
    for f in _OPTIONAL_FILES:
        p = fetch(f, optional=True)
        if p:
            paths.append(p)
    idx = fetch("model.safetensors.index.json", optional=True)
    if idx:
        paths.append(idx)
        for shard in _index_shards(idx):
            paths.append(fetch(shard))
    else:
        paths.append(fetch("model.safetensors"))
    return paths


def _index_shards(index_path: str) -> List[str]:
    with open(index_path, encoding="utf-8") as f:
        wm = json.load(f).get("weight_map") or {}
    shards = sorted(set(wm.values()))
    for s in shards:
        if "/" in s:
            raise ValueError(f"Shard-Name mit Unterordner wird nicht unterstützt: {s!r}")
        _check_file_name(s)
    return shards


def hf_model_license(repo: str, base_url: Optional[str] = None, retries: int = 3, timeout: float = 30.0,
                     backoff: float = 2.0, verbose: bool = True) -> Optional[str]:
    """Lizenz laut Modellkarte: ``cardData.license`` aus ``<base>/api/models/<repo>``
    (Rückfall: Schlagwort ``license:...``). Gibt die Angabe in Kleinbuchstaben zurück
    (z. B. ``"apache-2.0"``) oder ``None``, wenn die API keine nennt. Netzfehler werden
    als Ausnahme weitergereicht."""
    _check_repo(repo)
    url = f"{(base_url or HF_BASE_URL).rstrip('/')}/api/models/{repo}"
    with _open(url, {"User-Agent": USER_AGENT, "Accept": "application/json"}, retries, timeout, backoff,
               verbose) as resp:
        info = json.loads(resp.read().decode("utf-8"))
    lic = (info.get("cardData") or {}).get("license")
    if isinstance(lic, (list, tuple)):
        lic = ",".join(str(x) for x in lic)
    if not lic:
        tags = [t for t in info.get("tags") or [] if isinstance(t, str) and t.startswith("license:")]
        lic = tags[0].split(":", 1)[1] if tags else None
    return str(lic).strip().lower() if lic else None


def _same_license(a: Optional[str], b: Optional[str]) -> bool:
    norm = lambda s: re.sub(r"[\s_]+", "-", (s or "").strip().lower())
    return bool(a) and bool(b) and norm(a) == norm(b)


# ============================================================================ safetensors lesen
def _st_header(path: str) -> Tuple[Dict, int]:
    with open(path, "rb") as f:
        raw = f.read(8)
        if len(raw) != 8:
            raise ValueError(f"Keine safetensors-Datei: {path}")
        n = int.from_bytes(raw, "little")
        if n <= 0 or n > 100_000_000:
            raise ValueError(f"Ungültiger safetensors-Kopf in {path}")
        header = json.loads(f.read(n).decode("utf-8"))
    return header, 8 + n


def _decode(raw: np.ndarray, dt: str, shape: Tuple[int, ...]) -> np.ndarray:
    """Rohe Bytes (uint8) -> float32-Array (eigene Kopie)."""
    if dt == "BF16":
        out = np.empty(raw.size // 2, dtype=np.uint32)
        out[:] = raw.view("<u2")
        out <<= 16
        return out.view(np.float32).reshape(shape)
    if dt == "F16":
        return raw.view("<f2").astype(np.float32).reshape(shape)
    if dt == "F32":
        return np.array(raw.view("<f4"), dtype=np.float32).reshape(shape)
    if dt == "F64":
        return raw.view("<f8").astype(np.float32).reshape(shape)
    raise TypeError(f"Datentyp {dt} wird nicht unterstützt (erwartet BF16/F16/F32)")


class LazyTensors(Mapping):
    """Tensoren aus einer oder mehreren safetensors-Dateien; jeder Zugriff liest den
    Tensor (per memmap) und liefert eine neue float32-Kopie. Verhält sich wie ein
    ``Dict[str, np.ndarray]`` (nur lesend)."""

    def __init__(self, files: Sequence[str]):
        self._index: Dict[str, Tuple[str, str, Tuple[int, ...], int, int]] = {}
        self._mm: Dict[str, np.memmap] = {}
        self.files = list(files)
        for p in self.files:
            header, base = _st_header(p)
            size = os.path.getsize(p)
            for name, info in header.items():
                if name == "__metadata__":
                    continue
                if name in self._index:
                    raise ValueError(f"Tensor {name} kommt mehrfach vor")
                s, e = info["data_offsets"]
                if not (0 <= s <= e and base + e <= size):
                    raise ValueError(f"Tensor {name}: Daten außerhalb der Datei {p}")
                self._index[name] = (p, info["dtype"], tuple(int(x) for x in info["shape"]), base + s, base + e)

    def __getitem__(self, name: str) -> np.ndarray:
        p, dt, shape, s, e = self._index[name]
        mm = self._mm.get(p)
        if mm is None:
            mm = self._mm[p] = np.memmap(p, dtype=np.uint8, mode="r")
        return _decode(mm[s:e], dt, shape)

    def __iter__(self) -> Iterator[str]:
        return iter(self._index)

    def __len__(self) -> int:
        return len(self._index)

    def __contains__(self, name) -> bool:
        return name in self._index

    def shape(self, name: str) -> Tuple[int, ...]:
        return self._index[name][2]

    def dtype(self, name: str) -> str:
        return self._index[name][1]

    def close(self) -> None:
        """Gibt die Speicherabbildungen frei (danach liest ein Zugriff die Datei neu ein)."""
        self._mm.clear()


def read_hf_checkpoint(path: str, lazy: bool = True) -> Tuple[Dict, Mapping]:
    """Liest einen lokalen HF-Ordner (config.json + safetensors, auch geshardet).

    Gibt ``(hf_config, tensoren)`` zurück. ``tensoren`` bildet Namen auf float32-Arrays
    ab; mit ``lazy=True`` (Standard) ist es ein :class:`LazyTensors` (liest erst beim
    Zugriff), sonst ein normales ``dict`` mit allen Tensoren im Speicher.
    """
    with open(os.path.join(path, "config.json"), encoding="utf-8") as f:
        hf_config = json.load(f)
    idx = os.path.join(path, "model.safetensors.index.json")
    single = os.path.join(path, "model.safetensors")
    names: Optional[List[str]] = None
    if os.path.exists(idx):
        files = [_safe_join(path, s) for s in _index_shards(idx)]
        with open(idx, encoding="utf-8") as f:
            names = list((json.load(f).get("weight_map") or {}).keys())
    elif os.path.exists(single):
        files = [single]
    else:
        files = sorted(os.path.join(path, f) for f in os.listdir(path) if f.endswith(".safetensors"))
    if not files:
        raise FileNotFoundError(f"Keine safetensors-Dateien in {path}")
    missing = [f for f in files if not os.path.exists(f)]
    if missing:
        raise FileNotFoundError(f"Shards fehlen: {[os.path.basename(m) for m in missing]}")
    tensors = LazyTensors(files)
    if names is not None:
        absent = [n for n in names if n not in tensors]
        if absent:
            raise ValueError(f"Laut Index fehlen Tensoren: {absent[:5]}")
    if not lazy:
        return hf_config, {k: tensors[k] for k in tensors}
    return hf_config, tensors


# ============================================================================ HF Qwen3 -> unser Layout
def hf_qwen3_config(hf_config: Dict) -> ModelConfig:
    """ModelConfig aus einer HF-config.json (Qwen3). Prüft, dass die Bauweise passt."""
    c = hf_config
    if c.get("model_type") != "qwen3":
        raise ValueError(f"Nur Qwen3 wird unterstützt (model_type={c.get('model_type')!r})")
    if c.get("attention_bias"):
        raise ValueError("attention_bias=true wird nicht unterstützt (unsere Bauweise hat keine Biases)")
    if c.get("hidden_act", "silu") != "silu":
        raise ValueError(f"Aktivierung {c.get('hidden_act')!r} wird nicht unterstützt (nur silu)")
    if c.get("use_sliding_window") or any(t != "full_attention" for t in (c.get("layer_types") or [])):
        raise ValueError("Sliding-Window-Attention wird nicht unterstützt")
    rp = c.get("rope_parameters") or {}
    rs = c.get("rope_scaling") or {}
    for r in (rp, rs):
        rtype = r.get("rope_type", r.get("type", "default")) if r else "default"
        if rtype not in ("default", None):
            raise ValueError(f"RoPE-Skalierung {rtype!r} wird nicht unterstützt")
    theta = c.get("rope_theta", rp.get("rope_theta", 10000.0))
    D = int(c["hidden_size"])
    H = int(c["num_attention_heads"])
    KV = int(c.get("num_key_value_heads") or H)
    hd = int(c.get("head_dim") or D // H)
    return ModelConfig(
        vocab_size=int(c["vocab_size"]), d_model=D, n_layers=int(c["num_hidden_layers"]), n_heads=H,
        n_kv_heads=KV, head_dim=hd, ffn_dim=int(c["intermediate_size"]),
        max_seq_len=int(c.get("max_position_embeddings", 2048)), rope_theta=float(theta),
        norm_eps=float(c.get("rms_norm_eps", 1e-6)), tie_embeddings=False,
        init_std=float(c.get("initializer_range", 0.02)))


def _layer_shapes(cfg: ModelConfig) -> Dict[str, Tuple[int, ...]]:
    """Formen je Schicht in unserem Layout ([in, out] für Matrizen)."""
    D, F, hd = cfg.d_model, cfg.ffn_dim, cfg.head_dim
    return {"attn_norm": (D,), "q_norm": (hd,), "k_norm": (hd,), "mlp_norm": (D,),
            "wq": (D, cfg.q_dim), "wk": (D, cfg.kv_dim), "wv": (D, cfg.kv_dim), "wo": (cfg.q_dim, D),
            "w_gate": (D, F), "w_up": (D, F), "w_down": (F, D)}


class _HFNames:
    """Findet die HF-Tensornamen (mit oder ohne Präfix "model.")."""

    def __init__(self, tensors: Mapping):
        self.t = tensors
        self.prefix = "model." if "model.embed_tokens.weight" in tensors else ""
        if self.prefix + "embed_tokens.weight" not in tensors:
            raise KeyError("embed_tokens.weight nicht gefunden – ist das ein Qwen3-Checkpoint?")
        bias = [n for n in tensors if n.endswith(".bias")]
        if bias:
            raise ValueError(f"Checkpoint enthält Biases, die unsere Bauweise nicht hat: {bias[:3]}")

    def embed(self) -> str:
        return self.prefix + "embed_tokens.weight"

    def norm(self) -> str:
        return self.prefix + "norm.weight"

    def layer(self, i: int, k: str) -> str:
        return f"{self.prefix}layers.{i}.{_HF_LAYER[k]}.weight"

    def lm_head(self) -> Optional[str]:
        return "lm_head.weight" if "lm_head.weight" in self.t else None


def _get(tensors: Mapping, name: str, shape: Tuple[int, ...]) -> np.ndarray:
    a = tensors[name]
    if tuple(a.shape) != tuple(shape):
        raise ValueError(f"{name}: Form {tuple(a.shape)}, erwartet {tuple(shape)}")
    return a


def hf_qwen3_embeddings(hf_config: Dict, tensors: Mapping) -> Tuple[np.ndarray, np.ndarray]:
    """Nur Embeddings [V, D] und LM-Kopf [D, V] (float32) eines HF-Qwen3-Checkpoints.
    Gebunden: der Kopf ist eine Ansicht ``embed.T`` (keine Kopie); ungebunden ohne
    ``lm_head.weight`` -> ``ValueError``."""
    cfg = hf_qwen3_config(hf_config)
    nm = _HFNames(tensors)
    V, D = cfg.vocab_size, cfg.d_model
    E = np.asarray(_get(tensors, nm.embed(), (V, D)), dtype=np.float32)
    if hf_config.get("tie_word_embeddings", False):
        return E, E.T
    if nm.lm_head() is None:
        raise ValueError("tie_word_embeddings=false, aber lm_head.weight fehlt im Checkpoint")
    return E, np.ascontiguousarray(_get(tensors, nm.lm_head(), (V, D)).T, dtype=np.float32)


def hf_qwen3_to_params(hf_config: Dict, tensors: Mapping, layers: Optional[Sequence[int]] = None,
                       embeddings: bool = True) -> Tuple[ModelConfig, Dict[str, np.ndarray]]:
    """HF-Qwen3-Gewichte -> (ModelConfig, params) exakt in unserem Layout (float32).

    ``layers``: zu behaltende Spender-Schichtindizes (Reihenfolge wird beibehalten);
    ``None`` = alle. Matrizen werden transponiert (HF ``[out, in]`` -> unser ``[in, out]``).
    Bei ``tie_word_embeddings`` wird ``lm_head = embed.T`` als eigene Kopie angelegt
    (das Ergebnis ist immer ungebunden); ist der Spender ungebunden, muss
    ``lm_head.weight`` vorhanden sein (sonst ``ValueError``). Alle Arrays sind float32.
    Gelesen wird Tensor für Tensor, damit nie der ganze Spender gleichzeitig als
    float32 im Speicher liegt. ``embeddings=False``: ohne ``embed``/``lm_head`` (wenn
    sie ohnehin per :func:`transplant_vocab` ersetzt werden).
    """
    full = hf_qwen3_config(hf_config)
    keep = list(range(full.n_layers)) if layers is None else [int(i) for i in layers]
    if not keep:
        raise ValueError("Mindestens eine Schicht muss behalten werden")
    if len(set(keep)) != len(keep) or not all(0 <= i < full.n_layers for i in keep):
        raise ValueError(f"Ungültige Schichtauswahl {keep} (Spender hat {full.n_layers} Schichten)")
    cfg = dataclasses.replace(full, n_layers=len(keep))
    nm = _HFNames(tensors)
    own = isinstance(tensors, LazyTensors)  # liefert ohnehin frische Kopien

    def fetch(name, shape):
        a = _get(tensors, name, shape)
        return a if own and a.dtype == np.float32 else np.array(a, dtype=np.float32)

    V, D = cfg.vocab_size, cfg.d_model
    params: Dict[str, np.ndarray] = {}
    lm = nm.lm_head()
    tied = bool(hf_config.get("tie_word_embeddings", False))
    if not tied and lm is None:
        raise ValueError("tie_word_embeddings=false, aber lm_head.weight fehlt im Checkpoint")
    if embeddings:
        params["embed"] = fetch(nm.embed(), (V, D))
        if tied:
            params["lm_head"] = np.ascontiguousarray(params["embed"].T, dtype=np.float32)  # eigene Kopie [D, V]
        else:
            params["lm_head"] = np.ascontiguousarray(_get(tensors, lm, (V, D)).T, dtype=np.float32)
    params["final_norm"] = fetch(nm.norm(), (D,))
    shapes = _layer_shapes(cfg)
    stacks = {k: np.empty((len(keep),) + s, dtype=np.float32) for k, s in shapes.items()}
    for j, i in enumerate(keep):
        for k in _LAYER_NORMS:
            stacks[k][j] = _get(tensors, nm.layer(i, k), shapes[k])
        for k in _LAYER_MATS:
            stacks[k][j] = _get(tensors, nm.layer(i, k), shapes[k][::-1]).T
    for k, v in stacks.items():
        params[f"layers/{k}"] = v
    return cfg, params


def params_to_hf_tensors(cfg: ModelConfig, params: Dict[str, np.ndarray]) -> Dict[str, np.ndarray]:
    """Umkehrung (für Tests): unser Layout -> HF-Namen ([out, in], immer mit lm_head)."""
    out = {"model.embed_tokens.weight": params["embed"], "model.norm.weight": params["final_norm"],
           "lm_head.weight": np.ascontiguousarray((params["lm_head"] if "lm_head" in params else params["embed"].T).T)}
    for i in range(cfg.n_layers):
        for k in _LAYER_NORMS:
            out[f"model.layers.{i}.{_HF_LAYER[k]}.weight"] = params[f"layers/{k}"][i]
        for k in _LAYER_MATS:
            out[f"model.layers.{i}.{_HF_LAYER[k]}.weight"] = np.ascontiguousarray(params[f"layers/{k}"][i].T)
    return out


# ============================================================================ Torch-Hilfen
def to_torch_model(cfg: ModelConfig, params: Dict[str, np.ndarray], consume: bool = False):
    """Baut ein KernModel (float32, CPU, eval) aus unserem Layout, ohne Zufallsinitialisierung.

    Gleiche Namensabbildung wie ``model_torch.jax_to_torch_state``. Mit ``consume=True``
    werden die Arrays nach dem Umwandeln aus ``params`` entfernt (spart den doppelten
    Speicher großer Modelle); ``embed`` wird, wenn möglich, ohne Kopie geteilt.
    """
    import torch
    from .model_torch import KernModel

    t = lambda a: torch.from_numpy(np.ascontiguousarray(a, dtype=np.float32))
    sd = {"embed.weight": t(params["embed"]), "final_norm.weight": t(params["final_norm"])}
    if not cfg.tie_embeddings:
        sd["lm_head.weight"] = t(params["lm_head"].T)
        if consume:
            del params["lm_head"]
    for k in _LAYER_NORMS + _LAYER_MATS:
        arr = params[f"layers/{k}"]
        if arr.shape[0] != cfg.n_layers:
            raise ValueError(f"layers/{k} hat {arr.shape[0]} Schichten, cfg sagt {cfg.n_layers}")
        for i in range(cfg.n_layers):
            sd[f"layers.{i}.{k}.weight"] = t(arr[i] if k in _LAYER_NORMS else arr[i].T)
        if consume and k in _LAYER_MATS:
            del params[f"layers/{k}"]
        del arr
    with torch.device("meta"):
        model = KernModel(cfg)
    model.load_state_dict(sd, strict=True, assign=True)
    return model.eval()


def _block_state_from_params(params: Dict[str, np.ndarray], i: int):
    import torch
    sd = {}
    for k in _LAYER_NORMS:
        sd[f"{k}.weight"] = torch.from_numpy(np.ascontiguousarray(params[f"layers/{k}"][i], dtype=np.float32))
    for k in _LAYER_MATS:
        sd[f"{k}.weight"] = torch.from_numpy(np.ascontiguousarray(params[f"layers/{k}"][i].T, dtype=np.float32))
    return sd


def _as_batches(token_batches: Iterable) -> List[np.ndarray]:
    out = []
    for b in token_batches:
        a = np.asarray(b, dtype=np.int64)
        if a.ndim == 1:
            a = a[None]
        if a.ndim != 2 or a.shape[1] < 2:
            raise ValueError(f"Kalibrier-Batch braucht Form [B, T] mit T >= 2, nicht {a.shape}")
        out.append(a)
    if not out:
        raise ValueError("Keine Kalibrier-Token")
    return out


def _layer_stats(cfg: ModelConfig, embed: np.ndarray, block_state: Callable[[int], Dict],
                 token_batches: Iterable, block_sizes: Sequence[int] = (), max_rows: int = 8192,
                 verbose: bool = False) -> Tuple[List[float], Dict[int, List[float]]]:
    """Ein Durchlauf über alle Schichten: BI je Schicht und Winkelabstände für Blöcke.

    h_l = Residualstrom vor Schicht l (h_0 = Embeddings, h_L = nach der letzten Schicht).
    BI_l = 1 - mittlere cos(h_l, h_{l+1}) über alle Token. Für jede Blockgröße n:
    dist_n[l] = mittleres arccos(cos(h_l, h_{l+n})) / pi (l = 0 .. L-n), gemessen an
    höchstens ``max_rows`` gleichmäßig verteilten Token-Positionen (spart Speicher).
    """
    import torch
    import torch.nn.functional as F
    from .model_torch import Block, rope_cos_sin

    batches = _as_batches(token_batches)
    vmax = max(int(b.max()) for b in batches)
    if vmax >= embed.shape[0] or min(int(b.min()) for b in batches) < 0:
        raise ValueError(f"Token-ID außerhalb des Vokabulars ({vmax} >= {embed.shape[0]})")
    sizes = sorted({int(n) for n in block_sizes if 0 < int(n) <= cfg.n_layers})
    total = sum(b.size for b in batches)
    stride = max(1, -(-total // max(1, max_rows)))
    bi: List[float] = []
    dists: Dict[int, List[float]] = {n: [] for n in sizes}
    snaps: List = []  # (l, Stichprobe von h_l) für die letzten max(sizes)+1 Grenzen

    def snap(xs):
        return torch.cat([x.reshape(-1, x.shape[-1])[::stride] for x in xs])

    def record(l, xs):
        if not sizes:
            return
        snaps.append((l, snap(xs)))
        del snaps[:-(sizes[-1] + 1)]
        cur = snaps[-1][1]
        for n in sizes:
            if l - n >= 0:
                prev = next(h for k, h in snaps if k == l - n)
                c = F.cosine_similarity(prev, cur, dim=-1, eps=1e-8).clamp(-1.0, 1.0)
                dists[n].append(float(torch.arccos(c).double().mean()) / math.pi)

    with torch.no_grad():
        xs = [torch.from_numpy(np.ascontiguousarray(embed[b], dtype=np.float32)) for b in batches]
        record(0, xs)
        ropes: Dict[int, Tuple] = {}
        t0 = time.time()
        for i in range(cfg.n_layers):
            with torch.device("meta"):
                blk = Block(cfg)
            blk.load_state_dict(block_state(i), strict=True, assign=True)
            blk.eval()
            s, n = 0.0, 0
            for j, x in enumerate(xs):
                T = x.shape[1]
                if T not in ropes:
                    ropes[T] = rope_cos_sin(T, cfg.head_dim, cfg.rope_theta, 0, x.device)
                cos, sin = ropes[T]
                y, _ = blk(x, cos, sin)
                c = F.cosine_similarity(x, y, dim=-1, eps=1e-8)
                s += float(c.double().sum())
                n += c.numel()
                xs[j] = y
            bi.append(1.0 - s / n)
            del blk
            record(i + 1, xs)
            _log(f"  Schicht {i:2d}: BI={bi[-1]:.4f} ({time.time() - t0:.0f} s)", verbose)
    return bi, dists


def _hf_block_state(hf_config: Dict, tensors: Mapping):
    import torch
    cfg = hf_qwen3_config(hf_config)
    nm = _HFNames(tensors)
    shapes = _layer_shapes(cfg)

    def state(i):
        sd = {}
        for k in _LAYER_NORMS:
            sd[f"{k}.weight"] = torch.from_numpy(_get(tensors, nm.layer(i, k), shapes[k]))
        for k in _LAYER_MATS:  # HF-Layout [out, in] = torch-Layout
            sd[f"{k}.weight"] = torch.from_numpy(np.ascontiguousarray(_get(tensors, nm.layer(i, k), shapes[k][::-1])))
        return sd

    return cfg, tensors[nm.embed()], state


def block_influence(cfg: ModelConfig, params: Dict[str, np.ndarray], token_batches: Iterable,
                    verbose: bool = False) -> List[float]:
    """Block Influence (ShortGPT) je Schicht, berechnet mit den torch-Bausteinen (float32).

    BI_i = 1 - mittlere Kosinus-Ähnlichkeit (über alle Token aller Batches) zwischen
    Residualstrom vor und nach Schicht i. ``token_batches``: Folge von [B, T]- oder
    [T]-Token-Arrays (Spender-Vokabular). Es liegt immer nur eine Schicht als torch-Modul
    im Speicher.
    """
    return layer_stats(cfg, params, token_batches, verbose=verbose)[0]


def block_influence_hf(hf_config: Dict, tensors: Mapping, token_batches: Iterable,
                       verbose: bool = False) -> List[float]:
    """Wie :func:`block_influence`, liest aber direkt aus dem HF-Checkpoint (Schicht für
    Schicht, ohne den ganzen Spender umzuwandeln – für große Spender)."""
    return layer_stats_hf(hf_config, tensors, token_batches, verbose=verbose)[0]


def layer_stats(cfg: ModelConfig, params: Dict[str, np.ndarray], token_batches: Iterable,
                block_sizes: Sequence[int] = (), max_rows: int = 8192, verbose: bool = False
                ) -> Tuple[List[float], Dict[int, List[float]]]:
    """BI je Schicht und Winkelabstände ``{n: [d(h_l, h_{l+n}) für l = 0..L-n]}`` in einem
    Durchlauf (für :func:`choose_layers` bzw. :func:`choose_block`)."""
    return _layer_stats(cfg, params["embed"], lambda i: _block_state_from_params(params, i), token_batches,
                        block_sizes, max_rows, verbose)


def layer_stats_hf(hf_config: Dict, tensors: Mapping, token_batches: Iterable, block_sizes: Sequence[int] = (),
                   max_rows: int = 8192, verbose: bool = False) -> Tuple[List[float], Dict[int, List[float]]]:
    """Wie :func:`layer_stats`, direkt aus dem HF-Checkpoint (Schicht für Schicht)."""
    cfg, embed, state = _hf_block_state(hf_config, tensors)
    return _layer_stats(cfg, embed, state, token_batches, block_sizes, max_rows, verbose)


def choose_layers(bi: Sequence[float], n_keep: int) -> List[int]:
    """Behält die ``n_keep`` Schichten mit der höchsten Block Influence; erste und letzte
    Schicht werden immer behalten. Ergebnis aufsteigend sortiert."""
    L = len(bi)
    n_keep = int(n_keep)
    if L == 0:
        raise ValueError("Leere BI-Liste")
    if n_keep >= L:
        return list(range(L))
    if n_keep < min(2, L):
        raise ValueError(f"Mindestens 2 Schichten behalten (erste und letzte), nicht {n_keep}")
    middle = sorted(range(1, L - 1), key=lambda i: (-float(bi[i]), i))[:n_keep - 2]
    return sorted([0, L - 1] + middle)


def choose_block(dist: Sequence[float], n_layers: int, n_remove: int) -> List[int]:
    """Entfernt einen zusammenhängenden Block von ``n_remove`` Schichten: den, dessen Ein- und
    Ausgabe (h_l, h_{l+n}) den kleinsten Winkelabstand haben (Winkelabstand-Verfahren zum Entfernen von
    Schichtblöcken, 2024).
    Erste und letzte Schicht bleiben immer. Gibt die behaltenen Schichten zurück."""
    L, n = int(n_layers), int(n_remove)
    if n <= 0:
        return list(range(L))
    if n > L - 2:
        raise ValueError(f"Höchstens {L - 2} Schichten entfernbar (erste und letzte bleiben), nicht {n}")
    if len(dist) != L - n + 1:
        raise ValueError(f"Winkelabstände: {len(dist)} Werte, erwartet {L - n + 1} für Blockgröße {n}")
    start = min(range(1, L - n), key=lambda l: (float(dist[l]), l))
    return [i for i in range(L) if not start <= i < start + n]


def parse_keep(keep: Union[str, int, float], n_layers: int) -> int:
    """'auto' = 75 % der Schichten (gerundet), ganze Zahl = Anzahl, 0 < x < 1 = Anteil."""
    s = str(keep).strip().lower()
    if s == "auto":
        n = int(round(0.75 * n_layers))
    elif re.fullmatch(r"\d+", s):
        n = int(s)
    else:
        try:
            frac = float(s.replace(",", "."))
        except ValueError:
            raise ValueError(f"--keep: erwartet Zahl, Anteil oder 'auto', nicht {keep!r}") from None
        if not 0 < frac < 1:
            raise ValueError(f"--keep: Anteil muss zwischen 0 und 1 liegen, nicht {keep!r}")
        n = int(round(frac * n_layers))
    return max(2, min(n_layers, n)) if n_layers >= 2 else n_layers


# ============================================================================ Spender-Tokenizer
class _SimpleBPE:
    """Eingebauter Byte-Level-BPE (Rückfall, falls die Bibliothek ``tokenizers`` fehlt)."""

    def __init__(self, vocab: Dict[str, int], merges: Sequence, ignore_merges: bool = False):
        self.vocab = vocab
        self.ignore_merges = ignore_merges
        self.ranks: Dict[Tuple[str, str], int] = {}
        for r, m in enumerate(merges):
            a, b = m.split(" ", 1) if isinstance(m, str) else m
            self.ranks.setdefault((a, b), r)
        self._cache: Dict[str, List[int]] = {}

    def tokenize(self, s: str) -> List[int]:
        if s in self._cache:
            return self._cache[s]
        if self.ignore_merges and s in self.vocab:
            return [self.vocab[s]]
        parts = list(s)
        inf = float("inf")
        while len(parts) > 1:
            r, i = min((self.ranks.get((parts[i], parts[i + 1]), inf), i) for i in range(len(parts) - 1))
            if r == inf:
                break
            a, b = parts[i], parts[i + 1]
            merged, k = [], 0
            while k < len(parts):
                if k < len(parts) - 1 and parts[k] == a and parts[k + 1] == b:
                    merged.append(a + b)
                    k += 2
                else:
                    merged.append(parts[k])
                    k += 1
            parts = merged
        ids = [self.vocab[p] for p in parts if p in self.vocab]
        if len(self._cache) < 1_000_000:
            self._cache[s] = ids
        return ids


class DonorTokenizer:
    """Spender-Tokenizer aus einer HF-``tokenizer.json`` (Byte-Level-BPE wie Qwen/GPT-2).

    ``tokenize_bytes(b)`` zerlegt beliebige Bytes nur mit dem BPE-Modell (ohne
    Pre-Tokenizer) – genau das braucht die Transplantation, denn unsere Token sind
    schon Stücke desselben qwen2-Regex. ``encode(text)`` ist die volle Tokenisierung
    (für Kalibrier- und Auswertungstexte). Zeichenketten von Sondertoken (z. B.
    ``<|endoftext|>`` in Quelltext) werden dabei in *beiden* Backends als normaler
    Text kodiert – wie bei unserem Tokenizer, der Sondertoken nie aus Text erzeugt.
    """

    def __init__(self, path: str, use_library: bool = True):
        with open(path, encoding="utf-8") as f:
            d = json.load(f)
        model = d.get("model") or {}
        if model.get("type") != "BPE":
            raise ValueError(f"Spender-Tokenizer ist kein BPE ({model.get('type')!r})")
        self.vocab: Dict[str, int] = model["vocab"]
        self.added: Dict[str, int] = {t["content"]: int(t["id"]) for t in d.get("added_tokens", [])}
        self.id_to_str: Dict[int, str] = {v: k for k, v in self.vocab.items()}
        self.id_to_str.update({v: k for k, v in self.added.items()})
        self.n_tokens = max(self.id_to_str) + 1  # Zeilen ab hier sind Füllzeilen der Embedding-Matrix
        self.b2u = bytes_to_unicode()
        self.u2b = {v: k for k, v in self.b2u.items()}
        self.normalizer = (d.get("normalizer") or {}).get("type")
        missing = [b for b in range(256) if self.b2u[b] not in self.vocab]
        if missing:
            raise ValueError(f"Spender-Vokabular ist nicht Byte-Level (es fehlen {len(missing)} Byte-Token)")
        self.byte_ids = [self.vocab[self.b2u[b]] for b in range(256)]
        self._lib = None
        if use_library:
            try:
                from tokenizers import Tokenizer as _HFTokenizer
                # Ohne added_tokens: Sondertoken-Text wird wie im eingebauten BPE normal zerlegt.
                self._lib = _HFTokenizer.from_str(json.dumps(dict(d, added_tokens=[]), ensure_ascii=False))
            except Exception:  # Bibliothek fehlt oder kann die Datei nicht lesen
                self._lib = None
        self._bpe = _SimpleBPE(self.vocab, model.get("merges") or [], bool(model.get("ignore_merges")))
        import regex as _re
        self._pre = _re.compile(PATTERN)

    @property
    def backend(self) -> str:
        return "tokenizers" if self._lib is not None else "eingebaut"

    def to_unicode(self, b: bytes) -> str:
        return "".join(self.b2u[x] for x in b)

    def tokenize_unicode(self, s: str) -> List[int]:
        if not s:
            return []
        if self._lib is not None:
            return [t.id for t in self._lib.model.tokenize(s)]
        return self._bpe.tokenize(s)

    def tokenize_bytes(self, b: bytes) -> List[int]:
        return self.tokenize_unicode(self.to_unicode(b))

    def encode(self, text: str) -> List[int]:
        if self._lib is not None:
            return self._lib.encode(text, add_special_tokens=False).ids
        if self.normalizer == "NFC":
            text = unicodedata.normalize("NFC", text)
        out: List[int] = []
        for piece in self._pre.findall(text):
            out += self._bpe.tokenize(self.to_unicode(piece.encode("utf-8")))
        return out

    def token_bytes(self, i: int) -> bytes:
        s = self.id_to_str[int(i)]
        if self.added.get(s) == int(i):  # Sondertoken: Text selbst
            return s.encode("utf-8")
        return bytes(self.u2b[c] for c in s)

    def decode(self, ids: Iterable[int]) -> str:
        return b"".join(self.token_bytes(i) for i in ids).decode("utf-8", errors="replace")


# ============================================================================ Transplantation
def _readable(b: bytes) -> str:
    return b.decode("utf-8", errors="backslashreplace")


def untrained_rows(E: np.ndarray, n_tokens: int, regular: Optional[Sequence[int]] = None,
                   cos_threshold: float = 0.999, quantile: float = 0.01, chunk: int = 16384) -> np.ndarray:
    """Erkennt untrainierte Embedding-Zeilen eines Spenders; Maske der Länge ``len(E)`` (True = untrainiert).

    Zeilen ab ``n_tokens`` (Länge des Spender-Tokenizers) sind Füllzeilen, die nie als
    Eingabe vorkamen; sie gelten immer als untrainiert. Eine Zeile < ``n_tokens`` gilt
    als untrainiert, wenn

    * ihr Kosinus zu einer Füllzeile größer als ``cos_threshold`` ist (Qwen3-*-Base:
      alle Sondertoken außer ``<|endoftext|>`` sind praktisch gleich den Füllzeilen,
      Norm ~0,35 statt ~1), oder
    * ihre Norm unter dem ``quantile``-Quantil der regulären Zeilen liegt *und* unter
      der halben Mediannorm. Der zweite Teil verhindert, dass ein Modell ganz ohne
      untrainierte Zeilen trotzdem 1 % seiner Token als untrainiert einstuft.
    """
    V = E.shape[0]
    n_tokens = max(0, min(int(n_tokens), V))
    reg = np.arange(n_tokens) if regular is None else np.asarray(regular, dtype=np.int64)
    norms = np.empty(V, np.float64)
    for s in range(0, V, chunk):
        norms[s:s + chunk] = np.linalg.norm(np.asarray(E[s:s + chunk], dtype=np.float64), axis=1)
    mask = np.zeros(V, bool)
    mask[n_tokens:] = True
    mask[:n_tokens] |= ~np.isfinite(norms[:n_tokens])
    reg_n = norms[reg[reg < n_tokens]]
    reg_n = reg_n[np.isfinite(reg_n)]
    if len(reg_n):
        thr = min(float(np.quantile(reg_n, quantile)), 0.5 * float(np.median(reg_n)))
        mask[:n_tokens] |= norms[:n_tokens] < thr
    fn = norms[n_tokens:]
    good = np.isfinite(fn) & (fn > 0)
    if good.any():
        F = np.asarray(E[n_tokens:], dtype=np.float32)[good] / fn[good, None].astype(np.float32)
        for s in range(0, n_tokens, chunk):
            e = min(s + chunk, n_tokens)
            c = (np.asarray(E[s:e], dtype=np.float32) @ F.T).max(1) / np.maximum(norms[s:e], 1e-30)
            mask[s:e] |= c > cos_threshold
    return mask


def omp_sparse_codes(dictionary: np.ndarray, targets: np.ndarray, k: int = 64, candidates: int = 1024,
                     batch: int = 256, tol: float = 1e-5, gram_max_gb: float = 8.0, verbose: bool = False
                     ) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Orthogonal Matching Pursuit, gebatcht (torch, CPU): ``y ≈ Σ_s coef_s · dictionary[idx_s]``.

    Für jede Zeile y von ``targets`` [T, d] werden gierig bis zu ``k`` Atome (Zeilen von
    ``dictionary`` [N, d]) gewählt – jeweils das mit der größten |Kosinus-Korrelation| zum
    Rest –, und nach jedem Schritt sind die Koeffizienten aller gewählten Atome die Lösung
    der kleinsten Quadrate (der Rest steht senkrecht auf allen gewählten Atomen).

    Numerik: gerechnet wird mit Korrelationen statt mit Vektoren – Gram-Matrix der
    normierten Atome (einmal, float32) und eine Schritt für Schritt erweiterte
    Cholesky-Zerlegung (Gram-Schmidt im Raum der Korrelationen; Faktor und Projektionen
    in float64, die großen Korrelations-Arrays in float32). Der Rest wird am Ende
    direkt (float64) nachgerechnet. Liegt das beste Atom (fast) im
    Spann der schon gewählten (Restnorm² < 1e-6, mit float16-Gram-Matrix 1e-3), wird es übersprungen; ist die
    Korrelation des Rests kleiner als ``tol``·|y|, endet die Suche für dieses Ziel (dann
    weniger als k Atome). ``candidates``: Vorauswahl je Ziel – nur die ``candidates`` Atome
    mit dem größten |Kosinus| zu y kommen in Frage (0 = alle). Die Gram-Matrix (N² Werte)
    wird in float32 gehalten, wenn sie in ``gram_max_gb`` passt, sonst in float16 (halber
    Speicher; die Auswahl ist dann minimal ungenauer), sonst werden ihre Spalten in jedem
    Schritt neu berechnet (langsam). Zum Schluss werden die Koeffizienten für die gewählten
    Atome immer exakt (float64) per kleinsten Quadraten bestimmt.

    Gibt ``(idx, coef, rest)`` zurück: ``idx`` [T, k] int64 (-1 = unbenutzt), ``coef``
    [T, k] float32 für die *rohen* Atome, ``rest`` [T] float32 = |y - Σ| / |y| (1 für y = 0,
    inf bei nicht endlicher Eingabe oder Lösung).
    """
    import torch
    A = np.ascontiguousarray(dictionary, dtype=np.float32)
    Y = np.ascontiguousarray(targets, dtype=np.float32)
    if A.ndim != 2 or Y.ndim != 2 or (len(Y) and Y.shape[1] != A.shape[1]):
        raise ValueError(f"Formen passen nicht: Wörterbuch {A.shape}, Ziele {Y.shape}")
    N, d = A.shape
    T = Y.shape[0]
    k = int(max(0, min(int(k), N)))
    idx_out = np.full((T, k), -1, np.int64)
    coef_out = np.zeros((T, k), np.float32)
    rest_out = np.ones(T, np.float32)
    if T == 0 or k == 0:
        return idx_out, coef_out, rest_out
    t_start = time.time()
    At = torch.from_numpy(A)
    an = At.double().norm(dim=1)
    usable = torch.isfinite(an) & (an > 0)
    An = torch.where(usable[:, None], At / an.clamp_min(1e-30).float()[:, None], torch.zeros((), dtype=torch.float32))
    C = N if candidates <= 0 or max(int(candidates), k) >= N else max(int(candidates), k)
    G = None
    g_dtype = torch.float32 if N * N * 4 <= gram_max_gb * 1e9 else (
        torch.float16 if N * N * 2 <= gram_max_gb * 1e9 else None)  # float16: halber Speicher (Kosinus in [-1, 1])
    if g_dtype is not None:
        G = torch.empty(N, N, dtype=g_dtype)
        for s in range(0, N, 2048):
            G[s:s + 2048] = An[s:s + 2048] @ An.T
    d2_min = 1e-6 if g_dtype in (None, torch.float32) else 1e-3  # Rundung der Gram-Matrix berücksichtigen
    f32, f64 = torch.float32, torch.float64
    for t0 in range(0, T, batch):
        y = torch.from_numpy(Y[t0:t0 + batch])
        Bn = y.shape[0]
        ar = torch.arange(Bn)
        finite = torch.isfinite(y).all(1)
        y = torch.where(finite[:, None], y, torch.zeros((), dtype=f32))
        yn = y.double().norm(dim=1)
        c0 = y @ An.T  # [Bn, N] Korrelationen <â, y>
        if C < N:
            cand = c0.abs().topk(C, dim=1, sorted=False).indices.sort(1).values  # sortiert: schnellerer Zugriff auf G
            c0c = c0.gather(1, cand)
        else:
            cand = None
            c0c = c0
        del c0
        Ac = An[cand] if (G is None and cand is not None) else None  # nur ohne Gram-Matrix
        corr = c0c.clone()  # Korrelationen des Rests mit den Kandidaten (float32)
        U = torch.zeros(Bn, k, C, dtype=f32)  # U[b, j, c] = <â_c, u_j>, u_j orthonormal
        L = torch.zeros(Bn, k, k, dtype=f64)  # Cholesky-Faktor der Gram-Matrix der Auswahl
        z = torch.zeros(Bn, k, dtype=f64)  # z_j = <u_j, y>
        pos = torch.full((Bn, k), -1, dtype=torch.long)
        taken = torch.zeros(Bn, C, dtype=torch.bool)
        active = finite & (yn > 0)
        for s in range(k):
            sc = corr.abs().masked_fill_(taken, -1.0)
            p = sc.argmax(1)
            best = sc[ar, p].double()
            atom = cand[ar, p] if cand is not None else p
            if G is not None:
                g = (torch.take(G, cand + atom[:, None] * N) if cand is not None else G[atom]).float()  # [Bn, C]
            elif Ac is not None:
                g = torch.bmm(Ac, An[atom][:, :, None])[..., 0]
            else:
                g = An[atom] @ An.T
            w = U[ar, :s, p].double()  # <â_neu, u_j>, [Bn, s]
            d2 = g[ar, p].double() - (w * w).sum(1)
            active = active & (best > tol * yn)  # Rest (fast) null: fertig
            ok = active & (d2 > d2_min)  # sonst liegt das Atom (fast) im Spann der gewählten
            dd = torch.sqrt(d2.clamp_min(1e-30))
            okf = ok.double()
            col = torch.baddbmm(g[:, None, :], w.float()[:, None, :], U[:, :s, :], alpha=-1.0)[:, 0] if s else g
            U[:, s, :] = col * (okf / dd).float()[:, None]
            z[:, s] = (c0c[ar, p].double() - (w * z[:, :s]).sum(1)) / dd * okf
            if s:
                L[:, s, :s] = w * okf[:, None]
            L[:, s, s] = torch.where(ok, dd, torch.ones_like(dd))
            corr.sub_(U[:, s, :] * z[:, s:s + 1].float())
            pos[:, s] = torch.where(ok, p, torch.full_like(p, -1))
            taken[ar, p] = True
        gamma = torch.linalg.solve_triangular(L.transpose(1, 2), z[:, :, None], upper=True)[..., 0]  # normierte Atome
        used = pos >= 0
        gidx = torch.where(used, cand.gather(1, pos.clamp_min(0)) if cand is not None else pos.clamp_min(0),
                           torch.zeros_like(pos))
        gamma = torch.where(used, gamma, torch.zeros_like(gamma))
        # Zum Schluss exakte kleinste Quadrate für die gewählten Atome (float64, Gram-Matrix der Auswahl
        # direkt aus den Vektoren): unabhängig von Rundungsfehlern der großen Gram-Matrix.
        S = An[gidx].double() * used[:, :, None]  # [Bn, k, d], unbenutzte Plätze = 0
        GS = torch.bmm(S, S.transpose(1, 2)) + torch.diag_embed((~used).double())
        Lc, info = torch.linalg.cholesky_ex(GS)
        refit = torch.cholesky_solve(torch.bmm(S, y.double()[:, :, None]), Lc)[..., 0]
        fine = (info == 0) & torch.isfinite(refit).all(1)
        gamma = torch.where(fine[:, None], refit * used, gamma)
        approx = torch.bmm(gamma[:, None, :], S)[:, 0]
        rest = (y.double() - approx).norm(dim=1) / yn.clamp_min(1e-30)
        rest = torch.where(yn > 0, rest, torch.ones_like(rest))
        bad = ~finite | ~torch.isfinite(gamma).all(1) | ~torch.isfinite(rest)
        coef = gamma / an[gidx].clamp_min(1e-30)
        coef = torch.where(bad[:, None], torch.zeros_like(coef), coef)
        gidx = torch.where(used & ~bad[:, None], gidx, torch.full_like(gidx, -1))
        rest = torch.where(bad, torch.full_like(rest, float("inf")), rest)
        idx_out[t0:t0 + Bn] = gidx.numpy()
        coef_out[t0:t0 + Bn] = coef.float().numpy()
        rest_out[t0:t0 + Bn] = rest.float().numpy()
        if verbose and (t0 // batch) % 16 == 15:
            _log(f"  OMP: {t0 + Bn}/{T} Ziele ({time.time() - t_start:.0f} s)", verbose)
    return idx_out, coef_out, rest_out


def _helper_trained(E_h: np.ndarray, n_regular: int, ratio: float = 0.25) -> np.ndarray:
    """Zeilen des Hilfsmodells, die offenbar trainiert wurden (Norm >= ratio · Mediannorm der
    regulären Zeilen). Nie gesehene Token behalten ihre kleine Startnorm (d16: ~0,64 statt ~5,9)."""
    n = np.linalg.norm(np.asarray(E_h, dtype=np.float64), axis=1)
    med = float(np.median(n[:n_regular])) if n_regular else 0.0
    return np.isfinite(n) & (n >= ratio * med) & (n > 0)


def _resolve_dir(path: str) -> str:
    """Ordner, auch per Muster (z. B. ``/kaggle/input/**/kern-pretrain-2/out/model``)."""
    if any(ch in path for ch in "*?["):
        hits = sorted(p for p in glob.glob(path, recursive=True)
                      if os.path.exists(os.path.join(p, "config.json")))
        if not hits:
            raise FileNotFoundError(f"Kein Modellordner passt zu {path!r}")
        if len(hits) > 1:
            _log(f"Mehrere Treffer für {path!r}, nehme {hits[0]}")
        return hits[0]
    return path


def load_helper(model_dir: str, our_tokenizer: Union[Tokenizer, str]) -> Tuple[np.ndarray, Optional[np.ndarray], Dict]:
    """Lädt Embeddings (und, falls ungebunden, den LM-Kopf) eines eigenen Modells als
    OMP-Hilfsraum. Das Modell muss *unseren* Tokenizer haben (wird geprüft).
    Gibt ``(embed [V, d], lm_head [d, V] oder None, info)`` zurück."""
    model_dir = _resolve_dir(model_dir)
    tok = Tokenizer.load(our_tokenizer) if isinstance(our_tokenizer, str) else our_tokenizer
    with open(os.path.join(model_dir, "config.json"), encoding="utf-8") as f:
        hcfg = ModelConfig.from_dict(json.load(f))
    tok_path = os.path.join(model_dir, "tokenizer.json")
    if not os.path.exists(tok_path):
        raise FileNotFoundError(f"Hilfsmodell {model_dir} ohne tokenizer.json – kann nicht prüfen, ob es "
                                f"unseren Tokenizer benutzt")
    htok = Tokenizer.load(tok_path)
    if htok.token_strings() != tok.token_strings() or htok.pattern != tok.pattern:
        raise ValueError(f"Hilfsmodell {model_dir} benutzt einen anderen Tokenizer als wir")
    if hcfg.vocab_size != tok.vocab_size:
        raise ValueError(f"Hilfsmodell: vocab_size {hcfg.vocab_size}, unser Tokenizer {tok.vocab_size}")
    z = np.load(os.path.join(model_dir, "params.npz"))
    E_h = _to_f32(z["embed"])  # auch bfloat16 (in der npz als '|V2')
    H_h = None
    if not hcfg.tie_embeddings and "lm_head" in z.files:
        H_h = _to_f32(z["lm_head"])
    if E_h.shape != (tok.vocab_size, hcfg.d_model) or (H_h is not None and H_h.shape != (hcfg.d_model, tok.vocab_size)):
        raise ValueError(f"Hilfsmodell: unerwartete Formen embed {E_h.shape}, "
                         f"lm_head {None if H_h is None else H_h.shape}")
    info = {"ordner": model_dir, "d_model": hcfg.d_model, "n_layers": hcfg.n_layers,
            "kopf": "eigene Spalten" if H_h is not None else "gebunden (Embeddings)"}
    return E_h, H_h, info


def _noise(name: str, dim: int, scale: float) -> np.ndarray:
    """Kleine deterministische Störung (Seed aus dem Namen), Norm = ``scale``."""
    if scale <= 0:
        return np.zeros(dim, np.float32)
    v = np.random.default_rng(zlib.crc32(name.encode("utf-8"))).standard_normal(dim)
    return (v * (scale / max(np.linalg.norm(v), 1e-30))).astype(np.float32)


def _quantiles(x: np.ndarray) -> Dict[str, float]:
    x = np.asarray(x, dtype=np.float64)
    x = x[np.isfinite(x)]
    if not len(x):
        return {}
    q = np.quantile(x, [0.5, 0.9, 0.99])
    return {"mittel": round(float(x.mean()), 4), "median": round(float(q[0]), 4), "p90": round(float(q[1]), 4),
            "p99": round(float(q[2]), 4), "max": round(float(x.max()), 4)}


# Arten je Token (Statistik): exakt kopiert, aus BPE-Teilen gemittelt, OMP, Rückfälle, Sondertoken
_GENERIC = ("rueckfall", "mittel", "sonder_text", "sonder_mittel")  # bekommen eine Störung


def transplant_vocab(params: Dict[str, np.ndarray], cfg: ModelConfig, donor_tokenizer_json_path: str,
                     our_tokenizer: Union[Tokenizer, str], head_mode: str = "mean",
                     special_map: Optional[Dict[str, str]] = None, n_examples: int = 40, method: str = "mean",
                     helper: Optional[Tuple[np.ndarray, Optional[np.ndarray]]] = None, k: int = 64,
                     omp_candidates: int = 1024, omp_max_rest: float = 0.95, omp_max_l1: float = 50.0,
                     omp_center: bool = True, omp_gram_gb: float = 8.0,
                     special_noise: float = 0.05, detect_untrained: bool = True, verbose: bool = False
                     ) -> Tuple[Dict[str, np.ndarray], ModelConfig, Dict]:
    """Überträgt Embeddings und LM-Kopf des Spenders auf unser Vokabular.

    Für jedes unserer regulären Token werden die Bytes in die GPT-2-Unicode-Form
    umgesetzt. Exakter Treffer im Spender-Vokabular mit *trainierter* Spender-Zeile
    (:func:`untrained_rows`) -> Zeile (bzw. Kopf-Spalte) wird kopiert. Sonst:

    * ``method="mean"``: die Bytes werden mit dem Spender-BPE zerlegt und die
      Embeddings der (trainierten) Teile gemittelt; ohne brauchbare Teile die
      trainierten Byte-Token der Bytes, sonst das Mittel aller trainierten Zeilen
      (beides plus Störung). ``head_mode="first"`` nimmt für den LM-Kopf statt des
      Mittels die Spalte des ersten Teils.
    * ``method="omp"`` mit ``helper=(helper_embed [V, d_h], helper_head [d_h, V] oder
      None)`` aus einem Modell mit *unserem* Tokenizer: gemeinsame Token = exakte
      Treffer mit trainierter Spender- und Hilfszeile. Jedes übrige Token t wird im
      Hilfsraum per OMP mit ``k`` gemeinsamen Token dargestellt,
      ``e_h(t) - μ_h ≈ Σ α_i (e_h(s_i) - μ_h)`` (:func:`omp_sparse_codes`, Vorauswahl
      ``omp_candidates`` per Kosinus; μ = Mittel über die gemeinsamen Token, mit
      ``omp_center=False`` ohne), und bekommt ``μ_s + Σ α_i (e_spender(s_i) - μ_s)``. Der Kopf
      ebenso mit den Kopf-Spalten des Hilfsmodells (gebundenes Hilfsmodell: dieselben
      α). Rückfall auf ``mean`` für ein Token, wenn seine Hilfszeile untrainiert ist,
      die Lösung nicht endlich ist, der relative Rest > ``omp_max_rest`` liegt oder die
      Koeffizienten schlecht konditioniert sind (Σ|α_i|·|e_h(s_i)| > ``omp_max_l1``·|e_h(t)|).

    Sondertoken: Abbildung :data:`DONOR_SPECIAL_MAP`. Trainierte Spender-Zeile ->
    kopiert. Untrainiert (Qwen3-*-Base: alle außer ``<|endoftext|>``) oder im Spender
    nicht vorhanden -> Mittel der BPE-Zerlegung des Spender-Token-Texts (als normaler
    Text kodiert) plus eine deterministische Störung je Token (Norm
    ``special_noise`` · Mediannorm, getrennt für Embedding und Kopf), damit keine zwei
    Sondertoken gleich sind. Nicht abgebildete Sondertoken (``<|pad|>``,
    ``<|reserved_i|>``) bekommen das Mittel der trainierten regulären Zeilen plus Störung.

    Gibt ``(params_neu, cfg_neu, statistik)`` zurück. ``params_neu`` enthält neue
    ``embed`` [V, D] und ``lm_head`` [D, V] (getrennte Kopien = ungebunden); die
    Schicht-Arrays werden nicht kopiert, sondern geteilt.
    """
    if head_mode not in ("mean", "first"):
        raise ValueError(f"head_mode muss 'mean' oder 'first' sein, nicht {head_mode!r}")
    if method not in ("mean", "omp"):
        raise ValueError(f"method muss 'mean' oder 'omp' sein, nicht {method!r}")
    if method == "omp" and helper is None:
        raise ValueError("method='omp' braucht ein Hilfsmodell (helper=(embed, lm_head))")
    tok = Tokenizer.load(our_tokenizer) if isinstance(our_tokenizer, str) else our_tokenizer
    donor = DonorTokenizer(donor_tokenizer_json_path)
    smap = dict(DONOR_SPECIAL_MAP if special_map is None else special_map)
    E = params["embed"]  # [Vd, D]
    H = params["lm_head"] if "lm_head" in params else E.T  # [D, Vd]
    Vd, D = E.shape
    if H.shape != (D, Vd):
        raise ValueError(f"lm_head hat Form {H.shape}, erwartet {(D, Vd)}")
    V = tok.vocab_size
    t0 = time.time()

    regular = np.array(sorted(i for i in donor.vocab.values() if i < Vd), dtype=np.int64)
    if detect_untrained:
        untrained = untrained_rows(E, donor.n_tokens, regular)
    else:
        untrained = np.zeros(Vd, bool)
    trained = ~untrained
    ok_id = lambda j: j is not None and 0 <= j < Vd and trained[j]

    # Abbildung: unser Token -> (Art, Liste von Spender-IDs)
    plan: List[Tuple[str, List[int]]] = []
    hist: Counter = Counter()
    examples = []
    exact_untrained = []
    for i in range(tok.n_regular):
        b = tok.id_to_bytes[i]
        j = donor.vocab.get(donor.to_unicode(b))
        if j is not None and j < Vd:
            if trained[j]:
                plan.append(("exakt", [j]))
                continue
            exact_untrained.append(_readable(b))
        ids = [x for x in donor.tokenize_bytes(b) if ok_id(x)]
        if not ids:
            ids = [donor.byte_ids[x] for x in b if ok_id(donor.byte_ids[x])]
            plan.append(("rueckfall", ids) if ids else ("mittel", []))
            continue
        plan.append(("gemittelt", ids))
        hist[len(ids)] += 1
        if len(examples) < n_examples and len(b) >= 4:
            examples.append({"token": _readable(b), "teile": [_readable(donor.token_bytes(x)) for x in ids]})
    special_info = {}
    for name in tok.special_tokens:
        target = smap.get(name)
        j = donor.added.get(target) if target else None
        if j is None and target:
            j = donor.vocab.get(target)
        if ok_id(j):
            plan.append(("sonder", [j]))
            special_info[name] = target
        elif target:
            ids = [x for x in donor.encode(target) if ok_id(x)]
            plan.append(("sonder_text", ids) if ids else ("sonder_mittel", []))
            why = "untrainiert" if j is not None and 0 <= j < Vd else "fehlt im Spender"
            special_info[name] = (f"{target} {why} -> Mittel von "
                                  f"{'+'.join(_readable(donor.token_bytes(x)) for x in ids) or 'allen'} + Störung")
        else:
            plan.append(("sonder_mittel", []))
            special_info[name] = "Mittel aller trainierten Spender-Zeilen + Störung"

    # Nur die benötigten Kopf-Spalten als zusammenhängende Zeilen holen (spart Speicher).
    used = sorted({j for _, ids in plan for j in ids})
    pos = {j: r for r, j in enumerate(used)}
    HT = np.ascontiguousarray(H[:, used].T, dtype=np.float32)  # [n_used, D]
    reg_tr = regular[trained[regular]]  # trainierte reguläre Zeilen
    if not len(reg_tr):
        raise ValueError("Spender hat keine trainierten regulären Embedding-Zeilen")
    acc_E, acc_H = np.zeros(D, np.float64), np.zeros(D, np.float64)
    for s in range(0, len(reg_tr), 16384):  # stückweise: keine Kopie aller Zeilen (4B: 2 × 1,5 GB)
        part = reg_tr[s:s + 16384]
        acc_E += E[part].sum(0, dtype=np.float64)
        acc_H += H[:, part].sum(1, dtype=np.float64)
    mean_E = (acc_E / len(reg_tr)).astype(np.float32)
    mean_H = (acc_H / len(reg_tr)).astype(np.float32)
    sub = reg_tr[np.linspace(0, len(reg_tr) - 1, min(len(reg_tr), 20000)).astype(np.int64)]  # Stichprobe für Normen
    med_E = float(np.median(np.linalg.norm(np.asarray(E[sub], dtype=np.float64), axis=1)))
    med_H = float(np.median(np.linalg.norm(np.asarray(H[:, sub], dtype=np.float64), axis=0)))

    new_E = np.empty((V, D), dtype=np.float32)
    new_HT = np.empty((V, D), dtype=np.float32)
    exact_ours = [i for i, (kd, _) in enumerate(plan) if kd in ("exakt", "sonder")]
    exact_src = [plan[i][1][0] for i in exact_ours]
    if exact_ours:
        new_E[exact_ours] = E[exact_src]
        new_HT[exact_ours] = HT[[pos[j] for j in exact_src]]
    for i, (kind, ids) in enumerate(plan):
        if kind in ("exakt", "sonder"):
            continue
        if ids:
            new_E[i] = E[ids].mean(0, dtype=np.float64)
            rows = [pos[j] for j in ids]
            first = head_mode == "first" and kind != "sonder_text"
            new_HT[i] = HT[rows[0]] if first else HT[rows].mean(0, dtype=np.float64)
        else:
            new_E[i] = mean_E
            new_HT[i] = mean_H
        if kind in _GENERIC:
            label = tok.special_tokens[i - tok.n_regular] if i >= tok.n_regular else f"regulaer/{i}"
            new_E[i] += _noise(f"{label}/embed", D, special_noise * med_E)
            new_HT[i] += _noise(f"{label}/kopf", D, special_noise * med_H)
    kinds = [kd for kd, _ in plan]

    omp_stats: Dict = {}
    if method == "omp":
        t_omp = time.time()
        E_h, H_h = helper[0], helper[1]
        if E_h.shape[0] != V or (H_h is not None and H_h.shape[1] != V):
            raise ValueError(f"Hilfsmodell passt nicht zu unserem Vokabular ({E_h.shape}, V={V})")
        h_ok = _helper_trained(E_h, tok.n_regular)
        common = np.array([i for i in range(tok.n_regular) if kinds[i] == "exakt" and h_ok[i]], dtype=np.int64)
        tgt = np.array([i for i in range(tok.n_regular) if kinds[i] != "exakt" and h_ok[i]], dtype=np.int64)
        no_helper = [i for i in range(tok.n_regular) if kinds[i] != "exakt" and not h_ok[i]]
        src = np.array([plan[i][1][0] for i in common], dtype=np.int64)  # Spender-IDs der gemeinsamen Token
        omp_stats = {"k": int(k), "kandidaten": int(omp_candidates), "zentriert": bool(omp_center),
                     "gemeinsam": int(len(common)),
                     "ziele": int(len(tgt)), "hilfszeile_untrainiert": len(no_helper)}
        done = np.zeros(len(tgt), bool)
        if len(tgt) and len(common):
            parts = [("embed", np.asarray(E_h, np.float32), E[src] if len(src) else None)]
            parts.append(("kopf", None if H_h is None else np.ascontiguousarray(H_h.T, dtype=np.float32),
                          HT[[pos[j] for j in src]]))
            codes = None
            for which, Hspace, donor_rows in parts:
                # Zentrieren: e(t) - μ ≈ Σ α_i (e(s_i) - μ) in beiden Räumen. Dann bleibt der gemeinsame
                # Anteil (Mittelvektor; im Kopf der Grundwert aller Logits) unabhängig von Σ α_i erhalten.
                mu_d = donor_rows.mean(0, dtype=np.float64).astype(np.float32) if omp_center else None
                if which == "kopf" and Hspace is None:
                    idx, coef, rest, good = codes  # gebundenes Hilfsmodell: Koeffizienten der Embeddings
                    omp_stats["kopf"] = "Koeffizienten der Embeddings (Hilfsmodell gebunden)"
                else:
                    t1 = time.time()
                    dic, ys = Hspace[common], Hspace[tgt]
                    if omp_center:
                        mu_h = dic.mean(0, dtype=np.float64).astype(np.float32)
                        dic, ys = dic - mu_h, ys - mu_h
                    idx, coef, rest = omp_sparse_codes(dic, ys, k=k, candidates=omp_candidates,
                                                       gram_max_gb=omp_gram_gb, verbose=verbose)
                    dn_ = np.linalg.norm(dic.astype(np.float64), axis=1)
                    l1 = (np.abs(coef) * np.where(idx >= 0, dn_[np.maximum(idx, 0)], 0.0)).sum(1) / np.maximum(
                        np.linalg.norm(ys.astype(np.float64), axis=1), 1e-30)
                    good = np.isfinite(rest) & (rest <= omp_max_rest) & (l1 <= omp_max_l1)
                    omp_stats[which] = {"rest_relativ": _quantiles(rest), "l1_relativ": _quantiles(l1),
                                        "summe_koeffizienten": _quantiles(coef.sum(1)),
                                        "atome_je_token": round(float((idx >= 0).sum(1).mean()), 2),
                                        "rueckfall_mittel": int((~good).sum()), "sekunden": round(time.time() - t1, 1)}
                    if which == "embed":
                        codes = (idx, coef, rest, good)
                    _log(f"  OMP {which}: Rest median {omp_stats[which]['rest_relativ'].get('median')}, "
                         f"p90 {omp_stats[which]['rest_relativ'].get('p90')}, Rückfall {int((~good).sum())} "
                         f"({time.time() - t1:.0f} s)", verbose)
                out = new_E if which == "embed" else new_HT
                for s in range(0, len(tgt), 256):
                    sl = slice(s, s + 256)
                    ii = idx[sl]
                    cf = np.where(ii >= 0, coef[sl], 0.0).astype(np.float32)
                    val = np.einsum("tk,tkd->td", cf, donor_rows[np.maximum(ii, 0)])
                    if omp_center:
                        val += (1.0 - cf.sum(1))[:, None] * mu_d
                    g = good[sl]
                    out[tgt[sl][g]] = val[g]
                if which == "embed":
                    done = good.copy()
                else:
                    done &= good  # "omp" zählt nur, wenn Embedding und Kopf per OMP kamen
            for i, flag in zip(tgt, done):
                if flag:
                    kinds[i] = "omp"
        omp_stats["sekunden"] = round(time.time() - t_omp, 1)
        med = lambda ids: round(float(np.median(np.linalg.norm(new_E[ids[:: max(1, len(ids) // 5000)]], axis=1))), 4) \
            if len(ids) else None
        omp_stats["norm_median_embed"] = {"exakt": med(common), "omp": med(tgt[done])}

    counts = Counter(kinds)
    n_reg = tok.n_regular
    n_mean = counts["gemittelt"]
    untr_special = [t for t, j in sorted(donor.added.items(), key=lambda x: x[1]) if 0 <= j < Vd and untrained[j]]
    stats = {
        "verfahren": method, "vokabular": V, "regulaer": n_reg, "spender_vokabular": int(len(regular)),
        "exakt": counts["exakt"], "gemittelt": n_mean, "omp": counts["omp"],
        "rueckfall_bytes": counts["rueckfall"], "rueckfall_mittel": counts["mittel"],
        "sonder": counts["sonder"], "sonder_text": counts["sonder_text"], "sonder_gemittelt": counts["sonder_mittel"],
        "anteil_exakt": round(counts["exakt"] / max(1, n_reg), 4),
        "teile_je_gemitteltem_token": round(sum(k_ * v for k_, v in hist.items()) / max(1, sum(hist.values())), 3),
        "teile_histogramm": {str(k_): v for k_, v in sorted(hist.items())},
        "untrainiert": {"spender_zeilen": int(untrained[:donor.n_tokens].sum()),
                        "fuellzeilen": int(max(0, Vd - donor.n_tokens)),
                        "exakte_treffer_untrainiert": exact_untrained[:40],
                        "anzahl_exakte_treffer_untrainiert": len(exact_untrained),
                        "sondertoken_untrainiert": untr_special},
        "sonder_abbildung": special_info, "kopf_modus": head_mode, "spender_tokenizer": donor.backend,
        "stoerung_relativ": special_noise, "beispiele": examples,
    }
    if omp_stats:
        stats["omp_info"] = omp_stats
    stats["sekunden"] = round(time.time() - t0, 1)
    _log(f"Transplantation ({method}): {counts['exakt']} exakt ({100 * stats['anteil_exakt']:.1f} %), "
         f"{counts['omp']} OMP, {n_mean} gemittelt, {counts['rueckfall'] + counts['mittel']} Rückfall, "
         f"{counts['sonder']} Sonder kopiert, {counts['sonder_text'] + counts['sonder_mittel']} Sonder ersetzt "
         f"(untrainiert im Spender: {', '.join(untr_special[:6]) or 'keine'}{' …' if len(untr_special) > 6 else ''}) "
         f"({stats['sekunden']} s)", verbose)
    new_params = {k_: v for k_, v in params.items() if k_ not in ("embed", "lm_head")}
    new_params["embed"] = new_E
    new_params["lm_head"] = np.ascontiguousarray(new_HT.T)
    del new_HT
    new_cfg = dataclasses.replace(cfg, vocab_size=V, tie_embeddings=False)
    return new_params, new_cfg, stats


def select_layers(params: Dict[str, np.ndarray], cfg: ModelConfig, keep: Sequence[int]
                  ) -> Tuple[Dict[str, np.ndarray], ModelConfig]:
    """Behält nur die Schichten ``keep`` (Indizes in ``params``); Rest wird geteilt."""
    keep = [int(i) for i in keep]
    if not keep or len(set(keep)) != len(keep) or not all(0 <= i < cfg.n_layers for i in keep):
        raise ValueError(f"Ungültige Schichtauswahl {keep}")
    out = {k: (v[keep] if k.startswith("layers/") else v) for k, v in params.items()}
    return out, dataclasses.replace(cfg, n_layers=len(keep))


# ============================================================================ Auswertung
def text_segments(text: str, max_chars: int = 4000) -> List[str]:
    """Teilt Text an Zeilengrenzen in Stücke von höchstens ``max_chars`` Zeichen
    (lange Zeilen werden hart geteilt). Die Stücke ergeben zusammen wieder den Text."""
    segs: List[str] = []
    cur = ""
    for line in text.splitlines(keepends=True):
        while len(line) > max_chars:
            if cur:
                segs.append(cur)
                cur = ""
            segs.append(line[:max_chars])
            line = line[max_chars:]
        if len(cur) + len(line) > max_chars and cur:
            segs.append(cur)
            cur = ""
        cur += line
    if cur:
        segs.append(cur)
    return segs


def bits_per_byte(model, segments: Sequence[Sequence[int]], n_bytes: int, prefix_id: Optional[int] = None,
                  chunk: int = 256) -> Dict[str, float]:
    """Bits pro Byte eines torch-KernModels auf vorab tokenisierten Textstücken.

    Jedes Stück wird einzeln bewertet; mit ``prefix_id`` (z. B. <|endoftext|>) wird
    davor ein Starttoken gesetzt, sodass *alle* Token des Stücks vorhergesagt werden.
    ``n_bytes`` = UTF-8-Bytes aller Stücke zusammen (für alle Tokenizer gleich).
    ``chunk``: so viele Positionen je Logit-Block (begrenzt den Speicher bei großem Vokabular).
    """
    import torch
    nll, ntok = 0.0, 0
    with torch.no_grad():
        for ids in segments:
            seq = ([int(prefix_id)] if prefix_id is not None else []) + [int(x) for x in ids]
            if len(seq) < 2:
                continue
            x = torch.tensor([seq[:-1]], dtype=torch.long)
            y = torch.tensor([seq[1:]], dtype=torch.long)
            _, mean_nll, n = model.loss(x, y, z_loss=0.0, chunk=chunk)
            nll += float(mean_nll) * float(n)
            ntok += int(n)
    return {"bpb": nll / math.log(2) / max(1, n_bytes), "token": ntok, "bytes": int(n_bytes),
            "nll_je_token": nll / max(1, ntok), "bytes_je_token": n_bytes / max(1, ntok)}


def calib_batches(token_lists: Sequence[Sequence[int]], seq_len: int = 512, max_tokens: int = 32768,
                  batch_size: int = 4) -> List[np.ndarray]:
    """Zerlegt Token-Folgen in Stücke der Länge ``seq_len`` und bündelt sie zu Batches.
    Stücke kürzer als 32 Token werden verworfen (auch ein auf den Rest von ``max_tokens``
    gekürztes); insgesamt höchstens ``max_tokens``."""
    min_len = 32
    chunks: List[List[int]] = []
    total = 0
    for ids in token_lists:
        ids = list(ids)
        for s in range(0, len(ids), seq_len):
            if max_tokens - total < min_len:
                break
            c = ids[s:s + seq_len][:max_tokens - total]
            if len(c) >= min_len:
                chunks.append(c)
                total += len(c)
        if max_tokens - total < min_len:  # Budget erschöpft: weitere Texte gar nicht erst lesen
            break
    by_len: Dict[int, List[List[int]]] = {}
    for c in chunks:
        by_len.setdefault(len(c), []).append(c)
    out = []
    for _, group in sorted(by_len.items()):
        for s in range(0, len(group), batch_size):
            out.append(np.array(group[s:s + batch_size], dtype=np.int64))
    return out


# ============================================================================ Kommandozeile
def _is_complete(d: str) -> bool:
    if not os.path.exists(os.path.join(d, "config.json")) or not os.path.exists(os.path.join(d, "tokenizer.json")):
        return False
    idx = os.path.join(d, "model.safetensors.index.json")
    if os.path.exists(idx):
        return all(os.path.exists(os.path.join(d, s)) for s in _index_shards(idx))
    return os.path.exists(os.path.join(d, "model.safetensors"))


def _expand_paths(paths: Sequence[str]) -> List[str]:
    """Pfade mit Mustern (``*``, ``**``, ``?``) aufgelöst; Reihenfolge bleibt."""
    out: List[str] = []
    for p in paths:
        if any(ch in p for ch in "*?["):
            hits = sorted(h for h in glob.glob(p, recursive=True) if os.path.isfile(h))
            if not hits:
                raise FileNotFoundError(f"Keine Datei passt zu {p!r}")
            out += hits
        else:
            out.append(p)
    return out


def _default_tokenizer(helper_dir: Optional[str]) -> str:
    """Unser Tokenizer: kern/assets/tokenizer.json, sonst der des Hilfsmodells."""
    own = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets", "tokenizer.json")
    if os.path.exists(own):
        return own
    if helper_dir:
        p = os.path.join(_resolve_dir(helper_dir), "tokenizer.json")
        if os.path.exists(p):
            return p
    raise FileNotFoundError("Unser Tokenizer fehlt: --tokenizer angeben")


def build_from_donor(repo: str, download_dir: str, keep: Union[str, int], calib_texts: Sequence[str],
                     tokenizer_path: Optional[str], out_dir: str, calib_seq: int = 512, calib_max_tokens: int = 32768,
                     head_mode: str = "mean", license_name: str = LICENSE_DEFAULT, download: bool = True,
                     select: str = "bi", method: str = "mean", omp_helper: Optional[str] = None, omp_k: int = 64,
                     omp_candidates: int = 1024, omp_gram_gb: float = 8.0, omp_center: bool = True,
                     max_seq_len: int = MAX_SEQ_LEN_DEFAULT,
                     license_api: Optional[bool] = None, base_url: Optional[str] = None,
                     verbose: bool = True) -> Dict:
    """Ganzer Ablauf der Kommandozeile; gibt den Bericht (donor_report.json) zurück.

    ``select``: "bi" = Schichten mit kleinster Block Influence entfernen (ShortGPT),
    "block" = zusammenhängenden Block mit kleinstem Winkelabstand entfernen. Gemessen
    werden immer beide Größen (ein Durchlauf); sie stehen im Bericht.
    ``method``: "mean" oder "omp" (dann ``omp_helper`` = Ordner eines eigenen Modells mit
    unserem Tokenizer, auch als Muster wie ``/kaggle/input/**/out/model``).
    ``max_seq_len``: Kontextlänge in unserer config.json (der Spenderwert steht nur im
    Bericht). ``license_api``: Lizenz der Modellkarte prüfen (``None`` = nur beim Laden).
    """
    if select not in ("bi", "block"):
        raise ValueError(f"select muss 'bi' oder 'block' sein, nicht {select!r}")
    if method not in ("mean", "omp"):
        raise ValueError(f"method muss 'mean' oder 'omp' sein, nicht {method!r}")
    if method == "omp" and not omp_helper:
        raise ValueError("--method omp braucht --omp-helper (Ordner eines Modells mit unserem Tokenizer)")
    if int(max_seq_len) < 16:
        raise ValueError(f"max_seq_len zu klein: {max_seq_len}")
    t_all = time.time()
    times: Dict[str, float] = {}
    warnings: List[str] = []
    calib_texts = _expand_paths(calib_texts or [])
    if not calib_texts:
        raise ValueError("Mindestens eine Kalibrier-Datei (--calib-texts) angeben")
    if os.path.exists(os.path.join(out_dir, "params.npz")):
        raise FileExistsError(f"{out_dir} enthält schon params.npz – bitte anderen Zielordner wählen")
    tokenizer_path = tokenizer_path or _default_tokenizer(omp_helper)
    our_tok = Tokenizer.load(tokenizer_path)
    helper = helper_info = None
    if method == "omp":  # früh laden: falscher Tokenizer soll vor der langen Arbeit auffallen
        E_h, H_h, helper_info = load_helper(omp_helper, our_tok)
        helper = (E_h, H_h)
        _log(f"Hilfsmodell für OMP: {helper_info['ordner']} (d={helper_info['d_model']}, "
             f"Kopf: {helper_info['kopf']})", verbose)
    t = time.time()
    if download and not _is_complete(download_dir):
        download_hf(repo, download_dir, base_url=base_url, verbose=verbose)
    elif not _is_complete(download_dir):
        raise FileNotFoundError(f"{download_dir} enthält keinen vollständigen Checkpoint (config.json, "
                                f"tokenizer.json, Gewichte)")
    times["download"] = time.time() - t

    # Lizenz: Datei im Download und Angabe der Modellkarte
    lic = os.path.join(download_dir, "LICENSE")
    if not os.path.exists(lic):
        msg = (f"Der Spender {repo} hat keine LICENSE-Datei in {download_dir}. {license_name} verlangt, die "
               f"Lizenz mit dem Modell weiterzugeben – bitte von Hand beilegen und prüfen!")
        _warn(msg)
        warnings.append(msg)
    lic_api: Optional[str] = None
    lic_check = "nicht geprüft"
    if license_api if license_api is not None else download:
        try:
            lic_api = hf_model_license(repo, base_url=base_url, verbose=verbose)
            if lic_api is None:
                lic_check = "Modellkarte nennt keine Lizenz"
            elif _same_license(lic_api, license_name):
                lic_check = "stimmt überein"
            else:
                lic_check = "WEICHT AB"
        except Exception as e:  # kein Netz o. Ä.
            lic_check = f"nicht abrufbar ({type(e).__name__})"
        if lic_check != "stimmt überein":
            msg = f"Lizenz laut Modellkarte: {lic_api or '?'} – angegeben (--license): {license_name} ({lic_check})"
            _warn(msg)
            warnings.append(msg)
        else:
            _log(f"Lizenz laut Modellkarte: {lic_api} (stimmt mit --license überein)", verbose)

    hf_config, tensors = read_hf_checkpoint(download_dir)
    full = hf_qwen3_config(hf_config)
    donor_tok_path = os.path.join(download_dir, "tokenizer.json")
    donor_tok = DonorTokenizer(donor_tok_path)
    n_keep = parse_keep(keep, full.n_layers)
    _log(f"Spender {repo}: {full.n_layers} Schichten, d={full.d_model}, behalte {n_keep}", verbose)

    # 1) Block Influence und Winkelabstände auf Kalibriertexten (Spender-Tokenizer)
    t = time.time()
    token_lists = []
    for p in calib_texts:
        with open(p, encoding="utf-8", errors="replace") as f:
            token_lists.append(donor_tok.encode(f.read()))
    batches = calib_batches(token_lists, calib_seq, calib_max_tokens)
    n_calib = int(sum(b.size for b in batches))
    n_remove = full.n_layers - n_keep
    bi: List[float] = []
    dist: List[float] = []
    keep_idx = list(range(full.n_layers))
    if n_remove > 0:
        if not batches:
            raise ValueError("Kalibriertexte ergeben keine Stücke mit mindestens 32 Token")
        _log(f"Block Influence und Winkelabstände auf {n_calib} Kalibrier-Token …", verbose)
        bi, dists = layer_stats_hf(hf_config, tensors, batches, block_sizes=(n_remove,), verbose=verbose)
        dist = dists[n_remove]
        keep_idx = choose_block(dist, full.n_layers, n_remove) if select == "block" else choose_layers(bi, n_keep)
    times["block_influence"] = time.time() - t
    removed = [i for i in range(full.n_layers) if i not in keep_idx]
    _log(f"Behalten: {keep_idx}\nEntfernt: {removed}", verbose)

    # 2) Vokabular übertragen (nur Embeddings + Kopf im Speicher; OMP braucht dabei kurz viel Platz)
    #    und 3) die gewählten Schichten umwandeln
    t = time.time()
    E_d, H_d = hf_qwen3_embeddings(hf_config, tensors)
    vocab, _, stats = transplant_vocab({"embed": E_d, "lm_head": H_d}, full, donor_tok_path, our_tok,
                                       head_mode=head_mode, method=method, helper=helper, k=omp_k,
                                       omp_candidates=omp_candidates, omp_gram_gb=omp_gram_gb,
                                       omp_center=omp_center, verbose=verbose)
    del E_d, H_d, helper
    times["transplantation"] = time.time() - t
    t = time.time()
    cfg, params = hf_qwen3_to_params(hf_config, tensors, keep_idx, embeddings=False)
    tensors.close()
    del tensors
    params.update(vocab)
    del vocab
    cfg = dataclasses.replace(cfg, vocab_size=our_tok.vocab_size, tie_embeddings=False, max_seq_len=int(max_seq_len))
    times["umwandeln"] = time.time() - t

    # 4) Schreiben
    t = time.time()
    os.makedirs(out_dir, exist_ok=True)
    save_json(cfg.to_dict(), os.path.join(out_dir, "config.json"))
    tmp = os.path.join(out_dir, "params.tmp.npz")
    np.savez(tmp, **{k: np.ascontiguousarray(v, dtype=np.float32) for k, v in params.items()})
    os.replace(tmp, os.path.join(out_dir, "params.npz"))
    our_tok.save(os.path.join(out_dir, "tokenizer.json"))
    if os.path.exists(lic):
        shutil.copyfile(lic, os.path.join(out_dir, "DONOR_LICENSE"))
    times["schreiben"] = time.time() - t
    times["gesamt"] = time.time() - t_all
    short = repo.split("/")[-1]
    report = {
        "modell": "Aqua-2.0",
        "lizenzhinweis": f"Teile der Gewichte aus {short}, {license_name}",
        "spender": {"repo": repo, "lizenz": license_name, "lizenz_modellkarte": lic_api, "lizenz_pruefung": lic_check,
                    "schichten": full.n_layers, "d_model": full.d_model, "vokabular": full.vocab_size,
                    "max_position_embeddings": full.max_seq_len,
                    "lizenzdatei": "DONOR_LICENSE" if os.path.exists(lic) else None},
        "warnungen": warnings,
        "auswahl": {"bi": "kleinste Block Influence (ShortGPT)",
                    "block": "zusammenhängender Block, kleinster Winkelabstand"}[select],
        "block_influence": [round(float(x), 6) for x in bi],
        "winkelabstand": {"blockgroesse": n_remove, "je_startschicht": [round(float(x), 6) for x in dist]},
        "schichten_behalten": keep_idx, "schichten_entfernt": removed,
        "kalibrierung": {"dateien": [os.path.basename(p) for p in calib_texts], "token": n_calib,
                         "seq_len": calib_seq, "tokenizer": donor_tok.backend},
        "transplantation": stats,
        "hilfsmodell": helper_info,
        "ergebnis": {"n_layers": cfg.n_layers, "vocab_size": cfg.vocab_size, "max_seq_len": cfg.max_seq_len,
                     "parameter": cfg.num_params(), "parameter_ohne_embeddings": cfg.num_params(False)},
        "sekunden": {k: round(v, 1) for k, v in times.items()},
    }
    save_json(report, os.path.join(out_dir, "donor_report.json"))
    _log(f"Fertig in {times['gesamt']:.0f} s: {out_dir} ({cfg.num_params() / 1e9:.2f} Mrd. Parameter)", verbose)
    return report


def _parser() -> argparse.ArgumentParser:
    ap = _Parser(prog="python -m kern.donor", add_help=False, formatter_class=_Formatter,
                 description="Übernimmt Teile eines offenen Qwen3-Modells (ausgewählte Schichten) für Aqua-2.0: "
                             "Schichtauswahl, Umwandlung in unser Layout, Transplantation auf unser Vokabular "
                             "(Mittelwert oder OMP).")
    ap._optionals.title = "Optionen"
    ap.add_argument("-h", "--help", action="help", help="diese Hilfe anzeigen und beenden")
    ap.add_argument("--repo", default="Qwen/Qwen3-4B-Base", metavar="BESITZER/NAME",
                    help="Spender auf huggingface.co (Standard: Qwen/Qwen3-4B-Base)")
    ap.add_argument("--download", required=True, metavar="VERZ", help="Ordner für die Spender-Dateien")
    ap.add_argument("--no-download", action="store_true",
                    help="nichts laden, nur den Ordner benutzen (prüft dann auch die Lizenz nicht online)")
    ap.add_argument("--keep", default="auto", metavar="N|auto",
                    help="Anzahl behaltener Schichten, Anteil (z. B. 0.75) oder auto (= 75 %%)")
    ap.add_argument("--calib-texts", nargs="+", required=True, metavar="DATEI",
                    help="Textdateien für die Schichtauswahl (Muster wie dir/*.py erlaubt)")
    ap.add_argument("--calib-seq", type=int, default=512, metavar="T", help="Sequenzlänge (Standard: 512)")
    ap.add_argument("--calib-max-tokens", type=int, default=32768, metavar="N",
                    help="höchstens so viele Kalibrier-Token (Standard: 32768)")
    ap.add_argument("--tokenizer", default=None, metavar="DATEI",
                    help="unser Tokenizer (Standard: kern/assets/tokenizer.json, sonst der des Hilfsmodells)")
    ap.add_argument("--select", default="bi", choices=("bi", "block"),
                    help="Auswahl der entfernten Schichten: bi = kleinste Block Influence (ShortGPT), "
                         "block = zusammenhängender Block mit kleinstem Winkelabstand (Standard: bi)")
    ap.add_argument("--method", default="mean", choices=("mean", "omp"),
                    help="Embeddings/LM-Kopf für Token ohne exakten Treffer: mean = Mittel der BPE-Teile, "
                         "omp = Orthogonal Matching Pursuit im Raum eines Hilfsmodells (Standard: mean)")
    ap.add_argument("--omp-helper", default=None, metavar="VERZ",
                    help="Hilfsmodell mit unserem Tokenizer (config.json, params.npz, tokenizer.json); "
                         "Muster wie /kaggle/input/**/out/model erlaubt")
    ap.add_argument("--omp-k", type=int, default=64, metavar="K", help="Atome je Token (Standard: 64)")
    ap.add_argument("--omp-candidates", type=int, default=1024, metavar="N",
                    help="Vorauswahl je Token per Kosinus (0 = alle; Standard: 1024)")
    ap.add_argument("--omp-no-center", action="store_true",
                    help="OMP ohne Zentrieren (nur zum Vergleich; deutlich schlechter)")
    ap.add_argument("--omp-gram-gb", type=float, default=8.0, metavar="GB",
                    help="Speicher für die Gram-Matrix der gemeinsamen Token (float32, sonst float16; "
                         "Standard: 8)")
    ap.add_argument("--head-mode", default="mean", choices=("mean", "first"),
                    help="LM-Kopf für zerlegte Token bei --method mean: Mittel der Teile oder erster Teil "
                         "(Standard: mean)")
    ap.add_argument("--max-seq-len", type=int, default=MAX_SEQ_LEN_DEFAULT, metavar="T",
                    help=f"Kontextlänge in unserer config.json (Standard: {MAX_SEQ_LEN_DEFAULT}; "
                         f"der Wert des Spenders steht im Bericht)")
    ap.add_argument("--license", default=LICENSE_DEFAULT, metavar="NAME",
                    help="Lizenz des Spenders (wird mit der Modellkarte verglichen)")
    ap.add_argument("--out", required=True, metavar="VERZ", help="Zielordner (Modellverzeichnis)")
    return ap


def main(argv: Optional[Sequence[str]] = None) -> int:
    a = _parser().parse_args(argv)
    try:
        build_from_donor(a.repo, a.download, a.keep, a.calib_texts, a.tokenizer, a.out, calib_seq=a.calib_seq,
                         calib_max_tokens=a.calib_max_tokens, head_mode=a.head_mode, license_name=a.license,
                         download=not a.no_download, select=a.select, method=a.method, omp_helper=a.omp_helper,
                         omp_k=a.omp_k, omp_candidates=a.omp_candidates, omp_gram_gb=a.omp_gram_gb,
                         omp_center=not a.omp_no_center, max_seq_len=a.max_seq_len)
    except Exception as e:  # Stacktrace für die Fehlersuche (Kaggle-Log), danach eine klare Schlusszeile
        import traceback
        traceback.print_exc()
        # Typ immer nennen: bei MemoryError (Speichermangel) ist der Text leer
        print(f"Fehler: {type(e).__name__}: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
