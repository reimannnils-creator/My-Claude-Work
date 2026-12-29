"""Fortgeschrittene Shell- und Bash-Aufgaben (Deutsch + Englisch) für das Chat-Training.

Ergänzt kern.shell_basics um alles, was über die Grundbefehle hinausgeht: robuste Skripte
(set -euo pipefail und seine Fallen, trap, mktemp, getopts mit Hilfe-Text, Funktionen mit
local und Rückgabewerten), Parameter-Expansion, Arrays, Here-Docs, Prozess-Substitution,
null-getrennte Dateilisten, awk/sed/grep/sort/join/paste/comm, jq, Systemverwaltung (cron,
systemd, Logrotation, Benutzer, Umgebungsvariablen), SSH, Backups, curl, Fehlersuche
(fehlerhaftes Skript -> Ursache -> korrigiertes Skript), POSIX sh gegenüber Bash, nützliche
Einzeiler und vollständige Skripte.

Aufbau einer Aufgabe wie in shell_basics:
- 3-5 deutsche und 3-5 englische Fragen (auch locker oder klein geschrieben),
- ein oder mehrere Code-Blöcke mit Sprachangabe (bash, sh, ini, text, json),
- danach 1-3 Sätze Erklärung; bei der Fehlersuche steht zuerst kurz die Ursache,
- optional Nachfragen mit eigener, ebenfalls korrekter Antwort.

Sprachabhängige Teile im Code (Meldungen, Kommentare, manche Dateinamen) stehen als
«deutsch§englisch»; _lang() wählt beim Erzeugen die passende Seite. Gefährliche Befehle
(rm -rf, --delete, sed -i, find -delete) stehen nie ohne Warnung und sichere Variante da.

Geprüft wird alles in tests/test_shell_advanced.py: bash -n, sh -n/dash -n, shellcheck (falls
vorhanden) und das tatsächliche Ausführen der Skripte und Einzeiler mit Testdaten.
"""
from __future__ import annotations

import random
import re
from dataclasses import dataclass, replace
from typing import Dict, List, Sequence, Tuple

SOURCE = "shell_advanced"
FOLLOW_SHARE = 0.10    # Anteil der Gespräche mit einer Nachfrage als zweitem Nutzerzug
CODE_TAGS = ("bash", "sh", "ini", "text", "json")

_MARK = re.compile(r"«([^«»§]*)§([^«»§]*)»")


def _lang(text: str, lang: str) -> str:
    """Ersetzt «deutsch§englisch» durch die Seite der gewünschten Sprache."""
    return _MARK.sub(lambda m: m.group(1 if lang == "de" else 2), text)


Block = Tuple[str, str, str]   # (Sprachangabe, Code, Zwischenzeile «de§en» oder "")


def _render(blocks: Sequence[Block], expl: str, lang: str, intro: str = "") -> str:
    parts: List[str] = []
    if intro:
        parts.append(intro.strip())
    for tag, code, label in blocks:
        assert tag in CODE_TAGS, tag
        if label:
            parts.append(_lang(label, lang) + ":")
        parts.append(f"```{tag}\n{_lang(code.strip(chr(10)), lang)}\n```")
    parts.append(expl.strip())
    return "\n\n".join(parts)


@dataclass(frozen=True)
class FollowUp:
    """Nachfrage zu einer Aufgabe ("Und rekursiv?") mit fertiger Antwort je Sprache."""
    q_de: str
    q_en: str
    a_de: str
    a_en: str

    def question(self, lang: str) -> str:
        return self.q_de if lang == "de" else self.q_en

    def answer(self, lang: str) -> str:
        return self.a_de if lang == "de" else self.a_en


@dataclass(frozen=True)
class Task:
    """Eine Shell-Aufgabe: Frage-Varianten und je eine korrekte Antwort pro Sprache."""
    id: str
    kind: str                  # "befehl", "skript" oder "fehlersuche"
    category: str
    q_de: Tuple[str, ...]
    q_en: Tuple[str, ...]
    a_de: str
    a_en: str
    follow: Tuple[FollowUp, ...] = ()

    def questions(self, lang: str) -> Tuple[str, ...]:
        return self.q_de if lang == "de" else self.q_en

    def answer(self, lang: str) -> str:
        return self.a_de if lang == "de" else self.a_en


_TASKS: List[Task] = []
_CAT = ["allgemein"]


def _kat(name: str) -> None:
    """Setzt die Kategorie für die folgenden Aufgaben."""
    _CAT[0] = name


def _blocks(code, tag: str) -> List[Block]:
    """Ein Code-String oder eine Liste von (tag, code[, label])."""
    if isinstance(code, str):
        return [(tag, code, "")]
    out = []
    for b in code:
        out.append((b[0], b[1], b[2] if len(b) > 2 else ""))
    return out


def _follow(follow) -> Tuple[FollowUp, ...]:
    """Nachfragen als (frage_de, frage_en, code, erkl_de, erkl_en[, tag])."""
    fus = []
    for f in follow:
        fq_de, fq_en, fcode, fde, fen = f[:5]
        tag = f[5] if len(f) > 5 else "bash"
        bl = _blocks(fcode, tag)
        fus.append(FollowUp(fq_de, fq_en, _render(bl, fde, "de"), _render(bl, fen, "en")))
    return tuple(fus)


def _add(kind: str, tid: str, q_de: Sequence[str], q_en: Sequence[str], code, de: str, en: str,
         follow=(), tag: str = "bash", intro_de: str = "", intro_en: str = "") -> None:
    bl = _blocks(code, tag)
    _TASKS.append(Task(tid, kind, _CAT[0], tuple(q_de), tuple(q_en),
                       _render(bl, de, "de", intro_de), _render(bl, en, "en", intro_en), _follow(follow)))


def _c(tid, q_de, q_en, code, de, en, follow=(), tag="bash"):
    """Aufgabe mit einem Befehl, einigen Befehlen oder einer Konfiguration."""
    _add("befehl", tid, q_de, q_en, code, de, en, follow, tag)


def _s(tid, q_de, q_en, code, de, en, follow=(), tag="bash"):
    """Aufgabe mit einem vollständigen Skript (erste Zeile ist der Shebang)."""
    _add("skript", tid, q_de, q_en, code, de, en, follow, tag)


def _fix(tid, lead_de, lead_en, broken, cause_de, cause_en, fixed, de, en, follow=(), tag="bash"):
    """Fehlersuche: Die Fragen enthalten das fehlerhafte Skript, die Antwort nennt zuerst die
    Ursache und zeigt dann den korrigierten Code. Ist broken leer, steht in der Frage nur der Text
    (z. B. eine Fehlermeldung)."""
    def q(lead: str, lang: str) -> str:
        if not broken:
            return lead
        return f"{lead}\n\n```{tag}\n{_lang(broken.strip(chr(10)), lang)}\n```"
    q_de = [q(x, "de") for x in lead_de]
    q_en = [q(x, "en") for x in lead_en]
    _add("fehlersuche", tid, q_de, q_en, fixed, de, en, follow, tag, cause_de, cause_en)



# ============================================================================ Robuste Skripte
_kat("robust")

_s("sete_pitfalls",
   ["Welche Fallen gibt es bei set -e?",
    "Warum bricht mein Skript trotz set -e nicht ab, obwohl ein Befehl fehlschlägt?",
    "wann greift set -e nicht",
    "set -e und ((i++)) – warum endet mein Skript plötzlich?",
    "Was muss ich bei set -euo pipefail beachten?"],
   ["What are the pitfalls of set -e?",
    "Why doesn't set -e stop my script even though a command fails?",
    "when does set -e not trigger",
    "set -e and ((i++)), why does my script suddenly exit?",
    "What do I need to watch out for with set -euo pipefail?"],
   r"""
#!/bin/bash
set -euo pipefail

# «1) In Bedingungen greift -e nicht: Ein Fehler hier beendet das Skript nicht.§1) -e does not apply in conditions: a failure here does not end the script.»
if ! grep -q "admin" users.txt; then
    echo "«kein admin gefunden§no admin found»"
fi

# «2) ((count++)) liefert Status 1, wenn count vorher 0 war, und beendet das Skript; so ist es sicher:§2) ((count++)) returns status 1 when count was 0 and ends the script; this form is safe:»
count=0
count=$((count + 1))

# «3) local var=$(befehl) verschluckt den Fehler, deshalb erst deklarieren, dann zuweisen.§3) local var=$(command) hides the failure, so declare first, then assign.»
read_config() {
    local content
    content=$(cat "$1")
    printf '%s\n' "$content"
}
read_config settings.conf

# «4) grep liefert 1, wenn es nichts findet; ohne || true bricht -e hier ab.§4) grep returns 1 when it finds nothing; without || true, -e exits here.»
errors=$(grep -c "ERROR" app.log || true)
echo "«Fehler im Log:§Errors in log:» $errors (count=$count)"
""",
   "`set -e` greift nicht in Bedingungen von `if`, `while`, `&&` und `||` und auch nicht in Funktionen, die aus "
   "einer solchen Bedingung aufgerufen werden. Die häufigsten Fallen sind `((count++))` bei 0, `local var=$(...)`, "
   "das den Exit-Code überdeckt, und `grep`, das „nichts gefunden“ mit Code 1 meldet.",
   "`set -e` does not apply in the conditions of `if`, `while`, `&&` and `||`, nor in functions called from such a "
   "condition. The most common traps are `((count++))` at 0, `local var=$(...)`, which hides the exit code, and "
   "`grep`, which reports \"nothing found\" with code 1.",
   follow=[("Und wie erhöhe ich einen Zähler sicher?", "And how do I increment a counter safely?",
            r"""
count=$((count + 1))
# «Ebenfalls sicher:§Also safe:»
# (( count += 1 )) || true
# : $(( count++ ))
""",
            "Jede der drei Formen erhöht `count`, ohne dass `set -e` bei einem Ergebnis von 0 abbricht. Am klarsten ist "
            "die erste, weil eine Zuweisung immer Status 0 hat.",
            "Each of the three forms increments `count` without `set -e` exiting when the result is 0. The first one is "
            "the clearest because an assignment always has status 0.")])

_s("pipefail_sigpipe",
   ["Warum bricht mein Skript mit pipefail bei | head -n 1 ab?",
    "exit code 141 bei einer pipe mit head",
    "pipefail und head: Skript endet ohne Fehlermeldung",
    "Was bedeutet Exit-Code 141 in Bash?"],
   ["Why does my script exit with pipefail on | head -n 1?",
    "exit code 141 with a pipe into head",
    "pipefail and head: script ends without an error message",
    "What does exit code 141 mean in bash?"],
   r"""
#!/bin/bash
set -euo pipefail

# «Kann mit 141 (SIGPIPE) abbrechen, weil head nach einer Zeile endet:§Can fail with 141 (SIGPIPE) because head stops after one line:»
# first=$(seq 1 1000000 | head -n 1)

# «Sicher: Der Leser verarbeitet die ganze Eingabe.§Safe: the reader consumes the whole input.»
first=$(seq 1 1000000 | awk 'NR == 1')
echo "$first"
""",
   "Mit `pipefail` zählt jeder Teil der Pipe: Endet `head` nach der ersten Zeile, bekommt `seq` beim Weiterschreiben "
   "das Signal SIGPIPE und endet mit 141 (128 + 13), worauf `set -e` das Skript beendet. Lass den Leser die ganze "
   "Eingabe lesen, z. B. mit `awk 'NR == 1'`, oder hänge `|| true` an, wenn der Abbruch des Schreibers egal ist.",
   "With `pipefail` every part of the pipe counts: when `head` stops after the first line, `seq` gets SIGPIPE on "
   "its next write and exits with 141 (128 + 13), and `set -e` ends the script. Let the reader consume the whole "
   "input, e.g. with `awk 'NR == 1'`, or append `|| true` when the writer being cut off doesn't matter.")

_s("nounset_optional",
   ["Wie nutze ich optionale Argumente, wenn set -u aktiv ist?",
    "$1: unbound variable – was kann ich tun?",
    "set -u: prüfen, ob eine Variable gesetzt ist",
    "unbound variable fehler bei optionalem argument"],
   ["How do I use optional arguments when set -u is on?",
    "$1: unbound variable, what can I do?",
    "set -u: check whether a variable is set",
    "unbound variable error with an optional argument"],
   r"""
#!/bin/bash
set -euo pipefail

name="${1:-}"              # «leer statt Abbruch, wenn $1 fehlt§empty instead of an error if $1 is missing»
if [[ -z "$name" ]]; then
    echo "«Benutzung:§Usage:» $0 NAME [«ZIEL§TARGET»]" >&2
    exit 2
fi
target="${2:-/tmp}"

if [[ -v DEBUG ]]; then    # «ist DEBUG gesetzt, auch wenn leer?§is DEBUG set, even if empty?»
    echo "«Debug-Modus aktiv§Debug mode on»"
fi
echo "$name -> $target"
""",
   "Mit `set -u` bricht jeder Zugriff auf eine ungesetzte Variable ab; `${1:-}` liefert stattdessen einen leeren "
   "String und `${2:-/tmp}` einen Standardwert. `[[ -v DEBUG ]]` prüft, ob die Variable überhaupt gesetzt ist, ohne "
   "sie auszuwerten (ab Bash 4.2).",
   "With `set -u`, any access to an unset variable aborts; `${1:-}` returns an empty string instead and "
   "`${2:-/tmp}` a default value. `[[ -v DEBUG ]]` checks whether the variable is set at all without expanding it "
   "(bash 4.2 or later).")

_s("trap_err_lineno",
   ["Wie gebe ich bei einem Fehler im Skript die Zeilennummer aus?",
    "trap ERR mit Zeilennummer",
    "Wie sehe ich, welcher Befehl in meinem Skript fehlgeschlagen ist?",
    "bash fehlerbehandlung mit trap err"],
   ["How do I print the line number when my script fails?",
    "trap ERR with line number",
    "How can I see which command in my script failed?",
    "bash error handling with trap err"],
   r"""
#!/bin/bash
set -Eeuo pipefail

on_error() {
    local status=$?
    echo "«Fehler (Code $status) in Zeile $1: $2§Error (code $status) on line $1: $2»" >&2
    exit "$status"
}
trap 'on_error "$LINENO" "$BASH_COMMAND"' ERR

echo "«Starte ...§Starting ...»"
cat «gibt-es-nicht.txt§missing.txt»
echo "«wird nicht mehr erreicht§never reached»"
""",
   "Die ERR-Falle läuft, sobald ein Befehl fehlschlägt; `$LINENO` und `$BASH_COMMAND` werden dank der einfachen "
   "Anführungszeichen erst in diesem Moment ausgewertet. `-E` vererbt die Falle auch an Funktionen, und `exit "
   "\"$status\"` gibt den ursprünglichen Fehlercode weiter.",
   "The ERR trap runs as soon as a command fails; thanks to the single quotes, `$LINENO` and `$BASH_COMMAND` are "
   "only expanded at that moment. `-E` makes functions inherit the trap, and `exit \"$status\"` passes on the "
   "original error code.")

_s("trap_signals",
   ["Wie reagiere ich in einem Skript auf Strg+C und SIGTERM?",
    "signale abfangen bash trap INT TERM",
    "Skript soll bei kill sauber aufräumen",
    "Wie verhindere ich, dass Strg+C Datenmüll hinterlässt?"],
   ["How do I handle Ctrl+C and SIGTERM in a script?",
    "catch signals bash trap INT TERM",
    "script should clean up properly when killed",
    "How do I stop Ctrl+C from leaving junk behind?"],
   r"""
#!/bin/bash
set -euo pipefail

workdir=$(mktemp -d)
cleanup() {
    rm -rf -- "$workdir"
    echo "«Aufgeräumt.§Cleaned up.»"
}
trap cleanup EXIT
trap 'echo "«Abgebrochen (Strg+C).§Interrupted (Ctrl+C).»" >&2; exit 130' INT
trap 'echo "«Beendet (TERM).§Terminated (TERM).»" >&2; exit 143' TERM

echo "«Arbeite in§Working in» $workdir (PID $$)"
for i in {1..30}; do
    echo "«Schritt§Step» $i" > "$workdir/state"
    sleep 1
done
""",
   "Die Fallen für `INT` (Strg+C) und `TERM` (`kill`) geben eine Meldung aus und beenden das Skript mit dem "
   "üblichen Code 128 + Signalnummer; beim `exit` läuft danach automatisch die EXIT-Falle mit dem Aufräumen. "
   "`SIGKILL` (`kill -9`) lässt sich nicht abfangen, dann bleibt der Ordner liegen.",
   "The traps for `INT` (Ctrl+C) and `TERM` (`kill`) print a message and exit with the usual code 128 + signal "
   "number; that `exit` then triggers the EXIT trap, which cleans up. `SIGKILL` (`kill -9`) cannot be caught, so in "
   "that case the folder stays behind.")

_c("mktemp_safe",
   ["Warum sollte ich mktemp statt einer festen Datei in /tmp benutzen?",
    "temporäre datei sicher anlegen bash",
    "mktemp mit eigener namensvorlage",
    "Ist /tmp/meinskript.tmp als Zwischendatei ok?"],
   ["Why should I use mktemp instead of a fixed file in /tmp?",
    "create a temporary file safely in bash",
    "mktemp with a custom template",
    "Is /tmp/myscript.tmp fine as a scratch file?"],
   r"""
tmpfile=$(mktemp "${TMPDIR:-/tmp}/report.XXXXXX")
trap 'rm -f -- "$tmpfile"' EXIT

sort -u data.txt > "$tmpfile"
echo "«Eindeutige Zeilen:§Unique lines:» $(wc -l < "$tmpfile")"
head -n 3 -- "$tmpfile"
""",
   "Ein fester Name wie `/tmp/meinskript.tmp` ist vorhersagbar: Zwei gleichzeitige Läufe überschreiben sich, und "
   "ein anderer Benutzer könnte vorher einen Symlink mit diesem Namen anlegen. `mktemp` ersetzt die `X` durch "
   "Zufallszeichen und legt die Datei mit Rechten `600` an; die Falle löscht sie beim Beenden, auch nach einem Fehler.",
   "A fixed name like `/tmp/myscript.tmp` is predictable: two runs at the same time overwrite each other, and "
   "another user could create a symlink with that name beforehand. `mktemp` replaces the `X`s with random "
   "characters and creates the file with mode `600`; the trap removes it on exit, even after an error.")

_s("getopts_help",
   ["Wie baue ich ein Skript mit getopts, Hilfe-Text (-h) und Pflichtoption?",
    "getopts mit usage funktion und fehlermeldung bei falscher option",
    "Wie gebe ich bei fehlendem Optionswert eine verständliche Fehlermeldung aus?",
    "bash skript mit -h hilfe und optionen mit werten"],
   ["How do I build a script with getopts, a help text (-h) and a required option?",
    "getopts with a usage function and an error for unknown options",
    "How do I show a clear error when an option is missing its value?",
    "bash script with -h help and options that take values"],
   r"""
#!/bin/bash
set -euo pipefail

usage() {
    cat << EOF
«Benutzung§Usage»: ${0##*/} -i «DATEI§FILE» [-o «DATEI§FILE»] [-n «ZAHL§NUMBER»] [-v] [-h]

  -i «DATEI   Eingabedatei (Pflicht)§FILE     input file (required)»
  -o «DATEI   Ausgabedatei (Standard: Terminal)§FILE     output file (default: terminal)»
  -n «ZAHL    Anzahl Zeilen (Standard: 10)§NUMBER   number of lines (default: 10)»
  -v          «ausführliche Meldungen§verbose messages»
  -h          «diese Hilfe anzeigen§show this help»
EOF
}

input=""
output=""
count=10
verbose=0

while getopts ":i:o:n:vh" opt; do
    case $opt in
        i) input=$OPTARG ;;
        o) output=$OPTARG ;;
        n) count=$OPTARG ;;
        v) verbose=1 ;;
        h) usage; exit 0 ;;
        :) echo "«Option -$OPTARG braucht einen Wert.§Option -$OPTARG requires a value.»" >&2; usage >&2; exit 2 ;;
        \?) echo "«Unbekannte Option: -$OPTARG§Unknown option: -$OPTARG»" >&2; usage >&2; exit 2 ;;
    esac
done
shift $((OPTIND - 1))

[[ -n $input ]] || { echo "«-i fehlt.§-i is missing.»" >&2; usage >&2; exit 2; }
[[ $count =~ ^[0-9]+$ ]] || { echo "«-n muss eine Zahl sein.§-n must be a number.»" >&2; exit 2; }
if (( verbose )); then
    echo "«Lese $count Zeilen aus $input§Reading $count lines from $input»" >&2
fi

if [[ -n $output ]]; then
    head -n "$count" -- "$input" > "$output"
else
    head -n "$count" -- "$input"
fi
""",
   "Der führende Doppelpunkt in `\":i:o:n:vh\"` schaltet die eigenen Fehlermeldungen von getopts ab: Bei fehlendem "
   "Wert landet `:` in `opt`, bei unbekannter Option `?`, und `$OPTARG` enthält jeweils den Buchstaben. Fehler "
   "gehen mit Code 2 auf stderr, `-h` gibt die Hilfe aus und beendet mit 0.",
   "The leading colon in `\":i:o:n:vh\"` turns off getopts' own error messages: a missing value puts `:` into "
   "`opt`, an unknown option puts `?`, and `$OPTARG` holds the letter in both cases. Errors go to stderr with code "
   "2, and `-h` prints the help and exits with 0.",
   follow=[("Und lange Optionen wie --help?", "And long options like --help?",
            r"""
while [[ $# -gt 0 ]]; do
    case $1 in
        -h|--help) usage; exit 0 ;;
        -i|--input) input=${2:?«--input braucht einen Wert§--input needs a value»}; shift 2 ;;
        --input=*) input=${1#*=}; shift ;;
        -v|--verbose) verbose=1; shift ;;
        --) shift; break ;;
        -*) echo "«Unbekannte Option:§Unknown option:» $1" >&2; exit 2 ;;
        *) break ;;
    esac
done
""",
            "`getopts` kann nur kurze Optionen, deshalb wertet diese Schleife `$1` selbst mit `case` aus und schiebt "
            "die verarbeiteten Argumente mit `shift` weg. `--input=wert` wird mit `${1#*=}` zerlegt, `--` beendet die "
            "Optionen.",
            "`getopts` only handles short options, so this loop checks `$1` itself with `case` and removes processed "
            "arguments with `shift`. `--input=value` is split with `${1#*=}`, and `--` ends the options.")])

_c("exit_code_table",
   ["Welche Exit-Codes gibt es in Bash und was bedeuten 126, 127 und 130?",
    "exit code 127 was heißt das",
    "Was bedeutet Exit-Code 126?",
    "Exit-Codes über 128 – was steckt dahinter?"],
   ["Which exit codes exist in bash, and what do 126, 127 and 130 mean?",
    "what does exit code 127 mean",
    "What does exit code 126 mean?",
    "exit codes above 128, what's behind them?"],
   r"""
false;                     echo $?    # 1
bash -c 'exit 42';         echo $?    # 42
no_such_cmd 2> /dev/null;  echo $?    # 127 «Befehl nicht gefunden§command not found»
/etc/passwd 2> /dev/null;  echo $?    # 126 «nicht ausführbar§not executable»
sleep 10 &
kill -TERM $!
wait $!;                   echo $?    # 143 = 128 + 15 (SIGTERM)
""",
   "0 heißt Erfolg, 1 ist ein allgemeiner Fehler und 2 meist eine falsche Benutzung; 126 bedeutet „gefunden, aber "
   "nicht ausführbar“ und 127 „Befehl nicht gefunden“. Werte über 128 heißen „durch Signal beendet“: 130 ist "
   "Strg+C (SIGINT, 2) und 143 SIGTERM (15).",
   "0 means success, 1 is a general error and 2 usually wrong usage; 126 means \"found but not executable\" and "
   "127 \"command not found\". Values above 128 mean \"killed by a signal\": 130 is Ctrl+C (SIGINT, 2) and 143 is "
   "SIGTERM (15).")

_c("and_or_not_if",
   ["Ist a && b || c dasselbe wie if-then-else?",
    "warum läuft bei && || der dritte befehl obwohl der erste klappt",
    "Kurzschreibweise && || statt if – geht das gut?",
    "cmd && echo ok || echo fehler – ist das sicher?"],
   ["Is a && b || c the same as if-then-else?",
    "why does the third command run in && || even though the first one succeeded",
    "Shorthand && || instead of if, is that safe?",
    "cmd && echo ok || echo fail, is that reliable?"],
   r"""
# «Falle: c läuft auch, wenn a klappt, aber b fehlschlägt§Trap: c also runs when a succeeds but b fails»
true && false || echo "«c läuft trotzdem§c runs anyway»"

# «Eindeutig mit if:§Unambiguous with if:»
if grep -q "ERROR" app.log; then
    echo "«Fehler im Log§errors in the log»"
else
    echo "«keine Fehler gefunden§no errors found»"
fi
""",
   "Nein: Bei `a && b || c` läuft `c`, wenn `a` **oder** `b` fehlschlägt. Solange `b` nur ein `echo` ist, passiert "
   "das selten, aber sobald `b` scheitern kann, ist `if ...; then ...; else ...; fi` die sichere Form.",
   "No: in `a && b || c`, `c` runs if `a` **or** `b` fails. As long as `b` is just an `echo` that rarely happens, "
   "but as soon as `b` can fail, `if ...; then ...; else ...; fi` is the safe form.")

_s("flock_single_instance",
   ["Wie verhindere ich, dass mein Skript zweimal gleichzeitig läuft?",
    "lockfile in bash mit flock",
    "Cronjob soll nicht doppelt starten, wenn der letzte noch läuft",
    "skript nur einmal gleichzeitig ausführen"],
   ["How do I prevent my script from running twice at the same time?",
    "lock file in bash with flock",
    "Cron job should not start again while the last run is still going",
    "allow only one instance of a script"],
   r"""
#!/bin/bash
set -euo pipefail

lock="${TMPDIR:-/tmp}/«mein-skript§my-script».lock"
exec 9> "$lock"
if ! flock -n 9; then
    echo "«Läuft bereits, Abbruch.§Already running, exiting.»" >&2
    exit 1
fi

echo "«Lock erhalten, arbeite ...§Got the lock, working ...»"
sleep 30
""",
   "`exec 9> \"$lock\"` öffnet die Lock-Datei auf Dateideskriptor 9, und `flock -n 9` versucht, sie exklusiv zu "
   "sperren, ohne zu warten. Die Sperre hält, bis das Skript endet, und verschwindet auch nach einem Absturz von "
   "selbst, anders als eine selbst gebaute „gibt es die Datei schon?“-Prüfung.",
   "`exec 9> \"$lock\"` opens the lock file on file descriptor 9, and `flock -n 9` tries to lock it exclusively "
   "without waiting. The lock lasts until the script ends and is released automatically even after a crash, unlike "
   "a home-made \"does the file exist?\" check.",
   follow=[("Und im Cronjob direkt?", "And directly in the cron job?",
            "flock -n /tmp/backup.lock /usr/local/bin/backup.sh",
            "`flock` kann den Befehl auch selbst starten: Hält schon ein anderer Lauf die Sperre, beendet sich der neue "
            "sofort mit Code 1. So musst du am Skript nichts ändern.",
            "`flock` can also start the command itself: if another run already holds the lock, the new one exits right "
            "away with code 1. That way you don't need to change the script.")])

_c("timeout_command",
   ["Wie breche ich einen Befehl nach einer bestimmten Zeit automatisch ab?",
    "befehl mit zeitlimit ausführen",
    "timeout in einem bash skript",
    "Exit-Code 124 – was bedeutet das?"],
   ["How do I stop a command automatically after a certain time?",
    "run a command with a time limit",
    "timeout in a bash script",
    "exit code 124, what does it mean?"],
   r"""
timeout 2s sleep 10
echo "«Exit-Code:§Exit code:» $?"      # 124 = «Zeitlimit erreicht§time limit reached»

timeout --kill-after=10s 5m ./«langer-job.sh§long-job.sh»
""",
   "`timeout` schickt dem Befehl nach der angegebenen Zeit SIGTERM und endet dann mit Code 124. `--kill-after=10s` "
   "schickt zusätzlich SIGKILL, falls der Befehl sich zehn Sekunden später immer noch nicht beendet hat.",
   "`timeout` sends the command SIGTERM after the given time and then exits with code 124. `--kill-after=10s` also "
   "sends SIGKILL if the command still hasn't stopped ten seconds later.")

_s("wait_job_status",
   ["Wie starte ich Jobs parallel und erkenne, ob einer davon fehlgeschlagen ist?",
    "exit code von hintergrundprozessen auswerten",
    "wait mit pid und rückgabewert",
    "parallele prüfungen, am ende anzahl fehler ausgeben"],
   ["How do I run jobs in parallel and detect whether one of them failed?",
    "get the exit code of background processes",
    "wait with a pid and its return value",
    "parallel checks, print the number of failures at the end"],
   r"""
#!/bin/bash
declare -A pids=()

for host in server1 server2 server3; do
    ./check.sh "$host" > "$host.log" 2>&1 &
    pids[$!]=$host
done

failed=0
for pid in "${!pids[@]}"; do
    if wait "$pid"; then
        echo "OK      ${pids[$pid]}"
    else
        echo "«FEHLER§FAILED»  ${pids[$pid]} (exit $?)"
        failed=$((failed + 1))
    fi
done

echo "«Fehlgeschlagen:§Failed:» $failed"
(( failed == 0 ))
""",
   "`$!` ist die PID des zuletzt gestarteten Hintergrundjobs; das assoziative Array merkt sich dazu den Host. "
   "`wait \"$pid\"` liefert den Exit-Code genau dieses Jobs, und die letzte Zeile lässt das Skript mit 1 enden, "
   "wenn mindestens ein Job fehlgeschlagen ist.",
   "`$!` is the PID of the most recent background job; the associative array stores the host for it. "
   "`wait \"$pid\"` returns the exit code of exactly that job, and the last line makes the script exit with 1 if at "
   "least one job failed.")


# ============================================================================ Funktionen, Variablen, Arrays
_kat("variablen")

_s("function_return_values",
   ["Wie gebe ich aus einer Bash-Funktion einen Wert zurück?",
    "return in bash funktion gibt nur zahlen zurück – wie bekomme ich einen string?",
    "Ergebnis einer Funktion in einer Variablen speichern",
    "Was ist der Unterschied zwischen return und echo in einer Funktion?"],
   ["How do I return a value from a bash function?",
    "return in a bash function only gives numbers, how do I get a string back?",
    "store the result of a function in a variable",
    "What's the difference between return and echo in a function?"],
   r"""
#!/bin/bash
# «1) Ergebnis über die Ausgabe zurückgeben§1) return a result via the output»
to_upper() {
    local text=$1
    printf '%s\n' "${text^^}"
}

# «2) Erfolg oder Fehler über den Exit-Status (0-255)§2) success or failure via the exit status (0-255)»
is_port() {
    local p=$1
    [[ $p =~ ^[0-9]+$ ]] && (( p >= 1 && p <= 65535 ))
}

# «3) In eine Variable des Aufrufers schreiben (Nameref, ab Bash 4.3)§3) write into a variable of the caller (nameref, bash 4.3+)»
split_host_port() {
    local -n host_ref=$1 port_ref=$2
    host_ref=${3%%:*}
    port_ref=${3##*:}
}

name=$(to_upper "«hallo§hello»")
echo "$name"

if is_port 8080; then echo "«8080 ist ein gültiger Port§8080 is a valid port»"; fi
if ! is_port 70000; then echo "«70000 ist kein Port§70000 is not a port»"; fi

host="" port=""
split_host_port host port "example.com:443"
echo "host=$host port=$port"
""",
   "`return` setzt nur den Exit-Status (0 bis 255) und eignet sich für wahr/falsch; Text oder große Zahlen gibst du "
   "mit `printf` aus und holst sie mit `$(...)` ab. Mit `local -n` schreibt eine Funktion direkt in eine Variable, "
   "deren Namen du ihr übergibst, ganz ohne Unter-Shell.",
   "`return` only sets the exit status (0 to 255) and is meant for true/false; text or large numbers are printed "
   "with `printf` and captured with `$(...)`. With `local -n`, a function writes straight into a variable whose name "
   "you pass to it, without a subshell.")

_s("local_scope",
   ["Warum ändert meine Funktion eine Variable außerhalb der Funktion?",
    "lokale variablen in bash funktionen",
    "Was macht local in Bash?",
    "globale variable wird in funktion überschrieben"],
   ["Why does my function change a variable outside the function?",
    "local variables in bash functions",
    "What does local do in bash?",
    "global variable gets overwritten inside a function"],
   r"""
#!/bin/bash
counter=10

without_local() {
    counter=0              # «überschreibt die globale Variable§overwrites the global variable»
}

with_local() {
    local counter=0        # «gilt nur hier und in Funktionen, die von hier aufgerufen werden§only valid here and in functions called from here»
    counter=$((counter + 5))
    echo "«in der Funktion:§inside the function:» $counter"
}

with_local
echo "«nach with_local:§after with_local:» $counter"
without_local
echo "«nach without_local:§after without_local:» $counter"
""",
   "In Bash sind Variablen standardmäßig global, auch wenn sie in einer Funktion gesetzt werden. `local` legt eine "
   "eigene Variable an, die beim Verlassen der Funktion verschwindet; die Ausgabe ist hier 5, 10 und dann 0.",
   "In bash, variables are global by default, even when they are set inside a function. `local` creates a separate "
   "variable that disappears when the function returns; the output here is 5, 10 and then 0.")

_s("array_slices",
   ["Wie schneide ich ein Array, lösche Elemente und verbinde es zu einem String?",
    "array elemente löschen und neu nummerieren bash",
    "letztes element eines arrays bash",
    "array mit komma verbinden bash"],
   ["How do I slice an array, delete elements and join it into a string?",
    "delete array elements and renumber them in bash",
    "last element of an array in bash",
    "join an array with commas in bash"],
   r"""
#!/bin/bash
files=("a.txt" "b c.txt" "d.txt" "e.txt")

echo "«Anzahl§Count»: ${#files[@]}"
echo "«Elemente 1 und 2§Elements 1 and 2»: ${files[*]:1:2}"
echo "«Letztes§Last»: ${files[-1]}"
echo "«Indizes§Indices»: ${!files[*]}"

unset 'files[0]'           # «lässt eine Lücke: Indizes sind jetzt 1 2 3§leaves a gap: the indices are now 1 2 3»
files=("${files[@]}")      # «neu durchnummerieren: 0 1 2§renumber: 0 1 2»

joined=$(IFS=,; echo "${files[*]}")
echo "«Verbunden§Joined»: $joined"
""",
   "`${files[*]:1:2}` liefert zwei Elemente ab Index 1, `${files[-1]}` das letzte (ab Bash 4.3) und `${!files[*]}` "
   "die Indizes. `unset` hinterlässt eine Lücke, die `files=(\"${files[@]}\")` schließt; `\"${files[*]}\"` verbindet "
   "die Elemente mit dem ersten Zeichen von `IFS`, hier einem Komma.",
   "`${files[*]:1:2}` gives two elements starting at index 1, `${files[-1]}` the last one (bash 4.3+) and "
   "`${!files[*]}` the indices. `unset` leaves a gap that `files=(\"${files[@]}\")` closes; `\"${files[*]}\"` joins "
   "the elements with the first character of `IFS`, a comma here.")

_s("mapfile_lines",
   ["Wie lese ich alle Zeilen einer Datei in ein Array?",
    "mapfile readarray beispiel",
    "datei in bash array einlesen",
    "Wie bekomme ich jede Zeile einer Datei als Array-Element?"],
   ["How do I read all lines of a file into an array?",
    "mapfile readarray example",
    "read a file into a bash array",
    "How do I get every line of a file as an array element?"],
   r"""
#!/bin/bash
mapfile -t lines < «namen.txt§names.txt»

echo "«Zeilen§Lines»: ${#lines[@]}"
for i in "${!lines[@]}"; do
    printf '%d: %s\n' "$((i + 1))" "${lines[i]}"
done
""",
   "`mapfile` (auch `readarray`) liest jede Zeile in ein eigenes Element, `-t` entfernt dabei den Zeilenumbruch am "
   "Ende. Leerzeichen innerhalb der Zeilen bleiben erhalten, anders als bei `lines=($(cat datei))`.",
   "`mapfile` (also called `readarray`) reads each line into its own element, and `-t` strips the trailing "
   "newline. Spaces inside the lines are kept, unlike with `lines=($(cat file))`.",
   follow=[("Und die Ausgabe von find mit beliebigen Dateinamen?",
            "And the output of find with arbitrary file names?",
            r"""
mapfile -d '' -t files < <(find . -type f -name '*.log' -print0)
echo "«Gefunden:§Found:» ${#files[@]}"
""",
            "`-d ''` (ab Bash 4.4) trennt an Nullbytes statt an Zeilenumbrüchen, passend zu `find -print0`; so sind auch Namen mit "
            "Leerzeichen oder Zeilenumbrüchen sicher. `< <(...)` hält das Array in der aktuellen Shell.",
            "`-d ''` (bash 4.4+) splits on null bytes instead of newlines, matching `find -print0`, so even names with spaces or "
            "newlines are safe. `< <(...)` keeps the array in the current shell.")])

_s("assoc_word_count",
   ["Wie zähle ich mit einem assoziativen Array, wie oft jedes Wort vorkommt?",
    "wörter zählen mit declare -A",
    "häufigkeit von wörtern in bash ohne awk",
    "worthäufigkeit mit bash dictionary"],
   ["How do I count how often each word occurs using an associative array?",
    "count words with declare -A",
    "word frequency in bash without awk",
    "word frequency with a bash dictionary"],
   r"""
#!/bin/bash
declare -A count=()

while read -r -a words || (( ${#words[@]} > 0 )); do
    for w in "${words[@]}"; do
        w=${w,,}                       # «klein schreiben§lowercase»
        w=${w//[^[:alnum:]]/}          # «Satzzeichen entfernen§strip punctuation»
        [[ -n $w ]] || continue
        count[$w]=$(( ${count[$w]:-0} + 1 ))
    done
done < text.txt

for w in "${!count[@]}"; do
    printf '%s %s\n' "${count[$w]}" "$w"
done | sort -k1,1nr -k2,2 | head -n 10
""",
   "`read -a` zerlegt jede Zeile in ein Array von Wörtern, und `|| (( ${#words[@]} > 0 ))` nimmt auch eine letzte "
   "Zeile ohne Zeilenumbruch mit; `${w,,}` und `${w//[^[:alnum:]]/}` vereinheitlichen Groß- und Kleinschreibung und "
   "entfernen Satzzeichen. Weil die Reihenfolge eines assoziativen Arrays nicht festgelegt ist, sortiert `sort` am "
   "Ende nach Anzahl und bei Gleichstand alphabetisch.",
   "`read -a` splits each line into an array of words, and `|| (( ${#words[@]} > 0 ))` also handles a last line "
   "without a trailing newline; `${w,,}` and `${w//[^[:alnum:]]/}` normalize the case and remove punctuation. Since "
   "the order of an associative array is not defined, `sort` orders the result by count and alphabetically on ties.")

