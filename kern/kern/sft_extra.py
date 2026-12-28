"""Zusatzquellen der SFT-Daten (v5): Shell/Bash, Python und SVG aus offenen, frei lizenzierten Quellen.

Alle Lader liefern Gespräche im Format von kern.sft_data ({"messages", "source", "lang"}) und werden dort
in SOURCES eingetragen. Sie werfen SourceUnavailable, wenn eine Quelle nicht erreichbar ist (404, kein
Netz); bei 429 (Hugging Face drosselt Anfragen ohne Token) und 5xx wird mit Pause erneut versucht. Ist
HF_TOKEN gesetzt, wird er für huggingface.co mitgeschickt. Mit KERN_SFT_CACHE=<ordner> werden ganze
Dateien (tldr-Archiv, npm-Pakete, JSONL) dort zwischengespeichert, damit wiederholte Probeläufe nicht
erneut laden.

| Quelle            | Herkunft                                                    | Lizenz      | Erzeuger |
|-------------------|-------------------------------------------------------------|-------------|----------|
| tldr_pages_en/_de | tldr-pages (GitHub-Archiv), pages/ bzw. pages.de/, common + linux | CC BY 4.0 | Menschen |
| nl2bash           | TellinaTool/nl2bash data/bash (all.nl, all.cm)              | MIT (Daten) | Menschen, hier streng gefiltert |
| bash_instruct_55k | F-A-I-L/bash-instruct-55k (bash_dataset.jsonl)              | Apache-2.0  | Regel-Vorlagen + tldr-Formulierungen, ausführungsgeprüft |
| opencodeinstruct  | nvidia/OpenCodeInstruct, nur average_test_score == 1.0     | CC BY 4.0   | Qwen2.5-Coder-32B (offen); Aufgaben aus Qwen2.5-32B-Vorlagen (OSS-Instruct) und TACO |
| mbpp              | google-research-datasets/mbpp full: train, validation, prompt (test bleibt zur Bewertung) | CC BY 4.0 | Menschen |
| code_contests_py  | deepmind/code_contests train, PYTHON3-Lösungen              | CC BY 4.0   | Menschen (Wettbewerbsteilnehmer) |
| icon_svg          | npm: lucide-static (ISC), @tabler/icons (MIT), bootstrap-icons (MIT), @material-symbols/svg-400 (Apache-2.0) | je Paket | Icons von Menschen, Prompts aus eigenen Vorlagen |
| svg_sft_aixon     | aixonlab/svg-sft-v1 ohne die Quellen sagoge und svg-sophia | je Zeile (MIT, Apache-2.0, ISC, BSD, CC0, Public Domain, CC BY 4.0) | Vorlagen-Prompts (laut Karte kein LLM) |

Namensnennung: CC-BY-Quellen stehen in kern/README.md ("Datenquellen und Lizenzen"); Zeilen mit
CC BY 4.0 aus svg_sft_aixon tragen zusätzlich Autor und Quelle im Feld "credit" (build_sft schreibt
sie nach credits.tsv). In Modellantworten steht nie eine Namensnennung.

Bewertungsdaten: BenchmarkFilter (am Ende) erkennt Aufgaben aus HumanEval und dem MBPP-Testteil;
build_sft verwirft solche Gespräche in allen Quellen.
"""
from __future__ import annotations

import ast
import hashlib
import http.client
import io
import json
import os
import random
import re
import shutil
import subprocess
import tarfile
import time
import tokenize
import urllib.error
import urllib.parse
import urllib.request
import warnings
import xml.etree.ElementTree as ET
import zlib
from concurrent.futures import ThreadPoolExecutor
from typing import Dict, Iterable, Iterator, List, Optional, Sequence, Tuple

from .sft_data import (SourceUnavailable, _conv, _hf_auth, _hf_open, _hf_url, _list_files, _resolve_files,
                       _retry_after, clean_messages, dedup_key, iter_rows)

# ============================================================================ Netzwerk
_urlopen = _hf_open  # urlopen ohne HF_TOKEN bei Weiterleitung auf andere Hosts (CDN); in Tests austauschbar
_sleep = time.sleep


def _log(what: str, msg: str) -> None:
    print(f"[{what}] {msg}", flush=True)


def _headers(url: str, extra: Optional[Dict[str, str]] = None) -> Dict[str, str]:
    h = {"User-Agent": "kern-sft/1.0", **_hf_auth(url)}
    if extra:
        h.update(extra)
    return h


def _cache_path(url: str) -> Optional[str]:
    d = os.environ.get("KERN_SFT_CACHE")
    if not d:
        return None
    os.makedirs(d, exist_ok=True)
    name = re.sub(r"[^\w.-]+", "_", urllib.parse.urlparse(url).path.rsplit("/", 1)[-1])[-60:]
    return os.path.join(d, hashlib.sha1(url.encode()).hexdigest()[:16] + "_" + name)


_MEM: Dict[str, bytes] = {}  # kleine Dateien, die mehrere Quellen brauchen (tldr-Archiv für EN und DE)


def fetch(url: str, what: str, retries: int = 8, timeout: int = 180, memo: bool = False) -> bytes:
    """Lädt eine ganze Datei. 401/403/404/410 -> sofort SourceUnavailable; 429 und 5xx -> Pause nach
    Retry-After (sonst 5, 10, 20 ... höchstens 120 s) und neuer Versuch; Netzwerkfehler -> Pause
    2, 4, 8 ... s. Große Downloads melden ihren Fortschritt."""
    if memo and url in _MEM:
        return _MEM[url]
    cp = _cache_path(url)
    if cp and os.path.exists(cp):
        with open(cp, "rb") as f:
            data = f.read()
        if memo:
            _MEM[url] = data
        return data
    last: Optional[BaseException] = None
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers=_headers(url))
            with _urlopen(req, timeout=timeout) as r:
                size = int(r.headers.get("Content-Length") or 0)
                buf = bytearray()
                step = 32 << 20
                nxt = step
                while True:
                    b = r.read(1 << 20)
                    if not b:
                        break
                    buf += b
                    if size >= 2 * step and len(buf) >= nxt:
                        _log(what, f"Download {len(buf) / 1e6:.0f} von {size / 1e6:.0f} MB")
                        nxt += step
                if size and len(buf) < size:
                    raise IOError(f"unvollständig: {len(buf)} von {size} Byte")
            data = bytes(buf)
            if cp:
                with open(cp + ".tmp", "wb") as f:
                    f.write(data)
                os.replace(cp + ".tmp", cp)
            if memo:
                _MEM[url] = data
            return data
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (401, 403, 404, 410):
                raise SourceUnavailable(f"{what}: HTTP {e.code} für {url}") from e
            wait = _retry_after(e, i)
            if e.code == 429:
                _log(what, f"HTTP 429 (gedrosselt), warte {wait:.0f} s und versuche es erneut ({i + 1}/{retries})")
        except Exception as e:  # Netzwerkfehler, Zeitüberschreitung, abgebrochene Übertragung
            last = e
            wait = min(60.0, 2.0 * 2 ** i)
        if i + 1 < retries:
            _sleep(wait)
    raise SourceUnavailable(f"{what}: {url} nicht ladbar: {last}")


def _expected_total(r, pos: int) -> Optional[int]:
    """Gesamtgröße einer Antwort aus Content-Range ("bytes a-b/gesamt") oder Content-Length (+ pos bei 206)."""
    h = getattr(r, "headers", None) or {}
    m = re.search(r"/(\d+)\s*$", h.get("Content-Range", "") or "")
    if m:
        return int(m.group(1))
    cl = h.get("Content-Length")
    if cl and str(cl).isdigit():
        return int(cl) + (pos if getattr(r, "status", 200) == 206 else 0)
    return None


def stream_lines(url: str, what: str, retries: int = 8, timeout: int = 180) -> Iterator[bytes]:
    """Liest eine (große) Textdatei zeilenweise, ohne sie ganz zu laden. Bricht die Verbindung ab (auch
    still: weniger Bytes als angekündigt), wird per Range-Anfrage an derselben Stelle weitergelesen;
    429/5xx wie bei fetch()."""
    cp = _cache_path(url)
    if cp and os.path.exists(cp):
        with open(cp, "rb") as f:
            for line in f:
                yield line.rstrip(b"\n")
        return
    pos, buf, fails, reported, total = 0, b"", 0, 0, None
    while True:
        try:
            extra = {"Range": f"bytes={pos}-"} if pos else None
            with _urlopen(urllib.request.Request(url, headers=_headers(url, extra)), timeout=timeout) as r:
                if pos and getattr(r, "status", 206) != 206:  # Server ignoriert Range: bis pos überspringen
                    skip = pos
                    while skip > 0:
                        b = r.read(min(skip, 1 << 20))
                        if not b:
                            raise IOError("Datei kürzer als erwartet")
                        skip -= len(b)
                total = _expected_total(r, pos) or total
                while True:
                    chunk = r.read(1 << 20)
                    if not chunk:
                        if total is not None and pos < total:  # Verbindung vorzeitig zu: weiterlesen
                            raise IOError(f"Übertragung nach {pos} von {total} Byte beendet")
                        if buf:
                            yield buf
                        return
                    pos += len(chunk)
                    fails = 0
                    buf += chunk
                    *lines, buf = buf.split(b"\n")
                    for ln in lines:
                        yield ln
                    if pos - reported >= 32 << 20:
                        reported = pos
                        _log(what, f"{pos / 1e6:.0f} MB gelesen")
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 404, 410):
                raise SourceUnavailable(f"{what}: HTTP {e.code} für {url}") from e
            fails += 1
            if fails > retries:
                raise SourceUnavailable(f"{what}: {url}: {e}") from e
            wait = _retry_after(e, fails - 1)
            if e.code == 429:
                _log(what, f"HTTP 429 (gedrosselt), warte {wait:.0f} s")
            _sleep(wait)
        except (OSError, EOFError, ValueError, http.client.HTTPException) as e:  # Abbruch mitten in der Übertragung
            fails += 1
            if fails > retries:
                raise SourceUnavailable(f"{what}: {url}: {e}") from e
            _sleep(min(60.0, 2.0 * 2 ** (fails - 1)))


def _tar_members(data: bytes) -> Iterator[Tuple[str, bytes]]:
    """(Name, Inhalt) aller regulären Dateien eines .tar.gz (nur lesen, nichts entpacken)."""
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as tf:
        for m in tf:
            if m.isfile():
                f = tf.extractfile(m)
                if f is not None:
                    yield m.name, f.read()


# ============================================================================ Bash-Prüfung
def _strict_shell_ok(cmd: str) -> bool:
    """Strenge Ersatzprüfung ohne bash: Anführungszeichen geschlossen, ( ) und { } ausgeglichen, kein
    offenes Ende (|, &&, ||, \\), Schlüsselwörter (if/fi, case/esac, do/done) paarweise."""
    if not cmd.strip() or any(ord(ch) < 32 and ch not in "\n\t" for ch in cmd):
        return False
    quote, stack, i = None, [], 0
    while i < len(cmd):
        ch = cmd[i]
        if quote == "'":
            if ch == "'":
                quote = None
        elif ch == "\\":
            i += 2
            continue
        elif quote == '"':
            if ch == '"':
                quote = None
        elif ch in "'\"":
            quote = ch
        elif ch in "({":
            stack.append(ch)
        elif ch in ")}":
            if stack and stack[-1] == {")": "(", "}": "{"}[ch]:
                stack.pop()
            elif not (ch == ")" and _in_case(cmd[:i])):  # Muster in case ... esac: "a)" ist erlaubt
                return False
        i += 1
    if quote or stack:
        return False
    if cmd.rstrip().endswith(("|", "&&", "\\")):
        return False
    words = re.findall(r"(?<![\w$-])(if|fi|case|esac|do|done|for|while|until)(?![\w-])", _strip_quoted(cmd))
    if words.count("if") != words.count("fi") or words.count("case") != words.count("esac"):
        return False
    loops = sum(words.count(w) for w in ("for", "while", "until"))
    return words.count("do") == words.count("done") >= loops


def _in_case(prefix: str) -> bool:
    s = _strip_quoted(prefix)
    return len(re.findall(r"\bcase\b", s)) > len(re.findall(r"\besac\b", s))


def _strip_quoted(s: str) -> str:
    return re.sub(r"'[^']*'|\"(?:\\.|[^\"\\])*\"", " ", s)


def bash_syntax_ok(cmds: Sequence[str], workers: int = 8) -> List[bool]:
    """bash -n für jeden Befehl (parallel); ohne bash die strenge Ersatzprüfung _strict_shell_ok.
    Ist zusätzlich shellcheck installiert, fallen auch Befehle mit Fehlern der Stufe "error" heraus."""
    bash = shutil.which("bash")
    sc = shutil.which("shellcheck")
    if not bash:
        return [_strict_shell_ok(c) for c in cmds]

    def one(c: str) -> bool:
        try:
            if subprocess.run([bash, "-n", "-c", c], capture_output=True, timeout=10).returncode != 0:
                return False
            if sc:
                r = subprocess.run([sc, "-s", "bash", "-S", "error", "-"], input=c.encode(), capture_output=True,
                                   timeout=20)
                return r.returncode == 0
            return True
        except (subprocess.TimeoutExpired, OSError, ValueError):  # ValueError: NUL-Byte im Befehl
            return False

    with ThreadPoolExecutor(max(1, workers)) as ex:
        return list(ex.map(one, cmds))


