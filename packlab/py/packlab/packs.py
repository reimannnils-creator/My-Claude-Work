"""Safe unpacking, pack stack (vanilla + own packs) and the identifier catalog."""
import functools, hashlib, io, json, os, re, shutil, struct, tempfile, zipfile
from pathlib import Path, PurePosixPath

HOME = Path(os.environ.get("PACKLAB_HOME") or Path.home() / ".cache/packlab")
VANILLA = HOME / "vanilla"
LIMIT_FILES, LIMIT_BYTES, LIMIT_RATIO = 60_000, 2_000_000_000, 400
TEX_EXT = (".tga", ".png", ".jpg", ".jpeg")


class PackError(Exception):
    pass


# --- relaxed JSON (comments, BOM, trailing commas) -------------------------------------------
_STR = re.compile(r'"(?:\\.|[^"\\])*"|//[^\n]*|/\*.*?\*/', re.S)


def strip_comments(text):
    """Blank out comments but keep every offset, so error positions stay correct."""
    return _STR.sub(lambda m: m[0] if m[0][0] == '"' else re.sub(r"[^\n]", " ", m[0]), text)


def loads(raw, notes=None):
    text = raw.decode("utf-8-sig") if isinstance(raw, bytes) else raw
    text = strip_comments(text)
    try:
        return json.loads(text, strict=False)
    except json.JSONDecodeError as first:
        fixed = re.sub(r'("(?:\\.|[^"\\])*")|,(?=\s*[}\]])', lambda m: m[1] or " ", text, flags=re.S)
        try:
            data = json.loads(fixed, strict=False)
        except json.JSONDecodeError:
            raise first from None
        if notes is not None:
            notes.append(f"überzähliges Komma (Zeile {first.lineno})")
        return data


def load(path, notes=None):
    return loads(Path(path).read_bytes(), notes)


_ui_cache = {}  # Mojang's 200 ui files are parsed once


def _ui_json(pack, rel, notes):
    f = pack.root / rel
    key = (str(f), f.stat().st_mtime_ns)
    if key in _ui_cache:
        return _ui_cache[key]
    try:
        j = load(f)
    except Exception as e:
        notes.append(f"{rel}: kein gültiges JSON ({e})")
        return None
    if pack.vanilla:
        _ui_cache[key] = j
    return j


# --- safe unpacking --------------------------------------------------------------------------
def _safe_extract(data, dest, budget, depth=0):
    try:
        z = zipfile.ZipFile(io.BytesIO(data) if isinstance(data, bytes) else data)
    except zipfile.BadZipFile:
        raise PackError("Datei ist kein gültiges Archiv (.mcaddon/.mcpack/.zip)")
    for i in z.infolist():
        name = i.filename.replace("\\", "/")
        p = PurePosixPath(name)
        if name.startswith("/") or ".." in p.parts or re.match(r"^[A-Za-z]:", name) or "\0" in name:
            raise PackError(f"Unsicherer Pfad im Archiv: {i.filename!r}")
        if (i.external_attr >> 16) & 0o170000 == 0o120000:
            raise PackError(f"Symbolischer Link im Archiv: {i.filename!r}")
        if i.is_dir() or not p.parts:
            continue
        budget[0] -= 1
        if budget[0] < 0 or i.file_size > budget[1] or (i.file_size > 1_000_000 and i.file_size > LIMIT_RATIO * max(1, i.compress_size)):
            raise PackError("Archiv ist verdächtig groß (mögliche Zip-Bombe)")
        with z.open(i) as f:  # never trust the declared size
            body = f.read(min(budget[1], i.file_size) + 1)
        if len(body) > i.file_size:
            raise PackError("Archiv enthält falsche Größenangaben")
        budget[1] -= len(body)
        if p.suffix.lower() in (".mcpack", ".mcaddon", ".mcworld", ".mctemplate") and depth < 2:
            _safe_extract(body, dest / p.with_suffix(""), budget, depth + 1)
            continue
        out = dest / p
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(body)


def _brarchive(path):
    d = path.read_bytes()
    n = struct.unpack_from("<I", d, 8)[0]
    base = 16 + n * 256
    if n > 20000 or base > len(d):
        raise PackError(f"Beschädigtes Archiv: {path.name}")
    for i in range(n):
        e = 16 + i * 256
        name = PurePosixPath(d[e + 1:e + 1 + d[e]].decode("utf-8", "replace"))
        off, size = struct.unpack_from("<II", d, e + 248)
        if name.is_absolute() or ".." in name.parts:
            raise PackError(f"Unsicherer Pfad in {path.name}")
        out = path.parent.parent / path.stem / name
        if not out.exists():
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_bytes(d[base + off:base + off + size])


