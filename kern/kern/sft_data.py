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
| spelling_de / spelling_en    | kern.spelling + FineWeb2-HQ bzw. FineWeb-Edu (Sätze)     | Fehler per Regel eingebaut, kein LLM     | ODC-By (Texte) |
| wiki_qa_de / wiki_qa_en      | HuggingFaceFW/finewiki (erste Sätze der Artikel)         | Menschen (Wikipedia)                     | CC-BY-SA-4.0 |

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

import hashlib
import json
import os
import random
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import zlib
from collections import Counter, defaultdict
from typing import Callable, Dict, Iterator, List, Optional, Sequence, Tuple

import numpy as np

from .data import HF, HTTPRangeFile, pack_conversations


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


def load_euromultisynth_de(limit: int, seed: int = 0, min_score: int = 10, fallback_score: int = 9,
                           domains: Optional[Sequence[str]] = None) -> Iterator[Dict]:
    """openeurollm/EuroMultiSynth-Instruct, Konfiguration "de" (Gemma-4, Apache-2.0).
    Zuerst Zeilen mit judge_score >= min_score, danach (falls nötig) die mit
    fallback_score <= judge_score < min_score. Alle Domänen inkl. Code und Mathe."""
    repo = "openeurollm/EuroMultiSynth-Instruct"
    files = _resolve_files(repo, ["data/de/train-00000-of-00001.parquet"], "data/de", "train")
    dom = set(domains) if domains else None
    n = 0
    for lo, hi in ((min_score, 99), (fallback_score, min_score)):
        if lo >= hi:
            continue
        keep = (lambda r, lo=lo, hi=hi: r["judge_score"] is not None and lo <= r["judge_score"] < hi
                and (dom is None or r["domain"] in dom))
        for f in files:
            for r in iter_rows(repo, f, ["messages"], pre=["judge_score", "domain"], keep=keep,
                               shuffle_groups=True, seed=seed):
                yield _conv(_msgs_from(r["messages"]), "euromultisynth_de", "de")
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


def load_smoltalk(limit: int, seed: int = 0, subset: str = "smol-constraints") -> Iterator[Dict]:
    """HuggingFaceTB/smoltalk (v1), Teilmengen smol-constraints / smol-rewrite
    (beide Qwen2.5-72B-Instruct, siehe Modulbeschreibung). Englisch."""
    if subset not in ("smol-constraints", "smol-rewrite"):
        raise ValueError(f"Teilmenge {subset!r} ist nach der Datenpolitik nicht freigegeben")
    repo = "HuggingFaceTB/smoltalk"
    files = _resolve_files(repo, [f"data/{subset}/train-00000-of-00001.parquet"], f"data/{subset}", "train")
    name = "smoltalk_" + subset.split("-")[1] + "_en"
    n = 0
    for f in files:
        for r in iter_rows(repo, f, ["messages"], shuffle_groups=True, seed=seed):
            yield _conv(_msgs_from(r["messages"]), name, "en")
            n += 1
            if n >= limit:
                return


def load_self_oss_instruct(limit: int, seed: int = 0) -> Iterator[Dict]:
    """bigcode/self-oss-instruct-sc2-exec-filter-50k (StarCoder2-15B, ausführungsgeprüft)."""
    repo = "bigcode/self-oss-instruct-sc2-exec-filter-50k"
    n = 0
    for r in iter_rows(repo, "data/train-00000-of-00001.parquet", ["instruction", "response"],
                       shuffle_groups=True, seed=seed):
        if not r["instruction"] or not r["response"]:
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


def load_oasst2(limit: int, seed: int = 0, lang: str = "de") -> Iterator[Dict]:
    """OpenAssistant/oasst2 (von Menschen geschrieben): bester Gesprächspfad je Baum.
    Die Bäume liegen in der Datei zusammenhängend und werden der Reihe nach gelesen."""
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
                    if p:
                        yield _conv(p, f"oasst2_{lang}", lang)
                        n += 1
                        if n >= limit:
                            return
                cur_tree, buf = r["message_tree_id"], []
            buf.append(r)
        if buf:
            p = _oasst_best_path(buf)
            if p:
                yield _conv(p, f"oasst2_{lang}", lang)
                n += 1
                if n >= limit:
                    return


