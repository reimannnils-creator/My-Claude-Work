"""Tests für die fortgeschrittenen Shell- und Bash-Aufgaben (kern.shell_advanced).

Geprüft wird:
- Umfang und Aufbau (mindestens 160 Aufgaben, 60 vollständige Skripte, 3-5 Fragen je Sprache,
  eindeutige IDs, keine Überschneidung mit kern.shell_basics bei IDs und Fragen),
- Antwortformat (Code-Block mit Sprachangabe, kurze Erklärung, bei Fehlersuche zuerst die Ursache),
- Sicherheit (gefährliche Befehle nur mit Warnung, rm -rf immer mit --),
- unkommentiert läuft nur, wonach gefragt wurde (Zerlegung aus test_shell_basics, begründete Ausnahmen in _ALLOWED),
- Syntax: bash -n für jeden bash/sh-Block, zusätzlich dash -n und sh -n für sh-Blöcke,
- shellcheck ohne Meldungen der Stufe error/warning (begründete Ausnahmen in SC_ALLOW),
- Konfigurationsblöcke (cron-Zeilen, systemd-Units, logrotate, ssh_config, sudoers, JSON),
- AUSFÜHRUNG: Jede Aufgabe, die ohne Netz und root auskommt, läuft in einem Temp-Ordner mit
  Testdaten (beide Sprachen), und ihre Wirkung wird geprüft (Ausgaben, Dateien, Exit-Codes).
  Netzwerk-Aufgaben laufen gegen einen lokalen HTTP-Server, ssh/sudo/systemctl werden durch
  kleine Platzhalter-Programme ersetzt. Bei der Fehlersuche wird auch das fehlerhafte Skript aus
  der Frage ausgeführt und muss den beschriebenen Fehler wirklich zeigen (außer bei gefährlichen).
- Gesprächsformat von shell_advanced_conversations().

Ausführen:  cd kern && python3 tests/test_shell_advanced.py
Optionale Werkzeuge (shellcheck, rsync, column, jq, convert) werden in PATH und in den Ordnern aus
der Umgebungsvariablen KERN_TOOLS (durch ":" getrennt) gesucht; fehlen sie, werden die betroffenen
Prüfungen übersprungen und am Ende aufgelistet.
"""
import atexit
import hashlib
import json
import os
import re
import shutil
import signal
import socket
import stat
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from kern import shell_basics  # noqa: E402
from kern.shell_advanced import CODE_TAGS, SOURCE, _lang, all_tasks, shell_advanced_conversations, task_counts  # noqa: E402
from test_shell_basics import unrequested_changes  # noqa: E402

_BLOCK = re.compile(r"```(\w*)\n(.*?)\n```", re.S)
LANGS = ("de", "en")
TASKS = {t.id: t for t in all_tasks()}
SKIPPED = []        # (Prüfung, Grund) für die Zusammenfassung

# Zusätzliche Werkzeug-Ordner: KERN_TOOLS, sonst der Scratch-Ordner der Entwicklungsumgebung (falls vorhanden)
_TOOL_DIRS = [p for p in os.environ.get("KERN_TOOLS", "").split(":") if p]
if not _TOOL_DIRS:
    _TOOL_DIRS = [p for p in ("/tmp/claude-0/s/766768518341/scratchpad/bin",) if os.path.isdir(p)]
TOOL_PATH = ":".join(_TOOL_DIRS + [os.environ.get("PATH", "/usr/bin:/bin")])


def which(name):
    return shutil.which(name, path=TOOL_PATH)


def _parts(t, lang):
    """(Teil, Text) aller Antworten einer Aufgabe: "a" = Antwort, "f0", "f1" ... = Nachfragen."""
    out = [("a", t.answer(lang))]
    out += [(f"f{i}", f.answer(lang)) for i, f in enumerate(t.follow)]
    return out


def _all_blocks():
    """(Aufgabe, Sprache, Teil, Block-Nr., Tag, Code) für alle Code-Blöcke in Antworten."""
    for t in all_tasks():
        for lang in LANGS:
            for part, text in _parts(t, lang):
                for k, (tag, code) in enumerate(_BLOCK.findall(text)):
                    yield t, lang, part, k, tag, code


def _expl(text):
    """Text nach dem letzten Code-Block."""
    return text[text.rfind("```") + 3:].strip()


def _norm(q):
    return re.sub(r"\s+", " ", q.lower()).strip(" ?!.:,–-")


def _words(q):
    """Wörter und Zeichen wie > oder | als Menge (für den Ähnlichkeitsvergleich)."""
    return {w.strip("?!.,:;()\"'") for w in q.lower().split()} - {""}


# ============================================================================ Umfang und Aufbau
def _full_scripts():
    """Aufgaben mit vollständigem Skript: Shebang in der ersten Zeile und mindestens 6 Codezeilen."""
    out = []
    for t in all_tasks():
        blocks = _BLOCK.findall(t.answer("en"))
        tag, code = blocks[0]
        lines = [x for x in code.splitlines() if x.strip() and not x.strip().startswith("#")]
        if code.startswith(("#!/bin/bash\n", "#!/bin/sh\n")) and len(lines) >= 5:
            out.append(t)
    return out


def test_counts():
    tasks = all_tasks()
    assert len(tasks) >= 160, len(tasks)
    scripts = _full_scripts()
    assert len(scripts) >= 60, len(scripts)
    assert {t.kind for t in tasks} == {"befehl", "skript", "fehlersuche"}
    for t in tasks:
        assert 3 <= len(t.q_de) <= 5, (t.id, len(t.q_de))
        assert 3 <= len(t.q_en) <= 5, (t.id, len(t.q_en))
        assert all(q.strip() == q and q for q in t.q_de + t.q_en), t.id
        assert re.fullmatch(r"[a-z][a-z0-9_]*", t.id), t.id
    ids = Counter(t.id for t in tasks)
    assert max(ids.values()) == 1, [i for i, n in ids.items() if n > 1]
    basics_ids = {t.id for t in shell_basics.all_tasks()}
    assert not (set(ids) & basics_ids), set(ids) & basics_ids
    counts = task_counts()
    print(f"  {len(tasks)} Aufgaben, davon {len(scripts)} vollständige Skripte, "
          f"{sum(1 for t in tasks if t.follow)} mit Nachfrage")
    print("  je Kategorie: " + ", ".join(f"{k} {v}" for k, v in counts.items()))


def test_unique_questions():
    """Keine doppelten Fragen in diesem Modul und keine (auch fast gleichen) Fragen aus shell_basics."""
    seen = {}
    dups = []
    for t in all_tasks():
        for q in t.q_de + t.q_en:
            k = _norm(q)
            if k in seen:
                dups.append((q, seen[k], t.id))
            seen[k] = t.id
    assert not dups, dups[:10]
    basics = [(t.id, q) for t in shell_basics.all_tasks() for q in t.q_de + t.q_en]
    basics_norm = {_norm(q): tid for tid, q in basics}
    basics_words = [(tid, q, _words(q)) for tid, q in basics]
    clash = []
    for t in all_tasks():
        for q in t.q_de + t.q_en:
            if _norm(q) in basics_norm:
                clash.append((t.id, q, basics_norm[_norm(q)]))
                continue
            w = _words(q)
            if len(w) < 4:
                continue
            for tid, bq, bw in basics_words:
                if len(bw) >= 4 and len(w & bw) / len(w | bw) >= 0.75:
                    clash.append((t.id, q, tid, bq))
    assert not clash, clash[:10]


def test_answer_format():
    for t in all_tasks():
        for lang in LANGS:
            for part, a in _parts(t, lang):
                where = (t.id, lang, part)
                blocks = _BLOCK.findall(a)
                assert blocks, where
                assert a.count("```") == 2 * len(blocks), where
                assert all(tag in CODE_TAGS for tag, _ in blocks), where
                assert all(code.strip() for _, code in blocks), where
                assert not any(c in a for c in "«»§"), where
                expl = _expl(a)
                assert 20 <= len(expl) <= 700, (where, len(expl))
                assert expl[-1] in ".)!", (where, expl[-30:])
                head = a[:a.find("```")].strip()
                if t.kind == "fehlersuche" and part == "a":
                    assert head, (where, "Ursache fehlt vor dem Code")
                    assert re.match(r"(Ursache|Cause|Nein|No|Achtung|Warning)\b", head), (where, head[:40])
                    assert len(head) <= 400, where
                else:
                    # nur eine kurze Zwischenzeile (z. B. Dateiname mit Doppelpunkt) vor dem ersten Block
                    assert not head or (head.endswith(":") and len(head) < 80), (where, head[:60])
        if t.kind == "skript":
            for lang in LANGS:
                tag, code = _BLOCK.findall(t.answer(lang))[0]
                assert code.startswith("#!/bin/sh\n" if tag == "sh" else "#!/bin/bash\n"), (t.id, lang)
        if t.kind == "fehlersuche":
            with_code = ["```" in q for q in t.q_de + t.q_en]
            assert all(with_code) or not any(with_code), t.id


def test_cd_warnung_passt_zu_jeder_frage():
    """Die Fragen zu fix_cd_without_check sind keine reinen Ja/Nein-Fragen ("kann da was schiefgehen?"), deshalb
    beginnt die Antwort weder mit Nein/No noch mit Ja/Yes."""
    t = TASKS["fix_cd_without_check"]
    for lang in LANGS:
        assert not re.match(r"(Nein|Ja|No|Yes)\b", t.answer(lang)), (lang, t.answer(lang)[:40])


def test_languages_differ():
    for t in all_tasks():
        assert _expl(t.answer("de")) != _expl(t.answer("en")), t.id
        assert t.q_de != t.q_en, t.id


_DANGER = re.compile(r"rm -rf|--delete\b|\s-delete\b|userdel -r|--vacuum|sed -i(?!\.bak)|> config\.json|(?<![-\w])kill\b")
_WARN = re.compile(r"Vorsicht|Achtung|gefährlich|Prüf|prüf|Testlauf|Careful|Warning|warning|dangerous|check|dry run|"
                   r"nicht versehentlich|by accident|Sicherung|backup", re.I)
# Stellen, an denen eine Warnung nicht nötig ist (mit Grund)
_SAFE_OK = {
    "trap_signals": "rm -rf auf den eigenen mktemp-Ordner",
    "deploy_symlink": "löscht nur alte Release-Ordner, die das Skript selbst angelegt hat",
    "exit_code_table": "kill auf den eigenen Hintergrundjob",
    "todo_cli": "sed -i auf die eigene Todo-Datei nach Prüfung der Nummer",
    "fix_crlf_error": "sed -i entfernt nur \\r am Zeilenende",
    "spinner": "kill -0 sendet kein Signal",
    "wait_job_status": "kein kill, nur Namensteil",
}


def test_safety():
    problems = []
    for t, lang, part, k, tag, code in _all_blocks():
        if tag not in ("bash", "sh"):
            continue
        for m in re.finditer(r"rm -[a-z]*r[a-z]*f?\b[^\n]*", code):
            if " -- " not in m.group(0) + " ":
                problems.append((t.id, part, "rm -r ohne --", m.group(0)))
        if _DANGER.search(code) and t.id not in _SAFE_OK:
            text = dict(_parts(t, lang))[part]
            if not _WARN.search(text):
                problems.append((t.id, lang, part, "gefährlicher Befehl ohne Warnung", _DANGER.search(code).group(0)))
        assert "rm -rf /" not in code.replace("rm -rf /*\"", ""), (t.id, part)
    assert not problems, problems[:10]


# Nötige Zwischenschritte: (Aufgabe, Änderung) -> warum sie zum Gefragten gehört
_STEPS = {
    "group_shared_dir": ("groupadd usermod mkdir chgrp chmod setfacl", "Schritte zum Einrichten des Gruppenordners"),
    "deploy_symlink": ("mkdir ln mv rm", "Schritte von Deployment und Rollback; rm trifft nur eigene alte Releases"),
    "todo_cli": ("touch sed_-i", "ändert nur die Datei des Todo-Programms"),
    "rsync_snapshots": ("mkdir rsync_--delete ln", "Schritte des Snapshots; --delete wirkt nur im neuen Snapshot"),
    "backup_robust": ("mkdir mv", "Zielordner und Umbenennen des fertigen Archivs"),
}
_ALLOWED = {(tid, c.replace("_", " ")): why for tid, (cs, why) in _STEPS.items() for c in cs.split()}
_ALLOWED.update({
    ("getopts_help", ">"): "-o schreibt die Ausgabe in die angegebene Datei",
    ("flock_single_instance", ">"): "exec 9> öffnet die Lock-Datei",
    ("wait_job_status", ">"): "jeder Job schreibt in seine eigene Logdatei",
    ("jq_modify_file", ">"): "jq kann nicht direkt ändern, deshalb neue Datei",
    ("jq_modify_file", "mv"): "die neue Datei ersetzt danach das Original",
    ("systemd_timer", "systemctl daemon-reload"): "neue Units werden erst danach gelesen",
    ("systemd_timer", "systemctl enable"): "ein Timer läuft erst, wenn er aktiviert ist",
    ("env_permanent", ">>"): "dauerhaft heißt: in ~/.bashrc eintragen",
    ("ssh_copy_key_manual", "mkdir"): "von Hand muss ~/.ssh angelegt werden",
    ("ssh_copy_key_manual", "chmod"): "SSH verlangt strenge Rechte",
    ("ssh_copy_key_manual", ">>"): "der Schlüssel wird an authorized_keys angehängt",
    ("tar_restore_single", "mkdir"): "tar -C braucht einen vorhandenen Zielordner",
    ("fix_unquoted_spaces", "mkdir"): "die Korrektur legt den fehlenden Zielordner an",
    ("fix_for_ls", "mkdir"): "die Korrektur legt den fehlenden Zielordner an",
    ("fix_crlf_error", "sed -i"): "das ist die Korrektur des gemeldeten Fehlers",
    ("deploy_symlink", "git clone"): "ein Release kommt aus Git",
    ("deploy_symlink", "systemctl restart"): "der Dienst muss das neue Release laden",
    ("sync_folders", "mkdir"): "Zielordner der Spiegelung",
    ("select_file_menu", "cp"): "Menü-Aktion, läuft nur auf Auswahl",
    ("watch_folder", "mkdir"): "Ordner für verarbeitete Dateien",
    ("watch_folder", "mv"): "verarbeitete Dateien werden weggeräumt, damit sie nur einmal drankommen",
    ("parallel_downloads", "mkdir"): "Zielordner für die Downloads",
    ("todo_cli", ">>"): "add hängt an die eigene Todo-Datei an",
    ("todo_cli", "> leeren"): "Unterbefehl clear leert die eigene Todo-Datei",
    ("split_csv", ">"): "die Teile sind neue Dateien",
    ("split_csv", "rm"): "entfernt nur die eigenen Zwischendateien",
    ("rotate_own_log", "mv"): "Rotieren heißt umbenennen",
    ("rotate_own_log", ">>"): "das Skript schreibt sein eigenes Log",
    ("backup_robust", ">"): "Lock-Datei",
    ("backup_robust", ">>"): "Logdatei",
})


def test_only_requested_changes():
    bad, used, blocks, changing = unrequested_changes(all_tasks(), _ALLOWED)
    assert not bad, (len(bad), bad[:20])
    assert used == set(_ALLOWED), set(_ALLOWED) - used          # keine Ausnahme läuft leer
    print(f"  {blocks} Blöcke zerlegt, {changing} ändern etwas und jede Frage-Variante fragt danach "
          f"({len(used)} begründete Zwischenschritte)")


