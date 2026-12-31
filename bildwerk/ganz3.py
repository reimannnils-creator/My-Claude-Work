# Evara-Bibliothek: bisherige Vorlagen + neue ganze Fotos, alle als Farbflaechen mit Verlauf; Kennzeichen unkenntlich -> oi/vorlagen256.pkl
import sys;sys.path.insert(0,'gpu');import pickle,numpy as np,cv2,io,csv;from PIL import Image;from verlauf import flaechen;from voc import V;from multiprocessing import Pool
C=pickle.load(open('oi/ganz_c.pkl','rb'));T,ids=pickle.load(open('gpu/daten/neu256.pkl','rb'));o=np.load('gpu/daten/neu256.bin.npy');b=np.memmap('gpu/daten/neu256.bin',np.uint8,'r');U={r[0]:r[1] for r in csv.reader(open('quellen/openimages_urheber.csv'))}
r=lambda a,z:set(range(a,z+1));AUS=r(1953,1963)|(r(2286,2325)-{2295,2306,2321,2322})|r(1545,1580)|r(2710,2732)|r(3112,3135)|{2342,2337,2028,2030,2037,2038,2039,2041,2043,2046,2048,758,759,765,1108,1314,1651,1667,1689,2323,666,171,3126,3476,517,1171,1172,2261,2285,2005,1998,1152,1154,1160,3922,3924,3930,3958,3959,1040,1048,1299,2341,3104,88,97,94,3074,3562,259,268}
FZ={'car','van','bus','truck','motorcycle','taxi','wheel'};HO=pickle.load(open('oi/ganz_hoch.pkl','rb'));KZ=cv2.CascadeClassifier('oi/kz.xml')
def f(q):
    cv2.setNumThreads(1);j,(n,w,i)=q;a=cv2.resize(cv2.imdecode(np.frombuffer(HO[i][0],np.uint8),1),(256,256),interpolation=cv2.INTER_AREA)[...,::-1].copy();k=0
    if V[w] in FZ:
        g=cv2.cvtColor(cv2.resize(a,(768,768),interpolation=cv2.INTER_CUBIC),cv2.COLOR_RGB2GRAY)
        for (x,y,W,H) in [*KZ.detectMultiScale(g,1.05,1,minSize=(30,10),maxSize=(260,90)),*[(768-x-W,y,W,H) for x,y,W,H in KZ.detectMultiScale(np.ascontiguousarray(g[:,::-1]),1.05,1,minSize=(30,10),maxSize=(260,90))]]:x,y=max(0,int(x/3)),max(0,int(y/3));W,H=int(W/3),int(H/3);s=a[y:y+H,x:x+W].copy();H,W=s.shape[:2];a[y:y+H,x:x+W]=s if min(W,H)<2 else cv2.resize(cv2.resize(s,(max(1,W//9),max(1,H//5)),interpolation=cv2.INTER_AREA),(W,H),interpolation=cv2.INTER_LINEAR);k+=1
    x=io.BytesIO();Image.fromarray(flaechen(a,62.,6)[1]).save(x,'WEBP',quality=34,method=5);return ([int(t) for t in T[i]],0,x.getvalue(),U.get(ids[i],'unbekannt'),10**7+i),k
if __name__=='__main__':
    M=[];Z_={}
    for j,q in enumerate(C):      # hoechstens 40 je Wort (Fahrzeuge, Hund, Katze 55)
        if j in AUS or Z_.get(q[1],0)>=(55 if V[q[1]] in FZ|{'dog','cat'} else 40):continue
        Z_[q[1]]=Z_.get(q[1],0)+1;M.append((j,q))
    with Pool(2) as p:N=p.map(f,M,chunksize=16)
    A=pickle.load(open('oi/vorlagen256_alt.pkl','rb'));print('Kennzeichen',sum(k for _,k in N));N=[q for q,_ in N];X=set(int(x) for x in open('oi/aus_ids.txt').read().split());N,A=[[q for q in L if q[4] not in X] for L in(N,A)];pickle.dump(N+A,open('oi/vorlagen256.pkl','wb'));print(len(A),'+',len(N),'MB',sum(len(q[2]) for q in N+A)/1e6,'ohne Urheber',sum(q[3]=='unbekannt' for q in N))
