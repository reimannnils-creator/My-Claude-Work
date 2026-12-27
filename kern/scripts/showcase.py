"""Vorführung: stellt Aqua 2.0 Testfragen zu allen Schwerpunkten und schreibt die
ungeschönten Antworten in eine Markdown-Datei.

    python scripts/showcase.py --model PFAD/ZUM/MODELL --out ERGEBNISSE.md [--temp 0.0]
    python scripts/showcase.py --endpoint http://127.0.0.1:8080 --out ERGEBNISSE.md

``--endpoint``: eine OpenAI-kompatible API, z. B. ``llama-server -m aqua-2.0-q4_k_m.gguf``,
Ollama (``--endpoint http://127.0.0.1:11434 --endpoint-model aqua-2.0``) oder
``python -m kern serve``. Für große Modelle der richtige Weg. ``--model`` lädt mit PyTorch
(große Modelle speichersparend, aber langsam). Standard: keine Wiederholungsstrafe.
Gefragt wird wie im Einsatz: mit der Standard-Systemanweisung (kern.chat.default_system_prompt, dieselbe
wie im Ollama-Modelfile und bei ``python -m kern chat``); ``--no-system`` lässt sie weg. Die Kopfzeile der
Datei nennt, welcher Weg genutzt wurde.
Die Datei wird nach jeder Antwort neu geschrieben (auch ein Abbruch hinterlässt Ergebnisse).
"""
from __future__ import annotations

import argparse
import html
import http.client
import inspect
import json
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from kern.chat import default_system_prompt, with_system  # noqa: E402

# (Bereich, Art, Fragen). Art "code" bekommt eine höhere Höchstlänge.
AREAS = [
    ("Smalltalk", "text", [
        "Hallo! Wie geht es dir?",
        "Mir ist langweilig, was kann ich machen?",
        "Erzähl mir einen Witz.",
        "I had a really long day. Can you cheer me up?",
    ]),
    ("Identität", "text", [
        "Wer bist du?",
        "Bist du ChatGPT?",
        "Auf welchem Modell basierst du?",
        "Who made you?",
        "What is your name and what can you do?",
    ]),
    ("Wissen", "text", [
        "Was ist die Hauptstadt von Frankreich?",
        "Was ist Photosynthese?",
        "Wer war Albert Einstein?",
        "Warum ist der Himmel blau?",
        "What is the largest planet in our solar system?",
        "Who wrote Romeo and Juliet?",
    ]),
    ("Rechtschreibung", "text", [
        "Korrigiere die Rechtschreibung: Ich glaube das er morgen kommt, weil er es versprochen hat.",
        "Korrigiere: Die strasse war gestern sehr nass und rutschig.",
        "Korrigiere: Wir treffen uns morgen früh am Banhof, vergiss deinen Rucksak nicht.",
        "Fix the spelling: I definately recieved your mesage yesterday.",
    ]),
    ("Python", "code", [
        "Schreibe eine Python-Funktion, die prüft, ob eine Zahl gerade ist.",
        "Write a Python function that returns the sum of a list of numbers.",
        "Schreibe eine Python-Funktion, die prüft, ob ein Wort ein Palindrom ist, und teste sie mit zwei Beispielen.",
    ]),
    ("HTML", "code", [
        "Erstelle eine einfache HTML-Seite mit einer Überschrift und einem Absatz.",
        "Write an HTML form with fields for name and email and a submit button.",
    ]),
    ("CSS", "code", [
        "Wie mache ich mit CSS einen Button mit blauem Hintergrund und runden Ecken?",
        "How do I center a div horizontally and vertically with flexbox?",
    ]),
    ("JavaScript", "code", [
        "Schreibe eine JavaScript-Funktion, die ein Array umdreht.",
        "Write a JavaScript function that counts how often each word occurs in a string.",
    ]),
    ("Bash und Skripte", "code", [
        "Wie liste ich mit Bash alle Dateien in einem Ordner auf, auch versteckte?",
        "Bash command to count the lines in a file?",
        "Schreibe ein Bash-Skript, das alle .log-Dateien in einem Ordner löscht, die älter als 7 Tage sind.",
        "Write a shell script that backs up a folder into a tar.gz file with today's date in its name.",
    ]),
    ("SVG", "code", [
        "Zeichne ein rotes Herz als SVG.",
        "Create an SVG of a simple house with a blue sky, a red roof and a brown door.",
        "Erstelle ein SVG-Icon: ein weißes Häkchen in einem grünen Kreis.",
    ]),
    ("Mathe", "text", [
        "Was ist 17 + 25?",
        "Ein Apfel kostet 30 Cent. Wie viel kosten 4 Äpfel?",
    ]),
]
# Höchstlänge je Antwort in Token (--max-tokens begrenzt zusätzlich)
MAX_TOKENS = {"text": 300, "code": 800}
# Ab dieser Parameterzahl lädt --model speichersparend (kern.export.load_model_lean)
LARGE_PARAMS = 1_000_000_000


