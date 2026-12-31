# Kandidaten je Klasse: Foto in voller Groesse + Maske holen, zuschneiden, freistellen -> oi/teile_roh.pkl
import pickle,requests,zipfile,io,struct,time,sys,os,re;import numpy as np,cv2;from concurrent.futures import ThreadPoolExecutor as TP
from oiwahl import KL;KL['Fox']=('fox',9999)
cv2.setNumThreads(1);s=requests.Session();s.mount('https://',requests.adapters.HTTPAdapter(pool_maxsize=24));Z='https://storage.googleapis.com/openimages/v5/train-masks/train-masks-%s.zip'
class Fern:
    def __init__(f,u):f.u=u;f.p=0;f.n=int(s.head(u,timeout=30).headers['Content-Length'])
    def seekable(f):return True
    def readable(f):return True
    def seek(f,o,w=0):f.p=o if w==0 else f.p+o if w==1 else f.n+o;return f.p
    def tell(f):return f.p
    def read(f,n=-1):
        n=f.n-f.p if n<0 else min(n,f.n-f.p)
        if n<=0:return b''
        b=s.get(f.u,headers={'Range':f'bytes={f.p}-{f.p+n-1}'},timeout=120).content;f.p+=len(b);return b
K=pickle.load(open('oi/masken_fuchs.pkl','rb'));C=[]
import re as _r
ZIEL='oi/fuchs_roh.pkl'
for k,L in K.items():
    if 0 and k in('Wheel','Tire','Picture frame','Dress','Shirt','Curtain','Doll','Swimming pool','Porch','Countertop','Auto part','Barrel') or KL[k][0] in('fabric','wall','room'):continue
    q=[]
    for i,m,iou,b in L:
        x0,x1,y0,y1=b;a=(x1-x0)*(y1-y0);w=min(x0,1-x1,y0,1-y1)
        if iou<.7 or a<.04:continue
        q.append((iou+.5*min(a,.4)-.2*(w<.03),i,m,b))
    q.sort(reverse=True);C+=[(k,i,m,b) for _,i,m,b in q]
print(len(C),'Kandidaten',len({c[0] for c in C}),'Klassen',flush=True);t=time.time();V={}
for h in sorted({c[2][0] for c in C}):
    f=zipfile.ZipFile(Fern(Z%h));V[h]={i.filename:(i.header_offset,i.compress_size,i.compress_type,len(i.filename)) for i in f.infolist()};print(h,len(V[h]),round(time.time()-t),flush=True)
import zlib
def maske(m):
    o,c,ty,n=V[m[0]][m];b=s.get(Z%m[0],headers={'Range':f'bytes={o}-{o+30+n+300+c}'},timeout=60).content;a,e=struct.unpack('<HH',b[26:30]);d=b[30+a+e:30+a+e+c];return cv2.imdecode(np.frombuffer(d if ty==0 else zlib.decompress(d,-15),np.uint8),0)
def eins(c):
    k,i,m,b=c
    try:
        r=s.get(f'https://open-images-dataset.s3.amazonaws.com/train/{i}.jpg',timeout=30);im=cv2.imdecode(np.frombuffer(r.content,np.uint8),1);M=maske(m);H,W=im.shape[:2]
        x0,x1,y0,y1=b[0]*W,b[1]*W,b[2]*H,b[3]*H;t_=max(x1-x0,y1-y0)*1.06;X,Y=(x0+x1)/2-t_/2,(y0+y1)/2-t_/2
        if t_<200:return None
        A=np.float32([[384/t_,0,-X*384/t_],[0,384/t_,-Y*384/t_]]);sc=384/t_;q=im
        if sc<.6:q=cv2.GaussianBlur(im,(0,0),.42/sc)
        a=cv2.warpAffine(q,A,(384,384),flags=cv2.INTER_LINEAR if sc<1 else cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT);M=cv2.resize(M,(W,H),interpolation=cv2.INTER_LINEAR);z=cv2.warpAffine(cv2.GaussianBlur(M,(0,0),max(.8,.5/sc)),A,(384,384),flags=cv2.INTER_LINEAR);z=cv2.GaussianBlur((z>127).astype(np.float32),(0,0),1.4);z=((z>.5)*255).astype(np.uint8)
        return k,i,(int(t_),b),cv2.imencode('.jpg',a,[1,93])[1].tobytes(),cv2.imencode('.png',z)[1].tobytes(),float(cv2.Laplacian(cv2.cvtColor(cv2.resize(a,(256,256),interpolation=cv2.INTER_AREA),6),cv2.CV_32F)[cv2.resize(z,(256,256))>127].std())
    except Exception as e:return None
with TP(14) as e:R=[r for r in e.map(eins,C) if r]
pickle.dump(R,open(ZIEL,"wb"));print('FERTIG',len(R),round(time.time()-t),flush=True)
