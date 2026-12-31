import os
from evara_py import *
import foxgpu as X_
from PIL import ImageDraw,ImageFont
SEED=int(sys.argv[1]) if len(sys.argv)>1 else 1;R=np.random.default_rng(SEED);torch.manual_seed(SEED)
zf=ZU.ZN();zf.load_state_dict(torch.load('zuord4f.pt'));zf.eval();NF=I['fuchszahl']
def texf(im,mk_ids,R,st):      # Fuchs: Textur nach Farbe und Oberflaeche, Fell nur aus dem Fuchs-Teil
    n,l,f,X,_=regions(im);o=zf(torch.from_numpy(np.concatenate([X,np.repeat(ZU.mh(mk_ids)[None],n,0)],1).astype(np.float32))).numpy();lp=o[:,5:]-np.log(np.exp(o[:,5:]).sum(1,keepdims=True));J=np.where(((TG==8)==FU)&(TG!=9))[0];co=(X[:,:3]+1)*127.5;big=cv2.resize(im,(512,512),interpolation=cv2.INTER_LINEAR).astype(np.float32);L=smoothlab(l,512);out=big.copy();w=[]
    for r in range(n):d=np.sqrt(.5*(((co[r]-VM[J])/79.7)**2).sum(-1))+(-.4*np.log(np.exp(lp[r,TG[J]])+.004)+.12*ALT[J])[:,None];k=int(d.argmin());w.append((J[k//10],k%10))
    for (j,v) in set(w):
        t=faerbe(TX[j],v).astype(np.float32);t=t-cv2.GaussianBlur(t,(0,0),16);t=np.tile(np.concatenate([np.concatenate([t,t[:,::-1]],1),np.concatenate([t[::-1],t[::-1,::-1]],1)]),(2,2,1))[:512,:512];m=np.isin(L,[r for r in range(n) if w[r]==(j,v)]);out[m]=(big+np.clip(t,-70,70)*((big.mean(2)+40)/165*st)[...,None])[m]
    return np.clip(out,0,255).astype(np.uint8)
kl=lambda t,s:np.stack([cv2.resize(a,(s,s),interpolation=cv2.INTER_AREA) for a in t])
UQ=torch.load('urteil.pt',weights_only=False) if os.path.exists('urteil.pt') else None
def waehle(net,F_,W,leer,fu,N=3):      # N Versuche, der eigene Pruefer nimmt den besten (wie in der App)
    from urteil2 import mk,punkte
    torch.set_grad_enabled(False);h=UQ['f' if fu else 'h'];Z=[F_(k) for k in range(N)];P=np.stack([punkte(h,mk(net,z.numpy(),leer),W,h['echt']) for z in Z]);j=P.argmax(0);return torch.stack([Z[j[i]][i] for i in range(len(W))])
def fein(dm,rs,im,W,evara=None,seed=0,st=.45,gk=0):       # 128 -> 512; Evara: Textur-Hilfe, Start .45, danach 22 Wiederherstellungen
    big=Tn(im) if gk else F.interpolate(Tn(im),scale_factor=2.,mode='bilinear')
    if evara is None and not gk:return gross(dm,rs,big,W,seed=seed)
    g_=torch.Generator().manual_seed(seed);c=enc(big);z0=c if gk else enc(Tn(kl(evara,256)));c=c+.1*torch.randn(c.shape,generator=g_);e=torch.randn(c.shape,generator=g_);x=z0*(1-st)+e*st;w=torch.tensor(W);P=[(a,b) for a in(0,8,16) for b in(0,8,16)];g=torch.minimum(torch.arange(16)+.5,15.5-torch.arange(16)).clamp(max=5);g=(g[:,None]*g[None])[None,None]
    def feld(x,t,P):
        v=torch.zeros_like(x);q=torch.zeros(1,1,32,32)
        for a,b in P:
            with torch.autocast('cpu',torch.bfloat16):u=dm(x[:,:,a:a+16,b:b+16],torch.full((len(x),),t),w,c[:,:,a:a+16,b:b+16]).float()
            v[:,:,a:a+16,b:b+16]+=u*g;q[:,:,a:a+16,b:b+16]+=g
        return v/q if q.min()>0 else (v/q.clamp(min=1e-6),q>0)
    for i in range(10):x=x-feld(x,st*(1-i/10),P)*st/10
    pl=[]
    for i in range(20):
        pl.append(.06)
        if i in(6,13):pl.append(.12)
    KA=[(0,0),(0,16),(16,0),(16,16)];KB=[(0,8),(8,0),(8,8),(8,16),(16,8)]
    if gk:pl=[.06]*3+[.1]+[.06]*4
    for i,t in enumerate(pl):
        q=x*(1-t)+torch.randn(x.shape,generator=g_)*t;v=feld(q,t,KB if i%2 else KA);v,mk=v if isinstance(v,tuple) else (v,torch.ones(1,1,32,32,dtype=torch.bool));x=torch.where(mk,q-t*v,x)
    y=Tn(dec(x));o=[]
    for i in range(len(y)):
        k=torch.zeros(1,8,128,128);k[:,:3]=F.avg_pool2d(y[i:i+1],2);k[:,5]=torch.randn(128,128,generator=g_);k[:,7]=1
        with torch.autocast('cpu',torch.bfloat16):o.append(rs(F.interpolate(y[i:i+1],scale_factor=2.,mode='bilinear'),k).float())
    return ((torch.cat(o).clamp(-1,1)+1)*127.5).byte().permute(0,2,3,1).numpy()
if __name__=='__main__':
    dm,rs=netz4('gpu/stand/detail.pt',Detail),rsnetz();m=netz4('gpu/stand/haupt.pt')
    PP=[[('Rotes Auto','car red road mountain'),('Tasse Kaffee','cup white coffee table wooden'),('Burg','castle hill blue sky grass'),('Handy','phone black studio product white single'),('Bergsee','mountain lake reflection blue sky'),('Hund','dog brown grass')],[('Katze','cat gray close'),('Flugzeug','airplane white blue sky'),('Skyline','skyline city skyscraper water blue'),('Teddy','teddy brown toy'),('Grüne Flasche','bottle green studio product white'),('Pferd','horse brown grass')]];P=PP[SEED%2]
    W=[[I[w] for w in p.split()] for _,p in P];B=len(W);U=[pad([])]*B
    a=dec(waehle(m,lambda k:male(m,[pad(w) for w in W],U,SEED*7+k,g=7.,gw=1.5 if SEED!=99 else .7,n=22),W,[],0));A_=fein(dm,rs,a,[pad(w) for w in W],None,SEED)
    VK={}
    def ev(k):
        F2=np.stack([vorlage(w,R,G_=256) for w in W]);VK[k]=F2;F1=kl(F2,128);tx=np.stack([textur(f,w,R,.3)[0] for f,w in zip(F1,W)]);return male(m,[pad(w) for w in W],U,SEED+4+k,enc(Tn(kl(tx,128))),.22,g=7.,n=10,gw=1.5)
    from urteil2 import mk,punkte
    torch.set_grad_enabled(False);Z=[ev(k) for k in range(3)];PZ=np.stack([punkte(UQ['h'],mk(m,z.numpy()),W,UQ['h']['echt']) for z in Z]);jz=PZ.argmax(0);e=dec(torch.stack([Z[jz[i]][i] for i in range(B)]));F2=np.stack([VK[jz[i]][i] for i in range(B)]);hoch=lambda x:np.stack([cv2.resize(a,(256,256),interpolation=cv2.INTER_LINEAR) for a in x]).astype(np.float32)
    E1=hoch(e);HT=np.stack([cv2.resize(textur(f,w,R,.3)[0],(256,256),interpolation=cv2.INTER_AREA) for f,w in zip(e,W)]).astype(np.float32);Gk=.4*(E1+F2-hoch(kl(F2,128)))+.6*F2+.5*(HT-E1);E_=fein(dm,rs,np.clip(Gk,0,255).astype(np.uint8),[pad(w) for w in W],None,SEED,.5,gk=1)
    del m;f=netz4('gpu/stand/fuchs.pt')
    fw=lambda p,v,c,*o:[NF,I[p],I['fuchszwei' if v=='f' else 'fuchsdrei']]+([X_.LINKS] if v=='l' else [X_.RECHTS] if v=='r' else [])+[I[X_.FELL[c]]]+[I[w] for w in o]
    FP=[('Orange, Herbstwald',fw('portrait','f','orange','autumn','forest')),('Weiß, Schnee, links',fw('portrait','l','weiss','snow')),('Rot, Wiese',fw('standing','r','rot','meadow','grass')),('Silbergrau, Fels',fw('portrait','r','grau','rock')),('Orange, Schnee',fw('standing','l','orange','snow')),('Goldblond, Feld',fw('portrait','f','gold','field'))]
    WF=[w for _,w in FP];UF=[pad([NF])]*6;d=[pad([NF])]*6
    x=dec(waehle(f,lambda k:male(f,[pad(w) for w in WF],UF,SEED*5+k,gw=1.5,aus=4,n=22),WF,[NF],1));F_=fein(dm,rs,x,d,None,SEED)
    def evf(k):
        fl=dec(male(f,[pad([FM]+w) for w in WF],[pad([FM,NF])]*6,SEED*5+2+7*k,gw=1.5,aus=4,n=16));fl=np.stack([seg(np.ascontiguousarray(q))[2] for q in fl]);tx=np.stack([texf(q,w,R,.8) for q,w in zip(fl,WF)]);return male(f,[pad(w) for w in WF],UF,SEED*5+3+7*k,enc(Tn(kl(tx,128))),.62,gw=1.5,aus=4,n=20)
    e2=dec(waehle(f,evf,WF,[NF],1));t2=np.stack([texf(q,w,R,.6) for q,w in zip(e2,WF)]);G_=fein(dm,rs,e2,d,t2,SEED)
    np.savez(f'/tmp/pr{SEED}.npz',a=A_,e=E_,f=F_,g=G_)
    S=400;fo=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',26);kf=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',17);im=Image.new('RGB',(6*(S+8)+8,4*(S+76)+8),(244,247,243));dr=ImageDraw.Draw(im)
    for r,(n,bl,la) in enumerate((('Diffusion',A_,[p for p,_ in P]),('Evara',E_,[p for p,_ in P]),('Diffusion Fuchs',F_,[p for p,_ in FP]),('Evara Fuchs',G_,[p for p,_ in FP]))):
        y=8+r*(S+76);dr.text((10,y),n,(29,43,39),font=fo)
        for c in range(6):im.paste(Image.fromarray(bl[c]).resize((S,S),Image.LANCZOS),(8+c*(S+8),y+34));dr.text((10+c*(S+8),y+36+S),la[c],(83,102,93),font=kf)
    im.save(f'/tmp/proben_{SEED}.png')
