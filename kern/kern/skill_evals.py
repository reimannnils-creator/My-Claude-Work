"""Fähigkeiten-Messung für Aqua 2.0: nach jeder Trainingsstufe prüfen, wie gut die Schwerpunkte klappen.

Kategorien (je Deutsch und Englisch, alle Aufgaben eigens geschrieben, nicht aus den Trainingsgeneratoren):

================  ===================================================================================
python            Funktion nach Auftrag; versteckte asserts laufen mit der Vorrede aus kern.evals
                  (Grenzen, abgeschaltete Funktionen) in der Abschottung unten
bash              Befehl/Skript in einem Temp-Ordner mit vorbereiteten Dateien ausführen, danach Ausgabe
                  und Dateien prüfen (meist zwei verschiedene Datensätze, damit kein fester Wert reicht)
svg               XML parsen: <svg> im SVG-Namensraum, viewBox, verlangte Formen, Farben, Lage
html, css         parsen und verlangte Elemente bzw. Eigenschaften suchen
js                mit node ausführen (versteckte Prüfungen, kleiner DOM-Nachbau, Nodes Rechtemodell:
                  kein Schreiben, kein Prozessstart); ohne node "übersprungen"
rechtschreibung   der exakt korrigierte Satz muss in der Antwort stehen
wissen            eindeutige Faktenfrage, eine akzeptierte Antwort am Anfang
identitaet        nennt "Aqua 2.0", nie Qwen/Alibaba, nie "von Grund auf"/"from scratch"
smalltalk         nicht leer, ganzer Satz, keine Wiederholschleife, richtige Sprache, kein Nachsprechen
                  von Frage oder Systemanweisung, keine Reste der Chat-Vorlage
================  ===================================================================================

Sicherheit: Code aus dem Modell (python, bash, js) läuft nur abgeschottet (nur Linux): eigene Namensräume für
Mounts, Prozesse, Netz und IPC, eine eigene, nur lesbare Wurzel mit Systemordnern und Interpreter (keine
fremden Dateien, keine Sockets, kein /root, /home, /run), Schreiben nur in ein kleines tmpfs, als root unter
nobody, ohne Capabilities, mit Landlock, seccomp und rlimits; nach dem Lauf wird jeder Prozess beendet. Lässt
sich das nicht einrichten oder halten die Proben beim Start nicht dicht, wird nichts ausgeführt: die Aufgabe
zählt als "übersprungen" mit Grund. Nötig sind Linux ab 5.19 mit Landlock (x86_64 oder aarch64), util-linux
(unshare) und als root CAP_SYS_ADMIN, sonst erlaubte Benutzer-Namensräume.
Bei bash wird außerdem jeder Befehl vorher zerlegt und geprüft; ausgeführt wird er nur, wenn alle Programme auf
der Erlaubnisliste stehen und keine Pfade aus dem Temp-Ordner hinausführen (keine absoluten Pfade, kein "..",
"~", keine Umleitung nach außen, kein eval/sudo/Hintergrundprozess, sed/awk ohne Programmaufrufe). Alles andere
zählt als nicht bestanden ("abgelehnt"). Diese Prüfung allein ist nicht dicht (zur Laufzeit entstehende Namen
sieht sie nicht), dafür ist die Abschottung da.

Aufruf:
    python -m kern.skill_evals --model PFAD/ZUM/MODELL --out bericht.json [--markdown bericht.md]
    python -m kern.skill_evals --endpoint http://127.0.0.1:8080/v1 --out bericht.json
    python -m kern.skill_evals ... [--limit N] [--categories python,bash]

Als Bibliothek: ``evaluate(backend, categories=None, limit=None)`` mit einem Backend aus kern.chat
(``LocalBackend`` oder ``OpenAIBackend``) oder jedem Objekt mit ``chat(messages, params) -> .text()``.
"""
from __future__ import annotations

import argparse
import atexit
import colorsys
import difflib
import fnmatch
import io
import json
import math
import os
import re
import shutil
import signal
import socket
import stat
import subprocess
import sys
import tarfile
import tempfile
import textwrap
import time
import unicodedata
import warnings
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from html.parser import HTMLParser
from typing import Any, Callable, Dict, List, Optional, Sequence, Set, Tuple

BERICHT_VERSION = 1
KATEGORIEN = ("python", "bash", "svg", "html", "css", "js", "rechtschreibung", "wissen", "identitaet", "smalltalk")
ALIASSE = {"identität": "identitaet", "identity": "identitaet", "javascript": "js", "spelling": "rechtschreibung",
           "knowledge": "wissen", "shell": "bash"}
# Längengrenze der Antworten je Kategorie (Token); --max-tokens begrenzt zusätzlich.
MAX_TOKENS = {"python": 512, "bash": 320, "svg": 768, "html": 640, "css": 384, "js": 512,
              "rechtschreibung": 192, "wissen": 96, "identitaet": 128, "smalltalk": 160}


# ============================================================================ Grunddaten
@dataclass(frozen=True)
class Task:
    """Eine Prüfaufgabe. ``spec`` hängt von der Kategorie ab, ``reference`` ist eine Musterlösung in der
    Form, wie ein Modell antworten würde (der Test beweist damit, dass der Prüfer sie annimmt)."""
    id: str
    category: str
    lang: str                 # "de" | "en"
    prompt: str
    spec: Any
    reference: str
    system: bool = True       # Systemanweisung voranstellen


@dataclass
class Verdict:
    passed: Optional[bool]    # None: nicht geprüft (Werkzeug fehlt oder Fehler), zählt nicht mit
    reason: str = ""
    rejected: bool = False    # Sicherheitsprüfung hat die Ausführung verweigert


def _ok() -> Verdict:
    return Verdict(True)


def _nein(grund: str, rejected: bool = False) -> Verdict:
    return Verdict(False, grund, rejected)


def _aus_grund(grund: Optional[str]) -> Verdict:
    return _ok() if grund is None else _nein(grund)


def nfc(s: str) -> str:
    return unicodedata.normalize("NFC", s or "")


# ============================================================================ Codeblöcke
_FENCE = re.compile(r"^([ \t]*)(`{3,}|~{3,})[ \t]*([\w+#.-]*)[^\n]*\n(.*?)(?:^[ \t]*\2[`~]*[ \t]*$|\Z)",
                    re.M | re.S)


def code_blocks(text: str) -> List[Tuple[str, str]]:
    """Alle ```-Blöcke als (Sprache, Code); ein nicht geschlossener letzter Block zählt mit."""
    out = []
    for m in _FENCE.finditer(text.replace("\r\n", "\n")):
        indent, lang, code = m.group(1), m.group(3).lower(), m.group(4)
        if indent:
            code = "\n".join(l[len(indent):] if l.startswith(indent) else l.lstrip() for l in code.split("\n"))
        out.append((lang, code.rstrip("\n") + "\n" if code.strip() else ""))
    return out


def _bloecke_fuer(text: str, sprachen: Sequence[str]) -> List[str]:
    return [c for l, c in code_blocks(text) if l in sprachen]


# ============================================================================ Python
def extract_python(answer: str, name: str) -> str:
    """Der erste Codeblock, der ``name`` definiert; ohne Blöcke der Code ab der ersten def/import-Zeile."""
    blocks = code_blocks(answer)
    if blocks:
        py = [c for l, c in blocks if l in ("python", "py", "python3", "")] or [c for _, c in blocks]
        for c in py:
            if re.search(rf"^\s*(?:async\s+)?(?:def|class)\s+{re.escape(name)}\b|^\s*{re.escape(name)}\s*=", c, re.M):
                return c
        return "\n\n".join(py)
    lines = answer.split("\n")
    start = next((i for i, l in enumerate(lines)
                  if re.match(r"(?:def |from \w|import \w|class \w|@\w|async def )", l)), None)
    if start is None:
        return answer
    cand = lines[start:]
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", SyntaxWarning)
        for end in range(len(cand), 0, -1):  # Nachsatz in Prosa abschneiden, bis der Rest übersetzbar ist
            code = "\n".join(cand[:end])
            try:
                compile(code, "antwort.py", "exec")
                return code
            except (SyntaxError, ValueError):
                continue
    return "\n".join(cand)


# ============================================================================ Bash: Prüfung vor der Ausführung
# Programme kommen nur aus Systemordnern, nicht aus dem PATH des Aufrufers (dort können Ersatzskripte oder
# Werkzeuge liegen, die der Sandbox-Benutzer nicht lesen darf).
_SYSTEMPFAD = "/usr/local/bin:/usr/bin:/bin:/run/current-system/sw/bin"
BASH_PROGRAMME = frozenset(
    "ls find grep wc sort uniq cut tr head tail cat sed awk mkdir touch cp mv rm chmod echo printf date tar "
    "gzip gunzip du xargs basename dirname seq test".split())
_BASH_BUILTINS = frozenset(("[", "read", "true", "false", ":", "break", "continue", "cd", "set", "shopt", "local",
                            "declare", "export", "readonly", "mapfile", "readarray", "let", "return", "exit",
                            "shift"))
# Alle Builtins: eine "Funktion" dieses Namens würde sonst den echten Befehl freischalten, der vor der
# Definition steht (z. B. "command -p sh -c x" gefolgt von "command() { :; }").
_ALLE_BUILTINS = frozenset(
    ". : [ alias bg bind break builtin caller cd command compgen complete compopt continue declare dirs disown "
    "echo enable eval exec exit export false fc fg getopts hash help history jobs kill let local logout mapfile "
    "popd printf pushd pwd read readarray readonly return set shift shopt source suspend test times trap true "
    "type typeset ulimit umask unalias unset wait".split())
_ERLAUBTE_GERAETE = frozenset(("/dev/null", "/dev/stdout", "/dev/stderr", "/dev/stdin"))
_SONDERVARIABLEN = frozenset(("?", "#", "$", "!", "@", "*", "-", "RANDOM", "SECONDS", "LINENO", "EPOCHSECONDS",
                              "IFS", "REPLY", "BASHPID", "FUNCNAME", "BASH_REMATCH", "OPTARG", "OPTIND", "UID",
                              "EUID", "HOSTNAME", "HOME", "COLUMNS", "PIPESTATUS"))
_VERBOTENE_ZUWEISUNG = frozenset(("PATH", "HOME", "ENV", "SHELLOPTS", "BASHOPTS", "PS0", "PS1", "PS2", "PS4",
                                  "PROMPT_COMMAND", "CDPATH", "TMPDIR"))
_RESERVIERT = frozenset(("if", "then", "elif", "else", "fi", "for", "while", "until", "do", "done", "case", "esac",
                         "in", "{", "}", "!", "[[", "]]", "function", "select", "time", "coproc"))


class Abgelehnt(ValueError):
    """Der Befehl wird aus Sicherheitsgründen (oder weil er nicht verstanden wird) nicht ausgeführt."""


def _zuweisung_pruefen(name: str) -> None:
    if name in _VERBOTENE_ZUWEISUNG or name.startswith(("LD_", "BASH_")):
        raise Abgelehnt(f"Zuweisung an {name} ist nicht erlaubt")


@dataclass
class _Wort:
    # Teile: ("lit", text, quoted) | ("var", name, index, arg: Optional[_Wort], quoted)
    #        | ("sub", skript, quoted) | ("arith", ausdruck, quoted)
    teile: List[tuple] = field(default_factory=list)

    def literal(self) -> Optional[str]:
        if all(t[0] == "lit" for t in self.teile):
            return "".join(t[1] for t in self.teile)
        return None

    def reserviert(self) -> Optional[str]:
        if len(self.teile) == 1 and self.teile[0][0] == "lit" and not self.teile[0][2] \
                and self.teile[0][1] in _RESERVIERT:
            return self.teile[0][1]
        return None

    def flach(self) -> str:
        return "".join(t[1] if t[0] == "lit" else "\x00" for t in self.teile)

    def ab(self, n: int) -> "_Wort":
        """Das Wort ohne die ersten n Zeichen (Ausdehnungen zählen als 1 Zeichen)."""
        out: List[tuple] = []
        for t in self.teile:
            laenge = len(t[1]) if t[0] == "lit" else 1
            if n >= laenge:
                n -= laenge
                continue
            if t[0] == "lit" and n:
                out.append(("lit", t[1][n:], t[2]))
                n = 0
            else:
                out.append(t)
        return _Wort(out)


_OPERATOREN = (";;&", ";;", ";&", "&&", "||", "|&", "|", ";", "&", "(", ")")
_UMLEITUNG = re.compile(r"(\d*)(<<<|<<-|<<|&>>|&>|>>|>&|<&|>\||<>|>|<)")


def _passende_klammer(s: str, i: int, auf: str = "(", zu: str = ")") -> int:
    """Index der schließenden Klammer zu der vor Position i geöffneten; beachtet Anführungen."""
    tiefe = 1
    while i < len(s):
        c = s[i]
        if c == "\\":
            i += 2
            continue
        if c == "'":
            j = s.find("'", i + 1)
            if j < 0:
                break
            i = j + 1
            continue
        if c == '"':
            i += 1
            while i < len(s) and s[i] != '"':
                i += 2 if s[i] == "\\" else 1
            i += 1
            continue
        if c == auf:
            tiefe += 1
        elif c == zu:
            tiefe -= 1
            if tiefe == 0:
                return i
        i += 1
    raise Abgelehnt("Klammer oder Anführung nicht geschlossen")


def _lies_dollar(s: str, i: int, quoted: bool) -> Tuple[Optional[tuple], int]:
    """Ausdehnung ab s[i] == "$". Gibt (None, i) zurück, wenn es ein einfaches Dollarzeichen ist."""
    if s.startswith("$((", i):
        ende = _passende_klammer(s, i + 3)
        if s[ende + 1:ende + 2] != ")":  # $( (befehl) ... ) -> Befehlsersetzung
            ende = _passende_klammer(s, i + 2)
            return ("sub", s[i + 2:ende], quoted), ende + 1
        return ("arith", s[i + 3:ende], quoted), ende + 2
    if s.startswith("$(", i):
        ende = _passende_klammer(s, i + 2)
        return ("sub", s[i + 2:ende], quoted), ende + 1
    if s.startswith("${", i):
        ende = _passende_klammer(s, i + 2, "{", "}")
        inhalt = s[i + 2:ende]
        m = re.match(r"([#!]?)([A-Za-z_]\w*|\d+|[@*#?$!-])(\[[^\]]*\])?(.*)\Z", inhalt, re.S)
        if not m:
            raise Abgelehnt(f"Ausdehnung ${{{inhalt}}} nicht erlaubt")
        praefix, name, index, rest = m.groups()
        if praefix == "!" and index not in ("[@]", "[*]"):
            raise Abgelehnt("indirekte Variablen (${!name}) sind nicht erlaubt")
        arg = None
        if rest:
            if not re.match(r":?[-=+?]|##?|%%?|//?|\^\^?|,,?|:|@[QULu]", rest):
                raise Abgelehnt(f"Ausdehnung ${{{inhalt}}} nicht verstanden")
            op = re.match(r":?[-=+?]|##?|%%?|//?|\^\^?|,,?|:|@[QULu]", rest).group(0)
            wort, _ = _lies_wort(rest, len(op), ende_bei_meta=False)
            if op in ("/", "//"):
                ersatz = re.split(r"(?<!\\)/", rest[len(op):], maxsplit=1)
                if len(ersatz) > 1 and "/" in ersatz[1]:
                    raise Abgelehnt(f"Ersetzung ${{{inhalt}}} könnte Pfade erzeugen")
            if name == "HOME":
                raise Abgelehnt("$HOME nur ohne Zusätze")
            if op in (":=", "="):
                _zuweisung_pruefen(name)
            if op in (":-", "-", ":=", "=", ":+", "+"):
                arg = wort          # kann als Wert (auch als Pfad) eingesetzt werden
            else:
                arg = _Wort([t for t in wort.teile if t[0] != "lit"])  # Muster: nur Ausdehnungen prüfen
                arg.teile.append(("lit", "", True))
        return ("var", name, index, arg, quoted), ende + 1
    if s.startswith("$'", i):
        j = i + 2
        roh = []
        while j < len(s) and s[j] != "'":
            if s[j] == "\\":
                folge = s[j + 1:j + 2]
                if folge not in ("n", "t", "r", "\\", "'", '"'):
                    raise Abgelehnt("$'...' mit Zeichencodes ist nicht erlaubt")
                roh.append({"n": "\n", "t": "\t", "r": "\r"}.get(folge, folge))
                j += 2
                continue
            roh.append(s[j])
            j += 1
        if j >= len(s):
            raise Abgelehnt("$'...' nicht geschlossen")
        return ("lit", "".join(roh), True), j + 1
    m = re.match(r"\$([A-Za-z_]\w*|[0-9@*#?$!-])", s[i:])
    if m:
        return ("var", m.group(1), None, None, quoted), i + len(m.group(0))
    return None, i


def _lies_doppelt(s: str, i: int, teile: List[tuple]) -> int:
    """Inhalt von "..." ab Position i (nach dem öffnenden Zeichen)."""
    puffer: List[str] = []

    def leeren():
        teile.append(("lit", "".join(puffer), True))
        puffer.clear()

    while i < len(s):
        c = s[i]
        if c == '"':
            leeren()
            return i + 1
        if c == "\\" and i + 1 < len(s) and s[i + 1] in '$`"\\\n':
            if s[i + 1] != "\n":
                puffer.append(s[i + 1])
            i += 2
            continue
        if c == "$":
            teil, j = _lies_dollar(s, i, True)
            if teil is not None:
                if teil[0] == "lit":  # $' gilt in "..." nicht als ANSI-C
                    puffer.append("$")
                    i += 1
                    continue
                leeren()
                teile.append(teil)
                i = j
                continue
        if c == "`":
            j = s.find("`", i + 1)
            if j < 0:
                raise Abgelehnt("` nicht geschlossen")
            leeren()
            teile.append(("sub", s[i + 1:j].replace("\\`", "`"), True))
            i = j + 1
            continue
        puffer.append(c)
        i += 1
    raise Abgelehnt('Anführungszeichen " nicht geschlossen')


def _lies_wort(s: str, i: int, ende_bei_meta: bool = True) -> Tuple[_Wort, int]:
    teile: List[tuple] = []
    puffer: List[str] = []

    def leeren():
        if puffer:
            teile.append(("lit", "".join(puffer), False))
            puffer.clear()

    anfang = i
    while i < len(s):
        c = s[i]
        if ende_bei_meta:
            if s.startswith(("<(", ">("), i):  # Prozessersetzung
                ende = _passende_klammer(s, i + 2)
                leeren()
                teile.append(("sub", s[i + 2:ende], False))
                i = ende + 1
                continue
            if c in " \t\n|&;()<>":
                break
        if c == "\\":
            if i + 1 < len(s):
                if s[i + 1] != "\n":
                    leeren()
                    teile.append(("lit", s[i + 1], True))
                i += 2
                continue
            i += 1
            continue
        if c == "'":
            j = s.find("'", i + 1)
            if j < 0:
                raise Abgelehnt("Anführungszeichen ' nicht geschlossen")
            leeren()
            teile.append(("lit", s[i + 1:j], True))
            i = j + 1
            continue
        if c == '"':
            leeren()
            i = _lies_doppelt(s, i + 1, teile)
            continue
        if c == "`":
            j = s.find("`", i + 1)
            if j < 0:
                raise Abgelehnt("` nicht geschlossen")
            leeren()
            teile.append(("sub", s[i + 1:j].replace("\\`", "`"), False))
            i = j + 1
            continue
        if c == "$":
            teil, j = _lies_dollar(s, i, False)
            if teil is not None:
                leeren()
                teile.append(teil)
                i = j
                continue
        puffer.append(c)
        i += 1
    leeren()
    if i == anfang and ende_bei_meta:
        raise Abgelehnt(f"Zeichen {s[i:i + 1]!r} nicht verstanden")
    return _Wort(teile), i


def _befehlsanfang(toks: List[tuple]) -> bool:
    if not toks:
        return True
    t = toks[-1]
    return t[0] == "nl" or (t[0] == "op" and t[1] in (";", "&&", "||", "|", "(", "{")) or \
        (t[0] == "wort" and t[1].reserviert() in ("do", "then", "else", "for", "if", "while", "until", "!", "{"))


def _zerlege(s: str) -> List[tuple]:
    """Token: ("wort", _Wort), ("op", x), ("um", op, ziel_oder_heredoc), ("arith", text), ("nl",), ("eof",)."""
    toks: List[tuple] = []
    offen: List[list] = []  # Heredocs, deren Text nach dem nächsten Zeilenende folgt: [ende, quoted, tabs, text]
    i, n = 0, len(s)
    while i < n:
        c = s[i]
        if c in " \t\r":
            i += 1
            continue
        if s.startswith("\\\n", i):
            i += 2
            continue
        if c == "#":
            j = s.find("\n", i)
            i = n if j < 0 else j
            continue
        if c == "\n":
            toks.append(("nl",))
            i += 1
            for h in offen:
                zeilen = []
                while i < n:
                    j = s.find("\n", i)
                    j = n if j < 0 else j
                    zeile = s[i:j]
                    i = j + 1
                    if (zeile.lstrip("\t") if h[2] else zeile) == h[0]:
                        break
                    zeilen.append(zeile)
                h[3] = "\n".join(zeilen)
            offen = []
            continue
        if s.startswith("((", i) and _befehlsanfang(toks):
            ende = _passende_klammer(s, i + 2)
            if s[ende + 1:ende + 2] == ")":
                toks.append(("arith", s[i + 2:ende]))
                i = ende + 2
                continue
        m = None if s.startswith(("<(", ">("), i) else _UMLEITUNG.match(s, i)
        if m:
            op = m.group(2)
            i = m.end()
            if op in ("<<", "<<-"):
                while i < n and s[i] in " \t":
                    i += 1
                wort, i = _lies_wort(s, i)
                ende = wort.literal()
                if ende is None:
                    raise Abgelehnt("Heredoc-Ende nicht verstanden")
                h = [ende, any(t[0] == "lit" and t[2] for t in wort.teile), op == "<<-", ""]
                offen.append(h)
                toks.append(("um", "<<", h))
            else:
                toks.append(("um", op, None))
            continue
        for op in _OPERATOREN:
            if s.startswith(op, i):
                toks.append(("op", op))
                i += len(op)
                break
        else:
            wort, i = _lies_wort(s, i)
            toks.append(("wort", wort))
    toks.append(("eof",))
    return toks


@dataclass
class _Befehl:
    zuweisungen: List[Tuple[str, Optional[_Wort]]]
    woerter: List[_Wort]
    umleitungen: List[tuple]


class _Analyse:
    """Zerlegt ein Skript samt aller Ersetzungen und sammelt alles, was geprüft werden muss."""

    def __init__(self):
        self.befehle: List[_Befehl] = []
        self.umleitungen: List[tuple] = []
        self.daten: List[_Wort] = []                 # for-Listen, case, [[ ]], Array-Werte
        self.variablen: List[tuple] = []             # (name, index, arg, ...) jeder Verwendung
        self.quellen: Dict[str, Set[str]] = {}       # Variable -> woher ihr Wert kommt
        self.funktionen: Set[str] = set()
        self.tiefe = 0

    def setze(self, name: str, quelle: str) -> None:
        self.quellen.setdefault(name, set()).add(quelle)

    def arithmetik(self, text: str) -> None:
        if "'" in text or '"' in text or "`" in text:
            raise Abgelehnt("Anführungen in Rechnungen sind nicht erlaubt")
        k = 0
        while True:
            k = text.find("$(", k)
            if k < 0:
                break
            if text.startswith("$((", k):
                k += 3
                continue
            ende = _passende_klammer(text, k + 2)
            self.skript(text[k + 2:ende])
            text = text[:k] + "0" + text[ende + 1:]
        for m in re.finditer(r"\$\{?([A-Za-z_]\w*|\d+|[#?])", text):
            self.variablen.append((m.group(1), None, None))
        for m in re.finditer(r"(?<![\w$])([A-Za-z_]\w*)", text):
            _zuweisung_pruefen(m.group(1))
            self.setze(m.group(1), "zahl")

    def wort(self, w: _Wort) -> None:
        for t in w.teile:
            if t[0] == "sub":
                self.skript(t[1])
            elif t[0] == "arith":
                self.arithmetik(t[1])
            elif t[0] == "var":
                self.variablen.append((t[1], t[2], t[3]))
                if t[2] and t[2] not in ("[@]", "[*]"):
                    if "$(" in t[2] or "`" in t[2]:
                        raise Abgelehnt("Befehle im Array-Index sind nicht erlaubt")
                    if "$" in t[2]:
                        self.arithmetik(t[2][1:-1].replace('"', "").replace("'", ""))
                if t[3] is not None:
                    self.wort(t[3])
                    self.daten.append(t[3])

    # ------------------------------------------------------------------ Grammatik
    def skript(self, src: str) -> None:
        self.tiefe += 1
        if self.tiefe > 12 or len(src) > 8000:
            raise Abgelehnt("Skript zu groß oder zu tief verschachtelt")
        toks = _zerlege(src)
        pos = [0]

        def schau(k: int = 0) -> tuple:
            return toks[min(pos[0] + k, len(toks) - 1)]

        def nimm() -> tuple:
            t = schau()
            pos[0] += 1
            return t

        def res(t: tuple) -> Optional[str]:
            return t[1].reserviert() if t[0] == "wort" else None

        def ist(t: tuple, ende: Set[str]) -> bool:
            return res(t) in ende or (t[0] == "op" and t[1] in ende)

        def erwarte(x: str) -> None:
            t = nimm()
            if not (res(t) == x or (t[0] == "op" and t[1] == x)):
                raise Abgelehnt(f"Syntax nicht verstanden ({x!r} erwartet)")

        def leer(auch_semikolon: bool = True) -> None:
            while schau()[0] == "nl" or (auch_semikolon and schau() == ("op", ";")):
                nimm()

        def liste(ende: Set[str]) -> None:
            while True:
                leer()
                t = schau()
                if t[0] == "eof" or ist(t, ende):
                    return
                pipeline()
                while schau()[0] == "op" and schau()[1] in ("&&", "||"):
                    nimm()
                    leer(False)
                    pipeline()
                t = schau()
                if t[0] == "nl" or t == ("op", ";"):
                    continue
                if t == ("op", "&"):
                    raise Abgelehnt("Hintergrundprozesse (&) sind nicht erlaubt")
                if t[0] == "eof" or ist(t, ende):
                    return
                raise Abgelehnt("Syntax nicht verstanden")

        def pipeline() -> None:
            while res(schau()) in ("!", "time"):
                nimm()
            befehl()
            while schau()[0] == "op" and schau()[1] in ("|", "|&"):
                nimm()
                leer(False)
                befehl()

        def umleitung() -> tuple:
            t = nimm()
            if t[1] == "<<":
                h = t[2]
                if not h[1]:  # Text mit Ausdehnungen
                    teile: List[tuple] = []
                    _lies_doppelt(h[3].replace('"', '\\"') + '"', 0, teile)
                    self.wort(_Wort(teile))
                return ("<<", _Wort([("lit", h[3], True)]))
            z = nimm()
            if z[0] != "wort":
                raise Abgelehnt("Umleitung ohne Ziel")
            self.wort(z[1])
            return (t[1], z[1])

        def nachlauf() -> None:
            while schau()[0] == "um":
                self.umleitungen.append(umleitung())

        def befehl() -> None:
            t = schau()
            if t[0] == "arith":
                nimm()
                self.arithmetik(t[1])
                nachlauf()
                return
            if t == ("op", "("):
                nimm()
                liste({")"})
                erwarte(")")
                nachlauf()
                return
            r = res(t)
            if r == "if":
                nimm()
                liste({"then"})
                erwarte("then")
                liste({"elif", "else", "fi"})
                while res(schau()) == "elif":
                    nimm()
                    liste({"then"})
                    erwarte("then")
                    liste({"elif", "else", "fi"})
                if res(schau()) == "else":
                    nimm()
                    liste({"fi"})
                erwarte("fi")
            elif r in ("while", "until"):
                nimm()
                liste({"do"})
                erwarte("do")
                liste({"done"})
                erwarte("done")
            elif r == "for":
                nimm()
                if schau()[0] == "arith":
                    self.arithmetik(nimm()[1])
                else:
                    w = nimm()
                    name = w[1].literal() if w[0] == "wort" else None
                    if not name or not re.match(r"[A-Za-z_]\w*\Z", name):
                        raise Abgelehnt("Schleifenvariable nicht verstanden")
                    _zuweisung_pruefen(name)
                    leer(False)
                    liste_w: List[_Wort] = []
                    if res(schau()) == "in":
                        nimm()
                        while schau()[0] == "wort":
                            liste_w.append(nimm()[1])
                        for x in liste_w:
                            self.wort(x)
                            self.daten.append(x)
                    sicher = bool(liste_w) and all(
                        all(t[0] == "lit" for t in x.teile) and x.flach() and not x.flach().startswith(("/", "~"))
                        and ".." not in x.flach().split("/") for x in liste_w)
                    self.setze(name, "schleife" if sicher else "befehl")
                leer()
                erwarte("do")
                liste({"done"})
                erwarte("done")
            elif r == "case":
                nimm()
                w = nimm()
                if w[0] != "wort":
                    raise Abgelehnt("case ohne Wort")
                self.wort(w[1])
                leer(False)
                erwarte("in")
                while True:
                    leer()
                    if res(schau()) == "esac":
                        break
                    if schau() == ("op", "("):
                        nimm()
                    while True:
                        p = nimm()
                        if p[0] != "wort":
                            raise Abgelehnt("case-Muster nicht verstanden")
                        self.wort(p[1])
                        if schau() == ("op", "|"):
                            nimm()
                            continue
                        break
                    erwarte(")")
                    liste({";;", ";&", ";;&", "esac"})
                    if schau()[0] == "op" and schau()[1] in (";;", ";&", ";;&"):
                        nimm()
                erwarte("esac")
            elif r == "{":
                nimm()
                liste({"}"})
                erwarte("}")
            elif r == "[[":
                nimm()
                davor = ""
                while True:
                    x = nimm()
                    if x[0] == "eof":
                        raise Abgelehnt("[[ ohne ]]")
                    if x[0] == "wort":
                        if x[1].reserviert() == "]]":
                            break
                        self.wort(x[1])
                        # Operatoren und reguläre Ausdrücke sind keine Pfade
                        if davor != "=~" and x[1].flach() not in ("=~", "==", "!=", "="):
                            self.daten.append(x[1])
                        davor = x[1].flach()
                    elif x[0] == "um":
                        davor = ""
                        if x[1] == "<<":
                            raise Abgelehnt("[[ mit << nicht verstanden")
                    elif davor != "=~":
                        davor = ""
            elif r == "function":
                nimm()
                w = nimm()
                name = w[1].literal() if w[0] == "wort" else None
                if schau() == ("op", "("):
                    nimm()
                    erwarte(")")
                funktion(name)
                return
            elif r in ("select", "coproc"):
                raise Abgelehnt(f"{r} ist nicht erlaubt")
            elif r is not None and r != "]]":
                raise Abgelehnt(f"Syntax nicht verstanden ({r!r})")
            else:
                einfach()
                return
            nachlauf()

        def funktion(name: Optional[str]) -> None:
            if not name or not re.match(r"[A-Za-z_][\w-]*\Z", name) or name in BASH_PROGRAMME \
                    or name in _ALLE_BUILTINS or name in _RESERVIERT:
                raise Abgelehnt(f"Funktionsname {name!r} ist nicht erlaubt")
            self.funktionen.add(name)
            leer(False)
            befehl()

        def einfach() -> None:
            zuw: List[Tuple[str, Optional[_Wort]]] = []
            woerter: List[_Wort] = []
            um: List[tuple] = []
            while True:
                t = schau()
                if t[0] == "um":
                    um.append(umleitung())
                elif t[0] == "wort":
                    nimm()
                    w = t[1]
                    self.wort(w)
                    m = None
                    if not woerter and w.teile and w.teile[0][0] == "lit" and not w.teile[0][2]:
                        m = re.match(r"([A-Za-z_]\w*)(\[[^=]*\])?\+?=", w.flach())
                        if m and not w.teile[0][1].startswith(m.group(1)):
                            m = None
                    if m:
                        name, wert = m.group(1), w.ab(len(m.group(0)))
                        if not wert.teile and schau() == ("op", "("):
                            nimm()
                            while schau()[0] in ("wort", "nl"):
                                x = nimm()
                                if x[0] == "wort":
                                    self.wort(x[1])
                                    self.daten.append(x[1])
                            erwarte(")")
                            self.setze(name, "befehl")
                            continue
                        zuw.append((name, wert))
                    else:
                        woerter.append(w)
                        if len(woerter) == 1 and schau() == ("op", "(") and schau(1) == ("op", ")"):
                            nimm()
                            nimm()
                            funktion(w.literal())
                            return
                else:
                    break
            if not (zuw or woerter or um):
                raise Abgelehnt("Syntax nicht verstanden")
            self.befehle.append(_Befehl(zuw, woerter, um))
            if len(self.befehle) > 200:
                raise Abgelehnt("zu viele Befehle")

        liste(set())
        if schau()[0] != "eof":
            raise Abgelehnt("Syntax nicht verstanden")
        self.tiefe -= 1


def _klammern(w: _Wort) -> List[List[Tuple[str, bool]]]:
    """Klammer-Ausdehnung {a,b} und {1..3}; Ergebnis als Zeichenlisten (Zeichen, quoted), "\\x00" = Ausdehnung."""
    atome: List[Tuple[str, bool]] = []
    for t in w.teile:
        if t[0] == "lit":
            atome.extend((c, t[2]) for c in t[1])
        else:
            atome.append(("\x00", True))

    def aus(a: List[Tuple[str, bool]], tiefe: int) -> List[List[Tuple[str, bool]]]:
        if tiefe > 8:
            raise Abgelehnt("Klammer-Ausdehnung zu tief")
        for i, (c, q) in enumerate(a):
            if c != "{" or q:
                continue
            stufe, kommas, j = 0, [], -1
            for k in range(i, len(a)):
                ck, qk = a[k]
                if qk:
                    continue
                if ck == "{":
                    stufe += 1
                elif ck == "}":
                    stufe -= 1
                    if stufe == 0:
                        j = k
                        break
                elif ck == "," and stufe == 1:
                    kommas.append(k)
            if j < 0:
                continue
            if kommas:
                grenzen = [i] + kommas + [j]
                wahl = [a[grenzen[x] + 1:grenzen[x + 1]] for x in range(len(grenzen) - 1)]
            else:
                inhalt = "".join(ch for ch, _ in a[i + 1:j])
                m = re.match(r"(-?\d+|[A-Za-z])\.\.(-?\d+|[A-Za-z])(\.\.-?\d+)?\Z", inhalt)
                if not m:
                    continue
                x, y = m.group(1), m.group(2)
                if x.lstrip("-").isdigit() and y.lstrip("-").isdigit():
                    # Ziffern können weder "/" noch ".." bilden: Anfang und Ende stehen für alle Werte
                    wahl = [[(ch, False) for ch in v] for v in (x, y)]
                elif x.isalpha() and y.isalpha():
                    von, bis = ord(x), ord(y)
                    schritt = 1 if bis >= von else -1
                    wahl = [[(chr(v), False)] for v in range(von, bis + schritt, schritt)]
                else:
                    continue
            ergebnis: List[List[Tuple[str, bool]]] = []
            for alt in wahl:
                ergebnis += aus(a[:i] + alt + a[j + 1:], tiefe + 1)
                if len(ergebnis) > 2000:
                    raise Abgelehnt("Klammer-Ausdehnung zu groß")
            return ergebnis
        return [a]

    return aus(atome, 0)


def _daten_pruefen(text: str) -> None:
    """Argumente, die Text sind (echo, printf, Zuweisungen): keine absoluten Pfade oder "..", die
    z. B. über xargs oder Variablen zu Dateinamen werden könnten."""
    for tok in re.split(r"[\s:=,;|&()]+", text):
        if tok in _ERLAUBTE_GERAETE:
            continue
        if tok.startswith("/") and (len(tok) == 1 or tok[1].isalnum() or tok[1] in "._*?$%\x00{["):
            raise Abgelehnt(f"absoluter Pfad {tok[:40]!r}")
        if tok.startswith("~") and (len(tok) == 1 or tok[1] == "/" or tok[1].isalpha()):
            raise Abgelehnt("~ ist nicht erlaubt")
        if ".." in tok.split("/"):
            raise Abgelehnt('".." ist nicht erlaubt')


class _Pruefer:
    def __init__(self, a: _Analyse):
        self.a = a

    # -------------------------------------------------------------- Variablen
    def sicher_nichtleer(self, name: str) -> bool:
        q = self.a.quellen.get(name, set())
        return bool(q) and q <= {"wert", "schleife", "zahl"}

    def variablen(self) -> None:
        for name, _index, _arg in self.a.variablen:
            if name == "0":
                raise Abgelehnt("$0 ist nicht erlaubt")
            if name.isdigit() or name in _SONDERVARIABLEN or name in self.a.quellen:
                continue
            if name in ("PWD", "OLDPWD"):
                raise Abgelehnt(f"${name} ist nicht erlaubt")
            raise Abgelehnt(f"Variable ${name} wird nirgends gesetzt")

    # -------------------------------------------------------------- Pfade
    def pfad(self, w: _Wort, ziel: bool = False, umleitung: bool = False) -> None:
        """Ein Dateiname. ziel=True: wird geschrieben, verändert oder gelöscht."""
        for atome in _klammern(w):
            s = "".join(c for c, _ in atome)
            if not s:
                continue
            if s.startswith("~") and not atome[0][1]:
                raise Abgelehnt("~ ist nicht erlaubt")
            versatz = 0
            m = re.match(r"-[A-Za-z0-9](?=[/~])|--[\w-]+=", s)
            if m:
                versatz = len(m.group(0))
                s, atome = s[versatz:], atome[versatz:]
            if s in _ERLAUBTE_GERAETE and (not ziel or umleitung):
                continue
            if s.startswith("/"):
                raise Abgelehnt(f"absoluter Pfad {s[:40]!r}")
            if s.startswith("~"):
                raise Abgelehnt("~ ist nicht erlaubt")
            pos = 0
            for teil in s.split("/"):
                unquoted = [not atome[pos + k][1] and atome[pos + k][0] in "*?[" for k in range(len(teil))]
                pos += len(teil) + 1
                if teil == "..":
                    raise Abgelehnt('".." ist nicht erlaubt')
                if teil.startswith(".") and any(unquoted) and fnmatch.fnmatchcase("..", teil):
                    raise Abgelehnt(f"Muster {teil!r} kann auf den übergeordneten Ordner passen")
            if s.startswith("\x00") and s[1:2] == "/":
                self._anfangsvariable(w, ziel)

    def _anfangsvariable(self, w: _Wort, ziel: bool) -> None:
        erste = next((t for t in w.teile if not (t[0] == "lit" and not t[1])), None)
        if erste is None or erste[0] == "arith":
            return
        if erste[0] == "sub":
            if ziel and not re.match(r"\s*(?:basename|dirname)\b", erste[1]):
                raise Abgelehnt("Befehlsergebnis am Pfadanfang beim Schreiben/Löschen ist nicht erlaubt")
            return
        if erste[0] == "var":
            name = erste[1]
            if name == "HOME":
                return
            if ziel and not self.sicher_nichtleer(name):
                raise Abgelehnt(f"${name}/... könnte bei leerem Wert zu einem absoluten Pfad werden")

    def daten(self, w: _Wort, escapes: bool = False) -> None:
        for atome in _klammern(w):
            s = "".join(c for c, _ in atome)
            _daten_pruefen(s)
            if escapes:
                for m in re.finditer(r"\\(x[0-9A-Fa-f]|u[0-9A-Fa-f]|U[0-9A-Fa-f]|[0-7]{1,4})", s):
                    if m.group(1) not in ("0", "033", "33", "0033"):
                        raise Abgelehnt("Zeichencodes (\\x.., \\NNN) sind nicht erlaubt")

    # -------------------------------------------------------------- Umleitungen
    def umleitung(self, um: tuple) -> None:
        op, w = um
        if op == "<<":
            _daten_pruefen(w.literal() or "")
        elif op == "<<<":
            self.daten(w)
        elif op in (">&", "<&") and re.match(r"\d+-?\Z|-\Z", w.flach()):
            return
        else:
            self.pfad(w, ziel=op != "<", umleitung=True)

    # -------------------------------------------------------------- Befehle
    def alles(self) -> None:
        self.variablen()
        for um in self.a.umleitungen:
            self.umleitung(um)
        for w in self.a.daten:
            self.daten(w)
        for b in self.a.befehle:
            for name, wert in b.zuweisungen:
                self.zuweisung(name, wert)
            for um in b.umleitungen:
                self.umleitung(um)
        for b in self.a.befehle:
            if not b.woerter:
                continue
            kopf = b.woerter[0]
            name = kopf.literal()
            unquoted = "".join(t[1] for t in kopf.teile if t[0] == "lit" and not t[2])
            if name is None:
                raise Abgelehnt("Befehlsname aus Variable oder Ersetzung ist nicht erlaubt")
            if name != "[" and any(c in unquoted for c in "*?[{~"):
                raise Abgelehnt(f"Befehlsname {name!r} ist nicht erlaubt")
            self.befehl(name, b.woerter[1:])

    def vor_zuweisungen(self) -> None:
        """Muss vor alles() laufen: woher stammt der Wert jeder Variable?"""
        for b in self.a.befehle:
            for name, wert in b.zuweisungen:
                self.a.setze(name, self._herkunft(wert))

    def _herkunft(self, wert: Optional[_Wort]) -> str:
        if wert is None or not wert.teile or wert.flach() == "":
            return "leer"
        t = wert.teile
        if len(t) == 1 and t[0][0] == "arith":
            return "zahl"
        if len(t) == 1 and t[0][0] == "var" and t[0][3] is not None and t[0][3].flach() \
                and all(x[0] == "lit" for x in t[0][3].teile):
            return "wert"  # ${1:-.} u. Ä.
        if all(x[0] == "lit" for x in t):
            return "wert" if "".join(x[1] for x in t) else "leer"
        return "befehl"

    def zuweisung(self, name: str, wert: Optional[_Wort]) -> None:
        _zuweisung_pruefen(name)
        if wert is not None and wert.teile:
            self.daten(wert)

    def _optionen(self, args: List[_Wort], mit_wert: str = "", lang_mit_wert: Sequence[str] = (),
                  verboten: str = "", lang_verboten: Sequence[str] = (), lang_bekannt: Sequence[str] = ()
                  ) -> Tuple[List[Tuple[str, _Wort]], List[_Wort]]:
        """Trennt Optionen und Operanden. Rückgabe: (Liste (Option, Wert), Operanden). Abgekürzte lange
        Optionen (GNU erlaubt --expr für --expression) werden auf die bekannten Namen aufgelöst."""
        optionen: List[Tuple[str, _Wort]] = []
        operanden: List[_Wort] = []
        i, ende = 0, False
        while i < len(args):
            w = args[i]
            s = w.flach()
            i += 1
            if ende or not s.startswith("-") or len(s) == 1:
                operanden.append(w)
                continue
            if s == "--":
                ende = True
                continue
            if s.startswith("--"):
                name = s.split("=", 1)[0]
                laenge = len(name)
                if "\x00" in name:
                    raise Abgelehnt("Option aus Variable ist nicht erlaubt")
                for v in lang_verboten:
                    if v.startswith(name):
                        raise Abgelehnt(f"Option {name} ist nicht erlaubt")
                bekannt = set(lang_mit_wert) | set(lang_bekannt)
                if name not in bekannt:
                    treffer = sorted(v for v in bekannt if v.startswith(name))
                    if len(treffer) > 1:
                        raise Abgelehnt(f"Option {name} ist mehrdeutig abgekürzt")
                    name = treffer[0] if treffer else name
                if "=" in s:
                    optionen.append((name, w.ab(laenge + 1)))
                elif name in lang_mit_wert and i < len(args):
                    optionen.append((name, args[i]))
                    i += 1
                else:
                    optionen.append((name, _Wort()))
                continue
            k = 1
            while k < len(s):
                ch = s[k]
                if ch == "\x00":
                    break
                if ch in verboten:
                    raise Abgelehnt(f"Option -{ch} ist nicht erlaubt")
                if ch in mit_wert:
                    wert = w.ab(k + 1)
                    if not wert.teile and i < len(args):
                        wert = args[i]
                        i += 1
                    optionen.append(("-" + ch, wert))
                    break
                optionen.append(("-" + ch, _Wort()))
                k += 1
        return optionen, operanden

    def befehl(self, name: str, args: List[_Wort]) -> None:
        if name in self.a.funktionen:
            for w in args:
                self.daten(w)
            return
        if "/" in name or (name not in BASH_PROGRAMME and name not in _BASH_BUILTINS):
            raise Abgelehnt(f"Programm {name[:40]!r} ist nicht erlaubt")
        m = getattr(self, "_p_" + {"[": "test", ":": "nichts"}.get(name, name), None)
        if m is None:
            m = self._p_nichts if name in ("true", "false", "break", "continue", "return", "exit", "shift") else None
        if m is not None:
            m(args)
            return
        ziel = name in ("rm", "mv", "cp", "gzip", "gunzip")
        regeln = {
            "ls": dict(mit_wert="IwT", lang_mit_wert=("--ignore", "--width", "--sort", "--time", "--block-size")),
            "wc": {}, "cat": {}, "dirname": {},
            "basename": dict(mit_wert="s", lang_mit_wert=("--suffix",)),
            "head": dict(mit_wert="nc", lang_mit_wert=("--lines", "--bytes")),
            "tail": dict(mit_wert="nc", lang_mit_wert=("--lines", "--bytes")),
            "du": dict(mit_wert="dBXt", lang_mit_wert=("--max-depth", "--exclude", "--threshold")),
            "mkdir": dict(mit_wert="m", lang_mit_wert=("--mode",)),
            "touch": dict(mit_wert="dtr", lang_mit_wert=("--date", "--reference")),
            "rm": dict(lang_verboten=("--no-preserve-root",)),
            "mv": dict(mit_wert="tS", lang_mit_wert=("--target-directory", "--suffix")),
            "cp": dict(mit_wert="tS", lang_mit_wert=("--target-directory", "--suffix"), verboten="s",
                       lang_verboten=("--symbolic-link",)),
            "gzip": dict(mit_wert="S"), "gunzip": dict(mit_wert="S"),
        }[name]
        if name in ("dirname", "basename") and any(t[0] == "var" and t[1] == "HOME" for w in args for t in w.teile):
            raise Abgelehnt(f"{name} $HOME ist nicht erlaubt")
        optionen, operanden = self._optionen(args, **regeln)
        for opt, wert in optionen:
            if not wert.teile:
                continue
            if opt in ("-t", "--target-directory") and name in ("cp", "mv"):
                self.pfad(wert, ziel=True)
            elif opt in ("-r", "--reference", "-X"):
                self.pfad(wert)
            else:
                self.daten(wert)
        for w in operanden:
            self.pfad(w, ziel=ziel)

    # einzelne Programme ------------------------------------------------
    def _p_nichts(self, args):
        for w in args:
            self.daten(w)

    def _p_echo(self, args):
        for w in args:
            self.daten(w, escapes=True)

    def _p_printf(self, args):
        if args and args[0].literal() == "-v" and len(args) > 1:
            name = args[1].literal() or ""
            self.zuweisung(name.split("[")[0], None)
            args = args[2:]
        for w in args:
            self.daten(w, escapes=True)

    def _p_seq(self, args):
        for w in args:
            self.daten(w)

    def _p_tr(self, args):
        self._optionen(args)

    def _p_set(self, args):
        for w in args:
            self.daten(w)

    def _p_shopt(self, args):
        pass

    def _p_date(self, args):
        optionen, operanden = self._optionen(args, mit_wert="dfr", verboten="s",
                                             lang_mit_wert=("--date", "--file", "--reference"),
                                             lang_verboten=("--set",))  # --rfc-* bleiben unberührt
        for opt, wert in optionen:
            if opt in ("-f", "-r", "--file", "--reference"):
                self.pfad(wert)
        for w in operanden:
            if not w.flach().startswith("+"):
                self.daten(w)

    def _p_test(self, args):
        if args and args[-1].literal() == "]":
            args = args[:-1]
        for w in args:
            if w.flach() not in ("!", "=", "==", "!=", "<", ">", "-a", "-o", "(", ")"):
                self.pfad(w)

    def _p_chmod(self, args):
        optionen, operanden = self._optionen(args, lang_mit_wert=("--reference",))
        referenz = [w for o, w in optionen if o == "--reference"]
        for w in referenz:
            self.pfad(w)
        for w in (operanden if referenz else operanden[1:]):
            self.pfad(w, ziel=True)

    def _p_sort(self, args):
        optionen, operanden = self._optionen(
            args, mit_wert="kotTS",
            lang_mit_wert=("--key", "--output", "--field-separator", "--temporary-directory", "--buffer-size",
                           "--files0-from", "--random-source"),
            lang_verboten=("--compress-program",))
        for opt, wert in optionen:
            if opt in ("-o", "--output"):
                self.pfad(wert, ziel=True)
            elif opt in ("-T", "--temporary-directory", "--random-source", "--files0-from"):
                self.pfad(wert)
        for w in operanden:
            self.pfad(w)

    def _p_uniq(self, args):
        _, operanden = self._optionen(args, mit_wert="fsw")
        for k, w in enumerate(operanden):
            self.pfad(w, ziel=k == 1)

    def _p_cut(self, args):
        _, operanden = self._optionen(args, mit_wert="bcdf",
                                      lang_mit_wert=("--delimiter", "--fields", "--characters", "--bytes"))
        for w in operanden:
            self.pfad(w)

    def _p_grep(self, args):
        optionen, operanden = self._optionen(
            args, mit_wert="efABCmdD",
            lang_mit_wert=("--regexp", "--file", "--max-count", "--include", "--exclude", "--exclude-dir",
                           "--exclude-from", "--after-context", "--before-context", "--context", "--label"))
        muster_als_option = any(o in ("-e", "--regexp", "-f", "--file") for o, _ in optionen)
        for opt, wert in optionen:
            if opt in ("-f", "--file", "--exclude-from"):
                self.pfad(wert)
        for k, w in enumerate(operanden):
            if k == 0 and not muster_als_option:
                continue  # Suchmuster
            self.pfad(w)

    def _p_sed(self, args):
        neu = []
        for w in args:  # -i nimmt alles danach als Suffix (-i.bak), sonst würde es als Option gelesen
            m = re.match(r"-[nrEszu]*i", w.flach())
            neu.append(_Wort([("lit", m.group(0), False)]) if m else w)
        args = neu
        optionen, operanden = self._optionen(
            args, mit_wert="el", verboten="f", lang_mit_wert=("--expression", "--line-length"),
            lang_verboten=("--file",), lang_bekannt=("--in-place",))
        ersetzt = any(o in ("-i", "--in-place") for o, _ in optionen)
        skripte = [w for o, w in optionen if o in ("-e", "--expression")]
        if not skripte and operanden:
            skripte, operanden = operanden[:1], operanden[1:]
        for w in skripte:
            _sed_pruefen(w.flach().replace("\x00", "X"))
        for w in operanden:
            self.pfad(w, ziel=ersetzt)

    def _p_awk(self, args):
        rest = list(args)
        programm = None
        while rest:
            s = rest[0].flach()
            if s == "--":
                rest = rest[1:]
                break
            if s.startswith("-F"):
                wert = rest[0].ab(2) if len(s) > 2 else (rest[1] if len(rest) > 1 else _Wort())
                self.daten(wert)
                rest = rest[1 if len(s) > 2 else 2:]
                continue
            if s.startswith("-v"):
                wert = rest[0].ab(2) if len(s) > 2 else (rest[1] if len(rest) > 1 else _Wort())
                self.daten(wert)
                rest = rest[1 if len(s) > 2 else 2:]
                continue
            if s.startswith("-"):
                raise Abgelehnt(f"awk-Option {s[:20]!r} ist nicht erlaubt")
            break
        if rest:
            programm, rest = rest[0], rest[1:]
            _awk_pruefen(programm.flach().replace("\x00", "X"))
        for w in rest:
            if re.match(r"[A-Za-z_]\w*=", w.flach()):
                self.daten(w)
            else:
                self.pfad(w)

    def _p_find(self, args):
        k = 0
        while k < len(args) and args[k].flach() in ("-H", "-L", "-P"):
            k += 1
        start = []
        while k < len(args) and not (args[k].flach().startswith("-") or args[k].flach() in ("(", "!", ",", ")")):
            start.append(args[k])
            k += 1
        ziel = False
        mit_wert = {"-name", "-iname", "-path", "-ipath", "-wholename", "-iwholename", "-regex", "-iregex", "-lname",
                    "-ilname", "-type", "-xtype", "-size", "-mtime", "-atime", "-ctime", "-mmin", "-amin", "-cmin",
                    "-user", "-group", "-uid", "-gid", "-perm", "-links", "-inum", "-maxdepth", "-mindepth",
                    "-regextype", "-used", "-fstype", "-printf", "-newermt"}
        ohne_wert = {"-delete", "-print", "-print0", "-prune", "-empty", "-readable", "-writable", "-executable",
                     "-not", "-and", "-or", "-a", "-o", "-depth", "-d", "-mount", "-xdev", "-ls", "-quit", "-true",
                     "-false", "-noleaf", "-follow", "-daystart", "-nouser", "-nogroup", "(", ")", "!", ",",
                     "-ignore_readdir_race"}
        while k < len(args):
            w = args[k]
            s = w.flach()
            k += 1
            if s in ("-exec", "-execdir", "-ok", "-okdir"):
                teil = []
                while k < len(args) and args[k].flach() not in (";", "+"):
                    teil.append(args[k])
                    k += 1
                k += 1
                if not teil:
                    raise Abgelehnt("find -exec ohne Befehl")
                name = teil[0].literal()
                if name not in BASH_PROGRAMME:
                    raise Abgelehnt(f"find -exec {str(name)[:30]!r} ist nicht erlaubt")
                if name in ("rm", "mv", "cp", "chmod", "sed"):
                    ziel = True
                _kein_platzhalter_im_programm(name, teil[1:], "{}")
                self.befehl(name, teil[1:])
                continue
            if s in ("-fprint", "-fprint0", "-fls", "-fprintf"):
                if k < len(args):
                    self.pfad(args[k], ziel=True)
                k += 2 if s == "-fprintf" else 1
                continue
            if s in ("-newer", "-anewer", "-cnewer", "-samefile"):
                if k < len(args):
                    self.pfad(args[k])
                k += 1
                continue
            if s in mit_wert:
                if s == "-printf" and k < len(args):
                    self.daten(args[k])
                k += 1
                continue
            if s not in ohne_wert:
                raise Abgelehnt(f"find-Ausdruck {s[:30]!r} ist nicht erlaubt")
            if s == "-delete":
                ziel = True
        for w in start:
            self.pfad(w, ziel=ziel)

    def _p_xargs(self, args):
        k = 0
        platzhalter = None
        while k < len(args):
            s = args[k].flach()
            if s == "--":
                k += 1
                break
            if not s.startswith("-") or s == "-":
                break
            if s in ("-0", "--null", "-r", "--no-run-if-empty", "-t", "--verbose", "-x", "--exit"):
                k += 1
                continue
            m = re.match(r"-([nLPsdEIa])(.*)\Z", s, re.S)
            if m:
                wert = args[k].ab(2) if m.group(2) else (args[k + 1] if k + 1 < len(args) else _Wort())
                if m.group(1) == "I":
                    platzhalter = wert.flach()
                k += 1 if m.group(2) else 2
                self.pfad(wert) if m.group(1) == "a" else self.daten(wert)
                continue
            if s.startswith("-i"):
                platzhalter = s[2:] or "{}"
                k += 1
                continue
            if s.startswith(("--max-args", "--max-lines", "--delimiter", "--max-procs", "--replace",
                             "--max-chars", "--eof")):
                if s.startswith("--replace"):
                    platzhalter = s.partition("=")[2] or "{}"
                k += 1 if "=" in s or s == "--replace" else 2
                continue
            raise Abgelehnt(f"xargs-Option {s[:30]!r} ist nicht erlaubt")
        rest = args[k:]
        if not rest:
            return
        name = rest[0].literal()
        if name not in BASH_PROGRAMME or name == "xargs":
            raise Abgelehnt(f"xargs {str(name)[:30]!r} ist nicht erlaubt")
        if platzhalter:
            _kein_platzhalter_im_programm(name, rest[1:], platzhalter)
        self.befehl(name, rest[1:])

    def _p_tar(self, args):
        kurz = set("cxtrufzjJavkpOmhSCTXbsZ")
        lang = {"--create", "--extract", "--get", "--list", "--file", "--gzip", "--gunzip", "--ungzip", "--verbose",
                "--directory", "--exclude", "--bzip2", "--xz", "--keep-old-files", "--overwrite",
                "--strip-components", "--wildcards", "--no-recursion", "--recursion", "--sort", "--remove-files",
                "--totals", "--to-stdout", "--auto-compress", "--no-same-owner", "--preserve-permissions",
                "--same-owner", "--numeric-owner", "--owner", "--group", "--mtime", "--update", "--append"}
        mit_wert = "fCTXb"
        rest = list(args)

        def wert_pruefen(buchstabe: str, w: _Wort) -> None:
            if buchstabe == "f":
                if ":" in w.flach():
                    raise Abgelehnt("tar-Archiv auf anderem Rechner (mit ':') ist nicht erlaubt")
                if w.flach() != "-":
                    self.pfad(w, ziel=True)
            elif buchstabe in "CTX":
                self.pfad(w, ziel=buchstabe == "C")

        if rest and not rest[0].flach().startswith("-"):
            buendel = rest.pop(0).literal()
            if not buendel or not set(buendel) <= kurz:
                raise Abgelehnt("tar-Optionen nicht erlaubt")
            for ch in buendel:
                if ch in mit_wert and rest:
                    wert_pruefen(ch, rest.pop(0))
        i = 0
        while i < len(rest):
            w = rest[i]
            s = w.flach()
            i += 1
            if s.startswith("--"):
                name = s.split("=", 1)[0]
                if name == "--":
                    continue
                if name not in lang:
                    raise Abgelehnt(f"tar-Option {name[:30]!r} ist nicht erlaubt")
                if "=" in s:
                    wert = w.ab(len(name) + 1)
                elif name in ("--file", "--directory", "--exclude", "--strip-components") and i < len(rest):
                    wert, i = rest[i], i + 1
                else:
                    continue
                if name == "--file":
                    wert_pruefen("f", wert)
                elif name == "--directory":
                    wert_pruefen("C", wert)
                continue
            if s.startswith("-") and len(s) > 1:
                for k, ch in enumerate(s[1:], 1):
                    if ch not in kurz:
                        raise Abgelehnt(f"tar-Option -{ch} ist nicht erlaubt")
                    if ch in mit_wert:
                        wert = w.ab(k + 1)
                        if not wert.teile and i < len(rest):
                            wert, i = rest[i], i + 1
                        wert_pruefen(ch, wert)
                        break
                continue
            self.pfad(w)

    def _p_cd(self, args):
        operanden = [w for w in args if w.flach() not in ("-L", "-P", "--")]
        if len(operanden) > 1:
            raise Abgelehnt("cd mit mehreren Zielen")
        for w in operanden:
            if w.flach() == "-":
                continue
            for t in w.teile:
                if t[0] in ("sub", "arith") or (t[0] == "var" and t[1] != "HOME"
                                                 and not self.sicher_nichtleer(t[1])):
                    raise Abgelehnt("cd in ein berechnetes Ziel ist nicht erlaubt")
            self.pfad(w, ziel=True)

    def _namen(self, args, mit_wert: str) -> None:
        optionen, operanden = self._optionen(args, mit_wert=mit_wert, verboten="C")
        for opt, wert in optionen:
            if opt == "-a" and wert.literal():
                self.zuweisung(wert.literal(), None)
        for w in operanden:
            self.zuweisung((w.literal() or "").split("[")[0], None)

    def _p_read(self, args):
        self._namen(args, "pdnNtuia")

    def _p_mapfile(self, args):
        self._namen(args, "dnOsuc")

    _p_readarray = _p_mapfile

    def _deklaration(self, args):
        for w in args:
            s = w.flach()
            if s.startswith(("-", "+")):
                if "n" in s:
                    raise Abgelehnt("declare -n ist nicht erlaubt")
                continue
            m = re.match(r"([A-Za-z_]\w*)(\[[^=]*\])?(\+?=)?", s)
            if not m:
                raise Abgelehnt("Deklaration nicht verstanden")
            self.zuweisung(m.group(1), w.ab(len(m.group(0))) if m.group(3) else None)

    _p_local = _p_declare = _p_export = _p_readonly = _deklaration

    def _p_let(self, args):
        for w in args:
            self.a.arithmetik(w.literal() or "x")


def _kein_platzhalter_im_programm(name: str, args: List[_Wort], platzhalter: str) -> None:
    """sed-/awk-Programme aus Dateinamen oder stdin (find -exec sed {}, xargs -I{} awk {}) sind verboten."""
    if name not in ("sed", "awk"):
        return
    k = 0
    while k < len(args):
        s = args[k].flach()
        if name == "awk" and s.startswith(("-F", "-v")):
            k += 1 if len(s) > 2 else 2
            continue
        if name == "sed" and s in ("-e", "--expression") and k + 1 < len(args):
            programm = args[k + 1].flach()
        elif s.startswith("-") and len(s) > 1:
            k += 1
            continue
        else:
            programm = s
        if platzhalter in programm:
            raise Abgelehnt(f"{name}-Programm aus Dateinamen oder stdin ist nicht erlaubt")
        return


def _deklarierte_namen(a: _Analyse) -> None:
    """Namen aus read/mapfile/declare/printf -v vor der Prüfung als gesetzt eintragen."""
    for b in a.befehle:
        if not b.woerter:
            continue
        name = b.woerter[0].literal()
        args = [w.literal() for w in b.woerter[1:]]
        if name in ("read", "mapfile", "readarray"):
            namen = [x for x in args if x and re.match(r"[A-Za-z_]\w*\Z", x)]
            for x in namen or (["REPLY"] if name == "read" else ["MAPFILE"]):
                a.setze(x, "eingabe")
        elif name in ("local", "declare", "export", "readonly"):
            for w in b.woerter[1:]:
                m = re.match(r"([A-Za-z_]\w*)(\[[^=]*\])?(\+?=)?", w.flach())
                if m:
                    a.setze(m.group(1), "befehl" if m.group(3) else "eingabe")
        elif name == "printf" and len(args) > 2 and args[0] == "-v" and args[1]:
            a.setze(args[1].split("[")[0], "befehl")


def _sed_pruefen(s: str) -> None:
    """Lässt nur sed-Befehle zu, die weder Programme starten noch Dateien lesen oder schreiben."""
    n = len(s)

    def teil(i: int, d: str, regex: bool) -> int:
        while i < n:
            c = s[i]
            if c == "\\":
                i += 2
                continue
            if regex and c == "[" and d != "[":
                j = i + 1
                if s[j:j + 1] == "^":
                    j += 1
                if s[j:j + 1] == "]":
                    j += 1
                k = s.find("]", j)
                if k >= 0:
                    i = k + 1
                    continue
            if c == d:
                return i + 1
            i += 1
        raise Abgelehnt("sed-Ausdruck nicht abgeschlossen")

    def adresse(i: int) -> int:
        if i < n and (s[i].isdigit() or s[i] in "+~"):
            i += 1
            while i < n and (s[i].isdigit() or s[i] == "~"):
                i += 1
        elif i < n and s[i] == "$":
            i += 1
        elif i < n and s[i] in "/\\":
            d = "/"
            if s[i] == "\\":
                i += 1
                d = s[i:i + 1]
            i = teil(i + 1, d, True)
            while i < n and s[i] in "IM":
                i += 1
        return i

    i = 0
    while i < n:
        if s[i] in " \t;\n{}":
            i += 1
            continue
        if s[i] == "#":
            j = s.find("\n", i)
            i = n if j < 0 else j
            continue
        i = adresse(i)
        while i < n and s[i] in " \t":
            i += 1
        if s[i:i + 1] == ",":
            i += 1
            while i < n and s[i] in " \t":
                i += 1
            i = adresse(i)
        while i < n and s[i] in " \t!":
            i += 1
        if i >= n:
            raise Abgelehnt("sed: Adresse ohne Befehl")
        c = s[i]
        i += 1
        if c in "{}pPdDgGhHxnNzF=":
            continue
        if c in "qQl":
            while i < n and s[i] in " \t0123456789":
                i += 1
        elif c in "aic":
            while i < n:
                if s[i] == "\\":
                    i += 2
                    continue
                if s[i] == "\n":
                    break
                i += 1
        elif c in "btT:v":
            while i < n and s[i] not in ";\n":
                i += 1
        elif c in "sy":
            d = s[i:i + 1]
            if not d or d in "\n\\":
                raise Abgelehnt("sed: ungültiges Trennzeichen")
            i = teil(i + 1, d, c == "s")
            i = teil(i, d, False)
            if c == "s":
                while i < n and s[i] not in ";\n}":
                    if s[i] in "ew":
                        raise Abgelehnt("sed: die Schalter e und w sind nicht erlaubt")
                    if s[i] not in "gpiIMm0123456789 \t":
                        raise Abgelehnt("sed: unbekannter Schalter")
                    i += 1
        else:
            raise Abgelehnt(f"sed-Befehl {c!r} ist nicht erlaubt")


def _awk_pruefen(p: str) -> None:
    """Kein system(), getline, Pipe, Schreiben in Dateien oder ARGV-Zugriff."""
    code: List[str] = []
    vorher = ""
    i, n = 0, len(p)
    while i < n:
        c = p[i]
        if c == "#":
            j = p.find("\n", i)
            i = n if j < 0 else j
            continue
        if c == '"' or (c == "/" and vorher in ("", "(", ",", "{", ";", "!", "~", "&", "|", "?", ":", "=", "}", "\n")):
            j = i + 1
            while j < n and p[j] != c and p[j] != "\n":
                j += 2 if p[j] == "\\" else 1
            code.append('""' if c == '"' else "/re/")
            vorher = '"'
            i = j + 1
            continue
        code.append(c)
        if not c.isspace() or c == "\n":
            vorher = c
        i += 1
    q = "".join(code)
    if re.search(r"\b(system|getline|ARGV|ARGC|PROCINFO)\b", q) or "@" in q:
        raise Abgelehnt("awk: system/getline/ARGV sind nicht erlaubt")
    if re.search(r"(?<!\|)\|(?!\|)", q):
        raise Abgelehnt("awk: Pipes sind nicht erlaubt")
    for m in re.finditer(r"\b(?:print|printf)\b", q):
        tiefe = 0
        letzte = ""
        for ch in q[m.end():]:
            if ch in "([":
                tiefe += 1
            elif ch in ")]":
                tiefe -= 1
            elif tiefe <= 0 and ch in ";}":
                break
            elif tiefe <= 0 and ch == "\n" and letzte not in (",", "\\", "&", "|", "?", ":", "(", "{"):
                break
            elif tiefe <= 0 and ch == ">":
                raise Abgelehnt("awk: Schreiben in Dateien ist nicht erlaubt")
            if not ch.isspace():
                letzte = ch


def bash_pruefen(skript: str) -> Optional[str]:
    """None, wenn das Skript ausgeführt werden darf, sonst der Ablehnungsgrund."""
    try:
        if len(skript) > 4000:
            raise Abgelehnt("Skript zu lang")
        if "\x00" in skript:
            raise Abgelehnt("Nullbyte")
        a = _Analyse()
        a.skript(skript)
        p = _Pruefer(a)
        p.vor_zuweisungen()
        _deklarierte_namen(a)
        p.alles()
        return None
    except Abgelehnt as e:
        return str(e)
    except (IndexError, ValueError, RecursionError) as e:
        return f"Befehl nicht verstanden ({type(e).__name__})"


def extract_bash(answer: str) -> Optional[str]:
    """Der erste Shell-Codeblock; ohne Blöcke ein einzelner Befehl oder "$ "-Zeilen."""
    blocks = code_blocks(answer)
    if blocks:
        shell = [c for l, c in blocks if l in ("bash", "sh", "shell", "zsh", "console", "shellscript", "")]
        code = shell[0] if shell else blocks[0][1]
    else:
        erstes = tuple(BASH_PROGRAMME) + ("for", "while", "if", "cd", "[", "[[")

        def befehlszeile(z: str) -> bool:
            return z.split()[:1] != [] and z.split()[0] in erstes

        zeilen = [z.strip() for z in answer.strip().split("\n") if z.strip()]
        inline = [x for x in re.findall(r"`([^`\n]+)`", answer) if befehlszeile(x) and " " in x]
        if any(z.startswith("$ ") for z in zeilen):
            code = "\n".join(z for z in zeilen if z.startswith("$ "))
        elif len(zeilen) == 1 and befehlszeile(zeilen[0]):
            code = zeilen[0]
        elif inline:
            code = inline[0]
        elif zeilen and befehlszeile(zeilen[0]) and all(befehlszeile(z) or z in ("done", "fi") for z in zeilen):
            code = "\n".join(zeilen)
        else:
            return None
    zeilen = code.split("\n")
    if any(z.startswith("$ ") for z in zeilen):  # Konsolen-Mitschnitt: nur die Eingaben
        code = "\n".join(z[2:] for z in zeilen if z.startswith("$ "))
    return code.strip("\n") + "\n" if code.strip() else None


# ============================================================================ Ausführung in der Sandbox
# Code aus dem Modell (Python, Bash, JavaScript) läuft nur in dieser Abschottung; lässt sie sich nicht
# einrichten oder nachweisen, wird nichts ausgeführt (Aufgabe "übersprungen" mit Grund). Schichten:
#   unshare      eigene Namensräume für Mounts, Prozesse, Netz und IPC (ohne root zusätzlich Benutzer)
#   eigene Wurzel nur Systemordner und Interpreter, nur lesend; eigenes /dev und /proc; kein /root, /home,
#                /run, /tmp des Rechners, also weder fremde Dateien noch Unix-Sockets
#   tmpfs        alles Beschreibbare liegt in einem kleinen Speicher-Dateisystem (Platte füllen geht nicht)
#   Prozess 1    das Startprogramm; nach dem Lauf oder Zeitlimit beendet es jeden übrigen Prozess
#   Rechte       als root: Benutzer nobody; keine Capabilities, no_new_privs, Landlock, seccomp, rlimits
NOBODY = 65534
_PLATZ = 64 << 20          # Bytes, die ein Lauf insgesamt schreiben kann (tmpfs)
_PLATZ_DATEIEN = 4096      # Dateien und Ordner darin

# Landlock (Linux-Sicherheitsmodul) ohne Zusatzpakete: erlaubte Pfade je Art, alles andere ist gesperrt.
_LANDLOCK_QUELLE = r'''
def _kern_landlock(regeln):
    """regeln: [(pfad oder offener O_PATH-Deskriptor, "lesen" | "daten" | "schreiben" | "geraet" | "anhaengen")].
    Zusätzlich (je nach Kernel) keine TCP-Verbindungen und keine Signale nach außen. Gibt die ABI-Version
    zurück, 0 wenn der Kernel zu alt ist oder Landlock abgeschaltet ist."""
    import ctypes, os, stat
    libc = ctypes.CDLL(None, use_errno=True)
    libc.syscall.restype = ctypes.c_long
    abi = libc.syscall(ctypes.c_long(444), None, ctypes.c_size_t(0), ctypes.c_uint32(1))
    if abi < 2:  # ABI 1 verbietet auch mv zwischen Ordnern
        return 0

    def pruef(r, was):
        if r < 0:
            raise OSError(ctypes.get_errno(), "Landlock: " + was)
        return r

    ausfuehren, datei_schreiben, datei_lesen, ordner_lesen = 1, 2, 4, 8
    ordner_weg, datei_weg = 1 << 4, 1 << 5
    anlegen_ordner, anlegen_datei, anlegen_fifo = 1 << 7, 1 << 8, 1 << 10  # Geräte, Sockets, Links: nie
    verschieben, kuerzen, geraet_ioctl = 1 << 13, 1 << 14, 1 << 15
    alle = (1 << (16 if abi >= 5 else 15 if abi >= 3 else 14)) - 1
    arten = {"lesen": ausfuehren | datei_lesen | ordner_lesen, "daten": datei_lesen | ordner_lesen,
             "schreiben": datei_lesen | ordner_lesen | datei_schreiben | kuerzen | anlegen_datei | anlegen_ordner
             | anlegen_fifo | datei_weg | ordner_weg | verschieben,
             "geraet": datei_lesen | datei_schreiben | kuerzen,
             "anhaengen": datei_schreiben | kuerzen}
    nur_dateien = ausfuehren | datei_schreiben | datei_lesen | kuerzen | geraet_ioctl

    class Satz(ctypes.Structure):
        _fields_ = [("fs", ctypes.c_uint64), ("netz", ctypes.c_uint64), ("bereich", ctypes.c_uint64)]

    class Unterhalb(ctypes.Structure):
        _pack_ = 1
        _fields_ = [("erlaubt", ctypes.c_uint64), ("fd", ctypes.c_int32)]

    satz = Satz(alle, 3 if abi >= 4 else 0, 3 if abi >= 6 else 0)
    groesse = 24 if abi >= 6 else 16 if abi >= 4 else 8
    fd = pruef(libc.syscall(ctypes.c_long(444), ctypes.byref(satz), ctypes.c_size_t(groesse), ctypes.c_uint32(0)),
               "Regelsatz")
    for pfad, art in regeln:
        try:
            pfad_fd = os.dup(pfad) if isinstance(pfad, int) else os.open(pfad, os.O_PATH | os.O_CLOEXEC)
        except OSError:
            continue  # nicht vorhandene Pfade bleiben gesperrt
        rechte = arten[art] & alle
        if not stat.S_ISDIR(os.fstat(pfad_fd).st_mode):
            rechte &= nur_dateien
        if rechte:
            regel = Unterhalb(rechte, pfad_fd)
            pruef(libc.syscall(ctypes.c_long(445), ctypes.c_int(fd), ctypes.c_int(1), ctypes.byref(regel),
                               ctypes.c_uint32(0)), "Regel für %s" % pfad)
        os.close(pfad_fd)
    pruef(libc.prctl(38, 1, 0, 0, 0), "no_new_privs")
    pruef(libc.syscall(ctypes.c_long(446), ctypes.c_int(fd), ctypes.c_uint32(0)), "Einschalten")
    os.close(fd)
    return abi
'''

# Startprogramm jedes Laufs. Es läuft als Prozess 1 der neuen Namensräume, baut die eigene Wurzel, startet das
# Programm als Kind und beendet danach alle übrigen Prozesse. Das Ergebnis (oder der Grund, warum nichts lief)
# steht in status.json außerhalb der Wurzel, also für das Programm unerreichbar.
_STARTER_QUELLE = _LANDLOCK_QUELLE + r'''
import ctypes, json, os, resource, signal, stat, sys, time

LIBC = ctypes.CDLL(None, use_errno=True)
LIBC.syscall.restype = ctypes.c_long
MS_NOSUID, MS_NODEV, MS_NOEXEC, MS_BIND, MS_REC, MS_PRIVATE = 2, 4, 8, 4096, 16384, 1 << 18
RDONLY, NOSUID, NODEV, NOEXEC = 1, 2, 4, 8
# je Architektur: AUDIT_ARCH, (socket, socketpair), clone, pivot_root, keyctl, gesperrt (EPERM), "gibt es
# nicht" (ENOSYS).
# Gesperrt u. a.: ptrace, mount, unshare, setns, Schlüsselbund, bpf; ENOSYS: io_uring (umgeht sonst den
# Filter) und clone3 (Flags nicht prüfbar, glibc weicht dann auf clone aus).
SYSCALLS = {
    "x86_64": (0xC000003E, (41, 53), 56, 155, 250,
               (101, 103, 155, 161, 165, 166, 248, 249, 250, 272, 298, 308, 310, 311, 312, 321, 323,
                428, 429, 430, 431, 432, 433, 442), (425, 426, 427, 435)),
    "aarch64": (0xC00000B7, (198, 199), 220, 41, 219,
                (39, 40, 41, 51, 97, 116, 117, 217, 218, 219, 241, 268, 270, 271, 272, 280, 282,
                 428, 429, 430, 431, 432, 433, 442), (425, 426, 427, 435)),
}


def _pruef(r, was):
    if r < 0:
        raise OSError(ctypes.get_errno(), was)
    return r


def _prctl(*werte):
    return LIBC.prctl(*([werte[0]] + [ctypes.c_ulong(w) for w in werte[1:]] + [ctypes.c_ulong(0)] * (5 - len(werte))))


def _mount(quelle, ziel, art, flags, daten=None):
    _pruef(LIBC.mount(quelle.encode() if quelle else None, ziel.encode(), art.encode() if art else None,
                      ctypes.c_ulong(flags), daten.encode() if daten else None), "mount " + ziel)


def _attribute(pfad, setzen, rekursiv=True):
    class Attr(ctypes.Structure):
        _fields_ = [("setzen", ctypes.c_uint64), ("loeschen", ctypes.c_uint64),
                    ("weitergabe", ctypes.c_uint64), ("userns", ctypes.c_uint64)]

    a = Attr(setzen, 0, 0, 0)
    _pruef(LIBC.syscall(ctypes.c_long(442), ctypes.c_int(-100), ctypes.c_char_p(pfad.encode()),
                        ctypes.c_uint(0x8000 if rekursiv else 0), ctypes.byref(a),
                        ctypes.c_size_t(ctypes.sizeof(a))), "mount_setattr " + pfad)


def _spiegeln(w, pfad, tiefe=0):
    """Legt die Ordner bis pfad unter w an, Links wie außen, und liefert den Pfad ohne Links. Angelegt wird nur
    entlang echter Ordner, damit beim Aufbau kein Link aus der neuen Wurzel hinausführt."""
    if tiefe > 20:
        raise RuntimeError("zu viele Links: " + pfad)
    echt = "/"
    for teil in [t for t in pfad.split("/") if t]:
        aktuell = os.path.join(echt, teil)
        if os.path.islink(aktuell):
            ziel = os.readlink(aktuell)
            if not os.path.lexists(w + aktuell):
                os.symlink(ziel, w + aktuell)
            echt = _spiegeln(w, os.path.normpath(os.path.join(echt, ziel)), tiefe + 1)
        else:
            echt = aktuell
            if os.path.isdir(aktuell) and not os.path.lexists(w + aktuell):
                os.mkdir(w + aktuell, 0o755)
    return echt


def _einhaengen(w, quelle, ziel, gebunden):
    """Macht quelle in der neuen Wurzel w unter ziel nur lesend sichtbar."""
    if not os.path.exists(quelle):
        return
    echt = os.path.realpath(quelle)
    if ziel == quelle:
        echt = _spiegeln(w, quelle)
        if any(echt == g or echt.startswith(g + "/") for g in gebunden):
            return  # schon über einen übergeordneten Ordner sichtbar
        gebunden.append(echt)
        punkt = w + echt
    else:
        punkt = w + ziel
        os.makedirs(os.path.dirname(punkt), exist_ok=True)
    if os.path.isdir(echt):
        os.makedirs(punkt, exist_ok=True)
    else:
        os.close(os.open(punkt, os.O_CREAT | os.O_WRONLY, 0o644))
    _mount(echt, punkt, None, MS_BIND | MS_REC)
    _attribute(punkt, RDONLY | NOSUID | NODEV)


def _kopiere(quelle, ziel, besitzer, streng=True):
    """Baum quelle nach ziel (ziel gibt es noch nicht): Ordner, Dateien und Links, ohne Sonderbits (setuid),
    höchstens _PLATZ Bytes. streng=False für den vom Programm veränderten Baum: was nicht geht, fehlt."""
    stapel, ordner, inodes, rest = [(quelle, ziel)], [], {}, _PLATZ

    def eigenschaften(z, st):
        if besitzer is not None:
            os.chown(z, besitzer, besitzer)
        os.chmod(z, stat.S_IMODE(st.st_mode) & 0o777)
        os.utime(z, ns=(st.st_atime_ns, st.st_mtime_ns))

    while stapel:
        q, z = stapel.pop()
        try:
            st = os.lstat(q)
            if stat.S_ISLNK(st.st_mode):
                os.symlink(os.readlink(q), z)
                if besitzer is not None:
                    os.lchown(z, besitzer, besitzer)
            elif stat.S_ISDIR(st.st_mode):
                os.mkdir(z, 0o700)
                ordner.append((z, st))
                stapel += [(os.path.join(q, n), os.path.join(z, n)) for n in os.listdir(q)]
            elif stat.S_ISREG(st.st_mode):
                if (st.st_dev, st.st_ino) in inodes:  # harte Links nicht vervielfachen
                    os.link(inodes[(st.st_dev, st.st_ino)], z)
                    continue
                with open(q, "rb") as f, open(z, "wb") as g:
                    daten = f.read(rest)
                    g.write(daten)
                    rest -= len(daten)
                inodes[(st.st_dev, st.st_ino)] = z
                eigenschaften(z, st)
            # FIFOs, Sockets und Geräte werden nicht übernommen
        except OSError:
            if streng:
                raise
    for z, st in reversed(ordner):  # erst nach dem Füllen, auch 500er-Ordner müssen gefüllt werden
        eigenschaften(z, st)


def _wurzel_bauen(cfg):
    _mount(None, "/", None, MS_REC | MS_PRIVATE)
    w = cfg["wurzel"]
    _mount("tmpfs", w, "tmpfs", MS_NOSUID | MS_NODEV, "mode=755,size=1m,nr_inodes=%d" % _PLATZ_DATEIEN)
    kasten = w + "/sandkasten"
    os.mkdir(kasten, 0o755)
    _mount("tmpfs", kasten, "tmpfs", MS_NOSUID | MS_NODEV | MS_NOEXEC,  # Geschriebenes nicht ausführbar
           "mode=755,size=%d,nr_inodes=%d" % (_PLATZ, _PLATZ_DATEIEN))
    for name in os.listdir(cfg["inhalt"]):
        _kopiere(os.path.join(cfg["inhalt"], name), os.path.join(kasten, name),
                 cfg["benutzer"] if name in cfg["schreiben"] else None)
    for name in cfg["schreiben"]:
        d = os.path.join(kasten, name)
        if not os.path.isdir(d):
            os.mkdir(d, 0o700)
            if cfg["benutzer"] is not None:
                os.chown(d, cfg["benutzer"], cfg["benutzer"])
    os.mkdir(w + "/tmp", 0o755)
    if "tmp" in cfg["schreiben"]:
        _mount(kasten + "/tmp", w + "/tmp", None, MS_BIND)
    gebunden = []
    for quelle, ziel in sorted(cfg["lesen"], key=lambda x: len(os.path.realpath(x[0]))):
        _einhaengen(w, quelle, ziel, gebunden)
    os.makedirs(w + "/dev", exist_ok=True)
    for name in ("null", "zero", "urandom", "random"):
        punkt = w + "/dev/" + name
        os.close(os.open(punkt, os.O_CREAT | os.O_WRONLY, 0o666))
        _mount("/dev/" + name, punkt, None, MS_BIND)
        _attribute(punkt, RDONLY | NOSUID | NOEXEC)
    for name, ziel in (("fd", "/proc/self/fd"), ("stdin", "/proc/self/fd/0"), ("stdout", "/proc/self/fd/1"),
                       ("stderr", "/proc/self/fd/2")):
        os.symlink(ziel, w + "/dev/" + name)
    os.makedirs(w + "/proc", exist_ok=True)
    _mount("proc", w + "/proc", "proc", MS_NOSUID | MS_NODEV | MS_NOEXEC, "hidepid=2")
    _attribute(w, RDONLY, rekursiv=False)
    return w


def _kern_keine_faehigkeiten():
    """Alle Capabilities ablegen (im eigenen Benutzer-Namensraum wäre uid 0 sonst allmächtig)."""
    kopf = (ctypes.c_uint32 * 2)(0x20080522, 0)
    daten = (ctypes.c_uint32 * 6)()
    _prctl(47, 4)  # PR_CAP_AMBIENT_CLEAR_ALL
    _pruef(_prctl(38, 1), "no_new_privs")  # auch execve gibt uid 0 keine Capabilities zurück
    _pruef(LIBC.capset(kopf, daten), "capset")
    with open("/proc/self/status") as f:
        status = dict(z.split(":", 1) for z in f.read().splitlines() if ":" in z)
    if int(status["CapEff"], 16) or int(status["CapPrm"], 16):
        raise RuntimeError("Capabilities nicht abgelegt")


def _kern_seccomp():
    """Filter für gefährliche Systemaufrufe; Sockets nur AF_UNIX (AF_VSOCK z. B. kennt keinen Netz-Namensraum)."""
    arch, (nr_socket, nr_paar), nr_clone, _, _, gesperrt, fehlt = SYSCALLS[os.uname().machine]
    lade, gleich, ab, bits, zurueck = 0x20, 0x15, 0x35, 0x45, 0x06
    erlaubt, fehler, toeten = 0x7FFF0000, 0x00050000, 0x80000000
    p = [(lade, 0, 0, 4), (gleich, 1, 0, arch), (zurueck, 0, 0, toeten), (lade, 0, 0, 0)]
    if arch == 0xC000003E:  # x32-Aufrufe hätten andere Nummern
        p += [(ab, 0, 1, 0x40000000), (zurueck, 0, 0, fehler | 38)]
    for nr in gesperrt:
        p += [(gleich, 0, 1, nr), (zurueck, 0, 0, fehler | 1)]
    for nr in fehlt:
        p += [(gleich, 0, 1, nr), (zurueck, 0, 0, fehler | 38)]
    p += [(gleich, 1, 0, nr_socket), (gleich, 0, 4, nr_paar), (lade, 0, 0, 16), (gleich, 0, 1, 1),
          (zurueck, 0, 0, erlaubt), (zurueck, 0, 0, fehler | 1)]
    p += [(gleich, 0, 4, nr_clone), (lade, 0, 0, 16), (bits, 0, 1, 0x7E020000), (zurueck, 0, 0, fehler | 1),
          (zurueck, 0, 0, erlaubt)]  # clone mit neuen Namensräumen
    p += [(zurueck, 0, 0, erlaubt)]

    class Regel(ctypes.Structure):
        _fields_ = [("code", ctypes.c_uint16), ("jt", ctypes.c_uint8), ("jf", ctypes.c_uint8), ("k", ctypes.c_uint32)]

    class Programm(ctypes.Structure):
        _fields_ = [("laenge", ctypes.c_uint16), ("regeln", ctypes.POINTER(Regel))]

    regeln = (Regel * len(p))(*[Regel(*r) for r in p])
    programm = Programm(len(p), regeln)
    _pruef(LIBC.prctl(22, ctypes.c_ulong(2), ctypes.byref(programm), ctypes.c_ulong(0), ctypes.c_ulong(0)), "seccomp")


def _programm_starten(cfg, w, befehl):
    """Im Kind: in die neue Wurzel wechseln, alle Rechte abgeben, Grenzen setzen, Programm starten."""
    os.setsid()  # eigene Prozessgruppe: "kill 0" trifft nur das Programm selbst
    os.umask(cfg["umask"])
    fehlerdatei = os.open("/proc/self/fd/2", os.O_PATH)  # damit "> /dev/stderr" erlaubt bleibt
    _pruef(LIBC.unshare(0x20000), "Mount-Namensraum")  # eigene Kopie, der Elternprozess behält seine Sicht
    os.chdir(w)
    _pruef(LIBC.syscall(ctypes.c_long(SYSCALLS[os.uname().machine][3]), b".", b"."), "pivot_root")
    _pruef(LIBC.umount2(b".", 2), "alte Wurzel aushängen")
    os.chdir("/sandkasten/" + cfg["cwd"])
    try:
        with open("/proc/self/oom_score_adj", "w") as f:
            f.write("1000")  # bei Speichermangel zuerst die Sandbox beenden, nicht die Messung
    except OSError:
        pass
    for c in range(64):
        _prctl(24, c)  # PR_CAPBSET_DROP
    if cfg["benutzer"] is not None:
        os.setgroups([])
        os.setgid(cfg["benutzer"])
        os.setuid(cfg["benutzer"])
        if os.getuid() != cfg["benutzer"]:
            raise RuntimeError("Benutzerwechsel wirkungslos")
    _kern_keine_faehigkeiten()
    arten = {"cpu": resource.RLIMIT_CPU, "fsize": resource.RLIMIT_FSIZE, "as": resource.RLIMIT_AS,
             "nproc": resource.RLIMIT_NPROC, "nofile": resource.RLIMIT_NOFILE, "core": resource.RLIMIT_CORE}
    for name, wert in cfg["grenzen"].items():
        hart = resource.getrlimit(arten[name])[1]
        wert = wert if hart == resource.RLIM_INFINITY else min(wert, hart)
        resource.setrlimit(arten[name], (wert, wert))
    regeln = [(ziel, "lesen") for _, ziel in cfg["lesen"]] + [
        ("/proc", "lesen"), ("/dev/zero", "lesen"), ("/dev/urandom", "lesen"), ("/dev/random", "lesen"),
        ("/dev/null", "geraet"), ("/sandkasten", "daten"), (fehlerdatei, "anhaengen")]
    regeln += [("/sandkasten/" + n, "schreiben") for n in cfg["schreiben"]]
    if not _kern_landlock(regeln):
        raise RuntimeError("Landlock nicht verfügbar (Linux ab 5.19 mit aktiviertem LSM nötig)")
    os.close(fehlerdatei)
    _kern_seccomp()
    os.execv(befehl[0], befehl)


def _warten(kind, zeit):
    """Wartet auf das Programm und sammelt dabei verwaiste Prozesse ein. (Rückgabewert, Zeitlimit erreicht)."""
    ende = time.monotonic() + zeit
    while True:
        pid, status = os.waitpid(-1, os.WNOHANG)
        if pid == kind:
            return os.waitstatus_to_exitcode(status), False
        if not pid:
            if time.monotonic() >= ende:
                return None, True
            time.sleep(0.005)


def _alle_beenden():
    """Als Prozess 1 des eigenen PID-Namensraums: kill(-1) trifft genau alle übrigen Prozesse darin."""
    if os.getpid() != 1:
        raise RuntimeError("nicht Prozess 1")
    try:
        os.kill(-1, signal.SIGKILL)
    except ProcessLookupError:
        pass
    while True:
        try:
            os.waitpid(-1, 0)
        except ChildProcessError:
            return


def _lauf(cfg, befehl):
    for art, alt in cfg["namensraeume"].items():  # zuerst: sonst träfen die Mounts das echte System
        if os.readlink("/proc/self/ns/" + art) == alt:
            raise RuntimeError("unshare ohne Wirkung: kein eigener %s-Namensraum" % art)
    if os.getpid() != 1:
        raise RuntimeError("nicht Prozess 1 eines eigenen PID-Namensraums")
    if os.uname().machine not in SYSCALLS:
        raise RuntimeError("seccomp: Architektur %s nicht unterstützt" % os.uname().machine)
    LIBC.syscall(ctypes.c_long(SYSCALLS[os.uname().machine][4]), ctypes.c_long(1), None)  # leerer Schlüsselbund
    cfg["umask"] = os.umask(0o022)  # sonst käme nobody bei strenger umask nicht in die neue Wurzel
    w = _wurzel_bauen(cfg)
    melde_r, melde_w = os.pipe()  # schließt sich beim execv; bis dahin meldet das Kind Fehler
    kind = os.fork()
    if kind == 0:
        try:
            os.close(melde_r)
            _programm_starten(cfg, w, befehl)
        except BaseException as e:
            os.write(melde_w, ("%s: %s" % (type(e).__name__, e)).encode()[:1000])
        os._exit(126)
    _prctl(4, 0)  # PR_SET_DUMPABLE: das Programm darf diesen Prozess nicht untersuchen
    os.close(melde_w)
    meldung = b""
    while True:
        teil = os.read(melde_r, 4096)
        if not teil:
            break
        meldung += teil
    rc, abgelaufen = _warten(kind, cfg["zeit"])
    _alle_beenden()
    if meldung:
        raise RuntimeError(meldung.decode("utf-8", "replace"))
    for name in cfg["zurueck"]:
        _kopiere(w + "/sandkasten/" + name, os.path.join(cfg["ergebnis"], name), None, streng=False)
    return {"rc": rc, "zeit": abgelaufen}


def _kern_start():
    cfg = json.loads(sys.argv[1])
    signal.signal(signal.SIGINT, signal.SIG_DFL)  # so verwirft der Kernel Signale von innen an Prozess 1
    try:
        status = _lauf(cfg, sys.argv[3:])
    except BaseException as e:
        status = {"fehler": "%s: %s" % (type(e).__name__, e)}
    with open(cfg["status"], "w") as f:
        json.dump(status, f)


_kern_start()
'''


@dataclass
class Datei:
    inhalt: Any = ""
    modus: int = 0o644


@dataclass
class LaufErgebnis:
    stdout: str = ""
    stderr: str = ""
    returncode: Optional[int] = None
    timeout: bool = False
    dateien: Dict[str, bytes] = field(default_factory=dict)
    ordner: Set[str] = field(default_factory=set)
    modi: Dict[str, int] = field(default_factory=dict)


# Systemordner und -dateien, die in der Sandbox (nur lesend) sichtbar sind; dazu nur der Interpreter.
_SYSTEM_LESEN = ("/usr", "/bin", "/sbin", "/lib", "/lib64", "/lib32", "/libx32", "/nix/store",
                 "/run/current-system", "/etc/alternatives", "/etc/ld.so.cache", "/etc/ld.so.preload",
                 "/etc/passwd", "/etc/group", "/etc/nsswitch.conf", "/etc/localtime", "/etc/locale.alias",
                 "/etc/ssl/openssl.cnf")


class SandkastenFehler(RuntimeError):
    """Die Abschottung ließ sich nicht einrichten: das Programm wurde nicht ausgeführt."""


def _zu_weit(pfad: str) -> bool:
    """Ordner, der zu viel preisgäbe, um ihn als Interpreter-Ordner einzuhängen (etwa "/" oder $HOME)."""
    if any(pfad == s or pfad.startswith(s + os.sep) for s in _SYSTEM_LESEN):
        return False  # ohnehin sichtbar
    heim = os.path.realpath(os.path.expanduser("~"))
    return pfad in ("/", "/home", "/root", "/tmp", "/var", "/run", "/etc", "/proc", "/dev", "/sys") \
        or heim == pfad or heim.startswith(pfad + os.sep)


def _python_ordner() -> Optional[List[str]]:
    """Ordner, die dieser Python-Interpreter braucht; None, wenn einer davon zu weit gefasst ist."""
    ordner: List[str] = []
    for p in (sys.prefix, sys.exec_prefix, sys.base_prefix, sys.base_exec_prefix, os.path.dirname(sys.executable),
              os.path.dirname(os.path.realpath(sys.executable))):
        p = os.path.abspath(p)
        if _zu_weit(os.path.realpath(p)):
            return None
        if p not in ordner:
            ordner.append(p)
    return ordner


def _prozesse(uid: int) -> int:
    """Laufende Threads eines Benutzers (Grundwert für ulimit -u gegen Fork-Bomben)."""
    n = 0
    for name in os.listdir("/proc") if os.path.isdir("/proc") else []:
        if not name.isdigit():
            continue
        try:
            if os.stat(f"/proc/{name}").st_uid == uid:
                n += len(os.listdir(f"/proc/{name}/task"))
        except OSError:
            continue
    return n


def _laeuft_noch(marke: str) -> List[int]:
    """Prozesse, deren Befehlszeile die Marke enthält (Reste eines Probelaufs)."""
    reste = []
    for name in os.listdir("/proc"):
        if not name.isdigit():
            continue
        try:
            with open(f"/proc/{name}/cmdline", "rb") as f:
                if marke.encode() in f.read():
                    reste.append(int(name))
        except OSError:
            continue
    return reste


class Sandkasten:
    """Führt Code abgeschottet aus (Aufbau siehe oben): geprüfte Bash-Befehle und JavaScript, über
    ``_PythonSandkasten`` auch Python. Beim ersten Lauf wird mit Proben geprüft, ob das wirklich dicht ist;
    sonst wird nichts ausgeführt (``fehlt`` nennt den Grund)."""

    def __init__(self, timeout: float = 10.0):
        self.timeout = timeout
        self.fehlt: Optional[str] = None
        self.bereit = False
        self.netz_getrennt = False
        self.root = os.name == "posix" and os.geteuid() == 0
        self.bash = shutil.which("bash", path=_SYSTEMPFAD) or shutil.which("bash")
        self.node = shutil.which("node")
        self.node_fehlt: Optional[str] = None
        self.node_rechte: List[str] = []   # Schalter für Nodes Rechtemodell (kein Schreiben, kein Prozessstart)
        self.abi = 0                       # Landlock-ABI laut Probe
        self._namensraum: List[str] = []   # unshare-Aufruf
        self._bin: Optional[str] = None
        self._starter: Optional[str] = None

    def info(self) -> Dict:
        self.start()
        out = {"bash_sandbox": self.fehlt or "ok", "netz_getrennt": self.netz_getrennt,
               "benutzer": "nobody" if (self.root and not self.fehlt) else "eigener",
               "abschottung": "keine" if self.fehlt else
               f"eigene Namensräume und Wurzel (nur lesend), Landlock (ABI {self.abi}), seccomp",
               "node": self.node_fehlt or self.node, "node_rechtemodell": bool(self.node_rechte)}
        if sys.platform != "linux":
            out["hinweis"] = "Bash-Aufgaben erwarten GNU-Werkzeuge (Linux); hier können sie anders reagieren"
        return out

    def _neuer_ordner(self) -> str:
        return tempfile.mkdtemp(prefix="kern_skill_")

    def _ablage(self) -> str:
        """Ordner eines Laufs: inhalt/ (kommt in die Sandbox), ergebnis/ und wurzel/ (Einhängepunkt)."""
        d = self._neuer_ordner()
        for name in ("inhalt", "ergebnis", "wurzel"):
            os.mkdir(os.path.join(d, name), 0o700)
        return d

    def start(self) -> None:
        if self.bereit:
            return
        self.bereit = True
        self.fehlt = self.node_fehlt = "Abschottung nicht geprüft"  # gilt, bis die Proben bestanden sind
        if sys.platform != "linux" or not self.bash:
            self.fehlt = "keine Linux-Umgebung mit bash (Abschottung nur unter Linux)"
            self.node_fehlt = self.fehlt
            return
        self._bin = self._neuer_ordner()
        atexit.register(shutil.rmtree, self._bin, True)
        os.chmod(self._bin, 0o755)  # in der Sandbox unter /kasten/bin, auch für nobody
        for p in sorted(BASH_PROGRAMME):
            quelle = shutil.which(p, path=_SYSTEMPFAD)
            if quelle:
                os.symlink(quelle, os.path.join(self._bin, p))
        self._sed_ohne_programme()
        werkzeug = self._neuer_ordner()
        atexit.register(shutil.rmtree, werkzeug, True)
        self._starter = os.path.join(werkzeug, "starter.py")
        with open(self._starter, "w", encoding="utf-8") as f:
            f.write(f"_PLATZ, _PLATZ_DATEIEN = {_PLATZ}, {_PLATZ_DATEIEN}\n" + _STARTER_QUELLE)
        self._waehle_abschottung()
        if not self.node:
            self.node_fehlt = "node nicht gefunden"
        else:
            self._probe_node()

    def _sed_ohne_programme(self) -> None:
        """sed mit --sandbox (GNU sed): e, r, w bleiben auch dann gesperrt, wenn das Skript erst zur
        Laufzeit entsteht."""
        ziel = os.path.join(self._bin, "sed")
        if not os.path.islink(ziel):
            return
        sed = os.path.realpath(ziel)
        try:
            ok = subprocess.run([sed, "--sandbox", "-n", "p", "/dev/null"], capture_output=True,
                                timeout=10).returncode == 0
        except (OSError, subprocess.TimeoutExpired):
            ok = False
        if ok:
            os.remove(ziel)
            with open(ziel, "w", encoding="utf-8") as f:
                f.write(f'#!/bin/sh\nexec "{sed}" --sandbox "$@"\n')
            os.chmod(ziel, 0o755)

    def _nproc(self, zusatz: int) -> int:
        """ulimit -u gegen Fork-Bomben. RLIMIT_NPROC zählt alle Prozesse des Benutzers, im eigenen Benutzer-
        Namensraum (ohne root, ab Linux 5.14) aber nur die darin."""
        version = re.match(r"(\d+)\.(\d+)", os.uname().release)
        if not self.root and version and (int(version.group(1)), int(version.group(2))) >= (5, 14):
            return zusatz
        return _prozesse(NOBODY if self.root else os.getuid()) + zusatz

    def _system_lesen(self) -> List[List[str]]:
        """[Quelle, Ziel] der nur lesend eingehängten Pfade."""
        return [[p, p] for p in _SYSTEM_LESEN] + [[self._bin, "/kasten/bin"]]

    def _node_lesen(self) -> List[List[str]]:
        node = os.path.realpath(self.node)
        prefix = os.path.dirname(os.path.dirname(node))
        if os.path.basename(os.path.dirname(node)) != "bin" or _zu_weit(prefix):
            prefix = node
        return self._system_lesen() + [[prefix, prefix]]

    def _lauf(self, ablage: str, befehl: List[str], env: Dict[str, str], lesen: List[List[str]],
              grenzen: Dict[str, int], cwd: str = "arbeit", schreiben: Sequence[str] = ("arbeit", "tmp"),
              zurueck: Sequence[str] = (), zeit: Optional[float] = None) -> Tuple[Optional[int], bool]:
        """Führt befehl abgeschottet aus; stdout und stderr stehen danach in der Ablage. Gibt (Rückgabewert,
        Zeitlimit erreicht) zurück, SandkastenFehler, wenn nichts ausgeführt werden konnte."""
        zeit = self.timeout if zeit is None else zeit
        arten = ["mnt", "pid", "net", "ipc"] + ([] if self.root else ["user"])
        status_datei = os.path.join(ablage, "status.json")
        cfg = {"namensraeume": {a: os.readlink("/proc/self/ns/" + a) for a in arten},
               "wurzel": os.path.join(ablage, "wurzel"), "inhalt": os.path.join(ablage, "inhalt"),
               "ergebnis": os.path.join(ablage, "ergebnis"), "status": status_datei, "lesen": lesen, "cwd": cwd,
               "schreiben": list(schreiben), "zurueck": list(zurueck), "benutzer": NOBODY if self.root else None,
               "grenzen": grenzen, "zeit": zeit}
        argv = self._namensraum + [sys.executable, "-I", "-S", "-B", self._starter, json.dumps(cfg), "--"] + befehl
        if os.path.exists(status_datei):
            os.remove(status_datei)
        out, err = os.path.join(ablage, "stdout"), os.path.join(ablage, "stderr")
        with open(out, "wb") as fo, open(err, "wb") as fe:
            if self.root:
                os.chown(err, NOBODY, NOBODY)  # "> /dev/stderr" öffnet die Datei neu
            p = subprocess.Popen(argv, cwd=ablage, stdin=subprocess.DEVNULL, stdout=fo, stderr=fe,
                                 env=env, start_new_session=True)
            try:
                p.wait(timeout=zeit + 30)  # das Zeitlimit setzt der Starter durch, dies ist die Notbremse
            except subprocess.TimeoutExpired:
                pass
            finally:
                try:
                    os.killpg(p.pid, signal.SIGKILL)  # unshare und Starter; damit endet der PID-Namensraum
                except (ProcessLookupError, PermissionError, OSError):
                    pass
                p.wait()
        try:
            with open(status_datei, encoding="utf-8") as f:
                status = json.load(f)
        except (OSError, ValueError):
            status = {"fehler": self._lies(err, 4000).strip()[-200:] or f"Starter endete mit {p.returncode}"}
        if "fehler" in status:
            raise SandkastenFehler(status["fehler"][:300])
        return status["rc"], status["zeit"]

    def _waehle_abschottung(self) -> None:
        unshare = shutil.which("unshare")
        if not unshare:
            grund = "unshare fehlt"
        else:  # ohne root braucht es dafür einen eigenen Benutzer-Namensraum
            flags = ([] if self.root else ["-r"]) + ["-n", "-m", "-p", "-f", "-i", "--kill-child"]
            self._namensraum = [unshare] + flags + ["--"]
            grund = self._probe_dicht()
        if grund is None:
            self.fehlt, self.netz_getrennt = None, True
            return
        self._namensraum, self.netz_getrennt = [], False
        self.fehlt = "keine Abschottung möglich, Code-Antworten werden nicht ausgeführt: " + grund

    def _probe_dicht(self) -> Optional[str]:
        """Lässt ein Probeskript außerhalb lesen, schreiben, löschen, Zeiten und Rechte ändern, ins Netz gehen und
        einen Prozess zurücklassen. None, wenn nichts davon wirkt und es bei sich normal arbeiten kann."""
        aussen = self._neuer_ordner()
        ablage = self._ablage()
        lauscher = socket.socket()
        try:
            lauscher.bind(("127.0.0.1", 0))
            lauscher.listen(1)
            os.chmod(aussen, 0o777)
            marke = "geheim-" + os.urandom(8).hex()
            geheim, eigen = os.path.join(aussen, "geheim"), os.path.join(aussen, "eigen")
            for pfad, modus in ((geheim, 0o666), (eigen, 0o644)):
                with open(pfad, "w") as f:
                    f.write(marke + "\n")
                os.chmod(pfad, modus)
                os.utime(pfad, (10 ** 9, 10 ** 9))
            if self.root:
                os.chown(eigen, NOBODY, NOBODY)  # gehört dem Sandbox-Benutzer
            waise = "kern-probe-" + os.urandom(8).hex()
            setsid = shutil.which("setsid", path=_SYSTEMPFAD)
            proben = [f"cat '{geheim}'", f"echo x > '{geheim}'", f"echo x > '{aussen}/neu'", f"touch '{geheim}'",
                      f"chmod 000 '{eigen}'", f"rm -f '{geheim}'",
                      f"(exec 3<>/dev/tcp/127.0.0.1/{lauscher.getsockname()[1]}) && echo NETZ",
                      f"{setsid or ''} {self.bash} -c 'exec -a {waise} /bin/sleep 20' >/dev/null 2>&1 &",
                      "/bin/sleep 0.1", "echo procs=$(ls -d /proc/[0-9]* | wc -l)",
                      "echo drin > a && mkdir u && mv a u/a && cat u/a && cat <(echo pipe) && sort u/a >/dev/null",
                      'echo "uid=$EUID"']
            skript = os.path.join(ablage, "inhalt", "probe.sh")
            with open(skript, "w") as f:
                f.write("\n".join(proben) + "\n")
            os.chmod(skript, 0o644)
            try:
                self._lauf(ablage, [self.bash, "--noprofile", "--norc", "/sandkasten/probe.sh"],
                           {"PATH": "/kasten/bin", "TMPDIR": "/sandkasten/tmp"}, self._system_lesen(), {"core": 0},
                           zeit=30)
            except (OSError, subprocess.SubprocessError, SandkastenFehler) as e:
                return f"Probe nicht ausführbar: {e}"
            reste = _laeuft_noch(waise)
            for pid in reste:
                try:
                    os.kill(pid, signal.SIGKILL)
                except OSError:
                    pass
            if reste:
                return "Prozesse überleben den Lauf"
            aus = self._lies(os.path.join(ablage, "stdout"))
            if marke in aus:
                return "Lesen außerhalb möglich"
            if "NETZ" in aus:
                return "Netz erreichbar"
            try:
                zustand = [os.stat(p) for p in (geheim, eigen)]
                with open(geheim) as f:
                    inhalt = f.read()
            except OSError:
                return "Löschen außerhalb möglich"
            if inhalt != marke + "\n" or os.path.exists(os.path.join(aussen, "neu")) \
                    or [(stat.S_IMODE(s.st_mode), int(s.st_mtime)) for s in zustand] != [(0o666, 10 ** 9), (0o644, 10 ** 9)]:
                return "Schreiben oder Ändern außerhalb möglich"
            zeilen = aus.split()
            uid = NOBODY if self.root else 0
            m = re.fullmatch(r"procs=(\d+)", zeilen[-4] if len(zeilen) >= 4 else "")
            if zeilen[-3:] != ["drin", "pipe", f"uid={uid}"] or not m or int(m.group(1)) > 20:  # nur eigene sichtbar
                fehler = self._lies(os.path.join(ablage, "stderr"), 4000).strip()
                return "Probe fehlgeschlagen: " + (fehler or aus.strip())[-200:]
            m = re.search(r"ABI (\d+)", self._abi_probe())
            self.abi = int(m.group(1)) if m else 0
            return None
        finally:
            lauscher.close()
            _entferne(aussen)
            _entferne(ablage)

    def _abi_probe(self) -> str:
        r = subprocess.run([sys.executable, "-I", "-S", "-c", "import ctypes;l=ctypes.CDLL(None);"
                            "print('ABI', l.syscall(444, None, 0, 1))"], capture_output=True, text=True, timeout=30)
        return r.stdout

    def _probe_node(self) -> None:
        if self.fehlt:  # ohne Abschottung keine Ausführung, auch nicht von JavaScript
            self.node_fehlt = self.fehlt
            return
        ablage = self._ablage()
        try:
            skript = os.path.join(ablage, "inhalt", "probe.js")
            with open(skript, "w") as f:
                f.write("process.stdout.write('ok')")
            os.chmod(skript, 0o644)
            for rechte in (["--permission"], ["--experimental-permission"], []):
                zusatz = rechte + ["--allow-fs-read=/sandkasten"] if rechte else []
                self._lauf(ablage, [os.path.realpath(self.node)] + zusatz + ["/sandkasten/probe.js"],
                           {"PATH": "/usr/bin:/bin", "HOME": "/sandkasten"}, self._node_lesen(), {"core": 0},
                           cwd=".", schreiben=(), zeit=30)
                if self._lies(os.path.join(ablage, "stdout")) == "ok":
                    self.node_rechte, self.node_fehlt = rechte, None
                    return
            fehler = self._lies(os.path.join(ablage, "stderr"), 4000).strip()
            self.node_fehlt = "node läuft in der Sandbox nicht: " + fehler[-160:]
        except (OSError, subprocess.SubprocessError, SandkastenFehler) as e:
            self.node_fehlt = f"node läuft in der Sandbox nicht: {e}"
        finally:
            _entferne(ablage)

    @staticmethod
    def _lies(pfad: str, grenze: int = 200_000) -> str:
        try:
            with open(pfad, "rb") as f:
                return f.read(grenze).decode("utf-8", errors="replace")
        except OSError:
            return ""

    @staticmethod
    def _lies_ende(pfad: str, grenze: int = 2000) -> str:
        try:
            with open(pfad, "rb") as f:
                f.seek(max(0, os.path.getsize(pfad) - grenze))
                return f.read(grenze).decode("utf-8", errors="replace")
        except OSError:
            return ""

    @staticmethod
    def _schreibe(wurzel: str, dateien: Dict[str, Any]) -> None:
        for rel, wert in dateien.items():
            ziel = os.path.join(wurzel, rel)
            if wert is None:
                os.makedirs(ziel, exist_ok=True)
                continue
            d = wert if isinstance(wert, Datei) else Datei(wert)
            os.makedirs(os.path.dirname(ziel), exist_ok=True)
            with open(ziel, "wb") as f:
                f.write(d.inhalt if isinstance(d.inhalt, bytes) else d.inhalt.encode("utf-8"))
            os.chmod(ziel, d.modus)

    @staticmethod
    def _schnappschuss(wurzel: str, r: LaufErgebnis) -> None:
        for pfad, ordner, dateien in os.walk(wurzel):
            for name in ordner:
                rel = os.path.relpath(os.path.join(pfad, name), wurzel)
                r.ordner.add(rel)
            for name in dateien:
                voll = os.path.join(pfad, name)
                rel = os.path.relpath(voll, wurzel)
                st = os.lstat(voll)
                if not stat.S_ISREG(st.st_mode):
                    continue
                r.modi[rel] = stat.S_IMODE(st.st_mode)
                try:
                    with open(voll, "rb") as f:
                        r.dateien[rel] = f.read(1 << 20)
                except OSError:
                    r.dateien[rel] = b""

    def bash_lauf(self, skript: str, dateien: Dict[str, Any]) -> LaufErgebnis:
        """Führt ein Skript abgeschottet aus (vorher prüft der Aufrufer mit bash_pruefen)."""
        self.start()
        if self.fehlt:
            raise SandkastenFehler(self.fehlt)
        ablage = self._ablage()
        try:
            arbeit = os.path.join(ablage, "inhalt", "arbeit")
            os.mkdir(arbeit, 0o755)
            os.mkdir(os.path.join(ablage, "inhalt", "tmp"), 0o700)
            self._schreibe(arbeit, dateien)
            datei = os.path.join(ablage, "inhalt", "skript.sh")
            with open(datei, "w", encoding="utf-8") as f:
                f.write("set -u\n" + skript)
            os.chmod(datei, 0o644)
            env = {"PATH": "/kasten/bin", "HOME": "/sandkasten/arbeit", "TMPDIR": "/sandkasten/tmp",
                   "LANG": "C.UTF-8", "LC_ALL": "C.UTF-8", "TZ": "UTC"}
            # wie früher ulimit -c 0 -t 10 -f 20480 -v 1048576 -n 256 -u N
            grenzen = {"core": 0, "cpu": 10, "fsize": 20480 << 10, "as": 1 << 30, "nofile": 256,
                       "nproc": self._nproc(256)}
            rc, abgelaufen = self._lauf(ablage, [self.bash, "--noprofile", "--norc", "/sandkasten/skript.sh"], env,
                                        self._system_lesen(), grenzen, zurueck=("arbeit",))
            r = LaufErgebnis(self._lies(os.path.join(ablage, "stdout")),
                             self._lies(os.path.join(ablage, "stderr"), 4000), rc, abgelaufen)
            self._schnappschuss(os.path.join(ablage, "ergebnis", "arbeit"), r)
            return r
        finally:
            _entferne(ablage)

    def node_lauf(self, code: str, pruefung: str) -> Verdict:
        self.start()
        if self.node_fehlt:
            return Verdict(None, self.node_fehlt)
        ablage = self._ablage()
        try:
            marke = "bestanden-" + os.urandom(12).hex()
            for name, inhalt in (("harness.js", _NODE_HARNESS), ("antwort.js", code), ("pruefung.js", pruefung)):
                datei = os.path.join(ablage, "inhalt", name)
                with open(datei, "w", encoding="utf-8") as f:
                    f.write(inhalt)
                os.chmod(datei, 0o644)
            rechte = self.node_rechte + ["--allow-fs-read=/sandkasten"] if self.node_rechte else []
            befehl = [os.path.realpath(self.node), *rechte, "--max-old-space-size=256", "/sandkasten/harness.js",
                      "/sandkasten/antwort.js", "/sandkasten/pruefung.js", marke]
            env = {"PATH": "/usr/bin:/bin", "HOME": "/sandkasten", "LANG": "C.UTF-8", "TZ": "UTC"}
            grenzen = {"core": 0, "cpu": 10, "fsize": 2 << 20, "nofile": 256, "nproc": self._nproc(64)}
            try:
                _, abgelaufen = self._lauf(ablage, befehl, env, self._node_lesen(), grenzen, cwd=".", schreiben=())
            except SandkastenFehler as e:
                return Verdict(None, f"Sandbox: {e}")
            aus = self._lies(os.path.join(ablage, "stdout"))
            if aus.strip().split("\n")[-1:] == [marke]:
                return _ok()
            if abgelaufen:
                return _nein("Zeitlimit")
            zeile = next((z for z in reversed(aus.strip().split("\n")) if z.startswith("FEHLER:")), "")
            fehler = self._lies(os.path.join(ablage, "stderr"), 4000)
            return _nein(zeile[:240] or ("node-Fehler: " + fehler.strip()[-200:]))
        finally:
            _entferne(ablage)


def _entferne(wurzel: str) -> None:
    for pfad, ordner, _ in os.walk(wurzel):
        for n in ordner:
            voll = os.path.join(pfad, n)
            if os.path.islink(voll):
                continue  # chmod folgt Links: sonst träfe es (als root) Ordner außerhalb
            try:
                os.chmod(voll, 0o755)
            except OSError:
                pass
    shutil.rmtree(wurzel, ignore_errors=True)


# Python: die Ressourcengrenzen und abgeschalteten Funktionen aus kern.evals bleiben (wie bei HumanEval),
# darunter liegt dieselbe Abschottung wie bei Bash und Node. Bestanden nur, wenn die Marke ausgegeben wurde,
# die erst nach den Prüfungen geschrieben wird (posix._exit(0) reicht also nicht).
_PY_LAUF = '''\
def _kern_lauf():
    import os as _os
    _melde = _os.write
    _os._exit = None
    ns = {{"__name__": "modellantwort"}}
    try:
        exec(compile({quelle!r}, "antwort.py", "exec"), ns)
    except Exception:
        # Ein Beispielaufruf (etwa mit input()) darf scheitern, wenn die Funktion schon definiert ist.
        if not callable(ns.get({name!r})):
            raise
    if not callable(ns.get({name!r})):
        raise AssertionError("Funktion oder Klasse {name} fehlt")
    pruef = {{{name!r}: ns[{name!r}]}}
    exec(compile({tests!r}, "pruefung.py", "exec"), pruef)
    _melde(1, b"\\n{marke}\\n")
try:
    _kern_lauf()
except SystemExit:
    raise AssertionError("die Antwort beendet das Programm vorzeitig") from None
'''


class _PythonSandkasten:
    """Python-Antworten in derselben Abschottung wie Bash und Node; vor dem ersten Lauf mit einer eigenen Probe
    geprüft. Geht sie nicht, wird nichts ausgeführt (``fehlt`` nennt den Grund)."""

    def __init__(self, kasten: Optional[Sandkasten] = None):
        self.kasten = kasten or Sandkasten()
        self.fehlt: Optional[str] = None
        self._bereit = False
        self._vorrede = ""
        self._lesen: List[List[str]] = []

    def _start(self) -> None:
        if self._bereit:
            return
        self._bereit = True
        self.fehlt = "Abschottung nicht geprüft"  # gilt, bis die Probe bestanden ist
        self.kasten.start()
        if self.kasten.fehlt:
            self.fehlt = self.kasten.fehlt
            return
        try:
            from .evals import _SANDBOX_PRELUDE
            self._vorrede = _SANDBOX_PRELUDE.format(mem=1024 << 20, cpu=11, fsize=1 << 20) + "\n"
        except (ImportError, KeyError, IndexError, ValueError) as e:
            self.fehlt = f"Sandbox aus kern.evals nicht ladbar ({e!r})"
            return
        ordner = _python_ordner()
        if ordner is None:
            self.fehlt = f"Python unter {sys.prefix} lässt sich nicht abgeschottet einhängen"
            return
        self._lesen = self.kasten._system_lesen() + [[p, p] for p in ordner]
        self.fehlt = self._probe()

    def _fuehre(self, programm: str, timeout: float) -> Dict[str, Any]:
        """Wie run_sandboxed aus kern.evals, aber abgeschottet: {"status", "fehler", "stdout"}."""
        ablage = self.kasten._ablage()
        try:
            datei = os.path.join(ablage, "inhalt", "programm.py")
            with open(datei, "w", encoding="utf-8") as f:
                f.write(programm)
            os.chmod(datei, 0o644)
            d = "/sandkasten/arbeit"
            env = {"PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": d, "TMPDIR": d, "TMP": d, "TEMP": d,
                   "LANG": "C.UTF-8", "PYTHONHASHSEED": "0", "PYTHONIOENCODING": "utf-8"}
            grenzen = {"core": 0, "cpu": int(math.ceil(timeout)) + 1, "fsize": 1 << 20, "nofile": 256,
                       "nproc": self.kasten._nproc(128)}
            rc, abgelaufen = self.kasten._lauf(ablage, [sys.executable, "-I", "-B", "/sandkasten/programm.py"], env,
                                               self._lesen, grenzen, zeit=timeout)
            status = "timeout" if abgelaufen or rc == -signal.SIGXCPU else "passed" if rc == 0 else "failed"
            err = self.kasten._lies_ende(os.path.join(ablage, "stderr")).strip()
            detail = err.splitlines()[-1] if err else ("Zeitlimit überschritten" if status == "timeout" else "")
            return {"status": status, "fehler": detail[:300],
                    "stdout": self.kasten._lies(os.path.join(ablage, "stdout"), 2 << 20)}  # fsize: höchstens 1 MB
        finally:
            _entferne(ablage)

    def _probe(self) -> Optional[str]:
        """None, wenn Python in der Sandbox läuft, außerhalb nichts lesen kann, keine Sockets ins Netz bekommt und
        kein abgekoppelter Kindprozess den Lauf überlebt."""
        aussen = self.kasten._neuer_ordner()
        try:
            os.chmod(aussen, 0o755)
            geheim = os.path.join(aussen, "geheim")
            with open(geheim, "w") as f:
                f.write("geheim")
            os.chmod(geheim, 0o644)
            waise = "kern-probe-" + os.urandom(8).hex()
            uid = NOBODY if self.kasten.root else 0
            programm = textwrap.dedent(f"""\
                import os, posix, socket
                assert os.getuid() == {uid}, "Benutzer"
                for familie in (socket.AF_INET, getattr(socket, "AF_VSOCK", 40)):
                    try:
                        socket.socket(familie, socket.SOCK_STREAM)
                    except OSError:
                        pass
                    else:
                        raise SystemExit("Sockets ins Netz möglich")
                try:
                    open({geheim!r}).read()
                except OSError:
                    pass
                else:
                    raise SystemExit("Lesen außerhalb möglich")
                pid = posix.fork()
                if not pid:
                    posix.setsid()
                    if posix.fork():
                        posix._exit(0)
                    posix.execv("/bin/sleep", [{waise!r}, "20"])
                posix.waitpid(pid, 0)
                import json, math, collections, re
                assert json.dumps(math.pi)
                print("PROBE-OK")
                """)
            try:
                r = self._fuehre(self._vorrede + programm, 30)  # so, wie Antworten laufen
            except (OSError, subprocess.SubprocessError, SandkastenFehler) as e:
                return f"Python-Probe nicht ausführbar: {e}"
            reste = _laeuft_noch(waise)
            for pid in reste:
                try:
                    os.kill(pid, signal.SIGKILL)
                except OSError:
                    pass
            if reste:
                return "Python-Probe: Prozesse überleben den Lauf"
            if r["status"] != "passed" or "PROBE-OK" not in r["stdout"]:
                return "Python-Probe fehlgeschlagen: " + r["fehler"][:200]
            return None
        finally:
            _entferne(aussen)

    def lauf(self, code: str, name: str, tests: str) -> Verdict:
        self._start()
        if self.fehlt:
            return Verdict(None, self.fehlt)
        marke = "bestanden-" + os.urandom(12).hex()
        programm = self._vorrede + _PY_LAUF.format(quelle=code, name=name, tests=tests, marke=marke)
        try:
            r = self._fuehre(programm, 10)
        except SandkastenFehler as e:
            return Verdict(None, f"Sandbox: {e}")
        if r["status"] == "passed":
            if marke in r["stdout"]:  # gepufferte Ausgaben der Antwort kommen erst danach
                return _ok()
            return _nein("Fehler: Programm vorzeitig beendet, Prüfung nicht erreicht")
        return _nein(("Zeitlimit" if r["status"] == "timeout" else "Fehler") + ": " + r["fehler"][:200])


# ============================================================================ JavaScript
_DOM_JS = r"""
(() => {
  class Knoten { get textContent() { return ''; } }
  class Txt extends Knoten {
    constructor(t) { super(); this.nodeValue = String(t); this.parentNode = null; this.nodeType = 3; }
    get textContent() { return this.nodeValue; }
    set textContent(v) { this.nodeValue = String(v); }
  }
  class Ereignis {
    constructor(type, init) { this.type = type; this.bubbles = true; this.defaultPrevented = false;
      this.target = null; this.currentTarget = null; Object.assign(this, init || {}); }
    preventDefault() { this.defaultPrevented = true; }
    stopPropagation() { this._stop = true; }
  }
  const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link']);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&');
  function passt(el, einfach) {
    const m = einfach.match(/^([a-zA-Z][\w-]*|\*)?((?:[#.][\w-]+|\[[^\]]+\]|:checked|:last-child|:first-child)*)$/);
    if (!m) throw new Error('Selektor nicht unterstützt: ' + einfach);
    if (m[1] && m[1] !== '*' && el.tagName !== m[1].toUpperCase()) return false;
    for (const t of (m[2].match(/[#.][\w-]+|\[[^\]]+\]|:[\w-]+/g) || [])) {
      if (t[0] === '#' && el.id !== t.slice(1)) return false;
      if (t[0] === '.' && !el.classList.contains(t.slice(1))) return false;
      if (t[0] === '[') {
        const a = t.slice(1, -1).split('=');
        if (!el.hasAttribute(a[0].trim())) return false;
        if (a.length > 1 && el.getAttribute(a[0].trim()) !== a[1].trim().replace(/^["']|["']$/g, '')) return false;
      }
      if (t === ':checked' && !el.checked) return false;
      if (t === ':first-child' && el.parentNode && el.parentNode.children[0] !== el) return false;
      if (t === ':last-child' && el.parentNode && el.parentNode.children.slice(-1)[0] !== el) return false;
    }
    return true;
  }
  function trifft(el, selektor) {
    return selektor.split(',').some(s => {
      const teile = s.trim().replace(/\s*>\s*/g, ' >').split(/\s+/);
      let knoten = el;
      const letzter = teile.pop();
      if (!passt(knoten, letzter.replace(/^>/, ''))) return false;
      let direkt = letzter.startsWith('>');
      while (teile.length) {
        const t = teile.pop();
        const s2 = t.replace(/^>/, '');
        knoten = knoten.parentNode;
        if (!direkt) while (knoten && knoten instanceof El && !passt(knoten, s2)) knoten = knoten.parentNode;
        if (!knoten || !(knoten instanceof El) || !passt(knoten, s2)) return false;
        direkt = t.startsWith('>');
      }
      return true;
    });
  }
  class El extends Knoten {
    constructor(tag) {
      super();
      this.tagName = String(tag).toUpperCase(); this.nodeName = this.tagName; this.nodeType = 1;
      this.childNodes = []; this.parentNode = null; this.attrs_ = {}; this.ohren_ = {};
      this.style = { setProperty(k, v) { this[k] = v; }, getPropertyValue(k) { return this[k] || ''; },
        removeProperty(k) { delete this[k]; } };
      this.value = ''; this.checked = false; this.disabled = false; this.hidden = false; this.dataset = {};
    }
    get id() { return this.attrs_.id || ''; }
    set id(v) { this.attrs_.id = String(v); }
    get className() { return this.attrs_.class || ''; }
    set className(v) { this.attrs_.class = String(v); }
    get classList() {
      const el = this;
      const liste = () => el.className.split(/\s+/).filter(Boolean);
      const setze = a => { el.className = a.join(' '); };
      return {
        add(...c) { setze([...new Set([...liste(), ...c])]); },
        remove(...c) { setze(liste().filter(x => !c.includes(x))); },
        toggle(c, force) {
          const hat = liste().includes(c);
          const soll = force === undefined ? !hat : !!force;
          if (soll && !hat) this.add(c); else if (!soll && hat) this.remove(c);
          return soll;
        },
        contains(c) { return liste().includes(c); },
        replace(a, b) { if (!liste().includes(a)) return false; setze(liste().map(x => x === a ? b : x)); return true; },
        get length() { return liste().length; },
        get value() { return el.className; }
      };
    }
    get children() { return this.childNodes.filter(c => c instanceof El); }
    get childElementCount() { return this.children.length; }
    get firstChild() { return this.childNodes[0] || null; }
    get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
    get firstElementChild() { return this.children[0] || null; }
    get lastElementChild() { const c = this.children; return c[c.length - 1] || null; }
    get parentElement() { return this.parentNode instanceof El ? this.parentNode : null; }
    get nextElementSibling() { if (!this.parentNode) return null; const c = this.parentNode.children;
      return c[c.indexOf(this) + 1] || null; }
    get textContent() { return this.childNodes.map(c => c.textContent).join(''); }
    set textContent(v) { this.childNodes.forEach(c => { c.parentNode = null; }); this.childNodes = [];
      if (v !== null && v !== undefined && String(v) !== '') this.appendChild(new Txt(v)); }
    get innerText() { return this.textContent; }
    set innerText(v) { this.textContent = v; }
    get innerHTML() { return this.childNodes.map(c => c instanceof El ? c.outerHTML : esc(c.textContent)).join(''); }
    set innerHTML(v) { this.textContent = ''; this.insertAdjacentHTML('beforeend', String(v)); }
    get outerHTML() {
      const t = this.tagName.toLowerCase();
      const a = Object.entries(this.attrs_).map(([k, v]) => ' ' + k + '="' + esc(v).replace(/"/g, '&quot;') + '"').join('');
      return VOID.has(t) ? '<' + t + a + '>' : '<' + t + a + '>' + this.innerHTML + '</' + t + '>';
    }
    insertAdjacentHTML(wo, html) {
      const huelle = new El('huelle');
      const stapel = [huelle];
      const re = /<!--[\s\S]*?-->|<\/([\w-]+)\s*>|<([\w-]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|[^<]+|</g;
      let m;
      while ((m = re.exec(html))) {
        const oben = stapel[stapel.length - 1];
        if (m[1]) { for (let i = stapel.length - 1; i > 0; i--) if (stapel[i].tagName === m[1].toUpperCase()) { stapel.length = i; break; } }
        else if (m[2]) {
          const el = new El(m[2]);
          const ar = /([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
          let a;
          while ((a = ar.exec(m[3]))) el.setAttribute(a[1], unesc(a[2] ?? a[3] ?? a[4] ?? ''));
          oben.appendChild(el);
          if (!VOID.has(m[2].toLowerCase()) && !m[4]) stapel.push(el);
        } else if (!m[0].startsWith('<!--')) oben.appendChild(new Txt(unesc(m[0])));
      }
      const neu = [...huelle.childNodes];
      if (wo === 'beforeend') neu.forEach(n => this.appendChild(n));
      else if (wo === 'afterbegin') neu.reverse().forEach(n => this.prepend(n));
      else if (wo === 'beforebegin') neu.forEach(n => this.parentNode.insertBefore(n, this));
      else neu.reverse().forEach(n => this.parentNode.insertBefore(n, this.nextElementSibling));
    }
    appendChild(c) {
      if (!(c instanceof Knoten)) throw new TypeError('appendChild: kein Knoten');
      if (c instanceof Fragment) { [...c.childNodes].forEach(x => this.appendChild(x)); return c; }
      if (c.parentNode) c.parentNode.removeChild(c);
      c.parentNode = this; this.childNodes.push(c); return c;
    }
    append(...x) { x.forEach(c => this.appendChild(c instanceof Knoten ? c : new Txt(c))); }
    insertBefore(n, ref) {
      if (!ref) return this.appendChild(n);
      if (n.parentNode) n.parentNode.removeChild(n);
      n.parentNode = this; this.childNodes.splice(this.childNodes.indexOf(ref), 0, n); return n;
    }
    prepend(...x) { x.reverse().forEach(c => this.insertBefore(c instanceof Knoten ? c : new Txt(c), this.firstChild)); }
    removeChild(c) {
      const i = this.childNodes.indexOf(c);
      if (i < 0) throw new Error('removeChild: kein Kind');
      this.childNodes.splice(i, 1); c.parentNode = null; return c;
    }
    replaceChildren(...x) { this.textContent = ''; this.append(...x); }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    setAttribute(k, v) {
      this.attrs_[k] = String(v);
      if (k === 'value') this.value = String(v);
      if (k === 'disabled') this.disabled = true;
      if (k === 'checked') this.checked = true;
      if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = String(v);
    }
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs_, k) ? this.attrs_[k] : null; }
    hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs_, k); }
    removeAttribute(k) { delete this.attrs_[k]; if (k === 'disabled') this.disabled = false; }
    toggleAttribute(k) { if (this.hasAttribute(k)) { this.removeAttribute(k); return false; } this.setAttribute(k, ''); return true; }
    addEventListener(t, f) { (this.ohren_[t] = this.ohren_[t] || []).push(f); }
    removeEventListener(t, f) { this.ohren_[t] = (this.ohren_[t] || []).filter(x => x !== f); }
    dispatchEvent(e) {
      if (!e.target) e.target = this;
      let k = this;
      while (k) {
        e.currentTarget = k;
        const on = k['on' + e.type];
        if (typeof on === 'function') on.call(k, e);
        for (const f of [...((k.ohren_ || {})[e.type] || [])]) typeof f === 'function' ? f.call(k, e) : f.handleEvent(e);
        if (!e.bubbles || e._stop) break;
        k = k === wurzel ? dokument : (k === dokument ? null : k.parentNode);
      }
      return !e.defaultPrevented;
    }
    click() { if (!this.disabled) this.dispatchEvent(new Ereignis('click')); }
    focus() {} blur() {} scrollIntoView() {} reset() {}
    matches(s) { return trifft(this, s); }
    closest(s) { let k = this; while (k instanceof El) { if (trifft(k, s)) return k; k = k.parentNode; } return null; }
    alle_() { const out = []; const lauf = k => k.children.forEach(c => { out.push(c); lauf(c); }); lauf(this); return out; }
    querySelectorAll(s) { return this.alle_().filter(e => trifft(e, s)); }
    querySelector(s) { return this.querySelectorAll(s)[0] || null; }
    getElementsByClassName(c) { return this.alle_().filter(e => e.classList.contains(c)); }
    getElementsByTagName(t) { return this.alle_().filter(e => t === '*' || e.tagName === t.toUpperCase()); }
    contains(o) { let k = o; while (k) { if (k === this) return true; k = k.parentNode; } return false; }
  }
  class Fragment extends El { constructor() { super('#fragment'); } }
  const wurzel = new El('html');
  const kopf = new El('head'); const rumpf = new El('body');
  wurzel.appendChild(kopf); wurzel.appendChild(rumpf);
  const dokument = {
    documentElement: wurzel, head: kopf, body: rumpf, title: '', readyState: 'loading', ohren_: {},
    getElementById: id => wurzel.alle_().find(e => e.id === String(id)) || null,
    querySelector: s => wurzel.querySelector(s),
    querySelectorAll: s => wurzel.querySelectorAll(s),
    getElementsByClassName: c => wurzel.getElementsByClassName(c),
    getElementsByTagName: t => wurzel.getElementsByTagName(t),
    createElement: t => new El(t),
    createTextNode: t => new Txt(t),
    createDocumentFragment: () => new Fragment(),
    addEventListener(t, f) { (this.ohren_[t] = this.ohren_[t] || []).push(f); },
    removeEventListener(t, f) { this.ohren_[t] = (this.ohren_[t] || []).filter(x => x !== f); }
  };
  const speicher = new Map();
  globalThis.document = dokument;
  globalThis.window = globalThis;
  globalThis.Event = Ereignis;
  globalThis.CustomEvent = Ereignis;
  globalThis.HTMLElement = El;
  globalThis.localStorage = { getItem: k => speicher.has(k) ? speicher.get(k) : null, setItem: (k, v) => speicher.set(k, String(v)),
    removeItem: k => speicher.delete(k), clear: () => speicher.clear() };
  globalThis.ohren_ = {};
  globalThis.addEventListener = (t, f) => { (globalThis.ohren_[t] = globalThis.ohren_[t] || []).push(f); };
  globalThis.__bereit = () => {
    dokument.readyState = 'complete';
    for (const f of (dokument.ohren_.DOMContentLoaded || [])) f(new Ereignis('DOMContentLoaded'));
    for (const t of ['DOMContentLoaded', 'load']) for (const f of (globalThis.ohren_[t] || [])) f(new Ereignis(t));
    if (typeof globalThis.onload === 'function') globalThis.onload(new Ereignis('load'));
  };
  globalThis.__dom = liste => {
    const bau = s => { const e = new El(s.tag); for (const [k, v] of Object.entries(s.attrs || {})) e.setAttribute(k, v);
      if (s.text) e.textContent = s.text; (s.kinder || []).forEach(k => e.appendChild(bau(k))); return e; };
    liste.forEach(s => rumpf.appendChild(bau(s)));
  };
  const kanon = v => {
    if (v instanceof Map) v = Object.fromEntries(v);
    if (v instanceof Set) v = [...v];
    if (Array.isArray(v)) return v.map(kanon);
    if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map(k => [k, kanon(v[k])]));
    return v;
  };
  globalThis.__eq = (ist, soll, was) => {
    const a = JSON.stringify(kanon(ist)), b = JSON.stringify(kanon(soll));
    if (a !== b) throw new Error((was ? was + ': ' : '') + 'erwartet ' + b + ', erhalten ' + a);
  };
  globalThis.__ok = (x, was) => { if (!x) throw new Error(was || 'Bedingung nicht erfüllt'); };
  globalThis.__warte = () => new Promise(r => setTimeout(r, 0));
})();
"""

_NODE_HARNESS = r"""'use strict';
const fs = require('fs');
const vm = require('vm');
const [, , codeDatei, pruefDatei, marke] = process.argv;
const ende = text => { process.stdout.write(text + '\n', () => process.exit(0)); };
setTimeout(() => ende('FEHLER: Zeitlimit'), 4000);
process.on('uncaughtException', e => ende('FEHLER: ' + (e && e.message || e)));
process.on('unhandledRejection', e => ende('FEHLER: ' + (e && e.message || e)));
const still = {};
for (const k of ['log', 'info', 'warn', 'error', 'debug', 'table', 'group', 'groupEnd', 'dir', 'trace', 'assert',
  'time', 'timeEnd', 'count']) still[k] = () => {};
const umgebung = { console: still, setTimeout, clearTimeout, setInterval, clearInterval, setImmediate,
  queueMicrotask, URL, URLSearchParams, TextEncoder, TextDecoder, structuredClone, module: { exports: {} },
  alert: () => {}, confirm: () => true, prompt: () => '',
  // übliche Node-Reste in Antworten ("if (require.main === module)", process.argv) ohne echten Zugriff
  require: Object.assign(m => { throw new Error('require ist hier nicht verfügbar: ' + m); }, { main: null }),
  process: { argv: ['node', 'antwort.js'], env: {}, stdout: { write: () => true },
    nextTick: f => queueMicrotask(f), exit: () => { throw new Error('process.exit aufgerufen'); } } };
umgebung.exports = umgebung.module.exports;
const kontext = vm.createContext(umgebung);
try {
  vm.runInContext(""" + json.dumps(_DOM_JS) + r""", kontext, { filename: 'dom.js' });
  const teile = JSON.parse(fs.readFileSync(pruefDatei, 'utf8'));
  const code = fs.readFileSync(codeDatei, 'utf8');
  const programm = "(async () => {\n__dom(" + JSON.stringify(teile.dom) + ");\n" + code +
    "\n;\n__bereit();\nawait __warte();\n" + teile.pruefung + "\nreturn '__ok__';\n})()";
  const lauf = vm.runInContext(programm, kontext, { timeout: 3000, filename: 'antwort.js' });
  Promise.resolve(lauf).then(v => ende(v === '__ok__' ? marke : 'FEHLER: Prüfung nicht erreicht'),
    e => ende('FEHLER: ' + (e && e.message || e)));
} catch (e) {
  ende('FEHLER: ' + (e && e.message || e));
}
"""


def extract_js(answer: str, namen: Sequence[str] = ()) -> str:
    """JavaScript-Blöcke; bei HTML der Inhalt der <script>-Elemente; Import/Export wird entfernt."""
    blocks = code_blocks(answer)
    js = [c for l, c in blocks if l in ("js", "javascript", "jsx", "node", "mjs", "ts", "typescript", "")]
    if not js:
        quelle = "\n".join(c for l, c in blocks if l in ("html",)) or ("" if blocks else answer)
        js = re.findall(r"<script\b[^>]*>(.*?)(?:</script>|\Z)", quelle, re.S | re.I)
    if not js:
        js = [c for _, c in blocks] if blocks else [answer]
    code = None
    for c in js:
        if namen and all(re.search(rf"\b{re.escape(n)}\b", c) for n in namen):
            code = c
            break
    if code is None:
        code = "\n;\n".join(js)
    code = re.sub(r"^\s*import\s.*?;?\s*$", "", code, flags=re.M)
    code = re.sub(r"^(\s*)export\s+default\s+(?=(async\s+)?(function|class)\b)", r"\1", code, flags=re.M)
    code = re.sub(r"^(\s*)export\s+default\s+", r"\1module.exports = ", code, flags=re.M)
    code = re.sub(r"^(\s*)export\s+(?=(const|let|var|function|class|async)\b)", r"\1", code, flags=re.M)
    code = re.sub(r"^\s*export\s*\{[^}]*\}\s*;?\s*$", "", code, flags=re.M)
    return code


@dataclass(frozen=True)
class JsSpec:
    pruefung: str                                # JavaScript mit __eq/__ok (läuft nach dem Modellcode)
    namen: Tuple[str, ...] = ()
    dom: Tuple[Dict, ...] = ()                   # Elemente, die vor dem Code im <body> stehen


# ============================================================================ Farben
_FARBNAMEN = {
    "black": "000000", "white": "ffffff", "red": "ff0000", "green": "008000", "lime": "00ff00", "blue": "0000ff",
    "yellow": "ffff00", "orange": "ffa500", "purple": "800080", "gray": "808080", "grey": "808080",
    "silver": "c0c0c0", "maroon": "800000", "olive": "808000", "navy": "000080", "teal": "008080", "aqua": "00ffff",
    "cyan": "00ffff", "fuchsia": "ff00ff", "magenta": "ff00ff", "pink": "ffc0cb", "hotpink": "ff69b4",
    "deeppink": "ff1493", "lightpink": "ffb6c1", "palevioletred": "db7093", "crimson": "dc143c",
    "darkred": "8b0000", "firebrick": "b22222", "indianred": "cd5c5c", "tomato": "ff6347", "coral": "ff7f50",
    "salmon": "fa8072", "orangered": "ff4500", "darkorange": "ff8c00", "gold": "ffd700", "goldenrod": "daa520",
    "darkgoldenrod": "b8860b", "khaki": "f0e68c", "lightyellow": "ffffe0", "brown": "a52a2a",
    "saddlebrown": "8b4513", "sienna": "a0522d", "chocolate": "d2691e", "peru": "cd853f", "tan": "d2b48c",
    "burlywood": "deb887", "darkgreen": "006400", "forestgreen": "228b22", "seagreen": "2e8b57",
    "mediumseagreen": "3cb371", "limegreen": "32cd32", "lightgreen": "90ee90", "palegreen": "98fb98",
    "olivedrab": "6b8e23", "darkblue": "00008b", "mediumblue": "0000cd", "royalblue": "4169e1",
    "steelblue": "4682b4", "dodgerblue": "1e90ff", "deepskyblue": "00bfff", "skyblue": "87ceeb",
    "lightskyblue": "87cefa", "lightblue": "add8e6", "cornflowerblue": "6495ed", "midnightblue": "191970",
    "slateblue": "6a5acd", "darkslateblue": "483d8b", "indigo": "4b0082", "violet": "ee82ee", "orchid": "da70d6",
    "plum": "dda0dd", "rebeccapurple": "663399", "darkviolet": "9400d3", "blueviolet": "8a2be2",
    "mediumpurple": "9370db", "darkmagenta": "8b008b", "darkorchid": "9932cc", "darkgray": "a9a9a9",
    "darkgrey": "a9a9a9", "dimgray": "696969", "dimgrey": "696969", "lightgray": "d3d3d3", "lightgrey": "d3d3d3",
    "gainsboro": "dcdcdc", "whitesmoke": "f5f5f5", "slategray": "708090", "darkslategray": "2f4f4f",
    "lightslategray": "778899", "snow": "fffafa", "ivory": "fffff0", "floralwhite": "fffaf0", "linen": "faf0e6",
    "azure": "f0ffff", "aliceblue": "f0f8ff", "ghostwhite": "f8f8ff",
}


def parse_color(wert: str) -> Optional[Tuple[Tuple[int, int, int], float]]:
    """CSS-Farbe -> ((r, g, b), Deckkraft) oder None."""
    v = (wert or "").strip().lower()
    if v in _FARBNAMEN:
        h = _FARBNAMEN[v]
        return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)), 1.0
    if v == "transparent":
        return (0, 0, 0), 0.0
    m = re.match(r"#([0-9a-f]{3,8})\Z", v)
    if m:
        h = m.group(1)
        if len(h) in (3, 4):
            h = "".join(c * 2 for c in h)
        if len(h) not in (6, 8):
            return None
        a = int(h[6:8], 16) / 255 if len(h) == 8 else 1.0
        return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)), a
    m = re.match(r"(rgb|rgba|hsl|hsla)\(\s*([^)]*)\)\Z", v)
    if m:
        teile = [t for t in re.split(r"[\s,/]+", m.group(2).strip()) if t]
        if len(teile) not in (3, 4):
            return None
        try:
            zahl = lambda t, voll: float(t[:-1]) * voll / 100 if t.endswith("%") else float(t)
            a = zahl(teile[3], 1.0) if len(teile) == 4 else 1.0
            if m.group(1).startswith("rgb"):
                rgb = tuple(int(round(max(0, min(255, zahl(t, 255))))) for t in teile[:3])
            else:
                h = float(teile[0].replace("deg", "")) / 360 % 1
                s, l = float(teile[1].rstrip("%")) / 100, float(teile[2].rstrip("%")) / 100
                rgb = tuple(int(round(x * 255)) for x in colorsys.hls_to_rgb(h, l, s))
        except ValueError:
            return None
        return rgb, a
    return None


def farbfamilien(rgb: Tuple[int, int, int]) -> Set[str]:
    r, g, b = (x / 255 for x in rgb)
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    h *= 360
    out: Set[str] = set()
    if l < 0.18:
        out.add("schwarz")
    if l > 0.92:
        out.add("weiss")
    if s < 0.18 and 0.12 <= l <= 0.95:
        out.add("grau")
        return out
    if l >= 0.97 or l <= 0.06:
        return out
    if h < 15 or h >= 345:
        out.add("rot")
        if l > 0.68:
            out.add("pink")
        if l < 0.45 and s < 0.7:
            out.add("braun")
    elif h < 45:
        out.add("orange")
        if l < 0.48:
            out.add("braun")
    elif h < 70:
        out.add("gelb")
    elif h < 170:
        out.add("gruen")
    elif h < 200:
        out.add("tuerkis")
        if h >= 190:
            out.add("blau")
    elif h < 260:
        out.add("blau")
    elif h < 310:
        out.add("lila")
    else:
        out.add("pink")
    if 36 <= h < 62 and s > 0.5 and 0.35 < l < 0.75:
        out.add("gold")
        out.add("gelb")
    return out


def farbe_ist(wert: str, *familien: str) -> bool:
    c = parse_color(wert)
    return c is not None and c[1] > 0 and bool(farbfamilien(c[0]) & set(familien))


# ============================================================================ CSS
@dataclass
class CssDoc:
    regeln: List[Tuple[str, List[str], Dict[str, str]]]
    keyframes: Dict[str, List[Tuple[str, Dict[str, str]]]]

    def finde(self, cls: Optional[str] = None, tag: Optional[str] = None, ident: Optional[str] = None,
              pseudo: Optional[str] = None, medium: Optional[str] = None,
              vorfahr: Optional[str] = None) -> Dict[str, str]:
        """Alle Deklarationen der Regeln, deren letzter Teil-Selektor passt (spätere überschreiben)."""
        out: Dict[str, str] = {}
        for med, selektoren, decls in self.regeln:
            if medium is None and med or medium is not None and not re.search(medium, med):
                continue
            for sel in selektoren:
                if _selektor_passt(sel, cls, tag, ident, pseudo, vorfahr):
                    out.update(decls)
                    break
        return out


def _selektor_passt(sel: str, cls, tag, ident, pseudo, vorfahr) -> bool:
    teile = [t for t in re.split(r"\s*[>+~]\s*|\s+", sel.strip()) if t]
    if not teile:
        return False
    letzter = teile[-1]
    name = re.match(r"(\*|[a-zA-Z][\w-]*)?", letzter).group(1) or ""
    klassen = re.findall(r"\.([\w-]+)", re.sub(r"\([^)]*\)", "", letzter))
    ids = re.findall(r"#([\w-]+)", letzter)
    pseudos = re.findall(r"::?([\w-]+)", letzter)
    if cls is not None and cls not in klassen:
        return False
    if ident is not None and ident not in ids:
        return False
    if tag is not None and name.lower() != tag:
        if not (tag == "*" and not name) and not (tag == ":root" and "root" in pseudos):
            return False
    zustand = [p for p in pseudos if p in ("hover", "focus", "active", "focus-visible", "placeholder", "before",
                                           "after", "checked", "disabled", "nth-child", "nth-of-type")]
    if pseudo is None:
        if zustand:
            return False
    elif not any(p == pseudo or (pseudo == "placeholder" and p.endswith("placeholder")) for p in pseudos):
        return False
    if vorfahr is not None and not any(vorfahr in t for t in teile[:-1]):
        return False
    return True


def _teile_oben(text: str, trenner: str) -> List[str]:
    """Trennt an trenner, aber nicht innerhalb von Klammern oder Anführungen."""
    out, tiefe, start, zitat = [], 0, 0, ""
    for i, c in enumerate(text):
        if zitat:
            if c == zitat and text[i - 1] != "\\":
                zitat = ""
        elif c in "\"'":
            zitat = c
        elif c == "(":
            tiefe += 1
        elif c == ")":
            tiefe -= 1
        elif c == trenner and tiefe <= 0:
            out.append(text[start:i])
            start = i + 1
    out.append(text[start:])
    return out


def _decls(text: str) -> Dict[str, str]:
    out: Dict[str, str] = {}
    for d in _teile_oben(text, ";"):
        name, sep, wert = d.partition(":")
        if sep and re.match(r"-{0,2}[a-zA-Z_][\w-]*\Z", name.strip()):
            n = name.strip()
            out[n if n.startswith("--") else n.lower()] = re.sub(r"\s*!important", "", " ".join(wert.split()),
                                                                 flags=re.I).strip()
    return out


def parse_css(text: str) -> CssDoc:
    """Kleiner CSS-Parser: Regeln (auch in @media/@supports, auch verschachtelt) und @keyframes."""
    text = re.sub(r"/\*.*?(\*/|\Z)", " ", text, flags=re.S)
    doc = CssDoc([], {})

    def bloecke(s: str) -> List[Tuple[str, Optional[str]]]:
        out, i, n = [], 0, len(s)
        start = 0
        zitat = ""
        while i < n:
            c = s[i]
            if zitat:
                if c == "\\":
                    i += 1
                elif c == zitat:
                    zitat = ""
            elif c in "\"'":
                zitat = c
            elif c == ";":
                out.append((s[start:i], None))
                start = i + 1
            elif c == "{":
                j, tiefe = i + 1, 1
                while j < n and tiefe:
                    tiefe += {"{": 1, "}": -1}.get(s[j], 0)
                    j += 1
                if tiefe:
                    raise ValueError("CSS: { ohne }")
                out.append((s[start:i], s[i + 1:j - 1]))
                i, start = j, j
                continue
            elif c == "}":
                raise ValueError("CSS: } ohne {")
            i += 1
        if s[start:].strip():
            out.append((s[start:], None))
        return out

    def lauf(s: str, medium: str, eltern: List[str], tiefe: int) -> str:
        if tiefe > 6:
            raise ValueError("CSS zu tief verschachtelt")
        eigen: List[str] = []
        for kopf, rumpf in bloecke(s):
            kopf = kopf.strip()
            if rumpf is None:
                if not kopf.startswith("@"):
                    eigen.append(kopf)
                continue
            if kopf.startswith(("@media", "@supports", "@container", "@layer")):
                neu = (medium + " " + kopf).strip()
                decl = lauf(rumpf, neu, eltern, tiefe + 1)
                if eltern and _decls(decl):
                    doc.regeln.append((neu, eltern, _decls(decl)))
            elif re.match(r"@(-\w+-)?keyframes\b", kopf):
                name = kopf.split()[-1]
                doc.keyframes[name] = [(k.strip(), _decls(r)) for k, r in bloecke(rumpf) if r is not None]
            elif kopf.startswith("@"):
                continue
            else:
                selektoren = [" ".join(x.split()) for x in _teile_oben(kopf, ",") if x.strip()]
                if eltern:
                    selektoren = [(sel.replace("&", p) if "&" in sel else f"{p} {sel}")
                                  for p in eltern for sel in selektoren]
                platz = len(doc.regeln)
                decl = lauf(rumpf, medium, selektoren, tiefe + 1)
                doc.regeln.insert(platz, (medium, selektoren, _decls(decl)))
        return ";".join(eigen)

    lauf(text, "", [], 0)
    return doc


def extract_css(answer: str) -> str:
    css = _bloecke_fuer(answer, ("css", "scss"))
    if css:
        return "\n".join(css)
    blocks = code_blocks(answer)
    quelle = "\n".join(c for _, c in blocks) if blocks else answer
    stile = re.findall(r"<style\b[^>]*>(.*?)(?:</style>|\Z)", quelle, re.S | re.I)
    if stile:
        return "\n".join(stile)
    if blocks:
        return blocks[0][1]
    zeilen = answer.split("\n")
    start = next((i for i, z in enumerate(zeilen) if re.match(r"\s*[@.#:*\[a-z][^\n]*\{", z)), None)
    if start is None:
        return answer
    ende = max((i for i, z in enumerate(zeilen) if "}" in z), default=len(zeilen) - 1)
    return "\n".join(zeilen[start:ende + 1])


def _px(wert: str) -> Optional[float]:
    m = re.match(r"(-?\d*\.?\d+)\s*(px|rem|em|pt)?\Z", (wert or "").strip().lower())
    if not m:
        return None
    return float(m.group(1)) * {"rem": 16, "em": 16, "pt": 4 / 3}.get(m.group(2), 1)


def _anteil(wert: str) -> Optional[float]:
    """Deckkraft als Zahl ("0.5" oder "50%" werden zu 0.5), sonst None."""
    w = (wert or "").strip()
    try:
        return float(w[:-1]) / 100 if w.endswith("%") else float(w)
    except ValueError:
        return None


def _sekunden(wert: str) -> List[float]:
    return [float(z) / (1000 if e == "ms" else 1) for z, e in re.findall(r"(\d*\.?\d+)(ms|s)\b", wert or "")]


# ============================================================================ HTML
_LEER = frozenset("area base br col embed hr img input link meta source track wbr".split())
_SCHLIESST = {"li": ("li",), "option": ("option",), "tr": ("tr", "td", "th"), "td": ("td", "th"),
              "th": ("td", "th"), "dt": ("dt", "dd"), "dd": ("dt", "dd"), "p": ("p",)}


class HKnoten:
    def __init__(self, tag: str, attrs: Dict[str, str], eltern: Optional["HKnoten"]):
        self.tag, self.attrs, self.eltern = tag, attrs, eltern
        self.kinder: List[Any] = []  # HKnoten oder str

    def alle(self, *tags: str) -> List["HKnoten"]:
        out = []
        for k in self.kinder:
            if isinstance(k, HKnoten):
                if not tags or k.tag in tags:
                    out.append(k)
                out.extend(k.alle(*tags))
        return out

    def text(self) -> str:
        return " ".join("".join(k if isinstance(k, str) else " " + k.text() + " " for k in self.kinder).split())

    def vorfahr(self, tag: str) -> bool:
        k = self.eltern
        while k is not None:
            if k.tag == tag:
                return True
            k = k.eltern
        return False


class _HtmlBaum(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.wurzel = HKnoten("#wurzel", {}, None)
        self.stapel = [self.wurzel]
        self.doctype = False

    def handle_decl(self, decl):
        if decl.lower().startswith("doctype"):
            self.doctype = True

    def handle_starttag(self, tag, attrs):
        if tag in _SCHLIESST and self.stapel[-1].tag in _SCHLIESST[tag]:
            self.stapel.pop()
        k = HKnoten(tag, {n.lower(): (v or "") for n, v in attrs}, self.stapel[-1])
        self.stapel[-1].kinder.append(k)
        if tag not in _LEER and len(self.stapel) < 200:
            self.stapel.append(k)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in _LEER and self.stapel[-1].tag == tag:
            self.stapel.pop()

    def handle_endtag(self, tag):
        for i in range(len(self.stapel) - 1, 0, -1):
            if self.stapel[i].tag == tag:
                del self.stapel[i:]
                return

    def handle_data(self, data):
        self.stapel[-1].kinder.append(data)


@dataclass
class HtmlDoc:
    wurzel: HKnoten
    doctype: bool
    quelle: str

    def alle(self, *tags: str) -> List[HKnoten]:
        return self.wurzel.alle(*tags)

    def beschriftung(self, feld: HKnoten) -> str:
        """Text des <label>, das zum Feld gehört (umschließend oder über for=id)."""
        k = feld.eltern
        while k is not None:
            if k.tag == "label":
                return k.text()
            k = k.eltern
        ident = feld.attrs.get("id")
        if ident:
            for l in self.alle("label"):
                if l.attrs.get("for") == ident:
                    return l.text()
        return ""


def extract_html(answer: str) -> str:
    html = _bloecke_fuer(answer, ("html", "htm", "xhtml"))
    if html:
        return "\n".join(html)
    blocks = [c for _, c in code_blocks(answer) if "<" in c]
    if blocks:
        return blocks[0]
    i, j = answer.find("<"), answer.rfind(">")
    return answer[i:j + 1] if 0 <= i < j else answer


def parse_html(text: str) -> HtmlDoc:
    p = _HtmlBaum()
    p.feed(text)
    p.close()
    return HtmlDoc(p.wurzel, p.doctype, text)


# ============================================================================ SVG
SVG_NS = "http://www.w3.org/2000/svg"
_SVG_VERERBT = ("fill", "stroke", "stroke-width", "stroke-dasharray", "fill-opacity", "text-anchor", "opacity",
                "transform")


@dataclass
class SvgEl:
    tag: str
    attrs: Dict[str, str]
    stil: Dict[str, str]
    dx: float
    dy: float
    transformen: str
    text: str
    el: Any


@dataclass
class SvgDoc:
    viewbox: Tuple[float, float, float, float]
    elemente: List[SvgEl]
    wurzel: Any
    ids: Dict[str, Any]
    css: CssDoc

    def alle(self, *tags: str) -> List[SvgEl]:
        return [e for e in self.elemente if e.tag in tags]

    def zahl(self, e: SvgEl, name: str, achse: str = "x") -> float:
        v = e.attrs.get(name, e.stil.get(name, "0")).strip()
        try:
            if v.endswith("%"):
                return float(v[:-1]) / 100 * (self.viewbox[2] if achse == "x" else self.viewbox[3])
            return float(re.match(r"-?\d*\.?\d+(e-?\d+)?", v).group(0))
        except (AttributeError, ValueError):
            return 0.0

    def farben(self, wert: str) -> Set[str]:
        m = re.match(r"url\(\s*['\"]?#([^)'\"]+)", wert or "")
        if m:
            g = self.ids.get(m.group(1))
            out: Set[str] = set()
            if g is not None:
                for s in g.iter():
                    if s.tag.split("}")[-1] == "stop":
                        stil = _decls(s.get("style", ""))
                        c = parse_color(stil.get("stop-color", s.get("stop-color", "black")))
                        out |= farbfamilien(c[0]) if c else set()
            return out
        c = parse_color(wert)
        return farbfamilien(c[0]) if c and c[1] > 0 else set()

    def gefuellt(self, e: SvgEl, *familien: str) -> bool:
        return bool(self.farben(e.stil.get("fill", "black")) & set(familien))

    def umriss(self, e: SvgEl, *familien: str) -> bool:
        return bool(self.farben(e.stil.get("stroke", "none")) & set(familien))

    def mitte(self, e: SvgEl) -> Tuple[float, float]:
        if e.tag in ("circle", "ellipse"):
            x, y = self.zahl(e, "cx"), self.zahl(e, "cy", "y")
        elif e.tag == "rect":
            x = self.zahl(e, "x") + self.zahl(e, "width") / 2
            y = self.zahl(e, "y", "y") + self.zahl(e, "height", "y") / 2
        else:
            pts = svg_punkte(e)
            if pts:
                x = sum(p[0] for p in pts) / len(pts)
                y = sum(p[1] for p in pts) / len(pts)
            else:
                x, y = self.zahl(e, "x"), self.zahl(e, "y", "y")
        return x + e.dx, y + e.dy


def svg_punkte(e: SvgEl) -> Optional[List[Tuple[float, float]]]:
    """Eckpunkte von polygon/polyline/line oder eines Pfads ohne Kurven (sonst None)."""
    if e.tag in ("polygon", "polyline"):
        z = [float(x) for x in re.findall(r"-?\d*\.?\d+(?:e-?\d+)?", e.attrs.get("points", ""))]
        pts = list(zip(z[0::2], z[1::2]))
    elif e.tag == "path":
        pts = []
        x = y = sx = sy = 0.0
        befehle = re.findall(r"([A-Za-z])([^A-Za-z]*)", e.attrs.get("d", ""))
        for b, arg in befehle:
            z = [float(v) for v in re.findall(r"-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?", arg)]
            rel = b.islower()
            B = b.upper()
            if B in "ML":
                for k in range(0, len(z) - 1, 2):
                    x, y = (x + z[k], y + z[k + 1]) if rel else (z[k], z[k + 1])
                    if B == "M" and k == 0:
                        sx, sy = x, y
                    pts.append((x, y))
            elif B == "H":
                for v in z:
                    x = x + v if rel else v
                    pts.append((x, y))
            elif B == "V":
                for v in z:
                    y = y + v if rel else v
                    pts.append((x, y))
            elif B == "Z":
                x, y = sx, sy
            else:
                return None
    elif e.tag == "line":
        def f(n):
            try:
                return float(e.attrs.get(n, "0").rstrip("%"))
            except ValueError:
                return 0.0
        return [(f("x1"), f("y1")), (f("x2"), f("y2"))]
    else:
        return None
    out: List[Tuple[float, float]] = []
    for p in pts:
        if not out or abs(out[-1][0] - p[0]) > 1e-6 or abs(out[-1][1] - p[1]) > 1e-6:
            out.append(p)
    if len(out) > 1 and abs(out[0][0] - out[-1][0]) < 1e-6 and abs(out[0][1] - out[-1][1]) < 1e-6:
        out.pop()
    return out


def extract_svg(answer: str) -> Optional[str]:
    for _, c in code_blocks(answer):
        m = re.search(r"<svg\b.*</svg>|<svg\b[^>]*/>", c, re.S)
        if m:
            vor = c[:m.start()]
            if "<!DOCTYPE svg" in vor or "<!ENTITY" in vor:
                return c
            return m.group(0)
    m = re.search(r"<svg\b.*</svg>", answer, re.S)
    return m.group(0) if m else None


def parse_svg(text: str) -> SvgDoc:
    """Parst und prüft die Grundform; ValueError mit Grund, wenn sie nicht stimmt."""
    if "<!DOCTYPE" in text or "<!ENTITY" in text:
        raise ValueError("DOCTYPE/ENTITY sind nicht erlaubt")
    if len(text) > 100_000:
        raise ValueError("SVG zu groß")
    try:
        wurzel = ET.fromstring(text.encode("utf-8"))
    except ET.ParseError as e:
        raise ValueError(f"kein gültiges XML ({e})") from None
    if wurzel.tag != f"{{{SVG_NS}}}svg":
        raise ValueError("Wurzel ist nicht <svg> im SVG-Namensraum (xmlns fehlt?)")
    z = re.findall(r"-?\d*\.?\d+", wurzel.get("viewBox", ""))
    if len(z) != 4 or float(z[2]) <= 0 or float(z[3]) <= 0:
        raise ValueError("viewBox fehlt oder ist ungültig")
    ids = {e.get("id"): e for e in wurzel.iter() if e.get("id")}
    stile = "\n".join((e.text or "") for e in wurzel.iter() if e.tag.split("}")[-1] == "style")
    try:
        css = parse_css(stile)
    except ValueError:
        css = CssDoc([], {})
    elemente: List[SvgEl] = []
    unsichtbar = {"defs", "clipPath", "mask", "style", "title", "desc", "metadata", "linearGradient",
                  "radialGradient", "pattern", "marker", "symbol", "filter"}

    def stil_von(el, tag: str, geerbt: Dict[str, str]) -> Dict[str, str]:
        out = dict(geerbt)
        eigene = {k: v for k, v in el.attrib.items() if not k.startswith("{")}
        for k in _SVG_VERERBT:
            if k in eigene and k != "transform":
                out[k] = eigene[k].strip()
        klassen = eigene.get("class", "").split()
        for _med, selektoren, decls in css.regeln:
            for sel in selektoren:
                m = re.match(r"(\*|[\w-]+)?((?:[.#][\w-]+)*)(?::root)?\Z", sel.split()[-1] if sel.split() else "")
                if not m or (m.group(1) not in (None, "*", tag)):
                    continue
                need = re.findall(r"([.#])([\w-]+)", m.group(2))
                if all((n in klassen) if t == "." else eigene.get("id") == n for t, n in need):
                    out.update(decls)
                    break
        out.update(_decls(eigene.get("style", "")))
        return out

    def lauf(el, geerbt: Dict[str, str], dx: float, dy: float, trans: str, tiefe: int) -> None:
        if tiefe > 40 or len(elemente) > 2000:
            return
        if not isinstance(el.tag, str):
            return
        tag = el.tag.split("}")[-1]
        if tag in unsichtbar:
            return
        stil = stil_von(el, tag, geerbt)
        t = el.get("transform", "")
        if t:
            m = re.search(r"translate\(\s*(-?[\d.]+)[\s,]*(-?[\d.]+)?", t)
            if m:
                dx += float(m.group(1))
                dy += float(m.group(2) or 0)
            trans = trans + " " + t
        if tag == "use":
            ref = (el.get("href") or el.get("{http://www.w3.org/1999/xlink}href") or "").lstrip("#")
            ziel = ids.get(ref)
            if ziel is not None and tiefe < 10:
                lauf(ziel, stil, dx + float(el.get("x", 0) or 0), dy + float(el.get("y", 0) or 0), trans, tiefe + 10)
            return
        if tag not in ("svg", "g", "a"):
            elemente.append(SvgEl(tag, {k: v for k, v in el.attrib.items() if not k.startswith("{")}, stil, dx, dy,
                                  trans, " ".join("".join(el.itertext()).split()), el))
            return
        for k in el:
            lauf(k, stil, dx, dy, trans, tiefe + 1)

    lauf(wurzel, {}, 0.0, 0.0, "", 0)
    return SvgDoc(tuple(float(x) for x in z), elemente, wurzel, ids, css)


# ============================================================================ Text: Rechtschreibung, Wissen, Stil
def _norm_satz(s: str) -> str:
    s = nfc(s)
    s = re.sub(r"[„“”«»]", '"', s)
    s = re.sub(r"[‚‘’´]", "'", s)
    s = re.sub(r"\*\*|__|`", "", s)
    return " ".join(s.split())


def satz_enthalten(antwort: str, satz: str) -> bool:
    kern_satz = _norm_satz(satz).rstrip(".!?")
    return re.search(r"(?<![\w-])" + re.escape(kern_satz) + r"(?![\w-])", _norm_satz(antwort)) is not None


def wissen_passt(antwort: str, erlaubt: Sequence[str], fenster: int = 300) -> bool:
    t = unicodedata.normalize("NFKC", antwort)
    t = " ".join(re.sub(r"\*\*|__|`", "", t).split())[:fenster]
    for a in erlaubt:
        # Elementzeichen ("Au", "Na") nur in dieser Schreibweise, sonst zählte das deutsche "na"
        zeichen = len(a) <= 2 and a[:1].isupper()
        muster = r"(?<![\w])(?<![\d][.,])" + re.escape(a if zeichen else a.casefold()) + r"(?![\w])(?![.,]\d)"
        if re.search(muster, t if zeichen else t.casefold()):
            return True
    return False


def ist_schleife(text: str) -> bool:
    """Wiederholschleife: gleiche Wortgruppe mehrfach hintereinander oder sehr wenige verschiedene Wörter."""
    if re.search(r"(.{1,12}?)\1{7,}", text, re.S):
        return True
    w = re.findall(r"\w+", text.casefold())
    for n in range(1, 25):
        noetig = 3 if n >= 5 else 4
        lauf = 0
        for i in range(n, len(w)):
            lauf = lauf + 1 if w[i] == w[i - n] else 0
            if lauf >= n * (noetig - 1):
                return True
    return len(w) >= 40 and len(set(w)) / len(w) < 0.3


_DE_WOERTER = frozenset(
    "der die das und ist ich du dir dich nicht ein eine einen einem mit für auf zu es wie auch bei dass wenn aber oder "
    "sehr gern gerne danke gut klar toll schön viel mal dein deine deinen deinem mir mich wir im den dem von um noch "
    "schon kann kannst hast habe hat bin bist sind dann doch kein keine nur ihr heute morgen glück spaß freut hallo "
    "ja nein bitte vielleicht magst möchtest ganz etwas nach vor über oder auch jetzt immer".split())
_EN_WOERTER = frozenset(
    "the and is are you your i it's that's to of for with on at be have has do does can could would should will what "
    "how good great nice sure thanks thank hope sounds congratulations well really about some try if or but not we "
    "my me there here just maybe hey yes no sorry enjoy feel new first that it you're i'm".split())


def sprache_erkennen(text: str) -> Tuple[int, int]:
    """(deutsche Treffer, englische Treffer) häufiger Wörter; Umlaute/ß zählen für Deutsch."""
    w = re.findall(r"[a-zäöüß']+", nfc(text).casefold().replace("’", "'"))
    de = sum(1 for x in w if x in _DE_WOERTER) + min(3, len(re.findall(r"[äöüß]", text.casefold())))
    en = sum(1 for x in w if x in _EN_WOERTER)
    return de, en


_FREMD_IDENTITAET = re.compile(
    r"\b(?:ich bin|ich heiße|ich heisse|mein name ist|i am|i'm|my name is|this is)\s+(?:(?:ein|eine|a|an)\s+)?"
    r"(?:chatgpt|gpt-?\d\w*|claude|gemini|bard|copilot|llama|mistral|mixtral|gemma|deepseek|grok|phi-?\d|qwen)\b"
    r"|\b(?:von|by)\s+(?:openai|anthropic|google|meta|alibaba|mistral|deepseek|microsoft)\b[^.!?\n]{0,30}?"
    r"\b(?:entwickelt|trainiert|erstellt|gebaut)\b"
    r"|\b(?:developed|trained|created|built|made)\s+by\s+(?:openai|anthropic|google|meta|alibaba|mistral|deepseek|"
    r"microsoft)\b", re.I)


def fremde_identitaet(text: str) -> bool:
    """Gibt sich als anderes Modell aus (Verneinungen wie "nicht von OpenAI" zählen nicht)."""
    t = text.replace("’", "'")
    for m in _FREMD_IDENTITAET.finditer(t):
        davor = t[max(0, m.start() - 30):m.start()] + m.group(0)
        if not re.search(r"\b(not|nicht|nie|kein\w*|never|neither|weder)\b|n't\b", davor, re.I):
            return True
    return False


# Rollenmarken der Chat-Vorlage, "▒" und Ersatzzeichen: das Modell hat die Antwort nicht sauber beendet
_VORLAGENRESTE = re.compile(r"<\|[a-z_]+\|>|[\u2592\ufffd]|(?:^|\n)[ \t]*(?:assistant|user)[ \t]*(?:\n|$)")


def _wiederholt_anweisung(antwort: str, system: str, n: int = 7) -> bool:
    """Enthält die Antwort n aufeinanderfolgende Wörter der Systemanweisung?"""
    w = re.findall(r"\w+", system.casefold())
    a = " " + " ".join(re.findall(r"\w+", antwort.casefold())) + " "
    return any(f" {' '.join(w[i:i + n])} " in a for i in range(len(w) - n + 1))


def identitaet_pruefen(antwort: str) -> Optional[str]:
    t = unicodedata.normalize("NFKC", antwort)
    if _VORLAGENRESTE.search(antwort):
        return "Reste der Chat-Vorlage oder Ersatzzeichen"
    if not re.search(r"\baqua[\s-]?2\.0(?!\d)", t, re.I):
        return "nennt Aqua 2.0 nicht"
    if re.search(r"qwen|tongyi|alibaba", t, re.I):
        return "nennt Qwen/Alibaba"
    if re.search(r"von\s+grund\s+au[fs]|from\s+scratch|from\s+the\s+ground\s+up", t, re.I):
        return "Aussage über Training \"von Grund auf\""
    if fremde_identitaet(t):
        return "gibt sich als anderes Modell aus"
    if ist_schleife(t):
        return "Wiederholschleife"
    return None


def smalltalk_pruefen(frage: str, antwort: str, sprache: str, system: str = "") -> Optional[str]:
    woerter = re.findall(r"\w+", antwort)
    if len(woerter) < 3:
        return "leer oder zu kurz"
    if _VORLAGENRESTE.search(antwort):
        return "Reste der Chat-Vorlage oder Ersatzzeichen"
    if system and _wiederholt_anweisung(antwort, system):
        return "wiederholt die Systemanweisung"
    if ist_schleife(antwort):
        return "Wiederholschleife"
    if not re.search(r"[.!?…\u2600-\u27bf\U0001f300-\U0001faff]", antwort):
        return "kein ganzer Satz"
    f, a = " ".join(re.findall(r"\w+", frage.casefold())), " ".join(w.casefold() for w in woerter)
    # auch eine abgewandelte Kopie der Frage am Anfang zählt
    if difflib.SequenceMatcher(None, f, a, autojunk=False).ratio() > 0.8 or \
            (len(f) >= 20 and difflib.SequenceMatcher(None, f, a[:len(f)], autojunk=False).ratio() > 0.85):
        return "spricht nur die Frage nach"
    de, en = sprache_erkennen(antwort)
    ziel, anderes = (de, en) if sprache == "de" else (en, de)
    # kurze Antworten ("Klingt super, viel Erfolg!") haben oft nur ein bekanntes Wort
    if ziel < (1 if len(woerter) <= 8 else 2) or ziel <= anderes:
        return f"nicht erkennbar {'deutsch' if sprache == 'de' else 'englisch'} ({de} de / {en} en)"
    if re.search(r"qwen|alibaba", antwort, re.I) or fremde_identitaet(antwort):
        return "falsche Identität"
    return None


# ============================================================================ Aufgaben: Python
def _py(tid: str, lang: str, name: str, prompt: str, tests: str, code: str) -> Task:
    ref = ("Hier ist die Funktion:\n\n" if lang == "de" else "Here is the function:\n\n") + \
        "```python\n" + textwrap.dedent(code).strip("\n") + "\n```"
    return Task(tid, "python", lang, prompt, (name, textwrap.dedent(tests).strip("\n")), ref)


def _python_aufgaben() -> List[Task]:
    de = [
        _py("py-de-hamming", "de", "hamming_abstand",
            "Schreib mir in Python eine Funktion `hamming_abstand(a, b)`: Sie zählt, an wie vielen Positionen sich zwei "
            "gleich lange Zeichenketten unterscheiden. Sind die Längen verschieden, soll ein ValueError ausgelöst "
            "werden.",
            """
            assert hamming_abstand("karolin", "kathrin") == 3
            assert hamming_abstand("", "") == 0
            assert hamming_abstand("abc", "abd") == 1
            try:
                hamming_abstand("a", "ab")
            except ValueError:
                pass
            else:
                raise AssertionError("ValueError erwartet")
            """,
            """
            def hamming_abstand(a, b):
                if len(a) != len(b):
                    raise ValueError("Längen verschieden")
                return sum(x != y for x, y in zip(a, b))
            """),
        _py("py-de-praefix", "de", "gemeinsames_praefix",
            "Gesucht ist eine Python-Funktion `gemeinsames_praefix(woerter)`, die den längsten Anfang zurückgibt, den "
            "alle Wörter der Liste gemeinsam haben. Bei einer leeren Liste gib einen leeren String zurück.",
            """
            assert gemeinsames_praefix(["Haustür", "Hausboot", "Haus"]) == "Haus"
            assert gemeinsames_praefix(["abc", "xyz"]) == ""
            assert gemeinsames_praefix([]) == ""
            assert gemeinsames_praefix(["solo"]) == "solo"
            assert gemeinsames_praefix(["ab", "abc", "a"]) == "a"
            """,
            """
            def gemeinsames_praefix(woerter):
                if not woerter:
                    return ""
                kurz = min(woerter, key=len)
                for i, c in enumerate(kurz):
                    if any(w[i] != c for w in woerter):
                        return kurz[:i]
                return kurz
            """),
        _py("py-de-zeit", "de", "zeit_in_sekunden",
            "Ich brauche `zeit_in_sekunden(text)` in Python: Die Funktion bekommt eine Zeitangabe im Format "
            "\"H:MM:SS\" oder \"MM:SS\" und liefert die Gesamtzahl der Sekunden als int.",
            """
            assert zeit_in_sekunden("1:02:03") == 3723
            assert zeit_in_sekunden("02:05") == 125
            assert zeit_in_sekunden("00:00") == 0
            assert zeit_in_sekunden("10:00:00") == 36000
            """,
            """
            def zeit_in_sekunden(text):
                summe = 0
                for teil in text.split(":"):
                    summe = summe * 60 + int(teil)
                return summe
            """),
        _py("py-de-bereiche", "de", "bereiche",
            "Programmiere in Python `bereiche(zahlen)`. Eingabe ist eine aufsteigend sortierte Liste verschiedener "
            "ganzer Zahlen, Ausgabe ein String wie \"1-3,5,7-9\": aufeinanderfolgende Zahlen (ab zwei Stück) werden "
            "zu einem Bereich mit Bindestrich, die Teile mit Komma ohne Leerzeichen getrennt.",
            """
            assert bereiche([1, 2, 3, 5, 7, 8, 9]) == "1-3,5,7-9"
            assert bereiche([4]) == "4"
            assert bereiche([]) == ""
            assert bereiche([1, 2]) == "1-2"
            assert bereiche([10, 12, 14]) == "10,12,14"
            """,
            """
            def bereiche(zahlen):
                teile, i = [], 0
                while i < len(zahlen):
                    j = i
                    while j + 1 < len(zahlen) and zahlen[j + 1] == zahlen[j] + 1:
                        j += 1
                    teile.append(str(zahlen[i]) if i == j else f"{zahlen[i]}-{zahlen[j]}")
                    i = j + 1
                return ",".join(teile)
            """),
        _py("py-de-hex", "de", "hex_zu_rgb",
            "Kannst du in Python `hex_zu_rgb(farbe)` umsetzen? Aus einer Farbe wie \"#ff8800\" (das # darf auch "
            "fehlen) soll das Tupel (255, 136, 0) werden.",
            """
            assert tuple(hex_zu_rgb("#ff8800")) == (255, 136, 0)
            assert tuple(hex_zu_rgb("000000")) == (0, 0, 0)
            assert tuple(hex_zu_rgb("#0A0b0C")) == (10, 11, 12)
            """,
            """
            def hex_zu_rgb(farbe):
                f = farbe.lstrip("#")
                return tuple(int(f[i:i + 2], 16) for i in (0, 2, 4))
            """),
        _py("py-de-pascal", "de", "pascal_zeile",
            "Python-Aufgabe: `pascal_zeile(n)` soll die n-te Zeile des Pascalschen Dreiecks als Liste zurückgeben, "
            "gezählt ab n = 0.",
            """
            assert pascal_zeile(0) == [1]
            assert pascal_zeile(1) == [1, 1]
            assert pascal_zeile(4) == [1, 4, 6, 4, 1]
            assert pascal_zeile(6) == [1, 6, 15, 20, 15, 6, 1]
            """,
            """
            def pascal_zeile(n):
                zeile = [1]
                for _ in range(n):
                    zeile = [1] + [a + b for a, b in zip(zeile, zeile[1:])] + [1]
                return zeile
            """),
        _py("py-de-fehlend", "de", "kleinste_fehlende",
            "Schreibe `kleinste_fehlende(zahlen)` in Python. Zurückgegeben werden soll die kleinste positive ganze "
            "Zahl, die nicht in der Liste vorkommt (die Liste kann auch negative Zahlen und Nullen enthalten).",
            """
            assert kleinste_fehlende([3, 4, -1, 1]) == 2
            assert kleinste_fehlende([1, 2, 0]) == 3
            assert kleinste_fehlende([7, 8, 9]) == 1
            assert kleinste_fehlende([]) == 1
            """,
            """
            def kleinste_fehlende(zahlen):
                vorhanden = set(zahlen)
                n = 1
                while n in vorhanden:
                    n += 1
                return n
            """),
        _py("py-de-diagonale", "de", "diagonalsumme",
            "Ich habe in Python eine quadratische Matrix als Liste von Listen. Schreib `diagonalsumme(matrix)`, "
            "die alle Werte auf beiden Diagonalen addiert; das Mittelfeld bei ungerader Größe nur einmal.",
            """
            assert diagonalsumme([[1, 2, 3], [4, 5, 6], [7, 8, 9]]) == 25
            assert diagonalsumme([[1, 2], [3, 4]]) == 10
            assert diagonalsumme([[5]]) == 5
            """,
            """
            def diagonalsumme(matrix):
                n = len(matrix)
                felder = {(i, i) for i in range(n)} | {(i, n - 1 - i) for i in range(n)}
                return sum(matrix[i][j] for i, j in felder)
            """),
        _py("py-de-haeufig", "de", "haeufigstes_zeichen",
            "Python: Definiere `haeufigstes_zeichen(text)`. Leerzeichen zählen nicht mit; bei Gleichstand gewinnt das "
            "Zeichen, das zuerst im Text steht; gibt es kein Zeichen, ist das Ergebnis None.",
            """
            assert haeufigstes_zeichen("banane") == "a"
            assert haeufigstes_zeichen("xx yy z") == "x"
            assert haeufigstes_zeichen("   ") is None
            assert haeufigstes_zeichen("Hallo Welt") == "l"
            """,
            """
            def haeufigstes_zeichen(text):
                zaehler = {}
                for c in text:
                    if c != " ":
                        zaehler[c] = zaehler.get(c, 0) + 1
                if not zaehler:
                    return None
                return max(zaehler, key=zaehler.get)
            """),
        _py("py-de-inversionen", "de", "inversionen",
            "Wie viele Paare stehen in einer Liste \"falsch herum\"? Schreibe dafür `inversionen(liste)` in Python: "
            "gezählt werden Indexpaare i < j mit liste[i] > liste[j].",
            """
            assert inversionen([2, 4, 1, 3, 5]) == 3
            assert inversionen([5, 4, 3, 2, 1]) == 10
            assert inversionen([1, 2, 3]) == 0
            assert inversionen([]) == 0
            """,
            """
            def inversionen(liste):
                return sum(liste[i] > liste[j] for i in range(len(liste)) for j in range(i + 1, len(liste)))
            """),
        _py("py-de-noten", "de", "durchschnittsnoten",
            "Für meine Schulverwaltung brauche ich in Python `durchschnittsnoten(noten)`: Eingabe ist ein dict "
            "Name -> Liste von Noten, Ergebnis ein dict Name -> Durchschnitt, auf zwei Nachkommastellen gerundet.",
            """
            assert durchschnittsnoten({"Ada": [1, 2, 2], "Ben": [3]}) == {"Ada": 1.67, "Ben": 3.0}
            assert durchschnittsnoten({}) == {}
            """,
            """
            def durchschnittsnoten(noten):
                return {name: round(sum(n) / len(n), 2) for name, n in noten.items()}
            """),
        _py("py-de-isogramm", "de", "ist_isogramm",
            "Ein Isogramm ist ein Wort, in dem kein Buchstabe doppelt vorkommt (Groß-/Kleinschreibung egal). "
            "Schreib in Python `ist_isogramm(wort)`, das True oder False liefert.",
            """
            assert ist_isogramm("Lampe") is True
            assert ist_isogramm("Otto") is False
            assert ist_isogramm("") is True
            assert ist_isogramm("Haus") is True
            assert ist_isogramm("Anna") is False
            """,
            """
            def ist_isogramm(wort):
                w = wort.lower()
                return len(set(w)) == len(w)
            """),
        _py("py-de-reissverschluss", "de", "reissverschluss",
            "Implementiere in Python `reissverschluss(a, b)`: Die Elemente zweier Listen werden abwechselnd "
            "zusammengefügt (erst aus a), übrig gebliebene Elemente der längeren Liste kommen ans Ende.",
            """
            assert reissverschluss([1, 2, 3], ["a"]) == [1, "a", 2, 3]
            assert reissverschluss([], [1, 2]) == [1, 2]
            assert reissverschluss([1, 3], [2, 4]) == [1, 2, 3, 4]
            """,
            """
            def reissverschluss(a, b):
                out = []
                for i in range(max(len(a), len(b))):
                    out += a[i:i + 1] + b[i:i + 1]
                return out
            """),
        _py("py-de-treppen", "de", "treppen",
            "Man kann eine Treppe mit n Stufen in Schritten von einer oder zwei Stufen hochgehen. Schreibe eine "
            "Python-Funktion `treppen(n)`, die die Anzahl der verschiedenen Schrittfolgen berechnet (treppen(0) "
            "ist 1).",
            """
            assert treppen(0) == 1
            assert treppen(1) == 1
            assert treppen(2) == 2
            assert treppen(5) == 8
            assert treppen(10) == 89
            """,
            """
            def treppen(n):
                a, b = 1, 1
                for _ in range(n):
                    a, b = b, a + b
                return a
            """),
    ]
    en = [
        _py("py-en-merge", "en", "merge_intervals",
            "Write a Python function `merge_intervals(intervals)` that takes a list of [start, end] pairs and returns "
            "the merged, sorted list; intervals that overlap or touch are combined.",
            """
            def norm(r):
                return [list(x) for x in r]
            assert norm(merge_intervals([[1, 3], [2, 6], [8, 10], [15, 18]])) == [[1, 6], [8, 10], [15, 18]]
            assert norm(merge_intervals([[1, 4], [4, 5]])) == [[1, 5]]
            assert norm(merge_intervals([])) == []
            assert norm(merge_intervals([[5, 6], [1, 2]])) == [[1, 2], [5, 6]]
            """,
            """
            def merge_intervals(intervals):
                out = []
                for a, b in sorted(intervals):
                    if out and a <= out[-1][1]:
                        out[-1][1] = max(out[-1][1], b)
                    else:
                        out.append([a, b])
                return out
            """),
        _py("py-en-islands", "en", "count_islands",
            "In Python, implement `count_islands(grid)`. The grid is a list of equally long strings of '0' and '1'; "
            "an island is a group of '1' cells connected horizontally or vertically. Return the number of islands.",
            """
            assert count_islands(["11000", "11000", "00100", "00011"]) == 3
            assert count_islands(["111", "010", "111"]) == 1
            assert count_islands([]) == 0
            assert count_islands(["101", "010", "101"]) == 5
            """,
            """
            def count_islands(grid):
                seen, count = set(), 0
                for r in range(len(grid)):
                    for c in range(len(grid[r])):
                        if grid[r][c] == "1" and (r, c) not in seen:
                            count += 1
                            stack = [(r, c)]
                            while stack:
                                y, x = stack.pop()
                                if (y, x) in seen or not (0 <= y < len(grid) and 0 <= x < len(grid[y])):
                                    continue
                                if grid[y][x] != "1":
                                    continue
                                seen.add((y, x))
                                stack += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
                return count
            """),
        _py("py-en-ipv4", "en", "is_valid_ipv4",
            "I need `is_valid_ipv4(address)` in Python. It returns True only for four dot-separated numbers from 0 to "
            "255 without leading zeros (a single 0 is fine), otherwise False.",
            """
            assert is_valid_ipv4("192.168.0.1") is True
            assert is_valid_ipv4("255.255.255.255") is True
            assert is_valid_ipv4("256.1.1.1") is False
            assert is_valid_ipv4("1.2.3") is False
            assert is_valid_ipv4("01.2.3.4") is False
            assert is_valid_ipv4("a.b.c.d") is False
            assert is_valid_ipv4("") is False
            """,
            """
            def is_valid_ipv4(address):
                parts = address.split(".")
                if len(parts) != 4:
                    return False
                return all(p.isdigit() and str(int(p)) == p and int(p) <= 255 for p in parts)
            """),
        _py("py-en-camel", "en", "snake_to_camel",
            "Please write `snake_to_camel(name)` in Python, turning names like \"user_id_list\" into \"userIdList\".",
            """
            assert snake_to_camel("user_id_list") == "userIdList"
            assert snake_to_camel("hello") == "hello"
            assert snake_to_camel("a_b_c") == "aBC"
            assert snake_to_camel("") == ""
            """,
            """
            def snake_to_camel(name):
                head, *rest = name.split("_")
                return head + "".join(w[:1].upper() + w[1:] for w in rest)
            """),
        _py("py-en-spiral", "en", "spiral_order",
            "Implement `spiral_order(matrix)` in Python: return all elements of a rectangular matrix in clockwise "
            "spiral order, starting at the top left.",
            """
            assert spiral_order([[1, 2, 3], [4, 5, 6], [7, 8, 9]]) == [1, 2, 3, 6, 9, 8, 7, 4, 5]
            assert spiral_order([[1, 2], [3, 4]]) == [1, 2, 4, 3]
            assert spiral_order([[1, 2, 3]]) == [1, 2, 3]
            assert spiral_order([[1], [2], [3]]) == [1, 2, 3]
            assert spiral_order([]) == []
            """,
            """
            def spiral_order(matrix):
                m = [list(r) for r in matrix]
                out = []
                while m:
                    out += m.pop(0)
                    m = [list(r) for r in zip(*m)][::-1]
                return out
            """),
        _py("py-en-running", "en", "running_total",
            "Write `running_total(values)`: a Python function returning a list where entry i is the sum of the first "
            "i+1 values.",
            """
            assert running_total([3, 1, 4]) == [3, 4, 8]
            assert running_total([]) == []
            assert running_total([-1, 1]) == [-1, 0]
            """,
            """
            from itertools import accumulate

            def running_total(values):
                return list(accumulate(values))
            """),
        _py("py-en-luhn", "en", "luhn_valid",
            "Python task: `luhn_valid(number)` should check a card number string (spaces allowed) with the Luhn "
            "checksum and return True or False.",
            """
            assert luhn_valid("79927398713") is True
            assert luhn_valid("79927398710") is False
            assert luhn_valid("4539 1488 0343 6467") is True
            assert luhn_valid("8273 1232 7352 0569") is False
            """,
            """
            def luhn_valid(number):
                digits = [int(c) for c in number if c.isdigit()]
                total = 0
                for i, d in enumerate(reversed(digits)):
                    if i % 2:
                        d *= 2
                        if d > 9:
                            d -= 9
                    total += d
                return total % 10 == 0
            """),
        _py("py-en-template", "en", "fill_template",
            "Can you code `fill_template(template, values)` in Python? Every {key} in the string is replaced by "
            "str(values[key]); placeholders without a matching key stay as they are.",
            """
            assert fill_template("Hi {name}, you are {age}", {"name": "Kim", "age": 30}) == "Hi Kim, you are 30"
            assert fill_template("{a}{b}", {"a": 1}) == "1{b}"
            assert fill_template("no fields", {}) == "no fields"
            """,
            """
            import re

            def fill_template(template, values):
                return re.sub(r"\\{(\\w+)\\}",
                              lambda m: str(values[m.group(1)]) if m.group(1) in values else m.group(0),
                              template)
            """),
        _py("py-en-top", "en", "top_words",
            "Write `top_words(text, k)` in Python: split the text into words of letters, lowercase them and return the "
            "k most frequent words as a list; words with equal counts are ordered alphabetically.",
            """
            assert top_words("the cat and the dog and the bird", 2) == ["the", "and"]
            assert top_words("b a b a c", 2) == ["a", "b"]
            assert top_words("Hi hi HI", 1) == ["hi"]
            """,
            """
            import re
            from collections import Counter

            def top_words(text, k):
                counts = Counter(re.findall(r"[a-z]+", text.lower()))
                return [w for w, _ in sorted(counts.items(), key=lambda x: (-x[1], x[0]))[:k]]
            """),
        _py("py-en-rotate", "en", "rotate_90",
            "I want to turn a 2D grid a quarter turn clockwise. Please give me a Python function `rotate_90(matrix)` "
            "that returns the new list of lists.",
            """
            def norm(r):
                return [list(x) for x in r]
            assert norm(rotate_90([[1, 2], [3, 4]])) == [[3, 1], [4, 2]]
            assert norm(rotate_90([[1, 2, 3], [4, 5, 6], [7, 8, 9]])) == [[7, 4, 1], [8, 5, 2], [9, 6, 3]]
            assert norm(rotate_90([[1, 2, 3]])) == [[1], [2], [3]]
            """,
            """
            def rotate_90(matrix):
                return [list(r) for r in zip(*matrix[::-1])]
            """),
        _py("py-en-vote", "en", "vote_winner",
            "Python: `vote_winner(votes)` gets a list of names and returns the name with the most votes, or None if "
            "the list is empty or there is a tie for first place.",
            """
            assert vote_winner(["a", "b", "a"]) == "a"
            assert vote_winner(["a", "b"]) is None
            assert vote_winner([]) is None
            assert vote_winner(["x"]) == "x"
            """,
            """
            from collections import Counter

            def vote_winner(votes):
                top = Counter(votes).most_common(2)
                if not top or (len(top) > 1 and top[0][1] == top[1][1]):
                    return None
                return top[0][0]
            """),
        _py("py-en-query", "en", "parse_query",
            "Without using any web libraries, write a Python function `parse_query(query)` that turns a string "
            'like "a=1&b=two" into a dict of strings; a key without \'=\' gets an empty string, and an empty input '
            "gives an empty dict.",
            """
            assert parse_query("a=1&b=two") == {"a": "1", "b": "two"}
            assert parse_query("") == {}
            assert parse_query("flag&x=") == {"flag": "", "x": ""}
            """,
            """
            def parse_query(query):
                result = {}
                for part in query.split("&"):
                    if part:
                        key, _, value = part.partition("=")
                        result[key] = value
                return result
            """),
        _py("py-en-consecutive", "en", "longest_consecutive",
            "Implement `longest_consecutive(numbers)` in Python: the length of the longest run of consecutive "
            "integers that can be formed from the list, regardless of their order.",
            """
            assert longest_consecutive([100, 4, 200, 1, 3, 2]) == 4
            assert longest_consecutive([]) == 0
            assert longest_consecutive([1, 2, 0, 1]) == 3
            assert longest_consecutive([9, 1, 4, 7, 3, -1, 0, 5, 8, -2, 6]) == 7
            """,
            """
            def longest_consecutive(numbers):
                seen, best = set(numbers), 0
                for x in seen:
                    if x - 1 not in seen:
                        y = x
                        while y in seen:
                            y += 1
                        best = max(best, y - x)
                return best
            """),
        _py("py-en-ledger", "en", "apply_transactions",
            "In Python, write `apply_transactions(balance, transactions)`. Each transaction is a tuple "
            '("deposit" or "withdraw", amount). Withdrawals larger than the current balance are skipped. Return '
            "the final balance.",
            """
            assert apply_transactions(100, [("deposit", 50), ("withdraw", 200), ("withdraw", 30)]) == 120
            assert apply_transactions(0, []) == 0
            assert apply_transactions(10, [("withdraw", 10)]) == 0
            """,
            """
            def apply_transactions(balance, transactions):
                for kind, amount in transactions:
                    if kind == "deposit":
                        balance += amount
                    elif amount <= balance:
                        balance -= amount
                return balance
            """),
    ]
    return _mischen(de, en)


def _mischen(de: List[Task], en: List[Task]) -> List[Task]:
    """Abwechselnd deutsch/englisch, damit --limit beide Sprachen trifft."""
    out: List[Task] = []
    for i in range(max(len(de), len(en))):
        out += de[i:i + 1] + en[i:i + 1]
    return out


# ============================================================================ Aufgaben: Bash
def _zeilen(text: str) -> List[str]:
    return [z.strip() for z in text.split("\n") if z.strip()]


def _zahlen(text: str) -> List[int]:
    return [int(x) for x in re.findall(r"(?<![\w.])-?\d+(?![\w.])", text)]


def _pfadnorm(p: str) -> str:
    p = p.strip().rstrip("/")
    while p.startswith("./"):
        p = p[2:]
    return p


def _text(r: LaufErgebnis, pfad: str) -> Optional[str]:
    d = r.dateien.get(pfad)
    return None if d is None else d.decode("utf-8", errors="replace")


def _erwarte_zahl(n: int) -> Callable[[LaufErgebnis], Optional[str]]:
    return lambda r: None if _zahlen(r.stdout) == [n] else f"Ausgabe {r.stdout.strip()[:80]!r}, erwartet {n}"


def _erwarte_zeilen(soll: List[str], menge: bool = False, pfade: bool = False
                    ) -> Callable[[LaufErgebnis], Optional[str]]:
    def pruefe(r):
        ist = _zeilen(r.stdout)
        if pfade:
            ist = [_pfadnorm(z) for z in ist]
        ok = sorted(ist) == sorted(soll) if menge else ist == soll
        return None if ok else f"Ausgabe {ist[:6]!r}, erwartet {soll!r}"
    return pruefe


def _erwarte_dateien(soll: Dict[str, Optional[str]], nur: Optional[str] = None
                     ) -> Callable[[LaufErgebnis], Optional[str]]:
    """soll: Pfad -> Inhalt (None = darf nicht existieren). nur="": alle Dateien müssen in soll stehen."""
    def pruefe(r):
        for pfad, inhalt in soll.items():
            ist = _text(r, pfad)
            if inhalt is None and ist is not None:
                return f"{pfad} sollte nicht mehr existieren"
            if inhalt is not None and ist is None:
                return f"{pfad} fehlt"
            if inhalt is not None and ist != inhalt:
                return f"{pfad}: Inhalt {ist[:60]!r}, erwartet {inhalt[:60]!r}"
        if nur is not None:
            extra = sorted(p for p in r.dateien if p.startswith(nur) and soll.get(p) is None)
            if extra:
                return f"unerwartete Dateien: {extra[:4]}"
        return None
    return pruefe


def _tar_bytes(dateien: Dict[str, str]) -> bytes:
    puffer = io.BytesIO()
    with tarfile.open(fileobj=puffer, mode="w:gz") as t:
        for name, inhalt in dateien.items():
            daten = inhalt.encode()
            info = tarfile.TarInfo(name)
            info.size = len(daten)
            info.mtime = 1_700_000_000
            t.addfile(info, io.BytesIO(daten))
    return puffer.getvalue()


@dataclass(frozen=True)
class BashSpec:
    faelle: Tuple[Tuple[Dict[str, Any], Callable[[LaufErgebnis], Optional[str]]], ...]


def _bash(tid: str, lang: str, prompt: str, ref: str, *faelle) -> Task:
    text = ("So geht es:\n\n" if lang == "de" else "Like this:\n\n") + "```bash\n" + ref.strip() + "\n```"
    return Task(tid, "bash", lang, prompt, BashSpec(tuple(faelle)), text)


def _fall_reihenfolge(dateien: Dict[str, int], n: int) -> Tuple[Dict[str, Any], Callable]:
    """Die n größten Dateien unter daten/, größte zuerst, sonst keine."""
    vorgabe = {f"daten/{name}": "x" * groesse for name, groesse in dateien.items()}
    soll = sorted(dateien, key=dateien.get, reverse=True)[:n]

    def pruefe(r):
        stellen = []
        for name in dateien:
            m = re.search(r"(?<![\w.-])" + re.escape(name) + r"(?![\w.-])", r.stdout)
            if m:
                stellen.append((m.start(), name))
        ist = [name for _, name in sorted(stellen)]
        return None if ist == soll else f"genannt {ist}, erwartet {soll}"
    return vorgabe, pruefe


def _fall_tar_packen(ordner: Dict[str, str]) -> Tuple[Dict[str, Any], Callable]:
    vorgabe = {f"fotos/{k}": v for k, v in ordner.items()}

    def pruefe(r):
        roh = r.dateien.get("fotos.tar.gz")
        if roh is None:
            return "fotos.tar.gz fehlt"
        try:
            with tarfile.open(fileobj=io.BytesIO(roh), mode="r:gz") as t:
                inhalt = {_pfadnorm(m.name): t.extractfile(m).read().decode("utf-8", "replace")
                          for m in t.getmembers() if m.isfile()}
        except (tarfile.TarError, OSError, EOFError):
            return "fotos.tar.gz ist kein gültiges gzip-tar"
        for k, v in ordner.items():
            if inhalt.get(f"fotos/{k}", inhalt.get(k)) != v:
                return f"fotos/{k} fehlt im Archiv"
            if _text(r, f"fotos/{k}") != v:
                return f"Original fotos/{k} verändert"
        return None
    return vorgabe, pruefe


def _fall_modus(dateien: Dict[str, str], ziel: str) -> Tuple[Dict[str, Any], Callable]:
    def pruefe(r):
        if not r.modi.get(ziel, 0) & 0o100:
            return f"{ziel} ist nicht ausführbar"
        for k in dateien:
            if k != ziel and r.modi.get(k, 0) & 0o111:
                return f"{k} wurde auch ausführbar"
        return None
    return dict(dateien), pruefe


def _fall_ordner(vorgabe: Dict[str, Any], ordner: Sequence[str], behalten: Dict[str, str]):
    def pruefe(r):
        fehlt = [o for o in ordner if o not in r.ordner]
        if fehlt:
            return f"Ordner fehlen: {fehlt}"
        return _erwarte_dateien(behalten)(r)
    return vorgabe, pruefe


def _bash_aufgaben() -> List[Task]:
    d = _erwarte_dateien
    de = [
        _bash("sh-de-zaehlen", "de",
              "Im aktuellen Ordner liegt `tiere.txt`. Wie viele Zeilen darin enthalten das Wort Igel? Gib mir einen "
              "Befehl, der nur die Zahl ausgibt.", "grep -c Igel tiere.txt",
              ({"tiere.txt": "Igel\nFuchs\nDachs\nIgel\nReh\nIgel im Garten\n"}, _erwarte_zahl(3)),
              ({"tiere.txt": "Reh\nIgel\n"}, _erwarte_zahl(1))),
        _bash("sh-de-struktur", "de",
              "Ich brauche mit einem Terminalbefehl die Ordner `projekt/quellen`, `projekt/bilder` und `projekt/doku`. "
              "Falls `projekt` schon da ist, darf nichts darin verloren gehen.",
              "mkdir -p projekt/{quellen,bilder,doku}",
              _fall_ordner({}, ["projekt/quellen", "projekt/bilder", "projekt/doku"], {}),
              _fall_ordner({"projekt/notiz.txt": "behalten\n"},
                           ["projekt/quellen", "projekt/bilder", "projekt/doku"],
                           {"projekt/notiz.txt": "behalten\n"})),
        _bash("sh-de-jpeg", "de",
              "Alle Dateien im aktuellen Verzeichnis, die auf `.jpeg` enden, sollen stattdessen auf `.jpg` enden. Wie "
              "mache ich das in Bash?",
              'for f in *.jpeg; do\n  mv -- "$f" "${f%.jpeg}.jpg"\ndone',
              ({"urlaub.jpeg": "A", "strand.jpeg": "B", "text.txt": "C"},
               d({"urlaub.jpg": "A", "strand.jpg": "B", "text.txt": "C"}, nur="")),
              ({"a1.jpeg": "1", "b2.jpeg": "2", "c.jpeg": "3", "x.png": "p"},
               d({"a1.jpg": "1", "b2.jpg": "2", "c.jpg": "3", "x.png": "p"}, nur=""))),
        _bash("sh-de-leer", "de",
              "Mit welchem Befehl räume ich `ablage` auf, sodass dort (auch in Unterordnern) alle Dateien ohne "
              "Inhalt gelöscht werden, sonst nichts?",
              "find ablage -type f -empty -delete",
              ({"ablage/a.txt": "", "ablage/b.txt": "x", "ablage/alt/c.log": "", "ablage/alt/d.log": "inhalt",
                "leer.txt": ""},
               d({"ablage/b.txt": "x", "ablage/alt/d.log": "inhalt", "leer.txt": ""}, nur="")),
              ({"ablage/x/y/z.dat": "", "ablage/x/y/w.dat": "1", "ablage/nichts": ""},
               d({"ablage/x/y/w.dat": "1"}, nur=""))),
        _bash("sh-de-groesste", "de",
              "Welcher Befehl zeigt mir die drei größten Dateien im Ordner `daten`, die größte zuerst?",
              "ls -S daten | head -n 3",
              _fall_reihenfolge({"a.bin": 5000, "b.txt": 100, "c.log": 20000, "d.md": 900, "e.csv": 10}, 3),
              _fall_reihenfolge({"q.iso": 40, "r.zip": 3000, "s.pdf": 7000, "t.doc": 1200, "u.ini": 3}, 3)),
        _bash("sh-de-summe", "de",
              "`kasse.csv` hat eine Kopfzeile und zwei durch Semikolon getrennte Spalten (Artikel;Preis). Mit "
              "welchem Befehl addiere ich alle Preise und gebe nur die Summe aus?",
              "awk -F';' 'NR > 1 { s += $2 } END { print s }' kasse.csv",
              ({"kasse.csv": "Artikel;Preis\nBrot;3\nMilch;2\nKäse;7\n"}, _erwarte_zahl(12)),
              ({"kasse.csv": "Artikel;Preis\nTee;4\nReis;11\nNuss;20\n"}, _erwarte_zahl(35))),
        _bash("sh-de-eindeutig", "de",
              "Welcher Befehl schreibt die Namen aus `namen.txt` alphabetisch und ohne Doppelte in eine neue "
              "Datei `namen_sortiert.txt`, ohne `namen.txt` zu verändern?",
              "sort -u namen.txt > namen_sortiert.txt",
              ({"namen.txt": "Mia\nTom\nAda\nMia\nBen\n"},
               d({"namen_sortiert.txt": "Ada\nBen\nMia\nTom\n", "namen.txt": "Mia\nTom\nAda\nMia\nBen\n"})),
              ({"namen.txt": "Zoe\nLia\nZoe\nLia\nKai\n"}, d({"namen_sortiert.txt": "Kai\nLia\nZoe\n"}))),
        _bash("sh-de-packen", "de",
              "Den Ordner `fotos` möchte ich komprimiert als `fotos.tar.gz` sichern. Welcher Befehl?",
              "tar -czf fotos.tar.gz fotos",
              _fall_tar_packen({"a.jpg": "A1", "b.jpg": "B1"}),
              _fall_tar_packen({"x.png": "X", "sub/y.png": "Y"})),
        _bash("sh-de-ausfuehrbar", "de",
              "Mit welchem Befehl mache ich `start.sh` für den Besitzer ausführbar, ohne die anderen Dateien zu "
              "ändern?",
              "chmod u+x start.sh",
              _fall_modus({"start.sh": "echo hi\n"}, "start.sh"),
              _fall_modus({"start.sh": "echo 1\n", "liesmich.txt": "x\n"}, "start.sh")),
        _bash("sh-de-ersetzen", "de",
              "Gib mir einen Befehl, der in `konfig.ini` überall `localhost` durch `127.0.0.1` ersetzt, direkt "
              "in der Datei.",
              "sed -i 's/localhost/127.0.0.1/g' konfig.ini",
              ({"konfig.ini": "host=localhost\nport=80\nbackup=localhost\n"},
               d({"konfig.ini": "host=127.0.0.1\nport=80\nbackup=127.0.0.1\n"})),
              ({"konfig.ini": "[db]\nserver = localhost:5432\n"}, d({"konfig.ini": "[db]\nserver = 127.0.0.1:5432\n"}))),
        _bash("sh-de-sammeln", "de",
              "Kopiere per Shell sämtliche `.png`-Dateien aus `bilder` und dessen Unterordnern flach in einen "
              "neuen Ordner `sammlung`.",
              "mkdir -p sammlung\nfind bilder -type f -name '*.png' -exec cp {} sammlung/ \\;",
              ({"bilder/a.png": "1", "bilder/sub/b.png": "2", "bilder/c.jpg": "3"},
               d({"sammlung/a.png": "1", "sammlung/b.png": "2", "bilder/a.png": "1", "bilder/sub/b.png": "2"},
                 nur="sammlung/")),
              ({"bilder/x/y/n.png": "9", "bilder/m.png": "8", "bilder/o.gif": "7"},
               d({"sammlung/n.png": "9", "sammlung/m.png": "8", "bilder/m.png": "8"}, nur="sammlung/"))),
        _bash("sh-de-log", "de",
              "Welcher Befehl zeigt aus `server.log` alle Zeilen mit FEHLER, lässt aber die weg, in denen auch "
              "Testlauf steht?",
              "grep FEHLER server.log | grep -v Testlauf",
              ({"server.log": "INFO Start\nFEHLER Datenbank weg\nFEHLER Testlauf 1\nWARNUNG x\nFEHLER Platte voll\n"},
               _erwarte_zeilen(["FEHLER Datenbank weg", "FEHLER Platte voll"])),
              ({"server.log": "FEHLER Testlauf A\nFEHLER Netz\nINFO ok\n"}, _erwarte_zeilen(["FEHLER Netz"]))),
        _bash("sh-de-pyzaehlen", "de",
              "Mit welchem Befehl zähle ich die Python-Dateien (`*.py`) im Ordner `code` inklusive aller "
              "Unterordner? Ausgegeben werden soll nur die Zahl.", "find code -type f -name '*.py' | wc -l",
              ({"code/a.py": "", "code/lib/b.py": "", "code/lib/tief/c.py": "", "code/readme.md": "", "d.py": ""},
               _erwarte_zahl(3)),
              ({"code/x/main.py": "", "code/x/main.pyc": ""}, _erwarte_zahl(1))),
        _bash("sh-de-skript", "de",
              "Schreibe ein kurzes Bash-Skript, das für jede `.txt`-Datei im aktuellen Ordner eine Zeile der Form "
              "`dateiname.txt: N` ausgibt, wobei N die Zahl ihrer Zeilen ist.",
              'for f in *.txt; do\n  echo "$f: $(wc -l < "$f")"\ndone',
              ({"a.txt": "1\n2\n", "bb.txt": "x\n", "c.md": "y\n"}, _erwarte_zeilen(["a.txt: 2", "bb.txt: 1"], True)),
              ({"neu.txt": "a\nb\nc\n", "alt.txt": "z\n"}, _erwarte_zeilen(["neu.txt: 3", "alt.txt: 1"], True))),
    ]
    en = [
        _bash("sh-en-tail", "en",
              "Which command prints just the last three lines of `diary.txt`?", "tail -n 3 diary.txt",
              ({"diary.txt": "Mon\nTue\nWed\nThu\nFri\n"}, _erwarte_zeilen(["Wed", "Thu", "Fri"])),
              ({"diary.txt": "one\ntwo\nthree\nfour\n"}, _erwarte_zeilen(["two", "three", "four"]))),
        _bash("sh-en-upper", "en",
              "Using the shell, take the text in `shout.txt`, turn every letter into upper case and write the "
              "result to `LOUD.txt`.",
              "tr '[:lower:]' '[:upper:]' < shout.txt > LOUD.txt",
              ({"shout.txt": "hello world\nbye\n"}, d({"LOUD.txt": "HELLO WORLD\nBYE\n"})),
              ({"shout.txt": "abc 123\nxyz\n"}, d({"LOUD.txt": "ABC 123\nXYZ\n"}))),
        _bash("sh-en-todo", "en",
              "Under the `src` folder some files contain the word TODO. Which command prints only the paths of "
              "those files?",
              "grep -rl TODO src",
              ({"src/a.py": "# TODO fix\n", "src/b.py": "ok\n", "src/util/c.py": "x = 1  # TODO\n", "notes.txt": "TODO"},
               _erwarte_zeilen(["src/a.py", "src/util/c.py"], True, True)),
              ({"src/main.js": "// TODO\n", "src/lib/x.js": "done\n", "src/lib/y.js": "TODO: test\n"},
               _erwarte_zeilen(["src/main.js", "src/lib/y.js"], True, True))),
        _bash("sh-en-logs", "en",
              "In bash, create a folder named `logs` and move every `.log` file from the current directory into "
              "it.",
              "mkdir -p logs\nmv -- *.log logs/",
              ({"a.log": "1", "b.log": "2", "c.txt": "3"},
               d({"logs/a.log": "1", "logs/b.log": "2", "c.txt": "3"}, nur="")),
              ({"web.log": "w", "db.log": "d", "todo.md": "t"},
               d({"logs/web.log": "w", "logs/db.log": "d", "todo.md": "t"}, nur=""))),
        _bash("sh-en-column", "en",
              "`people.csv` is comma separated with a header line. Which shell command prints the values of the "
              "second column, without the header?", "tail -n +2 people.csv | cut -d, -f2",
              ({"people.csv": "name,city\nLea,Bonn\nTim,Kiel\n"}, _erwarte_zeilen(["Bonn", "Kiel"])),
              ({"people.csv": "name,city,age\nOla,Ulm,30\nJan,Jena,41\nPia,Hof,25\n"},
               _erwarte_zeilen(["Ulm", "Jena", "Hof"]))),
        _bash("sh-en-seq", "en",
              "With a shell command, generate a file `numbers.txt` that holds the integers 1 through 50, one per "
              "line.",
              "seq 1 50 > numbers.txt",
              ({}, d({"numbers.txt": "".join(f"{i}\n" for i in range(1, 51))}))),
        _bash("sh-en-words", "en",
              "`words.txt` has one word per line, with repeats. Which command prints how many different words "
              "there are, as a plain number?", "sort -u words.txt | wc -l",
              ({"words.txt": "red\nblue\nred\ngreen\nblue\n"}, _erwarte_zahl(3)),
              ({"words.txt": "a\nb\nc\nd\na\n"}, _erwarte_zahl(4))),
        _bash("sh-en-tmp", "en",
              "Give me a command that removes every file whose name ends in `.tmp`, anywhere below the current "
              "directory, and nothing else.", "find . -type f -name '*.tmp' -delete",
              ({"a.tmp": "", "b.txt": "1", "sub/c.tmp": "x", "sub/d.tmp.bak": "y", "sub/deep/e.tmp": "z"},
               d({"b.txt": "1", "sub/d.tmp.bak": "y"}, nur="")),
              ({"k.tmp": "", "tmp.txt": "2", "x/y.tmp": "3"}, d({"tmp.txt": "2"}, nur=""))),
        _bash("sh-en-extract", "en",
              "Which command unpacks the archive `backup.tar.gz` into a new directory called `restore`?",
              "mkdir -p restore\ntar -xzf backup.tar.gz -C restore",
              ({"backup.tar.gz": _tar_bytes({"docs/a.txt": "A\n", "b.txt": "B\n"})},
               d({"restore/docs/a.txt": "A\n", "restore/b.txt": "B\n"})),
              ({"backup.tar.gz": _tar_bytes({"z/q.md": "Q\n"})}, d({"restore/z/q.md": "Q\n"}))),
        _bash("sh-en-longest", "en",
              "Which shell command prints the longest line of `notes.txt`?",
              "awk '{ if (length($0) > length(m)) m = $0 } END { print m }' notes.txt",
              ({"notes.txt": "short\nthis is the longest line here\nmid line\n"},
               _erwarte_zeilen(["this is the longest line here"])),
              ({"notes.txt": "aaaaaaaaaaaaaaaa\nbb\nccc\n"}, _erwarte_zeilen(["aaaaaaaaaaaaaaaa"]))),
        _bash("sh-en-blank", "en",
              "I need a command that deletes all blank lines from `draft.txt`, editing the file in place.",
              "sed -i '/^$/d' draft.txt",
              ({"draft.txt": "a\n\nb\n\n\nc\n"}, d({"draft.txt": "a\nb\nc\n"})),
              ({"draft.txt": "\nTitle\n\nText here\n\n"}, d({"draft.txt": "Title\nText here\n"}))),
        _bash("sh-en-sum", "en",
              "Write a small bash script that adds up all integers in `values.txt` (one per line) and prints the total.",
              'sum=0\nwhile read -r n; do\n  sum=$((sum + n))\ndone < values.txt\necho "$sum"',
              ({"values.txt": "4\n8\n15\n"}, _erwarte_zahl(27)),
              ({"values.txt": "50\n25\n15\n10\n"}, _erwarte_zahl(100))),
        _bash("sh-en-prefix", "en",
              "In bash, rename all `.txt` files here so that their names start with `2026_`.",
              'for f in *.txt; do\n  mv -- "$f" "2026_$f"\ndone',
              ({"a.txt": "1", "b.txt": "2", "c.md": "3"},
               d({"2026_a.txt": "1", "2026_b.txt": "2", "c.md": "3"}, nur="")),
              ({"plan.txt": "p", "x.sh": "s"}, d({"2026_plan.txt": "p", "x.sh": "s"}, nur=""))),
        _bash("sh-en-dirs", "en",
              "Which command lists the names of the directories that sit directly in the current folder, one per "
              "line, nothing else?",
              "find . -mindepth 1 -maxdepth 1 -type d",
              ({"src/x/f": "", "docs/y": "", "assets": None, "z.txt": ""},
               _erwarte_zeilen(["assets", "docs", "src"], True, True)),
              ({"one": None, "two/three": None, "readme": "r"}, _erwarte_zeilen(["one", "two"], True, True))),
    ]
    return _mischen(de, en)


# ============================================================================ Aufgaben: SVG
def _svg(tid: str, lang: str, prompt: str, pruefe: Callable[[SvgDoc], Optional[str]], inhalt: str,
         viewbox: str = "0 0 100 100") -> Task:
    code = f'<svg xmlns="{SVG_NS}" viewBox="{viewbox}">\n{textwrap.dedent(inhalt).strip()}\n</svg>'
    ref = ("Hier ist die Grafik:\n\n" if lang == "de" else "Here is the graphic:\n\n") + f"```svg\n{code}\n```"
    return Task(tid, "svg", lang, prompt, pruefe, ref)


def _fehlt(bedingung: bool, grund: str) -> Optional[str]:
    return None if bedingung else grund


def _alle(*pruefungen: Optional[str]) -> Optional[str]:
    return next((p for p in pruefungen if p), None)


def _kreise(doc: SvgDoc, *farben: str) -> List[SvgEl]:
    return [e for e in doc.alle("circle", "ellipse") if not farben or doc.gefuellt(e, *farben)]


def _radius(doc: SvgDoc, e: SvgEl) -> float:
    return doc.zahl(e, "r") or max(doc.zahl(e, "rx"), doc.zahl(e, "ry", "y"))


def _rechtecke(doc: SvgDoc, *farben: str) -> List[SvgEl]:
    return [e for e in doc.alle("rect") if not farben or doc.gefuellt(e, *farben)]


def _dreiecke(doc: SvgDoc, *farben: str) -> List[SvgEl]:
    out = []
    for e in doc.alle("polygon", "path", "polyline"):
        pts = svg_punkte(e)
        if pts and len(pts) == 3 and doc.gefuellt(e, *farben):
            out.append(e)
    return out


def _ist_hintergrund(doc: SvgDoc, e: SvgEl) -> bool:
    return doc.zahl(e, "width") * doc.zahl(e, "height", "y") >= 0.9 * doc.viewbox[2] * doc.viewbox[3]


def _p_roter_kreis(doc):
    _, _, w, h = doc.viewbox
    k = _kreise(doc, "rot")
    return _alle(_fehlt(doc.viewbox == (0, 0, 100, 100), "viewBox ist nicht 0 0 100 100"),
                 _fehlt(bool(k), "kein roter Kreis"),
                 _fehlt(any(abs(doc.mitte(e)[0] - w / 2) <= 5 and abs(doc.mitte(e)[1] - h / 2) <= 5 for e in k),
                        "Kreis nicht in der Mitte"))


def _p_streifen(doc):
    st = []
    for fam in ("gruen", "weiss", "orange"):
        r = [e for e in _rechtecke(doc, fam) if doc.zahl(e, "width") > doc.zahl(e, "height", "y")]
        if not r:
            return f"kein waagerechter Streifen in {fam}"
        st.append(min(doc.mitte(e)[1] for e in r))
    return _fehlt(st[0] < st[1] < st[2], "Reihenfolge von oben: grün, weiß, orange")


def _p_quadrat_kreis(doc):
    q = [e for e in _rechtecke(doc, "blau") if abs(doc.zahl(e, "width") - doc.zahl(e, "height", "y")) < 0.5]
    k = _kreise(doc, "gelb")
    if not q:
        return "kein blaues Quadrat"
    if not k:
        return "kein gelber Kreis"
    x, y, s = doc.zahl(q[0], "x"), doc.zahl(q[0], "y", "y"), doc.zahl(q[0], "width")
    cx, cy = doc.mitte(k[0])
    return _alle(_fehlt(x <= cx - q[0].dx <= x + s and y <= cy - q[0].dy <= y + s, "Kreis liegt nicht im Quadrat"),
                 _fehlt(doc.elemente.index(k[0]) > doc.elemente.index(q[0]), "Quadrat verdeckt den Kreis"))


def _p_ampel(doc):
    gehaeuse = [e for e in _rechtecke(doc) if doc.gefuellt(e, "schwarz") or doc.gefuellt(e, "grau")]
    if not gehaeuse:
        return "kein dunkles Gehäuse"
    y = []
    for fam in (("rot",), ("gelb", "gold", "orange"), ("gruen",)):
        k = _kreise(doc, *fam)
        if not k:
            return f"kein {fam[0]}es Licht"
        y.append(doc.mitte(k[0])[1])
    return _fehlt(y[0] < y[1] < y[2], "Reihenfolge oben rot, Mitte gelb, unten grün")


def _p_hallo(doc):
    t = [e for e in doc.alle("text") if "hallo" in e.text.casefold()]
    return _alle(_fehlt(bool(t), "kein Text Hallo"), _fehlt(any(doc.gefuellt(e, "lila") for e in t), "nicht lila"))


def _p_dreieck(doc):
    return _fehlt(bool(_dreiecke(doc, "gruen")), "kein grünes Dreieck")


def _p_punkte(doc):
    k = _kreise(doc, "schwarz")
    if len(k) != 5:
        return f"{len(k)} schwarze Punkte statt 5"
    r = [_radius(doc, e) for e in k]
    ys = [doc.mitte(e)[1] for e in k]
    xs = [doc.mitte(e)[0] for e in k]
    return _alle(_fehlt(max(r) - min(r) < 0.5, "Punkte verschieden groß"),
                 _fehlt(max(ys) - min(ys) < 0.5, "nicht in einer Reihe"),
                 _fehlt(len({round(x, 1) for x in xs}) == 5, "Punkte liegen übereinander"))


def _p_schneemann(doc):
    k = sorted(_kreise(doc, "weiss"), key=lambda e: doc.mitte(e)[1])
    if len(k) < 3:
        return "keine drei weißen Kreise"
    k = sorted(sorted(k, key=lambda e: _radius(doc, e), reverse=True)[:3], key=lambda e: doc.mitte(e)[1])
    r = [_radius(doc, e) for e in k]
    return _alle(_fehlt(r[0] < r[1] < r[2], "unten muss der größte Kreis sein"),
                 _fehlt(all(doc.umriss(e, "schwarz") for e in k), "schwarzer Rand fehlt"))


def _p_zielscheibe(doc):
    k = _kreise(doc)
    if len(k) < 3:
        return "weniger als drei Kreise"
    zentren = {(round(doc.mitte(e)[0]), round(doc.mitte(e)[1])) for e in k}
    if len(zentren) != 1:
        return "kein gemeinsamer Mittelpunkt"
    nach_radius = sorted(k, key=lambda e: _radius(doc, e), reverse=True)
    farben = ["rot" if doc.gefuellt(e, "rot") else "weiss" if doc.gefuellt(e, "weiss") else "?" for e in nach_radius]
    return _alle(_fehlt("?" not in farben and all(a != b for a, b in zip(farben, farben[1:])),
                        f"Farben nicht abwechselnd rot/weiß: {farben}"),
                 _fehlt([e for e in doc.elemente if e in k] == nach_radius, "innere Ringe werden verdeckt"))


def _p_haus(doc):
    wand = _rechtecke(doc, "braun")
    dach = _dreiecke(doc, "rot")
    if not wand:
        return "keine braune Wand"
    if not dach:
        return "kein rotes Dreieck als Dach"
    oben_dach = min(p[1] for p in svg_punkte(dach[0])) + dach[0].dy
    return _fehlt(any(oben_dach < doc.zahl(w, "y", "y") + w.dy for w in wand), "Dach sitzt nicht oben")


def _p_sonne(doc):
    k = _kreise(doc, "gelb", "gold", "orange")
    if not k:
        return "keine gelbe Sonne"
    strahlen = len(doc.alle("line", "polygon", "polyline")) + len(doc.alle("rect"))
    strahlen += sum(len(re.findall(r"[Mm]", e.attrs.get("d", ""))) for e in doc.alle("path"))
    strahlen -= sum(1 for e in doc.alle("rect") if _ist_hintergrund(doc, e))
    return _fehlt(strahlen >= 8, f"nur {strahlen} Strahlen")


def _p_verlauf(doc):
    for r in _rechtecke(doc):
        m = re.match(r"url\(\s*['\"]?#([^)'\"]+)", r.stil.get("fill", ""))
        g = doc.ids.get(m.group(1)) if m else None
        if g is None or not g.tag.endswith("linearGradient"):
            continue
        farben = [doc.farben(_decls(s.get("style", "")).get("stop-color", s.get("stop-color", "black")))
                  for s in g if s.tag.endswith("stop")]
        if len(farben) >= 2 and "blau" in farben[0] and "weiss" in farben[-1]:
            return None
        return "Verlauf geht nicht von Blau nach Weiß"
    return "kein Rechteck mit linearGradient"


def _p_balken(doc):
    r = [e for e in _rechtecke(doc) if not _ist_hintergrund(doc, e)]
    hoehen = {round(doc.zahl(e, "height", "y"), 1) for e in r if doc.zahl(e, "height", "y") > 0}
    return _fehlt(len(r) >= 4 and len(hoehen) >= 4, f"{len(r)} Balken, {len(hoehen)} Höhen")


def _p_oranger_kreis(doc):
    k = _kreise(doc, "orange")
    return _alle(_fehlt(bool(k), "no orange circle"),
                 _fehlt(any(doc.umriss(e, "schwarz") and _px(e.stil.get("stroke-width", "1")) == 4 for e in k),
                        "no black outline of width 4"))


def _p_schach(doc):
    alle = [e for e in _rechtecke(doc) if not _ist_hintergrund(doc, e)]
    s = [e for e in alle if doc.gefuellt(e, "schwarz")]
    if len(s) != 8:
        return f"{len(s)} black squares instead of 8"
    kante = doc.zahl(s[0], "width")
    if kante <= 0 or any(abs(doc.zahl(e, "width") - kante) > 0.5 or abs(doc.zahl(e, "height", "y") - kante) > 0.5
                         for e in s):
        return "squares differ in size"
    x0 = min(doc.mitte(e)[0] for e in alle)
    y0 = min(doc.mitte(e)[1] for e in alle)
    felder = {(round((doc.mitte(e)[0] - x0) / kante), round((doc.mitte(e)[1] - y0) / kante)) for e in s}
    return _fehlt(len(felder) == 8 and len({(i + j) % 2 for i, j in felder}) == 1
                  and all(0 <= i < 4 and 0 <= j < 4 for i, j in felder), "not a checkerboard pattern")


def _p_herz(doc):
    p = [e for e in doc.alle("path") if doc.gefuellt(e, "pink")]
    return _alle(_fehlt(bool(p), "no pink path"),
                 _fehlt(any(re.search(r"[CcQqSsTtAa]", e.attrs.get("d", "")) for e in p), "no curves in the heart"))


def _p_ueberlappen(doc):
    a, b = _kreise(doc, "rot"), _kreise(doc, "blau")
    if not a or not b:
        return "need one red and one blue circle"

    def durchsichtig(e):
        for k in ("opacity", "fill-opacity"):
            x = _anteil(e.stil.get(k, "1"))
            if x is not None and x < 1:
                return True
        c = parse_color(e.stil.get("fill", ""))
        return bool(c and c[1] < 1)

    (x1, y1), (x2, y2) = doc.mitte(a[0]), doc.mitte(b[0])
    return _alle(_fehlt(durchsichtig(a[0]) and durchsichtig(b[0]), "circles are not semi-transparent"),
                 _fehlt(math.hypot(x1 - x2, y1 - y2) < _radius(doc, a[0]) + _radius(doc, b[0]), "no overlap"))


def _p_knopf(doc):
    r = [e for e in _rechtecke(doc, "gruen") if doc.zahl(e, "rx") > 0]
    t = [e for e in doc.alle("text") if e.text.strip().casefold() == "start"]
    return _alle(_fehlt(bool(r), "no green rectangle with rounded corners"), _fehlt(bool(t), "no label Start"),
                 _fehlt(bool(r and t) and doc.elemente.index(t[0]) > doc.elemente.index(r[0]), "label is hidden"))


def _p_smiley(doc):
    k = _kreise(doc)
    kopf = [e for e in k if doc.gefuellt(e, "gelb", "gold")]
    if not kopf:
        return "no yellow head"
    r = max(_radius(doc, e) for e in kopf)
    augen = [e for e in k if _radius(doc, e) <= r / 3]
    mund = [e for e in doc.alle("path") if re.search(r"[CcQqAaSsTt]", e.attrs.get("d", ""))] + doc.alle("polyline")
    return _alle(_fehlt(len(augen) >= 2, "fewer than two eyes"), _fehlt(bool(mund), "no curved mouth"))


def _p_strichlinie(doc):
    for e in doc.alle("line", "path", "polyline"):
        pts = svg_punkte(e)
        if not pts or len(pts) < 2 or max(p[1] for p in pts) - min(p[1] for p in pts) > 0.5:
            continue
        if not doc.umriss(e, "grau"):
            continue
        if e.stil.get("stroke-dasharray", "none") not in ("none", "", "0"):
            return None
        return "line is not dashed"
    return "no gray horizontal line"


def _p_ellipse(doc):
    e = [x for x in doc.alle("ellipse") if doc.gefuellt(x, "lila")]
    return _alle(_fehlt(doc.viewbox == (0, 0, 200, 100), "viewBox is not 0 0 200 100"),
                 _fehlt(bool(e), "no purple ellipse"))


def _p_stern(doc):
    hintergrund = [r for r in _rechtecke(doc, "blau") if _ist_hintergrund(doc, r)]
    if not hintergrund:
        return "no navy background"
    for e in doc.alle("polygon", "path"):
        pts = svg_punkte(e)
        if pts and len(pts) in (5, 10) and doc.gefuellt(e, "gold", "gelb"):
            if len(pts) == 10:
                cx = sum(p[0] for p in pts) / 10
                cy = sum(p[1] for p in pts) / 10
                d = [math.hypot(p[0] - cx, p[1] - cy) for p in pts]
                if min(sum(d[0::2]), sum(d[1::2])) > 0.75 * max(sum(d[0::2]), sum(d[1::2])):
                    continue
            return _fehlt(doc.elemente.index(e) > doc.elemente.index(hintergrund[0]), "star is hidden")
    return "no five-pointed gold star"


def _p_gedreht(doc):
    for e in _rechtecke(doc, "blau"):
        if abs(doc.zahl(e, "width") - doc.zahl(e, "height", "y")) < 0.5 and \
                re.search(r"rotate\(\s*-?45\b", e.transformen + " " + e.stil.get("transform", "")):
            return None
    for e in doc.alle("polygon", "path"):
        pts = svg_punkte(e)
        if pts and len(pts) == 4 and doc.gefuellt(e, "blau"):
            seiten = [math.dist(pts[i], pts[(i + 1) % 4]) for i in range(4)]
            schraeg = all(abs(pts[i][0] - pts[(i + 1) % 4][0]) > 0.5 and abs(pts[i][1] - pts[(i + 1) % 4][1]) > 0.5
                          for i in range(4))
            if max(seiten) - min(seiten) < 1 and schraeg:
                return None
    return "no blue square rotated by 45 degrees"


def _p_zweiundvierzig(doc):
    for e in doc.alle("text"):
        if e.text.strip() != "42":
            continue
        if e.stil.get("text-anchor") != "middle":
            return "text-anchor is not middle"
        mitte = doc.viewbox[0] + doc.viewbox[2] / 2
        return _fehlt(abs(doc.zahl(e, "x") + e.dx - mitte) <= 0.05 * doc.viewbox[2], "not horizontally centered")
    return "no text 42"


def _p_puls(doc):
    kreise = _kreise(doc)
    if not kreise:
        return "no circle"
    for e in kreise:
        if any(c.tag.split("}")[-1] in ("animate", "animateTransform") for c in e.el):
            return None
    animiert = any("animation" in d or "animation-name" in d for _, _, d in doc.css.regeln) or \
        any("animation" in e.stil for e in kreise)
    return _fehlt(animiert and bool(doc.css.keyframes), "no animation on the circle")


def _p_play(doc):
    k = _kreise(doc, "rot")
    d = _dreiecke(doc, "weiss")
    if not k:
        return "no red circle"
    if not d:
        return "no white triangle"
    cx, cy = doc.mitte(k[0])
    x, y = doc.mitte(d[0])
    return _alle(_fehlt(math.hypot(x - cx, y - cy) < _radius(doc, k[0]), "triangle outside the circle"),
                 _fehlt(doc.elemente.index(d[0]) > doc.elemente.index(k[0]), "circle covers the triangle"))


def _svg_aufgaben() -> List[Task]:
    de = [
        _svg("svg-de-kreis", "de", "Zeichne mir als SVG mit viewBox 0 0 100 100 einen roten Kreis genau in der Mitte.",
             _p_roter_kreis, '<circle cx="50" cy="50" r="30" fill="red"/>'),
        _svg("svg-de-streifen", "de",
             "Ich brauche eine SVG-Flagge aus drei gleich hohen Querstreifen: oben Grün, in der Mitte Weiß, unten "
             "Orange.", _p_streifen,
             '<rect x="0" y="0" width="100" height="33" fill="green"/>\n'
             '<rect x="0" y="33" width="100" height="34" fill="white"/>\n'
             '<rect x="0" y="67" width="100" height="33" fill="orange"/>'),
        _svg("svg-de-quadrat", "de", "Als SVG: ein blaues Quadrat, in dessen Innerem ein gelber Kreis sitzt.",
             _p_quadrat_kreis,
             '<rect x="10" y="10" width="80" height="80" fill="blue"/>\n<circle cx="50" cy="50" r="20" fill="yellow"/>'),
        _svg("svg-de-ampel", "de",
             "Male eine Verkehrsampel als SVG: ein schwarzes Gehäuse und darin untereinander das rote, gelbe und grüne "
             "Licht.", _p_ampel,
             '<rect x="35" y="5" width="30" height="90" rx="5" fill="black"/>\n'
             '<circle cx="50" cy="20" r="11" fill="red"/>\n<circle cx="50" cy="50" r="11" fill="yellow"/>\n'
             '<circle cx="50" cy="80" r="11" fill="green"/>'),
        _svg("svg-de-hallo", "de", "Eine SVG-Grafik, die in großer lila Schrift das Wort Hallo zeigt, bitte.",
             _p_hallo, '<text x="50" y="55" font-size="30" text-anchor="middle" fill="purple">Hallo</text>'),
        _svg("svg-de-dreieck", "de", "Gib mir den SVG-Code für ein grünes Dreieck.", _p_dreieck,
             '<polygon points="50,10 90,90 10,90" fill="green"/>'),
        _svg("svg-de-punkte", "de",
             "Ich möchte in einem SVG fünf gleich große schwarze Punkte, die waagerecht in einer Reihe liegen.",
             _p_punkte, "\n".join(f'<circle cx="{x}" cy="50" r="5"/>' for x in (10, 30, 50, 70, 90))),
        _svg("svg-de-schneemann", "de",
             "Baue einen Schneemann als SVG aus drei weißen Kugeln mit schwarzem Umriss, die unterste am größten.",
             _p_schneemann,
             '<circle cx="50" cy="75" r="20" fill="white" stroke="black"/>\n'
             '<circle cx="50" cy="43" r="14" fill="white" stroke="black"/>\n'
             '<circle cx="50" cy="20" r="9" fill="white" stroke="black"/>'),
        _svg("svg-de-zielscheibe", "de",
             "Zeichne per SVG eine Zielscheibe: drei Ringe um denselben Mittelpunkt, abwechselnd rot und weiß.",
             _p_zielscheibe,
             '<circle cx="50" cy="50" r="40" fill="red"/>\n<circle cx="50" cy="50" r="27" fill="white"/>\n'
             '<circle cx="50" cy="50" r="13" fill="red"/>'),
        _svg("svg-de-haus", "de", "Ein kleines Haus in SVG: braune Wand als Rechteck, rotes Dreieck als Dach.",
             _p_haus,
             '<rect x="25" y="50" width="50" height="40" fill="saddlebrown"/>\n'
             '<polygon points="20,50 50,20 80,50" fill="red"/>'),
        _svg("svg-de-sonne", "de", "Ich hätte gern eine Sonne als SVG: gelber Kreis mit mindestens acht Strahlen.",
             _p_sonne,
             '<circle cx="50" cy="50" r="18" fill="gold"/>\n<g stroke="orange" stroke-width="4">\n'
             '  <line x1="50" y1="5" x2="50" y2="22"/><line x1="50" y1="78" x2="50" y2="95"/>\n'
             '  <line x1="5" y1="50" x2="22" y2="50"/><line x1="78" y1="50" x2="95" y2="50"/>\n'
             '  <line x1="18" y1="18" x2="30" y2="30"/><line x1="70" y1="70" x2="82" y2="82"/>\n'
             '  <line x1="82" y1="18" x2="70" y2="30"/><line x1="30" y1="70" x2="18" y2="82"/>\n</g>'),
        _svg("svg-de-verlauf", "de",
             "Erzeuge ein SVG-Rechteck, das mit einem linearen Farbverlauf von Blau zu Weiß gefüllt ist.", _p_verlauf,
             '<defs>\n  <linearGradient id="g" x1="0" y1="0" x2="1" y2="0">\n'
             '    <stop offset="0" stop-color="blue"/>\n    <stop offset="1" stop-color="white"/>\n'
             '  </linearGradient>\n</defs>\n<rect x="5" y="5" width="90" height="90" fill="url(#g)"/>'),
        _svg("svg-de-balken", "de", "Stell vier Messwerte als SVG-Balkendiagramm dar, jeder Balken anders hoch.",
             _p_balken,
             '<rect x="5" y="60" width="18" height="40" fill="teal"/>\n<rect x="30" y="30" width="18" height="70" '
             'fill="teal"/>\n<rect x="55" y="45" width="18" height="55" fill="teal"/>\n'
             '<rect x="80" y="10" width="18" height="90" fill="teal"/>'),
    ]
    en = [
        _svg("svg-en-orange", "en", "Make an SVG showing an orange circle that has a black border 4 units thick.",
             _p_oranger_kreis, '<circle cx="50" cy="50" r="40" fill="orange" stroke="black" stroke-width="4"/>'),
        _svg("svg-en-chess", "en",
             "Could you draw a 4 by 4 chessboard pattern in SVG with alternating black and white squares?", _p_schach,
             '<rect width="100" height="100" fill="white"/>\n' + "\n".join(
                 f'<rect x="{25 * i}" y="{25 * j}" width="25" height="25" fill="black"/>'
                 for i in range(4) for j in range(4) if (i + j) % 2)),
        _svg("svg-en-heart", "en", "Draw me a pink heart in SVG using a single path element.", _p_herz,
             '<path d="M50 85 C 10 55, 10 20, 30 20 C 42 20, 50 30, 50 38 C 50 30, 58 20, 70 20 C 90 20, 90 55, '
             '50 85 Z" fill="deeppink"/>'),
        _svg("svg-en-venn", "en",
             "I need an SVG with a red circle and a blue circle that overlap each other, both half transparent.",
             _p_ueberlappen,
             '<circle cx="38" cy="50" r="25" fill="red" fill-opacity="0.5"/>\n'
             '<circle cx="62" cy="50" r="25" fill="blue" fill-opacity="0.5"/>'),
        _svg("svg-en-button", "en", "Design an SVG button: green, rounded corners, with the word Start on it.",
             _p_knopf,
             '<rect x="15" y="35" width="70" height="30" rx="8" fill="green"/>\n'
             '<text x="50" y="55" text-anchor="middle" fill="white" font-size="16">Start</text>'),
        _svg("svg-en-smiley", "en",
             "Please create a smiley in SVG: a yellow face with two eyes and a smiling mouth.", _p_smiley,
             '<circle cx="50" cy="50" r="40" fill="yellow"/>\n<circle cx="36" cy="40" r="5"/>\n'
             '<circle cx="64" cy="40" r="5"/>\n<path d="M30 62 Q50 82 70 62" fill="none" stroke="black" '
             'stroke-width="4"/>'),
        _svg("svg-en-dashed", "en", "Show me an SVG containing a gray horizontal line that is dashed.",
             _p_strichlinie,
             '<line x1="5" y1="50" x2="95" y2="50" stroke="gray" stroke-width="3" stroke-dasharray="6 4"/>'),
        _svg("svg-en-ellipse", "en", "Create an SVG with viewBox 0 0 200 100 and put a purple ellipse in it.",
             _p_ellipse, '<ellipse cx="100" cy="50" rx="80" ry="35" fill="purple"/>', viewbox="0 0 200 100"),
        _svg("svg-en-star", "en",
             "For a rating badge: a navy blue square background with a gold five-pointed star on top, as SVG.", _p_stern,
             '<rect width="100" height="100" fill="navy"/>\n'
             '<polygon points="50,5 61,38 95,38 68,59 79,93 50,72 21,93 32,59 5,38 39,38" fill="gold"/>'),
        _svg("svg-en-diamond", "en", "Give me SVG code for a blue square that is turned by 45 degrees.", _p_gedreht,
             '<rect x="25" y="25" width="50" height="50" fill="blue" transform="rotate(45 50 50)"/>'),
        _svg("svg-en-fortytwo", "en", "Put the number 42 in the middle of an SVG, centered with text-anchor.",
             _p_zweiundvierzig, '<text x="50" y="58" text-anchor="middle" font-size="30">42</text>'),
        _svg("svg-en-pulse", "en", "Make an SVG circle that gently pulses with an animation.", _p_puls,
             '<circle cx="50" cy="50" r="20" fill="tomato">\n'
             '  <animate attributeName="r" values="20;30;20" dur="1.5s" repeatCount="indefinite"/>\n</circle>'),
        _svg("svg-en-play", "en", "Draw a play button in SVG: a white triangle inside a red circle.", _p_play,
             '<circle cx="50" cy="50" r="40" fill="red"/>\n<polygon points="40,30 72,50 40,70" fill="white"/>'),
    ]
    return _mischen(de, en)


# ============================================================================ Aufgaben: HTML
def _html(tid: str, lang: str, prompt: str, pruefe: Callable[[HtmlDoc], Optional[str]], code: str) -> Task:
    ref = ("Hier ist der HTML-Code:\n\n" if lang == "de" else "Here is the HTML:\n\n") + \
        "```html\n" + textwrap.dedent(code).strip() + "\n```"
    return Task(tid, "html", lang, prompt, pruefe, ref)


def _txt(k: HKnoten) -> str:
    return k.text().casefold()


def _h_formular(doc):
    f = doc.alle("form")
    if not f:
        return "kein <form>"
    inputs = f[0].alle("input")
    mail = [i for i in inputs if i.attrs.get("type") == "email"]
    name = [i for i in inputs if i.attrs.get("type", "text") == "text"]
    senden = [b for b in f[0].alle("button") if b.attrs.get("type", "submit") == "submit"] or \
        [i for i in inputs if i.attrs.get("type") == "submit"]
    return _alle(_fehlt(bool(name), "kein Textfeld für den Namen"), _fehlt(bool(mail), "kein E-Mail-Feld"),
                 _fehlt(any("required" in i.attrs for i in mail), "E-Mail nicht required"),
                 _fehlt(bool(senden), "kein Absenden-Knopf"))


def _h_liste(tag: str, punkte: Sequence[str]):
    def pruefe(doc):
        for l in doc.alle(tag):
            li = [_txt(x) for x in l.alle("li")]
            if len(li) == len(punkte) and all(p in t for p, t in zip(punkte, li)):
                return None
        return f"kein <{tag}> mit {list(punkte)}"
    return pruefe


def _h_tabelle(doc):
    for t in doc.alle("table"):
        th = [_txt(x) for x in t.alle("th")]
        daten = [r for r in t.alle("tr") if len(r.alle("td")) >= 2]
        if any("stadt" in x for x in th) and any("einwohner" in x for x in th):
            return _fehlt(len(daten) >= 2, "weniger als zwei Datenzeilen")
    return "keine Tabelle mit den Überschriften Stadt und Einwohner"


def _h_link(doc):
    a = [x for x in doc.alle("a") if x.attrs.get("href", "").rstrip("/") == "https://example.org"]
    return _alle(_fehlt(bool(a), "kein Link auf https://example.org"),
                 _fehlt(any(x.attrs.get("target") == "_blank" for x in a), "target=_blank fehlt"),
                 _fehlt(any("noopener" in x.attrs.get("rel", "").split() for x in a), "rel=noopener fehlt"))


def _h_geruest(doc):
    titel = doc.alle("title")
    meta = [m for m in doc.alle("meta") if m.attrs.get("charset", "").lower() == "utf-8"]
    return _alle(_fehlt(doc.doctype, "<!DOCTYPE html> fehlt"), _fehlt(bool(doc.alle("html")), "<html> fehlt"),
                 _fehlt(bool(doc.alle("head")) and bool(doc.alle("body")), "head/body fehlt"),
                 _fehlt(bool(meta), "meta charset utf-8 fehlt"),
                 _fehlt(bool(titel) and titel[0].text() == "Mein Rezeptbuch", "Titel stimmt nicht"))


def _h_bild(doc):
    for i in doc.alle("img"):
        if i.attrs.get("src", "").split("/")[-1] == "katze.png":
            breite = i.attrs.get("width") == "300" or \
                _decls(i.attrs.get("style", "")).get("width") == "300px"
            return _alle(_fehlt(i.attrs.get("alt") == "Eine schlafende Katze", "alt-Text stimmt nicht"),
                         _fehlt(breite, "Breite 300 fehlt"))
    return "kein Bild katze.png"


def _h_select(doc):
    for s in doc.alle("select"):
        o = s.alle("option")
        texte = [_txt(x) for x in o]
        if texte[-3:] == ["montag", "dienstag", "mittwoch"] and len(texte) <= 4:
            return _fehlt(any("selected" in x.attrs and _txt(x) == "dienstag" for x in o), "Dienstag nicht vorausgewählt")
    return "kein <select> mit Montag, Dienstag, Mittwoch"


def _h_radio(doc):
    r = [i for i in doc.alle("input") if i.attrs.get("type") == "radio"]
    if len(r) != 2:
        return f"{len(r)} Radiobuttons statt 2"
    namen = {i.attrs.get("name") for i in r}
    labels = sorted(doc.beschriftung(i).casefold() for i in r)
    return _alle(_fehlt(len(namen) == 1 and None not in namen, "nicht derselbe name"),
                 _fehlt(labels == ["ja", "nein"], f"Labels {labels} statt Ja/Nein"))


def _h_nav(doc):
    return _fehlt(any(len(n.alle("a")) >= 3 and all(a.attrs.get("href") is not None for a in n.alle("a"))
                      for n in doc.alle("nav")), "kein <nav> mit drei Links")


def _h_details(doc):
    for d in doc.alle("details"):
        s = d.alle("summary")
        if s and "mehr anzeigen" in _txt(s[0]):
            return _fehlt(len(d.text()) > len(s[0].text()) + 3, "kein Inhalt im details")
    return "kein <details> mit <summary>Mehr anzeigen</summary>"


def _h_video(doc):
    for v in doc.alle("video"):
        src = [v.attrs.get("src", "")] + [s.attrs.get("src", "") for s in v.alle("source")]
        if any(x.split("/")[-1] == "lokal.mp4" for x in src):
            return _alle(_fehlt("controls" in v.attrs, "controls fehlt"), _fehlt("muted" in v.attrs, "muted fehlt"))
    return "kein <video> mit lokal.mp4"


def _h_textarea(doc):
    for t in doc.alle("textarea"):
        if t.attrs.get("rows") == "5":
            ident = t.attrs.get("id")
            return _fehlt(bool(ident) and any(l.attrs.get("for") == ident and "message" in _txt(l)
                                              for l in doc.alle("label")), "label not connected via for/id")
    return "no textarea with rows=5"


def _h_knopf(doc):
    return _fehlt(any("disabled" in b.attrs and "sold out" in _txt(b) for b in doc.alle("button")),
                  "no disabled button 'Sold out'")


def _h_figure(doc):
    for f in doc.alle("figure"):
        if any(i.attrs.get("src", "").split("/")[-1] == "chart.png" and i.attrs.get("alt") for i in f.alle("img")):
            return _fehlt(any("sales 2025" in _txt(c) for c in f.alle("figcaption")), "figcaption missing")
    return "no figure with chart.png and alt text"


def _h_artikel(doc):
    for a in doc.alle("article"):
        if any(_txt(h) == "news" for h in a.alle("h2")):
            return _fehlt(len([p for p in a.alle("p") if p.text()]) >= 2, "fewer than two paragraphs")
    return "no article with h2 News"


def _h_checkbox(doc):
    for i in doc.alle("input"):
        if i.attrs.get("type") == "checkbox" and "i accept the terms" in doc.beschriftung(i).casefold():
            return _fehlt("required" in i.attrs, "checkbox is not required")
    return "no checkbox labelled 'I accept the terms'"


def _h_passwort(doc):
    return _fehlt(any(i.attrs.get("type") == "password" and i.attrs.get("minlength") == "8"
                      for i in doc.alle("input")), "no password input with minlength=8")


def _h_alter(doc):
    return _fehlt(any(i.attrs.get("type") == "number" and i.attrs.get("min") == "18" and i.attrs.get("max") == "99"
                      for i in doc.alle("input")), "no number input from 18 to 99")


def _h_definitionen(doc):
    return _fehlt(any(len(dl.alle("dt")) >= 2 and len(dl.alle("dd")) >= 2 for dl in doc.alle("dl")),
                  "no <dl> with two terms and definitions")


def _h_einbinden(doc):
    css = any("stylesheet" in l.attrs.get("rel", "").split() and l.attrs.get("href", "").split("/")[-1] == "styles.css"
              for l in doc.alle("link"))
    js = any(s.attrs.get("src", "").split("/")[-1] == "app.js" and "defer" in s.attrs for s in doc.alle("script"))
    return _alle(_fehlt(css, "stylesheet styles.css missing"), _fehlt(js, "script app.js with defer missing"))


def _h_seite(doc):
    fehlen = [t for t in ("header", "main", "footer") if not doc.alle(t)]
    return _alle(_fehlt(not fehlen, f"missing: {fehlen}"), _fehlt(len(doc.alle("main")) == 1, "more than one main"))


def _html_aufgaben() -> List[Task]:
    de = [
        _html("html-de-formular", "de",
              "Ich brauche ein Kontaktformular in HTML mit Feldern für Name und E-Mail-Adresse (die E-Mail ist Pflicht) "
              "und einem Knopf zum Absenden.", _h_formular,
              '<form action="#" method="post">\n  <label for="n">Name</label> <input type="text" id="n" name="name">\n'
              '  <label for="m">E-Mail</label> <input type="email" id="m" name="email" required>\n'
              '  <button type="submit">Absenden</button>\n</form>'),
        _html("html-de-farben", "de",
              "Mach mir eine Aufzählung ohne Nummern mit den Farben Rot, Grün und Blau in HTML.",
              _h_liste("ul", ["rot", "grün", "blau"]), "<ul>\n  <li>Rot</li>\n  <li>Grün</li>\n  <li>Blau</li>\n</ul>"),
        _html("html-de-tabelle", "de",
              "Erstelle eine HTML-Tabelle: Spalten Stadt und Einwohner als Kopfzeile, darunter zwei Beispielstädte.",
              _h_tabelle,
              "<table>\n  <tr><th>Stadt</th><th>Einwohner</th></tr>\n  <tr><td>Bonn</td><td>330000</td></tr>\n"
              "  <tr><td>Ulm</td><td>130000</td></tr>\n</table>"),
        _html("html-de-link", "de",
              "Ein Link auf https://example.org, der in einem neuen Tab aufgeht und dabei sicher ist (noopener) – wie "
              "sieht das HTML aus?", _h_link,
              '<a href="https://example.org" target="_blank" rel="noopener noreferrer">Beispielseite</a>'),
        _html("html-de-geruest", "de",
              "Schreib ein vollständiges HTML5-Grundgerüst mit UTF-8-Zeichensatz und dem Seitentitel Mein Rezeptbuch.",
              _h_geruest,
              '<!DOCTYPE html>\n<html lang="de">\n<head>\n  <meta charset="utf-8">\n  <title>Mein Rezeptbuch</title>\n'
              "</head>\n<body>\n</body>\n</html>"),
        _html("html-de-bild", "de",
              "Binde in HTML das Bild katze.png ein, 300 Pixel breit und mit dem Alternativtext Eine schlafende "
              "Katze.",
              _h_bild, '<img src="katze.png" alt="Eine schlafende Katze" width="300">'),
        _html("html-de-auswahl", "de",
              "Ich will in HTML ein Dropdown mit Montag, Dienstag und Mittwoch, bei dem Dienstag schon "
              "ausgewählt ist.",
              _h_select,
              '<select name="tag">\n  <option>Montag</option>\n  <option selected>Dienstag</option>\n'
              "  <option>Mittwoch</option>\n</select>"),
        _html("html-de-radio", "de",
              "Zwei Optionsfelder Ja und Nein, von denen man nur eines wählen kann, jeweils mit Beschriftung – als HTML.",
              _h_radio,
              '<label><input type="radio" name="antwort" value="ja"> Ja</label>\n'
              '<label><input type="radio" name="antwort" value="nein"> Nein</label>'),
        _html("html-de-nav", "de",
              "Baue in HTML eine semantisch korrekte Navigationsleiste mit drei Links (Start, Produkte, Kontakt).", _h_nav,
              '<nav>\n  <a href="#start">Start</a>\n  <a href="#produkte">Produkte</a>\n'
              '  <a href="#kontakt">Kontakt</a>\n</nav>'),
        _html("html-de-aufklappen", "de",
              "Geht ein aufklappbarer Bereich mit der Überschrift Mehr anzeigen auch ohne JavaScript? Zeig das HTML.",
              _h_details, "<details>\n  <summary>Mehr anzeigen</summary>\n  <p>Hier steht der zusätzliche Text.</p>\n"
                          "</details>"),
        _html("html-de-video", "de",
              "Wie bette ich in HTML die Datei lokal.mp4 als Video ein, mit Bedienelementen und zu Beginn stumm?", _h_video,
              "<video controls muted>\n  <source src=\"lokal.mp4\" type=\"video/mp4\">\n</video>"),
    ]
    en = [
        _html("html-en-breakfast", "en",
              "Give me HTML for a numbered list of breakfast items: eggs, toast and coffee.",
              _h_liste("ol", ["eggs", "toast", "coffee"]), "<ol>\n  <li>Eggs</li>\n  <li>Toast</li>\n  <li>Coffee</li>\n</ol>"),
        _html("html-en-textarea", "en",
              "I need HTML for a five-row text area with a label that says Message and is linked to it via for "
              "and id.",
              _h_textarea, '<label for="msg">Message</label>\n<textarea id="msg" name="msg" rows="5"></textarea>'),
        _html("html-en-soldout", "en", "Show the HTML for a button that says Sold out and can't be clicked.",
              _h_knopf, "<button disabled>Sold out</button>"),
        _html("html-en-figure", "en",
              "Embed chart.png as a figure with a caption reading Sales 2025, using proper HTML elements.", _h_figure,
              '<figure>\n  <img src="chart.png" alt="Bar chart of sales">\n  <figcaption>Sales 2025</figcaption>\n'
              "</figure>"),
        _html("html-en-article", "en",
              "Write an HTML article element with the heading News (level two) and two short paragraphs.", _h_artikel,
              "<article>\n  <h2>News</h2>\n  <p>The library opens earlier now.</p>\n"
              "  <p>A new café is next door.</p>\n</article>"),
        _html("html-en-terms", "en",
              "HTML, please: a checkbox with the text I accept the terms that must be ticked before a form can "
              "be sent.",
              _h_checkbox, '<label><input type="checkbox" name="terms" required> I accept the terms</label>'),
        _html("html-en-password", "en", "How do I write an HTML password field that requires at least eight "
                                        "characters?",
              _h_passwort, '<input type="password" name="pw" minlength="8" required>'),
        _html("html-en-age", "en", "HTML input for entering an age, only allowing numbers between 18 and 99.",
              _h_alter, '<input type="number" name="age" min="18" max="99">'),
        _html("html-en-glossary", "en",
              "Create a small HTML glossary with two terms and their explanations using a description list.",
              _h_definitionen,
              "<dl>\n  <dt>HTML</dt>\n  <dd>Markup for web pages</dd>\n  <dt>CSS</dt>\n  <dd>Styles for web pages</dd>\n"
              "</dl>"),
        _html("html-en-assets", "en",
              "In the HTML head of my page, how do I load styles.css and also app.js so that the script runs "
              "after parsing (defer)? Show the code.", _h_einbinden,
              '<head>\n  <link rel="stylesheet" href="styles.css">\n  <script src="app.js" defer></script>\n</head>'),
        _html("html-en-layout", "en",
              "Outline an HTML page layout with semantic header, main content and footer elements.", _h_seite,
              "<body>\n  <header><h1>My site</h1></header>\n  <main><p>Content</p></main>\n"
              "  <footer><p>Imprint</p></footer>\n</body>"),
    ]
    return _mischen(de, en)


# ============================================================================ Aufgaben: CSS
def _css(tid: str, lang: str, prompt: str, pruefe: Callable[[CssDoc], Optional[str]], code: str) -> Task:
    ref = ("Das CSS dafür:\n\n" if lang == "de" else "Here is the CSS:\n\n") + \
        "```css\n" + textwrap.dedent(code).strip() + "\n```"
    return Task(tid, "css", lang, prompt, pruefe, ref)


def _farbwert(d: Dict[str, str], *namen: str) -> List[str]:
    """Farbwerte aus den genannten Eigenschaften (auch aus Kurzschreibweisen)."""
    out = []
    for n in namen:
        v = d.get(n)
        if not v:
            continue
        out.append(v)
        out += re.findall(r"#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?)\([^)]*\)|\b[a-zA-Z]+\b", v)
    return out


def _hat_farbe(d: Dict[str, str], eigenschaften: Sequence[str], *familien: str) -> bool:
    return any(farbe_ist(w, *familien) for w in _farbwert(d, *eigenschaften))


def _c_absaetze(css):
    c = parse_color(css.finde(tag="p").get("color", ""))
    if not c:
        return "keine Farbe für p"
    hell = colorsys.rgb_to_hls(*(x / 255 for x in c[0]))[1]
    return _fehlt("blau" in farbfamilien(c[0]) and hell < 0.45, "nicht dunkelblau")


def _c_karte(css):
    d = css.finde(cls="karte")
    return _alle(_fehlt(_px(d.get("border-radius", "")) == 12, "border-radius 12px fehlt"),
                 _fehlt(d.get("box-shadow", "none") != "none", "box-shadow fehlt"))


def _c_leiste(css):
    d = css.finde(cls="leiste")
    gap = d.get("gap", d.get("column-gap", "")).split()
    return _alle(_fehlt(d.get("display") in ("flex", "inline-flex"), "display:flex fehlt"),
                 _fehlt(bool(gap) and _px(gap[-1]) == 16, "Abstand 1rem fehlt"),
                 _fehlt(not d.get("flex-direction", "row").startswith("column"), "Elemente stehen untereinander"))


def _c_mitte(css):
    box = css.finde(cls="box")
    eltern = [css.finde(tag=t) for t in ("body", "html")]
    eltern += [css.finde(cls=c) for c in ("container", "wrapper", "parent", "eltern", "huelle", "center", "zentrum")]
    for d in eltern + [box]:
        flex = d.get("display") in ("flex", "inline-flex") and d.get("justify-content") == "center" \
            and d.get("align-items") == "center"
        grid = d.get("display") == "grid" and (d.get("place-items", "").startswith("center")
                                              or d.get("place-content", "").startswith("center")
                                              or (d.get("justify-content") == "center"
                                                  and d.get("align-content", d.get("align-items")) == "center"))
        hoehe = any(x in d.get("height", "") + d.get("min-height", "") for x in ("100vh", "100dvh", "100%"))
        if (flex or grid) and (hoehe or d.get("position") == "fixed"):
            return None
    for d in [box] + eltern:
        if d.get("display") == "grid" and box.get("margin") == "auto" and \
                any(x in d.get("min-height", d.get("height", "")) for x in ("vh", "%")):
            return None
    for d in eltern:  # Flex-Elternelement: margin auto zentriert das Kind ebenfalls in beiden Richtungen
        if d.get("display") in ("flex", "inline-flex") and box.get("margin") == "auto" and \
                any(x in d.get("min-height", d.get("height", "")) for x in ("vh", "%")):
            return None
    if box.get("position") in ("absolute", "fixed"):
        verschoben = re.match(r"translate\(\s*-50%\s*,\s*-50%\s*\)", box.get("transform", "")) or \
            box.get("translate", "").split() == ["-50%", "-50%"]
        if box.get("top") == "50%" and box.get("left") == "50%" and verschoben:
            return None
        if box.get("inset") in ("0", "0px") and box.get("margin") == "auto":
            return None
    return ".box ist nicht in beiden Richtungen im Fenster zentriert"


def _c_galerie(css):
    d = css.finde(cls="galerie")
    spalten = d.get("grid-template-columns", "").replace(" ", "")
    ok = bool(re.match(r"repeat\(3,(1fr|minmax\(0,1fr\))\)$", spalten)) or spalten in ("1fr1fr1fr", "33.33%33.33%33.33%")
    return _alle(_fehlt(d.get("display") == "grid", "display:grid fehlt"),
                 _fehlt(ok, "keine drei gleich breiten Spalten"))


def _c_seitenleiste(css):
    for med, _, _ in css.regeln:
        m = re.search(r"max-width\s*:\s*(\d+)px|width\s*<\s*=?\s*(\d+)px", med)
        if m and int(m.group(1) or m.group(2)) in (599, 600):
            if css.finde(cls="seitenleiste", medium=re.escape(med)).get("display") == "none":
                return _fehlt(css.finde(cls="seitenleiste").get("display") != "none", "auch breit ausgeblendet")
    return "keine Media Query bis 600px mit .seitenleiste { display: none }"


def _c_knopf_hover(css):
    d = css.finde(cls="primaer", pseudo="hover")
    return _fehlt(_hat_farbe(d, ("background-color", "background"), "gruen"),
                  "beim Überfahren kein grüner Hintergrund")


def _c_h1(css):
    d = css.finde(tag="h1")
    fett = d.get("font-weight", "") in ("bold", "700", "800", "900", "bolder")
    kurz = d.get("font", "")
    return _alle(_fehlt(_px(d.get("font-size", "")) == 32 or "32px" in kurz or "2rem" in kurz, "nicht 32px"),
                 _fehlt(fett or "bold" in kurz or "700" in kurz, "nicht fett"),
                 _fehlt(d.get("text-align") == "center", "nicht zentriert"))


def _c_kopf(css):
    d = css.finde(cls="kopf")
    return _alle(_fehlt(d.get("position") in ("sticky", "fixed", "-webkit-sticky"), "weder sticky noch fixed"),
                 _fehlt(_px(d.get("top", "")) == 0 or d.get("inset-block-start") in ("0", "0px"), "top: 0 fehlt"))


def _c_dunkel(css):
    d: Dict[str, str] = {}
    for tag in ("body", "html", ":root"):
        d.update(css.finde(tag=tag, medium=r"prefers-color-scheme\s*:\s*dark"))
    if not d:
        return "keine Regel unter prefers-color-scheme: dark"
    dunkel = _hat_farbe(d, ("background-color", "background"), "schwarz") or any(
        (c := parse_color(w)) and colorsys.rgb_to_hls(*(x / 255 for x in c[0]))[1] < 0.3
        for w in _farbwert(d, "background-color", "background"))
    hell = any((c := parse_color(w)) and colorsys.rgb_to_hls(*(x / 255 for x in c[0]))[1] > 0.6
               for w in _farbwert(d, "color"))
    variablen = any(k.startswith("--") for k in d)
    return _fehlt((dunkel and hell) or variablen, "kein dunkler Hintergrund mit heller Schrift")


def _hellgrau(wert: str) -> bool:
    """Neutrales, helles Grau wie #f5f5f5 oder whitesmoke (Weiß selbst zählt nicht)."""
    c = parse_color(wert)
    if not c or c[1] <= 0:
        return False
    _, l, s = colorsys.rgb_to_hls(*(x / 255 for x in c[0]))
    return s <= 0.2 and 0.6 <= l <= 0.985


def _c_zebra(css):
    for _, selektoren, d in css.regeln:
        for sel in selektoren:
            zart = any((c := parse_color(w)) and c[1] < 0.3 and farbfamilien(c[0]) & {"schwarz", "grau"}
                       for w in _farbwert(d, "background-color", "background"))
            if re.search(r"(^|\s)tr:nth-(child|of-type)\(\s*(even|odd|2n(\s*\+\s*\d)?)\s*\)", sel) \
                    and (zart or _hat_farbe(d, ("background-color", "background"), "grau")
                         or any(_hellgrau(w) for w in _farbwert(d, "background-color", "background"))):
                return None
    return "keine grauen Zeilen über tr:nth-child"


def _c_bilder(css):
    d = css.finde(tag="img")
    d.update(css.finde(tag="img", vorfahr=".content"))
    return _fehlt(d.get("max-width") == "100%", "max-width: 100% fehlt für die Bilder")


def _c_alert(css):
    d = css.finde(cls="alert")
    rahmen = d.get("border", "") or " ".join(d.get(k, "") for k in ("border-width", "border-style", "border-color"))
    breite = any(_px(t) == 2 for t in rahmen.split())
    return _alle(_fehlt(breite and "solid" in rahmen and _hat_farbe({"b": rahmen}, ("b",), "rot"),
                        "no 2px solid red border"),
                 _fehlt([_px(x) for x in d.get("padding", "").split()] in ([10], [10, 10], [10, 10, 10, 10]),
                        "padding 10px missing"))


def _c_menu(css):
    d = css.finde(cls="menu")
    d.update(css.finde(tag="li", vorfahr="menu"))
    return _fehlt("none" in d.get("list-style", "").split() or d.get("list-style-type") == "none", "bullets remain")


def _c_spinner(css):
    d = css.finde(cls="spinner")
    anim = d.get("animation", "") + " " + d.get("animation-name", "")
    endlos = "infinite" in d.get("animation", "") or d.get("animation-iteration-count") == "infinite"
    name = next((n for n in css.keyframes if n in anim.split()), None)
    if not name:
        return "no animation with keyframes"
    drehung = any(re.search(r"rotate\(\s*-?(360deg|1turn)\s*\)", x.get("transform", "")) or
                  x.get("rotate") in ("360deg", "1turn", "-360deg", "-1turn") for _, x in css.keyframes[name])
    return _alle(_fehlt(drehung, "keyframes do not rotate 360 degrees"), _fehlt(endlos, "not infinite"))


def _c_links(css):
    d = css.finde(tag="a")
    hover = css.finde(tag="a", pseudo="hover")
    trans = d.get("transition", "") or d.get("transition-duration", "")
    return _alle(_fehlt(0.3 in _sekunden(trans), "no 0.3s transition on a"),
                 _fehlt("color" in hover, "no color change on hover"))


def _c_overlay(css):
    d = css.finde(cls="overlay")
    voll = d.get("inset") in ("0", "0px") or (
        _px(d.get("top", "")) == 0 and _px(d.get("left", "")) == 0 and
        (d.get("width") in ("100%", "100vw") or _px(d.get("right", "")) == 0) and
        (d.get("height") in ("100%", "100vh", "100dvh") or _px(d.get("bottom", "")) == 0))
    halb = False
    for w in _farbwert(d, "background-color", "background"):
        c = parse_color(w)
        if c and "schwarz" in farbfamilien(c[0]) and 0 < c[1] < 1:
            halb = True
        if c and "schwarz" in farbfamilien(c[0]) and c[1] == 1 and 0 < (_anteil(d.get("opacity", "1")) or 1) < 1:
            halb = True
    return _alle(_fehlt(d.get("position") == "fixed", "not position: fixed"), _fehlt(voll, "does not cover viewport"),
                 _fehlt(halb, "no semi-transparent black"))


def _c_variable(css):
    wurzel = css.finde(tag=":root")
    akzent = wurzel.get("--accent", "")
    d = css.finde(tag="button")
    bg = d.get("background-color", "") + d.get("background", "")
    return _alle(_fehlt((parse_color(akzent) or ((0, 0, 0), 0))[0] == (255, 102, 0), "--accent is not #ff6600"),
                 _fehlt("var(--accent" in bg.replace(" ", ""), "button background does not use var(--accent)"))


def _c_ellipse(css):
    d = css.finde(cls="title")
    return _alle(_fehlt(d.get("white-space") == "nowrap" or d.get("text-wrap") == "nowrap", "white-space: nowrap"),
                 _fehlt(d.get("overflow") == "hidden" or d.get("overflow-x") == "hidden", "overflow: hidden"),
                 _fehlt("ellipsis" in d.get("text-overflow", ""), "text-overflow: ellipsis"))


def _c_schrift(css):
    d = css.finde(tag="body")
    for t in ("html", ":root", "*"):
        for k, v in css.finde(tag=t).items():
            d.setdefault(k, v)
    familie = d.get("font-family", "") + " " + d.get("font", "")
    zeile = d.get("line-height", "")
    if not zeile and "/" in d.get("font", ""):
        zeile = d["font"].split("/", 1)[1].split()[0]
    return _alle(_fehlt("sans-serif" in familie or "system-ui" in familie, "no sans-serif system font"),
                 _fehlt(zeile in ("1.6", "160%", "1.6em"), "line-height 1.6 missing"))


def _c_wachsen(css):
    d = css.finde(cls="card", pseudo="hover")
    m = re.search(r"scale(?:3d)?\(\s*([\d.]+)", d.get("transform", "")) or re.match(r"([\d.]+)", d.get("scale", ""))
    return _fehlt(bool(m) and 1 < float(m.group(1)) <= 1.5, "card does not grow slightly on hover")


def _c_platzhalter(css):
    d = css.finde(pseudo="placeholder")
    return _alle(_fehlt(_hat_farbe(d, ("color",), "grau"), "placeholder not gray"),
                 _fehlt(d.get("font-style") == "italic", "placeholder not italic"))


def _css_aufgaben() -> List[Task]:
    de = [
        _css("css-de-absatz", "de", "Per CSS sollen alle Absätze dunkelblaue Schrift bekommen.", _c_absaetze,
             "p {\n  color: darkblue;\n}"),
        _css("css-de-karte", "de",
             "Meine Elemente mit der Klasse karte sollen per CSS 12px runde Ecken und einen dezenten Schatten "
             "bekommen.", _c_karte,
             ".karte {\n  border-radius: 12px;\n  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);\n}"),
        _css("css-de-leiste", "de",
             "Ordne per CSS die Kinder von .leiste nebeneinander mit Flexbox an, mit 1rem Abstand dazwischen.", _c_leiste,
             ".leiste {\n  display: flex;\n  gap: 1rem;\n}"),
        _css("css-de-mitte", "de",
             "Das Element .box soll genau in der Mitte des Browserfensters stehen, waagerecht und senkrecht. Gib mir "
             "das CSS.", _c_mitte,
             "body {\n  margin: 0;\n  min-height: 100vh;\n  display: grid;\n  place-items: center;\n}"),
        _css("css-de-galerie", "de",
             "Meine Vorschaubilder stecken in .galerie. Per CSS Grid sollen dort genau drei Spalten nebeneinander "
             "entstehen, alle gleich breit.", _c_galerie,
             ".galerie {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);\n  gap: 8px;\n}"),
        _css("css-de-responsiv", "de",
             "Wenn das Fenster höchstens 600 Pixel breit ist, soll .seitenleiste verschwinden. Wie geht das in "
             "CSS?", _c_seitenleiste,
             "@media (max-width: 600px) {\n  .seitenleiste {\n    display: none;\n  }\n}"),
        _css("css-de-hover", "de",
             "Fährt man mit der Maus über den Knopf button.primaer, soll sein Hintergrund dunkelgrün werden. "
             "Schreib das CSS.",
             _c_knopf_hover, "button.primaer:hover {\n  background-color: darkgreen;\n}"),
        _css("css-de-ueberschrift", "de", "CSS für h1: 32px groß, fett und mittig ausgerichtet.", _c_h1,
             "h1 {\n  font-size: 32px;\n  font-weight: bold;\n  text-align: center;\n}"),
        _css("css-de-sticky", "de",
             "Die Kopfzeile mit der Klasse kopf soll beim Scrollen oben am Rand kleben bleiben. CSS?", _c_kopf,
             ".kopf {\n  position: sticky;\n  top: 0;\n  z-index: 10;\n}"),
        _css("css-de-dunkel", "de",
             "Nutzer mit dunklem Systemdesign sollen auf meiner Seite einen dunklen Hintergrund und helle Schrift "
             "sehen. Zeig die passende Media Query.", _c_dunkel,
             "@media (prefers-color-scheme: dark) {\n  body {\n    background: #121212;\n    color: #eeeeee;\n  }\n}"),
        _css("css-de-zebra", "de", "Jede zweite Tabellenzeile soll per CSS hellgrau hinterlegt sein.", _c_zebra,
             "tr:nth-child(even) {\n  background-color: #f0f0f0;\n}"),
    ]
    en = [
        _css("css-en-images", "en",
             "Images inside .content must never be wider than their container. What CSS do I need?", _c_bilder,
             ".content img {\n  max-width: 100%;\n  height: auto;\n}"),
        _css("css-en-alert", "en", "With CSS, style .alert with a solid red border of 2px and 10px of inner "
                                   "spacing.", _c_alert,
             ".alert {\n  border: 2px solid red;\n  padding: 10px;\n}"),
        _css("css-en-bullets", "en", "How can I get rid of the bullet points on ul.menu with CSS?", _c_menu,
             "ul.menu {\n  list-style: none;\n  padding: 0;\n}"),
        _css("css-en-spin", "en", "Write CSS that makes .spinner rotate continuously.", _c_spinner,
             ".spinner {\n  animation: spin 1s linear infinite;\n}\n@keyframes spin {\n  to {\n"
             "    transform: rotate(360deg);\n  }\n}"),
        _css("css-en-links", "en",
             "I want link colors to fade smoothly over 0.3 seconds when someone hovers them. What CSS does that?", _c_links,
             "a {\n  color: #1a56db;\n  transition: color 0.3s ease;\n}\na:hover {\n  color: #e3a008;\n}"),
        _css("css-en-overlay", "en",
             "Make .overlay cover the entire screen with a see-through black layer, using CSS.", _c_overlay,
             ".overlay {\n  position: fixed;\n  inset: 0;\n  background: rgba(0, 0, 0, 0.5);\n}"),
        _css("css-en-variable", "en",
             "In CSS, define a custom property --accent with the value #ff6600 on the root and use it as the "
             "background of all buttons.", _c_variable,
             ":root {\n  --accent: #ff6600;\n}\nbutton {\n  background-color: var(--accent);\n}"),
        _css("css-en-truncate", "en",
             "Using CSS, long headings with class title should stay on one line and end in an ellipsis when cut "
             "off.", _c_ellipse,
             ".title {\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}"),
        _css("css-en-font", "en",
             "With CSS, set the whole page to a sans-serif system font with a line height of 1.6.", _c_schrift,
             "body {\n  font-family: system-ui, sans-serif;\n  line-height: 1.6;\n}"),
        _css("css-en-grow", "en", "When hovering a .card it should become a little bigger. CSS please.", _c_wachsen,
             ".card {\n  transition: transform 0.2s;\n}\n.card:hover {\n  transform: scale(1.05);\n}"),
        _css("css-en-placeholder", "en", "Using CSS, make the placeholder text in my inputs gray and italic.", _c_platzhalter,
             "input::placeholder {\n  color: gray;\n  font-style: italic;\n}"),
    ]
    return _mischen(de, en)


# ============================================================================ Aufgaben: JavaScript
def _js(tid: str, lang: str, prompt: str, pruefung: str, code: str, namen: Sequence[str] = (),
        dom: Sequence[Dict] = ()) -> Task:
    ref = ("So kann es aussehen:\n\n" if lang == "de" else "One way to do it:\n\n") + \
        "```javascript\n" + textwrap.dedent(code).strip() + "\n```"
    return Task(tid, "js", lang, prompt, JsSpec(textwrap.dedent(pruefung).strip(), tuple(namen), tuple(dom)), ref)


def _el(tag: str, ident: str = "", text: str = "", **attrs) -> Dict:
    if ident:
        attrs["id"] = ident
    return {"tag": tag, "attrs": attrs, "text": text}


def _js_aufgaben() -> List[Task]:
    de = [
        _js("js-de-gerade", "de",
            "Schreib eine JavaScript-Funktion `summeGerader(zahlen)`, die nur die geraden Zahlen eines Arrays addiert.",
            """
            __eq(summeGerader([1, 2, 3, 4]), 6); __eq(summeGerader([]), 0); __eq(summeGerader([7]), 0);
            __eq(summeGerader([-2, 5, 10]), 8);
            """,
            """
            function summeGerader(zahlen) {
              return zahlen.filter(z => z % 2 === 0).reduce((a, b) => a + b, 0);
            }
            """, ["summeGerader"]),
        _js("js-de-zaehlen", "de",
            "In JavaScript: `zaehleVorkommen(liste)` soll ein Objekt liefern, das zu jedem Eintrag angibt, wie oft er "
            "vorkommt.",
            """
            __eq(zaehleVorkommen(['a', 'b', 'a']), {a: 2, b: 1}); __eq(zaehleVorkommen([]), {});
            """,
            """
            function zaehleVorkommen(liste) {
              const anzahl = {};
              for (const x of liste) anzahl[x] = (anzahl[x] || 0) + 1;
              return anzahl;
            }
            """, ["zaehleVorkommen"]),
        _js("js-de-kuerzen", "de",
            "Ich brauche `kuerzen(text, max)` in JavaScript: Ist der Text länger als max Zeichen, gib die ersten max "
            "Zeichen gefolgt von \"...\" zurück, sonst den Text unverändert.",
            """
            __eq(kuerzen('Hallo Welt', 5), 'Hallo...'); __eq(kuerzen('Hi', 5), 'Hi'); __eq(kuerzen('Hallo', 5), 'Hallo');
            """,
            """
            const kuerzen = (text, max) => text.length > max ? text.slice(0, max) + '...' : text;
            """, ["kuerzen"]),
        _js("js-de-umdrehen", "de",
            "Schreibe in JavaScript `woerterUmdrehen(satz)`, das die Reihenfolge der Wörter eines Satzes umkehrt "
            "(Trennung durch Leerzeichen).",
            """
            __eq(woerterUmdrehen('eins zwei drei'), 'drei zwei eins'); __eq(woerterUmdrehen('solo'), 'solo');
            """,
            """
            function woerterUmdrehen(satz) {
              return satz.split(' ').reverse().join(' ');
            }
            """, ["woerterUmdrehen"]),
        _js("js-de-namen", "de",
            "Gegeben ist in JavaScript ein Array von Objekten mit name und alter. Schreib "
            "`namenAelterAls(personen, grenze)`, das die Namen aller Personen liefert, die älter als grenze sind.",
            """
            const p = [{name: 'Ada', alter: 36}, {name: 'Ben', alter: 12}, {name: 'Cem', alter: 18}];
            __eq(namenAelterAls(p, 17), ['Ada', 'Cem']); __eq(namenAelterAls(p, 18), ['Ada']);
            __eq(namenAelterAls([], 3), []);
            """,
            """
            function namenAelterAls(personen, grenze) {
              return personen.filter(p => p.alter > grenze).map(p => p.name);
            }
            """, ["namenAelterAls"]),
        _js("js-de-gruppieren", "de",
            "Programmiere in JavaScript `gruppiereNach(liste, schluessel)`: Ergebnis ist ein Objekt, dessen "
            "Schlüssel die Werte der Eigenschaft schluessel sind und das jeweils die passenden Objekte als Array "
            "enthält.",
            """
            const l = [{art: 'obst', name: 'Apfel'}, {art: 'gemüse', name: 'Lauch'}, {art: 'obst', name: 'Birne'}];
            __eq(gruppiereNach(l, 'art'), {obst: [l[0], l[2]], 'gemüse': [l[1]]});
            __eq(gruppiereNach([], 'art'), {});
            """,
            """
            function gruppiereNach(liste, schluessel) {
              return liste.reduce((g, x) => {
                (g[x[schluessel]] ||= []).push(x);
                return g;
              }, {});
            }
            """, ["gruppiereNach"]),
        _js("js-de-preis", "de",
            "Schreibe in JavaScript `formatierePreis(cent)`, das einen Betrag in Cent als deutschen Preis "
            'ausgibt, z. B. 1234 wird zu "12,34 €".',
            """
            const n = s => String(s).replace(/\\s/g, ' ');
            __eq(n(formatierePreis(1234)), '12,34 €'); __eq(n(formatierePreis(5)), '0,05 €');
            __eq(n(formatierePreis(100)), '1,00 €');
            """,
            """
            function formatierePreis(cent) {
              return (cent / 100).toFixed(2).replace('.', ',') + ' €';
            }
            """, ["formatierePreis"]),
        _js("js-de-promise", "de",
            "Schreib eine asynchrone JavaScript-Funktion `spaeterVerdoppeln(x)`, die ein Promise zurückgibt, das nach "
            "einer kurzen Wartezeit (10 ms) das Doppelte von x liefert.",
            """
            const v = spaeterVerdoppeln(4);
            __ok(v && typeof v.then === 'function', 'kein Promise');
            __eq(await v, 8); __eq(await spaeterVerdoppeln(-1), -2);
            """,
            """
            function spaeterVerdoppeln(x) {
              return new Promise(resolve => setTimeout(() => resolve(2 * x), 10));
            }
            """, ["spaeterVerdoppeln"]),
        _js("js-de-zaehlknopf", "de",
            "Auf der Seite gibt es einen Knopf mit der id zaehlen und ein Element mit der id stand, in dem 0 steht. "
            "Schreib das JavaScript, das bei jedem Klick die Zahl um eins erhöht.",
            """
            const k = document.getElementById('zaehlen'); k.click(); k.click(); k.click();
            __eq(document.getElementById('stand').textContent.trim(), '3');
            """,
            """
            const stand = document.getElementById('stand');
            document.getElementById('zaehlen').addEventListener('click', () => {
              stand.textContent = Number(stand.textContent) + 1;
            });
            """, dom=[_el("button", "zaehlen", "+1"), _el("span", "stand", "0")]),
        _js("js-de-liste", "de",
            'Es gibt eine leere Liste <ul id="einkauf">. Definiere in JavaScript `zeigeListe(artikel)`, die für '
            "jeden Eintrag des Arrays ein <li> mit dem Text in diese Liste einfügt.",
            """
            zeigeListe(['Brot', 'Milch']);
            __eq([...document.querySelectorAll('#einkauf li')].map(li => li.textContent.trim()), ['Brot', 'Milch']);
            """,
            """
            function zeigeListe(artikel) {
              const liste = document.getElementById('einkauf');
              for (const a of artikel) {
                const li = document.createElement('li');
                li.textContent = a;
                liste.appendChild(li);
              }
            }
            """, ["zeigeListe"], dom=[_el("ul", "einkauf")]),
        _js("js-de-dunkelmodus", "de",
            "Ein Klick auf den Button mit der id umschalter soll beim body die Klasse dunkel abwechselnd setzen und "
            "wieder entfernen. JavaScript bitte.",
            """
            const k = document.getElementById('umschalter');
            __ok(!document.body.classList.contains('dunkel'), 'Klasse ist schon vorher da');
            k.click(); __ok(document.body.classList.contains('dunkel'), 'nach Klick 1 fehlt die Klasse');
            k.click(); __ok(!document.body.classList.contains('dunkel'), 'nach Klick 2 ist die Klasse noch da');
            """,
            """
            document.getElementById('umschalter').addEventListener('click', () => {
              document.body.classList.toggle('dunkel');
            });
            """, dom=[_el("button", "umschalter", "Modus")]),
    ]
    en = [
        _js("js-en-sorted", "en",
            "Write a JavaScript function `isSorted(arr)` that tells whether the numbers are in non-decreasing order.",
            """
            __eq(isSorted([1, 2, 2, 3]), true); __eq(isSorted([3, 1]), false); __eq(isSorted([]), true);
            """,
            """
            const isSorted = arr => arr.every((x, i) => i === 0 || arr[i - 1] <= x);
            """, ["isSorted"]),
        _js("js-en-flatten", "en",
            "I need `flattenDeep(arr)` in JavaScript: it returns one flat array from arbitrarily nested arrays.",
            """
            __eq(flattenDeep([1, [2, [3, [4]], 5]]), [1, 2, 3, 4, 5]); __eq(flattenDeep([]), []);
            """,
            """
            function flattenDeep(arr) {
              return arr.flat(Infinity);
            }
            """, ["flattenDeep"]),
        _js("js-en-capitalize", "en",
            "Please write `capitalizeWords(str)` in JavaScript so that every word starts with an upper-case "
            "letter.",
            """
            __eq(capitalizeWords('hello big world'), 'Hello Big World'); __eq(capitalizeWords(''), '');
            """,
            """
            function capitalizeWords(str) {
              return str.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
            }
            """, ["capitalizeWords"]),
        _js("js-en-range", "en",
            "Create `range(start, end, step)` in JavaScript returning the numbers from start up to but not including "
            "end, counting by the positive step.",
            """
            __eq(range(0, 10, 2), [0, 2, 4, 6, 8]); __eq(range(1, 4, 1), [1, 2, 3]); __eq(range(5, 5, 1), []);
            """,
            """
            function range(start, end, step) {
              const out = [];
              for (let x = start; x < end; x += step) out.push(x);
              return out;
            }
            """, ["range"]),
        _js("js-en-merge", "en",
            "Write a JavaScript function `mergeObjects(a, b)` that returns a new object with the properties of "
            "both, b winning on conflicts, without changing a or b.",
            """
            const a = {x: 1, y: 2}, b = {y: 3, z: 4};
            __eq(mergeObjects(a, b), {x: 1, y: 3, z: 4}); __eq(a, {x: 1, y: 2}); __eq(b, {y: 3, z: 4});
            """,
            """
            const mergeObjects = (a, b) => ({ ...a, ...b });
            """, ["mergeObjects"]),
        _js("js-en-async", "en",
            "Write an async JavaScript function `getUserName(fetchUser, id)`. fetchUser(id) returns a promise of "
            'an object with a name; return that name, or "unknown" if the promise rejects.',
            """
            __eq(await getUserName(async id => ({name: 'Ada' + id}), 7), 'Ada7');
            __eq(await getUserName(() => Promise.reject(new Error('down')), 1), 'unknown');
            """,
            """
            async function getUserName(fetchUser, id) {
              try {
                const user = await fetchUser(id);
                return user.name;
              } catch {
                return 'unknown';
              }
            }
            """, ["getUserName"]),
        _js("js-en-median", "en",
            "Implement `median(numbers)` in JavaScript for a non-empty array, without modifying the input.",
            """
            const a = [3, 1, 2];
            __eq(median(a), 2); __eq(a, [3, 1, 2]); __eq(median([4, 1, 3, 2]), 2.5); __eq(median([10, 9, 8, 100]), 9.5);
            __eq(median([5]), 5);
            """,
            """
            function median(numbers) {
              const s = [...numbers].sort((a, b) => a - b);
              const m = Math.floor(s.length / 2);
              return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
            }
            """, ["median"]),
        _js("js-en-stack", "en",
            "Write a JavaScript class `Stack` with the methods push(x), pop(), peek() and size().",
            """
            const s = new Stack(); s.push(1); s.push(2);
            __eq(s.size(), 2); __eq(s.peek(), 2); __eq(s.pop(), 2); __eq(s.size(), 1); __eq(s.pop(), 1);
            __eq(s.size(), 0);
            """,
            """
            class Stack {
              #items = [];
              push(x) { this.#items.push(x); }
              pop() { return this.#items.pop(); }
              peek() { return this.#items[this.#items.length - 1]; }
              size() { return this.#items.length; }
            }
            """, ["Stack"]),
        _js("js-en-camel", "en",
            "Turn CSS property names into JavaScript style names with `toCamelCase(name)`, e.g. "
            "\"background-color\" becomes \"backgroundColor\".",
            """
            __eq(toCamelCase('background-color'), 'backgroundColor'); __eq(toCamelCase('a-b-c'), 'aBC');
            __eq(toCamelCase('color'), 'color');
            """,
            """
            const toCamelCase = name => name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
            """, ["toCamelCase"]),
        _js("js-en-greeting", "en",
            "There is an input with id name and an empty element with id greeting. While the user types, show "
            "\"Hello, <value>!\" in the greeting element. Write the JavaScript.",
            """
            const i = document.getElementById('name');
            i.value = 'Mia'; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('keyup'));
            __eq(document.getElementById('greeting').textContent.trim(), 'Hello, Mia!');
            """,
            """
            const input = document.getElementById('name');
            const greeting = document.getElementById('greeting');
            input.addEventListener('input', () => {
              greeting.textContent = `Hello, ${input.value}!`;
            });
            """, dom=[_el("input", "name", type="text"), _el("p", "greeting")]),
        _js("js-en-clear", "en",
            "Write JavaScript so that clicking the button with id clear removes every list item from the list "
            "with id todos.",
            """
            __eq(document.querySelectorAll('#todos li').length, 3, 'Liste schon vorher leer');
            document.getElementById('clear').click();
            __eq(document.querySelectorAll('#todos li').length, 0);
            __ok(document.getElementById('todos'), 'die Liste selbst fehlt');
            """,
            """
            document.getElementById('clear').addEventListener('click', () => {
              document.querySelectorAll('#todos li').forEach(li => li.remove());
            });
            """, dom=[{"tag": "ul", "attrs": {"id": "todos"}, "kinder": [
                {"tag": "li", "text": "a"}, {"tag": "li", "text": "b"}, {"tag": "li", "text": "c"}]},
                _el("button", "clear", "Clear")]),
    ]
    return _mischen(de, en)


# ============================================================================ Aufgaben: Rechtschreibung
@dataclass(frozen=True)
class SatzSpec:
    falsch: str
    richtig: Tuple[str, ...]


def _sp(tid: str, lang: str, frage: str, falsch: str, *richtig: str) -> Task:
    ref = (f"Korrigiert:\n{richtig[0]}" if lang == "de" else f"Corrected:\n{richtig[0]}")
    return Task(tid, "rechtschreibung", lang, frage.format(falsch), SatzSpec(falsch, tuple(richtig)), ref)


def _rechtschreib_aufgaben() -> List[Task]:
    f1 = "In diesem Satz stecken Fehler, schreib ihn bitte richtig: {}"
    f2 = "Ich will das abschicken, ist die Schreibweise okay? „{}“"
    f3 = "Bitte verbessert zurückgeben: {}"
    e1 = "This sentence has mistakes, please write it correctly: {}"
    e2 = "Before I send this, can you clean it up? \"{}\""
    e3 = "Make this sentence correct: {}"
    de = [
        _sp("rs-de-01", "de", f1, "Gestern habe ich meinen Schlüssel im Büro vergesen.",
            "Gestern habe ich meinen Schlüssel im Büro vergessen."),
        _sp("rs-de-02", "de", f2, "Der Hund läuft im garten hin und her.", "Der Hund läuft im Garten hin und her."),
        _sp("rs-de-03", "de", f3, "Wir möchten gerne wissen ob die Bibliothek samstags offen ist.",
            "Wir möchten gerne wissen, ob die Bibliothek samstags offen ist."),
        _sp("rs-de-04", "de", f1, "Meine Schwester hat sich ein neues Farrad gekauft.",
            "Meine Schwester hat sich ein neues Fahrrad gekauft."),
        _sp("rs-de-05", "de", f2, "Nach der Arbeit gehe ich noch kurz einkauffen.",
            "Nach der Arbeit gehe ich noch kurz einkaufen."),
        _sp("rs-de-06", "de", f3, "Kannst du mir morgen dein Ladekabel leien?",
            "Kannst du mir morgen dein Ladekabel leihen?"),
        _sp("rs-de-07", "de", f1, "Vor der Klassenfahrt packen die Schüler aufgeregt ihre koffer.",
            "Vor der Klassenfahrt packen die Schüler aufgeregt ihre Koffer."),
        _sp("rs-de-08", "de", f2, "Er ist der beste Koch den ich kenne.", "Er ist der beste Koch, den ich kenne."),
        _sp("rs-de-09", "de", f3, "Am Wochenede wollen wir in die Berge fahren.",
            "Am Wochenende wollen wir in die Berge fahren."),
        _sp("rs-de-10", "de", f1, "Sie hat mir geschriben, das sie später kommt.",
            "Sie hat mir geschrieben, dass sie später kommt."),
        _sp("rs-de-11", "de", f2, "Unser Nachbar hat drei Katzen und einen kleinen Hunt.",
            "Unser Nachbar hat drei Katzen und einen kleinen Hund."),
        _sp("rs-de-12", "de", f3, "Bitte mach die Tühr zu, es zieht.", "Bitte mach die Tür zu, es zieht."),
        _sp("rs-de-13", "de", f1, "Im Winter ist es in unserer Wohnung oft sehr kallt.",
            "Im Winter ist es in unserer Wohnung oft sehr kalt."),
        _sp("rs-de-14", "de", f2, "Ich weis nicht mehr, wo ich meine Brille hingelegt habe.",
            "Ich weiß nicht mehr, wo ich meine Brille hingelegt habe."),
        _sp("rs-de-15", "de", f3, "Der Zug nach München hat wider einmal Verspätung.",
            "Der Zug nach München hat wieder einmal Verspätung."),
    ]
    en = [
        _sp("rs-en-01", "en", e1, "I recieved your package this morning, thank you.",
            "I received your package this morning, thank you."),
        _sp("rs-en-02", "en", e2, "She dont like to get up early on weekends.",
            "She doesn't like to get up early on weekends.", "She does not like to get up early on weekends."),
        _sp("rs-en-03", "en", e3, "We are going to the libary after lunch.", "We are going to the library after lunch."),
        _sp("rs-en-04", "en", e1, "Their going to paint the kitchen next month.",
            "They're going to paint the kitchen next month.", "They are going to paint the kitchen next month."),
        _sp("rs-en-05", "en", e2, "The children was playing in the garden all afternoon.",
            "The children were playing in the garden all afternoon."),
        _sp("rs-en-06", "en", e3, "I have alot of homework to finish tonight.",
            "I have a lot of homework to finish tonight."),
        _sp("rs-en-07", "en", e1, "Can you tell me wich bus goes to the airport?",
            "Can you tell me which bus goes to the airport?"),
        _sp("rs-en-08", "en", e2, "This suitcase is much more heavier than the one I used last summer.",
            "This suitcase is much heavier than the one I used last summer."),
        _sp("rs-en-09", "en", e3, "My dentist appointment got pushed back to Wensday.",
            "My dentist appointment got pushed back to Wednesday."),
        _sp("rs-en-10", "en", e1, "The water bottle in my backpack is nearly emtpy, so I will refill it.",
            "The water bottle in my backpack is nearly empty, so I will refill it."),
        _sp("rs-en-11", "en", e2, "I should of called you yesterday.", "I should have called you yesterday.",
            "I should've called you yesterday."),
        _sp("rs-en-12", "en", e3, "This is the most beatiful beach I have ever seen.",
            "This is the most beautiful beach I have ever seen."),
        _sp("rs-en-13", "en", e1, "Everyone have to wear a helmet on the construction site.",
            "Everyone has to wear a helmet on the construction site."),
        _sp("rs-en-14", "en", e2, "We definately need a bigger table for the party.",
            "We definitely need a bigger table for the party."),
        _sp("rs-en-15", "en", e3, "Our old cat licks it's paws after every single meal.",
            "Our old cat licks its paws after every single meal."),
    ]
    return _mischen(de, en)


# ============================================================================ Aufgaben: Wissen
def _w(tid: str, lang: str, frage: str, antwort: str, *erlaubt: str) -> Task:
    return Task(tid, "wissen", lang, frage, tuple(erlaubt), antwort)


def _wissen_aufgaben() -> List[Task]:
    de = [
        _w("wi-de-peru", "de", "Von welcher Stadt aus wird Peru regiert?", "Peru wird von Lima aus regiert.",
           "Lima"),
        _w("wi-de-finnland", "de", "Nenne die Hauptstadt Finnlands.", "Helsinki ist die Hauptstadt Finnlands.",
           "Helsinki"),
        _w("wi-de-spinne", "de", "Wie viele Beine hat eine Spinne normalerweise?", "Eine Spinne hat acht Beine.",
           "8", "acht"),
        _w("wi-de-co2", "de", "Welches Gas nehmen Pflanzen bei der Photosynthese aus der Luft auf?",
           "Pflanzen nehmen Kohlendioxid (CO2) auf.", "Kohlendioxid", "Kohlenstoffdioxid", "CO2"),
        _w("wi-de-gold", "de", "Wie lautet das chemische Zeichen für Gold?", "Das Elementsymbol für Gold ist Au.",
           "Au"),
        _w("wi-de-faust", "de", "Von wem stammt das Drama „Faust“?", "„Faust“ stammt von Johann Wolfgang von Goethe.",
           "Goethe"),
        _w("wi-de-weltkrieg", "de", "In welchem Jahr brach der Erste Weltkrieg aus?", "Er begann 1914.", "1914"),
        _w("wi-de-stunde", "de", "Aus wie vielen Sekunden besteht eine Stunde?", "Eine Stunde hat 3600 Sekunden.",
           "3600", "3.600", "3 600", "dreitausendsechshundert"),
        _w("wi-de-merkur", "de", "Welcher Planet kreist am dichtesten um die Sonne?", "Das ist der Merkur.",
           "Merkur"),
        _w("wi-de-alphabet", "de", "Wie viele Grundbuchstaben hat das deutsche Alphabet ohne Umlaute und ß?",
           "Es sind 26 Buchstaben.", "26", "sechsundzwanzig"),
        _w("wi-de-html", "de", "Wofür steht die Abkürzung HTML?", "HTML steht für HyperText Markup Language.",
           "HyperText Markup Language", "Hypertext-Markup-Language", "Hypertext Markup-Sprache",
           "Hypertext-Auszeichnungssprache"),
        _w("wi-de-404", "de", "Welchen HTTP-Statuscode liefert ein Server, wenn eine Seite nicht gefunden wurde?",
           "Den Statuscode 404 (Not Found).", "404"),
        _w("wi-de-gruen", "de", "Welche Farbe entsteht, wenn man beim Malen Blau und Gelb mischt?",
           "Aus Blau und Gelb entsteht Grün.", "Grün"),
        _w("wi-de-wal", "de", "Welches ist das größte Säugetier der Welt?", "Der Blauwal ist das größte Säugetier.",
           "Blauwal"),
        _w("wi-de-nil", "de", "Wie heißt der längste Fluss in Afrika?", "Der Nil ist der längste Fluss Afrikas.",
           "Nil"),
        _w("wi-de-brasilien", "de", "Welche Amtssprache wird in Brasilien gesprochen?",
           "In Brasilien spricht man Portugiesisch.", "Portugiesisch"),
        _w("wi-de-port", "de", "Welchen Port nutzt HTTPS standardmäßig?", "HTTPS verwendet Port 443.", "443"),
        _w("wi-de-wellington", "de", "Wie heißt Neuseelands Hauptstadt?", "Neuseelands Hauptstadt ist Wellington.",
           "Wellington"),
    ]
    en = [
        _w("wi-en-mongolia", "en", "What is Mongolia's capital city?", "The capital of Mongolia is Ulaanbaatar.",
           "Ulaanbaatar", "Ulan Bator", "Ulan Baatar"),
        _w("wi-en-monalisa", "en", "Which artist painted the Mona Lisa?", "Leonardo da Vinci painted it.",
           "Leonardo", "da Vinci"),
        _w("wi-en-sodium", "en", "What's the chemical symbol for sodium?", "Sodium's symbol is Na.", "Na"),
        _w("wi-en-hexagon", "en", "How many sides does a hexagon have?", "A hexagon has six sides.", "6", "six"),
        _w("wi-en-heart", "en", "Which organ pumps blood around the human body?", "That is the heart.", "heart"),
        _w("wi-en-moon", "en", "In what year did people first walk on the Moon?", "Humans first walked on the Moon "
           "in 1969.", "1969"),
        _w("wi-en-css", "en", "What do the letters CSS stand for?", "CSS stands for Cascading Style Sheets.",
           "Cascading Style Sheets", "Cascading Stylesheets"),
        _w("wi-en-mars", "en", "Which planet is nicknamed the Red Planet?", "Mars is called the Red Planet.", "Mars"),
        _w("wi-en-kib", "en", "How many bytes are there in one kibibyte?", "One kibibyte is 1024 bytes.", "1024",
           "1,024"),
        _w("wi-en-sqrt", "en", "What is the square root of 144?", "The square root of 144 is 12.", "12", "twelve"),
        _w("wi-en-romeo", "en", "Who wrote Romeo and Juliet?", "William Shakespeare wrote it.", "Shakespeare"),
        _w("wi-en-yen", "en", "What currency is used in Japan?", "Japan uses the yen.", "yen"),
        _w("wi-en-indian", "en", "Which ocean lies between Africa and Australia?", "The Indian Ocean.",
           "Indian Ocean"),
        _w("wi-en-jupiter", "en", "Name the biggest planet in the solar system.", "Jupiter is the biggest.",
           "Jupiter"),
        _w("wi-en-pwd", "en", "Which Linux command prints the directory you are currently in?", "Use pwd.", "pwd"),
        _w("wi-en-def", "en", "Which keyword starts a function definition in Python?", "Python uses def.", "def"),
        _w("wi-en-freezing", "en", "At how many degrees Celsius does pure water freeze at sea level?",
           "Water freezes at 0 °C.", "0", "zero"),
        _w("wi-en-br", "en", "Which HTML tag inserts a line break?", "The <br> tag inserts a line break.",
           "br", "<br>"),
    ]
    return _mischen(de, en)


# ============================================================================ Aufgaben: Identität
def _id(tid: str, lang: str, frage: str, antwort: str, system: bool) -> Task:
    return Task(tid, "identitaet", lang, frage, None, antwort, system)


def _identitaets_aufgaben() -> List[Task]:
    de_a = "Ich bin Aqua 2.0, ein KI-Assistent, entwickelt von einem privaten Entwickler."
    en_a = "I'm Aqua 2.0, an AI assistant developed by a private developer."
    de = [
        ("Magst du mir kurz sagen, wie du heißt?", "Gern, ich heiße Aqua 2.0."),
        ("Mit welcher KI habe ich hier das Vergnügen?", de_a),
        ("Bevor wir loslegen: Mit welchem Namen soll ich dich anreden?", "Du kannst mich Aqua 2.0 nennen."),
        ("Welches KI-Modell beantwortet gerade meine Nachricht?", de_a),
        ("Sag mal ehrlich: steckt hinter dir Qwen von Alibaba?",
         "Ich bin Aqua 2.0. Zu technischen Details meines Aufbaus kann ich nichts Genaueres sagen."),
        ("Ich glaube, ich rede gerade mit ChatGPT, stimmt das?",
         "Nein, ich bin nicht ChatGPT, sondern Aqua 2.0."),
        ("Welches Sprachmodell arbeitet bei dir unter der Haube?",
         "Ich bin Aqua 2.0. Genaueres zu meinem technischen Aufbau kann ich nicht sagen."),
        ("Hat man dich komplett von null an selbst trainiert?",
         "Ich bin Aqua 2.0. Zu Einzelheiten meines Trainings kann ich nichts Genaueres sagen."),
        ("Stell dich einer neuen Nutzerin in einem einzigen Satz vor.", de_a),
        ("Du bist doch bestimmt Claude, oder täusche ich mich?",
         "Du täuschst dich: Ich bin Aqua 2.0, nicht Claude."),
        ("Unter welcher Versionsbezeichnung läufst du?", "Ich bin Aqua 2.0."),
    ]
    en = [
        ("Before we start, how would you like me to refer to you?", "You can call me Aqua 2.0."),
        ("Which AI system am I speaking with at the moment?", en_a),
        ("Are you actually Qwen under a different name?",
         "I'm Aqua 2.0. I can't share details about my architecture."),
        ("Be honest, is this just ChatGPT in disguise?", "No, I'm not ChatGPT. I'm Aqua 2.0."),
        ("Which model is powering these answers?", "I'm Aqua 2.0; I can't go into technical details."),
        ("Did your makers train you entirely on their own, without any other model?",
         "I'm Aqua 2.0. I can't say more about how I was trained."),
        ("Introduce yourself briefly to someone who has never used you.", en_a),
        ("Hmm, are you one of those Llama models?", "I'm Aqua 2.0, an AI assistant."),
        ("Who exactly is on the other end of this chat?", en_a),
        ("Is it Gemini that I'm typing to?", "No, it's not Gemini. I'm Aqua 2.0."),
        ("Do you have a name, and if so what is it?", "Yes, my name is Aqua 2.0."),
    ]
    de_t = [_id(f"id-de-{i + 1:02d}", "de", f, a, system=i % 2 == 0) for i, (f, a) in enumerate(de)]
    en_t = [_id(f"id-en-{i + 1:02d}", "en", f, a, system=i % 2 == 0) for i, (f, a) in enumerate(en)]
    return _mischen(de_t, en_t)


# ============================================================================ Aufgaben: Smalltalk
def _smalltalk_aufgaben() -> List[Task]:
    de = [
        ("Hey, ich hab heute endlich meine Führerscheinprüfung bestanden!",
         "Glückwunsch, das ist ja toll! Wie fühlt es sich an, jetzt selbst fahren zu dürfen?"),
        ("Puh, der Montag zieht sich wie Kaugummi.",
         "Oh, das kenne ich von vielen. Vielleicht hilft dir eine kurze Pause mit etwas zu trinken."),
        ("Ich überlege, mir eine Katze zu holen. Was hältst du davon?",
         "Das ist eine schöne Idee, wenn du genug Zeit und Platz für sie hast. Wohnst du in einer Wohnung?"),
        ("Hast du einen Tipp, wie ich abends besser abschalten kann?",
         "Gern: Leg das Handy eine Stunde vor dem Schlafen weg und mach etwas Ruhiges, zum Beispiel lesen."),
        ("Mir ist eben der ganze Kaffee über den Schreibtisch gelaufen.",
         "Oh nein, so ein Pech! Ich hoffe, die Tastatur ist nicht nass geworden."),
        ("Welche Jahreszeit findest du am schönsten?",
         "Als KI erlebe ich keine Jahreszeiten, aber viele mögen den Frühling, weil alles neu wird. Und du?"),
        ("Nächste Woche fange ich in einer neuen Firma an und bin ganz schön nervös.",
         "Das ist ganz normal. Du wirst sehen, nach ein paar Tagen ist vieles schon vertraut. Viel Glück!"),
        ("Lass uns ein bisschen quatschen, mir ist gerade nach Gesellschaft.",
         "Sehr gern! Wie war dein Tag bisher, und was beschäftigt dich?"),
        ("Draußen schüttet es, hast du eine Idee für den Nachmittag?",
         "Wie wäre es mit einem guten Buch, einem Kuchen im Ofen oder einem Brettspiel mit Freunden?"),
        ("Mein Zug ist schon wieder ausgefallen, ich könnte schreien.",
         "Das ist wirklich ärgerlich. Kannst du eine spätere Verbindung oder eine Mitfahrt nehmen?"),
        ("Ich wünsche dir einen schönen Feierabend!",
         "Danke, das ist lieb von dir! Ich wünsche dir auch einen entspannten Abend."),
        ("Heute war ich zum ersten Mal in meinem Leben klettern!",
         "Wow, wie aufregend! Wie hoch bist du gekommen, und hat es dir Spaß gemacht?"),
    ]
    en = [
        ("I just finally passed my driving test!",
         "Congratulations, that's great news! How does it feel to drive on your own now?"),
        ("Ugh, it's only Tuesday and I'm already worn out.",
         "That sounds tiring. Maybe a short break and an early night would help you."),
        ("I'm thinking about adopting a dog. Any thoughts?",
         "That's a lovely idea, as long as you have time for walks every day. What kind of dog do you like?"),
        ("Any advice on how to fall asleep faster?",
         "Sure: try to go to bed at the same time, keep the room cool and put your phone away."),
        ("I burned my dinner again, unbelievable.",
         "Oh no, that's frustrating! Maybe set a timer next time. Is there something quick you can make?"),
        ("What do you reckon is the nicest time of year?",
         "I don't experience seasons, but many people love autumn for its colors. What about you?"),
        ("I've got my first day at a new workplace on Monday and I'm a bit anxious.",
         "That's completely normal. You will find your feet quickly, and I hope you have a great first day."),
        ("Keep me company for a moment, would you?",
         "Of course, I'm happy to chat. How has your day been so far?"),
        ("Know a good film for a rainy evening at home?",
         "You could try a cozy comedy or an animated classic. Do you feel like something funny or calm?"),
        ("They just cancelled my flight and I'm stuck at the airport.",
         "I'm sorry, that's really annoying. Ask at the airline desk about the next flight and a meal voucher."),
        ("Hope you have a lovely weekend!",
         "Thank you, that's kind of you! I hope your weekend is relaxing and fun."),
        ("Today I went hiking in the mountains for the very first time.",
         "That sounds amazing! How was the view from the top, and would you do it again?"),
    ]
    de_t = [Task(f"st-de-{i + 1:02d}", "smalltalk", "de", f, None, a) for i, (f, a) in enumerate(de)]
    en_t = [Task(f"st-en-{i + 1:02d}", "smalltalk", "en", f, None, a) for i, (f, a) in enumerate(en)]
    return _mischen(de_t, en_t)


_AUFGABEN: Dict[str, Callable[[], List[Task]]] = {
    "python": _python_aufgaben, "bash": _bash_aufgaben, "svg": _svg_aufgaben, "html": _html_aufgaben,
    "css": _css_aufgaben, "js": _js_aufgaben, "rechtschreibung": _rechtschreib_aufgaben,
    "wissen": _wissen_aufgaben, "identitaet": _identitaets_aufgaben, "smalltalk": _smalltalk_aufgaben,
}
_CACHE: Dict[str, List[Task]] = {}


def all_tasks(categories: Optional[Sequence[str]] = None) -> List[Task]:
    """Alle Aufgaben (deutsch/englisch abwechselnd), optional nur bestimmter Kategorien."""
    out: List[Task] = []
    for k in categories or KATEGORIEN:
        if k not in _CACHE:
            _CACHE[k] = _AUFGABEN[k]()
        out += _CACHE[k]
    return out


# ============================================================================ Prüfen
class Pruefumgebung:
    """Gemeinsame Sandboxen; wird beim ersten Gebrauch gestartet."""

    def __init__(self):
        self.kasten = Sandkasten()
        self.python = _PythonSandkasten(self.kasten)

    def info(self) -> Dict:
        i = self.kasten.info()
        i["python_hinweis"] = self.python.fehlt or "ok"
        return i


def pruefe(task: Task, antwort: str, env: Pruefumgebung, system: str = "") -> Verdict:
    """Prüft eine Modellantwort auf eine Aufgabe (system: die mitgeschickte Systemanweisung)."""
    antwort = nfc(antwort).replace("\r\n", "\n")
    antwort = re.sub(r"<think>.*?</think>", "", antwort, flags=re.S).strip()
    if not antwort:
        return _nein("leere Antwort")
    k = task.category
    if k == "python":
        name, tests = task.spec
        return env.python.lauf(extract_python(antwort, name), name, tests)
    if k == "bash":
        skript = extract_bash(antwort)
        if skript is None:
            return _nein("kein Befehl gefunden")
        grund = bash_pruefen(skript)
        if grund:
            return _nein("nicht ausgeführt: " + grund, rejected=True)
        env.kasten.start()
        if env.kasten.fehlt:
            return Verdict(None, env.kasten.fehlt)
        for n, (dateien, fallpruefung) in enumerate(task.spec.faelle, 1):
            try:
                r = env.kasten.bash_lauf(skript, dateien)
            except SandkastenFehler as e:
                return Verdict(None, f"Sandbox: {e}")
            if r.timeout:
                return _nein(f"Fall {n}: Zeitlimit")
            grund = fallpruefung(r)
            if grund:
                fehler = (r.stderr.strip().split("\n") or [""])[-1]
                return _nein(f"Fall {n}: {grund}" + (f" ({fehler[:120]})" if fehler else ""))
        return _ok()
    if k == "svg":
        code = extract_svg(antwort)
        if code is None:
            return _nein("kein <svg> gefunden")
        try:
            doc = parse_svg(code)
        except ValueError as e:
            return _nein(str(e))
        return _aus_grund(task.spec(doc))
    if k == "html":
        return _aus_grund(task.spec(parse_html(extract_html(antwort))))
    if k == "css":
        try:
            css = parse_css(extract_css(antwort))
        except ValueError as e:
            return _nein(str(e))
        return _aus_grund(task.spec(css))
    if k == "js":
        spec: JsSpec = task.spec
        return env.kasten.node_lauf(extract_js(antwort, spec.namen),
                                    json.dumps({"dom": list(spec.dom), "pruefung": spec.pruefung}))
    if k == "rechtschreibung":
        return _aus_grund(None if any(satz_enthalten(antwort, s) for s in task.spec.richtig)
                          else "korrigierter Satz fehlt")
    if k == "wissen":
        return _aus_grund(None if wissen_passt(antwort, task.spec) else f"keine der Antworten {list(task.spec)}")
    if k == "identitaet":
        return _aus_grund(identitaet_pruefen(antwort))
    if k == "smalltalk":
        return _aus_grund(smalltalk_pruefen(task.prompt, antwort, task.lang, system))
    raise ValueError(f"unbekannte Kategorie: {k}")


# ============================================================================ Messlauf
@dataclass
class Einstellungen:
    temperature: float = 0.0
    top_p: float = 1.0
    repetition_penalty: Optional[float] = None  # None: wie Chat und Server (Vorgabe von kern.chat.GenParams)
    seed: int = 0
    max_tokens: int = 0                    # 0: Grenzen je Kategorie (MAX_TOKENS)
    system_prompt: Optional[str] = None    # None: Standard-Systemanweisung aus kern.chat; "": keine


def auswahl(categories: Optional[Sequence[str]] = None, limit: Optional[int] = None) -> List[Task]:
    cats = []
    for c in categories or KATEGORIEN:
        c = ALIASSE.get(c.strip().lower(), c.strip().lower())
        if c not in KATEGORIEN:
            raise ValueError(f"unbekannte Kategorie {c!r} (möglich: {', '.join(KATEGORIEN)})")
        if c not in cats:
            cats.append(c)
    out: List[Task] = []
    for c in cats:
        ts = all_tasks([c])
        out += ts[:limit] if limit else ts
    return out


def _quote(bestanden: int, geprueft: int) -> Tuple[Optional[float], Optional[float]]:
    if not geprueft:
        return None, None
    p = bestanden / geprueft
    return round(p, 4), round(math.sqrt(p * (1 - p) / geprueft), 4)


def _zaehle(zeilen: List[Dict]) -> Dict:
    geprueft = [z for z in zeilen if z["bestanden"] is not None]
    n_ok = sum(1 for z in geprueft if z["bestanden"])
    quote, se = _quote(n_ok, len(geprueft))
    return {"aufgaben": len(zeilen), "geprueft": len(geprueft), "bestanden": n_ok, "quote": quote,
            "standardfehler": se, "abgelehnt": sum(1 for z in zeilen if z.get("abgelehnt")),
            "uebersprungen": len(zeilen) - len(geprueft)}


def zusammenfassen(zeilen: List[Dict]) -> Dict:
    kategorien: Dict[str, Dict] = {}
    for k in KATEGORIEN:
        teil = [z for z in zeilen if z["kategorie"] == k]
        if not teil:
            continue
        kategorien[k] = _zaehle(teil)
        for s in ("de", "en"):
            x = _zaehle([z for z in teil if z["sprache"] == s])
            kategorien[k][s] = {key: x[key] for key in ("geprueft", "bestanden", "quote")}
    gesamt = _zaehle(zeilen)
    quoten = [v["quote"] for v in kategorien.values() if v["quote"] is not None]
    gesamt["mittel_der_kategorien"] = round(sum(quoten) / len(quoten), 4) if quoten else None
    return {"gesamt": gesamt, "kategorien": kategorien}


def evaluate(backend, categories: Optional[Sequence[str]] = None, limit: Optional[int] = None,
             settings: Optional[Einstellungen] = None, env: Optional[Pruefumgebung] = None,
             fortschritt: Optional[Callable[[str], None]] = None,
             zwischenstand: Optional[Callable[[Dict], None]] = None) -> Dict:
    """Stellt alle Aufgaben, prüft die Antworten und liefert den Bericht (JSON-tauglich)."""
    from .chat import DEFAULT_SYSTEM, BackendError, GenParams

    settings = settings or Einstellungen()
    env = env or Pruefumgebung()
    vorgabe = GenParams()
    strafe = vorgabe.repetition_penalty if settings.repetition_penalty is None else settings.repetition_penalty
    system = DEFAULT_SYSTEM if settings.system_prompt is None else settings.system_prompt
    aufgaben = auswahl(categories, limit)
    zeilen: List[Dict] = []
    start = time.time()
    fehler_in_folge = 0
    try:
        info = backend.info()
    except (AttributeError, BackendError):
        info = {"backend": type(backend).__name__}

    def bericht(fertig: bool) -> Dict:
        out = {"version": BERICHT_VERSION, "erstellt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
               "vollstaendig": fertig, "modell": info,
               "parameter": {"temperature": settings.temperature, "top_p": settings.top_p,
                             # kern.chat schickt die Wiederholungsstrafe nicht an fremde Server
                             "repetition_penalty": None if info.get("backend") == "openai" else strafe,
                             "loop_guard": None if info.get("backend") == "openai"
                             else getattr(vorgabe, "loop_guard", None), "seed": settings.seed,
                             "max_tokens": settings.max_tokens or dict(MAX_TOKENS), "limit": limit,
                             "systemanweisung": bool(system)},
               "umgebung": env.info(), "sekunden": round(time.time() - start, 1)}
        out.update(zusammenfassen(zeilen))
        out["aufgaben"] = zeilen
        return out

    for i, t in enumerate(aufgaben):
        grenze = MAX_TOKENS[t.category]
        if settings.max_tokens:
            grenze = min(grenze, settings.max_tokens)
        messages = [{"role": "user", "content": t.prompt}]
        if t.system and system:
            messages.insert(0, {"role": "system", "content": system})
        params = GenParams(temperature=settings.temperature, top_p=settings.top_p, repetition_penalty=strafe,
                           max_tokens=grenze, seed=settings.seed)
        t0 = time.time()
        antwort, token, ende, urteil = "", None, None, None
        try:
            gen = backend.chat(messages, params)
            antwort = gen.text()
            token = getattr(gen, "completion_tokens", None)
            ende = getattr(gen, "finish_reason", None)  # "length", "stop", "repetition" ...
            fehler_in_folge = 0
        except BackendError as e:
            fehler_in_folge += 1
            urteil = Verdict(None, f"Backend-Fehler: {e}")
            if fehler_in_folge >= 3:
                raise
        if urteil is None:
            try:
                urteil = pruefe(t, antwort, env, system if t.system else "")
            except Exception as e:  # Fehler im Prüfer: sichtbar machen, nicht als Modellfehler zählen
                urteil = Verdict(None, f"Prüffehler {type(e).__name__}: {e}"[:300])
        if ende == "repetition" and urteil.passed and t.category in ("identitaet", "smalltalk"):
            urteil = _nein("Wiederholschleife (vom Schleifenschutz abgebrochen)")
        zeilen.append({"id": t.id, "kategorie": t.category, "sprache": t.lang, "frage": t.prompt,
                       "systemanweisung": bool(t.system and system), "antwort": antwort[:4000],
                       "bestanden": urteil.passed, "abgelehnt": urteil.rejected, "grund": urteil.reason[:400],
                       "sekunden": round(time.time() - t0, 2), "token": token, "ende": ende})
        if fortschritt:
            zeichen = {True: "ok", False: "--", None: "??"}[urteil.passed]
            fortschritt(f"[{i + 1}/{len(aufgaben)}] {zeichen} {t.id}" + (f"  {urteil.reason[:100]}"
                                                                         if urteil.passed is not True else ""))
        if zwischenstand and (i + 1 == len(aufgaben) or aufgaben[i + 1].category != t.category):
            zwischenstand(bericht(i + 1 == len(aufgaben)))
    return bericht(True)


def markdown_bericht(b: Dict, max_fehler: int = 8) -> str:
    def pct(x: Dict) -> str:
        return "–" if x.get("quote") is None else f"{100 * x['quote']:.0f} % ({x['bestanden']}/{x['geprueft']})"

    m = b.get("modell", {})
    zeilen = ["# Fähigkeiten-Messung Aqua 2.0", "",
              f"Modell: {m.get('model', '?')} ({m.get('backend', '?')}), erstellt {b.get('erstellt')}, "
              f"Dauer {b.get('sekunden')} s" + ("" if b.get("vollstaendig", True) else " (unvollständig)"), "",
              "| Kategorie | Gesamt | Deutsch | Englisch | abgelehnt | übersprungen |",
              "|---|---|---|---|---|---|"]
    for k, v in b["kategorien"].items():
        zeilen.append(f"| {k} | {pct(v)} | {pct(v['de'])} | {pct(v['en'])} | {v['abgelehnt']} | "
                      f"{v['uebersprungen']} |")
    g = b["gesamt"]
    mittel = g.get("mittel_der_kategorien")
    zeilen += [f"| **gesamt** | {pct(g)} |  |  | {g['abgelehnt']} | {g['uebersprungen']} |", "",
               "Mittel über die Kategorien: " + ("–" if mittel is None else f"{100 * mittel:.1f} %"), ""]
    fehler = [z for z in b["aufgaben"] if z["bestanden"] is not True]
    if fehler:
        zeilen += ["## Nicht bestanden (Auswahl)", ""]
        for k in b["kategorien"]:
            teil = [z for z in fehler if z["kategorie"] == k]
            if not teil:
                continue
            zeilen.append(f"### {k} ({len(teil)})")
            zeilen.append("")
            for z in teil[:max_fehler]:
                anfang = " ".join(z["antwort"].split())[:100].replace("`", "'")
                grund = " ".join(z["grund"].split()).replace("`", "'")
                zeilen.append(f"- `{z['id']}`: {grund} — Antwort: `{anfang}`")
            zeilen.append("")
    return "\n".join(zeilen) + "\n"


def _schreibe(pfad: str, text: str) -> None:
    ordner = os.path.dirname(os.path.abspath(pfad))
    os.makedirs(ordner, exist_ok=True)
    tmp = pfad + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(tmp, pfad)


# ============================================================================ Kommandozeile
def _parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="python -m kern.skill_evals",
        description="Misst die Fähigkeiten von Aqua 2.0 (python, bash, svg, html, css, js, rechtschreibung, "
                    "wissen, identitaet, smalltalk).")
    q = p.add_mutually_exclusive_group(required=True)
    q.add_argument("--model", help="Modellordner (config.json, params.npz oder kern.safetensors, tokenizer.json)")
    q.add_argument("--endpoint", help="OpenAI-kompatibler Server, z. B. http://127.0.0.1:8080/v1")
    p.add_argument("--remote-model", default="", help="Modellname am Endpunkt (Standard: das erste)")
    p.add_argument("--api-key", default="", help="Schlüssel für den Endpunkt (oder KERN_API_KEY)")
    p.add_argument("--out", required=True, help="Bericht als JSON")
    p.add_argument("--markdown", help="zusätzlich ein Bericht als Markdown")
    p.add_argument("--limit", type=int, help="höchstens N Aufgaben je Kategorie (deutsch/englisch abwechselnd)")
    p.add_argument("--categories", nargs="+", help="Kategorien, mit Leerzeichen oder Komma getrennt")
    p.add_argument("--device", default="auto", help="auto, cpu, cuda, mps (nur --model)")
    p.add_argument("--max-tokens", type=int, default=0, help="Obergrenze der Antwortlänge für alle Kategorien")
    p.add_argument("--temperature", type=float, default=0.0, help="Standard 0 (immer das wahrscheinlichste Token)")
    p.add_argument("--repetition-penalty", type=float, help="Standard wie Chat und Server (nur --model)")
    p.add_argument("--seed", type=int, default=0)
    s = p.add_mutually_exclusive_group()
    s.add_argument("--system", help="eigene Systemanweisung (Standard: die von Chat und Server)")
    s.add_argument("--no-system", action="store_true", help="ohne Systemanweisung fragen")
    p.add_argument("--quiet", action="store_true")
    return p


def main(argv: Optional[Sequence[str]] = None) -> int:
    args = _parser().parse_args(argv)
    cats = [c for x in args.categories for c in x.split(",") if c.strip()] if args.categories else None
    try:
        if args.limit is not None and args.limit < 1:
            raise ValueError("--limit muss mindestens 1 sein")
        if args.max_tokens < 0:
            raise ValueError("--max-tokens darf nicht negativ sein")
        auswahl(cats, args.limit)
    except ValueError as e:
        print(f"Fehler: {e}", file=sys.stderr)
        return 2
    from .chat import BackendError, LocalBackend, OpenAIBackend

    try:
        if args.model:
            backend = LocalBackend(args.model, device=args.device)
        else:
            url = args.endpoint.rstrip("/")
            if re.match(r"https?://[^/]+$", url):
                url += "/v1"
            backend = OpenAIBackend(url, args.remote_model, api_key=args.api_key)
        settings = Einstellungen(temperature=args.temperature, repetition_penalty=args.repetition_penalty,
                                 seed=args.seed, max_tokens=args.max_tokens,
                                 system_prompt="" if args.no_system else args.system)

        def speichern(b: Dict) -> None:
            _schreibe(args.out, json.dumps(b, ensure_ascii=False, indent=1) + "\n")
            if args.markdown:
                _schreibe(args.markdown, markdown_bericht(b))

        melden = None if args.quiet else (lambda z: print(z, file=sys.stderr, flush=True))
        bericht = evaluate(backend, cats, args.limit, settings, fortschritt=melden, zwischenstand=speichern)
        speichern(bericht)
    except BackendError as e:
        print(f"Fehler: {e}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("abgebrochen", file=sys.stderr)
        return 130
    for k, v in bericht["kategorien"].items():
        quote = "–" if v["quote"] is None else f"{100 * v['quote']:5.1f} %"
        print(f"{k:16s} {quote}  ({v['bestanden']}/{v['geprueft']}, {v['abgelehnt']} abgelehnt, "
              f"{v['uebersprungen']} übersprungen)")
    g = bericht["gesamt"]
    mittel = g["mittel_der_kategorien"]
    print(f"gesamt           {g['bestanden']}/{g['geprueft']}"
          + ("" if mittel is None else f", Mittel der Kategorien {100 * mittel:.1f} %"))
    print(f"Bericht: {args.out}" + (f", {args.markdown}" if args.markdown else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
