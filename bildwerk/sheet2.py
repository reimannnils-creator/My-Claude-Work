import sys,cv2,numpy as np
from sample import *
from PIL import Image,ImageDraw,ImageFont
m,c=load();L=[('Orange Wüste, blauer Himmel','desert sand orange blue sky clear'),('Meer, Sonnenuntergang','ocean sunset orange cloud wave'),('Bergsee im Winter','mountain lake snow reflection'),('Grüner Wald im Nebel','green forest mist tree'),('Wiese, blauer Himmel, Wolken','green field blue sky white cloud'),('Berge bei Nacht','night star mountain dark'),('Vogel am Himmel','bird flight blue sky'),('Pferd auf Wiese','brown horse green grass field')]
P=[b for a,b in L];A=dec(gen(m,P,n=24,seed=11));B=dec(gen(m,P,n=24,seed=12));F=dec(gen(m,P,n=24,seed=13,flat=True))
S=250;W=4*S+50;H=2*(2*S+0)//1
im=Image.new('RGB',(4*(S+10)+10,2*(3*S+20+44)+70),(230,235,229));d=ImageDraw.Draw(im);f=lambda z:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',z)
d.text((12,14),f"Rohe Proben nach {round(c['el'])} von 235 Min. Training (ohne Schärfung)",font=f(22),fill=(29,43,39))
for i,(t,_) in enumerate(L):
    x=10+(i%4)*(S+10);y=56+(i//4)*(3*S+20+44);d.text((x,y),t,font=f(14),fill=(29,43,39))
    for k,q in enumerate((A,B,F)): im.paste(Image.fromarray(q[i]).resize((S,S),Image.LANCZOS),(x,y+24+k*(S+5)))
im.save('/home/claude/own/out/Proben 2.png');print(im.size,c['it'])
