"""Gewichte eines Modellverzeichnisses Tensor für Tensor lesen (Laden und Export großer Modelle).

Nie liegt das ganze Modell als float32 im RAM: So passen auch 3,5-Mrd.-Modelle auf eine Maschine mit 30 GB.
Gelesen wird aus kern.safetensors (PyTorch-Namen des Pakets) bzw. params.npz (JAX-Namen, gestapelt je Schicht;
float32, float16 oder bfloat16). Genutzt von kern.model_torch.load_model und kern.export."""
from __future__ import annotations

import json
import os
import shutil
import struct
import tempfile
import zipfile
from collections.abc import Mapping
from typing import Callable, Dict, List, Optional, Sequence, Tuple

import numpy as np

from .config import ModelConfig

# Kern-Namen (PyTorch) der Gewichte je Schicht
_LAYER_NORMS = ("attn_norm", "q_norm", "k_norm", "mlp_norm")
_LAYER_MATS = ("wq", "wk", "wv", "wo", "w_gate", "w_up", "w_down")


def _to_f32(a: np.ndarray) -> np.ndarray:
    """Wandelt gespeicherte Gewichte (float32/16, bfloat16, rohe bf16-Bits) in float32."""
    a = np.asarray(a)
    if a.dtype == np.float32:
        return a
    if a.dtype.kind == "V" and a.dtype.itemsize == 2:  # bfloat16 ohne ml_dtypes
        u = a.view(np.uint16).astype(np.uint32)
        u <<= 16
        return u.view(np.float32)
    try:
        return a.astype(np.float32)
    except (TypeError, ValueError) as e:
        raise TypeError(f"Gewichte mit Datentyp {a.dtype} können nicht nach float32 gewandelt werden") from e


def _read_npy_header(fh) -> Tuple[int, Tuple[int, ...], np.dtype, bool]:
    """Kopf eines .npy-Eintrags ab der aktuellen Position: (Datenbeginn, Form, Datentyp, fortran_order)."""
    version = np.lib.format.read_magic(fh)
    if version == (1, 0):
        shape, fortran, dtype = np.lib.format.read_array_header_1_0(fh)
    elif version == (2, 0):
        shape, fortran, dtype = np.lib.format.read_array_header_2_0(fh)
    else:
        raise ValueError(f"npy-Version {version} wird nicht unterstützt")
    if dtype.hasobject:
        raise ValueError("Objekt-Arrays werden nicht unterstützt")
    return fh.tell(), tuple(int(x) for x in shape), dtype, bool(fortran)


def _read_raw(path: str, offset: int, shape: Sequence[int], dtype: np.dtype) -> np.ndarray:
    """Liest ein zusammenhängendes Stück einer Datei als Array (mit read(), nicht per memmap, damit der
    Speicher des Prozesses klein bleibt)."""
    n = int(np.prod(shape, dtype=np.int64))
    a = np.fromfile(path, dtype=dtype, count=n, offset=offset)
    if a.size != n:
        raise ValueError(f"{path}: Datei unvollständig (erwartet {n} Werte, gelesen {a.size})")
    return a.reshape(shape)


class _NpzArrays:
    """Einzelne Arrays (oder deren Zeile ``i``) einer .npz lesen, ohne die ganze Datei zu laden.

    Unkomprimierte Einträge (np.savez, Trainings- und Spender-Werkzeuge) werden direkt aus der ZIP-Datei
    gelesen; komprimierte (np.savez_compressed) werden stückweise in eine temporäre Datei entpackt."""

    def __init__(self, path: str, tmp_dir: Optional[str] = None):
        self.path = path
        self._tmp: Optional[tempfile.TemporaryDirectory] = None
        self._entries: Dict[str, Tuple[str, int, Tuple[int, ...], np.dtype, bool]] = {}
        try:
            archive = zipfile.ZipFile(path)
        except zipfile.BadZipFile as e:
            raise ValueError(f"{path}: keine gültige .npz-Datei (beschädigt oder unvollständig): {e}") from e
        with archive as zf, open(path, "rb") as fh:
            for info in zf.infolist():
                if not info.filename.endswith(".npy"):
                    continue
                key = info.filename[:-4]
                if info.compress_type == zipfile.ZIP_STORED:
                    fh.seek(info.header_offset)
                    local = fh.read(30)
                    if local[:4] != b"PK\x03\x04":
                        raise ValueError(f"{path}: beschädigter ZIP-Eintrag {info.filename}")
                    n_name, n_extra = struct.unpack("<HH", local[26:30])
                    fh.seek(info.header_offset + 30 + n_name + n_extra)
                    self._entries[key] = (path,) + _read_npy_header(fh)
                else:
                    if self._tmp is None:
                        if tmp_dir:  # export_all legt tmp_dir erst später an
                            os.makedirs(tmp_dir, exist_ok=True)
                        self._tmp = tempfile.TemporaryDirectory(prefix="kern_npz_", dir=tmp_dir)
                    dst = os.path.join(self._tmp.name, f"{len(self._entries)}.npy")
                    with zf.open(info) as src, open(dst, "wb") as out:
                        shutil.copyfileobj(src, out, 1 << 24)
                    with open(dst, "rb") as fh2:
                        self._entries[key] = (dst,) + _read_npy_header(fh2)

    def keys(self) -> List[str]:
        return list(self._entries)

    def shape(self, key: str) -> Tuple[int, ...]:
        return self._entries[key][2]

    def read(self, key: str, index: Optional[int] = None) -> np.ndarray:
        """Array ``key`` bzw. nur ``array[index]`` im gespeicherten Datentyp."""
        path, offset, shape, dtype, fortran = self._entries[key]
        if fortran and len(shape) > 1:  # selten (z. B. transponiert gespeichert): ganzes Array lesen
            a = np.array(np.memmap(path, dtype=dtype, mode="r", offset=offset, shape=shape, order="F"))
            return a if index is None else a[index]
        if index is None:
            return _read_raw(path, offset, shape, dtype)
        n = int(np.prod(shape[1:], dtype=np.int64))
        return _read_raw(path, offset + index * n * dtype.itemsize, shape[1:], dtype)


