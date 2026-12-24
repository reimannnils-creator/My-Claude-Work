"""Minecraft animations: scenes written in JavaScript (packlab/anim/scenes) become one offline HTML file, films and transparent overlays."""
import base64, io, json, os, random, re, shutil, subprocess, tempfile
from pathlib import Path

import numpy as np
from PIL import Image

from . import fonts, packs, sound

ROOT = Path(__file__).resolve().parents[2] / "anim"
LIB = packs.HOME / "anim"
RATE = 48000


def install():
    """three.js, esbuild and the caption font, pinned in package.json, kept in the local cache."""
    LIB.mkdir(parents=True, exist_ok=True)
    pins = (ROOT / "package.json").read_text()
    if (LIB / "package.json").exists() and (LIB / "package.json").read_text() == pins and (LIB / "node_modules/three").exists():
        return False
    (LIB / "package.json").write_text(pins)
    subprocess.run(["npm", "install", "--no-audit", "--no-fund", "--silent"], cwd=LIB, check=True)
    return True


def _esbuild(entry, out, *flags):
    env = {**os.environ, "NODE_PATH": str(LIB / "node_modules")}
    r = subprocess.run([str(LIB / "node_modules/.bin/esbuild"), str(entry), "--bundle", f"--outfile={out}", "--log-level=warning", *flags], env=env, capture_output=True, text=True)
    if r.returncode:
        raise packs.PackError(r.stderr.strip()[:3000])


def scene_path(name):
    p = Path(name)
    p = p if p.suffix == ".js" else ROOT / "scenes" / f"{name}.js"
    if not p.is_file():
        raise packs.PackError(f"Szene fehlt: {name}")
    return p.resolve()


def bundle(names, tmp):
    """The code for the page and what the scenes need: pictures, models, sounds."""
    paths = [scene_path(n) for n in names]
    keys = [p.stem for p in paths]
    imports = "".join(f"import s{i} from {json.dumps(str(p))};\n" for i, p in enumerate(paths))
    table = "{" + ",".join(f"{json.dumps(k)}: s{i}" for i, k in enumerate(keys)) + "}"
    page, info = tmp / "page.js", tmp / "info.js"
    page.write_text(f"import {{ boot }} from {json.dumps(str(ROOT / 'play.js'))};\n{imports}boot({table});\n")
    info.write_text(f"import {{ BLOCK }} from {json.dumps(str(ROOT / 'index.js'))};\n{imports}const S = {table};\nconst f = (k, v) => typeof v === 'function' ? undefined : v;\n"
                    "for (const s of Object.values(S)) for (const b of s.blocks || []) { if (!BLOCK[b]) throw new Error('Block unbekannt: ' + b); for (const [k, v] of Object.entries(BLOCK[b])) if (typeof v === 'string') (s.img ||= []).push(...(v === 'grass+' ? ['grass_side', 'dirt'] : v.endsWith('!') ? [] : [v.replace('*', '')]).map(x => 'blocks/' + x)); }\n"
                    "console.log(JSON.stringify(S, f));\n")
    _esbuild(page, tmp / "page.out.js", "--format=iife", "--minify-whitespace", "--minify-syntax", "--charset=utf8", "--legal-comments=inline")
    _esbuild(info, tmp / "info.out.mjs", "--format=esm", "--platform=node")
    r = subprocess.run(["node", str(tmp / "info.out.mjs")], capture_output=True, text=True)
    if r.returncode:
        raise packs.PackError(r.stderr.strip()[-3000:])
    return (tmp / "page.out.js").read_text(), json.loads(r.stdout)


def _picture(stack, key):
    """A texture as data address. Packs of the stack lie above Mojang's files."""
    for ext in (".png", ".tga"):
        f = stack.path("rp", f"textures/{key}{ext}")
        if f:
            im = Image.open(f).convert("RGBA")
            b = io.BytesIO()
            im.save(b, "PNG", optimize=True)
            return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode()
    raise packs.PackError(f"Bild fehlt in Mojangs Dateien: textures/{key}")


