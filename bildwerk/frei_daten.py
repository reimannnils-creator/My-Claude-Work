# Trainingspaket fuer den Freisteller: Bild 288x288 (JPEG) + Maske (PNG) aus COCO (freie Lizenzen), Oxford Pets und den eigenen Fuechsen
import pickle,cv2,numpy as np,requests,tarfile,io,os,time
from concurrent.futures import ThreadPoolExecutor as TP
cv2.setNumThreads(1);S=288;s=requests.Session();s.mount('http://',requests.adapters.HTTPAdapter(pool_maxsize=24));O=[]
def passen(im,m,sp=.12):       # quadratisch um das Motiv, mit etwas Umgebung; Rand wird gespiegelt nie, sondern verkleinert
    h,w=im.shape[:2];ys,xs=np.where(m>127)
    if len(ys)<200:return None
    q=min(h,w);cy,cx=(ys.min()+ys.max())//2,(xs.min()+xs.max())//2;g=max(ys.max()-ys.min(),xs.max()-xs.min())
    if g>q*1.02:                # Motiv passt nicht in ein Quadrat: ganzes Bild stauchen
        a,b=im,m
    else:
        y=int(np.clip(cy-q//2,0,h-q));x=int(np.clip(cx-q//2,0,w-q));a,b=im[y:y+q,x:x+q],m[y:y+q,x:x+q]
    f=(b>127).mean()
    if not .03<f<.85:return None
    a=cv2.resize(a,(S,S),interpolation=cv2.INTER_AREA);b=cv2.resize(b,(S,S),interpolation=cv2.INTER_AREA)
    return cv2.imencode('.jpg',a,[1,90])[1].tobytes(),cv2.imencode('.png',b)[1].tobytes()
def coco(a):
    for _ in range(3):
        try:
            r=s.get(a[0],timeout=20)
            if r.ok:
                im=cv2.imdecode(np.frombuffer(r.content,np.uint8),1);m=np.zeros(im.shape[:2],np.uint8)
                for P in [a[1]]+a[2]:cv2.fillPoly(m,[np.round(np.array(p).reshape(-1,2)*8).astype(np.int32) for p in P],255,cv2.LINE_AA,3)
                r=passen(im,m);return r and (*r,'coco_'+a[3])
        except Exception:time.sleep(.5)
W=pickle.load(open('frei/coco/wahl.pkl','rb'));t=time.time()
with TP(20) as e:O+=[x for x in e.map(coco,W) if x]
print('COCO',len(O),round(time.time()-t),flush=True)
if not os.path.exists('frei/pets.tgz'):
    with requests.get('https://www.robots.ox.ac.uk/~vgg/data/pets/data/images.tar.gz',stream=True,timeout=60) as r:
        with open('frei/pets.t','wb') as f:
            for c in r.iter_content(1<<20):f.write(c)
    os.replace('frei/pets.t','frei/pets.tgz')
T={}
with tarfile.open('frei/pann.tgz') as t_:
    for m in t_:
        n=os.path.basename(m.name)
        if '/trimaps/' in m.name and n.endswith('.png') and not n.startswith('.'):T[n[:-4]]=t_.extractfile(m).read()
print('Trimaps',len(T),flush=True)
with tarfile.open('frei/pets.tgz') as t_:
    for m in t_:
        n=os.path.basename(m.name)[:-4]
        if m.name.endswith('.jpg') and n in T:
            im=cv2.imdecode(np.frombuffer(t_.extractfile(m).read(),np.uint8),1);k=cv2.imdecode(np.frombuffer(T[n],np.uint8),0)
            if im is None or im.shape[:2]!=k.shape:continue
            a=np.where(k==1,255,np.where(k==3,150,0)).astype(np.uint8);a=cv2.GaussianBlur(a,(0,0),1.2)   # 3 = Randstreifen
            r=passen(im,a)
            if r:O.append((*r,'pet'))
print('mit Haustieren',len(O),flush=True)
import sys;sys.path.insert(0,'.');sys.path.insert(0,'gpu')
import foxgpu
for i in foxgpu.BL:
    if foxgpu.MK[i] is None:continue
    a=foxgpu.E[i][0][...,::-1];k=foxgpu.MK[i][0].astype(np.uint8)*255;a=np.ascontiguousarray(a);k=cv2.GaussianBlur(cv2.resize(k,a.shape[1::-1],interpolation=cv2.INTER_CUBIC),(0,0),1.)
    O.append((cv2.imencode('.jpg',cv2.resize(a,(S,S),interpolation=cv2.INTER_CUBIC),[1,93])[1].tobytes(),cv2.imencode('.png',cv2.resize(k,(S,S)))[1].tobytes(),'fuchs'))
np.random.default_rng(0).shuffle(O);o=np.cumsum([0]+[len(x)  for a in O for x in a[:2]]);open('gpu/daten/frei.bin','wb').write(b''.join(x for a in O for x in a[:2]));np.save('gpu/daten/frei.bin.npy',o);pickle.dump([a[2] for a in O],open('gpu/daten/frei.pkl','wb'));print('fertig',len(O),o[-1]/1e6,'MB')
r=np.random.default_rng(1).choice(len(O),40,replace=False);Z=[]
for i in r:
    a=cv2.imdecode(np.frombuffer(O[i][0],np.uint8),1);k=cv2.imdecode(np.frombuffer(O[i][1],np.uint8),0)[...,None]/255;Z.append(cv2.resize((a*k+np.array([90,0,200])*(1-k)).astype(np.uint8),(150,150)))
cv2.imwrite('/tmp/frei.jpg',np.vstack([np.hstack(Z[j:j+10]) for j in range(0,40,10)]))