_s("param_expansion_paths",
   ["Wie zerlege ich einen Pfad in Ordner, Name und Endung ohne basename und dirname?",
    "${var%%.*} und ${var##*/} – was ist der Unterschied?",
    "parameter expansion bash beispiele mit pfaden",
    "Was bedeuten #, ##, % und %% bei Bash-Variablen?"],
   ["How do I split a path into folder, name and extension without basename and dirname?",
    "${var%%.*} vs ${var##*/}, what's the difference?",
    "bash parameter expansion examples with paths",
    "What do #, ##, % and %% mean in bash variables?"],
   r"""
#!/bin/bash
path="/home/user/backup/site.2024.tar.gz"
name=${path##*/}

echo "$name"            # site.2024.tar.gz   «alles bis zum letzten / entfernen§remove everything up to the last /»
echo "${path%/*}"       # /home/user/backup  «ab dem letzten / entfernen§remove from the last / on»
echo "${name%%.*}"      # site               «ab dem ersten Punkt entfernen§remove from the first dot on»
echo "${name%.*}"       # site.2024.tar      «nur die letzte Endung entfernen§remove only the last extension»
echo "${name#*.}"       # 2024.tar.gz        «bis zum ersten Punkt entfernen§remove up to the first dot»
echo "${#name}"         # 16                 «Länge§length»
echo "${path//\//:}"    # :home:user:backup:site.2024.tar.gz
""",
   "`#` und `##` entfernen ein Muster am Anfang (kürzester bzw. längster Treffer), `%` und `%%` am Ende. "
   "`${#name}` ist die Länge und `${path//\\//:}` ersetzt jedes `/` durch `:`; mit einem einzelnen `/` würde nur "
   "das erste Vorkommen ersetzt.",
   "`#` and `##` remove a pattern from the start (shortest or longest match), `%` and `%%` from the end. "
   "`${#name}` is the length, and `${path//\\//:}` replaces every `/` with `:`; with a single `/` only the first "
   "occurrence would be replaced.")

_s("param_defaults_advanced",
   ["Was ist der Unterschied zwischen ${var-x} und ${var:-x}?",
    "Was machen ${var:?} und ${var:+} in Bash?",
    "${var:=wert} erklärt",
    "pflichtargument mit fehlermeldung über parameter expansion"],
   ["What's the difference between ${var-x} and ${var:-x}?",
    "What do ${var:?} and ${var:+} do in bash?",
    "${var:=value} explained",
    "required argument with an error message via parameter expansion"],
   r"""
#!/bin/bash
unset a
b=""
c="«wert§value»"

echo "[${a-x}] [${a:-x}]"       # [x] [x]  «a ist nicht gesetzt§a is unset»
echo "[${b-x}] [${b:-x}]"       # [] [x]   «b ist gesetzt, aber leer§b is set but empty»
echo "[${c:+ok}]"               # [ok]     «Alternative nur, wenn c nicht leer ist§alternative only if c is not empty»

: "${PORT:=8080}"               # «setzt PORT, falls leer oder ungesetzt§assigns PORT if it is empty or unset»
echo "PORT=$PORT"

dir="${1:?«Bitte einen Ordner angeben§Please pass a directory»}"
echo "«Ordner:§Directory:» $dir"
""",
   "Ohne Doppelpunkt zählt nur „nicht gesetzt“, mit Doppelpunkt auch „leer“. `:=` weist den Standardwert zusätzlich "
   "zu, `:+` liefert die Alternative nur bei nicht leerem Wert, und `:?` bricht mit der Meldung auf stderr ab; der "
   "Befehl `:` tut nichts und dient nur dazu, die Expansion auszulösen.",
   "Without the colon only \"unset\" counts, with the colon \"empty\" counts too. `:=` also assigns the default, "
   "`:+` gives the alternative only for a non-empty value, and `:?` aborts with the message on stderr; the `:` "
   "command does nothing and only triggers the expansion.")

_s("string_trim",
   ["Wie entferne ich Leerzeichen am Anfang und Ende eines Strings in Bash?",
    "trim funktion bash",
    "whitespace am rand einer variable entfernen",
    "string trimmen ohne sed"],
   ["How do I remove leading and trailing whitespace from a string in bash?",
    "trim function in bash",
    "strip whitespace around a variable",
    "trim a string without sed"],
   r"""
#!/bin/bash
trim() {
    local s=$1
    s="${s#"${s%%[![:space:]]*}"}"     # «Leerraum vorne entfernen§remove leading whitespace»
    s="${s%"${s##*[![:space:]]}"}"     # «Leerraum hinten entfernen§remove trailing whitespace»
    printf '%s' "$s"
}

value="   «Hallo Welt§hello world»  "
echo "[$(trim "$value")]"
""",
   "`${s%%[![:space:]]*}` ist der Leerraum am Anfang, den das äußere `${s#...}` dann abschneidet; die zweite Zeile "
   "macht dasselbe am Ende. Die inneren Anführungszeichen sorgen dafür, dass der Leerraum wörtlich und nicht als "
   "Muster behandelt wird.",
   "`${s%%[![:space:]]*}` is the leading whitespace, which the outer `${s#...}` then cuts off; the second line does "
   "the same at the end. The inner quotes make sure the whitespace is treated literally, not as a pattern.")

_s("args_at_vs_star",
   ["Was ist der Unterschied zwischen \"$@\" und \"$*\"?",
    "argumente mit leerzeichen an andere befehle weitergeben",
    "$@ oder $* benutzen?",
    "Wie reiche ich alle Argumente unverändert an ein anderes Programm weiter?"],
   ["What's the difference between \"$@\" and \"$*\"?",
    "pass arguments with spaces on to other commands",
    "should I use $@ or $*?",
    "How do I pass all arguments unchanged to another program?"],
   r"""
#!/bin/bash
show() { printf '[%s]\n' "$@"; }

echo '"$@":'
show "$@"          # «jedes Argument einzeln§each argument separately»
echo '"$*":'
show "$*"          # «alle zu einem String verbunden§all joined into one string»
""",
   "`\"$@\"` liefert jedes Argument als eigenes Wort, auch wenn es Leerzeichen enthält; damit reichst du Argumente "
   "weiter. `\"$*\"` verbindet alle zu einem einzigen String mit Leerzeichen, und ohne Anführungszeichen werden "
   "beide an Leerzeichen zerlegt, was Argumente wie `\"a b\"` zerstört.",
   "`\"$@\"` gives each argument as its own word, even if it contains spaces; use it to pass arguments on. `\"$*\"` "
   "joins them all into a single string with spaces, and without quotes both are split at spaces, which breaks "
   "arguments like `\"a b\"`.")

_s("declare_options",
   ["Was machen declare -i, -r, -l und -u in Bash?",
    "variable nur lesbar machen bash",
    "konstante in bash anlegen",
    "declare befehl erklärt"],
   ["What do declare -i, -r, -l and -u do in bash?",
    "make a variable read-only in bash",
    "create a constant in bash",
    "declare command explained"],
   r"""
#!/bin/bash
declare -i total=0         # «Ganzzahl: Zuweisungen werden gerechnet§integer: assignments are evaluated»
total="3 + 4"
echo "$total"              # 7

declare -l lower="ÄPFEL"   # «wird klein gespeichert§stored in lowercase»
declare -u upper="text"    # «wird groß gespeichert§stored in uppercase»
echo "$lower $upper"       # äpfel TEXT

readonly CONFIG_DIR="/etc/«meine-app§my-app»"
declare -p CONFIG_DIR      # declare -r CONFIG_DIR="/etc/..."
""",
   "`declare -i` wertet jede Zuweisung arithmetisch aus, `-l` und `-u` wandeln den Wert beim Zuweisen in Klein- "
   "oder Großbuchstaben um. `readonly` (gleich `declare -r`) verhindert spätere Änderungen, und `declare -p` zeigt "
   "Wert und Attribute einer Variablen.",
   "`declare -i` evaluates every assignment arithmetically, and `-l` and `-u` convert the value to lowercase or "
   "uppercase on assignment. `readonly` (same as `declare -r`) prevents later changes, and `declare -p` shows the "
   "value and attributes of a variable.")


# ============================================================================ Ein- und Ausgabe, Here-Docs, Schleifen über Dateien
_kat("eingabe_ausgabe")

_s("heredoc_indent",
   ["Wie rücke ich ein Here-Doc im Skript ein, ohne dass die Einrückung in der Ausgabe landet?",
    "<<- in bash erklärt",
    "here document mit tabs einrücken",
    "heredoc innerhalb von if eingerückt schreiben"],
   ["How do I indent a heredoc in a script without the indentation ending up in the output?",
    "<<- in bash explained",
    "indent a here document with tabs",
    "write an indented heredoc inside an if block"],
   "#!/bin/bash\n"
   "if [[ -n $USER ]]; then\n"
   "\tcat <<- EOF\n"
   "\t«Diese Zeilen sind mit Tabs eingerückt.§These lines are indented with tabs.»\n"
   "\t«Benutzer§User»: $USER\n"
   "\tEOF\n"
   "fi\n",
   "`<<-` entfernt führende **Tabulatoren** aus jeder Zeile und aus der Endmarke, Leerzeichen dagegen nicht. Prüfe "
   "deshalb, dass dein Editor hier echte Tabs einfügt; mit Leerzeichen wird `EOF` nicht erkannt.",
   "`<<-` strips leading **tab characters** from every line and from the end marker, but not spaces. So make sure "
   "your editor inserts real tabs here; with spaces, `EOF` is not recognized.")

_c("here_string",
   ["Was ist ein Here-String (<<<) in Bash?",
    "<<< bash beispiel",
    "variable als eingabe an einen befehl geben ohne echo und pipe",
    "Wie zerlege ich einen String mit read in mehrere Variablen?"],
   ["What is a here string (<<<) in bash?",
    "<<< bash example",
    "pass a variable as input to a command without echo and a pipe",
    "How do I split a string into several variables with read?"],
   r"""
line="2024-05-01 «Anna§Alice» 42"
read -r date name score <<< "$line"
echo "$name: $score ($date)"

wc -w <<< "$line"            # 3
grep -c "$name" <<< "$line"  # 1
""",
   "`<<< \"$line\"` gibt den Inhalt der Variablen als Standardeingabe an den Befehl, ohne `echo` und Pipe. Weil "
   "dabei keine Unter-Shell entsteht, behält `read` die Variablen `date`, `name` und `score` in der aktuellen Shell.",
   "`<<< \"$line\"` feeds the variable's content to the command as standard input, without `echo` and a pipe. Since "
   "no subshell is created, `read` keeps the variables `date`, `name` and `score` in the current shell.")

_c("process_substitution",
   ["Was ist Prozess-Substitution <( ) in Bash?",
    "Wie vergleiche ich die sortierte Ausgabe zweier Dateien ohne Zwischendateien?",
    "diff von zwei befehlsausgaben",
    "<(befehl) erklärt"],
   ["What is process substitution <( ) in bash?",
    "How do I compare the sorted output of two files without temporary files?",
    "diff of two command outputs",
    "<(command) explained"],
   r"""
diff <(sort «liste1.txt§list1.txt») <(sort «liste2.txt§list2.txt»)
""",
   "`<(befehl)` startet den Befehl und übergibt seine Ausgabe wie einen Dateinamen (z. B. `/dev/fd/63`), sodass "
   "Programme wie `diff`, die Dateien erwarten, direkt mit Befehlsausgaben arbeiten. `diff` zeigt Zeilen nur aus der "
   "ersten Liste mit `<` und nur aus der zweiten mit `>`.",
   "`<(command)` runs the command and passes its output like a file name (e.g. `/dev/fd/63`), so programs like "
   "`diff` that expect files can work on command output directly. `diff` marks lines only in the first list with `<` "
   "and lines only in the second with `>`.",
   follow=[("Und in die andere Richtung, also Ausgabe an zwei Befehle?",
            "And the other way round, sending output to two commands?",
            r"""
tee >(grep -c "ERROR" >&2) < app.log | wc -l
""",
            "`>(befehl)` ist eine Datei, deren Inhalt an den Befehl geht: `tee` schickt jede Zeile gleichzeitig an `grep` "
            "und weiter an `wc`. So zählst du in einem Durchgang die Fehlerzeilen (Ausgabe auf stderr) und alle Zeilen.",
            "`>(command)` is a file whose content goes to the command: `tee` sends every line to `grep` and on to `wc` at "
            "the same time. That way you count the error lines (printed to stderr) and all lines in one pass.")])

_s("read_fields_ifs",
   ["Wie lese ich eine Datei mit Doppelpunkt als Trenner Feld für Feld ein, z. B. /etc/passwd?",
    "IFS=: read beispiel",
    "Benutzer mit UID ab 1000 aus /etc/passwd ausgeben",
    "felder mit read und eigenem trennzeichen zerlegen"],
   ["How do I read a colon-separated file field by field, e.g. /etc/passwd?",
    "IFS=: read example",
    "list users with UID 1000 or higher from /etc/passwd",
    "split fields with read and a custom separator"],
   r"""
#!/bin/bash
passwd_file="${1:-/etc/passwd}"

while IFS=: read -r user _ uid _ _ home shell; do
    if (( uid >= 1000 && uid < 65534 )); then
        printf '%-12s %6s  %-20s %s\n' "$user" "$uid" "$home" "$shell"
    fi
done < "$passwd_file"
""",
   "`IFS=:` gilt nur für dieses `read` und teilt jede Zeile an den Doppelpunkten; `_` nimmt Felder auf, die du nicht "
   "brauchst. Die Bedingung lässt Systemkonten (UID unter 1000) und `nobody` (65534) weg.",
   "`IFS=:` applies only to this `read` and splits each line at the colons; `_` takes the fields you don't need. The "
   "condition skips system accounts (UID below 1000) and `nobody` (65534).")

_s("globstar_loop",
   ["Wie gehe ich rekursiv über alle .txt-Dateien ohne find, auch mit Leerzeichen im Namen?",
    "globstar ** in der bash nutzen",
    "rekursives globbing bash",
    "shopt nullglob globstar beispiel"],
   ["How do I loop over all .txt files recursively without find, even with spaces in the names?",
    "globstar ** in bash",
    "recursive globbing in bash",
    "shopt nullglob globstar example"],
   r"""
#!/bin/bash
shopt -s nullglob globstar

for file in **/*.txt; do
    printf '%s: %s «Zeilen§lines»\n' "$file" "$(wc -l < "$file")"
done
""",
   "Mit `globstar` passt `**` auf beliebig viele Unterordner, und `nullglob` sorgt dafür, dass die Schleife gar "
   "nicht läuft, wenn es keine Treffer gibt. Weil `\"$file\"` in Anführungszeichen steht, funktionieren auch Namen "
   "mit Leerzeichen; versteckte Ordner werden ohne `dotglob` übersprungen.",
   "With `globstar`, `**` matches any number of subdirectories, and `nullglob` makes the loop not run at all if "
   "nothing matches. Because `\"$file\"` is quoted, names with spaces work too; hidden folders are skipped unless "
   "you also set `dotglob`.")

_c("find_xargs_grep",
   ["Wie durchsuche ich nur die von find gefundenen Dateien mit grep, auch bei Leerzeichen im Namen?",
    "find und xargs mit grep -l",
    "alle .log dateien finden, die ERROR enthalten",
    "find -print0 mit xargs -0 und grep kombinieren"],
   ["How do I grep only the files that find returns, even with spaces in their names?",
    "find and xargs with grep -l",
    "find all .log files that contain ERROR",
    "find -print0 xargs -0 grep"],
   r"""
find . -type f -name '*.log' -print0 | xargs -0 -r grep -l -- "ERROR"
""",
   "`-print0` und `xargs -0` trennen die Namen mit Nullbytes, damit Leerzeichen und Anführungszeichen in Dateinamen "
   "nichts kaputt machen. `-r` startet grep gar nicht, wenn find nichts findet, und `grep -l` gibt nur die Namen der "
   "passenden Dateien aus.",
   "`-print0` and `xargs -0` separate the names with null bytes so spaces and quotes in file names don't break "
   "anything. `-r` doesn't run grep at all if find finds nothing, and `grep -l` prints only the names of matching "
   "files.")

_c("xargs_parallel",
   ["Wie lasse ich mit xargs mehrere Befehle parallel laufen?",
    "xargs -P beispiel",
    "alle cpu kerne nutzen beim verarbeiten vieler dateien"],
   ["How do I run several commands in parallel with xargs?",
    "xargs -P example",
    "use all CPU cores when processing many files"],
   r"""
find logs -type f -name '*.log' -print0 | xargs -0 -r -P "$(nproc)" -n 1 sha256sum
""",
   "`-P \"$(nproc)\"` startet so viele Prozesse gleichzeitig, wie der Rechner CPU-Kerne hat, und `-n 1` gibt jedem "
   "Prozess genau eine Datei, hier berechnet `sha256sum` je eine Prüfsumme. Die Ausgaben paralleler Jobs können sich "
   "mischen, deshalb eignet sich das vor allem für Befehle mit kurzer oder keiner Ausgabe.",
   "`-P \"$(nproc)\"` runs as many processes at once as the machine has CPU cores, and `-n 1` gives each process "
   "exactly one file, here `sha256sum` computes one checksum each. The output of parallel jobs can get mixed up, so "
   "this works best for commands with short or no output.",
   follow=[("Und wenn der Dateiname mitten im Befehl stehen muss?",
            "And if the file name has to go in the middle of the command?",
            r"""
find . -maxdepth 1 -name '*.csv' -print0 | xargs -0 -r -P 4 -I {} diff -q -- {} /mnt/backup/{}
""",
            "`-I {}` ersetzt `{}` im Befehl durch den jeweiligen Namen und startet für jede Datei einen eigenen Befehl. "
            "`-P 4` lässt bis zu vier Vergleiche gleichzeitig laufen; `diff -q` meldet nur, welche Dateien von der Kopie "
            "abweichen.",
            "`-I {}` replaces `{}` in the command with each name and runs one command per file. `-P 4` runs up to four "
            "comparisons at once; `diff -q` only reports which files differ from the copy.")])

_c("parallel_compress",
   ["viele dateien parallel komprimieren",
    "Wie packe ich viele Logdateien gleichzeitig mit gzip?",
    "gzip auf allen kernen mit xargs"],
   ["compress many files in parallel",
    "How do I gzip lots of log files at once?",
    "parallel gzip with xargs"],
   r"""
find logs -type f -name '*.log' -print0 | xargs -0 -r -P "$(nproc)" -n 1 gzip -9
""",
   "`-P \"$(nproc)\"` startet so viele gzip-Prozesse gleichzeitig, wie der Rechner CPU-Kerne hat, und `-n 1` gibt "
   "jedem genau eine Datei. `gzip` ersetzt jede Datei durch `datei.gz`; mit `-k` behältst du das Original.",
   "`-P \"$(nproc)\"` runs as many gzip processes at once as the machine has CPU cores, and `-n 1` gives each exactly "
   "one file. `gzip` replaces each file with `file.gz`; add `-k` to keep the original.")

_c("script_dir",
   ["Wie finde ich im Skript den Ordner heraus, in dem das Skript selbst liegt?",
    "verzeichnis des skripts ermitteln bash",
    "BASH_SOURCE dirname beispiel",
    "Datei neben dem Skript laden, egal von wo es aufgerufen wird"],
   ["How do I find the folder the script itself lives in?",
    "get the directory of the script in bash",
    "BASH_SOURCE dirname example",
    "load a file next to the script no matter where it is called from"],
   r"""
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source "$script_dir/lib.sh"
""",
   "`${BASH_SOURCE[0]}` ist der Pfad des laufenden Skripts, auch wenn es mit `source` geladen wurde; `cd` und `pwd` "
   "machen daraus einen absoluten Pfad. So findet das Skript `lib.sh` neben sich, egal aus welchem Ordner du es "
   "startest.",
   "`${BASH_SOURCE[0]}` is the path of the running script, even when it was loaded with `source`; `cd` and `pwd` turn "
   "it into an absolute path. That way the script finds `lib.sh` next to itself, no matter which folder you start it "
   "from.")

_c("source_vs_execute",
   ["Was ist der Unterschied zwischen source skript.sh und ./skript.sh?",
    "warum bleiben meine variablen nach dem skript nicht erhalten",
    "punkt befehl . datei in bash",
    "cd im skript wirkt nicht im terminal – warum?"],
   ["What's the difference between source script.sh and ./script.sh?",
    "why don't my variables survive after running a script",
    "the dot command . file in bash",
    "cd in a script doesn't affect my terminal, why?"],
   r"""
./«setze-var.sh§set-var.sh»        # «eigene Shell: Variablen und cd sind danach weg§own shell: variables and cd are gone afterwards»
source «setze-var.sh§set-var.sh»   # «aktuelle Shell: Variablen und cd bleiben erhalten§current shell: variables and cd persist»
. «setze-var.sh§set-var.sh»        # «dasselbe in POSIX-Schreibweise§the same in POSIX notation»
""",
   "`./skript.sh` startet eine neue Shell, deren Variablen und Ordnerwechsel mit ihr enden. `source` (oder `.`) "
   "führt die Befehle in deiner aktuellen Shell aus; so lädst du z. B. Einstellungen oder Funktionen.",
   "`./script.sh` starts a new shell whose variables and directory changes end with it. `source` (or `.`) runs the "
   "commands in your current shell, which is how you load settings or functions, for example.")

_s("exec_tee_log",
   ["Wie leite ich die gesamte Ausgabe eines Skripts zusätzlich in eine Logdatei um?",
    "alle ausgaben und fehler eines skripts mitschreiben",
    "exec > >(tee -a log) erklärt",
    "skript soll auf dem bildschirm und in eine datei schreiben"],
   ["How do I send all output of a script to a log file as well?",
    "log all output and errors of a script",
    "exec > >(tee -a log) explained",
    "script should write to the screen and to a file"],
   r"""
#!/bin/bash
logfile="«skript§script»_$(date +%F).log"
exec > >(tee -a "$logfile") 2>&1

echo "«Start:§Start:» $(date)"
ls /«gibt-es-nicht§does-not-exist»     # «auch die Fehlermeldung landet im Log§the error message goes to the log too»
echo "«Fertig§Done»"
""",
   "`exec > >(tee -a \"$logfile\")` leitet ab dieser Zeile die Ausgabe des ganzen Skripts durch `tee`, das sie "
   "anzeigt und an die Datei anhängt; `2>&1` schickt stderr denselben Weg. Weil `tee` parallel läuft, kann seine "
   "letzte Ausgabe kurz nach dem Skriptende erscheinen.",
   "`exec > >(tee -a \"$logfile\")` sends all further output of the script through `tee`, which shows it and appends "
   "it to the file; `2>&1` sends stderr the same way. Because `tee` runs in parallel, its last output can appear just "
   "after the script ends.")

_s("read_timeout",
   ["Wie frage ich im Skript nach einer Eingabe mit Zeitlimit?",
    "read mit timeout bash",
    "eingabe abfragen, nach 10 sekunden standardwert nehmen",
    "read -t beispiel"],
   ["How do I ask for input with a time limit in a script?",
    "read with a timeout in bash",
    "prompt for input and use a default after 10 seconds",
    "read -t example"],
   r"""
#!/bin/bash
if ! read -r -t 10 -p "«Fortfahren? [j/N] (10 s) §Continue? [y/N] (10 s) »" answer; then
    echo
    answer="n"             # «Zeit abgelaufen oder keine Eingabe§timed out or no input»
fi

case $answer in
    «[jJ]*§[yY]*») echo "«Weiter ...§Continuing ...»" ;;
    *) echo "«Abgebrochen.§Aborted.»" ;;
esac
""",
   "`read -t 10` wartet höchstens zehn Sekunden und liefert danach einen Fehlerstatus, ebenso am Ende der Eingabe. "
   "Das `echo` setzt die Zeile nach der unbeantworteten Frage fort, und `case` behandelt alles außer „j…“ als Nein.",
   "`read -t 10` waits at most ten seconds and then returns a failure status, as it also does at end of input. The "
   "`echo` ends the line after the unanswered prompt, and `case` treats everything except \"y...\" as no.")

_c("read_password",
   ["Wie lese ich ein Passwort ein, ohne dass es im Terminal angezeigt wird?",
    "passwort abfrage bash ohne anzeige",
    "read -s erklärt",
    "versteckte eingabe im skript"],
   ["How do I read a password without showing it in the terminal?",
    "password prompt in bash without echo",
    "read -s explained",
    "hidden input in a script"],
   r"""
read -r -s -p "«Passwort: §Password: »" password
echo
[[ -n $password ]] || { echo "«Leeres Passwort.§Empty password.»" >&2; exit 1; }
""",
   "`-s` schaltet die Anzeige der getippten Zeichen ab, `-r` lässt Backslashes im Passwort unverändert. Das `echo` "
   "danach setzt den Zeilenumbruch, den die unsichtbare Eingabe nicht ausgibt; übergib Passwörter nie als "
   "Argument, weil andere Benutzer Argumente mit `ps` sehen können.",
   "`-s` turns off the display of typed characters, and `-r` keeps backslashes in the password unchanged. The `echo` "
   "afterwards prints the newline that the hidden input doesn't; never pass passwords as arguments, because other "
   "users can see arguments with `ps`.")

_s("printf_table",
   ["Wie gebe ich in Bash eine sauber ausgerichtete Tabelle aus?",
    "printf spalten formatieren bash",
    "tabelle mit dateigrößen und zeilen im terminal",
    "printf %-10s erklärt"],
   ["How do I print a neatly aligned table in bash?",
    "format columns with printf in bash",
    "table of file sizes and line counts in the terminal",
    "printf %-10s explained"],
   r"""
#!/bin/bash
shopt -s nullglob
printf '%-20s %8s %7s\n' "«Datei§File»" "Bytes" "«Zeilen§Lines»"

for f in *.txt; do
    printf '%-20s %8d %7d\n' "$f" "$(wc -c < "$f")" "$(wc -l < "$f")"
done
""",
   "`%-20s` gibt Text linksbündig in 20 Zeichen Breite aus, `%8d` eine Zahl rechtsbündig in 8 Zeichen. Anders als "
   "`echo` wiederholt `printf` das Format für weitere Argumente und verhält sich in allen Shells gleich.",
   "`%-20s` prints text left-aligned in a field 20 characters wide, `%8d` a number right-aligned in 8 characters. "
   "Unlike `echo`, `printf` repeats the format for further arguments and behaves the same in every shell.")

_s("read_two_files",
   ["Wie lese ich zwei Dateien gleichzeitig Zeile für Zeile?",
    "zwei dateien parallel in einer while schleife",
    "dateideskriptor 3 und 4 in bash lesen",
    "Namen und E-Mails aus zwei Dateien zusammenführen"],
   ["How do I read two files line by line at the same time?",
    "two files in parallel in a while loop",
    "read from file descriptors 3 and 4 in bash",
    "combine names and emails from two files"],
   r"""
#!/bin/bash
while IFS= read -r name <&3 && IFS= read -r mail <&4; do
    echo "$name <$mail>"
done 3< «namen.txt§names.txt» 4< «mails.txt§emails.txt»
""",
   "Hinter `done` werden die beiden Dateien auf die Deskriptoren 3 und 4 gelegt, und jedes `read` liest mit `<&3` "
   "bzw. `<&4` aus seiner Datei. Die Schleife endet, sobald eine der Dateien zu Ende ist; `paste` wäre die "
   "Alternative ohne Schleife.",
   "After `done`, the two files are opened on descriptors 3 and 4, and each `read` reads from its file with `<&3` or "
   "`<&4`. The loop stops as soon as one of the files runs out; `paste` would be the alternative without a loop.")

_s("stdin_or_files",
   ["Wie schreibe ich ein Skript, das aus Dateien oder, ohne Argumente, von stdin liest?",
    "skript soll pipe und dateien als eingabe akzeptieren",
    "wie cat: dateien oder standardeingabe lesen",
    "${@:--} erklärt"],
   ["How do I write a script that reads from files or, without arguments, from stdin?",
    "script should accept a pipe or files as input",
    "like cat: read files or standard input",
    "${@:--} explained"],
   r"""
#!/bin/bash
count=0
while IFS= read -r line || [[ -n $line ]]; do
    [[ -n $line ]] && count=$((count + 1))
done < <(cat -- "${@:--}")

echo "«Nicht-leere Zeilen:§Non-empty lines:» $count"
""",
   "`${@:--}` ergibt alle Argumente oder, wenn es keine gibt, ein einzelnes `-`, das für `cat` „Standardeingabe“ "
   "bedeutet. So funktionieren `./zaehlen.sh a.txt b.txt` und `ls | ./zaehlen.sh` gleichermaßen, und "
   "`|| [[ -n $line ]]` zählt auch eine letzte Zeile ohne Zeilenumbruch mit.",
   "`${@:--}` expands to all arguments or, if there are none, to a single `-`, which means \"standard input\" for "
   "`cat`. That way both `./count.sh a.txt b.txt` and `ls | ./count.sh` work, and `|| [[ -n $line ]]` also counts a "
   "last line without a trailing newline.")

_s("colors_if_tty",
   ["Wie gebe ich farbige Meldungen aus, aber nur wenn die Ausgabe ein Terminal ist?",
    "farben im bash skript",
    "rote fehlermeldung im terminal ausgeben",
    "ANSI farben nur im terminal, nicht in logdateien"],
   ["How do I print colored messages, but only when the output is a terminal?",
    "colors in a bash script",
    "print a red error message in the terminal",
    "ANSI colors only in the terminal, not in log files"],
   r"""
#!/bin/bash
if [[ -t 1 ]]; then
    red=$'\e[31m' green=$'\e[32m' reset=$'\e[0m'
else
    red="" green="" reset=""
fi

echo "${green}OK${reset}     «Dienst läuft§service is running»"
echo "${red}«FEHLER§ERROR»${reset} «Festplatte voll§disk full»"
""",
   "`[[ -t 1 ]]` ist nur wahr, wenn die Standardausgabe ein Terminal ist; leitest du in eine Datei um, bleiben die "
   "Farbcodes weg. `$'\\e[31m'` ist die ANSI-Sequenz für Rot und `$'\\e[0m'` setzt die Farbe zurück.",
   "`[[ -t 1 ]]` is only true when standard output is a terminal; when you redirect to a file, the color codes are "
   "left out. `$'\\e[31m'` is the ANSI sequence for red and `$'\\e[0m'` resets the color.")


# ============================================================================ Textverarbeitung: awk
_kat("awk")

_c("awk_sum_column",
   ["Wie summiere ich mit awk die dritte Spalte einer CSV-Datei?",
    "awk summe einer spalte",
    "Spalte in CSV addieren mit awk, Kopfzeile überspringen",
    "summe aller beträge in einer csv mit awk"],
   ["How do I sum the third column of a CSV file with awk?",
    "awk sum of a column",
    "add up a CSV column with awk, skipping the header",
    "total of all amounts in a csv with awk"],
   r"""
LC_ALL=C awk -F, 'NR > 1 { sum += $3 } END { printf "%.2f\n", sum }' sales.csv
""",
   "`-F,` setzt das Komma als Feldtrenner, `NR > 1` überspringt die Kopfzeile, und `sum += $3` addiert die dritte "
   "Spalte; `printf \"%.2f\"` gibt die Summe mit zwei Nachkommastellen aus, während ein einfaches `print` große Werte "
   "auf sechs Stellen rundet (`12345.67` wird zu `12345.7`). `LC_ALL=C` sorgt dafür, dass awk den Punkt als "
   "Dezimaltrenner liest, denn mit deutscher Spracheinstellung macht mawk (Standard unter Debian und Ubuntu) aus "
   "`80.5` sonst `80`.",
   "`-F,` sets the comma as field separator, `NR > 1` skips the header, and `sum += $3` adds up the third column; "
   "`printf \"%.2f\"` prints the sum with two decimal places, while a plain `print` rounds large values to six digits "
   "(`12345.67` becomes `12345.7`). `LC_ALL=C` makes awk read the dot as the decimal point, because under a locale "
   "like German, mawk (the default on Debian and Ubuntu) would otherwise turn `80.5` into `80`.",
   follow=[("Und den Durchschnitt?", "And the average?",
            r"""
LC_ALL=C awk -F, 'NR > 1 { sum += $3; n++ } END { if (n > 0) printf "%.2f\n", sum / n }' sales.csv
""",
            "`n` zählt die Datenzeilen mit, am Ende teilt awk die Summe durch die Anzahl. `if (n > 0)` verhindert eine "
            "Division durch null bei einer leeren Datei, `%.2f` rundet auf zwei Nachkommastellen.",
            "`n` counts the data lines, and at the end awk divides the sum by that count. `if (n > 0)` prevents a "
            "division by zero for an empty file, and `%.2f` rounds to two decimal places.")])

_c("awk_group_sum",
   ["Wie summiere ich mit awk Werte pro Gruppe, z. B. Umsatz pro Kunde?",
    "awk group by summe",
    "summe pro kategorie aus csv mit awk",
    "werte nach erster spalte gruppieren und addieren"],
   ["How do I sum values per group with awk, e.g. revenue per customer?",
    "awk group by sum",
    "sum per category from a csv with awk",
    "group by the first column and add up the values"],
   r"""
LC_ALL=C awk -F, 'NR > 1 { total[$1] += $3 } END { for (k in total) printf "%s,%.2f\n", k, total[k] }' sales.csv | sort
""",
   "`total[$1] += $3` legt für jeden Wert der ersten Spalte einen eigenen Zähler im Array an. Im `END`-Block geht "
   "`for (k in total)` über alle Gruppen und gibt sie als `kunde,summe` mit zwei Nachkommastellen aus; weil diese "
   "Reihenfolge nicht festgelegt ist, sortiert `sort` die Ausgabe. `LC_ALL=C` lässt awk Beträge wie `80.5` auch bei "
   "deutscher Spracheinstellung richtig lesen.",
   "`total[$1] += $3` keeps a separate counter in the array for each value of the first column. In the `END` block, "
   "`for (k in total)` loops over all groups and prints them as `customer,total` with two decimal places; since that "
   "order is not defined, `sort` orders the output. `LC_ALL=C` makes awk read amounts like `80.5` correctly even "
   "under a locale such as German.")

_c("awk_status_codes",
   ["Wie zähle ich mit awk, wie oft jeder HTTP-Statuscode im Access-Log vorkommt?",
    "statuscodes aus nginx log zählen",
    "access log auswerten awk statuscode",
    "wie viele 404 fehler im apache log"],
   ["How do I count how often each HTTP status code appears in an access log with awk?",
    "count status codes in an nginx log",
    "analyze an access log with awk by status code",
    "how many 404 errors are in the apache log"],
   r"""
awk '{ count[$9]++ } END { for (s in count) print s, count[s] }' access.log | sort -k2,2nr
""",
   "Im üblichen Log-Format (Combined) steht der Statuscode in Feld 9; `count[$9]++` zählt jeden Code. `sort -k2,2nr` "
   "sortiert nach der Anzahl in Spalte 2, die häufigsten Codes stehen oben.",
   "In the usual (combined) log format the status code is field 9; `count[$9]++` counts each code. `sort -k2,2nr` "
   "sorts by the count in column 2, with the most frequent codes first.")

_c("awk_filter_rows",
   ["Wie zeige ich mit awk nur Zeilen an, in denen eine Spalte größer als 100 ist?",
    "awk zeilen filtern nach zahlenwert",
    "csv zeilen mit betrag über 100 ausgeben, kopfzeile behalten",
    "awk bedingung auf spalte"],
   ["How do I show only the lines where a column is greater than 100 with awk?",
    "awk filter lines by a numeric value",
    "print csv rows with an amount over 100 and keep the header",
    "awk condition on a column"],
   r"""
awk -F, 'NR == 1 || $3 > 100' sales.csv
""",
   "Ein awk-Programm aus einer reinen Bedingung gibt jede Zeile aus, für die sie wahr ist. `NR == 1 ||` behält "
   "zusätzlich die Kopfzeile; mit `$2 == \"Berlin\"` würdest du stattdessen nach Text filtern.",
   "An awk program that is just a condition prints every line for which it is true. `NR == 1 ||` also keeps the "
   "header; with `$2 == \"Berlin\"` you would filter by text instead.")

_c("awk_last_field",
   ["Wie gebe ich mit awk die letzte oder vorletzte Spalte aus?",
    "awk $NF erklärt",
    "letztes feld einer zeile ausgeben",
    "awk letzte spalte bei unterschiedlich vielen spalten"],
   ["How do I print the last or second-to-last column with awk?",
    "awk $NF explained",
    "print the last field of a line",
    "awk last column when lines have different numbers of columns"],
   r"""
awk '{ print $NF }' «datei.txt§file.txt»
awk 'NF > 1 { print $(NF-1) }' «datei.txt§file.txt»
# «Dateiname aus Pfaden, mit / als Trenner:§File name from paths, with / as separator:» awk -F/ '{ print $NF }' «pfade.txt§paths.txt»
""",
   "`NF` ist die Anzahl der Felder in der aktuellen Zeile, `$NF` also immer das letzte und `$(NF-1)` das vorletzte "
   "Feld, egal wie viele Spalten eine Zeile hat. `NF > 1` überspringt Zeilen mit weniger als zwei Feldern, denn bei "
   "einer Leerzeile wäre `$(NF-1)` das Feld -1, und awk bräche ab. Mit `-F/` wird am Schrägstrich getrennt, so bekommst "
   "du aus jedem Pfad den Dateinamen.",
   "`NF` is the number of fields in the current line, so `$NF` is always the last field and `$(NF-1)` the one before "
   "it, however many columns a line has. `NF > 1` skips lines with fewer than two fields, because on an empty line "
   "`$(NF-1)` would be field -1 and awk would abort. `-F/` splits at slashes, which gives you the file name of each "
   "path.")

_c("awk_change_separator",
   ["Wie ändere ich mit awk das Trennzeichen und die Reihenfolge der Spalten?",
    "awk OFS beispiel",
    "doppelpunkt getrennte datei in csv umwandeln",
    "spalten mit awk umsortieren"],
   ["How do I change the separator and the column order with awk?",
    "awk OFS example",
    "convert a colon-separated file to csv",
    "reorder columns with awk"],
   r"""
awk -F: -v OFS=, '{ print $1, $3, $6 }' /etc/passwd
""",
   "`-F:` liest die Felder am Doppelpunkt, `OFS=,` legt das Komma als Trenner für die Ausgabe fest; die Kommas im "
   "`print` setzen genau diesen Trenner. Die Ausgabe enthält Benutzername, UID und Home-Verzeichnis.",
   "`-F:` splits the fields at colons, and `OFS=,` sets the comma as the output separator; the commas in `print` "
   "insert exactly that separator. The output contains the user name, UID and home directory.")