def glyphs():
    """Every character of the game's font as [width, rows, bits per row, distance from the line's top]."""
    out = {}
    for p in fonts.providers():
        im = Image.open(fonts.FONT / p["file"]).convert("RGBA")
        a = np.array(im)[..., 3] > 0
        rows, cols = len(p["chars"]), len(p["chars"][0])
        h, w = a.shape[0] // rows, a.shape[1] // cols
        for y, line in enumerate(p["chars"]):
            for x, c in enumerate(line):
                if c in "\0 " or c in out:
                    continue
                g = a[y * h:(y + 1) * h, x * w:(x + 1) * w]
                if not g.any():
                    continue
                n = int(np.flatnonzero(g.any(0)).max()) + 1
                out[c] = [n, h, [int("".join("1" if v else "0" for v in r[:n]), 2) for r in g], 7 - p["ascent"]]
    return out


# ---- sound ----
def _shape(n, up, down):
    e = np.ones(n)
    a, b = min(n, int(up * RATE)), min(n, int(down * RATE))
    e[:a] *= np.linspace(0, 1, a) ** 1.5 if a else 1
    e[n - b:] *= np.linspace(1, 0, b) ** 1.5 if b else 1
    return e


def _swept(noise, freq, q=1.2):
    """Noise through a band filter whose centre moves (state variable filter)."""
    out, lo, band = np.empty_like(noise), 0.0, 0.0
    f = 2 * np.sin(np.pi * np.minimum(freq, RATE / 6.5) / RATE)
    for i in range(len(noise)):
        hi = noise[i] - lo - band / q
        band += f[i] * hi
        lo += f[i] * band
        out[i] = band
    return out


def synth(kind, e, rng):
    d = float(e.get("dur", {"whoosh": .35, "boom": 1.4, "rise": 1.0, "hit": .25, "shine": 1.2, "tick": .05, "sub": .8, "night": 4}.get(kind, .5)))
    n = int(d * RATE)
    t = np.arange(n) / RATE
    k = t / d
    if kind == "whoosh":
        lo, hi = e.get("from", 300), e.get("to", 2600)
        x = _swept(rng.standard_normal(n), lo + (hi - lo) * np.sin(np.pi * k) ** 1.4) * np.sin(np.pi * k) ** 2 * .5
    elif kind == "rise":
        x = _swept(rng.standard_normal(n), 200 + 5200 * k ** 2.2, 2.5) * k ** 2 * .45 * _shape(n, 0, .02)
    elif kind == "boom":
        x = np.sin(2 * np.pi * np.cumsum(36 + 90 * np.exp(-t * 16)) / RATE) * np.exp(-t * 3.4) * .95 + _swept(rng.standard_normal(n), 900 * np.exp(-t * 9) + 60) * np.exp(-t * 7) * .5
        x = np.tanh(x * 1.5) * _shape(n, .002, .1)
    elif kind == "sub":
        x = np.sin(2 * np.pi * np.cumsum(e.get("hz", 52) * (1 - .35 * k)) / RATE) * _shape(n, .01, d * .8) * .8
    elif kind == "hit":
        x = np.tanh((np.sin(2 * np.pi * np.cumsum(70 + 320 * np.exp(-t * 45)) / RATE) * np.exp(-t * 14) + rng.standard_normal(n) * np.exp(-t * 60) * .5) * 1.6) * _shape(n, .001, .05) * .8
    elif kind == "shine":
        x = sum(np.sin(2 * np.pi * f * t + i) * np.exp(-t * (2.2 + i * .7)) for i, f in enumerate((1568, 2093, 2637, 3136, 4186))) * .09 * _shape(n, .02, .2)
    elif kind == "tick":
        x = np.sin(2 * np.pi * 2300 * t) * np.exp(-t * 140) * .4
    elif kind == "night":  # quiet wind with two crickets, one on each side
        f = np.fft.rfftfreq(n, 1 / RATE)
        wind = [np.fft.irfft(np.fft.rfft(rng.standard_normal(n)) / (1 + (f / 260) ** 2) * (f > 60), n) for _ in "LR"]
        x = np.stack([w / (w.std() or 1) * .006 * (1 + .45 * np.sin(2 * np.pi * t / 7.3 + i)) for i, w in enumerate(wind)], 1)
        for side, hz, every, start in ((0, 4150, 1.31, .4), (1, 4480, 1.77, 1.1)):
            u = (t + start) % every
            chirp = np.sin(2 * np.pi * hz * t) * np.clip(np.sin(2 * np.pi * u / .052), 0, 1) ** 2 * (u < .26) * np.sin(np.pi * np.minimum(u, .26) / .26)
            x += chirp[:, None] * np.array([.011, .004] if side == 0 else [.004, .011])
        return x * _shape(n, min(1, d / 4), min(1, d / 4))[:, None]
    else:
        raise packs.PackError(f"Unbekannter Klang: {kind}")
    return np.stack([x, x], 1)


