# Kaggle-CPU-Job (Internet an): Startmodell von Aqua 2.0 aus Teilen eines offenen Qwen3-Modells.
#
# Ablauf:
#   1. Texte: je DE/EN/Code einige hundert kB aus den .bin-Shards der Datenkernel dekodieren (unser Tokenizer).
#      Kalibrierung vom Anfang der Domäne; Messtexte aus dem Ende, das der Heil-Lauf als Validierung zurückhält
#      (nie trainiert). Fehlen Daten: DE/Code aus dem Repo (beim Bauen eingebettet), EN aus der Spender-Lizenz.
#   2. python -m kern.donor: Spender (Standard Qwen/Qwen3-4B-Base, Apache-2.0) nach /kaggle/tmp laden, KEEP
#      Schichten behalten (Standard 32; SELECT=block: der zusammenhängende Block mit dem kleinsten Winkelabstand
#      fällt weg), Embeddings/LM-Kopf per OMP auf unser Vokabular übertragen (Hilfsraum: unser eigenes
#      vortrainiertes Modell mit demselben Tokenizer, kern-pretrain-2) - Ergebnis zuerst in float32 nach /kaggle/tmp.
#   3. Ausgabe /kaggle/working/out/model: params.npz in PARAMS_DTYPE (Standard bfloat16: halbe Größe, der
#      JAX-Trainer, PyTorch und der Export lesen es als float32; die Schichten des Spenders sind ohnehin bf16),
#      config.json, tokenizer.json, donor_report.json, DONOR_LICENSE und NOTICE (Lizenzangaben gehen mit).
#   4. Messung auf der CPU (kern.quick_eval, je Modell ein eigener Prozess): bits/Byte je Domäne und
#      Greedy-Proben für das Ergebnis und (REFERENCE=1) für den unveränderten Spender -> out/init_eval.json.
#      Qualitätsschranke (quality_gate, "qualitaet" in init_eval.json): Messung des Ergebnisses fehlgeschlagen,
#      ohne Werte oder ein bpb nicht endlich -> FEHLER und Rückgabecode 6 (die Ausgabe bleibt erhalten);
#      mittleres bpb über dem 2-Fachen des Spenders -> deutliche WARNUNG.
#
# Eingaben (Kernel-Quellen): kern-pretrain-2 (**/out/model), kern-data-* (**/data/manifest.json + *.bin).
# Platz: Download (~8 GB) und das float32-Zwischenergebnis (~14 GB) liegen in /kaggle/tmp; in /kaggle/working
# (höchstens 20 GB) nur das Modell (bf16, 32 Schichten ~7 GB), Messwerte und job.log.
# Lokale Probeläufe (tests/test_heal_chain.py): die /kaggle-Pfade im gebauten Skript werden umgebogen,
# KERN_JOB_NOMAIN=1 lädt nur die Funktionen.
import glob, json, os, resource, shutil, subprocess, sys, time, zipfile
import builtins as _bi

INPUT, WORK, TMP = "/kaggle/input", "/kaggle/working", "/kaggle/tmp"
OUT = os.path.join(WORK, "out")
# Paketverzeichnis: im gebauten Skript setzt build_kernel.py _SRC, sonst (Tests) die Wurzel dieses Repos
SRC = globals().get("_SRC") or os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if SRC not in sys.path:
    sys.path.insert(0, SRC)

# Texte je Sprache: Domänen der Datenkernel (wie in der Vortrainings-Mischung), Budget gleichmäßig verteilt
GROUPS = {"DE": ("de_hq", "de_web"), "EN": ("en",), "Code": ("code",)}
# Der Heil-Lauf (MixtureLoader in kern/data.py, seq_len 2048) hält die letzten 64 Fenster jeder Domäne zurück
HEAL_SEQ, HOLDOUT_WINDOWS = 2048, 64
PIECE_CHARS = 3000  # Kalibrierstücke, abwechselnd DE/EN/Code: das Token-Budget trifft alle Sprachen gleich
LICENSE_FILES = ("DONOR_LICENSE", "donor_report.json", "NOTICE")

