# Zuordner neu lernen: Foto-Netz (12 Oberflaechen, bessere Texturen) und eigenes Fuchs-Netz (weiss durch die Masken, welche Flaeche Fell ist)
import sys;sys.path.insert(0,'gpu')
import torch,torch.nn as nn,torch.nn.functional as F,numpy as np,cv2,pickle,time
import zuord as Z;from zuord import regions,mh,SKY,WAT,SNO,SAN,GRA,LAU,FEL,W_,I,NV;from texlib3 import TX,TG,TF,TT,FU,ALT,feat,smoothlab
import foxgpu as X_
torch.set_num_threads(2);HOLZ=W_('tree','forest','branch','pine','palm','squirrel','owl','bush','wood');GEN=np.where(~FU&(TG!=10))[0]
class ZN(nn.Module):
    def __init__(s,o=17): super().__init__();s.a=nn.Linear(15+NV,192);s.b=nn.Linear(192,192);s.c=nn.Linear(192,o)
    def forward(s,x): return s.c(F.silu(s.b(F.silu(s.a(x)))))
def allowed(tok,X):
    P=np.concatenate([Z.allowed(tok,X),np.full((len(X),1),9.,np.float32)],1)
    if set(tok)&HOLZ:P[:,11]=np.where(X[:,7]>X[:,6]*1.25,-.15,.75)
    return P
def assign(X,M,tok,nur=None,P=None):
    P=allowed(tok,X) if P is None else P;J=GEN;D=np.sqrt(((feat(M)[:,None]-TF[None,J])**2).sum(-1))+P[:,TG[J]]+.06*ALT[J];s=set(tok);b=np.array([.25*min(2,len(s&TT[j])) for j in J],np.float32);return J[(D-b[None]).argmin(1)]
def lerne(X,Y,II,MH,S,st):
    m=ZN();o=torch.optim.AdamW(m.parameters(),2e-3);sz=X[:,5].clamp(.05,1);h=len(X)*19//20
    for it in range(S):
        for g in o.param_groups:g['lr']=2e-3*(1-it/S)
        j=torch.randint(0,h,(1024,));p=MH[II[j]]*(torch.rand(1024,NV)<torch.rand(1024,1)*1.2);y=m(torch.cat([X[j],p],1));w=sz[j];l=(F.cross_entropy(y[:,5:],Y[j,5].long(),reduction='none')*w).mean()
        if st:l=l+(F.smooth_l1_loss(y[:,:5],Y[j,:5],reduction='none').mean(1)*w).mean()*4
        o.zero_grad();l.backward();o.step()
    with torch.no_grad():
        j=torch.arange(h,len(X));y=m(torch.cat([X[j],MH[II[j]]],1))[:,5:].argmax(1)==Y[j,5].long();print('Treffer',y.float().mean().item(),'nach Groesse',(y*sz[j]).sum().item()/sz[j].sum().item(),flush=True)
    return m.state_dict()
if __name__=='__main__':
    t=time.time();R=np.random.default_rng(3);XX,YY,II,TK=[],[],[],[]
    if 'fuchs' not in sys.argv:
        N=9000;H=np.load('data/hi512.npy',mmap_mode='r');T=pickle.load(open('data/hitok.pkl','rb'));ix=np.sort(R.permutation(int(np.load('data/nhi.npy')))[:N])
        for a,i in enumerate(ix):
            big=np.ascontiguousarray(H[i]);n,l,f,X,M=regions(cv2.resize(big,(128,128),interpolation=cv2.INTER_AREA),big);b=assign(X,M,T[i]);XX.append(X);YY.append(np.concatenate([feat(M)[:,3:8],TG[b][:,None]],1));II+=[a]*n
            if a%1500==0:print(a,round(time.time()-t),flush=True)
        o=R.permutation(sum(map(len,XX)));x,y=torch.from_numpy(np.concatenate(XX)[o]),torch.from_numpy(np.concatenate(YY)[o]).float();print(np.bincount(y[:,5].long(),minlength=12));torch.save(lerne(x,y,torch.tensor(II)[o],torch.from_numpy(np.stack([mh(T[i]) for i in ix])),7000,1),'zuord3.pt')
    # Fuchs
    XX,YY,II,TK=[],[],[],[];T,O,G=X_.gruende();o=np.load(X_.D_+'bilder.bin.npy');bb=np.memmap(X_.D_+'bilder.bin',np.uint8,'r');J=[j for j in X_.BL if X_.MK[j] is not None];K=list(G);SE=X_.schatten
    einsetz=X_.einsetzen;ORT=X_.ORT;t=time.time();a=0
    while a<6000:
        k=K[R.integers(len(K))];q=G[k][R.integers(len(G[k]))];bt=[x for x in T[q] if x in O][:7];bg=cv2.imdecode(bb[o[q]:o[q+1]],1)[...,::-1];j=J[R.integers(len(J))]
        # Maske: derselbe Fuchs mit gleichem Zufall auf Schwarz und Weiss
        s=int(R.integers(1<<30))
        try:im,tk=einsetz(j,bg,bt,np.random.default_rng(s))
        except Exception:continue
        d=np.abs(im.astype(int)-bg.astype(int)).sum(2)
        w0=X_.wetter;X_.wetter=lambda im,R:(im,[])
        try:p=einsetz(j,np.zeros_like(bg)+np.uint8([255,0,255]),bt,np.random.default_rng(s))[0]
        finally:X_.wetter=w0
        mk=(np.abs(p.astype(int)-p[2,2].astype(int)).sum(2)>90).astype(np.float32);n,l,f,X,M=regions(cv2.resize(im,(128,128),interpolation=cv2.INTER_AREA),cv2.resize(im,(512,512),interpolation=cv2.INTER_CUBIC));mk=cv2.resize(mk,(128,128),interpolation=cv2.INTER_AREA);fa=np.bincount(l.ravel(),mk.ravel(),n)/np.bincount(l.ravel(),minlength=n)
        P=allowed([x for x in tk if x not in X_.ANI],X);P[:,8]=9;P[:,9]=9;b=assign(X,M,bt,P=P);g=np.where(fa>.5,8,TG[b]);XX.append(X);YY.append(np.concatenate([np.zeros((n,5),np.float32),g[:,None]],1));II+=[a]*n;TK.append(tk);a+=1
        if a%1500==0:print('Fuchs',a,round(time.time()-t),flush=True)
        if a==5:cv2.imwrite('/tmp/fm.jpg',np.hstack([cv2.resize(im,(128,128)),f,np.repeat((mk*255).astype(np.uint8)[...,None],3,2)])[...,::-1])
    o=R.permutation(sum(map(len,XX)));x,y=torch.from_numpy(np.concatenate(XX)[o]),torch.from_numpy(np.concatenate(YY)[o]).float();print(np.bincount(y[:,5].long(),minlength=12));torch.save(lerne(x,y,torch.tensor(II)[o],torch.from_numpy(np.stack([mh(q) for q in TK])),6000,0),'zuord3f.pt');print('FERTIG')
