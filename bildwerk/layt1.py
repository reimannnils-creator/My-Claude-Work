from layt import *;from voc import V,I
m=netz('gpu/stand/haupt.pt');print(m.b[0].__class__ if hasattr(m,'b') else '',flush=True)
T=pickle.load(open('gpu/daten/tok.pkl','rb'));F=np.load('gpu/daten/flaechen.npy',mmap_mode='r');R=np.random.default_rng(5);J=[]
for k in('elephant','horse','lion','owl','zebra','deer','bear','duck'):
    c=[i for i,t in enumerate(T) if I[k] in t and len(t)>2];J.append(c[int(R.integers(len(c)))])
Z=torch.from_numpy(np.stack([F[j] for j in J])).float()/30;W=[pad(T[j]) for j in J];FM=I['flaechenmodus'];print([' '.join(V[x] for x in T[j]) for j in J])
Lf=[pad([FM]+list(T[j])) for j in J];U=[pad([])]*8;UF=[pad([FM])]*8
O=[dec(Z),dec(male(m,W,U,1,None,1.)),dec(male(m,W,U,1,Z,.62)),dec(male(m,W,U,1,Z,.75)),dec(male(m,W,U,1,Z,.85))]
z=male(m,Lf,UF,2,Z,.7,n=16);O+=[dec(z),dec(male(m,W,U,1,z,.7))]
cv2.imwrite('/tmp/lay.png',np.vstack([np.hstack(list(o)) for o in O])[...,::-1])
