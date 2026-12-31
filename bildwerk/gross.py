import torch,numpy as np,cv2,sys
from nets import *;torch.set_num_threads(2)
m=RS();m.load_state_dict(torch.load('/tmp/rs.pt')['m']);m.eval()
def hoch(a,seed=3):
    x=cv2.resize(a,(512,512),interpolation=cv2.INTER_LINEAR);c=np.zeros((8,128,128),np.float32);c[:3]=(a/127.5-1).transpose(2,0,1);c[5]=np.random.default_rng(seed).standard_normal((128,128))
    with torch.no_grad():y=m(torch.from_numpy((x/127.5-1).transpose(2,0,1)[None]).float(),torch.from_numpy(c[None]))[0]
    return ((y.clamp(-1,1)+1)*127.5).byte().permute(1,2,0).numpy()
if __name__=='__main__':
    F=np.load('/tmp/kf.npy');K=np.load('/tmp/kl.npy');A=[hoch(F[i]) for i in(41,42,30,0,35,1)]+[hoch(K[i]) for i in(33,48,24,28,13,59)]
    cv2.imwrite('/tmp/g.png',np.vstack([np.hstack(A[i:i+4]) for i in(0,4,8)])[...,::-1])
