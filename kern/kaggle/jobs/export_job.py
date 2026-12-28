# Kaggle-CPU-Job: fertiges Modell von Aqua 2.0 (Paket kern) exportieren (GGUF + Ollama-Modelfile, kleine Modelle auch
# Hugging Face), vorführen und messen.
#
#     python kaggle/build_kernel.py kaggle/jobs/export_job.py -o /tmp/k/export.py --set FORMATS=auto \
#         --set QUANTS=f16,q8_0,q4_k_m --set EVAL_TASKS=hellaswag,arc_easy,arc_challenge --set EVAL_LIMIT=200 \
#         --set GEN_TASKS=gsm8k --set GEN_LIMIT=20
#
# Liegen mehrere Modelle in den Eingaben, gewinnt das SFT-Modell mit dem höchsten Schritt, sonst der weiteste
# Vortrainings-/Heil-Stand (kern/model_select.py); verschiedene Architekturen sind ein Fehler.
# Ist das Chat-Training nicht zu Ende gelaufen (Schritt k von N, z. B. "SFT-STATUS: offen"), bricht der Export
# großer Modelle ab (--env AQUA_ALLOW_PARTIAL=1 beim Bauen exportiert trotzdem);
# ERGEBNISSE.md nennt den Stand in jedem Fall.
# Die Vorführung fragt mit der Standard-Systemanweisung (wie Ollama-Modelfile und python -m kern chat).
# FORMATS: auto (kleine Modelle hf,gguf; große nur gguf), gguf oder hf,gguf.
# Große Modelle (> 1 Mrd. Parameter): Export Tensor für Tensor, f16-GGUF auf /kaggle/tmp (nur so lange in der Ausgabe,
# wie der Platz reicht), keine Kopie des Modellordners in die Ausgabe, Vorführung mit llama-server, Benchmarks mit
# speichersparendem Laden und Limits nach gemessenem Tempo.
# Lokal probieren: AQUA_INPUT, AQUA_WORK, AQUA_TMP statt /kaggle/..., AQUA_LARGE=1 erzwingt den Weg für große
# Modelle, KERN_LLAMA_CPP_BIN nutzt vorhandene llama.cpp-Programme, AQUA_LLAMA_REPO eine andere Quelle.
import glob, json, os, re, shutil, signal, subprocess, sys, time, urllib.error, urllib.request
import builtins as _bi

T0 = time.time()
INPUT = os.environ.get("AQUA_INPUT", "/kaggle/input")
WORK = os.environ.get("AQUA_WORK", "/kaggle/working")
TMP = os.environ.get("AQUA_TMP", "/kaggle/tmp")
os.makedirs(WORK, exist_ok=True)
os.makedirs(TMP, exist_ok=True)
_LOGF = open(os.path.join(WORK, "job.log"), "a", buffering=1)
_orig_print = _bi.print
def print(*a, **k):  # noqa: A001
    k2 = {kk: v for kk, v in k.items() if kk not in ("file", "flush")}
    _orig_print(*a, flush=True, **k2)
    try:
        _orig_print(*a, file=_LOGF, **k2)
    except Exception:
        pass

SRC = _SRC
sys.path.insert(0, SRC)
from kern.config import ModelConfig  # noqa: E402
from kern.export import donor_notice, estimate_sizes, llama_tool_env  # noqa: E402
from kern.model_select import find_model, run_kind  # noqa: E402

DEADLINE = T0 + float(os.environ.get("AQUA_HOURS", "11.5")) * 3600  # Kaggle-CPU: höchstens 12 h je Lauf
RESERVE_S = min(1800.0, (DEADLINE - T0) * 0.1)  # am Ende frei halten (Speichern, Start der nächsten Schritte)
MAX_OUT_GB = 19.0  # Kaggle: höchstens 20 GB in /kaggle/working
BUILD_LIMIT_S = 40 * 60
LLAMA_REPO = os.environ.get("AQUA_LLAMA_REPO", "https://github.com/ggml-org/llama.cpp")
LLAMA_COMMIT = "26d4e0308aaf6f47f3e44d93fd4086f0692ee86a"  # getesteter Stand (sonst: neuester)


