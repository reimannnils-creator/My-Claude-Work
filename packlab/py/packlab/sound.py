"""The game's own sounds, mixed in space around the camera: FSB5 decoding, sound lookup in the pack stack, events of a take, stereo mix."""
import math, random, re, shutil, struct, subprocess, wave
from pathlib import Path

import numpy as np

from . import packs
from . import take as takes

EXTS = (".fsb", ".ogg", ".wav", ".mp3", ".flac")
GROUND, WATER, SNEAK, CLIMB = 1, 2, 4, 64
_COEF = np.array([(0, 0), (60, 0), (122, 60), (115, 52), (98, 55), (0, 0), (0, 0)], np.int32)
_OLD = {"grass_block": "grass", "sea_lantern": "seaLantern", "trip_wire": "tripWire", "iron_chain": "chain"}  # names blocks.json still uses
_SILENT = ("minecraft:item", "minecraft:xp_orb", "minecraft:lightning_bolt")
_RAIN = {"rain": 10.0, "thunder": 15.0}  # Mojang's rain files carry volume 0.02: the game stacks many of them


# --- decoding --------------------------------------------------------------------------------
def _fadpcm(data, channels):
    """All frames carry their own history, so they are decoded side by side."""
    n = len(data) // 0x8C // channels * channels
    f = np.frombuffer(data, np.uint8, n * 0x8C).reshape(n, 0x8C)
    coefs, shifts = f[:, :4].copy().view("<u4"), f[:, 4:8].copy().view("<u4")
    hist = f[:, 8:12].copy().view("<i2").astype(np.int32)
    words = f[:, 12:].copy().view("<u4")
    four = np.arange(8, dtype=np.uint32) * 4
    nib = ((words[:, :, None] >> four) & 15).astype(np.int32).reshape(n, 256)
    nib -= (nib & 8) << 1
    scaled = (nib << np.repeat(6 + ((shifts >> four) & 15).astype(np.int32), 32, axis=1)).T.copy()
    index = np.repeat(((coefs >> four) & 15) % 7, 32, axis=1).T
    c1, c2 = _COEF[index, 0], _COEF[index, 1]
    out = np.empty((256, n), np.int32)
    h1, h2 = hist[:, 0], hist[:, 1]
    for j in range(256):
        s = out[j]
        np.clip((scaled[j] - h2 * c2[j] + h1 * c1[j]) >> 6, -32768, 32767, out=s)
        h1, h2 = s, h1
    return out.T.reshape(-1, channels, 256).transpose(0, 2, 1).reshape(-1, channels)


