# Kaggle-TPU-Job (v5e-8): Chat-Feintuning (SFT) von Aqua 2.0 mit dem JAX-Trainer (kern.train --sft).
#
# Eingaben (Ausgaben anderer Kernel als Quellen, Suche per Glob unter /kaggle/input):
#   * geheiltes Modell  **/out/model/{config.json, params.npz, tokenizer.json}   (Heil-Lauf: kern.train ohne --sft)
#   * Chat-Daten        **/sft/{rows.json, rows.bin, mask.bin, tokenizer.json}   (kaggle/jobs/sft_job.py)
#   * ab Sitzung 2      die vorige SFT-Sitzung (**/out/checkpoint mit loss_mask); es wird dort fortgesetzt
# Ausgabe in /kaggle/working: out/checkpoint, out/model (nach jeder Sitzung, params.npz bei großen Modellen
# in bfloat16), out/metrics.jsonl, sft_status.json, job.log.
#
# Plattenplatz: /kaggle/working fasst 20 GB. Die Gewichte eines ~3,5-Mrd.-Modells sind in float32 13 GiB
# groß, beim Checkpoint-Tausch liegen kurz zwei Stände dort. Dann speichert der Trainer die Gewichte in
# bfloat16 (6,5 GiB, extra ckpt_dtype); er liest bf16 beim Fortsetzen selbst wieder als float32, ebenso
# Export und PyTorch.
#
# Lokale Probeläufe (tests/test_sft_tpu.py): KERN_INPUT, KERN_WORK, KERN_TMP, KERN_ALLOW_CPU=1.
import glob, json, math, os, shutil, subprocess, sys, time

INPUT = os.environ.get("KERN_INPUT", "/kaggle/input")
WORK = os.environ.get("KERN_WORK", "/kaggle/working")
TMP = os.environ.get("KERN_TMP", "/kaggle/tmp")
OUT = os.path.join(WORK, "out")
# Paketverzeichnis: im gebauten Skript setzt build_kernel.py _SRC, sonst (Tests) die Wurzel dieses Repos
SRC = globals().get("_SRC") or os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if SRC not in sys.path:
    sys.path.insert(0, SRC)

DISK_BUDGET = 19.5e9          # Byte; /kaggle/working (= Kernel-Ausgabe) fasst höchstens 20 GB
SAMP_LEN, SAMP_NEW = 96, 40   # wie in kern.train.run(): Probenfenster und neue Token (längere Prompts schneidet er links ab)
MODEL_KEYS = ("vocab_size", "d_model", "n_layers", "n_heads", "n_kv_heads", "head_dim", "ffn_dim")
LICENSE_FILES = ("DONOR_LICENSE", "donor_report.json", "NOTICE")  # Lizenzangaben, die mit den Gewichten weitergehen

_LOGF = None


def log(*a) -> None:
    msg = " ".join(str(x) for x in a)
    print(msg, flush=True)
    if _LOGF is not None:
        try:
            _LOGF.write(msg + "\n")
        except OSError:
            pass