def remaining() -> float:
    return DEADLINE - time.time()


def showcase_minutes() -> float:
    """Zeitbudget der Vorführung: 40 % der verbleibenden Zeit, 10 bis 180 Minuten."""
    return max(10.0, min(180.0, (remaining() - RESERVE_S) * 0.4 / 60))


def run(cmd, timeout, env=None, tail=3000):
    """Befehl in eigener Prozessgruppe mit Zeitlimit. Gibt (Rückgabecode, Ende der Ausgabe) zurück."""
    try:
        p = subprocess.Popen(cmd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                             errors="replace", start_new_session=True)
    except OSError as e:
        return 127, str(e)
    try:
        out, _ = p.communicate(timeout=max(1.0, timeout))
        rc = p.returncode
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        out, _ = p.communicate()
        out += f"\n[abgebrochen: Zeitlimit {timeout:.0f} s]"
        rc = -9
    return rc, out[-tail:]


def mem_available() -> float:
    try:
        with open("/proc/meminfo") as f:
            for line in f:
                if line.startswith("MemAvailable:"):
                    return float(line.split()[1]) * 1024
    except OSError:
        pass
    return 0.0


# ---------------------------------------------------------------- Modell suchen
MODEL = find_model(INPUT, log=print)
KIND, STEP = run_kind(os.path.dirname(MODEL))
STAGE = {"sft": f"SFT, Schritt {STEP}", "vortraining": f"Vortraining/Heilen, Schritt {STEP}"}.get(KIND, "ohne Training")
with open(os.path.join(MODEL, "config.json"), encoding="utf-8") as f:
    CFG = ModelConfig.from_dict(json.load(f))
N = CFG.num_params()
LARGE = os.environ.get("AQUA_LARGE") == "1" or N > 1_000_000_000
print(f"{N / 1e9:.3f} Mrd. Parameter ({'großes' if LARGE else 'kleines'} Modell), max_seq_len {CFG.max_seq_len}; "
      f"{os.cpu_count()} CPU, {mem_available() / 1e9:.1f} GB RAM frei")
# Ein großes Modell ohne Chat-Training würde still als Basismodell befragt (SFT abgestürzt, Quelle vergessen oder
# falsch geschrieben) - dann lieber laut abbrechen. AQUA_ALLOW_BASE=1 exportiert trotzdem.
if LARGE and KIND != "sft" and os.environ.get("AQUA_ALLOW_BASE") != "1":
    msg = f"Kein SFT-Modell in den Eingaben (gewählt: {MODEL} [{STAGE}]) - den SFT-Kernel als Quelle anhängen"
    print(msg)
    raise SystemExit(msg)


# ---------------------------------------------------------------- Chat-Training zu Ende gelaufen?
def _read_json(path):
    try:
        with open(path, encoding="utf-8") as fh:
            data = json.load(fh)
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def sft_progress(out_dir, step):
    """(Schritt, Schritte gesamt) des Chat-Stands in ``out_dir`` (.../out); Schritte gesamt 0 = nirgends
    angegeben. Beide Trainer schreiben total_steps in checkpoint/meta.json und run_config.json, der TPU-Job
    (sft_tpu_job.py) zusätzlich schritt/schritte in sft_status.json neben out/."""
    meta = _read_json(os.path.join(out_dir, "checkpoint", "meta.json"))
    status = _read_json(os.path.join(os.path.dirname(out_dir), "sft_status.json"))
    total = (meta.get("total_steps") or _read_json(os.path.join(out_dir, "run_config.json")).get("total_steps")
             or status.get("schritte"))
    if not meta:  # ohne Checkpoint steht der erreichte Schritt nur in sft_status.json
        step = status.get("schritt") or step
    return int(step), int(total or 0)


