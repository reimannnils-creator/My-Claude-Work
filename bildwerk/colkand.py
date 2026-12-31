from colpy import *
m,_=load('/tmp/diff.pt');P=['mountain lake snow reflection blue sky','sunset ocean orange cloud','desert dune sand sky','waterfall rock moss green forest','tropical beach palm turquoise water','mountain snow peak cloud']
fl=run(m,[enc(p,1) for p in P]*2,[enc('',1)]*12,n=24,g=3.5,seed=41);np.save('/tmp/fl.npy',fl);O=[]
for i in(0,1,3,4,5,10):
    r=collage(fl[i],[x for x in enc(P[i%6]) if x],m,[x for x in enc(P[i%6]) if x],100+i);O.append(np.hstack([up(a.astype(np.uint8),400) for a in r]))
cv2.imwrite('/tmp/col.png',np.vstack(O)[...,::-1])
