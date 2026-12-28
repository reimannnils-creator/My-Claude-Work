# Kaggle-CPU-Job: SFT-Daten (Chat-Feintuning) für Kern bauen.
#
# Läuft nach dem Entpacken des eingebetteten Pakets (kaggle/build_kernel.py):
#     python kaggle/build_kernel.py kaggle/jobs/sft_job.py -o /tmp/k/sft.py
#     python kaggle/push.py kern-sft /tmp/k/sft.py --acc cpu --kernel-src <nutzer>/kern-tokenizer
# Benötigt Internet (Hugging Face) und eine angehängte Quelle mit tokenizer.json.
# Ist zusätzlich ein vortrainiertes Kern-Modell (config.json + tokenizer.json) angehängt,
# wird dessen Tokenizer genommen, die Vokabulargröße geprüft und die echte Parameterzahl
# in die Identitätsdaten eingesetzt (sonst bleibt der Platzhalter aus kern.identity).
# Ausgabe in /kaggle/working/sft/: rows.bin, mask.bin, rows.json, stats.json,
# samples.jsonl und eine Kopie von tokenizer.json.
import glob, json, os, shutil, sys, time

from kern.config import ModelConfig
from kern.identity import params_facts
from kern.sft_data import PLAN, build_sft, plan_shortfalls, scale_plan
from kern.tokenizer import Tokenizer

OUT = "/kaggle/working/sft" if os.path.isdir("/kaggle/working") else os.path.abspath("sft_out")
SCALE = 1.0          # Anteil des Standardplans, z. B. 0.02 für einen schnellen Probelauf
# Für lokale Probeläufe: KERN_SFT_SCALE=0.002 KERN_TOKENIZER=/pfad/tokenizer.json python sft.py
#                       (optional KERN_MODEL_CONFIG=/pfad/config.json, KERN_SFT_OUT=/pfad/ausgabe)
SCALE = float(os.environ.get("KERN_SFT_SCALE", SCALE))
OUT = os.environ.get("KERN_SFT_OUT", OUT)
ROW_LEN = 2049       # seq_len + 1
SEED = 0
FACTS = {}           # z. B. {"creator": "Erika Muster", "cutoff": "Mitte 2025"}; "params" wird sonst aus config.json gesetzt
MAX_FAILED_FRAC = 0.5  # fallen mehr Quellen aus, bricht der Job mit Fehler ab (statt fast leere Daten zu liefern)
MAX_SOURCE_LOSS = 0.04  # fehlt durch eine einzelne Quelle mehr als dieser Anteil am Plan, bricht der Job ab
MAX_TOTAL_LOSS = 0.05   # ebenso, wenn alle Ausfälle zusammen mehr ausmachen (KERN_SFT_ALLOW_MISSING=1: trotzdem)
_MODEL_KEYS = {"vocab_size", "d_model", "n_layers", "n_heads", "n_kv_heads", "ffn_dim"}


def find_model_config():
    """Sucht eine Kern-config.json (ModelConfig.to_dict) unter /kaggle/input."""
    hits = sorted(glob.glob("/kaggle/input/**/config.json", recursive=True))
    if os.environ.get("KERN_MODEL_CONFIG"):
        hits.insert(0, os.environ["KERN_MODEL_CONFIG"])
    for h in hits:
        try:
            with open(h, encoding="utf-8") as f:
                d = json.load(f)
        except (OSError, ValueError):
            continue
        if isinstance(d, dict) and _MODEL_KEYS <= set(d):
            return h, ModelConfig.from_dict(d)
    return None, None


