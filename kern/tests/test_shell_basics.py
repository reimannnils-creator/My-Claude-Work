"""Tests für die kuratierten Shell- und Bash-Aufgaben (kern.shell_basics).

Prüft Umfang (Aufgaben, Skripte, Frage-Varianten), eindeutige Fragen, Code-Blöcke in jeder
Antwort, die Bash-Syntax JEDES ```bash-Blocks mit "bash -n", die ls-la-Aufgabe und das
Gesprächsformat von shell_conversations().

Ausführen:  cd kern && python3 tests/test_shell_basics.py
"""
import os
import re
import shutil
import subprocess
import sys
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from kern.shell_basics import SOURCE, all_tasks, shell_conversations

_BLOCK = re.compile(r"```(\w*)\n(.*?)\n```", re.S)


def _answers():
    """Alle Antworttexte: (Aufgaben-ID, Sprache, Teil, Text), Nachfragen eingeschlossen."""
    for t in all_tasks():
        for lang in ("de", "en"):
            yield t.id, lang, "antwort", t.answer(lang)
            for i, f in enumerate(t.follow):
                yield t.id, lang, f"nachfrage{i}", f.answer(lang)


def _norm(q):
    """Vergleichsform einer Frage: klein, Satzzeichen am Rand weg, Leerraum vereinheitlicht."""
    return re.sub(r"\s+", " ", q.lower()).strip(" ?!.:,–-")


def test_counts():
    tasks = all_tasks()
    scripts = [t for t in tasks if t.kind == "skript"]
    assert len(tasks) >= 160, len(tasks)
    assert len(scripts) >= 40, len(scripts)
    assert {t.kind for t in tasks} == {"befehl", "skript"}
    for t in tasks:
        assert 3 <= len(t.q_de) <= 5, (t.id, len(t.q_de))
        assert 3 <= len(t.q_en) <= 5, (t.id, len(t.q_en))
        assert all(q.strip() == q and q for q in t.q_de + t.q_en), t.id
    ids = Counter(t.id for t in tasks)
    assert max(ids.values()) == 1, [i for i, n in ids.items() if n > 1]
    print(f"  {len(tasks)} Aufgaben, davon {len(scripts)} Skripte, "
          f"{sum(1 for t in tasks if t.follow)} mit Nachfrage")


def test_unique_questions():
    seen = {}
    dups = []
    for t in all_tasks():
        for q in t.q_de + t.q_en:
            k = _norm(q)
            if k in seen:
                dups.append((q, seen[k], t.id))
            seen[k] = t.id
    assert not dups, dups[:10]


def test_every_answer_has_code_block():
    for tid, lang, part, a in _answers():
        blocks = _BLOCK.findall(a)
        assert blocks, (tid, lang, part)
        assert a.startswith("```bash\n"), (tid, lang, part)
        assert all(tag == "bash" for tag, _ in blocks), (tid, lang, part)
        assert all(code.strip() for _, code in blocks), (tid, lang, part)
        assert a.count("```") % 2 == 0, (tid, lang, part)
        expl = _BLOCK.sub("", a).strip()
        assert 20 <= len(expl) <= 600, (tid, lang, part, len(expl))
        assert not any(c in a for c in "«»§"), (tid, lang, part)   # Sprachmarker vollständig ersetzt


def test_scripts_have_shebang():
    for t in all_tasks():
        if t.kind != "skript":
            continue
        for lang in ("de", "en"):
            code = _BLOCK.findall(t.answer(lang))[0][1]
            assert code.startswith("#!/bin/bash\n"), (t.id, lang)


def test_languages_differ():
    """Deutsche und englische Antworten unterscheiden sich (Erklärung ist übersetzt)."""
    for t in all_tasks():
        assert t.answer("de") != t.answer("en"), t.id
        de = _BLOCK.sub("", t.answer("de"))
        en = _BLOCK.sub("", t.answer("en"))
        assert de != en, t.id


def test_bash_syntax():
    bash = shutil.which("bash")
    assert bash, "bash nicht gefunden"
    n = 0
    errors = []
    for tid, lang, part, a in _answers():
        for tag, code in _BLOCK.findall(a):
            if tag != "bash":
                continue
            n += 1
            p = subprocess.run([bash, "-n"], input=code, text=True, capture_output=True, timeout=30)
            if p.returncode != 0:
                errors.append((tid, lang, part, p.stderr.strip()))
    assert not errors, errors[:5]
    print(f"  {n} bash-Blöcke mit bash -n geprüft")


def test_ls_la_task():
    want = "Wie liste ich alle Dateien in einem Ordner auf (auch versteckte)?"
    hits = [t for t in all_tasks() if want in t.q_de]
    assert len(hits) == 1, len(hits)
    t = hits[0]
    code = _BLOCK.findall(t.answer("de"))[0][1]
    assert code.strip() in ("ls -la", "ls -A", "ls -lA", "ls -al"), code
    assert "ls -la" in t.answer("en")
    # die beobachtete Problemfrage landet bei derselben Aufgabe
    assert "Wie liste ich alle Dateien in einem Ordner mit Bash auf?" in t.q_de


