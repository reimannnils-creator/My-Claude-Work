"""Trainingssatz 'klar': je Motiv die am besten erkennbaren Fotos (klar_wahl.py, klar_wahl2.py), dazu dieselben Fotos gespiegelt neu kodiert. -> gpu/daten/klar.npz (ix), klar_z.npy (gespiegelt), Merkmale werden beim Laden gespiegelt"""
import sys;sys.path.insert(0,'gpu');import numpy as np,cv2,torch,time,pickle;from voc import V,I,ANI,OBJ;from nets import AE;from multiprocessing import Pool
q=np.load('gpu/daten/klar_p.npz');P,S,h,t1,y=q['p'],q['s'],q['haupt'],q['t1'],q['y'];rk=lambda a:np.argsort(np.argsort(a))/max(1,len(a));IX=[];o=np.load('gpu/daten/alle.bin.npy');b=np.memmap('gpu/daten/alle.bin',np.uint8,'r')
weg={I[w] for w in('fox','clear','modern','old','small','wide','tall','standing','sign','flag') if w in I}
for i in range(1,len(V)):
    ix=np.flatnonzero(h==i)
    if len(ix)<60 or i in weg:continue
    r=rk(S[ix])+.5*rk(P[ix])+.25*t1[ix]+.6*(y[ix]>0);k=int(min(700,max(50,(.3 if i in ANI or i in OBJ else .2)*len(ix))));IX.append(ix[np.argsort(-r)[:k]])
IX=np.unique(np.concatenate(IX));print(len(IX),'Fotos,',len(set(h[IX])),'Motive',flush=True);np.savez('gpu/daten/klar.npz',ix=IX,h=h[IX])
def lad(j):cv2.setNumThreads(1);a=cv2.imdecode(b[o[j]:o[j+1]],1)[:,::-1,::-1];return cv2.resize(a,(128,128),interpolation=cv2.INTER_AREA) if a.shape[0]!=128 else np.ascontiguousarray(a)
if __name__=='__main__':
    torch.set_num_threads(2);ae=AE();ae.load_state_dict({k:v.float() for k,v in torch.load('gpu/ae.pt',map_location='cpu').items()});ae.eval();s=torch.from_numpy(np.load('gpu/daten/lstat.npy')).float();MU,SD=s[0][None,:,None,None],s[1][None,:,None,None];Z=np.empty((len(IX),8,16,16),np.int8);t0=time.time();z0=np.load('gpu/daten/z.npy',mmap_mode='r')[0]
    enc=lambda B:(((ae.enc((torch.from_numpy(B).permute(0,3,1,2).float()/127.5-1).contiguous(memory_format=torch.channels_last)).float()-MU)/SD)*28).round().clamp(-127,127).to(torch.int8).numpy()
    with torch.no_grad(),torch.autocast('cpu',torch.bfloat16),Pool(1) as p:
        B=np.stack([lad(j) for j in IX[:8]]);e=enc(np.ascontiguousarray(B[:,:,::-1]));print('Probe gegen vorhandene Kurzform, mittlere Abweichung',np.abs(e.astype(int)-z0[IX[:8]]).mean(),'von',np.abs(z0[IX[:8]].astype(int)).mean(),flush=True)
        G=p.imap(lad,IX,64)
        for i in range(0,len(IX),128):
            Z[i:i+128]=enc(np.stack([next(G) for _ in range(min(128,len(IX)-i))]))
            if i%12800==0:print(i,round(time.time()-t0),'s',flush=True)
    np.save('gpu/daten/klar_z.npy',Z);print('FERTIG',Z.shape)
