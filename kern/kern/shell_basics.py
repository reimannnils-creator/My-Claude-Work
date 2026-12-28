"""Kuratierte Shell- und Bash-Aufgaben (Deutsch + Englisch) für das Chat-Training.

Hintergrund: Aus Sammlungen wie tldr lernt das Modell zu derselben Aufgabe viele
verschiedene Werkzeuge, ohne dass die Frage das Werkzeug nennt ("Wie liste ich alle
Dateien auf?" -> "Mit `babel` ..."). Hier gibt es deshalb zu jeder Aufgabe genau eine
fachlich richtige Standardlösung, dazu mehrere natürliche Frage-Varianten.

Aufbau einer Aufgabe:
- 3-5 deutsche und 3-5 englische Fragen (auch locker oder klein geschrieben),
- ein Befehl oder ein vollständiges kleines Skript im ```bash-Block,
- der erste Befehl tut genau das, wonach jede Frage-Variante fragt; was etwas anderes tut und gefährlich ist
  (neu starten statt herunterfahren, verwerfen statt Vormerkung aufheben ...), bekommt eine eigene Aufgabe oder
  steht nur auskommentiert dahinter,
- danach 1-3 Sätze Erklärung mit den wichtigsten Optionen,
- optional Nachfragen mit eigener, ebenfalls korrekter Antwort.

Im Code stehen sprachabhängige Teile (Meldungen, Kommentare, Beispiel-Dateinamen) als
«deutsch§englisch»; _lang() wählt beim Erzeugen die passende Seite. Variablennamen in
Skripten sind englisch, wie es in der Praxis üblich ist.

Jeder ```bash-Block wird im Test mit "bash -n" auf Syntax geprüft (tests/test_shell_basics.py).
"""
from __future__ import annotations

import random
import re
from dataclasses import dataclass
from typing import Dict, List, Sequence, Tuple

SOURCE = "shell_basics"
FOLLOW_SHARE = 0.10    # Anteil der Gespräche mit einer Nachfrage als zweitem Nutzerzug

_MARK = re.compile(r"«([^«»§]*)§([^«»§]*)»")


def _lang(text: str, lang: str) -> str:
    """Ersetzt «deutsch§englisch» durch die Seite der gewünschten Sprache."""
    return _MARK.sub(lambda m: m.group(1 if lang == "de" else 2), text)


def _answer(code: str, expl: str, lang: str) -> str:
    code = _lang(code.strip("\n"), lang)
    return f"```bash\n{code}\n```\n\n{expl.strip()}"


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
    kind: str                  # "befehl" oder "skript"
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


def _add(kind: str, tid: str, q_de: Sequence[str], q_en: Sequence[str], code: str, de: str, en: str,
         follow: Sequence[Tuple[str, str, str, str, str]] = ()) -> None:
    fus = tuple(FollowUp(fq_de, fq_en, _answer(fcode, fde, "de"), _answer(fcode, fen, "en"))
                for fq_de, fq_en, fcode, fde, fen in follow)
    _TASKS.append(Task(tid, kind, _CAT[0], tuple(q_de), tuple(q_en),
                       _answer(code, de, "de"), _answer(code, en, "en"), fus))


def _c(tid, q_de, q_en, code, de, en, follow=()):
    """Aufgabe mit einem Befehl (oder wenigen Befehlen)."""
    _add("befehl", tid, q_de, q_en, code, de, en, follow)


def _s(tid, q_de, q_en, code, de, en, follow=()):
    """Aufgabe mit einem vollständigen Bash-Skript."""
    _add("skript", tid, q_de, q_en, code, de, en, follow)


# ============================================================================ Dateien und Ordner
_kat("dateien")

_c("ls_la",
   ["Wie liste ich alle Dateien in einem Ordner auf (auch versteckte)?",
    "Wie liste ich alle Dateien in einem Ordner mit Bash auf?",
    "wie zeig ich versteckte dateien im terminal an",
    "Welcher Befehl zeigt alle Dateien inklusive versteckter mit Details?",
    "ls mit versteckten Dateien?"],
   ["How do I list all files in a folder, including hidden ones?",
    "how do i show hidden files in the terminal",
    "What's the bash command to list every file in a directory?",
    "list all files with details in linux"],
   "ls -la",
   "`-l` zeigt Details wie Rechte, Besitzer, Größe und Änderungsdatum, `-a` zeigt auch versteckte Dateien, "
   "deren Name mit einem Punkt beginnt. Mit `ls -A` lässt du die Einträge `.` und `..` weg; für einen anderen "
   "Ordner hängst du den Pfad an, z. B. `ls -la ~/Downloads`.",
   "`-l` shows details such as permissions, owner, size and modification date, and `-a` also shows hidden files "
   "whose names start with a dot. Use `ls -A` to leave out the `.` and `..` entries; for another folder, add its "
   "path, e.g. `ls -la ~/Downloads`.",
   follow=[("Und wie mache ich das rekursiv?", "And how do I do that recursively?", "ls -laR",
            "`-R` geht zusätzlich in alle Unterordner. Bei großen Verzeichnisbäumen sind `find . -ls` oder "
            "`tree -a` oft übersichtlicher.",
            "`-R` also descends into all subfolders. For large directory trees, `find . -ls` or `tree -a` is "
            "often easier to read.")])

_c("ls_lh",
   ["Wie zeige ich Dateigrößen lesbar an, also in KB und MB?",
    "ls mit dateigrößen in mb",
    "Wie sehe ich, wie groß die Dateien in einem Ordner sind?",
    "Dateigrößen menschenlesbar auflisten"],
   ["How do I show file sizes in a human-readable format?",
    "ls with sizes in mb instead of bytes",
    "how can i see how big the files in a folder are"],
   "ls -lh",
   "`-h` (human-readable) zeigt Größen mit Einheiten wie `K`, `M` und `G` statt reiner Bytezahlen. "
   "Zusammen mit `-l` siehst du so Rechte, Größe und Datum jeder Datei.",
   "`-h` (human-readable) shows sizes with units like `K`, `M` and `G` instead of raw byte counts. "
   "Together with `-l` you get the permissions, size and date of every file.",
   follow=[("Und sortiert nach Größe?", "And sorted by size?", "ls -lhS",
            "`-S` sortiert nach Dateigröße, die größte Datei steht oben. Mit `ls -lhSr` drehst du die "
            "Reihenfolge um.",
            "`-S` sorts by file size with the largest file at the top. `ls -lhSr` reverses the order.")])

_c("ls_lt",
   ["Wie sortiere ich Dateien nach Änderungsdatum?",
    "neueste dateien zuerst anzeigen",
    "Wie finde ich die zuletzt geänderte Datei in einem Ordner?",
    "ls nach Datum sortieren"],
   ["How do I sort files by modification date?",
    "show newest files first in the terminal",
    "how to find the most recently changed file in a folder"],
   "ls -lt",
   "`-t` sortiert nach Änderungszeit, die neueste Datei steht oben. `ls -ltr` dreht die Reihenfolge um, sodass "
   "die neueste Datei ganz unten direkt über der Eingabezeile erscheint.",
   "`-t` sorts by modification time with the newest file at the top. `ls -ltr` reverses the order, so the newest "
   "file ends up at the bottom, right above your prompt.")

_c("tree",
   ["Wie zeige ich die Ordnerstruktur als Baum an?",
    "gibt es einen befehl der ordner als baum anzeigt",
    "Verzeichnisbaum im Terminal anzeigen",
    "Wie sehe ich alle Unterordner auf einen Blick?"],
   ["How do I display a directory as a tree?",
    "command to show folder structure as a tree",
    "how can i see all subfolders at a glance in the terminal"],
   "tree -L 2",
   "`tree` zeigt Ordner und Dateien als Baum, `-L 2` begrenzt die Tiefe auf zwei Ebenen und `-a` zeigt auch "
   "versteckte Dateien. Falls der Befehl fehlt, installierst du ihn mit `sudo apt install tree`.",
   "`tree` shows folders and files as a tree, `-L 2` limits the depth to two levels and `-a` includes hidden "
   "files. If the command is missing, install it with `sudo apt install tree`.",
   follow=[("Und nur die Ordner?", "And only the directories?", "tree -d",
            "`-d` zeigt nur Ordner und lässt alle Dateien weg; mit `tree -d -L 2` begrenzt du zusätzlich die Tiefe.",
            "`-d` lists directories only and leaves out all files; `tree -d -L 2` also limits the depth.")])

_c("cd",
   ["Wie wechsle ich in einen anderen Ordner?",
    "wie komm ich im terminal in einen ordner rein",
    "cd befehl ordner wechseln"],
   ["How do I change to another directory?",
    "how do i go into a folder in the terminal",
    "cd command change folder"],
   r"""
cd «Projekte§projects»
# «Zurück in den vorherigen Ordner:§Back to the previous folder:» cd -
""",
   "`cd Projekte` wechselt in den Unterordner `Projekte`; absolute Pfade wie `cd /var/log` gehen genauso. "
   "`cd -` springt zurück in den Ordner, in dem du vorher warst.",
   "`cd projects` moves into the subfolder `projects`; absolute paths like `cd /var/log` work the same way. "
   "`cd -` jumps back to the folder you were in before.")

_c("cd_up",
   ["Wie gehe ich einen Ordner nach oben?",
    "eine ebene höher im terminal",
    "Wie komme ich in den übergeordneten Ordner?"],
   ["how to go up one directory in bash",
    "go back one folder in the terminal",
    "How do I move to the parent directory?"],
   "cd ..",
   "`..` steht für den übergeordneten Ordner. Mit `cd ../..` gehst du zwei Ebenen hoch, und `cd -` springt zurück "
   "in den Ordner davor.",
   "`..` stands for the parent directory. `cd ../..` goes up two levels, and `cd -` jumps back to the folder you "
   "came from.")

_c("cd_home",
   ["Wie wechsle ich in mein Home-Verzeichnis?",
    "zurück ins home verzeichnis linux",
    "Wie komme ich schnell in meinen Benutzerordner?"],
   ["How do I get back to my home directory?",
    "cd to home folder",
    "how to return to the home directory in linux"],
   "cd ~",
   "`~` steht für dein Home-Verzeichnis, z. B. `/home/benutzer`. `cd` ganz ohne Argument macht dasselbe.",
   "`~` stands for your home directory, e.g. `/home/user`. Plain `cd` without an argument does the same.")

_c("pwd",
   ["Wie finde ich heraus, in welchem Ordner ich gerade bin?",
    "In welchem Verzeichnis bin ich?",
    "aktuellen pfad anzeigen bash",
    "Wie zeige ich den aktuellen Ordner an?"],
   ["How do I find out which directory I'm in?",
    "show current path in bash",
    "what folder am i in right now"],
   "pwd",
   "`pwd` (print working directory) gibt den vollständigen Pfad des aktuellen Ordners aus, "
   "z. B. `/home/benutzer/projekte`.",
   "`pwd` (print working directory) prints the full path of the current folder, e.g. `/home/user/projects`.")

_c("mkdir",
   ["Wie erstelle ich einen neuen Ordner?",
    "ordner anlegen im terminal",
    "Wie mache ich ein neues Verzeichnis?",
    "Befehl um einen Ordner zu erstellen?"],
   ["How do I create a new folder?",
    "make a directory in the linux terminal",
    "what's the command to create a directory"],
   "mkdir «bilder§images»",
   "`mkdir` legt den Ordner `bilder` im aktuellen Verzeichnis an. Mehrere Ordner gehen auf einmal: `mkdir a b c`.",
   "`mkdir` creates the folder `images` in the current directory. You can create several at once: `mkdir a b c`.",
   follow=[("Und mehrere Ebenen auf einmal?", "And several levels at once?", "mkdir -p «projekt/src/utils§project/src/utils»",
            "`-p` erstellt alle fehlenden übergeordneten Ordner und meldet keinen Fehler, wenn der Ordner schon existiert.",
            "`-p` creates all missing parent folders and doesn't complain if the folder already exists.")])

_c("mkdir_p",
   ["Wie erstelle ich verschachtelte Ordner mit einem Befehl?",
    "mkdir mit unterordnern auf einmal",
    "Wie lege ich einen Ordnerpfad an, auch wenn die Elternordner fehlen?",
    "mkdir -p was macht das"],
   ["How do I create nested directories in one command?",
    "mkdir with parent folders",
    "create a folder path even if the parent folders don't exist",
    "what does mkdir -p do"],
   "mkdir -p «projekt/src/utils§project/src/utils»",
   "`-p` legt alle fehlenden Zwischenordner an und gibt keinen Fehler aus, wenn ein Ordner schon existiert. Mit "
   "geschweiften Klammern geht noch mehr auf einmal: `mkdir -p projekt/{src,tests,docs}`.",
   "`-p` creates all missing intermediate folders and gives no error if a folder already exists. With braces you "
   "can do even more at once: `mkdir -p project/{src,tests,docs}`.")

_c("cp",
   ["Wie kopiere ich eine Datei?",
    "datei kopieren im terminal",
    "Wie mache ich eine Kopie von einer Datei unter neuem Namen?",
    "cp befehl beispiel"],
   ["How do I copy a file?",
    "copy a file in the terminal",
    "how to duplicate a file with a new name in bash"],
   "cp «bericht.txt bericht_kopie.txt§report.txt report_copy.txt»",
   "`cp quelle ziel` kopiert `bericht.txt` nach `bericht_kopie.txt`. Ist das Ziel ein Ordner, landet die Kopie "
   "darin (`cp bericht.txt ~/Dokumente/`); `-i` fragt nach, bevor eine vorhandene Datei überschrieben wird.",
   "`cp source target` copies `report.txt` to `report_copy.txt`. If the target is a folder, the copy goes into it "
   "(`cp report.txt ~/Documents/`); `-i` asks before overwriting an existing file.",
   follow=[("Und wie kopiere ich einen ganzen Ordner?", "And how do I copy a whole folder?",
            "cp -r «projekt projekt_backup§project project_backup»",
            "`-r` kopiert rekursiv mit allen Unterordnern. Mit `cp -a` bleiben zusätzlich Rechte, Zeitstempel und "
            "symbolische Links erhalten.",
            "`-r` copies recursively with all subfolders. `cp -a` additionally preserves permissions, timestamps "
            "and symbolic links.")])

_c("cp_r",
   ["Wie kopiere ich einen Ordner mit allem Inhalt?",
    "ordner kopieren linux",
    "Wie kopiere ich ein Verzeichnis rekursiv?",
    "cp -r ordner"],
   ["How do I copy a folder with all its contents?",
    "copy directory recursively linux",
    "how to copy a whole folder in bash"],
   "cp -r «projekt projekt_backup§project project_backup»",
   "`-r` kopiert den Ordner rekursiv mit allen Unterordnern und Dateien. Existiert `projekt_backup` schon, wird "
   "der Ordner als `projekt_backup/projekt` hineinkopiert; `cp -a` erhält zusätzlich Rechte und Zeitstempel.",
   "`-r` copies the folder recursively with all subfolders and files. If `project_backup` already exists, the "
   "folder is copied into it as `project_backup/project`; `cp -a` also preserves permissions and timestamps.")

_c("mv_rename",
   ["Wie benenne ich eine Datei um?",
    "datei umbenennen bash",
    "Wie ändere ich den Namen einer Datei im Terminal?",
    "umbenennen im terminal geht wie?"],
   ["How do I rename a file?",
    "rename a file in bash",
    "how to change a file name from the terminal"],
   "mv «alt.txt neu.txt§old.txt new.txt»",
   "`mv` benennt `alt.txt` in `neu.txt` um; derselbe Befehl funktioniert auch für Ordner. Vorsicht: Existiert "
   "`neu.txt` schon, wird sie ohne Nachfrage überschrieben, außer du nutzt `mv -i`.",
   "`mv` renames `old.txt` to `new.txt`; the same command works for folders. Careful: if `new.txt` already exists, "
   "it is overwritten without asking unless you use `mv -i`.")

_c("mv_move",
   ["Wie verschiebe ich eine Datei in einen anderen Ordner?",
    "datei verschieben terminal",
    "mv in einen ordner"],
   ["How do I move a file to another folder?",
    "move a file in the linux terminal",
    "mv command move into a directory"],
   "mv «rechnung.pdf ~/Dokumente/§invoice.pdf ~/Documents/»",
   "Ist das Ziel ein Ordner, wird die Datei unter gleichem Namen dorthin verschoben. Mit `mv -i` fragt der Befehl "
   "nach, bevor er eine vorhandene Datei überschreibt.",
   "If the target is a folder, the file is moved there under the same name. With `mv -i` the command asks before "
   "overwriting an existing file.")

_c("mv_move_all",
   ["Wie verschiebe ich alle PDFs in einen Ordner?",
    "alle pdf dateien auf einmal verschieben",
    "Wie verschiebe ich mehrere Dateien mit gleicher Endung?"],
   ["how do i move all pdf files into a folder",
    "move all files with the same extension",
    "move multiple pdfs at once bash"],
   "mv *.pdf «~/Dokumente/§~/Documents/»",
   "`*.pdf` erfasst alle PDF-Dateien im aktuellen Ordner, der Schrägstrich am Ziel zeigt, dass ein Ordner gemeint "
   "ist. Mit `mv -i` fragt der Befehl vor dem Überschreiben nach.",
   "`*.pdf` matches all PDF files in the current folder, and the trailing slash on the target makes clear that it is "
   "a folder. With `mv -i` the command asks before overwriting.")

_c("rm",
   ["Wie lösche ich eine Datei?",
    "datei löschen im terminal",
    "Wie entferne ich eine Datei mit Bash?",
    "rm befehl"],
   ["How do I delete a file?",
    "delete a file in the terminal",
    "how to remove a file with bash"],
   "rm «alt.txt§old.txt»",
   "`rm` löscht die Datei endgültig, es gibt keinen Papierkorb. Mit `rm -i` fragt der Befehl vor jedem Löschen nach.",
   "`rm` deletes the file permanently; there is no trash can. With `rm -i` the command asks before each deletion.",
   follow=[("Und einen ganzen Ordner?", "And a whole folder?", "rm -r «alter_ordner§old_folder»",
            "`-r` löscht den Ordner mit allem Inhalt. `rm -rf` unterdrückt zusätzlich alle Rückfragen, prüfe den "
            "Pfad vorher also genau.",
            "`-r` deletes the folder with everything in it. `rm -rf` also suppresses all prompts, so double-check "
            "the path first.")])

_c("rm_r",
   ["Wie lösche ich einen Ordner mit Inhalt?",
    "ordner löschen der nicht leer ist",
    "Wie entferne ich ein Verzeichnis samt Unterordnern?",
    "rm -r oder rm -rf?"],
   ["How do I delete a folder that isn't empty?",
    "remove a directory with its contents linux",
    "rm -r vs rm -rf?"],
   "rm -r «alter_ordner§old_folder»",
   "`-r` löscht den Ordner rekursiv mit allen Dateien und Unterordnern, endgültig und ohne Papierkorb. `rm -rf` "
   "fragt auch bei schreibgeschützten Dateien nicht nach, nutze es nur bei einem Pfad, bei dem du dir sicher bist; "
   "`rm -ri` fragt bei jedem Eintrag.",
   "`-r` deletes the folder recursively with all files and subfolders, permanently and without a trash can. "
   "`rm -rf` doesn't ask even for write-protected files, so only use it when you're sure about the path; `rm -ri` "
   "asks for every entry.")

_c("rmdir",
   ["Wie lösche ich einen leeren Ordner?",
    "rmdir was macht das",
    "leeres verzeichnis entfernen"],
   ["How do I delete an empty directory?",
    "what does rmdir do",
    "remove an empty folder in bash"],
   "rmdir «leerer_ordner§empty_folder»",
   "`rmdir` löscht nur leere Ordner und bricht sonst mit einer Fehlermeldung ab, das schützt vor versehentlichem "
   "Löschen. Mit `rmdir -p a/b/c` werden auch die dadurch leer gewordenen Elternordner entfernt.",
   "`rmdir` only deletes empty folders and fails with an error otherwise, which protects you from accidental "
   "deletion. `rmdir -p a/b/c` also removes parent folders that become empty.")

_c("touch",
   ["Wie erstelle ich eine leere Datei?",
    "neue datei anlegen terminal",
    "Was macht touch?",
    "Wie lege ich schnell eine Datei an?"],
   ["How do I create an empty file?",
    "what does touch do",
    "create a new file in the terminal"],
   "touch «notizen.txt§notes.txt»",
   "`touch` legt `notizen.txt` leer an, falls sie noch nicht existiert. Gibt es die Datei schon, wird nur ihr "
   "Änderungszeitpunkt auf jetzt gesetzt, der Inhalt bleibt unverändert.",
   "`touch` creates an empty `notes.txt` if it doesn't exist yet. If the file already exists, only its "
   "modification time is set to now and the content stays the same.")

_c("ln_s",
   ["Wie erstelle ich einen symbolischen Link?",
    "symlink anlegen linux",
    "Wie mache ich eine Verknüpfung zu einem Ordner?",
    "ln -s reihenfolge der argumente"],
   ["How do I create a symbolic link?",
    "make a symlink in linux",
    "how to create a shortcut to a folder in the terminal",
    "ln -s argument order"],
   "ln -s «~/projekte/website/build ~/aktuell§~/projects/website/build ~/current»",
   "Zuerst kommt das Ziel, dann der Name des Links: `~/aktuell` zeigt danach auf `~/projekte/website/build`. "
   "`ls -l` zeigt, wohin ein Link zeigt, und `ln -sfn` ersetzt einen bestehenden Link.",
   "The target comes first, then the name of the link: `~/current` then points to `~/projects/website/build`. "
   "`ls -l` shows where a link points, and `ln -sfn` replaces an existing link.")

_c("stat_file",
   ["Wie sehe ich Details zu einer Datei, z. B. wann sie geändert wurde?",
    "größe und änderungsdatum einer datei anzeigen",
    "stat und file – wofür braucht man die?"],
   ["How do I see details about a file, like when it was modified?",
    "show size and modification time of a file",
    "stat command example"],
   r"""
stat «bild.png§image.png»
# «Den Dateityp erkennt file:§file detects the file type:» file «bild.png§image.png»
""",
   "`stat` zeigt Größe, Rechte, Besitzer sowie Zugriffs- und Änderungszeiten. `file` erkennt dagegen den "
   "tatsächlichen Dateityp am Inhalt, unabhängig von der Endung.",
   "`stat` shows size, permissions, owner and the access and modification times. `file`, in contrast, detects the "
   "actual file type from its content, regardless of the extension.")

_c("file_type",
   ["dateityp herausfinden linux",
    "Wie finde ich heraus, was für eine Datei das ist?",
    "Welches Format hat diese Datei wirklich?",
    "file befehl beispiel"],
   ["find out the file type in linux",
    "how can i tell what kind of file this is",
    "what format is this file really"],
   "file «bild.png§image.png»",
   "`file` erkennt den Dateityp am Inhalt, unabhängig von der Endung, und gibt z. B. `PNG image data` aus. "
   "`file -i` zeigt stattdessen den MIME-Typ.",
   "`file` detects the file type from its content, regardless of the extension, and prints e.g. `PNG image data`. "
   "`file -i` shows the MIME type instead.")

_c("basename",
   ["Wie bekomme ich nur den Dateinamen aus einem Pfad?",
    "dateiname ohne pfad ausgeben bash",
    "basename befehl beispiel"],
   ["How do I get just the file name from a path?",
    "strip the directory from a path in bash",
    "basename command example"],
   r"""
basename /home/«benutzer/fotos/urlaub.jpg§user/photos/holiday.jpg»
# «Auch ohne Endung:§Without the extension, too:» basename /home/«benutzer/fotos/urlaub.jpg§user/photos/holiday.jpg» .jpg
""",
   "`basename` schneidet den Ordnerteil ab und gibt nur `urlaub.jpg` aus. Mit einer Endung als zweitem Argument "
   "entfernt es auch diese, das Ergebnis ist dann `urlaub`.",
   "`basename` cuts off the folder part and prints only `holiday.jpg`. With an extension as the second argument it "
   "removes that too, so the result is `holiday`.")

_c("basename_dirname",
   ["basename und dirname erklärt",
    "Wie trenne ich Ordner und Dateiname eines Pfads in Bash?",
    "ordner und dateiname aus einem pfad holen"],
   ["basename and dirname explained",
    "split a path into directory and file name in bash",
    "get folder and file name from a path separately"],
   r"""
dirname /home/«benutzer/fotos/urlaub.jpg§user/photos/holiday.jpg»
basename /home/«benutzer/fotos/urlaub.jpg§user/photos/holiday.jpg»
""",
   "`dirname` gibt den Ordner `/home/benutzer/fotos` aus, `basename` den Dateinamen `urlaub.jpg`. In Variablen "
   "speicherst du beides mit `$(dirname \"$pfad\")` und `$(basename \"$pfad\")`.",
   "`dirname` prints the folder `/home/user/photos` and `basename` the file name `holiday.jpg`. Store both in "
   "variables with `$(dirname \"$path\")` and `$(basename \"$path\")`.")

_c("realpath",
   ["Wie bekomme ich den absoluten Pfad einer Datei?",
    "vollständigen pfad einer datei anzeigen",
    "realpath was ist das"],
   ["How do I get the absolute path of a file?",
    "show the full path of a file in bash",
    "what is realpath"],
   "realpath «notizen.txt§notes.txt»",
   "`realpath` gibt den vollständigen Pfad ab `/` aus und löst dabei symbolische Links und `..` auf. "
   "`readlink -f` liefert dasselbe Ergebnis.",
   "`realpath` prints the full path starting at `/` and resolves symbolic links and `..` along the way. "
   "`readlink -f` gives the same result.")

_c("empty_dir",
   ["Wie lösche ich alle Dateien in einem Ordner, aber nicht den Ordner selbst?",
    "ordner leeren ohne ihn zu löschen",
    "inhalt eines verzeichnisses löschen inklusive versteckter dateien"],
   ["How do I delete everything inside a folder but keep the folder?",
    "empty a directory without deleting it",
    "delete the contents of a folder including hidden files"],
   "find «ordner§folder» -mindepth 1 -delete",
   "`-mindepth 1` schließt den Ordner selbst aus, sodass nur sein Inhalt gelöscht wird, auch versteckte Dateien. "
   "`rm -r ordner/*` würde versteckte Dateien dagegen übersehen; teste vorher mit `find ordner -mindepth 1` ohne "
   "`-delete`.",
   "`-mindepth 1` excludes the folder itself, so only its contents are deleted, hidden files included. "
   "`rm -r folder/*` would miss hidden files; check first with `find folder -mindepth 1` without `-delete`.")

# ============================================================================ Inhalte von Dateien
_kat("inhalte")

_c("cat",
   ["Wie zeige ich den Inhalt einer Datei an?",
    "datei im terminal anzeigen",
    "Was macht cat?",
    "Wie lese ich eine Textdatei in der Shell?"],
   ["How do I show the contents of a file?",
    "print a file in the terminal",
    "what does cat do"],
   "cat «notizen.txt§notes.txt»",
   "`cat` gibt die ganze Datei auf einmal aus, das passt für kurze Dateien. Für lange Dateien ist `less` besser.",
   "`cat` prints the whole file at once, which is fine for short files. For long files, `less` is the better choice.",
   follow=[("Und mit Zeilennummern?", "And with line numbers?", "cat -n «notizen.txt§notes.txt»",
            "`-n` nummeriert alle Zeilen; `nl` macht das ähnlich, zählt Leerzeilen aber standardmäßig nicht mit.",
            "`-n` numbers every line; `nl` does something similar but skips empty lines by default.")])

_c("cat_concat",
   ["Wie füge ich mehrere Dateien zu einer zusammen?",
    "dateien zusammenfügen bash",
    "Wie hänge ich zwei Textdateien aneinander?"],
   ["How do I combine several files into one?",
    "concatenate files in bash",
    "merge two text files into one"],
   "cat «teil1.txt teil2.txt teil3.txt > gesamt.txt§part1.txt part2.txt part3.txt > combined.txt»",
   "`cat` gibt die Dateien nacheinander aus, und `>` schreibt das Ergebnis nach `gesamt.txt`. Die Zieldatei darf "
   "keine der Eingabedateien sein, weil `>` sie vor dem Lesen leert.",
   "`cat` prints the files one after another, and `>` writes the result to `combined.txt`. The output file must "
   "not be one of the input files, because `>` empties it before it is read.")

_c("less",
   ["Wie lese ich eine lange Datei seitenweise?",
    "less wie beende ich das",
    "Wie suche ich in less nach einem Wort?",
    "lange logdatei durchblättern"],
   ["How do I read a long file page by page?",
    "how do i quit less",
    "how to search inside less",
    "scroll through a long log file in the terminal"],
   "less /var/log/syslog",
   "Mit Leertaste und `b` blätterst du vor und zurück, `/wort` sucht vorwärts, `n` springt zum nächsten Treffer "
   "und `q` beendet `less`. `G` springt ans Ende, `g` an den Anfang.",
   "Space and `b` page forward and back, `/word` searches forward, `n` jumps to the next match and `q` quits "
   "`less`. `G` jumps to the end and `g` to the beginning.")

_c("head",
   ["Wie zeige ich nur die ersten Zeilen einer Datei an?",
    "erste 20 zeilen einer datei",
    "head -n wie geht das",
    "Wie sehe ich den Anfang einer großen Datei?"],
   ["How do I show only the first lines of a file?",
    "first 20 lines of a file bash",
    "how to use head -n"],
   "head -n 20 «daten.csv§data.csv»",
   "`head -n 20` zeigt die ersten 20 Zeilen, ohne `-n` sind es 10. Mit `head -c 100` bekommst du stattdessen die "
   "ersten 100 Bytes.",
   "`head -n 20` shows the first 20 lines; without `-n` it shows 10. `head -c 100` gives you the first 100 bytes "
   "instead.",
   follow=[("Und die letzten Zeilen?", "And the last lines?", "tail -n 20 «daten.csv§data.csv»",
            "`tail` funktioniert genauso, nur vom Ende der Datei aus; ohne `-n` zeigt es die letzten 10 Zeilen.",
            "`tail` works the same way, just from the end of the file; without `-n` it shows the last 10 lines.")])

_c("tail",
   ["Wie zeige ich die letzten Zeilen einer Datei an?",
    "letzte 50 zeilen vom log anzeigen",
    "tail -n beispiel",
    "Wie sehe ich das Ende einer großen Datei?"],
   ["How do I show the last lines of a file?",
    "last 50 lines of a log file",
    "tail -n example"],
   "tail -n 50 app.log",
   "`tail -n 50` zeigt die letzten 50 Zeilen, ohne Option sind es 10. `tail -n +2` gibt dagegen alles ab Zeile 2 "
   "aus, praktisch zum Weglassen einer Kopfzeile.",
   "`tail -n 50` shows the last 50 lines; without an option it shows 10. `tail -n +2`, on the other hand, prints "
   "everything from line 2 on, which is handy for skipping a header line.",
   follow=[("Und wie verfolge ich neue Zeilen live?", "And how do I follow new lines live?", "tail -f app.log",
            "`-f` bleibt offen und zeigt neue Zeilen, sobald sie geschrieben werden; Strg+C beendet das. "
            "`tail -F` folgt der Datei auch dann, wenn sie rotiert und neu angelegt wird.",
            "`-f` keeps running and prints new lines as soon as they are written; Ctrl+C stops it. `tail -F` keeps "
            "following even when the file is rotated and recreated.")])