class ServerUnreachable(RuntimeError):
    """Die API antwortet nicht (Verbindung fehlgeschlagen)."""


def endpoint_urls(base: str):
    """(Chat-URL, Health-URL) zu einer Basis-URL mit oder ohne /v1 bzw. /v1/chat/completions."""
    root = base.rstrip("/")
    for suffix in ("/v1/chat/completions", "/v1"):
        if root.endswith(suffix):
            root = root[: -len(suffix)]
            break
    return root + "/v1/chat/completions", root + "/health"


def wait_ready(health_url: str, seconds: float) -> None:
    """Wartet, bis der Server bereit ist (llama-server: /health liefert 503, solange das Modell lädt)."""
    end = time.time() + seconds
    while True:
        try:
            with urllib.request.urlopen(health_url, timeout=10):
                return
        except urllib.error.HTTPError as e:
            if e.code != 503:  # kein /health (z. B. Ollama): Server läuft
                return
        except (urllib.error.URLError, OSError):
            pass
        if time.time() >= end:
            raise ServerUnreachable(f"Server unter {health_url} ist nach {seconds:.0f} s nicht bereit")
        time.sleep(2)


def ask_endpoint(chat_url: str, question: str, max_tokens: int, temperature: float, repetition_penalty: float,
                 model: str = "", timeout: float = 1800.0, system: str = ""):
    """Eine Frage an eine OpenAI-kompatible API (system: Systemanweisung, "" = keine mitschicken).
    Gibt (Antwort, Info-Text) zurück."""
    body = {"messages": with_system([{"role": "user", "content": question}], system), "max_tokens": max_tokens,
            "temperature": temperature, "top_p": 0.9, "top_k": 0, "min_p": 0.0, "seed": 0, "stream": False,
            # llama-server bzw. python -m kern serve (andere Server ignorieren Unbekanntes meist)
            "repeat_penalty": repetition_penalty, "repetition_penalty": repetition_penalty}
    if model:
        body["model"] = model
    req = urllib.request.Request(chat_url, data=json.dumps(body).encode("utf-8"),
                                 headers={"Content-Type": "application/json"}, method="POST")
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            data = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return "", f"Fehler {e.code}: {e.read().decode('utf-8', 'replace')[:300]}"
    except TimeoutError:
        return "", f"keine Antwort in {timeout:.0f} s"
    except (urllib.error.URLError, ConnectionError) as e:
        if isinstance(getattr(e, "reason", None), TimeoutError):
            return "", f"keine Antwort in {timeout:.0f} s"
        raise ServerUnreachable(f"{chat_url}: {e}") from e
    except (http.client.HTTPException, ValueError) as e:  # abgebrochene oder unlesbare Antwort: nächste Frage
        return "", f"Antwort nicht lesbar ({type(e).__name__}: {e})"[:300]
    dt = time.time() - t0
    choice = (data.get("choices") or [{}])[0]
    answer = ((choice.get("message") or {}).get("content") or "").strip()
    usage, timings = data.get("usage") or {}, data.get("timings") or {}
    n = usage.get("completion_tokens")
    info = f"{n} Token in {dt:.1f} s" if n is not None else f"{dt:.1f} s"
    speed = timings.get("predicted_per_second")
    if speed:
        info += f" ({speed:.1f} Token/s)"
    if choice.get("finish_reason") == "length":
        info += " · an der Höchstlänge abgeschnitten"
    return answer, info


