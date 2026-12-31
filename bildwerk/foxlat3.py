import torch,numpy as np,cv2,pickle;from nets import *;from voc import *;from foxpose import P as PP,S as SS,UPP
torch.set_num_threads(2);R=np.random.default_rng(11);D=pickle.load(open('data/fox3.pkl','rb'));NA=np.load('data/foxnah.npy');UP=pickle.load(open('data/foxup.pkl','rb'))
def L(s):
    o=set()
    for t in s.split(';'):r,c=t.split(':');o|={int(r)*24+int(x) for x in c.split(',')}
    return o
BAD=L('1:3,8;4:5,17;5:19;6:11,22;7:4;8:19;11:2;24:11,16;25:2,8,10;26:2,7,14;27:20;29:18;30:0,19;31:20;32:13,14;33:11;61:11,12;62:1,2,3,11,14;63:3,4;67:7,12,16,20,23;68:7,18,19;69:4;70:8,9,10,12,17;71:1,2,5,18')
E=[]  # Bild, Pose, Blick, Gewicht
for i,(a,p,v,_,f) in enumerate(D):
    if i not in BAD: E.append((a,p,v,10))
for j in sorted(PP): 
    if j<len(NA): E.append((NA[j],1,0,6))
for j in sorted(SS):
    if j<len(NA): E.append((NA[j],2,0,5))
CX=[(.52,.42),(.52,.5),(.32,.55),(.42,.5),(.42,.5),(.47,.5),(.45,.5),(.55,.5),(.55,.5),(.62,.5),(.55,.5),(.5,.45)]
def aug(a):
    a=a[:,::-1] if R.random()<.5 else a
    if R.random()<.5:a=np.clip(a.astype(np.float32)*R.uniform(.9,1.1)*R.uniform(.97,1.03,3)+R.uniform(-6,6),0,255).astype(np.uint8)
    return np.ascontiguousarray(a)
def crop(a):
    S=a.shape[0];s=int(S*R.uniform(.84,1.));y,x=R.integers(0,S-s+1,2);return aug(cv2.resize(a[y:y+s,x:x+s],(128,128),interpolation=cv2.INTER_AREA))
def eigen(i):
    im=UP[i];h,w=im.shape[:2];s=int(min(h,w)*R.uniform(.72,1.));cx,cy=CX[i];x=int(np.clip(w*cx-s/2+R.uniform(-.12,.12)*s,0,w-s));y=int(np.clip(h*cy-s/2+R.uniform(-.12,.12)*s,0,h-s));return aug(cv2.resize(im[y:y+s,x:x+s],(128,128),interpolation=cv2.INTER_AREA))
from foxlat_tk import tk
im=[];T=[]
for a,p,v,n in E:
    for _ in range(n):
        q=crop(a);im.append(q);T.append([I['fuchszahl']]+([I['portrait' if p==1 else 'standing']])+([I[['','fuchszwei','fuchsdrei'][v]]] if v else [])+tk(q))
for i in range(12):
    for _ in range(40): q=eigen(i);im.append(q);T.append([I['fuchszahl'],I['portrait' if i in UPP else 'standing']]+tk(q))
print(len(E),len(im),'Gesicht',sum(I['portrait'] in t for t in T),flush=True)
m=AE();m.load_state_dict(torch.load('ae.pt')['m']);m.eval().to(memory_format=torch.channels_last);Z=[]
for j in range(0,len(im),64):
    x=torch.from_numpy(np.stack(im[j:j+64])).permute(0,3,1,2).float()/127.5-1
    with torch.no_grad(),torch.autocast('cpu',torch.bfloat16): Z.append(m.enc(x.to(memory_format=torch.channels_last)).float().half().numpy())
np.save('data/foxlat.npy',np.concatenate(Z));pickle.dump(T,open('data/foxtok.pkl','wb'))
