from evara_py import *
import foxgpu as X_
R=np.random.default_rng(3);m=netz4('gpu/stand/fuchs.pt');N=I['fuchszahl']
def fw(p,v,f,*o):return [N,I[p],I['fuchszwei' if v=='f' else 'fuchsdrei']]+([X_.LINKS] if v=='l' else [X_.RECHTS] if v=='r' else [])+[I[X_.FELL[f]]]+[I[w] for w in o]
W=[fw('portrait','f','orange','autumn','forest'),fw('portrait','l','weiss','snow'),fw('standing','r','rot','meadow','grass'),fw('portrait','f','schwarz','forest'),fw('standing','l','orange','snow'),fw('portrait','r','grau','rock'),fw('standing','f','braun','field'),fw('portrait','l','gold','desert')]
EX=[(I['portrait'],I['standing']),(I['fuchszwei'],I['fuchsdrei']),(X_.LINKS,X_.RECHTS)]
def wahl(ids):
    s=set(ids);C=[]
    for a,(t,f,_) in enumerate(LAY):
        if not f:continue
        q=sum(1 if i in s else -.22 for i in t)
        for x,y in EX:
            if (x in s and y in t) or (y in s and x in t):q-=4
        fe=[i for i in t if i in {I[v] for v in X_.FELL.values()}]
        if fe and fe[0] not in s:q-=2
        C.append((q,a))
    C.sort(reverse=True);C=[c for c in C[:12] if c[0]>C[0][0]-1];a=C[int(R.integers(len(C)))][1];return np.array(Image.open(io.BytesIO(LAY[a][2])).convert('RGB').resize((128,128),Image.BICUBIC))
V0=np.stack([wahl(w) for w in W]);z=enc(Tn(V0));B=8;U=[pad([N])]*B;UF=[pad([FM,N])]*B;WF=[pad([FM]+w) for w in W]
O=[V0]
def rest(fl,st):
    k=enc(Tn(fl));return dec(male(m,[pad(w) for w in W],U,4,k,st,gw=1.5,aus=4,n=18))
flachn=lambda a:np.stack([seg(np.ascontiguousarray(f))[2] for f in a])
f0=flachn(dec(male(m,WF,UF,3,gw=1.5,aus=4,n=16)));f1=flachn(dec(male(m,WF,UF,3,z,.6,gw=1.5,aus=4,n=12)));f2=flachn(dec(male(m,WF,UF,3,z,.8,gw=1.5,aus=4,n=14)))
O+=[f0,rest(f0,.62),f1,rest(f1,.62),f2,rest(f2,.62),rest(V0,.62),dec(male(m,[pad(w) for w in W],U,4,gw=1.5,aus=4,n=20))]
cv2.imwrite('/tmp/evf.png',np.vstack([np.hstack(list(o)) for o in O])[...,::-1])
