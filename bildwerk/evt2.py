from evara_py import *
sd=int(sys.argv[1]);R=np.random.default_rng(sd);m=netz4('gpu/stand/haupt.pt');P=['car red road','cup coffee table white','castle hill blue sky','cat gray close','dog brown grass','horse brown grass','train rail green','teddy brown toy','house garden','bottle green product','airplane blue sky white','lion grass'] if sd%2 else ['bicycle red street','laptop table','owl branch','tiger grass','motorcycle black road','elephant savanna','church blue sky','parrot green','shoe red studio product','watch silver black','boat water blue','pizza table']
W=[[I[w] for w in p.split()] for p in P];B=len(W);V0=np.stack([vorlage(w,R) for w in W]);z=enc(Tn(V0));U=[pad([])]*B;kl=lambda t:np.stack([cv2.resize(a,(128,128),interpolation=cv2.INTER_AREA) for a in t])
def mal(t,st,seed=4):return dec(male(m,[pad(w) for w in W],U,seed,enc(Tn(t)),st,n=20))
a=dec(male(m,[pad([FM]+w) for w in W],[pad([FM])]*B,3,z,.25,n=7));A1=np.stack([seg(np.ascontiguousarray(f))[2] for f in a]);T1=kl([textur(f,w,R,.7)[0] for f,w in zip(A1,W)]);T0=kl([textur(f,w,R,.5)[0] for f,w in zip(V0,W)]);T2=kl([textur(f,w,R,.5)[0] for f,w in zip(a,W)])
O=[V0,mal(T1,.5),mal(T2,.5),mal(T0,.5),mal(T0,.4),mal(T0,.6),mal(T0,.7),mal(V0,.5),dec(male(m,[pad(w) for w in W],U,4,n=22))]
cv2.imwrite(f'/tmp/evt2_{sd}.png',np.vstack([np.hstack(list(o)) for o in O])[...,::-1])
