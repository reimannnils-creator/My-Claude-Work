"""A pack's form, used by several players at once: PC (mouse), tablet (touch) and console (controller). Input is simulated on PackLab's picture of the UI."""
import json, shutil, subprocess, tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from . import api, packs

MODES = {"pc": ("desktop", 1920, 1080, "PC · Maus"), "touch": ("ipad", 2360, 1640, "iPad · Touch"), "konsole": ("konsole", 1920, 1080, "Konsole · Controller")}
CELL = (960, 540)


def neighbour(buttons, i, dx):
    """The button a press on the d-pad goes to: the nearest one in that direction, else the same."""
    mid = lambda b: (b["rect"][0] + b["rect"][2] / 2, b["rect"][1] + b["rect"][3] / 2)
    x, y = mid(buttons[i])
    far = [(abs(mid(b)[0] - x) + 4 * abs(mid(b)[1] - y), k) for k, b in enumerate(buttons) if (mid(b)[0] - x) * dx > 1]
    return min(far)[1] if far else i


def plan(mode, buttons, choice, at, t):
    """State of one player's input at time t: (hovered, pressed, pointer in pixels or None, hint)."""
    r = buttons[choice]["rect"]
    target = (r[0] + r[2] * .5, r[1] + r[3] * .6)
    pressed = choice if at <= t < at + .25 else None
    if mode == "pc":
        start = (buttons[-1]["rect"][0] + buttons[-1]["rect"][2], r[1] + r[3] * 3)
        k = min(1, max(0, (t - (at - 1.2)) / 1.0))
        k = k * k * (3 - 2 * k)
        p = tuple(a + (b - a) * k for a, b in zip(start, target))
        inside = next((i for i, b in enumerate(buttons) if b["rect"][0] <= p[0] <= b["rect"][0] + b["rect"][2] and b["rect"][1] <= p[1] <= b["rect"][1] + b["rect"][3]), None)
        return inside, pressed, p, "Klick" if pressed is not None else ""
    if mode == "touch":
        return None, pressed, target if at - .05 <= t < at + .3 else None, "Tippen" if pressed is not None else ""
    path = [0]
    while path[-1] != choice:
        n = neighbour(buttons, path[-1], 1 if choice > path[-1] else -1)
        if n == path[-1]:
            raise packs.PackError(f"Controller: von Button {path[-1]} führt kein Weg zu Button {choice}")
        path.append(n)
    step = sum(1 for k in range(1, len(path)) if t >= at - .5 * (len(path) - k))
    moved = step and t - (at - .5 * (len(path) - step)) < .25
    return path[step], pressed, None, "A" if pressed is not None else "Steuerkreuz ▶" if moved else ""


