"""Writes the documentation tables of a longform episode from script_plan.py + timeline.json + voice_lines.json.

    python3 pipeline/longdocs.py episodes/68_longform_hardcore-stick "Day 1: first night|Day 4: stair mining|..." [intro-title] [outro-title]

Creates  <episode>/script.md   (voices, chapter list with timestamps, every spoken line with its length)
and prints the YouTube chapter list ("0:00 Intro" + one line per chapter card, "m:ss Title") for UPLOAD.md.
"""
import json
import pathlib
import sys

ep = pathlib.Path(sys.argv[1]).resolve()
titles = sys.argv[2].split("|")
intro = sys.argv[3] if len(sys.argv) > 3 else "Intro"
outro = sys.argv[4] if len(sys.argv) > 4 else "Wrap-up"
tl = json.loads((ep / "timeline.json").read_text())
vl = json.loads((ep / "voice_lines.json").read_text())
ns = {}
exec((ep / "script_plan.py").read_text(), ns)
plan = ns["PLAN"]
cues = tl["cues"]


def mmss(x):
    return f"{int(x // 60)}:{int(x % 60):02d}"


chapters = [(0.0, intro)] + [(cues[f"k{i + 1}"]["start"], titles[i]) for i in range(len(titles))]
last = [c for c in cues if c.startswith("o1")]
if last:
    chapters.append((cues["o1"]["start"], outro))
voices = sorted({p[1] for p in plan if p[0] != "pause"})
out = [f"# Script - {ep.name}", "", f"Voices: {', '.join(voices)} (ElevenLabs eleven_multilingual_v2 via Claude Hub). Total {tl['total']:.1f} s ({mmss(tl['total'])}).", "",
       "## Chapters", "", "| # | time | title |", "|---|---|---|"]
for i, (t, name) in enumerate(chapters):
    out.append(f"| {i} | {mmss(t)} | {name} |")
out += ["", "## Spoken lines", "", "| id | voice | line | length |", "|---|---|---|---|"]
for p in plan:
    if p[0] == "pause":
        out.append(f"| {p[1]} | - | (silent beat) | {p[2]:.1f} s |")
    else:
        out.append(f"| {p[0]} | {p[1]} | {p[2]} | {vl[p[0]]['seconds']:.2f} s |")
(ep / "script.md").write_text("\n".join(out) + "\n")
print("\n".join(f"{mmss(t)} {name}" for t, name in chapters))
