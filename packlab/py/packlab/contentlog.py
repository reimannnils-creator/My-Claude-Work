"""Parse the content log of the Bedrock Dedicated Server into structured entries."""
import re
from collections import Counter

# "[2026-12-22 10:00:00:123 ERROR] [Json] msg", optionally prefixed by "NO LOG FILE! - "
_BDS = re.compile(r"^(?:NO LOG FILE! - )?\[(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(?:[:.]\d+)?) "
                  r"(ERROR|WARN|WARNING|INFO|VERBOSE)\]\s?(?:\[([^\]\[]+)\]\s?)?(.*)$")
# "10:00:00[Json][error]-SomePack | path/file.json | msg"
_FILE = re.compile(r"^(\d\d:\d\d:\d\d(?:[:.]\d+)?)\[([^\]\[]+)\]\[(\w+)\]-?\s?(.*)$")
_CONTINUATION = re.compile(r"^(\s+\S|at |Caused by)")
_PATH = re.compile(r"^[^:*?\"<>]*(/[^/]*|\.(json|js|ts|png|tga|lang|material|mcfunction|mcstructure))$")
_LEVELS = {"error": "error", "warn": "warning", "warning": "warning", "info": "info",
           "inform": "info", "verbose": "verbose"}


def _split_pipes(rest, has_pack):
    """Split "pack | file | message" into (pack, file, message)."""
    parts = rest.split(" | ")
    pack = file = ""
    if len(parts) > 1 and _PATH.match(parts[0].strip()):
        file = parts.pop(0).strip()
    elif len(parts) > 2 and _PATH.match(parts[1].strip()):
        pack, file = parts.pop(0).strip(), parts.pop(0).strip()
    elif len(parts) > 1 and has_pack:
        pack = parts.pop(0).strip()
    return pack, file, " | ".join(parts).strip()


def _entry(line, no):
    bare = line.rstrip("\r")
    time, level, category, pack, file, message = "", "info", "Server", "", "", bare.strip()
    if m := _BDS.match(bare):
        time, level, category, rest = m.groups()
        level, category = _LEVELS[level.lower()], category or "Server"
        pack, file, message = _split_pipes(rest, False)
    elif (m := _FILE.match(bare)) and m[3].lower() in _LEVELS:
        time, category, level, rest = m.groups()
        level = _LEVELS[level.lower()]
        pack, file, message = _split_pipes(rest, True)
    return {"time": time, "level": level, "category": category, "pack": pack, "file": file,
            "message": message, "raw": line, "line_no": no}, m is not None


def parse(text):
    lines = text.split("\n")
    if lines and lines[-1] == "":
        lines.pop()
    entries, open_entry = [], False
    for no, line in enumerate(lines, 1):
        entry, headed = _entry(line, no)
        blank = not line.strip()
        if not headed and entries and (blank or (open_entry and _CONTINUATION.match(line))):
            last = entries[-1]
            last["raw"] += "\n" + line
            if not blank:
                last["message"] += "\n" + line.rstrip("\r")
            continue
        entries.append(entry)
        open_entry = headed
    return entries


def summary(entries):
    levels = dict.fromkeys(("error", "warning", "info", "verbose"), 0)
    levels.update(Counter(e["level"] for e in entries))
    return {"total": len(entries), "levels": levels,
            "categories": dict(Counter(e["category"] for e in entries))}


def dedupe(entries):
    seen = {}
    for e in entries:
        key = tuple(e[k] for k in ("level", "category", "pack", "file", "message"))
        if key in seen:
            seen[key]["count"] += e.get("count", 1)
        else:
            seen[key] = {**e, "count": e.get("count", 1)}
    return list(seen.values())
