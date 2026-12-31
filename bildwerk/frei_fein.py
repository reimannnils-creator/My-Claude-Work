# Raender der Masken verfeinern: Haustiere haben nur einen unscharfen Randstreifen -> GrabCut im Streifen, danach alle Masken an Bildkanten anschmiegen
import numpy as np,cv2,pickle,tarfile,os
from multiprocessing import Pool
O=np.load('gpu/daten/frei.bin.npy');B=np.memmap('gpu/daten/frei.bin',np.uint8,'r');K=pickle.load(open('gpu/daten/frei.pkl','rb'))
def gf(I,p,r=5,e=4e-4):          # gefuehrter Filter mit Graubild
    b=lambda a:cv2.blur(a,(2*r+1,2*r+1));mI,mp=b(I),b(p);a=(b(I*p)-mI*mp)/(b(I*I)-mI*mI+e);c=mp-a*mI;return b(a)*I+b(c)
def f(i):
    cv2.setNumThreads(1);j=bytes(B[O[2*i]:O[2*i+1]]);im=cv2.imdecode(np.frombuffer(j,np.uint8),1);m=cv2.imdecode(B[O[2*i+1]:O[2*i+2]],0)
    if K[i]=='pet':
        g=np.where(m>225,1,np.where(m<22,0,3)).astype(np.uint8);g[(m>185)&(m<=225)]=3
        if 0 in g and 1 in g:
            try:cv2.grabCut(im,g,None,np.zeros((1,65)),np.zeros((1,65)),2,cv2.GC_INIT_WITH_MASK);q=((g==1)|(g==3)).astype(np.uint8)*255;q=cv2.morphologyEx(q,cv2.MORPH_OPEN,np.ones((3,3),np.uint8));q=cv2.GaussianBlur(q,(0,0),.9)
            except cv2.error:q=m
            m=q
    G=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY).astype(np.float32)/255;a=m.astype(np.float32)/255;a=np.clip((gf(G,a,3 if K[i]!='pet' else 2)-.08)/.84,0,1);return j,cv2.imencode('.png',(a*255).astype(np.uint8))[1].tobytes()
if __name__=='__main__':
    with Pool(2) as p:R=p.map(f,range(len(K)),chunksize=64)
    o=np.cumsum([0]+[len(x) for r in R for x in r]);open('gpu/daten/frei.bin.neu','wb').write(b''.join(x for r in R for x in r));os.replace('gpu/daten/frei.bin.neu','gpu/daten/frei.bin');np.save('gpu/daten/frei.bin.npy',o);print('fertig',o[-1]/1e6)
    r=np.random.default_rng(1).choice(len(K),40,replace=False);Z=[]
    for i in r:
        a=cv2.imdecode(np.frombuffer(R[i][0],np.uint8),1);k=cv2.imdecode(np.frombuffer(R[i][1],np.uint8),0)[...,None]/255;Z.append(cv2.resize((a*k+np.array([90,0,200])*(1-k)).astype(np.uint8),(150,150)))
    cv2.imwrite('/tmp/frei2.jpg',np.vstack([np.hstack(Z[j:j+10]) for j in range(0,40,10)]))
