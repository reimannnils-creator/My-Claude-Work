"""export.py modell.pt ziel.bin: EMA-Gewichte als int8 (Skala je Zeile) fuer die Browser-App."""
import json, os, struct, sys
import numpy as np, torch

def lade(pfad):
    z = torch.load(pfad, map_location='cpu', weights_only=False)
    return z['konfig'], {n: v.float().numpy() for n, v in z['ema'].items()}, z['text']

def q8(m):
    s = np.abs(m).max(1) / 127; s[s == 0] = 1
    return np.round(m / s[:, None]).astype(np.int8), s.astype(np.float32)

def ist_matrix(n): return n.endswith('.weight') and not n.startswith('slot')
def form(n, v): return v.reshape(v.shape[0], -1) if n.startswith('st.') and v.ndim == 4 else v

def schreibe(pfad, ziel):
    k, sd, text = lade(pfad); blob = bytearray(); tab = {}
    def lege(a):
        blob.extend(b'\0' * (-len(blob) % 16)); o = len(blob); blob.extend(a.tobytes()); return o
    for n, v in sd.items():
        v = form(n, v)
        if ist_matrix(n) and v.ndim == 2:
            w, s = q8(v); tab[n] = {'t': 'i8', 'r': w.shape[0], 'c': w.shape[1], 'o': lege(w), 's': lege(s)}
        else: tab[n] = {'t': 'f32', 'n': v.size, 'o': lege(v.astype(np.float32))}
    pal = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'svgki', 'palette.json')))
    kopf = json.dumps({'konfig': k, 'text': text, 'palette': pal, 't': tab}, ensure_ascii=False, separators=(',', ':')).encode()
    kopf += b' ' * (-(8 + len(kopf)) % 16)
    with open(ziel, 'wb') as f: f.write(b'SVGM' + struct.pack('<I', len(kopf)) + kopf + blob)
    return (8 + len(kopf) + len(blob)) / 1e6

if __name__ == '__main__': print(f'{sys.argv[2]}: {schreibe(*sys.argv[1:3]):.1f} MB')
