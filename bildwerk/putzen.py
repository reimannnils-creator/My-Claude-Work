# Beschreibungen pruefen: linearer Pruefer auf DINO-Merkmalen, gelernt an von Menschen bestaetigten Bildern; streicht falsche Tier-/Gegenstandswoerter
import numpy as np,torch,pickle,torch.nn.functional as F
from voc import *;torch.set_num_threads(2)
T,Q=pickle.load(open('gpu/daten/alle.pkl','rb'));ix=np.load('oi/ix_le.npy');X=torch.from_numpy(np.load('oi/cls_le.npy').astype(np.float32))*19.6;M=sorted((ANI|OBJ)-{I['animal']})
n={c:0 for c in M}
for i in ix:
    for c in set(T[i]):
        if c in n:n[c]+=1
C=[c for c in M if n[c]>=50];ci={c:k for k,c in enumerate(C)};Y=torch.zeros(len(ix),len(C))
for a,i in enumerate(ix):
    for c in T[i]:
        if c in ci:Y[a,ci[c]]=1
R=torch.randperm(len(ix),generator=torch.Generator().manual_seed(1));te,tr=R[:6000],R[6000:]
L=torch.nn.Linear(384,len(C));o=torch.optim.AdamW(L.parameters(),3e-3,weight_decay=.05);pw=((len(ix)-Y.sum(0))/Y.sum(0)).clamp(1,30);S=2000
for k in range(S):
    for g in o.param_groups:g['lr']=3e-3*(1-k/S)
    j=tr[torch.randint(0,len(tr),(2048,))];l=F.binary_cross_entropy_with_logits(L(X[j]),Y[j],pos_weight=pw);o.zero_grad();l.backward();o.step()
with torch.no_grad():
    P=L(X[te]);gr=torch.stack([torch.quantile(P[Y[te,k]>0,k],.08) if (Y[te,k]>0).sum()>7 else torch.quantile(L(X)[Y[:,k]>0,k],.08) for k in range(len(C))])
    fp=((P>gr)&(Y[te]==0)).float().mean(0);print('Motive',len(C),'Fehlalarm im Mittel',fp.mean().item());torch.save(dict(L=L.state_dict(),C=C,gr=gr),'oi/pruefer.pt')
    pr=np.load('oi/ix_pr.npy');q=(L(torch.from_numpy(np.load('oi/cls_pr.npy').astype(np.float32))*19.6)>gr).numpy();weg={};von={}
    for i,z in zip(pr,q):
        m=[]
        for c in T[i]:
            if c in ci:
                von[c]=von.get(c,0)+1
                if not z[ci[c]]:weg[c]=weg.get(c,0)+1;continue
            m.append(c)
        T[i]=m
print('gestrichen',sum(weg.values()),'von',sum(von.values()));print(sorted([(V[c],von[c],round(weg.get(c,0)/von[c],2)) for c in von if von[c]>150],key=lambda x:-x[2])[:70])
pickle.dump(T,open('gpu/daten/worte.pkl','wb'))
