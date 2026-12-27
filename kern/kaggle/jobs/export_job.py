# Kaggle-CPU-Job: fertiges Modell von Aqua 2.0 (Paket kern) exportieren (GGUF + Ollama-Modelfile + Hugging Face) und vorführen.
import glob, json, os, shutil, subprocess, sys, time
import builtins as _bi
os.makedirs("/kaggle/working", exist_ok=True)
_LOGF = open("/kaggle/working/job.log", "a", buffering=1)
_orig_print = _bi.print
def print(*a, **k):  # noqa: A001
    k2 = {kk: v for kk, v in k.items() if kk not in ("file", "flush")}
    _orig_print(*a, **k)
    try:
        _orig_print(*a, file=_LOGF, **k2)
    except Exception:
        pass

SRC = _SRC
cands = sorted(glob.glob("/kaggle/input/**/out/model/params.npz", recursive=True))
if not cands:
    raise SystemExit("Kein Modell (out/model/params.npz) gefunden")
MODEL = os.path.dirname(cands[0])
print("Modell:", MODEL, flush=True)
r = subprocess.run([sys.executable, "-m", "pip", "install", "-q", "gguf"], capture_output=True, text=True)
print("gguf:", r.returncode, r.stderr[-300:], flush=True)
env = dict(os.environ, PYTHONPATH=SRC)
OUT = "/kaggle/working/export"
cmd = [sys.executable, "-m", "kern.export", "--model", MODEL, "--out", OUT, "--formats", "hf,gguf", "--quant", "{{QUANTS}}"]
# Lizenz und Herkunft: Stammen Teile der Gewichte aus einem offenen Modell, legt kern.donor DONOR_LICENSE und
# donor_report.json neben das Spender-Modell; das Training (kern.train_torch) reicht sie ins fertige Modell weiter.
# Gesucht wird zuerst im Modellverzeichnis, sonst in allen Eingaben. Fehlt ein eigener Hinweistext (NOTICE), wird er
# aus donor_report.json formuliert. Alles kommt in Modellkarte, NOTICE/LICENSE, Modelfile und GGUF (general.license).
def _find(fname):
    p = os.path.join(MODEL, fname)
    if os.path.isfile(p):
        return p
    hits = sorted(glob.glob(f"/kaggle/input/**/{fname}", recursive=True))
    return hits[0] if hits else ""
notice_f, license_f, report_f = _find("NOTICE"), _find("DONOR_LICENSE"), _find("donor_report.json")
report = json.load(open(report_f, encoding="utf-8")) if report_f else {}
if report and not notice_f:
    sys.path.insert(0, SRC)
    from kern.export import donor_notice
    notice_f = "/kaggle/working/NOTICE.txt"
    with open(notice_f, "w", encoding="utf-8") as fh:
        fh.write(donor_notice(report, with_license=bool(license_f)) + "\n")
if notice_f:
    cmd += ["--notice-file", notice_f]
if license_f:
    cmd += ["--license-file", license_f]
lic_id = str((report.get("spender") or {}).get("lizenz") or "").strip()
if lic_id:
    cmd += ["--license", lic_id]
print("Herkunft:", {"NOTICE": notice_f or None, "LICENSE": license_f or None, "Bericht": report_f or None}, flush=True)
print(" ".join(cmd), flush=True)
p = subprocess.run(cmd, env=env, capture_output=True, text=True)
print(p.stdout[-3000:], p.stderr[-3000:], flush=True)
# Modellverzeichnis (eigenes Format) mitliefern: für die App von Aqua 2.0 (python -m kern serve --model ...)
shutil.copytree(MODEL, "/kaggle/working/aqua-2.0-modell", dirs_exist_ok=True)
# Vorführung: echte Antworten zu allen Schwerpunkten
show = [sys.executable, os.path.join(SRC, "scripts", "showcase.py"), "--model", MODEL, "--out", "/kaggle/working/ERGEBNISSE.md",
        "--max-tokens", "220"]
if os.path.exists(show[1]):
    t = time.time()
    s = subprocess.run(show, env=env, capture_output=True, text=True)
    print(s.stdout[-6000:], s.stderr[-2000:], f"({time.time() - t:.0f}s)", flush=True)
# Benchmarks auf der CPU (kein GPU-Kontingent nötig): Auswahlaufgaben und Generierungsaufgaben getrennt begrenzt
for tasks, limit, name in (("{{EVAL_TASKS}}", "{{EVAL_LIMIT}}", "evals_mc.json"), ("{{GEN_TASKS}}", "{{GEN_LIMIT}}", "evals_gen.json")):
    if not tasks.strip():
        continue
    ev = [sys.executable, "-m", "kern.evals", "--model", MODEL, "--tasks", tasks, "--limit", limit, "--device", "cpu",
          "--chat", "--max-new-tokens", "384", "--out", os.path.join("/kaggle/working", name)]
    t = time.time()
    e = subprocess.run(ev, env=env, capture_output=True, text=True)
    print(" ".join(ev), "\n", e.stdout[-4000:], e.stderr[-1500:], f"({time.time() - t:.0f}s)", flush=True)
for f in sorted(glob.glob("/kaggle/working/**/*", recursive=True)):
    if os.path.isfile(f):
        print(f"{os.path.getsize(f) / 1e6:9.1f} MB  {f}", flush=True)
