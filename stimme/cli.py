"""Kommandozeile ``stimme``: tts, stt, serve, info.

Exit-Codes: 0 ok · 1 Laufzeitfehler · 2 falsche Bedienung · 3 Modell/Gewichte fehlen · 4 Eingabedatei fehlt/ungültig · 130 Abbruch.
Fehler erscheinen lesbar ohne Stacktrace; ``--debug`` zeigt ihn.
"""
from __future__ import annotations

import argparse
import json
import logging
import os
import platform
import re
import sys
import time
from pathlib import Path
from typing import Any

from stimme import __version__

EXIT_OK, EXIT_ERROR, EXIT_USAGE, EXIT_NO_MODEL, EXIT_BAD_INPUT = 0, 1, 2, 3, 4
FORMATS = ("wav", "pcm", "mp3", "opus", "flac")

_ARGPARSE_DE = (
    ("the following arguments are required:", "Folgende Argumente fehlen:"),
    ("unrecognized arguments:", "Unbekannte Argumente:"),
    ("invalid choice:", "Ungültige Auswahl:"),
    ("(choose from", "(erlaubt:"),
    ("expected one argument", "erwartet einen Wert"),
    ("invalid float value:", "ungültige Dezimalzahl:"),
    ("invalid int value:", "ungültige ganze Zahl:"),
    ("not allowed with argument", "nicht kombinierbar mit"),
    ("ambiguous option:", "mehrdeutige Option:"),
    ("argument ", "Argument "),
)


class UserError(Exception):
    """Erwarteter Fehler mit deutscher Meldung und Exit-Code."""

    def __init__(self, message: str, code: int = EXIT_ERROR):
        super().__init__(message)
        self.code = code


class _Formatter(argparse.RawDescriptionHelpFormatter):
    def add_usage(self, usage: Any, actions: Any, groups: Any, prefix: Any = None) -> None:
        super().add_usage(usage, actions, groups, "Verwendung: " if prefix is None else prefix)


class _Parser(argparse.ArgumentParser):
    def __init__(self, *a: Any, **kw: Any):
        kw.setdefault("formatter_class", _Formatter)
        kw["add_help"] = False
        super().__init__(*a, **kw)
        self._positionals.title = "Argumente"
        self._optionals.title = "Optionen"
        self.add_argument("-h", "--help", action="help", default=argparse.SUPPRESS, help="diese Hilfe anzeigen und beenden")

    def error(self, message: str) -> None:  # type: ignore[override]
        for en, de in _ARGPARSE_DE:
            message = message.replace(en, de)
        self.print_usage(sys.stderr)
        self.exit(EXIT_USAGE, f"Fehler: {message}\n")


def _fmt_s(x: float) -> str:
    return f"{x:.2f}".replace(".", ",")


def _fmt_bytes(n: int) -> str:
    for unit, div in (("GB", 1 << 30), ("MB", 1 << 20), ("KB", 1 << 10)):
        if n >= div:
            return f"{n / div:.1f} {unit}".replace(".", ",")
    return f"{n} B"


def _add_debug(p: argparse.ArgumentParser) -> None:
    p.add_argument("--debug", action="store_true", default=argparse.SUPPRESS, help="bei Fehlern den vollständigen Stacktrace ausgeben")