# ============================================================================ Syntax und shellcheck
def test_shell_syntax():
    bash, dash, sh = which("bash"), which("dash"), which("sh")
    assert bash, "bash nicht gefunden"
    n = 0
    errors = []
    for t, lang, part, k, tag, code in _all_blocks():
        if tag not in ("bash", "sh"):
            continue
        shells = [bash] + ([x for x in (dash, sh) if x] if tag == "sh" else [])
        for s in shells:
            n += 1
            p = subprocess.run([s, "-n"], input=code, text=True, capture_output=True, timeout=30)
            if p.returncode != 0 or p.stderr.strip():
                errors.append((t.id, lang, part, k, os.path.basename(s), p.stderr.strip()))
    assert not errors, errors[:5]
    if not dash:
        SKIPPED.append(("dash -n", "dash nicht gefunden"))
    print(f"  {n} Syntaxprüfungen (bash -n, für sh-Blöcke auch dash -n/sh -n)")


# Begründete Ausnahmen: (Aufgabe, Teil) -> {Code: Grund}
SC_ALLOW = {
    ("getopts_help", "f0"): {"SC2034": "Ausschnitt des Skripts aus der Antwort; input und verbose werden dort verwendet"},
    ("function_return_values", "a"): {"SC2034": "Schreibzugriff über Nameref (local -n) erkennt shellcheck nicht"},
    ("env_permanent", "a"): {"SC1090": "source ~/.bashrc ist hier gewollt; shellcheck kann der Datei nicht folgen"},
    ("zshrc_config", "a"): {"SC1090": "source ~/.zshrc ist hier gewollt; shellcheck kann der Datei nicht folgen"},
    ("zsh_alias", "a"): {"SC1090": "source ~/.zshrc ist hier gewollt"},
    ("zsh_path", "a"): {"SC1090": "source ~/.zshrc ist hier gewollt"},
}


def _shellcheck(args):
    sc, tag, code = args
    p = subprocess.run([sc, "-s", tag, "-S", "warning", "-f", "json1", "-"], input=code, text=True,
                       capture_output=True, timeout=60)
    try:
        return json.loads(p.stdout or "{}").get("comments", [])
    except json.JSONDecodeError:
        return [{"code": "PARSE", "message": p.stdout[:200] + p.stderr[:200], "level": "error", "line": 0}]


def test_shellcheck():
    sc = which("shellcheck")
    if not sc:
        SKIPPED.append(("shellcheck", "shellcheck nicht gefunden (KERN_TOOLS setzen)"))
        print("  shellcheck nicht gefunden – übersprungen")
        return
    jobs = [(t, lang, part, k, tag, code) for t, lang, part, k, tag, code in _all_blocks() if tag in ("bash", "sh")]
    with ThreadPoolExecutor(max_workers=8) as ex:
        results = list(ex.map(_shellcheck, [(sc, tag, code) for _, _, _, _, tag, code in jobs]))
    problems = []
    used = set()
    for (t, lang, part, k, tag, code), comments in zip(jobs, results):
        allow = SC_ALLOW.get((t.id, part), {})
        for c in comments:
            name = f"SC{c['code']}" if str(c["code"]).isdigit() else str(c["code"])
            if name in allow:
                used.add((t.id, part, name))
                continue
            problems.append((t.id, lang, part, k, name, c.get("line"), c.get("message")))
    assert not problems, problems[:8]
    unused = [(tid, part, code) for (tid, part), codes in SC_ALLOW.items() for code in codes
              if (tid, part, code) not in used]
    assert not unused, ("Ausnahmen ohne Treffer", unused)
    print(f"  {len(jobs)} Blöcke mit shellcheck geprüft, {len(used)} begründete Ausnahmen")


# ============================================================================ Konfigurationsblöcke
_CRON_RANGES = [(0, 59), (0, 23), (1, 31), (1, 12), (0, 7)]


def _check_cron_line(line):
    if re.match(r"^[A-Z_]+=", line):
        return
    if line.startswith("@"):
        assert re.match(r"^@(reboot|daily|hourly|weekly|monthly|yearly|annually)\s+\S", line), line
        return
    fields = line.split()
    assert len(fields) >= 6, line
    for f, (lo, hi) in zip(fields[:5], _CRON_RANGES):
        for item in f.split(","):
            m = re.fullmatch(r"(\*|(\d+)(?:-(\d+))?)(?:/(\d+))?", item)
            assert m, (line, item)
            nums = [int(x) for x in (m.group(2), m.group(3)) if x]
            assert all(lo <= x <= hi for x in nums), (line, item)
            if len(nums) == 2:
                assert nums[0] <= nums[1], (line, item)
    assert "%" not in line.replace("\\%", ""), ("unmaskiertes % in crontab", line)


_UNIT_KEYS = {
    "Unit": {"Description", "After", "Wants", "Requires"},
    "Service": {"Type", "User", "WorkingDirectory", "ExecStart", "Environment", "Restart", "RestartSec"},
    "Timer": {"OnCalendar", "Persistent"},
    "Install": {"WantedBy"},
}
_LOGROTATE = {"daily", "weekly", "monthly", "rotate", "compress", "delaycompress", "missingok", "notifempty",
              "create", "postrotate", "endscript", "copytruncate", "maxsize", "su", "sharedscripts"}
_SSH_KEYS = {"Host", "HostName", "User", "Port", "IdentityFile", "ServerAliveInterval", "ProxyJump"}


def _check_ini(code, where):
    section = None
    for line in code.splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        m = re.fullmatch(r"\[(\w+)\]", line)
        if m:
            section = m.group(1)
            assert section in _UNIT_KEYS, (where, section)
            continue
        m = re.fullmatch(r"(\w+)=(\S.*)", line)
        assert m and section, (where, line)
        assert m.group(1) in _UNIT_KEYS[section], (where, section, m.group(1))
        if m.group(1) == "ExecStart":
            assert m.group(2).startswith("/"), (where, "ExecStart braucht einen absoluten Pfad")


def test_config_blocks():
    n = 0
    for t, lang, part, k, tag, code in _all_blocks():
        where = (t.id, lang, part, k)
        if tag == "json":
            json.loads(code)
        elif tag == "ini":
            _check_ini(code, where)
        elif tag == "text":
            lines = [x for x in code.splitlines() if x.strip() and not x.lstrip().startswith("#")]
            if t.id.startswith("cron"):
                for line in (lines[:1] if t.id == "cron_explain" else lines):
                    _check_cron_line(line)
            elif t.id == "logrotate_config":
                assert lines[0].endswith("{") and lines[-1] == "}", where
                inside_script = False
                for line in lines[1:-1]:
                    word = line.split()[0]
                    if word == "postrotate":
                        inside_script = True
                    elif word == "endscript":
                        inside_script = False
                    elif not inside_script:
                        assert word in _LOGROTATE, (where, word)
            elif t.id in ("ssh_config_hosts", "ssh_jump_host"):
                for line in lines:
                    assert line.split()[0] in _SSH_KEYS, (where, line)
            elif t.id == "sudoers_entry":
                assert re.fullmatch(r"\w+ ALL=\(root\) NOPASSWD: /usr/bin/\S+( \S+)*", lines[0]), (where, lines[0])
            else:
                raise AssertionError((where, "text-Block ohne Prüfung"))
        else:
            continue
        n += 1
    print(f"  {n} Konfigurationsblöcke geprüft (cron, systemd, logrotate, ssh_config, sudoers)")


# ============================================================================ Ausführung: Hilfsmittel
BIG = bytes(range(256)) * 40          # 10240 Bytes für den Download-Test
_FILES = {"a.txt": b"Datei A\n", "b.txt": b"Datei B\n", "big.bin": BIG}
_FLAKY = Counter()
_LOCK = threading.Lock()


class _Handler(BaseHTTPRequestHandler):
    """Kleiner lokaler HTTP-Server für die curl-Aufgaben."""

    def log_message(self, *args):
        pass

    def _send(self, code, body, ctype="text/plain", extra=None):
        data = body if isinstance(body, bytes) else body.encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path, _, query = self.path.partition("?")
        if path in ("/health", "/ok", "/v1/status"):
            self._send(200, '{"status":"ok"}', "application/json")
        elif path == "/fail":
            self._send(500, "boom")
        elif path == "/flaky":
            with _LOCK:
                _FLAKY[query] += 1
                n = _FLAKY[query]
            self._send(503 if n <= 2 else 200, f"try {n}")
        elif path == "/v1/items":
            self._send(200, json.dumps({"auth": self.headers.get("Authorization", ""),
                                        "accept": self.headers.get("Accept", "")}), "application/json")
        elif path.startswith("/files/") and path[7:] in _FILES:
            data = _FILES[path[7:]]
            rng = re.fullmatch(r"bytes=(\d+)-", self.headers.get("Range", ""))
            if rng and int(rng.group(1)) < len(data):
                start = int(rng.group(1))
                self._send(206, data[start:], "application/octet-stream",
                           {"Content-Range": f"bytes {start}-{len(data) - 1}/{len(data)}", "Accept-Ranges": "bytes"})
            else:
                self._send(200, data, "application/octet-stream", {"Accept-Ranges": "bytes"})
        else:
            self._send(404, "not found")

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", "0") or 0))
        if self.path == "/v1/orders":
            self._send(201, body, "application/json")
        else:
            self._send(404, "not found")


_SERVER = {}


def _server_port():
    if "port" not in _SERVER:
        srv = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        _SERVER["srv"] = srv
        _SERVER["port"] = srv.server_address[1]
    return _SERVER["port"]


def _free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Res:
    def __init__(self, p):
        self.out, self.err, self.code = p.stdout, p.stderr, p.returncode

    @property
    def lines(self):
        return self.out.splitlines()

    def __repr__(self):
        return f"code={self.code} out={self.out[-600:]!r} err={self.err[-600:]!r}"


class Ctx:
    """Kontext eines Laufs: Temp-Ordner, Sprache, Server-Port, Umgebung."""

    def __init__(self, d, lang, code):
        self.d, self.lang, self.code = d, lang, code
        self.env = {}

    def L(self, s):
        return _lang(s, self.lang)

    def T(self, de, en):
        return de if self.lang == "de" else en

    def p(self, rel):
        rel = self.L(rel)
        return self.home / rel[2:] if rel.startswith("~/") else self.d / rel

    @property
    def home(self):
        return self.d.parent / "home"

    @property
    def tmp(self):
        return self.d.parent / "tmp"

    def read(self, rel):
        return self.p(rel).read_text()

    @property
    def url(self):
        return f"http://127.0.0.1:{_server_port()}"


def _base_env(d, extra=None):
    env = {
        "PATH": f"{d.parent}/stubs:{TOOL_PATH}", "HOME": str(d.parent / "home"), "TMPDIR": str(d.parent / "tmp"),
        "USER": "tester",
        "LOGNAME": "tester", "LANG": "C.UTF-8", "LC_ALL": "C.UTF-8", "TZ": "UTC", "TERM": "dumb",
        "NO_PROXY": "127.0.0.1,localhost", "no_proxy": "127.0.0.1,localhost",
        "GIT_AUTHOR_NAME": "Test", "GIT_AUTHOR_EMAIL": "test@example.com",
        "GIT_COMMITTER_NAME": "Test", "GIT_COMMITTER_EMAIL": "test@example.com",
    }
    env.update({k: v.replace("{d}", str(d)) for k, v in (extra or {}).items()})
    return env


STUB_SUDO = '#!/bin/sh\nexec "$@"\n'
_DE_LOCALE = {}


def _de_locale():
    """Ordner mit einer selbst gebauten Locale de_DE.UTF-8 (für LOCPATH) oder None, wenn localedef fehlt.

    Mit deutscher Spracheinstellung ist das Dezimalzeichen ein Komma: mawk (Standard-awk unter Debian/Ubuntu)
    liest dann aus 80.5 nur 80, und sort -n hält den Punkt für einen Tausendertrenner."""
    if "dir" not in _DE_LOCALE:
        d = tempfile.mkdtemp(prefix="sa_locale_")
        atexit.register(shutil.rmtree, d, True)
        ok = False
        if shutil.which("localedef"):
            subprocess.run(["localedef", "-i", "de_DE", "-f", "UTF-8", os.path.join(d, "de_DE.UTF-8")],
                           capture_output=True, timeout=120)
            p = subprocess.run(["locale", "decimal_point"], capture_output=True, text=True,
                               env={"LOCPATH": d, "LC_ALL": "de_DE.UTF-8", "PATH": os.environ.get("PATH", "/usr/bin:/bin")})
            ok = p.stdout.strip() == ","
        _DE_LOCALE["dir"] = d if ok else None
    return _DE_LOCALE["dir"]


def _code_of(t, lang, part, block, src):
    if src == "broken":
        q = t.q_de[0] if lang == "de" else t.q_en[0]
        return _BLOCK.findall(q)[0]
    text = dict(_parts(t, lang))[part]
    return _BLOCK.findall(text)[block]


def _write_files(c, files):
    for rel, content in (files or {}).items():
        path = c.p(rel)
        path.parent.mkdir(parents=True, exist_ok=True)
        if isinstance(content, tuple):          # (Inhalt, Rechte)
            content, mode = content
        else:
            mode = None
        if isinstance(content, bytes):
            path.write_bytes(content)
        else:
            path.write_text(c.L(content).replace("@URL@", c.url))
        if mode:
            path.chmod(mode)


def _run_one(key, spec, lang):
    """Führt eine Spezifikation in einem eigenen Temp-Ordner aus; gibt None oder eine Fehlermeldung zurück."""
    tid, _, part = key.partition("/")
    part = part or "a"
    t = TASKS[tid]
    with tempfile.TemporaryDirectory(prefix=f"sa_{tid}_") as tmp:
        # Arbeitsordner w/ (cwd des Skripts) bleibt frei von Hilfsdateien: Skript, HOME, TMPDIR und
        # Platzhalter-Programme liegen daneben.
        d = Path(tmp) / "w"
        for sub in ("w", "home", "tmp", "stubs"):
            (Path(tmp) / sub).mkdir()
        c = Ctx(d, lang, "")
        stubs = dict(spec.get("stubs") or {})
        for name, body in stubs.items():
            f = d.parent / "stubs" / name
            f.write_text(body.replace("@D@", str(d)))
            f.chmod(0o755)
        _write_files(c, spec.get("files"))
        env = _base_env(d, spec.get("env"))
        if spec.get("de_locale"):
            env.update({"LOCPATH": _de_locale(), "LANG": "de_DE.UTF-8", "LC_ALL": "de_DE.UTF-8"})
        c.env = env
        if spec.get("setup"):
            p = subprocess.run(["bash", "-c", c.L(spec["setup"])], cwd=d, env=env, capture_output=True, text=True,
                               timeout=60)
            if p.returncode != 0:
                return f"setup fehlgeschlagen: {p.stderr[-400:]}"
        for i, run in enumerate(spec.get("runs") or [{}]):
            r = {**{k: v for k, v in spec.items() if k not in ("runs", "files", "setup", "stubs")}, **run}
            tag, code = _code_of(t, lang, part, r.get("block", 0), r.get("src", "answer"))
            if r.get("tf"):
                code = r["tf"](code, c)
            c.code = code
            _write_files(c, r.get("files_run"))
            if r.get("setup_run"):
                subprocess.run(["bash", "-c", c.L(r["setup_run"])], cwd=d, env=env, check=True, timeout=60)
            script = d / r["script"] if r.get("script") else d.parent / "task.sh"
            script.parent.mkdir(parents=True, exist_ok=True)
            script.write_text(code + "\n")
            script.chmod(0o755)
            shell = which("dash") if tag == "sh" and which("dash") else "bash"
            run_env = {**env, **{k: c.L(v) for k, v in (r.get("env_run") or {}).items()}}
            for k in r.get("unset", ()):
                run_env.pop(k, None)
            try:
                if r.get("custom"):
                    r["custom"](c, shell, script, run_env)
                    continue
                args = [a(c) if callable(a) else c.L(a) for a in r.get("args", ())]
                p = subprocess.run([shell, str(script)] + args, cwd=d / r.get("cwd", "."), env=run_env,
                                   input=c.L(r.get("stdin", "")), capture_output=True, text=True,
                                   timeout=r.get("timeout", 30))
                res = Res(p)
                if r.get("check"):
                    r["check"](res, c)
                elif res.code != 0:
                    return f"Lauf {i}: Exit-Code {res!r}"
            except AssertionError as e:
                return f"Lauf {i}: {e!r} | {locals().get('res', '')!r}"[:1500]
            except subprocess.TimeoutExpired:
                return f"Lauf {i}: Zeitüberschreitung"
    return None


