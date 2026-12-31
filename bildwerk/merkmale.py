# Pruefer (nur Entwicklung, nichts davon im Produkt): DINOv2-Gesamtmerkmale fuer echte Fotos (r) oder ihre Farbflaechen (f). python merkmale.py r|f AUSGABE INDEXDATEI
import sys,time,numpy as np,cv2,torch;sys.path.insert(0,'/home/claude/dino');sys.path.insert(0,'gpu')
from lade import dino;from segpy import seg
torch.set_num_threads(2);torch.set_grad_enabled(False);cv2.setNumThreads(1)
if __name__=='__main__':
    art,aus,ix=sys.argv[1],sys.argv[2],np.load(sys.argv[3]);m=dino();o=np.load('gpu/daten/alle.bin.npy');b=np.memmap('gpu/daten/alle.bin',np.uint8,'r');K=np.empty((len(ix),384),np.float16);mu=torch.tensor([.485,.456,.406])[None,:,None,None];sd=torch.tensor([.229,.224,.225])[None,:,None,None];t=time.time()
    def lad(j):
        a=cv2.imdecode(b[o[j]:o[j+1]],1)[...,::-1]
        if art=='f':a=cv2.resize(seg(cv2.resize(a,(128,128),interpolation=cv2.INTER_AREA))[2],(112,112),interpolation=cv2.INTER_AREA)
        else:a=cv2.resize(a,(112,112),interpolation=cv2.INTER_AREA)
        return a
    from concurrent.futures import ThreadPoolExecutor as TP
    with TP(2) as e:
        vor=e.submit(lambda:[lad(j) for j in ix[:64]])
        for i in range(0,len(ix),64):
            x=vor.result();vor=e.submit(lambda q=ix[i+64:i+128]:[lad(j) for j in q]);X=torch.from_numpy(np.stack(x)).permute(0,3,1,2).float()/255
            with torch.autocast('cpu',torch.bfloat16):h=m.forward_features((X-mu)/sd)['x_norm_clstoken']
            K[i:i+len(x)]=torch.nn.functional.normalize(h.float(),dim=-1).numpy()
            if i%6400==0:print(i,len(ix),round(time.time()-t),flush=True)
    np.save(aus,K);print('FERTIG',flush=True)