_c("tail_f",
   ["Wie verfolge ich eine Logdatei live?",
    "log in echtzeit anschauen",
    "tail -f was macht das",
    "Wie sehe ich neue Zeilen in einer Datei, sobald sie dazukommen?"],
   ["How do I follow a log file in real time?",
    "watch a log live in the terminal",
    "what does tail -f do"],
   "tail -f /var/log/syslog",
   "`-f` (follow) zeigt die letzten Zeilen und danach jede neue Zeile sofort an; Strg+C beendet die Anzeige. "
   "`tail -F` funktioniert auch, wenn die Logdatei rotiert wird.",
   "`-f` (follow) shows the last lines and then every new line immediately; Ctrl+C stops it. `tail -F` also works "
   "when the log file gets rotated.",
   follow=[("Und nur Zeilen mit „error“?", 'And only lines containing "error"?',
            "tail -f /var/log/syslog | grep --line-buffered -i error",
            "`grep -i` filtert ohne Rücksicht auf Groß- und Kleinschreibung, `--line-buffered` gibt jeden Treffer "
            "sofort weiter, wichtig, wenn du die Ausgabe noch weiterleitest.",
            "`grep -i` filters case-insensitively, and `--line-buffered` passes on every match immediately, which "
            "matters if you pipe the output further.")])

_c("wc",
   ["Wie zähle ich die Zeilen einer Datei?",
    "anzahl zeilen in datei bash",
    "wc -l was macht das",
    "Wie viele Zeilen hat meine Datei?"],
   ["How do I count the lines in a file?",
    "number of lines in a file bash",
    "what does wc -l do"],
   "wc -l «daten.txt§data.txt»",
   "`wc -l` zählt die Zeilen und gibt die Zahl zusammen mit dem Dateinamen aus; `wc -l < daten.txt` liefert nur "
   "die Zahl. `-w` zählt Wörter, `-c` Bytes und `-m` Zeichen.",
   "`wc -l` counts the lines and prints the number together with the file name; `wc -l < data.txt` prints only "
   "the number. `-w` counts words, `-c` bytes and `-m` characters.",
   follow=[("Und die Wörter?", "And the words?", "wc -w «daten.txt§data.txt»",
            "`-w` zählt Wörter, also durch Leerraum getrennte Zeichenfolgen. Ohne Option gibt `wc` Zeilen, Wörter "
            "und Bytes zusammen aus.",
            "`-w` counts words, i.e. sequences separated by whitespace. Without an option, `wc` prints lines, words "
            "and bytes together.")])

_c("sort",
   ["Wie sortiere ich die Zeilen einer Datei?",
    "zeilen alphabetisch sortieren bash",
    "sort befehl optionen"],
   ["How do I sort the lines of a file?",
    "sort lines alphabetically bash",
    "sort a text file from a to z"],
   r"""
sort «namen.txt§names.txt»
# «Rückwärts:§In reverse order:» sort -r «namen.txt§names.txt»
""",
   "`sort` gibt die Zeilen alphabetisch sortiert aus, die Datei selbst bleibt unverändert. `-r` dreht die "
   "Reihenfolge um, `-n` sortiert nach Zahlenwert und `sort -t ',' -k 2,2` nach der zweiten Spalte einer CSV.",
   "`sort` prints the lines in alphabetical order; the file itself stays unchanged. `-r` reverses the order, `-n` "
   "sorts by numeric value and `sort -t ',' -k 2,2` by the second column of a CSV file.",
   follow=[("Und ohne Unterschied zwischen Groß- und Kleinbuchstaben?", "And ignoring upper and lower case?",
            "sort -f «namen.txt§names.txt»",
            "`-f` behandelt Groß- und Kleinbuchstaben gleich; ob sie ohne `-f` getrennt einsortiert werden, hängt von "
            "der Spracheinstellung ab.",
            "`-f` treats upper and lower case alike; whether they are grouped separately without `-f` depends on your "
            "locale settings.")])

_c("sort_numbers",
   ["Wie sortiere ich Zahlen richtig mit sort?",
    "zahlen numerisch sortieren linux",
    "Warum kommt bei sort die 10 vor der 9?"],
   ["how to sort numbers correctly with sort",
    "sort numerically in bash",
    "why does sort put 10 before 9"],
   "sort -n «zahlen.txt§numbers.txt»",
   "`-n` vergleicht die Zeilen als Zahlen. Ohne `-n` wird zeichenweise sortiert, deshalb käme `10` vor `9`.",
   "`-n` compares the lines as numbers. Without `-n` they are sorted character by character, which is why `10` "
   "would come before `9`.",
   follow=[("Und numerisch absteigend?", "And numerically descending?", "sort -nr «zahlen.txt§numbers.txt»",
            "`-n` vergleicht Zahlenwerte, `-r` kehrt die Reihenfolge um, die größte Zahl steht dann oben.",
            "`-n` compares numeric values and `-r` reverses the order, so the largest number ends up on top.")])

_c("sort_u",
   ["Wie entferne ich doppelte Zeilen aus einer Datei?",
    "duplikate entfernen bash",
    "Wie bekomme ich jede Zeile nur einmal?",
    "doppelte einträge löschen linux"],
   ["How do I remove duplicate lines from a file?",
    "remove duplicates bash",
    "how to get each line only once"],
   "sort -u «liste.txt > liste_ohne_doppelte.txt§list.txt > list_unique.txt»",
   "`sort -u` sortiert und behält jede Zeile nur einmal, das entspricht `sort liste.txt | uniq`. Soll die "
   "ursprüngliche Reihenfolge erhalten bleiben, nimm `awk '!seen[$0]++' liste.txt`.",
   "`sort -u` sorts and keeps each line only once, the same as `sort list.txt | uniq`. To keep the original order, "
   "use `awk '!seen[$0]++' list.txt`.")

_c("uniq_c",
   ["Wie zähle ich, wie oft jede Zeile vorkommt?",
    "häufigkeit von zeilen zählen",
    "uniq -c beispiel",
    "Welche Einträge kommen in meiner Liste am häufigsten vor?"],
   ["How do I count how often each line occurs?",
    "count occurrences of each line bash",
    "uniq -c example",
    "find the most common entries in a list"],
   "sort «zugriffe.txt§access.txt» | uniq -c | sort -nr",
   "`uniq -c` zählt nur direkt aufeinanderfolgende gleiche Zeilen, deshalb wird vorher sortiert. Das abschließende "
   "`sort -nr` stellt die häufigsten Einträge nach oben; mit `| head` siehst du nur die ersten zehn.",
   "`uniq -c` only counts identical lines that are next to each other, which is why the input is sorted first. "
   "The final `sort -nr` puts the most frequent entries on top; add `| head` to see only the top ten.")

_c("cut",
   ["Wie hole ich eine bestimmte Spalte aus einer CSV-Datei?",
    "spalte aus csv ausschneiden",
    "cut -d -f erklärt",
    "Wie bekomme ich nur die zweite Spalte?"],
   ["How do I extract a specific column from a CSV file?",
    "get the second column of a csv in bash",
    "cut -d -f explained"],
   "cut -d ',' -f 2 «kunden.csv§customers.csv»",
   "`-d ','` legt das Trennzeichen fest, `-f 2` wählt die zweite Spalte; mehrere gehen mit `-f 1,3` oder `-f 2-4`. "
   "Enthalten Felder selbst Kommas in Anführungszeichen, ist `cut` zu einfach, dann hilft ein CSV-Werkzeug oder Python.",
   "`-d ','` sets the delimiter and `-f 2` selects the second column; use `-f 1,3` or `-f 2-4` for several. If "
   "fields contain quoted commas themselves, `cut` is too simple and a CSV tool or Python is the better choice.")

_c("tr_case",
   ["Wie wandle ich Text in Großbuchstaben um?",
    "kleinbuchstaben in großbuchstaben bash",
    "Was macht tr?"],
   ["How do I convert text to uppercase?",
    "lowercase to uppercase in bash",
    "what does tr do"],
   r"""
tr '[:lower:]' '[:upper:]' < text.txt
# «Umgekehrt in Kleinbuchstaben:§The other way round, to lowercase:» tr '[:upper:]' '[:lower:]' < text.txt
""",
   "`tr` ersetzt Zeichen aus der ersten Menge durch die entsprechenden der zweiten und liest nur von der "
   "Standardeingabe, daher `<` oder eine Pipe. Umlaute wandelt GNU `tr` nicht zuverlässig um; für Variablen geht "
   "in Bash auch `${text^^}`.",
   "`tr` replaces characters from the first set with the matching ones from the second and only reads standard "
   "input, hence `<` or a pipe. GNU `tr` works byte by byte, so non-ASCII letters may not convert; for variables, "
   "bash also offers `${text^^}`.")

_c("tr_lower",
   ["Text in Kleinbuchstaben umwandeln",
    "großbuchstaben in kleinbuchstaben bash",
    "Wie mache ich aus Großbuchstaben kleine?"],
   ["convert text to lowercase in bash",
    "uppercase to lowercase linux",
    "How do I turn text into lowercase?"],
   "tr '[:upper:]' '[:lower:]' < text.txt",
   "`tr` ersetzt jeden Großbuchstaben durch den passenden Kleinbuchstaben und liest dafür von der "
   "Standardeingabe. Für eine Variable geht in Bash auch `${text,,}`.",
   "`tr` replaces every uppercase letter with the matching lowercase one and reads from standard input. For a "
   "variable, bash also offers `${text,,}`.")

_c("tr_crlf",
   ["Wie entferne ich Windows-Zeilenumbrüche aus einer Datei?",
    "^M am zeilenende entfernen",
    "Mein Skript läuft nicht wegen \\r – wie behebe ich das?",
    "Windows-Zeilenenden in Linux-Zeilenenden umwandeln"],
   ["How do I remove Windows line endings from a file?",
    "remove ^M at the end of lines",
    "my script fails because of \\r, how do i fix it"],
   r"""
sed -i 's/\r$//' «skript.sh§script.sh»
# «Oder eine bereinigte Kopie schreiben:§Or write a cleaned copy instead:» tr -d '\r' < «windows.txt > linux.txt§windows.txt > unix.txt»
""",
   "Windows setzt an jedes Zeilenende zusätzlich ein Wagenrücklauf-Zeichen (`\\r`); `sed -i` entfernt es direkt in "
   "der Datei. `tr -d '\\r'` schreibt stattdessen eine bereinigte Kopie, und das Werkzeug `dos2unix` erledigt "
   "dasselbe.",
   "Windows adds an extra carriage return (`\\r`) to every line ending; `sed -i` removes it directly in the file. "
   "`tr -d '\\r'` writes a cleaned copy instead, and the `dos2unix` tool does the same.")

_c("diff",
   ["Wie vergleiche ich zwei Dateien?",
    "unterschiede zwischen zwei dateien anzeigen",
    "diff befehl beispiel",
    "Was hat sich zwischen zwei Versionen einer Datei geändert?"],
   ["How do I compare two files?",
    "show differences between two files",
    "diff command example"],
   "diff -u «alt.txt neu.txt§old.txt new.txt»",
   "`diff` zeigt die unterschiedlichen Zeilen, `-u` im übersichtlichen Unified-Format mit `-` für entfernte und `+` "
   "für neue Zeilen. Keine Ausgabe und Exit-Code 0 bedeuten, dass die Dateien gleich sind; `diff -q` meldet nur, "
   "ob sie sich unterscheiden.",
   "`diff` shows the lines that differ, and `-u` uses the readable unified format with `-` for removed and `+` for "
   "added lines. No output and exit code 0 mean the files are identical; `diff -q` only reports whether they differ.",
   follow=[("Und ganze Ordner vergleichen?", "And compare whole folders?",
            "diff -r «ordner_alt ordner_neu§folder_old folder_new»",
            "`-r` vergleicht rekursiv alle Dateien in beiden Ordnern; mit zusätzlichem `-q` siehst du nur, welche "
            "Dateien sich unterscheiden oder fehlen.",
            "`-r` recursively compares all files in both folders; add `-q` to see only which files differ or are "
            "missing.")])

_c("sed_replace",
   ["Wie ersetze ich ein Wort in einer Datei?",
    "text in datei ersetzen bash",
    "sed suchen und ersetzen",
    "Wie ändere ich alle Vorkommen eines Wortes in einer Datei?"],
   ["How do I replace a word in a file?",
    "find and replace in a file bash",
    "sed search and replace",
    "change every occurrence of a word in a file"],
   "sed -i 's/«alt/neu/g' datei.txt§old/new/g' file.txt»",
   "`s/alt/neu/g` ersetzt jedes Vorkommen von `alt` durch `neu`, ohne `g` nur das erste pro Zeile; `-i` ändert die "
   "Datei direkt. Mit `-i.bak` legt `sed` vorher eine Sicherung an, ohne `-i` siehst du das Ergebnis nur in der Ausgabe. "
   "Nur ganze Wörter ersetzt `sed -i 's/\\<alt\\>/neu/g' datei.txt` (GNU sed); unter macOS braucht `-i` ein leeres "
   "Argument: `sed -i '' 's/alt/neu/g' datei.txt`.",
   "`s/old/new/g` replaces every occurrence of `old` with `new`, without `g` only the first one per line; `-i` "
   "edits the file in place. `-i.bak` makes a backup first, and without `-i` you only see the result as output. "
   "To replace whole words only, use `sed -i 's/\\<old\\>/new/g' file.txt` (GNU sed); on macOS, `-i` needs an "
   "empty argument: `sed -i '' 's/old/new/g' file.txt`.")

_c("awk",
   ["Wie gebe ich mit awk eine Spalte aus?",
    "awk erste spalte ausgeben",
    "awk beispiel für anfänger"],
   ["How do I print a column with awk?",
    "awk print first column",
    "awk example for beginners"],
   "awk '{print $1}' «datei.txt§file.txt»",
   "awk teilt jede Zeile standardmäßig an Leerzeichen; `$1` ist die erste Spalte, `$2` die zweite und `$0` die ganze "
   "Zeile. Mit `-F ','` trennst du stattdessen am Komma, z. B. bei CSV-Dateien.",
   "By default awk splits each line on whitespace; `$1` is the first column, `$2` the second and `$0` the whole "
   "line. `-F ','` splits on commas instead, e.g. for CSV files.")

_c("awk_sum",
   ["Wie summiere ich eine Spalte mit Zahlen in Bash?",
    "spalte mit awk aufaddieren",
    "summe einer csv spalte im terminal berechnen"],
   ["how to sum a column of numbers in bash",
    "add up a column with awk",
    "total of a csv column in the terminal"],
   "awk -F ',' '{«summe§total» += $3} END {print «summe§total»}' «umsatz.csv§sales.csv»",
   "`-F ','` trennt am Komma, für jede Zeile wird die dritte Spalte addiert, und der `END`-Block gibt am Schluss die "
   "Summe aus. Eine Kopfzeile zählt als 0, weil Text beim Rechnen den Wert 0 hat.",
   "`-F ','` splits at commas, the third column of every line is added, and the `END` block prints the total. A "
   "header line counts as 0, because text has the value 0 in arithmetic.")

_c("sed_lines",
   ["Wie zeige ich bestimmte Zeilen einer Datei an, z. B. 10 bis 20?",
    "zeile 10 bis 20 ausgeben",
    "Wie gebe ich einen Zeilenbereich aus?"],
   ["How do I print specific lines of a file, e.g. 10 to 20?",
    "print lines 10-20 bash",
    "show a range of lines from a file"],
   "sed -n '10,20p' «datei.txt§file.txt»",
   "`-n` unterdrückt die normale Ausgabe, und `p` gibt nur den angegebenen Bereich aus, hier die Zeilen 10 bis 20.",
   "`-n` suppresses the normal output and `p` prints only the given range, here lines 10 to 20.")

_c("sed_line",
   ["Wie gebe ich nur eine bestimmte Zeile aus?",
    "zeile 5 einer datei anzeigen",
    "einzelne zeile mit sed ausgeben"],
   ["show only one specific line of a file",
    "print line 5 of a file",
    "How do I output a single line by its number?"],
   "sed -n '5p' «datei.txt§file.txt»",
   "`-n` unterdrückt die normale Ausgabe, und `5p` gibt genau Zeile 5 aus. Für die letzte Zeile schreibst du "
   "`'$p'`.",
   "`-n` suppresses the normal output and `5p` prints exactly line 5. For the last line, use `'$p'`.")

_c("truncate",
   ["Wie leere ich eine Datei, ohne sie zu löschen?",
    "inhalt einer datei löschen aber datei behalten",
    "logdatei leeren bash"],
   ["How do I empty a file without deleting it?",
    "clear the contents of a file but keep it",
    "truncate a log file bash"],
   r"""
: > app.log
# «Oder:§Or:» truncate -s 0 app.log
""",
   "`: > app.log` kürzt die Datei auf 0 Bytes, Name und Rechte bleiben erhalten; `:` ist ein Befehl, der nichts tut. "
   "`truncate -s 0 app.log` macht dasselbe und ist etwas deutlicher lesbar.",
   "`: > app.log` truncates the file to 0 bytes while keeping its name and permissions; `:` is a command that does "
   "nothing. `truncate -s 0 app.log` does the same and is a bit more explicit.")

_c("grep",
   ["Wie suche ich ein Wort in einer Datei?",
    "text in datei finden bash",
    "grep beispiel",
    "Wie finde ich alle Zeilen, die ein bestimmtes Wort enthalten?"],
   ["How do I search for a word in a file?",
    "find text in a file bash",
    "grep example",
    "show all lines containing a word"],
   'grep "«Rechnung§invoice»" «notizen.txt§notes.txt»',
   "`grep` gibt alle Zeilen aus, die den Suchbegriff enthalten, und unterscheidet dabei Groß- und Kleinschreibung. "
   "Wichtige Optionen: `-i` ignoriert die Schreibweise, `-n` zeigt Zeilennummern und `-w` findet nur ganze Wörter.",
   "`grep` prints every line that contains the search term and is case-sensitive. Useful options: `-i` ignores "
   "case, `-n` shows line numbers and `-w` matches whole words only.",
   follow=[("Und rekursiv in allen Dateien eines Ordners?", "And recursively in all files of a folder?",
            'grep -rn "«Rechnung§invoice»" .',
            "`-r` durchsucht alle Dateien ab dem aktuellen Ordner, `-n` zeigt zu jedem Treffer Datei und Zeilennummer.",
            "`-r` searches all files below the current folder and `-n` shows the file and line number of every match.")])

# ============================================================================ Suchen
_kat("suche")

_c("find_name",
   ["Wie finde ich alle .txt-Dateien in einem Ordner und seinen Unterordnern?",
    "alle textdateien rekursiv suchen",
    "find -name beispiel"],
   ["How do I find all .txt files in a folder and its subfolders?",
    "find all txt files recursively",
    "find -name example"],
   'find . -name "*.txt"',
   "`find .` sucht ab dem aktuellen Ordner rekursiv; das Muster gehört in Anführungszeichen, damit die Shell `*` "
   "nicht vorher selbst ersetzt.",
   "`find .` searches recursively from the current folder; quote the pattern so the shell doesn't expand `*` itself.",
   follow=[("Und ohne auf Groß- und Kleinschreibung zu achten?", "And case-insensitive?", 'find . -iname "*.txt"',
            "`-iname` funktioniert wie `-name`, ignoriert aber Groß- und Kleinschreibung, findet also auch `NOTIZ.TXT`.",
            "`-iname` works like `-name` but ignores case, so it also finds `NOTES.TXT`.")])

_c("find_file",
   ["datei nach namen suchen linux",
    "Wo liegt die Datei config.yaml?",
    "Wie finde ich eine Datei, wenn ich nur den Namen kenne?"],
   ["search for a file by name linux",
    "where is the file config.yaml",
    "find a file when i only know its name"],
   'find / -name "config.yaml" 2>/dev/null',
   "`find /` durchsucht das ganze System nach genau diesem Namen, `2>/dev/null` blendet Meldungen über Ordner ohne "
   "Leserechte aus. Mit `find ~` suchst du nur in deinem Home-Verzeichnis, das geht viel schneller.",
   "`find /` searches the whole system for exactly this name, and `2>/dev/null` hides messages about folders you "
   "can't read. `find ~` only searches your home directory, which is much faster.")

_c("find_type",
   ["Wie finde ich nur Ordner mit find?",
    "nur verzeichnisse suchen",
    "find -type d und -type f – was ist der Unterschied?"],
   ["How do I find only directories with find?",
    "search only folders linux",
    "find -type d vs -type f"],
   r"""
find . -type d -name "test*"
# «Zum Vergleich nur Dateien:§For comparison, files only:» find . -type f -name "*.py"
""",
   "`-type d` beschränkt die Suche auf Ordner, `-type f` auf normale Dateien und `-type l` auf symbolische Links. "
   "Die erste Zeile findet alle Ordner, deren Name mit `test` beginnt; die auskommentierte sucht Python-Dateien.",
   "`-type d` limits the search to directories, `-type f` to regular files and `-type l` to symbolic links. The "
   "first line finds all folders whose name starts with `test`; the commented one searches for Python files.")

_c("find_mtime",
   ["Wie finde ich Dateien, die in den letzten 7 Tagen geändert wurden?",
    "kürzlich geänderte dateien finden",
    "find -mtime erklärt",
    "dateien der letzten woche finden"],
   ["How do I find files modified in the last 7 days?",
    "find recently changed files",
    "find -mtime explained"],
   "find . -type f -mtime -7",
   "`-mtime -7` findet Dateien, die vor weniger als 7 Tagen geändert wurden. `-mtime +30` findet Dateien, die "
   "mindestens 31 volle Tage alt sind, weil find angefangene Tage abschneidet; für „älter als 30 Tage“ nimmst du "
   "`-mtime +29`. Für Minuten gibt es `-mmin`, z. B. `-mmin -60` für die letzte Stunde.",
   "`-mtime -7` finds files modified less than 7 days ago. `-mtime +30` finds files that are at least 31 full days "
   "old, because find drops partial days; for \"older than 30 days\" use `-mtime +29`. For minutes there is "
   "`-mmin`, e.g. `-mmin -60` for the last hour.",
   follow=[("Und Dateien, die älter als 30 Tage sind?", "And files older than 30 days?", "find . -type f -mtime +29",
            "`+29` heißt: mindestens 30 volle Tage alt (find schneidet angefangene Tage ab). Zum Löschen hängst du "
            "`-delete` an, prüfe die Liste aber vorher ohne.",
            "`+29` means at least 30 full days old (find drops partial days). To delete them, append `-delete`, but "
            "check the list without it first.")])

_c("find_size",
   ["Wie finde ich große Dateien über 100 MB?",
    "große dateien finden linux",
    "find nach dateigröße",
    "Was frisst meinen Speicherplatz? Große Dateien suchen"],
   ["How do I find files larger than 100 MB?",
    "find big files linux",
    "find by file size"],
   "find . -type f -size +100M",
   "`-size +100M` findet Dateien größer als 100 MiB; Einheiten sind `c` (Bytes), `k`, `M` und `G`. Achtung: find "
   "rundet auf ganze Einheiten auf, `-size -1k` trifft daher nur leere Dateien, für kleiner als 1 KiB nimmst du "
   "`-size -1024c`. Für das ganze System nimmst du `/` als Startpunkt, dazu `sudo` und `2>/dev/null` gegen "
   "Fehlermeldungen.",
   "`-size +100M` finds files larger than 100 MiB; the units are `c` (bytes), `k`, `M` and `G`. Note that find "
   "rounds up to whole units, so `-size -1k` only matches empty files; use `-size -1024c` for files under 1 KiB. "
   "For the whole system, start at `/` and use `sudo` plus `2>/dev/null` to hide error messages.",
   follow=[("Und nach Größe sortiert mit Angabe?", "And sorted by size, with the size shown?",
            "find . -type f -size +100M -exec du -h {} + | sort -rh",
            "`du -h` zeigt die Größe jeder gefundenen Datei, `sort -rh` sortiert die lesbaren Angaben absteigend.",
            "`du -h` prints the size of every file found, and `sort -rh` sorts the human-readable sizes in "
            "descending order.")])

_c("find_delete",
   ["Wie lösche ich alle .tmp-Dateien in allen Unterordnern?",
    "dateien mit bestimmter endung rekursiv löschen",
    "find mit -delete"],
   ["How do I delete all .tmp files in all subfolders?",
    "recursively delete files with an extension",
    "find with -delete"],
   r"""
find . -type f -name "*.tmp"
find . -type f -name "*.tmp" -delete
""",
   "Führe den Befehl zuerst ohne `-delete` aus, um zu sehen, was gelöscht würde, und hänge `-delete` erst dann ans "
   "Ende an. Steht `-delete` vor `-name`, löscht `find` alles im Ordner.",
   "Run the command without `-delete` first to see what would be deleted, then add `-delete` at the end. If "
   "`-delete` comes before `-name`, `find` deletes everything in the folder.")

_c("find_exec",
   ["Wie führe ich einen Befehl für jede gefundene Datei aus?",
    "find -exec erklärt",
    "find mit exec und geschweiften klammern"],
   ["How do I run a command on every file find returns?",
    "find -exec explained",
    "what does {} \\; mean in find"],
   r"""
find . -name "*.log" -exec wc -l {} \;
# «Viele Dateien in einem Aufruf:§Many files in one call:» find . -name "*.log" -exec wc -l {} +
""",
   "`{}` steht für die gefundene Datei; `\\;` startet den Befehl (hier `wc -l`, also Zeilen zählen) für jede Datei "
   "einzeln, `+` übergibt viele Dateien auf einmal und ist schneller.",
   "`{}` stands for the file found; `\\;` runs the command (here `wc -l`, counting lines) once per file, while `+` "
   "passes many files at once and is faster.")

_c("find_empty",
   ["Wie finde ich leere Dateien und Ordner?",
    "leere dateien suchen linux",
    "find -empty was macht das"],
   ["How do I find empty files and folders?",
    "list empty files linux",
    "what does find -empty do"],
   r"""
find . -empty
# «Nur leere Dateien:§Empty files only:» find . -type f -empty
# «Nur leere Ordner:§Empty folders only:» find . -type d -empty
""",
   "`-empty` passt auf Dateien mit 0 Bytes und auf Ordner ohne Inhalt; `-type f` bzw. `-type d` grenzt auf eine "
   "Sorte ein.",
   "`-empty` matches files with 0 bytes and folders without any content; `-type f` or `-type d` narrows the search "
   "to one of them.")

_c("delete_empty_dirs",
   ["leere ordner löschen linux",
    "Wie lösche ich alle leeren Unterordner?",
    "leere verzeichnisse rekursiv entfernen"],
   ["delete empty directories linux",
    "How do I remove all empty subfolders?",
    "recursively delete empty folders"],
   r"""
find . -mindepth 1 -type d -empty
find . -mindepth 1 -type d -empty -delete
""",
   "Die erste Zeile zeigt nur, welche Ordner leer sind; die zweite löscht sie mit `-delete`, auch solche, die erst "
   "dadurch leer werden. `-mindepth 1` schützt den Startordner selbst.",
   "The first line only lists which folders are empty; the second deletes them with `-delete`, including ones that "
   "only become empty during the run. `-mindepth 1` protects the starting folder itself.")

_c("grep_r",
   ["Wie durchsuche ich alle Dateien in einem Ordner nach einem Text?",
    "text in allen dateien suchen rekursiv",
    "grep -r beispiel",
    "In welcher Datei steht das Wort TODO?"],
   ["How do I search all files in a folder for some text?",
    "search text in all files recursively",
    "grep -r example",
    "which file contains the word TODO"],
   'grep -rn "TODO" .',
   "`-r` durchsucht rekursiv alle Dateien ab dem aktuellen Ordner, `-n` zeigt die Zeilennummer zu jedem Treffer. "
   "Mit `--include='*.py'` beschränkst du die Suche auf Python-Dateien.",
   "`-r` recursively searches all files from the current folder and `-n` shows the line number of each match. "
   "`--include='*.py'` limits the search to Python files.",
   follow=[("Und nur die Dateinamen?", "And only the file names?", 'grep -rl "TODO" .',
            "`-l` gibt jede Datei mit mindestens einem Treffer genau einmal aus, ohne die Zeilen selbst.",
            "`-l` lists each file with at least one match exactly once, without the matching lines.")])

_c("grep_i",
   ["Wie suche ich mit grep, ohne auf Groß- und Kleinschreibung zu achten?",
    "grep ohne groß kleinschreibung",
    "grep groß- und kleinschreibung ignorieren"],
   ["How do I make grep ignore upper and lower case?",
    "grep case insensitive",
    "case-insensitive search with grep"],
   'grep -i "«warnung§warning»" app.log',
   "`-i` findet `Warnung`, `WARNUNG` und `warnung` gleichermaßen. Das lässt sich kombinieren, z. B. `grep -rin` für "
   "rekursiv, ohne Schreibweise und mit Zeilennummern.",
   "`-i` matches `Warning`, `WARNING` and `warning` alike. You can combine it, e.g. `grep -rin` for recursive, "
   "case-insensitive and with line numbers.")

_c("grep_n",
   ["Wie zeigt grep die Zeilennummern der Treffer an?",
    "grep mit zeilennummer",
    "In welcher Zeile steht der Begriff?"],
   ["How do I get grep to show line numbers?",
    "grep with line numbers",
    "which line is the word on"],
   'grep -n "def " main.py',
   "`-n` setzt vor jeden Treffer die Zeilennummer, z. B. `12:def main():`. Mit `-C 2` siehst du zusätzlich zwei "
   "Zeilen Kontext davor und danach.",
   "`-n` puts the line number in front of every match, e.g. `12:def main():`. Add `-C 2` to also see two lines of "
   "context before and after.")

_c("grep_v",
   ["Wie zeige ich alle Zeilen an, die ein Wort NICHT enthalten?",
    "grep invertieren",
    "zeilen ausschließen mit grep",
    "Kommentarzeilen aus einer Datei ausblenden"],
   ["How do I show all lines that do NOT contain a word?",
    "invert grep match",
    "exclude lines with grep",
    "hide comment lines in a config file"],
   "grep -v '^#' config.conf",
   "`-v` kehrt die Suche um und zeigt nur Zeilen ohne Treffer, hier alle, die nicht mit `#` beginnen. Leere Zeilen "
   "entfernst du zusätzlich mit `grep -v '^#' config.conf | grep -v '^$'`.",
   "`-v` inverts the match and shows only lines without a hit, here all lines that don't start with `#`. To also "
   "drop empty lines, use `grep -v '^#' config.conf | grep -v '^$'`.")

_c("grep_c",
   ["Wie zähle ich, wie viele Zeilen ein Wort enthalten?",
    "grep treffer zählen",
    "grep -c was macht das",
    "Wie oft kommt error im Log vor?"],
   ["How do I count how many lines contain a word?",
    "count grep matches",
    "what does grep -c do",
    "how many times does error appear in the log"],
   'grep -c "error" app.log',
   "`-c` gibt die Anzahl der Zeilen mit Treffer aus, nicht die Anzahl der Vorkommen. Steht das Wort mehrmals in "
   "einer Zeile, zählst du jedes Vorkommen mit `grep -o 'error' app.log | wc -l`.",
   "`-c` prints the number of matching lines, not the number of occurrences. If the word can appear several times "
   "per line, count every occurrence with `grep -o 'error' app.log | wc -l`.",
   follow=[("Und jedes einzelne Vorkommen?", "And every single occurrence?", "grep -o 'error' app.log | wc -l",
            "`-o` gibt jeden Treffer in einer eigenen Zeile aus, `wc -l` zählt diese Zeilen.",
            "`-o` prints every match on its own line and `wc -l` counts those lines.")])

_c("grep_e",
   ["Wie suche ich mit grep nach mehreren Wörtern gleichzeitig?",
    "grep oder verknüpfung",
    "grep nach error oder warning"],
   ["How do I grep for several words at once?",
    "grep with or",
    "grep for error or warning"],
   'grep -E "error|warning" app.log',
   "`-E` aktiviert erweiterte reguläre Ausdrücke, `|` bedeutet dabei „oder“. Alternativ geht "
   "`grep -e error -e warning app.log`.",
   "`-E` enables extended regular expressions, where `|` means \"or\". Alternatively, use "
   "`grep -e error -e warning app.log`.")

