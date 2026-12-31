from evara_py import *
R=np.random.default_rng(5);m=netz4(sys.argv[1]);P=['car red road','cup coffee table','castle hill blue sky','phone black product white','dog brown grass','cat gray sofa','train rail green','teddy brown','house garden','bottle green product','airplane blue sky','shoe red studio product']
W=[[I[w] for w in p.split()] for p in P];B=len(W);V0=np.stack([vorlage(w,R) for w in W]);z=enc(Tn(V0));U=[pad([])]*B;O=[V0]
for fs in(0,.25,.4,.55):
    fl=V0 if fs==0 else dec(male(m,[pad([FM]+w) for w in W],[pad([FM])]*B,3,z,fs,n=8));fl=np.stack([seg(np.ascontiguousarray(f))[2] for f in fl]);tx=np.stack([textur(f,w,R,.7)[0] for f,w in zip(fl,W)]);k=enc(Tn(np.stack([cv2.resize(t,(128,128),interpolation=cv2.INTER_AREA) for t in tx])))
    for st in((.5,.65,.8) if fs in(0,.4) else (.6,)):O.append(dec(male(m,[pad(w) for w in W],U,4,k,st,n=18)))
O.append(dec(male(m,[pad(w) for w in W],U,4,n=20)))
cv2.imwrite('/tmp/evt.png',np.vstack([np.hstack(list(o)) for o in O])[...,::-1])
