# Farbvorlagen mit Verlauf je Flaeche (256 Punkte), ohne lesbare Schrift, Nummernschilder und Gesichter -> oi/vorlagen256.pkl
import sys;sys.path.insert(0,'gpu');import pickle,numpy as np,cv2,io;from PIL import Image;from verlauf import flaechen;from multiprocessing import Pool
D=pickle.load(open('oi/hoch.pkl','rb'));L=pickle.load(open('oi/vorlagen.pkl','rb'));TX=pickle.load(open('oi/text.pkl','rb'));o=np.load('gpu/daten/alle.bin.npy');b=np.memmap('gpu/daten/alle.bin',np.uint8,'r');AUS=set(int(x) for x in open('oi/aus_ids.txt').read().split())|set(pickle.load(open('oi/schutz.pkl','rb')))
def bild(j):
    if j in D:return cv2.resize(cv2.imdecode(np.frombuffer(D[j],np.uint8),1)[...,::-1],(256,256),interpolation=cv2.INTER_AREA)
    a=cv2.imdecode(b[o[j]:o[j+1]],1)[...,::-1];a=cv2.resize(a,(256,256),interpolation=cv2.INTER_CUBIC);return np.clip(a.astype(np.float32)*1.35-cv2.GaussianBlur(a.astype(np.float32),(0,0),1.6)*.35,0,255).astype(np.uint8)
def f(q):
    cv2.setNumThreads(1);x=io.BytesIO();Image.fromarray(flaechen(np.ascontiguousarray(bild(q[4])),64.,6)[1]).save(x,'WEBP',quality=37,method=5);return (q[0],0,x.getvalue(),q[3],q[4])
if __name__=='__main__':
    M=[q for q in L if q[4] not in AUS and not (q[4] in TX and any(c>=62 or len(t)>=4 for t,c,h in TX[q[4]]))]
    with Pool(2) as p:N=p.map(f,M,chunksize=32)
    pickle.dump(N,open('oi/vorlagen256.pkl','wb'));print(len(L),'->',len(N),'aus hoch',sum(q[4] in D for q in N),'MB',sum(len(q[2]) for q in N)/1e6)
