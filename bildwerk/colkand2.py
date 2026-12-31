from colpy import *
m,_=load('/tmp/diff.pt');P=['mountain lake reflection blue sky','sunset ocean orange cloud','waterfall rock moss green forest','tropical beach palm turquoise water','sunset beach reflection','lake mountain autumn tree','desert dune sand sky','mountain valley green cloud']
fl=run(m,[enc(p,1) for p in P]*4,[enc('',1)]*32,n=24,g=3.5,seed=77);O=[]
def nur(flat,tok,seed):
    l,t=wahl(flat,tok,None);L=smoothlab(l,512);big=up(flat,512).astype(np.float32);c1=np.clip(big+(hint(L,t,0,0,seed%997)*((big.mean(2)+40)/165)*.8)[...,None],0,255);x0=torch.from_numpy(cv2.resize(c1,(128,128),interpolation=cv2.INTER_AREA)/127.5-1).permute(2,0,1)[None].float()
    with torch.no_grad():z=(A.enc(x0)-MU)/SD
    return z,c1
Z=[nur(fl[i],[x for x in enc(P[i%8]) if x],i) for i in range(32)]
d=run(m,[enc(p) for p in P]*4,[enc('')]*32,n=30,g=3.5,seed=78,start=.62,z0=torch.cat([z for z,_ in Z]));np.save('/tmp/cd.npy',d);np.save('/tmp/cfl.npy',fl);np.save('/tmp/cc.npy',np.stack([c.astype(np.uint8) for _,c in Z]))
cv2.imwrite('/tmp/cd.png',np.vstack([np.hstack(list(d[i:i+8])) for i in range(0,32,8)])[...,::-1])
