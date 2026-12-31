import numpy as np,cv2,pickle,sys
from maske import E;from voc import V,I,ANI;from foxlat_tk import tk
ZB="""fflxffffxfrrffxfrrrxxfrr frxlfrxrffxfflxfflxffxrf xlfflfxrxxrxxxrfxfxfxfxx ffxrxfxxfrxxllffxxxffxff rrffflxfllfrxrrffxxrlfrf fxlrrlfxxxfffrxxrrfxflxx
frffrrrfxxxxxxrfxxxffrxr fxxrlflxrrfxxxxrfxxfrfrf xfxlxxrrrxfxrfxxxrffxxrx fxxlxfxfllxrrfxxxrrxxfff xxfxxfxxxxrfffxxxxfrrxxx rxrrfxlfffrrlxfrxfrrrffx
rxlllxfflfxrffxxxxxffllr fxrrxrfxrrfxxxffrlfxxrff lfrrxxrrlxrrfflfxffxrfrl rxxflfrxrffxxxxlfllxrffl rrlrrxrxffxxxlxfffxxxrlf lxlrrxxrfxfrrrfffflxfrxx
xxlxxflfrxxfllfxxfrfrffx xxfrlflrlrrxrxxxfxflfrxr rrxxlrlfllrxfrfxxfxfxrxf rrrrfffxrxfxxxrllfxfxfxx ffflffxrxxfxlrxxffxrxffx rfffllfrlfrxrxrxfxxxlrff
lrxflxfrxxlxfxxxxrxfxlxl xflxfffflrxffxrxlxxrxxrx rxxffflrfrxfxrxlfxrxrrxx xfxxrxrfxrrxrxxrxlfrrxrx xfxlxrffxrxxxlxfxrxxflxf rrxrxxxrfxrffxxffxrxxfrr""".split()
assert len(ZB)==30 and all(len(z)==24 for z in ZB)
S=pickle.load(open('data/foxausw.pkl','rb'));MK=pickle.load(open('data/foxmask.pkl','rb'));BL={S[k]:c for k,c in enumerate(''.join(ZB)) if c!='x'}   # Bildnummer -> f/l/r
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
ORT=['grass','meadow','field','forest','tree','mountain','lake','river','pond','ocean','beach','coast','desert','dune','sand','snow','winter','rock','cliff','canyon','autumn','sunset','sunrise','night','star','mist','storm','overcast','cloud','sunny','clear','road','path','flower','moss','waterfall','savanna','hill','valley','ice','bush','stream']
GR=dict(wiese=['grass','meadow','field'],wald=['forest'],berge=['mountain'],see=['lake','river','pond'],meer=['ocean','beach','coast'],wueste=['desert','dune'],schnee=['snow','winter','ice'],fels=['rock','cliff','canyon'],herbst=['autumn'],abend=['sunset','sunrise'],nacht=['night','star'],nebel=['mist'],wolken=['overcast','storm'],blumen=['flower'],strasse=['road','path'])
def gruende():
    T=pickle.load(open('data/tok.pkl','rb'));O={I[w] for w in ORT};NO=set(ANI)|{I['bridge'],I['house'],I['barn'],I['boat'],I['aerial'],I['close'],I['pier'],I['fence']};G={k:[] for k in GR}
    for i,t in enumerate(T):
        s=set(t)
        if s&NO:continue
        for k,w in GR.items():
            if s&{I[x] for x in w}:G[k].append(i)
    return T,O,G
if __name__=='__main__':
    print('Freisteller',len(BL),{c:sum(v==c for v in BL.values()) for c in 'flr'});T,O,G=gruende();print({k:len(v) for k,v in G.items()});X=np.load('data/x160.npy',mmap_mode='r');R=np.random.default_rng(4);K=list(G);J=list(BL);O_=[]
    from collections import Counter;print(Counter(art(cv2.resize(np.ascontiguousarray(E[i][0]),(160,160),interpolation=cv2.INTER_AREA),MK[i][0]) for i in J))
    for n in range(84):
        k=K[n%len(K)];b=G[k][R.integers(len(G[k]))];bt=[x for x in T[b] if x in O][:7];im,t=einsetzen(J[R.integers(len(J))],X[b],bt,R);O_.append(im)
        if n<8:print(' '.join(V[x] for x in t))
    cv2.imwrite('/tmp/ks.png',np.vstack([np.hstack(O_[a:a+14]) for a in range(0,84,14)])[...,::-1])
