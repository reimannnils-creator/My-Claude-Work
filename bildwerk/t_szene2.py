import sys,base64,cv2,numpy as np,time
from playwright.sync_api import sync_playwright
PR=[q for q in open(sys.argv[1]).read().split('\n') if q] if len(sys.argv)>1 else ['Rotes Auto auf einer Straße','Blaues Auto am Strand','Tasse Kaffee auf dem Holztisch','Schwarzes Handy, Produktfoto','Hund auf der Wiese','Teddybär auf dem Holztisch','Schwan auf dem See','Adler über den Bergen','Hai im Meer','Sofa im Wohnzimmer','Elefant','Pinguin im Schnee','Grüne Flasche, Werbung','Pizza','Löwe bei Sonnenuntergang','Gelbes Motorrad in der Wüste','Burger','Katze im Garten','Rote Handtasche, rosa Hintergrund','Eule im Wald bei Nacht','Pferd auf der Wiese im Nebel','Uhr','Roter Schuh, weißer Hintergrund','Lila Vase auf dem Tisch','LKW auf der Straße','Frosch','Schildkröte','Apfel auf dem Holztisch','Kuh auf der Wiese','Heißluftballon']
N=int(sys.argv[2]) if len(sys.argv)>2 else 2
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);g=b.new_page();g.on('pageerror',lambda e:print('FEHLER',str(e)[:500]));g.goto('file:///home/claude/own/out/bildwerk.html');time.sleep(.5);g.evaluate('async()=>{await start();await ladeTex();}');Z=[]
    for i,q in enumerate(PR):
        for s in range(N):
            t=time.time();d=g.evaluate('''async([q,s])=>{const v=verstehe(q,''),r=rng(s),L=q.startsWith('F:')?await (async()=>{window.FO=window.FO||{};const o=FO[q]=FO[q]||fuchsWahl(q,v.ids);return vorlageFuchs(o,fuchsIds(o,r),r)})():await vorlageEvara(v.ids,r);if(!L)return v.ids.map(i=>LEX.v[i]).join(' ');const c=document.createElement('canvas');zeige(c,L.f2,256);return c.toDataURL('image/png')}''',[q,s*977+i*31+int(sys.argv[3]) if len(sys.argv)>3 else s*977+i*31])
            if not d.startswith('data'):print(q,'->',d);a=np.full((256,256,3),255,np.uint8)
            else:a=cv2.imdecode(np.frombuffer(base64.b64decode(d.split(',')[1]),np.uint8),1);cv2.imwrite(f'/tmp/sz_{i}_{s}.png',a)
            a=a.copy();cv2.putText(a,q[:34].replace('ß','ss').replace('ä','ae').replace('ö','oe').replace('ü','ue'),(4,14),0,.42,(0,0,255),1);Z.append(a)
    b.close()
while len(Z)%8:Z.append(np.full((256,256,3),255,np.uint8))
cv2.imwrite('/tmp/szenen.jpg',np.vstack([np.hstack(Z[i:i+8]) for i in range(0,len(Z),8)]),[1,86])
