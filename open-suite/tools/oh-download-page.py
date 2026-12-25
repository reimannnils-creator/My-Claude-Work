#!/usr/bin/env python3
"""Baut eine Downloadseite für ein OpenHarness-Paket: python3 tools/oh-download-page.py win|mac <paket.zip> <Zielordner>
Das ZIP wird in Teile zu 20 MB zerlegt (Base64-Text), die Seite setzt sie zusammen, prüft SHA-256 und speichert."""
import base64, hashlib, os, sys
kind, src, out = sys.argv[1:4]; V = open(os.path.join(os.path.dirname(__file__), '../VERSION')).read().strip(); os.makedirs(out, exist_ok=True)
d = open(src, 'rb').read(); n = 20000001; parts = [d[i:i + n] for i in range(0, len(d), n)]; pre = 'v' + V.replace('.', '') + '-'
for i, p in enumerate(parts): open(f'{out}/{pre}{i:02d}.txt', 'wb').write(base64.b64encode(p))
sha = hashlib.sha256(d).hexdigest(); name = os.path.basename(src)
T = {
 'win': ('OpenHarness Installer', 'Windows 10 und 11, 64 Bit · Version ' + V, ['ZIP entpacken und das Setup starten.', 'Zeigt Windows „Der Computer wurde geschützt“: „Weitere Informationen“, dann „Trotzdem ausführen“. Der Installer ist nicht signiert.'], '', 'Download-Seite für den OpenHarness-Installer für Windows 64 Bit. Der Installer wird aus mehreren Teilen im Browser zusammengesetzt und geprüft.'),
 'mac': ('OpenHarness für Mac', 'Apple Silicon (M1 und neuer) · Version ' + V, ['ZIP entpacken und OpenHarness.app in den Ordner „Programme“ ziehen.', 'App einmal starten und den Hinweis schließen. Dann Systemeinstellungen › Datenschutz &amp; Sicherheit › „Dennoch öffnen“.'], '<details><summary>Die App startet trotzdem nicht?</summary><p>Dann diese Zeile im Terminal ausführen und noch einmal öffnen:</p><pre>xattr -cr /Applications/OpenHarness.app</pre></details>', 'Download-Seite für die OpenHarness-App für Mac mit Apple Silicon. Die Teile werden im Browser zusammengesetzt und geprüft.'),
}[kind]
page = f'''<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{T[0]}</title>
<meta name="claude:search" content="{T[4]}">
<style>body{{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b0c;color:#ececef;font:15px/1.5 ui-monospace,Menlo,Consolas,monospace}}*{{box-sizing:border-box}}main{{width:min(560px,92vw);padding:28px;border:1px solid #2a2a2e;background:#141416;margin:20px 0}}h1{{font-size:20px;margin:0 0 6px}}p,li{{color:#a9acb4}}p{{margin:6px 0 18px}}ol{{padding-left:22px;margin:18px 0 0}}li{{margin:6px 0}}button{{min-height:44px;padding:0 18px;border:0;background:#cfd3d8;color:#0b0b0c;font:inherit;font-weight:600;cursor:pointer}}button:disabled{{opacity:.5;cursor:default}}:focus-visible{{outline:2px solid #9fd630;outline-offset:2px}}.bar{{height:6px;background:#26262a;margin:16px 0 8px}}.bar i{{display:block;height:100%;width:0;background:#9fd630}}small{{color:#8b8e97;display:block;margin-top:18px;font-size:13px;overflow-wrap:anywhere}}summary{{cursor:pointer;margin-top:14px;min-height:32px}}pre{{background:#0b0b0c;border:1px solid #2a2a2e;padding:10px;margin:0;overflow:auto;color:#cfd3d8}}</style></head><body><main>
<h1>{T[0]}</h1><p>{T[1]}</p>
<button id="go">Laden (ZIP, {len(d) / 1e6:.0f} MB)</button><div class="bar"><i id="b"></i></div><div id="st" role="status">Bereit.</div>
<ol>{''.join(f'<li>{x}</li>' for x in T[2])}</ol>{T[3]}
<small>SHA-256: {sha}</small></main>
<script>
const N={len(parts)},SIZE={len(d)},SHA="{sha}",NAME="{name}";
const go=document.getElementById('go'),b=document.getElementById('b'),st=document.getElementById('st');
go.onclick=async()=>{{go.disabled=true;try{{const dl=await window.claude?.use?.('downloads');if(!dl)throw new Error('Speichern ist in dieser Ansicht nicht verfügbar. Öffne die Seite in claude.ai im Browser.');
 const all=new Uint8Array(SIZE);let o=0;
 for(let i=0;i<N;i++){{st.textContent='Teil '+(i+1)+' von '+N;const r=await fetch('{pre}'+String(i).padStart(2,'0')+'.txt');if(!r.ok)throw new Error('Teil '+(i+1)+' ist nicht erreichbar ('+r.status+')');const t=await r.text();
  for(let p=0;p<t.length;p+=4194304){{const bin=atob(t.slice(p,p+4194304));for(let k=0;k<bin.length;k++)all[o++]=bin.charCodeAt(k);}}b.style.width=((i+1)/N*100)+'%';}}
 st.textContent='Prüfe die Datei';const h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',all))].map(x=>x.toString(16).padStart(2,'0')).join('');
 if(o!==SIZE||h!==SHA)throw new Error('Die Datei kam unvollständig an. Bitte noch einmal laden.');
 await dl.save({{filename:NAME,data:new Blob([all],{{type:'application/zip'}})}});st.textContent=NAME+' ist gespeichert.';}}catch(e){{st.textContent=e?.code==='declined'?'Abgebrochen.':'Das hat nicht geklappt: '+(e?.message||e);}}go.disabled=false;}};
</script></body></html>'''
open(f'{out}/index.html', 'w').write(page); print(name, len(parts), len(d), sha)
