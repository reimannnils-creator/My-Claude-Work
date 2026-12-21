"""Kommandozeile:  python -m sprachki "Hallo Welt!" --stimme Thorsten --emotion amuesiert -o hallo.wav"""
import argparse
import sys
import time

from .runtime import DEFAULT_MODEL, SprachKI, speichere_wav


def main():
    ap = argparse.ArgumentParser(prog="sprachki", description="Deutsche Sprach-KI mit Emotionen, Stimmen und Stimm-Klonen")
    ap.add_argument("text", nargs="?", help="zu sprechender Text (oder --datei)")
    ap.add_argument("--datei", help="Textdatei statt Text")
    ap.add_argument("-o", "--ausgabe", default="ausgabe.wav")
    ap.add_argument("--stimme", default="Thorsten", help='Name, "Max" (Erzählstimme) oder Mischung wie "Alex:0.6+Noah:0.4"')
    ap.add_argument("--lebendig", type=float, default=None, help="automatische Betonungen, 0 bis 1")
    ap.add_argument("--ausdruck", type=float, default=None, help="Emotionen verstärken (1 = normal, bis ca. 1,5)")
    ap.add_argument("--brillanz", default=None, help="Höhen anheben: auto (Standard), 0 = aus, oder Zahl bis ca. 0,5")
    ap.add_argument("--textur", type=float, default=None, help="feine Körnung gegen glatten, metallischen Klang (0 bis ca. 0,4)")
    ap.add_argument("--tonhoehe", type=float, default=0.0, help="Tonhöhe in Halbtönen (sinnvoll etwa -3 bis +3)")
    ap.add_argument("--emotion", default="neutral")
    ap.add_argument("--staerke", type=float, default=1.0, help="Emotionsstärke 0..1.5")
    ap.add_argument("--tempo", type=float, default=1.0)
    ap.add_argument("--schritte", type=int, default=16, help="Qualitätsschritte (16 Standard, 32 beste Qualität, 6 für sehr schwache Geräte)")
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--sprache", default="auto", help="de, en oder auto")
    ap.add_argument("--klonen", metavar="WAV", help="Stimme aus Aufnahme klonen und unter --name speichern")
    ap.add_argument("--name", help="Name für die geklonte Stimme")
    ap.add_argument("--modell", default=DEFAULT_MODEL)
    ap.add_argument("--liste", action="store_true", help="Stimmen und Emotionen anzeigen")
    a = ap.parse_args()
    try:
        return _run(ap, a)
    except (ValueError, KeyError, FileNotFoundError) as e:
        print("Fehler:", e.args[0] if e.args else e, file=sys.stderr)
        return 2


def _run(ap, a):
    import os
    ki = SprachKI(a.modell)
    out_dir = os.path.dirname(os.path.abspath(a.ausgabe))
    os.makedirs(out_dir, exist_ok=True)
    if a.klonen:
        name = a.name or "MeineStimme"
        ki.klone(a.klonen, name)
        print("Stimme gespeichert als:", name)
        a.stimme = name
    if a.liste:
        print("Stimmen:  ", ", ".join(ki.stimmen()))
        print("Emotionen:", ", ".join(ki.emotionen()))
    txt = open(a.datei, encoding="utf8").read() if a.datei else a.text
    if not txt:
        if a.liste or a.klonen:
            return
        ap.error("Text fehlt")
    t0 = time.time()
    wav = ki.sprich(txt, a.stimme, a.emotion, a.staerke, a.tempo, a.schritte, seed=a.seed, sprache=a.sprache, tonhoehe=a.tonhoehe, textur=a.textur, brillanz=(a.brillanz if a.brillanz in (None, 'auto') else float(a.brillanz)), lebendig=a.lebendig, ausdruck=a.ausdruck)
    if not len(wav):
        raise ValueError("kein sprechbarer Text")
    speichere_wav(a.ausgabe, wav)
    dur = len(wav) / 24000
    print("%s geschrieben: %.1f s Sprache in %.1f s berechnet (%.1fx Echtzeit)" % (a.ausgabe, dur, time.time() - t0, dur / max(1e-6, time.time() - t0)))


if __name__ == "__main__":
    sys.exit(main())