# ---------------------------------------------------------------------------- Prüf-Helfer
def ok(r, c=None):
    assert r.code == 0, "Exit-Code"


def code_is(n):
    def chk(r, c):
        assert r.code == n, f"Exit-Code {r.code} statt {n}"
    return chk


def out_eq(*expected):
    """Ausgabe-Zeilen genau wie erwartet (Text darf «de§en» enthalten), Exit-Code 0."""
    def chk(r, c):
        assert r.code == 0, "Exit-Code"
        want = [c.L(x) for x in expected]
        assert r.lines == want, (r.lines, want)
    return chk


def has(*parts, code=0, where="out"):
    def chk(r, c):
        if code is not None:
            assert r.code == code, f"Exit-Code {r.code} statt {code}"
        text = r.out if where == "out" else r.err if where == "err" else r.out + r.err
        for x in parts:
            assert c.L(x) in text, (c.L(x), "fehlt")
    return chk


def all_of(*checks):
    def chk(r, c):
        for f in checks:
            f(r, c)
    return chk


def file_eq(rel, content):
    def chk(r, c):
        assert c.read(rel) == c.L(content), (rel, c.read(rel))
    return chk


def exists(*rels):
    def chk(r, c):
        for rel in rels:
            assert c.p(rel).exists(), (rel, "fehlt")
    return chk


def missing(*rels):
    def chk(r, c):
        for rel in rels:
            assert not c.p(rel).exists(), (rel, "sollte nicht existieren")
    return chk


def sub(old, new):
    """Ersetzt im Code einen Text (z. B. Pfade oder URLs auf Testwerte); new darf {d}, {url}, {port} enthalten."""
    def tf(code, c):
        o = c.L(old)
        assert o in code, (o, "nicht im Code")
        return code.replace(o, c.L(new).format(d=c.d, url=c.url, port=_server_port()))
    return tf


def chain(*tfs):
    def tf(code, c):
        for f in tfs:
            code = f(code, c)
        return code
    return tf


def append(extra):
    return lambda code, c: code + "\n" + c.L(extra)


def prepend(extra):
    return lambda code, c: c.L(extra) + "\n" + code


def need(cond, *info):
    """assert als Ausdruck (für kurze Prüf-Lambdas)."""
    if not cond:
        raise AssertionError(info)
    return True


# ============================================================================ Ausführung: Testdaten und Spezifikationen
SALES = "customer,date,amount\nacme,2024-05-01,120\nglobex,2024-05-01,80.5\nacme,2024-05-02,30\ninitech,2024-05-03,200.25\n"
ACCESS_LOG = "".join(
    f'{ip} - - [01/May/2024:10:00:0{i % 10} +0000] "GET {path} HTTP/1.1" {status} 512 "-" "curl/8"\n'
    for i, (ip, path, status) in enumerate([
        ("10.0.0.1", "/", 200), ("10.0.0.2", "/a", 404), ("10.0.0.1", "/b", 200), ("192.168.1.7", "/a", 404),
        ("10.0.0.1", "/c", 500), ("10.0.0.2", "/", 200), ("10.0.0.1", "/missing", 404)]))
USERS_JSON = json.dumps({"users": [
    {"name": "Alice", "email": "a@x.org", "age": 34, "active": True, "role": "admin"},
    {"name": "Bob", "email": "b@x.org", "age": 25, "active": False, "role": "user"},
    {"name": "Anna", "email": "n@x.org", "age": 41, "active": True, "role": "user"}]})
CONFIG_JSON = json.dumps({"name": "demo", "version": "1.0", "debug": True, "database": {"host": "db.local", "port": 6543}})
PRODUCTS_JSON = json.dumps([
    {"name": "Pen", "category": "office", "price": 2}, {"name": "Desk", "category": "furniture", "price": 150},
    {"name": "Chair", "category": "furniture", "price": 80}, {"name": "Paper", "category": "office", "price": 5}])


def _json_values(text):
    """Alle JSON-Werte in einer Ausgabe (jq gibt mehrere Werte hintereinander aus)."""
    dec, i, out = json.JSONDecoder(), 0, []
    text = text.strip()
    while i < len(text):
        val, j = dec.raw_decode(text, i)
        out.append(val)
        i = j
        while i < len(text) and text[i].isspace():
            i += 1
    return out


# ---------------------------------------------------------------------------- robust
def _chk_trap_err(r, c):
    assert r.code == 1, r.code
    n = next(i for i, line in enumerate(c.code.splitlines(), 1) if line.startswith("cat "))
    assert f" {n}: cat " in r.err, (n, r.err)
    assert c.L("«wird nicht mehr erreicht§never reached»") not in r.out


def _custom_trap_signals(c, shell, script, env):
    p = subprocess.Popen([shell, str(script)], cwd=c.d, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                         text=True)
    line = p.stdout.readline()
    m = re.search(r" (\S+) \(PID", line)
    assert m, line
    workdir = Path(m.group(1))
    for _ in range(50):
        if (workdir / "state").exists():
            break
        time.sleep(0.05)
    assert workdir.is_dir(), workdir
    p.send_signal(signal.SIGTERM)
    out, err = p.communicate(timeout=10)
    assert p.returncode == 143, (p.returncode, err)
    assert not workdir.exists(), "Temp-Ordner nicht aufgeräumt"
    assert c.L("«Aufgeräumt.§Cleaned up.»") in out and "TERM" in err, (out, err)


def _custom_flock(c, shell, script, env):
    p1 = subprocess.Popen([shell, str(script)], cwd=c.d, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                          text=True)
    try:
        assert c.L("«Lock erhalten§Got the lock»") in p1.stdout.readline()
        p2 = subprocess.run([shell, str(script)], cwd=c.d, env=env, capture_output=True, text=True, timeout=10)
        assert p2.returncode == 1, p2.returncode
        assert c.L("«Läuft bereits§Already running»") in p2.stderr, p2.stderr
    finally:
        p1.kill()
        p1.wait()


RUN = {
    "sete_pitfalls": dict(
        files={"users.txt": "bob\ncarol\n", "settings.conf": "a=1\n", "app.log": "INFO ok\n"},
        check=all_of(has("«kein admin gefunden§no admin found»"),
                     lambda r, c: need(re.search(r": 0 \(count=1\)$", r.lines[-1]), r.lines[-1]))),
    "sete_pitfalls/f0": dict(tf=append('echo "$count"'), check=out_eq("1")),
    "pipefail_sigpipe": dict(check=out_eq("1")),
    "nounset_optional": dict(runs=[
        dict(check=all_of(code_is(2), has("«Benutzung§Usage»", code=2, where="err"))),
        dict(args=["x"], check=out_eq("x -> /tmp")),
        dict(args=["x", "/srv"], env_run={"DEBUG": ""}, check=out_eq("«Debug-Modus aktiv§Debug mode on»", "x -> /srv")),
    ]),
    "trap_err_lineno": dict(check=_chk_trap_err),
    "trap_signals": dict(custom=_custom_trap_signals),
    "mktemp_safe": dict(files={"data.txt": "b\na\nb\n"},
                        check=all_of(out_eq("«Eindeutige Zeilen:§Unique lines:» 2", "a", "b"),
                                     lambda r, c: need(not list(c.tmp.iterdir()), "Temp-Datei übrig"))),
    "getopts_help": dict(files={"in.txt": "".join(f"{i}\n" for i in range(1, 21))}, runs=[
        dict(args=["-i", "in.txt", "-n", "3"], check=out_eq("1", "2", "3")),
        dict(args=["-h"], check=has("-i «DATEI§FILE»", "-n")),
        dict(args=["-x"], check=has("-x", code=2, where="err")),
        dict(args=[], check=has("-i", code=2, where="err")),
        dict(args=["-i", "in.txt", "-n"], check=has("-n", code=2, where="err")),
        dict(args=["-i", "in.txt", "-n", "zwei"], check=code_is(2)),
        dict(args=["-v", "-i", "in.txt", "-o", "out.txt", "-n", "2"],
             check=all_of(has("in.txt", where="err"), file_eq("out.txt", "1\n2\n"))),
    ]),
    "getopts_help/f0": dict(
        tf=chain(prepend("usage() { echo usage; }\ninput=''\nverbose=0"),
                 append('echo "input=$input verbose=$verbose rest=$*"')),
        runs=[dict(args=["--input=a.txt", "-v", "x"], check=out_eq("input=a.txt verbose=1 rest=x")),
              dict(args=["-i", "b.txt", "--", "-v"], check=out_eq("input=b.txt verbose=0 rest=-v")),
              dict(args=["--bogus"], check=code_is(2))]),
    "exit_code_table": dict(check=lambda r, c: need(r.lines == ["1", "42", "127", "126", "143"], r.lines)),
    "and_or_not_if": dict(files={"app.log": "INFO ok\nERROR kaputt\n"},
                          check=out_eq("«c läuft trotzdem§c runs anyway»", "«Fehler im Log§errors in the log»")),
    "flock_single_instance": dict(custom=_custom_flock),
    "timeout_command": dict(check=lambda r, c: need(r.lines[0].endswith(": 124"), r.lines)),
    "wait_job_status": dict(
        files={"check.sh": ('#!/bin/bash\n[ "$1" != server2 ]\n', 0o755)},
        check=all_of(has("OK      server1", "server2 (exit 1)", "«Fehlgeschlagen:§Failed:» 1", code=1))),
    # ------------------------------------------------------------------------ variablen
    "function_return_values": dict(check=out_eq("«HALLO§HELLO»", "«8080 ist ein gültiger Port§8080 is a valid port»",
                                                "«70000 ist kein Port§70000 is not a port»",
                                                "host=example.com port=443")),
    "local_scope": dict(check=out_eq("«in der Funktion:§inside the function:» 5", "«nach with_local:§after with_local:» 10",
                                     "«nach without_local:§after without_local:» 0")),
    "array_slices": dict(check=out_eq("«Anzahl§Count»: 4", "«Elemente 1 und 2§Elements 1 and 2»: b c.txt d.txt",
                                      "«Letztes§Last»: e.txt", "«Indizes§Indices»: 0 1 2 3",
                                      "«Verbunden§Joined»: b c.txt,d.txt,e.txt")),
    "mapfile_lines": dict(files={"«namen.txt§names.txt»": "Anna Maria\nBen\n"},
                          check=out_eq("«Zeilen§Lines»: 2", "1: Anna Maria", "2: Ben")),
    "mapfile_lines/f0": dict(files={"a.log": "", "sub/b c.log": "", "x.txt": ""},
                             check=out_eq("«Gefunden:§Found:» 2")),
    "assoc_word_count": dict(files={"text.txt": "Der Hund, der Hund!\nKatze. Maus"},
                             check=out_eq("2 der", "2 hund", "1 katze", "1 maus")),
    "param_expansion_paths": dict(check=out_eq("site.2024.tar.gz", "/home/user/backup", "site", "site.2024.tar",
                                               "2024.tar.gz", "16", ":home:user:backup:site.2024.tar.gz")),
    "param_defaults_advanced": dict(unset=("PORT",), runs=[
        dict(args=["mydir"], check=out_eq("[x] [x]", "[] [x]", "[ok]", "PORT=8080",
                                          "«Ordner:§Directory:» mydir")),
        dict(args=[], check=all_of(lambda r, c: need(r.code != 0, "kein Abbruch"),
                                   has("«Bitte einen Ordner angeben§Please pass a directory»", code=None, where="err"))),
    ]),
    "string_trim": dict(check=out_eq("[«Hallo Welt§hello world»]")),
    "args_at_vs_star": dict(args=["a b", "c"], check=out_eq('"$@":', "[a b]", "[c]", '"$*":', "[a b c]")),
    "declare_options": dict(check=all_of(
        lambda r, c: need(r.lines[:2] == ["7", "äpfel TEXT"], r.lines),
        has('declare -r CONFIG_DIR="/etc/«meine-app§my-app»"'))),
    # ------------------------------------------------------------------------ eingabe_ausgabe
    "heredoc_indent": dict(check=all_of(
        out_eq("«Diese Zeilen sind mit Tabs eingerückt.§These lines are indented with tabs.»", "«Benutzer§User»: tester"),
        lambda r, c: need("\t" in c.code, "keine Tabs im Code"))),
    "here_string": dict(check=out_eq("«Anna§Alice»: 42 (2024-05-01)", "3", "1")),
    "process_substitution": dict(files={"«liste1.txt§list1.txt»": "b\na\nc\n", "«liste2.txt§list2.txt»": "c\nb\nd\n"},
                                 check=has("< a", "> d", code=1)),
    "process_substitution/f0": dict(
        files={"app.log": "INFO a\nERROR b\nINFO c\nERROR d\n"},
        check=lambda r, c: need(r.code == 0 and r.out.split() == ["4"] and r.err.split() == ["2"], r)),
    "read_fields_ifs": dict(
        files={"passwd.txt": "root:x:0:0:root:/root:/bin/bash\nalice:x:1000:1000::/home/alice:/bin/bash\n"
                             "nobody:x:65534:65534::/nonexistent:/usr/sbin/nologin\nbob:x:1001:1001::/home/bob:/bin/zsh\n"},
        args=["passwd.txt"],
        check=lambda r, c: need([x.split() for x in r.lines] == [["alice", "1000", "/home/alice", "/bin/bash"],
                                                             ["bob", "1001", "/home/bob", "/bin/zsh"]], r.lines)),
    "globstar_loop": dict(files={"a b.txt": "1\n2\n", "sub/deep/c.txt": "x\n", "skip.md": "y\n"},
                          check=out_eq("a b.txt: 2 «Zeilen§lines»", "sub/deep/c.txt: 1 «Zeilen§lines»")),
    "find_xargs_grep": dict(files={"logs/a b.log": "ERROR x\n", "c.log": "ok\n", "d.txt": "ERROR\n"},
                            check=out_eq("./logs/a b.log")),
    "xargs_parallel": dict(files={"logs/a.log": "a\n" * 100, "logs/b c.log": "b\n"},
                           check=all_of(lambda r, c: need(r.code == 0 and sorted(x.split("  ", 1)[1] for x in r.lines)
                                                          == ["logs/a.log", "logs/b c.log"], r),
                                        missing("logs/a.log.gz"))),
    "xargs_parallel/f0": dict(files={"x.csv": "1\n", "y z.csv": "2\n"},
                              setup="mkdir copy && cp x.csv copy/ && echo 3 > 'copy/y z.csv'", tf=sub("/mnt/backup/", "copy/"),
                              check=lambda r, c: need(r.code == 123 and "y z.csv" in r.out and "x.csv" not in r.out, r)),
    "parallel_compress": dict(files={"logs/a.log": "a\n" * 100, "logs/b c.log": "b\n"},
                              check=all_of(ok, exists("logs/a.log.gz", "logs/b c.log.gz"), missing("logs/a.log"))),
    "script_dir": dict(script="sub/run.sh", files={"sub/lib.sh": 'echo "lib: $script_dir"\n'},
                       check=lambda r, c: need(r.out.strip() == f"lib: {c.d}/sub", r.out)),
    "source_vs_execute": dict(files={"«setze-var.sh§set-var.sh»": ("#!/bin/bash\nMYVAR=42\n", 0o755)},
                              tf=append('echo "MYVAR=${MYVAR-unset}"'), check=out_eq("MYVAR=42")),
    "exec_tee_log": dict(check=lambda r, c: _wait_glob(c.d, c.L("«skript§script»_*.log"),
                                                     [c.L("«Fertig§Done»"), c.L("«gibt-es-nicht§does-not-exist»")])),
    "read_timeout": dict(runs=[dict(stdin="", check=has("«Abgebrochen.§Aborted.»")),
                               dict(stdin="«j§y»\n", check=has("«Weiter ...§Continuing ...»")),
                               dict(stdin="n\n", check=has("«Abgebrochen.§Aborted.»"))]),
    "read_password": dict(tf=append('echo "len=${#password}"'), runs=[
        dict(stdin="geheim\n", check=has("len=6")),
        dict(stdin="", check=has("«Leeres Passwort.§Empty password.»", code=1, where="err"))]),
    "printf_table": dict(files={"a.txt": "hello\n", "b.txt": "x\ny\n"},
                         check=lambda r, c: need([x.split() for x in r.lines[1:]] == [["a.txt", "6", "1"], ["b.txt", "4", "2"]],
                                                 r.lines)),
    "read_two_files": dict(files={"«namen.txt§names.txt»": "Anna\nBen\n", "«mails.txt§emails.txt»": "a@x.de\nb@x.de\n"},
                           check=out_eq("Anna <a@x.de>", "Ben <b@x.de>")),
    "stdin_or_files": dict(files={"f1.txt": "x\n", "f2.txt": "\ny\nz\n"}, runs=[
        dict(stdin="a\n\nb\n", check=out_eq("«Nicht-leere Zeilen:§Non-empty lines:» 2")),
        dict(args=["f1.txt", "f2.txt"], check=out_eq("«Nicht-leere Zeilen:§Non-empty lines:» 3")),
        dict(stdin="a\nb", check=out_eq("«Nicht-leere Zeilen:§Non-empty lines:» 2"))]),
    "colors_if_tty": dict(check=all_of(has("OK", "«FEHLER§ERROR»"),
                                       lambda r, c: need("\x1b" not in r.out, "Farbcodes in Datei-Ausgabe"))),
}


