"""Record a take in Mojang's own server: real terrain, and mobs moved by the game's own AI, tick by tick."""
import base64, gzip, json, math, re, shutil, tempfile
from pathlib import Path

from . import bds, packs

RECORDER = Path(__file__).resolve().parents[2] / "recorder"
TPS = 20
FLAGS = ("ground", "water", "sneak", "sprint", "swim", "sleep", "climb", "fall", "target")
WEATHER = ("clear", "rain", "thunder")
_NEAR = re.compile(r"(-?\d+), (?:\(y\?\)|-?\d+), (-?\d+)")
_FOR = re.compile(r"PACKLAB (\w+) (.*)$")


def clock(time):
    """Scene time (place of the sun: 0 noon, .25 sunset, .5 midnight; or ticks above 1) -> ticks of the game day (0 sunrise, 6000 noon)."""
    if time > 1:
        return round(time) % 24000
    lo, hi = 0.0, 1.0
    for _ in range(40):  # the sun does not run evenly, see sunAt in engine/camera.js
        m = (lo + hi) / 2
        lo, hi = (m, hi) if m + (.5 - math.cos(m * math.pi) / 2 - m) / 3 < time % 1 else (lo, m)
    return round((lo * 24000 + 6000) % 24000)


def properties(stack):
    """Own entity properties of every behaviour pack: {entity: [names]}; scripts can only ask for them by name."""
    out = {}
    for i, (n, f) in stack.catalog.get("bp_entity", {}).items():
        try:
            d = packs.load(stack.layers["bp"][n].root / f)["minecraft:entity"]["description"].get("properties")
        except Exception:
            continue
        if d:
            out[i] = list(d)
    return out


