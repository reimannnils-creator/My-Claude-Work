"""packlab: check, load in the original server, take pictures and films of Bedrock add-ons."""
import argparse, base64, html, json, os, subprocess, sys, time
from pathlib import Path

from . import api, checks, packs
from .web import App

LV = {"error": "\033[31mFehler \033[0m", "warning": "\033[33mWarnung\033[0m", "info": "Hinweis"}


def show(findings, limit=60):
    for f in findings[:limit]:
        print(f"  {LV[f['level']]} {f['source']}: {f['message']}" + (f"  [{f['file']}{':' + str(f['line']) if f['line'] else ''}]" if f["file"] else ""))
    if len(findings) > limit:
        print(f"  … und {len(findings) - limit} weitere (vollständig im Bericht)")


def show_log(r, limit=60):
    print(f"Original-Server {r['version']}: {'geladen' if r['started'] else 'NICHT gestartet'}, {json.dumps(r['summary']['levels'], ensure_ascii=False)}")
    for e in [e for e in r["entries"] if e["level"] in ("error", "warning")][:limit]:
        print("  " + e["raw"].rstrip().replace("\n", "\n    "))


def jobs_for(s, a, out):
    size = [int(x) for x in a.size.lower().split("x")]
    base = {"mode": "vv" if a.vv else "classic", "time": a.time}
    if a.scene:
        specs = {Path(a.scene).stem: packs.load(a.scene)}
    else:
        specs = api.auto_objects(s)
        if a.only:
            specs = {k: v for k, v in specs.items() if a.only in k}
    if not specs:
        raise packs.PackError("Nichts zu zeigen: keine passende Szene (siehe packlab scenes)")
    res = []
    for k, v in specs.items():
        v = {**base, **v}
        t = v.pop("_t", 0)
        cam = dict(v.get("camera") or {})
        if getattr(a, "move", None):
            cam = {**cam, "move": a.move}
        if getattr(a, "path", None):
            cam = {"path": packs.load(a.path)}
        v["camera"] = cam
        if getattr(a, "state", None):
            v["objects"] = [{**o, "state": a.state} if "entity" in o else o for o in v["objects"]]
        film = getattr(a, "seconds_film", None)
        if film and cam.get("path"):
            film = max(x["t"] for x in cam["path"])
        res.append({"name": k, "spec": v, "w": size[0] // 2 * 2, "h": size[1] // 2 * 2, "t": getattr(a, "at", None) if getattr(a, "at", None) is not None else t, "duration": film or 0, "fps": getattr(a, "fps", 30), "out": str(out / f"{k}{'-vv' if a.vv and not film else ''}.{'mp4' if film else 'png'}")})
    return res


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
    from . import bds
    if a.accept_eula or not bds.installed_dir():
        try:
            print("Server:", bds.install(accept_eula=a.accept_eula))
        except Exception as e:
            print("Server noch nicht installiert:", e)


def main(argv=None):
    p = argparse.ArgumentParser(prog="packlab", description=__doc__)
    sub = p.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("setup", help="offizielle Daten und Werkzeuge laden")
    c.add_argument("--exe", help="eigene Minecraft.Windows.exe: Bezeichner für die Prüfung auslesen")
    c.add_argument("--accept-eula", action="store_true", help="Minecraft-EULA und Datenschutzhinweis akzeptieren und den Server laden")

    def common(c, render=True):
        c.add_argument("pack")
        c.add_argument("--subpack")
        if render:
            c.add_argument("-o", "--out", default="packlab-out")
            c.add_argument("--size", default="1280x720")
            c.add_argument("--vv", action="store_true", help="Vibrant Visuals (PBR) statt klassischer Grafik")
            c.add_argument("--time", type=float, default=0.1, help="Tageszeit: 0 Mittag, 0.25 Sonnenuntergang, 0.5 Mitternacht")
            c.add_argument("--scene", help="eigene Szene als JSON")
            c.add_argument("--only", help="nur Szenen, deren Name das enthält")
            c.add_argument("--state", help="Entity-Zustand: idle, walk, run, attack, sit, swim, fly, sneak, baby …")
        return c
    c = common(sub.add_parser("test", help="alles: prüfen, Original-Server, Bilder, Bericht"))
    c.add_argument("--no-server", action="store_true")
    c.add_argument("--seconds", type=float, default=12)
    c.add_argument("--command", action="append", default=[], help="Konsolenbefehl für den Server, mehrfach möglich")
    common(sub.add_parser("check", help="nur prüfen"), False).add_argument("--json", action="store_true")
    c = common(sub.add_parser("server", help="Original-Content-Log aus dem offiziellen Server"), False)
    c.add_argument("--seconds", type=float, default=12)
    c.add_argument("--command", action="append", default=[])
    c.add_argument("--all", action="store_true", help="jeden Block, jede Entity und jede Struktur auslösen")
    c.add_argument("--json", action="store_true")
    common(sub.add_parser("scenes", help="automatische Szenen auflisten"), False)
    common(sub.add_parser("shot", help="Bilder")).add_argument("--at", type=float, help="Zeitpunkt in Sekunden")
    c = common(sub.add_parser("film", help="Kamerafahrt als MP4"))
    c.add_argument("--move", default="orbit", choices=["orbit", "push", "rise", "flyby"])
    c.add_argument("--path", help="eigene Fahrt: JSON-Liste aus {t, pos, at|rot, fov, ease}")
    c.add_argument("--seconds", dest="seconds_film", type=float, default=6)
    c.add_argument("--fps", type=int, default=30)
    c = sub.add_parser("web", help="Oberfläche im Browser")
    c.add_argument("--port", type=int, default=8137)
    c.add_argument("pack", nargs="?")
    a = p.parse_args(argv)
    if a.cmd == "setup":
        return setup(a)
    if not packs.VANILLA.exists():
        print("Hinweis: Mojangs Beispieldaten fehlen, bitte zuerst: packlab setup", file=sys.stderr)
    app = App(a.port if a.cmd == "web" else 0).start()
    try:
        if a.cmd == "web":
            if a.pack:
                app.add(a.pack)
            print(f"PackLab läuft: {app.url}")
            while True:
                time.sleep(3600)
        s = app.add(a.pack, subpack=a.subpack)
        if a.cmd == "scenes":
            print("\n".join(api.auto_objects(s)))
        elif a.cmd == "check":
            r = api.check(s)
            print(json.dumps(r, ensure_ascii=False, indent=1)) if a.json else (print(r["counts"]), show(r["findings"]))
            return r["counts"]["error"] > 0
        elif a.cmd == "server":
            r = api.server(s, a.seconds, a.command, use_all=a.all)
            print(json.dumps(r, ensure_ascii=False, indent=1)) if a.json else show_log(r)
            return not r["ok"]
        else:
            out = Path(a.out)
            out.mkdir(parents=True, exist_ok=True)
            shots = api.render(app, s, jobs_for(s, a, out))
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