# Nennt eine Frage eine Aktion, führt der erste Befehl der Antwort genau diese aus. Je Regel: (Muster in der Frage,
# Anfang des ersten Befehls); für jede Frage gilt die erste passende Regel.
_ACTIONS = (
    (r"starte ich den rechner|server neu ?starten|linux neu starten|reboot|restart the computer", r"sudo reboot$"),
    (r"in 10 minuten|in 10 minutes|verzögerung|später automatisch ausschalten|schedule a shutdown|delayed shutdown",
     r"sudo shutdown -h \+\d"),
    (r"herunterfahren|fahre ich .*herunter|ausschalten|shut ?down|power off", r"sudo shutdown -h now$"),
    (r"staging|vormerkung|unstage|git add rückgängig|undo git add", r"git restore --staged "),
    (r"änderungen an einer datei|changes to a file", r"git restore (?!--staged)"),
    (r"letzten commit (rückgängig|zurück)|falschen commit|undo the last commit", r"git reset --soft "),
    (r"nachricht des letzten commits|commit nachricht|message of the last commit|fix a commit message",
     r"git commit --amend -m "),
    (r"vergessene datei|forgotten file|nachträglich in den letzten|to the previous commit|missing file", r"git add "),
    (r"nicht mehr benötigte|no longer needed|autoremove|verwaiste|unused dependencies", r"sudo apt autoremove$"),
    (r"deinstalliere|uninstall|programm entfernen|remove a program|apt remove", r"sudo apt remove "),
    (r"ohne das original|without deleting the original", r"gzip -k "),
    (r"(?<!tar)\.gz(-datei| datei entpacken)|(extract|decompress) a \.gz|gunzip (befehl|usage)", r"gunzip "),
)
# Befehle, die man leicht verwechselt und die Verschiedenes tun: nie beide unkommentiert in einem Block, denn wer
# den Block einfügt, führt beide aus.
_EITHER_OR = (
    (r"sudo reboot", r"sudo shutdown"),
    (r"git restore (?!--staged)", r"git restore --staged"),
    (r"git reset", r"git revert"),
    (r"git commit --amend -m", r"git commit --amend --no-edit"),
    (r"sudo apt remove", r"sudo apt purge"),
    (r"gzip ", r"gunzip "),
)


def _commands(answer):
    """Unkommentierte Befehlszeilen des ersten ```bash-Blocks."""
    code = _BLOCK.findall(answer)[0][1]
    return [ln.strip() for ln in code.split("\n") if ln.strip() and not ln.strip().startswith("#")]


def test_first_command_matches_question():
    hits = Counter()
    wrong = []
    for t in all_tasks():
        for lang in ("de", "en"):
            for q in t.questions(lang):
                for pattern, command in _ACTIONS:
                    if re.search(pattern, q.lower()):
                        hits[pattern] += 1
                        first = _commands(t.answer(lang))[0]
                        if not re.match(command, first):
                            wrong.append((t.id, q, first))
                        break
    assert not wrong, wrong[:10]
    assert all(hits[p] for p, _ in _ACTIONS), [p for p, _ in _ACTIONS if not hits[p]]   # keine Regel läuft leer
    print(f"  {sum(hits.values())} Fragen mit erkannter Aktion, erster Befehl passt")


def test_no_alternatives_that_both_run():
    bad = []
    for tid, lang, part, a in _answers():
        lines = _commands(a)
        for x, y in _EITHER_OR:
            if any(re.match(x, ln) for ln in lines) and any(re.match(y, ln) for ln in lines):
                bad.append((tid, lang, part, x, y))
    assert not bad, bad[:10]


# ============================================================================ Nur das Gefragte läuft
# Wer einen Block übernimmt, führt ihn meist ganz aus. Ein unkommentierter Befehl, der etwas ändert oder löscht, ist
# deshalb nur erlaubt, wenn jede Frage-Variante danach fragt (sonst lernt das Modell: "Wie finde ich leere Ordner?" ->
# "... -delete"). Dafür werden alle Blöcke in einfache Befehle zerlegt: Kommentare, Heredoc-Text und Zeichenketten
# zählen nicht, Befehle in $( ), <( ), find -exec, xargs, trap, bash -c und ssh '...' zählen mit.
# Befehlsfolgen aus test_shell_advanced.py nutzen dieselben Funktionen.

_SEPARATORS = ("&>>", "<<<", "<<-", "&&", "||", ";;", "|&", "&>", ">>", ">&", "<&", "<<", ">|",
               "\n", ";", "|", "&", "(", ")", "<", ">")
_REDIRECTS = {"&>>", "<<<", "<<-", "&>", ">>", ">&", "<&", "<<", ">|", "<", ">"}
_NO_FILE = {"/dev/null", "/dev/stderr", "/dev/stdout", "/dev/tty", "-", "$()"}
_KEYWORDS = {"if", "then", "elif", "else", "fi", "do", "done", "while", "until", "!", "time", "{", "}", ")"}


def _closing(code, i, left, right):
    """Index der Klammer, die die an Position i geöffnete schließt (Zeichenketten werden übersprungen)."""
    depth = 0
    while i < len(code):
        c = code[i]
        if c == "\\":
            i += 1
        elif c == "'":
            i = code.index("'", i + 1)
        elif c == '"':
            i += 1
            while code[i] != '"':
                i += 2 if code[i] == "\\" else 1
        elif c == left:
            depth += 1
        elif c == right:
            depth -= 1
            if depth == 0:
                return i
        i += 1
    raise ValueError(f"Klammer nicht geschlossen: {code[:80]!r}")


