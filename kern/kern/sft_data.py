"""SFT-Daten (Chat-Feintuning) für Kern: Lader, Mischung, Tokenisierung, Packen.

Datenpolitik (DESIGN.md): erlaubt sind von Menschen geschriebene Daten und
permissiv lizenzierte Daten, die von offenen Modellen erzeugt wurden.
Ausgeschlossen sind Daten von Llama-3.1 sowie von GPT/Claude. Jede Zeile
behält ihre Herkunft im Feld "source".

Quellen (Generator laut Datensatzkarte bzw. Pipeline geprüft, Stand 12/2026):

| Quelle                       | Datensatz (Datei)                                        | Inhalt / Generator                       | Lizenz |
|------------------------------|----------------------------------------------------------|------------------------------------------|--------|
| euromultisynth_de            | openeurollm/EuroMultiSynth-Instruct (data/de)            | Gemma-4-31B (Apache-2.0), Judge Qwen3.6  | Apache-2.0 |
| smoltalk2_multilingual_de *  | HuggingFaceTB/smoltalk2 SFT smoltalk_multilingual_8languages_lang_5_no_think | Prompts: Qwen-Übersetzung von Llama-3.1-Prompts, Antworten Qwen | Apache-2.0 |
| oasst2_de / oasst2_en        | OpenAssistant/oasst2 (data/*.parquet)                    | Menschen (beste Pfade)                   | Apache-2.0 |
| aya_de / aya_en              | CohereLabs/aya_dataset (data/train)                      | Menschen                                 | Apache-2.0 |
| mmlu_de / mmlu_en            | cais/mmlu auxiliary_train                                | Menschen (Prüfungsfragen)                | MIT |
| gsm8k_en                     | openai/gsm8k main/train                                  | Menschen                                 | MIT |
| arc_en                       | allenai/ai2_arc ARC-Challenge + ARC-Easy train           | Menschen (Schulfragen)                   | CC-BY-SA-4.0 |
| smoltalk_constraints_en      | HuggingFaceTB/smoltalk smol-constraints                  | Qwen2.5-72B-Instruct (argilla/ifeval-like-data) | Apache-2.0 laut smoltalk |
| smoltalk_rewrite_en          | HuggingFaceTB/smoltalk smol-rewrite                      | Qwen2.5-72B-Instruct (argilla-warehouse/FinePersonas-Email-Conversations) | Apache-2.0 laut smoltalk |
| self_oss_instruct            | bigcode/self-oss-instruct-sc2-exec-filter-50k            | StarCoder2-15B, ausführungsgeprüft       | ODC-By |
| opencodeinstruct             | nvidia/OpenCodeInstruct (average_test_score == 1.0)      | Qwen2.5-Coder-32B, alle Unit-Tests bestanden | CC-BY-4.0 |
| mbpp                         | google-research-datasets/mbpp full train+validation+prompt | Menschen (test bleibt zur Bewertung)   | CC-BY-4.0 |
| code_contests_py             | deepmind/code_contests train, PYTHON3-Lösungen           | Menschen (Wettbewerbsteilnehmer)         | CC-BY-4.0 |
| tldr_pages_en / tldr_pages_de| tldr-pages (GitHub), pages/ bzw. pages.de/, common+linux | Menschen                                 | CC-BY-4.0 |
| nl2bash                      | TellinaTool/nl2bash data/bash, streng gefiltert          | Menschen                                 | MIT (Daten) |
| bash_instruct_55k            | F-A-I-L/bash-instruct-55k                                | Regel-Vorlagen, ausführungsgeprüft       | Apache-2.0 |
| icon_svg                     | npm: lucide-static, @tabler/icons, bootstrap-icons, @material-symbols/svg-400 | Icons von Menschen, Prompts aus eigenen Vorlagen | ISC/MIT/MIT/Apache-2.0 |
| svg_sft_aixon                | aixonlab/svg-sft-v1, nur svgrepo + iconify               | Vorlagen-Prompts (kein LLM)              | je Zeile (MIT, Apache, CC0, CC-BY-4.0 ...) |
| identity                     | kern.identity (Vorlagen, kein LLM)                       | eigene Vorlagen                          | – |
| smalltalk                    | kern.smalltalk (Vorlagen, kein LLM)                      | eigene Vorlagen                          | – |
| shell_basics, shell_advanced | kern.shell_basics / kern.shell_advanced (Vorlagen)       | eigene Vorlagen, Bash-Syntax geprüft     | – |
| web_basics                   | kern.web_basics (Vorlagen, kein LLM)                     | eigene Vorlagen, HTML/CSS/JS geprüft     | – |
| python_basics                | kern.python_basics (Vorlagen, kein LLM)                  | eigene Vorlagen, Code ausgeführt         | – |
| svg_basics                   | kern.svg_basics (Vorlagen, kein LLM)                     | eigene Vorlagen, SVG geprüft             | – |
| spelling_de                  | kern.spelling + HuggingFaceFW/finewiki dewiki (Sätze)    | Fehler per Regel eingebaut, kein LLM     | CC-BY-SA-4.0 (Texte) |
| spelling_en                  | kern.spelling + karpathy/fineweb-edu-100b-shuffle (Sätze) | Fehler per Regel eingebaut, kein LLM    | ODC-By (Texte) |
| wiki_qa_de / wiki_qa_en      | HuggingFaceFW/finewiki (Einleitung der Artikel)          | Menschen (Wikipedia)                     | CC-BY-SA-4.0 |

Die Lader der Zusatzquellen (Python, Shell/Bash, SVG aus fremden Datensätzen) stehen in kern/sft_extra.py.

Bewusst NICHT verwendet (Generator verletzt die Datenpolitik oder ist nicht
belegt): smoltalk smol-magpie-ultra und everyday-conversations (Llama-3.1),
explore-instruct-rewriting, openhermes, metamathqa, numina-cot, table-gpt,
tulu-3-personas (GPT-3.5/GPT-4/GPT-4o), smol-summarize und systemchats
(Generator auf der Karte nicht genannt), longalign, apigen.
Seit v5 außerdem entfernt:
* opc_webcode (OpenCoder opc-sft-stage1): realuser_instruct stammt aus ShareGPT/WildChat (GPT-Gespräche),
  filtered_infinity_instruct aus Infinity-Instruct (GPT-Ausgaben); für largescale_diverse_instruct nennt
  die Datensatzkarte kein Erzeugermodell. Kein Teil hat eine nachweislich erlaubte Herkunft.
* opc_educational (opc-sft-stage2 educational_instruct): Die Karte sagt nur "we generated ... triples";
  welches Modell erzeugt hat, steht nicht darin -> Herkunft unklar. (evol_instruct dort ist
  Magicoder-Evol-Instruct = GPT-Ausgaben, ebenfalls ausgeschlossen.)
* tldr_bash (neulab/tldr): ein älterer, nur englischer Abzug der tldr-pages; ersetzt durch tldr_pages_en/_de
  direkt aus dem Original (aktuell, mit deutschen Seiten, Lizenz CC BY 4.0 statt der fraglichen
  Umetikettierung als MIT). Beide zusammen wären Dopplungen.
* Ebenfalls nicht: KodCode (CC-BY-NC), Magicoder (GPT), MDN-de (unklare Lizenz), text2svg-stack-Captions
  (Lizenz nicht erklärt), NL2SH-ALFA (Herkunft unsicher), sagoge/svg-sophia-Zeilen in svg-sft-v1.

(*) Nicht im Standardplan: Die Prompts von smoltalk2_multilingual_de sind laut
Datensatzkarte mit Qwen übersetzte Prompts aus Smol-Magpie-Ultra, und diese hat
Llama-3.1-405B-Instruct erzeugt. Übersetzte Llama-Ausgaben fallen unter den
Ausschluss "Daten von Llama-3.1" der Datenpolitik. Der Lader läuft deshalb nur
mit ausdrücklicher Freigabe: {"kwargs": {"allow_llama_prompts": True}} im Plan.

Hinweise:
* Jugendschutz: build_sft prüft jedes Gespräch (alle Züge zusammen) mit kern.safety.unsafe_reason; Treffer werden
  verworfen und nur gezählt (stats "unsafe"). Redaktionelle und eigene Quellen (CURATED_SOURCES) nur auf eindeutig
  Pornografisches, alle anderen streng. Die Webtexte für die Rechtschreibung werden vorher dokumentweise geprüft;
  FineWeb2-HQ wird nicht mehr verwendet (enthält Pornoseiten, auch mit Minderjährigen).
* smol-rewrite: Die E-Mails schrieb Qwen2.5-72B-Instruct (pipeline.yaml von
  argilla-warehouse/FinePersonas-Email-Conversations), angeregt durch kurze
  Personenbeschreibungen aus FinePersonas (von Llama-3.1-70B erzeugt). Diese
  Beschreibungen selbst stehen nicht in den Trainingsdaten; der Text stammt von
  Qwen. Wer auch diese mittelbare Abhängigkeit ausschließen will, setzt
  smoltalk_rewrite_en im Plan auf 0.
* EuroMultiSynth-Instruct: Prompts und Antworten schrieb Gemma-4-31B-it; die
  "persona"-Spalte enthält nur 8 handverlesene Rollen (z. B. "parent").
* Für Qwen2.5-72B-Ausgaben verlangt die Qwen-Lizenz bei veröffentlichten
  Modellen den Hinweis "Built with Qwen" bzw. "Improved using Qwen" in der
  Dokumentation.
* Bewertungsdaten: build_sft lädt HumanEval und den MBPP-Testteil nur, um Gespräche mit
  diesen Aufgaben zu verwerfen (kern.sft_extra.BenchmarkFilter; MBPP hat einige Aufgaben
  doppelt in train und test, Code-Datensätze enthalten vereinzelt MBPP-Testaufgaben wörtlich).

Verwendung:

    from kern.tokenizer import Tokenizer
    from kern.sft_data import build_sft, PLAN, scale_plan
    stats = build_sft(Tokenizer.load("tokenizer.json"), "out/sft", scale_plan(PLAN, 0.01))
"""
from __future__ import annotations

import ast
import builtins
import hashlib
import itertools
import json
import os
import random
import re
import textwrap
import time
import unicodedata
import warnings
import urllib.error
import urllib.parse
import urllib.request
import zlib
from collections import Counter, defaultdict
from typing import Callable, Dict, Iterator, List, Optional, Sequence, Tuple

import numpy as np

from .data import HF, HTTPRangeFile, pack_conversations
from .safety import unsafe_reason


class SourceUnavailable(RuntimeError):
    """Eine Quelle ist (gerade) nicht erreichbar: Netzwerk, 404, 429 oder gesperrt."""


# ============================================================================ Netzwerk
_UA = {"User-Agent": "kern-sft/1.0"}


def _hf_auth(url: str) -> Dict[str, str]:
    """Authorization-Kopf mit HF_TOKEN für huggingface.co (ohne Token drosselt HF schnell mit 429)."""
    tok = os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN")
    if tok and urllib.parse.urlparse(url).hostname == "huggingface.co":
        return {"Authorization": f"Bearer {tok}"}
    return {}


class _NoAuthRedirect(urllib.request.HTTPRedirectHandler):
    """Wie urllib, aber ohne Authorization bei Weiterleitung auf einen anderen Host: huggingface.co leitet
    Downloads auf ein CDN mit signierter URL um, dorthin gehört HF_TOKEN nicht (wie in kern.evals und
    bei requests). Signierte S3-Adressen lehnen einen zusätzlichen Authorization-Kopf sogar ab."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        new = super().redirect_request(req, fp, code, msg, headers, newurl)
        if new is not None and urllib.parse.urlsplit(new.full_url).hostname != \
                urllib.parse.urlsplit(req.full_url).hostname:
            new.remove_header("Authorization")
        return new


def _hf_open(req: urllib.request.Request, timeout: float = 60):
    """urlopen mit _NoAuthRedirect (Opener je Aufruf, damit Proxy-Variablen aktuell gelesen werden)."""
    return urllib.request.build_opener(_NoAuthRedirect).open(req, timeout=timeout)


class _RangeFile(HTTPRangeFile):
    """HTTPRangeFile mit kleineren Blöcken und schnellem Abbruch bei 401/403/404
    (statt minutenlanger Wiederholungen); bei 429 wird mit Pause erneut versucht."""

    BLOCK = 4 << 20

    def _resolve(self) -> None:
        last = None
        for i in range(self.retries):
            try:
                req = urllib.request.Request(self.src, headers={**_UA, **_hf_auth(self.src), "Range": "bytes=0-0"})
                with _hf_open(req, timeout=60) as r:
                    self.url = r.geturl()
                    cr = r.headers.get("Content-Range", "")
                    self.size = int(cr.split("/")[-1]) if "/" in cr else int(r.headers["Content-Length"])
                return
            except urllib.error.HTTPError as e:
                last = e
                if e.code in (401, 403, 404, 410):
                    raise SourceUnavailable(f"{self.src}: HTTP {e.code}") from e
                wait = _retry_after(e, i)
            except Exception as e:  # Netzwerkfehler
                last = e
                wait = min(60, 2 * 2 ** i)
            time.sleep(wait)
        raise SourceUnavailable(f"Kann {self.src} nicht öffnen: {last}")


def hf_reachable(timeout: float = 15.0, tries: int = 3) -> bool:
    """Prüft einmal, ob huggingface.co überhaupt erreichbar ist. Jede HTTP-Antwort
    (auch 429 oder 5xx) zählt als erreichbar; nur Verbindungsfehler nicht. So hängt
    ein Lauf ohne Internet nicht stundenlang in Wiederholungen fest."""
    for i in range(tries):
        try:
            req = urllib.request.Request(f"{HF}/", headers=_UA, method="HEAD")  # keine API-Abfrage (Kontingent)
            with urllib.request.urlopen(req, timeout=timeout):
                return True
        except urllib.error.HTTPError:
            return True
        except Exception:  # Verbindungsfehler, Zeitüberschreitung, DNS
            if i + 1 < tries:
                time.sleep(2 + 3 * i)
    return False


def _hf_url(repo: str, file: str) -> str:
    return f"{HF}/datasets/{repo}/resolve/main/{urllib.parse.quote(file)}"


_MAX_WAIT = 600.0  # längste Pause, die Retry-After/RateLimit erzwingen kann (HF zählt in 5-Minuten-Fenstern)


def _retry_after(e: urllib.error.HTTPError, attempt: int) -> float:
    """Pause vor dem nächsten Versuch: Retry-After (Sekunden) oder HFs "RateLimit: ...;t=<s>" (Zeit bis
    zum neuen Fenster, bei 429 oft ohne Retry-After), sonst 5, 10, 20 ... höchstens 120 s."""
    hdrs = getattr(e, "headers", None) or {}
    try:
        ra = float(hdrs.get("Retry-After", "") or "")
        return max(1.0, min(_MAX_WAIT, ra))
    except (TypeError, ValueError):
        pass
    rl = hdrs.get("RateLimit", "") or ""
    m = re.search(r"(?:^|;)\s*t=(\d+(?:\.\d+)?)", rl)
    if m and (getattr(e, "code", None) == 429 or re.search(r"(?:^|;)\s*r=0\b", rl)):  # Kontingent erschöpft
        return max(1.0, min(_MAX_WAIT, float(m.group(1)) + 1.0))
    return min(120.0, 5 * 2 ** attempt)


def _hf_tree(repo: str, path: str) -> List[Dict]:
    """Dateiliste eines HF-Datensatzes (rekursiv) über die API, mit HF_TOKEN (höheres Kontingent)."""
    out: List[Dict] = []
    url: Optional[str] = f"{HF}/api/datasets/{repo}/tree/main/{path}?recursive=true&expand=false"
    while url:
        req = urllib.request.Request(url, headers={**_UA, **_hf_auth(url)})
        with _hf_open(req, timeout=60) as r:
            out += json.loads(r.read().decode())
            link = r.headers.get("Link", "")
        url = None
        for part in link.split(","):
            if 'rel="next"' in part:
                url = part[part.find("<") + 1: part.find(">")]
    return [x for x in out if x.get("type") == "file"]


def _list_files(repo: str, path: str, contains: str = "", suffix: str = ".parquet", attempts: int = 6) -> List[str]:
    """Dateiliste über die HF-API (nur als Rückfall, falls bekannte Pfade fehlen). Die API drosselt ohne
    Token schon nach wenigen hundert Anfragen je 5 Minuten und IP (auf Kaggle teilen sich viele eine IP);
    bei 429 wird bis zum neuen Fenster gewartet."""
    last = None
    for i in range(attempts):
        try:
            fs = [x["path"] for x in _hf_tree(repo, path)]
            return sorted(f for f in fs if f.endswith(suffix) and contains in f)
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (401, 403, 404):
                break
            if i + 1 < attempts:
                time.sleep(_retry_after(e, i))
        except Exception as e:
            last = e
            if i + 1 < attempts:
                time.sleep(min(120, 5 * 2 ** i))
    raise SourceUnavailable(f"Dateiliste {repo}/{path} nicht abrufbar: {last}")


def _open_parquet(repo: str, file: str):
    try:
        import pyarrow.parquet as pq
    except ImportError as e:  # pragma: no cover
        raise ImportError("Für die SFT-Daten wird pyarrow benötigt: pip install pyarrow") from e
    f = _RangeFile(_hf_url(repo, file))
    try:
        return pq.ParquetFile(f)
    except SourceUnavailable:
        raise
    except (RuntimeError, OSError) as e:  # Range-Download fehlgeschlagen (pyarrow meldet ihn ggf. als OSError)
        raise SourceUnavailable(f"{repo}/{file}: {e}") from e


def _resolve_files(repo: str, files: Sequence[str], fallback_dir: str, contains: str) -> List[str]:
    """Bekannte Pfade bevorzugen; wenn die erste Datei fehlt, Verzeichnis listen."""
    try:
        _RangeFile(_hf_url(repo, files[0]))  # nur Existenz prüfen (1 Byte)
        return list(files)
    except SourceUnavailable as e:
        if "HTTP 404" not in str(e):
            raise
    fs = _list_files(repo, fallback_dir, contains)
    if not fs:
        raise SourceUnavailable(f"Keine Parquet-Dateien in {repo}/{fallback_dir} ({contains})")
    return fs


def iter_rows(repo: str, file: str, columns: Sequence[str], pre: Optional[Sequence[str]] = None,
              keep: Optional[Callable[[Dict], bool]] = None, shuffle_groups: bool = False,
              seed: int = 0) -> Iterator[Dict]:
    """Liest Zeilen einer Parquet-Datei auf HF gruppenweise (HTTP-Range).

    `pre` sind kleine Filterspalten, die zuerst gelesen werden; `keep(zeile)`
    entscheidet darüber. Die großen Spalten werden nur für Gruppen mit
    Treffern geladen. `shuffle_groups` mischt die Reihenfolge der
    Zeilengruppen (deterministisch), damit kleine Limits nicht immer nur den
    Dateianfang sehen.
    """
    pf = _open_parquet(repo, file)
    groups = list(range(pf.metadata.num_row_groups))
    if shuffle_groups:
        random.Random(zlib.crc32(f"{seed}:{repo}:{file}".encode())).shuffle(groups)
    cols = list(dict.fromkeys(list(columns) + list(pre or [])))
    for g in groups:
        try:
            if pre:
                head = pf.read_row_group(g, columns=list(pre)).to_pylist()
                idx = [i for i, r in enumerate(head) if keep is None or keep(r)]
                if not idx:
                    continue
                tbl = pf.read_row_group(g, columns=cols)
                rows = tbl.take(idx).to_pylist() if len(idx) < tbl.num_rows else tbl.to_pylist()
            else:
                rows = pf.read_row_group(g, columns=cols).to_pylist()
                if keep is not None:
                    rows = [r for r in rows if keep(r)]
        except SourceUnavailable:
            raise
        except (RuntimeError, OSError) as e:  # Netzwerkfehler beim Lesen einer Zeilengruppe
            raise SourceUnavailable(f"{repo}/{file}: {e}") from e
        for r in rows:
            yield r


# ============================================================================ Text-Hilfen
_WORD = re.compile(r"[^\W\d_]+")
_CODE_BLOCK = re.compile(r"```.*?(```|$)", re.S)
_STOP: Dict[str, frozenset] = {k: frozenset(v.split()) for k, v in {
    "de": """der die das und ist nicht ich sie ein eine einen einem einer zu mit auf für von den dem auch sich wie wir
        wird werden kann können sind haben hat oder aber wenn dass im nach bei aus noch nur über durch mehr sehr schon
        ihr ihre dieser diese dieses kein keine unter zum zur vom wurde wurden hier jetzt gibt mich mir dir dich uns
        euch ihnen sein seine mein dein weil sondern damit dann denn doch immer etwas viele welche welcher welches warum
        wer wo ob bitte danke gut ja nein heute zwischen ohne gegen um bis seit während würde könnte sollte muss müssen
        soll möchte habe hast bist seid sei sowie bzw zwei drei jedoch einfach gerade mal eigentlich ganz
        es du des was so man an also will war da""",
    "en": """the and is are was were of to that this it with for on you your have has not be been can will would should
        could from they their what which who how when there an by at or but if my we our does did about more some
        any all just than then into these those other only very like its i here please thanks yes because it's don't
        i'm you're can't that's there's isn't doesn't so also an was will do a no me on as in""",
    "fr": """le la les des du et est une un pour dans que qui pas sur au aux avec ce cette ces il elle nous vous sont mais
        ou plus être avoir été fait comme très aussi leur leurs je tu ne son sa ses mon ma mes votre vos notre bien qu
        l d c en a""",
    "es": """el los las de que y en un una es por con para no se lo su sus al del como más pero sí este esta muy también
        hay ser son está están tiene puede cuando yo usted nosotros ellos qué cómo a me""",
    "it": """il lo gli le di che e è un una per non con sono del della dei delle nel nella si come più ma anche questo
        questa molto essere ha hanno io tu lui lei noi voi loro al alla da dal perché quando cosa""",
    "pt": """o a os as de que e do da dos das em um uma para com não é se na no nos por mais como mas ao ele ela são está
        ser também muito você isso este esta eu foi tem pelo pela me""",
    "nl": """de het een en van is niet dat die op te zijn voor met ook aan er maar om als dan wat nog bij uit wordt worden
        kan naar hij zij wij jij u ze mijn jouw hun dit deze geen meer heel wel of door over hebben heeft""",
}.items()}
# Wörter, die in mehreren Sprachen vorkommen, zählen nur anteilig (1 / Anzahl Sprachen).
_STOP_W: Dict[str, Dict[str, float]] = {}
for _lang, _ws in _STOP.items():
    for _w in _ws:
        _STOP_W.setdefault(_w, {})[_lang] = 1.0
