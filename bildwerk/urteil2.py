# Koepfe des eigenen Pruefers lernen: Woerter (welches Motiv, welche Farbe, welcher Ort) und "echtes Foto oder selbst gemalt" -> urteil.pt
import sys;from urteil import *;import glob
import foxgpu as X_
torch.set_grad_enabled(True);NF=I['fuchszahl'];U_='oi/ur_'
def mk(m,z,leer=()):
    global TZ
    o=[]
    for i in range(0,len(z),200):
        zz=torch.from_numpy(z[i:i+200].astype(np.float32));H={};hs=[m.b[k].register_forward_hook(lambda _,a,o_,k=k:H.__setitem__(k,o_[:,:64].float())) for k in BL];e=torch.randn(zz.shape,generator=torch.Generator().manual_seed(i))
        with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):m(zz*(1-TZ)+e*TZ,torch.full((len(zz),),TZ),torch.tensor([pad(leer)]*len(zz)))
        for h in hs:h.remove()
        o.append(torch.stack([torch.cat([H[k].mean(1),H[k].amax(1)],1) for k in BL],1))
    return torch.cat(o)
def lern(X,Y,S=1500,lr=3e-3,wd=.05,bs=2048,maske=None):
    L=torch.nn.Linear(X.shape[1],Y.shape[1]);torch.nn.init.zeros_(L.weight);pw=((len(Y)-Y.sum(0))/Y.sum(0).clamp(min=1)).clamp(1,20);o=torch.optim.AdamW(L.parameters(),lr,weight_decay=wd)
    for k in range(S):
        for g in o.param_groups:g['lr']=lr*(1-k/S)
        j=torch.randint(0,len(X),(min(bs,len(X)),));l=F.binary_cross_entropy_with_logits(L(X[j]),Y[j],pos_weight=pw);o.zero_grad();l.backward();o.step()
    return L.weight.detach(),L.bias.detach()
def auc(s,y):
    r=s.argsort().argsort().float();n1=y.sum();n0=len(y)-n1;return ((r[y>0].sum()-n1*(n1-1)/2)/(n1*n0)).item() if n1>0 and n0>0 else np.nan
def koepfe(X,T,Xf,Xe,name,mind,nur=None):
    N=len(X);cnt=np.bincount(np.concatenate([np.unique(np.array(t,int)) for t in T if len(t)]),minlength=len(V));w=[int(i) for i in np.where(cnt>=mind)[0] if i not in(0,NF)];pos={a:b for b,a in enumerate(w)};Y=torch.zeros(N,len(w))
    for a,t in enumerate(T):
        for i in t:
            if i in pos:Y[a,pos[i]]=1
    R=torch.randperm(N,generator=torch.Generator().manual_seed(1));te,tr=R[:N//8],R[N//8:];best=None
    for b,k in enumerate(BL):
        if nur not in(None,k):continue
        x=X[:,b].float();mu,sd=x[tr].mean(0),x[tr].std(0)+1e-4;x=(x-mu)/sd;W,B=lern(x[tr],Y[tr]);S=x[te]@W.T+B;a=np.nanmean([auc(S[:,q],Y[te][:,q]) for q in range(len(w))]);f=(Xf[:,b].float()-mu)/sd;e=(Xe[:,b].float()-mu)/sd;q=torch.cat([f,e]);y=torch.cat([torch.zeros(len(f)),torch.ones(len(e))])[:,None];r=torch.randperm(len(q),generator=torch.Generator().manual_seed(2));t_,v_=r[len(q)//5:],r[:len(q)//5];We,Be=lern(q[t_],y[t_],600,1e-3,.3,512);ae=auc((q[v_]@We.T+Be)[:,0],y[v_][:,0]);print(name,'Block',k,'Woerter AUC %.4f'%a,'echt/gemalt AUC %.4f'%ae,flush=True)
        if best is None or a>best[0]:best=(a,k,mu,sd,W,B,We,Be,S,Y[te],x[tr],Y[tr],b,(q@We.T+Be)[:,0],y[:,0])
    a,k,mu,sd,W,B,We,Be,S,Yt,xt,yt,b,qe,ye=best;S=xt@W.T+B;gr=torch.stack([torch.quantile(S[yt[:,q]>0,q],.1) for q in range(len(w))]);st=S.std(0);W=W/st[:,None];B=(B-gr)/st;se=qe[ye<1].std();We=We/se;Be=(Be-qe[ye<1].mean())/se
    return dict(k=k,b=b,w=w,m=mu,s=sd,W=torch.cat([W,We]),B=torch.cat([B,Be]),auc=a)
def punkte(h,X,T,echt,mx=1.5):
    x=(X[:,h['b']].float()-h['m'])/h['s'];S=x@h['W'].T+h['B'];p={a:b for b,a in enumerate(h['w'])};o=[]
    for a,t in enumerate(T):
        q=g=0
        for i in set(int(i) for i in t)-{0}:
            if i in p:g_=1. if i in ANI or i in OBJ or i in MOT else .35;q+=g_*float(S[a,p[i]].clamp(-4,mx));g+=g_
        o.append((q/g if g else 0)+echt*float(S[a,-1].clamp(-4,3)))
    return np.array(o)
if __name__=='__main__':
    T=pickle.load(open('gpu/daten/worte.pkl','rb'));X=torch.from_numpy(np.load('/tmp/uX.npy').astype(np.float32));ix=np.load('/tmp/uix.npy');m=netz4('gpu/stand/haupt.pt');Z=np.load('gpu/daten/z.npy',mmap_mode='r')[0]
    G=[np.load(f) for f in sorted(glob.glob(U_+'h[0-9].npz'))];Xf=mk(m,np.concatenate([g['z'] for g in G]));j=np.concatenate([g['j'] for g in G]);Xe=mk(m,Z[np.sort(j)]/28.);hv=np.load(U_+'hv.npz');Xv=mk(m,hv['z']);h=koepfe(X,[T[i] for i in ix],Xf,Xe,'alles',120)
    f=netz4('gpu/stand/fuchs.pt');fe=np.load(U_+'fe.npz');ok=(fe['w']!=FM).all(1);G=[np.load(p) for p in sorted(glob.glob(U_+'f[0-9].npz'))];Fe=mk(f,fe['z'][ok],[NF]);Ff=mk(f,np.concatenate([g['z'] for g in G]),[NF]);fv=np.load(U_+'fv.npz');Xw=mk(f,fv['z'],[NF]);hf=koepfe(Fe,[list(w) for w in fe['w'][ok]],Ff,Fe,'fuchs',60)
    torch.save(dict(h=h,f=hf),'urteil.pt');torch.save(dict(Xv=Xv,wv=hv['w'],Xw=Xw,ww=fv['w']),'/tmp/uv.pt');print('FERTIG',len(h['w']),len(hf['w']))