def _json(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def input_pattern(p: str) -> str:
    """Muster unter /kaggle/input (absolut oder relativ) -> Muster unter INPUT."""
    if p.startswith("/kaggle/input/"):
        return os.path.join(INPUT, p[len("/kaggle/input/"):])
    return p if os.path.isabs(p) else os.path.join(INPUT, p)


# ---------------------------------------------------------------------------- Eingaben finden
def run_kind(out_dir: str):
    """("sft" | "vortraining" | None, Schritt) zu einer Trainer-Ausgabe out/ (checkpoint/meta.json, sonst
    run_config.json)."""
    meta = _json(os.path.join(out_dir, "checkpoint", "meta.json")) or _json(os.path.join(out_dir, "run_config.json"))
    if not meta or not isinstance(meta.get("train"), dict):
        return None, 0
    return ("sft" if meta["train"].get("loss_mask") else "vortraining"), int(meta.get("step", 0) or 0)


def find_base(pattern: str) -> str:
    """Ordner des geheilten Modells. SFT-Ausgaben und Ordner ohne Trainer-Angaben (z. B. ein noch nicht
    geheiltes Spender-Init) zählen nicht; bei mehreren gewinnt der höchste Schritt."""
    cands = []
    for p in sorted(glob.glob(input_pattern(pattern), recursive=True)):
        d = os.path.dirname(p) if p.endswith((".npz", ".json")) else p
        kind, step = run_kind(os.path.dirname(d))
        if kind != "vortraining":
            if kind is None:
                log("Übergehe Modell ohne Trainer-Angaben (nicht geheilt?):", d)
            continue
        if os.path.exists(os.path.join(d, "config.json")) and os.path.exists(os.path.join(d, "params.npz")):
            cands.append((step, d))
    if not cands:
        raise SystemExit(f"Geheiltes Modell nicht gefunden ({pattern}): Heil-Kernel fertig und als Quelle angehängt?")
    cands.sort()
    best = cands[-1][1]
    if len(cands) > 1:
        cfgs = {json.dumps({k: (_json(os.path.join(d, "config.json")) or {}).get(k) for k in MODEL_KEYS})
                for _, d in cands}
        if len(cfgs) > 1:
            raise SystemExit(f"Mehrere verschiedene Modelle gefunden: {[d for _, d in cands]} - nur eines anhängen")
        log(f"Mehrere Stände des Modells, nehme den mit dem höchsten Schritt ({cands[-1][0]}): {best}")
    return best


def find_sft(pattern: str):
    """(Ordner, rows.json) der Chat-Daten; prüft die Dateigrößen."""
    hits = sorted(glob.glob(input_pattern(pattern), recursive=True))
    if not hits:
        raise SystemExit(f"SFT-Daten nicht gefunden ({pattern})")
    if len(hits) > 1:
        raise SystemExit(f"Mehrere SFT-Datensätze: {hits} - nur einen als Quelle anhängen")
    d = os.path.dirname(hits[0])
    meta = _json(hits[0])
    if not isinstance(meta, dict) or "rows" not in meta or "row_len" not in meta:
        raise SystemExit(f"{hits[0]} ist unlesbar oder ohne rows/row_len")
    rows, row_len = int(meta["rows"]), int(meta["row_len"])
    for name, size in (("rows.bin", 4 * rows * row_len), ("mask.bin", rows * row_len)):
        p = os.path.join(d, name)
        if not os.path.exists(p) or os.path.getsize(p) != size:
            raise SystemExit(f"{p} fehlt oder hat die falsche Größe (erwartet {size} Byte)")
    return d, meta


def find_resume(cfg: dict):
    """(Checkpoint-Ordner, meta.json) der weitesten SFT-Sitzung desselben Modells oder (None, None).
    Checkpoints des Vortrainings/Heilens (ohne loss_mask) werden nie fortgesetzt."""
    for rc in glob.glob(os.path.join(INPUT, "**", "out", "run_config.json"), recursive=True):
        ck = os.path.join(os.path.dirname(rc), "checkpoint")
        if ((_json(rc) or {}).get("train") or {}).get("loss_mask") and os.path.isdir(ck) \
                and not os.path.exists(os.path.join(ck, "meta.json")):
            raise SystemExit(f"SFT-Checkpoint ohne meta.json (unvollständig): {ck}")
    found = []
    # checkpoint.new/.tmp/.old mit meta.json (wird zuletzt geschrieben) sind nach einem unterbrochenen Tausch gültig
    for name in ("checkpoint", "checkpoint.new", "checkpoint.tmp", "checkpoint.old"):
        for mp in glob.glob(os.path.join(INPUT, "**", "out", name, "meta.json"), recursive=True):
            m = _json(mp)
            if not m or not (m.get("train") or {}).get("loss_mask"):
                continue
            if any((m.get("model") or {}).get(k) != cfg.get(k) for k in MODEL_KEYS):
                log("Übergehe SFT-Checkpoint eines anderen Modells:", mp)
                continue
            found.append((int(m["step"]), name == "checkpoint", os.path.dirname(mp), m))
    if not found:
        return None, None
    _, _, d, m = max(found, key=lambda x: (x[0], x[1]))
    if not os.path.exists(os.path.join(d, "params.npz")) and not (
            m.get("params_file") and os.path.exists(os.path.join(d, m["params_file"]))):
        raise SystemExit(f"SFT-Checkpoint ohne Gewichte: {d}")
    return d, m


def tokenizer_path(base: str, sft_dir: str) -> str:
    """tokenizer.json des Modells; die der Daten muss dieselbe sein."""
    a, b = os.path.join(base, "tokenizer.json"), os.path.join(sft_dir, "tokenizer.json")
    ja, jb = _json(a), _json(b)
    if ja is None and jb is None:
        raise SystemExit("Keine tokenizer.json im Modell- oder Datenordner")
    if ja is not None and jb is not None:
        if any(ja.get(k) != jb.get(k) for k in ("pattern", "merges", "special_tokens")):
            raise SystemExit("Tokenizer von SFT-Daten und Modell sind verschieden - Daten mit dem Tokenizer des "
                             "Modells neu bauen")
    return a if ja is not None else b


# ---------------------------------------------------------------------------- Plan
def checkpoint_plan(n_params: int, budget: float = DISK_BUDGET, margin: float = 1e9, opt_per_param: int = 4):
    """(Datentyp der Gewichte, nur Gewichte?, periodisch speichern?) so, dass beim Tausch zwei Stände in
    `budget` passen. Optimiererzustand: AdamW-Momente in bf16 = 4, in fp32 = 8 Byte je Parameter."""
    opt = opt_per_param * n_params
    for dtype, per, params_only in (("float32", 4, False), ("float32", 4, True),
                                    ("bfloat16", 2, False), ("bfloat16", 2, True)):
        size = per * n_params + (0 if params_only else opt)
        if 2 * size + margin <= budget:
            return dtype, params_only, True
    return "bfloat16", True, False


def micro_steps(micro0: int, global_batch: int, ndev: int):
    """Mikro-Batch-Stufen für den Fall von Speichermangel: halbieren bis 1 Sequenz je Chip."""
    out, m = [], micro0
    while m >= ndev:
        if m % ndev == 0 and global_batch % m == 0:
            out.append(m)
        m //= 2
    return out or [ndev]


def sample_ids(tok, questions, limit: int = SAMP_LEN - SAMP_NEW):
    """Fragen im Chat-Format (ChatML, ohne Systemanweisung - die passt nicht ins Probenfenster des Trainers)."""
    out = []
    for q in questions:
        ids = tok.render_chat([{"role": "user", "content": q}], add_generation_prompt=True)
        if len(ids) > limit:
            log(f"Probe zu lang ({len(ids)} > {limit} Token), ausgelassen: {q!r}")
            continue
        out.append((q, ids))
    return out


def clean_sample(s: str) -> str:
    """Antworttext bis zum ersten Endezeichen (der Trainer dekodiert auch das Füllmaterial danach)."""
    for stop in ("<|im_end|>", "<|endoftext|>", "<|pad|>"):
        s = s.split(stop, 1)[0]
    return s.strip()


def is_oom(line: str) -> bool:
    """Speichermangel in einer Zeile des Trainers? (Proben sind Modelltext und zählen nicht.)"""
    if "Probe:" in line:
        return False
    return "RESOURCE_EXHAUSTED" in line or "Out of memory" in line or "out of memory" in line


def device_info(env: dict):
    """(Plattform, Anzahl) in einem eigenen Prozess: Der Job selbst darf die TPU nicht belegen, sonst
    bekommt sie der Trainer-Prozess womöglich nicht."""
    code = "import jax, json; d = jax.devices(); print(json.dumps([d[0].platform, len(d)]))"
    try:  # mit Zeitgrenze: hinge der TPU-Start, wäre sonst die ganze Sitzung verloren
        r = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, env=env, timeout=600)
    except subprocess.TimeoutExpired:
        log("FEHLER: Geräteabfrage nach 600 s ohne Antwort (TPU-Start hängt?)")
        return None, 0
    if r.returncode != 0 or not r.stdout.strip():
        log("FEHLER: JAX findet keine Geräte:", r.stderr[-1500:])
        return None, 0
    platform, n = json.loads(r.stdout.strip().splitlines()[-1])
    return platform, int(n)


