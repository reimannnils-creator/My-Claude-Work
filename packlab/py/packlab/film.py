"""Stills and films: recorded worlds, camera, HUD, the game's sound, and three looks: classic, Vibrant Visuals, original Java shader packs."""
import functools, hashlib, json, shutil, subprocess, tempfile, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

from . import far, packs, sound, take

ROOT = Path(__file__).resolve().parents[2]
SHOOT, EXPORT = ROOT / "engine/shoot.mjs", ROOT / "engine/export.mjs"
SHADERS, TAKES = packs.HOME / "shaderpacks", packs.HOME / "takes"
COMPLEMENTARY = "https://github.com/ComplementaryDevelopment/ComplementaryReimagined"
ENCODE = ["-c:v", "libx264", "-crf", "14", "-preset", "fast", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"]
RGB = "scale=in_range=full:out_range=tv:out_color_matrix=bt709"


# ---- what a scene file may leave open ----
def digest(s):
    """Changes with every file of the tested packs."""
    h = hashlib.sha1()
    for p in s.base + s.packs:
        for f in sorted(p.files):
            h.update(f"{f}:{(p.root / f).stat().st_size}:".encode())
            if p.kind == "bp" or f.endswith((".json", ".js")):
                h.update((p.root / f).read_bytes())
    return h.hexdigest()


def world(s, spec, seconds, fresh=False, say=print):
    """Take for a "world": recorded in Mojang's server, or the one recorded before with the same wishes."""
    from . import bds
    want = max(float(spec.get("seconds") or 0), seconds)
    key = hashlib.sha1(json.dumps([{k: v for k, v in spec.items() if k != "seconds"}, digest(s), bds.installed_dir() and bds.installed_dir().name], sort_keys=True).encode()).hexdigest()[:16]
    f = TAKES / f"{key}.json"
    if f.exists() and not fresh:
        t = take.load(f)
        if t["ticks"] / t["tps"] >= want:
            return t
    say(f"Aufnahme im Original-Server: {want:g} s …")
    t = take.record(s.stack, spec, want + 1, own=[p for p in s.base + s.packs])
    TAKES.mkdir(parents=True, exist_ok=True)
    take.save(t, f)
    return t


def ready(s, spec, seconds, base=None, say=print):
    """Scene file -> scene: takes by name, "world" recorded, time and weather of the take."""
    spec = dict(spec)
    if "world" in spec:
        spec["take"] = world(s, {**({"time": spec["time"] if isinstance(spec["time"], (int, float)) else spec["time"][0]["time"]} if spec.get("time") is not None else {}), **({"weather": spec["weather"]} if spec.get("weather") else {}), **spec.pop("world")}, (spec.get("from") or 0) + seconds + .5, say=say)
    if isinstance(spec.get("take"), str):
        p = Path(spec["take"])
        spec["take"] = take.load(p if p.is_absolute() or not base else Path(base) / p)
    if spec.get("take"):
        t = spec["take"]
        spec.setdefault("weather", t.get("weather", "clear"))
        spec["take"] = {k: v for k, v in t.items() if k != "entries"}
        long = t["ticks"] / t["tps"]
        if (spec.get("from") or 0) + seconds > long + .11:
            raise packs.PackError(f"Die Aufnahme ist nur {long:.1f} s lang, gebraucht werden {(spec.get('from') or 0) + seconds:.1f} s")
        if isinstance(spec.get("far"), (int, float)) and spec["far"] > 0:
            spec["far"] = far.prepare(t, spec["far"], own=[p for p in s.base + s.packs], say=say)
    return spec


JOB = ("seconds", "fps", "size", "hud", "sound", "shader", "shots", "look")


def plan(s, name, scene, out, still=False, base=None, say=print, **over):
    """Scene file plus wishes -> jobs, one per shot. Keys beside the scene itself: seconds, fps, size, hud, sound, shader, look, shots."""
    d = {**scene, **{k: v for k, v in over.items() if v is not None}}
    shots, at, res = [{}] if still else d.pop("shots", None) or [{}], d.get("from") or 0, []
    for own in shots:
        x = {**d, **own}
        path = (x.get("camera") or {}).get("path")
        n = 0 if still else float(x.get("seconds") or (max(k["t"] for k in path) if path else 6))
        x["from"] = own.get("from", at)  # the take runs on over a cut, and with it the sun
        if "time" not in own and x["from"]:
            x["since"] = x["from"]
        at = x["from"] + n
        res.append((x, n))
    if "world" in d or isinstance(d.get("take"), str):
        t = ready(s, {k: d[k] for k in ("world", "take", "time", "weather") if k in d}, max(x["from"] + (n or x.get("t") or 0) for x, n in res), base, say)["take"]
        for x, _ in res:
            if "world" not in x or x["world"] is d.get("world"):
                x.pop("world", None)
                x["take"] = t
    jobs = []
    for x, n in res:
        look = x.get("look") or ("shader" if x.get("shader") else "vv" if x.get("mode") == "vv" else "classic")
        if look not in ("classic", "vv", "shader"):
            raise packs.PackError(f"Look unbekannt: {look} (möglich: classic, vv, shader)")
        if look != "vv" and x.pop("far", None):
            say(f'Die Fernsicht ("far") gibt es nur im Look vv, im Look {look} endet das Gelände mit der Aufnahme')
        spec = ready(s, {k: v for k, v in x.items() if k not in JOB}, n, base, say)
        spec["mode"] = "vv" if look == "vv" else "classic"
        size = x.get("size") or (1280, 720)
        w, h = (max(64, int(v)) // 2 * 2 for v in (size.lower().split("x") if isinstance(size, str) else size))
        sh = x.get("shader")
        jobs.append({"name": name, "spec": spec, "w": w, "h": h, "t": spec.pop("t", 0) or 0, "duration": n, "fps": int(x.get("fps") or 30), "hud": x.get("hud") or None, "out": str(out),
                     "sound": x.get("sound", bool(spec.get("take") or spec.get("sounds") or spec.get("music"))) if n else False,
                     **({"shader": sh if isinstance(sh, dict) else {"pack": sh if isinstance(sh, str) else None}} if look == "shader" else {})})
    return jobs


# ---- shader packs ----
def shader_dir(name=None):
    """Folder of a Java shader pack: a path, a zip, a pack loaded before, or without a name Complementary Reimagined."""
    from . import shaderpack
    if name in (None, "", True, "complementary", "ComplementaryReimagined"):
        d = SHADERS / "ComplementaryReimagined"
        if not (d / "shaders").is_dir():
            raise packs.PackError("Complementary Reimagined fehlt noch. Laden mit: packlab setup --shader")
        return d
    p = Path(name)
    if p.is_dir():
        return p
    if p.is_file():
        return shaderpack.unpack(p, SHADERS)
    if (SHADERS / name).is_dir():
        return SHADERS / name
    raise packs.PackError(f"Shaderpack {name} nicht gefunden (Ordner, .zip oder einer von: {', '.join(x.name for x in SHADERS.glob('*')) or 'noch keiner geladen'})")


def fetch_shader():
    """Complementary Reimagined from its author's own page. Its licence allows using it and showing pictures, not passing it on: it stays in the local cache."""
    d = SHADERS / "ComplementaryReimagined"
    if not d.exists():
        SHADERS.mkdir(parents=True, exist_ok=True)
        subprocess.run(["git", "clone", "-q", "--depth", "1", COMPLEMENTARY, str(d)], check=True)
    return d


# ---- sound ----
def track(s, job, score, ends=(True, True)):
    """Stereo track of a job from the take's events, the animation cues and the sounds of the scene file. ends: soft start, soft end."""
    opt = job["sound"] if isinstance(job.get("sound"), dict) else {}
    spec, seconds, start = job["spec"], job["duration"], job["spec"].get("from") or 0
    snd = sound.Sounds(s.stack)
    t = spec.get("take")
    mid = np.array(t["center"] if t else [0, 0, 0], float)
    frames, fps = score["frames"], job["fps"]
    cues = [c for c in score["cues"] if c["kind"] == "sound"]
    extra = []
    for x in spec.get("sounds") or []:
        at = x.get("at")
        e = {**x, "t": x.get("t", 0) + start}
        if isinstance(at, (list, tuple)):
            e["at"] = list(mid + at)
        elif at is not None:
            e.pop("at")
            e["n"] = at if isinstance(at, int) else next((c["n"] for c in (t or {}).get("cast", []) if c["type"] in (at, "minecraft:" + at)), None)
        extra.append(e)
    if t:
        ev = sound.events({**t, "weather": spec.get("weather", t.get("weather"))}, snd, music=False, effects=[c for c in cues if "n" in c], extra=extra)
    else:
        ev = sound.events({"tps": 20, "ticks": round(seconds * 20), "cast": [], "events": []}, snd, extra=[*extra, *({"t": c["t"], "sound": sound.effect(snd, c["id"], c["effect"]), "at": c["at"]} for c in cues)])
    out = []
    for e in ev:
        e = dict(e, t=e["t"] - start)
        if e.get("loop"):
            e["loop"] = seconds + start
        if f := e.get("track"):
            e["track"] = lambda t, f=f: f(t + start)
        out.append(e)

    def ear(t):
        c = frames[min(len(frames) - 1, max(0, round(t * fps)))]["cam"]
        d = np.array(c["at"], float) - c["pos"]
        return np.array(c["pos"], float) + mid, (-d[2], 0, d[0]) if abs(d[0]) + abs(d[2]) > 1e-6 else (1, 0, 0)

    music = opt.get("music", spec.get("music"))
    if music:
        out.append({"t": -start, "sound": music if isinstance(music, str) else "music.game", "volume": 1.0, "pitch": 1.0, "pos": None, "who": None, "why": "music"})
    audio = sound.mix(out, ear, seconds, snd, volume=float(opt.get("volume", 1)), reach=float(opt.get("reach", 1)))
    fade = min(len(audio), 960)  # 20 ms against clicks
    r = np.linspace(0, 1, fade, dtype=np.float32)[:, None]
    if ends[0] and fade:
        audio[:fade] *= r
    if ends[1] and fade:
        audio[-fade:] *= r[::-1]
    if not len(audio) or np.abs(audio).max() < 1e-3:
        snd.note("Ton: In Hörweite der Kamera passiert nichts (Tiere hört man im Spiel 16 Blöcke weit). Näher heran oder \"sound\": {\"reach\": 2}")
    return audio, out, snd.notes


def mux(video, audio, out, seconds):
    """Sound to the finished pictures, cut or filled to their exact length ("-shortest" drops pictures when it copies them)."""
    n = round(seconds * 48000)
    audio = np.pad(audio[:n], ((0, max(0, n - len(audio))), (0, 0)))
    with tempfile.TemporaryDirectory(prefix="packlab-ton-") as d:
        w = Path(d) / "ton.wav"
        sound.write_wav(w, audio)
        ffmpeg("-i", video, "-i", w, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", out)


def ffmpeg(*a):
    r = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *map(str, a)], capture_output=True, text=True)
    if r.returncode:
        raise packs.PackError("ffmpeg: " + r.stderr.strip()[-300:])


# ---- rendering ----
def node(script, data, timeout=3600):
    r = subprocess.run(["node", str(script)], input=json.dumps(data), text=True, capture_output=True, timeout=timeout)
    return r


def shoot(app, s, jobs):
    """Jobs for the browser renderer."""
    r = node(SHOOT, {"url": app.url, "base": f"{app.url}/s/{s.id}", "jobs": jobs})
    out = [json.loads(x) for x in r.stdout.splitlines() if x.startswith("{")]
    if len(out) < len(jobs):
        raise packs.PackError("Render brach ab: " + r.stderr.strip()[-300:])
    return out


def export(app, s, job, times, folder, score=False):
    Path(folder).mkdir(parents=True, exist_ok=True)
    r = node(EXPORT, {"base": f"{app.url}/s/{s.id}", "spec": {**job["spec"], "duration": job.get("duration") or 0}, "w": job["w"], "h": job["h"], "times": times, "out": str(folder), "score": score})
    if r.returncode:
        raise packs.PackError("Szene lässt sich nicht aufbauen: " + next((x for x in r.stderr.splitlines() if "Error" in x), r.stderr.strip()[-300:]))
    return json.loads((Path(folder) / "scene.json").read_text())


def layers(app, s, job, frames, folder):
    """HUD pictures for frames made without a browser: function frame number, RGB array -> RGB array with the HUD on it."""
    from PIL import Image
    Path(folder).mkdir(parents=True, exist_ok=True)
    r = shoot(app, s, [{"name": "hud", "layers": [{"t": f["t"], "cam": f["cam"]} for f in frames], "hud": job["hud"], "w": job["w"], "h": job["h"], "center": (job["spec"].get("take") or {}).get("center"), "out": str(folder)}])[0]
    if not r["ok"]:
        raise packs.PackError("HUD: " + r["error"])
    keep = {}

    def put(i, px):
        k = r["at"][i]
        if k < 0:
            return px
        if k not in keep:
            keep.clear()
            keep[k] = [np.asarray(Image.open(Path(folder) / f"hud{k}_{c}.png").convert("RGB")).astype(np.int32) for c in ("black", "white")]
        b, w = keep[k]
        return np.clip(b + (px * (w - b) + 127) // 255, 0, 255).astype(np.uint8)
    return put, r["warnings"]


_gl = ThreadPoolExecutor(1)  # the graphics context belongs to one thread


@functools.lru_cache(4)
def _pack(path, profile, options):
    from . import shaderpack
    return shaderpack.ShaderPack(path, profile=profile, options=json.loads(options))


def java(app, s, job, say=print):
    """One still or film with an original Java shader pack."""
    from . import iris
    from PIL import Image
    sh = job["shader"] if isinstance(job["shader"], dict) else {"pack": job["shader"]}
    P = _pack(str(shader_dir(sh.get("pack"))), sh.get("profile"), json.dumps(sh.get("options") or {}, sort_keys=True))
    film, spec = job.get("duration") or 0, job["spec"]
    n = max(1, round(film * job["fps"])) if film else 1
    times = [i / job["fps"] for i in range(n)] if film else [job.get("t") or 0]
    dt, enc, pipe, notes, begun = 1 / (job.get("fps") or 30), None, None, [], time.time()
    opts = {"weather": spec.get("weather"), "run_time": not isinstance(spec.get("time"), list), **{k: spec[k] for k in ("rain", "moon", "day", "brightness", "clock") if k in spec}}
    with tempfile.TemporaryDirectory(prefix="packlab-java-") as tmp:
        j = export(app, s, job, times, Path(tmp) / "scene")
        put = None
        if job.get("hud"):
            put, notes = layers(app, s, job, j["frames"], Path(tmp) / "hud")
        W = iris.World(Path(tmp) / "scene", s.stack, P)
        pipe = iris.Pipeline(P, W, job["w"], job["h"], opts)
        for _ in range(int(spec.get("warm", iris.WARM))):
            pipe.frame(0, dt)
        try:
            if film:
                enc = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{job['w']}x{job['h']}", "-r", str(job["fps"]), "-i", "-", "-vf", RGB, *ENCODE, "-movflags", "+faststart", job["out"]], stdin=subprocess.PIPE)
            for i in range(n):
                pipe.frame(i, dt)
                px = pipe.picture()
                if put:
                    px = put(i, px)
                if film:
                    enc.stdin.write(px.tobytes())
                    if i and i % 60 == 0:
                        say(f"  {i}/{n} Bilder, noch etwa {(time.time() - begun) / i * (n - i):.0f} s")
                else:
                    Image.fromarray(px).save(job["out"])
        finally:
            if enc:
                enc.stdin.close()
                if enc.wait():
                    raise packs.PackError("ffmpeg konnte den Film nicht schreiben")
            pipe.close()
    return {"name": job["name"], "out": job["out"], "ok": True, "frames": n, "warnings": [*dict.fromkeys([*j["warnings"], *notes, *P.notes])], "gpu": "Mesa llvmpipe", "score": j}


def render(app, s, jobs, say=print):
    """jobs: [{name, spec | ui, w, h, t?, duration?, fps?, hud?, sound?, shader?, out}]"""
    plain, out = [j for j in jobs if not j.get("shader")], {}
    mute = lambda j: {k: v for k, v in j.items() if k != "sound"}
    for r, j in zip(shoot(app, s, [mute(j) for j in plain]) if plain else [], plain):
        out[r["name"], r["out"]] = r
    for j in jobs:
        try:
            if j.get("shader"):
                out[j["name"], j["out"]] = _gl.submit(java, app, s, j, say).result()
            r = out[j["name"], j["out"]]
            if j.get("sound") and j.get("duration") and r["ok"]:
                with tempfile.TemporaryDirectory(prefix="packlab-ton-") as d:
                    audio, ev, notes = track(s, j, r.get("score") or score(app, s, j))
                    quiet = Path(d) / "stumm.mp4"
                    shutil.move(j["out"], quiet)
                    mux(quiet, audio, j["out"], r["frames"] / j["fps"])
                r["sounds"] = len(ev)
                r["warnings"] = [*dict.fromkeys([*r.get("warnings", []), *notes])]
            r.pop("score", None)
        except (packs.PackError, OSError, subprocess.SubprocessError, ValueError, KeyError) as e:
            out[j["name"], j["out"]] = {"name": j["name"], "out": j["out"], "ok": False, "error": str(e) if isinstance(e, packs.PackError) else f"{type(e).__name__}: {e}"}
    return [out[j["name"], j["out"]] for j in jobs]


def score(app, s, j):
    with tempfile.TemporaryDirectory(prefix="packlab-ton-") as d:
        return export(app, s, j, [i / j["fps"] for i in range(max(1, round(j["duration"] * j["fps"])))], d, score=True)


def cut(app, s, jobs, out, say=print):
    """Shots one after the other as one film; sound runs on across a cut while the take does."""
    with tempfile.TemporaryDirectory(prefix="packlab-film-") as d:
        rs = render(app, s, [{**{k: v for k, v in j.items() if k != "sound"}, "out": str(Path(d) / f"{i}.mp4")} for i, j in enumerate(jobs)], say)
        if bad := next((r for r in rs if not r["ok"]), None):
            return {**bad, "out": str(out)}
        whole, n, notes = Path(d) / "film.mp4", 0, []
        join([r["out"] for r in rs], whole)
        if any(j.get("sound") for j in jobs):
            at = lambda j: j["spec"].get("from") or 0
            on = [i > 0 and abs(at(jobs[i - 1]) + jobs[i - 1]["duration"] - at(jobs[i])) < 1e-6 for i in range(len(jobs))] + [False]
            parts, quiet = [], "Ton: In Hörweite"
            for i, j in enumerate(jobs):
                if j.get("sound"):
                    a, ev, more = track(s, j, score(app, s, j), (not on[i], not on[i + 1]))
                    n, notes = max(n, len(ev)), notes + more
                else:
                    a = np.zeros((round(j["duration"] * 48000), 2), np.float32)
                k = round(rs[i]["frames"] / j["fps"] * 48000)
                parts.append(np.pad(a[:k], ((0, max(0, k - len(a))), (0, 0))))
            audio = np.concatenate(parts)
            if np.abs(audio).max() > 1e-3:  # one quiet shot is no fault
                notes = [n for n in notes if not n.startswith(quiet)]
            mux(whole, audio, out, sum(r["frames"] for r in rs) / jobs[0]["fps"])
        else:
            shutil.copyfile(whole, out)
    return {"name": jobs[0]["name"], "out": str(out), "ok": True, "frames": sum(r["frames"] for r in rs), "shots": len(jobs), "sounds": n, "warnings": [*dict.fromkeys([w for r in rs for w in r["warnings"]] + notes)], "gpu": rs[0]["gpu"]}


def join(parts, out):
    """Pictures of several files one after the other."""
    with tempfile.TemporaryDirectory(prefix="packlab-schnitt-") as d:
        f = Path(d) / "liste.txt"
        f.write_text("".join("file '" + str(Path(p).resolve()).replace("'", "'\\''") + "'\n" for p in parts), "utf-8")
        ffmpeg("-f", "concat", "-safe", "0", "-i", f, "-c", "copy", "-movflags", "+faststart", out)
