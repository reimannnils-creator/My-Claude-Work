import sys;sys.argv=[sys.argv[0]]
import proben4 as Q;from proben4 import *
R=np.random.default_rng(21);m=netz4('gpu/stand/haupt.pt');dm,rs=netz4('gpu/stand/detail.pt',Detail),rsnetz()
P=['cat gray close','dog brown grass','church blue sky','car red road','elephant savanna','laptop table'];W=[[I[w] for w in p.split()] for p in P];B=6;V0=np.stack([vorlage(w,R) for w in W]);a=dec(male(m,[pad([FM]+w) for w in W],[pad([FM])]*B,3,enc(Tn(V0)),.25,n=7));T=kl([textur(f,w,R,.5)[0] for f,w in zip(a,W)],128);e=dec(male(m,[pad(w) for w in W],[pad([])]*B,4,enc(Tn(T)),.48,n=20))
PW=[pad(w) for w in W];O=[kl(e,340),kl(fein(dm,rs,e,PW,None,1),340)]
for g in(.5,.25):O.append(kl(fein(dm,rs,e,PW,np.stack([textur(f,w,R,g)[0] for f,w in zip(e,W)]),1),340))
cv2.imwrite('/tmp/evt3.jpg',np.vstack([np.hstack(list(o)) for o in O])[...,::-1],[1,90])
