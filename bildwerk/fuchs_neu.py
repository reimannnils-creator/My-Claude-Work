# Evara Fuchs: Fuchs-Teile aus Open Images (CC BY 2.0, von Menschen gezeichnete Masken) als Farbflaechen mit Verlauf -> oi/fuchsvorl.pkl [(Art, Blick, Fell, WEBP-RGBA, Foto-Id)]
import sys;sys.path.insert(0,'gpu');import pickle,cv2,numpy as np,io,requests;from PIL import Image;from verlauf import flaechen
P='10ro 27fo 138fo 152lg 161fb 163rb 167fs 187fg 192rb 200ro 218rg 233rr 237fb 243fo 246fo 250lo 263fw 270fg 276fo 300fr 301lo 303fo 304ro 307lk 309lo 318ls 320fo 340lo 357fb 361lo 352rr 368fs 376fo 383fg 108lb'
S='36lw 100fw 215rw 222fw 365rw 299fs 3ro 22fo 38lo 39fo 46lo 51ro 61rg 62lo 66rr 79fr 87lr 95rr 99lb 104rg 110ro 113lb 137rg 145rg 158rs 169rg 171lo 202rb 205rb 212lo 219rg 220rk 241fo 245rr 256lk 273fs 274fg 275lo 298ls 302rr 326rg 337fg 339lb 347ro 353lg 372lr 374rr 381rr 392fo 394fr 397lg 407rs 84lo 210fs 182ls 140rk 6fr 32rb 50rb 160fs 225rg 228lo 244lo 334rb'
KOPF='36lw:0,0,.42,.42 100fw:0,0,.7,.7 365rw:.5,0,1,.5 273fs:.18,0,.85,.67 298ls:0,0,.5,.5 158rs:.42,0,1,.58 182fs:0,0,.62,.62 210fs:0,0,.72,.72 394fr:.18,0,.82,.64 241fo:0,0,.62,.62 95rr:.36,0,1,.64 381rr:.52,.05,1,.53 62lo:0,0,.55,.55 353lg:.1,0,.8,.7 160fs:.1,0,.8,.7 46lo:0,0,.62,.62 245rr:.36,0,1,.64 39fo:.1,0,.75,.65 99lb:.1,0,.75,.65 212lo:.15,0,.8,.65'
F=dict(o='orange',r='rot',g='gold',b='braun',s='grau',k='schwarz',w='weiss');R=pickle.load(open('oi/fuchs_roh.pkl','rb'))
def teil(a,m,w=0,B=None):
    G=256
    if w:      # weisses Fell: Farbstich entfernen
        q=np.percentile(a[m>127],80,axis=0);a=a*(q.max()/q)*min(1.35,232/q.max());g=a.mean(2,keepdims=True);a=np.clip(g+(a-g)*.55,0,255).astype(np.uint8)
    a=cv2.resize(a,(G,G),interpolation=cv2.INTER_AREA);m=((cv2.resize(m,(G,G),interpolation=cv2.INTER_AREA)>127)*255).astype(np.uint8);n_,l_,s_,_=cv2.connectedComponentsWithStats(m);g=1+int(np.argmax(s_[1:,4]));m[(l_!=g)]=0;rand=np.pad(m,3,mode='edge');e=cv2.erode(rand,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)))[3:-3,3:-3];in_=cv2.erode(rand,np.ones((3,3),np.uint8),iterations=3)[3:-3,3:-3]
    f=a.astype(np.float32);w=(in_>0).astype(np.float32);fz=f*w[...,None]
    for s in(1.5,3,6,14):b=cv2.GaussianBlur(w,(0,0),s);q=cv2.GaussianBlur(fz,(0,0),s)/np.maximum(b,1e-4)[...,None];t=(w==0)&(b>.02);f[t]=q[t];w[t]=1;fz=f*w[...,None]
    f[w==0]=f[in_>0].mean(0);fl=flaechen(np.clip(f,0,255).astype(np.uint8),44.,4)[1];al=cv2.GaussianBlur(e.astype(np.float32),(0,0),.8);xs=np.where((al>128).any(0))[0]
    if B is not None and (B[0]<.012 or B[1]>.988):d=-int(xs.min())-2 if B[0]<.012 else G+1-int(xs.max());fl=np.roll(fl,d,1);al=np.roll(al,d,1)      # vom Fotorand abgeschnittene Seite ganz an den Bildrand
    x=io.BytesIO();Image.fromarray(np.dstack([fl,al.round().astype(np.uint8)])).save(x,'WEBP',quality=46,method=6,alpha_quality=80);return x.getvalue()
N=[]
for art,L in(('p',P),('s',S)):
    for q in L.split():i=int(q[:-2]);r=R[i];N.append((art,q[-2],F[q[-1]],teil(cv2.imdecode(np.frombuffer(r[3],np.uint8),1)[...,::-1],cv2.imdecode(np.frombuffer(r[4],np.uint8),0),q[-1]=='w',r[2][1]),r[1]))
for q in KOPF.split():       # Kopf aus dem Originalfoto neu ausschneiden
    q,b=q.split(':');i=int(q[:-2]);u0,v0,u1,v1=map(float,b.split(','));r=R[i];(t_,B)=r[2];im=cv2.imdecode(np.frombuffer(requests.get(f'https://open-images-dataset.s3.amazonaws.com/train/{r[1]}.jpg',timeout=30).content,np.uint8),1);H,W=im.shape[:2];x0,x1,y0,y1=B[0]*W,B[1]*W,B[2]*H,B[3]*H;t=max(x1-x0,y1-y0)*1.06;X,Y=(x0+x1)/2-t/2,(y0+y1)/2-t/2;X+=u0*t;Y+=v0*t;c=t*(u1-u0);A=np.float32([[384/c,0,-X*384/c],[0,384/c,-Y*384/c]])
    a=cv2.warpAffine(im if c>300 else im,A,(384,384),flags=cv2.INTER_AREA if c>384 else cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT);M=cv2.resize(cv2.imdecode(np.frombuffer(r[4],np.uint8),0)[int(v0*384):int(v1*384),int(u0*384):int(u1*384)],(384,384),interpolation=cv2.INTER_CUBIC);N.append(('p',q[-2],F[q[-1]],teil(a[...,::-1],M,q[-1]=='w'),r[1]));print(q,round(c),end=' ')
pickle.dump(N,open('oi/fuchsvorl.pkl','wb'));print(len(N),sum(len(q[3]) for q in N)/1e3,'KB')
o=[]
for q in N:a=np.array(Image.open(io.BytesIO(q[3])).convert('RGBA')).astype(np.float32);b=(a[...,:3]*a[...,3:]/255+np.array([215,205,220])*(1-a[...,3:]/255)).astype(np.uint8)[...,::-1].copy();b=cv2.resize(b,(150,150),interpolation=cv2.INTER_AREA);cv2.putText(b,q[0]+q[1]+' '+q[2],(2,12),0,.4,(200,0,0),1);o.append(b)
while len(o)%13:o.append(o[0]*0+255)
cv2.imwrite('/tmp/fuchsteile.jpg',np.vstack([np.hstack(o[i:i+13]) for i in range(0,len(o),13)]),[1,86])