def unpack(source, dest=None):
    """Copies a folder or unpacks an archive into a fresh work folder. The source is never changed."""
    source = Path(source)
    if not source.exists():
        raise PackError(f"Nicht gefunden: {source}")
    dest = Path(dest or tempfile.mkdtemp(prefix="packlab-"))
    if source.is_dir():
        shutil.copytree(source, dest, dirs_exist_ok=True, symlinks=False,
                        ignore=lambda d, n: [x for x in n if x in (".git", "node_modules") or os.path.islink(os.path.join(d, x))])
    else:
        _safe_extract(source, dest, [LIMIT_FILES, LIMIT_BYTES])
    for a in list(dest.rglob("__brarchive/*.brarchive")):
        _brarchive(a)
    return dest


# --- packs -----------------------------------------------------------------------------------
class Pack:
    def __init__(self, root, vanilla=False):
        self.root, self.vanilla, self.under = Path(root), vanilla, False
        self.error = None
        try:
            self.manifest = load(self.root / "manifest.json")
        except Exception as e:
            self.manifest, self.error = {}, str(e)
        h = self.manifest.get("header", {}) if isinstance(self.manifest, dict) else {}
        types = {m.get("type") for m in self.manifest.get("modules", []) if isinstance(m, dict)}
        self.kind = "rp" if "resources" in types else "bp" if types & {"data", "script", "javascript"} else "skin" if "skin_pack" in types else "?"
        self.name, self.uuid, self.version = str(h.get("name", self.root.name)), h.get("uuid"), h.get("version")
        if self.name.startswith("pack."):
            self.name = self.lang().get(self.name, self.name)
        self.files = sorted(str(p.relative_to(self.root).as_posix()) for p in self.root.rglob("*") if p.is_file())
        self.fileset = set(self.files)

    def lang(self, code="en_US"):
        p = self.root / "texts" / f"{code}.lang"
        out = {}
        if p.exists():
            for line in p.read_text("utf-8-sig", "replace").splitlines():
                k, eq, v = line.partition("=")
                if eq and not k.startswith("#"):
                    out[k.strip()] = v.split("\t#")[0].strip()
        return out

    def info(self):
        return {"name": self.name, "kind": self.kind, "uuid": self.uuid, "version": self.version, "files": len(self.files)}


def find_packs(root):
    """All pack folders below root (a folder with manifest.json; nested manifests are ignored)."""
    out = []
    for m in sorted(Path(root).rglob("manifest.json"), key=lambda p: len(p.parts)):
        if not any(o.root in m.parents for o in out):
            out.append(Pack(m.parent))
    return out


CATALOG = {  # catalog key -> (pack kind, folder, how to read ids)
    "entity": ("rp", "entity/", lambda j: [j["minecraft:client_entity"]["description"]["identifier"]]),
    "attachable": ("rp", "attachables/", lambda j: [j["minecraft:attachable"]["description"]["identifier"]]),
    "geometry": ("rp", "models/", lambda j: [g["description"]["identifier"] for g in j.get("minecraft:geometry", [])] + [k.split(":")[0] for k in j if k.startswith("geometry.")]),
    "animation": ("rp", "animations/", lambda j: list(j["animations"])),
    "animation_controller": ("rp", "animation_controllers/", lambda j: list(j["animation_controllers"])),
    "render_controller": ("rp", "render_controllers/", lambda j: list(j["render_controllers"])),
    "particle": ("rp", "particles/", lambda j: [j["particle_effect"]["description"]["identifier"]]),
    "lighting": ("rp", "lighting/", lambda j: [j["minecraft:lighting_settings"]["description"]["identifier"]]),
    "atmospherics": ("rp", "atmospherics/", lambda j: [j["minecraft:atmosphere_settings"]["description"]["identifier"]]),
    "color_grading": ("rp", "color_grading/", lambda j: [j["minecraft:color_grading_settings"]["description"]["identifier"]]),
    "material": ("rp", "materials/", lambda j: [k.split(":")[0] for k in j["materials"] if k != "version"]),
    "client_biome": ("rp", "biomes/", lambda j: [j["minecraft:client_biome"]["description"]["identifier"]]),
    "fog": ("rp", "fogs/", lambda j: [j["minecraft:fog_settings"]["description"]["identifier"]]),
    "water": ("rp", "water/", lambda j: [j["minecraft:water_settings"]["description"]["identifier"]]),
    "cubemap": ("rp", "cubemaps/", lambda j: [j["minecraft:cubemap_settings"]["description"]["identifier"]]),
    "biome": ("bp", "biomes/", lambda j: [j["minecraft:biome"]["description"]["identifier"]]),
    "block": ("bp", "blocks/", lambda j: [j["minecraft:block"]["description"]["identifier"]]),
    "item": ("bp", "items/", lambda j: [j["minecraft:item"]["description"]["identifier"]]),
    "bp_entity": ("bp", "entities/", lambda j: [j["minecraft:entity"]["description"]["identifier"]]),
}


