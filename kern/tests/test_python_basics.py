"""Tests für die kuratierten Python-Aufgaben (kern.python_basics).

Prüft:
- Umfang (mindestens 230 Aufgaben, Pflichtthemen vorhanden), 3-5 Frage-Varianten je Sprache,
  eindeutige IDs und keine doppelten Fragen,
- Antwortformat: Codeblock mit Sprachangabe, 1-3 Sätze Erklärung, Sprachmarker aufgelöst,
  Deutsch und Englisch unterscheiden sich, keine Aussagen des Modells über sich selbst,
- dass jede in einer Frage genannte Funktion wie len() oder zip() in der Antwort vorkommt,
- typische Fallen im Antwortcode (isdigit() vor int(), random für Passwörter, open() ohne encoding=),
- jeden ```python-Block: compile(), Syntax von Python 3.10 (ast feature_version, keine
  f-Strings nach PEP 701), keine APIs, die erst ab Python 3.11 existieren, pyflakes und
  (falls vorhanden) ruff mit pycodestyle-, pyflakes-, bugbear-, pep8-naming- und pyupgrade-Regeln,
- AUSFÜHRUNG jedes lauffähigen Blocks in einem Unterprozess mit Zeitlimit in einem eigenen
  Temp-Ordner, ohne Netzwerk (Socket-Verbindungen gesperrt). Eingaben kommen über stdin,
  HTTP-Aufrufe über eine Attrappe von urllib.request.urlopen, time.sleep kehrt auf Wunsch
  sofort zurück. Danach müssen stimmen: Exit-Code, leeres stderr (außer erlaubt), jeder
  Kommentar hinter print(...) exakt mit der Ausgabe genau dieses Aufrufs, ein abschließender
  Block "# Ausgabe:"/"# Output:" und Run.output exakt mit der Gesamtausgabe, enthaltene
  asserts und doctests; pytest-Blöcke laufen grün. Unbeabsichtigte Warnungen (Deprecation,
  Resource, fehlendes encoding= bei open()) landen auf stderr und lassen den Test scheitern,
- den fehlerhaften Code in den Fragen der Fehlersuche: er scheitert genau mit der genannten
  Ausnahme (bzw. liefert die genannte falsche Ausgabe), die Lösung läuft,
- "Was macht dieser Code?": die Ausgabe im ```text-Block ist die echte Ausgabe,
- "Fehlermeldung erklären": ein Beleg-Programm löst genau die in der Frage zitierte Meldung aus,
- ```bash-Blöcke mit bash -n und (falls vorhanden) shellcheck,
- das Gesprächsformat von python_conversations() (Sprachanteil, ~10 % Nachfragen, Determinismus).

Ausführen:  cd kern && python3 tests/test_python_basics.py   (Teilauswahl: ... test_python_basics.py run)
"""
import ast
import importlib.util
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import tokenize
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from kern import python_basics as pb  # noqa: E402

LANGS = ("de", "en")
_FENCE = re.compile(r"```([^\n`]*)\n(.*?)\n```", re.S)
TIMEOUT = 30
WORKERS = max(2, min(8, (os.cpu_count() or 2) + 2))
_CACHE = {}


def _tasks():
    if "tasks" not in _CACHE:
        _CACHE["tasks"] = pb.all_tasks()
    return _CACHE["tasks"]


def _answers():
    """Alle Antworten: (Aufgabe, Sprache, Teil, Text, Blöcke), Nachfragen eingeschlossen."""
    for t in _tasks():
        for lang in LANGS:
            yield t, lang, "antwort", t.answer(lang), [b for b in t.blocks(lang) if b.where == "antwort"]
            for i, f in enumerate(t.follow):
                yield t, lang, f"nachfrage{i}", f.answer(lang), list(f.blocks(lang))


def _all_blocks():
    """Alle geprüften Blöcke: (Aufgabe, Sprache, Teil, Block)."""
    for t in _tasks():
        for lang in LANGS:
            for b in t.blocks(lang):
                yield t, lang, b.where, b
            for i, f in enumerate(t.follow):
                for b in f.blocks(lang):
                    yield t, lang, f"nachfrage{i}", b


def _norm_q(q):
    return re.sub(r"\s+", " ", q.lower()).strip(" ?!.:,–-")


_ABBR = re.compile(r"\b(z\. ?B\.|d\. ?h\.|u\. ?a\.|bzw\.|usw\.|ggf\.|evtl\.|ca\.|Nr\.|inkl\.|e\.g\.|i\.e\.|etc\.|vs\.)")


def _sentences(prose):
    prose = re.sub(r"`[^`]*`", "X", prose)
    prose = _ABBR.sub("X", prose)
    prose = re.sub(r"\d+\.\d+", "X", prose)
    prose = re.sub(r"(?<!\S)\d{1,2}\.(?=\s+\w)", "X", prose)   # Ordinalzahlen wie "31. Januar"
    return len(re.findall(r"[.!?:](?=\s|$)", prose.strip()))


