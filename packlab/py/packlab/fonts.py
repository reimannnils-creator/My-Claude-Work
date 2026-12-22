"""Mojang's own Latin font for UI pictures: loaded once from the official client download, kept in the local cache only."""
import hashlib, io, json, struct, urllib.request, zipfile

from . import packs

FONT = packs.HOME / "font"
MANIFEST = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json"
HOSTS = ("https://piston-meta.mojang.com/", "https://piston-data.mojang.com/")


def _get(url, sha1=None):
    if not url.startswith(HOSTS):
        raise RuntimeError(f"Unerwartete Adresse: {url}")
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "PackLab"}), timeout=120) as r:
        data = r.read(200_000_000)
    if sha1 and hashlib.sha1(data).hexdigest() != sha1:
        raise RuntimeError(f"Prüfsumme passt nicht: {url}")
    return data


def install():
    """Copies the bitmap font sheets out of the official client file; nothing in it is executed."""
    if (FONT / "font.json").exists():
        return False
    m = json.loads(_get(MANIFEST))
    v = next(x for x in m["versions"] if x["id"] == m["latest"]["release"])
    c = json.loads(_get(v["url"], v["sha1"]))["downloads"]["client"]
    z = zipfile.ZipFile(io.BytesIO(_get(c["url"], c["sha1"])))
    base, out, todo = "assets/minecraft/", [], ["font/default.json"]
    FONT.mkdir(parents=True, exist_ok=True)
    while todo:
        for p in json.loads(z.read(base + todo.pop(0)))["providers"]:
            if p["type"] == "reference" and "unifont" not in p["id"]:
                todo.append(f"font/{p['id'].split(':')[-1]}.json")
            elif p["type"] == "bitmap":
                n = p["file"].split(":")[-1]
                (FONT / n.replace("/", "_")).write_bytes(z.read(f"{base}textures/{n}"))
                out.append({"file": n.replace("/", "_"), "chars": p["chars"], "height": p.get("height", 8), "ascent": p["ascent"]})
    (FONT / "font.json").write_text(json.dumps(out))
    return True


def providers():
    f = FONT / "font.json"
    return json.loads(f.read_text()) if f.exists() else []


def sheet(name):
    if name not in [p["file"] for p in providers()]:
        raise packs.PackError("Schriftbild unbekannt")
    w, h, px = packs.texture_rgba(FONT / name)
    return struct.pack("<II", w, h) + px