def build_parser() -> argparse.ArgumentParser:
    p = _Parser(
        prog="stimme",
        description="Stimme – deutsches TTS und STT, komplett selbst trainiert (keine vortrainierten Modelle).",
        epilog=("Beispiele:\n"
                "  stimme tts \"Guten Morgen!\" -o gruss.wav\n"
                "  stimme tts \"Good morning!\" --lang en -o greeting.wav\n"
                "  stimme stt aufnahme.wav --timestamps\n"
                "  stimme serve --port 8000          (Web-Oberfläche unter http://127.0.0.1:8000)\n"
                "  stimme serve --demo               (ohne Gewichte ausprobieren)\n"
                "  stimme info\n\n"
                "Exit-Codes: 0 ok, 1 Fehler, 2 falsche Bedienung, 3 Gewichte fehlen, 4 Eingabedatei fehlt/ungültig."),
    )
    p.add_argument("--version", action="version", version=f"stimme {__version__}", help="Version anzeigen")
    p.add_argument("--debug", action="store_true", help="bei Fehlern den vollständigen Stacktrace ausgeben")
    sub = p.add_subparsers(dest="command", metavar="BEFEHL", parser_class=_Parser)

    t = sub.add_parser("tts", help="Text in Sprache umwandeln", description="Text in Sprache umwandeln (Text → WAV/MP3/…).")
    t.add_argument("text", nargs="?", help="zu sprechender Text; „-“ liest von der Standardeingabe")
    t.add_argument("-f", "--file", help="Text aus dieser Datei lesen (UTF-8)")
    t.add_argument("-o", "--output", default=None, help="Ausgabedatei (Standard: stimme.wav; „-“ = Standardausgabe)")
    t.add_argument("--format", choices=FORMATS, help="Ausgabeformat (Standard: aus der Dateiendung, sonst wav); mp3/opus/flac brauchen ffmpeg")
    t.add_argument("--speed", type=float, default=1.0, help="Sprechgeschwindigkeit 0,5–2,0 (Standard 1,0)")
    t.add_argument("--pitch", type=float, default=0.0, help="Tonhöhenverschiebung in Halbtönen (Standard 0)")
    t.add_argument("--vocoder", choices=("neural", "griffinlim"), default="neural", help="Vokoder (Standard neural; griffinlim = Fallback)")
    t.add_argument("--lang", choices=("de", "en"), default="de", help="Sprache/Stimme: de = Thorsten (Standard), en = English (LJSpeech, models/tts_en)")
    t.add_argument("--model-dir", help="Modellverzeichnis (Standard: models/tts bzw. models/tts_en bei --lang en)")
    t.add_argument("--demo", action="store_true", help="Demo-Synthesizer statt Modell (Platzhalter-Töne)")
    t.add_argument("-q", "--quiet", action="store_true", help="keine Statusmeldung")
    t.set_defaults(func=cmd_tts)
    _add_debug(t)

    s = sub.add_parser("stt", help="Sprache in Text umwandeln", description="Audiodatei(en) in Text umwandeln.")
    s.add_argument("files", nargs="+", metavar="datei", help="Audiodatei(en) (WAV, FLAC, OGG/Opus, MP3 …); „-“ = Standardeingabe")
    s.add_argument("--json", action="store_true", help="Ausgabe als JSON (mit Wörtern und Zeitstempeln)")
    s.add_argument("--timestamps", action="store_true", help="Wörter mit Zeitstempeln ausgeben")
    s.add_argument("--no-lm", action="store_true", help="ohne Sprachmodell dekodieren (schneller, ungenauer)")
    s.add_argument("--model-dir", help="Modellverzeichnis (Standard: models/stt)")
    s.add_argument("--demo", action="store_true", help="Demo-Erkenner statt Modell (Platzhaltertext)")
    s.add_argument("-q", "--quiet", action="store_true", help="keine Statusmeldung")
    s.set_defaults(func=cmd_stt)
    _add_debug(s)

    v = sub.add_parser("serve", help="Server mit Web-Oberfläche starten", description="HTTP-API (OpenAI-kompatibel), WebSocket-Streaming und Web-Oberfläche starten.")
    v.add_argument("--host", default="127.0.0.1", help="Bind-Adresse (Standard 127.0.0.1; 0.0.0.0 für das ganze Netz – dann STIMME_API_KEY setzen)")
    v.add_argument("--port", type=int, default=8000, help="Port (Standard 8000)")
    v.add_argument("--demo", action="store_true", help="Demo-Engines (Platzhalter) statt trainierter Gewichte")
    v.add_argument("--preload", action="store_true", help="Modelle beim Start laden statt beim ersten Aufruf")
    v.add_argument("--cors", action="append", metavar="URSPRUNG", help="CORS für diesen Ursprung erlauben (mehrfach nutzbar; „*“ = alle). Standard: aus")
    v.add_argument("--vocoder", choices=("neural", "griffinlim"), default="neural", help="Vokoder (Standard neural)")
    v.add_argument("--no-lm", action="store_true", help="STT ohne Sprachmodell")
    v.add_argument("--threads", type=int, help="Rechenthreads (setzt STIMME_THREADS)")
    v.add_argument("--log-level", default="info", choices=("debug", "info", "warning", "error"), help="Log-Detailgrad (Standard info)")
    v.set_defaults(func=cmd_serve)
    _add_debug(v)

    i = sub.add_parser("info", help="Version, Pfade, Gewichte und Rechner anzeigen", description="Zeigt Version, Pfade, vorhandene Gewichte, Threads und CPU-Merkmale.")
    i.add_argument("--json", action="store_true", help="Ausgabe als JSON")
    i.set_defaults(func=cmd_info)
    _add_debug(i)
    return p


