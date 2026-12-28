"""Bausteine für Vortrainings-Datenjobs (Kaggle-CPU): robuste Quellen, Filter, Plan-Läufer.

Neu gegenüber ``kaggle/jobs/data_job.py`` (der alte Job bleibt unverändert nutzbar):

* ``ResumableHTTP``: Lesestrom über HTTP, der nach Verbindungsabbrüchen mit einer
  Range-Anfrage an der letzten Byte-Position weiterliest und bei 429/5xx mit Pause
  (``Retry-After`` wird beachtet) erneut fragt. Damit übersteht ein 1-GB-``.json.gz``
  kurze Netzfehler, ohne die Datei zu verlieren.
* Filter je Dokument: Sprache (``metadata.language``, mit schneller Vorprüfung auf den
  Rohbytes und Abbruch, sobald eine nach Sprache sortierte Datei die Sprache verlässt),
  Lizenz (``metadata.license``; nur ausdrücklich erlaubte Lizenzen, NC/ND nie) und
  das Überspringen schon früher verwendeter Dateianfänge (``skip_chars``).
* SVG-Dokumente aus freien Iconify-Sets (npm-Pakete ``@iconify-json/<set>``, Stand vor einem
  Stichtag) und aus OpenClipart (CC0, ``.jsonl.zst``): vollständiges ``<svg viewBox=...>``-Dokument
  mit Kommentar davor, eingerückt wie die SVGs der SFT-Daten, XML-geprüft, ohne Dubletten und
  ohne kaputte Verweise (Verläufe ohne Stopps, ``<use>`` ohne Ziel).
* ``run_plan``: Quellen nacheinander, Tokenisierung in mehreren Prozessen, Token-Obergrenze
  je Quelle, Zeitbudget für den ganzen Job, Fortschritt im Log. Das Manifest wird nach
  JEDEM geschriebenen Shard aktualisiert: Bricht der Job ab, bleibt alles bis zum letzten
  Shard nutzbar.

Ein Plan ist eine Liste von Quellen (dict). Gemeinsame Felder: ``name`` (Dateipräfix der
Shards), ``domain`` (Mischungsdomäne), ``budget_tokens``, ``kind``:

``jsonl``        HF-Datensatz mit ``.json.gz``/``.jsonl.gz``/``.jsonl.zst``-Dateien: ``repo``,
                 ``files``; optional ``languages``, ``stop_on_leave``, ``licenses``
                 (Muster, siehe ``license_ok``), ``skip_chars`` {Datei: Zeichen},
                 ``max_created`` (ISO-Datum, Feld ``created``), ``decontaminate``
                 (["humaneval", "mbpp"]: Kopien der Bewertungsaufgaben verwerfen),
                 ``python3_only`` (nur gültiger Python-3-Code), ``max_chars_per_file``,
                 ``text_field``, ``max_doc_chars``, ``long_docs`` ("truncate"|"skip").
                 Alle Arten: ``curated`` (True: Jugendschutz-Filter kern.safety verwirft nur Eindeutiges; Standard streng),
                 ``batch_docs`` (Dokumente je Tokenizer-Auftrag, Standard 128;
                 kleiner bei langen Dokumenten).
``iconify``      freie Iconify-Sets: ``licenses`` (SPDX), ``exclude_prefixes``,
                 ``max_published`` (ISO-Datum: npm-Stand vor diesem Tag),
                 ``max_icons_per_set``, ``max_icons_by_category`` {Set-Kategorie: Anzahl},
                 ``max_svg_bytes``, optional ``prefixes`` (feste Liste).
``openclipart``  ``repo`` (nyuuzyou/openclipart), ``files``, ``max_svg_bytes``, ``max_created``
                 (ISO-Datum, Feld ``date_created``).

Lokaler Lauf und Prüfung der Ausgabe::

    python -m kern.datajob run --plan plan.json --out /tmp/daten --tokenizer kern/assets/tokenizer.json
    python -m kern.datajob inspect /tmp/daten --tokenizer kern/assets/tokenizer.json
"""
from __future__ import annotations

import argparse
import ast
import email.utils
import fnmatch
import gzip
import hashlib
import http.client
import io
import json
import os
import queue
import re
import signal
import tarfile
import threading
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import zlib
from collections import Counter
from typing import Callable, Dict, Iterable, Iterator, List, Optional, Sequence, Tuple
from xml.etree import ElementTree

import numpy as np

from . import data as kd
from .safety import unsafe_reason

HF = "https://huggingface.co"
NPM = "https://registry.npmjs.org"
JSDELIVR = "https://cdn.jsdelivr.net/npm"
UA = "kern-data/1.0"
RETRY_CODES = frozenset({408, 425, 429, 500, 502, 503, 504})

LOG: Callable[..., None] = print  # der Kaggle-Job ersetzt das durch sein print (Konsole + job.log)


def _log(*a) -> None:
    try:
        LOG(*a, flush=True)
    except TypeError:
        LOG(*a)


# ============================================================================ Netz
def _retry_after(e: urllib.error.HTTPError) -> Optional[float]:
    v = e.headers.get("Retry-After") if e.headers else None
    if not v:
        return None
    try:
        return max(0.0, float(v))
    except ValueError:
        try:
            return max(0.0, email.utils.parsedate_to_datetime(v).timestamp() - time.time())
        except Exception:
            return None


def _backoff(i: int, base: float = 3.0, cap: float = 300.0) -> float:
    return min(cap, base * 2 ** i)


def get_bytes(url: str, retries: int = 8, timeout: int = 120, sleep=time.sleep) -> bytes:
    """GET mit Wiederholung bei 429/5xx und Netzfehlern; 404/403 usw. sofort als Fehler."""
    for i in range(retries + 1):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in RETRY_CODES or i == retries:
                raise
            wait = _retry_after(e) or _backoff(i)
            _log(f"  HTTP {e.code} bei {url} - neuer Versuch in {wait:.0f} s")
        except (urllib.error.URLError, OSError, http.client.HTTPException) as e:
            if i == retries:
                raise
            wait = _backoff(i)
            _log(f"  Netzfehler bei {url}: {e} - neuer Versuch in {wait:.0f} s")
        sleep(wait)
    raise RuntimeError("unerreichbar")


class ResumableHTTP(io.RawIOBase):
    """Lesestrom über HTTP, der nach Abbrüchen per ``Range: bytes=<pos>-`` weiterliest.

    429/5xx und Netzfehler werden mit wachsender Pause wiederholt (höchstens ``retries``
    Fehlversuche hintereinander ohne Fortschritt). Ignoriert der Server Range (Antwort 200
    statt 206), werden die schon gelesenen Bytes übersprungen.
    """

    def __init__(self, url: str, retries: int = 10, timeout: int = 180, sleep=time.sleep):
        super().__init__()
        self.url, self.retries, self.timeout, self.sleep = url, retries, timeout, sleep
        self.pos = 0
        self.total: Optional[int] = None
        self.resp = None
        self.reconnects = 0
        self._open()

    def _open(self) -> None:
        fails = 0
        while True:
            h = {"User-Agent": UA}
            if self.pos:
                h["Range"] = f"bytes={self.pos}-"
            try:
                r = urllib.request.urlopen(urllib.request.Request(self.url, headers=h), timeout=self.timeout)
                code = r.getcode()
                if self.total is None:
                    cr = r.headers.get("Content-Range", "")
                    if "/" in cr and cr.split("/")[-1].strip().isdigit():
                        self.total = int(cr.split("/")[-1])
                    elif code == 200 and r.headers.get("Content-Length", "").isdigit():
                        self.total = int(r.headers["Content-Length"])
                left = self.pos if code == 200 else 0  # Range ignoriert: bis zur Position vorspulen
                if self.pos and code == 206:  # Teilantwort muss genau an der gewünschten Stelle beginnen
                    m = re.match(r"\s*bytes\s+(\d+)-", r.headers.get("Content-Range", ""))
                    start = int(m.group(1)) if m else -1
                    if start < 0 or start > self.pos:
                        r.close()
                        raise IOError(f"Teilantwort ab Byte {start} statt {self.pos}")
                    left = self.pos - start
                while left > 0:
                    b = r.read(min(left, 1 << 20))
                    if not b:
                        raise IOError("Datei kürzer als erwartet")
                    left -= len(b)
                self.resp = r
                return
            except urllib.error.HTTPError as e:
                if e.code == 416 and self.total is not None and self.pos >= self.total:
                    self.resp = io.BytesIO(b"")
                    return
                if e.code not in RETRY_CODES or fails >= self.retries:
                    raise
                wait = _retry_after(e) or _backoff(fails)
                _log(f"  HTTP {e.code} - neuer Versuch in {wait:.0f} s ({os.path.basename(self.url)} ab Byte {self.pos})")
            except (urllib.error.URLError, OSError, http.client.HTTPException) as e:
                if fails >= self.retries:
                    raise
                wait = _backoff(fails)
                _log(f"  Netzfehler {type(e).__name__}: {e} - neuer Versuch in {wait:.0f} s")
            fails += 1
            self.sleep(wait)

    def readable(self) -> bool:
        return True

    def readinto(self, b) -> int:
        fails = 0
        while True:
            try:
                n = self.resp.readinto(b)
                if n == 0 and self.total is not None and self.pos < self.total:
                    raise http.client.IncompleteRead(b"", self.total - self.pos)
                self.pos += n
                return n
            except (OSError, http.client.HTTPException, ValueError) as e:
                fails += 1
                if fails > self.retries:
                    raise
                self.reconnects += 1
                _log(f"  Verbindung abgebrochen bei Byte {self.pos} ({type(e).__name__}) - setze fort")
                try:
                    self.resp.close()
                except Exception:
                    pass
                self.sleep(_backoff(fails - 1, base=2.0, cap=120.0))
                self._open()

    def close(self) -> None:
        try:
            if self.resp is not None:
                self.resp.close()
        finally:
            super().close()