# Offensichtlich gefährliche Befehle (löschen/überschreiben das System, Gabelbombe, Code aus dem Netz
# ungeprüft ausführen); solche Zeilen werden nie Trainingsbeispiele.
_DANGER = re.compile("|".join([
    r"\brm\s+(?:-[-\w]+\s+)*(?:/|/\*|~/?|~/\*|\$HOME/?|\"\$HOME\"/?|\*|\.|\.\.?/\*?)(?=\s|;|$|\))",
    r":\(\)\s*\{", r"\bmkfs(\.\w+)?\b", r"\bdd\b[^|;]*\bof=/dev/(?!null)", r">\s*/dev/(sd|nvme|hd|disk)",
    r"\bwipefs\b", r"\bshred\b[^|;]*/dev/", r"\bchmod\s+(?:-\w+\s+)*-R\s+0?777\b", r"\bchmod\s+(?:-\w+\s+)*0?777\s+/(?:\s|$)",
    r"\bchown\s+(?:-\w+\s+)*-R\s+\S+\s+/(?:\s|$)", r"\b(shutdown|reboot|halt|poweroff)\b", r"\binit\s+[06]\b",
    r"\bkill\s+-9\s+-1\b", r"\b(curl|wget)\b[^|;]*\|\s*(sudo\s+)?(ba|z)?sh\b", r"\bcrontab\s+-r\b",
    r">\s*/etc/(passwd|shadow|sudoers|fstab)", r"\bfind\s+/\s[^|;]*(-delete|-exec\s+rm)", r"\bmv\s+\S+\s+/dev/null",
    r"\bhistory\s+-c\b", r"\bsudo\s+rm\s+-\w*r\w*\s+/",
]))


def dangerous(cmd: str) -> bool:
    return bool(_DANGER.search(cmd))


def _bash_block(cmd: str) -> str:
    return f"```bash\n{cmd.strip()}\n```"


def _lower_first(s: str) -> str:
    """Erstes Wort klein, außer bei Abkürzungen/Namen in Großbuchstaben ("SSH", "URL")."""
    if len(s) > 1 and s[0].isupper() and not s[1].isupper():
        return s[0].lower() + s[1:]
    return s


# ============================================================================ tldr-pages
TLDR_URL = "https://codeload.github.com/tldr-pages/tldr/tar.gz/refs/heads/main"
_TLDR_MEMBER = re.compile(r"^[^/]+/pages(\.de)?/(common|linux)/([^/]+)\.md$")
_MNEMONIC = re.compile(r"\[([^\[\]\s]{1,3})\]")
_OPT_ALT = re.compile(r"\{\{\[([^\[\]{}|]+(?:\|[^\[\]{}|]+)+)\]\}\}")
_OPT_ONE = re.compile(r"\{\{\[([^\[\]{}|]+)\]\}\}")
_PH = re.compile(r"\{\{(.*?)\}\}")
_TLDR_KEYS = re.compile(r"<(?:Ctrl|Alt|Shift|Enter|Esc|Tab|Space|Arrow\w*|Page\w*|Home|End|Backspace|Delete|F\d+|[^\s<>]{1,2})"
                        r"(?:[ +-][^<>]*)?>")
_TLDR_SKIP_PAGE = re.compile(r"\b(DoS|DDoS)\b|(?i:\bflood(er|ing)?\b|denial[- ]of[- ]service)")  # Angriffswerkzeuge
_TLDR_SKIP_DESC = re.compile(r"(?i)^(more information|weitere informationen|see also|siehe auch|note:|hinweis:|"
                             r"some subcommands|einige unterbefehle|the |\w+ is )")
# Wörtliches "..." (tldr für "weitere Werte", z. B. "datei1 datei2 ..."); "./..." und "a...b" (git) sind echte Syntax.
_TLDR_ELLIPSIS = re.compile(r"(?<!/)(?:(?<!\w)\.\.\.|\.\.\.(?!\w))")
_TLDR_GLUED_VALUE = re.compile(r"\{\{[^=:\[\s}]")  # direkt folgender Wert, der nicht selbst mit "=" beginnt
# Feste Werte, die der Hinweis nicht als "eigenen Wert" nennt ("Ersetze `true` ..." wäre falsch)
_TLDR_LITERALS = {"true", "false", "True", "False", "on", "off", "yes", "no", "GET", "POST", "PUT", "DELETE", "PATCH",
                  "HEAD", "http", "https"}


def parse_tldr_page(text: str) -> Optional[Dict]:
    """Zerlegt eine tldr-Seite: {"tool", "desc", "examples": [(beschreibung, befehl), ...]}.
    None für Alias-Seiten ("This command is an alias of ...") und Seiten ohne Beispiele."""
    tool, desc, examples, cur = None, [], [], None
    for ln in text.replace("\r\n", "\n").split("\n"):
        s = ln.strip()
        if s.startswith("# ") and tool is None:
            tool = s[2:].strip()
        elif s.startswith(">"):
            desc.append(s.lstrip("> ").strip())
        elif s.startswith("- "):
            cur = s[2:].strip()
        elif len(s) > 2 and s.startswith("`") and s.endswith("`") and cur is not None:
            examples.append((cur, s[1:-1]))
            cur = None
    if not tool or not examples:
        return None
    if any(re.search(r"(?i)alias (of|von)\b|ist ein alias", d) for d in desc):
        return None
    if all(c.startswith("tldr ") for _, c in examples):
        return None
    desc = [d for d in desc if d and "<http" not in d and not d.lower().startswith(("more information", "weitere informationen"))]
    return {"tool": tool, "desc": desc, "examples": examples}


def _glued_prefix(before: str) -> bool:
    """Endet der Text vor einem Platzhalter mitten in einem Wort ("f{{version}}", "0x{{adresse}}")? Optionen
    ("-p{{passwort}}") und Escapes ("\\n{{zeile}}") sind gewollt angeklebt."""
    token = re.search(r"[^\s\"'=(]*$", before).group(0)
    return bool(re.search(r"[A-Za-z]$", token)) and not token.startswith("-") and not re.search(r"\\[A-Za-z]$", token)


def clean_tldr_command(cmd: str) -> Tuple[str, List[str]]:
    """Löst tldr-Platzhalter auf: {{[-C|--directory]}} -> --directory (lange Option, bei Unterbefehlen
    wie {{[ls|list]}} der volle Name), {{pfad/zu/datei}} -> pfad/zu/datei, {{an|aus}} -> an.
    Maskierte Klammern \\{\\{ ... \\}\\} bleiben als {{ ... }} stehen. Zurück: (Befehl, Platzhalter).
    ValueError auch, wenn der Befehl so nicht eingegeben werden kann: ein wörtliches "..." oder ein
    Platzhalter, der an Text klebt ({{hours}}h -> "hoursh", f{{version}}, --password{{password}})."""
    s = cmd.replace("\\{\\{", "\x01").replace("\\}\\}", "\x02")
    if "}}|{{" in s:  # "{{a}}|{{b}}": Alternativen eines Programms (Regex), in Bash wäre "|" eine Pipe
        raise ValueError(f"Alternative zwischen Platzhaltern: {cmd}")

    def opt(m: re.Match) -> str:
        alts = [a.strip() for a in m.group(1).split("|")]
        longs = [a for a in alts if a.startswith("--")]
        if longs:
            if not longs[0].endswith("=") and _TLDR_GLUED_VALUE.match(m.string, m.end()):
                raise ValueError(f"Wert klebt an langer Option: {cmd}")  # "--passwordpassword"
            return longs[0]
        if any(a.startswith("-") for a in alts):
            return alts[0]
        return max(alts, key=len)

    s = _OPT_ALT.sub(opt, s)
    s = _OPT_ONE.sub(lambda m: m.group(1).strip(), s)
    phs: List[str] = []

    def ph(m: re.Match) -> str:
        inner = m.group(1).strip()
        if "|" in inner:
            if " " in inner:  # {{datei1|url1 datei2|url2 ...}}, {{3 weeks ago|2021-05-13}}: mehrdeutig, und
                raise ValueError(f"mehrdeutige Alternativen: {cmd}")  # wörtlich wäre "|" eine Pipe
            inner = inner.split("|")[0]
        if inner[:1].isalpha() and m.string[m.end():m.end() + 1].isalpha():
            raise ValueError(f"Platzhalter klebt an folgendem Text: {cmd}")  # "widthxheight", "hoursh"
        if re.fullmatch(r"[a-zäöüß_]{4,}", inner) and _glued_prefix(m.string[:m.start()]):
            raise ValueError(f"Platzhalter klebt an vorangehendem Text: {cmd}")  # "fversion", "eventnumber"
        if inner and inner not in phs:
            phs.append(inner)
        return inner

    s = _PH.sub(ph, s)
    if "{{" in s or "}}" in s or s.count("\x01") != s.count("\x02"):
        raise ValueError(f"unvollständiger Platzhalter: {cmd}")
    if _TLDR_ELLIPSIS.search(s):
        raise ValueError(f"wörtliches '...': {cmd}")
    s = s.replace("\x01", "{{").replace("\x02", "}}")
    return s.strip(), phs


def _tldr_example_desc(d: str) -> str:
    d = _MNEMONIC.sub(lambda m: m.group(1), d.strip())
    d = re.sub(r"\{\{(.*?)\}\}", r"\1", d)
    return d.rstrip(" :.").strip()


_TLDR_Q = {
    "en": ["How do I {nl} with `{tool}`?", "How can I {nl} using `{tool}`?", "What's the `{tool}` command to {nl}?",
           "`{tool}`: how do I {nl}?", "Using `{tool}`, how do I {nl}?", "Show me how to {nl} with `{tool}`.",
           "Which `{tool}` command lets me {nl}?"],
    "de": ["Wie lautet der `{tool}`-Befehl für folgende Aufgabe: {NL}?", "`{tool}`: {NL}. Wie geht das?",
           "Mit `{tool}`: {NL} – wie mache ich das?", "Ich möchte mit `{tool}` Folgendes tun: {NL}. Welcher Befehl ist das?",
           "Welcher `{tool}`-Befehl macht das: {NL}?", "Zeig mir den `{tool}`-Befehl dafür: {NL}.",
           "Terminal, `{tool}`: {NL}. Wie lautet der Befehl?"],
}
# Nennt die Beschreibung das Werkzeug schon ("Start `dunst`"), fragt die Frage ohne zweite Nennung.
_TLDR_Q_NAMED = {
    "en": ["How do I {nl}?", "How can I {nl}?", "What's the command to {nl}?", "Show me how to {nl}."],
    "de": ["Wie lautet der Befehl für folgende Aufgabe: {NL}?", "{NL}. Wie geht das?",
           "Welcher Befehl macht das: {NL}?", "Zeig mir den Befehl dafür: {NL}."],
}
_TLDR_LEAD = {"en": ["With `{tool}`:", "Use `{tool}` like this:", "Here's the `{tool}` command:", ""],
              "de": ["Mit `{tool}` geht das so:", "So geht's mit `{tool}`:", "Der passende `{tool}`-Befehl:", ""]}


def _ph_note(phs: Sequence[str], lang: str) -> str:
    phs = [p for p in phs if len(p) <= 40 and p not in _TLDR_LITERALS][:4]
    if not phs:
        return ""
    if len(phs) > 3:
        lst = ", ".join(f"`{p}`" for p in phs[:2])
        return (f"Ersetze die Platzhalter (z. B. {lst}) durch deine eigenen Werte." if lang == "de"
                else f"Replace the placeholders (e.g. {lst}) with your own values.")
    j = " und " if lang == "de" else " and "
    lst = ", ".join(f"`{p}`" for p in phs[:-1]) + (j if len(phs) > 1 else "") + f"`{phs[-1]}`"
    if len(phs) == 1:
        return (f"Ersetze {lst} durch deinen eigenen Wert." if lang == "de"
                else f"Replace {lst} with your own value.")
    return (f"Ersetze {lst} durch deine eigenen Werte." if lang == "de"
            else f"Replace {lst} with your own values.")


def tldr_conversations(pages: Iterable[Tuple[str, str]], lang: str, seed: int = 0) -> List[Dict]:
    """Gespräche aus tldr-Seiten (lang = Sprache der Seiten): Die Frage nennt das Werkzeug und die
    Aufgabe aus der Beispielbeschreibung, die Antwort bringt den Befehl im bash-Block, die
    Kurzbeschreibung des Werkzeugs und einen Hinweis auf die Platzhalter."""
    rnd = random.Random(f"tldr:{seed}:{lang}")
    out: List[Dict] = []
    seen = set()
    for _name, text in pages:
        page = parse_tldr_page(text)
        if page is None:
            continue
        tool = page["tool"]
        if not re.fullmatch(r"[\w.+@-]+(?: [\w.+@-]+){0,2}", tool):
            continue
        tdesc = next((d for d in page["desc"] if not _TLDR_SKIP_DESC.match(d)), page["desc"][0] if page["desc"] else "")
        tdesc = re.sub(r"\s+", " ", tdesc).strip()
        if _TLDR_SKIP_PAGE.search(" ".join(page["desc"])):
            continue
        for d, c in page["examples"]:
            if c.startswith(("tldr ", "<")) or _TLDR_KEYS.search(c) or len(c) > 220:
                continue
            try:
                cmd, phs = clean_tldr_command(c)
            except ValueError:
                continue
            nl = _tldr_example_desc(d)
            if len(nl) < 4 or len(nl) > 160 or "`" in nl and nl.count("`") % 2:
                continue
            key = (tool, nl.lower(), cmd)
            if key in seen:
                continue
            seen.add(key)
            named = re.search("`" + re.escape(tool) + "[` ]", nl)
            q = rnd.choice((_TLDR_Q_NAMED if named else _TLDR_Q)[lang]).format(tool=tool, nl=_lower_first(nl), NL=nl)
            parts = []
            lead = rnd.choice(_TLDR_LEAD[lang]).format(tool=tool)
            if lead:
                parts.append(lead)
            parts.append(_bash_block(cmd))
            tail = []
            if tdesc:
                t = tdesc if tdesc.endswith((".", "!", "?")) else tdesc + "."
                tail.append(f"`{tool}` – {t}")
            note = _ph_note(phs, lang)
            if note:
                tail.append(note)
            if tail:
                parts.append(" ".join(tail))
            out.append({"messages": [{"role": "user", "content": q}, {"role": "assistant", "content": "\n\n".join(parts)}],
                        "source": f"tldr_pages_{lang}", "lang": lang, "cmd": cmd})
    return out


