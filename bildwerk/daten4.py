# Alle Trainingsfotos fuer 'alles' in ein Paket: alte Landschaften/Tiere (Woerter neu gelesen), neue gemeinfreie Fotos, Open-Images-Objekte, Haustiere, Produktbilder
import pickle,glob,re,os,cv2,numpy as np,tarfile,random,sys
from collections import Counter
from voc import *;from voc import cap2
cv2.setNumThreads(2);R=np.random.default_rng(4)
class Datei:            # JPEGs sofort auf die Platte, damit der Speicher reicht
    def __init__(s,p):s.f=open(p,'wb+');s.o=[0]
    def append(s,b):s.f.write(b);s.o.append(s.o[-1]+len(b))
    def __len__(s):return len(s.o)-1
    def __getitem__(s,i):
        s.f.flush();return os.pread(s.f.fileno(),s.o[i+1]-s.o[i],s.o[i])
S=Datei('gpu/daten/alle.bin.neu');T=[];Q=[];HI=[];HT=[]     # JPEGs, Woerter, Quelle
# A: Reihenfolge des alten Pakets nachbauen (build.py)
F=sorted(glob.glob('data/[0-9]*.pkl'));I2=[f for f in sorted(glob.glob('inat/*.pkl')) if not any(q in f for q in('foxmehr','deer3','deer4','elephant2','wolf2'))];L=[]
for f in F:
    for k,c,j,off,l in pickle.load(open(f,'rb')):L.append((0,cap(c),cap2(c,5)))
for f in I2:
    k=re.sub(r'\d','',os.path.basename(f)[:-4]);n=len(pickle.load(open(f,'rb')));L+=[(1,[I[k]],None)]*n
np.random.default_rng(0).shuffle(L);alt=pickle.load(open('data/tok.pkl','rb'));L=[l for l in L if len(l[1])];print('alt',len(alt),'nachgebaut',len(L))
o=np.load('gpu/daten/bilder.bin.npy');b=np.memmap('gpu/daten/bilder.bin',np.uint8,'r');i=j=ok=0;neu=[];ART=[]
while i<len(alt) and j<len(L):       # einzelne unlesbare Bilder ueberspringen
    a=alt[i];l=L[j]
    if (l[0]==0 and list(l[1])==list(a)) or (l[0]==1 and a[0]==l[1][0] and len(a)>1 and a[1]==I['animal']):neu.append(l[2] or a);ART.append(l[0]);i+=1;j+=1;ok+=1
    else:j+=1
print('zugeordnet',ok,'von',len(alt))
if ok<len(alt)*.99:sys.exit('Zuordnung unsicher')
neu+=alt[len(neu):];ART+=[0]*(len(alt)-len(ART))
for i in range(len(alt)):S.append(bytes(b[o[i]:o[i+1]]));T.append(neu[i][:18]);Q.append(ART[i])
o=np.load('gpu/daten/bilder2.bin.npy');b=np.memmap('gpu/daten/bilder2.bin',np.uint8,'r');t2=pickle.load(open('gpu/daten/tok2.pkl','rb'))
for i in range(len(t2)):S.append(bytes(b[o[i]:o[i+1]]));T.append(t2[i]);Q.append(1)
# C: neue gemeinfreie Fotos, haeufige Motive ausgeduennt
A=[]
for f in sorted(glob.glob('neu/*.pkl')):
    for r in pickle.load(open(f,'rb')):
        q=cap2(r[4],5) if len(r[4])<295 else r[1];q=[x for x in (q or r[1])]
        q=[x for x in r[1] if not(x==I['lake'] and 'lake' not in r[4])]
        if any(x>=NEU0 for x in q):A.append((r[2],q,r[3]))
C=Counter(x for a in A for x in a[1]);print('neu',len(A));p=np.array([max((2500/C[x])**.55 for x in a[1] if x>=NEU0) for a in A]);p=np.minimum(p*float(sys.argv[1] if len(sys.argv)>1 else 1.),1);w=R.random(len(A))<p;print('davon',w.sum())
for a,k in zip(A,w):
    if k:
        S.append(a[0]);T.append(a[1][:18]);Q.append(2)
        if a[2]:HI.append(a[2]);HT.append(a[1][:16])
