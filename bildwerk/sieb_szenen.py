# Landschafts- und Stadtvorlagen: Hauptwort vom eigenen Pruefer am echten Foto bestaetigen lassen, unpassende streichen
import sys;sys.argv=['x','1'];from urteil import *
torch.set_grad_enabled(False);U=torch.load('urteil.pt',weights_only=False)['h'];X=torch.from_numpy(np.load('/tmp/uX.npy',mmap_mode='r')[:,U['b']].astype(np.float32));ix=np.load('/tmp/uix.npy');po={int(i):a for a,i in enumerate(ix)};L=pickle.load(open('oi/vorlagen.pkl','rb'));mi=np.load('oi/vorlagen_mi.npy');S=((X-U['m'])/U['s'])@U['W'].T+U['B'];S=S.numpy();wp={w:a for a,w in enumerate(U['w'])};mitt=S.mean(0);sd=S.std(0);NT=(set(ANI)|set(OBJ))-{I['animal']}
G={};N=[];M_=[];weg=0
for a,q in enumerate(L):G.setdefault(q[0][0] if q[0] else 0,[]).append(a)
AUSW={I[w] for w in 'printer burger hedgehog'.split() if w in I}
for k,A in G.items():
    if k in NT or k not in wp:
        N+=[L[a] for a in A];M_+=[mi[a] for a in A];continue
    c=wp[k];s=np.array([S[po[L[a][4]],c] for a in A]);o=np.argsort(-s);b=[A[i] for i in o if s[i]>.15] ;b=b if len(b)>=4 else [A[i] for i in o[:4]]
    weg+=len(A)-len(b);N+=[L[a] for a in b];M_+=[mi[a] for a in b]
print(len(L),'->',len(N),'gestrichen',weg);pickle.dump(N,open('oi/vorlagen_s.pkl','wb'));np.save('oi/vorlagen_s_mi.npy',np.stack(M_))
def blatt(w,n=24):
    k=I[w];r=[cv2.resize(M_[a],(80,80)) for a in range(len(N)) if N[a][0] and N[a][0][0]==k][:n];return np.hstack(r+[np.zeros((80,80,3),np.uint8)]*(n-len(r)))
W=[w for w in 'castle church house building skyscraper skyline city street village bridge lighthouse harbor mountain lake river sea beach forest desert waterfall flower tree sunset garden livingroom kitchen'.split() if w in I];print(W)
cv2.imwrite('/tmp/sc.jpg',np.vstack([blatt(w) for w in W])[...,::-1],[1,90])
