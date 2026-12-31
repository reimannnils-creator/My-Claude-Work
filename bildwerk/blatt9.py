"""Probenblatt: Evara und Evara Fuchs mit 3 Versuchen je Motiv, der Pruefer der App waehlt; dazu beide Diffusionsnetze aus /tmp/b8.npz. python3 blatt9.py NAME"""
import sys,json,time,base64;NAME=sys.argv[1];sys.argv=['x','5'];src=open('/home/claude/own/blatt6.py').read();src=src[:src.index('hn,fn=netz4(')];exec(src);from playwright.sync_api import sync_playwright
t_=open('/home/claude/own/t_reihe.py').read();exec(t_[t_.index("src=open("):t_.index("Z=[]\n")]);Z=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);g=b.new_page();g.set_default_timeout(300000);g.goto('file:///home/claude/own/out/bildwerk.html');time.sleep(.5);g.evaluate('async()=>{await start();await ladeTex();}')
    for i,q in enumerate(P):Z.append([(lambda d:(d_(d['tx']),d['k']))(json.loads(g.evaluate(JS,[q,a,i]))) for a in range(3)])
    b.close()
Y=licht(Tn(np.stack([z[0] for q in Z for z in q])),0);z=enc(F.avg_pool2d(Y,2)).float();hn,fn=netz4('gpu/stand/haupt.pt'),netz4('gpu/stand/fuchs.pt');J=[]
for i in range(16):
    f=i>=8;h=UQ['f' if f else 'h'];W=(WF[i-8] if f else WE[i]);J.append(int(np.argmax(punkte(h,mk(fn if f else hn,z[i*3:i*3+3].numpy(),[NF] if f else ()),[W]*3,h['echt'],h.get('max',1.5)))))
print('gewaehlt',J,[Z[i][J[i]][1] for i in range(16)]);o=u8(fest(Y[[i*3+J[i] for i in range(16)]]));q=np.load('/tmp/b8.npz');np.savez('/tmp/b9.npz',a=o[:8],b=o[8:],c=q['c'],d=q['d'])
s=open('/home/claude/own/blatt6.py').read();exec(s[s.index('def blatt('):s.index("blatt([('Evara'")]);blatt([('Evara',o[:8],P[:8]),('Evara Fuchs',o[8:],P[8:])],f'out/Ergebnisse {NAME} Teil 1.jpg');blatt([('Diffusion Fuchs',q['d'],P[8:]),('Diffusion',q['c'],P[:8])],f'out/Ergebnisse {NAME} Teil 2.jpg')
