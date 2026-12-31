import torch,time,torch.nn as nn,torch.nn.functional as F
torch.set_num_threads(2)
class R(nn.Module):
    def __init__(s,i,o):
        super().__init__(); s.n1=nn.GroupNorm(8,i);s.c1=nn.Conv2d(i,o,3,padding=1);s.n2=nn.GroupNorm(8,o);s.c2=nn.Conv2d(o,o,3,padding=1);s.t=nn.Linear(256,o);s.k=nn.Conv2d(i,o,1) if i!=o else nn.Identity()
    def forward(s,x,t): 
        h=s.c1(F.silu(s.n1(x)))+s.t(t)[:,:,None,None]; return s.k(x)+s.c2(F.silu(s.n2(h)))
class U(nn.Module):
    def __init__(s,c):
        super().__init__(); a,b,d=c; s.i=nn.Conv2d(12,a,3,padding=1)
        s.d1=R(a,a);s.p1=nn.Conv2d(a,b,3,2,1);s.d2=R(b,b);s.p2=nn.Conv2d(b,d,3,2,1);s.m=nn.ModuleList([R(d,d),R(d,d)]);s.at=nn.MultiheadAttention(d,4,batch_first=True)
        s.u2=R(d+b,b);s.u1=R(b+a,a);s.o=nn.Conv2d(a,12,3,padding=1)
    def forward(s,x,t):
        x=s.i(x);a=s.d1(x,t);b=s.d2(s.p1(a),t);m=s.m[0](s.p2(b),t);B,C,H,W=m.shape;q=m.flatten(2).transpose(1,2);m=m+s.at(q,q,q)[0].transpose(1,2).view(B,C,H,W);m=s.m[1](m,t)
        m=s.u2(torch.cat([F.interpolate(m,scale_factor=2),b],1),t);m=s.u1(torch.cat([F.interpolate(m,scale_factor=2),a],1),t);return s.o(m)
for name,c in [('klein',(64,128,256)),('mittel',(128,256,384))]:
    m=U(c).to(memory_format=torch.channels_last);n=sum(p.numel() for p in m.parameters());o=torch.optim.AdamW(m.parameters(),1e-4)
    for amp in (False,True):
        x=torch.randn(16,12,32,32).to(memory_format=torch.channels_last);t=torch.randn(16,256)
        for i in range(8):
            if i==2:t0=time.time()
            with torch.autocast('cpu',torch.bfloat16,enabled=amp): l=(m(x,t)-x).pow(2).mean()
            l.backward();o.step();o.zero_grad()
        print(name,round(n/1e6,1),'Mio Parameter, bf16',amp,round(96/(time.time()-t0),1),'Bilder/s (64x64)',flush=True)
