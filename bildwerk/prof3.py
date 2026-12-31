import torch,time,sys
from nets import *
torch.set_num_threads(2)
cfg=dict(V=200,C=8,c=192,d=384,L=8,h=6,T=16);m=Diff(**cfg)
cl=sys.argv[1]
if 'l' in cl:m.to(memory_format=torch.channels_last)
f=torch.compile(m) if 'c' in cl else m
B=int(sys.argv[2])
x=torch.randn(B,8,16,16);t=torch.rand(B);w=torch.randint(1,99,(B,16));T={}
def go():
    a=time.time()
    with torch.autocast('cpu',torch.bfloat16): y=f(x,t,w)
    l=y.float().pow(2).mean();b=time.time();l.backward();return b-a,time.time()-b
a=time.time();go();go();c=time.time()-a;r=[go() for _ in range(4)];s=[sum(q[i] for q in r)/4 for i in(0,1)];print(cl,B,'warm',round(c,1),'vor',round(s[0],2),'zurueck',round(s[1],2),round(B/sum(s),1),'img/s')
