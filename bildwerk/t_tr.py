import numpy as np,cv2,base64,json,io
from texlib import TX
from PIL import Image
from playwright.sync_api import sync_playwright
H=np.load('data/hi512.npy',mmap_mode='r');import pickle;from voc import I
T=pickle.load(open('data/hitok.pkl','rb'));P=[i for i,t in enumerate(T) if I['sky'] in t and (I['mountain'] in t or I['ocean'] in t or I['grass'] in t)][3:7]
im=lambda a:'data:image/png;base64,'+base64.b64encode(cv2.imencode('.png',a[...,::-1])[1]).decode()
F=pickle.load(open('fonts/fonts.pkl','rb'));fn={f[0]:base64.b64encode(f[2]).decode() for f in F}
J=[('holz','Zum Meer','rye',1250,'34,28,22','mitte'),('etikett','Waldhonig','lobster',1273,'60,34,20','rechts'),('banner','SOMMERFEST','bebas-neue',1216,'190,50,40','mitte'),('stein','Gipfel 2026','cinzel',1632,'0,0,0','links')]
with sync_playwright() as p:
    b=p.chromium.launch();g=b.new_page();g.on('pageerror',lambda e:print(e));g.set_content('<script>'+open('collage.js').read()+'</script>');O=[]
    for (k,s,f,t,c,pos),i in zip(J,P):
        d=g.evaluate('''async([bg,ti,k,s,f,c,pos])=>{const L=async(u)=>{const i=new Image;i.src=u;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d');g.drawImage(i,0,0);return g.getImageData(0,0,i.width,i.height).data};
         const F=new FontFace('X'+k,Uint8Array.from(atob(f),x=>x.charCodeAt(0)));await F.load();document.fonts.add(F);const B=await L(bg),T=await L(ti),im=new Float32Array(512*512*3);for(let i=0;i<512*512;i++)for(let j=0;j<3;j++)im[i*3+j]=B[i*4+j]/127.5-1;let a=.3;const t0=performance.now();Traeger.setze(im,512,k,s,'X'+k,T,c.split(',').map(Number),pos,()=>(a=(a*7.13+.31)%1));const ms=performance.now()-t0;
         const c2=document.createElement('canvas');c2.width=c2.height=512;const g=c2.getContext('2d'),d=g.createImageData(512,512);for(let i=0;i<512*512;i++){for(let j=0;j<3;j++)d.data[i*4+j]=(im[i*3+j]+1)*127.5;d.data[i*4+3]=255}g.putImageData(d,0,0);return[c2.toDataURL(),ms]}''',[im(H[i]),im(TX[t]),k,s,fn[f],c,pos])
        O.append(cv2.imdecode(np.frombuffer(base64.b64decode(d[0].split(',')[1]),np.uint8),1));print(k,round(d[1]),'ms')
    b.close()
cv2.imwrite('/tmp/tr.png',np.vstack([np.hstack(O[:2]),np.hstack(O[2:])]))
