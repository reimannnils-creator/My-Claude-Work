"""Bildwerk: Training aller Modelle auf einer GPU, abwechselnd im Minutentakt.
Hauptmodell (Diffusion + Flaechen), Fuchs-Modell (immer 1 Fuchs), Decoder (Schaerfe).
Aufruf:  python training.py STUNDEN ORDNER_FUER_ZWISCHENSTAENDE
Bricht die Sitzung ab, einfach neu starten: es geht beim letzten Stand weiter."""
import os,sys,time,math,pickle,copy;os.environ['FL']='1'
import numpy as np,cv2,torch,torch.nn.functional as F
H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H)
from nets import *;from voc import V,I,M,NM,ANI;from words import norm
STD=float(sys.argv[1]) if len(sys.argv)>1 else 10.;AUS=sys.argv[2] if len(sys.argv)>2 else H+'/stand';os.makedirs(AUS,exist_ok=True)
dev='cuda' if torch.cuda.is_available() else 'cpu';TEST=int(os.environ.get('TEST','0'));BS=int(os.environ.get('BS','512' if dev=='cuda' else '8'))
dt=torch.bfloat16 if dev=='cpu' or torch.cuda.is_bf16_supported(including_emulation=False) else torch.float16
if dev=='cuda': torch.backends.cudnn.benchmark=True;torch.set_float32_matmul_precision('high');print(torch.cuda.get_device_name(),dt)
amp=lambda:torch.autocast(dev,dt);D_=H+'/daten/'
def bilder(n,mx=0):
    o=np.load(D_+n+'.npy');b=np.memmap(D_+n,np.uint8,'r');N=min(len(o)-1,mx or 1<<40);X=torch.empty((N,3,160,160),dtype=torch.uint8,device=dev if dev=='cuda' and torch.cuda.mem_get_info()[0]>9e9 else 'cpu')
    from concurrent.futures import ThreadPoolExecutor as E
    def f(i): return cv2.imdecode(b[o[i]:o[i+1]],1)[...,::-1].transpose(2,0,1)
    with E(4) as e:
        for j in range(0,N,2048):X[j:j+2048]=torch.from_numpy(np.stack(list(e.map(f,range(j,min(N,j+2048))))))
    return X
t=time.time();X=bilder('bilder.bin',TEST);XF=bilder('fuchs.bin',TEST);N,NF=len(X),len(XF);FL_=torch.from_numpy(np.load(D_+'flaechen.npy',mmap_mode='r')[:N].copy()).to(dev);print(N,'Bilder,',NF,'Fuchsbilder geladen in',round(time.time()-t),'s',flush=True)
def pad(T):
    a=np.zeros((len(T),16),np.int64)
    for i,q in enumerate(T):q=q[:16];a[i,:len(q)]=q
    return torch.from_numpy(a).to(dev)
T=pickle.load(open(D_+'tok.pkl','rb'))[:N];n=np.bincount(np.concatenate([np.array(q,int) for q in T]),minlength=len(V))+1.
W=torch.tensor([max([.35]+[min(5.,(1200/n[i])**.5) if i in ANI else min(2.5,(1500/n[i])**.5) for i in q]) for q in T],device=dev,dtype=torch.double).cumsum(0)
T=pad(T);TF_,WF=pickle.load(open(D_+'fuchs.pkl','rb'));TF_=pad(TF_[:NF]);WF=torch.tensor(WF[:NF],device=dev,dtype=torch.double).cumsum(0)
tier=torch.zeros(len(V),dtype=torch.bool,device=dev);tier[list(ANI)]=True;FM=len(V)-1
s=torch.from_numpy(np.load(D_+'lstat.npy')).float().to(dev);MU,SD=s[0][None,:,None,None],s[1][None,:,None,None]
A=AE().to(dev);A.load_state_dict({k:v.float() for k,v in torch.load(H+'/ae.pt',map_location='cpu').items()});A.eval()
def zieh(c,k): return torch.searchsorted(c,torch.rand(k,device=dev,dtype=torch.double)*c[-1]).clamp(max=len(c)-1)
def crop(X,i,lo=.8):
    B=len(i);x=X[i.to(X.device)].to(dev).float()/127.5-1;s=lo+(1-lo)*torch.rand(B,device=dev);fl=1-2*(torch.rand(B,device=dev)<.5).float();q=(1-s)
    th=torch.zeros(B,2,3,device=dev);th[:,0,0]=s*fl;th[:,1,1]=s;th[:,0,2]=q*(2*torch.rand(B,device=dev)-1);th[:,1,2]=q*(2*torch.rand(B,device=dev)-1)
    return F.grid_sample(x,F.affine_grid(th,(B,3,128,128),align_corners=False),mode='bilinear',padding_mode='border',align_corners=False)
