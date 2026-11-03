#!/usr/bin/env python3
"""Baut super-joh-bros-offline.html aus src/shell.html und src/*.js (eine Datei, offline)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ORDER = ["sprites.js", "audio.js", "levels.js", "engine.js", "enemies.js", "main.js"]

def main():
    shell = (ROOT / "src" / "shell.html").read_text(encoding="utf-8")
    parts = []
    for name in ORDER:
        f = ROOT / "src" / name
        if not f.exists():
            raise SystemExit(f"fehlt: src/{name}")
        code = f.read_text(encoding="utf-8")
        if "</script" in code.lower():
            raise SystemExit(f"src/{name} enthält </script")
        parts.append(f"// ===== {name} =====\n{code}")
    out = shell.replace("/*@@SCRIPTS@@*/", "\n".join(parts))
    dest = ROOT / "super-joh-bros-offline.html"
    dest.write_text(out, encoding="utf-8")
    print(f"{dest.name}: {len(out) / 1024:.0f} KB")

if __name__ == "__main__":
    main()
