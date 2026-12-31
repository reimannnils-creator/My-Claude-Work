import torch,numpy as np,time,cv2,sys
from nets import *;from segpy import seg
torch.set_num_threads(2);m=AE();m.load_state_dict(torch.load('ae.pt')['m']);m.eval().to(memory_format=torch.channels_last)
N=int(np.load('data/n.npy'));X=np.load('data/x160.npy',mmap_mode='r');R=np.random.default_rng(5);t=time.time()
Z=np.lib.format.open_memmap('data/lat.npy','w+',np.float16,(N,3,8,16,16))
o=np.argsort(R.random(N))
def prep(i,v):
    a=X[i]
    if v==1:
        s=R.integers(132,153);y,x=R.integers(0,161-s,2);a=a[y:y+s,x:x+s]
    a=cv2.resize(a,(128,128),interpolation=cv2.INTER_AREA)
    if v==1 or (v==2 and R.random()<.5):a=np.ascontiguousarray(a[:,::-1])
    if v==2:a=seg(a,220.,20)[2]
    return a.transpose(2,0,1)
for v in (0,2,1):
    for j in range(0,N,64):
        ix=np.arange(j,min(N,j+64));x=torch.from_numpy(np.stack([prep(i,v) for i in ix])).float().div(127.5).sub(1).to(memory_format=torch.channels_last)
        with torch.no_grad(),torch.autocast('cpu',torch.bfloat16): z=m.enc(x)
        Z[ix,v]=z.float().numpy()
        if j%12800==0:print(v,j,round(time.time()-t),flush=True)
a=Z[:4000,0].astype(np.float32);np.save('data/lstat.npy',np.stack([a.mean((0,2,3)),a.std((0,2,3))]));print('fertig',a.mean((0,2,3)),a.std((0,2,3)))
