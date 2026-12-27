"""Baut den Kaggle-CPU-Datenjob "aqua-data-code2" (Shell, Python, Technikfragen, SVG) als ein Skript.

    cd kern && python3 kaggle/build_data_code2.py                 # nur bauen (/tmp/aqua-data-code2.py)
    python3 kaggle/build_data_code2.py --push                     # bauen und als CPU-Kernel starten

Eingebettet werden nur die Module, die der Job braucht (datajob, data, tokenizer); das ganze Paket wäre
als Kernel-Skript über 1 MB groß. Obergrenzen (Token je Quelle) und Zeitbudget stehen unten mit den
Vorgaben für den echten Lauf; jede lässt sich per Option ändern. Als Kernel-Quelle braucht der Job einen
Kernel mit tokenizer.json (Standard: kern-tokenizer); der Job prüft dessen SHA-256 gegen
kern/assets/tokenizer.json.
"""
from __future__ import annotations

import argparse
import ast
import hashlib
import io
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
PKG = os.path.join(ROOT, "kern")
JOB = os.path.join(HERE, "jobs", "data_code2_job.py")
sys.path.insert(0, HERE)
import build_kernel  # noqa: E402

ROOTS = ("__init__", "datajob")
# Vorgaben für den echten Lauf (Schätzung verfügbarer Token nach allen Filtern, Stand 12/2026):
# Shell ~0,9 Mrd. (alles), Python 2 Mrd. (von ~7,5 Mrd. gültigem Python 3), Stack Exchange ~0,95 Mrd. (alles
# vor 12/2022), Icons ~0,037 Mrd. (alles, npm-Stand vor 20.06.2024; gemessen: 87 Sets, 64.736 Icons,
# 36,6 Mio. Token), Cliparts 30 Mio. (von ~0,2 Mrd.) -> zusammen ~3,9 Mrd. Token = ~7,9 GB.
DEFAULTS = {"SHELL_TOKENS": 1.2e9, "PY2_TOKENS": 2.0e9, "SE_TOKENS": 1.2e9, "SVG_TOKENS": 1.5e8,
            "CLIPART_TOKENS": 3e7, "MAX_TOTAL_TOKENS": 8.5e9, "TIME_BUDGET_S": 36000}


def needed_modules(roots=ROOTS) -> list:
    """Module aus kern/, die `roots` direkt oder indirekt importieren (auch Importe in Funktionen)."""
    todo, seen = list(roots), set()
    while todo:
        name = todo.pop()
        path = os.path.join(PKG, name + ".py")
        if name in seen or not os.path.isfile(path):
            continue
        seen.add(name)
        with open(path, encoding="utf-8") as f:
            tree = ast.parse(f.read())
        for node in ast.walk(tree):
            if isinstance(node, ast.ImportFrom):
                if node.level == 1:
                    todo += [node.module.split(".")[0]] if node.module else [a.name for a in node.names]
                elif node.level == 0 and (node.module or "").split(".")[0] == "kern":
                    parts = node.module.split(".")
                    todo += [parts[1]] if len(parts) > 1 else [a.name for a in node.names]
            elif isinstance(node, ast.Import):
                todo += [a.name.split(".")[1] for a in node.names if a.name.startswith("kern.")]
    return sorted(seen)


def tokenizer_sha256() -> str:
    with open(os.path.join(PKG, "assets", "tokenizer.json"), "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def build(out_path: str, **over) -> str:
    sets = {k: str(over.get(k, v)) for k, v in DEFAULTS.items()}
    sets["TOK_SHA256"] = over.get("TOK_SHA256", tokenizer_sha256())
    build_kernel.build(JOB, out_path, sets, modules=needed_modules())
    return out_path


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("-o", "--out", default="/tmp/aqua-data-code2.py")
    ap.add_argument("--shell", type=float, default=DEFAULTS["SHELL_TOKENS"])
    ap.add_argument("--py2", type=float, default=DEFAULTS["PY2_TOKENS"])
    ap.add_argument("--se", type=float, default=DEFAULTS["SE_TOKENS"])
    ap.add_argument("--svg", type=float, default=DEFAULTS["SVG_TOKENS"])
    ap.add_argument("--clipart", type=float, default=DEFAULTS["CLIPART_TOKENS"])
    ap.add_argument("--max-total", type=float, default=DEFAULTS["MAX_TOTAL_TOKENS"])
    ap.add_argument("--time-budget-h", type=float, default=DEFAULTS["TIME_BUDGET_S"] / 3600)
    ap.add_argument("--slug", default="aqua-data-code2")
    ap.add_argument("--tokenizer-kernel", default="kern-tokenizer")
    ap.add_argument("--push", action="store_true", help="als Kaggle-CPU-Kernel hochladen und starten")
    a = ap.parse_args(argv)
    if a.max_total * 2 > 18e9:
        ap.error("--max-total: Ausgabe muss unter 18 GB bleiben (2 Byte je Token)")
    if a.time_budget_h > 11:
        ap.error("--time-budget-h: höchstens 11 h (Kaggle-CPU-Sitzung 12 h)")
    out = build(a.out, SHELL_TOKENS=a.shell, PY2_TOKENS=a.py2, SE_TOKENS=a.se, SVG_TOKENS=a.svg,
                CLIPART_TOKENS=a.clipart, MAX_TOTAL_TOKENS=a.max_total, TIME_BUDGET_S=round(a.time_budget_h * 3600))
    print(f"{out} ({os.path.getsize(out) / 1e3:.0f} kB, Module: {', '.join(needed_modules())})")
    if a.push:
        import kapi
        kapi.push(a.slug, out, acc="cpu", kernel_sources=[a.tokenizer_kernel], internet=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
