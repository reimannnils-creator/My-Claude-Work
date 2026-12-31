import os,base64,sys,numpy as np,cv2,time
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);g=b.new_page();g.on('console',lambda m:print('JS',m.text[:300]) if m.type=='error' else None);g.on('pageerror',lambda e:print('FEHLER',str(e)[:500]));g.goto('file:///home/claude/own/out/bildwerk.html');t=time.time()
    d=g.evaluate('''async(L)=>{await start();await ladeTex();const O=[];for(let k=0;k<L.length;k++){const s=L[k],r=rng(+%SAAT%+k),o=fuchsWahl(s,verstehe?verstehe(s).ids:[]);const ids=fuchsIds(o,r),t=performance.now(),v=await vorlageFuchs(o,ids,r);const c=document.createElement('canvas');zeige(c,v.f2,256);O.push([s,JSON.stringify(o),Math.round(performance.now()-t),c.toDataURL('image/png')]);}return O;}'''.replace('%SAAT%',os.environ.get('SAAT','100')),sys.argv[1:]) if g.evaluate("typeof verstehe")!='undefined' else None
    print(round(time.time()-t),'s');I=[]
    for s,o,ms,u in d:print(s,o,ms,'ms');open(f'/tmp/kleb_{len(I)}.png','wb').write(base64.b64decode(u.split(',')[1]));I.append(cv2.imdecode(np.frombuffer(base64.b64decode(u.split(',')[1]),np.uint8),1))
    while len(I)%8:I.append(np.zeros((256,256,3),np.uint8))
    cv2.imwrite('/tmp/kleb.png',np.vstack([np.hstack(I[i:i+8]) for i in range(0,len(I),8)]));b.close()
