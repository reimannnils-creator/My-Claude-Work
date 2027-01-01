"""Java Edition: Mojang's own server and game client, loaded from Mojang and run on the CPU. Nothing is imitated."""
import concurrent.futures, hashlib, json, os, queue, re, shutil, socket, subprocess, tempfile, threading, time, urllib.request
from pathlib import Path

from . import packs

HOME = packs.HOME / "java"
MANIFEST = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json"
RUNTIMES = "https://piston-meta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json"
ASSETS = "https://resources.download.minecraft.net/"
WORLDS = ("normal", "flat", "void", "amplified", "large_biomes", "single_biome")
_STAMP = re.compile(r"^\[\d\d:\d\d:\d\d\] \[[^\]]+\]: (?:System chat: )?(?:\[Not Secure\] )?")


# ---- download -----------------------------------------------------------------------------------

def _get(url, sha1=None):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "packlab"}), timeout=60) as r:
                data = r.read()
            break
        except OSError as e:
            if getattr(e, "code", None) in (403, 404) or "403" in str(e) or attempt == 3:
                raise packs.PackError(f"Download gescheitert: {url} ({e})")
            time.sleep(2 ** attempt)
    if sha1 and hashlib.sha1(data).hexdigest() != sha1:
        raise packs.PackError(f"Prüfsumme falsch: {url}")
    return data


def _fetch(url, path, sha1=None):
    """Load url to path unless the file is there with the right content."""
    path = Path(path)
    if path.is_file() and (not sha1 or hashlib.sha1(path.read_bytes()).hexdigest() == sha1):
        return path
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(path.name + ".part")
    part.write_bytes(_get(url, sha1))
    part.replace(path)
    return path


def _many(jobs):
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        list(pool.map(lambda j: _fetch(*j), jobs))


def _for_linux(entry):
    rules = entry.get("rules")
    if not rules:
        return True
    ok = False
    for r in rules:
        name, arch = r.get("os", {}).get("name"), r.get("os", {}).get("arch")
        if name in (None, "linux") and arch in (None, "x86_64"):
            ok = r["action"] == "allow"
    return ok


def _inside(root, name):
    """A path from a downloaded list must stay inside root."""
    path = (root / name).resolve()
    if not path.is_relative_to(root.resolve()):
        raise packs.PackError(f"Unerlaubter Pfad in der Dateiliste: {name}")
    return path


def installed(version=None):
    """(folder, version.json) of the set-up version, or of the one asked for."""
    current = HOME / "current"
    version = version or (current.read_text().strip() if current.is_file() else None)
    if not version or not (HOME / version / "version.json").is_file():
        return None
    return HOME / version, json.loads((HOME / version / "version.json").read_text("utf-8"))


def require(version=None, client=False):
    found = installed(version)
    if not found or (client and not (found[0] / "client.ready").is_file()):
        raise packs.PackError("Java Edition ist nicht eingerichtet. Bitte zuerst: packlab java setup --accept-eula")
    return found


def setup(accept_eula, version=None, client=True, say=print):
    if not accept_eula:
        raise packs.PackError("Bitte die Minecraft-EULA mit --accept-eula annehmen (https://aka.ms/MinecraftEULA)")
    manifest = json.loads(_get(MANIFEST))
    version = version or manifest["latest"]["release"]
    entry = next((v for v in manifest["versions"] if v["id"] == version), None)
    if not entry:
        raise packs.PackError(f"Java-Version unbekannt: {version}")
    root = HOME / version
    raw = _get(entry["url"], entry.get("sha1"))
    root.mkdir(parents=True, exist_ok=True)
    (root / "version.json").write_bytes(raw)
    info = json.loads(raw)
    say(f"Java {version}: Server …")
    s = info["downloads"]["server"]
    _fetch(s["url"], root / "server.jar", s["sha1"])

    say("Java-Laufzeit von Mojang …")
    component = info["javaVersion"]["component"]
    runtime = json.loads(_get(RUNTIMES))["linux"][component][0]["manifest"]
    files = json.loads(_get(runtime["url"], runtime["sha1"]))["files"]
    jre = root / "jre"
    _many([(f["downloads"]["raw"]["url"], _inside(jre, n), f["downloads"]["raw"]["sha1"]) for n, f in files.items() if f["type"] == "file"])
    for name, f in files.items():
        if f["type"] == "file" and f.get("executable"):
            _inside(jre, name).chmod(0o755)
        elif f["type"] == "link":
            link = jre / name
            _inside(jre, str(Path(name).parent / f["target"]))
            if not link.is_symlink():
                link.parent.mkdir(parents=True, exist_ok=True)
                link.symlink_to(f["target"])
    (HOME / "current").write_text(version)

    say("Command-Bericht des Servers …")
    with tempfile.TemporaryDirectory(prefix="packlab-java-") as tmp:
        subprocess.run([str(java(root)), "-DbundlerMainClass=net.minecraft.data.Main", "-jar", str(root / "server.jar"), "--reports"],
                       cwd=tmp, env=_env(tmp), check=True, capture_output=True, timeout=600)
        shutil.copy(Path(tmp) / "generated/reports/commands.json", root / "commands.json")
    if client:
        _setup_client(root, info, say)
    return version


