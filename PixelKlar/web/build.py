"""Baut PixelKlar Web als EINE eigenständige HTML-Datei (komplett offline nutzbar).

Die Datei enthält das Programm, ONNX Runtime Web (WebAssembly) und die KI-Modelle –
gzip-komprimiert und Base64-kodiert. Benötigte Downloads werden einmalig in web/.cache
zwischengespeichert.

    python web/build.py                 # vollständige Version (ISNet + U²-Net Mini + MobileSAM + MI-GAN)
    python web/build.py --lite          # ohne ISNet (deutlich kleiner, gröbere Freistellung)

Benötigt: pip install onnx onnxruntime
"""

from __future__ import annotations

import argparse
import base64
import gzip
import hashlib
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

    sources = {name: (SRC / f"{name}.js").read_text(encoding="utf-8")
               for name in ("imgproc", "render_worker", "ai_worker", "app")}
    for name, code in sources.items():
        if re.search(r"</script", code, re.I):
            raise SystemExit(f"{name}.js enthält '</script' – das würde die HTML-Datei zerstören")

    html = (SRC / "template.html").read_text(encoding="utf-8")
    tags = "\n".join(f'<script type="application/octet-stream" id="asset-{k}">{b64gz(v)}</script>'
                     for k, v in assets.items())
    for marker, value in (("<!--ASSETS-->", tags), ("/*IMGPROC*/", sources["imgproc"]),
                          ("/*RENDER*/", sources["render_worker"]), ("/*AIWORKER*/", sources["ai_worker"]),
                          ("/*APP*/", sources["app"])):
        if marker not in html:
            raise SystemExit(f"Platzhalter fehlt in template.html: {marker}")
        html = html.replace(marker, value, 1)

    out = Path(args.out) if args.out else HERE / "dist" / ("PixelKlar-Lite.html" if args.lite else "PixelKlar.html")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html, encoding="utf-8")
    print(f"Fertig: {out} ({out.stat().st_size / 1048576:.1f} MB)")


if __name__ == "__main__":
    main()
