"""Nur Diffusion, fertige Kurzformen von der Festplatte, ganze Bilder. python diff_gpu.py NAME STUNDEN   NAME = haupt (daten/z.npy, me.npy, worte.pkl) oder fuchs (daten/fz.npy, fme.npy, ft.npy). Ein Durchgang mit eigener Endphase"""
import os,sys,time,math,pickle;os.environ['FL']='1';os.environ['PYTORCH_CUDA_ALLOC_CONF']='expandable_segments:True'
import numpy as np,cv2,torch,torch.nn.functional as F;torch.set_num_threads(2)
H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H)
import nets
if os.environ.get('SCHNELL'):import schnell;schnell.an(nets)
from nets import *;from voc import V,I,M,NM,ANI,OBJ,GR,NEU0,cap2
import json as _j;NW=_j.load(open(os.path.join(H,'worte_neu.json')));V=list(V)+NW;I=dict(I,**{w:425+n for n,w in enumerate(NW)});OBJ=set(OBJ)|{425+n for n in range(len(NW))}
TEST=int(os.environ.get('TEST','0'));dev='cuda' if torch.cuda.is_available() else 'cpu';BS=int(os.environ.get('BS','512' if dev=='cuda' else '16'));NAME=sys.argv[1];STD=float(sys.argv[2]);LEHR=1
D_=H+'/daten/';AUS=os.environ.get('AUS',H+'/stand');os.makedirs(AUS,exist_ok=True);dt=torch.float16;cl=torch.channels_last;torch.backends.cudnn.benchmark=True
amp=lambda an=True:torch.autocast(dev,dt if dev=='cuda' else torch.bfloat16,enabled=an);L_=lambda p:torch.load(p,map_location='cpu',weights_only=False);fl_=lambda q:{k:v.float() for k,v in q.items()};ur=lambda *k:torch.rand(*k,device=dev);t0=time.time()
if dev=='cpu':dt=torch.bfloat16
def pad(T):
    a=np.zeros((len(T),16),np.int64)
    for i,q in enumerate(T):q=q[:16];a[i,:len(q)]=q
    return torch.from_numpy(a).to(dev)
def gewichte():
    """seltene Motive oefter, dazu feste Anteile je Bereich (Landschaft, Tier, Gegenstand, Stadt+Raum)"""
    global W,T,BE
    n=np.bincount(np.concatenate([np.array(q,int) for q in T_ if len(q)]),minlength=len(V))+1.;NT=set(ANI)|{I['flock']};SR=GR['stadt']|GR['raum']
    def bereich(q,s):
        s=int(s);h=set(q)
        if h&set(ANI) and not (h&OBJ and s==2):return 1
        if s==5 or (len(q) and q[0] in OBJ) or (s==3 and h&OBJ):return 2
        if h&SR or h&OBJ:return 3
        return 0
    BE=np.array([bereich(q,s) for q,s in zip(T_,QL)]);w=np.array([max([.3]+[min(4.,(1200/n[i])**.5) for i in q if i in ANI or i in OBJ or i>=NEU0]+[min(2.,(1500/n[i])**.5) for i in q if i<NEU0 and i not in ANI])*(len(q)>0) for q in T_])
    w[(QL==0)&(BE==1)]*=.6      # Tierfotos mit unsicherer Beschreibung seltener als die geprueften
    for b,a in enumerate((.24,.28,.28,.2)):
        if w[BE==b].sum()>0:w[BE==b]*=a/w[BE==b].sum()
    print(N,'Bilder; Landschaft, Tiere, Gegenstaende, Stadt:',np.bincount(BE,minlength=4),flush=True)
    global w_;w_=w;T=pad(T_)
