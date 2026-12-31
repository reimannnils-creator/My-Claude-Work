#!/usr/bin/env python3
"""Hängt fertige Shorts (1080x1920) zu einem Longform-Video 1920x1080 zusammen (kein Schnitt im Inhalt):
Short mittig in voller Höhe, links/rechts derselbe Clip vergrößert + stark unscharf + abgedunkelt, leichter Zoom.
Aufruf: compile_long.py out.mp4 ep1 ep2 ...   (Episodennamen unter episodes/<ep>/out/<ep>.mp4)
Der Hintergrund wird in 1/4 Größe unscharf gerechnet (gleiches Bild, viel schneller); jeder Short wird einzeln kodiert, dann verlustfrei verbunden.
CRF 23 hält 7 Minuten unter dem GitHub-Limit von 100 MB pro Datei."""
import concurrent.futures as cf, subprocess, sys, pathlib, json, tempfile
ROOT = pathlib.Path(__file__).resolve().parent.parent


def frames(p):
    return int(subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v", "-count_packets", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", p]).split(b",")[0])


def part(job):
    src, n, dst = job
    d = n / 30
    fc = ("[0:v]fps=30,split[a][b];"
          "[a]scale=480:-2:flags=area,crop=480:270,zoompan=z='1+0.0004*on':d=1:s=480x270:fps=30,boxblur=10:4,scale=1920:1080:flags=bicubic,eq=brightness=-0.18:saturation=1.1[bg];"
          "[b]scale=-2:1080:flags=lanczos[fg];[bg][fg]overlay=(W-w)/2:0,setsar=1,format=yuv420p[v];"
          f"[0:a]aformat=sample_rates=48000:channel_layouts=stereo,apad,atrim=0:{d:.6f}[a1]")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-filter_complex", fc, "-map", "[v]", "-map", "[a1]", "-frames:v", str(n), "-r", "30", "-c:v", "libx264", "-preset", "medium", "-tune", "animation", "-crf", "23",
                    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:a", "pcm_s16le", dst], check=True)


def main():
    out, eps = sys.argv[1], sys.argv[2:]
    with tempfile.TemporaryDirectory() as tmp:
        jobs, t, chapters = [], 0.0, []
        for i, ep in enumerate(eps):
            p = str(ROOT / "episodes" / ep / "out" / f"{ep}.mp4"); n = frames(p); jobs.append((p, n, f"{tmp}/{i:02d}.mkv"))
            chapters.append({"start": round(t, 2), "ep": ep, "dur": round(n / 30, 2)}); t += n / 30
        with cf.ThreadPoolExecutor(2) as ex:
            list(ex.map(part, jobs))
        pathlib.Path(tmp, "list.txt").write_text("".join(f"file '{d}'\n" for _, _, d in jobs))
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", f"{tmp}/list.txt", "-c:v", "copy", "-af", "alimiter=limit=0.66:level=false", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out], check=True)
    json.dump(chapters, open(out + ".chapters.json", "w"), indent=1)
    print("ok", out, round(t, 1), "s")


if __name__ == "__main__":
    main()
