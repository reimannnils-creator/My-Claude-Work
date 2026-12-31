# Bringt die Auswahl etwas? DINO-Pruefer (nur Entwicklung) vergleicht Zufall und Auswahl
import sys;sys.argv=['x','1'];import mess;from mess import *;from urteil2 import punkte
torch.set_grad_enabled(False);U=torch.load('urteil.pt',weights_only=False);D_=torch.load('/tmp/uv.pt',weights_only=False);hv=np.load('oi/ur_hv.npz');fv=np.load('oi/ur_fv.npz')
def bild(z):return np.concatenate([dec(torch.from_numpy(z[i:i+40].astype(np.float32))) for i in range(0,len(z),40)])
x=bild(hv['z']);K=merk(x);S=K@LW.T*19.6+LB;H=[int(w[0]) for w in hv['w']];kr=[set(T[i]) for i in ixr];JW={h:np.array([a for a,s in enumerate(kr) if h in s][:4000],int) for h in set(H)}
n=np.array([np.sort(KR[JW[h]]@K[a])[::-1][:8].mean() if len(JW[h]) else np.nan for a,h in enumerate(H)]);g=np.array([S[a,C.index(h)]-gr[C.index(h)] if h in C else np.nan for a,h in enumerate(H)])
print('Zufall  erkannt %.3f naehe %.4f'%(np.nanmean(np.where(np.isnan(g),np.nan,g>0)),np.nanmean(n)))
for mx in(0,1.5,4):
    for ec in(0,.25,.5,1,2):
        p=punkte(U['h'],D_['Xv'],hv['w'],ec,mx);o=[]
        for N in(3,6):
            a=[j+int(np.argmax(p[j:j+N])) for j in range(0,240,N)];o+=[np.nanmean(np.where(np.isnan(g[a]),np.nan,g[a]>0)),np.nanmean(n[a])]
        print(f'max {mx} echt {ec}: von 3 erkannt %.3f naehe %.4f | von 6 erkannt %.3f naehe %.4f'%tuple(o),flush=True)
o=[n.reshape(40,6).max(1).mean()];print('Obergrenze naehe von 6',np.nanmean(np.nanmax(n.reshape(40,6),1)))
p=punkte(U['h'],D_['Xv'],hv['w'],.5,1.5).reshape(40,6);q=(-p).argsort(1);x=kl(x,110).reshape(40,6,110,110,3);r=np.stack([x[a][q[a]] for a in range(40)]);r=np.concatenate([np.concatenate(list(r[a]),1) for a in range(40)],0);cv2.imwrite('/tmp/wahl.jpg',np.hstack([r[i:i+1100] for i in range(0,4400,1100)])[...,::-1],[1,88])
fx=bild(fv['z']);p=punkte(U['f'],D_['Xw'],fv['w'],1.,1.5).reshape(30,6);q=(-p).argsort(1);x=kl(fx,110).reshape(30,6,110,110,3);r=np.concatenate([np.concatenate(list(x[a][q[a]]),1) for a in range(30)],0);cv2.imwrite('/tmp/wahlf.jpg',np.hstack([r[i:i+1100] for i in range(0,3300,1100)])[...,::-1],[1,88])
