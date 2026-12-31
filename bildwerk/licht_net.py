# Licht-Netz in PyTorch (gleiche Gewichtsnamen wie tpu/licht.py): Farbflaechen oder gemaltes 256er Bild -> scharfes 512er Foto
import torch,torch.nn as nn,torch.nn.functional as F
import sys;sys.path.insert(0,'/home/claude/own/gpu');from nets import RB,PN
class Licht(nn.Module):
    def __init__(s,C0=96,C1=160,C2=256,C3=320,CH=64):
        super().__init__();c=nn.Conv2d;s.i=c(20,C0,3,padding=1);rb=lambda a,m:nn.ModuleList([RB(a) for _ in range(m)])
        s.e0,s.e1,s.e2,s.m,s.d2,s.d1,s.d0,s.h=rb(C0,2),rb(C1,2),rb(C2,3),rb(C3,4),rb(C2,3),rb(C1,3),rb(C0,3),rb(CH,2)
        s.n1,s.n2,s.n3,s.u2,s.u1,s.u0,s.uh=c(4*C0,C1,1),c(4*C1,C2,1),c(4*C2,C3,1),c(C3,4*C2,1),c(C2,4*C1,1),c(C1,4*C0,1),c(C0,4*CH,1);s.s2,s.s1,s.s0=c(2*C2,C2,1),c(2*C1,C1,1),c(2*C0,C0,1);s.no=PN(CH);s.o=c(CH,12,3,padding=1)
        for k,m in s.named_modules():
            if isinstance(m,c):g=.05 if k.endswith('.b') or k=='o' else 1.;nn.init.normal_(m.weight,std=g/(m.weight[0].numel())**.5);nn.init.zeros_(m.bias)
    def forward(s,x,t,r=None):
        B,_,H,W=x.shape;r=torch.randn(B,1,H,W,device=x.device) if r is None else r;f=lambda L,y:[y:=b(y) for b in L][-1]
        y=f(s.e0,s.i(F.pixel_unshuffle(torch.cat([x,t.view(-1,1,1,1).expand(B,1,H,W).to(x.dtype),r.to(x.dtype)],1),2)));a=y;y=f(s.e1,s.n1(F.pixel_unshuffle(y,2)));b=y;y=f(s.e2,s.n2(F.pixel_unshuffle(y,2)));c=y;y=f(s.m,s.n3(F.pixel_unshuffle(y,2)))
        y=f(s.d2,s.s2(torch.cat([F.pixel_shuffle(s.u2(y),2),c],1)));y=f(s.d1,s.s1(torch.cat([F.pixel_shuffle(s.u1(y),2),b],1)));y=f(s.d0,s.s0(torch.cat([F.pixel_shuffle(s.u0(y),2),a],1)));y=f(s.h,F.pixel_shuffle(s.uh(y),2))
        return F.interpolate(x.float(),scale_factor=2.,mode='bilinear',align_corners=False)+F.pixel_shuffle(s.o(F.silu(s.no(y))),2).float()

class Licht256(nn.Module):       # 256 -> 256: Farbflaechen mit Verlauf oder gemaltes Bild -> Foto
    def __init__(s,C0=80,C1=144,C2=240,C3=320):
        super().__init__();c=nn.Conv2d;s.i=c(20,C0,3,padding=1);rb=lambda a,m:nn.ModuleList([RB(a) for _ in range(m)])
        s.e0,s.e1,s.e2,s.m,s.d2,s.d1,s.d0=rb(C0,2),rb(C1,2),rb(C2,3),rb(C3,4),rb(C2,3),rb(C1,3),rb(C0,4)
        s.n1,s.n2,s.n3,s.u2,s.u1,s.u0=c(4*C0,C1,1),c(4*C1,C2,1),c(4*C2,C3,1),c(C3,4*C2,1),c(C2,4*C1,1),c(C1,4*C0,1);s.s2,s.s1,s.s0=c(2*C2,C2,1),c(2*C1,C1,1),c(2*C0,C0,1);s.no=PN(C0);s.o=c(C0,12,3,padding=1)
        for k,m in s.named_modules():
            if isinstance(m,c):g=.05 if k.endswith('.b') or k=='o' else 1.;nn.init.normal_(m.weight,std=g/(m.weight[0].numel())**.5);nn.init.zeros_(m.bias)
    def forward(s,x,t,r=None):
        B,_,H,W=x.shape;r=torch.randn(B,1,H,W,device=x.device) if r is None else r;f=lambda L,y:[y:=b(y) for b in L][-1]
        y=f(s.e0,s.i(F.pixel_unshuffle(torch.cat([x,t.view(-1,1,1,1).expand(B,1,H,W).to(x.dtype),r.to(x.dtype)],1),2)));a=y;y=f(s.e1,s.n1(F.pixel_unshuffle(y,2)));b=y;y=f(s.e2,s.n2(F.pixel_unshuffle(y,2)));c=y;y=f(s.m,s.n3(F.pixel_unshuffle(y,2)))
        y=f(s.d2,s.s2(torch.cat([F.pixel_shuffle(s.u2(y),2),c],1)));y=f(s.d1,s.s1(torch.cat([F.pixel_shuffle(s.u1(y),2),b],1)));y=f(s.d0,s.s0(torch.cat([F.pixel_shuffle(s.u0(y),2),a],1)))
        return x.float()+F.pixel_shuffle(s.o(F.silu(s.no(y))),2).float()
