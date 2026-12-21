"""Baut ein eigenständiges Kaggle-Skript (kaggle_train.py), das den Code eingebettet enthält und
auf einer Kaggle-GPU Daten lädt, trainiert, exportiert und bewertet.

Aufruf: python werkzeuge/kaggle_bauen.py [--steps 60000] [--hours 6]
"""
import argparse
import base64
import io
import os
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VORLAGE = r'''
import base64, io, os, subprocess, sys, zipfile, shutil, glob
CODE = "@@CODE@@"
W = "/kaggle/working"
T = "/kaggle/temp/sprachki" if os.path.isdir("/kaggle") else os.path.abspath("arbeit")
os.makedirs(T, exist_ok=True)
zipfile.ZipFile(io.BytesIO(base64.b64decode(CODE))).extractall(T + "/code")
os.chdir(T + "/code")

def run(cmd, log=None):
    print(">>", cmd, flush=True)
    p = subprocess.Popen(cmd, shell=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    f = open(log, "a") if log else None
    for line in p.stdout:
        if f:
            f.write(line); f.flush()
        if not log or "Schritt" in line and ("VAL" in line or "00 |" in line) or "ENDE" in line or "Gerät" in line or "Error" in line or "Traceback" in line:
            print(line, end="", flush=True)
    p.wait()
    if p.returncode:
        if log:
            print(open(log).read()[-3000:])
        raise SystemExit("Fehler bei: " + cmd)

run("nvidia-smi -L || true")
run("df -h /kaggle/temp /kaggle/working 2>/dev/null | tail -2 || true")
run(sys.executable + " -m pip install -q phonemizer espeakng-loader onnx onnxruntime soundfile faster-whisper onnxscript 2>&1 | tail -2")
# Start-Checkpoint: bevorzugt das Ergebnis eines vorherigen Laufs (als Notebook-Quelle angehängt), neuester zuerst
DS = sorted(glob.glob("/kaggle/input/**/ckpt/last.pt", recursive=True), key=os.path.getmtime, reverse=True)
DS += sorted(glob.glob("/kaggle/input/**/start.pt", recursive=True), key=lambda p: "sprachki-ckpt" not in p)
META = glob.glob("/kaggle/input/sprachki-daten/**/meta.jsonl", recursive=True) or glob.glob("/kaggle/input/**/meta.jsonl", recursive=True)
EXTRA = ",".join(os.path.dirname(p) for p in glob.glob("/kaggle/input/sprachki-kokoro/**/meta.jsonl", recursive=True))
if DS and META:
    # vorbereitete private Datensätze (Mel-Daten, Vocoder, Start-Checkpoint; neuerer Stand in sprachki-ckpt)
    run("ls -la /kaggle/input/* | head -30")
    DATA = os.path.dirname(META[0])
    VOC = glob.glob("/kaggle/input/**/vocos.bin", recursive=True)[0]
    INIT = " --init " + DS[0]
    if EXTRA:
        INIT += " --extra " + EXTRA
    print("Start-Checkpoint:", DS[0], "| Zusatzdaten:", EXTRA or "keine", flush=True)
else:
    run(sys.executable + " werkzeuge/daten_laden.py --ziel %s 2>&1 | grep -v MB" % T)
    run(sys.executable + " -m sprachki.prep --raw %s/raw --hui %s/hui/others_Clean.zip --en %s/en --en_cap 60 --out %s/data 2>&1 | tail -3" % (T, T, T, T))
    os.remove(T + "/hui/others_Clean.zip")
    DATA, VOC, INIT = T + "/data", T + "/vocos/pytorch_model.bin", ""
os.makedirs(W + "/ckpt", exist_ok=True)
run(sys.executable + " -m sprachki.train --data %s --out %s/ckpt --steps @@STEPS@@ --hours @@HOURS@@ --max_frames @@FRAMES@@ --lr 4e-4 --ema 0.9995 --workers 3 --hui_max 100@@EXTRA@@%s" % (DATA, W, INIT), log=W + "/train.log")
for z in glob.glob(W + "/ckpt/schritt_*.pt"):
    os.remove(z)
try:
    run(sys.executable + " -m sprachki.export --ckpt %s/ckpt/last.pt --vocos %s --data %s --voices sprachki/stimmen.json%s --out %s/modell 2>&1 | grep -E 'len_scale|exportiert|Error|Traceback'" % (W, VOC, DATA, (" --extra " + EXTRA) if EXTRA else "", W))
    run(sys.executable + " werkzeuge/bewertung.py --modell %s/modell --aus %s/proben --n 2 2>&1 | grep -v -i warn | tail -20" % (W, W))
except SystemExit as e:
    print("Export/Bewertung fehlgeschlagen:", e)
print("FERTIG")
'''


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--steps", type=int, default=60000)
    ap.add_argument("--hours", type=float, default=6.0)
    ap.add_argument("--frames", type=int, default=16000)
    ap.add_argument("--extra", default="", help="zusätzliche Trainingsargumente, z. B. '--cfg_drop 0.15'")
    ap.add_argument("--aus", default=os.path.join(ROOT, "kaggle_train.py"))
    a = ap.parse_args()
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for d in ("sprachki", "werkzeuge"):
            for f in sorted(os.listdir(os.path.join(ROOT, d))):
                if f.endswith((".py", ".json")) and f != "kaggle_bauen.py":
                    z.write(os.path.join(ROOT, d, f), d + "/" + f)
    s = VORLAGE.replace("@@CODE@@", base64.b64encode(buf.getvalue()).decode()).replace("@@STEPS@@", str(a.steps))
    s = s.replace("@@HOURS@@", str(a.hours)).replace("@@FRAMES@@", str(a.frames)).replace("@@EXTRA@@", (" " + a.extra.strip()) if a.extra.strip() else "")
    open(a.aus, "w").write(s.lstrip())
    print(a.aus, len(s) // 1024, "KB")


if __name__ == "__main__":
    main()