@torch.no_grad()
def kod(X,ix,lo=.8):
    o=[]
    for j in range(0,len(ix),256):
        with amp():z=A.enc(crop(X,ix[j:j+256],lo))
        o.append(((z.float()-MU)/SD).half())
    return torch.cat(o)
Z=torch.empty((2,N,8,16,16),dtype=torch.float16,device=dev);t=time.time()
for v in range(2):Z[v]=kod(X,torch.arange(N))
print('kodiert in',round(time.time()-t),'s',flush=True)
NZF=max(NF*2,64) if TEST else 24000;ZF=torch.empty((NZF,8,16,16),dtype=torch.float16,device=dev);IF=zieh(WF,NZF);ZF[:]=kod(XF,IF,.82)
class Netz:
    def __init__(s,name,start,mlr,alr):
        s.name=name;s.p=f'{AUS}/{name}.pt';q=torch.load(s.p if os.path.exists(s.p) else H+'/'+start,map_location='cpu',weights_only=False);s.cfg=q['cfg'];s.m=Diff(**s.cfg).to(dev);s.m.load_state_dict({k:v.float() for k,v in q['m'].items()});s.ema={k:v.float().to(dev) for k,v in q['ema'].items()};s.it=q.get('git',0);s.el=q.get('gel',0.)
        mu,ad=[],[]
        for k,p in s.m.named_parameters():(mu if p.ndim==2 and k.startswith(('b.','sk.','dn','up.','pt')) and not k.endswith('ad') else ad).append(p)
        s.ad=ad;s.o1=Muon(mu,mlr);s.o2=torch.optim.AdamW(ad,alr,betas=(.9,.98),weight_decay=0.);s.mlr,s.alr=mlr,alr;s.sc=torch.amp.GradScaler(dev,enabled=dt==torch.float16,init_scale=1024.);s.warm=0;s.L=0;s.c=0
        s.f=s.m;s.voll=False
    def schritt(s,z,w,fr):
        s.warm+=1;lr=min(1,s.warm/200)*(1 if fr<.55 else .03+.97*.5*(1+math.cos(math.pi*(fr-.55)/.45)))
        for g in s.o1.param_groups:g['lr']=s.mlr*lr
        for g in s.o2.param_groups:g['lr']=s.alr*lr
        B=len(z);z=z.float();n=torch.randn_like(z);t=torch.sigmoid(torch.randn(B,device=dev)+.3);q=t[:,None,None,None]
        with torch.autocast(dev,dt,enabled=not s.voll):v=s.f((1-q)*z+q*n,t,w)
        l=F.mse_loss(v.float(),n-z);s.o1.zero_grad();s.o2.zero_grad();s.sc.scale(l).backward();s.sc.unscale_(s.o2);s.sc.unscale_(s.o1)
        torch.nn.utils.clip_grad_norm_(s.ad,1.);s.sc.step(s.o1);s.sc.step(s.o2);s.sc.update();s.it+=1;d=min(.9997,(200+s.it)/(210+s.it))
        with torch.no_grad():
            a=[];b=[]
            for k,p in s.m.state_dict().items():a.append(s.ema[k]);b.append(p.float())
            torch._foreach_lerp_(a,b,1-d)
        s.L+=torch.nan_to_num(l.detach());s.c+=1
        if s.c%50==0 and not math.isfinite(l.item()) and not s.voll: s.voll=True;s.sc=torch.amp.GradScaler(dev,enabled=False);print(s.name,'rechnet ab jetzt mit voller Genauigkeit (langsamer, aber stabil)',flush=True)
    def sichern(s):
        torch.save(dict(m={k:v.half().cpu() for k,v in s.m.state_dict().items()},ema={k:v.half().cpu() for k,v in s.ema.items()},cfg=s.cfg,git=s.it,gel=s.el),s.p+'.t');os.replace(s.p+'.t',s.p)
def woerter(t,fest):                         # Woerter zufaellig weglassen und mischen, damit kurze Texte genauso gut klappen
    B=len(t);r=torch.rand(B,1,device=dev);da=t>0
    k=torch.rand(B,1,device=dev)**.7;keep=torch.rand(t.shape,device=dev)<k.clamp(min=.15)
    if fest: keep=torch.rand(t.shape,device=dev)<.85;keep[:,0]=True;leer=(r<.12);keep=torch.where(leer,torch.arange(16,device=dev)[None]==0,keep)
    else: keep=keep|(tier[t]&(torch.rand(t.shape,device=dev)<.8));keep=torch.where(r<.7,keep,torch.ones_like(keep))&~(r<.1)
    keep&=da;pos=torch.arange(16,device=dev)[None].float().expand(B,16);mi=torch.rand(B,1,device=dev)<.25
    if not fest:pos=torch.where(mi,torch.rand(B,16,device=dev)*16,pos)
    o=torch.where(keep,pos,torch.full_like(pos,99.)).argsort(1);return torch.gather(t*keep,1,o)