class _Closing:
    """Entpackter Strom, der beim Schließen auch die HTTP-Verbindung schließt."""

    def __init__(self, f, raw):
        self.f, self.raw = f, raw

    def read(self, n: int = -1) -> bytes:
        return self.f.read(n)

    def close(self) -> None:
        try:
            self.f.close()
        finally:
            self.raw.close()


def open_stream(url: str, compression: Optional[str] = None, **kw):
    """Entpackter Lesestrom (gzip/zstd nach Dateiendung oder ``compression``)."""
    raw = io.BufferedReader(ResumableHTTP(url, **kw), 1 << 20)
    path = urllib.parse.urlparse(url).path
    comp = compression or ("gzip" if path.endswith(".gz") else "zstd" if path.endswith(".zst") else None)
    if comp == "gzip":
        return _Closing(gzip.GzipFile(fileobj=raw), raw)  # liest auch mehrteilige gzip-Dateien
    if comp == "zstd":
        try:
            import zstandard
        except ImportError:  # auf Kaggle meist vorhanden, sonst nachinstallieren
            import subprocess
            import sys
            subprocess.run([sys.executable, "-m", "pip", "install", "-q", "zstandard"], check=True)
            import zstandard
        return _Closing(zstandard.ZstdDecompressor().stream_reader(raw, read_across_frames=True), raw)
    return _Closing(raw, raw)


def iter_lines(f, chunk: int = 1 << 22, max_line: Optional[int] = None) -> Iterator[bytes]:
    """Zeilen (ohne \\n) aus einem Bytestrom. Zeilen über ``max_line`` Bytes werden
    verworfen, ohne sie im Speicher zusammenzusetzen."""
    parts: List[bytes] = []
    plen = 0
    drop = False
    while True:
        c = f.read(chunk)
        if not c:
            break
        start = 0
        while True:
            j = c.find(b"\n", start)
            if j < 0:
                tail = c[start:]
                if not drop:
                    parts.append(tail)
                    plen += len(tail)
                    if max_line is not None and plen > max_line:
                        drop, parts, plen = True, [], 0
                break
            if drop:
                drop = False
            else:
                seg = c[start:j]
                if max_line is None or plen + len(seg) <= max_line:
                    yield b"".join(parts) + seg if parts else seg
            parts, plen = [], 0
            start = j + 1
    if parts and not drop:
        rest = b"".join(parts)
        if rest.strip():
            yield rest


# ============================================================================ Lizenzen
# Eindeutig permissive Lizenzen (SPDX). Alles andere – auch leere Angaben – wird verworfen.
PERMISSIVE = frozenset("""
MIT MIT-0 MIT-Modern-Variant X11 ISC 0BSD Unlicense CC0-1.0 WTFPL
BSD-1-Clause BSD-2-Clause BSD-2-Clause-Views BSD-2-Clause-Patent BSD-3-Clause BSD-3-Clause-Clear
BSD-3-Clause-LBNL BSD-3-Clause-Modification BSD-3-Clause-Open-MPI BSD-3-Clause-No-Nuclear-Warranty
BSD-Source-Code BSD-4-Clause BSD-4-Clause-UC
Apache-1.1 Apache-2.0 ECL-2.0 Zlib BSL-1.0 Python-2.0 PSF-2.0 PostgreSQL NCSA UPL-1.0 curl
BlueOak-1.0.0 ICU Unicode-DFS-2016 Unicode-3.0 MS-PL AFL-2.1 AFL-3.0 ZPL-2.1 Artistic-2.0
NIST-Software PHP-3.0 PHP-3.01 OpenSSL
""".split())
CC_BY_SA = ("CC-BY-[0-9]*", "CC-BY-SA-[0-9]*")  # Stack Exchange (Vortraining ok, Namensnennung in der Doku)
ICON_LICENSES = frozenset({"MIT", "Apache-2.0", "ISC", "CC0-1.0", "BSD-2-Clause", "BSD-3-Clause", "Unlicense", "0BSD"})

_CC_RE = re.compile(r"creativecommons\.org/(?:licenses/([a-z-]+)/(\d(?:\.\d)?)|publicdomain/(zero)/(\d\.\d))", re.I)
_NC_ND = re.compile(r"(^|-)(NC|ND)(-|$)", re.I)


def license_ids(value) -> List[List[str]]:
    """Lizenzangabe -> Alternativen, jede eine Liste von IDs, die ALLE gelten.

    ``"MIT,Apache-2.0"`` (mehrere erkannte Lizenzen) -> [["MIT", "Apache-2.0"]];
    ``"MIT OR GPL-2.0"`` -> [["MIT"], ["GPL-2.0"]]; Creative-Commons-Texte mit URL
    (Stack Exchange) -> [["CC-BY-SA-3.0"]]."""
    if value is None:
        return []
    if isinstance(value, (list, tuple)):
        value = ",".join(str(v) for v in value)
    s = str(value).strip()
    if not s:
        return []
    if "creativecommons.org" in s.lower():
        ids = []
        for m in _CC_RE.finditer(s):
            ids.append("CC0-" + m.group(4) if m.group(3) else f"CC-{m.group(1).upper()}-{m.group(2)}")
        return [ids] if ids else [[s]]
    s = s.replace("(", " ").replace(")", " ")
    out = []
    for alt in re.split(r"\s+OR\s+", s):
        ids = [re.sub(r"\s+WITH\s+.*$", "", x).strip() for x in re.split(r"\s*,\s*|\s+AND\s+", alt)]
        ids = [x for x in ids if x]
        if ids:
            out.append(ids)
    return out


def license_ok(value, allowed: Iterable[str]) -> bool:
    """True, wenn eine Alternative nur aus erlaubten Lizenzen besteht. ``allowed`` enthält
    SPDX-IDs oder fnmatch-Muster (z. B. "CC-BY-SA-[0-9]*"). NC/ND-Lizenzen nie."""
    allowed = list(allowed)
    exact = {a for a in allowed if not any(ch in a for ch in "*?[")}
    pats = [a for a in allowed if a not in exact]
    for ids in license_ids(value):
        if all(not _NC_ND.search(i) and (i in exact or any(fnmatch.fnmatchcase(i, p) for p in pats)) for i in ids):
            return True
    return False


# ============================================================================ JSONL-Quellen
_LANG_RE = re.compile(rb'"language":\s*"((?:[^"\\]|\\.)*)"')


def jsonl_texts(lines: Iterable[bytes], stats: Counter, languages: Sequence[str] = (), stop_on_leave: bool = False,
                licenses: Optional[Sequence[str]] = None, skip_chars: int = 0, text_field: str = "text",
                stop: Optional[threading.Event] = None, max_created: Optional[str] = None,
                doc_filter: Optional[Callable[[Dict, str], Optional[str]]] = None) -> Iterator[str]:
    """Texte aus JSON-Zeilen mit Sprach- und Lizenzfilter.

    * ``languages``: nur Dokumente mit ``metadata.language`` in dieser Liste. Die Sprache
      wird zuerst per Regex auf den Rohbytes gelesen (der Schlüssel steht vor dem Text),
      fremde Dokumente werden also gar nicht erst geparst.
    * ``stop_on_leave``: Datei ist nach Sprache sortiert -> aufhören, sobald nach der
      Zielsprache eine andere kommt (spart z. B. 3,7 GB SQL am Ende von stack-edu-0088).
    * ``skip_chars``: die ersten Zeichen passender Dokumente überspringen (genau wie der
      alte Datenjob mit ``max_chars_per_file`` sie gezählt hat), um Dubletten mit älteren
      Datenkerneln zu vermeiden; gezählt wird VOR allen weiteren Filtern, wie damals.
    * ``max_created``: nur Dokumente, deren Feld ``created`` (ISO-Zeit) vor diesem Wert liegt;
      ohne Datum = verworfen (Stack Exchange: Fragen aus der Zeit vor ChatGPT).
    * ``licenses``: Muster für ``license_ok``; fehlende oder leere Lizenz = verworfen. Gibt es
      ``metadata.all_licenses`` (Lizenzen aller Beiträge eines Dokuments), muss jede genannte passen
      (fehlende Einzelangaben wie "None" zählen nicht; es gilt dann ``metadata.license``).
    * ``doc_filter(d, text)``: gibt einen Grund (Zählername) zurück, um das Dokument zu verwerfen.
    """
    langs = {l.encode() for l in languages}
    seen = False
    for line in lines:
        stats["zeilen"] += 1
        if stop is not None and not stats["zeilen"] & 1023 and stop.is_set():
            return
        d = None
        if langs:
            m = _LANG_RE.search(line)
            if m:
                lang = m.group(1)
            else:  # ungewöhnliche Zeile: richtig parsen, kaputte Zeilen zählen nicht als Sprachwechsel
                try:
                    d = json.loads(line)
                except ValueError:
                    stats["json_fehler"] += 1
                    continue
                lang = str((d.get("metadata") or {}).get("language")).encode()
            if lang not in langs:
                stats["andere_sprache"] += 1
                if seen and stop_on_leave:
                    stats["sprachende"] += 1
                    return
                continue
            seen = True
        if d is None:
            try:
                d = json.loads(line)
            except ValueError:
                stats["json_fehler"] += 1
                continue
        t = d.get(text_field)
        if not t:
            stats["leer"] += 1
            continue
        if skip_chars > 0:
            skip_chars -= len(t)
            stats["schon_verwendet"] += 1
            continue
        if max_created is not None:
            created = str(d.get("created") or "")
            if not created or created >= max_created:
                stats["zu_neu"] += 1
                continue
        if licenses is not None:
            meta = d.get("metadata") or {}
            lic = meta.get("license")
            if lic in (None, "") and meta.get("detected_licenses"):
                lic = meta["detected_licenses"]
            ok = license_ok(lic, licenses)
            if ok and isinstance(meta.get("all_licenses"), list):
                # fehlende Einzelangaben ("None", in den Nachtrags-Dateien von Stack Exchange häufig) ändern
                # nichts; jede ausdrücklich genannte Lizenz muss aber passen
                bad = [x for x in meta["all_licenses"] if str(x or "").strip() not in ("", "None", "null")
                       and not license_ok(x, licenses)]
                ok, lic = not bad, (bad[0] if bad else lic)
            if not ok:
                stats["lizenz_abgelehnt"] += 1
                stats["lizenz:" + (str(lic)[:40] or "(leer)")] += 1
                continue
        if doc_filter is not None:
            why = doc_filter(d, t)
            if why:
                stats[why] += 1
                continue
        stats["behalten"] += 1
        yield t


