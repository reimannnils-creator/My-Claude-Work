"""Bildwerk auf der GPU: Hauptmodell+Flaechen, Fuchs mit Merkmalen, Detail-Modell, Freisteller, Decoder, Schaerfen - reihum. python training4.py STUNDEN (ein Durchgang mit eigener Endphase)"""
import os,sys,time,math,pickle;os.environ['FL']='1';os.environ['PYTORCH_CUDA_ALLOC_CONF']='expandable_segments:True'
import numpy as np,cv2,torch,torch.nn.functional as F
H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H)
from nets import *;from voc import V,I,M,NM,ANI,OBJ,GR,NEU0,cap2;from words import norm
TEST=int(os.environ.get('TEST','0'));dev='cuda' if torch.cuda.is_available() else 'cpu';BS=int(os.environ.get('BS','512' if dev=='cuda' else '8'))
def bilder(n,ix=None,s=160,wo=None):
    o=np.load(D_+n+'.npy');b=np.memmap(D_+n,np.uint8,'r');ix=np.arange(len(o)-1) if ix is None else ix;X=torch.empty((len(ix),3,s,s),dtype=torch.uint8,device=wo or dev)
    from concurrent.futures import ThreadPoolExecutor as E
    with E(2) as e:
        for j in range(0,len(ix),1024 if s<300 else 256):
            q=list(e.map(lambda i:cv2.imdecode(b[o[i]:o[i+1]],1)[...,::-1].transpose(2,0,1),ix[j:j+(1024 if s<300 else 256)]));X[j:j+len(q)]=torch.from_numpy(np.stack(q))
    return X
