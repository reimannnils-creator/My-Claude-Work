# Detailstufe fuer Evara messen (512er Ergebnis gegen das 128er Bild)
import sys;sys.argv=['x','1'];from mess import *
from nets_gpu import Detail
import time
W=W[:20];H=H[:20];import mess;mess.W=W;mess.H=H
dm,rs=netz4('gpu/stand/detail.pt',Detail),rsnetz();m=netz4('gpu/stand/haupt.pt');R=np.random.default_rng(3);PW=[pad(w) for w in W];U=[pad([])]*20
V0=np.stack([vorlage(w,R) for w in W]);t=kl(np.stack([textur(f,w,R,.3)[0] for f,w in zip(V0,W)]),128)
e=np.concatenate([dec(male(m,PW[i:i+10],U[i:i+10],5+i,enc(Tn(t[i:i+10])),.3,g=7.,n=12)) for i in(0,10)]);del m
B=[];gr_=lambda x,s:np.stack([cv2.resize(a,(s,s),interpolation=cv2.INTER_CUBIC) for a in x])
def zeig(n,x):print(f'{n:26s} erkannt %.3f  top3 %.3f  naehe %.4f'%werte(x),flush=True);B.append(kl(x,256) if x.shape[1]>=256 else gr_(x,256))
def fein(im,start,n,pl,tg,seed=1,rau=.1):
    big=F.interpolate(Tn(im),scale_factor=2.,mode='bilinear');g_=torch.Generator().manual_seed(seed);c=enc(big);z0=c if tg is None else enc(Tn(kl(np.stack([textur(f,w,R,tg)[0] for f,w in zip(im,W)]),256)));c=c+rau*torch.randn(c.shape,generator=g_);e=torch.randn(c.shape,generator=g_);x=z0*(1-start)+e*start;P=[(a,b) for a in(0,8,16) for b in(0,8,16)];w=torch.tensor(PW);g=torch.minimum(torch.arange(16)+.5,15.5-torch.arange(16)).clamp(max=5);g=(g[:,None]*g[None])[None,None]
    def feld(x,t,P):
        v=torch.zeros_like(x);q=torch.zeros(1,1,32,32)
        for a,b in P:
            with torch.autocast('cpu',torch.bfloat16):u=dm(x[:,:,a:a+16,b:b+16],torch.full((len(x),),t),w,c[:,:,a:a+16,b:b+16]).float()
            v[:,:,a:a+16,b:b+16]+=u*g;q[:,:,a:a+16,b:b+16]+=g
        return v/q.clamp(min=1e-6),q>0
    for i in range(n):x=x-feld(x,start*(1-i/n),P)[0]*start/n
    KA=[(0,0),(0,16),(16,0),(16,16)];KB=[(0,8),(8,0),(8,8),(8,16),(16,8)]
    for i,t in enumerate(pl):q=x*(1-t)+torch.randn(x.shape,generator=g_)*t;v,mk=feld(q,t,KB if i%2 else KA);x=torch.where(mk,q-t*v,x)
    return dec(x)
if __name__=='__main__':
    zeig('128 Bild',e);zeig('nur AE 256',dec(enc(F.interpolate(Tn(e),scale_factor=2.,mode='bilinear'))))
    P22=[.06]*20+[.12]*2
    for n,a in [('jetzt .45 T.3 +22',(.45,10,P22,.3)),('.45 T.3 +0',(.45,10,[],.3)),('.3 T.3 +0',(.3,8,[],.3)),('.3 T.3 +6',(.3,8,[.06]*6,.3)),('.2 T.3 +0',(.2,6,[],.3)),('1.0 ohne T',(1.,10,[],None)),('.6 T.3',(.6,10,[],.3))]:zeig(n,fein(e,*a))
    cv2.imwrite('/tmp/det.jpg',np.vstack([np.hstack(list(b[[0,1,2,3,4,8,10,14]])) for b in B])[...,::-1],[1,90])
