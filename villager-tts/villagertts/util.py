"""Deterministic pseudo-randomness: same text + seed => same sound, on any machine."""

from __future__ import annotations

import hashlib


def hash01(*parts) -> float:
    """Stable hash of ``parts`` mapped to [0, 1). (Python's own ``hash`` is salted per run.)"""
    h = hashlib.blake2b("\x1f".join(map(str, parts)).encode("utf-8"), digest_size=8).digest()
    return int.from_bytes(h, "big") / 2**64


def hash_pm(*parts) -> float:
    """Stable hash mapped to [-1, 1)."""
    return 2.0 * hash01(*parts) - 1.0
