"""Command line interface: ``python -m villagertts "Hallo!" -o hallo.wav``."""

from __future__ import annotations

import argparse
import dataclasses
import json
import sys

from . import __version__
from .engine import VillagerTTS
from .events import EVENT_LIST
from .voice import VOICES, Voice, get_voice


def _parse_set(pairs: list[str], voice: Voice) -> Voice:
    fields = {f.name: f for f in dataclasses.fields(Voice)}
    changes = {}
    for p in pairs:
        if "=" not in p:
            raise SystemExit(f"--set erwartet NAME=WERT, bekam {p!r}")
        k, v = p.split("=", 1)
        if k not in fields or k == "name":
            raise SystemExit(f"Unbekanntes Stimmenfeld {k!r}. Möglich: "
                             + ", ".join(sorted(n for n in fields if n != "name")))
        changes[k] = float(v)
    return voice.with_(**changes)


def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(
        prog="villager-tts",
        description="Text-to-Speech mit der Stimme eines Minecraft-Dorfbewohners (Villager).",
        epilog="Markup im Text: [yes] [no] [hurt] [death] [ambient] [trade] [celebrate] "
               "[pause 300ms] [pitch +3] [speed 1.3] [volume 0.6] [reset]")
    ap.add_argument("text", nargs="*", help="Text (oder '-' für stdin)")
    ap.add_argument("-f", "--file", help="Text aus Datei lesen")
    ap.add_argument("-o", "--output", help="Ausgabedatei (.wav, mit ffmpeg auch .ogg/.mp3/.flac)")
    ap.add_argument("-v", "--voice", default="villager", help=f"Stimme: {', '.join(sorted(VOICES))}")
    ap.add_argument("-l", "--lang", default="auto", choices=["auto", "de", "en"], help="Sprache des Textes")
    ap.add_argument("-s", "--speed", type=float, default=1.0, help="Sprechtempo (1.0 = normal)")
    ap.add_argument("-p", "--pitch", type=float, default=0.0, help="Tonhöhe in Halbtönen (+/-)")
    ap.add_argument("--volume", type=float, default=1.0, help="Lautstärke 0..2")
    ap.add_argument("--seed", type=int, default=0, help="Variation (gleicher Seed = gleicher Klang)")
    ap.add_argument("--sr", type=int, default=44100, help="Abtastrate in Hz")
    ap.add_argument("--lofi", type=float, default=0.0, help="Retro-Crunch 0..1")
    ap.add_argument("--mode", default="auto", choices=["auto", "speech", "mumble"],
                    help="speech = echtes (neuronales) Sprechen in Villager-Stimme, mumble = reines Gemurmel; "
                         "auto nimmt speech, wenn Piper verfügbar ist")
    ap.add_argument("--villager", type=float, default=0.82,
                    help="Speech-Modus: 0 = klar verständlich, 1 = sehr Villager (schwerer zu verstehen)")
    ap.add_argument("--hm", type=float, default=0.6,
                    help="speech mode: nasal 'hmm' colour and slight roughness, 0..1.5 (default 0.6)")
    ap.add_argument("--squeak", type=float, default=1.0,
                    help="Speech-Modus: höher/kleiner/heller (1 = Standard, 1.5 = sehr quietschig, 0 = tief)")
    ap.add_argument("--event", choices=EVENT_LIST, help="statt Text ein Villager-Geräusch erzeugen")
    ap.add_argument("--variant", type=int, default=0, help="Variante des Geräuschs (ambient/yes/no/trade 0-2, hurt 0-3, celebrate 0-1)")
    ap.add_argument("--set", action="append", default=[], metavar="FELD=WERT",
                    help="Stimmenfeld überschreiben, z.B. --set nasality=0.9 (mehrfach möglich)")
    ap.add_argument("--play", action="store_true", help="Abspielen, wenn ein Player gefunden wird")
    ap.add_argument("--timeline", action="store_true", help="Silben-Zeiten als JSON ausgeben (Lip-Sync)")
    ap.add_argument("--list-voices", action="store_true")
    ap.add_argument("--list-events", action="store_true")
    ap.add_argument("--version", action="version", version=f"villager-tts {__version__}")
    return ap


def main(argv: list[str] | None = None) -> int:
    ap = build_parser()
    a = ap.parse_args(argv)

    if a.list_voices:
        for name in sorted(VOICES):
            v = VOICES[name]
            print(f"{name:10s} Grundton {v.base_f0:5.0f} Hz, Tempo {v.speed:.2f}")
        return 0
    if a.list_events:
        print("\n".join(EVENT_LIST))
        return 0

    if a.event:
        text = f"[{a.event} {a.variant}]"
    elif a.file:
        with open(a.file, encoding="utf-8") as fh:
            text = fh.read()
    elif a.text == ["-"] or (not a.text and not sys.stdin.isatty()):
        text = sys.stdin.read()
    elif a.text:
        text = " ".join(a.text)
    else:
        ap.print_usage(sys.stderr)
        print("Kein Text angegeben.", file=sys.stderr)
        return 2

    voice = _parse_set(a.set, get_voice(a.voice))
    tts = VillagerTTS(voice=voice, sr=a.sr, lang=a.lang, seed=a.seed, speed=a.speed,
                      pitch=a.pitch, volume=a.volume, lofi=a.lofi, mode=a.mode, villager=a.villager, squeak=a.squeak, hm=a.hm)
    speech = tts.synthesize(text)

    if a.timeline:
        print(json.dumps([{"label": l, "start": round(s, 4), "end": round(e, 4)}
                          for l, s, e in speech.timeline], ensure_ascii=False, indent=1))
    if a.output:
        path = speech.save(a.output)
        print(f"{path}: {speech.duration:.2f} s, {speech.sr} Hz", file=sys.stderr)
    if a.play or not (a.output or a.timeline):
        if not speech.play():
            print("Kein Audio-Player gefunden – nutze -o datei.wav", file=sys.stderr)
            return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
