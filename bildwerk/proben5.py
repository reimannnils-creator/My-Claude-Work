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
FX=[('Orange, Herbstwald','oranger Fuchs im Herbstwald, Gesicht, von vorn'),('Weiß, Schnee, links','weißer Fuchs im Schnee, Gesicht, schaut nach links'),('Rot, Wiese','roter Fuchs auf der Wiese, ganzer Fuchs, schaut nach rechts'),('Silbergrau, Felsen','silberner Fuchs vor Felsen, Gesicht, schaut nach rechts'),('Schneefall, stehend','oranger Fuchs im Schnee bei Schneefall, ganzer Fuchs, schaut nach links'),('Goldblond, Feld','goldener Fuchs im Feld, Gesicht, von vorn'),('Schwarz, Wald','schwarzer Fuchs im Wald, ganzer Fuchs, schaut nach rechts'),('Braun, See','brauner Fuchs am See, Gesicht, schaut nach links')]
FA=[('p','f','orange',['autumn','forest']),('p','l','weiss',['snow']),('s','r','rot',['meadow','grass']),('p','r','grau',['rock']),('s','l','orange',['snow']),('p','f','gold',['field']),('s','r','schwarz',['forest']),('p','l','braun',['lake'])]
PA=[('Rotes Auto','car red road mountain'),('Tasse Kaffee','cup coffee table'),('Burg','castle hill blue sky grass'),('Hund','dog grass'),('Bergsee','mountain lake reflection blue sky'),('Handy','phone studio product'),('Katze','cat'),('Leuchtturm','lighthouse blue sky ocean')]
PB=[('Pferd','horse brown meadow'),('Flugzeug','airplane white blue sky'),('Turnschuh','shoe studio product'),('Teddy','teddy brown'),('Eule','owl branch'),('Motorrad','motorcycle road'),('Uhr','watch'),('Wasserfall','waterfall forest rock')]
if __name__=='__main__':
    from urteil2 import mk,punkte;import subprocess
    torch.set_grad_enabled(False);PP=(PA,PB)[SEED%2];n=8;W=[[I[w] for w in p.split() if w in I] for _,p in PP];U=[pad([])]*n;PW=[pad(w) for w in W];hoch=lambda x:np.stack([cv2.resize(a,(256,256),interpolation=cv2.INTER_LINEAR) for a in x]).astype(np.float32)
    dm,rs=netz4('gpu/stand/detail.pt',Detail),rsnetz();gross_=lambda w:not any(i in ANI or i in OBJ for i in w)
    def best(net,Z,W,leer,h):P=np.stack([punkte(h,mk(net,z.numpy(),leer),W,h['echt']) for z in Z]);return P.argmax(0)
    def schluss(net,FF,Z,W,leer,h,tf,d):
        j=best(net,Z,W,leer,h);e=dec(torch.stack([Z[j[i]][i] for i in range(n)]));F2=np.stack([FF[j[i]][i] for i in range(n)]);E1=hoch(e);HT=np.stack([cv2.resize(tf(q,w),(256,256),interpolation=cv2.INTER_AREA) for q,w in zip(e,W)]).astype(np.float32)-E1;HT-=hoch(kl(HT,32));return fein(dm,rs,np.clip(.3*(E1+F2-hoch(kl(F2,128)))+.7*F2+.5*HT,0,255).astype(np.uint8),d,None,SEED,.5,gk=1)
    m=netz4('gpu/stand/haupt.pt');Z=[male(m,PW,U,SEED*7+k,g=7.,gw=1.5,n=22) for k in range(3)];j=best(m,Z,W,[],UQ['h']);A_=fein(dm,rs,dec(torch.stack([Z[j[i]][i] for i in range(n)])),PW,None,SEED)
    FF=[np.stack([vorlage(w,R,G_=256) for w in W]) for _ in range(3)];Z=[]
    def tex1(F2,W,tf):F1=kl(F2,128);t=kl(np.stack([tf(f,w) for f,w in zip(F1,W)]),128).astype(np.float32)-F1;t-=np.stack([cv2.resize(cv2.resize(a,(16,16),interpolation=cv2.INTER_AREA),(128,128)) for a in t]);return np.clip(F1+t,0,255).astype(np.uint8)
    th=lambda f,w:textur(f,w,R,.3)[0]
    for k in range(3):Z.append(male(m,PW,U,SEED+4+k,enc(Tn(tex1(FF[k],W,th))),.22,g=7.,n=10,gw=1.5))
    E_=schluss(m,FF,Z,W,[],UQ['h'],th,PW);del m;f=netz4('gpu/stand/fuchs.pt')
    WF=[[NF,I['portrait' if z=='p' else 'standing'],I['fuchszwei' if v=='f' else 'fuchsdrei']]+([X_.LINKS] if v=='l' else [X_.RECHTS] if v=='r' else [])+[I[X_.FELL[c]]]+[I[w] for w in o] for z,v,c,o in FA];PF=[pad(w) for w in WF];UF=[pad([NF])]*n
    Z=[male(f,PF,UF,SEED*5+k,gw=1.5,aus=4,n=22) for k in range(3)];j=best(f,Z,WF,[NF],UQ['f']);F_=fein(dm,rs,dec(torch.stack([Z[j[i]][i] for i in range(n)])),UF,None,SEED)
    FF=[]
    for k in range(3):subprocess.run(['python3','t_kleb.py']+[t for _,t in FX],env=dict(os.environ,SAAT=str(SEED*1000+k*100)),stdout=subprocess.DEVNULL);FF.append(np.stack([cv2.imread(f'/tmp/kleb_{i}.png')[...,::-1] for i in range(n)]))
    tf=lambda f_,w:texf(f_,w,R,.3);Z=[male(f,PF,UF,SEED*5+3+k,enc(Tn(tex1(FF[k],WF,tf))),.22,gw=1.5,aus=4,n=10) for k in range(3)];G_=schluss(f,FF,Z,WF,[NF],UQ['f'],tf,UF)
    np.savez(f'/tmp/pr{SEED}.npz',a=A_,e=E_,f=F_,g=G_);S=400;fo=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',30);kf=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',19);X=[('Evara',E_,PP),('Evara Fuchs',G_,FX),('Diffusion',A_,PP),('Diffusion Fuchs',F_,FX)];H_=2*(S+36)+52
    im=Image.new('RGB',(4*(S+8)+8,4*H_+8),(244,247,243));dr=ImageDraw.Draw(im)
    for r,(nm,bl,la) in enumerate(X):
        y=8+r*H_;dr.text((10,y),nm,(29,43,39),font=fo)
        for c in range(n):x=8+c%4*(S+8);yy=y+42+c//4*(S+36);im.paste(Image.fromarray(bl[c]).resize((S,S),Image.LANCZOS),(x,yy));dr.text((x+2,yy+S+4),la[c][0],(83,102,93),font=kf)
    im.save(f'/tmp/blatt_{SEED}.png')
