import numpy as np,sys;from PIL import Image,ImageDraw,ImageFont
d=np.load('/tmp/fd.npy');F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',13);S=236
N=['orange, vorn, Wiese','rot, links, Wald','gold, rechts, Berge','weiß, vorn, Schnee','schwarz, vorn, Nacht','grau, links, Meer','orange, rechts, Abendlicht','braun, vorn, Regen','ganz, orange, Wiese','ganz, rot, links, Schnee','ganz, gold, rechts, Wüste','ganz, weiß, Schneefall','ganz, schwarz, Nebel','ganz, grau, Felsen','ganz, orange, See am Abend','ganz, braun, Herbstwald']
im=Image.new('RGB',(8*S+8,4*(S+18)+40),(230,235,229));D=ImageDraw.Draw(im);D.text((8,10),sys.argv[1],font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',18),fill=(29,43,39))
for i in range(32):
    x,y=8+i%8*S,38+i//8*(S+18);im.paste(Image.fromarray(d[i]).resize((S-6,S-6),Image.LANCZOS),(x,y));D.text((x,y+S-4),N[i%16],font=F,fill=(29,43,39))
im.save(sys.argv[2])
