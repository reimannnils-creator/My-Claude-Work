"""Jobs shared by command line and web surface: check, server run, renders."""
import json, re, subprocess, tempfile, threading
from pathlib import Path

from . import checks, film, packs

ROOT = Path(__file__).resolve().parents[2]
SHOOT = ROOT / "engine/shoot.mjs"
_server_lock = threading.Lock()


def check(s):
    rep = checks.run(s.stack, s.dir)
    for f in ui_check(s)["findings"]:
        rep.add(f["level"], f["source"], f["message"], f["file"])
    return {"counts": rep.counts(), "findings": rep, "engine": checks.engine_index()["version"]}


def flat_textures(rp):
    """Own textures of one single colour that have no nine-slice data; the UI check looks at how they are stretched."""
    from PIL import Image
    out = set()
    for p in rp:
        for f in p.files:
            if f.startswith("textures/") and f.endswith(".png") and re.sub(r"\.png$", ".json", f) not in p.fileset:
                try:
                    with Image.open(p.root / f) as im:
                        if max(im.size) <= 64 and (c := im.convert("RGBA").getcolors(1)) and c[0][1][3]:
                            out.add(f[:-4])
                except (OSError, ValueError):
                    pass  # unreadable pictures are reported by the texture check
    return sorted(out)


def ui_check(s):
    """Screens a pack changes and faults in its JSON UI: {screens, findings}. Cached per session."""
    if not hasattr(s, "ui_result"):
        rp = [p for p in s.stack.layers["rp"] if not p.vanilla and not p.under]
        own = sorted({re.sub(r"\.(png|tga|jpe?g|json)$", "", f) for p in rp for f in p.files if f.startswith("textures/")})
        if not rp or not (own or any(f.startswith("ui/") for p in rp for f in p.files)):
            s.ui_result = {"screens": [], "findings": []}
            return s.ui_result
        tex = {re.sub(r"\.(png|tga|jpe?g)$", "", f) for p in s.stack.layers["rp"] for f in p.fileset if f.startswith("textures/") and not f.endswith(".json")}
        glob = [k for p in rp if "ui/_global_variables.json" in p.fileset for k in packs.load(p.root / "ui/_global_variables.json")]
        data = {"ui": s.stack.ui(), "lang": s.stack.lang("de_DE"), "textures": sorted(tex), "own": own, "own_globals": glob, "flat": flat_textures(rp)}
        r = subprocess.run(["node", str(SHOOT.with_name("uicheck.mjs"))], input=json.dumps(data), text=True, capture_output=True, timeout=120)
        s.ui_result = json.loads(r.stdout) if r.returncode == 0 else {"screens": [], "findings": [{"level": "warning", "source": "JSON-UI", "message": "Prüfung brach ab: " + r.stderr.strip()[-300:], "file": ""}]}
    return s.ui_result


def exercise(s):
    """Console commands that really use every own block, entity and structure in the server."""
    own = lambda key: [i for i, (n, _) in s.stack.catalog.get(key, {}).items() if not s.stack.layers["bp"][n].vanilla]
    out = ["tickingarea add 0 0 0 47 0 47 packlab"]
    out += [f"setblock {2 * (n % 20)} 1 {2 * (n // 20)} {b}" for n, b in enumerate(own("block")[:200])]
    out += [f"summon {e} {2 + 3 * (n % 14)} 2 {24 + 3 * (n // 14)}" for n, e in enumerate(own("bp_entity")[:60])]
    return out + [f"structure load {i} 0 40 0" for i in own("structure")[:30]]