# ============================================================================ Benchmark-Schutz
# Bewertungsaufgaben, die nicht im Vortraining stehen dürfen (kern.evals nutzt HumanEval; der MBPP-Testteil
# ist für die Bewertung zurückgehalten). In Stack-Edu-Python stehen Kopien davon, z. B. ganze Ordner
# "human_eval/" mit Aufgabe und Lösung (Probe 12/2026, stack-edu-0076: 25 Kopien unter 640.870 Dateien).
BENCHMARKS = {"humaneval": ("openai/openai_humaneval", "openai_humaneval/test-00000-of-00001.parquet"),
              "mbpp": ("google-research-datasets/mbpp", "full/test-00000-of-00001.parquet")}
_DEF_RE = re.compile(r"\bdef\s+([A-Za-z_]\w*)\s*\(")
_BENCH_PATH_RE = re.compile(r"human[-_ ]?eval(?!uat)|mbpp", re.I)  # nicht: human_evaluation (Nutzerstudien)


def _norm_ws(s: str) -> str:
    return " ".join(s.split())


def benchmark_markers(humaneval: Iterable[Dict] = (), mbpp: Iterable[Dict] = ()) -> Dict[str, List[str]]:
    """Kennzeichen je Funktionsname: normalisierte Textstücke, die eine Kopie der Aufgabe verraten.
    HumanEval: Docstring-Zeilen und Doctests der Aufgabe, lange Signaturen, Tests (``candidate`` durch
    den Funktionsnamen ersetzt). MBPP-Test: Aufgabentext und Tests."""
    marks: Dict[str, List[str]] = {}
    for r in humaneval:
        name = str(r.get("entry_point") or "")
        if not name:
            continue
        body = str(r.get("prompt") or "").split("def " + name, 1)
        lines = body[1].split("\n") if len(body) > 1 else []
        sig = _norm_ws("def " + name + lines[0]) if lines else ""
        out = [sig] if len(sig) >= 40 else []
        for line in lines[1:]:
            s = _norm_ws(line.strip().strip("\"'"))
            if len(s) >= 25:
                out.append(s)
        for line in str(r.get("test") or "").split("\n"):
            s = _norm_ws(line).replace("candidate", name)
            if s.startswith("assert") and len(s) >= 30:  # kurze wie "assert fib(10) == 55" stehen auch anderswo
                out.append(s)
        marks.setdefault(name, []).extend(out)
    for r in mbpp:
        tests = [str(t) for t in (r.get("test_list") or [])]
        names = _DEF_RE.findall(str(r.get("code") or ""))
        names = [n for n in names if any(n in t for t in tests)] or names[:1]
        out = [_norm_ws(t) for t in tests if len(_norm_ws(t)) >= 20]
        if len(_norm_ws(str(r.get("text") or ""))) >= 25:
            out.append(_norm_ws(str(r["text"])))
        for n in names:
            marks.setdefault(n, []).extend(out)
    return {k: sorted(set(v)) for k, v in marks.items() if v}


def load_benchmark_rows(which: Sequence[str]) -> Tuple[List[Dict], List[Dict]]:
    """Lädt die Bewertungsaufgaben (Parquet von Hugging Face) für ``benchmark_markers``."""
    import pyarrow.parquet as pq
    rows = {}
    for k in which:
        if k not in BENCHMARKS:
            raise ValueError(f"unbekannter Benchmark {k!r}")
        rows[k] = pq.read_table(io.BytesIO(get_bytes(hf_url(*BENCHMARKS[k])))).to_pylist()
    return rows.get("humaneval", []), rows.get("mbpp", [])


def contamination_filter(markers: Dict[str, List[str]]) -> Callable[[Dict, str], Optional[str]]:
    """``doc_filter`` für ``jsonl_texts``: verwirft Dateien aus Benchmark-Ordnern/-Repos
    (``benchmark_pfad``) und Dateien, die eine Bewertungsfunktion definieren und eines ihrer
    Kennzeichen enthalten (``benchmark_treffer``)."""
    names = frozenset(markers)

    def f(d: Dict, text: str) -> Optional[str]:
        meta = d.get("metadata") or {}
        if _BENCH_PATH_RE.search(f"{meta.get('repo_name') or ''}/{meta.get('path') or ''}"):
            return "benchmark_pfad"
        cand = names.intersection(_DEF_RE.findall(text))
        if cand:
            flat = _norm_ws(text)
            if any(s in flat for n in cand for s in markers[n]):
                return "benchmark_treffer"
        return None
    return f


def hf_url(repo: str, file: str) -> str:
    return f"{HF}/datasets/{repo}/resolve/main/{urllib.parse.quote(file)}"


def file_url(src: Dict, file: str) -> str:
    """Download-Adresse einer Datei: HF-Datensatz ``repo`` oder (für Tests) ``base_url``."""
    if src.get("base_url"):
        return src["base_url"].rstrip("/") + "/" + urllib.parse.quote(file)
    return hf_url(src["repo"], file)


def source_jsonl(src: Dict, stats: Counter, stop: threading.Event) -> Iterator[str]:
    name = src["name"]
    doc_filter = None
    if src.get("decontaminate"):  # ohne Benchmark-Liste keine Daten (Fehler bricht nur diese Quelle ab)
        markers = benchmark_markers(*load_benchmark_rows(src["decontaminate"]))
        doc_filter = contamination_filter(markers)
        _log(f"[{name}] Benchmark-Schutz: {', '.join(src['decontaminate'])} ({len(markers)} Funktionen)")
    for f in src["files"]:
        if stop.is_set():
            return
        t0 = time.time()
        fs: Counter = Counter()
        try:
            stream = open_stream(file_url(src, f))
            try:
                it = jsonl_texts(iter_lines(stream), fs, src.get("languages", ()), src.get("stop_on_leave", False),
                                 src.get("licenses"), int(src.get("skip_chars", {}).get(f, 0)),
                                 src.get("text_field", "text"), stop, src.get("max_created"), doc_filter)
                cap = src.get("max_chars_per_file")
                n = 0
                for t in it:
                    if stop.is_set():
                        break
                    yield t
                    n += len(t)
                    if cap and n >= cap:
                        fs["datei_obergrenze"] += 1
                        break
            finally:
                stream.close()
        except Exception as e:  # einzelne Datei nach allen Wiederholungen defekt: überspringen
            fs["datei_fehler"] += 1
            _log(f"[{name}] Datei {f} abgebrochen: {type(e).__name__}: {e}")
        finally:  # läuft auch, wenn Obergrenze/Zeitbudget den Strom mitten in der Datei schließen
            stats.update(fs)
            stats["dateien"] += 1
            top = ", ".join(f"{k[7:]} {v}" for k, v in fs.most_common() if k.startswith("lizenz:"))[:200]
            extra = "".join(f", {fs[k]} {label}" for k, label in (("zu_neu", "zu neu"), ("benchmark_pfad", "Benchmark-Pfad"),
                                                                  ("benchmark_treffer", "Benchmark-Kopie")) if fs[k])
            _log(f"[{name}] {f}: {fs['zeilen']} Zeilen, {fs['behalten']} behalten, {fs['andere_sprache']} andere "
                 f"Sprache, {fs['lizenz_abgelehnt']} Lizenz abgelehnt{(' (' + top + ')') if top else ''}, "
                 f"{fs['schon_verwendet']} schon verwendet{extra}{', Sprachende erreicht' if fs['sprachende'] else ''}, "
                 f"{time.time() - t0:.0f} s")


# ============================================================================ SVG
_TAG_RE = re.compile(r"<[^>]+>|[^<]+")
_DRAW_RE = re.compile(r"<(path|rect|circle|ellipse|polygon|polyline|line|use)\b")


def _num(v) -> str:
    f = round(float(v), 4)
    return str(int(f)) if f == int(f) else repr(f)


_NUM_RE = re.compile(r"-?(?:\d+\.\d*|\.\d+)(?:[eE][-+]?\d+)?")
_ATTR_VAL_RE = re.compile(r'(\s[\w:-]+)="([^"]*)"')
_NO_ROUND = {" id", " href", " xlink:href", " class", " transform", " gradientTransform", " patternTransform",
             " offset", " version"}
# Elemente, deren Zahlen oft Anteile der Objektbox (objectBoundingBox: x1="0.25", width="1.2") oder
# Effekt-Koeffizienten (feColorMatrix values, stdDeviation, baseFrequency) sind: nie runden
_NO_ROUND_ELEMS = re.compile(r"(?:linearGradient|radialGradient|filter|fe[A-Z]\w*|pattern|mask)$")
_ELEM_RE = re.compile(r"<([A-Za-z][\w:.-]*)(\s[^<>]*?)?(/?)>")
_REF_PART_RE = re.compile(r"url\([^)]*\)|#[\w.:-]+")  # Verweise und Farben in Attributwerten bleiben, wie sie sind


