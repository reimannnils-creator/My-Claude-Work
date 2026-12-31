import numpy as np,cv2,pickle,sys
from voc import V,I,ANI;from foxlat_tk import tk;from segpy import seg
ZB="""fflxffffxfrrffxfrrrxxfrr frxlfrxrffxfflxfflxffxrf xlfflfxrxxrxxxrfxfxfxfxx ffxrxfxxfrxxllffxxxffxff rrffflxfllfrxrrffxxrlfrf fxlrrlfxxxfffrxxrrfxflxx
frffrrrfxxxxxxrfxxxffrxr fxxrlflxrrfxxxxrfxxfrfrf xfxlxxrrrxfxrfxxxrffxxrx fxxlxfxfllxrrfxxxrrxxfff xxfxxfxxxxrfffxxxxfrrxxx rxrrfxlfffrrlxfrxfrrrffx
rxlllxfflfxrffxxxxxffllr fxrrxrfxrrfxxxffrlfxxrff lfrrxxrrlxrrfflfxffxrfrl rxxflfrxrffxxxxlfllxrffl rrlrrxrxffxxxlxfffxxxrlf lxlrrxxrfxfrrrfffflxfrxx
xxlxxflfrxxfllfxxfrfrffx xxfrlflrlrrxrxxxfxflfrxr rrxxlrlfllrxfrfxxfxfxrxf rrrrfffxrxfxxxrllfxfxfxx ffflffxrxxfxlrxxffxrxffx rfffllfrlfrxrxrxfxxxlrff
lrxflxfrxxlxfxxxxrxfxlxl xflxfffflrxffxrxlxxrxxrx rxxffflrfrxfxrxlfxrxrrxx xfxxrxrfxrrxrxxrxlfrrxrx xfxlxrffxrxxxlxfxrxxflxf rrxrxxxrfxrffxxffxrxxfrr""".split()
assert len(ZB)==30 and all(len(z)==24 for z in ZB)
import os
D_=os.path.dirname(os.path.abspath(__file__))+'/daten/';_q=pickle.load(open(D_+'fx.pkl','rb'));_o=np.load(D_+'fx.bin.npy');_b=np.memmap(D_+'fx.bin',np.uint8,'r')
E=[(cv2.imdecode(_b[_o[i]:_o[i+1]],1)[...,::-1],p,v,0) for i,(p,v) in enumerate(_q['p'])];MK=[None if x is None else (np.unpackbits(x[0])[:25600].reshape(160,160),dict(area=x[1])) for x in _q['m']];BL=_q['bl']
# Nur Ausschnitte, die nicht als schwebender Kopf enden: Portraits muessen bis zum unteren Bildrand reichen
NURKOPF={1198,1391,1882,1289,1413,884,1084,1578,1523,818,136,1421,581,959,1880,1021,312,836,465,1284,1427,950}
KOMP=[j for j in BL if MK[j] is not None and j not in NURKOPF and (E[j][1]!=1 or MK[j][0][-2:].mean()>.22)]
# Woerter, die das eigenstaendige Fuchs-Netz anders belegt (dort gibt es keine anderen Tiere)
FELL=dict(rot='cow',orange='sheep',gold='goat',braun='deer',grau='moose',weiss='bear',schwarz='wolf');LINKS,RECHTS,FLOCKEN=I['squirrel'],I['lion'],I['flock']
def lab(a):return cv2.cvtColor(np.ascontiguousarray(a),cv2.COLOR_RGB2LAB).astype(np.float32)
def art(a,k):
    L=lab(a);m=cv2.erode(k,np.ones((5,5),np.uint8))>0;m=m if m.sum()>100 else k>0;c=np.hypot(L[...,1]-128,L[...,2]-128)[m];l=np.median(L[...,0][m])/2.55;cm=np.percentile(c,65);h=np.degrees(np.arctan2(np.median((L[...,2]-128)[m]),np.median((L[...,1]-128)[m])))
    if cm<13:return 'weiss' if l>66 else 'schwarz' if l<27 else 'grau'
    if cm<21:return 'braun' if l<48 else 'gold' if h>70 else 'braun' if l<55 else 'gold'
    return 'gold' if h>69 and l>52 else 'rot' if h<53 else 'braun' if l<30 else 'orange'