_c("awk_max_line",
   ["Wie finde ich mit awk die Zeile mit dem größten Wert in einer Spalte?",
    "maximum einer spalte mit awk",
    "größten messwert mit zugehörigem namen ausgeben",
    "awk maximum auch bei negativen zahlen"],
   ["How do I find the line with the largest value in a column using awk?",
    "maximum of a column with awk",
    "print the largest measurement with its name",
    "awk max of a column, even with negative numbers"],
   r"""
LC_ALL=C awk 'NR == 1 || $2 > max { max = $2; line = $0 } END { print line }' «messwerte.txt§measurements.txt»
""",
   "Die erste Zeile setzt den Startwert, danach ersetzt jede Zeile mit größerem Wert in Spalte 2 das bisherige "
   "Maximum samt ganzer Zeile (`$0`). So funktioniert es auch mit negativen Zahlen, was ein Start bei 0 nicht "
   "könnte, und `LC_ALL=C` lässt awk Kommazahlen wie `-2.25` auch bei deutscher Spracheinstellung richtig vergleichen.",
   "The first line sets the starting value; after that, every line with a larger value in column 2 replaces the "
   "current maximum along with the whole line (`$0`). This also works with negative numbers, which starting at 0 "
   "would not, and `LC_ALL=C` makes awk compare decimals like `-2.25` correctly even under a locale such as German.")

_c("awk_unique_keep_order",
   ["Wie entferne ich doppelte Zeilen, ohne die Reihenfolge zu ändern?",
    "duplikate entfernen ohne sortieren",
    "awk '!seen[$0]++' erklärt",
    "uniq ohne sort, erste vorkommen behalten"],
   ["How do I remove duplicate lines without changing the order?",
    "remove duplicates without sorting",
    "awk '!seen[$0]++' explained",
    "uniq without sort, keep first occurrences"],
   r"""
awk '!seen[$0]++' «liste.txt§list.txt»
""",
   "`seen[$0]++` ist beim ersten Auftreten einer Zeile 0, also ist `!seen[$0]++` wahr und die Zeile wird "
   "ausgegeben; danach ist der Zähler größer als 0. Anders als `sort -u` bleibt so die ursprüngliche Reihenfolge "
   "erhalten.",
   "`seen[$0]++` is 0 the first time a line appears, so `!seen[$0]++` is true and the line is printed; after that "
   "the counter is above 0. Unlike `sort -u`, this keeps the original order.")

_c("awk_between_markers",
   ["Wie gebe ich alle Zeilen zwischen zwei Markierungen aus, z. B. zwischen BEGIN und END?",
    "text zwischen zwei mustern ausgeben",
    "awk bereich von muster bis muster",
    "abschnitt aus einer datei herausholen"],
   ["How do I print all lines between two markers, e.g. between BEGIN and END?",
    "print text between two patterns",
    "awk range from pattern to pattern",
    "extract a section from a file"],
   r"""
awk '/^BEGIN$/,/^END$/' «datei.txt§file.txt»
# «Ohne die Markierungszeilen selbst:§Without the marker lines themselves:» awk '/^END$/ { inside = 0 } inside; /^BEGIN$/ { inside = 1 }' «datei.txt§file.txt»
""",
   "Der Bereich `/start/,/ende/` gibt alles von der Startzeile bis einschließlich der Endzeile aus. Die "
   "auskommentierte Variante lässt die Markierungen selbst weg, weil `inside` erst nach der BEGIN-Zeile gesetzt und "
   "vor der END-Zeile wieder gelöscht wird.",
   "The range `/start/,/end/` prints everything from the start line up to and including the end line. The commented "
   "version leaves out the markers themselves, because `inside` is only set after the BEGIN line and cleared again "
   "before the END line.")

_s("awk_report_script",
   ["Schreib ein Skript, das aus einer CSV einen Bericht mit Summe pro Kunde erstellt.",
    "umsatzbericht pro kunde aus csv mit awk",
    "awk bericht mit überschrift und gesamtsumme",
    "Wie erstelle ich aus orders.csv eine Tabelle mit Anzahl und Summe je Kunde?"],
   ["Write a script that builds a report with the total per customer from a CSV.",
    "revenue report per customer from a csv with awk",
    "awk report with a header line and a grand total",
    "How do I turn orders.csv into a table with count and total per customer?"],
   r"""
#!/bin/bash
# «orders.csv: Kunde,Datum,Betrag (erste Zeile ist die Kopfzeile)§orders.csv: customer,date,amount (first line is the header)»
set -euo pipefail
file="${1:-orders.csv}"

printf '%-15s %8s %10s\n' "«Kunde§Customer»" "«Anzahl§Orders»" "«Summe§Revenue»"
export LC_ALL=C        # «Punkt als Dezimaltrenner, auch bei deutscher Spracheinstellung§dot as decimal point, whatever the locale»
awk -F, 'NR > 1 { total[$1] += $3; count[$1]++ }
    END { for (c in total) printf "%.2f\t%-15s %8d %10.2f\n", total[c], c, count[c], total[c] }' "$file" |
    sort -t $'\t' -k1,1nr | cut -f2-
awk -F, 'NR > 1 { s += $3 } END { printf "%-15s %8s %10.2f\n", "«GESAMT§TOTAL»", "", s }' "$file"
""",
   "Der erste awk-Aufruf sammelt Anzahl und Summe je Kunde und setzt die Summe mit einem Tabulator vor jede Zeile; "
   "`sort` ordnet danach absteigend, und `cut -f2-` entfernt die Hilfsspalte wieder. So stimmt die Reihenfolge auch "
   "bei Kundennamen mit Leerzeichen, und Überschrift und Gesamtsumme stehen bewusst außerhalb der Pipe, damit `sort` "
   "sie nicht mitsortiert.",
   "The first awk call collects the count and total per customer and puts the total in front of each line, followed "
   "by a tab; `sort` then orders by it, highest first, and `cut -f2-` removes the helper column again. That keeps the "
   "order right even for customer names with spaces, and the header and grand total are deliberately kept out of the "
   "pipe so `sort` doesn't reorder them.")

_c("awk_join_files",
   ["Wie verknüpfe ich zwei CSV-Dateien mit awk über eine gemeinsame ID?",
    "awk NR==FNR erklärt",
    "kundennamen zu bestellungen hinzufügen awk",
    "zwei dateien mit awk zusammenführen wie ein sql join"],
   ["How do I join two CSV files with awk on a shared ID?",
    "awk NR==FNR explained",
    "add customer names to orders with awk",
    "merge two files with awk like an sql join"],
   r"""
awk -F, -v OFS=, 'NR == FNR { name[$1] = $2; next }
    FNR == 1 { print $0, "name"; next }
    { print $0, ($2 in name ? name[$2] : "?") }' customers.csv orders.csv
""",
   "Solange awk die erste Datei liest, sind `NR` (Zeilen insgesamt) und `FNR` (Zeilen der aktuellen Datei) gleich; "
   "dort merkt sich `name[$1]` den Namen zu jeder ID, und `next` springt zur nächsten Zeile. In der zweiten Datei "
   "ergänzt awk die Kopfzeile um `name` und hängt an jede Bestellung den Namen zur Kunden-ID in Spalte 2 an, oder `?`, "
   "wenn es keinen gibt.",
   "While awk reads the first file, `NR` (total lines) and `FNR` (lines of the current file) are equal; there "
   "`name[$1]` stores the name for each ID and `next` skips to the next line. In the second file, awk extends the "
   "header with `name` and appends to every order the name for the customer ID in column 2, or `?` if there is none.")

_c("csv_quoted_fields",
   ["Wie lese ich eine CSV mit Kommas in Anführungszeichen richtig aus?",
    "awk -F, zerlegt felder in anführungszeichen falsch",
    "csv mit \"Müller, Anna\" spalte auslesen",
    "Warum bricht awk meine CSV an der falschen Stelle?"],
   ["How do I read a CSV with commas inside quotes correctly?",
    "awk -F, splits quoted fields wrongly",
    "extract a column from a csv with \"Smith, Anna\" values",
    "Why does awk split my CSV in the wrong place?"],
   r"""
python3 -c '
import csv, sys
for row in csv.reader(sys.stdin):
    if len(row) > 1:
        print(row[1])
' < customers.csv
""",
   "`awk -F,` kennt keine Anführungszeichen und trennt deshalb auch Kommas innerhalb von `\"...\"`. Das "
   "`csv`-Modul von Python versteht das CSV-Format samt Anführungszeichen und doppelten `\"\"`; `row[1]` ist die "
   "zweite Spalte, und `len(row) > 1` überspringt Leerzeilen. Ab gawk 5.3 geht es alternativ mit `gawk --csv`.",
   "`awk -F,` doesn't know about quotes, so it also splits at commas inside `\"...\"`. Python's `csv` module "
   "understands the CSV format, including quotes and doubled `\"\"`; `row[1]` is the second column, and "
   "`len(row) > 1` skips empty lines. With gawk 5.3 or later, `gawk --csv` is an alternative.")

_c("awk_time_range",
   ["Wie filtere ich Logzeilen in einem Zeitraum, z. B. zwischen 10 und 11 Uhr?",
    "log nach uhrzeit filtern awk",
    "zeilen zwischen zwei zeitstempeln ausgeben",
    "logeinträge einer bestimmten stunde"],
   ["How do I filter log lines in a time range, e.g. between 10 and 11 o'clock?",
    "filter a log by time with awk",
    "print lines between two timestamps",
    "log entries of a particular hour"],
   r"""
awk '$0 >= "2024-05-01 10:00" && $0 < "2024-05-01 11:00"' app.log
""",
   "Zeitstempel im Format `JJJJ-MM-TT HH:MM` lassen sich als Text vergleichen, weil die alphabetische Reihenfolge "
   "der zeitlichen entspricht. Die Bedingung gilt für jede Zeile, die mit einem Zeitpunkt in diesem Bereich beginnt.",
   "Timestamps in the `YYYY-MM-DD HH:MM` format can be compared as text because alphabetical order matches "
   "chronological order. The condition matches every line that starts with a time in that range.")

# ============================================================================ Textverarbeitung: sed
_kat("sed")

_c("sed_inplace_many_files",
   ["Wie ersetze ich einen Text in allen Dateien eines Ordners und behalte Sicherungskopien?",
    "sed -i in vielen dateien gleichzeitig",
    "domain in allen konfigurationsdateien austauschen",
    "suchen und ersetzen rekursiv mit backup"],
   ["How do I replace text in all files of a folder and keep backup copies?",
    "sed -i on many files at once",
    "swap a domain in all config files",
    "recursive search and replace with backups"],
   r"""
grep -rlZ 'old\.example\.com' --include='*.conf' . | xargs -0 -r sed -i.bak 's/old\.example\.com/new.example.com/g'
""",
   "Vorsicht: `sed -i` überschreibt die Dateien direkt, deshalb legt `-i.bak` vorher von jeder geänderten Datei "
   "eine Kopie mit `.bak` an. `grep -rlZ` liefert nur Dateien, die den Text wirklich enthalten, null-getrennt für "
   "`xargs -0`; die Punkte sind mit `\\.` maskiert, weil `.` sonst für jedes Zeichen steht.",
   "Careful: `sed -i` overwrites the files in place, so `-i.bak` first saves a copy of every changed file with "
   "`.bak` appended. `grep -rlZ` returns only files that actually contain the text, null-separated for `xargs -0`; "
   "the dots are escaped as `\\.` because `.` otherwise matches any character.",
   follow=[("Wie lösche ich danach die .bak-Dateien?", "How do I delete the .bak files afterwards?",
            r"""
find . -name '*.conf.bak' -type f -print
find . -name '*.conf.bak' -type f -delete
""",
            "Lass dir mit `-print` zuerst anzeigen, was gefunden wird, und ersetze es erst dann durch `-delete`. "
            "Achtung: `-delete` löscht ohne Rückfrage und gehört immer ans Ende der find-Bedingungen.",
            "Use `-print` first to see what matches, and only then replace it with `-delete`. Warning: `-delete` "
            "removes files without asking and always has to come after the other find conditions.")])

_c("sed_strip_comments",
   ["Wie entferne ich Kommentare und Leerzeilen aus einer Konfigurationsdatei?",
    "config ohne kommentare anzeigen",
    "sed zeilen mit # am anfang löschen",
    "nur die aktiven einstellungen einer conf datei sehen"],
   ["How do I strip comments and empty lines from a config file?",
    "show a config without comments",
    "sed delete lines starting with #",
    "see only the active settings in a conf file"],
   r"""
sed -e '/^[[:space:]]*#/d' -e '/^[[:space:]]*$/d' «app.conf§app.conf»
""",
   "`/muster/d` löscht jede passende Zeile aus der Ausgabe: der erste Ausdruck Kommentarzeilen, auch eingerückte, der "
   "zweite leere oder nur aus Leerraum bestehende Zeilen. Die Datei selbst bleibt unverändert, weil hier kein `-i` "
   "steht.",
   "`/pattern/d` deletes every matching line from the output: the first expression removes comment lines, including "
   "indented ones, and the second removes empty or whitespace-only lines. The file itself stays unchanged because "
   "there is no `-i` here.")

_c("sed_insert_lines",
   ["Wie füge ich mit sed eine Zeile am Anfang oder Ende einer Datei ein?",
    "sed zeile einfügen vor zeile 1",
    "eine kopfzeile in eine datei einfügen mit sed",
    "sed i und a befehl"],
   ["How do I insert a line at the start or end of a file with sed?",
    "sed insert a line before line 1",
    "add a header line to a file with sed",
    "sed i and a commands"],
   r"""
sed -i.bak '1i #!/bin/bash' «skript.sh§script.sh»
# «Oder ans Ende anhängen:§Or append at the end:» sed -i.bak '$a # «Ende§end»' «skript.sh§script.sh»
""",
   "`1i text` fügt vor Zeile 1 ein, `$a text` hängt nach der letzten Zeile an. Vorsicht: Mit `-i` ändert sed die Datei "
   "direkt; `-i.bak` legt vorher eine Sicherung an, und ohne `-i` siehst du das Ergebnis erst einmal nur.",
   "`1i text` inserts before line 1 and `$a text` appends after the last line. Careful: with `-i`, sed changes the file "
   "in place; `-i.bak` keeps a backup first, and without `-i` you just see the result.")

_c("sed_delete_line",
   ["mit sed eine bestimmte zeile löschen",
    "Wie entferne ich Zeile 3 aus einer Datei?",
    "zeile nach nummer löschen"],
   ["delete a specific line with sed",
    "remove line 3 from a file",
    "how do i delete a line by its number"],
   r"""
sed -i.bak '3d' «skript.sh§script.sh»
# «Vorher nur ansehen, was übrig bliebe:§Preview what would be left first:» sed '3d' «skript.sh§script.sh»
""",
   "`3d` löscht Zeile 3, mit `3,5d` auch einen Bereich. `-i` ändert die Datei direkt, `-i.bak` behält die alte "
   "Fassung als Sicherung; ohne `-i` zeigt sed nur das Ergebnis.",
   "`3d` deletes line 3, and `3,5d` a whole range. `-i` changes the file in place, and `-i.bak` keeps the old version "
   "as a backup; without `-i`, sed only prints the result.")

_c("sed_capture_groups",
   ["Wie stelle ich mit sed Datumsangaben von 2024-05-01 auf 01.05.2024 um?",
    "sed gruppen und rückverweise",
    "sed -E mit klammern und \\1",
    "teile eines treffers mit sed vertauschen"],
   ["How do I turn dates like 2024-05-01 into 01.05.2024 with sed?",
    "sed groups and back references",
    "sed -E with parentheses and \\1",
    "swap parts of a match with sed"],
   r"""
sed -E 's/([0-9]{4})-([0-9]{2})-([0-9]{2})/\3.\2.\1/g' «termine.txt§dates.txt»
""",
   "`-E` schaltet erweiterte reguläre Ausdrücke ein, sodass `( )` und `{4}` ohne Backslash funktionieren. Jede "
   "Klammer merkt sich ihren Treffer, und `\\3.\\2.\\1` setzt Tag, Monat und Jahr in neuer Reihenfolge ein; `g` "
   "ersetzt alle Vorkommen pro Zeile.",
   "`-E` enables extended regular expressions, so `( )` and `{4}` work without backslashes. Each group remembers its "
   "match, and `\\3.\\2.\\1` puts day, month and year back in the new order; `g` replaces every occurrence on a "
   "line.")

_c("sed_paths_variables",
   ["Wie ersetze ich mit sed Pfade mit Schrägstrichen oder den Inhalt einer Variablen?",
    "sed mit variable funktioniert nicht",
    "sed unknown option to s bei pfaden",
    "anderes trennzeichen bei sed s///"],
   ["How do I replace paths with slashes, or a variable's value, using sed?",
    "sed with a variable doesn't work",
    "sed unknown option to s with paths",
    "a different delimiter for sed s///"],
   r"""
old="/usr/local/app"
new="/opt/app"
sed "s|$old|$new|g" «dienst.conf§service.conf»
""",
   "Statt `/` darf jedes andere Zeichen als Trenner dienen, hier `|`, damit Schrägstriche im Pfad nicht stören. "
   "Doppelte Anführungszeichen lassen die Shell `$old` und `$new` einsetzen; enthält ein Wert selbst `|`, `&` oder "
   "Regex-Zeichen wie `.`, musst du diese vorher maskieren.",
   "Any character can be the delimiter instead of `/`, here `|`, so the slashes in the path don't get in the way. "
   "Double quotes let the shell insert `$old` and `$new`; if a value itself contains `|`, `&` or regex characters "
   "like `.`, you have to escape those first.")

_c("sed_section_replace",
   ["Wie ändere ich mit sed einen Wert nur in einem bestimmten Abschnitt einer INI-Datei?",
    "sed ersetzen nur zwischen zwei mustern",
    "host nur im [database] abschnitt ändern",
    "sed adressbereich mit ersetzung"],
   ["How do I change a value only in a specific section of an INI file with sed?",
    "sed replace only between two patterns",
    "change host only in the [database] section",
    "sed address range with substitution"],
   r"""
sed '/^\[database\]/,/^\[/ s/^host=.*/host=db.internal/' config.ini
""",
   "`/^\\[database\\]/,/^\\[/` begrenzt das Ersetzen auf die Zeilen von `[database]` bis zum nächsten Abschnitt, "
   "die eckigen Klammern sind maskiert. So bleibt ein `host=` in anderen Abschnitten unverändert; mit `-i.bak` "
   "schreibst du das Ergebnis samt Sicherung zurück.",
   "`/^\\[database\\]/,/^\\[/` limits the substitution to the lines from `[database]` to the next section, with the "
   "square brackets escaped. That way a `host=` in other sections stays unchanged; use `-i.bak` to write the result "
   "back with a backup.")

# ============================================================================ Textverarbeitung: grep
_kat("grep")

_c("grep_extract_ips",
   ["Wie hole ich mit grep alle IP-Adressen aus einer Datei?",
    "grep -o -E ip adressen",
    "ip adressen aus logdatei extrahieren",
    "nur den treffer ausgeben statt der ganzen zeile"],
   ["How do I extract all IP addresses from a file with grep?",
    "grep -o -E ip addresses",
    "pull ip addresses out of a log file",
    "print only the match instead of the whole line"],
   r"""
grep -oE '\b([0-9]{1,3}\.){3}[0-9]{1,3}\b' access.log | sort -u
""",
   "`-E` erlaubt erweiterte Ausdrücke wie `{1,3}`, und `-o` gibt nur den passenden Teil statt der ganzen Zeile aus. "
   "Das Muster prüft nur die Form, nicht ob jede Zahl höchstens 255 ist; `sort -u` entfernt Doppelte.",
   "`-E` allows extended expressions like `{1,3}`, and `-o` prints only the matching part instead of the whole line. "
   "The pattern only checks the shape, not whether each number is at most 255; `sort -u` removes duplicates.")

_c("grep_emails_count",
   ["Wie finde ich alle E-Mail-Adressen in einer Datei und zähle, wie oft jede vorkommt?",
    "e-mail adressen mit grep extrahieren",
    "häufigste e-mail adressen im text",
    "grep -o mit uniq -c"],
   ["How do I find all email addresses in a file and count how often each one appears?",
    "extract email addresses with grep",
    "most frequent email addresses in a text",
    "grep -o with uniq -c"],
   r"""
grep -oE '[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}' «mails.txt§mails.txt» | sort | uniq -c | sort -rn
""",
   "`grep -oE` gibt jede gefundene Adresse in einer eigenen Zeile aus, auch mehrere pro Zeile. `sort | uniq -c` "
   "zählt gleiche Adressen, und `sort -rn` stellt die häufigsten nach oben.",
   "`grep -oE` prints every address found on its own line, even several per line. `sort | uniq -c` counts identical "
   "addresses, and `sort -rn` puts the most frequent ones at the top.")

_c("grep_perl_lookbehind",
   ["Wie gebe ich mit grep nur den Wert hinter user= aus?",
    "grep -P lookbehind beispiel",
    "nur den teil nach einem schlüsselwort ausgeben grep",
    "Was macht grep -oP?"],
   ["How do I print only the value after user= with grep?",
    "grep -P lookbehind example",
    "print only the part after a keyword with grep",
    "What does grep -oP do?"],
   r"""
grep -oP '(?<=user=)\w+' app.log
# «Gleichwertig mit \K:§Equivalent with \K:» grep -oP 'user=\K\w+' app.log
""",
   "`-P` schaltet Perl-kompatible Ausdrücke ein: `(?<=user=)` verlangt `user=` vor dem Treffer, gehört aber nicht "
   "dazu, und `\\K` wirft alles davor aus dem Treffer. `-P` gibt es nur bei GNU grep; unter macOS nimmst du "
   "`sed -n 's/.*user=\\([[:alnum:]_]*\\).*/\\1/p'`.",
   "`-P` enables Perl-compatible expressions: `(?<=user=)` requires `user=` before the match without including it, "
   "and `\\K` drops everything before it from the match. `-P` only exists in GNU grep; on macOS use "
   "`sed -n 's/.*user=\\([[:alnum:]_]*\\).*/\\1/p'`.")

_c("grep_files_missing_text",
   ["Wie finde ich alle Dateien, die einen bestimmten Text NICHT enthalten?",
    "grep -L erklärt",
    "python dateien ohne lizenzkopf finden",
    "dateien ohne treffer auflisten"],
   ["How do I find all files that do NOT contain a certain text?",
    "grep -L explained",
    "find python files without a license header",
    "list files without a match"],
   r"""
grep -rL --include='*.py' "Copyright" .
""",
   "`-L` ist das Gegenstück zu `-l` und listet Dateien ohne Treffer auf, `-r` durchsucht alle Unterordner. "
   "`--include='*.py'` beschränkt die Suche auf Python-Dateien.",
   "`-L` is the opposite of `-l` and lists files without a match, and `-r` searches all subfolders. "
   "`--include='*.py'` limits the search to Python files.")

_c("grep_fixed_word",
   ["Wie suche ich mit grep nach Text mit Sonderzeichen wie Punkt oder Stern?",
    "grep findet zu viel bei punkt im suchbegriff",
    "grep -F und -w erklärt",
    "nur ganze wörter mit grep finden"],
   ["How do I grep for text with special characters like a dot or an asterisk?",
    "grep matches too much when the search term has a dot",
    "grep -F and -w explained",
    "match whole words only with grep"],
   r"""
grep -F -- "v1.2*" «changelog.txt§changelog.txt»
grep -w "log" «app.txt§app.txt»
""",
   "`-F` behandelt den Suchtext als festen String, sodass `.` und `*` keine Regex-Bedeutung haben; `--` schützt vor "
   "Suchtexten, die mit `-` beginnen. `-w` findet `log` nur als ganzes Wort, also nicht in `login` oder `catalog`.",
   "`-F` treats the search text as a fixed string, so `.` and `*` lose their regex meaning; `--` protects against "
   "search texts that start with `-`. `-w` matches `log` only as a whole word, so not inside `login` or `catalog`.")

_c("grep_exclude_dirs",
   ["Wie durchsuche ich ein Projekt mit grep, aber ohne node_modules und .git?",
    "grep ordner ausschließen",
    "TODO in allen js dateien finden außer node_modules",
    "grep --exclude-dir beispiel"],
   ["How do I grep a project but skip node_modules and .git?",
    "grep exclude directories",
    "find TODO in all js files except node_modules",
    "grep --exclude-dir example"],
   r"""
grep -rn --include='*.js' --exclude-dir={node_modules,.git,dist} "TODO" .
""",
   "`--exclude-dir` überspringt die genannten Ordner, die Klammern werden von der Shell zu drei einzelnen Optionen "
   "erweitert. `-n` zeigt die Zeilennummern; Werkzeuge wie `ripgrep` (`rg TODO`) beachten `.gitignore` sogar "
   "automatisch.",
   "`--exclude-dir` skips the listed folders, and the shell expands the braces into three separate options. `-n` "
   "shows line numbers; tools like `ripgrep` (`rg TODO`) even respect `.gitignore` automatically.")


# ============================================================================ sort, join, paste, comm, column, tr
_kat("sortieren_verbinden")

_c("sort_by_column_header",
   ["Wie sortiere ich eine CSV nach der dritten Spalte numerisch absteigend, ohne die Kopfzeile mitzusortieren?",
    "csv nach spalte sortieren sort -t -k",
    "sort -t, -k3,3nr erklärt",
    "kopfzeile beim sortieren oben lassen"],
   ["How do I sort a CSV numerically by the third column, descending, without sorting the header?",
    "sort a csv by column with sort -t -k",
    "sort -t, -k3,3nr explained",
    "keep the header line at the top when sorting"],
   r"""
{ head -n 1 sales.csv; tail -n +2 sales.csv | LC_ALL=C sort -t, -k3,3nr; }
# «Das Ergebnis speichern: hinten > sales_sorted.csv anhängen§To save the result, append > sales_sorted.csv»
""",
   "`-t,` setzt das Komma als Trenner, `-k3,3` sortiert nur nach Spalte 3 (ohne `,3` ginge der Schlüssel bis zum "
   "Zeilenende), `n` vergleicht numerisch und `r` dreht die Reihenfolge um. `LC_ALL=C` sorgt dafür, dass `sort` den "
   "Punkt in `80.5` als Dezimaltrenner liest, auch wenn dein System auf Deutsch eingestellt ist; die geschweiften "
   "Klammern fassen Kopfzeile und sortierten Rest zu einer Ausgabe zusammen.",
   "`-t,` sets the comma as separator, `-k3,3` sorts by column 3 only (without `,3` the key would run to the end of "
   "the line), `n` compares numerically and `r` reverses the order. `LC_ALL=C` makes `sort` read the dot in `80.5` "
   "as a decimal point even on systems set to a locale like German; the braces combine the header and the sorted "
   "rest into one output.")

_c("sort_multi_key",
   ["Wie sortiere ich nach mehreren Spalten, z. B. erst nach Stadt und dann nach Alter?",
    "sort mit zwei schlüsseln",
    "nach spalte 2 alphabetisch und spalte 3 numerisch sortieren",
    "sort -k mehrfach"],
   ["How do I sort by several columns, e.g. first by city and then by age?",
    "sort with two keys",
    "sort by column 2 alphabetically and column 3 numerically",
    "multiple sort -k options"],
   r"""
sort -t, -k2,2 -k3,3n «personen.csv§people.csv»
""",
   "Die Schlüssel werden der Reihe nach verglichen: zuerst Spalte 2 als Text, bei Gleichstand Spalte 3 als Zahl. "
   "Jeder Schlüssel kann eigene Optionen wie `n` oder `r` haben, z. B. `-k3,3nr` für das Alter absteigend.",
   "The keys are compared in order: first column 2 as text, and on a tie column 3 as a number. Each key can have its "
   "own options like `n` or `r`, e.g. `-k3,3nr` for age in descending order.")

_c("sort_human_version",
   ["Wie sortiere ich Größenangaben wie 2K, 5M, 1G oder Versionsnummern richtig?",
    "sort -h und sort -V",
    "versionen wie 1.10 und 1.9 richtig sortieren",
    "du ausgabe nach größe sortieren"],
   ["How do I correctly sort sizes like 2K, 5M, 1G or version numbers?",
    "sort -h and sort -V",
    "sort versions like 1.10 and 1.9 correctly",
    "sort du output by size"],
   r"""
du -sh -- */ | sort -h
printf '%s\n' 1.10.0 1.9.2 1.2.0 | sort -V
""",
   "`sort -h` versteht Einheiten wie `K`, `M` und `G`, so steht `900K` vor `1G`. `sort -V` vergleicht "
   "Versionsnummern Teil für Teil als Zahlen, deshalb kommt `1.9.2` vor `1.10.0`, was ein normales Sortieren falsch "
   "machen würde.",
   "`sort -h` understands units like `K`, `M` and `G`, so `900K` comes before `1G`. `sort -V` compares version "
   "numbers part by part as numbers, so `1.9.2` comes before `1.10.0`, which a normal sort would get wrong.")

_c("join_csv",
   ["Wie verbinde ich zwei Dateien über eine gemeinsame Spalte mit join?",
    "join befehl beispiel",
    "zwei csv dateien über id zusammenführen ohne awk",
    "join -t, erklärt"],
   ["How do I combine two files on a shared column with join?",
    "join command example",
    "merge two csv files by id without awk",
    "join -t, explained"],
   r"""
join -t, <(sort -t, -k1,1 «namen.csv§names.csv») <(sort -t, -k1,1 «punkte.csv§scores.csv»)
""",
   "`join` verbindet Zeilen mit gleichem Wert in der ersten Spalte, beide Eingaben müssen aber danach sortiert sein; "
   "das erledigen die beiden Prozess-Substitutionen. Mit `-a 1` behältst du auch Zeilen der ersten Datei ohne "
   "Partner.",
   "`join` combines lines that have the same value in the first column, but both inputs must be sorted by it; the two "
   "process substitutions take care of that. With `-a 1` you also keep lines from the first file that have no "
   "partner.")

_c("paste_columns",
   ["Wie füge ich zwei Dateien spaltenweise nebeneinander zusammen?",
    "paste befehl beispiel",
    "alle zeilen einer datei mit komma zu einer zeile verbinden",
    "zahlen aus einer datei mit paste addieren"],
   ["How do I put two files side by side as columns?",
    "paste command example",
    "join all lines of a file into one line with commas",
    "add up numbers from a file with paste"],
   r"""
paste -d, «namen.txt§names.txt» «alter.txt§ages.txt»
paste -sd, «namen.txt§names.txt»
paste -sd+ «zahlen.txt§numbers.txt» | bc
""",
   "`paste -d,` setzt Zeile 1 der ersten Datei neben Zeile 1 der zweiten, getrennt durch ein Komma. `-s` fügt "
   "stattdessen alle Zeilen einer Datei zu einer Zeile zusammen; mit `+` als Trenner entsteht eine Rechnung, die "
   "`bc` ausrechnet.",
   "`paste -d,` puts line 1 of the first file next to line 1 of the second, separated by a comma. `-s` instead joins "
   "all lines of one file into a single line; with `+` as the separator that becomes a sum which `bc` evaluates.")

_c("comm_compare",
   ["Wie finde ich Zeilen, die nur in der ersten von zwei Listen stehen?",
    "comm befehl erklärt",
    "unterschied zwischen zwei listen ohne diff",
    "gemeinsame zeilen zweier dateien"],
   ["How do I find lines that are only in the first of two lists?",
    "comm command explained",
    "difference between two lists without diff",
    "lines two files have in common"],
   r"""
comm -23 <(sort -u «alt.txt§old.txt») <(sort -u «neu.txt§new.txt»)     # «nur in alt.txt§only in old.txt»
comm -13 <(sort -u «alt.txt§old.txt») <(sort -u «neu.txt§new.txt»)     # «nur in neu.txt§only in new.txt»
comm -12 <(sort -u «alt.txt§old.txt») <(sort -u «neu.txt§new.txt»)     # «in beiden§in both»
""",
   "`comm` erwartet zwei sortierte Dateien und gibt drei Spalten aus: nur in der ersten, nur in der zweiten, in "
   "beiden. Mit `-1`, `-2` und `-3` blendest du Spalten aus, `-23` lässt also nur die Zeilen übrig, die allein in der "
   "ersten Datei stehen.",
   "`comm` expects two sorted files and prints three columns: only in the first, only in the second, in both. `-1`, "
   "`-2` and `-3` hide columns, so `-23` leaves only the lines that are in the first file alone.")

_c("column_table",
   ["Wie zeige ich eine CSV-Datei als lesbare Tabelle im Terminal an?",
    "column -t -s beispiel",
    "csv im terminal ausgerichtet anzeigen",
    "spalten automatisch ausrichten"],
   ["How do I display a CSV file as a readable table in the terminal?",
    "column -t -s example",
    "show a csv aligned in the terminal",
    "align columns automatically"],
   r"""
column -t -s, sales.csv
mount | column -t
""",
   "`column -t` richtet die Spalten anhand ihres breitesten Eintrags aus, `-s,` legt das Komma als Trenner fest. "
   "Leere Felder fasst `column` dabei zusammen, und unter Debian und Ubuntu steckt der Befehl im Paket "
   "`bsdextrautils`.",
   "`column -t` aligns the columns based on their widest entry, and `-s,` sets the comma as separator. Note that "
   "`column` merges empty fields, and on Debian and Ubuntu the command comes with the `bsdextrautils` package.")

_c("tr_squeeze_delete",
   ["Wie entferne ich mit tr Ziffern oder mehrfache Leerzeichen?",
    "tr -s und tr -d erklärt",
    "mehrere leerzeichen zu einem zusammenfassen",
    "kommas durch tabs ersetzen"],
   ["How do I remove digits or repeated spaces with tr?",
    "tr -s and tr -d explained",
    "squeeze multiple spaces into one",
    "replace commas with tabs"],
   r"""
tr -s ' ' < «eingabe.txt§input.txt»
tr -d '[:digit:]' < «eingabe.txt§input.txt»
tr ',' '\t' < data.csv
""",
   "`tr -s ' '` fasst aufeinanderfolgende Leerzeichen zu einem zusammen, `tr -d '[:digit:]'` löscht alle Ziffern und "
   "`tr ',' '\\t'` ersetzt jedes Komma durch einen Tabulator. `tr` liest nur von stdin, deshalb die Umleitung mit `<`; "
   "speichern kannst du ein Ergebnis mit `> neu.txt`.",
   "`tr -s ' '` squeezes runs of spaces into one, `tr -d '[:digit:]'` deletes all digits and `tr ',' '\\t'` replaces "
   "every comma with a tab. `tr` only reads from stdin, hence the `<` redirection; save a result with `> new.txt`.")

_c("top_words",
   ["Wie finde ich mit einem Einzeiler die 10 häufigsten Wörter in einem Text?",
    "häufigste wörter zählen bash pipe",
    "wortstatistik mit tr sort uniq",
    "top 10 wörter einer datei"],
   ["How do I find the 10 most common words in a text with a one-liner?",
    "count the most frequent words with a bash pipe",
    "word statistics with tr sort uniq",
    "top 10 words of a file"],
   r"""
tr -cs '[:alpha:]' '\n' < text.txt | tr '[:upper:]' '[:lower:]' | sort | uniq -c | sort -rn | head -n 10
""",
   "`tr -cs '[:alpha:]' '\\n'` ersetzt alles, was kein Buchstabe ist, durch Zeilenumbrüche und fasst sie zusammen, "
   "sodass jedes Wort in einer eigenen Zeile steht. Danach vereinheitlicht das zweite `tr` die Schreibweise, und "
   "`sort | uniq -c | sort -rn` zählt und ordnet; Umlaute behandelt `tr` je nach System als Trennzeichen.",
   "`tr -cs '[:alpha:]' '\\n'` turns everything that isn't a letter into newlines and squeezes them, so each word is "
   "on its own line. The second `tr` then normalizes the case, and `sort | uniq -c | sort -rn` counts and ranks; "
   "depending on the system, `tr` treats non-ASCII letters as separators.")

# ============================================================================ JSON mit jq
_kat("jq")

_c("jq_fields",
   ["Wie lese ich mit jq ein Feld aus einer JSON-Datei aus?",
    "jq -r erklärt",
    "verschachteltes feld mit jq auslesen",
    "wert aus json im bash skript in variable speichern"],
   ["How do I read a field from a JSON file with jq?",
    "jq -r explained",
    "read a nested field with jq",
    "store a value from json in a bash variable"],
   r"""
jq '.name' config.json
jq -r '.database.host' config.json
port=$(jq -r '.database.port // 5432' config.json)
echo "Port: $port"
""",
   "`.name` liest ein Feld, `.database.host` ein verschachteltes; ohne `-r` gibt jq Strings mit Anführungszeichen "
   "aus, mit `-r` als reinen Text. `// 5432` liefert einen Standardwert, wenn das Feld fehlt oder `null` ist.",
   "`.name` reads a field and `.database.host` a nested one; without `-r`, jq prints strings with quotes, with `-r` "
   "as plain text. `// 5432` provides a default when the field is missing or `null`.")

_c("jq_array_map",
   ["Wie hole ich mit jq ein Feld aus jedem Element eines Arrays?",
    "jq .[] erklärt",
    "alle e-mails aus einer json liste ausgeben",
    "json array mit jq umbauen"],
   ["How do I get a field from every element of an array with jq?",
    "jq .[] explained",
    "print all emails from a json list",
    "reshape a json array with jq"],
   r"""
jq -r '.users[].email' users.json
jq '[.users[] | {name, email}]' users.json
jq '.users | map(.age + 1)' users.json
""",
   "`.users[]` gibt jedes Element einzeln aus, `.email` greift dann auf dessen Feld zu. `{name, email}` baut aus "
   "jedem Element ein neues Objekt mit nur diesen Feldern, und `map(...)` wendet einen Ausdruck auf jedes Element an "
   "und liefert wieder ein Array.",
   "`.users[]` outputs each element separately, and `.email` then reads its field. `{name, email}` builds a new object "
   "with just those fields from each element, and `map(...)` applies an expression to every element and returns an "
   "array again.")

_c("jq_select",
   ["Wie filtere ich mit jq Elemente nach einer Bedingung?",
    "jq select beispiel",
    "nur aktive benutzer aus json ausgeben",
    "json einträge mit alter über 30 finden"],
   ["How do I filter elements by a condition with jq?",
    "jq select example",
    "print only active users from json",
    "find json entries with an age over 30"],
   r"""
jq -r '.users[] | select(.age > 30) | .name' users.json
jq '[.users[] | select(.active)]' users.json
jq '[.users[] | select(.active and .role == "admin")]' users.json
""",
   "`select(bedingung)` lässt nur Elemente durch, für die die Bedingung wahr ist; danach liest `.name` das Feld der "
   "Treffer. In eckigen Klammern sammelt jq die Treffer wieder in einem Array, `and` und `or` verknüpfen Bedingungen.",
   "`select(condition)` passes on only the elements for which the condition is true, and `.name` then reads the field "
   "of each match. Inside square brackets jq collects the matches into an array again, and `and` and `or` combine "
   "conditions.")

