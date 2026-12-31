import numpy as np,cv2
from texlib import *
X=TX.astype(np.float32);n=len(X)
def uni(t):
    L=t@np.array([.3,.59,.11],np.float32);b=L.reshape(8,20,8,20).mean((1,3));s=L.reshape(8,20,8,20).std((1,3));c=t.reshape(8,20,8,20,3).mean((1,3))
    return b.std()/(L.std()*.55+6), c.std((0,1)).max(), s.std()/(s.mean()+2.5)
U=np.array([uni(t) for t in X]);score=U[:,0]*.6+U[:,1]/26+U[:,2]*.55
G_=TG!=10;ok=np.zeros(n,bool)
for g in range(11):
    i=np.where(TG==g)[0];q=np.quantile(score[i],.62 if g!=10 else .3);ok[i[score[i]<=(np.quantile(score[i],.55) if g in(2,3,4,5,6,7,8,9) else min(q,1.35 if g==10 else 2.2))]]=1
bad=[k for k,(a,b) in enumerate(NM_) if re.search(r'sign|window|door|circles|ball|face|details|eye|nose|vehicles|sweets|decor|fences|single tree|distant|insects',a+' '+b)];ok[bad]=0
np.save('tex/ok.npy',ok);print(ok.sum(),[ (G[g],int(ok[TG==g].sum())) for g in range(11)])
r=np.random.default_rng(1);A=r.permutation(np.where(ok)[0])[:75]
cv2.imwrite('/tmp/t.jpg',np.vstack([np.hstack([cv2.resize(TX[i],(100,100)) for i in A[j*15:j*15+15]]) for j in range(5)])[...,::-1])
