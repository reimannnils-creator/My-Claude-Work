# Bildwerk als lokale API (CPU, PyTorch). PORT kommt von der myserver MCP.
import base64,io,json,math,os,random,subprocess,sys,threading,time
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
os.environ['FL']='1';H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H)
import numpy as np,torch,torch.nn.functional as F
from PIL import Image
from nets import AE,Diff,RS,Frei
from licht_net import Licht256
from flach import flaechen
torch.set_num_threads(4)
LEX=json.load(open(H+'/lex.json'));W=H+'/netze/'
lade=lambda p:torch.load(W+p,map_location='cpu',weights_only=False)
fl=lambda q:{k:v.float() for k,v in q.items()}
def netz(m,q):m.load_state_dict(fl(q));return m.eval()
def diff(p):
    q=lade(p);return netz(Diff(**q['cfg']),q['ema'])
sch=lade('scharf.pt')
M={'haupt':diff('haupt.pt'),'fuchs':diff('fuchs.pt')}
if os.path.exists(W+'flaechen.pt'):M['flaechen']=diff('flaechen.pt')
ae=netz(AE(),sch['a']);restaur=netz(RS(),sch['r']);licht=netz(Licht256(),lade('licht256.pt')['e']);scharf=netz(RS(128,10),lade('rs7.pt')['m']);frei=netz(Frei(),lade('frei.pt')['ema'])
st=torch.from_numpy(np.load(W+'lstat.npy')).float();MU,SD=st[0][None,:,None,None],st[1][None,:,None,None]
SPERRE=threading.Lock()
MODELLE=('evara','diffusion','evara-fuchs','diffusion-fuchs')

def verstehe(prompt,fuchs,seed):
    p=subprocess.run(['node',H+'/words.js'],input=json.dumps(dict(p=prompt,fuchs=fuchs,seed=seed)),capture_output=True,text=True,timeout=30)
    if p.returncode:raise RuntimeError('Textverarbeitung: '+p.stderr[-200:])
    return json.loads(p.stdout)

def male(net,ids,leer,g,schritte,form,aus,gen):
    V=net.emb.num_embeddings
    def pad(a):
        a=[i for i in a if i<V][:16];return torch.tensor([a+[0]*(16-len(a))])
    w,u=pad(ids),pad(leer);x=torch.randn(1,8,16,16,generator=gen)
    sh=1.4;T=lambda i:sh*(1-i/schritte)/(1+(sh-1)*(1-i/schritte))
    alt=None;dv=1.
    for k in range(schritte):
        t=T(k);dt=T(k+1)-t;tt=torch.tensor([t]);gg=g if .1<t<.94 else 1.
        net.aus=-1;v=net(x,tt,w).float();q=v
        if gg!=1:q=net(x,tt,u).float()
        y=q+gg*(v-q) if gg!=1 else v
        if form and .05<t<.95:
            net.aus=aus;y=y+form*(v-net(x,tt,w).float());net.aus=-1
        ku=.5*dt/dv if alt is not None and k<schritte-1 else 0.
        x=x+dt*(y+ku*(y-(alt if alt is not None else y)));alt=y;dv=dt
    return ae.dec(x*SD+MU).float().clamp(-1,1)

