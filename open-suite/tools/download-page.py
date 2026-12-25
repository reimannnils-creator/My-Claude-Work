#!/usr/bin/env python3
"""Baut die Downloadseite (build/downloads): vier ZIP-Pakete als Base64-Text plus index.html, die sie prüft und speichert."""
import base64, glob, hashlib, html, json, os, shutil, sys, zipfile
S = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); O = os.path.join(S, 'build/downloads'); V = open(os.path.join(S, 'VERSION')).read().strip(); R = os.path.join(S, 'release'); P = os.path.join(S, 'build/pakete')
for d in (O, P): shutil.rmtree(d, ignore_errors=True); os.makedirs(d)
APPS = json.load(open(os.path.join(S, 'tools/apps.json'))); LIES = os.path.join(S, 'native/shared/LIES-MICH.txt')
def pack(name, files):
    p = os.path.join(P, name)
    with zipfile.ZipFile(p, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for src, arc in files: z.write(src, arc)
        z.write(LIES, 'LIES-MICH.txt')
    d = open(p, 'rb').read(); t = name.rsplit('.', 1)[0] + '.txt'; open(os.path.join(O, t), 'w').write(base64.b64encode(d).decode()); return {'name': name, 'file': t, 'size': len(d), 'sha': hashlib.sha256(d).hexdigest()}
g = lambda pat: sorted(glob.glob(os.path.join(R, pat)))
def need(l, what):
    if not l: sys.exit('Fehlt: ' + what)
    return l
packs = {
  'windows': pack(f'OpenSuite-{V}-Windows.zip', [(f, os.path.basename(f)) for f in need(g(f'windows/OpenSuite-Setup-{V}.exe'), 'Windows')]),
  'macos': pack(f'OpenSuite-{V}-macOS.zip', [(f, os.path.basename(f)) for f in need(g(f'macos/*{V}*.dmg'), 'macOS')]),
  'ios': pack(f'OpenSuite-{V}-iOS.zip', [(f, os.path.basename(f)) for f in need(g(f'ios/*-{V}.ipa'), 'iOS')]),
  'html': pack(f'OpenSuite-{V}-HTML.zip', [(f, os.path.relpath(f, os.path.join(R, 'html'))) for f in need(g('html/*/index.html'), 'HTML')]),
}
icons = ''.join(f'<li><img src="data:image/svg+xml;base64,{base64.b64encode(open(os.path.join(S, "shared/icons", a["icon"] + ".svg"), "rb").read()).decode()}" alt="">{html.escape(a["name"])}</li>' for a in APPS)
rows = [
  ('windows', 'Windows', 'Ein Installer für alle zwölf Apps', 'Windows 10 und 11, 64 Bit. Entpacken und das Setup starten. Zeigt Windows „Der Computer wurde geschützt“: Weitere Informationen, dann Trotzdem ausführen.'),
  ('macos', 'macOS', 'Ein Disk-Image mit allen zwölf Apps', 'Ab macOS 14.5, Apple Silicon und Intel. Apps in den Ordner Programme ziehen. Beim ersten Start: Systemeinstellungen, Datenschutz & Sicherheit, Dennoch öffnen.'),
  ('ios', 'iPhone und iPad', 'Dreizehn IPA-Dateien, mit OpenHarness', 'Ab iOS 17.5. Die Dateien sind unsigniert. Installieren geht mit deiner Apple-ID über Sideloadly oder AltStore.'),
  ('html', 'index.html', 'Dreizehn einzelne Dateien, mit OpenHarness', 'Doppelklick öffnet die App im Browser, ohne Internet und ohne Installation. OpenHarness braucht Internet für das Modell.'),
]
body = ''.join(f'<section><div class="h"><h2>{t}</h2><button data-k="{k}">Laden <span>{packs[k]["size"]/1e6:.1f} MB</span></button></div><p class="s">{s}</p><p>{d}</p><div class="st" id="st-{k}" role="status"></div></section>' for k, t, s, d in rows)
page = f'''<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Open Suite Downloads</title>
<meta name="claude:search" content="Downloads der Open Suite {V}: Windows-Installer, macOS-Disk-Image, iOS-IPAs und eigenständige index.html-Dateien.">
<style>
:root{{color-scheme:light dark;--bg:#f5f5f7;--fg:#1d1d1f;--mu:#5f5f66;--ln:#d8d8dd;--bt:#1d1d1f;--bf:#fff}}
@media(prefers-color-scheme:dark){{:root{{--bg:#161617;--fg:#f2f2f4;--mu:#a0a0a8;--ln:#333337;--bt:#f2f2f4;--bf:#161617}}}}
:root[data-theme=light]{{--bg:#f5f5f7;--fg:#1d1d1f;--mu:#5f5f66;--ln:#d8d8dd;--bt:#1d1d1f;--bf:#fff}}:root[data-theme=dark]{{--bg:#161617;--fg:#f2f2f4;--mu:#a0a0a8;--ln:#333337;--bt:#f2f2f4;--bf:#161617}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 -apple-system,"Segoe UI",system-ui,sans-serif}}main{{max-width:760px;margin:0 auto;padding:48px 20px 72px}}
h1{{font-size:32px;line-height:1.15;letter-spacing:-.02em;margin:0 0 6px}}h2{{font-size:20px;letter-spacing:-.01em;margin:0}}p{{margin:4px 0 0;color:var(--mu);max-width:62ch}}p.s{{color:var(--fg)}}
ul{{list-style:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px 16px;margin:28px 0 12px;padding:0}}li{{display:flex;align-items:center;gap:9px;font-size:14px}}li img{{width:28px;height:28px}}
section{{border-top:1px solid var(--ln);padding:22px 0}}.h{{display:flex;align-items:center;justify-content:space-between;gap:16px}}button{{min-height:44px;padding:0 18px;border:0;border-radius:11px;background:var(--bt);color:var(--bf);font:600 15px/1 inherit;font-family:inherit;cursor:pointer;white-space:nowrap}}button span{{font-weight:400;opacity:.75;margin-left:4px}}button:disabled{{opacity:.5}}button:focus-visible,a:focus-visible{{outline:3px solid #0a84ff;outline-offset:2px}}.st{{font-size:14px;margin-top:8px;min-height:21px}}a{{color:inherit}}
</style></head><body><main><h1>Open Suite {V}</h1><p>Zwölf Apps für Dokumente, Medien und Ideen. Alles bleibt auf deinem Gerät.</p><ul>{icons}</ul>{body}
<section><h2>OpenHarness für den Schreibtisch</h2><p>Die vollständige Fassung mit Code-Modus, lokalen Modellen und OpenDive ist größer und hat eigene Seiten: <a href="https://claude.ai/artifact/JrigTCyMzksQZDuzctVirU" target="_blank" rel="noopener">Windows</a> und <a href="https://claude.ai/artifact/T6dM9iZNCyUT3jKJGnV7md" target="_blank" rel="noopener">Mac</a>.</p></section></main>
<script>
const P={json.dumps(packs)};
document.querySelectorAll('button[data-k]').forEach(b=>b.onclick=async()=>{{const p=P[b.dataset.k],st=document.getElementById('st-'+b.dataset.k);b.disabled=true;st.textContent='Wird geladen …';
 try{{const dl=await window.claude?.use?.('downloads');const r=await fetch(p.file);if(!r.ok)throw new Error('Datei nicht erreichbar ('+r.status+')');const s=atob(await r.text()),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);
  const h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',a))].map(x=>x.toString(16).padStart(2,'0')).join('');if(h!==p.sha)throw new Error('Die Datei kam unvollständig an. Bitte noch einmal laden.');
  const f=new Blob([a],{{type:'application/zip'}});if(dl)await dl.save({{filename:p.name,data:f}});else{{const l=document.createElement('a');l.href=URL.createObjectURL(f);l.download=p.name;l.click();}}st.textContent=p.name+' ist gespeichert.';}}
 catch(e){{st.textContent=e?.code==='declined'?'Abgebrochen.':'Das hat nicht geklappt: '+(e?.message||e);}}b.disabled=false;}});
</script></body></html>'''
open(os.path.join(O, 'index.html'), 'w').write(page); [print(k, v['size'], v['sha'][:12]) for k, v in packs.items()]
