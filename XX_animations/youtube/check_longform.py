#!/usr/bin/env python3
"""Checks the UPLOAD.md of a longform episode against youtube/LONGFORM_RULES.md (read-only).

    python3 youtube/check_longform.py episodes/68_longform_hardcore-stick [more episode folders]
"""
import pathlib
import re
import sys

MAX_TITLE, MAX_DESC, N_TAGS = 60, 900, 10


def check(ep):
    ep = pathlib.Path(ep)
    text = (ep / "UPLOAD.md").read_text(encoding="utf-8")
    title = re.search(r"\*\*Title:\*\* (.+)", text).group(1).strip()
    desc = re.search(r"\*\*Description:\*\*\s*```\n(.*?)\n```", text, re.S).group(1).strip()
    tags = [t.strip() for t in re.search(r"\*\*Tags:\*\* (.+)", text).group(1).split(",") if t.strip()]
    problems = []
    if len(title) > MAX_TITLE:
        problems.append(f"title has {len(title)} characters (max {MAX_TITLE})")
    first = desc.split("\n", 1)[0].strip()
    if not re.search(r"[.!?]$", first) or first.rstrip(".!?").lower() == title.rstrip(".!?").lower():
        problems.append("first description line must be the title written out as a full sentence")
    if len(desc) > MAX_DESC:
        problems.append(f"description has {len(desc)} characters (about {MAX_DESC} max)")
    if not re.search(r"(?i)#(minecraft)?animation\b", desc):
        problems.append("description lacks #animation / #minecraftanimation")
    if len(tags) != N_TAGS:
        problems.append(f"{len(tags)} tags (exactly {N_TAGS} required)")
    if len({t.lower() for t in tags}) != len(tags):
        problems.append("duplicate tags")
    if not (ep / "out" / "thumbnail.png").exists():
        problems.append("out/thumbnail.png missing (it must fit the title: check by eye)")
    return title, problems


if __name__ == "__main__":
    bad = 0
    for e in sys.argv[1:]:
        title, problems = check(e)
        print(f"{pathlib.Path(e).name}: {title!r}")
        for p in problems:
            print("   -", p)
        print("   OK" if not problems else "")
        bad += bool(problems)
    sys.exit(1 if bad else 0)
