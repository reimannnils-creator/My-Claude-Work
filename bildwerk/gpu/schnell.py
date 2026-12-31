"""Schnellere Rechenwege nur fuer das CPU-Training (bfloat16 hat den vollen Zahlenbereich, die Sonderwege fuer die Grafikkarte entfallen). Gleiche Gewichte, gleiche Formel. import schnell; schnell.an(nets)"""
import torch,torch.nn.functional as F,math
B16=torch.bfloat16
def rn(x):return x*torch.rsqrt((x*x).mean(-1,keepdim=True)+1e-4)
def blk(s,x,c):
    B,N,D=x.shape;a=(s.ad+c).unbind(1);H=s.h
    u=(rn(x)*(1+a[1][:,None])+a[0][:,None]).to(B16)
    q,k,v=F.linear(u,s.qkv.weight.to(B16),s.qkv.bias.to(B16)).view(B,N,3,H,D//H).permute(2,0,3,1,4).reshape(3,B*H,N,D//H).unbind(0)
    q=F.normalize(q.float(),dim=-1,eps=1e-3)*10;k=F.normalize(k.float(),dim=-1,eps=1e-3)
    A=torch.bmm(q.to(B16),k.to(B16).transpose(1,2)).float().softmax(-1)
    y=torch.bmm(A.to(B16),v).view(B,H,N,D//H).transpose(1,2).reshape(B,N,D)
    x=x+a[2][:,None]*F.linear(y,s.o.weight.to(B16),s.o.bias.to(B16)).float()
    z=(rn(x)*(1+a[4][:,None])+a[3][:,None]).to(B16)
    f,g=F.linear(z,s.fg.weight.to(B16),s.fg.bias.to(B16)).float().chunk(2,-1)
    return x+a[5][:,None]*F.linear((F.silu(f)*g).to(B16),s.p.weight.to(B16),s.p.bias.to(B16)).float()
def diff(s,x,t,w):
    f=torch.exp(-math.log(10000)*torch.arange(128,device=x.device)/128);a=t[:,None]*1000*f[None];lin=lambda l,q:F.linear(q.to(B16),l.weight.to(B16),l.bias.to(B16)).float()
    e=s.emb(w);m=(w>0).float()[...,None];pool=(e*m).sum(1)/m.sum(1).clamp(min=1)
    c=F.silu(s.te(torch.cat([a.cos(),a.sin()],1))+s.pt(pool));M=s.mod(c).view(-1,6,s.d)
    with torch.autocast('cpu',B16):x=s.i(x);x=s.e1(x,c);h=s.e2(x,c)
    B,C,H,W=h.shape;y=torch.cat([lin(s.dn,F.pixel_unshuffle(h.float(),2).flatten(2).transpose(1,2))+s.ip,e+s.tp],1);S=[];L=s.L
    for i,b in enumerate(s.b):
        if i>=L-L//2:y=lin(s.sk[i-(L-L//2)],torch.cat([y,S.pop()],-1))
        if i!=getattr(s,'aus',-1):y=blk(b,y,M)
        if i==2 and getattr(s,'aux',0):s_h=y[:,:64]
        if i<L//2:S.append(y)
    y=lin(s.up,rn(y[:,:64])).transpose(1,2).reshape(B,4*C,H//2,W//2)
    with torch.autocast('cpu',B16):x=s.mg(torch.cat([F.pixel_shuffle(y,2),h.float()],1).contiguous(memory_format=torch.channels_last));x=s.d2(s.d1(x,c),c);x=s.o(F.silu(s.no(x)))
    return (x,s_h) if getattr(s,'aux',0) else x
def an(nets):nets.Diff.forward=diff
