"""Protokoll je Bild mit den Funktionen der App: Vorlage, Farbflaechen, Texturflaechen, Texturen, Foto, fertiges Bild -> /tmp/schritte2.pkl"""
import base64,cv2,numpy as np,time,pickle,json
from playwright.sync_api import sync_playwright
PR=[q for q in open('/tmp/pe.txt').read().split('\n') if q];W=[2,2,1,1,1,1,0,0,1,2,2,0,0,1,2,1];dec=lambda s:cv2.imdecode(np.frombuffer(base64.b64decode(s.split(',')[1]),np.uint8),1)[...,::-1]
JS='''async([q,ws,i])=>{const F=q.startsWith('F:'),v=verstehe(q,'');let L,r,s,ids,o;const fo=F?fuchsWahl(q,v.ids):null;for(let a=0;a<=ws;a++){s=a*977+i*31+900;r=rng(s);if(F){ids=fuchsIds(fo,r);L=await vorlageFuchs(fo,ids,r);}else{ids=v.ids;L=await vorlageEvara(ids,r,false,v.extra||[]);}}
 B.P='d.';B.setFox(F);o={ids:v.ids,seed:s,tids:F?[...fo.ort,...fo.wet].map(NW).filter(i=>i>0):v.ids};const T=await texturHilfe(L,o,ids,r,F),b=f=>{const c=document.createElement('canvas');zeige(c,f,Math.sqrt(f.length/3));return c.toDataURL('image/png')};
 let y=await lichtBild(chw(T.f,256),0,r);const f1=rgb(y);y=await doppelt(y,r,s+256,'s');const f2=rgb(y);nn.free(y);nn.drain();glaetten(f2,512);const K=await pixel([...new Set(T.liste.map(t=>t.t))]),kach={};for(const[t,p]of K){const c=document.createElement('canvas');c.width=c.height=160;const g=c.getContext('2d'),d=g.createImageData(160,160);d.data.set(p);g.putImageData(d,0,0);kach[t]=c.toDataURL('image/jpeg',.85);}
 return JSON.stringify({f2:b(L.f2),tx:b(T.f),licht:b(f1),fertig:b(f2),k:L.k,lab:[...T.lab],tid:[...T.tid],n:T.n,liste:T.liste,kach})}'''
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);g=b.new_page();g.set_default_timeout(600000);g.on('pageerror',lambda e:print('FEHLER',str(e)[:500]));g.goto('file:///home/claude/own/out/bildwerk.html');time.sleep(.5);g.evaluate('async()=>{await start();await ladeTex();}');Z=[]
    for i,q in enumerate(PR):
        t=time.time();d=json.loads(g.evaluate(JS,[q,W[i],i]))
        for k in('f2','tx','licht','fertig'):d[k]=dec(d[k])
        d['kach']={int(k):dec(x) for k,x in d['kach'].items()};Z.append(d);print(q,d['k'],d['n'],len(d['liste']),round(time.time()-t),'s',flush=True);pickle.dump(Z,open('/tmp/schritte2.pkl','wb'))
    b.close()