# Ein am Zeitbudget beendetes Chat-Training hinterlässt trotzdem out/model - ohne diese Prüfung würde der
# Zwischenstand still exportiert.
PARTIAL = ""  # Warnhinweis für ERGEBNISSE.md
if KIND == "sft":
    done_steps, total_steps = sft_progress(os.path.dirname(MODEL), STEP)
    if done_steps < total_steps:
        PARTIAL = f"Chat-Training unvollständig (Schritt {done_steps} von {total_steps})"
        if LARGE and os.environ.get("AQUA_ALLOW_PARTIAL") != "1":
            # nächste Sitzungsnummer aus dem Kernelnamen (aqua-sft-tpu-1 -> --start 2)
            k = re.search(r"-(\d+)$", os.path.basename(os.path.dirname(os.path.dirname(MODEL))))
            msg = (f"{PARTIAL}, gewählt: {MODEL} - erst zu Ende trainieren: python3 kaggle/run_sft_tpu.py --push "
                   f"--start {int(k.group(1)) + 1 if k else 2} (sonst dieselben Angaben wie bisher), dann diese "
                   "neue Sitzung als Quelle anhängen. Trotzdem exportieren: beim Bauen "
                   "--env AQUA_ALLOW_PARTIAL=1 angeben")
            print(msg)
            raise SystemExit(msg)
        print(f"WARNUNG: {PARTIAL} - exportiert wird ein Zwischenstand")
    elif not total_steps:
        print("WARNUNG: Schrittzahl des Chat-Trainings unbekannt - ob es zu Ende lief, ist nicht prüfbar")


# ---------------------------------------------------------------- Lizenz- und Herkunftsdateien (vor allem anderen)
def _find(fname):
    p = os.path.join(MODEL, fname)
    if os.path.isfile(p):
        return p
    hits = sorted(glob.glob(os.path.join(INPUT, "**", fname), recursive=True))
    return hits[0] if hits else ""

notice_f, license_f, report_f = _find("NOTICE"), _find("DONOR_LICENSE"), _find("donor_report.json")
if LARGE and not license_f and os.environ.get("AQUA_NO_LICENSE") != "1":
    # Aqua 2.0 enthält übernommene Gewichte (Apache-2.0): Ohne Lizenztext darf nichts exportiert werden.
    msg = "DONOR_LICENSE fehlt in den Eingaben - den SFT-Kernel (er reicht sie weiter) oder aqua-donor-init2 anhängen"
    print(msg)
    raise SystemExit(msg)


# ---------------------------------------------------------------- llama.cpp und gguf-py
def setup_llama():
    """llama-quantize und llama-server: vorhandene (KERN_LLAMA_CPP_BIN) oder selbst gebaut (nur diese Ziele,
    mit Zeitlimit). Gibt (bin-Ordner, gguf-py-Ordner) zurück, "" wenn es nicht geht."""
    if os.environ.get("KERN_LLAMA_CPP_BIN"):
        return os.environ["KERN_LLAMA_CPP_BIN"], os.environ.get("KERN_GGUF_PY", "")
    src = os.path.join(TMP, "llama.cpp")
    end = time.time() + min(BUILD_LIMIT_S, remaining() / 3)

    def left() -> float:
        return end - time.time()

    if not os.path.isfile(os.path.join(src, "CMakeLists.txt")):
        shutil.rmtree(src, ignore_errors=True)
        rc, out = 0, ""
        for cmd in (["git", "init", "-q", src], ["git", "-C", src, "fetch", "-q", "--depth", "1", LLAMA_REPO, LLAMA_COMMIT],
                    ["git", "-C", src, "checkout", "-q", "FETCH_HEAD"]):
            rc, out = run(cmd, left())
            if rc:
                break
        if rc:
            print("Fester llama.cpp-Stand nicht verfügbar, nehme den neuesten:", out[-300:])
            shutil.rmtree(src, ignore_errors=True)
            rc, out = run(["git", "clone", "-q", "--depth", "1", LLAMA_REPO, src], left())
            if rc:
                print("llama.cpp konnte nicht geholt werden:", out[-800:])
                return "", ""
    gguf_py = os.path.join(src, "gguf-py")
    build = os.path.join(src, "build")
    t = time.time()
    rc, out = run(["cmake", "-S", src, "-B", build, "-DCMAKE_BUILD_TYPE=Release", "-DLLAMA_BUILD_TESTS=OFF",
                   "-DLLAMA_BUILD_EXAMPLES=OFF", "-DLLAMA_BUILD_UI=OFF", "-DLLAMA_USE_PREBUILT_UI=OFF",
                   "-DLLAMA_OPENSSL=OFF", "-DLLAMA_CURL=OFF"], left())
    # Nacheinander: llama-quantize (nötig für q4_k_m) soll nicht verloren gehen, wenn nur llama-server scheitert
    bin_dir = os.path.join(build, "bin")

    def make(target):
        return run(["cmake", "--build", build, "--target", target, "-j", str(os.cpu_count() or 4)], left())

    if rc == 0:
        rc, out = make("llama-quantize")
    quantize_ok = rc == 0
    if quantize_ok:
        rc, out = make("llama-server")
    if rc:
        print("llama.cpp-Bau fehlgeschlagen:\n" + out)
        if not quantize_ok:
            return "", gguf_py
        try:
            os.remove(os.path.join(bin_dir, "llama-server"))  # Rest eines abgebrochenen Linkens: nicht starten
        except OSError:
            pass
        print("llama-quantize ist gebaut und wird genutzt; ohne llama-server läuft die Vorführung mit PyTorch")
    else:
        print(f"llama.cpp gebaut ({time.time() - t:.0f} s)")
    return bin_dir, gguf_py


