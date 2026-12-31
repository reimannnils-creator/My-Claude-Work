# Textur-Zuordner: lernt aus Farbflaechen + Beschreibung, welche Oberflaeche in eine Flaeche gehoert
import torch,torch.nn as nn,torch.nn.functional as F,numpy as np,cv2,pickle,time
from segpy import seg;from texlib import *
torch.set_num_threads(2);NV=196
def regions(small,big=None):
    n,l,f=seg(small,220.,20);H=l.shape[0];ys,xs=np.mgrid[:H,:H];c=np.bincount(l.ravel(),minlength=n).astype(np.float32)
    av=lambda a:np.bincount(l.ravel(),a.ravel(),n)/c
    col=np.stack([av(small[...,i].astype(np.float32)) for i in range(3)],1)/255;cx,cy=av(xs/H),av(ys/H);sx=np.sqrt(np.maximum(0,av((xs/H)**2)-cx**2));sy=np.sqrt(np.maximum(0,av((ys/H)**2)-cy**2))
    t=np.zeros((n,4),np.float32);t[np.unique(l[0]),0]=1;t[np.unique(l[-1]),1]=1;t[np.unique(l[:,0]),2]=1;t[np.unique(l[:,-1]),3]=1
    nb=np.zeros((n,3),np.float32);w=np.zeros(n,np.float32)
    for a,b in((l[:,1:],l[:,:-1]),(l[1:],l[:-1])):
        q=a!=b;p,r=a[q],b[q]
        for u,v in((p,r),(r,p)):
            np.add.at(nb,u,col[v]);np.add.at(w,u,1)
    nb/=np.maximum(w,1)[:,None]
    X=np.concatenate([col*2-1,np.stack([cx*2-1,cy*2-1,np.sqrt(c)/64,sx*4,sy*4],1),t,nb*2-1],1).astype(np.float32)
    M=None
    if big is not None:
        m=maps(big);L=cv2.resize(l.astype(np.float32),big.shape[1::-1],interpolation=0).astype(int).ravel();cc=np.maximum(1,np.bincount(L,minlength=n));M=np.stack([np.bincount(L,m[...,i].ravel(),n)/cc for i in range(9)],1)
    return n,l,f,X,M
W_=lambda *a:{I[x] for x in a if x in I}
SKY=W_('sky','cloud','sunset','sunrise','star','aurora','overcast','rainbow','moon','sun','storm','wispy');WAT=W_('water','lake','river','ocean','wave','stream','pond','waterfall','foam','reflection','ripple','swimming','beach','shore','coast','marsh');SNO=W_('snow','ice','glacier','winter');SAN=W_('sand','dune','desert','beach','road','path','field','canyon');GRA=W_('grass','field','meadow','savanna','hill','grazing','valley','vegetation');LAU=W_('tree','forest','bush','leaf','branch','vegetation','pine','palm','plant','flower','moss','autumn','reed');FEL=W_('rock','mountain','cliff','canyon','stone','peak','volcano','cave','coast','valley','ridge')
BIRD={I[x] for x in ['bird','duck','swan','goose','seagull','eagle','hawk','owl','heron','pelican','flamingo','penguin','parrot','peacock','chicken','wing','beak','feather']}
FUR={i for i in ANI if i not in BIRD and V[i] not in('fish','dolphin','whale','turtle','lizard','snake','frog','butterfly','bee','dragonfly','insect','spider','crab','animal')}|{I['fur']}
def allowed(tok,X):
    s=set(tok);cx,cy,sz=X[:,3],X[:,4],X[:,5];n=len(X);P=np.full((n,11),9.,np.float32)
    top=(cy<.15)&((X[:,8]>0)|(cy<-.35))
    if s&SKY: P[top,0]=-.6;P[top,1]=0 if I['cloud'] in s or I['overcast'] in s else .5
    if s&WAT: P[cy>-.35,2]=0
    if s&SNO: P[:,7]=0
    if s&SAN: P[cy>-.3,3]=.1
    if s&GRA: P[cy>-.4,4]=0
    if s&LAU: P[:,5]=0
    if s&FEL: P[:,6]=0
    mid=(np.abs(cx)<.62)&(cy>-.75)&(cy<.75)&(sz<.95)
    if s&FUR: P[mid,8]=-.25
    if s&BIRD: P[mid,9]=-.25
    P[:,10]=.55;return P
def assign(X,M,tok,R=None,k=4,P=None):
    f=feat(M);P=allowed(tok,X) if P is None else P;D=np.sqrt(((f[:,None]-TF[None])**2).sum(-1))+P[:,TG];s=set(tok)
    b=np.array([.25*min(2,len(s&t)) for t in TT],np.float32);D=D-b[None]
    if R is None:return D.argmin(1)
    q=np.argpartition(D,k,1)[:,:k];return q[np.arange(len(X)),R.integers(0,k,len(X))]
class ZN(nn.Module):
    def __init__(s): super().__init__();s.a=nn.Linear(15+NV,192);s.b=nn.Linear(192,192);s.c=nn.Linear(192,16)
    def forward(s,x): return s.c(F.silu(s.b(F.silu(s.a(x)))))
def mh(t):
    a=np.zeros(NV,np.float32);a[[i for i in t if i<NV]]=1;return a
if __name__=='__main__':
    N=int(np.load('data/nhi.npy'));H=np.load('data/hi512.npy',mmap_mode='r');T=pickle.load(open('data/hitok.pkl','rb'));R=np.random.default_rng(3);t=time.time()
    LB=np.lib.format.open_memmap('data/hilab.npy','w+',np.uint16,(N,128,128));RG=[];XX=[];YY=[];II=[]
    for i in range(N):
        big=np.ascontiguousarray(H[i]);n,l,f,X,M=regions(cv2.resize(big,(128,128),interpolation=cv2.INTER_AREA),big);LB[i]=l
        ti=assign(X,M,T[i],R);RG.append((np.clip(M[:,:3]*255,0,255).astype(np.uint8),ti.astype(np.int16)))
        best=assign(X,M,T[i]);XX.append(X);YY.append(np.concatenate([feat(M)[:,3:8],TG[best][:,None]],1));II+= [i]*n
        if i%2000==0:print(i,round(time.time()-t),flush=True)
    pickle.dump(RG,open('data/hireg.pkl','wb'));X=torch.from_numpy(np.concatenate(XX));Y=torch.from_numpy(np.concatenate(YY)).float();II=torch.tensor(II);MH=torch.from_numpy(np.stack([mh(x) for x in T]));print('Flaechen',len(X),np.bincount(Y[:,5].long(),minlength=11),flush=True)
    m=ZN();o=torch.optim.AdamW(m.parameters(),2e-3);S=6000;sz=X[:,5].clamp(.05,1)
    for it in range(S):
        for g in o.param_groups:g['lr']=2e-3*(1-it/S)
        j=torch.randint(0,len(X),(1024,));p=MH[II[j]]*(torch.rand(1024,NV)<torch.rand(1024,1)*1.2);y=m(torch.cat([X[j],p],1));w=sz[j]
        l=(F.smooth_l1_loss(y[:,:5],Y[j,:5],reduction='none').mean(1)*w).mean()*4+(F.cross_entropy(y[:,5:],Y[j,5].long(),reduction='none')*w).mean()
        o.zero_grad();l.backward();o.step()
        if it%1000==999:print(it,l.item(),(y[:,5:].argmax(1)==Y[j,5]).float().mean().item(),flush=True)
    torch.save(m.state_dict(),'zuord.pt')
