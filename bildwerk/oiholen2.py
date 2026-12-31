# Open-Images-Objekte laden, auf das Motiv zuschneiden, Farbe und Aufnahmeart bestimmen
import pickle,sys,cv2,numpy as np,requests,time,os
from concurrent.futures import ThreadPoolExecutor as TP
from voc import I,V,ANI,OBJ,GR
from oiwahl import KL
cv2.setNumThreads(1);import threading;_L=threading.local()
def gesicht(a):
    if not hasattr(_L,'c'):_L.c=[cv2.CascadeClassifier('oi/xml/'+f'haarcascade_{q}.xml') for q in('frontalface_alt2','profileface')]
    g=cv2.equalizeHist(cv2.cvtColor(cv2.resize(a,(200,200),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2GRAY));return any(len(c.detectMultiScale(g,1.15,4,0,(24,24)))>0 for c in _L.c)
s=requests.Session();s.mount('https://',requests.adapters.HTTPAdapter(pool_maxsize=40))
def farbe(a):                  # haeufigster Farbname in einem Ausschnitt (BGR)
    h=cv2.cvtColor(cv2.resize(a,(24,24),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2HSV).reshape(-1,3).astype(int);H,S,Vv=h.T;n=np.full(len(h),'gray',object)
    n[Vv<55]='black';w=(S<38)&(Vv>185);n[w]='white';c=(S>=70)&(Vv>=55)
    for a0,a1,k in((0,8,'red'),(8,20,'orange'),(20,34,'yellow'),(34,85,'green'),(85,130,'blue'),(130,150,'purple'),(150,171,'pink'),(171,181,'red')):n[c&(H>=a0)&(H<a1)]=k
    n[c&(H>=5)&(H<22)&(Vv<165)]='brown';n[(S>=38)&(S<90)&(H>=10)&(H<30)&(Vv>150)]='beige';k,z=np.unique(n.astype(str),return_counts=True);j=z.argmax();b=[(q,int(m)) for q,m in zip(k,z) if q not in('gray','black','white','beige')];b.sort(key=lambda x:-x[1])
    if b and b[0][1]>len(h)*.3:return b[0][0]
    return k[j] if z[j]>len(h)*.42 else None
def rand(a):                   # einfarbiger Hintergrund? -> Studio
    g=cv2.resize(a,(64,64),interpolation=cv2.INTER_AREA).astype(np.float32);r=np.concatenate([g[:5].reshape(-1,3),g[:,:4].reshape(-1,3),g[:,-4:].reshape(-1,3)]);return r.std(0).mean()<11,r.mean(0)
def eins(x):
    i,(k,B)=x;hq=int(i[-3:],16)%4==0
    if k in('Lipstick','Fashion accessory'):return None
    for _ in range(3):
        try:
            r=s.get(f'https://open-images-dataset.s3.amazonaws.com/train/{i}.jpg',timeout=25)
            if r.status_code!=200:return None
            im=cv2.imdecode(np.frombuffer(r.content,np.uint8),1 if hq else cv2.IMREAD_REDUCED_COLOR_2);break
        except Exception:time.sleep(.5)
    else:return None
    if im is None:return None
    H,W=im.shape[:2];e=1 if hq else 2;b=next(q for q in B if q[0]==k);x0,x1,y0,y1=b[1]*W,b[2]*W,b[3]*H,b[4]*H;bw,bh=x1-x0,y1-y0;q=min(H,W);t=max(bw,bh);m=I[KL[k][0]]
    gross=m in GR['fahrzeug'] or m in GR['stadt'] or m in GR['raum'] or m in(I['house'],I['boat'],I['lighthouse'])
    if t>q*(1.45 if gross else 1.15):return None
    c=int(min(q,max(t*(1.35 if gross else 1.22),q*.42,200/e)))
    if c<200/e:return None
    X=int(np.clip((x0+x1)/2-c/2,0,W-c));Y=int(np.clip((y0+y1)/2-c/2,0,H-c));a=im[Y:Y+c,X:X+c]
    g=a[::4,::4].astype(np.int16)
    if np.abs(g[...,0]-g[...,2]).mean()<2.5 and np.abs(g[...,1]-g[...,2]).mean()<2.5:return None        # schwarzweiss
    if a.std()<14 or cv2.Laplacian(cv2.resize(cv2.cvtColor(a,cv2.COLOR_BGR2GRAY),(200,200),interpolation=cv2.INTER_AREA),cv2.CV_32F).std()<5:return None
    if m not in ANI and not gross and gesicht(a):return None
    T=[m];d=.16;p=im[int(y0+bh*d):int(y1-bh*d)+1,int(x0+bw*d):int(x1-bw*d)+1];f=farbe(p) if p.size else None
    if f and m not in GR['raum']:T.append(I[f])
    for q_ in B:
        o=I[KL[q_[0]][0]];cx,cy=(q_[1]+q_[2])/2*W,(q_[3]+q_[4])/2*H
        if o not in T and X<cx<X+c and Y<cy<Y+c:T.append(o)
    st,rc=rand(a)
    if st and not gross and m not in ANI:
        T+=[I['studio'],I['product']]
        rf='white' if rc.min()>200 else 'black' if rc.max()<50 else None
        if rf and I[rf] not in T:T.append(I[rf])
    if bw*bh>.62*c*c:T.append(I['close'])
    if m in OBJ and sum(I[KL[z[0]][0]]==m for z in B)==1 and I['single'] not in T:T.append(I['single'])
    J=lambda n,q:cv2.imencode('.jpg',cv2.resize(a,(n,n),interpolation=cv2.INTER_AREA if c>=n else cv2.INTER_CUBIC),[1,q])[1].tobytes()
    return i,T,J(256,90),(J(512,88) if c>=440 and hq else None),k
if __name__=='__main__':
    W=list(pickle.load(open('oi/wahl2.pkl','rb')).items());__import__('random').Random(5).shuffle(W);t=time.time();n=0
    for a in range(int(sys.argv[1])*4000,len(W),8000):
        z=f'oi/neu{a//4000:02d}.pkl'
        if os.path.exists(z):continue
        with TP(28) as e:o=[r for r in e.map(eins,W[a:a+4000]) if r]
        pickle.dump(o,open(z+'.t','wb'));os.replace(z+'.t',z);n+=len(o);print(a,len(o),n,round(time.time()-t),'s',flush=True)
    print('FERTIG',flush=True)