BIN, GGUF_PY = setup_llama()
env = dict(os.environ, PYTHONPATH=SRC)
if BIN:
    env["KERN_LLAMA_CPP_BIN"] = BIN
if GGUF_PY and os.path.isdir(GGUF_PY):
    env["KERN_GGUF_PY"] = GGUF_PY
IMPORT_GGUF = [sys.executable, "-c", "from kern.export import _import_gguf; _import_gguf()"]
rc, out = run(IMPORT_GGUF, 600, env)
if rc:
    env.pop("KERN_GGUF_PY", None)
    rc, out = run([sys.executable, "-m", "pip", "install", "-q", "-U", "gguf"], 900, env)
    print("pip install gguf:", rc, out[-300:])

# ---------------------------------------------------------------- Lizenz und Herkunft
# Stammen Teile der Gewichte aus einem offenen Modell, legt kern.donor DONOR_LICENSE und donor_report.json neben
# das Spender-Modell; das Training (kern.train_torch) reicht sie ins fertige Modell weiter. Gesucht wird zuerst im
# Modellverzeichnis, sonst in allen Eingaben. Fehlt ein eigener Hinweistext (NOTICE), wird er aus
# donor_report.json formuliert; nennt ein vorhandener die Lizenzdatei des Modellordners (`DONOR_LICENSE`), heißt
# sie im Export `LICENSE`. Alles kommt in Modellkarte, NOTICE/LICENSE, Modelfile und GGUF (general.license).
report = {}
if report_f:
    with open(report_f, encoding="utf-8") as fh:
        report = json.load(fh)
if report and not notice_f:
    notice_f = os.path.join(WORK, "NOTICE.txt")
    with open(notice_f, "w", encoding="utf-8") as fh:
        fh.write(donor_notice(report, with_license=bool(license_f)) + "\n")
elif notice_f:
    # Im Modellordner der Trainingskette heißt die Lizenzdatei DONOR_LICENSE, der Export legt sie als LICENSE bei
    with open(notice_f, encoding="utf-8") as fh:
        _notice_txt = fh.read()
    if "`DONOR_LICENSE`" in _notice_txt:
        notice_f = os.path.join(WORK, "NOTICE.txt")
        with open(notice_f, "w", encoding="utf-8") as fh:
            fh.write(_notice_txt.replace("`DONOR_LICENSE`", "`LICENSE`"))
print("Herkunft:", {"NOTICE": notice_f or None, "LICENSE": license_f or None, "Bericht": report_f or None})

