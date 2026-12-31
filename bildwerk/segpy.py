import ctypes,numpy as np
_l=ctypes.CDLL('/home/claude/own/seg.so')
def seg(im,k=220.,mn=24):
    im=np.ascontiguousarray(im);H,W=im.shape[:2];lab=np.empty((H,W),np.int32);fl=np.empty_like(im)
    n=_l.seg(im.ctypes.data_as(ctypes.c_void_p),W,H,ctypes.c_float(k),mn,lab.ctypes.data_as(ctypes.c_void_p),fl.ctypes.data_as(ctypes.c_void_p));return n,lab,fl
