import numpy as np,cv2,pickle
from maske import E
r=pickle.load(open('data/foxmask.pkl','rb'));G=[(i,x[1]) for i,x in enumerate(r) if x];sc=lambda g:g['kante']*1.+min(g['far'],45)/45-2*g['rand']-(2 if not .14<g['area']<.7 else 0)
o=[i for i,g in sorted(G,key=lambda x:-sc(x[1]))]
# fast gleiche Bilder nur einmal
S=[];sig=[]
for i in o:
    q=cv2.resize(E[i][0],(8,8),interpolation=cv2.INTER_AREA).astype(np.float32).ravel()
    if sig and min(np.abs(np.stack([q-u for u in sig])).mean(1))<5:continue
    sig.append(q);S.append(i)
    if len(S)==720:break
pickle.dump(S,open('data/foxausw.pkl','wb'));print(len(S));C=83
for b in range(5):
    im=np.full((6*C+0,24*C,3),0,np.uint8)
    for k in range(144):
        i=S[b*144+k];a=cv2.resize(E[i][0],(160,160),interpolation=cv2.INTER_AREA);x=np.where(r[i][0][...,None]>0,a,np.uint8([255,0,255]));x=cv2.resize(x,(C-2,C-2),interpolation=cv2.INTER_AREA);y0,x0=k//24*C,k%24*C;im[y0:y0+C-2,x0:x0+C-2]=x
    cv2.imwrite(f'/tmp/b{b}.png',im[...,::-1])
