from detinf import *;import gross
D=ladedet('/tmp/det.pt');d=np.concatenate([np.load('/tmp/kl.npy')[[59,33]],np.load('/tmp/kf.npy')[[0,41]]]);P=['lake mountain autumn tree','waterfall rock moss green forest'];W=[enc(p) for p in P]+[pad([I['fuchszahl']])]*2
x,c,G=detail(D,d,W,n=10,seed=1);a=dek(x);y=nachbessern(D,x,c,W,G);b=dek(y);B=[np.hstack([up(d[i],512),gross.hoch(d[i]),up(a[i],512),up(b[i],512)]) for i in range(4)]
cv2.imwrite('/tmp/dt.png',np.vstack(B)[...,::-1])