def _setup_client(root, info, say):
    say("Spiel-Client …")
    c = info["downloads"]["client"]
    _fetch(c["url"], root / "client.jar", c["sha1"])
    say("Bibliotheken …")
    libs = [x["downloads"]["artifact"] for x in info["libraries"] if _for_linux(x) and "artifact" in x.get("downloads", {})]
    _many([(a["url"], _inside(root / "libraries", a["path"]), a["sha1"]) for a in libs])
    say("Sprachen und Bilder (ohne Töne) …")
    index = info["assetIndex"]
    path = _fetch(index["url"], root / "assets/indexes" / f"{index['id']}.json", index["sha1"])
    objects = json.loads(path.read_text("utf-8"))["objects"]
    wanted = {o["hash"] for n, o in objects.items() if not n.startswith("minecraft/sounds/")}
    _many([(ASSETS + f"{h[:2]}/{h}", _inside(root / "assets/objects", f"{h[:2]}/{h}"), h) for h in wanted])
    (root / "client.ready").write_text("1")


def java(root):
    return root / "jre/bin/java"


def _env(home, **more):
    # no inherited environment: nothing of this machine's secrets or proxies reaches the game
    return {"PATH": "/usr/bin:/bin", "HOME": str(home), "TMPDIR": str(home), "LANG": "C.UTF-8", **more}


# ---- worlds -------------------------------------------------------------------------------------

def world_settings(value):
    """server.properties entries for "normal", "flat", "void", "amplified", "large_biomes", "single_biome" or "flat:bedrock,2*dirt,grass_block"."""
    value = value or "flat"
    flat = lambda layers, biome: {"level-type": "minecraft:flat", "generator-settings": json.dumps(
        {"layers": [{"block": b if ":" in b else "minecraft:" + b, "height": n} for b, n in layers], "biome": "minecraft:" + biome}, separators=(",", ":"))}
    if value == "flat":
        return flat([("bedrock", 1), ("dirt", 2), ("grass_block", 1)], "plains")
    if value == "void":
        return flat([("air", 1)], "the_void")
    if value.startswith("flat:"):
        layers = [re.fullmatch(r"(?:(\d+)\*)?([a-z_0-9:]+)", x.strip()) for x in value[5:].split(",")]
        if all(layers):
            return flat([(m[2], int(m[1] or 1)) for m in layers], "plains")
    if value in ("normal", "amplified", "large_biomes"):
        return {"level-type": "minecraft:" + value}
    if value == "single_biome":
        return {"level-type": "minecraft:single_biome_surface"}
    raise packs.PackError(f"Welttyp unbekannt: {value} (möglich: {', '.join(WORLDS)}, flat:Block,2*Block …)")


