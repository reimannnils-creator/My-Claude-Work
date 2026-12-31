import sys;SEED0=int(sys.argv[1]);sys.argv=[sys.argv[0]]
import proben4 as Q;from proben4 import *
R=np.random.default_rng(SEED0);m=netz4('gpu/stand/haupt.pt');dm,rs=netz4('gpu/stand/detail.pt',Detail),rsnetz()
P=['teddy brown toy','airplane white blue sky','cup white coffee table wooden','horse brown grass','dog brown grass','car red road mountain','skyline city skyscraper water blue','cat gray close'];W=[[I[w] for w in p.split()] for p in P];B=len(W);PW=[pad(w) for w in W];U=[pad([])]*B;V0=np.stack([vorlage(w,R) for w in W])
a=dec(male(m,[pad([FM]+w) for w in W],[pad([FM])]*B,3,enc(Tn(V0)),.25,n=7));b0=dec(enc(Tn(V0)))
def st(x,g,s,cfg=4.,seed=4):T=kl([textur(f,w,R,g)[0] for f,w in zip(x,W)],128) if g else x;return dec(male(m,PW,U,seed,enc(Tn(T)),s,n=20,g=cfg))
e1=st(a,.55,.48);e2=st(V0,.55,.48);e3=st(V0,.3,.35);e4=st(V0,.3,.42,2.5)
def d2(e,s):   # Detail ab Zwischenstand statt aus Rauschen
    return fein(dm,rs,e,PW,np.stack([cv2.resize(x,(512,512),interpolation=cv2.INTER_CUBIC) for x in e]),1)
O=[V0,b0,a,e1,e2,e3,e4];S=240;O=[kl(o,S) for o in O]+[kl(fein(dm,rs,e2,PW,None,1),S),kl(fein(dm,rs,e2,PW,np.stack([textur(f,w,R,.4)[0] for f,w in zip(e2,W)]),1),S)]
cv2.imwrite('/tmp/evt5.jpg',np.vstack([np.hstack(list(o)) for o in O])[...,::-1],[1,88])
