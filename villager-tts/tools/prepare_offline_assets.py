"""Collects everything the offline page needs into one folder (default ~/.cache/villager-tts/offline):

* onnxruntime-web 1.18.0 (ort.min.js + ort-wasm-simd.wasm)
* the Piper phonemizer (espeak-ng as WebAssembly), its data trimmed to German + English
* both Piper voices, packed with tools/pack_model.py (8-bit weights, ~16 MB instead of 63 MB)

Then: node web/speech/build.mjs --offline <folder>
"""
import argparse, json, os, re, shutil, subprocess, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, ".."))
from pack_model import pack  # noqa: E402
from villagertts.speech import ensure_model, MODELS  # noqa: E402

VENDOR = {
    "ort.min.js": "https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/ort.min.js",
    "ort-wasm-simd.wasm": "https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/ort-wasm-simd.wasm",
    "piper_phonemize.js": "https://cdn.jsdelivr.net/npm/@diffusionstudio/vits-web@1.0.3/dist/piper-DeOu3H9E.js",
    "piper_phonemize.wasm": "https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.wasm",
    "piper_phonemize.full.data": "https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.data",
}
KEEP_DICTS = ("en_dict", "de_dict")


def download(url, path):
    if os.path.exists(path):
        return
    print("lade", url)
    try:
        with urllib.request.urlopen(url) as r, open(path + ".part", "wb") as fh:
            shutil.copyfileobj(r, fh)
    except Exception:                       # e.g. proxies that urllib does not handle: fall back to curl
        subprocess.run(["curl", "-sSfL", "-o", path + ".part", url], check=True)
    os.replace(path + ".part", path)


def trim_espeak(js_path, data_path, out_js, out_data):
    """Drop the pronunciation dictionaries of all other languages (18 MB -> <1 MB)."""
    js = open(js_path, encoding="utf-8").read()
    data = open(data_path, "rb").read()
    pat = re.compile(r'\{ filename: "([^"]+)", start: (\d+), end: (\d+) \}')
    out, pos, entries = bytearray(), 0, []
    for name, a, b in pat.findall(js):
        base = name.rsplit("/", 1)[-1]
        if base.endswith("_dict") and base not in KEEP_DICTS:
            continue
        chunk = data[int(a):int(b)]
        entries.append((name, pos, pos + len(chunk)))
        out += chunk
        pos += len(chunk)
    it = iter(entries)
    js = pat.sub(lambda m: "", js)
    # rebuild the file list in place of the first (now empty) entry list
    js = re.sub(r"files: \[[\s,]*\]", "files: [" + ", ".join(
        '{ filename: "%s", start: %d, end: %d }' % e for e in it) + "]", js, count=1)
    # classic script instead of an ES module
    js = re.sub(r"export\s*\{\s*(\w+)\s+as\s+createPiperPhonemize\s*\};?", r"self.createPiperPhonemize = \1;", js)
    assert "self.createPiperPhonemize" in js and "export" not in js[-200:]
    open(out_js, "w", encoding="utf-8").write(js)
    open(out_data, "wb").write(bytes(out))
    print("espeak-Daten:", len(data), "->", len(out), "Bytes,", len(entries), "Dateien")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("folder", nargs="?", default=os.path.join(os.path.expanduser("~"), ".cache", "villager-tts", "offline"))
    a = ap.parse_args()
    os.makedirs(a.folder, exist_ok=True)
    raw = os.path.join(a.folder, "raw")
    os.makedirs(raw, exist_ok=True)
    for name, url in VENDOR.items():
        download(url, os.path.join(raw, name))
    for name in ("ort.min.js", "ort-wasm-simd.wasm", "piper_phonemize.wasm"):
        shutil.copy(os.path.join(raw, name), os.path.join(a.folder, name))
    trim_espeak(os.path.join(raw, "piper_phonemize.js"), os.path.join(raw, "piper_phonemize.full.data"),
                os.path.join(a.folder, "piper_phonemize.js"), os.path.join(a.folder, "piper_phonemize.data"))
    for lang in ("en", "de"):
        onnx_path = ensure_model(lang)
        prefix = os.path.join(a.folder, "voice_" + lang)
        pack(onnx_path, prefix)
        shutil.copy(onnx_path + ".json", prefix + ".config.json")
        print("Stimme", lang, MODELS[lang], "gepackt")
    print("fertig:", a.folder)


if __name__ == "__main__":
    main()
