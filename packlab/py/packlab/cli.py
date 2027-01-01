"""packlab: check, load in the original server, take pictures and films of Bedrock add-ons."""
import argparse, base64, html, json, os, re, subprocess, sys, tempfile, threading, time
from pathlib import Path

from . import api, checks, packs
from .web import App

UI_MAX = 8  # screens the test shows when a pack changes many
LV = {"error": "\033[31mFehler \033[0m", "warning": "\033[33mWarnung\033[0m", "info": "Hinweis"}


def show(findings, limit=60):
    groups = {}  # the same message for many files is one line; hints that only name another file as well
    for f in findings:
        groups.setdefault((f["level"], f["source"], re.sub(r"\S*[/.]\S+", "…", f["message"]) if f["level"] == "info" else f["message"]), []).append(f)
    for (level, source, _), fs in list(groups.items())[:limit]:
        f, message = fs[0], fs[0]["message"]
        print(f"  {LV[level]} {source}: {message}" + (f"  [{f['file']}{':' + str(f['line']) if f['line'] else ''}{f' und {len(fs) - 1} weitere' if len(fs) > 1 else ''}]" if f["file"] else ""))
    if len(groups) > limit:
        print(f"  … und {len(groups) - limit} weitere (vollständig im Bericht)")


def show_log(r, limit=60):
    print(f"Original-Server {r['version']}: {'geladen' if r['started'] else 'NICHT gestartet'}, {json.dumps(r['summary']['levels'], ensure_ascii=False)}")
    for e in [e for e in r["entries"] if e["level"] in ("error", "warning")][:limit]:
        print("  " + e["raw"].rstrip().replace("\n", "\n    "))


def pairs(items, option):
    """["name=value"] -> {name: value}; values are JSON, anything else stays text."""
    res = {}
    for x in items:
        k, eq, v = x.partition("=")
        if not eq:
            raise packs.PackError(f"{option} braucht name=wert: {x}")
        try:
            res[k] = json.loads(v)
        except ValueError:
            res[k] = v
    return res


def wishes(a):
    """Command line -> keys of a scene file."""
    look = {}
    if getattr(a, "shader", None) is not None or getattr(a, "shader_profile", None) or getattr(a, "shader_option", None):
        look = {"look": "shader", "shader": {k: v for k, v in (("pack", a.shader or None), ("profile", a.shader_profile), ("options", pairs(a.shader_option or [], "--shader-option"))) if v}}
    elif a.vv:
        look = {"look": "vv"}
    hud = getattr(a, "hud", None)
    if hud is not None:
        look["hud"] = hud if isinstance(hud, bool) else packs.load(hud)
    for k in ("sound", "take"):
        if getattr(a, k, None) is not None:
            look[k] = str(Path(a.take).resolve()) if k == "take" else a.sound
    return look


def jobs_for(s, a, out):
    """[(name, jobs)]: one still or film each; several jobs are the shots of one film."""
    is_film = a.cmd == "film"
    say = lambda *x: print(*x, flush=True)
    if a.scene:
        specs, base = {Path(a.scene).stem: packs.load(a.scene)}, Path(a.scene).resolve().parent
    elif getattr(a, "take", None):
        specs, base = {Path(a.take).stem: {}}, None
    else:
        specs, base = api.auto_objects(s), None
        if a.only:
            specs = {k: v for k, v in specs.items() if a.only in k}
    if not specs:
        raise packs.PackError("Nichts zu zeigen: keine passende Szene (siehe packlab scenes)")
    res = []
    for k, v in specs.items():
        v = dict(v)
        t = v.pop("_t", v.pop("t", 0))
        if "take" not in v and "world" not in v and not getattr(a, "take", None):
            v.setdefault("time", 0.1)
        over = {**wishes(a), "time": a.time, "biome": getattr(a, "biome", None), "size": a.size}
        if not a.size:
            over["size"] = v.get("size") or "1280x720"
        if a.setting:
            over["settings"] = pairs(a.setting, "--setting")
        if getattr(a, "state", None) and v.get("objects"):
            over["objects"] = [{**o, "state": a.state} if "entity" in o else o for o in v["objects"]]
        cam = dict(v.get("camera") or {})
        if is_film:
            if a.path:
                cam = {"path": packs.load(a.path)}
            elif a.move or not (cam.get("move") or cam.get("path") or cam.get("pos") or v.get("shots") or any(isinstance(cam.get(k), list) for k in ("yaw", "pitch", "distance"))):
                cam = {**{x: y for x, y in cam.items() if x not in ("path", "pos")}, "move": a.move or "orbit"}
            over.update(seconds=a.seconds_film, fps=a.fps)
        elif getattr(a, "at", None) is not None:
            t = a.at
        look = over.get("look") or v.get("look") or ("shader" if v.get("shader") else "")
        jobs = api.film.plan(s, k, {**v, "camera": cam, "t": t}, out / f"{k}{f'-{look}' if look in ('vv', 'shader') else ''}.{'mp4' if is_film else 'png'}", still=not is_film, base=base, say=say, **over)
        res.append((k, jobs))
    return res