haupt=Netz('haupt','haupt_start.pt',.012,6e-4);fuchs=Netz('fuchs','fuchs_start.pt',.012,5e-4)
Dk=PatchD().to(dev);dp=list(A.dec.parameters());oA=torch.optim.AdamW(dp,1.5e-4,betas=(.5,.99));oD=torch.optim.AdamW(Dk.parameters(),2.5e-4,betas=(.5,.99));decp=AUS+'/decoder.pt';dit=0;dstart=0
if os.path.exists(decp):
    q=torch.load(decp,map_location='cpu');A.load_state_dict({k:v.float() for k,v in q['m'].items()});Dk.load_state_dict(q['D']);dstart=q['it']
demA={k:v.clone() for k,v in A.state_dict().items()};scA=torch.amp.GradScaler(dev,enabled=dt==torch.float16,init_scale=256.);scD=torch.amp.GradScaler(dev,enabled=dt==torch.float16,init_scale=256.)
def grad(a): return a[...,1:]-a[...,:-1],a[...,1:,:]-a[...,:-1,:]
def rec(a,b):
    l=(a-b).abs().mean()
    for k in range(3):
        for p,q in zip(grad(a),grad(b)):l=l+.5*(p-q).abs().mean()
        a,b=F.avg_pool2d(a,2),F.avg_pool2d(b,2);l=l+.5*(a-b).abs().mean()
    return l