_c("grep_context",
   ["Wie zeige ich bei grep auch die Zeilen vor und nach dem Treffer?",
    "grep mit kontext",
    "grep -A -B -C erklärt"],
   ["How do I show lines before and after a grep match?",
    "grep with context",
    "grep -A -B -C explained"],
   'grep -C 3 "Exception" app.log',
   "`-C 3` zeigt drei Zeilen vor und nach jedem Treffer, `-B 3` nur davor und `-A 3` nur danach. So siehst du bei "
   "Fehlermeldungen den Zusammenhang.",
   "`-C 3` shows three lines before and after every match, `-B 3` only before and `-A 3` only after. That way you "
   "see the context around error messages.")

_c("locate",
   ["Wie finde ich eine Datei schnell im ganzen System?",
    "locate befehl",
    "datei im ganzen system blitzschnell finden"],
   ["How do I quickly find a file anywhere on the system?",
    "locate command linux",
    "fast file search across the whole system"],
   r"""
locate «bewerbung.pdf§resume.pdf»
# «Die Datenbank vorher aktualisieren:§Refresh the database first:» sudo updatedb
""",
   "`locate` sucht in einer Datenbank und ist deshalb viel schneller als `find`, kennt aber nur Dateien vom letzten "
   "Update. Auf Ubuntu installierst du das Werkzeug bei Bedarf mit `sudo apt install plocate`.",
   "`locate` searches a database, which makes it much faster than `find`, but it only knows files from the last "
   "update. On Ubuntu, install it with `sudo apt install plocate` if needed.")

_c("locate_update",
   ["locate findet neue datei nicht",
    "locate datenbank aktualisieren",
    "Warum findet locate eine gerade erstellte Datei nicht?"],
   ["locate doesn't find a new file",
    "update the locate database",
    "why can't locate find a file i just created"],
   r"""
sudo updatedb
locate «bewerbung.pdf§resume.pdf»
""",
   "`locate` kennt nur den Stand der letzten Aktualisierung seiner Datenbank. `sudo updatedb` liest die Dateien neu "
   "ein, danach wird auch die neue gefunden; sonst passiert das meist einmal am Tag automatisch.",
   "`locate` only knows the state of its last database update. `sudo updatedb` rescans the files, so the new one is "
   "found afterwards; otherwise this usually happens automatically once a day.")

_c("which",
   ["Wie finde ich heraus, wo ein Programm installiert ist?",
    "which python wo liegt das",
    "Welches Programm wird gestartet, wenn ich python3 eingebe?"],
   ["How do I find out where a program is installed?",
    "where is python3 located",
    "which binary runs when i type python3"],
   r"""
which python3
# «Alle Treffer im PATH:§All matches in PATH:» which -a python3
""",
   "`which` zeigt den Pfad der Programmdatei, die bei `python3` gestartet wird. Ob ein Name ein Alias oder eine "
   "Shell-Funktion ist, sagt dagegen `type`.",
   "`which` shows the path of the executable that runs when you type `python3`. Whether a name is an alias or a "
   "shell function is something `type` tells you.")

_c("type_cmd",
   ["ist ein befehl ein alias oder ein programm",
    "type befehl bash",
    "Wie finde ich heraus, was hinter einem Befehl wie ll steckt?"],
   ["is a command an alias or a program",
    "bash type command",
    "how do i find out what a command like ll really is"],
   "type ll",
   "`type` sagt, ob ein Name ein Alias, eine Shell-Funktion, ein eingebauter Befehl oder eine Programmdatei ist, und "
   "zeigt bei einem Alias, wofür er steht. `type -a` listet alle Treffer.",
   "`type` tells you whether a name is an alias, a shell function, a builtin or a program file, and shows what an "
   "alias stands for. `type -a` lists all matches.")

# ============================================================================ Rechte
_kat("rechte")

_c("chmod_x",
   ["Wie mache ich ein Skript ausführbar?",
    "permission denied beim ausführen von meinem skript",
    "chmod +x was macht das"],
   ["How do I make a script executable?",
    "permission denied when running my script",
    "what does chmod +x do"],
   r"""
chmod +x «skript.sh§script.sh»
# «Danach starten mit:§Then run it with:» ./«skript.sh§script.sh»
""",
   "`chmod +x` setzt das Ausführungsrecht, danach startest du das Skript mit `./skript.sh` aus seinem Ordner. Ohne "
   "Ausführungsrecht geht es auch mit `bash skript.sh`.",
   "`chmod +x` adds the execute permission; then you run the script with `./script.sh` from its folder. Without "
   "the execute permission, `bash script.sh` works too.")

_c("run_script",
   ["Wie starte ich mein Bash-Skript?",
    "shell skript ausführen linux",
    "wie führe ich eine .sh datei aus"],
   ["how do i run my bash script",
    "execute a shell script linux",
    "how to run a .sh file"],
   r"""
bash «skript.sh§script.sh»
# «Oder ausführbar machen und direkt starten:§Or make it executable and run it directly:»
# chmod +x «skript.sh§script.sh»
# ./«skript.sh§script.sh»
""",
   "`bash skript.sh` führt das Skript aus, auch ohne Ausführungsrecht. Mit der Shebang-Zeile `#!/bin/bash` und "
   "`chmod +x` kannst du es danach auch als `./skript.sh` starten.",
   "`bash script.sh` runs the script even without the execute permission. With the shebang line `#!/bin/bash` and "
   "`chmod +x` you can also start it as `./script.sh`.")

_c("chmod_755",
   ["Was bedeutet chmod 755?",
    "chmod 755 vs 644",
    "Welche Rechte gibt chmod 755?",
    "Was heißen die Zahlen bei chmod?"],
   ["What does chmod 755 mean?",
    "chmod 755 or 644",
    "what do the numbers in chmod mean"],
   r"""
chmod 755 «skript.sh§script.sh»
# «Zum Vergleich 644 für normale Dateien:§For comparison, 644 for regular files:» chmod 644 «notizen.txt§notes.txt»
""",
   "Die Ziffern stehen für Besitzer, Gruppe und alle anderen; jede ist die Summe aus 4 (lesen), 2 (schreiben) und 1 "
   "(ausführen). `755` heißt also `rwxr-xr-x` (typisch für Programme und Ordner), `644` heißt `rw-r--r--` (typisch "
   "für normale Dateien).",
   "The digits stand for owner, group and everyone else; each is the sum of 4 (read), 2 (write) and 1 (execute). "
   "So `755` means `rwxr-xr-x` (typical for programs and folders) and `644` means `rw-r--r--` (typical for regular "
   "files).")

_c("chmod_600",
   ["Wie mache ich eine Datei nur für mich lesbar?",
    "datei vor anderen benutzern schützen",
    "chmod 600 wofür"],
   ["How do I make a file readable only by me?",
    "protect a file from other users",
    "what is chmod 600 for"],
   "chmod 600 «geheim.txt§secret.txt»",
   "`600` bedeutet `rw-------`: Nur der Besitzer darf lesen und schreiben, Gruppe und andere haben keine Rechte. "
   "Genau das verlangt SSH für private Schlüssel.",
   "`600` means `rw-------`: only the owner can read and write, group and others get no access. SSH requires exactly "
   "this for private keys.")

_c("ssh_key_perms",
   ["Rechte für einen privaten SSH-Schlüssel setzen",
    "ssh meldet unprotected private key file",
    "Welche Rechte braucht id_ed25519?"],
   ["set permissions for a private ssh key",
    "ssh says unprotected private key file",
    "what permissions should id_ed25519 have"],
   "chmod 600 ~/.ssh/id_ed25519",
   "SSH lehnt einen privaten Schlüssel ab, den andere lesen dürfen; `600` erlaubt Lesen und Schreiben nur dir. Der "
   "Ordner `~/.ssh` selbst sollte `700` haben.",
   "SSH refuses a private key that others can read; `600` allows only you to read and write it. The `~/.ssh` folder "
   "itself should be `700`.")

_c("chmod_symbolic",
   ["chmod mit buchstaben u g o",
    "chmod g+w was heißt das",
    "Wie gebe ich der Gruppe Schreibrechte?"],
   ["chmod with letters u g o",
    "what does chmod g+w mean",
    "give the group write access to a file"],
   r"""
chmod g+w «datei.txt§file.txt»
# «Rechte genau setzen, entspricht 750:§Set permissions exactly, same as 750:» chmod u=rwx,g=rx,o= «skript.sh§script.sh»
""",
   "`u` steht für den Besitzer, `g` für die Gruppe, `o` für andere und `a` für alle; `+` fügt ein Recht hinzu, `-` "
   "entfernt es und `=` setzt es genau. `g+w` gibt also der Gruppe das Schreibrecht.",
   "`u` is the owner, `g` the group, `o` others and `a` all; `+` adds a permission, `-` removes it and `=` sets it "
   "exactly. So `g+w` gives the group write permission.")

_c("chmod_others_write",
   ["Wie entziehe ich anderen das Schreibrecht?",
    "schreibrecht für andere entfernen linux",
    "fremden benutzern die schreibrechte entziehen"],
   ["How do I remove write permission for others?",
    "revoke write permission from other users",
    "take away write access for others"],
   "chmod o-w «datei.txt§file.txt»",
   "`o-w` entfernt das Schreibrecht für alle außer Besitzer und Gruppe, mit `go-w` auch für die Gruppe. `ls -l` "
   "zeigt danach die neuen Rechte.",
   "`o-w` removes write permission for everyone except the owner and group, `go-w` also for the group. `ls -l` then "
   "shows the new permissions.")

_c("chmod_recursive",
   ["Wie setze ich für alle Ordner 755 und für alle Dateien 644?",
    "rechte rekursiv richtig setzen",
    "webseite: ordner 755, dateien 644"],
   ["How do I set 755 on all directories and 644 on all files?",
    "set permissions recursively the right way",
    "chmod 755 for folders and 644 for files recursively"],
   r"""
find «webseite§website» -type d -exec chmod 755 {} +
find «webseite§website» -type f -exec chmod 644 {} +
""",
   "`chmod -R 755` würde auch alle Dateien ausführbar machen, deshalb trennt `find` mit `-type d` und `-type f` "
   "zwischen Ordnern und Dateien. Ordner brauchen das `x`-Recht, damit man sie betreten kann.",
   "`chmod -R 755` would make every file executable too, so `find` separates directories and files with `-type d` "
   "and `-type f`. Directories need the `x` permission so you can enter them.")

_c("chmod_dirs_only",
   ["chmod -R nur für ordner",
    "Wie ändere ich die Rechte nur bei Verzeichnissen rekursiv?",
    "rechte nur für unterordner setzen"],
   ["chmod -R only for directories",
    "How do I change permissions on directories only, recursively?",
    "apply chmod to folders but not files"],
   "find «webseite§website» -type d -exec chmod 755 {} +",
   "`find -type d` liefert nur Ordner, und `chmod 755` wird genau auf diese angewendet; Dateien bleiben "
   "unverändert. Ein reines `chmod -R` würde auch die Dateien ändern.",
   "`find -type d` returns only folders, and `chmod 755` is applied to exactly those; files stay unchanged. A plain "
   "`chmod -R` would change the files too.")

_c("chown",
   ["Wie ändere ich den Besitzer einer Datei?",
    "chown beispiel",
    "datei gehört root, wie ändere ich das"],
   ["How do I change the owner of a file?",
    "chown example",
    "file is owned by root, how do i change that"],
   "sudo chown «benutzer:gruppe datei.txt§user:group file.txt»",
   "`chown` setzt Besitzer und Gruppe im Format `benutzer:gruppe`; dafür brauchst du meist `sudo`. `ls -l` zeigt, "
   "wem die Datei gerade gehört.",
   "`chown` sets owner and group in the form `user:group`; this usually requires `sudo`. `ls -l` shows who currently "
   "owns the file.")

_c("chown_r",
   ["Besitzer eines Ordners rekursiv ändern",
    "chown -R beispiel",
    "Wie ändere ich den Besitzer eines ganzen Ordners mit allem darin?"],
   ["change the owner of a folder recursively",
    "chown -R example",
    "change ownership of a whole directory"],
   "sudo chown -R «benutzer:benutzer projekt/§user:user project/»",
   "`-R` ändert Besitzer und Gruppe für den Ordner und alles darin. Prüfe den Pfad vorher genau, bei `/` oder "
   "Systemordnern richtet das großen Schaden an.",
   "`-R` changes owner and group for the folder and everything in it. Check the path carefully first: on `/` or "
   "system folders this does serious damage.")

_c("umask",
   ["Was ist umask?",
    "umask 022 erklärt",
    "Warum haben neue Dateien die Rechte 644?"],
   ["What is umask?",
    "umask 022 explained",
    "why do new files get permissions 644"],
   r"""
umask
# «Strengere Maske nur für diese Shell:§A stricter mask for this shell only:» umask 027
""",
   "`umask` ohne Argument zeigt die Maske, z. B. `0022`: Diese Rechte werden neuen Dateien und Ordnern "
   "vorenthalten, so entstehen `644` und `755`. Mit `0027` wären es `640` und `750`.",
   "`umask` without an argument shows the mask, e.g. `0022`: these permissions are withheld from new files and "
   "folders, giving `644` and `755`. With `0027` they would be `640` and `750`.")

_c("umask_set",
   ["standardrechte für neue dateien festlegen",
    "umask auf 027 setzen",
    "neue dateien sollen für andere nicht lesbar sein"],
   ["set default permissions for new files",
    "change the umask to 027",
    "make new files unreadable for others"],
   "umask 027",
   "`umask 027` hält der Gruppe das Schreibrecht und allen anderen sämtliche Rechte vor, neue Dateien bekommen so "
   "`640` und Ordner `750`. Das gilt nur für die aktuelle Shell; dauerhaft trägst du es in `~/.bashrc` ein.",
   "`umask 027` withholds write access from the group and all access from others, so new files get `640` and folders "
   "`750`. It only applies to the current shell; put it in `~/.bashrc` to make it permanent.")

_c("ls_perms",
   ["Wie lese ich die Rechte in ls -l, z. B. -rwxr-xr--?",
    "was bedeutet drwxr-xr-x",
    "rechte einer datei anzeigen"],
   ["How do I read permissions like -rwxr-xr-- in ls -l?",
    "what does drwxr-xr-x mean",
    "show the permissions of a file"],
   "ls -l «skript.sh§script.sh»",
   "Das erste Zeichen ist der Typ (`-` Datei, `d` Ordner, `l` Link), danach folgen je drei Zeichen für Besitzer, "
   "Gruppe und andere. `-rwxr-xr--` heißt: Der Besitzer darf lesen, schreiben und ausführen, die Gruppe lesen und "
   "ausführen, alle anderen nur lesen.",
   "The first character is the type (`-` file, `d` directory, `l` link), followed by three characters each for "
   "owner, group and others. `-rwxr-xr--` means the owner can read, write and execute, the group can read and "
   "execute, and everyone else can only read.")

_c("sudo",
   ["Wie führe ich einen Befehl mit Administratorrechten aus?",
    "was ist sudo",
    "Befehl als root ausführen"],
   ["How do I run a command with administrator rights?",
    "what is sudo",
    "run a command as root"],
   "sudo ls /root",
   "`sudo` führt den dahinter stehenden Befehl als root aus und fragt nach deinem eigenen Passwort; hier zeigt es den "
   "Ordner `/root`, den normale Benutzer nicht lesen dürfen. `sudo -i` öffnet eine ganze Root-Shell.",
   "`sudo` runs the command that follows as root and asks for your own password; here it lists `/root`, which "
   "regular users can't read. `sudo -i` opens a whole root shell.")

_c("sudo_last",
   ["Wie wiederhole ich den letzten Befehl mit sudo?",
    "sudo !! was macht das",
    "sudo vergessen, befehl nochmal mit sudo"],
   ["how do i repeat the last command with sudo",
    "what does sudo !! do",
    "rerun the previous command as root"],
   "sudo !!",
   "Die Shell ersetzt `!!` durch den vorherigen Befehl, `sudo !!` führt ihn also mit Root-Rechten erneut aus. Lies die "
   "angezeigte Zeile, bevor du das Passwort eingibst.",
   "The shell replaces `!!` with the previous command, so `sudo !!` runs it again with root rights. Read the echoed "
   "line before you type your password.")

# ============================================================================ Prozesse
_kat("prozesse")

_c("ps_aux",
   ["Wie zeige ich alle laufenden Prozesse an?",
    "laufende programme anzeigen linux",
    "ps aux erklärt"],
   ["How do I list all running processes?",
    "show running programs linux",
    "ps aux explained"],
   r"""
ps aux
# «Nach einem Programm filtern:§Filter for one program:» ps aux | grep firefox
""",
   "`ps aux` listet alle Prozesse aller Benutzer mit PID, CPU- und Speicheranteil. Mit `| grep firefox` filterst du "
   "nach einem Programm; die PID steht in der zweiten Spalte.",
   "`ps aux` lists all processes of all users with PID, CPU and memory usage. `| grep firefox` filters for a "
   "program; the PID is in the second column.",
   follow=[("Und wie beende ich den Prozess dann?", "And how do I stop that process then?", "kill 1234",
            "Ersetze `1234` durch die PID aus der zweiten Spalte; `kill` bittet das Programm, sich sauber zu beenden.",
            "Replace `1234` with the PID from the second column; `kill` asks the program to shut down cleanly.")])

_c("top",
   ["Wie sehe ich, welche Prozesse am meisten CPU verbrauchen?",
    "taskmanager im terminal",
    "top und htop bedienen",
    "Was bremst gerade meinen Rechner aus?"],
   ["How do I see which processes use the most CPU?",
    "task manager in the terminal",
    "how to use top and htop"],
   r"""
top
# «Übersichtlicher, falls installiert:§Easier to read, if installed:» htop
""",
   "`top` zeigt die Prozesse live, sortiert nach CPU-Last; `M` sortiert nach Speicher, `P` wieder nach CPU und `q` "
   "beendet. `htop` ist übersichtlicher und mit Pfeiltasten bedienbar, du installierst es mit `sudo apt install htop`.",
   "`top` shows processes live, sorted by CPU usage; `M` sorts by memory, `P` back by CPU and `q` quits. `htop` is "
   "easier to read and works with the arrow keys; install it with `sudo apt install htop`.")

_c("kill",
   ["Wie beende ich einen Prozess?",
    "prozess killen linux",
    "kill vs kill -9"],
   ["How do I kill a process?",
    "kill or kill -9",
    "stop a process by its pid"],
   r"""
kill 1234
# «Nur wenn er nicht reagiert:§Only if it does not respond:» kill -9 1234
""",
   "`kill 1234` schickt das Signal SIGTERM, damit sich der Prozess mit der PID 1234 sauber beenden kann. Reagiert er "
   "nicht, erzwingt `kill -9` (SIGKILL) das sofortige Ende, dabei können aber ungespeicherte Daten verloren gehen.",
   "`kill 1234` sends SIGTERM so the process with PID 1234 can shut down cleanly. If it doesn't respond, `kill -9` "
   "(SIGKILL) ends it immediately, but unsaved data may be lost.")

_c("kill_force",
   ["Programm hängt – wie erzwinge ich das Beenden?",
    "prozess sofort mit kill -9 beenden",
    "prozess reagiert nicht auf kill"],
   ["program is frozen, how do i force it to quit",
    "force kill a process that ignores kill",
    "kill -9 a stuck process"],
   "kill -9 1234",
   "`-9` (SIGKILL) beendet den Prozess mit der PID 1234 sofort, er kann dabei nichts mehr speichern. Versuche "
   "deshalb zuerst ein normales `kill`; die PID findest du mit `pgrep -a name`.",
   "`-9` (SIGKILL) ends the process with PID 1234 immediately, without a chance to save anything. So try a plain "
   "`kill` first; `pgrep -a name` gives you the PID.")

_c("pkill",
   ["Wie beende ich ein Programm über seinen Namen?",
    "pkill beispiel",
    "alle prozesse mit einem namen beenden",
    "killall oder pkill?"],
   ["How do I kill a program by its name?",
    "pkill example",
    "kill all processes with a given name"],
   r"""
pkill firefox
# «Nach der ganzen Befehlszeile suchen:§Match the full command line:» pkill -f "python3 server.py"
""",
   "`pkill` beendet alle Prozesse, deren Name passt, ohne dass du die PID brauchst. `-f` vergleicht mit der ganzen "
   "Befehlszeile, so triffst du gezielt ein bestimmtes Skript; `killall firefox` funktioniert ähnlich.",
   "`pkill` stops every process whose name matches, without needing the PID. `-f` matches against the full command "
   "line, so you can target one specific script; `killall firefox` works similarly.")

_c("pgrep",
   ["Wie bekomme ich die PID eines Prozesses über seinen Namen?",
    "pgrep beispiel",
    "prüfen ob ein programm gerade läuft",
    "Wie finde ich die PID eines Programms?"],
   ["How do I get the PID of a process by name?",
    "pgrep example",
    "check whether a program is running",
    "how do i find the pid of a program"],
   r"""
pgrep -a nginx
# «Nur prüfen, ob es läuft:§Just check whether it runs:» pgrep nginx > /dev/null && echo "«nginx läuft§nginx is running»"
""",
   "`pgrep` gibt die PIDs aller passenden Prozesse aus, mit `-a` zusammen mit der Befehlszeile. Findet es nichts, "
   "ist der Exit-Code 1; das nutzt man wie in der zweiten Zeile für eine Prüfung.",
   "`pgrep` prints the PIDs of all matching processes, with `-a` together with the command line. If nothing matches, "
   "the exit code is 1, which you can use for a check as in the second line.")

_c("jobs",
   ["Wie schicke ich ein laufendes Programm in den Hintergrund?",
    "strg+z gedrückt, und jetzt?",
    "jobs bg fg erklärt"],
   ["How do I send a running program to the background?",
    "pressed ctrl+z, now what",
    "jobs bg fg explained"],
   r"""
bg %1
# «Alle Jobs anzeigen:§List all jobs:» jobs
# «Wieder in den Vordergrund:§Back to the foreground:» fg %1
""",
   "Strg+Z hält das laufende Programm an, `bg` lässt es im Hintergrund weiterlaufen und `fg` holt es zurück in den "
   "Vordergrund. `jobs` listet alle Jobs der aktuellen Shell mit ihrer Nummer wie `%1`.",
   "Ctrl+Z pauses the running program, `bg` lets it continue in the background and `fg` brings it back to the "
   "foreground. `jobs` lists all jobs of the current shell with their number, like `%1`.")

_c("fg",
   ["Wie hole ich einen Hintergrundjob wieder nach vorne?",
    "fg befehl bash",
    "angehaltenes programm in den vordergrund holen"],
   ["how do i bring a background job back to the foreground",
    "fg command bash",
    "resume a stopped job in the foreground"],
   r"""
fg %1
# «Welche Nummern es gibt:§To see the job numbers:» jobs
""",
   "`fg %1` holt Job 1 in den Vordergrund, auch wenn er mit Strg+Z angehalten wurde. `jobs` zeigt alle Jobs der "
   "aktuellen Shell mit ihren Nummern.",
   "`fg %1` brings job 1 to the foreground, even if it was paused with Ctrl+Z. `jobs` shows all jobs of the current "
   "shell with their numbers.")

_c("background",
   ["Wie starte ich einen Befehl im Hintergrund?",
    "befehl mit & starten",
    "Wie kann ich weiterarbeiten, während ein Befehl läuft?"],
   ["How do I start a command in the background?",
    "run a command with &",
    "keep using the terminal while a command runs"],
   r"""
./«langer_job.sh§long_job.sh» &
# «PID anzeigen und später darauf warten:§Show the PID and wait for it later:»
# echo $!
# wait
""",
   "Das `&` am Ende startet den Befehl im Hintergrund, und du bekommst sofort die Eingabe zurück. `$!` enthält die "
   "PID des zuletzt gestarteten Hintergrundprozesses, `wait` wartet, bis alle Hintergrundjobs fertig sind.",
   "The `&` at the end starts the command in the background and gives you the prompt back right away. `$!` holds "
   "the PID of the most recent background process, and `wait` waits until all background jobs are done.")

_c("nohup",
   ["Wie lasse ich ein Programm weiterlaufen, wenn ich das Terminal schließe?",
    "nohup erklärt",
    "prozess soll nach ssh logout weiterlaufen"],
   ["How do I keep a program running after closing the terminal?",
    "nohup explained",
    "keep a process running after ssh logout"],
   "nohup ./server.sh > «ausgabe.log§output.log» 2>&1 &",
   "`nohup` ignoriert das Hangup-Signal beim Schließen des Terminals, `&` startet den Prozess im Hintergrund, und "
   "die Ausgabe landet in `ausgabe.log`. Für lange Sitzungen auf Servern sind auch `tmux` oder `screen` praktisch.",
   "`nohup` ignores the hangup signal sent when the terminal closes, `&` runs the process in the background and the "
   "output goes to `output.log`. For long sessions on servers, `tmux` or `screen` are handy too.")

_c("ports",
   ["Wie sehe ich, welche Ports offen sind?",
    "offene ports anzeigen linux",
    "welche dienste lauschen auf welchen ports"],
   ["how do i see which ports are listening",
    "list open ports linux",
    "which services are listening on which ports"],
   "sudo ss -tulpn",
   "`ss` zeigt Netzwerkverbindungen: `-t` TCP, `-u` UDP, `-l` nur lauschende Ports, `-p` den Prozess und `-n` "
   "Zahlen statt Namen. Ohne `sudo` fehlen die Namen fremder Prozesse.",
   "`ss` shows network sockets: `-t` TCP, `-u` UDP, `-l` listening ports only, `-p` the process and `-n` numbers "
   "instead of names. Without `sudo` the names of other users' processes are missing.")

_c("port_used",
   ["Welcher Prozess belegt Port 8080?",
    "port belegt linux herausfinden",
    "address already in use – wer nutzt den port?"],
   ["Which process is using port 8080?",
    "find out what is using a port linux",
    "address already in use, who is using the port"],
   r"""
sudo ss -tulpn | grep ':8080'
# «Alternative:§Alternative:» sudo lsof -i :8080
""",
   "`ss -tulpn` listet alle lauschenden Ports samt Prozess, `grep` filtert die Zeile für Port 8080 heraus; dort "
   "stehen Programmname und PID. Kommt nichts, ist der Port frei.",
   "`ss -tulpn` lists all listening ports with their process, and `grep` keeps the line for port 8080, which shows "
   "program name and PID. No output means the port is free.")

_c("time",
   ["Wie messe ich, wie lange ein Befehl braucht?",
    "laufzeit eines skripts messen",
    "time befehl bash"],
   ["How do I measure how long a command takes?",
    "measure script runtime",
    "time command bash"],
   "time ./«skript.sh§script.sh»",
   "`time` gibt nach dem Befehl `real` (vergangene Zeit) sowie `user` und `sys` (CPU-Zeit) aus. So kannst du z. B. "
   "zwei Varianten eines Skripts vergleichen.",
   "`time` prints `real` (elapsed time) plus `user` and `sys` (CPU time) after the command finishes. That way you "
   "can compare two versions of a script, for example.")

_c("watch",
   ["Wie führe ich einen Befehl alle paar Sekunden aus?",
    "watch befehl beispiel",
    "Speicherplatz live beobachten"],
   ["How do I run a command every few seconds?",
    "watch command example",
    "monitor disk space live"],
   "watch -n 5 df -h",
   "`watch` führt den Befehl wiederholt aus und zeigt die aktuelle Ausgabe im Vollbild, `-n 5` alle fünf Sekunden. "
   "Mit `-d` werden Änderungen hervorgehoben, Strg+C beendet es.",
   "`watch` runs the command repeatedly and shows the latest output full-screen, `-n 5` every five seconds. `-d` "
   "highlights changes, and Ctrl+C exits.")

_c("systemctl",
   ["systemctl status anzeigen",
    "Wie prüfe ich, ob nginx läuft?",
    "läuft mein dienst noch?"],
   ["systemctl status",
    "how do i check if nginx is running",
    "is my service still running"],
   "systemctl status nginx",
   "`status` zeigt, ob der Dienst läuft (`active (running)`), seit wann, und die letzten Logzeilen. `sudo` braucht "
   "man dafür nicht; `q` schließt die Anzeige.",
   "`status` shows whether the service is running (`active (running)`), since when, and its latest log lines. No "
   "`sudo` needed; press `q` to close the view.",
   follow=[("Und wie sehe ich die Logs des Dienstes?", "And how do I see the service logs?", "journalctl -u nginx -f",
            "`-u` wählt den Dienst, `-f` zeigt neue Einträge live; mit `-n 50` statt `-f` siehst du die letzten 50 Zeilen.",
            "`-u` selects the service and `-f` shows new entries live; use `-n 50` instead of `-f` for the last 50 lines.")])

_c("systemctl_restart",
   ["Wie starte ich einen Dienst neu?",
    "nginx neu starten",
    "service neustart linux"],
   ["How do I restart a service?",
    "restart nginx",
    "systemctl restart example"],
   "sudo systemctl restart nginx",
   "`restart` stoppt den Dienst und startet ihn neu, z. B. damit er eine geänderte Konfiguration übernimmt; `reload` "
   "liest sie ohne Unterbrechung ein, falls der Dienst das kann. `systemctl status nginx` zeigt das Ergebnis.",
   "`restart` stops and starts the service again, e.g. so it picks up a changed configuration; `reload` re-reads it "
   "without interruption if the service supports that. `systemctl status nginx` shows the result.")

_c("systemctl_enable",
   ["dienst beim systemstart aktivieren",
    "Wie sorge ich dafür, dass nginx beim Booten startet?",
    "systemctl enable erklärt"],
   ["enable a service at boot",
    "How do I make nginx start automatically at boot?",
    "systemctl enable explained"],
   "sudo systemctl enable nginx",
   "`enable` sorgt dafür, dass der Dienst bei jedem Systemstart automatisch startet, startet ihn aber nicht sofort; "
   "beides auf einmal macht `sudo systemctl enable --now nginx`.",
   "`enable` makes the service start automatically at every boot but doesn't start it right away; "
   "`sudo systemctl enable --now nginx` does both.")

_c("cron",
   ["Wie führe ich ein Skript jeden Tag automatisch aus?",
    "cronjob anlegen",
    "crontab erklärt",
    "Skript jede Nacht um 2 Uhr starten"],
   ["How do I run a script automatically every day?",
    "create a cron job",
    "crontab explained",
    "run a script every night at 2am"],
   r"""
crontab -e
# «Diese Zeile im Editor ergänzen (täglich um 2:00 Uhr):§Add this line in the editor (daily at 2:00):»
# 0 2 * * * /home/«benutzer§user»/backup.sh
# «Einträge anzeigen:§List the entries:» crontab -l
""",
   "Die fünf Felder sind Minute, Stunde, Tag, Monat und Wochentag, `0 2 * * *` heißt also täglich um 2:00 Uhr. "
   "Nutze in Crontabs immer absolute Pfade.",
   "The five fields are minute, hour, day, month and weekday, so `0 2 * * *` means every day at 2:00. Always use "
   "absolute paths in crontabs.")

# ============================================================================ System
_kat("system")

_c("df",
   ["Wie viel Speicherplatz ist noch frei?",
    "festplatte voll? freien speicher anzeigen",
    "df -h erklärt",
    "Wie sehe ich die Belegung meiner Festplatten?"],
   ["How much disk space is left?",
    "show free disk space linux",
    "df -h explained"],
   "df -h",
   "`df -h` zeigt für jedes eingehängte Dateisystem Größe, Belegung und freien Platz in lesbaren Einheiten. "
   "`df -h /` beschränkt die Ausgabe auf das Dateisystem, auf dem `/` liegt.",
   "`df -h` shows size, used and free space of every mounted file system in readable units. `df -h /` limits the "
   "output to the file system that holds `/`.",
   follow=[("Und wie groß ist ein bestimmter Ordner?", "And how big is a specific folder?", "du -sh ~/Downloads",
            "`du -sh` summiert die Größe des Ordners mit allen Unterordnern und gibt sie lesbar aus.",
            "`du -sh` adds up the size of the folder including all subfolders and prints it in readable form.")])

