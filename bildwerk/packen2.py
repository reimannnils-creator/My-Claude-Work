import numpy as np,cv2,pickle,torch
from concurrent.futures import ThreadPoolExecutor
cv2.setNumThreads(1);H=np.load('data/hi512.npy',mmap_mode='r');FH=np.load('data/foxhi.npy',mmap_mode='r');N=int(np.load('data/nhi.npy'));R=np.random.default_rng(1);HT=pickle.load(open('data/hitok.pkl','rb'));W=np.sort(R.choice(N,min(N,9000),replace=False));d='gpu/daten/'
def J(n,f,p,q):
    o=[0]
    with open(p,'wb') as g,ThreadPoolExecutor(2) as e:
        for a in range(0,n,256):
            for b in e.map(lambda i:cv2.imencode('.jpg',cv2.cvtColor(np.ascontiguousarray(f(i)),cv2.COLOR_RGB2BGR),[1,q])[1].tobytes(),range(a,min(n,a+256))):g.write(b);o.append(o[-1]+len(b))
    np.save(p+'.npy',np.array(o,np.int64));print(p,n,o[-1]/1e6,flush=True)
J(len(W),lambda i:H[W[i]],d+'gross.bin',84);J(len(FH),lambda i:FH[i],d+'fuchsgross.bin',88);pickle.dump([HT[i][:16] for i in W],open(d+'grosstok.pkl','wb'))
from foxmerk import E,MK,BL
J(len(E),lambda i:cv2.resize(np.ascontiguousarray(E[i][0]),(160,160),interpolation=cv2.INTER_AREA),d+'fx.bin',93)
pickle.dump(dict(p=[(e[1],e[2]) for e in E],m=[None if x is None else (np.packbits(x[0]),x[1]['area']) for x in MK],bl=BL),open(d+'fx.pkl','wb'))
h=lambda q:{k:v.half() for k,v in q.items()}
c=torch.load('diff.pt',weights_only=False);torch.save(dict(m=h(c['m']),ema=h(c['ema']),cfg=c['cfg']),'gpu/haupt_start.pt')
c=torch.load('fox_lauf3.pt',weights_only=False);torch.save(dict(m=h(c['m']),ema=h(c['ema'])),'gpu/fuchs_start.pt')
c=torch.load('det.pt',weights_only=False);torch.save(dict(m=h(c['m']),ema=h(c['ema']),cfg=c['cfg']),'gpu/detail_start.pt');c=torch.load('rs5.pt');torch.save(dict(m=h(c['m']),D=c['D']),'gpu/rs_start.pt');print('fertig')
