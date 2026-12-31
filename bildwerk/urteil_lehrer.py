"""Pruefer neu: lernt von DINO (nur beim Training), welcher von mehreren Versuchen zum selben Text einem echten Foto des Motivs am naechsten kommt. Format wie urteil.pt. python3 urteil_lehrer.py haupt|fuchs malen|lernen"""
import sys;WAS,TUN=sys.argv[1:3];s=open('/home/claude/own/messen.py').read().split("\nif __name__")[0].replace("NN=int(sys.argv[1]);","").replace("/tmp/samp.py","/home/claude/own/samp.py");exec(s);import time
FU=WAS=='fuchs';K=6;t0=time.time();G=dict(g=4.,gw=.8,aus=4,hi=.94,lo=.1,sh=1.4,n=20) if FU else dict(g=6.5,gw=.8,aus=3,hi=.94,lo=.1,sh=1.4,n=20);u0=torch.tensor(np.array([pad([NF] if FU else [])]))
src=open('/home/claude/own/samp.py').read().split("\nif __name__")[0];src=src[src.index('@torch.no_grad()\ndef maler'):].replace('u=torch.zeros_like(w)','u=u0.expand(len(w),-1)');exec(src)
if FU:D='/tmp/ft/daten/';FZ=np.load(D+'fz.npy',mmap_mode='r');FT=np.load(D+'ft.npy');FW=np.load(D+'fw.npy')
if TUN=='malen':
    m=lad(f'gpu/stand/{WAS}.pt');N=200 if FU else 420;R=np.random.default_rng(77)
    if FU:j=R.choice(len(FT),N,p=FW/FW.sum(),replace=False);W=[pad([x for x in FT[i] if x]) for i in j];h_=np.zeros(N,int)
    else:ok=np.flatnonzero(np.isin(h,TI));j=R.choice(ok,N,p=p[ok]/p[ok].sum(),replace=False);W=[pad(list(TT[i])[:int(R.integers(1,6))]) for i in ix[j]];h_=h[j]
    Zs=[]
    for a in range(0,N,8):
        ww=[w for w in W[a:a+8] for _ in range(K)];Zs.append(maler(m,ww,5000+a,**G).numpy().astype(np.float32))
        if a%80==0:print(a,round(time.time()-t0),flush=True)
        if a%80==0 or a+8>=N:np.savez(f'oi/ul_{WAS}.npz',z=np.concatenate(Zs),w=np.array(W)[:sum(len(q) for q in Zs)//K],h=h_[:sum(len(q) for q in Zs)//K])
    print('FERTIG malen',round(time.time()-t0))
if TUN=='lernen':
    from urteil2 import mk,BL,MOT;mk=torch.no_grad()(mk);A=np.load(f'oi/ul_{WAS}.npz');z=A['z'];w_=A['w'];hp=A['h'];N=len(w_);z=z[:N*K];m=netz4(f'gpu/stand/{WAS}.pt');R=np.random.default_rng(3);pf=f'oi/ul_echt_{WAS}.npz'
    if not os.path.exists(pf):       # echte Fotos: Lehrer-Merkmale und innere Merkmale des Malnetzes
        if FU:e=np.sort(R.permutation(len(FZ))[:5000]);Ze=FZ[e].astype(np.float32)/28.;Te=[list(FT[i]) for i in e]
        else:
            e=np.concatenate([R.permutation(ix[h==a])[:22] for a in c]);e=np.sort(np.unique(np.concatenate([e,R.choice(ix,1500,replace=False,p=p/p.sum())])));Ze=Z[e].astype(np.float32)/28.;Te=[list(TT[i]) for i in e]
        D_e=mm(Ze).numpy();print('Lehrer echt',len(e),round(time.time()-t0),flush=True);Xe=mk(m,Ze,[NF] if FU else ()).numpy();np.savez(pf,d=D_e.astype(np.float32),x=Xe.astype(np.float32),t=np.array([pad([q for q in t if q]) for t in Te]));print('innere Merkmale',round(time.time()-t0),flush=True)
    q=np.load(pf);De,Xe,Te=torch.from_numpy(q['d']),torch.from_numpy(q['x']),q['t'];pg=f'oi/ul_gem_{WAS}.npz'
    if not os.path.exists(pg):Dg=mm(z).numpy();Xg=mk(m,z,[NF] if FU else ()).numpy();np.savez(pg,d=Dg.astype(np.float32),x=Xg.astype(np.float32))
    q=np.load(pg);Dg,Xg=torch.from_numpy(q['d']),torch.from_numpy(q['x']);mu=De.mean(0);nf=lambda f:F.normalize(f-mu,dim=-1);E_,G_e=nf(De),nf(Dg)
    cnt=np.bincount(np.concatenate([np.unique(t) for t in Te]),minlength=len(V));wl=[int(i) for i in np.flatnonzero(cnt>=(60 if FU else 30)) if i not in(0,NF)];C_=torch.stack([F.normalize(E_[torch.from_numpy((Te==i).any(1))].mean(0),dim=0) for i in wl]);pos={a:b for b,a in enumerate(wl)}
    gewi=lambda i:1. if (FU or i in ANI or i in OBJ or i in MOT) else .35
    # Lehrerurteil je Bild: Naehe zu echten Fotos desselben Motivs, dazu die uebrigen Woerter
    Sw=G_e@C_.T;Sw=(Sw-Sw.mean(0))/Sw.std(0);O=torch.zeros(N,K);alle=(G_e@E_.T).topk(5,-1)[0].mean(-1);alle=(alle-alle.mean())/alle.std()
    for a in range(N):
        g=G_e[a*K:a*K+K];ws=[int(i) for i in set(w_[a])-{0,NF} if int(i) in pos];r=torch.from_numpy((Te==(hp[a] if not FU else NF)).any(1)) if not FU else torch.ones(len(E_),dtype=torch.bool)
        kn=(g@E_[r].T).topk(min(5,int(r.sum())),-1)[0].mean(-1) if r.sum()>4 else alle[a*K:a*K+K]*0;O[a]=kn/.1+(sum(gewi(i)*Sw[a*K:a*K+K,pos[i]] for i in ws)/max(1e-6,sum(gewi(i) for i in ws)) if ws else 0)*.6
    np.savez(f'/tmp/ulo_{WAS}.npz',O=O.numpy())
    te=torch.arange(N)%5==0;teB=te.repeat_interleave(K);best=None;rang=lambda P:float(((O[te]<O[te].gather(1,P[te].argmax(1,keepdim=True))).float().sum(1)/(K-1)).mean())
    zu=torch.rand(N,K);print('Zufall: Rang %.2f'%rang(zu),flush=True)
    alt=torch.load('urteil.pt',weights_only=False)['f' if FU else 'h'];from urteil2 import punkte;print('alter Pruefer: Rang %.2f'%rang(torch.from_numpy(punkte(alt,Xg,[t for t in w_ for _ in range(K)],alt['echt'])).float().view(N,K)),flush=True)
    for b,k in enumerate(BL):
        ms,sd=Xg[:,b].mean(0),Xg[:,b].std(0)+1e-4;x=(Xg[:,b]-ms)/sd;xe=((Xe[:,b]-ms)/sd).clamp(-6,6)
        for lam,DF in((300.,3.),(1500.,3.),(6000.,1.),(6000.,4.),(6000.,16.)):
            tr=~teB;X1=torch.cat([x[tr],xe*.4]);Y1=torch.cat([torch.cat([G_e,alle[:,None]*.1],1)[tr],torch.cat([E_,torch.full((len(E_),1),.15)],1)*.4]);M=torch.linalg.solve(X1.T@X1+lam*torch.eye(X1.shape[1]),X1.T@Y1);xc=(x.view(N,K,-1)-x.view(N,K,-1).mean(1,keepdim=True)).reshape(N*K,-1)[tr];oc=((O-O.mean(1,keepdim=True))/O.std()).reshape(-1)[tr];wd=torch.linalg.solve(xc.T@xc+lam*DF*torch.eye(xc.shape[1]),xc.T@oc[:,None]);W_=torch.cat([(M[:,:-1]@C_.T),wd],1);S=x@W_;ma,sa=S[tr].mean(0),S[tr].std(0);S=(S-ma)/sa
            for ec in(.5,1.,2.,4.):
                Pn=torch.zeros(N,K)
                for a in range(N):
                    ws=[pos[int(i)] for i in set(w_[a])-{0,NF} if int(i) in pos];g_=torch.tensor([gewi(wl[i]) for i in ws]);s_=S[a*K:a*K+K];Pn[a]=((s_[:,ws].clamp(-4,4)*g_).sum(1)/g_.sum() if ws else 0)+ec*s_[:,-1].clamp(-4,3)
                r=rang(Pn)
                if best is None or r>best[0]:best=(r,k,lam,ec,b,ms,sd,(W_/sa).T,-(ma/sa),Pn)
        print('Block',k,'bisher bester Rang %.2f'%best[0],best[1:4],flush=True)
    r,k,lam,ec,b,ms,sd,W_,B_,Pn=best;U=torch.load('urteil.pt',weights_only=False);U['f' if FU else 'h']=dict(k=k,b=b,m=ms,s=sd,W=W_,B=B_,w=wl,max=4.,echt=ec);torch.save(U,'urteil_neu.pt' if WAS=='haupt' else 'urteil_neu_f.pt');np.savez(f'/tmp/ulw_{WAS}.npz',neu=Pn.numpy(),lehrer=O.numpy());print('FERTIG',WAS,len(wl),'Woerter',round(time.time()-t0),flush=True)
