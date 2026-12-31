# Eigener Pruefer: liest die inneren Merkmale des eigenen Diffusionsnetzes (Durchlauf ohne Worte, wenig Rauschen) und lernt daraus "welches Motiv ist zu sehen".
# Damit sucht die App aus mehreren Versuchen den besten aus. Kein fremdes Netz im Produkt.
import sys;from evara_py import *
def netz4(p,K=Diff):
    q=torch.load(p,map_location='cpu',weights_only=False);m=K(**q['cfg']);m.load_state_dict({k:v.float() for k,v in q['ema'].items()});m.eval();return m
BL=(2,4,6);TZ=.1
def merkmale(m,z,seed=0):
    H={};hs=[m.b[i].register_forward_hook(lambda _,a,o,i=i:H.__setitem__(i,o[:,:64].float())) for i in BL];e=torch.randn(z.shape,generator=torch.Generator().manual_seed(seed))
    with torch.autocast('cpu',torch.bfloat16):m(z*(1-TZ)+e*TZ,torch.full((len(z),),TZ),torch.zeros(len(z),16,dtype=torch.long))
    for h in hs:h.remove()
    return torch.stack([torch.cat([H[i].mean(1),H[i].amax(1)],1) for i in BL],1)   # B,3,768
if __name__=='__main__':
    m=netz4('gpu/stand/haupt.pt');T,Q=pickle.load(open('gpu/daten/alle.pkl','rb'));ix=np.load('oi/ix_le.npy');z=np.load('gpu/daten/z.npy',mmap_mode='r')[0];print(len(ix),flush=True)
    R=np.random.default_rng(1);NT=set(ANI)|set(OBJ);an=np.array([i for i in range(len(T)) if len(T[i])>1 and not set(T[i])&NT]);print('Szenen',len(an));VL=np.array([q[4] for q in pickle.load(open('oi/vorlagen.pkl','rb'))]);ix=np.unique(np.concatenate([R.permutation(ix)[:38000],R.permutation(an)[:27000],VL]));sk=float(sys.argv[1]);import time;t=time.time();X=np.empty((len(ix),3,768),np.float16)
    for i in range(0,len(ix),200):
        X[i:i+200]=merkmale(m,torch.from_numpy(z[ix[i:i+200]].astype(np.float32))*sk,i).numpy()
        if i%10000==0:print(i,round(time.time()-t),flush=True)
    np.save('/tmp/uX.npy',X);np.save('/tmp/uix.npy',ix)
