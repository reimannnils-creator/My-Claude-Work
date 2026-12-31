import cv2,numpy as np
from voc import *
def tk(a):
    H=cv2.cvtColor(np.ascontiguousarray(a),cv2.COLOR_RGB2HSV);t=[];g=((H[...,0]>32)&(H[...,0]<85)&(H[...,1]>45)).mean();w=((H[...,1]<45)&(H[...,2]>165)).mean();d=(H[...,2]<70).mean();b=((H[...,0]>7)&(H[...,0]<=30)&(H[...,1]>50)).mean()
    if g>.4:t+=[I['green'],I['grass']]
    if w>.35:t+=[I['snow'],I['white']]
    if d>.5:t+=[I['dark'],I['night']]
    if b>.55 and w<.2:t+=[I['autumn'],I['brown']]
    return t
