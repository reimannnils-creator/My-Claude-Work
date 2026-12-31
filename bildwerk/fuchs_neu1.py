"""Diffusion Fuchs neu: nur ganze, echte Fuchsfotos. Schritt 1: Bilder sammeln, DINO-Merkmale (nur zum Beschriften) -> oi/fn_roh.pkl, oi/fn_f.npy"""
import sys;sys.path[:0]=['gpu','/home/claude/dino'];import pickle,cv2,numpy as np,torch,torch.nn.functional as F,time;from lade import dino
q=pickle.load(open('gpu/daten/fx.pkl','rb'));o=np.load('gpu/daten/fx.bin.npy');b=np.memmap('gpu/daten/fx.bin',np.uint8,'r');A=[];
for i,(p,v) in enumerate(q['p']):
    a=cv2.imdecode(b[o[i]:o[i+1]],1)[...,::-1];m=None if q['m'][i] is None else np.unpackbits(q['m'][i][0])[:25600].reshape(160,160);A.append((a,m,'p' if p==1 else 's',q['bl'].get(i),'fx',i))
G=pickle.load(open('oi/fuchs_ganz.pkl','rb'));k=next(iter(G));print(k,[type(x).__name__+str(getattr(x,'shape','')) for x in G[k]])
pickle.dump(A,open('oi/fn_roh.pkl','wb'));D=dino().eval()
X=np.stack([cv2.resize(np.ascontiguousarray(a[0]),(168,168),interpolation=cv2.INTER_CUBIC) for a in A]);X=np.concatenate([X,X[:,:,::-1]]);M,S=np.float32([.485,.456,.406]),np.float32([.229,.224,.225]);O=[];t=time.time()
with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):
    for i in range(0,len(X),32):
        x=torch.from_numpy(((X[i:i+32]/255.-M)/S).astype(np.float32)).permute(0,3,1,2);f=D.forward_features(x);h=f['x_norm_patchtokens'].float();h=h.transpose(1,2).reshape(len(x),-1,12,12);c=F.adaptive_avg_pool2d(h,3).flatten(1);O.append(torch.cat([f['x_norm_clstoken'].float(),c],1).half())
        if i%640==0:print(i,round(time.time()-t),flush=True)
np.save('oi/fn_f.npy',torch.cat(O).numpy());print(len(A),'fertig')