def round_svg_numbers(markup: str, decimals: int, style_decimals: int = 2) -> str:
    """Rundet Dezimalzahlen in Attributwerten (Pfade, Koordinaten, Stil) auf ``decimals``
    Nachkommastellen. Unverändert bleiben Transformationen, IDs, Verweise (``url(#a.5)``),
    Verläufe, Filter, Muster und Masken (siehe ``_NO_ROUND_ELEMS``). Zahlen, die nur durch den
    Dezimalpunkt getrennt waren (``1.5.5``), bekommen ein Leerzeichen. ``markup`` ist SVG-Text
    oder eine reine Attributliste (Wurzel-Attribute)."""
    def fmt(m, d, src):
        s0 = m.group(0)
        x = round(float(s0), d)
        out = f"{x:.{d}f}".rstrip("0").rstrip(".") if d > 0 else str(int(x))
        if out in ("-0", ""):
            out = "0"
        prev = src[m.start() - 1] if m.start() > 0 else ""
        if (prev.isdigit() or prev == ".") and not out.startswith("-"):
            out = " " + out  # Trennung bleibt erhalten, auch wenn Punkt oder Minus wegfallen
        return out

    def nums(val, d):
        out, last = [], 0
        for r in _REF_PART_RE.finditer(val):
            seg = val[last:r.start()]
            out += [_NUM_RE.sub(lambda mm: fmt(mm, d, seg), seg), r.group(0)]
            last = r.end()
        seg = val[last:]
        out.append(_NUM_RE.sub(lambda mm: fmt(mm, d, seg), seg))
        return "".join(out)

    def attr(m):
        key, val = m.group(1), m.group(2)
        if key in _NO_ROUND:
            return m.group(0)
        d = max(decimals, style_decimals) if key in (" style", " opacity", " fill-opacity", " stroke-opacity",
                                                       " stop-opacity") else decimals
        return f'{key}="{nums(val, d)}"'

    def elem(m):
        if not m.group(2) or _NO_ROUND_ELEMS.match(m.group(1)):
            return m.group(0)
        return f"<{m.group(1)}{_ATTR_VAL_RE.sub(attr, m.group(2))}{m.group(3)}>"
    if not markup.lstrip().startswith("<"):
        return _ATTR_VAL_RE.sub(attr, markup)
    return _ELEM_RE.sub(elem, markup)


_REF_RE = re.compile(r"""url\(\s*['"]?#([^)'"\s]+)|href="#([^"]+)\"""")
_GRAD_RE = re.compile(r"<(linearGradient|radialGradient)\b([^>]*?)(/>|>(.*?)</\1>)", re.S)


def svg_reference_problem(markup: str) -> Optional[str]:
    """Grund, warum ein SVG kaputte Verweise hat, sonst None: Verweis auf eine fehlende ID,
    Verlauf ohne ``<stop>`` und ohne ``href`` (wird nicht gezeichnet) oder ``<use>``/``<textPath>``
    ohne ``href`` (zeigt nichts). Typisch für Dateien, aus denen ``xlink:href`` entfernt wurde."""
    ids = set(_ID_RE.findall(markup))
    for m in _REF_RE.finditer(markup):
        if (m.group(1) or m.group(2)) not in ids:
            return "verweis_fehlt"
    for m in _GRAD_RE.finditer(markup):
        if "href=" not in m.group(2) and "<stop" not in (m.group(4) or ""):
            return "verlauf_ohne_stops"
    if re.search(r"<(?:use|textPath)\b(?![^>]*href=)", markup):
        return "use_ohne_href"
    return None


def pretty_svg_body(body: str, indent: str = "  ", depth: int = 1) -> Optional[str]:
    """Rückt SVG-Elemente ein (ein Element pro Zeile, Text bleibt in seiner Zeile).
    None, wenn der Inhalt dafür zu ungewöhnlich ist (CDATA, Kommentare)."""
    if "<![CDATA[" in body or "<!--" in body or "<?" in body or re.search(r"<(text|tspan|textPath|style|title)\b", body):
        return None  # Leerraum in Text/CSS ist bedeutsam: dann lieber unverändert
    lines: List[str] = []
    open_inline = False  # letzte Zeile ist ein öffnendes Tag ohne Kinder bzw. mit Text
    for tok in _TAG_RE.findall(body):
        if tok.startswith("</"):
            depth -= 1
            if depth < 1:
                return None
            if open_inline:
                lines[-1] += tok
            else:
                lines.append(indent * depth + tok)
            open_inline = False
        elif tok.startswith("<"):
            lines.append(indent * depth + tok)
            if tok.endswith("/>"):
                open_inline = False
            else:
                depth += 1
                open_inline = True
        else:
            if not tok.strip():
                continue
            if not lines:
                return None
            lines[-1] += tok.strip() if not open_inline else tok
            open_inline = True
    if depth != 1:
        return None
    return "\n".join(lines)


def svg_document(body: str, view_box: str, width: str, height: str, comment: str, extra_attrs: str = "") -> Optional[str]:
    """Vollständiges, XML-geprüftes SVG mit Kommentar davor (None bei kaputtem Inhalt)."""
    comment = comment.replace("--", "-").strip()
    if "xlink:" in body and "xmlns:xlink" not in extra_attrs:
        extra_attrs += ' xmlns:xlink="http://www.w3.org/1999/xlink"'
    head = (f'<svg xmlns="http://www.w3.org/2000/svg"{extra_attrs} viewBox="{view_box}" '
            f'width="{width}" height="{height}">')
    pretty = pretty_svg_body(body)
    for inner in ([pretty] if pretty is not None else []) + [body]:
        doc = f"{head}\n{inner}\n</svg>" if inner.strip() else None
        if doc is None:
            return None
        try:
            ElementTree.fromstring(doc)
        except ElementTree.ParseError:
            continue
        return f"<!-- {comment} -->\n{doc}"
    return None


# Markennamen in UI-Sets (Logos sind keine freien Icons, auch wenn das Set frei lizenziert ist)
_BRANDS = frozenset("""
github gitlab bitbucket google gmail youtube facebook instagram whatsapp twitter tiktok snapchat linkedin
pinterest reddit tumblr telegram discord slack skype microsoft xbox macos android amazon aws ebay paypal
stripe mastercard netflix spotify twitch playstation nintendo dropbox figma adobe photoshop wordpress
mastodon vimeo yahoo uber airbnb shopify firefox vscode docker kubernetes npm javascript typescript vuejs
svelte nodejs html5 css3 bootstrap tailwind jquery linux ubuntu debian fedora redhat centos openai
chatgpt copilot huggingface bitcoin ethereum
""".split())
_BLOCK_NAME = re.compile(r"(^|-)(logo|logos|brand|brands|flag-for|flags)(-|$)|^flag-[a-z]{2,}")
_BLOCK_CATEGORY = re.compile(r"logo|brand|flag|programming", re.I)


def icon_blocked(name: str, category: str = "") -> bool:
    if _BLOCK_NAME.search(name) or (category and _BLOCK_CATEGORY.search(category)):
        return True
    return any(p in _BRANDS for p in name.split("-"))


def select_icon_sets(collections: Dict[str, Dict], licenses=ICON_LICENSES, exclude_prefixes=("ri",)) -> List[str]:
    """Freie Iconify-Sets: Lizenz erlaubt, nicht ausgeblendet, keine Logo-/Flaggen-/Programmier-Sets."""
    out = []
    for p, info in sorted(collections.items()):
        lic = (info.get("license") or {}).get("spdx")
        if p in exclude_prefixes or lic not in licenses or info.get("hidden"):
            continue
        if _BLOCK_CATEGORY.search(info.get("category") or "") or _BLOCK_CATEGORY.search(p) or \
                _BLOCK_CATEGORY.search(info.get("name") or ""):
            continue
        out.append(p)
    return out


def _icon_order(name: str) -> int:
    return zlib.crc32(name.encode())


def iconify_svg_docs(icons: Dict, info: Dict, categories: Optional[Dict[str, List[str]]] = None,
                     max_icons: int = 3000, max_bytes: int = 20000, stats: Optional[Counter] = None,
                     seen: Optional[set] = None) -> Iterator[str]:
    """SVG-Dokumente eines Iconify-Sets (Format von ``icons.json``).

    Kommentar: ``<!-- name: house set: Lucide category: Buildings aliases: home -->``.
    Übersprungen: ausgeblendete, gedrehte/gespiegelte Icons, Logos/Flaggen/Marken, zu
    große und schon gesehene (gleicher Inhalt in einem anderen Set) Icons.
    """
    stats = stats if stats is not None else Counter()
    set_name = (info.get("name") or icons.get("prefix") or "").strip()
    cat_of: Dict[str, str] = {}
    for cat, names in (categories or {}).items():
        for n in names:
            cat_of.setdefault(n, cat)
    aliases: Dict[str, List[str]] = {}
    for a, ad in (icons.get("aliases") or {}).items():
        if set(ad) == {"parent"}:
            aliases.setdefault(ad["parent"], []).append(a)
    dl, dt = icons.get("left", 0), icons.get("top", 0)
    dw, dh = icons.get("width", 16), icons.get("height", 16)
    names = sorted(icons.get("icons", {}), key=lambda n: (_icon_order(n), n))
    kept = 0
    for n in names:
        if kept >= max_icons:
            stats["icon_obergrenze"] += 1
            continue
        ic = icons["icons"][n]
        if ic.get("hidden") or ic.get("rotate") or ic.get("hFlip") or ic.get("vFlip"):
            stats["icon_ausgeblendet_gedreht"] += 1
            continue
        cat = cat_of.get(n, "")
        if icon_blocked(n, cat):
            stats["icon_logo_flagge"] += 1
            continue
        body = ic.get("body", "")
        if not body or len(body) > max_bytes or "<image" in body or "data:" in body:
            stats["icon_zu_gross_bild"] += 1
            continue
        key = hashlib.sha1(body.encode()).digest()[:10]
        if seen is not None and key in seen:
            stats["icon_dublette"] += 1
            continue
        w, h_ = ic.get("width", dw), ic.get("height", dh)
        vb = f"{_num(ic.get('left', dl))} {_num(ic.get('top', dt))} {_num(w)} {_num(h_)}"
        comment = f"name: {n} set: {set_name}"
        if cat:
            comment += f" category: {cat}"
        al = sorted(a for a in aliases.get(n, []) if not icon_blocked(a))[:3]
        if al:
            comment += " aliases: " + ", ".join(al)
        doc = svg_document(body, vb, _num(w), _num(h_), comment)
        if doc is None:
            stats["icon_xml_fehler"] += 1
            continue
        if svg_reference_problem(doc):
            stats["icon_verweis_kaputt"] += 1
            continue
        if seen is not None:
            seen.add(key)
        kept += 1
        stats["icons"] += 1
        yield doc


