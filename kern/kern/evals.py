"""Benchmark-Auswertung für das PyTorch-Kern-Modell (`kern.model_torch.load_model`).

Ziel ist ehrliches Berichten: jede Zahl kommt mit Stichprobengröße, Standardfehler,
Zufallsniveau, Shot-Zahl und Datenquelle. Veröffentlichte Referenzwerte anderer
Modelle werden nur zur Einordnung gezeigt und als solche gekennzeichnet.

Aufgaben
--------
Multiple-Choice (Log-Likelihood jeder Antwort-Fortsetzung gegeben den Kontext, gebatcht):
  hellaswag, arc_easy, arc_challenge, piqa, mmlu (Buchstaben-Prompt, 0- bis k-shot aus dem
  dev-Split), hellaswag_de, arc_de (ARC-Challenge, deutsch), arc_easy_de, mmlu_de.
  Kennzahlen: ``acc`` (höchste Summe der Log-Wahrscheinlichkeiten) und ``acc_norm``
  (Log-Wahrscheinlichkeit geteilt durch die UTF-8-Byte-Länge der Fortsetzung).
Generierung (greedy, also deterministisch):
  gsm8k (letzte Zahl bzw. ``#### Zahl`` muss exakt stimmen), humaneval (pass@1: Programm
  plus Tests laufen in einem Unterprozess mit Zeit- und Ressourcengrenzen).
Sprachmodellierung:
  bits-per-byte und Perplexität auf eigenen, zurückgehaltenen Textdateien (``--texts``).

Datenquellen (alle ungesperrt, geprüft über die HF-API)
--------------------------------------------------------
  hellaswag      Rowan/hellaswag            data/validation-*.parquet (Few-Shot: train)
  arc_*          allenai/ai2_arc            ARC-{Easy,Challenge}/test-*.parquet (Few-Shot: train)
  piqa           ybisk/piqa                 refs/convert/parquet: plain_text/validation (Few-Shot: train)
  mmlu           cais/mmlu                  all/test-*.parquet (Few-Shot: all/dev)
  hellaswag_de   Boldt/hellaswag_de         data/validation-*.parquet (Übersetzung mit Tower+ 72B)
  arc_de         Boldt/arc_de               arc_de/test-*.parquet (ARC-Challenge), arc_easy_de/test-*.parquet
  mmlu_de        openai/MMMLU               refs/convert/parquet: DE_DE/test (von Menschen übersetzt);
                                            Few-Shot: Eurolingua/mmlux (früher openGPT-X/mmlux)
                                            hendrycks_<fach>_DE_dev.jsonl
  gsm8k          openai/gsm8k               main/test-*.parquet (Few-Shot: main/train)
  humaneval      openai/openai_humaneval    openai_humaneval/test-*.parquet

Prompt-Formate
--------------
* Ohne ``--chat`` (Basismodell): reine Textfortsetzung; vor den Kontext wird ``<|endoftext|>``
  gesetzt (= Dokumentanfang wie im Vortraining).
* Mit ``--chat`` (Chat-Modell): ChatML über ``Tokenizer.render_chat``. Das betrifft MMLU
  (Antwortbuchstabe = Assistenten-Antwort), GSM8K und HumanEval. Lückentext-Aufgaben
  (hellaswag, arc, piqa) werden immer als reine Fortsetzung bewertet.
* HellaSwag: Standard-Vorverarbeitung (wie lm-evaluation-harness). Für die deutsche Fassung
  wird ``ctx_b`` nur am Anfang großgeschrieben (``str.capitalize`` würde Substantive klein machen).
* Mit ``--limit N`` wird eine reproduzierbare Zufallsstichprobe (``--seed``) ausgewertet,
  mit ``--sample first`` die ersten N Beispiele.

Aufruf
------
  python -m kern.evals --model PFAD/ZUM/MODELL --tasks hellaswag,arc_easy,mmlu --limit 500 --out ergebnisse.json
  python -m kern.evals --model PFAD/ZUM/CHATMODELL --chat --tasks gsm8k,humaneval --samples
  python -m kern.evals --model PFAD/ZUM/MODELL --tasks none --texts heldout_de.txt heldout_en.txt
  python -m kern.evals --list-tasks

Robustheit: Einstellungen (Aufgaben, Shots, --limit, Textdateien) werden vor dem Laden des Modells
geprüft. ``--out`` wird nach jeder Aufgabe aktualisiert (``"vollstaendig": false`` bis zum Ende).
Scheitert eine Aufgabe (z. B. Download), wird sie mit ``"fehler"`` vermerkt, die übrigen laufen weiter
und der Exit-Code ist 1 (``--stop-on-error`` bricht stattdessen sofort ab). Downloads: Wiederholung bei
HTTP 429/5xx und Verbindungsabbrüchen, beschädigte Cache-Dateien werden einmal neu geladen, offline
über ``--offline`` oder ``HF_HUB_OFFLINE=1``. HF_TOKEN wird bei Weiterleitung auf andere Hosts nicht
mitgeschickt.
"""
from __future__ import annotations

import argparse
import codecs
import http.client
import json
import math
import os
import random
import re
import socket
import subprocess
import sys
import tempfile
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional, Sequence, Tuple

import numpy as np
import torch
import torch.nn.functional as F

from .generate import generate_stream
from .tokenizer import StreamDecoder, Tokenizer

EVALS_VERSION = 1

# ============================================================================ Download und Cache
HF_ENDPOINT = os.environ.get("HF_ENDPOINT", "https://huggingface.co").rstrip("/")
USER_AGENT = "kern-evals/1.0"
_RETRY_CODES = {408, 425, 429, 500, 502, 503, 504}
_MIN_INTERVAL = 0.5  # Mindestabstand zwischen zwei Anfragen in Sekunden (schont das Rate-Limit)
_last_request = 0.0


class DownloadError(RuntimeError):
    """Ein Datensatz konnte nicht geladen werden."""


def _log(msg: str) -> None:
    print(msg, file=sys.stderr, flush=True)


def default_cache_dir() -> str:
    """Cache-Verzeichnis: $KERN_EVALS_CACHE oder ~/.cache/kern/evals."""
    return os.environ.get("KERN_EVALS_CACHE") or os.path.join(os.path.expanduser("~"), ".cache", "kern", "evals")


_MAX_RETRY_AFTER = 900.0  # längste Pause, die ein Server per Retry-After erzwingen kann
_DNS_ATTEMPTS = 3  # Namensauflösung schlägt fehl: vermutlich offline, nicht minutenlang weiterprobieren


def _retry_after(err: urllib.error.HTTPError) -> Optional[float]:
    """Wartezeit aus ``Retry-After`` (Sekunden) oder HFs ``RateLimit: ...;t=<s>``, begrenzt."""
    hdrs = err.headers
    if not hdrs:
        return None
    v = hdrs.get("Retry-After")
    try:
        if v:
            return min(_MAX_RETRY_AFTER, max(1.0, float(v)))
    except (TypeError, ValueError):
        pass
    m = re.search(r"(?:^|;)\s*t=(\d+(?:\.\d+)?)", hdrs.get("RateLimit") or "")
    return min(_MAX_RETRY_AFTER, max(1.0, float(m.group(1)))) if m else None


def _env_offline() -> bool:
    return any(os.environ.get(k, "").strip().lower() in ("1", "true", "yes", "on")
               for k in ("KERN_EVALS_OFFLINE", "HF_HUB_OFFLINE", "HF_DATASETS_OFFLINE"))


def _safe_component(s: str, what: str) -> str:
    """Prüft einen Pfadbestandteil für den Cache (Schutz vor Pfad-Traversal durch Daten wie Fachnamen)."""
    if s in ("", ".", "..") or any(c in s for c in ("\\", "\x00", ":")) or s != s.strip():
        raise DownloadError(f"Unzulässiger {what}: {s!r}")
    return s


def cache_path(repo: str, path: str, revision: str, cache_dir: str) -> str:
    """Ort einer Datensatz-Datei im Cache; lehnt '..', absolute Pfade und Laufwerksangaben ab."""
    parts = repo.split("/")
    if len(parts) != 2:
        raise DownloadError(f"Unzulässiger Datensatzname: {repo!r} (erwartet: besitzer/name)")
    for p in parts:
        _safe_component(p, "Datensatzname")
    for p in revision.split("/"):
        _safe_component(p, "Revisionsname")
    comps = [_safe_component(p, "Dateipfad") for p in path.split("/")]
    root = os.path.abspath(cache_dir)
    dst = os.path.abspath(os.path.join(root, "__".join(parts), revision.replace("/", "__"), *comps))
    if os.path.commonpath([root, dst]) != root:  # zweite Sicherung
        raise DownloadError(f"Unzulässiger Dateipfad: {path!r}")
    return dst


