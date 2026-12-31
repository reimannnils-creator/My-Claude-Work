"""Zweite Pruefung: ist das genannte Motiv im Bild klar erkennbar? Netz ueber die Merkmale, dreifach ueberkreuz. Ergebnis gpu/daten/klar_p.npz: s = log-Wahrscheinlichkeit des eigenen Motivs"""
import sys;sys.path.insert(0,'gpu');import numpy as np,torch,time;from voc import V
torch.set_num_threads(2);q=dict(np.load('gpu/daten/klar_p.npz'));h=q['haupt'];n=len(h);me=np.load('gpu/daten/me.npy',mmap_mode='r')[0];yy,xx=np.mgrid[:8,:8]-3.5;g=np.exp(-(yy**2+xx**2)/8).ravel().astype(np.float32);g/=g.sum();t0=time.time()
F=np.empty((n,64*4),np.float32);r=(~((abs(yy)<2.6)&(abs(xx)<2.6))).ravel()
for i in range(0,n,20000):
    x=me[i:i+20000].astype(np.float32)/127;F[i:i+20000]=np.concatenate([(x*g[None,:,None]).sum(1),x[:,r].mean(1),x.max(1),x.min(1)],1)
F-=F.mean(0);F/=F.std(0)+1e-6;F=torch.from_numpy(F);c=np.bincount(h,minlength=len(V));w=np.maximum(c[h],1.)**-.6;Y=torch.from_numpy(h.astype(np.int64));S=np.zeros(n,np.float32);T1=np.zeros(n,bool);R=np.random.default_rng(0)
for f in range(3):
    te=np.arange(n)%3==f;tr=np.flatnonzero(~te);cw=np.cumsum(w[tr]);m=torch.nn.Sequential(torch.nn.Linear(256,768),torch.nn.SiLU(),torch.nn.Dropout(.3),torch.nn.Linear(768,len(V)));o=torch.optim.AdamW(m.parameters(),2e-3,weight_decay=.05);N=5000
    for s in range(N):
        o.param_groups[0]['lr']=2e-3*(1-s/N)+2e-5;j=tr[np.searchsorted(cw,R.random(512)*cw[-1])];l=torch.nn.functional.cross_entropy(m(F[j]),Y[j],label_smoothing=.05);o.zero_grad();l.backward();o.step()
    m.eval()
    with torch.no_grad():
        for k in np.array_split(np.flatnonzero(te),20):p=m(F[k]).log_softmax(-1);S[k]=p[range(len(k)),Y[k]].numpy();T1[k]=(p.argmax(-1)==Y[k]).numpy()
    print(f,'Fehler',round(l.item(),3),'richtig',T1[te].mean(),round(time.time()-t0),'s',flush=True)
q['s']=S;q['t1']=T1;np.savez('gpu/daten/klar_p.npz',**q)
