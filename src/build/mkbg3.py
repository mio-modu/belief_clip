import numpy as np
from PIL import Image, ImageFilter, ImageEnhance
OUT='/tmp/claude-0/s/638982585425/scratchpad/assets'
SRC='/tmp/claude-0/-home-user-belief-clip/23158e98-b24b-58fe-a22a-3eda26c7c6ec/images'
W,H=2688,1512
rng=np.random.default_rng(23)
yy,xx=np.mgrid[0:H,0:W].astype(np.float32); u,v=xx/W,yy/H

def cover(im,w,h,anchor=0.5):
    sw,sh=im.size; s=max(w/sw,h/sh)
    nw,nh=int(round(sw*s))+1,int(round(sh*s))+1
    im=im.resize((nw,nh),Image.LANCZOS)
    return im.crop(((nw-w)//2,max(0,min(nh-h,int((nh-h)*anchor))),(nw-w)//2+w,max(0,min(nh-h,int((nh-h)*anchor)))+h))

def vignette(a,strength=0.32,feather=1.5):
    d=np.sqrt(((xx-W/2)/(W/2))**2+((yy-H/2)/(H/2))**2)/1.414
    return a*np.clip(1-strength*(d**feather)*1.414,0,1)[:,:,None]

def blooms(spec):
    out=np.zeros((H,W,3),np.float32)
    for cx,cy,r,i,col in spec:
        d=np.sqrt(((u-cx)/r)**2+((v-cy)/(r*1.55))**2)
        g=np.exp(-d*d*1.45)*i
        for c in range(3): out[:,:,c]+=g*col[c]
    return out

def finish(a,name,q=93,vg=0.32):
    a=vignette(a,vg)
    a=a+rng.normal(0,0.008,(H,W,1))
    Image.fromarray(np.clip(a*255,0,255).astype(np.uint8)).save(f'{OUT}/{name}.jpg',quality=q)
    print(name,'ok')

# ---------- golden warm wash applied to any fogged photo -------------------
def warm_fog(src,anchor,blur,gamma,name,tint=(1.00,0.92,0.79),mix=0.46):
    im=cover(Image.open(src).convert('RGB'),W,H,anchor)
    im=im.filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(blur))
    a=np.asarray(im).astype(np.float32)/255.0
    a=np.power(a,gamma)                                  # lift darks into mist
    # desaturate toward luminance, then re-tint warm (kills the grey cast)
    lum=a.mean(axis=2,keepdims=True)
    a=a*0.45+lum*0.55
    glow=blooms([(0.28,0.26,0.46,0.26,(1.00,0.90,0.70)),
                 (0.76,0.30,0.40,0.20,(1.00,0.94,0.80)),
                 (0.52,0.86,0.55,0.16,(0.97,0.90,0.76))])
    a=a*(1-mix)+np.array(tint,np.float32)*lum*mix + glow*0.55
    a=np.clip(a,0,1)
    a=np.asarray(ImageEnhance.Color(Image.fromarray((a*255).astype(np.uint8))).enhance(1.25)).astype(np.float32)/255.
    finish(a,name,vg=0.34)

warm_fog(f'{SRC}/2.jpg',0.52,46,0.68,'bgA_fog',tint=(1.00,0.93,0.80),mix=0.42)
warm_fog(f'{SRC}/1.jpg',0.42,52,0.50,'bgB_fog',tint=(1.00,0.90,0.76),mix=0.52)

# ---------- Plate C: warm golden-hour light field --------------------------
a=np.zeros((H,W,3),np.float32)
a[:,:,0]=0.93-0.10*v+0.04*np.sin(u*2.1+0.4)
a[:,:,1]=0.86-0.13*v+0.035*np.sin(u*1.7+1.1)
a[:,:,2]=0.73-0.14*v+0.030*np.sin(u*2.6+2.0)
a+=blooms([(0.24,0.28,0.44,0.26,(1.00,0.88,0.62)),
           (0.78,0.20,0.36,0.22,(1.00,0.94,0.78)),
           (0.58,0.84,0.52,0.16,(0.86,0.90,0.84)),
           (0.08,0.72,0.34,0.13,(0.99,0.84,0.70))])
a=np.asarray(Image.fromarray(np.clip(a*255,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(12))).astype(np.float32)/255.
finish(a,'bgC_fog',vg=0.24)