_LOGF = None
_orig_print = _bi.print


def print(*a, **k):  # noqa: A001 - Ausgabe zusätzlich in job.log (wie in pretrain_tpu_job.py)
    k2 = {kk: v for kk, v in k.items() if kk not in ("file", "flush")}
    _orig_print(*a, **k)
    if _LOGF is not None:
        try:
            _orig_print(*a, file=_LOGF, **k2)
        except Exception:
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


def _gb(n_bytes: float) -> str:
    return f"{n_bytes / 1e9:.1f} GB"


def _maxrss_gb(who=resource.RUSAGE_SELF) -> float:
    return resource.getrusage(who).ru_maxrss * 1024 / 1e9  # Linux: KiB


# ---------------------------------------------------------------------------- Eingaben
def find_data():
    """(Domäne -> [Shard-Pfade], [tokenizer.json]) aus allen Datenkerneln, in der Reihenfolge des Heil-Jobs
    (Manifeste sortiert, Shards wie im Manifest)."""
    doms, toks = {}, []
    for man in sorted(glob.glob(os.path.join(INPUT, "**", "data", "manifest.json"), recursive=True)):
        d = os.path.dirname(man)
        for s in (_json(man) or {}).get("shards", []):
            p = os.path.join(d, s["file"])
            if os.path.exists(p):
                doms.setdefault(s["domain"], []).append(p)
        if os.path.exists(os.path.join(d, "tokenizer.json")):
            toks.append(os.path.join(d, "tokenizer.json"))
    return doms, toks


def same_tokenizer(a, b) -> bool:
    return a.token_strings() == b.token_strings() and a.pattern == b.pattern


def find_helper(pattern: str, tok):
    """Ordner eines eigenen Modells mit unserem Tokenizer (config.json, params.npz, tokenizer.json) als
    OMP-Hilfsraum. Bei mehreren gewinnt das größte (meist das am längsten trainierte)."""
    from kern.tokenizer import Tokenizer
    cands = []
    for d in sorted(glob.glob(input_pattern(pattern), recursive=True)):
        if not all(os.path.exists(os.path.join(d, f)) for f in ("config.json", "params.npz", "tokenizer.json")):
            continue
        if not same_tokenizer(Tokenizer.load(os.path.join(d, "tokenizer.json")), tok):
            print("Übergehe Hilfsmodell mit anderem Tokenizer:", d, flush=True)
            continue
        cands.append((os.path.getsize(os.path.join(d, "params.npz")), d))
    if not cands:
        return None
    cands.sort()
    if len(cands) > 1:
        print(f"Mehrere Hilfsmodelle {[d for _, d in cands]} - nehme das größte: {cands[-1][1]}", flush=True)
    return cands[-1][1]


# ---------------------------------------------------------------------------- Texte
def holdout_start(n_tokens: int, seq_len: int = HEAL_SEQ, windows: int = HOLDOUT_WINDOWS) -> int:
    """Erstes Token des Bereichs, den der MixtureLoader (kern/data.py) am Ende des letzten Shards einer Domäne
    für die Validierung zurückhält (die letzten `windows` Fenster und der ungenutzte Rest)."""
    n_win = (int(n_tokens) - 1) // seq_len
    return max(0, (n_win - windows) * seq_len)


def read_docs(path: str, start: int, stop: int, tok, max_bytes: int) -> str:
    """Ganze Dokumente (Trenner <|endoftext|>) aus den Token [start, stop) eines Shards, dekodiert und mit
    Leerzeile verbunden, zusammen höchstens max_bytes UTF-8-Bytes (das letzte an einer Zeilengrenze gekürzt).
    Ein am Anfang angeschnittenes Dokument fällt weg."""
    import numpy as np
    mm = np.memmap(path, dtype=np.uint16, mode="r")
    stop = min(int(stop), mm.size)
    start = max(0, min(int(start), stop))
    ids = np.asarray(mm[start:min(stop, start + 4 * max_bytes + 4096)], dtype=np.int64)  # >= 1 Byte je Token
    eot = tok.eot_id
    cuts = np.flatnonzero(ids == eot)
    docs = np.split(ids, cuts)
    docs = [d[1:] if len(d) and d[0] == eot else d for d in docs]  # Trenner selbst weglassen
    if start > 0 and int(mm[start - 1]) != eot and len(docs) > 1:
        docs = docs[1:]
    out, n = [], 0
    for d in docs:
        if not len(d):
            continue
        t = tok.decode(d.tolist()).strip()
        if not t:
            continue
        b = len(t.encode("utf-8"))
        if n + b > max_bytes:
            rest = t.encode("utf-8")[:max(0, max_bytes - n)].decode("utf-8", errors="ignore")
            cut = rest.rfind("\n")
            rest = rest[:cut] if cut > len(rest) // 2 else rest
            if rest.strip():
                out.append(rest.rstrip())
            break
        out.append(t)
        n += b + 2
    return "\n\n".join(out)