def faerben(a,k,z,R):
    L=lab(a);A,B=L[...,1]-128,L[...,2]-128;c=np.hypot(A,B);w=np.clip((c-7)/12,0,1);m=cv2.GaussianBlur(k.astype(np.float32),(0,0),1.);l=L[...,0];j=R.uniform(.9,1.1)
    if z=='weiss':l2=l+(240-l)*(.3+.32*w)*j;q=1-.9*w
    elif z=='schwarz':l2=l*(.42*j)*(1-.12*w);q=.22*np.ones_like(w)
    elif z=='grau':l2=l*(1.02*j);q=1-.86*w
    elif z=='braun':l2=l*.74*j;q=1-.42*w
    elif z=='rot':l2=l*(1-.12*w);q=1+.2*w;A,B=A+w*9,B-w*7
    elif z=='gold':l2=l+w*18*j;q=np.ones_like(w);A,B=A-w*A*.5,B*1.05
    else:l2=l;q=np.ones_like(w);A,B=A+w*1,B+w*3
    l2=l2+(.55 if z in('weiss','schwarz') else .15)*(l-cv2.GaussianBlur(l,(0,0),3)) if z!='orange' else l2
    N=np.stack([np.clip(l2,0,255),np.clip(A*q+128,0,255),np.clip(B*q+128,0,255)],-1);N=L+(N-L)*m[...,None]
    return cv2.cvtColor(N.astype(np.uint8),cv2.COLOR_LAB2RGB)
def fellwahl(ist,R):
    if ist in('orange','rot','gold','braun') and R.random()<.62:
        return R.choice(['weiss','schwarz','grau','rot','gold','braun','orange'],p=[.24,.2,.18,.12,.1,.1,.06])
    return ist
def schatten(b,cx,y,w,h,s):
    m=np.zeros(b.shape[:2],np.float32);cv2.ellipse(m,(int(cx),int(y)),(max(2,int(w)),max(1,int(h))),0,0,360,1,-1);return (b*(1-s*cv2.GaussianBlur(m,(0,0),4))[...,None])
def wetter(im,R):
    r=R.random();t=[]
    if r<.09:   # Regen
        n=R.integers(90,260);m=np.zeros((160,160),np.float32);dx=R.integers(-4,5)
        for _ in range(n):
            x,y=R.integers(-5,165,2);l=R.integers(6,15);cv2.line(m,(int(x),int(y)),(int(x+dx*l/12),int(y+l)),float(R.uniform(.25,.7)),1,cv2.LINE_AA)
        im=im*.86+8;im=im+(225-im)*(cv2.GaussianBlur(m,(0,0),.5)*.75)[...,None];g=im.mean(2,keepdims=True);im=im*.75+g*.25;t=[I['rain']]
    elif r<.18:  # Nebel
        ys=np.linspace(1,.45,160)[:,None];d=R.uniform(.35,.6)*ys*(1+.25*cv2.resize(R.random((5,5)).astype(np.float32),(160,160),interpolation=cv2.INTER_CUBIC));f=np.array([205,210,214.])*R.uniform(.85,1.05);im=im+(f-im)*np.clip(d,0,.8)[...,None];t=[I['mist']]
    elif r<.26:  # Schneefall
        m=np.zeros((160,160),np.float32)
        for _ in range(R.integers(70,200)):
            x,y=R.integers(0,160,2);r0=float(R.choice([.8,1.,1.3,2.]));yy,xx=np.ogrid[max(0,y-6):min(160,y+7),max(0,x-6):min(160,x+7)];m[max(0,y-6):min(160,y+7),max(0,x-6):min(160,x+7)]=np.maximum(m[max(0,y-6):min(160,y+7),max(0,x-6):min(160,x+7)],R.uniform(.55,1)*np.exp(-((yy-y)**2+(xx-x)**2)/(2*(r0*.8)**2)))
        im=im+(250-im)*m[...,None];t=[FLOCKEN]
    return np.clip(im,0,255),t
