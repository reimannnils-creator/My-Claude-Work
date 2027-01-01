"""Minimal little-endian NBT (Bedrock) reader/writer and level.dat writer."""
import json
import struct
import time


class Byte(int): pass
class Short(int): pass
class Int(int): pass
class Long(int): pass
class Float(float): pass
class Double(float): pass
class ByteArray(bytes): pass
class IntArray(list): pass
class LongArray(list): pass


class List(list):
    """NBT list; `tag` is the element type, needed for empty lists."""
    def __init__(self, items=(), tag=0):
        super().__init__(items)
        self.tag = tag


_NUM = {1: (Byte, "<b"), 2: (Short, "<h"), 3: (Int, "<i"), 4: (Long, "<q"),
        5: (Float, "<f"), 6: (Double, "<d")}
_ARRAYS = {11: (IntArray, "i"), 12: (LongArray, "q")}


def _tag_of(v):
    for tag, (cls, _) in _NUM.items():
        if isinstance(v, cls):
            return tag
    for cls, tag in ((bool, 1), (int, 3), (float, 6), (bytes, 7), (str, 8), (IntArray, 11),
                     (LongArray, 12), (list, 9), (dict, 10)):
        if isinstance(v, cls):
            return tag
    raise TypeError(f"Kein NBT-Typ: {type(v).__name__}")


def _string(s):
    b = s.encode("utf-8", "surrogateescape")
    return struct.pack("<H", len(b)) + b


def _write(tag, v, out):
    if tag in _NUM:
        out.append(struct.pack(_NUM[tag][1], v))
    elif tag == 7:
        out.append(struct.pack("<i", len(v)) + bytes(v))
    elif tag == 8:
        out.append(_string(v))
    elif tag == 9:
        item = _tag_of(v[0]) if v else getattr(v, "tag", 0)
        out.append(struct.pack("<Bi", item, len(v)))
        for x in v:
            if _tag_of(x) != item:
                raise TypeError("NBT-Liste mit gemischten Typen")
            _write(item, x, out)
    elif tag == 10:
        for key, x in v.items():
            t = _tag_of(x)
            out.append(bytes([t]) + _string(key))
            _write(t, x, out)
        out.append(b"\0")
    else:
        out.append(struct.pack(f"<i{len(v)}{_ARRAYS[tag][1]}", len(v), *v))


def dumps(value, name=""):
    tag = _tag_of(value)
    out = [bytes([tag]) + _string(name)]
    _write(tag, value, out)
    return b"".join(out)


def loads(data):
    """Return (root_name, root_value)."""
    pos = 0

    def take(fmt):
        nonlocal pos
        values = struct.unpack_from(fmt, data, pos)
        pos += struct.calcsize(fmt)
        return values

    def string():
        n = take("<H")[0]
        return take(f"{n}s")[0].decode("utf-8", "surrogateescape")

    def read(tag):
        if tag in _NUM:
            cls, fmt = _NUM[tag]
            return cls(take(fmt)[0])
        if tag == 7:
            n = take("<i")[0]
            return ByteArray(take(f"{n}s")[0])
        if tag == 8:
            return string()
        if tag == 9:
            item, n = take("<Bi")
            return List([read(item) for _ in range(n)], item)
        if tag == 10:
            result = {}
            while (t := take("<B")[0]) != 0:
                key = string()
                result[key] = read(t)
            return result
        if tag in _ARRAYS:
            cls, code = _ARRAYS[tag]
            n = take("<i")[0]
            return cls(take(f"<{n}{code}"))
        raise ValueError(f"Unbekannter NBT-Typ {tag}")

    tag = take("<B")[0]
    name = string()
    return name, read(tag)


STORAGE_VERSION = 10


WORLDS = ("normal", "flat", "void", "old")
_LAYERS = {"void": [("air", 1)], "flat": [("bedrock", 1), ("dirt", 2), ("grass_block", 1)]}


def write_level_dat(path, name, experiments, flat=True, seed=1, world_type=None):
    """Write a sparse Bedrock level.dat; the server fills in missing tags."""
    flags = {e: Byte(1) for e in experiments}
    if experiments:
        flags["experiments_ever_used"] = Byte(1)
        flags["saved_with_toggled_experiments"] = Byte(1)
    root = {
        "LevelName": name,
        "StorageVersion": Int(STORAGE_VERSION),
        "Generator": Int({"normal": 1, "flat": 2, "void": 2, "old": 0}[world_type or ("flat" if flat else "normal")] if not isinstance(world_type, list) else 2),
        "GameType": Int(1),
        "RandomSeed": Long(seed),
        "SpawnX": Int(0), "SpawnY": Int(32767), "SpawnZ": Int(0),
        "LastPlayed": Long(int(time.time())),
        "commandsEnabled": Byte(1),
        "cheatsEnabled": Byte(1),
        "experiments": flags,
    }
    layers = world_type if isinstance(world_type, list) else _LAYERS.get(world_type)
    if layers:  # [(block, count)] from the bottom up
        root["FlatWorldLayers"] = json.dumps({"biome_id": 1, "block_layers": [{"block_name": b if ":" in b else "minecraft:" + b, "count": int(n)} for b, n in layers], "encoding_version": 6, "structure_options": None, "world_version": "version.post_1_18"})
    body = dumps(root)
    with open(path, "wb") as f:
        f.write(struct.pack("<ii", STORAGE_VERSION, len(body)) + body)
