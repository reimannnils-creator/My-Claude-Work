"""Ausschnitte fuer das Licht-Netz auf Vorrat rechnen: python3 licht_krops.py ANZAHL"""
import os,sys,time,math,json;import numpy as np
D_='/home/claude/own/gpu/daten/';G_=128*128*3*2+4;NZ=int(sys.argv[1]);P='/home/claude/own/oi/krops.bin'
def werker(a):
    seed,von,bis,pfad=a
    import cv2,io;from PIL import Image;sys.path.insert(0,'/home/claude/own/gpu');sys.path.insert(0,'/home/claude/own');from verlauf import flaechen
    cv2.setNumThreads(1);R=np.random.default_rng(seed);B=np.memmap(pfad,np.uint8,'r+',shape=(NZ,G_));n=von;DD=[]
    for p,g in json.load(open('/home/claude/own/tpu/licht_daten.json')):
        if os.path.exists(D_+p):DD.append((np.memmap(D_+p,np.uint8,'r'),np.load(D_+p+'.npy'),g))
    pg=np.array([d[2] for d in DD],float);pg/=pg.sum()
    ME=[(np.memmap(D_+f'mal_{q}.bin',np.uint8,'r'),np.load(D_+f'mal_{q}.bin.npy')) for q in 'ez'] if os.path.exists(D_+'mal_z.bin.npy') else None
    while n<bis:
        if ME and R.random()<.24:      # Paar aus der eigenen Diffusion: gemalt -> Foto
            i=int(R.integers(len(ME[0][1])-1));f,k=[cv2.imdecode(b[o[i]:o[i+1]],1)[...,::-1] for b,o in ME]
            if R.random()<.5:f,k=f[:,::-1],k[:,::-1]
            for _ in range(4):X,Y=[int(np.clip(R.integers(-20,149),0,128)) for _ in 'xy'];v=B[min(n,bis-1)];v[:49152]=f[Y:Y+128,X:X+128].reshape(-1);v[49152:-4]=k[Y:Y+128,X:X+128].reshape(-1);v[-4]=2;n+=1
            continue
        b,o,_=DD[int(R.choice(len(DD),p=pg))];i=int(R.integers(len(o)-1));a=cv2.imdecode(b[o[i]:o[i+1]],1)
        if a is None:continue
        a=a[...,::-1];a=np.ascontiguousarray(a[:,::-1] if R.random()<.5 else a);a=a if a.shape[:2] in((512,512),(256,256)) else cv2.resize(a,(512,512),interpolation=cv2.INTER_AREA);typ=0 if R.random()<.9 or ME is None else 1;k=cv2.resize(a,(256,256),interpolation=cv2.INTER_AREA);f=k
        if np.abs(k[::4,::4,0].astype(int)-k[::4,::4,2]).mean()<2.5:continue
        if typ==0:
            f=flaechen(k,float(R.uniform(48,95)),int(R.integers(4,10)))[1]
            if R.random()<.8:x=io.BytesIO();Image.fromarray(f).save(x,'WEBP',quality=int(R.integers(28,52)),method=1);f=np.array(Image.open(x).convert('RGB'))
            if R.random()<.45:q=R.uniform(.72,1.);w=int(256*q)//2*2;X,Y=[int(R.integers(0,257-w)) for _ in 'xy'];f=cv2.resize(f[Y:Y+w,X:X+w],(256,256),interpolation=cv2.INTER_LINEAR);e_=a.shape[0]//256;k=cv2.resize(a[e_*Y:e_*(Y+w),e_*X:e_*(X+w)],(256,256),interpolation=cv2.INTER_AREA if e_>1 else cv2.INTER_CUBIC)
        for _ in range(4):
            X,Y=[int(np.clip(R.integers(-20,149),0,128)) for _ in 'xy'];v=B[min(n,bis-1)];v[:49152]=f[Y:Y+128,X:X+128].reshape(-1);v[49152:-4]=k[Y:Y+128,X:X+128].reshape(-1);v[-4]=typ;n+=1
if __name__=='__main__':
    from multiprocessing import Pool
    t=time.time();np.memmap(P+'.t',np.uint8,'w+',shape=(NZ,G_)).flush();k=8
    with Pool(2) as p:p.map(werker,[(int(t)%99999+i*7,NZ*i//k,NZ*(i+1)//k,P+'.t') for i in range(k)],chunksize=1)
    os.replace(P+'.t',P);print('FERTIG',NZ,round(time.time()-t),'s')
