import sys;from sample import *
@torch.no_grad()
def run(m,L,U,n=30,g=3.,seed=0,sh=1.4,start=1.,z0=None):
    W=torch.tensor(L);U=torch.tensor(U);x=torch.randn(len(L),8,16,16,generator=torch.Generator().manual_seed(seed));T=torch.linspace(1,0,n+1);T=sh*T/(1+(sh-1)*T)
    if z0 is not None: T=T[T<=start];T=torch.cat([torch.tensor([start]),T]);n=len(T)-1;x=(1-start)*z0+start*x
    for i in range(n):
        t=torch.full((2*len(L),),T[i])
        with torch.autocast('cpu',torch.bfloat16):v=m(torch.cat([x,x]),t,torch.cat([W,U])).float()
        a,u=v.chunk(2);gg=g if .05<T[i]<.985 else 1.;x=x+(T[i+1]-T[i])*(u+gg*(a-u))
    return dec(x)
pad=lambda t:(t+[0]*16)[:16]
def blatt(a,p,k=10):
    F=np.vstack([np.hstack(list(a[i:i+k])) for i in range(0,len(a),k)]);cv2.imwrite(p,F[...,::-1])
