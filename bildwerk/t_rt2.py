import torch,json,numpy as np,sys,base64
from detinf import *
def qz(m,sd):
    m.load_state_dict(sd)
    for k,p in m.state_dict().items():
        if p.ndim in(2,4) and p.numel()>4096 and not k.endswith('.ad'):r=p.reshape(p.shape[0],-1);sc=r.abs().amax(1,keepdim=True)/127+1e-12;p.copy_((torch.round(r/sc)*sc).reshape(p.shape))
    return m.eval()
G='/tmp/snap/';lf=lambda q:{k:v.float() for k,v in q.items()};sch=torch.load(G+'scharf.pt',weights_only=False,map_location='cpu');c=torch.load(G+'haupt.pt',weights_only=False);D0=qz(Diff(**c['cfg']),lf(c['ema']));D1=qz(Diff(**c['cfg']),lf(torch.load(G+'fuchs.pt',weights_only=False)['ema']));c=torch.load(G+'detail.pt',weights_only=False);E0=qz(Detail(**c['cfg']),lf(c['ema']));qz(A,lf(sch['a']));R0=qz(RS(),lf(sch['r']))
import sys as _s;from nets_gpu import Frei;FR=qz(Frei(),lf(torch.load(G+'frei.pt',weights_only=False,map_location='cpu')['ema']));torch.manual_seed(3);x=torch.randn(1,8,16,16);X=torch.randn(1,8,32,32);Z=torch.randn(1,8,32,32);im=torch.rand(1,3,256,256)*2-1;C=torch.randn(1,8,64,64);ids=[3,17,55];w=torch.tensor([ids+[0]*13]);t=torch.tensor([.7]);torch.set_autocast_enabled(False)
import detinf;real=torch.autocast
class No:
    def __init__(s,*a,**k):pass
    __enter__=lambda s:s;__exit__=lambda s,*a:None
torch.autocast=No
with torch.no_grad():J=dict(v=D0(x,t,w),f=D1(x,t,w),e=feld(E0,X,Z,.7,w),y=A.dec(X),m=FR(im),z=A.enc(im),r=R0(im,C))
J={k:v.flatten().tolist() for k,v in {**J,'x':x,'X':X,'Z':Z,'im':im,'C':C}.items()};json.dump(J,open('/tmp/t.json','w'))
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);g=b.new_page();g.on('console',lambda m:print('JS',m.text));g.set_content('<canvas id=c></canvas><script>'+open('nn.js').read()+'</script>');g.evaluate('()=>{window.P=[]}');raw=base64.b64encode(open('/tmp/net.bin','rb').read()).decode()
    for i in range(0,len(raw),8_000_000): g.evaluate('s=>{P.push(s)}',raw[i:i+8_000_000])
    print(g.evaluate('''async([J,half])=>{const s=atob(P.join('')),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);const nn=new NN(document.getElementById('c'),{half}),B=new Bild(nn,u.buffer),err=(a,b)=>{let e=0,n=0;for(let i=0;i<b.length;i++){e+=(a[i]-b[i])**2;n+=b[i]**2}return Math.sqrt(e/n).toExponential(1)},o={},I=[3,17,55];
      const x=nn.from(J.x,8,16,16),X=nn.from(J.X,8,32,32),Z=nn.from(J.Z,8,32,32),im=nn.from(J.im,3,256,256),C=nn.from(J.C,8,64,64);let tx=B.text(I),te=B.time(.7);o.haupt=err(nn.read(B.eps(x,te,tx)),J.v);B.setFox(true);tx=B.text(I);te=B.time(.7);o.fuchs=err(nn.read(B.eps(x,te,tx)),J.f);
      B.P='e.';tx=B.text(I);te=B.time(.7);const K=[[0,0],[0,16],[16,0],[16,16],[0,8],[8,0],[8,8],[8,16],[16,8]];let q=performance.now();const f=B.feld(X,Z,te,tx,K);o.detail=err(nn.read(f.v),J.e);o.ms9=Math.round(performance.now()-q);o.dec=err(nn.read(B.decode(X)),J.y);o.enc=err(nn.read(B.encode(im)),J.z);q=performance.now();o.frei=err(nn.read(B.frei(im)),J.m);o.msF=Math.round(performance.now()-q);o.gl=nn.gl.getError();return o}''',[J,len(sys.argv)>1]));b.close()
