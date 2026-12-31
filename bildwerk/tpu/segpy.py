import ctypes,numpy as np,os
H=os.path.dirname(os.path.abspath(__file__))
if not os.path.exists(H+'/seg.so'):os.system(f'gcc -O3 -march=native -shared -fPIC -o {H}/seg.so {H}/seg.c -lm')
_l=ctypes.CDLL(H+'/seg.so')
def seg(im,k=220.,mn=20):
    im=np.ascontiguousarray(im);h,w=im.shape[:2];lab=np.empty((h,w),np.int32);fl=np.empty_like(im)
    n=_l.seg(im.ctypes.data_as(ctypes.c_void_p),w,h,ctypes.c_float(k),mn,lab.ctypes.data_as(ctypes.c_void_p),fl.ctypes.data_as(ctypes.c_void_p));return n,lab,fl