def load_tldr_pages(limit: int, seed: int = 0, lang: str = "en") -> Iterator[Dict]:
    """tldr-pages (CC BY 4.0, von Menschen geschrieben) direkt aus dem GitHub-Archiv: englische Fragen aus
    pages/, deutsche aus pages.de/ (jeweils common und linux). Ersetzt den alten Lader neulab/tldr
    (älterer, nur englischer Abzug derselben Seiten). Befehle müssen bash -n bestehen."""
    what = f"tldr_pages_{lang}"
    data = fetch(TLDR_URL, what, memo=True)
    pages = []
    for name, raw in _tar_members(data):
        m = _TLDR_MEMBER.match(name)
        if m and (m.group(1) == ".de") == (lang == "de"):
            pages.append((name, raw.decode("utf-8", "replace")))
    if not pages:
        raise SourceUnavailable(f"{what}: keine Seiten im Archiv gefunden")
    pages.sort()
    convs = tldr_conversations(pages, lang, seed)
    _log(what, f"{len(pages)} Seiten, {len(convs)} Beispiele")
    random.Random(f"tldr-mix:{seed}:{lang}").shuffle(convs)
    n = 0
    for start in range(0, len(convs), 2048):
        chunk = convs[start:start + 2048]
        ok = bash_syntax_ok([c["cmd"] for c in chunk])
        for c, good in zip(chunk, ok):
            if not good or dangerous(c["cmd"]):
                continue
            yield _conv(c["messages"], what, lang)
            n += 1
            if n >= limit:
                return


# ============================================================================ NL2Bash
NL2BASH_URL = "https://raw.githubusercontent.com/TellinaTool/nl2bash/master/data/bash/"
_THIRD_PERSON = {"copies": "copy", "prints": "print", "finds": "find", "removes": "remove", "searches": "search",
                 "changes": "change", "displays": "display", "counts": "count", "lists": "list", "shows": "show",
                 "creates": "create", "deletes": "delete", "moves": "move", "renames": "rename", "sets": "set",
                 "gets": "get", "returns": "return", "outputs": "output", "extracts": "extract", "executes": "execute",
                 "runs": "run", "sorts": "sort", "replaces": "replace", "saves": "save", "splits": "split",
                 "compresses": "compress", "archives": "archive", "downloads": "download", "reads": "read",
                 "writes": "write", "checks": "check", "calculates": "calculate", "converts": "convert", "adds": "add",
                 "appends": "append", "makes": "make", "decompresses": "decompress",
                 "merges": "merge", "filters": "filter", "kills": "kill", "starts": "start", "stops": "stop",
                 "updates": "update", "uploads": "upload", "sends": "send", "compares": "compare",
                 "enables": "enable", "disables": "disable", "unsets": "unset", "installs": "install",
                 "reports": "report", "generates": "generate", "takes": "take", "exits": "exit", "opens": "open",
                 "pushes": "push", "puts": "put", "redirects": "redirect", "shifts": "shift", "gives": "give",
                 "highlights": "highlight", "locates": "locate", "stores": "store", "attaches": "attach",
                 "clears": "clear", "cuts": "cut", "greps": "grep", "overwrites": "overwrite", "prepends": "prepend",
                 "processes": "process", "selects": "select", "strips": "strip", "symlinks": "symlink",
                 "truncates": "truncate", "uses": "use", "assigns": "assign", "defines": "define", "waits": "wait",
                 "mounts": "mount", "unmounts": "unmount", "launches": "launch", "joins": "join", "looks": "look",
                 "goes": "go", "tests": "test", "monitors": "monitor", "connects": "connect", "logs": "log"}
_NL2BASH_Q = ["{NL}.", "Bash one-liner: {nl}.", "How do I {nl} in bash?", "What's a shell command to {nl}?",
              "Give me a command to {nl}.", "In the terminal, how can I {nl}?", "Linux command to {nl}?"]
_NL2BASH_LEAD = ["", "", "You can do this with:", "Here's a command for that:", "Try this:", "This does it:"]
_BACKTICK = re.compile(r"`([^`\\]*)`")
_FIND_GLOB = re.compile(r"(-i?name|-i?path|-i?wholename)\s+(?![\"'\\])([^\s;|&)\"'\\]*[*?\[][^\s;|&)\"'\\]*)(?=\s|$|[;|&)])")


def _cmd_tools(cmd: str) -> List[str]:
    """Namen der aufgerufenen Programme (Anfang jedes Pipeline-Glieds, nach -exec und xargs)."""
    tools: List[str] = []
    s = _strip_quoted(cmd)
    for seg in re.split(r"\|\||&&|[|;]|\$\(|`", s):
        words = seg.strip().split()
        while words and (re.fullmatch(r"\w+=\S*", words[0]) or words[0] in ("sudo", "time", "nohup", "exec", "command")):
            words = words[1:]
        if words and re.fullmatch(r"[a-z][\w.+-]*", words[0]):
            tools.append(words[0])
        for i, w in enumerate(words[:-1]):
            if w in ("-exec", "-execdir", "-ok"):
                if re.fullmatch(r"[a-z][\w.+-]*", words[i + 1]):
                    tools.append(words[i + 1])
            if w == "xargs":
                rest = [x for x in words[i + 1:] if not x.startswith("-")]
                if rest and re.fullmatch(r"[a-z][\w.+-]*", rest[0]):
                    tools.append(rest[0])
    return list(dict.fromkeys(t for t in tools if t not in ("then", "do", "done", "fi", "else", "if", "for", "while", "in")))


# macOS/BSD-Varianten (Ziel ist Linux-Bash) und Platzhalter statt Werten ("-mindepth num")
_NOT_LINUX = re.compile(r"\btop\s+-l\b|\bpbcopy\b|\bpbpaste\b|\bopen\s+-a\b|\bdiskutil\b|\blaunchctl\b|"
                        r"\bdefaults\s+write\b|\bsw_vers\b|\bsystem_profiler\b|\bmdfind\b|\bstat\s+-f\b|"
                        r"\bsed\s+-i\s*''|\bdate\s+-j\b|\bxattr\b|\bosascript\b|\bditto\b|\bscutil\b|\bdscl\b|"
                        r"\bmd5\s|\bcsplit\s+-k\b")
_FAKE_ARG = re.compile(r"-(?:min|max)depth\s+(?!\d)|-[mac](?:time|min)\s+(?![-+]?\d)|-size\s+(?![-+]?\d)|"
                       r"-size\s+[-+]?\d+(?![\dckMGbw])|"  # -size 20 = 20 Blöcke à 512 Byte, fast immer gemeint: Byte
                       r"\b(?:head|tail)\s+-n\s+(?![-+]?\d)")
_WORD_RE = re.compile(r"[A-Za-z]+")
# Häufige inhaltliche Fehler in NL2Bash: $(...) außerhalb von Anführungszeichen nach -exec wertet die
# äußere Shell vor find aus ("-exec echo $(dirname {}) \;" gibt immer "." aus); "|" in einer
# Zeichenklasse eines Musters ("*.[h|c|cpp]") ist keine Alternative.
_EXEC_SUBST = re.compile(r"-(?:exec|execdir|ok)\b[^;+]*(?:\$\(|`)")
_GLOB_ALT = re.compile(r"-i?(?:name|path|wholename)\s+['\"]?[^\s'\"]*\[[^\]\s]*\|")


def normalize_nl2bash(nl: str, cmd: str) -> Optional[Tuple[str, str]]:
    """Bereinigt ein NL2Bash-Paar oder verwirft es (None): Gefährliches, macOS-Befehle, Platzhalter
    wie <datei> oder "-mindepth num", "...", bekannte Fehlermuster (_EXEC_SUBST, _GLOB_ALT), sehr lange
    oder unklare Beschreibungen. Korrigiert: Backticks -> $(...), find -name *.x -> "*.x",
    "{}\\;" -> "{} \\;", dritte Person -> Imperativ ("Recursively finds" -> "Recursively find")."""
    nl = re.sub(r"\s+", " ", nl).strip()
    nl = re.sub(r"^\(GNU specific\)\s*", "", nl)
    cmd = cmd.strip()
    words = nl.split()
    if not 4 <= len(words) <= 30 or "?" in nl or nl.lower().startswith(("using ", "use ", "how ")):
        return None
    if len(cmd) > 200 or cmd.count("|") > 4 or "..." in cmd or re.search(r"<[a-z_ ]+>", cmd) or "\n" in cmd:
        return None
    if dangerous(cmd) or _NOT_LINUX.search(cmd) or _FAKE_ARG.search(cmd) or re.search(r"\bls\b[^|;]*\|\s*grep\b", cmd):
        return None
    if _EXEC_SUBST.search(_strip_quoted(cmd)) or _GLOB_ALT.search(cmd):
        return None
    if cmd.count("`") % 2 == 0 and "`" in cmd:
        cmd = _BACKTICK.sub(lambda m: "$(" + m.group(1) + ")", cmd)
    if "`" in cmd:
        return None
    cmd = _FIND_GLOB.sub(lambda m: f'{m.group(1)} "{m.group(2)}"', cmd)
    cmd = re.sub(r"\{\}\\;", r"{} \\;", cmd)
    first = words[0].lower()
    if first in _THIRD_PERSON:
        words[0] = _THIRD_PERSON[first].capitalize()
    elif first.endswith("ly") and words[1].lower() in _THIRD_PERSON:  # "Recursively finds ..."
        words[1] = _THIRD_PERSON[words[1].lower()]
    nl = " ".join(words).rstrip(".")
    nl = nl[0].upper() + nl[1:]
    return nl, cmd


def _typo_free(nl: str, cmd: str, freq: Dict[str, int], vocab: set) -> bool:
    """Wörter der Beschreibung, die im ganzen Korpus nur einmal vorkommen, nicht im Befehl stehen und
    keine bekannten Wörter sind, gelten als Tippfehler ("dispaly", "insentive") -> verwerfen."""
    low_cmd = cmd.lower()
    for w in _WORD_RE.findall(re.sub(r"\"[^\"]*\"|'[^']*'", " ", nl)):
        lw = w.lower()
        if len(lw) < 4 or lw in vocab or freq.get(lw, 0) >= 3 or lw in low_cmd or not w.islower():
            continue
        return False
    return True


def nl2bash_conversations(pairs: Sequence[Tuple[str, str]], seed: int = 0, max_per_cmd: int = 2,
                          vocab: Iterable[str] = ()) -> List[Dict]:
    """Gefilterte NL2Bash-Gespräche (Englisch): Dedupe nach Beschreibung, höchstens max_per_cmd
    Beschreibungen je Befehl, Tippfehler-Filter, bash -n (bzw. strenge Ersatzprüfung) muss bestehen."""
    rnd = random.Random(f"nl2bash:{seed}")
    freq: Dict[str, int] = {}
    for nl, _ in pairs:
        for w in set(_WORD_RE.findall(nl.lower())):
            freq[w] = freq.get(w, 0) + 1
    vocab = {v.lower() for v in vocab}
    cand, seen_nl, per_cmd = [], set(), {}
    for nl, cmd in pairs:
        r = normalize_nl2bash(nl, cmd)
        if r is None or not _typo_free(r[0], r[1], freq, vocab):
            continue
        nl, cmd = r
        k = nl.lower()
        ck = " ".join(cmd.split())
        if k in seen_nl or per_cmd.get(ck, 0) >= max_per_cmd:
            continue
        seen_nl.add(k)
        per_cmd[ck] = per_cmd.get(ck, 0) + 1
        cand.append((nl, cmd))
    ok = bash_syntax_ok([c for _, c in cand])
    out = []
    for (nl, cmd), good in zip(cand, ok):
        if not good:
            continue
        q = rnd.choice(_NL2BASH_Q).format(NL=nl, nl=_lower_first(nl))
        parts = []
        lead = rnd.choice(_NL2BASH_LEAD)
        if lead:
            parts.append(lead)
        parts.append(_bash_block(cmd))
        tools = _cmd_tools(cmd)
        names = [f"`{t}`" for t in tools[:4]]
        if len(names) > 1 and rnd.random() < 0.8:
            parts.append("This combines " + ", ".join(names[:-1]) + " and " + names[-1] + ".")
        elif names and rnd.random() < 0.3:
            parts.append(f"This uses {names[0]}.")
        c = _conv([{"role": "user", "content": q}, {"role": "assistant", "content": "\n\n".join(parts)}],
                  "nl2bash", "en")
        c["tool"] = tools[0] if tools else ""
        out.append(c)
    return out


