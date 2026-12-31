# Farbvorlagen nach dem Probemalen ordnen (beste zuerst) und die schwaechsten je Motiv streichen
import numpy as np,pickle,cv2,sys;sys.path.insert(0,'gpu');from voc import *
z=np.load('oi/sieb.npz');e,mi,ids=z['e'],z['mi'],z['ids'];L=pickle.load(open('oi/vorlagen_vor_sieb.pkl','rb'));assert [q[4] for q in L]==list(ids)
AUS=set(int(x) for x in open('oi/aus_ids.txt').read().split());G={}
for a,q in enumerate(L):
    if q[4] in AUS:continue
    G.setdefault(q[0][0] if q[0] else 0,[]).append(a)
nz=lambda v:(v-np.nanmean(v))/(np.nanstd(v)+1e-6) if np.isfinite(v).any() else np.zeros_like(v)
N=[];MI=[];weg=0
for k,A in G.items():
    A=np.array(A);s=np.nan_to_num(nz(e[A,0]))+.6*np.nan_to_num(nz(e[A,3]))-.25*np.nan_to_num(np.minimum(e[A,1],8))
    o=np.argsort(-s);n=max(min(10,len(A)),int(np.ceil(len(A)*.8)));weg+=len(A)-n;A=A[o[:n]];N+= [L[a] for a in A];MI+=list(mi[A])
pickle.dump(N,open('oi/vorlagen.pkl','wb'));np.save('oi/vorlagen_mi.npy',np.stack(MI));print(len(L),'->',len(N),'gestrichen',weg)
