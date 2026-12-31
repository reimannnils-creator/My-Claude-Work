"""Paare fuer die Schaerfung: Farbflaechen (256, wie in der App gespeichert) und dasselbe Foto mit 512. python3 rs_daten.py ANZAHL -> daten/rsx.bin, rsy.bin"""
import sys,os;H=os.path.dirname(os.path.abspath(__file__));sys.path[:0]=[H,H+'/..'];import numpy as np,cv2,io,time;from PIL import Image;from multiprocessing import Pool;from verlauf import flaechen
D_=H+'/daten/';Q=[(n,g) for n,g in(('gross.bin',.46),('neu512.bin',.26),('neu512b.bin',.12),('fuchsgross.bin',.16))];S=[(np.memmap(D_+n,np.uint8,'r'),np.load(D_+n+'.npy')) for n,_ in Q];p=np.array([g for _,g in Q])
def eins(k):
    cv2.setNumThreads(1);R=np.random.default_rng(90000+k)
    while 1:
        b,o=S[int(R.choice(len(S),p=p))];i=int(R.integers(len(o)-1));a=cv2.imdecode(b[o[i]:o[i+1]],1)
        if a is None or min(a.shape[:2])<500:continue
        a=cv2.resize(a,(512,512),interpolation=cv2.INTER_AREA) if a.shape[:2]!=(512,512) else a;a=a[...,::-1];k_=cv2.resize(a,(256,256),interpolation=cv2.INTER_AREA)
        if np.abs(k_[::4,::4,0].astype(int)-k_[::4,::4,2]).mean()<2.5 or cv2.Laplacian(cv2.cvtColor(np.ascontiguousarray(a),cv2.COLOR_RGB2GRAY),cv2.CV_32F).var()<60:continue
        f=flaechen(np.ascontiguousarray(k_),float(R.uniform(38,75)),int(R.integers(4,8)))[1];x=io.BytesIO();Image.fromarray(f).save(x,'WEBP',quality=int(R.integers(34,50)),method=1);return x.getvalue(),cv2.imencode('.jpg',a[...,::-1],[1,94])[1].tobytes()
if __name__=='__main__':
    N=int(sys.argv[1]);t=time.time();ox,oy=[0],[0]
    with Pool(2) as P,open(D_+'rsx.bin','wb') as X,open(D_+'rsy.bin','wb') as Y:
        for i,(a,b) in enumerate(P.imap(eins,range(N),8)):
            X.write(a);Y.write(b);ox.append(ox[-1]+len(a));oy.append(oy[-1]+len(b))
            if i%1000==0:print(i,round(time.time()-t),flush=True)
    np.save(D_+'rsx.bin.npy',ox);np.save(D_+'rsy.bin.npy',oy);print('FERTIG',ox[-1]/1e6,oy[-1]/1e6,'MB',round(time.time()-t),'s')