# --------------------------------------------------------------------------- Engines

def _engine_error(exc: Exception, kind: str) -> UserError:
    from stimme.server.engines import EngineUnavailable

    if isinstance(exc, EngineUnavailable):
        text = exc.message
        if exc.detail and exc.state == "missing":
            text += f"\nDetail: {exc.detail}"
        return UserError(text, EXIT_NO_MODEL if exc.state == "missing" else EXIT_ERROR)
    return UserError(f"{kind}: {exc}", EXIT_ERROR)


def _get_engine(kind: str, args: argparse.Namespace) -> Any:
    from stimme.server import engines

    if args.demo:
        stt, tts = engines.make_demo_engines()
        return tts if kind == "tts" else stt
    mdir = Path(args.model_dir) if args.model_dir else None
    if kind == "tts":
        loader = lambda: engines.load_synthesizer(mdir, getattr(args, "vocoder", "neural"), lang=getattr(args, "lang", "de"))  # noqa: E731
        mgr = engines.EngineManager(tts_loader=loader)
    else:
        loader = lambda: engines.load_recognizer(mdir, not getattr(args, "no_lm", False))  # noqa: E731
        mgr = engines.EngineManager(stt_loader=loader)
    try:
        return mgr.get(kind)
    except engines.EngineUnavailable as exc:
        raise _engine_error(exc, kind) from None


def _say(args: argparse.Namespace, msg: str) -> None:
    if not getattr(args, "quiet", False):
        print(msg, file=sys.stderr)


# --------------------------------------------------------------------------- tts

def _quiet_logs(args: argparse.Namespace) -> None:
    """Interne Log-Meldungen der Engines stören die CLI-Ausgabe (die Fehler kommen ohnehin lesbar)."""
    if not args.debug:
        logging.getLogger("stimme").setLevel(logging.CRITICAL)


