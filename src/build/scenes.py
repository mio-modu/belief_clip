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

# 기본값 — 밝기 / 채도 / 대비 / 따뜻함 / 비네팅 / 가운데 밝히기
BASE = dict(bright=1.00, sat=1.14, contrast=1.12, warm=0.025, vig=0.18, centre=0.05)

# 그림마다 따로 주고 싶을 때. 수채화는 가운데가 날아가기 쉬우니
# 허전한 그림일수록 contrast 를 올리고 centre 를 0 으로 둔다.
TUNE = {
    'sc2.jpg': dict(sat=1.24, contrast=1.24, vig=0.26, centre=0.00, bright=0.97),
    'sc4.jpg': dict(sat=1.28, contrast=1.22, vig=0.22, centre=0.03, bright=0.99),
}

def build(src, name):
    p = dict(BASE); p.update(TUNE.get(name, {}))
    im = Image.open(src).convert('RGB').resize((W, H), Image.LANCZOS)
    im = im.filter(ImageFilter.UnsharpMask(radius=2.4, percent=46, threshold=2))
    im = ImageEnhance.Brightness(im).enhance(p['bright'])
    im = ImageEnhance.Color(im).enhance(p['sat'])
    im = ImageEnhance.Contrast(im).enhance(p['contrast'])
    a = np.asarray(im).astype(np.float32) / 255.
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    if p['warm']:
        lum = a.mean(axis=2, keepdims=True)
        a[:, :, 0] *= 1 + p['warm']*lum[:, :, 0]
        a[:, :, 2] *= 1 - p['warm']*0.75*lum[:, :, 0]
    if p['centre']:
        d = np.sqrt(((xx-W/2)/(W*0.62))**2 + ((yy-H/2)/(H*0.62))**2)
        c = np.exp(-d*d*2.2)[:, :, None]
        a = a*(1 - p['centre']*c) + np.array([1.0, 0.99, 0.96], np.float32)*p['centre']*c
    dv = np.sqrt(((xx-W/2)/(W/2))**2 + ((yy-H/2)/(H/2))**2) / 1.414
    a *= np.clip(1 - p['vig']*(dv**1.6)*1.414, 0, 1)[:, :, None]
    a += np.random.default_rng(5).normal(0, 0.006, (H, W, 1))
    Image.fromarray(np.clip(a*255, 0, 255).astype(np.uint8)).save(
        os.path.join(OUT, name), quality=94)
    print('  %-12s -> %s' % (os.path.basename(src), name))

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
