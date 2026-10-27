"""Builds shorts_player.html: one self-contained file with all finished shorts, YouTube-Shorts style.

    python3 pipeline/build_player.py [out.html]

The videos are re-encoded to 720x1280 (CRF 28) so the file stays small (about 20 MB with base64) and are embedded
as base64 inside the HTML. The list below decides the order and the two channels (math / mc).
"""
import base64
import json
import pathlib
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
LIST = [  # (set, folder, title, description, fake like seed)
    ("math", "01_math_zero-point-zero-one", "Is 0.000...1 a number?", "Infinitely many zeros, then a 1 - what is that? Spoiler: it is zero. Plus 0.999... = 1.", 1280),
    ("math", "04_math_axioms", "Axioms: change the rules, change the maths", "Euclid, Peano and the parallel axiom: a triangle has 180 degrees on a plane, 270 on a sphere.", 940),
    ("math", "06_math_pi-from-randomness", "Pi from random darts", "Throw random darts at a square, count the hits inside the quarter circle, and out comes pi.", 1730),
    ("math", "07_math_golden-angle", "The golden angle", "Why sunflower seeds turn by 137.5 degrees: no gaps, perfect packing.", 2210),
    ("math", "08_math_gauss-5050", "Gauss and the 5050", "Add 1 to 100 in seconds: two staircases make one rectangle. Now try 1 to 1000!", 1980),
    ("math", "09_math_exponential-paper-folds", "Fold paper 42 times", "Exponential growth: every fold doubles the stack. 42 folds reach past the Moon.", 3120),
    ("math", "10_math_hilberts-hotel", "Hilbert's Hotel", "A full hotel with infinitely many rooms still has space for more guests.", 2540),
    ("mc", "02_minecraft_dig_straight_down".replace("_dig_straight_down", "_dig-straight-down"), "Never dig straight down", "Minecraft survival tip with diamond ore, a wooden pickaxe and a creeper.", 4310),
    ("mc", "05_minecraft_java-vs-bedrock", "POV: Java vs Bedrock bridging", "Same gap, same bridge. One player panics, the other whistles and fast-bridges.", 5200),
    ("mc", "11_minecraft_nether-bed", "Never sleep in the Nether", "Minecraft survival tip: find a safe place to sleep. Not here.", 3890),
    ("mc", "12_minecraft_fishing-boots", "Fishing in Minecraft be like", "So relaxing... until you check what is behind you.", 4720),
    ("mc", "13_minecraft_pickaxe-tiers", "Minecraft pickaxe tiers, ranked", "Wooden to netherite - and gold, which mines like wood.", 3340),
]


def main(out):
    items = []
    with tempfile.TemporaryDirectory() as tmp:
        for i, (s, folder, title, desc, seed) in enumerate(LIST):
            src = ROOT / "episodes" / folder / "out" / f"{folder}.mp4"
            dst = pathlib.Path(tmp) / f"{folder}.mp4"
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-vf", "scale=720:1280:flags=lanczos",
                            "-c:v", "libx264", "-crf", "28", "-preset", "slow", "-pix_fmt", "yuv420p",
                            "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", str(dst)], check=True)
            items.append(dict(id=folder, set=s, title=title, desc=desc, seed=seed, b64=base64.b64encode(dst.read_bytes()).decode()))
    html = (ROOT / "pipeline" / "player_template.html").read_text().replace("/*VIDEOS*/", json.dumps(items).replace("</", "<\\/"))
    pathlib.Path(out).write_text(html)
    print(f"{out}: {len(html) / 1e6:.1f} MB, {len(items)} videos")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else str(ROOT / "shorts_player.html"))
