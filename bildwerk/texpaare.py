"""Trainingspaare fuer das Licht-Netz MIT Texturen: laesst die App selbst (texturHilfe) auf die Vorlagen los, fuer die ein scharfes Foto da ist. python3 texpaare.py ANZAHL -> gpu/daten/tpx.bin (Farbflaechen mit Texturen, 256), tpk.bin (Foto 256)"""
import sys,os,pickle,io,base64,time,json;sys.path[:0]=['/home/claude/own','/home/claude/own/gpu'];import numpy as np,cv2;from PIL import Image;from verlauf import flaechen
D_='/home/claude/own/gpu/daten/';N=int(sys.argv[1]);L=pickle.load(open('oi/vorlagen256.pkl','rb'));L=[q for q in L if not q[1]];D=pickle.load(open('oi/hoch.pkl','rb'));H=pickle.load(open('oi/ganz_hoch.pkl','rb'))
def foto(j):
    b=D.get(j) if j<10**7 else (H.get(j-10**7) or (None,))[0]
    return None if b is None else cv2.resize(cv2.imdecode(np.frombuffer(b,np.uint8),1)[...,::-1],(256,256),interpolation=cv2.INTER_AREA)
R=np.random.default_rng(11);O=[k for k in R.permutation(len(L)) if (L[k][4] in D if L[k][4]<10**7 else L[k][4]-10**7 in H)][:N];print(len(O),'Vorlagen mit Foto',flush=True)
from playwright.sync_api import sync_playwright
JS="""async([k,b,W,mk])=>{const im=new Image();im.src='data:image/png;base64,'+b;await im.decode();const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0);const d=g.getImageData(0,0,256,256).data,f2=new Float32Array(196608),f=new Float32Array(49152);for(let i=0;i<65536;i++)for(let j=0;j<3;j++)f2[i*3+j]=d[i*4+j]/127.5-1;for(let y=0;y<128;y++)for(let x=0;x<128;x++)for(let j=0;j<3;j++){const i=((y*2)*256+x*2)*3+j;f[(y*128+x)*3+j]=(f2[i]+f2[i+3]+f2[i+768]+f2[i+771])/4;}
 let m=null;if(mk){m=new Float32Array(65536);const s=atob(mk);for(let i=0;i<65536;i++)m[i]=s.charCodeAt(i)/255;}else m=undefined;const T=await texturHilfe({k,f,f2,mk:m,nah:W.nah},{seed:W.seed,ids:W.ids,tids:W.ids},W.ids,rng(W.seed),false);const e=g.createImageData(256,256);for(let i=0;i<65536;i++){for(let j=0;j<3;j++)e.data[i*4+j]=(T.f[i*3+j]+1)*127.5+.5;e.data[i*4+3]=255;}g.putImageData(e,0,0);return c.toDataURL('image/png').split(',')[1];}"""
if __name__=='__main__':
    import torch;from nets import Frei;from voc import ANI,I,V;torch.set_num_threads(1);fr=Frei();fr.load_state_dict({k:v.float() for k,v in torch.load('gpu/stand/frei.pt',map_location='cpu',weights_only=False)['ema'].items()});fr.eval()
    FT={I[w] for w in 'fox dog cat lion bear horse rabbit wolf deer tiger leopard cow goat squirrel kangaroo monkey raccoon otter panda camel donkey antelope giraffe zebra bison moose mouse hedgehog teddy'.split() if w in I};CL=I['close'];t0=time.time();AB=int(os.environ.get('AB','0'));P=[[0],[0],[0]]
    if AB:P=[np.load(D_+f'tp{c}.bin.npy').tolist() for c in 'xfk'];n_=min(len(q) for q in P);P=[q[:n_] for q in P];[os.truncate(D_+f'tp{c}.bin',q[-1]) for c,q in zip('xfk',P)]
    G=[open(D_+f'tp{c}.bin','ab' if AB else 'wb') for c in 'xfk']
    with sync_playwright() as p:
        def auf():
            b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);g=b.new_context(offline=True).new_page();g.goto('file:///home/claude/own/out/bildwerk.html');g.wait_for_function('typeof texturHilfe=="function"');g.evaluate('(async()=>{await start();await ladeTex();})()')
            return b,g
        b,g=auf()
        for z,k in enumerate(O):
            if z<AB:R.uniform();continue
            if z>AB and (z-AB)%500==0:
                try:b.close()
                except Exception:pass
                b,g=auf()
            a=foto(L[k][4]);t=[int(i) for i in L[k][0]]
            if a is None:continue
            f=flaechen(np.ascontiguousarray(a),float(R.uniform(24,60)),int(R.integers(3,7)))[1];x=io.BytesIO();Image.fromarray(f).save(x,'WEBP',quality=int(R.integers(38,56)),method=1);f=np.array(Image.open(x).convert('RGB'));mk=None
            if set(t)&FT:
                with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):mk=base64.b64encode((torch.sigmoid(fr(torch.from_numpy(f.copy()).permute(2,0,1)[None].float()/127.5-1).float())[0,0].numpy()*255).astype(np.uint8).tobytes()).decode()
            y=io.BytesIO();Image.fromarray(f).save(y,'PNG',compress_level=1)
            try:e=np.array(Image.open(io.BytesIO(base64.b64decode(g.evaluate(JS,[int(k),base64.b64encode(y.getvalue()).decode(),dict(seed=int(R.integers(1e6)),ids=t[:6],nah=CL in t),mk])))).convert('RGB'))
            except Exception as q:
                print('Fehler, Browser neu',str(q)[:80],flush=True)
                try:b.close()
                except Exception:pass
                time.sleep(20);b,g=auf();continue
            for d,h,s in((e,G[0],P[0]),(f,G[1],P[1]),(a,G[2],P[2])):c=cv2.imencode('.jpg',np.ascontiguousarray(d[...,::-1]),[1,95])[1].tobytes();h.write(c);s.append(s[-1]+len(c))
            if z%100==0:[h.flush() for h in G];[np.save(D_+f'tp{c}.bin.npy',s) for c,s in zip('xfk',P)];print(z,round(time.time()-t0),'s',flush=True)
        b.close()
    [h.close() for h in G];[np.save(D_+f'tp{c}.bin.npy',s) for c,s in zip('xfk',P)];print('FERTIG',len(P[0])-1,round(time.time()-t0),'s',flush=True)
