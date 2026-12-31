"""Evara-Bibliothek fuer Vorschau 7: feinere Farbflaechen (Schwelle 32 statt 62), unscharfe Vorlagen raus, wenn es genug scharfe zum selben Motiv gibt -> oi/vorlagen256.pkl (Sicherung: oi/vorlagen256_v6.pkl)"""
import sys,os,shutil;sys.path.insert(0,'gpu');import pickle,numpy as np,cv2,io;from PIL import Image;from verlauf import flaechen;from voc import V;from multiprocessing import Pool
if not os.path.exists('oi/vorlagen256_v6.pkl'):shutil.copy('oi/vorlagen256.pkl','oi/vorlagen256_v6.pkl')
L=[q for q in pickle.load(open('oi/vorlagen256_v6.pkl','rb')) if not q[1]];D=pickle.load(open('oi/hoch.pkl','rb'));HO=pickle.load(open('oi/ganz_hoch.pkl','rb'));o=np.load('gpu/daten/alle.bin.npy');b=np.memmap('gpu/daten/alle.bin',np.uint8,'r');AUS=set(int(x) for x in open('oi/aus_ids.txt').read().split())
FZ={'car','van','bus','truck','motorcycle','taxi','wheel'};KZ=cv2.CascadeClassifier('oi/kz.xml')
LA=pickle.load(open('oi/land.pkl','rb')) if os.path.exists('oi/land.pkl') else [];HI=np.load('data/hi512.npy',mmap_mode='r');SZ={w for _,_,w in LA}
def bild(j):
    if j>=2*10**7:return cv2.resize(np.array(HI[j-2*10**7]),(256,256),interpolation=cv2.INTER_AREA),1
    a=D.get(j) if j<10**7 else (HO.get(j-10**7) or (None,))[0]
    if a is not None:return cv2.resize(cv2.imdecode(np.frombuffer(a,np.uint8),1),(256,256),interpolation=cv2.INTER_AREA)[...,::-1].copy(),1
    a=cv2.imdecode(b[o[j]:o[j+1]],1)[...,::-1];a=cv2.resize(a,(256,256),interpolation=cv2.INTER_CUBIC);return np.clip(a.astype(np.float32)*1.35-cv2.GaussianBlur(a.astype(np.float32),(0,0),1.6)*.35,0,255).astype(np.uint8),0
def f(q):
    cv2.setNumThreads(1);a,s=bild(q[4])
    if {V[t] for t in q[0][:3]}&FZ:       # Kennzeichen unkenntlich, wie in ganz3.py
        g=cv2.cvtColor(cv2.resize(a,(768,768),interpolation=cv2.INTER_CUBIC),cv2.COLOR_RGB2GRAY)
        for (x,y,W,H) in [*KZ.detectMultiScale(g,1.05,1,minSize=(30,10),maxSize=(260,90)),*[(768-x-W,y,W,H) for x,y,W,H in KZ.detectMultiScale(np.ascontiguousarray(g[:,::-1]),1.05,1,minSize=(30,10),maxSize=(260,90))]]:
            x,y,W,H=max(0,int(x/3)),max(0,int(y/3)),int(W/3),int(H/3);t=a[y:y+H,x:x+W].copy();H,W=t.shape[:2]
            if min(W,H)>1:a[y:y+H,x:x+W]=cv2.resize(cv2.resize(t,(max(1,W//9),max(1,H//5)),interpolation=cv2.INTER_AREA),(W,H),interpolation=cv2.INTER_LINEAR)
    x=io.BytesIO();Image.fromarray(flaechen(np.ascontiguousarray(a),32.,4)[1]).save(x,'WEBP',quality=46,method=5);return (q[0],0,x.getvalue(),q[3],q[4]),s
if __name__=='__main__':
    L=[q for q in L if q[4] not in AUS]+[([int(x) for x in t],0,b'','',2*10**7+int(i)) for t,i,w in LA]      # Landschaften: gemeinfreie Fotos in voller Schaerfe (land_wahl.py)
    with Pool(2) as p:N=p.map(f,L,chunksize=32)
    c={}
    for q,s in N:
        if s and q[0]:c[q[0][0]]=c.get(q[0][0],0)+1
    M=[q for q,s in N if s or not q[0] or c.get(q[0][0],0)<12 and not (set(q[0][:4])&SZ)];pickle.dump(M,open('oi/vorlagen256.pkl','wb'));print(len(L),'->',len(M),'davon unscharf',sum(not s for q,s in N if any(q is m for m in ())) , 'scharf',sum(s for _,s in N),'MB',sum(len(q[2]) for q in M)/1e6)