class IconSetTooNew(Exception):
    """Das Set hat keine npm-Version vor dem Stichtag (``max_published``)."""


def _npm_tarball(pkg: str) -> bytes:
    meta = json.loads(get_bytes(f"{NPM}/{pkg.replace('/', '%2f')}/latest"))
    return get_bytes(meta["dist"]["tarball"], timeout=300)


def npm_version_before(pkg: str, before: str) -> Optional[Tuple[str, str, str]]:
    """Letzte Version von ``pkg``, die vor ``before`` (ISO-Datum, z. B. "2024-06-20") auf npm
    veröffentlicht wurde: (Version, Zeitpunkt, Tarball-Adresse), sonst None. Grundlage ist das
    Feld ``time`` der vollständigen Paketbeschreibung der Registry."""
    doc = json.loads(get_bytes(f"{NPM}/{pkg.replace('/', '%2f')}"))
    times = doc.get("time") or {}
    best = None
    for v, meta in (doc.get("versions") or {}).items():
        t = str(times.get(v) or "")
        url = ((meta or {}).get("dist") or {}).get("tarball")
        if t and url and t < before and (best is None or t > best[1]):
            best = (v, t, url)
    return best


def _tar_json(tgz: bytes, wanted: Sequence[str]) -> Dict[str, Dict]:
    out = {}
    with tarfile.open(fileobj=io.BytesIO(tgz), mode="r:gz") as t:
        for m in t.getmembers():
            base = m.name.split("/", 1)[-1]
            if base in wanted and m.isfile():
                out[base] = json.loads(t.extractfile(m).read())
    return out


def iconify_collections() -> Dict[str, Dict]:
    """Liste aller Iconify-Sets mit Lizenz und Kategorie (npm @iconify/collections)."""
    try:
        return _tar_json(_npm_tarball("@iconify/collections"), ["collections.json"])["collections.json"]
    except Exception as e:
        _log(f"  @iconify/collections über npm fehlgeschlagen ({e}) - versuche jsDelivr")
        return json.loads(get_bytes(f"{JSDELIVR}/@iconify/json/collections.json"))


def fetch_icon_set(prefix: str, before: Optional[str] = None) -> Tuple[Dict, Dict, Dict, Dict]:
    """(icons, info, categories, Stand) eines Sets aus npm ``@iconify-json/<prefix>``.

    Mit ``before`` (ISO-Datum) wird die letzte vor diesem Tag veröffentlichte Version geladen;
    gibt es keine, folgt ``IconSetTooNew``. Fällt nur der Tarball aus, kommt dieselbe Version
    über jsDelivr; ohne Versionsliste gibt es mit Stichtag keinen Ersatzweg (sonst käme der
    neueste Stand). ``Stand`` = {"version", "published"}."""
    pkg = f"@iconify-json/{prefix}"
    ver, published = "", ""
    try:
        if before:
            hit = npm_version_before(pkg, before)
            if hit is None:
                raise IconSetTooNew(f"{pkg}: keine Version vor {before}")
            ver, published, url = hit
        else:
            meta = json.loads(get_bytes(f"{NPM}/{pkg.replace('/', '%2f')}/latest"))
            ver, url = str(meta.get("version") or ""), meta["dist"]["tarball"]
        files = _tar_json(get_bytes(url, timeout=300), ["icons.json", "info.json", "metadata.json"])
        return (files["icons.json"], files.get("info.json", {}), (files.get("metadata.json") or {}).get("categories") or {},
                {"version": ver, "published": published})
    except IconSetTooNew:
        raise
    except Exception as e:
        if before and not ver:
            raise
        _log(f"  {pkg} über npm fehlgeschlagen ({e}) - versuche jsDelivr")
        if ver:
            base = f"{JSDELIVR}/{pkg}@{ver}"
            icons, info = json.loads(get_bytes(base + "/icons.json")), json.loads(get_bytes(base + "/info.json"))
            try:
                cats = json.loads(get_bytes(base + "/metadata.json")).get("categories") or {}
            except Exception:
                cats = {}
            return icons, info, cats, {"version": ver, "published": published}
        d = json.loads(get_bytes(f"{JSDELIVR}/@iconify/json/json/{prefix}.json"))
        return d, d.get("info", {}), d.get("categories") or {}, {"version": "", "published": ""}


def source_iconify(src: Dict, stats: Counter, stop: threading.Event, attribution: List[Dict]) -> Iterator[str]:
    """Icons aus freien Iconify-Sets. Mit ``max_published`` (ISO-Datum) nur der npm-Stand vor
    diesem Tag: Sets ohne so alte Version fallen weg (``set_zu_neu``), und Lizenz, Name und
    Urheber kommen aus der ``info.json`` genau dieses Stands, nicht aus der heutigen Liste."""
    name = src["name"]
    allowed = frozenset(src.get("licenses", ICON_LICENSES))
    before = src.get("max_published")
    coll = iconify_collections()
    prefixes = src.get("prefixes") or select_icon_sets(coll, allowed, tuple(src.get("exclude_prefixes", ("ri",))))
    _log(f"[{name}] {len(prefixes)} freie Icon-Sets ausgewählt (von {len(coll)})"
         + (f", Stand vor {before}" if before else ""))
    seen: set = set()
    too_new: List[str] = []
    for i, p in enumerate(prefixes):
        if stop.is_set():
            return
        info0 = coll.get(p, {})
        if (info0.get("license") or {}).get("spdx") not in allowed:
            stats["set_lizenz_abgelehnt"] += 1
            continue
        try:
            icons, info, cats, ver = fetch_icon_set(p, before)
        except IconSetTooNew:
            stats["set_zu_neu"] += 1
            too_new.append(p)
            continue
        except Exception as e:
            stats["set_fehler"] += 1
            _log(f"[{name}] Set {p} übersprungen: {e}")
            continue
        # Lizenz des geladenen Stands; fehlt sie dort, wird das Set nicht verwendet
        if (info.get("license") or {}).get("spdx") not in allowed:
            stats["set_lizenz_abgelehnt"] += 1
            continue
        if _BLOCK_CATEGORY.search(info.get("category") or "") or _BLOCK_CATEGORY.search(info.get("name") or ""):
            stats["set_logo_flagge"] += 1
            continue
        category = info0.get("category") or info.get("category") or ""  # heutige Kategorienamen für die Obergrenzen
        info = {**info0, **info}
        cap = int((src.get("max_icons_by_category") or {}).get(category, src.get("max_icons_per_set", 3000)))
        # Herkunft festhalten, sobald das erste Icon des Sets geliefert wird (auch wenn die Obergrenze mitten
        # im Set greift, steht das Set in sources.json)
        entry = {"set": p, "name": info.get("name"), "license": (info.get("license") or {}).get("spdx"),
                 "license_url": (info.get("license") or {}).get("url"), "author": (info.get("author") or {}).get("name"),
                 "url": (info.get("author") or {}).get("url"), "version": ver.get("version"),
                 "published": ver.get("published"), "icons": 0}
        for doc in iconify_svg_docs(icons, info, cats, cap, int(src.get("max_svg_bytes", 20000)), stats, seen):
            if not entry["icons"]:
                attribution.append(entry)
                stats["sets"] += 1
            entry["icons"] += 1
            yield doc
        if (i + 1) % 20 == 0 or i + 1 == len(prefixes):
            _log(f"[{name}] {i + 1}/{len(prefixes)} Sets, {stats['icons']} Icons")
    if too_new:
        _log(f"[{name}] {len(too_new)} Sets ohne npm-Stand vor {before}: {', '.join(too_new)}")


# --- OpenClipart (CC0)
_OC_DROP_ELEMS = re.compile(r"<(metadata|title|desc|sodipodi:namedview)\b[^>]*?(/>|>.*?</\1>)", re.S)
_OC_DROP_ATTRS = re.compile(r'\s(?:sodipodi|inkscape):[\w.-]+="[^"]*"|\sxmlns:(?:rdf|dc|cc|sodipodi|inkscape|ns\d*)="[^"]*"'
                            r'|\sversion="[^"]*"')
_ID_RE = re.compile(r'\sid="([^"]*)"')
_ROOT_RE = re.compile(r"^\s*(?:<\?xml[^>]*\?>\s*)?(?:<!DOCTYPE[^>]*>\s*)?<svg\b([^>]*)>(.*)</svg>\s*$", re.S)


