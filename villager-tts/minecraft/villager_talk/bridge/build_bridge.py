"""Build the bridge package: villager_talk_bridge.py (+ API key) + villagertts + start scripts -> zip.

    python minecraft/villager_talk/bridge/build_bridge.py --key-file KEYFILE --out DIR [--version 0.1.0]

The API key is read from KEYFILE and written only into the zip (never into the repository).
"""
import argparse, os, shutil, stat, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--key-file", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--version", default="0.1.0")
    a = ap.parse_args()
    key = open(a.key_file, encoding="utf-8").read().strip()
    name = f"Villager Talk Bridge {a.version}"
    zpath = os.path.join(a.out, name + ".zip")
    os.makedirs(a.out, exist_ok=True)
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        def add(src, arc, text=None, exe=False):
            info = zipfile.ZipInfo(f"{name}/{arc}")
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = ((0o755 if exe else 0o644) | stat.S_IFREG) << 16
            z.writestr(info, text if text is not None else open(src, "rb").read())
        src = open(os.path.join(HERE, "villager_talk_bridge.py"), encoding="utf-8").read()
        assert '"__ANTHROPIC_API_KEY__"' in src
        add(None, "villager_talk_bridge.py", src.replace('"__ANTHROPIC_API_KEY__"', repr(key)))
        for f in ("requirements.txt", "LIESMICH.txt", "start_windows.bat"):
            add(os.path.join(HERE, f), f)
        for f in ("start_mac.command", "start_linux.sh"):
            add(os.path.join(HERE, f), f, exe=True)
        pkg = os.path.join(ROOT, "villagertts")
        for d, _, files in os.walk(pkg):
            if "__pycache__" in d:
                continue
            for f in files:
                if f.endswith((".py", ".json", ".q8", ".gz")):
                    p = os.path.join(d, f)
                    add(p, os.path.relpath(p, ROOT))
    print(zpath, round(os.path.getsize(zpath) / 1e6, 1), "MB")


if __name__ == "__main__":
    main()
