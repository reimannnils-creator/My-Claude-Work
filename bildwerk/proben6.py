"""Proben wie in der App: Evara aus den Vorlagen, die t_szene2.py im Browser gewaehlt hat (/tmp/sz_*.png); Diffusion komplett in PyTorch. python3 proben6.py SAAT"""
import os,sys;from evara_py import *;import foxgpu as X_;from licht_net import Licht256;from urteil2 import mk,punkte;from PIL import ImageDraw,ImageFont
torch.set_grad_enabled(False);SEED=int(sys.argv[1]);LI=Licht256();LI.load_state_dict({k:v.float() for k,v in torch.load('oi/licht256.pt',map_location='cpu',weights_only=False)['e'].items()});LI.eval();r0=rsnetz();r1=RS();r1.load_state_dict({k:v.float() for k,v in torch.load('oi/rs6.pt',map_location='cpu',weights_only=False)['m'].items()}) if os.path.exists('oi/rs6.pt') else r1.load_state_dict(r0.state_dict());r1.load_state_dict({k:.7*v+.3*r0.state_dict()[k] for k,v in r1.state_dict().items()});r1.eval()
if os.path.exists('oi/rs7.pt'):q=torch.load('oi/rs7.pt',map_location='cpu',weights_only=False);r1=RS(q['c'],q['n']);r1.load_state_dict({k:v.float() for k,v in q['m'].items()});r1.eval()
G_=torch.Generator().manual_seed(SEED)
def hoch2(net,y):
    o=[]
    for i in range(len(y)):
        S=y.shape[-1];k=torch.zeros(1,8,S//2,S//2);k[:,:3]=F.avg_pool2d(y[i:i+1],2);k[:,5]=torch.randn(S//2,S//2,generator=G_);k[:,7]=1
        with torch.autocast('cpu',torch.bfloat16):o.append(net(F.interpolate(y[i:i+1],scale_factor=2.,mode='bilinear'),k).float().clamp(-1,1))
    return torch.cat(o)
def fest(y):      # letzte Verdopplung wie in der App: 50 % Schaerfung, 50 % vergroessertes Licht-Bild mit klaren Kanten
    b=F.interpolate(y,scale_factor=2.,mode='bicubic').clamp(-1,1);b=(b+.5*(b-F.avg_pool2d(F.pad(b,(1,)*4,mode='replicate'),3,1))).clamp(-1,1);return .5*b+.5*hoch2(r1,y)
def licht(y,t):
    with torch.autocast('cpu',torch.bfloat16):return torch.cat([LI(y[i:i+1],torch.full((1,),float(t))).float().clamp(-1,1) for i in range(len(y))])
u8=lambda y:((y+1)*127.5).round().byte().permute(0,2,3,1).numpy()
def evara(imgs):y=licht(Tn(np.stack(imgs)),0);return u8(fest(y))
UQ=torch.load('urteil.pt',weights_only=False);NF=I['fuchszahl']
def diffusion(W,fu,N=6):
    n=len(W);PW=[pad(w) for w in W];leer=[NF] if fu else [];U=[pad(leer)]*n;net=netz4('gpu/stand/fuchs.pt' if fu else 'gpu/stand/haupt.pt');Z=[male(net,PW,U,SEED*7+k,g=4. if fu else 6.5,gw=.8,n=22,aus=4 if fu else 3) for k in range(N)];h=UQ['f' if fu else 'h'];P=np.stack([punkte(h,mk(net,z.numpy(),leer),W,h['echt'],h.get('max',1.5)) for z in Z]);j=P.argmax(0);x=Tn(dec(torch.stack([Z[j[i]][i] for i in range(n)])));return u8(fest(licht(hoch2(r0,x),1)))
