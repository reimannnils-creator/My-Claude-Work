# Laufzeit gegen PyTorch pruefen (Zufallsgewichte)
import torch,json,numpy as np,sys,base64,time
from nets import *; from export import build
torch.manual_seed(1);torch.set_num_threads(2)
cfg=dict(V=196,C=8,c=192,d=384,L=8,h=6,T=16)
D=Diff(**cfg);A=AE();S=SR();U=SR(32,4,2)
for m in (D,A,S,U):
    for p in m.parameters():
        if p.abs().sum()==0:p.data.normal_(0,.02)
mods={'d.':D.state_dict(),'a.':A.state_dict(),'s.':S.state_dict(),'u.':U.state_dict()}
print(build(mods,cfg,'/tmp/t.bin')/1e6,'MB')
# quantisierte Gewichte zuruecklesen, damit nur die Laufzeit verglichen wird
for m in (D,A,S,U):
    for k,p in m.state_dict().items():
        if p.ndim in(2,4) and p.numel()>4096 and not k.endswith('.ad'):
            r=p.reshape(p.shape[0],-1);sc=r.abs().amax(1,keepdim=True)/127+1e-12;p.copy_((torch.round(r/sc)*sc).reshape(p.shape))
x=torch.randn(1,8,16,16);w=torch.tensor([[3,17,55]+[0]*13]);t=torch.tensor([.7])
H={}
def hk(n):
    def f(m,i,o): H[n]=o[0].float().flatten().tolist() if o.ndim!=3 else o[0].T.float().flatten().tolist()
    return f
for n in ['i','e1','e2','dn','mod','te','pt']: getattr(D,n).register_forward_hook(hk(n))
for i in range(8): D.b[i].register_forward_hook(hk('b%d'%i))
D.b[0].qkv.register_forward_hook(hk('qkv0'));D.b[0].register_forward_pre_hook(lambda m,i:H.__setitem__('y0',i[0][0].T.flatten().tolist()));D.b[0].qkv.register_forward_pre_hook(lambda m,i:H.__setitem__('m0',i[0][0].T.flatten().tolist()));D.d2.register_forward_hook(hk('d2'))
with torch.no_grad(): v=D(x,t,w);y=A.dec(x);z=torch.randn(1,1,128,128);s=S(y,z)
json.dump(dict(x=x.flatten().tolist(),v=v.flatten().tolist(),y=y.flatten().tolist(),z=z.flatten().tolist(),s=s.flatten().tolist(),H=H),open('/tmp/t.json','w'))
from playwright.sync_api import sync_playwright
html='<canvas id=c></canvas><script>'+open('nn.js').read()+'</script>'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);g=b.new_page();g.on('console',lambda m:print('JS',m.text));g.set_content(html)
    g.evaluate('()=>{window.P=[]}')
    raw=base64.b64encode(open('/tmp/t.bin','rb').read()).decode()
    for i in range(0,len(raw),8_000_000): g.evaluate('s=>{P.push(s)}',raw[i:i+8_000_000])
    r=g.evaluate('''async([J,half])=>{const s=atob(P.join('')),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);
      const nn=new NN(document.getElementById('c'),{half}),B=new Bild(nn,u.buffer),err=(a,b)=>{let e=0,n=0;for(let i=0;i<a.length;i++){e+=(a[i]-b[i])**2;n+=b[i]**2}return Math.sqrt(e/n)};
      const o={};const chk=(n,x)=>{o[n]=+err(nn.read(x),J.H[n]).toExponential(2)};const oconv=nn.conv.bind(nn);nn.conv=(x,w,a,h)=>{const r=oconv(x,w,a,h);if(w===B.W['d.b.0.qkv']&&!o.qkv0)chk('m0',x),chk('qkv0',r);if(w===B.W['d.dn'])chk('dn',r);return r};const ob=B.block.bind(B);B.block=(x,i,M)=>{if(i==0&&!o.y0){chk('y0',x);const q=nn.read(x);o.per=[0,8,63,64,65,70].map(n=>{let e=0,m=0;for(let c=0;c<384;c++){e+=(q[c*80+n]-J.H.y0[c*80+n])**2;m+=J.H.y0[c*80+n]**2}return +(Math.sqrt(e/m)).toFixed(4)})}if(!o.b0)chk('mod',M);const r=ob(x,i,M);if(!('b'+i in o))chk('b'+i,r);return r};const oc=B.cb.bind(B);B.cb=(x,k,c)=>{const r=oc(x,k,c);const n=k.slice(2);if(J.H[n]&&!o[n])chk(n,r);return r};
      let t=performance.now();const x=nn.from(J.x,8,16,16),tx=B.text([3,17,55]),te=B.time(.7);chk('te',te);chk('pt',tx.pt);const v=nn.read(B.eps(x,te,tx));o.v=err(v,J.v);o.tv=performance.now()-t;t=performance.now();nn.read(B.eps(x,te,tx));o.tv2=performance.now()-t;
      return o;t=performance.now();const y=B.decode(x);o.y=err(nn.read(y),J.y);o.ty=performance.now()-t;let i=0;t=performance.now();const s4=B.sr(y,'s',()=>J.z[i++],10,4);o.s=err(nn.read(s4),J.s);o.ts=performance.now()-t;o.live=nn.live;o.gl=nn.gl.getError();return o}''',[json.load(open('/tmp/t.json')),len(sys.argv)>1])
    print(r);b.close()
