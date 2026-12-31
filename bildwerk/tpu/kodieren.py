"""Fotos -> Kurzformen auf der TPU. Pakete: json-Liste [bin, tokens.npy, gewicht.npy, hat_me, unscharf]  python3 kodieren.py 16|32"""
import os,sys,json,time;import numpy as np;from multiprocessing import Pool
H=os.path.dirname(os.path.abspath(__file__));D_=os.environ.get('DATEN',H+'/daten/');R_=int(sys.argv[1]);NAME=sys.argv[2] if len(sys.argv)>2 else 'haupt';S=R_*8
def les(a):
    import cv2;cv2.setNumThreads(1);p,i,j=a;o=np.load(D_+p+'.npy',mmap_mode='r');b=np.memmap(D_+p,np.uint8,'r');A=np.zeros((j-i,S,S,3),np.uint8)
    for k in range(i,j):
        x=cv2.imdecode(b[o[k]:o[k+1]],1)
        if x is None:continue
        if x.shape[0]!=S:x=cv2.resize(x,(S,S),interpolation=cv2.INTER_AREA if x.shape[0]>S else cv2.INTER_CUBIC)
        A[k-i]=x[...,::-1]
    return A
if __name__=='__main__':
    PK=json.load(open(H+f'/paket_{NAME}{R_}.json'));N=[len(np.load(D_+p[0]+'.npy'))-1 for p in PK];ges=sum(N);NV=2;Z=np.lib.format.open_memmap(D_+f'{NAME}{R_}_z.npy','w+',np.int8,(NV,ges,R_,R_,8));B=512 if R_==16 else 128
    import jax,jax.numpy as jnp;from jx import *;ae=np.load(H+'/ae.npz');AP={k:jnp.asarray(ae[k],jnp.float32) for k in ae.files if k not in('MU','SD')};MU,SD=jnp.asarray(ae['MU']),jnp.asarray(ae['SD'])
    @jax.jit
    def f(x):x=x.astype(jnp.float32)/127.5-1;x=jnp.concatenate([x,x[:,:,::-1]]);z=(ae_enc(AP,x.astype(jnp.bfloat16)).astype(jnp.float32)-MU)/SD;return jnp.clip(jnp.round(z*28),-127,127).astype(jnp.int8)
    t=time.time();g=0;T=[];W=[];M=[];MI=[]
    with Pool(max(2,(os.cpu_count() or 4)-2)) as P:
        for (p,tk,gw,me,un),n in zip(PK,N):
            J=[(p,i,min(n,i+B)) for i in range(0,n,B)]
            for (q,i,j),A in zip(J,P.imap(les,J,4)):
                if len(A)<B:A=np.concatenate([A,np.zeros((B-len(A),S,S,3),np.uint8)])
                z=np.asarray(f(jnp.asarray(A)));Z[0,g+i:g+j]=z[:j-i];Z[1,g+i:g+j]=z[B:B+j-i]
            t_=np.load(D_+tk)[:n].astype(np.int32);t_=np.concatenate([t_,np.zeros((n,max(0,16-t_.shape[1])),np.int32)],1)[:,:16]
            if un:t_=t_.copy();t_[:,15]=0;t_=np.concatenate([t_[:,:1],np.full((n,1),json.load(open(H+'/worte.json'))['unscharf']),t_[:,1:15]],1)
            T.append(t_);W.append(np.load(D_+gw)[:n]);M.append(np.load(D_+me,mmap_mode='r').reshape(-1,64,64)[:n] if me else None);MI.append(np.full(n,bool(me)));g+=n;print(p,n,round(time.time()-t),'s',flush=True)
    Z.flush();np.save(D_+f'{NAME}{R_}_t.npy',np.concatenate(T));np.save(D_+f'{NAME}{R_}_w.npy',np.concatenate(W).astype(np.float64))
    if any(m is not None for m in M):
        E=np.lib.format.open_memmap(D_+f'{NAME}{R_}_me.npy','w+',np.int8,(ges,64,64));a=0
        for m,n in zip(M,N):
            if m is not None:E[a:a+n]=m
            a+=n
        E.flush();np.save(D_+f'{NAME}{R_}_mi.npy',np.concatenate(MI))
    print('FERTIG kodieren',ges,round(time.time()-t),'s',flush=True)
