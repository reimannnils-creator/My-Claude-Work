import torch,time,os
from nets import *
torch.set_num_threads(2)
d,L=384,8
m=Diff(V=196,C=8,c=int(os.environ.get('C',192)),d=d,L=L,h=6,T=16).to(memory_format=torch.channels_last)
x=torch.randn(64,8,16,16);t=torch.rand(64);w=torch.randint(1,99,(64,16))
def go():
    with torch.autocast('cpu',torch.bfloat16): l=m(x,t,w).float().pow(2).mean()
    l.backward()
go();t0=time.time();go();go();print('fwd+bwd',64*2/(time.time()-t0),'img/s')
from torch.profiler import profile
with profile() as p: go()
print(p.key_averages().table(sort_by='self_cpu_time_total',row_limit=14,max_name_column_width=40)[:2600])
mu=[q for k,q in m.named_parameters() if q.ndim==2 and k.startswith(('b.','sk.','dn','up.','pt'))and not k.endswith('ad')];o=Muon(mu,.01);o.step();t0=time.time();o.step();print('muon',time.time()-t0,'s')