def domain_texts(shards, tok, calib_bytes: int, eval_bytes: int):
    """(Kalibriertext vom Anfang, Messtext aus dem zurückgehaltenen Ende) einer Domäne."""
    import numpy as np
    last = shards[-1]
    n_last = np.memmap(last, dtype=np.uint16, mode="r").size
    h0 = holdout_start(n_last)
    ev = read_docs(last, h0, n_last, tok, eval_bytes)
    first = shards[0]
    stop = h0 if first == last else np.memmap(first, dtype=np.uint16, mode="r").size
    if stop <= 0:  # winzige Domäne (Tests): alles liegt im zurückgehaltenen Bereich
        stop = n_last
    cal = read_docs(first, 0, stop, tok, calib_bytes)
    return cal, ev


def collect_texts(doms, tok, calib_kb: float, eval_kb: float, fallback: dict, donor_license: str = ""):
    """Je Gruppe (DE/EN/Code): Kalibrier- und Messtext plus Herkunft. Fehlen Domänen: Rückfalltexte (DE/Code
    aus dem Repo, EN aus der Lizenz des Spenders), je zur Hälfte für Kalibrierung und Messung."""
    calib, evals, src = {}, {}, {}
    for g, names in GROUPS.items():
        present = [d for d in names if doms.get(d)]
        cal, ev = [], []
        if present:
            for d in present:
                c, e = domain_texts(doms[d], tok, int(calib_kb * 1000 / len(present)),
                                    int(eval_kb * 1000 / len(present)))
                cal.append(c)
                ev.append(e)
            src[g] = present
        else:
            text = fallback.get(g) or (donor_license if g == "EN" else "")
            if not text.strip():
                print(f"WARNUNG: keine Texte für {g} (weder Daten noch Rückfall)", flush=True)
                continue
            cut = len(text) // 2
            nl = text.rfind("\n", 0, cut)
            cut = nl if nl > cut // 2 else cut
            budget_e = int(eval_kb * 1000)
            cal.append(text[:cut])
            ev.append(text[cut:][:budget_e])
            src[g] = ["Rückfall: " + ("Lizenz des Spenders" if g == "EN" and not fallback.get(g) else "Repo")]
            print(f"WARNUNG: keine {g}-Domäne {names} in den Datenkerneln - nehme {src[g][0]}", flush=True)
        calib[g] = "\n\n".join(x for x in cal if x)
        evals[g] = "\n\n".join(x for x in ev if x)
    return calib, evals, src


def write_calib(calib: dict, dst_dir: str, piece_chars: int = PIECE_CHARS):
    """Kalibriertexte als Stücke abwechselnd je Gruppe (0000_DE.txt, 0001_EN.txt, ...): kern.donor liest die
    Dateien der Reihe nach bis zum Token-Budget, so bekommt jede Sprache gleich viel davon."""
    from kern.donor import text_segments
    os.makedirs(dst_dir, exist_ok=True)
    pieces = {g: [s for s in text_segments(t, piece_chars) if s.strip()] for g, t in calib.items()}
    files, i = [], 0
    while any(pieces.values()):
        for g in calib:
            if pieces[g]:
                p = os.path.join(dst_dir, f"{i:04d}_{g}.txt")
                with open(p, "w", encoding="utf-8", newline="") as f:
                    f.write(pieces[g].pop(0))
                files.append(p)
                i += 1
    return files