# ---------------------------------------------------------------- Ausgabe-Budget und Export
FORMATS = "{{FORMATS}}".strip().lower()
formats = ("gguf" if LARGE else "hf,gguf") if FORMATS in ("", "auto") else FORMATS
quants = [q.strip().lower() for q in "{{QUANTS}}".split(",") if q.strip()] or ["f16", "q8_0", "q4_k_m"]
sizes = estimate_sizes(CFG, quants, "bfloat16" if "hf" in formats.split(",") else None)
folder = sum(os.path.getsize(os.path.join(MODEL, f)) for f in os.listdir(MODEL)
             if os.path.isfile(os.path.join(MODEL, f)))
copy_model = not LARGE and folder + sum(sizes.values()) < (MAX_OUT_GB - 0.3) * 1e9
max_out = MAX_OUT_GB - 0.3 - (folder / 1e9 if copy_model else 0.0)
print(f"Ausgabe-Budget: {MAX_OUT_GB:.0f} GB (Kaggle-Grenze 20 GB); Modellordner {folder / 1e9:.2f} GB "
      f"({'wird mitgeliefert' if copy_model else 'bleibt nur in der Eingabe'}); geschätzt "
      + ", ".join(f"{k} {v / 1e9:.2f} GB" for k, v in sizes.items())
      + f"; zusammen {sum(sizes.values()) / 1e9:.2f} GB, für den Export erlaubt {max_out:.2f} GB")
for d in (WORK, TMP):
    print(f"Platz frei in {d}: {shutil.disk_usage(d).free / 1e9:.1f} GB")

OUT = os.path.join(WORK, "export")
cmd = [sys.executable, "-m", "kern.export", "--model", MODEL, "--out", OUT, "--formats", formats,
       "--quant", ",".join(quants), "--tmp-dir", os.path.join(TMP, "export_tmp"),
       "--max-out-gb", f"{max_out:.2f}", "--skip-failed-quant"]
if notice_f:
    cmd += ["--notice-file", notice_f]
if license_f:
    cmd += ["--license-file", license_f]
lic_id = str((report.get("spender") or {}).get("lizenz") or "").strip()
if lic_id:
    cmd += ["--license", lic_id]
print(" ".join(cmd))
t = time.time()
rc, out = run(cmd, remaining(), env, tail=6000)
print(out)
print(f"Export: Rückgabecode {rc} ({time.time() - t:.0f} s)")
shutil.rmtree(os.path.join(TMP, "export_tmp"), ignore_errors=True)
if rc:
    raise SystemExit("Export fehlgeschlagen")
if copy_model:
    # Modellverzeichnis (eigenes Format) mitliefern: für die App von Aqua 2.0 (python -m kern serve --model ...)
    shutil.copytree(MODEL, os.path.join(WORK, "aqua-2.0-modell"), dirs_exist_ok=True)

# ---------------------------------------------------------------- Vorführung: echte Antworten zu allen Schwerpunkten
SHOW = os.path.join(SRC, "scripts", "showcase.py")
RESULTS = os.path.join(WORK, "ERGEBNISSE.md")
NOTE = ["--note", PARTIAL] if PARTIAL else []
# Ohne --no-system: showcase.py fragt mit der Standard-Systemanweisung, also wie später in Ollama bzw. der App
ggufs = [os.path.join(OUT, "gguf", f"aqua-2.0-{q}.gguf") for q in ("q4_k_m", "q8_0", "f16")]
gguf = next((p for p in ggufs if os.path.exists(p)), "")
server_exe = os.path.join(BIN, "llama-server") if BIN else ""


def mark_incomplete(rc):
    """Abgebrochene Vorführung deutlich kennzeichnen (die Teilergebnisse bleiben in der Ausgabe)."""
    if rc:
        note = f"\n**Unvollständig:** Die Vorführung wurde abgebrochen (Rückgabecode {rc}).\n"
        with open(RESULTS, "a", encoding="utf-8") as fh:
            fh.write(note)
        print(f"WARNUNG: Vorführung unvollständig (Rückgabecode {rc})")


