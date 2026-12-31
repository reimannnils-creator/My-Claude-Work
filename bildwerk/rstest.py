import torch,numpy as np,cv2,sys
from nets import *;torch.set_num_threads(2)
m=RS();m.load_state_dict(torch.load('rs.pt')['m']);m.eval();AEI=np.load('data/hiae.npy',mmap_mode='r');FA=np.load('data/foxhiae.npy');H=np.load('data/hi512.npy',mmap_mode='r');FH=np.load('data/foxhi.npy',mmap_mode='r');R=[]
for A,G,i in((AEI,H,100),(AEI,H,4000),(FA,FH,50),(FA,FH,700)):
    a=A[i];x=cv2.resize(a,(512,512),interpolation=cv2.INTER_LINEAR);c=np.zeros((8,128,128),np.float32);c[:3]=(a/127.5-1).transpose(2,0,1);c[5]=np.random.randn(128,128)
    with torch.no_grad():y=m(torch.from_numpy((x/127.5-1).transpose(2,0,1)[None]).float(),torch.from_numpy(c[None]))[0]
    y=((y.clamp(-1,1)+1)*127.5).byte().permute(1,2,0).numpy();R.append(np.hstack([x,y,G[i]])[100:420])
cv2.imwrite('/tmp/rs.png',np.vstack(R)[...,::-1])
