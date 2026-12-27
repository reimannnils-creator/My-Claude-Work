#!/usr/bin/env python3
"""Texte eines Zusammenschnitts: schreibt UPLOAD.md und die Zeile in youtube/plan.csv aus episodes/<folge>/meta.json.
    python3 pipeline/long_meta.py <folge>
meta.json: {title, sentence, chapters: [Name je Short], outro, tags: [10], hashtags, category, first_comment}. Die Zeiten kommen aus out/<folge>.mp4.chapters.json."""
import csv, json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
ep = sys.argv[1]; d = ROOT / "episodes" / ep
m = json.loads((d / "meta.json").read_text()); ch = json.loads((d / "out" / f"{ep}.mp4.chapters.json").read_text())
assert len(ch) == len(m["chapters"]), "ein Kapitelname pro Short"
lines = [f"{int(c['start'] // 60)}:{int(c['start'] % 60):02d} {n}" for c, n in zip(ch, m["chapters"])]
desc = "\n".join([m["sentence"], "", *lines, "", m["outro"], m["hashtags"]])
(d / "UPLOAD.md").write_text(f"# Upload text - {ep}\n\n**Title:** {m['title']}\n\n**Description:**\n```\n{desc}\n```\n\n**Tags:** {', '.join(m['tags'])}\n\n**First comment:** {m['first_comment']}\n\n**Thumbnail:** `out/thumbnail.png`\n")
p = ROOT / "youtube" / "plan.csv"
with p.open(newline="") as f:
    r = csv.DictReader(f); fields = r.fieldnames; rows = [x for x in r if x["episode"] != ep]
rows.append(dict(episode=ep, title=m["title"], description=desc, tags=",".join(m["tags"]), category=m["category"], first_comment=m["first_comment"]))
with p.open("w", newline="") as f:
    w = csv.DictWriter(f, fields, lineterminator="\n"); w.writeheader(); w.writerows(rows)
print(desc, len(desc))
