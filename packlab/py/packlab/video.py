"""A video of commands: each is typed into the chat, run by a simulated player in Mojang's server, and answered with the game's own words."""
import json, re, shutil, uuid
from pathlib import Path

from . import api, commands, forms, packs

CPS = 14  # typed characters per second
DAY = {"day": 1000, "noon": 6000, "sunset": 12000, "night": 13000, "midnight": 18000, "sunrise": 23000}
# what the player really has at the start, not the sample values of the HUD pictures
STATE = {"hotbar": [None] * 9, "xp": {"level": 0, "progress": 0}, "health": 20, "hunger": 20, "armor": 0}


def sky(todo, keys):
    """The film's sun and the title on screen do not come out of the recording: follow time set and title here."""
    runs = [k["t"] for k in keys if "type" not in k]
    times, now = [], 1000
    for c, t, key in zip(todo, runs, [k for k in keys if "type" not in k]):
        if m := re.fullmatch(r"time set (\w+)", c):
            new = DAY.get(m[1], int(m[1]) if m[1].isdigit() else None)
            if new is not None:
                times += [{"t": max(0, round(t - .05, 2)), "time": max(2, now)}, {"t": t, "time": max(2, new)}]
                now = new
        if m := re.fullmatch(r"title \S+ (title|subtitle|actionbar) (.+)", c):
            key[m[1]] = m[2]
    return [{"t": 0, "time": 1000}, *times]  # above 1 the film reads ticks


def blank(folder):
    """An empty resource pack: the renderer wants something to open."""
    folder.mkdir(parents=True)
    ident = lambda n: str(uuid.uuid5(uuid.NAMESPACE_OID, "packlab-video-" + n))
    (folder / "manifest.json").write_text(json.dumps({"format_version": 2, "header": {"name": "Video", "description": "leer", "uuid": ident("h"), "version": [1, 0, 0], "min_engine_version": [1, 21, 100]},
                                                      "modules": [{"type": "resources", "uuid": ident("m"), "version": [1, 0, 0]}]}), "utf-8")
    return folder


def answers(own, todo, world, seed, say):
    """What the game answers, from a second run with a real client of the same name (needs Go)."""
    if not (shutil.which("go") or Path("/usr/local/go/bin/go").is_file()):
        say("Ohne Go keine Antworten des Spiels im Chat.")
        return [[] for _ in todo]
    r = commands.run(own, [f"execute as @a[c=1] at @s run {c}" for c in todo], ["Steve"], world, seed, say=say)
    return [x["output"] for x in r]


def plan(todo, results, pause=2.5, lead=1.0):
    """(way of the player, HUD keys, seconds): typing ends, the command runs, its answer shows."""
    way, keys, t, done = [{"wait": lead}], [], lead, 0.0
    chat = []
    for c, out in zip(todo, results):
        typing = (len(c) + 1) / CPS + .4
        keys.append({"t": round(t, 2), "type": "/" + c, "cps": CPS, "hold": .4, "chat": list(chat)})
        t += typing
        way += [{"wait": round(t - done - (lead if not done else 0), 2)}, {"command": c}]
        done = t
        chat = [*chat, *[line[:100] for line in out[:3]]][-6:]
        keys.append({"t": round(t, 2), "chat": list(chat)})
        t += pause
    return way, keys, round(t + .5, 2)


def run(s, app, todo, out, world="flat", seed=None, camera=None, size="1280x720", fps=30, pause=2.5, shader=False, say=print):
    todo = [c.strip().lstrip("/") for c in todo if c.strip() and not c.lstrip().startswith("#")]
    if not todo:
        raise packs.PackError("Keine Commands angegeben")
    commands.world_type(world)
    way, keys, seconds = plan(todo, answers(s.base + s.packs, todo, world, seed, say), pause)
    time = sky(todo, keys)
    scene = {"time": time, "daylight": False, "world": {"type": world, **({"seed": seed} if seed is not None else {}), "size": [64, 64], "players": [{"name": "Steve", "at": [0, 0], "yaw": 180, "way": way}]},
             "camera": camera or {"player": "third", "of": "Steve", "distance": 6}, "hud": {"state": STATE, "keys": keys}, "size": size}
    out = Path(out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    jobs = api.film.plan(s, out.stem, scene, out, still=False, base=None, say=say, seconds=seconds, fps=fps, size=size, **({"look": "shader"} if shader else {}))
    r = api.film.cut(app, s, jobs, jobs[0]["out"], say) if len(jobs) > 1 else api.render(app, s, jobs, say)[0]
    if not r["ok"]:
        raise packs.PackError(r.get("error") or "Video gescheitert")
    return r
