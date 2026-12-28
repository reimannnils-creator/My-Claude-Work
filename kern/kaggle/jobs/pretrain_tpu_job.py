# Kaggle-TPU-Job (v5e-8): Kern mit JAX vortrainieren (oder fortsetzen). Max. 9 h pro Sitzung.
# Der Wächter (unten) beendet einen hängenden oder überfälligen Trainer. Liegt dann - oder nach einem Absturz des
# Trainers - ein fortsetzbarer Checkpoint in der Ausgabe, endet der Job mit Code 0 (die nächste Sitzung setzt dort
# fort), sonst mit Code 7 (Wächter) bzw. dem Code des Trainers.
import glob, json, os, queue, shutil, signal, subprocess, sys, threading, time
import builtins as _bi
os.makedirs("/kaggle/working", exist_ok=True)
_LOGF = open("/kaggle/working/job.log", "a", buffering=1)
_orig_print = _bi.print
def print(*a, **k):  # noqa: A001 - Ausgabe zusätzlich in job.log
    k2 = {kk: v for kk, v in k.items() if kk not in ("file", "flush")}
    _orig_print(*a, **k)
    try:
        _orig_print(*a, file=_LOGF, **k2)
    except Exception:
        pass


def log(*a) -> None:
    print(*a, flush=True)


# ---------------------------------------------------------------------------- Wächter (in beiden TPU-Jobs gleich)
# Kaggle bricht eine TPU-Sitzung nach 9 h hart ab, dann ist die ganze Ausgabe verloren. Deshalb beendet der Job den
# Trainer selbst, wenn von ihm zu lange nichts mehr kommt (hängt) oder die Frist erreicht ist (Zeitbudget + Reserve,
# höchstens die harte Grenze nach Jobbeginn). Die periodischen Checkpoints liegen während des Trainings in der
# Ausgabe (out/checkpoint); ein neuer entsteht aber zuerst in /kaggle/tmp (gehört nicht zur Ausgabe) und kommt erst
# fertig dorthin. Beim Abbruch wird deshalb der neueste vollständige Stand nach out/checkpoint geholt.
CKPT_NAMES = ("checkpoint", "checkpoint.new", "checkpoint.tmp", "checkpoint.old")
FINAL_SAVE_S = 480.0  # so lange vor der harten Grenze endet spätestens das Zeitbudget (Zeit fürs Endspeichern)
WATCHDOG_RC = 7       # vom Wächter beendet, und in der Ausgabe liegt kein fortsetzbarer Checkpoint


def watchdog_times(t_start: float, budget_s: float, margin_s: float, hard_s: float):
    """(Zeitbudget ab Jobbeginn in Sekunden, Frist des Wächters als time.time()-Wert)."""
    budget = min(budget_s, hard_s - FINAL_SAVE_S)
    return budget, t_start + min(budget + margin_s, hard_s)


def _kill_group(p, grace_s: float) -> None:
    """Trainer samt Kindprozessen beenden (eigene Prozessgruppe): SIGTERM, nach grace_s Sekunden SIGKILL."""
    for sig, wait_s in ((signal.SIGTERM, grace_s), (signal.SIGKILL, 60.0)):
        try:
            os.killpg(p.pid, sig)
        except OSError:  # Gruppe schon leer
            pass
        try:
            p.wait(timeout=wait_s)
        except subprocess.TimeoutExpired:  # z. B. Hänger im TPU-Treiber: nicht ewig darauf warten
            pass


def run_watched(cmd, env, on_line, deadline: float, idle_s: float, grace_s: float = 30.0):
    """Trainer starten und seine Ausgabe (stdout und stderr) zeilenweise an on_line geben. Beendet ihn, wenn idle_s
    Sekunden lang keine Zeile kommt oder die Frist deadline erreicht ist.
    Rückgabe (Rückgabecode, Grund des Abbruchs oder "")."""
    p = subprocess.Popen(cmd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding="utf-8",
                         errors="replace", bufsize=1, start_new_session=True)
    lines = queue.Queue()

    def read():
        try:
            for line in p.stdout:
                lines.put(line)
        finally:
            lines.put(None)  # Ende der Ausgabe

    threading.Thread(target=read, daemon=True).start()
    why, eof, last = "", False, time.time()
    try:
        while True:
            try:
                line = lines.get(timeout=1.0)
            except queue.Empty:
                line = ""
            now = time.time()
            if line is None:
                eof = True
            elif line:
                last = now
                on_line(line)
            if p.poll() is not None:  # beendet: Ausgabe zu Ende lesen (auf offene Kindprozesse nicht warten)
                if eof or now >= deadline or (not line and now - last > 10):
                    break
            elif now >= deadline:
                why = "Frist erreicht (Zeitbudget samt Reserve überschritten)"
                break
            elif now - last >= idle_s:
                why = f"seit {(now - last) / 60:.1f} min keine Ausgabe (Grenze {idle_s / 60:.1f} min)"
                break
        if why:
            log(f"WÄCHTER: {why} - der Trainer wird beendet")
            _kill_group(p, grace_s)
            end = time.time() + 10
            while not eof and time.time() < end:  # letzte Zeilen noch ins Log
                try:
                    line = lines.get(timeout=1.0)
                except queue.Empty:
                    continue
                if line is None:
                    eof = True
                else:
                    on_line(line)
        elif not eof:
            _kill_group(p, 1.0)  # übrig gebliebene Kindprozesse
    finally:
        if p.poll() is None:  # Ausnahme im Job: den Trainer nicht weiterlaufen lassen
            _kill_group(p, 1.0)
    return (p.returncode if p.returncode is not None else -9), why