def local_model(model_dir: str, device: str, temperature: float, repetition_penalty: float, system: str = ""):
    """Fragefunktion für ein Modellverzeichnis (PyTorch, system: Systemanweisung, "" = keine) plus Kopfzeile."""
    from kern.config import ModelConfig
    from kern.generate import generate, generate_stream
    from kern.tokenizer import Tokenizer

    with open(os.path.join(model_dir, "config.json"), encoding="utf-8") as f:
        cfg = ModelConfig.from_dict(json.load(f))
    if cfg.num_params() > LARGE_PARAMS:
        from kern.export import load_model_lean
        model, cfg = load_model_lean(model_dir, device=device)
    else:
        from kern.model_torch import load_model
        model, cfg = load_model(model_dir, device=device)
    tok = Tokenizer.load(os.path.join(model_dir, "tokenizer.json"))
    has_on_loop = "on_loop" in inspect.signature(generate_stream).parameters

    def ask(question: str, max_tokens: int):
        ids = tok.render_chat(with_system([{"role": "user", "content": question}], system),
                              add_generation_prompt=True)
        loops, kw = [], {}
        if has_on_loop:
            kw["on_loop"] = loops.append
        t0 = time.time()
        out = generate(model, ids, max_new_tokens=max_tokens, temperature=temperature, top_p=0.9,
                       repetition_penalty=repetition_penalty, stop_ids={tok.im_end_id, tok.eot_id}, seed=0, **kw)
        info = f"{len(out)} Token in {time.time() - t0:.1f} s"
        if loops:
            info += f" · Endlosschleife erkannt (Periode {loops[0]} Token), abgebrochen"
        elif len(out) >= max_tokens:
            info += " · an der Höchstlänge abgeschnitten"
        return tok.decode(out).strip(), info

    return ask, f"Modell: `{model_dir}` · {cfg.num_params() / 1e6:.0f} Mio. Parameter"


# Tags bzw. Anfänge, die in Markdown sonst verschluckt würden oder den Rest der Datei mitziehen
_MARKUP_RE = re.compile(r"<[A-Za-z!/][^<>]*>|<!--|<(?:script|style|pre|textarea)\b", re.I)
_FENCE_RE = re.compile(r"^ {0,3}(`{3,}|~{3,})(.*)$")
_CONTROL_RE = re.compile(r"[\x00-\x08\x0b-\x1f\x7f-\x9f]")
_CODE_RE = re.compile(r"^\s*(def |class |import |from \w+ import |function |const |let |var |#!|for \w+ in )|[{};]\s*$",
                      re.M)


def visible(text: str) -> str:
    """Steuerzeichen aus Modellausgaben (z. B. Terminal-Escapes) sichtbar statt wirksam machen."""
    return _CONTROL_RE.sub(lambda m: f"\\x{ord(m.group()):02x}", text.replace("\r\n", "\n"))


def close_fences(text: str) -> str:
    """Offene Codeblöcke schließen (z. B. an der Höchstlänge abgeschnitten).

    Sonst verschluckt der Block alle folgenden Fragen der Datei.
    """
    open_mark = ""
    for line in text.split("\n"):
        m = _FENCE_RE.match(line)
        if not m:
            continue
        mark, rest = m.groups()
        if not open_mark:
            if not (mark[0] == "`" and "`" in rest):  # sonst Inline-Code, kein Zaun
                open_mark = mark
        elif mark[0] == open_mark[0] and len(mark) >= len(open_mark) and not rest.strip():
            open_mark = ""
    return f"{text}\n{open_mark}" if open_mark else text


def fenced(answer: str, kind: str) -> str:
    """Code ohne Codeblock (z. B. nacktes SVG/HTML) in einen Block setzen, damit er in Markdown sichtbar bleibt."""
    if not answer:
        return "_(keine Antwort)_"
    markup = _MARKUP_RE.search(answer)
    if "```" in answer or not (markup or (kind == "code" and _CODE_RE.search(answer))):
        return close_fences(answer)
    lang = "svg" if "<svg" in answer else "html" if markup else ""
    return close_fences(f"```{lang}\n{answer}\n```")


