"""Bildwerk auf der GPU: Hauptmodell+Flaechen, Fuchs mit Merkmalen, Detail-Modell, Decoder, Schaerfen - reihum. python training2.py STUNDEN"""
import os,sys,time,math,pickle;os.environ['FL']='1';os.environ['PYTORCH_CUDA_ALLOC_CONF']='expandable_segments:True'
import numpy as np,cv2,torch,torch.nn.functional as F
H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H)
from nets import *;from voc import V,I,M,NM,ANI;from words import norm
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
    t=time.time();o_=len(np.load(D_+'bilder.bin.npy'))-1;N=min(o_,TEST or o_);FL_=torch.from_numpy(np.load(D_+'flaechen.npy',mmap_mode='r')[:N].copy()).to(dev);print(N,'Bilder in',round(time.time()-t),'s',flush=True)
    def pad(T):
        a=np.zeros((len(T),16),np.int64)
        for i,q in enumerate(T):q=q[:16];a[i,:len(q)]=q
        return torch.from_numpy(a).to(dev)
    T=pickle.load(open(D_+'tok.pkl','rb'))[:N];n=np.bincount(np.concatenate([np.array(q,int) for q in T]),minlength=len(V))+1.
    W=torch.tensor([max([.35]+[min(5.,(1200/n[i])**.5) if i in ANI else min(2.5,(1500/n[i])**.5) for i in q]) for q in T],device=dev,dtype=torch.double);OT=torch.tensor([0. if set(q)&(set(ANI)|{I['flock']}) else 1. for q in T],device=dev,dtype=torch.double).cumsum(0);W=W.cumsum(0);T=pad(T)
    tier=torch.zeros(len(V),dtype=torch.bool,device=dev);tier[list(ANI)]=True;FM=len(V)-1;s=torch.from_numpy(np.load(D_+'lstat.npy')).float().to(dev);MU,SD=s[0][None,:,None,None],s[1][None,:,None,None]
    A=AE().to(dev);A.load_state_dict(fl_(L_(H+'/ae.pt')));A.eval();cl=torch.channels_last
    ur=lambda *k:torch.rand(*k,device=dev);zieh=lambda c,k:torch.searchsorted(c,ur(k).double()*c[-1]).clamp(max=len(c)-1)
    def crop(x,lo=.8,S=128,spiegel=True):
        B=len(x);x=x.to(dev).float()/127.5-1;s=lo+(1-lo)*ur(B);f=1-2*(ur(B)<.5).float() if spiegel else torch.ones(B,device=dev);q=1-s;th=torch.zeros(B,2,3,device=dev);th[:,0,0]=s*f;th[:,1,1]=s;th[:,0,2]=q*(2*ur(B)-1);th[:,1,2]=q*(2*ur(B)-1);return F.grid_sample(x,F.affine_grid(th,(B,3,S,S),align_corners=False),mode='bilinear',padding_mode='border',align_corners=False)
    @torch.no_grad()
    def enc(x):
        with amp():z=A.enc(x.contiguous(memory_format=cl))
        return (z.float()-MU)/SD
    kod=lambda f,n:torch.cat([enc(f(j,min(n,j+512))).half() for j in range(0,n,512)])
    Z=torch.from_numpy(np.load(D_+'lat8.npy',mmap_mode='r')[:,:N].copy()).to(dev);print('Start nach',round(time.time()-t),'s',flush=True)
    class Netz:
        def __init__(s,name,K,start,mlr,alr):
            s.name=name;s.start=start;s.p=f'{AUS}/{name}.pt';da=os.path.exists(s.p);q=L_(s.p if da else H+'/'+start);s.cfg=q.get('cfg') or dict(V=200,C=8,c=192,d=384,L=8,h=6,T=16);s.K=K;s.m=K(**s.cfg).to(dev).to(memory_format=cl);s.laden(q);s.it=q.get('git',0) if da else 0;s.el=q.get('gel',0.) if da else 0.;mu,ad=[],[]
            for k,p in s.m.named_parameters():
                p._f=s.F_.get(k.rsplit('.',1)[0],1.);(mu if p.ndim==2 and k.startswith(('b.','sk.','dn','up.','pt')) and not k.endswith('ad') else ad).append(p)
            s.ad=ad;s.o1=Muon(mu,mlr);s.o2=torch.optim.AdamW([dict(params=[p for p in ad if p._f==f],f=f) for f in sorted({p._f for p in ad})],alr,betas=(.9,.98),weight_decay=0.);s.mlr,s.alr=mlr,alr;s.voll=False;s.sc=torch.amp.GradScaler(dev,enabled=dt==torch.float16,init_scale=8192.);s.w=0;s.L=0;s.c=0;s.f=torch.compile(s.m) if dev=='cuda' and not TEST else s.m
        def schritt(s,z,w,fr,zz=None,t=None):
            s.w+=1;lr=min(1,s.w/200)*(1 if fr<.55 else .03+.97*.5*(1+math.cos(math.pi*(min(1,fr)-.55)/.45)))
            for g in s.o1.param_groups:g['lr']=s.mlr*lr
            for g in s.o2.param_groups:g['lr']=s.alr*lr*g['f']
            z=z.float();n=torch.randn_like(z);t=torch.sigmoid(torch.randn(len(z),device=dev)+.3) if t is None else t;q=t[:,None,None,None]
            with amp(not s.voll):v=s.f((1-q)*z+q*n,t,w,*(() if zz is None else (zz,)))
            l=F.mse_loss(v.float(),n-z);s.o1.zero_grad();s.o2.zero_grad();s.sc.scale(l).backward();s.sc.unscale_(s.o2);s.sc.unscale_(s.o1);torch.nn.utils.clip_grad_norm_(s.ad,1.);s.sc.step(s.o1);s.sc.step(s.o2);s.sc.update();s.it+=1;d=min(.9997,(100+s.it)/(110+s.it))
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
            s.m.load_state_dict(a);s.ema={k:v.to(dev) for k,v in e.items()}
        def zurueck(s):
            q=L_(s.p if os.path.exists(s.p) else H+'/'+s.start);s.laden(q);s.o1.state.clear();s.o2.state.clear();s.mlr*=.75;s.alr*=.75;s.w=0;s.gut=None;print(s.name,'zurueck auf letzten Stand, Lernrate jetzt',s.mlr,flush=True)
        def sichern(s):
            if not all(torch.isfinite(v).all() for d in(s.m.state_dict(),s.ema) for v in d.values()):return s.zurueck()
            h=lambda q:{k:v.half().cpu() for k,v in q.items()};torch.save(dict(m=h(s.m.state_dict()),ema=h(s.ema),cfg=s.cfg,git=s.it,gel=s.el,um=1),s.p+'.t');os.replace(s.p+'.t',s.p)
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
    wt=lambda p:(lambda t:([x for x in t if x]+[0]*16)[:16])([M.get(w) or NM.get(norm(w)) or 0 for w in p.lower().split()])
    @torch.no_grad()
    def male(net,W_,U_,seed,g=3.,n=24):
        m=net.K(**net.cfg).to(dev);m.load_state_dict(net.ema);m.eval();w,u=torch.tensor(W_,device=dev),torch.tensor(U_,device=dev);x=torch.randn(len(w),8,16,16,generator=torch.Generator().manual_seed(seed)).to(dev);ts=np.linspace(1,0,n+1);ts=1.4*ts/(1+.4*ts)
        for a,b in zip(ts[:-1],ts[1:]):
            with amp(not net.voll):v=m(torch.cat([x,x]),torch.full((2*len(w),),float(a),device=dev),torch.cat([w,u]))
            c,q=v.float().chunk(2);x=x+float(b-a)*(q+(g if .05<a<.985 else 1.)*(c-q))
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
    PR=['mountain lake reflection blue sky','sunset ocean orange cloud','desert dune sand clear sky','forest mist','waterfall rock moss green forest','tropical beach palm turquoise water','horse green field','eagle flight blue sky','night star mountain','flower meadow mountain','elephant savanna','snow mountain pine tree','owl branch forest','lion grass','deer forest','swan lake']
    PF=[FT(1,'f','orange','meadow','grass'),FT(1,'l','rot','forest','tree'),FT(1,'r','gold','mountain'),FT(1,'f','weiss','snow','winter'),FT(1,'f','schwarz','night'),FT(1,'l','grau','ocean','beach'),FT(1,'r','orange','sunset'),FT(1,'f','braun','rain','forest'),FT(2,'f','orange','meadow'),FT(2,'l','rot','snow'),FT(2,'r','gold','desert','sand'),FT(2,'l','weiss','snow','flocken'),FT(2,'r','schwarz','mist','field'),FT(2,'l','grau','rock','cliff'),FT(2,'r','orange','lake','sunset'),FT(2,'f','braun','autumn','forest')]
    pg=torch.Generator().manual_seed(1);PI=torch.randperm(N,generator=pg)[:512];PN=torch.randn((512,8,16,16),generator=pg).to(dev);PT_=torch.sigmoid(torch.randn(512,generator=pg)+.3).to(dev)
    @torch.no_grad()
    def pruef(net,z,w):
        m=net.K(**net.cfg).to(dev);m.load_state_dict(net.ema);q=PT_[:,None,None,None][:len(z)];n=PN[:len(z)]
        with amp(not net.voll):v=torch.cat([m(((1-q)*z+q*n)[a:a+128],PT_[:len(z)][a:a+128],w[a:a+128]).float() for a in range(0,len(z),128)])
        return F.mse_loss(v,n-z).item()
    def proben(nr):
        a=male(haupt,[wt(p) for p in PR],[[0]*16]*16,1);b=male(haupt,[([FM]+wt(p))[:16] for p in PR],[[FM]+[0]*15]*16,1);f=[male(fuchs,PF,[[I['fuchszahl']]+[0]*15]*16,s,3.) for s in(5,6)];K=[dek(x) for x in(a,b,*f)];cv2.imwrite(f'{AUS}/klein_{nr:03d}.jpg',np.vstack([np.hstack(list(u8(k))) for k in K])[...,::-1],[1,92])
        h=gross(torch.cat([K[0][[0,1,4,6]],K[2][[0,2,3,9]]]),[wt(PR[i]) for i in(0,1,4,6)]+[[I['fuchszahl']]+[0]*15]*4,nr);h=u8(h);cv2.imwrite(f'{AUS}/gross_{nr:03d}.jpg',np.vstack([np.hstack(list(h[:4])),np.hstack(list(h[4:]))])[...,::-1],[1,92])
    NG=len(np.load(D_+'gross.bin.npy'))-1;GT=pickle.load(open(D_+'grosstok.pkl','rb'));NFg=len(np.load(D_+'fuchsgross.bin.npy'))-1;R=np.random.default_rng(int(time.time()));SL=(260,260,140,80) if not TEST else (6,6,6,12);nr=len([q for q in os.listdir(AUS) if q.startswith('klein_')]);ges=lambda:(haupt.el+fuchs.el+det.el+git*0.)/60
    while zahl.value<(200 if TEST else 4000):time.sleep(1)
    while (fr:=(haupt.el+fuchs.el+det.el)/60/(STD*.8))<1:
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
            m_=min(NQ,zahl.value);ZF=kod(lambda a,b:torch.from_numpy(QB[a:b].copy()).to(dev).permute(0,3,1,2).float()/127.5-1,m_);WF=torch.from_numpy(QW[:m_].copy()).to(dev)
        PF_=globals().get('PF_') or (ZF[:512].float().clone(),WF[:512].clone());globals()['PF_']=PF_
        zeile=[f'Vorbereitung {time.time()-t:.0f} s, Fuchsbilder erzeugt {zahl.value}, davon im Speicher {m_}']
        for net,sek in((haupt,SL[0]),(fuchs,SL[1]),(det,SL[2])):
            t=time.time();net.L=0;net.c=0
            while time.time()-t<sek:
                if net is haupt:
                    i=zieh(W,BS);fl=ur(BS)<.3;v=torch.randint(0,2,(BS,),device=dev);z=torch.where(fl[:,None,None,None],FL_[i].half()/30,Z[v,i].half()/28);w=woerter(T[i],0);w=torch.where(fl[:,None],torch.cat([torch.full((BS,1),FM,device=dev),w[:,:15]],1),w);net.schritt(z,w,fr)
                elif net is fuchs:
                    q=int(BS*.06);i=torch.randint(0,m_,(BS-q,),device=dev);j=zieh(OT,q);net.schritt(torch.cat([ZF[i],Z[0,j].half()/28]),torch.cat([woerter(WF[i],1),woerter(T[j],0)]),fr)
                else:
                    i=torch.randint(0,len(dz),(BS,),device=dev);c=dc[i].float();c=c+ur(BS,1,1,1)*.3*torch.randn_like(c);w=dw[i]*(ur(BS,1)<.75);net.schritt(dz[i],w,fr,c,torch.sigmoid(torch.randn(BS,device=dev)*1.2-.2))
                if dev=='cuda' and net.c%25==0:torch.cuda.synchronize()
            d=time.time()-t;net.el+=d/60;net.sichern();zeile.append(f'{net.name}: Schritt {net.it}, Fehler {float(net.L)/net.c:.4f}, {net.c*BS/d:.0f} Bilder/s')
        del dz,dc,dw,ZF,LR,kl;t=time.time();k=0
        while time.time()-t<SL[3]:scharf(fr,HI,k);k+=1
        torch.save(dict(a={k:v.half() for k,v in eA.items()},r={k:v.half() for k,v in eR.items()},DA=DA.state_dict(),DR=DR.state_dict(),it=git),gp+'.t');os.replace(gp+'.t',gp);del HI;torch.cuda.empty_cache() if dev=='cuda' else None
        t=time.time();proben(nr);pz=Z[0,PI.to(dev)].float()/28;zeile.append(f'PRUEFUNG haupt {pruef(haupt,pz,T[PI.to(dev)]):.4f}  fuchs {pruef(fuchs,PF_[0],PF_[1]):.4f}');zeile.append(f'scharf: Schritt {git}; Proben {nr} in {time.time()-t:.0f} s; Fortschritt {fr*100:.1f} %; Speicher {torch.cuda.max_memory_allocated()/1e9 if dev=="cuda" else 0:.1f} GB');nr+=1;print('\n'.join(zeile),flush=True)
        if TEST:break
    print('FERTIG',flush=True);wk.kill();ho.close();ho.unlink()