tier=torch.zeros(len(V),dtype=torch.bool,device=dev);tier[list(ANI|OBJ)]=True
if NAME=='flaechen':
    Z=torch.from_numpy(np.load(D_+'fl_z.npy')).to(dev);ME=torch.from_numpy(np.load(D_+'fl_me.npy')).to(dev);T=torch.from_numpy(np.load(D_+'fl_t.npy').astype(np.int64)).to(dev);h_=np.load(D_+'fl_h.npy');n_=len(ME);c_=np.bincount(h_,minlength=len(V));g_=(c_[h_].astype(float))**-.6
    for u in 'dog cat car lion tiger horse castle mountain lake ocean beach forest sunset city cup pizza flower tree house airplane boat bird parrot owl eagle rabbit bear wolf elephant phone laptop watch train bus motorcycle bicycle waterfall desert road rose tulip sunflower sailboat snowman excavator'.split():
        if u in I:g_[h_==I[u]]*=1.6
    ME=torch.cat([ME,ME.view(-1,8,8,64).flip(2).reshape(-1,64,64)]);T=torch.cat([T,T]);W=torch.tensor(np.cumsum(np.concatenate([g_,g_])),device=dev,dtype=torch.double);N=len(Z);print(n_,'Flaechenbilder, doppelt durch Spiegelung,',(c_>0).sum(),'Motive',flush=True)
elif NAME=='haupt':
    T_,QL=pickle.load(open(D_+'alle.pkl','rb'));N=TEST or len(T_);T_=pickle.load(open(D_+'worte.pkl','rb'))[:N];QL=np.asarray(QL)[:N];gewichte();SU=None
    if os.environ.get('KLAR'):kx=np.load(D_+'klar.npz')['ix'];SU=np.unique(np.concatenate([kx,np.random.default_rng(5).choice(N,int(os.environ.get('MISCH','40000')),replace=False,p=w_/w_.sum())]));kpos=np.searchsorted(SU,kx);w_=np.ones(len(SU));T=T[torch.from_numpy(SU)];N=len(SU)
    lade=lambda f:torch.from_numpy(np.load(D_+f,mmap_mode='r')[0][SU] if SU is not None else np.load(D_+f,mmap_mode='r')[0,:N].copy()).to(dev);Z=lade('z.npy');ME=lade('me.npy');W=torch.tensor(np.cumsum(w_),device=dev,dtype=torch.double)
    if os.environ.get('KLAR'):      # vor allem klar erkennbare Motivfotos (klar_satz.py), auch gespiegelt; Rest als Beimischung
        q=np.load(D_+'klar.npz');kx=kpos;kh=q['h'];kz=torch.from_numpy(np.load(D_+'klar_z.npy')).to(dev);c_=np.bincount(kh,minlength=len(V));g_=c_[kh]**-.55
        for u in 'dog cat car lion tiger horse castle mountain lake ocean beach forest sunset city cup coffee pizza cake flower tree house airplane boat bird parrot owl eagle rabbit bear wolf elephant phone laptop watch shoe bottle toy teddy train bus motorcycle bicycle waterfall desert street butterfly fish penguin squirrel'.split():
            if u in I:g_[kh==I[u]]*=1.8
        a_=float(os.environ['KLAR']);g_=g_/g_.sum()*a_/2;w_=w_/w_.sum()*(1-a_);w_[kx]+=g_;w_=np.concatenate([w_,g_]);m2=ME[torch.from_numpy(kx)].view(-1,8,8,64).flip(2).reshape(-1,64,64);Z=torch.cat([Z,kz]);ME=torch.cat([ME,m2]);T=torch.cat([T,T[torch.from_numpy(kx)]]);N=len(Z);W=torch.tensor(np.cumsum(w_),device=dev,dtype=torch.double);print('klar',len(kx),'Fotos, doppelt durch Spiegelung, Anteil',a_,flush=True)
else:
    Z=torch.from_numpy(np.load(D_+'fz.npy')).to(dev);ME=torch.from_numpy(np.load(D_+'fme.npy')).to(dev);T=torch.from_numpy(np.load(D_+'ft.npy')).long().to(dev);W=torch.tensor(np.cumsum(np.load(D_+'fw.npy')),device=dev,dtype=torch.double);N=len(Z)
    T_,QL=pickle.load(open(D_+'alle.pkl','rb'));T_=pickle.load(open(D_+'worte.pkl','rb'));NAT={I[w] for w in('grass','meadow','field','forest','tree','snow','rock','mountain','flower','lake','river','beach','desert','autumn','hill')};TI=set(ANI);IX=np.array([i for i,q in enumerate(T_) if set(q)&NAT and not set(q)&set(OBJ) or set(q)&TI])[:TEST or None];IX=np.sort(np.random.default_rng(3).permutation(IX)[:int(os.environ.get('NATN','999999'))]);Z2=torch.from_numpy(np.load(D_+'z.npy',mmap_mode='r')[0][IX]).to(dev);ME2=torch.from_numpy(np.load(D_+'me.npy',mmap_mode='r')[0][IX]).to(dev);print('dazu',len(IX),'Natur- und Tierbilder ohne Woerter',flush=True)