for _w, _d in _STOP_W.items():
    for _lang in _d:
        _d[_lang] = 1.0 / len(_d)


def guess_lang(text: str, min_words: int = 4) -> str:
    """Einfache Spracherkennung über Funktionswörter.

    Ergebnis: "de", "en", "fr", "es", "it", "pt", "nl", "other" (überwiegend
    nicht-lateinische Schrift) oder "unknown" (zu kurz oder unklar).
    Codeblöcke werden ignoriert.
    """
    text = _CODE_BLOCK.sub(" ", text[:20000])
    words = [w.lower() for w in _WORD.findall(text)][:3000]
    if not words:
        return "unknown"
    latin = sum(1 for w in words if all(ord(ch) < 0x250 for ch in w))
    if latin < 0.5 * len(words):
        return "other"
    words = [w for w in words if all(ord(ch) < 0x250 for ch in w)]
    if len(words) < min_words:
        return "unknown"
    scores = {lang: 0.0 for lang in _STOP}
    for w in words:
        for lang, wt in _STOP_W.get(w, {}).items():
            scores[lang] += wt
    scores["de"] += 0.5 * sum(1 for w in words if any(ch in "äöüß" for ch in w))
    ranked = sorted(scores.items(), key=lambda kv: -kv[1])
    (best, b), (_, second) = ranked[0], ranked[1]
    if b < 0.12 * len(words) or b < 1.3 * second or b < 2:
        return "unknown"
    return best


_CALC = re.compile(r"<<[^<>]*>>")
_FINAL = re.compile(r"^\s*####\s*(.+?)\s*$")


def convert_gsm8k_answer(answer: str, lang: str = "en") -> str:
    """GSM8K-Lösung in Klartext: Rechner-Annotationen <<a*b=c>> entfernen und
    die Schlusszeile "#### N" zu "The answer is N." bzw. "Die Antwort ist N."."""
    text = _CALC.sub("", answer).replace("\r\n", "\n")
    lines = [ln.rstrip() for ln in text.strip().split("\n")]
    final = None
    if lines:
        m = _FINAL.match(lines[-1])
        if m:
            final = m.group(1).replace(",", "").strip()
            lines = lines[:-1]
    body = "\n".join(lines).strip()
    if final is None:
        return body
    if lang == "de":
        if re.fullmatch(r"-?\d+\.\d+", final):
            final = final.replace(".", ",")
        tail = f"Die Antwort ist {final}."
    else:
        tail = f"The answer is {final}."
    return f"{body}\n\n{tail}" if body else tail


# Fremde Identitäten in Antworten ("Ich bin Open Assistant", "I am a large language model trained by OpenAI",
# "Ich bin ein großes Sprachmodell, das von Google trainiert wurde" ...) und in Systemanweisungen
# ("You are Qwen, created by Alibaba Cloud"). Eindeutige Namen dürfen einen Artikel haben ("ein Llama-Modell");
# mehrdeutige ("Gemini" = Sternzeichen, "Bard" = Barde, "Copilot") zählen nur ohne Artikel ("I am Gemini").
_FOREIGN_NAMES = (r"(?:open[- ]?assistant|chat ?gpt|gpt-?\d(?:\.\d)?o?|claude|qwen\w*|gemma\w*|llama\w*|codellama|"
                  r"mistral|mixtral|deepseek\w*|smollm\w*|starcoder\w*|command[- ]?r\+?|tongyi qianwen|olmo\w*|"
                  r"vicuna|phi-\d\w*)")
_FOREIGN_BARE = r"(?:gemini|bard|copilot|grok|ernie)"
_FOREIGN_ORGS = (r"(?:open ?ai|anthropic|google(?: deepmind| brain| ai)?|deepmind|meta(?: ai)?|facebook|"
                 r"alibaba(?: cloud| group)?|mistral ai|hugging ?face|laion|cohere|microsoft|bigcode|allen ?ai|ai2|"
                 r"tii|baidu|deepseek|nvidia|ibm|amazon|apple|x\.?ai|stability ai|eleuther ?ai|lmsys|zhipu(?: ai)?|"
                 r"moonshot(?: ai)?|tencent|bytedance|servicenow|open[- ]?assistant)")
_TEAM = r"(?:the\s+[\w-]+\s+team\s+(?:at|of)\s+)?"
_VERB_EN = r"(?:trained|developed|created|built|made|designed|programmed|released|fine-tuned|provided|owned)"
_AI_EN = r"(?:ai|a\.i\.|language model|model|assistant|chatbot|bot|llm|system)"
_FILL_EN = r",?(?:\s+(?:that|which|who|was|been|has|have|is|originally|initially|primarily|first)){0,3}"
_VERB_DE = (r"(?:trainiert|entwickelt|erstellt|erschaffen|geschaffen|gebaut|programmiert|entworfen|"
            r"bereitgestellt|veröffentlicht)\w*")
_AI_DE = r"[\w-]*(?:modell|assistent|assistentin|chatbot|bot|ki|system)"
_VON_ORG = r"(?:von|vom)\s+(?:(?:dem|der|den)\s+)?(?:[\w-]*team\s+(?:von|bei)\s+)?" + _FOREIGN_ORGS + r"\b"
_FOREIGN_ID = re.compile("(?i)" + "|".join([
    # "I am Qwen", "Ich bin Open Assistant", "Mein Name ist Claude"
    r"\b(?:i am|i'm|my name is|call me|ich bin|ich heiße|ich heisse|mein name ist|nenn mich|hier spricht)\s+"
    r"(?:an?\s+|ein\s+|eine\s+)?" + _FOREIGN_NAMES + r"\b",
    r"\b(?:i am|i'm|my name is|ich bin|ich heiße|ich heisse|mein name ist)\s+" + _FOREIGN_BARE + r"\b(?!-)",
    # "I am a large language model trained by OpenAI", "I'm an AI model from Google"
    r"\b(?:i am|i'm)\s+(?:an?\s+)?(?:[\w-]+,?\s+){0,4}?" + _AI_EN + r"\b" + _FILL_EN
    + r"\s+(?:" + _VERB_EN + r"\s+)?(?:by|from)\s+" + _TEAM + _FOREIGN_ORGS + r"\b",
    # "I was trained by OpenAI", "I was created by the Qwen team at Alibaba"
    r"\b(?:i was|i've been|i have been|i am|i'm)\s+(?:\w+\s+){0,2}" + _VERB_EN + r"\s+by\s+" + _TEAM
    + _FOREIGN_ORGS + r"\b",
    # "As an AI language model developed by OpenAI, I ..."
    r"\bas\s+an?\s+(?:[\w-]+\s+){0,3}?" + _AI_EN + r"\b" + _FILL_EN + r"\s+(?:" + _VERB_EN + r"\s+)?(?:by|from)\s+"
    + _TEAM + _FOREIGN_ORGS + r"\b[^.!?\n]{0,60}?\bi\b",
    # "Ich wurde von OpenAI entwickelt", "Ich bin ein von Google trainiertes Modell"
    r"\bich\s+(?:bin|wurde)\s+(?:\w+\s+){0,3}" + _VON_ORG + r"(?:\s+[\w-]+){0,2}?\s+" + _VERB_DE,
    # "Ich bin ein großes Sprachmodell, das von Google trainiert wurde"
    r"\bich\s+bin\s+(?:ein|eine)\s+(?:[\w-]+,?\s+){0,3}?" + _AI_DE + r"\b,?\s+(?:das|die|der|welches|welche)\s+"
    r"(?:\w+\s+){0,2}?" + _VON_ORG + r"(?:\s+[\w-]+){0,3}?\s+" + _VERB_DE,
    # "Ich bin ein großes Sprachmodell, trainiert von Google", "Ich bin ein KI-Modell von Google DeepMind"
    r"\bich\s+bin\s+(?:ein|eine)\s+(?:[\w-]+,?\s+){0,3}?" + _AI_DE + r"\b,?\s+(?:" + _VERB_DE + r"\s+)?" + _VON_ORG,
    # "Als KI-Sprachmodell, das von OpenAI entwickelt wurde, kann ich ..."
    r"\bals\s+(?:ein\s+|eine\s+)?(?:[\w-]+\s+){0,2}?" + _AI_DE + r"\b,?\s+(?:(?:das|die|der)\s+)?(?:" + _VERB_DE
    + r"\s+)?" + _VON_ORG + r"[^.!?\n]{0,60}?\b(?:ich|mir|mich)\b",
]))
# Systemanweisungen, die dem Assistenten eine fremde Identität geben ("You are Qwen, created by Alibaba Cloud.")
_FOREIGN_SYS = re.compile("(?i)" + "|".join([
    r"\b(?:you are|you're|your name is|du bist|dein name ist|sie sind|ihr name ist)\s+(?:an?\s+|ein\s+|eine\s+)?"
    + _FOREIGN_NAMES + r"\b",
    r"\b(?:you are|you're|your name is|du bist|dein name ist|sie sind)\s+" + _FOREIGN_BARE + r"\b(?!-)",
    r"\b(?:you are|you're|you were)\s+(?:an?\s+)?(?:[\w-]+,?\s+){0,4}?" + _AI_EN + r"\b" + _FILL_EN + r"\s+(?:"
    + _VERB_EN + r"\s+)?(?:by|from)\s+" + _TEAM + _FOREIGN_ORGS + r"\b",
]))


def foreign_identity(messages: Sequence[Dict[str, str]]) -> bool:
    """True, wenn eine Assistenten-Antwort sich als anderes Modell ausgibt oder eine
    Systemanweisung dem Assistenten eine fremde Identität gibt (würde Kerns
    Identität im Training verwässern). Nutzerfragen ("Bist du ChatGPT?") zählen nicht."""
    for m in messages:
        if m["role"] == "assistant" and _FOREIGN_ID.search(m["content"]):
            return True
        if m["role"] == "system" and _FOREIGN_SYS.search(m["content"]):
            return True
    return False


_ROLE_MAP = {"user": "user", "human": "user", "prompter": "user", "assistant": "assistant", "gpt": "assistant",
             "bot": "assistant", "model": "assistant", "system": "system"}
_THINK = re.compile(r"^\s*<think>.*?</think>\s*", re.S)


def clean_messages(messages: Sequence[Dict]) -> Optional[List[Dict[str, str]]]:
    """NFC-Normalisierung, Rollen vereinheitlichen, gleiche Rollen zusammenführen,
    abschließende Nutzer-Nachrichten entfernen. None, wenn das Gespräch unbrauchbar
    ist (keine Antwort, leere Antwort, System mitten im Gespräch, Werkzeug-Rolle)."""
    out: List[Dict[str, str]] = []
    for i, m in enumerate(messages):
        role = _ROLE_MAP.get(str(m.get("role", "")).lower())
        content = m.get("content")
        if role is None or not isinstance(content, str):
            return None
        content = unicodedata.normalize("NFC", content).replace("\r\n", "\n").strip()
        if role == "assistant":
            content = _THINK.sub("", content).strip()
        if role == "system":
            if out:
                return None
            if content:
                out.append({"role": "system", "content": content})
            continue
        if not content:
            if role == "assistant":
                return None
            continue
        if out and out[-1]["role"] == role:
            out[-1]["content"] += "\n\n" + content
        elif not out or out[-1]["role"] == "system":
            if role != "user":
                return None
            out.append({"role": role, "content": content})
        else:
            out.append({"role": role, "content": content})
    while out and out[-1]["role"] != "assistant":
        out.pop()
    if not any(m["role"] == "assistant" for m in out):
        return None
    return out


def dedup_key(messages: Sequence[Dict[str, str]]) -> bytes:
    h = hashlib.blake2b(digest_size=16)
    for m in messages:
        h.update(m["role"].encode())
        h.update(b"\x1f")
        h.update(" ".join(m["content"].lower().split()).encode("utf-8"))
        h.update(b"\x1e")
    return h.digest()


def _system_pick(key: bytes, seed: int, frac: float) -> bool:
    """Deterministische Zufallsauswahl (Wahrscheinlichkeit `frac`) für die Standard-Systemanweisung. Sie hängt
    nur von Startwert und Gespräch (dedup_key) ab, nicht von Reihenfolge, Prozesszahl oder den übrigen Quellen."""
    h = hashlib.blake2b(f"system:{seed}:".encode() + key, digest_size=8).digest()
    return int.from_bytes(h, "big") < int(frac * 2 ** 64)


