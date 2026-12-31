import pickle,glob,cv2,numpy as np,re,os
from voc import *; from collections import Counter
cv2.setNumThreads(2);X=[];T=[];SRC=[]
F=sorted(glob.glob('data/[0-9]*.pkl'));I2=sorted(glob.glob('inat/*.pkl'))
n=0;L=[]
for f in F:
    for k,c,j,off,l in pickle.load(open(f,'rb')): L.append((0,j,cap(c)))
print('megalith',len(L))
for f in I2:
    k=re.sub(r'\d','',os.path.basename(f)[:-4])
    for _,b in pickle.load(open(f,'rb')): L.append((1,b,k))
print('gesamt',len(L));np.random.default_rng(0).shuffle(L)
A=np.lib.format.open_memmap('data/x160.npy','w+',np.uint8,(len(L),160,160,3));m=0
for s,b,t in L:
    im=cv2.imdecode(np.frombuffer(b,np.uint8),1 if s==0 else cv2.IMREAD_REDUCED_COLOR_2 if len(b)>90000 else 1)
    if im is None: continue
    if s:
        h,w=im.shape[:2];q=min(h,w);im=cv2.resize(im[(h-q)//2:(h+q)//2,(w-q)//2:(w+q)//2],(160,160),interpolation=cv2.INTER_AREA)
        H=cv2.cvtColor(im,cv2.COLOR_BGR2HSV);g=((H[...,0]>32)&(H[...,0]<85)&(H[...,1]>50)).mean();bl=((H[...,0]>90)&(H[...,0]<125)&(H[...,1]>50)).mean();wh=((H[...,1]<35)&(H[...,2]>190)).mean();dk=(H[...,2]<60).mean();ye=((H[...,0]>12)&(H[...,0]<=32)&(H[...,1]>50)).mean()
        k=t;t=[I[k],I['animal']]
        if g>.45:t+=[I['green'],I['vegetation']]
        if bl>.4:t+=[I['blue']]
        if wh>.5:t+=[I['white']]
        if dk>.6:t+=[I['dark']]
        if ye>.6:t+=[I['brown']]
        if k=='fox':t+=[I['fur']]
    if im.shape[0]!=160: im=cv2.resize(im,(160,160))
    if len(t)<1: continue
    A[m]=im[...,::-1];T.append(t);m+=1
A.flush();pickle.dump(T,open('data/tok.pkl','wb'));print('nutzbar',m);np.save('data/n.npy',m)
C=Counter(x for t in T for x in t);print({V[i]:C[i] for i in ANI})
