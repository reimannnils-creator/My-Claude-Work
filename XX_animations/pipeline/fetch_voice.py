"""Download generated voice lines into episode folders and keep a machine-readable record.

    python3 fetch_voice.py batch.json

batch.json = list of
  {"ep": "episodes/06_...", "id": "z1", "url": "...mp3", "sha256": "...", "file_id": "...",
   "text": "...", "voice": "river", "speed": 0.97, "model": "eleven_multilingual_v2"}

For every entry: download -> audio/voice/<id>.mp3, verify sha256 (when given), then merge the entry
(plus duration and local sha256) into <ep>/voice_lines.json so every spoken line stays reproducible.
"""
import hashlib
import json
import pathlib
import subprocess
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent


def duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                         capture_output=True, text=True, check=True).stdout.strip()
    return round(float(out), 3)


def main(batch_file):
    entries = json.loads(pathlib.Path(batch_file).read_text())
    for e in entries:
        ep = ROOT / e["ep"]
        dest = ep / "audio" / "voice" / f"{e['id']}.mp3"
        dest.parent.mkdir(parents=True, exist_ok=True)
        if e.get("copy_from"):                       # a line reused from another episode
            dest.write_bytes((ROOT / e["copy_from"]).read_bytes())
        else:
            with urllib.request.urlopen(e["url"], timeout=60) as r:
                dest.write_bytes(r.read())
        sha = hashlib.sha256(dest.read_bytes()).hexdigest()
        if e.get("sha256") and e["sha256"] != sha:
            sys.exit(f"checksum mismatch for {e['ep']}/{e['id']}")
        rec_file = ep / "voice_lines.json"
        rec = json.loads(rec_file.read_text()) if rec_file.exists() else {}
        rec[e["id"]] = {k: e[k] for k in ("text", "voice", "speed", "model", "file_id", "url", "copy_from") if k in e}
        rec[e["id"]].update(file=f"audio/voice/{e['id']}.mp3", sha256=sha, seconds=duration(dest))
        rec_file.write_text(json.dumps(rec, indent=1, ensure_ascii=False))
        print(f"ok  {e['ep'].split('/')[-1]:34s} {e['id']:4s} {rec[e['id']]['seconds']:5.2f}s  {e['text'][:58]}")


if __name__ == "__main__":
    main(sys.argv[1])
