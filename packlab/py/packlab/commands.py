"""Run commands on Mojang's server, one after another, and return what the game answered to each."""
import re

from . import bds, forms, nbt, packs

_STAMP = re.compile(r"^(?:NO LOG FILE! - )?\[[\d\-: ]+ (INFO|WARN|ERROR)\] ?")
_MARK = re.compile(r"Unknown command: plmark(\d+)\.")


def world_type(value):
    """"normal", "flat", "void", "old" or "flat:bedrock,2*dirt,grass_block" (bottom up)."""
    if value is None or value in nbt.WORLDS:
        return value
    if value.startswith("flat:"):
        layers = [re.fullmatch(r"(?:(\d+)\*)?([a-z_:]+)", x.strip()) for x in value[5:].split(",")]
        if all(layers):
            return [(m[2], int(m[1] or 1)) for m in layers]
    raise packs.PackError(f"Welttyp unbekannt: {value} (möglich: {', '.join(nbt.WORLDS)}, flat:Block,2*Block …)")


def split(lines, count):
    """The server's output per command: everything between two markers."""
    out, now = [[] for _ in range(count)], -1
    for line in lines:
        if m := _MARK.search(line):
            now = int(m[1])
        elif 0 <= now < count:
            text = _STAMP.sub("", line).strip()
            if text and "PackLab" not in text and "plmark" not in text:
                out[now].append(text)
    return out


def run(own, commands, players=(), world="flat", seed=None, pause=.3, say=print):
    """players: names of real clients that join first (operators), so commands have someone to act on.
    Returns [{command, output: [server lines]}]."""
    commands = [c.strip().lstrip("/") for c in commands if c.strip() and not c.lstrip().startswith("#")]
    wt = world_type(world)
    lines = []
    batch = [x for i, c in enumerate(commands) for x in (f"plmark{i}", c)] + [f"plmark{len(commands)}"]
    server = {"world_type": wt, "seed": seed if seed is not None else (1 if wt in ("normal", "old") else None)}
    if players:
        linger = len(batch) * pause / 2 + 3
        script = {"players": [{"name": n, "mode": "pc", "steps": [{"wait": linger}]} for n in players], "linger": 1,
                  "timeout": linger + 60, "console": [[0, f'op "{n}"'] for n in players] + [[1 + i * pause / 2, c] for i, c in enumerate(batch)]}
        forms.run(own, script, say, log_cb=lines.append, **server)
    else:
        bds.run([p.root for p in own if p.kind == "bp"], [p.root for p in own if p.kind == "rp"], commands=batch,
                seconds=2, command_delay=pause / 2, log_cb=lines.append, **server)
    return [{"command": c, "output": o} for c, o in zip(commands, split(lines, len(commands)))]