_c("jq_count",
   ["Wie zähle ich mit jq Einträge in einem JSON-Array?",
    "jq length benutzen",
    "anzahl der aktiven benutzer in json",
    "wie viele elemente hat das json array"],
   ["How do I count entries in a JSON array with jq?",
    "jq length",
    "number of active users in json",
    "how many elements does the json array have"],
   r"""
jq '.users | length' users.json
jq '[.users[] | select(.active)] | length' users.json
jq 'map(select(.active)) | length' <<< '[{"active": true}, {"active": false}]'
""",
   "`length` liefert bei einem Array die Anzahl der Elemente, bei einem Objekt die Anzahl der Schlüssel. Um nur "
   "bestimmte Einträge zu zählen, sammelst du die Treffer von `select` zuerst in einem Array.",
   "`length` returns the number of elements for an array and the number of keys for an object. To count only certain "
   "entries, collect the matches of `select` into an array first.")

_c("jq_to_csv",
   ["Wie wandle ich JSON mit jq in CSV um?",
    "jq @csv beispiel",
    "json liste als csv exportieren",
    "jq ausgabe als tabelle mit tabs"],
   ["How do I convert JSON to CSV with jq?",
    "jq @csv example",
    "export a json list as csv",
    "jq output as a tab-separated table"],
   r"""
jq -r '.users[] | [.name, .email, .age] | @csv' users.json
jq -r '.users[] | [.name, .age] | @tsv' users.json
""",
   "`[.name, .email, .age]` baut pro Benutzer ein Array mit den gewünschten Spalten, `@csv` macht daraus eine "
   "CSV-Zeile mit korrekt gesetzten Anführungszeichen. `-r` ist nötig, damit jq die Zeilen nicht noch einmal als "
   "JSON-String ausgibt; `@tsv` trennt mit Tabulatoren.",
   "`[.name, .email, .age]` builds an array with the wanted columns for each user, and `@csv` turns it into a CSV "
   "line with properly placed quotes. `-r` is needed so jq doesn't print the lines as JSON strings again; `@tsv` "
   "separates with tabs.")

_c("jq_modify_file",
   ["Wie ändere ich mit jq einen Wert in einer JSON-Datei?",
    "jq in place bearbeiten",
    "json datei per skript ändern",
    "jq feld setzen und speichern"],
   ["How do I change a value in a JSON file with jq?",
    "edit a json file in place with jq",
    "modify a json file from a script",
    "set a field with jq and save it"],
   r"""
jq '.version = "2.0" | .debug = false' config.json > config.json.new && mv -- config.json.new config.json
""",
   "jq hat keine Option zum direkten Bearbeiten, deshalb schreibst du in eine neue Datei und ersetzt das "
   "Original erst, wenn jq erfolgreich war. Vorsicht: `jq ... config.json > config.json` leert die Datei, weil die "
   "Shell sie zum Schreiben öffnet, bevor jq sie liest.",
   "jq has no option to edit files in place, so you write to a new file and only replace the original once jq "
   "succeeded. Careful: `jq ... config.json > config.json` empties the file, because the shell opens it for writing "
   "before jq reads it.")

_c("jq_shell_variables",
   ["Wie übergebe ich eine Bash-Variable sicher an jq?",
    "jq --arg beispiel",
    "variable in jq filter verwenden",
    "jq mit shell variable filtern"],
   ["How do I safely pass a bash variable to jq?",
    "jq --arg example",
    "use a variable in a jq filter",
    "filter with a shell variable in jq"],
   r"""
name="«Anna§Alice»"
min_age=30
jq --arg name "$name" '.users[] | select(.name == $name)' users.json
jq --argjson min "$min_age" '[.users[] | select(.age >= $min) | .name]' users.json
""",
   "`--arg` übergibt den Wert als String, `--argjson` als JSON-Wert, hier als Zahl; im Filter heißen sie `$name` und "
   "`$min`. Baue Variablen nie direkt in den Filtertext ein, weil Anführungszeichen im Wert den Filter sonst "
   "zerstören.",
   "`--arg` passes the value as a string, `--argjson` as a JSON value, here a number; inside the filter they are "
   "called `$name` and `$min`. Never paste variables straight into the filter text, because quotes in the value "
   "would break the filter.")

_c("jq_group_by",
   ["Wie gruppiere ich mit jq Einträge und summiere pro Gruppe?",
    "jq group_by summe",
    "preis pro kategorie summieren json",
    "jq add und map"],
   ["How do I group entries with jq and sum per group?",
    "jq group_by sum",
    "sum prices per category in json",
    "jq add and map"],
   r"""
jq 'group_by(.category) | map({category: .[0].category, total: (map(.price) | add)})' products.json
""",
   "`group_by(.category)` sortiert und teilt das Array in Unter-Arrays mit gleicher Kategorie. Für jede Gruppe baut "
   "`map` ein Objekt: der Name kommt vom ersten Element, und `map(.price) | add` addiert alle Preise der Gruppe.",
   "`group_by(.category)` sorts the array and splits it into sub-arrays with the same category. For each group, `map` "
   "builds an object: the name comes from the first element, and `map(.price) | add` adds up all prices of the group.")

_c("jq_build_json",
   ["Wie baue ich in einem Bash-Skript sauberes JSON aus Variablen?",
    "json aus shell variablen erzeugen",
    "jq -n beispiel",
    "json für curl post sicher erstellen"],
   ["How do I build clean JSON from variables in a bash script?",
    "create json from shell variables",
    "jq -n example",
    "build json safely for a curl post"],
   r"""
user="«Anna Müller§Jane Doe»"
count=3
payload=$(jq -n --arg user "$user" --argjson count "$count" '{user: $user, count: $count, tags: ["cli", "test"]}')
echo "$payload"
""",
   "`jq -n` startet ohne Eingabe und baut das JSON nur aus dem Filter. Weil jq die Werte selbst einsetzt, sind "
   "Anführungszeichen, Umlaute oder Zeilenumbrüche in `$user` korrekt maskiert, anders als bei zusammengeklebten "
   "Strings.",
   "`jq -n` starts without input and builds the JSON from the filter alone. Because jq inserts the values itself, "
   "quotes, accents or newlines in `$user` are escaped correctly, unlike with strings glued together by hand.")

_c("jq_sort_top",
   ["Wie sortiere ich ein JSON-Array mit jq und nehme die ersten drei?",
    "jq sort_by und reverse",
    "teuerste produkte aus json ausgeben",
    "jq eindeutige werte"],
   ["How do I sort a JSON array with jq and take the first three?",
    "jq sort_by reverse",
    "print the most expensive products from json",
    "jq unique values"],
   r"""
jq 'sort_by(.price) | reverse | .[:3] | map(.name)' products.json
jq -r 'map(.category) | unique | .[]' products.json
""",
   "`sort_by(.price)` sortiert aufsteigend nach Preis, `reverse` dreht die Reihenfolge um und `.[:3]` nimmt die ersten "
   "drei Elemente. `unique` sortiert und entfernt Doppelte, `.[]` gibt jeden Wert in einer eigenen Zeile aus.",
   "`sort_by(.price)` sorts by price in ascending order, `reverse` flips the order and `.[:3]` takes the first three "
   "elements. `unique` sorts and removes duplicates, and `.[]` prints each value on its own line.")

_c("jq_validate",
   ["Wie prüfe ich, ob eine Datei gültiges JSON ist?",
    "json syntax prüfen terminal",
    "jq empty erklärt",
    "kaputte json datei finden"],
   ["How do I check whether a file is valid JSON?",
    "check json syntax in the terminal",
    "jq empty explained",
    "find a broken json file"],
   r"""
if [[ -s config.json ]] && jq empty config.json 2> /dev/null; then
    echo "«gültiges JSON§valid JSON»"
else
    echo "«ungültiges JSON§invalid JSON»" >&2
fi
""",
   "`jq empty` liest die Datei, gibt aber nichts aus; bei einem Syntaxfehler endet jq mit einem Code ungleich 0. "
   "`[[ -s ... ]]` fängt zusätzlich eine leere Datei ab, die jq sonst als gültig durchgehen ließe, und ohne "
   "`2> /dev/null` zeigt jq Zeile und Spalte des Fehlers an.",
   "`jq empty` reads the file but prints nothing; on a syntax error jq exits with a non-zero code. `[[ -s ... ]]` "
   "also catches an empty file, which jq would otherwise accept, and without `2> /dev/null` jq shows the line and "
   "column of the error.")

_c("jq_api_response",
   ["Wie werte ich die JSON-Antwort einer API direkt im Terminal aus?",
    "curl und jq kombinieren",
    "api antwort mit jq als tabelle ausgeben",
    "json von einer url laden und felder ausgeben"],
   ["How do I process a JSON API response right in the terminal?",
    "combine curl and jq",
    "print an api response as a table with jq",
    "load json from a url and print fields"],
   r"""
curl -fsS "https://api.example.com/v1/repos" | jq -r '.[] | "\(.name)\t\(.stars)"' | sort -t$'\t' -k2,2nr
""",
   "`curl -fsS` lädt still, zeigt aber Fehler an und endet bei HTTP-Fehlern mit einem Fehlercode. `\"\\(.name)\"` "
   "setzt Felder in einen String ein, hier getrennt durch einen Tabulator, und `sort` ordnet nach der zweiten Spalte.",
   "`curl -fsS` downloads quietly but still shows errors and fails on HTTP errors. `\"\\(.name)\"` interpolates fields "
   "into a string, here separated by a tab, and `sort` orders by the second column.")


# ============================================================================ Systemverwaltung
_kat("system")

_c("cron_explain",
   ["Was bedeutet die Cron-Zeile */15 9-17 * * 1-5?",
    "cron zeile erklären: */15 9-17 * * 1-5",
    "Wann läuft ein Cronjob mit */15 9-17 * * 1-5?",
    "crontab felder erklärt mit beispiel"],
   ["What does the cron line */15 9-17 * * 1-5 mean?",
    "explain this cron line: */15 9-17 * * 1-5",
    "When does a cron job with */15 9-17 * * 1-5 run?",
    "crontab fields explained with an example"],
   """
*/15  9-17  *  *  1-5  /usr/local/bin/check.sh
 |     |    |  |   |
 |     |    |  |   +-- «Wochentag: Montag bis Freitag (0 und 7 = Sonntag)§day of week: Monday to Friday (0 and 7 = Sunday)»
 |     |    |  +------ «Monat: jeder§month: every»
 |     |    +--------- «Tag im Monat: jeder§day of month: every»
 |     +-------------- «Stunde: 9 bis 17 Uhr§hour: 9 to 17 (5 pm)»
 +-------------------- «Minute: alle 15 Minuten (0, 15, 30, 45)§minute: every 15 minutes (0, 15, 30, 45)»
""",
   "Der Job läuft montags bis freitags von 9:00 bis 17:45 Uhr alle Viertelstunde, also zuletzt um 17:45 und nicht "
   "um 18:00. `*/15` heißt „jeder Wert, der durch 15 teilbar ist“, und `9-17` ist ein Bereich einschließlich beider "
   "Grenzen.",
   "The job runs Monday to Friday every quarter of an hour from 9:00 to 17:45, so the last run is at 17:45, not 18:00. "
   "`*/15` means \"every value divisible by 15\", and `9-17` is a range including both ends.",
   tag="text")

_c("cron_examples",
   ["Wie schreibe ich Cron-Zeilen für alle 5 Minuten, montags um 3 Uhr und am Monatsersten?",
    "cron beispiele für typische zeitpläne",
    "cronjob nach jedem neustart ausführen",
    "crontab alle 2 stunden"],
   ["How do I write cron lines for every 5 minutes, Mondays at 3 am and the first of the month?",
    "cron examples for common schedules",
    "run a cron job after every reboot",
    "crontab every 2 hours"],
   """
# «alle 5 Minuten§every 5 minutes»
*/5 * * * *   /usr/local/bin/check.sh
# «montags um 3:00§Mondays at 3:00»
0 3 * * 1     /usr/local/bin/backup.sh
# «am 1. jedes Monats um 6:30§on the 1st of every month at 6:30»
30 6 1 * *    /usr/local/bin/report.sh
# «alle 2 Stunden zur vollen Stunde§every 2 hours on the hour»
0 */2 * * *   /usr/local/bin/sync.sh
# «einmal nach jedem Systemstart§once after every boot»
@reboot       /usr/local/bin/start.sh
""",
   "Die Felder sind Minute, Stunde, Tag, Monat und Wochentag; `*/5` heißt „alle 5“, und Sonntag ist 0 oder 7. "
   "Kommentare stehen in einer eigenen Zeile, und du trägst die Zeilen mit `crontab -e` ein.",
   "The fields are minute, hour, day, month and day of week; `*/5` means \"every 5\", and Sunday is 0 or 7. Comments "
   "go on their own line, and you add the lines with `crontab -e`.",
   tag="text")

_fix("cron_not_running",
     ["Mein Skript läuft im Terminal, aber nicht als Cronjob – warum?",
      "cronjob wird ausgeführt aber das skript macht nichts",
      "Warum findet mein Cronjob Befehle nicht, die im Terminal funktionieren?",
      "date +%F funktioniert in der crontab nicht"],
     ["My script works in the terminal but not as a cron job, why?",
      "cron job runs but the script does nothing",
      "Why can't my cron job find commands that work in the terminal?",
      "date +%F doesn't work in my crontab"],
     "",
     "Ursache: Cron startet Jobs mit einer minimalen Umgebung: `PATH` enthält oft nur `/usr/bin:/bin`, deine `.bashrc` wird "
     "nicht geladen, der Job läuft im Home-Verzeichnis, und ein `%` in der Zeile bedeutet einen Zeilenumbruch. "
     "Setze deshalb Umgebung und absolute Pfade selbst und schreib die Ausgabe in ein Log:",
     "Cause: cron starts jobs with a minimal environment: `PATH` often contains only `/usr/bin:/bin`, your `.bashrc` is not "
     "loaded, the job runs in your home directory, and a `%` in the line means a newline. So set the environment and "
     "absolute paths yourself and write the output to a log:",
     """
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

# «Ordner wechseln, Ausgabe und Fehler ins Log§change directory, output and errors to a log»
0 2 * * * cd /home/user/app && ./backup.sh >> /home/user/app/cron.log 2>&1
# «% muss in der crontab als \\% stehen§% must be written as \\% in a crontab»
15 2 * * * tar -czf /backup/home_$(date +\\%F).tar.gz /home/user >> /home/user/cron-tar.log 2>&1
""",
     "Im Log siehst du danach die echte Fehlermeldung, z. B. „command not found“. Prüfe außerdem mit `grep CRON "
     "/var/log/syslog` oder `journalctl -u cron`, ob der Job überhaupt gestartet wurde.",
     "The log then shows the real error message, e.g. \"command not found\". Also check with `grep CRON "
     "/var/log/syslog` or `journalctl -u cron` whether the job was started at all.",
     tag="text")

_c("systemd_service",
   ["Wie richte ich ein Programm als systemd-Dienst ein, der beim Booten startet?",
    "systemd service datei schreiben und beim booten aktivieren",
    "skript als dienst beim booten starten linux",
    "eigene .service unit mit neustart, die beim booten startet"],
   ["How do I set up a program as a systemd service that starts at boot?",
    "write a systemd service file and enable it at boot",
    "run a script as a service at boot on linux",
    "custom .service unit with automatic restart, started at boot"],
   [("ini", """
[Unit]
Description=«Meine Web-App§My web app»
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=app
WorkingDirectory=/opt/«meine-app§my-app»
ExecStart=/usr/bin/python3 /opt/«meine-app§my-app»/server.py
Environment=PORT=8080
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
""", "«/etc/systemd/system/meine-app.service§/etc/systemd/system/my-app.service»"),
    ("bash", """
sudo systemctl daemon-reload
sudo systemctl enable --now «meine-app§my-app».service
systemctl status «meine-app§my-app».service
# «Logs live mitlesen:§Follow the logs live:» journalctl -u «meine-app§my-app».service -f
""", "«Aktivieren und prüfen§Enable and check»")],
   "`daemon-reload` lädt die neue Unit, `enable --now` startet den Dienst sofort und bei jedem Booten. "
   "`Restart=on-failure` startet ihn nach einem Absturz nach fünf Sekunden neu, und in `ExecStart` gibst du am besten "
   "immer den absoluten Pfad an.",
   "`daemon-reload` loads the new unit, and `enable --now` starts the service right away and at every boot. "
   "`Restart=on-failure` restarts it five seconds after a crash, and `ExecStart` should always use an absolute path.")

_c("systemd_timer",
   ["Wie ersetze ich einen Cronjob durch einen systemd-Timer?",
    "systemd timer beispiel für tägliches backup",
    "geplante aufgabe mit systemd statt cron"],
   ["How do I replace a cron job with a systemd timer?",
    "systemd timer example for a daily backup",
    "scheduled task with systemd instead of cron"],
   [("ini", """
[Unit]
Description=«Nächtliches Backup§Nightly backup»

[Service]
Type=oneshot
ExecStart=/usr/local/bin/backup.sh
""", "/etc/systemd/system/backup.service"),
    ("ini", """
[Unit]
Description=«Backup jede Nacht um 2:30§Backup every night at 2:30»

[Timer]
OnCalendar=*-*-* 02:30:00
Persistent=true

[Install]
WantedBy=timers.target
""", "/etc/systemd/system/backup.timer"),
    ("bash", """
sudo systemctl daemon-reload
sudo systemctl enable --now backup.timer
systemctl list-timers backup.timer
journalctl -u backup.service
""", "«Aktivieren§Enable»")],
   "Der Timer startet die gleichnamige Service-Unit; `Type=oneshot` passt für Skripte, die einmal laufen und enden. "
   "`Persistent=true` holt einen verpassten Lauf nach, wenn der Rechner um 2:30 Uhr aus war, und die Ausgabe landet "
   "automatisch im Journal.",
   "The timer starts the service unit with the same name; `Type=oneshot` fits scripts that run once and exit. "
   "`Persistent=true` catches up on a missed run if the machine was off at 2:30, and the output goes to the journal "
   "automatically.")

_c("oncalendar",
   ["OnCalendar erklärt",
    "OnCalendar syntax systemd",
    "Wie schreibe ich den Zeitplan für einen systemd-Timer?"],
   ["OnCalendar explained",
    "OnCalendar syntax in systemd",
    "how do I write the schedule for a systemd timer"],
   r"""
systemd-analyze calendar "*-*-* 02:30:00"
# «Werktags um 8 Uhr:§Weekdays at 8:00:» systemd-analyze calendar "Mon..Fri 08:00"
# «Einmal pro Woche:§Once a week:» systemd-analyze calendar weekly
""",
   "`OnCalendar` hat die Form `Wochentag Jahr-Monat-Tag Stunde:Minute:Sekunde`, ein `*` steht für jeden Wert. "
   "`systemd-analyze calendar` zeigt die ausgeschriebene Form und den nächsten Termin, ohne etwas zu ändern.",
   "`OnCalendar` has the form `weekday year-month-day hour:minute:second`, and `*` means every value. "
   "`systemd-analyze calendar` shows the normalized form and the next run without changing anything.")

_c("journalctl_logs",
   ["Wie lese ich die Logs eines Dienstes mit journalctl?",
    "journalctl nur fehler seit dem letzten boot",
    "logs der letzten stunde von nginx anzeigen"],
   ["How do I read a service's logs with journalctl?",
    "journalctl only errors since the last boot",
    "show nginx logs from the last hour"],
   r"""
journalctl -u nginx.service -n 50 --no-pager     # «letzte 50 Zeilen§last 50 lines»
journalctl -u nginx.service --since "1 hour ago"
journalctl -p err -b                             # «nur Fehler seit dem letzten Start§errors only since the last boot»
# «Live mitlesen (Ende mit Strg+C):§Follow live (stop with Ctrl+C):» journalctl -u nginx.service -f
""",
   "`-u` wählt die Unit, `-n 50` zeigt die letzten 50 Zeilen und `--since` akzeptiert Angaben wie "
   "`\"2024-05-01 10:00\"` oder `today`. `-p err` zeigt nur Meldungen ab Priorität „error“, `-b` nur seit dem letzten "
   "Start, und `-f` folgt neuen Einträgen.",
   "`-u` selects the unit, `-n 50` shows the last 50 lines and `--since` accepts values like `\"2024-05-01 10:00\"` or "
   "`today`. `-p err` shows only messages of priority \"error\" and above, `-b` only those since the last boot, and "
   "`-f` follows new entries.")

_c("journal_cleanup",
   ["journal zu groß – wie räume ich es auf?",
    "systemd journal speicherplatz freigeben",
    "alte journal einträge löschen"],
   ["journal is too big, how do I clean it up?",
    "free disk space used by the systemd journal",
    "delete old journal entries"],
   r"""
journalctl --disk-usage
sudo journalctl --vacuum-time=14d
""",
   "Die erste Zeile zeigt, wie viel Platz das Journal belegt; `--vacuum-time=14d` löscht alle Einträge, die älter als "
   "14 Tage sind. Vorsicht: Das lässt sich nicht rückgängig machen, prüfe vorher, ob du alte Meldungen noch brauchst.",
   "The first line shows how much space the journal takes; `--vacuum-time=14d` deletes all entries older than 14 days. "
   "Careful: this cannot be undone, so check first whether you still need old messages.")

_c("service_debug",
   ["Wie finde ich heraus, warum ein systemd-Dienst nicht startet?",
    "dienst startet nicht failed status",
    "systemctl status zeigt failed – was jetzt?",
    "fehlersuche bei systemd units"],
   ["How do I find out why a systemd service won't start?",
    "service won't start, failed status",
    "systemctl status says failed, what now?",
    "troubleshooting systemd units"],
   r"""
systemctl --failed
systemctl status «meine-app§my-app».service
journalctl -u «meine-app§my-app».service -b -n 100 --no-pager
systemctl cat «meine-app§my-app».service
sudo systemd-analyze verify /etc/systemd/system/«meine-app§my-app».service
""",
   "`systemctl status` zeigt Zustand, Exit-Code und die letzten Logzeilen, `journalctl -u ... -b` die vollständigen "
   "Meldungen seit dem Booten. `systemctl cat` zeigt die tatsächlich geladene Unit, und `systemd-analyze verify` "
   "findet Tippfehler in der Datei; häufige Ursachen sind relative Pfade in `ExecStart` und fehlende Rechte des "
   "Benutzers.",
   "`systemctl status` shows the state, exit code and last log lines, and `journalctl -u ... -b` the full messages "
   "since boot. `systemctl cat` shows the unit that is actually loaded, and `systemd-analyze verify` finds typos in the "
   "file; common causes are relative paths in `ExecStart` and missing permissions for the user.")

_c("logrotate_config",
   ["Wie richte ich Logrotation für die Logdateien meiner Anwendung ein?",
    "logrotate konfiguration beispiel",
    "logs täglich rotieren und 14 tage behalten",
    "logdatei wird zu groß – automatisch rotieren"],
   ["How do I set up log rotation for my application's log files?",
    "logrotate configuration example",
    "rotate logs daily and keep 14 days",
    "log file is getting too big, rotate it automatically"],
   [("text", """
/var/log/«meine-app§my-app»/*.log {
    daily
    rotate 14
    compress
    delaycompress
    missingok
    notifempty
    create 0640 app app
    postrotate
        systemctl reload «meine-app§my-app».service > /dev/null 2>&1 || true
    endscript
}
""", "«/etc/logrotate.d/meine-app§/etc/logrotate.d/my-app»"),
    ("bash", """
sudo logrotate -d /etc/logrotate.d/«meine-app§my-app»
# «Sofort rotieren, auch wenn noch nicht fällig:§Force a rotation even if not due yet:» sudo logrotate -f /etc/logrotate.d/«meine-app§my-app»
""", "«Testen§Test»")],
   "Die Logs werden täglich rotiert, 14 alte Versionen bleiben erhalten und werden komprimiert, die jüngste dank "
   "`delaycompress` erst beim nächsten Lauf. `logrotate -d` zeigt nur, was passieren würde, `-f` erzwingt eine "
   "Rotation; `postrotate` sagt der Anwendung, dass sie ihre Logdatei neu öffnen soll.",
   "The logs are rotated daily, 14 old versions are kept and compressed, the newest one only on the next run thanks to "
   "`delaycompress`. `logrotate -d` only shows what would happen, and `-f` forces a rotation; `postrotate` tells the "
   "application to reopen its log file.")

_c("disk_hogs",
   ["Was frisst meinen Speicherplatz? Wie finde ich die größten Ordner?",
    "festplatte voll welche ordner sind am größten",
    "größte verzeichnisse finden du sort",
    "speicherfresser auf dem server finden"],
   ["What is eating my disk space? How do I find the biggest folders?",
    "disk full, which folders are the largest",
    "find the largest directories with du and sort",
    "find what's using space on the server"],
   r"""
sudo du -xh -d 1 / 2> /dev/null | sort -rh | head -n 15
""",
   "`du -d 1` zeigt die Größe jedes Ordners eine Ebene tief, `-x` bleibt auf demselben Dateisystem und `-h` gibt "
   "lesbare Einheiten aus, die `sort -rh` richtig sortiert. Danach gehst du in den größten Ordner und wiederholst den "
   "Befehl dort, z. B. mit `/var` statt `/`.",
   "`du -d 1` shows the size of each folder one level deep, `-x` stays on the same file system and `-h` prints "
   "readable units, which `sort -rh` sorts correctly. Then go into the biggest folder and repeat the command there, "
   "e.g. with `/var` instead of `/`.",
   follow=[("Gibt es dafür auch ein interaktives Werkzeug?", "Is there an interactive tool for this as well?",
            "# «Falls ncdu fehlt:§If ncdu is missing:» sudo apt install ncdu\nsudo ncdu -x /",
            "`ncdu` misst einmal alles und lässt dich dann mit den Pfeiltasten durch die Ordner navigieren, sortiert nach "
            "Größe. Mit `d` löschst du direkt im Programm; prüfe vorher genau, was du entfernst.",
            "`ncdu` measures everything once and then lets you browse the folders with the arrow keys, sorted by size. "
            "`d` deletes right inside the program, so check carefully what you remove first.")])

_c("ps_memory",
   ["Welche Prozesse verbrauchen am meisten Arbeitsspeicher?",
    "prozesse nach ram sortieren",
    "speicherfresser prozess finden linux",
    "ps sort nach speicher"],
   ["Which processes use the most memory?",
    "sort processes by ram",
    "find the process that eats memory on linux",
    "ps sorted by memory"],
   r"""
ps -eo pid,user,%mem,rss,comm --sort=-rss | head -n 11
""",
   "`-o` wählt die Spalten, `rss` ist der tatsächlich belegte Arbeitsspeicher in KiB, und `--sort=-rss` sortiert "
   "absteigend danach. `head -n 11` zeigt die Kopfzeile und die zehn größten Prozesse.",
   "`-o` selects the columns, `rss` is the memory actually in use in KiB, and `--sort=-rss` sorts by it in descending "
   "order. `head -n 11` shows the header plus the ten largest processes.")

_c("port_check_devtcp",
   ["Wie prüfe ich ohne telnet oder nc, ob ein Port auf einem Server offen ist?",
    "port erreichbar testen bash /dev/tcp",
    "ist port 443 offen – ohne zusätzliche tools",
    "tcp verbindung testen in bash"],
   ["How do I check whether a port on a server is open without telnet or nc?",
    "test whether a port is reachable with bash /dev/tcp",
    "is port 443 open, without extra tools",
    "test a tcp connection in bash"],
   r"""
if timeout 3 bash -c '< /dev/tcp/example.com/443' 2> /dev/null; then
    echo "«Port 443 ist offen§port 443 is open»"
else
    echo "«Port 443 ist zu oder nicht erreichbar§port 443 is closed or unreachable»"
fi
""",
   "Bash öffnet bei einer Umleitung von `/dev/tcp/host/port` eine TCP-Verbindung; gelingt sie, ist der Port offen. "
   "`timeout 3` bricht nach drei Sekunden ab, falls eine Firewall die Pakete still verwirft.",
   "When you redirect from `/dev/tcp/host/port`, bash opens a TCP connection; if it succeeds, the port is open. "
   "`timeout 3` gives up after three seconds in case a firewall silently drops the packets.")

_c("kill_port_process",
   ["Wie beende ich den Prozess, der Port 8080 belegt?",
    "port freigeben linux prozess killen",
    "address already in use – prozess beenden",
    "lsof -t -i mit kill beispiel"],
   ["How do I stop the process that is using port 8080?",
    "free up a port on linux by killing the process",
    "address already in use, kill the process",
    "lsof -t -i with kill example"],
   r"""
sudo lsof -i :8080
sudo lsof -t -i tcp:8080 -s tcp:listen | xargs -r sudo kill
""",
   "Die erste Zeile zeigt, welches Programm den Port belegt, damit du nicht versehentlich das Falsche beendest. "
   "`-t` gibt nur die PIDs aus, `-s tcp:listen` beschränkt auf lauschende Prozesse, und `xargs -r` ruft `kill` nur "
   "auf, wenn es eine PID gibt; erst wenn der Prozess nicht reagiert, hilft `kill -9`.",
   "The first line shows which program is using the port, so you don't stop the wrong one by accident. `-t` prints "
   "only the PIDs, `-s tcp:listen` limits it to listening processes, and `xargs -r` only calls `kill` if there is a "
   "PID; only if the process doesn't react should you use `kill -9`.")

_c("user_management",
   ["Wie lege ich einen neuen Benutzer an und füge ihn einer Gruppe hinzu?",
    "neuen benutzer anlegen und in die docker gruppe aufnehmen",
    "benutzer erstellen und einer gruppe zuweisen"],
   ["How do I create a new user and add them to a group?",
    "create a user and add them to the docker group",
    "new linux user that belongs to a group"],
   r"""
sudo useradd -m -s /bin/bash -c "«Deploy-Benutzer§Deploy user»" deploy
sudo passwd deploy
sudo usermod -aG docker deploy
id deploy
""",
   "`-m` legt das Home-Verzeichnis an, `-s` die Login-Shell. Achtung: `usermod -G` ohne `-a` ersetzt alle "
   "bisherigen Zusatzgruppen, deshalb immer `-aG`; die neue Gruppe gilt erst nach erneutem Anmelden.",
   "`-m` creates the home directory and `-s` sets the login shell. Warning: `usermod -G` without `-a` replaces all "
   "existing supplementary groups, so always use `-aG`; the new group only applies after logging in again.",
   follow=[("Und wie lösche ich einen Benutzer wieder?", "And how do I delete a user again?",
            r"""
sudo userdel deploy
# «Samt Home-Verzeichnis, unwiderruflich:§Including the home directory, irreversible:» sudo userdel -r deploy
""",
            "`userdel` entfernt nur das Konto, `-r` löscht zusätzlich Home-Verzeichnis und Mail-Spool. Vorsicht: Das "
            "lässt sich nicht rückgängig machen, sichere wichtige Dateien vorher.",
            "`userdel` removes only the account, and `-r` also deletes the home directory and mail spool. Careful: this "
            "cannot be undone, so back up important files first.")])

_c("user_create",
   ["useradd mit home verzeichnis",
    "linux benutzer mit passwort anlegen",
    "neuen benutzer auf dem server erstellen"],
   ["useradd with a home directory",
    "create a linux user with a password",
    "add a new user account on the server"],
   r"""
sudo useradd -m -s /bin/bash deploy
sudo passwd deploy
""",
   "`useradd -m` legt den Benutzer samt Home-Verzeichnis an, `-s /bin/bash` setzt die Login-Shell, und `passwd` vergibt "
   "das Passwort. Unter Debian und Ubuntu geht es auch geführt mit `sudo adduser deploy`.",
   "`useradd -m` creates the user with a home directory, `-s /bin/bash` sets the login shell, and `passwd` sets the "
   "password. On Debian and Ubuntu, `sudo adduser deploy` walks you through it interactively.")

_c("user_to_group",
   ["benutzer zur gruppe docker hinzufügen",
    "bestehenden benutzer in eine gruppe aufnehmen",
    "usermod -aG erklärt"],
   ["add a user to the docker group",
    "put an existing user into a group",
    "usermod -aG explained"],
   r"""
sudo usermod -aG docker deploy
id deploy
""",
   "`-aG` fügt den Benutzer zusätzlich zur Gruppe `docker` hinzu, `id` zeigt die Mitgliedschaften. Achtung: `-G` ohne "
   "`-a` ersetzt alle bisherigen Zusatzgruppen; die neue Gruppe gilt erst nach erneutem Anmelden.",
   "`-aG` adds the user to the `docker` group in addition to the existing ones, and `id` shows the memberships. "
   "Warning: `-G` without `-a` replaces all supplementary groups; the new group only applies after logging in again.")

_c("group_shared_dir",
   ["Wie richte ich einen Ordner ein, in dem alle Mitglieder einer Gruppe gemeinsam arbeiten können?",
    "gemeinsamer ordner für eine gruppe linux",
    "team ordner mit gemeinsamen schreibrechten anlegen"],
   ["How do I set up a folder where all members of a group can work together?",
    "shared folder for a group on linux",
    "create a team directory with shared write access"],
   r"""
sudo groupadd team
sudo usermod -aG team «anna§alice»
sudo mkdir -p /srv/team
sudo chgrp team /srv/team
sudo chmod 2775 /srv/team
sudo setfacl -d -m g::rwx /srv/team
""",
   "Die `2` vor `775` setzt das setgid-Bit: Neue Dateien im Ordner gehören automatisch der Gruppe `team` statt der "
   "Hauptgruppe des Erstellers. `775` gibt Besitzer und Gruppe volle Rechte, alle anderen dürfen nur lesen und den "
   "Ordner öffnen; die Standard-ACL aus `setfacl -d` (Paket `acl`) macht neue Dateien auch bei `umask 022` für die "
   "Gruppe schreibbar.",
   "The `2` in front of `775` sets the setgid bit: new files in the folder automatically belong to the `team` group "
   "instead of the creator's primary group. `775` gives the owner and group full rights, while everyone else may only "
   "read and enter the folder; the default ACL from `setfacl -d` (package `acl`) keeps new files writable for the "
   "group even with `umask 022`.")

_c("setgid_explain",
   ["setgid bit auf ordner erklärt",
    "chmod 2775 bedeutung",
    "Was macht die 2 vor 775?"],
   ["setgid bit on a directory explained",
    "what does chmod 2775 mean",
    "what does the 2 in front of 775 do"],
   r"""
ls -ld /srv/team
# «setgid setzen, die führende 2:§Set setgid with the leading 2:» sudo chmod 2775 /srv/team
""",
   "Die führende `2` in `chmod 2775` setzt das setgid-Bit: Neue Dateien und Unterordner übernehmen die Gruppe des "
   "Ordners statt der Hauptgruppe dessen, der sie anlegt. In `ls -ld` erkennst du es am `s` bei den Gruppenrechten, "
   "etwa `drwxrwsr-x`.",
   "The leading `2` in `chmod 2775` sets the setgid bit: new files and subfolders take the folder's group instead of "
   "the creator's primary group. In `ls -ld` you see it as an `s` in the group permissions, such as `drwxrwsr-x`.")

_c("sudoers_entry",
   ["Wie erlaube ich einem Benutzer, einen bestimmten Befehl ohne Passwort mit sudo auszuführen?",
    "sudoers eintrag nopasswd",
    "visudo sicher bearbeiten",
    "sudo rechte nur für einen befehl"],
   ["How do I allow a user to run one specific command with sudo without a password?",
    "sudoers nopasswd entry",
    "edit sudoers safely with visudo",
    "sudo rights for a single command"],
   [("bash", "sudo visudo -f /etc/sudoers.d/deploy", ""),
    ("text", "deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart «meine-app§my-app».service",
     "«Inhalt der Datei§Content of the file»")],
   "`visudo` prüft die Syntax vor dem Speichern, ein Tippfehler direkt in `/etc/sudoers` kann dich sonst komplett "
   "aussperren. Die Regel erlaubt `deploy` genau diesen einen Befehl mit genau diesen Argumenten, gib also immer den "
   "vollen Pfad an.",
   "`visudo` checks the syntax before saving; a typo made directly in `/etc/sudoers` can lock you out completely. The "
   "rule allows `deploy` exactly this one command with exactly these arguments, so always give the full path.")

_c("env_permanent",
   ["Wie setze ich eine Umgebungsvariable dauerhaft für meinen Benutzer?",
    "umgebungsvariable bleibt nach neustart nicht erhalten",
    "variable dauerhaft exportieren linux",
    "wo trage ich export dauerhaft ein"],
   ["How do I set an environment variable permanently for my user?",
    "environment variable is gone after a restart",
    "export a variable permanently on linux",
    "where do I put export so it sticks"],
   r"""
echo 'export EDITOR=nano' >> ~/.bashrc
source ~/.bashrc
echo "$EDITOR"
""",
   "`~/.bashrc` wird bei jeder neuen interaktiven Bash gelesen, `source` lädt sie sofort in die aktuelle Shell. Für "
   "Variablen, die auch grafische Programme sehen sollen, eignet sich `~/.profile`, systemweit gilt "
   "`/etc/environment` (dort ohne `export`, nur `NAME=wert`).",
   "`~/.bashrc` is read by every new interactive bash, and `source` loads it into the current shell right away. For "
   "variables that graphical programs should see too, use `~/.profile`; system-wide there is `/etc/environment` "
   "(there without `export`, just `NAME=value`).")

_c("path_add_once",
   ["Wie füge ich einen Ordner zum PATH hinzu, ohne dass er doppelt eingetragen wird?",
    "~/.local/bin dauerhaft in den path",
    "PATH erweitern in der bashrc",
    "beim hinzufügen zum path keine doppelten einträge erzeugen"],
   ["How do I add a folder to PATH without adding it twice?",
    "add ~/.local/bin to PATH permanently",
    "extend PATH in .bashrc",
    "add to PATH without creating duplicate entries"],
   r"""
case ":$PATH:" in
    *":$HOME/.local/bin:"*) ;;
    *) export PATH="$HOME/.local/bin:$PATH" ;;
esac
""",
   "Die Doppelpunkte um `$PATH` sorgen dafür, dass auch der erste und der letzte Eintrag gefunden werden; nur wenn "
   "der Ordner fehlt, wird er vorne angefügt. Trag den Block in `~/.bashrc` ein, dann bleibt PATH auch bei mehrfachem "
   "`source ~/.bashrc` sauber.",
   "The colons around `$PATH` make sure the first and last entries are found as well; the folder is only prepended if "
   "it is missing. Put the block in `~/.bashrc`, and PATH stays clean even if you run `source ~/.bashrc` several times.")

