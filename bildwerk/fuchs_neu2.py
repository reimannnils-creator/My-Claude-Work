"""Diffusion Fuchs neu, Schritt 2: beschriften (brauchbar, Blick, Fell, Ort) mit linearen Pruefern auf von Hand beschrifteten Bildern -> gpu/daten/fn.pkl [(JPEG, Maske, Woerter-Rohdaten)]"""
import sys;sys.path[:0]=['gpu','/home/claude/dino'];import pickle,re,cv2,numpy as np,torch,torch.nn.functional as Fn,io,requests;from concurrent.futures import ThreadPoolExecutor as TP
S1='18 51 105 132 162 189 213 222 243 252 285 294 318 339 342 396 411 429 441 447 453 468 474 498 171 1026 1029 1047 1053 1059 1065 1068 1086 1092 1104 1107 1110 1119 1143 1155 1167 1179 1182 1209 1212 1221 1230 1242 1248 1254 1260 1302 1338 1353 1365 1374 1383 1389 1440 1461 1467 1479 1482 1494 1577 1677 572 748 1027 1665 2567 1736 1778 1657 1621'
S2='''0f 3f 6r 9r 12r 15r 21f 24f 27l 30f 33r 36r 39f 42r 45r 48r 54l 57r 60r 63r 66f 69f 72f 75l 78f 81l 84f 87f 90l 93l 96l 99l 102f 111f 114r 117r 120r 123f 126f 129r 135r 138r 141r 144r 147l 150l 153f 156f 159l 165l 168l 174l 177l 183r 186f 195l 198f 201l 204f 207f 210r 216f 219l 225r 228r 231r 234r 237r 240r 246l 249r 255r 258r 261l 264r 267l 270r 273l 276f 279r 282l 288l 291l 297f 300r 306r 309f 312l 321f 324r 327l 330l 333f 336f 345l 348l 351f 354r 357f 360l 363r 366r 369r 372f 375f 378l 384l 387f 390l 393f 399r 402l 405l 408f 414f 417f 420r 423r 426l 432l 435r 438f 444l 450r 456l 462r 465f 471l 477f 480r 483l 486f 492l 495r 501r
1008f 1011f 1014l 1017l 1020f 1023l 1032f 1035r 1038f 1041l 1044l 1050l 1056r 1062l 1071f 1074r 1077f 1080r 1083r 1089r 1095r 1098f 1113l 1116r 1122l 1125l 1128f 1131l 1134r 1137f 1140r 1146l 1149f 1152l 1158l 1161l 1164l 1170r 1173r 1176l 1185r 1188r 1194l 1197l 1200l 1203r 1206r 1215l 1218r 1224f 1227r 1233f 1236f 1239f 1245l 1251l 1257r 1263l 1266f 1269r 1272l 1275r 1278r 1281r 1287l 1290f 1293l 1296f 1299r 1305f 1308f 1311f 1314l 1317l 1320f 1323l 1326r 1329l 1332l 1335l 1341l 1344r 1347r 1350r 1356l 1359f 1362f 1371r 1377l 1380r 1386f 1392f 1395f 1398r 1401f 1404f 1407l 1410f 1413f 1416f 1419f 1422l 1425f 1428l 1431r 1434r 1437r 1443l 1446f 1449l 1452l 1455f 1458l 1464f 1470r 1473l 1476l 1485f 1488r 1491r 1497r 1500r 1503l 1506f 1509f'''
A=pickle.load(open('oi/fn_roh.pkl','rb'));Fe=np.load('oi/fn_f.npy').astype(np.float32);n=len(A);bad={int(k) for k in S1.split()};B={int(k[:-1]):k[-1] for k in S2.split()};H={i:a[3] for i,a in enumerate(A) if a[3]};H.update(B)
c=Fe[:,:384];g=Fe[:,384:];X=np.concatenate([c/np.linalg.norm(c,axis=1,keepdims=True)*2,g/np.linalg.norm(g,axis=1,keepdims=True)*2],1);X=torch.from_numpy(X)
def lern(ix,Y,K,wd=2e-3,it=400):
    W=torch.zeros(X.shape[1]+1,K,requires_grad=True);x=torch.cat([X[ix],torch.ones(len(ix),1)],1);o=torch.optim.LBFGS([W],max_iter=it,line_search_fn='strong_wolfe')
    def f():o.zero_grad();l=(Fn.cross_entropy(x@W,Y) if Y.ndim==1 else Fn.binary_cross_entropy_with_logits(x@W,Y))+wd*(W[:-1]**2).sum();l.backward();return l
    o.step(f);return lambda j:(torch.cat([X[j],torch.ones(len(j),1)],1)@W).detach()
# Blick: gespiegelte Bilder zaehlen mit vertauschter Richtung mit
ix=sorted(H);sp=dict(l='r',r='l',f='f');I2=ix+[i+n for i in ix];Y=torch.tensor(['lfr'.index(H[i]) for i in ix]+['lfr'.index(sp[H[i]]) for i in ix]);R=np.random.default_rng(0);fo=R.integers(0,5,len(ix));tr=0
for k in range(5):
    m=np.r_[fo!=k,fo!=k];h=lern(np.array(I2)[m],Y[torch.from_numpy(m)],3);tr+=(h(np.array(I2)[~m]).argmax(1)==Y[torch.from_numpy(~m)]).sum().item()
print('Blick Treffer',tr/len(I2));h=lern(np.array(I2),Y,3);p=h(np.arange(n)).softmax(1);q=h(np.arange(n,2*n)).softmax(1).flip(1);P=((p+q)/2).numpy()
ge=[i for i in B if i not in bad]+list(H);ge=sorted(set(ge)-bad);J=sorted(bad)+ge;Yb=torch.tensor([[1.]]*len(bad)+[[0.]]*len(ge));fo=R.integers(0,5,len(J));sc=np.zeros(len(J))
for k in range(5):
    m=fo!=k;hb=lern(np.r_[np.array(J)[m],np.array(J)[m]+n],torch.cat([Yb[torch.from_numpy(m)]]*2),1,5e-4);sc[~m]=hb(np.array(J)[~m])[:,0].numpy()
yb=Yb[:,0].numpy()
for t in(-3,-2.5,-2,-1.5,-1):print('Schwelle',t,'erkannt',round(((sc>t)&(yb>0)).sum()/yb.sum(),2),'falsch',round(((sc>t)&(yb<1)).sum()/(yb<1).sum(),3))
hb=lern(np.r_[J,np.array(J)+n],torch.cat([Yb,Yb]),1,5e-4);sb=((hb(np.arange(n))+hb(np.arange(n,2*n)))/2)[:,0].numpy();np.savez('oi/fn_urteil.npz',blick=P,schlecht=sb);print('verworfen',{t:int((sb>t).sum()) for t in(-3,-2.5,-2,-1.5,-1)})
Z=[]
for i in np.random.default_rng(4).permutation(n)[:196]:
    a=cv2.resize(np.ascontiguousarray(A[i][0][...,::-1]),(136,136),interpolation=cv2.INTER_AREA);w='x' if sb[i]>-2 else '';cv2.rectangle(a,(0,0),(46,11),(0,0,160) if w else (0,0,0),-1);cv2.putText(a,f'{"lfr"[P[i].argmax()]}{P[i].max():.1f} {sb[i]:.0f}',(1,9),0,.33,(0,255,255),1);Z.append(a)
cv2.imwrite('/tmp/v.jpg',np.vstack([np.hstack(Z[j:j+14]) for j in range(0,196,14)]),[1,85])
