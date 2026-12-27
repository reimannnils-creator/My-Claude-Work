"""Kommandozeile: ``python -m kern {chat|serve|generate} ...``

Beispiele::

    python -m kern serve --model PFAD/ZUM/MODELL                    # Web-Chat unter http://127.0.0.1:8000
    python -m kern chat --model PFAD/ZUM/MODELL                     # Chat im Terminal
    python -m kern chat --model PFAD/ZUM/MODELL "Was ist RoPE?"     # eine Frage, eine Antwort
    python -m kern generate --model PFAD/ZUM/MODELL "Es war einmal" # Text roh fortsetzen
    python -m kern serve --backend openai --base-url http://localhost:11434/v1 --remote-model aqua-2.0
"""
from __future__ import annotations

import argparse
import contextlib
import sys
from typing import List, Optional


class _Formatter(argparse.RawDescriptionHelpFormatter):
    def add_usage(self, usage, actions, groups, prefix=None):
        return super().add_usage(usage, actions, groups, prefix="Aufruf: " if prefix is None else prefix)


# argparse meldet Fehler auf Englisch; die Texte hier ersetzen die üblichen Meldungen (gleiche Platzhalter).
_DE = {
    "usage: ": "Aufruf: ",
    "options": "Optionen",
    "positional arguments": "Argumente",
    "show this help message and exit": "diese Hilfe zeigen",
    "%(prog)s: error: %(message)s\n": "%(prog)s: Fehler: %(message)s\n",
    "%(prog)s: warning: %(message)s\n": "%(prog)s: Warnung: %(message)s\n",
    "argument %(argument_name)s: %(message)s": "Argument %(argument_name)s: %(message)s",
    "the following arguments are required: %s": "diese Argumente fehlen: %s",
    "unrecognized arguments: %s": "unbekannte Argumente: %s",
    "invalid choice: %(value)r (choose from %(choices)s)": "ungültige Auswahl: %(value)r (möglich: %(choices)s)",
    "invalid %(type)s value: %(value)r": "ungültiger Wert %(value)r (erwartet: %(type)s)",
    "expected one argument": "erwartet einen Wert",
    "expected at least one argument": "erwartet mindestens einen Wert",
    "expected at most one argument": "erwartet höchstens einen Wert",
    "ambiguous option: %(option)s could match %(matches)s": "mehrdeutige Option: %(option)s passt zu %(matches)s",
    "not allowed with argument %s": "nicht zusammen mit %s erlaubt",
    "one of the arguments %s is required": "eines dieser Argumente ist nötig: %s",
    "ignored explicit argument %r": "überzähliger Wert %r",
    "unexpected option string: %s": "unerwartete Option: %s",
}
_DE_N = {"expected %s argument": ("erwartet %s Wert", "erwartet %s Werte")}


@contextlib.contextmanager
def _deutsch():
    """Übersetzt die Meldungen von argparse, solange der Block läuft (danach wie vorher)."""
    old_, old_n = argparse._, argparse.ngettext

    def n_(singular, plural, n):
        de = _DE_N.get(singular)
        return (de[0] if n == 1 else de[1]) if de else old_n(singular, plural, n)

    argparse._ = lambda text: _DE.get(text, old_(text))
    argparse.ngettext = n_
    try:
        yield
    finally:
        argparse._, argparse.ngettext = old_, old_n


def _zahl(text: str) -> float:
    """Kommazahl, auch mit deutschem Komma (0,7)."""
    return float(text.replace(",", "."))


def _ganzzahl(text: str) -> int:
    return int(text)


_zahl.__name__ = "Zahl"  # erscheint in Fehlermeldungen von argparse
_ganzzahl.__name__ = "ganze Zahl"


