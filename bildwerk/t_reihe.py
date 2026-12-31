"""Schneller Evara-Reihentest: Vorlage, Farbflaechen und Texturen aus der App, Netze in PyTorch. python3 t_reihe.py AUS.jpg VERSUCH "Text" ...   (F: davor = Evara Fuchs)"""
import sys,json,time,base64;AUS,A0,PR=sys.argv[1],int(sys.argv[2]),sys.argv[3:];sys.argv=['x','5'];from proben6 import *;import cv2,pickle;from playwright.sync_api import sync_playwright
src=open('/home/claude/own/t_schritte2.py').read();JS=src[src.index("JS='''")+6:src.index("''')",src.index("JS='''")) if "''')" in src else src.index("'''\nwith")];JS=JS[:JS.index(' let y=await lichtBild')]+' return JSON.stringify({f2:b(L.f2),tx:b(T.f),k:L.k,n:T.n,wort:v.ids.map(i=>LEX.v[i])})}';JS=JS.replace('async([q,ws,i])','async([q,ws,i])')
d_=lambda s:cv2.imdecode(np.frombuffer(base64.b64decode(s.split(',')[1]),np.uint8),1)[...,::-1];Z=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);g=b.new_page();g.set_default_timeout(300000);g.goto('file:///home/claude/own/out/bildwerk.html');time.sleep(.5);g.evaluate('async()=>{await start();await ladeTex();}');t=time.time()
    for i,q in enumerate(PR):
        try:d=json.loads(g.evaluate(JS,[q,A0,i]));Z.append((q,d_(d['f2']),d_(d['tx']),d['k'],d['wort']));print(q,d['k'],d['wort'],round(time.time()-t),flush=True)
        except Exception as e:print(q,'FEHLER',str(e)[:160],flush=True)
    b.close()
from PIL import Image as PI,ImageDraw as PD,ImageFont as PF
def schrift(c,t):q=PI.fromarray(c);PD.Draw(q).text((4,403),t,(30,40,36),PF.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',15));return np.array(q)
y=licht(Tn(np.stack([z[2] for z in Z])),0);o=u8(fest(y));pickle.dump(Z,open('/tmp/reihe.pkl','wb'));K=[]
for z,a in zip(Z,o):a=cv2.resize(a,(400,400),interpolation=cv2.INTER_AREA);c=np.full((424,406,3),245,np.uint8);c[:400,:400]=a;c=schrift(c,z[0]);K.append(c)
while len(K)%6:K.append(np.full((424,406,3),245,np.uint8))
cv2.imwrite(AUS,np.vstack([np.hstack(K[i:i+6]) for i in range(0,len(K),6)])[...,::-1],[1,90])