# ---------------------------------------------------------------------------- Gewichte umwandeln
def npz_entries(path: str):
    """{Name: (Datenbeginn, Form, Datentyp, fortran_order)} der unkomprimierten Einträge einer .npz."""
    import struct
    import numpy as np
    out = {}
    with zipfile.ZipFile(path) as zf, open(path, "rb") as fh:
        for info in zf.infolist():
            if not info.filename.endswith(".npy"):
                continue
            if info.compress_type != zipfile.ZIP_STORED:
                raise ValueError(f"{path}: komprimierter Eintrag {info.filename} (erwartet np.savez)")
            fh.seek(info.header_offset)
            local = fh.read(30)
            n_name, n_extra = struct.unpack("<HH", local[26:30])
            fh.seek(info.header_offset + 30 + n_name + n_extra)
            version = np.lib.format.read_magic(fh)
            if version == (1, 0):
                shape, fortran, dtype = np.lib.format.read_array_header_1_0(fh)
            else:
                shape, fortran, dtype = np.lib.format.read_array_header_2_0(fh)
            out[info.filename[:-4]] = (fh.tell(), tuple(shape), dtype, bool(fortran))
    return out


def convert_params(src: str, dst: str, dtype: str = "bfloat16", chunk: int = 1 << 25) -> dict:
    """params.npz (float32, unkomprimiert) -> dst; mit dtype "bfloat16" werden die float32-Arrays zur
    nächsten geraden bf16-Zahl gerundet (gespeichert wie die bf16-Checkpoints des Trainers, '|V2').
    Stückweise: im RAM liegt nie mehr als `chunk` Werte. Gibt {Name: Datentyp} zurück."""
    import numpy as np
    from kern.safetensors_io import _bf16_bits
    if dtype not in ("bfloat16", "float32"):
        raise ValueError(f"PARAMS_DTYPE {dtype!r}: erlaubt sind bfloat16 und float32")
    v2 = np.dtype("V2")
    tmp = dst + ".part"
    kinds = {}
    with zipfile.ZipFile(tmp, "w", compression=zipfile.ZIP_STORED, allowZip64=True) as zf:
        for name, (off, shape, dt, fortran) in npz_entries(src).items():
            n = int(np.prod(shape, dtype=np.int64))
            raw = np.memmap(src, dtype=dt, mode="r", offset=off, shape=(n,)) if n else np.zeros(0, dt)
            to_bf16 = dtype == "bfloat16" and dt == np.float32
            out_dt = v2 if to_bf16 else dt
            with zf.open(name + ".npy", mode="w", force_zip64=True) as f:
                np.lib.format.write_array_header_1_0(f, {"descr": np.lib.format.dtype_to_descr(out_dt),
                                                         "fortran_order": fortran, "shape": shape})
                for s in range(0, n, chunk):
                    part = np.asarray(raw[s:s + chunk])
                    f.write((_bf16_bits(part) if to_bf16 else part).tobytes())
            kinds[name] = "bfloat16" if to_bf16 else str(dt)
            del raw
    os.replace(tmp, dst)
    return kinds


# ---------------------------------------------------------------------------- Messung (eigener Prozess)
def run_eval(kind: str, texts: dict, prompts, n_new: int, **paths) -> dict:
    """Messung (python -m kern.quick_eval) in einem eigenen Prozess: ein Absturz oder Speichermangel dort lässt
    das schon gespeicherte Modell unberührt, und der Speicher ist danach wieder frei."""
    os.makedirs(os.path.join(TMP, "eval"), exist_ok=True)
    spec = dict(paths, kind=kind, texts=texts, prompts=list(prompts), n_new=n_new,
                out=os.path.join(TMP, "eval", f"{kind}.json"))
    sp = os.path.join(TMP, "eval", f"{kind}_spec.json")
    with open(sp, "w", encoding="utf-8") as f:
        json.dump(spec, f, ensure_ascii=False)
    if os.path.exists(spec["out"]):
        os.remove(spec["out"])
    t = time.time()
    rc = stream([sys.executable, "-m", "kern.quick_eval", "--spec", sp], dict(os.environ, PYTHONPATH=SRC))
    res = _json(spec["out"])
    if rc != 0 or res is None:
        print(f"WARNUNG: Messung '{kind}' fehlgeschlagen (Rückgabecode {rc}) - Modell bleibt gültig", flush=True)
        return {"kind": kind, "fehler": f"Rückgabecode {rc}"}
    res["gesamt_s"] = round(time.time() - t, 1)
    return res