class _RedirectHandler(urllib.request.HTTPRedirectHandler):
    """Wie urllib, aber ohne ``Authorization`` bei Weiterleitung auf einen anderen Host
    (sonst ginge HF_TOKEN an CDN oder fremde Spiegelserver; ``requests`` verhält sich ebenso)."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        new = super().redirect_request(req, fp, code, msg, headers, newurl)
        if new is not None and urllib.parse.urlsplit(new.full_url).hostname != \
                urllib.parse.urlsplit(req.full_url).hostname:
            new.remove_header("Authorization")
        return new


def _is_dns_error(e: BaseException) -> bool:
    return isinstance(getattr(e, "reason", None), socket.gaierror) or isinstance(e, socket.gaierror)


def hf_download(repo: str, path: str, revision: str = "main", cache_dir: Optional[str] = None,
                retries: int = 8, offline: bool = False) -> str:
    """Lädt eine Datei eines HF-Datensatzes in den lokalen Cache und gibt den Pfad zurück.

    Bereits vorhandene Dateien werden nie erneut geladen. Bei HTTP 429/5xx und Netzwerkfehlern
    wird mit exponentiell wachsender Pause (bzw. ``Retry-After``/``RateLimit``) erneut versucht.
    """
    cache_dir = cache_dir or default_cache_dir()
    dst = cache_path(repo, path, revision, cache_dir)
    if os.path.exists(dst):
        return dst
    if offline or _env_offline():
        raise DownloadError(f"Offline-Modus: {repo}:{path} liegt nicht im Cache ({dst}).")
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    url = (f"{HF_ENDPOINT}/datasets/{repo}/resolve/{urllib.parse.quote(revision, safe='')}/"
           f"{urllib.parse.quote(path)}")
    headers = {"User-Agent": USER_AGENT}
    token = os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    opener = urllib.request.build_opener(_RedirectHandler)  # pro Aufruf: Proxy-Variablen aktuell lesen
    global _last_request
    last: Any = None
    dns_fail = 0
    for attempt in range(retries):
        wait = _MIN_INTERVAL - (time.time() - _last_request)
        if wait > 0:
            time.sleep(wait)
        _last_request = time.time()
        try:
            req = urllib.request.Request(url, headers=headers)
            with opener.open(req, timeout=120) as r:
                data = r.read()
                expected = r.headers.get("Content-Length")
            if expected is not None and expected.isdigit() and len(data) != int(expected):
                raise IOError(f"unvollständige Antwort ({len(data)} von {expected} Bytes)")
            tmp = f"{dst}.part{os.getpid()}"
            with open(tmp, "wb") as f:
                f.write(data)
            os.replace(tmp, dst)
            return dst
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (401, 403):
                raise DownloadError(f"Zugriff verweigert (HTTP {e.code}) für {repo}:{path}. Ist der Datensatz "
                                    f"gesperrt (gated)? Dann HF_TOKEN setzen.") from e
            if e.code == 404:
                raise DownloadError(f"Datei nicht gefunden (HTTP 404): {url}") from e
            if e.code not in _RETRY_CODES:
                raise DownloadError(f"HTTP {e.code} beim Laden von {url}") from e
            delay = _retry_after(e) or min(300.0, 5.0 * 2 ** attempt)
        except (OSError, http.client.HTTPException) as e:
            # URLError, Zeitüberschreitung, Verbindungsabbruch, IncompleteRead, kurze Antwort
            last = e
            if _is_dns_error(e):
                dns_fail += 1
                if dns_fail >= _DNS_ATTEMPTS:
                    raise DownloadError(f"Keine Verbindung zu {urllib.parse.urlsplit(url).hostname} "
                                        f"(Namensauflösung fehlgeschlagen: {e}). Ohne Internet --offline "
                                        f"mit gefülltem Cache verwenden ({cache_dir}).") from e
            delay = min(120.0, 3.0 * 2 ** attempt)
        if attempt == retries - 1:
            break  # nach dem letzten Versuch nicht mehr warten
        delay *= 1.0 + 0.25 * random.random()
        _log(f"[evals] Download {repo}:{path} fehlgeschlagen ({last}); neuer Versuch in {delay:.0f} s "
             f"({attempt + 1}/{retries})")
        time.sleep(delay)
    raise DownloadError(f"Download endgültig fehlgeschlagen nach {retries} Versuchen: {url}: {last}")


def read_parquet(path: str) -> List[Dict[str, Any]]:
    try:
        import pyarrow.parquet as pq
    except ImportError as e:  # pragma: no cover - abhängig von der Umgebung
        raise ImportError("Zum Lesen der Benchmark-Daten wird 'pyarrow' benötigt: pip install pyarrow") from e
    return pq.read_table(path).to_pylist()


def read_jsonl(path: str) -> List[Dict[str, Any]]:
    out = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                out.append(json.loads(line))
    return out


@dataclass(frozen=True)
class Source:
    """Eine Datei eines Hugging-Face-Datensatzes."""
    repo: str
    path: str
    revision: str = "main"

    def describe(self) -> str:
        rev = "" if self.revision == "main" else f"@{self.revision}"
        return f"{self.repo}{rev}:{self.path}"


class DataStore:
    """Lädt und puffert Datensätze (Datei-Cache auf der Platte, Zeilen im Speicher)."""

    def __init__(self, cache_dir: Optional[str] = None, offline: bool = False):
        self.cache_dir = cache_dir or default_cache_dir()
        self.offline = offline or _env_offline()
        self._rows: Dict[Source, List[Dict[str, Any]]] = {}

    @staticmethod
    def _read(src: Source, p: str) -> List[Dict[str, Any]]:
        return read_jsonl(p) if src.path.endswith(".jsonl") else read_parquet(p)

    def rows(self, src: Source) -> List[Dict[str, Any]]:
        if src not in self._rows:
            p = hf_download(src.repo, src.path, src.revision, self.cache_dir, offline=self.offline)
            try:
                rows = self._read(src, p)
            except ImportError:
                raise
            except Exception as e:  # beschädigte Datei im Cache (Abbruch, volle Platte …): einmal neu laden
                if self.offline:
                    raise DownloadError(f"Datei im Cache ist beschädigt: {p} ({e}). Ohne --offline wird sie "
                                        f"neu geladen.") from e
                _log(f"[evals] Datei im Cache unlesbar ({e}); lade {src.describe()} neu")
                try:
                    os.remove(p)
                except OSError:
                    pass
                p = hf_download(src.repo, src.path, src.revision, self.cache_dir)
                rows = self._read(src, p)
            self._rows[src] = rows
        return self._rows[src]


def nfc(s: str) -> str:
    return unicodedata.normalize("NFC", s)


# ============================================================================ Kennzahlen
def mean_stderr(values: Sequence[float]) -> Tuple[float, Optional[float]]:
    """Mittelwert und Standardfehler (Stichproben-Standardabweichung / sqrt(n))."""
    a = np.asarray(values, dtype=np.float64)
    if a.size == 0:
        return float("nan"), None
    if a.size == 1:
        return float(a[0]), None
    return float(a.mean()), float(a.std(ddof=1) / math.sqrt(a.size))


def _argmax_credit(scores: np.ndarray, gold: int) -> float:
    """1 wenn gold allein die höchste Punktzahl hat; bei Gleichstand der Erwartungswert
    eines zufälligen Tie-Breaks (1/k), damit Gleichstände nicht Antwort A bevorzugen."""
    best = np.flatnonzero(scores >= scores.max() - 1e-9)
    return (1.0 / len(best)) if gold in best else 0.0


def mc_item_scores(lls: Sequence[float], byte_lens: Sequence[int], gold: int) -> Tuple[float, float]:
    """(acc, acc_norm) für eine Frage aus den Log-Likelihoods der Antworten."""
    ll = np.asarray(lls, dtype=np.float64)
    norm = ll / np.maximum(1, np.asarray(byte_lens, dtype=np.float64))
    return _argmax_credit(ll, gold), _argmax_credit(norm, gold)


# ============================================================================ Log-Likelihood-Bewertung
@dataclass
class MCItem:
    """Eine Multiple-Choice-Frage.

    ``choices`` sind die Fortsetzungen (ohne Chat mit führendem Leerzeichen). Der Kontext ist
    entweder ``context`` (reiner Text inkl. Few-Shot-Beispielen) oder ``messages`` (ChatML,
    die Antwort folgt direkt auf ``<|im_start|>assistant\\n``).
    """
    choices: List[str]
    gold: int
    context: str = ""
    messages: Optional[List[Dict[str, str]]] = None
    subject: Optional[str] = None


@dataclass
class _Row:
    """Eine Eingabesequenz für einen Vorwärtsdurchlauf und die daraus zu lesenden Ziele."""
    ids: List[int]
    targets: List[Tuple[int, int, List[int]]]  # (Anfrage-Nr., Startposition im Eingang, Ziel-Token)


def encode_mc_item(tok: Tokenizer, item: MCItem, bos: bool = True) -> Tuple[List[int], List[List[int]]]:
    """Kodiert Kontext und Fortsetzungen. Ohne Chat wird die Fortsetzung aus der gemeinsamen
    Kodierung von Kontext+Fortsetzung geschnitten (wie lm-evaluation-harness), damit die
    Token-Grenze genau der natürlichen Kodierung entspricht."""
    if item.messages is not None:
        msgs = [{"role": m["role"], "content": nfc(m["content"])} for m in item.messages]
        ctx = tok.render_chat(msgs, add_generation_prompt=True)
        return ctx, [tok.encode(nfc(c)) for c in item.choices]
    ctx_text = nfc(item.context)
    ctx = tok.encode(ctx_text)
    conts = []
    for c in item.choices:
        c = nfc(c)
        whole = tok.encode(ctx_text + c)
        if len(whole) > len(ctx) and whole[:len(ctx)] == ctx:
            conts.append(whole[len(ctx):])
        else:
            conts.append(tok.encode(c))
    return ([tok.eot_id] if bos else []) + ctx, conts


def build_mc_rows(ctx: List[int], conts: List[List[int]], first_req: int, max_len: int) -> Tuple[List[_Row], bool]:
    """Baut Eingabesequenzen für eine Frage. Sind alle Antworten genau ein Token lang
    (z. B. MMLU-Buchstaben), reicht ein einziger Durchlauf über den Kontext. Zu lange
    Sequenzen werden links gekürzt (die Antwort bleibt immer vollständig sichtbar)."""
    if not ctx:
        raise ValueError("Leerer Kontext")
    truncated = False
    if conts and all(len(c) == 1 for c in conts):
        inp = ctx
        if len(inp) > max_len:
            inp, truncated = inp[-max_len:], True
        start = len(inp) - 1
        return [_Row(inp, [(first_req + j, start, c) for j, c in enumerate(conts)])], truncated
    rows = []
    for j, c in enumerate(conts):
        if not c:
            continue  # leere Antwort: bleibt bei -inf (siehe evaluate_mc)
        if len(c) > max_len:
            c, truncated = c[:max_len], True
        seq = ctx + c
        if len(seq) - 1 > max_len:
            seq, truncated = seq[-(max_len + 1):], True
        inp = seq[:-1]
        rows.append(_Row(inp, [(first_req + j, len(inp) - len(c), c)]))
    return rows, truncated


class _Progress:
    def __init__(self, label: str, total: int, quiet: bool = False):
        self.label, self.total, self.quiet = label, total, quiet
        self.t0 = self.last = time.time()

    def update(self, done: int) -> None:
        now = time.time()
        if self.quiet or (now - self.last < 5.0 and done < self.total):
            return
        self.last = now
        pct = 100.0 * done / max(1, self.total)
        _log(f"[evals] {self.label}: {done}/{self.total} ({pct:.0f} %) nach {now - self.t0:.0f} s")


def _model_device(model) -> torch.device:
    try:
        return next(model.parameters()).device
    except StopIteration:
        return torch.device("cpu")


@torch.no_grad()
def score_rows(model, rows: Sequence[_Row], n_requests: int, batch_size: int = 32, max_batch_tokens: int = 32768,
               pad_id: int = 0, logit_chunk: int = 2048, progress: Optional[_Progress] = None) -> np.ndarray:
    """Summe der Log-Wahrscheinlichkeiten (natürlicher Log.) je Anfrage.

    ``model`` braucht ``hidden(tokens) -> (h, _)`` und ``output_weight()`` (wie ``KernModel``).
    Sequenzen werden nach Länge sortiert und rechts aufgefüllt (kausale Attention: das
    Auffüllen beeinflusst die gelesenen Positionen nicht). Logits werden nur an den
    benötigten Positionen und stückweise berechnet (spart Speicher bei großem Vokabular).
    """
    ll = np.zeros(n_requests, dtype=np.float64)
    if not rows:
        return ll
    device = _model_device(model)
    W = model.output_weight().float()
    order = sorted(range(len(rows)), key=lambda i: -len(rows[i].ids))
    s = 0
    while s < len(order):
        T = len(rows[order[s]].ids)
        bs = max(1, min(batch_size, max_batch_tokens // max(1, T)))
        idx = order[s:s + bs]
        s += len(idx)
        x = torch.full((len(idx), T), pad_id, dtype=torch.long)
        flat: List[int] = []
        tgt: List[int] = []
        req: List[int] = []
        for b, ri in enumerate(idx):
            r = rows[ri]
            x[b, :len(r.ids)] = torch.tensor(r.ids, dtype=torch.long)
            for rid, start, t in r.targets:
                for k, tid in enumerate(t):
                    flat.append(b * T + start + k)
                    tgt.append(tid)
                    req.append(rid)
        h = model.hidden(x.to(device))[0]
        h = h.reshape(-1, h.shape[-1])
        flat_t = torch.tensor(flat, dtype=torch.long, device=device)
        tgt_t = torch.tensor(tgt, dtype=torch.long, device=device)
        picked = []
        for c in range(0, len(flat), logit_chunk):
            lg = F.linear(h[flat_t[c:c + logit_chunk]].float(), W)
            lse = torch.logsumexp(lg, dim=-1)
            picked.append(lg.gather(1, tgt_t[c:c + logit_chunk, None])[:, 0] - lse)
        vals = torch.cat(picked).double().cpu().numpy()
        np.add.at(ll, np.asarray(req, dtype=np.int64), vals)
        if progress is not None:
            progress.update(s)
    return ll


def evaluate_mc(model, tok: Tokenizer, items: Sequence[MCItem], batch_size: int = 32, max_batch_tokens: int = 32768,
                bos: bool = True, max_len: Optional[int] = None, label: str = "mc", quiet: bool = False) -> Dict[str, Any]:
    """Bewertet Multiple-Choice-Fragen über die Log-Likelihood der Antworten."""
    max_len = max_len or model.cfg.max_seq_len
    rows: List[_Row] = []
    req_of_item: List[List[int]] = []
    byte_lens: List[List[int]] = []
    n_trunc = 0
    n_req = 0
    empty: List[int] = []
    for it in items:
        ctx, conts = encode_mc_item(tok, it, bos=bos)
        r, tr = build_mc_rows(ctx, conts, n_req, max_len)
        rows += r
        n_trunc += int(tr)
        req_of_item.append(list(range(n_req, n_req + len(conts))))
        empty += [n_req + j for j, c in enumerate(conts) if not c]
        byte_lens.append([len(nfc(c).encode("utf-8")) for c in it.choices])
        n_req += len(conts)
    prog = _Progress(label, len(rows), quiet)
    ll = score_rows(model, rows, n_req, batch_size=batch_size, max_batch_tokens=max_batch_tokens,
                    pad_id=tok.pad_id, progress=prog)
    ll[empty] = -np.inf
    accs, norms, details = [], [], []
    for it, reqs, bl in zip(items, req_of_item, byte_lens):
        a, an = mc_item_scores(ll[reqs], bl, it.gold)
        accs.append(a)
        norms.append(an)
        details.append({"ll": [float(v) if math.isfinite(v) else None for v in ll[reqs]], "gold": it.gold,
                        "acc": a, "acc_norm": an, "subject": it.subject})
    acc, acc_se = mean_stderr(accs)
    accn, accn_se = mean_stderr(norms)
    return {"metriken": {"acc": acc, "acc_stderr": acc_se, "acc_norm": accn, "acc_norm_stderr": accn_se},
            "gekuerzt": n_trunc, "zufall": float(np.mean([1.0 / len(it.choices) for it in items])) if items else None,
            "details": details}


# ============================================================================ Bits pro Byte / Perplexität
def evaluate_text(model, tok: Tokenizer, text: str, stride: Optional[int] = None, batch_size: int = 8,
                  max_batch_tokens: int = 32768, bos: bool = True, label: str = "text",
                  quiet: bool = False) -> Dict[str, Any]:
    """bits-per-byte und Token-Perplexität eines Textes (gleitendes Fenster).

    Jedes Token außer dem ersten wird genau einmal bewertet. ``stride`` < Kontextlänge gibt
    späteren Fenstern überlappenden Vorkontext (genauer, aber langsamer); Standard: keine
    Überlappung. bits/Byte = Summe NLL / (ln 2 * UTF-8-Bytes des NFC-Textes).
    """
    text = nfc(text)
    n_bytes = len(text.encode("utf-8"))
    toks = ([tok.eot_id] if bos else []) + tok.encode(text)
    L = model.cfg.max_seq_len
    stride = max(1, min(stride or L, L))
    n = len(toks)
    if n < 2 or n_bytes == 0:
        raise ValueError("Text zu kurz für eine Bewertung")
    rows: List[_Row] = []
    prev, begin = 1, 0
    while prev < n:
        end = min(begin + L, n - 1)
        inp = toks[begin:end]
        rows.append(_Row(inp, [(len(rows), prev - 1 - begin, toks[prev:end + 1])]))
        prev = end + 1
        begin += stride
    prog = _Progress(label, len(rows), quiet)
    ll = score_rows(model, rows, len(rows), batch_size=batch_size, max_batch_tokens=max_batch_tokens,
                    pad_id=tok.pad_id, progress=prog)
    nll = -float(ll.sum())
    n_scored = n - 1
    try:
        ppl = math.exp(nll / n_scored)
    except OverflowError:  # entartetes Modell: Perplexität unendlich statt Absturz
        ppl = float("inf")
    return {"metriken": {"bpb": nll / (math.log(2) * n_bytes), "ppl": ppl,
                         "nll_pro_token": nll / n_scored},
            "n_token": n_scored, "n_bytes": n_bytes, "fenster": len(rows), "stride": stride,
            "bytes_pro_token": n_bytes / n_scored}


# ============================================================================ Generierung
def _find_stop(text: str, stops: Sequence[str]) -> int:
    """Position des frühesten Stopp-Strings nach dem ersten Nicht-Leerzeichen (sonst -1)."""
    lead = len(text) - len(text.lstrip())
    best = -1
    for s in stops:
        i = text.find(s, lead)
        if i >= 0 and (best < 0 or i < best):
            best = i
    return best


@torch.no_grad()
def greedy_generate(model, tok: Tokenizer, prompt_ids: List[int], max_new_tokens: int,
                    stop_strings: Sequence[str] = ()) -> Tuple[str, int, bool]:
    """Greedy-Generierung bis Stopp-Token, Stopp-String oder Token-Limit.

    Ist der Prompt zu lang, wird er links gekürzt, sodass mindestens die Hälfte des
    Kontextfensters für den Prompt bleibt. Gibt (Text, Anzahl Token, gekürzt?) zurück.
    """
    L = model.cfg.max_seq_len
    want = max(1, min(max_new_tokens, L - 1))
    ids = list(prompt_ids)
    truncated = False
    if len(ids) + want > L:
        keep = max(L - want, L // 2)
        if len(ids) > keep:
            ids, truncated = ids[-keep:], True
        want = max(1, L - len(ids))
    dec = StreamDecoder(tok, skip_special=True)
    text, n = "", 0
    for t in generate_stream(model, ids, max_new_tokens=want, temperature=0.0, top_k=0, top_p=1.0, min_p=0.0,
                             repetition_penalty=1.0, stop_ids={tok.eot_id, tok.im_end_id}):
        n += 1
        text += dec.push(t)
        if stop_strings and _find_stop(text, stop_strings) >= 0:
            break
    text += dec.flush()
    cut = _find_stop(text, stop_strings) if stop_strings else -1
    if cut >= 0:
        text = text[:cut]
    return text, n, truncated


# ---------------------------------------------------------------------------- GSM8K
_NUM = r"-?\d[\d,]*(?:\.\d+)?"


def normalize_number(s: str) -> Optional[str]:
    """'$1,234.50' -> '1234.5', '18.' -> '18'; None wenn keine Zahl."""
    s = s.strip().replace(",", "").replace("$", "").rstrip(".")
    try:
        v = float(s)
    except ValueError:
        return None
    if not math.isfinite(v):
        return None
    return str(int(v)) if v == int(v) and abs(v) < 1e15 else repr(v)


def extract_gsm8k_answer(text: str, strict: bool = False) -> Optional[str]:
    """Endzahl einer GSM8K-Antwort.

    Reihenfolge: ``#### Zahl`` (GSM8K-Format), sonst ``answer is``/``Antwort ist`` Zahl,
    sonst die letzte Zahl im Text. ``strict=True`` akzeptiert nur ``#### Zahl``.
    """
    m = re.search(r"####\s*\$?\s*(" + _NUM + ")", text)
    if m:
        return normalize_number(m.group(1))
    if strict:
        return None
    m2 = re.findall(r"(?:answer is|answer:|Antwort ist|Antwort lautet|Antwort:)\s*\$?\s*(" + _NUM + ")", text,
                    flags=re.IGNORECASE)
    if m2:
        return normalize_number(m2[-1])
    nums = re.findall(_NUM, text)
    for cand in reversed(nums):
        v = normalize_number(cand)
        if v is not None:
            return v
    return None


def numbers_equal(a: Optional[str], b: Optional[str]) -> bool:
    if a is None or b is None:
        return False
    try:
        x, y = float(a), float(b)
    except ValueError:
        return False
    return abs(x - y) <= 1e-6 * max(1.0, abs(y))


def gsm8k_gold(answer: str) -> Optional[str]:
    return normalize_number(answer.split("####")[-1])


def _gsm8k_clean_solution(answer: str) -> str:
    """Entfernt die Taschenrechner-Annotationen <<48/2=24>> aus Musterlösungen."""
    return re.sub(r"<<[^>]*>>", "", answer).strip()


GSM8K_INSTRUCTION = ("Solve the following math problem step by step. "
                     "End with a final line of the form \"#### <number>\".\n\n")
GSM8K_STOPS_PLAIN = ["Question:", "\n\n"]


# ---------------------------------------------------------------------------- HumanEval
HUMANEVAL_STOPS_PLAIN = ["\ndef ", "\nclass ", "\nif ", "\nprint(", "\n#", "\n@", "\n```", "\nassert "]
HUMANEVAL_CHAT_INSTRUCTION = ("Complete the following Python function. Reply with the complete function "
                              "(including the signature) in a single ```python code block.\n\n")


def extract_code(text: str) -> str:
    """Erster ```-Codeblock einer Chat-Antwort, sonst der ganze Text."""
    m = re.search(r"```(?:[Pp]ython3?|py)?[ \t]*\n(.*?)(?:```|$)", text, flags=re.DOTALL)
    return m.group(1) if m else text


def humaneval_program(problem: Dict[str, str], completion: str, chat: bool = False) -> str:
    """Setzt Prompt, Modellausgabe, Tests und den Aufruf ``check(entry_point)`` zusammen."""
    prompt, entry = problem["prompt"], problem["entry_point"]
    if chat:
        code = extract_code(completion)
        if re.search(r"^\s*def\s+" + re.escape(entry) + r"\s*\(", code, flags=re.MULTILINE):
            # vollständige Funktion: Prompt (mit Importen/Hilfsfunktionen) bleibt davor stehen,
            # die neue Definition überschreibt die leere.
            body = prompt + "    pass\n\n" + code
        else:
            body = prompt + code
    else:
        body = prompt + completion
    return f"{body}\n\n{problem['test']}\n\ncheck({entry})\n"


_SANDBOX_PRELUDE = '''\
# --- Kern-Sandbox: Ressourcengrenzen und abgeschaltete Systemfunktionen ---
def _kern_guard():
    import builtins, faulthandler, os, shutil, subprocess, sys
    try:
        import resource
        for name, val in (("RLIMIT_AS", {mem}), ("RLIMIT_DATA", {mem}), ("RLIMIT_CPU", {cpu}),
                          ("RLIMIT_FSIZE", {fsize}), ("RLIMIT_CORE", 0)):
            lim = getattr(resource, name, None)
            if lim is not None and val >= 0:
                try:
                    resource.setrlimit(lim, (val, val))
                except (ValueError, OSError):
                    pass
    except ImportError:
        pass
    faulthandler.disable()
    os.environ["OMP_NUM_THREADS"] = "1"
    for mod, names in ((os, ("kill", "killpg", "system", "putenv", "remove", "removedirs", "rmdir", "fchdir",
                             "setuid", "fork", "forkpty", "rename", "renames", "truncate", "replace", "unlink",
                             "fchmod", "fchown", "chmod", "chown", "chroot", "lchown", "chdir", "execv", "execve",
                             "execvp", "execvpe", "spawnv", "spawnve", "popen", "posix_spawn", "posix_spawnp",
                             "setsid", "setpgid", "setpgrp", "setreuid", "setresuid")),
                       (shutil, ("rmtree", "move", "chown")),
                       (subprocess, ("Popen", "run", "call", "check_call", "check_output"))):
        for n in names:
            if hasattr(mod, n):
                setattr(mod, n, None)
    builtins.exit = None
    builtins.quit = None
    for m in ("ipdb", "joblib", "resource", "psutil", "tkinter"):
        sys.modules[m] = None
_kern_guard()
del _kern_guard
# --- Ende der Sandbox-Vorrede ---
'''


def _kill_tree(p: subprocess.Popen) -> None:
    try:
        if os.name == "posix":
            import signal
            os.killpg(p.pid, signal.SIGKILL)
        else:
            p.kill()
    except (ProcessLookupError, PermissionError, OSError):
        pass


def run_sandboxed(program: str, timeout: float = 10.0, memory_mb: int = 2048,
                  max_output_bytes: int = 1 << 20) -> Dict[str, Any]:
    """Führt ein Python-Programm in einem eigenen Prozess aus.

    Schutz: eigenes temporäres Arbeitsverzeichnis, minimale Umgebung, ``python -I``,
    Wanduhr-Zeitlimit (ganze Prozessgruppe wird beendet), Limits für Speicher, CPU-Zeit und
    Dateigröße (POSIX) sowie abgeschaltete Datei-/Prozessfunktionen (wie OpenAIs human-eval).
    Das ist KEINE echte Isolation (kein Netzwerk-/Dateisystem-Container) – nur für Code
    verwenden, dem man ungefähr so weit traut wie Benchmark-Lösungen eines eigenen Modells.

    Rückgabe: {"status": "passed" | "failed" | "timeout", "returncode", "sekunden", "fehler"}.
    """
    prelude = _SANDBOX_PRELUDE.format(mem=int(memory_mb) << 20 if memory_mb > 0 else -1,
                                      cpu=int(math.ceil(timeout)) + 1, fsize=int(max_output_bytes))
    with tempfile.TemporaryDirectory(prefix="kern_sandbox_", ignore_cleanup_errors=True) as d:
        path = os.path.join(d, "programm.py")
        with open(path, "w", encoding="utf-8") as f:
            f.write(prelude + "\n" + program)
        env = {"PATH": os.environ.get("PATH", "/usr/bin:/bin"), "HOME": d, "TMPDIR": d, "TMP": d, "TEMP": d,
               "LANG": "C.UTF-8", "PYTHONHASHSEED": "0", "PYTHONIOENCODING": "utf-8"}
        if os.name == "nt":
            env["SYSTEMROOT"] = os.environ.get("SYSTEMROOT", "")
        out_p, err_p = os.path.join(d, "stdout.txt"), os.path.join(d, "stderr.txt")
        t0 = time.time()
        with open(out_p, "wb") as fo, open(err_p, "wb") as fe:
            kw = {"start_new_session": True} if os.name == "posix" else {}
            p = subprocess.Popen([sys.executable, "-I", "-B", path], cwd=d, stdin=subprocess.DEVNULL,
                                 stdout=fo, stderr=fe, env=env, **kw)
            try:
                rc: Optional[int] = p.wait(timeout=timeout)
                status = "passed" if rc == 0 else "failed"
            except subprocess.TimeoutExpired:
                _kill_tree(p)
                p.wait()
                rc, status = None, "timeout"
            _kill_tree(p)  # eventuell zurückgelassene Kindprozesse der Gruppe beenden
        secs = time.time() - t0
        if rc is not None and rc < 0:
            import signal
            if rc == -getattr(signal, "SIGXCPU", 24):
                status = "timeout"
        try:
            with open(err_p, "rb") as f:
                f.seek(max(0, os.path.getsize(err_p) - 2000))
                err = f.read().decode("utf-8", errors="replace").strip()
        except OSError:
            err = ""
    detail = err.splitlines()[-1] if err else ("Zeitlimit überschritten" if status == "timeout" else "")
    return {"status": status, "returncode": rc, "sekunden": round(secs, 3), "fehler": detail[:300]}


# ============================================================================ Aufgaben
LETTERS = "ABCD"

MMLU_DE_SUBJECTS = {
    "abstract_algebra": "abstrakte Algebra", "anatomy": "Anatomie", "astronomy": "Astronomie",
    "business_ethics": "Wirtschaftsethik", "clinical_knowledge": "klinisches Wissen",
    "college_biology": "Biologie (Hochschule)", "college_chemistry": "Chemie (Hochschule)",
    "college_computer_science": "Informatik (Hochschule)", "college_mathematics": "Mathematik (Hochschule)",
    "college_medicine": "Medizin (Hochschule)", "college_physics": "Physik (Hochschule)",
    "computer_security": "Computersicherheit", "conceptual_physics": "konzeptionelle Physik",
    "econometrics": "Ökonometrie", "electrical_engineering": "Elektrotechnik",
    "elementary_mathematics": "Elementarmathematik", "formal_logic": "formale Logik", "global_facts": "Weltwissen",
    "high_school_biology": "Biologie (Oberstufe)", "high_school_chemistry": "Chemie (Oberstufe)",
    "high_school_computer_science": "Informatik (Oberstufe)",
    "high_school_european_history": "europäische Geschichte (Oberstufe)",
    "high_school_geography": "Geographie (Oberstufe)",
    "high_school_government_and_politics": "Politik und Staatskunde (Oberstufe)",
    "high_school_macroeconomics": "Makroökonomie (Oberstufe)", "high_school_mathematics": "Mathematik (Oberstufe)",
    "high_school_microeconomics": "Mikroökonomie (Oberstufe)", "high_school_physics": "Physik (Oberstufe)",
    "high_school_psychology": "Psychologie (Oberstufe)", "high_school_statistics": "Statistik (Oberstufe)",
    "high_school_us_history": "US-Geschichte (Oberstufe)", "high_school_world_history": "Weltgeschichte (Oberstufe)",
    "human_aging": "Altern des Menschen", "human_sexuality": "menschliche Sexualität",
    "international_law": "Völkerrecht", "jurisprudence": "Rechtswissenschaft",
    "logical_fallacies": "logische Fehlschlüsse", "machine_learning": "maschinelles Lernen",
    "management": "Management", "marketing": "Marketing", "medical_genetics": "medizinische Genetik",
    "miscellaneous": "Verschiedenes", "moral_disputes": "moralische Streitfragen",
    "moral_scenarios": "moralische Szenarien", "nutrition": "Ernährung", "philosophy": "Philosophie",
    "prehistory": "Vorgeschichte", "professional_accounting": "Rechnungswesen (Beruf)",
    "professional_law": "Recht (Beruf)", "professional_medicine": "Medizin (Beruf)",
    "professional_psychology": "Psychologie (Beruf)", "public_relations": "Öffentlichkeitsarbeit",
    "security_studies": "Sicherheitsstudien", "sociology": "Soziologie", "us_foreign_policy": "US-Außenpolitik",
    "virology": "Virologie", "world_religions": "Weltreligionen",
}


# ---------------------------------------------------------------------------- Dokument-Umwandlung
def _hellaswag_pre(text: str) -> str:
    # Genau wie lm-evaluation-harness (auch die Eigenheit, dass nach dem Entfernen von
    # "[step]" usw. ein führendes Leerzeichen bleibt) – sonst wären die Werte nicht vergleichbar.
    text = text.strip()
    text = text.replace(" [title]", ". ")  # Artefakte des WikiHow-Teils
    text = re.sub(r"\[.*?\]", "", text)
    text = text.replace("  ", " ")
    return text


def hellaswag_doc(row: Dict[str, Any], lang: str = "en") -> Optional[Tuple[str, List[str], int]]:
    """Standard-HellaSwag-Aufbereitung: (Kontext, Endungen, Index der richtigen Endung)."""
    try:
        gold = int(row["label"])
    except (TypeError, ValueError):
        return None
    ctx_b = row.get("ctx_b") or ""
    ctx_b = ctx_b.capitalize() if lang == "en" else ctx_b[:1].upper() + ctx_b[1:]
    ctx = (row.get("ctx_a") or "") + " " + ctx_b
    query = _hellaswag_pre((row.get("activity_label") or "") + ": " + ctx)
    endings = [_hellaswag_pre(e) for e in row["endings"]]
    if not 0 <= gold < len(endings):
        return None
    return query, endings, gold


def arc_doc(row: Dict[str, Any], lang: str = "en") -> Optional[Tuple[str, List[str], int]]:
    labels = [str(x).strip() for x in row["choices"]["label"]]
    texts = [str(x) for x in row["choices"]["text"]]
    key = str(row["answerKey"]).strip()
    if key not in labels:
        return None
    q, a = ("Question", "Answer") if lang == "en" else ("Frage", "Antwort")
    return f"{q}: {row['question'].strip()}\n{a}:", texts, labels.index(key)


def piqa_doc(row: Dict[str, Any], lang: str = "en") -> Optional[Tuple[str, List[str], int]]:
    try:
        gold = int(row["label"])
    except (TypeError, ValueError):
        return None
    if gold not in (0, 1):
        return None
    return f"Question: {row['goal'].strip()}\nAnswer:", [row["sol1"], row["sol2"]], gold


def mmlu_doc(row: Dict[str, Any]) -> Optional[Tuple[str, str, List[str], int]]:
    """Vereinheitlicht cais/mmlu, openai/MMMLU und Eurolingua/mmlux: (Fach, Frage, 4 Antworten, Index)."""
    if "Question" in row:  # MMMLU
        choices = ["" if row.get(L) is None else str(row[L]) for L in LETTERS]
        ans = str(row.get("Answer") or "").strip().upper()
        if ans not in LETTERS:
            return None
        return str(row["Subject"]), str(row["Question"]), choices, LETTERS.index(ans)
    choices = ["" if c is None else str(c) for c in row["choices"]]
    try:
        gold = int(row["answer"])
    except (TypeError, ValueError):
        return None
    if len(choices) != 4 or not 0 <= gold < 4:
        return None
    subject = str(row.get("subject") or str(row.get("id", "")).split("/")[0])
    return subject, str(row["question"]), choices, gold


def mmlu_question(q: str, choices: Sequence[str], lang: str) -> str:
    lines = [q.strip()] + [f"{L}. {str(c).strip()}" for L, c in zip(LETTERS, choices)]
    return "\n".join(lines) + ("\nAnswer:" if lang == "en" else "\nAntwort:")


def mmlu_header(subject: str, lang: str) -> str:
    if lang == "en":
        return f"The following are multiple choice questions (with answers) about {subject.replace('_', ' ')}.\n\n"
    name = MMLU_DE_SUBJECTS.get(subject, subject.replace("_", " "))
    return f"Es folgen Multiple-Choice-Fragen (mit Antworten) zum Thema {name}.\n\n"


def mmlu_item(subject: str, q: str, choices: Sequence[str], gold: int,
              fewshot: Sequence[Tuple[str, Sequence[str], int]], lang: str, chat: bool) -> MCItem:
    header = mmlu_header(subject, lang)
    if not chat:
        shots = "".join(mmlu_question(fq, fc, lang) + f" {LETTERS[fg]}\n\n" for fq, fc, fg in fewshot)
        return MCItem(choices=[f" {L}" for L in LETTERS], gold=gold,
                      context=header + shots + mmlu_question(q, choices, lang), subject=subject)
    msgs: List[Dict[str, str]] = []
    for j, (fq, fc, fg) in enumerate(fewshot):
        msgs.append({"role": "user", "content": (header if j == 0 else "") + mmlu_question(fq, fc, lang)})
        msgs.append({"role": "assistant", "content": LETTERS[fg]})
    msgs.append({"role": "user", "content": (header if not fewshot else "") + mmlu_question(q, choices, lang)})
    return MCItem(choices=list(LETTERS), gold=gold, messages=msgs, subject=subject)


# ---------------------------------------------------------------------------- Aufgaben-Register
@dataclass
class TaskSpec:
    name: str
    kind: str  # "cloze" | "mmlu" | "gsm8k" | "humaneval"
    lang: str
    title: str
    source: Source
    fewshot: Optional[Source] = None  # Few-Shot-Pool (anderer Split)
    fewshot_pattern: Optional[Source] = None  # pro Fach: path enthält "{subject}"
    default_shots: int = 0
    primary: str = "acc_norm"
    doc_fn: Optional[Callable[..., Any]] = None
    note: str = ""


def _arc_src(sub: str, split: str) -> Source:
    return Source("allenai/ai2_arc", f"ARC-{sub}/{split}-00000-of-00001.parquet")


TASKS: Dict[str, TaskSpec] = {
    "hellaswag": TaskSpec("hellaswag", "cloze", "en", "HellaSwag",
                          Source("Rowan/hellaswag", "data/validation-00000-of-00001.parquet"),
                          fewshot=Source("Rowan/hellaswag", "data/train-00000-of-00001.parquet"),
                          doc_fn=hellaswag_doc),
    "arc_easy": TaskSpec("arc_easy", "cloze", "en", "ARC-Easy", _arc_src("Easy", "test"),
                         fewshot=_arc_src("Easy", "train"), doc_fn=arc_doc),
    "arc_challenge": TaskSpec("arc_challenge", "cloze", "en", "ARC-Challenge", _arc_src("Challenge", "test"),
                              fewshot=_arc_src("Challenge", "train"), doc_fn=arc_doc),
    "piqa": TaskSpec("piqa", "cloze", "en", "PIQA",
                     Source("ybisk/piqa", "plain_text/validation/0000.parquet", "refs/convert/parquet"),
                     fewshot=Source("ybisk/piqa", "plain_text/train/0000.parquet", "refs/convert/parquet"),
                     doc_fn=piqa_doc),
    "mmlu": TaskSpec("mmlu", "mmlu", "en", "MMLU", Source("cais/mmlu", "all/test-00000-of-00001.parquet"),
                     fewshot=Source("cais/mmlu", "all/dev-00000-of-00001.parquet"), default_shots=5, primary="acc"),
    "hellaswag_de": TaskSpec("hellaswag_de", "cloze", "de", "HellaSwag (DE)",
                             Source("Boldt/hellaswag_de", "data/validation-00000-of-00001.parquet"),
                             doc_fn=hellaswag_doc, note="Übersetzung mit Tower+ 72B (Boldt), 9995 Fragen"),
    "arc_de": TaskSpec("arc_de", "cloze", "de", "ARC-Challenge (DE)",
                       Source("Boldt/arc_de", "arc_de/test-00000-of-00001.parquet"), doc_fn=arc_doc,
                       note="Übersetzung mit Tower+ 72B (Boldt), 1067 Fragen"),
    "arc_easy_de": TaskSpec("arc_easy_de", "cloze", "de", "ARC-Easy (DE)",
                            Source("Boldt/arc_de", "arc_easy_de/test-00000-of-00001.parquet"), doc_fn=arc_doc,
                            note="Übersetzung mit Tower+ 72B (Boldt), 2370 Fragen"),
    "mmlu_de": TaskSpec("mmlu_de", "mmlu", "de", "MMLU (DE, MMMLU)",
                        Source("openai/MMMLU", "DE_DE/test/0000.parquet", "refs/convert/parquet"),
                        fewshot_pattern=Source("Eurolingua/mmlux", "hendrycks_{subject}_DE_dev.jsonl"),
                        default_shots=5, primary="acc",
                        note="Testfragen von Menschen übersetzt (OpenAI MMMLU); Few-Shot-Beispiele maschinell (mmlux)"),
    "gsm8k": TaskSpec("gsm8k", "gsm8k", "en", "GSM8K", Source("openai/gsm8k", "main/test-00000-of-00001.parquet"),
                      fewshot=Source("openai/gsm8k", "main/train-00000-of-00001.parquet"), default_shots=5,
                      primary="exact_match"),
    "humaneval": TaskSpec("humaneval", "humaneval", "en", "HumanEval",
                          Source("openai/openai_humaneval", "openai_humaneval/test-00000-of-00001.parquet"),
                          primary="pass@1"),
}
DEFAULT_TASKS = ["hellaswag", "arc_easy", "arc_challenge", "mmlu", "hellaswag_de", "arc_de", "mmlu_de", "gsm8k",
                 "humaneval"]

# Veröffentlichte Werte (Prozent) zur Einordnung: (Wert, Shots als Text, Shot-Zahl oder None)
REFERENCE_MODELS = ["Claude 3 Haiku", "GPT-2 124M"]
REFERENCES: Dict[str, Dict[str, Tuple[str, str, Optional[int]]]] = {
    "mmlu": {"Claude 3 Haiku": ("75.2", "5-shot", 5), "GPT-2 124M": ("~26", "5-shot", 5)},
    "humaneval": {"Claude 3 Haiku": ("75.9", "0-shot", 0)},
    "gsm8k": {"Claude 3 Haiku": ("88.9", "0-shot CoT", 0), "GPT-2 124M": ("0.7", "5-shot", 5)},
    "hellaswag": {"Claude 3 Haiku": ("85.9", "10-shot", 10), "GPT-2 124M": ("31.6", "10-shot, acc_norm", 10)},
    "arc_challenge": {"Claude 3 Haiku": ("89.2", "25-shot", 25), "GPT-2 124M": ("21.8", "25-shot, acc_norm", 25)},
}
REFERENCE_NOTES = [
    "Claude 3 Haiku: Anthropic, Claude-3-Model-Card (2024). GPT-2 124M: Open LLM Leaderboard v1 "
    "(lm-evaluation-harness; ein Lauf von 2024 ergab ARC-C 22.0, HellaSwag 31.5, MMLU 25.8, GSM8K 0.7).",
    "Referenzen sind veröffentlichte Zahlen anderer Modelle mit anderen Prompts, Shot-Zahlen und Normierungen – "
    "keine eigenen Messungen und nur grob vergleichbar.",
]


def list_tasks_text() -> str:
    lines = ["Verfügbare Aufgaben:"]
    for t in TASKS.values():
        fs = "ja" if (t.fewshot or t.fewshot_pattern) else "nein"
        lines.append(f"  {t.name:<14} {t.title:<22} Sprache={t.lang}  Standard-Shots={t.default_shots}  "
                     f"Few-Shot möglich={fs}  Quelle={t.source.describe()}")
    lines.append("  bpb:<datei>    bits-per-byte/Perplexität für Textdateien über --texts")
    lines.append(f"Standard (--tasks default): {','.join(DEFAULT_TASKS)}; alle: --tasks all")
    return "\n".join(lines)


# ---------------------------------------------------------------------------- Auswahl der Beispiele
def select_indices(n_total: int, limit: Optional[int], seed: int, sample: str = "random") -> List[int]:
    if limit is None or limit >= n_total:
        return list(range(n_total))
    if sample == "first":
        return list(range(max(0, limit)))
    return sorted(random.Random(seed).sample(range(n_total), max(0, limit)))


@dataclass
class EvalSettings:
    limit: Optional[int] = None
    chat: bool = False
    shots: Dict[str, int] = field(default_factory=dict)  # Überschreibungen je Aufgabe
    num_fewshot: Optional[int] = None  # globale Überschreibung
    seed: int = 1234
    sample: str = "random"
    batch_size: int = 32
    max_batch_tokens: int = 32768
    max_new_tokens: Optional[int] = None
    timeout: float = 10.0
    memory_mb: int = 2048
    keep_samples: bool = False
    quiet: bool = False

    def shots_for(self, spec: TaskSpec) -> int:
        if spec.name in self.shots:
            return self.shots[spec.name]
        if self.num_fewshot is not None:
            return self.num_fewshot
        return spec.default_shots


def _check_shots(spec: TaskSpec, k: int) -> None:
    if k < 0:
        raise ValueError(f"{spec.name}: Shot-Zahl darf nicht negativ sein")
    if k > 0 and spec.fewshot is None and spec.fewshot_pattern is None:
        raise ValueError(f"{spec.name}: Für diese Aufgabe gibt es keinen Few-Shot-Split – bitte 0 Shots verwenden "
                         f"(z. B. --shots {spec.name}=0).")
    if spec.kind == "mmlu" and k > 5:
        raise ValueError(f"{spec.name}: Der dev-Split hat nur 5 Beispiele pro Fach (k <= 5).")


def _sampling_text(n: int, n_total: int, st: EvalSettings) -> str:
    if n >= n_total:
        return "vollständig"
    return "erste Beispiele" if st.sample == "first" else f"Zufallsstichprobe (seed {st.seed})"


# ---------------------------------------------------------------------------- Ausführung je Aufgabentyp
def build_cloze_items(spec: TaskSpec, store: DataStore, st: EvalSettings, shots: int) -> Tuple[List[MCItem], int]:
    rows = store.rows(spec.source)
    docs = [d for d in (spec.doc_fn(r, spec.lang) for r in rows) if d is not None]
    idx = select_indices(len(docs), st.limit, st.seed, st.sample)
    pool: List[Tuple[str, List[str], int]] = []
    if shots:
        pool = [d for d in (spec.doc_fn(r, spec.lang) for r in store.rows(spec.fewshot)) if d is not None]
    items = []
    for i in idx:
        q, ch, g = docs[i]
        prefix = ""
        if shots:
            ex = random.Random(st.seed * 1_000_003 + i).sample(pool, shots)
            prefix = "".join(f"{eq} {ech[eg]}\n\n" for eq, ech, eg in ex)
        items.append(MCItem(choices=[" " + c for c in ch], gold=g, context=prefix + q))
    return items, len(docs)


def build_mmlu_items(spec: TaskSpec, store: DataStore, st: EvalSettings, shots: int) -> Tuple[List[MCItem], int]:
    docs = [d for d in (mmlu_doc(r) for r in store.rows(spec.source)) if d is not None]
    idx = select_indices(len(docs), st.limit, st.seed, st.sample)
    dev: Dict[str, List[Tuple[str, List[str], int]]] = {}
    if shots and spec.fewshot is not None:
        for d in (mmlu_doc(r) for r in store.rows(spec.fewshot)):
            if d is not None:
                dev.setdefault(d[0], []).append((d[1], d[2], d[3]))
    items = []
    for i in idx:
        subject, q, ch, g = docs[i]
        few: List[Tuple[str, List[str], int]] = []
        if shots:
            if spec.fewshot_pattern is not None and subject not in dev:
                if not re.fullmatch(r"[a-z0-9_]+", subject):  # Fachname stammt aus den Daten -> Dateiname
                    raise ValueError(f"{spec.name}: unzulässiger Fachname {subject!r}")
                pat = spec.fewshot_pattern
                src = Source(pat.repo, pat.path.format(subject=subject), pat.revision)
                dev[subject] = [(d[1], d[2], d[3]) for d in (mmlu_doc(r) for r in store.rows(src)) if d is not None]
            few = dev.get(subject, [])[:shots]
            if len(few) < shots:
                raise ValueError(f"{spec.name}: zu wenige Few-Shot-Beispiele für das Fach {subject}")
        items.append(mmlu_item(subject, q, ch, g, few, spec.lang, st.chat))
    return items, len(docs)


def run_mc_task(spec: TaskSpec, model, tok: Tokenizer, store: DataStore, st: EvalSettings) -> Dict[str, Any]:
    shots = st.shots_for(spec)
    _check_shots(spec, shots)
    if spec.kind == "mmlu":
        items, n_total = build_mmlu_items(spec, store, st, shots)
    else:
        items, n_total = build_cloze_items(spec, store, st, shots)
    res = evaluate_mc(model, tok, items, batch_size=st.batch_size, max_batch_tokens=st.max_batch_tokens,
                      label=spec.name, quiet=st.quiet)
    details = res.pop("details")
    res.update({"shots": shots, "format": "chat" if (st.chat and spec.kind == "mmlu") else "plain",
                "n": len(items), "n_gesamt": n_total, "auswahl": _sampling_text(len(items), n_total, st)})
    if spec.kind == "mmlu":
        per: Dict[str, List[float]] = {}
        for d in details:
            per.setdefault(d["subject"], []).append(d["acc"])
        res["faecher"] = {s: {"acc": float(np.mean(v)), "n": len(v)} for s, v in sorted(per.items())}
        res["metriken"]["acc_makro"] = float(np.mean([np.mean(v) for v in per.values()])) if per else None
    if st.keep_samples:
        res["beispiele"] = details
    return res


def _gsm8k_prompt(tok: Tokenizer, q: str, few: Sequence[Dict[str, str]], chat: bool) -> List[int]:
    if chat:
        msgs: List[Dict[str, str]] = []
        for ex in few:
            msgs.append({"role": "user", "content": nfc(GSM8K_INSTRUCTION + ex["question"].strip())})
            msgs.append({"role": "assistant", "content": nfc(_gsm8k_clean_solution(ex["answer"]))})
        msgs.append({"role": "user", "content": nfc(GSM8K_INSTRUCTION + q.strip())})
        return tok.render_chat(msgs, add_generation_prompt=True)
    text = "".join(f"Question: {ex['question'].strip()}\nAnswer: {_gsm8k_clean_solution(ex['answer'])}\n\n"
                   for ex in few)
    text += f"Question: {q.strip()}\nAnswer:"
    return [tok.eot_id] + tok.encode(nfc(text))


def run_gsm8k(spec: TaskSpec, model, tok: Tokenizer, store: DataStore, st: EvalSettings) -> Dict[str, Any]:
    shots = st.shots_for(spec)
    _check_shots(spec, shots)
    rows = store.rows(spec.source)
    idx = select_indices(len(rows), st.limit, st.seed, st.sample)
    pool = store.rows(spec.fewshot) if shots else []
    max_new = st.max_new_tokens or 256
    em, ems, n_tok, n_trunc, samples = [], [], [], 0, []
    prog = _Progress(spec.name, len(idx), st.quiet)
    for k, i in enumerate(idx):
        row = rows[i]
        few = random.Random(st.seed * 1_000_003 + i).sample(pool, shots) if shots else []
        ids = _gsm8k_prompt(tok, row["question"], few, st.chat)
        text, n, tr = greedy_generate(model, tok, ids, max_new, [] if st.chat else GSM8K_STOPS_PLAIN)
        gold = gsm8k_gold(row["answer"])
        pred, pred_s = extract_gsm8k_answer(text), extract_gsm8k_answer(text, strict=True)
        em.append(float(numbers_equal(pred, gold)))
        ems.append(float(numbers_equal(pred_s, gold)))
        n_tok.append(n)
        n_trunc += int(tr)
        if st.keep_samples:
            samples.append({"index": i, "frage": row["question"], "ausgabe": text, "vorhersage": pred, "gold": gold,
                            "richtig": bool(em[-1])})
        prog.update(k + 1)
    m, se = mean_stderr(em)
    ms, ses = mean_stderr(ems)
    res = {"metriken": {"exact_match": m, "exact_match_stderr": se, "exact_match_strict": ms,
                        "exact_match_strict_stderr": ses},
           "shots": shots, "format": "chat" if st.chat else "plain", "n": len(idx), "n_gesamt": len(rows),
           "auswahl": _sampling_text(len(idx), len(rows), st), "zufall": 0.0, "gekuerzt": n_trunc,
           "max_neue_token": max_new, "mittlere_token": float(np.mean(n_tok)) if n_tok else 0.0}
    if st.keep_samples:
        res["beispiele"] = samples
    return res


def run_humaneval(spec: TaskSpec, model, tok: Tokenizer, store: DataStore, st: EvalSettings) -> Dict[str, Any]:
    shots = st.shots_for(spec)
    _check_shots(spec, shots)
    rows = store.rows(spec.source)
    idx = select_indices(len(rows), st.limit, st.seed, st.sample)
    max_new = st.max_new_tokens or 512
    passed, n_trunc, counts, samples = [], 0, {"passed": 0, "failed": 0, "timeout": 0}, []
    prog = _Progress(spec.name, len(idx), st.quiet)
    for k, i in enumerate(idx):
        prob = rows[i]
        if st.chat:
            content = HUMANEVAL_CHAT_INSTRUCTION + "```python\n" + prob["prompt"] + "```"
            ids = tok.render_chat([{"role": "user", "content": nfc(content)}], add_generation_prompt=True)
            stops: List[str] = []
        else:
            ids = [tok.eot_id] + tok.encode(nfc(prob["prompt"]))
            stops = HUMANEVAL_STOPS_PLAIN
        text, n, tr = greedy_generate(model, tok, ids, max_new, stops)
        n_trunc += int(tr)
        r = run_sandboxed(humaneval_program(prob, text, chat=st.chat), timeout=st.timeout, memory_mb=st.memory_mb)
        counts[r["status"]] += 1
        passed.append(float(r["status"] == "passed"))
        if st.keep_samples:
            samples.append({"task_id": prob["task_id"], "ausgabe": text, "status": r["status"], "fehler": r["fehler"]})
        prog.update(k + 1)
    m, se = mean_stderr(passed)
    res = {"metriken": {"pass@1": m, "pass@1_stderr": se}, "shots": shots, "format": "chat" if st.chat else "plain",
           "n": len(idx), "n_gesamt": len(rows), "auswahl": _sampling_text(len(idx), len(rows), st), "zufall": 0.0,
           "gekuerzt": n_trunc, "status": counts, "max_neue_token": max_new, "zeitlimit_s": st.timeout}
    if st.keep_samples:
        res["beispiele"] = samples
    return res


def run_task(name: str, model, tok: Tokenizer, store: DataStore, st: EvalSettings) -> Dict[str, Any]:
    if name not in TASKS:
        raise KeyError(f"Unbekannte Aufgabe: {name}. " + list_tasks_text())
    spec = TASKS[name]
    t0 = time.time()
    if spec.kind in ("cloze", "mmlu"):
        res = run_mc_task(spec, model, tok, store, st)
    elif spec.kind == "gsm8k":
        res = run_gsm8k(spec, model, tok, store, st)
    elif spec.kind == "humaneval":
        res = run_humaneval(spec, model, tok, store, st)
    else:  # pragma: no cover
        raise ValueError(spec.kind)
    src = [spec.source.describe()]
    if res.get("shots"):
        if spec.fewshot is not None:
            src.append("Few-Shot: " + spec.fewshot.describe())
        if spec.fewshot_pattern is not None:
            src.append("Few-Shot: " + spec.fewshot_pattern.describe())
    base = {"aufgabe": name, "titel": spec.title, "sprache": spec.lang, "quelle": src, "primaer": spec.primary}
    if spec.note:
        base["hinweis"] = spec.note
    base.update(res)
    base["sekunden"] = round(time.time() - t0, 2)
    return base


def validate_settings(tasks: Sequence[str], st: EvalSettings, texts: Sequence[str] = ()) -> None:
    """Prüft Aufgaben, Shot-Zahlen, Stichprobengröße und Textdateien VOR dem ersten (teuren) Lauf,
    damit ein Tippfehler nicht erst nach Stunden auffällt. Wirft ValueError/FileNotFoundError."""
    if st.limit is not None and st.limit < 1:
        raise ValueError("--limit muss mindestens 1 sein")
    if st.sample not in ("random", "first"):
        raise ValueError(f"Unbekannte Auswahl '{st.sample}' (erlaubt: random, first)")
    for name in tasks:
        if name not in TASKS:
            raise ValueError(f"Unbekannte Aufgabe: {name}.\n" + list_tasks_text())
        _check_shots(TASKS[name], st.shots_for(TASKS[name]))
    for k in st.shots:
        if k not in TASKS:
            raise ValueError(f"Shot-Angabe für unbekannte Aufgabe '{k}'")
    for path in texts:
        if not os.path.isfile(path):
            raise FileNotFoundError(f"Textdatei nicht gefunden: {path}")


def read_text_file(path: str, max_bytes: Optional[int] = None) -> str:
    """Liest UTF-8-Text; bei ``max_bytes`` wird ein am Schnitt halbiertes Zeichen verworfen
    (statt als U+FFFD mitgezählt zu werden)."""
    with open(path, "rb") as f:
        raw = f.read(max_bytes) if max_bytes else f.read()
        cut = bool(max_bytes) and bool(f.read(1))
    dec = codecs.getincrementaldecoder("utf-8")(errors="replace")
    return dec.decode(raw, final=not cut)


def _error_result(name: str, e: BaseException) -> Dict[str, Any]:
    spec = TASKS.get(name)
    return {"aufgabe": name, "titel": spec.title if spec else name, "primaer": spec.primary if spec else "",
            "fehler": f"{type(e).__name__}: {e}"}


def evaluate(model, tok: Tokenizer, tasks: Sequence[str], settings: Optional[EvalSettings] = None,
             texts: Sequence[str] = (), store: Optional[DataStore] = None, stride: Optional[int] = None,
             text_max_bytes: Optional[int] = None, continue_on_error: bool = False,
             on_result: Optional[Callable[[str, Dict[str, Any], Dict[str, Dict[str, Any]]], None]] = None
             ) -> Dict[str, Dict[str, Any]]:
    """Führt Aufgaben und Textbewertungen aus und gibt {name: ergebnis} zurück.

    ``continue_on_error=True``: scheitert eine Aufgabe (z. B. Download), wird ``{"fehler": ...}``
    eingetragen und mit der nächsten weitergemacht. ``on_result(name, ergebnis, alle)`` wird nach
    jeder Aufgabe aufgerufen (z. B. um Zwischenstände zu speichern).
    """
    st = settings or EvalSettings()
    validate_settings(tasks, st, texts)
    mv = getattr(getattr(model, "cfg", None), "vocab_size", None)
    if mv is not None and tok.vocab_size > mv:
        raise ValueError(f"Tokenizer ({tok.vocab_size}) ist größer als das Modellvokabular ({mv})")
    store = store or DataStore()
    model.eval()
    results: Dict[str, Dict[str, Any]] = {}

    def done(key: str, r: Dict[str, Any]) -> None:
        results[key] = r
        if on_result is not None:
            on_result(key, r, results)

    for name in tasks:
        if not st.quiet:
            _log(f"[evals] Starte {name} …")
        try:
            r = run_task(name, model, tok, store, st)
        except Exception as e:  # noqa: BLE001 - je nach Einstellung festhalten und weitermachen
            if not continue_on_error:
                raise
            _log(f"[evals] FEHLER in {name}: {type(e).__name__}: {e}")
            r = _error_result(name, e)
        done(name, r)
    for path in texts:
        base = os.path.basename(path)
        key = f"bpb:{base}"
        k = 2
        while key in results:  # gleiche Dateinamen in verschiedenen Ordnern nicht überschreiben
            key = f"bpb:{base}#{k}"
            k += 1
        t0 = time.time()
        try:
            text = read_text_file(path, text_max_bytes)
            r = evaluate_text(model, tok, text, stride=stride, batch_size=max(1, st.batch_size // 4),
                              max_batch_tokens=st.max_batch_tokens, label=key, quiet=st.quiet)
        except Exception as e:  # noqa: BLE001
            if not continue_on_error:
                raise
            _log(f"[evals] FEHLER in {key}: {type(e).__name__}: {e}")
            r = {"fehler": f"{type(e).__name__}: {e}"}
        r.update({"aufgabe": key, "titel": f"Text {base}", "quelle": [os.path.abspath(path)],
                  "primaer": "bpb", "sekunden": round(time.time() - t0, 2)})
        done(key, r)
    return results


# ============================================================================ Tabelle
def _pct(v: Optional[float]) -> str:
    return "–" if v is None or (isinstance(v, float) and math.isnan(v)) else f"{100 * v:.1f}"


def format_table(results: Dict[str, Dict[str, Any]]) -> str:
    """Deutsche Ergebnistabelle mit Zufallsniveau und Referenzwerten."""
    head = ["Aufgabe", "Metrik", "Aqua 2.0", "n", "Shots", "Zufall"] + REFERENCE_MODELS
    rows: List[List[str]] = []
    shot_mismatch = False
    sampled = False
    failed: List[str] = []
    dash = ["–"] * len(REFERENCE_MODELS)
    for name, r in results.items():
        if "fehler" in r:
            failed.append(f"{name}: {r['fehler']}")
            rows.append([name, "FEHLER", "–", "–", "–", "–"] + dash)
            continue
        if name.startswith("bpb:"):
            m = r["metriken"]
            rows.append([name, "bits/Byte", f"{m['bpb']:.4f}", str(r["n_token"]), "–", "–"] + dash)
            rows.append([name, "PPL (Token)", f"{m['ppl']:.2f}", str(r["n_token"]), "–", "–"] + dash)
            continue
        m = r["metriken"]
        primary = r.get("primaer", "acc")
        metrics = [primary]
        if primary == "acc_norm":
            metrics.append("acc")
        elif primary == "acc":  # MMLU: gleich lange Buchstaben-Antworten, acc_norm wäre identisch
            metrics.append("acc_makro")
        elif primary == "exact_match":
            metrics.append("exact_match_strict")
        n = r.get("n", 0)
        if n < r.get("n_gesamt", n):
            sampled = True
        for met in metrics:
            if met not in m:
                continue
            se = m.get(f"{met}_stderr")
            val = _pct(m[met]) + (f" ± {100 * se:.1f}" if se is not None else "")
            refs = []
            for ref in REFERENCE_MODELS:
                ent = REFERENCES.get(name, {}).get(ref) if met == primary else None
                if ent is None:
                    refs.append("–")
                    continue
                txt = f"{ent[0]} ({ent[1]})"
                if ent[2] is not None and ent[2] != r.get("shots"):
                    txt += " †"
                    shot_mismatch = True
                refs.append(txt)
            n_txt = f"{n}/{r['n_gesamt']}" if n < r.get("n_gesamt", n) else str(n)
            rows.append([name, met, val, n_txt, str(r.get("shots", 0)) + (" chat" if r.get("format") == "chat" else ""),
                         _pct(r.get("zufall"))] + refs)
    widths = [max(len(h), *(len(row[i]) for row in rows)) if rows else len(h) for i, h in enumerate(head)]
    def fmt(row): return "  ".join(c.ljust(w) for c, w in zip(row, widths)).rstrip()
    out = [fmt(head), fmt(["-" * w for w in widths])] + [fmt(row) for row in rows]
    out.append("")
    out.append("Werte in Prozent (außer bits/Byte und PPL); ± = Standardfehler; Zufall = Erwartungswert bei "
               "zufälligem Raten.")
    out.append("acc_norm: Log-Likelihood geteilt durch die Byte-Länge der Antwort; acc_makro: Mittel über die "
               "MMLU-Fächer. Gleichstände zählen anteilig.")
    if sampled:
        out.append("n = a/b: nur eine Stichprobe von a der b Fragen ausgewertet – große Unsicherheit bei kleinem a.")
    if shot_mismatch:
        out.append("† Shot-Anzahl der Referenz unterscheidet sich von diesem Lauf – Werte nur bedingt vergleichbar.")
    out += REFERENCE_NOTES
    trunc = [f"{k} ({r['gekuerzt']})" for k, r in results.items() if r.get("gekuerzt")]
    if trunc:
        out.append("Links gekürzte Kontexte (passten nicht ins Kontextfenster): " + ", ".join(trunc))
    if failed:
        out.append("Fehlgeschlagen (keine Werte):")
        out += [f"  {f}" for f in failed]
    return "\n".join(out)


# ============================================================================ Kommandozeile
def _parse_shots(spec: str) -> Dict[str, int]:
    out = {}
    for part in filter(None, (p.strip() for p in (spec or "").split(","))):
        if "=" not in part:
            raise ValueError(f"--shots erwartet aufgabe=k, nicht '{part}'")
        k, v = part.split("=", 1)
        try:
            out[k.strip()] = int(v)
        except ValueError:
            raise ValueError(f"--shots: '{v.strip()}' ist keine ganze Zahl (in '{part}')") from None
    return out


def parse_tasks(spec: str) -> List[str]:
    names: List[str] = []
    for part in filter(None, (p.strip() for p in (spec or "").split(","))):
        if part == "none":
            continue
        if part == "default":
            names += DEFAULT_TASKS
        elif part == "all":
            names += list(TASKS)
        elif part in TASKS:
            names.append(part)
        else:
            raise ValueError(f"Unbekannte Aufgabe '{part}'.\n" + list_tasks_text())
    return list(dict.fromkeys(names))


def _resolve_device(name: str) -> str:
    if name != "auto":
        return name
    if torch.cuda.is_available():
        return "cuda"
    if getattr(torch.backends, "mps", None) is not None and torch.backends.mps.is_available():
        return "mps"
    return "cpu"


def _resolve_dtype(name: str, device: str):
    if name == "auto":
        if device.startswith("cuda"):  # wie load_model: bf16 nur mit echter Hardware (T4/P100: fp16)
            from .model_torch import default_dtype
            return default_dtype(device)
        return torch.float32
    return {"float32": torch.float32, "fp32": torch.float32, "bfloat16": torch.bfloat16, "bf16": torch.bfloat16,
            "float16": torch.float16, "fp16": torch.float16}[name]


def json_safe(obj: Any) -> Any:
    """NaN/Unendlich -> None und numpy-Skalare -> Python-Zahlen (gültiges JSON nach RFC 8259)."""
    if isinstance(obj, np.generic):
        obj = obj.item()
    if isinstance(obj, float):
        return obj if math.isfinite(obj) else None
    if isinstance(obj, dict):
        return {str(k): json_safe(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [json_safe(v) for v in obj]
    return obj


def write_json(obj: Any, path: str) -> None:
    """Schreibt JSON atomar (erst .tmp, dann umbenennen) und ohne NaN/Infinity."""
    d = os.path.dirname(os.path.abspath(path))
    os.makedirs(d, exist_ok=True)
    tmp = f"{path}.tmp{os.getpid()}"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(json_safe(obj), f, indent=1, ensure_ascii=False, allow_nan=False)
    os.replace(tmp, path)


class _Formatter(argparse.HelpFormatter):
    def add_usage(self, usage, actions, groups, prefix=None):
        return super().add_usage(usage, actions, groups, prefix="Aufruf: " if prefix is None else prefix)


class _Parser(argparse.ArgumentParser):
    """argparse mit deutschen Überschriften und Fehlermeldungen."""

    _DE = ((r"^argument ", "Argument "), (r"unrecognized arguments: ", "unbekannte Argumente: "),
           (r"invalid choice: (.*) \(choose from (.*)\)", r"ungültige Wahl: \1 (erlaubt: \2)"),
           (r"expected one argument", "erwartet einen Wert"),
           (r"invalid (\w+) value: ", r"ungültiger \1-Wert: "),
           (r"the following arguments are required: ", "diese Argumente fehlen: "))

    def error(self, message: str):
        for pat, rep in self._DE:
            message = re.sub(pat, rep, message)
        self.print_usage(sys.stderr)
        self.exit(2, f"{self.prog}: Fehler: {message}\n")


def _positive(typ):
    def conv(v: str):
        try:
            x = typ(v)
        except ValueError:
            raise argparse.ArgumentTypeError(f"keine gültige Zahl: '{v}'")
        if not x > 0:
            raise argparse.ArgumentTypeError(f"muss größer als 0 sein, nicht {v}")
        return x
    return conv


def main(argv: Optional[Sequence[str]] = None) -> int:
    p = _Parser(prog="python -m kern.evals", formatter_class=_Formatter, add_help=False,
                description="Benchmarks für Aqua-2.0-Modelle, Paket kern (Multiple-Choice, GSM8K, HumanEval, bits/Byte).")
    p._optionals.title = "Optionen"
    p.add_argument("-h", "--help", action="help", help="diese Hilfe zeigen und beenden")
    p.add_argument("--model", help="Modellverzeichnis (config.json + params.npz/kern.safetensors + tokenizer.json)")
    p.add_argument("--tokenizer", help="Tokenizer-Datei (Standard: <model>/tokenizer.json)")
    p.add_argument("--tasks", default="default", help="Kommagetrennt; 'default', 'all' oder 'none'")
    p.add_argument("--limit", type=_positive(int), default=None, help="höchstens N Beispiele je Aufgabe")
    p.add_argument("--sample", choices=["random", "first"], default="random",
                   help="bei --limit: Zufallsstichprobe (Standard) oder die ersten N")
    p.add_argument("--seed", type=int, default=1234, help="Zufallswert für Stichprobe und Few-Shot-Auswahl")
    p.add_argument("--chat", action="store_true", help="ChatML-Prompts (Chat-Modell) statt reiner Fortsetzung")
    p.add_argument("--shots", default="", help="Shot-Zahl je Aufgabe, z. B. mmlu=0,gsm8k=8")
    p.add_argument("--num-fewshot", type=int, default=None, help="Shot-Zahl für alle Aufgaben (außer --shots)")
    p.add_argument("--texts", nargs="*", default=[], help="Textdateien für bits-per-byte/Perplexität")
    p.add_argument("--stride", type=_positive(int), default=None,
                   help="Fenster-Schrittweite für --texts (Standard: Kontextlänge)")
    p.add_argument("--text-max-bytes", type=_positive(int), default=None, help="nur die ersten N Bytes jeder Textdatei")
    p.add_argument("--batch-size", type=_positive(int), default=32, help="Sequenzen pro Vorwärtsdurchlauf")
    p.add_argument("--max-batch-tokens", type=_positive(int), default=32768,
                   help="Token pro Vorwärtsdurchlauf (Obergrenze)")
    p.add_argument("--max-new-tokens", type=_positive(int), default=None,
                   help="Generierungslänge (Standard: GSM8K 256, HumanEval 512)")
    p.add_argument("--timeout", type=_positive(float), default=10.0, help="Zeitlimit je HumanEval-Programm in Sekunden")
    p.add_argument("--memory-mb", type=int, default=2048, help="Speicherlimit je HumanEval-Programm (0 = keins)")
    p.add_argument("--device", default="auto", help="auto, cpu, cuda, cuda:1, mps")
    p.add_argument("--dtype", default="auto", choices=["auto", "float32", "fp32", "bfloat16", "bf16", "float16", "fp16"],
                   help="Rechengenauigkeit (Standard: auto = bf16/fp16 auf CUDA, sonst float32)")
    p.add_argument("--cache-dir", default=None, help="Daten-Cache (Standard: ~/.cache/kern/evals)")
    p.add_argument("--offline", action="store_true",
                   help="nichts herunterladen, nur den Cache verwenden (auch per HF_HUB_OFFLINE=1)")
    p.add_argument("--out", default=None, help="Ergebnisse als JSON speichern (nach jeder Aufgabe aktualisiert)")
    p.add_argument("--samples", action="store_true", help="Einzelergebnisse/Generierungen ins JSON schreiben")
    p.add_argument("--stop-on-error", action="store_true",
                   help="beim ersten Fehler abbrechen (Standard: Fehler vermerken und weitermachen)")
    p.add_argument("--quiet", action="store_true", help="keine Fortschrittsmeldungen")
    p.add_argument("--list-tasks", action="store_true", help="Aufgaben auflisten und beenden")
    a = p.parse_args(argv)

    if a.list_tasks:
        print(list_tasks_text())
        return 0
    if not a.model:
        p.error("--model fehlt")
    try:
        tasks = parse_tasks(a.tasks)
        shots = _parse_shots(a.shots)
    except ValueError as e:
        p.error(str(e))
    for k in shots:
        if k not in TASKS:
            p.error(f"--shots: unbekannte Aufgabe '{k}'")
    if not tasks and not a.texts:
        p.error("keine Aufgaben und keine --texts angegeben")
    st = EvalSettings(limit=a.limit, chat=a.chat, shots=shots, num_fewshot=a.num_fewshot, seed=a.seed,
                      sample=a.sample, batch_size=a.batch_size, max_batch_tokens=a.max_batch_tokens,
                      max_new_tokens=a.max_new_tokens, timeout=a.timeout, memory_mb=a.memory_mb,
                      keep_samples=a.samples, quiet=a.quiet)
    try:  # vor dem Laden des Modells: Fehler sofort melden, nicht nach Stunden
        validate_settings(tasks, st, a.texts)
    except (ValueError, FileNotFoundError) as e:
        p.error(str(e))

    from .model_torch import load_model
    device = _resolve_device(a.device)
    dtype = _resolve_dtype(a.dtype, device)
    tok_path = a.tokenizer or os.path.join(a.model, "tokenizer.json")
    if not os.path.exists(tok_path):
        p.error(f"Tokenizer nicht gefunden: {tok_path} (mit --tokenizer angeben)")
    try:
        model, cfg = load_model(a.model, device=device, dtype=dtype)
        tok = Tokenizer.load(tok_path)
    except (OSError, ValueError, KeyError, RuntimeError) as e:
        p.error(f"Modell oder Tokenizer konnte nicht geladen werden: {type(e).__name__}: {e}")
    if tok.vocab_size > cfg.vocab_size:
        p.error(f"Tokenizer ({tok.vocab_size}) ist größer als das Modellvokabular ({cfg.vocab_size})")
    _log(f"[evals] Modell {a.model}: {cfg.num_params() / 1e6:.1f} M Parameter, Kontext {cfg.max_seq_len}, "
         f"Gerät {device}, {str(dtype).replace('torch.', '')}")

    store = DataStore(a.cache_dir, offline=a.offline)
    if "humaneval" in tasks:
        _log("[evals] Hinweis: HumanEval führt vom Modell erzeugten Code aus (eigener Prozess mit Zeit- und "
             "Ressourcengrenzen, aber keine vollständige Isolation: Netzwerk und Dateisystem bleiben erreichbar).")
    t0 = time.time()

    def report(results: Dict[str, Dict[str, Any]], complete: bool) -> Dict[str, Any]:
        return {
            "kern_evals_version": EVALS_VERSION,
            "vollstaendig": complete,
            "datum": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
            "modell": {"pfad": os.path.abspath(a.model), "parameter": cfg.num_params(),
                       "parameter_ohne_embedding": cfg.num_params(include_embeddings=False), "config": cfg.to_dict()},
            "einstellungen": {"chat": a.chat, "limit": a.limit, "auswahl": a.sample, "seed": a.seed,
                              "geraet": device, "dtype": str(dtype).replace("torch.", ""), "batch_size": a.batch_size,
                              "shots": {t: st.shots_for(TASKS[t]) for t in tasks}, "stride": a.stride,
                              "aufgaben": list(tasks), "texte": [os.path.abspath(x) for x in a.texts]},
            "ergebnisse": results,
            "referenzen": {t: {m: {"wert": v[0], "bedingung": v[1]} for m, v in refs.items()}
                           for t, refs in REFERENCES.items()},
            "hinweise": REFERENCE_NOTES,
            "laufzeit_s": round(time.time() - t0, 1),
        }

    def save_partial(_name: str, _r: Dict[str, Any], results: Dict[str, Dict[str, Any]]) -> None:
        if a.out:
            write_json(report(results, complete=False), a.out)

    try:
        results = evaluate(model, tok, tasks, st, texts=a.texts, store=store, stride=a.stride,
                           text_max_bytes=a.text_max_bytes, continue_on_error=not a.stop_on_error,
                           on_result=save_partial)
    except KeyboardInterrupt:
        _log("[evals] Abgebrochen." + (f" Bisherige Ergebnisse stehen in {a.out}." if a.out else ""))
        return 130
    except Exception as e:  # nur mit --stop-on-error
        _log(f"[evals] Fehler: {type(e).__name__}: {e}" + (f" Bisherige Ergebnisse: {a.out}" if a.out else ""))
        return 1
    print(format_table(results))
    if a.out:
        write_json(report(results, complete=True), a.out)
        _log(f"[evals] Ergebnisse gespeichert: {a.out}")
    failed = [k for k, r in results.items() if "fehler" in r]
    if failed:
        _log(f"[evals] {len(failed)} Aufgabe(n) fehlgeschlagen: {', '.join(failed)}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