def cmd_tts(args: argparse.Namespace) -> int:
    import numpy as np

    _quiet_logs(args)
    from stimme.server import audio_codec as codec

    if args.file:
        try:
            text = Path(args.file).read_text(encoding="utf-8")
        except OSError as exc:
            raise UserError(f"Textdatei „{args.file}“ nicht lesbar: {exc.strerror or exc}", EXIT_BAD_INPUT) from None
    elif args.text == "-":
        text = sys.stdin.read()
    elif args.text is not None:
        text = args.text
    else:
        raise UserError("Es fehlt der Text: stimme tts \"Dein Text\" -o ausgabe.wav (oder --file / „-“ für die Standardeingabe).", EXIT_USAGE)
    text = text.strip()
    if not text:
        raise UserError("Der Text ist leer.", EXIT_USAGE)
    if not 0.5 <= args.speed <= 2.0:
        raise UserError("--speed muss zwischen 0,5 und 2,0 liegen.", EXIT_USAGE)

    out = args.output
    fmt = args.format
    if fmt is None:
        suffix = Path(out).suffix.lower().lstrip(".") if out and out != "-" else ""
        fmt = suffix if suffix in FORMATS else "wav"
    if out is None:
        out = f"stimme.{fmt}"
    if fmt in codec.FFMPEG_FORMATS and codec.ffmpeg_path() is None:
        raise UserError(f"Für das Format „{fmt}“ wird ffmpeg benötigt, es wurde nicht gefunden. wav und pcm gehen auch ohne.", EXIT_ERROR)

    synth = _get_engine("tts", args)
    t0 = time.perf_counter()
    try:
        wav = synth.synthesize(text, speed=args.speed, pitch_shift=args.pitch)
    except Exception as exc:
        if args.debug:
            raise
        raise UserError(f"Die Synthese ist fehlgeschlagen: {exc}", EXIT_ERROR) from None
    elapsed = time.perf_counter() - t0
    wav = np.asarray(wav, dtype=np.float32).reshape(-1)
    sr = int(getattr(synth, "sr", 22050))
    if wav.size == 0:
        raise UserError("Der Text enthält nichts Sprechbares.", EXIT_BAD_INPUT)
    try:
        data, _ = codec.encode_audio(wav, sr, fmt)
    except codec.CodecError as exc:
        raise UserError(str(exc), EXIT_ERROR) from None
    if out == "-":
        sys.stdout.buffer.write(data)
        sys.stdout.buffer.flush()
    else:
        try:
            Path(out).parent.mkdir(parents=True, exist_ok=True)
            Path(out).write_bytes(data)
        except OSError as exc:
            raise UserError(f"Die Datei „{out}“ lässt sich nicht schreiben: {exc.strerror or exc}", EXIT_ERROR) from None
    dur = wav.size / sr
    _say(args, f"Gespeichert: {out if out != '-' else '<Standardausgabe>'} ({_fmt_s(dur)} s Audio bei {sr} Hz, {_fmt_s(elapsed)} s Rechenzeit, Echtzeitfaktor {_fmt_s(elapsed / dur)})")
    return EXIT_OK


# --------------------------------------------------------------------------- stt

def _word_rows(words: Any) -> list[dict[str, Any]]:
    from stimme.server.app import words_json

    return words_json(words)


