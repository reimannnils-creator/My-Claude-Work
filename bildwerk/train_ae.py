import torch,torch.nn.functional as F,numpy as np,time,sys,cv2,math,os
from nets import *
torch.set_num_threads(2);torch.manual_seed(0)
from segpy import seg
N=int(np.load('data/n.npy'))-256;X=np.load('data/x160.npy',mmap_mode='r')
mins=float(sys.argv[1]);gan=len(sys.argv)>2 and sys.argv[2]=='gan'
m=AE().to(memory_format=torch.channels_last)
if os.path.exists('ae.pt'): m.load_state_dict(torch.load('ae.pt')['m'])
BS=16;lr0=6e-4 if not gan else 2e-4
ps=list(m.dec.parameters()) if gan else list(m.parameters())
o=torch.optim.AdamW(ps,lr0,betas=(.9 if not gan else .5,.99),weight_decay=1e-3)
ema={k:v.clone() for k,v in m.state_dict().items()}
if gan: D=PatchD().to(memory_format=torch.channels_last);oD=torch.optim.AdamW(D.parameters(),3e-4,betas=(.5,.99))
def batch(sz=128):
    i=np.sort(np.random.randint(0,N,BS));b=np.empty((BS,3,sz,sz),np.float32)
    for j,k in enumerate(i):
        y,x=np.random.randint(0,161-sz,2);a=X[k][y:y+sz,x:x+sz]
        if np.random.rand()<.3:a=seg(np.ascontiguousarray(a))[2]
        if np.random.rand()<.5:a=a[:,::-1]
        b[j]=a.transpose(2,0,1)
    return torch.from_numpy(b/127.5-1).to(memory_format=torch.channels_last)
def grad(a): return a[...,1:]-a[...,:-1],a[...,1:,:]-a[...,:-1,:]
def rec(a,b):
    l=(a-b).abs().mean()
    for k in range(3):
        for p,q in zip(grad(a),grad(b)): l=l+.5*(p-q).abs().mean()
        a,b=F.avg_pool2d(a,2),F.avg_pool2d(b,2);l=l+.5*(a-b).abs().mean()
    return l
t0=time.time();it=0;L=0;psn=0;sz=96
while (fr:=(time.time()-t0)/60/mins)<1:
    for g in o.param_groups:g['lr']=lr0*min(1,it/200)*(.5+.5*math.cos(math.pi*fr)+.02)
    x=batch(sz)
    with torch.autocast('cpu',torch.bfloat16):
        with torch.set_grad_enabled(not gan): z=m.enc(x).float()
        if not gan:
            reg=2e-3*(z.pow(2).mean((0,2,3))-1).pow(2).mean()+2e-3*z.mean((0,2,3)).pow(2).mean()+1e-4*z.pow(2).mean();zz=z+.05*torch.randn_like(z);tgt=x
            if np.random.rand()<.25: zz=F.avg_pool2d(zz,2);tgt=F.avg_pool2d(x,2)
            y=m.dec(zz).float();loss=rec(y,tgt)+reg
        else:
            zz=z+.12*torch.rand(BS,1,1,1)*torch.randn_like(z);y=m.dec(zz).float()
            r,_=D(x);f,_=D(y.detach());lD=F.softplus(-r.float()).mean()+F.softplus(f.float()).mean();
    if gan:
        oD.zero_grad();lD.backward();oD.step()
        with torch.autocast('cpu',torch.bfloat16):
            f,ff=D(y);_,fr_=D(x);fm=sum((a.float()-b.float().detach()).abs().mean() for a,b in zip(ff,fr_));loss=rec(y,x)+.06*min(1,it/500)*F.softplus(-f.float()).mean()+.6*fm
    o.zero_grad();loss.backward();torch.nn.utils.clip_grad_norm_(ps,1.);o.step();it+=1
    d=min(.999,(1+it)/(10+it))
    with torch.no_grad():
        for k,v in m.state_dict().items(): ema[k].mul_(d).add_(v,alpha=1-d)
    L+=loss.item();psn+=-10*math.log10(F.mse_loss(y.detach().clamp(-1,1),x if gan else tgt).item()/4)
    if it%200==0:
        print(it,'loss',round(L/200,4),'PSNR',round(psn/200,2),'zstd',round(z.std().item(),2),round(200*BS/(time.time()-(t1 if it>200 else t0))),'img/s',flush=True);L=psn=0;t1=time.time();torch.save({'m':ema},'ae_gan.pt' if gan else 'ae.pt')
torch.save({'m':ema},'ae_gan.pt' if gan else 'ae.pt')
