#!/usr/bin/env python3
"""Hängt fertige Shorts (1080x1920) zu einem Longform-Video 1920x1080 zusammen (kein Schnitt im Inhalt):
Short mittig in voller Höhe, links/rechts derselbe Clip vergrößert + stark unscharf + abgedunkelt, leichter Zoom.
Aufruf: compile_long.py out.mp4 ep1 ep2 ...   (Episodennamen unter episodes/<ep>/out/<ep>.mp4)"""
import subprocess, sys, pathlib, json
ROOT = pathlib.Path(__file__).resolve().parent.parent
out, eps = sys.argv[1], sys.argv[2:]
def dur(p):
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p]))
inputs, fc, t, chapters = [], [], 0.0, []
for i, ep in enumerate(eps):
    p = ROOT / "episodes" / ep / "out" / f"{ep}.mp4"; d = dur(str(p)); inputs += ["-i", str(p)]; chapters.append((t, ep, d)); t += d
    fc.append(f"[{i}:v]split[a{i}][b{i}];"
              f"[a{i}]scale=1920:-2,crop=1920:1080,boxblur=40:8,eq=brightness=-0.18:saturation=1.1,zoompan=z='1.0+0.0004*on':d=1:s=1920x1080:fps=30[bg{i}];"
              f"[b{i}]scale=-2:1080[fg{i}];[bg{i}][fg{i}]overlay=(W-w)/2:0,setsar=1[v{i}]")
n = len(eps)
fc += [f"[{i}:a]aformat=sample_rates=48000:channel_layouts=stereo[a{i}x]" for i in range(n)]
fc.append("".join(f"[v{i}][a{i}x]" for i in range(n)) + f"concat=n={n}:v=1:a=1[v][a]")
cmd = ["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", ";".join(fc), "-map", "[v]", "-map", "[a]", "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out]
subprocess.run(cmd, check=True)
json.dump([{"start": round(s, 2), "ep": e, "dur": round(d, 2)} for s, e, d in chapters], open(out + ".chapters.json", "w"), indent=1)
print("ok", out, round(t, 1), "s")