# ============================================================================ Umfang und Format
REQUIRED_IDS = {
    # Algorithmen und Klassiker
    "binary_search": ["def binary_search", "while low <= high"],
    "bubble_sort": ["def bubble_sort"],
    "merge_sort": ["def merge_sort"],
    "quick_sort": ["def quick_sort"],
    "bfs": ["deque", "def bfs"],
    "dfs": ["def dfs"],
    "is_prime": ["def is_prime"],
    "sieve": ["def sieve"],
    "fib_memo": ["lru_cache"],
    "gcd_lcm": ["math.gcd", "math.lcm"],
    "palindrome": ["[::-1]"],
    "anagram": ["sorted("],
    "fizzbuzz": ["FizzBuzz", "% 15"],
    "reverse_number": ["def reverse_number"],
    "word_count": ["Counter"],
    "dedupe_order": ["dict.fromkeys"],
    "transpose": ["zip(*"],
    "factorial": ["def factorial"],
    # Sprache und Standardbibliothek
    "mutable_default": ["None"],
    "args_kwargs": ["*args", "**kwargs"],
    "dataclass_basic": ["@dataclass"],
    "enum_basic": ["Enum"],
    "property_basic": ["@property"],
    "custom_exception": ["class ", "Error(Exception)"],
    "try_else_finally": ["else:", "finally:"],
    "pathlib_read_write": ["Path", "encoding=\"utf-8\""],
    "csv_read": ["csv.DictReader"],
    "json_dump_load": ["json.dump", "json.load"],
    "regex_findall": ["re.findall"],
    "zoneinfo": ["ZoneInfo"],
    "argparse_basic": ["argparse.ArgumentParser"],
    "logging_basic": ["logging.basicConfig"],
    "generator_yield": ["yield"],
    "decorator_basic": ["functools.wraps"],
    "contextmanager": ["@contextmanager"],
    "sorted_key": ["key="],
    "defaultdict": ["defaultdict"],
    "deque": ["deque"],
    "namedtuple": ["namedtuple"],
    "reduce": ["reduce"],
    "partial": ["partial"],
    "unittest_basic": ["unittest.TestCase"],
    "pytest_basic": ["def test_"],
    "urllib_json": ["urllib.request", "json"],
    "sqlite_basic": ["sqlite3.connect", "?"],
    "subprocess_run": ["subprocess.run"],
    "thread_pool": ["ThreadPoolExecutor"],
    "asyncio_gather": ["asyncio.gather"],
    "venv": ["python3 -m venv"],
    "fstring_format": [":,", ":.2f"],
    "password_generator": ["secrets"],
    "guess_number": ["random.randint", "input("],
    "todo_cli": ["input("],
    "calculator": ["input("],
    "temperature": ["def celsius_to_fahrenheit"],
    "dice_simulation": ["random"],
    "log_analysis": ["Counter"],
    "csv_stats": ["csv"],
    "file_renamer": ["rename"],
    "err_indexerror": ["IndexError"],
    "err_keyerror": ["KeyError"],
    "err_typeerror_concat": ["TypeError"],
    "err_attributeerror_none": ["AttributeError"],
    "err_indentationerror": ["IndentationError"],
    "err_modulenotfound": ["ModuleNotFoundError"],
    "err_recursionerror": ["RecursionError"],
}

REQUIRED_CATEGORIES = {
    "strings", "listen", "dicts", "sets", "comprehensions", "funktionen", "klassen", "fehlerbehandlung",
    "dateien", "csv_json", "regex", "datum", "cli", "typing", "generatoren", "dekoratoren", "sortieren",
    "collections", "itertools", "algorithmen", "tests", "netz_db", "nebenlaeufigkeit", "umgebung",
    "formatierung", "fehlermeldungen", "fehlersuche", "erklaeren", "programme", "grundlagen",
}


def test_umfang():
    tasks = _tasks()
    cats = pb.category_counts()
    kinds = pb.kind_counts()
    print(f"  {len(tasks)} Aufgaben, {sum(1 for t in tasks if t.follow)} mit Nachfrage "
          f"({sum(len(t.follow) for t in tasks)} Nachfragen)")
    print(f"  Arten: {kinds}")
    print(f"  Kategorien: {cats}")
    assert len(tasks) >= 230, len(tasks)
    assert REQUIRED_CATEGORIES <= set(cats), REQUIRED_CATEGORIES - set(cats)
    assert set(kinds) <= set(pb.KINDS), kinds
    assert kinds.get("fehlermeldung", 0) >= 10 and kinds.get("fehlersuche", 0) >= 12, kinds
    assert kinds.get("erklaeren", 0) >= 8 and kinds.get("programm", 0) >= 10, kinds
    ids = Counter(t.id for t in tasks)
    assert max(ids.values()) == 1, [i for i, n in ids.items() if n > 1]
    for t in tasks:
        assert re.fullmatch(r"[a-z0-9_]+", t.id), t.id
        assert 3 <= len(t.q_de) <= 5, (t.id, len(t.q_de))
        assert 3 <= len(t.q_en) <= 5, (t.id, len(t.q_en))
        assert all(q.strip() == q and len(q) >= 8 for q in t.q_de + t.q_en), t.id
    assert sum(1 for t in tasks if t.follow) >= 65


def test_pflichtaufgaben():
    by_id = {t.id: t for t in _tasks()}
    missing = [tid for tid in REQUIRED_IDS if tid not in by_id]
    assert not missing, missing
    for tid, needles in REQUIRED_IDS.items():
        for lang in LANGS:
            a = by_id[tid].answer(lang)
            for needle in needles:
                assert needle in a, (tid, lang, needle)


def test_keine_doppelten_fragen():
    seen = {}
    dups = []
    for t in _tasks():
        for q in t.q_de + t.q_en:
            k = _norm_q(q)
            if k in seen:
                dups.append((q[:80], seen[k], t.id))
            seen[k] = t.id
    assert not dups, dups[:10]
    print(f"  {len(seen)} verschiedene Fragen")


