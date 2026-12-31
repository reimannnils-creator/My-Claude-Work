"""Probenblatt fuer alle vier Modelle, gleiche Netze und gleiche Regeln wie in der App (Evara: 3 Versuche, Diffusion: 6, der Pruefer waehlt). python3 blatt6.py SAAT"""
from proben6 import *;import cv2
P=[q for q in open('/tmp/pe.txt').read().split('\n') if q]
TE=['car red street','dog grass','castle blue sky','autumn forest path','cup coffee','lion','parrot','city night']
FA=[('s','l','orange','meadow'),('p','f','weiss','snow'),('s','f','schwarz','forest'),('s','l','orange','sunset'),('p','f','rot',''),('s','f','orange','autumn forest'),('s','r','orange','snow'),('s','l','braun','rock')]
WF=[[NF,I['portrait' if z=='p' else 'standing'],I['fuchszwei' if v=='f' else 'fuchsdrei']]+([X_.LINKS] if v=='l' else [X_.RECHTS] if v=='r' else [])+[I[X_.FELL[c]]]+[I[w] for w in o.split()] for z,v,c,o in FA];WE=[[I[w] for w in t.split()] for t in TE]
def waehle(net,W,leer,h,off):
    X=np.stack([[cv2.imread(f'/tmp/sz_{off+i}_{s}.png')[...,::-1] for s in range(3)] for i in range(8)]);Y=licht(Tn(X.reshape(24,256,256,3)),0);x=F.avg_pool2d(Y,2);z=enc(x).view(8,3,8,16,16) if enc(x[:1]).ndim==4 else None;Pk=np.stack([punkte(h,mk(net,z[:,s].numpy(),leer),W,h['echt']) for s in range(3)]);j=Pk.argmax(0);print(j);return u8(hoch2(r1,Y.view(8,3,3,256,256)[range(8),j]))
hn,fn=netz4('gpu/stand/haupt.pt'),netz4('gpu/stand/fuchs.pt');A=waehle(hn,WE,[],UQ['h'],0);B=waehle(fn,WF,[NF],UQ['f'],8);np.savez('/tmp/b6a.npz',a=A,b=B);print('Evara fertig',flush=True);del hn,fn
C=diffusion(WE,0,6);print('Diffusion fertig',flush=True);D=diffusion(WF,1,6);np.savez('/tmp/b6.npz',a=A,b=B,c=C,d=D)
def blatt(T,n):
    S=512;fo=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',34);kf=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',22);H=2*(S+40)+56;im=Image.new('RGB',(4*(S+8)+8,len(T)*H+8),(244,247,243));dr=ImageDraw.Draw(im)
    for r,(nm,bl,la) in enumerate(T):
        y=8+r*H;dr.text((10,y),nm,(29,43,39),font=fo)
        for c in range(8):x=8+c%4*(S+8);yy=y+48+c//4*(S+40);im.paste(Image.fromarray(bl[c]),(x,yy));dr.text((x+2,yy+S+5),la[c].replace('F:',''),(83,102,93),font=kf)
    im.save(n,quality=91)
blatt([('Evara',A,P[:8]),('Evara Fuchs',B,P[8:])],'out/Ergebnisse Vorschau 5 Teil 1.jpg');blatt([('Diffusion',C,P[:8]),('Diffusion Fuchs',D,P[8:])],'out/Ergebnisse Vorschau 5 Teil 2.jpg')