class _SafetensorsArrays:
    """Einzelne Tensoren einer safetensors-Datei lesen (BF16 als rohe 2-Byte-Werte, siehe _to_f32)."""

    _DTYPES = {"F32": "<f4", "F16": "<f2", "F64": "<f8", "BF16": "V2"}

    def __init__(self, path: str):
        self.path = path
        size = os.path.getsize(path)
        with open(path, "rb") as f:
            head = f.read(8)
            n = struct.unpack("<Q", head)[0] if len(head) == 8 else size
            if n > size - 8:
                raise ValueError(f"{path}: keine gültige safetensors-Datei (beschädigt oder unvollständig)")
            header = json.loads(f.read(n).decode("utf-8"))
        self._base = 8 + n
        self._entries = {k: v for k, v in header.items() if k != "__metadata__"}

    def keys(self) -> List[str]:
        return list(self._entries)

    def shape(self, key: str) -> Tuple[int, ...]:
        return tuple(int(x) for x in self._entries[key]["shape"])

    def read(self, key: str) -> np.ndarray:
        e = self._entries[key]
        if e["dtype"] not in self._DTYPES:
            raise TypeError(f"Gewicht '{key}': Datentyp {e['dtype']} wird nicht unterstützt")
        dtype, shape = np.dtype(self._DTYPES[e["dtype"]]), self.shape(key)
        start, end = e["data_offsets"]
        if end - start != int(np.prod(shape, dtype=np.int64)) * dtype.itemsize:  # sonst läse man Nachbardaten mit
            raise ValueError(f"{self.path}: Gewicht '{key}': Datenlänge passt nicht zu Form und Datentyp "
                             "(Datei beschädigt)")
        return _read_raw(self.path, self._base + start, shape, dtype)


class LazyWeights(Mapping):
    """Gewichte mit den PyTorch-Namen des Pakets (``embed.weight``, ``layers.{i}.wq.weight`` …) als
    float32, Layout [out, in]. Jeder Zugriff liest genau diesen Tensor aus der Datei und prüft ihn auf
    NaN/Unendlich; nichts wird zwischengespeichert."""

    def __init__(self, entries: Dict[str, Tuple[Tuple[int, ...], Callable[[], np.ndarray]]]):
        self._entries = entries

    def __getitem__(self, name: str) -> np.ndarray:
        shape, read = self._entries[name]
        a = _to_f32(np.ascontiguousarray(read()))
        if a.shape != shape:
            raise ValueError(f"Gewicht '{name}' hat Form {a.shape}, erwartet {shape}")
        if not np.isfinite(a).all():
            raise ValueError(f"Gewicht '{name}' enthält NaN oder Unendlich – abgebrochen (Datei beschädigt oder "
                             "Training entgleist?)")
        return a

    def __iter__(self):
        return iter(self._entries)

    def __len__(self) -> int:
        return len(self._entries)

    def __contains__(self, name) -> bool:
        return name in self._entries

    def shape(self, name: str) -> Tuple[int, ...]:
        return self._entries[name][0]


