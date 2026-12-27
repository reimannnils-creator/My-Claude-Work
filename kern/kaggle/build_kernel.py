"""Baut ein eigenständiges Kaggle-Skript: Das Paket `kern/` wird als ZIP (Base64)
eingebettet, im Kernel entpackt und danach der Job-Code ausgeführt.

    python kaggle/build_kernel.py kaggle/jobs/tokenizer_job.py -o /tmp/k/tokenizer.py [--set KEY=VALUE ...]

`--set` ersetzt Platzhalter der Form {{KEY}} im Job-Code (z. B. Datenbudget).
"""
from __future__ import annotations

import argparse
import base64
import io
import os
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

HEADER = '''# Automatisch erzeugt von kern/kaggle/build_kernel.py - nicht von Hand bearbeiten.
import base64, io, os, sys, zipfile
_KERN_ZIP = "{zip}"
_SRC = "/kaggle/working/_kern_src" if os.path.isdir("/kaggle/working") else os.path.abspath("_kern_src")
os.makedirs(_SRC, exist_ok=True)
zipfile.ZipFile(io.BytesIO(base64.b64decode(_KERN_ZIP))).extractall(_SRC)
sys.path.insert(0, _SRC)
# ---------------------------------------------------------------- Job
'''


def package_zip() -> str:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for base, dirs, files in list(os.walk(os.path.join(ROOT, "kern"))) + list(os.walk(os.path.join(ROOT, "scripts"))):
            dirs[:] = [d for d in dirs if d != "__pycache__" and d != "web"]
            for f in files:
                if f.endswith(".py"):
                    p = os.path.join(base, f)
                    z.write(p, os.path.relpath(p, ROOT))
    return base64.b64encode(buf.getvalue()).decode()


def build(job_path: str, out_path: str, sets: dict) -> None:
    job = open(job_path, encoding="utf-8").read()
    for k, v in sets.items():
        job = job.replace("{{" + k + "}}", v)
    if "{{" in job and "}}" in job:
        import re
        left = sorted(set(re.findall(r"\{\{(\w+)\}\}", job)))
        if left:
            raise SystemExit(f"Unersetzte Platzhalter: {left}")
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(HEADER.format(zip=package_zip()))
        f.write(job)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("job")
    ap.add_argument("-o", "--out", required=True)
    ap.add_argument("--set", action="append", default=[])
    a = ap.parse_args()
    build(a.job, a.out, dict(s.split("=", 1) for s in a.set))
    print(a.out)
