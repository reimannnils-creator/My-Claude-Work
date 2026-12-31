import torch,torch.nn.functional as F,numpy as np,cv2,sys,math,os,pickle
from uhr import time
from nets import *;from voc import V,I
torch.set_num_threads(2);TOT=float(sys.argv[1]);R=np.random.default_rng(int(time.time()));VAR=8;s=np.load('data/lstat.npy');MU,SD=[torch.tensor(a).float()[None,:,None,None] for a in s]
def prep():
    H=np.load('data/hi512.npy',mmap_mode='r');HA=np.load('data/hiae.npy',mmap_mode='r');FH=np.load('data/foxhi.npy',mmap_mode='r');FA=np.load('data/foxhiae.npy',mmap_mode='r');B=np.load('data/hinat.npy',mmap_mode='r')
    HT=pickle.load(open('data/hitok.pkl','rb'));A=AE();A.load_state_dict(torch.load('ae.pt')['m']);A.eval().to(memory_format=torch.channels_last);N=int(np.load('data/nhi.npy'));J=[(0,i) for i in range(N) for _ in range(VAR)]+[(1,i) for i in range(N) for _ in range(3)]+[(2,i) for i in range(len(FH)) for _ in range(16)];R.shuffle(J);n=len(J);print('Kacheln',n,flush=True)
    Z=np.lib.format.open_memmap('data/det_t.npy','w+',np.float16,(n,2,8,16,16));T=[]
    fox=[I['fuchszahl']]
    for j in range(0,n,64):
        Y=[];X=[]
        for k,i in J[j:j+64]:
            if k==1:   # feinste Stufe: echte Pixel, kleines Bild durch den Decoder-Verlust nachgeahmt
                y,x=R.integers(0,65,2)*2;hr=B[i][y:y+128,x:x+128];q=cv2.GaussianBlur(hr,(0,0),R.uniform(.8,1.9));q=cv2.resize(q,(64,64),interpolation=cv2.INTER_AREA);T.append(HT[i][:16])
            else:
                h,a=(H,HA) if k==0 else (FH,FA);y,x=R.integers(0,65,2);hr=cv2.resize(h[i][y*4:y*4+256,x*4:x*4+256],(128,128),interpolation=cv2.INTER_AREA)if 1 else 0;q=a[i][y:y+64,x:x+64];T.append(HT[i][:16] if k==0 else fox)
            q=cv2.resize(np.ascontiguousarray(q),(128,128),interpolation=cv2.INTER_LINEAR)
            if R.random()<.5:hr,q=hr[:,::-1],q[:,::-1]
            Y.append(hr);X.append(q)
        x=torch.from_numpy(np.stack(Y+X)).permute(0,3,1,2).float()/127.5-1
        with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):z=((A.enc(x.to(memory_format=torch.channels_last)).float()-MU)/SD)
        m=len(Y);Z[j:j+m,0]=z[:m].numpy();Z[j:j+m,1]=z[m:].numpy()
        if j%12800==0:print('vorbereitet',j,flush=True)
    Z.flush();pickle.dump(T,open('data/dettok.pkl','wb'));os.replace('data/det_t.npy','data/det.npy')
if not os.path.exists('data/det.npy'):prep()
Z=np.load('data/det.npy',mmap_mode='r');T=pickle.load(open('data/dettok.pkl','rb'));N=len(Z);cfg=dict(V=len(V),C=8,c=192,d=384,L=4,h=6,T=16);m=Detail(**cfg).to(memory_format=torch.channels_last);it=0;el=0.
neu=not os.path.exists('det.pt')
if neu: print(m.load_state_dict(verkuerzen(torch.load('diff.pt',weights_only=False)['ema']),strict=False))
mu,ad=[],[]
for k,p in m.named_parameters():(mu if p.ndim==2 and k.startswith(('b.','sk.','dn','up.','pt')) and not k.endswith('ad') else ad).append(p)
o1=Muon(mu,.01);o2=torch.optim.AdamW(ad,6e-4,betas=(.9,.98),weight_decay=0.);ema={k:v.clone() for k,v in m.state_dict().items()}
if not neu:
    q=torch.load('det.pt',weights_only=False);m.load_state_dict(q['m']);ema=q['ema'];o1.load_state_dict(q['o1']);o2.load_state_dict(q['o2']);it,el=q['it'],q['el'];print('weiter',it,el)
f=torch.compile(m);BS=64;t0=time.time()-el*60;t1=time.time();L=0
print(N,sum(p.numel() for p in m.parameters())/1e6,'Mio',flush=True)
def sichern(p='det.pt'):torch.save(dict(m=m.state_dict(),ema=ema,o1=o1.state_dict(),o2=o2.state_dict(),it=it,el=(time.time()-t0)/60,cfg=cfg),p+'.t');os.replace(p+'.t',p)
while (fr:=(time.time()-t0)/60/TOT)<1:
    lr=min(1,(it+1)/150)*(1 if fr<.5 else .04+.96*(1-(fr-.5)/.5))
    for g in o1.param_groups:g['lr']=.01*lr
    for g in o2.param_groups:g['lr']=6e-4*lr
    i=np.sort(R.integers(0,N,BS));z=torch.from_numpy(Z[i].astype(np.float32));y,c=z[:,0],z[:,1];w=np.zeros((BS,16),np.int64)
    for j,a in enumerate(i):
        if R.random()<.75:
            q=[x for x in T[a] if R.random()<.8];w[j,:len(q)]=q
    c=c+torch.rand(BS,1,1,1)*.3*torch.randn_like(c);n=torch.randn_like(y);t=torch.sigmoid(torch.randn(BS)*1.2-.2);q=t[:,None,None,None]
    with torch.autocast('cpu',torch.bfloat16):v=f((1-q)*y+q*n,t,torch.from_numpy(w),c)
    l=F.mse_loss(v.float(),n-y);o1.zero_grad();o2.zero_grad();l.backward();torch.nn.utils.clip_grad_norm_(ad,1.);o1.step();o2.step();it+=1;L+=l.item();d=min(.998,(1+it)/(10+it))
    with torch.no_grad():
        for k,p in m.state_dict().items():ema[k].lerp_(p,1-d)
    if it%200==0:print(it,round(L/200,4),round(200*BS/(time.time()-t1)),'img/s',round((time.time()-t0)/60),'min',flush=True);L=0;t1=time.time();sichern()
    if it==1000:sichern('det_1000.pt')
sichern()
