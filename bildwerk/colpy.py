import sys;from sample import *;from kandlib import run,pad;from collage import *;from texlib import TF,TG,TT,smoothlab,TMEAN;from zuord import regions,ZN,mh,allowed;from segpy import seg
OKI=np.where(OK)[0];zn=ZN();zn.load_state_dict(torch.load('zuord.pt'));zn.eval()
rs=RS();rs.load_state_dict(torch.load('/tmp/rs.pt')['m']);rs.eval()
def wahl(im,tok,R):
    n,l,f,X,_=regions(im);x=np.concatenate([X,np.repeat(mh(tok)[None],n,0)],1).astype(np.float32)
    with torch.no_grad():o=zn(torch.from_numpy(x)).numpy()
    lg=o[:,5:]-np.log(np.exp(o[:,5:]).sum(1,keepdims=True));P=np.minimum(allowed(tok,X),2.)
    s=set(tok);b=np.array([.25*min(2,len(s&t)) for t in TT],np.float32)
    D=((o[:,None,:5]-TF[None,OKI,3:8])**2).sum(-1)*1.5+(-.35*lg+P)[:,TG[OKI]]-b[OKI];t=OKI[D.argmin(1)]
    return l,t
@torch.no_grad()
def rest(x,C,sg,mode,E=None,g=None,sc=0):
    c=torch.zeros(1,8,128,128);c[:,:3]=C;c[:,3]=sg*8;c[:,5]=torch.randn(128,128,generator=g);c[:,6]=mode;c[:,7]=sc
    if E is not None:c[:,4]=E
    return rs(x+2*sg*torch.randn(x.shape,generator=g),c)
up=lambda a,s:cv2.resize(a,(s,s),interpolation=cv2.INTER_LINEAR)
T_=lambda a:torch.from_numpy(a.astype(np.float32)/127.5-1).permute(2,0,1)[None].contiguous()
U8=lambda t:((t[0].clamp(-1,1)+1)*127.5).byte().permute(1,2,0).numpy()
lp=lambda t:F.interpolate(F.avg_pool2d(t,8),scale_factor=8.,mode='bilinear')
def wieder(y,C,a=.35,g=None):
    C5=F.interpolate(C,scale_factor=4.,mode='bilinear');pl=[]
    for i in range(20):
        pl.append(.06)
        if i in(6,13):pl.append(.12)
    for sg in pl:
        z=rest(y,C,sg,1,g=g);y=y+a*(z-y);y=(y+lp(C5-y)).clamp(-1,1)
    return y
def collage(flat,tok,m,ids,seed):
    R=np.random.default_rng(seed);g=torch.Generator().manual_seed(seed);l,t=wahl(flat,tok,R);_,_,fl=seg(flat,220.,20)
    L=smoothlab(l,512);big=up(flat,512).astype(np.float32);h=hint(L,t,0,0,seed%997)*((big.mean(2)+40)/165)*.8;c1=np.clip(big+h[...,None],0,255)
    x0=torch.from_numpy(cv2.resize(c1,(128,128),interpolation=cv2.INTER_AREA)/127.5-1).permute(2,0,1)[None].float()
    with torch.no_grad():z=(A.enc(x0)-MU)/SD
    x=run(m,[pad(ids)],[pad([])],n=30,g=3.5,seed=seed,start=.62,z0=z);d=x[0]
    l,t=wahl(d,tok,R);L=smoothlab(l,512);big=up(d,512).astype(np.float32);h=hint(L,t,0,0,seed%997)*((big.mean(2)+40)/165)*.5;c=np.clip(big+h[...,None],0,255);E=edges(L,5);X=T_(c);n=.35*torch.randn(X.shape,generator=g)+T_(cv2.GaussianBlur(c,(0,0),4));e=torch.from_numpy(E)[None,None];X=torch.where(e>0,n,X)
    C=T_(d);y=rest(X,C,.06,1,F.avg_pool2d(e,4)[:,0],g);roh=y;y=wieder(y,C,g=g);y=rest(y,C,0,1,g=g)
    return fl,c1,d,c,U8(roh),U8(y),U8(rest(T_(up(d,512)),C,0,0,g=g))
