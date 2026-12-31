# Guete-Kopf: lernt aus eigenen Bildern, wie nah ein Bild an echten Fotos liegt (Massstab DINO nur beim Lernen, im Produkt steckt nur die eigene Gewichtszeile)
import sys;sys.argv=['x','1'];from mess import *;from urteil2 import punkte,mk;import glob
torch.set_grad_enabled(False);U=torch.load('urteil.pt',weights_only=False);D_=torch.load('/tmp/uv.pt',weights_only=False);KE=np.load('/tmp/KE.npy')
def bild(z):return np.concatenate([dec(torch.from_numpy(z[i:i+40].astype(np.float32))) for i in range(0,len(z),40)])
def me(z):x=bild(z);return np.concatenate([merk(x[i:i+100]) for i in range(0,len(x),100)])
nf=lambda K:np.sort(K@KE.T,1)[:,::-1][:,:8].mean(1)
kr=[set(T[i]) for i in ixr];JW={}
def nw(K,H):
    o=[]
    for a,h in enumerate(H):
        if h not in JW:JW[h]=np.array([b for b,s in enumerate(kr) if h in s][:4000],int)
        o.append(np.sort(KR[JW[h]]@K[a])[::-1][:8].mean() if len(JW[h])>30 else np.nan)
    return np.array(o)
def ridge(X,y,l):
    m,s=X.mean(0),X.std(0)+1e-4;Z=(X-m)/s;b=y.mean();A=Z.T@Z+l*len(Z)*torch.eye(Z.shape[1]);w=torch.linalg.solve(A,Z.T@(y-b));return m,s,w,b
def test(n,p,G,N_=(3,6)):
    n=n.reshape(-1,6);p=p.reshape(-1,6);return ' '.join('%.4f'%np.nanmean([n[a,j:j+N][p[a,j:j+N].argmax()] for a in range(len(n)) for j in range(0,6,N)]) for N in N_)
m=netz4('gpu/stand/fuchs.pt');g=[np.load(p) for p in sorted(glob.glob('oi/ur_f[0-9].npz'))];z=np.concatenate([q['z'] for q in g]);Xf=mk(m,z,[I['fuchszahl']]);yf=torch.from_numpy(nf(me(z)).astype(np.float32));fv=np.load('oi/ur_fv.npz');nv=nf(me(fv['z']));Xv=D_['Xw'];print('Fuchs Zufall %.4f'%nv.mean(),'oben',np.sort(nv.reshape(-1,6),1)[:,-1].mean())
m=netz4('gpu/stand/haupt.pt');g=[np.load(p) for p in sorted(glob.glob('oi/ur_h[0-9].npz'))];z=np.concatenate([q['z'] for q in g]);w=np.concatenate([q['w'] for q in g]);Xh=mk(m,z);yh=nw(me(z),[int(a[0]) for a in w]);hv=np.load('oi/ur_hv.npz');Kv=me(hv['z']);nh=nw(Kv,[int(a[0]) for a in hv['w']]);H=[int(a[0]) for a in hv['w']];S=Kv@LW.T*19.6+LB;gh=np.array([S[a,C.index(h)]>gr[C.index(h)] if h in C else np.nan for a,h in enumerate(H)],float)
ok=np.isfinite(yh);Xh=Xh[torch.from_numpy(ok)];wh=w[ok][:,0];yh=yh[ok];mw={h:yh[wh==h].mean() for h in set(wh)};c={h:(wh==h).sum() for h in mw};yr=torch.from_numpy(np.array([v-(mw[h]*c[h]+yh.mean()*2)/(c[h]+2) for v,h in zip(yh,wh)]).astype(np.float32))
np.savez('/tmp/u5.npz',Xf=Xf.numpy(),yf=yf.numpy(),nv=nv,Xh=Xh.numpy(),yr=yr.numpy(),nh=nh,gh=gh)
print('alles Zufall %.4f erkannt %.3f'%(np.nanmean(nh),np.nanmean(gh)))
for bl in((0,),(1,),(2,),(0,1,2)):
    f=lambda X:torch.cat([X[:,b] for b in bl],1).float()
    for l in(.1,.5,2,8):
        a=ridge(f(Xf),yf,l);p=((f(Xv)-a[0])/a[1]@a[2]).numpy();b=ridge(f(Xh),yr,l);q=((f(D_['Xv'])-b[0])/b[1]@b[2]).numpy();q2=q/q.std()+punkte(U['h'],D_['Xv'],hv['w'],0,1.5)
        print(bl,l,'Fuchs',test(nv,p,0),'r %.2f'%np.corrcoef(p,nv)[0,1],'| alles',test(nh,q,0),'erkannt',test(gh,q,0),'| mit Worten',test(nh,q2,0),'erkannt',test(gh,q2,0),flush=True)
