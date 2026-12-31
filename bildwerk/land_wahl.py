"""Scharfe Landschafts-Vorlagen fuer Evara aus den gemeinfreien 512er Fotos (Sammlung megalith-10m, data/hi512.npy). -> oi/land.pkl [(Woerter, Nummer, Hauptwort)]"""
import sys;sys.path[:0]=['gpu','/home/claude/dino'];import numpy as np,torch,torch.nn.functional as F,pickle,cv2,time;from voc import V,I,ANI;from lade import dino
torch.set_num_threads(2);H=np.load('data/hi512.npy',mmap_mode='r');T=pickle.load(open('data/hitok.pkl','rb'));WO='waterfall sunset sunrise desert dune snow mountain lake beach forest ocean river field canyon coast cliff meadow valley autumn fog cloud island night rainbow'.split();S={I[w] for w in WO if w in I};M=[i for i in range(len(T)) if set(T[i])&S and not set(T[i])&set(ANI)];print(len(M),flush=True)
DN=dino().eval();M_,S_=[torch.tensor(q)[None,:,None,None] for q in([.485,.456,.406],[.229,.224,.225])];X=[];Q=[];t0=time.time()
with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):
    for a in range(0,len(M),32):
        k=[cv2.resize(np.array(H[i]),(168,168),interpolation=cv2.INTER_AREA) for i in M[a:a+32]]
        for i,z in zip(M[a:a+32],k):g=cv2.cvtColor(cv2.resize(np.array(H[i]),(256,256),interpolation=cv2.INTER_AREA),cv2.COLOR_RGB2GRAY);h=cv2.cvtColor(z,cv2.COLOR_RGB2HSV);Q.append((cv2.Laplacian(g,cv2.CV_32F).var(),h[...,1].mean(),h[...,2].mean(),np.abs(z[...,0].astype(int)-z[...,2]).mean()))
        X.append(DN.forward_features((torch.from_numpy(np.stack(k)).permute(0,3,1,2).float()/255-M_)/S_)['x_norm_clstoken'].float())
X=torch.cat(X);Q=np.array(Q);print('Merkmale',round(time.time()-t0),flush=True);X=F.normalize(X-X.mean(0),dim=-1);W=sorted(S);C=torch.stack([F.normalize(X[torch.tensor([w in T[i] for i in M])].mean(0),dim=0) for w in W])
for _ in range(2):      # Mittelpunkte nur aus den typischsten Bildern
    P=X@C.T;C=torch.stack([F.normalize(X[torch.where(torch.tensor([w in T[i] for i in M]),P[:,n],-9.).topk(min(60,max(5,sum(w in T[i] for i in M)//3)))[1]].mean(0),dim=0) for n,w in enumerate(W)])
P=(X@C.T).numpy();O=[];hat=set()
for n,w in enumerate(W):
    s=np.where([w in T[i] for i in M],P[:,n]+.12*np.clip(Q[:,1]/90,0,1)+.05*np.clip(np.log(Q[:,0]+1)/7,0,1),-9);s[(Q[:,3]<6)|(Q[:,2]<45)&(V[w]!='night')|(Q[:,0]<40)]=-9;c=0
    for j in np.argsort(-s):
        if s[j]<-1 or c>=30:break
        if j in hat:continue
        hat.add(j);c+=1;O.append(([w]+[t for t in T[M[j]] if t!=w][:9],M[j],w))
pickle.dump(O,open('oi/land_roh.pkl','wb'));print(len(O),{V[w]:sum(o[2]==w for o in O) for w in W})
z=[]
for n,(t,i,w) in enumerate(O):a=cv2.resize(np.array(H[i]),(110,110),interpolation=cv2.INTER_AREA);cv2.putText(a,str(n),(2,12),0,.42,(255,255,0),1,cv2.LINE_AA);z.append(a)
while len(z)%20:z.append(z[0]*0)
for b in range(0,len(z),320):cv2.imwrite(f'/tmp/land{b//320}.jpg',np.vstack([np.hstack(z[k:k+20]) for k in range(b,min(b+320,len(z)),20)])[...,::-1],[1,86])
