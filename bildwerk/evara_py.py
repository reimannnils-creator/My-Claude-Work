# Evara nachgestellt (Python): Vorlage -> Flaechen-Netz -> Texturen -> neu malen -> Details -> schaerfen. Zum schnellen Vergleichen von Einstellungen
from layt import *;import io,torch.nn.functional as F
from PIL import Image
from voc import *;from zuord import regions;from segpy import seg
import zuord4 as ZU;from texlib4 import TX,TG,TF,TT,FU,ALT,TMEAN,VAR,faerbe,smoothlab
from nets_gpu import Detail,RS
LAY=pickle.load(open('oi/vorlagen256.pkl','rb'))
RG={};_c={}
for _a,(_t,_f,*_) in enumerate(LAY):
    if not _f:_k=_t[0] if _t else 0;RG[_a]=min(60,_c.get(_k,0));_c[_k]=_c.get(_k,0)+1;zn=ZU.ZN();zn.load_state_dict(torch.load('zuord4.pt'));zn.eval();FM=I['flaechenmodus']
TL=cv2.cvtColor(TMEAN[None].round().astype(np.uint8),cv2.COLOR_RGB2LAB)[0].astype(np.float32);VM=np.stack([np.stack([TL[:,0]*VAR[v][0],128+(TL[:,1]-128)*VAR[v][1]+VAR[v][2],128+(TL[:,2]-128)*VAR[v][1]+VAR[v][3]],1) for v in range(10)],1)
VM=np.stack([cv2.cvtColor(np.clip(VM[:,v],0,255).astype(np.uint8)[None],cv2.COLOR_LAB2RGB)[0] for v in range(10)],1).astype(np.float32)
FARB={I[w] for w in 'red blue green yellow white black gray orange pink purple brown beige golden silver turquoise dark colorful'.split() if w in I}
MOT={I[w] for w in 'house building castle church tower temple ruin window door stairs streetlight trafficlight sign statue fountain bench crane skyscraper skyline city street village harbor station shop garden tunnel highway room livingroom kitchen bathroom office table chair sofa bed lamp shelf carpet curtain boat bridge lighthouse barn flower tree palm windmill waterfall volcano'.split() if w in I}
def vorlage(ids,R,fu=0,k=14,G_=128):
    s=set(ids);h=next((i for i in ids if (i in ANI or i in OBJ) and i!=I['animal']),None);h=h if h is not None else next((i for i in ids if i in MOT),None);C=[]
    for a,(t,f,*_) in enumerate(LAY):
        if f!=fu or (h is not None and h not in t):continue
        q=(2 if t and t[0]==h else 0)
        for n,i in enumerate(t):q+=((1.6 if n<=2 else .8) if i in FARB else 1) if i in s else (-1.2 if i in ANI or i in OBJ else -.9 if i==I['close'] else -.22)
        C.append((q-RG.get(a,0)*.03,a))
    if not C:return None
    C.sort(reverse=True);b=C[0][0];C=[c for c in C[:k] if c[0]>b-.8];a=C[int(R.integers(len(C)))][1];im=np.array(Image.open(io.BytesIO(LAY[a][2])).convert('RGB').resize((G_,G_),Image.BICUBIC));return im[:,::-1].copy() if R.random()<.5 else im
def enc(x):
    with torch.autocast('cpu',torch.bfloat16):z=A.enc(x.contiguous())
    return (z.float()-MU)/SD
