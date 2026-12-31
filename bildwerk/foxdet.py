# Eigener kleiner Fuchs-Erkenner: lernt aus den handgeprueften Ausschnitten und findet weitere gute Ausschnitte
import torch,torch.nn as nn,torch.nn.functional as F,numpy as np,cv2,pickle,time
torch.set_num_threads(2);R=np.random.default_rng(0);cv2.setNumThreads(1)
A=np.load('data/fox160.npy');src=open('foxset.py').read();BAD=sorted(set(map(int,src.split("'''")[1].split())));P=np.load('data/foxok.npy');N1=A[[b for b in BAD if b<len(A)]]
T=pickle.load(open('data/tok.pkl','rb'));from voc import I,ANI
X=np.load('data/x160.npy',mmap_mode='r');o=[i for i,t in enumerate(T) if I['fox'] not in t];an=[i for i in o if I['animal'] in T[i]];neg=np.stack([X[i] for i in list(R.choice(o,2500,replace=False))+list(R.choice(an,3500,replace=False))])
def c(i,o,s=1):return nn.Sequential(nn.Conv2d(i,o,3,s,1),nn.BatchNorm2d(o),nn.SiLU())
m=nn.Sequential(c(3,24),c(24,48,2),c(48,64),c(64,96,2),c(96,128),c(128,160,2),c(160,192),nn.AdaptiveAvgPool2d(1),nn.Flatten(),nn.Dropout(.3),nn.Linear(192,1)).to(memory_format=torch.channels_last)
def aug(a):
    s=R.integers(118,161);y,x=R.integers(0,161-s,2);a=cv2.resize(a[y:y+s,x:x+s],(64,64),interpolation=cv2.INTER_AREA);a=a[:,::-1] if R.random()<.5 else a
    return np.clip(a.astype(np.float32)*R.uniform(.75,1.25)*R.uniform(.92,1.08,3)+R.uniform(-12,12),0,255)
opt=torch.optim.AdamW(m.parameters(),2e-3,weight_decay=.02);S=700;t=time.time()
pv,nv=P[::9],neg[:300];pt=np.delete(P,np.arange(0,len(P),9),0)
for it in range(S):
    for g in opt.param_groups:g['lr']=2e-3*(1-it/S)
    b=[aug(pt[R.integers(len(pt))]) for _ in range(32)]+[aug(N1[R.integers(len(N1))]) for _ in range(14)]+[aug(neg[300+R.integers(len(neg)-300)]) for _ in range(34)]
    y=torch.cat([torch.ones(32),torch.zeros(48)]);x=torch.from_numpy(np.stack(b)).float().permute(0,3,1,2)/127.5-1
    with torch.autocast('cpu',torch.bfloat16):l=F.binary_cross_entropy_with_logits(m(x.contiguous(memory_format=torch.channels_last))[:,0].float(),y*.96+.02)
    opt.zero_grad();l.backward();opt.step()
m.eval()
def sc(L):
    with torch.no_grad(),torch.autocast('cpu',torch.bfloat16): return torch.cat([torch.sigmoid(m((torch.from_numpy(np.stack(L[i:i+128])).permute(0,3,1,2).float()/127.5-1).contiguous(memory_format=torch.channels_last))[:,0].float()) for i in range(0,len(L),128)]).numpy()
r=lambda Q:[cv2.resize(q,(64,64),interpolation=cv2.INTER_AREA) for q in Q];print('Pruefung: Fuchs',(sc(r(pv))>.5).mean(),'kein Fuchs',(sc(r(nv))<.5).mean(),round(time.time()-t),'s',flush=True)
def jobs():
    for k,b in pickle.load(open('inat/fox.pkl','rb')):yield b
    for k,b in pickle.load(open('inat/foxmehr.pkl','rb')):yield b
O=[];Sx=[];seen=[]
for q,b in enumerate(jobs()):
    im=cv2.imdecode(np.frombuffer(b,np.uint8),1);h,w=im.shape[:2];mn=min(h,w)
    if cv2.cvtColor(im,cv2.COLOR_BGR2HSV)[...,1].mean()<14:continue
    im=im[...,::-1];C=[];B=[]
    for f in(1.,.72,.5,.34):
        s=int(mn*f)
        if s<100:continue
        ny=max(1,int(np.ceil((h-s)/(s*.3)))+1);nx=max(1,int(np.ceil((w-s)/(s*.3)))+1)
        for y in np.linspace(0,h-s,ny).astype(int):
            for x in np.linspace(0,w-s,nx).astype(int):B.append((y,x,s));C.append(cv2.resize(im[y:y+s,x:x+s],(64,64),interpolation=cv2.INTER_AREA))
    p=sc(C);z=p+.06*np.array([b_[2]/mn for b_ in B]);k=int(z.argmax())
    if p[k]>.72:
        y,x,s=B[k];a=im[y:y+s,x:x+s];v=cv2.Laplacian(cv2.cvtColor(cv2.resize(a,(128,128)),7),cv2.CV_32F).var()
        if v>90:O.append(cv2.resize(a,(160,160),interpolation=cv2.INTER_AREA));Sx.append(p[k])
    if q%1500==0:print(q,len(O),round(time.time()-t),'s',flush=True)
np.save('data/foxneu.npy',np.array(O));np.save('data/foxneu_s.npy',np.array(Sx));print('gefunden',len(O))
W,H=24,14;P_=W*H
for p in range((len(O)+P_-1)//P_):
    G=np.full((H*72,W*66,3),20,np.uint8)
    for j in range(P_):
        i=p*P_+j
        if i<len(O):
            y,x=divmod(j,W);G[y*72:y*72+62,x*66:x*66+64]=cv2.resize(O[i],(64,62),interpolation=3)[...,::-1];cv2.putText(G,str(i),(x*66,y*72+71),0,.33,(255,255,255),1)
    cv2.imwrite(f'/tmp/g{p}.png',G)
