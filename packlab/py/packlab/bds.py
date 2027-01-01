"""Install the official Bedrock Dedicated Server and run add-ons in a throwaway instance."""
import argparse
import json
import os
import re
import shutil
import signal
import socket
import stat
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
import zipfile
from collections import Counter
from pathlib import Path

from . import contentlog, nbt

LINKS_URL = "https://net-secondary.web.minecraft-services.net/api/v1.0/download/links"
ZIP_URL = "https://www.minecraft.net/bedrockdedicatedserver/bin-linux/bedrock-server-{}.zip"
USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) packlab"
BINARY = "bedrock_server"
LEVEL = "packlab"
EULA_TEXT = ("Installation abgebrochen: Du musst zuerst der Minecraft-EULA "
             "(https://www.minecraft.net/eula) und der Datenschutzerklärung von Microsoft "
             "(https://privacy.microsoft.com/privacystatement) zustimmen (--accept-eula).")
_VERSION = re.compile(r"\d+(\.\d+){1,3}")
_MAX_LINES = 200_000
_MAX_LOG_BYTES = 20_000_000

# Runs inside the (optional) network namespace: loopback up, resource limits, exec.
# RLIMIT_AS is left alone on purpose, the server's script engine reserves lots of memory.
_LAUNCHER = """
import os, resource, socket, struct, sys
if sys.argv[1] == "1":
    import fcntl
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            req = struct.pack("16sH14x", b"lo", 0)
            flags = struct.unpack("16sH14x", fcntl.ioctl(s, 0x8913, req))[1]
            fcntl.ioctl(s, 0x8914, struct.pack("16sH14x", b"lo", flags | 1))
    except OSError:
        pass
    if os.environ.get("PACKLAB_LINK"):  # network clients need an address beside loopback; a veth pair inside this namespace leads nowhere
        def attr(kind, data):
            return struct.pack("HH", 4 + len(data), kind) + data + b"\\0" * (-len(data) % 4)
        body = struct.pack("BxHiII", 0, 0, 0, 1, 1) + attr(3, b"pl0\\0") + attr(18, attr(1, b"veth"))
        with socket.socket(socket.AF_NETLINK, socket.SOCK_RAW, 0) as n:
            n.send(struct.pack("IHHII", 16 + len(body), 16, 0x605, 1, 0) + body)
            n.recv(4096)
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            for op, ip in ((0x8916, "10.77.0.1"), (0x891c, "255.255.255.0")):
                fcntl.ioctl(s, op, struct.pack("16sH2x4s8x", b"pl0", socket.AF_INET, socket.inet_aton(ip)))
            for link in (b"pl0", b"veth0"):  # carrier needs both ends up
                flags = struct.unpack("16sH14x", fcntl.ioctl(s, 0x8913, struct.pack("16sH14x", link, 0)))[1]
                fcntl.ioctl(s, 0x8914, struct.pack("16sH14x", link, flags | 1))
cpu = int(sys.argv[2])
for res, value in ((resource.RLIMIT_CORE, 0), (resource.RLIMIT_FSIZE, 1 << 30),
                   (resource.RLIMIT_CPU, cpu)):
    hard = resource.getrlimit(res)[1]
    if hard != resource.RLIM_INFINITY:
        value = min(value, hard)
    resource.setrlimit(res, (value, value))
if len(sys.argv) > 3:
    os.execv(sys.argv[3], sys.argv[3:])
"""


def cache_root():
    return Path(os.environ.get("PACKLAB_HOME") or Path.home() / ".cache" / "packlab")


def _open(url):
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    return urllib.request.urlopen(request, timeout=60)


def latest_url():
    with _open(LINKS_URL) as response:
        data = json.load(response)
    for link in data["result"]["links"]:
        if link["downloadType"] == "serverBedrockLinux":
            return link["downloadUrl"]
    raise RuntimeError("Kein Linux-Server in der Download-Liste gefunden.")


def _extract(archive, target):
    """Unzip, rejecting the whole archive on traversal or symlink entries."""
    with zipfile.ZipFile(archive) as zf:
        for info in zf.infolist():
            name = info.filename.replace("\\", "/")
            if (name.startswith("/") or ".." in name.split("/") or ":" in name.split("/")[0]
                    or stat.S_ISLNK(info.external_attr >> 16)):
                raise ValueError(f"Unsicherer Eintrag im Archiv: {info.filename}")
        zf.extractall(target)