Tn=lambda a:torch.from_numpy(np.ascontiguousarray(a)).permute(0,3,1,2).float()/127.5-1
def textur(im,ids,R,st):        # im 128 -> 512 mit Struktur der gewaehlten Texturen
    n,l,f,X,_=regions(im);x=np.concatenate([X,np.repeat(ZU.mh(ids)[None],n,0)],1).astype(np.float32);o=zn(torch.from_numpy(x)).numpy();lp=o[:,5:]-np.log(np.exp(o[:,5:]).sum(1,keepdims=True));s=set(ids);J=ZU.GEN;b=np.array([.25*min(2,len(s&TT[j])) for j in J]);co=(X[:,:3]+1)*127.5;big=cv2.resize(im,(512,512),interpolation=cv2.INTER_LINEAR).astype(np.float32);L=smoothlab(l,512);out=big.copy();wahl=[]
    for r in range(n):
        e=((o[r,None,:5]-TF[J,3:8])**2).sum(1);d=np.sqrt(e[:,None]+.5*(((co[r]-VM[J])/79.7)**2).sum(-1))+(-.4*np.log(np.exp(lp[r,TG[J]])+.004)-b+.12*ALT[J])[:,None];k=int(d.argmin());j=J[k//10];wahl.append((j,k%10))
    for (j,v) in set(wahl):
        t=faerbe(TX[j],v).astype(np.float32);t=t-cv2.GaussianBlur(t,(0,0),16);t=np.tile(np.concatenate([np.concatenate([t,t[:,::-1]],1),np.concatenate([t[::-1],t[::-1,::-1]],1)]),(2,2,1))[:512,:512];m=np.isin(L,[r for r in range(n) if wahl[r]==(j,v)]);g=((big.mean(2)+40)/165*st)[...,None];out[m]=(big+np.clip(t,-70,70)*g)[m]
    return np.clip(out,0,255).astype(np.uint8),[ZU.G[TG[j]] for j,_ in wahl]
def gross(dm,rs,im256,W,start=1.,z0=None,n=10,seed=0):
    g_=torch.Generator().manual_seed(seed);z=enc(im256);c=z+.1*torch.randn(z.shape,generator=g_);e=torch.randn(z.shape,generator=g_);x=e if start>=1 else (z if z0 is None else z0)*(1-start)+e*start;w=torch.tensor(W);P=[(a,b) for a in(0,8,16) for b in(0,8,16)];g=torch.minimum(torch.arange(16)+.5,15.5-torch.arange(16)).clamp(max=5);g=(g[:,None]*g[None])[None,None]
    for i in range(n):
        t=start*(1-i/n);v=torch.zeros_like(x);q=torch.zeros(1,1,32,32)
        for a,b in P:
            with torch.autocast('cpu',torch.bfloat16):u=dm(x[:,:,a:a+16,b:b+16],torch.full((len(x),),t),w,c[:,:,a:a+16,b:b+16]).float()
            v[:,:,a:a+16,b:b+16]+=u*g;q[:,:,a:a+16,b:b+16]+=g
        x=x-v/q*start/n
    y=Tn(dec(x));o=[]
    for i in range(len(y)):
        k=torch.zeros(1,8,128,128);k[:,:3]=F.avg_pool2d(y[i:i+1],2);k[:,5]=torch.randn(128,128,generator=g_);k[:,7]=1
        with torch.autocast('cpu',torch.bfloat16):o.append(rs(F.interpolate(y[i:i+1],scale_factor=2.,mode='bilinear'),k).float())
    return ((torch.cat(o).clamp(-1,1)+1)*127.5).byte().permute(0,2,3,1).numpy()
def erw(q):
    e=q['emb.weight'].float()
    if len(e)<len(V):q=dict(q);q['emb.weight']=torch.cat([e,e[1:196].mean(0,keepdim=True).repeat(len(V)-len(e),1)])
    return q
def netz4(p,K=Diff):
    q=torch.load(p,map_location='cpu',weights_only=False);c=dict(q['cfg'],V=len(V));m=K(**c);m.load_state_dict({k:v.float() for k,v in erw(q['ema']).items()});return m.eval()
def rsnetz():
    r=RS();r.load_state_dict({k:v.float() for k,v in torch.load('gpu/stand/scharf.pt',map_location='cpu',weights_only=False)['r'].items()});return r.eval()
if __name__=='__main__':
    P=sys.argv[2:] or ['car red road mountain','phone black product white','teddy toy wooden table','dog brown grass','castle hill sunset','bottle green advert product','city night skyscraper','cup coffee table'];R=np.random.default_rng(int(sys.argv[1]) if len(sys.argv)>1 else 1);W=[[I[w] for w in p.split()] for p in P];m=netz4('gpu/stand/haupt.pt')
    V0=np.stack([vorlage(w,R) if vorlage(w,R) is not None else np.zeros((128,128,3),np.uint8) for w in W]);z=enc(Tn(V0));B=len(W)
    a=male(m,[pad([FM]+w) for w in W],[pad([FM])]*B,3,z,.58,n=12);fl=dec(a);fl=np.stack([seg(np.ascontiguousarray(f))[2] for f in fl]);tx=[textur(f,w,R,.8) for f,w in zip(fl,W)];h=np.stack([t[0] for t in tx]);k=np.stack([cv2.resize(t,(128,128),interpolation=cv2.INTER_AREA) for t in h])
    O=[V0,fl,k];z=enc(Tn(k))
    for st in(.5,.62,.75):O.append(dec(male(m,[pad(w) for w in W],[pad([])]*B,4,z,st)))
    O.append(dec(male(m,[pad(w) for w in W],[pad([])]*B,4)))
    cv2.imwrite('/tmp/ev.png',np.vstack([np.hstack(list(o)) for o in O])[...,::-1]);np.save('/tmp/ev4.npy',O[4])
    for p,t in zip(P,tx):print(p,sorted(set(t[1])))
