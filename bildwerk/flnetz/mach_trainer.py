"""Baut aus gpu/diff_gpu.py den Trainer des Flaechen-Netzes (gpu/fl_gpu.py): gleiche Rechenwege, aber
- Daten: fl_z.npy (Farbflaechen statt Fotos, normal + gespiegelt), fl_me.npy, fl_t.npy, fl_h.npy
- Wortschatz: 425 bekannte Woerter + Zusatzwoerter (flnetz/worte_neu.json)
- Jedes Motiv kommt aehnlich oft dran (Wurzel-Ausgleich), kein Foto traegt mehr als sein Anteil
"""
import re
s=open('gpu/diff_gpu.py').read()
def er(a,b,n=1):
    global s
    assert s.count(a)>=1,a[:90];s=s.replace(a,b) if n==0 else s.replace(a,b,n)
er("from voc import V,I,M,NM,ANI,OBJ,GR,NEU0,cap2","from voc import V,I,M,NM,ANI,OBJ,GR,NEU0,cap2\nimport json as _j;NW=_j.load(open(os.path.join(H,'worte_neu.json')));V=list(V)+NW;I=dict(I,**{w:425+n for n,w in enumerate(NW)});OBJ=set(OBJ)|{425+n for n in range(len(NW))}")
er("if NAME=='haupt':\n","""if NAME=='flaechen':
    Z=torch.from_numpy(np.load(D_+'fl_z.npy')).to(dev);ME=torch.from_numpy(np.load(D_+'fl_me.npy')).to(dev);T=torch.from_numpy(np.load(D_+'fl_t.npy').astype(np.int64)).to(dev);h_=np.load(D_+'fl_h.npy');n_=len(ME);c_=np.bincount(h_,minlength=len(V));g_=(c_[h_].astype(float))**-.6
    for u in 'dog cat car lion tiger horse castle mountain lake ocean beach forest sunset city cup pizza flower tree house airplane boat bird parrot owl eagle rabbit bear wolf elephant phone laptop watch train bus motorcycle bicycle waterfall desert road rose tulip sunflower sailboat snowman excavator'.split():
        if u in I:g_[h_==I[u]]*=1.6
    ME=torch.cat([ME,ME.view(-1,8,8,64).flip(2).reshape(-1,64,64)]);T=torch.cat([T,T]);W=torch.tensor(np.cumsum(np.concatenate([g_,g_])),device=dev,dtype=torch.double);N=len(Z);print(n_,'Flaechenbilder, doppelt durch Spiegelung,',(c_>0).sum(),'Motive',flush=True)
elif NAME=='haupt':
""")
er("q=json.load(open(H+'/worte.json'))['probe_'+NAME];PW=[a[0] for a in q];PU=[a[1] for a in q]","""
PW=[wt(p) for p in ('car red road','dog meadow grass','castle meadow sky','mountain lake sky','tiger','parrot','cup coffee table','city night','sailboat boat ocean','rose red flower','excavator truck','snowman snow','elephant','owl','laptop table','lighthouse ocean sky')];PU=[[0]*16 for _ in PW]""")
er("F_=NAME=='fuchs';","F_=False;")
er("NAME+'_start.pt'","'haupt_start.pt'")
open('gpu/fl_gpu.py','w').write(s);print('gpu/fl_gpu.py',len(s))