def server(s, seconds=12, commands=(), accept_eula=False, use_all=False):
    """Loads the packs in the official server and returns its original content log."""
    from . import bds
    if not bds.installed_dir():
        bds.install(accept_eula=accept_eula)
    commands = (exercise(s) if use_all else []) + list(commands)
    with _server_lock:
        r = bds.run([p.root for p in s.base + s.packs if p.kind == "bp"], [p.root for p in s.base + s.packs if p.kind == "rp"], commands=commands, seconds=seconds, command_delay=min(.5, 12 / max(1, len(commands))))
    for e in r["entries"]:  # the raw text stays untouched, only the file column is derived
        f = re.search(r"[\w\-./]+\.(?:json|js|lang|mcstructure|mcfunction|png|tga)\b", e["message"]) or re.search(r"[\w\-./]+\.(?:json|js|lang|mcstructure|mcfunction|png|tga)\b", e["raw"].split("] ", 2)[-1])
        e["file"] = f[0] if f else ""
    return {**r, "commands": commands}


def render(app, s, jobs, say=print):
    """jobs: [{name, spec | ui, w, h, t?, duration?, fps?, hud?, sound?, shader?, out}]"""
    return film.render(app, s, jobs, say)


UI_FIRST = ("start", "hud", "inventar", "truhe", "pause", "chat")  # shown first when a pack changes many screens
DEVICES = {"desktop": (1920, 1080), "ipad": (2360, 1640), "handy": (2400, 1080), "konsole": (1920, 1080)}


def ui_jobs(s, out, screens=None, devices=("desktop",), size=None, state=None, **opts):
    """Render jobs for JSON-UI screens; without a list the ones the pack changes. opts: scale, less (GUI modifier), profile, lang, time, scene, background, tree."""
    res = []
    for n in screens or ui_check(s)["screens"]:
        for d in devices:
            if d not in DEVICES:
                raise packs.PackError(f"Gerät unbekannt: {d} (möglich: {', '.join(DEVICES)})")
            w, h = size or DEVICES[d]
            res.append({"name": f"ui-{n.replace('.', '-')}" + ("" if d == "desktop" else f"-{d}"), "w": w, "h": h, "out": str(Path(out) / f"ui-{n.replace('.', '-')}{'' if d == 'desktop' else '-' + d}.png"),
                        "ui": {"screen": n, "platform": d, "state": state or {}, **{k: v for k, v in opts.items() if v is not None}}})
    return res


def ui_screens():
    """Names of the screens that have sample data: {name: [Classic, Pocket]}."""
    r = subprocess.run(["node", "--input-type=module", "-e", f"import {{ SCREENS }} from {json.dumps((SHOOT.with_name('uidata.js')).as_uri())}; console.log(JSON.stringify(SCREENS))"], text=True, capture_output=True, timeout=30)
    return json.loads(r.stdout)


ARMOR = [{"item": "minecraft:iron_helmet", "damage": 40}, {"item": "minecraft:diamond_chestplate", "damage": 100}, {"item": "minecraft:iron_leggings"}, {"item": "minecraft:leather_boots", "damage": 30}]