def _wait_file(path, text, seconds=3.0):
    end = time.time() + seconds
    while time.time() < end:
        if path.exists() and text in path.read_text():
            return
        time.sleep(0.05)
    raise AssertionError((str(path), "fehlt oder unvollständig"))


def _wait_glob(d, pattern, texts, seconds=3.0):
    end = time.time() + seconds
    while time.time() < end:
        files = list(d.glob(pattern))
        if files and all(x in files[0].read_text() for x in texts):
            return
        time.sleep(0.05)
    raise AssertionError((pattern, [f.read_text() for f in d.glob(pattern)]))


def _counts(r):
    """Ausgabe von "uniq -c" oder "wert anzahl" als dict."""
    out = {}
    for line in r.lines:
        a, b = line.split()
        if a.isdigit() and not b.isdigit():
            out[b] = int(a)
        else:
            out[a] = int(b)
    return out


RUN.update({
    # ------------------------------------------------------------------------ awk
    "awk_sum_column": [dict(files={"sales.csv": SALES}, check=out_eq("430.75")),
                       dict(files={"sales.csv": "c,d,a\nx,1,12345.67\ny,2,100000.5\n"}, check=out_eq("112346.17")),
                       dict(de_locale=True, files={"sales.csv": SALES}, check=out_eq("430.75"))],
    "awk_sum_column/f0": [dict(files={"sales.csv": SALES}, check=out_eq("107.69")),
                          dict(de_locale=True, files={"sales.csv": SALES}, check=out_eq("107.69"))],
    "awk_group_sum": [dict(files={"sales.csv": SALES}, check=out_eq("acme,150.00", "globex,80.50", "initech,200.25")),
                      dict(files={"sales.csv": "c,d,a\nBig Corp,1,12345.67\nacme,2,1\nBig Corp,3,0.33\n"},
                           check=out_eq("Big Corp,12346.00", "acme,1.00")),
                      dict(de_locale=True, files={"sales.csv": SALES},
                           check=out_eq("acme,150.00", "globex,80.50", "initech,200.25"))],
    "awk_status_codes": dict(files={"access.log": ACCESS_LOG},
                             check=lambda r, c: need(r.code == 0 and _counts(r) == {"200": 3, "404": 3, "500": 1}
                                                     and r.lines[-1] == "500 1", r.lines)),
    "awk_filter_rows": dict(files={"sales.csv": SALES},
                            check=out_eq("customer,date,amount", "acme,2024-05-01,120", "initech,2024-05-03,200.25")),
    "awk_last_field": dict(files={"«datei.txt§file.txt»": "a b c\n\nd e\nx\n"},
                           check=out_eq("c", "", "e", "x", "b", "d")),
    "awk_change_separator": dict(check=lambda r, c: need(r.code == 0 and "root,0,/root" in r.lines, r.lines[:3])),
    "awk_max_line": [dict(files={"«messwerte.txt§measurements.txt»": "a -5\nb -2\nc -17\nd -3\n"}, check=out_eq("b -2")),
                     dict(de_locale=True, files={"«messwerte.txt§measurements.txt»": "a -5.5\nb -2.25\nc -17\nd -3.75\n"},
                          check=out_eq("b -2.25"))],
    "awk_unique_keep_order": dict(files={"«liste.txt§list.txt»": "b\na\nb\nc\na\n"}, check=out_eq("b", "a", "c")),
    "awk_between_markers": dict(files={"«datei.txt§file.txt»": "x\nBEGIN\n1\n2\nEND\ny\n"},
                                check=out_eq("BEGIN", "1", "2", "END")),
    "awk_report_script": dict(
        files={"orders.csv": "customer,date,amount\nacme,2024-05-01,10\nglobex,2024-05-02,5.5\nacme,2024-05-03,20\n"
                             "Big Corp,2024-05-04,1200\nZ Z,2024-05-05,7\n"},
        check=lambda r, c: need(r.code == 0 and [x.split() for x in r.lines[1:5]] == [
                                    ["Big", "Corp", "1", "1200.00"], ["acme", "2", "30.00"], ["Z", "Z", "1", "7.00"],
                                    ["globex", "1", "5.50"]]
                                and r.lines[5].split() == [c.L("«GESAMT§TOTAL»"), "1242.50"] and len(r.lines) == 6
                                and "\t" not in r.out, r.lines)),
    "awk_join_files": dict(files={"customers.csv": "id,name\n1,Acme\n2,Globex\n",
                                  "orders.csv": "order,customer_id,amount\n100,1,20\n101,2,5\n102,3,7\n"},
                           check=out_eq("order,customer_id,amount,name", "100,1,20,Acme", "101,2,5,Globex", "102,3,7,?")),
    "csv_quoted_fields": dict(files={"customers.csv": 'id,name,city\n1,"Smith, Anna",Berlin\n\n2,Bob,"Rome"\n'},
                              check=out_eq("name", "Smith, Anna", "Bob")),
    "awk_time_range": dict(files={"app.log": "2024-05-01 09:59:59 a\n2024-05-01 10:00:00 b\n2024-05-01 10:30:12 c\n"
                                             "2024-05-01 10:59:59 d\n2024-05-01 11:00:00 e\n"},
                           check=lambda r, c: need([x.split()[-1] for x in r.lines] == ["b", "c", "d"], r.lines)),
    # ------------------------------------------------------------------------ sed
    "sed_inplace_many_files": dict(
        files={"a.conf": "url=http://old.example.com/x\n", "sub/b.conf": "old.example.com\n", "c.txt": "old.example.com\n",
               "d.conf": "nothing\n", "e.conf": "oldXexample.com\n"},
        check=all_of(ok, file_eq("a.conf", "url=http://new.example.com/x\n"), file_eq("a.conf.bak", "url=http://old.example.com/x\n"),
                     file_eq("sub/b.conf", "new.example.com\n"), file_eq("c.txt", "old.example.com\n"),
                     file_eq("e.conf", "oldXexample.com\n"), missing("d.conf.bak", "e.conf.bak"))),
    "sed_inplace_many_files/f0": dict(files={"x.conf.bak": "", "sub/y.conf.bak": "", "keep.bak": ""},
                                      check=all_of(has("./x.conf.bak"), missing("x.conf.bak", "sub/y.conf.bak"),
                                                   exists("keep.bak"))),
    "sed_strip_comments": dict(files={"app.conf": "# c\n\nkey=1\n   # indented\n  \nother=2 # inline\n"},
                               check=out_eq("key=1", "other=2 # inline")),
    "sed_insert_lines": dict(files={"«skript.sh§script.sh»": "l1\nl2\nl3\nl4\n"},
                             check=all_of(ok, file_eq("«skript.sh§script.sh»", "#!/bin/bash\nl1\nl2\nl3\nl4\n"),
                                          file_eq("«skript.sh§script.sh».bak", "l1\nl2\nl3\nl4\n"))),
    "sed_delete_line": dict(files={"«skript.sh§script.sh»": "l1\nl2\nl3\nl4\n"},
                            check=all_of(ok, file_eq("«skript.sh§script.sh»", "l1\nl2\nl4\n"),
                                         file_eq("«skript.sh§script.sh».bak", "l1\nl2\nl3\nl4\n"))),
    "sed_capture_groups": dict(files={"«termine.txt§dates.txt»": "Termin 2024-05-01 und 2023-12-24\n"},
                               check=out_eq("Termin 01.05.2024 und 24.12.2023")),
    "sed_paths_variables": dict(files={"«dienst.conf§service.conf»": "ExecStart=/usr/local/app/bin/run\nPath=/usr/local/app\n"},
                                check=out_eq("ExecStart=/opt/app/bin/run", "Path=/opt/app")),
    "sed_section_replace": dict(files={"config.ini": "[app]\nhost=a\n[database]\nhost=b\nport=5\n[cache]\nhost=c\n"},
                                check=out_eq("[app]", "host=a", "[database]", "host=db.internal", "port=5", "[cache]",
                                             "host=c")),
    # ------------------------------------------------------------------------ grep
    "grep_extract_ips": dict(files={"access.log": ACCESS_LOG + "version 1.2.3 is not an ip\n"},
                             check=out_eq("10.0.0.1", "10.0.0.2", "192.168.1.7")),
    "grep_emails_count": dict(files={"mails.txt": "a@x.de b@y.com\nc a@x.de, kein@mail\n"},
                              check=lambda r, c: need(r.code == 0 and [x.split() for x in r.lines] == [["2", "a@x.de"],
                                                                                                    ["1", "b@y.com"]], r.lines)),
    "grep_perl_lookbehind": dict(files={"app.log": "login user=alice ok\nuser=bob_2\nnone\n"},
                                 check=out_eq("alice", "bob_2")),
    "grep_files_missing_text": dict(files={"a.py": "# Copyright 2024\n", "sub/b.py": "x = 1\n", "c.txt": "x\n"},
                                    check=out_eq("./sub/b.py")),
    "grep_fixed_word": dict(files={"changelog.txt": "v1.2* release\nv1.20\n", "app.txt": "log in\nlogin\ncatalog\nlog-file\n"},
                            check=out_eq("v1.2* release", "log in", "log-file")),
    "grep_exclude_dirs": dict(files={"src/a.js": "// TODO x\n", "node_modules/m.js": "TODO\n", ".git/x.js": "TODO\n",
                                     "dist/d.js": "TODO\n", "b.py": "TODO\n"},
                              check=out_eq("./src/a.js:1:// TODO x")),
    # ------------------------------------------------------------------------ sort, join, paste, comm, column, tr
    "sort_by_column_header": [dict(files={"sales.csv": SALES}, check=out_eq(
        "customer,date,amount", "initech,2024-05-03,200.25", "acme,2024-05-01,120", "globex,2024-05-01,80.5",
        "acme,2024-05-02,30")),
                              dict(de_locale=True, files={"sales.csv": SALES}, check=out_eq(
        "customer,date,amount", "initech,2024-05-03,200.25", "acme,2024-05-01,120", "globex,2024-05-01,80.5",
        "acme,2024-05-02,30"))],
    "sort_multi_key": dict(files={"«personen.csv§people.csv»": "anna,berlin,30\nbob,berlin,25\ncarl,anklam,40\n"},
                           check=out_eq("carl,anklam,40", "bob,berlin,25", "anna,berlin,30")),
    "sort_human_version": dict(setup="mkdir big small && head -c 300000 /dev/zero > big/f && echo x > small/f",
                               check=lambda r, c: need(r.code == 0 and r.lines[0].endswith("small/")
                                                       and r.lines[1].endswith("big/")
                                                       and r.lines[2:] == ["1.2.0", "1.9.2", "1.10.0"], r.lines)),
    "join_csv": dict(files={"«namen.csv§names.csv»": "2,Ben\n1,Anna\n", "«punkte.csv§scores.csv»": "1,90\n2,75\n3,60\n"},
                     check=out_eq("1,Anna,90", "2,Ben,75")),
    "paste_columns": dict(files={"«namen.txt§names.txt»": "a\nb\n", "«alter.txt§ages.txt»": "1\n2\n",
                                 "«zahlen.txt§numbers.txt»": "1\n2\n3\n"},
                          check=out_eq("a,1", "b,2", "a,b", "6"), requires=("bc",)),
    "comm_compare": dict(files={"«alt.txt§old.txt»": "a\nb\nc\nb\n", "«neu.txt§new.txt»": "c\nb\nd\n"},
                         check=out_eq("a", "d", "b", "c")),
    "column_table": dict(files={"sales.csv": SALES}, requires=("column",),
                         check=lambda r, c: need(r.code == 0 and re.match(r"customer\s+date\s+amount", r.lines[0])
                                                 and r.lines[1].split() == ["acme", "2024-05-01", "120"], r.lines[:3])),
    "tr_squeeze_delete": dict(files={"«eingabe.txt§input.txt»": "a  b1 2\n", "data.csv": "x,y\n"},
                              check=out_eq("a b1 2", "a  b ", "x\ty")),
    "top_words": dict(files={"text.txt": "Der Hund der hund. Katze!\n"},
                      check=lambda r, c: need(r.code == 0 and _counts(r) == {"der": 2, "hund": 2, "katze": 1}
                                              and r.lines[-1].split() == ["1", "katze"], r.lines)),
    # ------------------------------------------------------------------------ jq
    "jq_fields": dict(files={"config.json": CONFIG_JSON}, requires=("jq",), check=out_eq('"demo"', "db.local", "Port: 6543")),
    "jq_array_map": dict(files={"users.json": USERS_JSON}, requires=("jq",),
                         check=lambda r, c: need(r.lines[:3] == ["a@x.org", "b@x.org", "n@x.org"]
                                                 and _json_values("\n".join(r.lines[3:])) == [
                                                     [{"name": "Alice", "email": "a@x.org"}, {"name": "Bob", "email": "b@x.org"},
                                                      {"name": "Anna", "email": "n@x.org"}], [35, 26, 42]], r.out)),
    "jq_select": dict(files={"users.json": USERS_JSON}, requires=("jq",),
                      check=lambda r, c: need(r.lines[:2] == ["Alice", "Anna"]
                                              and [[u["name"] for u in v] for v in _json_values("\n".join(r.lines[2:]))]
                                              == [["Alice", "Anna"], ["Alice"]], r.out)),
    "jq_count": dict(files={"users.json": USERS_JSON}, requires=("jq",), check=out_eq("3", "2", "1")),
    "jq_to_csv": dict(files={"users.json": USERS_JSON}, requires=("jq",),
                      check=out_eq('"Alice","a@x.org",34', '"Bob","b@x.org",25', '"Anna","n@x.org",41',
                                   "Alice\t34", "Bob\t25", "Anna\t41")),
    "jq_modify_file": dict(files={"config.json": CONFIG_JSON}, requires=("jq",),
                           check=lambda r, c: need(r.code == 0 and json.loads(c.read("config.json"))["version"] == "2.0"
                                                   and json.loads(c.read("config.json"))["debug"] is False
                                                   and not c.p("config.json.new").exists(), c.read("config.json"))),
    "jq_shell_variables": dict(files={"users.json": USERS_JSON}, requires=("jq",),
                               check=lambda r, c: need(r.code == 0 and [v if isinstance(v, list) else v["name"]
                                                                        for v in _json_values(r.out)]
                                                       == [c.L("«Anna§Alice»"), ["Alice", "Anna"]], r.out)),
    "jq_group_by": dict(files={"products.json": PRODUCTS_JSON}, requires=("jq",),
                        check=lambda r, c: need(_json_values(r.out) == [[{"category": "furniture", "total": 230},
                                                                          {"category": "office", "total": 7}]], r.out)),
    "jq_build_json": dict(requires=("jq",),
                          check=lambda r, c: need(_json_values(r.out) == [{"user": c.L("«Anna Müller§Jane Doe»"), "count": 3,
                                                                           "tags": ["cli", "test"]}], r.out)),
    "jq_sort_top": dict(files={"products.json": PRODUCTS_JSON}, requires=("jq",),
                        check=lambda r, c: need(_json_values("\n".join(r.lines[:-2])) == [["Desk", "Chair", "Paper"]]
                                                and r.lines[-2:] == ["furniture", "office"], r.out)),
    "jq_validate": dict(requires=("jq",), runs=[
        dict(files_run={"config.json": CONFIG_JSON}, check=out_eq("«gültiges JSON§valid JSON»")),
        dict(files_run={"config.json": '{"a": '}, check=has("«ungültiges JSON§invalid JSON»", where="err")),
        dict(files_run={"config.json": ""}, check=has("«ungültiges JSON§invalid JSON»", where="err"))]),
    "jq_api_response": dict(requires=("jq",),
                            stubs={"curl": "#!/bin/sh\necho '[{\"name\":\"a\",\"stars\":5},{\"name\":\"b\",\"stars\":9}]'\n"},
                            check=out_eq("b\t9", "a\t5")),
})