def record(stack, spec, seconds, own=(), log=None):
    """spec: {seed, at: [x, z], biome, structure, size: [x, z], mobs, commands, cues, time, weather, warmup, y}. Returns the take."""
    size = [max(16, min(384, int(v) // 16 * 16)) for v in spec.get("size") or (112, 112)]
    if spec.get("weather", "clear") not in WEATHER:
        raise packs.PackError(f"Wetter unbekannt: {spec['weather']} (möglich: {', '.join(WEATHER)})")
    full = lambda i: i if ":" in i else "minecraft:" + i
    spec = {**spec, "mobs": [{**m, "type": full(m["type"])} for m in spec.get("mobs") or []]}
    for k in ("biome", "structure"):
        if spec.get(k):
            spec[k] = full(re.sub(r"^(?:minecraft:)?village_\w+$", "village", spec[k]))  # Bedrock knows only one name for all villages
    ticks = max(1, round(seconds * TPS)) + 2
    if spec.get("player"):  # one player is the short form of a list of one
        spec = {**spec, "players": [spec["player"], *spec.get("players", [])]}
    names = [p.get("name") or "Steve" for p in spec.get("players") or []]
    if len(set(names)) != len(names) or any(not re.fullmatch(r"[\w ]{1,16}", n) for n in names):
        raise packs.PackError(f"Spielernamen müssen verschieden sein, 1 bis 16 Buchstaben, Ziffern, _ oder Leerzeichen: {names}")
    cfg = {**{k: spec[k] for k in ("mobs", "commands", "spawning", "empty", "dimension", "y", "seed_mobs", "players", "route") if k in spec}, "size": size, "ticks": ticks, "warmup": round(spec.get("warmup", 3) * TPS), "clock": spec.get("clock", clock(spec.get("time", .1))),
           **({"void": True, "y": spec.get("y") or [-64, -48]} if spec.get("type") == "void" else {}),
           "weather": spec.get("weather", "clear"), "cues": [{"tick": round(c["t"] * TPS), "command": c["command"]} for c in spec.get("cues") or []], "properties": properties(stack)}
    raw = {"who": {}, "traits": [], "events": [], "pal": {}, "rows": [], "frames": [], "notes": []}
    state = {"asked": False}

    def reply(line):
        if (m := _NEAR.search(line)) and state["asked"] and "PACKLAB" not in line:
            state["asked"] = False
            return "scriptevent packlab:go " + json.dumps({"x": int(m[1]), "z": int(m[2])})
        if state["asked"] and re.search(r"could not (be )?(find|found|locate)|Unable to find|Syntax error|no valid structure", line, re.I):
            state["asked"] = False
            raw["notes"].append(f"Ort nicht gefunden ({spec.get('structure') or spec.get('biome')}), aufgenommen am Weltursprung. Anderer seed oder Name hilft: " + line.split("] ", 1)[-1])
            return "scriptevent packlab:go {}"
        if not (m := _FOR.search(line)):
            return None
        kind, x = m[1], json.loads(m[2])
        if kind == "READY":
            raw["seed"] = x["seed"]
            for what in ("structure", "biome"):
                if spec.get(what):
                    state["asked"] = True
                    return (f"execute in {spec['dimension']} run " if spec.get("dimension") else "") + f"locate {what} {spec[what]}"
            at = spec.get("at")
            return "scriptevent packlab:go " + json.dumps({"x": at[0], "z": at[1]} if at else {})
        if kind == "WHO":
            raw["who"][x["n"]] = x
        elif kind == "TRAIT":
            raw["traits"].append(x)
        elif kind == "EVENT":
            raw["events"].append(x)
        elif kind == "PAL":
            raw["pal"][x[0]] = x[1:]
        elif kind == "SET":
            raw["set"] = x
        elif kind == "ROW":
            raw["rows"].append((x, []))
        elif kind == "RLE":
            raw["rows"][-1][1].extend(x)
        elif kind == "TICKS":
            raw["frames"].extend(x)
        elif kind in ("NOTE", "FAIL"):
            raw["notes"].append(x)
        return None

    from . import commands
    kind = commands.world_type(spec.get("type"))
    seed = None if spec.get("flat") or kind == "void" or isinstance(kind, list) or kind == "flat" else int(spec.get("seed", 1))
    with tempfile.TemporaryDirectory(prefix="packlab-rec-") as tmp:
        d = Path(tmp) / "rec"
        shutil.copytree(RECORDER, d)
        (d / "scripts/config.js").write_text("export const config = " + json.dumps(cfg) + ";", "utf-8")
        if spec.get("players"):  # the simulated player needs the test module, which only comes with the beta of the script API
            m = json.loads((d / "manifest.json").read_text("utf-8"))
            m["dependencies"] = [{"module_name": f"@minecraft/{n}", "version": "beta"} for n in ("server", "server-gametest")]
            (d / "manifest.json").write_text(json.dumps(m), "utf-8")
            shutil.copy(d / "player.js", d / "scripts/player.js")
        r = bds.run([p.root for p in own if p.kind == "bp"] + [d], [p.root for p in own if p.kind == "rp"], seconds=60 + ticks / TPS + size[0] * size[1] / 250, until=("PACKLAB DONE", "PACKLAB FAIL", "Plugin [PackLab Aufnahme"), seed=seed, reply=reply, world_type=kind)
    if "set" not in raw or not raw["frames"]:
        bad = [e["message"] for e in r["entries"] if e["level"] == "error"][:3]
        raise packs.PackError("Aufnahme im Server gelang nicht: " + "; ".join([*map(str, raw["notes"]), *bad] or ["kein Gelände geladen"]))
    take = assemble(raw, r["version"])
    take.update(time=spec.get("time", .1), weather=cfg["weather"], entries=[e for e in r["entries"] if "PACKLAB" not in e["raw"] and e["level"] in ("error", "warning")])
    return take


def assemble(raw, version=""):
    """Lines of the recorder -> one take: blocks as palette indices, one track of positions per mob."""
    import numpy as np
    s = raw["set"]
    sx, sy, sz = s["size"]
    vol = np.zeros((sx, sz, sy), np.uint16)
    for (x, z, _), rle in raw["rows"]:
        a = np.asarray(rle, np.int64).reshape(-1, 2)
        nx, nz = min(16, sx - x), min(16, sz - z)
        vol[x:x + nx, z:z + nz] = np.repeat(a[:, 0], a[:, 1]).reshape(nx, nz, sy)
    palette = [{"id": "minecraft:air", "states": {}, "wet": 0}] + [{"id": raw["pal"][i][0], "states": raw["pal"][i][1], "wet": raw["pal"][i][2]} for i in sorted(raw["pal"])]
    cast = {}
    for t, *row in raw["frames"]:
        for n, *v in row:
            c = cast.setdefault(n, {"n": n, "type": raw["who"].get(n, {}).get("type", "minecraft:pig"), **({"name": raw["who"][n]["name"]} if raw["who"].get(n, {}).get("name") else {}), "from": t, "track": []})
            while len(c["track"]) < t - c["from"]:  # a tick without the mob, e.g. outside the set for a moment
                c["track"].append(c["track"][-1])
            c["track"].append(v)
    for c in cast.values():
        c["traits"] = [[t, p] for t, n, p in raw["traits"] if n == c["n"]]
        c["body"] = body_yaw(c["track"])
    return {"format": 1, "version": version, "seed": raw.get("seed", ""), "tps": TPS, "ticks": len(raw["frames"]), "origin": s["origin"], "size": s["size"], "center": s["center"], "biomes": s["biomes"], "palette": palette,
            "blocks": base64.b64encode(gzip.compress(vol.tobytes(), 6)).decode(), "cast": sorted(cast.values(), key=lambda c: c["n"]), "events": raw["events"], "notes": raw["notes"]}


def body_yaw(track):
    """The server only knows where a mob looks. Body follows like in the client: it turns into the way it walks and trails the head when standing."""
    out, still = [], 0
    wrap = lambda a: (a + 180) % 360 - 180
    body = track[0][3]
    for i, r in enumerate(track):
        p = track[i - 1] if i else r
        dx, dz = r[0] - p[0], r[2] - p[2]
        head = r[4]
        if dx * dx + dz * dz > 2.5e-4:
            way = math.degrees(math.atan2(-dx, dz))
            body = wrap(body + wrap((way if abs(wrap(way - head)) < 100 else r[3]) - body) * .3)
            still = 0
        else:
            still += 1
            if still > 10:
                body = wrap(body + wrap(head - body) * min(1, (still - 10) / 10) * .3)
        d = max(-75, min(75, wrap(head - body)))  # a head never turns further than its neck
        body = wrap(head - d)
        out.append(round(body, 1))
    return out


def blocks(take):
    """Palette indices [x, z, y] of a take."""
    import numpy as np
    sx, sy, sz = take["size"]
    return np.frombuffer(gzip.decompress(base64.b64decode(take["blocks"])), np.uint16).reshape(sx, sz, sy)


def save(take, path):
    Path(path).write_text(json.dumps(take, ensure_ascii=False, separators=(",", ":")), "utf-8")


def load(path):
    t = json.loads(Path(path).read_text("utf-8"))
    if t.get("format") != 1 or "cast" not in t:
        raise packs.PackError(f"{path} ist keine PackLab-Aufnahme")
    return t