def _tokens(code):
    """(Token, verschachtelte Befehlstexte) eines Blocks; Token sind ("w", Wort) oder ("op", Operator)."""
    tokens, nested, heredocs = [], [], []
    word = None
    i, n = 0, len(code)

    def substitution(start, opening):
        end = _closing(code, start + len(opening) - 1, "(", ")")
        nested.append(code[start + len(opening):end])
        return end + 1

    def command_start():
        return word is None and (not tokens or tokens[-1][0] == "op" or tokens[-1][1] in _KEYWORDS)

    while i < n:
        c = code[i]
        if c == "\\":
            if code[i + 1:i + 2] != "\n":
                word = (word or "") + code[i + 1:i + 2]
            i += 2
        elif c == "'":
            end = code.index("'", i + 1)
            word = (word or "") + code[i + 1:end]
            i = end + 1
        elif c == '"':
            i += 1
            text = ""
            while code[i] != '"':
                if code[i] == "\\":
                    text, i = text + code[i + 1], i + 2
                elif code.startswith("$((", i):
                    end = _closing(code, i + 1, "(", ")")
                    text, i = text + code[i:end + 1], end + 1
                elif code.startswith("$(", i):
                    text, i = text + "$()", substitution(i, "$(")
                else:
                    text, i = text + code[i], i + 1
            word = (word or "") + text
            i += 1
        elif code.startswith("$((", i) or code.startswith("${", i):
            left, right = ("(", ")") if code[i + 1] == "(" else ("{", "}")
            end = _closing(code, i + 1, left, right)
            word = (word or "") + code[i:end + 1]
            i = end + 1
        elif code.startswith("$(", i) or code.startswith("<(", i) or code.startswith(">(", i):
            word = (word or "") + "$()"
            i = substitution(i, code[i:i + 2])
        elif c == "`":
            end = code.index("`", i + 1)
            nested.append(code[i + 1:end])
            word = (word or "") + "$()"
            i = end + 1
        elif code.startswith("((", i) and (command_start() or tokens[-1:] == [("w", "for")]):
            tokens.append(("w", "(( ))"))
            i = _closing(code, i, "(", ")") + 1
        elif code.startswith("[[", i) and command_start():
            end = re.compile(r"\]\](?=\s|;|&|\||\)|$)").search(code, i).end()
            for m in re.finditer(r"\$\((?!\()", code[i:end]):
                substitution(i + m.start(), "$(")
            tokens.append(("w", "[[ ]]"))
            i = end
        elif c == "#" and word is None:
            end = code.find("\n", i)
            i = n if end < 0 else end
        elif c in " \t":
            if word is not None:
                tokens.append(("w", word))
                word = None
            i += 1
        else:
            op = next((o for o in _SEPARATORS if code.startswith(o, i)), None)
            if op is None:
                word = (word or "") + c
                i += 1
                continue
            if word is not None and not (op[0] in "<>" and word.isdigit()):   # 2> gehört zur Umleitung
                tokens.append(("w", word))
            word = None
            tokens.append(("op", op))
            i += len(op)
            if op in ("<<", "<<-"):
                m = re.compile(r"[ \t]*(['\"]?)([A-Za-z_]\w*)\1").match(code, i)
                heredocs.append(m.group(2))
                i = m.end()
            elif op == "\n" and heredocs:
                for tag in heredocs:
                    m = re.compile(rf"^\t*{tag}[ \t]*$", re.M).search(code, i)
                    i = m.end() + 1 if m else n
                heredocs = []
    if word is not None:
        tokens.append(("w", word))
    return tokens, nested


def _segments(code):
    """Alle einfachen Befehle eines Blocks als (Wörter, [(Umleitung, Ziel), ...])."""
    tokens, nested = _tokens(code)
    segments, words, redirects, pending = [], [], [], None
    for kind, tok in tokens + [("op", "\n")]:
        if kind == "w":
            if pending:
                redirects.append((pending, tok))
                pending = None
            else:
                words.append(tok)
        elif tok in _REDIRECTS:
            pending = None if tok in ("<<", "<<-") else tok
        else:
            if words and words != [")"] or redirects:
                segments.append((words, redirects))
            # "( ... ) > datei" schreibt das Ergebnis einer Gruppe, das ist kein bloßes Leeren der Datei
            words, redirects, pending = ([")"] if tok == ")" else []), [], None
    for inner in nested:
        segments += _segments(inner)
    return segments


# Hüllen vor dem eigentlichen Befehl und ihre Optionen, die einen Wert haben
_WRAPPERS = {"sudo": ("-u", "-g", "-C", "-h", "-p"), "env": ("-u",), "nohup": (), "exec": (), "setsid": (),
             "nice": ("-n",), "ionice": ("-n", "-c"), "stdbuf": (), "timeout": ("-k", "-s")}


def _without_options(args, valued):
    """Führende Optionen samt ihren Werten überspringen; Ergebnis ist der Rest ab dem ersten Argument."""
    rest = list(args)
    while rest and rest[0].startswith("-"):
        if rest.pop(0) in valued and rest:
            rest.pop(0)
    return rest


def _unwrap(words):
    """Schlüsselwörter, Zuweisungen und Hüllen wie sudo, nohup oder env vor dem eigentlichen Befehl entfernen."""
    w = list(words)
    while w:
        if w[0] in _KEYWORDS or re.match(r"[A-Za-z_]\w*(\[[^]]*\])?\+?=", w[0]):
            w.pop(0)
        elif w[0] in _WRAPPERS:
            rest = _without_options(w[1:], _WRAPPERS[w[0]])
            w = rest[1:] if w[0] == "timeout" else rest
        elif w[0] == "command" and w[1:2] and not w[1].startswith("-"):
            w.pop(0)
        else:
            break
    return w


def _git_changes(args):
    while args and args[0].startswith("-"):
        args = args[2:] if args[0] in ("-C", "-c") else args[1:]
    if not args:
        return []
    sub, opts = args[0], [a for a in args[1:] if a.startswith("-")]
    names = [a for a in args[1:] if not a.startswith("-")]
    if sub in ("status", "log", "diff", "show", "blame", "shortlog", "ls-files", "ls-remote", "rev-parse", "rev-list",
               "for-each-ref", "cat-file", "describe", "grep", "reflog", "help"):
        return []
    if sub == "branch":
        if set(opts) & {"-d", "-D", "--delete"}:
            return ["git branch -d"]
        if set(opts) & {"-m", "-M", "--move"}:
            return ["git branch -m"]
        return ["git branch NAME"] if names and not set(opts) & {"-a", "-r", "--list", "--contains", "--merged"} else []
    if sub == "remote":
        if not names or names[0] in ("show", "get-url"):
            return []
        return ["git remote remove" if names[0] in ("remove", "rm") else f"git remote {names[0]}"]
    if sub == "stash":
        if names[:1] in (["list"], ["show"]):
            return []
        return ["git stash drop" if names[:1] in (["drop"], ["clear"]) else "git stash"]
    if sub == "tag":
        return ["git tag -d"] if "-d" in opts else (["git tag"] if names and "-l" not in opts else [])
    if sub == "config":
        return ["git config"] if len(names) >= 2 and not set(opts) & {"--get", "--list", "-l"} else []
    if sub == "clean":
        return [] if "-n" in opts else ["git clean"]
    if sub == "rm":
        return ["git rm --cached" if "--cached" in opts else "git rm"]
    if sub == "restore":
        return ["git restore --staged" if "--staged" in opts else "git restore"]
    if sub in ("switch", "checkout"):
        new = "-c" if sub == "switch" else "-b"
        return [f"git {sub} {new}" if new in opts else f"git {sub}"]
    if sub == "push":
        return ["git push --delete" if "--delete" in opts else "git push"]
    return [f"git {sub}"]


