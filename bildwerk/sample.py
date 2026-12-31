import torch,numpy as np,sys,cv2,os
from nets import *; from voc import *
torch.set_num_threads(2)
s=np.load('data/lstat.npy');MU,SD=[torch.tensor(a).float()[None,:,None,None] for a in s]
def load(p='diff.pt'):
    c=torch.load(p,weights_only=False);m=Diff(**c['cfg']);m.load_state_dict(c['ema']);return m.eval(),c
A=AE();A.load_state_dict(torch.load('ae.pt')['m']);A.eval()
FM=len(V)-1
def enc(p,flat=False):
    from words import norm
    t=[M.get(w) or NM.get(norm(w)) or 0 for w in p.lower().split()];t=([FM] if flat else [])+[x for x in t if x];return (t+[0]*16)[:16]
@torch.no_grad()
def gen(m,P,n=20,g=3.,seed=0,flat=False,shift=1.):
    W=torch.tensor([enc(p,flat) for p in P]);U=torch.tensor([enc('',flat)]*len(P));x=torch.randn(len(P),8,16,16,generator=torch.Generator().manual_seed(seed))
    T=torch.linspace(1,0,n+1);T=shift*T/(1+(shift-1)*T)
    for i in range(n):
        t=torch.full((2*len(P),),T[i]);
        with torch.autocast('cpu',torch.bfloat16): v=m(torch.cat([x,x]),t,torch.cat([W,U])).float()
        c,u=v.chunk(2);gg=g if T[i]>.05 else 1.;d=u+gg*(c-u)
        x=x+(T[i+1]-T[i])*d
    return x
@torch.no_grad()
def dec(x): return ((A.dec(x*SD+MU).clamp(-1,1)+1)*127.5).byte().permute(0,2,3,1).numpy()
if __name__=='__main__':
    m,c=load(sys.argv[1] if len(sys.argv)>1 else 'diff.pt');print(c['it'],round(c['el']),'min')
    P=['mountain lake snow reflection blue sky','desert dune orange sand clear sky','sunset ocean orange cloud','green forest mist','waterfall rock green moss','tropical beach palm turquoise water','red fox snow','white horse green field','eagle flight blue sky','night star mountain','purple flower field sunset','elephant savanna']
    a=dec(gen(m,P,seed=1));b=dec(gen(m,P,seed=2));f=dec(gen(m,P,seed=1,flat=True))
    G=np.vstack([np.hstack([np.vstack([q[i],q2[i],q3[i]]) for i in r]) for r in (range(6),range(6,12)) for q,q2,q3 in [(a,b,f)]])
    cv2.imwrite('/tmp/s.jpg',cv2.resize(G,None,fx=1.6,fy=1.6,interpolation=cv2.INTER_CUBIC)[...,::-1])
