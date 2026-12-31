import torch,torch.nn.functional as F,numpy as np,time,sys,pickle,math
from nets import *;from voc import *
from uhr import time
torch.set_num_threads(2);mins=float(sys.argv[1]);BS=64;R=np.random.default_rng(0)
c=torch.load('diff.pt',weights_only=False);m=Diff(**c['cfg']);base={k:v.clone() for k,v in c['ema'].items()};m.load_state_dict(torch.load('fox_v1.pt',weights_only=False)['ema'] if __import__('os').path.exists('fox_v1.pt') else base);m.to(memory_format=torch.channels_last)
s=np.load('data/lstat.npy');MU,SD=s[0][None,:,None,None],s[1][None,:,None,None];Z=np.load('data/foxlat4.npy');T,NE=pickle.load(open('data/foxtok4.pkl','rb'))
KI=[[i for i in (range(NE) if e else range(NE,len(T))) if I[k] in T[i]] for e in(1,0) for k in('portrait','standing')]
G=np.load('data/lat.npy',mmap_mode='r');GT=pickle.load(open('data/tok.pkl','rb'));an=[i for i,t in enumerate(GT) if not set(t)&(set(ANI)|{I['flock']})]
f=torch.compile(m);mu=[];ad=[]
for k,p in m.named_parameters():
    (mu if p.ndim==2 and k.startswith(('b.','sk.','dn','up.','pt')) and not k.endswith('ad') else ad).append(p)
o1=Muon(mu,.012);o2=torch.optim.AdamW(ad,3e-4,betas=(.9,.98),weight_decay=0);ema={k:v.clone() for k,v in m.state_dict().items()};it=0;L=0;e0=0.
import os
if os.path.exists('fox_lauf3.pt'):
    q=torch.load('fox_lauf3.pt',weights_only=False);m.load_state_dict(q['m']);ema=q['ema'];o1.load_state_dict(q['o1']);o2.load_state_dict(q['o2']);it=q['it'];e0=q['el'];R=np.random.default_rng(it);print('weiter ab',it,e0,flush=True)
t0=time.time()-e0*60
while (fr:=(time.time()-t0)/60/mins)<1:
    lr=min(1,it/100)*(1 if fr<.45 else .03+.97*(1-(fr-.45)/.55))
    for g in o1.param_groups:g['lr']=.012*lr
    for g in o2.param_groups:g['lr']=3e-4*lr
    z=np.empty((BS,8,16,16),np.float32);w=np.zeros((BS,16),np.int64)
    for j in range(BS):
        if R.random()<.06: i=an[R.integers(len(an))];z[j]=G[i,R.integers(0,2)];t=[] if R.random()<.1 else GT[i][:16]
        else:
            i=int(R.random()>.5)+2*int(R.random()>.42);i=KI[i][R.integers(len(KI[i]))];z[j]=Z[i];t=T[i];t=[t[0]]+([] if R.random()<.12 else [x for x in t[1:] if R.random()<.85])
        w[j,:len(t)]=t
    z=torch.from_numpy(((z-MU)/SD).astype(np.float32));n=torch.randn_like(z);t=torch.sigmoid(torch.randn(BS)+.3);q=t[:,None,None,None]
    with torch.autocast('cpu',torch.bfloat16): v=f((1-q)*z+q*n,t,torch.from_numpy(w))
    l=F.mse_loss(v.float(),n-z);o1.zero_grad();o2.zero_grad();l.backward();torch.nn.utils.clip_grad_norm_(ad,1.);o1.step();o2.step();it+=1;L+=l.item();d=min(.998,(1+it)/(10+it))
    with torch.no_grad():
        for k,p in m.state_dict().items(): ema[k].lerp_(p,1-d)
    if it%200==0:
        torch.save(dict(m=m.state_dict(),ema=ema,o1=o1.state_dict(),o2=o2.state_dict(),it=it,el=(time.time()-t0)/60),'fox_lauf3.pt.t');os.replace('fox_lauf3.pt.t','fox_lauf3.pt')
        torch.save(dict(ema=ema,cfg=c['cfg'],it=it,el=(time.time()-t0)/60),'fox.pt.t');__import__('os').replace('fox.pt.t','fox.pt')
    if it%100==0:print(it,round(L/100,4),round((time.time()-t0)/60,1),'min',flush=True);L=0
torch.save(dict(ema=ema,cfg=c['cfg'],it=it,el=mins),'fox.pt')
torch.save({'.'+k:v for k,v in ema.items()},'fox_delta.pt');print('fertig')