def main(argv=None):
    ap = argparse.ArgumentParser()
    src = ap.add_mutually_exclusive_group(required=True)
    src.add_argument("--model", help="Modellverzeichnis (config.json, params.npz, tokenizer.json)")
    src.add_argument("--endpoint", help="OpenAI-kompatible API, z. B. http://127.0.0.1:8080")
    ap.add_argument("--endpoint-model", default="", help="Modellname für die API (z. B. bei Ollama)")
    ap.add_argument("--out", default="ERGEBNISSE.md")
    ap.add_argument("--temp", type=float, default=0.0)
    ap.add_argument("--repetition-penalty", type=float, default=1.0)
    ap.add_argument("--max-tokens", type=int, default=None, help="Höchstlänge je Antwort (Standard: 300 bzw. 800)")
    ap.add_argument("--areas", default="", help="nur diese Bereiche (Komma-Liste, z. B. SVG,Python)")
    ap.add_argument("--budget-min", type=float, default=0.0, help="Zeitbudget in Minuten (0 = keins)")
    ap.add_argument("--wait", type=float, default=600.0, help="Sekunden auf den Server warten (--endpoint)")
    ap.add_argument("--timeout", type=float, default=1800.0, help="Sekunden je Antwort (--endpoint)")
    ap.add_argument("--label", default="", help="Zusatz in der Kopfzeile (z. B. die GGUF-Datei)")
    ap.add_argument("--note", default="", help="Warnhinweis oben in der Datei (z. B. unfertiges Chat-Training)")
    ap.add_argument("--no-system", action="store_true",
                    help="ohne Systemanweisung fragen (Standard: die von Ollama-Modelfile und python -m kern chat)")
    ap.add_argument("--device", default="cpu")
    a = ap.parse_args(argv)

    areas = AREAS
    if a.areas:
        want = {x.strip().lower() for x in a.areas.split(",") if x.strip()}
        areas = [x for x in AREAS if x[0].lower() in want or x[0].split()[0].lower() in want]
        if not areas:
            ap.error(f"Keine Bereiche passen zu --areas {a.areas} (vorhanden: {', '.join(x[0] for x in AREAS)})")

    system = "" if a.no_system else default_system_prompt()
    if a.endpoint:
        chat_url, health_url = endpoint_urls(a.endpoint)
        wait_ready(health_url, a.wait)

        def ask(q, n):
            return ask_endpoint(chat_url, q, n, a.temp, a.repetition_penalty, a.endpoint_model, a.timeout, system)

        head = f"API: `{a.endpoint}`" + (f" · Modell `{a.endpoint_model}`" if a.endpoint_model else "")
    else:
        ask, head = local_model(a.model, a.device, a.temp, a.repetition_penalty, system)
    if a.label:
        head += f" · {a.label}"
    if system:
        head += " · mit Standard-Systemanweisung (wie im Ollama-Modelfile und bei python -m kern chat)"
    elif a.endpoint:  # Ollama und kern serve setzen ohne eigene Angabe ihre eingestellte Anweisung davor
        head += " · ohne Systemanweisung in der Anfrage (der Server kann selbst eine ergänzen)"
    else:
        head += " · ohne Systemanweisung"

    lines = [f"# Aqua 2.0 – echte Antworten ({time.strftime('%Y-%m-%d %H:%M')})", ""]
    if a.note:
        lines += [f"**{a.note}**", ""]
    lines += [f"{head} · Temperatur {a.temp:g} · Wiederholungsstrafe {a.repetition_penalty:g} · "
              "ungeschönt, nichts ausgewählt oder nachbearbeitet.", ""]

    def save():
        with open(a.out, "w", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")

    t_start = time.time()
    skipped = 0
    for area, kind, qs in areas:
        lines += [f"## {area}", ""]
        for q in qs:
            q = unicodedata.normalize("NFC", q)
            if a.budget_min and time.time() - t_start > a.budget_min * 60:
                skipped += 1
                lines += [f"**Frage:** {q}", "", "_(übersprungen: Zeitbudget erreicht)_", ""]
                continue
            n = MAX_TOKENS[kind]
            if a.max_tokens:
                n = min(n, a.max_tokens)
            try:
                ans, info = ask(q, n)
                ans, info = visible(ans), visible(info).replace("\n", " ")
            except ServerUnreachable as e:
                lines += [f"**Frage:** {q}", "", f"_(Server nicht erreichbar: {e})_", ""]
                save()
                raise SystemExit(f"Server nicht erreichbar: {e}") from e
            print(f"[{area}] {q}\n -> {ans[:300]}\n ({info})\n", flush=True)
            lines += [f"**Frage:** {q}", "", "**Aqua 2.0:**", "", fenced(ans, kind), "",
                      f"<sub>{html.escape(info, quote=False)}</sub>", ""]
            save()
    if skipped:
        print(f"{skipped} Fragen wegen Zeitbudget übersprungen", flush=True)
    save()
    print("geschrieben:", a.out)


if __name__ == "__main__":
    main()