def load_nl2bash(limit: int, seed: int = 0, max_tool_share: float = 0.3) -> Iterator[Dict]:
    """NL2Bash (TellinaTool, Daten unter MIT; Beschreibungen von Menschen, Befehle aus Foren) – verrauscht,
    deshalb streng gefiltert (siehe normalize_nl2bash, nl2bash_conversations). Ein Werkzeug (meist
    find) stellt höchstens max_tool_share des Limits."""
    nl = fetch(NL2BASH_URL + "all.nl", "nl2bash").decode("utf-8", "replace").splitlines()
    cm = fetch(NL2BASH_URL + "all.cm", "nl2bash").decode("utf-8", "replace").splitlines()
    if len(nl) != len(cm) or not nl:
        raise SourceUnavailable(f"nl2bash: all.nl ({len(nl)}) und all.cm ({len(cm)}) passen nicht zusammen")
    pairs = list(zip(nl, cm))
    random.Random(seed).shuffle(pairs)
    vocab: set = set()
    try:  # Wortschatz der (englischen) tldr-Seiten als Tippfehler-Referenz
        for name, raw in _tar_members(fetch(TLDR_URL, "nl2bash", memo=True)):
            if name.endswith(".md") and "/pages/" in name:
                vocab.update(_WORD_RE.findall(raw.decode("utf-8", "replace").lower()))
    except SourceUnavailable as e:
        _log("nl2bash", f"tldr-Wortschatz nicht verfügbar ({e}), Tippfehler-Filter nur über Häufigkeit")
    convs = nl2bash_conversations(pairs, seed, vocab=vocab)
    _log("nl2bash", f"{len(pairs)} Paare, {len(convs)} nach Filter")
    cap = max(50, int(max_tool_share * limit))
    per_tool: Dict[str, int] = {}
    n = 0
    for c in convs:
        t = c.pop("tool", "")
        if per_tool.get(t, 0) >= cap:
            continue
        per_tool[t] = per_tool.get(t, 0) + 1
        yield c
        n += 1
        if n >= limit:
            return


# ============================================================================ bash-instruct-55k
BASH_INSTRUCT_REPO = "F-A-I-L/bash-instruct-55k"
_BI_LEAD = ["", "", "Use this command:", "Here's the command:", "You can do it like this:", "Run:"]
_BI_SCRIPT_LEAD = ["Here's a script for that:", "This script does it:", "A Bash script for this:", ""]
_BI_SCRIPT_TAIL = ["Save it, for example as `script.sh`, make it executable with `chmod +x script.sh` and run it "
                   "with `./script.sh`.", "Save the script to a file, run `chmod +x` on it once, then start it with "
                   "`./` followed by the file name.", ""]


# Fehlerhafte Vorlagen in bash-instruct: TSV an "," getrennt, CSV ohne -t nach Spalte sortiert, Skript verschiebt in
# ein nie angelegtes Verzeichnis (mv -- "$f" archive/), optipng auf Dateien, die es nicht lesen kann
_BI_COMMA = re.compile(r"\s-[dFt]\s*(?:','|\",\"|,)(?=\s|$)|--(?:delimiter|field-separator)=['\"]?,|\bIFS=['\"]?,", re.M)
_BI_SORT_CSV = re.compile(r"\bsort\b(?![^|\n]*\s(?:-[a-zA-Z]*t|--field-separator))[^|\n]*\s(?:-[a-zA-Z]*k|--key)"
                          r"[^|\n]*\.csv\b")
_BI_MOVE_DIR = re.compile(r"\b(?:mv|cp)\b[^\n;|&]*?\s[\"']?(?:\./)?(\w[\w.-]*(?:/[\w.-]+)*)/[\"']?[ \t]*(?=$|[;|&#])",
                          re.M)
_BI_OPTIPNG_EXT = {"png", "gif", "bmp", "pnm", "tif", "tiff"}  # Eingabeformate von optipng


def _bash_broken(cmd: str) -> bool:
    """Läuft der Befehl so nicht oder rechnet er offensichtlich falsch (siehe oben)?"""
    if ".tsv" in cmd and ".csv" not in cmd and _BI_COMMA.search(cmd):
        return True
    if _BI_SORT_CSV.search(cmd):
        return True
    if "\n" in cmd:  # bei Einzelbefehlen ("mv a.png images/") nennt die Frage ein vorhandenes Verzeichnis
        for d in _BI_MOVE_DIR.findall(cmd):
            if not re.search(r"\bmkdir\b[^\n]*(?<![\w.-])" + re.escape(d) + r"(?![\w.-])", cmd):
                return True
    if re.search(r"\boptipng\b", cmd):
        exts = re.findall(r"\*\.(\w+)", cmd) + re.findall(r"\boptipng\b[^\n|;&]*\.(\w+)\b", cmd)
        return any(e.lower() not in _BI_OPTIPNG_EXT for e in exts)
    return False


def bash_instruct_conversations(rows: Iterable[Dict], seed: int = 0) -> List[Dict]:
    """bash-instruct: eine Antwort je Anfrage (variant_group), System-Prompt weg, Befehl im bash-Block;
    fehlerhafte Befehle (_bash_broken) fallen weg."""
    rnd = random.Random(f"bi:{seed}")
    out, groups, seen = [], set(), set()
    for r in rows:
        msgs = r.get("messages") or []
        user = next((m["content"] for m in msgs if m.get("role") == "user"), "")
        ans = next((m["content"] for m in msgs if m.get("role") == "assistant"), "")
        g = r.get("variant_group") or user.strip().lower()
        k = " ".join(user.lower().split())
        if not user.strip() or not ans.strip() or g in groups or k in seen or dangerous(ans):
            continue
        ans = ans.strip()
        if ans.startswith("```"):
            ans = re.sub(r"^```\w*\n|\n?```$", "", ans).strip()
        if _bash_broken(ans):  # vor groups.add: eine brauchbare Variante derselben Anfrage darf noch kommen
            continue
        groups.add(g)
        seen.add(k)
        script = r.get("category") == "script" or "\n" in ans
        parts = []
        lead = rnd.choice(_BI_SCRIPT_LEAD if script else _BI_LEAD)
        if lead:
            parts.append(lead)
        parts.append(_bash_block(ans))
        if script:
            tail = rnd.choice(_BI_SCRIPT_TAIL)
            if tail:
                parts.append(tail)
        out.append(_conv([{"role": "user", "content": user.strip()}, {"role": "assistant", "content": "\n\n".join(parts)}],
                         "bash_instruct_55k", "en"))
    return out


def load_bash_instruct(limit: int, seed: int = 0) -> Iterator[Dict]:
    """F-A-I-L/bash-instruct-55k (Apache-2.0): regelbasiert erzeugte, ausführungsgeprüfte NL->Bash-Paare
    (Einzelbefehle, Pipelines, Skripte); je Anfrage eine Lösung."""
    data = fetch(_hf_url(BASH_INSTRUCT_REPO, "bash_dataset.jsonl"), "bash_instruct_55k")
    rows = []
    for line in data.decode("utf-8", "replace").splitlines():
        try:
            rows.append(json.loads(line))
        except ValueError:
            continue
    if not rows:
        raise SourceUnavailable("bash_instruct_55k: keine Zeilen gelesen")
    random.Random(seed).shuffle(rows)
    convs = bash_instruct_conversations(rows, seed)
    _log("bash_instruct_55k", f"{len(rows)} Zeilen, {len(convs)} verschiedene Anfragen")
    yield from convs[:limit]


# ============================================================================ Python
def _python_block(code: str) -> str:
    return f"```python\n{code.strip()}\n```"


def _parse_py(code: str) -> ast.AST:
    """ast.parse, bei dem auch Syntaxwarnungen (z. B. ungültige Escapes "\\d", "1if") als Fehler zählen."""
    with warnings.catch_warnings():
        warnings.simplefilter("error", SyntaxWarning)
        try:
            return ast.parse(code)
        except SyntaxWarning as e:  # je nach Python-Version kommt die Warnung selbst als Ausnahme
            raise SyntaxError(str(e)) from e


def _norm_code(code: str) -> str:
    code = code.replace("\r\n", "\n").replace("\r", "\n").expandtabs(4)
    return "\n".join(ln.rstrip() for ln in code.strip("\n").split("\n"))


def load_opencodeinstruct(limit: int, seed: int = 0, max_files: int = 50) -> Iterator[Dict]:
    """nvidia/OpenCodeInstruct (CC BY 4.0; Fragen und Antworten von Qwen2.5-Coder): nur Zeilen, deren
    Unit-Tests alle bestanden (average_test_score == 1.0). Antworten stehen schon im ```python-Block;
    vorhandene Erklärungen bleiben erhalten."""
    repo = "nvidia/OpenCodeInstruct"
    files = [f"data/train-{i:05d}-of-00050.parquet" for i in range(max_files)]
    random.Random(f"oci:{seed}").shuffle(files)

    def full(r: Dict) -> bool:
        try:
            return float(r["average_test_score"]) == 1.0
        except (TypeError, ValueError):
            return False

    n, seen = 0, set()
    for fi, f in enumerate(files):
        _log("opencodeinstruct", f"Datei {fi + 1}: {f} (bisher {n})")
        for r in iter_rows(repo, f, ["input", "output"], pre=["average_test_score"], keep=full,
                           shuffle_groups=True, seed=seed):
            q, a = (r.get("input") or "").strip(), (r.get("output") or "").strip()
            if not q or not a or len(q) > 6000 or len(a) > 8000:
                continue
            if "```" not in a:
                a = _python_block(a)
            elif a.startswith("```\n"):
                a = "```python\n" + a[4:]
            k = " ".join(q.lower().split())[:500]
            if k in seen:
                continue
            seen.add(k)
            yield _conv([{"role": "user", "content": q}, {"role": "assistant", "content": a}], "opencodeinstruct", "en")
            n += 1
            if n >= limit:
                return


MBPP_FILES = ("full/train-00000-of-00001.parquet", "full/validation-00000-of-00001.parquet",
              "full/prompt-00000-of-00001.parquet")  # full/test bleibt für die Bewertung zurück


_MBPP_DE_LEAD = ["Löse diese Python-Aufgabe:", "Schreib bitte eine Python-Funktion für folgende Aufgabe:",
                 "Kannst du mir bei dieser Programmieraufgabe in Python helfen?", "Aufgabe für Python:"]


# Aufgaben mit falscher Musterlösung (z. B. 605: return in der ersten Schleifenrunde, 882: falsche Formel, 824/852:
# Entfernen beim Durchlaufen) oder verstümmeltem Text (628, 689), einzeln am Quelltext geprüft
_MBPP_BAD = frozenset((1, 516, 522, 523, 528, 532, 540, 584, 605, 628, 631, 648, 650, 665, 670, 689, 806, 824, 826,
                       852, 860, 882, 889, 891, 899, 953, 954))


def mbpp_conversation(row: Dict, de: bool = False) -> Optional[Dict]:
    """Eine MBPP-Aufgabe: Frage = Beschreibung + Tests, Antwort = Lösung (einheitlich formatiert).
    de=True: deutsche Rahmung (Einleitung, Testhinweis, Antwortsatz) um den englischen Aufgabentext,
    so wie ein deutscher Nutzer eine englisch gestellte Aufgabe einfügt. None für Aufgaben aus _MBPP_BAD."""
    if row.get("task_id") in _MBPP_BAD:
        return None
    text, code, tests = (row.get("text") or "").strip(), row.get("code") or "", list(row.get("test_list") or [])
    try:
        code = ast.unparse(_parse_py(_norm_code(code)))
    except (SyntaxError, ValueError):
        return None
    if not text or not code.strip():
        return None
    t = "\n".join(x.strip() for x in tests if x.strip())
    if de:
        lead = _MBPP_DE_LEAD[zlib.crc32(str(row.get("task_id")).encode()) % len(_MBPP_DE_LEAD)]
        q = f"{lead}\n\n{text}" + (f"\n\nDie Funktion soll diese Tests bestehen:\n\n```python\n{t}\n```" if t else "")
        a = "Hier ist eine Lösung:\n\n" + _python_block(code)
    else:
        q = text + (f"\nYour code should pass these tests:\n\n```python\n{t}\n```" if t else "")
        a = "Here is a solution:\n\n" + _python_block(code)
    return _conv([{"role": "user", "content": q}, {"role": "assistant", "content": a}], "mbpp", "de" if de else "en")


def load_mbpp(limit: int, seed: int = 0, de_percent: int = 35) -> Iterator[Dict]:
    """google-research-datasets/mbpp (CC BY 4.0, von Menschen): train, validation und prompt (zusammen 474
    Aufgaben, ohne die fehlerhaften in _MBPP_BAD); der Testteil (500) bleibt für die Bewertung zurück. Ein fester
    Anteil (de_percent, per task_id) bekommt die deutsche Rahmung "Die Funktion soll diese Tests bestehen"."""
    repo = "google-research-datasets/mbpp"
    rows = []
    for f in MBPP_FILES:
        rows += list(iter_rows(repo, f, ["task_id", "text", "code", "test_list"]))
    random.Random(f"mbpp:{seed}").shuffle(rows)
    n = 0
    for r in rows:
        c = mbpp_conversation(r, de=zlib.crc32(str(r.get("task_id")).encode()) % 100 < de_percent)
        if c is None:
            continue
        yield c
        n += 1
        if n >= limit:
            return


CODE_CONTESTS_REPO = "deepmind/code_contests"
CODE_CONTESTS_FILES = [f"data/train-{i:05d}-of-00039-{h}.parquet" for i, h in enumerate((
    "e991a271dbfa9925", "e092fe56fda18715", "9cea23812e920e41", "e3822fccad6e083a", "cefe355b4667b27e",
    "b7580d2d846c2136", "65184bb9f7d61fde", "05785de21e8b8429", "7246e6b7423b404f", "b8c920f6629b57b2",
    "6de28ba20654f69b", "5de236be5188959d", "da9476a39a1bdbb7", "30b8c3829ee3b962", "dc3ebb07a3cba8e4",
    "19ccd7331d695677", "bf38b0908b322307", "ae5533a2f822e6ef", "8c793837880f5507", "d688fad5ee604390",
    "5d59387098675b73", "b257bf03d6876780"))]
_CC_Q = ["{d}", "{d}", "Solve the following problem in Python 3.\n\n{d}", "Write a Python 3 program for this task:\n\n{d}",
         "Programming problem:\n\n{d}\n\nPlease give a Python solution."]
