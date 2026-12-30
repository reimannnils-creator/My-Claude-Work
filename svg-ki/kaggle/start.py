# alphart + visot: Training auf Kaggle T4 x2, je Modell eine Karte. Code ist unten eingebettet (bauen mit kaggle/packe.py).
import base64, glob, gzip, io, json, os, shutil, subprocess, sys, time, zipfile
CODE = "@@CODE@@"; STUNDEN = "@@STUNDEN@@"; WEITER = "@@WEITER@@"
if os.environ.get('KAGGLE_KERNEL_RUN_TYPE'):   # ohne zwei Karten sofort aufhoeren, damit kein GPU-Kontingent verpufft
    k = subprocess.run(['nvidia-smi', '-L'], capture_output=True, text=True).stdout; print(k, flush=True)
    if k.count('GPU ') < 2 or 'T4' not in k: sys.exit('Es fehlen zwei T4-Karten')
T0 = time.time(); DS, CD, AUS = '/tmp/ds', '/tmp/code', '/kaggle/working'
os.makedirs(DS, exist_ok=True); zipfile.ZipFile(io.BytesIO(base64.b64decode(CODE))).extractall(CD)
for n in ('alle.bin', 'text.json', 'klassen.txt', 'branchen.txt', 'varianten.txt', 'kurve-daten'): shutil.copy(glob.glob(f'/kaggle/input/**/{n}', recursive=True)[0], f'{DS}/{n}')
g = glob.glob('/kaggle/input/**/alle.jsonl*', recursive=True)[0]
g = g if os.path.isfile(g) else glob.glob(g + '/*')[0]
with (gzip.open(g, 'rb') if open(g, 'rb').read(2) == b'\x1f\x8b' else open(g, 'rb')) as a, open(DS + '/alle.jsonl', 'wb') as b: shutil.copyfileobj(a, b, 1 << 24)
os.chmod(DS + '/kurve-daten', 0o755)
print(subprocess.run('nvidia-smi -L; nproc; free -g | head -2; ls -la /tmp/ds; python -c "import torch;print(torch.__version__)"', shell=True, capture_output=True, text=True).stdout, flush=True)
def los(m, karte, budget, lr, rest, komp):
    aus = f'{AUS}/{"alphart" if m == "A" else "visot"}'; os.makedirs(aus, exist_ok=True); c = [sys.executable, '-m', 'svgki.training', '--modell', m, '--daten', DS, '--aus', aus, '--stunden', f'{rest:.3f}', '--budget', str(budget), '--lr', str(lr), '--threads', '1', '--pruef', '1024', '--alle', '4000']
    if m == 'A': c += ['--opt', 'adamw']          # alphart: Muon stand unter Verdacht (30.12., ohne Kontrolllauf); AdamW lief beim ersten Modell gut
    w = glob.glob(f'/kaggle/input/**/{os.path.basename(aus)}/weiter.pt', recursive=True) if WEITER == 'ja' else []
    if os.path.exists(aus + '/weiter.pt'): w = [aus + '/weiter.pt']          # Neustart: dort weiter, nicht von vorn
    elif os.path.exists(aus + '/modell.pt'): os.replace(aus + '/modell.pt', aus + '/modell_vor_neustart.pt')
    if w: c += ['--weiter', w[0]]
    if komp: c += ['--kompiliere']                                             # nur visot: feste Stapelform, rund ein Drittel schneller
    return subprocess.Popen(c, cwd=CD, env=dict(os.environ, CUDA_VISIBLE_DEVICES=str(karte), OMP_NUM_THREADS='1', PYTORCH_CUDA_ALLOC_CONF='expandable_segments:True'), stdout=open(f'{aus}/ausgabe.txt', 'a'), stderr=subprocess.STDOUT)
ziel = T0 + float(STUNDEN) * 3600; P = {'A': [0, 26000, 6e-4], 'B': [1, 96, 4e-4]}; L = {m: (los(m, *v, (ziel - time.time()) / 3600, m == 'B'), time.time()) for m, v in P.items()}; versuche = {'A': 0, 'B': 0}; offen = set(P); z = 0
while offen:
    time.sleep(20); z += 1
    for m in list(offen):
        p, t = L[m]
        if p.poll() is None: continue
        if p.returncode != 0 and versuche[m] < 3 and ziel - time.time() > 900:   # z. B. Speicher voll -> kleinerer Stapel
            versuche[m] += 1; P[m][1] = int(P[m][1] * .75); print('Neustart', m, P[m], flush=True); L[m] = (los(m, *P[m], (ziel - time.time()) / 3600, False), time.time())
        else: offen.discard(m)
    if z % 15 == 0 or not offen:
        for n in ('alphart', 'visot'):
            try: print(round((time.time() - T0) / 60), n, [l for l in open(f'{AUS}/{n}/ausgabe.txt').read().splitlines() if l][-1][:300], flush=True)
            except Exception as e: print(n, e, flush=True)
for n in ('alphart', 'visot'): print('=====', n); print(open(f'{AUS}/{n}/ausgabe.txt').read()[-6000:], flush=True)