def install(version=None, accept_eula=False):
    """Download and unpack the server; return its directory."""
    if not accept_eula:
        raise PermissionError(EULA_TEXT)
    if version is None:
        match = re.search(r"bedrock-server-([\d.]+)\.zip", latest_url())
        if not match:
            raise RuntimeError("Version konnte nicht aus dem Download-Link gelesen werden.")
        version = match[1]
    if not _VERSION.fullmatch(version):
        raise ValueError(f"Ungültige Version: {version}")
    base = cache_root() / "bds"
    target = base / version
    if (target / BINARY).is_file():
        return target
    base.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=base, prefix=".install-") as tmp:
        archive, unpacked = Path(tmp, "bds.zip"), Path(tmp, "server")
        with _open(ZIP_URL.format(version)) as response, open(archive, "wb") as f:
            shutil.copyfileobj(response, f)
        _extract(archive, unpacked)
        if not (unpacked / BINARY).is_file():
            raise RuntimeError(f"Archiv enthält kein {BINARY}.")
        (unpacked / BINARY).chmod(0o755)
        if target.exists():
            shutil.rmtree(target)
        unpacked.rename(target)
    return target


def installed_dir():
    """Newest installed server, or None."""
    found = [p for p in (cache_root() / "bds").glob("*")
             if _VERSION.fullmatch(p.name) and (p / BINARY).is_file()]
    return max(found, key=lambda p: tuple(map(int, p.name.split("."))), default=None)


_isolation = None


def can_isolate():
    """Probe once whether an unprivileged network namespace works here."""
    global _isolation
    if _isolation is None:
        try:
            _isolation = subprocess.run(
                ["unshare", "-r", "-n", sys.executable, "-I", "-c", _LAUNCHER, "1", "60"],
                capture_output=True, timeout=10).returncode == 0
        except (OSError, subprocess.TimeoutExpired):
            _isolation = False
    return _isolation


def _load_json(path):
    """JSON with // and /* */ comments, as Bedrock accepts it."""
    text = Path(path).read_text(encoding="utf-8-sig")
    text = re.sub(r'("(?:\\.|[^"\\])*")|//[^\n]*|/\*.*?\*/', lambda m: m[1] or "", text,
                  flags=re.S)
    return json.loads(text)


def _build_instance(server, root, bp_dirs, rp_dirs, experiments, seed=None, players=1, world_type=None):
    """Lay out a fresh server directory; big read-only content is symlinked."""
    linked = {"behavior_packs", "resource_packs", "definitions"}
    skipped = {"worlds", "development_behavior_packs", "development_resource_packs",
               "development_skin_packs"}
    for entry in server.iterdir():
        if entry.name in skipped or entry.name.startswith("ContentLog"):
            continue
        target = root / entry.name
        if entry.name in linked and entry.is_dir():
            target.mkdir()
            for child in entry.iterdir():
                (target / child.name).symlink_to(child.resolve())
        elif entry.is_dir():
            shutil.copytree(entry, target)
        else:
            shutil.copy2(entry, target)

    world = root / "worlds" / LEVEL
    world.mkdir(parents=True)

    def skip_links(folder, names):
        # Packs are untrusted: never follow links out of them.
        return [n for n in names if os.path.islink(os.path.join(folder, n))]

    for kind, dirs in (("behavior", bp_dirs), ("resource", rp_dirs)):
        refs = []
        for i, source in enumerate(dirs):
            target = root / f"development_{kind}_packs" / f"packlab_{i}"
            shutil.copytree(Path(source).resolve(), target, ignore=skip_links)
            try:
                header = _load_json(target / "manifest.json")["header"]
                refs.append({"pack_id": header["uuid"], "version": header["version"]})
            except (OSError, ValueError, KeyError, TypeError) as error:
                raise ValueError(f"Ungültige manifest.json in {source}: {error}") from error
        (world / f"world_{kind}_packs.json").write_text(json.dumps(refs, indent=2))
    nbt.write_level_dat(world / "level.dat", LEVEL, list(experiments), world_type=world_type, flat=seed is None,
                        seed=1 if seed is None else seed)
    (world / "levelname.txt").write_text(LEVEL)
    return _write_properties(root / "server.properties", flat=seed is None, players=players)


def _free_port(family):
    with socket.socket(family, socket.SOCK_DGRAM) as s:
        s.bind(("", 0))
        return s.getsockname()[1]


