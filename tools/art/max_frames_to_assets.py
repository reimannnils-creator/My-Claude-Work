"""max_frames_to_assets.py – legt die Drehbilder des 3D-Piks (max3d.py --frames) als Bildsätze in den Asset-Katalog.

Erzeugen der Bilder (ca. 2 Minuten je 6 Bilder; in zwei Teilen parallel möglich):
    python3 max3d.py --frames 13 --size 480 --ss 2 --span 36 --part 1/2 --out-dir /tmp/m3d/frames
    python3 max3d.py --frames 13 --size 480 --ss 2 --span 36 --part 2/2 --out-dir /tmp/m3d/frames
Dann:  python3 max_frames_to_assets.py /tmp/m3d/frames
Ergebnis: Assets.xcassets/MaxPiks/max-piks-00 … -12 (Blick von −18° bis +18°, @2x, 480 px = 240 pt)
"""
import json
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
CAT = os.path.normpath(os.path.join(HERE, "..", "..", "BetterVok", "Resources", "Assets.xcassets", "MaxPiks"))
INFO = {"author": "xcode", "version": 1}


def main(src):
    names = sorted(f for f in os.listdir(src) if f.startswith("f") and f.endswith(".png"))
    if not names:
        sys.exit("keine Bilder in " + src)
    if os.path.isdir(CAT):
        shutil.rmtree(CAT)
    os.makedirs(CAT)
    with open(os.path.join(CAT, "Contents.json"), "w") as fh:
        json.dump({"info": INFO}, fh, indent=2)
    for i, n in enumerate(names):
        d = os.path.join(CAT, "max-piks-%02d.imageset" % i)
        os.makedirs(d)
        shutil.copy(os.path.join(src, n), os.path.join(d, "max-piks-%02d.png" % i))
        with open(os.path.join(d, "Contents.json"), "w") as fh:
            json.dump({"images": [{"filename": "max-piks-%02d.png" % i, "idiom": "universal", "scale": "2x"}], "info": INFO}, fh, indent=2)
    print(len(names), "Bildsätze ->", CAT)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "/tmp/m3d/frames")
