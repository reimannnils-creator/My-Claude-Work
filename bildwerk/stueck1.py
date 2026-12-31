# Freigestellte Motive bewerten: typisch fuer die Klasse (DINO, nur zum Aussuchen), scharf, gross genug -> oi/teile_wahl.pkl
import pickle,collections,cv2,numpy as np,torch;from oiwahl import KL
R=pickle.load(open('oi/teile_roh.pkl','rb'));S2=pickle.load(open('oi/schutz2.pkl','rb'));R=[r for r in R if r[1] not in S2]
import sys;sys.path.insert(0,'/home/claude/dino');from lade import dino;D=dino().eval();MW,ST=torch.tensor([.485,.456,.406]).view(1,3,1,1),torch.tensor([.229,.224,.225]).view(1,3,1,1);X=[]
def bild(r):
    a=cv2.imdecode(np.frombuffer(r[3],np.uint8),1)[...,::-1];m=cv2.imdecode(np.frombuffer(r[4],np.uint8),0)[...,None]/255.;return cv2.resize((a*m+128*(1-m)).astype(np.uint8),(168,168),interpolation=cv2.INTER_AREA)
with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):
    for i in range(0,len(R),32):x=torch.from_numpy(np.stack([bild(r) for r in R[i:i+32]])).permute(0,3,1,2).float()/255;X.append(F_:=torch.nn.functional.normalize(D.forward_features((x-MW)/ST)['x_norm_clstoken'].float(),dim=1))
X=torch.cat(X).numpy();G=collections.defaultdict(list);[G[r[0]].append(i) for i,r in enumerate(R)];O={}
for k,L in G.items():
    c=X[L].mean(0);c/=np.linalg.norm(c);t=X[L]@c;s=np.log([R[i][5]+1 for i in L]);g=np.log([min(R[i][2],1000) for i in L]);z=lambda v:(v-v.mean())/(v.std()+1e-6);q=z(t)+.35*z(s)+.2*z(g);o=np.argsort(-q);W=[]
    for j in o:      # keine Beinahe-Doppelten
        if all(X[L[j]]@X[i]<.93 for i in W):W.append(L[j])
        if len(W)>=(22 if KL[k][1]>=1200 else 14):break
    O[k]=W
pickle.dump([(k,R[i]) for k,W in O.items() for i in W],open('oi/teile_wahl.pkl','wb'));print(len(R),sum(map(len,O.values())),'FERTIG')