# ============================================================================ Lader
def _conv(msgs: List[Dict[str, str]], source: str, lang: str) -> Dict:
    return {"messages": msgs, "source": source, "lang": lang}


def _msgs_from(lst) -> List[Dict[str, str]]:
    return [{"role": m["role"], "content": m["content"]} for m in (lst or [])]


# EuroMultiSynth (de) hat in keiner Zeile ```: Von den Codeblöcken blieb nur die Sprachzeile ("python"), dann der
# Code, und aus dem schließenden Zaun wurde eine Leerzeile. Ohne Zaun zeigt die Oberfläche keinen Codeblock.
_FENCE_LANGS = ("python|py|javascript|js|typescript|ts|jsx|tsx|html|css|scss|bash|sh|shell|zsh|powershell|sql|json|"
                "yaml|yml|toml|ini|xml|java|kotlin|csharp|c|cpp|go|rust|ruby|php|swift|vba|svg|liquid|dockerfile|"
                "apache|nginx|env|csv|text|overpassql")
_FENCE_OPEN = re.compile(r"(?m)^(" + _FENCE_LANGS + r")\n(?=[^\n])")
# nach einer Leerzeile eindeutig Fließtext oder Markdown, also nicht mehr Code
_FENCE_STRONG = re.compile(
    r"#{2,4} \S|\*\*[^*\n]+\*\*|\d+\.\s+\*\*|[*-]\s+\*\*|\*\(|\*(?:Hinweis|Tipp|Note|Wichtig|Anmerkung)|"
    r"[A-ZÄÖÜ][a-zäöüß]+:? [^=;{}<>\n]*[.:?!][ \t]*(?=\n|$)|[A-ZÄÖÜ][a-zäöüß]+(?: [A-Za-zÄÖÜäöüß]+){3,}[ ,.:?!(`)]")
# nach zwei und mehr Leerzeilen (dem Rest des schließenden Zauns) genügt ein schwächeres Anzeichen
_FENCE_PROSE = re.compile(
    _FENCE_STRONG.pattern + r"|#{2,} |---|- |\* |\d+\. |> |\.\.\.[a-zäöü]|`[^`\n]+` [a-zäöü]|"
    r"[A-ZÄÖÜ][a-zäöüß]+(?:[ -][\w\"'„“()`.,/-]+){3,}")
_FENCE_BAD = re.compile(r"(?m)^(?:#{3,} |\d+\.\s+\*\*|\*\s+\*\*|\*\*[^*\n]+\*\*:?\s*$)")  # Grenze falsch erkannt
_BLANK_RUN = re.compile(r"\n\n+")
# In JS/TS darf der Block nicht mitten in einem Template-Literal enden (`...` mit Leerzeilen, z. B. E-Mail-Vorlagen)
_JS_LANGS = frozenset(("javascript", "js", "typescript", "ts", "jsx", "tsx"))
_BACKTICK = re.compile(r"(?<!\\)`")
# Eine Sprachzeile außerhalb der Zäune (meist eingerückt in Listen) ließe den Code unmarkiert
_FENCED = re.compile(r"(?ms)^[ \t]*```[^\n]*\n.*?^[ \t]*```[ \t]*$")
_NAKED_LANG = re.compile(r"(?m)^[ \t]*(?:" + _FENCE_LANGS + r")[ \t]*$")


def _python_parses(code: str) -> bool:
    """Ist der (eingerückte) Block gültiges Python? Nur ast.parse, ausgeführt wird nichts."""
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")  # z. B. ungültige Escape-Folgen in Zeichenketten
            ast.parse(textwrap.dedent(code))
        return True
    except (SyntaxError, ValueError, RecursionError, MemoryError):
        return False


def _block_ends(text: str, start: int) -> Iterator[Tuple[int, int]]:
    """Mögliche Enden eines Codeblocks ab `start`: (Ende des Codes, Beginn des folgenden Texts)."""
    for e in _BLANK_RUN.finditer(text, start):
        prose = _FENCE_PROSE if len(e.group()) >= 3 else _FENCE_STRONG
        if prose.match(text, e.end()) or _FENCE_OPEN.match(text, e.end()):
            yield e.start(), e.end()
    yield len(text.rstrip()), len(text)


def _restore_code_fences(text: str) -> Optional[str]:
    """Setzt die verlorenen ```-Zäune wieder ein; Text ohne Sprachzeile bleibt unverändert. None, wenn die
    Grenzen eines Blocks nicht sicher sind (Python ohne gültiges Ende, JS/TS ohne gerade Zahl Backticks,
    Markdown in anderem Code)."""
    if "```" in text:
        return text
    out: List[str] = []
    pos = 0
    while True:
        m = _FENCE_OPEN.search(text, pos)
        if m is None:
            out.append(text[pos:])
            return "".join(out)
        lang, start = m.group(1), m.end()
        ends = _block_ends(text, start)
        if lang in ("python", "py"):  # Ende so wählen, dass der Block gültiges Python ist
            end = next((x for x in ends if _python_parses(text[start:x[0]].rstrip())), None)
        elif lang in _JS_LANGS:  # Ende außerhalb eines Template-Literals, ohne einen weiteren Block zu schlucken
            first = next(ends)
            end = next((x for x in itertools.chain((first,), ends)
                        if not len(_BACKTICK.findall(text, start, x[0])) % 2), None)
            if end is not None and end != first and _FENCE_OPEN.search(text, start, end[0]):
                end = None
        else:
            end = next(ends)
        if end is None:
            return None
        code = text[start:end[0]].rstrip()
        if lang not in ("python", "py") and _FENCE_BAD.search(code):
            return None
        out += [text[pos:m.start()], "```", lang, "\n", code, "\n```", "\n\n" if end[1] < len(text) else ""]
        pos = end[1]


def _ems_messages(lst) -> Optional[List[Dict[str, str]]]:
    """Gespräch mit wiederhergestellten Codezäunen; None, wenn eine Antwort nicht sicher herzustellen ist oder
    danach noch eine Sprachzeile ohne Zaun enthält (eine Frage bleibt dann wie sie ist)."""
    msgs = _msgs_from(lst)
    for m in msgs:
        if not isinstance(m["content"], str):
            continue
        fixed = _restore_code_fences(m["content"])
        if m["role"] == "assistant" and (fixed is None or _NAKED_LANG.search(_FENCED.sub("", fixed))):
            return None
        if fixed is not None:
            m["content"] = fixed
    return msgs


def load_euromultisynth_de(limit: int, seed: int = 0, min_score: int = 10, fallback_score: int = 9,
                           domains: Optional[Sequence[str]] = None, max_per_opening: int = 300) -> Iterator[Dict]:
    """openeurollm/EuroMultiSynth-Instruct, Konfiguration "de" (Gemma-4, Apache-2.0).
    Zuerst Zeilen mit judge_score >= min_score, danach (falls nötig) die mit
    fallback_score <= judge_score < min_score. Alle Domänen inkl. Code und Mathe; die im Datensatz
    verlorenen ```-Zäune werden wieder eingesetzt (_restore_code_fences).

    Je Gesprächsanfang (die ersten 6 Wörter der ersten Frage) höchstens `max_per_opening` Gespräche über
    beide Durchgänge: sonst stellen wenige Vorlagen ("Ich plane gerade ...") ein Viertel aller Zeilen."""
    repo = "openeurollm/EuroMultiSynth-Instruct"
    files = _resolve_files(repo, ["data/de/train-00000-of-00001.parquet"], "data/de", "train")
    dom = set(domains) if domains else None
    openings: Counter = Counter()
    n = 0
    for lo, hi in ((min_score, 99), (fallback_score, min_score)):
        if lo >= hi:
            continue
        keep = (lambda r, lo=lo, hi=hi: r["judge_score"] is not None and lo <= r["judge_score"] < hi
                and (dom is None or r["domain"] in dom))
        for f in files:
            for r in iter_rows(repo, f, ["messages"], pre=["judge_score", "domain"], keep=keep,
                               shuffle_groups=True, seed=seed):
                msgs = _ems_messages(r["messages"])
                if msgs is None:
                    continue
                first = next((str(m["content"]) for m in msgs if m["role"] == "user"), "")
                opening = " ".join(re.findall(r"\w+", first.lower())[:6])
                if openings[opening] >= max_per_opening:
                    continue
                openings[opening] += 1
                yield _conv(msgs, "euromultisynth_de", "de")
                n += 1
                if n >= limit:
                    return


LLAMA_DERIVED = {"smoltalk2_multilingual_de"}  # Quellen mit (übersetzten) Llama-3.1-Ausgaben


def _check_policy(name: str, kwargs: Dict) -> None:
    if name in LLAMA_DERIVED and not kwargs.get("allow_llama_prompts"):
        raise ValueError(f"Quelle {name!r} enthält übersetzte Llama-3.1-Prompts und ist nach der Datenpolitik "
                         "ausgeschlossen. Nur mit ausdrücklicher Freigabe nutzbar: "
                         "{\"kwargs\": {\"allow_llama_prompts\": True}}")


def load_smoltalk2_multilingual_de(limit: int, seed: int = 0, allow_llama_prompts: bool = False) -> Iterator[Dict]:
    """HuggingFaceTB/smoltalk2, SFT-Teilmenge smoltalk_multilingual_8languages_lang_5_no_think
    (enthält de/fr/es/it/pt, Antworten von Qwen); per guess_lang auf Deutsch gefiltert
    (Frage und Antwort deutsch, eine Seite darf "unknown" sein). Etwa 20 % sind deutsch.

    Achtung Datenpolitik: Die Prompts sind Qwen-Übersetzungen von Llama-3.1-405B-Prompts
    (Smol-Magpie-Ultra). Deshalb nur mit allow_llama_prompts=True und nicht im Standardplan."""
    _check_policy("smoltalk2_multilingual_de", {"allow_llama_prompts": allow_llama_prompts})
    repo = "HuggingFaceTB/smoltalk2"
    base = "SFT/smoltalk_multilingual_8languages_lang_5_no_think"
    files = _resolve_files(repo, [f"{base}-00000-of-00002.parquet", f"{base}-00001-of-00002.parquet"], "SFT",
                           "smoltalk_multilingual_8languages_lang_5_no_think")
    n = 0
    for f in files:
        for r in iter_rows(repo, f, ["messages", "chat_template_kwargs"], shuffle_groups=True, seed=seed):
            msgs = _msgs_from(r["messages"])
            users = [m["content"] for m in msgs if m["role"] == "user"]
            assists = [m["content"] for m in msgs if m["role"] == "assistant"]
            if not users or not assists:
                continue
            gl = {guess_lang(users[0]), guess_lang(assists[0])}
            if "de" not in gl or not gl <= {"de", "unknown"}:  # z. B. reine Stichpunktlisten sind "unknown"
                continue
            ci = (r.get("chat_template_kwargs") or {}).get("custom_instructions")
            if ci:
                msgs = [{"role": "system", "content": ci}] + [m for m in msgs if m["role"] != "system"]
            yield _conv(msgs, "smoltalk2_multilingual_de", "de")
            n += 1
            if n >= limit:
                return


# smol-constraints (Antworten nach Vorgaben): Teile der Antworten enthalten Platzhalter ("[name]", "[keyword]"),
# reden über die Vorgaben, schreiben die Frage ab oder stehen unverlangt in Anführungszeichen.
_TEMPLATE_VAR = re.compile(r"\[[a-z][a-z0-9_' ]{1,30}\](?!\()")  # klein: "[Your Name]" in Briefvorlagen bleibt
_ASKS_PLACEHOLDER = re.compile(r"(?i)placeholder|square brackets?")
_LEAKED_VAR = re.compile(r"(?i)\[(?:ender|postscript|keywords?|forbidden(?:_words)?|words?|placeholder|phrase|"
                         r"end_phrase|another placeholder)\]|<<\[title\]>>")
_CONSTRAINT_META = re.compile("(?i)" + "|".join([
    r"(?:(?:meet|meets|meeting|fulfil|fulfils|fulfill|fulfills|comply|complies|satisf(?:y|ies)|adheres?(?: to)?|"
    r"follow(?:s|ing)?)[^.\n]{0,40}(?:requirement|criteri|constraint|instruction|guideline))",
    r"\bas requested\b|\bas instructed\b|\bas (?:per|required by) (?:your|the) (?:request|instruction)",
    r"(?:this|my) response (?:contains|includes|has|meets)",
    # "The response must include ...", "my answer will be under 100 words", "(100 words)", "word count"
    r"\b(?:the|this|my) (?:response|answer|reply)\b[^.\n]{0,30}?\b(?:contains?|includes?|meets?|adheres?|"
    r"must (?:contain|include|be|have)|will (?:also )?(?:contain|include|be)|(?:is|stays|remains) (?:under|over|"
    r"less than|more than|at least|at most|within|exactly|limited to) (?:\d+|a? ?hundred|fifty))\b",
    r"\(\s*(?:(?:about|approximately|exactly|approx\.) )?\d+[ -]words?\s*\)|\bword[- ]count\b|\bforbidden words?\b",
    # "I will include two placeholders ...", "I have added a title ...", "I will ensure my response ..."
    r"\b(?:i have|i've|i will|i'll|i am going to)\b[^.\n]{0,20}?\b(?:ensured?|included?|added|add|used?|"
    r"incorporated?|highlight(?:ed)?|avoid(?:ed)?|structured)\b[^.\n]{0,90}?\b(?:placeholders?|bullet points?|"
    r"keywords?|postscript|(?:a |the )title|sections?|word limit|\d+ words|sentences|requirements?|constraints?)\b",
    r"\bi(?: will|'ll) (?:ensure|make sure) (?:that )?(?:the|my|this) (?:response|answer|reply)\b",
    r"\bwhile (?:still )?adhering to (?:the|your|all)(?: \w+)? (?:constraints|requirements)\b",
    r"\bword [\"“*'][^\"”*'\n]{1,30}[\"”*'] (?:(?:must )?appears? (?:at least|twice|again|\w+ times)|"
    r"has been used (?:to|at least|twice))",
]))
# Füllsätze statt Inhalt ("This is the first point. Here is the second point.", "* Point one ⏎ * Point two")
_FILLER = re.compile("(?im)" + "|".join([
    r"\b(?:this|here) is (?:the |a |my |our |just )?(?:first|second|third|fourth|fifth|another) "
    r"(?:bullet )?(?:point|item|sentence|bullet)\b",
    r"\b(?:this|here) is (?:the |my |our )?(?:first|second|third) (?:paragraph|section)"
    r"(?: of (?:the|this|my) (?:response|answer|reply)\b|[.,]| where i\b)",
    r"\bpoint (?:one|two|three) is here\b|\bhere is point (?:one|two|three)\b",
    r"^\s*[*-]\s*(?:(?:this|here) is )?point (?:one|1)\b[^\n]{0,30}\n+\s*[*-]\s*(?:(?:this|here) is )?"
    r"point (?:two|2)\b[^\n]{0,30}$",
]))
# Punktelisten, die über die Punkte reden statt etwas zu sagen ("Point two delves into another detail"):
# die Mehrzahl der Punkte ist leer oder Gerede
_POINT_LINE = re.compile(r"(?im)^\s*(?:[*-]\s*)?\**(?:(?:this|here) is )?point (?:one|two|three|four|five|[1-5])\b"
                         r"\**([:,.]?)(.*)$")
_POINT_GENERIC = re.compile(
    r"(?i)\b(?:(?:first|second|third|fourth|fifth|final|last|next|initial|another) (?:[\w-]+ ){0,2}?"
    r"(?:aspect|point|detail|consideration|thing|piece|factor|part|item|idea)\b|(?:additional|further|necessary|"
    r"relevant) (?:[\w-]+ )?(?:information|details?|context)\b|(?:the|your|this) (?:topic|query|question|response|"
    r"list|subject)\b|concise\b|succinct|conclud\w+|wraps? up|constraints?\b|requirements?\b|instructions?\b|"
    r"placeholders?\b|bullet points?\b)")
# ohne Doppelpunkt ist der Punkt selbst das Subjekt ("Point two highlights ...")
_POINT_TALK = re.compile(r"(?i)\**\s*(?:which )?(?:is about|is the|explains|delves|highlights|emphasi[sz]es|focuses|"
                         r"concludes|summari[sz]es|addresses|covers|discusses|introduces|provides|offers|suggests|"
                         r"wraps|ensures|involves|follows|maintains|completes)\b")
_NO_QUOTES = re.compile(r"(?i)\b(?:no|without|avoid|never use|do not use|don't use)\b[^.\n]{0,30}quot")


def _copied_from(user: str, answer: str) -> bool:
    """Mindestens 60 % der 6-Wort-Folgen der Antwort stehen schon in der Frage (abgeschrieben)."""
    aw, uw = re.findall(r"\w+", answer.lower()), re.findall(r"\w+", user.lower())
    if len(aw) < 12:
        return False
    seen = {tuple(uw[i:i + 6]) for i in range(len(uw) - 5)}
    grams = [tuple(aw[i:i + 6]) for i in range(len(aw) - 5)]
    return sum(g in seen for g in grams) >= 0.6 * len(grams)


def _point_filler(answer: str) -> bool:
    points = _POINT_LINE.findall(answer)
    empty = sum(1 for sep, rest in points if len(rest.strip(" *.:")) < 4 or _POINT_GENERIC.search(rest)
                or (sep != ":" and _POINT_TALK.match(rest.strip())))
    return empty >= 2 and 2 * empty > len(points)