def run(app, s, script, out, say=print):
    """script: {form: {title, body, buttons}, seconds, fps, players: [{name, mode, choice, at}], results: [[t, chat line]], world: video}."""
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    form, fps, seconds = script["form"], int(script.get("fps", 15)), float(script.get("seconds", 6))
    for p in script["players"]:
        if p["mode"] not in MODES:
            raise packs.PackError(f"Modus unbekannt: {p['mode']} (möglich: {', '.join(MODES)})")
        if not 0 <= p["choice"] < len(form["buttons"]):
            raise packs.PackError(f"{p['name']}: Button {p['choice']} gibt es nicht")
    tmp = Path(tempfile.mkdtemp(prefix="packlab-uiplay-"))
    cache, report = {}, []

    def shots(wanted):
        jobs = [j for k, j in wanted.items() if k not in cache]
        for r, j in zip(api.render(app, s, jobs, lambda *x: None) if jobs else [], jobs):
            if not r["ok"]:
                raise packs.PackError(f"UI-Bild gelang nicht: {r.get('error')}")
            cache[j["key"]] = (j["out"], r.get("ui") or {})

    def job(mode, screen, state, at=None):
        device, w, h, _ = MODES[mode]
        key = json.dumps([mode, screen, state, at], sort_keys=True)
        return key, {"name": "ui", "key": key, "w": w, "h": h, "out": str(tmp / f"{abs(hash(key))}.png"),
                     "ui": {"screen": screen, "platform": device, "state": state, "buttons": True, "lang": "de_DE", **({} if at is None else {"time": at})}}

    buttons = {}
    for mode in {p["mode"] for p in script["players"]}:
        key, j = job(mode, "formular", {"form": form}, 3.0)
        shots({key: j})
        b = sorted((x for x in cache[key][1].get("buttons", []) if x["coll"] == "form_buttons" and x["index"] is not None), key=lambda x: x["index"])
        if len(b) != len(form["buttons"]):
            raise packs.PackError(f"{MODES[mode][3]}: {len(b)} von {len(form['buttons'])} Buttons sichtbar")
        buttons[mode] = b
        report += [f"{MODES[mode][3]}: {p}" for p in cache[key][1].get("problems", [])]
        for x in b:
            need = "button.menu_select"
            report.append(f"{MODES[mode][3]}: Button {x['index']} {'reagiert auf ' + need if need in x['from'] else 'hat KEINE Zuordnung für ' + need}, {x['rect'][2]}×{x['rect'][3]} px")

    frames = []
    for n in range(round(seconds * fps)):
        t, row, wanted = n / fps, [], {}
        for p in script["players"]:
            mode = p["mode"]
            if t < p["at"] + .45:
                hover, press, point, hint = plan(mode, buttons[mode], p["choice"], p["at"], t)
                states = {**({f"form_buttons[{hover}]": "hover"} if hover is not None else {}), **({f"form_buttons[{press}]": "pressed"} if press is not None else {})}
                key, j = job(mode, "formular", {"form": form, "states": states}, round(min(t, .6), 3))
            else:  # the form is closed, the server's messages stand in the chat
                point, hint = None, ""
                key, j = job(mode, "hud", {"chat": [line for at, line in script.get("results", []) if at <= t], "hotbar": [], "offhand": None, "armor": 0, "armor_items": []})
            wanted[key] = j
            row.append((key, point, hint, p))
        shots(wanted)
        frames.append(row)

    world = []
    if script.get("world"):
        subprocess.run(["ffmpeg", "-v", "error", "-i", script["world"], "-vf", f"fps={fps},scale={CELL[0]}:{CELL[1]}", str(tmp / "w%05d.png")], check=True)
        world = sorted(tmp.glob("w*.png"))
    font = next((ImageFont.truetype(f, 28) for f in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",) if Path(f).exists()), ImageFont.load_default(28))
    for n, row in enumerate(frames):
        cells = []
        for key, point, hint, p in row:
            path, _ = cache[key]
            _, w, h, label = MODES[p["mode"]]
            im = Image.open(path).convert("RGB")
            k = min(CELL[0] / w, CELL[1] / h)
            cell = Image.new("RGB", CELL, (0, 0, 0))
            at = ((CELL[0] - round(w * k)) // 2, (CELL[1] - round(h * k)) // 2)
            cell.paste(im.resize((round(w * k), round(h * k))), at)
            d = ImageDraw.Draw(cell, "RGBA")
            if point:
                x, y = at[0] + point[0] * k, at[1] + point[1] * k
                if p["mode"] == "pc":
                    d.polygon([(x, y), (x, y + 30), (x + 8, y + 23), (x + 14, y + 36), (x + 20, y + 33), (x + 14, y + 21), (x + 24, y + 21)], fill="white", outline="black")
                else:
                    d.ellipse([x - 26, y - 26, x + 26, y + 26], fill=(255, 255, 255, 90), outline=(255, 255, 255, 230), width=4)
            d.rectangle([0, 0, CELL[0], 42], fill=(0, 0, 0, 170))
            d.text((12, 6), f"{p['name']} · {label}", font=font, fill="white")
            if hint:
                d.text((CELL[0] - 12, 6), hint, font=font, fill=(255, 214, 90), anchor="ra")
            cells.append(cell)
        if world:
            cell = Image.open(world[min(n, len(world) - 1)]).convert("RGB")
            d = ImageDraw.Draw(cell, "RGBA")
            d.rectangle([0, 0, CELL[0], 42], fill=(0, 0, 0, 170))
            d.text((12, 6), "Mojangs Server · Welt", font=font, fill="white")
            cells.append(cell)
        sheet = Image.new("RGB", (CELL[0] * min(2, len(cells)), CELL[1] * ((len(cells) + 1) // 2)), (0, 0, 0))
        for i, c in enumerate(cells):
            sheet.paste(c, ((i % 2) * CELL[0], (i // 2) * CELL[1]))
        sheet.save(tmp / f"f{n:05d}.png")
    video = out / "uiplay.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", str(fps), "-i", str(tmp / "f%05d.png"), "-c:v", "libx264", "-pix_fmt", "yuv420p", str(video)], check=True)
    shutil.rmtree(tmp, ignore_errors=True)
    for line in report:
        say(line)
    return {"video": str(video), "frames": len(frames), "report": report}
