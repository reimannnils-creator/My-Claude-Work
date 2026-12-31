import torch,torch.nn.functional as F,numpy as np,time,sys,math,os,pickle
from nets import *; from voc import V,ANI
from uhr import time
torch.set_num_threads(2);cfg=dict(V=len(V),C=8,c=192,d=int(os.environ.get('D',384)),L=int(os.environ.get('L',8)),h=int(os.environ.get('D',384))//64,T=16)
mins=float(sys.argv[1]);BS=int(sys.argv[2]);tag=sys.argv[3];bench='bench' in sys.argv;FLAT=float(os.environ.get('FLAT',.35))
m=Diff(**cfg).to(memory_format=torch.channels_last);print('Mio Param',sum(p.numel() for p in m.parameters())/1e6,flush=True)
if bench: Z=np.random.randn(4000,4,8,16,16).astype(np.float16);T=[[3,5,8,9]]*4000;W=np.ones(4000)/4000
else:
    Z=np.load('data/lat.npy',mmap_mode='r');T=pickle.load(open('data/tok.pkl','rb'));_s=np.load('data/lstat.npy');MU,SD=_s[0][None,:,None,None],_s[1][None,:,None,None];FM=len(V)-1
    n=np.bincount(np.concatenate([np.array(t,int) for t in T]),minlength=len(V))+1.
    W=np.array([max([.35]+[min(5.,(1200/n[i])**.5) if i in ANI else min(2.5,(1500/n[i])**.5) for i in t]) for t in T]);W/=W.sum()
cw=np.cumsum(W);f=torch.compile(m)
mu,ad=[],[]
for k,p in m.named_parameters(): (mu if p.ndim==2 and k.startswith(('b.','sk.','dn','up.','pt')) and not k.endswith('ad') else ad).append(p)
o1=Muon(mu,.012);o2=torch.optim.AdamW(ad,6e-4,betas=(.9,.98),weight_decay=0.)
ema={k:v.clone() for k,v in m.state_dict().items()};it=0;el=0.
if os.path.exists(f'{tag}.pt') and not bench:
    s=torch.load(f'{tag}.pt',weights_only=False);m.load_state_dict(s['m']);ema=s['ema'];it=s['it'];el=s['el'];o1.load_state_dict(s['o1']);o2.load_state_dict(s['o2']);print('weiter ab',it,el)
R=np.random.default_rng(it)
total=float(os.environ.get('TOTAL',mins))
def batch():
    i=np.searchsorted(cw,R.random(BS)*cw[-1]).clip(0,len(T)-1);fl=R.random(BS)<FLAT;z=((np.stack([Z[a,2 if q else R.integers(0,2)] for a,q in zip(i,fl)]).astype(np.float32)-MU)/SD).astype(np.float32)
    w=np.zeros((BS,16),np.int64)
    for j,a in enumerate(i):
        t=list(T[a]);r=R.random()
        if r<.1: t=[]
        elif r<.7 and len(t)>2:
            k=R.integers(1,min(9,len(t)));keep=set(R.choice(len(t),k,replace=False)); t=[x for q,x in enumerate(t) if q in keep or (x in ANI and R.random()<.8)]
            if R.random()<.3: R.shuffle(t)
        t=([FM] if fl[j] else [])+t;t=t[:16];w[j,:len(t)]=t
    return torch.from_numpy(z),torch.from_numpy(w)
def save(): torch.save(dict(m=m.state_dict(),ema=ema,it=it,el=el+(time.time()-t0)/60,o1=o1.state_dict(),o2=o2.state_dict(),cfg=cfg),f'{tag}.pt.t');os.replace(f'{tag}.pt.t',f'{tag}.pt')
t0=t1=time.time();L=0
while (e:=(time.time()-t0)/60)<(mins if bench else total-el):
    fr=min(1,(el+e)/total);lr=min(1,it/300)*(1 if fr<.5 else .04+.96*(1-(fr-.5)/.5))
    for g in o1.param_groups:g['lr']=.012*lr
    for g in o2.param_groups:g['lr']=6e-4*lr
    z,w=batch();n=torch.randn_like(z);t=torch.sigmoid(torch.randn(BS)*1.0+.2)
    if R.random()<.1:t=torch.rand(BS)
    q=t[:,None,None,None];x=(1-q)*z+q*n
    with torch.autocast('cpu',torch.bfloat16): v=f(x,t,w)
    loss=F.mse_loss(v.float(),n-z)
    o1.zero_grad();o2.zero_grad();loss.backward();torch.nn.utils.clip_grad_norm_(ad,1.);o1.step();o2.step();it+=1;L+=loss.item()
    if it%8==0:
        d=min(.9995**8,(1+it)/(20+it))
        with torch.no_grad():
            for k,p in m.state_dict().items(): ema[k].lerp_(p,1-d)
    if it%(20 if bench else 200)==0:
        k=20 if bench else 200;print(it,round(L/k,4),round(k*BS/(time.time()-t1),1),'img/s',round(el+e),'min',flush=True);L=0;t1=time.time()
        if not bench and it%200==0: save()
if not bench: save()