def copy_license(base: str, mdir: str) -> list:
    """Lizenzangaben neben das fertige Modell legen (erst aus dem Basisordner, sonst aus allen Eingaben)."""
    found = []
    for name in LICENSE_FILES:
        src = os.path.join(base, name)
        if not os.path.isfile(src):
            hits = sorted(glob.glob(os.path.join(INPUT, "**", name), recursive=True))
            src = hits[0] if hits else ""
        if src:
            shutil.copyfile(src, os.path.join(mdir, name))
            found.append(name)
    if "DONOR_LICENSE" not in found:
        log("WARNUNG: DONOR_LICENSE nicht gefunden - den Kernel mit dem Startmodell als weitere Quelle anhängen "
            "(die Lizenz muss beim fertigen Modell liegen)")
    return found


def show_samples(metrics_path: str, samples) -> None:
    if not samples or not os.path.exists(metrics_path):
        return
    last = None
    with open(metrics_path, encoding="utf-8") as f:
        for line in f:
            try:
                rec = json.loads(line)
            except ValueError:  # abgebrochene Zeile (Sitzung wurde hart beendet)
                continue
            if rec.get("samples"):
                last = rec
    if last:
        log(f"Proben nach Schritt {last['step']} (Verlust Validierung {last.get('val')}):")
        for (q, _), s in zip(samples, last["samples"]):
            log(f"  {q!r} -> {clean_sample(s)!r}")