def _command_changes(words, redirects):
    """Änderungen eines einfachen Befehls als [(Name, betroffene Ziele), ...]."""
    w = _unwrap(words)
    cmd, args = (w[0], w[1:]) if w else ("", [])
    files = [a for a in args if not a.startswith("-")]
    short = "".join(a[1:] for a in args if re.fullmatch(r"-[A-Za-z0-9]+", a))
    out = []
    for op, target in redirects:
        if op in (">", ">>", "&>", "&>>", ">|") or (op == ">&" and not re.fullmatch(r"\d|-", target)):
            if target not in _NO_FILE:
                append = op in (">>", "&>>")
                out.append(("> leeren" if not append and words in ([], [":"], ["true"]) else ">>" if append else ">",
                            [target]))

    def add(name, targets=files):
        out.append((name, list(targets)))

    def inner(rest):
        out.extend(_command_changes(rest, []))

    def script(text):
        for sub_words, sub_redirects in _segments(text):
            out.extend(_command_changes(sub_words, sub_redirects))

    if cmd in ("rm", "rmdir", "unlink", "shred", "truncate", "userdel", "deluser", "groupdel", "unalias", "unset",
               "mkdir", "touch", "ln", "cp", "mv", "install", "split", "csplit", "dos2unix", "patch", "chmod", "chown",
               "chgrp", "setfacl", "scp", "updatedb", "useradd", "adduser", "usermod", "passwd", "chpasswd",
               "groupadd", "addgroup", "gpasswd", "chsh", "reboot", "poweroff", "halt", "shutdown"):
        add(cmd)
    elif cmd in ("dd",) and any(a.startswith("of=") for a in args):
        add("dd", [a[3:] for a in args if a.startswith("of=")])
    elif cmd == "umask" and files:
        add("umask", [])
    elif cmd in ("export", "alias") and any("=" in a for a in args):
        add(cmd, [])
    elif cmd == "history" and "-c" in args:
        add("history -c", [])
    elif cmd in ("sed", "perl") and any(a.startswith("--in-place") or re.fullmatch(r"-[a-hj-z]*i.*", a) for a in args):
        add(f"{cmd} -i", files[-1:])
    elif cmd == "tee":
        for f in files:
            if f not in _NO_FILE:
                add("tee", [f])
    elif cmd == "sort" and "-o" in args:
        add("sort -o", [args[args.index("-o") + 1]])
    elif cmd == "find":
        if "-delete" in args:
            add("find -delete", args[:1])
        for k, a in enumerate(args):
            if a in ("-exec", "-execdir", "-ok"):
                end = next((j for j in range(k + 1, len(args)) if args[j] in (";", "+")), len(args))
                inner(args[k + 1:end])
    elif cmd == "xargs":
        inner(_without_options(args, ("-I", "-n", "-P", "-L", "-d", "-a", "-E", "-s")))
    elif cmd == "watch":
        script(" ".join(_without_options(args, ("-n",))))
    elif cmd in ("bash", "sh") and "-c" in args:
        script(args[args.index("-c") + 1])
    elif cmd == "eval" or (cmd == "trap" and args):
        script(args[0] if cmd == "trap" else " ".join(args))
    elif cmd == "ssh":
        script(" ".join(_without_options(args, ("-i", "-p", "-o", "-J", "-L", "-R", "-D", "-l", "-F", "-b"))[1:]))
    elif cmd == "git":
        for name in _git_changes(args):
            add(name)
    elif cmd == "systemctl":
        verbs = [a for a in args if not a.startswith("-")]
        if verbs and verbs[0] not in ("status", "show", "cat", "help", "is-active", "is-enabled", "is-failed",
                                      "list-units", "list-timers", "list-unit-files", "list-dependencies"):
            add(f"systemctl {verbs[0]}", verbs[1:])
    elif cmd == "service" and len(files) > 1 and files[1] in ("start", "stop", "restart", "reload"):
        add(f"systemctl {files[1]}", files[:1])
    elif cmd in ("apt", "apt-get", "snap", "pip", "pip3", "npm"):
        verb = files[0] if files else ""
        verb = {"full-upgrade": "upgrade", "dist-upgrade": "upgrade", "reinstall": "install", "autoclean": "clean",
                "uninstall": "remove"}.get(verb, verb)
        if verb in ("install", "update", "upgrade", "remove", "purge", "autoremove", "clean"):
            add(f"apt {verb}" if cmd in ("apt", "apt-get") else f"{cmd} {verb}", files[1:])
    elif cmd == "journalctl":
        if any(a.startswith("--vacuum") for a in args):
            add("journalctl --vacuum", [])
        if "--rotate" in args:
            add("journalctl --rotate", [])
    elif cmd == "crontab" and "-l" not in args:
        add("crontab -e" if "-e" in args else "crontab -r" if "-r" in args else "crontab")
    elif cmd == "logrotate" and not set(args) & {"-d", "--debug"}:
        add("logrotate")
    elif cmd in ("kill", "pkill", "killall") and not set(args) & {"-0", "-l", "-L"}:
        add(cmd)
    elif cmd == "fuser" and "k" in short:
        add("kill")
    elif cmd == "visudo" and "-c" not in args:
        add("visudo")
    elif cmd == "ssh-keygen" and not set(args) & {"-l", "-F", "-y"}:
        add("ssh-keygen -R" if "-R" in args else "ssh-keygen", [])
    elif cmd == "ssh-add" and not set(args) & {"-l", "-L"}:
        add("ssh-add -d" if set(args) & {"-d", "-D"} else "ssh-add", [])
    elif cmd == "ssh-copy-id" and "-n" not in args:
        add("ssh-copy-id")
    elif cmd == "rsync" and not ("n" in short or "--dry-run" in args):
        add("rsync --delete" if any(a.startswith("--delete") for a in args) else "rsync")
    elif cmd == "curl":
        flags = [a for a in args if re.fullmatch(r"-[A-Za-z]+", a)]
        if "--remote-name" in args or any("O" in f for f in flags):
            add("curl -o", [])
        elif "--output" in args or any("o" in f for f in flags):
            k = next(k for k, a in enumerate(args) if a == "--output" or (a in flags and "o" in a))
            if args[k + 1] not in _NO_FILE:
                add("curl -o", [args[k + 1]])
        method = args[args.index("-X") + 1] if "-X" in args else ""
        if method in ("POST", "PUT", "PATCH", "DELETE") or any(
                a.startswith(("--data", "--json", "--form")) or a in ("-d", "-F", "-T", "--upload-file") for a in args):
            add("curl POST", [])
    elif cmd == "wget" and "--spider" not in args and not re.search(r"(^| )-[a-zA-Z]*O ?-( |$)", " ".join(args)):
        add("wget")
    elif cmd == "tar" and args:
        mode = short if args[0].startswith("-") else args[0] + short          # "tar -czf" und "tar czf"
        if "c" in mode or "--create" in args:
            if not ("f" in mode and "-" in args):          # -f - schreibt auf die Standardausgabe
                add("tar -c", [])
        elif "x" in mode or "--extract" in args:
            add("tar -x", [])
    elif cmd == "unzip" and not set("lZpt") & set(short):
        add("unzip")
    elif cmd == "zip":
        add("zip")
    elif cmd in ("gzip", "bzip2", "xz", "gunzip", "bunzip2", "unxz") and not set("clt") & set(short) \
            and not set(args) & {"--stdout", "--list", "--test"}:
        add("gunzip" if cmd.startswith(("gun", "bun", "unx")) or "d" in short else "gzip")
    return out