print(NAME,N,'Bilder, bereit nach',round(time.time()-t0),'s',flush=True)
zieh=lambda k:torch.searchsorted(W,ur(k).double()*W[-1]).clamp(max=N-1)
LR0=float(os.environ.get('LR0','1'));t_start=[time.time()]
class Netz:
    def __init__(s,name,K,start,mlr,alr):
        s.name=name;s.start=start;s.p=f'{AUS}/{name}.pt';da=os.path.exists(s.p);q=L_(s.p if da else H+'/'+start);s.cfg=q.get('cfg') or dict(V=200,C=8,c=192,d=384,L=8,h=6,T=16);s.K=K;s.cfg=dict(s.cfg,V=len(V));s.m=K(**s.cfg).to(dev).to(memory_format=cl);s.laden(q);s.it=q.get('git',0) if da else 0;s.el=q.get('gel',0.) if da else 0.;mu,ad=[],[]
        for k,p in s.m.named_parameters():
            p._f=s.F_.get(k.rsplit('.',1)[0],1.);(mu if p.ndim==2 and k.startswith(('b.','sk.','dn','up.','pt')) and not k.endswith('ad') else ad).append(p)
        s.ad=ad;s.o1=Muon(mu,mlr);s.o2=torch.optim.AdamW([dict(params=[p for p in ad if p._f==f],f=f) for f in sorted({p._f for p in ad})],alr,betas=(.9,.98),weight_decay=0.);s.mlr,s.alr=mlr,alr;s.rp=None
        if LEHR and K is Diff:
            s.rp=torch.nn.Sequential(torch.nn.Linear(s.cfg['d'],768),torch.nn.SiLU(),torch.nn.Linear(768,64)).to(dev);s.m.aux=1;s.rs=q.get('rp');s.rp.load_state_dict(fl_(s.rs)) if s.rs and s.rs['2.weight'].shape[0]==64 else None;s.o3=torch.optim.AdamW(s.rp.parameters(),1e-3,betas=(.9,.98));s.sim=0.
        s.voll=bool(os.environ.get('SCHNELL'));s.sc=torch.amp.GradScaler(dev,enabled=dt==torch.float16,init_scale=8192.);s.w=0;s.L=0;s.c=0;s.f=torch.compile(s.m) if (dev=='cuda' or os.environ.get('KOMP')) and not TEST else s.m
    def schritt(s,z,w,fr,zz=None,t=None,me=None):
        s.w+=1;lr=LR0*min(1,s.w/200)*(1 if fr<.5 else .04+.96*.5*(1+math.cos(math.pi*(min(1,fr)-.5)/.5)))
        for g in s.o1.param_groups:g['lr']=s.mlr*lr
        for g in s.o2.param_groups:g['lr']=s.alr*lr*g['f']
        z=z.float();n=torch.randn_like(z);t=torch.sigmoid(torch.randn(len(z),device=dev)+.3) if t is None else t;q=t[:,None,None,None]
        with amp(not s.voll):v=s.f((1-q)*z+q*n,t,w,*(() if zz is None else (zz,)))
        if s.rp is not None:v,h=v
        l=F.mse_loss(v.float(),n-z);G_=l;s.o1.zero_grad();s.o2.zero_grad()
        if s.rp is not None:
            c_=F.cosine_similarity(s.rp(h.float()),me.float(),dim=-1).mean();G_=l+.5*(1-c_)*(1 if fr<.7 else .4);s.o3.zero_grad();s.sim=s.sim*.98+.02*c_.detach() if s.w>1 else c_.detach()
        s.sc.scale(G_).backward()
        if s.rp is not None:s.sc.unscale_(s.o3);torch.nn.utils.clip_grad_norm_(s.rp.parameters(),1.)
        s.sc.unscale_(s.o2);s.sc.unscale_(s.o1);torch.nn.utils.clip_grad_norm_(s.ad,1.);s.sc.step(s.o1);s.sc.step(s.o2);s.sc.step(s.o3) if s.rp is not None else None;s.sc.update();s.it+=1;d=min(float(os.environ.get('EMAX','.9997')),(100+s.it)/(110+s.it))
        with torch.no_grad():
            a=[];b=[]
            for k,p in s.m.state_dict().items():a.append(s.ema[k]);b.append(p.float())
            torch._foreach_lerp_(a,b,1-d)
        s.L+=torch.nan_to_num(l.detach());s.c+=1
        if s.c%50==0:
            x=l.item();s.gut=getattr(s,'gut',None) or x
            if not math.isfinite(x) or x>1.45*s.gut:
                ok=all(torch.isfinite(p).all() for p in s.m.parameters())
                if ok and not s.voll and not math.isfinite(x):s.voll=True;s.sc=torch.amp.GradScaler(dev,enabled=False);print(s.name,'ab jetzt volle Genauigkeit',flush=True)
                else:s.zurueck()
            else:s.gut=.9*s.gut+.1*x
    def laden(s,q):
        L=s.cfg['L'];a,e=fl_(q['m']),fl_(q['ema']);x,s.F_=umskalieren(a,L)
        if not q.get('um'):a=x;e=umskalieren(e,L)[0]
        v_=a['emb.weight'].shape[0]
        if v_<len(V):                # neue Woerter: Start nahe am Mittel der vorhandenen
            g_=torch.Generator().manual_seed(7);m_=a['emb.weight'][1:v_];z_=m_.mean(0)+m_.std(0)*.6*torch.randn(len(V)-v_,m_.shape[1],generator=g_)
            for d_ in(a,e):d_['emb.weight']=torch.cat([d_['emb.weight'],z_])
            s.cfg=dict(s.cfg,V=len(V))
        s.m.load_state_dict(a);s.ema={k:v.to(dev) for k,v in e.items()}
    def zurueck(s):
        q=L_(s.p if os.path.exists(s.p) else H+'/'+s.start);s.laden(q);s.o1.state.clear();s.o2.state.clear();s.mlr*=.75;s.alr*=.75;s.w=0;s.gut=None;print(s.name,'zurueck auf letzten Stand, Lernrate jetzt',s.mlr,flush=True)
    def sichern(s):
        if not all(torch.isfinite(v).all() for d in(s.m.state_dict(),s.ema) for v in d.values()):return s.zurueck()
        h=lambda q:{k:v.half().cpu() for k,v in q.items()};torch.save(dict(m=h(s.m.state_dict()),ema=h(s.ema),cfg=s.cfg,git=s.it,gel=s.el,um=1,**({'rp':h(s.rp.state_dict())} if s.rp is not None else {})),s.p+'.t');os.replace(s.p+'.t',s.p)