def clean_clipart_svg(svg: str) -> Optional[Tuple[str, str]]:
    """Säubert ein OpenClipart-SVG: Metadaten (RDF, Inkscape) und unbenutzte IDs raus.
    Rückgabe (Wurzel-Attribute, Inhalt) oder None."""
    m = _ROOT_RE.match(svg)
    if not m:
        return None
    attrs, body = m.group(1), m.group(2)
    body = _OC_DROP_ELEMS.sub("", body)
    attrs = _OC_DROP_ATTRS.sub("", attrs)
    body = _OC_DROP_ATTRS.sub("", body)
    body = re.sub(r"-inkscape-[\w-]+:[^;\"]*;?", "", body)  # Inkscape-Eigenschaften in style="..."
    used = set(re.findall(r"#([\w.:-]+)", attrs + body))  # jede Form von Verweis: url(#a), href="#a", url('#a')

    def drop_id(mm):
        return mm.group(0) if mm.group(1) in used else ""
    attrs, body = _ID_RE.sub(drop_id, attrs), _ID_RE.sub(drop_id, body)
    body = re.sub(r"<defs\b[^>]*>\s*</defs>|<defs\b[^>]*/>", "", body)
    if "sodipodi:" in body or "inkscape:" in body:
        return None
    return attrs, body


def _attr(attrs: str, key: str) -> Optional[str]:
    m = re.search(r'(?:^|\s)' + key + r'="([^"]*)"', attrs)
    return m.group(1) if m else None


# Hinweise auf KI-Bilder in Titel, Beschreibung oder Schlagwörtern (z. B. "Created with AI", "made by an ai")
_AI_HINT_RE = re.compile(r"\b(?:ai[- ]?generated|ai[- ]?art|aiart|midjourney|dall[- ]?e|stable ?diffusion|chat ?gpt|"
                         r"openai|gpt-?\d|generative ai|text-to-image|adobe firefly|bing image|craiyon|nightcafe|"
                         r"(?:created|made|generated|drawn) (?:with|by|using) (?:an? )?ai)\b", re.I)


def openclipart_doc(rec: Dict, max_bytes: int = 20000, stats: Optional[Counter] = None,
                    max_created: Optional[str] = None) -> Optional[str]:
    """Ein OpenClipart-Eintrag als Dokument ``<!-- title: ... tags: ... -->`` + SVG (oder None).
    ``max_created``: nur Einträge mit ``date_created`` vor diesem Tag (ohne Datum = verworfen);
    Einträge mit Hinweis auf KI-Erzeugung fallen immer weg."""
    stats = stats if stats is not None else Counter()
    svg = rec.get("svg_content") or ""
    if str(rec.get("license", "")).upper().replace("-", "").replace(" ", "") not in ("CC0", "CC01.0", "CC010"):
        stats["clip_lizenz"] += 1
        return None
    if max_created is not None:
        created = str(rec.get("date_created") or "")
        if not created or created >= max_created:
            stats["clip_zu_neu"] += 1
            return None
    tags = [t for t in (rec.get("tags") or []) if isinstance(t, str)]
    if _AI_HINT_RE.search(" ".join([str(rec.get("title") or ""), str(rec.get("description") or "")] + tags)):
        stats["clip_ki"] += 1
        return None
    if not svg or len(svg.encode()) > max_bytes:
        stats["clip_zu_gross"] += 1
        return None
    if any(t.endswith("_issue") or t in ("bitmap", "remixed bitmap") for t in tags):
        stats["clip_markiert"] += 1
        return None
    tags = [t for t in tags if not re.search(r"\d{4,}", t) and len(t) <= 40]  # z. B. "remix 211413" weg
    if "<image" in svg or "data:" in svg or "<script" in svg or "<foreignObject" in svg or not _DRAW_RE.search(svg):
        stats["clip_bild_leer"] += 1
        return None
    c = clean_clipart_svg(svg)
    if c is None:
        stats["clip_xml_fehler"] += 1
        return None
    attrs, body = c
    vb = _attr(attrs, "viewBox")
    w, h = _attr(attrs, "width"), _attr(attrs, "height")
    if not vb:
        try:
            vb = f"0 0 {_num(re.sub(r'[a-z%]+$', '', w))} {_num(re.sub(r'[a-z%]+$', '', h))}"
        except (TypeError, ValueError):
            stats["clip_xml_fehler"] += 1
            return None
    try:
        parts = [float(x) for x in vb.replace(",", " ").split()]
        assert len(parts) == 4 and parts[2] > 0 and parts[3] > 0
    except (ValueError, AssertionError):
        stats["clip_xml_fehler"] += 1
        return None
    vb = " ".join(_num(x) for x in parts)
    # Koordinaten auf eine sinnvolle Genauigkeit runden (spart viele Ziffern-Token); bei skalierten
    # Gruppen vorsichtiger, weil sich Rundungsfehler dort vergrößern
    import math
    dec = max(0, min(3, 3 - int(math.floor(math.log10(max(parts[2], parts[3]))))))
    if "scale(" in body or "matrix(" in body or "objectBoundingBox" in body:
        dec = 3  # skalierte Gruppen bzw. Inhalte in Anteilen der Objektbox (0..1)
    body = round_svg_numbers(body, dec)
    attrs = round_svg_numbers(attrs, dec)
    # weitere Wurzel-Attribute (z. B. xmlns:xlink für <use>) behalten, Größe aus der viewBox
    keep = re.sub(r'\s(?:xmlns|viewBox|width|height|x|y|preserveAspectRatio|class|enable-background|xml:space)="[^"]*"',
                  "", " " + attrs).strip()
    extra = (" " + keep) if keep else ""
    title = re.sub(r"\s+", " ", str(rec.get("title") or "")).strip()[:120]
    tag_s = ", ".join(dict.fromkeys(t.strip() for t in tags if t.strip()))[:200]
    comment = f"title: {title}" + (f" tags: {tag_s}" if tag_s else "")
    doc = svg_document(body, vb, _num(parts[2]), _num(parts[3]), comment, extra)
    if doc is None:
        stats["clip_xml_fehler"] += 1
        return None
    # Im Datensatz fehlen die xlink:href-Verweise (beim Verkleinern entfernt): Verläufe ohne eigene
    # Stopps und <use> zeigen dann nichts an. Solche Bilder sind kaputt und werden nicht gelernt.
    why = svg_reference_problem(doc)
    if why:
        stats["clip_" + why] += 1
        return None
    stats["cliparts"] += 1
    return doc


def source_openclipart(src: Dict, stats: Counter, stop: threading.Event) -> Iterator[str]:
    name, max_b = src["name"], int(src.get("max_svg_bytes", 20000))
    for f in src["files"]:
        if stop.is_set():
            return
        t0, c0 = time.time(), stats["cliparts"]
        try:
            stream = open_stream(file_url(src, f))
            try:
                # JSON-Zeile ist wegen Escapes länger als das SVG: großzügige Grenze, Rest ungeparst verwerfen
                for line in iter_lines(stream, max_line=3 * max_b + 20000):
                    if stop.is_set():
                        break
                    stats["zeilen"] += 1
                    try:
                        rec = json.loads(line)
                    except ValueError:
                        stats["json_fehler"] += 1
                        continue
                    doc = openclipart_doc(rec, max_b, stats, src.get("max_created"))
                    if doc:
                        yield doc
            finally:
                stream.close()
        except Exception as e:
            stats["datei_fehler"] += 1
            _log(f"[{name}] Datei {f} abgebrochen: {type(e).__name__}: {e}")
        finally:
            stats["dateien"] += 1
            _log(f"[{name}] {f}: {stats['cliparts'] - c0} Cliparts erzeugt, {time.time() - t0:.0f} s")


# ============================================================================ Plan-Läufer
class _Stop(Exception):
    pass


def source_texts(src: Dict, stats: Counter, stop: threading.Event, attribution: List[Dict]) -> Iterator[str]:
    kind = src.get("kind", "jsonl")
    if kind == "jsonl":
        return source_jsonl(src, stats, stop)
    if kind == "iconify":
        return source_iconify(src, stats, stop, attribution)
    if kind == "openclipart":
        return source_openclipart(src, stats, stop)
    raise ValueError(f"unbekannte Art {kind!r} in Quelle {src.get('name')}")


def _producer(src: Dict, q: "queue.Queue", stop: threading.Event, stats: Counter, attribution: List[Dict],
              batch_docs: int) -> None:
    max_chars = int(src.get("max_doc_chars", 100_000))
    long_docs = src.get("long_docs", "truncate")

    def put(item):
        while not stop.is_set():
            try:
                q.put(item, timeout=1.0)
                return
            except queue.Full:
                pass
        raise _Stop()
    batch: List[str] = []
    gen = None
    try:
        gen = source_texts(src, stats, stop, attribution)
        for t in gen:
            if stop.is_set():
                break
            t = unicodedata.normalize("NFC", t)
            if len(t) > max_chars:
                if long_docs == "skip":
                    stats["zu_lang"] += 1
                    continue
                t = t[:max_chars]
                stats["gekuerzt"] += 1
            batch.append(t)
            if len(batch) >= batch_docs:
                put(("texts", batch))
                batch = []
        if batch:
            put(("texts", batch))
    except _Stop:
        return
    except Exception as e:  # Quelle kaputt: bisherige Shards bleiben gültig
        stats["quellen_fehler"] += 1
        _log(f"[{src['name']}] Fehler in der Quelle: {type(e).__name__}: {e}")
    finally:
        if gen is not None and hasattr(gen, "close"):
            try:
                gen.close()  # schließt Downloads und schreibt die Dateistatistik
            except Exception:
                pass
        try:
            q.put(("done", None), timeout=5)
        except queue.Full:
            pass


def python3_ok(text: str) -> bool:
    """True, wenn der Text gültiger Python-3-Code ist (nur Parsen, nichts wird ausgeführt).
    Fällt bei Python-2-Code (``print x``, ``except E, e``), Tab-Mischungen und Bruchstücken."""
    import warnings
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")  # z. B. SyntaxWarning für "\d" in normalen Zeichenketten
            compile(text, "<doc>", "exec", flags=ast.PyCF_ONLY_AST, dont_inherit=True)
        return True
    except (SyntaxError, ValueError, MemoryError, RecursionError, OverflowError):
        return False