_c("du",
   ["Wie groß ist ein Ordner?",
    "ordnergröße anzeigen terminal",
    "du -sh erklärt"],
   ["How big is a folder?",
    "show folder size in the terminal",
    "du -sh explained"],
   "du -sh ~/Downloads",
   "`du -sh` gibt die Gesamtgröße eines Ordners mit allen Unterordnern aus (`-s` Summe, `-h` lesbar).",
   "`du -sh` prints the total size of a folder including all subfolders (`-s` summary, `-h` human-readable).")

_c("du_largest",
   ["Welche Ordner sind am größten?",
    "welcher unterordner verbraucht am meisten speicher",
    "unterordner nach größe sortieren"],
   ["which folders take up the most space",
    "sort subfolders by size",
    "find the biggest folder here"],
   "du -h --max-depth=1 | sort -h",
   "Gezeigt wird die Größe jedes direkten Unterordners im aktuellen Ordner, sortiert vom kleinsten zum größten, "
   "sodass die Speicherfresser unten stehen.",
   "This shows the size of every direct subfolder of the current folder, sorted from smallest to largest, so the "
   "space hogs end up at the bottom.")

_c("free",
   ["Wie viel Arbeitsspeicher ist frei?",
    "ram auslastung anzeigen",
    "free -h erklärt"],
   ["How much RAM is free?",
    "show memory usage linux",
    "free -h explained"],
   "free -h",
   "`free -h` zeigt gesamten, belegten und verfügbaren Arbeitsspeicher sowie den Swap. Entscheidend ist die Spalte "
   "`available` (deutsch `verfügbar`), denn Linux nutzt freien RAM als Cache und gibt ihn bei Bedarf wieder her.",
   "`free -h` shows total, used and available memory as well as swap. The `available` column is what matters, "
   "because Linux uses free RAM as cache and releases it when needed.")

_c("uname",
   ["Welche Kernel-Version habe ich?",
    "uname -a was zeigt das",
    "systeminfos anzeigen linux",
    "Ist mein System 64-Bit?"],
   ["Which kernel version do I have?",
    "what does uname -a show",
    "is my system 64-bit"],
   r"""
uname -a
# «Nur die Kernel-Version:§Kernel version only:» uname -r
# «Nur die Architektur:§Architecture only:» uname -m
""",
   "`uname -a` zeigt Kernel-Name, Version und Architektur auf einmal; `uname -r` nur die Kernel-Version, `uname -m` "
   "nur die Architektur. Steht dort `x86_64` oder `aarch64`, läuft ein 64-Bit-System.",
   "`uname -a` shows kernel name, version and architecture at once; `uname -r` only the kernel version, `uname -m` "
   "only the architecture. If it says `x86_64` or `aarch64`, you are running a 64-bit system.")

_c("os_release",
   ["Welche Linux-Distribution und Version habe ich?",
    "ubuntu version herausfinden",
    "welches linux läuft hier"],
   ["Which Linux distribution and version am I running?",
    "check ubuntu version",
    "what linux is this"],
   "cat /etc/os-release",
   "Die Datei enthält Name und Version der Distribution, die Kurzfassung steht im Eintrag `PRETTY_NAME`. Auf vielen "
   "Systemen zeigt auch `hostnamectl` diese Angaben.",
   "The file contains the name and version of the distribution; the short form is in the `PRETTY_NAME` entry. On "
   "many systems `hostnamectl` shows this information too.")

_c("uptime",
   ["Wie lange läuft mein Rechner schon?",
    "uptime anzeigen",
    "seit wann ist der server online"],
   ["How long has my computer been running?",
    "show uptime",
    "how long has the server been up"],
   r"""
uptime
# «Nur die Laufzeit, gut lesbar:§Just the uptime, nicely formatted:» uptime -p
""",
   "`uptime` zeigt die Uhrzeit, die Laufzeit seit dem letzten Start, die Zahl der angemeldeten Benutzer und die "
   "Systemlast. `uptime -p` gibt nur die Laufzeit aus, z. B. `up 3 days, 4 hours`.",
   "`uptime` shows the current time, how long the system has been running, the number of logged-in users and the "
   "load average. `uptime -p` prints only the uptime, e.g. `up 3 days, 4 hours`.")

_c("whoami",
   ["Wie heißt mein Benutzername?",
    "als welcher benutzer bin ich angemeldet",
    "whoami befehl"],
   ["What's my username?",
    "which user am i logged in as",
    "whoami command"],
   "whoami",
   "`whoami` gibt nur den Namen des aktuellen Benutzers aus. Benutzer-ID und Gruppen zeigt `id`.",
   "`whoami` prints just the name of the current user. `id` shows your user ID and groups.")

_c("groups",
   ["In welchen Gruppen bin ich?",
    "meine gruppen anzeigen linux",
    "id befehl was zeigt der"],
   ["which groups am i in",
    "show my user groups",
    "what does the id command show"],
   r"""
id
# «Nur die Gruppennamen:§Group names only:» groups
""",
   "`id` zeigt deine Benutzer-ID, die Hauptgruppe und alle weiteren Gruppen, in denen du Mitglied bist; `groups` "
   "gibt nur die Gruppennamen aus.",
   "`id` shows your user ID, your primary group and all other groups you belong to; `groups` prints only the group "
   "names.")

_c("date",
   ["Wie zeige ich Datum und Uhrzeit an?",
    "aktuelle uhrzeit im terminal",
    "date befehl linux"],
   ["How do I show the date and time?",
    "current time in the terminal",
    "date command linux"],
   "date",
   "`date` gibt das aktuelle Datum und die Uhrzeit mit Zeitzone aus.",
   "`date` prints the current date and time including the time zone.")

_c("date_format",
   ["datum im format jjjj-mm-tt ausgeben",
    "date befehl formatieren",
    "Wie gebe ich nur das Datum im ISO-Format aus?"],
   ["print the date as yyyy-mm-dd",
    "format the date command",
    "show today's date in iso format"],
   "date +%Y-%m-%d",
   "Mit `+` und Platzhaltern wie `%Y` (Jahr), `%m` (Monat) und `%d` (Tag) bestimmst du das Format, `%H:%M:%S` "
   "ergänzt die Uhrzeit. `date +%F` ist die Kurzform für `%Y-%m-%d`.",
   "`+` with placeholders like `%Y` (year), `%m` (month) and `%d` (day) sets the format, and `%H:%M:%S` adds the "
   "time. `date +%F` is short for `%Y-%m-%d`.")

_c("date_unix",
   ["Wie bekomme ich den aktuellen Unix-Zeitstempel?",
    "unix timestamp in bash",
    "sekunden seit 1970 ausgeben"],
   ["get the current unix timestamp",
    "epoch seconds in bash",
    "print seconds since 1970"],
   "date +%s",
   "`%s` liefert die Sekunden seit dem 1. Januar 1970 (UTC). Mit `date -d @1700000000` rechnest du einen "
   "Zeitstempel in ein Datum um (GNU date).",
   "`%s` gives the seconds since January 1, 1970 (UTC). `date -d @1700000000` turns a timestamp back into a date "
   "(GNU date).")

_c("history",
   ["Wie sehe ich meine letzten Befehle?",
    "befehlsverlauf anzeigen",
    "history befehl bash"],
   ["How do I see my previous commands?",
    "show command history",
    "bash history command"],
   "history",
   "`history` listet die zuletzt eingegebenen Befehle mit Nummer, mit `!123` führst du Nummer 123 erneut aus. "
   "`history 20` zeigt nur die letzten 20.",
   "`history` lists your recent commands with numbers, and `!123` runs number 123 again. `history 20` shows only "
   "the last 20.")

_c("history_search",
   ["Wie suche ich in der Bash-History?",
    "alten befehl wiederfinden",
    "früheren ssh befehl im verlauf suchen"],
   ["how to search bash history",
    "find an old command i typed before",
    "search history for ssh"],
   "history | grep ssh",
   "`grep` filtert den Verlauf nach dem Suchwort, hier `ssh`. Noch schneller geht es mit Strg+R: Tippe einen Teil "
   "des Befehls, erneutes Strg+R springt zum nächsten Treffer.",
   "`grep` filters the history for the search word, here `ssh`. Even faster is Ctrl+R: type part of the command and "
   "press Ctrl+R again for the next match.")

_c("man",
   ["Wie bekomme ich Hilfe zu einem Befehl?",
    "man page öffnen",
    "welche optionen hat ls",
    "Wo finde ich die Anleitung zu einem Linux-Befehl?"],
   ["How do I get help for a command?",
    "open a man page",
    "what options does ls have"],
   r"""
man ls
# «Kurze Übersicht direkt im Terminal:§Short overview right in the terminal:» ls --help
""",
   "`man ls` öffnet das ausführliche Handbuch, das du wie `less` bedienst (`/` sucht, `q` beendet). `--help` zeigt "
   "bei den meisten Programmen eine kurze Übersicht der Optionen direkt im Terminal.",
   "`man ls` opens the full manual, which you navigate like `less` (`/` searches, `q` quits). `--help` prints a "
   "short overview of the options right in the terminal for most programs.")

_c("clear",
   ["Wie leere ich das Terminal?",
    "terminal bildschirm löschen",
    "clear befehl"],
   ["How do I clear the terminal?",
    "clear the terminal screen",
    "clear command"],
   "clear",
   "`clear` leert den Bildschirm, die Tastenkombination Strg+L macht dasselbe. Ist das Terminal durcheinander, z. B. "
   "nach der Ausgabe einer Binärdatei, hilft `reset`.",
   "`clear` clears the screen, and Ctrl+L does the same. If the terminal is garbled, e.g. after printing a binary "
   "file, `reset` helps.")

_c("nproc",
   ["Wie viele CPU-Kerne hat mein Rechner?",
    "anzahl kerne herausfinden",
    "nproc befehl"],
   ["How many CPU cores does my computer have?",
    "find the number of cores",
    "nproc command"],
   "nproc",
   "`nproc` gibt die Anzahl der verfügbaren Rechenkerne (Threads) aus, praktisch z. B. für `make -j$(nproc)`.",
   "`nproc` prints the number of available processing units (threads), handy e.g. for `make -j$(nproc)`.")

_c("lscpu",
   ["prozessor infos anzeigen linux",
    "Welche CPU steckt in meinem Rechner?",
    "lscpu erklärt"],
   ["show cpu info linux",
    "which processor does this machine have",
    "lscpu explained"],
   "lscpu",
   "`lscpu` zeigt Prozessormodell, Architektur, Kerne pro Sockel, Threads je Kern und Taktfrequenz.",
   "`lscpu` shows the processor model, architecture, cores per socket, threads per core and clock speed.")

_c("reboot",
   ["Wie starte ich den Rechner über das Terminal neu?",
    "server neustarten",
    "linux neu starten befehl"],
   ["How do I restart the computer from the terminal?",
    "how to reboot a server",
    "linux reboot command"],
   "sudo reboot",
   "`reboot` startet den Rechner sofort neu, speichere also vorher offene Arbeit. Auf einem Server bricht dabei "
   "auch deine SSH-Verbindung ab.",
   "`reboot` restarts the machine immediately, so save your work first. On a server this also ends your SSH "
   "session.")

_c("shutdown",
   ["linux herunterfahren befehl",
    "Wie fahre ich den Rechner über das Terminal herunter?",
    "server über ssh ausschalten"],
   ["shutdown command linux",
    "How do I shut down the computer from the terminal?",
    "power off linux now"],
   "sudo shutdown -h now",
   "`shutdown -h now` fährt den Rechner sofort herunter und schaltet ihn aus, speichere also vorher offene Arbeit. "
   "Einen Server erreichst du erst wieder, wenn ihn jemand einschaltet.",
   "`shutdown -h now` powers the machine off immediately, so save your work first. A server stays unreachable until "
   "someone turns it on again.")

_c("shutdown_timer",
   ["Wie fahre ich in 10 Minuten herunter?",
    "shutdown mit verzögerung",
    "rechner später automatisch ausschalten"],
   ["How do I shut down in 10 minutes?",
    "schedule a shutdown on linux",
    "delayed shutdown command"],
   "sudo shutdown -h +10",
   "`+10` plant das Herunterfahren in zehn Minuten, und `sudo shutdown -c` bricht es wieder ab. Statt `+10` kannst "
   "du auch eine Uhrzeit wie `22:30` angeben.",
   "`+10` schedules the shutdown in ten minutes, and `sudo shutdown -c` cancels it. Instead of `+10` you can also "
   "give a time such as `22:30`.")

# ============================================================================ Netzwerk
_kat("netzwerk")

_c("ping",
   ["Wie prüfe ich, ob ein Server erreichbar ist?",
    "ping nur 4 mal",
    "ping befehl linux",
    "Habe ich Internet? Wie teste ich das im Terminal?"],
   ["How do I check if a server is reachable?",
    "ping only 4 times",
    "ping command linux",
    "how do i test my internet connection in the terminal"],
   "ping -c 4 example.com",
   "`-c 4` schickt genau vier Pakete und beendet sich dann, ohne `-c` läuft `ping` unter Linux bis Strg+C. Kommen "
   "Antworten mit Zeitangaben zurück, ist der Server erreichbar; manche Server blockieren Ping allerdings.",
   "`-c 4` sends exactly four packets and then stops; without `-c`, `ping` on Linux runs until Ctrl+C. If replies "
   "with times come back, the server is reachable, although some servers block ping.",
   follow=[("Und wie prüfe ich, ob ein bestimmter Port offen ist?", "And how do I check whether a specific port is open?",
            "nc -zv example.com 443",
            "`-z` prüft nur den Verbindungsaufbau, ohne Daten zu senden, `-v` meldet das Ergebnis, z. B. `succeeded`. "
            "Für Webserver zeigt auch `curl -I https://example.com`, ob eine Antwort kommt.",
            "`-z` only checks whether a connection can be opened without sending data, and `-v` reports the result, "
            "e.g. `succeeded`. For web servers, `curl -I https://example.com` also shows whether there is a response.")])

_c("curl",
   ["Wie rufe ich eine Webseite im Terminal ab?",
    "curl beispiel",
    "Wie teste ich eine API mit curl?",
    "http anfrage aus der shell schicken"],
   ["How do I fetch a web page in the terminal?",
    "curl example",
    "how do i test an api with curl",
    "make an http request from the shell"],
   "curl -s https://example.com",
   "`curl` gibt die Antwort direkt im Terminal aus, `-s` blendet die Fortschrittsanzeige aus. Mit `-L` folgt curl "
   "Weiterleitungen, und `-o seite.html` speichert die Antwort in einer Datei.",
   "`curl` prints the response right in the terminal and `-s` hides the progress meter. `-L` makes curl follow "
   "redirects, and `-o page.html` saves the response to a file.")

_c("curl_O",
   ["Wie lade ich eine Datei mit curl herunter?",
    "curl download datei speichern",
    "curl -O vs -o",
    "datei aus dem internet laden bash"],
   ["How do I download a file with curl?",
    "curl save file",
    "curl -O or -o",
    "download a file from the internet in bash"],
   r"""
curl -O https://example.com/«dateien/bericht.pdf§files/report.pdf»
# «Unter eigenem Namen und mit Weiterleitungen:§Under your own name, following redirects:»
# curl -L -o «handbuch.pdf§manual.pdf» https://example.com/download
""",
   "`-O` speichert die Datei unter dem Namen aus der URL, hier `bericht.pdf`; mit `-o name` wählst du den Namen "
   "selbst. `-L` folgt Weiterleitungen, was bei vielen Download-Links nötig ist.",
   "`-O` saves the file under the name from the URL, here `report.pdf`; `-o name` lets you choose the name "
   "yourself. `-L` follows redirects, which many download links need.")

_c("curl_I",
   ["Wie sehe ich nur die HTTP-Header einer Seite?",
    "curl -I was macht das",
    "http statuscode einer url prüfen"],
   ["How do I see only the HTTP headers of a page?",
    "what does curl -I do",
    "check the http status code of a url"],
   r"""
curl -I https://example.com
# «Nur den Statuscode ausgeben:§Print just the status code:»
# curl -s -o /dev/null -w "%{http_code}\n" https://example.com
""",
   "`-I` schickt eine HEAD-Anfrage und zeigt nur die Header, ganz oben steht der Statuscode wie `200` oder `404`. "
   "Die auskommentierte Zeile gibt nur diesen Code aus, praktisch für Skripte.",
   "`-I` sends a HEAD request and shows only the headers, with the status code such as `200` or `404` at the top. "
   "The commented line prints just that code, which is handy in scripts.")

_c("curl_post",
   ["Wie schicke ich mit curl JSON per POST?",
    "curl post request mit json",
    "Wie teste ich einen POST-Endpunkt im Terminal?"],
   ["How do I send JSON with a POST request using curl?",
    "curl post json",
    "test a post endpoint from the terminal"],
   r"""
curl -X POST https://example.com/api/«nutzer§users» \
  -H "Content-Type: application/json" \
  -d '{"name": "«Test§test»", "«alter§age»": 30}'
""",
   "`-X POST` legt die Methode fest, `-H` setzt den Header und `-d` enthält die Daten; mit `-d` wäre POST auch ohne "
   "`-X` der Standard. Die einfachen Anführungszeichen schützen das JSON vor der Shell.",
   "`-X POST` sets the method, `-H` adds the header and `-d` carries the data; with `-d`, POST would be the default "
   "even without `-X`. The single quotes protect the JSON from the shell.")

_c("wget",
   ["Wie lade ich eine Datei mit wget herunter?",
    "wget beispiel",
    "datei per wget herunterladen"],
   ["How do I download a file with wget?",
    "wget example",
    "fetch a file with wget"],
   "wget https://example.com/«dateien/archiv.zip§files/archive.zip»",
   "`wget` speichert die Datei im aktuellen Ordner unter ihrem Namen aus der URL. Mit `-O name` legst du den "
   "Dateinamen selbst fest.",
   "`wget` saves the file in the current folder under the name from the URL. `-O name` lets you set the file name "
   "yourself.")

_c("wget_resume",
   ["abgebrochenen download fortsetzen",
    "wget download nach abbruch weiterladen",
    "wget -c erklärt"],
   ["resume an interrupted download",
    "continue a partial download with wget",
    "wget -c explained"],
   "wget -c https://example.com/«dateien/archiv.zip§files/archive.zip»",
   "`-c` (continue) lädt eine angefangene Datei an der Abbruchstelle weiter, statt von vorn zu beginnen; das klappt "
   "nur, wenn der Server es unterstützt.",
   "`-c` (continue) picks up a partial file where it stopped instead of starting over; this only works if the server "
   "supports it.")

_c("ssh",
   ["Wie verbinde ich mich per SSH mit einem Server?",
    "ssh befehl beispiel",
    "auf server einloggen terminal"],
   ["How do I connect to a server with SSH?",
    "ssh command example",
    "log into a server from the terminal"],
   r"""
ssh «benutzer§user»@server.example.com
# «Anderer Port:§Different port:» ssh -p 2222 «benutzer§user»@server.example.com
""",
   "Nach dem `@` steht der Servername oder die IP-Adresse; beim ersten Verbinden bestätigst du den Fingerabdruck des "
   "Servers. `-p` wählt einen anderen Port als 22, und `exit` beendet die Verbindung.",
   "After the `@` comes the server name or IP address; on the first connection you confirm the server's "
   "fingerprint. `-p` selects a port other than 22, and `exit` closes the connection.")

_c("ssh_port",
   ["ssh mit anderem port",
    "Wie verbinde ich mich per SSH auf Port 2222?",
    "ssh server hört nicht auf port 22"],
   ["ssh with a different port",
    "how do i ssh to port 2222",
    "the ssh server is not on port 22"],
   "ssh -p 2222 «benutzer§user»@server.example.com",
   "`-p` wählt einen anderen Port als den Standardport 22 (kleines p, bei `scp` ist es das große `-P`). Dauerhaft "
   "trägst du den Port in `~/.ssh/config` ein.",
   "`-p` selects a port other than the default 22 (lowercase p; `scp` uses a capital `-P`). To make it permanent, "
   "put the port into `~/.ssh/config`.")

_c("ssh_key",
   ["Wie erstelle ich einen SSH-Schlüssel?",
    "ssh-keygen und ssh-copy-id",
    "neues ssh schlüsselpaar erzeugen"],
   ["How do I create an SSH key?",
    "ssh-keygen and ssh-copy-id",
    "generate a new ssh key pair"],
   r"""
ssh-keygen -t ed25519 -C "laptop"
# «Den öffentlichen Schlüssel auf den Server kopieren:§Copy the public key to the server:»
# ssh-copy-id «benutzer§user»@server.example.com
""",
   "`ssh-keygen` erzeugt ein Schlüsselpaar in `~/.ssh/`, eine Passphrase schützt den privaten Schlüssel zusätzlich. "
   "`ssh-copy-id` kopiert den öffentlichen Schlüssel auf den Server, danach meldest du dich ohne Server-Passwort an.",
   "`ssh-keygen` creates a key pair in `~/.ssh/`, and a passphrase adds extra protection to the private key. "
   "`ssh-copy-id` copies the public key to the server, after which you log in without the server password.")

_c("ssh_key_login",
   ["ssh ohne passwort einloggen",
    "Wie richte ich den Login per Schlüssel ein?",
    "ssh login mit key statt passwort"],
   ["ssh login without a password",
    "set up key based login for ssh",
    "log in over ssh with a key instead of a password"],
   r"""
ssh-keygen -t ed25519
ssh-copy-id «benutzer§user»@server.example.com
""",
   "`ssh-keygen` erzeugt ein Schlüsselpaar in `~/.ssh/` (einen vorhandenen Schlüssel kannst du auch weiterverwenden), "
   "`ssh-copy-id` hinterlegt den öffentlichen Teil auf dem Server. Danach meldest du dich ohne Server-Passwort an.",
   "`ssh-keygen` creates a key pair in `~/.ssh/` (you can also reuse an existing key), and `ssh-copy-id` puts the "
   "public part on the server. After that you log in without the server password.")

_c("scp",
   ["Wie kopiere ich eine Datei auf einen Server?",
    "scp beispiel",
    "datei per scp hochladen"],
   ["How do I copy a file to a server?",
    "scp example",
    "upload a file over ssh with scp"],
   "scp «bericht.pdf benutzer§report.pdf user»@server.example.com:/home/«benutzer§user»/",
   "Das Format ist `scp quelle ziel`, der Server-Teil sieht aus wie `benutzer@server:pfad`. Ordner kopierst du mit "
   "`-r`, einen anderen Port wählst du mit `-P 2222` (großes P).",
   "The format is `scp source target`, where the server part looks like `user@server:path`. Copy folders with `-r` "
   "and choose another port with `-P 2222` (capital P).")

_c("scp_download",
   ["datei vom server herunterladen per ssh",
    "Wie hole ich eine Datei vom Server auf meinen Rechner?",
    "scp download vom server"],
   ["download a file from a server over ssh",
    "copy a file from the server to my computer",
    "scp download example"],
   "scp «benutzer§user»@server.example.com:/var/log/syslog .",
   "Beim Herunterladen steht der Server-Teil `benutzer@server:pfad` vorn und das Ziel hinten; `.` bedeutet der "
   "aktuelle Ordner.",
   "For a download, the server part `user@server:path` comes first and the target last; `.` means the current folder.")

_c("scp_dir",
   ["scp mit ordner",
    "Wie kopiere ich einen ganzen Ordner auf einen Server?",
    "verzeichnis rekursiv per scp übertragen"],
   ["scp a whole folder",
    "copy a directory to a server with scp",
    "scp -r example"],
   "scp -r «projekt benutzer§project user»@server.example.com:~/",
   "`-r` kopiert den Ordner mit allen Unterordnern in dein Home-Verzeichnis auf dem Server. Für wiederholte "
   "Übertragungen ist `rsync -av` praktischer, weil es nur Änderungen sendet.",
   "`-r` copies the folder with all subfolders into your home directory on the server. For repeated transfers, "
   "`rsync -av` is handier because it only sends changes.")

_c("rsync",
   ["Wie synchronisiere ich zwei Ordner?",
    "rsync -av erklärt",
    "rsync slash am ende unterschied"],
   ["How do I sync two folders?",
    "rsync -av explained",
    "rsync trailing slash difference"],
   "rsync -av «fotos/ /mnt/backup/fotos/§photos/ /mnt/backup/photos/»",
   "`-a` (Archiv) übernimmt Unterordner, Rechte und Zeitstempel, `-v` zeigt die übertragenen Dateien. Der "
   "Schrägstrich hinter `fotos/` bedeutet „den Inhalt kopieren“, ohne ihn entsteht im Ziel ein zusätzlicher Ordner "
   "`fotos`.",
   "`-a` (archive) keeps subfolders, permissions and timestamps, and `-v` lists the transferred files. The trailing "
   "slash in `photos/` means \"copy the contents\"; without it you get an extra `photos` folder inside the target.",
   follow=[("Und vorher nur testen, was passieren würde?", "And just test first what would happen?",
            r"""
rsync -avn «fotos/ /mnt/backup/fotos/§photos/ /mnt/backup/photos/»
# «Auch mit Löschen im Ziel erst nur testen:§Test deletion in the target first, too:»
# rsync -avn --delete «fotos/ /mnt/backup/fotos/§photos/ /mnt/backup/photos/»
""",
            "`-n` (`--dry-run`) zeigt nur an, was übertragen würde, ohne etwas zu ändern. Mit `--delete` würde rsync "
            "im Ziel auch Dateien entfernen, die es in der Quelle nicht mehr gibt; teste das immer zuerst.",
            "`-n` (`--dry-run`) only shows what would be transferred without changing anything. With `--delete`, "
            "rsync would also remove files from the target that no longer exist in the source; always test it first.")])

_c("rsync_server",
   ["backup mit rsync auf einen server",
    "ordner per rsync auf einen server kopieren",
    "rsync über ssh sichern"],
   ["back up to a server with rsync",
    "copy a folder to a server with rsync",
    "rsync over ssh"],
   "rsync -avz «projekt/ benutzer§project/ user»@server.example.com:/backup/«projekt§project»/",
   "`-a` übernimmt Unterordner, Rechte und Zeitstempel, `-v` zeigt die Dateien und `-z` komprimiert bei der "
   "Übertragung übers Netz. Der Schrägstrich hinter `projekt/` kopiert den Inhalt in den Zielordner.",
   "`-a` keeps subfolders, permissions and timestamps, `-v` lists the files and `-z` compresses them on the way over "
   "the network. The trailing slash in `project/` copies the contents into the target folder.")

_c("ip",
   ["Wie finde ich meine IP-Adresse heraus?",
    "ip adresse anzeigen linux",
    "ifconfig gibt es nicht, was nun?",
    "welche ip hat mein rechner im netzwerk"],
   ["How do I find my IP address?",
    "show ip address linux",
    "ifconfig not found, what now"],
   r"""
ip a
# «Nur die Adressen:§Addresses only:» hostname -I
""",
   "`ip a` (kurz für `ip addr show`) listet alle Netzwerkschnittstellen mit ihren Adressen, die IPv4-Adresse steht "
   "hinter `inet`. `hostname -I` gibt nur die IP-Adressen des Rechners aus.",
   "`ip a` (short for `ip addr show`) lists all network interfaces with their addresses; the IPv4 address follows "
   "`inet`. `hostname -I` prints only the machine's IP addresses.")

# ============================================================================ Archive
_kat("archive")

_c("tar_create",
   ["Wie packe ich einen Ordner in ein tar.gz-Archiv?",
    "tar.gz erstellen",
    "ordner komprimieren linux",
    "tar -czf erklärt"],
   ["How do I pack a folder into a tar.gz archive?",
    "create a tar.gz",
    "compress a folder linux",
    "tar -czf explained"],
   "tar -czf «projekt.tar.gz projekt/§project.tar.gz project/»",
   "`-c` erstellt ein Archiv, `-z` komprimiert mit gzip und `-f` gibt den Dateinamen an, deshalb steht `f` am Ende "
   "der Optionen. Mit `-v` siehst du jede Datei, und `--exclude='*.log'` vor dem Ordnernamen lässt Dateien weg.",
   "`-c` creates an archive, `-z` compresses it with gzip and `-f` names the file, which is why `f` comes last "
   "among the options. `-v` lists every file, and `--exclude='*.log'` before the folder name leaves files out.",
   follow=[("Und wie entpacke ich es wieder?", "And how do I extract it again?", "tar -xzf «projekt.tar.gz§project.tar.gz»",
            "`-x` entpackt in den aktuellen Ordner; mit `-C ziel/` wählst du einen anderen, bereits vorhandenen Ordner.",
            "`-x` extracts into the current folder; `-C target/` chooses another folder that must already exist.")])

_c("tar_extract",
   ["Wie entpacke ich eine tar.gz-Datei?",
    "tar.gz entpacken",
    "tgz datei öffnen linux"],
   ["How do I extract a tar.gz file?",
    "extract tar.gz",
    "unpack a tgz file linux"],
   r"""
tar -xzf «archiv.tar.gz§archive.tar.gz»
# «In einen anderen, vorhandenen Ordner:§Into another, existing folder:» tar -xzf «archiv.tar.gz -C /tmp/ziel§archive.tar.gz -C /tmp/target»
""",
   "`-x` entpackt, `-z` steht für gzip und `-f` für die Archivdatei; ohne weitere Option landet alles im aktuellen "
   "Ordner. Mit `-C` wählst du einen anderen.",
   "`-x` extracts, `-z` stands for gzip and `-f` for the archive file; by default everything goes into the current "
   "folder. `-C` picks another one.")

_c("tar_extract_to",
   ["tar in einen bestimmten ordner entpacken",
    "tar.gz in ein anderes verzeichnis entpacken",
    "tar -C beim entpacken"],
   ["extract a tar into a specific folder",
    "unpack a tar.gz into another directory",
    "extract with tar -C"],
   r"""
mkdir -p /tmp/«ziel§target»
tar -xzf «archiv.tar.gz§archive.tar.gz» -C /tmp/«ziel§target»
""",
   "`-C` wählt den Zielordner, der schon existieren muss, deshalb legt `mkdir -p` ihn vorher an.",
   "`-C` picks the target folder, which must already exist, so `mkdir -p` creates it first.")

_c("tar_list",
   ["Wie sehe ich, was in einem tar.gz-Archiv steckt, ohne es zu entpacken?",
    "inhalt von tar anzeigen",
    "tar -tzf"],
   ["How do I list the contents of a tar.gz without extracting it?",
    "show the contents of a tar file",
    "tar -tzf usage"],
   "tar -tzf «archiv.tar.gz§archive.tar.gz»",
   "`-t` listet alle Dateien im Archiv auf, ohne etwas zu entpacken. Mit zusätzlichem `-v` siehst du Rechte, Größe "
   "und Datum wie bei `ls -l`.",
   "`-t` lists all files in the archive without extracting anything. Add `-v` to see permissions, size and date "
   "like with `ls -l`.")

_c("tar_xz",
   ["Wie entpacke ich eine .tar.xz-Datei?",
    "tar.xz entpacken",
    "tar.xz archiv öffnen"],
   ["How do I extract a .tar.xz file?",
    "extract tar.xz",
    "open a tar.xz archive"],
   "tar -xf «archiv.tar.xz§archive.tar.xz»",
   "GNU tar erkennt die Kompression beim Entpacken selbst, deshalb reicht `-xf`; ausdrücklich angeben kannst du xz "
   "mit `-J`.",
   "GNU tar detects the compression by itself when extracting, so `-xf` is enough; `-J` names xz explicitly.")