def woerter(t,fest):
    B=len(t);r=ur(B,1);da=t>0;ar=torch.arange(16,device=dev)[None]
    if fest:keep=ur(B,16)<.88;keep[:,0]=True;keep=torch.where(r<.1,ar==0,keep)
    else:keep=ur(B,16)<(ur(B,1)**.7).clamp(min=.15);keep=keep|(tier[t]&(ur(B,16)<.8));keep=torch.where(r<.7,keep,torch.ones_like(keep))&~(r<.1)
    keep&=da;pos=ar.float().expand(B,16)
    if not fest:pos=torch.where(ur(B,1)<.25,ur(B,16)*16,pos)
    return torch.gather(t*keep,1,torch.where(keep,pos,torch.full_like(pos,99.)).argsort(1))
@torch.no_grad()
def male(net,W_,U_,seed,g=4.,n=20,gw=.9,aus=3):
    m=net.K(**net.cfg).to(dev);m.load_state_dict(net.ema);m.eval();w,u=torch.tensor(W_,device=dev),torch.tensor(U_,device=dev);x=torch.randn(len(w),8,16,16,generator=torch.Generator().manual_seed(seed)).to(dev);ts=np.linspace(1,0,n+1);ts=1.4*ts/(1+.4*ts);alt=None;dv=1
    for k,(a,b) in enumerate(zip(ts[:-1],ts[1:])):
        with amp(not net.voll):
            m.aus=-1;v=m(torch.cat([x,x]),torch.full((2*len(w),),float(a),device=dev),torch.cat([w,u])).float();c,q=v.chunk(2);y=q+(g if .06<a<.985 else 1.)*(c-q)
            if .05<a<.95:m.aus=aus;y=y+gw*(c-m(x,torch.full((len(w),),float(a),device=dev),w).float())
        d=float(b-a);x=x+d*(y+(0 if alt is None or k==n-1 else .5*d/dv*(y-alt)));alt=y;dv=d
    return x

