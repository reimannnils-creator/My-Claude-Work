import torch,numpy as np,cv2,pickle;from nets import *;from voc import *
torch.set_num_threads(2);R=np.random.default_rng(7);from foxpose import P as PP,S as SS,UPP
NX=np.load('data/foxnah.npy');SI=sorted(i for i in SS if i<len(NX));F=NX[SI];n=len(F)
bg=np.stack([np.concatenate([f[:14].reshape(-1,3),f[:,:12].reshape(-1,3),f[:,-12:].reshape(-1,3)]).mean(0) for f in F]).astype(np.float32);BF=np.concatenate([bg,np.stack([f[:18].reshape(-1,3).mean(0) for f in F]),np.stack([f[-18:].reshape(-1,3).mean(0) for f in F])*1.4],1)
NA=np.load('data/foxnah.npy');UP=pickle.load(open('data/foxup.pkl','rb'));CX=[(.52,.42),(.52,.5),(.32,.55),(.42,.5),(.42,.5),(.47,.5),(.45,.5),(.55,.5),(.55,.5),(.62,.5),(.55,.5),(.5,.45)]
def nah(i):
    s=R.integers(128,161);y,x=R.integers(0,161-s,2);a=cv2.resize(NA[i][y:y+s,x:x+s],(128,128),interpolation=cv2.INTER_AREA);return aug(a)
def aug(a):
    a=a[:,::-1] if R.random()<.5 else a
    if R.random()<.5:a=np.clip(a.astype(np.float32)*R.uniform(.88,1.12)*R.uniform(.96,1.04,3)+R.uniform(-8,8),0,255).astype(np.uint8)
    return a
def eigen(i):
    im=UP[i];h,w=im.shape[:2];s=int(min(h,w)*R.uniform(.72,1.));cx,cy=CX[i];x=int(np.clip(w*cx-s/2+R.uniform(-.12,.12)*s,0,w-s));y=int(np.clip(h*cy-s/2+R.uniform(-.12,.12)*s,0,h-s));return aug(cv2.resize(im[y:y+s,x:x+s],(128,128),interpolation=cv2.INTER_AREA))
def one(i):
    s=R.integers(134,161);y,x=R.integers(0,161-s,2);a=cv2.resize(F[i][y:y+s,x:x+s],(128,128),interpolation=cv2.INTER_AREA);return a[:,::-1] if R.random()<.5 else a
def multi(i,k):
    d=((BF-BF[i])**2).sum(1);c=np.argsort(d)[1:16];js=[i]+list(R.choice(c,k-1,replace=False));R.shuffle(js);S=128
    sc=R.uniform(.60,.68) if k==2 else R.uniform(.44,.50);t=int(S*sc);C=np.zeros((S,S,3),np.float32);W=np.zeros((S,S,1),np.float32)+1e-6
    cx=[(q+.5)/k*S+R.uniform(-4,4) for q in range(k)];top=np.zeros((S,S,3),np.float32)
    im0=F[js[0]].astype(np.float32);
    # Hintergrund: oberer und unterer Bildrand der Fotos, weich gestreckt
    for q,j in enumerate(js):
        f=F[j].astype(np.float32);f=f[:,::-1] if R.random()<.5 else f;h=S-t;u=cv2.resize(f[:46],(S,S),interpolation=1);u=cv2.GaussianBlur(u,(0,0),2.2);w=np.exp(-((np.arange(S)-cx[q])/(S/k*.6))**2)[None,:,None];C+=u*w*.03;W+=w*.03
    o=R.permutation(k)
    for q in o:
        f=F[js[q]];f=f[:,::-1] if R.random()<.5 else f;a=cv2.resize(f,(t,t),interpolation=cv2.INTER_AREA).astype(np.float32);a+=(bg[js[0]]-bg[js[q]])*.6
        x0=int(round(cx[q]-t/2));y0=S-t-(0 if q==o[-1] or R.random()<.5 else int(R.uniform(0,.10)*S))
        ax=np.minimum(1,np.minimum(np.arange(t)+1,t-np.arange(t))/(t*.2));ay=np.minimum(1,(np.arange(t)+1)/(t*.3));m=((3*ay**2-2*ay**3)[:,None]*(3*ax**2-2*ax**3)[None])[...,None]
        X0,X1=max(0,x0),min(S,x0+t);C[y0:y0+t,X0:X1]+=(a*m)[:,X0-x0:X1-x0];W[y0:y0+t,X0:X1]+=m[:,X0-x0:X1-x0]
    return np.clip(C/W,0,255).astype(np.uint8)
def tk(a):
    H=cv2.cvtColor(np.ascontiguousarray(a),cv2.COLOR_RGB2HSV);t=[I['fox']];g=((H[...,0]>32)&(H[...,0]<85)&(H[...,1]>45)).mean();w=((H[...,1]<45)&(H[...,2]>165)).mean();d=(H[...,2]<70).mean();b=((H[...,0]>7)&(H[...,0]<=30)&(H[...,1]>50)).mean()
    if g>.4:t+=[I['green'],I['grass']]
    if w>.35:t+=[I['snow'],I['white']]
    if d>.5:t+=[I['dark'],I['night']]
    if b>.55 and w<.2:t+=[I['autumn'],I['brown']]
    return t
if __name__=='__main__':
    im=[];T=[];Q=[('n',i,'portrait') for i in sorted(PP) if i<len(NA) for _ in range(26)]+[('n',i,'standing') for i in SI for _ in range(11)]+[('u',i,'portrait' if i in UPP else 'standing') for i in range(12) for _ in range(130)]+[('m',i,2) for i in range(n) for _ in range(4)]+[('m',i,3) for i in range(n) for _ in range(3)]
    for q in Q:
        a=nah(q[1]) if q[0]=='n' else eigen(q[1]) if q[0]=='u' else multi(q[1],q[2]);a=np.ascontiguousarray(a);im.append(a);k=q[2] if q[0]=='m' else 1;T.append([I[['fuchszahl','fuchszwei','fuchsdrei'][k-1]]]+([I[q[2]]] if q[0]!='m' else [])+tk(a))
    cv2.imwrite('/tmp/fm.jpg',np.vstack([np.hstack([im[j] for j in range(len(T)) if T[j][0]==I[c]][::max(1,sum(t[0]==I[c] for t in T)//12)][:12]) for c in('fuchszahl','fuchszwei','fuchsdrei')])[...,::-1])
    m=AE();m.load_state_dict(torch.load('ae.pt')['m']);m.eval().to(memory_format=torch.channels_last);Z=[]
    for j in range(0,len(im),64):
        x=torch.from_numpy(np.stack(im[j:j+64])).permute(0,3,1,2).float()/127.5-1
        with torch.no_grad(),torch.autocast('cpu',torch.bfloat16): Z.append(m.enc(x.to(memory_format=torch.channels_last)).float().half().numpy())
    np.save('data/foxlat.npy',np.concatenate(Z));pickle.dump(T,open('data/foxtok.pkl','wb'));print(len(T),{k:sum(t[0]==I[k] for t in T) for k in('fuchszahl','fuchszwei','fuchsdrei')})
