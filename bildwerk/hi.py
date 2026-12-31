# Hochaufgeloeste Trainingsbilder: 512er Fassung, native Ausschnitte, Flaechen + Textur-Zuordnung
import pickle,glob,cv2,numpy as np,time
from segpy import seg; from voc import *
cv2.setNumThreads(1)
L=[]
for f in sorted(glob.glob('data/[0-9]*.pkl')):
    for k,c,j,off,l in pickle.load(open(f,'rb')):
        if off>=0:L.append((f[:-3]+'hi',off,l,cap(c)))
print(len(L));N=len(L)
A=np.lib.format.open_memmap('data/hi512.npy','w+',np.uint8,(N,512,512,3));B=np.lib.format.open_memmap('data/hinat.npy','w+',np.uint8,(N,256,256,3));T=[];m=0;R=np.random.default_rng(0);t=time.time()
for f,o,l,c in L:
    with open(f,'rb') as h:h.seek(o);b=h.read(l)
    im=cv2.imdecode(np.frombuffer(b,np.uint8),1);h,w=im.shape[:2];s=min(h,w)
    if s<560: continue
    y,x=(h-s)//2,(w-s)//2;q=im[y:y+s,x:x+s];a=cv2.resize(q,(512,512),interpolation=cv2.INTER_AREA)
    if cv2.Laplacian(cv2.cvtColor(a,6),cv2.CV_32F).var()<25: continue
    A[m]=a[...,::-1];y,x=R.integers(0,s-256,2);B[m]=q[y:y+256,x:x+256,::-1];T.append(c);m+=1
A.flush();B.flush();pickle.dump(T,open('data/hitok.pkl','wb'));np.save('data/nhi.npy',m);print('fertig',m,time.time()-t)
