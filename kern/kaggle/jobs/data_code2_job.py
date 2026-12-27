# Kaggle-CPU-Job "aqua-data-code2": Heil-/Vortrainingsdaten für Shell, Python, Technik-Fragen und SVG.
#
# Ausgabe: /kaggle/working/data (<prefix><quelle>_<nr>.bin als uint16 + manifest.json + summary.json +
# sources.json + samples.txt + tokenizer.json), Fortschritt in /kaggle/working/job.log.
# Das Manifest wird nach jedem Shard (100M Token = 200 MB) aktualisiert; das Zeitbudget beendet den
# Job vorher sauber. Ein Abbruch kostet also höchstens den angefangenen Shard.
# Filter (kern.datajob.code2_plan): Icon-Sets im npm-Stand vor 2024-06-20, Stack Exchange nur Fragen vor
# 2022-12-01, Cliparts nur vor 2022-07-01 und ohne KI-Hinweis, Python nur gültiges Python 3 und ohne Kopien
# von HumanEval/MBPP-Test (lädt beide von HF).
#
# Bauen: kaggle/build_data_code2.py (setzt alle Platzhalter, bettet nur die nötigen Module ein).
# Platzhalter (von Hand: kaggle/build_kernel.py --set KEY=WERT):
#   SHELL_TOKENS, PY2_TOKENS, SE_TOKENS, SVG_TOKENS, CLIPART_TOKENS  Obergrenzen je Quelle (z. B. 2e9)
#   MAX_TOTAL_TOKENS  Summe über alle Quellen (Ausgabe < 18 GB: höchstens 8.5e9)
#   TIME_BUDGET_S     Zeitbudget in Sekunden (Kaggle-CPU-Sitzung max. 12 h; z. B. 36000)
#   TOK_SHA256        SHA-256 von kern/assets/tokenizer.json (leer = nicht prüfen)
# Tokenizer: Kernel-Quelle "kern-tokenizer" anhängen (oder einen anderen Kernel mit tokenizer.json).
import glob, hashlib, json, os, shutil, threading, time
import builtins as _bi
os.makedirs("/kaggle/working", exist_ok=True)
_LOGF = open("/kaggle/working/job.log", "a", buffering=1)
_orig_print = _bi.print
_PLOCK = threading.Lock()  # Lese-Thread und Hauptschleife schreiben gleichzeitig
def print(*a, **k):  # noqa: A001 - Ausgabe zusätzlich in job.log
    k2 = {kk: v for kk, v in k.items() if kk not in ("file", "flush")}
    with _PLOCK:
        _orig_print(*a, **k)
        try:
            _orig_print(time.strftime("%H:%M:%S"), *a, file=_LOGF, **k2)
        except Exception:
            pass

from kern import datajob as dj
dj.LOG = print

OUT = "/kaggle/working/data"
os.makedirs(OUT, exist_ok=True)
T0 = time.time()


def budget(v: str) -> int:
    return int(float(v))


def sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def find_tokenizer(want: str) -> str:
    hits = sorted(glob.glob("/kaggle/input/**/tokenizer.json", recursive=True))
    if not hits:
        raise SystemExit("tokenizer.json nicht gefunden (Kernel-Quelle kern-tokenizer anhängen)")
    if not want:
        return hits[0]
    for h in hits:
        if sha256(h) == want:
            return h
    raise SystemExit(f"Kein tokenizer.json mit SHA-256 {want} in den Eingaben: {hits}")


TOK_SHA = "{{TOK_SHA256}}".strip()
TOK = find_tokenizer(TOK_SHA)
print("Tokenizer:", TOK, sha256(TOK), flush=True)

# Plan (Quellen, Dateien, Filter, Sprachgrenzen): kern.datajob.code2_plan
PLAN = dj.code2_plan(shell=budget("{{SHELL_TOKENS}}"), py2=budget("{{PY2_TOKENS}}"), se=budget("{{SE_TOKENS}}"),
                     svg=budget("{{SVG_TOKENS}}"), clipart=budget("{{CLIPART_TOKENS}}"))
print("Plan:", json.dumps([{k: v for k, v in s.items() if k != "licenses"} for s in PLAN], ensure_ascii=False),
      flush=True)

summary = dj.run_plan(PLAN, OUT, TOK, workers=min(4, os.cpu_count() or 4), time_budget_s=float("{{TIME_BUDGET_S}}"),
                      shard_tokens=100_000_000, prefix="c2_", log_every_s=60,
                      extra_manifest={"tokenizer_sha256": sha256(TOK), "kernel": "aqua-data-code2"},
                      max_total_tokens=float("{{MAX_TOTAL_TOKENS}}"))
shutil.copy(TOK, os.path.join(OUT, "tokenizer.json"))
try:
    rep = dj.inspect_output(OUT, TOK, n=3, chars=500)
    open(os.path.join(OUT, "samples.txt"), "w", encoding="utf-8").write(rep)
    print(rep[:6000], flush=True)
except Exception as e:  # Prüfung darf das Ergebnis nicht gefährden
    print("Prüfung fehlgeschlagen:", type(e).__name__, e, flush=True)
size = sum(os.path.getsize(p) for p in glob.glob(os.path.join(OUT, "*.bin")))
print(f"Fertig: {size / 1e9:.2f} GB Shards, {(time.time() - T0) / 3600:.2f} h", flush=True)
print("Zusammenfassung:", json.dumps({k: {kk: v.get(kk) for kk in ("domain", "tokens", "docs", "seconds", "reason")}
                                      for k, v in summary.items()}, ensure_ascii=False), flush=True)
