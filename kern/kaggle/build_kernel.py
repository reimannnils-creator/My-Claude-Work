"""Baut ein eigenständiges Kaggle-Skript: Die benötigten Teile von `kern/` werden als ZIP
(Base64) eingebettet, im Kernel entpackt und danach der Job-Code ausgeführt.

    python kaggle/build_kernel.py kaggle/jobs/tokenizer_job.py -o /tmp/k/tokenizer.py [--set KEY=VALUE ...]

`--set` ersetzt Platzhalter der Form {{KEY}} im Job-Code (z. B. Datenbudget).
`--env KEY=VALUE` setzt Umgebungsvariablen vor dem Job (z. B. AQUA_ALLOW_PARTIAL=1; ein Kaggle-Kernel
bekommt sonst keine von außen).

Eingebettet wird nur, was der Job braucht: alle Module aus kern/, die er direkt oder
indirekt importiert (auch Importe in Funktionen) oder als "kern.X" nennt (z. B. für
`python -m kern.train`), dazu die Skripte aus scripts/, die er beim Namen nennt.
Grund: Kaggle nimmt nur Skripte unter 1 MB an.
"""
from __future__ import annotations

import argparse
import ast
import base64
import io
import os
import re
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PKG = os.path.join(ROOT, "kern")
SCRIPTS = os.path.join(ROOT, "scripts")
MAX_BYTES = 1_000_000  # Kaggle: "The kernel source must be less than 1 megabytes in size."

HEADER = '''# Automatisch erzeugt von kern/kaggle/build_kernel.py - nicht von Hand bearbeiten.
import base64, io, os, sys, zipfile
_KERN_ZIP = "{zip}"
_SRC = "/kaggle/working/_kern_src" if os.path.isdir("/kaggle/working") else os.path.abspath("_kern_src")
os.makedirs(_SRC, exist_ok=True)
zipfile.ZipFile(io.BytesIO(base64.b64decode(_KERN_ZIP))).extractall(_SRC)
sys.path.insert(0, _SRC)
# ---------------------------------------------------------------- Job
'''


def _read(path: str) -> str:
    with open(path, encoding="utf-8") as f:
        return f.read()


def imported_modules(source: str, in_package: bool = False) -> set:
    """Namen der kern-Module, die `source` importiert (auch Importe in Funktionen)."""
    found = set()
    for node in ast.walk(ast.parse(source)):
        if isinstance(node, ast.ImportFrom):
            top = (node.module or "").split(".")[0]
            if node.level == 1 and in_package:  # from .x import y / from . import x
                found.update([node.module.split(".")[0]] if node.module else [a.name for a in node.names])
            elif node.level == 0 and top == "kern":
                parts = node.module.split(".")
                found.update([parts[1]] if len(parts) > 1 else [a.name for a in node.names])
        elif isinstance(node, ast.Import):
            found.update(a.name.split(".")[1] for a in node.names if a.name.startswith("kern."))
    return found


def module_closure(roots) -> list:
    """`roots` plus alle kern-Module, die sie direkt oder indirekt importieren."""
    todo, seen = ["__init__", *roots], set()
    while todo:
        name = todo.pop()
        path = os.path.join(PKG, name + ".py")
        if name in seen or not os.path.isfile(path):
            continue
        seen.add(name)
        todo.extend(imported_modules(_read(path), in_package=True))
    return sorted(seen)


def needed_files(job_text: str):
    """(Module aus kern/, Skripte aus scripts/), die der Job-Text braucht."""
    scripts = sorted(n for n in os.listdir(SCRIPTS)
                     if n.endswith(".py") and re.search(r"\b%s\b" % re.escape(n[:-3]), job_text))
    roots = imported_modules(job_text)
    roots |= set(re.findall(r"\bkern\.([a-z_0-9]+)", job_text))  # z. B. "-m", "kern.train"
    for n in scripts:
        roots |= imported_modules(_read(os.path.join(SCRIPTS, n)))
    return module_closure(roots), scripts


def package_zip(modules=None, scripts=None) -> str:
    """ZIP (Base64) mit den genannten Modulen/Skripten; None = alle."""
    if modules is None:
        modules = [f[:-3] for f in os.listdir(PKG) if f.endswith(".py")]
    if scripts is None:
        scripts = [f for f in os.listdir(SCRIPTS) if f.endswith(".py")]
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for name in sorted(modules):
            z.write(os.path.join(PKG, name + ".py"), f"kern/{name}.py")
        for name in sorted(scripts):
            z.write(os.path.join(SCRIPTS, name), f"scripts/{name}")
    return base64.b64encode(buf.getvalue()).decode()


def build(job_path: str, out_path: str, sets: dict, modules=None, env: dict = None) -> None:
    """Skript nach `out_path` schreiben. `modules` nennt zusätzliche Module (Pflichtbestand)."""
    job = _read(job_path)
    for k, v in sets.items():
        job = job.replace("{{" + k + "}}", v)
    if "{{" in job and "}}" in job:
        left = sorted(set(re.findall(r"\{\{(\w+)\}\}", job)))
        if left:
            raise SystemExit(f"Unersetzte Platzhalter: {left}")
    auto, scripts = needed_files(job)  # auch bei fester Liste: ein neuer Import im Job darf nie fehlen
    modules = auto if modules is None else sorted(set(modules) | set(auto))
    bad = [k for k in (env or {}) if not re.fullmatch(r"[A-Za-z_]\w*", k)]
    if bad:
        raise SystemExit(f"Ungültige Namen für --env: {bad}")
    env_lines = "".join(f"os.environ[{k!r}] = {v!r}\n" for k, v in (env or {}).items())
    text = HEADER.format(zip=package_zip(modules, scripts)) + env_lines + job
    size = len(text.encode("utf-8"))
    if size >= MAX_BYTES:
        raise SystemExit(f"Skript zu groß für Kaggle: {size} Bytes (erlaubt < {MAX_BYTES}).")
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(text)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("job")
    ap.add_argument("-o", "--out", required=True)
    ap.add_argument("--set", action="append", default=[])
    ap.add_argument("--env", action="append", default=[])
    a = ap.parse_args()
    build(a.job, a.out, dict(s.split("=", 1) for s in a.set), env=dict(s.split("=", 1) for s in a.env))
    print(a.out)
