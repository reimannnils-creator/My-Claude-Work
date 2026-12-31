# Kurzformen (v0) einer gewichteten Auswahl fuer das CPU-Training vorausrechnen
import os,time as _t
while os.path.exists('oi/lat_laeuft'):_t.sleep(5)
if os.path.exists('oi/cz.npy'):raise SystemExit('Kurzformen liegen schon vor')
import numpy as np,cv2,pickle,sys,time,torch;sys.path.insert(0,'gpu');from voc import *;from nets_gpu import AE
torch.set_num_threads(2);cv2.setNumThreads(1);D='gpu/daten/';T=pickle.load(open(D+'worte.pkl','rb'));Q=np.array(pickle.load(open(D+'alle.pkl','rb'))[1]);n=np.bincount(np.concatenate([np.array(q,int) for q in T if len(q)]),minlength=len(V))+1.;R=np.random.default_rng(11)
SR=GR['stadt']|GR['raum']
def ber(q,s):
    h=set(q)
    if h&ANI and not(h&OBJ and s==2):return 1
    if s==5 or(len(q) and q[0] in OBJ) or(s==3 and h&OBJ):return 2
    return 3 if h&SR or h&OBJ else 0
BE=np.array([ber(q,s) for q,s in zip(T,Q)]);w=np.array([max([.3]+[min(4.,(1200/n[i])**.5) for i in q if i in ANI or i in OBJ or i>=NEU0]+[min(2.,(1500/n[i])**.5) for i in q if i<NEU0 and i not in ANI])*(len(q)>0) for q in T]);w[(Q==0)&(BE==1)]*=.6
for b,a in enumerate((.2,.26,.32,.22)):w[BE==b]*=a/w[BE==b].sum()
J=np.sort(R.choice(len(T),int(sys.argv[1]),replace=False,p=w/w.sum()));print(np.bincount(BE),np.bincount(BE[J]),flush=True);np.save('oi/cj.npy',J);np.save('oi/cw.npy',w)
A=AE();A.load_state_dict({k:v.float() for k,v in torch.load('gpu/ae.pt',map_location='cpu',weights_only=False).items()});A.eval();s=np.load(D+'lstat.npy');MU,SD=torch.from_numpy(s[0]).float()[None,:,None,None],torch.from_numpy(s[1]).float()[None,:,None,None];o=np.load(D+'alle.bin.npy');m=np.memmap(D+'alle.bin',np.uint8,'r');Z=np.empty((len(J),8,16,16),np.int8);t=time.time()
for i in range(0,len(J),64):
    X=np.stack([cv2.resize(cv2.imdecode(m[o[j]:o[j+1]],1)[...,::-1],(128,128),interpolation=cv2.INTER_AREA) for j in J[i:i+64]])
    with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):z=A.enc(torch.from_numpy(X).permute(0,3,1,2).float()/127.5-1)
    Z[i:i+len(X)]=(((z.float()-MU)/SD)*28).round().clamp(-127,127).to(torch.int8).numpy()
    if i%12800==0:print(i,round(time.time()-t),flush=True)
np.save('oi/cz.npy',Z);print('FERTIG',flush=True)
