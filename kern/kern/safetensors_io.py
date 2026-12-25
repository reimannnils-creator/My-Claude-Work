"""Minimaler safetensors-Leser/-Schreiber ohne Abhängigkeiten (Format-Spezifikation:
8 Byte Header-Länge (little endian) + JSON-Header + rohe Tensor-Bytes)."""
from __future__ import annotations

import json
import struct
from typing import Dict, Optional

import numpy as np

_DT = {np.dtype("float32"): "F32", np.dtype("float16"): "F16", np.dtype("int32"): "I32",
       np.dtype("int64"): "I64", np.dtype("uint8"): "U8", np.dtype("uint16"): "U16"}
_DT_INV = {v: k for k, v in _DT.items()}


def _bf16_bits(a: np.ndarray) -> np.ndarray:
    """float32 -> bfloat16-Bits (uint16) mit Rundung zur nächsten geraden Zahl."""
    u = a.astype(np.float32).view(np.uint32)
    rounding = ((u >> 16) & 1) + 0x7FFF
    return ((u + rounding) >> 16).astype(np.uint16)


def save_safetensors(tensors: Dict[str, np.ndarray], path: str, metadata: Optional[Dict[str, str]] = None,
                     bf16: bool = False) -> None:
    header = {}
    if metadata:
        header["__metadata__"] = {k: str(v) for k, v in metadata.items()}
    blobs = []
    off = 0
    for name in sorted(tensors):
        a = np.ascontiguousarray(tensors[name])
        if bf16 and a.dtype == np.float32:
            b = _bf16_bits(a).tobytes()
            dt = "BF16"
        else:
            b = a.tobytes()
            dt = _DT[a.dtype]
        header[name] = {"dtype": dt, "shape": list(a.shape), "data_offsets": [off, off + len(b)]}
        blobs.append(b)
        off += len(b)
    hj = json.dumps(header, separators=(",", ":")).encode("utf-8")
    hj += b" " * ((8 - len(hj) % 8) % 8)
    with open(path, "wb") as f:
        f.write(struct.pack("<Q", len(hj)))
        f.write(hj)
        for b in blobs:
            f.write(b)


def load_safetensors(path: str) -> Dict[str, np.ndarray]:
    with open(path, "rb") as f:
        n = struct.unpack("<Q", f.read(8))[0]
        header = json.loads(f.read(n).decode("utf-8"))
        base = 8 + n
    mm = np.memmap(path, dtype=np.uint8, mode="r")
    out = {}
    for name, info in header.items():
        if name == "__metadata__":
            continue
        s, e = info["data_offsets"]
        raw = mm[base + s: base + e]
        if info["dtype"] == "BF16":
            u = np.frombuffer(raw.tobytes(), dtype=np.uint16).astype(np.uint32) << 16
            a = u.view(np.float32)
        else:
            a = np.frombuffer(raw.tobytes(), dtype=_DT_INV[info["dtype"]])
        out[name] = a.reshape(info["shape"]).copy()
    return out