def make(app, s, plans):
    """Renders everything that jobs_for planned."""
    single = [j[0] for _, j in plans if len(j) == 1]
    done = {x["out"]: x for x in (api.render(app, s, single, lambda *x: print(*x, flush=True)) if single else [])}
    return [done[j[0]["out"]] if len(j) == 1 else api.film.cut(app, s, j, j[0]["out"], lambda *x: print(*x, flush=True)) for _, j in plans]


def ui_jobs_for(s, a, out):
    state = packs.load(a.state) if a.state else {}
    state.update(pairs(a.set, "--set"))
    for k in ("hover", "pressed"):
        if getattr(a, k):
            state[k] = getattr(a, k)
    if a.toggle:
        state["toggles"] = {**state.get("toggles", {}), **{n.partition("=")[0]: json.loads(n.partition("=")[2] or "true") for n in a.toggle}}
    size = [int(x) // 2 * 2 for x in a.size.lower().split("x")] if a.size else None
    return api.ui_jobs(s, out, a.screens, a.device or ("desktop",), size, state, scale=a.gui_scale, less=a.gui_modifier, profile=a.profile, lang=a.lang, time=a.at, scene=packs.load(a.scene) if a.scene else None, background=a.background, tree=a.tree or None, vv=a.vv or None, daytime=a.daytime, settings=pairs(a.setting, "--setting") or None)


def show_ui(x, tree=False):
    """What a UI picture could not show: faults of the pack first, then gaps of the preview."""
    r = x.get("ui")
    if not r:
        return
    own = sorted({m["name"] for m in r["missing"] if m.get("own")})
    if own:
        print("    ohne Spielstand-Wert: " + ", ".join(own))
    if r.get("ore"):
        print("    Diesen Bildschirm zeichnen neue Spielversionen mit Ore UI")
    if tree:
        print(json.dumps(x.get("tree"), ensure_ascii=False, indent=1))


def report(path, s, chk, log, shots):
    e = html.escape
    rows = "".join(f"<tr class={f['level']}><td>{f['level']}<td>{e(f['source'])}<td>{e(f['file'])}{':' + str(f['line']) if f['line'] else ''}<td>{e(f['message'])}" for f in chk["findings"])
    raw = e("\n".join(x["raw"] for x in log["entries"])) if log else "Server-Lauf übersprungen"
    pics = "".join(f"<figure><img src='data:image/png;base64,{base64.b64encode(Path(x['out']).read_bytes()).decode()}' alt=''><figcaption>{e(x['name'])}{'<br>' + '<br>'.join(map(e, x.get('warnings', []))) if x.get('warnings') else ''}</figcaption></figure>" for x in shots if x["ok"])
    path.write_text(f"<!doctype html><html lang=de><meta charset=utf-8><title>PackLab: {e(s.name)}</title><style>body{{font:15px/1.5 system-ui;margin:32px;background:#f4f1ea;color:#23272c}}h1,h2{{font-weight:650}}table{{border-collapse:collapse;width:100%}}td{{padding:5px 10px;border-bottom:1px solid #d8d2c4;vertical-align:top}}.error td:first-child{{color:#b3261e;font-weight:600}}.warning td:first-child{{color:#8a5a00}}pre{{background:#1d2126;color:#dfe3e8;padding:16px;overflow:auto;max-height:520px}}main{{display:flex;flex-wrap:wrap;gap:16px}}figure{{margin:0;width:420px}}img{{width:100%;display:block}}figcaption{{padding:6px 0;color:#59606a}}</style><h1>{e(s.name)}</h1><p>{chk['counts']['error']} Fehler, {chk['counts']['warning']} Warnungen, {chk['counts']['info']} Hinweise. Engine-Daten: {e(chk['engine'])}</p><h2>Bilder</h2><main>{pics}</main><h2>Prüfung</h2><table>{rows}</table><h2>Original-Content-Log</h2><pre>{raw}</pre>", "utf-8")


def setup(a):
    packs.HOME.mkdir(parents=True, exist_ok=True)
    if not packs.VANILLA.exists():
        subprocess.run(["git", "clone", "--depth", "1", "https://github.com/Mojang/bedrock-samples", str(packs.VANILLA)], check=True, env={**os.environ, "GIT_LFS_SKIP_SMUDGE": "1"})
    if not checks.MCT.exists():
        d = packs.HOME / "mct"
        d.mkdir(exist_ok=True)
        subprocess.run(["npm", "install", "--prefix", str(d), "--ignore-scripts", "--no-audit", "--no-fund", "@minecraft/creator-tools"], check=True)
    if a.exe:
        d = checks.index_engine(a.exe)
        print(f"Engine {d['version']}: {len(d['names'])} Bezeichner, {len(d['queries'])} Molang-Abfragen indexiert")
    from . import fonts
    try:
        fonts.install()
        print("Schrift: Mojangs Schriftbilder")
    except Exception as e:
        print("Schrift nicht geladen, UI-Bilder nutzen eine Ersatzschrift:", e)
    if a.shader:
        print("Shader: Complementary Reimagined von", api.film.COMPLEMENTARY, "liegt in", api.film.fetch_shader())
        try:
            from . import iris
            iris.context()
        except packs.PackError as e:
            print(e)
    from . import bds
    if a.accept_eula or not bds.installed_dir():
        try:
            print("Server:", bds.install(accept_eula=a.accept_eula))
        except Exception as e:
            print("Server noch nicht installiert:", e)


def animate(a):
    from . import anim
    known = anim.scenes()
    if not a.scenes:
        group = ""
        for n, (g, t) in known.items():
            if g != group:
                print(f"\n{(group := g)}")
            print(f"  {n:14}{t}")
        return
    names = list(known) if a.scenes == ["alle"] else a.scenes
    if any("=" not in x for x in a.text):
        raise packs.PackError("--text braucht NAME=TEXT")
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="packlab-anim-") as d:
        stack = packs.Stack([x for i, p in enumerate(a.pack) for x in packs.find_packs(packs.unpack(p, Path(d) / str(i)))])
        keys = [Path(n).stem for n in names]
        page = out / (f"{keys[0]}.html" if len(keys) == 1 else "animationen.html")
        info = anim.build(names, page, stack, a.title, not (a.at or a.film), dict(x.split("=", 1) for x in a.text), say=lambda x: print("    " + x))
        size = [int(x) for x in a.size.lower().split("x")] if a.size else None
        quiet = lambda *_: None  # noqa: E731
        if a.at:
            for k in keys:
                w, h = size or (info[k]["w"], info[k]["h"])
                r = anim.shoot(page, [{"scene": k, "out": str(out / f"{k}-%d.png"), "w": w, "h": h, "samples": a.samples or info[k].get("samples", 16), "stills": [float(x) for x in a.at.split(",")]}], quiet)
                if not r[-1].get("ok"):
                    raise packs.PackError(f"{k}: {r[-1].get('error', r)}")
                print(f"✓ {out / k}-000.png …")
        if a.film:
            for k in keys:
                clear = a.clear and bool(info[k].get("clear"))
                if a.clear and not clear:
                    print(f"    {k} hat einen festen Hintergrund, es wird ein MP4.")
                print("✓", anim.film(k, page, info, out / f"{k}{'.mov' if clear else '.mp4'}", stack, size, a.samples, clear, a.lanes, say=quiet))
        if a.at or a.film:
            page.unlink()
        else:
            print("✓", page)


