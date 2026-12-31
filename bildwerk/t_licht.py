import torch,json,numpy as np,base64,sys
from licht_net import *;from export import build
P=sys.argv[1] if len(sys.argv)>1 else 'oi/licht256.pt';q={k:v.float() for k,v in torch.load(P,weights_only=False,map_location='cpu')['e'].items()}
build({'l.':q},dict(rn=6),'/tmp/ln.bin')
for k,p in q.items():
    if p.ndim==4 and p.numel()>4096:r=p.reshape(p.shape[0],-1);sc=r.abs().amax(1,keepdim=True)/127+1e-12;q[k]=(torch.round(r/sc)*sc).reshape(p.shape)
m=Licht256();m.load_state_dict(q);m.eval();torch.manual_seed(1);x=torch.rand(1,3,256,256)*2-1;z=torch.randn(1,1,256,256)
with torch.no_grad():J=dict(x=x,z=z,a=m(x,torch.zeros(1),z),b=m(x,torch.ones(1),z))
J={k:v.flatten().tolist() for k,v in J.items()}
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);g=b.new_page();g.on('console',lambda m:print('JS',m.text));g.set_content('<canvas id=c></canvas><script>'+open('nn.js').read()+'</script>');g.evaluate('()=>{window.P=[]}');raw=base64.b64encode(open('/tmp/ln.bin','rb').read()).decode()
    for i in range(0,len(raw),8_000_000):g.evaluate('s=>{P.push(s)}',raw[i:i+8_000_000])
    print(g.evaluate('''async J=>{const s=atob(P.join('')),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);const nn=new NN(document.getElementById('c')),B=new Bild(nn,u.buffer),err=(a,b)=>{let e=0,n=0;for(let i=0;i<b.length;i++){e+=(a[i]-b[i])**2;n+=b[i]**2}return Math.sqrt(e/n).toExponential(1)},o={};
      const x=nn.from(J.x,3,256,256),z=nn.from(J.z,1,256,256);let q=performance.now();const l0=nn.live;o.a=err(nn.read(B.licht(x,0,z)),J.a);o.b=err(nn.read(B.licht(x,1,z)),J.b);o.leck=nn.live-l0;o.ms=Math.round(performance.now()-q);o.gl=nn.gl.getError();return o}''',J));b.close()