def showcase_server(exe, model_file):
    """llama-server (CPU) starten, warten, bis er bereit ist, Fragen stellen, beenden."""
    port = int(os.environ.get("AQUA_PORT", "8089"))
    log_path = os.path.join(TMP, "llama-server.log")
    args = [exe, "-m", model_file, "-c", str(min(4096, CFG.max_seq_len)), "-np", "1",
            "--host", "127.0.0.1", "--port", str(port)]  # Fäden: llama.cpp nimmt die physischen Kerne
    print(" ".join(args))
    # Wartende OpenMP-Fäden sollen nicht "drehen": Läuft sonst noch etwas, bricht das Tempo um das 50-Fache ein.
    server_env = dict(llama_tool_env(exe), OMP_WAIT_POLICY="PASSIVE")
    with open(log_path, "w") as log:
        p = subprocess.Popen(args, stdout=log, stderr=subprocess.STDOUT, env=server_env)
        ready = False
        try:
            end = time.time() + min(900, remaining())
            while time.time() < end and p.poll() is None and not ready:
                try:
                    with urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=5):
                        ready = True
                except (urllib.error.URLError, OSError):
                    time.sleep(2)
            if ready:
                budget = showcase_minutes()
                t = time.time()
                rc, out = run([sys.executable, SHOW, "--endpoint", f"http://127.0.0.1:{port}", "--out", RESULTS,
                               "--label", f"`{os.path.basename(model_file)}` mit llama-server auf der CPU, {STAGE}",
                               "--budget-min", f"{budget:.1f}"] + NOTE,
                              min(remaining(), budget * 60 + 1800), env, tail=8000)
                print(out)
                print(f"Vorführung: Rückgabecode {rc} ({time.time() - t:.0f} s)")
                mark_incomplete(rc)
                if rc:
                    with open(log_path, errors="replace") as f:
                        print("Ende des llama-server-Logs:\n" + f.read()[-2000:])
        finally:
            p.terminate()
            try:
                p.wait(60)
            except subprocess.TimeoutExpired:
                p.kill()
    if not ready:
        with open(log_path, errors="replace") as f:
            print("llama-server wurde nicht bereit:\n" + f.read()[-3000:])
    return ready


done = False
if LARGE and gguf and server_exe and os.path.exists(server_exe):
    done = showcase_server(server_exe, gguf)
if not done:
    if LARGE:
        print("Vorführung mit PyTorch (llama-server nicht verfügbar; langsam, daher mit Zeitbudget)")
    t = time.time()
    budget = showcase_minutes()
    rc, out = run([sys.executable, SHOW, "--model", MODEL, "--out", RESULTS, "--budget-min", f"{budget:.1f}",
                   "--label", f"PyTorch auf der CPU, {STAGE}"] + NOTE,
                  min(remaining(), budget * 60 + 1800), env, tail=8000)
    print(out)
    print(f"Vorführung: Rückgabecode {rc} ({time.time() - t:.0f} s)")
    mark_incomplete(rc)
if PARTIAL:  # auch wenn die Vorführung nichts schreiben konnte, muss der Hinweis in ERGEBNISSE.md stehen
    text = ""
    if os.path.exists(RESULTS):
        with open(RESULTS, encoding="utf-8") as fh:
            text = fh.read()
    if PARTIAL not in text:
        with open(RESULTS, "w", encoding="utf-8") as fh:
            fh.write(f"**{PARTIAL}**\n\n{text}")

# ---------------------------------------------------------------- Benchmarks auf der CPU (kein GPU-Kontingent nötig)
# Auswahlaufgaben und Generierungsaufgaben getrennt begrenzt: (Aufgaben, Limit, Datei, Token je Beispiel)
EVALS = [("{{EVAL_TASKS}}".strip(), "{{EVAL_LIMIT}}".strip(), "evals_mc.json", (1000, 0)),
         ("{{GEN_TASKS}}".strip(), "{{GEN_LIMIT}}".strip(), "evals_gen.json", (600, 384))]