D_=H+'/daten/';AUS=os.environ.get('AUS',H+'/stand');os.makedirs(AUS,exist_ok=True)
if __name__=='__main__':
    STD=float(sys.argv[1]);cv2.setNumThreads(1);import multiprocessing as mp;from multiprocessing import shared_memory as sm;import foxgpu;from foxgpu import FELL,LINKS,RECHTS,FLOCKEN
    dt=torch.float16 if dev=='cuda' and not torch.cuda.is_bf16_supported(including_emulation=False) else torch.bfloat16
    if dev=='cuda':torch.backends.cudnn.benchmark=True;print(torch.cuda.get_device_name(),dt,flush=True)
    amp=lambda an=True:torch.autocast(dev,dt,enabled=an);L_=lambda p:torch.load(p,map_location='cpu',weights_only=False);fl_=lambda q:{k:v.float() for k,v in q.items()}
    NQ=400 if TEST else 20000;ho=sm.SharedMemory(create=True,size=NQ*(128*128*3+128));QB=np.ndarray((NQ,128,128,3),np.uint8,ho.buf);QW=np.ndarray((NQ,16),np.int64,ho.buf,NQ*128*128*3);zahl=mp.Value('l',0);wk=mp.Process(target=foxgpu.werker,args=(ho.name,NQ,int(time.time())%99999,zahl,(0,1)),daemon=True);wk.start()
    t=time.time();T_,QL=pickle.load(open(D_+'alle.pkl','rb'));N=min(len(T_),TEST or len(T_));T_=T_[:N];QL=QL[:N]
    def pad(T):
        a=np.zeros((len(T),16),np.int64)
        for i,q in enumerate(T):q=q[:16];a[i,:len(q)]=q
        return torch.from_numpy(a).to(dev)
    def gewichte():
        """seltene Motive oefter, dazu feste Anteile je Bereich (Landschaft, Tier, Gegenstand, Stadt+Raum)"""
        global W,OT,T,BE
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
        W=torch.tensor(w,device=dev,dtype=torch.double).cumsum(0);OT=torch.tensor([1. if b in(0,3) and len(q) and not set(q)&NT else 0. for b,q in zip(BE,T_)],device=dev,dtype=torch.double).cumsum(0);T=pad(T_)
    def putzen(KL):
        """Beschreibungen pruefen: ein linearer Pruefer lernt an von Menschen bestaetigten Bildern und streicht falsche Tier- und Gegenstandswoerter aus automatisch beschriebenen Fotos"""
        sauber=np.isin(QL,(1,3,4));C=[c for c in sorted(ANI|OBJ) if c!=I['animal'] and sum(1 for q,s in zip(T_,sauber) if s and c in q)>=60];ci={c:k for k,c in enumerate(C)};ix=np.where(sauber)[0]
        if len(C)<5:return 0
        X=KL[torch.from_numpy(ix).to(dev)].float()*19.6;Y=torch.zeros(len(ix),len(C),device=dev)
        for a,i in enumerate(ix):
            for c in T_[i]:
                if c in ci:Y[a,ci[c]]=1
        L=torch.nn.Linear(384,len(C)).to(dev);o=torch.optim.AdamW(L.parameters(),3e-3,weight_decay=.05);pw=((len(ix)-Y.sum(0))/Y.sum(0)).clamp(1,30)
        for k in range(1500 if len(ix)>9999 else 200):
            j=torch.randint(0,len(ix),(4096,),device=dev);l=F.binary_cross_entropy_with_logits(L(X[j]),Y[j],pos_weight=pw);o.zero_grad();l.backward();o.step()
        with torch.no_grad():
            P=torch.cat([L(X[a:a+8192]) for a in range(0,len(X),8192)]);gr=torch.stack([torch.quantile(P[Y[:,k]>0,k][:100000],.06) for k in range(len(C))]);jx=np.where(np.isin(QL,(0,2)))[0];weg=0;von=0
            for a in range(0,len(jx),8192):
                q=(L(KL[torch.from_numpy(jx[a:a+8192]).to(dev)].float()*19.6)>gr).cpu().numpy()
                for i,z in zip(jx[a:a+8192],q):
                    n=[c for c in T_[i] if c not in ci or z[ci[c]]];von+=sum(c in ci for c in T_[i]);weg+=len(T_[i])-len(n);T_[i]=n
                    if I['animal'] in n and not any(c in ANI and c!=I['animal'] for c in n) and len(n)<len(T_[i])+1 and QL[i]==0:T_[i]=[c for c in n]
        print(f'Beschreibungen geputzt: {weg} von {von} Motivwoertern gestrichen, {len(C)} Motive geprueft',flush=True);return weg
    fi=np.load(D_+'flach_i.npy');fi_=fi<N;FL_=torch.from_numpy(np.load(D_+'flach.npy')[fi_]).to(dev);FI=torch.from_numpy(fi[fi_]).to(dev);
    tier=torch.zeros(len(V),dtype=torch.bool,device=dev);tier[list(ANI|OBJ)]=True;FM=I['flaechenmodus'];s=torch.from_numpy(np.load(D_+'lstat.npy')).float().to(dev);MU,SD=s[0][None,:,None,None],s[1][None,:,None,None]
    A=AE().to(dev);A.load_state_dict(fl_(L_(H+'/ae.pt')));A.eval();cl=torch.channels_last
    ur=lambda *k:torch.rand(*k,device=dev);zieh=lambda c,k:torch.searchsorted(c,ur(k).double()*c[-1]).clamp(max=len(c)-1)
    def crop(x,lo=.8,S=128,spiegel=True):
        B=len(x);x=x.to(dev).float()/127.5-1;s=lo+(1-lo)*ur(B);f=1-2*(ur(B)<.5).float() if spiegel else torch.ones(B,device=dev);q=1-s;th=torch.zeros(B,2,3,device=dev);th[:,0,0]=s*f;th[:,1,1]=s;th[:,0,2]=q*(2*ur(B)-1);th[:,1,2]=q*(2*ur(B)-1);return F.grid_sample(x,F.affine_grid(th,(B,3,S,S),align_corners=False),mode='bilinear',padding_mode='border',align_corners=False)
    @torch.no_grad()
    def enc(x):
        with amp():z=A.enc(x.contiguous(memory_format=cl))
        return (z.float()-MU)/SD
    kod=lambda f,n:torch.cat([enc(f(j,min(n,j+512))).half() for j in range(0,n,512)])
    # Lehrer nur fuers Training: DINOv2-S (Apache-2.0) sagt je Bildbereich, was dort ist. Nichts davon landet im fertigen Modell.
    LEHR=int(os.environ.get('LEHR','1'));pp=AUS+'/pca.pt';PCA=tuple(q.to(dev) for q in L_(pp)) if os.path.exists(pp) else None
    if LEHR:
        try:
            if os.environ.get('DINO'):sys.path.insert(0,os.environ['DINO']);from lade import dino
            DN=(dino() if os.environ.get('DINO') else torch.hub.load('facebookresearch/dinov2','dinov2_vits14_reg',trust_repo=True,verbose=False)).to(dev).eval();[p.requires_grad_(False) for p in DN.parameters()]
        except Exception as e:print('Lehrer nicht ladbar:',repr(e)[:200],flush=True);LEHR=0
    @torch.no_grad()
    def merk(x):                    # x: -1..1, 128er -> [B,64,128] int8
        global PCA
        y=F.interpolate(x,size=168,mode='bicubic',align_corners=False);y=((y+1)/2-torch.tensor([.485,.456,.406],device=dev)[None,:,None,None])/torch.tensor([.229,.224,.225],device=dev)[None,:,None,None]
        with torch.autocast(dev,dt,enabled=dev=='cuda'):f_=DN.forward_features(y);h=f_['x_norm_patchtokens'].float()
        h=F.adaptive_avg_pool2d(h.transpose(1,2).reshape(len(x),-1,12,12),8).flatten(2).transpose(1,2)
        if PCA is None:q=h.reshape(-1,h.shape[-1]);m=q.mean(0);u,s_,v=torch.linalg.svd((q-m).T@(q-m)/len(q));PCA=(m,u[:,:64]);torch.save((m.cpu(),u[:,:64].cpu()),pp)
        h=(h-PCA[0])@PCA[1];return (F.normalize(h,dim=-1)*127).round().to(torch.int8),F.normalize(f_['x_norm_clstoken'].float(),dim=-1)
    # Kurzformen + Merkmale: liegen sie schon fertig vor, werden sie nur geladen (spart 15 Minuten GPU-Zeit)
    NVAR=1 if TEST else int(os.environ.get('NVAR','1'));zp,mp_=D_+'z.npy',D_+'me.npy'
    if os.path.exists(zp) and os.path.exists(mp_) and os.path.exists(D_+'worte.pkl') and not TEST and np.load(zp,mmap_mode='r').shape[1]==N:
        Z=torch.from_numpy(np.load(zp)).to(dev);ME=torch.from_numpy(np.load(mp_)).to(dev);NVAR=len(Z)
    else:
        Z=torch.empty((NVAR,N,8,16,16),dtype=torch.int8,device=dev);ME=torch.empty((NVAR,N,64,64),dtype=torch.int8,device=dev) if LEHR else None;KL=torch.zeros(N,384,device=dev,dtype=torch.float16)
        for a in range(0,N,8192):
            X=bilder('alle.bin',np.arange(a,min(N,a+8192)),160,'cpu')
            for v in range(NVAR):
                for j in range(0,len(X),256):
                    x=X[j:j+256];x=F.interpolate(x.to(dev).float()/127.5-1,size=128,mode='area') if v==0 else crop(x,.8,128,False).flip(3);k_=slice(a+j,a+j+len(x));Z[v,k_]=(enc(x)*28).round().clamp(-127,127).to(torch.int8)
                    if LEHR:
                        ME[v,k_],c_=merk(x)
                        if v==0:KL[k_]=c_.half()
            del X
        if not TEST and LEHR:np.save(zp+'.t.npy',Z.cpu().numpy());os.replace(zp+'.t.npy',zp);np.save(mp_+'.t.npy',ME.cpu().numpy());os.replace(mp_+'.t.npy',mp_)
    pt_=D_+'worte.pkl'
    if os.path.exists(pt_) and not TEST:T_=pickle.load(open(pt_,'rb'))
    elif LEHR and 'KL' in globals():putzen(KL);pickle.dump(T_,open(pt_,'wb')) if not TEST else None;del KL
    gewichte();WD=torch.cat([W[:1],W[1:]-W[:-1]]);WF_=WD[FI].cumsum(0)
    print('Start nach',round(time.time()-t),'s, Lehrer',LEHR,flush=True)
    LR0=float(os.environ.get('LR0','1'));t_start=[time.time()]
    class Netz:
        def __init__(s,name,K,start,mlr,alr):
            s.name=name;s.start=start;s.p=f'{AUS}/{name}.pt';da=os.path.exists(s.p);q=L_(s.p if da else H+'/'+start);s.cfg=q.get('cfg') or dict(V=200,C=8,c=192,d=384,L=8,h=6,T=16);s.K=K;s.cfg=dict(s.cfg,V=len(V));s.m=K(**s.cfg).to(dev).to(memory_format=cl);s.laden(q);s.it=q.get('git',0) if da else 0;s.el=q.get('gel',0.) if da else 0.;mu,ad=[],[]
            for k,p in s.m.named_parameters():
                p._f=s.F_.get(k.rsplit('.',1)[0],1.);(mu if p.ndim==2 and k.startswith(('b.','sk.','dn','up.','pt')) and not k.endswith('ad') else ad).append(p)
            s.ad=ad;s.o1=Muon(mu,mlr);s.o2=torch.optim.AdamW([dict(params=[p for p in ad if p._f==f],f=f) for f in sorted({p._f for p in ad})],alr,betas=(.9,.98),weight_decay=0.);s.mlr,s.alr=mlr,alr;s.rp=None
            if LEHR and K is Diff:
                s.rp=torch.nn.Sequential(torch.nn.Linear(s.cfg['d'],768),torch.nn.SiLU(),torch.nn.Linear(768,64)).to(dev);s.m.aux=1;s.rs=q.get('rp');s.rp.load_state_dict(fl_(s.rs)) if s.rs and s.rs['2.weight'].shape[0]==64 else None;s.o3=torch.optim.AdamW(s.rp.parameters(),1e-3,betas=(.9,.98));s.sim=0.
            s.voll=False;s.sc=torch.amp.GradScaler(dev,enabled=dt==torch.float16,init_scale=8192.);s.w=0;s.L=0;s.c=0;s.f=torch.compile(s.m) if dev=='cuda' and not TEST else s.m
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
            s.sc.unscale_(s.o2);s.sc.unscale_(s.o1);torch.nn.utils.clip_grad_norm_(s.ad,1.);s.sc.step(s.o1);s.sc.step(s.o2);s.sc.step(s.o3) if s.rp is not None else None;s.sc.update();s.it+=1;d=min(.9997,(100+s.it)/(110+s.it))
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
    haupt=Netz('haupt',Diff,'haupt_start.pt',.012,6e-4);fuchs=Netz('fuchs',Diff,'fuchs_start.pt',.01,3e-4);det=Netz('detail',Detail,'detail_start.pt',.01,6e-4)
    # Decoder + Schaerfen (gegnerisch trainiert)
    rs=RS().to(dev).to(memory_format=cl);DA=PatchD().to(dev);DR=PatchD(6,48).to(dev);gp=AUS+'/scharf.pt';git=0
    if os.path.exists(gp):q=L_(gp);A.load_state_dict(fl_(q['a']));rs.load_state_dict(fl_(q['r']));DA.load_state_dict(q['DA']);DR.load_state_dict(q['DR']);git=q['it']
    else:q=L_(H+'/rs_start.pt');rs.load_state_dict(fl_(q['m']));DR.load_state_dict(q['D'])
    A0=[p.requires_grad_(False) for p in A.enc.parameters()];oA=torch.optim.AdamW(A.dec.parameters(),2e-4,betas=(.5,.99));oR=torch.optim.AdamW(rs.parameters(),3e-4,betas=(.5,.99));oDA=torch.optim.AdamW(DA.parameters(),2.5e-4,betas=(.5,.99));oDR=torch.optim.AdamW(DR.parameters(),3e-4,betas=(.5,.99));eA={k:v.clone() for k,v in A.state_dict().items()};eR={k:v.clone() for k,v in rs.state_dict().items()};sc4=[torch.amp.GradScaler(dev,enabled=dt==torch.float16,init_scale=256.) for _ in range(4)]
    CM=torch.tensor([[.3,.59,.11],[.5,-.5,0],[-.25,-.25,.5]],device=dev);grad=lambda a:(a[...,1:]-a[...,:-1],a[...,1:,:]-a[...,:-1,:])
    def struktur(p,y):
        p,y=[torch.einsum('ij,bjhw->bihw',CM,a) for a in(p,y)];l=0
        for w,g in((1.,8),(.7,4),(.4,4)):
            P=[]
            for a in(p,y):
                u=F.pixel_unshuffle(a,2).view(a.shape[0],3,4,a.shape[2]//2,-1);a_,b_,c_,d_=u.unbind(2);P.append(torch.stack([a_+b_-c_-d_,a_-b_+c_-d_,a_-b_-c_+d_],2).flatten(1,2)*.5)
            e=[F.avg_pool2d((a*a+1e-5).sqrt(),g,g//2) for a in P];l=l+w*((e[0]-e[1]).abs().mean()+.025*(e[0].log()-e[1].log()).abs().mean());p,y=F.avg_pool2d(p,2),F.avg_pool2d(y,2)
        return l
    def gegner(D,oD,sD,echt,falsch):
        with amp():r,_=D(echt);f,_=D(falsch.detach())
        l=F.softplus(-r.float()).mean()+F.softplus(f.float()).mean();oD.zero_grad();sD.scale(l).backward();sD.step(oD);sD.update()
        with amp():f,ff=D(falsch)
        with torch.no_grad(),amp():_,fr=D(echt)
        return F.softplus(-f.float()).mean(),sum((a.float()-b.float()).abs().mean() for a,b in zip(ff,fr)),l.detach()
    def rec(p,y):
        l=(p-y).abs().mean()+.4*sum((a-b).abs().mean() for a,b in zip(grad(p),grad(y)))
        for _ in range(3):p,y=F.avg_pool2d(p,2),F.avg_pool2d(y,2);l=l+.6*(p-y).abs().mean()
        return l
    GL=np.zeros(4)
    def scharf(fr,HI,k):
        global git
        lr=(1 if fr<.55 else .05+.95*(1-(min(1,fr)-.55)/.45))*min(1,(git+1)/200);oA.param_groups[0]['lr']=2e-4*lr;oR.param_groups[0]['lr']=3e-4*lr;oDA.param_groups[0]['lr']=2.5e-4*lr;oDR.param_groups[0]['lr']=3e-4*lr;g=min(1,git/500);git+=1
        if k%2==0:      # Decoder: 128er Ausschnitte aus kleiner und grosser Stufe
            a=F.avg_pool2d(HI[torch.randint(0,len(HI),(16,),device=dev)].float(),4)/127.5-1;h=HI[torch.randint(0,len(HI),(32,),device=dev)].float()/127.5-1;h=F.avg_pool2d(h,2);y0,x0=torch.randint(0,129,(2,)).tolist();y=torch.cat([a,h[:,:,y0:y0+128,x0:x0+128]]).contiguous(memory_format=cl)
            with torch.no_grad(),amp():z=A.enc(y).float()
            z=z+SD*.2*ur(len(z),1,1,1)*torch.randn_like(z)
            with amp():p=A.dec(z)
            p=p.float();la,fm,ld=gegner(DA,oDA,sc4[0],y,p);l=rec(p,y)+2.5*struktur(p,y)+g*(.05*la+.6*fm);oA.zero_grad();sc4[1].scale(l).backward();sc4[1].unscale_(oA);torch.nn.utils.clip_grad_norm_(A.dec.parameters(),1.);sc4[1].step(oA);sc4[1].update();e,m=eA,A
        else:           # Schaerfen 256 -> 512 auf echten Decoder-Ausgaben
            h=HI[torch.randint(0,len(HI),(16,),device=dev)].float()/127.5-1;y0,x0=(torch.randint(0,33,(2,))*8).tolist();y=h[:,:,y0:y0+256,x0:x0+256];y=y.flip(3) if torch.rand(1)<.5 else y
            with torch.no_grad(),amp():z=A.enc(F.avg_pool2d(y,2).contiguous(memory_format=cl)).float();z=z+SD*.2*ur(len(z),1,1,1)*torch.randn_like(z);d=A.dec(z).float().clamp(-1,1)
            x=F.interpolate(d,scale_factor=2.,mode='bilinear');c=torch.zeros(16,8,64,64,device=dev);c[:,:3]=F.avg_pool2d(d,2);c[:,5]=torch.randn(16,64,64,device=dev);c[:,7]=1
            with amp():p=rs(x,c)
            p=p.float();BX=F.interpolate(F.avg_pool2d(x,2),scale_factor=2.,mode='bilinear');la,fm,ld=gegner(DR,oDR,sc4[2],torch.cat([y,BX],1),torch.cat([p,BX],1));l=.5*rec(p,y)+3.*struktur(p,y)+g*(.06*la+.7*fm);oR.zero_grad();sc4[3].scale(l).backward();sc4[3].unscale_(oR);torch.nn.utils.clip_grad_norm_(rs.parameters(),1.);sc4[3].step(oR);sc4[3].update();e,m=eR,rs
        with torch.no_grad():
            for a,b in m.state_dict().items():e[a].lerp_(b.float(),.002 if git>1000 else .02)
        return float(l.detach()) if k<2 else 0
    frei=Frei().to(dev).to(memory_format=cl);fp=AUS+'/frei.pt';FO=np.load(D_+'frei.bin.npy');FB=np.memmap(D_+'frei.bin',np.uint8,'r');NF_=(len(FO)-1)//2;fit=0
    if os.path.exists(fp):q=L_(fp);frei.load_state_dict(fl_(q['m']));eF={k:v.float().to(dev) for k,v in q['ema'].items()};fit=q['it']
    else:eF={k:v.clone().float() for k,v in frei.state_dict().items()}
    oF=torch.optim.AdamW(frei.parameters(),1e-3,betas=(.9,.99),weight_decay=.01);sF=torch.amp.GradScaler(dev,enabled=dt==torch.float16,init_scale=1024.);ff_=torch.compile(frei) if dev=='cuda' and not TEST else frei
    def fpaar(ix):
        from concurrent.futures import ThreadPoolExecutor as E
        d=lambda i:np.concatenate([cv2.imdecode(FB[FO[2*i]:FO[2*i+1]],1)[...,::-1],cv2.imdecode(FB[FO[2*i+1]:FO[2*i+2]],0)[...,None]],2).transpose(2,0,1)
        with E(2) as e:return torch.from_numpy(np.stack(list(e.map(d,ix))))
    def verz(x,S=256,stark=True):       # drehen, skalieren, spiegeln, verschieben
        B=len(x);w=(ur(B)-.5)*(.5 if stark else 0);s=.72+.5*ur(B) if stark else torch.full((B,),1.,device=dev);f=1-2*(ur(B)<.5).float() if stark else torch.ones(B,device=dev);th=torch.zeros(B,2,3,device=dev);th[:,0,0]=s*w.cos()*f;th[:,0,1]=-s*w.sin();th[:,1,0]=s*w.sin()*f;th[:,1,1]=s*w.cos();th[:,:,2]=(ur(B,2)-.5)*(.5 if stark else 0);return F.grid_sample(x,F.affine_grid(th,(B,4,S,S),align_corners=False),mode='bilinear',padding_mode='zeros' if False else 'reflection',align_corners=False)
    def freistellen(sek,fr,HI):
        global fit
        t=time.time();RF=np.random.default_rng(int(t));lr=1e-3*(1 if fr<.55 else .04+.96*.5*(1+math.cos(math.pi*(min(1,fr)-.55)/.45)));P=fpaar(RF.choice(np.arange(200,NF_),min(NF_-200,64 if TEST else 5000),replace=False));sm_=0.;k=0;B=8 if TEST else 40
        while time.time()-t<sek:
            i=torch.randint(0,len(P),(B,));x=verz(P[i].to(dev).float()/255);a=x[:,3:].clamp(0,1);b=x[:,:3]
            g=HI[torch.randint(0,len(HI)*5//6,(B,),device=dev)].float()/255;g=F.interpolate(g,size=256,mode='area');g=g.flip(3) if k%2 else g       # anderer Hintergrund: Motiv umkleben
            v=torch.where(ur(B)<.35,torch.full((B,),0.,device=dev),1.)[:,None,None,None];a2=((a-.12)/.76).clamp(0,1);gl=(b*a).sum((1,2,3))/(3*a.sum((1,2,3))+1);b=torch.where(v>0,b,b*a2+g*(1-a2)*(.6+.8*ur(B)[:,None,None,None]).clamp(max=1.2));b=b.clamp(0,1)
            c=.75+.5*ur(B,3,1,1)*1.;c=.5*c+.5*c.mean(1,keepdim=True);b=(b*c+(ur(B,1,1,1)-.5)*.16).clamp(0,1);gr=b.mean(1,keepdim=True);b=torch.where(ur(B,1,1,1)<.08,gr.expand_as(b),b);u=ur(B,1,1,1);b=torch.where(u<.2,F.interpolate(F.avg_pool2d(b,2),scale_factor=2.,mode='bilinear'),b);b=b+torch.randn_like(b)*.04*ur(B,1,1,1)*(u>.6)
            y=(b*2-1).contiguous(memory_format=cl)
            for q in oF.param_groups:q['lr']=lr*min(1,(fit+1)/300)
            with amp():p=ff_(y)
            p=p.float();s=p.sigmoid();gx=lambda z:(z[...,1:]-z[...,:-1],z[...,1:,:]-z[...,:-1,:]);ra=F.max_pool2d(a,9,1,4)-(-F.max_pool2d(-a,9,1,4));w=1+2*ra;l=(F.binary_cross_entropy_with_logits(p,a,reduction='none')*w).mean()+(1-(2*(s*a).sum((1,2,3))+1)/((s*s).sum((1,2,3))+(a*a).sum((1,2,3))+1)).mean()+(s-a).abs().mean()+2*sum((e-f).abs().mean() for e,f in zip(gx(s),gx(a)))
            oF.zero_grad();sF.scale(l).backward();sF.unscale_(oF);torch.nn.utils.clip_grad_norm_(frei.parameters(),1.);sF.step(oF);sF.update();fit+=1;k+=1
            with torch.no_grad():
                d=min(.998,(1+fit)/(10+fit))
                for n_,q in frei.state_dict().items():eF[n_].lerp_(q.float(),1-d)
            if k%20==0:sm_=float(l.detach())
        with torch.no_grad():
            m=Frei().to(dev);m.load_state_dict(eF);m.eval();Q=fpaar(np.arange(200)).to(dev).float()/255;Q=F.interpolate(Q,size=256,mode='area');o=[]
            for j in range(0,200,25):
                with amp():o.append(m(Q[j:j+25,:3]*2-1).float().sigmoid())
            o=torch.cat(o);h=(o>.5)&(Q[:,3:]>.5);iou=(h.sum((1,2,3))/((o>.5)|(Q[:,3:]>.5)).sum((1,2,3)).clamp(min=1)).mean().item();mae=(o-Q[:,3:]).abs().mean().item()
            z=Q[:32,:3]*o[:32]+torch.tensor([.8,0,.35],device=dev)[None,:,None,None]*(1-o[:32]);z=(z*255).byte().permute(0,2,3,1).cpu().numpy()[:,::2,::2];cv2.imwrite(f'{AUS}/frei_{nr:03d}.jpg',np.vstack([np.hstack(list(z[:16])),np.hstack(list(z[16:]))])[...,::-1],[1,92])
        h=lambda q:{k:v.half().cpu() for k,v in q.items()};torch.save(dict(m=h(frei.state_dict()),ema=h(eF),it=fit),fp+'.t');os.replace(fp+'.t',fp);return f'frei: Schritt {fit}, Fehler {sm_:.3f}, Treffer (IoU) {iou:.4f}, Abweichung {mae:.4f}, {k*B/sek:.0f} Bilder/s'
    wt=lambda p:([I[w] for w in p.split()]+[0]*16)[:16]
    @torch.no_grad()
    def male(net,W_,U_,seed,g=4.,n=20,gw=.9,aus=3):
        m=net.K(**net.cfg).to(dev);m.load_state_dict(net.ema);m.eval();w,u=torch.tensor(W_,device=dev),torch.tensor(U_,device=dev);x=torch.randn(len(w),8,16,16,generator=torch.Generator().manual_seed(seed)).to(dev);ts=np.linspace(1,0,n+1);ts=1.4*ts/(1+.4*ts);alt=None;dv=1
        for k,(a,b) in enumerate(zip(ts[:-1],ts[1:])):
            with amp(not net.voll):
                m.aus=-1;v=m(torch.cat([x,x]),torch.full((2*len(w),),float(a),device=dev),torch.cat([w,u])).float();c,q=v.chunk(2);y=q+(g if .06<a<.985 else 1.)*(c-q)
                if .05<a<.95:m.aus=aus;y=y+gw*(c-m(x,torch.full((len(w),),float(a),device=dev),w).float())
            d=float(b-a);x=x+d*(y+(0 if alt is None or k==n-1 else .5*d/dv*(y-alt)));alt=y;dv=d
        return x
    B_=AE().to(dev)
    @torch.no_grad()
    def dek(x):
        B_.load_state_dict(eA);o=[]
        for i in range(0,len(x),8):
            with amp():o.append(B_.dec(x[i:i+8]*SD+MU).float().clamp(-1,1))
        return torch.cat(o)
    @torch.no_grad()
    def gross(d,W_,seed=0,n=10):      # 128 -> 256 (Detail-Diffusion in Kacheln) -> 512 (Schaerfen)
        m=Detail(**det.cfg).to(dev);m.load_state_dict(det.ema);m.eval();r=RS().to(dev);r.load_state_dict(eR);big=F.interpolate(d,scale_factor=2.,mode='bilinear');z=torch.cat([enc(big[i:i+8]) for i in range(0,len(big),8)]);z=z+.1*torch.randn_like(z);x=torch.randn_like(z);w=torch.tensor(W_,device=dev);P=[(a,b) for a in(0,8,16) for b in(0,8,16)];g=torch.minimum(torch.arange(16)+.5,15.5-torch.arange(16)).clamp(max=5);g=(g[:,None]*g[None])[None,None].to(dev)
        for i in range(n):
            t=1-i/n;v=torch.zeros_like(x);q=torch.zeros(1,1,32,32,device=dev)
            for a,b in P:
                with amp(not det.voll):u=m(x[:,:,a:a+16,b:b+16],torch.full((len(x),),t,device=dev),w,z[:,:,a:a+16,b:b+16]).float()
                v[:,:,a:a+16,b:b+16]+=u*g;q[:,:,a:a+16,b:b+16]+=g
            x=x-v/q/n
        y=dek(x);c=torch.zeros(len(y),8,128,128,device=dev);c[:,:3]=F.avg_pool2d(y,2);c[:,5]=torch.randn(len(y),128,128,device=dev);c[:,7]=1;o=[]
        for i in range(len(y)):
            with amp():o.append(r(F.interpolate(y[i:i+1],scale_factor=2.,mode='bilinear'),c[i:i+1]).float())
        return torch.cat(o)
    u8=lambda x:((x.clamp(-1,1)+1)*127.5).byte().permute(0,2,3,1).cpu().numpy();FT=lambda p,v,c,*o:([I['fuchszahl'],I['portrait' if p==1 else 'standing']]+{'f':[I['fuchszwei']],'l':[I['fuchsdrei'],LINKS],'r':[I['fuchsdrei'],RECHTS]}[v]+[I[FELL[c]]]+[FLOCKEN if x=='flocken' else I[x] for x in o]+[0]*16)[:16]
    PR=['mountain lake reflection blue sky','sunset ocean orange cloud','desert dune sand clear sky','waterfall rock moss green forest','night star mountain','snow mountain pine tree','horse green field','eagle flight blue sky','elephant savanna','owl branch forest','lion grass','deer forest','dog brown grass','cat gray room','butterfly orange flower close','fish blue water']
    PO=['car red road','sportscar yellow street city','train rail blue','airplane white flight blue sky','street city building night','skyline skyscraper blue sky water','house white garden','castle old hill','toy red single studio product white','teddy brown close','phone black studio product white single','laptop gray table','watch silver close','bottle green studio product','cup white coffee table wooden','shoe red studio product advert']
    PF=[FT(1,'f','orange','meadow','grass'),FT(1,'l','rot','forest','tree'),FT(1,'r','gold','mountain'),FT(1,'f','weiss','snow','winter'),FT(1,'f','schwarz','night'),FT(1,'l','grau','ocean','beach'),FT(1,'r','orange','sunset'),FT(1,'f','braun','rain','forest'),FT(2,'f','orange','meadow'),FT(2,'l','rot','snow'),FT(2,'r','gold','desert','sand'),FT(2,'l','weiss','snow','flocken'),FT(2,'r','schwarz','mist','field'),FT(2,'l','grau','rock','cliff'),FT(2,'r','orange','lake','sunset'),FT(2,'f','braun','autumn','forest')]
    pg=torch.Generator().manual_seed(1);PI=torch.cat([torch.from_numpy(np.where(BE==b)[0])[torch.randperm(int((BE==b).sum()),generator=pg)[:128]] for b in range(4)]);PN=torch.randn((512,8,16,16),generator=pg).to(dev);PT_=torch.sigmoid(torch.randn(512,generator=pg)+.3).to(dev)
    @torch.no_grad()
    def pruef(net,z,w):
        m=net.K(**net.cfg).to(dev);m.load_state_dict(net.ema);q=PT_[:,None,None,None][:len(z)];n=PN[:len(z)]
        with amp(not net.voll):v=torch.cat([m(((1-q)*z+q*n)[a:a+128],PT_[:len(z)][a:a+128],w[a:a+128]).float() for a in range(0,len(z),128)])
        return F.mse_loss(v,n-z).item()
    def proben(nr):
        a=male(haupt,[wt(p) for p in PR],[[0]*16]*16,1);o=male(haupt,[wt(p) for p in PO],[[0]*16]*16,2);b=male(haupt,[([FM]+wt(p))[:16] for p in PR[1:8]+PO[:9]],[[FM]+[0]*15]*16,1);f=[o,b,male(fuchs,PF,[[I['fuchszahl']]+[0]*15]*16,5,gw=1.5,aus=4),male(fuchs,[([FM]+p)[:16] for p in PF],[[FM]+[0]*15]*16,6,gw=1.,aus=4)];K=[dek(x) for x in(a,*f)];cv2.imwrite(f'{AUS}/klein_{nr:03d}.jpg',np.vstack([np.hstack(list(u8(k))) for k in K])[...,::-1],[1,92])
        h=gross(torch.cat([K[0][[0,1,12]],K[1][[0,5,8]],K[3][[0,3]]]),[wt(PR[i]) for i in(0,1,12)]+[wt(PO[i]) for i in(0,5,8)]+[[I['fuchszahl']]+[0]*15]*2,nr);h=u8(h);cv2.imwrite(f'{AUS}/gross_{nr:03d}.jpg',np.vstack([np.hstack(list(h[:4])),np.hstack(list(h[4:]))])[...,::-1],[1,92])
    NG=len(np.load(D_+'gross.bin.npy'))-1;GT=pickle.load(open(D_+'grosstok.pkl','rb'));NFg=len(np.load(D_+'fuchsgross.bin.npy'))-1;R=np.random.default_rng(int(time.time()));SL=tuple(map(int,os.environ.get('SL','520,100,110,40,30').split(','))) if not TEST else (6,6,6,12,8);nr=len([q for q in os.listdir(AUS) if q.startswith('klein_')]);ges=lambda:(haupt.el+fuchs.el+det.el+git*0.)/60
    while zahl.value<(200 if TEST else 4000):time.sleep(1)
    t_start[0]=time.time();ENDE=float(os.environ.get('ENDE','1.6'))
    while (fr:=(time.time()-t_start[0])/3600/STD)<(1 if TEST else ENDE):
        t=time.time();nn_=60 if TEST else 2000;i1=R.choice(NG,nn_,replace=False);i2=R.choice(NFg,nn_//6,replace=False);HI=torch.cat([bilder('gross.bin',i1,512),bilder('fuchsgross.bin',i2,512)]);HT=pad([GT[i] for i in i1]+[[I['fuchszahl']]]*len(i2));kl=torch.cat([F.avg_pool2d(HI[j:j+64].float(),4) for j in range(0,len(HI),64)]);B_.load_state_dict(eA)
        with torch.no_grad():   # kleine Bilder mit echtem Kodierverlust als Fuehrung
            LR=[]
            for j in range(0,len(kl),64):
                z=enc(kl[j:j+64]/127.5-1);z=z+.3*ur(len(z),1,1,1)*torch.randn_like(z)
                with amp():LR.append(B_.dec(z*SD+MU).float().clamp(-1,1))
            LR=torch.cat(LR);dz=[];dc=[];dw=[]
            for _ in range(1 if TEST else 12):
                for j in range(0,len(HI),128):
                    y0,x0=torch.randint(0,65,(2,)).tolist();h=F.avg_pool2d(HI[j:j+128,:,y0*4:y0*4+256,x0*4:x0*4+256].float(),2)/127.5-1;c=F.interpolate(LR[j:j+128,:,y0:y0+64,x0:x0+64],scale_factor=2.,mode='bilinear')
                    if torch.rand(1)<.5:h,c=h.flip(3),c.flip(3)
                    dz.append(enc(h).half());dc.append(enc(c).half());dw.append(HT[j:j+128])
            dz,dc,dw=torch.cat(dz),torch.cat(dc),torch.cat(dw);vor=[]
            m_=min(NQ,zahl.value);fb_=lambda a,b:torch.from_numpy(QB[a:b].copy()).to(dev).permute(0,3,1,2).float()/127.5-1;ZF=kod(fb_,m_);MF=torch.cat([merk(fb_(a,min(m_,a+256)))[0] for a in range(0,m_,256)]) if LEHR else None;WF=torch.from_numpy(QW[:m_].copy()).to(dev)
        PF_=globals().get('PF_') or (ZF[:512].float().clone(),WF[:512].clone());globals()['PF_']=PF_
        zeile=[f'Vorbereitung {time.time()-t:.0f} s, Fuchsbilder erzeugt {zahl.value}, davon im Speicher {m_}']
        for net,sek in((haupt,SL[0]),(fuchs,SL[1]),(det,SL[2])):
            t=time.time();net.L=0;net.c=0
            while time.time()-t<sek:
                if net is haupt:
                    q=int(BS*.2);k_=zieh(WF_,q);i=torch.cat([FI[k_],zieh(W,BS-q)]);fl=torch.arange(BS,device=dev)<q;v=torch.randint(0,NVAR,(BS,),device=dev);v[:q]=0;z=torch.cat([FL_[k_].half()/30,Z[v[q:],i[q:]].half()/28]);w=woerter(T[i],0);w=torch.where(fl[:,None],torch.cat([torch.full((BS,1),FM,device=dev),w[:,:15]],1),w);net.schritt(z,w,fr,me=ME[v,i] if LEHR else None)
                elif net is fuchs:
                    q=int(BS*.06);i=torch.randint(0,m_,(BS-q,),device=dev);j=zieh(OT,q);net.schritt(torch.cat([ZF[i],Z[0,j].half()/28]),torch.cat([woerter(WF[i],1),woerter(T[j],0)]),fr,me=torch.cat([MF[i],ME[0,j]]) if LEHR else None)
                else:
                    i=torch.randint(0,len(dz),(BS,),device=dev);c=dc[i].float();c=c+ur(BS,1,1,1)*.3*torch.randn_like(c);w=dw[i]*(ur(BS,1)<.75);net.schritt(dz[i],w,fr,c,torch.sigmoid(torch.randn(BS,device=dev)*1.2-.2))
                if dev=='cuda' and net.c%25==0:torch.cuda.synchronize()
            d=time.time()-t;net.el+=d/60;net.sichern();zeile.append(f'{net.name}: Schritt {net.it}, Fehler {float(net.L)/net.c:.4f}{', Lehrer %.3f'%float(net.sim) if net.rp is not None else ''}, {net.c*BS/d:.0f} Bilder/s')
        del dz,dc,dw,ZF,MF,LR,kl;t=time.time();k=0
        while time.time()-t<SL[3]:scharf(fr,HI,k);k+=1
        zeile.append(freistellen(SL[4],fr,HI))
        torch.save(dict(a={k:v.half() for k,v in eA.items()},r={k:v.half() for k,v in eR.items()},DA=DA.state_dict(),DR=DR.state_dict(),it=git),gp+'.t');os.replace(gp+'.t',gp);del HI;torch.cuda.empty_cache() if dev=='cuda' else None
        t=time.time();proben(nr);pz=Z[0,PI.to(dev)].float()/28;zeile.append('PRUEFUNG haupt '+' '.join(f'{k} {pruef(haupt,pz[a*128:a*128+128],T[PI.to(dev)][a*128:a*128+128]):.4f}' for a,k in enumerate(('Land','Tier','Ding','Stadt')) if len(pz)>=a*128+128)+f'  fuchs {pruef(fuchs,PF_[0],PF_[1]):.4f}');zeile.append(f'scharf: Schritt {git}; Proben {nr} in {time.time()-t:.0f} s; Fortschritt {fr*100:.1f} %; Speicher {torch.cuda.max_memory_allocated()/1e9 if dev=="cuda" else 0:.1f} GB');nr+=1;print('\n'.join(zeile),flush=True)
        if TEST:break
    print('FERTIG',flush=True);wk.kill();ho.close();ho.unlink()
