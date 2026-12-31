from sample import *;from PIL import Image,ImageDraw,ImageFont
m,c=load();P=['red fox','fox snow winter','fox green grass','fox portrait close','fox autumn leaf forest','fox night dark']*2
a=dec(gen(m,P,n=24,g=3.5,seed=21));F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',18);S=230;im=Image.new('RGB',(6*(S+6)+6,2*(S+6)+44),(230,235,229));ImageDraw.Draw(im).text((8,12),f"Fuchs-Prompts mit dem Hauptmodell nach {round(c['el'])} Min. (Fuchs-Modell noch nicht trainiert)",font=F,fill=(29,43,39))
for i in range(12): im.paste(Image.fromarray(a[i]).resize((S,S),Image.LANCZOS),(6+(i%6)*(S+6),42+(i//6)*(S+6)))
im.save('out/Test Fuchs vorher.png')
