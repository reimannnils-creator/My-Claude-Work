# Ueberbrueckung ohne GPU: Hauptnetz auf der CPU mit neuem Wortschatz weiterlernen. python cpu4.py STUNDEN
import os,sys,time,math,pickle;import numpy as np,torch,torch.nn.functional as F
sys.path.insert(0,'gpu');from nets_gpu import *;from voc import *
torch.set_num_threads(2);STD=float(sys.argv[1]);BS=96;AUS=sys.argv[2] if len(sys.argv)>2 else 'gpu/stand/haupt.pt';D='gpu/daten/';FM=I['flaechenmodus']
T=pickle.load(open(D+'worte.pkl','rb'));J=np.load('oi/cj.npy');Z=torch.from_numpy(np.load('oi/cz.npy'));w=np.load('oi/cw.npy');fi=np.load(D+'flach_i.npy');FL=np.load(D+'flach.npy',mmap_mode='r');wf=np.cumsum(w[fi]);wj=np.cumsum(np.ones(len(J)))
def pad(q):return ([*q]+[0]*16)[:16]
TJ=torch.tensor([pad(T[j]) for j in J]);TF_=torch.tensor([pad(T[j]) for j in fi]);tier=torch.zeros(len(V),dtype=torch.bool);tier[list(ANI|OBJ)]=True;ur=torch.rand
q=torch.load(AUS,map_location='cpu',weights_only=False);cfg=dict(q['cfg'],V=len(V));fl=lambda d:{k:v.float() for k,v in d.items()};a,e=fl(q['m']),fl(q['ema']);x,F_=umskalieren(a,cfg['L'])
if not q.get('um'):a=x;e=umskalieren(e,cfg['L'])[0]
v_=a['emb.weight'].shape[0]
if v_<len(V):
    g=torch.Generator().manual_seed(7);m_=a['emb.weight'][1:v_];z_=m_.mean(0)+m_.std(0)*.6*torch.randn(len(V)-v_,m_.shape[1],generator=g)
    for d in(a,e):d['emb.weight']=torch.cat([d['emb.weight'],z_])
m=Diff(**cfg);m.load_state_dict(a);m=m.to(memory_format=torch.channels_last);ema=e;mu,ad=[],[]
for k,p in m.named_parameters():p._f=F_.get(k.rsplit('.',1)[0],1.);(mu if p.ndim==2 and k.startswith(('b.','sk.','dn','up.','pt')) and not k.endswith('ad') else ad).append(p)
MLR,ALR=.006,5e-4;o1=Muon(mu,MLR);o2=torch.optim.AdamW([dict(params=[p for p in ad if p._f==f],f=f) for f in sorted({p._f for p in ad})],ALR,betas=(.9,.98),weight_decay=0.);it=q.get('git',0);t0=time.time();L=0;c=0;sp=t0
def woerter(t):
    B=len(t);r=ur(B,1);da=t>0;ar=torch.arange(16)[None];keep=ur(B,16)<(ur(B,1)**.7).clamp(min=.15);keep=keep|(tier[t]&(ur(B,16)<.8));keep=torch.where(r<.7,keep,torch.ones_like(keep))&~(r<.1);keep&=da;pos=ar.float().expand(B,16);pos=torch.where(ur(B,1)<.25,ur(B,16)*16,pos);return torch.gather(t*keep,1,torch.where(keep,pos,torch.full_like(pos,99.)).argsort(1))
def sichern():
    h=lambda d:{k:v.half() for k,v in d.items()}
    if not all(torch.isfinite(v).all() for v in ema.values()):print('NICHT ENDLICH');sys.exit(1)
    torch.save({**dict(m=h(m.state_dict()),ema=h(ema),cfg=cfg,git=it,gel=q.get('gel',0.),um=1),**({'rp':q['rp']} if 'rp' in q else {})},AUS+'.t');os.replace(AUS+'.t',AUS)
nf=int(BS*.12);w_=0
while (fr:=(time.time()-t0)/3600/STD)<1 and not os.path.exists('oi/STOPP'):
    w_+=1;lr=min(1,w_/100)*(1 if fr<.5 else .05+.95*.5*(1+math.cos(math.pi*(fr-.5)/.5)))
    for g in o1.param_groups:g['lr']=MLR*lr
    for g in o2.param_groups:g['lr']=ALR*lr*g['f']
    k=np.sort(np.searchsorted(wf,np.random.rand(nf)*wf[-1]));i=torch.randint(0,len(J),(BS-nf,));z=torch.cat([torch.from_numpy(FL[k]).float()/30,Z[i].float()/28]);t=torch.cat([torch.cat([torch.full((nf,1),FM),woerter(TF_[k])[:,:15]],1),woerter(TJ[i])]);z=z.contiguous(memory_format=torch.channels_last);n=torch.randn_like(z);s=torch.sigmoid(torch.randn(BS)+.3);u=s[:,None,None,None]
    with torch.autocast('cpu',torch.bfloat16):y=m((1-u)*z+u*n,s,t)
    l=F.mse_loss(y.float(),n-z);o1.zero_grad();o2.zero_grad();l.backward();torch.nn.utils.clip_grad_norm_(ad,1.);o1.step();o2.step();it+=1;d=min(.9985,w_/(w_+12))
    with torch.no_grad():
        for k_,p in m.state_dict().items():ema[k_].lerp_(p.float(),1-d)
    L+=l.item();c+=1
    if c%50==0:print(time.strftime('%H:%M'),w_,f'Fehler {L/c:.4f}, {c*BS/(time.time()-sp):.0f} Bilder/s, {fr*100:.0f} %',flush=True)
    if c>=150:L=c=0;sp=time.time();sichern()
sichern();print('FERTIG',flush=True)
