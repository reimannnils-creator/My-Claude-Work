"""Klare Fotos fuer die allgemeine Diffusion: lernt aus den 8.072 geprueften Vorlagen, wie ein klares Motivfoto aussieht (Merkmale me.npy), bewertet damit alle 312.911 und behaelt je Motiv die besten. -> gpu/daten/klar.npz (ix, p)"""
import sys;sys.path.insert(0,'gpu');import pickle,numpy as np,torch,time;from voc import V,I,ANI,OBJ,GR,NEU0
torch.set_num_threads(2);t0=time.time()
T_,QL=pickle.load(open('gpu/daten/alle.pkl','rb'));T_=pickle.load(open('gpu/daten/worte.pkl','rb'));QL=np.asarray(QL);n=len(T_)
me=np.load('gpu/daten/me.npy',mmap_mode='r')[0];rand=np.ones((8,8),bool);rand[2:6,2:6]=False;rand=rand.ravel()
F=np.empty((n,64*4),np.float32)
for i in range(0,n,20000):
    x=me[i:i+20000].astype(np.float32)/127;a=x[:,rand].mean(1);b=x[:,~rand].mean(1);F[i:i+20000]=np.concatenate([a,b,x.std(1),np.abs(a-b)],1)
print('Merkmale',round(time.time()-t0),'s',flush=True)
L=pickle.load(open('oi/vorlagen256.pkl','rb'));pos=np.array(sorted({q[4] for q in L if q[4]<n}));y=np.zeros(n,np.float32);y[pos]=1
F=(F-F.mean(0))/(F.std(0)+1e-6);R=np.random.default_rng(0);P=np.zeros(n,np.float32)
haupt=[next((w for w in q if w in ANI or w in OBJ),q[0] if len(q) else 0) for q in T_];haupt=np.array(haupt)
F=torch.from_numpy(F)
for f in range(3):           # drei Teile, jedes Bild wird nur von Netzen bewertet, die es nicht gesehen haben
    te=np.arange(n)%3==f;tr=np.flatnonzero(~te);p_=tr[y[tr]>0];c=np.bincount(haupt[p_],minlength=len(V));neg=tr[y[tr]==0];wn=c[haupt[neg]]+.3;wn=wn/wn.sum()
    m=torch.nn.Sequential(torch.nn.Linear(256,96),torch.nn.SiLU(),torch.nn.Dropout(.3),torch.nn.Linear(96,1));o=torch.optim.AdamW(m.parameters(),2e-3,weight_decay=.05)
    for s in range(2500):
        j=np.concatenate([R.choice(p_,256),R.choice(neg,256,p=wn)]);l=torch.nn.functional.binary_cross_entropy_with_logits(m(F[j])[:,0],torch.from_numpy(y[j]));o.zero_grad();l.backward();o.step()
    m.eval()
    with torch.no_grad():P[te]=m(F[np.flatnonzero(te)])[:,0].numpy()
    print(f,'Fehler',float(l),'Mittel geprueft',P[te&(y>0)].mean(),'Rest',P[te&(y==0)].mean(),flush=True)
np.savez('gpu/daten/klar_p.npz',p=P,y=y,haupt=haupt,ql=QL);print(np.bincount(QL),'geprueft je QL',np.bincount(QL[pos]))
c=np.bincount(haupt,minlength=len(V));print(sorted([(int(c[i]),V[i]) for i in range(len(V)) if c[i]>0],reverse=True)[:150])
