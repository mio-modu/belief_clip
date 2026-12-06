#!/usr/bin/env python3
"""엔딩 사진 다듬기 — python3 -I src/build/photo.py <사진파일>

마지막에 카메라가 가까이 들어가므로 원본보다 크게 늘려 두고,
또렷하게·살짝 따뜻하게 손본 뒤 src/scene/assets/finale.jpg 로 저장한다.
"""
import os, sys
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance

HERE = os.path.dirname(os.path.abspath(__file__))
OUT  = os.path.join(HERE, '..', 'scene', 'assets', 'finale.jpg')
OUTBG= os.path.join(HERE, '..', 'scene', 'assets', 'finale_bg.jpg')
LONG = 4000                # 긴 변 기준 크기. 2배까지 당겨도 버틴다.

# 사진에서 잘라낼 비율 (왼, 위, 오른, 아래). 천장이나 바닥처럼 비어 있는
# 부분을 덜어내면 인물이 커지고, 훑어 올릴 때 허공에 머무는 시간이 준다.
CROP = (0.00, 0.11, 0.00, 0.03)

BRIGHT, SAT, WARM, VIG = 1.05, 1.06, 0.018, 0.18

if len(sys.argv) < 2:
    raise SystemExit(__doc__)
src = Image.open(sys.argv[1]).convert('RGB')
if any(CROP):
    w0, h0 = src.size
    src = src.crop((int(w0*CROP[0]), int(h0*CROP[1]),
                    w0 - int(w0*CROP[2]), h0 - int(h0*CROP[3])))
    print(' 잘라냄', (w0, h0), '->', src.size)
sw, sh = src.size
k = LONG / max(sw, sh)
W, H = int(round(sw*k)), int(round(sh*k))
print(' 원본', src.size, '->', (W, H), '(세로사진)' if H > W else '(가로사진)')

def upscale(src, W, H, rounds=9, gain=0.72):
    """반복 역투영으로 확대한다.

    그냥 늘리면 흐려진다. 늘린 그림을 다시 원본 크기로 줄여 보고,
    원본과 달라진 만큼(= 늘리면서 잃은 디테일)을 도로 더해 준다.
    이걸 여러 번 반복하면 언샤프보다 테두리 번짐 없이 또렷해진다.
    """
    a0 = np.asarray(src).astype(np.float32)
    hi = np.stack([np.asarray(Image.fromarray(a0[:, :, c], 'F').resize((W, H), Image.LANCZOS))
                   for c in range(3)], axis=2)
    for i in range(rounds):
        lo = np.stack([np.asarray(Image.fromarray(hi[:, :, c], 'F').resize(src.size, Image.LANCZOS))
                       for c in range(3)], axis=2)
        err = a0 - lo
        eu = np.stack([np.asarray(Image.fromarray(err[:, :, c], 'F').resize((W, H), Image.BICUBIC))
                       for c in range(3)], axis=2)
        hi += eu * gain
        if i == rounds-1:
            print('  역투영 %d회, 남은 오차 %.3f' % (rounds, np.abs(err).mean()))
    return Image.fromarray(np.clip(hi, 0, 255).astype(np.uint8))

im = upscale(src, W, H)
im = im.filter(ImageFilter.UnsharpMask(radius=1.6, percent=38, threshold=3))
im = ImageEnhance.Brightness(im).enhance(BRIGHT)
im = ImageEnhance.Color(im).enhance(SAT)

a = np.asarray(im).astype(np.float32) / 255.
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
lum = a.mean(axis=2, keepdims=True)
a[:, :, 0] *= 1 + WARM*lum[:, :, 0]
a[:, :, 2] *= 1 - WARM*0.8*lum[:, :, 0]
dv = np.sqrt(((xx-W/2)/(W/2))**2 + ((yy-H/2)/(H/2))**2) / 1.414
a *= np.clip(1 - VIG*(dv**1.7)*1.414, 0, 1)[:, :, None]
a += np.random.default_rng(7).normal(0, 0.003, (H, W, 1))
out = Image.fromarray(np.clip(a*255, 0, 255).astype(np.uint8))
out.save(OUT, quality=93)
print(' ->', OUT)

# 세로 사진이면 화면 양옆이 비므로, 같은 사진을 흐리고 어둡게 깔아 둔다
bgw, bgh = 1920, 1080
s2 = max(bgw/W, bgh/H)
tmp = out.resize((int(W*s2), int(H*s2)), Image.LANCZOS)
x0 = (tmp.width - bgw)//2; y0 = (tmp.height - bgh)//2
bg = tmp.crop((x0, y0, x0+bgw, y0+bgh)).filter(ImageFilter.GaussianBlur(46))
bg = ImageEnhance.Brightness(bg).enhance(0.40)
bg = ImageEnhance.Color(bg).enhance(0.72)
bg.save(OUTBG, quality=88)
print(' ->', OUTBG)
print(' 세로비 %.4f  (config 의 ending.photoAspect 에 넣으세요)' % (H/W))