def find_tokenizer(prefer_dir=None):
    """Sucht unter /kaggle/input nach einer tokenizer.json im Kern-Format
    (bevorzugt die neben der Modell-config.json)."""
    hits = sorted(glob.glob("/kaggle/input/**/tokenizer.json", recursive=True))
    if prefer_dir and os.path.exists(os.path.join(prefer_dir, "tokenizer.json")):
        hits.insert(0, os.path.join(prefer_dir, "tokenizer.json"))
    if os.environ.get("KERN_TOKENIZER"):
        hits.insert(0, os.environ["KERN_TOKENIZER"])
    for h in hits:
        try:
            tok = Tokenizer.load(h)
            return h, tok
        except Exception as e:  # z. B. ein fremdes HF-Format
            print(f"Überspringe {h}: {e}", flush=True)
    raise SystemExit("Keine tokenizer.json im eigenen Format (Paket kern) unter /kaggle/input gefunden "
                     "(Kernel-Ausgabe des Tokenizer-Jobs als Quelle anhängen).")


t0 = time.time()
cfg_path, cfg = find_model_config()
tok_path, tok = find_tokenizer(os.path.dirname(cfg_path) if cfg_path else None)
print(f"Tokenizer: {tok_path} (Vokabular {tok.vocab_size})", flush=True)
facts = dict(FACTS)
if cfg is not None:
    print(f"Modell: {cfg_path} ({cfg.num_params() / 1e6:.0f}M Parameter)", flush=True)
    if cfg.vocab_size != tok.vocab_size:
        raise SystemExit(f"Tokenizer ({tok.vocab_size}) und Modell ({cfg.vocab_size}) haben unterschiedliche "
                         "Vokabulargrößen – bitte den Tokenizer des Modells anhängen.")
    if not any(k in facts for k in ("params", "params_de", "params_en")):
        facts.update(params_facts(cfg.num_params()))
if not any(k in facts for k in ("params", "params_de", "params_en")):
    print("WARNUNG: Parameterzahl unbekannt – die Identitätsdaten von Aqua 2.0 nennen dann keine Parameterzahl. "
          "FACTS setzen oder das Modell (config.json) anhängen.", flush=True)
print(f"Fakten: {json.dumps(facts, ensure_ascii=False)}", flush=True)
plan = scale_plan(PLAN, SCALE) if SCALE != 1.0 else PLAN
workers = max(1, (os.cpu_count() or 2))
print(f"Plan ({workers} Prozesse): {json.dumps(plan, ensure_ascii=False)}", flush=True)
stats = build_sft(tok, OUT, plan, row_len=ROW_LEN, seed=SEED, facts=facts or None, workers=workers)
shutil.copy(tok_path, os.path.join(OUT, "tokenizer.json"))
print("\nQuelle                         Beispiele      Token   gelernt", flush=True)
for name, s in stats["sources"].items():
    print(f"{name:<28} {s['examples']:>10} {s['tokens'] / 1e6:>9.2f}M {s['masked_tokens'] / 1e6:>8.2f}M", flush=True)
print("Bereiche:", json.dumps(stats["by_area"]), flush=True)
if stats["errors"]:
    print("NICHT ERREICHBAR:", json.dumps(stats["errors"], ensure_ascii=False, indent=1), flush=True)
    if len(stats["errors"]) > MAX_FAILED_FRAC * len(plan):
        raise SystemExit(f"{len(stats['errors'])} von {len(plan)} Quellen fehlen – Internet im Kernel aktiviert? "
                         "Die Ausgabe ist unvollständig und sollte nicht für das Training genutzt werden.")
short, loss = plan_shortfalls(plan, stats)
if short:
    print("Unvollständig geladen:", ", ".join(f"{n} {got} von {want}" for n, (got, want) in short.items()), flush=True)
    if (max(loss.values()) > MAX_SOURCE_LOSS or sum(loss.values()) > MAX_TOTAL_LOSS) \
            and not os.environ.get("KERN_SFT_ALLOW_MISSING"):
        raise SystemExit(f"Es fehlen {sum(loss.values()):.0%} der geplanten Gespräche – Job erneut starten "
                         "(Ausfall bei Hugging Face?) oder mit KERN_SFT_ALLOW_MISSING=1 bewusst übernehmen.")
print(f"Fertig in {time.time() - t0:.0f}s -> {OUT}", flush=True)
sys.stdout.flush()