def local_checkpoint():
    meta = _json(os.path.join(OUT, "checkpoint", "meta.json"))
    return (os.path.join(OUT, "checkpoint"), int(meta["step"])) if meta else None


def write_status(done: bool, step: int, total_steps: int, rc: int) -> None:
    with open(os.path.join(WORK, "sft_status.json"), "w", encoding="utf-8") as f:
        json.dump({"fertig": done, "schritt": step, "schritte": total_steps, "rc": rc}, f)


# ---------------------------------------------------------------------------- Ablauf
def main() -> int:
    global _LOGF
    t_start = time.time()
    os.makedirs(WORK, exist_ok=True)
    _LOGF = open(os.path.join(WORK, "job.log"), "a", buffering=1, encoding="utf-8")

    train_json = json.loads(r'''{{TRAIN_JSON}}''')
    questions = json.loads(r'''{{PROMPTS}}''')
    epochs, max_tokens = float("{{EPOCHS}}"), float("{{MAX_TOKENS}}")
    budget = float("{{TIME_BUDGET_S}}")
    base_pattern, sft_pattern = r"{{BASE_PATTERN}}", r"{{SFT_PATTERN}}"
    dtype_arg, params_only_arg = "{{CKPT_DTYPE}}", "{{PARAMS_ONLY}}"

    allow_cpu = bool(os.environ.get("KERN_ALLOW_CPU"))
    if not allow_cpu:  # passendes libtpu für JAX (wie im Vortrainings-Job), sonst fiele JAX auf die CPU zurück
        r = subprocess.run([sys.executable, "-m", "pip", "install", "-q", "libtpu==0.0.44.1"], capture_output=True,
                           text=True)
        log("libtpu:", r.returncode, r.stderr[-300:])
    env = dict(os.environ, PYTHONPATH=SRC, LIBTPU_INIT_ARGS="--xla_tpu_scoped_vmem_limit_kib=65536",
               KERN_MEMLOG="1", PYTHONIOENCODING="utf-8")
    platform, ndev = device_info(env)
    log(f"Geräte: {ndev} x {platform}")
    if platform != "tpu" and not allow_cpu:
        log("FEHLER: keine TPU zugeteilt - Abbruch")
        return 4
    # Der Trainer muss dieselben Geräte sehen (sonst Abbruch mit Code 4); JAX fiele nach einem gescheiterten
    # TPU-Start sonst still auf die CPU zurück
    if platform:
        env.update(KERN_EXPECT_PLATFORM=str(platform), KERN_EXPECT_DEVICES=str(ndev))
    if not allow_cpu:
        env["JAX_PLATFORMS"] = "tpu,cpu"

    import numpy as np
    from kern import tpu_plan
    from kern.config import ModelConfig
    from kern.tokenizer import Tokenizer

    sft_dir, smeta = find_sft(sft_pattern)
    base = find_base(base_pattern)
    log("SFT-Daten:", sft_dir, smeta)
    log("Basismodell:", base)
    cfg_d = _json(os.path.join(base, "config.json"))
    cfg = ModelConfig.from_dict(cfg_d)
    rows, row_len, n_val = int(smeta["rows"]), int(smeta["row_len"]), int(smeta.get("val_rows", 0))
    seq = row_len - 1
    if seq > cfg.max_seq_len:
        raise SystemExit(f"Zeilenlänge {row_len} zu groß für max_seq_len {cfg.max_seq_len}")
    if seq > 512 and seq % 512:
        raise SystemExit(f"seq_len {seq} muss ein Vielfaches von 512 sein (Verlust in 512er-Stücken)")
    tok_path = tokenizer_path(base, sft_dir)
    tok = Tokenizer.load(tok_path)
    if tok.vocab_size > cfg.vocab_size:
        raise SystemExit(f"Tokenizer ({tok.vocab_size}) größer als das Modellvokabular ({cfg.vocab_size})")
    top = int(np.memmap(os.path.join(sft_dir, "rows.bin"), dtype=np.int32, mode="r").max())
    if top >= tok.vocab_size:
        raise SystemExit(f"SFT-Daten enthalten Token {top}, der Tokenizer kennt nur {tok.vocab_size}")

    prev_dir, prev = find_resume(cfg_d)
    gbs = int(train_json["global_batch_seqs"])
    total = int(epochs * (rows - n_val) * seq)
    if max_tokens > 0:
        total = min(total, int(max_tokens))
    if prev:  # Lernratenplan der früheren Sitzung beibehalten
        old_total, old_gbs = int(float(prev["train"]["total_tokens"])), int(prev["train"]["global_batch_seqs"])
        if (old_total, old_gbs) != (total, gbs):
            log(f"Hinweis: es gelten Token-Ziel/Batch der vorigen Sitzung ({old_total}, {old_gbs}) statt "
                f"({total}, {gbs})")
        total, gbs = old_total, old_gbs
    if gbs % ndev:
        raise SystemExit(f"global_batch_seqs {gbs} muss durch die Gerätezahl {ndev} teilbar sein")
    total_steps = max(1, math.ceil(total / (gbs * seq)))
    log(f"Ziel: {total / 1e6:.1f}M Token = {total / max(1, (rows - n_val) * seq):.2f} Epochen "
        f"({rows - n_val} Zeilen à {seq}), {total_steps} Schritte à {gbs} Zeilen")
    if prev and int(prev["step"]) >= total_steps:
        prev_model = os.path.join(os.path.dirname(prev_dir), "model")
        if os.path.isfile(os.path.join(prev_model, "params.npz")):
            log(f"SFT bereits abgeschlossen (Schritt {prev['step']}); das Modell liegt in der Ausgabe der vorigen "
                f"Sitzung: {prev_model}")
            write_status(True, int(prev["step"]), total_steps, 0)
            log("SFT-STATUS: fertig (schon in einer früheren Sitzung)")
            return 0
        log(f"Alle Schritte sind gemacht, aber {prev_model} fehlt - der Trainer schreibt das Modell jetzt")

    n_params = cfg.num_params()
    moments_name = str((train_json.get("extra") or {}).get("adam_moments_dtype", "")).lower()
    moments = "bf16" if moments_name in ("bfloat16", "bf16") else "fp32"
    dtype, params_only, periodic = checkpoint_plan(n_params, opt_per_param=4 if moments == "bf16" else 8)
    if dtype_arg != "auto":
        dtype = dtype_arg
    if params_only_arg != "auto":
        params_only = params_only_arg == "1"
    tj = dict(train_json)
    ex = dict(tj.get("extra") or {})
    tj["extra"] = ex
    tj["seq_len"], tj["global_batch_seqs"] = seq, gbs
    tj["warmup_steps"] = min(int(tj.get("warmup_steps", 100)), max(1, total_steps // 10))
    ex["ckpt_params_only"] = params_only
    ex["ckpt_dtype"] = dtype
    ex["model_every_session"] = True  # auch nach einem Zeitbudget-Stopp liegt ein Modell vor
    ex["ckpt_tmp_dir"] = os.path.join(TMP, "ckpt_tmp")
    if not periodic:
        tj["ckpt_every_s"] = 1e12
    log(f"Modell: {n_params / 1e9:.3f} Mrd. Parameter; Checkpoints: Gewichte {dtype}"
        f"{', ohne Optimiererzustand' if params_only else ' + Optimiererzustand'}"
        f"{'' if periodic else ', nur am Sitzungsende (Platz)'}")

    rec = tpu_plan.recommend(cfg, gbs, seq_len=seq, n_chips=ndev, moments=moments)["micro_batch_seqs"]
    micros = micro_steps(min(int(tj.get("micro_batch_seqs", 16)), rec or ndev), gbs, ndev)
    est = tpu_plan.estimate(cfg, micros[0], seq_len=seq, n_chips=ndev, global_batch_seqs=gbs, moments=moments)
    hours = total / est["tok_s"] / 3600
    log(f"Schätzung (kern.tpu_plan): Spitze {est['peak_gib']:.1f} GiB je Chip bei Mikro-Batch {micros[0]}; "
        f"Rechenzeit bei angenommener MFU 35 % {hours:.1f} h, bei 20 % {hours * 35 / 20:.1f} h; "
        f"Stufen bei Speichermangel: {micros}")

    samples = sample_ids(tok, questions)
    if samples and tok.vocab_size != cfg.vocab_size:
        log("Proben aus: Tokenizer und Modellvokabular verschieden groß (der Trainer könnte sie nicht dekodieren)")
        samples = []
    for i, (q, _) in enumerate(samples):
        log(f"Probe {i + 1}: {q}")

    if prev_dir:
        log("Fortsetzen von", prev_dir, "ab Schritt", prev["step"])
        os.makedirs(OUT, exist_ok=True)
        for f in ("run_config.json", "metrics.jsonl"):
            p = os.path.join(os.path.dirname(prev_dir), f)
            if os.path.exists(p):
                shutil.copyfile(p, os.path.join(OUT, f))
    os.makedirs(TMP, exist_ok=True)

    rc = 1
    for micro in micros:
        tj["micro_batch_seqs"] = micro
        tj["time_budget_s"] = budget - (time.time() - t_start)
        resume, local = prev_dir, local_checkpoint()
        if local and (prev is None or local[1] > int(prev["step"])):
            resume = local[0]  # nach einem Fehlversuch dort weiter
        cmd = [sys.executable, "-m", "kern.train", "--data", sft_dir, "--out", OUT, "--tokenizer", tok_path, "--sft",
               "--total-tokens", str(total), "--train-json", json.dumps(tj),
               "--prompts", json.dumps([ids for _, ids in samples])]
        cmd += ["--resume", resume] if resume else ["--init-from", base]
        log(f"Start mit micro_batch_seqs={micro}; TrainConfig: {json.dumps(tj)}")
        p = subprocess.Popen(cmd, env=env, stdout=subprocess.PIPE,
                             stderr=subprocess.STDOUT, encoding="utf-8", errors="replace", bufsize=1)
        oom = False
        for line in p.stdout:
            oom = oom or is_oom(line)
            log(line.rstrip())
        rc = p.wait()
        log("Rückgabecode", rc)
        if rc in (0, 3) or not oom:  # 3 = Verlust NaN/Inf: ein kleinerer Mikro-Batch hilft nicht
            break
        log("Speicher zu knapp - nächster Versuch mit halbem Mikro-Batch")

    local = local_checkpoint()
    step = local[1] if local else (int(prev["step"]) if prev else 0)
    model_npz = os.path.join(OUT, "model", "params.npz")
    # Der Trainer schreibt out/model auch nach einem Zeitbudget-Stopp (Gewichte aus dem Checkpoint),
    # fertig ist das SFT erst, wenn alle Schritte gemacht sind.
    done = rc == 0 and os.path.exists(model_npz) and step >= total_steps
    if os.path.isdir(OUT):
        shutil.copyfile(tok_path, os.path.join(OUT, "tokenizer.json"))
    if os.path.exists(model_npz):
        copy_license(base, os.path.join(OUT, "model"))
    if done:
        log("Fertiges Modell:", os.path.join(OUT, "model"), "-", dtype)
    if os.path.exists(model_npz):
        show_samples(os.path.join(OUT, "metrics.jsonl"), samples)
    write_status(done, step, total_steps, rc)
    if done:
        log(f"SFT-STATUS: fertig (Schritt {step}/{total_steps})")
    elif rc == 0:
        log(f"SFT-STATUS: offen (Schritt {step}/{total_steps}) - nächste Sitzung mit dieser Ausgabe als Quelle starten")
    else:
        log(f"SFT-STATUS: Fehler (Rückgabecode {rc}) bei Schritt {step}/{total_steps}")
    return rc


if not os.environ.get("KERN_JOB_NOMAIN"):  # Tests importieren nur die Funktionen
    sys.exit(main())
