import torch;from nets import *;from foxmerk import *
torch.set_num_threads(2);cv2.setNumThreads(1);R=np.random.default_rng(21);X=np.load('data/x160.npy',mmap_mode='r');T,O,G=gruende();m=AE();m.load_state_dict(torch.load('ae.pt')['m']);m.eval().to(memory_format=torch.channels_last)
UP=pickle.load(open('data/foxup.pkl','rb'));NK=int(sys.argv[1]) if len(sys.argv)>1 else 40000;zb={}
def jit(a):
    if R.random()<.45:a=np.clip(a.astype(np.float32)*R.uniform(.9,1.1)*R.uniform(.97,1.03,3)+R.uniform(-6,6),0,255).astype(np.uint8)
    return a
def echt(i):
    a,p,v,_=E[i];a=cv2.resize(np.ascontiguousarray(a),(160,160),interpolation=cv2.INTER_AREA);t=[I['fuchszahl'],I['portrait' if p==1 else 'standing']];bl=BL.get(i);fl=R.random()<.5
    if bl:v=1 if bl=='f' else 2
    if v:t.append(I[['','fuchszwei','fuchsdrei'][v]])
    if bl in('l','r'):t.append(LINKS if (bl=='l')!=fl else RECHTS)
    s=tk(a)
    if MK[i]:
        k=MK[i][0];ist=art(a,k);z=ist
        if bl:z=fellwahl(ist,R) if R.random()<.7 else ist
        if z!=ist:a=faerben(a,k,z,R)
        if bl or .12<MK[i][1]['area']<.75:t.append(I[FELL[z]])
    S=int(160*R.uniform(.85,1));y,x=R.integers(0,161-S,2);a=a[y:y+S,x:x+S]
    return jit(a[:,::-1] if fl else a),t+s
def komp():
    K=list(GR);k=K[R.choice(len(K))];b=G[k][R.integers(len(G[k]))];bt=[x for x in T[b] if x in O]
    if len(bt)>7:bt=[bt[q] for q in sorted(R.choice(len(bt),7,replace=False))]
    bg=X[b];bg=bg[:,::-1] if R.random()<.5 else bg;a,t=einsetzen(J[R.integers(len(J))],bg,bt,R);S=int(160*R.uniform(.93,1));y=160-S;x=R.integers(0,161-S);return jit(a[y:y+S,x:x+S]),t
J=list(BL);A_=[(1,i) for i in range(len(E)) for _ in range(12 if i in BL else 7)];nE=len(A_);A_+=[(0,0)]*NK;Z=np.empty((len(A_),8,16,16),np.float16);TT=[];buf=[]
for n,(e,i) in enumerate(A_):
    a,t=echt(i) if e else komp();TT.append(t[:16]);buf.append(cv2.resize(np.ascontiguousarray(a),(128,128),interpolation=cv2.INTER_AREA))
    if len(buf)==64 or n==len(A_)-1:
        x=torch.from_numpy(np.stack(buf)).permute(0,3,1,2).float()/127.5-1
        with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):Z[n+1-len(buf):n+1]=m.enc(x.to(memory_format=torch.channels_last)).float().numpy()
        buf=[]
    if n%10000==0:print(n,len(A_),flush=True)
np.save('data/foxlat4.npy',Z);pickle.dump((TT,nE),open('data/foxtok4.pkl','wb'));print('fertig',nE,len(A_))
