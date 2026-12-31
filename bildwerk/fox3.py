import torch,torch.nn as nn,torch.nn.functional as F,numpy as np,cv2,json,csv,glob,pickle,time,re
torch.set_num_threads(2);cv2.setNumThreads(1);R=np.random.default_rng(0);t0=time.time()
U='/home/claude/upload2/';M=json.load(open(U+'namen.json'));K={r['Datei']:r['Kategorien'] for r in csv.DictReader(open(glob.glob(U+'*_meta.csv')[0],encoding='utf-8-sig'),delimiter=';')}
norm=lambda s:re.sub(r'[^a-z0-9]','',s.lower());KN={norm(k):v for k,v in K.items()}
def cat(i):
    if M[i][0]!='Fuec':return None
    v=KN.get(norm(M[i][1]));return v or ''
def img(i): return cv2.imread(f'{U}{i:05d}.jpg')[...,::-1]
# 1 Erkenner nachschaerfen: neue Bilder als Fuchs-Beispiele
from foxpose import P as PP,S as SS
NA=np.load('data/foxnah.npy');T=pickle.load(open('data/tok.pkl','rb'));from voc import I
X=np.load('data/x160.npy',mmap_mode='r');o=[i for i,t in enumerate(T) if I['fox'] not in t];an=[i for i in o if I['animal'] in T[i]];neg=np.stack([X[i] for i in list(R.choice(o,3000,False))+list(R.choice(an,3500,False))])
def sq(a):
    h,w=a.shape[:2];s=min(h,w);return cv2.resize(a[(h-s)//2:(h+s)//2,(w-s)//2:(w+s)//2],(160,160),interpolation=cv2.INTER_AREA)
IM={};ok=[]
for i in range(len(M)):
    if '_aug' in M[i][1].lower():continue
    a=img(i)
    if a.mean()<28 or a.std()<14: continue
    if cv2.cvtColor(a,cv2.COLOR_RGB2HSV)[...,1].mean()<16: continue
    IM[i]=a;ok.append(i)
print('brauchbar',len(ok),flush=True)
port=[i for i in ok if cat(i) and 'Portraits' in cat(i)];body=[i for i in ok if cat(i) and 'Portraits' not in cat(i)]
A1=np.stack([sq(IM[i]) for i in port]+[NA[j] for j in sorted(PP) if j<len(NA)]);A2=np.stack([NA[j] for j in sorted(SS) if j<len(NA)])
def c(i,o,s=1):return nn.Sequential(nn.Conv2d(i,o,3,s,1),nn.BatchNorm2d(o),nn.SiLU())
m=nn.Sequential(c(3,24),c(24,48,2),c(48,64),c(64,96,2),c(96,128),c(128,160,2),c(160,192),nn.AdaptiveAvgPool2d(1),nn.Flatten(),nn.Dropout(.3),nn.Linear(192,3)).to(memory_format=torch.channels_last)
def aug(a,lo=122):
    s=R.integers(lo,161);y,x=R.integers(0,161-s,2);a=cv2.resize(a[y:y+s,x:x+s],(64,64),interpolation=cv2.INTER_AREA);a=a[:,::-1] if R.random()<.5 else a
    return np.clip(a.astype(np.float32)*R.uniform(.75,1.25)*R.uniform(.92,1.08,3)+R.uniform(-12,12),0,255)
opt=torch.optim.AdamW(m.parameters(),2e-3,weight_decay=.02);S=900
for it in range(S):
    for g in opt.param_groups:g['lr']=2e-3*(1-it/S)
    b=[aug(A1[R.integers(len(A1))]) for _ in range(24)]+[aug(A2[R.integers(len(A2))]) for _ in range(24)]+[aug(neg[200+R.integers(len(neg)-200)],96) for _ in range(40)]
    y=torch.tensor([1]*24+[2]*24+[0]*40);x=torch.from_numpy(np.stack(b)).float().permute(0,3,1,2)/127.5-1
    with torch.autocast('cpu',torch.bfloat16):l=F.cross_entropy(m(x.contiguous(memory_format=torch.channels_last)).float(),y,label_smoothing=.03)
    opt.zero_grad();l.backward();opt.step()
m.eval();torch.save(m.state_dict(),'foxdet.pt')
def sc(L):
    with torch.no_grad(),torch.autocast('cpu',torch.bfloat16): return torch.cat([m((torch.from_numpy(np.stack(L[i:i+128])).permute(0,3,1,2).float()/127.5-1).contiguous(memory_format=torch.channels_last)).float().softmax(1) for i in range(0,len(L),128)]).numpy()
print('Erkenner fertig',round(time.time()-t0),'s; falsch erkannt',(sc([cv2.resize(q,(64,64)) for q in neg[:200]])[:,0]<.5).mean(),flush=True)
# 2 bester Ausschnitt je Bild
D=[];HI=[]
for i in ok:
    a=IM[i];h,w=a.shape[:2];mn=min(h,w);B=[];C=[]
    for f in((1.,.75,.55,.4) if cat(i)!='' else (1.,)):
        s=int(mn*f)
        if s<150 and f<1:continue
        ny=max(1,int(np.ceil((h-s)/(s*.3)))+1);nx=max(1,int(np.ceil((w-s)/(s*.3)))+1)
        for y in np.linspace(0,h-s,ny).astype(int):
            for x in np.linspace(0,w-s,nx).astype(int):B.append((y,x,s));C.append(cv2.resize(a[y:y+s,x:x+s],(64,64),interpolation=cv2.INTER_AREA))
    p=sc(C);k=cat(i);po=k is not None and 'Portraits' in k;z=(p[:,1]+p[:,2] if k is None else p[:,1]+.4*p[:,2] if po else p[:,2]+.75*p[:,1])+(.10 if po else .05)*np.array([b[2]/mn for b in B]);j=int(z.argmax());fox=1-p[j,0]
    if fox<.72: continue
    y,x,s=B[j];q=a[y:y+s,x:x+s]
    if cv2.Laplacian(cv2.cvtColor(cv2.resize(q,(128,128),interpolation=3),7),cv2.CV_32F).var()<60: continue
    pose=1 if (po if k else p[j,1]>p[j,2]) else 2;v=0 if k is None else 1 if ('Front' in k or 'looking' in k) else 2 if 'Side' in k else 0
    # etwas Rand lassen
    e=int(s*.06);y0,x0=max(0,y-e),max(0,x-e);s2=min(s+2*e,h-y0,w-x0);D.append((cv2.resize(a[y0:y0+s2,x0:x0+s2],(176,176),interpolation=cv2.INTER_AREA),pose,v,i,float(fox)))
    if s2>=420: HI.append(cv2.resize(a[y0:y0+s2,x0:x0+s2],(512,512),interpolation=cv2.INTER_AREA if s2>512 else cv2.INTER_CUBIC))
print('Ausschnitte',len(D),'Gesicht',sum(d[1]==1 for d in D),'Koerper',sum(d[1]==2 for d in D),'von vorn',sum(d[2]==1 for d in D),'Seite',sum(d[2]==2 for d in D),'gross',len(HI),round(time.time()-t0),'s')
pickle.dump(D,open('data/fox3.pkl','wb'));np.save('data/foxhi.npy',np.stack(HI))
W,H=24,12;S=66
for p in range((len(D)+W*H-1)//(W*H)):
    G=np.full((H*S+16,W*S+30,3),20,np.uint8)
    for x in range(W):cv2.putText(G,str(x),(34+x*S+20,12),0,.42,(0,255,255),1)
    for y in range(H):
        cv2.putText(G,str(p*H+y),(1,16+y*S+36),0,.42,(0,255,255),1)
        for x in range(W):
            i=p*W*H+y*W+x
            if i<len(D):G[16+y*S:16+y*S+S-2,30+x*S:30+x*S+S-2]=cv2.resize(D[i][0],(S-2,S-2),interpolation=3)[...,::-1]
    cv2.imwrite(f'/tmp/k{p}.png',G)
