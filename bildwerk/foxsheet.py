import sys;from sample import *;from PIL import Image,ImageDraw,ImageFont
m,c=load('fox.pt');K=['fuchszahl','fuchszwei','fuchsdrei'];S=230;out=[]
def ids(z,p): t=[I['fuchszahl']]+[I[w] for w in z.split()]+[I[w] for w in p.split()];return (t+[0]*16)[:16]
@torch.no_grad()
def run(L,n=24,g=2.5,seed=0):
    W=torch.tensor([ids(*l) for l in L]);U=torch.tensor([ids('','') for l in L]);x=torch.randn(len(L),8,16,16,generator=torch.Generator().manual_seed(seed));T=torch.linspace(1,0,n+1);T=1.4*T/(1+.4*T)
    for i in range(n):
        t=torch.full((2*len(L),),T[i])
        with torch.autocast('cpu',torch.bfloat16):v=m(torch.cat([x,x]),t,torch.cat([W,U])).float()
        a,u=v.chunk(2);gg=g if .05<T[i]<.985 else 1.;x=x+(T[i+1]-T[i])*(u+gg*(a-u))
    return dec(x)
P=['','green grass','snow white','autumn brown','dark night','']
R=[(z,p) for z in('portrait fuchszwei','portrait fuchsdrei','standing fuchsdrei','standing fuchszwei') for p in P];a=run(R,seed=int(sys.argv[2]))
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',18);im=Image.new('RGB',(6*(S+6)+6,4*(S+6)+44),(230,235,229));ImageDraw.Draw(im).text((8,12),f"Fuchs-Modell nach {round(c['el'])} Min. · Reihen: Gesicht vorn, Gesicht Seite, ganz Seite, ganz vorn",font=F,fill=(29,43,39))
for i in range(24): im.paste(Image.fromarray(a[i]).resize((S,S),Image.LANCZOS),(6+(i%6)*(S+6),42+(i//6)*(S+6)))
im.save(sys.argv[1])