def _write_properties(path, flat=True, players=1):
    props = {}
    if path.is_file():
        for line in path.read_text(errors="replace").splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                key, value = line.split("=", 1)
                props[key.strip()] = value.strip()
    port = _free_port(socket.AF_INET)
    try:
        port6 = _free_port(socket.AF_INET6)
    except OSError:
        port6 = port + 1
    props.update({
        "server-name": "PackLab", "level-name": LEVEL, "level-type": "FLAT" if flat else "DEFAULT",
        "gamemode": "creative", "online-mode": "false", "allow-cheats": "true",
        "allow-list": "false", "max-players": str(players), "view-distance": "5", "tick-distance": "4",
        "server-port": str(port), "server-portv6": str(port6),
        "content-log-file-enabled": "true", "content-log-console-output-enabled": "true",
        "content-log-level": "verbose", "emit-server-telemetry": "false",
        "enable-lan-visibility": "false",
    })
    path.write_text("".join(f"{k}={v}\n" for k, v in props.items()))
    return port


def _kill_group(process):
    try:
        os.killpg(process.pid, signal.SIGKILL)
    except (ProcessLookupError, PermissionError):
        pass


def _merge(stdout_text, log_text):
    """Console entries first, then content log entries the console did not show."""
    def key(e):
        return e["level"], e["category"], e["file"], " ".join(e["message"].split())

    entries = contentlog.parse(stdout_text)
    seen = Counter(map(key, entries))
    for e in contentlog.parse(log_text):
        if seen[key(e)] > 0:
            seen[key(e)] -= 1
        else:
            entries.append(e)
    return entries


def run(bp_dirs, rp_dirs, commands=(), seconds=20, experiments=("gametest",), log_cb=None,
        server_dir=None, startup_timeout=120, stop_timeout=20, command_delay=0.5, until=None, seed=None, reply=None, after=None, clients=None, players=1, world_type=None):
    """world_type: see nbt.WORLDS (default: flat, or normal when a seed is given).
    until: stop early as soon as this text (or one of several) appears in the output (at the latest after `seconds`).
    seed: real terrain instead of the flat test world. reply: line -> console command or None.
    after: called with the folder of the saved world once the server has stopped, before everything is deleted.
    clients: called once the server runs with (address, command prefix, send console line); the server stops when it returns.
    players: how many may join."""
    server = Path(server_dir) if server_dir else installed_dir()
    if server is None or not (server / BINARY).is_file():
        raise FileNotFoundError("Kein Bedrock-Server installiert. Bitte zuerst: "
                                "python3 -m packlab.bds install --accept-eula")
    server = server.resolve()
    begin = time.monotonic()
    isolated = can_isolate()
    lines, problems = [], []
    started = threading.Event()
    finished = threading.Event()  # set when `until` was printed and on end of output
    wake = threading.Event()  # set on "Server started." and on end of output

    with tempfile.TemporaryDirectory(prefix="packlab-bds-") as tmp:
        root = Path(tmp)
        port = _build_instance(server, root, bp_dirs, rp_dirs, experiments, seed, players, world_type)
        # Add-ons are untrusted: no inherited environment (secrets, proxies).
        env = {"PATH": "/usr/bin:/bin", "HOME": str(root), "TMPDIR": str(root),
               "LANG": "C.UTF-8", "LD_LIBRARY_PATH": str(root), **({"PACKLAB_LINK": "1"} if clients else {})}
        cpu = int((startup_timeout + seconds + stop_timeout + 60) * (os.cpu_count() or 1))
        command = [sys.executable, "-I", "-c", _LAUNCHER, str(int(isolated)), str(cpu),
                   str(root / BINARY)]
        if isolated:
            command = ["unshare", "-r", "-n", *command]
        process = subprocess.Popen(command, cwd=root, env=env, stdin=subprocess.PIPE,
                                   stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                   start_new_session=True)

        def read():
            for raw in process.stdout:
                line = raw.decode("utf-8", "replace").rstrip("\r\n")
                if len(lines) < _MAX_LINES:
                    lines.append(line)
                    if log_cb:
                        try:
                            log_cb(line)
                        except Exception:  # a broken callback must not stall the pipe
                            pass
                elif len(lines) == _MAX_LINES:
                    lines.append("PackLab: Ausgabe zu lang, der Rest wurde verworfen.")
                if reply and (answer := reply(line)):
                    send(answer)
                if "Server started." in line:
                    started.set()
                    wake.set()
                if until and any(u in line for u in ([until] if isinstance(until, str) else until)):
                    finished.set()
            finished.set()
            wake.set()

        def send(text):
            try:
                process.stdin.write((text + "\n").encode())
                process.stdin.flush()
            except (OSError, ValueError):
                pass

        def alive_after(delay):
            try:
                process.wait(delay)
                return False
            except subprocess.TimeoutExpired:
                return True

        def linger():
            if until is None:
                return alive_after(seconds)
            finished.wait(seconds)
            return alive_after(0.2)

        reader = threading.Thread(target=read, daemon=True)
        reader.start()
        try:
            wake.wait(startup_timeout)
            if started.is_set():
                running = alive_after(0)
                for text in commands:
                    if not running:
                        break
                    send(text.strip().removeprefix("/"))
                    running = alive_after(command_delay)
                if running and clients:  # network clients live in the server's own network namespace
                    enter = ["nsenter", "--preserve-credentials", "-U", "-n", "-t", str(process.pid)] if isolated else []
                    clients(f"{'10.77.0.1' if isolated else '127.0.0.1'}:{port}", enter, send)
                    running = alive_after(1)
                if running and (clients or linger()):
                    send("stop")
                    if alive_after(stop_timeout):
                        problems.append(("warning", "Server reagierte nicht auf 'stop' "
                                                    "und wurde beendet."))
                        _kill_group(process)
                    elif process.returncode != 0:
                        problems.append(("error", "Server wurde mit Exit-Code "
                                                  f"{process.returncode} beendet."))
                else:
                    problems.append(("error", "Server hat sich unerwartet beendet "
                                              f"(Exit-Code {process.wait()})."))
            elif not alive_after(1):
                problems.append(("error", "Server wurde vor dem Start beendet "
                                          f"(Exit-Code {process.returncode})."))
            else:
                problems.append(("error", "Server ist nicht innerhalb von "
                                          f"{startup_timeout} s gestartet."))
        finally:
            _kill_group(process)  # also removes leftover children
            process.wait()
            reader.join(5)
            for pipe in (process.stdin, process.stdout):
                try:
                    pipe.close()
                except OSError:
                    pass

        if after:
            after(root / "worlds" / LEVEL)
        logs = []
        for path in sorted(root.rglob("ContentLog*")):  # rglob does not follow links
            if path.is_file() and not path.is_symlink():
                with open(path, "rb") as f:
                    logs.append(f.read(_MAX_LOG_BYTES).decode("utf-8-sig", "replace"))

    raw_stdout = "".join(line + "\n" for line in list(lines))
    raw_log = "".join(t if t.endswith("\n") else t + "\n" for t in logs if t)
    entries = _merge(raw_stdout, raw_log)
    for level, message in problems:
        entries.append({"time": "", "level": level, "category": "Server", "pack": "",
                        "file": "", "message": message, "raw": message, "line_no": 0})
    totals = contentlog.summary(entries)
    found = re.search(r"\bVersion:? (\d+(?:\.\d+)+)", raw_stdout)
    version = server.name if _VERSION.fullmatch(server.name) else (found[1] if found else "")
    return {"ok": started.is_set() and not totals["levels"]["error"], "version": version,
            "started": started.is_set(), "exit_code": process.returncode,
            "duration": round(time.monotonic() - begin, 2), "isolated": isolated,
            "entries": entries, "summary": totals, "raw_stdout": raw_stdout,
            "raw_content_log": raw_log}