def _custom_kill_port(c, shell, script, env):
    port = _free_port()
    listener = subprocess.Popen([sys.executable, "-c",
                                 "import socket, time\n"
                                 "s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)\n"
                                 f"s.bind(('127.0.0.1', {port})); s.listen(); time.sleep(60)"])
    try:
        for _ in range(100):
            with socket.socket() as probe:
                if probe.connect_ex(("127.0.0.1", port)) == 0:
                    break
            time.sleep(0.05)
        script.write_text(c.code.replace("8080", str(port)) + "\n")
        p = subprocess.run([shell, str(script)], cwd=c.d, env=env, capture_output=True, text=True, timeout=20)
        assert p.returncode == 0, (p.returncode, p.stderr)
        assert "python" in p.stdout, p.stdout
        listener.wait(timeout=5)
        assert listener.returncode is not None
    finally:
        if listener.poll() is None:
            listener.kill()


def _snapshot_inodes(r, c):
    today = time.strftime("%Y-%m-%d", time.gmtime())
    new, old = c.p(f"snaps/{today}/a.txt"), c.p("snaps/2000-01-01/a.txt")
    need(r.code == 0 and new.exists(), r)
    need(new.stat().st_ino == old.stat().st_ino, "kein Hardlink auf den alten Snapshot")
    need(os.path.realpath(c.p("snaps/latest")) == str(c.p(f"snaps/{today}")), os.path.realpath(c.p("snaps/latest")))


RUN.update({
    # ------------------------------------------------------------------------ system
    "disk_hogs": dict(stubs={"sudo": STUB_SUDO}, tf=sub("-d 1 /", "-d 1 ."),
                      setup="mkdir big small && head -c 2000000 /dev/zero > big/f && echo x > small/f",
                      check=lambda r, c: need(r.code == 0 and {x.split("\t")[1] for x in r.lines[:2]} == {".", "./big"},
                                              r.lines)),
    "setgid_explain": dict(tf=sub("/srv/team", "team"), setup="mkdir team && chmod 2775 team", check=has("rws")),
    "ps_memory": dict(check=lambda r, c: need(r.code == 0 and r.lines[0].split()[:4] == ["PID", "USER", "%MEM", "RSS"]
                                              and len(r.lines) >= 2, r.lines)),
    "port_check_devtcp": dict(runs=[
        dict(tf=sub("example.com/443", "127.0.0.1/{port}"), check=out_eq("«Port 443 ist offen§port 443 is open»")),
        dict(tf=lambda code, c: code.replace("example.com/443", f"127.0.0.1/{_free_port()}"),
             check=out_eq("«Port 443 ist zu oder nicht erreichbar§port 443 is closed or unreachable»"))]),
    "kill_port_process": dict(stubs={"sudo": STUB_SUDO}, custom=_custom_kill_port, requires=("lsof",)),
    "env_permanent": dict(check=all_of(lambda r, c: need(r.lines[-1] == "nano", r.lines),
                                       lambda r, c: need("export EDITOR=nano" in c.read("~/.bashrc"),
                                                         "Eintrag fehlt"))),
    "path_add_once": dict(tf=lambda code, c: code + "\n" + code + '\necho "$PATH" | tr ":" "\\n" | grep -cx "$HOME/.local/bin"',
                          check=out_eq("1")),
    "load_check": [dict(de_locale=de, tf=sub("/proc/loadavg", "loadavg.txt"), runs=[
        dict(files_run={"loadavg.txt": "0.00 0.01 0.05 1/100 1\n"}, check=has("OK: ")),
        dict(files_run={"loadavg.txt": "999.50 1.00 1.00 1/100 1\n"}, check=has("«WARNUNG§WARNING»", code=1))])
        for de in (False, True)],
    "date_math": [dict(check=lambda r, c: need(r.code == 0 and re.fullmatch(r"\d{4}-\d\d-\d\d", r.lines[0])
                                               and r.lines[2] == "2024-02-29" and r.lines[3] == "2023-11-14 22:13:20"
                                               and r.lines[5] == "23", r.lines)),
                  dict(env={"TZ": "Europe/Berlin"}, tf=chain(sub("2024-12-24", "2024-04-01"), sub("2024-12-01", "2024-03-01")),
                       check=lambda r, c: need(r.code == 0 and r.lines[-1] == "31", r.lines))],
    # ------------------------------------------------------------------------ backup
    "rsync_delete_mirror": dict(
        requires=("rsync",), tf=sub("/mnt/backup", "{d}/mnt/backup"),
        setup="mkdir -p «daten§data» mnt/backup/«daten§data» && echo a > «daten§data»/a && echo old > mnt/backup/«daten§data»/old.txt",
        check=all_of(has("old.txt"), exists("mnt/backup/«daten§data»/old.txt"), missing("mnt/backup/«daten§data»/a"))),
    "rsync_mirror_apply": dict(
        requires=("rsync",), tf=sub("/mnt/backup", "{d}/mnt/backup"),
        setup="mkdir -p «daten§data» mnt/backup/«daten§data» && echo a > «daten§data»/a && echo b > «daten§data»/b "
              "&& echo old > mnt/backup/«daten§data»/old.txt",
        check=all_of(has("old.txt"), exists("mnt/backup/«daten§data»/a", "mnt/backup/«daten§data»/b"),
                     missing("mnt/backup/«daten§data»/old.txt"),
                     lambda r, c: need(list(c.d.glob(c.L("mnt/backup/«geloescht§deleted»_*/old.txt"))), "Sicherung fehlt"))),
    "tar_exclude_verify": dict(
        setup="mkdir -p «projekt§project»/cache && echo a > «projekt§project»/a.txt && echo t > «projekt§project»/x.tmp "
              "&& echo c > «projekt§project»/cache/c",
        check=all_of(has("«Archiv ist in Ordnung§archive is OK»"), lambda r, c: _tar_listing_ok(c))),
    "tar_verify": [
        dict(setup="mkdir d && echo a > d/a && tar -czf «sicherung.tar.gz§backup.tar.gz» d",
             check=has("«Archiv ist in Ordnung§archive is OK»")),
        dict(files={"«sicherung.tar.gz§backup.tar.gz»": b"kaputt"},
             check=lambda r, c: need(r.code != 0 and c.L("«Archiv ist in Ordnung§archive is OK»") not in r.out, r)),
    ],
    "backup_keep_last": [
        dict(setup="mkdir backups && for i in 01 02 03 04 05 06 07 08 09 10; do touch backups/backup_2024-01-$i.tar.gz; done",
             args=["backups", "7"],
             check=all_of(has("«Behalten:§Kept:» 7"), lambda r, c: need(
                 sorted(p.name for p in c.p("backups").iterdir())
                 == [f"backup_2024-01-{i:02d}.tar.gz" for i in range(4, 11)], list(c.p("backups").iterdir())))),
        dict(setup="mkdir backups && touch backups/backup_2024-01-01.tar.gz backups/backup_2024-01-02.tar.gz",
             args=["backups", "7"], check=all_of(has("«Behalten:§Kept:» 2"), exists("backups/backup_2024-01-01.tar.gz"))),
    ],
    "rsync_snapshots": [
        dict(requires=("rsync",), setup="mkdir src && echo a > src/a.txt", args=["src", "snaps"],
             check=lambda r, c: need(r.code == 0 and c.p(f"snaps/{time.strftime('%Y-%m-%d', time.gmtime())}/a.txt").exists()
                                     and c.p("snaps/latest/a.txt").exists(), r)),
        dict(requires=("rsync",), args=["src", "snaps"], check=_snapshot_inodes,
             setup="mkdir -p src snaps/2000-01-01 && echo a > src/a.txt && cp -a src/a.txt snaps/2000-01-01/a.txt "
                   "&& ln -s \"$PWD/snaps/2000-01-01\" snaps/latest"),
    ],
    "backup_robust": [
        dict(setup="mkdir -p src dest && echo hi > src/f.txt && touch -d '30 days ago' dest/backup_2000-01-01_000000.tar.gz",
             args=["src", "dest", "14"],
             check=all_of(ok, missing("dest/backup_2000-01-01_000000.tar.gz"),
                          lambda r, c: need(len(list(c.p("dest").glob("backup_*.tar.gz"))) == 1, "neues Archiv fehlt"),
                          lambda r, c: need(not list(c.p("dest").glob("*.part")), "Teildatei übrig"),
                          lambda r, c: need(subprocess.run(["tar", "-tzf", str(next(c.p("dest").glob("backup_*.tar.gz")))],
                                                           capture_output=True, text=True).stdout.split() == ["src/", "src/f.txt"],
                                            "Archivinhalt falsch"),
                          lambda r, c: need(all(c.L(x) in c.read("dest/backup.log") for x in
                                                ("«Fertig:§Done:»", "«Gelöscht:§Deleted:»", "«Start:§Start:»")),
                                            c.read("dest/backup.log")))),
        # tar schreibt einen Teil und scheitert: kein backup_*.tar.gz, Fehler mit Zeilennummer im Log
        dict(setup="mkdir -p src dest && echo hi > src/f.txt", args=["src", "dest", "14"],
             stubs={"tar": '#!/bin/sh\nwhile [ $# -gt 0 ]; do [ "$1" = -czf ] && echo kaputt > "$2"; shift; done\nexit 2\n'},
             check=all_of(lambda r, c: need(r.code != 0, r.code),
                          lambda r, c: need(not list(c.p("dest").glob("backup_*.tar.gz")), "kaputtes Archiv unter echtem Namen"),
                          lambda r, c: need(c.L("«FEHLER in Zeile§ERROR on line»") in c.read("dest/backup.log"),
                                            c.read("dest/backup.log")))),
    ],
    "tar_restore_single": dict(
        setup="mkdir «projekt§project» && echo '[db]' > «projekt§project»/config.ini && echo x > «projekt§project»/other "
              "&& tar -czf backup.tar.gz «projekt§project» && rm -r «projekt§project»",
        check=all_of(has("«projekt§project»/config.ini"), file_eq("restore/«projekt§project»/config.ini", "[db]\n"),
                     missing("restore/«projekt§project»/other"))),
    "backup_checksums": dict(files={"backup_1.tar.gz": "x", "backup_2.tar.gz": "y"},
                             setup="sha256sum backup_*.tar.gz > SHA256SUMS",
                             check=out_eq("backup_1.tar.gz: OK", "backup_2.tar.gz: OK")),
    "checksum_create": dict(files={"backup_1.tar.gz": "x", "backup_2.tar.gz": "y"},
                            check=all_of(out_eq("backup_1.tar.gz: OK", "backup_2.tar.gz: OK"), exists("SHA256SUMS"))),
    # ------------------------------------------------------------------------ netzwerk (lokaler HTTP-Server)
    "curl_auth_headers": dict(tf=sub("https://api.example.com", "{url}"), env={"API_TOKEN": "geheim123"},
                              check=lambda r, c: need(r.code == 0 and json.loads(r.out) == {
                                  "auth": "Bearer geheim123", "accept": "application/json"}, r.out)),
    "curl_status_and_body": dict(runs=[
        dict(args=[lambda c: c.url + "/ok"], check=out_eq('OK (200): {"status":"ok"}')),
        dict(args=[lambda c: c.url + "/fail"], check=has("«Fehler§Error» 500: boom", code=1, where="err")),
        dict(args=[lambda c: f"http://127.0.0.1:{_free_port()}/x"],
             check=has("«Keine Verbindung§No connection»", code=2, where="err"))]),
    "curl_post_json_file": dict(tf=sub("https://api.example.com", "{url}"), files={"payload.json": '{"a": 1}'},
                                check=lambda r, c: need(r.code == 0 and _json_values(r.out) == [{"a": 1}], r.out)),
    "curl_post_json_vars": dict(tf=sub("https://api.example.com", "{url}"), requires=("jq",),
                                check=lambda r, c: need(r.code == 0 and _json_values(r.out) == [
                                    {"name": c.L("«Tastatur§keyboard»"), "qty": 2}], r.out)),
    "retry_backoff": [
        dict(stubs={"sleep": "#!/bin/sh\nexit 0\n"},
             tf=lambda code, c: code.replace("https://api.example.com/health", f"{c.url}/flaky?{uuid.uuid4().hex}"),
             check=lambda r, c: need(r.code == 0 and r.err.count(c.L("«fehlgeschlagen§failed»")) == 2
                                     and "2s" in r.err, r)),
        dict(stubs={"sleep": "#!/bin/sh\nexit 0\n"}, tf=sub("https://api.example.com/health", "{url}/fail"),
             check=has("«Aufgegeben nach 5 Versuchen:§Giving up after 5 attempts:»", "8s", code=1, where="err")),
    ],
    "curl_timing": dict(tf=sub("https://example.com", "{url}/ok"),
                        check=lambda r, c: need(r.code == 0 and [x.split(":")[0] for x in r.lines]
                                                == ["dns", "connect", "ttfb", "total"], r.lines)),
    "curl_download_resume": dict(tf=sub("https://example.com/ubuntu.iso", "{url}/files/big.bin"),
                                 # Nullbytes statt der echten ersten 1000 Bytes: nur ein Fortsetzen ergibt dieses Ergebnis
                                 files={"ubuntu.iso": b"\0" * 1000},
                                 check=lambda r, c: need(r.code == 0 and c.p("ubuntu.iso").read_bytes()
                                                         == b"\0" * 1000 + BIG[1000:], r)),
})


