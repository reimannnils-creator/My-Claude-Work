"""Baut PixelKlar Web als EINE eigenständige HTML-Datei (komplett offline nutzbar).

Die Datei enthält das Programm, ONNX Runtime Web (WebAssembly) und die KI-Modelle –
gzip-komprimiert und Base64-kodiert. Benötigte Downloads werden einmalig in web/.cache
zwischengespeichert.

    python web/build.py                 # vollständige Version (ISNet + U²-Net Mini + MobileSAM + MI-GAN)
    python web/build.py --lite          # ohne ISNet (deutlich kleiner, gröbere Freistellung)
    python web/build.py --touch         # einfache Touch-Oberfläche (Tablet/Handy) als Offline-Datei
    python web/build.py --touch --hosted web/dist/hosted   # Touch-Version für einen Webserver:
                                        # Seite + Bausteine als einzelne Dateien (Laden bei Bedarf)

Benötigt: pip install onnx onnxruntime
"""

from __future__ import annotations

import argparse
import base64
import gzip
import hashlib
import json
import re
import sys
import tarfile
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE / "src"
sys.path.insert(0, str(HERE))
from shrink_model import to_fp16_weights, to_q8  # noqa: E402

REMBG = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/"
ORT_VERSION = "1.22.0"
ORT_TGZ = (f"https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-{ORT_VERSION}.tgz",
           "b6e972717fc03e34cb34ce49467c213e")

# id → (Quelle, md5, Umwandlung)
MODELS = {
    "isnet": (REMBG + "isnet-general-use.onnx", "fc16ebd8b0c10d971d3513d564d01e29", "q8"),
    "u2netp": (REMBG + "u2netp.onnx", "8e83ca70e441ab06c318d82300c84806", "fp16"),
    "msam_enc": ("https://huggingface.co/Acly/MobileSAM/resolve/main/mobile_sam_image_encoder.onnx",
                 "9e0ed7f27dc33c6dfd08a0cba6eac141", "fp16"),
    "msam_dec": ("https://huggingface.co/Acly/MobileSAM/resolve/main/sam_mask_decoder_multi.onnx",
                 "cff1c936628337b5f4d4efad9f94cca7", "fp16"),
    "migan": ("https://huggingface.co/andraniksargsyan/migan/resolve/main/migan_pipeline_v2.onnx",
              "52c80ef189f79853164a14e4fee43474", "fp16"),
}


def md5(path: Path) -> str:
    h = hashlib.md5()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch(url: str, target: Path, digest: str | None, local_dirs: list[Path]) -> Path:
    if target.is_file() and (not digest or md5(target) == digest):
        return target
    name = url.rsplit("/", 1)[-1]
    for d in local_dirs:  # z. B. Modellordner der Desktop-Version wiederverwenden
        cand = d / name
        if cand.is_file() and (not digest or md5(cand) == digest):
            target.write_bytes(cand.read_bytes())
            return target
    print(f"  lade {url}")
    req = urllib.request.Request(url, headers={"User-Agent": "PixelKlar-Build"})
    with urllib.request.urlopen(req, timeout=120) as r, open(target, "wb") as fh:
        while chunk := r.read(1 << 20):
            fh.write(chunk)
    if digest and md5(target) != digest:
        target.unlink()
        raise SystemExit(f"Prüfsumme falsch: {url}")
    return target


def ort_files(cache: Path) -> dict[str, bytes]:
    tgz = fetch(ORT_TGZ[0], cache / f"onnxruntime-web-{ORT_VERSION}.tgz", ORT_TGZ[1], [])
    want = {"ort": "package/dist/ort.wasm.min.mjs",
            "glue": "package/dist/ort-wasm-simd-threaded.mjs",
            "wasm": "package/dist/ort-wasm-simd-threaded.wasm"}
    out = {}
    with tarfile.open(tgz) as tf:
        for key, member in want.items():
            out[key] = tf.extractfile(member).read()
    # Der Glue-Code berechnet die WASM-URL relativ zu import.meta.url – bei Blob-URLs (file://)
    # schlägt das fehl. Da wir die WASM-Binärdaten direkt übergeben, wird die URL nicht gebraucht.
    old = b'(new URL("ort-wasm-simd-threaded.wasm",import.meta.url)).href'
    if old not in out["glue"]:
        raise SystemExit("ONNX-Runtime-Glue-Code hat sich geändert – Patch prüfen")
    out["glue"] = out["glue"].replace(old, b'"ort-wasm-simd-threaded.wasm"')
    return out


def prepared_model(key: str, cache: Path, local_dirs: list[Path]) -> bytes:
    url, digest, mode = MODELS[key]
    raw = fetch(url, cache / (key + "_orig.onnx"), digest, local_dirs)
    out = cache / f"{key}_{mode}.onnx"
    if not out.is_file() or out.stat().st_mtime < raw.stat().st_mtime:
        print(f"  verkleinere {key} ({mode})")
        (to_q8 if mode == "q8" else to_fp16_weights)(str(raw), str(out))
    return out.read_bytes()


