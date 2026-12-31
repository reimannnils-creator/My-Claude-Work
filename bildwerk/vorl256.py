# Endgueltige Farbvorlagen: 256 Punkte, scharfe Kanten, ohne lesbare Schrift -> oi/vorlagen256.pkl
import sys;sys.path.insert(0,'gpu');import pickle,numpy as np,cv2,io;from PIL import Image;from segpy import seg;from voc import *
D=pickle.load(open('oi/hoch.pkl','rb'));L=pickle.load(open('oi/vorlagen.pkl','rb'));TX=pickle.load(open('oi/text.pkl','rb'));o=np.load('gpu/daten/alle.bin.npy');b=np.memmap('gpu/daten/alle.bin',np.uint8,'r');AUS=set(int(x) for x in open('oi/aus_ids.txt').read().split())
def bild(j):
    if j in D:return cv2.resize(cv2.imdecode(np.frombuffer(D[j],np.uint8),1)[...,::-1],(256,256),interpolation=cv2.INTER_AREA)
    a=cv2.imdecode(b[o[j]:o[j+1]],1)[...,::-1];a=cv2.resize(a,(256,256),interpolation=cv2.INTER_CUBIC);return np.clip(a.astype(np.float32)*1.35-cv2.GaussianBlur(a.astype(np.float32),(0,0),1.6)*.35,0,255).astype(np.uint8)
N=[];w=0
for q in L:
    if q[4] in AUS:continue
    if q[4] in TX and any(c>=70 or len(t)>=4 for t,c,h in TX[q[4]]):w+=1;continue
    n,l,f=seg(np.ascontiguousarray(bild(q[4])),110.,8);x=io.BytesIO();Image.fromarray(f).save(x,'WEBP',quality=38,method=6);N.append((q[0],0,x.getvalue(),q[3],q[4]))
pickle.dump(N,open('oi/vorlagen256.pkl','wb'));print(len(L),'->',len(N),'Schrift',w,'MB',sum(len(q[2]) for q in N)/1e6)