def changes(code):
    """Alle unkommentierten Änderungen eines bash/sh-Blocks als Namen wie "rm", "find -delete" oder "git push".

    Löschen oder Beenden von selbst angelegtem Temporärem (mktemp) und eigener Hintergrundjobs zählt nicht."""
    temps = set(re.findall(r"\b([A-Za-z_]\w*)=\"?\$\(mktemp", code))
    jobs = set(re.findall(r"\b([A-Za-z_]\w*)=\"?\$!", code))

    def own(target, names):
        m = re.match(r"\$\{?([A-Za-z_]\w*)", target)
        return bool(m) and m.group(1) in names

    out = []
    # Shell-Einstellungen enden mit dem Skript und sind dort deshalb keine Änderung beim Nutzer
    local = {"export", "alias", "unalias", "unset", "umask"} if code.startswith("#!") else set()
    for words, redirects in _segments(code):
        for name, targets in _command_changes(words, redirects):
            if name in local:
                continue
            if targets and all(own(t, temps) for t in targets):
                continue
            if name in ("kill", "pkill") and targets and all(t == "$!" or own(t, jobs) for t in targets):
                continue
            out.append(name)
    return out


# Wonach eine Frage fragen muss, damit die jeweilige Änderung dazugehört (klein geschrieben, ohne "ohne ... zu X").
_DEL = (r"lösch|entfern|delet|remov|erase|purge|deinstall|uninstall|aufräum|\bclean|\bwipe|\bunset|\bdrop\b|\bprune"
        r"|\bleere ich\b|\bleeren\b(?! (?:datei|ordner|verzeichnis|zeile|string|array))|\bempty (?:a|an|the|my|it)\b"
        r"|\bclear\b|truncat|zu groß|too big|free (?:up )?(?:disk )?space|platz schaffen|freigeben|aufbewahr|retention")
_CREATE = (r"erstell|anleg|anzulegen|\blege\b[^?]*\ban\b|erzeug|generier|\bneue[nrs]?\b|creat|\bmak(?:e|ing)\b"
           r"|generat|\bnew\b|\bset ?up\b|\badd\b|hinzu|versionier|initiali|\binit\b|start version|richte\b[^?]*\bein\b"
           r"|einricht|gerüst|scaffold|vorlage|template")
_WRITE = (r"speicher|\bsave|schreib|\bwrite|umleit|\bleite\b[^?]*\bum\b|redirect|anhäng|häng\w*[^?]*\ban\b|aneinander"
          r"|append|zusammen|combine|concatenat|\bmerge|>|und in (?:eine )?(?:log)?datei|and file\b"
          r"|\bto (?:a|the) (?:log ?)?file\b|protokoll|dauerhaft|permanent|trag\w*[^?]*\bein\b|where do i put|\blog all\b|\bstick\b|surviv")
_EDIT = (r"ersetz|replac|\bänder(?:e|n)?\b|\bchange\b|\bedit|bearbeit|\bmodify\b|\bfix|behebe|reparier|entfern|remov"
         r"|lösch|delet|einfüg|insert|umwandel|convert|tausch|\bswap\b")
_EXTRACT = (r"entpack|auspack|extract|unzip|unpack|decompress|öffnen|\bopen\b|wiederherstell|restore"
            r"|\bhol\w*\b[^?]*\bzurück|stell\w*[^?]*\bwieder her")