def _tar_listing_ok(c):
    archives = list(c.d.glob(c.L("«sicherung§backup»_*.tar.gz")))
    need(len(archives) == 1, archives)
    names = subprocess.run(["tar", "-tzf", str(archives[0])], capture_output=True, text=True).stdout.split()
    proj = c.L("«projekt§project»")
    need(f"{proj}/a.txt" in names and not any("x.tmp" in n or "cache/c" in n for n in names), names)


def _mode(c, rel):
    return stat.S_IMODE(c.p(rel).stat().st_mode)


def _custom_ssl(c, shell, script, env):
    port = _free_port()
    subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "30", "-subj", "/CN=localhost",
                    "-keyout", str(c.d / "key.pem"), "-out", str(c.d / "cert.pem")], capture_output=True, check=True)
    srv = subprocess.Popen(["openssl", "s_server", "-accept", str(port), "-cert", str(c.d / "cert.pem"),
                            "-key", str(c.d / "key.pem"), "-www", "-quiet"], stdin=subprocess.DEVNULL,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(100):
            with socket.socket() as probe:
                if probe.connect_ex(("127.0.0.1", port)) == 0:
                    break
            time.sleep(0.05)
        script.write_text(c.code.replace(":443", f":{port}") + "\n")
        p = subprocess.run([shell, str(script), "localhost", "14"], cwd=c.d, env=env, capture_output=True, text=True,
                           timeout=30)
        assert p.returncode == 0 and re.search(r"OK: localhost .*(29|30)", p.stdout), (p.returncode, p.stdout, p.stderr)
        p = subprocess.run([shell, str(script), "localhost", "40"], cwd=c.d, env=env, capture_output=True, text=True,
                           timeout=30)
        assert p.returncode == 1 and c.L("«WARNUNG§WARNING»") in p.stdout, (p.returncode, p.stdout)
    finally:
        srv.kill()
        srv.wait()


def _lines_of(rel, n):
    return lambda r, c: need(len(c.read(rel).splitlines()) == n, rel, c.read(rel))


RUN.update({
    # ------------------------------------------------------------------------ fehlersuche
    "debug_trace": [
        dict(files={"«skript.sh§script.sh»": 'x=1\necho "x=$x"\n'}, check=has("+ echo x=1", where="err")),
        dict(block=1, tf=append('x=1\necho "x=$x"'), check=has("+ task.sh:4: echo x=1", where="err")),
    ],
    "debug_trace/f0": dict(files={"«daten§data»/a.txt": "a\n"},
                           check=all_of(has("+ ls -l", where="err"), has("a.txt"))),
    "syntax_check_tools": dict(files={"«skript.sh§script.sh»": "echo ok\n"}, check=lambda r, c: need(
        r.lines[0] == c.L("«Syntax ok§syntax ok»"), r.lines)),
    "compare_operators": dict(check=out_eq("«Text gleich§strings equal»", "«passt auf das Muster *.txt§matches the pattern *.txt»",
                                           "«passt auf den regulären Ausdruck§matches the regex»",
                                           "«Text gleich (POSIX)§strings equal (POSIX)»", "«Zahl gleich 5§number equals 5»",
                                           "«Zahl gleich 5 (Arithmetik)§number equals 5 (arithmetic)»")),
    "fix_unquoted_spaces": [
        dict(src="broken", setup="mkdir backup && touch 'my photo.jpg'", args=["my photo.jpg"],
             check=all_of(has("binary operator expected", code=None, where="err"), missing("backup/my photo.jpg"))),
        dict(setup="touch 'my photo.jpg'", args=["my photo.jpg"], check=all_of(ok, exists("backup/my photo.jpg"))),
    ],
    "fix_assignment_spaces": [
        dict(src="broken", check=has("name: command not found", code=None, where="err")),
        dict(check=out_eq("«Hallo Welt§Hello world»")),
    ],
    "fix_bracket_spaces": [
        dict(src="broken", check=has("[3: command not found", code=None, where="err")),
        dict(check=out_eq("«mehr als zwei§more than two»")),
    ],
    "fix_gt_redirect": [
        dict(src="broken", check=all_of(out_eq("«größer als 10§greater than 10»"), exists("10"))),
        dict(check=all_of(out_eq(), missing("10"))),
    ],
    "fix_string_less_than": [
        dict(src="broken", check=out_eq("10 «ist kleiner als§is less than» 9")),
        dict(check=out_eq("10 «ist nicht kleiner als§is not less than» 9")),
    ],
    "fix_and_in_brackets": [
        dict(src="broken", check=all_of(has("missing `]'", code=None, where="err"), lambda r, c: need(r.out == "", r.out))),
        dict(check=out_eq("«beide positiv§both positive»")),
    ],
    "fix_pipe_subshell": [
        dict(src="broken", files={"«namen.txt§names.txt»": "Anna\nBen\n"},
             check=lambda r, c: need(r.lines[-1] == c.L("«Anzahl:§Count:» 0"), r.lines)),
        dict(files={"«namen.txt§names.txt»": "Anna\nBen\n"},
             check=out_eq("«Hallo§Hello», Anna", "«Hallo§Hello», Ben", "«Anzahl:§Count:» 2")),
    ],
    "fix_for_ls": [
        dict(src="broken", setup="mkdir «sicherung§backup» && touch a.jpg 'my photo.jpg'",
             check=all_of(exists("«sicherung§backup»/a.jpg"), missing("«sicherung§backup»/my photo.jpg"))),
        dict(setup="touch a.jpg 'my photo.jpg'", check=all_of(ok, exists("«sicherung§backup»/a.jpg",
                                                                          "«sicherung§backup»/my photo.jpg"))),
        dict(check=all_of(out_eq(), exists("«sicherung§backup»"))),
    ],
    # das fehlerhafte Skript wird hier bewusst NICHT ausgeführt (es löscht im aktuellen Ordner)
    "fix_cd_without_check": [
        dict(tf=sub("/var/www/«alte-seite§old-site»", "{d}/site"), setup="touch keep.txt",
             check=all_of(code_is(1), exists("keep.txt"))),
        dict(tf=sub("/var/www/«alte-seite§old-site»", "{d}/site"),
             setup="mkdir -p site/cache && touch site/cache/a site/cache/-b keep.txt",
             check=all_of(ok, exists("keep.txt", "site/cache"), missing("site/cache/a", "site/cache/-b"))),
    ],
    # das fehlerhafte Skript wird hier bewusst NICHT ausgeführt (rm -rf /*)
    "fix_rm_empty_variable": [
        dict(unset=("BUILD_DIR",), setup="touch keep.txt",
             check=all_of(has("BUILD_DIR", code=None, where="err"), lambda r, c: need(r.code != 0, r.code),
                          exists("keep.txt"))),
        dict(env={"BUILD_DIR": "{d}/build"}, setup="mkdir -p build/sub && touch build/a build/sub/b keep.txt",
             check=all_of(ok, exists("build", "keep.txt"), missing("build/a", "build/sub"))),
    ],
    "fix_heredoc_eof": [
        dict(src="broken", check=all_of(code_is(2), has("unexpected end of file", code=2, where="err"))),
        dict(check=all_of(ok, file_eq("config.txt", "port=8080\n"))),
    ],
    "fix_missing_then": [
        dict(src="broken", files={"config.txt": ""}, check=has("unexpected token `fi'", code=2, where="err")),
        dict(files={"config.txt": ""}, check=out_eq("«Konfiguration gefunden§config found»")),
    ],
    "fix_float_compare": [
        dict(src="broken", files={"temp.txt": "23.5\n"}, check=has("integer expression expected", code=None, where="err")),
        dict(runs=[dict(files_run={"temp.txt": "23.5\n"}, check=out_eq("OK: 23.5")),
                   dict(files_run={"temp.txt": "26.1\n"}, check=out_eq("«Zu warm:§Too warm:» 26.1"))]),
    ],
    "fix_leading_zero": [
        dict(src="broken", stubs={"date": '#!/bin/sh\n[ "$1" = "+%m" ] && { echo 09; exit 0; }\nexec /bin/date "$@"\n'},
             check=has("value too great for base", code=None, where="err")),
        dict(stubs={"date": '#!/bin/sh\n[ "$1" = "+%m" ] && { echo 09; exit 0; }\nexec /bin/date "$@"\n'},
             check=out_eq("«Nächster Monat:§Next month:» 10")),
        dict(stubs={"date": '#!/bin/sh\n[ "$1" = "+%m" ] && { echo 12; exit 0; }\nexec /bin/date "$@"\n'},
             check=out_eq("«Nächster Monat:§Next month:» 1")),
    ],
    "fix_single_quotes_variable": [
        dict(src="broken", files={"«brief.txt§letter.txt»": "Dear NAME\n"},
             check=all_of(out_eq("«Hallo§Hello» $name"), file_eq("«brief.txt§letter.txt»", "Dear $name\n"))),
        dict(files={"«brief.txt§letter.txt»": "Dear NAME\n"},
             check=all_of(out_eq("«Hallo§Hello» «Anna§Alice»"), file_eq("«brief.txt§letter.txt»", "Dear «Anna§Alice»\n"),
                          file_eq("«brief.txt§letter.txt».bak", "Dear NAME\n"))),
    ],
    "fix_while_read_ssh": [
        dict(src="broken", files={"hosts.txt": "h1\nh2\n# kommentar\nh3\n"},
             stubs={"ssh": '#!/bin/sh\nif [ "$1" = -n ]; then shift; else cat > /dev/null; fi\necho "up: $1"\n'},
             check=out_eq("up: h1")),
        dict(files={"hosts.txt": "h1\nh2\n# kommentar\n\nh3\n"},
             stubs={"ssh": '#!/bin/sh\nif [ "$1" = -n ]; then shift; else cat > /dev/null; fi\necho "up: $1"\n'},
             check=out_eq("up: h1", "up: h2", "up: h3")),
    ],
    "fix_find_unquoted_pattern": [
        dict(src="broken", files={"a.txt": "", "b.txt": "", "sub/c.txt": ""},
             check=has("paths must precede expression", code=None, where="err")),
        dict(files={"a.txt": "", "b.txt": "", "sub/c.txt": "", "d.md": ""},
             check=lambda r, c: need(r.code == 0 and sorted(r.lines) == ["./a.txt", "./b.txt", "./sub/c.txt"], r.lines)),
    ],
    "fix_crlf_error": dict(files={"«skript.sh§script.sh»": b"#!/bin/bash\r\necho hi\r\n"},
                           check=all_of(has("CRLF"), lambda r, c: need(b"\r" not in c.p("«skript.sh§script.sh»").read_bytes(),
                                                                      "\\r noch da"),
                                        lambda r, c: need(not c.p("~/.gitconfig").exists(), "git-Einstellung geändert"))),
    "fix_ssh_key_permissions": dict(
        setup="mkdir -p ~/.ssh && touch ~/.ssh/id_ed25519 ~/.ssh/id_ed25519.pub && chmod 755 ~/.ssh "
              "&& chmod 644 ~/.ssh/id_ed25519 ~/.ssh/id_ed25519.pub",
        check=lambda r, c: need((_mode(c, "~/.ssh"), _mode(c, "~/.ssh/id_ed25519"),
                                 _mode(c, "~/.ssh/id_ed25519.pub")) == (0o700, 0o600, 0o644), "Rechte falsch")),
    "fix_glob_no_match": [
        dict(src="broken", check=has("No such file or directory", code=None, where="err")),
        dict(check=out_eq("«Keine CSV-Dateien gefunden.§No CSV files found.»")),
        dict(files={"a.csv": "1\n2\n", "b c.csv": "x\n"}, check=out_eq("2 a.csv", "1 b c.csv")),
    ],
    "fix_string_concat_math": [
        dict(src="broken", check=out_eq("«Summe:§Sum:» 0+3+4+5")),
        dict(check=out_eq("«Summe:§Sum:» 12")),
    ],
    # ------------------------------------------------------------------------ posix_zsh (sh-Blöcke laufen mit dash)
    "posix_replacements": dict(check=out_eq("«Archiv§archive»", "«gleich§equal»", "a\tb", "1", "2")),
    "bash_vs_sh": dict(files={"«skript.sh§script.sh»": '#!/bin/bash\narr=(1 2)\necho "${#arr[@]}"\n'},
                       check=all_of(lambda r, c: need(r.code == 0 and r.lines[0] == "#!/bin/bash" and r.lines[-1] == "2",
                                                      r.lines),
                                    lambda r, c: need(not which("dash") or subprocess.run(
                                        [which("dash"), c.L("«skript.sh§script.sh»")], cwd=c.d,
                                        capture_output=True).returncode != 0, "dash sollte scheitern"))),
    "posix_portable_script": dict(setup="mkdir docs empty && touch docs/a.txt docs/b.txt docs/c.md", runs=[
        dict(args=["docs"], check=out_eq("2 «Dateien mit .txt§files with .txt»")),
        dict(args=["-v", "-e", "md", "docs"], check=out_eq("docs/c.md", "1 «Dateien mit .md§files with .md»")),
        dict(args=["empty"], check=out_eq("0 «Dateien mit .txt§files with .txt»")),
        dict(args=["-h"], check=has("«Benutzung§Usage»", where="err")),
        dict(args=[], check=code_is(2)),
        dict(args=["-x", "docs"], check=code_is(2))]),
    "posix_string_tests": dict(check=out_eq("«verschlüsselt§encrypted»", "«enthält example§contains example»",
                                            "example.com")),
    "posix_argument_list": dict(check=out_eq("«Anzahl:§Count:» 3", "[«eins zwei§one two»]", "[«drei§three»]",
                                             "[«vier§four»]")),
    "zsh_differences": dict(check=out_eq("b", "«eins§one»", "«zwei§two»")),
    "zshrc_config": dict(check=lambda r, c: need(r.code == 0 and c.read("~/.zshrc").splitlines() == [
        'export PATH="$HOME/.local/bin:$PATH"', "alias ll='ls -lah'"], r)),
    "zsh_alias": dict(check=lambda r, c: need(r.code == 0 and c.read("~/.zshrc").splitlines() == ["alias ll='ls -lah'"], r)),
    "zsh_path": dict(check=lambda r, c: need(r.code == 0 and c.read("~/.zshrc").splitlines() == [
        'export PATH="$HOME/.local/bin:$PATH"'], r)),
    "zsh_files": dict(setup="touch ~/.zshrc ~/.zprofile ~/.bashrc",
                      check=lambda r, c: need(r.code == 0 and sorted(x.rsplit("/", 1)[1] for x in r.lines)
                                              == [".zprofile", ".zshrc"], r)),
    # ------------------------------------------------------------------------ einzeiler
    "count_by_extension": dict(files={"a.txt": "", "b.txt": "", "c.md": "", "dir.d/noext": "", "d.TXT": ""},
                               check=lambda r, c: need(r.code == 0 and _counts(r) == {"txt": 2, "md": 1, "TXT": 1}, r.lines)),
    "duplicate_files": dict(files={"a": "same\n", "sub/b": "same\n", "c": "other\n"},
                            check=lambda r, c: need(r.code == 0 and {x.split()[-1] for x in r.lines if x}
                                                    == {"./a", "./sub/b"}, r.lines)),
    "bulk_rename_numbered": dict(files={"b.jpg": "b", "a b.jpg": "a"}, runs=[
        dict(check=all_of(out_eq("mv -n -- a b.jpg «urlaub§holiday»_001.jpg", "mv -n -- b.jpg «urlaub§holiday»_002.jpg"),
                          exists("b.jpg", "a b.jpg"))),
        dict(tf=lambda code, c: need("echo mv" in code) and code.replace("echo mv", "mv"),
             check=all_of(ok, file_eq("«urlaub§holiday»_001.jpg", "a"), file_eq("«urlaub§holiday»_002.jpg", "b"),
                          missing("b.jpg", "a b.jpg")))]),
    "images_convert": dict(requires=("convert",),
                           setup="convert -size 20x10 xc:red a.png && convert -size 8x8 xc:blue 'b c.png'",
                           check=lambda r, c: need(r.code == 0 and all(
                               c.p(x).read_bytes()[:2] == b"\xff\xd8" for x in ("a.jpg", "b c.jpg")), r)),
    "recent_files": dict(setup="touch -d '2 hours ago' old.txt && touch new.txt",
                         check=lambda r, c: need(r.code == 0 and len(r.lines) == 1 and r.lines[0].endswith("  ./new.txt"),
                                                 r.lines)),
    "random_password": dict(check=lambda r, c: need(len(r.lines) == 1 and re.fullmatch(r"[A-Za-z0-9]{20}", r.lines[0]),
                                                    r.lines)),
    "files_per_directory": dict(files={"a/1": "", "a/2": "", "a/3": "", "b/1": ""},
                                check=lambda r, c: need(r.lines[0].split() == ["3", "./a"], r.lines)),
    "compare_directories": dict(setup="mkdir «ordner1§dir1» «ordner2§dir2» && echo 1 > «ordner1§dir1»/a && echo 2 > "
                                      "«ordner2§dir2»/a && echo b > «ordner1§dir1»/b",
                                check=has("differ", "Only in", code=1)),
    "history_top_commands": dict(files={"~/.bash_history": "ls -l\ncd x\nls\ngit status\nls -a\n"},
                                 check=lambda r, c: need(r.lines[0].split() == ["3", "ls"], r.lines)),
    "log_size_by_ext": dict(setup="mkdir sub && head -c 1048576 /dev/zero > a.log && head -c 524288 /dev/zero > sub/b.log "
                                  "&& head -c 99999 /dev/zero > c.txt",
                            check=out_eq("1.5 MiB")),
    "extract_urls": dict(files={"«seite.html§page.html»": '<a href="https://example.com/a">x</a> http://test.org/b?x=1\n'
                                                         '<img src="https://example.com/a"> mailto:x@y.z\n'},
                         check=out_eq("http://test.org/b?x=1", "https://example.com/a")),
    "count_code_lines": dict(files={"a.py": "1\n2\n3\n", ".venv/x.py": "x\n" * 100, ".git/y.py": "x\n", "sub/b.py": "1\n2\n",
                                    "c.txt": "x\n"},
                             check=out_eq("5")),
})

RUN.update({
    # ------------------------------------------------------------------------ weitere Nachfragen
    "awk_group_sum/f0": [dict(files={"sales.csv": SALES}, check=out_eq("initech,200.25", "acme,150.00", "globex,80.50")),
                         dict(files={"sales.csv": "c,d,a\nZed Ltd,1,5\nacme,2,40\nBig Corp,3,12.5\n"},
                              check=out_eq("acme,40.00", "Big Corp,12.50", "Zed Ltd,5.00")),
                         dict(de_locale=True, files={"sales.csv": SALES},
                              check=out_eq("initech,200.25", "acme,150.00", "globex,80.50"))],
    "grep_extract_ips/f0": dict(files={"access.log": ACCESS_LOG},
                                check=lambda r, c: need([x.split() for x in r.lines] == [
                                    ["4", "10.0.0.1"], ["2", "10.0.0.2"], ["1", "192.168.1.7"]], r.lines)),
    "jq_fields/f0": dict(files={"config.json": CONFIG_JSON}, requires=("jq",),
                         check=lambda r, c: need(_json_values("\n".join(r.lines[:-5])) == [["database", "debug", "name",
                                                                                            "version"]]
                                                 and r.lines[-5:] == ["name", "version", "debug", "database.host",
                                                                      "database.port"], r.lines)),
    "count_by_extension/f0": dict(files={"a.txt": "", "b.TXT": "", "c.Txt": "", "d.md": ""},
                                  check=lambda r, c: need(_counts(r) == {"txt": 3, "md": 1}, r.lines)),
    "recent_files/f0": dict(setup="touch -d '10 days ago' old.txt && touch -d '2 days ago' new.txt",
                            check=lambda r, c: need(len(r.lines) == 1 and r.lines[0].endswith("  ./new.txt"), r.lines)),
    "trap_err_lineno/f0": dict(tf=append("check() {\n    false\n}\ncheck"),
                               check=lambda r, c: need(c.L("«Fehler in§Error in» check («Zeile§line» 4): false") in r.err,
                                                       r.err)),
    "fix_unquoted_spaces/f0": dict(requires=("shellcheck",),
                                   files={"«skript.sh§script.sh»": "#!/bin/bash\nfile=$1\ncp $file backup/\n"},
                                   check=has("SC2086", code=1)),
    "tar_restore_single/f0": dict(tf=sub("/tmp/restore", "restore_all"),
                                  setup="mkdir p && echo x > p/a && tar -czf backup.tar.gz p && rm -r p",
                                  check=all_of(ok, file_eq("restore_all/p/a", "x\n"))),
    "env_file_loader/f0": dict(files={".env": 'A=1\nB="zwei Wörter"\n'},
                               tf=append('bash -c \'echo "$A|$B"\''), check=out_eq("1|zwei Wörter")),
})


_STUB_SYSTEMCTL = '#!/bin/sh\necho "systemctl $*" >> @D@/systemctl.log\n'
_DEPLOY_SETUP = ("git init -q repo && printf '#!/bin/sh\\necho built > built.txt\\n' > repo/build.sh && chmod +x repo/build.sh "
                 "&& git -C repo add . && git -C repo commit -qm init && mkdir -p srv/releases "
                 "&& for i in 1 2 3 4 5; do mkdir srv/releases/2020010100000$i; done")


def _chk_deploy(r, c):
    need(r.code == 0, r)
    rel = sorted(p.name for p in c.p("srv/releases").iterdir())
    need(len(rel) == 5 and "20200101000001" not in rel and not rel[-1].startswith("2020"), rel)
    need(os.path.realpath(c.p("srv/current")) == str(c.p(f"srv/releases/{rel[-1]}")), os.path.realpath(c.p("srv/current")))
    need(c.p("srv/current/built.txt").exists(), "build.sh lief nicht")
    need("systemctl restart app.service" in c.read("systemctl.log"), "kein Neustart")


def _chk_scaffold_pytest(r, c):
    """Die erzeugten Tests müssen mit pytest im Projektordner durchlaufen (falls pytest vorhanden ist)."""
    if subprocess.run([sys.executable, "-c", "import pytest"], capture_output=True).returncode != 0:
        SKIPPED.append(("pytest im erzeugten Projekt", "pytest nicht installiert"))
        return
    p = subprocess.run([sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider"], cwd=c.p("demo"),
                       capture_output=True, text=True, timeout=60)
    need(p.returncode == 0 and "1 passed" in p.stdout, p.stdout[-500:], p.stderr[-300:])


def _chk_todo(*expected, code=0):
    return lambda r, c: need(r.code == code and r.lines == [c.L(x) for x in expected], r)


RUN.update({
    # ------------------------------------------------------------------------ skripte
    "deploy_symlink": dict(setup=_DEPLOY_SETUP, env={"REPO": "{d}/repo", "BASE": "{d}/srv"},
                           stubs={"sudo": STUB_SUDO, "systemctl": _STUB_SYSTEMCTL}, check=_chk_deploy),
    "deploy_symlink/f0": [
        dict(tf=sub("/srv/app", "{d}/srv/app"), stubs={"sudo": STUB_SUDO, "systemctl": _STUB_SYSTEMCTL},
             setup="mkdir -p srv/app/releases/20240101000000 srv/app/releases/20240102000000 "
                   "&& ln -s \"$PWD/srv/app/releases/20240102000000\" srv/app/current",
             check=lambda r, c: need(r.code == 0 and os.path.realpath(c.p("srv/app/current"))
                                     == str(c.p("srv/app/releases/20240101000000"))
                                     and "systemctl restart app.service" in c.read("systemctl.log"), r)),
        # ein neueres, fehlgeschlagenes Release (nicht aktiv) darf das Rollback nicht stören
        dict(tf=sub("/srv/app", "{d}/srv/app"), stubs={"sudo": STUB_SUDO, "systemctl": _STUB_SYSTEMCTL},
             setup="mkdir -p srv/app/releases/20240101000000 srv/app/releases/20240102000000 "
                   "srv/app/releases/20240103000000 && ln -s \"$PWD/srv/app/releases/20240102000000\" srv/app/current",
             check=lambda r, c: need(r.code == 0 and os.path.realpath(c.p("srv/app/current"))
                                     == str(c.p("srv/app/releases/20240101000000")), r)),
        # schon beim ältesten Release: Fehler, current bleibt
        dict(tf=sub("/srv/app", "{d}/srv/app"), stubs={"sudo": STUB_SUDO, "systemctl": _STUB_SYSTEMCTL},
             setup="mkdir -p srv/app/releases/20240101000000 srv/app/releases/20240102000000 "
                   "&& ln -s \"$PWD/srv/app/releases/20240101000000\" srv/app/current",
             check=lambda r, c: need(r.code == 1 and os.path.realpath(c.p("srv/app/current"))
                                     == str(c.p("srv/app/releases/20240101000000"))
                                     and not c.p("systemctl.log").exists(), r)),
    ],
    "healthcheck": [
        dict(stubs={"systemctl": "#!/bin/sh\nexit 0\n"}, args=[lambda c: c.url + "/health", "x.service"],
             check=all_of(has("OK     HTTP", "OK     «Dienst§service» x.service", code=None),
                          lambda r, c: need(r.code in ((0, 1) if c.L("«KRIT§CRIT»") not in r.out else (2,)), r))),
        dict(stubs={"systemctl": "#!/bin/sh\nexit 3\n"}, args=[lambda c: c.url + "/health", "x.service"],
             check=has("x.service «läuft nicht§is not running»", code=2)),
        dict(stubs={"systemctl": "#!/bin/sh\nexit 0\n"}, args=[lambda c: f"http://127.0.0.1:{_free_port()}/", "x.service"],
             check=has("(«Status§status» 000)", code=2)),
    ],
    "sync_folders": dict(
        requires=("rsync",),
        setup="mkdir -p src/.git dest && echo a > src/a && echo x > src/.git/x && echo t > src/y.tmp && echo old > dest/old",
        runs=[dict(args=["src", "dest"], stdin="n\n",
                   check=all_of(has("«Abgebrochen, nichts geändert.§Cancelled, nothing changed.»"), exists("dest/old"),
                                missing("dest/a"))),
              dict(args=["src", "dest"], stdin="«j§y»\n",
                   check=all_of(has("«Synchronisiert.§Synced.»"), exists("dest/a"),
                                missing("dest/old", "dest/.git", "dest/y.tmp")))]),
    "log_report": dict(files={"access.log": ACCESS_LOG}, args=["access.log"],
                       check=lambda r, c: need(r.code == 0 and r.lines[0] == c.L("== «Anfragen gesamt§Total requests»: 7")
                                               and r.lines[3].split() == ["4", "10.0.0.1"]
                                               and r.lines[-2].split() == ["2", "/a"]
                                               and r.lines[-1].split() == ["1", "/missing"], r.lines)),
    "python_scaffold": dict(runs=[
        dict(args=["demo"], check=all_of(ok, exists("demo/src/demo/__init__.py", "demo/tests/test_main.py", "demo/.gitignore",
                                                    "demo/README.md", "demo/.git"),
                                         lambda r, c: need(subprocess.run(
                                             [sys.executable, "-c", "import sys; sys.path.insert(0, 'demo/src'); "
                                              "from demo.main import main; main()"], cwd=c.d, capture_output=True,
                                             text=True).stdout == "Hello\n", "main.py falsch"),
                                         lambda r, c: need("from demo.main import main" in c.read("demo/tests/test_main.py"),
                                                           "Test-Import falsch"),
                                         lambda r, c: need('pythonpath = ["src"]' in c.read("demo/pyproject.toml")
                                                           and 'name = "demo"' in c.read("demo/pyproject.toml"),
                                                           c.read("demo/pyproject.toml")),
                                         _chk_scaffold_pytest)),
        dict(args=["demo"], check=code_is(1)),
        dict(args=["Bad-Name"], check=code_is(2))]),
    "select_file_menu": dict(files={"a.txt": "1\n2\n3\n", "b.txt": "x\n"}, runs=[
        dict(stdin="2\n2\n4\n", check=lambda r, c: need(r.code == 0 and r.lines == ["1"], r)),
        dict(stdin="9\n1\n3\n4\n", check=all_of(has("«Ungültige Auswahl, bitte erneut.§Invalid choice, try again.»",
                                                    "«Kopie:§Copy:» a.txt.bak"), file_eq("a.txt.bak", "1\n2\n3\n"))),
        dict(stdin="", check=code_is(1))]),
    "progress_bar": dict(files={"a.log": "a\n", "b.log": "b\n", "c.log": "c\n"},
                         check=all_of(has("] 100% (3/3)", "]  33% (1/3)"), exists("a.log"), missing("a.log.gz"))),
    "spinner": dict(tf=sub("sleep 3 &", "sleep 1 &"), check=has("«Fertig (Exit-Code 0)§Done (exit code 0)»")),
    "csv_validate": dict(runs=[
        dict(files_run={"good.csv": "a,b,c\nx,y,1\nz,w,-2.5\n"}, args=["good.csv"], check=out_eq("«Alles in Ordnung§All good»")),
        dict(files_run={"bad.csv": "a,b,c\nx,y\nz,w,abc\nq,r,3\n"}, args=["bad.csv"],
             check=lambda r, c: need(r.code == 1 and r.lines == [
                 c.L("«Zeile 2: 2 statt 3 Spalten§line 2: 2 instead of 3 columns»"),
                 c.L('«Zeile 3: "abc" ist keine Zahl§line 3: "abc" is not a number»'),
                 c.L("«2 fehlerhafte Zeile(n)§2 bad line(s)»")], r))]),
    "rename_by_date": dict(
        setup="touch -d '2024-05-01 14:30:00' a.jpg b.JPG && touch -d '2023-01-02 03:04:05' c.jpeg",
        runs=[dict(check=all_of(has("a.jpg -> 2024-05-01_143000.jpg", "b.JPG -> 2024-05-01_143000_1.jpg",
                                    "c.jpeg -> 2023-01-02_030405.jpeg", "--apply"), exists("a.jpg", "b.JPG", "c.jpeg"))),
              dict(args=["--apply"], check=all_of(ok, exists("2024-05-01_143000.jpg", "2024-05-01_143000_1.jpg",
                                                             "2023-01-02_030405.jpeg"), missing("a.jpg", "b.JPG", "c.jpeg"))),
              dict(args=["--apply"], check=out_eq())]),
    "watch_folder": dict(files={"inbox/a.csv": "1\n2\n"}, stubs={"sleep": '#!/bin/sh\nkill -TERM "$PPID"\n'},
                         # per SIGTERM beendet: Python meldet -15, die Shell sähe 143
                         check=all_of(has("inbox/a.csv: 2 «Zeilen§lines»", code=-signal.SIGTERM),
                                      exists("inbox/«erledigt§done»/a.csv"), missing("inbox/a.csv"))),
    "system_report": dict(check=has("Kernel:", "== «Festplatten§Disks»")),
    "parallel_downloads": [
        dict(files={"urls.txt": "# Liste\n@URL@/files/a.txt\n\n@URL@/files/b.txt\n"},
             check=all_of(has("«Alle Downloads fertig.§All downloads finished.»"), file_eq("downloads/a.txt", "Datei A\n"),
                          file_eq("downloads/b.txt", "Datei B\n"))),
        dict(files={"urls.txt": "@URL@/files/nope.txt\n@URL@/files/a.txt\n"},
             check=all_of(has("«Mindestens ein Download ist fehlgeschlagen.§At least one download failed.»", code=1,
                              where="err"), file_eq("downloads/a.txt", "Datei A\n"))),
        dict(args=["fehlt.txt"], check=code_is(1)),
    ],
    "env_file_loader": dict(
        files={".env": "# Kommentar\nexport DB_HOST=\"db.local\"\nDB_USER='app'\nEVIL=$(touch pwned)\nbad line\r\n\nEMPTY=\n"},
        tf=append('echo "U=$DB_USER E=$EVIL X=${EMPTY-unset}"'),
        check=all_of(out_eq("DB_HOST=db.local", "U=app E=$(touch pwned) X="), missing("pwned"),
                     has("bad line", where="err"))),
    "todo_cli": dict(env={"TODO_FILE": "{d}/todo.txt"}, runs=[
        dict(args=["list"], check=_chk_todo("«Nichts zu tun.§Nothing to do.»")),
        dict(args=["add", "Milch", "kaufen"], check=_chk_todo("«Hinzugefügt:§Added:» Milch kaufen")),
        dict(args=["add", "Brot"], check=ok),
        dict(args=["add", "Post", "abholen"], check=ok),
        dict(args=["list"], check=_chk_todo(" 1. Milch kaufen", " 2. Brot", " 3. Post abholen")),
        dict(args=["done", "2"], check=_chk_todo("«Erledigt:§Done:» Brot")),
        dict(args=["list"], check=_chk_todo(" 1. Milch kaufen", " 2. Post abholen")),
        dict(args=["done", "1"], check=_chk_todo("«Erledigt:§Done:» Milch kaufen")),
        dict(args=["list"], check=_chk_todo(" 1. Post abholen")),
        dict(args=["done", "5"], check=code_is(1)),
        dict(args=["done", "x"], check=code_is(2)),
        dict(args=["bogus"], check=code_is(2)),
        dict(args=["clear"], check=ok),
        dict(args=[], check=_chk_todo("«Nichts zu tun.§Nothing to do.»")),
        dict(setup_run="printf 'a\\n\\nb\\n' > todo.txt", args=["list"], check=_chk_todo(" 1. a", " 2. ", " 3. b")),
        dict(args=["done", "3"], check=_chk_todo("«Erledigt:§Done:» b"))]),
    "git_repos_status": dict(
        setup="mkdir -p «projekte§projects»/notrepo && cd «projekte§projects» && git init -q r1 "
              "&& git -C r1 commit -q --allow-empty -m init && git init -q r2 && git -C r2 commit -q --allow-empty -m init "
              "&& touch r2/new.txt",
        args=["«projekte§projects»"],
        check=lambda r, c: need(r.code == 0 and len(r.lines) == 3 and r.lines[1].split()[0] == "r1"
                                and r.lines[1].split()[2:] == [c.L("«sauber§clean»"), "-"]
                                and r.lines[2].split()[2:] == [c.L("«geändert§modified»"), "-"]
                                and r.lines[1].split()[1] not in ("", "?"), r.lines)),
    "split_csv": dict(files={"data.csv": "h1,h2\n" + "".join(f"{i},x\n" for i in range(25))}, args=["data.csv", "10"],
                      check=all_of(out_eq("data_part_000.csv", "data_part_001.csv", "data_part_002.csv"),
                                   _lines_of("data_part_000.csv", 11), _lines_of("data_part_002.csv", 6),
                                   lambda r, c: need(all(c.read(f"data_part_00{i}.csv").startswith("h1,h2\n") for i in range(3)),
                                                     "Kopfzeile fehlt"),
                                   missing("data_part_000"))),
    "wait_for_service": dict(runs=[
        dict(args=[lambda c: c.url + "/health", "5"], check=has("«ist bereit§is ready»")),
        dict(args=[lambda c: f"http://127.0.0.1:{_free_port()}/", "2"],
             check=has("«immer noch nicht§still not responding»", code=1, where="err"))]),
    "ssl_expiry": dict(requires=("openssl",), custom=_custom_ssl),
    "rotate_own_log": dict(env={"LOGFILE": "app.log"}, runs=[
        dict(setup_run="head -c 1100000 /dev/zero | tr '\\0' x > app.log && for i in 1 2 3 4 5; do echo $i > app.log.$i; done",
             check=all_of(ok, lambda r, c: need(c.p("app.log.1").stat().st_size == 1100000, "app.log.1"),
                          file_eq("app.log.2", "1\n"), file_eq("app.log.5", "4\n"),
                          lambda r, c: need(c.L("«Skript gestartet§script started»") in c.read("app.log")
                                            and len(c.read("app.log").splitlines()) == 1, c.read("app.log")))),
        dict(check=all_of(ok, _lines_of("app.log", 2), file_eq("app.log.2", "1\n")))]),
})

# Zusätzliche Läufe mit deutscher Locale (Dezimalkomma) für Aufgaben, die mit Kommazahlen rechnen
RUN["awk_report_script"] = [RUN["awk_report_script"], dict(
    de_locale=True, files={"orders.csv": "customer,date,amount\nacme,2024-05-01,10\nglobex,2024-05-02,5.5\n"},
    check=lambda r, c: need(r.code == 0 and [x.split() for x in r.lines[1:3]] == [["acme", "1", "10.00"],
                                                                                 ["globex", "1", "5.50"]]
                            and r.lines[3].split()[-1] == "15.50", r.lines))]
RUN["fix_float_compare"].append(dict(de_locale=True, runs=[
    dict(files_run={"temp.txt": "23.5\n"}, check=out_eq("OK: 23.5")),
    dict(files_run={"temp.txt": "100.5\n"}, check=out_eq("«Zu warm:§Too warm:» 100.5"))]))

# Aufgaben, die hier nicht ausgeführt werden (mit Grund); ihre Blöcke laufen trotzdem durch bash -n,
# shellcheck und – bei Konfigurationsdateien – durch test_config_blocks.
NO_RUN = {
    "cron_explain": "Konfiguration (crontab), geprüft in test_config_blocks",
    "cron_examples": "Konfiguration (crontab), geprüft in test_config_blocks",
    "cron_not_running": "Konfiguration (crontab), geprüft in test_config_blocks",
    "systemd_service": "braucht systemd und root; Unit geprüft in test_config_blocks",
    "systemd_timer": "braucht systemd und root; Units geprüft in test_config_blocks",
    "journalctl_logs": "braucht systemd-Journal",
    "service_debug": "braucht systemd",
    "logrotate_config": "braucht root; Konfiguration geprüft in test_config_blocks",
    "user_management": "braucht root (useradd, passwd)",
    "group_shared_dir": "braucht root (groupadd, chgrp)",
    "sudoers_entry": "braucht root (visudo); Zeile geprüft in test_config_blocks",
    "ssh_config_hosts": "braucht einen SSH-Server; Konfiguration geprüft in test_config_blocks",
    "ssh_copy_key_manual": "braucht einen SSH-Server",
    "ssh_tunnel_local": "braucht einen SSH-Server",
    "ssh_socks_proxy": "braucht einen SSH-Server",
    "ssh_jump_host": "braucht SSH-Server; Konfiguration geprüft in test_config_blocks",
    "ssh_remote_commands": "braucht einen SSH-Server",
    "rsync_ssh_port_exclude": "braucht einen SSH-Server",
    "ssh_agent": "braucht ssh-agent",
    "follow_errors_live": "läuft endlos (tail -F)",
    "serve_directory": "startet einen dauerhaft laufenden Server",
    "http_server_local": "startet einen dauerhaft laufenden Server",
    "filter_errors_live": "läuft endlos (tail -F)",
    "journal_cleanup": "braucht systemd-Journal und root",
    "oncalendar": "braucht systemd",
    "user_create": "braucht root (useradd, passwd)",
    "user_to_group": "braucht root (usermod)",
    "ssh_copy_id_port": "braucht einen SSH-Server",
    "ssh_remote_script": "braucht einen SSH-Server",
    "ssh_agent_list": "braucht ssh-agent",
}


# ============================================================================ Ausführungstest
def _jobs():
    jobs = []
    for key, specs in RUN.items():
        for i, spec in enumerate(specs if isinstance(specs, list) else [specs]):
            for lang in LANGS:
                jobs.append((key, i, spec, lang))
    return jobs


def test_execution():
    run_ids = {k.partition("/")[0] for k in RUN}
    unknown = [k for k in RUN if k.partition("/")[0] not in TASKS]
    assert not unknown, unknown
    for k in RUN:
        tid, _, part = k.partition("/")
        if part:
            assert int(part[1:]) < len(TASKS[tid].follow), k
    both = run_ids & set(NO_RUN)
    assert not both, both
    uncovered = set(TASKS) - run_ids - set(NO_RUN)
    assert not uncovered, sorted(uncovered)
    _server_port()
    de_locale = _de_locale()
    jobs, skipped = [], Counter()
    for key, i, spec, lang in _jobs():
        missing_tools = [x for x in spec.get("requires", ()) if not which(x)]
        if spec.get("de_locale") and not de_locale:
            missing_tools.append("de_DE.UTF-8 (localedef)")
        if missing_tools:
            skipped[(key, ", ".join(missing_tools))] += 1
            continue
        jobs.append((key, i, spec, lang))
    with ThreadPoolExecutor(max_workers=min(16, (os.cpu_count() or 4) * 2)) as ex:
        results = list(ex.map(lambda j: (j, _run_one(j[0], j[2], j[3])), jobs))
    errors = [(key, i, lang, err) for (key, i, spec, lang), err in results if err]
    for (key, tools), _ in skipped.items():
        SKIPPED.append((f"Ausführung {key}", f"{tools} nicht gefunden"))
    assert not errors, "\n".join(f"{k}[{i}] {lang}: {e}" for k, i, lang, e in errors[:40])
    ran = {key.partition("/")[0] for (key, i, spec, lang), _ in results}
    print(f"  {len(jobs)} Läufe ({len(ran)} von {len(TASKS)} Aufgaben ausgeführt, je Deutsch und Englisch; "
          f"{len(NO_RUN)} ohne Ausführung: Netz/root/systemd/endlos), {len(skipped)} wegen fehlender Werkzeuge übersprungen")


# ============================================================================ Gesprächsformat
def test_conversations():
    convs = shell_advanced_conversations(500)
    assert len(convs) == 500
    by_lang = Counter(c["lang"] for c in convs)
    assert by_lang == {"de": 275, "en": 225}, by_lang
    allowed = {t.answer(lang) for t in all_tasks() for lang in LANGS}
    allowed |= {f.answer(lang) for t in all_tasks() for f in t.follow for lang in LANGS}
    follow = 0
    for c in convs:
        assert set(c) == {"messages", "source", "lang"}, c.keys()
        assert c["source"] == SOURCE == "shell_advanced"
        msgs = c["messages"]
        assert len(msgs) in (2, 4), len(msgs)
        follow += len(msgs) == 4
        for i, m in enumerate(msgs):
            assert set(m) == {"role", "content"}, m.keys()
            assert m["role"] == ("user" if i % 2 == 0 else "assistant"), (i, m["role"])
            assert isinstance(m["content"], str) and m["content"].strip(), m
        for m in msgs[1::2]:
            assert m["content"] in allowed, m["content"][:80]
        assert re.search(r"\b(Aqua|Claude|Anthropic|Qwen|KI-Modell|language model)\b", json.dumps(c)) is None
    assert 20 <= follow <= 85, follow
    assert len({c["messages"][0]["content"] for c in convs}) > 250
    assert shell_advanced_conversations(50, seed=3) == shell_advanced_conversations(50, seed=3)
    assert shell_advanced_conversations(50, seed=3) != shell_advanced_conversations(50, seed=4)
    assert Counter(c["lang"] for c in shell_advanced_conversations(20, de_share=1.0)) == {"de": 20}
    assert Counter(c["lang"] for c in shell_advanced_conversations(20, de_share=0.0)) == {"en": 20}
    print(f"  500 Gespräche, {follow} mit Nachfrage")


if __name__ == "__main__":
    failed = 0
    t0 = time.time()
    only = sys.argv[1:]
    for name, fn in list(globals().items()):
        if name.startswith("test_") and callable(fn) and (not only or name in only):
            try:
                fn()
                print("ok", name, flush=True)
            except Exception as e:  # noqa: BLE001
                failed += 1
                import traceback
                traceback.print_exc()
                print("FEHLER", name, str(e)[:3000], flush=True)
    for what, why in SKIPPED:
        print(f"  übersprungen: {what} ({why})")
    print(f"Dauer {time.time() - t0:.1f} s")
    print("alle Tests bestanden" if not failed else f"{failed} Test(s) fehlgeschlagen")
    sys.exit(1 if failed else 0)
