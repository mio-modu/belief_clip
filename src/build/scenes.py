#!/usr/bin/env python3
"""배경 그림 만들기 — python3 -I src/build/scenes.py <그림들이 있는 폴더> [파일1 파일2 ...]

넣은 그림을 영상용으로 다듬어 src/scene/assets/sc1.jpg … 로 저장한다.
  · 1920x1080 보다 크게(2112x1188) 만들어 둔다 → 느린 카메라 이동(켄번즈)의 여유
  · 또렷하게 + 살짝 밝고 따뜻하게
  · 가운데를 7% 눌러 둔다 → 편지 글씨가 배경에 묻히지 않게
  · 가장자리에 옅은 비네팅

예)  python3 -I src/build/scenes.py ~/그림            (폴더 안 그림을 이름순으로)
     python3 -I src/build/scenes.py ~/그림 나무.jpg 햇살.jpg 들판.jpg 바다.jpg
"""
import os, sys
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance

HERE = os.path.dirname(os.path.abspath(__file__))
OUT  = os.path.join(HERE, '..', 'scene', 'assets')
W, H = 2112, 1188

BRIGHT, SAT, WARM, VIG = 1.03, 1.07, 0.025, 0.16   # 밝기 / 채도 / 따뜻함 / 비네팅

def build(src, name):
    im = Image.open(src).convert('RGB').resize((W, H), Image.LANCZOS)
    im = im.filter(ImageFilter.UnsharpMask(radius=2.4, percent=46, threshold=2))
    im = ImageEnhance.Brightness(im).enhance(BRIGHT)
    im = ImageEnhance.Color(im).enhance(SAT)
    a = np.asarray(im).astype(np.float32) / 255.
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    if WARM:
        lum = a.mean(axis=2, keepdims=True)
        a[:, :, 0] *= 1 + WARM*lum[:, :, 0]
        a[:, :, 2] *= 1 - WARM*0.75*lum[:, :, 0]
    d = np.sqrt(((xx-W/2)/(W*0.62))**2 + ((yy-H/2)/(H*0.62))**2)
    centre = np.exp(-d*d*2.2)[:, :, None]
    a = a*(1 - 0.07*centre) + np.array([1.0, 0.99, 0.96], np.float32)*0.07*centre
    dv = np.sqrt(((xx-W/2)/(W/2))**2 + ((yy-H/2)/(H/2))**2) / 1.414
    a *= np.clip(1 - VIG*(dv**1.6)*1.414, 0, 1)[:, :, None]
    a += np.random.default_rng(5).normal(0, 0.006, (H, W, 1))
    Image.fromarray(np.clip(a*255, 0, 255).astype(np.uint8)).save(
        os.path.join(OUT, name), quality=94)
    print(' ', os.path.basename(src), '->', name)

if len(sys.argv) < 2:
    raise SystemExit(__doc__)
folder = sys.argv[1]
names = sys.argv[2:] or sorted(f for f in os.listdir(folder)
                               if f.lower().endswith(('.jpg', '.jpeg', '.png', '.webp')))
if not names:
    raise SystemExit('그림을 찾지 못했습니다: ' + folder)
os.makedirs(OUT, exist_ok=True)
for i, f in enumerate(names, 1):
    build(os.path.join(folder, f), 'sc%d.jpg' % i)
print('배경 %d장 완료. config/letter.config.js 의 scenes 에 개수를 맞춰 주세요.' % len(names))