_ARCHIVE = (r"\bpacke?n?\b|komprimier|compress|zippen|\bgzips?\b|\bzip (?:a|the|up)\b|backup|back up|\bsicher(?:e|n|t)?\b"
            r"|(?:erstell|create|make|anleg)\w*[^?]*(?:archiv|zip|tar)|(?:archiv|zip|tar)[^?]*(?:erstell|anleg)|--exclude")
_COPY = r"kopier|\bkopie\b|\bcopy|duplicat|duplizier|backup|back up|\bsicher(?:e|n|t)?\b"
_MOVE = (r"verschieb|\bmove|benenn|rename|umbenenn|namen\b[^?]*änder|änder\w*[^?]*namen|change[^?]*name|sortier|\bsort"
         r"|aufräum|clean up|ersetz|replac|entfern|remov|kleinbuchstaben|lowercase|lower case|dateinamen[^?]*klein"
         r"|endung[^?]*änder|change[^?]*extension|\bname files\b")
_PERM = (r"rechte|permission|ausführbar|executable|lesbar|readable|schütz|protect|write permission|schreibrecht"
         r"|besitzer|owner|owned by|gehört root|chmod|chown|umask|\b[0-7]{3}\b|write access|read access")
_PUSH = r"\bpush|hochlad|\blad\w*\b[^?]*\bhoch\b|upload|schick|\bsend"
_PULL = r"\bpull|fetch|\bhol\w*\b|get the latest|update|aktualisier"
_FETCH = (r"herunterlad|\blad\w*\b[^?]*\bherunter|download|aus dem (?:internet|netz)[^?]*\blad|dateien[^?]*\bladen\b"
          r"|speicher|\bsave")
_REMOTE = (r"kopier|\bcopy|schick|\bsend|sync|backup|back up|download|herunterlad|upload|hochlad|deploy|sicher"
           r"|transfer|übertrag|\bhol\w*\b[^?]*\b(?:vom|von)\b")
_POWER = r"reboot|neu ?start|\bstarte\b[^?]*\bneu\b|\brestart|herunterfahr|fahr\w*[^?]*herunter|shut ?down|power off|ausschalt"
_INTENT = {
    **dict.fromkeys(["rm", "rmdir", "unlink", "shred", "truncate", "find -delete", "> leeren", "userdel", "deluser",
                     "groupdel", "unalias", "unset", "git branch -d", "git remote remove", "git tag -d",
                     "git stash drop", "git clean", "git rm", "git push --delete", "apt remove", "apt purge",
                     "apt autoremove", "apt clean", "journalctl --vacuum", "crontab -r",
                     "history -c", "ssh-add -d", "ssh-keygen -R"], _DEL),
    "rsync --delete": _DEL + r"|spiegel|mirror",
    **dict.fromkeys(["mkdir", "touch", "install", "git branch NAME", "git tag"], _CREATE),
    "ln": _CREATE + r"|verknüpf|symlink|\blink",
    **dict.fromkeys([">", ">>", "tee", "sort -o", "dd"], _WRITE),
    ">": _WRITE + "|" + _CREATE,
    **dict.fromkeys(["sed -i", "perl -i", "dos2unix", "patch"], _EDIT),
    **dict.fromkeys(["tar -x", "unzip", "gunzip"], _EXTRACT),
    **dict.fromkeys(["tar -c", "zip", "gzip"], _ARCHIVE),
    **dict.fromkeys(["scp", "rsync"], _REMOTE), "ssh-copy-id": _REMOTE + r"|install\w*[^?]*key|ohne passwort|without (?:a )?password|per schlüssel|with (?:a )?key|key based|statt passwort|instead of (?:a )?password",
    **dict.fromkeys(["reboot", "shutdown", "poweroff", "halt", "systemctl reboot", "systemctl poweroff"], _POWER),
    **dict.fromkeys(["useradd", "adduser", "usermod", "passwd", "chpasswd", "groupadd", "addgroup", "gpasswd", "chsh"],
                    r"benutzer|\buser|gruppe|group|passwor|password|konto|account|shell"),
    **dict.fromkeys(["chmod", "chown", "chgrp", "setfacl", "umask"], _PERM),
    "cp": _COPY, "split": r"teil|split|aufteil|zerleg", "csplit": r"teil|split|aufteil|zerleg", "mv": _MOVE,
    "curl -o": _FETCH, "wget": _FETCH + r"|fortsetz|resume",
    "curl POST": r"\bpost\b|schick|\bsend|\bteste?\b|\btest\b|--data",
    "kill": r"beend|\bkill|stopp|\bstop\b|\bquit\b|terminat|abbrech|erzwing|force",
    "pkill": r"beend|\bkill|stopp|\bstop\b|\bquit\b|terminat", "killall": r"beend|\bkill|terminat",
    "git add": r"\badd|hinzu|vormerk|\bstag(?:e|en|ing)?\b|aufnehm|ergänz|amend|vergessen|forgotten|missing",
    "git commit": r"commit|speicher|\bsave|amend|ergänz|aufnehm|nachricht|message|snapshot",
    "git init": _CREATE + r"|git init",
    "git clone": r"\bclone|klon|" + _FETCH,
    "git push": _PUSH, "git pull": _PULL, "git fetch": _PULL,
    "git merge": r"merg|zusammen",
    "git switch": r"wechs|switch|change\b|go back|zurück",
    "git checkout": r"wechs|switch|change\b|go back|zurück|checkout",
    "git switch -c": _CREATE + r"|wechs|switch|checkout -b", "git checkout -b": _CREATE + r"|checkout -b|switch -c",
    "git restore": r"verwerf|rückgängig|restore|discard|undo|zurück",
    "git restore --staged": r"rückgängig|unstage|staging|vormerkung|undo|restore",
    "git reset": r"rückgängig|zurück|undo|reset", "git revert": r"rückgängig|zurück|undo|revert",
    "git stash": r"stash|beiseite|zwischenspeicher|aside|\bsave\b|speicher",
    "git rm --cached": r"ignor|track|verfolg|entfern|remov",
    "git config": r"\bset\b|einstell|stell\w*[^?]*\bein\b|config|who you are|konfigur",
    "git remote add": r"remote add|verbind|connect|hinzu|\badd\b|eintrag|hinterleg",
    "systemctl restart": r"restart|neu ?start|\bstarte\b[^?]*\bneu\b", "systemctl enable": r"enable|aktivier|systemstart|at boot|boot",
    "systemctl disable": r"disable|deaktivier", "systemctl start": r"start|enable|aktivier|run|ausführ",
    "systemctl stop": r"stop|beend|anhalt", "systemctl reload": r"reload|neu (?:ein)?lad",
    "systemctl daemon-reload": r"dienst|service|unit|timer",
    "apt install": r"install|einricht", "apt update": r"update|upgrade|aktualisier|paketliste",
    "apt upgrade": r"update|upgrade|aktualisier", "updatedb": r"update|aktualisier|refresh|find\w*[^?]*(?:nicht|not)|(?:not|n.t) (?:\w+ )?find",
    "crontab -e": r"cron|automat|jeden tag|jede nacht|every (?:day|night)|daily|schedul|regelmäßig|täglich",
    "crontab": r"cron|automat|jeden tag|jede nacht|every (?:day|night)|daily|schedul|regelmäßig|täglich",
    "journalctl --rotate": r"rotier|rotate", "logrotate": r"rotier|rotat", "visudo": r"sudo",
    "ssh-keygen": _CREATE + r"|schlüssel|\bkey|passwor", "ssh-add": r"agent|passphrase|schlüssel|\bkey",
    "export": (r"\bsetz|\bset\b|export|sichtbar|visible|dauerhaft|permanent|hinzu|\badd\b|festleg|erweiter|extend"
               r"|command not found"),
    "alias": r"alias|abkürzung|shortcut|dauerhaft|permanent",
}
# Frage nur danach, etwas zu sehen: Dann reicht es nicht, dass sie den Befehl nennt ("remote url anzeigen git").
_DISPLAY = re.compile(r"anzeig|\bzeig|angezeig|auflist|\bshow|display|\blist\b|\blisten\b|\bseh(?:e|en|t)?\b|\bsee\b"
                      r"|herausfind|\bfinde\b[^?]*\bheraus|\bview\b|\bcheck\b|prüf")
