# Trainingspaare fuer das Licht-Netz: echtes Foto -> von der eigenen Diffusion halb neu gemalt (128) -> 2x geschaerft (256). Eingabe = gemalt, Ziel = Foto
from evara_py import *;import time,sys;torch.set_grad_enabled(False);torch.set_num_threads(2);R=np.random.default_rng(int(sys.argv[2]) if len(sys.argv)>2 else 5);N=int(sys.argv[1]);D_='gpu/daten/';rs=rsnetz()
def quelle(n):return np.memmap(D_+n,np.uint8,'r'),np.load(D_+n+'.npy')
Tn_=lambda t:pad([x for x in t if x][:14]);Q=[(quelle('neu256.bin'),pickle.load(open(D_+'neu256.pkl','rb'))[0],'h',.5),(quelle('gross.bin'),pickle.load(open(D_+'grosstok.pkl','rb')),'h',.28),(quelle('fuchsgross.bin'),None,'f',.25)]
NZ={'h':netz4('gpu/stand/haupt.pt'),'f':netz4('gpu/stand/fuchs.pt')};NF=I['fuchszahl'];BE,OE,BZ,OZ=[],[0],[],[0];t0=time.time();B=40;c=0
while c<N:
    k=int(R.choice(3,p=np.array([q[3] for q in Q])/sum(q[3] for q in Q)));(b,o),T,nz,_=Q[k];im,W=[],[]
    while len(im)<B:
        i=int(R.integers(len(o)-1));a=cv2.imdecode(b[o[i]:o[i+1]],1)
        if a is None:continue
        a=a[...,::-1];a=a[:,::-1] if R.random()<.5 else a;a=cv2.resize(a,(256,256),interpolation=cv2.INTER_AREA)
        if np.abs(a[::4,::4,0].astype(int)-a[::4,::4,2]).mean()<2.5:continue
        im.append(a);W.append(pad([NF]) if T is None else Tn_(T[i]))
    im=np.stack(im);z=enc(Tn(np.stack([cv2.resize(a,(128,128),interpolation=cv2.INTER_AREA) for a in im])));st=float(R.uniform(.2,.5));x=male(NZ[nz],W,[pad([NF] if T is None else [])]*B,int(R.integers(1e9)),z,st,g=float(R.uniform(2.5,6)),n=7,gw=0);y=Tn(dec(x))
    C=torch.zeros(B,8,64,64);C[:,:3]=F.avg_pool2d(y,2);C[:,5]=torch.randn(B,64,64);C[:,7]=1
    with torch.autocast('cpu',torch.bfloat16):u=rs(F.interpolate(y,scale_factor=2.,mode='bilinear'),C).float()
    u=((u.clamp(-1,1)+1)*127.5).round().byte().permute(0,2,3,1).numpy()
    for e,a in zip(u,im):
        for X,BB,OO in((e,BE,OE),(a,BZ,OZ)):s=cv2.imencode('.jpg',X[...,::-1],[1,95])[1].tobytes();BB.append(s);OO.append(OO[-1]+len(s))
    c+=B
    if c==B:cv2.imwrite('/tmp/paare.jpg',np.vstack([np.hstack(list(q[i:i+6])) for i in(0,6,12) for q in(u,im)])[...,::-1],[1,90])
    if c%400<B:print(c,round(time.time()-t0),flush=True)
open(D_+'mal_e.bin','wb').write(b''.join(BE));np.save(D_+'mal_e.bin.npy',OE);open(D_+'mal_z.bin','wb').write(b''.join(BZ));np.save(D_+'mal_z.bin.npy',OZ);print('FERTIG',c,round(time.time()-t0))