def mix(events, dur, stack, say=print):
    """All events on one stereo track. An event is {t, id | syn, vol, pitch, pan, seed, cut}."""
    S, out = sound.Sounds(stack), np.zeros((int((dur + .02) * RATE), 2))
    for i, e in enumerate(events):
        rng, vol, pitch = random.Random(f"{e.get('id') or e.get('syn')}{e.get('seed', i)}"), float(e.get("vol", 1)), float(e.get("pitch", 1))
        if e.get("syn"):
            pcm = synth(e["syn"], e, np.random.default_rng(int(e.get("seed", i)) + 1))
        else:
            got = S.pick(e["id"], rng)
            if not got:
                continue
            path, v, p, _ = got
            data = S.pcm(path)
            if data is None:
                continue
            rate, raw = data
            raw = np.asarray(raw, dtype=np.float64)
            raw = raw if raw.ndim == 2 else np.stack([raw, raw], 1)
            raw = raw[:, :2] if raw.shape[1] > 1 else np.repeat(raw, 2, 1)
            step = rate / RATE * p * pitch
            pos = np.arange(0, len(raw) - 1, step)
            pcm = np.stack([np.interp(pos, np.arange(len(raw)), raw[:, c]) for c in (0, 1)], 1) * v
        if e.get("cut"):
            n = min(len(pcm), int(e["cut"] * RATE))
            pcm = pcm[:n] * _shape(n, 0, min(.15, e["cut"] / 2))[:, None]
        pan = float(e.get("pan", 0))
        a = int(e["t"] * RATE)
        b = min(len(out), a + len(pcm))
        if b > max(0, a):
            o = max(0, -a)
            out[max(0, a):b] += pcm[o:o + b - max(0, a)] * vol * np.array([min(1, 1 - pan), min(1, 1 + pan)])
    for note in S.notes:
        say(note)
    return limit(out)


def limit(x, top=.8, block=32, release=.09):
    """Turns loud moments down just before they come and lets go slowly, so that hits stay round and nothing clips."""
    n = -(-len(x) // block)
    peak = np.abs(np.pad(x, ((0, n * block - len(x)), (0, 0)))).reshape(n, -1).max(1)
    if peak.max(initial=0) <= top:
        return x
    ahead = int(.006 * RATE / block)
    near = np.max([np.pad(peak, (ahead, ahead))[i:i + n] for i in range(2 * ahead + 1)], 0)
    want, g, now, up = np.minimum(1, top / np.maximum(near, 1e-9)), np.empty(n), 1.0, 1 - np.exp(-block / RATE / release)
    for i, w in enumerate(want):
        now = w if w < now else now + (w - now) * up
        g[i] = now
    g = np.convolve(np.pad(g, ahead, mode="edge"), np.ones(2 * ahead + 1) / (2 * ahead + 1), "valid")  # no step in the gain
    return np.clip(x * np.interp(np.arange(len(x)), (np.arange(n) + .5) * block, g)[:, None], -.9, .9)


def track(events, dur, stack, out, say=print):
    x = mix(events, dur, stack, say)
    if not str(out).endswith((".m4a", ".mp4")):
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-", str(out)], input=x.astype("<f4").tobytes(), check=True)
        return out
    for _ in range(3):  # AAC draws hard hits a little higher than they were: listen to the result and turn it down where needed
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-", "-c:a", "aac", "-b:a", "224k", str(out)], input=x.astype("<f4").tobytes(), check=True)
        got = np.frombuffer(subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(out), "-f", "f32le", "-"], capture_output=True, check=True).stdout, "<f4")
        peak = float(np.abs(got).max(initial=0))
        if peak <= .891:  # -1 dBFS
            break
        x = limit(x, float(np.abs(x).max()) * .86 / peak)
    return out


