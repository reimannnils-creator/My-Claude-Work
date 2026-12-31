# Ausgewaehlte Fotos noch einmal in voller Aufloesung holen, gleicher Ausschnitt wie in oiholen2.py -> oi/ganz_hoch.pkl {Nr: (JPEG 512, Kantenlaenge)}
import sys;sys.path.insert(0,'gpu');import pickle,cv2,numpy as np,requests,time;from concurrent.futures import ThreadPoolExecutor as TP;from voc import I,GR;from oiwahl import KL
import re;src=open('ganz3.py').read();exec(src[src.index('r=lambda a,z'):src.index('FZ=')]);C=pickle.load(open('oi/ganz_c.pkl','rb'));T,ids=pickle.load(open('gpu/daten/neu256.pkl','rb'));W=dict(pickle.load(open('oi/wahl.pkl','rb')));W.update(pickle.load(open('oi/wahl2.pkl','rb')));cv2.setNumThreads(1);s=requests.Session();s.mount('https://',requests.adapters.HTTPAdapter(pool_maxsize=40))
def g(i):
    try:
        k,B=W[ids[i]];r=s.get(f'https://open-images-dataset.s3.amazonaws.com/train/{ids[i]}.jpg',timeout=40);im=cv2.imdecode(np.frombuffer(r.content,np.uint8),1);H,W_=im.shape[:2];b=next(q for q in B if q[0]==k);x0,x1,y0,y1=b[1]*W_,b[2]*W_,b[3]*H,b[4]*H;t=max(x1-x0,y1-y0);q=min(H,W_);m=I[KL[k][0]];gr=m in GR['fahrzeug'] or m in GR['stadt'] or m in GR['raum'] or m in(I['house'],I['boat'],I['lighthouse']);c=int(min(q,max(t*(1.35 if gr else 1.22),q*.42,200)));X=int(np.clip((x0+x1)/2-c/2,0,W_-c));Y=int(np.clip((y0+y1)/2-c/2,0,H-c));a=im[Y:Y+c,X:X+c]
        return i,cv2.imencode('.jpg',cv2.resize(a,(512,512),interpolation=cv2.INTER_AREA if c>=512 else cv2.INTER_CUBIC),[1,92])[1].tobytes(),c
    except Exception:return i,None,0
J=[i for j,(n,w,i) in enumerate(C) if j not in AUS];t=time.time()
with TP(24) as e:R={i:(b,c) for i,b,c in e.map(g,J) if b}
pickle.dump(R,open('oi/ganz_hoch.pkl','wb'));print(len(J),len(R),round(time.time()-t),'s',np.percentile([c for _,c in R.values()],[5,25,50,75]))