_s("load_check",
   ["Schreib ein Skript, das warnt, wenn die Systemlast höher ist als die Anzahl der CPU-Kerne.",
    "load average überwachen skript",
    "cpu last prüfen bash mit kommazahlen",
    "warnung bei hoher serverlast"],
   ["Write a script that warns when the system load is higher than the number of CPU cores.",
    "monitor the load average with a script",
    "check cpu load in bash with decimal numbers",
    "warning on high server load"],
   r"""
#!/bin/bash
cores=$(nproc)
read -r load1 _ < /proc/loadavg

if awk -v l="$load1" -v c="$cores" 'BEGIN { exit !(l > c) }'; then
    echo "«WARNUNG: Last $load1 bei $cores Kernen§WARNING: load $load1 on $cores cores»"
    exit 1
fi
echo "«OK: Last $load1 bei $cores Kernen§OK: load $load1 on $cores cores»"
""",
   "Die erste Zahl in `/proc/loadavg` ist die Last der letzten Minute. Bash rechnet nur mit ganzen Zahlen, deshalb "
   "vergleicht awk die Kommazahl: `exit !(l > c)` liefert 0, also „wahr“, wenn die Last größer als die Kernzahl ist.",
   "The first number in `/proc/loadavg` is the load over the last minute. Bash only does integer math, so awk "
   "compares the decimal number: `exit !(l > c)` returns 0, meaning \"true\", when the load is higher than the number "
   "of cores.")

_c("date_math",
   ["Wie rechne ich in Bash mit Datumsangaben, z. B. gestern oder in 30 Tagen?",
    "datum von gestern im format jjjj-mm-tt",
    "unix zeitstempel in datum umwandeln",
    "tage zwischen zwei daten berechnen bash"],
   ["How do I do date math in bash, e.g. yesterday or 30 days from now?",
    "yesterday's date in yyyy-mm-dd format",
    "convert a unix timestamp to a date",
    "calculate the days between two dates in bash"],
   r"""
date -d "yesterday" +%F
date -d "+30 days" +%F
date -d "2024-03-01 -1 day" +%F    # 2024-02-29
date -d @1700000000 +"%F %T"        # «Unix-Zeit in Datum§Unix time to date»
date +%s                            # «jetzt als Unix-Zeit§now as Unix time»
# «Tage zwischen zwei Daten:§days between two dates:» 23
echo $(( ($(date -u -d 2024-12-24 +%s) - $(date -u -d 2024-12-01 +%s)) / 86400 ))
""",
   "GNU `date -d` versteht Angaben wie `yesterday`, `+30 days` oder `@sekunden`, `+%F` formatiert als "
   "`JJJJ-MM-TT`. Für Differenzen rechnest du beide Daten in Sekunden seit 1970 um und teilst durch 86400; `-u` "
   "rechnet in UTC, sonst fehlt nach der Umstellung auf Sommerzeit eine Stunde, und das Ergebnis ist einen Tag zu "
   "klein. Unter macOS schreibst du für gestern `date -v-1d`.",
   "GNU `date -d` understands values like `yesterday`, `+30 days` or `@seconds`, and `+%F` formats as `YYYY-MM-DD`. "
   "For differences, convert both dates to seconds since 1970 and divide by 86400; `-u` works in UTC, otherwise the "
   "switch to daylight saving time costs an hour and the result is one day short. On macOS, yesterday is "
   "`date -v-1d`.")


# ============================================================================ SSH
_kat("ssh")

_c("ssh_config_hosts",
   ["Wie lege ich in ~/.ssh/config Kurznamen für meine Server an?",
    "ssh config datei beispiel",
    "ssh mit alias statt user@host -p 2222",
    "Wie muss ich nicht jedes Mal Benutzer, Port und Schlüssel bei ssh angeben?"],
   ["How do I set up short names for my servers in ~/.ssh/config?",
    "ssh config file example",
    "ssh with an alias instead of user@host -p 2222",
    "How do I avoid typing user, port and key every time I use ssh?"],
   [("text", """
Host web
    HostName web1.example.com
    User deploy
    Port 2222
    IdentityFile ~/.ssh/id_ed25519

Host *
    ServerAliveInterval 60
""", "~/.ssh/config"),
    ("bash", """
ssh web
# «Kopieren geht genauso:§Copying works the same way:» scp «bericht.pdf§report.pdf» web:/tmp/
# «Falls SSH „Bad owner or permissions“ meldet:§If SSH reports "Bad owner or permissions":» chmod 600 ~/.ssh/config
""", "«Benutzen§Use it»")],
   "Danach reicht `ssh web` statt `ssh -p 2222 -i ~/.ssh/id_ed25519 deploy@web1.example.com`, und auch `scp`, "
   "`rsync` und `git` verwenden den Kurznamen. `Host *` gilt für alle Server; `ServerAliveInterval 60` verhindert, "
   "dass untätige Verbindungen getrennt werden.",
   "After that, `ssh web` is enough instead of `ssh -p 2222 -i ~/.ssh/id_ed25519 deploy@web1.example.com`, and `scp`, "
   "`rsync` and `git` use the short name too. `Host *` applies to every server; `ServerAliveInterval 60` keeps idle "
   "connections from being dropped.")

_c("ssh_copy_key_manual",
   ["Wie kopiere ich meinen öffentlichen SSH-Schlüssel ohne ssh-copy-id auf einen Server?",
    "authorized_keys von hand befüllen",
    "public key auf server übertragen ohne ssh-copy-id"],
   ["How do I copy my public SSH key to a server without ssh-copy-id?",
    "fill authorized_keys by hand",
    "transfer a public key to a server without ssh-copy-id"],
   r"""
ssh deploy@server.example.com 'mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys' < ~/.ssh/id_ed25519.pub
""",
   "Der Befehl hängt auf dem Server deinen öffentlichen Schlüssel an `~/.ssh/authorized_keys` an und setzt die Rechte, "
   "die SSH verlangt; bei anderem Port gibst du `-p 2222` mit. Kopiere nie den privaten Schlüssel, also die Datei "
   "ohne `.pub`.",
   "The command appends your public key to `~/.ssh/authorized_keys` on the server and sets the permissions SSH "
   "requires; for another port add `-p 2222`. Never copy the private key, the file without `.pub`.")

_c("ssh_copy_id_port",
   ["Wie kopiere ich meinen öffentlichen SSH-Schlüssel auf einen Server mit anderem Port?",
    "ssh-copy-id mit port 2222",
    "ssh schlüssel auf server mit port 2222 übertragen"],
   ["How do I copy my public SSH key to a server on another port?",
    "ssh-copy-id with port 2222",
    "install an ssh key on a server listening on port 2222"],
   r"""
ssh-copy-id -i ~/.ssh/id_ed25519.pub -p 2222 deploy@server.example.com
""",
   "`-i` wählt den öffentlichen Schlüssel und `-p` den Port. `ssh-copy-id` trägt den Schlüssel auf dem Server in "
   "`~/.ssh/authorized_keys` ein und fragt dabei einmal nach dem Passwort.",
   "`-i` selects the public key and `-p` the port. `ssh-copy-id` adds the key to `~/.ssh/authorized_keys` on the "
   "server and asks for your password once while doing so.")

_c("ssh_tunnel_local",
   ["Wie greife ich über einen SSH-Tunnel auf eine Datenbank zu, die nur auf dem Server erreichbar ist?",
    "ssh local port forwarding beispiel",
    "ssh -L erklärt",
    "postgres auf dem server lokal erreichbar machen"],
   ["How do I reach a database that's only accessible on the server through an SSH tunnel?",
    "ssh local port forwarding example",
    "ssh -L explained",
    "make postgres on the server reachable locally"],
   r"""
ssh -N -L 15432:localhost:5432 deploy@db.example.com
psql -h localhost -p 15432 -U app «meinedb§mydb»
""",
   "`-L 15432:localhost:5432` leitet deinen lokalen Port 15432 durch die SSH-Verbindung an Port 5432 auf dem Server "
   "weiter; `localhost` ist dabei aus Sicht des Servers gemeint. `-N` öffnet keine Shell, und solange der Befehl läuft, "
   "verbindest du dich im zweiten Terminal mit `localhost:15432`.",
   "`-L 15432:localhost:5432` forwards your local port 15432 through the SSH connection to port 5432 on the server; "
   "`localhost` is seen from the server's side here. `-N` opens no shell, and while the command runs you connect to "
   "`localhost:15432` in a second terminal.",
   follow=[("Und andersherum, meinen lokalen Dienst auf dem Server freigeben?",
            "And the other way round, expose my local service on the server?",
            "ssh -N -R 8080:localhost:3000 deploy@server.example.com",
            "`-R` öffnet Port 8080 auf dem Server und leitet ihn an Port 3000 auf deinem Rechner weiter. Standardmäßig ist "
            "der Port nur auf dem Server selbst erreichbar, für Zugriffe von außen braucht es `GatewayPorts` in der "
            "sshd-Konfiguration.",
            "`-R` opens port 8080 on the server and forwards it to port 3000 on your machine. By default the port is only "
            "reachable on the server itself; access from outside needs `GatewayPorts` in the sshd configuration.")])

_c("ssh_socks_proxy",
   ["Wie nutze ich eine SSH-Verbindung als SOCKS-Proxy?",
    "ssh -D beispiel",
    "über den server surfen mit ssh",
    "dynamic port forwarding erklärt"],
   ["How do I use an SSH connection as a SOCKS proxy?",
    "ssh -D example",
    "browse through the server with ssh",
    "dynamic port forwarding explained"],
   r"""
ssh -N -D 1080 deploy@server.example.com
curl --socks5-hostname localhost:1080 https://example.com
""",
   "`-D 1080` startet auf deinem Rechner einen SOCKS-Proxy, dessen Verbindungen vom Server aus ins Netz gehen. "
   "`--socks5-hostname` lässt auch die DNS-Auflösung über den Server laufen; im Browser trägst du `localhost:1080` als "
   "SOCKS5-Proxy ein.",
   "`-D 1080` starts a SOCKS proxy on your machine whose connections go out to the network from the server. "
   "`--socks5-hostname` also resolves DNS through the server; in a browser, set `localhost:1080` as the SOCKS5 proxy.")

_c("ssh_jump_host",
   ["Wie verbinde ich mich über einen Jump-Host (Bastion) mit einem internen Server?",
    "ssh -J erklärt",
    "proxyjump in der ssh config",
    "ssh über einen zwischenserver"],
   ["How do I connect to an internal server through a jump host (bastion)?",
    "ssh -J explained",
    "proxyjump in the ssh config",
    "ssh through an intermediate server"],
   [("bash", "ssh -J deploy@bastion.example.com deploy@10.0.1.20", ""),
    ("text", """
Host intern
    HostName 10.0.1.20
    User deploy
    ProxyJump deploy@bastion.example.com
""", "«Dauerhaft in ~/.ssh/config§Permanently in ~/.ssh/config»")],
   "`-J` baut zuerst die Verbindung zum Jump-Host auf und von dort weiter zum Ziel; dein Schlüssel bleibt dabei auf "
   "deinem Rechner. Mit dem Eintrag in `~/.ssh/config` reicht danach `ssh intern`.",
   "`-J` first connects to the jump host and from there on to the target; your key stays on your machine the whole "
   "time. With the entry in `~/.ssh/config`, `ssh intern` is enough afterwards.")

_c("ssh_remote_commands",
   ["Wie führe ich Befehle oder ein lokales Skript auf einem entfernten Server per SSH aus?",
    "ssh befehl remote ausführen ohne einloggen",
    "mehrere befehle über ssh"],
   ["How do I run commands or a local script on a remote server over SSH?",
    "run a remote command with ssh without logging in",
    "several commands over ssh"],
   r"""
ssh deploy@server.example.com 'df -h /; uptime'
# «Ein lokales Skript auf dem Server ausführen:§Run a local script on the server:» ssh deploy@server.example.com 'bash -s' < «lokales-skript.sh§local-script.sh»
""",
   "Der Befehl in einfachen Anführungszeichen wird erst auf dem Server ausgewertet, `$HOME` wäre also das "
   "Home-Verzeichnis dort; mehrere Befehle trennst du darin mit `;` oder `&&`. `bash -s` liest ein Skript von stdin.",
   "The command in single quotes is only evaluated on the server, so `$HOME` would be the home directory there; "
   "separate several commands inside it with `;` or `&&`. `bash -s` reads a script from stdin.")

_c("ssh_remote_script",
   ["lokales skript auf server ausführen ssh bash -s",
    "Wie führe ich ein lokales Skript auf einem Server aus, ohne es zu kopieren?",
    "skript per ssh auf dem server starten"],
   ["run a local script on a server with ssh bash -s",
    "execute a local script remotely without copying it",
    "start my script on the server over ssh"],
   r"""
ssh deploy@server.example.com 'bash -s' < «lokales-skript.sh§local-script.sh»
# «Mit Argumenten für das Skript:§With arguments for the script:» ssh deploy@server.example.com 'bash -s -- --verbose /var/log' < «lokales-skript.sh§local-script.sh»
""",
   "`bash -s` liest das Skript von stdin und führt es auf dem Server aus, ohne dass die Datei dorthin kopiert werden "
   "muss. Alles hinter `--` landet als Argumente in `$1`, `$2` und so weiter.",
   "`bash -s` reads the script from stdin and runs it on the server, so the file never has to be copied there. "
   "Everything after `--` ends up as arguments in `$1`, `$2` and so on.")

_c("rsync_ssh_port_exclude",
   ["Wie nutze ich rsync über SSH mit anderem Port und schließe Ordner aus?",
    "rsync -e ssh -p beispiel",
    "projekt auf server hochladen ohne node_modules",
    "rsync exclude und fortschritt anzeigen"],
   ["How do I use rsync over SSH with a different port and exclude folders?",
    "rsync -e ssh -p example",
    "upload a project to a server without node_modules",
    "rsync exclude and show progress"],
   r"""
rsync -avzP -e "ssh -p 2222" --exclude='node_modules/' --exclude='*.log' «projekt§project»/ deploy@server.example.com:/srv/«projekt§project»/
""",
   "`-e \"ssh -p 2222\"` legt fest, wie rsync SSH aufruft, und `--exclude` überspringt Ordner und Muster. `-P` zeigt "
   "den Fortschritt und setzt abgebrochene Übertragungen fort; mit `-n` probierst du den Befehl vorher ohne "
   "Änderungen aus.",
   "`-e \"ssh -p 2222\"` sets how rsync calls SSH, and `--exclude` skips folders and patterns. `-P` shows progress and "
   "resumes interrupted transfers; with `-n` you can try the command first without changing anything.")

_c("ssh_agent",
   ["Wie muss ich die Passphrase meines SSH-Schlüssels nicht ständig eingeben?",
    "ssh-agent und ssh-add erklärt",
    "ssh schlüssel passphrase nur einmal eingeben"],
   ["How do I avoid typing my SSH key passphrase all the time?",
    "ssh-agent and ssh-add explained",
    "enter the ssh key passphrase only once"],
   r"""
eval "$(ssh-agent -s)"
ssh-add ~/.ssh/id_ed25519
# «Geladene Schlüssel anzeigen:§List the loaded keys:» ssh-add -l
""",
   "`ssh-agent` hält entsperrte Schlüssel im Speicher, `eval` setzt die Variablen, über die `ssh` ihn findet. Nach "
   "`ssh-add` gibst du die Passphrase einmal ein; auf den meisten Desktops läuft bereits ein Agent.",
   "`ssh-agent` keeps unlocked keys in memory, and `eval` sets the variables `ssh` uses to find it. After `ssh-add` "
   "you type the passphrase once; most desktops already run an agent.")

_c("ssh_agent_list",
   ["geladene ssh schlüssel anzeigen",
    "welche schlüssel kennt der ssh agent",
    "ssh-add -l erklärt"],
   ["list loaded ssh keys",
    "which keys does the ssh agent hold",
    "ssh-add -l explained"],
   "ssh-add -l",
   "`ssh-add -l` zeigt Fingerabdruck, Kommentar und Typ aller Schlüssel, die der laufende `ssh-agent` geladen hat. "
   "Meldet es „Could not open a connection“, läuft in dieser Shell kein Agent.",
   "`ssh-add -l` shows the fingerprint, comment and type of every key loaded into the running `ssh-agent`. If it says "
   "\"Could not open a connection\", no agent is running in this shell.")

# ============================================================================ Backups
_kat("backup")

_c("rsync_delete_mirror",
   ["Was macht rsync --delete genau und wie benutze ich es sicher?",
    "rsync spiegel mit --delete gefährlich?",
    "rsync --delete erklärt"],
   ["What exactly does rsync --delete do, and how do I use it safely?",
    "is rsync mirroring with --delete dangerous?",
    "rsync --delete explained"],
   r"""
rsync -a --delete --dry-run --itemize-changes «daten§data»/ /mnt/backup/«daten§data»/
# «Erst wenn die Ausgabe stimmt, ohne --dry-run ausführen; Gelöschtes wird aufgehoben:§Only when the output looks right, run it without --dry-run; deleted files are kept:»
# rsync -a --delete --backup --backup-dir="/mnt/backup/«geloescht§deleted»_$(date +%F)" «daten§data»/ /mnt/backup/«daten§data»/
""",
   "`--delete` löscht im Ziel alles, was es in der Quelle nicht mehr gibt, damit das Ziel ein exakter Spiegel ist. "
   "Vorsicht: Vertauschst du Quelle und Ziel oder vergisst den Schrägstrich, verschwinden Daten; deshalb zuerst der "
   "Testlauf mit `--dry-run`, und `--backup-dir` verschiebt gelöschte oder überschriebene Dateien in einen Ordner mit "
   "Datum, statt sie zu entfernen.",
   "`--delete` removes everything from the target that no longer exists in the source, so the target is an exact "
   "mirror. Careful: if you swap source and target or forget the slash, data disappears; that's why you do the test "
   "run with `--dry-run` first, and `--backup-dir` moves deleted or overwritten files into a dated folder instead of "
   "removing them.")

_c("rsync_mirror_apply",
   ["ordner exakt spiegeln mit rsync",
    "rsync gelöschte dateien im ziel aufheben",
    "Wie spiegele ich einen Ordner und sichere, was dabei gelöscht wird?"],
   ["mirror a folder exactly with rsync",
    "keep files rsync deletes in the target",
    "mirror with rsync but keep deleted files"],
   r"""
rsync -a --delete --dry-run --itemize-changes «daten§data»/ /mnt/backup/«daten§data»/
rsync -a --delete --backup --backup-dir="/mnt/backup/«geloescht§deleted»_$(date +%F)" «daten§data»/ /mnt/backup/«daten§data»/
""",
   "Die erste Zeile ist ein Testlauf und zeigt, was sich ändern würde; die zweite macht das Ziel zum exakten Spiegel "
   "und verschiebt dort gelöschte oder überschriebene Dateien in einen Ordner mit Datum. Vorsicht: Prüfe Quelle, Ziel "
   "und den Schrägstrich, bevor du die zweite Zeile ausführst.",
   "The first line is a test run that shows what would change; the second makes the target an exact mirror and moves "
   "files that would be deleted or overwritten there into a dated folder. Careful: check source, target and the "
   "trailing slash before you run the second line.")

_c("tar_exclude_verify",
   ["Wie schließe ich beim tar-Backup Ordner aus und prüfe danach das Archiv?",
    "tar --exclude beispiel",
    "backup mit datum ohne cache ordner"],
   ["How do I exclude folders from a tar backup and check the archive afterwards?",
    "tar --exclude example",
    "backup with the date, without the cache folder"],
   r"""
archive="«sicherung§backup»_$(date +%F).tar.gz"
tar -czf "$archive" --exclude='*.tmp' --exclude='«projekt§project»/cache' «projekt§project»
gzip -t "$archive" && tar -tzf "$archive" > /dev/null && echo "«Archiv ist in Ordnung§archive is OK»"
""",
   "`--exclude` nimmt Muster oder Pfade so, wie sie im Archiv stehen, und gehört bei GNU tar am besten vor die "
   "Quellen. `gzip -t` prüft die Komprimierung, `tar -tzf` liest das ganze Inhaltsverzeichnis; schlägt einer davon "
   "fehl, ist das Archiv beschädigt.",
   "`--exclude` takes patterns or paths as they appear in the archive and is best placed before the sources with GNU "
   "tar. `gzip -t` checks the compression and `tar -tzf` reads the whole table of contents; if either fails, the "
   "archive is damaged.")

_c("tar_verify",
   ["tar archiv auf fehler prüfen",
    "Ist mein tar.gz beschädigt?",
    "wie teste ich ein archiv ohne es zu entpacken"],
   ["check a tar archive for errors",
    "is my tar.gz corrupted?",
    "test an archive without extracting it"],
   r"""
gzip -t «sicherung.tar.gz§backup.tar.gz» && tar -tzf «sicherung.tar.gz§backup.tar.gz» > /dev/null && echo "«Archiv ist in Ordnung§archive is OK»"
""",
   "`gzip -t` prüft die Komprimierung, `tar -tzf` liest das ganze Inhaltsverzeichnis, ohne etwas zu entpacken. Nur "
   "wenn beides klappt, erscheint die Meldung; sonst zeigen die Befehle den Fehler an.",
   "`gzip -t` checks the compression and `tar -tzf` reads the whole table of contents without extracting anything. "
   "The message only appears if both succeed; otherwise the commands report the error.")

_s("backup_keep_last",
   ["Wie behalte ich nur die letzten 7 Backups und lösche ältere automatisch?",
    "alte backups löschen, nur die neuesten n behalten",
    "backup aufbewahrung nach anzahl statt alter",
    "alte backups im skript rotieren und löschen"],
   ["How do I keep only the last 7 backups and delete older ones automatically?",
    "delete old backups, keep only the newest n",
    "backup retention by count instead of age",
    "rotate backup files and delete old ones in a script"],
   r"""
#!/bin/bash
set -euo pipefail
shopt -s nullglob

backup_dir="${1:-$HOME/backups}"
keep="${2:-7}"

files=("$backup_dir"/backup_*.tar.gz)     # «Namen mit Datum: alphabetisch = zeitlich sortiert§dated names: alphabetical = chronological»
count=${#files[@]}

if (( count > keep )); then
    for old in "${files[@]:0:count-keep}"; do
        echo "«Lösche§Deleting» $old"
        rm -f -- "$old"
    done
fi
echo "«Behalten:§Kept:» $(( count < keep ? count : keep ))"
""",
   "Die Shell liefert Glob-Treffer alphabetisch sortiert; bei Namen wie `backup_2024-05-01.tar.gz` stehen die ältesten "
   "also vorne. `${files[@]:0:count-keep}` nimmt genau die überzähligen; prüfe das zuerst, indem du `rm` durch `echo` "
   "ersetzt.",
   "The shell returns glob matches in alphabetical order, so with names like `backup_2024-05-01.tar.gz` the oldest come "
   "first. `${files[@]:0:count-keep}` takes exactly the surplus ones; check it first by replacing `rm` with `echo`.")

_s("rsync_snapshots",
   ["Wie mache ich mit rsync platzsparende tägliche Snapshots mit Hardlinks?",
    "rsync --link-dest erklärt",
    "inkrementelles backup mit rsync wie time machine",
    "tägliche vollbackups ohne viel speicherplatz"],
   ["How do I make space-saving daily snapshots with rsync and hard links?",
    "rsync --link-dest explained",
    "incremental backup with rsync like time machine",
    "daily full backups without using much space"],
   r"""
#!/bin/bash
set -euo pipefail

src="${1:?«Quellordner fehlt§source folder missing»}"
dest="${2:?«Zielordner fehlt§target folder missing»}"
mkdir -p "$dest"
dest=$(cd -- "$dest" && pwd)       # «absoluter Pfad, sonst deutet rsync --link-dest relativ zum Ziel§absolute path, otherwise rsync resolves --link-dest relative to the target»
today="$dest/$(date +%F)"
latest="$dest/latest"

if [[ -d $latest ]]; then
    rsync -a --delete --link-dest="$latest" "$src"/ "$today"/
else
    rsync -a "$src"/ "$today"/
fi
ln -sfn "$today" "$latest"
echo "«Snapshot erstellt:§Snapshot created:» $today"
""",
   "`--link-dest` vergleicht mit dem letzten Snapshot: Unveränderte Dateien werden als Hardlink angelegt und "
   "belegen keinen zusätzlichen Platz, nur geänderte werden kopiert. Jeder Tagesordner ist trotzdem ein vollständiges "
   "Backup, das du einzeln löschen kannst; `latest` zeigt per Symlink auf den neuesten.",
   "`--link-dest` compares with the last snapshot: unchanged files are created as hard links and take no extra space, "
   "only changed files are copied. Every daily folder is still a complete backup that you can delete on its own; "
   "`latest` is a symlink to the newest one.")

_s("backup_robust",
   ["Schreib ein robustes Backup-Skript mit Log, Lock und Aufbewahrungsfrist.",
    "backup skript mit fehlerbehandlung, logdatei und löschen alter sicherungen",
    "professionelles bash backup skript mit aufbewahrungsfrist",
    "Backup-Skript für cron, das nicht doppelt läuft und alte Sicherungen löscht"],
   ["Write a robust backup script with a log, a lock and a retention period.",
    "backup script with error handling, a log file and cleanup of old backups",
    "production-ready bash backup script with a retention period",
    "backup script for cron that doesn't run twice and deletes old backups"],
   r"""
#!/bin/bash
set -euo pipefail

src="${1:?«Benutzung: $0 QUELLE ZIEL [TAGE]§Usage: $0 SOURCE DEST [DAYS]»}"
dest="${2:?«Benutzung: $0 QUELLE ZIEL [TAGE]§Usage: $0 SOURCE DEST [DAYS]»}"
days="${3:-14}"
logfile="$dest/backup.log"

mkdir -p "$dest"
exec 9> "$dest/.backup.lock"
flock -n 9 || { echo "«Backup läuft bereits§backup already running»" >&2; exit 1; }

log() { printf '%s %s\n' "$(date '+%F %T')" "$*" >> "$logfile"; }
trap 'log "«FEHLER in Zeile§ERROR on line» $LINENO"' ERR

archive="$dest/backup_$(date +%F_%H%M%S).tar.gz"
log "«Start:§Start:» $src -> $archive"
tar -czf "$archive.part" -C "$(dirname "$src")" "$(basename "$src")"
mv -- "$archive.part" "$archive"        # «erst nach Erfolg der endgültige Name§final name only after success»
log "«Fertig:§Done:» $(du -h "$archive" | cut -f1)"

find "$dest" -maxdepth 1 -name 'backup_*.tar.gz' -type f -mtime +"$days" -print -delete |
    while IFS= read -r old; do log "«Gelöscht:§Deleted:» $old"; done
""",
   "`flock -n` verhindert zwei gleichzeitige Läufe, die ERR-Falle schreibt Fehler samt Zeilennummer ins Log, und "
   "das Archiv bekommt erst nach erfolgreichem `tar` seinen endgültigen Namen. `-mtime +14 -delete` löscht nur "
   "Sicherungen, die älter als 14 Tage sind; prüfe die Frist, bevor du das Skript einsetzt.",
   "`flock -n` prevents two runs at once, the ERR trap writes errors with the line number to the log, and the archive "
   "only gets its final name after `tar` succeeded. `-mtime +14 -delete` removes only backups older than 14 days; check "
   "the retention period before you use the script.")

_c("tar_restore_single",
   ["Wie hole ich eine einzelne Datei aus einem tar-Backup zurück?",
    "nur eine datei aus tar.gz entpacken",
    "datei aus backup wiederherstellen tar",
    "tar einzelne datei in anderen ordner entpacken"],
   ["How do I restore a single file from a tar backup?",
    "extract just one file from a tar.gz",
    "restore a file from a backup with tar",
    "extract a single file from tar into another folder"],
   r"""
tar -tzf backup.tar.gz | grep 'config.ini'
mkdir -p restore
tar -xzf backup.tar.gz -C restore «projekt§project»/config.ini
""",
   "Zuerst suchst du mit `tar -tzf` den genauen Pfad im Archiv, denn beim Entpacken muss er exakt stimmen. `-C "
   "restore` entpackt in einen eigenen Ordner, damit die aktuelle Datei nicht überschrieben wird, bevor du beide "
   "verglichen hast.",
   "First use `tar -tzf` to find the exact path inside the archive, because it has to match exactly when extracting. "
   "`-C restore` extracts into a separate folder so the current file isn't overwritten before you have compared both.")

_c("backup_checksums",
   ["Wie prüfe ich mit Prüfsummen, ob ein Backup unbeschädigt ist?",
    "integrität von backups prüfen",
    "sha256sum -c erklärt"],
   ["How do I use checksums to check that a backup is undamaged?",
    "check backup integrity",
    "sha256sum -c explained"],
   r"""
# «Direkt nach dem Backup einmal erzeugen:§Create it once right after the backup:» sha256sum backup_*.tar.gz > SHA256SUMS
sha256sum -c SHA256SUMS
""",
   "`sha256sum -c` berechnet die Prüfsummen neu, vergleicht sie mit der gespeicherten Liste und meldet für jede Datei "
   "`OK` oder `FAILED`. Die Liste erzeugst du direkt nach dem Backup und bewahrst sie am besten getrennt davon auf.",
   "`sha256sum -c` recomputes the checksums, compares them with the saved list and reports `OK` or `FAILED` for each "
   "file. Create the list right after the backup and ideally keep it separate from the backup.")

_c("checksum_create",
   ["sha256sum datei erstellen und prüfen",
    "prüfsummen für backups erzeugen",
    "SHA256SUMS datei anlegen"],
   ["create and verify a sha256sum file",
    "generate checksums for backup archives",
    "make a SHA256SUMS file"],
   r"""
sha256sum backup_*.tar.gz > SHA256SUMS
sha256sum -c SHA256SUMS
""",
   "Die erste Zeile speichert für jedes Archiv die Prüfsumme samt Dateinamen. `sha256sum -c` berechnet sie später neu "
   "und meldet für jede Datei `OK` oder `FAILED`; bewahre `SHA256SUMS` am besten getrennt vom Backup auf.",
   "The first line stores the checksum and file name for each archive. `sha256sum -c` recomputes them later and "
   "reports `OK` or `FAILED` for each file; ideally keep `SHA256SUMS` separate from the backup.")

# ============================================================================ Netzwerk mit curl
_kat("netzwerk")

_c("curl_auth_headers",
   ["Wie schicke ich mit curl eigene Header, z. B. einen API-Token?",
    "curl mit bearer token im header",
    "curl -H mehrere header",
    "api mit authorization header abfragen"],
   ["How do I send custom headers with curl, e.g. an API token?",
    "curl bearer token header",
    "curl -H with several headers",
    "query an api with an authorization header"],
   r"""
curl -fsS \
    -H "Authorization: Bearer $API_TOKEN" \
    -H "Accept: application/json" \
    "https://api.example.com/v1/items"
""",
   "Jedes `-H` setzt einen Header; der Token kommt aus der Umgebungsvariablen `API_TOKEN`, damit er nicht im Skript "
   "steht. `-f` lässt curl bei HTTP-Fehlern wie 401 mit einem Fehlercode enden, `-sS` blendet den Fortschritt aus, "
   "zeigt aber Fehler.",
   "Each `-H` sets one header; the token comes from the `API_TOKEN` environment variable so it isn't stored in the "
   "script. `-f` makes curl exit with an error code on HTTP errors like 401, and `-sS` hides the progress meter but "
   "still shows errors.")

_s("curl_status_and_body",
   ["Wie bekomme ich mit curl gleichzeitig den HTTP-Statuscode und die Antwort?",
    "statuscode und body getrennt in variablen",
    "curl -w http_code mit antwort",
    "api antwort im skript auswerten je nach status"],
   ["How do I get both the HTTP status code and the response body with curl?",
    "status code and body in separate variables",
    "curl -w http_code together with the response",
    "handle an api response in a script depending on the status"],
   r"""
#!/bin/bash
url="${1:-https://api.example.com/v1/status}"

response=$(curl -sS -w '\n%{http_code}' "$url") || { echo "«Keine Verbindung§No connection»" >&2; exit 2; }
status=${response##*$'\n'}
body=${response%$'\n'*}

if (( status >= 200 && status < 300 )); then
    echo "OK ($status): $body"
else
    echo "«Fehler§Error» $status: $body" >&2
    exit 1
fi
""",
   "`-w '\\n%{http_code}'` hängt den Statuscode in einer eigenen Zeile an die Antwort an. `${response##*$'\\n'}` holt "
   "die letzte Zeile, also den Code, und `${response%$'\\n'*}` den Rest; ohne `-f` bekommst du auch bei Fehlern die "
   "Antwort des Servers zu sehen.",
   "`-w '\\n%{http_code}'` appends the status code on its own line after the response. `${response##*$'\\n'}` takes "
   "the last line, the code, and `${response%$'\\n'*}` the rest; without `-f` you still see the server's response "
   "for errors.")

_c("curl_post_json_file",
   ["Wie sende ich mit curl JSON aus einer Datei oder aus Variablen per POST?",
    "curl --data @datei.json",
    "json datei an api schicken"],
   ["How do I POST JSON from a file or from variables with curl?",
    "curl --data @file.json",
    "send a json file to an api"],
   r"""
curl -fsS -H "Content-Type: application/json" --data @payload.json "https://api.example.com/v1/orders"
# «Aus Shell-Variablen statt aus der Datei:§From shell variables instead of the file:»
# jq -n --arg name "«Tastatur§keyboard»" '{name: $name}' | curl -fsS -H "Content-Type: application/json" --data @- "https://api.example.com/v1/orders"
""",
   "`--data @payload.json` liest den Inhalt aus der Datei und schickt ihn per POST. Für Werte aus Variablen baut "
   "`jq -n` korrekt maskiertes JSON, das `@-` von stdin liest.",
   "`--data @payload.json` reads the body from the file and sends it as POST. For values from variables, `jq -n` builds "
   "properly escaped JSON, which `@-` reads from stdin.")

_c("curl_post_json_vars",
   ["post request mit json aus variablen",
    "Wie schicke ich JSON aus Shell-Variablen mit curl?",
    "curl post mit jq aus variablen"],
   ["post request with json built from variables",
    "post json built from shell variables with curl",
    "post a jq-built payload with curl"],
   r"""
name="«Tastatur§keyboard»"
qty=2
jq -n --arg name "$name" --argjson qty "$qty" '{name: $name, qty: $qty}' |
    curl -fsS -H "Content-Type: application/json" --data @- "https://api.example.com/v1/orders"
""",
   "`jq -n` baut das JSON aus den Shell-Variablen, so sind Anführungszeichen und Sonderzeichen in den Werten korrekt "
   "maskiert. `--data @-` liest den Inhalt von stdin und schickt ihn per POST.",
   "`jq -n` builds the JSON from the shell variables, so quotes and special characters in the values are escaped "
   "correctly. `--data @-` reads the body from stdin and sends it as POST.")

_s("retry_backoff",
   ["Wie wiederhole ich einen Befehl mit wachsender Wartezeit (exponential backoff)?",
    "retry funktion mit backoff bash",
    "api aufruf mehrmals versuchen, wartezeit verdoppeln",
    "allgemeine retry funktion für beliebige befehle"],
   ["How do I retry a command with a growing delay (exponential backoff)?",
    "retry function with backoff in bash",
    "retry an api call and double the wait each time",
    "generic retry function for any command"],
   r"""
#!/bin/bash
retry() {
    local max=$1 delay=1 attempt=1
    shift
    until "$@"; do
        if (( attempt >= max )); then
            echo "«Aufgegeben nach $attempt Versuchen:§Giving up after $attempt attempts:» $*" >&2
            return 1
        fi
        echo "«Versuch $attempt fehlgeschlagen, neuer Versuch in ${delay}s ...§Attempt $attempt failed, retrying in ${delay}s ...»" >&2
        sleep "$delay"
        attempt=$((attempt + 1))
        delay=$((delay * 2))
    done
}

retry 5 curl -fsS -o /dev/null "https://api.example.com/health"
""",
   "`retry` führt den übergebenen Befehl samt Argumenten mit `\"$@\"` aus und wartet nach jedem Fehlschlag doppelt so "
   "lange: 1, 2, 4, 8 Sekunden. Nach `max` Versuchen gibt die Funktion 1 zurück, sodass das Skript darauf reagieren "
   "kann; curl selbst kann mit `--retry 5` ebenfalls wiederholen.",
   "`retry` runs the given command with its arguments via `\"$@\"` and waits twice as long after each failure: 1, 2, "
   "4, 8 seconds. After `max` attempts the function returns 1 so the script can react; curl itself can also retry "
   "with `--retry 5`.")

_c("curl_timing",
   ["Wie messe ich mit curl, wie lange DNS, Verbindung und Antwort einer Webseite dauern?",
    "curl ladezeit messen",
    "time to first byte mit curl",
    "curl -w zeiten anzeigen"],
   ["How do I measure DNS, connect and response times of a website with curl?",
    "measure load time with curl",
    "time to first byte with curl",
    "show timings with curl -w"],
   r"""
curl -o /dev/null -sS -w 'dns:     %{time_namelookup}s\nconnect: %{time_connect}s\nttfb:    %{time_starttransfer}s\ntotal:   %{time_total}s\n' "https://example.com"
""",
   "`-w` gibt nach der Übertragung die Messwerte aus: Namensauflösung, aufgebaute Verbindung, erstes Byte der Antwort "
   "(TTFB) und Gesamtzeit, jeweils in Sekunden seit dem Start. `-o /dev/null` verwirft den Seiteninhalt.",
   "`-w` prints the measurements after the transfer: name lookup, established connection, first byte of the response "
   "(TTFB) and total time, each in seconds since the start. `-o /dev/null` discards the page content.")

_c("curl_download_resume",
   ["Wie lade ich eine große Datei mit curl herunter und setze einen Abbruch fort?",
    "download fortsetzen curl -C -",
    "curl download mit weiterleitungen und wiederholungen",
    "abgebrochenen download weitermachen"],
   ["How do I download a large file with curl and resume after an interruption?",
    "resume a download with curl -C -",
    "curl download following redirects and retrying",
    "continue an interrupted download"],
   r"""
curl -fL --retry 3 -C - -o ubuntu.iso "https://example.com/ubuntu.iso"
""",
   "`-L` folgt Weiterleitungen, `--retry 3` versucht es bei vorübergehenden Fehlern erneut, und `-C -` setzt einen "
   "Download an der Stelle fort, an der die vorhandene Datei aufhört. Das funktioniert nur, wenn der Server "
   "Teildownloads (Range-Anfragen) unterstützt.",
   "`-L` follows redirects, `--retry 3` tries again on temporary errors, and `-C -` resumes the download where the "
   "existing file ends. This only works if the server supports partial downloads (range requests).")


# ============================================================================ Fehlersuche
_kat("fehlersuche")