def _parser() -> argparse.ArgumentParser:
    common = argparse.ArgumentParser(add_help=False, formatter_class=_Formatter)
    common._optionals.title = "Optionen"
    g = common.add_argument_group("Modell")
    g.add_argument("--model", metavar="VERZ", help="Modellverzeichnis (config.json, params.npz oder "
                   "kern.safetensors, tokenizer.json); nötig für --backend local")
    g.add_argument("--backend", choices=("local", "openai"), default="local",
                   help="local = Modell direkt laden (Standard), openai = an OpenAI-kompatiblen Server weiterleiten")
    g.add_argument("--base-url", metavar="URL", default="http://localhost:11434/v1",
                   help="Adresse des OpenAI-kompatiblen Servers (Standard: Ollama, %(default)s)")
    g.add_argument("--remote-model", metavar="NAME", default="",
                   help="Modellname auf dem entfernten Server (Standard: das erste angebotene Modell)")
    g.add_argument("--api-key", metavar="SCHLÜSSEL", default="",
                   help="API-Schlüssel für den entfernten Server (oder Umgebungsvariable KERN_API_KEY)")
    g.add_argument("--device", default="auto", metavar="GERÄT", help="auto, cpu, cuda, cuda:1 oder mps (Standard: auto)")
    g.add_argument("--name", default=None, metavar="NAME", help="angezeigter Modellname (Standard: Name des Verzeichnisses)")
    s = common.add_argument_group("Antworten")
    s.add_argument("--system", default=None, metavar="TEXT", help="eigene Systemanweisung ('' = keine)")
    s.add_argument("--creator", default=None, metavar="NAME",
                   help="wer Aqua 2.0 entwickelt hat, für die Standard-Systemanweisung (Standard: einem privaten Entwickler)")
    s.add_argument("--temperature", type=_zahl, metavar="T", default=0.7, help="Temperatur 0 bis 2 (Standard: %(default)s)")
    s.add_argument("--top-p", type=_zahl, metavar="P", default=0.9, help="Top-p 0 bis 1 (Standard: %(default)s)")
    s.add_argument("--top-k", type=_ganzzahl, metavar="K", default=0, help="Top-k, 0 = aus (Standard: %(default)s)")
    s.add_argument("--repetition-penalty", type=_zahl, metavar="STRAFE", default=1.0,
                   help="Wiederholungsstrafe nur auf erzeugte Token, 1 = aus (Standard: %(default)s)")
    s.add_argument("--max-tokens", type=_ganzzahl, metavar="N", default=1024, help="höchstens so viele neue Token (Standard: %(default)s)")
    s.add_argument("--seed", type=_ganzzahl, metavar="ZAHL", default=None, help="fester Zufallswert für wiederholbare Antworten")

    p = argparse.ArgumentParser(prog="python -m kern", formatter_class=_Formatter,
                                description="Aqua 2.0: KI-Assistent für Deutsch und Englisch. Chat, Web-Server und Textgenerierung.",
                                epilog="Beispiele:" + __doc__.split("Beispiele::", 1)[1].rstrip(), add_help=False)
    p._optionals.title = "Optionen"
    p._positionals.title = "Befehle"
    p.add_argument("-h", "--help", action="help", help="diese Hilfe zeigen")
    sub = p.add_subparsers(dest="cmd", metavar="{chat,serve,generate}")

    c = sub.add_parser("chat", parents=[common], formatter_class=_Formatter, add_help=False,
                       help="Chat im Terminal (mit Frage: eine Antwort und Ende)")
    c.add_argument("prompt", nargs="*", help="Frage für eine einzelne Antwort; ohne Frage startet der Chat")
    c.add_argument("--stats", action="store_true", help="bei einer einzelnen Antwort Token und Geschwindigkeit zeigen")

    sv = sub.add_parser("serve", parents=[common], formatter_class=_Formatter, add_help=False,
                        help="Web-Chat und OpenAI-kompatible API starten")
    sv.add_argument("--host", default="127.0.0.1", metavar="ADRESSE", help="Adresse (Standard: %(default)s, nur dieser Rechner)")
    sv.add_argument("--port", type=_ganzzahl, metavar="PORT", default=8000, help="Port (Standard: %(default)s)")
    sv.add_argument("--open", action="store_true", help="Browser automatisch öffnen")
    sv.add_argument("--quiet", action="store_true", help="keine Anfragen protokollieren")

    gn = sub.add_parser("generate", parents=[common], formatter_class=_Formatter, add_help=False,
                        help="Text roh fortsetzen (ohne Chat-Vorlage)")
    gn.add_argument("prompt", nargs="*", help="Anfangstext; ohne Text oder mit '-' wird von der Standardeingabe gelesen")

    for sp in (c, sv, gn):
        sp._optionals.title = "Optionen"
        sp._positionals.title = "Argumente"
        sp.add_argument("-h", "--help", action="help", help="diese Hilfe zeigen")
    return p


