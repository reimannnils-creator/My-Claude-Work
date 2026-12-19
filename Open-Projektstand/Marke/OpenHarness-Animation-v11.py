import numpy as np
from PIL import Image,ImageDraw
import subprocess as sp
S=2
N=1080*S
rng=np.random.default_rng(815)
def spray(w,h,s):
 Y,X=np.mgrid[:h,:w]
 x=X/w;y=Y/h
 base=6+8*np.exp(-4*(x*x+y*y))+rng.random(x.shape)*4
 im=Image.fromarray(np.repeat(base.astype('uint8')[:,:,None],3,2))
 d=ImageDraw.Draw(im)
 for lime,count in [(0,int(w*h*.032)),(1,int(w*h*.015))]:
  xx,yy=rng.normal(size=(2,count))
  for a,b,v,r in zip(xx,yy,rng.uniform(.25,1,count),rng.uniform(.43,1.42,count)*s):
   x=abs(a)*(.23 if lime else .235);y=abs(b)*.30
   if x>1 or y>1:continue
   if lime:x,y=1-x,1-y
   x*=w;y*=h
   c=(198,255,42) if lime else (245,247,255)
   d.ellipse((x-r,y-r,x+r,y+r),fill=tuple(int(i*v) for i in c))
 return im
tex=spray(1480,1460,1.16)
# Separate rigid layers ending in solid black.
solid=(5,5,5)
a=np.asarray(tex).astype(float)
Y=np.arange(1460)[:,None]
X=np.arange(1480)[None,:]
edge=696-.25*(X-740)
def layer(weight):
 u=np.clip(weight,0,1)
 return Image.fromarray((5+(a-5)*(u*u*(3-2*u))[:,:,None]).astype("uint8"))
upper=layer((a[:,:,1]-a[:,:,2]<8)*(np.clip((1400-Y)/440,0,1)))
lower=layer((a[:,:,1]-a[:,:,2]>=8)*np.clip((Y-500)/380,0,1))
from PIL import ImageChops
tri=spray(500,290,1)
def ease(t,a,b):
 x=min(1,max(0,(t-a)/(b-a)))
 # Exponential ease-in-out: accelerates through the middle, then decelerates.
 if x==0 or x==1:return x
 if x<.5:return .5*(2**(20*x-10))
 return 1-.5*(2**(-20*x+10))
def frame(t):
 ear=ease(t,.47,1.28)
 grow=ease(t,1.05,2.0)*639
 top=275-grow
 im=Image.new('RGB',(N,3200),'white')
 mask=Image.new('L',im.size)
 d=ImageDraw.Draw(mask)
 def poly(ps):
  p=np.array(ps,float);p[:,1]+=600;q=[]
  for j,(x,y,r) in enumerate(p):
   c=p[j,:2]
   u,v=p[j-1,:2]-c,p[(j+1)%len(p),:2]-c
   for a in np.linspace(0,1,16):
    q.append(tuple(np.rint(S*(c+r*((1-a)**2*u/np.linalg.norm(u)+a*a*v/np.linalg.norm(v)))).astype(int)))
  d.polygon(q,255)
 poly([(170,top-45*ear,22),(255,top,9),(825,top,9),(910,top-45*ear,22),(910,839,27),(540,583,2),(170,839,27)])
 shift=round(grow*2)
 band=Image.new("RGB",(1480,1460+shift),solid)
 band.paste(upper,(0,0))
 bottom=Image.new("RGB",band.size,solid)
 bottom.paste(lower,(0,shift))
 band=ImageChops.lighter(band,bottom)
 y0=1642-shift
 im.paste(band,(340,y0),mask.crop((340,y0,1820,y0+band.height)))
 poly([(415,831,25),(540,679,20),(665,831,25)])
 tri_scale=1-ease(t,.25,1.15)
 if tri_scale>0.006:
  tw=max(2,round(500*tri_scale));th=max(2,round(290*tri_scale))
  small=tri.resize((tw,th),Image.Resampling.LANCZOS)
  tm=Image.new('L',(tw,th),0)
  ImageDraw.Draw(tm).polygon([(0,th-1),(tw//2,0),(tw-1,th-1)],fill=255)
  cx,cy=1080,2719
  im.paste(small,(cx-tw//2,cy-th//2),tm)
 for j in [-1,1]:
  k=ease(t,.78+.022*j,1.43+.022*j)
  if k<.001:continue
  blink=0
  x=540+j*152;y=1089-grow+12*(1-k)
  w=66*min(1,k*2.7);h=66*k*(1-.955*blink)
  m=Image.new('L',(300,300))
  ImageDraw.Draw(m).rounded_rectangle((150-w*2,150-h*2,150+w*2,150+h*2),radius=min(59,h*2),fill=255)
  eye=Image.new('RGB',m.size,'white')
  ed=ImageDraw.Draw(eye)
  ed.rounded_rectangle((101,101,199,199),radius=23,fill='#050505')
  pupil=Image.new('L',m.size,0)
  ImageDraw.Draw(pupil).rounded_rectangle((118,118,182,182),radius=17,fill=255)
  eye.paste((5,5,5),(0,0,300,300),pupil)
  pd=ImageDraw.Draw(eye)
  prng=np.random.default_rng(815+j+int(t*60))
  for px,py,bright in zip(prng.integers(122,179,46),prng.integers(122,179,46),prng.integers(110,235,46)):
   if pupil.getpixel((int(px),int(py)))>0:
    pd.point((int(px),int(py)),fill=(int(bright),int(bright),int(bright)))
  im.paste(eye,(int(x*2-150),round(y*2-150)),m)
 if t in (1.45,3.0):
  im.save(f"work/test{t}.png")
 return im.resize((1080,1600),Image.Resampling.LANCZOS)
p=sp.Popen('ffmpeg -loglevel error -y -f rawvideo -pix_fmt rgb24 -s 1080x1600 -r 60 -i - -c:v libx264 -threads 5 -preset veryfast -crf 13 -pix_fmt yuv420p -movflags +faststart output/OpenHarness-v11.mp4'.split(),stdin=sp.PIPE)
for i in range(234):
 im=frame(i/60)
 p.stdin.write(im.tobytes())
p.stdin.close();assert p.wait()==0