_c("debug_trace",
   ["Wie debugge ich ein Bash-Skript Schritt für Schritt?",
    "bash -x erklärt",
    "jeden ausgeführten befehl im skript anzeigen",
    "set -x mit zeilennummern"],
   ["How do I debug a bash script step by step?",
    "bash -x explained",
    "show every command a script runs",
    "set -x with line numbers"],
   [("bash", "bash -x ./«skript.sh§script.sh»", ""),
    ("bash", """
PS4='+ ${BASH_SOURCE##*/}:${LINENO}: '
set -x
""", "«Mit Dateiname und Zeilennummer, oben im Skript§With file name and line number, at the top of the script»")],
   "`bash -x` gibt jeden Befehl nach dem Einsetzen aller Variablen mit `+` davor aus, so siehst du, was wirklich "
   "ausgeführt wird. `PS4` legt dieses Präfix fest; die einfachen Anführungszeichen sorgen dafür, dass Dateiname und "
   "Zeilennummer erst bei jeder Zeile ausgewertet werden, und als root ignoriert Bash ein `PS4` aus der Umgebung, "
   "deshalb steht es im Skript.",
   "`bash -x` prints every command after all variables have been expanded, prefixed with `+`, so you see what really "
   "runs. `PS4` sets that prefix; the single quotes make sure the file name and line number are evaluated for each "
   "line, and when running as root bash ignores a `PS4` from the environment, which is why it goes in the script.",
   follow=[("Und nur für einen Teil des Skripts?", "And only for part of the script?",
            r"""
set -x
ls -l «daten§data»/
set +x
""",
            "`set -x` schaltet die Ausgabe an der Stelle im Skript ein, `set +x` wieder aus. So bleibt die Ausgabe "
            "übersichtlich, wenn du nur einen Abschnitt untersuchen willst.",
            "`set -x` turns the tracing on at that point in the script and `set +x` turns it off again. That keeps the "
            "output readable when you only want to look at one section.")])

_c("syntax_check_tools",
   ["Wie prüfe ich ein Skript auf Syntaxfehler, ohne es auszuführen?",
    "bash -n erklärt",
    "shellcheck benutzen",
    "skript auf typische fehler prüfen lassen"],
   ["How do I check a script for syntax errors without running it?",
    "bash -n explained",
    "how to use shellcheck",
    "have a script checked for common mistakes"],
   r"""
bash -n «skript.sh§script.sh» && echo "«Syntax ok§syntax ok»"
shellcheck «skript.sh§script.sh»
shellcheck -s sh «skript.sh§script.sh»
""",
   "`bash -n` liest das Skript nur ein und meldet Syntaxfehler wie fehlende `fi` oder `done`, führt aber nichts aus. "
   "`shellcheck` findet zusätzlich typische Fehler wie fehlende Anführungszeichen und erklärt jede Meldung mit einer "
   "Nummer (z. B. SC2086); `-s sh` prüft auf POSIX-Kompatibilität.",
   "`bash -n` only parses the script and reports syntax errors like a missing `fi` or `done`, without running "
   "anything. `shellcheck` also finds common mistakes like missing quotes and explains each warning with a number "
   "(e.g. SC2086); `-s sh` checks for POSIX compatibility.")

_c("compare_operators",
   ["Was ist der Unterschied zwischen [ und [[ und wann nehme ich = oder -eq?",
    "[ oder [[ in bash – was ist besser?",
    "string vergleich oder zahlenvergleich bash",
    "== -eq = unterschied"],
   ["What's the difference between [ and [[, and when do I use = or -eq?",
    "[ vs [[ in bash",
    "string comparison or number comparison in bash",
    "== vs -eq vs = difference"],
   r"""
a="report.txt" b="report.txt" n=5

[[ $a == "$b" ]] && echo "«Text gleich§strings equal»"
[[ $a == *.txt ]] && echo "«passt auf das Muster *.txt§matches the pattern *.txt»"
[[ $a =~ ^[a-z]+\.txt$ ]] && echo "«passt auf den regulären Ausdruck§matches the regex»"
[ "$a" = "$b" ] && echo "«Text gleich (POSIX)§strings equal (POSIX)»"
[ "$n" -eq 5 ] && echo "«Zahl gleich 5§number equals 5»"
(( n == 5 )) && echo "«Zahl gleich 5 (Arithmetik)§number equals 5 (arithmetic)»"
""",
   "`=` und `==` vergleichen Text, `-eq`, `-lt` und `-gt` vergleichen ganze Zahlen, und in `(( ))` schreibst du "
   "Zahlenvergleiche wie in C. `[[ ]]` ist eine Bash-Erweiterung, in der Variablen nicht zerlegt werden und Muster "
   "sowie `=~` funktionieren; `[` ist der POSIX-Befehl, in dem du jede Variable in Anführungszeichen setzen musst.",
   "`=` and `==` compare text, `-eq`, `-lt` and `-gt` compare integers, and inside `(( ))` you write number "
   "comparisons like in C. `[[ ]]` is a bash extension where variables are not split and patterns and `=~` work; `[` "
   "is the POSIX command, where you must quote every variable.")

_fix("fix_unquoted_spaces",
     ["Mein Skript geht kaputt, wenn der Dateiname Leerzeichen enthält. Warum?",
      "warum klappt mein skript nicht mit dateinamen mit leerzeichen",
      "Fehler 'binary operator expected' bei diesem Skript – was ist falsch?"],
     ["My script breaks when the file name contains spaces. Why?",
      "why doesn't my script work with file names that have spaces",
      "Error 'binary operator expected' with this script, what's wrong?"],
     r"""
#!/bin/bash
file=$1
if [ -f $file ]; then
    cp $file backup/
fi
""",
     "Ursache: `$file` steht ohne Anführungszeichen, deshalb zerlegt die Shell `mein bild.jpg` in zwei Wörter. Aus "
     "`[ -f $file ]` wird `[ -f mein bild.jpg ]`, und `cp` bekommt zwei Dateinamen statt einem.",
     "Cause: `$file` is unquoted, so the shell splits `my photo.jpg` into two words. `[ -f $file ]` becomes "
     "`[ -f my photo.jpg ]`, and `cp` receives two file names instead of one.",
     r"""
#!/bin/bash
file=$1
if [[ -f $file ]]; then
    mkdir -p backup
    cp -- "$file" backup/
fi
""",
     "Setze Variablen immer in doppelte Anführungszeichen, dann bleibt der Name ein einziges Argument. In `[[ ]]` ist "
     "das nicht nötig, und `--` schützt zusätzlich vor Namen, die mit `-` beginnen.",
     "Always put variables in double quotes so the name stays a single argument. Inside `[[ ]]` that isn't needed, and "
     "`--` also protects against names that start with `-`.")

_fix("fix_assignment_spaces",
     ["Warum bekomme ich 'command not found' bei einer einfachen Zuweisung?",
      "name: command not found bei variable",
      "Was ist an dieser Variablenzuweisung falsch?"],
     ["Why do I get 'command not found' for a simple assignment?",
      "name: command not found when setting a variable",
      "What's wrong with this variable assignment?"],
     r"""
#!/bin/bash
name = "«Welt§world»"
echo "«Hallo§Hello» $name"
""",
     "Ursache: Mit Leerzeichen um das `=` hält Bash `name` für einen Befehl und `=` sowie `\"Welt\"` für seine "
     "Argumente.",
     "Cause: with spaces around `=`, bash treats `name` as a command and `=` and `\"world\"` as its arguments.",
     r"""
#!/bin/bash
name="«Welt§world»"
echo "«Hallo§Hello» $name"
""",
     "Bei einer Zuweisung stehen Name, `=` und Wert ohne Leerzeichen direkt hintereinander. Enthält der Wert "
     "Leerzeichen, setzt du nur ihn in Anführungszeichen.",
     "In an assignment, name, `=` and value follow each other directly without spaces. If the value contains spaces, "
     "only the value goes in quotes.")

_fix("fix_bracket_spaces",
     ["Ich bekomme '[3: command not found'. Was ist falsch?",
      "fehler command not found bei if abfrage mit eckigen klammern",
      "Warum funktioniert mein if mit [ nicht?"],
     ["I get '[3: command not found'. What's wrong?",
      "command not found error in an if with square brackets",
      "Why doesn't my if with [ work?"],
     r"""
#!/bin/bash
count=3
if [$count -gt 2]; then
    echo "«mehr als zwei§more than two»"
fi
""",
     "Ursache: `[` ist ein eigener Befehl und braucht Leerzeichen davor und danach. Ohne sie wird `[$count` zu "
     "`[3`, und diesen Befehl gibt es nicht.",
     "Cause: `[` is a command of its own and needs spaces before and after it. Without them, `[$count` becomes `[3`, "
     "and there is no such command.",
     r"""
#!/bin/bash
count=3
if [ "$count" -gt 2 ]; then
    echo "«mehr als zwei§more than two»"
fi
""",
     "Zwischen `[`, jedem Argument und `]` muss ein Leerzeichen stehen. In Bash kannst du für Zahlen auch "
     "`(( count > 2 ))` schreiben.",
     "There has to be a space between `[`, each argument and `]`. In bash you can also write `(( count > 2 ))` for "
     "numbers.")

_fix("fix_gt_redirect",
     ["Warum ist meine Bedingung immer wahr und warum liegt plötzlich eine Datei namens 10 im Ordner?",
      "if [ $a > 10 ] ist immer wahr",
      "größer-vergleich in bash erzeugt eine datei"],
     ["Why is my condition always true, and why is there suddenly a file called 10 in the folder?",
      "if [ $a > 10 ] is always true",
      "greater-than comparison in bash creates a file"],
     r"""
#!/bin/bash
count=3
if [ $count > 10 ]; then
    echo "«größer als 10§greater than 10»"
fi
""",
     "Ursache: In `[ ]` ist `>` keine Vergleichsoperation, sondern eine Umleitung: Die Shell schreibt die (leere) "
     "Ausgabe in die Datei `10`, und übrig bleibt `[ 3 ]`, was immer wahr ist.",
     "Cause: inside `[ ]`, `>` is not a comparison but a redirection: the shell writes the (empty) output to a file "
     "named `10`, and what's left is `[ 3 ]`, which is always true.",
     r"""
#!/bin/bash
count=3
if (( count > 10 )); then
    echo "«größer als 10§greater than 10»"
fi
""",
     "In `(( ))` sind `>` und `<` echte Zahlenvergleiche; mit `[` schreibst du `[ \"$count\" -gt 10 ]`. Die "
     "versehentlich erzeugte Datei `10` kannst du löschen.",
     "Inside `(( ))`, `>` and `<` are real number comparisons; with `[` you write `[ \"$count\" -gt 10 ]`. You can "
     "delete the file `10` that was created by accident.")

_fix("fix_string_less_than",
     ["Warum meint Bash, 10 sei kleiner als 9?",
      "zahlenvergleich mit < in [[ ]] ist falsch",
      "Mein Vergleich zweier Zahlen liefert das falsche Ergebnis – warum?"],
     ["Why does bash think 10 is less than 9?",
      "number comparison with < in [[ ]] is wrong",
      "My comparison of two numbers gives the wrong result, why?"],
     r"""
#!/bin/bash
a=10
b=9
if [[ $a < $b ]]; then
    echo "$a «ist kleiner als§is less than» $b"
fi
""",
     "Ursache: In `[[ ]]` vergleicht `<` Texte alphabetisch, und als Text kommt `\"10\"` vor `\"9\"`, weil `1` vor `9` "
     "steht.",
     "Cause: inside `[[ ]]`, `<` compares strings alphabetically, and as text `\"10\"` comes before `\"9\"` because "
     "`1` sorts before `9`.",
     r"""
#!/bin/bash
a=10
b=9
if (( a < b )); then
    echo "$a «ist kleiner als§is less than» $b"
else
    echo "$a «ist nicht kleiner als§is not less than» $b"
fi
""",
     "Für Zahlen nimmst du `(( a < b ))` oder `[[ $a -lt $b ]]`. `<` und `>` in `[[ ]]` sind nur für "
     "Textvergleiche gedacht.",
     "For numbers use `(( a < b ))` or `[[ $a -lt $b ]]`. `<` and `>` inside `[[ ]]` are only meant for string "
     "comparisons.")

_fix("fix_and_in_brackets",
     ["Warum meldet Bash '[: missing ]' bei meiner Bedingung mit &&?",
      "zwei bedingungen in einem if verknüpfen geht nicht",
      "und-verknüpfung in [ ] funktioniert nicht"],
     ["Why does bash say '[: missing ]' for my condition with &&?",
      "combining two conditions in one if doesn't work",
      "logical and inside [ ] doesn't work"],
     r"""
#!/bin/bash
a=5
b=7
if [ $a -gt 0 && $b -gt 0 ]; then
    echo "«beide positiv§both positive»"
fi
""",
     "Ursache: `&&` beendet den Befehl `[` vorzeitig, sodass ihm die schließende `]` fehlt. `[` bricht deshalb mit "
     "der Meldung „missing ]“ ab, und weil er scheitert, läuft der Teil hinter `&&` gar nicht erst.",
     "Cause: `&&` ends the `[` command early, so it is missing its closing `]`. `[` therefore fails with the message "
     "\"missing ]\", and because it fails, the part after `&&` never runs.",
     r"""
#!/bin/bash
a=5
b=7
if [[ $a -gt 0 && $b -gt 0 ]]; then
    echo "«beide positiv§both positive»"
fi
""",
     "In `[[ ]]` darf `&&` innerhalb der Bedingung stehen. Mit dem POSIX-`[` schreibst du zwei Tests: "
     "`[ \"$a\" -gt 0 ] && [ \"$b\" -gt 0 ]`.",
     "Inside `[[ ]]`, `&&` is allowed within the condition. With the POSIX `[`, write two tests: "
     "`[ \"$a\" -gt 0 ] && [ \"$b\" -gt 0 ]`.")

_fix("fix_pipe_subshell",
     ["Warum ist mein Zähler nach der while-Schleife wieder 0?",
      "variable nach while read schleife mit pipe leer",
      "Warum verliert meine Schleife die Variable?"],
     ["Why is my counter back to 0 after the while loop?",
      "variable empty after a while read loop with a pipe",
      "Why does my loop lose the variable?"],
     r"""
#!/bin/bash
count=0
cat «namen.txt§names.txt» | while IFS= read -r line; do
    echo "«Hallo§Hello», $line"
    count=$((count + 1))
done
echo "«Anzahl:§Count:» $count"
""",
     "Ursache: Jeder Teil einer Pipe läuft in einer eigenen Unter-Shell. Die Schleife erhöht dort ihre eigene Kopie "
     "von `count`, die mit dem Ende der Pipe verschwindet.",
     "Cause: every part of a pipe runs in its own subshell. The loop increments its own copy of `count` there, which "
     "disappears when the pipe ends.",
     r"""
#!/bin/bash
count=0
while IFS= read -r line; do
    echo "«Hallo§Hello», $line"
    count=$((count + 1))
done < «namen.txt§names.txt»
echo "«Anzahl:§Count:» $count"
""",
     "Mit `< datei` hinter `done` läuft die Schleife in der aktuellen Shell, und `count` bleibt erhalten. Bei der "
     "Ausgabe eines Befehls hilft `done < <(befehl)` auf dieselbe Weise.",
     "With `< file` after `done`, the loop runs in the current shell and `count` is kept. For the output of a "
     "command, `done < <(command)` works the same way.")

_fix("fix_for_ls",
     ["Warum funktioniert for f in $(ls *.jpg) nicht mit Dateinamen mit Leerzeichen?",
      "schleife über ls ausgabe bricht bei leerzeichen",
      "Was ist an meiner Schleife über die Bilder falsch?"],
     ["Why doesn't for f in $(ls *.jpg) work with file names that contain spaces?",
      "loop over ls output breaks on spaces",
      "What's wrong with my loop over the images?"],
     r"""
#!/bin/bash
for f in $(ls *.jpg); do
    echo "«Kopiere§Copying» $f"
    cp "$f" «sicherung§backup»/
done
""",
     "Ursache: Die Ausgabe von `$(ls ...)` wird an Leerzeichen zerlegt, aus `mein bild.jpg` werden zwei Einträge. "
     "Außerdem existiert der Zielordner nicht, und ohne Treffer meldet `ls` einen Fehler.",
     "Cause: the output of `$(ls ...)` is split at spaces, so `my photo.jpg` becomes two entries. On top of that, the "
     "target folder doesn't exist, and with no matches `ls` prints an error.",
     r"""
#!/bin/bash
shopt -s nullglob
mkdir -p «sicherung§backup»

for f in *.jpg; do
    echo "«Kopiere§Copying» $f"
    cp -- "$f" «sicherung§backup»/
done
""",
     "Der Glob `*.jpg` liefert jeden Dateinamen als ein Wort, egal welche Zeichen er enthält, und `nullglob` lässt die "
     "Schleife ohne Treffer einfach aus. Parse die Ausgabe von `ls` nie in Skripten.",
     "The glob `*.jpg` returns each file name as one word, whatever characters it contains, and `nullglob` simply "
     "skips the loop when nothing matches. Never parse the output of `ls` in scripts.")

_fix("fix_cd_without_check",
     ["Ist dieses Aufräum-Skript sicher?",
      "skript soll den cache ordner leeren – kann da was schiefgehen?",
      "cd und rm -rf im skript, worauf muss ich achten?"],
     ["Is this cleanup script safe?",
      "script should empty the cache folder, can anything go wrong?",
      "cd and rm -rf in a script, what do I need to watch out for?"],
     r"""
#!/bin/bash
cd /var/www/«alte-seite§old-site»/cache
rm -rf *
""",
     "Achtung: Schlägt `cd` fehl, etwa weil der Ordner nicht existiert, läuft `rm -rf *` im aktuellen Ordner "
     "weiter und löscht dort alles.",
     "Warning: if `cd` fails, for example because the folder doesn't exist, `rm -rf *` still runs in the current "
     "folder and deletes everything there.",
     r"""
#!/bin/bash
cache_dir="/var/www/«alte-seite§old-site»/cache"

cd -- "$cache_dir" || { echo "«$cache_dir nicht gefunden, Abbruch§$cache_dir not found, aborting»" >&2; exit 1; }
rm -rf -- ./*
""",
     "`|| { ...; exit 1; }` beendet das Skript, bevor `rm` läuft, wenn `cd` scheitert; `./*` und `--` schützen vor "
     "Dateinamen, die mit `-` beginnen. Teste solche Skripte zuerst mit `ls` statt `rm`; versteckte Dateien erfasst "
     "`./*` übrigens nicht.",
     "`|| { ...; exit 1; }` ends the script before `rm` runs if `cd` fails; `./*` and `--` protect against file names "
     "starting with `-`. Test scripts like this with `ls` instead of `rm` first; note that `./*` doesn't match hidden "
     "files.")

_fix("fix_rm_empty_variable",
     ["Was passiert bei diesem Befehl, wenn BUILD_DIR nicht gesetzt ist?",
      "rm -rf mit variable – ist das gefährlich?",
      "Wie mache ich rm -rf \"$DIR/\"* sicher?"],
     ["What happens with this command if BUILD_DIR isn't set?",
      "rm -rf with a variable, is that dangerous?",
      "How do I make rm -rf \"$DIR/\"* safe?"],
     r"""
#!/bin/bash
rm -rf "$BUILD_DIR/"*
""",
     "Achtung, das ist gefährlich: Ist `BUILD_DIR` leer oder nicht gesetzt, wird daraus `rm -rf /*`, und der Befehl "
     "versucht, das ganze System zu löschen.",
     "Warning, this is dangerous: if `BUILD_DIR` is empty or unset, it turns into `rm -rf /*`, and the command tries "
     "to delete the entire system.",
     r"""
#!/bin/bash
rm -rf -- "${BUILD_DIR:?«BUILD_DIR ist nicht gesetzt§BUILD_DIR is not set»}"/*
""",
     "`${BUILD_DIR:?...}` bricht mit einer Fehlermeldung ab, bevor `rm` startet, wenn die Variable leer oder "
     "ungesetzt ist. `shellcheck` warnt vor genau diesem Muster (SC2115), und `set -u` hilft zusätzlich gegen "
     "Tippfehler im Variablennamen.",
     "`${BUILD_DIR:?...}` aborts with an error message before `rm` starts if the variable is empty or unset. "
     "`shellcheck` warns about exactly this pattern (SC2115), and `set -u` also helps against typos in the variable "
     "name.")

_fix("fix_heredoc_eof",
     ["Warum meldet Bash 'here-document delimited by end-of-file' und 'unexpected end of file'?",
      "heredoc in if block funktioniert nicht",
      "Was ist an meinem Here-Doc falsch?"],
     ["Why does bash report 'here-document delimited by end-of-file' and 'unexpected end of file'?",
      "heredoc inside an if block doesn't work",
      "What's wrong with my heredoc?"],
     r"""
#!/bin/bash
if [[ ! -f config.txt ]]; then
    cat > config.txt << EOF
    port=8080
    EOF
fi
""",
     "Ursache: Die Endmarke `EOF` muss allein am Anfang der Zeile stehen. Eingerückt mit Leerzeichen wird sie nicht "
     "erkannt, und Bash liest bis zum Dateiende weiter.",
     "Cause: the end marker `EOF` has to stand alone at the start of the line. Indented with spaces it isn't "
     "recognized, and bash keeps reading until the end of the file.",
     r"""
#!/bin/bash
if [[ ! -f config.txt ]]; then
    cat > config.txt << EOF
port=8080
EOF
fi
""",
     "Inhalt und Endmarke stehen jetzt ohne Einrückung, so landet auch `port=8080` ohne führende Leerzeichen in der "
     "Datei. Willst du einrücken, nimm `<<-` und Tabulatoren statt Leerzeichen.",
     "The content and the end marker are now unindented, so `port=8080` also ends up in the file without leading "
     "spaces. If you want indentation, use `<<-` with tabs instead of spaces.")

_fix("fix_missing_then",
     ["Bash meldet 'syntax error near unexpected token fi'. Warum?",
      "syntax error near unexpected token in meinem if",
      "Was fehlt in dieser if-Abfrage?"],
     ["Bash says 'syntax error near unexpected token fi'. Why?",
      "syntax error near unexpected token in my if",
      "What's missing in this if statement?"],
     r"""
#!/bin/bash
if [ -f config.txt ]
    echo "«Konfiguration gefunden§config found»"
fi
""",
     "Ursache: Nach der Bedingung fehlt `then`. Bash liest `echo ...` deshalb noch als Teil der Bedingung und stößt "
     "dann auf `fi`, das es an dieser Stelle nicht erwartet.",
     "Cause: `then` is missing after the condition. Bash therefore still reads `echo ...` as part of the condition "
     "and then hits `fi`, which it doesn't expect at that point.",
     r"""
#!/bin/bash
if [ -f config.txt ]; then
    echo "«Konfiguration gefunden§config found»"
fi
""",
     "`then` steht entweder in der nächsten Zeile oder nach einem `;` in derselben Zeile wie `if`. Mit `bash -n "
     "skript.sh` findest du solche Fehler, ohne das Skript auszuführen.",
     "`then` goes either on the next line or after a `;` on the same line as `if`. `bash -n script.sh` finds errors "
     "like this without running the script.")

_fix("fix_float_compare",
     ["Warum bekomme ich 'integer expression expected' beim Vergleich von Kommazahlen?",
      "bash vergleich mit dezimalzahl funktioniert nicht",
      "Wie vergleiche ich 23.5 mit 25 in Bash?"],
     ["Why do I get 'integer expression expected' when comparing decimal numbers?",
      "bash comparison with a decimal number doesn't work",
      "How do I compare 23.5 with 25 in bash?"],
     r"""
#!/bin/bash
temp=$(< temp.txt)
if [ "$temp" -gt 25 ]; then
    echo "«Zu warm:§Too warm:» $temp"
fi
""",
     "Ursache: `-gt` und `(( ))` können in Bash nur ganze Zahlen vergleichen, `23.5` ist für sie keine Zahl.",
     "Cause: `-gt` and `(( ))` in bash can only compare integers, and `23.5` isn't a number to them.",
     r"""
#!/bin/bash
temp=$(< temp.txt)
if awk -v t="$temp" 'BEGIN { exit !(t > 25) }'; then
    echo "«Zu warm:§Too warm:» $temp"
else
    echo "OK: $temp"
fi
""",
     "awk rechnet mit Kommazahlen und gibt über `exit !(t > 25)` den Status 0 („wahr“) zurück, wenn der Wert über 25 "
     "liegt. Alternativ geht `(( $(echo \"$temp > 25\" | bc) ))`, falls `bc` installiert ist.",
     "awk handles decimal numbers and returns status 0 (\"true\") via `exit !(t > 25)` when the value is above 25. "
     "Alternatively, `(( $(echo \"$temp > 25\" | bc) ))` works if `bc` is installed.")

_fix("fix_leading_zero",
     ["Warum meldet mein Skript im August 'value too great for base'?",
      "08: value too great for base (error token is \"08\")",
      "rechnen mit monat aus date klappt nicht bei 08 und 09"],
     ["Why does my script say 'value too great for base' in August?",
      "08: value too great for base (error token is \"08\")",
      "math with the month from date fails for 08 and 09"],
     r"""
#!/bin/bash
month=$(date +%m)
next=$((month + 1))
echo "«Nächster Monat:§Next month:» $next"
""",
     "Ursache: In `$(( ))` gilt eine Zahl mit führender Null als Oktalzahl, und `08` oder `09` gibt es im "
     "Oktalsystem nicht.",
     "Cause: inside `$(( ))`, a number with a leading zero counts as octal, and `08` or `09` don't exist in octal.",
     r"""
#!/bin/bash
month=$(date +%m)
next=$(( 10#$month % 12 + 1 ))
echo "«Nächster Monat:§Next month:» $next"
""",
     "`10#` zwingt Bash, den Wert als Dezimalzahl zu lesen, und `% 12 + 1` macht aus Dezember wieder Januar. Bei GNU "
     "`date` liefert `+%-m` den Monat auch direkt ohne führende Null.",
     "`10#` forces bash to read the value as a decimal number, and `% 12 + 1` turns December back into January. With "
     "GNU `date`, `+%-m` also gives the month without a leading zero.")

_fix("fix_single_quotes_variable",
     ["Warum wird meine Variable in echo und sed nicht ersetzt?",
      "variable in einfachen anführungszeichen wird nicht ausgewertet",
      "sed ersetzt mit $name statt mit dem wert"],
     ["Why isn't my variable expanded in echo and sed?",
      "variable in single quotes isn't evaluated",
      "sed replaces with $name instead of the value"],
     r"""
#!/bin/bash
name="«Anna§Alice»"
echo '«Hallo§Hello» $name'
sed -i 's/NAME/$name/' «brief.txt§letter.txt»
""",
     "Ursache: In einfachen Anführungszeichen ersetzt die Shell nichts, `$name` bleibt wörtlich stehen, auch im "
     "sed-Befehl.",
     "Cause: inside single quotes the shell expands nothing, so `$name` stays literal, in the sed command as well.",
     r"""
#!/bin/bash
name="«Anna§Alice»"
echo "«Hallo§Hello» $name"
sed -i.bak "s/NAME/$name/" «brief.txt§letter.txt»
""",
     "In doppelten Anführungszeichen setzt die Shell den Wert ein. Weil `sed -i` die Datei direkt ändert, legt "
     "`-i.bak` vorher eine Sicherung an; enthält der Wert `/` oder `&`, musst du ihn für sed maskieren.",
     "Inside double quotes the shell inserts the value. Because `sed -i` changes the file in place, `-i.bak` keeps a "
     "backup first; if the value contains `/` or `&`, you have to escape it for sed.")

_fix("fix_while_read_ssh",
     ["Warum verarbeitet meine Schleife mit ssh nur den ersten Server aus der Liste?",
      "while read schleife mit ssh hört nach einer zeile auf",
      "ssh in einer schleife über hosts.txt läuft nur einmal"],
     ["Why does my loop with ssh only handle the first server from the list?",
      "while read loop with ssh stops after one line",
      "ssh in a loop over hosts.txt only runs once"],
     r"""
#!/bin/bash
while read -r host; do
    ssh "$host" uptime
done < hosts.txt
""",
     "Ursache: `ssh` liest selbst von der Standardeingabe und verbraucht dabei die restlichen Zeilen von "
     "`hosts.txt`, sodass `read` danach nichts mehr findet.",
     "Cause: `ssh` reads from standard input itself and swallows the remaining lines of `hosts.txt`, so `read` finds "
     "nothing left afterwards.",
     r"""
#!/bin/bash
while IFS= read -r host; do
    [[ -z $host || $host == \#* ]] && continue
    ssh -n "$host" uptime
done < hosts.txt
""",
     "`ssh -n` liest stdin von `/dev/null` statt aus der Datei, ebenso hilft `ssh \"$host\" uptime < /dev/null`. Das "
     "gilt für jeden Befehl in so einer Schleife, der stdin liest, etwa `ffmpeg` oder `mysql`.",
     "`ssh -n` reads stdin from `/dev/null` instead of the file; `ssh \"$host\" uptime < /dev/null` works too. The "
     "same applies to any command in such a loop that reads stdin, such as `ffmpeg` or `mysql`.")

_fix("fix_find_unquoted_pattern",
     ["Warum meldet find 'paths must precede expression'?",
      "find -name *.txt funktioniert nur manchmal",
      "find findet nicht alle txt dateien"],
     ["Why does find say 'paths must precede expression'?",
      "find -name *.txt only works sometimes",
      "find doesn't find all txt files"],
     r"""
find . -name *.txt
""",
     "Ursache: Die Shell erweitert `*.txt` schon vor dem Aufruf, wenn im aktuellen Ordner passende Dateien liegen. "
     "find bekommt dann z. B. `-name a.txt b.txt` und versteht den zweiten Namen nicht.",
     "Cause: the shell expands `*.txt` before the call if matching files exist in the current folder. find then gets "
     "something like `-name a.txt b.txt` and doesn't understand the second name.",
     r"""
find . -name '*.txt'
""",
     "In Anführungszeichen kommt das Muster unverändert bei find an, das es dann in allen Unterordnern anwendet. "
     "Liegt nur eine passende Datei im Ordner, scheint der Fehler zu verschwinden, find sucht dann aber nur nach "
     "genau diesem Namen.",
     "In quotes, the pattern reaches find unchanged, and find applies it in every subfolder. With exactly one matching "
     "file in the folder the error seems to disappear, but find then searches only for that exact name.")

_fix("fix_crlf_error",
     ["Mein Skript meldet $'\\r': command not found – was bedeutet das?",
      "bad interpreter: /bin/bash^M: no such file or directory",
      "Skript von Windows kopiert, jetzt kommen seltsame Fehler mit \\r"],
     ["My script says $'\\r': command not found, what does that mean?",
      "error bad interpreter /bin/bash^M when running my script",
      "Copied a script from Windows, now I get strange errors with \\r"],
     "",
     "Ursache: Die Datei hat Windows-Zeilenenden (CRLF). Bash sieht am Ende jeder Zeile ein zusätzliches `\\r`, das "
     "zum Befehl oder Dateinamen gehört.",
     "Cause: the file has Windows line endings (CRLF). Bash sees an extra `\\r` at the end of every line, which "
     "becomes part of the command or file name.",
     r"""
file «skript.sh§script.sh»
sed -i 's/\r$//' «skript.sh§script.sh»
# «Vorbeugen in Git:§Prevent it in Git:» git config --global core.autocrlf input
""",
     "`file` meldet „with CRLF line terminators“, und `sed` entfernt das `\\r` am Zeilenende. Die Git-Einstellung "
     "sorgt dafür, dass Git beim Einchecken keine neuen CRLF-Enden übernimmt; in Editoren wie VS Code stellst du "
     "unten rechts auf „LF“ um.",
     "`file` reports \"with CRLF line terminators\", and `sed` removes the `\\r` at the end of each line. The Git "
     "setting makes Git stop committing new CRLF endings; in editors like VS Code, switch to \"LF\" in the bottom "
     "right corner.")

_fix("fix_ssh_key_permissions",
     ["SSH meldet 'Permissions 0644 for id_ed25519 are too open'. Was tun?",
      "unprotected private key file warnung bei ssh",
      "ssh ignoriert meinen schlüssel wegen rechten"],
     ["SSH says 'Permissions 0644 for id_ed25519 are too open'. What do I do?",
      "unprotected private key file warning with ssh",
      "ssh ignores my key because of permissions"],
     "",
     "Ursache: Dein privater Schlüssel ist für andere Benutzer lesbar, deshalb verweigert SSH aus Sicherheitsgründen, "
     "ihn zu benutzen.",
     "Cause: your private key is readable by other users, so SSH refuses to use it for security reasons.",
     r"""
chmod 700 ~/.ssh
chmod 600 ~/.ssh/id_ed25519
chmod 644 ~/.ssh/id_ed25519.pub
""",
     "Der Ordner `~/.ssh` gehört nur dir (`700`), der private Schlüssel ist nur für dich lesbar (`600`), der "
     "öffentliche darf lesbar sein. Auf dem Server gilt dasselbe für `~/.ssh` und `authorized_keys`.",
     "The `~/.ssh` folder belongs to you only (`700`), the private key is readable only by you (`600`), and the public "
     "key may be readable. The same applies to `~/.ssh` and `authorized_keys` on the server.")

_fix("fix_glob_no_match",
     ["Warum meldet mein Skript 'No such file or directory' für *.csv, wenn es keine CSV-Dateien gibt?",
      "schleife über *.csv ohne treffer gibt fehler",
      "glob ohne treffer bleibt als stern stehen"],
     ["Why does my script report 'No such file or directory' for *.csv when there are no CSV files?",
      "loop over *.csv with no matches gives an error",
      "glob with no matches stays as a literal asterisk"],
     r"""
#!/bin/bash
for f in *.csv; do
    wc -l "$f"
done
""",
     "Ursache: Passt kein Dateiname auf `*.csv`, lässt Bash das Muster unverändert stehen, und die Schleife läuft "
     "einmal mit dem Text `*.csv`.",
     "Cause: if no file name matches `*.csv`, bash leaves the pattern as it is, and the loop runs once with the text "
     "`*.csv`.",
     r"""
#!/bin/bash
shopt -s nullglob
files=(*.csv)

if (( ${#files[@]} == 0 )); then
    echo "«Keine CSV-Dateien gefunden.§No CSV files found.»"
    exit 0
fi
for f in "${files[@]}"; do
    wc -l -- "$f"
done
""",
     "`nullglob` macht aus einem Muster ohne Treffer eine leere Liste, sodass das Array `files` dann 0 Elemente hat. "
     "So kannst du den Fall gezielt behandeln, statt eine Fehlermeldung zu bekommen.",
     "`nullglob` turns a pattern with no matches into an empty list, so the `files` array then has 0 elements. That "
     "way you can handle the case explicitly instead of getting an error.")

_fix("fix_string_concat_math",
     ["Warum gibt mein Skript 0+3+4+5 aus statt der Summe?",
      "bash addiert nicht, sondern hängt zeichen an",
      "variable=$variable+1 rechnet nicht"],
     ["Why does my script print 0+3+4+5 instead of the sum?",
      "bash doesn't add, it just appends characters",
      "variable=$variable+1 doesn't do math"],
     r"""
#!/bin/bash
total=0
for n in 3 4 5; do
    total=$total+$n
done
echo "«Summe:§Sum:» $total"
""",
     "Ursache: Bash-Variablen sind Text. Ohne arithmetischen Kontext klebt `$total+$n` nur Zeichen aneinander.",
     "Cause: bash variables are text. Without an arithmetic context, `$total+$n` just glues characters together.",
     r"""
#!/bin/bash
total=0
for n in 3 4 5; do
    total=$((total + n))
done
echo "«Summe:§Sum:» $total"
""",
     "`$(( ))` rechnet mit ganzen Zahlen, Variablen darin brauchen kein `$`. Kurzformen wie `(( total += n ))` gehen "
     "auch, aber mit `set -e` ist die Zuweisung sicherer.",
     "`$(( ))` does integer math, and variables inside it don't need a `$`. Short forms like `(( total += n ))` work "
     "too, but with `set -e` the assignment is safer.")


# ============================================================================ POSIX sh, Bash und zsh
_kat("posix_zsh")

_s("posix_replacements",
   ["Welche Bash-Features gibt es in POSIX sh nicht und was nehme ich stattdessen?",
    "bashisms durch posix ersetzen",
    "skript für /bin/sh schreiben – was muss ich beachten?",
    "posix shell statt bash, unterschiede"],
   ["Which bash features don't exist in POSIX sh, and what do I use instead?",
    "replace bashisms with posix",
    "writing a script for /bin/sh, what do I need to know?",
    "posix shell instead of bash, differences"],
   r"""
#!/bin/sh
name="backup.tar.gz"

# «Bash: [[ $name == *.tar.gz ]]  ->  POSIX: case§bash: [[ $name == *.tar.gz ]]  ->  POSIX: case»
case $name in
    *.tar.gz) echo "«Archiv§archive»" ;;
esac

# «Bash: [[ $a == $b ]]  ->  POSIX: [ "$a" = "$b" ]§bash: [[ $a == $b ]]  ->  POSIX: [ "$a" = "$b" ]»
if [ "$name" = "backup.tar.gz" ]; then echo "«gleich§equal»"; fi

# «Bash: echo -e  ->  POSIX: printf§bash: echo -e  ->  POSIX: printf»
printf '%s\t%s\n' "a" "b"

# «Bash: ((i++))  ->  POSIX: i=$((i + 1))§bash: ((i++))  ->  POSIX: i=$((i + 1))»
i=0
i=$((i + 1))
echo "$i"

# «Bash: Arrays  ->  POSIX: nur die Argumentliste mit set --§bash: arrays  ->  POSIX: only the argument list via set --»
set -- "a b" "c"
echo "$#"
""",
   "POSIX sh kennt kein `[[ ]]`, keine Arrays, kein `==` in `[ ]`, kein `source` (dafür `.`) und kein "
   "`${var//a/b}`; `$(( ))`, `case`, `${var#...}` und `${var%...}` funktionieren dagegen überall. Prüfen kannst du ein "
   "Skript mit `dash -n` oder `shellcheck -s sh`.",
   "POSIX sh has no `[[ ]]`, no arrays, no `==` inside `[ ]`, no `source` (use `.` instead) and no `${var//a/b}`; "
   "`$(( ))`, `case`, `${var#...}` and `${var%...}`, on the other hand, work everywhere. You can check a script with "
   "`dash -n` or `shellcheck -s sh`.",
   tag="sh")