def main(argv=None):
    parser = argparse.ArgumentParser(prog="packlab.bds", description="Bedrock-Server-Testlauf")
    sub = parser.add_subparsers(dest="action", required=True)
    p = sub.add_parser("install", help="Server herunterladen")
    p.add_argument("--accept-eula", action="store_true", help="EULA und Datenschutz zustimmen")
    p.add_argument("--version")
    p = sub.add_parser("run", help="Add-on im Server ausführen")
    p.add_argument("--bp", action="append", default=[], help="Behavior-Pack-Ordner")
    p.add_argument("--rp", action="append", default=[], help="Resource-Pack-Ordner")
    p.add_argument("--seconds", type=float, default=20, help="Laufzeit nach dem Start")
    p.add_argument("--command", action="append", default=[], help="Konsolenbefehl")
    p.add_argument("--json", action="store_true", help="Ergebnis als JSON ausgeben")
    args = parser.parse_args(argv)
    try:
        if args.action == "install":
            print(f"Server installiert: {install(args.version, args.accept_eula)}")
            return 0
        result = run(args.bp, args.rp, args.command, args.seconds)
    except (OSError, ValueError, RuntimeError, zipfile.BadZipFile) as error:
        print(f"Fehler: {error}", file=sys.stderr)
        return 2
    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        for e in contentlog.dedupe(result["entries"]):
            if e["level"] in ("error", "warning"):
                where = f" {e['file']}" if e["file"] else ""
                print(f"{e['level']:7} [{e['category']}]{where} {e['message']} ({e['count']}x)")
        levels = result["summary"]["levels"]
        print(f"{'OK' if result['ok'] else 'FEHLGESCHLAGEN'}: {levels['error']} Fehler, "
              f"{levels['warning']} Warnungen, Netzwerk isoliert: "
              f"{'ja' if result['isolated'] else 'nein'}")
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