def stream(cmd, env) -> int:
    """Befehl ausführen, Ausgabe zeilenweise ins Log."""
    p = subprocess.Popen(cmd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding="utf-8",
                         errors="replace", bufsize=1)
    for line in p.stdout:
        print(line.rstrip(), flush=True)
    return p.wait()


QUALITY_RATIO = 2.0  # mittleres bpb des Startmodells über dem 2-Fachen des unveränderten Spenders: deutliche Warnung


def quality_gate(results: dict, ratio: float = QUALITY_RATIO) -> dict:
    """Schranke für das Startmodell. "fehler": Messung fehlgeschlagen, keine Messwerte oder ein bpb nicht endlich
    bzw. nicht positiv (Gewichte kaputt?); "warnung": mittleres bpb über `ratio` x dem des Spenders (auf denselben
    Gruppen); sonst "ok". Gruppen ohne Token (leerer Messtext) zählen nicht."""
    import math
    fehler, warnungen = [], []
    erg = results.get("ergebnis") or {}

    def finite(r: dict, who: str, report: bool) -> dict:
        out = {}
        for g, v in sorted((r.get("bpb") or {}).items()):
            v = v if isinstance(v, dict) else {}
            if v.get("token") == 0:
                continue
            x = v.get("bpb")
            if isinstance(x, (int, float)) and math.isfinite(x) and x > 0:
                out[g] = float(x)
            elif report:
                fehler.append(f"bpb {g} des {who} ist {x!r} (nicht endlich oder nicht positiv) - Gewichte kaputt?")
        return out

    if erg.get("fehler"):
        fehler.append(f"Messung des Startmodells fehlgeschlagen ({erg['fehler']}) - das Modell ist ungeprüft")
    vals = finite(erg, "Startmodells", True)
    if not erg.get("fehler") and not vals and not fehler:
        fehler.append("keine bits/Byte für das Startmodell gemessen")
    ref = finite(results.get("original") or {}, "Spenders", False)
    common = sorted(set(vals) & set(ref))
    out = {"mittel_bpb": round(sum(vals.values()) / len(vals), 4) if vals else None,
           "mittel_bpb_original": None, "verhaeltnis": None, "grenze_verhaeltnis": ratio}
    if common and not fehler:
        m, m0 = (sum(d[g] for g in common) / len(common) for d in (vals, ref))
        out.update(mittel_bpb_original=round(m0, 4), verhaeltnis=round(m / m0, 3), gruppen=common)
        if m > ratio * m0:
            warnungen.append(f"mittleres bpb {m:.3f} liegt über dem {ratio:g}-Fachen des unveränderten Spenders "
                             f"({m0:.3f}) - Transplantation/Schichtauswahl prüfen, bevor das Heilen startet")
    out.update(status="fehler" if fehler else ("warnung" if warnungen else "ok"), fehler=fehler,
               warnungen=warnungen)
    return out


def bpb_table(results: dict) -> str:
    rows = [f"  {'':10s} " + "  ".join(f"{g:>6s}" for g in GROUPS) + "  Mittel"]
    for name, r in results.items():
        b = r.get("bpb") or {}
        vals = [b[g]["bpb"] for g in GROUPS if g in b]
        cells = "  ".join(f"{b[g]['bpb']:6.3f}" if g in b else "     -" for g in GROUPS)
        rows.append(f"  {name:10s} {cells}  {sum(vals) / len(vals) if vals else float('nan'):6.3f}")
    return "\n".join(rows)


