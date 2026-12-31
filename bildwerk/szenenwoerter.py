# Umgebungswoerter (Wiese, Schnee, Strasse, Nacht ...) fuer Objektfotos nachtragen: lineare Leser auf DINO-Merkmalen, gelernt an den beschriebenen Landschaftsfotos (nur Beschriftung, nicht im Produkt)
import sys;sys.path.insert(0,'gpu');import pickle,numpy as np,torch;from voc import V,I;torch.set_num_threads(2)
W='grass meadow field forest tree mountain lake river ocean beach desert sand snow winter rock night sunset street road city garden sky room table autumn water'.split();W=[w for w in W if w in I]
T,Q=pickle.load(open('gpu/daten/alle.pkl','rb'));Q=np.array(Q);M=np.load('oi/cls_pr.npy',mmap_mode='r');IX=np.load('oi/ix_pr.npy');print(M.shape,len(T),{int(q):int((Q==q).sum()) for q in np.unique(Q)})
g=np.arange(len(IX))
R=np.random.default_rng(1);g=R.permutation(g);X=torch.from_numpy(np.array(M[np.sort(g)],np.float32));g=np.sort(g);X=torch.nn.functional.normalize(X,dim=1)*8;Y=torch.zeros(len(g),len(W))
ix={I[w]:k for k,w in enumerate(W)}
for a,i in enumerate(g):
    for t in T[IX[i]]:
        if t in ix:Y[a,ix[t]]=1
p=torch.randperm(len(g));tr,te=p[:-9000],p[-9000:];L=torch.nn.Linear(384,len(W));o=torch.optim.AdamW(L.parameters(),4e-3,weight_decay=1e-3)
for e in range(14):
    for b in tr[torch.randperm(len(tr))].split(2048):o.zero_grad();torch.nn.functional.binary_cross_entropy_with_logits(L(X[b]),Y[b]).backward();o.step()
with torch.no_grad():P=torch.sigmoid(L(X[te])).numpy()
Yt=Y[te].numpy();S={}
for k,w in enumerate(W):
    for s in np.arange(.3,.96,.03):
        m=P[:,k]>s
        if m.sum()<15:break
        if Yt[m,k].mean()>=.62:S[w]=float(s);break
    if w in S:m=P[:,k]>S[w];print(w,round(S[w],2),'genau',round(Yt[m,k].mean(),2),'gefunden',round(m[Yt[:,k]>0].mean(),2),end=' | ')
pickle.dump(dict(W=W,S=S,w=L.weight.detach().numpy(),b=L.bias.detach().numpy()),open('oi/szenen.pkl','wb'))

# auf die Bibliothek anwenden
import cv2;sys.path.insert(0,'/home/claude/dino');from lade import dino;m=dino().eval();mu=torch.tensor([.485,.456,.406])[None,:,None,None];sd=torch.tensor([.229,.224,.225])[None,:,None,None];N=pickle.load(open('oi/vorlagen256.pkl','rb'));K=np.load('oi/neu_me.npy',mmap_mode='r');D=pickle.load(open('oi/hoch.pkl','rb'));J=[k for k,q in enumerate(N) if q[4]>=10**7 or q[4] in D];X=np.zeros((len(J),384),np.float32);alt=[(a,D[N[k][4]]) for a,k in enumerate(J) if N[k][4]<10**7]
for a,k in enumerate(J):
    if N[k][4]>=10**7:X[a]=K[N[k][4]-10**7]
torch.set_grad_enabled(False)
for j in range(0,len(alt),64):
    c=alt[j:j+64];x=torch.from_numpy(np.stack([cv2.resize(cv2.imdecode(np.frombuffer(b,np.uint8),1),(112,112),interpolation=cv2.INTER_AREA)[...,::-1] for _,b in c])).permute(0,3,1,2).float()/255
    with torch.autocast('cpu',torch.bfloat16):h=m.forward_features((x-mu)/sd)['x_norm_clstoken']
    X[[a for a,_ in c]]=h.float().numpy()
P=torch.sigmoid(L(torch.nn.functional.normalize(torch.from_numpy(X),dim=1)*8)).numpy();import collections;Z=collections.Counter();n=0
for a,k in enumerate(J):
    t=[int(x) for x in N[k][0]];z=sorted(((P[a,c],w) for c,w in enumerate(W) if w in S and P[a,c]>S[w] and I[w] not in t),reverse=True)[:4]
    if z:t+=[I[w] for _,w in z];n+=1;Z.update(w for _,w in z);N[k]=(t,)+tuple(N[k][1:])
pickle.dump(N,open('oi/vorlagen256.pkl','wb'));print();print(len(J),n,Z)