def main(argv=None):
    p = argparse.ArgumentParser(prog="packlab", description=__doc__)
    sub = p.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("setup", help="offizielle Daten und Werkzeuge laden")
    c.add_argument("--exe", help="eigene Minecraft.Windows.exe: Bezeichner für die Prüfung auslesen")
    c.add_argument("--accept-eula", action="store_true", help="Minecraft-EULA und Datenschutzhinweis akzeptieren und den Server laden")

    c.add_argument("--shader", action="store_true", help="den Java-Shader Complementary Reimagined vom Autor laden (bleibt auf diesem Rechner)")

    def common(c, render=True):
        c.add_argument("pack")
        c.add_argument("--subpack")
        c.add_argument("--under", action="append", metavar="PACK", help="Pack, das darunter liegt, z. B. ein fremdes UI-Pack (mehrfach, unterstes zuerst)")
        if render:
            c.add_argument("-o", "--out", default="packlab-out")
            c.add_argument("--size", help="Bildgröße (Standard 1280x720)")
            c.add_argument("--vv", action="store_true", help="Vibrant Visuals (PBR) statt klassischer Grafik")
            c.add_argument("--time", type=float, help="Tageszeit: 0 Mittag, 0.25 Sonnenuntergang, 0.5 Mitternacht, 0.75 Sonnenaufgang (Standard 0.1)")
            c.add_argument("--biome", help="Licht, Himmel und Farben dieses Bioms, z. B. desert (nur Vibrant Visuals)")
            c.add_argument("--scene", help="eigene Szene als JSON")
            c.add_argument("--setting", action="append", default=[], metavar="NAME=WERT", help="Pack-Einstellung aus dem Manifest, z. B. ns:uhr=false (mehrfach)")
            c.add_argument("--only", help="nur Szenen, deren Name das enthält")
            c.add_argument("--state", help="Entity-Zustand: idle, walk, run, attack, sit, swim, fly, sneak, baby …")
        return c
    c = common(sub.add_parser("test", help="alles: prüfen, Original-Server, Bilder, Bericht"))
    c.add_argument("--no-server", action="store_true")
    c.add_argument("--gui-modifier", type=int, choices=[0, -1, -2], help="Regler „GUI-Größe“ für die Bildschirme des UI-Packs")
    c.add_argument("--seconds", type=float, default=12)
    c.add_argument("--command", action="append", default=[], help="Konsolenbefehl für den Server, mehrfach möglich")
    common(sub.add_parser("check", help="nur prüfen"), False).add_argument("--json", action="store_true")
    c = common(sub.add_parser("server", help="Original-Content-Log aus dem offiziellen Server"), False)
    c.add_argument("--seconds", type=float, default=12)
    c.add_argument("--command", action="append", default=[])
    c.add_argument("--all", action="store_true", help="jeden Block, jede Entity und jede Struktur auslösen")
    c.add_argument("--json", action="store_true")
    common(sub.add_parser("scenes", help="automatische Szenen auflisten"), False)
    c = common(sub.add_parser("record", help="Welt und Mobs im Original-Server aufnehmen"), False)
    c.add_argument("-o", "--out", default="aufnahme.json")
    c.add_argument("--seconds", type=float, default=12)
    c.add_argument("--seed", type=int, default=1)
    c.add_argument("--structure", help="an diesem Bauwerk, z. B. village")
    c.add_argument("--biome", help="in diesem Biom, z. B. cherry_grove")
    c.add_argument("--at", nargs=2, type=int, metavar=("X", "Z"), help="an dieser Stelle")
    c.add_argument("--flat", action="store_true", help="flache Welt")
    c.add_argument("--size", default="112x112", help="Breite und Tiefe in Blöcken (Standard 112x112)")
    c.add_argument("--mob", action="append", default=[], metavar="ID[:ANZAHL]", help="Tier oder Monster dazustellen, auch eigene, z. B. cow:4 (mehrfach)")
    c.add_argument("--time", type=float, default=.1)
    c.add_argument("--weather", choices=api.film.take.WEATHER, default="clear")
    c.add_argument("--command", action="append", default=[], help="Befehl beim Start; mit t=2.5 davor erst nach 2,5 s (mehrfach)")
    c.add_argument("--players", metavar="DATEI", help="simulierte Spieler: JSON-Liste mit name, at, yaw, held, armor, mode, way (siehe docs/film.md)")

    def look(c):
        c.add_argument("--take", help="Aufnahme aus packlab record")
        c.add_argument("--shader", nargs="?", const="", metavar="PACK", help="Java-Shaderpack (Zip, Ordner oder Name); ohne Angabe Complementary Reimagined")
        c.add_argument("--shader-profile", help="Qualität, z. B. HIGH oder ULTRA")
        c.add_argument("--shader-option", action="append", metavar="NAME=WERT", help="Einstellung des Shaderpacks (mehrfach)")
        c.add_argument("--hud", nargs="?", const=True, metavar="DATEI", help="HUD einblenden; JSON mit {state, platform, keys} für Inhalt und Zeiten")
        c.add_argument("--no-hud", dest="hud", action="store_const", const=False, help="HUD aus")
        return c
    look(common(sub.add_parser("shot", help="Bilder"))).add_argument("--at", type=float, help="Zeitpunkt in Sekunden")
    c = common(sub.add_parser("ui", help="Bildschirme mit dem JSON-UI des Packs zeichnen"), False)
    c.add_argument("screens", nargs="*", help="z. B. start hud inventar oder namespace.element; ohne Angabe alle, die das Pack ändert")
    c.add_argument("-o", "--out", default="packlab-out")
    c.add_argument("--list", action="store_true", help="Bildschirme auflisten (* = vom Pack geändert)")
    c.add_argument("--device", action="append", choices=list(api.DEVICES), help="mehrfach möglich")
    c.add_argument("--size", help="Bildgröße, z. B. 2560x1440")
    c.add_argument("--gui-modifier", type=int, choices=[0, -1, -2], help="Regler „GUI-Größe“ im Spiel: 0 größte, -1 oder -2 kleiner")
    c.add_argument("--gui-scale", type=int, help="feste GUI-Größe statt der automatischen")
    c.add_argument("--profile", choices=["classic", "pocket"], help="UI-Profil; ohne Angabe Classic für Desktop und iPad, Pocket fürs Handy")
    c.add_argument("--state", help="Spielstand als JSON: hotbar, health, title, chat, form …")
    c.add_argument("--set", action="append", default=[], metavar="NAME=WERT", help="einzelner Wert des Spielstands")
    c.add_argument("--hover", help="Element unter dem Mauszeiger: Name, Pfad-Ende oder sammlung[index]")
    c.add_argument("--pressed", help="gedrücktes Element")
    c.add_argument("--toggle", action="append", default=[], metavar="NAME[=WERT]", help="Schalter an, oder Gruppe=Index")
    c.add_argument("--at", type=float, help="Zeitpunkt für Animationen in Sekunden")
    c.add_argument("--lang", help="Sprache, z. B. en_US")
    c.add_argument("--scene", help="3D-Szene dahinter als JSON")
    c.add_argument("--background", help="Farbe dahinter, z. B. #405060")
    c.add_argument("--vv", action="store_true", help="Welt dahinter mit Vibrant Visuals")
    c.add_argument("--daytime", type=float, help="Tageszeit der Welt dahinter: 0 Mittag, 0.25 Sonnenuntergang")
    c.add_argument("--setting", action="append", default=[], metavar="NAME=WERT", help="Pack-Einstellung aus dem Manifest (mehrfach)")
    c.add_argument("--tree", action="store_true", help="Elementbaum mit Positionen ausgeben")
    c = common(sub.add_parser("forms", help="Bot-Spieler öffnen und beantworten die Formulare eines Add-ons im Mojang-Server"), render=False)
    c.add_argument("--script", required=True, help="Ablauf als JSON: players und console (siehe docs/forms.md)")
    c.add_argument("-o", "--out", default="formulare.json")
    c = sub.add_parser("cmd", help="Commands im Mojang-Server ausführen und die Antworten des Spiels zeigen")
    c.add_argument("--pack", action="append", default=[], help="Add-on, das dabei geladen ist (mehrfach)")
    c.add_argument("commands", nargs="*", help="Commands in Anführungszeichen")
    c.add_argument("--file", help="Datei mit einem Command je Zeile")
    c.add_argument("--player", action="append", default=[], help="Bot-Spieler mit Operator-Rechten, mehrfach möglich (braucht Go)")
    c.add_argument("--world", default="flat", help="flat, void, normal, old oder flat:bedrock,2*dirt,grass_block")
    c.add_argument("--seed", type=int)
    j = sub.add_parser("java", help="Java Edition mit Mojangs eigenem Server und Client").add_subparsers(dest="java", required=True)
    c = j.add_parser("setup", help="Server, Java-Laufzeit und Client von Mojang laden")
    c.add_argument("--accept-eula", action="store_true", help="Minecraft-EULA akzeptieren (https://aka.ms/MinecraftEULA)")
    c.add_argument("--version", help="Java-Version, sonst die neueste Vollversion")
    c.add_argument("--server-only", action="store_true", help="ohne Client: nur Commands, keine Videos")
    c = j.add_parser("cmd", help="Commands im Java-Server ausführen und die Antworten zeigen")
    c.add_argument("commands", nargs="*")
    c.add_argument("--file", help="Datei mit einem Command je Zeile")
    c.add_argument("--datapack", action="append", default=[], help="Datapack (Ordner oder .zip), mehrfach")
    c.add_argument("--player", action="store_true", help="der echte Client spielt als Steve mit (für @p, give, title …)")
    c.add_argument("--world", default="flat", help="flat, void, normal, amplified, large_biomes, single_biome oder flat:bedrock,2*dirt,grass_block")
    c.add_argument("--seed", type=int)
    c = j.add_parser("video", help="Video mit dem echten Client: Commands werden getippt und ausgeführt")
    c.add_argument("commands", nargs="*", help='Schritte: "give @s diamond", "chat:Hallo", "wait:2", "key:e"')
    c.add_argument("--file", help="Datei mit einem Schritt je Zeile")
    c.add_argument("--setup", action="append", default=[], help="Command vorab, nicht im Video (mehrfach)")
    c.add_argument("--datapack", action="append", default=[])
    c.add_argument("--world", default="flat", help="flat, void, normal, amplified, large_biomes, single_biome oder flat:…")
    c.add_argument("--seed", type=int)
    c.add_argument("--view", default="first", choices=["first", "back", "front"])
    c.add_argument("--no-hud", action="store_true")
    c.add_argument("--at", help="Standort x,y,z")
    c.add_argument("--path", help='Kamerafahrt "x,y,z,yaw,pitch; x,y,z,yaw,pitch; …" (ohne HUD)')
    c.add_argument("--duration", type=float, help="Länge in Sekunden")
    c.add_argument("--pause", type=float, default=1.6, help="Sekunden nach jedem Command")
    c.add_argument("--size", default="1280x720")
    c.add_argument("--fps", type=int, default=30)
    c.add_argument("--slow", type=int, help="Zeitlupenfaktor beim Aufnehmen (Standard 2, über 720p 4)")
    c.add_argument("-o", "--out", default="java-video.mp4")
    c = j.add_parser("syntax", help="Schreibweisen eines Commands, wie sie der Server selbst meldet")
    c.add_argument("name", nargs="?")
    c = sub.add_parser("video", help="Video: Commands werden im Chat getippt, ausgeführt und beantwortet")
    c.add_argument("commands", nargs="*")
    c.add_argument("--file", help="Datei mit einem Command je Zeile")
    c.add_argument("--pack", action="append", default=[], help="Add-on oder Textur-Pack, das dabei aktiv ist")
    c.add_argument("--world", default="flat", help="flat, void, normal, old oder flat:bedrock,2*dirt,grass_block")
    c.add_argument("--seed", type=int)
    c.add_argument("--camera", help="Kamera als JSON (siehe docs/film.md)")
    c.add_argument("--size", default="1280x720")
    c.add_argument("--fps", type=int, default=30)
    c.add_argument("--pause", type=float, default=2.5, help="Sekunden nach jedem Command")
    c.add_argument("--shader", action="store_true")
    c.add_argument("-o", "--out", default="commands.mp4")
    c = common(sub.add_parser("uiplay", help="Formular eines Packs von mehreren Spielern bedienen lassen (Maus, Touch, Controller), als MP4"))
    c.add_argument("--script", required=True, help="Ablauf als JSON: form und players (siehe docs/uiplay.md)")
    c = look(common(sub.add_parser("film", help="Kamerafahrt als MP4")))
    c.add_argument("--move", choices=["orbit", "push", "rise", "flyby", "follow"], help="fertige Fahrt (Standard orbit)")
    c.add_argument("--path", help="eigene Fahrt: JSON-Liste aus {t, pos, at|rot, fov, ease}")
    c.add_argument("--seconds", dest="seconds_film", type=float, help="Länge (Standard 6)")
    c.add_argument("--fps", type=int, help="Bilder je Sekunde (Standard 30)")
    c.add_argument("--sound", action="store_true", default=None, help="Ton an (Standard bei Aufnahmen)")
    c.add_argument("--no-sound", dest="sound", action="store_false", help="stumm")
    c = sub.add_parser("anim", help="Minecraft-Animationen fürs Video: HTML-Seite, MP4 oder durchsichtiges MOV")
    c.add_argument("scenes", nargs="*", metavar="szene", help="Name oder eigene .js-Datei, „alle“ für alle, ohne Angabe: Liste")
    c.add_argument("-o", "--out", default="packlab-out", help="Ordner (Standard packlab-out)")
    c.add_argument("--film", action="store_true", help="als Video mit Ton aufnehmen")
    c.add_argument("--clear", action="store_true", help="Video mit durchsichtigem Hintergrund (ProRes 4444, .mov)")
    c.add_argument("--at", help="Einzelbilder zu diesen Sekunden, z. B. 0.5,1.2")
    c.add_argument("--text", action="append", default=[], metavar="NAME=TEXT", help="eigene Wörter, z. B. name=Nils (mehrfach)")
    c.add_argument("--pack", action="append", default=[], help="Texturen aus diesem Pack nehmen (mehrfach, unterstes zuerst)")
    c.add_argument("--size", help="Bildgröße (Standard 1920x1080)")
    c.add_argument("--samples", type=int, help="Bilder je Einzelbild für Bewegungsunschärfe (Standard je Szene 12 bis 48, zum Probieren 3)")
    c.add_argument("--lanes", type=int, default=2, help="so viele Browser zugleich (Standard 2)")
    c.add_argument("--title", default="Minecraft-Animationen", help="Überschrift der HTML-Seite")
    c = sub.add_parser("web", help="Oberfläche im Browser")
    c.add_argument("--port", type=int, default=8137)
    c.add_argument("pack", nargs="?")
    a = p.parse_args(argv)
    if a.cmd == "setup":
        return setup(a)
    if not packs.VANILLA.exists():
        print("Hinweis: Mojangs Beispieldaten fehlen, bitte zuerst: packlab setup", file=sys.stderr)
    if a.cmd == "java":
        from . import java
        if a.java == "setup":
            v = java.setup(a.accept_eula, a.version, client=not a.server_only)
            print(f"✓ Java {v} eingerichtet")
        elif a.java == "video":
            from . import javavideo
            todo = a.commands + (Path(a.file).read_text("utf-8").splitlines() if a.file else [])
            m = re.fullmatch(r"(\d{2,4})x(\d{2,4})", a.size)
            if not m:
                raise packs.PackError("--size bitte als BREITExHÖHE")
            chat = javavideo.run(todo, a.out, world=a.world, seed=a.seed, datapacks=a.datapack, setup=a.setup, size=(int(m[1]), int(m[2])),
                                 fps=a.fps, slow=a.slow, pause=a.pause, view=a.view, hud=not a.no_hud, at=a.at, path=a.path, duration=a.duration)
            for line in chat:
                print("    " + line)
            print(f"✓ {Path(a.out).resolve()}")
        elif a.java == "syntax":
            print("\n".join(java.syntax(a.name) if a.name else java.command_names()))
        else:
            todo = a.commands + (Path(a.file).read_text("utf-8").splitlines() if a.file else [])
            for x in java.run(todo, world=a.world, seed=a.seed, datapacks=a.datapack, player=a.player):
                print("/" + x["command"])
                for line in x["output"]:
                    print("    " + line)
        return 0
    if a.cmd == "cmd":
        from . import commands
        with tempfile.TemporaryDirectory() as d:
            own = [x for i, f in enumerate(a.pack) for x in packs.find_packs(packs.unpack(f, Path(d) / str(i)))]
            todo = a.commands + (Path(a.file).read_text("utf-8").splitlines() if a.file else [])
            for x in commands.run(own, todo, a.player, a.world, a.seed):
                print("/" + x["command"])
                for line in x["output"]:
                    print("    " + line)
        return 0
    if a.cmd == "video":
        from . import video
        with tempfile.TemporaryDirectory() as d:
            app = App(0).start()
            try:
                files = a.pack or [str(video.blank(Path(d) / "leer"))]
                s = app.add(files[0], under=files[1:])
                todo = a.commands + (Path(a.file).read_text("utf-8").splitlines() if a.file else [])
                r = video.run(s, app, todo, a.out, a.world, a.seed, json.loads(a.camera) if a.camera else None, a.size, a.fps, a.pause, a.shader)
                for w in r.get("warnings", []):
                    print("    " + w)
                print(f"✓ {r['out']}")
            finally:
                app.stop()
        return 0
    if a.cmd == "anim":
        return animate(a)
    app = App(a.port if a.cmd == "web" else 0).start()
    try:
        if a.cmd == "web":
            if a.pack:
                app.add(a.pack)
            print(f"PackLab läuft: {app.url}")
            while True:
                time.sleep(3600)
        s = app.add(a.pack, subpack=a.subpack, under=a.under or ())
        if a.cmd == "forms":
            from . import forms
            r = forms.run(s.base + s.packs, json.loads(Path(a.script).read_text("utf-8")))
            Path(a.out).write_text(json.dumps(r, ensure_ascii=False, indent=1), "utf-8")
            for x in r["events"]:
                if x["event"] in ("sent", "error", "kicked"):
                    print(f"    {x['player']}: {x.get('cancel') or x.get('data') or x.get('message')}")
            for x in r["log"][:40]:
                if x["raw"].startswith("["):
                    print(f"    Log: {x['message']}")
            print(f"✓ {a.out}")
            return int(any(x["event"] in ("error", "kicked") for x in r["events"]))
        if a.cmd == "uiplay":
            from . import uiplay
            script = json.loads(Path(a.script).read_text("utf-8"))
            if script.get("world"):
                script["world"] = str((Path(a.script).parent / script["world"]).resolve())
            r = uiplay.run(app, s, script, a.out)
            print(f"✓ {r['video']}: {r['frames']} Bilder")
        elif a.cmd == "scenes":
            print("\n".join(api.auto_objects(s)))
        elif a.cmd == "ui" and a.list:
            r = api.ui_check(s)
            for n, refs in api.ui_screens().items():
                print(f"{'*' if n in r['screens'] else ' '} {n:16}{refs[0]}")
            print("\n".join("* " + n for n in r["screens"] if "." in n))
        elif a.cmd == "ui":
            out = Path(a.out)
            out.mkdir(parents=True, exist_ok=True)
            check = threading.Thread(target=api.ui_check, args=(s,))  # takes seconds, so the pictures do not wait for it
            check.start()
            if not a.screens:
                check.join()
            jobs = ui_jobs_for(s, a, out)
            if not jobs:
                raise packs.PackError("Das Pack ändert keinen bekannten Bildschirm. Namen stehen in: packlab ui <pack> --list")
            r = api.render(app, s, jobs)
            for x in r:
                print(("✓ " + x["out"]) if x["ok"] else f"✗ {x['name']}: {x['error']}")
                for w in x.get("warnings", []):
                    print("    " + w)
                show_ui(x, a.tree)
            check.join()
            show(api.ui_check(s)["findings"])
            return any(not x["ok"] for x in r) or any(f["level"] == "error" for f in api.ui_check(s)["findings"])
        elif a.cmd == "check":
            r = api.check(s)
            print(json.dumps(r, ensure_ascii=False, indent=1)) if a.json else (print(r["counts"]), show(r["findings"]))
            return r["counts"]["error"] > 0
        elif a.cmd == "server":
            r = api.server(s, a.seconds, a.command, use_all=a.all)
            print(json.dumps(r, ensure_ascii=False, indent=1)) if a.json else show_log(r)
            return not r["ok"]
        elif a.cmd == "record":
            spec = {"seed": a.seed, "size": [int(x) for x in a.size.lower().split("x")], "time": a.time, "weather": a.weather, **{k: v for k, v in (("structure", a.structure), ("biome", a.biome), ("at", a.at), ("flat", a.flat)) if v}}
            spec["mobs"] = [{"type": m[1], "count": int(m[2] or 1)} for x in a.mob if (m := re.match(r"((?:[\w.]+:)?[a-z_][\w.]*?)(?::(\d+))?$", x))]
            for c in a.command:
                m = re.match(r"t=([\d.]+)\s+(.*)$", c)
                spec.setdefault("cues" if m else "commands", []).append({"t": float(m[1]), "command": m[2]} if m else c)
            if a.players:
                spec["players"] = json.loads(Path(a.players).read_text("utf-8"))
            t = api.film.take.record(s.stack, spec, a.seconds, own=s.base + s.packs)
            api.film.take.save(t, a.out)
            kinds = {}
            for x in t["cast"]:
                kinds[x["type"].replace("minecraft:", "")] = kinds.get(x["type"].replace("minecraft:", ""), 0) + 1
            print(f"✓ {a.out}: {t['ticks'] / t['tps']:.1f} s bei {t['center']}, " + (", ".join(f"{n}× {k}" for k, n in sorted(kinds.items())) or "keine Mobs"))
            if names := [x["name"] for x in t["cast"] if x.get("name")]:
                print("    Spieler: " + ", ".join(names))
            for n in [*t["notes"], *(e["raw"].rstrip() for e in t["entries"][:20])]:
                print("    " + str(n))
        else:
            out = Path(a.out)
            out.mkdir(parents=True, exist_ok=True)
            ui = api.ui_check(s)["screens"] if a.cmd == "test" else []
            jobs, plans = [], []
            try:
                plans = jobs_for(s, a, out)
            except packs.PackError:
                if not ui:
                    raise
            if ui:
                pick = sorted(ui, key=lambda n: (api.UI_FIRST + tuple(ui)).index(n))
                jobs = api.ui_jobs(s, out, pick[:UI_MAX], ("desktop", "ipad"), less=a.gui_modifier)
                if len(pick) > UI_MAX:
                    print(f"  Das Pack ändert {len(pick)} Bildschirme, gezeigt werden {UI_MAX}. Weitere mit: packlab ui <pack> {' '.join(pick[UI_MAX:UI_MAX + 3])} …")
            shots = make(app, s, plans + [(j["name"], [j]) for j in jobs])
            for x in shots:
                print(("✓ " + x["out"]) if x["ok"] else f"✗ {x['name']}: {x['error']}")
                for w in x.get("warnings", []):
                    print("    " + w)
            bad = any(not x["ok"] for x in shots)
            if a.cmd == "test":
                if api.texture_sheet(s, out / "texturen.png"):
                    shots.append({"name": "Texturen", "ok": True, "out": str(out / "texturen.png")})
                chk, log = api.check(s), None
                print(chk["counts"])
                show(chk["findings"])
                if not a.no_server:
                    try:
                        log = api.server(s, a.seconds, a.command, use_all=True)
                        print(f"  {len(log['commands'])} Befehle ausgeführt (jeder Block, jede Entity, jede Struktur)")
                        show_log(log)
                        (out / "content-log.txt").write_text("\n".join(e["raw"] for e in log["entries"]), "utf-8")
                    except Exception as e:
                        print("Server-Lauf nicht möglich:", e)
                        bad = True
                report(out / "bericht.html", s, chk, log, shots)
                print("Bericht:", out / "bericht.html")
                bad = bad or chk["counts"]["error"] > 0 or bool(log and not log["ok"])
            return bad
    except KeyboardInterrupt:
        pass
    except packs.PackError as e:
        print("Fehler:", e, file=sys.stderr)
        return 2
    finally:
        app.stop()


if __name__ == "__main__":
    sys.exit(int(main() or 0))
