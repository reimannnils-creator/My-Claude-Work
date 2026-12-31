# Beide Koepfe zusammensetzen: Woerter + Guete-Zeile -> urteil.pt
import sys;sys.argv=['x','1'];from urteil2 import *
def ridge(X,y,l):
    m,s=X.mean(0),X.std(0)+1e-4;Z=(X-m)/s;b=y.mean();w=torch.linalg.solve(Z.T@Z+l*len(Z)*torch.eye(Z.shape[1]),Z.T@(y-b));return m,s,w
def test(n,p,N_=(3,6)):
    n=n.reshape(-1,6);p=p.reshape(-1,6);return ' '.join('%.4f'%np.nanmean([n[a,j:j+N][p[a,j:j+N].argmax()] for a in range(len(n)) for j in range(0,6,N)]) for N in N_)
if __name__=='__main__':
    Q=np.load('/tmp/u5.npz');U=torch.load('urteil.pt',weights_only=False);D_=torch.load('/tmp/uv.pt',weights_only=False);t=lambda a:torch.from_numpy(a).float();f=netz4('gpu/stand/fuchs.pt');fe=np.load('oi/ur_fe.npz');ok=(fe['w']!=FM).all(1);Fe=mk(f,fe['z'][ok],[NF]);hf=koepfe(Fe,[list(w) for w in fe['w'][ok]],t(Q['Xf']),Fe,'fuchs',60,4)
    def setze(h,X,y,l):        # Guete-Zeile in dieselbe Normierung wie die Wort-Zeilen
        m,s,w=ridge(X[:,h['b']],y,l);W=w/s*h['s'];p=((X[:,h['b']]-h['m'])/h['s'])@W;st=p.std();h['W'][-1]=W/st;h['B'][-1]=-p.mean()/st
    fv=np.load('oi/ur_fv.npz');hv=np.load('oi/ur_hv.npz');setze(hf,t(Q['Xf']),t(Q['yf']),1.);h=U['h'];setze(h,t(Q['Xh']),t(Q['yr']),2.)
    for ec in(0,.5,1,2,4):print('Fuchs',ec,test(Q['nv'],punkte(hf,D_['Xw'],fv['w'],ec)),'| alles',test(Q['nh'],punkte(h,D_['Xv'],hv['w'],ec)),test(Q['gh'],punkte(h,D_['Xv'],hv['w'],ec)))
    hf['echt']=2.;h['echt']=1.;torch.save(dict(h=h,f=hf),'urteil.pt')