def _engine(j):
    """min_engine_version of a client entity or attachable: Mojang keeps several versions of the old mobs side by side."""
    d = (j.get("minecraft:client_entity") or j.get("minecraft:attachable") or {}).get("description") or {}
    return tuple(int(x) for x in re.findall(r"\d+", str(d.get("min_engine_version", "")))[:3])


def _scan(pack):
    out, seen = {k: {} for k in [*CATALOG, "structure"]}, {}
    for f in pack.files:
        if pack.kind == "bp" and f.startswith("structures/") and f.endswith(".mcstructure"):
            parts = f[11:-12].split("/")
            out["structure"][f"{parts[0]}:{'/'.join(parts[1:])}" if len(parts) > 1 else f"mystructure:{parts[0]}"] = f
        if not f.endswith((".json", ".material")):
            continue
        for key, (kind, folder, ids) in CATALOG.items():
            if kind == pack.kind and f.startswith(folder):
                try:
                    j = load(pack.root / f)
                    for i in ids(j):
                        if key in ("entity", "attachable"):  # the newest version the game may use wins, as in the game
                            v = _engine(j)
                            if v < seen.get((key, i), ()):
                                continue
                            seen[key, i] = v
                        out[key][i] = f
                except Exception:
                    pass  # reported by the checks
    return out


def _inside(pack, data):
    """Animations, models and controllers that Mojang's own entity files name although no file has them: only the game knows them."""
    out = set()
    for f in pack.files:
        if not f.startswith(("entity/", "attachables/")) or not f.endswith(".json"):
            continue
        try:
            j = load(pack.root / f)
            d = (j.get("minecraft:client_entity") or j["minecraft:attachable"])["description"]
        except Exception:
            continue
        for x in d.get("render_controllers") or []:
            out.update([x] if isinstance(x, str) else x)
        for x in d.get("animation_controllers") or []:
            out.update([x] if isinstance(x, str) else x.values())
        for k in ("animations", "geometry"):
            out.update(v for v in (d.get(k) or {}).values() if isinstance(v, str))
    return sorted(n for n in out if not any(n in data[k] for k in ("animation", "animation_controller", "render_controller", "geometry")))


def _vanilla_scan(pack):
    stamp = hashlib.sha1(f"{pack.root}{pack.version}{len(pack.files)}7".encode()).hexdigest()[:12]
    cache = HOME / f"catalog-{pack.kind}-{stamp}.json"
    if cache.exists():
        return json.loads(cache.read_text())
    data = _scan(pack)
    data["inside"] = {n: "" for n in _inside(pack, data)}
    cache.write_text(json.dumps(data))
    return data