def test_antwortformat():
    for t, lang, part, a, blocks in _answers():
        where = (t.id, lang, part)
        assert not any(c in a for c in "«»§"), where
        assert "@CODE@" not in a, where
        fences = a.count("```")
        assert fences % 2 == 0, where
        found = [(m.group(1), m.group(2)) for m in _FENCE.finditer(a)]
        assert len(found) * 2 == fences, (where, "Block ohne Sprachangabe oder falsch geschlossen")
        assert all(tag in ("python", "bash", "text") for tag, _ in found), (where, [g for g, _ in found])
        for tag, code in found:
            assert code.strip(), where
            assert "\t" not in code, (where, "Tabulator im Code")
            assert all(ln == ln.rstrip() for ln in code.split("\n")), (where, "Leerzeichen am Zeilenende")
        if part == "antwort" or found:
            assert found, (where, "Antwort ohne Codeblock")
        # Blöcke im Text entsprechen den gespeicherten Blöcken (außer der Ausgabe bei "erklären")
        stored = [(b.tag, b.code) for b in blocks]
        if t.kind == "erklaeren" and part == "antwort":
            assert [g for g, _ in found] == ["text"], where
            assert found[0][1] == t.blocks(lang)[0].run.output, (where, "Ausgabe im Text != Run.output")
        else:
            assert found == stored, (where, "Blöcke im Text weichen ab")
        # Ursache vor dem Code: höchstens zwei Sätze
        head = a[:a.index("```")].strip()
        head_wo_labels = "\n".join(ln for ln in head.split("\n") if not re.fullmatch(r"`[^`]+`:", ln.strip()))
        if t.kind in ("fehlermeldung", "fehlersuche") and part == "antwort":
            assert head_wo_labels, (where, "Ursache fehlt vor dem Code")
        if head_wo_labels and t.kind != "erklaeren":
            assert _sentences(head_wo_labels) <= 3, (where, "zu lange Einleitung", head_wo_labels)
        # Erklärung nach dem letzten Block: 1-3 Sätze, nicht zu lang
        tail = a[a.rindex("```") + 3:].strip()
        if t.kind == "erklaeren" and part == "antwort":
            prose = a[:a.index("```")].strip()
            assert 1 <= _sentences(prose) <= 5 and len(prose) <= 900, (where, prose)
            continue
        if part == "antwort" or tail:
            assert tail, (where, "Erklärung fehlt")
            n = _sentences(tail)
            assert 1 <= n <= 3, (where, n, tail)
            assert 20 <= len(tail) <= 520, (where, len(tail), tail)


def test_sprachen_unterscheiden_sich():
    for t in _tasks():
        assert t.answer("de") != t.answer("en"), t.id
        de = _FENCE.sub("", t.answer("de"))
        en = _FENCE.sub("", t.answer("en"))
        assert de != en, t.id
        for f in t.follow:
            assert f.answer("de") != f.answer("en") and f.q_de != f.q_en, t.id


_SELF = re.compile(r"(?i)\b(aqua|ich bin (ein|eine) (ki|sprachmodell|assistent)|als (ki|sprachmodell)|"
                   r"i am an? (ai|language model|assistant)|as an ai|as a language model|claude|chatgpt)\b")


def test_keine_selbstaussagen():
    for t, lang, part, a, _ in _answers():
        assert not _SELF.search(a), (t.id, lang, part, _SELF.search(a).group(0))


_Q_CALL = re.compile(r"\b([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*)\(\)")


def test_fragen_passen_zur_antwort():
    """Nennt eine Frage eine Funktion wie len() oder zip(), muss die Antwort sie auch behandeln."""
    missing = []
    n = 0
    for t in _tasks():
        for lang in LANGS:
            pairs = [(q, t.answer(lang)) for q in t.questions(lang)]
            pairs += [(f.question(lang), f.answer(lang)) for f in t.follow]
            for q, answer in pairs:
                for m in _Q_CALL.finditer(_FENCE.sub(" ", q)):
                    n += 1
                    name = re.escape(m.group(1).split(".")[-1])
                    if not re.search(rf"(?<!\w){name}\b|__{name}__", answer):
                        missing.append((t.id, lang, m.group(0), q[:70]))
    assert not missing, missing[:10]
    print(f"  {n} in Fragen genannte Funktionen kommen in der Antwort vor")


def test_praktiken():
    """Typische Fallen im Antwortcode, die Ausführen mit normalen Eingaben nicht findet."""
    problems = []
    for t, lang, part, b in _all_blocks():
        if b.tag != "python" or b.where != "antwort":
            continue
        # isdigit() ist auch für "²" wahr, int("²") scheitert aber; isdecimal() passt genau zu int()
        if ".isdigit()" in b.code and re.search(r"\bint\(", b.code):
            problems.append((t.id, lang, part, "isdigit() als Prüfung vor int(), besser isdecimal()"))
        # Zufall für Passwörter, Tokens und Schlüssel kommt aus secrets, nicht aus random
        if re.search(r"(?i)\b(password|passwort|token)\w*\s*=.*\brandom\.", b.code):
            problems.append((t.id, lang, part, "random für Passwörter/Tokens, besser secrets"))
        # open() im Textmodus immer mit encoding= (der Test startet zusätzlich mit -X warn_default_encoding)
        for m in re.finditer(r"\bopen\(([^()]*)\)", b.code):
            args = m.group(1)
            if "encoding=" not in args and not re.search(r"['\"][rwax]?b\+?['\"]|['\"][rwax]\+?b['\"]", args):
                problems.append((t.id, lang, part, f"open() ohne encoding=: {m.group(0)}"))
    assert not problems, problems[:10]