_fix("bash_vs_sh",
     ["Warum läuft mein Skript mit bash, aber mit sh kommt 'Syntax error: \"(\" unexpected'?",
      "skript funktioniert mit bash aber nicht mit sh",
      "sh skript.sh gibt fehler bei arrays und [["],
     ["Why does my script work with bash but sh says 'Syntax error: \"(\" unexpected'?",
      "script works with bash but not with sh",
      "sh script.sh errors on arrays and [["],
     "",
     "Ursache: `sh skript.sh` ignoriert die Shebang-Zeile, und unter Debian und Ubuntu ist `/bin/sh` die schlanke "
     "Shell `dash`, die Bash-Erweiterungen wie Arrays oder `[[ ]]` nicht kennt.",
     "Cause: `sh script.sh` ignores the shebang line, and on Debian and Ubuntu `/bin/sh` is the lightweight `dash` "
     "shell, which doesn't know bash extensions like arrays or `[[ ]]`.",
     r"""
# «erste Zeile prüfen, sie sollte #!/bin/bash sein§check the first line, it should be #!/bin/bash»
head -n 1 «skript.sh§script.sh»
# «Debian/Ubuntu: /bin/sh ist ein Link auf dash§Debian/Ubuntu: /bin/sh is a link to dash»
ls -l /bin/sh
bash «skript.sh§script.sh»
# «Oder ausführbar machen und direkt starten:§Or make it executable and run it directly:» chmod +x «skript.sh§script.sh» && ./«skript.sh§script.sh»
""",
     "Starte das Skript mit `bash skript.sh` oder, ausführbar gemacht, mit `./skript.sh`; dann gilt die Shebang-Zeile "
     "`#!/bin/bash`. Soll es wirklich mit `sh` laufen, ersetze die Bash-Teile durch POSIX-Konstrukte und prüfe mit "
     "`shellcheck -s sh`.",
     "Start the script with `bash script.sh` or, once it is executable, with `./script.sh`, so the `#!/bin/bash` shebang "
     "applies. If it really has to run with `sh`, replace the bash parts with POSIX constructs and check with "
     "`shellcheck -s sh`.")

_s("posix_portable_script",
   ["Schreib ein POSIX-kompatibles Skript mit Optionen, das Dateien mit einer Endung zählt.",
    "portables sh skript mit getopts",
    "skript das auch mit dash und busybox läuft",
    "posix shell skript mit usage funktion"],
   ["Write a POSIX-compatible script with options that counts files with a given extension.",
    "portable sh script with getopts",
    "script that also runs with dash and busybox",
    "posix shell script with a usage function"],
   r"""
#!/bin/sh
set -eu

usage() {
    echo "«Benutzung§Usage»: $0 [-v] [-e «ENDUNG§EXT»] «ORDNER§DIR»" >&2
    exit "${1:-2}"
}

verbose=0
ext="txt"
while getopts "ve:h" opt; do
    case $opt in
        v) verbose=1 ;;
        e) ext=$OPTARG ;;
        h) usage 0 ;;
        *) usage ;;
    esac
done
shift $((OPTIND - 1))
[ $# -eq 1 ] || usage
dir=$1

count=0
for f in "$dir"/*."$ext"; do
    [ -e "$f" ] || continue
    count=$((count + 1))
    if [ "$verbose" -eq 1 ]; then
        echo "$f"
    fi
done
echo "$count «Dateien mit .$ext§files with .$ext»"
""",
   "`getopts`, `case`, `$(( ))` und `[ ]` gehören zu POSIX und laufen in dash, busybox sh und Bash. Weil es in "
   "POSIX kein `nullglob` gibt, prüft `[ -e \"$f\" ] || continue`, ob das Muster überhaupt eine Datei gefunden hat.",
   "`getopts`, `case`, `$(( ))` and `[ ]` are part of POSIX and run in dash, busybox sh and bash. Since POSIX has no "
   "`nullglob`, `[ -e \"$f\" ] || continue` checks whether the pattern matched a file at all.",
   tag="sh")

_s("posix_string_tests",
   ["Wie prüfe ich in POSIX sh, ob ein String mit etwas beginnt oder einen Text enthält?",
    "string enthält text in sh ohne [[",
    "präfix und suffix entfernen in posix sh",
    "string vergleiche in dash"],
   ["How do I check in POSIX sh whether a string starts with something or contains some text?",
    "string contains text in sh without [[",
    "remove a prefix and suffix in posix sh",
    "string checks in dash"],
   r"""
#!/bin/sh
url="https://example.com/«seite§page»"

case $url in
    https://*) echo "«verschlüsselt§encrypted»" ;;
    http://*)  echo "«unverschlüsselt§not encrypted»" ;;
esac

case $url in
    *example*) echo "«enthält example§contains example»" ;;
esac

host=${url#*://}       # «Präfix bis :// entfernen§strip the prefix up to ://»
host=${host%%/*}       # «alles ab dem ersten / entfernen§strip everything from the first /»
echo "$host"
""",
   "`case` mit Mustern ist der POSIX-Weg für „beginnt mit“ oder „enthält“, weil `[[ ]]` fehlt. `${var#muster}` und "
   "`${var%%muster}` sind ebenfalls POSIX, `${var//a/b}` und `${var:1:3}` dagegen nur Bash.",
   "`case` with patterns is the POSIX way to test \"starts with\" or \"contains\", since `[[ ]]` is missing. "
   "`${var#pattern}` and `${var%%pattern}` are POSIX too, whereas `${var//a/b}` and `${var:1:3}` are bash only.",
   tag="sh")

_s("posix_argument_list",
   ["Wie ersetze ich Arrays in einem POSIX-sh-Skript?",
    "arrays in sh gibt es nicht – was tun?",
    "set -- als liste in posix shell",
    "liste von werten in dash speichern"],
   ["How do I replace arrays in a POSIX sh script?",
    "sh has no arrays, what can I do?",
    "set -- as a list in posix shell",
    "store a list of values in dash"],
   r"""
#!/bin/sh
set -- "«eins zwei§one two»" "«drei§three»"
set -- "$@" "«vier§four»"          # «Element anhängen§append an element»

echo "«Anzahl:§Count:» $#"
for item in "$@"; do
    printf '[%s]\n' "$item"
done
""",
   "`set --` ersetzt die Positionsparameter `$1`, `$2` usw. durch die angegebenen Werte; `\"$@\"` liefert sie mit "
   "Leerzeichen intakt zurück und `$#` die Anzahl. Weil es nur diese eine Liste gibt, sicherst du vorher die "
   "Skript-Argumente, falls du sie noch brauchst.",
   "`set --` replaces the positional parameters `$1`, `$2` and so on with the given values; `\"$@\"` returns them with "
   "spaces intact and `$#` gives the count. Since there is only this one list, save the script's own arguments first "
   "if you still need them.",
   tag="sh")

_c("zsh_differences",
   ["Mein Bash-Skript verhält sich in zsh anders – was sind die wichtigsten Unterschiede?",
    "unterschied bash und zsh für skripte",
    "warum ist ${arr[1]} in zsh das erste element",
    "warum zerlegt zsh meine variable nicht an leerzeichen"],
   ["My bash script behaves differently in zsh, what are the main differences?",
    "difference between bash and zsh for scripts",
    "why is ${arr[1]} the first element in zsh",
    "why doesn't zsh split my variable at spaces"],
   r"""
arr=(a b c)
echo "${arr[1]}"        # «bash: b, zsh: a (zsh zählt ab 1)§bash: b, zsh: a (zsh counts from 1)»

words="«eins zwei§one two»"
for w in $words; do     # «bash: zwei Durchläufe, zsh: einer (keine Wortaufspaltung)§bash: two iterations, zsh: one (no word splitting)»
    echo "$w"
done
""",
   "zsh zählt Arrays ab 1, zerlegt Variablen ohne Anführungszeichen nicht an Leerzeichen und bricht bei einem Glob "
   "ohne Treffer mit „no matches found“ ab. Gib Skripten deshalb immer `#!/bin/bash` als erste Zeile und starte sie "
   "mit `./skript.sh`, dann ist egal, welche Shell du interaktiv benutzt.",
   "zsh counts arrays from 1, doesn't split unquoted variables at spaces, and aborts with \"no matches found\" when a "
   "glob matches nothing. So always give scripts `#!/bin/bash` as the first line and run them with `./script.sh`; "
   "then it doesn't matter which shell you use interactively.")

_c("zshrc_config",
   ["Wo trage ich bei zsh Aliase und PATH ein, wenn es keine .bashrc gibt?",
    "zsh alias und path dauerhaft einrichten",
    "aliase und path in der zshrc speichern"],
   ["Where do I put aliases and PATH in zsh, since there's no .bashrc?",
    "add aliases and PATH entries to zsh permanently",
    "save aliases and PATH in .zshrc"],
   r"""
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
echo "alias ll='ls -lah'" >> ~/.zshrc
source ~/.zshrc
""",
   "zsh liest bei jeder interaktiven Shell `~/.zshrc`, das ist das Gegenstück zur `.bashrc`; `~/.zprofile` gilt nur "
   "für Login-Shells. Seit macOS Catalina ist zsh dort die Standard-Shell, deshalb landen Einstellungen auf dem Mac "
   "meist in `~/.zshrc`.",
   "zsh reads `~/.zshrc` for every interactive shell; it is the counterpart of `.bashrc`, while `~/.zprofile` only "
   "applies to login shells. Since macOS Catalina, zsh is the default shell there, so on a Mac these settings usually "
   "go in `~/.zshrc`.")

_c("zsh_alias",
   ["zsh alias dauerhaft speichern",
    "alias in der zsh speichern",
    "Wie lege ich auf dem Mac dauerhaft einen Alias an?"],
   ["save a zsh alias permanently",
    "make an alias stick in zsh",
    "permanent alias in the mac terminal"],
   r"""
echo "alias ll='ls -lah'" >> ~/.zshrc
source ~/.zshrc
""",
   "Die erste Zeile hängt den Alias an `~/.zshrc` an, die zsh bei jeder neuen Shell liest; `source` übernimmt ihn "
   "sofort in die laufende. `alias` ohne Argument zeigt alle Aliase.",
   "The first line appends the alias to `~/.zshrc`, which zsh reads for every new shell; `source` applies it to the "
   "current one right away. `alias` without arguments lists all aliases.")

_c("zsh_path",
   ["macOS terminal path dauerhaft erweitern zsh",
    "path in zsh dauerhaft hinzufügen",
    "eigenen ordner dauerhaft in zsh zum path hinzufügen"],
   ["extend PATH permanently in the macOS terminal with zsh",
    "add a folder to PATH permanently in zsh",
    "zsh PATH entry that survives restarts"],
   r"""
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
""",
   "Die Zeile in `~/.zshrc` stellt `~/.local/bin` an den Anfang des PATH, bei jeder neuen zsh. Die einfachen "
   "Anführungszeichen sorgen dafür, dass `$PATH` erst beim Lesen der Datei ersetzt wird.",
   "The line in `~/.zshrc` puts `~/.local/bin` at the front of PATH in every new zsh. The single quotes make sure "
   "`$PATH` is only expanded when the file is read.")

_c("zsh_files",
   [".zshrc oder .zprofile?",
    "unterschied zwischen zshrc und zprofile",
    "welche datei liest zsh beim start"],
   [".zshrc or .zprofile?",
    "difference between zshrc and zprofile",
    "which file does zsh read on startup"],
   "find ~ -maxdepth 1 -name '.z*'",
   "`~/.zshrc` wird von jeder interaktiven zsh gelesen (Aliase, Prompt, PATH), `~/.zprofile` nur von Login-Shells, "
   "etwa beim Anmelden. Der Befehl zeigt, welche zsh-Dateien du schon hast.",
   "`~/.zshrc` is read by every interactive zsh (aliases, prompt, PATH), `~/.zprofile` only by login shells, for "
   "example when you log in. The command shows which zsh files you already have.")

# ============================================================================ Nützliche Einzeiler
_kat("einzeiler")

_c("count_by_extension",
   ["Wie zähle ich, wie viele Dateien es von jeder Endung in einem Ordnerbaum gibt?",
    "dateien nach endung zählen",
    "welche dateitypen gibt es im projekt und wie viele",
    "statistik der dateiendungen"],
   ["How do I count how many files of each extension there are in a directory tree?",
    "count files by extension",
    "which file types are in the project and how many",
    "file extension statistics"],
   r"""
find . -type f -name '*.*' | sed 's/.*\.//' | sort | uniq -c | sort -rn
""",
   "`-name '*.*'` nimmt nur Dateien mit Punkt im Namen, und `sed 's/.*\\.//'` lässt alles nach dem letzten Punkt "
   "übrig. `sort | uniq -c` zählt gleiche Endungen, `sort -rn` stellt die häufigste nach oben; für Groß- und "
   "Kleinschreibung hängst du `| tr '[:upper:]' '[:lower:]'` vor das erste `sort`.",
   "`-name '*.*'` takes only files with a dot in the name, and `sed 's/.*\\.//'` keeps everything after the last dot. "
   "`sort | uniq -c` counts identical extensions and `sort -rn` puts the most common first; to ignore case, add "
   "`| tr '[:upper:]' '[:lower:]'` before the first `sort`.")

_c("duplicate_files",
   ["Wie finde ich doppelte Dateien anhand ihrer Prüfsumme?",
    "duplikate finden mit sha256sum",
    "gleiche dateien mit unterschiedlichem namen finden",
    "doppelte fotos finden linux"],
   ["How do I find duplicate files by their checksum?",
    "find duplicates with sha256sum",
    "find identical files with different names",
    "find duplicate photos on linux"],
   r"""
find . -type f -print0 | xargs -0 -r sha256sum | sort | uniq -w64 --all-repeated=separate
""",
   "`sha256sum` berechnet für jede Datei eine Prüfsumme aus 64 Zeichen, gleicher Inhalt ergibt dieselbe Summe. "
   "`uniq -w64` vergleicht nur diese ersten 64 Zeichen und gibt mit `--all-repeated=separate` alle Gruppen doppelter "
   "Dateien durch Leerzeilen getrennt aus; prüfe die Liste, bevor du etwas löschst.",
   "`sha256sum` computes a 64-character checksum for each file, and identical content gives the same sum. `uniq -w64` "
   "compares only those first 64 characters, and `--all-repeated=separate` prints every group of duplicate files, "
   "separated by blank lines; check the list before you delete anything.")

_c("bulk_rename_numbered",
   ["Wie benenne ich alle .jpg-Dateien in urlaub_001.jpg, urlaub_002.jpg usw. um?",
    "dateien durchnummerieren bash",
    "massenumbenennung mit fortlaufender nummer",
    "fotos umbenennen mit zähler und führenden nullen"],
   ["How do I rename all .jpg files to holiday_001.jpg, holiday_002.jpg and so on?",
    "number files sequentially in bash",
    "bulk rename with a running number",
    "rename photos with a counter and leading zeros"],
   r"""
n=1
shopt -s nullglob
for f in *.jpg; do
    new=$(printf '«urlaub§holiday»_%03d.jpg' "$n")
    echo mv -n -- "$f" "$new"
    n=$((n + 1))
done
""",
   "So läuft zuerst ein Testlauf: `echo` zeigt nur an, welche `mv`-Befehle ausgeführt würden. Sieht alles richtig "
   "aus, entfernst du das `echo`; `%03d` erzeugt führende Nullen, und `mv -n` überschreibt keine vorhandene Datei.",
   "This is a dry run first: `echo` only shows which `mv` commands would run. If everything looks right, remove the "
   "`echo`; `%03d` produces leading zeros, and `mv -n` never overwrites an existing file.")

_c("images_convert",
   ["Wie wandle ich alle PNG-Bilder in einem Ordner in kleinere JPGs um?",
    "bilder per terminal umwandeln und verkleinern",
    "imagemagick png zu jpg alle dateien",
    "png bilder stapelweise auf 50 prozent verkleinern"],
   ["How do I convert all PNG images in a folder into smaller JPGs?",
    "convert and shrink images from the terminal",
    "imagemagick png to jpg for all files",
    "batch resize png images to 50 percent"],
   r"""
shopt -s nullglob
for f in *.png; do
    convert "$f" -resize 50% -quality 85 "${f%.png}.jpg"
done
""",
   "`convert` gehört zu ImageMagick (`sudo apt install imagemagick`), in Version 7 heißt der Befehl `magick`. "
   "`-resize 50%` halbiert die Größe, `-quality 85` setzt die JPG-Qualität, und `${f%.png}.jpg` tauscht die Endung; "
   "die Originale bleiben erhalten.",
   "`convert` is part of ImageMagick (`sudo apt install imagemagick`); in version 7 the command is called `magick`. "
   "`-resize 50%` halves the size, `-quality 85` sets the JPG quality and `${f%.png}.jpg` swaps the extension; the "
   "originals are kept.")

_c("recent_files",
   ["Welche Dateien wurden in der letzten Stunde geändert, mit Uhrzeit?",
    "zuletzt geänderte dateien mit zeit anzeigen",
    "find -mmin beispiel",
    "was hat sich in den letzten 60 minuten geändert"],
   ["Which files were changed in the last hour, with their time?",
    "show recently modified files with the time",
    "find -mmin example",
    "what changed in the last 60 minutes"],
   r"""
find . -type f -mmin -60 -printf '%TY-%Tm-%Td %TH:%TM  %p\n' | sort -r
""",
   "`-mmin -60` findet Dateien, die vor weniger als 60 Minuten geändert wurden; `-printf` gibt Datum, Uhrzeit und "
   "Pfad aus. Weil das Datum vorne steht, sortiert `sort -r` die neuesten nach oben.",
   "`-mmin -60` finds files modified less than 60 minutes ago, and `-printf` prints date, time and path. Because the "
   "date comes first, `sort -r` puts the newest at the top.")

_c("random_password",
   ["Wie erzeuge ich im Terminal ein zufälliges Passwort?",
    "zufallspasswort bash",
    "zufälligen string mit 20 zeichen erzeugen",
    "sicheres passwort generieren linux"],
   ["How do I generate a random password in the terminal?",
    "random password in bash",
    "generate a random 20-character string",
    "create a secure password on linux"],
   r"""
LC_ALL=C tr -dc 'A-Za-z0-9' < /dev/urandom | head -c 20; echo
# «Alternative mit openssl:§Alternative with openssl:» openssl rand -base64 24
""",
   "`tr -dc` behält aus den Zufallsbytes nur Buchstaben und Ziffern, `head -c 20` nimmt 20 davon; `LC_ALL=C` sorgt "
   "dafür, dass `tr` mit beliebigen Bytes umgehen kann. `openssl rand -base64 24` liefert 24 Zufallsbytes als 32 "
   "Zeichen langen Text.",
   "`tr -dc` keeps only letters and digits from the random bytes, and `head -c 20` takes 20 of them; `LC_ALL=C` makes "
   "sure `tr` can handle arbitrary bytes. `openssl rand -base64 24` returns 24 random bytes as 32 characters of text.")

_c("files_per_directory",
   ["Wie finde ich die Ordner mit den meisten Dateien?",
    "anzahl dateien pro ordner",
    "welcher ordner hat die meisten dateien",
    "dateien je verzeichnis zählen"],
   ["How do I find the folders with the most files?",
    "number of files per folder",
    "which folder has the most files",
    "count files per directory"],
   r"""
find . -type f -printf '%h\n' | sort | uniq -c | sort -rn | head -n 10
""",
   "`%h` gibt für jede Datei den Ordner aus, in dem sie liegt; `uniq -c` zählt dann, wie oft jeder Ordner vorkommt. "
   "Gezählt werden nur Dateien direkt im jeweiligen Ordner, nicht die in seinen Unterordnern.",
   "`%h` prints the folder each file is in, and `uniq -c` then counts how often each folder appears. Only files "
   "directly inside each folder are counted, not those in its subfolders.")

_c("compare_directories",
   ["Wie vergleiche ich zwei Ordner und sehe, welche Dateien unterschiedlich sind?",
    "zwei verzeichnisse vergleichen",
    "diff -rq erklärt",
    "unterschiede zwischen backup und original finden"],
   ["How do I compare two folders and see which files differ?",
    "compare two directories",
    "diff -rq explained",
    "find differences between a backup and the original"],
   r"""
diff -rq «ordner1§dir1» «ordner2§dir2»
""",
   "`-r` vergleicht rekursiv alle Unterordner, `-q` meldet nur, welche Dateien sich unterscheiden oder nur auf einer "
   "Seite existieren, statt jede geänderte Zeile zu zeigen. Ohne Ausgabe und mit Exit-Code 0 sind beide Ordner gleich.",
   "`-r` compares all subfolders recursively, and `-q` only reports which files differ or exist on one side only, "
   "instead of showing every changed line. No output and exit code 0 mean both folders are identical.")

_c("history_top_commands",
   ["Welche Befehle benutze ich am häufigsten?",
    "meine meistgenutzten befehle aus der bash history",
    "history statistik",
    "top 10 befehle aus .bash_history"],
   ["Which commands do I use most often?",
    "my most used commands from bash history",
    "history statistics",
    "top 10 commands from .bash_history"],
   r"""
awk '{ print $1 }' ~/.bash_history | sort | uniq -c | sort -rn | head -n 10
""",
   "awk nimmt aus jeder Zeile der History nur das erste Wort, also den Befehl ohne Argumente. Die aktuelle Sitzung "
   "schreibt Bash erst beim Beenden in die Datei, mit `history -a` sofort.",
   "awk takes only the first word of each history line, i.e. the command without its arguments. Bash only writes "
   "the current session to the file when it exits, or right away with `history -a`.")

_c("follow_errors_live",
   ["Wie verfolge ich ein Log live und speichere nur die Fehlerzeilen?",
    "tail -f mit grep und in datei speichern",
    "fehlerzeilen beim live mitlesen mitschreiben"],
   ["How do I follow a log live and save only the error lines?",
    "tail -f with grep, saving to a file",
    "record error lines to a file while tailing"],
   r"""
tail -F app.log | grep --line-buffered "ERROR" | tee -a errors.log
""",
   "`tail -F` folgt der Datei auch dann weiter, wenn sie rotiert und neu angelegt wird. Ohne `--line-buffered` "
   "sammelt grep seine Ausgabe in größeren Blöcken, sodass Treffer verzögert bei `tee` ankommen; beenden kannst du "
   "das Ganze mit Strg+C.",
   "`tail -F` keeps following the file even when it is rotated and recreated. Without `--line-buffered`, grep "
   "collects its output in larger blocks so matches reach `tee` with a delay; stop the whole thing with Ctrl+C.")


_c("filter_errors_live",
   ["fehler live aus log filtern",
    "grep --line-buffered erklärt",
    "Wie sehe ich beim Mitlesen nur die Fehlerzeilen?"],
   ["filter errors from a log in real time",
    "grep --line-buffered explained",
    "how do i watch only the error lines of a growing log"],
   r"""
tail -F app.log | grep --line-buffered "ERROR"
""",
   "`tail -F` folgt der Datei auch dann weiter, wenn sie rotiert und neu angelegt wird, und `grep` lässt nur Zeilen mit "
   "`ERROR` durch. `--line-buffered` gibt jeden Treffer sofort weiter, das ist wichtig, sobald danach noch eine Pipe "
   "folgt; beenden kannst du mit Strg+C.",
   "`tail -F` keeps following the file even when it is rotated and recreated, and `grep` lets only lines containing "
   "`ERROR` through. `--line-buffered` passes every match on immediately, which matters as soon as another pipe follows; "
   "stop with Ctrl+C.")

_c("log_size_by_ext",
   ["Wie viel Platz belegen alle .log-Dateien zusammen?",
    "gesamtgröße aller dateien mit einer endung",
    "summe der dateigrößen mit find und awk",
    "wie groß sind alle logs zusammen"],
   ["How much space do all .log files take up together?",
    "total size of all files with one extension",
    "sum of file sizes with find and awk",
    "how big are all logs together"],
   r"""
find . -type f -name '*.log' -printf '%s\n' | awk '{ s += $1 } END { printf "%.1f MiB\n", s / 1048576 }'
""",
   "`-printf '%s\\n'` gibt die Größe jeder Datei in Bytes aus, awk addiert alles und rechnet in MiB um (1024 × 1024 "
   "Bytes). Anders als `du` zählt das die tatsächliche Dateigröße, nicht den belegten Platz auf der Platte.",
   "`-printf '%s\\n'` prints the size of each file in bytes, and awk adds them up and converts to MiB (1024 × 1024 "
   "bytes). Unlike `du`, this counts the actual file size, not the space used on disk.")

_c("extract_urls",
   ["Wie hole ich alle Links (URLs) aus einer HTML- oder Textdatei?",
    "urls aus datei extrahieren grep",
    "alle https links aus einer webseite auflisten",
    "links aus html mit bash"],
   ["How do I extract all links (URLs) from an HTML or text file?",
    "extract urls from a file with grep",
    "list all https links from a web page",
    "links from html with bash"],
   r"""
grep -oE 'https?://[^[:space:]"<>]+' «seite.html§page.html» | sort -u
""",
   "Das Muster beginnt bei `http://` oder `https://` und nimmt alles bis zum nächsten Leerzeichen, Anführungszeichen "
   "oder spitzen Klammern; `sort -u` entfernt doppelte Links. Für sauberes HTML-Parsing eignet sich ein echter Parser "
   "besser, für einen schnellen Überblick reicht das.",
   "The pattern starts at `http://` or `https://` and takes everything up to the next space, quote or angle bracket; "
   "`sort -u` removes duplicate links. For proper HTML parsing a real parser is better, but for a quick overview this "
   "is enough.")

_c("count_code_lines",
   ["Wie zähle ich die Codezeilen aller Python-Dateien in einem Projekt?",
    "zeilen code zählen ohne venv",
    "lines of code bash",
    "wie viele zeilen hat mein projekt"],
   ["How do I count the lines of code of all Python files in a project?",
    "count lines of code without the venv",
    "lines of code in bash",
    "how many lines does my project have"],
   r"""
find . -name '*.py' -not -path './.venv/*' -not -path './.git/*' -print0 | xargs -0 -r cat | wc -l
""",
   "`-not -path` lässt die virtuelle Umgebung und das Git-Verzeichnis weg, `xargs -0 cat` hängt alle Dateien "
   "aneinander, und `wc -l` zählt die Zeilen. Leer- und Kommentarzeilen werden mitgezählt; genauer geht es mit "
   "Werkzeugen wie `cloc`.",
   "`-not -path` leaves out the virtual environment and the Git directory, `xargs -0 cat` concatenates all files and "
   "`wc -l` counts the lines. Blank and comment lines are included; tools like `cloc` are more precise.")

_c("serve_directory",
   ["Wie gebe ich einen Ordner schnell über HTTP im lokalen Netz frei?",
    "ordner im heimnetz per http teilen",
    "dateien für andere geräte im wlan bereitstellen"],
   ["How do I quickly share a folder over HTTP on the local network?",
    "share a directory with other devices on my wifi",
    "serve files to other computers in the lan"],
   r"""
python3 -m http.server 8000 --directory «freigabe§share»
# «Nur auf diesem Rechner erreichbar:§Reachable from this machine only:» python3 -m http.server 8000 --bind 127.0.0.1 --directory «freigabe§share»
""",
   "Ohne `--bind` lauscht der Server auf allen Netzwerkschnittstellen: Jeder im lokalen Netz kann die Dateien aus dem "
   "Ordner über die IP-Adresse deines Rechners und Port 8000 lesen. Das ist nur für kurze Tests gedacht, beendet wird "
   "mit Strg+C.",
   "Without `--bind` the server listens on all network interfaces, so anyone on the local network can read the folder's "
   "files via your machine's IP address and port 8000. It's meant for quick tests only; stop it with Ctrl+C.")

_c("http_server_local",
   ["einfacher webserver im terminal",
    "python http server starten",
    "dateien schnell im browser anzeigen lassen"],
   ["simple web server from the terminal",
    "start the python http server",
    "quickly view files in the browser"],
   r"""
python3 -m http.server 8000 --bind 127.0.0.1
# «Auch für andere Geräte im Netz (Vorsicht, alle dort können die Dateien lesen):§For other devices on the network too (careful, everyone there can read the files):» python3 -m http.server 8000
""",
   "Der Server liefert den aktuellen Ordner unter `http://localhost:8000` aus und ist wegen `--bind 127.0.0.1` nur auf "
   "deinem Rechner erreichbar; beendet wird mit Strg+C. Mit `--directory` wählst du einen anderen Ordner.",
   "The server serves the current folder at `http://localhost:8000` and, thanks to `--bind 127.0.0.1`, is only reachable "
   "from your machine; stop it with Ctrl+C. `--directory` picks another folder.")


# ============================================================================ Vollständige Skripte
_kat("skripte")

_s("deploy_symlink",
   ["Schreib ein Deploy-Skript, das ein neues Release aus Git holt und per Symlink umschaltet.",
    "deploy skript mit releases ordner und current symlink",
    "atomar deployen durch umschalten eines symlinks",
    "Wie baue ich ein Deploy-Skript mit Rollback-Möglichkeit?"],
   ["Write a deploy script that fetches a new release from git and switches over with a symlink.",
    "deploy script with a releases folder and a current symlink",
    "atomic deploy by switching a symlink",
    "How do I build a deploy script that allows rollbacks?"],
   r"""
#!/bin/bash
# «Deploy: neues Release aus Git holen, bauen und per Symlink umschalten§Deploy: fetch a new release from git, build it and switch over via symlink»
set -Eeuo pipefail

repo="${REPO:-https://example.com/team/app.git}"
base="${BASE:-/srv/app}"
service="${SERVICE:-app.service}"
keep=5
release="$base/releases/$(date +%Y%m%d%H%M%S)"

log() { printf '[%s] %s\n' "$(date +%T)" "$*"; }
trap 'log "«FEHLER in Zeile $LINENO, Deploy abgebrochen§ERROR on line $LINENO, deploy aborted»" >&2' ERR

log "«Klone§Cloning» $repo"
mkdir -p "$base/releases"
git clone --quiet --depth 1 "$repo" "$release"

if [[ -x "$release/build.sh" ]]; then
    log "«Baue ...§Building ...»"
    (cd "$release" && ./build.sh)
fi

log "«Schalte um auf§Switching to» $release"
ln -sfn "$release" "$base/current.new"
mv -Tf "$base/current.new" "$base/current"

log "«Starte $service neu§Restarting $service»"
sudo systemctl restart "$service"

releases=("$base"/releases/*/)
if (( ${#releases[@]} > keep )); then
    for old in "${releases[@]:0:${#releases[@]}-keep}"; do
        log "«Entferne altes Release§Removing old release» $old"
        rm -rf -- "$old"
    done
fi
log "«Fertig.§Done.»"
""",
   "Jedes Release landet in einem eigenen Ordner mit Zeitstempel, und erst wenn Klonen und Bauen geklappt haben, "
   "zeigt `current` auf das neue Release. `ln -sfn` plus `mv -T` tauscht den Symlink atomar aus, sodass nie ein halb "
   "fertiger Stand aktiv ist; die ältesten Releases über fünf werden gelöscht.",
   "Each release goes into its own timestamped folder, and only after cloning and building have succeeded does "
   "`current` point to the new release. `ln -sfn` plus `mv -T` swaps the symlink atomically, so a half-finished state "
   "is never live; releases beyond the newest five are deleted.",
   follow=[("Und wie mache ich ein Rollback?", "And how do I roll back?",
            r"""
cd /srv/app/releases || exit 1
current=$(basename "$(readlink /srv/app/current)")
previous=$(printf '%s\n' */ | sed 's|/$||' | grep -B 1 -x -- "$current" | head -n 1)
if [[ -z $previous || $previous == "$current" ]]; then
    echo "«Kein älteres Release vor $current gefunden§No release older than $current found»" >&2
    exit 1
fi
ln -sfn "/srv/app/releases/$previous" /srv/app/current.new
mv -Tf /srv/app/current.new /srv/app/current
sudo systemctl restart app.service
""",
            "`readlink` zeigt, auf welches Release `current` gerade verweist, und `grep -B 1 -x` liefert den Ordner direkt "
            "davor in der nach Zeit sortierten Liste. So klappt das Rollback auch nach einem fehlgeschlagenen Deploy oder "
            "ein zweites Mal hintereinander, und der Symlink wird genauso atomar umgesetzt wie beim Deploy.",
            "`readlink` shows which release `current` points to right now, and `grep -B 1 -x` returns the folder right "
            "before it in the time-sorted list. That way the rollback also works after a failed deploy or twice in a row, "
            "and the symlink is switched just as atomically as during the deploy.")])

_s("healthcheck",
   ["Schreib ein Healthcheck-Skript, das Webseite, Speicherplatz und einen Dienst prüft.",
    "monitoring skript mit exit codes ok warnung kritisch",
    "server gesundheitscheck bash",
    "Skript für Nagios-ähnliche Prüfungen"],
   ["Write a health check script that checks a website, disk space and a service.",
    "monitoring script with ok, warning and critical exit codes",
    "server health check in bash",
    "script for Nagios-style checks"],
   r"""
#!/bin/bash
# «Exit-Code: 0 = alles ok, 1 = Warnung, 2 = kritisch§exit code: 0 = all ok, 1 = warning, 2 = critical»
url="${1:-http://localhost:8080/health}"
service="${2:-nginx.service}"
disk_warn=80
disk_crit=90
status=0

ok()   { echo "OK     $*"; }
warn() { echo "«WARN   §WARN   »$*"; if (( status < 1 )); then status=1; fi; }
crit() { echo "«KRIT   §CRIT   »$*"; status=2; }

code=$(curl -s -o /dev/null --max-time 5 -w '%{http_code}' "$url") || code="000"
if [[ $code == 200 ]]; then
    ok "HTTP $url"
else
    crit "HTTP $url («Status§status» $code)"
fi

usage=$(df --output=pcent / | tail -n 1 | tr -dc '0-9')
if (( usage >= disk_crit )); then
    crit "«Festplatte§disk» / ${usage}%"
elif (( usage >= disk_warn )); then
    warn "«Festplatte§disk» / ${usage}%"
else
    ok "«Festplatte§disk» / ${usage}%"
fi

if systemctl is-active --quiet "$service"; then
    ok "«Dienst§service» $service"
else
    crit "«Dienst§service» $service «läuft nicht§is not running»"
fi

exit "$status"
""",
   "Jede Prüfung meldet sich mit OK, WARN oder KRIT, und `status` merkt sich den schlimmsten Zustand für den "
   "Exit-Code, den Monitoring-Werkzeuge oder cron auswerten können. Bei fehlender Verbindung liefert curl `000`, und "
   "`df --output=pcent` gibt nur den Füllstand in Prozent aus.",
   "Each check reports OK, WARN or CRIT, and `status` remembers the worst state for the exit code, which monitoring "
   "tools or cron can evaluate. If there is no connection, curl returns `000`, and `df --output=pcent` prints only "
   "the usage percentage.")

_s("sync_folders",
   ["Schreib ein Skript, das einen Ordner mit rsync spiegelt, aber vorher einen Testlauf zeigt.",
    "ordner spiegeln skript mit bestätigung",
    "rsync spiegel skript mit dry run und ausschlüssen",
    "sichere ordner spiegelung in bash"],
   ["Write a script that mirrors a folder with rsync but shows a dry run first.",
    "folder mirror script with confirmation",
    "rsync mirror script with a dry run and excludes",
    "safely mirror a folder in bash"],
   r"""
#!/bin/bash
# «Einseitige Synchronisation: zuerst Testlauf, dann nach Bestätigung wirklich§one-way sync: dry run first, then for real after confirmation»
set -euo pipefail

src="${1:?«Benutzung: $0 QUELLE ZIEL§Usage: $0 SOURCE TARGET»}"
dest="${2:?«Benutzung: $0 QUELLE ZIEL§Usage: $0 SOURCE TARGET»}"
excludes=(--exclude='.git/' --exclude='*.tmp' --exclude='node_modules/')

[[ -d $src ]] || { echo "«Quelle $src fehlt§source $src not found»" >&2; exit 1; }
mkdir -p "$dest"

echo "«Testlauf (nichts wird geändert):§Dry run (nothing is changed):»"
rsync -a --delete --itemize-changes --dry-run "${excludes[@]}" "$src"/ "$dest"/

read -r -p "«Jetzt wirklich synchronisieren? [j/N] §Sync for real now? [y/N] »" answer
if [[ $answer == [«jJ§yY»] ]]; then
    rsync -a --delete "${excludes[@]}" "$src"/ "$dest"/
    echo "«Synchronisiert.§Synced.»"
else
    echo "«Abgebrochen, nichts geändert.§Cancelled, nothing changed.»"
fi
""",
   "Vorsicht: `--delete` löscht im Ziel alles, was in der Quelle fehlt, deshalb zeigt das Skript zuerst mit "
   "`--dry-run --itemize-changes`, was passieren würde, und fragt dann nach. Die Ausschlüsse stehen in einem Array, "
   "damit beide rsync-Aufrufe dieselben Regeln benutzen.",
   "Careful: `--delete` removes everything from the target that is missing in the source, so the script first shows "
   "with `--dry-run --itemize-changes` what would happen and then asks. The excludes live in an array so both rsync "
   "calls use the same rules.")

_s("log_report",
   ["Schreib ein Skript, das ein Access-Log auswertet: Top-10-IPs, Statuscodes und häufigste 404-Seiten.",
    "nginx log analyse skript",
    "top 10 ip adressen aus access log",
    "webserver log auswerten bash"],
   ["Write a script that analyzes an access log: top 10 IPs, status codes and most common 404 pages.",
    "nginx log analysis script",
    "top 10 ip addresses from an access log",
    "analyze a web server log with bash"],
   r"""
#!/bin/bash
# «Auswertung eines Access-Logs im Combined-Format§analysis of an access log in combined format»
# «bewusst ohne pipefail: head beendet die Pipe früh§deliberately without pipefail: head ends the pipe early»
set -eu
log="${1:-/var/log/nginx/access.log}"

[[ -r $log ]] || { echo "«Kann $log nicht lesen§Cannot read $log»" >&2; exit 1; }

echo "== «Anfragen gesamt§Total requests»: $(wc -l < "$log")"
echo
echo "== Top 10 IPs"
awk '{ print $1 }' "$log" | sort | uniq -c | sort -rn | head -n 10
echo
echo "== «Statuscodes§Status codes»"
awk '{ print $9 }' "$log" | sort | uniq -c | sort -rn
echo
echo "== «Häufigste 404-Pfade§Most common 404 paths»"
awk '$9 == 404 { print $7 }' "$log" | sort | uniq -c | sort -rn | head -n 10
""",
   "Im Combined-Format steht die IP in Feld 1, der Pfad in Feld 7 und der Statuscode in Feld 9. Jeder Abschnitt "
   "zählt mit `sort | uniq -c` und sortiert mit `sort -rn` absteigend; `pipefail` fehlt absichtlich, weil `head` die "
   "Pipe bei großen Logs vorzeitig schließt und das Skript sonst abbräche.",
   "In combined format the IP is field 1, the path field 7 and the status code field 9. Each section counts with "
   "`sort | uniq -c` and sorts in descending order with `sort -rn`; `pipefail` is left out on purpose, because `head` "
   "closes the pipe early on large logs and the script would otherwise abort.")