def _free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Server:
    """Mojang's server in a fresh folder, listening on this machine only."""

    def __init__(self, version=None, world="flat", seed=None, datapacks=(), properties=(), timeout=180):
        self.root, self.info = require(version)
        self.world, self.seed, self.datapacks = world_settings(world), seed, datapacks
        self.extra, self.timeout = dict(properties), timeout
        self.lines, self.process = [], None
        self._new = threading.Condition()

    def __enter__(self):
        self.folder = tempfile.TemporaryDirectory(prefix="packlab-java-")
        d = Path(self.folder.name)
        self.port = _free_port()
        props = {"online-mode": "false", "enforce-secure-profile": "false", "server-ip": "127.0.0.1", "server-port": self.port,
                 "spawn-protection": 0, "pause-when-empty-seconds": -1, "white-list": "false", "max-tick-time": -1, "view-distance": 8, "simulation-distance": 6,
                 "gamemode": "creative", "difficulty": "easy", "allow-flight": "true", "sync-chunk-writes": "false",
                 "level-seed": "" if self.seed is None else self.seed, **self.world, **self.extra}
        esc = lambda v: str(v).replace("\\", "\\\\").replace(":", "\\:").replace("=", "\\=")
        (d / "server.properties").write_text("".join(f"{k}={esc(v)}\n" for k, v in props.items()), "utf-8")
        (d / "eula.txt").write_text("eula=true\n")  # accepted at setup
        for i, source in enumerate(self.datapacks):
            target = d / "world/datapacks" / f"packlab_{i}"
            if Path(source).is_dir():
                shutil.copytree(source, target, ignore=lambda f, n: [x for x in n if os.path.islink(os.path.join(f, x))])
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy(source, target.with_suffix(".zip"))
        self.process = subprocess.Popen([str(java(self.root)), "-Xmx2G", "-jar", str(self.root / "server.jar"), "nogui"],
                                        cwd=d, env=_env(d), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, start_new_session=True)
        threading.Thread(target=self._read, daemon=True).start()
        if not self.wait_for(r": Done \(", self.timeout):
            tail = "\n".join(self.lines[-8:])
            self.__exit__()
            raise packs.PackError("Java-Server startete nicht:\n" + tail)
        return self

    def __exit__(self, *_):
        if self.process and self.process.poll() is None:
            self.send("stop")
            try:
                self.process.wait(30)
            except subprocess.TimeoutExpired:
                self.process.kill()
        self.folder.cleanup()

    def _read(self):
        for raw in self.process.stdout:
            with self._new:
                if len(self.lines) < 20000:
                    self.lines.append(raw.decode("utf-8", "replace").rstrip("\r\n"))
                self._new.notify_all()
        with self._new:
            self._new.notify_all()

    def send(self, text):
        try:
            self.process.stdin.write((text.lstrip("/") + "\n").encode())
            self.process.stdin.flush()
        except (OSError, ValueError):
            pass

    def wait_for(self, pattern, timeout, start=0):
        """Index behind the first line from `start` on that matches, or None."""
        rx, end = re.compile(pattern), time.monotonic() + timeout
        with self._new:
            while True:
                for i in range(start, len(self.lines)):
                    if rx.search(self.lines[i]):
                        return i + 1
                start = len(self.lines)
                left = end - time.monotonic()
                if left <= 0 or self.process.poll() is not None:
                    return None
                self._new.wait(min(left, 1))

    def command(self, text, timeout=30):
        """Run one console command and return what the game printed for it."""
        self._mark = getattr(self, "_mark", 0) + 1
        before = len(self.lines)
        self.send(text)
        self.send(f"say plmark{self._mark}")
        end = self.wait_for(rf"\[Server\] plmark{self._mark}$", timeout, before)
        out = [_STAMP.sub("", x).rstrip() for x in self.lines[before:(end - 1 if end else None)]]
        return [x for x in out if x and "plmark" not in x and not x.startswith(("Saving chunks for level", "ThreadedAnvilChunkStorage", "All dimensions are saved"))]


def run(commands, version=None, world="flat", seed=None, datapacks=(), player=False):
    """[{command, output}] of console commands on a fresh Java server. With player=True the real client joins as Steve (operator)."""
    todo = [c.strip().lstrip("/") for c in commands if c.strip() and not c.lstrip().startswith("#")]
    with Server(version, world, seed, datapacks) as server:
        server.command("forceload add -48 -48 47 47")  # nothing is loaded without a player
        if not player:
            return [{"command": c, "output": server.command(c)} for c in todo]
        from . import javavideo
        with javavideo.Client(server, (854, 480), name=javavideo.NAME):
            server.command(f"gamemode creative {javavideo.NAME}")
            server.command(f"op {javavideo.NAME}")
            return [{"command": c, "output": server.command(c)} for c in todo]


# ---- syntax -------------------------------------------------------------------------------------

def syntax(name, version=None):
    """Every form of a command, from the server's own command report."""
    root, _ = require(version)
    tree = json.loads((root / "commands.json").read_text("utf-8"))["children"]
    name = name.lstrip("/")
    if name not in tree:
        raise packs.PackError(f"Java kennt /{name} nicht (Liste: packlab java syntax)")
    out = []

    def walk(node, words):
        if node.get("executable"):
            out.append(" ".join(words))
        if "redirect" in node:
            out.append(" ".join(words + ["-> " + "/".join(node["redirect"])]))
        elif not node.get("children") and not node.get("executable"):
            out.append(" ".join(words + ["…"]))  # execute run: any command follows
        for key, child in node.get("children", {}).items():
            walk(child, words + [key if child["type"] == "literal" else f"<{key}>"])

    walk(tree[name], ["/" + name])
    return out


def command_names(version=None):
    root, _ = require(version)
    return sorted(json.loads((root / "commands.json").read_text("utf-8"))["children"])