def test_sprache_der_texte():
    try:
        from kern.sft_data import guess_lang
    except Exception as e:  # noqa: BLE001
        print(f"  übersprungen (kern.sft_data nicht importierbar: {e})")
        return
    bad = []
    error_text = re.compile(r"\b[A-Z]\w*(Error|Warning|Exception)\b(:[^?\n]*)?")   # zitierte Meldungen sind englisch
    for t in _tasks():
        for lang in LANGS:
            for q in t.questions(lang):
                g = guess_lang(error_text.sub(" ", _FENCE.sub(" ", q)), min_words=3)
                if g not in (lang, "unknown"):
                    bad.append((t.id, lang, q[:60], g))
            prose = re.sub(r"`[^`]*`", " ", _FENCE.sub(" ", t.answer(lang)))
            g = guess_lang(prose, min_words=3)
            if g not in (lang, "unknown"):
                bad.append((t.id, lang, "antwort", g))
            for f in t.follow:
                prose = re.sub(r"`[^`]*`", " ", _FENCE.sub(" ", f.answer(lang)))
                g = guess_lang(prose + " " + f.question(lang), min_words=3)
                if g not in (lang, "unknown"):
                    bad.append((t.id, lang, "nachfrage", g))
    assert not bad, bad[:10]


# ============================================================================ statische Prüfung
_NEWER = [  # erst ab Python 3.11/3.12 vorhanden
    r"\btomllib\b", r"\bStrEnum\b", r"\bTaskGroup\b", r"\bbatched\(", r"\bdatetime\.UTC\b",
    r"from datetime import [^\n]*\bUTC\b", r"\bSelf\b", r"\bExceptionGroup\b", r"\bexcept\*",
    r"\.walk\(", r"asyncio\.timeout\(", r"contextlib\.chdir", r"\bReadOnly\b", r"@override\b",
    r"getLevelNamesMapping", r"\bLiteralString\b", r"\bNotRequired\b", r"\bassert_never\b",
    r"\breveal_type\b", r"add_note\(", r"asyncio\.Runner",
]


def _pep701(code):
    """f-Strings, die erst ab Python 3.12 gültig sind (gleiche Anführungszeichen, Backslash
    oder Kommentar im Ausdruck)."""
    if not hasattr(tokenize, "FSTRING_START"):
        return []
    problems = []
    stack = []   # Anführungszeichen der offenen f-Strings
    depth = []   # Klammertiefe im Ausdrucksteil
    try:
        toks = list(tokenize.generate_tokens(io.StringIO(code).readline))
    except (tokenize.TokenError, SyntaxError):
        return []
    for tok in toks:
        if tok.type == tokenize.FSTRING_START:
            quote = tok.string.lstrip("rRfFbBuU")
            if stack and depth[-1] > 0 and quote[0] in {q[0] for q in stack}:
                problems.append((tok.start[0], "verschachtelter f-String mit gleichem Anführungszeichen"))
            stack.append(quote)
            depth.append(0)
        elif tok.type == tokenize.FSTRING_END:
            stack.pop()
            depth.pop()
        elif stack:
            if tok.type == tokenize.OP and tok.string == "{":
                depth[-1] += 1
            elif tok.type == tokenize.OP and tok.string == "}":
                depth[-1] -= 1
            elif depth[-1] > 0 and tok.type == tokenize.STRING:
                quote = tok.string.lstrip("rRbBuU")
                if quote[0] in {q[0] for q in stack}:
                    problems.append((tok.start[0], "gleiches Anführungszeichen im f-String-Ausdruck"))
                if "\\" in tok.string:
                    problems.append((tok.start[0], "Backslash im f-String-Ausdruck"))
            elif depth[-1] > 0 and tok.type == tokenize.COMMENT:
                problems.append((tok.start[0], "Kommentar im f-String-Ausdruck"))
    return problems


def test_kompilieren():
    n = 0
    errors = []
    for t, lang, part, b in _all_blocks():
        if b.tag != "python":
            continue
        n += 1
        where = (t.id, lang, part)
        expect_syntax = b.run.mode == "raises" and b.run.raises.split(":")[0] in ("SyntaxError", "IndentationError")
        try:
            compile(b.code, "<block>", "exec")
            ast.parse(b.code, feature_version=(3, 10))
        except SyntaxError as e:
            if expect_syntax:
                msg = f"{type(e).__name__}: {e.msg}"
                if not msg.startswith(b.run.raises):
                    errors.append((where, "falscher Syntaxfehler", msg, b.run.raises))
                continue
            errors.append((where, f"{type(e).__name__}: {e}"))
            continue
        if expect_syntax:
            errors.append((where, "erwarteter Syntaxfehler bleibt aus"))
            continue
        for line, msg in _pep701(b.code):
            errors.append((where, f"Zeile {line}: {msg} (erst ab Python 3.12)"))
        if b.where == "antwort":
            for pat in _NEWER:
                if re.search(pat, b.code):
                    errors.append((where, f"API erst ab Python 3.11/3.12: {pat}"))
    assert not errors, errors[:10]
    print(f"  {n} Python-Blöcke kompiliert (Syntax von Python 3.10)")