_s("python_scaffold",
   ["Schreib ein Skript, das ein neues Python-Projekt mit src-Ordner, Tests, .gitignore und Git anlegt.",
    "python projekt gerüst per bash skript",
    "projektvorlage für python automatisch erstellen",
    "neues repo mit ordnerstruktur und git init anlegen"],
   ["Write a script that creates a new Python project with a src folder, tests, .gitignore and git.",
    "python project scaffold with a bash script",
    "create a python project template automatically",
    "set up a new repo with a folder structure and git init"],
   r"""
#!/bin/bash
set -euo pipefail

name="${1:?«Benutzung: $0 PROJEKTNAME§Usage: $0 PROJECT_NAME»}"
[[ $name =~ ^[a-z][a-z0-9_]*$ ]] || { echo "«Nur Kleinbuchstaben, Ziffern und _ erlaubt§only lowercase letters, digits and _ allowed»" >&2; exit 2; }
[[ ! -e $name ]] || { echo "«$name existiert bereits§$name already exists»" >&2; exit 1; }

mkdir -p "$name/src/$name" "$name/tests"
touch "$name/src/$name/__init__.py"

cat > "$name/src/$name/main.py" << 'EOF'
def main() -> None:
    print("Hello")


if __name__ == "__main__":
    main()
EOF

cat > "$name/tests/test_main.py" << EOF
from $name.main import main


def test_main(capsys):
    main()
    assert capsys.readouterr().out == "Hello\n"
EOF

cat > "$name/.gitignore" << 'EOF'
__pycache__/
*.pyc
.venv/
dist/
EOF

cat > "$name/pyproject.toml" << EOF
[project]
name = "$name"
version = "0.1.0"
requires-python = ">=3.9"

[tool.pytest.ini_options]
pythonpath = ["src"]
EOF

printf '# %s\n' "$name" > "$name/README.md"
git -C "$name" init --quiet

echo "«Projekt $name angelegt. Nächste Schritte:§Project $name created. Next steps:»"
echo "  cd $name && python3 -m venv .venv && source .venv/bin/activate && pip install pytest && pytest"
""",
   "Der Name wird geprüft, weil er auch als Python-Paketname dient, und ein vorhandener Ordner wird nie "
   "überschrieben. `pythonpath = [\"src\"]` in der `pyproject.toml` lässt pytest das Paket im `src`-Ordner finden; "
   "bei `'EOF'` setzt die Shell nichts ein, bei `EOF` ohne Anführungszeichen dagegen absichtlich `$name`.",
   "The name is validated because it also serves as the Python package name, and an existing folder is never "
   "overwritten. `pythonpath = [\"src\"]` in `pyproject.toml` lets pytest find the package in the `src` folder; with "
   "`'EOF'` the shell expands nothing, while with an unquoted `EOF` it deliberately inserts `$name`.")

_s("select_file_menu",
   ["Schreib ein Menü-Skript, in dem ich eine Datei auswähle und dann eine Aktion darauf ausführe.",
    "select menü über dateien im ordner",
    "interaktives auswahlmenü mit zwei stufen bash",
    "datei per nummer auswählen im terminal"],
   ["Write a menu script where I pick a file and then run an action on it.",
    "select menu over the files in a folder",
    "interactive two-level selection menu in bash",
    "pick a file by number in the terminal"],
   r"""
#!/bin/bash
shopt -s nullglob
files=(*.txt)
(( ${#files[@]} > 0 )) || { echo "«Keine .txt-Dateien gefunden.§No .txt files found.»"; exit 1; }

PS3="«Datei wählen (Nummer): §Choose a file (number): »"
select file in "${files[@]}"; do
    [[ -n $file ]] && break
    echo "«Ungültige Auswahl, bitte erneut.§Invalid choice, try again.»"
done
[[ -n ${file:-} ]] || exit 1     # «Eingabe beendet (Strg+D)§input ended (Ctrl+D)»

PS3="«Aktion: §Action: »"
select action in "«Anzeigen§Show»" "«Zeilen zählen§Count lines»" "«Kopie anlegen§Make a copy»" "«Beenden§Quit»"; do
    case $action in
        "«Anzeigen§Show»") cat -- "$file" ;;
        "«Zeilen zählen§Count lines»") wc -l < "$file" ;;
        "«Kopie anlegen§Make a copy»") cp -n -- "$file" "$file.bak" && echo "«Kopie:§Copy:» $file.bak" ;;
        "«Beenden§Quit»") break ;;
        *) echo "«Ungültige Auswahl§Invalid choice»" ;;
    esac
done
""",
   "Das erste `select` zeigt alle `.txt`-Dateien nummeriert an und wiederholt die Frage, bis eine gültige Nummer "
   "kommt. Das zweite bietet die Aktionen an und läuft weiter, bis „Beenden“ gewählt wird; eine ungültige Eingabe "
   "lässt `$action` leer.",
   "The first `select` lists all `.txt` files with numbers and asks again until a valid number is entered. The second "
   "offers the actions and keeps running until \"Quit\" is chosen; invalid input leaves `$action` empty.")

_s("progress_bar",
   ["Wie zeige ich in einem Bash-Skript einen Fortschrittsbalken an?",
    "fortschrittsanzeige bash prozent",
    "progress bar beim verarbeiten vieler dateien",
    "balken mit printf und \\r"],
   ["How do I show a progress bar in a bash script?",
    "progress indicator in bash with a percentage",
    "progress bar while processing many files",
    "bar with printf and \\r"],
   r"""
#!/bin/bash
progress() {
    local current=$1 total=$2 width=40
    local percent=$(( current * 100 / total ))
    local filled=$(( current * width / total ))
    local bar
    printf -v bar '%*s' "$filled" ''
    printf '\r[%-*s] %3d%% (%d/%d)' "$width" "${bar// /#}" "$percent" "$current" "$total"
}

shopt -s nullglob
files=(*.log)
total=${#files[@]}
(( total > 0 )) || { echo "«Keine .log-Dateien gefunden.§No .log files found.»"; exit 0; }

for i in "${!files[@]}"; do
    sleep 0.1    # «hier steht deine Arbeit mit "${files[i]}"§your work with "${files[i]}" goes here»
    progress "$((i + 1))" "$total"
done
echo
""",
   "`\\r` springt an den Zeilenanfang, sodass jeder Aufruf den Balken in derselben Zeile überschreibt. `printf -v bar "
   "'%*s'` erzeugt so viele Leerzeichen, wie Felder gefüllt sind, und `${bar// /#}` macht daraus `#`; das `echo` am "
   "Ende schließt die Zeile ab.",
   "`\\r` jumps back to the start of the line, so each call overwrites the bar on the same line. `printf -v bar "
   "'%*s'` creates as many spaces as there are filled cells, `${bar// /#}` turns them into `#`, and the final `echo` "
   "ends the line.")

_s("spinner",
   ["Wie zeige ich eine Warte-Animation, solange ein Befehl im Hintergrund läuft?",
    "spinner-animation in bash bauen",
    "lade animation im terminal während ein job läuft",
    "drehendes zeichen während des wartens"],
   ["How do I show a waiting animation while a command runs in the background?",
    "spinner in bash",
    "loading animation in the terminal while a job runs",
    "spinning character while waiting"],
   r"""
#!/bin/bash
spin() {
    local pid=$1 frames='|/-\' i=0
    while kill -0 "$pid" 2> /dev/null; do
        printf '\r%s «Bitte warten ...§Please wait ...»' "${frames:i%4:1}"
        i=$((i + 1))
        sleep 0.1
    done
    printf '\r%*s\r' 30 ''
}

sleep 3 &                  # «Platzhalter für die eigentliche lange Aufgabe§placeholder for the actual long task»
job=$!
spin "$job"
wait "$job"
echo "«Fertig (Exit-Code $?)§Done (exit code $?)»"
""",
   "`kill -0` schickt kein Signal, sondern prüft nur, ob der Prozess noch läuft. Bis dahin gibt die Schleife alle "
   "0,1 Sekunden das nächste Zeichen aus, danach löscht `printf '\\r%*s\\r'` die Zeile, und `wait` liefert den "
   "Exit-Code des Jobs.",
   "`kill -0` doesn't send a signal, it only checks whether the process is still running. Until then the loop prints "
   "the next character every 0.1 seconds; afterwards `printf '\\r%*s\\r'` clears the line and `wait` returns the job's "
   "exit code.")

_s("csv_validate",
   ["Schreib ein Skript, das eine CSV-Datei auf falsche Spaltenzahl und ungültige Zahlen prüft.",
    "csv validieren bash awk",
    "fehlerhafte zeilen in einer csv finden",
    "csv vor dem import prüfen"],
   ["Write a script that checks a CSV file for wrong column counts and invalid numbers.",
    "validate a csv with bash and awk",
    "find broken lines in a csv",
    "check a csv before importing it"],
   r"""
#!/bin/bash
# «Prüft: gleiche Spaltenzahl wie die Kopfzeile, Spalte 3 ist eine Zahl (einfache CSV ohne Kommas in Feldern)§checks: same column count as the header, column 3 is a number (simple CSV without commas inside fields)»
file="${1:?«Benutzung: $0 DATEI.csv§Usage: $0 FILE.csv»}"

awk -F, '
    NR == 1 { cols = NF; next }
    NF != cols { printf "«Zeile %d: %d statt %d Spalten§line %d: %d instead of %d columns»\n", NR, NF, cols; bad++; next }
    $3 !~ /^-?[0-9]+(\.[0-9]+)?$/ { printf "«Zeile %d: \"%s\" ist keine Zahl§line %d: \"%s\" is not a number»\n", NR, $3; bad++ }
    END {
        if (bad) { printf "«%d fehlerhafte Zeile(n)§%d bad line(s)»\n", bad; exit 1 }
        print "«Alles in Ordnung§All good»"
    }
' "$file"
""",
   "Die Kopfzeile legt die erwartete Spaltenzahl fest, jede abweichende Zeile wird mit Nummer gemeldet. Der reguläre "
   "Ausdruck lässt ganze und Dezimalzahlen mit Punkt zu, und `exit 1` im `END`-Block macht den Fehler für andere "
   "Skripte sichtbar.",
   "The header sets the expected number of columns, and every line that differs is reported with its number. The "
   "regular expression accepts integers and decimals with a dot, and `exit 1` in the `END` block makes the failure "
   "visible to other scripts.")

_s("rename_by_date",
   ["Schreib ein Skript, das Fotos nach ihrem Datum umbenennt, mit Testlauf.",
    "bilder nach änderungsdatum umbenennen",
    "fotos umbenennen in jjjj-mm-tt_hhmmss.jpg",
    "dateien nach datum benennen ohne doppelte namen"],
   ["Write a script that renames photos by their date, with a dry run.",
    "rename images by modification date",
    "rename photos to yyyy-mm-dd_hhmmss.jpg",
    "name files by date without duplicate names"],
   r"""
#!/bin/bash
# «Benennt *.jpg und *.jpeg nach dem Änderungsdatum um; ohne --apply nur Testlauf§renames *.jpg and *.jpeg by modification date; without --apply it's only a dry run»
shopt -s nullglob nocaseglob
dry_run=1
if [[ ${1:-} == --apply ]]; then dry_run=0; fi
declare -A taken=()

for f in *.jpg *.jpeg; do
    stamp=$(date -r "$f" +%Y-%m-%d_%H%M%S)
    ext=${f##*.}
    ext=${ext,,}
    new="$stamp.$ext"
    n=1
    while [[ $new != "$f" && ( -e $new || -n ${taken[$new]:-} ) ]]; do
        new="${stamp}_$n.$ext"
        n=$((n + 1))
    done
    taken[$new]=1
    [[ $new == "$f" ]] && continue

    if (( dry_run )); then
        echo "«würde umbenennen:§would rename:» $f -> $new"
    else
        mv -n -- "$f" "$new"
        echo "$f -> $new"
    fi
done

if (( dry_run )); then
    echo "«Testlauf. Mit --apply wirklich umbenennen.§Dry run. Use --apply to rename for real.»"
fi
""",
   "`date -r datei` liest das Änderungsdatum einer Datei (GNU date); gibt es den Namen schon, hängt die Schleife "
   "`_1`, `_2` usw. an, und `taken` verhindert doppelte Namen auch im Testlauf. Das Aufnahmedatum aus den EXIF-Daten "
   "liefert z. B. `exiftool`, das Änderungsdatum stimmt nach dem Kopieren nicht immer.",
   "`date -r file` reads a file's modification date (GNU date); if the name already exists, the loop appends `_1`, "
   "`_2` and so on, and `taken` prevents duplicate names even in the dry run. For the capture date from the EXIF data "
   "use a tool like `exiftool`, since the modification date isn't always right after copying.")

_s("watch_folder",
   ["Schreib ein Skript, das einen Ordner überwacht und neue Dateien automatisch verarbeitet.",
    "eingangsordner überwachen ohne inotify",
    "neue dateien in ordner automatisch verschieben",
    "polling schleife für neue csv dateien"],
   ["Write a script that watches a folder and processes new files automatically.",
    "watch an inbox folder without inotify",
    "automatically move new files in a folder",
    "polling loop for new csv files"],
   r"""
#!/bin/bash
set -euo pipefail
shopt -s nullglob

inbox="${1:-inbox}"
done_dir="$inbox/«erledigt§done»"
interval=5
mkdir -p "$inbox" "$done_dir"

echo "«Überwache§Watching» $inbox («Strg+C beendet§Ctrl+C to stop»)"
while true; do
    for f in "$inbox"/*.csv; do
        echo "«Verarbeite§Processing» $f: $(wc -l < "$f") «Zeilen§lines»"
        mv -- "$f" "$done_dir/"
    done
    sleep "$interval"
done
""",
   "Alle fünf Sekunden verarbeitet die Schleife jede `.csv` im Eingangsordner und verschiebt sie danach, damit sie "
   "nicht doppelt drankommt. Damit keine halb geschriebene Datei verarbeitet wird, sollten Absender unter anderem "
   "Namen schreiben und erst am Ende umbenennen; mit `inotifywait` aus `inotify-tools` reagierst du ohne Wartezeit.",
   "Every five seconds the loop processes each `.csv` in the inbox and then moves it so it isn't handled twice. To "
   "avoid processing a half-written file, senders should write under another name and rename it at the end; "
   "`inotifywait` from `inotify-tools` reacts without any delay.")

_s("system_report",
   ["Schreib ein Skript, das einen kurzen Systembericht ausgibt.",
    "systeminfo skript linux",
    "übersicht über rechner: os, kernel, ram, festplatten",
    "server steckbrief per bash"],
   ["Write a script that prints a short system report.",
    "system info script for linux",
    "overview of the machine: os, kernel, ram, disks",
    "server summary with bash"],
   r"""
#!/bin/bash
os="«unbekannt§unknown»"
if [[ -r /etc/os-release ]]; then
    os=$(. /etc/os-release && echo "${PRETTY_NAME:-$os}")
fi

echo "== «System§System»"
echo "Host:       $(hostname)"
echo "«System:     §OS:         »$os"
echo "Kernel:     $(uname -r)"
echo "«Laufzeit:   §Uptime:     »$(uptime -p 2> /dev/null || uptime)"
echo "«CPU-Kerne:  §CPU cores:  »$(nproc)"
echo
echo "== «Arbeitsspeicher§Memory»"
free -h
echo
echo "== «Festplatten§Disks»"
df -h -x tmpfs -x devtmpfs 2> /dev/null || df -h
echo
echo "== «Top 5 Prozesse nach Speicher§Top 5 processes by memory»"
ps -eo pid,comm,%mem --sort=-%mem | head -n 6
""",
   "Die Distribution steht in `/etc/os-release`, das in einer Unter-Shell geladen wird, damit seine Variablen das "
   "Skript nicht verändern. `df -x tmpfs` blendet virtuelle Dateisysteme aus, und die letzte Zeile zeigt die fünf "
   "Prozesse mit dem größten Speicheranteil.",
   "The distribution is stored in `/etc/os-release`, which is loaded in a subshell so its variables don't affect the "
   "script. `df -x tmpfs` hides virtual file systems, and the last line shows the five processes using the most "
   "memory.")

_s("parallel_downloads",
   ["Schreib ein Skript, das eine Liste von URLs mit 4 parallelen Downloads herunterlädt.",
    "viele dateien parallel mit curl laden",
    "url liste herunterladen bash xargs",
    "download skript mit fehlerprüfung"],
   ["Write a script that downloads a list of URLs with 4 parallel downloads.",
    "download many files in parallel with curl",
    "download a url list with bash and xargs",
    "download script with error checking"],
   r"""
#!/bin/bash
set -u

list="${1:-urls.txt}"
out="${2:-downloads}"
[[ -r $list ]] || { echo "«Liste $list nicht gefunden§list $list not found»" >&2; exit 1; }
mkdir -p "$out"

if grep -v -e '^[[:space:]]*$' -e '^#' "$list" |
    xargs -r -P 4 -n 1 curl -fsSL --retry 2 --output-dir "$out" -O; then
    echo "«Alle Downloads fertig.§All downloads finished.»"
else
    echo "«Mindestens ein Download ist fehlgeschlagen.§At least one download failed.»" >&2
    exit 1
fi
""",
   "`grep -v` entfernt Leer- und Kommentarzeilen, `xargs -P 4 -n 1` startet für jede URL einen eigenen curl, "
   "höchstens vier gleichzeitig. `-O` übernimmt den Dateinamen aus der URL, `--output-dir` (ab curl 7.73) legt den "
   "Zielordner fest, und xargs lädt alle übrigen URLs weiter, endet am Ende aber mit Code 123, wenn mindestens ein "
   "Download gescheitert ist.",
   "`grep -v` removes blank and comment lines, and `xargs -P 4 -n 1` starts a separate curl for each URL, at most four "
   "at a time. `-O` takes the file name from the URL, `--output-dir` (curl 7.73 or later) sets the target folder, and "
   "xargs keeps going with the remaining URLs but exits with code 123 at the end if at least one download failed.")

_s("env_file_loader",
   ["Wie lade ich eine .env-Datei in Bash, ohne sie als Code auszuführen?",
    ".env datei sicher einlesen",
    "umgebungsvariablen aus .env exportieren bash",
    "source .env ist unsicher – was stattdessen?"],
   ["How do I load a .env file in bash without running it as code?",
    "read a .env file safely",
    "export environment variables from .env in bash",
    "source .env is unsafe, what instead?"],
   r"""
#!/bin/bash
env_file="${1:-.env}"

while IFS= read -r line || [[ -n $line ]]; do
    line=${line%$'\r'}
    [[ $line =~ ^[[:space:]]*(#|$) ]] && continue
    if [[ $line =~ ^[[:space:]]*(export[[:space:]]+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]]; then
        key=${BASH_REMATCH[2]}
        value=${BASH_REMATCH[3]}
        if [[ $value =~ ^\"(.*)\"$ || $value =~ ^\'(.*)\'$ ]]; then
            value=${BASH_REMATCH[1]}
        fi
        export "$key=$value"
    else
        echo "«Ignoriere ungültige Zeile:§Ignoring invalid line:» $line" >&2
    fi
done < "$env_file"

echo "DB_HOST=${DB_HOST:-}"
""",
   "`source .env` würde jede Zeile als Befehl ausführen, auch so etwas wie `$(rm -rf ~)`. Die Schleife übernimmt "
   "dagegen nur Zeilen der Form `NAME=wert`, entfernt umschließende Anführungszeichen und Windows-Zeilenenden und "
   "setzt den Wert mit `export` wörtlich.",
   "`source .env` would run every line as a command, even something like `$(rm -rf ~)`. The loop only accepts lines "
   "of the form `NAME=value`, strips surrounding quotes and Windows line endings, and sets the value literally with "
   "`export`.")

_s("todo_cli",
   ["Schreib ein kleines Todo-Listen-Programm für das Terminal in Bash.",
    "todo liste bash skript mit add list done",
    "kommandozeilen tool mit unterbefehlen bash",
    "aufgabenliste in einer textdatei per skript verwalten"],
   ["Write a small to-do list program for the terminal in bash.",
    "todo list bash script with add, list and done",
    "command line tool with subcommands in bash",
    "manage a task list in a text file with a script"],
   r"""
#!/bin/bash
set -euo pipefail
todo_file="${TODO_FILE:-$HOME/.todo.txt}"
touch "$todo_file"

usage() {
    echo "«Benutzung§Usage»: ${0##*/} add TEXT | list | done «NUMMER§NUMBER» | clear" >&2
    exit 2
}

cmd="${1:-list}"
shift || true

case $cmd in
    add)
        [[ $# -gt 0 ]] || usage
        printf '%s\n' "$*" >> "$todo_file"
        echo "«Hinzugefügt:§Added:» $*"
        ;;
    list)
        if [[ -s $todo_file ]]; then
            nl -ba -w2 -s'. ' "$todo_file"
        else
            echo "«Nichts zu tun.§Nothing to do.»"
        fi
        ;;
    "done")
        n="${1:-}"
        [[ $n =~ ^[0-9]+$ ]] || usage
        lines=$(wc -l < "$todo_file")
        (( n >= 1 && n <= lines )) || { echo "«Eintrag $n gibt es nicht.§There is no item $n.»" >&2; exit 1; }
        echo "«Erledigt:§Done:» $(sed -n "${n}p" "$todo_file")"
        sed -i "${n}d" "$todo_file"
        ;;
    clear)
        : > "$todo_file"
        echo "«Liste geleert.§List cleared.»"
        ;;
    *) usage ;;
esac
""",
   "Der erste Parameter wählt den Unterbefehl, `shift` entfernt ihn, sodass `$*` danach nur noch den Text enthält. "
   "`nl -ba` nummeriert alle Zeilen, auch leere, genau wie sed sie zählt, und `sed -i \"${n}d\"` löscht die "
   "erledigte Zeile erst, nachdem die Nummer geprüft wurde.",
   "The first parameter selects the subcommand, and `shift` removes it so that `$*` afterwards contains only the text. "
   "`nl -ba` numbers every line, empty ones included, exactly the way sed counts them, and `sed -i \"${n}d\"` only "
   "deletes the finished line after the number has been checked.")

_s("git_repos_status",
   ["Schreib ein Skript, das für alle Git-Repos in einem Ordner Branch und Zustand anzeigt.",
    "status aller git repositories auf einmal",
    "welche repos haben ungespeicherte änderungen",
    "übersicht über mehrere git projekte"],
   ["Write a script that shows the branch and state of every git repo in a folder.",
    "status of all git repositories at once",
    "which repos have uncommitted changes",
    "overview of several git projects"],
   r"""
#!/bin/bash
root="${1:-$HOME/«projekte§projects»}"

printf '%-25s %-15s %-10s %s\n' "Repo" "Branch" "«Zustand§State»" "«Voraus§Ahead»"
for dir in "$root"/*/; do
    [[ -e $dir/.git ]] || continue
    name=$(basename "$dir")
    branch=$(git -C "$dir" branch --show-current)
    if [[ -n $(git -C "$dir" status --porcelain) ]]; then
        state="«geändert§modified»"
    else
        state="«sauber§clean»"
    fi
    ahead=$(git -C "$dir" rev-list --count '@{upstream}..HEAD' 2> /dev/null || echo "-")
    printf '%-25s %-15s %-10s %s\n' "$name" "${branch:-?}" "$state" "$ahead"
done
""",
   "`git -C ordner` führt Git in diesem Ordner aus, ohne dass das Skript selbst hineinwechselt. `status --porcelain` "
   "gibt nur bei Änderungen etwas aus, und `rev-list --count '@{upstream}..HEAD'` zählt Commits, die noch nicht "
   "gepusht sind; ohne Upstream steht dort `-`.",
   "`git -C folder` runs git in that folder without the script changing into it. `status --porcelain` only prints "
   "something if there are changes, and `rev-list --count '@{upstream}..HEAD'` counts commits that haven't been pushed "
   "yet; without an upstream it shows `-`.")

_s("split_csv",
   ["Wie teile ich eine große CSV in mehrere Dateien auf, die alle die Kopfzeile behalten?",
    "csv splitten mit header",
    "große csv in teile mit je 1000 zeilen",
    "split befehl mit kopfzeile in jeder datei"],
   ["How do I split a large CSV into several files that all keep the header?",
    "split a csv with the header",
    "split a large csv into parts of 1000 lines",
    "split command with a header in every file"],
   r"""
#!/bin/bash
set -euo pipefail
shopt -s nullglob

file="${1:?«Benutzung: $0 DATEI.csv [ZEILEN]§Usage: $0 FILE.csv [LINES]»}"
lines="${2:-1000}"
base="${file%.csv}"

header=$(head -n 1 "$file")
tail -n +2 "$file" | split -l "$lines" -d -a 3 - "${base}_part_"

for part in "${base}"_part_[0-9][0-9][0-9]; do
    { printf '%s\n' "$header"; cat -- "$part"; } > "$part.csv"
    rm -- "$part"
done
printf '%s\n' "${base}"_part_*.csv
""",
   "`tail -n +2` übergibt alles ohne Kopfzeile an `split`, das daraus Teile mit je `$lines` Zeilen und dreistelligen "
   "Nummern macht (`-d -a 3`). Die Schleife setzt die gespeicherte Kopfzeile vor jeden Teil und hängt `.csv` an.",
   "`tail -n +2` passes everything except the header to `split`, which turns it into parts of `$lines` lines each "
   "with three-digit numbers (`-d -a 3`). The loop puts the saved header in front of each part and adds `.csv`.")

_s("wait_for_service",
   ["Schreib ein Skript, das wartet, bis ein Dienst per HTTP antwortet, mit Zeitlimit.",
    "warten bis server bereit ist bash",
    "im deploy warten, bis die api erreichbar ist",
    "health endpoint abfragen bis er 200 liefert"],
   ["Write a script that waits until a service answers over HTTP, with a time limit.",
    "wait until a server is ready in bash",
    "wait for an api to come up during a deploy",
    "poll a health endpoint until it returns 200"],
   r"""
#!/bin/bash
url="${1:-http://localhost:8080/health}"
limit="${2:-60}"
deadline=$(( SECONDS + limit ))

until curl -fs -o /dev/null --max-time 2 "$url"; do
    if (( SECONDS >= deadline )); then
        echo "«$url antwortet nach $limit s immer noch nicht§$url still not responding after $limit s»" >&2
        exit 1
    fi
    sleep 1
done
echo "«$url ist bereit§$url is ready»"
""",
   "`SECONDS` zählt die Laufzeit des Skripts, daraus ergibt sich der Zeitpunkt, an dem aufgegeben wird. `curl -f` "
   "gilt erst bei einem 2xx- oder 3xx-Status als Erfolg, und `--max-time 2` verhindert, dass ein hängender Server "
   "die Schleife blockiert.",
   "`SECONDS` counts the script's running time, which gives the moment to give up. `curl -f` only counts a 2xx or 3xx "
   "status as success, and `--max-time 2` keeps a hanging server from blocking the loop.")

_s("ssl_expiry",
   ["Schreib ein Skript, das prüft, wie lange ein TLS-Zertifikat noch gültig ist.",
    "ssl zertifikat ablaufdatum prüfen bash",
    "warnung bevor das https zertifikat abläuft",
    "openssl s_client enddate auslesen"],
   ["Write a script that checks how long a TLS certificate is still valid.",
    "check an ssl certificate's expiry date in bash",
    "warning before the https certificate expires",
    "read the enddate with openssl s_client"],
   r"""
#!/bin/bash
host="${1:?«Benutzung: $0 DOMAIN [TAGE]§Usage: $0 DOMAIN [DAYS]»}"
warn_days="${2:-14}"

end=$(openssl s_client -servername "$host" -connect "$host:443" < /dev/null 2> /dev/null |
      openssl x509 -noout -enddate 2> /dev/null | cut -d= -f2)
[[ -n $end ]] || { echo "«Kein Zertifikat von $host erhalten§No certificate received from $host»" >&2; exit 2; }

days=$(( ($(date -d "$end" +%s) - $(date +%s)) / 86400 ))
if (( days < warn_days )); then
    echo "«WARNUNG: $host läuft in $days Tagen ab ($end)§WARNING: $host expires in $days days ($end)»"
    exit 1
fi
echo "OK: $host «noch $days Tage gültig§valid for $days more days»"
""",
   "`openssl s_client` holt das Zertifikat, `-servername` schickt den Hostnamen für Server mit mehreren Domains mit, "
   "und `x509 -enddate` liest das Ablaufdatum. `date -d` wandelt es in Sekunden um, die Differenz zu jetzt geteilt "
   "durch 86400 ergibt die verbleibenden Tage.",
   "`openssl s_client` fetches the certificate, `-servername` sends the host name for servers with several domains, "
   "and `x509 -enddate` reads the expiry date. `date -d` converts it to seconds, and the difference to now divided by "
   "86400 gives the remaining days.")

_s("rotate_own_log",
   ["Wie lasse ich ein Skript sein eigenes Log rotieren, wenn es zu groß wird?",
    "logdatei im skript selbst rotieren",
    "log auf 1 mb begrenzen und alte versionen behalten",
    "logrotation ohne logrotate"],
   ["How do I make a script rotate its own log when it gets too big?",
    "rotate a log file inside the script itself",
    "limit a log to 1 MB and keep old versions",
    "log rotation without logrotate"],
   r"""
#!/bin/bash
logfile="${LOGFILE:-app.log}"
max_bytes=$((1024 * 1024))
keep=5

rotate() {
    local i
    for (( i = keep - 1; i >= 1; i-- )); do
        if [[ -f $logfile.$i ]]; then
            mv -f -- "$logfile.$i" "$logfile.$((i + 1))"
        fi
    done
    mv -f -- "$logfile" "$logfile.1"
}

log() {
    if [[ -f $logfile ]] && (( $(stat -c %s "$logfile") >= max_bytes )); then
        rotate
    fi
    printf '%s %s\n' "$(date '+%F %T')" "$*" >> "$logfile"
}

log "«Skript gestartet§script started»"
""",
   "Vor jedem Schreiben prüft `log` mit `stat -c %s` die Größe; ab 1 MiB rückt `rotate` die alten Versionen um eins "
   "weiter (`.4` wird zu `.5` usw.), und das aktuelle Log wird zu `.1`. So bleiben höchstens fünf alte Logs, die "
   "älteste Version wird überschrieben.",
   "Before every write, `log` checks the size with `stat -c %s`; from 1 MiB on, `rotate` shifts the old versions up "
   "by one (`.4` becomes `.5` and so on) and the current log becomes `.1`. That keeps at most five old logs, and the "
   "oldest version gets overwritten.")


# ============================================================================ Weitere Nachfragen zu bestehenden Aufgaben
def _more_follow(tid: str, follow) -> None:
    """Hängt Nachfragen an eine bereits definierte Aufgabe an."""
    for i, t in enumerate(_TASKS):
        if t.id == tid:
            _TASKS[i] = replace(t, follow=t.follow + _follow(follow))
            return
    raise KeyError(tid)


_more_follow("awk_group_sum", [
    ("Und nach Summe absteigend sortiert?", "And sorted by total, highest first?",
     r"""
LC_ALL=C awk -F, 'NR > 1 { total[$1] += $3 } END { for (k in total) printf "%s,%.2f\n", k, total[k] }' sales.csv |
    sort -t, -k2,2nr
""",
     "`sort -t, -k2,2nr` sortiert nach der zweiten Spalte, also der Summe, numerisch und absteigend; weil das Komma "
     "trennt, klappt das auch bei Namen mit Leerzeichen. Bei gleicher Summe entscheidet die übrige Zeile über die "
     "Reihenfolge.",
     "`sort -t, -k2,2nr` sorts by the second column, the total, numerically and in descending order; since the comma "
     "is the separator, this also works for names with spaces. On equal totals the rest of the line decides the "
     "order.")])

_more_follow("grep_extract_ips", [
    ("Und wie oft kommt jede IP vor?", "And how often does each IP appear?",
     r"""
grep -oE '\b([0-9]{1,3}\.){3}[0-9]{1,3}\b' access.log | sort | uniq -c | sort -rn | head -n 10
""",
     "`uniq -c` zählt gleiche, direkt aufeinanderfolgende Zeilen, deshalb kommt vorher `sort`. Danach stellt "
     "`sort -rn` die häufigsten IPs nach oben, und `head` zeigt die ersten zehn.",
     "`uniq -c` counts identical adjacent lines, which is why `sort` comes first. Then `sort -rn` puts the most "
     "frequent IPs at the top, and `head` shows the first ten.")])

_more_follow("jq_fields", [
    ("Und wie sehe ich, welche Felder es überhaupt gibt?", "And how do I see which fields exist at all?",
     r"""
jq 'keys' config.json
jq -r 'paths(scalars) | map(tostring) | join(".")' config.json
""",
     "`keys` listet die Schlüssel der obersten Ebene alphabetisch auf. `paths(scalars)` liefert den Pfad zu jedem "
     "einzelnen Wert, `join(\".\")` macht daraus Angaben wie `database.host`, die du direkt als `.database.host` "
     "abfragen kannst.",
     "`keys` lists the top-level keys in alphabetical order. `paths(scalars)` returns the path to every single value, "
     "and `join(\".\")` turns it into something like `database.host`, which you can query directly as "
     "`.database.host`.")])

_more_follow("count_by_extension", [
    ("Und ohne auf Groß- und Kleinschreibung zu achten?", "And ignoring upper and lower case?",
     r"""
find . -type f -name '*.*' | sed 's/.*\.//' | tr '[:upper:]' '[:lower:]' | sort | uniq -c | sort -rn
""",
     "`tr '[:upper:]' '[:lower:]'` schreibt jede Endung klein, bevor gezählt wird, so landen `JPG` und `jpg` in "
     "derselben Zeile.",
     "`tr '[:upper:]' '[:lower:]'` lowercases each extension before counting, so `JPG` and `jpg` end up on the same "
     "line.")])

_more_follow("recent_files", [
    ("Und alles aus den letzten 7 Tagen?", "And everything from the last 7 days?",
     r"""
find . -type f -mtime -7 -printf '%TY-%Tm-%Td %TH:%TM  %p\n' | sort -r
""",
     "`-mtime -7` findet Dateien, die vor weniger als sieben mal 24 Stunden geändert wurden. Für Minuten nimmst du "
     "`-mmin`, für Tage `-mtime`.",
     "`-mtime -7` finds files modified less than seven times 24 hours ago. Use `-mmin` for minutes and `-mtime` for "
     "days.")])

_more_follow("trap_err_lineno", [
    ("Und wie sehe ich, in welcher Funktion der Fehler passiert ist?",
     "And how do I see which function the error happened in?",
     r"""
set -E
trap 'echo "«Fehler in§Error in» ${FUNCNAME[0]:-main} («Zeile§line» $LINENO): $BASH_COMMAND" >&2' ERR
""",
     "`${FUNCNAME[0]}` ist der Name der Funktion, die gerade läuft; außerhalb jeder Funktion ist das Array leer, "
     "deshalb der Standardwert `main`. `set -E` sorgt dafür, dass die Falle auch innerhalb von Funktionen greift.",
     "`${FUNCNAME[0]}` is the name of the function that is currently running; outside any function the array is "
     "empty, hence the default `main`. `set -E` makes sure the trap also fires inside functions.")])

_more_follow("fix_unquoted_spaces", [
    ("Wie finde ich solche Fehler automatisch?", "How do I find mistakes like this automatically?",
     "shellcheck «skript.sh§script.sh»",
     "`shellcheck` meldet jede Variable ohne Anführungszeichen mit der Nummer SC2086 und zeigt die betroffene Stelle. "
     "Du installierst es unter Debian und Ubuntu mit `sudo apt install shellcheck`.",
     "`shellcheck` reports every unquoted variable with the number SC2086 and points to the exact spot. On Debian and "
     "Ubuntu you install it with `sudo apt install shellcheck`.")])

_more_follow("tar_restore_single", [
    ("Und wie stelle ich das ganze Backup in einem anderen Ordner wieder her?",
     "And how do I restore the whole backup into another folder?",
     r"""
mkdir -p /tmp/restore
tar -xzf backup.tar.gz -C /tmp/restore
""",
     "`-C` wechselt vor dem Entpacken in den Zielordner, sodass nichts am ursprünglichen Ort überschrieben wird. "
     "Danach vergleichst du z. B. mit `diff -rq` und kopierst nur zurück, was du brauchst.",
     "`-C` changes into the target folder before extracting, so nothing in the original location is overwritten. "
     "Afterwards you can compare with `diff -rq`, for example, and copy back only what you need.")])

_more_follow("env_file_loader", [
    ("Und wenn ich der Datei vertraue, geht es kürzer?", "And if I trust the file, is there a shorter way?",
     r"""
set -a
source .env
set +a
""",
     "`set -a` exportiert jede Variable, die danach gesetzt wird, automatisch, `set +a` schaltet das wieder ab. "
     "Achtung: `source` führt die Datei als Bash-Code aus, nimm das also nur für Dateien, die du selbst kontrollierst.",
     "`set -a` automatically exports every variable assigned afterwards, and `set +a` turns that off again. Warning: "
     "`source` runs the file as bash code, so only use it for files you control yourself.")])


# ============================================================================ API
def all_tasks() -> List[Task]:
    """Alle Aufgaben (Kopie der Liste, für Tests und Statistiken)."""
    return list(_TASKS)


def task_counts() -> Dict[str, int]:
    """Anzahl der Aufgaben je Kategorie."""
    counts: Dict[str, int] = {}
    for t in _TASKS:
        counts[t.category] = counts.get(t.category, 0) + 1
    return counts


_PREFIX = {"de": ["Kurze Frage: ", "Hey, ", "Linux-Frage: ", "Bash: ", "Moin, ", "Frage zu Bash: "],
           "en": ["Quick question: ", "Hey, ", "Linux question: ", "Bash: ", "Hi, ", "Shell question: "]}


def _lower_first(q: str) -> str:
    """Schreibt nur ein großgeschriebenes erstes Wort klein ("Wie" -> "wie"); Abkürzungen,
    Befehle, Optionen und Variablen bleiben unverändert."""
    if len(q) > 1 and q[0].isupper() and q[1].islower():
        return q[0].lower() + q[1:]
    return q


def _variant(rnd: random.Random, q: str, lang: str) -> str:
    """Leichte Abwandlung der Frage: Einleitung davor, kleiner Anfang oder ohne Fragezeichen."""
    r = rnd.random()
    if r < 0.08:
        q = rnd.choice(_PREFIX[lang]) + _lower_first(q)
    elif r < 0.20:
        q = _lower_first(q)
    if rnd.random() < 0.10 and q.endswith("?"):
        q = q[:-1]
    return q


def shell_advanced_conversations(n: int, seed: int = 0, de_share: float = 0.55) -> List[Dict]:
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
            fu = rnd.choice(task.follow)
            msgs += [{"role": "user", "content": fu.question(lang)}, {"role": "assistant", "content": fu.answer(lang)}]
        out.append({"messages": msgs, "source": SOURCE, "lang": lang})
    return out
