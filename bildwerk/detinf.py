from fuehrung import *;from texlib import smoothlab;from colpy import wahl,hint,edges,up,seg
def ladedet(p='det.pt'):
    c=torch.load(p,weights_only=False);m=Detail(**c['cfg']);m.load_state_dict(c['ema']);return m.eval()
def enk(a):   # Bild(er) uint8 N,H,W,3 -> normierte Latente
    x=torch.from_numpy(np.ascontiguousarray(a)).permute(0,3,1,2).float()/127.5-1
    with torch.no_grad():return torch.cat([(A.enc(x[i:i+4])-MU)/SD for i in range(0,len(x),4)])
_w=torch.minimum(torch.arange(16)+.5,15.5-torch.arange(16)).clamp(max=5);_w=(_w[:,None]*_w[None])[None,None]
@torch.no_grad()
def feld(D,x,z,t,w,g=1.,U=None):       # Vorhersage fuer 32x32 Latente aus 9 ueberlappenden Kacheln
    B=len(x);P=[(y,q) for y in(0,8,16) for q in(0,8,16)];X=torch.cat([x[:,:,a:a+16,b:b+16] for a,b in P]);C=torch.cat([z[:,:,a:a+16,b:b+16] for a,b in P]);W=w.repeat(9,1)
    with torch.autocast('cpu',torch.bfloat16):
        v=D(X,torch.full((9*B,),t),W,C).float()
        if g!=1:u=D(X,torch.full((9*B,),t),U.repeat(9,1) if U is not None else W,C if U is not None else torch.zeros_like(C)).float();v=u+g*(v-u)
    o=torch.zeros_like(x);n=torch.zeros(1,1,32,32)
    for k,(a,b) in enumerate(P):o[:,:,a:a+16,b:b+16]+=v[k*B:(k+1)*B]*_w;n[:,:,a:a+16,b:b+16]+=_w
    return o/n
def detail(D,d,W,n=10,seed=0,start=1.,z0=None,sig=.1,g=1.,sh=1.):
    big=np.stack([up(a,256) for a in d]);z=enk(big);G=torch.Generator().manual_seed(seed);r=torch.randn(z.shape,generator=G);w=torch.tensor(W)
    c=z+sig*torch.randn(z.shape,generator=G);T=torch.linspace(1,0,n+1);T=sh*T/(1+(sh-1)*T);T=T*start;x=start*r+(1-start)*(z if z0 is None else z0)
    for i in range(n):x=x+(T[i+1]-T[i])*feld(D,x,c,float(T[i]),w,g)
    return x,c,G
def nachbessern(D,x,c,W,G,plan=None):   # 20x 6 % und 2x 12 % Rauschen, jeweils mit der Diffusion wiederhergestellt
    if plan is None:
        plan=[]
        for i in range(20):plan.append(.06);plan+= [.12] if i in(6,13) else []
    w=torch.tensor(W)
    for t in plan:q=(1-t)*x+t*torch.randn(x.shape,generator=G);x=q-t*feld(D,q,c,t,w)
    return x
def collage2(D,d,toks,W,seed=0,start=.55,st=.6):
    H=[];
    for k,a in enumerate(d):
        l,t=wahl(a,toks[k],None);L=smoothlab(l,256);b=up(a,256).astype(np.float32);h=cv2.resize(hint(smoothlab(l,512),t,0,0,seed+k),(256,256),interpolation=cv2.INTER_AREA);H.append(np.clip(b+h[...,None]*((b.mean(2,keepdims=True)+40)/165)*st,0,255).astype(np.uint8))
    H=np.stack(H);x,c,G=detail(D,d,W,seed=seed,start=start,z0=enk(H),n=8);return H,x,nachbessern(D,x,c,W,G)
def dek(x):return np.concatenate([dec(x[i:i+2]) for i in range(0,len(x),2)])
