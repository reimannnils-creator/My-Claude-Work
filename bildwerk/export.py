import torch,json,struct,numpy as np
def build(mods,cfg,path):
    # mods: {prefix: state_dict}
    T={};B=[];off=0
    for p,sd in mods.items():
        for k,v in sd.items():
            a=v.float().numpy();q=a.ndim in(2,4) and a.size>4096 and not k.endswith('.ad')
            if q:
                r=a.reshape(a.shape[0],-1);sc=np.abs(r).max(1)/127+1e-12;b=sc.astype('<f4').tobytes()+np.round(r/sc[:,None]).clip(-127,127).astype(np.int8).tobytes()
            else: b=a.astype('<f4').tobytes()
            T[p+k]=dict(s=list(a.shape),o=off,d='q' if q else 'f');b+=b'\0'*(-len(b)%4);B.append(b);off+=len(b)
    h=json.dumps(dict(cfg=cfg,t=T)).encode();h+=b' '*(-len(h)%4)
    open(path,'wb').write(struct.pack('<I',len(h))+h+b''.join(B));return off
