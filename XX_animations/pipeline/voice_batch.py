"""Download all voice chunks of a longform episode from its script_plan.py + voice_map.txt (lines: "<id> <url hash prefix> <timestamp of the file name>").

    python3 pipeline/voice_batch.py episodes/66_longform_...  [YYYY-MM-DD]

URL = https://media.base44.com/files/public/<app>/<prefix>_speech-<date>T<timestamp>Z.mp3 ; the result is merged into voice_lines.json by fetch_voice.py."""
import json
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ep = pathlib.Path(sys.argv[1]).resolve()
date = sys.argv[2] if len(sys.argv) > 2 else "2026-11-18"
ns = {}
exec((ep / "script_plan.py").read_text(), ns)
plan = {p[0]: p for p in ns["PLAN"] if p[0] != "pause"}
base = "https://media.base44.com/files/public/6ad20e20be345b1574802da0/"
batch = []
seen = set()
for line in (ep / "voice_map.txt").read_text().split("\n"):
    if not line.strip():
        continue
    i, prefix, ts = line.split()
    if i not in plan:
        sys.exit(f"unknown id {i}")
    _, voice, text = plan[i]
    batch.append(dict(ep=str(ep.relative_to(ROOT)), id=i, voice=voice, text=text, url=f"{base}{prefix}_speech-{date}T{ts}Z.mp3", speed=0.97 if voice == "river" else 1, model="eleven_multilingual_v2"))
    seen.add(i)
missing = set(plan) - seen
if missing:
    print("WARNING: no voice for", sorted(missing))
out = pathlib.Path("/tmp") / f"batch_{ep.name}.json"
out.write_text(json.dumps(batch))
subprocess.run([sys.executable, str(ROOT / "pipeline" / "fetch_voice.py"), str(out)], check=True)
