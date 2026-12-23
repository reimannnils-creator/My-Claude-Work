"""Read the database of a Bedrock world: tables and logs in LevelDB format with Mojang's zlib blocks."""
import struct
import zlib
from pathlib import Path

MAGIC = 0xDB4775248B80FB57


def _varint(b, i):
    v = s = 0
    while True:
        c = b[i]
        i += 1
        v |= (c & 127) << s
        if c < 128:
            return v, i
        s += 7


def _block(raw, off, size):
    body, kind = raw[off:off + size], raw[off + size]
    if kind == 0:
        return body
    if kind in (2, 4):  # 4: without a zlib header
        return zlib.decompress(body, 15 if kind == 2 else -15)
    raise ValueError(f"Unbekannte Kompression {kind} in der Weltdatei")


def _entries(b):
    """Key and value of every entry of a block; keys are stored as differences to the one before."""
    end = len(b) - 4 - 4 * struct.unpack_from("<I", b, len(b) - 4)[0]
    i, key = 0, b""
    while i < end:
        same, i = _varint(b, i)
        new, i = _varint(b, i)
        n, i = _varint(b, i)
        key = key[:same] + b[i:i + new]
        i += new
        yield key, b[i:i + n]
        i += n


def _table(path):
    raw = Path(path).read_bytes()
    if len(raw) < 48 or struct.unpack_from("<Q", raw, len(raw) - 8)[0] != MAGIC:
        return
    f = raw[-48:]
    _, i = _varint(f, 0)
    _, i = _varint(f, i)
    off, i = _varint(f, i)
    size, _ = _varint(f, i)
    for _, h in _entries(_block(raw, off, size)):
        o, i = _varint(h, 0)
        n, _ = _varint(h, i)
        for k, v in _entries(_block(raw, o, n)):
            tail = struct.unpack_from("<Q", k, len(k) - 8)[0]
            yield k[:-8], tail >> 8, tail & 255, v


def _log(path):
    raw = Path(path).read_bytes()
    parts, i = [], 0
    while i + 7 <= len(raw):
        if 32768 - i % 32768 < 7:
            i += 32768 - i % 32768
            continue
        _, n, kind = struct.unpack_from("<IHB", raw, i)
        if kind == 0:
            i += 32768 - i % 32768
            continue
        part = raw[i + 7:i + 7 + n]
        i += 7 + n
        if kind in (1, 2):
            parts = []
        parts.append(part)
        if kind in (1, 4):
            yield from _batch(b"".join(parts))


def _batch(b):
    if len(b) < 12:
        return
    seq, count = struct.unpack_from("<QI", b, 0)
    i = 12
    for k in range(count):
        kind = b[i]
        n, i = _varint(b, i + 1)
        key = b[i:i + n]
        i += n
        value = b""
        if kind:
            n, i = _varint(b, i)
            value = b[i:i + n]
            i += n
        yield key, seq + k, kind, value


def read(folder, want=lambda key: True):
    """All living entries of a database whose key passes: {key: value}."""
    new = {}
    for p in sorted(Path(folder).iterdir()):
        for key, seq, kind, value in _table(p) if p.suffix == ".ldb" else _log(p) if p.suffix == ".log" else ():
            if want(key) and (key not in new or new[key][0] < seq):
                new[key] = seq, value if kind else None
    return {k: v for k, (_, v) in new.items() if v is not None}
