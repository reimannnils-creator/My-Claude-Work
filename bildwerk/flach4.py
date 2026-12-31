# Flaechen-Fassungen (Farbflaechen) fuer die neuen Fotos + Kurzform. Alte Flaechen werden uebernommen. python flach4.py TEIL VON
import numpy as np,cv2,pickle,sys,os,time,torch
sys.path.insert(0,'gpu');cv2.setNumThreads(1);torch.set_num_threads(1)
from segpy import seg;from voc import *;from nets_gpu import AE
D='gpu/daten/'
def wahl():
    T,Q=pickle.load(open(D+'alle.pkl','rb'));T=pickle.load(open(D+'worte.pkl','rb'));n0=68634;R=np.random.default_rng(8);C=np.bincount(np.concatenate([np.array(q,int) for q in T if len(q)]),minlength=len(V))+1.
    w=np.array([max([.05]+[(1500/C[x])**.6 for x in q if x>=NEU0 or x in ANI]) for q in T]);w[:n0]=0;w[Q==1]*=.5;k=np.minimum(w/np.sort(w)[-1],1);z=100000
    f=z/np.minimum(1,w*1.).sum()
    for _ in range(20):f*=z/np.minimum(1,w*f).sum()
    return n0,np.where(R.random(len(T))<np.minimum(1,w*f))[0]
if __name__=='__main__':
    a,b=int(sys.argv[1]),int(sys.argv[2]);n0,J=wahl();J=J[a::b];print(len(J),flush=True)
    A=AE();q=torch.load('gpu/ae.pt',map_location='cpu',weights_only=False);A.load_state_dict({k:v.float() for k,v in q.items()});A.eval();s=np.load(D+'lstat.npy');MU,SD=torch.from_numpy(s[0]).float()[None,:,None,None],torch.from_numpy(s[1]).float()[None,:,None,None]
    o=np.load(D+'alle.bin.npy');m=np.memmap(D+'alle.bin',np.uint8,'r');Z=np.empty((len(J),8,16,16),np.int8);t=time.time()
    for i in range(0,len(J),32):
        X=np.stack([seg(cv2.resize(cv2.imdecode(m[o[j]:o[j+1]],1)[...,::-1],(128,128),interpolation=cv2.INTER_AREA))[2] for j in J[i:i+32]])
        with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):z=A.enc(torch.from_numpy(X).permute(0,3,1,2).float()/127.5-1)
        Z[i:i+len(X)]=(((z.float()-MU)/SD)*30).round().clamp(-127,127).to(torch.int8).numpy()
        if i%6400==0:print(i,round(time.time()-t),flush=True)
    np.save(f'oi/fl{a}.npy',Z);np.save(f'oi/fi{a}.npy',J);print('FERTIG',flush=True)
