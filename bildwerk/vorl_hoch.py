# Farbvorlagen in 256 statt 112 Punkten: Open-Images-Fotos noch einmal in voller Groesse holen, genauso zuschneiden, Farbflaechen mit scharfen Kanten bilden
import sys,pickle,os,time;import numpy as np,cv2,io;from PIL import Image;import csv
from oiholen import *;sys.path.insert(0,'gpu')
T,Q=pickle.load(open('gpu/daten/alle.pkl','rb'));Q=np.array(Q);OI0=int(np.where(Q==3)[0][0]);OID=pickle.load(open('oi/benutzt.pkl','rb'));WA=dict(pickle.load(open('oi/wahl.pkl','rb')))
def hol(j):
    i=OID[j-OI0];k,B=WA[i];hq=int(i[-3:],16)%6==0
    for _ in range(3):
        try:r=s.get(f'https://open-images-dataset.s3.amazonaws.com/train/{i}.jpg',timeout=25);im=cv2.imdecode(np.frombuffer(r.content,np.uint8),1);break
        except Exception:time.sleep(.5)
    else:return None
    if im is None:return None
    e=1 if hq else 2;H,W=[(v+e-1)//e for v in im.shape[:2]];b=next(q for q in B if q[0]==k);x0,x1,y0,y1=b[1]*W,b[2]*W,b[3]*H,b[4]*H;bw,bh=x1-x0,y1-y0;q=min(H,W);t=max(bw,bh);m=I[KL[k][0]]
    gross=m in GR['fahrzeug'] or m in GR['stadt'] or m in GR['raum'] or m in(I['house'],I['boat'],I['lighthouse']);c=int(min(q,max(t*(1.35 if gross else 1.22),q*.42,200/e)));X=int(np.clip((x0+x1)/2-c/2,0,W-c));Y=int(np.clip((y0+y1)/2-c/2,0,H-c));a=im[Y*e:(Y+c)*e,X*e:(X+c)*e];n=min(a.shape[:2]);a=a[:n,:n]
    return j,cv2.imencode('.jpg',cv2.resize(a,(320,320),interpolation=cv2.INTER_AREA if n>=320 else cv2.INTER_CUBIC),[1,92])[1].tobytes()
if __name__=='__main__':
    L=pickle.load(open('oi/vorlagen.pkl','rb'));D=pickle.load(open('oi/hoch.pkl','rb')) if os.path.exists('oi/hoch.pkl') else {};J=[q[4] for q in L if Q[q[4]]==3 and q[4] not in D];print(len(L),len(J),flush=True);t=time.time()
    for a in range(0,len(J),500):
        with TP(16) as e:
            for r in e.map(hol,J[a:a+500]):
                if r:D[r[0]]=r[1]
        print(a,len(D),round(time.time()-t),flush=True);pickle.dump(D,open('oi/hoch.pkl.t','wb'));os.replace('oi/hoch.pkl.t','oi/hoch.pkl')
    print('FERTIG',flush=True)