def auto_objects(s):
    """What a pack adds, as named scenes: every block, entity, item and structure."""
    own = lambda key, kind: [i for i, (n, _) in s.stack.catalog.get(key, {}).items() if not s.stack.layers[kind][n].vanilla]
    scenes, x = {}, 0
    row = []
    for b in own("block", "bp"):
        scenes[f"block-{b.split(':')[1]}"] = {"objects": [{"block": b}]}
        row.append({"block": b, "pos": [-(len(row) % 8) * 2, 0, (len(row) // 8) * 2]})
    if len(row) > 1:
        scenes["bloecke-alle"] = {"objects": row, "camera": {"yaw": 20, "pitch": 28}}
    for e in own("entity", "rp"):
        scenes[f"entity-{e.split(':')[1]}"] = {"objects": [{"entity": e, "state": "idle"}]}
        scenes[f"entity-{e.split(':')[1]}-laufen"] = {"objects": [{"entity": e, "state": "walk"}], "_t": 0.35}
    for a in own("attachable", "rp"):
        scenes[f"attachable-{a.split(':')[1]}"] = {"objects": [{"entity": a}], "camera": {"yaw": 62, "pitch": 16}}
    for i in own("item", "bp"):
        scenes[f"item-{i.split(':')[1]}"] = {"objects": [{"item": i}], "camera": {"yaw": 20, "pitch": 8}}
    for i in own("structure", "bp"):
        scenes[f"struktur-{i.split(':')[1].replace('/', '-')}"] = {"objects": [{"structure": i}]}
    if not row:  # pure texture pack: show the blocks whose textures it replaces
        for n, b in enumerate(replaced_blocks(s.stack)[:64]):
            row.append({"block": b, "pos": [-(n % 8) * 2, 0, (n // 8) * 2]})
        if row:
            scenes["ersetzte-bloecke"] = {"objects": row, "camera": {"yaw": 15, "pitch": 38, "distance": 0.72 if len(row) > 16 else 1}}
    if "minecraft:player" in own("entity", "rp"):  # what the pack draws in front of the player's eye
        scenes["ich-sicht"] = {"meadow": True, "first_person": True, "armor": ARMOR}
    if any(own(k, "rp") for k in ("atmospherics", "lighting", "color_grading")):  # Vibrant Visuals settings: the sky over a day
        for n, side, t in (("tag", "west", 0), ("abend", "west", 0.225), ("nacht", "west", 0.5), ("morgen", "east", 0.775)):
            scenes[f"himmel-{n}"] = {"meadow": side, "mode": "vv", "time": t}
    return scenes


def replaced_blocks(stack):
    own = {f.rsplit(".", 1)[0] for p in stack.own if p.kind == "rp" for f in p.files if f.startswith("textures/")}
    terrain, blocks = {}, {}
    for _, j in stack.merged("textures/terrain_texture.json"):
        terrain.update(j.get("texture_data") or {})
    for _, j in stack.merged("blocks.json"):
        blocks.update(j)
    hit = {n for n, v in terrain.items() if any(f'"{t}"' in json.dumps(v) for t in own)} if own else set()
    names = lambda v: {v} if isinstance(v, str) else set(v.values()) if isinstance(v, dict) else set()
    return sorted(b if ":" in b else f"minecraft:{b}" for b, v in blocks.items() if isinstance(v, dict) and names(v.get("textures")) & hit)


def texture_sheet(s, out, cell=112):
    """Contact sheet of every own texture, scaled with exact nearest-neighbour pixels."""
    from PIL import Image, ImageDraw
    files = [(p, f) for p in s.packs if p.kind == "rp" for f in p.files if f.startswith("textures/") and f.endswith(packs.TEX_EXT)][:240]
    if not files:
        return None
    cols = min(10, len(files))
    im = Image.new("RGB", (cols * cell, -(-len(files) // cols) * (cell + 16)), (33, 36, 41))
    dr = ImageDraw.Draw(im)
    for i, (p, f) in enumerate(files):
        x, y = i % cols * cell, i // cols * (cell + 16)
        try:
            w, h, px = packs.texture_rgba(p.root / f)
        except Exception:
            continue
        t, k = Image.frombytes("RGBA", (w, h), px), (cell - 12) / max(w, h)
        size = (max(1, int(w * int(k))), max(1, int(h * int(k)))) if k >= 1 else (max(1, int(w * k)), max(1, int(h * k)))
        t = t.resize(size, Image.NEAREST if k >= 1 else Image.BOX)
        for cy in range(0, size[1], 8):
            for cx in range(0, size[0], 8):
                dr.rectangle((x + 6 + cx, y + 6 + cy, x + 5 + min(cx + 8, size[0]), y + 5 + min(cy + 8, size[1])), fill=(58, 62, 69) if (cx + cy) // 8 % 2 else (46, 49, 55))
        im.paste(t, (x + 6, y + 6), t)
        dr.text((x + 6, y + cell), f.rsplit("/", 1)[1].rsplit(".", 1)[0][:18], fill=(190, 195, 203))
    im.save(out)
    return out


# --- HTTP ------------------------------------------------------------------------------------
def handle(h, method, parts, q):
    app = h.app
    if parts == ["open"] and method == "POST":
        n = int(h.headers.get("Content-Length") or 0)
        if n > packs.LIMIT_BYTES:
            raise packs.PackError("Datei zu groß")
        with tempfile.NamedTemporaryFile(prefix="packlab-up-", suffix=".zip") as f:
            while n > 0 and (b := h.rfile.read(min(n, 1 << 20))):
                f.write(b)
                n -= len(b)
            f.flush()
            s = app.add(f.name, name=q.get("name", "Pack"))
        return h.send(_info(s))
    if parts == ["sessions"]:  # packs already open, e.g. from the command line
        return h.send([_info(s) for s in app.sessions.values()])
    s = app.sessions.get(q.get("s", ""))
    if not s:
        return h.send({"error": "Sitzung unbekannt"}, code=404)
    body = {}
    if method == "POST":
        body = json.loads(h.rfile.read(int(h.headers.get("Content-Length") or 0)) or b"{}")
    if parts == ["scenes"]:
        return h.send(auto_objects(s))
    if parts == ["ui"]:
        found = ui_check(s)["screens"]
        return h.send({"changed": sorted(found, key=lambda n: (UI_FIRST + tuple(found)).index(n)), "all": ui_screens(), "devices": DEVICES})
    if parts == ["check"] and method == "POST":
        return h.send(check(s))
    if parts == ["server"] and method == "POST":
        r = server(s, seconds=min(120, float(body.get("seconds", 12))), commands=[str(c) for c in body.get("commands", [])], accept_eula=body.get("eula") is True, use_all=body.get("all", True))
        return h.send({k: v for k, v in r.items() if k not in ("raw_stdout",)})
    if parts == ["render"] and method == "POST":
        length = float(body.get("duration") or 0)
        out = s.out / f"r{len(list(s.out.iterdir()))}.{'mp4' if length else 'png'}"
        w, h_ = _even(body.get("w", 1280)), _even(body.get("h", 720))
        if "ui" in body:
            jobs = [{"name": "web", "ui": body["ui"], "w": w, "h": h_, "t": float(body.get("t", 0)), "duration": min(length, 60), "fps": min(60, int(body.get("fps", 30))), "out": str(out)}]
        else:
            sh = body.get("shader")
            jobs = film.plan(s, "web", {**body["spec"], "t": 0 if length else float(body.get("t", 0))}, out, still=not length, size=(w, h_), seconds=min(length, 60) or None, fps=min(60, int(body.get("fps", 30))), hud=body.get("hud") or None,
                             sound=bool(body["sound"]) if "sound" in body else None, **({"look": "shader", "shader": {k: sh[k] for k in ("profile", "options") if k in sh}} if isinstance(sh, dict) else {}))
        return h.send({**render(app, s, jobs)[0], "out": out.name})
    if parts == ["record"] and method == "POST":
        spec = {k: v for k, v in (body.get("spec") or {}).items() if k in ("seed", "at", "biome", "structure", "size", "mobs", "flat", "time", "weather", "players", "commands")}
        t = film.take.record(s.stack, spec, min(60, max(1, float(body.get("seconds", 10)))) + .5, own=s.base + s.packs)
        return h.send({k: v for k, v in t.items() if k != "entries"})
    if parts[0] == "result" and len(parts) == 2 and (s.out / parts[1]).name == parts[1] and (s.out / parts[1]).is_file():
        p = s.out / parts[1]
        return h.send(p.read_bytes(), "video/mp4" if p.suffix == ".mp4" else "image/png")
    h.send({"error": "Nicht gefunden"}, code=404)


def _even(v):
    return max(64, min(3840, int(v))) // 2 * 2


def _info(s):
    return {"id": s.id, "name": s.name, "packs": [p.info() for p in s.packs]}