def test_pyflakes():
    try:
        from pyflakes import api as pf_api
        from pyflakes import reporter as pf_reporter
    except ImportError:
        print("  übersprungen (pyflakes nicht installiert)")
        return
    problems = []
    n = 0
    for t, lang, part, b in _all_blocks():
        if b.tag != "python" or part in ("frage", "beleg"):
            continue
        out, err = io.StringIO(), io.StringIO()
        pf_api.check(b.code, f"{t.id}/{lang}/{part}", pf_reporter.Reporter(out, err))
        n += 1
        if out.getvalue() or err.getvalue():
            problems.append((out.getvalue() + err.getvalue()).strip())
    assert not problems, problems[:10]
    print(f"  {n} Blöcke ohne pyflakes-Meldung")


RUFF_RULES = "E,W,F,B,N,UP,C4"
RUFF_IGNORE = "E501,B905"


def test_ruff():
    ruff = shutil.which("ruff") or (os.path.exists("/root/.local/bin/ruff") and "/root/.local/bin/ruff")
    if not ruff:
        print("  übersprungen (ruff nicht gefunden)")
        return
    with tempfile.TemporaryDirectory() as tmp:
        names = {}
        for i, (t, lang, part, b) in enumerate(_all_blocks()):
            if b.tag != "python" or part in ("frage", "beleg"):
                continue
            name = f"b{i:05d}.py"
            names[name] = (t.id, lang, part)
            with open(os.path.join(tmp, name), "w", encoding="utf-8") as f:
                f.write(b.code + "\n")
        r = subprocess.run([ruff, "check", "--no-cache", "--isolated", "--target-version", "py310",
                            "--line-length", "100", "--select", RUFF_RULES, "--ignore", RUFF_IGNORE,
                            "--output-format", "concise", "."], cwd=tmp, capture_output=True, text=True,
                           timeout=120)
        lines = [ln for ln in r.stdout.splitlines() if re.match(r"b\d{5}\.py:", ln)]
        problems = [(names[ln.split(":")[0]], ln.split(":", 1)[1]) for ln in lines]
        assert not problems, problems[:15]
        # Zeilenlänge: höchstens 100 Zeichen
        long = [(names[n], i + 1) for n in names
                for i, ln in enumerate(open(os.path.join(tmp, n), encoding="utf-8")) if len(ln.rstrip("\n")) > 100]
        assert not long, long[:10]
    print(f"  {len(names)} Blöcke ohne ruff-Meldung ({RUFF_RULES})")


def test_bash_bloecke():
    bash = shutil.which("bash")
    assert bash, "bash nicht gefunden"
    shellcheck = shutil.which("shellcheck")
    for cand in ("/tmp/claude-0/s/766768518341/scratchpad/bin/shellcheck",):
        if not shellcheck and os.path.exists(cand):
            shellcheck = cand
    n = 0
    errors = []
    for t, lang, part, b in _all_blocks():
        if b.tag != "bash":
            continue
        n += 1
        p = subprocess.run([bash, "-n"], input=b.code, text=True, capture_output=True, timeout=30)
        if p.returncode != 0:
            errors.append((t.id, lang, part, p.stderr.strip()))
        if shellcheck:
            p = subprocess.run([shellcheck, "-s", "bash", "-e", "SC2164,SC1091", "-"],
                               input="#!/bin/bash\n" + b.code + "\n", text=True, capture_output=True, timeout=30)
            if p.returncode != 0:
                errors.append((t.id, lang, part, p.stdout.strip()[:400]))
    assert not errors, errors[:5]
    assert n >= 3, n
    print(f"  {n} bash-Blöcke geprüft" + (" (mit shellcheck)" if shellcheck else ""))


# ============================================================================ Ausführung
_RUNNER = r'''
import builtins, io, json, os, runpy, socket, sys, warnings

target, rec_path, mocks, data_path = sys.argv[1], sys.argv[2], sys.argv[3].split(","), sys.argv[4]
sys.argv = [os.path.basename(target)] + sys.argv[5:]
sys.path.insert(0, os.path.dirname(target))
warnings.simplefilter("default")

_show = warnings.showwarning


def _showwarning(message, category, filename, lineno, file=None, line=None):
    # subprocess.run(..., text=True) ohne encoding= ist üblich und wird nicht beanstandet
    if category is EncodingWarning:
        f = sys._getframe(1)
        while f is not None:
            if f.f_code.co_filename.endswith("subprocess.py"):
                return
            f = f.f_back
    _show(message, category, filename, lineno, file, line)


warnings.showwarning = _showwarning
_records = []
_print = builtins.print


def _recording_print(*args, sep=" ", end="\n", file=None, flush=False):
    if file is None or file is sys.stdout:
        frame = sys._getframe(1)
        if frame.f_code.co_filename == target:
            buf = io.StringIO()
            _print(*args, sep=sep, end=end, file=buf)
            _records.append((frame.f_lineno, buf.getvalue()))
    _print(*args, sep=sep, end=end, file=file, flush=flush)


builtins.print = _recording_print


def _no_network(*args, **kwargs):
    raise OSError("Netzwerk ist im Test gesperrt")


socket.socket.connect = _no_network
socket.socket.connect_ex = _no_network
socket.create_connection = _no_network

if "sleep" in mocks:
    import time
    time.sleep = lambda seconds: None

if "http" in mocks:
    import email.message
    import urllib.request

    with open(data_path, "rb") as fh:
        _payload = fh.read()

    class _Response(io.BytesIO):
        status = 200
        reason = "OK"

        def __init__(self, url):
            super().__init__(_payload)
            self.url = url
            self.headers = email.message.Message()
            self.headers["Content-Type"] = "application/json; charset=utf-8"

        def getcode(self):
            return self.status

        def geturl(self):
            return self.url

        def info(self):
            return self.headers

    def _urlopen(url, data=None, timeout=None, **kwargs):
        full = getattr(url, "full_url", url)
        if not str(full).startswith(("http://", "https://")):
            raise ValueError(f"unerwartete URL: {full!r}")
        return _Response(full)

    urllib.request.urlopen = _urlopen


def _save():
    with open(rec_path, "w", encoding="utf-8") as fh:
        json.dump(_records, fh)


import atexit  # noqa: E402

atexit.register(_save)
runpy.run_path(target, run_name="__main__")
'''