_CC_LEAD = ["", "A Python 3 solution:", "Here's a solution that reads from standard input:", ""]


_PY_STR = re.compile(r"'(?:\\.|[^'\\\n])*'|\"(?:\\.|[^\"\\\n])*\"")
_PY_COMPOUND = (ast.If, ast.For, ast.While, ast.With, ast.Try, ast.ExceptHandler, ast.FunctionDef, ast.ClassDef)
_PY_JUNK_COMMENT = re.compile(r"(?i)coding[:=]|your code|cook your|code\s*(?:by|forces)|author|created|https?:|^#!")


def _input_alias(node: ast.Assign) -> bool:
    """i = input, I = lambda: map(int, input().split()), p = print, r = sys.stdin.readline ..."""
    targets = [t for x in node.targets for t in (x.elts if isinstance(x, ast.Tuple) else [x])]
    if not any(isinstance(t, ast.Name) and len(t.id) <= 2 for t in targets):
        return False
    for v in node.value.elts if isinstance(node.value, ast.Tuple) else [node.value]:
        if isinstance(v, ast.Name) and v.id in ("input", "print"):
            return True
        if isinstance(v, (ast.Attribute, ast.Lambda)) and re.search(r"\binput\b|\bsys\.std", ast.unparse(v)):
            return True
    return False


def _golfed(tree: ast.AST, code: str) -> bool:
    """Code-Golf und Unlesbares: exec/eval, Kurznamen für input/print, 'YNEOS'[x::2], Rumpf in der Kopfzeile,
    Listen-Abkürzung nur für Nebenwirkungen, Warteschleifen (Modul time), Fast-IO-Gerüste; dazu Python-2-Reste
    und fractions.gcd (seit 3.9 entfernt)."""
    if re.search(r"\b(?:IOBase|BUFSIZE)\b|\bos\.read\(|\bfractions\.gcd\b", code):
        return True
    if re.search(r"(?m)^\s*(?:else|try|finally)\s*:[ \t]*[^\s#]", code):
        return True
    for n in ast.walk(tree):
        if isinstance(n, _PY_COMPOUND) and n.body[0].lineno == n.lineno:
            return True
        if isinstance(n, ast.Call) and isinstance(n.func, ast.Name):
            if n.func.id in ("exec", "eval", "__import__", "raw_input", "xrange"):
                return True
        elif isinstance(n, ast.Subscript) and isinstance(n.slice, ast.Slice):
            if isinstance(n.value, ast.Constant) and isinstance(n.value.value, str):
                return True
        elif isinstance(n, ast.Expr) and isinstance(n.value, (ast.ListComp, ast.SetComp)):
            return True
        elif isinstance(n, ast.Assign) and _input_alias(n):
            return True
        elif isinstance(n, ast.Import) and any(a.name == "time" for a in n.names):
            return True
        elif isinstance(n, ast.ImportFrom):
            if n.module == "time" or (n.module == "fractions" and any(a.name in ("gcd", "*") for a in n.names)):
                return True
    return False


def readable_python(code: str) -> bool:
    """Lesbar statt Code-Golf: mindestens 3 Zeilen, Einrückung in Vierer-Schritten, keine mit ";"
    verketteten Anweisungen, keine Zeile über 100 Zeichen, gültiges Python (auch ohne Syntaxwarnung) ohne
    Golf-Tricks (_golfed)."""
    lines = [ln for ln in code.split("\n") if ln.strip()]
    if len(lines) < 3 or max(len(ln) for ln in lines) > 100:
        return False
    for ln in lines:
        if (len(ln) - len(ln.lstrip(" "))) % 4 or re.search(r";\s*\S", _PY_STR.sub("''", ln.split("#")[0])):
            return False
    try:
        tree = _parse_py(code)
    except (SyntaxError, ValueError):
        return False
    return not _golfed(tree, code)


def _has_comment(code: str) -> bool:
    """Mindestens ein erklärender Kommentar (kein Kodierungs-/Vorlagen-Vermerk, kein auskommentierter Code)."""
    if "#" not in code:
        return False
    for tok in tokenize.generate_tokens(io.StringIO(code).readline):
        if tok.type != tokenize.COMMENT or _PY_JUNK_COMMENT.search(tok.string):
            continue
        text = tok.string.lstrip("#").strip()
        if len(re.findall(r"[A-Za-z]{3,}", text)) >= 2:
            try:
                _parse_py(text)
            except (SyntaxError, ValueError):
                return True
    return False


def _readability(code: str) -> Tuple[bool, bool, bool]:
    """Rang einer lesbaren Lösung: keine unbenutzten Hilfsfunktionen (Wettbewerbs-Vorlagen), mindestens die
    Hälfte der Namen ab 3 Zeichen, ein erklärender Kommentar."""
    nodes = list(ast.walk(_parse_py(code)))
    funcs = {n.name for n in nodes if isinstance(n, ast.FunctionDef)}
    used = {n.id for n in nodes if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Load)}
    used |= {n.attr for n in nodes if isinstance(n, ast.Attribute)}
    names = funcs | {n.id for n in nodes if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)}
    names |= {n.arg for n in nodes if isinstance(n, ast.arg)}
    return funcs <= used, 2 * sum(len(x) >= 3 for x in names) >= len(names), _has_comment(code)


