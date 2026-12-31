import sys;from sample import *
@torch.no_grad()
def run(m,L,U,n=30,g=3.,seed=0,sh=1.4):
    W=torch.tensor(L);U=torch.tensor(U);x=torch.randn(len(L),8,16,16,generator=torch.Generator().manual_seed(seed));T=torch.linspace(1,0,n+1);T=sh*T/(1+(sh-1)*T)
    for i in range(n):
        t=torch.full((2*len(L),),T[i])
        with torch.autocast('cpu',torch.bfloat16):v=m(torch.cat([x,x]),t,torch.cat([W,U])).float()
        a,u=v.chunk(2);gg=g if .05<T[i]<.985 else 1.;x=x+(T[i+1]-T[i])*(u+gg*(a-u))
    return dec(x)
pad=lambda t:(t+[0]*16)[:16]
def blatt(a,p,k=10):
    F=np.vstack([np.hstack(list(a[i:i+k])) for i in range(0,len(a),k)]);cv2.imwrite(p,F[...,::-1])
f,_=load('/tmp/fox.pt');Z=[('portrait fuchszwei',''),('portrait fuchszwei','green grass'),('portrait fuchsdrei','green grass'),('portrait fuchsdrei',''),('portrait fuchszwei','snow white'),('portrait fuchszwei','autumn brown'),('standing fuchsdrei','green grass'),('standing fuchsdrei','snow white'),('standing fuchszwei','green grass'),('portrait fuchsdrei','autumn brown')]
L=[pad([I['fuchszahl']]+[I[w] for w in (z+' '+p).split()]) for z,p in Z]*7;a=run(f,L,[pad([I['fuchszahl']])]*70,g=2.6,seed=21);np.save('/tmp/kf.npy',a);blatt(a,'/tmp/kf.png')
m,_=load('/tmp/diff.pt');P=['mountain lake snow reflection blue sky','sunset ocean orange cloud','desert dune sand sky','waterfall rock moss green forest','tropical beach palm turquoise water','mountain snow peak cloud','forest fog tree','horse green field','sunset beach reflection','lake mountain autumn tree']
b=run(m,[enc(p) for p in P]*7,[enc('')]*70,g=3.5,seed=22);np.save('/tmp/kl.npy',b);blatt(b,'/tmp/kl.png')
