import numpy as np
from PIL import Image, ImageFilter, ImageEnhance
import os
OUT='/tmp/claude-0/s/638982585425/scratchpad/assets'
SRC='/tmp/claude-0/-home-user-belief-clip/23158e98-b24b-58fe-a22a-3eda26c7c6ec/images'
W,H=2688,1512
rng=np.random.default_rng(11)

def cover(im,w,h,anchor=0.5):
    sw,sh=im.size; s=max(w/sw,h/sh)
    nw,nh=int(round(sw*s))+1,int(round(sh*s))+1
    im=im.resize((nw,nh),Image.LANCZOS)
    left=(nw-w)//2; top=max(0,min(nh-h,int((nh-h)*anchor)))
    return im.crop((left,top,left+w,top+h))

def vignette(im,strength=0.34,feather=1.5):
    w,h=im.size
    y,x=np.mgrid[0:h,0:w].astype(np.float32)
    d=np.sqrt(((x-w/2)/(w/2))**2+((y-h/2)/(h/2))**2)/1.414
    m=np.clip(1-strength*(d**feather)*1.414,0,1)[:,:,None]
    return Image.fromarray(np.clip(np.asarray(im).astype(np.float32)*m,0,255).astype(np.uint8))

# ---- FIX bgB fog: cinema is dark -> lift hard into a warm mist -------------
im=cover(Image.open(f'{SRC}/1.jpg').convert('RGB'),W,H,0.42)
im=im.filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(50))
a=np.asarray(im).astype(np.float32)/255.0
# strong tone lift: gamma + black-point raise so the dark room becomes mist
a=np.power(a,0.52)
a=a*0.60+np.array([0.93,0.885,0.825],dtype=np.float32)*0.40
a=ImageEnhance.Color(Image.fromarray(np.clip(a*255,0,255).astype(np.uint8)))
im=a.enhance(0.85)
im=vignette(im,0.34)
im.save(f'{OUT}/bgB_fog.jpg',quality=92)

# ---- Plate C: warm abstract light field (intro / transitions) --------------
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
u,v=xx/W,yy/H
base=np.zeros((H,W,3),np.float32)
# layered warm gradients
base[:,:,0]=0.97-0.14*v+0.05*np.sin(u*2.1+0.4)
base[:,:,1]=0.94-0.17*v+0.04*np.sin(u*1.7+1.1)
base[:,:,2]=0.88-0.19*v+0.03*np.sin(u*2.6+2.0)
# soft light blooms
for cx,cy,r,i,col in [(0.26,0.30,0.42,0.30,(1.00,0.93,0.78)),
                      (0.74,0.22,0.34,0.24,(1.00,0.96,0.90)),
                      (0.55,0.80,0.50,0.18,(0.92,0.95,0.98)),
                      (0.12,0.78,0.36,0.14,(0.98,0.90,0.84))]:
    d=np.sqrt(((u-cx)/r)**2+((v-cy)/(r*1.6))**2)
    g=np.exp(-d*d*1.5)*i
    for c in range(3): base[:,:,c]+=g*col[c]
base+=rng.normal(0,0.010,(H,W,1))
pc=Image.fromarray(np.clip(base*255,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(14))
vignette(pc,0.26).save(f'{OUT}/bgC_fog.jpg',quality=93)

# ---- Paper fibre texture (overlay on the letter sheet) --------------------
pw,ph=1400,1900
g=rng.normal(0,1,(ph,pw)).astype(np.float32)
fine=np.asarray(Image.fromarray(np.clip(g*40+128,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))).astype(np.float32)
coarse=np.asarray(Image.fromarray(np.clip(rng.normal(0,1,(ph,pw))*60+128,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5.0))).astype(np.float32)
tex=(fine-128)*0.55+(coarse-128)*0.75
# horizontal fibre streaks
streak=np.asarray(Image.fromarray(np.clip(rng.normal(0,1,(ph,pw))*70+128,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.4))).astype(np.float32)
streak=np.asarray(Image.fromarray(np.clip(streak,0,255).astype(np.uint8)).filter(ImageFilter.BoxBlur((9,0)))).astype(np.float32)
tex+=(streak-128)*0.9
alpha=np.clip(np.abs(tex)*2.2,0,70).astype(np.uint8)
grey=np.where(tex<0,90,255).astype(np.uint8)
rgba=np.dstack([grey,grey,grey,alpha])
Image.fromarray(rgba,'RGBA').save(f'{OUT}/paper.png')

print('plates:',sorted(os.listdir(OUT)))