def _clock(t: float) -> str:
    m = int(t // 60)
    return f"{m:02d}:{t - m * 60:05.2f}".replace(".", ",")


def cmd_stt(args: argparse.Namespace) -> int:
    from stimme.server import audio_codec as codec

    _quiet_logs(args)
    loaded: list[tuple[str, bytes]] = []
    for name in args.files:
        try:
            data = sys.stdin.buffer.read() if name == "-" else Path(name).read_bytes()
        except FileNotFoundError:
            raise UserError(f"Datei „{name}“ nicht gefunden.", EXIT_BAD_INPUT) from None
        except OSError as exc:
            raise UserError(f"Datei „{name}“ nicht lesbar: {exc.strerror or exc}", EXIT_BAD_INPUT) from None
        loaded.append((name, data))
    rec = _get_engine("stt", args)
    results: list[dict[str, Any]] = []
    for name, data in loaded:
        try:
            wav, dur = codec.decode_audio(data, target_sr=16000, max_seconds=None)
        except codec.CodecError as exc:
            raise UserError(f"„{name}“: {exc}", EXIT_BAD_INPUT) from None
        t0 = time.perf_counter()
        try:
            res = rec.transcribe(wav, 16000)
        except Exception as exc:
            if args.debug:
                raise
            raise UserError(f"Die Erkennung von „{name}“ ist fehlgeschlagen: {exc}", EXIT_ERROR) from None
        elapsed = time.perf_counter() - t0
        results.append({"file": name, "text": (getattr(res, "text", "") or "").strip(), "duration": round(dur, 3),
                        "rtf": round(elapsed / max(dur, 1e-6), 4), "words": _word_rows(getattr(res, "words", None))})
        _say(args, f"{name}: {_fmt_s(dur)} s Audio in {_fmt_s(elapsed)} s erkannt (Echtzeitfaktor {_fmt_s(elapsed / max(dur, 1e-6))})")
    if args.json:
        print(json.dumps(results[0] if len(results) == 1 else results, ensure_ascii=False, indent=2))
        return EXIT_OK
    for r in results:
        if len(results) > 1:
            print(f"== {r['file']} ==")
        if args.timestamps:
            for w in r["words"]:
                print(f"[{_clock(w['start'])} – {_clock(w['end'])}] {w['word']}")
            if not r["words"] and r["text"]:
                print(r["text"])
        else:
            print(r["text"])
    return EXIT_OK


# --------------------------------------------------------------------------- serve

def cmd_serve(args: argparse.Namespace) -> int:
    if not 1 <= args.port <= 65535:
        raise UserError("--port muss zwischen 1 und 65535 liegen.", EXIT_USAGE)
    if args.threads is not None:
        if args.threads < 1:
            raise UserError("--threads muss mindestens 1 sein.", EXIT_USAGE)
        os.environ["STIMME_THREADS"] = str(args.threads)
    from stimme.server.app import run_server

    loopback = args.host in ("127.0.0.1", "localhost", "::1")
    if not loopback and not os.environ.get("STIMME_API_KEY"):
        print("Hinweis: Der Server ist im Netzwerk erreichbar, aber STIMME_API_KEY ist nicht gesetzt – jeder im Netz darf ihn nutzen.", file=sys.stderr)
    shown = "127.0.0.1" if args.host in ("0.0.0.0", "::") else args.host
    mode = " (Demo-Modus: Platzhalter statt echter Sprache)" if args.demo else ""
    print(f"Stimme-Server{mode}: http://{shown}:{args.port}  –  Strg+C beendet", file=sys.stderr, flush=True)
    try:
        run_server(args.host, args.port, demo=args.demo, cors_origins=args.cors or None, preload=args.preload,
                   log_level=args.log_level, vocoder=args.vocoder, use_lm=not args.no_lm)
    except OSError as exc:
        raise UserError(f"Der Server konnte nicht starten ({args.host}:{args.port}): {exc.strerror or exc}", EXIT_ERROR) from None
    return EXIT_OK


# --------------------------------------------------------------------------- info

_CPU_FLAGS = ("sse4_2", "avx", "avx2", "fma", "avx512f", "avx512_vnni", "avx512_bf16", "amx_tile", "amx_bf16", "amx_int8")


def cpu_info() -> dict[str, Any]:
    model, flags = platform.processor() or platform.machine(), set()
    try:
        for line in Path("/proc/cpuinfo").read_text().splitlines():
            if line.startswith("model name") and ":" in line:
                model = line.split(":", 1)[1].strip()
            elif line.startswith("flags") and ":" in line:
                flags = set(line.split(":", 1)[1].split())
                break
    except OSError:
        pass
    return {"model": model, "cores": os.cpu_count(), "features": [f for f in _CPU_FLAGS if f in flags]}


def collect_info() -> dict[str, Any]:
    from stimme import config
    from stimme.server import audio_codec
    from stimme.server.engines import configured_threads, find_weights

    info: dict[str, Any] = {
        "version": __version__,
        "python": platform.python_version(),
        "platform": platform.platform(),
        "paths": {"repo": str(config.REPO), "data": str(config.DATA), "models": str(config.MODELS)},
        "weights": {},
        "ffmpeg": audio_codec.ffmpeg_version(),
        "cpu": cpu_info(),
        "threads": {"STIMME_THREADS": configured_threads(), "OMP_NUM_THREADS": os.environ.get("OMP_NUM_THREADS")},
        "api_key_set": bool(os.environ.get("STIMME_API_KEY")),
    }
    for kind in ("tts", "stt"):
        files = find_weights(kind)
        info["weights"][kind] = {"present": bool(files), "dir": str(config.MODELS / kind),
                                 "files": [{"name": n, "bytes": s} for n, s, _ in files]}
    try:
        import torch

        info["torch"] = {"version": torch.__version__, "threads": torch.get_num_threads(), "cpu_capability": torch.backends.cpu.get_cpu_capability()}
    except Exception as exc:  # torch fehlt/kaputt: info soll trotzdem laufen
        info["torch"] = {"error": str(exc)}
    return info


def cmd_info(args: argparse.Namespace) -> int:
    info = collect_info()
    if args.json:
        print(json.dumps(info, ensure_ascii=False, indent=2))
        return EXIT_OK
    p = info["paths"]
    print(f"Stimme {info['version']}  ·  Python {info['python']}  ·  {info['platform']}")
    print("\nPfade")
    print(f"  Repository : {p['repo']}")
    print(f"  Daten      : {p['data']}   (STIMME_DATA)")
    print(f"  Modelle    : {p['models']}   (STIMME_MODELS)")
    print("\nGewichte")
    names = {"tts": "Sprachausgabe (TTS)", "stt": "Spracherkennung (STT)"}
    for kind in ("tts", "stt"):
        w = info["weights"][kind]
        if w["present"]:
            total = sum(f["bytes"] for f in w["files"])
            print(f"  {names[kind]}: vorhanden ({len(w['files'])} Datei(en), {_fmt_bytes(total)}) in {w['dir']}")
            for f in w["files"]:
                print(f"      {f['name']}  {_fmt_bytes(f['bytes'])}")
        else:
            print(f"  {names[kind]}: FEHLT – keine Gewichte unter {w['dir']} (Training: docs/ARCHITEKTUR.md §7; zum Ausprobieren: stimme serve --demo)")
    c, t = info["cpu"], info["threads"]
    print("\nRechner")
    print(f"  CPU        : {c['model']} ({c['cores']} logische Kerne)")
    print(f"  Merkmale   : {', '.join(c['features']) or 'unbekannt'}")
    torch = info["torch"]
    if "error" in torch:
        print(f"  PyTorch    : nicht nutzbar ({torch['error']})")
    else:
        print(f"  PyTorch    : {torch['version']}, {torch['threads']} Threads, CPU-Fähigkeit {torch['cpu_capability']}")
    print(f"  Threads    : STIMME_THREADS={t['STIMME_THREADS'] if t['STIMME_THREADS'] else 'nicht gesetzt'}, OMP_NUM_THREADS={t['OMP_NUM_THREADS'] or 'nicht gesetzt'}")
    print(f"  ffmpeg     : {info['ffmpeg'] or 'nicht gefunden (mp3/opus/flac nicht verfügbar)'}")
    print(f"  API-Schlüssel (STIMME_API_KEY): {'gesetzt' if info['api_key_set'] else 'nicht gesetzt'}")
    return EXIT_OK


# --------------------------------------------------------------------------- main

def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    try:
        args = parser.parse_args(argv)
    except SystemExit as exc:  # --help/--version (0) bzw. Bedienfehler (2)
        return exc.code if isinstance(exc.code, int) else (EXIT_OK if exc.code is None else EXIT_USAGE)
    if not getattr(args, "command", None):
        parser.print_help(sys.stderr)
        return EXIT_USAGE
    if args.debug:
        logging.basicConfig(level=logging.DEBUG)
    try:
        return int(args.func(args) or 0)
    except UserError as exc:
        print(f"Fehler: {exc}", file=sys.stderr)
        return exc.code
    except KeyboardInterrupt:
        print("\nAbgebrochen.", file=sys.stderr)
        return 130
    except BrokenPipeError:
        return EXIT_OK
    except Exception as exc:
        if args.debug:
            raise
        name = re.sub(r"(?<!^)(?=[A-Z])", " ", type(exc).__name__)
        print(f"Fehler: Unerwarteter Fehler ({name}): {exc}\nMit --debug erscheint der vollständige Stacktrace.", file=sys.stderr)
        return EXIT_ERROR


if __name__ == "__main__":
    sys.exit(main())
