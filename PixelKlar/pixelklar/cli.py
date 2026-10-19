"""Kommandozeile: Stapelverarbeitung ohne Oberfläche.

Beispiele:
    python -m pixelklar --cli fotos/ -o ausgabe/
    python -m pixelklar --cli bild.jpg -o out --modell isnet-general-use --hintergrund "#ffffff"
    python -m pixelklar --cli bilder/ -o out --preset meine_einstellungen.json
"""

from __future__ import annotations

import argparse
import sys
import threading
from pathlib import Path

from .core import models as M
from .core.pipeline import ProcessSettings, collect_images, process_file


def _hex(c: str) -> tuple[int, int, int]:
    c = c.lstrip("#")
    if len(c) == 3:
        c = "".join(ch * 2 for ch in c)
    return int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16)


def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(prog="pixelklar --cli", description="PixelKlar – Hintergründe per KI entfernen")
    ap.add_argument("eingaben", nargs="*", help="Bilddateien oder Ordner")
    ap.add_argument("-o", "--ausgabe", default="freigestellt", help="Ausgabeordner")
    ap.add_argument("-m", "--modell", default=None, help="Modell-ID (siehe --modelle)")
    ap.add_argument("--preset", help="Einstellungen aus JSON (in der Oberfläche exportierbar)")
    ap.add_argument("--tta", action="store_true", help="Test-Time-Augmentation (genauer, langsamer)")
    ap.add_argument("--format", choices=["PNG", "WebP", "TIFF", "JPEG", "BMP"], help="Ausgabeformat")
    ap.add_argument("--qualitaet", type=int, help="Qualität 1–100 für JPEG/WebP")
    ap.add_argument("--suffix", help="Anhang an den Dateinamen")
    ap.add_argument("--maske", action="store_true", help="Maske zusätzlich speichern")
    ap.add_argument("--hintergrund", help='"transparent", "blur" oder Farbe wie "#ffffff"')
    ap.add_argument("--zuschneiden", action="store_true", help="Auf das Motiv zuschneiden")
    ap.add_argument("--rand", type=float, help="Rand beim Zuschneiden in Prozent")
    ap.add_argument("--seitenverhaeltnis", help="z. B. 1:1, 4:5, 16:9")
    ap.add_argument("--kante", type=int, help="Maske erweitern (+) oder schrumpfen (−) in px")
    ap.add_argument("--weich", type=float, help="Weiche Kante in px")
    ap.add_argument("--nicht-rekursiv", action="store_true", help="Unterordner nicht durchsuchen")
    ap.add_argument("--geraet", choices=list(M.DEVICE_LABELS), default="auto", help="Rechengerät")
    ap.add_argument("--modelle", action="store_true", help="Verfügbare Modelle auflisten")
    ap.add_argument("--laden", metavar="MODELL", help="Modell herunterladen und beenden")
    return ap


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    M.configure_runtime(args.geraet)

    if args.modelle:
        for m in M.MODELS:
            status = "installiert" if m.is_installed() else f"{m.size_mb:.0f} MB"
            print(f"{m.id:24} {m.kind:8} {status:>12}  {m.name}")
        return 0

    def progress(done, total, name):
        pct = done * 100 // total if total else 0
        print(f"\r  {name}: {pct:3d}% ({done / 1e6:.1f} MB)", end="", flush=True)

    if args.laden:
        model = M.get_model(args.laden)
        print(f"Lade {model.name} …")
        M.download_model(model, progress, threading.Event())
        print("\nFertig.")
        return 0

    s = ProcessSettings.load(args.preset) if args.preset else ProcessSettings()
    if args.modell:
        s.model_id = args.modell
    if args.tta:
        s.tta = True
    if args.format:
        s.export.format = args.format
    if args.qualitaet:
        s.export.quality = args.qualitaet
    if args.suffix is not None:
        s.export.suffix = args.suffix
    if args.maske:
        s.export.save_mask = True
    if args.hintergrund:
        hg = args.hintergrund.lower()
        if hg in ("transparent", "blur"):
            s.bg.mode = hg
        else:
            s.bg.mode = "color"
            s.bg.color = _hex(hg)
            s.export.fill_color = s.bg.color
    if args.zuschneiden:
        s.crop.enabled = True
    if args.rand is not None:
        s.crop.padding = args.rand
    if args.seitenverhaeltnis:
        s.crop.aspect = args.seitenverhaeltnis
    if args.kante is not None:
        s.mask.shift = args.kante
    if args.weich is not None:
        s.mask.feather = args.weich

    if not args.eingaben:
        print("Keine Eingaben angegeben. Hilfe: python -m pixelklar --cli -h")
        return 2

    model = M.get_model(s.model_id)
    if not model.is_installed():
        print(f"Modell {model.name} wird heruntergeladen ({model.size_mb:.0f} MB) …")
        M.download_model(model, progress, threading.Event())
        print()

    files = collect_images(args.eingaben, recursive=not args.nicht_rekursiv)
    if not files:
        print("Keine Bilder gefunden.")
        return 1
    out_dir = Path(args.ausgabe)
    errors = 0
    for i, (f, rel) in enumerate(files, 1):
        try:
            target = process_file(f, out_dir, s, rel)
            print(f"[{i}/{len(files)}] {f} → {target}")
        except Exception as exc:  # noqa: BLE001 – Stapel soll weiterlaufen
            errors += 1
            print(f"[{i}/{len(files)}] FEHLER bei {f}: {exc}", file=sys.stderr)
    print(f"Fertig: {len(files) - errors} erfolgreich, {errors} Fehler.")
    return 1 if errors else 0
