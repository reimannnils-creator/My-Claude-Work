import sys;sys.argv=['x','1'];from mess import *;import foxgpu as X_;from urteil2 import punkte
torch.set_grad_enabled(False);U=torch.load('urteil.pt',weights_only=False);D_=torch.load('/tmp/uv.pt',weights_only=False);fv=np.load('oi/ur_fv.npz')
E=np.stack([cv2.resize(np.ascontiguousarray(e[0]),(128,128),interpolation=cv2.INTER_AREA) for e in X_.E]);KE=np.concatenate([merk(E[i:i+100]) for i in range(0,len(E),100)]);np.save('/tmp/KE.npy',KE)
z=fv['z'];x=np.concatenate([dec(torch.from_numpy(z[i:i+40].astype(np.float32))) for i in range(0,180,40)]);K=merk(x);n=np.sort(K@KE.T,1)[:,::-1][:,:8].mean(1);print('Zufall %.4f  Obergrenze %.4f'%(n.mean(),n.reshape(30,6).max(1).mean()))
for mx in(0,1.5):
    for ec in(-1,-.5,0,.25,.5,1,3):
        p=punkte(U['f'],D_['Xw'],fv['w'],ec,mx);print(mx,ec,*['%.4f'%n[[j+int(np.argmax(p[j:j+N])) for j in range(0,180,N)]].mean() for N in(3,6)])
q=(-n.reshape(30,6)).argsort(1);x=kl(x,110).reshape(30,6,110,110,3);r=np.concatenate([np.concatenate(list(x[a][q[a]]),1) for a in range(30)],0);cv2.imwrite('/tmp/wahlf.jpg',np.hstack([r[i:i+1100] for i in range(0,3300,1100)])[...,::-1],[1,88])
