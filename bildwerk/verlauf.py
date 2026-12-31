# Farbflaechen mit Verlauf: jede Flaeche bekommt eine geneigte Farbebene statt einer einzigen Farbe
import sys;sys.path.insert(0,'/home/claude/own/gpu');import numpy as np;from segpy import seg
_g={}
def flaechen(im,k=110.,mn=8,r=.02):
    im=np.ascontiguousarray(im);n,l,f=seg(im,k,mn);S=im.shape[0]
    if S not in _g:y,x=np.mgrid[:S,:S].astype(np.float32)/S;_g[S]=(x.ravel(),y.ravel())
    x,y=_g[S];l=l.ravel();n=int(l.max())+1;b=lambda w:np.bincount(l,w,n);c=im.reshape(-1,3).astype(np.float32);N=b(None).astype(np.float64);mx,my=b(x)/N,b(y)/N;X,Y=x-mx[l],y-my[l]
    A=np.empty((n,2,2));A[:,0,0]=b(X*X);A[:,1,1]=b(Y*Y);A[:,0,1]=A[:,1,0]=b(X*Y);A[:,0,0]+=r*r*N*.05+1e-6;A[:,1,1]+=r*r*N*.05+1e-6;o=np.empty_like(c)
    B=np.stack([np.stack([b(X*c[:,j]),b(Y*c[:,j])],1) for j in range(3)],2);G=np.linalg.solve(A,B);m=np.stack([b(c[:,j])/N for j in range(3)],1)
    for j in range(3):
        v=m[l,j]+G[l,0,j]*X+G[l,1,j]*Y;s=np.sqrt(np.maximum(b((c[:,j]-m[l,j])**2)/N,1e-3))*2.2;o[:,j]=np.clip(v,m[l,j]-s[l],m[l,j]+s[l])
    return n,np.clip(o,0,255).round().astype(np.uint8).reshape(im.shape)