_DOCTEST = r'''
import doctest, importlib.util, sys
spec = importlib.util.spec_from_file_location("snippet", sys.argv[1])
module = importlib.util.module_from_spec(spec)
sys.modules["snippet"] = module
spec.loader.exec_module(module)
result = doctest.testmod(module)
print(f"doctest: {result.attempted} Beispiele, {result.failed} Fehler")
sys.exit(1 if result.failed or not result.attempted else 0)
'''


def _env(tmp):
    env = {k: v for k, v in os.environ.items() if k in ("PATH", "LANG", "LC_ALL", "SYSTEMROOT", "TZ")}
    env.update(HOME=tmp, PYTHONIOENCODING="utf-8", PYTHONDONTWRITEBYTECODE="1", LC_ALL="C.UTF-8",
               COLUMNS="100", NO_PROXY="*", PYTHONUTF8="1")
    return env


def _expected_from_comments(code):
    """(inline, block): inline = {Zeile: erwartete Ausgabe} für "print(...)  # ...",
    block = erwartete Gesamtausgabe aus einem abschließenden "# Ausgabe:"-Block oder None."""
    lines = code.split("\n")
    inline = {}
    block = None
    toks = list(tokenize.generate_tokens(io.StringIO(code + "\n").readline))
    for tok in toks:
        if tok.type != tokenize.COMMENT:
            continue
        row, col = tok.start
        src = lines[row - 1]
        before = src[:col]
        if before.strip() == "":
            if tok.string.strip() in ("# Ausgabe:", "# Output:") and block is None:
                rest = lines[row:]
                assert all(ln.startswith("#") for ln in rest), ("Nach '# Ausgabe:' nur noch Kommentarzeilen", rest)
                block = "\n".join(ln[2:] if ln.startswith("# ") else ln[1:] for ln in rest)
            continue
        if before.lstrip().startswith("print("):
            text = tok.string[1:]
            text = text[1:] if text.startswith(" ") else text
            text = re.sub(r"^(Ausgabe|Output): ", "", text)
            inline[row] = text
    return inline, block


def _strip_lines(s):
    return "\n".join(ln.rstrip() for ln in s.rstrip("\n").split("\n")).strip("\n")


def _run_python(target, run, tmp):
    rec = os.path.join(tmp, ".records.json")
    data = os.path.join(tmp, ".data.json")
    with open(data, "w", encoding="utf-8") as f:
        f.write(run.data)
    runner = os.path.join(tmp, ".kern_runner.py")
    with open(runner, "w", encoding="utf-8") as f:
        f.write(_RUNNER)
    cmd = [sys.executable, "-X", "warn_default_encoding", runner, target, rec, ",".join(run.mock), data, *run.args]
    p = subprocess.run(cmd, cwd=tmp, input=run.stdin, capture_output=True, text=True, timeout=TIMEOUT,
                       env=_env(tmp), encoding="utf-8")
    records = []
    if os.path.exists(rec):
        with open(rec, encoding="utf-8") as f:
            records = json.load(f)
    return p, records