s_=torch.from_numpy(np.load(D_+'lstat.npy')).float().to(dev);MU,SD=s_[0][None,:,None,None],s_[1][None,:,None,None];A=AE().to(dev);gp=AUS+'/scharf.pt';A.load_state_dict(fl_(L_(gp)['a']) if os.path.exists(gp) else fl_(L_(H+'/ae.pt')));A.eval()
@torch.no_grad()
def dek(x):
    with amp():return torch.cat([A.dec(x[i:i+8]*SD+MU).float().clamp(-1,1) for i in range(0,len(x),8)])
wt=lambda p:([I[w] for w in p.split()]+[0]*16)[:16]
import json;
PW=[wt(p) for p in ('car red road','dog meadow grass','castle meadow sky','mountain lake sky','tiger','parrot','cup coffee table','city night','sailboat boat ocean','rose red flower','excavator truck','snowman snow','elephant','owl','laptop table','lighthouse ocean sky')];PU=[[0]*16 for _ in PW]
def probe(net,nr):
    b=((dek(male(net,PW,PU,5,g=4. if NAME=='fuchs' else 6.,n=22,gw=1.5,aus=4 if NAME=='fuchs' else 3))+1)*127.5).byte().permute(0,2,3,1).cpu().numpy();cv2.imwrite(f'{AUS}/{NAME}_n{nr:03d}.jpg',np.vstack([np.hstack(list(b[i:i+8])) for i in range(0,len(b),8)])[...,::-1],[1,92])
F_=False;net=Netz(NAME,Diff,'haupt_start.pt',float(os.environ.get('MLR','.01' if F_ else '.012')),float(os.environ.get('ALR','3e-4' if F_ else '6e-4')))
if not TEST:probe(net,999)
t1=time.time();letzt=t1;nr=0;k=0;kk=0
while True:
    fr=(time.time()-t1)/3600/STD
    if fr>=1:break
    i=zieh(BS);w=woerter(T[i],F_);t=torch.sigmoid(torch.randn(BS,device=dev)+.3);z=Z[i].float()/28.;m=ME[i]
    if F_:           # ein Fuenftel allgemeine Naturbilder ohne Woerter: haelt Umgebung und Licht vielfaeltig, bremst Auswendiglernen
        e=BS//int(os.environ.get('NAT','5'));j=torch.randint(0,len(Z2),(e,),device=dev);z=torch.cat([z[e:],Z2[j].float()/28.]);m=torch.cat([m[e:],ME2[j]]);w=torch.cat([w[e:],torch.zeros_like(w[:e])])
    net.schritt(z,w,fr,None,t,m);k+=1;kk+=1
    if k==20:torch.cuda.synchronize() if dev=='cuda' else None;print('warm',round(time.time()-t1),'s',flush=True)
    if time.time()-letzt>(60 if TEST else 400 if dev=='cuda' else 900):
        net.el+=time.time()-letzt;print(time.strftime('%H:%M:%S'),f'{NAME} {fr*100:.0f}% Schritt {net.it} Fehler {float(net.L)/max(1,net.c):.4f} Lehrer {float(net.sim):.3f} {kk*BS/(time.time()-letzt):.0f} Bilder/s',flush=True);net.L=0;net.c=0;net.sichern();probe(net,nr);nr+=1;kk=0;letzt=time.time()
net.sichern();probe(net,nr);print('FERTIG',NAME,net.it,flush=True)