_c("tar_bz2",
   ["tar.bz2 öffnen",
    "Wie entpacke ich eine .tar.bz2-Datei?",
    "tar.bz2 entpacken linux"],
   ["open a tar.bz2 file",
    "How do I extract a .tar.bz2 file?",
    "extract tar.bz2 on linux"],
   "tar -xjf «archiv.tar.bz2§archive.tar.bz2»",
   "`-x` entpackt, `-j` steht für bzip2 und `-f` für die Archivdatei. GNU tar erkennt das auch selbst, sodass "
   "`tar -xf` ebenfalls geht.",
   "`-x` extracts, `-j` stands for bzip2 and `-f` for the archive file. GNU tar also detects this itself, so "
   "`tar -xf` works too.")

_c("zip",
   ["Wie erstelle ich eine ZIP-Datei?",
    "ordner zippen linux",
    "zip -r beispiel"],
   ["How do I create a ZIP file?",
    "zip a folder linux",
    "zip -r example"],
   "zip -r «fotos.zip fotos/§photos.zip photos/»",
   "`-r` packt den Ordner mit allen Unterordnern ein. Fehlt das Programm, installierst du es mit "
   "`sudo apt install zip`.",
   "`-r` adds the folder with all its subfolders. If the program is missing, install it with `sudo apt install zip`.",
   follow=[("Und wie entpacke ich das?", "And how do I extract it?", "unzip «fotos.zip§photos.zip»",
            "`unzip` entpackt in den aktuellen Ordner, mit `-d ziel/` in einen eigenen Ordner.",
            "`unzip` extracts into the current folder, or into a folder of your choice with `-d target/`.")])

_c("zip_files",
   ["zip archiv aus mehreren dateien",
    "Wie packe ich ein paar Dateien in eine ZIP?",
    "einzelne dateien zippen"],
   ["zip several files into one archive",
    "How do I put a few files into a zip?",
    "create a zip from selected files"],
   "zip «dokumente.zip brief.txt lebenslauf.pdf§documents.zip letter.txt resume.pdf»",
   "Nach dem Namen des Archivs zählst du die Dateien auf, die hinein sollen. Für ganze Ordner brauchst du "
   "zusätzlich `-r`.",
   "After the archive name you list the files that should go into it. For whole folders you also need `-r`.")

_c("unzip",
   ["Wie entpacke ich eine ZIP-Datei?",
    "zip entpacken linux",
    "unzip befehl beispiel"],
   ["How do I unzip a file?",
    "extract zip linux",
    "unzip command example"],
   r"""
unzip «archiv.zip§archive.zip»
# «In einen eigenen Ordner:§Into its own folder:» unzip «archiv.zip -d ziel/§archive.zip -d target/»
""",
   "`unzip` entpackt in den aktuellen Ordner, mit `-d` in einen eigenen Zielordner, der bei Bedarf angelegt wird.",
   "`unzip` extracts into the current folder, or with `-d` into a target folder that is created if needed.")

_c("unzip_to",
   ["unzip in ordner",
    "Wie entpacke ich eine ZIP in ein bestimmtes Verzeichnis?",
    "zip in anderen ordner entpacken"],
   ["unzip into a folder",
    "extract a zip into a specific directory",
    "unzip to another directory"],
   "unzip «archiv.zip -d ziel/§archive.zip -d target/»",
   "`-d` legt den Zielordner fest; fehlt er, legt `unzip` ihn an.",
   "`-d` sets the target folder, and `unzip` creates it if it doesn't exist.")

_c("unzip_list",
   ["Was ist in einer ZIP-Datei drin?",
    "inhalt einer zip anzeigen ohne entpacken",
    "dateiliste einer zip anzeigen"],
   ["what's inside a zip file",
    "list the contents of a zip without extracting",
    "show the files in a zip"],
   "unzip -l «archiv.zip§archive.zip»",
   "`-l` listet alle Dateien mit Größe und Datum auf, ohne etwas zu entpacken.",
   "`-l` lists all files with size and date without extracting anything.")

_c("gzip",
   ["Wie komprimiere ich eine einzelne Datei mit gzip?",
    "gzip und gunzip",
    "gzip ohne das original zu löschen"],
   ["How do I compress a single file with gzip?",
    "gzip and gunzip",
    "gzip without deleting the original"],
   r"""
gzip -k «daten.csv§data.csv»
# «Wieder entpacken:§Unpack again:» gunzip «daten.csv.gz§data.csv.gz»
""",
   "`-k` erzeugt `daten.csv.gz` und behält das Original, ohne `-k` ersetzt `gzip` die Datei. `gunzip` entpackt "
   "wieder, und `zcat daten.csv.gz` zeigt den Inhalt, ohne zu entpacken.",
   "`-k` creates `data.csv.gz` and keeps the original; without `-k`, `gzip` replaces the file. `gunzip` unpacks it "
   "again, and `zcat data.csv.gz` shows the contents without extracting.")

_c("gunzip",
   [".gz datei entpacken",
    "Wie entpacke ich eine .gz-Datei?",
    "gunzip befehl"],
   ["extract a .gz file",
    "How do I decompress a .gz file?",
    "gunzip usage"],
   r"""
gunzip «daten.csv.gz§data.csv.gz»
# «Die .gz-Datei behalten:§Keep the .gz file:» gunzip -k «daten.csv.gz§data.csv.gz»
""",
   "`gunzip` stellt `daten.csv` wieder her und entfernt dabei die `.gz`-Datei, mit `-k` bleibt sie erhalten. Für "
   "`.tar.gz`-Archive nimmst du stattdessen `tar -xzf`.",
   "`gunzip` restores `data.csv` and removes the `.gz` file; with `-k` it is kept. For `.tar.gz` archives use "
   "`tar -xzf` instead.")

# ============================================================================ Umleitungen und Pipes
_kat("umleitungen")

_c("redirect",
   ["Wie speichere ich die Ausgabe eines Befehls in einer Datei?",
    "ausgabe in datei umleiten",
    "was macht > in bash",
    "Befehlsausgabe in eine Textdatei schreiben"],
   ["How do I save the output of a command to a file?",
    "redirect output to a file",
    "what does > do in bash"],
   "ls -la > «liste.txt§list.txt»",
   "`>` schreibt die Ausgabe in `liste.txt` und überschreibt die Datei, falls sie schon existiert. Zum Anhängen "
   "statt Überschreiben nimmst du `>>`.",
   "`>` writes the output to `list.txt` and overwrites the file if it already exists. To append instead of "
   "overwriting, use `>>`.",
   follow=[("Und wie hänge ich etwas an, ohne zu überschreiben?", "And how do I append without overwriting?",
            'echo "«Neue Zeile§New line»" >> «liste.txt§list.txt»',
            "`>>` hängt die Ausgabe ans Ende der Datei an, der bisherige Inhalt bleibt erhalten.",
            "`>>` appends the output to the end of the file and keeps the existing content.")])

_c("append",
   ["Wie hänge ich Text an eine Datei an?",
    "zeile an datei anhängen bash",
    "unterschied zwischen > und >>",
    "echo in datei anhängen"],
   ["How do I append text to a file?",
    "append a line to a file bash",
    "difference between > and >>"],
   'echo "«Neuer Eintrag§New entry»" >> «notizen.txt§notes.txt»',
   "`>>` hängt die Ausgabe ans Ende der Datei an und legt sie an, falls sie fehlt. Ein einzelnes `>` würde den "
   "bisherigen Inhalt dagegen überschreiben.",
   "`>>` appends the output to the end of the file and creates it if it doesn't exist. A single `>` would overwrite "
   "the existing content instead.")

_c("stderr",
   ["Wie leite ich Fehlermeldungen in eine Datei um?",
    "stderr in datei schreiben",
    "was bedeutet 2>",
    "nur fehler speichern bash"],
   ["How do I redirect error messages to a file?",
    "write stderr to a file",
    "what does 2> mean"],
   'find / -name "*.conf" 2> «fehler.log§errors.log»',
   "Die `2` steht für den Fehlerkanal (stderr), `1` wäre die normale Ausgabe (stdout). Hier erscheinen die Treffer "
   "weiter im Terminal, Fehlermeldungen wie „Keine Berechtigung“ landen dagegen in `fehler.log`.",
   "The `2` stands for the error stream (stderr), `1` would be normal output (stdout). The matches still appear in "
   "the terminal, while error messages like \"Permission denied\" go to `errors.log`.")

_c("stderr_both",
   ["Wie leite ich Ausgabe und Fehler in dieselbe Datei um?",
    "2>&1 erklärt",
    "stdout und stderr zusammen speichern",
    "alles in eine logdatei schreiben"],
   ["How do I redirect both output and errors to the same file?",
    "2>&1 explained",
    "save stdout and stderr together"],
   r"""
./«skript.sh > ausgabe.log§script.sh > output.log» 2>&1
# «Kurzform in Bash:§Short form in bash:» ./«skript.sh &> ausgabe.log§script.sh &> output.log»
""",
   "`2>&1` leitet die Fehler dorthin, wohin die normale Ausgabe gerade geht; deshalb muss es hinter `> ausgabe.log` "
   "stehen. In Bash ist `&>` die kürzere Schreibweise für dasselbe.",
   "`2>&1` sends errors to wherever normal output currently goes, which is why it has to come after "
   "`> output.log`. In bash, `&>` is a shorter way to write the same thing.",
   follow=[("Und wie verwerfe ich die Ausgabe ganz?", "And how do I discard the output completely?",
            "./«skript.sh§script.sh» > /dev/null 2>&1",
            "`/dev/null` verschluckt alles, was hineingeschrieben wird; so bleiben Terminal und Dateien sauber.",
            "`/dev/null` swallows everything written to it, so neither the terminal nor any file gets the output.")])

_c("devnull",
   ["Wie unterdrücke ich die Ausgabe eines Befehls komplett?",
    "ausgabe verwerfen /dev/null",
    "Was ist /dev/null?"],
   ["How do I completely suppress a command's output?",
    "discard output to /dev/null",
    "what is /dev/null"],
   "./«skript.sh§script.sh» > /dev/null 2>&1",
   "`/dev/null` ist ein Spezialgerät, das alles verschluckt, was hineingeschrieben wird. `> /dev/null` verwirft die "
   "normale Ausgabe, `2>&1` zusätzlich die Fehlermeldungen; der Exit-Code steht trotzdem in `$?`.",
   "`/dev/null` is a special device that swallows everything written to it. `> /dev/null` discards normal output, "
   "`2>&1` the error messages as well; the exit code is still available in `$?`.")

_c("pipe",
   ["Was macht der Pipe-Operator | ?",
    "pipe in bash erklärt",
    "Wie gebe ich die Ausgabe eines Befehls an einen anderen weiter?",
    "befehle verketten mit |"],
   ["What does the pipe operator | do?",
    "bash pipe explained",
    "how do i pass the output of one command to another"],
   r"""
du -sh * | sort -h
# «Noch ein Beispiel, die Prozessliste filtern:§Another example, filtering the process list:» ps aux | grep ssh
""",
   "`|` leitet die Ausgabe des linken Befehls als Eingabe an den rechten weiter. Hier sortiert `sort -h` die Größen, "
   "die `du` für alle Einträge im Ordner ausgibt.",
   "`|` passes the output of the command on the left as input to the command on the right. Here `sort -h` sorts the "
   "sizes that `du` prints for every entry in the folder.")

_c("tee",
   ["Wie zeige ich eine Ausgabe an und speichere sie gleichzeitig?",
    "tee befehl",
    "ausgabe im terminal und in datei",
    "tee -a zum anhängen"],
   ["How do I show output and save it at the same time?",
    "tee command",
    "output to terminal and file"],
   "./build.sh 2>&1 | tee build.log",
   "`tee` schreibt seine Eingabe sowohl ins Terminal als auch in die Datei. Mit `tee -a` wird an die Datei "
   "angehängt, und `2>&1` sorgt dafür, dass auch Fehlermeldungen mitgeschrieben werden.",
   "`tee` writes its input both to the terminal and to the file. `tee -a` appends to the file, and `2>&1` makes "
   "sure error messages are captured too.")

_c("sudo_tee",
   ["Warum funktioniert sudo echo > /etc/datei nicht?",
    "mit sudo in eine systemdatei schreiben",
    "permission denied trotz sudo bei umleitung"],
   ["Why doesn't sudo echo > /etc/file work?",
    "write to a system file with sudo",
    "permission denied with sudo and redirection"],
   'echo "127.0.0.1 testserver" | sudo tee -a /etc/hosts > /dev/null',
   "Die Umleitung `>` führt deine eigene Shell ohne Root-Rechte aus, `sudo` gilt nur für `echo`. Mit `sudo tee -a` "
   "schreibt ein Programm mit Root-Rechten in die Datei; `> /dev/null` verhindert, dass die Zeile zusätzlich im "
   "Terminal erscheint.",
   "The `>` redirection is done by your own shell without root rights; `sudo` only applies to `echo`. With "
   "`sudo tee -a`, a program running as root writes to the file; `> /dev/null` keeps the line from also showing up "
   "in the terminal.")

_c("xargs",
   ["Was macht xargs?",
    "xargs beispiel",
    "ausgabe als argumente an einen befehl übergeben"],
   ["What does xargs do?",
    "xargs example",
    "pass output as arguments to a command"],
   'find . -name "*.txt" -print0 | xargs -0 wc -l',
   "`xargs` baut aus seiner Eingabe Argumente für einen Befehl, hier bekommt `wc -l` alle gefundenen `.txt`-Dateien "
   "und zählt ihre Zeilen. `-print0` und `-0` trennen die Namen mit Nullbytes, damit auch Leerzeichen funktionieren.",
   "`xargs` turns its input into arguments for a command; here `wc -l` receives all `.txt` files found and counts "
   "their lines. `-print0` and `-0` separate the names with null bytes so that spaces work too.")

_c("xargs_rm",
   ["gefundene dateien mit xargs löschen",
    "find und xargs rm kombinieren",
    "Wie lösche ich alle Treffer von find mit xargs?"],
   ["delete found files with xargs",
    "find piped to xargs rm",
    "how do i remove every file that find returns using xargs"],
   r"""
find . -name "*.bak"
find . -name "*.bak" -print0 | xargs -0 rm -f --
""",
   "Die erste Zeile zeigt, was betroffen ist; die zweite übergibt alle gefundenen `.bak`-Dateien an `rm`. `-print0` "
   "und `-0` schützen Namen mit Leerzeichen, gelöschte Dateien sind endgültig weg.",
   "The first line shows what is affected; the second passes all `.bak` files found to `rm`. `-print0` and `-0` "
   "protect names with spaces, and deleted files are gone for good.")

_c("heredoc",
   ["here document bash",
    "cat << EOF erklärt",
    "mehrzeiligen text in einem skript ausgeben"],
   ["heredoc in bash",
    "cat << EOF explained",
    "print several lines of text in bash"],
   r"""
cat << 'EOF'
name=«meinprojekt§myproject»
port=8080
debug=false
EOF
""",
   "Alles zwischen `<< 'EOF'` und der Zeile `EOF` geht als Eingabe an `cat` und wird so ausgegeben. Ohne die "
   "Anführungszeichen um `EOF` ersetzt die Shell Variablen wie `$HOME`; `cat > datei << 'EOF'` schreibt in eine Datei.",
   "Everything between `<< 'EOF'` and the `EOF` line is passed to `cat` as input and printed. Without the quotes "
   "around `EOF`, the shell expands variables like `$HOME`; `cat > file << 'EOF'` writes to a file.")

_c("heredoc_file",
   ["Wie schreibe ich mehrere Zeilen auf einmal in eine Datei?",
    "mehrzeiligen text in datei schreiben",
    "datei mit heredoc erstellen"],
   ["How do I write several lines to a file at once?",
    "write multiple lines to a file in bash",
    "create a file with a heredoc"],
   r"""
cat > config.txt << 'EOF'
name=«meinprojekt§myproject»
port=8080
debug=false
EOF
""",
   "Alles zwischen `<< 'EOF'` und der Zeile `EOF` landet in der Datei; `>` überschreibt sie, `>>` würde anhängen. "
   "Mit `'EOF'` in Anführungszeichen werden Variablen wie `$HOME` nicht ersetzt, ohne Anführungszeichen schon.",
   "Everything between `<< 'EOF'` and the `EOF` line goes into the file; `>` overwrites it, `>>` would append. With "
   "`'EOF'` in quotes, variables like `$HOME` are not expanded; without quotes they are.")

_c("chaining",
   ["Was ist der Unterschied zwischen &&, || und ; in Bash?",
    "befehle nacheinander ausführen",
    "nur ausführen, wenn der erste befehl klappt",
    "Mehrere Befehle in einer Zeile ausführen"],
   ["What's the difference between &&, || and ; in bash?",
    "run commands one after another",
    "run a command only if the first one succeeds"],
   r"""
cd /tmp && ls
ping -c 1 example.com > /dev/null || echo "«Keine Verbindung§No connection»"
date; uptime
""",
   "`&&` führt den zweiten Befehl nur aus, wenn der erste erfolgreich war, `||` nur, wenn er fehlgeschlagen ist. "
   "`;` führt beide nacheinander aus, unabhängig vom Ergebnis.",
   "`&&` runs the second command only if the first one succeeded, `||` only if it failed. `;` runs both one after "
   "the other regardless of the result.")

# ============================================================================ Variablen und Umgebung
_kat("variablen")

_c("variable",
   ["Wie lege ich eine Variable in Bash an?",
    "variable setzen und ausgeben",
    "bash variable zuweisen gibt fehler",
    "Warum geht name = wert in Bash nicht?"],
   ["How do I create a variable in bash?",
    "set and print a variable",
    "why doesn't name = value work in bash"],
   r"""
name="«Welt§world»"
echo "«Hallo§Hello» $name"
file="«bericht§report»"
echo "${file}_final.txt"
""",
   "Um das `=` dürfen keine Leerzeichen stehen, sonst hält Bash `name` für einen Befehl. Mit `$name` liest du den "
   "Wert, `${file}_final.txt` trennt den Namen sauber vom folgenden Text; setze Variablen beim Lesen in "
   "Anführungszeichen.",
   "There must be no spaces around `=`, otherwise bash treats `name` as a command. `$name` reads the value, and "
   "`${file}_final.txt` separates the name cleanly from the text that follows; quote variables when you use them.")

_c("export",
   ["Was macht export in Bash?",
    "umgebungsvariable setzen linux",
    "export variable erklärt",
    "Wie mache ich eine Variable für Programme sichtbar?"],
   ["What does export do in bash?",
    "set an environment variable linux",
    "make a variable visible to programs"],
   r"""
export API_URL="https://api.example.com"
echo "$API_URL"
""",
   "`export` macht die Variable zu einer Umgebungsvariablen, die auch Programme und Skripte sehen, die aus dieser "
   "Shell gestartet werden. Sie gilt nur bis zum Schließen des Terminals; dauerhaft trägst du die Zeile in "
   "`~/.bashrc` ein.",
   "`export` turns the variable into an environment variable that programs and scripts started from this shell can "
   "see. It only lasts until you close the terminal; to keep it, add the line to `~/.bashrc`.",
   follow=[("Wie bleibt das dauerhaft?", "How do I make it permanent?",
            r"""
echo 'export API_URL="https://api.example.com"' >> ~/.bashrc
source ~/.bashrc
""",
            "Die Zeile landet am Ende von `~/.bashrc` und wird in jedem neuen Terminal ausgeführt; `source` lädt sie "
            "sofort in die aktuelle Shell.",
            "The line is appended to `~/.bashrc` and runs in every new terminal; `source` loads it into the current "
            "shell right away.")])

_c("path",
   ["Wie zeige ich den PATH an?",
    "Was ist die PATH-Variable?",
    "path variable ausgeben"],
   ["How do I show my PATH?",
    "what is the PATH variable",
    "print the PATH"],
   r"""
echo "$PATH"
# «Ein Ordner pro Zeile:§One folder per line:» echo "$PATH" | tr ':' '\n'
""",
   "`PATH` enthält die Ordner, in denen die Shell nach Programmen sucht, getrennt durch Doppelpunkte. Die "
   "auskommentierte Zeile zeigt jeden Ordner in einer eigenen Zeile.",
   "`PATH` holds the folders where the shell looks for programs, separated by colons. The commented line shows each "
   "folder on its own line.")

_c("path_add",
   ["eigenen ordner zum path hinzufügen",
    "command not found, obwohl das programm installiert ist",
    "path erweitern linux"],
   ["add a folder to PATH",
    "command not found even though the program is installed",
    "extend my PATH with a new directory"],
   'export PATH="$HOME/.local/bin:$PATH"',
   "Die Zeile stellt `~/.local/bin` an den Anfang des `PATH`, sodass Programme darin gefunden werden. Sie gilt nur "
   "für die aktuelle Shell; dauerhaft trägst du sie in `~/.bashrc` ein.",
   "This puts `~/.local/bin` at the front of `PATH`, so programs in it are found. It only applies to the current "
   "shell; add the line to `~/.bashrc` to make it permanent.")

_c("env",
   ["Wie zeige ich alle Umgebungsvariablen an?",
    "env und printenv",
    "welche umgebungsvariablen sind gesetzt"],
   ["How do I list all environment variables?",
    "env and printenv",
    "which environment variables are set"],
   r"""
env
# «Nur eine Variable:§A single variable:» printenv HOME
# «Sortiert:§Sorted:» env | sort
""",
   "`env` listet alle Umgebungsvariablen auf, `printenv HOME` gibt nur den Wert einer Variablen aus. Mit "
   "`env NAME=wert befehl` setzt du eine Variable nur für einen einzigen Befehl.",
   "`env` lists all environment variables, and `printenv HOME` prints the value of a single one. "
   "`env NAME=value command` sets a variable for just one command.")

_c("bashrc",
   ["Was ist die .bashrc?",
    "wo speichere ich dauerhafte einstellungen für bash",
    "bashrc bearbeiten"],
   ["What is .bashrc?",
    "where do i put permanent bash settings",
    "edit my bashrc"],
   r"""
nano ~/.bashrc
# «Änderungen danach laden:§Load the changes afterwards:» source ~/.bashrc
""",
   "`~/.bashrc` wird bei jedem neuen interaktiven Bash-Terminal ausgeführt; dort gehören Aliase, `export`-Zeilen und "
   "eigene Funktionen hin. `source ~/.bashrc` (oder kurz `. ~/.bashrc`) übernimmt Änderungen sofort in der "
   "aktuellen Shell.",
   "`~/.bashrc` runs in every new interactive bash terminal; that's where aliases, `export` lines and your own "
   "functions go. `source ~/.bashrc` (or just `. ~/.bashrc`) applies changes to the current shell right away.")

_c("bashrc_reload",
   ["bashrc neu laden ohne terminal neu zu starten",
    "source ~/.bashrc was macht das",
    "änderungen in der bashrc übernehmen"],
   ["reload bashrc without restarting the terminal",
    "what does source ~/.bashrc do",
    "apply bashrc changes right away"],
   "source ~/.bashrc",
   "`source` führt die Datei in der aktuellen Shell aus, so gelten neue Aliase und `export`-Zeilen sofort; kurz geht "
   "auch `. ~/.bashrc`.",
   "`source` runs the file in the current shell, so new aliases and `export` lines apply at once; `. ~/.bashrc` is "
   "the short form.")

_c("alias",
   ["Wie lege ich einen Alias an?",
    "abkürzung für befehl erstellen bash",
    "alias ll erstellen",
    "Wie mache ich mir eine Abkürzung für einen langen Befehl?"],
   ["How do I create an alias?",
    "make a shortcut for a command bash",
    "create alias ll"],
   r"""
alias ll='ls -la'
# «Alle Aliase anzeigen:§Show all aliases:» alias
# «Wieder entfernen:§Remove it again:» unalias ll
""",
   "Mit `alias ll='ls -la'` kannst du ab sofort `ll` statt `ls -la` tippen; `alias` ohne Argumente zeigt alle "
   "Aliase, `unalias` entfernt einen. Ein so angelegter Alias gilt nur in der aktuellen Shell.",
   "After `alias ll='ls -la'` you can type `ll` instead of `ls -la`; `alias` without arguments lists all aliases "
   "and `unalias` removes one. An alias created like this only lasts for the current shell.",
   follow=[("Und dauerhaft?", "And permanently?",
            r"""
echo "alias ll='ls -la'" >> ~/.bashrc
source ~/.bashrc
""",
            "So steht der Alias in `~/.bashrc` und ist in jedem neuen Terminal verfügbar.",
            "That puts the alias into `~/.bashrc`, so it is available in every new terminal.")])

_c("unset",
   ["Wie lösche ich eine Variable in Bash?",
    "variable entfernen mit unset",
    "umgebungsvariable wieder löschen"],
   ["How do I delete a variable in bash?",
    "unset a variable",
    "remove an environment variable"],
   r"""
unset API_URL
echo "${API_URL:-«nicht gesetzt§not set»}"
""",
   "`unset` entfernt die Variable aus der aktuellen Shell, auch eine mit `export` gesetzte. "
   "`${API_URL:-nicht gesetzt}` gibt einen Ersatztext aus, wenn die Variable leer oder nicht gesetzt ist.",
   "`unset` removes the variable from the current shell, including one set with `export`. "
   "`${API_URL:-not set}` prints a fallback text if the variable is empty or unset.")

_c("which_shell",
   ["Welche Shell benutze ich gerade?",
    "bin ich in bash oder zsh",
    "welche shell läuft in diesem terminal"],
   ["Which shell am I using?",
    "am i in bash or zsh",
    "what shell is this terminal running"],
   r"""
echo "$0"
# «Standard-Login-Shell:§Default login shell:» echo "$SHELL"
""",
   "`$0` nennt die Shell, in der du gerade tippst, z. B. `bash` oder `-zsh`. `$SHELL` zeigt deine "
   "Standard-Login-Shell, die davon abweichen kann.",
   "`$0` names the shell you are typing in right now, e.g. `bash` or `-zsh`. `$SHELL` shows your default login "
   "shell, which may differ.")

_c("bash_version",
   ["bash version anzeigen",
    "Welche Bash-Version habe ich?",
    "bash --version"],
   ["show the bash version",
    "which version of bash do i have",
    "check my bash version"],
   "bash --version",
   "`bash --version` gibt die Version der installierten Bash aus; in einer laufenden Bash steht sie auch in "
   "`$BASH_VERSION`.",
   "`bash --version` prints the version of the installed bash; inside a running bash it is also in "
   "`$BASH_VERSION`.")

# ============================================================================ Paketverwaltung
_kat("pakete")

_c("apt_update",
   ["Wie aktualisiere ich mein Ubuntu-System?",
    "apt update und upgrade",
    "updates installieren im terminal",
    "Was ist der Unterschied zwischen apt update und apt upgrade?"],
   ["How do I update my Ubuntu system?",
    "apt update and upgrade",
    "install updates from the terminal",
    "difference between apt update and apt upgrade"],
   "sudo apt update && sudo apt upgrade",
   "`apt update` lädt nur die aktuellen Paketlisten, `apt upgrade` installiert danach die verfügbaren Updates. Mit "
   "`-y` bestätigst du die Rückfrage automatisch.",
   "`apt update` only downloads the current package lists, then `apt upgrade` installs the available updates. "
   "`-y` answers the confirmation prompt automatically.")

_c("apt_install",
   ["Wie installiere ich ein Programm mit apt?",
    "paket installieren ubuntu",
    "apt install beispiel",
    "Wie installiere ich curl?"],
   ["How do I install a program with apt?",
    "install a package on ubuntu",
    "apt install example",
    "how do i install curl"],
   "sudo apt install curl",
   "`apt install` lädt das Paket samt Abhängigkeiten herunter und installiert es; mehrere Pakete trennst du mit "
   "Leerzeichen. Führe vorher `sudo apt update` aus, damit die Paketlisten aktuell sind.",
   "`apt install` downloads the package with its dependencies and installs it; separate several packages with "
   "spaces. Run `sudo apt update` first so the package lists are current.",
   follow=[("Und wie deinstalliere ich es wieder?", "And how do I uninstall it again?",
            r"""
sudo apt remove curl
# «Nicht mehr benötigte Abhängigkeiten entfernen:§Remove dependencies that are no longer needed:» sudo apt autoremove
""",
            "`remove` entfernt das Programm, `purge` zusätzlich seine Systemkonfiguration, und `autoremove` löscht "
            "nicht mehr benötigte Abhängigkeiten.",
            "`remove` uninstalls the program, `purge` also deletes its system configuration, and `autoremove` cleans "
            "up dependencies that are no longer needed.")])

_c("apt_remove",
   ["Wie deinstalliere ich ein Paket?",
    "programm entfernen ubuntu",
    "apt remove vs purge"],
   ["How do I uninstall a package?",
    "remove a program on ubuntu",
    "apt remove or purge"],
   r"""
sudo apt remove htop
# «Samt Konfigurationsdateien:§Including its configuration files:» sudo apt purge htop
""",
   "`remove` deinstalliert das Programm und lässt seine Konfigurationsdateien im System stehen, `purge` löscht sie "
   "mit. Nicht mehr benötigte Abhängigkeiten räumt `sudo apt autoremove` auf.",
   "`remove` uninstalls the program but keeps its system configuration files, while `purge` deletes them too. "
   "`sudo apt autoremove` cleans up dependencies that are no longer needed.")

_c("apt_autoremove",
   ["nicht mehr benötigte pakete löschen",
    "apt autoremove",
    "Wie entferne ich verwaiste Abhängigkeiten unter Ubuntu?"],
   ["delete packages that are no longer needed",
    "how to clean up unused dependencies with apt",
    "what does apt autoremove do"],
   "sudo apt autoremove",
   "`autoremove` entfernt Pakete, die nur als Abhängigkeit installiert wurden und die kein anderes Paket mehr "
   "braucht. Sieh dir die Liste an, bevor du bestätigst.",
   "`autoremove` removes packages that were only installed as dependencies and that nothing else needs anymore. "
   "Check the list before you confirm.")

_c("apt_search",
   ["Wie suche ich nach einem Paket?",
    "apt search beispiel",
    "Wie finde ich heraus, wie ein Paket heißt?"],
   ["How do I search for a package?",
    "apt search example",
    "how do i find out what a package is called"],
   "apt search json",
   "`apt search` durchsucht Paketnamen und Beschreibungen nach dem Begriff; `sudo` brauchst du dafür nicht.",
   "`apt search` searches package names and descriptions for the term; no `sudo` needed.")

_c("apt_show",
   ["infos zu einem paket anzeigen",
    "apt show beispiel",
    "Welche Version eines Pakets würde apt installieren?"],
   ["show info about a package",
    "apt show example",
    "which version of a package would apt install"],
   "apt show jq",
   "`apt show` zeigt Version, Größe, Abhängigkeiten und Beschreibung eines Pakets, ohne etwas zu installieren.",
   "`apt show` displays the version, size, dependencies and description of a package without installing anything.")

_c("apt_list",
   ["Wie sehe ich, ob ein Paket installiert ist?",
    "installierte pakete anzeigen",
    "ist nginx schon installiert"],
   ["How do I check whether a package is installed?",
    "list installed packages",
    "is nginx installed already"],
   "apt list --installed 2>/dev/null | grep nginx",
   "`apt list --installed` listet alle installierten Pakete, `grep` filtert nach dem Namen und `2>/dev/null` blendet "
   "einen Warnhinweis von apt aus. Ohne `| grep` siehst du die ganze Liste.",
   "`apt list --installed` lists all installed packages, `grep` filters by name and `2>/dev/null` hides a warning "
   "from apt. Without `| grep` you see the whole list.")

