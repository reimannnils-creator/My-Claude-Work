import numpy as np,cv2
from texlib import TX,TMEAN
def mirror(a,n=160): a=np.mod(a,2*n);return np.where(a>=n,2*n-1-a,a)
_l=TX.astype(np.float32)@np.array([.3,.59,.11],np.float32)
def _lp(t):
    p=np.pad(t,40,mode='symmetric');return cv2.GaussianBlur(p,(0,0),13)[40:-40,40:-40]
HP=np.stack([np.clip(t-_lp(t),-70,70) for t in _l]).astype(np.float32)   # gleichmaessige Struktur ohne grosse Helligkeitsflecken
OK=np.load('/home/claude/own/tex/ok.npy')
def remap(TF,TG): # ungleichmaessige Texturen durch die naechste gleichmaessige derselben Art ersetzen
    o=np.where(OK)[0];D=((TF[:,None]-TF[None,o])**2).sum(-1)+(TG[:,None]!=TG[None,o])*4.;return np.where(OK,np.arange(len(TF)),o[D.argmin(1)])
def hint(lab,tid,x0,y0,seed=0):
    # Textur-Hilfe: nur Struktur (Helligkeit), gleiche Textur = gleicher Versatz, also nahtlos ueber Flaechengrenzen
    S0,S1=lab.shape;ys,xs=np.mgrid[:S0,:S1];t=tid[lab];return HP[t,mirror(ys+y0+(t*37+seed)%320),mirror(xs+x0+(t*91+seed*7)%320)]
def edges(lab,r):
    a=lab.astype(np.float32);k=np.ones((r,r),np.uint8);return (cv2.dilate(a,k)!=cv2.erode(a,k)).astype(np.float32)
