import pickle,cv2,numpy as np
cv2.setNumThreads(1);F=pickle.load(open('inat/fox.pkl','rb'));O=[];S=[]
def om(im):
    H=cv2.cvtColor(im,cv2.COLOR_BGR2HSV);L=cv2.cvtColor(im,cv2.COLOR_BGR2LAB).astype(np.int16)
    a,b=L[...,1]-128,L[...,2]-128;return ((a>6)&(b>11)&(a*2.6>b)&(H[...,1]>55)&(H[...,2]>55)).astype(np.float32)
for id,b in F:
    im=cv2.imdecode(np.frombuffer(b,np.uint8),1);h,w=im.shape[:2]
    if cv2.cvtColor(im,cv2.COLOR_BGR2HSV)[...,1].mean()<18: continue
    m=om(im);m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((3,3)));bl=cv2.GaussianBlur(m,(0,0),min(h,w)/14)
    if m.mean()<.004 or bl.max()<.10: continue
    y0,x0=np.unravel_index(bl.argmax(),bl.shape);n,l,st,c=cv2.connectedComponentsWithStats((bl>bl.max()*.3).astype(np.uint8));k=l[y0,x0]
    if st[k,4]>.7*h*w: continue
    out=m[l!=k].sum()/max(1,m.sum())
    if out>.6: continue
    x,y,ww,hh=st[k,:4];s=int(np.clip(max(ww,hh)*1.35,96,min(h,w)));cx,cy=x+ww/2,y+hh/2;X=int(np.clip(cx-s/2,0,w-s));Y=int(np.clip(cy-s/2,0,h-s))
    a=im[Y:Y+s,X:X+s];
    if cv2.Laplacian(cv2.cvtColor(cv2.resize(a,(128,128)),6),cv2.CV_32F).var()<60: continue
    O.append(cv2.resize(a,(160,160),interpolation=cv2.INTER_AREA));S.append(s)
print(len(F),len(O),np.percentile(S,[10,50,90]));np.save('data/fox160.npy',np.array(O)[...,::-1])
r=np.random.default_rng(0).choice(len(O),48,replace=False);cv2.imwrite('/tmp/f.jpg',np.vstack([np.hstack([cv2.resize(O[i],(120,120)) for i in r[j*12:j*12+12]]) for j in range(4)]))
