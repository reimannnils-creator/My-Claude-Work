import sys;from gtest_ import *
class Aus(torch.nn.Module):       # dasselbe Netz, aber einzelne Bloecke uebersprungen = schwache Fassung ohne Zusatzgewichte
    def __init__(s,m,B):super().__init__();s.m=m;s.B=B
    def forward(s,*a):
        alt=[s.m.b[i].forward for i in s.B]
        for i in s.B:s.m.b[i].forward=lambda x,c:x
        try:return s.m(*a)
        finally:
            for i in s.B:del s.m.b[i].forward
reihe(A_,B_,g=3.5,n=16,heun=None)
for B in([3],[4],[2,5]):
    reihe(A_,B_,g=2.2,gw=1.6,w=(Aus(A_,B),Aus(B_,B)),n=16,heun=None,hi=.95)
