import requests,base64,json,sys
for i,(m,p) in enumerate([('evara','Rotes Auto auf einer Straße'),('evara','Burg, blauer Himmel'),('evara-fuchs','Fuchs auf der Wiese, schaut nach links'),('diffusion','Bergsee im Winter, rosa Himmel'),('diffusion-fuchs','Weißer Fuchs im Schnee, Gesicht'),('evara','Hund auf der Wiese')]):
    r=requests.post('http://127.0.0.1:8815/generate',json=dict(prompt=p,modell=m,seed=7),proxies={'http':None},timeout=600).json()
    if 'bild' not in r:print(m,p,r);continue
    open(f't{i}.png','wb').write(base64.b64decode(r.pop('bild')));print(m,p,r,flush=True)
r=requests.post('http://127.0.0.1:8815/freistellen',json=dict(bild=base64.b64encode(open('t2.png','rb').read()).decode()),timeout=600).json();open('tf.png','wb').write(base64.b64decode(r.pop('bild')));print(r)
from PIL import Image
c=Image.new('RGB',(1536,768),'white')
for i in range(6):
    try:c.paste(Image.open(f't{i}.png').resize((512,384*0+512)).resize((512,384)),((i%3)*512,(i//3)*384))
    except Exception as e:print(e)
c=Image.new('RGB',(1536,1024),'white')
for i in range(6):c.paste(Image.open(f't{i}.png').convert('RGB'),((i%3)*512,(i//3)*512))
c.resize((1152,768)).save('bogen.jpg',quality=90)
