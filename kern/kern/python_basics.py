"""Kuratierte Python-Aufgaben (Deutsch + Englisch) für das Chat-Training.

Aufbau wie in kern.shell_basics: zu jeder Aufgabe gibt es genau eine fachlich richtige
Standardlösung und mehrere natürliche Frage-Varianten. Die Spanne reicht von Grundlagen
(Zeichenketten, Listen, Dicts) über Klassen, Dateien, Regex und datetime bis zu kleinen
Programmen, Algorithmen, Tests, sqlite3, asyncio, Fehlermeldungen und Fehlersuche.

Aufbau einer Aufgabe:
- 3-5 deutsche und 3-5 englische Fragen (auch locker oder klein geschrieben),
- Code im ```python-Block (bei venv/pip im ```bash-Block), danach 1-3 Sätze Erklärung,
- bei Fehlermeldungen und Fehlersuche zuerst kurz die Ursache, dann der korrigierte Code,
- bei "Was macht dieser Code?" die Erklärung und danach die echte Ausgabe im ```text-Block,
- optional Nachfragen mit eigener, ebenfalls geprüfter Antwort (auch nachträglich per _nachfrage()).

Bei der Fehlersuche steht der fehlerhafte Code in der Frage; der Test belegt, dass er genau so
scheitert, wie die Frage es beschreibt. Bei "Fehlermeldung erklären" löst ein verstecktes
Beleg-Programm (where="beleg", nicht im Gespräch) genau die zitierte Meldung aus.

Sprachabhängige Teile im Code (Texte, Kommentare, Beispieldaten) stehen als «deutsch§englisch»;
_lang() wählt beim Erzeugen die passende Seite. Bezeichner sind in beiden Sprachen englisch.

Zu jedem Codeblock speichert die Aufgabe, wie der Test ihn prüft (Run): ausführen mit
Eingaben, Argumenten, vorbereiteten Dateien oder Attrappen (HTTP, time.sleep), mit pytest
laufen lassen, eine erwartete Ausnahme prüfen oder nur kompilieren. Kommentare hinter
print(...) und ein abschließender Block "# Ausgabe:"/"# Output:" sind die erwartete Ausgabe;
der Test vergleicht sie exakt (tests/test_python_basics.py).

Öffentliche Funktionen:
  all_tasks()                          -> alle Aufgaben (Task-Objekte)
  python_conversations(n, seed, ...)   -> Chat-Gespräche im Format von kern.smalltalk
"""
from __future__ import annotations

import random
import re
import textwrap
from collections import Counter
from dataclasses import dataclass, field, replace
from typing import Dict, List, Optional, Sequence, Tuple, Union

SOURCE = "python_basics"
FOLLOW_SHARE = 0.10    # Anteil der Gespräche mit einer Nachfrage als zweitem Nutzerzug
KINDS = ("code", "programm", "befehl", "fehlermeldung", "fehlersuche", "erklaeren")

_MARK = re.compile(r"«([^«»§]*)§([^«»§]*)»")


def _lang(text: str, lang: str) -> str:
    """Ersetzt «deutsch§englisch» durch die Seite der gewünschten Sprache."""
    return _MARK.sub(lambda m: m.group(1 if lang == "de" else 2), text)


def _code(text: str) -> str:
    return textwrap.dedent(text).strip("\n")


# ---------------------------------------------------------------------------- Datenklassen
@dataclass(frozen=True)
class Run:
    """Wie der Test einen Codeblock prüft. Gehört nicht zum Gespräch.

    mode:   "run" (ausführen), "pytest" (mit pytest ausführen), "raises" (muss mit der Ausnahme
            `raises` enden, bei SyntaxError/IndentationError schon beim Kompilieren),
            "compile" (nur kompilieren, Grund in `why`), "bash" (Syntaxprüfung), "text" (keine)
    stdin, args, files, data: Eingaben, Kommandozeilen-Argumente, vorher angelegte Dateien
            (Name, Inhalt) und die Antwort der HTTP-Attrappe; alles darf «de§en» enthalten
    mock:   "" oder Liste aus "http" (urllib.request.urlopen liefert `data`) und "sleep"
            (time.sleep kehrt sofort zurück)
    output: erwartete Gesamtausgabe auf stdout (sonst nur die Kommentare im Code)
    expect: Textstücke, die in stdout vorkommen müssen (z. B. bei Programmen mit input())
    stderr: False = stderr muss leer sein, True = beliebig, Text = muss darin vorkommen
    """
    mode: str = "run"
    stdin: str = ""
    args: Tuple[str, ...] = ()
    files: Tuple[Tuple[str, str], ...] = ()
    mock: Tuple[str, ...] = ()
    data: str = ""
    raises: str = ""
    output: Optional[str] = None
    expect: Tuple[str, ...] = ()
    stderr: Union[bool, str] = False
    exit: int = 0
    why: str = ""

    def localized(self, lang: str) -> "Run":
        return replace(
            self,
            stdin=_lang(self.stdin, lang),
            args=tuple(_lang(a, lang) for a in self.args),
            files=tuple((_lang(n, lang), _lang(c, lang)) for n, c in self.files),
            data=_lang(self.data, lang),
            raises=_lang(self.raises, lang),
            output=None if self.output is None else _lang(self.output, lang),
            expect=tuple(_lang(e, lang) for e in self.expect),
            stderr=_lang(self.stderr, lang) if isinstance(self.stderr, str) else self.stderr,
        )


@dataclass(frozen=True)
class Block:
    """Ein Codeblock eines Gesprächs in einer Sprache (Code bereits aufgelöst)."""
    tag: str              # "python", "bash" oder "text"
    code: str
    name: str = ""        # Dateiname, falls der Test die Datei vor dem Ausführen anlegt
    run: Run = field(default_factory=Run)
    where: str = "antwort"   # "antwort", "frage" oder "beleg" (nur für den Test, nicht im Gespräch)


@dataclass(frozen=True)
class _Spec:
    """Codeblock vor dem Auflösen der Sprachmarker."""
    tag: str
    code: str
    name: str = ""
    label: Tuple[str, str] = ("", "")
    run: Run = field(default_factory=Run)

    def block(self, lang: str, where: str = "antwort") -> Block:
        return Block(self.tag, _lang(self.code, lang), _lang(self.name, lang), self.run.localized(lang), where)


@dataclass(frozen=True)
class FollowUp:
    """Nachfrage zu einer Aufgabe ("Und mit Typangaben?") mit fertiger Antwort je Sprache."""
    q_de: str
    q_en: str
    a_de: str
    a_en: str
    blocks_de: Tuple[Block, ...] = ()
    blocks_en: Tuple[Block, ...] = ()

    def question(self, lang: str) -> str:
        return self.q_de if lang == "de" else self.q_en

    def answer(self, lang: str) -> str:
        return self.a_de if lang == "de" else self.a_en

    def blocks(self, lang: str) -> Tuple[Block, ...]:
        return self.blocks_de if lang == "de" else self.blocks_en


@dataclass(frozen=True)
class Task:
    """Eine Python-Aufgabe: Frage-Varianten und je eine korrekte Antwort pro Sprache.

    blocks_de/blocks_en enthalten alle Codeblöcke mit Prüfvorschrift, auch den Code aus der
    Frage (where="frage") bei Fehlersuche und "Was macht dieser Code?"."""
    id: str
    kind: str
    category: str
    q_de: Tuple[str, ...]
    q_en: Tuple[str, ...]
    a_de: str
    a_en: str
    follow: Tuple[FollowUp, ...] = ()
    blocks_de: Tuple[Block, ...] = ()
    blocks_en: Tuple[Block, ...] = ()

    def questions(self, lang: str) -> Tuple[str, ...]:
        return self.q_de if lang == "de" else self.q_en

    def answer(self, lang: str) -> str:
        return self.a_de if lang == "de" else self.a_en

    def blocks(self, lang: str) -> Tuple[Block, ...]:
        return self.blocks_de if lang == "de" else self.blocks_en


# ---------------------------------------------------------------------------- Bausteine
CodeArg = Union[str, _Spec, Sequence[_Spec]]


def py(code: str, name: str = "", label: Tuple[str, str] = ("", ""), **run) -> _Spec:
    """Python-Block; name = Dateiname (wird in der Antwort als `name`: angezeigt)."""
    if name and not label[0]:
        label = (f"`{_lang(name, 'de')}`:", f"`{_lang(name, 'en')}`:")
    if isinstance(run.get("mock"), str):
        run["mock"] = (run["mock"],)
    if isinstance(run.get("files"), dict):
        run["files"] = tuple((k, _code(v) + "\n") for k, v in run["files"].items())
    for key in ("args", "expect"):
        if key in run:
            run[key] = tuple(run[key])
    if isinstance(run.get("output"), str):
        run["output"] = _code(run["output"])
    return _Spec("python", _code(code), name, label, Run(**run))


def sh(code: str, label: Tuple[str, str] = ("", "")) -> _Spec:
    """Bash-Block (Shell-Befehle wie venv oder pip); der Test prüft die Syntax."""
    return _Spec("bash", _code(code), "", label, Run(mode="bash"))


def mit_dateien(code: str, files: Dict[str, str], de: str, en: str, zeige: str = "", **run) -> List[_Spec]:
    """Python-Block, der Dateien liest: davor als ```text-Block, was sie enthalten (Beschriftung de/en), damit die
    Ausgaben im Code nicht aus dem Nichts kommen. Gezeigt wird genau, was der Test als Datei anlegt (ohne BOM);
    zeige ersetzt das, z. B. durch die Dateiliste eines Ordners."""
    content = zeige or "\n".join(c.lstrip("\ufeff") for c in files.values())
    return [_Spec("text", _code(content), "", (de, en), Run(mode="text")), py(code, files=files, **run)]


def _specs(code: CodeArg, run: Dict) -> List[_Spec]:
    if isinstance(code, str):
        return [py(code, **run)]
    if isinstance(code, _Spec):
        return [code]
    assert not run, "Prüfvorschrift bei mehreren Blöcken direkt an py() angeben"
    return list(code)


def _fence(tag: str, code: str) -> str:
    return f"```{tag}\n{code}\n```"


def _render(specs: Sequence[_Spec], expl: str, lang: str, cause: str = "") -> Tuple[str, Tuple[Block, ...]]:
    """Antworttext und Blöcke: [Ursache] + Blöcke (mit Beschriftung) + Erklärung."""
    parts: List[str] = [cause.strip()] if cause else []
    blocks: List[Block] = []
    for s in specs:
        b = s.block(lang)
        label = s.label[0] if lang == "de" else s.label[1]
        if label:
            parts.append(label)
        parts.append(_fence(b.tag, b.code))
        blocks.append(b)
    if expl.strip():
        parts.append(expl.strip())
    return "\n\n".join(parts), tuple(blocks)


@dataclass(frozen=True)
class F:
    """Nachfrage beim Anlegen einer Aufgabe: Frage, Code (oder None), Erklärung je Sprache."""
    q_de: str
    q_en: str
    code: Optional[CodeArg]
    de: str
    en: str
    cause: Tuple[str, str] = ("", "")
    run: Dict = field(default_factory=dict)

    def build(self) -> FollowUp:
        specs = _specs(self.code, self.run) if self.code is not None else []
        a_de, b_de = _render(specs, self.de, "de", self.cause[0])
        a_en, b_en = _render(specs, self.en, "en", self.cause[1])
        return FollowUp(self.q_de, self.q_en, a_de, a_en, b_de, b_en)


def fu(q_de: str, q_en: str, code: Optional[CodeArg], de: str, en: str,
       cause: Tuple[str, str] = ("", ""), **run) -> F:
    """Kurzform für eine Nachfrage; **run gilt für einen einzelnen Python-Block."""
    return F(q_de, q_en, code, de, en, cause, run)


_TASKS: List[Task] = []
_CAT = ["allgemein"]


def _kat(name: str) -> None:
    """Setzt die Kategorie für die folgenden Aufgaben."""
    _CAT[0] = name


def _register(tid: str, kind: str, q_de: Sequence[str], q_en: Sequence[str], a_de: str, a_en: str,
              b_de: Sequence[Block], b_en: Sequence[Block], follow: Sequence[F]) -> None:
    _TASKS.append(Task(tid, kind, _CAT[0], tuple(q_de), tuple(q_en), a_de, a_en,
                       tuple(f.build() for f in follow), tuple(b_de), tuple(b_en)))


def _t(tid: str, q_de: Sequence[str], q_en: Sequence[str], code: CodeArg, de: str, en: str, *,
       follow: Sequence[F] = (), cause: Tuple[str, str] = ("", ""), kind: str = "code", **run) -> None:
    """Normale Aufgabe: Code (ein Python-Block oder eine Liste von Blöcken) und Erklärung."""
    specs = _specs(code, run)
    a_de, b_de = _render(specs, de, "de", cause[0])
    a_en, b_en = _render(specs, en, "en", cause[1])
    _register(tid, kind, q_de, q_en, a_de, a_en, b_de, b_en, follow)


def _nachfrage(tid: str, *follow: F) -> None:
    """Hängt weitere Nachfragen an eine schon angelegte Aufgabe an."""
    for i, t in enumerate(_TASKS):
        if t.id == tid:
            _TASKS[i] = replace(t, follow=t.follow + tuple(f.build() for f in follow))
            return
    raise KeyError(tid)


def _p(tid, q_de, q_en, code, de, en, **kw) -> None:
    """Kleines vollständiges Programm."""
    _t(tid, q_de, q_en, code, de, en, kind="programm", **kw)


def _cmd(tid, q_de, q_en, code, de, en, **kw) -> None:
    """Shell-Befehle rund um Python (venv, pip) im ```bash-Block."""
    _t(tid, q_de, q_en, sh(code), de, en, kind="befehl", **kw)


def _err(tid, q_de, q_en, cause_de, cause_en, code, de, en, *, proof: str = "", raises: str = "",
         follow: Sequence[F] = (), **run) -> None:
    """Fehlermeldung erklären: erst die Ursache, dann Code mit der Lösung.

    proof/raises: kleines Programm, das genau die Fehlermeldung aus der Frage auslöst. Es erscheint
    nicht im Gespräch (where="beleg"), der Test prüft damit, dass die zitierte Meldung echt ist."""
    specs = _specs(code, run)
    a_de, b_de = _render(specs, de, "de", cause_de)
    a_en, b_en = _render(specs, en, "en", cause_en)
    if proof:
        spec = py(proof, mode="raises", raises=raises)
        b_de += (spec.block("de", "beleg"),)
        b_en += (spec.block("en", "beleg"),)
    _register(tid, "fehlermeldung", q_de, q_en, a_de, a_en, b_de, b_en, follow)


_CODE_SLOT = "@CODE@"


def _with_code(intro: str, code: str) -> str:
    """Frage mit eingebettetem Code: an der Stelle @CODE@ oder hinter dem Text."""
    fence = _fence("python", code)
    if _CODE_SLOT in intro:
        return intro.replace(_CODE_SLOT, fence)
    return f"{intro}\n\n{fence}"


def _bug(tid: str, q_de: Sequence[str], q_en: Sequence[str], bad: str, bad_run: Dict,
         cause_de: str, cause_en: str, fixed: CodeArg, de: str, en: str, *,
         follow: Sequence[F] = (), kind: str = "fehlersuche", **run) -> None:
    """Fehlersuche: fehlerhafter Code in der Frage (bad_run beschreibt, wie er scheitert),
    Antwort = Ursache, korrigierter Code, kurze Erklärung."""
    bad_spec = py(bad, **bad_run)
    specs = _specs(fixed, run)
    a_de, b_de = _render(specs, de, "de", cause_de)
    a_en, b_en = _render(specs, en, "en", cause_en)
    qb_de, qb_en = bad_spec.block("de", "frage"), bad_spec.block("en", "frage")
    _register(tid, kind, [_with_code(q, qb_de.code) for q in q_de], [_with_code(q, qb_en.code) for q in q_en],
              a_de, a_en, (qb_de,) + b_de, (qb_en,) + b_en, follow)


def _explain(tid: str, q_de: Sequence[str], q_en: Sequence[str], code: str, de: str, en: str, *,
             output: str, follow: Sequence[F] = (), **run) -> None:
    """"Was macht dieser Code?": Erklärung und danach die echte Ausgabe im ```text-Block."""
    output = _code(output)
    spec = py(code, output=output, **run)
    q_spec = {"de": spec.block("de", "frage"), "en": spec.block("en", "frage")}
    answers = {}
    for lang, expl, label in (("de", de, "Ausgabe:"), ("en", en, "Output:")):
        out = _lang(output, lang)
        answers[lang] = f"{expl.strip()}\n\n{label}\n\n{_fence('text', out)}"
    _register(tid, "erklaeren", [_with_code(q, q_spec["de"].code) for q in q_de],
              [_with_code(q, q_spec["en"].code) for q in q_en], answers["de"], answers["en"],
              (q_spec["de"],), (q_spec["en"],), follow)



# ============================================================================ Grundlagen
_kat("grundlagen")

_t("hello_world",
   ["Wie gebe ich in Python einen Text aus?",
    "hallo welt in python",
    "Wie schreibe ich mein erstes Python-Programm?",
    "Wie funktioniert print in Python?"],
   ["How do I print text in Python?",
    "hello world in python",
    "How do I write my first Python program?",
    "how does print work in python"],
   r'''
print("«Hallo, Welt!§Hello, world!»")  # «Hallo, Welt!§Hello, world!»
print(«"Python", "macht", "Spaß"§"Python", "is", "fun"», sep=" - ")  # «Python - macht - Spaß§Python - is - fun»
''',
   "`print()` schreibt seine Argumente in die Konsole und hängt am Ende einen Zeilenumbruch an. Mit `sep` legst "
   "du fest, was zwischen mehreren Argumenten steht; gespeichert als `hallo.py` startest du das Programm mit "
   "`python3 hallo.py`.",
   "`print()` writes its arguments to the console and adds a line break at the end. `sep` sets what goes between "
   "several arguments; saved as `hello.py`, you run the program with `python3 hello.py`.",
   follow=[fu("Und wie verhindere ich den Zeilenumbruch am Ende?", "And how do I avoid the line break at the end?",
              r'''
for i in range(3):
    print(i, end=" ")
print()
# «Ausgabe§Output»:
# 0 1 2
''',
              "`end=\" \"` ersetzt den Zeilenumbruch durch ein Leerzeichen. Das letzte `print()` ohne Argumente sorgt "
              "für den abschließenden Umbruch.",
              "`end=\" \"` replaces the line break with a space. The final `print()` without arguments adds the "
              "closing line break.")])

_t("input_name",
   ["Wie lese ich eine Eingabe vom Benutzer ein?",
    "python eingabe von der tastatur",
    "Wie frage ich in Python nach dem Namen und begrüße den Nutzer?",
    "Wie funktioniert input() in Python?"],
   ["How do I read input from the user?",
    "python keyboard input",
    "How do I ask for the user's name and greet them in Python?",
    "how does input() work in python"],
   r'''
name = input("«Wie heißt du? §What's your name? »")
print(f"«Hallo§Hello», {name}!")
''',
   "`input()` zeigt den Text als Aufforderung an, wartet auf Enter und gibt die Eingabe als String zurück. Der "
   "f-String setzt den Wert von `name` direkt in den Text ein.",
   "`input()` shows the text as a prompt, waits for Enter and returns what was typed as a string. The f-string "
   "inserts the value of `name` directly into the text.",
   stdin="Anna\n", expect=["«Hallo§Hello», Anna!"])

_t("input_int",
   ["Wie lese ich eine Zahl mit input() ein?",
    "input gibt string zurück wie bekomme ich eine zahl",
    "Wie rechne ich mit einer Benutzereingabe in Python?",
    "Eingabe in int umwandeln python"],
   ["How do I read a number with input()?",
    "input returns a string how do i get a number",
    "How do I do math with user input in Python?",
    "convert input to int python"],
   r'''
age = int(input("«Wie alt bist du? §How old are you? »"))
print(f"«In zehn Jahren bist du§In ten years you will be» {age + 10}.")
''',
   "`input()` liefert immer einen String, deshalb wandelt `int()` ihn in eine Ganzzahl um; für Kommazahlen nimmst "
   "du `float()`. Gibt jemand keine gültige Zahl ein, löst `int()` einen `ValueError` aus.",
   "`input()` always returns a string, so `int()` converts it to an integer; use `float()` for decimal numbers. If "
   "someone enters something that isn't a valid number, `int()` raises a `ValueError`.",
   stdin="30\n", expect=["40"],
   follow=[fu("Und wie frage ich so lange nach, bis eine gültige Zahl kommt?",
              "And how do I keep asking until a valid number is entered?",
              r'''
while True:
    try:
        age = int(input("«Wie alt bist du? §How old are you? »"))
        break
    except ValueError:
        print("«Bitte eine ganze Zahl eingeben.§Please enter a whole number.»")

print(f"«Du bist§You are» {age}.")
''',
              "Die Schleife läuft, bis `int()` ohne `ValueError` durchkommt; dann beendet `break` sie. Bei einer "
              "ungültigen Eingabe erscheint der Hinweis und die Frage kommt erneut.",
              "The loop runs until `int()` succeeds without a `ValueError`, then `break` ends it. After invalid "
              "input the hint appears and the question is asked again.",
              stdin="abc\n12\n", expect=["«Bitte eine ganze Zahl eingeben.§Please enter a whole number.»",
                                          "«Du bist§You are» 12."])])

_t("if_elif_else",
   ["Wie funktioniert if, elif und else in Python?",
    "bedingungen in python",
    "Wie prüfe ich in Python mehrere Fälle nacheinander?",
    "python if else beispiel"],
   ["How do if, elif and else work in Python?",
    "conditions in python",
    "How do I check several cases one after another in Python?",
    "python if else example"],
   r'''
def grade(points: int) -> str:
    if points >= 90:
        return "«sehr gut§excellent»"
    elif points >= 75:
        return "«gut§good»"
    elif points >= 50:
        return "«bestanden§passed»"
    else:
        return "«nicht bestanden§failed»"


print(grade(95))  # «sehr gut§excellent»
print(grade(60))  # «bestanden§passed»
print(grade(20))  # «nicht bestanden§failed»
''',
   "Python prüft die Bedingungen von oben nach unten und führt nur den ersten passenden Zweig aus. `else` greift, "
   "wenn keine Bedingung zutrifft; die Einrückung mit vier Leerzeichen bestimmt, was zu welchem Zweig gehört.",
   "Python checks the conditions from top to bottom and runs only the first branch that matches. `else` applies "
   "when no condition is true; the four-space indentation decides what belongs to which branch.",
   follow=[fu("Geht das auch in einer Zeile?", "Can I write that in one line?",
              r'''
age = 20
status = "«volljährig§adult»" if age >= 18 else "«minderjährig§minor»"
print(status)  # «volljährig§adult»
''',
              "Der bedingte Ausdruck `a if bedingung else b` liefert einen von zwei Werten. Für mehr als zwei Fälle "
              "bleibt `if`/`elif` lesbarer.",
              "The conditional expression `a if condition else b` returns one of two values. For more than two "
              "cases, `if`/`elif` stays more readable.")])

_t("for_range",
   ["Wie mache ich eine Schleife von 1 bis 10 in Python?",
    "for schleife mit range",
    "Wie zähle ich in Python in Zweierschritten?",
    "Wie funktioniert range() genau?"],
   ["How do I loop from 1 to 10 in Python?",
    "for loop with range",
    "How do I count in steps of two in Python?",
    "How does range() work exactly?"],
   r'''
for i in range(1, 11):
    print(i, end=" ")
print()

print(list(range(0, 10, 2)))  # [0, 2, 4, 6, 8]
print(list(range(5, 0, -1)))  # [5, 4, 3, 2, 1]
''',
   "`range(start, stop, step)` zählt von `start` bis ausschließlich `stop`, deshalb steht für 1 bis 10 die 11 als "
   "Ende. Mit einem negativen `step` zählst du rückwärts.",
   "`range(start, stop, step)` counts from `start` up to but not including `stop`, which is why 11 is the end for "
   "1 to 10. A negative `step` counts backwards.")

_t("while_loop",
   ["Wie funktioniert eine while-Schleife in Python?",
    "while schleife beispiel python",
    "Wie wiederhole ich etwas, solange eine Bedingung gilt?",
    "countdown mit while"],
   ["How does a while loop work in Python?",
    "while loop example python",
    "How do I repeat something as long as a condition holds?",
    "countdown with while"],
   r'''
count = 3
while count > 0:
    print(count)
    count -= 1
print("«Start!§Liftoff!»")
# «Ausgabe§Output»:
# 3
# 2
# 1
# «Start!§Liftoff!»
''',
   "Die Schleife läuft, solange `count > 0` wahr ist, und `count -= 1` verringert den Zähler bei jedem Durchlauf. "
   "Vergisst du diese Zeile, endet die Schleife nie.",
   "The loop runs as long as `count > 0` is true, and `count -= 1` decreases the counter on every pass. If you "
   "forget that line, the loop never ends.")

_t("break_continue",
   ["Was machen break und continue in Python?",
    "schleife vorzeitig abbrechen python",
    "Wie überspringe ich einen Schleifendurchlauf?",
    "break vs continue"],
   ["What do break and continue do in Python?",
    "exit a loop early in python",
    "How do I skip one iteration of a loop?",
    "break vs continue python"],
   r'''
for n in range(1, 10):
    if n % 2 == 0:
        continue
    if n > 7:
        break
    print(n)
# «Ausgabe§Output»:
# 1
# 3
# 5
# 7
''',
   "`continue` springt sofort zum nächsten Durchlauf, hier werden so alle geraden Zahlen übersprungen. `break` "
   "beendet die ganze Schleife, sobald `n` größer als 7 ist.",
   "`continue` jumps straight to the next iteration, which skips all even numbers here. `break` ends the whole loop "
   "as soon as `n` is greater than 7.")

_t("enumerate",
   ["Wie bekomme ich in einer for-Schleife auch den Index?",
    "python enumerate beispiel",
    "Liste mit Nummerierung ausgeben",
    "index und wert gleichzeitig in einer schleife"],
   ["How do I get the index in a for loop?",
    "python enumerate example",
    "print a list with numbering",
    "index and value at the same time in a loop"],
   r'''
fruits = ["«Apfel§apple»", "«Banane§banana»", "«Kirsche§cherry»"]

for number, fruit in enumerate(fruits, start=1):
    print(f"{number}. {fruit}")
# «Ausgabe§Output»:
# 1. «Apfel§apple»
# 2. «Banane§banana»
# 3. «Kirsche§cherry»
''',
   "`enumerate()` liefert Paare aus Zähler und Element, `start=1` beginnt die Zählung bei 1 statt 0. Das ist "
   "lesbarer als `range(len(fruits))`.",
   "`enumerate()` yields pairs of counter and element, and `start=1` starts counting at 1 instead of 0. That is "
   "more readable than `range(len(fruits))`.")

_t("zip_lists",
   ["Wie gehe ich zwei Listen gleichzeitig durch?",
    "python zwei listen parallel durchlaufen",
    "Was macht zip() in Python?",
    "zwei listen zu paaren verbinden"],
   ["How do I loop over two lists at the same time?",
    "python iterate two lists in parallel",
    "What does zip() do in Python?",
    "combine two lists into pairs"],
   r'''
names = ["Anna", "Ben", "Lena"]
scores = [87, 92, 78]

for name, score in zip(names, scores, strict=True):
    print(f"{name}: {score}")

print(dict(zip(names, scores)))  # {'Anna': 87, 'Ben': 92, 'Lena': 78}
''',
   "`zip()` bildet Paare aus den Elementen an gleicher Position. `strict=True` (ab Python 3.10) löst einen Fehler "
   "aus, wenn die Listen unterschiedlich lang sind, statt still am Ende der kürzeren aufzuhören.",
   "`zip()` builds pairs from the elements at the same position. `strict=True` (Python 3.10+) raises an error if "
   "the lists have different lengths instead of silently stopping at the end of the shorter one.")

_t("type_conversion",
   ["Wie wandle ich in Python Datentypen um?",
    "string in zahl umwandeln python",
    "Wie mache ich aus einer Zahl einen String?",
    "int float str umwandeln"],
   ["How do I convert data types in Python?",
    "convert string to number python",
    "How do I turn a number into a string?",
    "convert between int float and str"],
   r'''
print(int("42") + 1)  # 43
print(float("3.5") * 2)  # 7.0
print(str(99) + "%")  # 99%
print(int(7.9))  # 7
print(bool(""), bool("False"))  # False True
''',
   "`int()`, `float()` und `str()` wandeln zwischen den Typen um, wobei `int()` bei Kommazahlen einfach abschneidet. "
   "Vorsicht bei `bool()`: Jeder nicht leere String ist wahr, auch `\"False\"`.",
   "`int()`, `float()` and `str()` convert between the types, and `int()` simply truncates decimals. Watch out "
   "with `bool()`: every non-empty string is true, even `\"False\"`.")

_t("division_modulo",
   ["Was ist der Unterschied zwischen / und // in Python?",
    "ganzzahlige division und rest python",
    "Wie rechne ich in Python mit Rest?",
    "was macht der modulo operator in python"],
   ["What's the difference between / and // in Python?",
    "integer division and remainder python",
    "How do I get the remainder of a division in Python?",
    "modulo operator python"],
   r'''
print(7 / 2)  # 3.5
print(7 // 2)  # 3
print(7 % 2)  # 1
print(divmod(17, 5))  # (3, 2)
print(2 ** 10)  # 1024
print(-7 // 2)  # -4
''',
   "`/` liefert immer eine Kommazahl, `//` rundet auf die nächstkleinere ganze Zahl ab und `%` gibt den Rest. "
   "Deshalb ist `-7 // 2` gleich `-4`; `divmod()` liefert Quotient und Rest auf einmal.",
   "`/` always returns a float, `//` rounds down to the next lower whole number and `%` gives the remainder. That "
   "is why `-7 // 2` is `-4`; `divmod()` returns quotient and remainder at once.")

_t("rounding",
   ["Wie runde ich in Python auf zwei Nachkommastellen?",
    "python runden",
    "Warum ergibt round(2.5) in Python 2?",
    "zahl auf zwei stellen runden"],
   ["How do I round to two decimal places in Python?",
    "python rounding",
    "Why does round(2.5) give 2 in Python?",
    "round a number to two digits"],
   r'''
import math

print(round(3.14159, 2))  # 3.14
print(round(2.5), round(3.5))  # 2 4
print(math.floor(2.7), math.ceil(2.1))  # 2 3
print(f"{2 / 3:.2f}")  # 0.67
''',
   "`round()` rundet bei genau x.5 zur nächsten geraden Zahl (Banker's Rounding), deshalb wird 2.5 zu 2. Zum Ab- und "
   "Aufrunden gibt es `math.floor()` und `math.ceil()`, und für die reine Anzeige reicht ein f-String mit `:.2f`.",
   "`round()` rounds exact .5 values to the nearest even number (banker's rounding), so 2.5 becomes 2. For "
   "rounding down and up there are `math.floor()` and `math.ceil()`, and for display an f-string with `:.2f` is "
   "enough.",
   follow=[fu("Und wie rechne ich exakt mit Geldbeträgen?", "And how do I calculate exactly with money?",
              r'''
from decimal import ROUND_HALF_UP, Decimal

price = Decimal("19.99")
total = price * 3
print(total)  # 59.97
print(Decimal("2.675").quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))  # 2.68
print(0.1 + 0.2)  # 0.30000000000000004
''',
              "`Decimal` rechnet im Dezimalsystem und kennt die Rundungsfehler von `float` nicht, wichtig ist nur, "
              "die Werte als Strings zu übergeben. Mit `quantize()` und `ROUND_HALF_UP` rundest du kaufmännisch.",
              "`Decimal` calculates in decimal and avoids the rounding errors of `float`; just pass the values as "
              "strings. `quantize()` with `ROUND_HALF_UP` rounds the way people expect for money.")])

_t("math_module",
   ["Wie ziehe ich in Python eine Wurzel?",
    "python math modul beispiele",
    "Wie bekomme ich Pi in Python?",
    "quadratwurzel und potenz in python"],
   ["How do I calculate a square root in Python?",
    "python math module examples",
    "How do I get pi in Python?",
    "square root and power in python"],
   r'''
import math

print(math.sqrt(16))  # 4.0
print(math.isqrt(17))  # 4
print(round(math.pi, 4))  # 3.1416
print(math.hypot(3, 4))  # 5.0
print(2 ** 0.5 == math.sqrt(2))  # True
''',
   "Das Modul `math` bringt Funktionen wie `sqrt()` und Konstanten wie `pi` mit. `math.isqrt()` liefert die ganzzahlige "
   "Wurzel, und `hypot(3, 4)` berechnet die Länge der Hypotenuse.",
   "The `math` module provides functions like `sqrt()` and constants like `pi`. `math.isqrt()` returns the integer "
   "square root, and `hypot(3, 4)` computes the length of the hypotenuse.")

_t("random_basics",
   ["Wie erzeuge ich in Python eine Zufallszahl?",
    "python zufallszahl zwischen 1 und 6",
    "Wie wähle ich ein zufälliges Element aus einer Liste?",
    "random modul beispiele"],
   ["How do I generate a random number in Python?",
    "python random number between 1 and 6",
    "How do I pick a random element from a list?",
    "random module examples"],
   r'''
import random

print(random.randint(1, 6))
print(random.choice(["«rot§red»", "«grün§green»", "«blau§blue»"]))

cards = list(range(1, 11))
random.shuffle(cards)
print(cards)
print(random.sample(range(1, 50), 6))
''',
   "`randint(1, 6)` schließt beide Grenzen ein, `choice()` wählt ein Element und `shuffle()` mischt eine Liste an Ort "
   "und Stelle. `sample()` zieht mehrere verschiedene Werte ohne Wiederholung, etwa für Lottozahlen.",
   "`randint(1, 6)` includes both limits, `choice()` picks one element and `shuffle()` shuffles a list in place. "
   "`sample()` draws several distinct values without repetition, for example lottery numbers.",
   follow=[fu("Ist random sicher genug für Passwörter?", "Is random secure enough for passwords?",
              r'''
import secrets
import string

alphabet = string.ascii_letters + string.digits
password = "".join(secrets.choice(alphabet) for _ in range(12))
print(len(password))  # 12
print(secrets.token_urlsafe(16))
''',
              "Nein, `random` ist vorhersagbar und nur für Spiele oder Simulationen gedacht. Für Passwörter, Tokens "
              "und Schlüssel nimmst du das Modul `secrets`, das einen kryptografisch sicheren Zufall nutzt.",
              "No, `random` is predictable and meant for games and simulations only. For passwords, tokens and keys "
              "use the `secrets` module, which relies on cryptographically secure randomness.")])

_t("none_check",
   ["Wie prüfe ich, ob eine Variable None ist?",
    "python is none oder == none",
    "Was bedeutet None in Python?",
    "variable auf none prüfen"],
   ["How do I check if a variable is None?",
    "python is none or == none",
    "What does None mean in Python?",
    "check a variable for none"],
   r'''
def find_user(user_id: int) -> str | None:
    users = {1: "Anna", 2: "Ben"}
    return users.get(user_id)


user = find_user(3)
if user is None:
    print("«Nicht gefunden§Not found»")  # «Nicht gefunden§Not found»
else:
    print(user)
''',
   "`None` steht für „kein Wert“ und wird mit `is None` geprüft, weil es davon nur ein einziges Objekt gibt. "
   "`== None` funktioniert meist auch, kann aber von Klassen umdefiniert werden.",
   "`None` means \"no value\" and is checked with `is None` because there is only one such object. `== None` "
   "usually works too, but classes can redefine it.")

_t("match_case",
   ["Wie funktioniert match case in Python?",
    "gibt es switch case in python",
    "Wie benutze ich das match-Statement?",
    "pattern matching python beispiel"],
   ["How does match case work in Python?",
    "is there a switch case in python",
    "How do I use the match statement?",
    "pattern matching python example"],
   r'''
def handle(command: str) -> str:
    match command.split():
        case ["«hilfe§help»"]:
            return "«Befehle: hilfe, gehe <richtung>, ende§Commands: help, go <direction>, quit»"
        case ["«gehe§go»", direction]:
            return f"«Du gehst nach§You go» {direction}."
        case ["«ende§quit»" | "exit"]:
            return "«Tschüss!§Bye!»"
        case _:
            return "«Unbekannter Befehl§Unknown command»"


print(handle("«gehe norden§go north»"))  # «Du gehst nach norden.§You go north.»
print(handle("exit"))  # «Tschüss!§Bye!»
print(handle("«tanzen§dance»"))  # «Unbekannter Befehl§Unknown command»
''',
   "`match` (ab Python 3.10) vergleicht einen Wert mit Mustern und kann dabei Teile wie `direction` herausziehen. "
   "`|` verbindet Alternativen, und `case _` fängt alles Übrige ab.",
   "`match` (Python 3.10+) compares a value against patterns and can pull out parts such as `direction` along the "
   "way. `|` combines alternatives, and `case _` catches everything else.")

_t("swap_unpack",
   ["Wie tausche ich zwei Variablen in Python?",
    "werte von zwei variablen vertauschen",
    "Wie funktioniert Entpacken in Python?",
    "erstes element und rest einer liste in variablen"],
   ["How do I swap two variables in Python?",
    "swap the values of two variables",
    "How does unpacking work in Python?",
    "first element and rest of a list into variables"],
   r'''
a, b = 1, 2
a, b = b, a
print(a, b)  # 2 1

first, *rest = [10, 20, 30, 40]
print(first, rest)  # 10 [20, 30, 40]

x, y = (3, 4)
print(x + y)  # 7
''',
   "Rechts entsteht ein Tupel, das links direkt wieder auf die Variablen verteilt wird, so geht der Tausch ohne "
   "Hilfsvariable. Ein `*` vor einem Namen sammelt alle übrigen Werte in einer Liste.",
   "The right side builds a tuple that is immediately unpacked into the variables on the left, so swapping needs no "
   "temporary variable. A `*` before a name collects all remaining values into a list.")

_t("even_odd",
   ["Wie prüfe ich, ob eine Zahl gerade oder ungerade ist?",
    "gerade zahl erkennen python",
    "python zahl gerade ungerade",
    "Wie finde ich heraus, ob eine Zahl durch 2 teilbar ist?"],
   ["How do I check if a number is even or odd?",
    "detect an even number in python",
    "python number even odd",
    "How do I find out if a number is divisible by 2?"],
   r'''
def is_even(n: int) -> bool:
    return n % 2 == 0


for n in [4, 7, 0, -3]:
    print(n, "«gerade§even»" if is_even(n) else "«ungerade§odd»")
# «Ausgabe§Output»:
# 4 «gerade§even»
# 7 «ungerade§odd»
# 0 «gerade§even»
# -3 «ungerade§odd»
''',
   "`n % 2` ist der Rest beim Teilen durch 2: bei geraden Zahlen 0, bei ungeraden 1. Das klappt in Python auch für "
   "negative Zahlen, weil `-3 % 2` gleich 1 ist.",
   "`n % 2` is the remainder when dividing by 2: 0 for even numbers, 1 for odd ones. This also works for negative "
   "numbers in Python because `-3 % 2` is 1.")

_t("builtins_min_max_sum",
   ["Wie finde ich die größte und kleinste Zahl in einer Liste?",
    "summe und durchschnitt einer liste python",
    "maximum minimum und summe in python",
    "Wie berechne ich den Mittelwert einer Liste?"],
   ["How do I find the largest and smallest number in a list?",
    "sum and average of a list python",
    "max min sum in python",
    "How do I compute the mean of a list?"],
   r'''
numbers = [4, 8, 15, 16, 23, 42]

print(max(numbers), min(numbers))  # 42 4
print(sum(numbers))  # 108
print(sum(numbers) / len(numbers))  # 18.0
print(max([], default=0))  # 0
''',
   "`max()`, `min()` und `sum()` sind eingebaut, der Mittelwert ist die Summe geteilt durch die Anzahl. Bei leeren "
   "Listen verhindert `default=` einen `ValueError`; alternativ gibt es `statistics.mean()`.",
   "`max()`, `min()` and `sum()` are built in, and the mean is the sum divided by the count. For empty lists, "
   "`default=` prevents a `ValueError`; alternatively there is `statistics.mean()`.",
   follow=[fu("Und Median und Standardabweichung?", "And median and standard deviation?",
              r'''
import statistics

numbers = [4, 8, 15, 16, 23, 42]
print(statistics.mean(numbers))  # 18
print(statistics.median(numbers))  # 15.5
print(round(statistics.stdev(numbers), 2))  # 13.49
''',
              "Das Modul `statistics` aus der Standardbibliothek rechnet Mittelwert, Median und "
              "Stichproben-Standardabweichung. Für die Standardabweichung der Grundgesamtheit gibt es `pstdev()`.",
              "The standard library's `statistics` module computes mean, median and sample standard deviation. For "
              "the population standard deviation there is `pstdev()`.")])

_t("truthiness",
   ["Wie prüfe ich, ob eine Liste leer ist?",
    "leere liste prüfen python",
    "Was gilt in Python als wahr und was als falsch?",
    "was bedeutet if not bei einer liste"],
   ["How do I check if a list is empty?",
    "check empty list python",
    "What counts as true and false in Python?",
    "what does if not list mean"],
   r'''
items: list[str] = []

if not items:
    print("«Die Liste ist leer.§The list is empty.»")  # «Die Liste ist leer.§The list is empty.»

print(bool([]), bool([0]), bool(0), bool(""), bool(" "))  # False True False False True
''',
   "Leere Sammlungen, `0`, `\"\"` und `None` gelten als falsch, alles andere als wahr. Deshalb ist `if not items:` "
   "die übliche Prüfung auf eine leere Liste.",
   "Empty collections, `0`, `\"\"` and `None` count as false, everything else as true. That is why `if not items:` "
   "is the usual check for an empty list.")

_t("multiplication_table",
   ["Wie gebe ich das kleine Einmaleins aus?",
    "einmaleins tabelle python",
    "verschachtelte schleife python beispiel",
    "Wie mache ich eine Multiplikationstabelle in Python?"],
   ["How do I print a multiplication table?",
    "times table python",
    "nested loop python example",
    "How do I make a multiplication table in Python?"],
   r'''
for row in range(1, 6):
    print(" ".join(f"{row * col:3}" for col in range(1, 6)))
# «Ausgabe§Output»:
#   1   2   3   4   5
#   2   4   6   8  10
#   3   6   9  12  15
#   4   8  12  16  20
#   5  10  15  20  25
''',
   "Die äußere Schleife geht die Zeilen durch, der Generator-Ausdruck die Spalten. `:3` macht jede Zahl drei "
   "Zeichen breit, damit die Spalten bündig untereinander stehen.",
   "The outer loop walks through the rows and the generator expression through the columns. `:3` makes every "
   "number three characters wide so the columns line up.")

_t("comments_docstrings",
   ["Wie schreibe ich Kommentare in Python?",
    "mehrzeiliger kommentar python",
    "Was ist ein Docstring?",
    "python kommentar syntax"],
   ["How do I write comments in Python?",
    "multi-line comment python",
    "What is a docstring?",
    "python comment syntax"],
   r'''
def area(width: float, height: float) -> float:
    """«Berechnet die Fläche eines Rechtecks.§Calculate the area of a rectangle.»"""
    # «Einzeiliger Kommentar: wird vom Interpreter ignoriert§Single-line comment: ignored by the interpreter»
    return width * height


print(area(3, 4))  # 12
print(area.__doc__)  # «Berechnet die Fläche eines Rechtecks.§Calculate the area of a rectangle.»
''',
   "Alles hinter `#` bis zum Zeilenende ist ein Kommentar; für mehrere Zeilen setzt du vor jede Zeile ein `#`. Ein "
   "String direkt unter `def` ist ein Docstring, den `help()` und Editoren als Beschreibung anzeigen.",
   "Everything after `#` up to the end of the line is a comment; for several lines put a `#` before each one. A "
   "string right below `def` is a docstring, which `help()` and editors show as the description.")


# ============================================================================ Zeichenketten
_kat("strings")

_t("str_case",
   ["Wie wandle ich einen String in Großbuchstaben um?",
    "text klein schreiben python",
    "Wie mache ich den ersten Buchstaben groß?",
    "upper lower title python"],
   ["How do I convert a string to uppercase?",
    "make text lowercase python",
    "How do I capitalize the first letter?",
    "upper lower title in python"],
   r'''
text = "«hallo welt§hello world»"

print(text.upper())  # «HALLO WELT§HELLO WORLD»
print(text.title())  # «Hallo Welt§Hello World»
print(text.capitalize())  # «Hallo welt§Hello world»
print("PYTHON".lower())  # python
''',
   "Strings sind unveränderlich, deshalb liefern `upper()`, `lower()`, `title()` und `capitalize()` jeweils einen "
   "neuen String zurück. `title()` schreibt jedes Wort groß, `capitalize()` nur den ersten Buchstaben des Textes.",
   "Strings are immutable, so `upper()`, `lower()`, `title()` and `capitalize()` each return a new string. "
   "`title()` capitalizes every word, `capitalize()` only the first letter of the text.")

_t("str_strip",
   ["Wie entferne ich Leerzeichen am Anfang und Ende eines Strings?",
    "leerzeichen abschneiden python",
    "Was macht strip() in Python?",
    "zeilenumbruch am ende entfernen python"],
   ["How do I remove spaces at the start and end of a string?",
    "trim whitespace python",
    "What does strip() do in Python?",
    "remove the newline at the end python"],
   r'''
text = "   Python   "

print(f"[{text.strip()}]")  # [Python]
print(f"[{text.lstrip()}]")  # [Python   ]
print(f"[{text.rstrip()}]")  # [   Python]
print("--«Titel§Title»--".strip("-"))  # «Titel§Title»
print(repr("«zeile§line»\n".rstrip("\n")))  # '«zeile§line»'
''',
   "`strip()` entfernt Leerraum wie Leerzeichen, Tabs und Zeilenumbrüche an beiden Enden, `lstrip()` und `rstrip()` "
   "nur links oder rechts. Gibst du Zeichen mit, etwa `strip(\"-\")`, werden genau diese Zeichen entfernt.",
   "`strip()` removes whitespace such as spaces, tabs and newlines at both ends, `lstrip()` and `rstrip()` only on "
   "the left or right. If you pass characters, such as `strip(\"-\")`, exactly those characters are removed.")

_t("str_split_join",
   ["Wie teile ich einen String in einzelne Wörter auf?",
    "string an komma trennen python",
    "Wie füge ich eine Liste von Wörtern zu einem String zusammen?",
    "split und join in python"],
   ["How do I split a string into words?",
    "split a string at commas python",
    "How do I join a list of words into one string?",
    "split and join in python"],
   r'''
sentence = "«Python ist eine tolle Sprache§Python is a great language»"
words = sentence.split()
print(words)  # «['Python', 'ist', 'eine', 'tolle', 'Sprache']§['Python', 'is', 'a', 'great', 'language']»
print("-".join(words))  # «Python-ist-eine-tolle-Sprache§Python-is-a-great-language»

line = "Anna,30,«Köln§Boston»"
print(line.split(","))  # ['Anna', '30', '«Köln§Boston»']
print("a,b,c,d".split(",", maxsplit=1))  # ['a', 'b,c,d']
''',
   "`split()` ohne Argument trennt an beliebigem Leerraum und ignoriert doppelte Leerzeichen, `split(\",\")` an jedem "
   "Komma. `\"-\".join(liste)` ist das Gegenstück und setzt die Teile mit dem Trennzeichen wieder zusammen.",
   "`split()` without an argument splits on any whitespace and ignores repeated spaces, `split(\",\")` on every "
   "comma. `\"-\".join(list)` is the counterpart and glues the parts back together with the separator.",
   follow=[fu("Und wenn die Liste Zahlen enthält?", "And what if the list contains numbers?",
              r'''
numbers = [1, 2, 3]
print(", ".join(str(n) for n in numbers))  # 1, 2, 3
''',
              "`join()` verlangt Strings, sonst gibt es einen `TypeError`. Wandle die Zahlen deshalb vorher mit "
              "`str()` um, hier direkt im Generator-Ausdruck.",
              "`join()` requires strings, otherwise you get a `TypeError`. So convert the numbers with `str()` "
              "first, here directly in the generator expression.")])

_t("str_replace",
   ["Wie ersetze ich ein Wort in einem String?",
    "text ersetzen python",
    "Wie tausche ich in Python Teile eines Strings aus?",
    "replace nur beim ersten vorkommen"],
   ["How do I replace a word in a string?",
    "replace text python",
    "How do I swap out parts of a string in Python?",
    "replace only the first occurrence"],
   r'''
text = "«Ich trinke Kaffee, viel Kaffee.§I drink coffee, lots of coffee.»"

print(text.replace("«Kaffee§coffee»", "«Tee§tea»"))  # «Ich trinke Tee, viel Tee.§I drink tea, lots of tea.»
print(text.replace("«Kaffee§coffee»", "«Tee§tea»", 1))  # «Ich trinke Tee, viel Kaffee.§I drink tea, lots of coffee.»
''',
   "`replace(alt, neu)` ersetzt alle Vorkommen und gibt einen neuen String zurück; das Original bleibt unverändert. "
   "Das dritte Argument begrenzt die Anzahl der Ersetzungen.",
   "`replace(old, new)` replaces every occurrence and returns a new string; the original stays unchanged. The third "
   "argument limits the number of replacements.")

_t("str_find",
   ["Wie prüfe ich, ob ein String ein bestimmtes Wort enthält?",
    "substring suchen python",
    "Wie finde ich die Position eines Teilstrings?",
    "beginnt ein string mit einem bestimmten text python"],
   ["How do I check if a string contains a certain word?",
    "search for a substring python",
    "How do I find the position of a substring?",
    "check if a string starts with some text python"],
   r'''
text = "«Guten Morgen, Welt§Good morning, world»"

print("«Morgen§morning»" in text)  # True
print(text.find("«Welt§world»"))  # 14
print(text.find("xyz"))  # -1
print(text.startswith("«Guten§Good»"))  # True
print(text.endswith("!"))  # False
''',
   "`in` beantwortet die Ja/Nein-Frage, `find()` liefert die Startposition oder `-1`, wenn nichts gefunden wird. "
   "`index()` macht dasselbe, löst aber einen `ValueError` aus, statt `-1` zurückzugeben.",
   "`in` answers the yes/no question, while `find()` returns the start position or `-1` if nothing is found. "
   "`index()` does the same but raises a `ValueError` instead of returning `-1`.")

_t("str_count",
   ["Wie zähle ich, wie oft ein Buchstabe in einem String vorkommt?",
    "vorkommen eines zeichens zählen python",
    "Wie oft kommt ein Wort in einem Text vor?",
    "count bei strings"],
   ["How do I count how often a letter appears in a string?",
    "count occurrences of a character python",
    "How often does a word appear in a text?",
    "count method on strings"],
   r'''
word = "Mississippi"
print(word.count("s"))  # 4
print(word.count("ss"))  # 2

text = "«Der Hund und der Ball§The dog and the ball»"
print(text.lower().split().count("«der§the»"))  # 2
''',
   "`count()` zählt nicht überlappende Vorkommen eines Teilstrings und unterscheidet Groß- und Kleinschreibung. "
   "Für ganze Wörter zerlegst du den Text erst mit `lower().split()`, damit `Der` und `der` gleich zählen.",
   "`count()` counts non-overlapping occurrences of a substring and is case-sensitive. For whole words, split the "
   "text with `lower().split()` first so that `The` and `the` count the same.")

_t("str_reverse",
   ["Wie drehe ich einen String in Python um?",
    "string rückwärts ausgeben python",
    "text umkehren python",
    "Wie lese ich ein Wort von hinten nach vorne?"],
   ["How do I reverse a string in Python?",
    "print a string backwards python",
    "reverse text python",
    "How do I read a word from back to front?"],
   r'''
word = "«Hallo§Hello»"

print(word[::-1])  # «ollaH§olleH»
print("".join(reversed(word)))  # «ollaH§olleH»
''',
   "Der Slice `[::-1]` läuft mit Schrittweite -1 vom Ende zum Anfang und erzeugt so einen umgedrehten String. "
   "`reversed()` liefert die Zeichen rückwärts, `\"\".join()` setzt sie wieder zusammen.",
   "The slice `[::-1]` walks from the end to the start with step -1 and so produces a reversed string. "
   "`reversed()` yields the characters backwards, and `\"\".join()` puts them back together.")

_t("str_slicing",
   ["Wie funktioniert Slicing bei Strings?",
    "die ersten drei zeichen eines strings python",
    "Wie bekomme ich das letzte Zeichen eines Strings?",
    "teilstring mit index ausschneiden"],
   ["How does slicing work with strings?",
    "first three characters of a string python",
    "How do I get the last character of a string?",
    "cut out part of a string by index"],
   r'''
text = "Python"

print(text[0])  # P
print(text[-1])  # n
print(text[:3])  # Pyt
print(text[2:5])  # tho
print(text[3:])  # hon
print(text[::2])  # Pto
''',
   "`text[start:stop]` nimmt die Zeichen ab `start` bis ausschließlich `stop`, negative Indizes zählen vom Ende. "
   "Fehlt ein Wert, gilt Anfang bzw. Ende, und ein dritter Wert ist die Schrittweite.",
   "`text[start:stop]` takes the characters from `start` up to but not including `stop`, and negative indices count "
   "from the end. A missing value means the beginning or end, and a third value is the step.")

_t("str_isdigit",
   ["Wie prüfe ich, ob ein String nur aus Ziffern besteht?",
    "ist der string eine zahl python",
    "isdigit isalpha isalnum unterschied",
    "Wie teste ich, ob ein Text nur Buchstaben enthält?"],
   ["How do I check if a string contains only digits?",
    "is the string a number python",
    "isdigit isalpha isalnum difference",
    "How do I test whether a text contains only letters?"],
   r'''
print("12345".isdigit())  # True
print("12.5".isdigit())  # False
print("-3".isdigit())  # False
print("«Straße§Hello»".isalpha())  # True
print("abc123".isalnum())  # True
print("".isdigit())  # False
''',
   "`isdigit()` ist nur wahr, wenn der String nicht leer ist und ausschließlich aus Ziffern besteht, Minuszeichen "
   "und Punkte zählen nicht dazu. `isalpha()` prüft auf Buchstaben, `isalnum()` auf Buchstaben oder Ziffern.",
   "`isdigit()` is only true if the string is non-empty and consists of digits only; minus signs and dots don't "
   "count. `isalpha()` checks for letters, `isalnum()` for letters or digits.",
   follow=[fu("Und wie prüfe ich auf Kommazahlen wie -3.5?", "And how do I check for decimals like -3.5?",
              r'''
def is_number(text: str) -> bool:
    try:
        float(text)
    except ValueError:
        return False
    return True


print(is_number("-3.5"))  # True
print(is_number("1e3"))  # True
print(is_number("«zwölf§twelve»"))  # False
''',
              "Am zuverlässigsten ist es, die Umwandlung mit `float()` einfach zu versuchen und den `ValueError` "
              "abzufangen. So werden auch Vorzeichen und Schreibweisen wie `1e3` erkannt.",
              "The most reliable way is to simply try the conversion with `float()` and catch the `ValueError`. That "
              "also handles signs and notations like `1e3`.")])

_t("str_multiline",
   ["Wie schreibe ich einen mehrzeiligen String in Python?",
    "string über mehrere zeilen python",
    "Wie entferne ich die Einrückung aus einem mehrzeiligen Text?",
    "dreifache anführungszeichen python"],
   ["How do I write a multi-line string in Python?",
    "string over several lines python",
    "How do I remove the indentation from a multi-line text?",
    "triple quotes python"],
   r'''
import textwrap

poem = """\
«Rosen sind rot,§Roses are red,»
«Veilchen sind blau.§violets are blue.»"""
print(len(poem.splitlines()))  # 2


def help_text() -> str:
    return textwrap.dedent("""
        «Benutzung:§Usage:»
          «programm --hilfe§program --help»
    """).strip()


print(help_text().splitlines()[0])  # «Benutzung:§Usage:»
''',
   "Dreifache Anführungszeichen erlauben Zeilenumbrüche im String, der Backslash direkt danach verhindert eine leere "
   "erste Zeile. `textwrap.dedent()` entfernt die gemeinsame Einrückung, wenn der Text im Code eingerückt steht.",
   "Triple quotes allow line breaks inside the string, and a backslash right after them prevents an empty first "
   "line. `textwrap.dedent()` removes the common indentation when the text is indented in the code.")

_t("str_concat",
   ["Wie verbinde ich zwei Strings in Python?",
    "strings zusammenfügen python",
    "Wie hänge ich eine Zahl an einen String an?",
    "string verketten mit plus"],
   ["How do I join two strings in Python?",
    "concatenate strings python",
    "How do I append a number to a string?",
    "string concatenation with plus"],
   r'''
first = "«Guten§Good»"
second = "«Tag§day»"
print(first + " " + second)  # «Guten Tag§Good day»
print("=" * 10)  # ==========

age = 30
print("«Alter: §Age: »" + str(age))  # «Alter: 30§Age: 30»
print(f"«Alter§Age»: {age}")  # «Alter: 30§Age: 30»
''',
   "`+` verbindet Strings und `*` wiederholt sie. Zahlen musst du vorher mit `str()` umwandeln, oder du nimmst "
   "gleich einen f-String, der das automatisch erledigt.",
   "`+` joins strings and `*` repeats them. Numbers have to be converted with `str()` first, or you simply use an "
   "f-string, which does that automatically.")

_t("str_ord_chr",
   ["Wie bekomme ich den Zahlenwert eines Zeichens?",
    "ascii wert eines buchstaben python",
    "Was machen ord() und chr()?",
    "zeichen in unicode nummer umwandeln"],
   ["How do I get the numeric value of a character?",
    "ascii value of a letter python",
    "What do ord() and chr() do?",
    "convert a character to its unicode number"],
   r'''
print(ord("A"))  # 65
print(chr(97))  # a
print(ord("€"))  # 8364
print([chr(ord("a") + i) for i in range(5)])  # ['a', 'b', 'c', 'd', 'e']
''',
   "`ord()` liefert den Unicode-Codepunkt eines Zeichens, `chr()` macht daraus wieder ein Zeichen. Bei den ersten "
   "128 Zeichen entspricht das genau den ASCII-Werten.",
   "`ord()` returns the Unicode code point of a character and `chr()` turns it back into a character. For the first "
   "128 characters this matches the ASCII values exactly.")

_t("str_vowels",
   ["Wie zähle ich die Vokale in einem String?",
    "vokale zählen python",
    "Anzahl der Vokale in einem Wort ermitteln",
    "python funktion die vokale zählt"],
   ["How do I count the vowels in a string?",
    "count vowels python",
    "find the number of vowels in a word",
    "python function that counts vowels"],
   r'''
def count_vowels(text: str) -> int:
    return sum(1 for char in text.lower() if char in "«aeiouäöü§aeiou»")


print(count_vowels("«Hallo Welt§Hello World»"))  # 3
print(count_vowels("«Übermäßig§Education»"))  # «4§5»
''',
   "`lower()` sorgt dafür, dass auch große Vokale zählen, und `sum()` addiert für jeden Treffer eine 1. Der "
   "Generator-Ausdruck braucht dabei keine Zwischenliste.",
   "`lower()` makes sure uppercase vowels count too, and `sum()` adds 1 for every match. The generator expression "
   "needs no intermediate list.")

_t("str_punctuation",
   ["Wie entferne ich Satzzeichen aus einem String?",
    "satzzeichen löschen python",
    "Wie lösche ich bestimmte Zeichen aus einem Text?",
    "punctuation entfernen python"],
   ["How do I remove punctuation from a string?",
    "delete punctuation python",
    "How do I delete certain characters from a text?",
    "strip punctuation python"],
   r'''
import string

text = "«Hallo, Welt! Wie geht's?§Hello, world! How's it going?»"
table = str.maketrans("", "", string.punctuation)
print(text.translate(table))  # «Hallo Welt Wie gehts§Hello world Hows it going»
''',
   "`str.maketrans(\"\", \"\", zeichen)` baut eine Tabelle, die alle angegebenen Zeichen löscht, und `translate()` "
   "wendet sie in einem Durchgang an. `string.punctuation` enthält die ASCII-Satzzeichen, typografische "
   "Anführungszeichen wie „ und “ musst du bei Bedarf ergänzen.",
   "`str.maketrans(\"\", \"\", chars)` builds a table that deletes all given characters, and `translate()` applies it "
   "in a single pass. `string.punctuation` contains the ASCII punctuation; add typographic quotes like “ and ” "
   "yourself if needed.")

_t("str_title_capwords",
   ["Wie schreibe ich jedes Wort in einem Satz groß?",
    "jedes wort groß schreiben ohne fehler beim apostroph",
    "erster buchstabe jedes wortes groß python",
    "Warum macht title() aus geht's Geht'S?"],
   ["How do I capitalize every word in a sentence?",
    "title() turns it's into It'S",
    "first letter of every word uppercase python",
    "Why does title() turn don't into Don'T?"],
   r'''
import string

text = "«wie geht's dir§it's late, don't wait»"
print(text.title())  # «Wie Geht'S Dir§It'S Late, Don'T Wait»
print(string.capwords(text))  # «Wie Geht's Dir§It's Late, Don't Wait»
''',
   "`title()` behandelt jeden Buchstaben nach einem Nicht-Buchstaben als Wortanfang, deshalb wird das s nach dem "
   "Apostroph groß. `string.capwords()` trennt nur an Leerzeichen und liefert hier das erwartete Ergebnis.",
   "`title()` treats every letter after a non-letter as the start of a word, which is why the letter after the "
   "apostrophe becomes uppercase. `string.capwords()` only splits on whitespace and gives the expected result here.")

_t("str_casefold",
   ["Wie vergleiche ich zwei Strings ohne Groß- und Kleinschreibung?",
    "strings case insensitive vergleichen python",
    "Was ist der Unterschied zwischen lower() und casefold()?",
    "groß kleinschreibung beim vergleich ignorieren"],
   ["How do I compare two strings case-insensitively?",
    "case insensitive string comparison python",
    "What's the difference between lower() and casefold()?",
    "ignore case when comparing strings"],
   r'''
a = "Straße"
b = "STRASSE"

print(a.lower() == b.lower())  # False
print(a.casefold() == b.casefold())  # True
print("Python".casefold() == "PYTHON".casefold())  # True
''',
   "`casefold()` ist eine stärkere Form von `lower()` für Vergleiche und wandelt etwa „ß“ in „ss“ um. Für reine "
   "ASCII-Texte liefern beide dasselbe Ergebnis.",
   "`casefold()` is a stronger form of `lower()` meant for comparisons and turns, for example, the German \"ß\" "
   "into \"ss\". For plain ASCII text both give the same result.")

_t("str_removeprefix",
   ["Wie entferne ich ein Präfix von einem String?",
    "dateiendung vom string abschneiden python",
    "Warum entfernt lstrip mehr als ich will?",
    "removeprefix und removesuffix in python"],
   ["How do I remove a prefix from a string?",
    "cut off a file extension from a string python",
    "Why does lstrip remove more than I want?",
    "removeprefix removesuffix python"],
   r'''
filename = "IMG_summer.jpg"

print(filename.removeprefix("IMG_"))  # summer.jpg
print(filename.removesuffix(".jpg"))  # IMG_summer
print(repr("abcabc".lstrip("abc")))  # ''
''',
   "`removeprefix()` und `removesuffix()` (ab Python 3.9) entfernen genau diesen Text, falls er vorhanden ist. "
   "`lstrip(\"abc\")` dagegen entfernt jedes der Zeichen a, b und c, solange eines davon vorne steht.",
   "`removeprefix()` and `removesuffix()` (Python 3.9+) remove exactly that text if it is present. "
   "`lstrip(\"abc\")`, on the other hand, removes any of the characters a, b and c as long as one of them is at "
   "the front.",
   follow=[fu("Wie bekomme ich die Endung einer Datei richtig?", "How do I get a file's extension properly?",
              r'''
from pathlib import Path

path = Path("«fotos/urlaub.final.jpg§photos/holiday.final.jpg»")
print(path.suffix)  # .jpg
print(path.stem)  # «urlaub.final§holiday.final»
print(path.with_suffix(".png").name)  # «urlaub.final.png§holiday.final.png»
''',
              "Für Dateinamen ist `pathlib.Path` die bessere Wahl: `suffix` ist die letzte Endung, `stem` der Name "
              "ohne sie. `with_suffix()` tauscht die Endung aus.",
              "For file names, `pathlib.Path` is the better choice: `suffix` is the last extension and `stem` the "
              "name without it. `with_suffix()` swaps the extension.")])

_t("str_immutable",
   ["Wie ändere ich ein einzelnes Zeichen in einem String?",
    "string item assignment fehler python",
    "Warum kann ich text[0] = 'X' nicht machen?",
    "buchstaben in einem string austauschen"],
   ["How do I change a single character in a string?",
    "string item assignment error python",
    "Why can't I do text[0] = 'X'?",
    "swap a letter in a string"],
   r'''
word = "«Haus§house»"
word = "M" + word[1:]
print(word)  # «Maus§Mouse»

letters = list("«Rasen§cable»")
letters[0] = "«H§t»"
print("".join(letters))  # «Hasen§table»
''',
   "Strings sind in Python unveränderlich, `word[0] = \"M\"` löst deshalb einen `TypeError` aus. Du baust "
   "stattdessen einen neuen String, per Slicing oder über eine Liste, die du am Ende mit `join()` zusammensetzt.",
   "Strings are immutable in Python, so `word[0] = \"M\"` raises a `TypeError`. Instead you build a new string, "
   "either with slicing or via a list that you join back together at the end.")

_t("str_encode",
   ["Wie wandle ich einen String in Bytes um?",
    "encode und decode in python",
    "Warum ist len() eines Strings anders als die Anzahl der Bytes?",
    "text als utf-8 bytes speichern python"],
   ["How do I convert a string to bytes?",
    "encode and decode in python",
    "Why is len() of a string different from the number of bytes?",
    "utf-8 bytes python"],
   r'''
text = "Grüße"
data = text.encode("utf-8")

print(data)  # b'Gr\xc3\xbc\xc3\x9fe'
print(len(text), len(data))  # 5 7
print(data.decode("utf-8"))  # Grüße
''',
   "`encode()` macht aus Text Bytes, `decode()` wieder Text, und beide Seiten müssen dieselbe Kodierung verwenden. "
   "In UTF-8 brauchen Zeichen wie „ü“ und „ß“ zwei Bytes, deshalb sind es 7 Bytes für 5 Zeichen.",
   "`encode()` turns text into bytes and `decode()` turns them back into text; both sides must use the same "
   "encoding. In UTF-8, characters like \"ü\" and \"ß\" take two bytes, which is why 5 characters become 7 bytes.")

_t("str_blank",
   ["Wie prüfe ich, ob ein String leer ist oder nur Leerzeichen enthält?",
    "leeren string prüfen python",
    "string nur whitespace erkennen",
    "Wie erkenne ich eine leere Eingabe?"],
   ["How do I check if a string is empty or only whitespace?",
    "check for an empty string python",
    "detect a whitespace-only string",
    "How do I detect empty input?"],
   r'''
def is_blank(text: str | None) -> bool:
    return text is None or not text.strip()


print(is_blank(""))  # True
print(is_blank("   "))  # True
print(is_blank(" a "))  # False
print(is_blank(None))  # True
''',
   "Ein leerer String ist falsch, deshalb prüft `not text.strip()` gleichzeitig auf leer und auf reinen Leerraum. "
   "Die Prüfung auf `None` steht zuerst, weil `None.strip()` einen `AttributeError` auslösen würde.",
   "An empty string is falsy, so `not text.strip()` checks for empty and whitespace-only at the same time. The "
   "`None` check comes first because `None.strip()` would raise an `AttributeError`.")

_t("str_wrap",
   ["Wie breche ich einen langen Text auf eine feste Breite um?",
    "text umbrechen python",
    "zeilenlänge begrenzen python textwrap",
    "Wie kürze ich einen langen Text mit Auslassungspunkten?"],
   ["How do I wrap a long text to a fixed width?",
    "wrap text python",
    "limit line length python textwrap",
    "How do I shorten a long text with an ellipsis?"],
   r'''
import textwrap

text = (
    "«Python ist eine Programmiersprache, die Wert auf§Python is a programming language that puts a» "
    "«gut lesbaren Code legt.§strong focus on readable code.»"
)

print(textwrap.fill(text, width=30))
print(textwrap.shorten(text, width=30, placeholder="..."))
# «Ausgabe§Output»:
# «Python ist eine§Python is a programming»
# «Programmiersprache, die Wert§language that puts a strong»
# «auf gut lesbaren Code legt.§focus on readable code.»
# «Python ist eine...§Python is a programming...»
''',
   "`textwrap.fill()` bricht an Wortgrenzen um, sodass keine Zeile länger als `width` Zeichen ist. `shorten()` kürzt "
   "den Text auf die Breite und hängt den Platzhalter an.",
   "`textwrap.fill()` wraps at word boundaries so that no line is longer than `width` characters. `shorten()` cuts "
   "the text down to the width and appends the placeholder.")

_t("str_char_loop",
   ["Wie gehe ich einen String Zeichen für Zeichen durch?",
    "über buchstaben eines strings iterieren",
    "for schleife über einen string",
    "Wie zähle ich Groß- und Kleinbuchstaben in einem Text?"],
   ["How do I go through a string character by character?",
    "iterate over the letters of a string",
    "for loop over a string",
    "How do I count uppercase and lowercase letters in a text?"],
   r'''
text = "«Hallo Welt§Hello World»"
upper = 0
lower = 0

for char in text:
    if char.isupper():
        upper += 1
    elif char.islower():
        lower += 1

print(upper, lower)  # 2 «7§8»
''',
   "Ein String ist iterierbar, die for-Schleife liefert also nacheinander jedes Zeichen. `isupper()` und `islower()` "
   "prüfen einzelne Zeichen, Leerzeichen zählen bei keinem von beiden.",
   "A string is iterable, so the for loop yields every character in turn. `isupper()` and `islower()` check single "
   "characters, and spaces count for neither.")


# ============================================================================ Listen
_kat("listen")

_t("list_basics",
   ["Wie erstelle ich eine Liste und füge Elemente hinzu?",
    "element zu liste hinzufügen python",
    "Was ist der Unterschied zwischen append und extend?",
    "liste in python anlegen"],
   ["How do I create a list and add elements?",
    "add an element to a list python",
    "What's the difference between append and extend?",
    "create a list in python"],
   r'''
fruits = ["«Apfel§apple»", "«Banane§banana»"]
fruits.append("«Kirsche§cherry»")
fruits.insert(0, "«Mango§mango»")
fruits.extend(["«Kiwi§kiwi»", "«Pflaume§plum»"])

print(fruits)  # «['Mango', 'Apfel', 'Banane', 'Kirsche', 'Kiwi', 'Pflaume']§['mango', 'apple', 'banana', 'cherry', 'kiwi', 'plum']»
print(len(fruits))  # 6
''',
   "`append()` hängt ein einzelnes Element an, `insert(i, x)` fügt es an Position `i` ein und `extend()` hängt alle "
   "Elemente einer anderen Liste an. Mit `append([\"a\", \"b\"])` würdest du dagegen eine Liste in der Liste bekommen.",
   "`append()` adds a single element at the end, `insert(i, x)` inserts it at position `i` and `extend()` appends "
   "all elements of another list. `append([\"a\", \"b\"])`, by contrast, would put a list inside the list.")

_t("list_remove",
   ["Wie entferne ich ein Element aus einer Liste?",
    "element aus liste löschen python",
    "Was ist der Unterschied zwischen remove, pop und del?",
    "letztes element einer liste entfernen"],
   ["How do I remove an element from a list?",
    "delete an item from a list python",
    "What's the difference between remove, pop and del?",
    "remove the last element of a list"],
   r'''
numbers = [10, 20, 30, 20, 40]

numbers.remove(20)
print(numbers)  # [10, 30, 20, 40]

last = numbers.pop()
print(last, numbers)  # 40 [10, 30, 20]

del numbers[0]
print(numbers)  # [30, 20]
''',
   "`remove(x)` löscht das erste Element mit dem Wert `x`, `pop()` entfernt das letzte (oder mit `pop(i)` das an "
   "Position `i`) und gibt es zurück. `del liste[i]` löscht per Index, ohne etwas zurückzugeben.",
   "`remove(x)` deletes the first element with the value `x`, `pop()` removes the last one (or the one at position "
   "`i` with `pop(i)`) and returns it. `del list[i]` deletes by index without returning anything.",
   follow=[fu("Und wie entferne ich alle Vorkommen eines Werts?", "And how do I remove every occurrence of a value?",
              r'''
numbers = [10, 20, 30, 20, 40]
numbers = [n for n in numbers if n != 20]
print(numbers)  # [10, 30, 40]
''',
              "Eine List Comprehension baut eine neue Liste ohne die unerwünschten Werte. Das ist sicherer, als "
              "während einer Schleife über dieselbe Liste Elemente zu löschen.",
              "A list comprehension builds a new list without the unwanted values. That is safer than deleting "
              "elements while looping over the same list.")])

_t("list_sort",
   ["Wie sortiere ich eine Liste in Python?",
    "liste absteigend sortieren",
    "Was ist der Unterschied zwischen sort() und sorted()?",
    "zahlen in einer liste sortieren python"],
   ["How do I sort a list in Python?",
    "sort a list in descending order",
    "What's the difference between sort() and sorted()?",
    "sort numbers in a list python"],
   r'''
numbers = [5, 2, 9, 1, 7]

print(sorted(numbers))  # [1, 2, 5, 7, 9]
print(numbers)  # [5, 2, 9, 1, 7]

numbers.sort(reverse=True)
print(numbers)  # [9, 7, 5, 2, 1]
''',
   "`sorted()` gibt eine neue sortierte Liste zurück und lässt das Original unverändert, `liste.sort()` sortiert an "
   "Ort und Stelle und gibt `None` zurück. `reverse=True` sortiert absteigend.",
   "`sorted()` returns a new sorted list and leaves the original unchanged, while `list.sort()` sorts in place and "
   "returns `None`. `reverse=True` sorts in descending order.",
   follow=[fu("Und wie sortiere ich Wörter ohne Rücksicht auf Groß- und Kleinschreibung?",
              "And how do I sort words ignoring upper and lower case?",
              r'''
words = ["banana", "Apple", "cherry"]
print(sorted(words))  # ['Apple', 'banana', 'cherry']
print(sorted(words, key=str.lower, reverse=True))  # ['cherry', 'banana', 'Apple']
''',
              "Standardmäßig kommen Großbuchstaben vor Kleinbuchstaben. Mit `key=str.lower` vergleicht `sorted()` die "
              "kleingeschriebene Form, behält aber die Originalwörter.",
              "By default uppercase letters sort before lowercase ones. With `key=str.lower`, `sorted()` compares the "
              "lowercase form but keeps the original words.")])

_t("list_reverse",
   ["Wie drehe ich eine Liste um?",
    "liste umkehren python",
    "Wie gehe ich eine Liste rückwärts durch?",
    "reihenfolge einer liste umdrehen"],
   ["How do I reverse a list?",
    "reverse a list python",
    "How do I loop over a list backwards?",
    "flip the order of a list"],
   r'''
numbers = [1, 2, 3, 4]

print(numbers[::-1])  # [4, 3, 2, 1]
print(numbers)  # [1, 2, 3, 4]

numbers.reverse()
print(numbers)  # [4, 3, 2, 1]

for n in reversed([1, 2, 3]):
    print(n, end=" ")
print()
''',
   "`[::-1]` erzeugt eine umgedrehte Kopie, `reverse()` dreht die Liste selbst um. `reversed()` liefert die Elemente "
   "rückwärts für eine Schleife, ohne eine neue Liste anzulegen.",
   "`[::-1]` creates a reversed copy, while `reverse()` reverses the list itself. `reversed()` yields the elements "
   "backwards for a loop without creating a new list.")

_t("list_search",
   ["Wie prüfe ich, ob ein Element in einer Liste ist?",
    "position eines elements in einer liste finden",
    "index von einem wert in liste python",
    "Wie oft kommt ein Wert in einer Liste vor?"],
   ["How do I check if an element is in a list?",
    "find the position of an element in a list",
    "index of a value in a list python",
    "How often does a value appear in a list?"],
   r'''
colors = ["«rot§red»", "«grün§green»", "«blau§blue»", "«grün§green»"]

print("«blau§blue»" in colors)  # True
print(colors.index("«grün§green»"))  # 1
print(colors.count("«grün§green»"))  # 2

if "«gelb§yellow»" in colors:
    print(colors.index("«gelb§yellow»"))
else:
    print("«nicht vorhanden§not found»")  # «nicht vorhanden§not found»
''',
   "`in` prüft, ob der Wert vorkommt, `index()` liefert die erste Position und `count()` die Anzahl. Weil `index()` "
   "bei fehlenden Werten einen `ValueError` auslöst, prüfst du vorher mit `in`.",
   "`in` checks whether the value occurs, `index()` returns its first position and `count()` the number of "
   "occurrences. Since `index()` raises a `ValueError` for missing values, check with `in` first.")

_t("list_slicing",
   ["Wie bekomme ich die ersten drei Elemente einer Liste?",
    "slicing bei listen python",
    "letzten zwei elemente einer liste",
    "Wie nehme ich nur jedes zweite Element einer Liste?"],
   ["How do I get the first three elements of a list?",
    "slicing lists python",
    "last two elements of a list",
    "How do I take only every second element of a list?"],
   r'''
numbers = [10, 20, 30, 40, 50, 60]

print(numbers[:3])  # [10, 20, 30]
print(numbers[-2:])  # [50, 60]
print(numbers[1:4])  # [20, 30, 40]
print(numbers[::2])  # [10, 30, 50]
print(numbers[10:])  # []
''',
   "Slices funktionieren bei Listen genauso wie bei Strings: `[start:stop:step]`, wobei `stop` nicht mehr dazugehört. "
   "Anders als ein einzelner Index löst ein Slice außerhalb der Liste keinen Fehler aus, sondern liefert eine leere Liste.",
   "Slices work on lists just like on strings: `[start:stop:step]`, where `stop` is not included. Unlike a single "
   "index, a slice beyond the end of the list doesn't raise an error but returns an empty list.")

_t("list_copy",
   ["Warum ändert sich meine zweite Liste mit, wenn ich die erste ändere?",
    "liste kopieren python",
    "Was ist der Unterschied zwischen flacher und tiefer Kopie?",
    "b = a liste ändert beide"],
   ["Why does my second list change when I change the first one?",
    "copy a list python",
    "What's the difference between a shallow and a deep copy?",
    "b = a list changes both"],
   r'''
import copy

a = [1, 2, 3]
b = a
b.append(4)
print(a)  # [1, 2, 3, 4]

c = a.copy()
c.append(5)
print(a, c)  # [1, 2, 3, 4] [1, 2, 3, 4, 5]

nested = [[1, 2], [3, 4]]
deep = copy.deepcopy(nested)
deep[0].append(99)
print(nested)  # [[1, 2], [3, 4]]
''',
   "`b = a` kopiert nichts, sondern gibt derselben Liste einen zweiten Namen. `a.copy()` oder `a[:]` erzeugt eine "
   "flache Kopie, und für verschachtelte Listen brauchst du `copy.deepcopy()`, damit auch die inneren Listen kopiert "
   "werden.",
   "`b = a` doesn't copy anything; it gives the same list a second name. `a.copy()` or `a[:]` creates a shallow "
   "copy, and for nested lists you need `copy.deepcopy()` so the inner lists are copied as well.")

_t("list_flatten",
   ["Wie mache ich aus einer verschachtelten Liste eine flache Liste?",
    "liste von listen flach machen python",
    "flatten list python",
    "Wie verbinde ich mehrere Listen in einer Liste zu einer?"],
   ["How do I turn a nested list into a flat list?",
    "flatten a list of lists python",
    "flatten nested list in python",
    "How do I merge several lists inside a list into one?"],
   r'''
from itertools import chain

nested = [[1, 2], [3, 4, 5], [6]]

flat = [x for sublist in nested for x in sublist]
print(flat)  # [1, 2, 3, 4, 5, 6]
print(list(chain.from_iterable(nested)))  # [1, 2, 3, 4, 5, 6]
''',
   "In der Comprehension stehen die Schleifen in derselben Reihenfolge wie bei verschachtelten for-Schleifen: erst "
   "die äußere, dann die innere. `itertools.chain.from_iterable()` macht dasselbe ohne Zwischenliste.",
   "In the comprehension the loops appear in the same order as nested for loops: first the outer one, then the inner "
   "one. `itertools.chain.from_iterable()` does the same without an intermediate list.",
   follow=[fu("Und bei beliebig tiefer Verschachtelung?", "And for arbitrarily deep nesting?",
              r'''
def flatten(items: list) -> list:
    result = []
    for item in items:
        if isinstance(item, list):
            result.extend(flatten(item))
        else:
            result.append(item)
    return result


print(flatten([1, [2, [3, [4]], 5]]))  # [1, 2, 3, 4, 5]
''',
              "Die Funktion ruft sich für jede innere Liste selbst auf und sammelt die Ergebnisse. So spielt die Tiefe "
              "der Verschachtelung keine Rolle.",
              "The function calls itself for every inner list and collects the results. That way the depth of the "
              "nesting doesn't matter.")])

_t("list_chunks",
   ["Wie teile ich eine Liste in Stücke mit je n Elementen?",
    "liste in gleich große teile aufteilen",
    "chunks einer liste python",
    "Wie zerlege ich eine Liste in Dreiergruppen?"],
   ["How do I split a list into chunks of n elements?",
    "split a list into equal parts",
    "chunks of a list python",
    "How do I break a list into groups of three?"],
   r'''
def chunks(items: list, size: int) -> list[list]:
    return [items[i:i + size] for i in range(0, len(items), size)]


print(chunks([1, 2, 3, 4, 5, 6, 7], 3))  # [[1, 2, 3], [4, 5, 6], [7]]
''',
   "`range(0, len(items), size)` liefert die Startpositionen 0, 3, 6 und so weiter, und jeder Slice nimmt `size` "
   "Elemente ab dort. Das letzte Stück ist kürzer, wenn die Länge nicht aufgeht.",
   "`range(0, len(items), size)` yields the start positions 0, 3, 6 and so on, and each slice takes `size` elements "
   "from there. The last chunk is shorter if the length doesn't divide evenly.")

_t("list_max_index",
   ["Wie finde ich die Position des größten Elements in einer Liste?",
    "index des maximums python",
    "an welcher stelle steht die größte zahl",
    "argmax ohne numpy"],
   ["How do I find the position of the largest element in a list?",
    "index of the maximum python",
    "at which position is the largest number",
    "argmax without numpy"],
   r'''
scores = [72, 95, 88, 95, 60]

best = max(range(len(scores)), key=scores.__getitem__)
print(best)  # 1
print(scores.index(max(scores)))  # 1
''',
   "`max()` mit `key` vergleicht die Indizes anhand der Werte und liefert bei Gleichstand den ersten. Kürzer, aber mit "
   "zwei Durchläufen, ist `scores.index(max(scores))`.",
   "`max()` with `key` compares the indices by their values and returns the first one on a tie. Shorter, but with "
   "two passes, is `scores.index(max(scores))`.")

_t("list_2d_grid",
   ["Wie erstelle ich eine zweidimensionale Liste?",
    "matrix als liste von listen python",
    "Warum ändert sich bei [[0]*3]*3 jede Zeile?",
    "spielfeld 3x3 als liste"],
   ["How do I create a two-dimensional list?",
    "matrix as a list of lists python",
    "Why does every row change with [[0]*3]*3?",
    "3x3 game board as a list"],
   r'''
grid = [[0] * 3 for _ in range(3)]
grid[0][1] = 5
print(grid)  # [[0, 5, 0], [0, 0, 0], [0, 0, 0]]

wrong = [[0] * 3] * 3
wrong[0][1] = 5
print(wrong)  # [[0, 5, 0], [0, 5, 0], [0, 5, 0]]
''',
   "Die Comprehension erzeugt für jede Zeile eine eigene Liste. `[[0] * 3] * 3` enthält dagegen dreimal dieselbe "
   "Zeile, deshalb wirkt eine Änderung überall.",
   "The comprehension creates a separate list for every row. `[[0] * 3] * 3`, on the other hand, contains the same "
   "row three times, which is why a change shows up everywhere.")

_t("any_all",
   ["Wie prüfe ich, ob mindestens ein Element eine Bedingung erfüllt?",
    "Wofür sind any und all da?",
    "sind alle zahlen in einer liste positiv",
    "Wie teste ich, ob alle Elemente einer Liste wahr sind?"],
   ["How do I check if at least one element meets a condition?",
    "any and all in python",
    "are all numbers in a list positive",
    "How do I test whether all elements of a list are true?"],
   r'''
numbers = [3, 8, -2, 5]

print(any(n < 0 for n in numbers))  # True
print(all(n > 0 for n in numbers))  # False
print(all([]))  # True
''',
   "`any()` ist wahr, sobald ein Element zutrifft, `all()` nur, wenn alle zutreffen; beide hören auf, sobald das "
   "Ergebnis feststeht. Für eine leere Liste liefert `all()` wahr und `any()` falsch.",
   "`any()` is true as soon as one element matches and `all()` only if every element matches; both stop as soon as "
   "the result is known. For an empty list, `all()` returns true and `any()` false.")

_t("list_second_largest",
   ["Wie finde ich die zweitgrößte Zahl in einer Liste?",
    "zweitgrößter wert python",
    "die drei größten zahlen einer liste",
    "top 3 werte aus liste python"],
   ["How do I find the second largest number in a list?",
    "second largest value python",
    "the three largest numbers in a list",
    "top 3 values from a list python"],
   r'''
import heapq

numbers = [4, 9, 2, 9, 7, 5]

unique = sorted(set(numbers), reverse=True)
print(unique[1])  # 7
print(heapq.nlargest(3, numbers))  # [9, 9, 7]
''',
   "Über `set()` fallen doppelte Werte weg, sodass die zweite 9 nicht als zweitgrößte Zahl zählt. `heapq.nlargest()` "
   "liefert die n größten Werte samt Duplikaten, ohne die ganze Liste sortieren zu müssen.",
   "Using `set()` drops duplicate values, so the second 9 doesn't count as the second largest number. "
   "`heapq.nlargest()` returns the n largest values including duplicates without sorting the whole list.")

_t("list_rotate",
   ["Wie rotiere ich eine Liste um k Stellen?",
    "liste verschieben python",
    "elemente einer liste nach rechts rotieren",
    "Wie schiebe ich das erste Element ans Ende?"],
   ["How do I rotate a list by k positions?",
    "shift a list python",
    "rotate the elements of a list to the right",
    "How do I move the first element to the end?"],
   r'''
def rotate(items: list, k: int) -> list:
    if not items:
        return []
    k %= len(items)
    return items[-k:] + items[:-k]


print(rotate([1, 2, 3, 4, 5], 2))  # [4, 5, 1, 2, 3]
print(rotate([1, 2, 3, 4, 5], -1))  # [2, 3, 4, 5, 1]
print(rotate([1, 2, 3], 3))  # [1, 2, 3]
''',
   "`k %= len(items)` macht aus großen oder negativen Werten eine gültige Verschiebung, ein positives `k` rotiert "
   "nach rechts. Für häufiges Rotieren ist `collections.deque.rotate()` schneller.",
   "`k %= len(items)` turns large or negative values into a valid shift, and a positive `k` rotates to the right. For "
   "frequent rotations, `collections.deque.rotate()` is faster.")

_t("bisect_insort",
   ["Wie füge ich ein Element in eine sortierte Liste ein, ohne neu zu sortieren?",
    "bisect modul python",
    "in sortierte liste einfügen python",
    "Wie finde ich schnell die Einfügeposition in einer sortierten Liste?"],
   ["How do I insert an element into a sorted list without re-sorting?",
    "bisect module python",
    "insert into a sorted list python",
    "How do I quickly find the insertion point in a sorted list?"],
   r'''
import bisect

numbers = [1, 3, 5, 7]
bisect.insort(numbers, 4)
print(numbers)  # [1, 3, 4, 5, 7]
print(bisect.bisect_left(numbers, 5))  # 3
''',
   "`bisect` sucht die Position per binärer Suche in O(log n), `insort()` fügt den Wert dort ein, sodass die Liste "
   "sortiert bleibt. `bisect_left()` liefert nur die Position, an der der Wert eingefügt würde.",
   "`bisect` finds the position with a binary search in O(log n), and `insort()` inserts the value there so the list "
   "stays sorted. `bisect_left()` only returns the position where the value would be inserted.")

_t("list_stack",
   ["Wie benutze ich eine Liste als Stack?",
    "stapel in python",
    "lifo struktur python liste",
    "push und pop mit einer liste"],
   ["How do I use a list as a stack?",
    "stack in python",
    "lifo structure with a python list",
    "push and pop with a list"],
   r'''
stack: list[str] = []
stack.append("«erste§first»")
stack.append("«zweite§second»")
stack.append("«dritte§third»")

print(stack.pop())  # «dritte§third»
print(stack[-1])  # «zweite§second»
print(len(stack))  # 2
''',
   "`append()` legt oben drauf und `pop()` nimmt das zuletzt hinzugefügte Element wieder herunter, beides in "
   "konstanter Zeit. `stack[-1]` zeigt das oberste Element, ohne es zu entfernen.",
   "`append()` pushes onto the top and `pop()` takes off the most recently added element, both in constant time. "
   "`stack[-1]` shows the top element without removing it.")


# ============================================================================ Dictionaries
_kat("dicts")

_t("dict_basics",
   ["Wie erstelle ich ein Dictionary in Python?",
    "dict anlegen und werte hinzufügen",
    "Wie greife ich auf einen Wert im Dictionary zu?",
    "schlüssel wert paare python"],
   ["How do I create a dictionary in Python?",
    "create a dict and add values",
    "How do I access a value in a dictionary?",
    "key value pairs python"],
   r'''
person = {"name": "Anna", "age": 30}

person["city"] = "«Hamburg§Boston»"
person["age"] = 31
print(person["name"])  # Anna
print(person)  # {'name': 'Anna', 'age': 31, 'city': '«Hamburg§Boston»'}
print(len(person))  # 3
''',
   "Ein Dictionary ordnet Schlüsseln Werte zu; mit `person[\"city\"] = ...` legst du einen Eintrag an oder "
   "überschreibst ihn. Seit Python 3.7 bleibt die Einfügereihenfolge erhalten.",
   "A dictionary maps keys to values; `person[\"city\"] = ...` creates an entry or overwrites it. Since Python 3.7 "
   "the insertion order is preserved.")

_t("dict_get",
   ["Wie vermeide ich einen KeyError beim Zugriff auf ein Dictionary?",
    "dict get mit standardwert",
    "Was macht dict.get() in Python?",
    "wert aus dict holen wenn schlüssel fehlt"],
   ["How do I avoid a KeyError when accessing a dictionary?",
    "dict get with a default value",
    "What does dict.get() do in Python?",
    "get a value from a dict when the key is missing"],
   r'''
prices = {"«apfel§apple»": 0.5, "«brot§bread»": 2.2}

print(prices.get("«apfel§apple»"))  # 0.5
print(prices.get("«milch§milk»"))  # None
print(prices.get("«milch§milk»", 0.0))  # 0.0
print("«milch§milk»" in prices)  # False
''',
   "`get()` gibt `None` oder den angegebenen Standardwert zurück, wenn der Schlüssel fehlt, statt einen `KeyError` "
   "auszulösen. Mit `in` prüfst du vorher, ob ein Schlüssel existiert.",
   "`get()` returns `None` or the given default if the key is missing instead of raising a `KeyError`. Use `in` to "
   "check beforehand whether a key exists.")

_t("dict_iterate",
   ["Wie gehe ich durch alle Einträge eines Dictionarys?",
    "Wie laufe ich mit einer Schleife durch ein Dictionary?",
    "schlüssel und werte gleichzeitig ausgeben python",
    "items keys values python"],
   ["How do I loop over all entries of a dictionary?",
    "iterate a dict in a for loop",
    "print keys and values at the same time python",
    "items keys values in python"],
   r'''
stock = {"«Äpfel§apples»": 12, "«Birnen§pears»": 5, "«Kiwis§kiwis»": 0}

for item, amount in stock.items():
    print(f"{item}: {amount}")

print(list(stock.keys()))  # «['Äpfel', 'Birnen', 'Kiwis']§['apples', 'pears', 'kiwis']»
print(sum(stock.values()))  # 17
''',
   "`items()` liefert Paare aus Schlüssel und Wert, die du direkt in zwei Variablen entpackst. `keys()` und `values()` "
   "geben nur die Schlüssel oder nur die Werte zurück.",
   "`items()` yields key-value pairs that you unpack directly into two variables. `keys()` and `values()` return only "
   "the keys or only the values.")

_t("dict_delete",
   ["Wie lösche ich einen Eintrag aus einem Dictionary?",
    "schlüssel aus dict entfernen python",
    "dict pop mit standardwert",
    "Wie entferne ich einen Key, ohne dass ein Fehler kommt?"],
   ["How do I delete an entry from a dictionary?",
    "remove a key from a dict python",
    "dict pop with a default",
    "How do I remove a key without getting an error?"],
   r'''
config = {"debug": True, "port": 8080, "host": "localhost"}

del config["debug"]
port = config.pop("port")
print(port, config)  # 8080 {'host': 'localhost'}
print(config.pop("timeout", None))  # None
''',
   "`del` löscht einen vorhandenen Schlüssel, `pop()` entfernt ihn und gibt den Wert zurück. Mit einem zweiten "
   "Argument wie `pop(\"timeout\", None)` gibt es keinen `KeyError`, wenn der Schlüssel fehlt.",
   "`del` deletes an existing key, and `pop()` removes it and returns the value. With a second argument such as "
   "`pop(\"timeout\", None)` there's no `KeyError` if the key is missing.")

_t("dict_merge",
   ["Wie füge ich zwei Dictionaries zusammen?",
    "dicts mergen python",
    "zwei dictionaries kombinieren",
    "Was macht der | Operator bei Dictionaries?"],
   ["How do I merge two dictionaries?",
    "merge dicts python",
    "combine two dictionaries",
    "What does the | operator do with dictionaries?"],
   r'''
defaults = {"theme": "light", "font_size": 12}
user = {"font_size": 16, "language": "«de§en»"}

settings = defaults | user
print(settings)  # {'theme': 'light', 'font_size': 16, 'language': '«de§en»'}

defaults.update(user)
print(defaults == settings)  # True
''',
   "`a | b` (ab Python 3.9) erzeugt ein neues Dictionary, bei gleichen Schlüsseln gewinnt der Wert von rechts. "
   "`update()` ändert dagegen das linke Dictionary direkt.",
   "`a | b` (Python 3.9+) creates a new dictionary, and for duplicate keys the value from the right wins. "
   "`update()`, on the other hand, modifies the left dictionary in place.")

_t("dict_sort_by_value",
   ["Wie sortiere ich ein Dictionary nach den Werten?",
    "dict nach value sortieren python",
    "dictionary absteigend nach werten ordnen",
    "Wie bekomme ich die Einträge mit den höchsten Werten zuerst?"],
   ["How do I sort a dictionary by its values?",
    "sort dict by value python",
    "order a dictionary by values descending",
    "How do I get the entries with the highest values first?"],
   r'''
scores = {"Anna": 82, "Ben": 95, "Lena": 78}

ranking = sorted(scores.items(), key=lambda item: item[1], reverse=True)
print(ranking)  # [('Ben', 95), ('Anna', 82), ('Lena', 78)]
print(dict(ranking))  # {'Ben': 95, 'Anna': 82, 'Lena': 78}
''',
   "`sorted()` auf `items()` liefert eine Liste von Paaren, und `key=lambda item: item[1]` sortiert nach dem Wert. "
   "`dict()` macht daraus wieder ein Dictionary, das diese Reihenfolge behält.",
   "`sorted()` on `items()` returns a list of pairs, and `key=lambda item: item[1]` sorts by the value. `dict()` turns "
   "it back into a dictionary that keeps this order.")

_t("dict_invert",
   ["Wie vertausche ich Schlüssel und Werte in einem Dictionary?",
    "dict umkehren python",
    "keys und values tauschen",
    "Wie finde ich den Schlüssel zu einem Wert?"],
   ["How do I swap keys and values in a dictionary?",
    "invert a dict python",
    "swap keys and values",
    "How do I find the key for a given value?"],
   r'''
codes = {"«de§en»": 49, "fr": 33, "it": 39}

by_number = {number: code for code, number in codes.items()}
print(by_number)  # {49: '«de§en»', 33: 'fr', 39: 'it'}
print(by_number[33])  # fr
''',
   "Die Dict Comprehension baut ein neues Dictionary mit vertauschten Rollen. Kommen Werte mehrfach vor, bleibt nur "
   "der letzte Schlüssel übrig, weil Schlüssel eindeutig sein müssen.",
   "The dict comprehension builds a new dictionary with the roles swapped. If values occur more than once, only the "
   "last key survives because keys must be unique.")

_t("dict_group",
   ["Wie gruppiere ich Wörter nach ihrem Anfangsbuchstaben?",
    "liste in dict gruppieren python",
    "Was macht setdefault bei Dictionaries?",
    "elemente nach eigenschaft gruppieren"],
   ["How do I group words by their first letter?",
    "group a list into a dict python",
    "What does setdefault do with dictionaries?",
    "group elements by a property"],
   r'''
words = [«"Apfel", "Banane", "Avocado", "Birne", "Clementine"§"apple", "banana", "avocado", "blueberry", "cherry"»]
groups: dict[str, list[str]] = {}

for word in words:
    groups.setdefault(word[0], []).append(word)

print(groups)  # «{'A': ['Apfel', 'Avocado'], 'B': ['Banane', 'Birne'], 'C': ['Clementine']}§{'a': ['apple', 'avocado'], 'b': ['banana', 'blueberry'], 'c': ['cherry']}»
''',
   "`setdefault(key, [])` legt beim ersten Auftreten eine leere Liste an und gibt sonst die vorhandene zurück, an die "
   "`append()` dann anhängt. Noch kürzer geht es mit `collections.defaultdict(list)`.",
   "`setdefault(key, [])` creates an empty list the first time a key appears and otherwise returns the existing one, "
   "which `append()` then adds to. `collections.defaultdict(list)` makes it even shorter.")

_t("dict_nested",
   ["Wie greife ich auf verschachtelte Dictionaries zu?",
    "dict in dict python",
    "verschachtelte daten sicher auslesen",
    "Wie vermeide ich Fehler bei tief verschachtelten Dicts?"],
   ["How do I access nested dictionaries?",
    "dict inside a dict python",
    "read nested data safely",
    "How do I avoid errors with deeply nested dicts?"],
   r'''
user = {
    "name": "Ben",
    "address": {"city": "«Leipzig§Denver»", "zip": "«04109§80202»"},
}

print(user["address"]["city"])  # «Leipzig§Denver»
print(user.get("contact", {}).get("email", "«keine§none»"))  # «keine§none»
''',
   "Mehrere eckige Klammern hintereinander greifen Ebene für Ebene zu. Ist eine Ebene optional, verkettest du "
   "`get()` mit einem leeren Dictionary als Standardwert.",
   "Several square brackets in a row go down level by level. If a level is optional, chain `get()` calls with an "
   "empty dictionary as the default.")

_t("dict_count_manual",
   ["Wie zähle ich mit einem Dictionary, wie oft jedes Wort vorkommt?",
    "häufigkeit zählen mit dict python",
    "wörter zählen ohne counter",
    "Wie erhöhe ich einen Zähler im Dictionary?"],
   ["How do I count with a dictionary how often each word appears?",
    "count frequencies with a dict python",
    "count words without counter",
    "How do I increment a counter in a dictionary?"],
   r'''
text = "«der hund und der ball und der baum§the dog and the ball and the tree»"
counts: dict[str, int] = {}

for word in text.split():
    counts[word] = counts.get(word, 0) + 1

print(counts)  # «{'der': 3, 'hund': 1, 'und': 2, 'ball': 1, 'baum': 1}§{'the': 3, 'dog': 1, 'and': 2, 'ball': 1, 'tree': 1}»
''',
   "`counts.get(word, 0)` liefert beim ersten Auftreten 0, danach den bisherigen Stand, und `+ 1` erhöht ihn. Für "
   "genau diese Aufgabe gibt es auch `collections.Counter`.",
   "`counts.get(word, 0)` returns 0 the first time and the current count afterwards, and `+ 1` increments it. For "
   "exactly this task there is also `collections.Counter`.")

_t("dict_max_key",
   ["Wie finde ich den Schlüssel mit dem größten Wert in einem Dictionary?",
    "key mit maximalem value python",
    "welcher eintrag im dict hat den höchsten wert",
    "max über dictionary werte"],
   ["How do I find the key with the largest value in a dictionary?",
    "key with the max value python",
    "which dict entry has the highest value",
    "max over dictionary values"],
   r'''
sales = {"«Januar§January»": 120, "«Februar§February»": 340, "«März§March»": 210}

best = max(sales, key=sales.get)
print(best, sales[best])  # «Februar§February» 340
''',
   "`max()` über ein Dictionary geht die Schlüssel durch, und `key=sales.get` vergleicht sie anhand ihrer Werte. "
   "Bei einem leeren Dictionary hilft `default=None` gegen den `ValueError`.",
   "`max()` over a dictionary goes through the keys, and `key=sales.get` compares them by their values. For an empty "
   "dictionary, `default=None` prevents the `ValueError`.")

_t("dict_filter",
   ["Wie filtere ich ein Dictionary nach seinen Werten?",
    "nur bestimmte einträge aus dict behalten",
    "dict filtern python",
    "einträge mit wert über 100 behalten"],
   ["How do I filter a dictionary by its values?",
    "keep only some entries of a dict",
    "filter a dict in python",
    "keep entries with a value above 100"],
   r'''
prices = {"«Laptop§laptop»": 899, «"Maus"§"mouse"»: 25, «"Monitor"§"monitor"»: 199, «"Kabel"§"cable"»: 9}

expensive = {name: price for name, price in prices.items() if price > 100}
print(expensive)  # «{'Laptop': 899, 'Monitor': 199}§{'laptop': 899, 'monitor': 199}»
''',
   "Die Dict Comprehension übernimmt nur die Paare, bei denen die Bedingung hinter `if` zutrifft. Das Original bleibt "
   "dabei unverändert.",
   "The dict comprehension keeps only the pairs for which the condition after `if` is true. The original stays "
   "unchanged.")


# ============================================================================ Sets
_kat("sets")

_t("set_basics",
   ["Was ist ein Set in Python?",
    "menge in python erstellen",
    "Wie füge ich etwas zu einem Set hinzu?",
    "set add remove discard"],
   ["What is a set in Python?",
    "create a set in python",
    "How do I add something to a set?",
    "set add remove discard python"],
   r'''
values = [3, 1, 4, 1, 5]
numbers = set(values)
print(numbers)  # {1, 3, 4, 5}

numbers.add(9)
numbers.discard(1)
numbers.discard(42)
print(sorted(numbers))  # [3, 4, 5, 9]
print(4 in numbers)  # True

empty = set()
print(type(empty).__name__, type({}).__name__)  # set dict
''',
   "Ein Set speichert jeden Wert nur einmal und prüft mit `in` sehr schnell, ob ein Wert enthalten ist, hat aber keine "
   "feste Reihenfolge. `discard()` ignoriert fehlende Werte, während `remove()` einen `KeyError` auslöst, und eine "
   "leere Menge schreibst du als `set()`, weil `{}` ein leeres Dictionary ist.",
   "A set stores each value only once and checks very quickly with `in` whether a value is contained, but it has no "
   "fixed order. `discard()` ignores missing values while `remove()` raises a `KeyError`, and an empty set is written "
   "as `set()` because `{}` is an empty dictionary.")

_t("set_operations",
   ["Wie berechne ich Schnittmenge und Vereinigung zweier Mengen?",
    "set operationen python",
    "differenz zweier sets",
    "union intersection difference python"],
   ["How do I compute the intersection and union of two sets?",
    "set operations python",
    "difference of two sets",
    "union intersection difference in python"],
   r'''
a = {1, 2, 3, 4}
b = {3, 4, 5, 6}

print(a | b)  # {1, 2, 3, 4, 5, 6}
print(a & b)  # {3, 4}
print(a - b)  # {1, 2}
print(a ^ b)  # {1, 2, 5, 6}
''',
   "`|` ist die Vereinigung, `&` die Schnittmenge, `-` die Differenz und `^` die symmetrische Differenz, also alles, "
   "was nur in einer der beiden Mengen vorkommt. Statt der Operatoren gehen auch Methoden wie `a.union(b)`.",
   "`|` is the union, `&` the intersection, `-` the difference and `^` the symmetric difference, meaning everything "
   "that is in only one of the two sets. Instead of the operators you can also use methods like `a.union(b)`.")

_t("set_common",
   ["Wie finde ich die gemeinsamen Elemente zweier Listen?",
    "was haben zwei listen gemeinsam python",
    "doppelte elemente in zwei listen finden",
    "Welche Werte kommen in beiden Listen vor?"],
   ["How do I find the common elements of two lists?",
    "what do two lists have in common python",
    "find duplicates across two lists",
    "Which values appear in both lists?"],
   r'''
team_a = ["Anna", "Ben", "Lena", "Tom"]
team_b = ["Lena", "Mia", "Anna"]

common = set(team_a) & set(team_b)
print(sorted(common))  # ['Anna', 'Lena']
print([name for name in team_a if name in set(team_b)])  # ['Anna', 'Lena']
''',
   "Die Schnittmenge `&` liefert die gemeinsamen Werte, `sorted()` macht die Ausgabe vorhersagbar, weil Sets keine "
   "Reihenfolge haben. Die Comprehension behält dagegen die Reihenfolge der ersten Liste.",
   "The intersection `&` gives the common values, and `sorted()` makes the output predictable because sets have no "
   "order. The comprehension, on the other hand, keeps the order of the first list.")

_t("set_subset",
   ["Wie prüfe ich, ob eine Menge in einer anderen enthalten ist?",
    "issubset python",
    "teilmenge prüfen python",
    "haben zwei mengen keine gemeinsamen elemente"],
   ["How do I check if one set is contained in another?",
    "issubset in python",
    "check for a subset python",
    "do two sets have no elements in common"],
   r'''
required = {"read", "write"}
granted = {"read", "write", "delete"}

print(required <= granted)  # True
print(required.issubset(granted))  # True
print(granted >= {"read"})  # True
print({"admin"}.isdisjoint(granted))  # True
''',
   "`<=` bzw. `issubset()` prüft, ob alle Elemente der linken Menge auch rechts vorkommen, `>=` ist die Obermenge. "
   "`isdisjoint()` ist wahr, wenn beide Mengen kein gemeinsames Element haben.",
   "`<=` or `issubset()` checks whether every element on the left also appears on the right, and `>=` is the "
   "superset. `isdisjoint()` is true if the two sets have no element in common.")

_t("frozenset_key",
   ["Kann ich ein Set als Schlüssel in einem Dictionary verwenden?",
    "frozenset python wofür",
    "unveränderliche menge python",
    "unhashable type set fehler"],
   ["Can I use a set as a key in a dictionary?",
    "what is frozenset for in python",
    "immutable set python",
    "unhashable type set error"],
   r'''
routes = {
    frozenset({"«Berlin§Boston»", "«Hamburg§Chicago»"}): 290,
    frozenset({"«Berlin§Boston»", "«München§Denver»"}): 585,
}

print(routes[frozenset({"«Hamburg§Chicago»", "«Berlin§Boston»"})])  # 290
''',
   "Normale Sets sind veränderlich und deshalb nicht hashbar, als Schlüssel gibt es dafür einen `TypeError`. Ein "
   "`frozenset` ist unveränderlich, kann als Schlüssel dienen und ist unabhängig von der Reihenfolge gleich.",
   "Regular sets are mutable and therefore not hashable, so using one as a key raises a `TypeError`. A `frozenset` is "
   "immutable, can serve as a key and compares equal regardless of order.")


# ============================================================================ Comprehensions
_kat("comprehensions")

_t("list_comprehension",
   ["Was ist eine List Comprehension?",
    "list comprehension python beispiel",
    "Wie erstelle ich eine Liste mit allen Quadratzahlen bis 10?",
    "liste in einer zeile erzeugen python"],
   ["What is a list comprehension?",
    "list comprehension python example",
    "How do I create a list of all square numbers up to 10?",
    "create a list in one line python"],
   r'''
squares = [n * n for n in range(1, 11)]
print(squares)  # [1, 4, 9, 16, 25, 36, 49, 64, 81, 100]

words = ["python", "liste", "code"]
print([w.upper() for w in words])  # ['PYTHON', 'LISTE', 'CODE']
''',
   "Eine List Comprehension `[ausdruck for x in iterable]` baut eine neue Liste, indem sie den Ausdruck für jedes "
   "Element auswertet. Sie ersetzt eine for-Schleife mit `append()` und ist dabei kürzer und meist schneller.",
   "A list comprehension `[expression for x in iterable]` builds a new list by evaluating the expression for every "
   "element. It replaces a for loop with `append()` and is shorter and usually faster.",
   follow=[fu("Wie sähe das als normale Schleife aus?", "What would that look like as a normal loop?",
              r'''
squares = []
for n in range(1, 11):
    squares.append(n * n)
print(squares)  # [1, 4, 9, 16, 25, 36, 49, 64, 81, 100]
''',
              "Die Schleife macht genau dasselbe, braucht aber eine leere Liste und `append()`. Beide Varianten sind "
              "richtig, die Comprehension ist bei einfachen Umwandlungen üblicher.",
              "The loop does exactly the same but needs an empty list and `append()`. Both versions are correct; the "
              "comprehension is more common for simple transformations.")])

_t("comprehension_filter",
   ["Wie filtere ich eine Liste mit einer Comprehension?",
    "nur gerade zahlen aus einer liste",
    "list comprehension mit if",
    "Wie behalte ich nur die Wörter mit mehr als 3 Buchstaben?"],
   ["How do I filter a list with a comprehension?",
    "only even numbers from a list",
    "list comprehension with if",
    "How do I keep only the words with more than 3 letters?"],
   r'''
numbers = [1, 2, 3, 4, 5, 6, 7, 8]
print([n for n in numbers if n % 2 == 0])  # [2, 4, 6, 8]

words = [«"ich", "lerne", "gerade", "Python"§"I", "am", "learning", "Python"»]
print([w for w in words if len(w) > 3])  # «['lerne', 'gerade', 'Python']§['learning', 'Python']»
''',
   "Ein `if` am Ende der Comprehension filtert: Nur Elemente, für die die Bedingung wahr ist, landen in der neuen "
   "Liste. Davor kannst du die Elemente zusätzlich umwandeln, etwa mit `n * 2`.",
   "An `if` at the end of the comprehension filters: only elements for which the condition is true end up in the new "
   "list. Before it you can also transform the elements, for example with `n * 2`.")

_t("comprehension_if_else",
   ["Wie benutze ich if und else in einer List Comprehension?",
    "list comprehension mit else",
    "bedingter ausdruck in comprehension",
    "werte in einer liste je nach bedingung ersetzen"],
   ["How do I use if and else in a list comprehension?",
    "list comprehension with else",
    "conditional expression in a comprehension",
    "replace values in a list depending on a condition"],
   r'''
numbers = [1, 2, 3, 4, 5]

labels = ["«gerade§even»" if n % 2 == 0 else "«ungerade§odd»" for n in numbers]
print(labels)  # «['ungerade', 'gerade', 'ungerade', 'gerade', 'ungerade']§['odd', 'even', 'odd', 'even', 'odd']»

print([n if n > 2 else 0 for n in numbers])  # [0, 0, 3, 4, 5]
''',
   "Mit `else` gehört die Bedingung nach vorne vor das `for`, weil sie dann Teil des Ausdrucks ist und für jedes "
   "Element einen Wert liefert. Ein `if` ohne `else` am Ende filtert dagegen Elemente heraus.",
   "With `else` the condition goes at the front, before the `for`, because it is then part of the expression and "
   "produces a value for every element. An `if` without `else` at the end filters elements out instead.")

_t("dict_comprehension",
   ["Was ist eine Dict Comprehension?",
    "dictionary in einer zeile erstellen python",
    "Wie mache ich aus einer Liste ein Dict mit den Längen der Wörter?",
    "dict comprehension beispiel"],
   ["What is a dict comprehension?",
    "create a dictionary in one line python",
    "How do I turn a list into a dict of word lengths?",
    "dict comprehension example"],
   r'''
words = [«"Haus", "Baum", "Fenster"§"house", "tree", "window"»]

lengths = {word: len(word) for word in words}
print(lengths)  # «{'Haus': 4, 'Baum': 4, 'Fenster': 7}§{'house': 5, 'tree': 4, 'window': 6}»

squares = {n: n ** 2 for n in range(1, 4)}
print(squares)  # {1: 1, 2: 4, 3: 9}
''',
   "Eine Dict Comprehension `{schlüssel: wert for ...}` baut ein Dictionary in einem Ausdruck. Wie bei Listen kannst "
   "du am Ende mit `if` filtern.",
   "A dict comprehension `{key: value for ...}` builds a dictionary in a single expression. As with lists, you can "
   "filter with `if` at the end.")

_t("set_comprehension",
   ["Wie erstelle ich ein Set mit einer Comprehension?",
    "set comprehension python",
    "alle verschiedenen anfangsbuchstaben einer liste",
    "eindeutige werte mit comprehension sammeln"],
   ["How do I create a set with a comprehension?",
    "set comprehension in python",
    "all distinct first letters of a list",
    "collect unique values with a comprehension"],
   r'''
words = [«"Apfel", "Ananas", "Banane", "Birne", "Kiwi"§"apple", "avocado", "banana", "blueberry", "kiwi"»]

initials = {word[0] for word in words}
print(sorted(initials))  # «['A', 'B', 'K']§['a', 'b', 'k']»
print({n % 3 for n in range(10)})  # {0, 1, 2}
''',
   "Geschweifte Klammern ohne Doppelpunkt ergeben eine Set Comprehension, doppelte Werte fallen automatisch weg. "
   "`sorted()` sorgt für eine feste Reihenfolge bei der Ausgabe.",
   "Curly braces without a colon make a set comprehension, and duplicate values are dropped automatically. "
   "`sorted()` gives a fixed order for the output.")

_t("nested_comprehension",
   ["Wie schreibe ich eine verschachtelte List Comprehension?",
    "alle kombinationen aus zwei listen python",
    "zwei for in einer comprehension",
    "koordinatenpaare erzeugen python"],
   ["How do I write a nested list comprehension?",
    "all combinations of two lists python",
    "two for clauses in one comprehension",
    "generate coordinate pairs python"],
   r'''
pairs = [(x, y) for x in range(3) for y in range(2)]
print(pairs)  # [(0, 0), (0, 1), (1, 0), (1, 1), (2, 0), (2, 1)]

matrix = [[row * 3 + col for col in range(3)] for row in range(2)]
print(matrix)  # [[0, 1, 2], [3, 4, 5]]
''',
   "Mehrere `for` in einer Comprehension laufen wie verschachtelte Schleifen, das linke `for` ist die äußere Schleife. "
   "Eine Comprehension in einer Comprehension erzeugt dagegen eine Liste von Listen.",
   "Several `for` clauses in one comprehension run like nested loops, and the leftmost `for` is the outer loop. A "
   "comprehension inside a comprehension, on the other hand, produces a list of lists.",
   follow=[fu("Gibt es dafür auch eine fertige Funktion?", "Is there a ready-made function for that?",
              r'''
from itertools import product

print(list(product(range(3), range(2))))  # [(0, 0), (0, 1), (1, 0), (1, 1), (2, 0), (2, 1)]
print(len(list(product("AB", repeat=3))))  # 8
''',
              "`itertools.product()` liefert das kartesische Produkt, also dieselben Paare wie die verschachtelte "
              "Comprehension. Mit `repeat=3` kombinierst du eine Folge dreimal mit sich selbst.",
              "`itertools.product()` returns the Cartesian product, the same pairs as the nested comprehension. With "
              "`repeat=3` you combine a sequence with itself three times.")])

_t("generator_expression",
   ["Was ist der Unterschied zwischen List Comprehension und Generator-Ausdruck?",
    "generator expression python",
    "runde klammern statt eckige bei comprehension",
    "Wie summiere ich Quadrate, ohne eine Liste anzulegen?"],
   ["What's the difference between a list comprehension and a generator expression?",
    "generator expression in python",
    "round brackets instead of square brackets in a comprehension",
    "How do I sum squares without creating a list?"],
   r'''
import sys

total = sum(n * n for n in range(1_000_000))
print(total)  # 333332833333500000

as_list = list(range(10_000))
as_gen = (n for n in range(10_000))
print(sys.getsizeof(as_gen) < sys.getsizeof(as_list))  # True
''',
   "Ein Generator-Ausdruck in runden Klammern berechnet die Werte erst, wenn sie gebraucht werden, und hält nie die "
   "ganze Folge im Speicher. Als einziges Argument einer Funktion wie `sum()` brauchst du keine zusätzlichen Klammern.",
   "A generator expression in round brackets computes the values only when they are needed and never keeps the whole "
   "sequence in memory. As the only argument of a function like `sum()`, it needs no extra brackets.")


# ============================================================================ Funktionen
_kat("funktionen")

_t("func_basics",
   ["Wie schreibe ich eine Funktion in Python?",
    "funktion definieren python",
    "Wie gebe ich aus einer Funktion einen Wert zurück?",
    "def und return erklärt"],
   ["How do I write a function in Python?",
    "define a function python",
    "How do I return a value from a function?",
    "def and return explained"],
   r'''
def rectangle_area(width: float, height: float) -> float:
    """«Gibt die Fläche eines Rechtecks zurück.§Return the area of a rectangle.»"""
    return width * height


area = rectangle_area(4, 2.5)
print(area)  # 10.0
''',
   "`def` leitet die Funktion ein, die Parameter stehen in Klammern und `return` gibt das Ergebnis an den Aufrufer "
   "zurück. Eine Funktion ohne `return` liefert automatisch `None`.",
   "`def` starts the function, the parameters go in parentheses and `return` hands the result back to the caller. A "
   "function without `return` automatically returns `None`.")

_t("default_args",
   ["Wie gebe ich einem Funktionsparameter einen Standardwert?",
    "optionale parameter python",
    "Was sind Keyword-Argumente?",
    "funktion mit default wert"],
   ["How do I give a function parameter a default value?",
    "optional parameters python",
    "What are keyword arguments?",
    "function with a default value"],
   r'''
def greet(name: str, greeting: str = "«Hallo§Hello»", punctuation: str = "!") -> str:
    return f"{greeting}, {name}{punctuation}"


print(greet("Anna"))  # «Hallo, Anna!§Hello, Anna!»
print(greet("Ben", "«Moin§Hi»"))  # «Moin, Ben!§Hi, Ben!»
print(greet("Lena", punctuation="."))  # «Hallo, Lena.§Hello, Lena.»
''',
   "Parameter mit `=` haben einen Standardwert und dürfen beim Aufruf fehlen; sie müssen hinter den Pflichtparametern "
   "stehen. Mit `name=wert` übergibst du ein Argument gezielt, auch wenn davor stehende Parameter ihren Standard behalten.",
   "Parameters with `=` have a default value and can be left out in the call; they must come after the required "
   "parameters. With `name=value` you pass a specific argument even if earlier parameters keep their defaults.")

_t("mutable_default",
   ["Warum merkt sich meine Funktion die Liste vom letzten Aufruf?",
    "veränderbarer standardwert python liste",
    "Warum soll man keine Liste als Default-Argument nehmen?",
    "Was ist das Problem bei def f(x=[])?",
    "Standardwert None statt leerer Liste warum?"],
   ["Why does my function remember the list from the last call?",
    "mutable default argument python list",
    "Why shouldn't you use a list as a default argument?",
    "def f(x=[]) problem",
    "Why use None as the default instead of an empty list?"],
   r'''
def add_item(item: str, items: list[str] | None = None) -> list[str]:
    if items is None:
        items = []
    items.append(item)
    return items


print(add_item("a"))  # ['a']
print(add_item("b"))  # ['b']
''',
   "Mit `None` als Standard bekommt jeder Aufruf eine frische Liste. Dasselbe gilt für Dictionaries und Sets als "
   "Standardwerte.",
   "With `None` as the default, every call gets a fresh list. The same applies to dictionaries and sets as default "
   "values.",
   cause=("Standardwerte werden nur einmal ausgewertet, wenn Python die Funktion definiert. Eine Liste als Standard "
          "ist deshalb bei jedem Aufruf dieselbe und wächst immer weiter, also nimmst du `None` und legst die Liste "
          "erst in der Funktion an:",
          "Default values are evaluated only once, when Python defines the function. A list as the default is "
          "therefore the same list on every call and keeps growing, so use `None` and create the list inside the "
          "function:"))

_t("args_kwargs",
   ["Was bedeuten *args und **kwargs?",
    "funktion mit beliebig vielen argumenten python",
    "Wie schreibe ich eine Funktion, die beliebig viele Zahlen addiert?",
    "sternchen vor parameter python"],
   ["What do *args and **kwargs mean?",
    "function with any number of arguments python",
    "How do I write a function that adds any number of numbers?",
    "asterisk before a parameter python"],
   r'''
def total(*args: float) -> float:
    return sum(args)


def describe(**kwargs: str) -> str:
    return ", ".join(f"{key}={value}" for key, value in kwargs.items())


print(total(1, 2, 3.5))  # 6.5
print(total())  # 0
print(describe(color="«rot§red»", size="XL"))  # «color=rot, size=XL§color=red, size=XL»
''',
   "`*args` sammelt alle zusätzlichen Positionsargumente in einem Tupel, `**kwargs` alle zusätzlichen "
   "Keyword-Argumente in einem Dictionary. Die Namen sind nur Konvention, entscheidend sind `*` und `**`.",
   "`*args` collects all extra positional arguments into a tuple and `**kwargs` all extra keyword arguments into a "
   "dictionary. The names are just a convention; what matters is `*` and `**`.",
   follow=[fu("Und wie übergebe ich eine Liste als einzelne Argumente?",
              "And how do I pass a list as separate arguments?",
              r'''
def point(x: int, y: int, z: int = 0) -> str:
    return f"({x}, {y}, {z})"


coords = [1, 2, 3]
options = {"y": 5, "z": 9}
print(point(*coords))  # (1, 2, 3)
print(point(4, **options))  # (4, 5, 9)
''',
              "Beim Aufruf verteilt `*liste` die Elemente auf die Positionsparameter und `**dict` die Einträge auf "
              "die gleichnamigen Parameter. Das ist das Gegenstück zu `*args` und `**kwargs` in der Definition.",
              "In a call, `*list` spreads the elements over the positional parameters and `**dict` the entries over "
              "the parameters with the same names. It is the counterpart of `*args` and `**kwargs` in a definition.")])

_t("keyword_only",
   ["Wie erzwinge ich, dass ein Argument mit Namen übergeben wird?",
    "keyword only argumente python",
    "Was bedeutet der Stern allein in der Parameterliste?",
    "Was macht der Schrägstrich / in einer Funktionsdefinition?"],
   ["How do I force an argument to be passed by name?",
    "keyword-only arguments python",
    "What does a lone asterisk in the parameter list mean?",
    "What does the slash / do in a function definition?"],
   r'''
def connect(host: str, /, port: int = 80, *, timeout: float = 5.0) -> str:
    return f"{host}:{port} (timeout {timeout}s)"


print(connect("example.com", 8080, timeout=2.5))  # example.com:8080 (timeout 2.5s)

try:
    connect("example.com", 8080, 2.5)
except TypeError:
    print("«timeout muss mit Namen übergeben werden§timeout must be passed by name»")  # «timeout muss mit Namen übergeben werden§timeout must be passed by name»
''',
   "Alles nach dem einzelnen `*` ist Keyword-only und muss als `timeout=...` übergeben werden. Alles vor `/` ist "
   "dagegen nur über die Position erlaubt, `host=\"...\"` wäre hier ein Fehler.",
   "Everything after the lone `*` is keyword-only and must be passed as `timeout=...`. Everything before `/` is "
   "positional-only, so `host=\"...\"` would be an error here.")

_t("return_multiple",
   ["Wie gibt eine Funktion mehrere Werte zurück?",
    "mehrere rückgabewerte python",
    "return mit tupel",
    "Wie bekomme ich Minimum und Maximum aus einer Funktion?"],
   ["How does a function return several values?",
    "multiple return values python",
    "return a tuple",
    "How do I get the minimum and maximum from one function?"],
   r'''
def min_max(numbers: list[float]) -> tuple[float, float]:
    return min(numbers), max(numbers)


low, high = min_max([4, 1, 9, 7])
print(low, high)  # 1 9
print(min_max([2.5, 3.0]))  # (2.5, 3.0)
''',
   "`return a, b` gibt ein Tupel zurück, das du beim Aufruf direkt auf mehrere Variablen verteilst. Bei vielen "
   "Rückgabewerten ist ein `NamedTuple` oder eine Dataclass übersichtlicher.",
   "`return a, b` returns a tuple that you unpack straight into several variables at the call site. With many "
   "return values, a `NamedTuple` or a dataclass is clearer.")

_t("lambda_basics",
   ["Was ist eine Lambda-Funktion?",
    "lambda python beispiel",
    "anonyme funktion python",
    "Wann benutze ich lambda?"],
   ["What is a lambda function?",
    "lambda python example",
    "anonymous function python",
    "When should I use lambda?"],
   r'''
people = [("Anna", 31), ("Ben", 25), ("Lena", 28)]

print(sorted(people, key=lambda person: person[1]))  # [('Ben', 25), ('Lena', 28), ('Anna', 31)]
print(max(people, key=lambda person: person[1]))  # ('Anna', 31)

words = ["«Baum§tree»", "«Ei§egg»", "«Apfel§apple»", "«Hut§hat»"]
print(sorted(words, key=lambda w: (len(w), w)))  # «['Ei', 'Hut', 'Baum', 'Apfel']§['egg', 'hat', 'tree', 'apple']»
''',
   "`lambda parameter: ausdruck` ist eine kleine Funktion ohne Namen, die genau einen Ausdruck zurückgibt. Sinnvoll "
   "ist sie vor allem als kurzes Argument, etwa für `key=` bei `sorted()`; für wiederverwendbare Funktionen ist `def` "
   "laut PEP 8 besser.",
   "`lambda parameters: expression` is a small nameless function that returns exactly one expression. It is mainly "
   "useful as a short argument, for example for `key=` in `sorted()`; for reusable functions, PEP 8 prefers `def`.")

_t("map_filter",
   ["Wie benutze ich map und filter in Python?",
    "funktion auf jedes element einer liste anwenden",
    "map filter python beispiel",
    "Was ist besser: map oder List Comprehension?"],
   ["How do I use map and filter in Python?",
    "apply a function to every element of a list",
    "map filter python example",
    "Which is better: map or a list comprehension?"],
   r'''
numbers = ["3", "8", "15"]

as_int = list(map(int, numbers))
print(as_int)  # [3, 8, 15]
print(list(filter(lambda n: n > 5, as_int)))  # [8, 15]
print([n for n in as_int if n > 5])  # [8, 15]
''',
   "`map()` wendet eine Funktion auf jedes Element an und `filter()` behält die Elemente, für die sie wahr liefert; "
   "beide geben einen Iterator zurück. Mit einer fertigen Funktion wie `int` ist `map()` kurz, sonst ist eine "
   "Comprehension meist lesbarer.",
   "`map()` applies a function to every element and `filter()` keeps the elements for which it returns true; both "
   "return an iterator. With an existing function like `int`, `map()` is concise; otherwise a comprehension is "
   "usually more readable.")

_t("closure_counter",
   ["Was ist eine Closure in Python?",
    "nonlocal python beispiel",
    "Wie merkt sich eine innere Funktion einen Wert?",
    "funktion die eine funktion zurückgibt"],
   ["What is a closure in Python?",
    "nonlocal python example",
    "How does an inner function remember a value?",
    "function that returns a function"],
   r'''
from collections.abc import Callable


def make_counter() -> Callable[[], int]:
    count = 0

    def increment() -> int:
        nonlocal count
        count += 1
        return count

    return increment


counter = make_counter()
counter()
counter()
print(counter())  # 3
print(make_counter()())  # 1
''',
   "Die innere Funktion behält Zugriff auf `count`, auch nachdem `make_counter()` fertig ist, das nennt man Closure. "
   "`nonlocal` erlaubt ihr, die Variable der äußeren Funktion zu ändern, statt eine neue lokale anzulegen.",
   "The inner function keeps access to `count` even after `make_counter()` has finished; that is called a closure. "
   "`nonlocal` lets it change the outer function's variable instead of creating a new local one.")

_t("global_scope",
   ["Wie ändere ich eine globale Variable in einer Funktion?",
    "Was macht das Schlüsselwort global?",
    "variable außerhalb der funktion ändern",
    "Warum ist meine Variable in der Funktion nicht geändert?"],
   ["How do I change a global variable inside a function?",
    "global keyword python",
    "change a variable outside the function",
    "Why isn't my variable changed inside the function?"],
   r'''
counter = 0


def increase(value: int) -> int:
    return value + 1


counter = increase(counter)
counter = increase(counter)
print(counter)  # 2
''',
   "Mit `global counter` könnte die Funktion die Variable direkt ändern, sauberer ist aber, den neuen Wert "
   "zurückzugeben und zuzuweisen. So bleibt die Funktion unabhängig und leicht testbar.",
   "With `global counter` the function could change the variable directly, but it is cleaner to return the new value "
   "and assign it. That keeps the function independent and easy to test.",
   follow=[fu("Und wie sähe es mit global aus?", "And what would it look like with global?",
              r'''
counter = 0


def increase() -> None:
    global counter
    counter += 1


increase()
increase()
print(counter)  # 2
''',
              "`global counter` sagt Python, dass die Zuweisung die Variable auf Modulebene meint. Ohne diese Zeile "
              "gäbe `counter += 1` einen `UnboundLocalError`.",
              "`global counter` tells Python that the assignment refers to the module-level variable. Without that "
              "line, `counter += 1` would raise an `UnboundLocalError`.")])

_t("func_as_argument",
   ["Kann ich eine Funktion an eine andere Funktion übergeben?",
    "funktion als parameter python",
    "callback funktion python",
    "funktionen höherer ordnung python"],
   ["Can I pass a function to another function?",
    "function as a parameter python",
    "callback function python",
    "higher-order functions python"],
   r'''
from collections.abc import Callable


def apply_twice(func: Callable[[int], int], value: int) -> int:
    return func(func(value))


def add_three(x: int) -> int:
    return x + 3


print(apply_twice(add_three, 10))  # 16
print(apply_twice(lambda x: x * x, 3))  # 81
''',
   "Funktionen sind in Python normale Objekte und lassen sich wie jeder andere Wert übergeben, ohne Klammern "
   "hinter dem Namen. `Callable[[int], int]` beschreibt eine Funktion, die ein `int` nimmt und ein `int` zurückgibt.",
   "Functions are ordinary objects in Python and can be passed like any other value, without parentheses after the "
   "name. `Callable[[int], int]` describes a function that takes an `int` and returns an `int`.")


# ============================================================================ Klassen
_kat("klassen")

_t("class_basics",
   ["Wie schreibe ich eine Klasse in Python?",
    "klasse mit __init__ python",
    "Was ist self in Python?",
    "objektorientierung python einfaches beispiel"],
   ["How do I write a class in Python?",
    "class with __init__ python",
    "What is self in Python?",
    "object-oriented python simple example"],
   r'''
class BankAccount:
    def __init__(self, owner: str, balance: float = 0.0) -> None:
        self.owner = owner
        self.balance = balance

    def deposit(self, amount: float) -> None:
        if amount <= 0:
            raise ValueError("«Betrag muss positiv sein§Amount must be positive»")
        self.balance += amount


account = BankAccount("Anna")
account.deposit(50)
account.deposit(25.5)
print(account.owner, account.balance)  # Anna 75.5
''',
   "`__init__` wird beim Erzeugen des Objekts aufgerufen und legt die Attribute an. `self` ist das jeweilige Objekt "
   "selbst, Python übergibt es bei jedem Methodenaufruf automatisch als erstes Argument.",
   "`__init__` is called when the object is created and sets up its attributes. `self` is the object itself, and "
   "Python passes it automatically as the first argument of every method call.")

_t("class_repr_str",
   ["Was ist der Unterschied zwischen __repr__ und __str__?",
    "objekt schön ausgeben python",
    "Warum steht bei print meines Objekts nur <__main__...>?",
    "__str__ methode python"],
   ["What's the difference between __repr__ and __str__?",
    "print an object nicely python",
    "Why does printing my object only show <__main__...>?",
    "__str__ method python"],
   r'''
class Point:
    def __init__(self, x: float, y: float) -> None:
        self.x = x
        self.y = y

    def __repr__(self) -> str:
        return f"Point(x={self.x!r}, y={self.y!r})"

    def __str__(self) -> str:
        return f"({self.x} | {self.y})"


p = Point(2, 3.5)
print(p)  # (2 | 3.5)
print(repr(p))  # Point(x=2, y=3.5)
print([p])  # [Point(x=2, y=3.5)]
''',
   "`__str__` liefert die lesbare Darstellung für `print()` und `str()`, `__repr__` die eindeutige für Entwickler, "
   "die auch in Listen und im Debugger erscheint. Fehlt `__str__`, verwendet Python `__repr__`.",
   "`__str__` provides the readable form for `print()` and `str()`, and `__repr__` the unambiguous one for "
   "developers, which also appears in lists and the debugger. If `__str__` is missing, Python uses `__repr__`.")

_t("inheritance",
   ["Wie funktioniert Vererbung in Python?",
    "klasse von anderer klasse erben",
    "Was macht super().__init__()?",
    "methode in unterklasse überschreiben"],
   ["How does inheritance work in Python?",
    "inherit a class from another class",
    "What does super().__init__() do?",
    "override a method in a subclass"],
   r'''
class Animal:
    def __init__(self, name: str) -> None:
        self.name = name

    def speak(self) -> str:
        return "..."

    def introduce(self) -> str:
        return f"{self.name}: {self.speak()}"


class Dog(Animal):
    def __init__(self, name: str, breed: str) -> None:
        super().__init__(name)
        self.breed = breed

    def speak(self) -> str:
        return "«Wuff!§Woof!»"


rex = Dog("Rex", "«Schäferhund§shepherd»")
print(rex.introduce())  # «Rex: Wuff!§Rex: Woof!»
print(isinstance(rex, Animal))  # True
''',
   "`Dog(Animal)` übernimmt alle Methoden von `Animal` und überschreibt `speak()`. `super().__init__(name)` ruft den "
   "Konstruktor der Elternklasse auf, damit `name` dort gesetzt wird.",
   "`Dog(Animal)` inherits all methods of `Animal` and overrides `speak()`. `super().__init__(name)` calls the parent "
   "class constructor so that `name` is set there.")

_t("property_basic",
   ["Wie benutze ich @property in Python?",
    "getter und setter python",
    "attribut beim setzen prüfen python",
    "berechnetes attribut in einer klasse"],
   ["How do I use @property in Python?",
    "getter and setter python",
    "validate an attribute when it is set python",
    "computed attribute in a class"],
   r'''
class Temperature:
    def __init__(self, celsius: float) -> None:
        self.celsius = celsius

    @property
    def celsius(self) -> float:
        return self._celsius

    @celsius.setter
    def celsius(self, value: float) -> None:
        if value < -273.15:
            raise ValueError("«unter dem absoluten Nullpunkt§below absolute zero»")
        self._celsius = value

    @property
    def fahrenheit(self) -> float:
        return self._celsius * 9 / 5 + 32


t = Temperature(25)
print(t.fahrenheit)  # 77.0
t.celsius = 100
print(t.fahrenheit)  # 212.0
''',
   "`@property` macht aus einer Methode ein Attribut, das ohne Klammern gelesen wird, und `@celsius.setter` prüft "
   "jeden neuen Wert. Weil schon `__init__` über den Setter geht, ist auch der Startwert geprüft.",
   "`@property` turns a method into an attribute that is read without parentheses, and `@celsius.setter` checks "
   "every new value. Because `__init__` already goes through the setter, the initial value is checked too.")

_t("dataclass_basic",
   ["Was sind Dataclasses in Python?",
    "@dataclass beispiel",
    "Wie schreibe ich eine Klasse ohne __init__ von Hand?",
    "einfache datenklasse python"],
   ["What are dataclasses in Python?",
    "@dataclass example",
    "How do I write a class without writing __init__ by hand?",
    "simple data class python"],
   r'''
from dataclasses import dataclass


@dataclass
class Product:
    name: str
    price: float
    quantity: int = 1

    def total(self) -> float:
        return self.price * self.quantity


item = Product("«Stift§pen»", 1.5, 4)
print(item)  # «Product(name='Stift', price=1.5, quantity=4)§Product(name='pen', price=1.5, quantity=4)»
print(item.total())  # 6.0
print(item == Product("«Stift§pen»", 1.5, 4))  # True
''',
   "`@dataclass` erzeugt aus den Feldern mit Typangabe automatisch `__init__`, `__repr__` und `__eq__`. Felder mit "
   "Standardwert müssen hinter den Feldern ohne stehen.",
   "`@dataclass` automatically generates `__init__`, `__repr__` and `__eq__` from the annotated fields. Fields with "
   "a default value must come after the fields without one.",
   follow=[fu("Und wie gebe ich einem Feld eine leere Liste als Standard?",
              "And how do I give a field an empty list as its default?",
              r'''
from dataclasses import dataclass, field


@dataclass
class ShoppingList:
    owner: str
    items: list[str] = field(default_factory=list)


a = ShoppingList("Anna")
b = ShoppingList("Ben")
a.items.append("«Milch§milk»")
print(a.items, b.items)  # «['Milch'] []§['milk'] []»
''',
              "Eine Liste direkt als Standardwert verbietet `@dataclass` mit einem `ValueError`, weil sie sonst alle "
              "Objekte teilen würden. `field(default_factory=list)` erzeugt für jedes Objekt eine eigene Liste.",
              "`@dataclass` rejects a list as a direct default with a `ValueError` because all objects would share "
              "it. `field(default_factory=list)` creates a separate list for every object.")])

_t("dataclass_frozen_order",
   ["Wie mache ich eine Dataclass unveränderlich?",
    "dataclass mit frozen=True",
    "dataclass objekte sortieren",
    "dataclass mit order=True"],
   ["How do I make a dataclass immutable?",
    "frozen dataclass python",
    "sort dataclass objects",
    "dataclass with order=True"],
   r'''
from dataclasses import FrozenInstanceError, dataclass


@dataclass(frozen=True, order=True)
class Version:
    major: int
    minor: int
    patch: int = 0


versions = [Version(1, 10), Version(1, 2, 5), Version(0, 9)]
print(max(versions))  # Version(major=1, minor=10, patch=0)
print(sorted(versions)[0])  # Version(major=0, minor=9, patch=0)

try:
    versions[0].major = 2
except FrozenInstanceError:
    print("«unveränderlich§immutable»")  # «unveränderlich§immutable»
''',
   "`frozen=True` verbietet Änderungen nach dem Erzeugen und macht die Objekte hashbar, sodass sie in Sets und als "
   "Dict-Schlüssel taugen. `order=True` vergleicht die Felder der Reihe nach wie ein Tupel.",
   "`frozen=True` forbids changes after creation and makes the objects hashable, so they work in sets and as dict "
   "keys. `order=True` compares the fields in order, like a tuple.")

_t("enum_basic",
   ["Wie benutze ich Enums in Python?",
    "aufzählungstyp python",
    "enum klasse beispiel",
    "feste auswahl von werten als klasse"],
   ["How do I use enums in Python?",
    "enumeration type python",
    "enum class example",
    "fixed set of values as a class"],
   r'''
from enum import Enum, auto


class Status(Enum):
    OPEN = auto()
    IN_PROGRESS = auto()
    DONE = auto()


task_status = Status.IN_PROGRESS
print(task_status)  # Status.IN_PROGRESS
print(task_status.name, task_status.value)  # IN_PROGRESS 2
print(Status["DONE"] is Status.DONE)  # True
print([s.name for s in Status])  # ['OPEN', 'IN_PROGRESS', 'DONE']
''',
   "Ein `Enum` fasst feste, benannte Werte zusammen, sodass Tippfehler wie `\"in_progres\"` sofort auffallen. `auto()` "
   "nummeriert die Werte ab 1, und mit `Status[\"DONE\"]` holst du ein Mitglied über seinen Namen.",
   "An `Enum` groups fixed, named values so typos like `\"in_progres\"` are caught immediately. `auto()` numbers the "
   "values starting at 1, and `Status[\"DONE\"]` gets a member by its name.",
   follow=[fu("Kann ich die Werte auch als Text speichern?", "Can I store the values as text?",
              r'''
from enum import Enum


class Color(str, Enum):
    RED = "red"
    GREEN = "green"


print(Color("green") is Color.GREEN)  # True
print(Color.RED.value)  # red
print(Color.RED == "red")  # True
''',
              "Gibst du den Mitgliedern Strings als Werte, findet `Color(\"green\")` das passende Mitglied. Durch die "
              "Basisklasse `str` lassen sich die Mitglieder auch direkt mit Strings vergleichen, etwa beim Einlesen "
              "von JSON.",
              "If you give the members string values, `Color(\"green\")` finds the matching member. With `str` as a "
              "base class, the members also compare directly with strings, for example when reading JSON.")])

_t("classmethod_staticmethod",
   ["Was ist der Unterschied zwischen @classmethod und @staticmethod?",
    "alternativer konstruktor python",
    "classmethod beispiel",
    "Wie erzeuge ich ein Objekt aus einem String?"],
   ["What's the difference between @classmethod and @staticmethod?",
    "alternative constructor python",
    "classmethod example",
    "How do I create an object from a string?"],
   r'''
class Date:
    def __init__(self, year: int, month: int, day: int) -> None:
        self.year = year
        self.month = month
        self.day = day

    @classmethod
    def from_string(cls, text: str) -> "Date":
        year, month, day = map(int, text.split("-"))
        return cls(year, month, day)

    @staticmethod
    def is_leap_year(year: int) -> bool:
        return year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)


d = Date.from_string("2024-03-15")
print(d.year, d.month, d.day)  # 2024 3 15
print(Date.is_leap_year(2000), Date.is_leap_year(1900))  # True False
''',
   "Eine `@classmethod` bekommt die Klasse als `cls` und eignet sich für alternative Konstruktoren wie "
   "`from_string()`. Eine `@staticmethod` bekommt weder Objekt noch Klasse und ist eine normale Funktion, die "
   "thematisch zur Klasse gehört.",
   "A `@classmethod` receives the class as `cls` and is suited for alternative constructors like `from_string()`. A "
   "`@staticmethod` receives neither the object nor the class and is a plain function that belongs to the class "
   "thematically.")

_t("total_ordering",
   ["Wie mache ich eigene Objekte vergleichbar?",
    "__eq__ und __lt__ python",
    "objekte mit < vergleichen python",
    "functools total_ordering"],
   ["How do I make my own objects comparable?",
    "__eq__ and __lt__ python",
    "compare objects with < python",
    "functools total_ordering in python"],
   r'''
from functools import total_ordering


@total_ordering
class Money:
    def __init__(self, cents: int) -> None:
        self.cents = cents

    def __eq__(self, other: object) -> bool:
        if not isinstance(other, Money):
            return NotImplemented
        return self.cents == other.cents

    def __lt__(self, other: object) -> bool:
        if not isinstance(other, Money):
            return NotImplemented
        return self.cents < other.cents

    def __hash__(self) -> int:
        return hash(self.cents)


print(Money(500) == Money(500))  # True
print(Money(250) < Money(300))  # True
print(Money(250) >= Money(300))  # False
''',
   "`__eq__` legt fest, wann zwei Objekte gleich sind, `__lt__` die Bedeutung von `<`; `@total_ordering` ergänzt "
   "daraus `<=`, `>` und `>=`. Wer `__eq__` überschreibt, sollte auch `__hash__` passend definieren, sonst ist das "
   "Objekt nicht mehr hashbar.",
   "`__eq__` defines when two objects are equal and `__lt__` what `<` means; `@total_ordering` derives `<=`, `>` and "
   "`>=` from them. If you override `__eq__`, also define a matching `__hash__`, otherwise the object is no longer "
   "hashable.")

_t("abstract_class",
   ["Wie erstelle ich eine abstrakte Klasse in Python?",
    "abc abstractmethod beispiel",
    "Gibt es Interfaces in Python?",
    "Wie zwinge ich Unterklassen, eine Methode zu implementieren?"],
   ["How do I create an abstract class in Python?",
    "abc abstractmethod example",
    "interface in python",
    "How do I force subclasses to implement a method?"],
   r'''
import math
from abc import ABC, abstractmethod


class Shape(ABC):
    @abstractmethod
    def area(self) -> float: ...


class Circle(Shape):
    def __init__(self, radius: float) -> None:
        self.radius = radius

    def area(self) -> float:
        return math.pi * self.radius ** 2


print(round(Circle(2).area(), 2))  # 12.57

try:
    Shape()
except TypeError:
    print("«Shape ist abstrakt§Shape is abstract»")  # «Shape ist abstrakt§Shape is abstract»
''',
   "Eine Klasse, die von `ABC` erbt und Methoden mit `@abstractmethod` hat, lässt sich nicht direkt erzeugen. Erst "
   "eine Unterklasse, die alle abstrakten Methoden implementiert, kann Objekte bilden.",
   "A class that inherits from `ABC` and has methods marked with `@abstractmethod` cannot be instantiated directly. "
   "Only a subclass that implements all abstract methods can create objects.")

_t("class_attribute",
   ["Was ist der Unterschied zwischen Klassen- und Instanzattributen?",
    "klassenvariable python",
    "Wie zähle ich, wie viele Objekte einer Klasse erzeugt wurden?",
    "Warum teilen sich alle Objekte meine Liste?"],
   ["What's the difference between class and instance attributes?",
    "class variable python",
    "How do I count how many objects of a class were created?",
    "Why do all objects share my list?"],
   r'''
class Player:
    count = 0

    def __init__(self, name: str) -> None:
        self.name = name
        self.items: list[str] = []
        Player.count += 1


a = Player("Anna")
b = Player("Ben")
a.items.append("«Schwert§sword»")

print(Player.count)  # 2
print(a.items, b.items)  # «['Schwert'] []§['sword'] []»
''',
   "`count` steht in der Klasse und gehört allen Objekten gemeinsam, `self.items` wird in `__init__` für jedes Objekt "
   "neu angelegt. Stünde `items = []` direkt in der Klasse, würden sich alle Spieler dieselbe Liste teilen.",
   "`count` lives in the class and is shared by all objects, while `self.items` is created anew for each object in "
   "`__init__`. If `items = []` were written directly in the class, all players would share the same list.")

_t("operator_overloading",
   ["Wie überlade ich Operatoren wie + in Python?",
    "__add__ methode python",
    "vektor klasse mit plus und mal",
    "eigene klasse mit + und abs()"],
   ["How do I overload operators like + in Python?",
    "__add__ method python",
    "vector class with plus and times",
    "custom class with + and abs()"],
   r'''
from dataclasses import dataclass


@dataclass(frozen=True)
class Vector:
    x: float
    y: float

    def __add__(self, other: "Vector") -> "Vector":
        return Vector(self.x + other.x, self.y + other.y)

    def __mul__(self, factor: float) -> "Vector":
        return Vector(self.x * factor, self.y * factor)

    def __abs__(self) -> float:
        return (self.x ** 2 + self.y ** 2) ** 0.5


v = Vector(1, 2) + Vector(3, 4)
print(v)  # Vector(x=4, y=6)
print(v * 2)  # Vector(x=8, y=12)
print(abs(Vector(3, 4)))  # 5.0
''',
   "Python übersetzt `a + b` in `a.__add__(b)` und `a * 2` in `a.__mul__(2)`, deine Klasse legt also selbst fest, "
   "was die Operatoren bedeuten. Für `2 * v` bräuchtest du zusätzlich `__rmul__`.",
   "Python translates `a + b` into `a.__add__(b)` and `a * 2` into `a.__mul__(2)`, so your class decides what the "
   "operators mean. For `2 * v` you would also need `__rmul__`.")

_t("class_iterable",
   ["Wie mache ich eine eigene Klasse iterierbar?",
    "__iter__ in einer klasse",
    "for schleife über eigenes objekt",
    "__len__ und __getitem__ python"],
   ["How do I make my own class iterable?",
    "__iter__ in a class",
    "for loop over my own object",
    "__len__ and __getitem__ python"],
   r'''
from collections.abc import Iterator


class Playlist:
    def __init__(self, *songs: str) -> None:
        self._songs = list(songs)

    def __len__(self) -> int:
        return len(self._songs)

    def __getitem__(self, index: int) -> str:
        return self._songs[index]

    def __iter__(self) -> Iterator[str]:
        return iter(self._songs)


playlist = Playlist("Intro", "«Sommer§Summer»", "Finale")
print(len(playlist))  # 3
print(playlist[1])  # «Sommer§Summer»
print([song.upper() for song in playlist])  # «['INTRO', 'SOMMER', 'FINALE']§['INTRO', 'SUMMER', 'FINALE']»
''',
   "`__iter__` liefert einen Iterator und macht das Objekt in for-Schleifen und Comprehensions verwendbar. `__len__` "
   "sorgt für `len()`, `__getitem__` für den Zugriff per Index.",
   "`__iter__` returns an iterator and makes the object usable in for loops and comprehensions. `__len__` enables "
   "`len()` and `__getitem__` access by index.")

_t("private_attributes",
   ["Gibt es private Attribute in Python?",
    "unterstrich vor variablennamen python",
    "Was bedeutet __name in einer Klasse?",
    "attribute vor zugriff schützen python"],
   ["Are there private attributes in Python?",
    "underscore before a variable name python",
    "What does __name mean in a class?",
    "protect attributes from access python"],
   r'''
class Account:
    def __init__(self, balance: float) -> None:
        self._balance = balance
        self.__pin = "1234"

    @property
    def balance(self) -> float:
        return self._balance


acc = Account(100)
print(acc.balance)  # 100
print(hasattr(acc, "__pin"), hasattr(acc, "_Account__pin"))  # False True
''',
   "Echte private Attribute gibt es nicht: Ein Unterstrich wie bei `_balance` heißt nach Konvention „intern, bitte "
   "nicht von außen benutzen“. Zwei Unterstriche benennen das Attribut nur in `_Account__pin` um, um Namenskonflikte "
   "in Unterklassen zu vermeiden.",
   "There are no truly private attributes: a single underscore as in `_balance` means by convention \"internal, "
   "please don't use from outside\". Two underscores just rename the attribute to `_Account__pin` to avoid name "
   "clashes in subclasses.")

_t("isinstance_check",
   ["Wie prüfe ich den Typ einer Variable?",
    "isinstance oder type python",
    "ist variable ein string python",
    "datentyp herausfinden python"],
   ["How do I check the type of a variable?",
    "isinstance or type python",
    "is the variable a string python",
    "find out the data type python"],
   r'''
values = [42, 3.14, "text", [1, 2], True]

for value in values:
    print(type(value).__name__, isinstance(value, (int, float)))
# «Ausgabe§Output»:
# int True
# float True
# str False
# list False
# bool True
''',
   "`type(x)` zeigt den genauen Typ, `isinstance(x, typ)` prüft dagegen auch Unterklassen und akzeptiert ein Tupel "
   "mehrerer Typen. Deshalb gilt `True` als `int`, denn `bool` ist eine Unterklasse von `int`.",
   "`type(x)` shows the exact type, while `isinstance(x, type)` also accepts subclasses and a tuple of several types. "
   "That is why `True` counts as an `int`: `bool` is a subclass of `int`.")

_t("dataclass_asdict",
   ["Wie wandle ich eine Dataclass in ein Dictionary um?",
    "dataclass zu dict python",
    "objekt als json speichern dataclass",
    "asdict python"],
   ["How do I convert a dataclass to a dictionary?",
    "dataclass to dict python",
    "save a dataclass object as json",
    "asdict in python"],
   r'''
import json
from dataclasses import asdict, dataclass


@dataclass
class User:
    name: str
    age: int
    tags: list[str]


user = User("Lena", 28, ["admin"])
data = asdict(user)
print(data)  # {'name': 'Lena', 'age': 28, 'tags': ['admin']}
print(json.dumps(data))  # {"name": "Lena", "age": 28, "tags": ["admin"]}
print(User(**json.loads(json.dumps(data))) == user)  # True
''',
   "`asdict()` wandelt eine Dataclass rekursiv in ein Dictionary um, das `json.dumps()` direkt speichern kann. Zurück "
   "geht es mit `User(**daten)`, weil die Schlüssel den Feldnamen entsprechen.",
   "`asdict()` recursively converts a dataclass into a dictionary that `json.dumps()` can save directly. Going back "
   "works with `User(**data)` because the keys match the field names.")


# ============================================================================ Fehlerbehandlung
_kat("fehlerbehandlung")

_t("try_except",
   ["Wie fange ich Fehler in Python ab?",
    "try except python beispiel",
    "Wie verhindere ich, dass mein Programm bei einer falschen Eingabe abstürzt?",
    "division durch null abfangen"],
   ["How do I catch errors in Python?",
    "try except python example",
    "How do I stop my program from crashing on bad input?",
    "catch division by zero"],
   r'''
def safe_divide(a: float, b: float) -> float | None:
    try:
        return a / b
    except ZeroDivisionError:
        print("«Division durch null!§Division by zero!»")
        return None


print(safe_divide(10, 4))  # 2.5
print(safe_divide(1, 0))  # None
''',
   "Tritt im `try`-Block ein Fehler auf, springt Python in den passenden `except`-Block, statt das Programm zu "
   "beenden. Fang dabei gezielt die erwartete Ausnahme ab und nicht pauschal alle.",
   "If an error occurs in the `try` block, Python jumps to the matching `except` block instead of ending the program. "
   "Catch the specific exception you expect rather than everything.")

_t("try_else_finally",
   ["Wofür sind else und finally bei try except?",
    "try except mit else und finally",
    "Wann wird der finally-Block ausgeführt?",
    "code der nur ohne fehler laufen soll"],
   ["What are else and finally for in try except?",
    "try except else finally python",
    "When does the finally block run?",
    "code that should only run without errors"],
   r'''
def parse_age(text: str) -> int | None:
    try:
        age = int(text)
    except ValueError:
        print(f"«Keine Zahl§Not a number»: {text!r}")
        return None
    else:
        print("«Umwandlung erfolgreich§Conversion succeeded»")
        return age
    finally:
        print("«Prüfung beendet§Check finished»")


parse_age("42")
parse_age("abc")
# «Ausgabe§Output»:
# «Umwandlung erfolgreich§Conversion succeeded»
# «Prüfung beendet§Check finished»
# «Keine Zahl§Not a number»: 'abc'
# «Prüfung beendet§Check finished»
''',
   "`else` läuft nur, wenn im `try`-Block kein Fehler aufgetreten ist, und hält so den `try`-Block kurz. `finally` "
   "läuft immer, sogar nach einem `return`, und eignet sich zum Aufräumen.",
   "`else` runs only if no error occurred in the `try` block, which keeps the `try` block short. `finally` always "
   "runs, even after a `return`, and is the place for cleanup.")

_t("multiple_exceptions",
   ["Wie fange ich mehrere verschiedene Fehler ab?",
    "mehrere except blöcke python",
    "zwei exceptions in einem except",
    "fehlermeldung einer exception ausgeben"],
   ["How do I catch several different errors?",
    "multiple except blocks python",
    "two exceptions in one except",
    "print the message of an exception"],
   r'''
def read_value(data: dict, key: str) -> float:
    try:
        return float(data[key])
    except KeyError:
        print(f"«Schlüssel fehlt§Missing key»: {key}")
    except (TypeError, ValueError) as error:
        print(f"«Ungültiger Wert§Invalid value»: {error}")
    return 0.0


read_value({"a": "1.5"}, "b")
read_value({"a": "x"}, "a")
# «Ausgabe§Output»:
# «Schlüssel fehlt§Missing key»: b
# «Ungültiger Wert§Invalid value»: could not convert string to float: 'x'
''',
   "Python prüft die `except`-Blöcke der Reihe nach, also gehören speziellere Ausnahmen nach oben. Ein Tupel fängt "
   "mehrere Typen in einem Block, und `as error` gibt dir das Ausnahmeobjekt samt Meldung.",
   "Python checks the `except` blocks in order, so more specific exceptions belong at the top. A tuple catches "
   "several types in one block, and `as error` gives you the exception object with its message.")

_t("custom_exception",
   ["Wie erstelle ich eine eigene Exception in Python?",
    "eigene fehlerklasse python",
    "Wie löse ich selbst einen Fehler aus?",
    "raise mit eigener exception"],
   ["How do I create my own exception in Python?",
    "custom error class python",
    "How do I raise an error myself?",
    "raise a custom exception"],
   r'''
class InsufficientFundsError(Exception):
    def __init__(self, balance: float, amount: float) -> None:
        super().__init__(f"«Kontostand§Balance» {balance:.2f}, «benötigt§needed» {amount:.2f}")
        self.balance = balance
        self.amount = amount


def withdraw(balance: float, amount: float) -> float:
    if amount > balance:
        raise InsufficientFundsError(balance, amount)
    return balance - amount


try:
    withdraw(50, 80)
except InsufficientFundsError as error:
    print(f"«Fehler§Error»: {error}")  # «Fehler: Kontostand 50.00, benötigt 80.00§Error: Balance 50.00, needed 80.00»
''',
   "Eigene Ausnahmen erben von `Exception` und können zusätzliche Attribute wie `balance` mitbringen. `raise` löst "
   "sie aus, und der Aufrufer fängt gezielt genau diesen Fehler ab.",
   "Custom exceptions inherit from `Exception` and can carry extra attributes such as `balance`. `raise` triggers "
   "them, and the caller catches exactly this error.")

_t("raise_from",
   ["Wie wandle ich eine Exception in eine andere um, ohne die Ursache zu verlieren?",
    "raise from python",
    "exception chaining python",
    "Was bedeutet direct cause im Traceback bei Exceptions?"],
   ["How do I turn one exception into another without losing the cause?",
    "raise from in python",
    "exception chaining in python",
    "What does 'The above exception was the direct cause' mean?"],
   r'''
class ConfigError(Exception):
    pass


def load_port(settings: dict[str, str]) -> int:
    try:
        return int(settings["port"])
    except (KeyError, ValueError) as error:
        raise ConfigError("«Ungültiger Port in der Konfiguration§Invalid port in the configuration»") from error


try:
    load_port({"port": "80a"})
except ConfigError as error:
    print(type(error.__cause__).__name__)  # ValueError
''',
   "`raise ... from error` verknüpft die neue Ausnahme mit der ursprünglichen, die als `__cause__` erhalten bleibt "
   "und im Traceback mit „The above exception was the direct cause“ erscheint. So sieht der Aufrufer einen klaren "
   "Fehler, ohne dass die Ursache verloren geht.",
   "`raise ... from error` links the new exception to the original one, which is kept as `__cause__` and shows up in "
   "the traceback with \"The above exception was the direct cause\". The caller gets a clear error without losing "
   "the cause.")

_t("traceback_print",
   ["Wie gebe ich den kompletten Traceback einer Exception aus?",
    "fehler protokollieren ohne programmabbruch",
    "traceback modul python",
    "stacktrace ausgeben python"],
   ["How do I print the full traceback of an exception?",
    "log an error without stopping the program",
    "traceback module python",
    "print the stack trace in python"],
   r'''
import traceback

try:
    result = [1, 2, 3][5]
except IndexError:
    details = traceback.format_exc()
    print(details.strip().splitlines()[-1])  # IndexError: list index out of range
''',
   "`traceback.format_exc()` liefert den Traceback der gerade behandelten Ausnahme als String, `traceback.print_exc()` "
   "schreibt ihn direkt auf stderr. In größeren Programmen übernimmt das `logging.exception()`.",
   "`traceback.format_exc()` returns the traceback of the exception currently being handled as a string, and "
   "`traceback.print_exc()` writes it straight to stderr. In larger programs, `logging.exception()` takes care of "
   "this.")

_t("assert_statement",
   ["Wofür benutzt man assert in Python?",
    "assert python beispiel",
    "Soll ich assert für Eingabeprüfungen verwenden?",
    "annahmen im code prüfen"],
   ["What is assert used for in Python?",
    "assert python example",
    "Should I use assert to validate input?",
    "check assumptions in code"],
   r'''
def average(values: list[float]) -> float:
    assert values, "«Liste darf nicht leer sein§list must not be empty»"
    return sum(values) / len(values)


print(average([2, 4, 9]))  # 5.0

try:
    average([])
except AssertionError as error:
    print(error)  # «Liste darf nicht leer sein§list must not be empty»
''',
   "`assert bedingung, meldung` löst einen `AssertionError` aus, wenn die Bedingung falsch ist, und eignet sich für "
   "Annahmen und Tests. Für Eingabeprüfungen nimmst du besser `raise ValueError`, weil Python mit der Option `-O` "
   "alle asserts überspringt.",
   "`assert condition, message` raises an `AssertionError` if the condition is false and is meant for assumptions "
   "and tests. For input validation use `raise ValueError` instead, because Python skips all asserts when run with "
   "`-O`.")

_t("suppress_error",
   ["Wie ignoriere ich eine bestimmte Exception bewusst?",
    "Was macht contextlib.suppress?",
    "fehler stillschweigend ignorieren python",
    "datei löschen und ignorieren wenn sie fehlt"],
   ["How do I deliberately ignore a specific exception?",
    "contextlib suppress python",
    "silently ignore an error python",
    "delete a file and ignore it if missing"],
   r'''
import os
from contextlib import suppress

with suppress(FileNotFoundError):
    os.remove("«gibt_es_nicht.txt§does_not_exist.txt»")

print("«weiter geht's§carrying on»")  # «weiter geht's§carrying on»
''',
   "`suppress()` schluckt nur die genannten Ausnahmen und ist kürzer als `try` mit `except ...: pass`. Andere Fehler "
   "werden weiterhin gemeldet, deshalb ist das sicherer als ein leeres `except:`.",
   "`suppress()` swallows only the listed exceptions and is shorter than `try` with `except ...: pass`. Other errors "
   "are still raised, which makes it safer than a bare `except:`.")

_t("bare_except",
   ["Warum soll man kein leeres except benutzen?",
    "except Exception oder nur except",
    "alle fehler abfangen python",
    "Ist except: pass schlecht?"],
   ["Why shouldn't you use a bare except?",
    "except Exception or just except",
    "catch all errors python",
    "Is except: pass bad?"],
   r'''
import logging


def run_job() -> None:
    raise RuntimeError("«Festplatte voll§disk full»")


try:
    run_job()
except Exception:
    logging.exception("«Job fehlgeschlagen§Job failed»")
''',
   "Ein leeres `except:` fängt auch `KeyboardInterrupt` und `SystemExit` ab, sodass sich das Programm nicht einmal "
   "mit Strg+C beenden lässt. Wenn du wirklich alle Fehler abfangen musst, nimm `except Exception` und protokolliere "
   "den Fehler, statt ihn mit `pass` zu verschlucken.",
   "A bare `except:` also catches `KeyboardInterrupt` and `SystemExit`, so you can't even stop the program with "
   "Ctrl+C. If you really have to catch every error, use `except Exception` and log the error instead of swallowing "
   "it with `pass`.",
   stderr="«Job fehlgeschlagen§Job failed»")


# ============================================================================ Dateien
_kat("dateien")

_t("pathlib_read_write",
   ["Wie lese und schreibe ich eine Textdatei in Python?",
    "datei einlesen python",
    "text in datei speichern python",
    "Wie öffne ich eine Datei mit pathlib?"],
   ["How do I read and write a text file in Python?",
    "read a file python",
    "save text to a file python",
    "How do I open a file with pathlib?"],
   r'''
from pathlib import Path

path = Path("«beispiel.txt§example.txt»")
path.write_text("«Erste Zeile§First line»\n«Zweite Zeile§Second line»\n", encoding="utf-8")

content = path.read_text(encoding="utf-8")
print(content.splitlines())  # «['Erste Zeile', 'Zweite Zeile']§['First line', 'Second line']»
''',
   "`write_text()` legt die Datei an oder überschreibt sie, `read_text()` liest sie komplett als String. Gib "
   "`encoding=\"utf-8\"` immer an, sonst hängt das Ergebnis vom Betriebssystem ab und Umlaute können kaputtgehen.",
   "`write_text()` creates or overwrites the file and `read_text()` reads all of it as a string. Always pass "
   "`encoding=\"utf-8\"`, otherwise the result depends on the operating system and special characters can break.")

_t("with_open",
   ["Wie öffne ich eine Datei mit with in Python?",
    "with open python beispiel",
    "Warum benutzt man with beim Öffnen von Dateien?",
    "datei schreiben mit open"],
   ["How do I open a file with with in Python?",
    "with open python example",
    "Why do people use with when opening files?",
    "write a file with open"],
   r'''
with open("«beispiel_einkauf.txt§example_shopping.txt»", "w", encoding="utf-8") as file:
    file.write("«Milch§milk»\n")
    file.write("«Brot§bread»\n")

with open("«beispiel_einkauf.txt§example_shopping.txt»", encoding="utf-8") as file:
    for line in file:
        print(line.strip())
# «Ausgabe§Output»:
# «Milch§milk»
# «Brot§bread»
''',
   "`with` schließt die Datei automatisch, sobald der Block endet, auch wenn darin ein Fehler auftritt. Modus `\"w\"` "
   "überschreibt, ohne Modus wird gelesen, und die for-Schleife liest Zeile für Zeile, ohne die ganze Datei in den "
   "Speicher zu laden.",
   "`with` closes the file automatically when the block ends, even if an error occurs inside it. Mode `\"w\"` "
   "overwrites, no mode means read, and the for loop reads line by line without loading the whole file into memory.")

_t("read_lines",
   ["Wie lese ich eine Datei Zeile für Zeile in eine Liste?",
    "zeilen einer datei zählen python",
    "datei in liste einlesen ohne zeilenumbruch",
    "leere zeilen beim einlesen überspringen"],
   ["How do I read a file line by line into a list?",
    "count the lines of a file python",
    "read a file into a list without newlines",
    "skip empty lines when reading a file"],
   mit_dateien(r'''
from pathlib import Path

lines = Path("«namen.txt§names.txt»").read_text(encoding="utf-8").splitlines()
names = [line.strip() for line in lines if line.strip()]

print(len(lines), len(names))  # 4 3
print(names)  # ['Anna', 'Ben', 'Lena']
''', {"«namen.txt§names.txt»": "Anna\nBen\n\nLena"},
       "Angenommen, `namen.txt` enthält:", "Suppose `names.txt` contains:"),
   "`splitlines()` trennt an den Zeilenumbrüchen und entfernt sie dabei, und die Comprehension wirft leere Zeilen "
   "weg. Für sehr große Dateien liest du besser mit `with open(...)` und einer for-Schleife Zeile für Zeile.",
   "`splitlines()` splits at the line breaks and removes them, and the comprehension drops empty lines. For very "
   "large files, read line by line with `with open(...)` and a for loop instead.")

_t("append_file",
   ["Wie hänge ich Text an eine bestehende Datei an?",
    "an datei anhängen python",
    "datei nicht überschreiben sondern ergänzen",
    "log zeile in datei schreiben python"],
   ["How do I append text to an existing file?",
    "append to a file python",
    "add to a file instead of overwriting it",
    "write a log line to a file python"],
   r'''
from datetime import datetime

with open("app.log", "a", encoding="utf-8") as log:
    log.write(f"{datetime.now():%Y-%m-%d %H:%M:%S} «Programm gestartet§program started»\n")

with open("app.log", encoding="utf-8") as log:
    print(len(log.readlines()))  # 1
''',
   "Modus `\"a\"` (append) hängt an das Dateiende an und legt die Datei an, falls sie fehlt; `\"w\"` würde den Inhalt "
   "jedes Mal löschen. Den Zeilenumbruch `\\n` musst du selbst anhängen.",
   "Mode `\"a\"` (append) adds to the end of the file and creates it if it doesn't exist; `\"w\"` would erase the "
   "content every time. You have to add the newline `\\n` yourself.")

_t("list_files",
   ["Wie liste ich alle Dateien in einem Ordner auf?",
    "alle txt dateien in einem ordner finden python",
    "dateien rekursiv suchen python",
    "glob mit pathlib"],
   ["How do I list all files in a folder?",
    "find all txt files in a folder python",
    "search files recursively python",
    "glob with pathlib"],
   r'''
from pathlib import Path

folder = Path("«projekt§project»")
(folder / "src").mkdir(parents=True, exist_ok=True)
for name in ["readme.txt", "notes.txt", "src/main.py", "src/todo.txt"]:
    (folder / name).touch()

print(sorted(p.name for p in folder.iterdir()))  # ['notes.txt', 'readme.txt', 'src']
print(sorted(p.name for p in folder.glob("*.txt")))  # ['notes.txt', 'readme.txt']
nested = sorted(p.relative_to(folder).as_posix() for p in folder.rglob("*.txt"))
print(nested)  # ['notes.txt', 'readme.txt', 'src/todo.txt']
''',
   "`iterdir()` liefert alle Einträge direkt im Ordner, `glob(\"*.txt\")` nur passende Namen und `rglob()` sucht "
   "zusätzlich in allen Unterordnern. Die Reihenfolge ist nicht festgelegt, deshalb sortiert das Beispiel.",
   "`iterdir()` yields every entry directly in the folder, `glob(\"*.txt\")` only matching names and `rglob()` also "
   "searches all subfolders. The order is not guaranteed, which is why the example sorts.")

_t("mkdir_exists",
   ["Wie erstelle ich einen Ordner in Python?",
    "ordner mit unterordnern anlegen python",
    "ordner anlegen falls nicht vorhanden python"],
   ["How do I create a folder in Python?",
    "create a folder with subfolders python",
    "create a directory if it does not exist python"],
   r'''
from pathlib import Path

target = Path("«beispiel_daten/2024/berichte§example_data/2024/reports»")
target.mkdir(parents=True, exist_ok=True)
print(target.is_dir())  # True
''',
   "`parents=True` legt fehlende Zwischenordner mit an und `exist_ok=True` verhindert einen Fehler, wenn der Ordner "
   "schon existiert.",
   "`parents=True` also creates missing intermediate folders and `exist_ok=True` avoids an error if the folder "
   "already exists.")

_t("file_exists",
   ["Wie prüfe ich, ob eine Datei in Python existiert?",
    "prüfen ob datei existiert python",
    "Wie prüfe ich, ob ein Pfad eine Datei oder ein Ordner ist?"],
   ["How do I check if a file exists in Python?",
    "check if a file exists python",
    "How do I check if a path is a file or a folder?"],
   r'''
from pathlib import Path

path = Path("«notizen.txt§notes.txt»")
if path.is_file():
    print("«Datei vorhanden§File found»")
elif path.is_dir():
    print("«Das ist ein Ordner§That is a folder»")
else:
    print("«Nicht gefunden§Not found»")
# «Ausgabe§Output»:
# «Nicht gefunden§Not found»
''',
   "`is_file()` und `is_dir()` prüfen, was unter dem Pfad liegt, `exists()` nur, ob es ihn überhaupt gibt. "
   "Geprüft wird nur, angelegt oder verändert wird nichts.",
   "`is_file()` and `is_dir()` check what is at the path, `exists()` only whether it exists at all. This only "
   "checks, nothing is created or changed.")

_t("delete_files",
   ["Wie lösche ich eine Datei in Python?",
    "datei entfernen wenn vorhanden",
    "python datei löschen"],
   ["How do I delete a file in Python?",
    "remove a file if it exists",
    "python delete file"],
   r'''
from pathlib import Path

path = Path("«beispiel.txt§example.txt»")
path.write_text("x", encoding="utf-8")  # «Beispieldatei§example file»

path.unlink()
path.unlink(missing_ok=True)  # «kein Fehler, wenn sie schon fehlt§no error if it's already gone»
print(path.exists())  # False
''',
   "`unlink()` löscht eine Datei, mit `missing_ok=True` auch ohne Fehler, wenn sie fehlt. Gelöschtes landet nicht "
   "im Papierkorb, also prüf den Pfad vorher genau.",
   "`unlink()` deletes a file, and with `missing_ok=True` there's no error if it's missing. Deleted files don't go "
   "to the recycle bin, so double-check the path first.")

_t("delete_folder",
   ["Wie lösche ich einen Ordner mit Inhalt in Python?",
    "ordner mit inhalt löschen python",
    "unlink und rmtree python"],
   ["How do I delete a folder with its contents in Python?",
    "delete a folder with its contents python",
    "unlink and rmtree python"],
   r'''
import shutil
from pathlib import Path

folder = Path("«beispiel_ordner§example_folder»")
(folder / "sub").mkdir(parents=True, exist_ok=True)  # «Beispielordner§example folder»
(folder / "sub" / "a.txt").write_text("x", encoding="utf-8")

shutil.rmtree(folder)
print(folder.exists())  # False
''',
   "`shutil.rmtree()` löscht einen Ordner samt Inhalt ohne Rückfrage und ohne Papierkorb, also prüf den Pfad "
   "vorher genau. Eine einzelne Datei löschst du mit `Path.unlink()`.",
   "`shutil.rmtree()` deletes a folder with everything in it, without asking and without a recycle bin, so "
   "double-check the path first. For a single file use `Path.unlink()`.")

_t("copy_move",
   ["Wie kopiere oder verschiebe ich eine Datei mit Python?",
    "dateien kopieren und verschieben python",
    "shutil copy move beispiel"],
   ["How do I copy or move a file with Python?",
    "copy and move files python",
    "shutil copy move example"],
   r'''
import shutil
from pathlib import Path

Path("«beispiel.txt§example.txt»").write_text("«Inhalt§content»", encoding="utf-8")
Path("«beispiel_archiv§example_archive»").mkdir(exist_ok=True)

shutil.copy2("«beispiel.txt§example.txt»", "«beispiel_kopie.txt§example_copy.txt»")
shutil.move("«beispiel_kopie.txt§example_copy.txt»", "«beispiel_archiv§example_archive»/")

names = sorted(p.name for p in Path(".").rglob("*.txt"))
print(names)  # «['beispiel.txt', 'beispiel_kopie.txt']§['example.txt', 'example_copy.txt']»
''',
   "`shutil.copy2()` kopiert die Datei samt Zeitstempeln, `shutil.move()` verschiebt sie, auch auf ein anderes "
   "Laufwerk. Vorhandene Zieldateien werden dabei ersetzt.",
   "`shutil.copy2()` copies the file including its timestamps, and `shutil.move()` moves it, even to another drive. "
   "Existing target files get replaced.")

_t("file_copy",
   ["Wie kopiere ich eine Datei in Python?",
    "datei kopieren python",
    "shutil copy2 beispiel"],
   ["How do I copy a file in Python?",
    "copy a file python",
    "shutil copy2 example"],
   r'''
import shutil
from pathlib import Path

Path("«beispiel.txt§example.txt»").write_text("«Inhalt§content»", encoding="utf-8")

shutil.copy2("«beispiel.txt§example.txt»", "«beispiel_kopie.txt§example_copy.txt»")
print(Path("«beispiel_kopie.txt§example_copy.txt»").read_text(encoding="utf-8"))  # «Inhalt§content»
''',
   "`shutil.copy2()` kopiert Inhalt und Zeitstempel. Gibt es das Ziel schon, wird es ohne Rückfrage ersetzt.",
   "`shutil.copy2()` copies the content and timestamps. If the target exists, it is replaced without asking.")

_t("file_rename",
   ["Wie benenne ich eine Datei in Python um?",
    "datei umbenennen python",
    "path rename python"],
   ["How do I rename a file in Python?",
    "rename a file python",
    "path rename python example"],
   r'''
from pathlib import Path

path = Path("«beispiel.txt§example.txt»")
path.write_text("«Inhalt§content»", encoding="utf-8")  # «Beispieldatei§example file»

renamed = path.rename("«beispiel_2024.txt§example_2024.txt»")
print(renamed.name, path.exists())  # «beispiel_2024.txt§example_2024.txt» False
''',
   "`Path.rename()` benennt um und gibt den neuen Pfad zurück. Unter Windows gibt es einen Fehler, wenn das Ziel "
   "schon existiert, unter Linux und macOS wird es ersetzt.",
   "`Path.rename()` renames the file and returns the new path. On Windows it fails if the target exists, on Linux "
   "and macOS it replaces it.")

_t("file_size",
   ["Wie finde ich heraus, wie groß eine Datei ist?",
    "dateigröße python",
    "größe in kb und mb anzeigen python",
    "Wann wurde eine Datei zuletzt geändert?"],
   ["How do I find out how big a file is?",
    "file size python",
    "show size in kb and mb python",
    "When was a file last modified?"],
   r'''
from datetime import datetime
from pathlib import Path


def human_size(size: float) -> str:
    for unit in ["B", "KB", "MB", "GB"]:
        if size < 1024:
            return f"{size:.1f} {unit}"
        size /= 1024
    return f"{size:.1f} TB"


path = Path("«beispiel.bin§example.bin»")
path.write_bytes(b"\0" * 2_500_000)

info = path.stat()
print(info.st_size)  # 2500000
print(human_size(info.st_size))  # 2.4 MB
modified = datetime.fromtimestamp(info.st_mtime)
print(f"{modified:%Y-%m-%d %H:%M}")
''',
   "`stat()` liefert Größe in Bytes (`st_size`) und Änderungszeit (`st_mtime`) als Zeitstempel, den "
   "`datetime.fromtimestamp()` in Datum und Uhrzeit umwandelt. `human_size()` teilt so lange durch 1024, bis die "
   "Zahl unter 1024 liegt.",
   "`stat()` returns the size in bytes (`st_size`) and the modification time (`st_mtime`) as a timestamp, which "
   "`datetime.fromtimestamp()` turns into a date and time. `human_size()` keeps dividing by 1024 until the number is "
   "below 1024.")

_t("path_parts",
   ["Wie setze ich Pfade in Python richtig zusammen?",
    "pfad zusammenbauen python",
    "dateiname und ordner aus einem pfad holen",
    "os.path.join oder pathlib"],
   ["How do I build paths correctly in Python?",
    "join paths python",
    "get the file name and folder from a path",
    "os.path.join or pathlib"],
   r'''
from pathlib import Path

path = Path("«projekt§project»") / "src" / "main.py"
print(path.as_posix())  # «projekt§project»/src/main.py
print(path.name)  # main.py
print(path.stem, path.suffix)  # main .py
print(path.parent.as_posix())  # «projekt§project»/src
print(path.parts)  # ('«projekt§project»', 'src', 'main.py')
''',
   "Der Operator `/` verbindet Pfadteile und setzt automatisch das richtige Trennzeichen für Windows oder Linux. "
   "`name`, `stem`, `suffix` und `parent` zerlegen den Pfad, ohne dass du Strings selbst schneiden musst; "
   "`os.path.join()` funktioniert weiterhin, aber `pathlib` ist die modernere und meist lesbarere Wahl.",
   "The `/` operator joins path parts and uses the right separator for Windows or Linux automatically. `name`, "
   "`stem`, `suffix` and `parent` take the path apart without you having to slice strings yourself; "
   "`os.path.join()` still works, but `pathlib` is the more modern and usually more readable choice.")

_t("script_dir",
   ["Wie finde ich den Ordner, in dem mein Python-Skript liegt?",
    "datei relativ zum skript öffnen",
    "__file__ python ordner",
    "Warum findet mein Skript die Datei nicht, wenn ich es woanders starte?"],
   ["How do I find the folder my Python script is in?",
    "open a file relative to the script",
    "__file__ python folder",
    "Why can't my script find the file when I start it from elsewhere?"],
   r'''
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
config_path = BASE_DIR / "config.json"

print(config_path.parent == BASE_DIR)  # True
print(Path.cwd().is_dir())  # True
''',
   "Relative Pfade wie `\"config.json\"` beziehen sich auf das aktuelle Arbeitsverzeichnis, nicht auf den Ort des "
   "Skripts. `Path(__file__).resolve().parent` ist dagegen immer der Ordner der Skriptdatei.",
   "Relative paths like `\"config.json\"` refer to the current working directory, not to where the script lives. "
   "`Path(__file__).resolve().parent`, on the other hand, is always the folder of the script file.")

_t("tempfile_dir",
   ["Wie erstelle ich einen temporären Ordner in Python?",
    "temporäre datei python",
    "tempfile modul beispiel",
    "ordner der nach benutzung automatisch gelöscht wird"],
   ["How do I create a temporary folder in Python?",
    "temporary file python",
    "tempfile module example",
    "folder that is deleted automatically after use"],
   r'''
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    work = Path(tmp) / "result.txt"
    work.write_text("42", encoding="utf-8")
    print(work.read_text(encoding="utf-8"))  # 42

print(Path(tmp).exists())  # False
''',
   "`TemporaryDirectory()` legt einen eindeutigen Ordner im Temp-Verzeichnis an und löscht ihn samt Inhalt, sobald "
   "der `with`-Block endet. Für eine einzelne Datei gibt es `tempfile.NamedTemporaryFile()`.",
   "`TemporaryDirectory()` creates a unique folder in the temp directory and deletes it with all its contents as "
   "soon as the `with` block ends. For a single file there is `tempfile.NamedTemporaryFile()`.")

_t("binary_copy",
   ["Wie lese und schreibe ich Binärdateien in Python?",
    "bilddatei in python kopieren ohne shutil",
    "datei in blöcken lesen python",
    "rb und wb modus python"],
   ["How do I read and write binary files in Python?",
    "copy an image file in python without shutil",
    "read a file in chunks python",
    "rb and wb mode python"],
   r'''
from pathlib import Path

Path("«beispiel_bild.png§example_image.png»").write_bytes(bytes(range(256)) * 1000)

with open("«beispiel_bild.png§example_image.png»", "rb") as source, open("«beispiel_kopie.png§example_copy.png»", "wb") as target:
    while chunk := source.read(64 * 1024):
        target.write(chunk)

print(Path("«beispiel_kopie.png§example_copy.png»").read_bytes() == Path("«beispiel_bild.png§example_image.png»").read_bytes())  # True
''',
   "Im Modus `\"rb\"` und `\"wb\"` liest und schreibst du Bytes, ohne Kodierung und ohne Umwandlung der "
   "Zeilenumbrüche. Die Schleife mit dem Walross-Operator `:=` kopiert in Blöcken von 64 KB, so bleibt auch bei "
   "großen Dateien der Speicherbedarf klein.",
   "Modes `\"rb\"` and `\"wb\"` read and write bytes, with no encoding and no newline conversion. The loop with the "
   "walrus operator `:=` copies in 64 KB chunks, which keeps memory use low even for large files.")

_t("largest_files",
   ["Wie finde ich die größten Dateien in einem Ordner?",
    "dateien nach größe sortieren python",
    "die fünf größten dateien finden",
    "speicherfresser im ordner finden python"],
   ["How do I find the largest files in a folder?",
    "sort files by size python",
    "find the five largest files",
    "find what takes up space in a folder python"],
   r'''
from pathlib import Path

folder = Path("«beispiel_daten§example_data»")
folder.mkdir(exist_ok=True)
for name, size in [("a.txt", 300), ("b.txt", 1200), ("c.txt", 50)]:
    (folder / name).write_bytes(b"x" * size)

files = [p for p in folder.rglob("*") if p.is_file()]
largest = sorted(files, key=lambda p: p.stat().st_size, reverse=True)[:5]
for path in largest:
    print(f"{path.stat().st_size:>8} {path.name}")
# «Ausgabe§Output»:
#     1200 b.txt
#      300 a.txt
#       50 c.txt
''',
   "`rglob(\"*\")` geht alle Unterordner durch, `is_file()` filtert die Ordner heraus und `sorted()` ordnet nach "
   "`st_size`. `[:5]` schneidet die ersten fünf ab, `:>8` richtet die Größen rechtsbündig aus.",
   "`rglob(\"*\")` walks through all subfolders, `is_file()` filters out the folders and `sorted()` orders by "
   "`st_size`. `[:5]` keeps the first five, and `:>8` right-aligns the sizes.")


# ============================================================================ CSV und JSON
_kat("csv_json")

_t("csv_read",
   ["Wie lese ich eine CSV-Datei in Python ein?",
    "csv datei einlesen python",
    "csv mit spaltennamen lesen",
    "csv.DictReader beispiel"],
   ["How do I read a CSV file in Python?",
    "read a csv file python",
    "read a csv with column names",
    "csv.DictReader example"],
   mit_dateien(r'''
import csv

with open("«noten.csv§grades.csv»", newline="", encoding="utf-8") as file:
    for row in csv.DictReader(file):
        print(f"{row['name']}: {float(row['points']):.1f}")
# «Ausgabe§Output»:
# Anna: 87.5
# Ben: 92.0
# Lena: 78.0
''', {"«noten.csv§grades.csv»": "name,points\nAnna,87.5\nBen,92\nLena,78"},
       "Angenommen, `noten.csv` enthält:", "Suppose `grades.csv` contains:"),
   "`csv.DictReader` nimmt die erste Zeile als Spaltennamen und liefert jede weitere Zeile als Dictionary. Alle Werte "
   "sind Strings, Zahlen wandelst du selbst mit `int()` oder `float()` um.",
   "`csv.DictReader` uses the first line as column names and yields every following row as a dictionary. All values "
   "are strings, so you convert numbers yourself with `int()` or `float()`.",
   follow=[fu("Und wenn die Datei Semikolons statt Kommas hat?", "And if the file uses semicolons instead of commas?",
              mit_dateien(r'''
import csv

with open("«export.csv§export.csv»", newline="", encoding="utf-8-sig") as file:
    rows = list(csv.DictReader(file, delimiter=";"))

print(rows[0])  # «{'Name': 'Anna', 'Betrag': '12,50'}§{'Name': 'Anna', 'Amount': '12,50'}»
print(float(rows[0]["«Betrag§Amount»"].replace(",", ".")))  # 12.5
''', {"«export.csv§export.csv»": "\ufeff«Name;Betrag§Name;Amount»\nAnna;12,50\nBen;7,25"},
                          "Angenommen, `export.csv` (aus Excel, mit BOM am Anfang) enthält:",
                          "Suppose `export.csv` (saved by Excel, starting with a BOM) contains:"),
              "`delimiter=\";\"` stellt das Trennzeichen um, wie es Excel mit deutschen Einstellungen schreibt. "
              "`utf-8-sig` entfernt die unsichtbare BOM am Dateianfang, und Dezimalkommas ersetzt du vor `float()` "
              "durch Punkte.",
              "`delimiter=\";\"` switches the separator, as Excel writes it with many European locale settings. "
              "`utf-8-sig` removes the invisible BOM at the start of the file, and decimal commas must be replaced "
              "with dots before `float()`.")])

_t("csv_write",
   ["Wie schreibe ich Daten in eine CSV-Datei?",
    "csv datei erstellen python",
    "liste von dicts als csv speichern",
    "Warum habe ich leere Zeilen in meiner CSV unter Windows?"],
   ["How do I write data to a CSV file?",
    "create a csv file python",
    "save a list of dicts as csv",
    "Why are there empty lines in my CSV on Windows?"],
   r'''
import csv

people = [
    {"name": "Anna", "city": "«Köln§Boston»"},
    {"name": "Ben", "city": "«Bonn§Denver»"},
]

with open("«personen.csv§people.csv»", "w", newline="", encoding="utf-8") as file:
    writer = csv.DictWriter(file, fieldnames=["name", "city"])
    writer.writeheader()
    writer.writerows(people)

with open("«personen.csv§people.csv»", encoding="utf-8") as file:
    print(file.read().splitlines())  # «['name,city', 'Anna,Köln', 'Ben,Bonn']§['name,city', 'Anna,Boston', 'Ben,Denver']»
''',
   "`DictWriter` schreibt Dictionaries als Zeilen, `writeheader()` die Kopfzeile mit den Spaltennamen. `newline=\"\"` "
   "ist wichtig, sonst entstehen unter Windows leere Zwischenzeilen.",
   "`DictWriter` writes dictionaries as rows and `writeheader()` the header line with the column names. "
   "`newline=\"\"` matters, otherwise you get empty lines in between on Windows.")

_t("json_dump_load",
   ["Wie speichere ich Daten als JSON-Datei?",
    "json datei lesen und schreiben python",
    "dictionary als json speichern",
    "json.dump und json.load beispiel"],
   ["How do I save data as a JSON file?",
    "read and write a json file python",
    "save a dictionary as json",
    "json.dump and json.load example"],
   r'''
import json

settings = {"theme": "dark", "volume": 70, "languages": ["«de§en»", "fr"]}

with open("settings.json", "w", encoding="utf-8") as file:
    json.dump(settings, file, indent=2, ensure_ascii=False)

with open("settings.json", encoding="utf-8") as file:
    loaded = json.load(file)

print(loaded == settings)  # True
print(loaded["languages"][0])  # «de§en»
''',
   "`json.dump()` schreibt ein Python-Objekt in eine Datei und `json.load()` liest es wieder ein. `indent=2` macht "
   "die Datei lesbar, und `ensure_ascii=False` speichert Umlaute direkt statt als `\\u00fc`.",
   "`json.dump()` writes a Python object to a file and `json.load()` reads it back. `indent=2` makes the file "
   "readable, and `ensure_ascii=False` stores non-ASCII characters directly instead of as `\\u00fc`.")

_t("json_string",
   ["Wie wandle ich einen JSON-String in ein Dictionary um?",
    "json parsen python",
    "dict in json string umwandeln",
    "json.loads und json.dumps"],
   ["How do I convert a JSON string into a dictionary?",
    "parse json python",
    "convert a dict to a json string",
    "json.loads and json.dumps"],
   r'''
import json

text = '{"name": "Mia", "age": 9, "pets": ["cat"], "active": true, "note": null}'
data = json.loads(text)
print(data)  # {'name': 'Mia', 'age': 9, 'pets': ['cat'], 'active': True, 'note': None}

print(json.dumps({"ok": True, "items": (1, 2)}))  # {"ok": true, "items": [1, 2]}
''',
   "`json.loads()` macht aus einem JSON-String Python-Objekte, `json.dumps()` umgekehrt. Dabei wird `true` zu `True`, "
   "`null` zu `None`, und Tupel werden zu JSON-Listen.",
   "`json.loads()` turns a JSON string into Python objects and `json.dumps()` does the reverse. Along the way `true` "
   "becomes `True`, `null` becomes `None`, and tuples become JSON lists.")

_t("json_nested",
   ["Wie greife ich auf verschachtelte JSON-Daten zu?",
    "werte aus json antwort auslesen",
    "json mit listen und objekten durchgehen",
    "verschachteltes json python"],
   ["How do I access nested JSON data?",
    "read values from a json response",
    "loop through json with lists and objects",
    "nested json python"],
   r'''
import json

raw = """
{"order": 1042,
 "customer": {"name": "Ben", "email": "ben@example.com"},
 "items": [{"product": "«Tasse§mug»", "qty": 2, "price": 8.5},
           {"product": "«Teller§plate»", "qty": 4, "price": 4.0}]}
"""
order = json.loads(raw)

print(order["customer"]["name"])  # Ben
print(sum(item["qty"] * item["price"] for item in order["items"]))  # 33.0
print([item["product"] for item in order["items"]])  # «['Tasse', 'Teller']§['mug', 'plate']»
''',
   "JSON-Objekte werden zu Dictionaries und JSON-Arrays zu Listen, du kombinierst also einfach Schlüssel und "
   "Indizes. Über Listen gehst du mit Schleifen oder Comprehensions.",
   "JSON objects become dictionaries and JSON arrays become lists, so you simply combine keys and indices. You go "
   "through lists with loops or comprehensions.")

_t("json_datetime",
   ["Warum bekomme ich 'Object of type datetime is not JSON serializable'?",
    "datetime in json speichern python",
    "json dumps mit eigenen objekten",
    "nicht serialisierbare objekte in json"],
   ["Why do I get 'Object of type datetime is not JSON serializable'?",
    "store a datetime in json python",
    "json dumps with custom objects",
    "objects that can't be serialized to json"],
   r'''
import json
from datetime import date, datetime


def to_json(value: object) -> str:
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    raise TypeError(f"{type(value).__name__} «ist nicht JSON-fähig§is not JSON serializable»")


event = {"title": "Release", "day": date(2024, 5, 17)}
text = json.dumps(event, default=to_json)
print(text)  # {"title": "Release", "day": "2024-05-17"}
print(date.fromisoformat(json.loads(text)["day"]))  # 2024-05-17
''',
   "JSON kennt nur Strings, Zahlen, Listen, Objekte, Wahrheitswerte und `null`, deshalb schlägt ein `datetime` fehl. "
   "`default=` bekommt jedes unbekannte Objekt und wandelt es hier in einen ISO-String um, der sich mit "
   "`fromisoformat()` zurücklesen lässt.",
   "JSON only knows strings, numbers, lists, objects, booleans and `null`, so a `datetime` fails. `default=` receives "
   "every unknown object and here turns it into an ISO string that `fromisoformat()` can read back.")

_t("csv_to_json",
   ["Wie wandle ich eine CSV-Datei in JSON um?",
    "csv zu json python",
    "csv in liste von dictionaries umwandeln",
    "konvertiere csv nach json"],
   ["How do I convert a CSV file to JSON?",
    "csv to json python",
    "turn a csv into a list of dictionaries",
    "convert csv to json"],
   mit_dateien(r'''
import csv
import json
from pathlib import Path

with open("«produkte.csv§products.csv»", newline="", encoding="utf-8") as file:
    rows = [{**row, "price": float(row["price"])} for row in csv.DictReader(file)]

Path("«produkte.json§products.json»").write_text(json.dumps(rows, indent=2, ensure_ascii=False), encoding="utf-8")
print(rows[1])  # «{'name': 'Lampe', 'price': 24.9}§{'name': 'lamp', 'price': 24.9}»
''', {"«produkte.csv§products.csv»": "name,price\n«Stuhl§chair»,49.0\n«Lampe§lamp»,24.90"},
       "Angenommen, `produkte.csv` enthält:", "Suppose `products.csv` contains:"),
   "`DictReader` liefert jede Zeile als Dictionary, `{**row, \"price\": ...}` übernimmt sie und ersetzt den Preis "
   "durch eine Zahl. `json.dumps()` mit `indent=2` schreibt die Liste dann lesbar formatiert.",
   "`DictReader` yields every row as a dictionary, and `{**row, \"price\": ...}` copies it and replaces the price "
   "with a number. `json.dumps()` with `indent=2` then writes the list in a readable format.")


# ============================================================================ Reguläre Ausdrücke
_kat("regex")

_t("regex_findall",
   ["Wie finde ich alle Zahlen in einem String?",
    "regex alle treffer finden python",
    "zahlen aus text extrahieren python",
    "re.findall beispiel"],
   ["How do I find all numbers in a string?",
    "regex find all matches python",
    "extract numbers from text python",
    "re.findall example"],
   r'''
import re

text = "«Bestellung 12: 3 Äpfel für 4,50 Euro und 10 Birnen§Order 12: 3 apples for 4.50 dollars and 10 pears»"

print(re.findall(r"\d+", text))  # «['12', '3', '4', '50', '10']§['12', '3', '4', '50', '10']»
print(re.findall(r"\d+(?:[.,]\d+)?", text))  # «['12', '3', '4,50', '10']§['12', '3', '4.50', '10']»
''',
   "`re.findall()` liefert alle Treffer als Liste von Strings, `\\d+` steht für eine oder mehrere Ziffern. Die "
   "Gruppe `(?:[.,]\\d+)?` nimmt optional einen Dezimalteil mit, ohne selbst als Gruppe zurückgegeben zu werden.",
   "`re.findall()` returns all matches as a list of strings, and `\\d+` means one or more digits. The group "
   "`(?:[.,]\\d+)?` optionally includes a decimal part without being returned as a group itself.")

_t("regex_validate",
   ["Wie prüfe ich mit Regex, ob eine Eingabe ein bestimmtes Format hat?",
    "postleitzahl mit regex prüfen python",
    "re.fullmatch oder re.match",
    "eingabe validieren mit regulärem ausdruck"],
   ["How do I check with regex whether input has a certain format?",
    "validate a zip code with regex python",
    "re.fullmatch or re.match in python",
    "validate input with a regular expression"],
   r'''
import re

POSTAL_CODE = re.compile(«r"[0-9]{5}"§r"[0-9]{5}(-[0-9]{4})?"»)

for value in [«"10115", "1011", "10115a"§"90210", "90210-1234", "9021"»]:
    print(value, bool(POSTAL_CODE.fullmatch(value)))
# «Ausgabe§Output»:
# «10115 True§90210 True»
# «1011 False§90210-1234 True»
# «10115a False§9021 False»
''',
   "`fullmatch()` ist nur wahr, wenn der ganze String zum Muster passt, hier genau fünf Ziffern wie bei deutschen "
   "Postleitzahlen. `re.match()` prüft dagegen nur den Anfang, deshalb würde `10115a` damit fälschlich durchgehen; `[0-9]` "
   "statt `\\d` lässt nur die Ziffern 0 bis 9 zu, denn `\\d` passt auch auf Ziffern anderer Schriften.",
   "`fullmatch()` is only true if the whole string matches the pattern, here five digits with an optional four-digit "
   "extension. `re.match()` only checks the beginning, so it would wrongly accept `90210x`, and `[0-9]` instead of "
   "`\\d` allows only the digits 0 to 9, because `\\d` also matches digits from other scripts.")

_t("regex_groups",
   ["Wie lese ich mit Regex Teile eines Strings aus?",
    "gruppen in regulären ausdrücken python",
    "benannte gruppen regex python",
    "datum aus text extrahieren regex"],
   ["How do I extract parts of a string with regex?",
    "groups in regular expressions python",
    "named groups regex python",
    "extract a date from text with regex"],
   r'''
import re

line = "«Rechnung vom 2024-03-15, Betrag 99 EUR§Invoice from 2024-03-15, amount 99 USD»"
match = re.search(r"(?P<year>\d{4})-(?P<month>\d{2})-(?P<day>\d{2})", line)

if match:
    print(match.group(0))  # 2024-03-15
    print(match["day"], match["month"], match["year"])  # 15 03 2024
    print(match.groupdict())  # {'year': '2024', 'month': '03', 'day': '15'}
''',
   "`re.search()` findet den ersten Treffer irgendwo im String und gibt ein Match-Objekt oder `None` zurück, "
   "deshalb die Prüfung mit `if`. `(?P<name>...)` benennt eine Gruppe, die du dann mit `match[\"name\"]` ausliest.",
   "`re.search()` finds the first match anywhere in the string and returns a match object or `None`, hence the `if` "
   "check. `(?P<name>...)` names a group, which you then read with `match[\"name\"]`.")

_t("regex_sub",
   ["Wie ersetze ich Text mit Regex?",
    "mehrere leerzeichen durch eins ersetzen python",
    "re.sub beispiel",
    "telefonnummer im text unkenntlich machen"],
   ["How do I replace text with regex?",
    "replace multiple spaces with one python",
    "re.sub example",
    "mask a phone number in a text"],
   r'''
import re

text = "«Ruf   mich an:  030 2345678   oder 089 1234567§Call   me at:  555 2345678   or 555 1234567»"

clean = re.sub(r"\s+", " ", text)
print(clean)  # «Ruf mich an: 030 2345678 oder 089 1234567§Call me at: 555 2345678 or 555 1234567»
print(re.sub(r"\d(?=\d{3})", "*", clean))  # «Ruf mich an: 030 ****678 oder 089 ****567§Call me at: 555 ****678 or 555 ****567»
''',
   "`re.sub(muster, ersatz, text)` ersetzt alle Treffer, `\\s+` fasst dabei beliebig viel Leerraum zusammen. Der "
   "Lookahead `(?=\\d{3})` ersetzt nur Ziffern, auf die noch drei weitere folgen, sodass die letzten drei sichtbar "
   "bleiben.",
   "`re.sub(pattern, replacement, text)` replaces every match, and `\\s+` collapses any amount of whitespace. The "
   "lookahead `(?=\\d{3})` replaces only digits followed by three more, so the last three stay visible.")

_t("regex_split",
   ["Wie trenne ich einen String an mehreren Trennzeichen?",
    "split mit mehreren zeichen python",
    "re.split beispiel",
    "text an komma semikolon und leerzeichen trennen"],
   ["How do I split a string on several separators?",
    "split with multiple characters python",
    "re.split example",
    "split text at commas semicolons and spaces"],
   r'''
import re

tags = "python, regex;  tutorial ,code"
print(re.split(r"[,;]\s*|\s+", tags.strip()))  # ['python', 'regex', 'tutorial', '', 'code']
parts = re.split(r"\s*[,;]\s*", tags.strip())
print(parts)  # ['python', 'regex', 'tutorial', 'code']
''',
   "`re.split()` trennt an jedem Treffer des Musters, `[,;]` steht für Komma oder Semikolon. Das erste Muster "
   "erzeugt bei `\" ,\"` einen leeren Eintrag, das zweite schluckt den Leerraum auf beiden Seiten des Trennzeichens.",
   "`re.split()` splits at every match of the pattern, and `[,;]` stands for comma or semicolon. The first pattern "
   "produces an empty entry at `\" ,\"`, while the second swallows the whitespace on both sides of the separator.")

_t("regex_flags",
   ["Wie suche ich mit Regex ohne Groß- und Kleinschreibung?",
    "re.IGNORECASE python",
    "regex vorkompilieren python",
    "alle treffer mit position finden"],
   ["How do I search with regex ignoring upper and lower case?",
    "re.IGNORECASE in python",
    "precompile a regex python",
    "find all matches with their positions"],
   r'''
import re

pattern = re.compile(r"python\d*", re.IGNORECASE)
text = "«Python3 ist super, PYTHON auch, aber python2 ist alt.§Python3 is great, PYTHON too, but python2 is old.»"

for match in pattern.finditer(text):
    print(match.start(), match.group())
# «Ausgabe§Output»:
# 0 Python3
# «19 PYTHON§18 PYTHON»
# «37 python2§34 python2»
''',
   "`re.compile()` übersetzt das Muster einmal, was sich bei häufiger Nutzung lohnt, und `re.IGNORECASE` ignoriert "
   "die Schreibweise. `finditer()` liefert Match-Objekte, die neben dem Text auch die Position kennen.",
   "`re.compile()` translates the pattern once, which pays off with frequent use, and `re.IGNORECASE` ignores the "
   "case. `finditer()` yields match objects that know the position as well as the text.")

_t("regex_greedy",
   ["Warum findet mein Regex zu viel Text?",
    "gierig und nicht gierig regex",
    "Was ist der Unterschied zwischen .* und .*?",
    "inhalt zwischen zwei zeichen finden regex"],
   ["Why does my regex match too much text?",
    "greedy and non-greedy regex",
    "What's the difference between .* and .*?",
    "find content between two characters regex"],
   r'''
import re

text = 'Name: "Anna", «Stadt§City»: "«Köln§Boston»"'

print(re.findall(r'"(.*)"', text))  # «['Anna", Stadt: "Köln']§['Anna", City: "Boston']»
print(re.findall(r'"(.*?)"', text))  # «['Anna', 'Köln']§['Anna', 'Boston']»
print(re.findall(r'"([^"]*)"', text))  # «['Anna', 'Köln']§['Anna', 'Boston']»
''',
   "`.*` ist gierig und nimmt so viel wie möglich, also bis zum letzten Anführungszeichen. `.*?` nimmt so wenig wie "
   "möglich, und `[^\"]*` (alles außer Anführungszeichen) ist oft noch eindeutiger.",
   "`.*` is greedy and takes as much as possible, up to the last quote. `.*?` takes as little as possible, and "
   "`[^\"]*` (anything except quotes) is often even clearer.")

_t("regex_raw_string",
   ["Warum schreibt man r vor einen Regex-String?",
    "raw string python",
    "backslashes in regulären ausdrücken",
    "was bedeutet r'...' in python"],
   ["Why do people put r before a regex string?",
    "raw string in python",
    "backslash in regex python",
    "what does r'...' mean in python"],
   r'''
import re

print(len("\n"), len(r"\n"))  # 1 2
print(re.findall(r"\bcat\b", "cat catalog bobcat cat"))  # ['cat', 'cat']
print(re.findall("\bcat\b", "cat catalog"))  # []
''',
   "In normalen Strings verarbeitet Python Backslashes selbst, aus `\"\\b\"` wird ein Rückschritt-Zeichen, das im "
   "Text nicht vorkommt. Ein Raw-String `r\"...\"` reicht die Backslashes unverändert an `re` weiter, wo `\\b` eine "
   "Wortgrenze bedeutet.",
   "In normal strings Python processes backslashes itself, so `\"\\b\"` becomes a backspace character that doesn't "
   "appear in the text. A raw string `r\"...\"` passes the backslashes unchanged to `re`, where `\\b` means a word "
   "boundary.")


# ============================================================================ Datum und Zeit
_kat("datum")

_t("datetime_now",
   ["Wie bekomme ich das aktuelle Datum und die Uhrzeit in Python?",
    "datum formatieren python",
    "strftime beispiel",
    "heutiges datum als string"],
   ["How do I get the current date and time in Python?",
    "format a date python",
    "strftime example",
    "today's date as a string"],
   r'''
from datetime import date, datetime

now = datetime.now()
print(now.strftime("«%d.%m.%Y %H:%M§%Y-%m-%d %H:%M»"))
print(date.today().isoformat())

fixed = datetime(2024, 3, 5, 14, 7)
print(fixed.strftime("«%d.%m.%Y um %H:%M Uhr§%m/%d/%Y at %I:%M %p»"))  # «05.03.2024 um 14:07 Uhr§03/05/2024 at 02:07 PM»
print(f"{fixed:%Y-%m-%d}")  # 2024-03-05
''',
   "`datetime.now()` liefert Datum und Uhrzeit, `date.today()` nur das Datum. `strftime()` formatiert mit Platzhaltern "
   "wie `%d` (Tag), `%m` (Monat), `%Y` (Jahr) und `%H:%M`; dieselben Codes funktionieren direkt im f-String.",
   "`datetime.now()` returns date and time and `date.today()` only the date. `strftime()` formats with placeholders "
   "like `%d` (day), `%m` (month), `%Y` (year) and `%I:%M %p` (12-hour clock); the same codes work directly in an "
   "f-string.")

_t("datetime_parse",
   ["Wie wandle ich einen String in ein Datum um?",
    "strptime python beispiel",
    "datum aus text einlesen python",
    "deutsches datum parsen"],
   ["How do I convert a string into a date?",
    "strptime python example",
    "read a date from text python",
    "parse a date string"],
   r'''
from datetime import date, datetime

moment = datetime.strptime("«15.03.2024 18:30§03/15/2024 6:30 PM»", "«%d.%m.%Y %H:%M§%m/%d/%Y %I:%M %p»")
print(moment)  # 2024-03-15 18:30:00

print(date.fromisoformat("2024-12-24").weekday())  # 1
''',
   "`strptime()` liest einen String anhand derselben Platzhalter wie `strftime()` und löst einen `ValueError` aus, "
   "wenn das Format nicht passt. Für ISO-Daten wie `2024-12-24` ist `fromisoformat()` einfacher; `weekday()` zählt "
   "ab Montag = 0.",
   "`strptime()` reads a string using the same placeholders as `strftime()` and raises a `ValueError` if the format "
   "doesn't match. For ISO dates like `2024-12-24`, `fromisoformat()` is simpler; `weekday()` counts from Monday = 0.")

_t("timedelta",
   ["Wie rechne ich mit Datumsangaben in Python?",
    "tage zu einem datum addieren python",
    "differenz zwischen zwei daten in tagen",
    "timedelta beispiel"],
   ["How do I do date arithmetic in Python?",
    "add days to a date python",
    "difference between two dates in days",
    "timedelta example"],
   r'''
from datetime import date, datetime, timedelta

start = date(2024, 1, 28)
print(start + timedelta(days=7))  # 2024-02-04
print((date(2024, 12, 24) - date(2024, 3, 1)).days)  # 298

meeting = datetime(2024, 5, 10, 9, 30)
print(meeting + timedelta(hours=2, minutes=45))  # 2024-05-10 12:15:00
''',
   "`timedelta` beschreibt eine Zeitspanne, die du zu Daten addierst oder von ihnen abziehst. Die Differenz zweier "
   "Daten ist selbst ein `timedelta`, dessen `.days` die Anzahl der Tage enthält.",
   "A `timedelta` describes a span of time that you add to or subtract from dates. The difference of two dates is "
   "itself a `timedelta`, whose `.days` holds the number of days.",
   follow=[fu("Und wie addiere ich einen Monat?", "And how do I add one month?",
              r'''
import calendar
from datetime import date


def add_months(day: date, months: int) -> date:
    month_index = day.month - 1 + months
    year = day.year + month_index // 12
    month = month_index % 12 + 1
    last_day = calendar.monthrange(year, month)[1]
    return day.replace(year=year, month=month, day=min(day.day, last_day))


print(add_months(date(2024, 1, 31), 1))  # 2024-02-29
print(add_months(date(2024, 11, 15), 3))  # 2025-02-15
''',
              "`timedelta` kennt keine Monate, weil sie unterschiedlich lang sind. Die Funktion rechnet Jahr und Monat "
              "selbst aus und kürzt den Tag auf das Monatsende, sodass aus dem 31. Januar der 29. Februar wird.",
              "`timedelta` has no months because they differ in length. The function computes year and month itself "
              "and clamps the day to the end of the month, so January 31 becomes February 29.")])

_t("zoneinfo",
   ["Wie arbeite ich mit Zeitzonen in Python?",
    "uhrzeit in andere zeitzone umrechnen python",
    "zoneinfo beispiel",
    "aktuelle zeit in utc python"],
   ["How do I work with time zones in Python?",
    "convert a time to another time zone python",
    "zoneinfo example",
    "current time in utc python"],
   r'''
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

meeting = datetime(2024, 7, 1, 15, 0, tzinfo=ZoneInfo("Europe/Berlin"))
print(meeting.astimezone(ZoneInfo("America/New_York")))  # 2024-07-01 09:00:00-04:00
print(meeting.astimezone(timezone.utc).isoformat())  # 2024-07-01T13:00:00+00:00

now_utc = datetime.now(timezone.utc)
print(now_utc.tzinfo)  # UTC
''',
   "`ZoneInfo` (ab Python 3.9) kennt die Zeitzonen samt Sommerzeit, `astimezone()` rechnet einen Zeitpunkt in eine "
   "andere Zone um. Für die aktuelle UTC-Zeit nimmst du `datetime.now(timezone.utc)`; `utcnow()` ist veraltet, weil "
   "es keine Zeitzone mitliefert.",
   "`ZoneInfo` (Python 3.9+) knows the time zones including daylight saving time, and `astimezone()` converts a "
   "moment into another zone. For the current UTC time use `datetime.now(timezone.utc)`; `utcnow()` is deprecated "
   "because it carries no time zone.")

_t("weekday_name",
   ["Wie finde ich heraus, welcher Wochentag ein Datum ist?",
    "wochentag aus datum python",
    "kalenderwoche berechnen python",
    "deutscher wochentag ohne locale"],
   ["How do I find out which weekday a date is?",
    "weekday from a date python",
    "calculate the calendar week python",
    "weekday name without locale settings"],
   r'''
from datetime import date

«WEEKDAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"]§WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]»

day = date(2024, 10, 3)
print(WEEKDAYS[day.weekday()])  # «Donnerstag§Thursday»
print(day.isocalendar().week)  # 40
''',
   "`weekday()` liefert 0 für Montag bis 6 für Sonntag, die eigene Liste macht daraus Namen unabhängig von den "
   "Spracheinstellungen des Systems. `isocalendar().week` ist die Kalenderwoche nach ISO 8601.",
   "`weekday()` returns 0 for Monday through 6 for Sunday, and your own list turns that into names regardless of the "
   "system's language settings. `isocalendar().week` is the ISO 8601 calendar week.")

_t("age_calc",
   ["Wie berechne ich das Alter aus dem Geburtsdatum?",
    "alter berechnen python",
    "wie alt ist jemand python datum",
    "jahre zwischen zwei daten berechnen"],
   ["How do I calculate age from a date of birth?",
    "calculate age python",
    "how old is someone python date",
    "calculate years between two dates"],
   r'''
from datetime import date


def age(birthday: date, today: date) -> int:
    had_birthday = (today.month, today.day) >= (birthday.month, birthday.day)
    return today.year - birthday.year - (not had_birthday)


print(age(date(2000, 6, 15), date(2024, 6, 14)))  # 23
print(age(date(2000, 6, 15), date(2024, 6, 15)))  # 24
''',
   "Die Jahresdifferenz stimmt nur, wenn der Geburtstag in diesem Jahr schon war; der Tupel-Vergleich prüft Monat und "
   "Tag zusammen. `not had_birthday` zählt als 1 oder 0 und zieht im Zweifel ein Jahr ab.",
   "The difference in years is only correct if the birthday has already happened this year; the tuple comparison "
   "checks month and day together. `not had_birthday` counts as 1 or 0 and subtracts a year when needed.")

_t("timestamp",
   ["Wie wandle ich einen Unix-Zeitstempel in ein Datum um?",
    "timestamp in datetime python",
    "sekunden seit 1970 umrechnen",
    "datum in unix zeit umwandeln"],
   ["How do I convert a Unix timestamp into a date?",
    "timestamp to datetime python",
    "convert seconds since 1970",
    "convert a date to unix time"],
   r'''
from datetime import datetime, timezone

moment = datetime.fromtimestamp(1_700_000_000, tz=timezone.utc)
print(moment)  # 2023-11-14 22:13:20+00:00
print(int(moment.timestamp()))  # 1700000000
''',
   "`fromtimestamp()` mit `tz=timezone.utc` macht aus Sekunden seit dem 1.1.1970 einen eindeutigen Zeitpunkt in UTC. "
   "Ohne `tz` rechnet Python in die lokale Zeitzone des Rechners um, was je nach System andere Uhrzeiten ergibt.",
   "`fromtimestamp()` with `tz=timezone.utc` turns seconds since 1970-01-01 into an unambiguous moment in UTC. "
   "Without `tz`, Python converts to the computer's local time zone, which gives different times on different "
   "systems.")

_t("date_range",
   ["Wie gehe ich alle Tage zwischen zwei Daten durch?",
    "datumsbereich iterieren python",
    "liste aller daten von start bis ende",
    "für jeden tag zwischen start und ende"],
   ["How do I loop over all days between two dates?",
    "iterate a date range python",
    "list of all dates from start to end",
    "for every day between start and end"],
   r'''
from collections.abc import Iterator
from datetime import date, timedelta


def days_between(start: date, end: date) -> Iterator[date]:
    for offset in range((end - start).days + 1):
        yield start + timedelta(days=offset)


for day in days_between(date(2024, 2, 27), date(2024, 3, 1)):
    print(day.isoformat())
# «Ausgabe§Output»:
# 2024-02-27
# 2024-02-28
# 2024-02-29
# 2024-03-01
''',
   "`(end - start).days + 1` ist die Anzahl der Tage einschließlich des Enddatums, und der Generator liefert sie "
   "nacheinander. Schaltjahre und Monatsgrenzen erledigt `timedelta` automatisch.",
   "`(end - start).days + 1` is the number of days including the end date, and the generator yields them one by "
   "one. `timedelta` takes care of leap years and month boundaries automatically.")

_t("measure_time",
   ["Wie messe ich, wie lange ein Stück Code braucht?",
    "laufzeit messen python",
    "time.perf_counter beispiel",
    "stoppuhr im code python"],
   ["How do I measure how long a piece of code takes?",
    "measure runtime python",
    "time.perf_counter example",
    "stopwatch in code python"],
   r'''
import time

start = time.perf_counter()
total = sum(i * i for i in range(1_000_000))
elapsed = time.perf_counter() - start

print(f"«Ergebnis§Result» {total}, «Dauer§time» {elapsed:.3f} s")
''',
   "`time.perf_counter()` ist die genaueste Uhr für Zeitmessungen und wird von Zeitumstellungen nicht beeinflusst. "
   "Für Vergleiche kleiner Code-Schnipsel gibt es zusätzlich das Modul `timeit`, das den Code viele Male ausführt.",
   "`time.perf_counter()` is the most precise clock for measuring durations and isn't affected by clock changes. For "
   "comparing small snippets there is also the `timeit` module, which runs the code many times.")


# ============================================================================ Kommandozeile und Logging
_kat("cli")

_t("argparse_basic",
   ["Wie lese ich Kommandozeilen-Argumente mit argparse ein?",
    "argparse beispiel python",
    "python skript mit optionen und parametern",
    "Wie baue ich ein Kommandozeilenprogramm mit --help?"],
   ["How do I read command-line arguments with argparse?",
    "argparse example python",
    "python script with options and parameters",
    "How do I build a command-line program with --help?"],
   r'''
import argparse


def main() -> None:
    parser = argparse.ArgumentParser(description="«Begrüßt eine Person.§Greets a person.»")
    parser.add_argument("name", help="«Name der Person§name of the person»")
    parser.add_argument("-n", "--times", type=int, default=1, help="«wie oft grüßen§how many times to greet»")
    parser.add_argument("--shout", action="store_true", help="«in Großbuchstaben§in uppercase»")
    args = parser.parse_args()

    message = f"«Hallo§Hello», {args.name}!"
    if args.shout:
        message = message.upper()
    for _ in range(args.times):
        print(message)


if __name__ == "__main__":
    main()
''',
   "Positionsargumente wie `name` sind Pflicht, Optionen mit `-` oder `--` sind optional; `type=int` wandelt um und "
   "`action=\"store_true\"` macht aus `--shout` einen Schalter. Aufruf: `python3 greet.py Anna -n 2 --shout`, und "
   "`--help` erzeugt argparse automatisch.",
   "Positional arguments like `name` are required, options with `-` or `--` are optional; `type=int` converts and "
   "`action=\"store_true\"` turns `--shout` into a flag. Usage: `python3 greet.py Anna -n 2 --shout`, and argparse "
   "generates `--help` automatically.",
   args=["Anna", "-n", "2", "--shout"], output="«HALLO, ANNA!\nHALLO, ANNA!§HELLO, ANNA!\nHELLO, ANNA!»",
   follow=[fu("Wie beschränke ich eine Option auf feste Werte?", "How do I restrict an option to fixed values?",
              r'''
import argparse

parser = argparse.ArgumentParser()
parser.add_argument("--level", choices=["low", "medium", "high"], default="medium")
parser.add_argument("files", nargs="+", help="«eine oder mehrere Dateien§one or more files»")
args = parser.parse_args(["--level", "high", "a.txt", "b.txt"])

print(args.level, args.files)  # high ['a.txt', 'b.txt']
''',
              "`choices=` lässt nur die aufgezählten Werte zu und meldet sonst einen verständlichen Fehler. "
              "`nargs=\"+\"` sammelt ein oder mehrere Argumente in einer Liste; zum Ausprobieren kannst du "
              "`parse_args()` eine Liste übergeben.",
              "`choices=` allows only the listed values and otherwise reports a clear error. `nargs=\"+\"` collects "
              "one or more arguments into a list; for trying things out you can pass a list to `parse_args()`.")])

_t("sys_argv",
   ["Wie greife ich ohne argparse auf Kommandozeilen-Argumente zu?",
    "sys.argv python",
    "parameter an python skript übergeben",
    "skript mit dateiname als argument aufrufen"],
   ["How do I access command-line arguments without argparse?",
    "sys.argv in python",
    "pass parameters to a python script",
    "call a script with a file name as argument"],
   r'''
import sys


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print(f"«Aufruf§Usage»: python3 {argv[0]} «DATEI§FILE»", file=sys.stderr)
        return 1
    print(f"«Verarbeite§Processing» {argv[1]}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
''',
   "`sys.argv[0]` ist der Name des Skripts, ab `sys.argv[1]` folgen die Argumente als Strings. `sys.exit()` gibt den "
   "Rückgabewert als Exit-Code weiter, sodass die Shell einen Fehler erkennt.",
   "`sys.argv[0]` is the script name, and the arguments follow as strings from `sys.argv[1]` on. `sys.exit()` passes "
   "the return value on as the exit code so the shell can detect an error.",
   args=["«daten.csv§data.csv»"], output="«Verarbeite daten.csv§Processing data.csv»")

_t("logging_basic",
   ["Wie benutze ich logging statt print?",
    "logging python beispiel",
    "log level einstellen python",
    "Warum logging statt print verwenden?"],
   ["How do I use logging instead of print?",
    "logging python example",
    "set the log level python",
    "Why use logging instead of print?"],
   r'''
import logging

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)-8s %(name)s: %(message)s",
)
logger = logging.getLogger("«lager§inventory»")

logger.debug("«wird bei INFO nicht angezeigt§not shown at INFO»")
logger.info("«Programm gestartet§program started»")
logger.warning("«Nur noch %d Stück auf Lager§only %d items left in stock»", 3)
''',
   "`basicConfig()` stellt einmal am Programmstart Level und Format ein, danach erscheinen nur Meldungen ab diesem "
   "Level. Anders als `print()` lässt sich die Ausgabe so zentral abschalten, umleiten oder mit Zeitstempel versehen, "
   "und Platzhalter wie `%d` werden erst formatiert, wenn die Meldung wirklich ausgegeben wird.",
   "`basicConfig()` sets the level and format once at program start, after which only messages from that level up "
   "appear. Unlike `print()`, the output can be switched off, redirected or timestamped centrally, and placeholders "
   "like `%d` are only formatted when the message is actually emitted.",
   stderr="«Nur noch 3 Stück auf Lager§only 3 items left in stock»")

_t("logging_file",
   ["Wie schreibe ich Log-Meldungen in eine Datei?",
    "logging in datei python",
    "logger mit filehandler",
    "logs gleichzeitig in datei und konsole"],
   ["How do I write log messages to a file?",
    "logging to a file python",
    "logger with a filehandler",
    "log to a file and the console at the same time"],
   r'''
import logging

logger = logging.getLogger("app")
logger.setLevel(logging.DEBUG)

file_handler = logging.FileHandler("app.log", encoding="utf-8")
file_handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
logger.addHandler(file_handler)

console = logging.StreamHandler()
console.setLevel(logging.WARNING)
logger.addHandler(console)

logger.info("«nur in der Datei§only in the file»")
logger.error("«in Datei und Konsole§in the file and on the console»")
''',
   "Jeder Handler hat ein eigenes Ziel und Level: Die Datei bekommt hier alles ab DEBUG, die Konsole nur Warnungen "
   "und Fehler. `encoding=\"utf-8\"` sorgt dafür, dass Umlaute in der Logdatei richtig landen.",
   "Each handler has its own destination and level: here the file gets everything from DEBUG up, the console only "
   "warnings and errors. `encoding=\"utf-8\"` makes sure special characters end up correctly in the log file.",
   stderr="«in Datei und Konsole§in the file and on the console»")

_t("env_vars",
   ["Wie lese ich Umgebungsvariablen in Python?",
    "Wie benutze ich os.environ?",
    "api key aus umgebungsvariable lesen",
    "umgebungsvariable mit standardwert"],
   ["How do I read environment variables in Python?",
    "os.environ python",
    "read an api key from an environment variable",
    "environment variable with a default value"],
   r'''
import os

debug = os.environ.get("APP_DEBUG", "0") == "1"
port = int(os.environ.get("APP_PORT", "8000"))
print(debug, port)  # False 8000

api_key = os.environ.get("APP_API_KEY")
if api_key is None:
    print("«APP_API_KEY ist nicht gesetzt§APP_API_KEY is not set»")  # «APP_API_KEY ist nicht gesetzt§APP_API_KEY is not set»
''',
   "`os.environ.get(name, standard)` liefert den Wert als String oder den Standard, falls die Variable fehlt; Zahlen "
   "und Schalter wandelst du selbst um. So bleiben Geheimnisse wie API-Schlüssel aus dem Quellcode heraus.",
   "`os.environ.get(name, default)` returns the value as a string, or the default if the variable is missing; you "
   "convert numbers and flags yourself. That keeps secrets like API keys out of the source code.")

_t("exit_code",
   ["Wie beende ich ein Python-Programm mit einem Fehlercode?",
    "sys.exit python",
    "programm vorzeitig beenden python",
    "exit code setzen python"],
   ["How do I end a Python program with an error code?",
    "sys.exit in python",
    "stop a program early python",
    "set the exit code python"],
   r'''
import sys
from pathlib import Path

config = Path("config.ini")
if not config.exists():
    sys.exit(f"«Fehler§Error»: {config} «nicht gefunden§not found»")

print("«Konfiguration geladen§configuration loaded»")
''',
   "`sys.exit(\"Meldung\")` schreibt den Text auf stderr und beendet das Programm mit Exit-Code 1, `sys.exit(0)` "
   "bedeutet Erfolg. Skripte und CI-Systeme erkennen am Exit-Code, ob etwas schiefgegangen ist.",
   "`sys.exit(\"message\")` writes the text to stderr and ends the program with exit code 1, while `sys.exit(0)` "
   "means success. Scripts and CI systems use the exit code to tell whether something went wrong.",
   exit=1, stderr="config.ini")


# ============================================================================ Typangaben
_kat("typing")

_t("type_hints",
   ["Wie schreibe ich Typangaben in Python?",
    "type hints python beispiel",
    "Was bedeutet -> in einer Funktionsdefinition?",
    "typen für listen und dicts angeben"],
   ["How do I write type hints in Python?",
    "type hints python example",
    "What does -> mean in a function definition?",
    "type hints for lists and dicts"],
   r'''
def word_lengths(words: list[str], minimum: int = 0) -> dict[str, int]:
    return {word: len(word) for word in words if len(word) >= minimum}


def find(items: list[str], target: str) -> int | None:
    return items.index(target) if target in items else None


print(word_lengths(["a", "abc", "abcd"], minimum=2))  # {'abc': 3, 'abcd': 4}
print(find(["x", "y"], "z"))  # None
''',
   "Typangaben stehen hinter dem Parameternamen und hinter `->` für den Rückgabewert; ab Python 3.9 gehen `list[str]` "
   "und `dict[str, int]` direkt, ab 3.10 `int | None`. Python prüft sie zur Laufzeit nicht, aber Editoren und "
   "Werkzeuge wie mypy finden damit Fehler.",
   "Type hints go after the parameter name and after `->` for the return value; since Python 3.9 you can write "
   "`list[str]` and `dict[str, int]` directly, and since 3.10 `int | None`. Python doesn't check them at runtime, but "
   "editors and tools like mypy use them to find bugs.",
   follow=[fu("Wie prüfe ich die Typen mit mypy?", "How do I check the types with mypy?",
              sh('''
python3 -m pip install mypy
mypy «mein_skript.py§my_script.py»
'''),
              "mypy liest die Typangaben und meldet Stellen, an denen etwa ein `str` übergeben wird, wo ein `int` "
              "erwartet ist. Das Skript selbst wird dabei nicht ausgeführt, und installiert wird mypy am besten in "
              "der virtuellen Umgebung des Projekts.",
              "mypy reads the type hints and reports places where, for example, a `str` is passed where an `int` is "
              "expected. The script itself is not run, and mypy is best installed in the project's virtual "
              "environment.")])

_t("typeddict",
   ["Wie gebe ich den Aufbau eines Dictionarys als Typ an?",
    "TypedDict python",
    "typ für json daten python",
    "dict mit festen schlüsseln typisieren"],
   ["How do I describe the structure of a dictionary as a type?",
    "TypedDict in python",
    "type for json data python",
    "type a dict with fixed keys"],
   r'''
from typing import TypedDict


class Movie(TypedDict):
    title: str
    year: int


def describe(movie: Movie) -> str:
    return f"{movie['title']} ({movie['year']})"


film: Movie = {"title": "«Die Reise§The Journey»", "year": 2021}
print(describe(film))  # «Die Reise (2021)§The Journey (2021)»
''',
   "`TypedDict` beschreibt, welche Schlüssel ein Dictionary hat und welchen Typ die Werte haben. Zur Laufzeit bleibt "
   "es ein normales Dictionary, aber Typprüfer melden fehlende oder falsch geschriebene Schlüssel.",
   "`TypedDict` describes which keys a dictionary has and what types the values have. At runtime it stays a normal "
   "dictionary, but type checkers report missing or misspelled keys.")

_t("typevar_generic",
   ["Wie schreibe ich eine generische Funktion mit Typangaben?",
    "TypeVar python beispiel",
    "funktion die den gleichen typ zurückgibt wie sie bekommt",
    "generische typen in python"],
   ["How do I write a generic function with type hints?",
    "TypeVar python example",
    "function that returns the same type it receives",
    "generics in python"],
   r'''
from collections.abc import Sequence
from typing import TypeVar

T = TypeVar("T")


def first(items: Sequence[T], default: T) -> T:
    return items[0] if items else default


print(first([3, 1, 2], 0))  # 3
print(first([], "«leer§empty»"))  # «leer§empty»
''',
   "`TypeVar` steht für „irgendein Typ, aber überall derselbe“: Bekommt `first()` eine Liste von `int`, gibt sie "
   "laut Typangabe ein `int` zurück. `Sequence` akzeptiert Listen, Tupel und andere Folgen mit Index.",
   "`TypeVar` stands for \"any type, but the same one everywhere\": if `first()` gets a list of `int`, its type says it "
   "returns an `int`. `Sequence` accepts lists, tuples and other indexable sequences.")

_t("literal_types",
   ["Wie beschränke ich einen Parameter auf bestimmte Werte als Typ?",
    "Literal typ python",
    "nur bestimmte strings als argument erlauben",
    "typing literal beispiel"],
   ["How do I restrict a parameter to certain values in its type?",
    "Literal type python",
    "allow only certain strings as an argument",
    "typing literal example"],
   r'''
from typing import Literal

Mode = Literal["read", "write", "append"]


def open_mode(mode: Mode) -> str:
    return {"read": "r", "write": "w", "append": "a"}[mode]


print(open_mode("append"))  # a
''',
   "`Literal[...]` erlaubt nur die aufgezählten Werte, und ein Typprüfer meldet etwa `open_mode(\"delete\")` als "
   "Fehler. Mit dem Alias `Mode` musst du die Liste nur an einer Stelle pflegen.",
   "`Literal[...]` allows only the listed values, and a type checker reports something like `open_mode(\"delete\")` "
   "as an error. With the alias `Mode` you maintain the list in just one place.")

_t("protocol",
   ["Was ist ein Protocol in Python?",
    "duck typing mit typangaben",
    "typing protocol beispiel",
    "interface ohne vererbung python"],
   ["What is a Protocol in Python?",
    "duck typing with type hints",
    "typing protocol example",
    "interface without inheritance python"],
   r'''
from typing import Protocol


class Drawable(Protocol):
    def draw(self) -> str: ...


class Circle:
    def draw(self) -> str:
        return "○"


class Square:
    def draw(self) -> str:
        return "□"


def render(shapes: list[Drawable]) -> str:
    return " ".join(shape.draw() for shape in shapes)


print(render([Circle(), Square(), Circle()]))  # ○ □ ○
''',
   "Ein `Protocol` beschreibt nur, welche Methoden ein Objekt haben muss; `Circle` und `Square` erben nicht davon und "
   "passen trotzdem. Das ist Duck Typing, das Typprüfer verstehen.",
   "A `Protocol` only describes which methods an object must have; `Circle` and `Square` don't inherit from it and "
   "still fit. It's duck typing that type checkers understand.")


# ============================================================================ Formatierung
_kat("formatierung")

_t("fstring_format",
   ["Wie formatiere ich Zahlen mit Tausendertrennzeichen und zwei Nachkommastellen?",
    "f-string zahl formatieren python",
    "zahl mit zwei nachkommastellen ausgeben",
    "tausender punkt python"],
   ["How do I format numbers with a thousands separator and two decimals?",
    "f-string number formatting python",
    "print a number with two decimal places",
    "thousands separator python"],
   r'''
price = 1234567.891

print(f"{price:.2f}")  # 1234567.89
print(f"{price:,.2f}")  # 1,234,567.89
print(f"{price:_.0f}")  # 1_234_568
«print(f"{price:,.2f}".replace(",", "X").replace(".", ",").replace("X", "."))  # 1.234.567,89§print(f"{0.4567:.1%}")  # 45.7%»
''',
   "Nach dem Doppelpunkt steht die Formatangabe: `.2f` für zwei Nachkommastellen, `,` für Tausendertrennzeichen. Für "
   "die deutsche Schreibweise tauschst du Komma und Punkt danach aus, weil diese Formatangaben unabhängig von den "
   "Spracheinstellungen immer die englische Schreibweise liefern.",
   "After the colon comes the format spec: `.2f` for two decimal places and `,` for a thousands separator. `%` "
   "multiplies by 100 and adds a percent sign.")

_t("fstring_align",
   ["Wie richte ich Text in einer Tabelle bündig aus?",
    "f-string links rechts zentriert",
    "spalten ausgeben python",
    "text auf feste breite auffüllen"],
   ["How do I align text in a table?",
    "f-string left right center",
    "print columns python",
    "pad text to a fixed width"],
   r'''
items = [("«Kaffee§coffee»", 3.5), ("«Kuchen§cake»", 12.0), («"Wasser"§"water"», 0.99)]

for name, price in items:
    print(f"{name:<10}|{price:>8.2f}")
print(f"{'«Ende§end»':^19}")
# «Ausgabe§Output»:
# «Kaffee    |    3.50§coffee    |    3.50»
# «Kuchen    |   12.00§cake      |   12.00»
# «Wasser    |    0.99§water     |    0.99»
# «       Ende§        end»
''',
   "`<10` füllt links bündig auf zehn Zeichen auf, `>8` rechtsbündig und `^19` zentriert. Bei Zahlen kombinierst du "
   "die Breite mit der Genauigkeit, etwa `>8.2f`.",
   "`<10` pads to ten characters left-aligned, `>8` right-aligned and `^19` centered. For numbers you combine the "
   "width with the precision, as in `>8.2f`.")

_t("fstring_debug",
   ["Wie gebe ich schnell Variablenname und Wert zum Debuggen aus?",
    "f-string mit gleichheitszeichen",
    "debuggen mit print python",
    "variable mit namen ausgeben"],
   ["How do I quickly print a variable's name and value for debugging?",
    "f-string with an equals sign",
    "print debugging python",
    "print a variable with its name"],
   r'''
width = 7
height = 3

print(f"{width=}, {height=}")  # width=7, height=3
print(f"{width * height = }")  # width * height = 21
print(f"{'text'=}")  # 'text'='text'
''',
   "Ein `=` am Ende des Ausdrucks (ab Python 3.8) gibt den Ausdruck selbst und seinen Wert aus. Leerzeichen um das "
   "`=` bleiben in der Ausgabe erhalten.",
   "An `=` at the end of the expression (Python 3.8+) prints the expression itself together with its value. Spaces "
   "around the `=` are kept in the output.")

_t("format_numbers_misc",
   ["Wie formatiere ich Prozente, Vorzeichen und wissenschaftliche Schreibweise?",
    "zahl als prozent ausgeben python",
    "vorzeichen immer anzeigen f-string",
    "exponentialschreibweise python"],
   ["How do I format percentages, signs and scientific notation?",
    "print a number as a percentage python",
    "always show the sign f-string",
    "scientific notation python"],
   r'''
ratio = 0.4567
change = 3.2

print(f"{ratio:.1%}")  # 45.7%
print(f"{change:+.1f} / {-change:+.1f}")  # +3.2 / -3.2
print(f"{299792458:.3e}")  # 2.998e+08
print(f"{42:05d}")  # 00042
''',
   "`%` multipliert mit 100 und hängt das Prozentzeichen an, `+` zeigt das Vorzeichen auch bei positiven Zahlen. "
   "`.3e` ist die wissenschaftliche Schreibweise mit drei Nachkommastellen, `05d` füllt mit Nullen auf fünf Stellen auf.",
   "`%` multiplies by 100 and appends the percent sign, and `+` shows the sign for positive numbers too. `.3e` is "
   "scientific notation with three decimals, and `05d` pads with zeros to five digits.")

_t("format_binary_hex",
   ["Wie gebe ich eine Zahl binär oder hexadezimal aus?",
    "zahl in binär umwandeln python",
    "zahl als hex string ausgeben",
    "binärzahl in dezimal umrechnen"],
   ["How do I print a number in binary or hexadecimal?",
    "convert a number to binary python",
    "hex string python",
    "convert a binary number to decimal"],
   r'''
n = 42

print(bin(n), hex(n))  # 0b101010 0x2a
print(f"{n:08b}")  # 00101010
print(f"{n:X}")  # 2A
print(int("101010", 2), int("ff", 16))  # 42 255
''',
   "`bin()` und `hex()` liefern Strings mit Präfix, im f-String steuerst du mit `b`, `x` oder `X` Format und Breite "
   "selbst. `int(text, basis)` rechnet in die andere Richtung zurück ins Dezimalsystem.",
   "`bin()` and `hex()` return strings with a prefix, while in an f-string `b`, `x` or `X` let you control format "
   "and width yourself. `int(text, base)` converts back to decimal.")

_t("format_date_fstring",
   ["Wie formatiere ich ein Datum direkt im f-String?",
    "datum im f-string ausgeben",
    "datum mit führender null python",
    "uhrzeit im f-string formatieren python"],
   ["How do I format a date directly in an f-string?",
    "print a date in an f-string",
    "date with a leading zero python",
    "format a time in an f-string python"],
   r'''
from datetime import datetime

moment = datetime(2024, 4, 9, 8, 5)

print(f"{moment:%d.%m.%Y}")  # 09.04.2024
print(f"{moment:%H:%M}")  # 08:05
print(f"{moment:%Y-%m-%dT%H:%M}")  # 2024-04-09T08:05
print(f"{moment.day}.{moment.month}.")  # 9.4.
''',
   "Hinter dem Doppelpunkt eines `datetime` im f-String stehen dieselben Codes wie bei `strftime()`, also `%d`, `%m`, "
   "`%Y`, `%H` und `%M` mit führender Null. Ohne führende Null greifst du direkt auf `day` und `month` zu.",
   "After the colon of a `datetime` in an f-string you use the same codes as with `strftime()`: `%d`, `%m`, `%Y`, `%H` "
   "and `%M`, all with a leading zero. Without leading zeros, access `day` and `month` directly.")


# ============================================================================ Generatoren
_kat("generatoren")

_t("generator_yield",
   ["Was macht yield in Python?",
    "generator funktion python beispiel",
    "Was ist der Unterschied zwischen return und yield?",
    "Wie schreibe ich einen eigenen Generator?"],
   ["What does yield do in Python?",
    "generator function python example",
    "What's the difference between return and yield?",
    "How do I write my own generator?"],
   r'''
from collections.abc import Iterator


def countdown(start: int) -> Iterator[int]:
    while start > 0:
        yield start
        start -= 1


gen = countdown(3)
print(next(gen))  # 3
print(list(gen))  # [2, 1]
print(list(gen))  # []
''',
   "Eine Funktion mit `yield` liefert beim Aufruf einen Generator, der bei jedem `next()` bis zum nächsten `yield` "
   "läuft und dort pausiert. Anders als `return` beendet `yield` die Funktion nicht, und ein erschöpfter Generator "
   "liefert danach keine Werte mehr.",
   "A function with `yield` returns a generator when called, which runs to the next `yield` on every `next()` and "
   "pauses there. Unlike `return`, `yield` doesn't end the function, and an exhausted generator yields no more "
   "values.",
   follow=[fu("Wozu ist das gut, statt einfach eine Liste zurückzugeben?",
              "What's the point compared to just returning a list?",
              r'''
from collections.abc import Iterator


def even_numbers() -> Iterator[int]:
    n = 0
    while True:
        yield n
        n += 2


for value in even_numbers():
    if value > 6:
        break
    print(value, end=" ")
print()
# «Ausgabe§Output»:
# 0 2 4 6
''',
              "Ein Generator berechnet jeden Wert erst bei Bedarf, deshalb kann er sogar unendlich viele Werte liefern "
              "und braucht kaum Speicher. Eine Liste müsste dagegen alle Werte auf einmal anlegen.",
              "A generator computes each value only when needed, so it can even produce infinitely many values and "
              "uses hardly any memory. A list would have to build all values at once.")])

_t("generator_pipeline",
   ["Wie verarbeite ich eine große Datei Zeile für Zeile mit Generatoren?",
    "generatoren verketten python",
    "speicher sparen beim lesen großer dateien",
    "pipeline mit generatoren"],
   ["How do I process a large file line by line with generators?",
    "chain generators python",
    "save memory when reading large files",
    "pipeline with generators"],
   r'''
from collections.abc import Iterable, Iterator
from pathlib import Path


def read_lines(path: Path) -> Iterator[str]:
    with path.open(encoding="utf-8") as file:
        for line in file:
            yield line.rstrip("\n")


def only_errors(lines: Iterable[str]) -> Iterator[str]:
    return (line for line in lines if "ERROR" in line)


log = Path("«beispiel.log§example.log»")
log.write_text("INFO start\nERROR disk full\nINFO retry\nERROR timeout\n", encoding="utf-8")

for line in only_errors(read_lines(log)):
    print(line)
# «Ausgabe§Output»:
# ERROR disk full
# ERROR timeout
''',
   "Jede Stufe holt sich die nächste Zeile erst, wenn sie gebraucht wird, sodass immer nur eine Zeile im Speicher "
   "liegt. So lassen sich auch Dateien mit vielen Gigabyte filtern.",
   "Each stage fetches the next line only when it's needed, so only one line is in memory at a time. That way you can "
   "filter files of many gigabytes too.")

_t("next_default",
   ["Wie hole ich das erste passende Element aus einer Liste?",
    "next mit standardwert python",
    "erstes element das eine bedingung erfüllt",
    "StopIteration vermeiden"],
   ["How do I get the first matching element from a list?",
    "next with a default python",
    "first element that meets a condition",
    "avoid StopIteration"],
   r'''
users = [{"name": "Anna", "admin": False}, {"name": "Ben", "admin": True}]

first_admin = next((u for u in users if u["admin"]), None)
print(first_admin)  # {'name': 'Ben', 'admin': True}

nobody = next((u for u in users if u["name"] == "Zoe"), None)
print(nobody)  # None
''',
   "`next()` holt das erste Element aus dem Generator-Ausdruck und hört dann auf, statt die ganze Liste zu "
   "durchsuchen. Der zweite Parameter ist der Standardwert, ohne ihn gäbe es bei keinem Treffer eine "
   "`StopIteration`.",
   "`next()` takes the first element from the generator expression and stops there instead of scanning the whole "
   "list. The second parameter is the default; without it you would get a `StopIteration` if nothing matches.")

_t("yield_from",
   ["Was macht yield from?",
    "generator in generator python",
    "verschachtelte struktur mit generator durchlaufen",
    "yield from beispiel"],
   ["What does yield from do?",
    "generator inside a generator python",
    "walk a nested structure with a generator",
    "yield from example"],
   r'''
from collections.abc import Iterator


def walk(tree: dict) -> Iterator[str]:
    for name, children in tree.items():
        yield name
        yield from walk(children)


folders = {"src": {"app": {}, "tests": {"unit": {}}}, "docs": {}}
print(list(walk(folders)))  # ['src', 'app', 'tests', 'unit', 'docs']
''',
   "`yield from` gibt alle Werte eines anderen Generators der Reihe nach weiter, hier die des rekursiven Aufrufs. Das "
   "ist kürzer als eine eigene Schleife mit `yield` und reicht auch Rückgabewerte korrekt durch.",
   "`yield from` passes on all values of another generator in turn, here those of the recursive call. It is shorter "
   "than a loop with `yield` and also forwards return values correctly.")


# ============================================================================ Dekoratoren und Kontextmanager
_kat("dekoratoren")

_t("decorator_basic",
   ["Was ist ein Dekorator in Python?",
    "eigenen dekorator schreiben python",
    "Wie messe ich mit einem Dekorator die Laufzeit einer Funktion?",
    "@ vor einer funktion was bedeutet das"],
   ["What is a decorator in Python?",
    "write my own decorator python",
    "How do I measure a function's runtime with a decorator?",
    "what does @ before a function mean"],
   r'''
import functools
import time


def timed(func):
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        start = time.perf_counter()
        result = func(*args, **kwargs)
        print(f"{func.__name__}: {time.perf_counter() - start:.4f} s")
        return result
    return wrapper


@timed
def slow_sum(n: int) -> int:
    return sum(range(n))


print(slow_sum(1_000_000))
print(slow_sum.__name__)  # slow_sum
''',
   "Ein Dekorator ist eine Funktion, die eine Funktion entgegennimmt und eine erweiterte zurückgibt; `@timed` ist "
   "die Kurzform für `slow_sum = timed(slow_sum)`. `functools.wraps` überträgt Name und Docstring der Originalfunktion "
   "auf den Wrapper.",
   "A decorator is a function that takes a function and returns an extended one; `@timed` is shorthand for "
   "`slow_sum = timed(slow_sum)`. `functools.wraps` copies the original function's name and docstring onto the "
   "wrapper.")

_t("decorator_args",
   ["Wie schreibe ich einen Dekorator mit Parametern?",
    "dekorator mit argumenten python",
    "@repeat(3) selbst bauen",
    "dekorator der eine funktion mehrfach ausführt"],
   ["How do I write a decorator that takes parameters?",
    "decorator with arguments python",
    "build @repeat(3) myself",
    "decorator that runs a function several times"],
   r'''
import functools


def repeat(times: int):
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            return [func(*args, **kwargs) for _ in range(times)]
        return wrapper
    return decorator


@repeat(3)
def greet(name: str) -> str:
    return f"«Hallo§Hi» {name}"


print(greet("Mia"))  # «['Hallo Mia', 'Hallo Mia', 'Hallo Mia']§['Hi Mia', 'Hi Mia', 'Hi Mia']»
''',
   "Ein Dekorator mit Parametern braucht eine Ebene mehr: `repeat(3)` liefert erst den eigentlichen Dekorator, der "
   "dann die Funktion einpackt. Deshalb sind es drei verschachtelte Funktionen.",
   "A decorator with parameters needs one more level: `repeat(3)` first returns the actual decorator, which then wraps "
   "the function. That's why there are three nested functions.")

_t("decorator_retry",
   ["Wie wiederhole ich eine Funktion automatisch bei einem Fehler?",
    "retry dekorator python",
    "funktion bei exception nochmal versuchen",
    "netzwerkaufruf mehrmals versuchen python"],
   ["How do I automatically retry a function on error?",
    "retry decorator python",
    "try a function again after an exception",
    "retry a network call several times python"],
   r'''
import functools
import time


def retry(attempts: int = 3, delay: float = 1.0, exceptions: tuple = (ConnectionError,)):
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            for attempt in range(1, attempts + 1):
                try:
                    return func(*args, **kwargs)
                except exceptions:
                    if attempt == attempts:
                        raise
                    time.sleep(delay * attempt)
        return wrapper
    return decorator


calls = []


@retry(attempts=3)
def flaky() -> str:
    calls.append(1)
    if len(calls) < 3:
        raise ConnectionError("«nicht erreichbar§unreachable»")
    return "ok"


print(flaky(), len(calls))  # ok 3
''',
   "Der Wrapper fängt nur die angegebenen Ausnahmen ab, wartet mit wachsender Pause und versucht es erneut. Beim "
   "letzten Versuch reicht `raise` den Fehler unverändert an den Aufrufer weiter.",
   "The wrapper catches only the given exceptions, waits with a growing delay and tries again. On the last attempt "
   "`raise` passes the error on to the caller unchanged.",
   mock="sleep")

_t("contextmanager",
   ["Wie schreibe ich einen eigenen Kontextmanager?",
    "contextmanager dekorator python",
    "eigenes with statement python",
    "code vor und nach einem block ausführen"],
   ["How do I write my own context manager?",
    "contextmanager decorator python",
    "custom with statement python",
    "run code before and after a block"],
   r'''
import os
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path


@contextmanager
def working_directory(path: Path) -> Iterator[Path]:
    previous = Path.cwd()
    os.chdir(path)
    try:
        yield path
    finally:
        os.chdir(previous)


Path("build").mkdir(exist_ok=True)
start = Path.cwd()
with working_directory(Path("build")):
    print(Path.cwd().name)  # build
print(Path.cwd() == start)  # True
''',
   "Mit `@contextmanager` läuft der Code vor `yield` beim Betreten des `with`-Blocks und der Code danach beim "
   "Verlassen. Das `finally` sorgt dafür, dass der alte Ordner auch nach einem Fehler im Block wiederhergestellt wird.",
   "With `@contextmanager`, the code before `yield` runs when entering the `with` block and the code after it when "
   "leaving. The `finally` makes sure the previous folder is restored even if an error occurs in the block.")

_t("context_class",
   ["Wie funktionieren __enter__ und __exit__?",
    "kontextmanager als klasse python",
    "eigene klasse mit with benutzen",
    "__exit__ fehler unterdrücken"],
   ["How do __enter__ and __exit__ work?",
    "context manager as a class python",
    "use my own class with with",
    "suppress errors in __exit__"],
   r'''
import time


class Timer:
    def __enter__(self) -> "Timer":
        self.start = time.perf_counter()
        return self

    def __exit__(self, exc_type, exc, tb) -> bool:
        self.elapsed = time.perf_counter() - self.start
        return False


with Timer() as timer:
    total = sum(range(100_000))

print(total, timer.elapsed >= 0)  # 4999950000 True
''',
   "`with` ruft beim Betreten `__enter__` auf, dessen Rückgabewert hinter `as` landet, und beim Verlassen immer "
   "`__exit__`. Gibt `__exit__` `True` zurück, wird eine Ausnahme aus dem Block unterdrückt, mit `False` läuft sie "
   "weiter.",
   "`with` calls `__enter__` on entry, whose return value ends up after `as`, and always calls `__exit__` on exit. If "
   "`__exit__` returns `True`, an exception from the block is suppressed; with `False` it propagates.")

_t("redirect_stdout",
   ["Wie fange ich die Ausgabe von print in einem String ab?",
    "stdout umleiten python",
    "print ausgabe in variable speichern",
    "redirect_stdout beispiel"],
   ["How do I capture the output of print in a string?",
    "redirect stdout python",
    "store print output in a variable",
    "redirect_stdout example"],
   r'''
import io
from contextlib import redirect_stdout


def report() -> None:
    print("«Zeile 1§line 1»")
    print("«Zeile 2§line 2»")


buffer = io.StringIO()
with redirect_stdout(buffer):
    report()

print(buffer.getvalue().splitlines())  # «['Zeile 1', 'Zeile 2']§['line 1', 'line 2']»
''',
   "`redirect_stdout()` leitet alles, was im `with`-Block auf die Standardausgabe geht, in das `StringIO`-Objekt um. "
   "Nach dem Block schreibt `print()` wieder ganz normal in die Konsole.",
   "`redirect_stdout()` sends everything written to standard output inside the `with` block into the `StringIO` "
   "object. After the block, `print()` writes to the console as usual again.")


# ============================================================================ Sortieren
_kat("sortieren")

_t("sorted_key",
   ["Wie sortiere ich eine Liste von Dictionaries nach einem Schlüssel?",
    "sorted mit key und lambda",
    "liste von objekten nach attribut sortieren",
    "Wie sortiere ich Personen nach Alter?"],
   ["How do I sort a list of dictionaries by a key?",
    "sorted with key and lambda",
    "sort a list of objects by an attribute",
    "How do I sort people by age?"],
   r'''
people = [
    {"name": "Anna", "age": 31},
    {"name": "Ben", "age": 25},
    {"name": "Lena", "age": 28},
]

by_age = sorted(people, key=lambda person: person["age"])
print([p["name"] for p in by_age])  # ['Ben', 'Lena', 'Anna']

oldest_first = sorted(people, key=lambda person: person["age"], reverse=True)
print(oldest_first[0]["name"])  # Anna
''',
   "`key=` bekommt eine Funktion, die für jedes Element den Sortierwert liefert, hier das Alter. `sorted()` vergleicht "
   "nur diese Werte und gibt die Original-Dictionaries in neuer Reihenfolge zurück.",
   "`key=` takes a function that returns the sort value for each element, here the age. `sorted()` compares only "
   "these values and returns the original dictionaries in the new order.")

_t("sort_multiple_keys",
   ["Wie sortiere ich nach mehreren Kriterien?",
    "sortieren nach zwei spalten python",
    "erst nach punkten absteigend dann nach name",
    "sort mit tupel als key"],
   ["How do I sort by several criteria?",
    "sort by two columns python",
    "first by score descending then by name",
    "sort with a tuple as key"],
   r'''
results = [("Ben", 90), ("Anna", 95), ("Tom", 90), ("Lena", 82)]

ranking = sorted(results, key=lambda r: (-r[1], r[0]))
print(ranking)  # [('Anna', 95), ('Ben', 90), ('Tom', 90), ('Lena', 82)]
''',
   "Python vergleicht Tupel Element für Element, der zweite Wert entscheidet also nur bei Gleichstand im ersten. Das "
   "Minus vor der Punktzahl sortiert diese absteigend, während die Namen aufsteigend bleiben.",
   "Python compares tuples element by element, so the second value only decides when the first ones are equal. The "
   "minus before the score sorts it in descending order while the names stay ascending.")

_t("sort_itemgetter",
   ["Was ist operator.itemgetter beim Sortieren?",
    "attrgetter python sortieren",
    "sortieren ohne lambda python",
    "itemgetter beispiel"],
   ["What is operator.itemgetter for sorting?",
    "attrgetter python sorting",
    "sort without lambda python",
    "itemgetter example"],
   r'''
from dataclasses import dataclass
from operator import attrgetter, itemgetter

rows = [("b", 2), ("a", 3), ("c", 1)]
print(sorted(rows, key=itemgetter(1)))  # [('c', 1), ('b', 2), ('a', 3)]


@dataclass
class Task:
    title: str
    priority: int


tasks = [Task("«Mails§emails»", 2), Task("«Bericht§report»", 1)]
print([t.title for t in sorted(tasks, key=attrgetter("priority"))])  # «['Bericht', 'Mails']§['report', 'emails']»
''',
   "`itemgetter(1)` entspricht `lambda r: r[1]` und `attrgetter(\"priority\")` entspricht `lambda t: t.priority`. "
   "Beide sind etwas schneller als ein Lambda und akzeptieren auch mehrere Schlüssel auf einmal.",
   "`itemgetter(1)` is equivalent to `lambda r: r[1]` and `attrgetter(\"priority\")` to `lambda t: t.priority`. Both "
   "are a bit faster than a lambda and also accept several keys at once.")

_t("sort_natural",
   ["Warum sortiert Python datei10 vor datei2?",
    "natürliche sortierung python",
    "dateinamen mit zahlen richtig sortieren",
    "zahlen in strings numerisch sortieren"],
   ["Why does Python sort file10 before file2?",
    "natural sort python",
    "sort file names with numbers correctly",
    "sort numbers inside strings numerically"],
   r'''
import re


def natural_key(text: str) -> list:
    return [int(part) if part.isdecimal() else part.lower() for part in re.split(r"(\d+)", text)]


files = ["«datei10§file10».txt", "«datei2§file2».txt", "«datei1§file1».txt"]
print(sorted(files))  # «['datei1.txt', 'datei10.txt', 'datei2.txt']§['file1.txt', 'file10.txt', 'file2.txt']»
print(sorted(files, key=natural_key))  # «['datei1.txt', 'datei2.txt', 'datei10.txt']§['file1.txt', 'file2.txt', 'file10.txt']»
''',
   "Strings werden Zeichen für Zeichen verglichen, und `\"1\"` ist kleiner als `\"2\"`, egal was danach kommt. "
   "`natural_key()` zerlegt den Namen in Text- und Zahlenteile und vergleicht die Zahlen als `int`.",
   "Strings are compared character by character, and `\"1\"` is less than `\"2\"` no matter what follows. "
   "`natural_key()` splits the name into text and number parts and compares the numbers as `int`.")

_t("sort_custom_order",
   ["Wie sortiere ich nach einer eigenen Reihenfolge?",
    "sortieren nach vorgegebener liste python",
    "prioritäten hoch mittel niedrig sortieren",
    "benutzerdefinierte sortierreihenfolge"],
   ["How do I sort by a custom order?",
    "sort by a given list python",
    "sort priorities high medium low",
    "custom sort order"],
   r'''
ORDER = {"«hoch§high»": 0, «"mittel"§"medium"»: 1, "«niedrig§low»": 2}

tickets = [("#3", "«niedrig§low»"), ("#1", "«hoch§high»"), ("#7", «"mittel"§"medium"»), ("#2", "«hoch§high»")]
ranked = sorted(tickets, key=lambda t: ORDER[t[1]])
print([number for number, _ in ranked])  # ['#1', '#2', '#7', '#3']
''',
   "Das Dictionary ordnet jeder Stufe eine Zahl zu, und `key=` sortiert nach dieser Zahl statt alphabetisch. Weil "
   "Pythons Sortierung stabil ist, behalten gleich wichtige Tickets ihre ursprüngliche Reihenfolge.",
   "The dictionary maps each level to a number, and `key=` sorts by that number instead of alphabetically. Because "
   "Python's sort is stable, tickets with the same priority keep their original order.")


# ============================================================================ collections
_kat("collections")

_t("counter_most_common",
   ["Wie finde ich die häufigsten Elemente in einer Liste?",
    "collections Counter beispiel",
    "häufigster buchstabe in einem text",
    "most_common python"],
   ["How do I find the most common elements in a list?",
    "collections Counter example",
    "most frequent letter in a text",
    "most_common in python"],
   r'''
from collections import Counter

votes = ["«rot§red»", "«blau§blue»", "«rot§red»", "«grün§green»", "«rot§red»", "«blau§blue»"]
counts = Counter(votes)

print(counts.most_common(2))  # «[('rot', 3), ('blau', 2)]§[('red', 3), ('blue', 2)]»
print(counts["«gelb§yellow»"])  # 0
print(Counter("mississippi").most_common(1))  # [('i', 4)]
''',
   "`Counter` zählt alle Elemente auf einmal und liefert für unbekannte Schlüssel 0 statt eines `KeyError`. "
   "`most_common(n)` gibt die n häufigsten Paare absteigend sortiert zurück.",
   "`Counter` counts all elements at once and returns 0 for unknown keys instead of a `KeyError`. `most_common(n)` "
   "returns the n most frequent pairs in descending order.")

_t("defaultdict",
   ["Was ist ein defaultdict?",
    "defaultdict mit list als standard",
    "dictionary ohne keyerror bei neuen schlüsseln",
    "Wie gruppiere ich Daten mit defaultdict?"],
   ["What is a defaultdict?",
    "defaultdict list python",
    "dictionary without keyerror for new keys",
    "How do I group data with defaultdict?"],
   r'''
from collections import defaultdict

orders = [("Anna", "«Buch§book»"), ("Ben", "«Stift§pen»"), ("Anna", "«Tasse§mug»")]

by_customer: defaultdict[str, list[str]] = defaultdict(list)
for customer, product in orders:
    by_customer[customer].append(product)

print(dict(by_customer))  # «{'Anna': ['Buch', 'Tasse'], 'Ben': ['Stift']}§{'Anna': ['book', 'mug'], 'Ben': ['pen']}»

totals: defaultdict[str, int] = defaultdict(int)
totals["Anna"] += 5
print(totals["Anna"], totals["Ben"])  # 5 0
''',
   "Ein `defaultdict` legt beim ersten Zugriff auf einen fehlenden Schlüssel automatisch einen Standardwert an, mit "
   "`list` eine leere Liste und mit `int` die Zahl 0. Dadurch entfällt die Prüfung, ob der Schlüssel schon existiert.",
   "A `defaultdict` automatically creates a default value on the first access to a missing key: an empty list with "
   "`list` and the number 0 with `int`. That removes the need to check whether the key already exists.")

_t("deque",
   ["Wie baue ich eine Warteschlange in Python?",
    "collections deque beispiel",
    "queue fifo python",
    "nur die letzten n elemente behalten python"],
   ["How do I build a queue in Python?",
    "collections deque example",
    "fifo queue python",
    "keep only the last n elements python"],
   r'''
from collections import deque

queue = deque(["Anna", "Ben"])
queue.append("Lena")
print(queue.popleft())  # Anna
print(list(queue))  # ['Ben', 'Lena']

recent = deque(maxlen=3)
for page in ["home", "shop", "cart", "checkout"]:
    recent.append(page)
print(list(recent))  # ['shop', 'cart', 'checkout']
''',
   "`deque` fügt an beiden Enden in konstanter Zeit an und entfernt dort, während `list.pop(0)` jedes Mal alle "
   "Elemente verschieben muss. Mit `maxlen` fallen alte Einträge automatisch heraus, praktisch für einen Verlauf.",
   "`deque` appends and removes at both ends in constant time, whereas `list.pop(0)` has to shift all elements every "
   "time. With `maxlen`, old entries drop out automatically, which is handy for a history.")

_t("namedtuple",
   ["Was ist ein namedtuple?",
    "tupel mit namen python",
    "NamedTuple mit typangaben",
    "leichtgewichtige datenklasse python"],
   ["What is a namedtuple?",
    "tuple with names python",
    "NamedTuple with type hints",
    "lightweight data class python"],
   r'''
from collections import namedtuple
from typing import NamedTuple

Point = namedtuple("Point", ["x", "y"])
p = Point(3, 4)
print(p.x, p[1])  # 3 4


class City(NamedTuple):
    name: str
    population: int


city = City("«Bremen§Austin»", «577_000§975_000»)
print(city)  # «City(name='Bremen', population=577000)§City(name='Austin', population=975000)»
name, population = city
print(name)  # «Bremen§Austin»
''',
   "Ein `namedtuple` ist ein unveränderliches Tupel, dessen Felder zusätzlich Namen haben, du kannst also `p.x` "
   "statt `p[0]` schreiben. Die Klassen-Schreibweise mit `typing.NamedTuple` erlaubt Typangaben und Standardwerte.",
   "A `namedtuple` is an immutable tuple whose fields also have names, so you can write `p.x` instead of `p[0]`. The "
   "class syntax with `typing.NamedTuple` allows type hints and default values.")

_t("chainmap",
   ["Wie kombiniere ich Standardwerte und Benutzereinstellungen?",
    "ChainMap python",
    "mehrere dictionaries durchsuchen",
    "konfiguration in ebenen python"],
   ["How do I combine defaults and user settings?",
    "ChainMap in python",
    "look up several dictionaries",
    "layered configuration python"],
   r'''
from collections import ChainMap

defaults = {"theme": "light", "language": "«de§en»", "autosave": True}
user = {"theme": "dark"}
cli = {"autosave": False}

settings = ChainMap(cli, user, defaults)
print(settings["theme"], settings["language"], settings["autosave"])  # dark «de§en» False
''',
   "`ChainMap` sucht einen Schlüssel der Reihe nach in den Dictionaries und nimmt den ersten Treffer, ohne etwas zu "
   "kopieren. Änderungen an `defaults` sind deshalb sofort sichtbar.",
   "`ChainMap` looks up a key in the dictionaries in order and takes the first hit without copying anything. Changes "
   "to `defaults` are therefore visible immediately.")

_t("heapq_priority",
   ["Wie baue ich eine Prioritätswarteschlange in Python?",
    "heapq beispiel",
    "kleinstes element schnell entnehmen python",
    "aufgaben nach priorität abarbeiten"],
   ["How do I build a priority queue in Python?",
    "heapq example",
    "take out the smallest element quickly python",
    "process tasks by priority"],
   r'''
import heapq

tasks: list[tuple[int, str]] = []
heapq.heappush(tasks, (3, "«Mails lesen§read emails»"))
heapq.heappush(tasks, (1, "«Server reparieren§fix the server»"))
heapq.heappush(tasks, (2, "«Bericht schreiben§write report»"))

while tasks:
    priority, task = heapq.heappop(tasks)
    print(priority, task)
# «Ausgabe§Output»:
# «1 Server reparieren§1 fix the server»
# «2 Bericht schreiben§2 write report»
# «3 Mails lesen§3 read emails»
''',
   "`heapq` hält eine Liste so geordnet, dass `heappop()` immer das kleinste Element liefert, Einfügen und Entnehmen "
   "kosten nur O(log n). Tupel werden zuerst nach der Priorität verglichen.",
   "`heapq` keeps a list arranged so that `heappop()` always returns the smallest element, with insertion and removal "
   "costing only O(log n). Tuples are compared by priority first.")


# ============================================================================ itertools und functools
_kat("itertools")

_t("reduce",
   ["Was macht functools.reduce?",
    "reduce python beispiel",
    "alle elemente einer liste multiplizieren",
    "liste auf einen wert zusammenfassen"],
   ["What does functools.reduce do?",
    "reduce python example",
    "multiply all elements of a list",
    "reduce a list to a single value"],
   r'''
import math
import operator
from functools import reduce

numbers = [2, 3, 4]

print(reduce(operator.mul, numbers))  # 24
print(reduce(lambda acc, n: acc * 10 + n, [1, 2, 3], 0))  # 123
print(math.prod(numbers))  # 24
''',
   "`reduce()` wendet eine Funktion mit zwei Argumenten fortlaufend an: erst auf die ersten beiden Elemente, dann auf "
   "das Zwischenergebnis und das nächste. Für Summen und Produkte sind `sum()` und `math.prod()` lesbarer.",
   "`reduce()` keeps applying a two-argument function: first to the first two elements, then to the intermediate "
   "result and the next one. For sums and products, `sum()` and `math.prod()` are more readable.")

_t("partial",
   ["Was macht functools.partial?",
    "funktion mit festen argumenten vorbelegen",
    "partial python beispiel",
    "teilweise angewendete funktion"],
   ["What does functools.partial do?",
    "pre-fill a function with fixed arguments",
    "partial python example",
    "partially applied function"],
   r'''
from functools import partial


def power(base: float, exponent: float) -> float:
    return base ** exponent


square = partial(power, exponent=2)
cube = partial(power, exponent=3)
parse_binary = partial(int, base=2)

print(square(5), cube(2))  # 25 8
print(parse_binary("1011"))  # 11
''',
   "`partial()` erzeugt eine neue Funktion, bei der einige Argumente schon festgelegt sind. Das ist praktisch für "
   "Callbacks oder `map()`, wo nur ein Argument übergeben wird.",
   "`partial()` creates a new function with some arguments already fixed. That is handy for callbacks or `map()`, "
   "where only one argument is passed.")

_t("lru_cache_demo",
   ["Wie speichere ich die Ergebnisse einer Funktion zwischen?",
    "lru_cache python",
    "memoization python",
    "teure funktionsaufrufe cachen"],
   ["How do I cache the results of a function?",
    "lru_cache in python",
    "memoization in python",
    "cache expensive function calls"],
   r'''
from functools import lru_cache

calls = 0


@lru_cache(maxsize=128)
def slow_square(n: int) -> int:
    global calls
    calls += 1
    return n * n


for value in [4, 4, 5, 4]:
    slow_square(value)

print(calls)  # 2
print(slow_square.cache_info())  # CacheInfo(hits=2, misses=2, maxsize=128, currsize=2)
''',
   "`@lru_cache` merkt sich Ergebnisse pro Argumentkombination und gibt sie beim nächsten gleichen Aufruf direkt "
   "zurück, deshalb läuft die Funktion hier nur zweimal. Die Argumente müssen hashbar sein, Listen gehen also nicht.",
   "`@lru_cache` stores results per combination of arguments and returns them directly on the next identical call, "
   "which is why the function only runs twice here. The arguments must be hashable, so lists don't work.")

_t("groupby",
   ["Wie gruppiere ich sortierte Daten mit itertools.groupby?",
    "groupby python beispiel",
    "aufeinanderfolgende gleiche elemente zusammenfassen",
    "itertools groupby erklärt"],
   ["How do I group sorted data with itertools.groupby?",
    "groupby python example",
    "combine consecutive equal elements",
    "itertools groupby explained"],
   r'''
from itertools import groupby

print([(key, len(list(group))) for key, group in groupby("aaabcc")])

sales = [("«Nord§north»", 120), ("«Süd§south»", 80), ("«Nord§north»", 50), ("«Süd§south»", 30)]
sales.sort(key=lambda s: s[0])

for region, rows in groupby(sales, key=lambda s: s[0]):
    print(region, sum(amount for _, amount in rows))
# «Ausgabe§Output»:
# [('a', 3), ('b', 1), ('c', 2)]
# «Nord 170§north 170»
# «Süd 110§south 110»
''',
   "`groupby()` fasst nur aufeinanderfolgende Elemente mit gleichem Schlüssel zusammen, deshalb muss vorher nach "
   "demselben Schlüssel sortiert werden. Jede Gruppe ist ein Iterator, den du nur einmal durchlaufen kannst.",
   "`groupby()` only combines consecutive elements with the same key, so you have to sort by that key first. Each "
   "group is an iterator that you can only go through once.")

_t("combinations",
   ["Wie erzeuge ich alle Kombinationen oder Permutationen einer Liste?",
    "kombinationen und permutationen mit itertools",
    "alle paare aus einer liste python",
    "alle reihenfolgen von elementen"],
   ["How do I generate all combinations or permutations of a list?",
    "itertools combinations permutations",
    "all pairs from a list python",
    "all orderings of elements"],
   r'''
from itertools import combinations, permutations

players = ["A", "B", "C"]

print(list(combinations(players, 2)))  # [('A', 'B'), ('A', 'C'), ('B', 'C')]
print(len(list(permutations(players))))  # 6
print(["".join(p) for p in permutations("AB")])  # ['AB', 'BA']
''',
   "`combinations()` liefert alle Auswahlen ohne Rücksicht auf die Reihenfolge, etwa jedes Spielpaar einmal. "
   "`permutations()` berücksichtigt die Reihenfolge, bei drei Elementen gibt es deshalb 3 · 2 · 1 = 6 Anordnungen.",
   "`combinations()` yields every selection regardless of order, for example each pairing once. `permutations()` "
   "takes the order into account, which is why three elements have 3 · 2 · 1 = 6 arrangements.")

_t("accumulate",
   ["Wie berechne ich eine laufende Summe?",
    "kumulierte summe python",
    "itertools accumulate beispiel",
    "kontostand nach jeder buchung"],
   ["How do I compute a running total?",
    "cumulative sum python",
    "itertools accumulate example",
    "account balance after each transaction"],
   r'''
from itertools import accumulate

transactions = [100, -30, 45, -80]

print(list(accumulate(transactions)))  # [100, 70, 115, 35]
print(list(accumulate(transactions, initial=500)))  # [500, 600, 570, 615, 535]
print(list(accumulate([3, 1, 4, 1, 5], max)))  # [3, 3, 4, 4, 5]
''',
   "`accumulate()` liefert nach jedem Element das bisherige Zwischenergebnis, standardmäßig die Summe. Mit "
   "`initial=` legst du einen Startwert fest, und als zweites Argument geht jede Funktion mit zwei Parametern, etwa "
   "`max`.",
   "`accumulate()` yields the running result after each element, the sum by default. `initial=` sets a starting "
   "value, and any two-parameter function such as `max` works as the second argument.")

_t("pairwise",
   ["Wie gehe ich immer zwei benachbarte Elemente einer Liste durch?",
    "itertools pairwise",
    "differenz zwischen aufeinanderfolgenden werten",
    "nachbarelemente vergleichen python"],
   ["How do I loop over pairs of neighboring elements in a list?",
    "itertools pairwise in python",
    "difference between consecutive values",
    "compare neighboring elements python"],
   r'''
from itertools import pairwise

temperatures = [12, 15, 14, 18]

print(list(pairwise(temperatures)))  # [(12, 15), (15, 14), (14, 18)]
print([b - a for a, b in pairwise(temperatures)])  # [3, -1, 4]
print(all(a <= b for a, b in pairwise([1, 2, 2, 5])))  # True
''',
   "`pairwise()` (ab Python 3.10) liefert überlappende Paare benachbarter Elemente. Damit lassen sich Differenzen "
   "berechnen oder prüfen, ob eine Liste sortiert ist, ohne mit Indizes zu hantieren.",
   "`pairwise()` (Python 3.10+) yields overlapping pairs of neighboring elements. That makes it easy to compute "
   "differences or check whether a list is sorted without juggling indices.")

_t("islice_cycle",
   ["Wie nehme ich nur die ersten n Elemente eines Generators?",
    "islice cycle und count aus itertools",
    "endlos durch eine liste wiederholen",
    "slicing bei generatoren"],
   ["How do I take only the first n elements of a generator?",
    "itertools islice cycle count",
    "repeat a list endlessly",
    "slicing generators"],
   r'''
from itertools import count, cycle, islice

print(list(islice(count(10, 5), 4)))  # [10, 15, 20, 25]

colors = cycle(["«rot§red»", "«grün§green»"])
print([next(colors) for _ in range(5)])  # «['rot', 'grün', 'rot', 'grün', 'rot']§['red', 'green', 'red', 'green', 'red']»
''',
   "Generatoren unterstützen kein `[:n]`, deshalb gibt es `islice()`. `count()` zählt endlos weiter und `cycle()` "
   "wiederholt eine Folge immer wieder, beide brauchst du also zusammen mit `islice()` oder einem Abbruch.",
   "Generators don't support `[:n]`, which is why `islice()` exists. `count()` counts forever and `cycle()` repeats a "
   "sequence again and again, so you use both together with `islice()` or a stopping condition.")


# ============================================================================ Algorithmen und Klassiker
_kat("algorithmen")

_t("fizzbuzz",
   ["Wie programmiere ich FizzBuzz in Python?",
    "fizzbuzz python",
    "Zahlen von 1 bis 100, durch 3 Fizz, durch 5 Buzz, durch beides FizzBuzz",
    "fizz buzz aufgabe lösen"],
   ["How do I write FizzBuzz in Python?",
    "fizzbuzz in python",
    "numbers 1 to 100, Fizz for multiples of 3, Buzz for 5, FizzBuzz for both",
    "solve the fizz buzz exercise"],
   r'''
def fizzbuzz(n: int) -> str:
    if n % 15 == 0:
        return "FizzBuzz"
    if n % 3 == 0:
        return "Fizz"
    if n % 5 == 0:
        return "Buzz"
    return str(n)


for i in range(1, 101):
    print(fizzbuzz(i))

assert [fizzbuzz(i) for i in (3, 5, 15, 7)] == ["Fizz", "Buzz", "FizzBuzz", "7"]
''',
   "Die Prüfung auf 15 muss zuerst kommen, weil durch 15 teilbare Zahlen auch durch 3 und 5 teilbar sind. Die eigene "
   "Funktion macht die Logik testbar, wie das `assert` am Ende zeigt.",
   "The check for 15 has to come first because numbers divisible by 15 are also divisible by 3 and 5. The separate "
   "function makes the logic testable, as the `assert` at the end shows.",
   follow=[fu("Geht das auch ohne die Prüfung auf 15?", "Can it be done without checking for 15?",
              r'''
def fizzbuzz(n: int) -> str:
    text = ""
    if n % 3 == 0:
        text += "Fizz"
    if n % 5 == 0:
        text += "Buzz"
    return text or str(n)


print([fizzbuzz(i) for i in range(9, 16)])  # ['Fizz', 'Buzz', '11', 'Fizz', '13', '14', 'FizzBuzz']
''',
              "Hier werden „Fizz“ und „Buzz“ unabhängig voneinander angehängt, bei 15 ergibt sich so automatisch "
              "„FizzBuzz“. `text or str(n)` liefert die Zahl, wenn der String leer geblieben ist.",
              "Here \"Fizz\" and \"Buzz\" are appended independently, so 15 automatically becomes \"FizzBuzz\". "
              "`text or str(n)` returns the number if the string stayed empty.")])

_t("factorial",
   ["Wie berechne ich die Fakultät einer Zahl in Python?",
    "fakultät rekursiv python",
    "n! berechnen python",
    "fakultät mit schleife"],
   ["How do I calculate the factorial of a number in Python?",
    "factorial recursive python",
    "compute n! python",
    "factorial with a loop"],
   r'''
import math


def factorial(n: int) -> int:
    if n < 0:
        raise ValueError("«n darf nicht negativ sein§n must not be negative»")
    result = 1
    for i in range(2, n + 1):
        result *= i
    return result


def factorial_recursive(n: int) -> int:
    return 1 if n <= 1 else n * factorial_recursive(n - 1)


print(factorial(5))  # 120
print(factorial_recursive(10))  # 3628800
print(factorial(20) == math.factorial(20))  # True
''',
   "Die Fakultät ist das Produkt aller Zahlen von 1 bis n, und 0! ist per Definition 1. Die Schleife ist robuster "
   "als die Rekursion, die bei sehr großen n an das Rekursionslimit stößt; in der Praxis nimmst du `math.factorial()`.",
   "The factorial is the product of all numbers from 1 to n, and 0! is 1 by definition. The loop is more robust than "
   "the recursion, which hits the recursion limit for very large n; in practice, use `math.factorial()`.")

_t("fib_memo",
   ["Wie berechne ich Fibonacci-Zahlen effizient in Python?",
    "fibonacci mit memoization",
    "Warum ist meine rekursive Fibonacci-Funktion so langsam?",
    "fibonacci mit lru_cache"],
   ["How do I compute Fibonacci numbers efficiently in Python?",
    "fibonacci with memoization",
    "Why is my recursive Fibonacci function so slow?",
    "fibonacci lru_cache python"],
   r'''
from functools import cache


@cache
def fib(n: int) -> int:
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)


print([fib(i) for i in range(10)])  # [0, 1, 1, 2, 3, 5, 8, 13, 21, 34]
print(fib(100))  # 354224848179261915075
''',
   "Ohne Cache berechnet die Rekursion dieselben Werte immer wieder, die Laufzeit wächst exponentiell. `@cache` "
   "(ab Python 3.9, entspricht `@lru_cache(maxsize=None)`) merkt sich jedes Ergebnis, sodass jede Zahl nur einmal "
   "berechnet wird.",
   "Without a cache, the recursion computes the same values over and over, so the runtime grows exponentially. "
   "`@cache` (Python 3.9+, the same as `@lru_cache(maxsize=None)`) remembers every result, so each number is computed "
   "only once.",
   follow=[fu("Und ganz ohne Rekursion?", "And without recursion at all?",
              r'''
def fib(n: int) -> int:
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b
    return a


print(fib(10), fib(100))  # 55 354224848179261915075
''',
              "Die Schleife merkt sich nur die letzten beiden Zahlen und kommt mit O(n) Zeit und konstantem Speicher "
              "aus. Sie stößt auch bei großen n nicht an das Rekursionslimit.",
              "The loop only keeps the last two numbers and needs O(n) time and constant memory. It also never hits "
              "the recursion limit, even for large n.")])

_t("is_prime",
   ["Wie prüfe ich, ob eine Zahl eine Primzahl ist?",
    "primzahl test python",
    "ist eine zahl prim python funktion",
    "primzahlen bis 50 ausgeben"],
   ["How do I check whether a number is prime?",
    "prime number test python",
    "python function is a number prime",
    "print the primes up to 50"],
   r'''
import math


def is_prime(n: int) -> bool:
    if n < 2:
        return False
    if n % 2 == 0:
        return n == 2
    for divisor in range(3, math.isqrt(n) + 1, 2):
        if n % divisor == 0:
            return False
    return True


primes = [n for n in range(50) if is_prime(n)]
print(primes)  # [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47]
print(is_prime(97), is_prime(91))  # True False
''',
   "Es reicht, Teiler bis zur Wurzel von n zu prüfen, denn zu jedem größeren Teiler gibt es einen kleineren "
   "Gegenpart. Gerade Zahlen werden vorab erledigt, danach testet die Schleife nur ungerade Teiler.",
   "It's enough to test divisors up to the square root of n, because every larger divisor has a smaller "
   "counterpart. Even numbers are handled up front, and then the loop only tests odd divisors.")

_t("sieve",
   ["Wie implementiere ich das Sieb des Eratosthenes?",
    "alle primzahlen bis n schnell finden",
    "sieb des eratosthenes python",
    "primzahlen bis eine million python"],
   ["How do I implement the Sieve of Eratosthenes?",
    "find all primes up to n quickly",
    "sieve of eratosthenes python",
    "primes up to a million python"],
   r'''
def sieve(limit: int) -> list[int]:
    if limit < 2:
        return []
    is_prime = [True] * (limit + 1)
    is_prime[0] = is_prime[1] = False
    for n in range(2, int(limit ** 0.5) + 1):
        if is_prime[n]:
            for multiple in range(n * n, limit + 1, n):
                is_prime[multiple] = False
    return [n for n, prime in enumerate(is_prime) if prime]


print(sieve(30))  # [2, 3, 5, 7, 11, 13, 17, 19, 23, 29]
print(len(sieve(1_000_000)))  # 78498
''',
   "Das Sieb streicht für jede Primzahl alle ihre Vielfachen, übrig bleiben die Primzahlen. Das Streichen beginnt "
   "bei `n * n`, weil kleinere Vielfache schon von kleineren Primzahlen erfasst wurden.",
   "The sieve crosses out all multiples of each prime, and what remains are the primes. Crossing out starts at "
   "`n * n` because smaller multiples were already handled by smaller primes.")

_t("gcd_lcm",
   ["Wie berechne ich ggT und kgV in Python?",
    "größter gemeinsamer teiler python",
    "kleinstes gemeinsames vielfaches python",
    "euklidischer algorithmus python"],
   ["How do I compute the GCD and LCM in Python?",
    "greatest common divisor python",
    "least common multiple python",
    "euclidean algorithm python"],
   r'''
import math


def gcd(a: int, b: int) -> int:
    while b:
        a, b = b, a % b
    return abs(a)


def lcm(a: int, b: int) -> int:
    return abs(a * b) // gcd(a, b) if a and b else 0


print(gcd(48, 18), lcm(4, 6))  # 6 12
print(math.gcd(48, 18), math.lcm(4, 6))  # 6 12
print(math.gcd(12, 18, 30))  # 6
''',
   "Der euklidische Algorithmus ersetzt das Paar `(a, b)` so lange durch `(b, a % b)`, bis der Rest 0 ist; dann ist "
   "`a` der ggT. Das kgV ergibt sich aus `a * b // ggT`, und `math.gcd()` sowie `math.lcm()` (ab 3.9) können das fertig.",
   "The Euclidean algorithm keeps replacing the pair `(a, b)` with `(b, a % b)` until the remainder is 0; then `a` is "
   "the GCD. The LCM follows from `a * b // gcd`, and `math.gcd()` and `math.lcm()` (3.9+) do this out of the box.")

_t("palindrome",
   ["Wie prüfe ich, ob ein Wort ein Palindrom ist?",
    "palindrom prüfen python",
    "ist ein satz vorwärts und rückwärts gleich",
    "palindrom ohne leerzeichen und satzzeichen"],
   ["How do I check if a word is a palindrome?",
    "palindrome check python",
    "is a sentence the same forwards and backwards",
    "palindrome ignoring spaces and punctuation"],
   r'''
def is_palindrome(text: str) -> bool:
    cleaned = [char.casefold() for char in text if char.isalnum()]
    return cleaned == cleaned[::-1]


print(is_palindrome("«Reittier§racecar»"))  # True
print(is_palindrome("«Ein Esel lese nie.§A man, a plan, a canal: Panama»"))  # True
print(is_palindrome("Python"))  # False
''',
   "Zuerst bleiben nur Buchstaben und Ziffern in Kleinschreibung übrig, dann vergleicht `[::-1]` die Folge mit ihrer "
   "Umkehrung. So zählen Leerzeichen, Satzzeichen und Großbuchstaben nicht mit.",
   "First only letters and digits remain, lowercased, then `[::-1]` compares the sequence with its reverse. That way "
   "spaces, punctuation and capitals don't count.")

_t("anagram",
   ["Wie prüfe ich, ob zwei Wörter Anagramme sind?",
    "anagramm prüfen python",
    "bestehen zwei strings aus denselben buchstaben",
    "anagramme in einer wortliste finden"],
   ["How do I check whether two words are anagrams?",
    "anagram check python",
    "do two strings consist of the same letters",
    "find anagrams in a word list"],
   r'''
from collections import Counter


def is_anagram(a: str, b: str) -> bool:
    return sorted(a.replace(" ", "").lower()) == sorted(b.replace(" ", "").lower())


print(is_anagram("«Lager§Listen»", "«Regal§Silent»"))  # True
print(is_anagram("Python", "Typhon"))  # True
print(is_anagram("abc", "abd"))  # False
print(Counter("«lager§listen»") == Counter("«regal§silent»"))  # True
''',
   "Zwei Wörter sind Anagramme, wenn ihre sortierten Buchstaben gleich sind; Leerzeichen und Großschreibung werden "
   "vorher entfernt. `Counter` vergleicht die Häufigkeiten direkt und ist bei langen Texten schneller als `sorted()`.",
   "Two words are anagrams if their sorted letters are equal; spaces and capitalization are removed first. `Counter` "
   "compares the letter counts directly and is faster than `sorted()` for long texts.",
   follow=[fu("Und wie finde ich alle Anagramm-Gruppen in einer Liste?",
              "And how do I find all anagram groups in a list?",
              r'''
from collections import defaultdict

words = [«"Lager", "Regal", "Ampel", "Palme", "Lampe", "Baum"§"listen", "silent", "enlist", "google", "tinsel", "cat"»]
groups: defaultdict[str, list[str]] = defaultdict(list)
for word in words:
    groups["".join(sorted(word.lower()))].append(word)

anagram_groups = [g for g in groups.values() if len(g) > 1]
print(anagram_groups)  # «[['Lager', 'Regal'], ['Ampel', 'Palme', 'Lampe']]§[['listen', 'silent', 'enlist', 'tinsel']]»
''',
              "Die sortierten Buchstaben dienen als Schlüssel, sodass alle Anagramme in derselben Liste landen. Am "
              "Ende bleiben nur Gruppen mit mehr als einem Wort übrig.",
              "The sorted letters serve as the key, so all anagrams end up in the same list. At the end, only groups "
              "with more than one word are kept.")])

_t("reverse_number",
   ["Wie drehe ich eine Zahl um, also aus 1234 wird 4321?",
    "zahl umdrehen python",
    "ziffern einer zahl umkehren ohne string",
    "Wie berechne ich die Quersumme einer Zahl?"],
   ["How do I reverse a number, so 1234 becomes 4321?",
    "reverse a number python",
    "reverse the digits of a number without strings",
    "How do I compute the digit sum of a number?"],
   r'''
def reverse_number(n: int) -> int:
    sign = -1 if n < 0 else 1
    n = abs(n)
    result = 0
    while n > 0:
        result = result * 10 + n % 10
        n //= 10
    return sign * result


def digit_sum(n: int) -> int:
    return sum(int(d) for d in str(abs(n)))


print(reverse_number(1234))  # 4321
print(reverse_number(-560))  # -65
print(int(str(1234)[::-1]))  # 4321
print(digit_sum(1234))  # 10
''',
   "`n % 10` holt die letzte Ziffer und `n //= 10` entfernt sie, so wandern die Ziffern in umgekehrter Reihenfolge "
   "in `result`; führende Nullen wie bei 560 fallen weg. Kürzer geht es über einen String mit `[::-1]`, das klappt "
   "so aber nur für nicht negative Zahlen, weil aus `-12` sonst `21-` würde.",
   "`n % 10` takes the last digit and `n //= 10` removes it, so the digits move into `result` in reverse order; "
   "leading zeros, as with 560, disappear. A shorter way is via a string with `[::-1]`, but that only works for "
   "non-negative numbers, because `-12` would become `21-`.")

_t("word_count",
   ["Wie zähle ich die Wörter in einem Text?",
    "häufigste wörter in einem text python",
    "worthäufigkeit zählen python",
    "wörter zählen und die top 3 ausgeben"],
   ["How do I count the words in a text?",
    "most common words in a text python",
    "count word frequency python",
    "count words and print the top 3"],
   r'''
import re
from collections import Counter

text = (
    "«Der Hund bellt. Der Hund rennt, und die Katze schläft.§The dog barks. The dog runs, and the cat sleeps.» "
    "«Der Ball rollt.§The ball rolls.»"
)

words = re.findall(r"\w+", text.lower())
counts = Counter(words)

print(len(words))  # 13
print(counts.most_common(3))  # «[('der', 3), ('hund', 2), ('bellt', 1)]§[('the', 4), ('dog', 2), ('barks', 1)]»
''',
   "`re.findall(r\"\\w+\")` zerlegt den Text in Wörter und lässt Satzzeichen weg, `lower()` sorgt dafür, dass „Der“ "
   "und „der“ gleich zählen. `Counter.most_common(3)` liefert die drei häufigsten Wörter mit ihrer Anzahl.",
   "`re.findall(r\"\\w+\")` splits the text into words and drops punctuation, and `lower()` makes \"The\" and \"the\" "
   "count the same. `Counter.most_common(3)` returns the three most frequent words with their counts.")

_t("dedupe_order",
   ["Wie entferne ich Duplikate aus einer Liste und behalte die Reihenfolge?",
    "doppelte einträge aus liste löschen",
    "liste eindeutig machen ohne reihenfolge zu verlieren",
    "duplikate entfernen python"],
   ["How do I remove duplicates from a list while keeping the order?",
    "delete duplicate entries from a list",
    "make a list unique without losing the order",
    "remove duplicates python"],
   r'''
items = ["b", "a", "b", "c", "a", "d"]

print(list(dict.fromkeys(items)))  # ['b', 'a', 'c', 'd']
print(sorted(set(items)))  # ['a', 'b', 'c', 'd']
''',
   "`dict.fromkeys()` nutzt aus, dass Dictionary-Schlüssel eindeutig sind und ihre Einfügereihenfolge behalten. "
   "`set()` entfernt Duplikate ebenfalls, verliert aber die Reihenfolge.",
   "`dict.fromkeys()` relies on dictionary keys being unique and keeping their insertion order. `set()` removes "
   "duplicates as well but loses the order.",
   follow=[fu("Und wenn die Elemente nicht hashbar sind, zum Beispiel Listen?",
              "And if the elements aren't hashable, like lists?",
              r'''
rows = [[1, 2], [3], [1, 2], [4]]

unique = []
for row in rows:
    if row not in unique:
        unique.append(row)
print(unique)  # [[1, 2], [3], [4]]
''',
              "Listen können keine Dictionary-Schlüssel sein, deshalb vergleicht die Schleife mit `in` gegen die "
              "bisherigen Treffer. Das ist O(n²) und für kurze Listen völlig in Ordnung.",
              "Lists can't be dictionary keys, so the loop compares against the previous hits with `in`. That's "
              "O(n²), which is perfectly fine for short lists.")])

_t("transpose",
   ["Wie transponiere ich eine Matrix in Python?",
    "zeilen und spalten tauschen python",
    "matrix transponieren ohne numpy",
    "zip(*matrix) erklärt"],
   ["How do I transpose a matrix in Python?",
    "swap rows and columns python",
    "transpose a matrix without numpy",
    "zip(*matrix) explained"],
   r'''
matrix = [
    [1, 2, 3],
    [4, 5, 6],
]

print([list(row) for row in zip(*matrix)])  # [[1, 4], [2, 5], [3, 6]]

rows, cols = len(matrix), len(matrix[0])
print([[matrix[r][c] for r in range(rows)] for c in range(cols)])  # [[1, 4], [2, 5], [3, 6]]
''',
   "`zip(*matrix)` übergibt jede Zeile als eigenes Argument und fasst die Elemente gleicher Position zusammen, das "
   "sind genau die Spalten. Die verschachtelte Comprehension macht dasselbe Schritt für Schritt über die Indizes.",
   "`zip(*matrix)` passes each row as a separate argument and groups the elements at the same position, which are "
   "exactly the columns. The nested comprehension does the same step by step using indices.")

_t("binary_search",
   ["Wie funktioniert die binäre Suche in Python?",
    "binäre suche implementieren",
    "schnell in einer sortierten liste suchen",
    "binary search python"],
   ["How does binary search work in Python?",
    "implement binary search",
    "search a sorted list quickly",
    "binary search in python"],
   r'''
def binary_search(items: list[int], target: int) -> int:
    low, high = 0, len(items) - 1
    while low <= high:
        mid = (low + high) // 2
        if items[mid] == target:
            return mid
        if items[mid] < target:
            low = mid + 1
        else:
            high = mid - 1
    return -1


numbers = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91]
print(binary_search(numbers, 23))  # 5
print(binary_search(numbers, 7))  # -1
''',
   "Die Suche halbiert den Bereich in jedem Schritt und braucht deshalb nur O(log n) Vergleiche, bei einer Million "
   "Elemente etwa 20. Sie funktioniert nur, wenn die Liste sortiert ist.",
   "The search halves the range in every step and therefore needs only O(log n) comparisons, about 20 for a million "
   "elements. It only works if the list is sorted.",
   follow=[fu("Gibt es das auch fertig in der Standardbibliothek?", "Is there a ready-made version in the standard library?",
              r'''
import bisect

numbers = [2, 5, 8, 12, 16, 23, 38]
i = bisect.bisect_left(numbers, 23)
print(i if i < len(numbers) and numbers[i] == 23 else -1)  # 5
''',
              "`bisect_left()` liefert die Position, an der der Wert stehen müsste. Steht er dort tatsächlich, ist es "
              "ein Treffer, sonst kommt der Wert in der Liste nicht vor.",
              "`bisect_left()` returns the position where the value would have to be. If it is actually there, it's "
              "a hit; otherwise the value isn't in the list.")])

_t("bubble_sort",
   ["Wie implementiere ich Bubble Sort in Python?",
    "bubblesort python",
    "einfachen sortieralgorithmus selbst schreiben",
    "bubble sort erklärt"],
   ["How do I implement bubble sort in Python?",
    "bubblesort in python",
    "write a simple sorting algorithm myself",
    "bubble sort explained"],
   r'''
def bubble_sort(items: list[int]) -> list[int]:
    data = items.copy()
    for end in range(len(data) - 1, 0, -1):
        swapped = False
        for i in range(end):
            if data[i] > data[i + 1]:
                data[i], data[i + 1] = data[i + 1], data[i]
                swapped = True
        if not swapped:
            break
    return data


print(bubble_sort([5, 1, 4, 2, 8]))  # [1, 2, 4, 5, 8]
print(bubble_sort([]))  # []
''',
   "Bubble Sort vertauscht benachbarte Elemente, bis das größte ans Ende gewandert ist, und wiederholt das für den "
   "Rest. Mit `swapped` bricht er ab, sobald ein Durchlauf nichts mehr tauscht; für echte Programme ist `sorted()` "
   "trotzdem viel schneller.",
   "Bubble sort swaps neighboring elements until the largest has moved to the end, then repeats for the rest. With "
   "`swapped` it stops as soon as a pass makes no swaps; for real programs `sorted()` is still much faster.")

_t("selection_insertion_sort",
   ["Wie funktionieren Selection Sort und Insertion Sort?",
    "insertion sort in python",
    "sortieren durch einfügen python",
    "selection sort implementieren"],
   ["How do selection sort and insertion sort work?",
    "insertion sort python",
    "sort by insertion python",
    "implement selection sort"],
   r'''
def insertion_sort(items: list[int]) -> list[int]:
    data = items.copy()
    for i in range(1, len(data)):
        current = data[i]
        j = i - 1
        while j >= 0 and data[j] > current:
            data[j + 1] = data[j]
            j -= 1
        data[j + 1] = current
    return data


def selection_sort(items: list[int]) -> list[int]:
    data = items.copy()
    for i in range(len(data)):
        smallest = min(range(i, len(data)), key=data.__getitem__)
        data[i], data[smallest] = data[smallest], data[i]
    return data


print(insertion_sort([7, 3, 9, 1, 3]))  # [1, 3, 3, 7, 9]
print(selection_sort([7, 3, 9, 1, 3]))  # [1, 3, 3, 7, 9]
''',
   "Insertion Sort schiebt jedes neue Element nach links, bis es an der richtigen Stelle im sortierten Teil steht. "
   "Selection Sort sucht in jedem Schritt das kleinste übrige Element und tauscht es nach vorne; beide brauchen O(n²).",
   "Insertion sort shifts each new element to the left until it sits in the right place within the sorted part. "
   "Selection sort finds the smallest remaining element in each step and swaps it to the front; both take O(n²).")

_t("merge_sort",
   ["Wie implementiere ich Merge Sort in Python?",
    "mergesort rekursiv python",
    "sortieren durch mischen",
    "merge sort erklärt mit code"],
   ["How do I implement merge sort in Python?",
    "mergesort recursive python",
    "sorting by merging",
    "merge sort explained with code"],
   r'''
def merge_sort(items: list[int]) -> list[int]:
    if len(items) <= 1:
        return items
    mid = len(items) // 2
    left = merge_sort(items[:mid])
    right = merge_sort(items[mid:])

    merged = []
    i = j = 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            merged.append(left[i])
            i += 1
        else:
            merged.append(right[j])
            j += 1
    merged.extend(left[i:])
    merged.extend(right[j:])
    return merged


print(merge_sort([38, 27, 43, 3, 9, 82, 10]))  # [3, 9, 10, 27, 38, 43, 82]
''',
   "Merge Sort teilt die Liste rekursiv in Hälften, bis nur noch einzelne Elemente übrig sind, und fügt die sortierten "
   "Hälften dann Schritt für Schritt zusammen. Das dauert immer O(n log n), und durch `<=` bleibt die Sortierung "
   "stabil.",
   "Merge sort recursively splits the list in halves until only single elements remain, then merges the sorted "
   "halves step by step. It always takes O(n log n), and `<=` keeps the sort stable.")

_t("quick_sort",
   ["Wie implementiere ich Quicksort in Python?",
    "quicksort python einfach",
    "sortieren mit pivot element",
    "quick sort rekursiv"],
   ["How do I implement quicksort in Python?",
    "quicksort python simple",
    "sorting with a pivot element",
    "quick sort recursive"],
   r'''
def quick_sort(items: list[int]) -> list[int]:
    if len(items) <= 1:
        return items
    pivot = items[len(items) // 2]
    smaller = [x for x in items if x < pivot]
    equal = [x for x in items if x == pivot]
    larger = [x for x in items if x > pivot]
    return quick_sort(smaller) + equal + quick_sort(larger)


print(quick_sort([3, 6, 8, 10, 1, 2, 1]))  # [1, 1, 2, 3, 6, 8, 10]
''',
   "Quicksort wählt ein Pivot-Element, teilt die übrigen Werte in kleinere, gleiche und größere und sortiert die Teile "
   "rekursiv. Diese Variante ist gut lesbar, braucht aber zusätzlichen Speicher; im Mittel dauert sie O(n log n).",
   "Quicksort picks a pivot, splits the other values into smaller, equal and larger ones and sorts the parts "
   "recursively. This version is easy to read but needs extra memory; on average it takes O(n log n).")

_t("bfs",
   ["Wie implementiere ich eine Breitensuche (BFS) in Python?",
    "breitensuche graph python",
    "kürzester weg in einem ungewichteten graphen",
    "bfs mit dictionary als graph"],
   ["How do I implement breadth-first search (BFS) in Python?",
    "breadth first search graph python",
    "shortest path in an unweighted graph",
    "bfs with a dictionary as graph"],
   r'''
from collections import deque

graph = {
    "A": ["B", "C"],
    "B": ["D"],
    "C": ["D", "E"],
    "D": ["F"],
    "E": ["F"],
    "F": [],
}


def bfs(graph: dict[str, list[str]], start: str, goal: str) -> list[str] | None:
    queue = deque([[start]])
    visited = {start}
    while queue:
        path = queue.popleft()
        node = path[-1]
        if node == goal:
            return path
        for neighbor in graph[node]:
            if neighbor not in visited:
                visited.add(neighbor)
                queue.append(path + [neighbor])
    return None


print(bfs(graph, "A", "F"))  # ['A', 'B', 'D', 'F']
print(bfs(graph, "F", "A"))  # None
''',
   "Die Breitensuche besucht erst alle Nachbarn, dann deren Nachbarn und so weiter; die `deque` liefert dabei immer "
   "den ältesten Pfad zuerst. Deshalb ist der erste gefundene Pfad einer mit den wenigsten Kanten, und `visited` "
   "verhindert Endlosschleifen.",
   "Breadth-first search visits all neighbors first, then their neighbors and so on; the `deque` always hands out the "
   "oldest path first. That's why the first path found has the fewest edges, and `visited` prevents infinite loops.")

_t("dfs",
   ["Wie implementiere ich eine Tiefensuche (DFS) in Python?",
    "tiefensuche rekursiv python",
    "alle erreichbaren knoten eines graphen finden",
    "dfs mit stack python"],
   ["How do I implement depth-first search (DFS) in Python?",
    "depth first search recursive python",
    "find all reachable nodes of a graph",
    "dfs with a stack python"],
   r'''
graph = {
    "A": ["B", "C"],
    "B": ["D", "E"],
    "C": ["F"],
    "D": [],
    "E": ["F"],
    "F": [],
}


def dfs(graph: dict[str, list[str]], node: str, visited: list[str] | None = None) -> list[str]:
    if visited is None:
        visited = []
    visited.append(node)
    for neighbor in graph[node]:
        if neighbor not in visited:
            dfs(graph, neighbor, visited)
    return visited


def dfs_iterative(graph: dict[str, list[str]], start: str) -> list[str]:
    visited, stack = [], [start]
    while stack:
        node = stack.pop()
        if node not in visited:
            visited.append(node)
            stack.extend(reversed(graph[node]))
    return visited


print(dfs(graph, "A"))  # ['A', 'B', 'D', 'E', 'F', 'C']
print(dfs_iterative(graph, "A"))  # ['A', 'B', 'D', 'E', 'F', 'C']
''',
   "Die Tiefensuche geht einen Weg so weit wie möglich, bevor sie zurückgeht und den nächsten Nachbarn probiert. Die "
   "iterative Variante ersetzt die Rekursion durch einen Stack und stößt so nicht an das Rekursionslimit.",
   "Depth-first search follows a path as far as possible before backtracking to try the next neighbor. The iterative "
   "version replaces the recursion with a stack and so never hits the recursion limit.")

_t("dijkstra",
   ["Wie finde ich den kürzesten Weg in einem gewichteten Graphen?",
    "dijkstra algorithmus python",
    "kürzeste entfernung zwischen städten berechnen",
    "dijkstra mit heapq"],
   ["How do I find the shortest path in a weighted graph?",
    "dijkstra algorithm python",
    "compute the shortest distance between cities",
    "dijkstra with heapq"],
   r'''
import heapq

Graph = dict[str, dict[str, int]]

graph: Graph = {
    "A": {"B": 4, "C": 1},
    "B": {"D": 1},
    "C": {"B": 2, "D": 5},
    "D": {},
    "E": {"A": 3},
}


def dijkstra(graph: Graph, start: str) -> tuple[dict[str, int], dict[str, str]]:
    distances = {start: 0}
    previous: dict[str, str] = {}
    queue = [(0, start)]
    while queue:
        dist, node = heapq.heappop(queue)
        if dist > distances[node]:
            continue
        for neighbor, weight in graph[node].items():
            new_dist = dist + weight
            if new_dist < distances.get(neighbor, float("inf")):
                distances[neighbor] = new_dist
                previous[neighbor] = node
                heapq.heappush(queue, (new_dist, neighbor))
    return distances, previous


def shortest_path(previous: dict[str, str], start: str, goal: str) -> list[str] | None:
    if goal != start and goal not in previous:
        return None
    path = [goal]
    while path[-1] != start:
        path.append(previous[path[-1]])
    return path[::-1]


distances, previous = dijkstra(graph, "A")
print(distances)  # {'A': 0, 'B': 3, 'C': 1, 'D': 4}
print(shortest_path(previous, "A", "D"))  # ['A', 'C', 'B', 'D']
print(shortest_path(previous, "A", "E"))  # None
''',
   "Dijkstra nimmt immer den Knoten mit der bisher kleinsten Entfernung aus dem Heap und verbessert von dort die "
   "Entfernungen der Nachbarn; `previous` merkt sich dabei den Vorgänger auf dem besten Weg. `shortest_path()` "
   "liest diese Vorgänger vom Ziel rückwärts bis zum Start, und das Ganze funktioniert nur mit nicht negativen "
   "Gewichten.",
   "Dijkstra always takes the node with the smallest known distance from the heap and improves its neighbors' "
   "distances from there, while `previous` records the predecessor on the best path. `shortest_path()` follows "
   "these predecessors backwards from the goal to the start, and it all only works with non-negative weights.")

_t("balanced_brackets",
   ["Wie prüfe ich, ob Klammern in einem String richtig geschlossen sind?",
    "klammern prüfen mit stack python",
    "balanced parentheses python",
    "sind alle klammern korrekt verschachtelt"],
   ["How do I check if the brackets in a string are properly closed?",
    "check brackets with a stack python",
    "balanced parentheses in python",
    "are all brackets correctly nested"],
   r'''
PAIRS = {")": "(", "]": "[", "}": "{"}


def is_balanced(text: str) -> bool:
    stack = []
    for char in text:
        if char in "([{":
            stack.append(char)
        elif char in PAIRS:
            if not stack or stack.pop() != PAIRS[char]:
                return False
    return not stack


print(is_balanced("{[()()]}"))  # True
print(is_balanced("([)]"))  # False
print(is_balanced("(("))  # False
''',
   "Jede öffnende Klammer kommt auf den Stack, jede schließende muss zur obersten passen. Bleibt am Ende etwas auf dem "
   "Stack, fehlt eine schließende Klammer.",
   "Every opening bracket goes onto the stack, and every closing one must match the top one. If anything is left on "
   "the stack at the end, a closing bracket is missing.")

_t("two_sum",
   ["Wie finde ich zwei Zahlen in einer Liste, die zusammen einen Zielwert ergeben?",
    "two sum python",
    "paar mit bestimmter summe finden",
    "zwei zahlen deren summe gleich ziel ist"],
   ["How do I find two numbers in a list that add up to a target?",
    "two sum in python",
    "find a pair with a given sum",
    "two numbers whose sum equals the target"],
   r'''
def two_sum(numbers: list[int], target: int) -> tuple[int, int] | None:
    seen: dict[int, int] = {}
    for i, n in enumerate(numbers):
        if target - n in seen:
            return seen[target - n], i
        seen[n] = i
    return None


print(two_sum([2, 7, 11, 15], 9))  # (0, 1)
print(two_sum([3, 2, 4], 6))  # (1, 2)
print(two_sum([1, 2], 7))  # None
''',
   "Das Dictionary merkt sich jede bisher gesehene Zahl mit ihrem Index, so ist die passende Ergänzung `target - n` "
   "in einem Schritt gefunden. Damit reicht ein Durchlauf in O(n) statt zwei verschachtelter Schleifen.",
   "The dictionary remembers every number seen so far with its index, so the matching complement `target - n` is found "
   "in one step. That needs a single pass in O(n) instead of two nested loops.")

_t("max_subarray",
   ["Wie finde ich die größte Summe eines zusammenhängenden Teilstücks einer Liste?",
    "maximale teilsumme python",
    "kadane algorithmus",
    "größte teilsumme finden"],
   ["How do I find the largest sum of a contiguous part of a list?",
    "maximum subarray python",
    "kadane's algorithm",
    "find the largest subarray sum"],
   r'''
def max_subarray(numbers: list[int]) -> int:
    best = current = numbers[0]
    for n in numbers[1:]:
        current = max(n, current + n)
        best = max(best, current)
    return best


print(max_subarray([-2, 1, -3, 4, -1, 2, 1, -5, 4]))  # 6
print(max_subarray([-3, -1, -2]))  # -1
''',
   "Der Kadane-Algorithmus entscheidet an jeder Stelle, ob sich das Weiterführen der bisherigen Summe lohnt oder ein "
   "Neustart besser ist. So findet er die beste Teilsumme in einem Durchlauf, hier `[4, -1, 2, 1]` mit 6.",
   "Kadane's algorithm decides at every position whether extending the current sum pays off or starting over is "
   "better. That way it finds the best sum in a single pass, here `[4, -1, 2, 1]` with 6.")

_t("caesar_cipher",
   ["Wie programmiere ich eine Caesar-Verschlüsselung?",
    "caesar chiffre python",
    "buchstaben um drei stellen verschieben",
    "text ver und entschlüsseln python einfach"],
   ["How do I program a Caesar cipher?",
    "caesar cipher in python",
    "shift letters by three positions",
    "encrypt and decrypt text python simple"],
   r'''
import string


def caesar(text: str, shift: int) -> str:
    lower = string.ascii_lowercase
    upper = string.ascii_uppercase
    k = shift % 26
    table = str.maketrans(lower + upper, lower[k:] + lower[:k] + upper[k:] + upper[:k])
    return text.translate(table)


secret = caesar("«Hallo Welt!§Hello World!»", 3)
print(secret)  # «Kdoor Zhow!§Khoor Zruog!»
print(caesar(secret, -3))  # «Hallo Welt!§Hello World!»
''',
   "Die Übersetzungstabelle ordnet jedem Buchstaben den um `shift` verschobenen zu, Satzzeichen und Leerzeichen "
   "bleiben unverändert. Zum Entschlüsseln verschiebst du um denselben Wert zurück; sicher ist das Verfahren "
   "natürlich nicht.",
   "The translation table maps each letter to the one shifted by `shift`, while punctuation and spaces stay "
   "unchanged. To decrypt, shift back by the same amount; the method is of course not secure.")

_t("roman_numerals",
   ["Wie wandle ich eine Zahl in römische Ziffern um?",
    "römische zahlen python",
    "römische ziffern in dezimalzahl umrechnen",
    "integer to roman python"],
   ["How do I convert a number to Roman numerals?",
    "roman numerals python",
    "convert roman numerals to a decimal number",
    "integer to roman in python"],
   r'''
SYMBOLS = [(1000, "M"), (900, "CM"), (500, "D"), (400, "CD"), (100, "C"), (90, "XC"),
           (50, "L"), (40, "XL"), (10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I")]


def to_roman(n: int) -> str:
    result = []
    for value, symbol in SYMBOLS:
        count, n = divmod(n, value)
        result.append(symbol * count)
    return "".join(result)


def from_roman(text: str) -> int:
    values = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100, "D": 500, "M": 1000}
    total = 0
    for current, following in zip(text, text[1:] + " "):
        value = values[current]
        total += -value if values.get(following, 0) > value else value
    return total


print(to_roman(1994))  # MCMXCIV
print(from_roman("MCMXCIV"))  # 1994
print(all(from_roman(to_roman(n)) == n for n in range(1, 4000)))  # True
''',
   "`to_roman()` zieht von groß nach klein so oft wie möglich jeden Wert ab, die Paare wie 900 = CM decken die "
   "Subtraktionsregel ab. `from_roman()` zieht einen Wert ab, wenn rechts daneben ein größerer steht, wie bei IV.",
   "`to_roman()` subtracts each value as often as possible from largest to smallest, and pairs like 900 = CM cover "
   "the subtraction rule. `from_roman()` subtracts a value when a larger one follows it, as in IV.")

_t("leap_year",
   ["Wie prüfe ich, ob ein Jahr ein Schaltjahr ist?",
    "schaltjahr berechnen python",
    "ist 2100 ein schaltjahr",
    "schaltjahr regel in code"],
   ["How do I check whether a year is a leap year?",
    "calculate leap year python",
    "is 2100 a leap year",
    "leap year rule in code"],
   r'''
import calendar


def is_leap_year(year: int) -> bool:
    return year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)


print([y for y in (1900, 2000, 2023, 2024, 2100) if is_leap_year(y)])  # [2000, 2024]
print(calendar.isleap(2024))  # True
''',
   "Ein Schaltjahr ist durch 4 teilbar, außer es ist auch durch 100 teilbar; durch 400 teilbare Jahre sind trotzdem "
   "Schaltjahre. Deshalb war 2000 eines, 2100 wird keines sein, und `calendar.isleap()` prüft genau diese Regel.",
   "A leap year is divisible by 4, unless it is also divisible by 100; years divisible by 400 are leap years anyway. "
   "So 2000 was one, 2100 won't be, and `calendar.isleap()` checks exactly this rule.")

_t("collatz",
   ["Wie berechne ich die Collatz-Folge einer Zahl?",
    "collatz folge python",
    "3n+1 folge programmieren",
    "wie viele schritte bis zur 1 collatz"],
   ["How do I compute the Collatz sequence of a number?",
    "collatz problem python",
    "program the 3n+1 sequence",
    "how many steps until 1 collatz"],
   r'''
def collatz(n: int) -> list[int]:
    if n < 1:
        raise ValueError("«n muss positiv sein§n must be positive»")
    sequence = [n]
    while n != 1:
        n = n // 2 if n % 2 == 0 else 3 * n + 1
        sequence.append(n)
    return sequence


print(collatz(6))  # [6, 3, 10, 5, 16, 8, 4, 2, 1]
print(len(collatz(27)) - 1)  # 111
''',
   "Gerade Zahlen werden halbiert, ungerade zu `3n + 1`, bis die Folge bei 1 ankommt; für 0 oder negative Zahlen "
   "würde die Schleife nie enden, deshalb die Prüfung am Anfang. Die Anzahl der Schritte ist die Länge der Liste "
   "minus eins, für 27 sind es 111.",
   "Even numbers are halved and odd ones become `3n + 1` until the sequence reaches 1; for 0 or negative numbers "
   "the loop would never end, hence the check at the start. The number of steps is the length of the list minus "
   "one, which is 111 for 27.")

_t("hanoi",
   ["Wie löse ich die Türme von Hanoi rekursiv?",
    "türme von hanoi python",
    "rekursion beispiel hanoi",
    "tower of hanoi rekursiv"],
   ["How do I solve the Towers of Hanoi recursively?",
    "towers of hanoi python",
    "recursion example hanoi",
    "tower of hanoi recursive"],
   r'''
def hanoi(n: int, source: str, target: str, helper: str, moves: list[tuple[str, str]]) -> None:
    if n == 0:
        return
    hanoi(n - 1, source, helper, target, moves)
    moves.append((source, target))
    hanoi(n - 1, helper, target, source, moves)


moves: list[tuple[str, str]] = []
hanoi(3, "A", "C", "B", moves)
print(len(moves))  # 7
print(moves[:3])  # [('A', 'C'), ('A', 'B'), ('C', 'B')]
''',
   "Um n Scheiben zu bewegen, verschiebt die Funktion erst n-1 Scheiben auf den Hilfsstab, dann die größte aufs Ziel "
   "und zuletzt die n-1 Scheiben darauf. Das ergibt 2ⁿ - 1 Züge, bei drei Scheiben also sieben.",
   "To move n disks, the function first moves n-1 disks to the helper peg, then the largest one to the target and "
   "finally the n-1 disks on top of it. That takes 2ⁿ - 1 moves, so seven for three disks.")

_t("run_length",
   ["Wie komprimiere ich einen String mit Lauflängenkodierung?",
    "aaabb zu a3b2 python",
    "run length encoding python",
    "gleiche aufeinanderfolgende zeichen zählen"],
   ["How do I compress a string with run-length encoding?",
    "aaabb to a3b2 python",
    "run length encoding in python",
    "count consecutive identical characters"],
   r'''
from itertools import groupby


def encode(text: str) -> str:
    return "".join(f"{char}{len(list(group))}" for char, group in groupby(text))


print(encode("aaabccdddd"))  # a3b1c2d4
print(repr(encode("")))  # ''
''',
   "`groupby()` fasst aufeinanderfolgende gleiche Zeichen zu Gruppen zusammen, und für jede Gruppe kommen Zeichen und "
   "Länge in den Ergebnis-String. Ein leerer Text ergibt einen leeren String.",
   "`groupby()` combines consecutive identical characters into groups, and for each group the character and its "
   "length go into the result. An empty text gives an empty string.")

_t("matrix_multiply",
   ["Wie multipliziere ich zwei Matrizen ohne numpy?",
    "matrixmultiplikation python",
    "matrizen multiplizieren mit listen",
    "zwei 2x2 matrizen multiplizieren"],
   ["How do I multiply two matrices without numpy?",
    "matrix multiplication python",
    "multiply matrices with lists",
    "multiply two 2x2 matrices"],
   r'''
def matmul(a: list[list[float]], b: list[list[float]]) -> list[list[float]]:
    if len(a[0]) != len(b):
        raise ValueError("«Spaltenzahl von a muss Zeilenzahl von b sein§columns of a must equal rows of b»")
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


print(matmul([[1, 2], [3, 4]], [[5, 6], [7, 8]]))  # [[19, 22], [43, 50]]
print(matmul([[1, 2, 3]], [[1], [1], [1]]))  # [[6]]
''',
   "Jedes Ergebnisfeld ist die Summe der Produkte aus einer Zeile von `a` und einer Spalte von `b`; `zip(*b)` liefert "
   "die Spalten. Für große Matrizen ist `numpy` mit `a @ b` um Größenordnungen schneller.",
   "Each result cell is the sum of products of a row of `a` and a column of `b`, and `zip(*b)` provides the columns. "
   "For large matrices, `numpy` with `a @ b` is orders of magnitude faster.")

_t("decimal_to_binary",
   ["Wie wandle ich eine Dezimalzahl von Hand in eine Binärzahl um?",
    "dezimal in binär ohne bin()",
    "zahlensystem umrechnen algorithmus",
    "binärdarstellung selbst berechnen"],
   ["How do I convert a decimal number to binary by hand?",
    "decimal to binary without bin()",
    "number base conversion algorithm",
    "compute the binary representation myself"],
   r'''
def to_base(n: int, base: int = 2) -> str:
    digits = "0123456789ABCDEF"
    if n == 0:
        return "0"
    if n < 0:
        return "-" + to_base(-n, base)
    result = []
    while n > 0:
        n, remainder = divmod(n, base)
        result.append(digits[remainder])
    return "".join(reversed(result))


print(to_base(13))  # 1101
print(to_base(255, 16))  # FF
print(to_base(13) == bin(13)[2:])  # True
print(to_base(-6))  # -110
''',
   "Die Funktion teilt immer wieder durch die Basis, und die Reste ergeben die Ziffern von hinten nach vorne. Deshalb "
   "wird die Liste am Ende umgedreht; negative Zahlen bekommen ein Minus vor den Betrag, und mit `base=16` entsteht "
   "die Hexadezimaldarstellung.",
   "The function keeps dividing by the base, and the remainders are the digits from back to front. That's why the "
   "list is reversed at the end; negative numbers get a minus sign in front of their absolute value, and with "
   "`base=16` you get the hexadecimal representation.")

_t("recursion_sum",
   ["Wie funktioniert Rekursion in Python?",
    "rekursive funktion beispiel",
    "summe einer liste rekursiv berechnen",
    "Was ist ein Basisfall bei Rekursion?"],
   ["How does recursion work in Python?",
    "recursive function example",
    "compute the sum of a list recursively",
    "What is a base case in recursion?"],
   r'''
def recursive_sum(numbers: list[int]) -> int:
    if not numbers:
        return 0
    return numbers[0] + recursive_sum(numbers[1:])


def count_down(n: int) -> None:
    if n == 0:
        print("«Los!§Go!»")
        return
    print(n)
    count_down(n - 1)


print(recursive_sum([1, 2, 3, 4]))  # 10
count_down(2)
# «Ausgabe§Output»:
# 10
# 2
# 1
# «Los!§Go!»
''',
   "Eine rekursive Funktion ruft sich selbst mit einem kleineren Problem auf, bis sie den Basisfall erreicht, hier die "
   "leere Liste oder die 0. Fehlt der Basisfall, endet die Rekursion nie und Python bricht mit `RecursionError` ab.",
   "A recursive function calls itself with a smaller problem until it reaches the base case, here the empty list or "
   "0. Without a base case the recursion never ends and Python stops with a `RecursionError`.")

_t("power_set",
   ["Wie erzeuge ich alle Teilmengen einer Liste?",
    "potenzmenge python",
    "alle teilmengen rekursiv",
    "alle kombinationen jeder länge"],
   ["How do I generate all subsets of a list?",
    "power set python",
    "all subsets recursively",
    "all combinations of every length"],
   r'''
from itertools import chain, combinations


def power_set(items: list) -> list[tuple]:
    return list(chain.from_iterable(combinations(items, r) for r in range(len(items) + 1)))


print(power_set([1, 2, 3]))  # [(), (1,), (2,), (3,), (1, 2), (1, 3), (2, 3), (1, 2, 3)]
print(len(power_set(list(range(10)))))  # 1024
''',
   "Die Potenzmenge besteht aus allen Kombinationen jeder Länge von 0 bis n, `chain.from_iterable()` hängt sie "
   "hintereinander. Eine Menge mit n Elementen hat 2ⁿ Teilmengen, die Zahl wächst also sehr schnell.",
   "The power set consists of all combinations of every length from 0 to n, and `chain.from_iterable()` strings them "
   "together. A set with n elements has 2ⁿ subsets, so the number grows very quickly.")


# ============================================================================ Tests
_kat("tests")

_t("unittest_basic",
   ["Wie schreibe ich Tests mit unittest?",
    "unittest beispiel python",
    "Wie teste ich eine Funktion in Python?",
    "testcase klasse python"],
   ["How do I write tests with unittest?",
    "unittest example python",
    "How do I test a function in Python?",
    "testcase class python"],
   r'''
import unittest


def word_count(text: str) -> int:
    return len(text.split())


class WordCountTest(unittest.TestCase):
    def test_simple_sentence(self) -> None:
        self.assertEqual(word_count("«Das ist ein Test§This is a test»"), 4)

    def test_empty_string(self) -> None:
        self.assertEqual(word_count(""), 0)

    def test_extra_spaces(self) -> None:
        self.assertEqual(word_count("  «viel   Platz§lots   of space»  "), «2§3»)


if __name__ == "__main__":
    unittest.main()
''',
   "Jede Methode, deren Name mit `test` beginnt, ist ein eigener Test, und `assertEqual()` vergleicht Ergebnis und "
   "Erwartung. `python3 -m unittest` findet Testdateien auch automatisch, wenn ihr Name mit `test` beginnt.",
   "Every method whose name starts with `test` is a separate test, and `assertEqual()` compares the result with the "
   "expectation. `python3 -m unittest` also discovers test files automatically if their names start with `test`.",
   stderr="OK")

_t("pytest_basic",
   ["Wie schreibe ich Tests mit pytest?",
    "pytest beispiel",
    "pytest für eine eigene funktion",
    "Wie teste ich meine Funktionen mit pytest?"],
   ["How do I write tests with pytest?",
    "pytest example",
    "pytest for my own function",
    "How do I test my functions with pytest?"],
   [py(r'''
def add(a: float, b: float) -> float:
    return a + b


def divide(a: float, b: float) -> float:
    if b == 0:
        raise ValueError("«Division durch null§division by zero»")
    return a / b
''', name="«rechner.py§calculator.py»"),
    py(r'''
import pytest

from «rechner§calculator» import add, divide


def test_add() -> None:
    assert add(2, 3) == 5


def test_divide() -> None:
    assert divide(9, 3) == 3


def test_divide_by_zero() -> None:
    with pytest.raises(ValueError):
        divide(1, 0)
''', name="«test_rechner.py§test_calculator.py»", mode="pytest")],
   "pytest findet Dateien und Funktionen, die mit `test_` beginnen, und prüft mit einfachen `assert`-Anweisungen; "
   "`pytest.raises` erwartet eine Ausnahme. Installiert wird es am besten in der virtuellen Umgebung des "
   "Projekts mit `python3 -m pip install pytest`, gestartet mit `python3 -m pytest` im Projektordner.",
   "pytest discovers files and functions starting with `test_` and checks with plain `assert` statements; "
   "`pytest.raises` expects an exception. Install it, ideally in the project's virtual environment, with "
   "`python3 -m pip install pytest` and run it with `python3 -m pytest` in the project folder.")

_t("pytest_parametrize",
   ["Wie teste ich eine Funktion mit vielen Eingaben in pytest?",
    "pytest parametrize beispiel",
    "mehrere testfälle ohne copy paste",
    "parametrisierte tests python"],
   ["How do I test a function with many inputs in pytest?",
    "pytest parametrize example",
    "several test cases without copy and paste",
    "parametrized tests python"],
   py(r'''
import pytest


def is_palindrome(text: str) -> bool:
    cleaned = "".join(c.lower() for c in text if c.isalnum())
    return cleaned == cleaned[::-1]


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("anna", True),
        ("«Reittier§Racecar»", True),
        ("python", False),
        ("", True),
    ],
)
def test_is_palindrome(text: str, expected: bool) -> None:
    assert is_palindrome(text) == expected
''', name="test_palindrome.py", mode="pytest"),
   "`@pytest.mark.parametrize` führt denselben Test für jede Zeile der Liste einmal aus, und pytest meldet jeden Fall "
   "einzeln. Neue Fälle fügst du einfach als weiteres Tupel hinzu.",
   "`@pytest.mark.parametrize` runs the same test once for every row of the list, and pytest reports each case "
   "separately. To add a case, you just add another tuple.")

_t("pytest_tmp_path",
   ["Wie teste ich Code, der Dateien schreibt?",
    "tmp_path fixture in pytest",
    "temporäre dateien in tests",
    "pytest fixture beispiel"],
   ["How do I test code that writes files?",
    "pytest tmp_path fixture",
    "temporary files in tests",
    "pytest fixture example"],
   py(r'''
from pathlib import Path

import pytest


def save_lines(path: Path, lines: list[str]) -> None:
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


@pytest.fixture
def sample() -> list[str]:
    return ["«eins§one»", "«zwei§two»"]


def test_save_lines(tmp_path: Path, sample: list[str]) -> None:
    target = tmp_path / "out.txt"
    save_lines(target, sample)
    assert target.read_text(encoding="utf-8").splitlines() == sample
''', name="test_files.py", mode="pytest"),
   "`tmp_path` ist eine eingebaute Fixture, die jedem Test einen frischen, leeren Ordner gibt, so bleibt dein Projekt "
   "sauber. Eigene Fixtures wie `sample` stellst du mit `@pytest.fixture` bereit, und pytest übergibt sie anhand des "
   "Parameternamens.",
   "`tmp_path` is a built-in fixture that gives each test a fresh, empty folder, so your project stays clean. You "
   "provide your own fixtures like `sample` with `@pytest.fixture`, and pytest passes them in by parameter name.")

_t("unittest_mock",
   ["Wie ersetze ich in einem Test eine Funktion durch eine Attrappe?",
    "unittest mock patch beispiel",
    "zufall im test kontrollieren",
    "mocks in python tests"],
   ["How do I replace a function with a fake in a test?",
    "unittest mock patch example",
    "control randomness in a test",
    "mocking in python tests"],
   r'''
import random
import unittest
from unittest.mock import patch


def roll_dice() -> str:
    value = random.randint(1, 6)
    return "«Sechs!§Six!»" if value == 6 else str(value)


class RollDiceTest(unittest.TestCase):
    @patch("random.randint", return_value=6)
    def test_six(self, mock_randint) -> None:
        self.assertEqual(roll_dice(), "«Sechs!§Six!»")
        mock_randint.assert_called_once_with(1, 6)

    @patch("random.randint", return_value=3)
    def test_other(self, _mock_randint) -> None:
        self.assertEqual(roll_dice(), "3")


if __name__ == "__main__":
    unittest.main()
''',
   "`@patch(\"random.randint\", return_value=6)` ersetzt die Funktion nur während des Tests durch ein Mock-Objekt, "
   "das immer 6 liefert. Mit `assert_called_once_with()` prüfst du zusätzlich, wie die Funktion aufgerufen wurde.",
   "`@patch(\"random.randint\", return_value=6)` replaces the function with a mock object that always returns 6, but "
   "only during the test. `assert_called_once_with()` additionally checks how the function was called.",
   stderr="OK")

_t("doctest_basic",
   ["Was sind Doctests in Python?",
    "doctest beispiel",
    "beispiele im docstring automatisch testen",
    "tests direkt in der dokumentation"],
   ["What are doctests in Python?",
    "doctest example",
    "test examples in the docstring automatically",
    "tests directly in the documentation"],
   r'''
def celsius_to_fahrenheit(celsius: float) -> float:
    """«Rechnet Grad Celsius in Fahrenheit um.§Convert degrees Celsius to Fahrenheit.»

    >>> celsius_to_fahrenheit(0)
    32.0
    >>> celsius_to_fahrenheit(100)
    212.0
    """
    return celsius * 9 / 5 + 32


if __name__ == "__main__":
    import doctest

    doctest.testmod()
''',
   "Zeilen mit `>>>` im Docstring sind Beispiele, und darunter steht die erwartete Ausgabe. `doctest.testmod()` führt "
   "sie aus und meldet nur Abweichungen; mit `python3 -m doctest -v datei.py` siehst du jedes Beispiel.",
   "Lines starting with `>>>` in the docstring are examples, and the expected output goes below them. "
   "`doctest.testmod()` runs them and only reports mismatches; `python3 -m doctest -v file.py` shows every example.")


# ============================================================================ Netzwerk und Datenbanken
_kat("netz_db")

_t("urllib_json",
   ["Wie lade ich JSON-Daten von einer URL ohne externe Pakete?",
    "http get request python ohne requests",
    "urllib json beispiel",
    "api abfragen mit python standardbibliothek"],
   ["How do I fetch JSON data from a URL without external packages?",
    "http get request python without requests",
    "urllib json example",
    "query an api with the python standard library"],
   r'''
import json
import urllib.request

URL = "https://jsonplaceholder.typicode.com/todos/1"

request = urllib.request.Request(URL, headers={"Accept": "application/json"})
with urllib.request.urlopen(request, timeout=10) as response:
    data = json.load(response)

print(data["title"])
print(data["completed"])
''',
   "`urlopen()` schickt die Anfrage und liefert ein Antwortobjekt, das `json.load()` direkt lesen kann; `with` "
   "schließt die Verbindung wieder. Gib immer ein `timeout` an, sonst kann das Programm bei einem hängenden Server "
   "ewig warten.",
   "`urlopen()` sends the request and returns a response object that `json.load()` can read directly, and `with` "
   "closes the connection again. Always set a `timeout`, otherwise the program can wait forever on a hanging server.",
   mock="http", data='{"userId": 1, "id": 1, "title": "delectus aut autem", "completed": false}',
   output="delectus aut autem\nFalse",
   follow=[fu("Und wie fange ich Fehler wie 404 oder fehlendes Internet ab?",
              "And how do I handle errors like 404 or no internet connection?",
              r'''
import json
import urllib.error
import urllib.request


def fetch_json(url: str) -> dict | None:
    try:
        with urllib.request.urlopen(url, timeout=10) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        print(f"«HTTP-Fehler§HTTP error» {error.code}")
    except urllib.error.URLError as error:
        print(f"«Keine Verbindung§No connection»: {error.reason}")
    return None


print(fetch_json("https://jsonplaceholder.typicode.com/users/1"))
''',
              "`HTTPError` steht für eine Antwort mit Fehlercode wie 404 und muss vor `URLError` stehen, weil "
              "`HTTPError` davon erbt. `URLError` deckt Probleme wie fehlendes Netz oder einen unbekannten Hostnamen ab.",
              "`HTTPError` means a response with an error code such as 404 and must come before `URLError` because "
              "it inherits from it. `URLError` covers problems like no network or an unknown host name.",
              mock="http", data='{"id": 1, "name": "Test User"}', output="{'id': 1, 'name': 'Test User'}")])

_t("urllib_post",
   ["Wie schicke ich einen POST-Request mit JSON in Python?",
    "post request mit urllib",
    "json an eine api senden ohne requests",
    "daten per http post übertragen python"],
   ["How do I send a POST request with JSON in Python?",
    "post request urllib",
    "send json to an api without requests",
    "send data via http post python"],
   r'''
import json
import urllib.request

payload = {"title": "«Einkaufen§Groceries»", "completed": False}
request = urllib.request.Request(
    "https://jsonplaceholder.typicode.com/todos",
    data=json.dumps(payload).encode("utf-8"),
    headers={"Content-Type": "application/json"},
    method="POST",
)

with urllib.request.urlopen(request, timeout=10) as response:
    print(response.status)
    print(json.load(response)["id"])
''',
   "Die Daten werden mit `json.dumps()` zu Text und mit `encode()` zu Bytes, denn `data=` erwartet Bytes. Der Header "
   "`Content-Type` sagt dem Server, dass JSON kommt, und `method=\"POST\"` legt die Methode fest.",
   "The data becomes text with `json.dumps()` and bytes with `encode()`, because `data=` expects bytes. The "
   "`Content-Type` header tells the server that JSON is coming, and `method=\"POST\"` sets the method.",
   mock="http", data='{"title": "x", "completed": false, "id": 201}', output="200\n201")

_t("sqlite_basic",
   ["Wie benutze ich SQLite in Python?",
    "sqlite3 tabelle erstellen und daten einfügen",
    "datenbank abfrage mit parametern python",
    "sqlite3 beispiel select insert"],
   ["How do I use SQLite in Python?",
    "sqlite3 create a table and insert data",
    "database query with parameters python",
    "sqlite3 example select insert"],
   r'''
import sqlite3

conn = sqlite3.connect("«kontakte.db§contacts.db»")
with conn:
    conn.execute("""
        CREATE TABLE IF NOT EXISTS people (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            age INTEGER
        )
    """)
    conn.execute("INSERT INTO people (name, age) VALUES (?, ?)", ("Anna", 31))
    conn.executemany("INSERT INTO people (name, age) VALUES (?, ?)", [("Ben", 25), ("Lena", 28)])

rows = conn.execute("SELECT name, age FROM people WHERE age > ? ORDER BY age", (26,)).fetchall()
print(rows)  # [('Lena', 28), ('Anna', 31)]
conn.close()
''',
   "Die Fragezeichen sind Platzhalter, und die Werte kommen getrennt als Tupel, das schützt vor SQL-Injection. "
   "`with conn:` bestätigt die Änderungen am Ende mit `commit()` oder macht sie bei einem Fehler rückgängig, schließt "
   "die Verbindung aber nicht, deshalb folgt zum Schluss `conn.close()`.",
   "The question marks are placeholders and the values come separately as a tuple, which protects against SQL "
   "injection. `with conn:` commits the changes at the end or rolls them back on an error, but it doesn't close the "
   "connection, which is why `conn.close()` comes last.",
   follow=[fu("Warum kann ich die Werte nicht einfach mit einem f-String einsetzen?",
              "Why can't I just insert the values with an f-string?",
              r'''
import sqlite3

conn = sqlite3.connect(":memory:")
conn.execute("CREATE TABLE users (name TEXT)")
conn.executemany("INSERT INTO users VALUES (?)", [("anna",), ("ben",)])

user_input = "x' OR '1'='1"
unsafe = conn.execute(f"SELECT name FROM users WHERE name = '{user_input}'").fetchall()
safe = conn.execute("SELECT name FROM users WHERE name = ?", (user_input,)).fetchall()
print(unsafe)  # [('anna',), ('ben',)]
print(safe)  # []
conn.close()
''',
              "Mit dem f-String wird die Eingabe Teil des SQL-Befehls, und `' OR '1'='1` macht die Bedingung immer "
              "wahr, sodass alle Nutzer herauskommen. Mit `?` bleibt die Eingabe ein reiner Wert, der nur mit "
              "Namen verglichen wird.",
              "With the f-string the input becomes part of the SQL statement, and `' OR '1'='1` makes the condition "
              "always true, so every user comes back. With `?` the input stays a plain value that is only compared "
              "with names.")])

_t("sqlite_row_factory",
   ["Wie bekomme ich SQLite-Ergebnisse als Dictionary statt als Tupel?",
    "sqlite3 row_factory",
    "spaltennamen in sqlite ergebnissen",
    "sqlite3.Row beispiel"],
   ["How do I get SQLite results as dictionaries instead of tuples?",
    "sqlite3 row_factory in python",
    "column names in sqlite results",
    "sqlite3.Row example"],
   r'''
import sqlite3

conn = sqlite3.connect(":memory:")
conn.row_factory = sqlite3.Row
conn.execute("CREATE TABLE products (name TEXT, price REAL)")
conn.executemany("INSERT INTO products VALUES (?, ?)", [("«Stift§pen»", 1.2), ("«Heft§notebook»", 2.5)])

for row in conn.execute("SELECT name, price FROM products ORDER BY price DESC"):
    print(row["name"], row["price"])
print(dict(conn.execute("SELECT * FROM products").fetchone()))  # «{'name': 'Stift', 'price': 1.2}§{'name': 'pen', 'price': 1.2}»
conn.close()
''',
   "Mit `row_factory = sqlite3.Row` lässt sich jede Zeile per Spaltenname ansprechen, und `dict(row)` macht daraus "
   "ein normales Dictionary. `:memory:` legt eine Datenbank nur im Arbeitsspeicher an, praktisch für Tests.",
   "With `row_factory = sqlite3.Row`, every row can be accessed by column name, and `dict(row)` turns it into a "
   "normal dictionary. `:memory:` creates a database in memory only, which is handy for tests.")

_t("sqlite_update_delete",
   ["Wie ändere oder lösche ich Datensätze in SQLite?",
    "update und delete in sqlite",
    "wie viele zeilen wurden geändert sqlite",
    "datensatz aktualisieren python datenbank"],
   ["How do I update or delete records in SQLite?",
    "sqlite update delete python",
    "how many rows were changed sqlite",
    "update a record python database"],
   r'''
import sqlite3

conn = sqlite3.connect(":memory:")
conn.execute("CREATE TABLE tasks (id INTEGER PRIMARY KEY, title TEXT, done INTEGER DEFAULT 0)")
conn.executemany("INSERT INTO tasks (title) VALUES (?)", [("a",), ("b",), ("c",)])

with conn:
    updated = conn.execute("UPDATE tasks SET done = 1 WHERE title IN (?, ?)", ("a", "b")).rowcount
    deleted = conn.execute("DELETE FROM tasks WHERE done = ?", (1,)).rowcount

print(updated, deleted)  # 2 2
print(conn.execute("SELECT title FROM tasks").fetchall())  # [('c',)]
conn.close()
''',
   "`UPDATE` und `DELETE` laufen wie jede Abfrage über `execute()` mit Platzhaltern, `rowcount` verrät, wie viele "
   "Zeilen betroffen waren. Der `with conn:`-Block bestätigt beide Änderungen gemeinsam als eine Transaktion.",
   "`UPDATE` and `DELETE` go through `execute()` with placeholders like any other query, and `rowcount` tells you how "
   "many rows were affected. The `with conn:` block commits both changes together as one transaction.")


# ============================================================================ Prozesse und Nebenläufigkeit
_kat("nebenlaeufigkeit")

_t("subprocess_run",
   ["Wie führe ich einen Shell-Befehl aus Python aus?",
    "subprocess run beispiel",
    "ausgabe eines befehls in python einlesen",
    "externes programm starten python"],
   ["How do I run a shell command from Python?",
    "subprocess run example",
    "capture a command's output in python",
    "start an external program python"],
   r'''
import subprocess
import sys

result = subprocess.run(
    [sys.executable, "--version"],
    capture_output=True,
    text=True,
    check=True,
)
print(result.returncode)  # 0
print(result.stdout.strip().startswith("Python 3"))  # True

listing = subprocess.run(["ls", "-l"], capture_output=True, text=True)
print(listing.returncode == 0)  # True
''',
   "Übergib den Befehl als Liste, dann braucht es keine Shell und Leerzeichen in Argumenten sind kein Problem. "
   "`capture_output=True` mit `text=True` liefert die Ausgabe als String, und `check=True` löst bei einem Fehlercode "
   "einen `CalledProcessError` aus.",
   "Pass the command as a list; then no shell is needed and spaces in arguments are no problem. "
   "`capture_output=True` with `text=True` returns the output as a string, and `check=True` raises a "
   "`CalledProcessError` on a non-zero exit code.",
   follow=[fu("Und wie fange ich Fehler und hängende Befehle ab?", "And how do I handle errors and hanging commands?",
              r'''
import subprocess
import sys

try:
    subprocess.run([sys.executable, "-c", "import sys; sys.exit(3)"], check=True, timeout=5)
except subprocess.CalledProcessError as error:
    print(f"«Fehlercode§exit code» {error.returncode}")
except subprocess.TimeoutExpired:
    print("«Zeitlimit überschritten§timed out»")
''',
              "`check=True` wandelt einen Exit-Code ungleich 0 in einen `CalledProcessError` um, dessen `returncode` "
              "den Code enthält. `timeout=` bricht den Prozess nach der angegebenen Zeit ab und löst `TimeoutExpired` "
              "aus.",
              "`check=True` turns a non-zero exit code into a `CalledProcessError` whose `returncode` holds the code. "
              "`timeout=` kills the process after the given time and raises `TimeoutExpired`.",
              output="«Fehlercode§exit code» 3")])

_t("subprocess_shell_safe",
   ["Warum soll ich bei subprocess kein shell=True benutzen?",
    "befehl mit argumenten sicher ausführen",
    "was macht shlex.split",
    "subprocess mit benutzereingabe"],
   ["Why shouldn't I use shell=True with subprocess?",
    "run a command with arguments safely",
    "shlex split python",
    "subprocess with user input"],
   r'''
import shlex
import subprocess

filename = "«bericht.txt; echo gehackt§report.txt; echo hacked»"
print(shlex.split("grep -n 'TODO' main.py"))  # ['grep', '-n', 'TODO', 'main.py']

result = subprocess.run(["ls", "-l", "--", filename], capture_output=True, text=True)
print(result.returncode != 0)  # True
''',
   "Mit `shell=True` würde die Shell das `;` als Befehlstrenner deuten und den zweiten Befehl ausführen. Als Liste "
   "übergeben bleibt der ganze Text ein einziges Argument, und `shlex.split()` zerlegt eine feste Befehlszeile sicher "
   "in eine solche Liste.",
   "With `shell=True` the shell would treat the `;` as a command separator and run the second command. Passed as a "
   "list, the whole text stays a single argument, and `shlex.split()` safely turns a fixed command line into such a "
   "list.")

_t("thread_pool",
   ["Wie führe ich mehrere Aufgaben parallel mit Threads aus?",
    "ThreadPoolExecutor beispiel",
    "mehrere downloads gleichzeitig python",
    "concurrent.futures beispiel"],
   ["How do I run several tasks in parallel with threads?",
    "ThreadPoolExecutor example",
    "several downloads at once python",
    "concurrent futures python"],
   r'''
import time
from concurrent.futures import ThreadPoolExecutor, as_completed


def fetch(name: str, seconds: float) -> str:
    time.sleep(seconds)
    return f"{name} «fertig§done»"


jobs = {"A": 0.3, "B": 0.1, "C": 0.2}
start = time.perf_counter()

with ThreadPoolExecutor(max_workers=3) as pool:
    futures = [pool.submit(fetch, name, sec) for name, sec in jobs.items()]
    for future in as_completed(futures):
        print(future.result())

elapsed = time.perf_counter() - start
print(elapsed < sum(jobs.values()))  # True
''',
   "Der Pool startet die Aufgaben in eigenen Threads, sodass die Wartezeiten sich überlappen und alles zusammen nur "
   "etwa so lange dauert wie die längste Aufgabe statt wie die Summe aller. Threads lohnen sich bei Wartezeiten wie "
   "Netzwerk oder Dateien; für reine Rechenarbeit nimmst du `ProcessPoolExecutor`.",
   "The pool runs the tasks in separate threads, so the waiting times overlap and everything together takes only "
   "about as long as the longest task instead of the sum of all. Threads pay off for waiting on network or files; "
   "for pure number crunching use `ProcessPoolExecutor`.",
   follow=[fu("Und wenn die Ergebnisse in der ursprünglichen Reihenfolge kommen sollen?",
              "And what if I want the results in the original order?",
              r'''
from concurrent.futures import ThreadPoolExecutor


def square(n: int) -> int:
    return n * n


with ThreadPoolExecutor(max_workers=4) as pool:
    print(list(pool.map(square, [1, 2, 3, 4])))  # [1, 4, 9, 16]
''',
              "`pool.map()` verteilt die Aufrufe ebenfalls auf die Threads, liefert die Ergebnisse aber in der "
              "Reihenfolge der Eingaben. `as_completed()` gibt sie dagegen in der Reihenfolge zurück, in der sie "
              "fertig werden.",
              "`pool.map()` also spreads the calls across the threads but returns the results in the order of the "
              "inputs. `as_completed()`, on the other hand, yields them in the order they finish.")])

_t("threading_lock",
   ["Wie schütze ich gemeinsame Daten zwischen Threads?",
    "threading lock python",
    "race condition bei threads",
    "zähler in mehreren threads erhöhen"],
   ["How do I protect shared data between threads?",
    "threading lock in python",
    "race condition python threads",
    "increment a counter from several threads"],
   r'''
import threading

counter = 0
lock = threading.Lock()


def work(times: int) -> None:
    global counter
    for _ in range(times):
        with lock:
            counter += 1


threads = [threading.Thread(target=work, args=(10_000,)) for _ in range(4)]
for t in threads:
    t.start()
for t in threads:
    t.join()

print(counter)  # 40000
''',
   "`counter += 1` besteht aus Lesen, Rechnen und Schreiben, und ohne Lock können zwei Threads dazwischenfunken und "
   "Erhöhungen verlieren. `with lock:` lässt immer nur einen Thread in den Block, und `join()` wartet, bis alle "
   "fertig sind.",
   "`counter += 1` consists of reading, adding and writing, and without a lock two threads can interfere and lose "
   "increments. `with lock:` lets only one thread into the block at a time, and `join()` waits until all are done.")

_t("queue_worker",
   ["Wie verteile ich Arbeit mit einer Queue auf mehrere Threads?",
    "producer consumer mit threads",
    "queue.Queue threads beispiel",
    "worker threads mit warteschlange"],
   ["How do I distribute work to several threads with a queue?",
    "producer consumer python",
    "queue.Queue threads example",
    "worker threads with a queue"],
   r'''
import queue
import threading

tasks: queue.Queue[int] = queue.Queue()
results: list[int] = []
results_lock = threading.Lock()


def worker() -> None:
    while True:
        n = tasks.get()
        try:
            with results_lock:
                results.append(n * n)
        finally:
            tasks.task_done()


for _ in range(3):
    threading.Thread(target=worker, daemon=True).start()

for n in range(1, 6):
    tasks.put(n)
tasks.join()

print(sorted(results))  # [1, 4, 9, 16, 25]
''',
   "Die Worker holen sich mit `get()` die nächste Aufgabe und melden mit `task_done()`, dass sie fertig sind. "
   "`tasks.join()` wartet, bis jede eingestellte Aufgabe erledigt ist, und `daemon=True` beendet die Threads mit dem "
   "Programm.",
   "The workers fetch the next task with `get()` and report completion with `task_done()`. `tasks.join()` waits until "
   "every queued task is done, and `daemon=True` ends the threads together with the program.")

_t("asyncio_basics",
   ["Wie funktioniert async und await in Python?",
    "asyncio einfaches beispiel",
    "Was ist eine Coroutine?",
    "asynchrone funktion aufrufen python"],
   ["How do async and await work in Python?",
    "asyncio simple example",
    "What is a coroutine?",
    "call an async function in python"],
   r'''
import asyncio


async def greet(name: str, delay: float) -> str:
    await asyncio.sleep(delay)
    return f"«Hallo§Hello» {name}"


async def main() -> None:
    message = await greet("Anna", 0.1)
    print(message)


asyncio.run(main())
''',
   "`async def` definiert eine Coroutine, die erst läuft, wenn sie mit `await` abgewartet oder als Task gestartet "
   "wird. `asyncio.run()` startet die Ereignisschleife und führt `main()` bis zum Ende aus; während `await "
   "asyncio.sleep()` können andere Coroutinen weiterlaufen.",
   "`async def` defines a coroutine, which only runs when it is awaited with `await` or started as a task. "
   "`asyncio.run()` starts the event loop and runs `main()` to completion; while `await asyncio.sleep()` is waiting, "
   "other coroutines can keep running.",
   output="«Hallo§Hello» Anna")

_t("asyncio_gather",
   ["Wie führe ich mehrere asynchrone Aufgaben gleichzeitig aus?",
    "asyncio gather beispiel",
    "mehrere coroutines parallel starten",
    "async aufgaben gleichzeitig warten"],
   ["How do I run several async tasks at the same time?",
    "asyncio gather example",
    "start several coroutines concurrently",
    "wait for async tasks at the same time"],
   r'''
import asyncio
import time


async def download(name: str, seconds: float) -> str:
    await asyncio.sleep(seconds)
    return name


async def main() -> None:
    delays = {"a": 0.3, "b": 0.1, "c": 0.2}
    start = time.perf_counter()
    results = await asyncio.gather(*(download(name, sec) for name, sec in delays.items()))
    print(results)  # ['a', 'b', 'c']
    print(time.perf_counter() - start < sum(delays.values()))  # True


asyncio.run(main())
''',
   "`asyncio.gather()` startet alle Coroutinen gleichzeitig und wartet, bis jede fertig ist; die Ergebnisse kommen in "
   "der Reihenfolge der Argumente. Deshalb dauert das Ganze nur so lange wie die längste Aufgabe.",
   "`asyncio.gather()` starts all coroutines at once and waits until each is done; the results come back in the order "
   "of the arguments. That's why the whole thing only takes as long as the longest task.")

_t("asyncio_timeout",
   ["Wie setze ich ein Zeitlimit für eine asyncio-Aufgabe?",
    "timeout mit asyncio.wait_for",
    "async funktion abbrechen nach zeit",
    "asyncio TimeoutError abfangen"],
   ["How do I set a time limit for an asyncio task?",
    "asyncio wait_for timeout",
    "cancel an async function after some time",
    "catch asyncio TimeoutError"],
   r'''
import asyncio


async def slow_operation() -> str:
    await asyncio.sleep(5)
    return "«fertig§done»"


async def main() -> None:
    try:
        result = await asyncio.wait_for(slow_operation(), timeout=0.2)
        print(result)
    except asyncio.TimeoutError:
        print("«Zeitlimit erreicht§time limit reached»")  # «Zeitlimit erreicht§time limit reached»


asyncio.run(main())
''',
   "`asyncio.wait_for()` bricht die Coroutine ab, wenn sie nicht innerhalb von `timeout` Sekunden fertig ist, und "
   "löst `asyncio.TimeoutError` aus. Ab Python 3.11 gibt es zusätzlich den Kontextmanager `asyncio.timeout()`.",
   "`asyncio.wait_for()` cancels the coroutine if it doesn't finish within `timeout` seconds and raises "
   "`asyncio.TimeoutError`. Python 3.11 and later also offer the context manager `asyncio.timeout()`.")


# ============================================================================ Umgebung, venv und pip
_kat("umgebung")

_cmd("venv",
     ["Wie erstelle ich eine virtuelle Umgebung in Python?",
      "venv anlegen und aktivieren",
      "Was ist eine virtuelle Umgebung und wie benutze ich sie?",
      "python projekt isolieren venv"],
     ["How do I create a virtual environment in Python?",
      "create and activate a venv",
      "What is a virtual environment and how do I use it?",
      "isolate a python project with venv"],
     '''
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
deactivate
''',
     "`python3 -m venv .venv` legt im Ordner `.venv` eine eigene Python-Umgebung an, in der installierte Pakete "
     "getrennt vom System bleiben. Unter Windows aktivierst du sie mit `.venv\\Scripts\\activate`, und `deactivate` "
     "verlässt sie wieder.",
     "`python3 -m venv .venv` creates a separate Python environment in the `.venv` folder where installed packages stay "
     "separate from the system. On Windows you activate it with `.venv\\Scripts\\activate`, and `deactivate` leaves it "
     "again.")

_cmd("pip_install",
     ["Wie installiere ich ein Python-Paket mit pip?",
      "pip install requirements.txt",
      "Wie speichere ich alle installierten Pakete in einer Datei?",
      "paket installieren python"],
     ["How do I install a Python package with pip?",
      "pip install from requirements.txt",
      "How do I save all installed packages to a file?",
      "install a package python"],
     '''
python -m pip install requests
python -m pip install -r requirements.txt
python -m pip freeze > requirements.txt
''',
     "`python -m pip` stellt sicher, dass pip zum gerade aktiven Python gehört, am besten innerhalb einer "
     "virtuellen Umgebung. `pip freeze` schreibt alle installierten Pakete mit Version in die Datei, und `-r` "
     "installiert sie auf einem anderen Rechner wieder.",
     "`python -m pip` makes sure pip belongs to the currently active Python, ideally inside a virtual environment. "
     "`pip freeze` writes all installed packages with their versions to the file, and `-r` installs them again on "
     "another machine.")

_cmd("pip_manage",
     ["Wie aktualisiere oder entferne ich ein Paket mit pip?",
      "pip upgrade paket",
      "welche pakete sind veraltet pip",
      "pip uninstall und pip show"],
     ["How do I upgrade or remove a package with pip?",
      "pip upgrade a package",
      "which packages are outdated pip",
      "pip uninstall and pip show"],
     '''
python -m pip install --upgrade requests
python -m pip list --outdated
python -m pip show requests
python -m pip uninstall -y requests
''',
     "`--upgrade` holt die neueste Version, `list --outdated` zeigt Pakete mit verfügbaren Updates und `show` "
     "Version, Speicherort und Abhängigkeiten. `-y` bestätigt die Deinstallation ohne Rückfrage.",
     "`--upgrade` fetches the latest version, `list --outdated` shows packages with available updates, and `show` "
     "displays the version, location and dependencies. `-y` confirms the uninstall without asking.")

_cmd("python_version",
     ["Wie finde ich heraus, welche Python-Version installiert ist?",
      "python version anzeigen",
      "welches python wird benutzt terminal",
      "python3 oder python befehl"],
     ["How do I find out which Python version is installed?",
      "show the python version",
      "which python is being used terminal",
      "python3 or python command"],
     '''
python3 --version
which python3
python3 -c "import sys; print(sys.executable)"
''',
     "`--version` zeigt die Version, `which python3` den Pfad des Programms, das die Shell startet, und "
     "`sys.executable` das Python, das gerade läuft. Unter Linux und macOS nimmst du `python3`, weil `python` dort "
     "fehlen oder auf ein altes Python 2 zeigen kann; in einer aktivierten virtuellen Umgebung und unter Windows "
     "funktioniert auch `python`.",
     "`--version` shows the version, `which python3` the path of the program the shell starts, and `sys.executable` "
     "the Python that is actually running. On Linux and macOS use `python3`, because `python` may be missing there or "
     "point to an old Python 2; inside an activated virtual environment and on Windows, `python` works too.")

_t("name_main",
   ["Was bedeutet if __name__ == \"__main__\"?",
    "__name__ main python erklärt",
    "Wofür ist die main-Abfrage am Ende eines Skripts?",
    "code nur ausführen wenn skript direkt gestartet wird"],
   ["What does if __name__ == \"__main__\" mean?",
    "__name__ main python explained",
    "What is the main check at the end of a script for?",
    "run code only when the script is started directly"],
   r'''
def main() -> None:
    print("«Skript wurde direkt gestartet§script was run directly»")


if __name__ == "__main__":
    main()
''',
   "Python setzt `__name__` beim direkten Start auf `\"__main__\"`, beim Import dagegen auf den Modulnamen. So läuft "
   "`main()` nur bei `python3 skript.py`, und andere Dateien können die Funktionen importieren, ohne dass etwas "
   "passiert.",
   "Python sets `__name__` to `\"__main__\"` when the file is run directly, but to the module name when it is "
   "imported. So `main()` only runs with `python3 script.py`, and other files can import the functions without "
   "anything happening.",
   output="«Skript wurde direkt gestartet§script was run directly»")

_t("import_own_module",
   ["Wie importiere ich Funktionen aus einer eigenen Python-Datei?",
    "eigenes modul importieren python",
    "funktion aus anderer datei aufrufen",
    "code auf mehrere dateien aufteilen python"],
   ["How do I import functions from my own Python file?",
    "import my own module python",
    "call a function from another file",
    "split code into several files python"],
   [py(r'''
def slugify(text: str) -> str:
    return "-".join(text.lower().split())
''', name="«helfer.py§helpers.py»"),
    py(r'''
from «helfer§helpers» import slugify

print(slugify("«Mein erster Beitrag§My First Post»"))  # «mein-erster-beitrag§my-first-post»
''', name="main.py")],
   "Jede `.py`-Datei ist ein Modul, das du mit seinem Dateinamen ohne Endung importierst. Liegen beide Dateien im "
   "selben Ordner und startest du `python3 main.py`, findet Python das Modul automatisch.",
   "Every `.py` file is a module that you import by its file name without the extension. If both files are in the "
   "same folder and you run `python3 main.py`, Python finds the module automatically.")


# ============================================================================ Fehlermeldungen erklären
_kat("fehlermeldungen")

_err("err_indexerror",
     ["Was bedeutet IndexError: list index out of range?",
      "Ich bekomme IndexError: list index out of range, was mache ich falsch?",
      "python indexerror list index out of range beheben",
      "Warum kommt IndexError: list index out of range bei meiner Schleife?"],
     ["What does IndexError: list index out of range mean?",
      "I get IndexError: list index out of range, what am I doing wrong?",
      "fix python indexerror list index out of range",
      "Why do I get IndexError: list index out of range in my loop?"],
     "Der `IndexError` bedeutet, dass du auf eine Position zugreifst, die es in der Liste nicht gibt: Bei drei Elementen sind nur die Indizes 0 bis 2 "
     "gültig. Häufige Ursachen sind `range(len(liste) + 1)` oder `liste[len(liste)]`; so geht es richtig:",
     "The `IndexError` means you are accessing a position that doesn't exist in the list: with three elements only indices 0 to 2 are valid. "
     "Common causes are `range(len(list) + 1)` or `list[len(list)]`; here is how to do it correctly:",
     r'''
colors = ["«rot§red»", "«grün§green»", "«blau§blue»"]

print(colors[len(colors) - 1])  # «blau§blue»
print(colors[-1])  # «blau§blue»

for color in colors:
    print(color)

index = 5
print(colors[index] if index < len(colors) else "«kein Element§no element»")  # «kein Element§no element»
''',
     "Am sichersten gehst du direkt über die Elemente statt über Indizes, und `liste[-1]` liefert immer das letzte "
     "Element. Musst du einen Index von außen verwenden, prüfst du ihn vorher gegen `len()`.",
     "The safest way is to loop over the elements directly instead of indices, and `list[-1]` always gives the last "
     "element. If you have to use an index from outside, check it against `len()` first.",
     proof='''
colors = ["red", "green", "blue"]
print(colors[3])
''', raises="IndexError: list index out of range")

_err("err_keyerror",
     ["Was bedeutet KeyError in Python?",
      "Ich bekomme KeyError: 'email', obwohl das Dictionary existiert",
      "keyerror beim zugriff auf dictionary beheben",
      "Warum kommt KeyError: 'email'?"],
     ["What does KeyError mean in Python?",
      "I get KeyError: 'email' even though the dictionary exists",
      "fix keyerror when accessing a dictionary",
      "Why do I get KeyError: 'email'?"],
     "Der Schlüssel `'email'` existiert in diesem Dictionary nicht, `dict[\"email\"]` löst dann einen `KeyError` aus. "
     "Oft ist es ein Tippfehler, eine andere Groß- und Kleinschreibung oder ein Datensatz, dem das Feld fehlt:",
     "The key `'email'` doesn't exist in this dictionary, so `dict[\"email\"]` raises a `KeyError`. Often it's a typo, "
     "different capitalization or a record that simply lacks the field:",
     r'''
user = {"name": "Ben", "Email": "ben@example.com"}

print(list(user))  # ['name', 'Email']
print(user.get("email"))  # None
print(user.get("email", "«keine Adresse§no address»"))  # «keine Adresse§no address»

if "Email" in user:
    print(user["Email"])  # ben@example.com
''',
     "`list(user)` zeigt, welche Schlüssel wirklich vorhanden sind, hier ein großes `E`. Mit `get()` und einem "
     "Standardwert oder einer Prüfung mit `in` vermeidest du den Fehler bei fehlenden Feldern.",
     "`list(user)` shows which keys really exist, here with a capital `E`. With `get()` and a default value or a check "
     "with `in`, you avoid the error for missing fields.",
     proof='''
user = {"name": "Ben"}
print(user["email"])
''', raises="KeyError: 'email'")

_err("err_typeerror_concat",
     ['Was bedeutet TypeError: can only concatenate str (not "int") to str?',
      "Warum klappt das Verbinden von Text und Zahl mit + nicht?",
      "string und zahl verbinden typeerror python",
      'Warum kann ich "Alter: " + 30 nicht schreiben?'],
     ['What does TypeError: can only concatenate str (not "int") to str mean?',
      'I get can only concatenate str (not "int") to str when printing',
      "join a string and a number typeerror python",
      'Why can\'t I write "Age: " + 30?'],
     "Der `TypeError` entsteht, weil Python mit `+` nur Strings mit Strings verbindet und eine Zahl nicht automatisch "
     "in Text umwandelt. Du musst die Zahl umwandeln oder einen f-String verwenden:",
     "The `TypeError` occurs because Python only joins strings with strings using `+` and doesn't convert a number to text automatically. You need to "
     "convert the number or use an f-string:",
     r'''
age = 30

print("«Alter: §Age: »" + str(age))  # «Alter: 30§Age: 30»
print(f"«Alter§Age»: {age}")  # «Alter: 30§Age: 30»
''',
     "Der f-String ist meist die lesbarste Lösung, weil er jeden Wert selbst in Text umwandelt. Umgekehrt brauchst du "
     "`int()`, wenn du mit einer Zahl aus einem String rechnen willst.",
     "The f-string is usually the most readable solution because it converts every value to text itself. The other way "
     "round, you need `int()` if you want to calculate with a number from a string.",
     proof='''
age = 30
print("Age: " + age)
''', raises='TypeError: can only concatenate str (not "int") to str')

_err("err_typeerror_none_subscript",
     ["Was bedeutet TypeError: 'NoneType' object is not subscriptable?",
      "'NoneType' object is not subscriptable python",
      "Warum ist meine Variable plötzlich None?",
      "Fehler NoneType not subscriptable nach funktionsaufruf"],
     ["What does TypeError: 'NoneType' object is not subscriptable mean?",
      "'NoneType' object is not subscriptable in python",
      "Why is my variable suddenly None?",
      "error NoneType not subscriptable after a function call"],
     "Der `TypeError` bedeutet, dass die Variable, auf die du mit `[...]` zugreifst, `None` ist. Meist liegt das an einer Funktion ohne `return` oder "
     "an Methoden wie `sort()`, die die Liste ändern und `None` zurückgeben:",
     "The `TypeError` means the variable you access with `[...]` is `None`. Usually that comes from a function without `return` or from "
     "methods like `sort()` that change the list and return `None`:",
     r'''
def load_scores() -> list[int]:
    scores = [70, 95, 82]
    return scores


scores = load_scores()
scores.sort()
print(scores[0])  # 70

top = sorted(load_scores(), reverse=True)
print(top[0])  # 95
''',
     "Prüfe, ob jede Funktion ihr Ergebnis wirklich mit `return` zurückgibt. Schreib außerdem `liste.sort()` ohne "
     "Zuweisung oder nimm `sorted()`, das eine neue Liste liefert.",
     "Check that every function really returns its result with `return`. Also call `list.sort()` without assigning it, "
     "or use `sorted()`, which returns a new list.",
     proof='''
scores = [70, 95, 82].sort()
print(scores[0])
''', raises="TypeError: 'NoneType' object is not subscriptable")

_err("err_typeerror_missing_arg",
     ["Was bedeutet TypeError: greet() missing 1 required positional argument: 'name'?",
      "missing 1 required positional argument python",
      "Warum fehlt ein Argument, obwohl ich die Funktion aufrufe?",
      "missing required positional argument 'self'"],
     ["What does TypeError: greet() missing 1 required positional argument: 'name' mean?",
      "missing 1 required positional argument in python",
      "Why is an argument missing even though I call the function?",
      "missing required positional argument 'self' python"],
     "Der `TypeError` sagt, dass die Funktion mehr Argumente erwartet, als du beim Aufruf übergibst. Bei Methoden steckt oft dahinter, dass sie "
     "über die Klasse statt über ein Objekt aufgerufen werden, dann fehlt `self`:",
     "The `TypeError` says the function expects more arguments than you pass in the call. With methods, the cause is often calling them on "
     "the class instead of an object, so `self` is missing:",
     r'''
def greet(name: str, greeting: str = "«Hallo§Hello»") -> str:
    return f"{greeting}, {name}!"


print(greet("Anna"))  # «Hallo, Anna!§Hello, Anna!»


class Counter:
    def __init__(self) -> None:
        self.value = 0

    def increment(self) -> None:
        self.value += 1


counter = Counter()
counter.increment()
print(counter.value)  # 1
''',
     "Übergib alle Pflichtparameter oder gib ihnen einen Standardwert wie bei `greeting`. Methoden rufst du am Objekt "
     "auf (`counter.increment()`), nicht an der Klasse (`Counter.increment()`).",
     "Pass all required parameters or give them a default value as with `greeting`. Call methods on the object "
     "(`counter.increment()`), not on the class (`Counter.increment()`).",
     proof='''
def greet(name):
    return "Hello " + name


greet()
''', raises="TypeError: greet() missing 1 required positional argument: 'name'")

_err("err_attributeerror_none",
     ["Was bedeutet AttributeError: 'NoneType' object has no attribute 'append'?",
      "'NoneType' object has no attribute 'append' bei einer Liste",
      "Warum ist meine Liste nach append None?",
      "attributeerror nonetype append bei einer liste"],
     ["What does AttributeError: 'NoneType' object has no attribute 'append' mean?",
      "'NoneType' object has no attribute 'append' with a list",
      "Why is my list None after append?",
      "attributeerror nonetype append python"],
     "Der `AttributeError` bedeutet, dass die Variable `None` statt einer Liste ist. Der Klassiker ist `items = items.append(x)`: `append()` ändert die "
     "Liste direkt und gibt `None` zurück, das dann die Liste überschreibt:",
     "The `AttributeError` means the variable is `None` instead of a list. The classic cause is `items = items.append(x)`: `append()` changes the "
     "list in place and returns `None`, which then overwrites the list:",
     r'''
items = ["«Milch§milk»"]
items.append("«Brot§bread»")
items.append("«Käse§cheese»")
print(items)  # «['Milch', 'Brot', 'Käse']§['milk', 'bread', 'cheese']»
''',
     "Ruf `append()`, `extend()`, `sort()` und `reverse()` ohne Zuweisung auf, weil sie die Liste selbst ändern. Gibt "
     "eine eigene Funktion `None` zurück, fehlt dort wahrscheinlich ein `return`.",
     "Call `append()`, `extend()`, `sort()` and `reverse()` without assigning the result, because they change the list "
     "itself. If one of your own functions returns `None`, it is probably missing a `return`.",
     proof='''
items = ["milk"]
items = items.append("bread")
items.append("cheese")
''', raises="AttributeError: 'NoneType' object has no attribute 'append'")

_err("err_attributeerror_str",
     ["Was bedeutet AttributeError: 'str' object has no attribute 'append'?",
      "'str' object has no attribute python fehler",
      "Warum hat mein String keine Methode append?",
      "attributeerror str object has no attribute"],
     ["What does AttributeError: 'str' object has no attribute 'append' mean?",
      "'str' object has no attribute python error",
      "Why doesn't my string have an append method?",
      "attributeerror str object has no attribute in python"],
     "Der `AttributeError` entsteht, weil die Variable einen String enthält, du sie aber wie eine Liste behandelst. Strings sind unveränderlich und haben "
     "kein `append()`; entweder baust du einen neuen String oder du sammelst die Teile in einer Liste:",
     "The `AttributeError` occurs because the variable holds a string, but you treat it like a list. Strings are immutable and have no `append()`; either "
     "build a new string or collect the parts in a list:",
     r'''
text = "«Hallo§Hello»"
text += " «Welt§world»"
print(text)  # «Hallo Welt§Hello world»

parts = ["«Hallo§Hello»"]
parts.append("«Welt§world»")
print(" ".join(parts))  # «Hallo Welt§Hello world»
''',
     "`+=` erzeugt einen neuen, längeren String, und für viele Teile ist eine Liste mit `join()` am Ende effizienter. "
     "`print(type(text))` zeigt dir im Zweifel, welchen Typ eine Variable gerade hat.",
     "`+=` creates a new, longer string, and for many parts a list with `join()` at the end is more efficient. When in "
     "doubt, `print(type(text))` shows you which type a variable currently has.",
     proof='''
text = "Hello"
text.append(" world")
''', raises="AttributeError: 'str' object has no attribute 'append'")

_err("err_indentationerror",
     ["Was bedeutet IndentationError: expected an indented block?",
      "Fehler IndentationError: expected an indented block after 'if' statement on line 2, was tun?",
      "einrückungsfehler python beheben",
      "Was bedeutet IndentationError: unindent does not match any outer indentation level?"],
     ["What does IndentationError: expected an indented block mean?",
      "IndentationError: expected an indented block after 'if' statement on line 2",
      "fix an indentation error in python",
      "What does IndentationError: unindent does not match any outer indentation level mean?"],
     "Ein `IndentationError` zeigt, dass die Einrückung nicht stimmt, denn Python erkennt Blöcke daran: Nach einer Zeile mit Doppelpunkt wie `if`, `for` oder `def` muss "
     "mindestens eine eingerückte Zeile folgen, und alle Zeilen eines Blocks brauchen dieselbe Einrückung. Mit vier "
     "Leerzeichen pro Ebene sieht es so aus:",
     "An `IndentationError` shows that the indentation is wrong, because Python recognizes blocks by it: after a line ending with a colon, such as `if`, `for` or `def`, "
     "at least one indented line must follow, and all lines of a block need the same indentation. With four spaces per "
     "level it looks like this:",
     r'''
age = 20
if age >= 18:
    print("«volljährig§adult»")  # «volljährig§adult»
else:
    pass
''',
     "Soll ein Block absichtlich leer bleiben, schreibst du `pass` hinein. Mische nie Tabs und Leerzeichen; stell den "
     "Editor so ein, dass die Tab-Taste vier Leerzeichen einfügt.",
     "If a block is intentionally empty, put `pass` in it. Never mix tabs and spaces; configure your editor so the Tab "
     "key inserts four spaces.",
     proof='''
age = 20
if age >= 18:
print("adult")
''', raises="IndentationError: expected an indented block after 'if' statement on line 2")

_err("err_modulenotfound",
     ["Was bedeutet ModuleNotFoundError: No module named 'requests'?",
      "No module named requests obwohl ich es installiert habe",
      "modulenotfounderror python beheben",
      "Warum findet Python mein installiertes Paket nicht?"],
     ["What does ModuleNotFoundError: No module named 'requests' mean?",
      "No module named requests even though I installed it",
      "fix modulenotfounderror python",
      "Why can't Python find my installed package?"],
     "Der `ModuleNotFoundError` bedeutet, dass Python das Paket in der Umgebung nicht findet, mit der das Skript läuft. Entweder ist es nicht installiert, oder "
     "es wurde für ein anderes Python bzw. außerhalb der aktiven virtuellen Umgebung installiert:",
     "The `ModuleNotFoundError` means Python can't find the package in the environment the script runs in. Either it isn't installed, or it was "
     "installed for a different Python or outside the active virtual environment:",
     sh('''
python3 -c "import sys; print(sys.executable)"
python3 -m pip install requests
python3 -c "import requests; print(requests.__version__)"
'''),
     "Mit `python3 -m pip` installierst du das Paket genau für das Python, das du auch zum Starten verwendest. Arbeitest "
     "du mit einer virtuellen Umgebung, aktivierst du sie vorher; bei eigenen Dateien prüfst du Dateiname und Ordner.",
     "With `python3 -m pip` you install the package for exactly the Python you also use to run the script. If you work "
     "with a virtual environment, activate it first; for your own files, check the file name and folder.",
     proof='''
import sys

sys.path = [p for p in sys.path if "-packages" not in p]
import requests
''', raises="ModuleNotFoundError: No module named 'requests'")

_err("err_recursionerror",
     ["Was bedeutet RecursionError: maximum recursion depth exceeded?",
      "maximum recursion depth exceeded python",
      "Warum stürzt meine rekursive Funktion ab?",
      "recursionerror beheben"],
     ["What does RecursionError: maximum recursion depth exceeded mean?",
      "maximum recursion depth exceeded in python",
      "Why does my recursive function crash?",
      "fix a recursionerror"],
     "Der `RecursionError` bedeutet, dass sich die Funktion zu oft selbst aufruft, Python bricht standardmäßig nach etwa 1000 Ebenen ab. Meist fehlt ein "
     "Basisfall oder er wird nie erreicht, etwa bei negativen Zahlen:",
     "The `RecursionError` means the function calls itself too many times, and Python stops after about 1000 levels by default. Usually the base "
     "case is missing or never reached, for example with negative numbers:",
     r'''
def countdown(n: int) -> list[int]:
    if n <= 0:
        return []
    return [n] + countdown(n - 1)


def countdown_loop(n: int) -> list[int]:
    return list(range(n, 0, -1))


print(countdown(3))  # [3, 2, 1]
print(countdown(-5))  # []
print(len(countdown_loop(100_000)))  # 100000
''',
     "`n <= 0` fängt auch negative Werte ab, die bei `n == 0` endlos weiterlaufen würden. Für sehr tiefe Probleme ist "
     "eine Schleife besser als ein höheres Limit mit `sys.setrecursionlimit()`.",
     "`n <= 0` also catches negative values, which would run forever with `n == 0`. For very deep problems a loop is "
     "better than raising the limit with `sys.setrecursionlimit()`.",
     proof='''
def countdown(n):
    if n == 0:
        return
    countdown(n - 1)


countdown(-5)
''', raises="RecursionError: maximum recursion depth exceeded")

_err("err_nameerror",
     ["Was bedeutet NameError: name 'x' is not defined?",
      "Python meldet NameError: name 'pritn' is not defined",
      "variable is not defined python fehler",
      "Warum kennt Python meine Variable nicht?"],
     ["What does NameError: name 'x' is not defined mean?",
      "NameError: name 'pritn' is not defined",
      "variable is not defined python error",
      "Why doesn't Python know my variable?"],
     "Der `NameError` bedeutet, dass Python den Namen an dieser Stelle nicht kennt. Typische Gründe sind ein Tippfehler wie `pritn`, eine Variable, "
     "die erst später oder nur innerhalb einer Funktion angelegt wird, oder ein vergessener Import:",
     "The `NameError` means Python doesn't know the name at this point. Typical reasons are a typo like `pritn`, a variable that is only "
     "created later or only inside a function, or a forgotten import:",
     r'''
import math

radius = 2
area = math.pi * radius ** 2
print(round(area, 2))  # 12.57
''',
     "Prüfe die Schreibweise, denn Python unterscheidet Groß- und Kleinschreibung, und leg Variablen an, bevor du sie "
     "benutzt. Namen aus Modulen wie `math.pi` brauchen den passenden `import` am Dateianfang.",
     "Check the spelling, since Python is case-sensitive, and create variables before you use them. Names from modules "
     "such as `math.pi` need the matching `import` at the top of the file.",
     proof='''
pritn("hello")
''', raises="NameError: name 'pritn' is not defined")

_err("err_valueerror_int",
     ["Was bedeutet ValueError: invalid literal for int() with base 10?",
      "Mein Programm stürzt ab mit ValueError: invalid literal for int() with base 10: 'abc'",
      "int() fehler bei eingabe python",
      "Warum kann int() meinen String nicht umwandeln?"],
     ["What does ValueError: invalid literal for int() with base 10 mean?",
      "ValueError: invalid literal for int() with base 10: 'abc'",
      "int() error with input python",
      "Why can't int() convert my string?"],
     "`int()` bekommt einen String, der keine ganze Zahl darstellt, etwa Buchstaben, eine Kommazahl wie `'3.5'` oder "
     "einen leeren String. Fang den Fehler ab oder wandle über `float()` um:",
     "`int()` receives a string that doesn't represent a whole number, such as letters, a decimal like `'3.5'` or an "
     "empty string. Catch the error or convert via `float()`:",
     r'''
def parse_int(text: str, default: int = 0) -> int:
    try:
        return int(text.strip())
    except ValueError:
        return default


print(parse_int(" 42 "))  # 42
print(parse_int("abc"))  # 0
print(int(float("3.5")))  # 3
''',
     "`int()` verträgt Leerzeichen am Rand, aber keine Dezimalpunkte; dafür gehst du den Umweg über `float()`. Bei "
     "Benutzereingaben ist `try`/`except ValueError` der übliche Weg.",
     "`int()` tolerates surrounding spaces but no decimal points; for those you go through `float()`. For user input, "
     "`try`/`except ValueError` is the usual approach.",
     proof='''
int("abc")
''', raises="ValueError: invalid literal for int() with base 10: 'abc'")

_err("err_zerodivision",
     ["Was bedeutet ZeroDivisionError: division by zero?",
      "ZeroDivisionError beim Durchschnitt einer leeren Liste",
      "division durch null verhindern python",
      "zerodivisionerror python beheben"],
     ["What does ZeroDivisionError: division by zero mean?",
      "ZeroDivisionError when averaging an empty list",
      "prevent division by zero python",
      "fix zerodivisionerror in python"],
     "Der `ZeroDivisionError` heißt, dass irgendwo durch 0 geteilt wird, oft beim Durchschnitt einer leeren Liste, weil `len([])` 0 ist. Prüfe den Nenner "
     "vorher:",
     "The `ZeroDivisionError` means you divide by 0 somewhere, often when averaging an empty list because `len([])` is 0. Check the divisor first:",
     r'''
def average(values: list[float]) -> float | None:
    if not values:
        return None
    return sum(values) / len(values)


print(average([2, 4, 6]))  # 4.0
print(average([]))  # None
''',
     "Ob du bei leerer Eingabe `None`, 0 oder eine eigene Fehlermeldung zurückgibst, hängt davon ab, was der Aufrufer "
     "erwartet. Wichtig ist, den Fall bewusst zu behandeln.",
     "Whether you return `None`, 0 or a custom error for empty input depends on what the caller expects. What matters "
     "is handling the case deliberately.",
     proof='''
values = []
print(sum(values) / len(values))
''', raises="ZeroDivisionError: division by zero")

_err("err_unboundlocal",
     ["Was bedeutet UnboundLocalError: cannot access local variable 'count'?",
      "Ich bekomme UnboundLocalError: cannot access local variable 'count' where it is not associated with a value",
      "local variable referenced before assignment python",
      "Warum kann meine Funktion die globale Variable nicht ändern?"],
     ["What does UnboundLocalError: cannot access local variable 'count' mean?",
      "UnboundLocalError: cannot access local variable 'count' where it is not associated with a value",
      "local variable referenced before assignment in python",
      "Why can't my function change the global variable?"],
     "Der `UnboundLocalError` entsteht, weil die Funktion `count` etwas zuweist (`count += 1`); dadurch behandelt Python `count` dort als lokale Variable, die "
     "beim Lesen noch keinen Wert hat. In Python 3.10 und älter heißt die Meldung „local variable 'count' referenced "
     "before assignment“; die beste Lösung ist, den Wert zu übergeben und zurückzugeben:",
     "The `UnboundLocalError` happens because the function assigns to `count` (`count += 1`), so Python treats `count` as a local variable there, which "
     "has no value yet when it is read. In Python 3.10 and older the message is \"local variable 'count' referenced "
     "before assignment\"; the best fix is to pass the value in and return it:",
     r'''
def increment(count: int) -> int:
    return count + 1


count = 0
count = increment(count)
print(count)  # 1
''',
     "So bleibt die Funktion unabhängig von globalen Variablen und leicht testbar. Wenn es unbedingt nötig ist, erlaubt "
     "`global count` am Anfang der Funktion das Ändern der globalen Variable.",
     "That keeps the function independent of global variables and easy to test. If you really need it, `global count` "
     "at the start of the function allows changing the global variable.",
     proof='''
count = 0


def increment():
    count += 1


increment()
''', raises="UnboundLocalError: cannot access local variable 'count' where it is not associated with a value")

_err("err_filenotfound",
     ["Was bedeutet FileNotFoundError: [Errno 2] No such file or directory?",
      "Beim Öffnen kommt FileNotFoundError: [Errno 2] No such file or directory: 'data.csv'",
      "python findet datei nicht obwohl sie da ist",
      "filenotfounderror beim öffnen einer datei"],
     ["What does FileNotFoundError: [Errno 2] No such file or directory mean?",
      "FileNotFoundError: [Errno 2] No such file or directory: 'data.csv'",
      "python can't find the file even though it exists",
      "filenotfounderror when opening a file"],
     "Der `FileNotFoundError` bedeutet, dass unter dem angegebenen Pfad keine Datei liegt. Meist stimmt das Arbeitsverzeichnis nicht, denn relative Pfade "
     "beziehen sich auf den Ordner, aus dem du das Skript startest, nicht auf den Ordner des Skripts:",
     "The `FileNotFoundError` means there is no file at the given path. Usually the working directory is not what you expect, because relative "
     "paths refer to the folder you start the script from, not the script's folder:",
     r'''
from pathlib import Path

print(Path.cwd().is_dir())  # True

path = Path(__file__).resolve().parent / "data.csv"
if path.exists():
    print(path.read_text(encoding="utf-8"))
else:
    print(f"«Datei fehlt§File missing»: {path.name}")  # «Datei fehlt§File missing»: data.csv
''',
     "`Path.cwd()` zeigt das aktuelle Arbeitsverzeichnis, und `Path(__file__).resolve().parent` baut den Pfad relativ "
     "zum Skript. Mit `exists()` prüfst du vorher, ob die Datei da ist.",
     "`Path.cwd()` shows the current working directory, and `Path(__file__).resolve().parent` builds the path relative "
     "to the script. `exists()` checks beforehand whether the file is there.",
     proof='''
open("data.csv", encoding="utf-8")
''', raises="FileNotFoundError: [Errno 2] No such file or directory: 'data.csv'")

_err("err_syntaxerror_colon",
     ["Was bedeutet SyntaxError: expected ':'?",
      "SyntaxError: expected ':' bei if",
      "syntax error doppelpunkt python",
      "Warum meldet Python bei meiner if-Zeile einen SyntaxError?"],
     ["What does SyntaxError: expected ':' mean?",
      "SyntaxError: expected ':' on an if line",
      "syntax error colon in python",
      "Why does Python report a SyntaxError on my if line?"],
     "Der `SyntaxError` zeigt, dass am Ende einer Zeile, die einen Block einleitet, also `if`, `elif`, `else`, `for`, "
     "`while`, `def` oder `class`, der Doppelpunkt fehlt. So sieht es richtig aus:",
     "The `SyntaxError` shows that the colon is missing at the end of a line that starts a block, such as `if`, `elif`, `else`, `for`, `while`, "
     "`def` or `class`. This is how it looks correctly:",
     r'''
temperature = 25

if temperature > 20:
    print("warm")  # warm
''',
     "Der Doppelpunkt kündigt den eingerückten Block an. Ab Python 3.10 zeigen die Fehlermeldungen meist genau auf die "
     "Stelle, an der er fehlt.",
     "The colon announces the indented block. Since Python 3.10 the error messages usually point exactly to where it "
     "is missing.",
     proof='''
temperature = 25
if temperature > 20
    print("warm")
''', raises="SyntaxError: expected ':'")

_err("err_unhashable",
     ["Was bedeutet TypeError: unhashable type: 'list'?",
      "unhashable type list als dictionary schlüssel",
      "liste in set einfügen fehler",
      "typeerror unhashable type python"],
     ["What does TypeError: unhashable type: 'list' mean?",
      "unhashable type list as a dictionary key",
      "error adding a list to a set",
      "typeerror unhashable type in python"],
     "Der `TypeError` kommt daher, dass Schlüssel in Dictionaries und Elemente in Sets hashbar sein müssen, und "
     "veränderliche Typen wie Listen sind das nicht. Nimm stattdessen ein Tupel:",
     "The `TypeError` comes from the fact that dictionary keys and set elements must be hashable, and mutable types "
     "such as lists are not. Use a tuple instead:",
     r'''
visited = set()
visited.add((2, 3))
coords = [4, 5]
visited.add(tuple(coords))
print((2, 3) in visited)  # True

distances = {("«Köln§Boston»", "«Bonn§Chicago»"): «30§983»}
print(distances[("«Köln§Boston»", "«Bonn§Chicago»")])  # «30§983»
''',
     "Tupel sind unveränderlich und deshalb hashbar, solange sie selbst nur hashbare Werte enthalten. Für Mengen als "
     "Schlüssel gibt es entsprechend `frozenset`.",
     "Tuples are immutable and therefore hashable as long as they only contain hashable values themselves. For sets as "
     "keys there is `frozenset`.",
     proof='''
visited = set()
visited.add([2, 3])
''', raises="TypeError: unhashable type: 'list'")


# ============================================================================ Fehlersuche
_kat("fehlersuche")

_bug("bug_mutable_default",
     ["Warum gibt der zweite Aufruf ['a', 'b'] statt ['b'] aus?",
      "Meine Funktion merkt sich Werte vom letzten Aufruf, wo ist der Fehler?",
      "@CODE@\n\nWieso wächst die Liste bei jedem Aufruf?"],
     ["Why does the second call print ['a', 'b'] instead of ['b']?",
      "My function remembers values from the last call, where's the bug?",
      "@CODE@\n\nWhy does the list grow with every call?"],
     r'''
def add_item(item, items=[]):
    items.append(item)
    return items


print(add_item("a"))
print(add_item("b"))
''', dict(output="['a']\n['a', 'b']"),
     "Der Standardwert `[]` wird nur einmal beim Definieren der Funktion erzeugt, deshalb teilen sich alle Aufrufe "
     "dieselbe Liste. Nimm `None` als Standard und leg die Liste in der Funktion an:",
     "The default `[]` is created only once when the function is defined, so all calls share the same list. Use "
     "`None` as the default and create the list inside the function:",
     r'''
def add_item(item: str, items: list[str] | None = None) -> list[str]:
    if items is None:
        items = []
    items.append(item)
    return items


print(add_item("a"))  # ['a']
print(add_item("b"))  # ['b']
''',
     "Jetzt bekommt jeder Aufruf ohne zweites Argument eine neue, leere Liste.",
     "Now every call without a second argument gets a new, empty list.")

_bug("bug_remove_while_iterating",
     ["Ich will alle geraden Zahlen löschen, aber es bleiben welche übrig. Warum?",
      "Warum funktioniert remove in meiner for-Schleife nicht richtig?",
      "@CODE@\n\nDa kommt [1, 2, 3, 4, 5] raus statt [1, 3, 5]."],
     ["I want to delete all even numbers, but some remain. Why?",
      "Why doesn't remove work properly in my for loop?",
      "@CODE@\n\nThis gives [1, 2, 3, 4, 5] instead of [1, 3, 5]."],
     r'''
numbers = [1, 2, 2, 3, 4, 4, 5]
for n in numbers:
    if n % 2 == 0:
        numbers.remove(n)
print(numbers)
''', dict(output="[1, 2, 3, 4, 5]"),
     "Wenn du während der Schleife Elemente entfernst, rücken die folgenden nach vorne und die Schleife springt über "
     "das nächste Element hinweg. Bau stattdessen eine neue Liste:",
     "When you remove elements during the loop, the following ones move forward and the loop skips the next element. "
     "Build a new list instead:",
     r'''
numbers = [1, 2, 2, 3, 4, 4, 5]
numbers = [n for n in numbers if n % 2 != 0]
print(numbers)  # [1, 3, 5]
''',
     "Die Comprehension liest die alte Liste vollständig und behält nur die ungeraden Zahlen.",
     "The comprehension reads the old list completely and keeps only the odd numbers.")

_bug("bug_off_by_one",
     ["Mein Code soll die Zahlen von 1 bis 10 addieren, liefert aber 45 statt 55.",
      "Warum fehlt bei meiner Summe die letzte Zahl?",
      "@CODE@\n\nWo ist der Fehler? Ich erwarte 55."],
     ["My code should add the numbers from 1 to 10 but gives 45 instead of 55.",
      "Why is the last number missing from my sum?",
      "@CODE@\n\nWhere is the bug? I expect 55."],
     r'''
total = 0
for i in range(1, 10):
    total += i
print(total)
''', dict(output="45"),
     "`range(1, 10)` endet vor der 10, das Ende gehört bei `range()` nie dazu. Für 1 bis 10 brauchst du deshalb 11 als "
     "Ende:",
     "`range(1, 10)` stops before 10, because the end is never included in `range()`. For 1 to 10 you need 11 as the "
     "end:",
     r'''
total = 0
for i in range(1, 11):
    total += i
print(total)  # 55
print(sum(range(1, 11)))  # 55
''',
     "Kürzer geht es direkt mit `sum(range(1, 11))`.",
     "It's shorter to write `sum(range(1, 11))` directly.")

_bug("bug_input_concat",
     ["Mein Taschenrechner gibt bei 5 und 3 die Summe 53 aus statt 8.",
      "Warum werden meine Zahlen aneinandergehängt statt addiert?",
      "@CODE@\n\nWieso kommt 53 raus?"],
     ["My calculator prints 53 instead of 8 for 5 and 3.",
      "Why are my numbers glued together instead of added?",
      "@CODE@\n\nWhy do I get 53?"],
     r'''
a = input("«Erste Zahl: §First number: »")
b = input("«Zweite Zahl: §Second number: »")
print("«Summe§Sum»:", a + b)
''', dict(stdin="5\n3\n", expect=["«Summe§Sum»: 53"]),
     "`input()` liefert immer Strings, und `+` hängt Strings aneinander. Wandle die Eingaben vorher in Zahlen um:",
     "`input()` always returns strings, and `+` concatenates strings. Convert the inputs to numbers first:",
     r'''
a = float(input("«Erste Zahl: §First number: »"))
b = float(input("«Zweite Zahl: §Second number: »"))
print("«Summe§Sum»:", a + b)
''',
     "Mit `float()` funktionieren auch Kommazahlen wie 2.5; für ganze Zahlen nimmst du `int()`.",
     "With `float()` decimals like 2.5 work too; for whole numbers use `int()`.",
     stdin="5\n3\n", expect=["«Summe§Sum»: 8.0"])

_bug("bug_print_instead_of_return",
     ["Warum bekomme ich TypeError: unsupported operand type(s) for +: 'NoneType' and 'int'?",
      "Meine Funktion gibt den richtigen Wert aus, aber ich kann nicht damit rechnen.",
      "@CODE@\n\nWarum ist das Ergebnis None?"],
     ["Why do I get TypeError: unsupported operand type(s) for +: 'NoneType' and 'int'?",
      "My function prints the right value, but I can't calculate with it.",
      "@CODE@\n\nWhy is the result None?"],
     r'''
def double(x):
    print(x * 2)


result = double(4) + 1
''', dict(mode="raises", raises="TypeError: unsupported operand type(s) for +: 'NoneType' and 'int'"),
     "`print()` zeigt den Wert nur an, die Funktion selbst gibt ohne `return` automatisch `None` zurück. Gib das "
     "Ergebnis mit `return` zurück:",
     "`print()` only displays the value; without `return` the function automatically returns `None`. Return the "
     "result with `return`:",
     r'''
def double(x: int) -> int:
    return x * 2


result = double(4) + 1
print(result)  # 9
''',
     "Ausgeben kannst du das Ergebnis dann dort, wo du es brauchst.",
     "You can then print the result wherever you need it.")

_bug("bug_float_equality",
     ["Warum ist 0.1 + 0.2 == 0.3 in Python False?",
      "Mein Vergleich mit Kommazahlen schlägt fehl, obwohl die Werte gleich sind.",
      "@CODE@\n\nDas gibt ungleich aus, warum?"],
     ["Why is 0.1 + 0.2 == 0.3 False in Python?",
      "My comparison of decimals fails even though the values are equal.",
      "@CODE@\n\nThis prints not equal, why?"],
     r'''
total = 0.1 + 0.2
if total == 0.3:
    print("«gleich§equal»")
else:
    print("«ungleich§not equal»")
''', dict(output="«ungleich§not equal»"),
     "Kommazahlen werden binär gespeichert, und 0.1 lässt sich so nicht exakt darstellen; `0.1 + 0.2` ergibt "
     "`0.30000000000000004`. Vergleiche Floats deshalb mit einer Toleranz:",
     "Floats are stored in binary, where 0.1 can't be represented exactly; `0.1 + 0.2` gives `0.30000000000000004`. "
     "So compare floats with a tolerance:",
     r'''
import math

total = 0.1 + 0.2
print(total)  # 0.30000000000000004
print(math.isclose(total, 0.3))  # True
''',
     "Für Geldbeträge, die exakt stimmen müssen, ist `decimal.Decimal` die bessere Wahl.",
     "For money amounts that must be exact, `decimal.Decimal` is the better choice.")

_bug("bug_late_binding",
     ["Warum liefern alle meine Lambdas dasselbe Ergebnis?",
      "lambda in schleife benutzt immer den letzten wert",
      "@CODE@\n\nIch erwarte [10, 20, 30], bekomme aber [30, 30, 30]."],
     ["Why do all my lambdas return the same result?",
      "lambda in a loop always uses the last value",
      "@CODE@\n\nI expect [10, 20, 30] but get [30, 30, 30]."],
     r'''
multipliers = [lambda x: x * i for i in range(1, 4)]
print([m(10) for m in multipliers])
''', dict(output="[30, 30, 30]"),
     "Die Lambdas merken sich nicht den Wert von `i`, sondern die Variable selbst, und die steht nach der Schleife auf "
     "3. Binde den aktuellen Wert als Standardargument:",
     "The lambdas don't remember the value of `i` but the variable itself, which is 3 after the loop. Bind the current "
     "value as a default argument:",
     r'''
multipliers = [lambda x, factor=i: x * factor for i in range(1, 4)]
print([m(10) for m in multipliers])  # [10, 20, 30]
''',
     "Standardwerte werden beim Erzeugen jeder Lambda-Funktion ausgewertet, deshalb behält jede ihren eigenen Faktor.",
     "Default values are evaluated when each lambda is created, so each one keeps its own factor.")

_bug("bug_missing_return_recursion",
     ["Meine rekursive binäre Suche gibt None zurück statt der Position.",
      "Warum liefert meine Rekursion None?",
      "@CODE@\n\nDa kommt None raus, ich erwarte 3."],
     ["My recursive binary search returns None instead of the position.",
      "Why does my recursion return None?",
      "@CODE@\n\nThis gives None, I expect 3."],
     r'''
def find(items, target, low=0, high=None):
    if high is None:
        high = len(items) - 1
    if low > high:
        return -1
    mid = (low + high) // 2
    if items[mid] == target:
        return mid
    if items[mid] < target:
        find(items, target, mid + 1, high)
    else:
        find(items, target, low, mid - 1)


print(find([1, 3, 5, 7, 9], 7))
''', dict(output="None"),
     "Die rekursiven Aufrufe finden die Position zwar, ihr Ergebnis wird aber nicht mit `return` weitergegeben, "
     "deshalb endet die äußere Funktion ohne Rückgabewert und liefert `None`. Es fehlt jeweils das `return`:",
     "The recursive calls do find the position, but their result isn't passed on with `return`, so the outer function "
     "ends without a return value and gives `None`. The `return` is missing in both places:",
     r'''
def find(items: list[int], target: int, low: int = 0, high: int | None = None) -> int:
    if high is None:
        high = len(items) - 1
    if low > high:
        return -1
    mid = (low + high) // 2
    if items[mid] == target:
        return mid
    if items[mid] < target:
        return find(items, target, mid + 1, high)
    return find(items, target, low, mid - 1)


print(find([1, 3, 5, 7, 9], 7))  # 3
print(find([1, 3, 5, 7, 9], 4))  # -1
''',
     "Jeder Zweig, der einen Wert liefern soll, braucht ein eigenes `return`, auch der mit dem rekursiven Aufruf.",
     "Every branch that should produce a value needs its own `return`, including the one with the recursive call.")

_bug("bug_string_not_assigned",
     ["Warum ändert strip() meinen String nicht?",
      "upper und strip haben keine wirkung python",
      "@CODE@\n\nDie Ausgabe ist immer noch [  anna  ]."],
     ["Why doesn't strip() change my string?",
      "upper and strip have no effect python",
      "@CODE@\n\nThe output is still [  anna  ]."],
     r'''
name = "  anna  "
name.strip()
name.capitalize()
print(f"[{name}]")
''', dict(output="[  anna  ]"),
     "Strings sind unveränderlich, `strip()` und `capitalize()` geben einen neuen String zurück, den du hier verwirfst. "
     "Weise das Ergebnis wieder zu:",
     "Strings are immutable; `strip()` and `capitalize()` return a new string, which you throw away here. Assign the "
     "result back:",
     r'''
name = "  anna  "
name = name.strip().capitalize()
print(f"[{name}]")  # [Anna]
''',
     "Die Methoden lassen sich verketten, weil jede wieder einen String liefert.",
     "The methods can be chained because each one returns a string again.")

_bug("bug_sort_strings",
     ["Warum sortiert Python meine Preise falsch?",
      "zahlen werden falsch sortiert 100 vor 25",
      "@CODE@\n\nDa kommt ['10', '100', '25', '9'] raus."],
     ["Why does Python sort my prices wrongly?",
      "numbers are sorted wrong 100 before 25",
      "@CODE@\n\nThis gives ['10', '100', '25', '9']."],
     r'''
prices = ["10", "9", "100", "25"]
print(sorted(prices))
''', dict(output="['10', '100', '25', '9']"),
     "Die Werte sind Strings und werden Zeichen für Zeichen verglichen, und `\"1\"` kommt vor `\"2\"` und `\"9\"`. "
     "Sortiere nach dem Zahlenwert:",
     "The values are strings and are compared character by character, and `\"1\"` comes before `\"2\"` and `\"9\"`. "
     "Sort by the numeric value:",
     r'''
prices = ["10", "9", "100", "25"]
print(sorted(prices, key=int))  # ['9', '10', '25', '100']
print(sorted(int(p) for p in prices))  # [9, 10, 25, 100]
''',
     "`key=int` behält die Strings und vergleicht sie als Zahlen; willst du damit rechnen, wandelst du sie gleich um.",
     "`key=int` keeps the strings but compares them as numbers; if you want to calculate with them, convert them "
     "right away.")

_bug("bug_dict_changed_size",
     ["Warum bekomme ich RuntimeError: dictionary changed size during iteration?",
      "einträge aus dictionary in schleife löschen fehler",
      "@CODE@\n\nWie lösche ich die Einträge mit 0 richtig?"],
     ["Why do I get RuntimeError: dictionary changed size during iteration?",
      "deleting dictionary entries in a loop error",
      "@CODE@\n\nHow do I delete the entries with 0 correctly?"],
     r'''
stock = {"«Äpfel§apples»": 0, "«Birnen§pears»": 5, "«Kiwis§kiwis»": 0}
for item, amount in stock.items():
    if amount == 0:
        del stock[item]
''', dict(mode="raises", raises="RuntimeError: dictionary changed size during iteration"),
     "Während du über ein Dictionary läufst, darfst du keine Schlüssel hinzufügen oder löschen. Bau ein neues "
     "Dictionary oder lauf über eine Kopie der Einträge:",
     "While you iterate over a dictionary, you must not add or remove keys. Build a new dictionary or loop over a copy "
     "of the entries:",
     r'''
stock = {"«Äpfel§apples»": 0, "«Birnen§pears»": 5, "«Kiwis§kiwis»": 0}
stock = {item: amount for item, amount in stock.items() if amount > 0}
print(stock)  # «{'Birnen': 5}§{'pears': 5}»
''',
     "Alternativ geht `for item in list(stock):` mit `del`, weil `list()` die Schlüssel vorher kopiert.",
     "Alternatively, `for item in list(stock):` with `del` works because `list()` copies the keys first.")

_bug("bug_except_order",
     ["Warum landet mein Code immer im allgemeinen except-Block?",
      "spezielles except wird nie erreicht python",
      "@CODE@\n\nIch erwarte bei \"abc\" die Meldung \"keine Zahl\"."],
     ["Why does my code always end up in the general except block?",
      "specific except is never reached python",
      "@CODE@\n\nFor \"abc\" I expect the message \"not a number\"."],
     r'''
def parse(text):
    try:
        return int(text)
    except Exception:
        return "«Unbekannter Fehler§unknown error»"
    except ValueError:
        return "«keine Zahl§not a number»"


print(parse("abc"))
''', dict(output="«Unbekannter Fehler§unknown error»"),
     "Python nimmt den ersten passenden `except`-Block, und `Exception` passt auf fast jeden Fehler, auch auf "
     "`ValueError`. Die speziellere Ausnahme muss nach oben:",
     "Python takes the first matching `except` block, and `Exception` matches almost every error, including "
     "`ValueError`. The more specific exception has to go first:",
     r'''
def parse(text: str) -> int | str:
    try:
        return int(text)
    except ValueError:
        return "«keine Zahl§not a number»"
    except Exception:
        return "«Unbekannter Fehler§unknown error»"


print(parse("abc"))  # «keine Zahl§not a number»
''',
     "Ordne die Blöcke immer vom speziellsten zum allgemeinsten Fehler.",
     "Always order the blocks from the most specific to the most general error.")

_bug("bug_return_in_loop",
     ["Meine Funktion findet die negative Zahl in der Liste nicht.",
      "Warum prüft meine Schleife nur das erste Element?",
      "@CODE@\n\nDas gibt False aus, obwohl -2 drin ist."],
     ["My function doesn't find the negative number in the list.",
      "Why does my loop only check the first element?",
      "@CODE@\n\nThis prints False even though -2 is in there."],
     r'''
def has_negative(numbers):
    for n in numbers:
        if n < 0:
            return True
        else:
            return False


print(has_negative([3, 5, -2]))
''', dict(output="False"),
     "Das `return False` im `else` beendet die Funktion schon beim ersten Element, das nicht negativ ist. „Nichts "
     "gefunden“ steht erst nach der Schleife fest:",
     "The `return False` in the `else` ends the function at the first element that isn't negative. \"Nothing found\" "
     "is only certain after the loop:",
     r'''
def has_negative(numbers: list[int]) -> bool:
    for n in numbers:
        if n < 0:
            return True
    return False


print(has_negative([3, 5, -2]))  # True
print(any(n < 0 for n in [3, 5, -2]))  # True
''',
     "Kürzer erledigt das `any()` mit einem Generator-Ausdruck.",
     "`any()` with a generator expression does the same more briefly.")

_bug("bug_zero_is_falsy",
     ["Warum behandelt meine Funktion 0 Punkte wie keinen Wert?",
      "if not value ist bei 0 falsch",
      "@CODE@\n\nBei 0 kommt \"keine Punkte eingetragen\" raus, warum?"],
     ["Why does my function treat 0 points like no value?",
      "if not value is wrong for 0",
      "@CODE@\n\nFor 0 it says \"no points entered\", why?"],
     r'''
def describe(score=None):
    if not score:
        return "«keine Punkte eingetragen§no points entered»"
    return f"{score} «Punkte§points»"


print(describe(0))
''', dict(output="«keine Punkte eingetragen§no points entered»"),
     "`not score` ist auch bei 0 wahr, weil 0 in Python als falsch gilt, genau wie `None`, `\"\"` und leere Listen. "
     "Prüfe gezielt auf `None`:",
     "`not score` is also true for 0, because 0 counts as false in Python, just like `None`, `\"\"` and empty lists. "
     "Check specifically for `None`:",
     r'''
def describe(score: int | None = None) -> str:
    if score is None:
        return "«keine Punkte eingetragen§no points entered»"
    return f"{score} «Punkte§points»"


print(describe(0))  # «0 Punkte§0 points»
print(describe())  # «keine Punkte eingetragen§no points entered»
''',
     "`is None` trifft nur auf den fehlenden Wert zu, 0 bleibt eine gültige Punktzahl.",
     "`is None` only matches the missing value, so 0 stays a valid score.")

_bug("bug_is_vs_eq",
     ["Warum sind meine zwei gleichen Listen laut is verschieden?",
      "is oder == beim vergleich python",
      "@CODE@\n\nDas gibt verschieden aus, obwohl beide [1, 2, 3] sind."],
     ["Why are my two equal lists different according to is?",
      "is or == for comparison python",
      "@CODE@\n\nThis prints different even though both are [1, 2, 3]."],
     r'''
a = [1, 2, 3]
b = [1, 2, 3]
if a is b:
    print("«gleich§equal»")
else:
    print("«verschieden§different»")
''', dict(output="«verschieden§different»"),
     "`is` prüft, ob beide Namen auf dasselbe Objekt zeigen, `==` vergleicht die Inhalte. Hier sind es zwei "
     "verschiedene Listen mit gleichem Inhalt:",
     "`is` checks whether both names point to the same object, while `==` compares the contents. Here they are two "
     "different lists with the same content:",
     r'''
a = [1, 2, 3]
b = [1, 2, 3]
print(a == b)  # True
print(a is b)  # False
''',
     "Nimm `is` nur für den Vergleich mit Einzelobjekten wie `None`, sonst immer `==`.",
     "Use `is` only for comparisons with singletons like `None`, and `==` everywhere else.")

_bug("bug_integer_division",
     ["Mein Notendurchschnitt ist immer eine ganze Zahl, warum?",
      "durchschnitt wird abgerundet python",
      "@CODE@\n\nDa kommt 2 raus, es sollte 2.67 sein."],
     ["My grade average is always a whole number, why?",
      "average gets rounded down python",
      "@CODE@\n\nThis gives 2, it should be 2.67."],
     r'''
grades = [2, 3, 3]
average = sum(grades) // len(grades)
print(average)
''', dict(output="2"),
     "`//` ist die ganzzahlige Division und schneidet den Rest ab. Für den echten Durchschnitt brauchst du `/`:",
     "`//` is integer division and drops the remainder. For the real average you need `/`:",
     r'''
grades = [2, 3, 3]
average = sum(grades) / len(grades)
print(round(average, 2))  # 2.67
''',
     "`round(average, 2)` rundet für die Anzeige auf zwei Nachkommastellen.",
     "`round(average, 2)` rounds to two decimal places for display.")

_bug("bug_class_shared_list",
     ["Warum haben alle meine Objekte dieselbe Mitgliederliste?",
      "liste in klasse wird zwischen objekten geteilt",
      "@CODE@\n\nTeam B hat plötzlich auch Anna als Mitglied."],
     ["Why do all my objects have the same member list?",
      "list in a class is shared between objects",
      "@CODE@\n\nTeam B suddenly has Anna as a member too."],
     r'''
class Team:
    members = []

    def __init__(self, name):
        self.name = name

    def add(self, person):
        self.members.append(person)


a = Team("A")
b = Team("B")
a.add("Anna")
print(b.members)
''', dict(output="['Anna']"),
     "`members = []` steht direkt in der Klasse und ist damit ein Klassenattribut, das alle Objekte teilen. Leg die "
     "Liste in `__init__` für jedes Objekt neu an:",
     "`members = []` is written directly in the class, which makes it a class attribute shared by all objects. Create "
     "the list in `__init__` for each object:",
     r'''
class Team:
    def __init__(self, name: str) -> None:
        self.name = name
        self.members: list[str] = []

    def add(self, person: str) -> None:
        self.members.append(person)


a = Team("A")
b = Team("B")
a.add("Anna")
print(a.members, b.members)  # ['Anna'] []
''',
     "`self.members` gehört jetzt jedem Objekt einzeln.",
     "`self.members` now belongs to each object individually.")

_bug("bug_overwrite_file_loop",
     ["Warum steht in meiner Datei nur der letzte Name?",
      "datei enthält nur die letzte zeile python",
      "@CODE@\n\nAm Ende steht nur Lena in der Datei."],
     ["Why does my file only contain the last name?",
      "file only contains the last line python",
      "@CODE@\n\nIn the end, only Lena is in the file."],
     r'''
from pathlib import Path

for name in ["Anna", "Ben", "Lena"]:
    with open("names.txt", "w", encoding="utf-8") as f:
        f.write(name + "\n")

print(Path("names.txt").read_text(encoding="utf-8"))
''', dict(output="Lena"),
     "Modus `\"w\"` leert die Datei bei jedem Öffnen, und weil das Öffnen in der Schleife steht, überschreibt jeder "
     "Durchlauf den vorherigen. Öffne die Datei einmal vor der Schleife:",
     "Mode `\"w\"` empties the file every time it is opened, and because the opening is inside the loop, each pass "
     "overwrites the previous one. Open the file once before the loop:",
     r'''
from pathlib import Path

with open("names.txt", "w", encoding="utf-8") as f:
    for name in ["Anna", "Ben", "Lena"]:
        f.write(name + "\n")

print(Path("names.txt").read_text(encoding="utf-8").split())  # ['Anna', 'Ben', 'Lena']
''',
     "Willst du an eine bestehende Datei anhängen, nimmst du Modus `\"a\"`.",
     "If you want to add to an existing file, use mode `\"a\"`.")

_bug("bug_or_condition",
     ["Warum ist meine if-Bedingung mit or immer wahr?",
      "if antwort == ja or j funktioniert nicht",
      "@CODE@\n\nAuch bei nein geht es weiter."],
     ["Why is my if condition with or always true?",
      "if answer == yes or y doesn't work",
      "@CODE@\n\nIt continues even for no."],
     r'''
answer = "«nein§no»"
if answer == "«ja§yes»" or "«j§y»":
    print("«Okay, weiter geht's§Okay, carrying on»")
else:
    print("«Abbruch§Cancelled»")
''', dict(output="«Okay, weiter geht's§Okay, carrying on»"),
     "Python liest das als `(answer == \"ja\") or \"j\"`, und der nicht leere String ist immer wahr. Prüfe beide "
     "Werte ausdrücklich:",
     "Python reads this as `(answer == \"yes\") or \"y\"`, and the non-empty string is always true. Check both values "
     "explicitly:",
     r'''
answer = "«nein§no»"
if answer in ("«ja§yes»", "«j§y»"):
    print("«Okay, weiter geht's§Okay, carrying on»")
else:
    print("«Abbruch§Cancelled»")  # «Abbruch§Cancelled»
''',
     "`in` mit einem Tupel ist kürzer als `answer == \"a\" or answer == \"b\"` und genauso richtig.",
     "`in` with a tuple is shorter than `answer == \"a\" or answer == \"b\"` and just as correct.")

_bug("bug_range_index",
     ["Warum bekomme ich am Ende meiner Schleife einen IndexError?",
      "nachbarn vergleichen in liste index out of range",
      "@CODE@\n\nDie erste Ausgabe stimmt, dann stürzt es ab."],
     ["Why do I get an IndexError at the end of my loop?",
      "compare neighbors in a list index out of range",
      "@CODE@\n\nThe first output is right, then it crashes."],
     r'''
temps = [12, 15, 15, 18]
for i in range(len(temps)):
    if temps[i] == temps[i + 1]:
        print("«gleich bei§same at»", i)
''', dict(mode="raises", raises="IndexError: list index out of range"),
     "Im letzten Durchlauf ist `i` gleich 3, und `temps[i + 1]` greift auf `temps[4]` zu, das es nicht gibt. Die "
     "Schleife darf nur bis zum vorletzten Element laufen:",
     "In the last pass `i` is 3, and `temps[i + 1]` accesses `temps[4]`, which doesn't exist. The loop may only run up "
     "to the second-to-last element:",
     r'''
from itertools import pairwise

temps = [12, 15, 15, 18]
for i in range(len(temps) - 1):
    if temps[i] == temps[i + 1]:
        print("«gleich bei§same at»", i)  # «gleich bei§same at» 1

print([a == b for a, b in pairwise(temps)])  # [False, True, False]
''',
     "`itertools.pairwise()` liefert die Nachbarpaare direkt und vermeidet den Indexfehler ganz.",
     "`itertools.pairwise()` yields the neighboring pairs directly and avoids the index error entirely.")


# ============================================================================ Code erklären
_kat("erklaeren")

_explain("explain_comprehension_filter",
         ["Was macht dieser Code?",
          "Kannst du mir diese Zeile erklären?",
          "@CODE@\n\nIch verstehe die Zeile mit den eckigen Klammern nicht."],
         ["What does this code do?",
          "Can you explain this line to me?",
          "@CODE@\n\nI don't understand the line with the square brackets."],
         r'''
squares = [x ** 2 for x in range(10) if x % 2 == 0]
print(squares)
''',
         "Die List Comprehension geht die Zahlen 0 bis 9 durch, behält wegen `if x % 2 == 0` nur die geraden und "
         "quadriert diese mit `x ** 2`. Das Ergebnis ist eine neue Liste mit den Quadraten von 0, 2, 4, 6 und 8.",
         "The list comprehension goes through the numbers 0 to 9, keeps only the even ones because of "
         "`if x % 2 == 0` and squares them with `x ** 2`. The result is a new list with the squares of 0, 2, 4, 6 "
         "and 8.",
         output="[0, 4, 16, 36, 64]")

_explain("explain_zip_dict",
         ["Was macht dieser Code genau?",
          "Erklär mir bitte, was hier passiert:",
          "@CODE@\n\nWas macht zip hier?"],
         ["What exactly does this code do?",
          "Please explain what happens here:",
          "@CODE@\n\nWhat does zip do here?"],
         r'''
keys = ["name", "age", "city"]
values = ["Anna", 31, "«Köln§Boston»"]
person = dict(zip(keys, values))
print(person)
print(person["age"] + 1)
''',
         "`zip()` bildet Paare aus den Elementen an gleicher Position, also `(\"name\", \"Anna\")` und so weiter. "
         "`dict()` macht aus diesen Paaren ein Dictionary, und `person[\"age\"] + 1` liest das Alter und rechnet "
         "damit weiter.",
         "`zip()` builds pairs from the elements at the same position, such as `(\"name\", \"Anna\")`. `dict()` turns "
         "these pairs into a dictionary, and `person[\"age\"] + 1` reads the age and calculates with it.",
         output="{'name': 'Anna', 'age': 31, 'city': '«Köln§Boston»'}\n32")

_explain("explain_counter",
         ["Was macht dieser Code?",
          "Kannst du mir das Programm Schritt für Schritt erklären?",
          "@CODE@\n\nWofür ist Counter da?"],
         ["What does this code do?",
          "Can you explain this program step by step?",
          "@CODE@\n\nWhat is Counter for?"],
         r'''
from collections import Counter

text = "banana"
counts = Counter(text)
print(counts.most_common(2))
print(counts["n"], counts["z"])
''',
         "`Counter` zählt, wie oft jedes Zeichen im String vorkommt: dreimal `a`, zweimal `n` und einmal `b`. "
         "`most_common(2)` liefert die zwei häufigsten Zeichen mit ihrer Anzahl, und für Zeichen, die nicht "
         "vorkommen, wie `z`, gibt `Counter` 0 zurück statt eines Fehlers.",
         "`Counter` counts how often each character occurs in the string: `a` three times, `n` twice and `b` once. "
         "`most_common(2)` returns the two most frequent characters with their counts, and for characters that don't "
         "occur, such as `z`, `Counter` returns 0 instead of raising an error.",
         output="[('a', 3), ('n', 2)]\n2 0")

_explain("explain_slicing_step",
         ["Was bedeutet [::-2] in diesem Code?",
          "Was gibt dieser Code aus und warum?",
          "@CODE@\n\nIch verstehe die Doppelpunkte nicht."],
         ["What does [::-2] mean in this code?",
          "What does this code print and why?",
          "@CODE@\n\nI don't understand the colons."],
         r'''
word = "Python"
print(word[1:4])
print(word[::-2])
print(word[-3:])
''',
         "`[1:4]` nimmt die Zeichen an den Positionen 1 bis 3, das Ende ist nicht enthalten. `[::-2]` läuft mit "
         "Schrittweite -2 von hinten nach vorne und nimmt jedes zweite Zeichen, und `[-3:]` liefert die letzten drei "
         "Zeichen.",
         "`[1:4]` takes the characters at positions 1 to 3, because the end is not included. `[::-2]` walks from back "
         "to front with step -2 and takes every second character, and `[-3:]` returns the last three characters.",
         output="yth\nnhy\nhon")

_explain("explain_sorted_key",
         ["Was macht key=len in diesem Code?",
          "Kannst du erklären, wie hier sortiert wird?",
          "@CODE@\n\nWarum steht Ei vor Apfel?"],
         ["What does key=len do in this code?",
          "Can you explain how this sorts?",
          "@CODE@\n\nWhy does fig come before apple?"],
         r'''
words = [«"Banane", "Ei", "Apfel", "Kiwi"§"banana", "fig", "apple", "kiwi"»]
print(sorted(words, key=len))
print(sorted(words, key=len, reverse=True)[0])
''',
         "`key=len` sortiert die Wörter nach ihrer Länge statt alphabetisch, deshalb kommt das kürzeste zuerst. Weil "
         "die Sortierung stabil ist, behalten gleich lange Wörter ihre ursprüngliche Reihenfolge, und mit "
         "`reverse=True` steht das längste Wort vorne.",
         "`key=len` sorts the words by length instead of alphabetically, so the shortest one comes first. Because the "
         "sort is stable, words of the same length keep their original order, and with `reverse=True` the longest "
         "word comes first.",
         output="«['Ei', 'Kiwi', 'Apfel', 'Banane']\nBanane§['fig', 'kiwi', 'apple', 'banana']\nbanana»")

_explain("explain_dict_get_count",
         ["Was macht die Zeile mit get in diesem Code?",
          "Erklär mir dieses Programm:",
          "@CODE@\n\nWozu ist die 0 bei get?"],
         ["What does the line with get do in this code?",
          "Explain this program to me:",
          "@CODE@\n\nWhat is the 0 in get for?"],
         r'''
votes = ["«ja§yes»", "«nein§no»", "«ja§yes»", "«ja§yes»"]
result = {}
for vote in votes:
    result[vote] = result.get(vote, 0) + 1
print(result)
''',
         "Der Code zählt die Stimmen in einem Dictionary. `result.get(vote, 0)` liefert den bisherigen Zählerstand "
         "oder 0, wenn die Stimme zum ersten Mal vorkommt, und `+ 1` erhöht ihn; ohne die 0 gäbe es beim ersten "
         "Mal einen Fehler, weil `None + 1` nicht geht.",
         "The code counts the votes in a dictionary. `result.get(vote, 0)` returns the current count, or 0 if the "
         "vote appears for the first time, and `+ 1` increments it; without the 0 the first time would fail, because "
         "`None + 1` doesn't work.",
         output="«{'ja': 3, 'nein': 1}§{'yes': 3, 'no': 1}»")

_explain("explain_recursion",
         ["Was macht diese Funktion?",
          "Wie funktioniert diese rekursive Funktion?",
          "@CODE@\n\nWie kommt da 10 raus?"],
         ["What does this function do?",
          "How does this recursive function work?",
          "@CODE@\n\nHow does it end up with 10?"],
         r'''
def digit_sum(n: int) -> int:
    if n < 10:
        return n
    return n % 10 + digit_sum(n // 10)


print(digit_sum(1234))
print(digit_sum(7))
''',
         "Die Funktion berechnet die Quersumme: `n % 10` ist die letzte Ziffer und `n // 10` die Zahl ohne sie. Sie "
         "ruft sich mit der kürzeren Zahl selbst auf, bis nur noch eine Ziffer übrig ist, also 4 + 3 + 2 + 1 = 10.",
         "The function computes the digit sum: `n % 10` is the last digit and `n // 10` the number without it. It "
         "calls itself with the shorter number until only one digit is left, so 4 + 3 + 2 + 1 = 10.",
         output="10\n7")

_explain("explain_any_all",
         ["Was wird in diesem Code mit den Passwörtern geprüft?",
          "Kannst du mir erklären, was hier geprüft wird?",
          "@CODE@\n\nWas kommt da raus?"],
         ["What do any and all do in this code?",
          "Can you explain what is checked here?",
          "@CODE@\n\nWhat does it print?"],
         r'''
passwords = ["abc", "Sommer2024!", "12345678"]

print([any(c.isdigit() for c in p) for p in passwords])
print(all(len(p) >= 8 for p in passwords))
''',
         "Die erste Zeile prüft für jedes Passwort, ob es mindestens eine Ziffer enthält, und sammelt die Ergebnisse "
         "in einer Liste. Die zweite Zeile ist nur wahr, wenn alle Passwörter mindestens acht Zeichen lang sind, und "
         "`abc` ist zu kurz.",
         "The first line checks for each password whether it contains at least one digit and collects the results in "
         "a list. The second line is only true if all passwords are at least eight characters long, and `abc` is too "
         "short.",
         output="[False, True, True]\nFalse")

_explain("explain_walrus",
         ["Was bedeutet := in diesem Code?",
          "Was macht der Walross-Operator hier?",
          "@CODE@\n\nWas ist das für ein Zeichen?"],
         ["What does := mean in this code?",
          "What does the walrus operator do here?",
          "@CODE@\n\nWhat is that symbol?"],
         r'''
numbers = [4, 8, 15, 16, 23, 42]

if (count := len(numbers)) > 5:
    print(f"«Viele Zahlen§Many numbers»: {count}")

print([y for x in numbers if (y := x * 2) > 30])
''',
         "`:=` weist einen Wert zu und gibt ihn gleichzeitig zurück, so lässt sich `len(numbers)` in der Bedingung "
         "berechnen und danach als `count` weiterverwenden. In der Comprehension wird `x * 2` nur einmal berechnet "
         "und sowohl für den Vergleich als auch für das Ergebnis genutzt.",
         "`:=` assigns a value and returns it at the same time, so `len(numbers)` can be computed in the condition and "
         "reused afterwards as `count`. In the comprehension, `x * 2` is computed only once and used both for the "
         "comparison and the result.",
         output="«Viele Zahlen§Many numbers»: 6\n[32, 46, 84]")

_explain("explain_class",
         ["Was macht diese Klasse?",
          "Kannst du mir diesen Code mit der Klasse erklären?",
          "@CODE@\n\nWas passiert bei len(cart)?"],
         ["What does this class do?",
          "Can you explain this code with the class to me?",
          "@CODE@\n\nWhat happens with len(cart)?"],
         r'''
class Cart:
    def __init__(self) -> None:
        self.items: dict[str, float] = {}

    def add(self, name: str, price: float) -> None:
        self.items[name] = price

    def total(self) -> float:
        return sum(self.items.values())

    def __len__(self) -> int:
        return len(self.items)


cart = Cart()
cart.add("«Buch§book»", 12.5)
cart.add("«Stift§pen»", 1.5)
print(len(cart), cart.total())
''',
         "`Cart` ist ein kleiner Warenkorb, der die Artikel mit ihrem Preis in einem Dictionary speichert. `add()` "
         "legt einen Artikel ab, `total()` addiert alle Preise, und weil die Klasse `__len__` definiert, liefert "
         "`len(cart)` die Anzahl der Artikel.",
         "`Cart` is a small shopping cart that stores the items with their prices in a dictionary. `add()` stores an "
         "item, `total()` adds up all prices, and because the class defines `__len__`, `len(cart)` returns the number "
         "of items.",
         output="2 14.0")

_explain("explain_decorator",
         ["Was macht das @ über der Funktion in diesem Code?",
          "Erklär mir, was dieser Dekorator tut:",
          "@CODE@\n\nWarum steht da zweimal Hallo?"],
         ["What does the @ above the function do in this code?",
          "Explain what this decorator does:",
          "@CODE@\n\nWhy does it say hello twice?"],
         r'''
def twice(func):
    def wrapper(*args):
        func(*args)
        func(*args)
    return wrapper


@twice
def greet(name):
    print(f"«Hallo§Hello» {name}")


greet("Ben")
''',
         "`@twice` ersetzt `greet` durch die Funktion `wrapper`, die `twice` zurückgibt. Jeder Aufruf von `greet()` "
         "führt deshalb `wrapper` aus, und der ruft die ursprüngliche Funktion zweimal mit denselben Argumenten auf.",
         "`@twice` replaces `greet` with the function `wrapper` that `twice` returns. Every call to `greet()` therefore "
         "runs `wrapper`, which calls the original function twice with the same arguments.",
         output="«Hallo§Hello» Ben\n«Hallo§Hello» Ben")

_explain("explain_generator",
         ["Was macht yield in dieser Funktion?",
          "Kannst du mir diesen Generator erklären?",
          "@CODE@\n\nWarum kommt beim zweiten list() nichts mehr?"],
         ["What does yield do in this function?",
          "Can you explain this generator to me?",
          "@CODE@\n\nWhy is the second list() empty?"],
         r'''
def squares(limit: int):
    for n in range(1, limit + 1):
        yield n * n


gen = squares(4)
print(next(gen))
print(list(gen))
print(list(gen))
''',
         "`squares()` ist ein Generator, der die Quadratzahlen erst liefert, wenn sie abgefragt werden. `next()` holt "
         "den ersten Wert, `list()` den Rest, und danach ist der Generator erschöpft, deshalb ist die zweite Liste leer.",
         "`squares()` is a generator that only produces the square numbers when they are requested. `next()` gets the "
         "first value and `list()` the rest; after that the generator is exhausted, which is why the second list is "
         "empty.",
         output="1\n[4, 9, 16]\n[]")


# ============================================================================ Kleine Programme
_kat("programme")

_p("calculator",
   ["Schreib mir einen einfachen Taschenrechner in Python.",
    "taschenrechner programm python konsole",
    "Wie programmiere ich einen Rechner, der zwei Zahlen und einen Operator einliest?",
    "konsolen taschenrechner mit plus minus mal geteilt"],
   ["Write me a simple calculator in Python.",
    "calculator program python console",
    "How do I program a calculator that reads two numbers and an operator?",
    "console calculator with plus minus times divide"],
   r'''
import operator

OPERATIONS = {"+": operator.add, "-": operator.sub, "*": operator.mul, "/": operator.truediv}


def calculate(a: float, op: str, b: float) -> float:
    if op not in OPERATIONS:
        raise ValueError(op)
    return OPERATIONS[op](a, b)


def main() -> None:
    print("«Taschenrechner, z. B. 3 * 4 (leere Eingabe beendet)§Calculator, e.g. 3 * 4 (empty input quits)»")
    while True:
        try:
            line = input("> ").strip()
        except EOFError:
            break
        if not line:
            break
        try:
            a, op, b = line.split()
            result = calculate(float(a), op, float(b))
        except ValueError:
            print("«Format: Zahl Operator Zahl, erlaubt sind + - * /§Format: number operator number, allowed: + - * /»")
        except ZeroDivisionError:
            print("«Division durch null ist nicht erlaubt.§Division by zero is not allowed.»")
        else:
            print(f"= {result:.12g}")


if __name__ == "__main__":
    main()
''',
   "Das Dictionary ordnet jedem Zeichen die passende Funktion aus `operator` zu, so braucht es keine lange "
   "`if`-Kette. Ungültige Eingaben und die Division durch null fängt `try`/`except` ab, und `:.12g` zeigt bis zu "
   "zwölf gültige Stellen, lässt bei ganzen Ergebnissen das `.0` weg und blendet Rundungsreste wie bei `0.1 + 0.2` aus.",
   "The dictionary maps every symbol to the matching function from `operator`, so no long `if` chain is needed. "
   "`try`/`except` catches invalid input and division by zero, and `:.12g` shows up to twelve significant digits, "
   "drops the `.0` for whole results and hides rounding leftovers such as in `0.1 + 0.2`.",
   stdin="3 * 4\n10 / 0\n7 + x\n2.5 - 1\n1234567 * 1\n0.1 + 0.2\n\n",
   expect=["= 12\n", "«Division durch null§Division by zero»", "«Format:§Format:»", "= 1.5\n", "= 1234567\n",
           "= 0.3\n"],
   follow=[fu("Kann er auch Potenzen und den Rest einer Division?", "Can it also do powers and remainders?",
              r'''
import operator

OPERATIONS = {
    "+": operator.add,
    "-": operator.sub,
    "*": operator.mul,
    "/": operator.truediv,
    "**": operator.pow,
    "%": operator.mod,
}

print(OPERATIONS["**"](2, 10))  # 1024
print(OPERATIONS["%"](17, 5))  # 2
''',
              "Dafür ergänzt du nur zwei Einträge im Dictionary, der Rest des Programms bleibt gleich. `operator.pow` "
              "entspricht `**` und `operator.mod` dem Rest-Operator `%`.",
              "You only add two entries to the dictionary, and the rest of the program stays the same. `operator.pow` "
              "corresponds to `**` and `operator.mod` to the remainder operator `%`.")])

_p("guess_number",
   ["Programmiere ein Zahlenratespiel in Python.",
    "zahlen raten spiel python",
    "Der Computer denkt sich eine Zahl und ich muss sie erraten, wie programmiere ich das?",
    "ratespiel mit zu groß zu klein"],
   ["Program a number guessing game in Python.",
    "number guessing game python",
    "The computer picks a number and I have to guess it, how do I program that?",
    "guessing game with too high too low"],
   r'''
import random


def main() -> None:
    secret = random.randint(1, 100)
    attempts = 0
    print("«Ich denke mir eine Zahl zwischen 1 und 100.§I'm thinking of a number between 1 and 100.»")
    while True:
        text = input("«Dein Tipp: §Your guess: »").strip()
        if not text.isdecimal():
            print("«Bitte eine ganze Zahl eingeben.§Please enter a whole number.»")
            continue
        guess = int(text)
        attempts += 1
        if guess < secret:
            print("«Zu klein!§Too low!»")
        elif guess > secret:
            print("«Zu groß!§Too high!»")
        else:
            print(f"«Richtig! Du hast {attempts} Versuche gebraucht.§Correct! You needed {attempts} guesses.»")
            break


if __name__ == "__main__":
    main()
''',
   "`random.randint(1, 100)` wählt die geheime Zahl inklusive beider Grenzen, und die Schleife läuft, bis der Tipp "
   "stimmt. `isdecimal()` lässt nur Ziffern durch, die `int()` sicher umwandeln kann; `isdigit()` wäre dagegen auch "
   "bei Zeichen wie „²“ wahr, an denen `int()` scheitert.",
   "`random.randint(1, 100)` picks the secret number including both limits, and the loop runs until the guess is "
   "right. `isdecimal()` only lets through digits that `int()` can safely convert, whereas `isdigit()` would also "
   "be true for characters like \"²\" that make `int()` fail.",
   stdin="abc\n²\n" + "".join(f"{i}\n" for i in range(1, 101)),
   expect=["«Bitte eine ganze Zahl eingeben.§Please enter a whole number.»", "«Richtig!§Correct!»"],
   follow=[fu("Wie begrenze ich das Spiel auf sieben Versuche?", "How do I limit the game to seven guesses?",
              r'''
import random

secret = random.randint(1, 100)
for attempt in range(1, 8):
    guess = int(input(f"«Versuch§Guess» {attempt}/7: "))
    if guess == secret:
        print("«Richtig!§Correct!»")
        break
    print("«Zu klein!§Too low!»" if guess < secret else "«Zu groß!§Too high!»")
else:
    print(f"«Leider verloren, die Zahl war§You lost, the number was» {secret}.")
''',
              "Die for-Schleife läuft höchstens siebenmal, und ihr `else`-Zweig wird nur ausgeführt, wenn sie ohne "
              "`break` endet, also wenn kein Tipp gestimmt hat. Mit binärer Suche reichen sieben Versuche übrigens "
              "immer.",
              "The for loop runs at most seven times, and its `else` branch only runs if it ends without `break`, "
              "meaning no guess was right. With a binary search, seven guesses are always enough.",
              stdin="50\n25\n75\n12\n88\n62\n37\n")])

_p("todo_cli",
   ["Schreib eine To-do-Liste für die Konsole in Python.",
    "todo liste python programm",
    "Wie baue ich eine einfache Aufgabenliste mit Befehlen im Terminal?",
    "konsolen todo app python"],
   ["Write a console to-do list in Python.",
    "todo list python program",
    "How do I build a simple task list with commands in the terminal?",
    "console todo app python"],
   r'''
def main() -> None:
    todos: list[str] = []
    print("«Befehle: neu <text>, liste, fertig <nr>, ende§Commands: add <text>, list, done <no>, quit»")
    while True:
        command, _, argument = input("> ").strip().partition(" ")
        if command == "«neu§add»" and argument:
            todos.append(argument)
            print(f"«Hinzugefügt§Added»: {argument}")
        elif command == "«liste§list»":
            if not todos:
                print("«Keine Aufgaben.§No tasks.»")
            for number, todo in enumerate(todos, start=1):
                print(f"{number}. {todo}")
        elif command == "«fertig§done»" and argument.isdecimal() and 1 <= int(argument) <= len(todos):
            print(f"«Erledigt§Done»: {todos.pop(int(argument) - 1)}")
        elif command == "«ende§quit»":
            break
        else:
            print("«Unbekannter Befehl.§Unknown command.»")


if __name__ == "__main__":
    main()
''',
   "`partition(\" \")` trennt die Eingabe am ersten Leerzeichen in Befehl und Rest, sodass Aufgaben auch Leerzeichen "
   "enthalten dürfen. Bei `fertig` prüft das Programm, ob die Nummer gültig ist, bevor `pop()` die Aufgabe entfernt.",
   "`partition(\" \")` splits the input at the first space into command and rest, so tasks may contain spaces. For "
   "`done`, the program checks that the number is valid before `pop()` removes the task.",
   stdin="«neu Milch kaufen\nneu Hausaufgaben\nliste\nfertig 1\nfertig 9\nfertig ²\nliste\nende§add buy milk\nadd homework\nlist\ndone 1\ndone 9\ndone ²\nlist\nquit»\n",
   expect=["1. «Milch kaufen§buy milk»", "«Erledigt§Done»: «Milch kaufen§buy milk»", "«Unbekannter Befehl.§Unknown command.»"],
   follow=[fu("Wie speichere ich die Liste, damit sie beim nächsten Start noch da ist?",
              "How do I save the list so it's still there next time?",
              r'''
import json
from pathlib import Path

TODO_FILE = Path("todos.json")


def load_todos() -> list[str]:
    if TODO_FILE.exists():
        return json.loads(TODO_FILE.read_text(encoding="utf-8"))
    return []


def save_todos(todos: list[str]) -> None:
    TODO_FILE.write_text(json.dumps(todos, ensure_ascii=False, indent=2), encoding="utf-8")


todos = load_todos()
todos.append("«Milch kaufen§buy milk»")
save_todos(todos)
print(load_todos())  # «['Milch kaufen']§['buy milk']»
''',
              "Beim Start lädt `load_todos()` die Liste aus der JSON-Datei, und nach jeder Änderung schreibt "
              "`save_todos()` sie zurück. Im Programm rufst du `save_todos(todos)` nach `neu` und `fertig` auf.",
              "At startup `load_todos()` loads the list from the JSON file, and after every change `save_todos()` "
              "writes it back. In the program you call `save_todos(todos)` after `add` and `done`.")])

_p("password_generator",
   ["Wie programmiere ich einen sicheren Passwort-Generator?",
    "passwort generator python",
    "zufälliges sicheres passwort erzeugen",
    "Passwort mit Großbuchstaben, Zahlen und Sonderzeichen generieren"],
   ["How do I program a secure password generator?",
    "password generator python",
    "generate a random secure password",
    "generate a password with uppercase letters, digits and symbols"],
   r'''
import secrets
import string

SYMBOLS = "!@#$%&*?-_"


def generate_password(length: int = 16, use_symbols: bool = True) -> str:
    if length < 8:
        raise ValueError("«mindestens 8 Zeichen§at least 8 characters»")
    groups = [string.ascii_lowercase, string.ascii_uppercase, string.digits]
    if use_symbols:
        groups.append(SYMBOLS)
    alphabet = "".join(groups)
    while True:
        password = "".join(secrets.choice(alphabet) for _ in range(length))
        if all(any(char in group for char in password) for group in groups):
            return password


password = generate_password()
print(password)
print(len(password))  # 16
print(any(c.isdigit() for c in password) and any(c.isupper() for c in password))  # True
''',
   "`secrets.choice()` nutzt einen kryptografisch sicheren Zufall, anders als das Modul `random`, das für Passwörter "
   "zu vorhersagbar ist. Die Schleife würfelt neu, bis jede Zeichengruppe mindestens einmal vorkommt.",
   "`secrets.choice()` uses cryptographically secure randomness, unlike the `random` module, which is too "
   "predictable for passwords. The loop draws again until every character group appears at least once.")

_p("temperature",
   ["Schreib ein Programm, das Celsius in Fahrenheit umrechnet.",
    "temperatur umrechner python",
    "fahrenheit in celsius umrechnen python",
    "umrechnungstabelle celsius fahrenheit ausgeben"],
   ["Write a program that converts Celsius to Fahrenheit.",
    "temperature converter python",
    "convert fahrenheit to celsius python",
    "print a celsius fahrenheit conversion table"],
   r'''
def celsius_to_fahrenheit(celsius: float) -> float:
    return celsius * 9 / 5 + 32


def fahrenheit_to_celsius(fahrenheit: float) -> float:
    return (fahrenheit - 32) * 5 / 9


print(celsius_to_fahrenheit(100))
print(round(fahrenheit_to_celsius(98.6), 1))
for celsius in range(-10, 31, 10):
    print(f"{celsius:>4} °C = {celsius_to_fahrenheit(celsius):6.1f} °F")
# «Ausgabe§Output»:
# 212.0
# 37.0
#  -10 °C =   14.0 °F
#    0 °C =   32.0 °F
#   10 °C =   50.0 °F
#   20 °C =   68.0 °F
#   30 °C =   86.0 °F
''',
   "Die Formeln sind °F = °C · 9/5 + 32 und umgekehrt °C = (°F - 32) · 5/9. In der Tabelle sorgen `>4` und `6.1f` "
   "für bündige Spalten mit einer Nachkommastelle.",
   "The formulas are °F = °C · 9/5 + 32 and, the other way round, °C = (°F - 32) · 5/9. In the table, `>4` and "
   "`6.1f` produce aligned columns with one decimal place.",
   follow=[fu("Und wie frage ich den Wert beim Benutzer ab?", "And how do I ask the user for the value?",
              r'''
def celsius_to_fahrenheit(celsius: float) -> float:
    return celsius * 9 / 5 + 32


text = input("«Temperatur in °C: §Temperature in °C: »").replace(",", ".")
try:
    celsius = float(text)
except ValueError:
    print("«Das ist keine Zahl.§That's not a number.»")
else:
    print(f"{celsius:g} °C = {celsius_to_fahrenheit(celsius):.1f} °F")
''',
              "`replace(\",\", \".\")` erlaubt auch die deutsche Schreibweise mit Komma, und `float()` wandelt den "
              "Text in eine Zahl um. Ist die Eingabe ungültig, meldet das Programm es, statt abzustürzen.",
              "`replace(\",\", \".\")` also accepts a comma as the decimal separator, and `float()` converts the "
              "text to a number. If the input is invalid, the program says so instead of crashing.",
              stdin="21,5\n", expect=["21.5 °C = 70.7 °F"])])

_p("dice_simulation",
   ["Wie simuliere ich viele Würfe mit zwei Würfeln?",
    "würfel simulation python",
    "welche augensumme kommt bei zwei würfeln am häufigsten",
    "würfeln mit python und häufigkeiten zählen"],
   ["How do I simulate many rolls of two dice?",
    "dice simulation python",
    "which total is most common with two dice",
    "roll dice with python and count frequencies"],
   r'''
import random
from collections import Counter

ROLLS = 10_000


def roll(dice: int = 2) -> int:
    return sum(random.randint(1, 6) for _ in range(dice))


results = Counter(roll() for _ in range(ROLLS))
for total in range(2, 13):
    share = results[total] / ROLLS
    print(f"{total:>2}: {share:6.1%} {'#' * round(share * 100)}")

print(results.most_common(1)[0][0] in (6, 7, 8))  # True
''',
   "`Counter` zählt, wie oft jede Augensumme vorkommt, und die Balken aus `#` zeigen die Verteilung. Die 7 ist am "
   "häufigsten, weil sie sich auf sechs Arten würfeln lässt, die 2 und die 12 nur auf eine.",
   "`Counter` counts how often each total occurs, and the bars of `#` show the distribution. 7 is the most common "
   "total because it can be rolled in six ways, while 2 and 12 can only be rolled in one.",
   follow=[fu("Wie bekomme ich bei jedem Start dieselben Zufallszahlen?",
              "How do I get the same random numbers on every run?",
              r'''
import random

random.seed(42)
first = [random.randint(1, 6) for _ in range(5)]
random.seed(42)
second = [random.randint(1, 6) for _ in range(5)]
print(first == second)  # True
''',
              "`random.seed()` setzt den Startwert des Zufallsgenerators, danach kommt jedes Mal dieselbe Folge. Das "
              "ist praktisch für Tests und nachvollziehbare Simulationen.",
              "`random.seed()` sets the starting value of the random generator, after which you get the same sequence "
              "every time. That is handy for tests and reproducible simulations.")])

_p("log_analysis",
   ["Wie werte ich eine Logdatei mit Python aus?",
    "fehler in logdatei zählen python",
    "logfile analysieren und häufigste fehler finden",
    "Wie zähle ich INFO, WARNING und ERROR in einem Log?"],
   ["How do I analyze a log file with Python?",
    "count errors in a log file python",
    "analyze a logfile and find the most common errors",
    "How do I count INFO, WARNING and ERROR in a log?"],
   mit_dateien(r'''
import re
from collections import Counter
from pathlib import Path

LINE = re.compile(r"^\S+ \S+ (?P<level>INFO|WARNING|ERROR) (?P<message>.*)$")

levels: Counter[str] = Counter()
errors: Counter[str] = Counter()

for line in Path("server.log").read_text(encoding="utf-8").splitlines():
    match = LINE.match(line)
    if match is None:
        continue
    levels[match["level"]] += 1
    if match["level"] == "ERROR":
        errors[match["message"]] += 1

print(dict(levels))
for message, count in errors.most_common(3):
    print(f"{count}x {message}")
# «Ausgabe§Output»:
# {'INFO': 2, 'WARNING': 1, 'ERROR': 3}
# «2x Datenbank nicht erreichbar§2x database unreachable»
# «1x Zeitüberschreitung bei Anfrage§1x request timed out»
''', {"server.log": """
2024-05-01 10:00:01 INFO «Server gestartet§server started»
2024-05-01 10:05:12 WARNING «Speicher fast voll§memory almost full»
2024-05-01 10:07:45 ERROR «Datenbank nicht erreichbar§database unreachable»
«kaputte Zeile§broken line»
2024-05-01 10:08:02 INFO «Neuer Benutzer angemeldet§new user logged in»
2024-05-01 10:09:13 ERROR «Datenbank nicht erreichbar§database unreachable»
2024-05-01 10:15:00 ERROR «Zeitüberschreitung bei Anfrage§request timed out»
"""}, "Angenommen, `server.log` enthält:", "Suppose `server.log` contains:"),
   "Der reguläre Ausdruck zerlegt jede Zeile in Datum, Uhrzeit, Level und Meldung, Zeilen in anderem Format werden "
   "übersprungen. Zwei `Counter` zählen die Level und die Fehlermeldungen, `most_common(3)` liefert die häufigsten "
   "Fehler.",
   "The regular expression splits each line into date, time, level and message, and lines in a different format are "
   "skipped. Two `Counter` objects count the levels and the error messages, and `most_common(3)` returns the most "
   "common errors.")

_p("csv_stats",
   ["Wie berechne ich Statistiken aus einer CSV-Datei?",
    "summe und durchschnitt einer spalte in csv python",
    "csv auswerten ohne pandas",
    "umsatz pro produkt aus csv berechnen"],
   ["How do I compute statistics from a CSV file?",
    "sum and average of a csv column python",
    "analyze a csv without pandas",
    "compute revenue per product from a csv"],
   mit_dateien(r'''
import csv
import statistics
from collections import defaultdict

with open("«umsatz.csv§sales.csv»", newline="", encoding="utf-8") as file:
    rows = list(csv.DictReader(file))

amounts = [float(row["amount"]) for row in rows]
print(f"«Anzahl§Count»: {len(amounts)}")
print(f"«Summe§Total»: {sum(amounts):.2f}")
print(f"«Durchschnitt§Average»: {statistics.mean(amounts):.2f}")
print(f"Median: {statistics.median(amounts):.2f}")

by_product: defaultdict[str, float] = defaultdict(float)
for row in rows:
    by_product[row["product"]] += float(row["amount"])
for product, total in sorted(by_product.items(), key=lambda item: item[1], reverse=True):
    print(f"{product}: {total:.2f}")
# «Ausgabe§Output»:
# «Anzahl§Count»: 5
# «Summe§Total»: 45.40
# «Durchschnitt§Average»: 9.08
# Median: 9.80
# «Kaffee: 22.30§coffee: 22.30»
# «Kuchen: 15.00§cake: 15.00»
# «Tee: 8.10§tea: 8.10»
''', {"«umsatz.csv§sales.csv»": """
date,product,amount
2024-01-03,«Kaffee§coffee»,12.50
2024-01-03,«Tee§tea»,4.20
2024-01-04,«Kaffee§coffee»,9.80
2024-01-05,«Kuchen§cake»,15.00
2024-01-05,«Tee§tea»,3.90
"""}, "Angenommen, `umsatz.csv` enthält:", "Suppose `sales.csv` contains:"),
   "`csv.DictReader` liefert jede Zeile als Dictionary, und `statistics` berechnet Mittelwert und Median aus der "
   "Spalte `amount`. Das `defaultdict(float)` summiert die Beträge pro Produkt, sortiert wird absteigend nach Umsatz.",
   "`csv.DictReader` yields every row as a dictionary, and `statistics` computes the mean and median of the `amount` "
   "column. The `defaultdict(float)` sums the amounts per product, sorted by revenue in descending order.")

_p("file_renamer",
   ["Wie benenne ich viele Dateien auf einmal mit Python um?",
    "dateien durchnummerieren python",
    "fotos umbenennen mit fortlaufender nummer",
    "skript zum massenhaften umbenennen von dateien"],
   ["How do I rename many files at once with Python?",
    "number files sequentially python",
    "rename photos with a running number",
    "script for bulk renaming files"],
   mit_dateien(r'''
from pathlib import Path

PHOTO_SUFFIXES = {".jpg", ".jpeg"}


def rename_photos(folder: Path, prefix: str, dry_run: bool = True) -> list[tuple[str, str]]:
    photos = sorted(
        p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in PHOTO_SUFFIXES
    )
    plan = []
    for number, path in enumerate(photos, start=1):
        target = path.with_name(f"{prefix}_{number:03d}.jpg")
        if target.exists():
            raise FileExistsError(f"«Ziel existiert schon§target already exists»: {target.name}")
        plan.append((path.name, target.name))
        if not dry_run:
            path.rename(target)
    return plan


folder = Path("«fotos§photos»")
for old, new in rename_photos(folder, "«urlaub§holiday»"):
    print(f"{old} -> {new}")

rename_photos(folder, "«urlaub§holiday»", dry_run=False)
print(sorted(p.name for p in folder.iterdir()))
# «Ausgabe§Output»:
# IMG_0007.jpg -> «urlaub_001.jpg§holiday_001.jpg»
# IMG_0042.JPG -> «urlaub_002.jpg§holiday_002.jpg»
# IMG_0100.jpg -> «urlaub_003.jpg§holiday_003.jpg»
# «['notizen.txt', 'urlaub_001.jpg', 'urlaub_002.jpg', 'urlaub_003.jpg']§['holiday_001.jpg', 'holiday_002.jpg', 'holiday_003.jpg', 'notes.txt']»
''', {"«fotos§photos»/IMG_0042.JPG": "a", "«fotos§photos»/IMG_0007.jpg": "b", "«fotos§photos»/IMG_0100.jpg": "c",
        "«fotos§photos»/«notizen.txt§notes.txt»": "d"},
       "Angenommen, der Ordner `fotos` enthält:", "Suppose the folder `photos` contains:",
       zeige="IMG_0007.jpg\nIMG_0042.JPG\nIMG_0100.jpg\n«notizen.txt§notes.txt»"),
   "Der erste Aufruf mit `dry_run=True` zeigt nur, was passieren würde, erst der zweite benennt wirklich um. Andere "
   "Dateien bleiben unberührt, und existiert ein Zielname schon, bricht die Funktion ab, statt etwas zu überschreiben.",
   "The first call with `dry_run=True` only shows what would happen, and only the second one actually renames. "
   "Other files stay untouched, and if a target name already exists, the function stops instead of overwriting "
   "anything.")

_p("countdown_timer",
   ["Wie programmiere ich einen Countdown-Timer in Python?",
    "countdown im terminal python",
    "timer der jede sekunde runterzählt",
    "minuten und sekunden countdown anzeigen"],
   ["How do I program a countdown timer in Python?",
    "countdown in the terminal python",
    "timer that counts down every second",
    "show a minutes and seconds countdown"],
   r'''
import time


def countdown(seconds: int) -> None:
    for remaining in range(seconds, 0, -1):
        minutes, secs = divmod(remaining, 60)
        print(f"\r{minutes:02d}:{secs:02d}", end="", flush=True)
        time.sleep(1)
    print("\r«Zeit ist um!§Time's up!»")


if __name__ == "__main__":
    countdown(90)
''',
   "`divmod(remaining, 60)` zerlegt die Sekunden in Minuten und Restsekunden, `:02d` sorgt für zwei Stellen. Das `\\r` "
   "springt an den Zeilenanfang, sodass die Anzeige an derselben Stelle aktualisiert wird, und `flush=True` gibt sie "
   "sofort aus.",
   "`divmod(remaining, 60)` splits the seconds into minutes and remaining seconds, and `:02d` gives two digits. The "
   "`\\r` jumps back to the start of the line so the display updates in place, and `flush=True` prints it "
   "immediately.",
   mock="sleep", expect=["«Zeit ist um!§Time's up!»", "01:30"])

_p("rock_paper_scissors",
   ["Programmiere Schere, Stein, Papier gegen den Computer.",
    "schere stein papier python",
    "einfaches spiel gegen den computer python",
    "stein schere papier mit input"],
   ["Program rock, paper, scissors against the computer.",
    "rock paper scissors python",
    "simple game against the computer python",
    "rock paper scissors with input"],
   r'''
import random

BEATS = {"«schere§scissors»": "«papier§paper»", "«stein§rock»": "«schere§scissors»", "«papier§paper»": "«stein§rock»"}


def winner(player: str, computer: str) -> str:
    if player == computer:
        return "«Unentschieden§Draw»"
    return "«Du gewinnst§You win»" if BEATS[player] == computer else "«Computer gewinnt§Computer wins»"


def main() -> None:
    choices = list(BEATS)
    while True:
        player = input(f"{', '.join(choices)} «oder ende§or quit»: ").strip().lower()
        if player == "«ende§quit»":
            break
        if player not in BEATS:
            print("«Ungültige Wahl.§Invalid choice.»")
            continue
        computer = random.choice(choices)
        print(f"Computer: {computer} -> {winner(player, computer)}")


assert winner("«stein§rock»", "«schere§scissors»") == "«Du gewinnst§You win»"
assert winner("«stein§rock»", "«papier§paper»") == "«Computer gewinnt§Computer wins»"

if __name__ == "__main__":
    main()
''',
   "`BEATS` hält fest, was jede Wahl schlägt, damit reicht ein einziger Vergleich statt vieler `if`-Abfragen. Die "
   "beiden `assert`-Zeilen prüfen die Spiellogik, bevor das Spiel startet.",
   "`BEATS` records what each choice beats, so a single comparison replaces many `if` checks. The two `assert` lines "
   "check the game logic before the game starts.",
   stdin="«stein\npapier\nbanane\nende§rock\npaper\nbanana\nquit»\n", expect=["«Ungültige Wahl.§Invalid choice.»", "Computer: "])

_p("word_stats_cli",
   ["Schreib ein Programm, das Zeilen, Wörter und Zeichen einer Datei zählt.",
    "wc in python nachbauen",
    "wörter in einer textdatei zählen kommandozeile",
    "zeichen und zeilen einer datei zählen python"],
   ["Write a program that counts the lines, words and characters of a file.",
    "rebuild wc in python",
    "count words in a text file from the command line",
    "count characters and lines of a file python"],
   r'''
import argparse
from pathlib import Path


def stats(text: str) -> tuple[int, int, int]:
    return len(text.splitlines()), len(text.split()), len(text)


def main() -> None:
    parser = argparse.ArgumentParser(description="«Zählt Zeilen, Wörter und Zeichen.§Counts lines, words and characters.»")
    parser.add_argument("files", nargs="+", type=Path)
    args = parser.parse_args()
    for path in args.files:
        lines, words, chars = stats(path.read_text(encoding="utf-8"))
        print(f"{lines:>6} {words:>6} {chars:>6} {path}")


if __name__ == "__main__":
    main()
''',
   "`nargs=\"+\"` nimmt eine oder mehrere Dateien an, und `type=Path` macht daraus gleich `Path`-Objekte. Aufruf: "
   "`python3 wortzahl.py text.txt`, die Spalten sind Zeilen, Wörter und Zeichen.",
   "`nargs=\"+\"` accepts one or more files, and `type=Path` turns them into `Path` objects right away. Usage: "
   "`python3 wordcount.py text.txt`; the columns are lines, words and characters.",
   args=["text.txt"], files={"text.txt": "«Hallo Welt\nzweite Zeile hier§Hello world\nsecond line here»"},
   output="«     2      5     29 text.txt§     2      5     29 text.txt»")

_p("quiz",
   ["Wie programmiere ich ein kleines Quiz mit Punktestand?",
    "quiz programm python",
    "fragen stellen und antworten prüfen python",
    "quizspiel mit dictionary"],
   ["How do I program a small quiz with a score?",
    "quiz program python",
    "ask questions and check answers python",
    "quiz game with a dictionary"],
   r'''
QUESTIONS = {
    "«Wie viele Beine hat eine Spinne?§How many legs does a spider have?»": "8",
    "«Was ist 7 * 6?§What is 7 * 6?»": "42",
    "«Wie heißt die Hauptstadt von Frankreich?§What is the capital of France?»": "«paris§paris»",
}


def main() -> None:
    score = 0
    for question, answer in QUESTIONS.items():
        reply = input(question + " ").strip().lower()
        if reply == answer:
            print("«Richtig!§Correct!»")
            score += 1
        else:
            print(f"«Leider falsch, richtig ist§Sorry, the answer is» {answer}.")
    print(f"«Ergebnis§Score»: {score}/{len(QUESTIONS)}")


if __name__ == "__main__":
    main()
''',
   "Das Dictionary hält Fragen und richtige Antworten zusammen, und `strip().lower()` macht den Vergleich unabhängig "
   "von Leerzeichen und Großschreibung. Neue Fragen fügst du einfach als weiteren Eintrag hinzu.",
   "The dictionary keeps questions and correct answers together, and `strip().lower()` makes the comparison "
   "independent of spaces and capitalization. To add questions, just add more entries.",
   stdin="8\n41\nParis\n", expect=["«Ergebnis§Score»: 2/3", "«Leider falsch, richtig ist§Sorry, the answer is» 42."])


# ============================================================================ weitere Nachfragen
# Ergänzt Aufgaben aus den Abschnitten oben um typische zweite Fragen. Jede Antwort wird wie die
# Hauptantworten im Test ausgeführt und mit ihren Ausgabe-Kommentaren verglichen.

_nachfrage("str_case", fu(
    "Und wie prüfe ich, ob ein Text komplett großgeschrieben ist?", "And how do I check whether a text is all uppercase?",
    r'''
print("HALLO".isupper())  # True
print("Hallo".isupper())  # False
print("ABC 123!".isupper())  # True
''',
    "`isupper()` ist wahr, wenn alle Buchstaben großgeschrieben sind und mindestens einer vorkommt; Ziffern und "
    "Satzzeichen werden ignoriert. Das Gegenstück ist `islower()`.",
    "`isupper()` is true if all letters are uppercase and there is at least one letter; digits and punctuation are "
    "ignored. The counterpart is `islower()`."))

_nachfrage("str_strip", fu(
    "Und wie entferne ich alle Leerzeichen, auch die in der Mitte?", "And how do I remove all spaces, including those in the middle?",
    r'''
text = "  «Hallo   schöne  Welt§Hello   lovely  world»  "
print(text.replace(" ", ""))  # «HalloschöneWelt§Hellolovelyworld»
print(" ".join(text.split()))  # «Hallo schöne Welt§Hello lovely world»
''',
    "`replace(\" \", \"\")` löscht jedes Leerzeichen. `\" \".join(text.split())` behält dagegen einzelne Leerzeichen "
    "zwischen den Wörtern und entfernt nur die überzähligen.",
    "`replace(\" \", \"\")` deletes every space. `\" \".join(text.split())`, on the other hand, keeps single spaces "
    "between words and only removes the extra ones."))

_nachfrage("str_find", fu(
    "Und wenn ich alle Positionen eines Teilstrings brauche?", "And what if I need every position of a substring?",
    r'''
import re

text = "«ein Bein und ein Stein§a cat, a hat and a bat»"
word = "«ein§at»"
print([m.start() for m in re.finditer(re.escape(word), text)])  # «[0, 5, 13, 19]§[3, 10, 20]»
''',
    "`re.finditer()` liefert jeden Treffer mit Position, `re.escape()` sorgt dafür, dass Sonderzeichen im Suchtext "
    "wörtlich genommen werden. Treffer innerhalb anderer Wörter werden dabei mitgezählt.",
    "`re.finditer()` yields every match with its position, and `re.escape()` makes sure special characters in the "
    "search text are taken literally. Matches inside other words are counted too."))

_nachfrage("str_reverse", fu(
    "Und wie drehe ich die Reihenfolge der Wörter um?", "And how do I reverse the order of the words?",
    r'''
sentence = "«Python macht richtig Spaß§Python is really fun»"
print(" ".join(reversed(sentence.split())))  # «Spaß richtig macht Python§fun really is Python»
''',
    "`split()` zerlegt den Satz in Wörter, `reversed()` dreht deren Reihenfolge um und `join()` setzt sie wieder "
    "zusammen. Die Buchstaben in den Wörtern bleiben dabei unverändert.",
    "`split()` breaks the sentence into words, `reversed()` flips their order and `join()` puts them back together. "
    "The letters inside the words stay unchanged."))

_nachfrage("str_slicing", fu(
    "Was passiert, wenn der Index größer als der String ist?", "What happens if the index is larger than the string?",
    r'''
text = "Python"
print(repr(text[10:]))  # ''
print(text[2:100])  # thon

try:
    text[10]
except IndexError as error:
    print(error)  # string index out of range
''',
    "Ein einzelner Index außerhalb des Strings löst einen `IndexError` aus. Slices sind dagegen tolerant und kürzen "
    "die Grenzen einfach auf die vorhandene Länge.",
    "A single index outside the string raises an `IndexError`. Slices, on the other hand, are tolerant and simply "
    "clamp the limits to the available length."))

_nachfrage("list_basics", fu(
    "Wie füge ich ein Element nur hinzu, wenn es noch nicht in der Liste ist?",
    "How do I add an element only if it isn't in the list yet?",
    r'''
tags = ["python", "code"]
for tag in ["code", "tutorial"]:
    if tag not in tags:
        tags.append(tag)
print(tags)  # ['python', 'code', 'tutorial']
''',
    "`not in` prüft vor dem Anhängen, ob der Wert schon vorkommt. Bei sehr vielen Elementen ist ein `set` schneller, "
    "falls die Reihenfolge keine Rolle spielt.",
    "`not in` checks before appending whether the value is already there. With very many elements a `set` is faster, "
    "if the order doesn't matter."))

_nachfrage("list_search", fu(
    "Und wie finde ich alle Positionen eines Werts?", "And how do I find every position of a value?",
    r'''
colors = ["«rot§red»", "«grün§green»", "«blau§blue»", "«grün§green»"]
print([i for i, color in enumerate(colors) if color == "«grün§green»"])  # [1, 3]
''',
    "`enumerate()` liefert zu jedem Element den Index, und die Comprehension behält nur die Indizes der Treffer. Gibt "
    "es keinen Treffer, ist das Ergebnis eine leere Liste statt eines Fehlers.",
    "`enumerate()` provides the index of every element, and the comprehension keeps only the indices of the matches. "
    "If there is no match, the result is an empty list instead of an error."))

_nachfrage("list_copy", fu(
    "Wie prüfe ich, ob zwei Variablen auf dieselbe Liste zeigen?", "How do I check whether two variables point to the same list?",
    r'''
a = [1, 2, 3]
b = a
c = a.copy()
print(a is b, a is c)  # True False
print(a == c)  # True
''',
    "`is` vergleicht, ob es sich um dasselbe Objekt handelt, `==` nur, ob der Inhalt gleich ist. Eine Kopie hat "
    "gleichen Inhalt, ist aber ein anderes Objekt.",
    "`is` compares whether it is the same object, `==` only whether the content is equal. A copy has the same content "
    "but is a different object."))

_nachfrage("dict_basics", fu(
    "Wie prüfe ich, ob ein Schlüssel existiert?", "How do I check whether a key exists?",
    r'''
person = {"name": "Anna", "age": 31}
print("name" in person)  # True
print("email" in person)  # False
print("Anna" in person.values())  # True
''',
    "`in` prüft bei Dictionaries die Schlüssel und ist dabei sehr schnell. Willst du in den Werten suchen, nimmst du "
    "`in person.values()`.",
    "With dictionaries, `in` checks the keys and is very fast. To search the values, use `in person.values()`."))

_nachfrage("dict_iterate", fu(
    "Und wie gehe ich die Einträge sortiert nach Schlüssel durch?", "And how do I go through the entries sorted by key?",
    r'''
stock = {"«Kiwis§kiwis»": 0, "«Bananen§bananas»": 12, "«Orangen§oranges»": 5}
for item in sorted(stock, key=str.casefold):
    print(item, stock[item])
# «Ausgabe§Output»:
# «Bananen 12§bananas 12»
# «Kiwis 0§kiwis 0»
# «Orangen 5§oranges 5»
''',
    "`sorted(stock)` sortiert die Schlüssel, und `key=str.casefold` ignoriert dabei Groß- und Kleinschreibung. Die "
    "Werte holst du in der Schleife über den Schlüssel.",
    "`sorted(stock)` sorts the keys, and `key=str.casefold` ignores upper and lower case while doing so. You fetch "
    "the values inside the loop via the key."))

_nachfrage("dict_sort_by_value", fu(
    "Und wie bekomme ich nur die zwei Besten?", "And how do I get only the top two?",
    r'''
import heapq

scores = {"Anna": 82, "Ben": 95, "Lena": 78}
print(heapq.nlargest(2, scores.items(), key=lambda item: item[1]))  # [('Ben', 95), ('Anna', 82)]
''',
    "`heapq.nlargest(2, ...)` liefert die zwei Paare mit den höchsten Werten, ohne alles zu sortieren. Bei kleinen "
    "Dictionaries ist `sorted(...)[:2]` genauso gut.",
    "`heapq.nlargest(2, ...)` returns the two pairs with the highest values without sorting everything. For small "
    "dictionaries, `sorted(...)[:2]` is just as good."))

_nachfrage("dict_merge", fu(
    "Und wenn die Dictionaries verschachtelt sind?", "And what if the dictionaries are nested?",
    r'''
def deep_merge(base: dict, override: dict) -> dict:
    result = dict(base)
    for key, value in override.items():
        if isinstance(value, dict) and isinstance(result.get(key), dict):
            result[key] = deep_merge(result[key], value)
        else:
            result[key] = value
    return result


defaults = {"window": {"width": 800, "height": 600}, "theme": "light"}
user = {"window": {"width": 1024}}
print(deep_merge(defaults, user))  # {'window': {'width': 1024, 'height': 600}, 'theme': 'light'}
''',
    "`|` und `update()` ersetzen verschachtelte Dictionaries komplett, die Höhe ginge also verloren. `deep_merge()` "
    "geht rekursiv in jede Ebene und überschreibt nur die Werte, die wirklich angegeben sind.",
    "`|` and `update()` replace nested dictionaries completely, so the height would be lost. `deep_merge()` goes into "
    "every level recursively and only overwrites the values that are actually given."))

_nachfrage("set_basics", fu(
    "Kann ich mit einem Set Duplikate aus einer Liste entfernen?", "Can I use a set to remove duplicates from a list?",
    r'''
numbers = [3, 1, 3, 2, 1]
print(sorted(set(numbers)))  # [1, 2, 3]
print(list(dict.fromkeys(numbers)))  # [3, 1, 2]
''',
    "Ja, `set()` entfernt Duplikate, verliert aber die Reihenfolge, deshalb sortiert das Beispiel danach. Soll die "
    "ursprüngliche Reihenfolge bleiben, nimmst du `dict.fromkeys()`.",
    "Yes, `set()` removes duplicates but loses the order, which is why the example sorts afterwards. If the original "
    "order should stay, use `dict.fromkeys()`."))

_nachfrage("dict_comprehension", fu(
    "Kann ich dabei auch filtern?", "Can I filter at the same time?",
    r'''
words = [«"Haus", "Baum", "Fenster", "Tür"§"house", "tree", "window", "door"»]
print({word: len(word) for word in words if len(word) > 4})  # «{'Fenster': 7}§{'house': 5, 'window': 6}»
''',
    "Ein `if` am Ende nimmt nur die Wörter auf, die die Bedingung erfüllen. Schlüssel und Wert vor dem `for` bleiben "
    "unverändert.",
    "An `if` at the end only includes the words that meet the condition. The key and value before the `for` stay the "
    "same."))

_nachfrage("func_basics", fu(
    "Was gibt eine Funktion ohne return zurück?", "What does a function without return give back?",
    r'''
def greet(name: str) -> None:
    print(f"«Hallo§Hello», {name}!")


result = greet("Ben")
print(result)  # None
''',
    "Ohne `return` gibt jede Funktion automatisch `None` zurück. Solche Funktionen erledigen eine Aufgabe wie eine "
    "Ausgabe, liefern aber keinen Wert, mit dem du weiterrechnen kannst.",
    "Without `return`, every function automatically returns `None`. Such functions do a job like printing but don't "
    "produce a value you can keep calculating with."))

_nachfrage("class_basics", fu(
    "Wie gebe ich das Objekt lesbar mit print aus?", "How do I print the object in a readable way?",
    r'''
class BankAccount:
    def __init__(self, owner: str, balance: float = 0.0) -> None:
        self.owner = owner
        self.balance = balance

    def __repr__(self) -> str:
        return f"BankAccount(owner={self.owner!r}, balance={self.balance:.2f})"


print(BankAccount("Anna", 75.5))  # BankAccount(owner='Anna', balance=75.50)
''',
    "`__repr__` legt fest, wie das Objekt bei `print()` und in Listen dargestellt wird, statt `<__main__...>`. `!r` "
    "setzt den Namen mit Anführungszeichen ein, wie Python es selbst bei Strings macht.",
    "`__repr__` defines how the object is shown by `print()` and in lists instead of `<__main__...>`. `!r` inserts the "
    "name with quotes, just as Python itself does for strings."))

_nachfrage("inheritance", fu(
    "Wie prüfe ich, ob eine Klasse von einer anderen erbt?", "How do I check whether a class inherits from another?",
    r'''
class Animal:
    pass


class Dog(Animal):
    pass


print(issubclass(Dog, Animal))  # True
print(isinstance(Dog(), Animal))  # True
print([cls.__name__ for cls in Dog.__mro__])  # ['Dog', 'Animal', 'object']
''',
    "`issubclass()` prüft Klassen, `isinstance()` Objekte. `__mro__` zeigt die Reihenfolge, in der Python Methoden in "
    "den Klassen sucht.",
    "`issubclass()` checks classes and `isinstance()` objects. `__mro__` shows the order in which Python looks up "
    "methods in the classes."))

_nachfrage("property_basic", fu(
    "Wie mache ich ein Attribut nur lesbar?", "How do I make an attribute read-only?",
    r'''
class Circle:
    def __init__(self, radius: float) -> None:
        self._radius = radius

    @property
    def radius(self) -> float:
        return self._radius


c = Circle(2)
print(c.radius)  # 2
try:
    c.radius = 5
except AttributeError:
    print("«nur lesbar§read-only»")  # «nur lesbar§read-only»
''',
    "Eine `@property` ohne Setter lässt sich lesen, aber nicht zuweisen; der Versuch löst einen `AttributeError` aus. "
    "Der eigentliche Wert liegt intern in `_radius`.",
    "A `@property` without a setter can be read but not assigned; trying to do so raises an `AttributeError`. The "
    "actual value is kept internally in `_radius`."))

_nachfrage("try_except", fu(
    "Wie gebe ich die eigentliche Fehlermeldung mit aus?", "How do I print the actual error message too?",
    r'''
try:
    int("«zwölf§twelve»")
except ValueError as error:
    print(type(error).__name__)  # ValueError
    print(error)  # «invalid literal for int() with base 10: 'zwölf'§invalid literal for int() with base 10: 'twelve'»
''',
    "Mit `as error` bekommst du das Ausnahmeobjekt, dessen Text die genaue Meldung enthält. `type(error).__name__` "
    "liefert den Namen des Fehlertyps.",
    "With `as error` you get the exception object, whose text contains the exact message. `type(error).__name__` "
    "gives the name of the error type."))

_nachfrage("custom_exception", fu(
    "Wie baue ich mehrere eigene Fehler, die zusammengehören?", "How do I build several custom errors that belong together?",
    r'''
class ShopError(Exception):
    """«Basis für alle Fehler im Shop.§Base for all shop errors.»"""


class OutOfStockError(ShopError):
    pass


class PaymentError(ShopError):
    pass


try:
    raise OutOfStockError("«Artikel ausverkauft§item sold out»")
except ShopError as error:
    print(type(error).__name__, error)  # «OutOfStockError Artikel ausverkauft§OutOfStockError item sold out»
''',
    "Eine gemeinsame Basisklasse erlaubt dem Aufrufer, alle Shop-Fehler mit einem einzigen `except ShopError` "
    "abzufangen. Wer genauer reagieren will, fängt gezielt `OutOfStockError` oder `PaymentError`.",
    "A shared base class lets the caller catch all shop errors with a single `except ShopError`. Code that needs to "
    "react more precisely catches `OutOfStockError` or `PaymentError` specifically."))

_nachfrage("json_dump_load", fu(
    "Was mache ich, wenn die Datei beim ersten Start noch nicht existiert?",
    "What do I do if the file doesn't exist yet on the first run?",
    r'''
import json
from pathlib import Path


def load_settings(path: Path) -> dict:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {"theme": "light"}


print(load_settings(Path("«gibt_es_nicht.json§missing.json»")))  # {'theme': 'light'}
''',
    "Fehlt die Datei, fängt `except FileNotFoundError` das ab und gibt Standardwerte zurück. Ist die Datei kaputt, "
    "würde `json.loads()` einen `json.JSONDecodeError` auslösen, den du bei Bedarf ebenso abfängst.",
    "If the file is missing, `except FileNotFoundError` catches it and returns defaults. If the file is broken, "
    "`json.loads()` would raise a `json.JSONDecodeError`, which you can catch the same way if needed."))

_nachfrage("csv_write", fu(
    "Wie hänge ich eine Zeile an eine bestehende CSV-Datei an?", "How do I append a row to an existing CSV file?",
    r'''
import csv

with open("«personen.csv§people.csv»", "a", newline="", encoding="utf-8") as file:
    csv.writer(file).writerow(["Lena", "«Ulm§Austin»"])

with open("«personen.csv§people.csv»", encoding="utf-8") as file:
    print(file.read().splitlines())  # «['name,city', 'Anna,Köln', 'Ben,Bonn', 'Lena,Ulm']§['name,city', 'Anna,Boston', 'Ben,Denver', 'Lena,Austin']»
''',
    "Modus `\"a\"` hängt am Dateiende an, und `writerow()` schreibt eine einzelne Zeile. Die Kopfzeile schreibst du "
    "dabei nicht noch einmal.",
    "Mode `\"a\"` appends to the end of the file, and `writerow()` writes a single row. You don't write the header "
    "line again.",
    files={"«personen.csv§people.csv»": "name,city\nAnna,«Köln§Boston»\nBen,«Bonn§Denver»"}))

_nachfrage("regex_findall", fu(
    "Wie finde ich alle E-Mail-Adressen in einem Text?", "How do I find all email addresses in a text?",
    r'''
import re

text = "«Schreib an info@example.com oder an support@example.org.§Write to info@example.com or support@example.org.»"
emails = re.findall(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+", text)
print(emails)  # ['info@example.com', 'support@example.org']
''',
    "Das Muster sucht Zeichen vor dem `@`, dann einen Domainnamen mit mindestens einem Punkt. Für eine strenge "
    "Prüfung, ob eine Adresse wirklich existiert, reicht ein regulärer Ausdruck nicht, aber zum Herausfiltern genügt "
    "er.",
    "The pattern looks for characters before the `@`, then a domain name with at least one dot. A regular expression "
    "can't strictly verify that an address exists, but it is good enough for extracting addresses."))

_nachfrage("regex_sub", fu(
    "Kann ich beim Ersetzen eine Funktion benutzen?", "Can I use a function for the replacement?",
    r'''
import re

prices = "«Kaffee 3 Euro, Kuchen 4 Euro§coffee 3 dollars, cake 4 dollars»"
print(re.sub(r"\d+", lambda m: str(int(m.group()) * 2), prices))  # «Kaffee 6 Euro, Kuchen 8 Euro§coffee 6 dollars, cake 8 dollars»
''',
    "Statt eines Ersatztexts bekommt `re.sub()` eine Funktion, die für jeden Treffer das Match-Objekt erhält und den "
    "neuen Text zurückgibt. Hier wird so jede Zahl verdoppelt.",
    "Instead of a replacement text, `re.sub()` takes a function that receives the match object for every hit and "
    "returns the new text. Here that doubles every number."))

_nachfrage("zoneinfo", fu(
    "Welche Zeitzonen-Namen kann ich verwenden?", "Which time zone names can I use?",
    r'''
from zoneinfo import available_timezones

zones = available_timezones()
print("Europe/Berlin" in zones, "America/New_York" in zones)  # True True
print(len(zones) > 300)  # True
''',
    "`available_timezones()` liefert alle Namen der IANA-Datenbank im Format `Kontinent/Stadt`. Windows bringt diese "
    "Datenbank nicht mit, dort installierst du sie mit `python -m pip install tzdata`.",
    "`available_timezones()` returns all names from the IANA database in the format `Continent/City`. Windows doesn't "
    "ship this database, so install it there with `python -m pip install tzdata`."))

_nachfrage("sorted_key", fu(
    "Und wie sortiere ich absteigend nach dem Namen?", "And how do I sort by name in descending order?",
    r'''
people = [{"name": "Anna", "age": 31}, {"name": "Ben", "age": 25}, {"name": "Lena", "age": 28}]
by_name = sorted(people, key=lambda p: p["name"], reverse=True)
print([p["name"] for p in by_name])  # ['Lena', 'Ben', 'Anna']
''',
    "`reverse=True` dreht die Sortierung um, der `key` bleibt derselbe. So kannst du nach jedem beliebigen Feld auf- "
    "oder absteigend sortieren.",
    "`reverse=True` flips the sort order while the `key` stays the same. That way you can sort by any field in "
    "ascending or descending order."))

_nachfrage("counter_most_common", fu(
    "Kann ich zwei Counter zusammenzählen?", "Can I add two counters together?",
    r'''
from collections import Counter

monday = Counter({"«Kaffee§coffee»": 3, "«Tee§tea»": 1})
tuesday = Counter({"«Kaffee§coffee»": 2, "«Kakao§cocoa»": 4})
print(monday + tuesday)  # «Counter({'Kaffee': 5, 'Kakao': 4, 'Tee': 1})§Counter({'coffee': 5, 'cocoa': 4, 'tea': 1})»
print(tuesday - monday)  # «Counter({'Kakao': 4})§Counter({'cocoa': 4})»
''',
    "`+` addiert die Zählerstände, `-` zieht sie ab und lässt dabei Einträge mit 0 oder weniger weg. Die Ausgabe ist "
    "nach Häufigkeit sortiert.",
    "`+` adds the counts and `-` subtracts them, dropping entries with zero or less. The output is sorted by "
    "frequency."))

_nachfrage("namedtuple", fu(
    "Kann ich ein Feld in einem namedtuple ändern?", "Can I change a field in a namedtuple?",
    r'''
from collections import namedtuple

Point = namedtuple("Point", ["x", "y"])
p = Point(3, 4)
moved = p._replace(x=10)
print(p, moved)  # Point(x=3, y=4) Point(x=10, y=4)
''',
    "Nein, ein `namedtuple` ist unveränderlich, `p.x = 10` gäbe einen `AttributeError`. `_replace()` liefert stattdessen "
    "eine Kopie mit dem geänderten Feld.",
    "No, a `namedtuple` is immutable, so `p.x = 10` would raise an `AttributeError`. `_replace()` returns a copy with "
    "the changed field instead."))

_nachfrage("decorator_basic", fu(
    "Wofür genau ist functools.wraps gut?", "What exactly is functools.wraps for?",
    r'''
import functools


def plain(func):
    def wrapper(*args, **kwargs):
        return func(*args, **kwargs)
    return wrapper


def wrapped(func):
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        return func(*args, **kwargs)
    return wrapper


@plain
def first() -> None:
    """«Erste Funktion.§First function.»"""


@wrapped
def second() -> None:
    """«Zweite Funktion.§Second function.»"""


print(first.__name__, first.__doc__)  # wrapper None
print(second.__name__, second.__doc__)  # «second Zweite Funktion.§second Second function.»
''',
    "Ohne `wraps` trägt die dekorierte Funktion den Namen `wrapper` und verliert ihren Docstring, was Fehlermeldungen "
    "und `help()` verwirrend macht. `functools.wraps` kopiert Name, Docstring und weitere Angaben vom Original.",
    "Without `wraps`, the decorated function is named `wrapper` and loses its docstring, which makes error messages "
    "and `help()` confusing. `functools.wraps` copies the name, docstring and other details from the original."))

_nachfrage("unittest_basic", fu(
    "Wie starte ich alle Tests eines Projekts?", "How do I run all the tests of a project?",
    sh('''
python3 -m unittest discover -v
python3 -m unittest test_word_count.WordCountTest.test_empty_string
'''),
    "`discover` sucht im aktuellen Ordner alle Dateien, deren Name mit `test` beginnt, und `-v` zeigt jeden Test "
    "einzeln. Mit Modul, Klasse und Methode, hier für eine Datei `test_word_count.py`, startest du gezielt einen "
    "einzelnen Test.",
    "`discover` finds all files in the current folder whose names start with `test`, and `-v` lists every test "
    "individually. With module, class and method, here for a file `test_word_count.py`, you run one specific test."))

_nachfrage("pytest_basic", fu(
    "Wie führe ich nur bestimmte Tests aus?", "How do I run only certain tests?",
    sh('''
python3 -m pytest -v
python3 -m pytest «test_rechner.py§test_calculator.py»::test_add
python3 -m pytest -k divide
'''),
    "`-v` zeigt jeden Test mit Ergebnis, `datei::funktion` startet genau einen Test und `-k divide` alle Tests, deren "
    "Name `divide` enthält. Mit `-x` bricht pytest beim ersten Fehler ab.",
    "`-v` shows every test with its result, `file::function` runs exactly one test and `-k divide` all tests whose "
    "names contain `divide`. With `-x` pytest stops at the first failure."))

_nachfrage("venv", fu(
    "Wie lösche ich eine virtuelle Umgebung wieder?", "How do I delete a virtual environment again?",
    sh('''
deactivate
rm -rf .venv
'''),
    "Eine virtuelle Umgebung ist nur ein Ordner, du deaktivierst sie und löschst den Ordner. Mit `requirements.txt` "
    "kannst du sie jederzeit neu aufbauen.",
    "A virtual environment is just a folder, so you deactivate it and delete the folder. With a `requirements.txt` "
    "you can rebuild it at any time."))

_nachfrage("pip_install", fu(
    "Wie installiere ich eine bestimmte Version eines Pakets?", "How do I install a specific version of a package?",
    sh('''
python -m pip install "requests==2.31.0"
python -m pip install "requests>=2.28,<3"
'''),
    "`==` legt eine exakte Version fest, `>=` und `<` einen erlaubten Bereich. Die Anführungszeichen verhindern, dass "
    "die Shell `<` und `>` als Umleitung versteht.",
    "`==` pins an exact version, while `>=` and `<` allow a range. The quotes stop the shell from treating `<` and `>` "
    "as redirections."))

_nachfrage("asyncio_gather", fu(
    "Was passiert, wenn eine der Aufgaben einen Fehler wirft?", "What happens if one of the tasks raises an error?",
    r'''
import asyncio


async def job(n: int) -> int:
    await asyncio.sleep(0.01)
    if n == 2:
        raise ValueError("«kaputt§broken»")
    return n * 10


async def main() -> None:
    results = await asyncio.gather(job(1), job(2), job(3), return_exceptions=True)
    print(results)  # «[10, ValueError('kaputt'), 30]§[10, ValueError('broken'), 30]»


asyncio.run(main())
''',
    "Normalerweise gibt `gather()` den ersten Fehler sofort weiter. Mit `return_exceptions=True` landen Ausnahmen "
    "stattdessen in der Ergebnisliste, und die übrigen Aufgaben liefern trotzdem ihre Ergebnisse.",
    "Normally `gather()` passes on the first error immediately. With `return_exceptions=True`, exceptions end up in "
    "the result list instead, and the other tasks still deliver their results."))

_nachfrage("err_keyerror", fu(
    "Und wie greife ich sicher auf verschachtelte Schlüssel zu?", "And how do I safely access nested keys?",
    r'''
user = {"name": "Ben", "address": {"city": "«Bonn§Denver»"}}
print(user.get("address", {}).get("city"))  # «Bonn§Denver»
print(user.get("contact", {}).get("email", "-"))  # -
''',
    "Jedes `get()` mit einem leeren Dictionary als Standard hält die Kette am Laufen, auch wenn eine Ebene fehlt. Am "
    "Ende liefert der letzte Standardwert das Ergebnis für fehlende Daten.",
    "Each `get()` with an empty dictionary as default keeps the chain going even if a level is missing. At the end, "
    "the last default provides the result for missing data."))

_nachfrage("err_modulenotfound", fu(
    "Wie sehe ich, welche Pakete in meiner Umgebung installiert sind?", "How do I see which packages are installed in my environment?",
    sh('''
python3 -m pip list
python3 -m pip show requests
'''),
    "`pip list` zeigt alle Pakete der Umgebung, zu der dieses Python gehört. `pip show` nennt Version und "
    "Speicherort eines Pakets, und fehlt es, meldet pip eine Warnung.",
    "`pip list` shows all packages of the environment this Python belongs to. `pip show` gives the version and "
    "location of a package, and if it is missing, pip prints a warning."))

_nachfrage("bug_input_concat", fu(
    "Und was passiert, wenn jemand keine Zahl eingibt?", "And what happens if someone doesn't enter a number?",
    r'''
def read_number(prompt: str) -> float:
    while True:
        try:
            return float(input(prompt).replace(",", "."))
        except ValueError:
            print("«Bitte eine Zahl eingeben.§Please enter a number.»")


a = read_number("«Erste Zahl: §First number: »")
b = read_number("«Zweite Zahl: §Second number: »")
print("«Summe§Sum»:", a + b)
''',
    "Ohne Prüfung bricht `float()` mit einem `ValueError` ab. `read_number()` fragt so lange nach, bis die Eingabe "
    "eine Zahl ist, und akzeptiert dabei auch ein Komma.",
    "Without a check, `float()` stops with a `ValueError`. `read_number()` keeps asking until the input is a number "
    "and also accepts a comma.",
    stdin="fünf\n5\n3,5\n", expect=["«Bitte eine Zahl eingeben.§Please enter a number.»", "«Summe§Sum»: 8.5"]))

_nachfrage("bug_float_equality", fu(
    "Und wie zeige ich das Ergebnis schön gerundet an?", "And how do I display the result nicely rounded?",
    r'''
total = 0.1 + 0.2
print(f"{total:.2f}")  # 0.30
print(round(total, 2) == 0.3)  # True
''',
    "Für die Anzeige reicht ein f-String mit `:.2f`, der Wert selbst bleibt dabei unverändert. `round(total, 2)` "
    "liefert eine gerundete Zahl, die sich hier auch mit `0.3` vergleichen lässt.",
    "For display, an f-string with `:.2f` is enough, while the value itself stays unchanged. `round(total, 2)` returns "
    "a rounded number, which here also compares equal to `0.3`."))

_nachfrage("bug_off_by_one", fu(
    "Und wie addiere ich nur die geraden Zahlen bis 10?", "And how do I add only the even numbers up to 10?",
    r'''
print(sum(range(2, 11, 2)))  # 30
print(sum(n for n in range(1, 11) if n % 2 == 0))  # 30
''',
    "`range(2, 11, 2)` zählt in Zweierschritten 2, 4, 6, 8 und 10. Die zweite Variante filtert dieselben Zahlen mit "
    "einer Bedingung heraus.",
    "`range(2, 11, 2)` counts in steps of two: 2, 4, 6, 8 and 10. The second version filters out the same numbers "
    "with a condition."))

_nachfrage("explain_comprehension_filter", fu(
    "Wie sähe das als normale Schleife aus?", "What would that look like as a normal loop?",
    r'''
squares = []
for x in range(10):
    if x % 2 == 0:
        squares.append(x ** 2)
print(squares)  # [0, 4, 16, 36, 64]
''',
    "Die Schleife macht Schritt für Schritt dasselbe wie die Comprehension: durchlaufen, filtern, umwandeln, anhängen. "
    "Bei einfachen Fällen ist die Comprehension kürzer, bei komplizierter Logik die Schleife oft lesbarer.",
    "The loop does the same as the comprehension step by step: iterate, filter, transform, append. For simple cases "
    "the comprehension is shorter; for complex logic the loop is often more readable."))

_nachfrage("explain_zip_dict", fu(
    "Was passiert, wenn die Listen unterschiedlich lang sind?", "What happens if the lists have different lengths?",
    r'''
keys = ["name", "age", "city"]
values = ["Anna", 31]
print(dict(zip(keys, values)))  # {'name': 'Anna', 'age': 31}

try:
    dict(zip(keys, values, strict=True))
except ValueError as error:
    print(error)  # zip() argument 2 is shorter than argument 1
''',
    "`zip()` hört still am Ende der kürzeren Liste auf, hier fehlt also `city`. Mit `strict=True` (ab Python 3.10) "
    "gibt es stattdessen einen `ValueError`, sodass der Fehler nicht unbemerkt bleibt.",
    "`zip()` silently stops at the end of the shorter list, so `city` is missing here. With `strict=True` (Python "
    "3.10+) you get a `ValueError` instead, so the mistake doesn't go unnoticed."))

_nachfrage("explain_generator", fu(
    "Wie kann ich die Werte noch einmal durchlaufen?", "How can I go through the values again?",
    r'''
def squares(limit: int):
    for n in range(1, limit + 1):
        yield n * n


print(list(squares(4)))  # [1, 4, 9, 16]
print(list(squares(4)))  # [1, 4, 9, 16]

values = list(squares(4))
print(sum(values), max(values))  # 30 16
''',
    "Jeder Aufruf von `squares()` erzeugt einen neuen Generator, der wieder von vorne beginnt. Brauchst du die Werte "
    "mehrmals, speicherst du sie einmal in einer Liste.",
    "Every call to `squares()` creates a new generator that starts over. If you need the values several times, store "
    "them in a list once."))

_nachfrage("is_prime", fu(
    "Und wie zerlege ich eine Zahl in ihre Primfaktoren?", "And how do I break a number into its prime factors?",
    r'''
def prime_factors(n: int) -> list[int]:
    factors = []
    divisor = 2
    while divisor * divisor <= n:
        while n % divisor == 0:
            factors.append(divisor)
            n //= divisor
        divisor += 1
    if n > 1:
        factors.append(n)
    return factors


print(prime_factors(360))  # [2, 2, 2, 3, 3, 5]
print(prime_factors(97))  # [97]
''',
    "Die Funktion teilt so oft wie möglich durch den kleinsten Teiler und geht dann zum nächsten. Bleibt am Ende mehr "
    "als 1 übrig, ist dieser Rest selbst eine Primzahl.",
    "The function divides by the smallest divisor as often as possible and then moves on to the next one. If more than "
    "1 is left at the end, that remainder is itself a prime."))

_nachfrage("bfs", fu(
    "Wie bekomme ich die Entfernung zu allen Knoten?", "How do I get the distance to every node?",
    r'''
from collections import deque

graph = {"A": ["B", "C"], "B": ["D"], "C": ["D", "E"], "D": ["F"], "E": ["F"], "F": []}


def distances(graph: dict[str, list[str]], start: str) -> dict[str, int]:
    dist = {start: 0}
    queue = deque([start])
    while queue:
        node = queue.popleft()
        for neighbor in graph[node]:
            if neighbor not in dist:
                dist[neighbor] = dist[node] + 1
                queue.append(neighbor)
    return dist


print(distances(graph, "A"))  # {'A': 0, 'B': 1, 'C': 1, 'D': 2, 'E': 2, 'F': 3}
''',
    "Statt ganzer Pfade merkt sich die Breitensuche hier nur die Entfernung jedes Knotens, und das Dictionary dient "
    "gleichzeitig als `visited`. Nicht erreichbare Knoten fehlen im Ergebnis.",
    "Instead of whole paths, this breadth-first search only remembers each node's distance, and the dictionary also "
    "serves as `visited`. Unreachable nodes are missing from the result."))

_nachfrage("word_count", fu(
    "Und wie lese ich den Text aus einer Datei?", "And how do I read the text from a file?",
    mit_dateien(r'''
import re
from collections import Counter
from pathlib import Path

text = Path("«artikel.txt§article.txt»").read_text(encoding="utf-8")
counts = Counter(re.findall(r"\w+", text.lower()))
print(counts.most_common(2))  # «[('die', 3), ('katze', 2)]§[('the', 3), ('cat', 2)]»
''', {"«artikel.txt§article.txt»": "«Die Katze schläft. Die Katze träumt. Die Sonne scheint.§The cat sleeps. The cat dreams. The sun shines.»"},
                "Angenommen, `artikel.txt` enthält:", "Suppose `article.txt` contains:"),
    "`read_text()` liest die Datei als String, danach läuft die Zählung genauso wie vorher. Bei riesigen Dateien "
    "zählst du besser Zeile für Zeile mit `counts.update()`.",
    "`read_text()` reads the file as a string, and then the counting works exactly as before. For huge files, count "
    "line by line with `counts.update()` instead."))

_nachfrage("password_generator", fu(
    "Wie erzeuge ich eine Passphrase aus Wörtern statt Zeichen?", "How do I generate a passphrase from words instead of characters?",
    r'''
import secrets

WORDS = [«"apfel", "berg", "wolke", "tiger", "lampe", "fluss", "kerze", "nebel"§"apple", "mountain", "cloud", "tiger", "lamp", "river", "candle", "fog"»]

passphrase = "-".join(secrets.choice(WORDS) for _ in range(5))
print(passphrase)
print(passphrase.count("-"))  # 4
''',
    "Mehrere zufällig gewählte Wörter sind leicht zu merken und trotzdem schwer zu erraten, wenn die Wortliste groß "
    "genug ist. Für echte Passphrasen nimmst du eine Liste mit einigen tausend Wörtern statt acht.",
    "Several randomly chosen words are easy to remember and still hard to guess if the word list is large enough. For "
    "real passphrases, use a list of several thousand words instead of eight."))

_nachfrage("quiz", fu(
    "Wie stelle ich die Fragen in zufälliger Reihenfolge?", "How do I ask the questions in random order?",
    r'''
import random

QUESTIONS = {"«Was ist 2 + 2?§What is 2 + 2?»": "4", "«Was ist 3 * 3?§What is 3 * 3?»": "9"}

order = random.sample(list(QUESTIONS.items()), k=len(QUESTIONS))
for question, answer in order:
    print(question, answer)
print(len(order))  # 2
''',
    "`random.sample()` liefert eine gemischte Kopie der Liste und lässt das Dictionary selbst unverändert. Im Quiz "
    "gehst du dann einfach über `order` statt über `QUESTIONS.items()`.",
    "`random.sample()` returns a shuffled copy of the list and leaves the dictionary itself unchanged. In the quiz you "
    "then simply loop over `order` instead of `QUESTIONS.items()`."))


# ============================================================================ API
def all_tasks() -> List[Task]:
    """Alle Aufgaben (Kopie der Liste, für Tests und Statistiken)."""
    return list(_TASKS)


def category_counts() -> Dict[str, int]:
    """Anzahl der Aufgaben je Kategorie (in der Reihenfolge der Definition)."""
    return dict(Counter(t.category for t in _TASKS))


def kind_counts() -> Dict[str, int]:
    """Anzahl der Aufgaben je Art (code, programm, befehl, fehlermeldung, fehlersuche, erklaeren)."""
    return dict(Counter(t.kind for t in _TASKS))


_PREFIX = {"de": ["Kurze Frage: ", "Hey, ", "Python-Frage: ", "Python: ", "Moin, "],
           "en": ["Quick question: ", "Hey, ", "Python question: ", "Python: ", "Hi, "]}


def _lower_first(q: str) -> str:
    """Schreibt nur ein großgeschriebenes erstes Wort klein ("Wie" -> "wie"); Abkürzungen wie
    CSV oder JSON sowie Namen wie IndexError bleiben unverändert."""
    if len(q) > 1 and q[0].isupper() and q[1].islower():
        return q[0].lower() + q[1:]
    return q


def _variant(rnd: random.Random, q: str, lang: str) -> str:
    """Leichte Abwandlung der Frage: Einleitung davor, kleiner Anfang oder ohne Fragezeichen."""
    r = rnd.random()
    if q.startswith("```"):      # Frage beginnt mit Code: keine Einleitung davor, der Block bleibt am Zeilenanfang
        r = 1.0
    if r < 0.08:
        q = rnd.choice(_PREFIX[lang]) + _lower_first(q)
    elif r < 0.20:
        q = _lower_first(q)
    if rnd.random() < 0.10 and q.endswith("?"):
        q = q[:-1]
    return q


def python_conversations(n: int, seed: int = 0, de_share: float = 0.55) -> List[Dict]:
    """n Gespräche (round(n * de_share) deutsch, der Rest englisch) im Format von smalltalk.

    Zieht zufällig Aufgabe und Frage-Variante; Aufgaben dürfen sich wiederholen. Etwa
    FOLLOW_SHARE der Gespräche bekommen einen zweiten Nutzerzug mit einer Nachfrage."""
    rnd = random.Random(seed)
    tasks = all_tasks()
    with_follow = [t for t in tasks if t.follow]
    n_de = round(n * de_share)
    langs = ["de"] * n_de + ["en"] * (n - n_de)
    rnd.shuffle(langs)
    out: List[Dict] = []
    for lang in langs:
        follow = rnd.random() < FOLLOW_SHARE
        task = rnd.choice(with_follow if follow else tasks)
        q = _variant(rnd, rnd.choice(task.questions(lang)), lang)
        msgs = [{"role": "user", "content": q}, {"role": "assistant", "content": task.answer(lang)}]
        if follow:
            f = rnd.choice(task.follow)
            msgs += [{"role": "user", "content": f.question(lang)}, {"role": "assistant", "content": f.answer(lang)}]
        out.append({"messages": msgs, "source": SOURCE, "lang": lang})
    return out