# D: Open Images
del A
def oi():
    for f in sorted(glob.glob('oi/teil*.pkl')):yield from pickle.load(open(f,'rb'))
OID=[]
for i_,t,j_,h,k in oi():
    OID.append(i_)
    S.append(j_);T.append(t[:16]);Q.append(3)
    if h:HI.append(h);HT.append(t[:16])
# E: Haustiere mit Namen (Oxford Pets: Katzenrassen gross geschrieben) + ausgeschnittene Motive auf Studio- und Werbehintergruenden
# Hintergruende fuer Produktbilder: selbst gerechnete Studio- und Werbeverlaeufe oder unscharfe echte Fotos (keine erzeugten Texturen im Training)
FW=dict(white=(246,246,246),gray=(150,152,155),black=(22,22,25),pink=(190,170,240),blue=(205,140,70),yellow=(60,205,245),green=(140,190,120),orange=(60,140,245),purple=(190,90,130),beige=(195,215,232),red=(50,45,200),turquoise=(190,185,60))
yy,xx=np.mgrid[:160,:160].astype(np.float32)/160
def verlauf(c,R):
    c=np.float32(FW[c])*R.uniform(.88,1.08)*R.uniform(.96,1.04,3);k=R.random()
    if k<.4:h=R.uniform(.55,.8);l=1.04-R.uniform(.05,.3)*np.clip((yy-h)/.25,0,1)*np.clip((1.15-yy)/.4,0,1)-R.uniform(0,.12)*yy
    elif k<.8:q=R.uniform(.2,.6);l=1.12-np.hypot(xx-R.uniform(.3,.7),yy-R.uniform(.2,.6))*q
    else:a=R.uniform(0,6.28);l=1+R.uniform(.05,.25)*((xx-.5)*np.cos(a)+(yy-.5)*np.sin(a))*2
    return np.clip(c[None,None]*l[...,None],0,255)
def werbung(R,unscharf):
    k=R.random();c=[*FW];a,b=[c[i] for i in R.permutation(len(c))[:2]];g=verlauf(a,R);t=[I['advert'],I['product']];B=np.float32(FW[b])
    if k<.25:       # Lichtkreise
        for _ in range(int(R.integers(12,40))):
            m=np.zeros((160,160),np.float32);cv2.circle(m,tuple(int(v) for v in R.integers(0,160,2)),int(R.integers(4,17)),1.,-1,16);g+= (B*R.uniform(.9,1.2)-g)*(cv2.GaussianBlur(m,(0,0),R.uniform(.6,2.5))*R.uniform(.15,.55))[...,None]
        t+=[I['shiny']]
    elif k<.45:     # Strahlen
        w=np.arctan2(yy-.75,xx-.5);m=(np.sin(w*int(R.integers(8,22))+R.random()*6)>0).astype(np.float32);g+=(B-g)*(cv2.GaussianBlur(m,(0,0),.8)*R.uniform(.15,.5))[...,None];t+=[I[b]]
    elif k<.6:      # Farbflaechen schraeg
        s=R.uniform(-1,1);m=np.clip(((yy-.5)-s*(xx-.5)-R.uniform(-.2,.3))*120,0,1);g+=(verlauf(b,R)-g)*m[...,None];t+=[I[a],I[b]]
    elif k<.72:     # Podest
        h=int(R.uniform(.68,.8)*160);cv2.ellipse(g,(80,h),(int(R.integers(48,74)),int(R.integers(10,18))),0,0,360,tuple(float(v) for v in np.clip(B*.9,0,255)),-1,16);t+=[I[a]]
    else:return unscharf(R),t+[I['blurred']]
    return np.clip(g,0,255),t
UN=[z for z in range(len(S)) if Q[z]==2]
def unscharf(R):
    a=cv2.imdecode(np.frombuffer(S[UN[int(R.integers(len(UN)))]],np.uint8),1);return cv2.GaussianBlur(a,(0,0),R.uniform(3,8)).astype(np.float32)
