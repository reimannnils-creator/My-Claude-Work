"""HTTP-Server fuer alphart (Text -> SVG) oder visot (SVG -> Beschreibung). Hoert nur auf 127.0.0.1;
Keys, Grenzen und CORS macht die vorgeschaltete KI-API.   python server.py alphart|visot   (Umgebung: PORT, MODELL, STAND)"""
import json, os, random, subprocess, sys, threading, time
import xml.etree.ElementTree as ET
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np, torch

WURZEL = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, WURZEL)
from svgki.zeichne import lade, zeichne, stil_aus_text
from svgki.beschreibe import beschreibe
from svgki import svg as G

ART = sys.argv[1]; STAND = os.environ.get('STAND', ''); SPERRE = threading.Lock(); MAX_SVG = 300_000
torch.set_num_threads(int(os.environ.get('THREADS', 4)))
MODELL, TX = lade(os.environ['MODELL'])

class Fehler(Exception): pass

def zahl(a, name, wert, von, bis, typ=float):
    v = a.get(name, wert)
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not von <= v <= bis: raise Fehler(f'"{name}" muss eine Zahl von {von} bis {bis} sein')
    return typ(v)

def alphart(a):
    text = a.get('text')
    if not isinstance(text, str) or not text.strip() or len(text) > 200: raise Fehler('"text" fehlt oder ist laenger als 200 Zeichen')
    stil = a.get('stil') or stil_aus_text(text)
    if stil is not None and stil not in G.STILE: raise Fehler('"stil" muss einer von ' + ', '.join(G.STILE) + ' sein')
    n = zahl(a, 'anzahl', 1, 1, 4, int); temp = zahl(a, 'temperatur', 0.75, 0.1, 1.5); cfg = zahl(a, 'cfg', 2.0, 1.0, 5.0)
    seed = zahl(a, 'seed', random.randrange(1 << 31), 0, 1 << 31, int); groesse = zahl(a, 'groesse', 240, 16, 4096, int); t0 = time.time()
    with SPERRE: r = zeichne(MODELL, TX, [text.strip()] * n, [stil] * n, temp, cfg=cfg, seed=seed)
    r.sort(key=lambda x: (not x[2], -x[1]))
    bilder = [{'svg': G.to_svg(t, groesse), 'sicherheit': round(float(np.exp(l)), 3), 'fertig': bool(f)} for t, l, f in r]
    return {'modell': 'alphart', 'stand': STAND, 'text': text, 'stil': stil, 'seed': seed, 'bilder': bilder, 'sekunden': round(time.time() - t0, 1)}

def raster(svg):
    """prueft ein fremdes SVG (keine Verweise nach aussen) und rendert es in einem begrenzten Unterprozess"""
    if not isinstance(svg, str) or not svg.strip(): raise Fehler('"svg" fehlt')
    if len(svg.encode()) > MAX_SVG: raise Fehler(f'SVG zu gross (hoechstens {MAX_SVG // 1000} KB)')
    if '<!DOCTYPE' in svg or '<!ENTITY' in svg: raise Fehler('DOCTYPE und ENTITY sind nicht erlaubt')
    try: wurzel = ET.fromstring(svg.encode())
    except (ET.ParseError, ValueError, LookupError): raise Fehler('kein gueltiges SVG')
    if wurzel.tag.split('}')[-1] != 'svg': raise Fehler('kein gueltiges SVG')
    for e in wurzel.iter():
        if e.tag.split('}')[-1] in ('image', 'feImage'): raise Fehler('eingebettete Bilder werden nicht unterstuetzt')
        for k, v in e.attrib.items():
            if k.split('}')[-1] == 'href' and not v.strip().startswith('#'): raise Fehler('Verweise nach aussen sind nicht erlaubt')
    if '}' not in wurzel.tag: svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"', 1)
    px = MODELL.k.px
    try: p = subprocess.run([sys.executable, '-m', 'svgki.rastern', str(px)], input=svg.encode(), capture_output=True, cwd=WURZEL, timeout=20)
    except subprocess.TimeoutExpired: raise Fehler('SVG ist zu aufwendig zum Rendern')
    if p.returncode != 0 or len(p.stdout) != px * px * 3: raise Fehler('SVG laesst sich nicht rendern')
    return np.frombuffer(p.stdout, np.uint8).reshape(px, px, 3)

def visot(a):
    sprache = a.get('sprache', 'en')
    if sprache not in ('en', 'de'): raise Fehler('"sprache" muss "en" oder "de" sein')
    breite = zahl(a, 'breite', 4, 1, 4, int); t0 = time.time(); b = raster(a.get('svg'))
    with SPERRE: e = beschreibe(MODELL, TX, [b], sprache, breite)[0]
    ausgabe = '{main_object=%s; details=%s}' % (json.dumps(e['main_object'], ensure_ascii=False), json.dumps(e['details'], ensure_ascii=False))
    return {'modell': 'visot', 'stand': STAND, **e, 'format': ausgabe, 'sekunden': round(time.time() - t0, 1)}

PFAD, TUE, HILFE = {
    'alphart': ('zeichne', alphart, {'text': 'Was gezeichnet werden soll (Pflicht, deutsch oder englisch)', 'stil': 'optional: ' + ', '.join(G.STILE), 'anzahl': '1-4 Entwuerfe, bester zuerst', 'temperatur': '0.1-1.5', 'cfg': '1-5, hoeher = naeher am Text', 'seed': 'optional, gleiches Bild wieder', 'groesse': 'Breite und Hoehe im SVG, Standard 240'}),
    'visot': ('beschreibe', visot, {'svg': 'SVG als Text (Pflicht, ohne eingebettete Bilder, hoechstens 300 KB)', 'sprache': 'en (Standard) oder de'}),
}[ART]

class H(BaseHTTPRequestHandler):
    timeout = 60
    def _json(self, code, daten):
        body = json.dumps(daten, ensure_ascii=False).encode()
        self.send_response(code); self.send_header('content-type', 'application/json; charset=utf-8'); self.send_header('content-length', str(len(body))); self.end_headers(); self.wfile.write(body)

    def do_GET(self): self._json(200, {'ok': True, 'modell': ART, 'stand': STAND, 'aufruf': f'POST {PFAD} mit JSON', 'felder': HILFE})

    def do_POST(self):
        try:
            if self.path.split('?')[0].strip('/').split('/')[-1] != PFAD: return self._json(404, {'fehler': f'Pfad ist {PFAD}'})
            n = int(self.headers.get('content-length', 0))
            if not 0 < n <= 2 * MAX_SVG: raise Fehler('Anfrage leer oder zu gross')
            a = json.loads(self.rfile.read(n))
            if not isinstance(a, dict): raise Fehler('JSON-Objekt erwartet')
            self._json(200, TUE(a))
        except (Fehler, ValueError) as e: self._json(400, {'fehler': str(e)[:300]})
        except Exception as e:
            print('Fehler:', repr(e)[:500], flush=True); self._json(500, {'fehler': 'interner Fehler'})

print(ART, 'geladen', flush=True)
ThreadingHTTPServer(('127.0.0.1', int(os.environ.get('PORT', 8800))), H).serve_forever()