EVALS = [e for e in EVALS if e[0]]
# Tempo messen (großes Modell): einmal laden, Vorwärtsdurchlauf und Erzeugen stoppen
PROBE = r'''
import sys, time, torch
from kern.export import load_model_lean
t0 = time.time()
m, cfg = load_model_lean(sys.argv[1])
print(f"geladen in {time.time() - t0:.0f} s")
x = torch.randint(0, cfg.vocab_size, (8, 128))
with torch.no_grad():
    m(x[:, :8])
    t = time.time()
    m(x)
    fwd = x.numel() / (time.time() - t)
    cache = m.new_cache(1, 40, "cpu", torch.float32)
    m(x[:1, :8], caches=cache, pos=0, last_only=True)
    t = time.time()
    for i in range(16):
        m(x[:1, 8 + i:9 + i], caches=cache, pos=8 + i, last_only=True)
    dec = 16 / (time.time() - t)
print(f"TEMPO {fwd:.2f} {dec:.2f}")
'''
plan = []  # (Befehlsanfang, Aufgaben, Limit, Datei)
if EVALS and LARGE:
    need = 4 * N + 4e9
    if mem_available() and need > mem_available():
        print(f"Benchmarks übersprungen: brauchen etwa {need / 1e9:.0f} GB RAM, frei sind "
              f"{mem_available() / 1e9:.0f} GB (GPU-Job kern.evals oder kleinere Aufgaben nutzen)")
        EVALS = []
    else:
        rc, out = run([sys.executable, "-c", PROBE, MODEL], min(remaining(), 3600), env)
        print(out)
        speed = [ln.split() for ln in out.splitlines() if ln.startswith("TEMPO ")]
        if rc or not speed:
            print("Benchmarks übersprungen: Tempo-Messung fehlgeschlagen")
            EVALS = []
        else:
            fwd, dec = float(speed[-1][1]), float(speed[-1][2])
            budget = max(0.0, remaining() - RESERVE_S)  # Reserve u. a. für das zweite Laden und die Daten
            for i, (tasks, limit, name, (prompt_t, new_t)) in enumerate(EVALS):
                share = budget if i == len(EVALS) - 1 else budget * 0.7
                per_item = prompt_t / fwd + (new_t / dec if new_t else 0.0)
                # "default"/"all" stehen für 9 bzw. 11 Aufgaben (siehe kern/evals.py)
                n_tasks = sum({"default": 9, "all": 11}.get(x.strip(), 1) for x in tasks.split(",") if x.strip())
                lim = min(int(limit or 100), int(share / (n_tasks * per_item)))
                print(f"Hochrechnung {tasks}: {per_item:.0f} s je Beispiel, {n_tasks} Aufgabe(n), {share / 3600:.1f} h "
                      f"-> Limit {lim}")
                if lim < 10:
                    print("  übersprungen: unter 10 Beispielen je Aufgabe wäre das Ergebnis wertlos")
                    continue
                plan.append(([sys.executable, "-m", "kern.evals"], tasks, str(lim), name))
                budget -= lim * n_tasks * per_item
else:
    plan = [([sys.executable, "-m", "kern.evals"], tasks, limit, name) for tasks, limit, name, _ in EVALS]
for head, tasks, limit, name in plan:
    if remaining() < RESERVE_S:
        print("Benchmarks abgebrochen: Zeitbudget erreicht")
        break
    ev = head + ["--model", MODEL, "--tasks", tasks, "--limit", limit, "--device", "cpu", "--chat",
                 "--max-new-tokens", "384", "--out", os.path.join(WORK, name)]
    t = time.time()
    rc, out = run(ev, remaining() - RESERVE_S / 4, env, tail=5000)
    print(" ".join(ev[len(head):]), "\n", out, f"(Rückgabecode {rc}, {time.time() - t:.0f} s)")

total = 0
for f in sorted(glob.glob(os.path.join(WORK, "**", "*"), recursive=True)):
    if os.path.isfile(f) and not f.startswith(os.path.join(WORK, "_kern_src")):
        total += os.path.getsize(f)
        print(f"{os.path.getsize(f) / 1e6:9.1f} MB  {f}")
print(f"Ausgabe gesamt {total / 1e9:.2f} GB (Grenze 20 GB), Laufzeit {(time.time() - T0) / 3600:.2f} h")