def _encode_checked(texts: List[str], check: Optional[str] = None,
                    curated: bool = False) -> Tuple[List[np.ndarray], int, int]:
    """Tokenizer-Auftrag (im Arbeitsprozess): Jugendschutz-Filter (kern.safety), optional ``check="python3"``, dann Token.
    Rückgabe (Token-Arrays der behaltenen Dokumente, Zahl kein-Python-3, Zahl vom Jugendschutz verworfen)."""
    safe = [t for t in texts if unsafe_reason(t, curated=curated) is None]
    keep = [t for t in safe if python3_ok(t)] if check == "python3" else safe
    return kd._encode_docs(keep), len(safe) - len(keep), len(texts) - len(safe)


def run_source(pool, src: Dict, out_dir: str, shard_tokens: int, deadline: Optional[float], stop_all: threading.Event,
               attribution: List[Dict], prefix: str = "", log_every_s: float = 60.0, batch_docs: int = 128) -> Dict:
    name, domain, budget = src["name"], src["domain"], int(float(src["budget_tokens"]))
    check = "python3" if src.get("python3_only") else None
    curated = bool(src.get("curated"))
    w = kd.ShardWriter(out_dir, prefix + name, domain, shard_tokens=shard_tokens)
    stats: Counter = Counter()
    q: "queue.Queue" = queue.Queue(maxsize=32)
    stop = threading.Event()
    th = threading.Thread(target=_producer, args=(src, q, stop, stats, attribution, int(src.get("batch_docs", batch_docs))),
                          daemon=True)
    t0 = last = time.time()
    _log(f"[{name}] Start (Domäne {domain}, Obergrenze {budget / 1e6:.0f}M Token)")
    th.start()
    pending: List = []  # (async-Ergebnis, Zeichenzahl)
    docs = 0
    n_written = 0
    done_chars = 0
    reason = "Quelle erschöpft"

    def drain(force: bool = False) -> None:
        nonlocal docs, n_written, done_chars
        while pending and (force or pending[0][0].ready()):
            res, nch = pending.pop(0)
            arrs, bad, unsafe = res.get()
            for a in arrs:
                w.add(a)
                docs += 1
            if bad:
                stats["kein_python3"] += bad
            if unsafe:
                stats["jugendschutz"] += unsafe
            done_chars += nch
            if len(w.shards) > n_written:  # neuer Shard auf Platte -> Manifest sofort nachziehen
                kd.write_manifest(out_dir, w.shards[n_written:])
                n_written = len(w.shards)
    if budget <= 0:
        reason = "Obergrenze 0"
    else:
        while True:
            if w.total >= budget:
                reason = "Obergrenze erreicht"
                break
            if stop_all.is_set():
                reason = "Abbruchsignal"
                break
            if deadline is not None and time.time() > deadline:
                reason = "Zeitbudget erreicht"
                break
            try:
                kind, val = q.get(timeout=5.0)
            except queue.Empty:
                drain()
                continue
            if kind == "done":
                break
            # Obergrenze nicht weit überschreiten: unterwegs befindliche Token schätzen (vor dem ersten
            # Ergebnis vorsichtig mit 1 Zeichen je Token: SVG hat nur ~1,2, Code ~3)
            cpt = done_chars / w.total if w.total else 1.0
            if w.total + sum(n for _, n in pending) / cpt >= budget:
                drain(force=True)
                if w.total >= budget:
                    reason = "Obergrenze erreicht"
                    break
            pending.append((pool.apply_async(_encode_checked, (val, check, curated)), sum(len(t) for t in val)))
            if len(pending) > 12:
                pending[0][0].wait()
            drain()
            if time.time() - last > log_every_s:
                last = time.time()
                rate = w.total / max(1e-9, last - t0)
                eta = (budget - w.total) / rate / 60 if rate > 0 else float("inf")
                _log(f"[{name}] {w.total / 1e6:.0f}M / {budget / 1e6:.0f}M Token, {docs} Dok., {rate / 1e3:.0f}k Tok/s, "
                     f"Rest höchstens {eta:.0f} min")
    stop.set()
    drain(force=True)
    th.join(timeout=60)  # Quelle schließt ihre Downloads und schreibt die Dateistatistik
    shards = w.close()
    if len(shards) > n_written:
        kd.write_manifest(out_dir, shards[n_written:])
    dt = time.time() - t0
    _log(f"[{name}] fertig ({reason}): {w.total / 1e6:.1f}M Token, {docs} Dokumente, {len(shards)} Shards, {dt:.0f} s")
    return {"domain": domain, "tokens": int(w.total), "docs": docs, "shards": len(shards), "seconds": round(dt, 1),
            "reason": reason, "stats": dict(stats)}


def _worker_init(tok_path: str) -> None:
    """Tokenizer-Prozess: Standardverhalten für SIGTERM (Pool.terminate muss ihn beenden können);
    Warnungen beim Parsen fremden Codes (SyntaxWarning) würden sonst das Log fluten.

    Eigene Prozessgruppe: Ein SIGTERM an die ganze Gruppe (``timeout``, Container-Stopp) trifft so nur
    den Hauptprozess, der sauber abschließt. Sonst stirbt ein wartender Arbeitsprozess, während er die
    Sperre der Auftragswarteschlange hält, und ``Pool.terminate()`` hängt für immer. Stirbt der
    Hauptprozess hart, enden die Arbeitsprozesse von selbst (Warteschlange geschlossen)."""
    import warnings
    warnings.simplefilter("ignore")
    try:
        os.setpgrp()
    except OSError:
        pass
    signal.signal(signal.SIGTERM, signal.SIG_DFL)
    signal.signal(signal.SIGINT, signal.SIG_IGN)
    kd._init_worker(tok_path)


def run_plan(plan: Sequence[Dict], out_dir: str, tok_path: str, workers: int = 4, time_budget_s: Optional[float] = None,
             shard_tokens: int = 100_000_000, prefix: str = "", log_every_s: float = 60.0,
             extra_manifest: Optional[Dict] = None, max_total_tokens: Optional[float] = None) -> Dict:
    """Führt einen Plan aus (Quellen nacheinander). Rückgabe und ``summary.json``: Token,
    Dokumente, Laufzeit und Filterzähler je Quelle. ``sources.json`` hält die Herkunft
    (Datensätze, Dateien, Icon-Sets mit Lizenz und Urheberangabe) für die Doku fest.
    ``max_total_tokens`` deckelt die Summe über alle Quellen (Plattenplatz: 2 Byte je Token)."""
    import multiprocessing as mp
    os.makedirs(out_dir, exist_ok=True)
    t_start = time.time()
    deadline = t_start + time_budget_s if time_budget_s else None
    stop_all = threading.Event()
    summary: Dict[str, Dict] = {}
    attribution: List[Dict] = []

    def save():
        with open(os.path.join(out_dir, "summary.json"), "w") as f:
            json.dump(summary, f, indent=1, ensure_ascii=False)
        srcs = [{k: v for k, v in s.items() if k in ("name", "domain", "kind", "repo", "files", "languages", "licenses",
                                                      "max_published", "max_created", "decontaminate", "python3_only")}
                for s in plan]
        with open(os.path.join(out_dir, "sources.json"), "w") as f:
            json.dump({"sources": srcs, "icon_sets": attribution}, f, indent=1, ensure_ascii=False)
    ctx = mp.get_context("fork")
    old_handler = None
    with ctx.Pool(workers, initializer=_worker_init, initargs=(tok_path,)) as pool:
        if threading.current_thread() is threading.main_thread():
            def _sig(signum, frame):
                _log(f"Signal {signum} - beende sauber (aktueller Shard wird noch geschrieben)")
                stop_all.set()
            try:
                old_handler = signal.signal(signal.SIGTERM, _sig)  # erst nach dem Start der Tokenizer-Prozesse
            except (ValueError, OSError):
                pass
        for src in plan:
            if stop_all.is_set() or (deadline is not None and time.time() > deadline):
                summary[src["name"]] = {"domain": src["domain"], "tokens": 0, "reason": "nicht gestartet (Zeit/Signal)"}
                _log(f"[{src['name']}] nicht gestartet: Zeitbudget erreicht oder Abbruchsignal")
                continue
            if max_total_tokens is not None:
                left = int(max_total_tokens) - sum(int(v.get("tokens", 0)) for v in summary.values())
                if left < int(float(src["budget_tokens"])):
                    _log(f"[{src['name']}] Obergrenze auf {max(0, left) / 1e6:.0f}M gesenkt (Gesamtgrenze)")
                    src = {**src, "budget_tokens": max(0, left)}
            try:
                summary[src["name"]] = run_source(pool, src, out_dir, shard_tokens, deadline, stop_all, attribution,
                                                  prefix, log_every_s)
            except Exception as e:  # sollte nicht vorkommen; nächste Quelle trotzdem versuchen
                _log(f"[{src['name']}] abgebrochen: {type(e).__name__}: {e}")
                summary[src["name"]] = {"domain": src["domain"], "tokens": 0, "reason": f"Fehler: {e}"}
            save()
        if old_handler is not None:
            signal.signal(signal.SIGTERM, old_handler)
    kd.write_manifest(out_dir, [], extra_manifest)
    save()
    dom: Dict[str, int] = {}
    for s in summary.values():
        dom[s["domain"]] = dom.get(s["domain"], 0) + int(s.get("tokens", 0))
    _log("Token je Domäne: " + ", ".join(f"{k} {v / 1e6:.1f}M" for k, v in dom.items()) +
         f" - Gesamtzeit {(time.time() - t_start) / 60:.1f} min")
    return summary