def hoch(x,m):return F.interpolate(x,size=m,mode='bilinear',align_corners=False)
def doppelt(y,net,gen,fest):
    S=y.shape[-1];lo=hoch(y,S//2);C=torch.zeros(1,8,S//2,S//2);C[:,:3]=lo;C[:,5]=torch.randn(S//2,S//2,generator=gen);C[:,7]=1
    u=hoch(y,S*2);z=net(u,C).float().clamp(-1,1)
    if not fest:return z
    c=F.interpolate(y,size=S*2,mode='bicubic',align_corners=False).clamp(-1,1)
    b=F.avg_pool2d(F.pad(c,(1,1,1,1),mode='replicate'),3,1)
    return (.5*(c+.5*(c-b)).clamp(-1,1)+.5*z)

def lichtbild(a,t,gen):
    return licht(a,torch.tensor([float(t)]),torch.randn(1,1,256,256,generator=gen)).float().clamp(-1,1)

def png(a):
    b=io.BytesIO();a.save(b,'PNG');return base64.b64encode(b.getvalue()).decode()

def erzeuge(d):
    prompt=str(d.get('prompt',''))[:300];modell=d.get('modell','evara')
    if modell not in MODELLE:raise ValueError('modell muss eines von %s sein'%', '.join(MODELLE))
    size=int(d.get('groesse',512));schritte=min(60,max(8,int(d.get('schritte',22))));cfg=min(7.,max(1.,float(d.get('cfg',4))))
    if size not in (128,256,512,1024):raise ValueError('groesse: 128, 256, 512 oder 1024')
    seed=d.get('seed');seed=random.randrange(10**6) if seed is None else int(seed)
    fm=modell.endswith('fuchs');v=verstehe(prompt,fm,seed)
    if not v['ids']:raise ValueError('Kein bekanntes Wort im Text, z. B. "rotes Auto auf einer Strasse"')
    fw=v['fuchs'];evara=modell.startswith('evara');eigen=evara and not fw and 'flaechen' in M
    net=M['fuchs' if fw else 'flaechen' if eigen else 'haupt']
    ids=v['ids'] if (fw or eigen) else v['grund'];gen=torch.Generator().manual_seed(seed);t0=time.time()
    with SPERRE,torch.inference_mode():
        y=male(net,ids,v['leer'],cfg*(1 if fw else 1.625),schritte,.8,4 if fw else 3,gen)
        if evara:
            a=((y[0].permute(1,2,0).numpy()+1)*127.5).astype(np.uint8)
            if not eigen:a=flaechen(a)[1]
            f=torch.from_numpy(a.copy()).permute(2,0,1)[None].float()/127.5-1
            y=lichtbild(F.interpolate(f,size=256,mode='bicubic',align_corners=False).clamp(-1,1),0,gen)
            if size==128:y=hoch(y,128)
        elif size>128:
            y=lichtbild(doppelt(y,restaur,gen,False),1,gen)
        while y.shape[-1]<size:y=doppelt(y,scharf,gen,True)
    im=Image.fromarray(((y[0].permute(1,2,0).numpy()+1)*127.5+.5).clip(0,255).astype(np.uint8))
    return dict(bild=png(im),format='png',groesse=size,modell=modell,seed=seed,verstanden=v['deutsch'],unbekannt=v['fremd'],sekunden=round(time.time()-t0,1))

def freistellen(d):
    s=str(d.get('bild',''));s=s.split(',',1)[1] if s.startswith('data:') else s
    if not s:raise ValueError('bild fehlt (PNG/JPEG als Base64)')
    im=Image.open(io.BytesIO(base64.b64decode(s)))
    if im.width*im.height>40_000_000:raise ValueError('Bild zu gross')
    im=im.convert('RGB');im.thumbnail((1600,1600));k=max(im.size);q=Image.new('RGB',(k,k),(127,127,127));o=((k-im.width)//2,(k-im.height)//2);q.paste(im,o)
    x=torch.from_numpy(np.array(q.resize((256,256),Image.BILINEAR))).permute(2,0,1)[None].float()/127.5-1;t0=time.time()
    with SPERRE,torch.inference_mode():
        m=torch.sigmoid((frei(x)+frei(x.flip(3)).flip(3))/2)
        m=((m-.3)/.42).clamp(0,1);m=m*m*(3-2*m)
        m=F.interpolate(m,size=(k,k),mode='bilinear',align_corners=False)[0,0]
    al=Image.fromarray((m.numpy()*255).astype(np.uint8)).crop((o[0],o[1],o[0]+im.width,o[1]+im.height));im.putalpha(al)
    return dict(bild=png(im),format='png',breite=im.width,hoehe=im.height,sekunden=round(time.time()-t0,1))

class Anfrage(BaseHTTPRequestHandler):
    def _json(s,code,d):
        b=json.dumps(d,ensure_ascii=False).encode();s.send_response(code);s.send_header('content-type','application/json; charset=utf-8');s.send_header('content-length',str(len(b)));s.end_headers();s.wfile.write(b)
    def do_GET(s):s._json(200,dict(ok=True,modelle=MODELLE,flaechen_netz='flaechen' in M,pfade=['generate','freistellen']))
    def do_POST(s):
        try:
            f={'generate':erzeuge,'freistellen':freistellen}.get(s.path.strip('/').split('?')[0])
            if not f:return s._json(404,dict(fehler='Pfad: generate oder freistellen'))
            s._json(200,f(json.loads(s.rfile.read(int(s.headers.get('content-length',0))) or b'{}')))
        except ValueError as e:s._json(400,dict(fehler=str(e)))
        except Exception as e:
            print(repr(e),file=sys.stderr,flush=True);s._json(500,dict(fehler='interner Fehler'))
ThreadingHTTPServer(('127.0.0.1',int(os.environ.get('PORT',8800))),Anfrage).serve_forever()