def einsetzen(i,bg,btok,R):
    a=cv2.resize(np.ascontiguousarray(E[i][0]),(160,160),interpolation=cv2.INTER_AREA);k,g=MK[i];p=E[i][1];bl=BL[i];ist=art(a,k);z=fellwahl(ist,R);a=faerben(a,k,z,R) if z!=ist else a
    if R.random()<.5:a,k=a[:,::-1],k[:,::-1];bl={'l':'r','r':'l'}.get(bl,bl)
    k=np.ascontiguousarray(k);ys,xs=np.where(k>0);y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1;unten=k[-2:].mean()>.12 or p==1
    al=cv2.GaussianBlur(cv2.erode(k,np.ones((3,3),np.uint8)).astype(np.float32),(0,0),.8);sc=R.uniform(.72,1.12) if p==1 else R.uniform(.62,1.02);h=int((y1-y0)*sc);w=int((x1-x0)*sc);
    li=k[:,:2].mean()>.05;re=k[:,-2:].mean()>.05
    if li and re:h=int(h*166/w);w=166
    elif w>150 and not(li or re):h=int(h*150/w);w=150
    fa=cv2.resize(np.ascontiguousarray(a[y0:y1,x0:x1]),(w,h),interpolation=cv2.INTER_AREA).astype(np.float32);fm=cv2.resize(al[y0:y1,x0:x1],(w,h),interpolation=cv2.INTER_AREA)
    b=bg.astype(np.float32);b=cv2.GaussianBlur(b,(0,0),R.uniform(.6,2.8)) if p==1 or R.random()<.3 else b
    cx=int(R.normal(80,14));X=int(np.clip(cx-w//2,-w//6,160-w+w//6));X=-2 if li else 162-w if re else X;Y=160-h if unten else int(np.clip(R.uniform(.8,.95)*160-h,2,160-h))
    # Licht und Farbton an die Umgebung anpassen
    um=b[max(0,Y):,:].reshape(-1,3).mean(0);gl=um.mean();f=fa;ziel=np.clip((gl/118)**.55,.42,1.22);f=f*(1+(ziel-1)*.8);ton=um/max(1,gl);f=f*(1+(ton-1)*.26)
    if not unten:b=schatten(b,X+w/2,Y+h-2,w*.42,4,.4)
    o=b.copy();xa,xb,ya,yb=max(0,X),min(160,X+w),max(0,Y),min(160,Y+h);q=fm[ya-Y:yb-Y,xa-X:xb-X,None];o[ya:yb,xa:xb]=o[ya:yb,xa:xb]*(1-q)+f[ya-Y:yb-Y,xa-X:xb-X]*q
    o,t=wetter(o,R);T=[I['fuchszahl'],I['portrait' if p==1 else 'standing'],I['fuchszwei' if bl=='f' else 'fuchsdrei']]+([LINKS] if bl=='l' else [RECHTS] if bl=='r' else [])+[I[FELL[z]]]+t+btok
    return o.astype(np.uint8),T[:16]
ORT=['grass','meadow','field','forest','tree','mountain','lake','river','pond','ocean','beach','coast','desert','dune','sand','snow','winter','rock','cliff','canyon','autumn','sunset','sunrise','night','star','mist','storm','overcast','cloud','sunny','clear','road','path','flower','moss','waterfall','savanna','hill','valley','ice','bush','stream','street','garden','city','brick','wall','old']
GR=dict(wiese=['grass','meadow','field'],wald=['forest'],berge=['mountain'],see=['lake','river','pond'],meer=['ocean','beach','coast'],wueste=['desert','dune'],schnee=['snow','winter','ice'],fels=['rock','cliff','canyon'],herbst=['autumn'],abend=['sunset','sunrise'],nacht=['night','star'],nebel=['mist'],wolken=['overcast','storm'],blumen=['flower'],strasse=['road','path'],stadt=['street','city'],garten=['garden'])
def gruende():
    from voc import OBJ,GR as G2
    T,Q=pickle.load(open(D_+'alle.pkl','rb'));NEIN=set(OBJ)|G2['raum']|{I[w] for w in('sign','statue','door','window','stairs','church','tower','studio','product','advert','black','night') if w!='night'};O={I[w] for w in ORT};NO=set(ANI)|{I['bridge'],I['house'],I['barn'],I['boat'],I['aerial'],I['close'],I['pier'],I['fence']};G={k:[] for k in GR}
    for i,t in enumerate(T):
        s=set(t)
        if Q[i] not in(0,2) or s&NO or (Q[i]==2 and s&NEIN):continue
        for k,w in GR.items():
            if s&{I[x] for x in w}:G[k].append(i)
    return T,O,G

def werker(name,n,seed,zaehler,W):      # malt laufend neue Fuchs-Trainingsbilder in einen gemeinsamen Speicher
    from multiprocessing import shared_memory as sm
    cv2.setNumThreads(1);h=sm.SharedMemory(name=name);B=np.ndarray((n,128,128,3),np.uint8,h.buf);w=np.ndarray((n,16),np.int64,h.buf,n*128*128*3);R=np.random.default_rng(seed);T,O,G=gruende();o=np.load(D_+'alle.bin.npy');bb=np.memmap(D_+'alle.bin',np.uint8,'r');J=list(KOMP);X=lambda i:cv2.imdecode(bb[o[i]:o[i+1]],1)[...,::-1];pe=np.array([2. if i in BL else 1. for i in range(len(E))]);pe/=pe.sum()
    global GR_
    def jit(a):
        if R.random()<.45:a=np.clip(a.astype(np.float32)*R.uniform(.9,1.1)*R.uniform(.97,1.03,3)+R.uniform(-6,6),0,255).astype(np.uint8)
        return a
    def echt(i):
        a,p,v,_=E[i];a=cv2.resize(np.ascontiguousarray(a),(160,160),interpolation=cv2.INTER_AREA);t=[I['fuchszahl'],I['portrait' if p==1 else 'standing']];bl=BL.get(i);fl=R.random()<.5
        if bl:v=1 if bl=='f' else 2
        if v:t.append(I[['','fuchszwei','fuchsdrei'][v]])
        if bl in('l','r'):t.append(LINKS if (bl=='l')!=fl else RECHTS)
        s=tk(a)
        if MK[i]:
            k=MK[i][0];ist=art(a,k);z=ist
            if bl:z=fellwahl(ist,R) if R.random()<.7 else ist
            if z!=ist:a=faerben(a,k,z,R)
            if bl or .12<MK[i][1]['area']<.75:t.append(I[FELL[z]])
        S=int(160*R.uniform(.85,1));y,x=R.integers(0,161-S,2);a=a[y:y+S,x:x+S]
        return jit(a[:,::-1] if fl else a),t+s
    def komp():
        K=list(GR);k=K[R.choice(len(K))];b=G[k][R.integers(len(G[k]))];bt=[x for x in T[b] if x in O]
        if len(bt)>7:bt=[bt[q] for q in sorted(R.choice(len(bt),7,replace=False))]
        bg=X(b);bg=bg[:,::-1] if R.random()<.5 else bg;a,t=einsetzen(J[R.integers(len(J))],bg,bt,R);S=int(160*R.uniform(.93,1));y=160-S;x=R.integers(0,161-S);return jit(a[y:y+S,x:x+S]),t
    k=0
    while True:
        try:a,t=echt(int(R.choice(len(E),p=pe))) if R.random()<.45 else komp()
        except Exception:continue
        j=(k*W[1]+W[0])%n;a=cv2.resize(np.ascontiguousarray(a),(128,128),interpolation=cv2.INTER_AREA)
        if R.random()<.22:a=seg(a)[2];t=[I['flaechenmodus']]+t      # Flaechen-Fassung fuer die Fuchs-Collage
        B[j]=a;t=t[:16];w[j]=0;w[j,:len(t)]=t;k+=1
        with zaehler.get_lock():zaehler.value+=1
