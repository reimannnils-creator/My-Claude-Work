"""Datenpaket fuer tpu/haupt.py: python3 paket.py -> tpu/daten/haupt16_{z,t,w,me,mi}.npy"""
import sys;sys.path.insert(0,'/home/claude/own/gpu');import numpy as np,pickle,os;from voc import V,I,ANI,OBJ,GR,NEU0
G='/home/claude/own/gpu/daten/';Z='/home/claude/own/tpu/daten/';os.makedirs(Z,exist_ok=True);dev='cpu';src=open('/home/claude/own/gpu/diff_gpu.py').read();import torch
def pad(T):
    a=np.zeros((len(T),16),np.int64)
    for i,q in enumerate(T):q=q[:16];a[i,:len(q)]=q
    return a
T_,QL=pickle.load(open(G+'alle.pkl','rb'));T_=pickle.load(open(G+'worte.pkl','rb'));QL=np.asarray(QL);N=len(T_);a=src.index('def gewichte():');b=src.index('tier=torch.zeros',a);exec(src[a:b]);gewichte()
np.save(Z+'haupt16_t.npy',T.astype(np.int16));np.save(Z+'haupt16_w.npy',w_.astype(np.float32));np.save(Z+'haupt16_mi.npy',np.ones(N,bool));z=np.load(G+'z.npy',mmap_mode='r');o=np.lib.format.open_memmap(Z+'haupt16_z.npy','w+',np.int8,(1,N,16,16,8))
for i in range(0,N,20000):o[0,i:i+20000]=z[0,i:i+20000].transpose(0,2,3,1)
o.flush();os.path.exists(Z+'haupt16_me.npy') or os.symlink(G+'me.npy',Z+'haupt16_me.npy');print(N,'fertig')
