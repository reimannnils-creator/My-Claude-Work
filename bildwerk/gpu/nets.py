import os
FL=int(os.environ.get('FL','0'))
import torch,torch.nn as nn,torch.nn.functional as F,math
class PN(nn.Module):               # Norm ueber die Kanaele je Bildpunkt (kein globaler Schritt noetig)
    def __init__(s,c,aff=True):
        super().__init__(); s.g=nn.Parameter(torch.ones(c)) if aff else None
    def forward(s,x):
        r=torch.rsqrt(x.float().pow(2).mean(1,keepdim=True)+1e-4).to(x.dtype);y=x*r
        return y if s.g is None else y*s.g[:,None,None].to(x.dtype)
def rn(x): return x*torch.rsqrt(x.float().pow(2).mean(-1,keepdim=True)+1e-4).to(x.dtype)
class RB(nn.Module):               # Residualblock: Norm-Conv-SiLU-Conv
    def __init__(s,c):
        super().__init__(); s.n=PN(c);s.a=nn.Conv2d(c,c,3,padding=1);s.b=nn.Conv2d(c,c,3,padding=1);nn.init.zeros_(s.b.weight);nn.init.zeros_(s.b.bias)
    def forward(s,x): return x+s.b(F.silu(s.a(F.silu(s.n(x)))))
def down(a,b): return nn.Sequential(nn.PixelUnshuffle(2),nn.Conv2d(4*a,b,1))
def up(a,b): return nn.Sequential(nn.Conv2d(a,4*b,1),nn.PixelShuffle(2))
class AE(nn.Module):               # 128x128x3 <-> 16x16xC
    def __init__(s,C=8):
        super().__init__()
        s.enc=nn.Sequential(nn.PixelUnshuffle(2),nn.Conv2d(12,48,3,padding=1),RB(48),down(48,96),RB(96),down(96,192),RB(192),RB(192),PN(192),nn.SiLU(),nn.Conv2d(192,C,1))
        s.dec=nn.Sequential(nn.Conv2d(C,256,3,padding=1),RB(256),RB(256),RB(256),up(256,128),RB(128),RB(128),RB(128),up(128,64),RB(64),RB(64),PN(64),nn.SiLU(),nn.Conv2d(64,12,3,padding=1),nn.PixelShuffle(2))
class PatchD(nn.Module):           # Patch-Diskriminator
    def __init__(s,i=3,c=48):
        super().__init__(); L=nn.utils.parametrizations.spectral_norm
        s.l=nn.ModuleList([L(nn.Conv2d(i*4,c,3,padding=1)),L(nn.Conv2d(c*4,c*2,3,padding=1)),L(nn.Conv2d(c*8,c*4,3,padding=1)),L(nn.Conv2d(c*4,c*4,3,padding=1)),L(nn.Conv2d(c*4,1,3,padding=1))])
    def forward(s,x):
        f=[];x=F.pixel_unshuffle(x,2);x=F.leaky_relu(s.l[0](x),.2);f.append(x);x=F.leaky_relu(s.l[1](F.pixel_unshuffle(x,2)),.2);f.append(x);x=F.leaky_relu(s.l[2](F.pixel_unshuffle(x,2)),.2);f.append(x);x=F.leaky_relu(s.l[3](x),.2);f.append(x);return s.l[4](x),f