def _fsb(raw):
    if raw[:4] != b"FSB5":
        raise packs.PackError("keine FSB5-Datei")
    version, _, headers, names, size, mode = struct.unpack_from("<6I", raw, 4)
    head = 0x3C if version == 1 else 0x40
    v = struct.unpack_from("<Q", raw, head)[0]
    rate = (4000, 8000, 11000, 11025, 16000, 22050, 24000, 32000, 44100, 48000, 96000)[v >> 1 & 15]
    channels, offset, count, more, o = (1, 2, 6, 8)[v >> 5 & 3], (v >> 7 & 0x7FFFFFF) * 32, v >> 34, v & 1, head + 8
    while more:
        c = struct.unpack_from("<I", raw, o)[0]
        more, length, kind = c & 1, c >> 1 & 0xFFFFFF, c >> 25
        if kind == 1:
            channels = raw[o + 4]
        elif kind == 2:
            rate = struct.unpack_from("<I", raw, o + 4)[0]
        o += 4 + length
    data = raw[head + headers + names + offset:head + headers + names + size]
    if mode == 16:
        pcm = _fadpcm(data, channels)
    elif mode == 2:
        pcm = np.frombuffer(data, "<i2", len(data) // 2 // channels * channels).reshape(-1, channels)
    else:
        raise packs.PackError(f"FSB-Format {mode} wird nicht unterstützt")
    return rate, pcm[:count].astype(np.float32) / 32768


def _ffmpeg(path):
    if not shutil.which("ffmpeg"):
        raise packs.PackError("Für eigene Tondateien (ogg/wav/mp3/flac) wird ffmpeg benötigt")
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-map", "0:a:0", "-f", "wav", "-c:a", "pcm_f32le", "-"], capture_output=True)
    raw, o, fmt = r.stdout, 12, None
    while o + 8 <= len(raw):  # a piped wav has no usable sizes for RIFF and data
        kind, n = raw[o:o + 4], struct.unpack_from("<I", raw, o + 4)[0]
        if kind == b"fmt ":
            fmt = struct.unpack_from("<HHI", raw, o + 8)
        elif kind == b"data" and fmt:
            body = raw[o + 8:]
            return fmt[2], np.frombuffer(body, "<f4", len(body) // 4 // fmt[1] * fmt[1]).reshape(-1, fmt[1]).copy()
        o += 8 + n + (n & 1)
    raise packs.PackError(f"Tondatei nicht lesbar: {Path(path).name}")


def decode(path):
    """Sound file -> (rate, float32 [n, channels])."""
    if Path(path).suffix.lower() != ".fsb":
        return _ffmpeg(path)
    try:
        return _fsb(Path(path).read_bytes())
    except (struct.error, ValueError, IndexError):
        raise packs.PackError(f"Beschädigte FSB-Datei: {Path(path).name}")


# --- lookup ----------------------------------------------------------------------------------
def _merge(low, high):
    """Higher packs win key by key; one event entry is replaced as a whole."""
    if not isinstance(low, dict) or not isinstance(high, dict) or "sound" in high:
        return high
    return {**low, **{k: _merge(low.get(k), v) for k, v in high.items()}}


def _val(v, rng, default=1.0):
    if isinstance(v, (list, tuple)) and v:
        return rng.uniform(float(v[0]), float(v[-1]))
    return float(v) if isinstance(v, (int, float)) else default


def _short(i):
    return i[10:] if i.startswith("minecraft:") else i


def _query(expr, props):
    """The few Molang forms sounds.json uses as a variant key."""
    expr = expr.strip()
    if m := re.match(r"(.+?)\?\s*'([^']*)'\s*:(.+)$", expr):
        cond, _, want = m[1].partition("==")
        got = _query(cond, props)
        hit = got == want.strip().strip("'") if want else got not in (None, "", "0", "False")
        return m[2] if hit else _query(m[3], props)
    if m := re.match(r"query\.(?:property\('([^']+)'\)|(\w+))$", expr):
        v = props.get(m[1] or m[2])
        return None if v is None else str(int(v)) if isinstance(v, (bool, int, float)) else str(v)
    return expr.strip("'")


class Sounds:
    def __init__(self, stack):
        self.stack, self.notes = stack, []
        self._files, self._pcm = {}, {}

    def note(self, text):
        if text not in self.notes:
            self.notes.append(text)

    def _json(self, rel):
        if rel not in self._files:
            data = {}
            for _, j in self.stack.merged(rel):
                if isinstance(j, dict):
                    j = j.get("sound_definitions", j) if rel.endswith("sound_definitions.json") else j
                    data = _merge(data, {_short(k) if rel == "blocks.json" else k: v for k, v in j.items() if k != "format_version"})
            self._files[rel] = data
        return self._files[rel]

    def definition(self, sound_id):
        d = self._json("sounds/sound_definitions.json").get(sound_id)
        return d if isinstance(d, dict) else None

    def file(self, name):
        for p in reversed(self.stack.layers["rp"]):
            for rel in (name, *(name + e for e in EXTS)):
                if rel.lower().endswith(EXTS) and (rel in p.fileset or (p.root / rel).is_file()):
                    return p.root / rel
        return None

    def pick(self, sound_id, rng):
        d = self.definition(sound_id)
        entries = [e if isinstance(e, dict) else {"name": e} for e in (d or {}).get("sounds") or []]
        entries = [e for e in entries if e.get("name")]
        if not entries:
            if sound_id and not sound_id.startswith("missing."):
                self.note(f"Unbekannter Ton: {sound_id}")
            return None
        e = rng.choices(entries, [max(0, e.get("weight", 1)) or 1e-9 for e in entries])[0]
        path = self.file(e["name"])
        if not path:
            self.note(f"Tondatei fehlt (Musik und manche Klangkulissen liefert Mojang nicht mit): {e['name']} (Ton {sound_id})")
            return None
        meta = {"3d": bool(e.get("is3D", not e.get("stream"))), "stream": bool(e.get("stream")), "min": d.get("min_distance"), "max": d.get("max_distance"), "category": d.get("category", "neutral")}
        return path, _val(e.get("volume"), rng), _val(e.get("pitch"), rng), meta

    def pcm(self, path):
        if path not in self._pcm:
            try:
                self._pcm[path] = decode(path)
            except packs.PackError as e:
                self.note(str(e))
                self._pcm[path] = None
        return self._pcm[path]

    def _entity(self, entity_id, event, props):
        """(sound, volume, pitch); False = named but silent; None = not named at all."""
        root = self._json("sounds.json").get("entity_sounds") or {}
        entities = root.get("entities") or {}
        mine = entities.get(entity_id) or entities.get(_short(entity_id)) or {}
        groups = [root.get("defaults") or {}, mine]
        var = mine.get("variants") or {}
        if var.get("key"):
            groups.append((var.get("map") or {}).get(_query(var["key"], {"is_baby": 0, **props})) or {})
        found, volume, pitch = None, 1.0, [1.0, 1.0]
        for g in groups:
            volume, pitch = g.get("volume", volume), g.get("pitch", pitch)
            if event in (g.get("events") or {}):
                found = g["events"][event]
        if found is None:
            return None
        if isinstance(found, dict):
            found, volume, pitch = found.get("sound", ""), found.get("volume", volume), found.get("pitch", pitch)
        return (found, volume, pitch) if found else False

    def entity(self, entity_id, event, props={}):
        """sounds.json entry of a mob; volume and pitch stay numbers or [lo, hi]."""
        return self._entity(entity_id, event, props) or None

    def level(self, event):
        """individual_event_sounds (explode, bow, ...); a plain sound id stands for itself."""
        e = ((self._json("sounds.json").get("individual_event_sounds") or {}).get("events") or {}).get(event)
        if isinstance(e, dict):
            return (e.get("sound"), e.get("volume", 1.0), e.get("pitch", 1.0)) if e.get("sound") else None
        return (e or event, 1.0, 1.0)

    def block_type(self, block_id):
        blocks = self._json("blocks.json")
        i = _short(block_id)
        return (blocks.get(i) or blocks.get(block_id) or blocks.get(_OLD.get(i)) or {}).get("sound") or "stone"

    def step(self, block_id, event="step"):
        """Sound of walking (step, jump, land, fall) on a block."""
        if _short(block_id) in ("air", "water", "flowing_water", "lava", "flowing_lava"):
            return None
        types = ((self._json("sounds.json").get("interactive_sounds") or {}).get("block_sounds")) or {}
        group = types.get(self.block_type(block_id)) or types.get("stone") or {}
        e = (group.get("events") or {}).get(event)
        e = {"sound": e} if isinstance(e, str) else e or {}
        if not e.get("sound"):
            return None
        return e["sound"], e.get("volume", group.get("volume", 1.0)), e.get("pitch", group.get("pitch", 1.0))

    def client(self, kind, i):
        """The description file of the highest layer that defines an id, parsed."""
        hit = self.stack.catalog.get(kind, {}).get(i)
        if not hit:
            return {}
        try:
            return packs.load(self.stack.layers["bp" if kind == "bp_entity" else "rp"][hit[0]].root / hit[1])
        except Exception:
            return {}


def effect(sounds, entity_id, short_or_id):
    """Short name of a client entity's sound_effects (or a plain sound id) -> sound id."""
    d = sounds.client("entity", entity_id).get("minecraft:client_entity", {}).get("description", {})
    i = (d.get("sound_effects") or {}).get(short_or_id, short_or_id)
    if sounds.definition(i):
        return i
    sounds.note(f"Unbekannter Ton-Effekt: {short_or_id} ({entity_id})")
    return None


# --- events of a take ------------------------------------------------------------------------
def _interval(sounds, entity_id):
    """(value, range, event, baby event) of the behaviour file, else the game's usual 8 s + 0..16 s."""
    e = sounds.client("bp_entity", entity_id).get("minecraft:entity", {})
    found = e.get("components", {}).get("minecraft:ambient_sound_interval")
    if found is None:
        for g in e.get("component_groups", {}).values():
            c = g.get("minecraft:ambient_sound_interval")
            if c and c.get("event_name", "ambient") == "ambient" and c.get("value", 8) > 0:
                found = c
                break
    c = found or {}
    baby = next((x.get("event_name") for x in c.get("event_names") or [] if x.get("condition") == "query.is_baby"), "ambient.baby")
    return float(c.get("value", 8)), float(c.get("range", 16)), c.get("event_name", "ambient"), baby


class _Mob:
    def __init__(self, cast, tps):
        self.n, self.type, self.start, self.track, self.tps = cast["n"], cast["type"], cast.get("from", 0), cast["track"], tps
        self.traits = cast.get("traits") or []

    def pos(self, t):
        x = min(max(t * self.tps - self.start, 0), len(self.track) - 1)
        i = int(x)
        a, b = self.track[i], self.track[min(i + 1, len(self.track) - 1)]
        return [a[k] + (b[k] - a[k]) * (x - i) + (0.5 if k == 1 else 0) for k in range(3)]

    def props(self, tick):
        out = {}
        for t, p in self.traits:
            if t <= max(tick, self.start):
                out = {**p, **(p.get("properties") or {})}
        return out


def _ground(take, vol, x, y, z):
    """Block id under the feet; snow layers and carpets sound themselves."""
    ox, oy, oz = take["origin"]
    ix, iz = math.floor(x) - ox, math.floor(z) - oz
    if not (0 <= ix < vol.shape[0] and 0 <= iz < vol.shape[1]):
        return "minecraft:stone"

    def at(h):
        k = math.floor(h) - oy
        return take["palette"][vol[ix, iz, k]]["id"] if 0 <= k < vol.shape[2] else "minecraft:air"
    here = at(y + 0.01)
    if here.endswith(("carpet", "snow_layer")):
        return here
    below = at(y - 0.2)
    return below if below != "minecraft:air" else at(y - 1.2)


def events(take, sounds, *, seed=1, music=False, effects=None, extra=None):
    """What a take sounds like: [{t, sound, volume, pitch, pos, who, why, track?, loop?}], sorted by time."""
    tps, seconds = take.get("tps", 20), take["ticks"] / take.get("tps", 20)
    mobs = {c["n"]: _Mob(c, tps) for c in take["cast"] if c.get("track")}
    out = []

    def rand(*key):
        return random.Random(":".join(map(str, (seed, *key))))

    def add(t, spec, rng, why, pos=None, mob=None, follow=False, pitch=0.0, gain=1.0, **more):
        if not spec or not spec[0] or spec[0].startswith("missing."):
            return
        e = {"t": round(t, 3), "sound": spec[0], "volume": _val(spec[1], rng) * gain, "pitch": _val(spec[2], rng) + pitch,
             "pos": pos if pos is not None or mob is None else mob.pos(t), "who": None if mob is None else mob.n, "why": why, **more}
        if follow and mob is not None:
            e["track"] = mob.pos
        out.append(e)

    def voice(t, mob, event, rng, why):
        props = mob.props(round(t * tps))
        add(t, sounds.entity(mob.type, event, props), rng, why, mob=mob, follow=True, pitch=0.5 if props.get("is_baby") else 0.0)

    vol = takes.blocks(take) if take.get("blocks") else None
    for m in mobs.values():
        rng = rand("mob", m.n)
        born = m.start / tps
        if m.type == "minecraft:lightning_bolt":
            for event, sound in (("thunder", "ambient.weather.thunder"), ("explode", "ambient.weather.lightning.impact")):
                add(born, sounds.entity(m.type, event) or (sound, 1000.0, 1.0), rng, "lightning", mob=m)
            continue
        if m.type == "minecraft:arrow" and m.start > 0:
            add(born, sounds.level("bow"), rng, "shot", mob=m)
        if m.type in _SILENT:
            continue
        _footsteps(take, sounds, m, vol, tps, rng, add)
        value, spread, plain, baby = _interval(sounds, m.type)
        wait = rand("ambient", m.n)
        t, end = born + wait.uniform(0, value + spread), born + len(m.track) / tps
        while t < end:
            props = m.props(round(t * tps))
            event = baby if props.get("is_baby") and sounds.entity(m.type, baby, props) else plain
            voice(t, m, event, wait, "ambient")
            t += max(1.0, value + wait.uniform(0, spread))

    found = take.get("events") or []
    died = {(e["t"], e.get("n")) for e in found if e["type"] == "die"}
    blown = {(e["t"], e.get("n")) for e in found if e["type"] == "explosion"}
    for i, ev in enumerate(found):
        rng, kind, tick = rand("event", i), ev["type"], ev["t"]
        t, m = tick / tps, mobs.get(ev.get("n"))
        if kind == "explosion":
            spec = sounds.level("explode")
            add(t, spec and (spec[0], 4.0, [0.56, 0.84]), rng, "explosion", mob=m)
        elif kind == "projectile_hit":
            name = {"minecraft:arrow": "bow.hit", "minecraft:thrown_trident": "item.trident.hit_ground"}.get(m.type if m else "")
            if name:
                add(t, sounds.level(name), rng, "projectile hit", pos=ev.get("at"), mob=m)
        elif not m or m.type in _SILENT:
            continue
        elif kind in ("hurt", "die"):
            if kind == "hurt" and ((tick, m.n) in died or (tick, m.n) in blown) or kind == "die" and (tick, m.n) in blown:
                continue
            event = "death" if kind == "die" else "hurt"
            wet = m.track[min(max(tick - m.start, 0), len(m.track) - 1)][6] & WATER
            if wet and sounds.entity(m.type, event + ".in.water", m.props(tick)):
                event += ".in.water"
            voice(t, m, event, rng, event)
            by = mobs.get(ev.get("by"))
            if kind == "hurt" and ev.get("cause") == "projectile" and by is not m:
                add(t, sounds.level("bow.hit"), rng, "projectile hit", mob=m)
        elif kind == "attack":
            voice(t, m, "attack", rng, "attack")
        elif kind == "swing":
            voice(t, m, "attack.nodamage", rng, "attack")
        elif kind == "trigger" and "start_exploding" in str(ev.get("name")):
            add(t, sounds.entity(m.type, "fuse", m.props(tick)) or ("random.fuse", 1.0, 0.5), rng, "fuse", mob=m, follow=True)

    weather = take.get("weather")
    if weather in _RAIN:
        add(0, ("ambient.weather.rain", _RAIN[weather], 1.0), rand("rain"), "weather", loop=seconds)
    _biome(take, sounds, seconds, tps, rand, add, music)

    for i, fx in enumerate(effects or []):
        m = mobs.get(fx.get("n"))
        if m:
            add(float(fx["t"]), (effect(sounds, m.type, fx["effect"]), 1.0, 1.0), rand("effect", i), "effect", mob=m, follow=True)
    for i, x in enumerate(extra or []):
        m = None if x.get("at") is not None else mobs.get(x.get("n"))
        add(float(x.get("t", 0)), (x.get("sound"), x.get("volume", 1.0), x.get("pitch", 1.0)), rand("extra", i), "script", pos=x.get("at"), mob=m, follow=True)
    return sorted(out, key=lambda e: e["t"])


def _footsteps(take, sounds, m, vol, tps, rng, add):
    """Like the game: a step whenever distanceWalked * 0.6 passes the next whole number."""
    walked, due, peak = 0.0, 1, None
    for k in range(1, len(m.track)):
        a, b, t = m.track[k - 1], m.track[k], (m.start + k) / tps
        flags, dx, dy, dz = b[6], b[0] - a[0], b[1] - a[1], b[2] - a[2]
        if dx * dx + dy * dy + dz * dz > 9:  # teleport
            peak = None
            continue

        def block(event, why):
            x, y, z = b[:3]
            spec = vol is not None and sounds.step(_ground(take, vol, x, y, z), event)
            add(t, spec, rng, why, pos=[x, y, z], mob=m)

        def own(event, why, gain=1.0):
            props = m.props(m.start + k)
            spec = sounds._entity(m.type, event, props)
            if spec:
                add(t, spec, rng, why, pos=list(b[:3]), mob=m, gain=gain)
            return spec is not None

        if flags & WATER and not a[6] & WATER:
            own("splash", "splash", 0.35)
        if flags & (WATER | CLIMB):
            peak = None
        elif not flags & GROUND:
            peak = b[1] if peak is None else max(peak, b[1])
        elif peak is not None:
            drop, peak = peak - b[1], None
            if drop >= 1.2:
                own("land", "landing") or block("land", "landing")
            if drop > 3.5:
                own("fall.big" if drop > 7 else "fall.small", "fall")
                block("fall", "fall")
        if flags & (GROUND | WATER | CLIMB):
            walked += math.hypot(dx, dz, dy if flags & CLIMB else 0) * 0.6
            if int(walked) >= due:
                due = int(walked) + 1
                if flags & WATER:
                    own("swim", "swim", 0.35)
                elif not flags & SNEAK and not own("step", "step"):
                    block("step", "step")


def _biome(take, sounds, seconds, tps, rand, add, music):
    b = take.get("biomes") or {}
    if not b.get("names"):
        return
    main = b["names"][int(np.bincount(b.get("cells") or [0]).argmax())]
    main = main if ":" in main else "minecraft:" + main
    comp = sounds.client("client_biome", main).get("minecraft:client_biome", {}).get("components", {})
    amb = comp.get("minecraft:ambient_sounds") or {}
    if amb.get("loop"):
        add(0, sounds.level(amb["loop"]), rand("biome"), "biome", loop=seconds)
    extra = amb.get("addition") or {}
    if extra.get("asset"):
        rng = rand("addition")
        for tick in range(take["ticks"]):
            if rng.random() < extra.get("chance", 0):
                add(tick / tps, sounds.level(extra["asset"]), rng, "biome")
    if music:
        name = (comp.get("minecraft:biome_music") or {}).get("music_definition")
        track = sounds._json("sounds/music_definitions.json").get(name or "game") or {}
        add(0, (track.get("event_name", "music.game"), 1.0, 1.0), rand("music"), "music", loop=seconds)


# --- mixing ----------------------------------------------------------------------------------
def _resample(data, step):
    n = max(1, int(len(data) / step))
    at = np.arange(n) * step
    i = np.minimum(at.astype(np.int64), len(data) - 1)
    j = np.minimum(i + 1, len(data) - 1)
    w = (at - i).astype(np.float32)[:, None]
    return data[i] * (1 - w) + data[j] * w


def _voice(sounds, ev, rng, rate):
    """One variant of an event, pitched to the output rate: (samples, volume, meta)."""
    got = sounds.pick(ev["sound"], rng)
    if not got:
        return None
    path, volume, pitch, meta = got
    pcm = sounds.pcm(path)
    if not pcm or not len(pcm[1]):
        return None
    step = pcm[0] / rate * min(4.0, max(0.05, pitch * ev.get("pitch", 1.0)))
    return _resample(pcm[1][:, :2], step), volume * ev.get("volume", 1.0), meta


def _loop(sounds, ev, rng, rate):
    """Variants of a sound one after the other, crossfaded, for the length of the loop."""
    total = int(ev["loop"] * rate)
    out, at, loudest, meta = np.zeros((total, 2), np.float32), 0, 0.0, None
    while at < total:
        v = _voice(sounds, ev, rng, rate)
        if not v:
            return None
        data, volume, meta = v
        data = data * min(volume, 1.0) * (math.sqrt(0.5) if data.shape[1] == 1 else 1.0)  # mono sits in the middle
        loudest = max(loudest, volume)
        fade = max(1, min(rate // 2, len(data) // 4))
        ramp = np.sin(np.linspace(0, math.pi / 2, fade, dtype=np.float32))[:, None]
        if at:
            data[:fade] *= ramp
        data[-fade:] *= ramp[::-1]
        n = min(len(data), total - at)
        out[at:at + n] += data[:n]
        at += max(1, len(data) - fade)
    edge = min(rate // 5, total // 2)
    if edge:
        ramp = np.linspace(0, 1, edge, dtype=np.float32)[:, None]
        out[:edge] *= ramp
        out[-edge:] *= ramp[::-1]
    return out, loudest, meta


def _limit(x, rate, top=0.95):
    """Gain rides the peaks with 2 ms blocks of look-ahead; a soft knee catches what is left."""
    size = max(1, rate // 500)
    n = -(-len(x) // size)
    pad = np.zeros((n * size, x.shape[1]), np.float32)
    pad[:len(x)] = x
    peak = np.abs(pad).reshape(n, size * x.shape[1]).max(axis=1)
    need = np.minimum(1.0, top / np.maximum(peak, 1e-9))
    if n and need.min() < 1:
        wide = np.pad(need, 3, constant_values=1.0)
        need = np.min([wide[i:i + n] for i in range(7)], axis=0)
        g, up = need.tolist(), 1 - math.exp(-size / rate / 0.25)
        for i in range(1, n):
            g[i] = min(g[i], g[i - 1] + (1 - g[i - 1]) * up)
        x = x * np.interp(np.arange(len(x)), np.arange(n) * size + size / 2, g).astype(np.float32)[:, None]
    over = np.abs(x) > 0.9
    x[over] = np.sign(x[over]) * (0.9 + 0.08 * np.tanh((np.abs(x[over]) - 0.9) / 0.08))
    return x


def mix(events, camera, seconds, sounds, *, rate=48000, volume=1.0, seed=1, reach=1.0):
    """Events + camera(t) -> (position, right vector) become a stereo track [n, 2]. reach 1 = the game's hearing distances, 2 = twice as far."""
    total, chunk = max(0, round(seconds * rate)), rate // 50
    out = np.zeros((total, 2), np.float32)
    grid = {}

    def cam(k):
        if k not in grid:
            p, r = camera(k * chunk / rate)
            r = np.asarray(r, np.float64)
            grid[k] = np.asarray(p, np.float64), r / (np.linalg.norm(r) or 1)
        return grid[k]

    for index, ev in enumerate(events):
        start = round(ev["t"] * rate)
        if start >= total:
            continue
        rng = random.Random(f"{seed}:{index}:{ev['sound']}")
        looped = ev.get("loop")
        v = (_loop if looped else _voice)(sounds, ev, rng, rate)
        if not v:
            continue
        data, loud, meta = v
        amp = 1.0 if looped else min(loud, 1.0)  # loops carry their volume already
        skip = max(0, -start)
        data, start = data[skip:skip + total - max(start, 0)], max(start, 0)
        n = len(data)
        if not n or amp <= 0:
            continue
        place = ev.get("track") or ((lambda _, p=ev["pos"]: p) if ev.get("pos") is not None else None)
        if place is None or not meta["3d"]:
            if data.shape[1] == 1:
                data = np.repeat(data * math.sqrt(0.5), 2, axis=1)
            out[start:start + n] += data * amp
            continue
        first, last = start // chunk, (start + n - 1) // chunk + 1
        low = float(meta["min"] or 0)
        high = max(low + 1, float(meta["max"] or 16 * max(loud, 1)))
        gains = np.empty((last - first + 1, 2))
        for i, k in enumerate(range(first, last + 1)):
            eye, right = cam(k)
            d = np.asarray(place(k * chunk / rate), np.float64) - eye
            far = float(np.linalg.norm(d))
            side = float(d @ right) / far * min(1.0, far) if far > 1e-6 else 0.0
            angle = (max(-1.0, min(1.0, side * 0.95)) + 1) * math.pi / 4
            g = amp * max(0.0, min(1.0, (high - far / reach) / (high - low)))
            gains[i] = g * math.cos(angle), g * math.sin(angle)
        xs, at = np.arange(first, last + 1) * chunk, np.arange(start, start + n)
        mono = data.mean(axis=1)
        for c in (0, 1):
            out[start:start + n, c] += mono * np.interp(at, xs, gains[:, c]).astype(np.float32)
    return _limit(out * volume, rate) if total else out


def write_wav(path, audio, rate=48000):
    a = np.atleast_2d(np.asarray(audio, np.float32))
    with wave.open(str(path), "wb") as w:
        w.setnchannels(a.shape[1])
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes((np.clip(a, -1, 1) * 32767).round().astype("<i2").tobytes())