CO={'bicycle':'bicycle','car':'car','motorcycle':'motorcycle','airplane':'airplane','bus':'bus','train':'train','truck':'truck','boat':'boat','traffic light':'trafficlight','stop sign':'sign','bench':'bench','bird':'bird','cat':'cat','dog':'dog','horse':'horse','sheep':'sheep','cow':'cow','elephant':'elephant','bear':'bear','zebra':'zebra','giraffe':'giraffe','backpack':'backpack','umbrella':'umbrella','handbag':'bag','suitcase':'suitcase','sports ball':'ball','kite':'kite','bottle':'bottle','wine glass':'glass','cup':'cup','fork':'fork','knife':'knife','spoon':'spoon','bowl':'bowl','banana':'banana','apple':'apple','sandwich':'burger','orange':'orangefruit','broccoli':'vegetable','carrot':'vegetable','pizza':'pizza','donut':'donut','cake':'cake','chair':'chair','potted plant':'plant','tv':'screen','laptop':'laptop','mouse':'computermouse','remote':'device','keyboard':'keyboard','cell phone':'phone','microwave':'device','oven':'device','toaster':'device','refrigerator':'device','book':'book','clock':'clock','vase':'vase','scissors':'scissors','teddy bear':'teddy','hair drier':'device'}
from oiholen import farbe
E_=[]
FO=np.load('gpu/daten/frei.bin.npy');FB=np.memmap('gpu/daten/frei.bin',np.uint8,'r');FK=pickle.load(open('gpu/daten/frei.pkl','rb'))
for i,k in enumerate(FK):
    if k.startswith('coco_') and k[5:] in CO:E_.append((CO[k[5:]],cv2.imdecode(FB[FO[2*i]:FO[2*i+1]],1),cv2.imdecode(FB[FO[2*i+1]:FO[2*i+2]],0)))
if not os.path.exists('frei/pets_namen.pkl'):
    from concurrent.futures import ThreadPoolExecutor as TP
    P=[]
    with tarfile.open('frei/pets.tgz') as t_:
        for m in t_:
            if m.name.endswith('.jpg'):
                im=cv2.imdecode(np.frombuffer(t_.extractfile(m).read(),np.uint8),1)
                if im is None:continue
                h,w=im.shape[:2];q=min(h,w);y,x=int((h-q)*.4),(w-q)//2;P.append(('cat' if os.path.basename(m.name)[0].isupper() else 'dog',cv2.imencode('.jpg',cv2.resize(im[y:y+q,x:x+q],(160,160),interpolation=cv2.INTER_AREA),[1,93])[1].tobytes()))
    pickle.dump(P,open('frei/pets_namen.pkl','wb'))
for k,j_ in pickle.load(open('frei/pets_namen.pkl','rb')):
    a=cv2.imdecode(np.frombuffer(j_,np.uint8),1);f=farbe(a[50:120,40:120]);S.append(j_);T.append([I[k]]+([I[f]] if f else [])+[I['close']]*0);Q.append(4)
