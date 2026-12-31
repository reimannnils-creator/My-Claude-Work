"""Pruefer nach neuem Training anpassen. python3 urteil_neu.py fuchs|haupt   (echte Bilder gegen eigene, Woerter aus denselben Beschriftungen) -> urteil.pt"""
import sys,time,os;WAS=sys.argv[1];sys.argv=['x','1'];from urteil2 import *;import foxgpu as X_
@torch.no_grad()
def mal(m,W,U,g,gw,aus,seed0,n=18,BS=16):
    o=[];t=time.time()
    for i in range(0,len(W),BS):o.append(male(m,W[i:i+BS],U[i:i+BS],seed0+i,g=g,gw=gw,aus=aus,n=n,sh=1.4 if WAS=='fuchs' else 1.8).numpy());print(i,round(time.time()-t),flush=True) if i%(BS*15)==0 else None
    return np.concatenate(o)
mk=torch.no_grad()(mk);U=torch.load('urteil.pt',weights_only=False);R=np.random.default_rng(5);t0=time.time()
if WAS=='fuchs':
    D='/tmp/ft/daten/';Z=np.load(D+'fz.npy').astype(np.float32)/28.;T=np.load(D+'ft.npy');w=np.load(D+'fw.npy');f=netz4('gpu/stand/fuchs.pt');j=R.choice(len(T),720,p=w/w.sum());z=mal(f,[pad([x for x in T[i] if x]) for i in j],[pad([NF])]*len(j),3.5,.5,4,100);np.savez('oi/ur_fneu.npz',z=z,w=T[j]);X=mk(f,Z,[NF]);Xf=mk(f,z,[NF]);h=koepfe(X,[list(x) for x in T],Xf,X[torch.from_numpy(R.permutation(len(X))[:3000])],'fuchs',40);h['echt']=1.5;U['f']=h
else:
    T=pickle.load(open('gpu/daten/worte.pkl','rb'));m=netz4('gpu/stand/haupt.pt');Q=np.load('gpu/daten/z.npy',mmap_mode='r')[0];ix=np.load('gpu/daten/klar.npz')['ix'] if os.path.exists('gpu/daten/klar.npz') else None
    if ix is None:
        le=np.load('oi/ix_le.npy');NT=set(ANI)|set(OBJ);an=np.array([i for i in range(len(T)) if len(T[i])>1 and not set(T[i])&NT]);ix=np.unique(np.concatenate([R.permutation(le)[:30000],R.permutation(an)[:20000]]))
    ix=np.sort(R.permutation(ix)[:30000]);X=torch.cat([mk(m,Q[np.sort(ix[a:a+4000])].astype(np.float32)/28.).half() for a in range(0,len(ix),4000)]);print('Merkmale',round(time.time()-t0),flush=True)
    j=R.permutation(ix)[:1100];z=mal(m,[pad(list(T[i])[:int(R.integers(2,8))]) for i in j],[pad([])]*len(j),8.,0.,3,900);np.savez('oi/ur_hneu.npz',z=z,j=j);Xf=mk(m,z);h=koepfe(X.float(),[T[i] for i in ix],Xf,X[torch.from_numpy(R.permutation(len(X))[:3500])].float(),'alles',120);h['echt']=1.;U['h']=h
torch.save(U,'urteil.pt');print('FERTIG',len(h['w']),'Woerter, Block',h['k'],round(time.time()-t0),'s')