def _wd_json(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def checkpoint_step(d: str):
    """Schritt eines vollständigen Checkpoints (meta.json wird zuletzt geschrieben; Gewichte im Ordner oder über
    params_file) oder None."""
    m = _wd_json(os.path.join(d, "meta.json"))
    if not isinstance(m, dict) or not isinstance(m.get("step"), int):
        return None
    ref = m.get("params_file")
    if os.path.isfile(os.path.join(d, "params.npz")) or (
            ref and os.path.isfile(os.path.normpath(os.path.join(d, ref)))):
        return m["step"]
    return None


def _move_checkpoint(src: str, dst: str) -> None:
    """Checkpoint-Ordner src an die Stelle dst setzen, auch von einem anderen Dateisystem (dann kopieren, meta.json
    zuletzt). Was in dst liegt, bleibt, bis der neue Stand vollständig daneben liegt."""
    if src == dst:
        return
    new = dst + ".wd"
    shutil.rmtree(new, ignore_errors=True)
    try:
        os.replace(src, new)
    except OSError:
        try:
            os.makedirs(new)
            for n in sorted(os.listdir(src), key=lambda n: n == "meta.json"):
                shutil.copyfile(os.path.join(src, n), os.path.join(new, n))
        except OSError:
            shutil.rmtree(new, ignore_errors=True)
            raise
    shutil.rmtree(dst, ignore_errors=True)
    os.replace(new, dst)


def secure_checkpoint(out: str, tmp_dir: str = ""):
    """Nach einem Abbruch: den neuesten vollständigen Stand (auch aus der Zwischenablage tmp_dir) nach
    out/checkpoint bringen und Reste eines unterbrochenen Speicherns (unvollständige oder ältere Stände, *.part)
    entfernen - sie belegen nur die 20 GB der Ausgabe. Rückgabe: Schritt des Checkpoints dort oder None."""
    main_dir = os.path.join(out, "checkpoint")
    places = [os.path.join(out, n) for n in CKPT_NAMES]
    # Erst Unvollständiges weg: es belegt sonst den Platz, den das Kopieren aus der Zwischenablage braucht
    for d in places:
        if checkpoint_step(d) is None:
            shutil.rmtree(d, ignore_errors=True)
    for part in glob.glob(os.path.join(out, "**", "*.part"), recursive=True):
        os.remove(part)
    if tmp_dir:
        places.append(os.path.join(tmp_dir, "checkpoint.tmp"))
    found = [(checkpoint_step(d), d == main_dir, d) for d in places]
    step = None
    for s, _, d in sorted((f for f in found if f[0] is not None), reverse=True):  # bei Gleichstand checkpoint/
        try:
            _move_checkpoint(d, main_dir)
            step = s
            break
        except OSError as e:
            log(f"WARNUNG: Stand aus {d} (Schritt {s}) nicht übernommen: {e}")
    for n in CKPT_NAMES[1:] + ("checkpoint.wd",):
        shutil.rmtree(os.path.join(out, n), ignore_errors=True)
    return step


def complete_model(out: str, tok_path: str) -> None:
    """out/model nach einem Abbruch so herstellen wie am normalen Sitzungsende: Bei Checkpoints nur mit Gewichten
    (ckpt_params_only, model_every_session) wandern diese wie im Trainer nach out/model (meta.json verweist darauf,
    nichts liegt doppelt), dazu config.json und tokenizer.json. SFT braucht vom Heilen out/model, der Export vom SFT."""
    ck, md = os.path.join(out, "checkpoint"), os.path.join(out, "model")
    meta = _wd_json(os.path.join(ck, "meta.json")) or {}
    if not isinstance(meta.get("model"), dict):
        return
    extra = (meta.get("train") or {}).get("extra") or {}
    params, mp = os.path.join(ck, "params.npz"), os.path.join(ck, "meta.json")
    try:
        if extra.get("ckpt_params_only") and extra.get("model_every_session") and os.path.isfile(params):
            os.makedirs(md, exist_ok=True)
            with open(mp + ".part", "w", encoding="utf-8") as f:  # erst der Verweis, dann die Datei
                json.dump(dict(meta, params_file=os.path.join("..", "model", "params.npz")), f, indent=1)
            os.replace(mp + ".part", mp)
            os.replace(params, os.path.join(md, "params.npz"))
        if not os.path.isfile(os.path.join(md, "params.npz")):
            return
        if _wd_json(os.path.join(md, "config.json")) is None:
            with open(os.path.join(md, "config.json"), "w", encoding="utf-8") as f:
                json.dump(meta["model"], f, indent=1)
        shutil.copyfile(tok_path, os.path.join(md, "tokenizer.json"))
    except OSError as e:  # der Checkpoint bleibt nutzbar, die nächste Sitzung schreibt das Modell
        log(f"WARNUNG: out/model nicht vervollständigt: {e}")
# ---------------------------------------------------------------------------- Ende Wächter


SRC = _SRC
T_START = time.time()
ALLOW_CPU = bool(os.environ.get("KERN_ALLOW_CPU"))  # lokale Probeläufe auf der CPU
IDLE_LIMIT_S = float("{{IDLE_LIMIT_S}}")
BUDGET_S, DEADLINE = watchdog_times(T_START, float("{{TIME_BUDGET_S}}"), float("{{WATCHDOG_MARGIN_S}}"),
                                    float("{{HARD_LIMIT_S}}"))
print(f"Zeitbudget {BUDGET_S / 3600:.2f} h; Wächter: der Trainer wird nach {IDLE_LIMIT_S / 60:.3g} min ohne Ausgabe "
      f"beendet, spätestens {(DEADLINE - T_START) / 3600:.2f} h nach Jobbeginn", flush=True)
if not ALLOW_CPU:
    # Passendes libtpu für JAX 0.11 (das Image bringt ein zu altes mit; dann fiele JAX still auf die CPU zurück)
    r = subprocess.run([sys.executable, "-m", "pip", "install", "-q", "libtpu==0.0.44.1"], capture_output=True,
                       text=True)
    print("libtpu:", r.returncode, r.stderr[-300:], flush=True)
# Geräte in einem eigenen, kurzen Prozess abfragen: Ein Prozess, der die TPU einmal geöffnet hat, hält sie bis zu
# seinem Ende - der Trainer-Prozess bekäme sie sonst nicht. Mit Zeitgrenze: Hinge der TPU-Start, wäre sonst die
# ganze Sitzung verloren.
try:
    _q = subprocess.run([sys.executable, "-c", "import jax, json; d = jax.devices(); "
                         "print(json.dumps([d[0].platform, len(d), str(d)]))"], capture_output=True, text=True,
                        timeout=600)
except subprocess.TimeoutExpired as e:
    _err = e.stderr or b""  # bei einer Zeitüberschreitung immer Bytes
    print("FEHLER: Geräteabfrage nach 600 s ohne Antwort (TPU-Start hängt?) - Abbruch:",
          (_err.decode("utf-8", "replace") if isinstance(_err, bytes) else _err)[-1500:], flush=True)
    sys.exit(4)
try:
    PLATFORM, NDEV, _desc = json.loads(_q.stdout.strip().splitlines()[-1])
except (IndexError, ValueError):
    print("FEHLER: JAX findet keine Geräte:", _q.stderr[-1500:], flush=True)
    sys.exit(4)
print("Geräte:", _desc, flush=True)
if PLATFORM != "tpu" and not ALLOW_CPU:
    print("FEHLER: keine TPU zugeteilt - Abbruch. Meldungen der Abfrage:", _q.stderr[-1500:], flush=True)
    sys.exit(4)

WORK = "/kaggle/working"
TMP = "/kaggle/tmp"
DATA = os.path.join(TMP, "data")
os.makedirs(DATA, exist_ok=True)
OUT = os.path.join(WORK, "out")
# Datenkernel. Dieselbe Kernel-Ausgabe kann unter zwei Pfaden erscheinen (glob mit ** folgt Symlinks): Dann
# zählte jeder Shard doppelt, und die Validierungsfenster (Ende der letzten Kopie) lägen in der ersten Kopie im
# Training. Deshalb nach echtem Ordner und nach (Domäne, Datei, Token; dazu gleicher Anfang und gleiches Ende)
# entdoppeln.


def same_ends(a: str, b: str, n: int = 1 << 16) -> bool:
    """Gleiche Größe und gleiche erste/letzte n Bytes (Shards sind Hunderte MB groß: nicht ganz lesen)."""
    try:
        if os.path.getsize(a) != os.path.getsize(b):
            return False
        with open(a, "rb") as fa, open(b, "rb") as fb:
            if fa.read(n) != fb.read(n):
                return False
            size = os.path.getsize(a)
            fa.seek(max(0, size - n))
            fb.seek(max(0, size - n))
            return fa.read(n) == fb.read(n)
    except OSError:
        return False


shards, dom, n_shards, seen_dirs, seen_keys, used_dirs, n_skipped = [], {}, {}, set(), {}, [], 0
for i, man in enumerate(sorted(glob.glob("/kaggle/input/**/data/manifest.json", recursive=True))):
    d = os.path.dirname(man)
    if os.path.realpath(d) in seen_dirs:
        print("Übergehe doppelte Datenquelle (derselbe Ordner unter anderem Pfad):", d, flush=True)
        n_skipped += 1
        continue
    seen_dirs.add(os.path.realpath(d))
    dup, n_before = [], len(shards)
    for s in json.load(open(man))["shards"]:
        key = (s["domain"], s["file"], int(s["tokens"]))
        src = os.path.join(d, s["file"])
        if key in seen_keys and same_ends(seen_keys[key], src):
            dup.append(s["file"])
            continue
        seen_keys.setdefault(key, src)
        name = s["file"]
        if os.path.lexists(os.path.join(DATA, name)) and os.readlink(os.path.join(DATA, name)) != src:
            name = f"q{i}_{name}"  # gleicher Dateiname in zwei Datenkerneln: beide behalten
        if not os.path.lexists(os.path.join(DATA, name)):
            os.symlink(src, os.path.join(DATA, name))
        shards.append(dict(s, file=name))
        dom[s["domain"]] = dom.get(s["domain"], 0) + s["tokens"]
        n_shards[s["domain"]] = n_shards.get(s["domain"], 0) + 1
    if dup:
        print(f"WARNUNG: {len(dup)} Shards in {d} gleichen (Domäne, Datei, Token) schon eingetragenen und werden "
              f"übergangen (Datenkernel doppelt angehängt?): {dup[:5]}{' ...' if len(dup) > 5 else ''}", flush=True)
    if len(shards) > n_before:
        used_dirs.append(d)
    else:
        n_skipped += 1
json.dump({"shards": shards, "domains": dom}, open(os.path.join(DATA, "manifest.json"), "w"), indent=1)
# Diese Zeile im ersten Log gegen die erwarteten Mengen der Datenkernel prüfen
print("Daten:", {k: f"{v / 1e9:.2f}B ({n_shards[k]} Shards)" for k, v in dom.items()},
      f"- Datenkernel: {len(used_dirs)}"
      + (f" (dazu {n_skipped} doppelt angehängte übergangen)" if n_skipped else ""), flush=True)
REQUIRED = json.loads('''{{REQUIRED_DOMAINS}}''')
missing = [d for d in REQUIRED if dom.get(d, 0) <= 0]
if missing:
    print("FEHLER: Pflicht-Domänen fehlen:", missing, flush=True)
    sys.exit(2)
sys.path.insert(0, SRC)
from kern.tokenizer import Tokenizer


def tok_signature(path: str):
    """Kennung eines Tokenizers (Vorzerlegung und Token-Texte je ID): gleich <=> dieselben Token-IDs."""
    t = Tokenizer.load(path)
    return t.pattern, tuple(t.token_strings())


# Tokenizer der Datenkernel (entdoppelt); alle müssen gleich sein, weiter unten auch der des Modells
data_toks, _seen = [], set()
for t in sorted(glob.glob("/kaggle/input/**/data/tokenizer.json", recursive=True)):
    if os.path.realpath(t) not in _seen:
        _seen.add(os.path.realpath(t))
        data_toks.append(t)
if not data_toks:
    print("FEHLER: kein tokenizer.json in den Datenkerneln (**/data/tokenizer.json)", flush=True)
    sys.exit(2)
tok = data_toks[0]
TOK_SIG = tok_signature(tok)
for t in data_toks[1:]:
    if tok_signature(t) != TOK_SIG:
        print(f"FEHLER: Datenkernel mit verschiedenen Tokenizern: {tok} / {t}", flush=True)
        sys.exit(2)

resume, skipped = "", []
# Ein checkpoint/-Ordner ohne meta.json ist unvollständig: laut abbrechen statt still von vorn zu beginnen
broken = [d for d in sorted(glob.glob("/kaggle/input/**/out/checkpoint", recursive=True))
          if os.path.isdir(d) and not os.path.exists(os.path.join(d, "meta.json"))]
if broken:
    print("FEHLER: Checkpoint ohne meta.json (unvollständig):", broken, flush=True)
    sys.exit(5)
# checkpoint.new/.tmp/.old mit meta.json (wird zuletzt geschrieben) sind vollständig; sie bleiben nur bei einem
# unterbrochenen Tausch liegen. Bei gleichem Schritt gewinnt checkpoint/.
prev = sorted(sum((glob.glob(f"/kaggle/input/**/out/{n}/meta.json", recursive=True)
                   for n in ("checkpoint", "checkpoint.new", "checkpoint.tmp", "checkpoint.old")), []))
TJ0 = json.loads('''{{TRAIN_JSON}}''')
if prev and TJ0.get("init_from"):
    # Heilen eines Startmodells: nur Checkpoints desselben Modells fortsetzen (andere Eingaben, z. B. ein
    # Hilfsmodell mit eigenem Checkpoint, dürfen nicht als Fortsetzung gelten)
    ih = [TJ0["init_from"]] if os.path.exists(TJ0["init_from"]) else sorted(glob.glob(TJ0["init_from"], recursive=True))
    icfg = None
    for h in ih[:1]:
        d0 = os.path.dirname(h) if h.endswith((".json", ".npz")) else h
        if os.path.exists(os.path.join(d0, "config.json")):
            icfg = json.load(open(os.path.join(d0, "config.json")))
    if icfg is not None:
        keys = ("vocab_size", "d_model", "n_layers", "n_heads", "n_kv_heads", "head_dim", "ffn_dim")
        same = [m for m in prev if all(json.load(open(m)).get("model", {}).get(k) == icfg.get(k) for k in keys)]
        skipped = sorted(set(prev) - set(same))
        for m in skipped:
            print("Übergehe Checkpoint eines anderen Modells:", m, flush=True)
        prev = same
# Ab Sitzung 2 (beim Bauen eingesetzt: Kernel der Vorsitzung) muss es einen Checkpoint geben - sonst begänne das
# Heilen still wieder beim Startmodell (Einfrierphase und Lernratenplan ab Schritt 0, eine ganze Sitzung umsonst)
REQUIRE = '''{{REQUIRE_RESUME}}'''.strip()
if REQUIRE and not prev:
    print(f"FEHLER: diese Sitzung setzt am Checkpoint von {REQUIRE} fort, gefunden wurde keiner"
          + (f" (übergangen, anderes Modell: {skipped})" if skipped else "")
          + f" - ist {REQUIRE} als Quelle angehängt (die richtige Version) und hat es einen Checkpoint "
            "geschrieben? Abbruch statt Neubeginn beim Startmodell.", flush=True)
    sys.exit(5)
if prev:
    best = max(prev, key=lambda m: (json.load(open(m))["step"], os.path.basename(os.path.dirname(m)) == "checkpoint"))
    resume = os.path.dirname(best)
    if os.path.basename(resume) != "checkpoint":
        print("WARNUNG: unterbrochener Checkpoint-Tausch - setze fort aus", resume, flush=True)
    os.makedirs(OUT, exist_ok=True)
    for f in ("run_config.json", "metrics.jsonl"):
        p = os.path.join(os.path.dirname(resume), f)
        if os.path.exists(p):
            shutil.copy(p, os.path.join(OUT, f))
    print("Fortsetzen von", resume, json.load(open(best))["step"], flush=True)
    if REQUIRE and f"/{REQUIRE}/" not in resume:
        print(f"WARNUNG: der Checkpoint {resume} liegt nicht unter {REQUIRE} (erwartete Vorsitzung) - bitte prüfen",
              flush=True)

TJ = json.loads('''{{TRAIN_JSON}}''')
TJ["time_budget_s"] = BUDGET_S - (time.time() - T_START)
TOTAL = "{{TOTAL_TOKENS}}"
# Auto-Länge: "auto" = so viele Token, dass das Training (inkl. Abfall) in diesem Zeitbudget endet.
if TOTAL.startswith("auto"):
    if not resume:
        raise SystemExit("TOTAL_TOKENS=auto braucht einen Checkpoint (Fortsetzung)")
    m = json.load(open(os.path.join(resume, "meta.json")))
    seen = float(m["tokens_seen"])
    tps = float(m.get("session_tokens", seen)) / max(1.0, float(m.get("elapsed_s", 1.0)))  # konservativ (inkl. Kompilieren)
    margin = 0.93
    TOTAL = str(int(seen + tps * (TJ["time_budget_s"] - 900) * margin))  # ~15 min für Start, Kompilieren, Speichern
    print(f"Auto-Länge: bisher {seen / 1e9:.3f} Mrd. Token mit {tps / 1e3:.1f}k Tok/s -> Ziel {float(TOTAL) / 1e9:.3f} Mrd.", flush=True)
    # Langer Lauf (viele Sitzungen in der stabilen Phase): Abfall und Abkühlmischung über genau diese letzte Sitzung legen,
    # statt mitten in einen schon "vergangenen" Abfall zu springen.
    tot = float(TOTAL)
    rest = max(0.0, (tot - seen) / tot)
    if seen > (1.0 - float(TJ.get("decay_frac", 0.4))) * tot:
        TJ["decay_frac"] = rest
        print(f"Abfall über diese Sitzung: decay_frac={rest:.3f}", flush=True)
    ex = TJ.setdefault("extra", {})
    if seen > (1.0 - float(ex.get("anneal_frac", TJ.get("decay_frac", 0.4)))) * tot:
        ex["anneal_frac"] = rest
        print(f"Abkühlmischung über diese Sitzung: anneal_frac={rest:.3f}", flush=True)
# Startgewichte (z. B. aus Spendergewichten zusammengesetztes Modell): init_from darf ein Glob-Muster unter
# /kaggle/input sein; die Modellkonfiguration kommt dann aus dessen config.json (PRESET "auto" = kein Preset).
if TJ.get("init_from") and not os.path.exists(TJ["init_from"]):
    hits = sorted(glob.glob(TJ["init_from"], recursive=True))
    if not hits and not resume:
        raise SystemExit(f"init_from nicht gefunden: {TJ['init_from']}")
    if hits:
        TJ["init_from"] = os.path.dirname(hits[0]) if hits[0].endswith((".json", ".npz")) else hits[0]
        print("Startgewichte:", TJ["init_from"], flush=True)
# Tokenizer des Modells (Startmodell, Vorsitzung) = Tokenizer der Daten? Bei gleicher Vokabulargröße fiele ein
# Unterschied sonst nicht auf, und es würde still auf falschen Token-IDs trainiert.
model_toks = []
if TJ.get("init_from") and os.path.exists(TJ["init_from"]):
    d0 = TJ["init_from"] if os.path.isdir(TJ["init_from"]) else os.path.dirname(TJ["init_from"])
    model_toks.append(os.path.join(d0, "tokenizer.json"))
if resume:
    model_toks += [os.path.join(os.path.dirname(resume), "tokenizer.json"),
                   os.path.join(os.path.dirname(resume), "model", "tokenizer.json")]
model_toks = [p for p in model_toks if os.path.isfile(p)]
for p in model_toks:
    if tok_signature(p) != TOK_SIG:
        print(f"FEHLER: Tokenizer des Modells {p} weicht von dem der Datenkernel ({tok}) ab - Daten und Modell "
              "müssen denselben Tokenizer haben", flush=True)
        sys.exit(2)
print(f"Tokenizer: {tok} (geprüft, gleich: {len(data_toks)} aus Datenkerneln, {len(model_toks)} aus Modellordnern)",
      flush=True)
ex = TJ.setdefault("extra", {})
if ex.get("ckpt_params_only") and not ex.get("ckpt_tmp_dir"):
    # Der neue Checkpoint entsteht zuerst in /kaggle/tmp (ein abgebrochenes Schreiben bleibt so nie in der
    # Ausgabe liegen) und kommt erst fertig als checkpoint.new nach /kaggle/working. Beim Tausch liegen dort kurz
    # zwei Stände (deshalb unten bf16 für große Gewichte).
    ex["ckpt_tmp_dir"] = os.path.join(TMP, "ckpt_tmp")
    os.makedirs(ex["ckpt_tmp_dir"], exist_ok=True)
if ex.get("ckpt_tmp_dir"):
    # Probe beim Start: geht rename von der Zwischenablage in die Ausgabe? (Sonst kopiert der Trainer jeden
    # Checkpoint - auch das klappt, dauert aber länger; beides steht hier, bevor die erste Stunde vergeht.)
    _ct = ex["ckpt_tmp_dir"]
    os.makedirs(_ct, exist_ok=True)
    _pa, _pb = os.path.join(_ct, f".probe_{os.getpid()}"), os.path.join(WORK, f".probe_{os.getpid()}")
    os.makedirs(_pa, exist_ok=True)
    try:
        os.replace(_pa, _pb)
        _how = "umbenennen"
    except OSError as e:
        _how = f"kopieren (rename: {e.strerror or e})"
    for _p in (_pa, _pb):
        shutil.rmtree(_p, ignore_errors=True)
    print(f"Checkpoint-Zwischenablage {_ct}: {shutil.disk_usage(_ct).free / 1e9:.1f} GB frei (Gerät "
          f"{os.stat(_ct).st_dev}); Ausgabe {WORK}: {shutil.disk_usage(WORK).free / 1e9:.1f} GB frei (Gerät "
          f"{os.stat(WORK).st_dev}) - neuer Checkpoint per {_how}", flush=True)
PRESET = "{{PRESET}}"
PRESET_ARGS = [] if PRESET in ("", "auto") else ["--preset", PRESET]
# Modellkonfiguration (Checkpoint > Startgewichte > Preset) für den Speicher- und Plattenplan
sys.path.insert(0, SRC)
from kern.config import PRESETS, ModelConfig
cfg_file = os.path.join(resume, "meta.json") if resume else ""
if not resume and TJ.get("init_from"):
    d0 = TJ["init_from"]
    cfg_file = os.path.join(os.path.dirname(d0) if d0.endswith((".json", ".npz")) else d0, "config.json")
mc = PRESETS.get(PRESET)
if cfg_file and os.path.exists(cfg_file):
    c = json.load(open(cfg_file))
    mc = ModelConfig.from_dict(c.get("model", c))
if ex.get("ckpt_params_only"):
    # Die Gewichte wandern am Sitzungsende nur (kein Mehrplatz): so liegt immer ein Modell für das SFT vor
    ex.setdefault("model_every_session", True)
    # Beim Checkpoint-Tausch liegen zwei Stände in /kaggle/working (20 GB): große Gewichte in bf16 speichern
    if mc is not None and 2 * 4 * mc.num_params() + 1e9 > 19.5e9:
        ex.setdefault("ckpt_dtype", "bfloat16")
    print(f"Speichern: Gewichte {ex.get('ckpt_dtype', 'float32')}, nach jeder Sitzung ein Modell (out/model)",
          flush=True)
# Trainer-Umgebung: KERN_MEMLOG schreibt den echten Gerätespeicher in jede Logzeile (Abgleich mit kern.tpu_plan);
# KERN_EXPECT_* lässt den Trainer abbrechen, wenn er andere Geräte sieht als die Abfrage oben.
env = dict(os.environ, PYTHONPATH=SRC, LIBTPU_INIT_ARGS="--xla_tpu_scoped_vmem_limit_kib=65536",
           KERN_MEMLOG=os.environ.get("KERN_MEMLOG", "1"), KERN_EXPECT_PLATFORM=str(PLATFORM),
           KERN_EXPECT_DEVICES=str(NDEV), PYTHONIOENCODING="utf-8", PYTHONUNBUFFERED="1")  # unbuffered: Wächter
if not ALLOW_CPU:
    # JAX 0.11 fällt nach einem gescheiterten TPU-Start sonst ohne Fehler auf die CPU zurück (z. B. Sperrdatei noch
    # belegt) und "trainiert" dann stundenlang auf dem Host; so bricht der Trainer sofort laut ab
    env["JAX_PLATFORMS"] = "tpu,cpu"
micro0 = int(TJ.get("micro_batch_seqs", 32))
gbs = int(TJ.get("global_batch_seqs", 256))
ndev = int(NDEV)
# Bei Speichermangel halbieren bis hinunter zu 1 Sequenz je Chip (Vielfaches der Chipzahl, teilt den Batch)
micros, m = [], micro0
while m >= ndev:
    if m % ndev == 0 and gbs % m == 0:
        micros.append(m)
    m //= 2
if not micros:
    micros = [ndev]
print("Mikro-Batch-Stufen:", micros, flush=True)
# AdamW-Momente "auto" (Heilen): float32, wenn sie laut kern.tpu_plan beim ersten Mikro-Batch in den Chipspeicher
# passen, sonst bfloat16; nach Speichermangel auf der kleinsten Stufe noch ein Versuch mit bfloat16. Lief die
# Vorsitzung schon mit bfloat16 (meta.json des Checkpoints), gleich bfloat16: der float32-Versuch wäre wieder
# aussichtslos und kostete Laden und Kompilieren (einige Minuten).
stages = [(m, None) for m in micros]
if str(ex.get("adam_moments_dtype", "")).lower() == "auto":
    first = "bfloat16"
    prev_moments = ""
    if resume:
        _pm = json.load(open(os.path.join(resume, "meta.json")))
        prev_moments = str(((_pm.get("train") or {}).get("extra") or {}).get("adam_moments_dtype", "")).lower()
    if prev_moments in ("bfloat16", "bf16"):
        print("AdamW-Momente auto: die vorige Sitzung lief mit bfloat16 (laut Checkpoint) -> bfloat16, ohne neuen "
              "float32-Versuch", flush=True)
    elif mc is not None:
        from kern import tpu_plan
        est = tpu_plan.estimate(mc, micros[0], seq_len=int(TJ.get("seq_len", 2048)), n_chips=ndev,
                                global_batch_seqs=gbs, optimizer=TJ.get("optimizer", "adamw"),
                                remat=TJ.get("remat", "block"), moments="fp32")
        first = "float32" if est["fits"] else "bfloat16"
        print(f"AdamW-Momente auto: mit float32 laut kern.tpu_plan {est['peak_gib']:.1f} GiB je Chip bei "
              f"Mikro-Batch {micros[0]} -> {first}", flush=True)
    stages = [(m, first) for m in micros] + ([(micros[-1], "bfloat16")] if first == "float32" else [])
resume0 = resume  # Eingabe (vorige Sitzung) - für die Lizenzangaben unten
rc, watchdog = 1, ""
for i, (micro, moments) in enumerate(stages):
    TJ["micro_batch_seqs"] = micro
    if moments:
        ex["adam_moments_dtype"] = moments
    TJ["time_budget_s"] = BUDGET_S - (time.time() - T_START)
    lm = os.path.join(OUT, "checkpoint", "meta.json")
    if i and os.path.exists(lm):  # nach einem Fehlversuch am eigenen, neueren Checkpoint weitermachen
        st_in = json.load(open(os.path.join(resume, "meta.json")))["step"] if resume else -1
        if json.load(open(lm))["step"] > st_in:
            resume = os.path.join(OUT, "checkpoint")
            print("Fortsetzen nach dem Fehlversuch von", resume, flush=True)
    cmd = [sys.executable, "-m", "kern.train"] + PRESET_ARGS + ["--data", DATA, "--out", OUT, "--tokenizer", tok,
           "--mixture", '''{{MIXTURE}}''', "--anneal-mixture", '''{{ANNEAL}}''', "--total-tokens", TOTAL,
           "--train-json", json.dumps(TJ), "--prompts", '''{{PROMPTS}}''']
    if resume:
        cmd += ["--resume", resume]
    print(f"Start mit micro_batch_seqs={micro}" + (f", AdamW-Momente {moments}" if moments else "") + ":",
          " ".join(cmd), flush=True)
    oom = []

    def on_line(line):
        # Speichermangel des Trainers (Proben sind Modelltext und zählen nicht)
        if "Probe:" not in line and ("RESOURCE_EXHAUSTED" in line or "Out of memory" in line
                                     or "out of memory" in line):
            oom.append(line)
        print(line.rstrip(), flush=True)

    rc, watchdog = run_watched(cmd, env, on_line, DEADLINE, IDLE_LIMIT_S)
    print("Rückgabecode", rc, flush=True)
    if watchdog or rc == 0 or not oom:
        break
    if i + 1 < len(stages):
        nm, nmom = stages[i + 1]
        print("Speicher zu knapp - nächster Versuch mit " + (f"Mikro-Batch {nm}" if nm != micro else
                                                             f"AdamW-Momenten {nmom}"), flush=True)
if watchdog:
    saved = secure_checkpoint(OUT, ex.get("ckpt_tmp_dir", ""))
    complete_model(OUT, tok)
    rc = WATCHDOG_RC if saved is None else 0
    if saved is None:
        print(f"WÄCHTER: {watchdog}. In der Ausgabe liegt kein fortsetzbarer Checkpoint - Abbruch mit Code "
              f"{WATCHDOG_RC}; Ursache im Log prüfen und diese Sitzung mit denselben Quellen neu starten.", flush=True)
    else:
        print(f"WÄCHTER: {watchdog}. Der Checkpoint bei Schritt {saved} liegt in {os.path.join(OUT, 'checkpoint')} "
              "- die nächste Sitzung setzt dort fort.", flush=True)
elif rc != 0:
    # Absturz nach Stunden (NaN, TPU-Fehler ...): den letzten Stand sichern und mit 0 enden, damit Kaggle die
    # Ausgabe als Quelle der nächsten Sitzung anbietet
    saved = secure_checkpoint(OUT, ex.get("ckpt_tmp_dir", ""))
    if saved is not None:
        complete_model(OUT, tok)
        print(f"FEHLER: Der Trainer brach mit Code {rc} ab (Ursache oben im Log). Der Checkpoint bei Schritt {saved} "
              "ist gesichert, der Job endet deshalb mit Code 0 - vor der nächsten Sitzung die Ursache prüfen!",
              flush=True)
        rc = 0
if os.path.isdir(OUT):
    shutil.copy(tok, os.path.join(OUT, "tokenizer.json"))
# Lizenzangaben der Spendergewichte (Apache-2.0) müssen mit dem Modell weitergehen: aus dem Startmodell, der
# vorigen Sitzung oder irgendeiner Eingabe neben out/model legen
mdir = os.path.join(OUT, "model")
if os.path.isdir(mdir):
    quellen = [TJ["init_from"]] if TJ.get("init_from") and os.path.isdir(TJ["init_from"]) else []
    quellen += [os.path.join(os.path.dirname(resume0), "model")] if resume0 else []
    for name in ("DONOR_LICENSE", "donor_report.json", "NOTICE"):
        hits = [os.path.join(q, name) for q in quellen if os.path.isfile(os.path.join(q, name))]
        hits += sorted(glob.glob(f"/kaggle/input/**/{name}", recursive=True))
        hits = [h for h in hits if os.path.dirname(os.path.abspath(h)) != os.path.abspath(mdir)]
        if hits:
            shutil.copyfile(hits[0], os.path.join(mdir, name))
    # NOTICE für diesen Modellordner neu formulieren: Die Lizenz liegt hier als DONOR_LICENSE bei, und die
    # Gewichte sind jetzt weitertrainiert (die NOTICE des Startmodells sagt "wird danach weitertrainiert")
    if os.path.isfile(os.path.join(mdir, "donor_report.json")):
        try:
            from kern.export import donor_notice
            with open(os.path.join(mdir, "donor_report.json"), encoding="utf-8") as f:
                _notice = donor_notice(json.load(f), with_license=os.path.isfile(os.path.join(mdir, "DONOR_LICENSE")),
                                       license_name="DONOR_LICENSE", trained=True)
            with open(os.path.join(mdir, "NOTICE"), "w", encoding="utf-8") as f:
                f.write(_notice.strip() + "\n")
        except Exception as e:  # die kopierte NOTICE bleibt dann
            print(f"WARNUNG: NOTICE nicht neu formuliert ({type(e).__name__}: {e})", flush=True)
sys.exit(rc)
