"""Real network clients on Mojang's server: several players open an add-on's forms and answer them; the answer reaches the add-on's own code."""
import json, os, shutil, subprocess, threading, time
from pathlib import Path

from . import bds, packs

SOURCE = packs.ROOT / "bots" if hasattr(packs, "ROOT") else Path(__file__).resolve().parents[2] / "bots"
MODES = ("pc", "touch", "konsole")


def build(say=print):
    """The bot program, built once from packlab/bots with Go."""
    binary = packs.HOME / "bin" / "packlabbot"
    if binary.is_file() and binary.stat().st_mtime >= max(f.stat().st_mtime for f in SOURCE.iterdir()):
        return binary
    go = shutil.which("go") or "/usr/local/go/bin/go"
    if not Path(go).is_file():
        raise packs.PackError("Für die Bot-Spieler wird Go gebraucht (https://go.dev/dl/)")
    binary.parent.mkdir(parents=True, exist_ok=True)
    say("Bot-Spieler werden gebaut (einmalig) …")
    r = subprocess.run([go, "build", "-mod=readonly", "-o", str(binary), "."], cwd=SOURCE, text=True, capture_output=True, timeout=600)
    if r.returncode:
        raise packs.PackError("Bot-Spieler ließen sich nicht bauen: " + r.stderr.strip()[-600:])
    return binary


def check(script):
    players = script.get("players") or []
    names = [p.get("name", "") for p in players]
    if not players or len(set(names)) != len(names) or not all(1 <= len(n) <= 16 for n in names):
        raise packs.PackError("players: mindestens ein Spieler, Namen verschieden und 1 bis 16 Zeichen")
    for p in players:
        if p.get("mode") not in MODES:
            raise packs.PackError(f"{p['name']}: mode muss {', '.join(MODES)} sein")


def run(own, script, say=print, log_cb=None, **server):
    """script: {players: [{name, mode, steps}], console: [[seconds, command]], linger}. own: the packs under test.
    Returns {events: what the players saw and sent, log: the server's content log entries}."""
    check(script)
    binary = build(say)
    events, errors = [], []

    def clients(address, enter, send):
        cfg = {"address": address, "linger": script.get("linger", 2), "players": script["players"]}
        proc = subprocess.Popen([*enter, str(binary)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env={"PATH": "/usr/bin:/bin"})
        kill = threading.Timer(float(script.get("timeout", 90)), proc.kill)
        kill.start()
        proc.stdin.write(json.dumps(cfg))
        proc.stdin.close()
        ready, console = set(), sorted(script.get("console") or [])

        def commands():
            begin = time.monotonic()
            for at, command in console:
                time.sleep(max(0, at - (time.monotonic() - begin)))
                send(command.lstrip("/"))

        for line in proc.stdout:
            e = json.loads(line)
            events.append(e)
            if e["event"] == "ready":
                ready.add(e["player"])
                if len(ready) == len(script["players"]):
                    threading.Thread(target=commands, daemon=True).start()
        proc.wait()
        kill.cancel()
        if proc.returncode:
            errors.append(proc.stderr.read().strip()[-600:] or f"Bot-Programm endete mit {proc.returncode}")

    r = bds.run([p.root for p in own if p.kind == "bp"], [p.root for p in own if p.kind == "rp"], clients=clients, players=len(script["players"]), seconds=30, log_cb=log_cb, **server)
    if errors or not any(e["event"] == "joined" for e in events):
        bad = errors or [e.get("message", "") for e in events if e["event"] == "error"] or [e["message"] for e in r["entries"] if e["level"] == "error"]
        raise packs.PackError("Kein Spieler kam auf den Server: " + "; ".join(bad[:3]))
    return {"events": events, "log": [e for e in r["entries"] if e["level"] in ("warning", "error")], "version": r["version"]}
