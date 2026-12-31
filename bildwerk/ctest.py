from detinf import *
D=ladedet('/tmp/det.pt');d=np.load('/tmp/cd.npy');fl=np.load('/tmp/cfl.npy');P=['mountain lake reflection blue sky','sunset ocean orange cloud','waterfall rock moss green forest','tropical beach palm turquoise water','sunset beach reflection','lake mountain autumn tree','desert dune sand sky','mountain valley green cloud'];J=[2,3,15,4,9]
W=[enc(P[i%8]) for i in J];tk=[[x for x in w if x] for w in W];H,x,y=collage2(D,d[J],tk,W,seed=3);a,b=dek(x),dek(y);U=lambda q:up(q,384)
O=[np.hstack([U(seg(fl[j],220.,20)[2]),U(np.load('/tmp/cc.npy')[j]),U(d[j]),U(H[k]),U(a[k]),U(b[k])]) for k,j in enumerate(J)]
cv2.imwrite('/tmp/ct.png',np.vstack(O)[...,::-1])
