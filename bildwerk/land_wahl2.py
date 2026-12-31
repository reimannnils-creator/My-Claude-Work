"""Ergaenzung zu land_wahl.py: gruener Wald, Waldwege, Fluesse vom Boden aus, Baeume, Blumenwiesen, Gaerten -> oi/land2_roh.pkl"""
import sys;sys.path[:0]=['gpu','/home/claude/dino'];import numpy as np,torch,torch.nn.functional as F,pickle,cv2;from voc import V,I,ANI;from lade import dino
torch.set_num_threads(2);H=np.load('data/hi512.npy',mmap_mode='r');T=pickle.load(open('data/hitok.pkl','rb'));w=lambda s:{I[x] for x in s.split() if x in I};K=w('snow winter ice aerial close city street building car');schon={i for _,i,_ in pickle.load(open('oi/land_roh.pkl','rb'))}
G=[('forest',w('forest'),w('river waterfall lake mountain ocean beach autumn')),('path',w('path trail'),w('beach ocean')),('river',w('river'),w('waterfall ocean')),('tree',w('tree'),w('mountain river lake ocean forest beach')),('flower',w('flower'),w('mountain')),('garden',w('garden park'),set()),('rock',w('rock'),w('waterfall river')),('sky',w('sky cloud'),w('mountain tree forest river lake ocean beach field'))]
DN=dino().eval();M_,S_=[torch.tensor(q)[None,:,None,None] for q in([.485,.456,.406],[.229,.224,.225])];O=[];R=np.random.default_rng(2)
for n,ja,nein in G:
    M=[i for i in range(len(T)) if set(T[i][:7])&ja and not set(T[i])&(K|nein|set(ANI)) and i not in schon];M=list(R.permutation(M)[:420]);X=[];Q=[]
    if len(M)<8:print(n,len(M));continue
    with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):
        for a in range(0,len(M),32):
            z=np.stack([cv2.resize(np.array(H[i]),(168,168),interpolation=cv2.INTER_AREA) for i in M[a:a+32]]);X.append(DN.forward_features((torch.from_numpy(z).permute(0,3,1,2).float()/255-M_)/S_)['x_norm_clstoken'].float())
            for k in z:h=cv2.cvtColor(k,cv2.COLOR_RGB2HSV);Q.append((h[...,1].mean(),h[...,2].mean(),np.abs(k[...,0].astype(int)-k[...,2]).mean()))
    X=torch.cat(X);X=F.normalize(X-X.mean(0),dim=-1);Q=np.array(Q);D=X@X.T;s=D.topk(min(25,len(M)-1),-1)[0].mean(-1).numpy()+.12*np.clip(Q[:,0]/110,0,1);s[(Q[:,2]<8)|(Q[:,1]<50)]=-9;j=np.argsort(-s)[:32];print(n,len(M),flush=True)
    for x in j:O.append(([I[n]]+[t for t in T[M[x]] if t!=I[n]][:9],int(M[x]),I[n]));schon.add(M[x])
pickle.dump(O,open('oi/land2_roh.pkl','wb'));z=[]
for n,(t,i,_) in enumerate(O):a=cv2.resize(np.array(H[i]),(120,120),interpolation=cv2.INTER_AREA);cv2.putText(a,str(n),(2,12),0,.42,(255,255,0),1,cv2.LINE_AA);z.append(a)
while len(z)%16:z.append(z[0]*0)
cv2.imwrite('/tmp/v.jpg',np.vstack([np.hstack(z[k:k+16]) for k in range(0,len(z),16)])[...,::-1],[1,88])