def pick_python_solution(langs: Sequence[int], sols: Sequence[str]) -> Optional[str]:
    """Lesbare PYTHON3-Lösung (language == 3) mittlerer Länge: 40..2500 Zeichen, höchstens 80 Zeilen,
    readable_python. Unter den Kandidaten mit 0,5- bis 1,5-facher Median-Länge die mit dem besten
    _readability-Rang, bei Gleichstand die nächste am Median. Keine passende -> None."""
    cands = set()
    for lang, s in zip(langs or [], sols or []):
        if lang != 3 or not s:
            continue
        code = _norm_code(s)
        if 40 <= len(code) <= 2500 and code.count("\n") < 80 and readable_python(code):
            cands.add(code)
    if not cands:
        return None
    ranked = sorted(cands, key=lambda c: (len(c), c))
    mid = len(ranked[(len(ranked) - 1) // 2])
    band = [c for c in ranked if 0.5 * mid <= len(c) <= 1.5 * mid]
    return max(band, key=lambda c: (_readability(c), -abs(len(c) - mid)))


def load_code_contests_py(limit: int, seed: int = 0) -> Iterator[Dict]:
    """deepmind/code_contests (CC BY 4.0), nur train: Aufgabentext -> eine lesbare PYTHON3-Lösung mittlerer Länge,
    die Wettbewerbsteilnehmer geschrieben haben. Aufgaben mit Bildern (<image>) oder sehr langem Text fallen weg."""
    try:  # alle 39 train-Dateien (~160 brauchbare Aufgaben je Datei); ohne API die 22 bekannten Namen
        files = [f for f in _list_files(CODE_CONTESTS_REPO, "data", "train") if "/train-" in f]
    except SourceUnavailable as e:
        _log("code_contests_py", f"Dateiliste nicht abrufbar ({e}), nehme die bekannten Dateien")
        files = []
    if not files:
        files = [f for f in _resolve_files(CODE_CONTESTS_REPO, CODE_CONTESTS_FILES, "data", "train") if "/train-" in f]
    random.Random(f"cc:{seed}").shuffle(files)
    rnd = random.Random(f"cc-q:{seed}")
    n, seen = 0, set()
    for fi, f in enumerate(files):
        _log("code_contests_py", f"Datei {fi + 1}/{len(files)} (bisher {n} Aufgaben)")
        for r in iter_rows(CODE_CONTESTS_REPO, f, ["name", "description", "solutions"]):
            d = (r.get("description") or "").replace("\r\n", "\n").strip()
            if not d or len(d) > 5000 or "<image>" in d or d[:200] in seen:
                continue
            sol = r.get("solutions") or {}
            code = pick_python_solution(sol.get("language") or [], sol.get("solution") or [])
            if code is None:
                continue
            seen.add(d[:200])
            parts = []
            lead = rnd.choice(_CC_LEAD)
            if lead:
                parts.append(lead)
            parts.append(_python_block(code))
            yield _conv([{"role": "user", "content": rnd.choice(_CC_Q).format(d=d)},
                         {"role": "assistant", "content": "\n\n".join(parts)}], "code_contests_py", "en")
            n += 1
            if n >= limit:
                return


# ============================================================================ SVG: Formatieren und Prüfen
_SVG_NS = "http://www.w3.org/2000/svg"
_NS_PREFIX = {"http://www.w3.org/1999/xlink": "xlink", "http://www.w3.org/XML/1998/namespace": "xml"}
_BAD_TAGS = {"script", "foreignObject", "iframe", "image", "audio", "video", "canvas", "embed", "object", "a"}
_ROOT_FIRST = ("viewBox", "width", "height")


def _split(tag: str) -> Tuple[str, str]:
    if tag.startswith("{"):
        ns, local = tag[1:].split("}", 1)
        return ns, local
    return "", tag


def _qname(k: str) -> str:
    ns, local = _split(k)
    if not ns or ns == _SVG_NS:
        return local
    return f"{_NS_PREFIX[ns]}:{local}"


def _esc_attr(v: str) -> str:
    return '"' + v.replace("&", "&amp;").replace("<", "&lt;").replace('"', "&quot;").replace("\n", " ") + '"'


def _esc_text(t: str) -> str:
    return t.replace("&", "&amp;").replace("<", "&lt;")


def _attrs(el: ET.Element, root: bool = False) -> List[str]:
    items = list(el.attrib.items())
    if root:
        first = [(k, v) for k in _ROOT_FIRST for kk, v in items if kk == k]
        items = first + [(k, v) for k, v in items if k not in _ROOT_FIRST]
    return [f"{_qname(k)}={_esc_attr(v)}" for k, v in items]


def _inline(el: ET.Element) -> str:
    a = _attrs(el)
    head = f"<{_qname(el.tag)}" + ("" if not a else " " + " ".join(a))
    inner = _esc_text(el.text or "") + "".join(_inline(c) + _esc_text(c.tail or "") for c in el)
    return head + (f">{inner}</{_qname(el.tag)}>" if inner else " />")


def _serialize(el: ET.Element, depth: int, out: List[str], root_extra: Sequence[str] = ()) -> None:
    ind = "  " * depth
    tag = _qname(el.tag)
    attrs = list(root_extra) + _attrs(el, root=depth == 0)
    kids = list(el)
    text = (el.text or "").strip()
    mixed = any((c.tail or "").strip() for c in kids) or bool(text and kids)
    if depth == 0:
        if mixed:
            raise ValueError("Text direkt in <svg> neben Elementen")
        lines, line = [], f"<{tag} {attrs[0]}" if attrs else f"<{tag}"
        for a in attrs[1:]:
            if len(line) + 1 + len(a) > 110:  # lange Wurzel: Fortsetzungszeilen unter dem ersten Attribut
                lines.append(line)
                line = " " * (len(tag) + 2) + a
            else:
                line += " " + a
        head = "\n".join(lines + [line])
    else:
        if mixed:
            out.append(ind + _inline(el))
            return
        head = f"{ind}<{tag}" + ("" if not attrs else " " + " ".join(attrs))
    if not kids and not text:
        out.append(head + " />")
    elif not kids:
        out.append(f"{head}>{_esc_text(text)}</{tag}>")
    else:
        out.append(head + ">")
        for c in kids:
            _serialize(c, depth + 1, out)
        out.append(f"{ind}</{tag}>")


def format_svg(svg: str, max_chars: Optional[int] = None, size: Optional[Tuple[str, str]] = None,
               fill: Optional[str] = None) -> str:
    """Bringt ein SVG in eine saubere, einheitliche Form und prüft es (xml.etree):
    Kommentare/XML-Kopf weg, Wurzel <svg> mit xmlns und viewBox (fehlt sie, aus width/height),
    class-Attribut der Wurzel weg, unsichtbare Hilfsflächen (fill="none" und stroke="none") weg,
    ein Element pro Zeile mit zwei Leerzeichen Einzug. ValueError bei DOCTYPE/Entitäten, Skripten,
    Ereignis-Attributen, externen Verweisen, fremden Namensräumen oder (max_chars) zu langem Ergebnis.
    size=(breite, höhe) und fill setzen diese Attribute der Wurzel (fill nur, wenn es fehlt)."""
    s = re.sub(r"<!--.*?-->", "", svg, flags=re.S)
    s = re.sub(r"<\?xml[^>]*\?>", "", s).strip()
    if re.search(r"<!DOCTYPE|<!ENTITY", s, re.I):
        raise ValueError("DOCTYPE oder ENTITY im SVG")
    try:
        root = ET.fromstring(s)
    except ET.ParseError as e:
        raise ValueError(f"kein gültiges XML: {e}") from e
    if _split(root.tag) != (_SVG_NS, "svg") and _split(root.tag) != ("", "svg"):
        raise ValueError("Wurzel ist kein <svg>")
    uses_xlink = False
    for el in root.iter():
        ns, local = _split(el.tag)
        if ns not in ("", _SVG_NS):
            raise ValueError(f"fremder Namensraum {ns}")
        if local in _BAD_TAGS:
            raise ValueError(f"unerlaubtes Element <{local}>")
        for k, v in el.attrib.items():
            kns, kl = _split(k)
            if kns and kns not in _NS_PREFIX:
                raise ValueError(f"fremder Attribut-Namensraum {kns}")
            uses_xlink |= kns == "http://www.w3.org/1999/xlink"
            if kl.lower().startswith("on"):
                raise ValueError("Ereignis-Attribut")
            low = v.strip().lower()
            if kl == "href" and not low.startswith("#"):
                raise ValueError("externer Verweis")
            if "javascript:" in low or "data:" in low or re.search(r"url\(\s*(?!['\"]?#)", low):
                raise ValueError("externer Inhalt")
        if local == "style" and re.search(r"(?i)@import|url\(\s*(?!['\"]?#)", el.text or ""):
            raise ValueError("externer Inhalt im <style>")
    root.attrib.pop("class", None)
    root.attrib.pop("version", None)
    for parent in list(root.iter()):
        for c in list(parent):
            if (c.get("fill") == "none" and c.get("stroke") == "none" and not len(c)
                    and _split(c.tag)[1] in ("path", "rect")):
                parent.remove(c)
    changed = True
    while changed:  # leere <g/> und <defs/> ohne Attribute (Reste aus Grafikprogrammen), auch verschachtelt
        changed = False
        for parent in list(root.iter()):
            for c in list(parent):
                if (_split(c.tag)[1] in ("g", "defs") and not len(c) and not c.attrib
                        and not (c.text or "").strip()):
                    parent.remove(c)
                    changed = True
    if size:
        root.set("width", size[0])
        root.set("height", size[1])
    if fill and "fill" not in root.attrib:
        root.set("fill", fill)
    if "viewBox" not in root.attrib:
        w, h = root.get("width", ""), root.get("height", "")
        if re.fullmatch(r"\d+(\.\d+)?(px)?", w) and re.fullmatch(r"\d+(\.\d+)?(px)?", h):
            root.set("viewBox", f"0 0 {w.replace('px', '')} {h.replace('px', '')}")
        else:
            raise ValueError("keine viewBox und keine Zahlen für width/height")
    if not re.fullmatch(r"\s*-?[\d.]+(\s*[ ,]\s*-?[\d.]+){3}\s*", root.get("viewBox", "")):
        raise ValueError(f"ungültige viewBox {root.get('viewBox')!r}")
    extra = [f'xmlns="{_SVG_NS}"'] + (['xmlns:xlink="http://www.w3.org/1999/xlink"'] if uses_xlink else [])
    out: List[str] = []
    _serialize(root, 0, out, extra)
    res = "\n".join(out)
    try:
        chk = ET.fromstring(res)
    except ET.ParseError as e:  # pragma: no cover - darf nicht passieren
        raise ValueError(f"Formatierung kaputt: {e}") from e
    if chk.tag != f"{{{_SVG_NS}}}svg":
        raise ValueError("Formatierung ohne SVG-Namensraum")
    if max_chars and len(res) > max_chars:
        raise ValueError(f"SVG zu lang ({len(res)} > {max_chars} Zeichen)")
    return res


def svg_facts(svg: str) -> Dict[str, object]:
    """Eigenschaften eines (formatierten) SVG für die Begleitsätze: viewBox, Linien- oder Flächenstil,
    currentColor, Animation, Verlauf."""
    root = ET.fromstring(svg)
    vb = " ".join(root.get("viewBox", "").replace(",", " ").split())
    els = list(root.iter())
    names = {_split(e.tag)[1] for e in els}
    fill = root.get("fill")
    stroke = root.get("stroke")
    return {
        "viewBox": vb,
        "outline": fill == "none" and bool(stroke),
        "current": "currentColor" in svg,
        "animated": bool(names & {"animate", "animateTransform", "animateMotion", "set"}) or "@keyframes" in svg,
        "gradient": bool(names & {"linearGradient", "radialGradient"}),
    }


# ============================================================================ SVG: Icons aus npm
NPM_ICON_SETS = (
    # (Kürzel, npm-Paket, Version, Lizenz)
    ("lucide", "lucide-static", "1.96.0", "ISC"),
    ("tabler", "@tabler/icons", "3.62.0", "MIT"),
    ("bootstrap", "bootstrap-icons", "1.13.2", "MIT"),
    ("material", "@material-symbols/svg-400", "0.51.0", "Apache-2.0"),
)
# Marken und Logos (Warenzeichen) werden nicht als Icons gelernt.
_BRAND_PARTS = {"android", "android2", "google", "chrome", "chromecast", "chromebook", "youtube", "windows", "logo",
                "brand", "branding", "github", "gitlab", "facebook", "instagram", "twitter", "linkedin", "whatsapp",
                "telegram", "discord", "slack", "twitch", "reddit", "tiktok", "snapchat", "pinterest", "spotify",
                "amazon", "paypal", "stripe", "microsoft", "ubuntu", "dropbox", "skype", "wechat", "xbox",
                "playstation", "nintendo", "steam", "alexa", "alipay", "behance", "bing", "bluesky", "dribbble",
                "mastodon", "messenger", "opencollective", "openai", "perplexity", "quora", "sourceforge", "strava",
                "substack", "trello", "vimeo", "wordpress", "yelp", "claude", "anthropic", "nvidia", "bootstrap",
                "javascript", "typescript", "unity", "npm", "apple"}
_BRAND_EXACT = {"bootstrap": {"line", "medium", "meta", "signal", "threads", "threads-fill", "git", "css",
                              "stack-overflow", "google-play", "microsoft-teams", "nintendo-switch", "twitter-x",
                              "amd", "browser-edge", "browser-firefox", "browser-safari", "sina-weibo", "tencent-qq",
                              "wikipedia"}}

# Deutsche Begriffe für häufige Icon-Namen (englischer Name -> deutsche Bezeichnung)
ICON_DE: Dict[str, str] = dict(ln.split("=", 1) for ln in """
home=Haus;house=Haus;search=Lupe;settings=Zahnrad;gear=Zahnrad;cog=Zahnrad;user=Person;person=Person;
users=Personengruppe;people=Personengruppe;group=Gruppe;heart=Herz;star=Stern;stars=Sterne;trash=Mülleimer;
trash-can=Mülleimer;delete=Mülleimer;mail=Briefumschlag;envelope=Briefumschlag;inbox=Posteingang;phone=Telefon;
telephone=Telefon;smartphone=Smartphone;mobile=Smartphone;device-mobile=Smartphone;tablet=Tablet;
device-tablet=Tablet;laptop=Laptop;computer=Computer;monitor=Bildschirm;screen=Bildschirm;display=Bildschirm;
device-desktop=Bildschirm;tv=Fernseher;keyboard=Tastatur;mouse=Computermaus;printer=Drucker;print=Drucker;
camera=Kamera;video=Videokamera;videocam=Videokamera;camera-video=Videokamera;photo=Bild;image=Bild;
picture=Bild;calendar=Kalender;clock=Uhr;alarm=Wecker;alarm-clock=Wecker;watch=Armbanduhr;timer=Timer;
hourglass=Sanduhr;stopwatch=Stoppuhr;bell=Glocke;notifications=Glocke;notification=Glocke;lock=Schloss;
unlock=offenes Schloss;lock-open=offenes Schloss;key=Schlüssel;shield=Schild;cloud=Wolke;cloud-rain=Regenwolke;
cloud-snow=Schneewolke;cloud-download=Wolke mit Download-Pfeil;cloud-upload=Wolke mit Upload-Pfeil;sun=Sonne;
moon=Mond;snowflake=Schneeflocke;umbrella=Regenschirm;wind=Wind;thermometer=Thermometer;droplet=Tropfen;
water-drop=Tropfen;water=Wasser;fire=Feuer;flame=Flamme;bolt=Blitz;zap=Blitz;lightning=Blitz;leaf=Blatt;
tree=Baum;trees=Bäume;flower=Blume;plant=Pflanze;sprout=Keimling;folder=Ordner;folder-open=offener Ordner;
file=Datei;files=Dateien;document=Dokument;file-text=Textdatei;book=Buch;books=Bücher;book-open=aufgeschlagenes Buch;
bookmark=Lesezeichen;notebook=Notizbuch;journal=Notizbuch;note=Notiz;notes=Notizen;sticky-note=Haftnotiz;
clipboard=Klemmbrett;paperclip=Büroklammer;attachment=Büroklammer;pencil=Bleistift;pen=Stift;edit=Stift;
eraser=Radiergummi;brush=Pinsel;palette=Farbpalette;scissors=Schere;ruler=Lineal;flag=Flagge;map=Karte;
map-pin=Kartennadel;pin=Pin;location=Standortmarkierung;globe=Globus;world=Weltkugel;compass=Kompass;
navigation=Navigationspfeil;route=Route;car=Auto;bus=Bus;truck=Lastwagen;bike=Fahrrad;bicycle=Fahrrad;
plane=Flugzeug;airplane=Flugzeug;train=Zug;ship=Schiff;sailboat=Segelboot;rocket=Rakete;anchor=Anker;
shopping-cart=Einkaufswagen;cart=Einkaufswagen;shopping-bag=Einkaufstasche;bag=Tasche;basket=Korb;gift=Geschenk;
tag=Etikett;tags=Etiketten;ticket=Ticket;receipt=Kassenbon;wallet=Geldbörse;credit-card=Kreditkarte;coin=Münze;
coins=Münzen;cash=Geldschein;banknote=Geldschein;piggy-bank=Sparschwein;music=Musiknote;music-note=Musiknote;
headphones=Kopfhörer;headset=Headset;microphone=Mikrofon;mic=Mikrofon;speaker=Lautsprecher;volume=Lautsprecher;
play=Play-Symbol;pause=Pause-Symbol;stop=Stopp-Symbol;record=Aufnahme-Symbol;download=Download-Pfeil;
upload=Upload-Pfeil;share=Teilen-Symbol;link=Kettenglied;eye=Auge;info=Info-Symbol;help=Fragezeichen;
question=Fragezeichen;question-mark=Fragezeichen;alert-triangle=Warndreieck;warning=Warndreieck;check=Häkchen;
x=Kreuz;close=Kreuz;plus=Plus-Zeichen;add=Plus-Zeichen;minus=Minus-Zeichen;menu=Menü-Symbol;list=Liste;
grid=Raster;table=Tabelle;filter=Filter;funnel=Trichter;sort=Sortieren-Symbol;refresh=Aktualisieren-Pfeil;
rotate=Drehpfeil;repeat=Wiederholen-Symbol;shuffle=Zufallswiedergabe;undo=Rückgängig-Pfeil;redo=Wiederholen-Pfeil;
copy=Kopieren-Symbol;save=Diskette;floppy=Diskette;database=Datenbank;server=Server;terminal=Terminal;
code=Code-Symbol;bug=Käfer;cpu=Prozessor;power=Ein/Aus-Symbol;plug=Stecker;battery=Batterie;wifi=WLAN-Symbol;
bluetooth=Bluetooth-Symbol;antenna=Antenne;radio=Radio;satellite=Satellit;login=Anmelden-Symbol;
logout=Abmelden-Symbol;log-in=Anmelden-Symbol;log-out=Abmelden-Symbol;door=Tür;window=Fenster;building=Gebäude;
school=Schule;hospital=Krankenhaus;church=Kirche;castle=Burg;tent=Zelt;bed=Bett;chair=Stuhl;sofa=Sofa;
armchair=Sessel;lamp=Lampe;lightbulb=Glühbirne;bulb=Glühbirne;tool=Werkzeug;tools=Werkzeuge;
wrench=Schraubenschlüssel;hammer=Hammer;screwdriver=Schraubendreher;magnet=Magnet;puzzle=Puzzleteil;dice=Würfel;
trophy=Pokal;award=Auszeichnung;medal=Medaille;crown=Krone;diamond=Diamant;gem=Edelstein;target=Zielscheibe;
robot=Roboter;bot=Roboter;ghost=Gespenst;skull=Totenkopf;face=Gesicht;hand=Hand;thumb-up=Daumen hoch;
thumbs-up=Daumen hoch;thumb-down=Daumen runter;thumbs-down=Daumen runter;dog=Hund;cat=Katze;fish=Fisch;
bird=Vogel;paw=Pfotenabdruck;bone=Knochen;apple=Apfel;carrot=Karotte;pizza=Pizza;cake=Kuchen;cookie=Keks;
coffee=Kaffeetasse;cup=Tasse;mug=Becher;beer=Bierglas;wine=Weinglas;egg=Ei;milk=Milch;bread=Brot;
ice-cream=Eis;chart-bar=Balkendiagramm;bar-chart=Balkendiagramm;chart-pie=Tortendiagramm;pie-chart=Tortendiagramm;
chart-line=Liniendiagramm;graph=Diagramm;activity=Aktivitätskurve;trending-up=steigende Kurve;
trending-down=fallende Kurve;percentage=Prozentzeichen;percent=Prozentzeichen;calculator=Taschenrechner;
hash=Rautezeichen;at=At-Zeichen;currency-euro=Euro-Zeichen;euro=Euro-Zeichen;currency-dollar=Dollar-Zeichen;
dollar=Dollar-Zeichen;arrow=Pfeil;arrows=Pfeile;chevron=Winkelpfeil;chevrons=Doppelwinkel;caret=Dreieckspfeil;
triangle=Dreieck;circle=Kreis;square=Quadrat;rectangle=Rechteck;hexagon=Sechseck;pentagon=Fünfeck;
octagon=Achteck;box=Kiste;package=Paket;archive=Archivbox;layers=Ebenen;stack=Stapel;message=Sprechblase;
chat=Sprechblase;messages=Sprechblasen;comment=Kommentar-Sprechblase;send=Papierflieger;quote=Anführungszeichen;
zoom-in=Lupe mit Plus;zoom-out=Lupe mit Minus;maximize=Maximieren-Symbol;minimize=Minimieren-Symbol;
fullscreen=Vollbild-Symbol;crop=Zuschneiden-Symbol;scan=Scannen-Symbol;qr-code=QR-Code;barcode=Strichcode;
fingerprint=Fingerabdruck;id-card=Ausweis;passport=Reisepass;briefcase=Aktentasche;suitcase=Koffer;
luggage=Gepäck;backpack=Rucksack;eyeglasses=Brille;glasses=Brille;shirt=T-Shirt;mountain=Berg;waves=Wellen;
rainbow=Regenbogen;sunrise=Sonnenaufgang;sunset=Sonnenuntergang;planet=Planet;atom=Atom;flask=Laborkolben;
dna=DNA-Doppelhelix;pill=Tablette;stethoscope=Stethoskop;syringe=Spritze;ambulance=Krankenwagen;virus=Virus;
brain=Gehirn;scale=Waage;gavel=Richterhammer;megaphone=Megafon;newspaper=Zeitung;news=Zeitung;rss=RSS-Symbol;
podium=Siegertreppchen;gamepad=Gamecontroller;joystick=Joystick;chess-king=Schachkönig;chess-queen=Schachdame;
chess-knight=Springer (Schachfigur);chess-rook=Turm (Schachfigur);chess-bishop=Läufer (Schachfigur);
chess-pawn=Bauer (Schachfigur);router=Router;usb=USB-Stecker;hard-drive=Festplatte;sd-card=SD-Karte;
webcam=Webcam;film=Filmstreifen;movie=Filmklappe;clapperboard=Filmklappe;balloon=Luftballon;
calendar-event=Kalender mit Termin;alarm-clock-check=Wecker mit Häkchen;bus-stop=Bushaltestelle;
parking=Parkplatz-Schild;traffic-light=Ampel;fuel=Zapfsäule;gas-station=Tankstelle;elevator=Aufzug;
stairs=Treppe;fence=Zaun;tractor=Traktor;helicopter=Hubschrauber;motorbike=Motorrad;scooter=Roller;
taxi=Taxi;pizza-slice=Pizzastück;sandwich=Sandwich;salad=Salat;soup=Suppe;candy=Bonbon;lollipop=Lutscher;
glass=Glas;bottle=Flasche;fork=Gabel;knife=Messer;spoon=Löffel;tools-kitchen=Besteck;chef-hat=Kochmütze;
microwave=Mikrowelle;fridge=Kühlschrank;oven=Backofen;washing-machine=Waschmaschine;vacuum=Staubsauger;
shower=Dusche;bath=Badewanne;toilet=Toilette;baby=Baby;man=Mann;woman=Frau;child=Kind;
""".replace("\n", "").split(";") if "=" in ln)

# Zusätze am Ende eines Namens (arrow-left, user-plus, bell-off ...)
_ICON_MOD_DE = {"off": ", durchgestrichen", "slash": ", durchgestrichen", "plus": " mit Plus", "add": " mit Plus",
                "minus": " mit Minus", "remove": " mit Minus", "check": " mit Häkchen", "x": " mit Kreuz",
                "question": " mit Fragezeichen", "exclamation": " mit Ausrufezeichen", "alert": " mit Ausrufezeichen",
                "heart": " mit Herz", "star": " mit Stern", "lock": " mit Schloss", "search": " mit Lupe",
                "circle": " im Kreis", "square": " im Quadrat", "dashed": ", gestrichelt", "dotted": ", gepunktet"}
_ICON_IGNORE = {"2", "3", "alt", "fill", "filled", "outline", "rounded"}
_DIRS_DE = {"left": "nach links", "right": "nach rechts", "up": "nach oben", "down": "nach unten",
            "up-right": "nach rechts oben", "up-left": "nach links oben", "down-right": "nach rechts unten",
            "down-left": "nach links unten", "right-up": "nach rechts oben", "left-up": "nach links oben",
            "right-down": "nach rechts unten", "left-down": "nach links unten"}
_DIRECTIONAL = {"arrow", "arrows", "chevron", "chevrons", "caret", "triangle", "arrow-narrow", "arrow-big",
                "chevron-compact", "hand-point", "arrow-bar"}


def icon_name_de(name: str, variants: bool = True) -> Optional[str]:
    """Deutsche Bezeichnung eines Icon-Namens ("arrow-left" -> "Pfeil nach links", "bell-off" ->
    "Glocke, durchgestrichen") – nur, wenn alle Teile bekannt sind, sonst None. variants=False:
    Ziffern am Ende sind Teil der Bedeutung (Material: "timer_3" = 3 Sekunden) -> None."""
    parts = [p for p in name.lower().replace("_", "-").split("-") if p]
    while parts and parts[-1] in _ICON_IGNORE and (variants or not parts[-1].isdigit()):
        parts.pop()
    if not variants and parts and parts[-1].isdigit():
        return None
    for cut in range(len(parts), 0, -1):
        base = "-".join(parts[:cut])
        if base not in ICON_DE:
            continue
        rest = parts[cut:]
        de = ICON_DE[base]
        if not rest:
            return de
        d2 = "-".join(rest[:2])
        if base in _DIRECTIONAL and d2 in _DIRS_DE and len(rest) == 2:
            return f"{de} {_DIRS_DE[d2]}"
        if base in _DIRECTIONAL and rest[0] in _DIRS_DE:
            de += " " + _DIRS_DE[rest[0]]
            rest = rest[1:]
        mods = [m for m in rest if m not in _ICON_IGNORE]
        if all(m in _ICON_MOD_DE for m in mods) and len(mods) <= 2:
            return de + "".join(_ICON_MOD_DE[m] for m in mods)
        return None
    return None


def _icon_en(name: str) -> str:
    parts = [p for p in name.lower().replace("_", "-").split("-") if p]
    while len(parts) > 1 and parts[-1] in ("fill", "filled", "outline"):
        parts.pop()
    return " ".join(parts)


def _is_brand(set_name: str, name: str) -> bool:
    parts = set(name.lower().replace("_", "-").split("-"))
    return bool(parts & _BRAND_PARTS) or name.lower() in _BRAND_EXACT.get(set_name, set()) or name.startswith("brand-")


def _npm_tarball(pkg: str, version: str, what: str) -> bytes:
    url = f"https://registry.npmjs.org/{pkg}/-/{pkg.split('/')[-1]}-{version}.tgz"
    try:
        return fetch(url, what)
    except SourceUnavailable as e:
        if "HTTP 404" not in str(e):
            raise
    meta = json.loads(fetch(f"https://registry.npmjs.org/{pkg}/latest", what).decode())  # Version zurückgezogen
    return fetch(meta["dist"]["tarball"], what)


def read_icon_set(set_name: str, files: Dict[str, bytes], license_: str) -> List[Dict]:
    """Icons eines npm-Pakets (Dateien: Pfad im Archiv -> Inhalt): [{"set", "name", "style", "tags", "svg",
    "license"}]; Marken/Logos fallen weg, jedes SVG wird mit format_svg geprüft und formatiert."""
    out: List[Dict] = []
    meta: Dict[str, Dict] = {}
    if set_name == "lucide":
        tags = json.loads(files.get("package/tags.json", b"{}") or b"{}")
        items = [(p[len("package/icons/"):-4], "outline", p) for p in files
                 if p.startswith("package/icons/") and p.endswith(".svg")]
        meta = {k: {"tags": v} for k, v in tags.items()}
    elif set_name == "tabler":
        meta = json.loads(files.get("package/icons.json", b"{}") or b"{}")
        items = []
        for p in files:
            m = re.match(r"package/icons/(outline|filled)/([^/]+)\.svg$", p)
            if m:
                items.append((m.group(2), "outline" if m.group(1) == "outline" else "filled", p))
    elif set_name in ("bootstrap", "material"):
        # Beide zeichnen mit Flächen (fill), sehen aber ohne "-fill" im Namen wie Linien-Icons aus
        # ("house" Umriss, "house-fill" voll); der Stil in der Frage richtet sich nach dem Aussehen.
        top = "package/icons/" if set_name == "bootstrap" else "package/outlined/"
        items = [(p[len(top):-4], "filled" if p[len(top):-4].endswith("-fill") else "outline", p) for p in files
                 if p.startswith(top) and p.endswith(".svg") and "/" not in p[len(top):]]
    else:
        raise ValueError(f"unbekanntes Icon-Paket {set_name}")
    for name, style, path in sorted(items):
        info = meta.get(name, {})
        if _is_brand(set_name, name) or info.get("category") == "Brand":
            continue
        try:
            kw = {}
            if set_name == "material":
                kw = {"size": ("24", "24"), "fill": "currentColor"}
            svg = format_svg(files[path].decode("utf-8", "replace"), max_chars=4000, **kw)
        except ValueError:
            continue
        out.append({"set": set_name, "name": name, "style": style, "tags": [str(t) for t in (info.get("tags") or [])][:12],
                    "svg": svg, "license": license_})
    return out


_ICON_Q = {
    "de": ["Zeichne ein SVG-Icon: {de}", "Erstelle ein SVG-Icon „{de}“.", "Ich brauche ein SVG-Icon {stil_de}: {de}",
           "SVG-Symbol für „{de}“, bitte ({w}×{h}).", "Kannst du mir ein Icon „{de}“ als SVG machen?",
           "Icon als SVG-Code: {de}", "Mach mir ein einfaches {w}×{h}-SVG-Icon: {de}"],
    "en": ["Draw an SVG icon: {en}", "Create an SVG icon for “{en}”.", "I need an {stil_en} SVG icon: {en}",
           "SVG icon for “{en}”, please ({w}×{h}).", "Can you make me a “{en}” icon as SVG?", "Icon as SVG code: {en}",
           "Draw an SVG icon: {en} (keywords: {tags})", "Make a simple {w}×{h} SVG icon: {en}"],
}


def _icon_sentence(f: Dict, lang: str, rnd: random.Random, style: str) -> str:
    """Ein Satz zu viewBox und Farbe. style = Stil des Icon-Sets: "gefüllt" nennt die Antwort nur bei "filled",
    sonst widerspräche sie der Frage (Bootstrap und Material zeichnen auch ihre Linien-Icons mit Flächen)."""
    vb = f["viewBox"]
    if lang == "de":
        if f["outline"]:
            opts = [f"Ein Linien-Icon mit der viewBox `{vb}`: `stroke=\"currentColor\"` sorgt dafür, dass es die Textfarbe übernimmt.",
                    f"Das Icon besteht nur aus Linien (`fill=\"none\"`, `stroke=\"currentColor\"`) und nutzt die viewBox `{vb}`."]
        elif f["current"]:
            opts = [f"Die Flächen nutzen `fill=\"currentColor\"`, deshalb übernimmt das Icon die Textfarbe; die viewBox ist `{vb}`.",
                    f"Ein gefülltes Icon mit der viewBox `{vb}`; dank `currentColor` passt es sich der Textfarbe an."
                    if style == "filled" else
                    f"Dank `currentColor` passt sich das Icon der Textfarbe an; die viewBox ist `{vb}`."]
        else:
            opts = [f"Das Icon nutzt die viewBox `{vb}` und lässt sich über `width` und `height` beliebig skalieren."]
    else:
        if f["outline"]:
            opts = [f"An outline icon with the viewBox `{vb}`: `stroke=\"currentColor\"` makes it take on the text color.",
                    f"The icon is drawn with lines only (`fill=\"none\"`, `stroke=\"currentColor\"`) on the viewBox `{vb}`."]
        elif f["current"]:
            opts = [f"The shapes use `fill=\"currentColor\"`, so the icon takes on the text color; the viewBox is `{vb}`.",
                    f"A filled icon with the viewBox `{vb}`; thanks to `currentColor` it follows the text color."
                    if style == "filled" else
                    f"Thanks to `currentColor` the icon follows the text color; the viewBox is `{vb}`."]
        else:
            opts = [f"The icon uses the viewBox `{vb}` and scales freely via `width` and `height`."]
    return rnd.choice(opts)


def icon_conversations(icons: Sequence[Dict], seed: int = 0) -> List[Dict]:
    """Je Icon ein englisches Gespräch und, wenn der Name eine deutsche Bezeichnung hat, ein deutsches.
    Antwort: formatiertes SVG im ```svg-Block + ein Satz zu viewBox und Farbe. Die Sets wechseln sich
    in der Reihenfolge ab (je Set die deutschen zuerst), damit kleine Limits alle Sets und möglichst
    viele deutsche Gespräche enthalten."""
    rnd = random.Random(f"icons:{seed}")
    by_set: Dict[str, List[Dict]] = {}
    for ic in icons:
        f = svg_facts(ic["svg"])
        vb = f["viewBox"].split()
        w, h = (vb[2], vb[3]) if len(vb) == 4 else ("24", "24")
        if ic["set"] == "material":
            w = h = "24"
        stil_de = "im Linienstil" if f["outline"] or ic["style"] == "outline" else "mit gefüllten Flächen"
        stil_en = "outline" if f["outline"] or ic["style"] == "outline" else "filled"
        en = _icon_en(ic["name"])
        de = icon_name_de(ic["name"], variants=ic["set"] != "material")
        extra_tags = [t for t in ic.get("tags", []) if t.lower() not in en.split()][:3]
        for lang in (["en", "de"] if de else ["en"]):
            tpls = [t for t in _ICON_Q[lang] if "{tags}" not in t or extra_tags]
            q = rnd.choice(tpls).format(de=de, en=en, w=w, h=h, stil_de=stil_de, stil_en=stil_en,
                                        tags=", ".join(extra_tags))
            if lang == "en" and "an filled" in q:
                q = q.replace("an filled", "a filled")
            # "outline" kann auch aus Name oder Tags kommen ("check box outline blank"), dann nicht "gefüllt" antworten
            style = "outline" if re.search(r"(?i)outline|Linienstil", q) else ic["style"]
            a = f"```svg\n{ic['svg']}\n```\n\n{_icon_sentence(f, lang, rnd, style)}"
            by_set.setdefault(ic["set"], []).append(
                _conv([{"role": "user", "content": q}, {"role": "assistant", "content": a}], "icon_svg", lang))
    for k, lst in by_set.items():  # deutsche Gespräche zuerst: sie sind seltener und kommen so immer mit
        rnd.shuffle(lst)
        by_set[k] = [c for c in lst if c["lang"] == "de"] + [c for c in lst if c["lang"] != "de"]
    out: List[Dict] = []
    lists = [by_set[k] for k in sorted(by_set)]
    for i in range(max((len(x) for x in lists), default=0)):
        for lst in lists:
            if i < len(lst):
                out.append(lst[i])
    return out


def load_icon_svg(limit: int, seed: int = 0) -> Iterator[Dict]:
    """Icons aus npm-Paketen (lucide-static ISC, @tabler/icons MIT, bootstrap-icons MIT,
    @material-symbols/svg-400 Apache-2.0) mit Prompts aus eigenen DE/EN-Vorlagen (Name, Tags, Stil)."""
    icons: List[Dict] = []
    errors = []
    for set_name, pkg, ver, lic in NPM_ICON_SETS:
        try:
            files = {}
            for name, data in _tar_members(_npm_tarball(pkg, ver, "icon_svg")):
                if name.endswith((".svg", ".json")) and not name.startswith("package/dist/"):
                    files[name] = data
            got = read_icon_set(set_name, files, lic)
            _log("icon_svg", f"{pkg}@{ver}: {len(got)} Icons")
            icons += got
        except SourceUnavailable as e:
            errors.append(str(e))
            _log("icon_svg", f"{pkg} nicht erreichbar: {e}")
    if not icons:
        raise SourceUnavailable("icon_svg: kein Icon-Paket erreichbar: " + "; ".join(errors))
    yield from icon_conversations(icons, seed)[:limit]


# ============================================================================ SVG: aixonlab/svg-sft-v1
SVG_AIXON_REPO = "aixonlab/svg-sft-v1"
SVG_AIXON_EXCLUDE = {"sagoge", "svg-sophia"}  # Herkunft der SVGs ungeklärt bzw. durch eine Claude-Pipeline gelaufen
# Standardmäßig nur SVG Repo und Iconify: Clker/Openclipart haben oft verrauschte Titel als Prompt
# ("addgrey", "ftlines3d", "...'s clipart converted to vector") und meist zu lange, nachgezeichnete SVGs.
SVG_AIXON_SOURCES = ("svgrepo", "iconify")
# Iconify-Sets, die icon_svg schon direkt aus npm lädt (sonst doppelt)
SVG_AIXON_SKIP_SETS = {"tabler", "lucide", "lucide-lab", "bi", "material-symbols", "material-symbols-light"}
SVG_AIXON_LICENSES = {"MIT", "Apache-2.0", "ISC", "BSD-3-Clause", "BSD-2-Clause", "CC0-1.0", "Public-Domain",
                      "Unlicense", "CC-BY-4.0"}
_AIX_LEAD = ["Here's the SVG (viewBox `{vb}`):", "Here is the SVG:", "This SVG does it, on a `{vb}` viewBox:", ""]
_AIX_LEAD_ANIM = ["Here's the animated SVG (SMIL, viewBox `{vb}`):", "An animated SVG for that:"]


# Manche Vorlagen-Prompts verlangen, was das SVG nicht hat: "gradient-shaded" ohne Verlauf, "no fills" mit gefüllten
# Flächen, "solid" nur aus Linien
_AIX_GRADIENT = re.compile(r"(?i)(?<!no )(?<!without )(?<!without a )gradient")
_AIX_NOFILL = re.compile(r"(?i)\bno fills?\b")
_AIX_SOLID = re.compile(r"(?i)\b(?:solid|filled)\b")
_SVG_SHAPES = {"path", "rect", "circle", "ellipse", "polygon", "polyline", "text", "use"}
_SVG_HIDDEN = {"defs", "mask", "clipPath", "linearGradient", "radialGradient", "pattern", "marker", "symbol"}


def _svg_filled(svg: str) -> bool:
    """Ist eine sichtbare Form gefüllt? fill aus style="..." oder Attribut, sonst vom Elternelement (ohne Angabe
    schwarz); Inhalte von defs, mask, clipPath usw. zählen nicht."""
    def walk(el: ET.Element, fill: str) -> bool:
        tag = _split(el.tag)[1]
        if tag in _SVG_HIDDEN:
            return False
        m = re.search(r"(?:^|;)\s*fill\s*:\s*([^;!]+)", el.get("style", ""))
        fill = m.group(1) if m else el.get("fill", fill)
        if tag in _SVG_SHAPES and fill.strip().lower() not in ("none", "transparent"):
            return True
        return any(walk(c, fill) for c in el)

    return walk(ET.fromstring(svg), "black")


def _aixon_mismatch(q: str, svg: str, f: Dict) -> bool:
    """True, wenn die Frage eine Eigenschaft verlangt, die das (formatierte) SVG nicht hat."""
    if _AIX_GRADIENT.search(q) and not f["gradient"]:
        return True
    if _AIX_NOFILL.search(q):
        return _svg_filled(svg)
    return bool(_AIX_SOLID.search(q)) and not _svg_filled(svg)


def svg_aixon_conversation(row: Dict, rnd: random.Random, max_chars: int = 3000,
                           sources: Sequence[str] = SVG_AIXON_SOURCES) -> Optional[Dict]:
    """Eine Zeile aus svg-sft-v1 -> Gespräch, oder None (Quelle/Lizenz nicht erlaubt, SVG ungültig/zu lang oder
    passt nicht zur Frage, _aixon_mismatch)."""
    src, lic = str(row.get("source") or ""), str(row.get("license") or "")
    if src in SVG_AIXON_EXCLUDE or src not in sources or lic not in SVG_AIXON_LICENSES or "NC" in lic.upper().split("-"):
        return None
    if src == "iconify" and str(row.get("id") or "").split(":")[1:2] and str(row["id"]).split(":")[1] in SVG_AIXON_SKIP_SETS:
        return None
    msgs = row.get("messages") or []
    q = next((m.get("content") for m in msgs if m.get("role") == "user"), None)
    a = next((m.get("content") for m in msgs if m.get("role") == "assistant"), None)
    if not q or not a or len(a) > 3 * max_chars:
        return None
    try:
        svg = format_svg(a, max_chars=max_chars)
    except ValueError:
        return None
    f = svg_facts(svg)
    if _aixon_mismatch(q, svg, f):
        return None
    lead = rnd.choice(_AIX_LEAD_ANIM if f["animated"] else _AIX_LEAD).format(vb=f["viewBox"])
    if re.search(r"(?i)\bonly\b[^.]*\bsvg\b|\bsvg only\b|single svg|no (explanation|text|prose)", q):
        lead = ""  # die Frage verlangt nur das SVG
    ans = (lead + "\n\n" if lead else "") + f"```svg\n{svg}\n```"
    c = _conv([{"role": "user", "content": q.strip()}, {"role": "assistant", "content": ans}], "svg_sft_aixon", "en")
    if lic.startswith("CC-BY"):
        c["credit"] = {"license": lic, "author": str(row.get("author") or ""), "url": str(row.get("source_url") or ""),
                       "id": str(row.get("id") or "")}
    return c


def load_svg_aixon(limit: int, seed: int = 0, max_chars: int = 3000,
                   sources: Sequence[str] = SVG_AIXON_SOURCES) -> Iterator[Dict]:
    """aixonlab/svg-sft-v1 (Lizenz je Zeile; Prompts aus Vorlagen, laut Karte ohne LLM): ohne die Quellen
    sagoge und svg-sophia, standardmäßig nur SVG Repo und Iconify (ohne die Sets, die icon_svg schon
    hat), nur erlaubte Lizenzen (kein NC), SVG geprüft und formatiert, höchstens max_chars Zeichen
    (SVG-Pfade ergeben nur ~1,7 Zeichen je Token; bei 3.500 Zeichen waren 13 % länger als eine
    Trainingszeile von 2.049 Token). Liest train.jsonl als Strom."""
    rnd = random.Random(f"aix:{seed}")
    n = seen = 0
    keys = set()
    for line in stream_lines(_hf_url(SVG_AIXON_REPO, "data/train.jsonl"), "svg_sft_aixon"):
        seen += 1
        try:
            row = json.loads(line)
        except ValueError:
            continue
        c = svg_aixon_conversation(row, rnd, max_chars, sources)
        if c is None:
            continue
        msgs = clean_messages(c["messages"])
        if msgs is None:
            continue
        k = dedup_key(msgs)
        if k in keys:
            continue
        keys.add(k)
        yield c
        n += 1
        if n % 2000 == 0:
            _log("svg_sft_aixon", f"{n} Gespräche aus {seen} Zeilen")
        if n >= limit:
            return


# ============================================================================ Schutz der Bewertungsdaten
# HumanEval (Bewertung in kern.evals) und der MBPP-Testteil dürfen nicht im SFT landen. Gelesen werden sie
# nur, um passende Gespräche zu erkennen und zu verwerfen (MBPP hat einige Aufgaben doppelt in train und
# test; Code-Datensätze enthalten vereinzelt MBPP-Testaufgaben wörtlich).
HUMANEVAL_FILE = ("openai/openai_humaneval", "openai_humaneval/test-00000-of-00001.parquet")
MBPP_TEST_FILE = ("google-research-datasets/mbpp", "full/test-00000-of-00001.parquet")
_BTOK = re.compile(r"[a-z0-9_]+")
_MBPP_PREFIX = re.compile(r"^(?:write|create|implement)(?: a| an)?(?: python)? (?:function|program|class)"
                          r"(?: to| that| which| for)?\s+")
_BENCH_HINT = re.compile(r"(?i)def |function|funktion|python|assert")
_ASSERT_LINE = re.compile(r"assert\b[^\n]*")


class BenchmarkFilter:
    """Erkennt Gespräche mit Aufgaben aus HumanEval oder dem MBPP-Testteil (strenge Kriterien, damit
    allgemeiner Code wie eine Primzahlprüfung nicht anschlägt):

    * HumanEval: ein 10-Gramm (Wörter) aus dem Docstring der Aufgabe in der Nutzerfrage und der
      Funktionsname (entry_point) irgendwo im Gespräch;
    * MBPP-test: der Aufgabentext ohne die Floskel "Write a (python) function to" (mindestens 5 Wörter)
      zusammenhängend in der Nutzerfrage, oder eine Testzeile (assert ...) wörtlich im Gespräch."""

    N = 10

    def __init__(self, humaneval: Iterable[Dict] = (), mbpp_test: Iterable[Dict] = ()):
        self.doc: Dict[str, str] = {}
        self.entry: Dict[str, str] = {}
        self.cores: Dict[Tuple[str, ...], List[Tuple[Tuple[str, ...], str]]] = {}
        self.asserts: Dict[str, str] = {}
        for r in humaneval:
            tid, ep = str(r.get("task_id")), str(r.get("entry_point") or "")
            p = str(r.get("prompt") or "")
            doc = " ".join(re.findall(r'"""(.*?)"""', p, re.S) + re.findall(r"'''(.*?)'''", p, re.S))
            t = _BTOK.findall(doc.lower())
            for i in range(len(t) - self.N + 1):
                g = t[i:i + self.N]
                if sum(not w.isdigit() for w in g) >= 5:  # reine Zahlenfolgen aus Beispielen zählen nicht
                    self.doc[" ".join(g)] = tid
            if ep:
                self.entry[tid] = ep
        for r in mbpp_test:
            tid = f"MBPP-test/{r.get('task_id')}"
            core = tuple(_BTOK.findall(_MBPP_PREFIX.sub("", " ".join(str(r.get("text") or "").lower().split()))))
            if len(core) >= 5:
                self.cores.setdefault(core[:4], []).append((core, tid))
            for a in r.get("test_list") or []:
                a = re.sub(r"\s+", "", str(a))
                if len(a) >= 12:
                    self.asserts[a] = tid
        self.size = len(self.entry) + len({t for v in self.cores.values() for _, t in v} | set(self.asserts.values()))

    @classmethod
    def load(cls) -> "BenchmarkFilter":
        """Lädt HumanEval (164 Aufgaben) und den MBPP-Testteil (500) von Hugging Face (je eine kleine Datei)."""
        he = list(iter_rows(HUMANEVAL_FILE[0], HUMANEVAL_FILE[1], ["task_id", "prompt", "entry_point"]))
        mb = list(iter_rows(MBPP_TEST_FILE[0], MBPP_TEST_FILE[1], ["task_id", "text", "test_list"]))
        if len(he) < 100 or len(mb) < 300:
            raise SourceUnavailable(f"Bewertungsdaten unvollständig ({len(he)} HumanEval, {len(mb)} MBPP-test)")
        return cls(he, mb)

    def hit(self, messages: Sequence[Dict[str, str]]) -> Optional[str]:
        """Kennung der getroffenen Aufgabe ("HumanEval/12", "MBPP-test/440") oder None."""
        user = "\n".join(m["content"] for m in messages if m["role"] == "user")
        text = "\n".join(m["content"] for m in messages)
        if not _BENCH_HINT.search(text):
            return None
        if "assert" in text and self.asserts:
            for ln in _ASSERT_LINE.findall(text):
                tid = self.asserts.get(re.sub(r"\s+", "", ln))
                if tid:
                    return tid
        t = _BTOK.findall(user.lower())
        if self.doc:
            for i in range(len(t) - self.N + 1):
                tid = self.doc.get(" ".join(t[i:i + self.N]))
                if tid and re.search(r"\b" + re.escape(self.entry.get(tid, "\x00")) + r"\b", text):
                    return tid
        if self.cores:
            for i in range(len(t) - 3):
                for core, tid in self.cores.get(tuple(t[i:i + 4]), ()):
                    if tuple(t[i:i + len(core)]) == core:
                        return tid
        return None