def setze(k,im,m,art):
    ys,xs=np.where(m>128)
    if len(ys)<900:return
    y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
    if x0<3 or x1>285 or y0<3 or y1>285:         # angeschnittene Motive nicht als Produktbild
        if k not in('cat','dog'):return
    o=im[y0:y1,x0:x1];a=m[y0:y1,x0:x1].astype(np.float32)/255;a=np.clip((a-.25)/.6,0,1);z=R.uniform(.55,.86)*160/max(o.shape[:2]);h,w=max(8,int(o.shape[0]*z)),max(8,int(o.shape[1]*z));o=cv2.resize(o,(w,h),interpolation=cv2.INTER_AREA);a=cv2.resize(a,(w,h),interpolation=cv2.INTER_AREA)
    if R.random()<.5:o=o[:,::-1];a=a[:,::-1]
    t=[I[k]];f=farbe(np.where(a[...,None]>.6,o,np.uint8(o[a>.6].mean(0)) if (a>.6).any() else 0).astype(np.uint8))
    if f:t.append(I[f])
    if art==0:
        c='white' if R.random()<.45 else [*FW][int(R.integers(len(FW)))];g=np.full((160,160,3),248,np.float32) if c=='white' and R.random()<.6 else verlauf(c,R);t+=[I['studio'],I['product']]+([I[c]] if I[c] not in t else [])
    elif art==1:
        g,u=werbung(R,unscharf);t+=[q for q in u if q not in t]
    else:
        g=unscharf(R);H_=R.uniform(.58,.74);c=np.float32([(70,105,150),(110,150,190),(40,60,90),(205,215,222),(60,62,66)][int(R.integers(5))]);l=np.clip((yy-H_)*70,0,1)[...,None];ma=cv2.resize(R.normal(0,1,(12,160)).astype(np.float32),(160,160),interpolation=cv2.INTER_CUBIC);u=np.clip(c*(1.05-.35*(yy-H_))[...,None]+ma[...,None]*5,0,255);g=g*(1-l)+u*l;t+=[I['product'],I['table'],I['blurred']]
    x=int((160-w)*R.uniform(.35,.65));y=int(min(160-h-5,(160-h)*(.5 if k in('airplane','kite','bird','clock') else R.uniform(.55,.85))));A_=np.zeros((160,160),np.float32);A_[y:y+h,x:x+w]=a;B_=np.zeros((160,160,3),np.float32);B_[y:y+h,x:x+w]=o
    if y+h<158 and k not in('airplane','kite','bird'):
        s=np.zeros((160,160),np.float32);cv2.ellipse(s,(x+w//2,y+h-2),(int(w*.46),max(3,int(h*.05)+2)),0,0,360,1.,-1);s=cv2.GaussianBlur(s,(0,0),4)*.5+cv2.GaussianBlur(cv2.warpAffine(A_,np.float32([[1,0,3],[0,1,3]]),(160,160)),(0,0),6)*.18;g=g*(1-s[...,None]*.8)
    if art and R.random()<.6:                   # Licht angleichen
        c=g.mean((0,1))/max(1,g.mean());B_=B_*(.88+.12*c)
    e=g*(1-A_[...,None])+B_*A_[...,None];return cv2.imencode('.jpg',np.clip(e,0,255).astype(np.uint8),[1,93])[1].tobytes(),t
z=0;bei=[]
for rep in range(4):
    for k,im,m in E_:
        if rep>1 and k in('cat','dog','horse','cow','sheep','elephant','zebra','giraffe','bear','bird','bench','boat','train','bus'):continue
        r=setze(k,im,m,[0,1,2,0][rep])
        if r:
            S.append(r[0]);T.append(r[1][:16]);Q.append(5);z+=1
            if len(bei)<48 and R.random()<.02:bei.append((r[0],r[1]))
pickle.dump(OID,open('oi/benutzt.pkl','wb'));print('Produktbilder',z,'Open Images',len(OID),'Haustiere',sum(q==4 for q in Q),'gesamt',len(S),'gross',len(HI))
S.f.close();os.replace('gpu/daten/alle.bin.neu','gpu/daten/alle.bin');off=np.int64(S.o);np.save('gpu/daten/alle.bin.npy',off);pickle.dump((T,np.uint8(Q)),open('gpu/daten/alle.pkl','wb'));print(off[-1]/1e6,'MB')
pickle.dump((HI,HT),open('oi/gross.pkl','wb'));C=Counter(V[x] for t in T for x in t);print([(k,C[k]) for k in V[NEU0:]])
Z=[]
for j_,t in bei[:40]:
    a=cv2.imdecode(np.frombuffer(j_,np.uint8),1);h=np.full((34,160,3),255,np.uint8);cv2.putText(h,' '.join(V[x] for x in t)[:28],(2,14),0,.34,(0,0,0),1,16);Z.append(np.vstack([a,h]))
cv2.imwrite('/tmp/prod.jpg',np.vstack([np.hstack(Z[j:j+10]) for j in range(0,len(Z)//10*10,10)]))
