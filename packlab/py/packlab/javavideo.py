"""Videos of the Java Edition: Mojang's client draws on the CPU into a virtual screen, keys are pressed like a
player presses them, and the screen is recorded. Slow motion (a lower tick rate, sped up again afterwards)
makes up for frames the processor cannot draw in time."""
import json, os, re, shutil, subprocess, tempfile, time, uuid, zipfile
from pathlib import Path

from . import java, packs

NAME = "Steve"
VIEWS = {"first": 0, "back": 1, "front": 2}  # presses of F5


def _tool(name):
    path = shutil.which(name)
    if not path:
        raise packs.PackError(f"{name} fehlt. Linux: apt-get install xvfb xdotool xclip ffmpeg libgl1-mesa-dri libegl-mesa0")
    return path


class Client:
    """A server, a virtual screen and the game client that joined the server."""

    def __init__(self, server, size=(1280, 720), options=(), name=NAME, say=lambda *_: None):
        self.server, self.size, self.name, self.say = server, size, name, say
        self.options = dict(options)
        self.x = self.process = None

    def __enter__(self):
        xvfb, self.xdotool = _tool("Xvfb"), _tool("xdotool")
        self.folder = tempfile.TemporaryDirectory(prefix="packlab-client-")
        d = Path(self.folder.name)
        root, info = java.require(self.server.info["id"], client=True)
        w, h = self.size
        options = {"onboardAccessibility": "false", "skipMultiplayerWarning": "true", "tutorialStep": "none", "joinedFirstServer": "true",
                   "pauseOnLostFocus": "false", "renderDistance": 8, "maxFps": 60, "enableVsync": "false", "guiScale": max(1, h // 240),
                   "soundCategory_master": "0.0", "inactivityFpsLimit": '"minimized"', **self.options}
        (d / "options.txt").write_text("".join(f"{k}:{v}\n" for k, v in options.items()), "utf-8")
        try:
            read, write = os.pipe()
            self.x = subprocess.Popen([xvfb, "-displayfd", str(write), "-screen", "0", f"{w}x{h}x24", "-nolisten", "tcp"],
                                      pass_fds=(write,), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
            os.close(write)
            with os.fdopen(read) as f:
                self.display = ":" + f.readline().strip()
            if self.display == ":":
                raise packs.PackError("Virtueller Bildschirm startete nicht")
            cp = [str(root / "libraries" / x["downloads"]["artifact"]["path"]) for x in info["libraries"]
                  if java._for_linux(x) and "artifact" in x.get("downloads", {})] + [str(root / "client.jar")]
            natives = d / "natives"
            args = [str(java.java(root)), "-Xmx3G", "--enable-native-access=ALL-UNNAMED", "--add-exports", "java.base/jdk.internal.misc=ALL-UNNAMED",
                    f"-Dorg.lwjgl.system.SharedLibraryExtractPath={natives}", f"-Djna.tmpdir={natives}", f"-Dio.netty.native.workdir={natives}",
                    "-cp", os.pathsep.join(cp), info["mainClass"], "--username", self.name, "--version", info["id"], "--gameDir", str(d),
                    "--assetsDir", str(root / "assets"), "--assetIndex", info["assetIndex"]["id"],
                    "--uuid", uuid.uuid3(uuid.NAMESPACE_DNS, "packlab." + self.name).hex, "--accessToken", "0",
                    "--width", str(w), "--height", str(h), "--quickPlayMultiplayer", f"127.0.0.1:{self.server.port}"]
            self.log = d / "client.log"
            with open(self.log, "w") as log:
                # SDL picks no GLX visual on a virtual screen, EGL works
                self.process = subprocess.Popen(args, cwd=d, stdout=log, stderr=log, start_new_session=True,
                                                env=java._env(d, DISPLAY=self.display, XDG_RUNTIME_DIR=str(d), LIBGL_ALWAYS_SOFTWARE="1",
                                                              SDL_VIDEO_FORCE_EGL="1", SDL_AUDIO_DRIVER="dummy", ALSOFT_DRIVERS="null"))
            self.say("Client startet …")
            end = time.monotonic() + 240
            while not self.server.wait_for(rf"{self.name} joined the game", 2):
                if self.process.poll() is not None or time.monotonic() > end:
                    tail = "\n".join(self.log.read_text("utf-8", "replace").splitlines()[-15:])
                    raise packs.PackError("Java-Client kam nicht in die Welt:\n" + tail)
        except BaseException:
            self.__exit__()
            raise
        return self

    def __exit__(self, *_):
        for p in (self.process, self.x):
            if p and p.poll() is None:
                p.terminate()
                try:
                    p.wait(20)
                except subprocess.TimeoutExpired:
                    p.kill()
        self.folder.cleanup()

    def _input(self, *args):
        subprocess.run([self.xdotool, *args], env={"DISPLAY": self.display, "PATH": "/usr/bin:/bin", "LC_ALL": "C.UTF-8"}, check=True, timeout=120)

    def key(self, *keys):
        self._input("key", "--delay", "120", *keys)

    def type(self, text, delay=0.07):
        """Letter by letter. Keys made up on the fly get lost, so ä, € and the like are pasted with Ctrl+V."""
        for part in re.findall(r"[ -~]+|[^ -~]", text):
            if " " <= part[0] <= "~":
                self._input("type", "--delay", str(int(delay * 1000)), "--", part)
            else:
                subprocess.run([_tool("xclip"), "-selection", "clipboard"], input=part.encode(), env={"DISPLAY": self.display},
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True, timeout=30)
                self.key("ctrl+v")
                time.sleep(delay)

    def screenshot(self, path):
        subprocess.run([_tool("ffmpeg"), "-loglevel", "error", "-y", *self._grab(), "-frames:v", "1", str(path)], check=True, timeout=60)

    def _grab(self, fps=30):
        return ["-f", "x11grab", "-framerate", str(fps), "-draw_mouse", "0", "-video_size", f"{self.size[0]}x{self.size[1]}", "-i", self.display]

    def record(self, path, fps):
        return subprocess.Popen([_tool("ffmpeg"), "-loglevel", "error", "-y", *self._grab(fps), "-c:v", "libx264", "-preset", "ultrafast",
                                 "-qp", "0", str(path)], stdin=subprocess.PIPE, start_new_session=True)

    def speed(self, seconds=4):
        """Frames per second the client really draws: different pictures while the view turns."""
        ppm = subprocess.Popen([_tool("ffmpeg"), "-loglevel", "error", *self._grab(60), "-t", str(seconds), "-vf", "scale=160:90",
                                "-f", "framemd5", "-"], stdout=subprocess.PIPE, text=True)
        end, i = time.monotonic() + seconds + 1, 0
        while ppm.poll() is None and time.monotonic() < end + 20:
            i += 7
            self.server.send(f"execute as {self.name} at @s run tp @s ~ ~ ~ {i % 360} 10")
            time.sleep(0.03)
        hashes = [x.split(",")[-1] for x in ppm.communicate(timeout=30)[0].splitlines() if not x.startswith("#")]
        return sum(a != b for a, b in zip(hashes, hashes[1:])) / seconds


# ---- a video ------------------------------------------------------------------------------------

def steps(lines):
    """One line per step: a command (with or without /), "chat:Text", "wait:2", "key:e" (xdotool key names)."""
    out = []
    for line in (x.strip() for x in lines):
        if not line or line.startswith("#"):
            continue
        kind, _, rest = line.partition(":")
        if kind == "chat" and rest:
            out.append(("chat", rest.strip()))
        elif kind == "wait" and rest:
            try:
                out.append(("wait", max(0.0, min(float(rest), 120.0))))
            except ValueError:
                raise packs.PackError(f"Keine Zahl nach wait: {line}") from None
        elif kind == "key" and re.fullmatch(r"[A-Za-z0-9_+]+", rest.strip()):
            out.append(("key", rest.strip()))
        else:
            out.append(("command", line.lstrip("/")))
    if any("\n" in str(v) for _, v in out):
        raise packs.PackError("Ein Schritt je Zeile")
    return out


def flight(text):
    """"x,y,z,yaw,pitch; x,y,z,yaw,pitch; …" as a list of camera points."""
    try:
        points = [[float(v) for v in p.split(",")] for p in text.split(";") if p.strip()]
    except ValueError:
        points = []
    if len(points) < 2 or any(len(p) != 5 for p in points):
        raise packs.PackError('Kamerafahrt: mindestens zwei Punkte "x,y,z,yaw,pitch", getrennt durch ;')
    for a, b in zip(points, points[1:]):  # turn the short way round
        b[3] = a[3] + (b[3] - a[3] + 180) % 360 - 180
    return points


def along(points, t):
    """Where the camera is at t in 0..1: a smooth curve through all points, easing in and out."""
    t = min(max(t, 0.0), 1.0)
    u = t * t * (3 - 2 * t) * (len(points) - 1)
    i = min(int(u), len(points) - 2)
    f = u - i
    p0, p1, p2, p3 = points[max(i - 1, 0)], points[i], points[i + 1], points[min(i + 2, len(points) - 1)]
    return [0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3)
            for a, b, c, d in zip(p0, p1, p2, p3)]


def flight_pack(points, ticks, folder, version=None):
    """A data pack that moves the camera one step per game tick. Functions run silently, console commands do not."""
    root, _ = java.require(version)
    with zipfile.ZipFile(root / "server.jar") as jar:
        pack = json.loads(jar.read("version.json"))["pack_version"]
    folder = Path(folder)
    cam = folder / "data/packlab/function/cam"
    cam.mkdir(parents=True)
    fmt = [pack["data_major"], pack["data_minor"]]
    (folder / "pack.mcmeta").write_text(json.dumps({"pack": {"description": "PackLab camera", "min_format": fmt, "max_format": fmt}}), "utf-8")
    for i in range(ticks + 1):
        x, y, z, yaw, pitch = along(points, i / ticks)
        lines = [f"tp @e[tag=plcam,limit=1] {x:.3f} {y:.3f} {z:.3f} {yaw:.2f} {pitch:.2f}"]
        if i < ticks:
            lines.append(f"schedule function packlab:cam/{i + 1} 1t")
        (cam / f"{i}.mcfunction").write_text("\n".join(lines) + "\n", "utf-8")
    return folder


def run(lines, out, version=None, world="flat", seed=None, datapacks=(), setup=(), size=(1280, 720), fps=30,
        slow=None, pause=1.6, view="first", hud=True, at=None, path=None, duration=None, say=print):
    """Record a video and return the chat lines the game showed."""
    todo, points = steps(lines), flight(path) if path else None
    if not todo and not points:
        raise packs.PackError("Nichts zu filmen: Commands oder --path angeben")
    if view not in VIEWS:
        raise packs.PackError(f"Ansicht: {', '.join(VIEWS)}")
    slow = slow or (4 if size[0] * size[1] > 1280 * 720 else 3 if points else 2)
    seconds = duration or max(8.0, 1.0 + sum(v if k == "wait" else 0.9 + pause + (0.07 * len(v) if k != "key" else 0) for k, v in todo))
    ffmpeg = _tool("ffmpeg")
    extra = {"generate-structures": "false"} if world != "normal" else {}
    chat = []
    with tempfile.TemporaryDirectory(prefix="packlab-video-") as tmp:
        packs_in = list(datapacks)
        if points:
            packs_in.append(flight_pack(points, max(1, int((seconds - 1.0) * 20)), Path(tmp) / "camera", version))
        _film(todo, points, out, version, world, seed, packs_in, setup, size, fps, slow, pause, view, hud, at, seconds, duration,
              extra, ffmpeg, Path(tmp), say, chat)
    return chat


def _film(todo, points, out, version, world, seed, datapacks, setup, size, fps, slow, pause, view, hud, at, seconds, duration,
          extra, ffmpeg, tmp, say, chat):
    with java.Server(version, world, seed, datapacks, properties=extra) as server:
        for c in ("gamerule spawn_mobs false", "gamerule advance_weather false", "time set noon"):
            server.command(c)
        with Client(server, size, name=NAME, say=say) as client:
            joined = time.monotonic()
            server.command(f"gamemode creative {NAME}")
            if todo:  # without typed commands nobody needs operator rights, and no admin notices reach the chat
                server.command(f"op {NAME}")
            spot = at or ("0.5,-60,0.5" if world in ("flat", "void") else None)
            if spot:
                server.command(f"tp {NAME} {spot.replace(',', ' ')}")
            if world == "void":
                server.command(f"execute at {NAME} run setblock ~ ~-1 ~ glass")
            for c in setup:
                say(f"Aufbau: {c.lstrip('/')} → {' '.join(server.command(c.lstrip('/')))}")
            if points:
                x, y, z, yaw, pitch = points[0]
                server.command(f"tp {NAME} {x} {y} {z}")
                server.command(f'summon item_display {x} {y} {z} {{Tags:["plcam"],teleport_duration:2,Rotation:[{yaw}f,{pitch}f]}}')
                server.command(f"gamemode spectator {NAME}")
            # chunks load, and the game's own notices (top right) disappear
            time.sleep(max(6.0, 16.0 - (time.monotonic() - joined)))
            if points:
                server.command(f"spectate @e[tag=plcam,limit=1] {NAME}")
            server.command(f"tick rate {20 / slow:g}")
            if points:  # starts after the chat is emptied and the recording runs
                server.command("schedule function packlab:cam/0 40t")
            client.key("F3+d")  # empty the chat: setup is not part of the film
            for _ in range(VIEWS[view]):
                client.key("F5")
            if not hud or points:
                client.key("F1")
            time.sleep(1.0)
            seen = len(client.log.read_text("utf-8", "replace").splitlines())
            raw = tmp / "raw.mkv"
            say(f"Aufnahme, etwa {seconds * slow:.0f} s …")
            recorder = client.record(raw, fps)
            start = time.monotonic()
            try:
                wait = lambda s: time.sleep(s * slow)
                wait(0.8)
                for kind, value in todo:
                    if kind == "wait":
                        wait(value)
                    elif kind == "key":
                        client.key(value)
                        wait(pause)
                    else:
                        client.key("slash" if kind == "command" else "t")
                        wait(0.35)
                        client.type(value, 0.07 * slow)
                        wait(0.45)
                        client.key("Return")
                        wait(pause)
                time.sleep(max(0.0, seconds * slow - (time.monotonic() - start)) if points or duration else 0.6 * slow)
            finally:
                try:
                    recorder.communicate(b"q", timeout=120)
                except subprocess.TimeoutExpired:
                    recorder.kill()
            chat += [x.split("[CHAT] ", 1)[1] for x in client.log.read_text("utf-8", "replace").splitlines()[seen:] if "[CHAT] " in x]
        Path(out).parent.mkdir(parents=True, exist_ok=True)
        subprocess.run([ffmpeg, "-loglevel", "error", "-y", "-i", str(raw), "-vf", f"setpts=PTS/{slow},fps={fps}", "-an", "-c:v", "libx264",
                        "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out)], check=True, timeout=1800)