_c("apt_upgradable",
   ["welche updates sind verfügbar",
    "aktualisierbare pakete auflisten",
    "Wie sehe ich, was ein apt upgrade ändern würde?"],
   ["which updates are available",
    "list upgradable packages",
    "what would apt upgrade change"],
   "apt list --upgradable",
   "`apt list --upgradable` zeigt alle Pakete, für die eine neuere Version in den Paketlisten steht. Die Listen "
   "aktualisierst du vorher mit `sudo apt update`.",
   "`apt list --upgradable` shows all packages for which the package lists have a newer version. Refresh the lists "
   "first with `sudo apt update`.")

# ============================================================================ Git
_kat("git")

_c("git_init",
   ["Wie erstelle ich ein neues Git-Repository?",
    "git init erklärt",
    "ordner mit git versionieren",
    "git repo anlegen"],
   ["How do I create a new Git repository?",
    "git init explained",
    "start version control in a folder"],
   r"""
git init
# «Für ein neues Projekt vorher den Ordner anlegen:§For a new project, create the folder first:»
# mkdir «mein-projekt§my-project» && cd «mein-projekt§my-project»
""",
   "`git init` legt im aktuellen Ordner den versteckten Ordner `.git` an, in dem Git die gesamte Versionsgeschichte "
   "speichert. Mit `git init -b main` heißt der erste Branch direkt `main`.",
   "`git init` creates the hidden `.git` folder in the current directory, where Git stores the entire version "
   "history. With `git init -b main`, the first branch is called `main` right away.")

_c("git_status",
   ["Wie sehe ich, welche Dateien sich in Git geändert haben?",
    "git status erklärt",
    "was ist noch nicht committet"],
   ["How do I see which files changed in Git?",
    "git status explained",
    "what hasn't been committed yet"],
   r"""
git status
# «Kurzform:§Short form:» git status -s
""",
   "`git status` zeigt geänderte, neue und zum Commit vorgemerkte Dateien sowie den aktuellen Branch. `-s` liefert "
   "eine kurze Übersicht mit Kürzeln wie `M` für geändert und `??` für noch nicht versioniert.",
   "`git status` shows modified, new and staged files as well as the current branch. `-s` gives a short overview "
   "with codes like `M` for modified and `??` for untracked.")

_c("git_add",
   ["Wie füge ich Dateien zu Git hinzu?",
    "datei für den commit vormerken",
    "git add einzelne datei"],
   ["How do I add files to Git?",
    "stage a file for commit",
    "git add a single file"],
   "git add index.html",
   "`git add datei` merkt eine Datei für den nächsten Commit vor, mehrere Namen hintereinander gehen auch. Mit "
   "`git add -p` wählst du einzelne Änderungsblöcke aus.",
   "`git add file` stages a file for the next commit; you can also list several names. `git add -p` lets you pick "
   "individual chunks of changes.",
   follow=[("Und wie committe ich das jetzt?", "And how do I commit that now?",
            'git commit -m "«Startseite hinzugefügt§Add start page»"',
            "`-m` gibt die Commit-Nachricht direkt an; ohne `-m` öffnet Git einen Editor dafür.",
            "`-m` passes the commit message directly; without `-m`, Git opens an editor for it.")])

_c("git_add_all",
   ["git add alle dateien",
    "git add . oder git add -A",
    "alle änderungen auf einmal stagen"],
   ["git add all files",
    "git add . or git add -A",
    "stage all changes at once"],
   r"""
git add .
# «Alles im ganzen Repository, auch Löschungen:§Everything in the whole repository, deletions included:» git add -A
""",
   "`git add .` merkt alle Änderungen im aktuellen Ordner und darunter vor, `git add -A` gilt für das ganze "
   "Repository. Prüfe mit `git status`, was vorgemerkt ist.",
   "`git add .` stages all changes in the current folder and below, while `git add -A` covers the whole repository. "
   "Check what is staged with `git status`.")

_c("git_commit",
   ["Wie mache ich einen Commit?",
    "git commit mit nachricht",
    "git commit -m beispiel",
    "Änderungen in git speichern"],
   ["How do I make a commit?",
    "git commit with a message",
    "git commit -m example",
    "save changes in git"],
   r"""
git add .
git commit -m "«Login-Formular hinzugefügt§Add login form»"
""",
   "`git commit` speichert alle vorgemerkten Änderungen als neuen Stand, `-m` gibt die Nachricht direkt mit. "
   "`git commit -am` überspringt `git add`, gilt aber nur für Dateien, die Git schon kennt.",
   "`git commit` records all staged changes as a new snapshot, and `-m` passes the message directly. "
   "`git commit -am` skips `git add` but only works for files Git already tracks.",
   follow=[("Und wie lade ich das hoch?", "And how do I upload it?", "git push",
            "`git push` überträgt deine Commits ins Remote-Repository; beim ersten Mal brauchst du "
            "`git push -u origin main`.",
            "`git push` sends your commits to the remote repository; the first time, you need `git push -u origin main`.")])

_c("git_log",
   ["Wie zeige ich die Commit-Historie an?",
    "git log kurz anzeigen",
    "git log --oneline",
    "letzte commits ansehen"],
   ["How do I show the commit history?",
    "short git log",
    "git log --oneline usage",
    "view the latest commits"],
   r"""
git log --oneline
# «Mit allen Branches als Baum:§With all branches as a tree:» git log --oneline --graph --all
""",
   "`--oneline` zeigt jeden Commit in einer Zeile mit Kurz-Hash und Nachricht. `--graph --all` zeichnet zusätzlich "
   "alle Branches als Baum; mit `-n 5` siehst du nur die letzten fünf Commits.",
   "`--oneline` shows each commit on one line with its short hash and message. `--graph --all` also draws all "
   "branches as a tree; `-n 5` limits the output to the last five commits.")

_c("git_clone",
   ["Wie lade ich ein Git-Repository herunter?",
    "git clone beispiel",
    "projekt von github klonen"],
   ["How do I download a Git repository?",
    "git clone example",
    "clone a project from github"],
   "git clone https://github.com/«beispiel/projekt§example/project».git",
   "`git clone` kopiert das komplette Repository samt Historie in einen neuen Ordner mit dem Projektnamen.",
   "`git clone` copies the complete repository including its history into a new folder named after the project.")

_c("git_clone_into",
   ["repo in einen bestimmten ordner klonen",
    "git clone in anderes verzeichnis",
    "Wie klone ich ein Repository unter einem anderen Ordnernamen?"],
   ["clone a repo into a specific folder",
    "git clone into another directory",
    "clone a repository under a different folder name"],
   "git clone https://github.com/«beispiel/projekt§example/project».git «mein-ordner§my-folder»",
   "Der Name hinter der URL legt den Zielordner fest. Er wird angelegt; gibt es ihn schon, muss er leer sein.",
   "The name after the URL sets the target folder. It is created; if it already exists, it must be empty.")

_c("git_push",
   ["Wie lade ich meine Commits auf GitHub hoch?",
    "git push erklärt",
    "git push -u origin main was bedeutet das",
    "commits zum server schicken"],
   ["How do I push my commits to GitHub?",
    "git push explained",
    "what does git push -u origin main mean"],
   r"""
git push -u origin main
# «Danach reicht:§After that, this is enough:» git push
""",
   "Beim ersten Mal verknüpft `-u` deinen lokalen Branch `main` mit dem auf `origin`, danach reicht `git push`. Wird "
   "der Push abgelehnt, weil es neue Commits auf dem Server gibt, holst du sie vorher mit `git pull`.",
   "The first time, `-u` links your local `main` branch to the one on `origin`; after that, `git push` is enough. "
   "If the push is rejected because the server has new commits, get them first with `git pull`.")

_c("git_pull",
   ["Wie hole ich die neuesten Änderungen vom Server?",
    "git pull erklärt",
    "repo aktualisieren git",
    "git pull vs git fetch"],
   ["How do I get the latest changes from the server?",
    "git pull explained",
    "update my repo git",
    "git pull or git fetch"],
   r"""
git pull
# «Nur herunterladen, ohne zusammenzuführen:§Download only, without merging:» git fetch
""",
   "`git pull` lädt neue Commits aus dem Remote-Repository und führt sie mit deinem aktuellen Branch zusammen. "
   "`git fetch` lädt nur herunter, ohne deine Dateien zu ändern; so kannst du erst prüfen und später zusammenführen.",
   "`git pull` downloads new commits from the remote repository and merges them into your current branch. "
   "`git fetch` only downloads without touching your files, so you can review first and merge later.")

_c("git_branch",
   ["Wie zeige ich alle Branches an?",
    "git branch erklärt",
    "welche branches gibt es"],
   ["How do I list all branches?",
    "git branch explained",
    "show all git branches"],
   r"""
git branch
# «Auch die Branches auf dem Server:§Including the branches on the server:» git branch -a
""",
   "`git branch` listet die lokalen Branches, der aktuelle ist mit `*` markiert; `-a` zeigt auch die entfernten.",
   "`git branch` lists the local branches with the current one marked by `*`; `-a` shows remote ones too.")

_c("git_branch_create",
   ["git branch erstellen",
    "neuen branch anlegen ohne zu wechseln",
    "Wie lege ich einen Branch an?"],
   ["create a git branch",
    "make a new branch without switching to it",
    "How do I create a branch in git?"],
   "git branch «neue-funktion§new-feature»",
   "`git branch name` legt beim aktuellen Commit einen neuen Branch an, ohne hineinzuwechseln; das macht "
   "`git switch name`.",
   "`git branch name` creates a new branch at the current commit without switching to it; `git switch name` does that.")

_c("git_branch_delete",
   ["Wie lösche ich einen Branch?",
    "git branch löschen",
    "alten branch entfernen git"],
   ["how do i delete a branch",
    "delete a git branch",
    "remove an old branch"],
   r"""
git branch -d «neue-funktion§new-feature»
# «Auch wenn er nicht zusammengeführt ist:§Even if it has not been merged:» git branch -D «neue-funktion§new-feature»
""",
   "`-d` löscht nur einen Branch, dessen Commits schon zusammengeführt sind, und schützt so vor Verlust; `-D` "
   "erzwingt das Löschen. Den aktuellen Branch kannst du nicht löschen, wechsle vorher.",
   "`-d` only deletes a branch whose commits have been merged, which protects you from losing work; `-D` forces it. "
   "You can't delete the current branch, so switch first.")

_c("git_switch_c",
   ["Wie erstelle ich einen neuen Branch und wechsle direkt hinein?",
    "git checkout -b erklärt",
    "git switch -c",
    "neuen branch anlegen und wechseln"],
   ["How do I create a new branch and switch to it right away?",
    "git checkout -b explained",
    "git switch -c usage"],
   r"""
git switch -c «feature/anmeldung§feature/login»
# «Ältere Schreibweise:§Older form:» git checkout -b «feature/anmeldung§feature/login»
""",
   "Der Befehl legt den Branch `feature/anmeldung` an und wechselt hinein; `git checkout -b` ist die ältere "
   "Schreibweise dafür. Zum Wechseln in einen bestehenden Branch reicht `git switch main`.",
   "This creates the branch `feature/login` and switches to it; `git checkout -b` is the older way to write it. To "
   "switch to an existing branch, `git switch main` is enough.",
   follow=[("Und wie lade ich den neuen Branch hoch?", "And how do I push the new branch?",
            "git push -u origin «feature/anmeldung§feature/login»",
            "`-u` verknüpft den lokalen Branch mit dem neuen Branch auf `origin`, danach reicht `git push`.",
            "`-u` links the local branch to the new branch on `origin`; after that, `git push` is enough.")])

_c("git_switch",
   ["Wie wechsle ich in einen anderen Branch?",
    "git branch wechseln",
    "zurück zu main wechseln git"],
   ["How do I switch to another branch?",
    "change git branch",
    "go back to the main branch git"],
   r"""
git switch main
# «Ältere Schreibweise:§Older form:» git checkout main
""",
   "Der Befehl wechselt in den bestehenden Branch `main`. Hast du noch nicht committete Änderungen, die dabei "
   "überschrieben würden, bricht Git ab; dann committest du vorher oder nutzt `git stash`.",
   "This switches to the existing branch `main`. If you have uncommitted changes that would be overwritten, Git "
   "refuses; commit them first or use `git stash`.")

_c("git_diff",
   ["Wie sehe ich die genauen Änderungen in Git?",
    "git diff erklärt",
    "was habe ich geändert git"],
   ["How do I see the exact changes in Git?",
    "git diff explained",
    "what did i change git"],
   r"""
git diff
# «Schon vorgemerkte Änderungen:§Changes that are already staged:» git diff --staged
""",
   "`git diff` zeigt Änderungen, die noch nicht mit `git add` vorgemerkt sind, `--staged` die bereits vorgemerkten. "
   "Entfernte Zeilen sind mit `-`, neue mit `+` markiert.",
   "`git diff` shows changes that haven't been staged with `git add` yet, `--staged` the ones already staged. "
   "Removed lines are marked with `-`, added lines with `+`.")

_c("git_diff_staged",
   ["git diff staged",
    "Wie sehe ich, was schon für den Commit vorgemerkt ist?",
    "diff der gestagten änderungen"],
   ["git diff of staged changes",
    "see exactly what will be committed",
    "how do i show the diff of added files"],
   "git diff --staged",
   "`--staged` (oder `--cached`) zeigt die Änderungen, die schon mit `git add` vorgemerkt sind und in den nächsten "
   "Commit kommen.",
   "`--staged` (or `--cached`) shows the changes already staged with `git add`, i.e. what the next commit will "
   "contain.")

_c("git_config",
   ["Wie stelle ich in Git meinen Namen und meine E-Mail ein?",
    "git config user.name und user.email",
    "git sagt please tell me who you are"],
   ["How do I set my name and email in Git?",
    "git config user.name and user.email",
    "git says please tell me who you are"],
   r"""
git config --global user.name "«Dein Name§Your Name»"
git config --global user.email "«du§you»@example.com"
""",
   "Diese Angaben stehen in jedem deiner Commits; `--global` speichert sie für alle Repositories in `~/.gitconfig`. "
   "Ohne `--global` gelten sie nur für das aktuelle Repository.",
   "These details appear in every commit you make; `--global` stores them for all repositories in `~/.gitconfig`. "
   "Without `--global` they only apply to the current repository.")

_c("git_remote",
   ["Wie verbinde ich mein lokales Repo mit GitHub?",
    "git remote add origin",
    "github repository als remote eintragen"],
   ["How do I connect my local repo to GitHub?",
    "git remote add origin usage",
    "add a github remote to my repository"],
   r"""
git remote add origin https://github.com/«beispiel/projekt§example/project».git
# «Eingetragene Adressen prüfen:§Check the configured addresses:» git remote -v
""",
   "`git remote add` hinterlegt die Adresse unter dem Namen `origin`. Danach lädst du mit `git push -u origin main` "
   "hoch.",
   "`git remote add` stores the address under the name `origin`. Then upload with `git push -u origin main`.")

_c("git_remote_show",
   ["remote url anzeigen git",
    "Welche Remote-Adresse hat mein Repo?",
    "git remote -v was zeigt das"],
   ["show the remote url git",
    "which remote is my repo connected to",
    "what does git remote -v show"],
   "git remote -v",
   "`-v` zeigt zu jedem Remote die Adresse zum Holen und zum Hochladen. Ändern kannst du sie mit "
   "`git remote set-url origin <url>`.",
   "`-v` shows the fetch and push address of every remote. You can change it with `git remote set-url origin <url>`.")

_c("git_restore",
   ["Wie verwerfe ich Änderungen an einer Datei in Git?",
    "git änderungen an einer datei rückgängig machen",
    "git restore erklärt"],
   ["How do I discard changes to a file in Git?",
    "undo changes to a file git",
    "git restore explained"],
   "git restore index.html",
   "`git restore datei` verwirft die noch nicht vorgemerkten Änderungen unwiderruflich und holt den vorgemerkten "
   "Stand zurück (ohne Vormerkung den letzten Commit). Prüfe sie vorher mit `git diff`; `git restore --staged datei` "
   "hebt dagegen nur die Vormerkung auf.",
   "`git restore file` discards unstaged changes for good and brings back the staged version (the last commit if "
   "nothing is staged). Check them with `git diff` first; `git restore --staged file` only unstages instead.")

_c("git_unstage",
   ["datei aus dem staging entfernen",
    "git add rückgängig machen",
    "Wie nehme ich eine Datei wieder aus der Vormerkung?"],
   ["unstage a file",
    "undo git add",
    "How do I remove a file from the staging area?"],
   "git restore --staged index.html",
   "`--staged` nimmt die Datei nur aus der Vormerkung, deine Änderungen in der Datei bleiben erhalten. Mit "
   "`git status` siehst du, was noch vorgemerkt ist.",
   "`--staged` only removes the file from the staging area; your edits in the file are kept. `git status` shows "
   "what is still staged.")

_c("git_merge",
   ["Wie führe ich einen Branch mit main zusammen?",
    "git merge erklärt",
    "branch in main mergen"],
   ["How do I merge a branch into main?",
    "git merge explained",
    "merge a feature branch into main"],
   r"""
git switch main
git merge «feature/anmeldung§feature/login»
""",
   "Zuerst wechselst du in den Ziel-Branch, dann holt `git merge` die Commits des anderen Branches hinein. Bei "
   "Konflikten markiert Git die Stellen in den Dateien; nach dem Auflösen folgen `git add` und `git commit`.",
   "First switch to the target branch, then `git merge` brings in the commits of the other branch. If there are "
   "conflicts, Git marks them in the files; after resolving them, run `git add` and `git commit`.")

_c("gitignore",
   ["Wie sorge ich dafür, dass Git bestimmte Dateien ignoriert?",
    ".gitignore erstellen",
    "node_modules nicht committen"],
   ["How do I make Git ignore certain files?",
    "create a .gitignore",
    "don't commit node_modules"],
   r"""
echo "node_modules/" >> .gitignore
# «Weitere Muster:§More patterns:»
# echo "*.log" >> .gitignore
# echo "«geheim.env§secret.env»" >> .gitignore
# «Falls die Datei schon versioniert ist:§If the file is already tracked:» git rm --cached «geheim.env§secret.env»
""",
   "Jede Zeile in `.gitignore` ist ein Muster, `node_modules/` ignoriert den Ordner und `*.log` alle Logdateien. "
   "Bereits versionierte Dateien ignoriert Git erst, wenn du sie zusätzlich mit `git rm --cached` aus dem Index nimmst.",
   "Each line in `.gitignore` is a pattern: `node_modules/` ignores the folder and `*.log` all log files. Files that "
   "are already tracked are only ignored once you also remove them from the index with `git rm --cached`.")

_c("gitignore_tracked",
   ["git ignoriert eine datei nicht, obwohl sie in .gitignore steht",
    "committete datei aus git entfernen, aber lokal behalten",
    "Wie höre ich auf, eine Datei in Git zu verfolgen?"],
   ["git still tracks a file that's in .gitignore",
    "untrack a file but keep it locally",
    "How do I stop tracking a file in git?"],
   "git rm --cached «geheim.env§secret.env»",
   "`.gitignore` wirkt nur auf Dateien, die Git noch nicht verfolgt. `git rm --cached` nimmt die Datei aus dem "
   "Index, auf der Festplatte bleibt sie; danach committest du die Änderung.",
   "`.gitignore` only affects files Git doesn't track yet. `git rm --cached` removes the file from the index while "
   "keeping it on disk; then commit the change.")

_c("git_stash",
   ["Wie lege ich Änderungen in Git kurz beiseite?",
    "git stash erklärt",
    "änderungen zwischenspeichern ohne commit"],
   ["How do I temporarily put changes aside in Git?",
    "git stash explained",
    "save changes without committing"],
   r"""
git stash
# «Gespeicherte Stände anzeigen:§List the saved stashes:» git stash list
# «Änderungen zurückholen:§Bring the changes back:» git stash pop
""",
   "`git stash` speichert deine nicht committeten Änderungen und stellt den sauberen Stand wieder her, z. B. um kurz "
   "den Branch zu wechseln. `git stash pop` holt die Änderungen zurück, `git stash list` zeigt alle gespeicherten Stände.",
   "`git stash` saves your uncommitted changes and restores a clean working tree, e.g. to switch branches for a "
   "moment. `git stash pop` brings the changes back, and `git stash list` shows all saved stashes.")

_c("git_undo_commit",
   ["Wie mache ich den letzten Commit rückgängig?",
    "letzten commit zurücknehmen, aber änderungen behalten",
    "git reset --soft HEAD~1",
    "falschen commit rückgängig machen"],
   ["How do I undo the last commit?",
    "undo the last commit but keep the changes",
    "git reset --soft HEAD~1 meaning"],
   r"""
git reset --soft HEAD~1
# «Schon gepusht? Dann stattdessen:§Already pushed? Then instead:» git revert HEAD
""",
   "`git reset --soft HEAD~1` nimmt den letzten Commit zurück, die Änderungen bleiben vorgemerkt erhalten; das "
   "solltest du nur bei noch nicht gepushten Commits tun. Ist der Commit schon auf dem Server, erzeugt "
   "`git revert HEAD` stattdessen einen neuen Commit, der ihn rückgängig macht.",
   "`git reset --soft HEAD~1` undoes the last commit and keeps its changes staged; only do this for commits you "
   "haven't pushed yet. If the commit is already on the server, `git revert HEAD` creates a new commit that undoes "
   "it instead.")

_c("git_amend",
   ["Wie ändere ich die Nachricht des letzten Commits?",
    "commit nachricht korrigieren",
    "git commit --amend"],
   ["How do I change the message of the last commit?",
    "fix a commit message",
    "git commit --amend usage"],
   'git commit --amend -m "«Neue, korrekte Nachricht§New, correct message»"',
   "`--amend` ersetzt den letzten Commit durch einen neuen mit geänderter Nachricht. Vermeide das bei schon "
   "gepushten Commits, sonst musst du sie mit `git push --force-with-lease` überschreiben.",
   "`--amend` replaces the last commit with a new one that has the updated message. Avoid this for commits you've "
   "already pushed, or you'll need `git push --force-with-lease`.")

_c("git_amend_file",
   ["vergessene datei zum letzten commit hinzufügen",
    "datei nachträglich in den letzten commit aufnehmen",
    "Wie ergänze ich den letzten Commit um eine vergessene Datei?"],
   ["add a forgotten file to the last commit",
    "How do I add a file to the previous commit?",
    "amend the last commit with a missing file"],
   r"""
git add «vergessen.txt§forgotten.txt»
git commit --amend --no-edit
""",
   "`git add` merkt die Datei vor, und `git commit --amend --no-edit` nimmt sie in den letzten Commit auf, ohne die "
   "Nachricht zu ändern. Bei schon gepushten Commits solltest du das vermeiden.",
   "`git add` stages the file, and `git commit --amend --no-edit` adds it to the last commit without changing the "
   "message. Avoid this for commits you've already pushed.")

# ============================================================================ Bash-Skripte
_kat("skripte")

_s("hello",
   ["Wie schreibe ich mein erstes Bash-Skript?",
    "hallo welt in bash",
    "Wie fange ich ein Shell-Skript an?",
    "Was ist ein Shebang?"],
   ["How do I write my first bash script?",
    "hello world in bash",
    "what is a shebang"],
   r"""
#!/bin/bash
echo "«Hallo Welt!§Hello, world!»"
""",
   "Die erste Zeile `#!/bin/bash` (Shebang) legt fest, dass Bash das Skript ausführt. Speichere es als `hallo.sh`, "
   "mach es mit `chmod +x hallo.sh` ausführbar und starte es mit `./hallo.sh`.",
   "The first line `#!/bin/bash` (the shebang) tells the system to run the script with bash. Save it as `hello.sh`, "
   "make it executable with `chmod +x hello.sh` and run it with `./hello.sh`.")

_s("vars",
   ["Wie benutze ich Variablen in einem Bash-Skript?",
    "variablen in shell skript",
    "Bash-Skript mit Variablen – Beispiel?",
    "wie gebe ich eine variable in einem skript aus"],
   ["How do I use variables in a bash script?",
    "variables in a shell script",
    "bash script with variables example"],
   r"""
#!/bin/bash
greeting="«Hallo§Hello»"
target="«Welt§world»"
count=3

echo "$greeting, $target"
echo "«Wert von count:§Value of count:» $count"
""",
   "Variablen werden ohne Leerzeichen um `=` zugewiesen und mit `$name` gelesen. Setze sie beim Ausgeben in doppelte "
   "Anführungszeichen, damit Leerzeichen im Wert keine Probleme machen.",
   "Variables are assigned without spaces around `=` and read with `$name`. Put them in double quotes when you use "
   "them so that spaces in the value don't cause problems.")

_s("read_input",
   ["Wie frage ich in einem Bash-Skript eine Eingabe ab?",
    "read -p beispiel",
    "benutzereingabe in bash einlesen",
    "Skript soll nach dem Namen fragen"],
   ["How do I ask for user input in a bash script?",
    "read -p example",
    "read user input in bash"],
   r"""
#!/bin/bash
read -r -p "«Wie heißt du? §What's your name? »" name
echo "«Hallo§Hello», $name"
""",
   "`read -p` zeigt den Text als Eingabeaufforderung und speichert die Antwort in der Variablen `name`. `-r` "
   "verhindert, dass Backslashes in der Eingabe als Escape-Zeichen gedeutet werden.",
   "`read -p` shows the text as a prompt and stores the answer in the variable `name`. `-r` prevents backslashes "
   "in the input from being treated as escape characters.",
   follow=[("Und wie lese ich ein Passwort ohne Anzeige ein?", "And how do I read a password without showing it?",
            r"""
read -r -s -p "«Passwort: §Password: »" password
echo
""",
            "`-s` (silent) zeigt die Eingabe nicht an; das `echo` danach sorgt für den Zeilenumbruch, den Enter bei "
            "`-s` nicht ausgibt.",
            "`-s` (silent) hides the input; the `echo` afterwards adds the line break that Enter doesn't print with `-s`.")])

_s("if_numbers",
   ["Wie schreibe ich eine if-Abfrage in Bash?",
    "if elif else bash beispiel",
    "Zahlen vergleichen in einem Bash-Skript",
    "wie funktioniert if in bash"],
   ["How do I write an if statement in bash?",
    "if elif else bash example",
    "compare numbers in a bash script"],
   r"""
#!/bin/bash
read -r -p "«Gib eine ganze Zahl ein: §Enter a whole number: »" number

if ! [[ $number =~ ^-?(0|[1-9][0-9]*)$ ]]; then
    echo "«Das ist keine ganze Zahl.§That is not a whole number.»"
    exit 1
fi

if [[ $number -gt 0 ]]; then
    echo "«Die Zahl ist positiv.§The number is positive.»"
elif [[ $number -lt 0 ]]; then
    echo "«Die Zahl ist negativ.§The number is negative.»"
else
    echo "«Die Zahl ist null.§The number is zero.»"
fi
""",
   "`[[ ... ]]` prüft eine Bedingung; für Zahlen gibt es `-gt` (größer), `-lt` (kleiner), `-eq` (gleich), `-ne`, "
   "`-ge` und `-le`. Der reguläre Ausdruck am Anfang stellt sicher, dass wirklich eine ganze Zahl eingegeben wurde.",
   "`[[ ... ]]` tests a condition; for numbers there are `-gt` (greater), `-lt` (less), `-eq` (equal), `-ne`, `-ge` "
   "and `-le`. The regular expression at the top makes sure a whole number was actually entered.",
   follow=[("Und wie vergleiche ich Texte?", "And how do I compare strings?",
            r"""
if [[ "$answer" == "«ja§yes»" ]]; then
    echo "OK"
fi
""",
            'Für Texte nutzt du `==` und `!=` innerhalb von `[[ ]]`; `[[ -z "$answer" ]]` prüft, ob die Variable leer ist.',
            'For strings, use `==` and `!=` inside `[[ ]]`; `[[ -z "$answer" ]]` checks whether the variable is empty.')])

_s("file_exists",
   ["Wie prüfe ich in Bash, ob eine Datei existiert?",
    "datei existiert prüfen bash",
    "if -f bash",
    "Skript soll abbrechen, wenn eine Datei fehlt"],
   ["How do I check if a file exists in bash?",
    "check file exists bash",
    "bash if -f"],
   r"""
#!/bin/bash
file="config.txt"

if [[ -f "$file" ]]; then
    echo "«$file existiert.§$file exists.»"
else
    echo "«$file wurde nicht gefunden.§$file was not found.»" >&2
    exit 1
fi
""",
   "`-f` ist wahr, wenn eine normale Datei mit diesem Namen existiert; `-d` prüft auf einen Ordner, `-e` auf "
   "irgendeinen Eintrag. `exit 1` beendet das Skript mit einem Fehlercode, wenn die Datei fehlt.",
   "`-f` is true if a regular file with that name exists; `-d` checks for a directory and `-e` for any entry. "
   "`exit 1` ends the script with an error code if the file is missing.")

_s("dir_exists",
   ["Wie prüfe ich, ob ein Ordner existiert, und lege ihn sonst an?",
    "ordner nur anlegen, wenn er fehlt",
    "skript soll fehlenden ordner erstellen"],
   ["How do I check if a directory exists and create it otherwise?",
    "create a directory only if it doesn't exist",
    "make a missing folder in a script"],
   r"""
#!/bin/bash
dir="backup"

if [[ ! -d "$dir" ]]; then
    mkdir -p "$dir"
    echo "«Ordner $dir angelegt.§Created directory $dir.»"
else
    echo "«Ordner $dir existiert bereits.§Directory $dir already exists.»"
fi
""",
   "`-d` prüft auf einen Ordner, das `!` davor kehrt die Bedingung um. Ganz ohne Abfrage geht es mit "
   "`mkdir -p backup`, weil `-p` bei vorhandenen Ordnern keinen Fehler meldet.",
   "`-d` checks for a directory, and the `!` in front negates the condition. Without any check, `mkdir -p backup` "
   "works too, because `-p` doesn't complain about existing folders.")

_s("dir_check",
   ["ordner existiert prüfen bash",
    "if -d bash beispiel",
    "Wie prüfe ich in Bash, ob ein Verzeichnis vorhanden ist?"],
   ["check if a directory exists bash",
    "bash if -d example",
    "test whether a folder exists in a script"],
   r"""
#!/bin/bash
dir="backup"

if [[ -d "$dir" ]]; then
    echo "«Ordner $dir existiert.§Directory $dir exists.»"
else
    echo "«Ordner $dir fehlt.§Directory $dir is missing.»" >&2
    exit 1
fi
""",
   "`-d` ist wahr, wenn unter diesem Namen ein Ordner existiert; `-e` prüft auf irgendeinen Eintrag und `-f` auf "
   "eine normale Datei. Mit `exit 1` meldet das Skript den fehlenden Ordner als Fehler.",
   "`-d` is true if a directory with that name exists; `-e` checks for any entry and `-f` for a regular file. "
   "`exit 1` makes the script report the missing folder as an error.")

_s("for_files",
   ["Wie gehe ich in Bash mit einer Schleife über alle Dateien eines Ordners?",
    "for schleife über dateien bash",
    "alle txt dateien in einer schleife verarbeiten",
    "for file in *.txt"],
   ["How do I loop over all files in a folder in bash?",
    "for loop over files bash",
    "process all txt files in a loop"],
   r"""
#!/bin/bash
shopt -s nullglob

for file in *.txt; do
    echo "«Datei:§File:» $file"
done
""",
   'Die Schleife läuft einmal für jede `.txt`-Datei im aktuellen Ordner. `shopt -s nullglob` verhindert, dass bei '
   'null Treffern der Text `*.txt` selbst durchläuft, und `"$file"` in Anführungszeichen schützt Namen mit Leerzeichen.',
   'The loop runs once for every `.txt` file in the current folder. `shopt -s nullglob` prevents the literal text '
   '`*.txt` from being used when nothing matches, and quoting `"$file"` protects names with spaces.',
   follow=[("Und rekursiv in allen Unterordnern?", "And recursively in all subfolders?",
            r"""
find . -type f -name "*.txt" -print0 | while IFS= read -r -d '' file; do
    echo "«Datei:§File:» $file"
done
""",
            "`find` sucht rekursiv, und `-print0` zusammen mit `read -d ''` verarbeitet auch Dateinamen mit "
            "Leerzeichen korrekt.",
            "`find` searches recursively, and `-print0` together with `read -d ''` handles file names with spaces "
            "correctly.")])