# ---------------------------------------------------------------------------- Ablauf
def main() -> int:
    global _LOGF
    t_start = time.time()
    os.makedirs(WORK, exist_ok=True)
    _LOGF = open(os.path.join(WORK, "job.log"), "a", buffering=1, encoding="utf-8")

    repo = "{{REPO}}"
    keep, select, method = "{{KEEP}}", "{{SELECT}}", "{{METHOD}}"
    max_seq_len, params_dtype = int("{{MAX_SEQ_LEN}}"), "{{PARAMS_DTYPE}}"
    helper_pattern = r"{{HELPER}}"
    calib_kb, calib_max_tokens, eval_kb = float("{{CALIB_KB}}"), int("{{CALIB_MAX_TOKENS}}"), float("{{EVAL_KB}}")
    omp_k, omp_cand, omp_gram_gb = int("{{OMP_K}}"), int("{{OMP_CANDIDATES}}"), float("{{OMP_GRAM_GB}}")
    download, reference = "{{DOWNLOAD}}" == "1", "{{REFERENCE}}" == "1"
    prompts = json.loads(r'''{{PROMPTS}}''')
    n_new = int("{{SAMPLE_TOKENS}}")
    fallback = json.loads(r'''{{FALLBACK}}''')

    import numpy as np  # noqa: F401 - früh: fehlende Pakete sofort sehen
    from kern import donor as dn
    from kern.config import save_json
    from kern.tokenizer import Tokenizer

    times = {}
    print(f"Spender {repo}: behalte {keep} Schichten ({select}), Vokabular per {method}, max_seq_len {max_seq_len}, "
          f"Gewichte {params_dtype}", flush=True)
    for p in (WORK, TMP):
        os.makedirs(p, exist_ok=True)
        print(f"Platz {p}: {_gb(shutil.disk_usage(p).free)} frei", flush=True)

    # 1) Tokenizer, Hilfsmodell, Texte
    doms, data_toks = find_data()
    print("Domänen:", {k: len(v) for k, v in sorted(doms.items())}, flush=True)
    tok_path = data_toks[0] if data_toks else None
    helper = None
    if method == "omp" or not tok_path:
        hits = [d for d in sorted(glob.glob(input_pattern(helper_pattern), recursive=True))
                if os.path.exists(os.path.join(d, "tokenizer.json"))]
        if not tok_path and hits:
            tok_path = os.path.join(hits[0], "tokenizer.json")
    if not tok_path:
        print("FEHLER: kein Tokenizer (weder Datenkernel noch Hilfsmodell angehängt)", flush=True)
        return 2
    tok = Tokenizer.load(tok_path)
    for other in data_toks[1:]:
        if not same_tokenizer(Tokenizer.load(other), tok):
            print(f"FEHLER: Datenkernel mit verschiedenen Tokenizern: {tok_path} / {other}", flush=True)
            return 2
    print(f"Tokenizer: {tok_path} ({tok.vocab_size} Token)", flush=True)
    if method == "omp":
        helper = find_helper(helper_pattern, tok)
        if helper is None:
            print(f"FEHLER: kein Hilfsmodell mit unserem Tokenizer unter {helper_pattern} (Kernel kern-pretrain-2 "
                  f"als Quelle anhängen) - für OMP nötig", flush=True)
            return 2
        print("Hilfsmodell für OMP:", helper, flush=True)

    dl_dir = os.path.join(TMP, "donor", repo.replace("/", "--"))
    donor_license = ""
    if not all(doms.get(d) for d in GROUPS["EN"]):  # Rückfall für EN: Lizenztext des Spenders
        try:
            if download and not os.path.exists(os.path.join(dl_dir, "LICENSE")):
                dn.download_hf(repo, dl_dir, files=["LICENSE"])
            with open(os.path.join(dl_dir, "LICENSE"), encoding="utf-8") as f:
                donor_license = f.read()
        except Exception as e:
            print(f"Lizenz des Spenders nicht ladbar ({e})", flush=True)
    t = time.time()
    calib, evals, sources = collect_texts(doms, tok, calib_kb, eval_kb, fallback, donor_license)
    calib_dir = os.path.join(TMP, "calib")
    shutil.rmtree(calib_dir, ignore_errors=True)
    calib_files = write_calib(calib, calib_dir)
    times["texte"] = time.time() - t
    for g in GROUPS:
        if g in calib:
            print(f"Texte {g}: Kalibrierung {len(calib[g].encode()) / 1e3:.0f} kB, Messung "
                  f"{len(evals[g].encode()) / 1e3:.1f} kB aus {sources[g]}", flush=True)
    if not calib_files:
        print("FEHLER: keine Kalibriertexte", flush=True)
        return 2

    # 2) Spender-Werkzeug (eigener Prozess; Ergebnis in float32 nach /kaggle/tmp)
    raw_dir = os.path.join(TMP, "donor_out")
    shutil.rmtree(raw_dir, ignore_errors=True)
    cmd = [sys.executable, "-m", "kern.donor", "--repo", repo, "--download", dl_dir, "--keep", keep,
           "--select", select, "--method", method, "--max-seq-len", str(max_seq_len), "--tokenizer", tok_path,
           "--calib-max-tokens", str(calib_max_tokens), "--out", raw_dir, "--calib-texts", *calib_files]
    if method == "omp":
        cmd += ["--omp-helper", helper, "--omp-k", str(omp_k), "--omp-candidates", str(omp_cand),
                "--omp-gram-gb", str(omp_gram_gb)]
    if not download:
        cmd.append("--no-download")
    print("Start:", " ".join(cmd[:cmd.index("--calib-texts") + 1]), f"<{len(calib_files)} Dateien>",
          " ".join(cmd[cmd.index("--calib-texts") + 1 + len(calib_files):]), flush=True)
    t = time.time()
    rc = stream(cmd, dict(os.environ, PYTHONPATH=SRC, PYTHONIOENCODING="utf-8"))
    times["spender_werkzeug"] = time.time() - t
    rss_donor = _maxrss_gb(resource.RUSAGE_CHILDREN)
    report = _json(os.path.join(raw_dir, "donor_report.json"))
    if rc != 0 or report is None or not os.path.exists(os.path.join(raw_dir, "params.npz")):
        print(f"FEHLER: kern.donor endete mit Rückgabecode {rc}", flush=True)
        return 3
    print(f"Spender-Werkzeug fertig in {times['spender_werkzeug']:.0f} s (Spitze {rss_donor:.1f} GB RAM); "
          f"behalten {report['schichten_behalten']}, entfernt {report['schichten_entfernt']}", flush=True)
    for w in report.get("warnungen") or []:
        print("WARNUNG (Spender):", w, flush=True)

    # 3) Ausgabe: Modellordner in /kaggle/working
    t = time.time()
    mdir = os.path.join(OUT, "model")
    shutil.rmtree(mdir, ignore_errors=True)
    os.makedirs(mdir)
    kinds = convert_params(os.path.join(raw_dir, "params.npz"), os.path.join(mdir, "params.npz"), params_dtype)
    for f in ("config.json", "tokenizer.json", "donor_report.json", "DONOR_LICENSE"):
        if os.path.exists(os.path.join(raw_dir, f)):
            shutil.copyfile(os.path.join(raw_dir, f), os.path.join(mdir, f))
    try:
        from kern.export import donor_notice
        # Modellordner: die Lizenz liegt als DONOR_LICENSE bei; das Startmodell ist noch nicht weitertrainiert
        notice = donor_notice(report, with_license=os.path.exists(os.path.join(mdir, "DONOR_LICENSE")),
                              license_name="DONOR_LICENSE", trained=False)
        with open(os.path.join(mdir, "NOTICE"), "w", encoding="utf-8") as f:
            f.write(notice.strip() + "\n")
    except Exception as e:
        print(f"WARNUNG: NOTICE nicht geschrieben ({e})", flush=True)
    if not os.path.exists(os.path.join(mdir, "DONOR_LICENSE")):
        print("WARNUNG: DONOR_LICENSE fehlt - die Lizenz des Spenders muss mit dem Modell weitergegeben werden",
              flush=True)
    times["umwandeln"] = time.time() - t
    from kern.weights import open_weights, read_config  # prüft Vollständigkeit und Formen gegen config.json
    cfg = read_config(mdir)
    open_weights(mdir, cfg)
    size = os.path.getsize(os.path.join(mdir, "params.npz"))
    print(f"Modell: {mdir} - {cfg.n_layers} Schichten, {cfg.num_params() / 1e9:.3f} Mrd. Parameter, params.npz "
          f"{_gb(size)} ({sorted(set(kinds.values()))}); {sorted(os.listdir(mdir))}", flush=True)
    shutil.rmtree(raw_dir, ignore_errors=True)  # float32-Zwischenstand (/kaggle/tmp) wird nicht mehr gebraucht

    # 4) Messung
    results = {}
    t = time.time()
    results["ergebnis"] = run_eval("ergebnis", evals, prompts, n_new, model_dir=mdir,
                                   tokenizer=os.path.join(mdir, "tokenizer.json"))
    if reference:
        results["original"] = run_eval("original", evals, prompts, n_new, donor_dir=dl_dir)
    times["messung"] = time.time() - t
    times["gesamt"] = time.time() - t_start
    print("Bits pro Byte (kleiner = besser; Messtexte aus dem zurückgehaltenen Ende der Domänen):", flush=True)
    print(bpb_table({k: v for k, v in results.items() if "bpb" in v}), flush=True)
    for p in prompts:
        for name, r in results.items():
            if p in (r.get("proben") or {}):
                print(f"  Probe {name:8s} {p!r} -> {r['proben'][p]!r}", flush=True)
    summary = {
        "spender": repo, "auswahl": select, "methode": method, "behalten": report["schichten_behalten"],
        "entfernt": report["schichten_entfernt"], "max_seq_len": cfg.max_seq_len, "parameter": cfg.num_params(),
        "params_dtype": params_dtype, "params_npz_bytes": size, "hilfsmodell": helper,
        "transplantation": {k: report["transplantation"].get(k) for k in
                            ("verfahren", "exakt", "anteil_exakt", "omp", "gemittelt", "rueckfall_bytes",
                             "rueckfall_mittel") if k in (report.get("transplantation") or {})},
        "texte": {g: {"quellen": sources.get(g), "kalibrierung_bytes": len(calib.get(g, "").encode()),
                      "messung_bytes": len(evals.get(g, "").encode())} for g in GROUPS},
        "kalibrier_token": (report.get("kalibrierung") or {}).get("token"),
        "messung": results, "sekunden": {k: round(v, 1) for k, v in times.items()},
        "speicher_gb": {"spender_werkzeug_und_messung": round(_maxrss_gb(resource.RUSAGE_CHILDREN), 2),
                        "spender_werkzeug": round(rss_donor, 2), "job": round(_maxrss_gb(), 2)},
        "spender_bericht_sekunden": report.get("sekunden"),
    }
    # Qualitätsschranke: ein kaputtes oder ungeprüftes Startmodell darf nicht als fertig gelten (das Heilen
    # bräche sonst erst nach Laden, Kompilieren und den ersten Schritten ab). Die Ausgabe bleibt in jedem Fall.
    gate = quality_gate(results)
    summary["qualitaet"] = gate
    save_json(summary, os.path.join(OUT, "init_eval.json"))
    print(f"Fertig in {times['gesamt']:.0f} s: {mdir} (Messwerte in out/init_eval.json)", flush=True)
    for w in gate["warnungen"]:
        print(f"WARNUNG (Qualität): {w}", flush=True)
    if gate["status"] == "fehler":
        for e in gate["fehler"]:
            print(f"FEHLER (Qualität): {e}", flush=True)
        print("INIT-STATUS: fehler - Startmodell nicht freigegeben (Ausgabe bleibt zum Nachsehen erhalten)", flush=True)
        return 6
    print("INIT-STATUS: fertig" + (" (mit Warnung)" if gate["warnungen"] else ""), flush=True)
    return 0


if not os.environ.get("KERN_JOB_NOMAIN"):  # Tests importieren nur die Funktionen
    sys.exit(main())
