"""packe.py ZIELORDNER STUNDEN [weiter-kernel]: baut Kernel-Skript + Metadaten (privat, GPU, ohne Internet)."""
import base64, glob, io, json, os, sys, zipfile
KONTO = os.environ['KAGGLE_KONTO']  # eigener Kaggle-Kontoname
W = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); z, std = sys.argv[1:3]; quelle = sys.argv[3] if len(sys.argv) > 3 else ''; b = io.BytesIO()
with zipfile.ZipFile(b, 'w', zipfile.ZIP_DEFLATED) as f:
    for p in glob.glob(W + '/svgki/*.py') + [W + '/svgki/palette.json']: f.write(p, 'svgki/' + os.path.basename(p))
os.makedirs(z, exist_ok=True); s = open(W + '/kaggle/start.py').read().replace('@@CODE@@', base64.b64encode(b.getvalue()).decode()).replace('@@STUNDEN@@', std).replace('@@WEITER@@', 'ja' if quelle else 'nein'); open(z + '/start.py', 'w').write(s)
json.dump({'id': KONTO + '/alphart-visot-training', 'title': 'alphart-visot-training', 'code_file': 'start.py', 'language': 'python', 'kernel_type': 'script', 'is_private': 'true', 'enable_gpu': 'true', 'enable_internet': 'false', 'dataset_sources': [KONTO + '/alphart-visot-daten'], 'competition_sources': [], 'kernel_sources': [quelle] if quelle else []}, open(z + '/kernel-metadata.json', 'w'), indent=1); print(len(s))