class Stack:
    """Layer 0 is Mojang's official sample data, higher layers win."""

    def __init__(self, packs, vanilla=True, subpack=None):
        self.own = packs
        self.layers = {"rp": [], "bp": []}
        if vanilla and (VANILLA / "resource_pack").exists():
            self.layers["rp"].append(Pack(VANILLA / "resource_pack", True))
            self.layers["bp"].append(Pack(VANILLA / "behavior_pack", True))
        for p in packs:
            if p.kind in self.layers:
                self.layers[p.kind].append(p)
                subs = sorted(d for d in (p.root / "subpacks").glob("*") if d.is_dir()) if (p.root / "subpacks").exists() else []
                pick = [d for d in subs if d.name == subpack]
                if pick:
                    s = Pack.__new__(Pack)
                    s.__dict__.update(p.__dict__, root=pick[0], files=sorted(x.relative_to(pick[0]).as_posix() for x in pick[0].rglob("*") if x.is_file()))
                    s.fileset = set(s.files)
                    self.layers[p.kind].append(s)
        self.catalog = {}
        for kind, layers in self.layers.items():
            for n, p in enumerate(layers):
                for key, ids in (_vanilla_scan(p) if p.vanilla else _scan(p)).items():
                    d = self.catalog.setdefault(key, {})
                    for i, f in ids.items():
                        d[i] = [n, f]

    def path(self, kind, rel, layer=None):
        for n in range(len(self.layers[kind]) - 1, -1, -1):
            if (layer is None or n == layer) and rel in self.layers[kind][n].fileset:
                return self.layers[kind][n].root / rel
        return None

    def picture(self, rel):
        """(width, height, RGBA) of a texture or None. Mobs can wear several pictures at once: "layers:base|markings|armour#rrggbb" stacks them by alpha (the colour dyes what is nearly transparent in the last one, as on leather), "masked:base|top" cuts the base out where the top is black without alpha."""
        if rel.startswith(("layers:", "masked:")):
            import numpy as np
            kind, _, names = rel.partition(":")
            names, _, dye = names.partition("#")
            got = [x for x in (self.picture(n) for n in names.split("|")) if x]
            if not got:
                return None
            w, h = max(x[0] for x in got), max(x[1] for x in got)
            pics = [np.frombuffer(b, np.uint8).reshape(b_h, b_w, 4)[np.arange(h) * b_h // h][:, np.arange(w) * b_w // w].astype(float) for b_w, b_h, b in got]
            out = pics[0].copy()
            for i, top in enumerate(pics[1:], 1):
                a = top[..., 3:] / 255
                if kind == "masked":
                    out = np.where((a > 0) | (top[..., :3].sum(2, keepdims=True) == 0), top, out)
                    continue
                if dye and i == len(pics) - 1:
                    skin = (a > 0) & (a < .1)
                    top = np.where(skin, np.dstack([top[..., :3] * [int(dye[k:k + 2], 16) / 255 for k in (0, 2, 4)], np.full(a.shape, 255.)]), top)
                    a = top[..., 3:] / 255
                out[..., :3] += (top[..., :3] - out[..., :3]) * a
                out[..., 3:] = np.maximum(out[..., 3:], top[..., 3:])
            return w, h, out.round().astype(np.uint8).tobytes()
        f = self.texture(rel)
        return texture_rgba(f) if f else None

    def texture(self, rel):
        """Texture reference without extension -> file; the highest layer wins."""
        base = re.sub(r"\.(png|tga|jpe?g)$", "", rel)
        for p in reversed(self.layers["rp"]):
            for ext in TEX_EXT:
                if base + ext in p.fileset:
                    return p.root / (base + ext)
        return None

    def merged(self, rel):
        """Parsed JSON of every layer that has this file, lowest first."""
        out = []
        for n, p in enumerate(self.layers["rp"]):
            if rel in p.fileset:
                try:
                    out.append([n, load(p.root / rel)])
                except Exception:
                    pass
        return out

    def ui(self):
        """JSON-UI files of every layer, lowest first: {files: [[layer, path, json]], globals, notes}."""
        files, variables, notes, names = [], {}, [], []
        for n, p in enumerate(self.layers["rp"]):
            if "ui/_ui_defs.json" in p.fileset:
                d = _ui_json(p, "ui/_ui_defs.json", notes)
                for f in (d or {}).get("ui_defs") or []:
                    if isinstance(f, str) and f not in names:
                        names.append(f)
                    if isinstance(f, str) and f not in p.fileset and not p.vanilla and not p.under:
                        notes.append(f"ui/_ui_defs.json nennt {f}, die Datei fehlt im Pack")
            if "ui/_global_variables.json" in p.fileset:
                variables.update(_ui_json(p, "ui/_global_variables.json", notes) or {})
        for n, p in enumerate(self.layers["rp"]):
            for f in names:
                if f in p.fileset and isinstance(j := _ui_json(p, f, notes), dict):
                    files.append([0 if p.under else n, f, j])  # layer 0: not checked, not "changed by the pack"
            if not p.vanilla and not p.under:
                notes += [f"{f} ist in keiner _ui_defs.json eingetragen und wird nicht geladen" for f in p.files if f.startswith("ui/") and f.endswith(".json") and f not in names and not f.rsplit("/", 1)[1].startswith("_")]
        return {"files": files, "globals": variables, "notes": notes}

    def slice(self, rel):
        """JSON beside a UI texture (nineslice_size, base_size); the highest layer wins."""
        f = re.sub(r"\.(png|tga|jpe?g)$", "", rel) + ".json"
        for p in reversed(self.layers["rp"]):
            if f in p.fileset:
                try:
                    return load(p.root / f)
                except Exception:
                    return {}
        return {}

    def lang(self, code):
        """Texts of every layer; English fills the gaps like in the game."""
        out = {}
        for c in dict.fromkeys(("en_US", code)):
            for p in self.layers["rp"]:
                if f"texts/{c}.lang" in p.fileset:
                    for line in (p.root / f"texts/{c}.lang").read_text("utf-8-sig", "replace").splitlines():
                        k, eq, v = line.partition("=")
                        if eq and not k.startswith("#"):
                            out[k.strip()] = v.split("\t")[0].rstrip().replace("\\n", "\n").replace("~LINEBREAK~", "\n")
        return out

    def index(self):
        settings = {x["name"]: x.get("default") for p in self.own if isinstance(p.manifest, dict) for x in p.manifest.get("settings") or [] if isinstance(x, dict) and "name" in x}
        return {"packs": [p.info() for p in self.own], "catalog": self.catalog, "settings": settings,
                "layers": {k: [{"vanilla": p.vanilla, "name": p.name, "files": [] if p.vanilla else p.files} for p in v] for k, v in self.layers.items()}}


def _tga(d):
    """TGA true-colour/grey/palette, raw or RLE. Tolerates a missing tail, as the game does."""
    idlen, cmap, kind = d[0], d[1], d[2]
    cfirst, clen, cbits = struct.unpack_from("<HHB", d, 3)
    w, h, bits, desc = struct.unpack_from("<HHBB", d, 12)
    if kind & 7 not in (1, 2, 3) or not w or not h or w * h > 67_000_000:
        raise PackError("unbekanntes TGA-Format")
    o, n = 18 + idlen, bits // 8

    def px(b):
        if len(b) == 1:
            return bytes((b[0], b[0], b[0], 255))
        if len(b) == 2:
            v = b[0] | b[1] << 8
            return bytes(((v >> 10 & 31) * 255 // 31, (v >> 5 & 31) * 255 // 31, (v & 31) * 255 // 31, 255))
        return bytes((b[2], b[1], b[0], b[3] if len(b) > 3 else 255))
    pal = []
    if cmap:
        m = cbits // 8
        pal = [px(d[o + i * m:o + i * m + m]) for i in range(clen)]
        o += clen * m
    get = (lambda b: pal[int.from_bytes(b, "little") - cfirst]) if kind & 7 == 1 else px
    out, total = [], w * h
    if kind & 8:
        while len(out) < total and o < len(d):
            c = d[o]
            o += 1
            if c & 128:
                b = d[o:o + n]
                if len(b) < n:
                    break
                out += [get(b)] * ((c & 127) + 1)
                o += n
            else:
                for _ in range(c + 1):
                    b = d[o:o + n]
                    if len(b) < n:
                        break
                    out.append(get(b))
                    o += n
    else:
        out = [get(d[i:i + n]) for i in range(o, min(len(d) - n + 1, o + total * n), n)]
    out = (out + [b"\0\0\0\0"] * (total - len(out)))[:total]
    rows = [out[i * w:i * w + w] for i in range(h)]
    if desc & 16:
        rows = [r[::-1] for r in rows]
    if not desc & 32:
        rows.reverse()
    return w, h, b"".join(b"".join(r) for r in rows)


@functools.lru_cache(1)
def item_ids():
    """Numeric item ids of the game, as used in #item_id_aux."""
    f = VANILLA / "metadata" / "vanilladata_modules" / "mojang-items.json"
    return {i["name"]: i["raw_id"] for i in load(f)["data_items"]} if f.exists() else {}


def texture_rgba(path):
    """Exact, unpremultiplied RGBA bytes of a texture: (width, height, bytes)."""
    from PIL import Image
    path = Path(path)
    if path.suffix.lower() == ".tga":
        return _tga(path.read_bytes())
    src = path
    if path.read_bytes()[:4] == b"\x89PNG":  # the game ignores broken extra chunks (colour profiles and the like), so drop them
        d, o, keep = path.read_bytes(), 8, b""
        while o + 12 <= len(d):
            n = struct.unpack_from(">I", d, o)[0] + 12
            keep += d[o:o + n] if d[o + 4:o + 8] in (b"IHDR", b"PLTE", b"tRNS", b"IDAT", b"IEND") else b""
            o += n
        src = io.BytesIO(d[:8] + keep)
    with Image.open(src) as im:
        if im.width * im.height > 67_000_000:
            raise PackError(f"Textur zu groß: {path.name}")
        im = im.convert("RGBA")
        return im.width, im.height, im.tobytes()
