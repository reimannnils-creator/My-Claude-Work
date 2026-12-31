# Alle neuen Texturen mit je 10 Farbvarianten als ZIP + Uebersicht
import numpy as np,cv2,pickle,zipfile,re
from texlib3 import faerbe
X=np.load('tex2/tex.npy');N,_=pickle.load(open('tex2/names.pkl','rb'));sa=lambda s:re.sub('[^a-z0-9]+','-',s.lower()).strip('-')[:46];z=zipfile.ZipFile('out/Texturen 9420.zip','w',zipfile.ZIP_STORED);c={};O={}
VN='original sehr-dunkel dunkler roetlich heller weisslich gelblich blass satt kuehl'.split()
for i,(n,t) in enumerate(N):
    t=t.split(',')[0];k=(t,n);c[k]=c.get(k,0)+1
    for v in range(10):z.writestr(f'{sa(t)}/{sa(n)}-{c[k]}-{VN[v]}.jpg',cv2.imencode('.jpg',faerbe(X[i],v)[...,::-1],[1,88])[1].tobytes())
    if c[k]==1:O.setdefault(t,[]).append(X[i])
z.close();R=[]
for t in sorted(O):
    L=[cv2.resize(a,(96,96),interpolation=cv2.INTER_AREA) for a in O[t][:16]];L+=[np.full((96,96,3),240,np.uint8)]*(16-len(L));h=np.full((26,96*16,3),255,np.uint8);cv2.putText(h,t,(6,19),0,.55,(30,40,36),1,16);R+=[h,np.hstack(L)]
cv2.imwrite('out/Texturen Uebersicht.png',np.vstack(R)[...,::-1]);print(len(N)*10,np.vstack(R).shape)