def load_aya(limit: int, seed: int = 0, lang: str = "de") -> Iterator[Dict]:
    """CohereLabs/aya_dataset (von Menschen geschrieben), deutsche bzw. englische Zeilen."""
    code = {"de": "deu", "en": "eng"}[lang]
    n = 0
    for r in iter_rows("CohereLabs/aya_dataset", "data/train-00000-of-00001.parquet", ["inputs", "targets"],
                       pre=["language_code"], keep=lambda x: x["language_code"] == code):
        if not r["inputs"] or not r["targets"]:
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

    Die Sätze stammen zu (1 - mix_builtin) aus Webtexten außerhalb der Vortrainings-Shards
    (FineWeb2-HQ bzw. FineWeb-Edu) und zu mix_builtin aus der eingebauten Liste kurzer
    Alltagssätze (kern.spelling.builtin_sentences), wie Nutzer sie tippen. Fällt eine Datei
    unterwegs aus, geht es mit den übrigen weiter; reichen die Webtexte nicht, kürzt
    spelling_tasks den eingebauten Teil anteilig. Ganz ohne Webtexte -> SourceUnavailable."""
    from .spelling import spelling_tasks
    from .data import iter_parquet_texts
    if lang == "de":
        srcs = [("epfml/FineWeb2-HQ", f"deu_Latn/000_{i:05d}.parquet") for i in (120, 121, 122)]
    else:
        srcs = [("karpathy/fineweb-edu-100b-shuffle", f"shard_{i:05d}.parquet") for i in (1500, 1501)]
    errors: List[str] = []
    n_texts = 0

    def texts() -> Iterator[str]:
        nonlocal n_texts
        for repo, f in srcs:
            try:
                for text in iter_parquet_texts(repo, f, "text"):
                    n_texts += 1
                    yield text
            except Exception as e:  # Netzwerk, fehlende oder kaputte Datei: nächste Datei versuchen
                errors.append(f"{f}: {type(e).__name__}: {e}")

    tasks = spelling_tasks(texts(), lang, limit, seed=seed, mix_builtin=mix_builtin)
    if not tasks:
        raise SourceUnavailable(f"spelling_{lang}: keine Webtexte lesbar ({'; '.join(errors) or 'leer'})")
    if errors:
        print(f"[spelling_{lang}] {len(errors)} Datei(en) nicht lesbar, weiter mit {n_texts} Texten: {errors[0]}",
              flush=True)
    for t in tasks:
        yield _conv(t["messages"], f"spelling_{lang}", lang)


_DEF_RE = {"de": re.compile(r"\b(ist|war|sind|waren|bezeichnet|bezeichnen|nennt man)\b"),
           "en": re.compile(r"\b(is|was|are|were|refers to)\b")}
_WIKI_SKIP = re.compile(r"(Liste |Begriffsklärung|disambiguation|List of |\(|:)")


def load_wiki_qa(limit: int, seed: int = 0, lang: str = "de") -> Iterator[Dict]:
    """Wissensfragen: "Was ist <Titel>?" -> erste Sätze des Wikipedia-Artikels (FineWiki, CC-BY-SA)."""
    from .spelling import good_sentences
    repo = "HuggingFaceFW/finewiki"
    wiki = "dewiki" if lang == "de" else "enwiki"
    files = _list_files(repo, "data", wiki)
    if not files:
        raise SourceUnavailable(f"finewiki {wiki}: keine Dateien")
    rnd = random.Random(seed)
    qde = ["Was ist {t}?", "Erkläre mir kurz: {t}", "Was weißt du über {t}?", "Was versteht man unter {t}?",
           "Kannst du mir {t} erklären?", "{t} – was ist das?"]
    qen = ["What is {t}?", "Briefly explain {t}.", "What do you know about {t}?", "Tell me about {t}."]
    n = 0
    for f in files[-1:] + files[:1]:
        for r in iter_rows(repo, f, ["title", "text"], shuffle_groups=True, seed=seed):
            t, text = (r.get("title") or "").strip(), r.get("text") or ""
            if not t or len(t) > 60 or _WIKI_SKIP.search(t) or len(text) < 400:
                continue
            body = "\n".join(l for l in text[:3000].splitlines() if l.strip() and not l.lstrip().startswith(("#", "|", "*", "-")))
            sents = good_sentences(body, min_len=30, max_len=300)
            if len(sents) < 2 or t.split()[0].lower() not in sents[0].lower() or not _DEF_RE[lang].search(sents[0]) \
                    or "(*" in sents[0] or sents[0].count("(") != sents[0].count(")"):
                continue
            ans = " ".join(sents[:rnd.choice([2, 2, 3])])
            q = rnd.choice(qde if lang == "de" else qen).format(t=t)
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

# Geschätzter deutscher Anteil je Quelle (Sprache der Nutzerfrage) für plan_shares(); nicht genannte
# Quellen: Bereich "de" -> 1, "en"/"code" -> 0, "de+en" -> 0,5. Vorlagen-Generatoren ziehen 55 % Deutsch,
# Smalltalk wird bei großen Limits deutschlastig (Englisch erschöpft, siehe load_smalltalk), icon_svg hat
# nur für Icon-Namen aus der eingebauten Wörterliste eine deutsche Frage (~3.500 von ~22.500).
DE_SHARE: Dict[str, float] = {"identity": 0.5, "smalltalk": 0.78, "shell_basics": 0.55, "web_basics": 0.55,
                              "svg_basics": 0.55, "python_basics": 0.55, "shell_advanced": 0.55,
                              "tldr_pages_de": 1.0, "icon_svg": 0.23, "mbpp": 0.35}

# Standardmischung v5, ~500k Gespräche (Limit x repeat). Bei kleinen Quellen (oasst2, aya, arc, gsm8k,
# mbpp, tldr_pages_de) ist das Limit höher als der Bestand -> alles. Sprachen (Nutzerfrage, plan_shares):
# Deutsch ~44 %, sonst Englisch; Bereiche: Deutsch ~33 %, Englisch ~28 %, Code ~37 %, gemischt ~5 %.
PLAN: Dict[str, object] = {
    # Deutsch: Chat, Wissen, Rechtschreibung. smoltalk2_multilingual_de fehlt bewusst (übersetzte
    # Llama-3.1-Prompts, siehe oben); EuroMultiSynth hat ~223k Zeilen mit judge_score 10.
    "euromultisynth_de": 95_000,
    "mmlu_de": 10_000,
    "oasst2_de": 2_000,     # ~600 beste Pfade vorhanden
    "aya_de": 1_000,        # ~240 Zeilen vorhanden
    # Rechtschreibung: 30 % eingebaute Alltagssätze (dass/das, Kommas, seit/seid ...), 70 % Webtext-Sätze
    "spelling_de": 30_000,
    "wiki_qa_de": 18_000,
    # Englisch: Chat, Wissen, Mathe, Rechtschreibung
    "smoltalk_rewrite_en": 32_000,
    "smoltalk_constraints_en": 30_000,
    "mmlu_en": 20_000,
    "oasst2_en": 10_000,    # ~5.400 beste Pfade vorhanden
    "gsm8k_en": 7_473,
    "aya_en": 4_000,        # ~3.900 Zeilen vorhanden
    "arc_en": 3_370,
    "spelling_en": 8_000,
    "wiki_qa_en": 10_000,
    # Identität (je 2.500 DE/EN) doppelt; Smalltalk: 7.000 verschiedene Gespräche doppelt
    "identity": {"limit": 5_000, "repeat": 2},
    "smalltalk": {"limit": 7_000, "repeat": 2},
    # Python (~79k): StarCoder2- und Qwen-Coder-Daten mit Testprüfung, MBPP und Wettbewerbslösungen von
    # Menschen, dazu die kuratierten Aufgaben (324 Aufgaben, 6.000 Gespräche x 2)
    "self_oss_instruct": 35_000,
    "opencodeinstruct": 25_000,
    "mbpp": {"limit": 1_000, "repeat": 2},   # 474 Aufgaben (train+validation+prompt), ~453 nach Filtern
    "code_contests_py": 4_000,
    "python_basics": {"limit": 6_000, "repeat": 2},
    # HTML/CSS/JavaScript (~16k): nur kuratierte Vorlagen (opc_webcode ist entfernt, siehe oben). 209 Aufgaben
    # mit ~330 Antworten: über ~2.000 verschiedene Gespräche hinaus kämen fast nur noch Nachfragen dazu
    # (bei 6.000 wären es 68 % statt 27 %), deshalb 2.000 x 8
    "web_basics": {"limit": 2_000, "repeat": 8},
    # Shell/Bash (~47k): kuratierte Grundlagen (210 Aufgaben) und Fortgeschrittenes (189), tldr (Frage nennt
    # das Werkzeug), NL2Bash (streng gefiltert), bash-instruct (eine Lösung je Anfrage)
    "shell_basics": {"limit": 6_000, "repeat": 2},
    "shell_advanced": {"limit": 5_000, "repeat": 2},
    "tldr_pages_en": 10_000,
    "tldr_pages_de": {"limit": 3_000, "repeat": 2},  # ~1.900 Beispiele vorhanden
    "nl2bash": 2_000,  # Prüfung: ~1 von 7 Paaren inhaltlich falsch, deshalb klein gehalten
    "bash_instruct_55k": 6_000,
    # SVG (~39k): kuratierte Aufgaben (195; ab ~5.000 verschiedenen steigt der Nachfrage-Anteil über 1/3),
    # Icons aus vier freien Sets, svg-sft-v1 (svgrepo + iconify)
    "svg_basics": {"limit": 4_000, "repeat": 3},
    "icon_svg": 15_000,
    "svg_sft_aixon": 12_000,
}


def plan_shares(plan: Dict[str, object], avail: Optional[Dict[str, int]] = None) -> Dict[str, Dict[str, float]]:
    """Erwartete Anteile eines Plans (Limit x repeat, gekappt auf `avail` = bekannter Bestand kleiner
    Quellen): {"total": n, "area": {Bereich: Anteil}, "lang": {"de": Anteil, "en": Anteil}}."""
    avail = {"oasst2_de": 600, "aya_de": 241, "oasst2_en": 5400, "aya_en": 3944, "mbpp": 453,
             "tldr_pages_de": 1900, **(avail or {})}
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

    Ablauf je Quelle: laden -> clean_messages (NFC usw.) -> fremde Identitäten
    verwerfen -> Aufgaben aus HumanEval/MBPP-test verwerfen -> doppelte Gespräche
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
        st = Counter()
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
        for c in convs:
            msgs = clean_messages(c["messages"] if isinstance(c, dict) else c)
            if msgs is None:
                st["invalid"] += 1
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
            f"zu lang {st['too_long']}, ungültig {st['invalid']}, fremde Identität {st['foreign_identity']}, "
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
              "invalid", "foreign_identity", "benchmark", "default_system")}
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