def _check_block(job):
    """Führt einen Block aus und gibt eine Liste von Fehlern zurück."""
    t, lang, part, b, siblings = job
    where = f"{t.id}/{lang}/{part}"
    errors = []
    with tempfile.TemporaryDirectory(prefix="pyb_") as tmp:
        for name, content in b.run.files:
            path = os.path.join(tmp, name)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                f.write(content)
        for s in siblings:
            if s.name and s.tag == "python":
                with open(os.path.join(tmp, s.name), "w", encoding="utf-8") as f:
                    f.write(s.code + "\n")
        name = b.name or ("test_snippet.py" if b.run.mode == "pytest" else "snippet.py")
        target = os.path.join(tmp, name)
        with open(target, "w", encoding="utf-8") as f:
            f.write(b.code + "\n")
        try:
            if b.run.mode == "pytest":
                if importlib.util.find_spec("pytest") is None:
                    return []   # ohne pytest nur kompiliert (test_kompilieren)
                p = subprocess.run([sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", name],
                                   cwd=tmp, capture_output=True, text=True, timeout=TIMEOUT * 2, env=_env(tmp))
                if p.returncode != 0 or " passed" not in p.stdout or "failed" in p.stdout:
                    errors.append((where, "pytest", p.stdout[-800:], p.stderr[-400:]))
                return errors
            p, records = _run_python(target, b.run, tmp)
        except subprocess.TimeoutExpired:
            return [(where, f"Zeitlimit {TIMEOUT}s überschritten")]
        out, err = p.stdout, p.stderr
        if b.run.mode == "raises":
            last = err.strip().split("\n")[-1] if err.strip() else ""
            expected = b.run.raises
            if sys.version_info < (3, 11):   # ältere Versionen formulieren manche Meldungen anders
                expected = expected.split(":")[0]
            if p.returncode == 0 or not last.startswith(expected):
                errors.append((where, "erwartete Ausnahme", b.run.raises, "bekommen", last or f"rc={p.returncode}"))
            return errors
        if p.returncode != b.run.exit:
            errors.append((where, f"Exit-Code {p.returncode} statt {b.run.exit}", err[-1200:]))
            return errors
        if b.run.stderr is False and err.strip():
            errors.append((where, "Ausgabe auf stderr", err[-800:]))
        elif isinstance(b.run.stderr, str) and b.run.stderr not in err:
            errors.append((where, "stderr enthält nicht", b.run.stderr, err[-400:]))
        inline, block = _expected_from_comments(b.code)
        by_line = {}
        for line, text in records:
            by_line.setdefault(line, []).append(text)
        for line, expected in inline.items():
            got = by_line.get(line, [])
            if len(got) != 1:
                errors.append((where, f"Zeile {line}: print lief {len(got)}-mal (erwartet genau einmal)", expected))
            elif got[0].rstrip("\n").rstrip() != expected.rstrip():
                errors.append((where, f"Zeile {line}: Kommentar", expected, "Ausgabe", got[0].rstrip("\n")))
        for expected_all in (block, b.run.output):
            if expected_all is not None and _strip_lines(out) != _strip_lines(expected_all):
                errors.append((where, "Gesamtausgabe", expected_all[:400], "bekommen", out[:400]))
        for needle in b.run.expect:
            if needle not in out:
                errors.append((where, "fehlt in der Ausgabe", needle, out[-400:]))
        for exp in inline.values():   # Mengen aus Zeichenketten haben keine feste Reihenfolge
            if re.fullmatch(r"\{'[^':]*'(, '[^':]*')+\}", exp.strip()):
                errors.append((where, "Ausgabe einer Menge von Strings ist nicht deterministisch", exp))
        if ">>>" in b.code:
            p = subprocess.run([sys.executable, "-c", _DOCTEST, target], cwd=tmp, capture_output=True, text=True,
                               timeout=TIMEOUT, env=_env(tmp))
            if p.returncode != 0:
                errors.append((where, "doctest", p.stdout[-800:], p.stderr[-400:]))
    return errors


def _jobs():
    jobs = []
    for t in _tasks():
        for lang in LANGS:
            main = [b for b in t.blocks(lang)]
            for b in main:
                if b.tag == "python" and b.run.mode in ("run", "pytest", "raises"):
                    if b.run.mode == "raises" and b.run.raises.split(":")[0] in ("SyntaxError", "IndentationError"):
                        continue
                    jobs.append((t, lang, b.where, b, main))
            for i, f in enumerate(t.follow):
                for b in f.blocks(lang):
                    if b.tag == "python" and b.run.mode in ("run", "pytest", "raises"):
                        jobs.append((t, lang, f"nachfrage{i}", b, list(f.blocks(lang)) + main))
    return jobs


def test_ausfuehren():
    jobs = _jobs()
    with ThreadPoolExecutor(WORKERS) as ex:
        results = list(ex.map(_check_block, jobs))
    errors = [e for r in results for e in r]
    modes = Counter(b.run.mode for _, _, _, b, _ in jobs)
    compiled_only = [(t.id, b.run.why) for t, lang, part, b in _all_blocks()
                     if b.tag == "python" and b.run.mode == "compile" and lang == "de"]
    for e in errors[:12]:
        print("   ", repr(e)[:1500])
    assert not errors, f"{len(errors)} Fehler"
    assert all(why for _, why in compiled_only), [tid for tid, why in compiled_only if not why]
    n_out = sum(1 for _, _, _, b, _ in jobs if b.run.output is not None or "# Ausgabe:" in b.code
                or "# Output:" in b.code or re.search(r"print\(.*\)  # ", b.code))
    print(f"  {len(jobs)} Blöcke ausgeführt {dict(modes)}, {n_out} davon mit geprüfter Ausgabe; "
          f"nur kompiliert: {len(compiled_only)} {compiled_only}")


_SHOWS_OUTPUT = re.compile(r"(?m)print\(.*\)  # |^# (Ausgabe|Output):")


def _written(blocks, name):
    """Inhalt der Datei name, nachdem die Python-Blöcke einer Antwort gelaufen sind (None: keiner legt sie an)."""
    with tempfile.TemporaryDirectory(prefix="pyb_") as tmp:
        for b in blocks:
            if b.tag != "python" or b.run.mode != "run":
                continue
            target = os.path.join(tmp, "snippet.py")
            with open(target, "w", encoding="utf-8") as f:
                f.write(b.code + "\n")
            _run_python(target, b.run, tmp)
        path = os.path.join(tmp, name)
        if not os.path.exists(path):
            return None
        with open(path, encoding="utf-8") as f:
            return f.read().strip("\n")


def test_gelesene_dateien_sind_bekannt():
    """Nennt eine Antwort, was ein Programm aus einer Datei ausgibt, steht im Gespräch, was darin ist: als
    ```text-Block derselben Antwort, oder (Nachfrage) die erste Antwort hat die Datei genau so geschrieben."""
    problems = []
    n = 0
    for t in _tasks():
        for lang in LANGS:
            main = [b for b in t.blocks(lang) if b.where == "antwort"]
            parts = [("antwort", main)] + [(f"nachfrage{i}", list(f.blocks(lang))) for i, f in enumerate(t.follow)]
            for part, blocks in parts:
                texts = [b.code for b in blocks if b.tag == "text"]
                for b in blocks:
                    if b.tag != "python" or not _SHOWS_OUTPUT.search(b.code):
                        continue
                    for name, content in b.run.files:
                        n += 1
                        content = content.lstrip("\ufeff").strip("\n")
                        if "/" in name:   # Datei in einem Ordner: die gezeigte Dateiliste nennt sie
                            ok = any(name.rsplit("/", 1)[1] in x.split("\n") for x in texts)
                        else:
                            ok = content in texts
                        if not ok and part != "antwort":
                            ok = _written(main, name) == content
                        if not ok:
                            problems.append((t.id, lang, part, name))
    assert not problems, problems[:12]
    assert n >= 20, n
    print(f"  {n} gelesene Dateien sind im Gespräch bekannt")


def test_fehlersuche_zeigt_den_fehler():
    """Der Code in der Frage scheitert wirklich so, wie die Frage es beschreibt."""
    n = 0
    for t in _tasks():
        if t.kind != "fehlersuche":
            continue
        for lang in LANGS:
            q = [b for b in t.blocks(lang) if b.where == "frage"]
            assert len(q) == 1, (t.id, lang)
            b = q[0]
            assert b.run.mode == "raises" or b.run.output is not None or b.run.expect, (t.id, "Fehler nicht belegt")
            for question in t.questions(lang):
                assert "```python\n" + b.code + "\n```" in question, (t.id, lang, "Code fehlt in der Frage")
            answer_code = [x.code for x in t.blocks(lang) if x.where == "antwort"]
            assert b.code not in answer_code, (t.id, "Lösung identisch mit dem Fehlercode")
            n += 1
    print(f"  {n} Fehlersuche-Fragen (der Fehler selbst wird in test_ausfuehren belegt)")


def test_fehlermeldungen_sind_echt():
    """Bei "Fehlermeldung erklären" löst ein Beleg-Programm genau die zitierte Meldung aus."""
    n = 0
    for t in _tasks():
        if t.kind != "fehlermeldung":
            continue
        for lang in LANGS:
            proofs = [b for b in t.blocks(lang) if b.where == "beleg"]
            assert len(proofs) == 1, (t.id, lang, "Beleg fehlt")
            msg = proofs[0].run.raises
            assert msg and any(msg in q for q in t.questions(lang)), (t.id, lang, "Meldung nicht in der Frage", msg)
            assert msg.split(":")[0] in t.answer(lang), (t.id, lang, "Fehlertyp fehlt in der Antwort")
            n += 1
    print(f"  {n} zitierte Fehlermeldungen (Ausführung in test_ausfuehren bzw. test_kompilieren)")


# ============================================================================ Gespräche
def test_gespraeche():
    convs = pb.python_conversations(500)
    assert len(convs) == 500
    by_lang = Counter(c["lang"] for c in convs)
    assert by_lang == {"de": 275, "en": 225}, by_lang
    allowed = {t.answer(lang) for t in _tasks() for lang in LANGS}
    allowed_follow = {f.answer(lang) for t in _tasks() for f in t.follow for lang in LANGS}
    try:
        from kern.sft_data import clean_messages
    except Exception:  # noqa: BLE001
        clean_messages = None
    follow = 0
    for c in convs:
        assert set(c) == {"messages", "source", "lang"}, c.keys()
        assert c["source"] == pb.SOURCE == "python_basics"
        msgs = c["messages"]
        assert len(msgs) in (2, 4), len(msgs)
        follow += len(msgs) == 4
        for i, m in enumerate(msgs):
            assert set(m) == {"role", "content"}, m.keys()
            assert m["role"] == ("user" if i % 2 == 0 else "assistant"), (i, m["role"])
            assert isinstance(m["content"], str) and m["content"].strip(), m
        assert msgs[1]["content"] in allowed, msgs[1]["content"][:80]
        if len(msgs) == 4:
            assert msgs[3]["content"] in allowed_follow, msgs[3]["content"][:80]
        if clean_messages is not None:
            assert clean_messages(msgs) == msgs, "clean_messages verändert das Gespräch"
    assert 25 <= follow <= 80, follow
    assert len({c["messages"][0]["content"] for c in convs}) > 300
    assert pb.python_conversations(50, seed=3) == pb.python_conversations(50, seed=3)
    assert pb.python_conversations(50, seed=3) != pb.python_conversations(50, seed=4)
    assert Counter(c["lang"] for c in pb.python_conversations(20, de_share=1.0)) == {"de": 20}
    assert pb.python_conversations(0) == []
    print(f"  500 Gespräche, {follow} mit Nachfrage")


if __name__ == "__main__":
    import time
    names = [k for k in globals() if k.startswith("test_") and callable(globals()[k])]
    if len(sys.argv) > 1:
        names = [n for n in names if any(a in n for a in sys.argv[1:])]
    failed = 0
    for name in names:
        t0 = time.time()
        try:
            globals()[name]()
            print(f"ok      {name} ({time.time() - t0:.1f}s)", flush=True)
        except Exception as e:  # noqa: BLE001
            failed += 1
            import traceback
            traceback.print_exc()
            print(f"FEHLER  {name}: {e!r}"[:3000], flush=True)
    print("alle Tests bestanden" if not failed else f"{failed} Test(s) fehlgeschlagen")
    sys.exit(1 if failed else 0)