_s("for_range",
   ["Wie mache ich eine for-Schleife von 1 bis 10 in Bash?",
    "zahlen von 1 bis 10 ausgeben bash",
    "for schleife mit zahlenbereich",
    "bash schleife zählen"],
   ["How do I write a for loop from 1 to 10 in bash?",
    "print numbers 1 to 10 bash",
    "for loop with a number range"],
   r"""
#!/bin/bash
for i in {1..10}; do
    echo "«Durchlauf§Iteration» $i"
done
""",
   "`{1..10}` erzeugt die Zahlen 1 bis 10, mit `{0..100..5}` zählst du in Fünferschritten. Kommen die Grenzen aus "
   "Variablen, funktioniert die Klammer-Schreibweise nicht; dann nimmst du `for ((i = 1; i <= n; i++))`.",
   "`{1..10}` produces the numbers 1 to 10, and `{0..100..5}` counts in steps of five. If the limits come from "
   "variables, the brace form doesn't work; use `for ((i = 1; i <= n; i++))` instead.",
   follow=[("Und wenn die Obergrenze in einer Variablen steht?", "And if the upper limit is in a variable?",
            r"""
n=5
for ((i = 1; i <= n; i++)); do
    echo "$i"
done
""",
            "In `(( ))` rechnet Bash arithmetisch, Variablen brauchen dort kein `$`. `{1..$n}` würde nicht "
            "funktionieren, weil die Klammern vor den Variablen erweitert werden.",
            "Inside `(( ))` bash does arithmetic and variables don't need a `$`. `{1..$n}` would not work because "
            "brace expansion happens before variables are expanded.")])

_s("while_counter",
   ["Wie funktioniert eine while-Schleife in Bash?",
    "while schleife bash beispiel",
    "schleife solange eine bedingung wahr ist"],
   ["How does a while loop work in bash?",
    "while loop bash example",
    "loop while a condition is true"],
   r"""
#!/bin/bash
count=1

while [[ $count -le 5 ]]; do
    echo "«Zähler:§Counter:» $count"
    count=$((count + 1))
done
""",
   "Die Schleife läuft, solange die Bedingung in `[[ ]]` wahr ist, hier fünfmal. `count=$((count + 1))` erhöht den "
   "Zähler; fehlt das, läuft die Schleife endlos (abbrechen mit Strg+C).",
   "The loop runs as long as the condition in `[[ ]]` is true, five times here. `count=$((count + 1))` increments "
   "the counter; without it, the loop runs forever (stop it with Ctrl+C).")

_s("while_read",
   ["Wie lese ich eine Datei Zeile für Zeile in Bash?",
    "while read line bash",
    "datei zeilenweise verarbeiten",
    "jede zeile einer datei einlesen"],
   ["How do I read a file line by line in bash?",
    "bash while read loop",
    "process a file line by line"],
   r"""
#!/bin/bash
file="«namen.txt§names.txt»"
line_no=0

while IFS= read -r line || [[ -n "$line" ]]; do
    line_no=$((line_no + 1))
    echo "$line_no: $line"
done < "$file"
""",
   '`IFS=` erhält Leerzeichen am Zeilenanfang und -ende, `-r` lässt Backslashes unverändert, und `|| [[ -n "$line" ]]` '
   'verarbeitet auch eine letzte Zeile ohne Zeilenumbruch. Die Datei wird mit `< "$file"` hinter `done` in die '
   'Schleife geleitet.',
   '`IFS=` keeps leading and trailing spaces, `-r` leaves backslashes alone, and `|| [[ -n "$line" ]]` also handles '
   'a last line without a newline. The file is fed into the loop with `< "$file"` after `done`.',
   follow=[("Und wenn die Zeilen durch Kommas getrennte Spalten haben?", "And if the lines have comma-separated columns?",
            r"""
while IFS=',' read -r name city; do
    echo "$name «wohnt in§lives in» $city"
done < «kunden.csv§customers.csv»
""",
            "`IFS=','` trennt jede Zeile am Komma, die Teile landen der Reihe nach in `name` und `city`; alles Weitere "
            "kommt in die letzte Variable.",
            "`IFS=','` splits each line at the commas, and the parts go into `name` and `city` in order; anything "
            "left over ends up in the last variable.")])

_s("functions",
   ["Wie schreibe ich eine Funktion in Bash?",
    "bash funktion mit parameter",
    "funktionen in shell skripten",
    "wie übergebe ich einer bash funktion argumente"],
   ["How do I write a function in bash?",
    "bash function with parameters",
    "functions in shell scripts"],
   r"""
#!/bin/bash
greet() {
    local name="$1"
    echo "«Hallo§Hello», $name"
}

greet "«Welt§world»"
greet "Bash"
""",
   "Eine Funktion wird mit `name() { ... }` definiert und wie ein Befehl aufgerufen; ihre Argumente erreichst du "
   "darin über `$1`, `$2` usw. `local` sorgt dafür, dass die Variable nur innerhalb der Funktion gilt.",
   "A function is defined with `name() { ... }` and called like a command; inside it, the arguments are `$1`, `$2` "
   "and so on. `local` keeps the variable visible only inside the function.",
   follow=[("Und wie gibt eine Funktion einen Wert zurück?", "And how does a function return a value?",
            r"""
add() {
    echo $(($1 + $2))
}

result=$(add 3 4)
echo "$result"
""",
            "Bash-Funktionen geben Ergebnisse per `echo` aus, und `$( )` fängt diese Ausgabe auf. `return` setzt "
            "dagegen nur den Exit-Code (0 bis 255), keinen Wert.",
            "Bash functions output results with `echo`, and `$( )` captures that output. `return`, on the other "
            "hand, only sets the exit code (0 to 255), not a value.")])

_s("arguments",
   ["Wie greife ich in einem Bash-Skript auf Argumente zu?",
    "$1 $# $@ erklärt",
    "parameter an ein skript übergeben",
    "Skript soll prüfen, ob ein Argument übergeben wurde"],
   ["How do I access arguments in a bash script?",
    "$1 $# $@ explained",
    "pass parameters to a script"],
   r"""
#!/bin/bash
if [[ $# -lt 1 ]]; then
    echo "«Benutzung:§Usage:» $0 «DATEI...§FILE...»" >&2
    exit 1
fi

echo "«Anzahl der Argumente:§Number of arguments:» $#"
echo "«Erstes Argument:§First argument:» $1"

for arg in "$@"; do
    echo "- $arg"
done
""",
   '`$1` ist das erste Argument, `$#` die Anzahl und `"$@"` sind alle Argumente einzeln, auch mit Leerzeichen; `$0` '
   'ist der Skriptname. Ohne Argument gibt das Skript einen Hinweis auf stderr aus und endet mit Code 1; Aufruf '
   'z. B. `./skript.sh a.txt b.txt`.',
   '`$1` is the first argument, `$#` the number of arguments and `"$@"` all arguments individually, even with '
   'spaces; `$0` is the script name. Without an argument, the script prints a usage hint to stderr and exits with '
   'code 1; run it like `./script.sh a.txt b.txt`.')

_s("exit_codes",
   ["Was bedeutet $? in Bash?",
    "exit code prüfen bash",
    "rückgabewert eines befehls abfragen",
    "Wie beende ich ein Skript mit einem Fehlercode?"],
   ["What does $? mean in bash?",
    "check the exit code in bash",
    "get the return value of a command",
    "how do i exit a script with an error code"],
   r"""
#!/bin/bash
grep -q "error" app.log
status=$?

if [[ $status -eq 0 ]]; then
    echo "«Fehler im Log gefunden.§Errors found in the log.»"
elif [[ $status -eq 1 ]]; then
    echo "«Keine Fehler im Log.§No errors in the log.»"
else
    echo "«grep ist fehlgeschlagen (Code $status).§grep failed (code $status).»" >&2
    exit 2
fi
""",
   "`$?` enthält den Exit-Code des letzten Befehls: 0 heißt Erfolg, alles andere Fehler; bei `grep` bedeutet 1 "
   "„nichts gefunden“ und 2 einen echten Fehler. Speichere `$?` sofort in einer Variablen, weil der nächste Befehl "
   "ihn überschreibt; `exit 2` beendet das Skript mit Code 2.",
   "`$?` holds the exit code of the last command: 0 means success, anything else an error; for `grep`, 1 means "
   "\"no match\" and 2 a real error. Save `$?` in a variable right away because the next command overwrites it; "
   "`exit 2` ends the script with code 2.")

_s("strict_mode",
   ["Was macht set -euo pipefail?",
    "bash skript sicherer machen",
    "skript soll beim ersten fehler abbrechen",
    "set -e erklärt"],
   ["What does set -euo pipefail do?",
    "make a bash script safer",
    "stop a script on the first error",
    "set -e explained"],
   r"""
#!/bin/bash
set -euo pipefail

file="${1:?«Bitte eine Datei angeben§Please specify a file»}"
label="${2:-«Zeilen§Lines»}"

lines=$(wc -l < "$file")
echo "$label: $lines"
""",
   "`-e` bricht das Skript beim ersten fehlgeschlagenen Befehl ab, `-u` bei der Nutzung nicht gesetzter Variablen, "
   "und `pipefail` lässt eine Pipe fehlschlagen, wenn irgendein Teil davon scheitert. Ohne Argument oder bei nicht "
   "lesbarer Datei endet das Skript also sofort; `${2:-Zeilen}` setzt einen Standardwert.",
   "`-e` stops the script at the first failing command, `-u` when an unset variable is used, and `pipefail` makes a "
   "pipeline fail if any part of it fails. So without an argument or with an unreadable file the script stops right "
   "away; `${2:-Lines}` sets a default value.")

_s("case",
   ["Wie benutze ich case in Bash?",
    "switch case in bash",
    "skript mit start stop restart",
    "case esac beispiel"],
   ["How do I use case in bash?",
    "switch statement in bash",
    "script with start stop restart",
    "case esac example"],
   r"""
#!/bin/bash
case "$1" in
    start)
        echo "«Starte Dienst...§Starting service...»"
        ;;
    stop)
        echo "«Stoppe Dienst...§Stopping service...»"
        ;;
    restart)
        echo "«Starte Dienst neu...§Restarting service...»"
        ;;
    *)
        echo "«Benutzung:§Usage:» $0 {start|stop|restart}" >&2
        exit 1
        ;;
esac
""",
   "`case` vergleicht `$1` nacheinander mit den Mustern, jeder Zweig endet mit `;;`. `*)` fängt alle anderen "
   "Eingaben ab; mehrere Muster verbindest du mit `|`, z. B. `j|ja)`.",
   "`case` compares `$1` against each pattern in turn, and every branch ends with `;;`. `*)` catches everything "
   "else; combine several patterns with `|`, e.g. `y|yes)`.")

_s("arrays",
   ["Wie benutze ich Arrays in Bash?",
    "array in bash erstellen",
    "über ein array iterieren bash",
    "länge eines arrays bash"],
   ["How do I use arrays in bash?",
    "create an array in bash",
    "loop over an array bash",
    "length of an array bash"],
   r"""
#!/bin/bash
fruits=("«Apfel§apple»" "«Banane§banana»" "«Kirsche§cherry»")

echo "«Erstes Element:§First element:» ${fruits[0]}"
echo "«Anzahl:§Count:» ${#fruits[@]}"

for fruit in "${fruits[@]}"; do
    echo "- $fruit"
done
""",
   'Arrays legst du mit runden Klammern an; `${fruits[0]}` ist das erste Element (gezählt ab 0) und `${#fruits[@]}` '
   'die Anzahl. `"${fruits[@]}"` in Anführungszeichen liefert alle Elemente einzeln, auch wenn sie Leerzeichen enthalten.',
   'Arrays are created with parentheses; `${fruits[0]}` is the first element (counting from 0) and `${#fruits[@]}` '
   'the number of elements. `"${fruits[@]}"` in quotes expands to every element separately, even if it contains spaces.',
   follow=[("Und wie füge ich ein Element hinzu?", "And how do I add an element?",
            r"""
fruits+=("«Mango§mango»")
echo "${fruits[@]}"
""",
            "`+=` hängt ein Element ans Ende an; `unset 'fruits[1]'` entfernt das Element mit Index 1.",
            "`+=` appends an element to the end; `unset 'fruits[1]'` removes the element at index 1.")])

_s("assoc_arrays",
   ["Gibt es in Bash Dictionaries bzw. assoziative Arrays?",
    "declare -A beispiel",
    "schlüssel wert paare in bash"],
   ["Does bash have dictionaries or associative arrays?",
    "declare -A example",
    "key value pairs in bash"],
   r"""
#!/bin/bash
declare -A capitals
capitals[«Deutschland§Germany»]="Berlin"
capitals[«Frankreich§France»]="Paris"
capitals[«Italien§Italy»]="«Rom§Rome»"

for country in "${!capitals[@]}"; do
    echo "$country: ${capitals[$country]}"
done
""",
   "`declare -A` legt ein assoziatives Array mit Text-Schlüsseln an (ab Bash 4). `${!capitals[@]}` liefert alle "
   "Schlüssel und `${capitals[$country]}` den Wert; die Reihenfolge beim Durchlaufen ist nicht festgelegt.",
   "`declare -A` creates an associative array with string keys (bash 4 or newer). `${!capitals[@]}` gives all keys "
   "and `${capitals[$country]}` the value; the iteration order is not defined.")

_s("arithmetic",
   ["Wie rechne ich in Bash?",
    "arithmetik in bash mit $(( ))",
    "zwei zahlen addieren bash",
    "modulo rechnen in bash"],
   ["How do I do math in bash?",
    "bash arithmetic $(( ))",
    "add two numbers in bash",
    "modulo in bash"],
   r"""
#!/bin/bash
a=17
b=5

echo "«Summe:§Sum:» $((a + b))"
echo "«Differenz:§Difference:» $((a - b))"
echo "«Produkt:§Product:» $((a * b))"
echo "«Ganzzahlige Division:§Integer division:» $((a / b))"
echo "«Rest:§Remainder:» $((a % b))"
echo "«Potenz:§Power:» $((a ** 2))"
""",
   "`$(( ))` rechnet mit ganzen Zahlen, Variablen brauchen darin kein `$`. `17 / 5` ergibt deshalb 3, den Rest 2 "
   "liefert `%`.",
   "`$(( ))` does integer arithmetic, and variables inside it don't need a `$`. That's why `17 / 5` gives 3, while "
   "`%` returns the remainder 2.",
   follow=[("Und mit Kommazahlen?", "And with decimal numbers?",
            r"""
awk 'BEGIN { printf "%.2f\n", 17 / 5 }'
# «Oder mit bc:§Or with bc:» echo "scale=2; 17 / 5" | bc
""",
            "Bash selbst kann nur ganze Zahlen; `awk` und `bc` rechnen mit Nachkommastellen und geben hier beide "
            "`3.40` aus. `bc` installierst du bei Bedarf mit `sudo apt install bc`.",
            "Bash itself only handles integers; `awk` and `bc` work with decimals and both print `3.40` here. "
            "Install `bc` with `sudo apt install bc` if it's missing.")])

_s("cmd_subst",
   ["Wie speichere ich die Ausgabe eines Befehls in einer Variablen?",
    "kommando substitution bash",
    "$( ) erklärt",
    "ergebnis eines befehls in einer variable speichern"],
   ["How do I store a command's output in a variable?",
    "command substitution bash",
    "$( ) explained"],
   r"""
#!/bin/bash
today=$(date +%Y-%m-%d)
file_count=$(find . -maxdepth 1 -type f | wc -l)
user=$(whoami)

echo "«Heute ist der§Today is» $today"
echo "$user «hat hier§has» $file_count «Dateien.§files here.»"
""",
   "`$(befehl)` führt den Befehl aus und setzt seine Ausgabe an dieser Stelle ein, abschließende Zeilenumbrüche "
   "werden entfernt. Die ältere Schreibweise mit Backticks funktioniert auch, `$( )` ist aber besser lesbar und "
   "lässt sich verschachteln.",
   "`$(command)` runs the command and inserts its output in place, with trailing newlines removed. The older "
   "backtick syntax works too, but `$( )` is easier to read and can be nested.")

_s("backup",
   ["Schreib mir ein Backup-Skript in Bash.",
    "bash skript für ein tägliches backup",
    "Wie sichere ich einen Ordner mit dem Datum im Dateinamen?",
    "backup skript mit tar und datum"],
   ["Write me a backup script in bash.",
    "bash script for daily backups",
    "how do i back up a folder with the date in the file name"],
   r"""
#!/bin/bash
set -euo pipefail

source_dir="$HOME/«Dokumente§Documents»"
backup_dir="$HOME/backups"
stamp=$(date +%Y-%m-%d_%H-%M-%S)
archive="$backup_dir/backup_$stamp.tar.gz"

mkdir -p "$backup_dir"
tar -czf "$archive" -C "$(dirname "$source_dir")" "$(basename "$source_dir")"
echo "«Backup erstellt:§Backup created:» $archive"

# «Optional: alte Backups löschen (älter als 6 volle Tage)§Optional: delete old backups (older than 6 full days)»
# find "$backup_dir" -name "backup_*.tar.gz" -type f -mtime +6 -delete
""",
   "Das Skript packt `~/Dokumente` in ein Archiv mit Datum und Uhrzeit im Namen; `-C` sorgt dafür, dass im Archiv "
   "nur der Ordnername statt des vollen Pfads steht. Entfernst du das `#` vor der letzten Zeile, löscht es Backups, "
   "die mindestens sieben volle Tage alt sind (`-mtime +6`).",
   "The script packs `~/Documents` into an archive with the date and time in its name; `-C` makes sure the archive "
   "contains just the folder name instead of the full path. Remove the `#` before the last line to delete backups "
   "that are at least seven full days old (`-mtime +6`).",
   follow=[("Wie lasse ich das jeden Tag automatisch laufen?", "How do I run it automatically every day?",
            r"""
chmod +x ~/backup.sh
(crontab -l 2>/dev/null; echo "0 2 * * * $HOME/backup.sh") | crontab -
""",
            "Die zweite Zeile hängt an deine bestehende Crontab einen Eintrag an, der das Skript täglich um 2:00 Uhr "
            "startet. Mit `crontab -l` prüfst du das Ergebnis.",
            "The second line appends an entry to your existing crontab that runs the script every day at 2:00. "
            "Check the result with `crontab -l`.")])

_s("rename_ext",
   ["Wie benenne ich viele Dateien auf einmal um, z. B. .jpeg in .jpg?",
    "dateiendung ändern für alle dateien bash",
    "dateien in einer schleife umbenennen",
    "massenumbenennung im terminal"],
   ["How do I rename many files at once, e.g. .jpeg to .jpg?",
    "change the file extension for all files bash",
    "rename files in a loop"],
   r"""
#!/bin/bash
shopt -s nullglob

for file in *.jpeg; do
    new="${file%.jpeg}.jpg"
    if [[ -e "$new" ]]; then
        echo "«Übersprungen, existiert schon:§Skipped, already exists:» $new"
    else
        mv -- "$file" "$new"
        echo "$file -> $new"
    fi
done
""",
   "`${file%.jpeg}` entfernt die Endung `.jpeg` vom Ende des Namens, danach wird `.jpg` angehängt. Gibt es den neuen "
   "Namen schon, wird die Datei übersprungen statt überschrieben, und `--` schützt vor Dateinamen, die mit einem "
   "Minus beginnen.",
   "`${file%.jpeg}` strips `.jpeg` from the end of the name, and then `.jpg` is appended. If the new name already "
   "exists, the file is skipped instead of overwritten, and `--` protects against file names starting with a dash.")

_s("count_lines",
   ["Wie zähle ich die Zeilen in allen .txt-Dateien?",
    "zeilen aller textdateien zusammenzählen",
    "Skript, das die Zeilen jeder Datei zählt",
    "wc -l für mehrere dateien"],
   ["How do I count the lines in all .txt files?",
    "sum the lines of all text files",
    "script that counts the lines per file"],
   r"""
#!/bin/bash
shopt -s nullglob
total=0

for file in *.txt; do
    lines=$(wc -l < "$file")
    echo "$file: $lines"
    total=$((total + lines))
done

echo "«Gesamt:§Total:» $total"
""",
   "Die Schleife gibt für jede Datei die Zeilenzahl aus und addiert sie in `total`. Ohne Skript geht es kurz mit "
   "`wc -l *.txt`, das bei mehreren Dateien am Ende ebenfalls eine Gesamtsumme zeigt.",
   "The loop prints the line count of every file and adds it to `total`. Without a script, `wc -l *.txt` does it "
   "too and prints a total at the end when there are several files.",
   follow=[("Und in allen Unterordnern?", "And in all subfolders?",
            'find . -type f -name "*.txt" -exec cat {} + | wc -l',
            "`find` sammelt alle `.txt`-Dateien rekursiv, `cat` gibt sie hintereinander aus und `wc -l` zählt die "
            "Zeilen insgesamt.",
            "`find` collects all `.txt` files recursively, `cat` prints them one after another and `wc -l` counts "
            "the lines in total.")])

_s("strings",
   ["Wie bearbeite ich Strings in Bash?",
    "string länge bash",
    "teilstring in bash",
    "dateiendung aus einer variable entfernen bash"],
   ["How do I manipulate strings in bash?",
    "string length bash",
    "substring in bash",
    "remove the file extension from a variable in bash"],
   r"""
#!/bin/bash
text="«Hallo Welt§Hello world»"
file="«bericht§report».final.pdf"

echo "«Länge:§Length:» ${#text}"
echo "«Ab Position 6:§From position 6:» ${text:6}"
echo "«Ersetzt:§Replaced:» ${text/«Welt§world»/Bash}"
echo "«Großbuchstaben:§Uppercase:» ${text^^}"
echo "«Endung:§Extension:» ${file##*.}"
echo "«Ohne Endung:§Without extension:» ${file%.*}"
""",
   "`${#text}` ist die Länge, `${text:6}` der Rest ab Position 6 (gezählt ab 0), `${text/alt/neu}` ersetzt das erste "
   "Vorkommen und `${text^^}` wandelt in Großbuchstaben um. `${file##*.}` entfernt alles bis zum letzten Punkt, "
   "`${file%.*}` den letzten Punkt samt Endung.",
   "`${#text}` is the length, `${text:6}` the rest from position 6 (counting from 0), `${text/old/new}` replaces "
   "the first match and `${text^^}` converts to uppercase. `${file##*.}` removes everything up to the last dot, "
   "`${file%.*}` removes the last dot and the extension.")

_s("defaults",
   ["Wie setze ich einen Standardwert für eine Variable in Bash?",
    "default wert, wenn kein argument übergeben wird",
    "${1:-default} erklärt"],
   ["How do I set a default value for a variable in bash?",
    "default value if no argument is given",
    "${1:-default} explained"],
   r"""
#!/bin/bash
name="${1:-«Gast§guest»}"
port="${PORT:-8080}"

echo "«Hallo§Hello», $name"
echo "«Server-Port:§Server port:» $port"
""",
   "`${1:-Gast}` nimmt das erste Argument oder `Gast`, wenn keins übergeben wurde oder es leer ist. Genauso nutzt "
   "`${PORT:-8080}` die Umgebungsvariable `PORT`, falls gesetzt, z. B. bei `PORT=3000 ./skript.sh`.",
   "`${1:-guest}` uses the first argument, or `guest` if none was given or it is empty. In the same way, "
   "`${PORT:-8080}` uses the environment variable `PORT` if set, e.g. with `PORT=3000 ./script.sh`.")

_s("cmd_exists",
   ["Wie prüfe ich in einem Skript, ob ein Programm installiert ist?",
    "command -v im skript",
    "prüfen ob ein befehl existiert",
    "skript soll prüfen, ob git installiert ist"],
   ["How do I check in a script whether a program is installed?",
    "command -v bash",
    "check if a command exists"],
   r"""
#!/bin/bash
for cmd in git curl jq; do
    if command -v "$cmd" > /dev/null 2>&1; then
        echo "$cmd: «installiert§installed»"
    else
        echo "$cmd: «fehlt§missing»"
    fi
done
""",
   "`command -v` gibt den Pfad aus und endet mit Code 0, wenn der Befehl existiert; die Ausgabe wird hier nach "
   "`/dev/null` verworfen. Das ist zuverlässiger als `which` und erkennt auch eingebaute Befehle und Funktionen.",
   "`command -v` prints the path and exits with code 0 if the command exists; here the output is discarded to "
   "`/dev/null`. It's more reliable than `which` and also recognizes builtins and functions.")

_s("root_check",
   ["Wie prüfe ich, ob ein Skript als root läuft?",
    "skript nur mit sudo erlauben",
    "EUID prüfen bash"],
   ["How do I check if a script is running as root?",
    "allow a script only with sudo",
    "check EUID in bash"],
   r"""
#!/bin/bash
if [[ $EUID -ne 0 ]]; then
    echo "«Bitte mit sudo ausführen.§Please run with sudo.»" >&2
    exit 1
fi

echo "«Läuft als root.§Running as root.»"
""",
   "`$EUID` ist die effektive Benutzer-ID, root hat immer die 0. Ist sie nicht 0, gibt das Skript einen Hinweis auf "
   "stderr aus (`>&2`) und bricht mit Code 1 ab.",
   "`$EUID` is the effective user ID, and root always has 0. If it isn't 0, the script prints a hint to stderr "
   "(`>&2`) and exits with code 1.")

_s("select_menu",
   ["Wie baue ich ein einfaches Menü in einem Bash-Skript?",
    "auswahlmenü bash select",
    "menü im terminal mit bash"],
   ["How do I build a simple menu in a bash script?",
    "bash select menu",
    "terminal menu with bash"],
   r"""
#!/bin/bash
PS3="«Deine Wahl: §Your choice: »"

select option in "«Datum anzeigen§Show date»" "«Speicherplatz§Disk space»" "«Beenden§Quit»"; do
    case $REPLY in
        1) date ;;
        2) df -h ;;
        3) break ;;
        *) echo "«Ungültige Auswahl§Invalid choice»" ;;
    esac
done
""",
   "`select` nummeriert die Optionen automatisch und wiederholt die Abfrage, bis `break` die Schleife beendet. "
   "`$REPLY` enthält die eingegebene Nummer, `PS3` legt die Eingabeaufforderung fest.",
   "`select` numbers the options automatically and keeps asking until `break` ends the loop. `$REPLY` holds the "
   "number that was entered, and `PS3` sets the prompt.")

_s("getopts",
   ["Wie werte ich Optionen wie -v oder -o in einem Bash-Skript aus?",
    "getopts beispiel",
    "kommandozeilenoptionen parsen bash"],
   ["How do I parse options like -v or -o in a bash script?",
    "getopts example",
    "parse command line options bash"],
   r"""
#!/bin/bash
verbose=0
output="«ergebnis.txt§result.txt»"

while getopts "vo:h" opt; do
    case $opt in
        v) verbose=1 ;;
        o) output="$OPTARG" ;;
        h) echo "«Benutzung:§Usage:» $0 [-v] [-o «DATEI§FILE»]"; exit 0 ;;
        *) exit 1 ;;
    esac
done
shift $((OPTIND - 1))

echo "verbose=$verbose, output=$output, «übrig:§remaining:» $*"
""",
   'In `"vo:h"` steht jeder Buchstabe für eine Option; der Doppelpunkt nach `o` bedeutet, dass `-o` einen Wert '
   'erwartet, der in `$OPTARG` landet. `shift $((OPTIND - 1))` entfernt die verarbeiteten Optionen, danach stehen '
   'die übrigen Argumente in `$@`.',
   'In `"vo:h"` each letter is an option; the colon after `o` means `-o` expects a value, which ends up in '
   '`$OPTARG`. `shift $((OPTIND - 1))` removes the processed options, so the remaining arguments are left in `$@`.')

_s("trap_cleanup",
   ["Wie räume ich temporäre Dateien am Ende eines Skripts automatisch auf?",
    "trap beim beenden des skripts",
    "mktemp und trap beispiel"],
   ["How do I clean up temporary files automatically when a script ends?",
    "trap exit bash",
    "mktemp and trap example"],
   r"""
#!/bin/bash
set -euo pipefail

tmpdir=$(mktemp -d)
trap 'rm -rf "$tmpdir"' EXIT

echo "«Arbeite in§Working in» $tmpdir"
curl -s -o "$tmpdir/page.html" https://example.com
wc -c < "$tmpdir/page.html"
""",
   "`mktemp -d` legt einen eindeutigen temporären Ordner an, und `trap ... EXIT` führt das Aufräumen aus, sobald das "
   "Skript endet, auch nach einem Fehler oder Strg+C. Die einfachen Anführungszeichen sorgen dafür, dass `$tmpdir` "
   "erst beim Ausführen der Falle ausgewertet wird.",
   "`mktemp -d` creates a unique temporary folder, and `trap ... EXIT` runs the cleanup as soon as the script ends, "
   "even after an error or Ctrl+C. The single quotes make sure `$tmpdir` is only expanded when the trap runs.")

_s("retry",
   ["Wie wiederhole ich einen Befehl, bis er klappt?",
    "retry schleife bash",
    "skript soll es mehrmals versuchen",
    "warten bis ein server erreichbar ist bash"],
   ["How do I retry a command until it succeeds?",
    "retry loop bash",
    "wait until a server is reachable bash"],
   r"""
#!/bin/bash
url="https://example.com"
max_tries=5

for ((try = 1; try <= max_tries; try++)); do
    if curl -fsS -o /dev/null "$url"; then
        echo "«Erreichbar nach $try Versuch(en).§Reachable after $try attempt(s).»"
        exit 0
    fi
    echo "«Versuch $try fehlgeschlagen, warte 5 Sekunden...§Attempt $try failed, waiting 5 seconds...»"
    sleep 5
done

echo "«Nicht erreichbar.§Not reachable.»" >&2
exit 1
""",
   "Die Schleife versucht es bis zu fünfmal; `curl -f` wertet auch HTTP-Fehler wie 404 als Fehlschlag, sodass `if` "
   "nur bei Erfolg greift. Zwischen den Versuchen wartet `sleep 5` fünf Sekunden.",
   "The loop tries up to five times; `curl -f` treats HTTP errors like 404 as failures, so the `if` only succeeds "
   "on a real success. `sleep 5` waits five seconds between attempts.")

_s("csv_sum",
   ["Wie lese ich eine CSV-Datei in Bash ein und summiere eine Spalte?",
    "csv in bash verarbeiten",
    "csv ohne kopfzeile einlesen bash"],
   ["How do I read a CSV file in bash and sum a column?",
    "process a csv in bash",
    "read a csv without the header in bash"],
   r"""
#!/bin/bash
file="«umsatz.csv§sales.csv»"
total=0

while IFS=',' read -r day amount; do
    total=$((total + amount))
done < <(tail -n +2 "$file")

echo "«Summe:§Total:» $total"
""",
   "`tail -n +2` überspringt die Kopfzeile, `IFS=','` teilt jede Zeile am Komma in `day` und `amount`. `< <(...)` "
   "leitet die Ausgabe so in die Schleife, dass `total` danach noch gilt; Bash rechnet hier nur mit ganzen Zahlen.",
   "`tail -n +2` skips the header line, and `IFS=','` splits each line at the comma into `day` and `amount`. "
   "`< <(...)` feeds the output into the loop in a way that keeps `total` afterwards; bash only handles whole "
   "numbers here.")