def _constraint_answer_ok(msgs: Sequence[Dict[str, str]]) -> bool:
    """Filter für smol-constraints (siehe oben); Platzhalter nur, wenn die Frage welche verlangt und
    selbst (ohne den Satz mit dieser Bitte) keine unausgefüllten enthält."""
    user = "\n".join(m["content"] for m in msgs if m["role"] == "user")
    answer = "\n".join(m["content"] for m in msgs if m["role"] == "assistant").strip()
    if _TEMPLATE_VAR.search(_CODE_BLOCK.sub(" ", answer)):
        if not _ASKS_PLACEHOLDER.search(user):
            return False
        rest = " ".join(x for x in re.split(r"(?<=[.!?])\s+|\n+", user) if not _ASKS_PLACEHOLDER.search(x))
        if _TEMPLATE_VAR.search(rest):
            return False
    if _LEAKED_VAR.search(answer) or _CONSTRAINT_META.search(answer) or _FILLER.search(answer) \
            or _point_filler(answer):
        return False
    if len(answer) > 2 and answer[0] in '"“' and answer[-1] in '"”' \
            and (not re.search(r"(?i)quot", user) or _NO_QUOTES.search(user)):
        return False
    return not _copied_from(user, answer)


def load_smoltalk(limit: int, seed: int = 0, subset: str = "smol-constraints") -> Iterator[Dict]:
    """HuggingFaceTB/smoltalk (v1), Teilmengen smol-constraints / smol-rewrite
    (beide Qwen2.5-72B-Instruct, siehe Modulbeschreibung). Englisch. smol-constraints wird
    gefiltert (_constraint_answer_ok)."""
    if subset not in ("smol-constraints", "smol-rewrite"):
        raise ValueError(f"Teilmenge {subset!r} ist nach der Datenpolitik nicht freigegeben")
    repo = "HuggingFaceTB/smoltalk"
    files = _resolve_files(repo, [f"data/{subset}/train-00000-of-00001.parquet"], f"data/{subset}", "train")
    name = "smoltalk_" + subset.split("-")[1] + "_en"
    n = 0
    for f in files:
        for r in iter_rows(repo, f, ["messages"], shuffle_groups=True, seed=seed):
            msgs = _msgs_from(r["messages"])
            if subset == "smol-constraints" and not _constraint_answer_ok(msgs):
                continue
            yield _conv(msgs, name, "en")
            n += 1
            if n >= limit:
                return


_ASSERT_LINE = re.compile(r"(?m)^\s*assert\s+.*$")
_PY_BLOCK = re.compile(r"```(?:python|py)?[ \t]*\n(.*?)```", re.S)
_TODO_COMMENT = re.compile(r"(?i)#\s*(?:todo\b|your code here|implement(?:ation)? (?:here|goes here)|add your code)")
# Metagerede über die Aufgabe ("the given instruction", "the instructions above")
_META_INSTRUCTION = re.compile(r"(?i)\b(?:the|this|these) (?:(?:given|provided|above|following|preceding|original|same|"
                               r"previous) )?instructions?\b|\binstructions? (?:above|given|provided)\b")
# eval/exec/globals() als Aufruf; Methoden wie model.eval() oder literal_eval bleiben
_DYNAMIC_CODE = re.compile(r"(?<![\w.])(?:eval|exec|globals)\s*\(")
_PY_NAMES = frozenset(dir(builtins)) | {"__name__", "__file__", "__doc__", "__builtins__", "__spec__",
                                        "__package__", "__module__", "__qualname__", "__class__"}


def _stub_body(body: Sequence[ast.stmt]) -> bool:
    """Nur Docstring, pass, ... oder raise NotImplementedError: keine Lösung."""
    rest = [x for x in body if not (isinstance(x, ast.Expr) and isinstance(x.value, ast.Constant)
                                    and isinstance(x.value.value, str))]
    return all(isinstance(x, ast.Pass)
               or (isinstance(x, ast.Expr) and isinstance(x.value, ast.Constant) and x.value.value is Ellipsis)
               or (isinstance(x, ast.Raise) and "NotImplementedError" in ast.dump(x)) for x in rest)