class Blk(nn.Module):
    def __init__(s,d,h,m=3):
        super().__init__(); s.h=h
        s.qkv=nn.Linear(d,3*d);s.o=nn.Linear(d,d);s.fg=nn.Linear(d,2*m*d);s.p=nn.Linear(m*d,d);s.ad=nn.Parameter(torch.zeros(6,d))
    def forward(s,x,c):
        B,N,D=x.shape;a=(s.ad+c).unbind(1)
        q,k,v=s.qkv(rn(x)*(1+a[1][:,None])+a[0][:,None]).view(B,N,3,s.h,D//s.h).permute(2,0,3,1,4)
        q=q*torch.rsqrt(q.float().pow(2).sum(-1,keepdim=True)+1e-6).to(q.dtype)*10;k=k*torch.rsqrt(k.float().pow(2).sum(-1,keepdim=True)+1e-6).to(q.dtype)
        y=(F.scaled_dot_product_attention(q,k,v,scale=1.) if FL else ((q@k.transpose(-1,-2)).float().softmax(-1).to(v.dtype)@v)).transpose(1,2).reshape(B,N,D)
        if getattr(s,'gross',0):
            with torch.autocast(x.device.type,enabled=False):y=s.o(y.float())
        else:y=s.o(y)
        x=x+a[2][:,None]*y
        z=rn(x)*(1+a[4][:,None])+a[3][:,None]
        f,g=s.fg(z).chunk(2,-1);h=F.silu(f.float())*g.float() if getattr(s,'gross',0) else F.silu(f)*g
        if getattr(s,'gross',0):   # letzte Bloecke haben grosse Werte: hier volle Genauigkeit
            with torch.autocast(x.device.type,enabled=False):h=s.p(h.float())
        else:h=s.p(h)
        return x+a[5][:,None]*h
class CB(nn.Module):               # Conv-Block mit Zeitmodulation
    def __init__(s,c,d):
        super().__init__(); s.n=PN(c,False);s.a=nn.Conv2d(c,c,3,padding=1);s.b=nn.Conv2d(c,c,3,padding=1);s.t=nn.Linear(d,2*c);nn.init.zeros_(s.b.weight);nn.init.zeros_(s.b.bias);nn.init.zeros_(s.t.weight);nn.init.zeros_(s.t.bias)
    def forward(s,x,c):
        a,b=s.t(c)[:,:,None,None].chunk(2,1); return x+s.b(F.silu(s.a(F.silu(s.n(x)*(1+a)+b))))
class Diff(nn.Module):
    def __init__(s,V=2048,C=8,c=192,d=384,L=8,h=6,T=16):
        super().__init__(); s.L=L;s.d=d
        s.emb=nn.Embedding(V,d,padding_idx=0);s.tp=nn.Parameter(torch.randn(1,T,d)*.02);s.ip=nn.Parameter(torch.randn(1,64,d)*.02)
        s.te=nn.Sequential(nn.Linear(256,d),nn.SiLU(),nn.Linear(d,d));s.pt=nn.Linear(d,d);s.mod=nn.Linear(d,6*d)
        s.i=nn.Conv2d(C,c,3,padding=1);s.e1=CB(c,d);s.e2=CB(c,d);s.dn=nn.Linear(4*c,d)
        s.b=nn.ModuleList([Blk(d,h) for _ in range(L)])
        for i in range(L//2,L):s.b[i].gross=1
        s.sk=nn.ModuleList([nn.Linear(2*d,d) for _ in range(L//2)])
        s.up=nn.Linear(d,4*c);s.mg=nn.Conv2d(2*c,c,1);s.d1=CB(c,d);s.d2=CB(c,d);s.no=PN(c);s.o=nn.Conv2d(c,C,3,padding=1)
        nn.init.zeros_(s.mod.weight);nn.init.zeros_(s.mod.bias);nn.init.zeros_(s.o.weight);nn.init.zeros_(s.o.bias);nn.init.normal_(s.emb.weight,std=1.);s.emb.weight.data[0]=0
        for b in s.b: b.ad.data[2]=.3;b.ad.data[5]=.3
        for k in s.sk:
            k.weight.data.zero_();k.bias.data.zero_();k.weight.data[:,:d]=torch.eye(d)
    def forward(s,x,t,w):          # x: B,C,16,16  t: B in 0..1 (1=Rauschen)  w: B,T Wort-Nummern
        f=torch.exp(-math.log(10000)*torch.arange(128,device=x.device)/128);a=t[:,None]*1000*f[None]
        e=s.emb(w);m=(w>0).float()[...,None];pool=(e*m).sum(1)/m.sum(1).clamp(min=1)
        c=F.silu(s.te(torch.cat([a.cos(),a.sin()],1).to(x.dtype))+s.pt(pool));M=s.mod(c).view(-1,6,s.d)
        x=s.i(x)
        if getattr(s,'_z',None) is not None: x=x+s._z;s._z=None
        x=s.e1(x,c);h=s.e2(x,c);B,C,H,W=h.shape
        y=torch.cat([s.dn(F.pixel_unshuffle(h,2).flatten(2).transpose(1,2))+s.ip,e+s.tp],1).float()
        S=[]
        for i,b in enumerate(s.b):
            if i>=s.L-s.L//2:
                y=torch.cat([y,S.pop()],-1).float()
                with torch.autocast(y.device.type,enabled=False):y=s.sk[i-(s.L-s.L//2)](y)
            if i!=getattr(s,'aus',-1):y=b(y,M)
            if i==2 and getattr(s,'aux',0):s_h=y[:,:64]
            if i<s.L//2: S.append(y)
        y=s.up(rn(y[:,:64])).transpose(1,2).reshape(B,4*C,H//2,W//2)
        x=s.mg(torch.cat([F.pixel_shuffle(y,2),h],1));x=s.d2(s.d1(x,c),c);x=s.o(F.silu(s.no(x)));return (x,s_h) if getattr(s,'aux',0) else x
class SR(nn.Module):               # Schaerfungsnetz 4x, arbeitet auf 128er Raster
    def __init__(s,c=64,n=10,r=4,ns=True):
        super().__init__(); s.ns=ns;s.r=r;s.i=nn.Conv2d(3+(1 if ns else 0),c,3,padding=1);s.b=nn.ModuleList([nn.ModuleList([nn.Conv2d(c,c,3,padding=1),nn.Conv2d(c,c,3,padding=1)]) for _ in range(n)]);s.o=nn.Conv2d(c,3*r*r,3,padding=1)
        for b in s.b: b[1].weight.data*=.1;b[1].bias.data.zero_()
        s.o.weight.data*=.1
    def forward(s,x,z=None):
        y=s.i(torch.cat([x,z],1) if s.ns else x);k=y
        for a,b in s.b: y=y+b(F.leaky_relu(a(F.leaky_relu(y,.2)),.2))
        return F.interpolate(x,scale_factor=s.r,mode='bilinear',align_corners=False)+F.pixel_shuffle(s.o(F.leaky_relu(y+k,.2)),s.r)
class Muon(torch.optim.Optimizer):
    def __init__(s,ps,lr=.01,mom=.95): super().__init__(ps,dict(lr=lr,mom=mom))
    @torch.no_grad()
    def step(s):
        for g in s.param_groups:
            for p in g['params']:
                if p.grad is None: continue
                st=s.state[p];G=p.grad
                m=st.setdefault('m',torch.zeros_like(G));m.mul_(g['mom']).add_(G);u=(G+g['mom']*m).flatten(1)
                T=u.shape[0]>u.shape[1];u=u.T if T else u;u=u/(u.norm()+1e-7)
                u=u.to(torch.bfloat16 if u.device.type=='cpu' else torch.float32)
                for a,b,c in ((3.4445,-4.775,2.0315),)*5:
                    A=u@u.T;B_=torch.addmm(A,A,A,beta=b,alpha=c);u=torch.addmm(u,B_,u,beta=a)
                u=u.float()
                u=u.T if T else u;p.add_(u.reshape(p.shape),alpha=-g['lr']*getattr(p,'_f',1.)*max(1,p.shape[0]/max(1,p[0].numel()))**.5)
class RS(nn.Module):               # Restaurier-Netz: Bild (4x4 gefaltet) + Vorlage + Rauschstaerke -> sauberes Bild
    def __init__(s,c=96,n=6):
        super().__init__();s.i=nn.Conv2d(56,c,1);s.b=nn.ModuleList([nn.ModuleList([nn.Conv2d(c,c,3,padding=1),nn.Conv2d(c,c,3,padding=1)]) for _ in range(n)]);s.o=nn.Conv2d(c,48,3,padding=1)
        for b in s.b: b[1].weight.data*=.1;b[1].bias.data.zero_()
        s.o.weight.data*=.1;s.o.bias.data.zero_()
    def forward(s,x,c):            # x: B,3,H,W   c: B,8,H/4,W/4 (Vorlage3, Sigma, Rand, Zufall, Modus, Massstab)
        y=s.i(torch.cat([F.pixel_unshuffle(x,4),c],1));k=y
        for a,b in s.b: y=y+b(F.leaky_relu(a(F.leaky_relu(y,.2)),.2))
        return x+F.pixel_shuffle(s.o(F.leaky_relu(y+k,.2)),4)
class Detail(Diff):                # Detail-Diffusion: malt eine 128er Kachel des groesseren Bildes, gefuehrt vom kleinen Bild (z)
    def __init__(s,**k): super().__init__(**k);s.ic=nn.Conv2d(k.get('C',8),k.get('c',192),3,padding=1);nn.init.zeros_(s.ic.weight);nn.init.zeros_(s.ic.bias)
    def forward(s,x,t,w,z):
        s._z=s.ic(z);return super().forward(x,t,w)
def verkuerzen(q,behalten=(0,1,6,7)):   # 8 Bloecke -> 4 Bloecke, Sprungverbindungen passend umhaengen
    o={};H=4
    for k,v in q.items():
        if k.startswith('b.'):
            i=int(k.split('.')[1])
            if i in behalten:o['b.%d.%s'%(behalten.index(i),k.split('.',2)[2])]=v
        elif k.startswith('sk.'):
            i=int(k.split('.')[1])+H
            if i in behalten:o['sk.%d.%s'%(behalten.index(i)-len(behalten)//2,k.split('.',2)[2])]=v
        else:o[k]=v
    return o
def umskalieren(sd,L,a=1/256,b=1/2048,g=1/64):
    """Exakt gleichwertige Umrechnung: der Zwischenwert der letzten zwei Bloecke wird klein gehalten (danach folgt ohnehin eine Normierung)."""
    q={k:v.clone() for k,v in sd.items()};s2,s3,b2,b3=f'sk.{L//2-2}',f'sk.{L//2-1}',f'b.{L-2}',f'b.{L-1}';F_={}
    def mal(k,f):
        for e in('.weight','.bias'):q[k+e]*=f
        F_[k]=f
    mal(s2,a);mal(b2+'.o',a);mal(b2+'.p',a);mal(s3,b);d=q[s3+'.weight'].shape[0];q[s3+'.weight'][:,:d]/=a;mal(b3+'.o',b);mal(b3+'.p',b)
    h=q[b3+'.fg.weight'].shape[0]//2;q[b3+'.fg.weight'][h:]*=g;q[b3+'.fg.bias'][h:]*=g;q[b3+'.p.weight']/=g;F_[b3+'.p']=b/g
    return q,F_
class Frei(nn.Module):             # Freisteller: Bild 256x256 -> Deckkraft 256x256 (U-Netz, eigene Bauart)
    def __init__(s,c=(32,64,128,192,256),n=(1,2,2,4,3)):
        super().__init__();K=len(c);s.K=K;s.i=nn.Conv2d(12,c[0],3,padding=1)
        s.e=nn.ModuleList([nn.ModuleList([RB(c[k]) for _ in range(n[k])]) for k in range(K)]);s.dn=nn.ModuleList([nn.Conv2d(4*c[k],c[k+1],1) for k in range(K-1)])
        s.up=nn.ModuleList([nn.Conv2d(c[k+1],4*c[k],1) for k in range(K-1)]);s.mg=nn.ModuleList([nn.Conv2d(2*c[k],c[k],1) for k in range(K-1)]);s.d=nn.ModuleList([nn.ModuleList([RB(c[k]) for _ in range(1 if k<2 else 2)]) for k in range(K-1)])
        s.no=PN(c[0]);s.o=nn.Conv2d(c[0],4,3,padding=1);nn.init.zeros_(s.o.weight);nn.init.zeros_(s.o.bias)
    def forward(s,x):
        y=s.i(F.pixel_unshuffle(x,2));S=[]
        for k in range(s.K):
            for b in s.e[k]:y=b(y)
            if k<s.K-1:S.append(y);y=s.dn[k](F.pixel_unshuffle(y,2))
        for k in range(s.K-2,-1,-1):
            y=s.mg[k](torch.cat([F.pixel_shuffle(s.up[k](y),2),S[k]],1))
            for b in s.d[k]:y=b(y)
        return F.pixel_shuffle(s.o(F.silu(s.no(y))),2)