def _npz_entries(npz: _NpzArrays, cfg: ModelConfig) -> Dict[str, Tuple[Tuple[int, ...], Callable[[], np.ndarray]]]:
    """JAX-Namen ("layers/wq" [L, D, Q] usw.) -> Kern-PyTorch-Namen ([out, in]), erst beim Zugriff gelesen."""
    have = set(npz.keys())

    def need(k: str) -> str:
        if k not in have:
            raise KeyError(f"params.npz: Schlüssel '{k}' fehlt (vorhanden: {sorted(have)[:12]} …)")
        return k

    def plain(k: str, transpose: bool = False):
        shape = npz.shape(need(k))
        if transpose:
            return shape[::-1], lambda: np.ascontiguousarray(npz.read(k).T)
        return shape, lambda: npz.read(k)

    def layer(k: str, i: int, transpose: bool):
        shape = npz.shape(k)[1:]
        if transpose:
            return shape[::-1], lambda: np.ascontiguousarray(npz.read(k, i).T)
        return shape, lambda: npz.read(k, i)

    entries = {"embed.weight": plain("embed"), "final_norm.weight": plain("final_norm")}
    if not cfg.tie_embeddings:
        entries["lm_head.weight"] = plain("lm_head", transpose=True)
    for k in _LAYER_NORMS + _LAYER_MATS:
        n = npz.shape(need(f"layers/{k}"))[0]
        if n != cfg.n_layers:
            raise ValueError(f"params.npz: 'layers/{k}' hat {n} Schichten, config.json sagt {cfg.n_layers} - die "
                             "Gewichte passen nicht zu config.json")
    for i in range(cfg.n_layers):
        for k in _LAYER_NORMS:
            entries[f"layers.{i}.{k}.weight"] = layer(f"layers/{k}", i, False)
        for k in _LAYER_MATS:
            entries[f"layers.{i}.{k}.weight"] = layer(f"layers/{k}", i, True)
    return entries


def _expected_shapes(cfg: ModelConfig) -> Dict[str, Tuple[int, ...]]:
    D, V, F, hd = cfg.d_model, cfg.vocab_size, cfg.ffn_dim, cfg.head_dim
    shapes: Dict[str, Tuple[int, ...]] = {"embed.weight": (V, D), "final_norm.weight": (D,)}
    if not cfg.tie_embeddings:
        shapes["lm_head.weight"] = (V, D)
    per = {"attn_norm": (D,), "mlp_norm": (D,), "q_norm": (hd,), "k_norm": (hd,),
           "wq": (cfg.q_dim, D), "wk": (cfg.kv_dim, D), "wv": (cfg.kv_dim, D), "wo": (D, cfg.q_dim),
           "w_gate": (F, D), "w_up": (F, D), "w_down": (D, F)}
    for i in range(cfg.n_layers):
        for k, s in per.items():
            shapes[f"layers.{i}.{k}.weight"] = s
    return shapes


def _check_shapes(entries: Dict[str, Tuple], cfg: ModelConfig) -> LazyWeights:
    """Prüft Vollständigkeit und Formen (nur anhand der Dateiköpfe) gegen die Konfiguration."""
    exp = _expected_shapes(cfg)
    missing = [k for k in exp if k not in entries]
    if missing:
        raise ValueError(f"Gewichte unvollständig, es fehlen z. B.: {missing[:5]}")
    out = {}
    for k, s in exp.items():
        shape, read = entries[k]
        if tuple(shape) != s:
            raise ValueError(f"Gewicht '{k}' hat Form {tuple(shape)}, erwartet {s} - die Gewichte passen nicht zu "
                             "config.json")
        out[k] = (s, read)
    return LazyWeights(out)


def read_config(model_dir: str) -> ModelConfig:
    cpath = os.path.join(model_dir, "config.json")
    if not os.path.exists(cpath):
        raise FileNotFoundError(f"Keine config.json in {model_dir}")
    with open(cpath, encoding="utf-8") as f:
        return ModelConfig.from_dict(json.load(f))


def open_weights(model_dir: str, cfg: ModelConfig, tmp_dir: Optional[str] = None) -> LazyWeights:
    """Gewichte (kern.safetensors, sonst params.npz) zum Lesen Tensor für Tensor öffnen. Vollständigkeit und
    Formen werden sofort anhand der Dateiköpfe geprüft, die Werte erst beim Lesen."""
    st = os.path.join(model_dir, "kern.safetensors")
    npz = os.path.join(model_dir, "params.npz")
    if os.path.exists(st):
        arrays = _SafetensorsArrays(st)
        extra = sorted(set(arrays.keys()) - set(_expected_shapes(cfg)))
        if extra:  # z. B. mehr Schichten als in config.json
            raise ValueError(f"Gewichte passen nicht zu config.json: unerwartet z. B. {extra[:5]}")
        entries = {k: (arrays.shape(k), lambda k=k: arrays.read(k)) for k in arrays.keys()}
    elif os.path.exists(npz):
        entries = _npz_entries(_NpzArrays(npz, tmp_dir), cfg)
    else:
        raise FileNotFoundError(f"Keine Gewichte (params.npz oder kern.safetensors) in {model_dir}")
    return _check_shapes(entries, cfg)