def decoder(bs,fr):
    global dit;i=zieh(W,bs);j=torch.randint(0,NF,(bs//5,),device=dev);x=torch.cat([crop(X,i[bs//5:]),crop(XF,j)]);lr=min(1,(dit+1)/300)*(1 if fr<.6 else .05+.95*(1-(fr-.6)/.4))
    oA.param_groups[0]['lr']=1.5e-4*lr;oD.param_groups[0]['lr']=2.5e-4*lr
    with torch.no_grad(),amp():z=A.enc(x).float()
    z=z+.15*torch.rand(bs,1,1,1,device=dev)*torch.randn_like(z)
    with amp():y=A.dec(z)
    y=y.float()
    with amp():r,_=Dk(x);f,_=Dk(y.detach())
    lD=F.softplus(-r.float()).mean()+F.softplus(f.float()).mean();oD.zero_grad();scD.scale(lD).backward();scD.step(oD);scD.update()
    with amp():f,ff=Dk(y)
    with torch.no_grad(),amp():_,fr_=Dk(x)
    fm=sum((a.float()-b.float()).abs().mean() for a,b in zip(ff,fr_));k=min(1,(dstart+dit)/800);l=rec(y,x)+k*(.08*F.softplus(-f.float()).mean()+.6*fm)
    oA.zero_grad();scA.scale(l).backward();scA.unscale_(oA);torch.nn.utils.clip_grad_norm_(dp,1.);scA.step(oA);scA.update();dit+=1
    with torch.no_grad():
        for a,b in A.state_dict().items():demA[a].lerp_(b,.002 if dstart+dit>500 else .02) if b.is_floating_point() else None
def enc(p,fl=0):
    t=[M.get(w) or NM.get(norm(w)) or 0 for w in p.lower().split()];t=([FM] if fl else [])+[x for x in t if x];return (t+[0]*16)[:16]
@torch.no_grad()
def male(net,W_,U_,seed=0,n=24,g=3.):
    m=Diff(**net.cfg).to(dev);m.load_state_dict(net.ema);m.eval();w=torch.tensor(W_,device=dev);u=torch.tensor(U_,device=dev);x=torch.randn(len(w),8,16,16,generator=torch.Generator().manual_seed(seed)).to(dev);ts=np.linspace(1,0,n+1)
    for a,b in zip(ts[:-1],ts[1:]):
        with torch.autocast(dev,dt,enabled=not net.voll):v=m(torch.cat([x,x]),torch.full((2*len(w),),float(a),device=dev),torch.cat([w,u]))
        c,q=v.float().chunk(2);x=x+(b-a)*(q+(g if a>.05 else 1.)*(c-q))
    B=AE().to(dev);B.load_state_dict(demA)
    with amp():y=B.dec(x*SD+MU)
    return ((y.float().clamp(-1,1)+1)*127.5).byte().permute(0,2,3,1).cpu().numpy()
PR=['mountain lake snow reflection blue sky','desert dune orange sand clear sky','sunset ocean orange cloud','green forest mist','waterfall rock green moss','tropical beach palm turquoise water','white horse green field','eagle flight blue sky','night star mountain','purple flower field sunset','elephant savanna','owl forest']
def proben(nr):
    a=male(haupt,[enc(p) for p in PR],[enc('')]*12,1);b=male(haupt,[enc(p,1) for p in PR],[enc('',1)]*12,1)
    FU=[[I['fuchszahl'],I[x],I[y]]+[I[q] for q in z.split()] for x,y,z in [('portrait','fuchszwei',''),('portrait','fuchszwei','snow white'),('portrait','fuchsdrei','green grass'),('portrait','fuchsdrei',''),('portrait','fuchszwei','dark night'),('portrait','fuchszwei','autumn brown'),('standing','fuchsdrei','green grass'),('standing','fuchsdrei','snow white'),('standing','fuchszwei','green grass'),('standing','fuchsdrei','autumn brown'),('standing','fuchszwei','snow white'),('standing','fuchsdrei','')]]
    f=np.concatenate([male(fuchs,[q+[0]*(16-len(q)) for q in FU],[[I['fuchszahl']]+[0]*15]*12,s,g=2.5) for s in (1,2)]);G=np.vstack([np.hstack(list(q[i:i+12])) for q in(a,b,f) for i in range(0,len(q),12)])
    p=f'{AUS}/proben_{nr:03d}.jpg';cv2.imwrite(p,G[...,::-1],[1,92])
    try:
        from IPython.display import display,Image,clear_output;clear_output(wait=True);display(Image(p))
    except Exception:pass
    print(p,flush=True)
def export():
    import zipfile;h=lambda d:{k:v.half().cpu() for k,v in d.items()};torch.save(dict(diff=dict(ema=h(haupt.ema),cfg=haupt.cfg,it=haupt.it,el=haupt.el),fuchs=dict(ema=h(fuchs.ema),cfg=fuchs.cfg,it=fuchs.it,el=fuchs.el),ae=h(demA)),AUS+'/ergebnis.pt')
SL=(60*7,60*4,60*2.5) if not TEST else (8,8,8);runde=len([q for q in os.listdir(AUS) if q.startswith('proben_')]);ges=lambda:(haupt.el+fuchs.el)/60
while (fr:=ges()/(STD*.8))<1:
    zeile=[]
    for net,sek in((haupt,SL[0]),(fuchs,SL[1])):
        t=time.time();net.L=0;net.c=0
        while time.time()-t<sek:
            if net is haupt:
                i=zieh(W,BS);fl=torch.rand(BS,device=dev)<.33;v=torch.randint(0,2,(BS,),device=dev);z=torch.where(fl[:,None,None,None],FL_[i].half()/30,Z[v,i]);w=woerter(T[i],0);w=torch.where(fl[:,None],torch.cat([torch.full((BS,1),FM,device=dev),w[:,:15]],1),w)
            else:
                i=torch.randint(0,NZF,(BS,),device=dev);z=ZF[i];w=woerter(TF_[IF[i]],1);q=int(BS*.06);j=zieh(W,q);z=torch.cat([z[q:],Z[0,j]]);w=torch.cat([w[q:],woerter(T[j],0)])
            net.schritt(z,w,fr)
            if dev=='cuda' and net.c%50==0:torch.cuda.synchronize()
        d=time.time()-t;net.el+=d/60;net.sichern();zeile.append(f'{net.name}: Schritt {net.it}, Fehler {float(net.L)/net.c:.4f}, {net.c*BS/d:.0f} Bilder/s')
    t=time.time();k=0;bd=64 if dev=='cuda' else 5
    while time.time()-t<SL[2]:decoder(bd,fr);k+=1
    torch.save(dict(m=demA,D=Dk.state_dict(),it=dstart+dit),decp);proben(runde);runde+=1;export()
    print('\n'.join(zeile),f'\nDecoder: Schritt {dstart+dit}, {k*bd/SL[2]:.0f} Bilder/s\nFortschritt {min(1,ges()/(STD*.8))*100:.1f} %',flush=True)
    r=kod(X,torch.arange(N)) if N<5000 or dev=='cuda' else None
    if r is not None:Z[runde%2]=r
    IF=zieh(WF,NZF);ZF[:]=kod(XF,IF,.82)
    if TEST:break
print('FERTIG. Datei:',AUS+'/ergebnis.pt')
