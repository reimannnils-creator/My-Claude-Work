"""Deterministic pseudo-randomness: same text + seed => same sound, on any machine.

The hash is FNV-1a followed by the murmur3 finaliser, chosen because it is trivial to reproduce
bit-exactly in other languages (the browser port uses the same one). Only strings and
integers may be hashed, never floats.
"""

from __future__ import annotations

_M = 0xFFFFFFFF


def hash32(*parts) -> int:
    """Stable 32-bit hash of ``parts`` (Python's own ``hash`` is salted per run)."""
    h = 0x811C9DC5
    for b in "\x1f".join(map(str, parts)).encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & _M
    h ^= h >> 16
    h = (h * 0x85EBCA6B) & _M
    h ^= h >> 13
    h = (h * 0xC2B2AE35) & _M
    h ^= h >> 16
    return h


def hash01(*parts) -> float:
    """Stable hash mapped to [0, 1)."""
    return hash32(*parts) / 4294967296.0


def hash_pm(*parts) -> float:
    """Stable hash mapped to [-1, 1)."""
    return 2.0 * hash01(*parts) - 1.0