_s("lowercase_names",
   ["Wie benenne ich alle Dateien in Kleinbuchstaben um?",
    "dateinamen klein schreiben bash",
    "großbuchstaben in dateinamen ändern"],
   ["How do I rename all files to lowercase?",
    "lowercase file names bash",
    "convert file names to lower case"],
   r"""
#!/bin/bash
for file in *; do
    [[ -f "$file" ]] || continue
    lower="${file,,}"
    if [[ "$file" != "$lower" ]]; then
        mv -n -- "$file" "$lower"
    fi
done
""",
   "`${file,,}` wandelt den Namen in Kleinbuchstaben um (ab Bash 4), umbenannt wird nur, wenn sich etwas ändert. "
   "`-n` überschreibt keine vorhandene Datei, falls es z. B. `Bild.JPG` und `bild.jpg` schon beide gibt.",
   "`${file,,}` converts the name to lowercase (bash 4 or newer), and the file is only renamed if something "
   "changes. `-n` doesn't overwrite an existing file in case, say, `Photo.JPG` and `photo.jpg` both exist.")

_s("spaces_to_underscores",
   ["Wie ersetze ich Leerzeichen in Dateinamen durch Unterstriche?",
    "leerzeichen aus dateinamen entfernen",
    "dateinamen mit leerzeichen umbenennen bash"],
   ["How do I replace spaces in file names with underscores?",
    "remove spaces from file names",
    "rename files with spaces bash"],
   r"""
#!/bin/bash
shopt -s nullglob

for file in *\ *; do
    mv -n -- "$file" "${file// /_}"
done
""",
   '`*\\ *` passt auf alle Namen mit mindestens einem Leerzeichen, und `${file// /_}` ersetzt jedes Leerzeichen durch '
   '`_`. Die Anführungszeichen um `"$file"` sind hier entscheidend, sonst würde Bash den Namen an den Leerzeichen zerlegen.',
   '`*\\ *` matches every name with at least one space, and `${file// /_}` replaces each space with `_`. The quotes '
   'around `"$file"` are essential here, otherwise bash would split the name at the spaces.')

_s("log_function",
   ["Wie schreibe ich in einem Bash-Skript Logmeldungen mit Zeitstempel?",
    "log funktion bash",
    "logging in shell skripten"],
   ["How do I write log messages with timestamps in a bash script?",
    "log function bash",
    "logging in shell scripts"],
   r"""
#!/bin/bash
logfile="«skript.log§script.log»"

log() {
    echo "$(date '+%Y-%m-%d %H:%M:%S') [$1] $2" | tee -a "$logfile"
}

log INFO "«Skript gestartet§Script started»"
log WARN "«Wenig Speicherplatz§Low disk space»"
log ERROR "«Etwas ist schiefgelaufen§Something went wrong»"
""",
   "Die Funktion `log` setzt vor jede Meldung Datum, Uhrzeit und Stufe; `tee -a` zeigt sie an und hängt sie an "
   "`skript.log` an. So lässt sich später nachvollziehen, wann was passiert ist.",
   "The `log` function prefixes every message with date, time and level; `tee -a` prints it and appends it to "
   "`script.log`. That way you can trace later what happened when.")

_s("disk_warning",
   ["Schreib ein Skript, das warnt, wenn die Festplatte fast voll ist.",
    "speicherplatz überwachen bash skript",
    "warnung bei voller festplatte"],
   ["Write a script that warns when the disk is almost full.",
    "monitor disk space bash script",
    "alert when the disk is full"],
   r"""
#!/bin/bash
limit=90
usage=$(df --output=pcent / | tail -n 1 | tr -dc '0-9')

if [[ $usage -ge $limit ]]; then
    echo "«Warnung: / ist zu $usage % voll.§Warning: / is $usage% full.»"
else
    echo "«Alles gut: / ist zu $usage % belegt.§All good: / is $usage% used.»"
fi
""",
   "`df --output=pcent /` gibt nur die Belegung in Prozent aus, `tail` nimmt die Zeile mit der Zahl und "
   "`tr -dc '0-9'` entfernt alles außer Ziffern. Per Cron regelmäßig gestartet, kann das Skript z. B. eine "
   "Benachrichtigung auslösen.",
   "`df --output=pcent /` prints only the usage percentage, `tail` takes the line with the number and "
   "`tr -dc '0-9'` removes everything except digits. Run regularly via cron, the script can trigger a notification, "
   "for example.")

_s("site_check",
   ["Wie prüfe ich mit einem Skript, ob Webseiten erreichbar sind?",
    "http status in bash prüfen",
    "website monitoring skript"],
   ["How do I check with a script whether websites are up?",
    "check http status in bash",
    "website monitoring script"],
   r"""
#!/bin/bash
for url in https://example.com https://example.org; do
    code=$(curl -s -o /dev/null -w "%{http_code}" "$url")
    if [[ $code == 200 ]]; then
        echo "OK    $url"
    else
        echo "«FEHLER§ERROR» $url (HTTP $code)"
    fi
done
""",
   '`-w "%{http_code}"` gibt nur den HTTP-Statuscode aus, `-o /dev/null` verwirft den Seiteninhalt. Ist die Seite '
   'gar nicht erreichbar, liefert curl den Code `000`.',
   '`-w "%{http_code}"` prints only the HTTP status code, and `-o /dev/null` discards the page content. If the '
   'site can\'t be reached at all, curl reports the code `000`.')

_s("guessing_game",
   ["Schreib ein Zahlenratespiel in Bash.",
    "zahlen raten spiel bash",
    "zufallszahl in bash erzeugen"],
   ["Write a number guessing game in bash.",
    "number guessing game bash",
    "generate a random number in bash"],
   r"""
#!/bin/bash
secret=$((RANDOM % 100 + 1))
tries=0

while true; do
    read -r -p "«Rate eine Zahl zwischen 1 und 100: §Guess a number between 1 and 100: »" guess || exit 1
    if ! [[ $guess =~ ^[1-9][0-9]*$ ]]; then
        echo "«Bitte eine Zahl eingeben.§Please enter a number.»"
        continue
    fi
    tries=$((tries + 1))
    if (( guess < secret )); then
        echo "«Zu klein.§Too low.»"
    elif (( guess > secret )); then
        echo "«Zu groß.§Too high.»"
    else
        echo "«Richtig! Benötigte Versuche: $tries§Correct! Number of tries: $tries»"
        break
    fi
done
""",
   "`$RANDOM` liefert eine Zufallszahl von 0 bis 32767, mit `% 100 + 1` wird daraus eine Zahl von 1 bis 100. Die "
   "Schleife läuft, bis die Zahl erraten ist, und `(( ))` vergleicht Zahlen ohne `$`.",
   "`$RANDOM` gives a random number from 0 to 32767, and `% 100 + 1` turns it into a number from 1 to 100. The "
   "loop runs until the number is guessed, and `(( ))` compares numbers without `$`.")

_s("sum_args",
   ["Schreib ein Skript, das alle übergebenen Zahlen addiert.",
    "summe der argumente bash",
    "zahlen als parameter addieren"],
   ["Write a script that adds up all numbers passed to it.",
    "sum of arguments bash",
    "add numbers given as parameters"],
   r"""
#!/bin/bash
sum=0

for n in "$@"; do
    if ! [[ $n =~ ^-?(0|[1-9][0-9]*)$ ]]; then
        echo "«Keine ganze Zahl:§Not an integer:» $n" >&2
        exit 1
    fi
    sum=$((sum + n))
done

echo "«Summe:§Sum:» $sum"
""",
   'Die Schleife geht mit `"$@"` über alle Argumente, prüft jedes mit einem regulären Ausdruck und addiert es zur '
   'Summe. Aufruf z. B. `./summe.sh 4 8 15`, die Ausgabe ist dann `Summe: 27`.',
   'The loop goes through all arguments with `"$@"`, checks each one with a regular expression and adds it to the '
   'sum. Run it like `./sum.sh 4 8 15`, and the output is `Sum: 27`.')

_s("largest_files",
   ["Schreib ein Skript, das die 10 größten Dateien in einem Ordner anzeigt.",
    "größte dateien finden skript",
    "top 10 große dateien bash"],
   ["Write a script that shows the 10 largest files in a folder.",
    "find the largest files script",
    "top 10 biggest files bash"],
   r"""
#!/bin/bash
dir="${1:-.}"
count="${2:-10}"

find "$dir" -type f -printf '%s\t%p\n' | sort -nr | head -n "$count" |
while IFS=$'\t' read -r size path; do
    echo "$(numfmt --to=iec "$size")  $path"
done
""",
   "`find -printf '%s\\t%p\\n'` gibt Größe in Bytes und Pfad aus, `sort -nr` sortiert absteigend und `head` begrenzt "
   "auf die gewünschte Anzahl. `numfmt --to=iec` macht aus Bytes lesbare Angaben mit K, M oder G; Aufruf z. B. "
   "`./groesste.sh ~/Downloads 5`.",
   "`find -printf '%s\\t%p\\n'` prints the size in bytes and the path, `sort -nr` sorts in descending order and "
   "`head` limits the output. `numfmt --to=iec` turns bytes into readable sizes with K, M or G; run it like "
   "`./largest.sh ~/Downloads 5`.")

_s("delete_old",
   ["Schreib ein Skript, das Dateien löscht, die älter als 30 Tage sind.",
    "alte dateien automatisch löschen bash",
    "dateien älter als x tage per skript entfernen"],
   ["Write a script that deletes files older than 30 days.",
    "automatically delete old files bash",
    "remove files older than x days script"],
   r"""
#!/bin/bash
set -euo pipefail

dir="${1:?«Bitte einen Ordner angeben§Please specify a directory»}"
days="${2:-30}"

echo "«Diese Dateien sind älter als $days Tage:§These files are older than $days days:»"
find "$dir" -type f -mmin +"$((days * 24 * 60))" -print

read -r -p "«Wirklich löschen? (j/n) §Really delete? (y/n) »" answer
if [[ $answer == «j§y» ]]; then
    find "$dir" -type f -mmin +"$((days * 24 * 60))" -delete
    echo "«Gelöscht.§Deleted.»"
fi
""",
   "Das Skript zeigt zuerst alle betroffenen Dateien und löscht erst nach Bestätigung mit `j`. `${1:?...}` bricht "
   "mit einer Meldung ab, wenn kein Ordner angegeben wurde, und `${2:-30}` setzt 30 Tage als Standard. "
   "`-mmin` mit den Tagen in Minuten trifft auf die Minute genau alles, was älter ist; `-mtime +30` träfe erst "
   "Dateien ab 31 "
   "vollen Tagen, weil find angefangene Tage abschneidet.",
   "The script first lists all affected files and only deletes them after you confirm with `y`. `${1:?...}` aborts "
   "with a message if no folder was given, and `${2:-30}` sets 30 days as the default. `-mmin` with the days "
   "converted to minutes matches everything older, to the minute; `-mtime +30` would only match files of 31 full "
   "days or "
   "more, because find drops partial days.")

_s("countdown",
   ["Wie schreibe ich einen Countdown in Bash?",
    "countdown timer skript",
    "sleep in einer schleife"],
   ["How do I write a countdown in bash?",
    "countdown timer script",
    "sleep in a loop"],
   r"""
#!/bin/bash
seconds="${1:-10}"

while [[ $seconds -gt 0 ]]; do
    echo "$seconds..."
    sleep 1
    seconds=$((seconds - 1))
done

echo "«Zeit ist um!§Time's up!»"
""",
   "Die Schleife zählt von der übergebenen Zahl (Standard 10) herunter, `sleep 1` wartet jeweils eine Sekunde. "
   "Aufruf z. B. `./countdown.sh 5`.",
   "The loop counts down from the given number (default 10), and `sleep 1` waits one second each time. Run it like "
   "`./countdown.sh 5`.")

_s("project_skeleton",
   ["Schreib ein Skript, das eine Projektstruktur mit Ordnern anlegt.",
    "projektordner automatisch erstellen bash",
    "ordnerstruktur per skript anlegen"],
   ["Write a script that creates a project folder structure.",
    "create project folders automatically bash",
    "set up a directory structure with a script"],
   r"""
#!/bin/bash
set -euo pipefail

name="${1:?«Projektname fehlt§Project name missing»}"

mkdir -p "$name"/{src,tests,docs}
touch "$name/src/main.py" "$name/tests/test_main.py"
printf '# %s\n' "$name" > "$name/README.md"

echo "«Projekt $name angelegt:§Project $name created:»"
find "$name" | sort
""",
   "`{src,tests,docs}` wird zu drei Ordnern erweitert, die `mkdir -p` auf einmal anlegt; `printf` schreibt eine "
   "Überschrift in die README. Aufruf z. B. `./neues_projekt.sh webapp`, am Ende zeigt `find | sort` die Struktur.",
   "`{src,tests,docs}` expands to three folders that `mkdir -p` creates at once, and `printf` writes a heading into "
   "the README. Run it like `./new_project.sh webapp`; at the end, `find | sort` shows the structure.")

_s("even_odd",
   ["Wie prüfe ich in Bash, ob eine Zahl gerade ist?",
    "gerade oder ungerade bash",
    "modulo in einer if abfrage bash"],
   ["How do I check in bash whether a number is even?",
    "even or odd bash",
    "modulo in an if statement bash"],
   r"""
#!/bin/bash
for n in {1..10}; do
    if (( n % 2 == 0 )); then
        echo "$n «ist gerade§is even»"
    else
        echo "$n «ist ungerade§is odd»"
    fi
done
""",
   "`%` liefert den Rest der Division; ist `n % 2` gleich 0, ist die Zahl gerade. `(( ))` wertet die Bedingung "
   "arithmetisch aus und ist wahr oder falsch.",
   "`%` gives the remainder of a division; if `n % 2` is 0, the number is even. `(( ))` evaluates the condition "
   "arithmetically and is either true or false.")

_s("times_table",
   ["Wie gebe ich das Einmaleins mit verschachtelten Schleifen aus?",
    "verschachtelte schleifen bash",
    "printf in bash formatieren"],
   ["How do I print a multiplication table with nested loops?",
    "nested loops bash",
    "formatting output with printf in bash"],
   r"""
#!/bin/bash
for i in {1..10}; do
    for j in {1..10}; do
        printf '%4d' $((i * j))
    done
    echo
done
""",
   "Die äußere Schleife geht über die Zeilen, die innere über die Spalten. `printf '%4d'` gibt jede Zahl "
   "rechtsbündig mit vier Zeichen Breite aus, und `echo` beendet die Zeile.",
   "The outer loop goes over the rows, the inner one over the columns. `printf '%4d'` prints each number "
   "right-aligned in a field four characters wide, and `echo` ends the line.")

_s("regex_check",
   ["Wie prüfe ich eine Eingabe mit einem regulären Ausdruck in Bash?",
    "regex mit if in bash",
    "e-mail format prüfen bash",
    "=~ in bash"],
   ["How do I check input against a regular expression in bash?",
    "regex in bash if",
    "validate an email format in bash",
    "=~ operator in bash"],
   r"""
#!/bin/bash
read -r -p "«E-Mail-Adresse: §Email address: »" email
pattern='^[^@[:space:]]+@[^@[:space:]]+\.[A-Za-z]{2,}$'

if [[ $email =~ $pattern ]]; then
    echo "«Sieht gültig aus.§Looks valid.»"
else
    echo "«Ungültiges Format.§Invalid format.»"
fi
""",
   "`=~` vergleicht mit einem erweiterten regulären Ausdruck; das Muster steht in einer Variablen, weil "
   "Anführungszeichen direkt hinter `=~` es zu normalem Text machen würden. Die Prüfung ist bewusst grob und erkennt "
   "nur das Format, nicht, ob die Adresse existiert.",
   "`=~` matches against an extended regular expression; the pattern is stored in a variable because quotes right "
   "after `=~` would turn it into plain text. The check is deliberately rough and only tests the format, not whether "
   "the address exists.")

_s("contains",
   ["Wie prüfe ich, ob ein String einen bestimmten Text enthält?",
    "string enthält teilstring bash",
    "contains in bash"],
   ["How do I check if a string contains some text?",
    "string contains substring bash",
    "bash check if a variable contains a word"],
   r"""
#!/bin/bash
line="«2024-05-01 FEHLER Datenbank nicht erreichbar§2024-05-01 ERROR database unreachable»"

if [[ $line == *"«FEHLER§ERROR»"* ]]; then
    echo "«Die Zeile enthält einen Fehler.§The line contains an error.»"
fi
""",
   "Innerhalb von `[[ ]]` stehen die `*` für beliebigen Text, der Vergleich ist also wahr, wenn `FEHLER` irgendwo "
   "vorkommt. Der Suchtext steht in Anführungszeichen, die Sterne außerhalb.",
   "Inside `[[ ]]`, each `*` stands for any text, so the test is true if `ERROR` appears anywhere. The search text "
   "goes in quotes, the asterisks outside.")

_s("ping_hosts",
   ["Wie pinge ich alle Server aus einer Liste nacheinander an?",
    "hosts aus einer datei pingen skript",
    "für jede zeile einer datei einen befehl ausführen"],
   ["How do I ping every server from a list?",
    "ping hosts from a file script",
    "run a command for each line of a file"],
   r"""
#!/bin/bash
while IFS= read -r host; do
    [[ -z "$host" || $host == \#* ]] && continue
    if ping -c 1 -W 2 "$host" > /dev/null 2>&1; then
        echo "$host: «erreichbar§reachable»"
    else
        echo "$host: «nicht erreichbar§unreachable»"
    fi
done < hosts.txt
""",
   "Die Schleife liest `hosts.txt` Zeile für Zeile, leere Zeilen und Kommentare mit `#` werden übersprungen. `-c 1` "
   "schickt ein Paket, und `-W 2` wartet höchstens zwei Sekunden auf eine Antwort.",
   "The loop reads `hosts.txt` line by line and skips empty lines and comments starting with `#`. `-c 1` sends one "
   "packet, and `-W 2` waits at most two seconds for a reply.")

_s("config_heredoc",
   ["Wie erzeuge ich in einem Skript eine Konfigurationsdatei mit Variablen?",
    "heredoc mit variablen in eine datei schreiben",
    "config datei aus einem skript schreiben"],
   ["How do I generate a config file with variables in a script?",
    "write a file with a heredoc and variables",
    "write a config file from a script"],
   r"""
#!/bin/bash
app_name="«meine-app§my-app»"
port="${1:-8080}"

cat > config.ini << EOF
[app]
name=$app_name
port=$port
created=$(date +%Y-%m-%d)
EOF

echo "«config.ini wurde erstellt:§config.ini was created:»"
cat config.ini
""",
   "Weil `EOF` hier nicht in Anführungszeichen steht, ersetzt Bash `$app_name`, `$port` und `$(date ...)` im Text. "
   "Soll der Text wörtlich bleiben, schreibst du `<< 'EOF'`.",
   "Because `EOF` is not quoted here, bash expands `$app_name`, `$port` and `$(date ...)` in the text. To keep the "
   "text literal, write `<< 'EOF'`.")

_s("bool_function",
   ["Wie schreibe ich eine Funktion, die wahr oder falsch zurückgibt?",
    "bash funktion als bedingung in if",
    "return code einer funktion nutzen"],
   ["How do I write a function that returns true or false?",
    "use a bash function as an if condition",
    "use the return code of a function"],
   r"""
#!/bin/bash
is_number() {
    [[ $1 =~ ^[0-9]+$ ]]
}

for value in 42 abc 7; do
    if is_number "$value"; then
        echo "$value «ist eine Zahl§is a number»"
    else
        echo "$value «ist keine Zahl§is not a number»"
    fi
done
""",
   "Eine Funktion gibt den Exit-Code ihres letzten Befehls zurück, hier das Ergebnis von `[[ ]]`, wobei 0 „wahr“ "
   "bedeutet. Deshalb lässt sie sich direkt hinter `if` verwenden; mit `return 1` gibst du ausdrücklich „falsch“ zurück.",
   "A function returns the exit code of its last command, here the result of `[[ ]]`, where 0 means \"true\". "
   "That's why it can be used directly after `if`; `return 1` returns \"false\" explicitly.")

_s("find_loop",
   ["Wie verarbeite ich in einem Skript sicher alle von find gefundenen Dateien?",
    "find ergebnis in einer while schleife",
    "dateinamen mit leerzeichen in einer find schleife"],
   ["How do I safely process all files found by find in a script?",
    "find results in a while loop",
    "file names with spaces in a find loop"],
   r"""
#!/bin/bash
set -euo pipefail

find . -type f -name "*.log" -print0 |
while IFS= read -r -d '' file; do
    lines=$(wc -l < "$file")
    echo "$file: $lines «Zeilen§lines»"
done
""",
   "`-print0` trennt die Dateinamen mit Nullbytes, und `read -d ''` liest genau bis dorthin, so funktionieren auch "
   "Leerzeichen und Sonderzeichen. Statt `wc -l` kannst du in der Schleife jeden anderen Befehl auf `\"$file\"` "
   "anwenden.",
   "`-print0` separates the file names with null bytes and `read -d ''` reads exactly up to them, so spaces and "
   "special characters work too. Instead of `wc -l`, you can run any other command on `\"$file\"` inside the loop.")

_s("compress_old_logs",
   ["alte logdateien per skript komprimieren",
    "skript: logs älter als einen tag mit gzip packen",
    "Wie komprimiere ich alte Logs automatisch?"],
   ["compress old log files with a script",
    "script that gzips logs older than a day",
    "How do I compress old logs automatically?"],
   r"""
#!/bin/bash
set -euo pipefail

find /var/log/«meine-app§my-app» -type f -name "*.log" -mtime +0 -print0 |
while IFS= read -r -d '' file; do
    gzip -- "$file"
    echo "«Komprimiert:§Compressed:» $file"
done
""",
   "Das Skript sucht alle `.log`-Dateien, die älter als 24 Stunden sind (`-mtime +0`), und komprimiert jede mit "
   "`gzip`; `-print0` und `read -d ''` schützen Namen mit Leerzeichen. Per Cron gestartet läuft das jeden Tag.",
   "The script finds all `.log` files older than 24 hours (`-mtime +0`) and compresses each with `gzip`; `-print0` "
   "and `read -d ''` protect names with spaces. Start it from cron to run it every day.")

_s("confirm",
   ["Wie frage ich in einem Skript nach einer Bestätigung (j/n)?",
    "ja nein abfrage bash",
    "skript soll vor dem weitermachen nachfragen"],
   ["How do I ask for confirmation (y/n) in a script?",
    "yes no prompt bash",
    "make a script ask before continuing"],
   r"""
#!/bin/bash
confirm() {
    local answer
    read -r -p "$1 «[j/N] §[y/N] »" answer
    [[ $answer == [«jJ§yY»] ]]
}

if confirm "«Weitermachen?§Continue?»"; then
    echo "«Weiter geht's.§Continuing.»"
else
    echo "«Abgebrochen.§Cancelled.»"
fi
""",
   "`confirm` zeigt die Frage an und ist nur bei `j` oder `J` wahr, alles andere einschließlich Enter gilt als Nein. "
   "Das großgeschriebene `N` in `[j/N]` zeigt dem Nutzer diesen Standard an.",
   "`confirm` shows the question and is only true for `y` or `Y`; anything else, including just Enter, counts as "
   "no. The capital `N` in `[y/N]` tells the user that this is the default.")

_s("confirm_delete",
   ["sicherheitsabfrage vor dem löschen",
    "Wie frage ich im Skript nach, bevor Dateien gelöscht werden?",
    "skript soll vor rm nachfragen"],
   ["confirmation prompt before deleting",
    "ask before a script deletes files",
    "confirm before rm in bash"],
   r"""
#!/bin/bash
confirm() {
    local answer
    read -r -p "$1 «[j/N] §[y/N] »" answer
    [[ $answer == [«jJ§yY»] ]]
}

if confirm "«Alle .tmp-Dateien löschen?§Delete all .tmp files?»"; then
    rm -f -- *.tmp
    echo "«Erledigt.§Done.»"
else
    echo "«Abgebrochen.§Cancelled.»"
fi
""",
   "Gelöscht wird nur, wenn du mit `j` oder `J` antwortest; alles andere einschließlich Enter bricht ab. "
   "`rm -f -- *.tmp` entfernt dann alle `.tmp`-Dateien im aktuellen Ordner.",
   "Files are only deleted if you answer `y` or `Y`; anything else, including just Enter, cancels. "
   "`rm -f -- *.tmp` then removes all `.tmp` files in the current folder.")

_s("parse_config",
   ["Wie lese ich eine Konfigurationsdatei mit key=value in Bash ein?",
    "config datei parsen bash",
    "schlüssel wert datei einlesen"],
   ["How do I read a key=value config file in bash?",
    "parse a config file in bash",
    "read a key value file"],
   r"""
#!/bin/bash
declare -A config

while IFS='=' read -r key value; do
    [[ -z "$key" || $key == \#* ]] && continue
    config[$key]="$value"
done < settings.conf

echo "Host: ${config[host]:-localhost}"
echo "Port: ${config[port]:-8080}"
""",
   "`IFS='='` teilt jede Zeile am ersten Gleichheitszeichen in Schlüssel und Wert, weitere `=` bleiben im Wert "
   "erhalten. Leerzeilen und Kommentare werden übersprungen, und `${config[port]:-8080}` liefert einen Standardwert, "
   "falls der Schlüssel fehlt.",
   "`IFS='='` splits each line at the first equals sign into key and value, and any further `=` stays in the value. "
   "Empty lines and comments are skipped, and `${config[port]:-8080}` provides a default if the key is missing.")

_s("parallel",
   ["Wie starte ich mehrere Befehle parallel in einem Skript und warte auf alle?",
    "parallel ausführen bash wait",
    "hintergrundjobs im skript abwarten"],
   ["How do I run several commands in parallel in a script and wait for all of them?",
    "run in parallel bash wait",
    "wait for background jobs in a script"],
   r"""
#!/bin/bash
for host in example.com example.org example.net; do
    ping -c 3 "$host" > "ping_$host.log" 2>&1 &
done

wait
echo "«Alle Pings abgeschlossen.§All pings finished.»"
""",
   "Das `&` startet jeden Ping im Hintergrund, sodass alle gleichzeitig laufen. `wait` blockiert, bis alle "
   "Hintergrundjobs fertig sind; die Ausgaben landen in eigenen Logdateien.",
   "The `&` starts every ping in the background so they all run at the same time. `wait` blocks until all "
   "background jobs are finished; each output goes to its own log file.")

_s("die",
   ["Wie gebe ich in einem Skript eine Fehlermeldung aus und breche ab?",
    "fehlermeldung auf stderr ausgeben bash",
    "die funktion in bash"],
   ["How do I print an error message and exit in a script?",
    "print an error to stderr bash",
    "die function in bash"],
   r"""
#!/bin/bash
die() {
    echo "«Fehler:§Error:» $*" >&2
    exit 1
}

[[ $# -eq 1 ]] || die "«Genau ein Argument erwartet.§Exactly one argument expected.»"
[[ -r "$1" ]] || die "«Datei $1 ist nicht lesbar.§File $1 is not readable.»"

echo "«Zeilen in§Lines in» $1: $(wc -l < "$1")"
""",
   "`die` schreibt die Meldung mit `>&2` auf den Fehlerkanal und beendet das Skript mit Code 1. Die Kurzform "
   "`bedingung || die ...` ruft sie nur auf, wenn die Prüfung fehlschlägt; `-r` prüft, ob die Datei lesbar ist.",
   "`die` writes the message to the error stream with `>&2` and exits with code 1. The short form "
   "`condition || die ...` only calls it when the check fails; `-r` tests whether the file is readable.")

_s("sort_by_ext",
   ["Schreib ein Skript, das Dateien nach Endung in Ordner sortiert.",
    "downloads ordner aufräumen skript",
    "dateien nach typ sortieren bash"],
   ["Write a script that sorts files into folders by extension.",
    "clean up the downloads folder script",
    "sort files by type bash"],
   r"""
#!/bin/bash
shopt -s nullglob
self="$(basename "$0")"

for file in *.*; do
    [[ -f "$file" && "$file" != "$self" ]] || continue
    ext="${file##*.}"
    ext="${ext,,}"
    mkdir -p "$ext"
    mv -n -- "$file" "$ext/"
done
""",
   "`${file##*.}` holt die Endung, `${ext,,}` schreibt sie klein, sodass `JPG` und `jpg` im selben Ordner landen. "
   "Das Skript überspringt sich selbst und überschreibt dank `mv -n` keine vorhandenen Dateien.",
   "`${file##*.}` extracts the extension and `${ext,,}` lowercases it, so `JPG` and `jpg` end up in the same folder. "
   "The script skips itself and, thanks to `mv -n`, never overwrites existing files.")

_s("seconds_timer",
   ["Wie messe ich in einem Skript, wie lange ein Abschnitt dauert?",
    "laufzeit im skript messen",
    "SECONDS variable bash"],
   ["How do I measure how long part of a script takes?",
    "measure runtime inside a script",
    "SECONDS variable in bash"],
   r"""
#!/bin/bash
SECONDS=0

sleep 2    # «hier steht dein Abschnitt, z. B. tar -czf archiv.tar.gz daten/§your work goes here, e.g. tar -czf archive.tar.gz data/»

echo "«Dauer:§Duration:» $SECONDS «Sekunden§seconds»"
""",
   "Bash zählt in `SECONDS` automatisch die Sekunden seit dem Start des Skripts oder seit dem letzten Setzen auf 0. "
   "Ersetze `sleep 2` durch deinen Abschnitt, so misst du ohne externe Werkzeuge, wie lange er dauert.",
   "Bash automatically counts the seconds since the script started, or since it was last set to 0, in `SECONDS`. "
   "Replace `sleep 2` with your own code to measure how long it takes without any external tools.")

_s("fibonacci",
   ["Wie berechne ich die Fibonacci-Folge in Bash?",
    "fibonacci bash skript",
    "erste n fibonacci zahlen ausgeben"],
   ["How do I calculate the Fibonacci sequence in bash?",
    "fibonacci bash script",
    "print the first n fibonacci numbers"],
   r"""
#!/bin/bash
n="${1:-10}"
a=0
b=1

for ((i = 0; i < n; i++)); do
    printf '%d ' "$a"
    next=$((a + b))
    a=$b
    b=$next
done
echo
""",
   "Die Schleife gibt `n` Zahlen aus (Standard 10) und berechnet jeweils die nächste als Summe der beiden vorherigen. "
   "`printf '%d '` hängt keinen Zeilenumbruch an, damit alle Zahlen in einer Zeile stehen.",
   "The loop prints `n` numbers (default 10), computing each next one as the sum of the previous two. "
   "`printf '%d '` doesn't add a newline, so all numbers end up on one line.")


# ============================================================================ API
def all_tasks() -> List[Task]:
    """Alle Aufgaben (Kopie der Liste, für Tests und Statistiken)."""
    return list(_TASKS)


_PREFIX = {"de": ["Kurze Frage: ", "Hey, ", "Linux-Frage: ", "Bash: ", "Moin, "],
           "en": ["Quick question: ", "Hey, ", "Linux question: ", "Bash: ", "Hi, "]}


def _lower_first(q: str) -> str:
    """Schreibt nur ein großgeschriebenes erstes Wort klein ("Wie" -> "wie"); Abkürzungen wie
    SECONDS oder EUID sowie Befehle, Optionen und Variablen bleiben unverändert."""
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


def shell_conversations(n: int, seed: int = 0, de_share: float = 0.55) -> List[Dict]:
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
