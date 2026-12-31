import numpy as np,cv2,glob,pickle
BAD=set(map(int,'''4 5 16 27 39 43 45 47 49 50 83 103 107 109 128 131 137 141 150 151 153 160 164 167 170 180 182 184 185 188 192 194 195 196 197 221 223 230 244 245 252 260 265 273 275 285 287 288 289 291 318 326 328 329
337 338 351 352 353 367 368 369 377 378 380 394 395 403 413 416 422 425 426 432 433 436 442 443 445 446 460 461 465 466 486 505 506 507 514 515 518 520 531 532 534 548 549 552 556 567 578 583 584 586 593 594 612 617 618 619 623 647 653 659 663 664 665
673 674 675 680 685 692 698 700 701 703 704 711 712 714 715 716 720 723 732 733 734 736 742 746 753 754 757 779 787 788 789 793 794 795 801 802 803 812 813 815 816 817 823 829 863 864 865 866 874 887 889 898 901 904 914 928 929 930 931 932 933 934 944 952 953 961 985 987 997 998
1019 1020 1026 1029 1047 1052 1054 1056 1068 1075 1094 1095 1114 1122 1131 1132 1134 1147 1169 1191 1194 1250 1282 1330 1344 1354 1359 1361 1373 1381 1382 1399 1403 1407 1409 1412 1431'''.split()))|(set(range(1443,1591))-{1453,1491,1492,1493,1494,1508})
F=np.load('data/foxneu.npy');g=[]
for i in range(len(F)):
    if i in BAD: continue
    a=cv2.resize(F[i],(128,128),interpolation=3);v=cv2.Laplacian(cv2.cvtColor(a,7),cv2.CV_32F).var()
    if v>150: g.append(i)
F=F[g]
# fast gleiche Serienbilder ausduennen
s=np.stack([cv2.resize(a,(12,12),interpolation=3).astype(np.float32).ravel() for a in F]);keep=[]
for i in range(len(F)):
    if all(np.abs(s[i]-s[j]).mean()>7 for j in keep[-12:]): keep.append(i)
F=F[keep]
U=[]
for f in sorted(glob.glob('/home/claude/upload_fuchs/*')):
    im=cv2.imread(f)[...,::-1];h,w=im.shape[:2];m=min(h,w)
    U.append((im,h,w,m))
pickle.dump([u[0] for u in U],open('data/foxup.pkl','wb'));np.save('data/foxnah.npy',F);print('nahe Bilder',len(F),'eigene',len(U))
W,H=30,20;G=np.zeros((H*52,W*52,3),np.uint8)
for q,i in enumerate(np.random.default_rng(0).permutation(len(F))[:W*H]):
    y,x=divmod(q,W);G[y*52:y*52+51,x*52:x*52+51]=cv2.resize(F[i],(51,51),interpolation=3)[...,::-1]
cv2.imwrite('/tmp/fo.png',G)
