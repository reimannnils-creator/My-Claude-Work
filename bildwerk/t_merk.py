# Stimmen die Merkmale und Punkte des eigenen Pruefers im Browser mit PyTorch ueberein?
import sys;sys.argv=['x','1'];from urteil2 import *;from playwright.sync_api import sync_playwright
torch.set_grad_enabled(False);U=torch.load('urteil.pt',weights_only=False);z=np.load('oi/ur_hv.npz')['z'][:4].astype(np.float32);zf=np.load('oi/ur_fv.npz')['z'][:4].astype(np.float32);O=[]
def py(p,z,leer,h):
    m=netz4(p);H={};hk=m.b[h['k']].register_forward_hook(lambda _,a,o:H.__setitem__(0,o[:,:64].float()));torch.autocast  # ohne bfloat16
    m(torch.from_numpy(z),torch.full((len(z),),.1),torch.tensor([pad(leer)]*len(z)));hk.remove();f=torch.cat([H[0].mean(1),H[0].amax(1)],1);return f.numpy(),(((f-h['m'])/h['s'])@h['W'].T+h['B']).numpy()
A=py('gpu/stand/haupt.pt',z,[],U['h']);Bf=py('gpu/stand/fuchs.pt',zf,[NF],U['f'])
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);g=b.new_page();g.on('pageerror',lambda e:print('FEHLER',str(e)[:300]));g.goto('file:///home/claude/own/out/bildwerk.html')
    r=g.evaluate('''async([a,f,nf])=>{await start();const o=[];for(const[L,fu]of[[a,0],[f,1]]){B.P='d.';B.setFox(!!fu);const H=B.h.cfg.u[fu],p=fu?'uf.':'uh.';for(const z of L){const x=nn.from(new Float32Array(z),8,16,16),te=B.time(.1),K=B.text(fu?[nf]:[]),v=B.merk(x,te,K,H.k),m=B.roh(p+'m'),s=B.roh(p+'s'),W=B.roh(p+'W'),b=B.roh(p+'b'),D=v.length;o.push([[...v],[...b].map((c,k)=>{let q=c;for(let j=0;j<D;j++)q+=W[k*D+j]*(v[j]-m[j])/s[j];return q;})]);nn.free(x,te,K.tok,K.pt);}}return[o,nn.live];}''',[[q.flatten().tolist() for q in z],[q.flatten().tolist() for q in zf],int(NF)]);b.close()
o,live=r
for n,(X,k0) in dict(alles=(A,0),fuchs=(Bf,4)).items():
    f=np.array([o[k0+i][0] for i in range(4)]);s=np.array([o[k0+i][1] for i in range(4)]);print(n,'Merkmale Abweichung %.4f (Groesse %.3f)'%(np.abs(f-X[0]).mean(),np.abs(X[0]).mean()),'Punkte Abweichung %.4f (Streuung %.3f)'%(np.abs(s-X[1]).mean(),X[1].std()))
print('offene Texturen',live)
