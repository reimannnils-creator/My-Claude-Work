# Test: scharfe Flaechenkanten (256er Vorlage) in die Detailstufe einspeisen
import sys;sys.argv=['x','1'];from mess import *;import detmess as DM
from nets_gpu import Detail
HO=pickle.load(open('oi/hoch.pkl','rb'));R=np.random.default_rng(5);torch.set_grad_enabled(False)
P='car red;dog;cat;horse;airplane;cup;bottle;phone;watch;shoe;elephant;owl;motorcycle;camera;castle;lighthouse;mountain lake;flower;apple;bicycle'.split(';');W=[[I[w] for w in p.split()] for p in P];A=[]
for w in W:
    J=[a for a,q in enumerate(LAY) if q[4] in HO and w[0] in q[0][:1]][:8] or [a for a,q in enumerate(LAY) if q[4] in HO and w[0] in q[0]][:8] or [a for a,q in enumerate(LAY) if w[0] in q[0]][:8];A.append(J[int(R.integers(len(J)))])
def gr(j):
    if j in HO:return cv2.resize(cv2.imdecode(np.frombuffer(HO[j],np.uint8),1)[...,::-1],(256,256),interpolation=cv2.INTER_AREA)
    o=np.load('gpu/daten/alle.bin.npy');b=np.memmap('gpu/daten/alle.bin',np.uint8,'r');return cv2.resize(cv2.imdecode(b[o[j]:o[j+1]],1)[...,::-1],(256,256),interpolation=cv2.INTER_CUBIC)
F2=np.stack([seg(np.ascontiguousarray(gr(LAY[a][4])),110.,8)[2] for a in A]);F1=kl(F2,128);n=len(W);mess_W=W
import mess;mess.W=W;mess.H=[w[0] for w in W];DM.W=W;DM.PW=[pad(w) for w in W]
m=netz4('gpu/stand/haupt.pt');t=kl(np.stack([textur(f,w,R,.3)[0] for f,w in zip(F1,W)]),128);e=np.concatenate([dec(male(m,[pad(w) for w in W[i:i+10]],[pad([])]*len(W[i:i+10]),5+i,enc(Tn(t[i:i+10])),.3,g=7.,n=12)) for i in range(0,n,10)]);del m
up=lambda x:np.stack([cv2.resize(a,(256,256),interpolation=cv2.INTER_CUBIC) for a in x]).astype(np.float32)
Hf=F2.astype(np.float32)-up(F1);dm=DM.dm;B=[]
def fein(big,start,n_,pl,rau=.1,seed=1,z=None):
    b_=Tn(np.clip(big,0,255).astype(np.uint8));g_=torch.Generator().manual_seed(seed);c=enc(b_);z0=c if z is None else enc(Tn(np.clip(z,0,255).astype(np.uint8)));c=c+rau*torch.randn(c.shape,generator=g_);e_=torch.randn(c.shape,generator=g_);x=z0*(1-start)+e_*start;P=[(a,b) for a in(0,8,16) for b in(0,8,16)];w=torch.tensor(DM.PW);g=torch.minimum(torch.arange(16)+.5,15.5-torch.arange(16)).clamp(max=5);g=(g[:,None]*g[None])[None,None]
    def feld(x,t,P):
        v=torch.zeros_like(x);q=torch.zeros(1,1,32,32)
        for a,b in P:
            with torch.autocast('cpu',torch.bfloat16):u=dm(x[:,:,a:a+16,b:b+16],torch.full((len(x),),t),w,c[:,:,a:a+16,b:b+16]).float()
            v[:,:,a:a+16,b:b+16]+=u*g;q[:,:,a:a+16,b:b+16]+=g
        return v/q.clamp(min=1e-6),q>0
    for i in range(n_):x=x-feld(x,start*(1-i/n_),P)[0]*start/n_
    KA=[(0,0),(0,16),(16,0),(16,16)];KB=[(0,8),(8,0),(8,8),(8,16),(16,8)]
    for i,t in enumerate(pl):q=x*(1-t)+torch.randn(x.shape,generator=g_)*t;v,mk=feld(q,t,KB if i%2 else KA);x=torch.where(mk,q-t*v,x)
    return dec(x)
def zeig(nm,x):print(f'{nm:26s} erkannt %.3f  top3 %.3f  naehe %.4f'%werte(x.astype(np.uint8)),flush=True);B.append(x.astype(np.uint8))
P8=[.06]*6;m=netz4('gpu/stand/haupt.pt')
def eins(s,tg,c_=7.,nn_=10):
    t=kl(np.stack([textur(f,w,R,tg)[0] for f,w in zip(F1,W)]),128) if tg else F1;return np.concatenate([dec(male(m,[pad(w) for w in W[i:i+10]],[pad([])]*len(W[i:i+10]),5+i,enc(Tn(t[i:i+10])),s,g=c_,n=nn_)) for i in range(0,n,10)])
E3=up(e);E2=up(eins(.2,.2));E15=up(eins(.14,.2));del m
U1=up(F1);f2=F2.astype(np.float32);zeig('Flaechen 256',F2);g=lambda E,a:(1-a)*(E+Hf)+a*f2
zeig('.3 K .5',fein(g(E3,0),.5,8,P8));zeig('.2 K .5',fein(g(E2,0),.5,8,P8));zeig('.14 K .5',fein(g(E15,0),.5,8,P8))
zeig('.3 a.5 .5',fein(g(E3,.5),.5,8,P8));zeig('.2 a.5 .5',fein(g(E2,.5),.5,8,P8));zeig('.2 a.5 .7',fein(g(E2,.5),.7,9,P8));zeig('.2 a.8 .5',fein(g(E2,.8),.5,8,P8))
T3=np.stack([cv2.resize(textur(f,w,R,.25)[0],(256,256),interpolation=cv2.INTER_AREA) for f,w in zip(F1,W)]).astype(np.float32)-U1;zeig('F2+T .5 rau.2',fein(f2+T3,.5,8,P8,.2));zeig('.2 a.5+T .5',fein(g(E2,.5)+.6*T3,.5,8,P8))
cv2.imwrite('/tmp/fus2.jpg',np.vstack([np.hstack(list(b[[0,1,2,3,4,5,8,11]])) for b in B])[...,::-1],[1,90])