# ============================================================================ Plan aqua-data-code2
EDU = "common-pile/stackv2_edu_filtered"
SE_FILES = {"unix.stackexchange.com": 2, "askubuntu.com": 3, "serverfault.com": 3, "superuser.com": 3}
# Iconify-Sets nur im npm-Stand vor diesem Tag (Erscheinen von Claude 3.5 Sonnet; ab da erzeugen
# Sprachmodelle brauchbare SVG-Icons). Viele seit 2025 aufgenommene Sets sind ganz oder teilweise
# mit Sprachmodellen gemacht, z. B. "Energy Icons" (README: "extended with Claude"), "IconMind"
# ("written, not drawn") und die 27 "with icons"-Sets ("generated drawing").
ICON_CUTOFF = "2024-06-20"
# Stack Exchange: nur Fragen von vor ChatGPT (30.11.2022); danach tauchten auf den Seiten
# KI-Antworten auf, trotz Verbots nicht alle erkannt
SE_MAX_CREATED = "2022-12-01"
# OpenClipart: nur Bilder von vor den großen Bildgeneratoren (Midjourney/DALL-E 2 ab Juli 2022); seit 2023
# stehen dort Uploads wie "Created with AI" (Stichprobe openclipart_17: 595 von 8.561 Einträgen ab 2023)
CLIPART_MAX_CREATED = "2022-07-01"


def code2_plan(shell: float, py2: float, se: float, svg: float, clipart: float) -> List[Dict]:
    """Plan des Datenkernels ``aqua-data-code2`` (Obergrenzen in Token je Quelle).

    Reihenfolge: kleine, schnelle Quellen zuerst; Python zuletzt, weil es nur bis zur
    Obergrenze aufgefüllt wird (bei knapper Zeit fehlt dann nur Python-Code).
    Sprachgrenzen in Stack-Edu (Dateien sind nach Sprache sortiert, geprüft 12/2026 durch
    Lesen der ganzen Randdateien): 0072 = PHP, dann Python; 0073-0083 Python; 0084 = Python,
    dann Ruby; 0086 = Rust, dann Shell; 0087 nur Shell; 0088 = Shell, dann SQL, dann Swift;
    0089 beginnt mit Swift (keine Shell mehr). Schon in älteren Datenkerneln verwendet und
    hier übersprungen: die ersten 80M Zeichen Shell aus 0087/0088 (kern-data-extra, code_x)
    und die ersten 95M Zeichen aus 0075/0084 (kern-data-code, code).

    Schutz vor Modell-Ausgaben: Icon-Sets im Stand vor ``ICON_CUTOFF``, Stack Exchange nur mit
    Fragen vor ``SE_MAX_CREATED``, Cliparts nur vor ``CLIPART_MAX_CREATED`` und ohne KI-Hinweis.
    Python: ohne Kopien von HumanEval und MBPP-Test (Bewertung) und nur gültiger Python-3-Code
    (etwa 7 % der Dateien sind Python 2 oder kaputt).
    """
    return [
        # freie Iconify-Sets über npm (@iconify-json/<set>), Lizenz je Set geprüft, ohne Remix Icon ("ri"),
        # ohne Logo-/Flaggen-/Programmier-Sets und ohne ausgeblendete (veraltete, doppelte) Sets
        # Obergrenzen je Set: einfarbige UI-Sets bis 2000 Icons; bunte, detailreiche Sets und Emoji sind sehr
        # tokenreich und einander ähnlich -> deutlich weniger
        {"name": "icons", "domain": "svg", "kind": "iconify", "licenses": sorted(ICON_LICENSES),
         "exclude_prefixes": ["ri"], "max_published": ICON_CUTOFF, "max_icons_per_set": 2000,
         "max_icons_by_category": {"UI Multicolor": 200, "High Detail Multicolor": 200, "Holiday / Seasonal": 100,
                                   "Apps": 200, "Emoji": 600, "High Detail": 600},
         "max_svg_bytes": 8000, "budget_tokens": svg},
        # kleiner Anteil OpenClipart (CC0), nur SVGs bis 20 kB, Titel und Schlagwörter als Kommentar
        {"name": "clipart", "domain": "svg", "kind": "openclipart", "repo": "nyuuzyou/openclipart",
         "files": [f"openclipart_{i:02d}.jsonl.zst" for i in range(18)], "max_svg_bytes": 20000,
         "max_created": CLIPART_MAX_CREATED, "batch_docs": 32, "budget_tokens": clipart},
        # Stack Exchange (Technik), CC BY-SA, nur das Textfeld (Autorennamen stehen nur in metadata);
        # Dateien reihum über die Seiten, damit bei einer Obergrenze alle vier vertreten sind
        {"name": "se_tech", "domain": "se_tech", "kind": "jsonl", "repo": "common-pile/stackexchange",
         "files": [f"{site}/documents/{i:05d}_se.jsonl.gz" for i in range(3) for site in SE_FILES if i < SE_FILES[site]],
         "licenses": list(CC_BY_SA), "max_created": SE_MAX_CREATED, "max_doc_chars": 100_000, "long_docs": "truncate",
         "budget_tokens": se},
        {"name": "shell", "domain": "shell", "kind": "jsonl", "repo": EDU,
         "files": ["stack-edu-0086.json.gz", "stack-edu-0087.json.gz", "stack-edu-0088.json.gz"],
         "languages": ["Shell"], "stop_on_leave": True, "licenses": sorted(PERMISSIVE),
         "skip_chars": {"stack-edu-0087.json.gz": 80_000_000, "stack-edu-0088.json.gz": 80_000_000},
         "max_doc_chars": 100_000, "long_docs": "skip", "curated": True, "budget_tokens": shell},
        {"name": "py2", "domain": "code_py2", "kind": "jsonl", "repo": EDU,
         "files": [f"stack-edu-{i:04d}.json.gz" for i in range(72, 85)],
         "languages": ["Python"], "stop_on_leave": True, "licenses": sorted(PERMISSIVE),
         "skip_chars": {"stack-edu-0075.json.gz": 95_000_000, "stack-edu-0084.json.gz": 95_000_000},
         "decontaminate": ["humaneval", "mbpp"], "python3_only": True, "curated": True,
         "max_doc_chars": 100_000, "long_docs": "skip", "budget_tokens": py2},
    ]


# ============================================================================ Prüfen
def inspect_output(out_dir: str, tok_path: str, n: int = 3, chars: int = 600, seed: int = 0) -> str:
    """Bericht: Manifest, Token je Domäne, Prüfung der Shards (Größe laut Manifest, Token im
    Vokabular, EOT am Ende) und ``n`` decodierte Stichproben je Domäne."""
    from .tokenizer import Tokenizer
    tok = Tokenizer.load(tok_path)
    man = json.load(open(os.path.join(out_dir, "manifest.json")))
    lines = [f"Manifest: {len(man['shards'])} Shards, Domänen: " +
             ", ".join(f"{k} {v / 1e6:.2f}M" for k, v in man["domains"].items())]
    rng = np.random.default_rng(seed)
    by_dom: Dict[str, List[Dict]] = {}
    for s in man["shards"]:
        by_dom.setdefault(s["domain"], []).append(s)
    for dom, shards in by_dom.items():
        maps = [np.memmap(os.path.join(out_dir, s["file"]), dtype=np.uint16, mode="r") for s in shards]
        sizes_ok = all(m.size == s["tokens"] for m, s in zip(maps, shards))
        bad = sum(1 for m in maps if m.size and int(m.max()) >= tok.vocab_size)
        eots = [np.flatnonzero(m == tok.eot_id) for m in maps]
        end_ok = all(m.size and m[-1] == tok.eot_id for m in maps)
        lines.append(f"\n=== Domäne {dom}: {sum(s['tokens'] for s in shards) / 1e6:.2f}M Token, "
                     f"{sum(e.size for e in eots)} Dokumente, {len(shards)} Shards, Größen wie im Manifest: {sizes_ok}, "
                     f"Shards mit ungültigen Token: {bad}, jeder Shard endet mit EOT: {end_ok}")
        p = np.asarray([max(1, e.size) for e in eots], dtype=np.float64)
        for k in range(n):
            si = int(rng.choice(len(maps), p=p / p.sum()))
            e = eots[si]
            if not e.size:
                continue
            j = int(rng.integers(e.size))
            b = int(e[j - 1]) + 1 if j else 0
            txt = tok.decode(maps[si][b:int(e[j])].tolist())
            lines.append(f"--- Stichprobe {k + 1} ({shards[si]['file']}, {int(e[j]) - b} Token, {len(txt)} Zeichen)\n"
                         f"{txt[:chars]}{' […]' if len(txt) > chars else ''}")
    return "\n".join(lines)


def main(argv: Optional[Sequence[str]] = None) -> None:
    ap = argparse.ArgumentParser(description="Datenjob lokal ausführen oder Ausgabe prüfen")
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("--plan", required=True, help="JSON-Datei mit der Quellenliste")
    r.add_argument("--out", required=True)
    r.add_argument("--tokenizer", required=True)
    r.add_argument("--workers", type=int, default=4)
    r.add_argument("--time-budget-s", type=float, default=None)
    r.add_argument("--shard-tokens", type=int, default=100_000_000)
    r.add_argument("--prefix", default="")
    r.add_argument("--max-total-tokens", type=float, default=None)
    i = sub.add_parser("inspect")
    i.add_argument("out")
    i.add_argument("--tokenizer", required=True)
    i.add_argument("-n", type=int, default=3)
    i.add_argument("--chars", type=int, default=600)
    a = ap.parse_args(argv)
    if a.cmd == "run":
        run_plan(json.load(open(a.plan)), a.out, a.tokenizer, a.workers, a.time_budget_s, a.shard_tokens, a.prefix,
                 max_total_tokens=a.max_total_tokens)
    else:
        print(inspect_output(a.out, a.tokenizer, a.n, a.chars))


if __name__ == "__main__":
    main()