# ---- page ----
def scenes():
    """name -> group and title of every scene that comes with PackLab, in the order of the gallery."""
    order = ("Nachgemacht: ganze Filme", "Nachgemacht: Clips", "Nachgemacht: Einstellungen", "Player-Kill mit Mace", "Neu")
    got = {}
    for f in (ROOT / "scenes").glob("*.js"):
        m = re.search(r"title: '([^']*)', group: '([^']*)'", f.read_text())
        if m:
            got[f.stem] = (m[2], m[1])
    return dict(sorted(got.items(), key=lambda x: (order.index(x[1][0]) if x[1][0] in order else 9, x[1][1])))


def build(names, out, stack, title="Minecraft-Animationen", sounds=True, texts=None, say=print):
    """One HTML file with the scenes. texts: {name of a text: new words}, for every scene that has it."""
    install()
    fonts.install()
    with tempfile.TemporaryDirectory(prefix="packlab-anim-") as d:
        code, info = bundle(names, Path(d))
        imgs = sorted({k for s in info.values() for k in s.get("img") or []})
        geo = sorted({k for s in info.values() for k in s.get("geo") or []})
        data = {"img": {k: _picture(stack, k) for k in imgs}, "font": glyphs(), "geo": {}, "fonts": [], "sound": {}, "text": {k: {a: b for a, b in (texts or {}).items() if a in (s.get("text") or {})} for k, s in info.items()}}
        lost = set(texts or {}) - {a for s in info.values() for a in s.get("text") or {}}
        if lost:
            raise packs.PackError(f"Diesen Text hat keine der Szenen: {', '.join(sorted(lost))}. Es gibt: {', '.join(sorted({a for s in info.values() for a in s.get('text') or {}})) or 'keinen'}")
        for k in geo:
            f = next((p for e in (".geo.json", ".json") if (p := stack.path("rp", f"models/{k}{e}"))), None)
            if not f:
                raise packs.PackError(f"Modell fehlt: {k}")
            data["geo"][k] = packs.load(f)
        for w in sorted({w for s in info.values() for w in s.get("sans") or []}):
            f = LIB / f"node_modules/@fontsource/montserrat/files/montserrat-latin-{w}-normal.woff2"
            data["fonts"].append({"name": "Sans", "weight": w, "url": "data:font/woff2;base64," + base64.b64encode(f.read_bytes()).decode()})
        for k, s in info.items():
            if sounds and s.get("sound"):
                f = track(s["sound"], s["dur"] + s.get("tail", 0), stack, Path(d) / "t.m4a", say)
                data["sound"][k] = "data:audio/mp4;base64," + base64.b64encode(f.read_bytes()).decode()
        html = (ROOT / "page.html").read_text()
        for a, b in (("%TITLE%", title), ("%ASSETS%", json.dumps(data, separators=(",", ":")).replace("</", "<\\/")), ("%CODE%", code.replace("</script", "<\\/script"))):
            html = html.replace(a, b)
        Path(out).write_text(html)
    return info


def shoot(page, jobs, say=print):
    res = []
    with subprocess.Popen(["node", str(ROOT / "shoot.mjs")], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True) as p:
        p.stdin.write(json.dumps({"file": str(page), "jobs": jobs}))
        p.stdin.close()
        for line in p.stdout:
            r = json.loads(line)
            say(" ".join(f"{k}={v}" for k, v in r.items()))
            res.append(r)
    return res


def film(name, page, info, out, stack, size=None, samples=None, clear=False, lanes=2, crf=14, say=print):
    """One scene as MP4, or as ProRes 4444 with transparency (clear)."""
    s = info[name]
    w, h = size or (s["w"], s["h"])
    n = round(s["dur"] * s["fps"])
    with tempfile.TemporaryDirectory(prefix="packlab-anim-") as d:
        raw = Path(d) / ("a.mov" if clear else "a.mp4")
        t = track(s["sound"], s["dur"], stack, Path(d) / "t.m4a", say) if s.get("sound") else None  # before the slow part, so that a wrong name shows at once
        r = shoot(page, [{"scene": name, "out": str(raw), "w": w, "h": h, "fps": s["fps"], "samples": samples or s.get("samples", 16), "from": 0, "to": n, "clear": clear, "lanes": lanes, "crf": crf}], say)
        if not (r and r[-1].get("ok")):
            raise packs.PackError(f"Aufnahme fehlgeschlagen: {name}")
        if t:
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(raw), "-i", str(t), "-c", "copy", "-shortest", *([] if clear else ["-movflags", "+faststart"]), str(out)], check=True)
        else:
            shutil.copy(raw, out)
    return out
