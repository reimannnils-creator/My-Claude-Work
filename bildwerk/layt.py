# Probe: Flaechen echter Fotos als Vorlage, dann neu malen
import sys;sys.path.insert(0,'gpu');import torch,numpy as np,cv2,pickle,math
from nets_gpu import Diff,AE;torch.set_num_threads(2);torch.set_grad_enabled(False)
s=np.load('gpu/daten/lstat.npy');MU,SD=torch.from_numpy(s[0]).float()[None,:,None,None],torch.from_numpy(s[1]).float()[None,:,None,None]
def netz(p):
    q=torch.load(p,map_location='cpu',weights_only=False);m=Diff(**q['cfg']);m.load_state_dict({k:v.float() for k,v in q['ema'].items()});m.eval();return m
A=AE();A.load_state_dict({k:v.float() for k,v in torch.load('gpu/stand/scharf.pt',map_location='cpu',weights_only=False)['a'].items()});A.eval()
def dec(z):
    with torch.autocast('cpu',torch.bfloat16):x=A.dec(z*SD+MU)
    return ((x.float().clamp(-1,1)+1)*127.5).round().byte().permute(0,2,3,1).numpy()
pad=lambda t:(list(t)+[0]*16)[:16]
def male(m,W,U,seed,x0=None,start=1.,g=4.,n=22,gw=1.,aus=3,sh=1.4,lo=.1,hi=.94):
    w,u=torch.tensor(W),torch.tensor(U);x=torch.randn(len(w),8,16,16,generator=torch.Generator().manual_seed(seed));s0=start/(sh-(sh-1)*start)
    if x0 is not None:x=x0*(1-start)+x*start
    ts=[s0*(1-i/n) for i in range(n+1)];ts=[sh*t/(1+(sh-1)*t) for t in ts];alt=None;dv=1
    for k in range(n):
        a,b=ts[k],ts[k+1]
        with torch.autocast('cpu',torch.bfloat16):
            m.aus=-1;c,q=m(torch.cat([x,x]),torch.full((2*len(w),),a),torch.cat([w,u])).float().chunk(2);y=q+(g if lo<a<hi else 1.)*(c-q)
            if gw and .05<a<.95:m.aus=aus;y=y+gw*(c-m(x,torch.full((len(w),),a),w).float());m.aus=-1
        d=b-a;x=x+d*(y+(0 if alt is None or k==n-1 else .5*d/dv*(y-alt)));alt=y;dv=d
    return x
