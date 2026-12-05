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
W, H = 3840, 2160          # 1920x1080 을 2배까지 당겨도 버티는 크기

BRIGHT, SAT, WARM, VIG = 1.04, 1.05, 0.020, 0.20

if len(sys.argv) < 2:
    raise SystemExit(__doc__)
im = Image.open(sys.argv[1]).convert('RGB')
print(' 원본', im.size, '->', (W, H))
im = im.resize((W, H), Image.LANCZOS)
im = im.filter(ImageFilter.UnsharpMask(radius=3.0, percent=62, threshold=2))
im = ImageEnhance.Brightness(im).enhance(BRIGHT)
im = ImageEnhance.Color(im).enhance(SAT)

a = np.asarray(im).astype(np.float32) / 255.
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
lum = a.mean(axis=2, keepdims=True)
a[:, :, 0] *= 1 + WARM*lum[:, :, 0]
a[:, :, 2] *= 1 - WARM*0.8*lum[:, :, 0]
dv = np.sqrt(((xx-W/2)/(W/2))**2 + ((yy-H/2)/(H/2))**2) / 1.414
a *= np.clip(1 - VIG*(dv**1.7)*1.414, 0, 1)[:, :, None]
a += np.random.default_rng(7).normal(0, 0.005, (H, W, 1))
Image.fromarray(np.clip(a*255, 0, 255).astype(np.uint8)).save(OUT, quality=93)
print(' ->', OUT)
