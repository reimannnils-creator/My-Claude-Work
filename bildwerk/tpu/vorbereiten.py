# Startgewichte fuer die TPU: Skalierung zuruecknehmen, von 8 auf 14 Bloecke wachsen (neue Bloecke tun anfangs nichts), ein Zusatzwort "unscharf"
import sys;sys.path.insert(0,'/home/claude/own/gpu');import torch,numpy as np,json;from voc import *
Z_='/home/claude/own/tpu/'
def zurueck(sd,L,a=1/256,b=1/2048,g=1/64):
    q={k:v.clone().float() for k,v in sd.items()};s2,s3,b2,b3=f'sk.{L//2-2}',f'sk.{L//2-1}',f'b.{L-2}',f'b.{L-1}'
    def mal(k,f):
        for e in('.weight','.bias'):q[k+e]/=f
    mal(s2,a);mal(b2+'.o',a);mal(b2+'.p',a);mal(s3,b);d=q[s3+'.weight'].shape[0];q[s3+'.weight'][:,:d]*=a;mal(b3+'.o',b);mal(b3+'.p',b);h=q[b3+'.fg.weight'].shape[0]//2;q[b3+'.fg.weight'][h:]/=g;q[b3+'.fg.bias'][h:]/=g;q[b3+'.p.weight']*=g;return q
def wachse(q,L,N,seed):
    o={};h=L//2;H=N//2;n=H-h;g=torch.Generator().manual_seed(seed);d=q['ip'].shape[-1]
    for k,v in q.items():
        if k.startswith('b.'):i=int(k.split('.')[1]);o[f"b.{i if i<h else i+N-L}.{k.split('.',2)[2]}"]=v
        elif k.startswith('sk.'):i=int(k.split('.')[1]);o[f"sk.{i+n}.{k.split('.',2)[2]}"]=v
        else:o[k]=v
    for i in range(h,h+N-L):
        for e in('qkv.weight','qkv.bias','fg.weight','fg.bias'):v=q[f'b.{h-1 if i<H else h}.{e}'];o[f'b.{i}.{e}']=v+v.std()*.3*torch.randn(v.shape,generator=g) if v.ndim>1 else v.clone()
        for e in('o','p'):v=q[f'b.{h-1 if i<H else h}.{e}.weight'];o[f'b.{i}.{e}.weight']=torch.zeros_like(v);o[f'b.{i}.{e}.bias']=torch.zeros(v.shape[0])
        a=q[f'b.{h-1 if i<H else h}.ad'].clone();o[f'b.{i}.ad']=a
    for j in range(n):w=torch.zeros(d,2*d);w[:,:d]=torch.eye(d);o[f'sk.{j}.weight']=w;o[f'sk.{j}.bias']=torch.zeros(d)
    return o
if __name__=='__main__':
    NL=14
    for n in('haupt','fuchs'):
        c=torch.load(f'/home/claude/own/gpu/stand/{n}.pt',map_location='cpu',weights_only=False);cfg=dict(c['cfg']);L=cfg['L'];q=c['ema'];q=zurueck(q,L) if c.get('um') else {k:v.float() for k,v in q.items()};q=wachse(q,L,NL,3)
        e=q['emb.weight'];q['emb.weight']=torch.cat([e,torch.zeros(1,e.shape[1])]);cfg=dict(cfg,L=NL,V=e.shape[0]+1,aus=6 if n=='haupt' else 7);np.savez(Z_+f'start_{n}.npz',cfg=json.dumps(cfg),**{'m/'+k:v.half().numpy() for k,v in q.items()},**{'e/'+k:v.half().numpy() for k,v in q.items()});print(n,cfg,sum(v.numel() for v in q.values())/1e6,'Mio')
    pad=lambda w:[I[x] for x in w.split()]+[0]*(16-len(w.split()))
    PH='car red road mountain;dog brown grass;castle hill sunset;teddy brown toy;cup white coffee table;horse meadow;airplane blue sky;skyline city night;cat gray close;motorcycle black road;lake mountain reflection;elephant savanna;watch silver product;shoe red product studio;bottle green product;phone black product white;owl branch;waterfall forest;lighthouse ocean sunset;pizza table;train station;guitar;flower pink close;beach ocean;tiger;bus red city street;house garden;camera black;apple red;boat lake;desert dune sky;bicycle street'.split(';')
    NF=I['fuchszahl'];FL=[]
    from foxgpu import FELL,LINKS,RECHTS
    for z,v,c,o in [('portrait','f','orange','autumn forest'),('portrait','l','weiss','snow'),('standing','r','rot','meadow grass'),('portrait','r','grau','rock'),('standing','l','orange','snow'),('portrait','f','gold','field'),('standing','r','schwarz','forest'),('portrait','l','braun','lake'),('portrait','f','rot','night'),('standing','f','orange','forest'),('portrait','r','orange','meadow'),('portrait','l','orange','forest'),('standing','l','rot','field'),('portrait','f','weiss','mountain'),('standing','r','orange','beach ocean'),('portrait','f','schwarz','snow')]:
        w=[NF,I[z],I['fuchszwei' if v=='f' else 'fuchsdrei']]+([LINKS] if v=='l' else [RECHTS] if v=='r' else [])+[I[FELL[c]]]+[I[x] for x in o.split()];FL.append(w+[0]*(16-len(w)))
    json.dump(dict(V=len(V)+1,unscharf=len(V),fm=I['flaechenmodus'],tier=sorted(int(i) for i in ANI|OBJ),probe_haupt=[[pad(p),[0]*16] for p in PH],probe_fuchs=[[w,[NF]+[0]*15] for w in FL]),open(Z_+'worte.json','w'))
