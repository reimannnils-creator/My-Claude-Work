"""Wie in der App: fuer jeden Prompt aus /tmp/pe.txt drei Versuche, dazu ein genaues Protokoll (Vorlage, Punkte, Ausschnitt, Umfaerbung) -> /tmp/schritte.pkl"""
import base64,cv2,numpy as np,time,pickle,json
from playwright.sync_api import sync_playwright
PR=[q for q in open('/tmp/pe.txt').read().split('\n') if q]
JS='''async([q,s])=>{window.LOG=[];const P=CanvasRenderingContext2D.prototype;if(!window.HK){window.HK=1;const d=P.drawImage,c=P.scale;P.drawImage=function(...a){if(a.length===9)LOG.push(['draw',a[0].width,a[1],a[2],a[3]]);else if(a.length>=3)LOG.push(['draw',a[0].width,0,0,a[0].width]);return d.apply(this,a)};P.scale=function(...a){LOG.push(['spiegel']);return c.apply(this,a)};
 const w=wetter,f=farbton,u=umfaerben,h=window.herbst;const kopie=(ch)=>ch.map(x=>Float32Array.from(x));
 wetter=function(ch,o,ids,r){LOG.push(['wetter',ids.map(i=>LEX.v[i]).filter(x=>/^(night|sunset|sunrise|overcast|storm|rain|mist|flock)$/.test(x)).join(' ')]);return w(ch,o,ids,r)};farbton=function(p,z,x){LOG.push(['farbton',z.join(',')]);return f(p,z,x)};umfaerben=function(p,z,r){LOG.push(['fell',z]);return u(p,z,r)};if(h)herbst=function(a,b){LOG.push(['herbst']);return h(a,b)};}
 const F=q.startsWith('F:'),v=verstehe(q,''),r=rng(s);let L;if(F){window.FO=window.FO||{};const o=FO[q]=FO[q]||fuchsWahl(q,v.ids);L=await vorlageFuchs(o,fuchsIds(o,r),r);}else L=await vorlageEvara(v.ids,r);
 const c=document.createElement('canvas');zeige(c,L.f2,256);const T=F?[lib.fv.a[L.k],lib.fv.v[L.k],lib.fv.f[L.k],...lib.fv.o[L.k]]:lib.lay.t[L.k].map(i=>LEX.v[i]);return JSON.stringify({b:c.toDataURL('image/png'),k:L.k,u:L.u,voll:!!L.voll,ids:v.ids.map(i=>LEX.v[i]),t:T,log:LOG,n:F?lib.fv.a.length:lib.lay.t.length})}'''
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);g=b.new_page();g.on('pageerror',lambda e:print('FEHLER',str(e)[:500]));g.goto('file:///home/claude/own/out/Bildwerk Vorschau 5.html');time.sleep(.5);g.evaluate('async()=>{await start();await ladeTex();}');Z=[]
    for i,q in enumerate(PR):
        for s in range(3):
            d=json.loads(g.evaluate(JS,[q,s*977+i*31+900]));d['b']=cv2.imdecode(np.frombuffer(base64.b64decode(d['b'].split(',')[1]),np.uint8),1)[...,::-1];Z.append((i,s,q,d))
        print(q,[(z[3]['k'],z[3]['u'],z[3]['log']) for z in Z[-3:]][:1])
    b.close()
pickle.dump(Z,open('/tmp/schritte.pkl','wb'))
