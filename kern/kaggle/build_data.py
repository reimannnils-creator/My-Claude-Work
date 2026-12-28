"""Baut die Vortrainings-Datenkernel aqua-data-de/-en/-code/-extra (Job kaggle/jobs/data_job.py, mit Jugendschutz-Filter
kern/safety.py).

    python3 kaggle/build_data.py de -o /tmp/aqua-data-de.py
    python3 kaggle/push.py aqua-data-de /tmp/aqua-data-de.py --kernel-src kern-tokenizer

``"curated": True`` = redaktionell geprüfte bzw. Code-Quelle: Der Filter verwirft dort nur Eindeutiges.

Deutsch ohne ungefilterte Webtexte: Die frühere Hauptquelle FineWeb2-HQ enthält Pornoseiten, auch mit
Minderjährigen, und wird nicht mehr verwendet. Die Domäne ``de_web`` (Name bleibt für die Mischung) füllen jetzt
Wikipedia (finewiki) und Lehr-PDFs (finepdfs-edu).
"""
import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_kernel  # noqa: E402

JOB = os.path.join(HERE, "jobs", "data_job.py")
# Lehr-PDFs stammen aus dem Netz, niemand hat sie redaktionell geprüft: Filter streng
_PDF = {"repo": "HuggingFaceFW/finepdfs-edu", "pattern": "data/deu_Latn/train/000_{i:05d}.parquet"}
_WIKI = {"repo": "HuggingFaceFW/finewiki", "tree": "data", "contains": ["dewiki"], "curated": True}
PLANS = {
    "de": [
        dict(_WIKI, name="dewiki", domain="de_hq", max_files=1, budget_tokens=300_000_000),
        dict(_PDF, name="pdfedu", domain="de_hq", start=1, stop=5, budget_tokens=300_000_000),
        dict(_WIKI, name="dewiki2", domain="de_web", skip=1, max_files=3, budget_tokens=700_000_000),
        dict(_PDF, name="pdfedu2", domain="de_web", start=5, stop=45, budget_tokens=700_000_000),
    ],
    "en": [{"name": "fwedu", "domain": "en", "repo": "karpathy/fineweb-edu-100b-shuffle",
            "pattern": "shard_{i:05d}.parquet", "start": 1, "stop": 90, "budget_tokens": 2_400_000_000}],
    "code": [
        {"name": "pyedu", "domain": "code", "repo": "Avelina/python-edu-cleaned",
         "pattern": "data/train-{i:05d}-of-00027.parquet", "start": 1, "stop": 15, "budget_tokens": 750_000_000,
         "curated": True},
        {"name": "stackedu", "domain": "code", "kind": "jsonl_gz", "repo": "common-pile/stackv2_edu_filtered",
         "files": [f"stack-edu-{i:04d}.json.gz" for i in range(3, 94, 9)], "max_chars_per_file": 95_000_000,
         "budget_tokens": 300_000_000, "curated": True},
        {"name": "opcweb", "domain": "code_web", "repo": "OpenCoder-LLM/opc-fineweb-code-corpus", "tree": "data",
         "max_files": 4, "budget_tokens": 150_000_000},
        # Mathe: nur Eindeutiges, sonst fielen Kombinatorik-Aufgaben ("sex of the child") weg
        {"name": "finemath", "domain": "math", "repo": "HuggingFaceTB/finemath",
         "pattern": "finemath-4plus/train-{i:05d}-of-00064.parquet", "start": 1, "stop": 7,
         "budget_tokens": 400_000_000, "curated": True},
    ],
}
_EDU = {"repo": "common-pile/stackv2_edu_filtered", "kind": "jsonl_gz", "probe_language": True, "curated": True,
        "domain": "code_x"}


def _edu(*ids):
    return [f"stack-edu-{i:04d}.json.gz" for i in ids]


_SHELL_SQL = _edu(81, 82, 83, 85, 86, 87, 88, 89, 90, 91, 92)
PLANS["extra"] = [
    # synthetische englische Lehrtexte (Mixtral): streng gefiltert
    {"name": "cosmo", "domain": "syn_en", "repo": "HuggingFaceTB/smollm-corpus",
     "pattern": "cosmopedia-v2/train-{i:05d}-of-00104.parquet", "start": 0, "stop": 6, "budget_tokens": 300_000_000},
    dict(_EDU, name="js", files=_edu(46, 47, *range(49, 57), *range(58, 66), 67, 68, 69), languages=["JavaScript"],
         max_chars_per_file=60_000_000, budget_tokens=120_000_000),
    dict(_EDU, name="ts", files=_edu(89, 90, 91, 92, 94), languages=["TypeScript"], max_chars_per_file=60_000_000,
         budget_tokens=50_000_000),
    dict(_EDU, name="shell", files=_SHELL_SQL, languages=["Shell"], max_chars_per_file=80_000_000,
         budget_tokens=50_000_000),
    dict(_EDU, name="sql", files=_SHELL_SQL, languages=["SQL"], max_chars_per_file=60_000_000,
         budget_tokens=20_000_000),
    dict(_EDU, name="md", files=_edu(0, 1, 2, *range(4, 12), 13, 14, 15), languages=["Markdown"],
         max_chars_per_file=30_000_000, budget_tokens=30_000_000, curated=False),  # Fließtext aus dem Netz
]


def build(name: str, out: str) -> None:
    build_kernel.build(JOB, out, {"PLAN": json.dumps(PLANS[name])})


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("name", choices=sorted(PLANS))
    ap.add_argument("-o", "--out", required=True)
    a = ap.parse_args()
    build(a.name, a.out)
    print(a.out)
