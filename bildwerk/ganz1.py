# Ganze Fotos fuer die Evara-Bibliothek auswaehlen: je Motivwort die typischsten, schaerfsten, moeglichst verschiedenen -> oi/ganz_wahl.pkl
import sys;sys.path.insert(0,'gpu');sys.path.insert(0,'/home/claude/dino');import pickle,numpy as np,cv2,torch,time,collections,os;from lade import dino;from voc import *;from concurrent.futures import ThreadPoolExecutor as TP
cv2.setNumThreads(1);torch.set_num_threads(2);torch.set_grad_enabled(False);T,ids=pickle.load(open('gpu/daten/neu256.pkl','rb'));o=np.load('gpu/daten/neu256.bin.npy');b=np.memmap('gpu/daten/neu256.bin',np.uint8,'r');n=len(T);t0=time.time()
if not os.path.exists('oi/neu_me.npy'):
    m=dino().eval();mu=torch.tensor([.485,.456,.406])[None,:,None,None];sd=torch.tensor([.229,.224,.225])[None,:,None,None];K=np.zeros((n,384),np.float16);S=np.zeros((n,3),np.float32)
    def lad(j):
        a=cv2.imdecode(b[o[j]:o[j+1]],1)
        if a is None:return np.zeros((112,112,3),np.uint8),0,0,0
        g=cv2.cvtColor(a,6);c=np.abs(a[::4,::4,0].astype(int)-a[::4,::4,2]).mean();return cv2.resize(a[...,::-1],(112,112),interpolation=cv2.INTER_AREA),float(cv2.Laplacian(g,cv2.CV_32F).std()),c,float(g.mean())
    with TP(2) as e:
        vor=e.submit(lambda:[lad(j) for j in range(96)])
        for i in range(0,n,96):
            q=vor.result();vor=e.submit(lambda r=range(i+96,min(n,i+192)):[lad(j) for j in r]);x=torch.from_numpy(np.stack([a[0] for a in q])).permute(0,3,1,2).float()/255
            with torch.autocast('cpu',torch.bfloat16):h=m.forward_features((x-mu)/sd)['x_norm_clstoken']
            K[i:i+len(q)]=torch.nn.functional.normalize(h.float(),dim=-1).numpy();S[i:i+len(q)]=[a[1:] for a in q]
            if i%9600==0:print(i,round(time.time()-t0),flush=True)
    np.save('oi/neu_me.npy',K);np.save('oi/neu_s.npy',S)
K=np.load('oi/neu_me.npy').astype(np.float32);S=np.load('oi/neu_s.npy');G=collections.defaultdict(list)
for i,t in enumerate(T):
    if t and S[i,0]>7 and S[i,1]>4 and 35<S[i,2]<235:G[t[0]].append(i)
O=[]
for w,L in G.items():
    L=np.array(L);X=K[L];c=X.mean(0);c/=np.linalg.norm(c);z=lambda v:(v-v.mean())/(v.std()+1e-6);t=X@c;q=z(t)+.4*z(np.log(S[L,0]))+.12*z(np.minimum(S[L,1],40));N=int(np.clip(len(L)*.16,12,70));W=[]
    for j in np.argsort(-q)[:N*6]:
        if not W or (X[W]@X[j]).max()<.86:W.append(j)
        if len(W)>=N:break
    O+=[(int(w),int(L[j])) for j in W]
pickle.dump(O,open('oi/ganz_wahl.pkl','wb'));print(len(G),'Woerter',len(O),'Fotos',round(time.time()-t0),'s')