def _backend(a):
    from .chat import LocalBackend, OpenAIBackend
    if a.backend == "openai":
        return OpenAIBackend(a.base_url, a.remote_model, a.api_key)
    if not a.model:
        raise SystemExit("Fehler: --model VERZ fehlt (oder --backend openai verwenden).")
    return LocalBackend(a.model, device=a.device, name=a.name)


def _system(a) -> Optional[str]:
    from .chat import default_system_prompt
    if a.system is not None:
        return a.system or None
    return default_system_prompt(a.creator) if a.creator else default_system_prompt()


def _params(a):
    from .chat import GenParams
    if not 0 <= a.temperature <= 2:
        raise SystemExit("Fehler: --temperature muss zwischen 0 und 2 liegen.")
    if not 0 < a.top_p <= 1:
        raise SystemExit("Fehler: --top-p muss größer als 0 und höchstens 1 sein.")
    if a.max_tokens < 1:
        raise SystemExit("Fehler: --max-tokens muss mindestens 1 sein.")
    if not 0 < a.repetition_penalty <= 10:
        raise SystemExit("Fehler: --repetition-penalty muss größer als 0 sein (1 = aus, üblich 1,0 bis 1,2).")
    if a.top_k < 0:
        raise SystemExit("Fehler: --top-k darf nicht negativ sein (0 = aus).")
    return GenParams(temperature=a.temperature, top_p=a.top_p, top_k=a.top_k,
                     repetition_penalty=a.repetition_penalty, max_tokens=a.max_tokens, seed=a.seed)


def _prompt_text(parts: List[str]) -> Optional[str]:
    if parts == ["-"] or (not parts and not sys.stdin.isatty()):
        return sys.stdin.read()
    return " ".join(parts) if parts else None


def main(argv: Optional[List[str]] = None) -> int:
    with _deutsch():
        p = _parser()
        a = p.parse_args(argv)
        if not a.cmd:
            p.print_help()
            return 2
    try:
        for stream in (sys.stdout, sys.stderr):
            if hasattr(stream, "reconfigure"):
                stream.reconfigure(errors="replace")
    except Exception:
        pass
    from .chat import BackendError
    params = _params(a)
    try:
        backend = _backend(a)
    except BackendError as e:
        print(f"Fehler: {e}", file=sys.stderr)
        return 1

    if a.cmd == "serve":
        from .server import serve
        return serve(backend, host=a.host, port=a.port, system_prompt=_system(a), open_browser=a.open,
                     quiet=a.quiet, default_max_tokens=a.max_tokens, defaults=params)

    if a.cmd == "chat":
        from .chat import one_shot, run_repl
        # Mit Frage (oder '-' für die Standardeingabe): eine Antwort. Ohne: Chat, auch bei umgeleiteter Eingabe.
        text = sys.stdin.read() if a.prompt == ["-"] else (" ".join(a.prompt) if a.prompt else None)
        if text is not None:
            return one_shot(backend, text, _system(a), params, show_stats=a.stats)
        return run_repl(backend, _system(a), params)

    # generate
    text = _prompt_text(a.prompt)
    if text is None:
        text = ""
    try:
        gen = backend.complete(text, params)
        with gen:
            for piece in gen:
                sys.stdout.write(piece)
                sys.stdout.flush()
    except KeyboardInterrupt:
        pass
    except BackendError as e:
        print(f"\nFehler: {e}", file=sys.stderr)
        return 1
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