def _code_answer_ok(instruction: str, response: str) -> bool:
    """Statische Prüfung einer Python-Antwort (ausgeführt wird nichts): Die Aufgabe hat assert-Zeilen, der Code
    ist gültig, definiert eine darin aufgerufene Funktion oder Klasse (ruft kein assert eine auf, z. B.
    "assert result == 3", eine in der Aufgabe genannte), benutzt keine unbekannten Namen und hat keine leeren
    Rümpfe; die Antwort redet nicht über "the (given) instruction(s)" und nutzt weder eval/exec noch globals()."""
    asserts = _ASSERT_LINE.findall(instruction)
    code = "\n\n".join(_PY_BLOCK.findall(response))
    if not asserts or not code.strip() or _TODO_COMMENT.search(code) or _META_INSTRUCTION.search(response) \
            or _DYNAMIC_CODE.search(response):
        return False
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            tree = ast.parse(code)
    except (SyntaxError, ValueError, RecursionError, MemoryError):
        return False
    bound, used, defs = set(), set(), set()
    for x in ast.walk(tree):
        if isinstance(x, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            if _stub_body(x.body):
                return False
            defs.add(x.name)
        elif isinstance(x, ast.Name):
            (used if isinstance(x.ctx, ast.Load) else bound).add(x.id)
        elif isinstance(x, ast.arg):
            bound.add(x.arg)
        elif isinstance(x, (ast.Import, ast.ImportFrom)):
            bound.update((a.asname or a.name).split(".")[0] for a in x.names)
        elif isinstance(x, (ast.ExceptHandler, ast.MatchAs, ast.MatchStar)) and x.name:
            bound.add(x.name)
        elif isinstance(x, ast.MatchMapping) and x.rest:
            bound.add(x.rest)
    if used - bound - defs - _PY_NAMES:  # auch "from x import *": Namen nicht prüfbar, also verworfen
        return False
    called = {c for a in asserts for c in re.findall(r"(?<![.\w])([A-Za-z_]\w*)\s*\(", a)} - _PY_NAMES
    if called:
        return bool(called & defs)
    return any(re.search(r"\b" + re.escape(d) + r"\b", instruction) for d in defs)


def load_self_oss_instruct(limit: int, seed: int = 0) -> Iterator[Dict]:
    """bigcode/self-oss-instruct-sc2-exec-filter-50k (StarCoder2-15B, ausführungsgeprüft). Die Ausführungsprüfung
    des Datensatzes lässt viele falsche Antworten durch; nur Zeilen mit assert-Tests in der Aufgabe und
    statisch sauberem Code (_code_answer_ok; etwa 13.600 von 50.000)."""
    repo = "bigcode/self-oss-instruct-sc2-exec-filter-50k"
    n = 0
    for r in iter_rows(repo, "data/train-00000-of-00001.parquet", ["instruction", "response"],
                       shuffle_groups=True, seed=seed):
        if not r["instruction"] or not r["response"] or not _code_answer_ok(r["instruction"], r["response"]):
            continue
        yield _conv([{"role": "user", "content": r["instruction"]},
                     {"role": "assistant", "content": r["response"]}], "self_oss_instruct", "code")
        n += 1
        if n >= limit:
            return


def load_gsm8k(limit: int, seed: int = 0) -> Iterator[Dict]:
    """openai/gsm8k main/train; Lösungswege in Klartext, Schluss "The answer is N."."""
    n = 0
    for r in iter_rows("openai/gsm8k", "main/train-00000-of-00001.parquet", ["question", "answer"],
                       shuffle_groups=True, seed=seed):
        yield _conv([{"role": "user", "content": r["question"]},
                     {"role": "assistant", "content": convert_gsm8k_answer(r["answer"], "en")}], "gsm8k_en", "en")
        n += 1
        if n >= limit:
            return


_MC_EN = [
    ("{q}\n\n{opts}\n\nAnswer with the letter of the correct option.", "{L}. "),
    ("Question: {q}\n\nOptions:\n{opts}\n\nRespond with only the letter ({letters}).", "{L}. "),
    ("Multiple choice question:\n{q}\n\n{opts}\n\nWhich option is correct? Reply with a single letter.", "{L}) "),
]
_MC_DE = [
    ("{q}\n\n{opts}\n\nAntworte nur mit dem Buchstaben der richtigen Antwort.", "{L}. "),
    ("Frage: {q}\n\nAntwortmöglichkeiten:\n{opts}\n\nGib nur den Buchstaben ({letters}) der richtigen Lösung an.",
     "{L}. "),
    ("Multiple-Choice-Aufgabe:\n{q}\n\n{opts}\n\nWelche Option ist richtig? Antworte mit einem einzigen Buchstaben.",
     "{L}) "),
]


def format_multiple_choice(question: str, choices: Sequence[str], answer_idx: int, lang: str,
                           rng: random.Random) -> List[Dict[str, str]]:
    """Multiple-Choice-Aufgabe im Buchstabenformat; die Antwort ist nur der Buchstabe (2 bis 8 Optionen)."""
    if not 2 <= len(choices) <= 8 or not 0 <= answer_idx < len(choices):
        raise ValueError(f"Ungültige Multiple-Choice-Aufgabe: {len(choices)} Optionen, Antwort {answer_idx}")
    letters = "ABCDEFGH"[:len(choices)]
    tpl, opt_fmt = rng.choice(_MC_DE if lang == "de" else _MC_EN)
    opts = "\n".join(opt_fmt.format(L=letters[i]) + str(c).strip() for i, c in enumerate(choices))
    joiner = " oder " if lang == "de" else " or "
    letters_txt = ", ".join(letters[:-1]) + joiner + letters[-1] if len(letters) > 1 else letters
    user = tpl.format(q=question.strip(), opts=opts, letters=letters_txt)
    return [{"role": "user", "content": user}, {"role": "assistant", "content": letters[answer_idx]}]


def load_mmlu(limit: int, seed: int = 0, lang: str = "en", de_percent: int = 30) -> Iterator[Dict]:
    """cais/mmlu auxiliary_train (≈100k Fragen, Englisch). Ein fester Anteil
    (de_percent, per Hash der Frage) bekommt eine deutsche Aufgabenstellung
    (lang="de"), der Rest eine englische (lang="en") – ohne Überschneidung."""
    rng = random.Random(f"mmlu:{seed}:{lang}")
    n = 0
    for r in iter_rows("cais/mmlu", "auxiliary_train/train-00000-of-00001.parquet", ["train"],
                       shuffle_groups=True, seed=seed):
        t = r["train"]
        q, choices, ans = t["question"], list(t["choices"] or []), t["answer"]
        if not q or not 2 <= len(choices) <= 8 or ans is None or not 0 <= int(ans) < len(choices):
            continue
        is_de = zlib.crc32(q.encode("utf-8")) % 100 < de_percent
        if is_de != (lang == "de"):
            continue
        yield _conv(format_multiple_choice(q, choices, int(ans), lang, rng), f"mmlu_{lang}", lang)
        n += 1
        if n >= limit:
            return


def load_arc(limit: int, seed: int = 0) -> Iterator[Dict]:
    """allenai/ai2_arc, ARC-Challenge und ARC-Easy (train), Englisch, Buchstabenformat."""
    rng = random.Random(f"arc:{seed}")
    n = 0
    for f in ("ARC-Challenge/train-00000-of-00001.parquet", "ARC-Easy/train-00000-of-00001.parquet"):
        for r in iter_rows("allenai/ai2_arc", f, ["question", "choices", "answerKey"], seed=seed):
            labels = list(r["choices"]["label"])
            texts = list(r["choices"]["text"])
            key = str(r["answerKey"]).strip()
            if key not in labels or not 2 <= len(texts) <= 8 or len(labels) != len(texts):
                continue
            yield _conv(format_multiple_choice(r["question"], texts, labels.index(key), "en", rng), "arc_en", "en")
            n += 1
            if n >= limit:
                return


def _oasst_best_path(nodes: List[Dict]) -> Optional[List[Dict[str, str]]]:
    """Bester Pfad eines oasst-Baums: jeweils die bestbewertete Antwort (rank 0)
    und die Nutzer-Rückfrage, die selbst beantwortet wurde."""
    ok = [n for n in nodes if not n["deleted"] and n["review_result"] is not False and not n["synthetic"]]
    kids: Dict[str, List[Dict]] = defaultdict(list)
    roots = []
    for n in ok:
        (roots if n["parent_id"] is None else kids[n["parent_id"]]).append(n)
    if not roots or roots[0]["role"] != "prompter":
        return None
    path, cur = [], roots[0]
    while cur is not None:
        path.append(cur)
        ch = [k for k in kids.get(cur["message_id"], []) if k["role"] != cur["role"]]
        ch.sort(key=lambda k: k["rank"] if k["rank"] is not None else 99)
        if not ch:
            break
        if cur["role"] == "prompter":
            cur = ch[0]
        else:
            cand = [k for k in ch if any(c["role"] == "assistant" for c in kids.get(k["message_id"], []))]
            cur = cand[0] if cand else None
    while path and path[-1]["role"] != "assistant":
        path.pop()
    if len(path) < 2:
        return None
    return [{"role": "user" if p["role"] == "prompter" else "assistant", "content": p["text"]} for p in path]


# Antworten, in denen sich der Verfasser als "Open Assistant" (Projekt von LAION) ausgibt; foreign_identity
# erkennt nur die Form "I am ..." und ließe "As Open Assistant ..." oder "called Open Assistant" durch
_OPEN_ASSISTANT = re.compile(r"(?i)\bopen[\s-]?assistant|\bLAION\b")
# fremde Selbstvorstellungen ohne Modell- oder Firmennamen ("I am an open-source AI language model",
# "open-source version of ChatGPT", "a model developed on thousands of interactions")
_OASST_SELF = re.compile("(?i)" + "|".join([
    r"\b(?:i am|i'm|i’m|ich bin)\s+(?:(?:an?|ein|eine)\s+)?(?:[\w-]+\s+){0,2}?open[\s-]?sourced?\b",
    r"\bas an?\s+(?:[\w-]+\s+){0,2}?open[\s-]?source\s+(?:[\w-]+\s+){0,2}?(?:ai|assistant|model|chatbot|bot|llm)\b"
    r"[^.!?\n]{0,60}?\bi\b",
    r"\bopen[\s-]?source version of chat ?gpt\b",
    r"\bmodel\b[^.!?\n]{0,40}\b(?:developed|trained) on thousands\b",
    r"\b(?:i am|i'm|i’m)\s+(?:owned|maintained)\b[^.!?\n]{0,40}\bby the community\b",
]))
# auf "erzähl mir von dir" antworten Freiwillige als Mensch; verlangte Rollenspiele ("act as ...") bleiben
_SELF_QUESTION = re.compile(r"(?i)\b(?:tell me (?:\w+ ){0,3}?about (?:yourself|you)\b|who are you\b|"
                            r"what(?:'s|’s| is) your name\b|introduce yourself\b)")
_ROLE_PLAY = re.compile(r"(?i)\b(?:act(?:ing)? as|pretend|role[- ]?play|imagine|you are (?:a|an|now)\b|as if you|"
                        r"character|persona)")
_HUMAN_PERSONA = re.compile(r"(?i)\bmy name is (?![\[{<])|\bi was born\b|\bi(?: am|'m|’m) \d+ years old\b")


def _foreign_persona(msgs: Sequence[Dict[str, str]]) -> bool:
    """True, wenn eine Antwort sich als Open Assistant, anderes (Open-Source-)Modell oder auf die Frage nach der
    Person als Mensch vorstellt."""
    answers = [m["content"] for m in msgs if m["role"] == "assistant"]
    if any(_OPEN_ASSISTANT.search(a) or _OASST_SELF.search(a) for a in answers):
        return True
    user = "\n".join(m["content"] for m in msgs if m["role"] == "user")
    return bool(_SELF_QUESTION.search(user) and not _ROLE_PLAY.search(user)) \
        and any(_HUMAN_PERSONA.search(a) for a in answers)


def load_oasst2(limit: int, seed: int = 0, lang: str = "de") -> Iterator[Dict]:
    """OpenAssistant/oasst2 (von Menschen geschrieben): bester Gesprächspfad je Baum.
    Die Bäume liegen in der Datei zusammenhängend und werden der Reihe nach gelesen.
    Gespräche, deren Antworten eine fremde Identität behaupten (_foreign_persona), entfallen."""
    repo = "OpenAssistant/oasst2"
    files = _resolve_files(repo, ["data/train-00000-of-00001-88ba0162028a73fc.parquet",
                                  "data/validation-00000-of-00001-1deeef95c3248fe0.parquet"], "data", "")
    cols = ["message_id", "parent_id", "text", "role", "rank", "deleted", "review_result", "synthetic",
            "message_tree_id"]
    n = 0
    for f in files:
        cur_tree, buf = None, []
        for r in iter_rows(repo, f, cols, pre=["lang"], keep=lambda x: x["lang"] == lang):
            if r["message_tree_id"] != cur_tree:
                if buf:
                    p = _oasst_best_path(buf)
                    if p and not _foreign_persona(p):
                        yield _conv(p, f"oasst2_{lang}", lang)
                        n += 1
                        if n >= limit:
                            return
                cur_tree, buf = r["message_tree_id"], []
            buf.append(r)
        if buf:
            p = _oasst_best_path(buf)
            if p and not _foreign_persona(p):
                yield _conv(p, f"oasst2_{lang}", lang)
                n += 1
                if n >= limit:
                    return


# aya: Freiwillige antworten auf "Wie heißt du?" als Person oder Figur (Name, Herkunft, Wohnort)
_AYA_PERSONA = re.compile(r"(?i)\bmy name is (?![\[{<])|C4AI|\bI(?:'m|’m| am) from\b|\bI live in\b")
# Hinweise auf Englisch in kurzen Fragen und Antworten, bei denen guess_lang unsicher ist
_EN_HINT = re.compile(r"(?i)\b(?:the|what|which|who|where|when|why|how|please|write|translate|stands for)\b|"
                      r"^\W*(?:is|are|can|does|did|should|could|would|give|list|name|tell|explain|describe|pick|find)\b")
_EN_REPLY = re.compile(r"(?i)^\W*(?:yes|no|sure)\b")
_CODE_HINT = re.compile(r"(?m)^\s*(?:def |class |import |from \S+ import |print\(|function |SELECT |#include|<\w+)")
# häufige englische Funktionswörter; kurze, die auch in anderen Sprachen vorkommen ("i", "a", "no", "in", "on"),
# fehlen: guess_lang hält deshalb Somali oder Madagassisch mitunter für Englisch
_EN_STRONG = frozenset("""the of and to is are was were that this these those it its for you your with be been as what which
    who how why when where can could would should will have has had does did not they them their there from or by at we
    our about into than then but if some any all more most also please write give list explain describe following
    question answer yes between used use each other such only just very my me here his her he she do""".split())
# Web-Fiction-Kapitel ("... Chapter 12") und Beiträge mit Schlagwort-Listen (#...)
_AYA_CHAPTER = re.compile(r"(?i)\b(?:chapter|chap\.|episode)s?(?![a-z])[\s\-:#.]{0,4}"
                          r"(?:\d+|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|[ivx]+)\b)")
_HASHTAG = re.compile(r"(?<![\w&/#])#[^\W\d_]\w+")
_ASKS_HASHTAG = re.compile(r"(?i)hashtag|tweet|\bposts?\b|caption|instagram|social media")


def _aya_english(question: str, answer: str) -> bool:
    """Billige Sprachprüfung für aya_en (dort stehen auch indonesische, somalische, niederländische ... Zeilen
    unter "eng"): Antwort englisch; ist das unklar (kurz, Code), muss die Frage englisch sein. Zusätzlich braucht
    Frage oder Antwort ein Wort aus _EN_STRONG, eine längere Antwort (ohne Code) mindestens 3 % davon."""
    words = _WORD.findall(_CODE_BLOCK.sub(" ", answer).lower())
    if len(words) >= 20 and not _CODE_HINT.search(answer) and sum(w in _EN_STRONG for w in words) < 0.03 * len(words):
        return False
    if _EN_STRONG.isdisjoint(words) and _EN_STRONG.isdisjoint(_WORD.findall(question.lower())):
        return False
    lang = guess_lang(answer)
    if lang == "en":
        return True
    if lang != "unknown" and not _CODE_HINT.search(answer):
        return False
    q = guess_lang(question)
    return q == "en" or (q == "unknown" and bool(_EN_HINT.search(question) or _EN_REPLY.search(answer)))


def _aya_junk(question: str, answer: str) -> bool:
    """Web-Fiction-Kapitel oder ein Beitrag mit drei und mehr #Schlagwörtern, die niemand verlangt hat."""
    if _AYA_CHAPTER.search(question) or _AYA_CHAPTER.search(answer[:300]):
        return True
    code = "```" in answer or _CODE_HINT.search(answer) or re.search(r"(?m)[{};]\s*$", answer)
    return not code and len(_HASHTAG.findall(answer)) >= 3 and not _ASKS_HASHTAG.search(question)


def load_aya(limit: int, seed: int = 0, lang: str = "de") -> Iterator[Dict]:
    """CohereLabs/aya_dataset (von Menschen geschrieben), deutsche bzw. englische Zeilen. Antworten, die eine
    eigene Identität behaupten, entfallen; bei Englisch auch fremdsprachige Zeilen, bloße Wiederholungen der
    Frage, Web-Fiction-Kapitel und Schlagwort-Beiträge."""
    code = {"de": "deu", "en": "eng"}[lang]
    n = 0
    for r in iter_rows("CohereLabs/aya_dataset", "data/train-00000-of-00001.parquet", ["inputs", "targets"],
                       pre=["language_code"], keep=lambda x: x["language_code"] == code):
        if not r["inputs"] or not r["targets"]:
            continue
        q, a = r["inputs"], r["targets"]
        if _AYA_PERSONA.search(a) or _OPEN_ASSISTANT.search(a):
            continue
        if lang == "en" and (not _aya_english(q, a) or " ".join(q.lower().split()) == " ".join(a.lower().split())
                             or _aya_junk(q, a)):
            continue
        yield _conv([{"role": "user", "content": r["inputs"]}, {"role": "assistant", "content": r["targets"]}],
                    f"aya_{lang}", lang)
        n += 1
        if n >= limit:
            return


def load_identity(limit: int, seed: int = 0, facts: Optional[Dict[str, str]] = None) -> Iterator[Dict]:
    """Identitäts-Gespräche aus kern.identity (je zur Hälfte Deutsch und Englisch)."""
    from .identity import identity_conversations
    n_de = limit // 2
    for c in identity_conversations(n_de=n_de, n_en=limit - n_de, seed=seed, facts=facts):
        yield c


# ============================================================================ Zusatzquellen (Schwerpunkte)
def load_spelling(limit: int, seed: int = 0, lang: str = "de", mix_builtin: float = 0.3) -> Iterator[Dict]:
    """Rechtschreib-Aufgaben (kern.spelling.spelling_tasks): gezielt eingebaute Fehler in korrekten Sätzen.

    Die Sätze stammen zu (1 - mix_builtin) aus Texten (Deutsch: Wikipedia über FineWiki, CC BY-SA 4.0, ohne
    Überschriften, Tabellen und Listen; Englisch: FineWeb-Edu) und zu mix_builtin aus der eingebauten Liste
    kurzer Alltagssätze (kern.spelling.builtin_sentences), wie Nutzer sie tippen. Dokumente, die
    kern.safety.unsafe_reason meldet, fallen ganz weg, bevor Sätze herausgelöst werden. Fällt eine Datei
    unterwegs aus, geht es mit den übrigen weiter; reichen die Texte nicht, kürzt spelling_tasks den
    eingebauten Teil anteilig. Ganz ohne Texte -> SourceUnavailable."""
    from .spelling import spelling_tasks
    from .data import iter_parquet_texts
    if lang == "de":  # nicht FineWeb2-HQ: dort stehen Pornoseiten; wiki_qa_de nimmt andere Dateien (0, 3)
        srcs = [("HuggingFaceFW/finewiki", f"data/dewiki/000_{i:05d}.parquet") for i in (1, 2)]
    else:
        srcs = [("karpathy/fineweb-edu-100b-shuffle", f"shard_{i:05d}.parquet") for i in (1500, 1501)]
    errors: List[str] = []
    n_texts = n_unsafe = 0

    def texts() -> Iterator[str]:
        nonlocal n_texts, n_unsafe
        for repo, f in srcs:
            try:
                for text in iter_parquet_texts(repo, f, "text"):
                    n_texts += 1
                    # immer das ganze Dokument, nie nur ein Satz; unverändert übergeben, der Filter gleicht
                    # Leerraum und Silbentrennung selbst aus
                    if unsafe_reason(text) is not None:
                        n_unsafe += 1
                        continue
                    if lang != "de":
                        yield text
                        continue
                    for line in text.replace("\u00ad", "").replace("ⓘ", "").split("\n"):  # Absätze einzeln
                        if line.strip() and not line.lstrip().startswith(("#", "|", "*", "-")):
                            yield line
            except Exception as e:  # Netzwerk, fehlende oder kaputte Datei: nächste Datei versuchen
                errors.append(f"{f}: {type(e).__name__}: {e}")

    tasks = spelling_tasks(texts(), lang, limit, seed=seed, mix_builtin=mix_builtin)
    if not tasks:
        raise SourceUnavailable(f"spelling_{lang}: keine Webtexte lesbar ({'; '.join(errors) or 'leer'})")
    if errors:
        print(f"[spelling_{lang}] {len(errors)} Datei(en) nicht lesbar, weiter mit {n_texts} Texten: {errors[0]}",
              flush=True)
    if n_unsafe:
        print(f"[spelling_{lang}] Jugendschutz: {n_unsafe} von {n_texts} Dokumenten verworfen", flush=True)
    for t in tasks:
        yield _conv(t["messages"], f"spelling_{lang}", lang)


_DEF_RE = {"de": re.compile(r"\b(ist|war|sind|waren|bezeichnet|bezeichnen|nennt man)\b"),
           "en": re.compile(r"\b(is|was|are|were|refers to)\b")}
_WIKI_SKIP = re.compile(r"(Liste |Begriffsklärung|disambiguation|List of |\(|:|/)")  # "/": Unterseiten

# Aussprache (Lautschrift) und Lebensdaten in Klammern stehen nicht in der Antwort
_IPA = "[ˈˌːəɐɑɒæɓʙβɔɕçɗɖðʤɘɚɛɜɝɞɟʄɡɠɢʛɣɤɥɦɧħɨɪʝɭɬɫɮʟɱɯɰŋɳɲɴøɵɸθœɶʘɹɺɾɻʀʁɽʂʃʈʧʉʊʋⱱʌʍχʎʏʑʐʒʔʡʕʢ]"
_WIKI_PRON = re.compile(r"\[[^\]]*" + _IPA + r"[^\]]*\]|/[^/\s][^/]{0,60}" + _IPA + r"[^/]{0,60}/")
_WIKI_LIFE = re.compile(
    r"(?:^|[;,]\s*)\*\s|\*\s*(?:\d|um |ca\. |vor |nach )|†|\bgeb\.|\bgest\.|\bborn\b|\bdied\b|\bb\.\s*\d{4}|"
    r"\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December) \d{3,4}\s*[–-]|"
    r"(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{3,4}\s*[–-]")
_WIKI_COORD = re.compile(r"(?:Koordinaten|Coordinates|Download coordinates)\b|\d+°")
_WIKI_VERB = re.compile(r"\b(?:ist|war|sind|waren|wird|werden|is|was|are|were|refers)\b")
# nach diesen Kürzeln ("lat.", "Elizabeth II.") trennt SENT_RE fälschlich
_WIKI_ABBREV = re.compile(r"\b(?:[IVXL]{2,}|lat|latein|griech|engl|frz|franz|ital|span|russ|poln|ukr|jap|chin|arab|"
                          r"hebr|eigtl|ugs|wiss|internat|gespr|kurz|Abk|Chr|ehem|u|a|Mt|Ft|Lt|Col|Gen|Capt|Sgt|Rev|"
                          r"Hon|No|Mr|Sr|Jr|St|e\.g|i\.e|etc|approx|ca|vs|transl|var)\.$")


def _strip_brackets(line: str, drop: Callable[[str, str], bool]) -> str:
    """Entfernt Klammern (auch geschachtelt), für die `drop(Inhalt, Text davor)` gilt; ungeschlossene bleiben."""
    out: List[str] = []
    stack: List[List[str]] = []
    for ch in line:
        if ch == "(":
            stack.append([])
        elif ch == ")" and stack:
            inner = "".join(stack.pop())
            (stack[-1] if stack else out).append("" if drop(inner, "".join(out)) else "(" + inner + ")")
        else:
            (stack[-1] if stack else out).append(ch)
    out.extend("(" + "".join(inner) for inner in stack)
    return "".join(out)


def _wiki_lead(text: str, max_sents: int = 3) -> Tuple[List[str], List[str]]:
    """Die ersten (höchstens max_sents) Sätze der Einleitung, lückenlos ab dem ersten, und die entfernten
    Klammern mit Lebensdaten beim Titel selbst (erste Zeile, vor dem ersten Verb). Beim ersten unbrauchbaren
    Satz ist Schluss."""
    from .spelling import SENT_RE, _MOJIBAKE
    lines: List[str] = []
    for raw in text.split("\n"):
        line = raw.strip()
        if not line or (not lines and _WIKI_COORD.match(line)):
            continue
        if line.startswith(("#", "|", "*", "-", "!")):  # Titel, Infoboxen, Tabellen, Listen, Bilder
            if lines:
                break
            continue
        lines.append(line)
    sents: List[str] = []
    life: List[str] = []
    for i, line in enumerate(lines):
        line = re.sub(r"[ \t\u00a0\u202f]+", " ", line.replace("\u00ad", "").replace("ⓘ", ""))
        found: List[str] = []

        def drop(inner: str, before: str) -> bool:
            if _WIKI_LIFE.search(inner.strip()):
                if not _WIKI_VERB.search(before):  # sonst die Daten einer später genannten Person
                    found.append(inner)
                return True
            words = ("Aussprache", "pronounced", "pronunciation")
            return bool(_WIKI_PRON.search(inner)) or any(k in inner for k in words)

        line = _WIKI_PRON.sub("", _strip_brackets(line, drop))
        line = re.sub(r" {2,}", " ", re.sub(r"\s+([,.;:!?])(?=\s|$)", r"\1", line)).strip()
        if i == 0:
            life = found
        parts: List[str] = []
        for p in SENT_RE.split(line):
            if parts and (_WIKI_ABBREV.search(parts[-1]) or parts[-1].count("(") > parts[-1].count(")")):
                parts[-1] += " " + p
            else:
                parts.append(p)
        for p in (x.strip() for x in parts):
            if not p:
                continue
            if not (10 <= len(p) <= 400 and p[-1] in ".!?" and not _MOJIBAKE.search(p)
                    and not any(x in p for x in ("http", "www.", "@", "|", "[", "]", "{", "}", "©", "..."))
                    and p.count("(") == p.count(")")
                    and (not sents or p[0].isupper() or p[0].isdigit() or p[0] in "„“\"«‚'")):
                return sents, life
            sents.append(p)
            if len(sents) == max_sents:
                return sents, life
    return sents, life


# Berufe im ersten Satz -> Biografie ("Wer ist ...?" statt "Was ist ...?"). Vor dem Beruf dürfen nur
# Beiwörter und weitere Berufe stehen, keine Präpositionen ("ein Film über den Maler" ist kein Maler).
# "Produzent" und "Segler" zählen nur als eigenes Wort oder mit Medien-/Sportvorsatz (nicht "Getränkeproduzent",
# "Großsegler"), "-loge" nur nach o/a ("Biologe", nicht "Freimaurerloge").
_PRODUZENT = (r"(?:(?<![\wäöüß])(?<![Ll][Kk][Ww]-)(?<![Pp][Kk][Ww]-)(?<!Auto-)|(?<=[Ff]ilm)|(?<=[Mm]usik)|"
              r"(?<=[Ff]ernseh)|(?<=[Tt]heater)|(?<=[Vv]ideo)|(?<=[Rr]adio)|(?<=[Hh]örfunk)|(?<=[Hh]örspiel)|"
              r"(?<=[Pp]latten)|(?<=[Tt]on)|(?<=[Mm]edien)|(?<=[Ss]how)|(?<=[Mm]usical)|(?<=[Ss]piele)|(?<=[Kk]ino))"
              r"[Pp]roduzent")
_SEGLER = (r"(?:(?<![\wäöüß])|(?<=[Rr]egatta)|(?<=[Hh]ochsee)|(?<=[Ee]inhand)|(?<=[Pp]rofi)|(?<=[Ww]eltum)|"
           r"(?<=[Ss]port)|(?<=[Yy]acht)|(?<=[Jj]ollen))[Ss]egler")
_BERUF_DE = (r"(?:[Pp]olitiker|[Ss]chauspieler|[Ss]änger|[Mm]usiker|[Ss]chriftsteller|[Aa]utor|[Mm]aler|[Kk]omponist|"
             r"(?<![Vv]er)[Dd]ichter|[Jj]ournalist|[Hh]istoriker|[Ww]issenschaftler|[Pp]hysiker|[Cc]hemiker|"
             r"[Mm]athematiker|[Jj]urist|[Uu]nternehmer|[Ss]portler|(?<![Vv]or)[Ll]äufer|[Rr]egisseur|[Aa]rchitekt|"
             r"[Ff]otograf|[Bb]ildhauer|[Dd]iplomat|[Pp]hilosoph|[Pp]rofessor|[Ii]ngenieur|[Mm]oderator|[Rr]apper|"
             r"[Kk]abarettist|[Kk]omiker|[Dd]irigent|[Pp]ianist|[Gg]itarrist|[Ss]chlagzeuger|[Ii]llustrator|"
             r"[Gg]rafiker|[Tt]änzer|[Ll]ehrer|[Ff]ußballer|[Hh]andballer|[Ff]ahrer|[Ss]chwimmer|[Tt]urner|[Rr]inger|"
             r"[Ff]echter|[Gg]olfer|" + _SEGLER + r"|[Ss]chütze|(?<!Platten)(?<![Aa]b)(?<!CD-)[Ss]pieler|[Tt]rainer|"
             r"[Bb]ürgermeister|[Mm]inister|[Mm]ediziner|[Cc]hirurg|[Pp]sychiater|[Aa]potheker|" + _PRODUZENT + r"|"
             r"[Ii]nformatiker|[Ll]andwirt|[Vv]erleger|[Ff]orscher|[Aa]ktivist)(?:in)?|Arzt|Ärztin|[\wäöü]*arzt|"
             r"[\wäöü]*ärztin|[\wäöü]*[oa]log(?:e|in)|[Gg]eograf|[Tt]heolog(?:e|in)|[Pp]farrer(?:in)?|[Bb]ischof|"
             r"[Kk]aufmann|[Oo]ffizier|[Gg]eneral(?:major|leutnant)?|[Aa]dmiral|[Rr]abbiner|[Kk]önigin|[Kk]önig|"
             r"[Kk]aiser(?:in)?|[Aa]bgeordnete[r]?|[Aa]nwalt|[Aa]nwältin|[Kk]ünstler(?:in)?|[Mm]odel")
_PERSON = {
    "de": re.compile(
        r"\b(?:ist|war) (?:ein|eine) (?:(?!(?:über|von|vom|des|der|die|das|den|dem|in|im|an|am|mit|für|zum|zur|bei|"
        r"nach|aus|auf|durch|als|zu)\b)(?:[a-zäöü][\wäöüß-]*|US-[\wäöüß-]+|Schweizer|Wiener|Berliner|Tiroler|"
        r"Südtiroler),? (?:und |sowie )?|[A-ZÄÖÜ][\wäöüß-]*(?:,| und| sowie) ){0,6}?"
        r"[\wÄÖÜäöüß-]*(?:" + _BERUF_DE + r")\b(?!-)"),  # nicht "eine Arzt- und Familienreihe"
    "en": re.compile(
        r"\b(?:is|was) an? (?:(?!(?:about|by|of|for|with|from|on|in|at|to|the|a|an|or|hosted|directed|produced|"
        r"written|featuring|starring|based)\b)[\w'-]+,? (?:and )?){0,6}?"
        r"(?:politician|actor|actress|singer|songwriter|musician|writer|screenwriter|playwright|author|novelist|poet|"
        r"painter|composer|journalist|historian|scientist|physicist|chemist|mathematician|physician|doctor|surgeon|"
        r"psychiatrist|lawyer|attorney|judge|bishop|priest|rabbi|businessman|businesswoman|entrepreneur|footballer|"
        r"cricketer|athlete|boxer|wrestler|golfer|cyclist|swimmer|rower|skier|sprinter|director|filmmaker|architect|"
        r"photographer|sculptor|officer|soldier|admiral|diplomat|philosopher|professor|engineer|designer|rapper|"
        r"economist|activist|scholar|theologian|psychologist|biologist|geologist|astronomer|botanist|zoologist|"
        r"sociologist|anthropologist|archaeologist|linguist|comedian|dancer|pianist|guitarist|drummer|violinist|"
        r"chef|nurse|teacher|educator|fashion model|(?:record|film|television|music) producer|linebacker|"
        r"quarterback|pitcher|goalkeeper|jockey|gymnast|judoka|fencer|canoeist|triathlete|sailor|(?:football|"
        r"basketball|baseball|soccer|hockey|tennis|golf|cricket|rugby|volleyball|handball|chess|snooker|squash|"
        r"badminton|netball|polo|lacrosse|softball|darts|poker|head) (?:player|coach))\b"),
}
# Der erste Satz nennt eine Organisation oder Sache, auch wenn ein Berufswort darin vorkommt ("ist eine russische
# Baugesellschaft und Generalunternehmer", "was a newspaper published in ...")
_NOT_PERSON = {
    "de": re.compile(
        r"\b(?:ist|war|sind|waren) (?:ein|eine) (?:(?:[a-zäöü][\wäöüß-]*|US-[\wäöüß-]+|Schweizer|Wiener|Berliner|"
        r"Tiroler|Südtiroler),? (?:und |sowie )?){0,4}?[\wÄÖÜäöüß-]*(?:[Gg]esellschaft|[Uu]nternehmen|[Ff]irma|"
        r"[Kk]onzern|[Zz]eitung|[Zz]eitschrift|[Mm]agazin|[Vv]erein|[Vv]erband|[Oo]rchester|"
        r"[Ee]nsemble|[Vv]erlag|[Ss]chiff|[Ss]erie|[Rr]eihe|[Ff]ilm|[Rr]oman|[Aa]lbum|[Ss]chule)\b(?!-)"),
    "en": re.compile(
        r"\b(?:is|was|are|were) (?:an?|the) (?:(?!(?:about|by|of|for|with|from|on|in|at|to|a|an|or)\b)[\w'-]+,? )"
        r"{0,5}?(?:company|corporation|newspaper|magazine|journal|band|orchestra|choir|ship|office|organisation|"
        r"organization|firm|brand|rank|series|film|album|song|novel)(?=\s*(?:[.;(]|(?:published|based|in|"
        r"from|that|which|founded|established|located|formed|consisting)\b))"),
}
# Listen und Übersichten: angekündigt wird etwas, das in der Antwort nicht folgt
_LIST_INTRO = {
    "de": re.compile(r"(?:(?:Die|Diese) folgende[n]? |Folgende[nr]? |Hier folg\w*\b|"
                     r"Hier (?:ist|sind|finden Sie)\b[^.]*\b(?:aufgelistet|aufgeführt|Liste|Übersicht)\b|"
                     r"(?:Dies|Das) (?:ist|sind) (?:eine |die )?(?:Liste|Übersicht|Aufstellung)\b|"
                     r"(?:Die|Diese) (?:Liste|Tabelle|Übersicht|Aufstellung) (?:der|von|enthält|zeigt|umfasst|führt|"
                     r"nennt)\b)"),
    "en": re.compile(r"(?:This(?: is)?(?: an?| the)?(?: [\w-]+){0,3}? (?:list|discography|filmography)\b|"
                     r"The following\b|Below is\b|Here (?:is|are)\b[^.]*\blist\b)"),
}


def _wiki_person(lang: str, title: str, first: str, life: Sequence[str]) -> bool:
    """Biografie? Nicht bei Organisationen und Sachen, nicht bei "Die ..."/"Eine ..."/"A ..." am Anfang; "Der ..."
    und "The ..." nur mit Lebensdaten ("The Archdeacon of ..." ist ein Amt)."""
    if not (life or _PERSON[lang].search(first)) or _NOT_PERSON[lang].search(first):
        return False
    art = re.match(r"(Die|Das|Ein|Eine|Der|The|A|An) ", first)
    return art is None or title.startswith("An ") or (art.group(1) in ("Der", "The") and bool(life))


# Fragevorlagen je Fall: Person, Titel mit Artikel aus dem ersten Satz (bestimmt/unbestimmt, Ein-/Mehrzahl),
# Titel ohne Artikel, sonst neutral (grammatisch für jeden Titel)
_WIKI_Q = {
    "de": {
        "person": ["Wer {v} {t}?", "Was weißt du über {t}?", "Erzähl mir etwas über {t}.",
                   "Kannst du mir sagen, wer {t} {v}?"],
        "def": ["Was {v} {a} {n}?", "Kannst du mir sagen, was {a} {n} {v}?", "Erkläre mir kurz: {t}",
                "{t} – was ist das?", "Was weißt du zum Thema {t}?"],
        "def_plural": ["Was {v} die {n}?", "Was weißt du über die {n}?", "Erkläre mir kurz: {t}",
                       "{t} – was ist das?"],
        "indef": ["Was {v} {a} {n}?", "Kannst du mir erklären, was {a} {n} {v}?", "Erkläre mir kurz: {t}",
                  "{t} – was ist das?", "Was weißt du zum Thema {t}?"],
        "bare": ["Was {v} {t}?", "Was weißt du über {t}?", "Erkläre mir kurz: {t}", "{t} – was ist das?"],
        "neutral": ["Was weißt du über {q}?", "Erzähl mir etwas über {q}.", "Was weißt du zum Thema {q}?"],
    },
    "en": {
        "person": ["Who {v} {t}?", "Tell me about {t}.", "What do you know about {t}?",
                   "Can you tell me who {t} {v}?"],
        "def": ["What {v} the {n}?", "Tell me about the {n}.", "What do you know about the {n}?",
                "Briefly explain the {n}."],
        "def_plural": ["What {v} the {n}?", "Tell me about the {n}.", "What do you know about the {n}?"],
        "indef": ["What {v} {a} {n}?", "Can you explain what {a} {n} {v}?", "Briefly explain what {a} {n} {v}."],
        "bare": ["What {v} {t}?", "Briefly explain {t}.", "What do you know about {t}?", "Tell me about {t}."],
        "neutral": ["What do you know about {q}?", "Tell me about {q}.", "Can you tell me something about {q}?"],
    },
}


def _wiki_question(lang: str, title: str, first: str, life: Sequence[str], rnd: random.Random) -> str:
    """Grammatisch passende Frage zum Titel; Artikel, Zahl und Zeit kommen aus dem ersten Satz."""
    m = _DEF_RE[lang].search(first)
    verb = m.group(1) if m else ""
    plural = verb in ("sind", "waren", "bezeichnen", "are", "were")
    past = verb in ("war", "waren", "was", "were")
    fields = {"t": title, "n": title, "a": ""}
    articles = ("der", "die", "das", "ein", "eine") if lang == "de" else ("the", "a", "an")
    with_article = title.split()[0].lower() in articles
    fields["q"] = ("„{}“" if lang == "de" else '"{}"').format(title) if with_article else title
    kind = "neutral"
    if _wiki_person(lang, title, first, life):
        kind, plural = "person", plural and bool(re.search(r" (?:&|und|and) ", title))  # "Wer sind A & B?"
        past = past or any("†" in x or "died" in x or "gest." in x or re.search(r"\d\s*[–-]\s*(?:c\.\s*)?\d", x)
                           for x in life)
    elif not with_article:
        verbs = "ist|sind|war|waren|bezeichnet|bezeichnen" if lang == "de" else "is|are|was|were|refers to"
        # danach (höchstens ein Klammerzusatz und eine Apposition) folgt gleich das Verb
        after = r"(?=(?: \((?:[^()]|\([^()]*\))*\))?(?:,[^,.]{0,80},)? (?:" + verbs + r")\b)"
        arts = "Der|Die|Das|Ein|Eine" if lang == "de" else "The|A|An"
        am = re.match("(" + arts + r") ((?i:" + re.escape(title) + "))" + after, first)
        if am:
            a = am.group(1).lower()
            fields.update(a=a, n=am.group(2))
            if a in ("der", "die", "das", "the"):
                kind = "def_plural" if plural else "def"
            else:
                kind = "indef"
        elif re.match(re.escape(title) + after, first) and (len(title.split()) == 1 or any(map(str.isdigit, title))):
            kind = "bare"  # mehrteilige Titel ohne Artikel können Namen sein -> neutral
    if lang == "de":
        fields["v"] = {(False, False): "ist", (False, True): "war",
                       (True, False): "sind", (True, True): "waren"}[plural, past]
    else:
        fields["v"] = {(False, False): "is", (False, True): "was",
                       (True, False): "are", (True, True): "were"}[plural, past]
    pool = list(_WIKI_Q[lang][kind])
    if lang == "de" and kind == "def" and fields["a"] in ("die", "das"):
        pool.append("Was weißt du über {a} {n}?")
    if lang == "de" and kind == "indef" and fields["a"] == "eine" and " " not in fields["n"]:
        pool.append("Was versteht man unter einer {n}?")  # mehrteilig würde sich beugen ("einer asphärischen ...")
    return rnd.choice(pool).format(**fields)


def load_wiki_qa(limit: int, seed: int = 0, lang: str = "de") -> Iterator[Dict]:
    """Wissensfragen zum Artikeltitel ("Wer ist ...?", "Was ist ...?") -> die ersten ein bis drei Sätze der
    Einleitung (FineWiki, CC BY-SA 4.0). Die Antwort beginnt immer mit dem ersten Satz des Artikels;
    Lebensdaten und Aussprache in Klammern entfallen (_wiki_lead)."""
    repo = "HuggingFaceFW/finewiki"
    wiki = "dewiki" if lang == "de" else "enwiki"
    files = _list_files(repo, "data", wiki)
    if not files:
        raise SourceUnavailable(f"finewiki {wiki}: keine Dateien")
    rnd = random.Random(seed)
    n = 0
    for f in files[-1:] + files[:1]:
        for r in iter_rows(repo, f, ["title", "text"], shuffle_groups=True, seed=seed):
            t, text = (r.get("title") or "").strip(), r.get("text") or ""
            if not t or len(t) > 60 or _WIKI_SKIP.search(t) or len(text) < 400:
                continue
            sents, life = _wiki_lead(text)
            sents = list(itertools.takewhile(lambda s: not _LIST_INTRO[lang].match(s), sents))
            if not sents or len(sents[0]) < 40 or t.split()[0].lower() not in sents[0].lower() \
                    or not _DEF_RE[lang].search(sents[0]) or (len(sents) < 2 and len(sents[0]) < 80):
                continue
            ans = " ".join(sents[:rnd.choice([2, 2, 3])])
            q = _wiki_question(lang, t, sents[0], life, rnd)
            yield _conv([{"role": "user", "content": q}, {"role": "assistant", "content": ans}], f"wiki_qa_{lang}", lang)
            n += 1
            if n >= limit:
                return


def _unique_conversations(make: Callable[[int, int], List[Dict]], limit: int, seed: int,
                          max_rounds: int = 40) -> Iterator[Dict]:
    """Verschiedene Gespräche aus einem Vorlagen-Generator make(n, seed).

    Vorlagen wiederholen sich beim zufälligen Ziehen; build_sft würde die Doppelten ohnehin
    verwerfen (gleicher dedup_key), und vom Limit bliebe nur ein Bruchteil übrig. Deshalb wird in
    Runden mit neuem Startwert gezogen, bis `limit` verschiedene Gespräche beisammen sind oder eine
    Runde nichts Neues mehr bringt. Mehr Gewicht bekommt eine solche Quelle über "repeat" im Plan
    (Kopien landen dank pack_order nie in derselben Zeile)."""
    seen = set()
    n = 0
    for r in range(max_rounds):
        new = 0
        for c in make(max(limit, 1000), seed + 1_000 * r):
            msgs = clean_messages(c["messages"])
            if msgs is None:
                continue
            k = dedup_key(msgs)
            if k in seen:
                continue
            seen.add(k)
            new += 1
            yield _conv(c["messages"], c["source"], c["lang"])
            n += 1
            if n >= limit:
                return
        if new == 0:
            return


def load_shell_basics(limit: int, seed: int = 0) -> Iterator[Dict]:
    """Kuratierte Shell-/Bash-Aufgaben (kern.shell_basics, eigene Vorlagen, kein LLM): je Aufgabe eine
    geprüfte Standardlösung mit mehreren Frage-Varianten, Deutsch und Englisch."""
    from .shell_basics import shell_conversations
    yield from _unique_conversations(shell_conversations, limit, seed)


def load_web_basics(limit: int, seed: int = 0) -> Iterator[Dict]:
    """Kuratierte HTML-/CSS-/JavaScript-Aufgaben (kern.web_basics, eigene Vorlagen, kein LLM),
    Deutsch und Englisch."""
    from .web_basics import web_conversations
    yield from _unique_conversations(web_conversations, limit, seed)


def load_svg_basics(limit: int, seed: int = 0) -> Iterator[Dict]:
    """Kuratierte SVG-Aufgaben (kern.svg_basics: Icons, Grafiken, Einbettung in HTML/CSS/JS, Fehlersuche;
    eigene Vorlagen, kein LLM), Deutsch und Englisch."""
    from .svg_basics import svg_conversations
    yield from _unique_conversations(svg_conversations, limit, seed)


def load_python_basics(limit: int, seed: int = 0) -> Iterator[Dict]:
    """Kuratierte Python-Aufgaben (kern.python_basics: Code, Programme, Fehlermeldungen, Fehlersuche,
    Erklärungen; Beispielcode ausgeführt, kein LLM), Deutsch und Englisch."""
    from .python_basics import python_conversations
    yield from _unique_conversations(python_conversations, limit, seed)


def load_shell_advanced(limit: int, seed: int = 0) -> Iterator[Dict]:
    """Fortgeschrittene Shell-/Bash-Aufgaben (kern.shell_advanced: Skripte, Pipelines, Fehlersuche;
    eigene Vorlagen, Syntax geprüft, kein LLM), Deutsch und Englisch."""
    from .shell_advanced import shell_advanced_conversations
    yield from _unique_conversations(shell_advanced_conversations, limit, seed)


def load_smalltalk(limit: int, seed: int = 0, de_share: float = 0.65) -> Iterator[Dict]:
    """Smalltalk aus kern.smalltalk (eigene Vorlagen) über _unique_conversations: Die Vorlagen liefern bei
    einem Zug nur ~1/3 verschiedene Gespräche (6.000 gezogen -> ~1.950 verschieden), deshalb in Runden
    ziehen, bis `limit` verschiedene beisammen sind. Englisch ist schneller erschöpft (~3.500 verschiedene),
    der deutsche Anteil steigt bei großen Limits deshalb über de_share."""
    from .smalltalk import smalltalk_conversations

    def make(n: int, s: int) -> List[Dict]:
        n_de = int(n * de_share)
        return [dict(c, source="smalltalk") for c in smalltalk_conversations(n_de, n - n_de, s)]

    yield from _unique_conversations(make, limit, seed)


def _extra(fn_name: str) -> Callable[..., Iterator[Dict]]:
    """Lader aus kern.sft_extra erst beim Aufruf importieren (sft_extra importiert dieses Modul)."""
    def fn(limit: int, seed: int = 0, **kw) -> Iterator[Dict]:
        from . import sft_extra
        return getattr(sft_extra, fn_name)(limit, seed=seed, **kw)
    fn.__name__ = fn.__qualname__ = fn_name
    fn.__doc__ = f"Siehe kern.sft_extra.{fn_name}."
    return fn


# Name -> (Ladefunktion, feste Argumente, Bereich für die Statistik: "de", "en", "code" oder "de+en")
SOURCES: Dict[str, Tuple[Callable[..., Iterator[Dict]], Dict, str]] = {
    "euromultisynth_de": (load_euromultisynth_de, {}, "de"),
    "smoltalk2_multilingual_de": (load_smoltalk2_multilingual_de, {}, "de"),
    "mmlu_de": (load_mmlu, {"lang": "de"}, "de"),
    "oasst2_de": (load_oasst2, {"lang": "de"}, "de"),
    "aya_de": (load_aya, {"lang": "de"}, "de"),
    "smoltalk_rewrite_en": (load_smoltalk, {"subset": "smol-rewrite"}, "en"),
    "smoltalk_constraints_en": (load_smoltalk, {"subset": "smol-constraints"}, "en"),
    "mmlu_en": (load_mmlu, {"lang": "en"}, "en"),
    "oasst2_en": (load_oasst2, {"lang": "en"}, "en"),
    "gsm8k_en": (load_gsm8k, {}, "en"),
    "aya_en": (load_aya, {"lang": "en"}, "en"),
    "arc_en": (load_arc, {}, "en"),
    "identity": (load_identity, {}, "de+en"),
    "spelling_de": (load_spelling, {"lang": "de"}, "de"),
    "spelling_en": (load_spelling, {"lang": "en"}, "en"),
    "wiki_qa_de": (load_wiki_qa, {"lang": "de"}, "de"),
    "wiki_qa_en": (load_wiki_qa, {"lang": "en"}, "en"),
    "smalltalk": (load_smalltalk, {}, "de+en"),
    # Python
    "self_oss_instruct": (load_self_oss_instruct, {}, "code"),
    "opencodeinstruct": (_extra("load_opencodeinstruct"), {}, "code"),
    "mbpp": (_extra("load_mbpp"), {}, "code"),
    "code_contests_py": (_extra("load_code_contests_py"), {}, "code"),
    "python_basics": (load_python_basics, {}, "code"),
    # HTML/CSS/JavaScript
    "web_basics": (load_web_basics, {}, "code"),
    # Shell/Bash
    "shell_basics": (load_shell_basics, {}, "code"),
    "shell_advanced": (load_shell_advanced, {}, "code"),
    "tldr_pages_en": (_extra("load_tldr_pages"), {"lang": "en"}, "code"),
    "tldr_pages_de": (_extra("load_tldr_pages"), {"lang": "de"}, "code"),
    "nl2bash": (_extra("load_nl2bash"), {}, "code"),
    "bash_instruct_55k": (_extra("load_bash_instruct"), {}, "code"),
    # SVG
    "svg_basics": (load_svg_basics, {}, "code"),
    "icon_svg": (_extra("load_icon_svg"), {}, "code"),
    "svg_sft_aixon": (_extra("load_svg_aixon"), {}, "code"),
}
# Quellen aus eigenen Vorlagen: brauchen kein Netz und werden auch offline gebaut.
OFFLINE_SOURCES = {"identity", "smalltalk", "shell_basics", "web_basics", "svg_basics", "python_basics",
                   "shell_advanced"}
# Jugendschutz (kern.safety): eigene Vorlagen, Wikipedia und Prüfungsfragen sind redaktionell geprüft; dort
# verwirft build_sft nur eindeutig Pornografisches (Biologie- und Medizinfragen bleiben erhalten). Alle anderen
# Quellen, auch "conversations" im Plan, werden streng geprüft.
CURATED_SOURCES = OFFLINE_SOURCES | {"wiki_qa_de", "wiki_qa_en", "mmlu_de", "mmlu_en", "arc_en", "gsm8k_en"}

# Geschätzter deutscher Anteil je Quelle (Sprache der Nutzerfrage) für plan_shares(); nicht genannte
# Quellen: Bereich "de" -> 1, "en"/"code" -> 0, "de+en" -> 0,5. Vorlagen-Generatoren ziehen 55 % Deutsch,
# Smalltalk wird bei großen Limits deutschlastig (Englisch erschöpft, siehe load_smalltalk), icon_svg hat
# nur für Icon-Namen aus der eingebauten Wörterliste eine deutsche Frage (~3.500 von ~22.500).
DE_SHARE: Dict[str, float] = {"identity": 0.5, "smalltalk": 0.78, "shell_basics": 0.55, "web_basics": 0.55,
                              "svg_basics": 0.55, "python_basics": 0.55, "shell_advanced": 0.55,
                              "tldr_pages_de": 1.0, "icon_svg": 0.23, "mbpp": 0.35}

# Standardmischung v5, ~460k Gespräche (Limit x repeat). Bei kleinen Quellen (oasst2, aya, arc, gsm8k,
# mbpp, tldr_pages_de) ist das Limit höher als der Bestand -> alles. Sprachen (Nutzerfrage, plan_shares):
# Deutsch ~43 %, sonst Englisch; Bereiche: Deutsch ~30 %, Englisch ~26 %, Code ~38 %, gemischt ~5 %.
PLAN: Dict[str, object] = {
    # Deutsch: Chat, Wissen, Rechtschreibung. smoltalk2_multilingual_de fehlt bewusst (übersetzte
    # Llama-3.1-Prompts, siehe oben); EuroMultiSynth hat ~223k Zeilen mit judge_score 10, je Gesprächsanfang
    # aber höchstens 300 (load_euromultisynth_de).
    "euromultisynth_de": 80_000,
    "mmlu_de": 10_000,
    "oasst2_de": 2_000,     # ~560 beste Pfade vorhanden
    "aya_de": 1_000,        # ~240 Zeilen vorhanden
    # Rechtschreibung: 30 % eingebaute Alltagssätze (dass/das, Kommas, seit/seid ...), 70 % Webtext-Sätze
    "spelling_de": 30_000,
    "wiki_qa_de": 18_000,
    # Englisch: Chat, Wissen, Mathe, Rechtschreibung
    "smoltalk_rewrite_en": 38_000,
    "smoltalk_constraints_en": 23_000,  # ~23.700 der 34.424 Zeilen bestehen die Filter
    "mmlu_en": 20_000,
    "oasst2_en": 10_000,    # ~5.260 beste Pfade vorhanden
    "gsm8k_en": 7_473,
    "aya_en": 4_000,        # ~3.670 Zeilen vorhanden
    "arc_en": 3_370,
    "spelling_en": 8_000,
    "wiki_qa_en": 10_000,
    # Identität (je 2.500 DE/EN) doppelt; Smalltalk: 7.000 verschiedene Gespräche doppelt
    "identity": {"limit": 5_000, "repeat": 2},
    "smalltalk": {"limit": 7_000, "repeat": 2},
    # Python (~103k): StarCoder2- und Qwen-Coder-Daten mit Testprüfung, MBPP und Wettbewerbslösungen von
    # Menschen, dazu die kuratierten Aufgaben (324 Aufgaben, 6.000 Gespräche x 2). self_oss_instruct (~13.600
    # Zeilen bestehen die statische Prüfung) bleibt klein, weil darin mehr falsche Lösungen stecken als in
    # OpenCodeInstruct (dort nur Antworten, die alle Tests bestehen).
    "self_oss_instruct": 6_000,
    "opencodeinstruct": 80_000,  # alle Tests bestanden; Python ist im Fähigkeitstest die schwächste Stelle
    "mbpp": {"limit": 1_000, "repeat": 2},   # 474 Aufgaben (train+validation+prompt), 436 nach Filtern
    "code_contests_py": 4_000,
    "python_basics": {"limit": 6_000, "repeat": 2},
    # HTML/CSS/JavaScript (~16k): nur kuratierte Vorlagen (opc_webcode ist entfernt, siehe oben). 209 Aufgaben
    # mit ~330 Antworten: über ~2.000 verschiedene Gespräche hinaus kämen fast nur noch Nachfragen dazu
    # (bei 6.000 wären es 68 % statt 27 %), deshalb 2.000 x 8
    "web_basics": {"limit": 2_000, "repeat": 8},
    # Shell/Bash (~44k): kuratierte Grundlagen (shell_basics) und Fortgeschrittenes (shell_advanced), tldr
    # (Frage nennt das Werkzeug), NL2Bash (streng gefiltert), bash-instruct (eine Lösung je Anfrage)
    "shell_basics": {"limit": 6_000, "repeat": 2},
    "shell_advanced": {"limit": 5_000, "repeat": 2},
    "tldr_pages_en": 10_000,
    "tldr_pages_de": {"limit": 3_000, "repeat": 2},  # ~1.850 Gespräche vorhanden
    "nl2bash": 2_000,  # Prüfung: ~1 von 7 Paaren inhaltlich falsch, deshalb klein gehalten
    "bash_instruct_55k": 6_000,
    # SVG (~39k): kuratierte Aufgaben (195; ab ~5.000 verschiedenen steigt der Nachfrage-Anteil über 1/3),
    # Icons aus vier freien Sets, svg-sft-v1 (svgrepo + iconify)
    "svg_basics": {"limit": 4_000, "repeat": 3},
    "icon_svg": 15_000,
    "svg_sft_aixon": 12_000,
}


# Bekannter Bestand kleiner Quellen (nach den Filtern); mehr liefern sie nicht, egal wie hoch das Limit ist
KNOWN_SUPPLY = {"oasst2_de": 560, "aya_de": 241, "oasst2_en": 5257, "aya_en": 3673, "mbpp": 436,
                "tldr_pages_de": 1846}


def plan_shortfalls(plan: Dict[str, object], stats: Dict) -> Tuple[Dict[str, Tuple[int, int]], Dict[str, float]]:
    """Quellen, die weniger als 90 % des Erwarteten geliefert haben (ausgefallen oder unterwegs abgebrochen):
    ({Name: (geladen, erwartet)}, {Name: Anteil am erwarteten Plan}). Erwartet = Limit, gekappt auf KNOWN_SUPPLY."""
    expected = {n: min(s["limit"], KNOWN_SUPPLY.get(n, s["limit"])) for n, s in normalize_plan(plan).items()}
    total = sum(expected.values()) or 1
    loaded = {n: stats["sources"].get(n, {}).get("loaded", 0) for n in expected}
    short = {n: (loaded[n], e) for n, e in expected.items() if loaded[n] < 0.9 * e}
    return short, {n: (e - got) / total for n, (got, e) in short.items()}


def plan_shares(plan: Dict[str, object], avail: Optional[Dict[str, int]] = None) -> Dict[str, Dict[str, float]]:
    """Erwartete Anteile eines Plans (Limit x repeat, gekappt auf `avail` = bekannter Bestand kleiner
    Quellen): {"total": n, "area": {Bereich: Anteil}, "lang": {"de": Anteil, "en": Anteil}}."""
    avail = {**KNOWN_SUPPLY, **(avail or {})}
    area: Counter = Counter()
    de = 0.0
    for name, spec in normalize_plan(plan).items():
        n = min(spec["limit"], avail.get(name, spec["limit"])) * spec["repeat"]
        a = SOURCES[name][2] if name in SOURCES else "custom"
        area[a] += n
        de += n * DE_SHARE.get(name, {"de": 1.0, "de+en": 0.5}.get(a, 0.0))
    tot = sum(area.values()) or 1
    return {"total": tot, "area": {k: v / tot for k, v in sorted(area.items())},
            "lang": {"de": de / tot, "en": 1 - de / tot}}


def normalize_plan(plan: Dict[str, object]) -> Dict[str, Dict]:
    """Plan-Einträge vereinheitlichen: Zahl -> {"limit": n}; erlaubt sind
    "limit", "repeat", "kwargs" und "conversations" (fertige Gespräche im Speicher)."""
    out = {}
    for name, spec in plan.items():
        if isinstance(spec, (int, float)):
            spec = {"limit": int(spec)}
        spec = dict(spec)
        if "conversations" not in spec and name not in SOURCES:
            raise KeyError(f"Unbekannte Quelle {name!r}; bekannt: {sorted(SOURCES)}")
        spec.setdefault("limit", len(spec.get("conversations", [])) or 0)
        spec.setdefault("repeat", 1)
        spec.setdefault("kwargs", {})
        if int(spec["repeat"]) < 1:
            raise ValueError(f"{name}: repeat muss mindestens 1 sein")
        if "conversations" not in spec and spec["limit"] > 0:
            _check_policy(name, spec["kwargs"])  # früh scheitern, nicht erst nach Stunden
        out[name] = spec
    return out


def scale_plan(plan: Dict[str, object], factor: float, minimum: int = 1) -> Dict[str, Dict]:
    """Skaliert alle Limits (z. B. 0.01 für einen schnellen Probelauf)."""
    out = {}
    for name, spec in normalize_plan(plan).items():
        spec = dict(spec)
        spec["limit"] = max(minimum, int(round(spec["limit"] * factor)))
        out[name] = spec
    return out


def load_source(name: str, limit: int, seed: int = 0, attempts: int = 3, **kwargs) -> List[Dict]:
    """Lädt bis zu `limit` Gespräche einer Quelle. Bei Netzwerkproblemen wird
    neu begonnen; ist schon etwas geladen, wird der Teil behalten.
    Wirft SourceUnavailable, wenn gar nichts geladen werden konnte."""
    fn, fixed, _ = SOURCES[name]
    args = {**fixed, **kwargs}
    last: Optional[Exception] = None
    for i in range(attempts):
        got: List[Dict] = []
        try:
            for c in fn(limit, seed=seed, **args):
                got.append(c)
                if len(got) >= limit:
                    break
            return got
        except SourceUnavailable as e:
            last = e
            if got:
                print(f"[{name}] Abbruch nach {len(got)} Gesprächen, behalte Teil: {e}", flush=True)
                return got
            if "HTTP 404" in str(e) or "HTTP 401" in str(e) or "HTTP 403" in str(e):
                break
            time.sleep(10 * (i + 1))
    raise SourceUnavailable(f"{name}: {last}")


# ============================================================================ Tokenisieren (parallel)
_ENC = None  # (tokenizer, row_len) im Arbeitsprozess


def _encode_one(tok, msgs, row_len) -> Optional[Tuple[np.ndarray, np.ndarray]]:
    ids, mask = tok.render_chat(msgs, add_generation_prompt=False, with_mask=True)
    if len(ids) > row_len:
        return None
    return np.asarray(ids, dtype=np.int32), np.asarray(mask, dtype=np.uint8)


def _encode_chunk(chunk):
    tok, row_len = _ENC
    return [_encode_one(tok, m, row_len) for m in chunk]


def encode_conversations(tok, convs: Sequence[List[Dict[str, str]]], row_len: int,
                         workers: int = 1) -> List[Optional[Tuple[np.ndarray, np.ndarray]]]:
    """Rendert Gespräche im ChatML-Format mit Lernmaske; zu lange -> None."""
    global _ENC
    import multiprocessing as mp
    if workers <= 1 or len(convs) < 512 or "fork" not in mp.get_all_start_methods():
        return [_encode_one(tok, m, row_len) for m in convs]
    _ENC = (tok, row_len)  # wird per fork an die Arbeitsprozesse vererbt
    chunks = [convs[i:i + 256] for i in range(0, len(convs), 256)]
    out: List = []
    try:
        with mp.get_context("fork").Pool(workers) as pool:
            for res in pool.imap(_encode_chunk, chunks, chunksize=2):
                out.extend(res)
    finally:
        _ENC = None
    return out


# ============================================================================ Packen
def pack_order(lengths: Sequence[int], row_len: int, seed: int = 0,
               groups: Optional[Sequence[int]] = None) -> List[int]:
    """Reihenfolge der Beispiele für eine dichte Packung (Best-Fit-Decreasing).

    Die Beispiele werden absteigend nach Länge (Gleichstand zufällig) jeweils in
    die vollste Zeile gelegt, in die sie noch passen. Zurück kommt die
    Beispielreihenfolge Zeile für Zeile (Zeilen und Inhalt gemischt). Packt man
    sie mit dem einfachen Verfahren von kern.data.pack_conversations (der Reihe
    nach, neue Zeile wenn voll), entstehen höchstens so viele Zeilen wie hier
    geplant – statt ~20-25 % Polsterung bei zufälliger Reihenfolge fast keine.

    `groups[i]`: Kopien desselben Beispiels (repeat > 1) haben dieselbe Gruppe und
    landen nie in derselben Zeile – sonst könnte das Modell die zweite Kopie
    einfach aus dem Kontext abschreiben.
    """
    rng = random.Random(seed)
    keys = [rng.random() for _ in range(len(lengths))]
    items = sorted(range(len(lengths)), key=lambda i: (-int(lengths[i]), keys[i]))
    multi = set()
    if groups is not None:
        cnt = Counter(groups)
        multi = {g for g, c in cnt.items() if c > 1}
    bins: List[List[int]] = []
    bin_groups: Dict[int, set] = defaultdict(set)  # nur Gruppen mit mehreren Kopien
    by_cap: Dict[int, List[int]] = defaultdict(list)  # Restplatz -> Zeilen
    bits = 0  # Bit c gesetzt <=> es gibt eine Zeile mit Restplatz c

    def take(cap: int, pos: int) -> int:
        nonlocal bits
        lst = by_cap[cap]
        b = lst.pop(pos)
        if not lst:
            bits &= ~(1 << cap)
        return b

    for i in items:
        n = int(lengths[i])
        if n > row_len or n <= 0:
            raise ValueError(f"Beispiel {i} hat Länge {n} (erlaubt 1..{row_len})")
        g = groups[i] if groups is not None and groups[i] in multi else None
        b = None
        start = n
        for _ in range(16):  # kleinster Restplatz >= n, ggf. ohne Zeile mit derselben Gruppe
            m = bits >> start
            if not m:
                break
            cap = start + (m & -m).bit_length() - 1
            lst = by_cap[cap]
            if g is None:
                b = take(cap, len(lst) - 1)
                break
            for pos in range(len(lst) - 1, max(-1, len(lst) - 9), -1):
                if g not in bin_groups[lst[pos]]:
                    b = take(cap, pos)
                    break
            if b is not None:
                break
            start = cap + 1
        if b is None:
            b, cap = len(bins), row_len
            bins.append([])
        bins[b].append(i)
        if g is not None:
            bin_groups[b].add(g)
        left = cap - n
        if left > 0:
            if not by_cap[left]:
                bits |= 1 << left
            by_cap[left].append(b)
    rng.shuffle(bins)
    order: List[int] = []
    for b in bins:
        # größtes Beispiel zuerst: passt es nicht in den (winzigen) Rest der Vorzeile, bleibt die
        # geplante Zeilengrenze beim Reihen-Packer erhalten; der Rest der Zeile in zufälliger Folge
        b.sort(key=lambda i: -int(lengths[i]))
        rest = b[1:]
        rng.shuffle(rest)
        order += b[:1] + rest
    return order


# ============================================================================ Bauen
def build_sft(tokenizer, out_dir: str, plan: Optional[Dict[str, object]] = None, row_len: int = 2049,
              seed: int = 0, facts: Optional[Dict[str, str]] = None, workers: int = 1, val_frac: float = 0.01,
              strict: bool = False, samples_per_source: int = 3, log: Callable[[str], None] = print,
              check_network: bool = True, pack: str = "bfd", decontaminate: bool = True,
              system_frac: float = 0.25) -> Dict:
    """Baut den SFT-Datensatz.

    Ablauf je Quelle: laden -> clean_messages (NFC usw.) -> Jugendschutz (kern.safety,
    alle Züge zusammen; CURATED_SOURCES nur auf eindeutig Pornografisches, sonst streng;
    stats "unsafe") -> fremde Identitäten verwerfen -> Aufgaben aus HumanEval/MBPP-test
    verwerfen -> doppelte Gespräche
    (quellenübergreifend) verwerfen -> Standard-Systemanweisung voranstellen (Anteil
    `system_frac`, siehe unten) -> rendern (render_chat, with_mask=True) -> zu lange
    (> row_len) verwerfen.
    Danach werden Quellen mit "repeat" vervielfacht, alles gemischt und mit
    kern.data.pack_conversations nach rows.bin/mask.bin/rows.json gepackt.
    Zusätzlich: stats.json (Beispiele, Token, gelernte Token je Quelle, by_area, by_lang),
    samples.jsonl (einige Beispiele je Quelle zum Ansehen) und – falls Quellen Namensnennungen
    mitliefern (CC BY, Feld "credit") – credits.tsv.

    `tokenizer`: Tokenizer-Objekt oder Pfad zu tokenizer.json.
    `strict=False`: nicht erreichbare oder fehlerhafte Quellen werden
    übersprungen und in stats.json unter "errors" vermerkt (ein einzelner
    Datensatz mit geändertem Schema bricht so nicht den ganzen Lauf ab).
    `check_network=True`: vorab einmal prüfen, ob Hugging Face erreichbar ist;
    ohne Netz werden alle Online-Quellen sofort übersprungen (bzw. bei strict=True
    sofort ein Fehler gemeldet) statt stundenlang erneut versucht.
    `pack="bfd"`: dichte Packung (pack_order); "random" = zufällige Reihenfolge.
    `decontaminate=True`: Sobald die erste Online-Quelle Gespräche liefert, werden HumanEval und der
    MBPP-Testteil geladen (kern.sft_extra.BenchmarkFilter); Gespräche mit diesen Aufgaben werden ab da
    in allen Quellen verworfen (stats "benchmark", Stand in stats["decontam"]). Sind die
    Bewertungsdaten nicht erreichbar, nur eine Warnung (bei strict=True ein Fehler).
    `system_frac`: Chat, Server und Ollama-Modelfile stellen jeder Unterhaltung die Standard-
    Systemanweisung voran (kern.chat.default_system_prompt). Damit auch dieser Fall gelernt wird,
    bekommt dieser Anteil der Gespräche ohne eigene Systemanweisung genau diesen Text (Name und
    Entwickler wie in den Identitätsdaten), in allen Quellen, auch "identity" (dort hat sonst nur ein
    kleiner Teil die Anweisung; im Einsatz steht sie vor jeder "Wer bist du?"-Frage).
    Die Auswahl hängt nur von `seed` und dem Gespräch ab. Wird ein Gespräch damit länger als
    row_len, bleibt es ohne die Anweisung erhalten. Ihre Token werden nie gelernt.
    stats "default_system": so viele verschiedene Gespräche je Quelle haben sie bekommen.
    """
    from .identity import kern_system_prompt, resolve_facts
    from .tokenizer import Tokenizer
    tok = Tokenizer.load(tokenizer) if isinstance(tokenizer, str) else tokenizer
    if row_len < 16:
        raise ValueError("row_len ist zu klein")
    if not 0.0 <= system_frac <= 1.0:
        raise ValueError(f"system_frac muss zwischen 0 und 1 liegen (angegeben: {system_frac})")
    os.makedirs(out_dir, exist_ok=True)
    plan_n = normalize_plan(PLAN if plan is None else plan)
    # dieselben Fakten wie beim Laden der Identitätsdaten (kwargs im Plan gehen vor)
    id_facts = plan_n.get("identity", {}).get("kwargs", {}).get("facts", facts)
    system_msg = {"role": "system",
                  "content": unicodedata.normalize("NFC", kern_system_prompt(resolve_facts(id_facts)))}
    t0 = time.time()
    online = [n for n, sp in plan_n.items()
              if "conversations" not in sp and sp["limit"] > 0 and n not in OFFLINE_SOURCES]
    offline_reason = None
    if online and check_network and not hf_reachable():
        offline_reason = "huggingface.co nicht erreichbar (kein Internet?)"
        if strict:
            raise SourceUnavailable(offline_reason)
        log(f"WARNUNG: {offline_reason} – überspringe {len(online)} Online-Quellen")
    bench = None  # BenchmarkFilter: erst geladen, wenn die erste Online-Quelle Gespräche liefert
    decontam: Dict[str, object] = {"status": "aus"}

    def load_bench() -> None:
        nonlocal bench, decontam
        if not decontaminate or decontam["status"] != "aus":
            return
        try:
            from .sft_extra import BenchmarkFilter
            bench = BenchmarkFilter.load()
            decontam = {"status": "ok", "items": bench.size}
            log(f"Bewertungsdaten-Schutz: {bench.size} Aufgaben aus HumanEval und MBPP-test geladen")
        except Exception as e:  # Netz, Schema: SFT trotzdem bauen, aber deutlich melden
            if strict:
                raise SourceUnavailable(f"Bewertungsdaten (HumanEval/MBPP-test) nicht ladbar: {e}") from e
            decontam = {"status": f"nicht verfügbar: {type(e).__name__}: {e}"}
            log(f"WARNUNG: Bewertungsdaten nicht ladbar ({e}) – SFT ohne Schutz vor HumanEval/MBPP-test")

    seen = set()
    stats: Dict[str, Dict] = {}
    errors: Dict[str, str] = {}
    store: List[Tuple[str, List[Tuple[np.ndarray, np.ndarray]], int]] = []
    samples: List[Dict] = []
    n_samples: Counter = Counter()
    by_lang: Counter = Counter()  # Beispiele (mit repeat) je Sprache der Lader ("de", "en", "code" ...)
    credits: List[Dict] = []      # Namensnennungen (CC BY) der verwendeten Zeilen -> credits.tsv
    for name, spec in plan_n.items():
        st = Counter(unsafe=0)  # steht auch mit 0 in stats
        try:
            if "conversations" in spec:
                convs = list(spec["conversations"])[: spec["limit"] or None]
            elif spec["limit"] <= 0:
                convs = []
            elif offline_reason and name in online:
                raise SourceUnavailable(offline_reason)
            else:
                kw = dict(spec["kwargs"])
                if name == "identity" and facts is not None:
                    kw.setdefault("facts", facts)
                convs = load_source(name, spec["limit"], seed=seed, **kw)
        except SourceUnavailable as e:
            if strict:
                raise
            errors[name] = str(e)
            log(f"[{name}] ÜBERSPRUNGEN (nicht erreichbar): {e}")
            continue
        except Exception as e:  # z. B. geändertes Schema eines Datensatzes (KeyError, ArrowInvalid)
            if strict:
                raise
            errors[name] = f"{type(e).__name__}: {e}"
            log(f"[{name}] ÜBERSPRUNGEN (Fehler beim Laden): {type(e).__name__}: {e}")
            continue
        st["loaded"] = len(convs)
        if convs and name in online:
            load_bench()
        kept: List[List[Dict[str, str]]] = []
        meta_k: List[Tuple[str, Optional[Dict]]] = []  # (Sprache, Namensnennung) je behaltenem Gespräch
        add_sys: List[bool] = []  # je behaltenem Gespräch: Standard-Systemanweisung voranstellen?
        curated = name in CURATED_SOURCES
        for c in convs:
            msgs = clean_messages(c["messages"] if isinstance(c, dict) else c)
            if msgs is None:
                st["invalid"] += 1
                continue
            if unsafe_reason("\n".join(m["content"] for m in msgs), curated=curated) is not None:
                st["unsafe"] += 1  # nur zählen, nie ausgeben
                continue
            if name != "identity" and foreign_identity(msgs):
                st["foreign_identity"] += 1
                continue
            if bench is not None and bench.hit(msgs):
                st["benchmark"] += 1
                continue
            k = dedup_key(msgs)
            if k in seen:
                st["duplicates"] += 1
                continue
            seen.add(k)
            kept.append(msgs)
            meta_k.append((str(c.get("lang", "?")) if isinstance(c, dict) else "?",
                           c.get("credit") if isinstance(c, dict) else None))
            add_sys.append(msgs[0]["role"] != "system" and _system_pick(k, seed, system_frac))
        del convs
        # erst hier voranstellen: Filter und Doppelungsprüfung sehen die Gespräche ohne die Anweisung
        final = [[system_msg] + m if a else m for m, a in zip(kept, add_sys)]
        enc = encode_conversations(tok, final, row_len, workers)
        retry = [i for i, (a, e) in enumerate(zip(add_sys, enc)) if a and e is None]  # damit zu lang -> ohne
        for i, e in zip(retry, encode_conversations(tok, [kept[i] for i in retry], row_len, workers)):
            final[i], enc[i], add_sys[i] = kept[i], e, False
        good = []
        rep = int(spec["repeat"])
        st["default_system"] = 0  # steht auch mit 0 in stats
        for msgs, e, (lang, credit), added in zip(final, enc, meta_k, add_sys):
            if e is None:
                st["too_long"] += 1
                continue
            if int(e[1].sum()) == 0:
                st["invalid"] += 1
                continue
            good.append(e)
            st["default_system"] += added
            by_lang[lang] += rep
            if credit:
                credits.append({"source": name, **credit})
            if n_samples[name] < samples_per_source:
                n_samples[name] += 1
                samples.append({"source": name, "messages": msgs})
        st["unique_examples"] = len(good)
        st["repeat"] = rep
        st["examples"] = len(good) * rep
        st["tokens"] = int(sum(int(e[0].size) for e in good)) * rep
        st["masked_tokens"] = int(sum(int(e[1].sum()) for e in good)) * rep
        stats[name] = dict(st)
        store.append((name, good, rep))
        log(f"[{name}] geladen {st['loaded']}, behalten {len(good)} (x{rep}), doppelt {st['duplicates']}, "
            f"zu lang {st['too_long']}, ungültig {st['invalid']}, Jugendschutz {st['unsafe']}, "
            f"fremde Identität {st['foreign_identity']}, "
            f"Bewertungsaufgabe {st['benchmark']}, mit Systemanweisung {st['default_system']}, "
            f"{st['tokens'] / 1e6:.2f}M Token, {time.time() - t0:.0f}s")
    order = [(si, ei) for si, (_, good, rep) in enumerate(store) for ei in range(len(good)) for _ in range(rep)]
    if not order:
        raise RuntimeError("Keine SFT-Beispiele übrig – alle Quellen leer oder nicht erreichbar: " + json.dumps(errors))
    if pack == "bfd":  # dicht packen (siehe pack_order)
        lengths = [int(store[si][1][ei][0].size) for si, ei in order]
        groups = [si * 10_000_000 + ei for si, ei in order]  # Kopien (repeat) teilen die Gruppe
        order = [order[k] for k in pack_order(lengths, row_len, seed, groups)]
    elif pack == "random":
        random.Random(seed).shuffle(order)
    else:
        raise ValueError(f"Unbekanntes Packverfahren {pack!r} (erlaubt: 'bfd', 'random')")

    def examples() -> Iterator[Tuple[List[int], List[int]]]:
        for si, ei in order:
            ids, mask = store[si][1][ei]
            yield ids.tolist(), mask.tolist()  # pack_conversations erwartet Python-Listen

    meta = pack_conversations(examples(), row_len, tok.pad_id, out_dir, val_frac=val_frac, seed=seed)
    total = {k: sum(s.get(k, 0) for s in stats.values()) for k in
             ("loaded", "unique_examples", "examples", "tokens", "masked_tokens", "duplicates", "too_long",
              "invalid", "unsafe", "foreign_identity", "benchmark", "default_system")}
    by_area: Dict[str, Dict[str, int]] = defaultdict(lambda: {"examples": 0, "tokens": 0})
    for name, s in stats.items():
        area = SOURCES[name][2] if name in SOURCES else "custom"
        by_area[area]["examples"] += s["examples"]
        by_area[area]["tokens"] += s["tokens"]
    meta["fill"] = round(total["tokens"] / max(1, meta["rows"] * row_len), 4)
    result = {"sources": stats, "total": total, "by_area": dict(by_area), "by_lang": dict(by_lang),
              "credits": len(credits), "decontam": decontam, "rows": meta, "row_len": row_len,
              "pad_id": tok.pad_id, "vocab_size": tok.vocab_size, "errors": errors, "seed": seed,
              "system_frac": system_frac, "system_prompt": system_msg["content"],
              "plan": {k: {kk: vv for kk, vv in v.items() if kk != "conversations"} for k, v in plan_n.items()},
              "seconds": round(time.time() - t0, 1)}
    with open(os.path.join(out_dir, "stats.json"), "w", encoding="utf-8") as f:
        json.dump(result, f, indent=1, ensure_ascii=False)
    with open(os.path.join(out_dir, "samples.jsonl"), "w", encoding="utf-8") as f:
        for s in samples:
            f.write(json.dumps(s, ensure_ascii=False) + "\n")
    credits_path = os.path.join(out_dir, "credits.tsv")
    if credits:  # Namensnennung für CC-BY-Zeilen (gehört in die Doku, nie in Antworten)
        cols = ["source", "license", "author", "url", "id"]
        with open(credits_path, "w", encoding="utf-8") as f:
            f.write("\t".join(cols) + "\n")
            for c in credits:
                f.write("\t".join(" ".join(str(c.get(k, "")).split()) for k in cols) + "\n")
    elif os.path.exists(credits_path):  # alte Liste eines früheren Laufs im selben Ordner wäre falsch
        os.remove(credits_path)
    log(f"Jugendschutz: {total['unsafe']} Gespräche verworfen (kern.safety)")
    log(f"Fertig: {total['examples']} Beispiele ({total['default_system']} verschiedene mit Standard-"
        f"Systemanweisung), {total['tokens'] / 1e6:.1f}M Token "
        f"({total['masked_tokens'] / 1e6:.1f}M gelernt), {meta['rows']} Zeilen à {row_len} "
        f"({meta['fill']:.0%} gefüllt), "
        f"{time.time() - t0:.0f}s")
    return result


def main(argv: Optional[Sequence[str]] = None) -> int:
    """Kommandozeile: python -m kern.sft_data tokenizer.json ausgabe [--scale 0.01] [--only a,b]"""
    import argparse
    from .__main__ import _Formatter, _deutsch  # deutsche argparse-Meldungen wie in python -m kern
    with _deutsch():
        ap = argparse.ArgumentParser(prog="python -m kern.sft_data", description="SFT-Daten für Aqua 2.0 bauen (Paket kern)",
                                     formatter_class=_Formatter)
        ap.add_argument("tokenizer", help="Pfad zu tokenizer.json (eigenes Format des Pakets kern)")
        ap.add_argument("out", help="Ausgabeverzeichnis")
        ap.add_argument("--scale", type=float, default=1.0, help="Faktor für alle Limits des Standardplans")
        ap.add_argument("--row-len", type=int, default=2049, help="Zeilenlänge = seq_len + 1 (Standard 2049)")
        ap.add_argument("--workers", type=int, default=os.cpu_count() or 1, help="Prozesse fürs Tokenisieren")
        ap.add_argument("--seed", type=int, default=0, help="Zufallsstartwert")
        ap.add_argument("--only", default="", help="nur diese Quellen (kommagetrennt)")
        a = ap.parse_args(argv)
        p = scale_plan(PLAN, a.scale)
        if a.only:
            keep = {k.strip() for k in a.only.split(",") if k.strip()}
            unknown = sorted(keep - set(p))
            if unknown:
                ap.error(f"unbekannte Quellen in --only: {', '.join(unknown)} (bekannt: {', '.join(sorted(p))})")
            p = {k: v for k, v in p.items() if k in keep}
    build_sft(a.tokenizer, a.out, p, row_len=a.row_len, seed=a.seed, workers=a.workers)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