def b64gz(data: bytes) -> str:
    return base64.b64encode(gzip.compress(data, 9, mtime=0)).decode("ascii")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--lite", action="store_true", help="ohne ISNet bauen (kleinere Datei)")
    ap.add_argument("--touch", action="store_true", help="einfache Touch-Oberfläche statt Profi-Ansicht")
    ap.add_argument("--hosted", metavar="ORDNER",
                    help="für einen Webserver bauen: Bausteine als nachladbare Dateien statt eingebettet")
    ap.add_argument("--out", help="Zieldatei (Standard: web/dist/PixelKlar[-Lite].html)")
    ap.add_argument("--cache", default=str(HERE / ".cache"), help="Ordner für Downloads")
    ap.add_argument("--models-dir", action="append", default=[],
                    help="vorhandene Modelldateien hier suchen (mehrfach möglich)")
    args = ap.parse_args()
    cache = Path(args.cache)
    cache.mkdir(parents=True, exist_ok=True)
    local = [Path(p) for p in args.models_dir]
    try:
        sys.path.insert(0, str(HERE.parent))
        from pixelklar.core.paths import models_dir  # Desktop-Modellordner, falls vorhanden

        local.append(models_dir())
    except Exception:  # noqa: BLE001
        pass

    print("ONNX Runtime Web …")
    assets = ort_files(cache)
    keys = ["u2netp", "msam_enc", "msam_dec", "migan"] + ([] if args.lite else ["isnet"])
    for k in keys:
        print(f"Modell {k} …")
        assets[k] = prepared_model(k, cache, local)

    app = "touch" if args.touch else "app"
    sources = {name: (SRC / f"{name}.js").read_text(encoding="utf-8")
               for name in ("imgproc", "render_worker", "ai_worker", app)}
    for name, code in sources.items():
        if re.search(r"</script", code, re.I):
            raise SystemExit(f"{name}.js enthält '</script' – das würde die HTML-Datei zerstören")

    template = SRC / ("touch.html" if args.touch else "template.html")
    html = template.read_text(encoding="utf-8")
    hosted = Path(args.hosted) if args.hosted else None
    if hosted:
        hosted.mkdir(parents=True, exist_ok=True)
        for old in hosted.glob("*"):
            old.unlink()
        manifest = {"version": hashlib.md5(b"".join(assets[k][:4096] + str(len(assets[k])).encode()
                                                    for k in sorted(assets))).hexdigest()[:12], "assets": {}}
        chunk = 12 * 1024 * 1024
        for k, v in assets.items():
            text = b64gz(v)
            parts = []
            for i in range(0, len(text), chunk):
                name = f"{k}-{i // chunk}.txt"
                (hosted / name).write_text(text[i:i + chunk], encoding="ascii")
                parts.append(name)
            manifest["assets"][k] = {"parts": parts, "size": len(text)}
        (hosted / "ort.mjs").write_bytes(assets["ort"])
        (hosted / "ort-glue.mjs").write_bytes(assets["glue"])
        tags = f'<script type="application/json" id="files-manifest">{json.dumps(manifest)}</script>'
    else:
        tags = "\n".join(f'<script type="application/octet-stream" id="asset-{k}">{b64gz(v)}</script>'
                         for k, v in assets.items())
    for marker, value in (("<!--ASSETS-->", tags), ("/*IMGPROC*/", sources["imgproc"]),
                          ("/*RENDER*/", sources["render_worker"]), ("/*AIWORKER*/", sources["ai_worker"]),
                          ("/*APP*/", sources[app])):
        if marker not in html:
            raise SystemExit(f"Platzhalter fehlt in {template.name}: {marker}")
        html = html.replace(marker, value, 1)
    if args.touch and not hosted:
        # Touch-Vorlage enthält nur den Seiteninhalt – für die eigenständige Datei einrahmen
        html = ('<!doctype html>\n<html lang="de">\n<head>\n<meta charset="utf-8">\n'
                '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, '
                'user-scalable=no, viewport-fit=cover">\n</head>\n<body>\n' + html + '\n</body>\n</html>\n')

    if hosted:
        out = hosted / "index.html"
    elif args.out:
        out = Path(args.out)
    else:
        name = ("PixelKlar-Touch" if args.touch else "PixelKlar") + ("-Lite" if args.lite else "") + ".html"
        out = HERE / "dist" / name
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html, encoding="utf-8")
    print(f"Fertig: {out} ({out.stat().st_size / 1048576:.1f} MB)")
    if hosted:
        total = sum(f.stat().st_size for f in hosted.iterdir())
        print(f"  Ordner {hosted}: {len(list(hosted.iterdir()))} Dateien, {total / 1048576:.1f} MB")


if __name__ == "__main__":
    main()
