"""Lädt alle Trainingsdaten und den Vocoder von Hugging Face (ca. 20 GB) in einen Arbeitsordner.

Aufruf: python werkzeuge/daten_laden.py --ziel arbeit/
Danach: python -m sprachki.prep --raw arbeit/raw --hui arbeit/hui/others_Clean.zip --en arbeit/en --out arbeit/data
"""
import argparse
import os
import urllib.request

HF = "https://huggingface.co/"
DATEIEN = [("charactr/vocos-mel-24khz/resolve/main/pytorch_model.bin", "vocos/pytorch_model.bin")]
DATEIEN += [("datasets/Thorsten-Voice/TV-44kHz-Full/resolve/main/TV-2021.06-Emotional/train-%05d-of-00002.parquet" % i,
             "raw/TV-2021.06-Emotional_train-%05d-of-00002.parquet" % i) for i in range(2)]
DATEIEN += [("datasets/Thorsten-Voice/TV-44kHz-Full/resolve/main/TV-2021.02-Neutral/train-%05d-of-00015.parquet" % i,
             "raw/TV-2021.02-Neutral_train-%05d-of-00015.parquet" % i) for i in range(5)]
DATEIEN += [("datasets/mythicinfinity/libritts_r/resolve/main/data/train.clean.100/train.clean.100-%05d-of-00018.parquet" % i,
             "en/train.clean.100-%05d-of-00018.parquet" % i) for i in range(18)]
DATEIEN += [("datasets/iqrabatool/hui-audio-corpus-german-other-dataset/resolve/main/others_Clean.zip", "hui/others_Clean.zip")]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ziel", required=True)
    a = ap.parse_args()
    for url, rel in DATEIEN:
        dst = os.path.join(a.ziel, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        if os.path.exists(dst):
            print("vorhanden:", rel)
            continue
        print("lade", rel, "...", flush=True)
        tmp = dst + ".teil"
        with urllib.request.urlopen(HF + url) as r, open(tmp, "wb") as f:
            n = 0
            while True:
                b = r.read(1 << 22)
                if not b:
                    break
                f.write(b)
                n += len(b)
                print("\r  %.0f MB" % (n / 1e6), end="", flush=True)
        os.replace(tmp, dst)
        print()
    print("fertig")


if __name__ == "__main__":
    main()