_NEGATION = re.compile(r"\bohne\b[^,.;?]*?\bzu \w+|\bwithout \w+ing\b[^,.;?]*")


def asks_for(change, question):
    """Fragt die Frage nach dieser Änderung? Entweder nach der Tätigkeit oder nach dem Befehl selbst."""
    q = _NEGATION.sub(" ", question.lower())
    if change in _INTENT and re.search(_INTENT[change], q):
        return True
    if change in (">", ">>", "> leeren", "curl POST", "git branch NAME"):
        return False
    if change.startswith("tar -"):
        name = rf"tar -[a-z]*{change[-1]}"
    elif change == "curl -o":
        name = r"curl -[a-zA-Z]*[oO]\b"
    elif change == "find -delete":
        name = r"(?<![\w-])-delete\b"
    elif change.endswith(" -i"):
        name = rf"\b{change.split()[0]}\b"
    elif change.startswith("crontab"):
        name = r"\bcrontab\b"
    else:
        name = rf"(?<![\w.-]){re.escape(change)}(?![\w-])"
    return bool(re.search(name, q)) and not _DISPLAY.search(q)


def unrequested_changes(tasks, allowed):
    """Alle Änderungen, nach denen eine Frage-Variante nicht fragt.

    allowed: {(Aufgaben-ID, Änderung): Begründung} für nötige Zwischenschritte. Ergebnis: (Funde, benutzte Ausnahmen,
    geprüfte Blöcke, Blöcke mit Änderungen)."""
    bad, used, blocks, changing = [], set(), 0, 0
    for t in tasks:
        for lang in ("de", "en"):
            questions = list(t.questions(lang))
            leads = [q.split("\n\n```", 1)[0] for q in questions]
            # Fehlersuche: was schon das fehlerhafte Skript in der Frage tut, darf auch die Korrektur tun
            given = {c for q in questions for _, code in _BLOCK.findall(q) for c in changes(code)}
            parts = [("antwort", t.answer(lang), [leads])]
            parts += [(f"nachfrage{i}", f.answer(lang), [[f.question(lang)], leads]) for i, f in enumerate(t.follow)]
            for part, text, asked in parts:
                for tag, code in _BLOCK.findall(text):
                    if tag not in ("bash", "sh"):
                        continue
                    blocks += 1
                    found = changes(code)
                    changing += bool(found)
                    for c in found:
                        # eine Nachfrage darf ändern, wenn sie selbst oder jede Variante der Hauptfrage danach fragt
                        missing = [q for q in asked[-1] if not asks_for(c, q)]
                        if not missing or all(asks_for(c, q) for q in asked[0]) or c in given:
                            continue
                        if (t.id, c) in allowed:
                            used.add((t.id, c))
                            continue
                        bad.append((t.id, lang, part, c, missing[0]))
    return bad, used, blocks, changing


def test_change_detection():
    """Die Zerlegung erkennt die vom Prüfer gefundenen Fälle und zählt Kommentare und Text nicht mit."""
    cases = {
        "find . -type d -empty -delete": ["find -delete"],
        "git branch\ngit branch neu\ngit branch -d neu": ["git branch NAME", "git branch -d"],
        "systemctl status nginx\nsudo systemctl restart nginx\nsudo systemctl enable nginx":
            ["systemctl restart", "systemctl enable"],
        "unzip -l a.zip\nunzip a.zip": ["unzip"],
        "git remote -v\ngit remote add origin url": ["git remote add"],
        "# rm -rf x\necho \"rm y; $((1 > 0))\"\nls 2> /dev/null >&2": [],
        "cat > datei << 'EOF'\nrm x\nEOF": [">"],
        "if [[ -e x ]]; then n=$(rm -v x); fi": ["rm"],
        "find . -print0 | xargs -0 -r rm --\nfind . -exec gzip {} +": ["rm", "gzip"],
        "ssh u@h 'sudo systemctl reload nginx'": ["systemctl reload"],
        "t=$(mktemp)\ntrap 'rm -f -- \"$t\"' EXIT\nsleep 1 &\nkill $!": [],
        ": > app.log\nsed -n '1p' f\nsed -i.bak 's/a/b/' f\ntar -tzf a.tgz\nrsync -an --delete a/ b/":
            ["> leeren", "sed -i"],
    }
    for code, want in cases.items():
        assert changes(code) == want, (code, changes(code))
    for change, question in (("find -delete", "Wie finde ich leere Dateien und Ordner?"),
                             ("git branch -d", "Wie zeige ich alle Branches an?"),
                             ("systemctl enable", "systemctl status anzeigen"),
                             ("unzip", "Was ist in einer ZIP-Datei drin?"),
                             ("git remote add", "remote url anzeigen git"),
                             ("tar -x", "Wie sehe ich den Inhalt, ohne das Archiv zu entpacken?"),
                             ("> leeren", "Wie finde ich leere Dateien?")):
        assert not asks_for(change, question), (change, question)
    for change, question in (("find -delete", "leere ordner löschen linux"),
                             ("unzip", "Wie entpacke ich eine ZIP-Datei?"),
                             ("> leeren", "Wie leere ich eine Datei, ohne sie zu löschen?"),
                             ("chmod", "Was bedeutet chmod 755?")):
        assert asks_for(change, question), (change, question)


# Nötige Zwischenschritte: (Aufgabe, Änderung) -> warum sie zum Gefragten gehört
_ALLOWED = {
    ("sort_u", ">"): "das Ergebnis ohne Doppelte geht in eine neue Datei, die Quelle bleibt unverändert",
    ("nohup", ">"): "nohup-Ausgaben gehören in eine Logdatei",
    ("tar_extract_to", "mkdir"): "tar -C braucht einen vorhandenen Zielordner",
    ("git_commit", "git add"): "ein Commit enthält nur Vorgemerktes",
    ("git_merge", "git switch"): "gemerged wird in den aktuellen Branch, deshalb erst zu main wechseln",
    ("gitignore", ">>"): "ignorieren heißt, die Muster in .gitignore zu schreiben",
    ("backup", "mkdir"): "Zielordner für das Archiv",
    ("backup", "chmod"): "cron startet nur ausführbare Skripte",
    ("log_function", "tee"): "die Log-Funktion schreibt ihre Meldungen in die Logdatei",
    ("parallel", ">"): "jeder Hintergrundjob braucht seine eigene Ausgabedatei",
    ("sort_by_ext", "mkdir"): "je Endung ein Zielordner",
}


def test_only_requested_changes():
    bad, used, blocks, changing = unrequested_changes(all_tasks(), _ALLOWED)
    assert not bad, (len(bad), bad)
    assert used == set(_ALLOWED), set(_ALLOWED) - used          # keine Ausnahme läuft leer
    print(f"  {blocks} Blöcke zerlegt, {changing} ändern etwas und jede Frage-Variante fragt danach "
          f"({len(used)} begründete Zwischenschritte)")


def test_conversations():
    convs = shell_conversations(500)
    assert len(convs) == 500
    by_lang = Counter(c["lang"] for c in convs)
    assert by_lang == {"de": 275, "en": 225}, by_lang
    answers = {(t.id, lang): t.answer(lang) for t in all_tasks() for lang in ("de", "en")}
    allowed = set(answers.values())
    allowed |= {f.answer(lang) for t in all_tasks() for f in t.follow for lang in ("de", "en")}
    follow = 0
    for c in convs:
        assert set(c) == {"messages", "source", "lang"}, c.keys()
        assert c["source"] == SOURCE == "shell_basics"
        msgs = c["messages"]
        assert len(msgs) in (2, 4), len(msgs)
        follow += len(msgs) == 4
        for i, m in enumerate(msgs):
            assert set(m) == {"role", "content"}, m.keys()
            assert m["role"] == ("user" if i % 2 == 0 else "assistant"), (i, m["role"])
            assert isinstance(m["content"], str) and m["content"].strip(), m
        for m in msgs[1::2]:
            assert m["content"] in allowed, m["content"][:80]
    assert 20 <= follow <= 85, follow          # etwa 10 % mit Nachfrage
    assert len({c["messages"][0]["content"] for c in convs}) > 250   # viele verschiedene Fragen
    # deterministisch mit festem Seed, anders mit anderem Seed
    assert shell_conversations(50, seed=3) == shell_conversations(50, seed=3)
    assert shell_conversations(50, seed=3) != shell_conversations(50, seed=4)
    assert Counter(c["lang"] for c in shell_conversations(20, de_share=1.0)) == {"de": 20}
    print(f"  500 Gespräche, {follow} mit Nachfrage")


if __name__ == "__main__":
    failed = 0
    for name, fn in list(globals().items()):
        if name.startswith("test_") and callable(fn):
            try:
                fn()
                print("ok", name, flush=True)
            except Exception as e:  # noqa: BLE001
                failed += 1
                import traceback
                traceback.print_exc()
                print("FEHLER", name, e, flush=True)
    print("alle Tests bestanden" if not failed else f"{failed} Test(s) fehlgeschlagen")
    sys.exit(1 if failed else 0)
