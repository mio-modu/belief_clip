#!/usr/bin/env python3
"""편지지 질감 만들기 — python3 -I src/build/paper.py

  · paper.png  : 수제 면지(cold-press) 질감.  편지지 위에 곱하기로 얹힌다.
  · deckle.png : 손으로 찢은 듯한 가장자리 마스크.

CSS 마스크는 file:// 로는 불러오지 못하므로, 만든 뒤 index.html 안에
data URI 로 직접 박아 넣는다. 이 스크립트 하나만 돌리면 끝난다.

질감을 더/덜 주고 싶으면 아래 숫자만 만지면 된다.
"""
import base64, os, re
import numpy as np
from PIL import Image, ImageFilter

HERE   = os.path.dirname(os.path.abspath(__file__))
SCENE  = os.path.join(HERE, '..', 'scene')
OUT    = os.path.join(SCENE, 'assets')
W, H   = 1700, 1012          # 편지지 크기(px). config 의 look.sheetW/H 와 같게.

TOOTH   = 0.80              # 종이 올의 세기 (0.4 잔잔 ~ 1.4 거칠게)
MOTTLE  = 0.70              # 펄프가 뭉친 구름무늬
DECKLE  = 3.4               # 가장자리가 찢긴 정도 (0 이면 반듯한 직선)

os.makedirs(OUT, exist_ok=True)

def n(blur, seed, box=None):
    r = np.random.default_rng(seed).normal(0, 1, (H, W)).astype(np.float32)
    im = Image.fromarray(np.clip(r*40+128, 0, 255).astype(np.uint8))
    if box:  im = im.filter(ImageFilter.BoxBlur(box))
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    a = np.asarray(im).astype(np.float32)
    return (a - a.mean()) / (a.std() + 1e-6)

# ── 종이 ───────────────────────────────────────────────────────────────
tooth  = n(1.25, 11)*1.0 + n(2.4, 12)*0.62              # 자잘한 올
mottle = n(40, 21)*1.10 + n(95, 22)*0.95 + n(180, 23)*0.70   # 넓은 뭉침
fib    = n(0, 31, box=(34, 1))*0.16 + n(0, 32, box=(1, 20))*0.10  # 섬유결

height = tooth*TOOTH + mottle*MOTTLE + fib
gy, gx = np.gradient(height)
emb = np.clip((gx+gy) / ((np.abs(gx+gy).std()*3) + 1e-6), -1, 1)   # 왼쪽 위에서 든 빛

fl = np.random.default_rng(41).random((H, W))
fl = np.asarray(Image.fromarray(((fl > 0.99975)*255).astype(np.uint8))
                .filter(ImageFilter.GaussianBlur(1.0))).astype(np.float32)/255.  # 펄프 티끌

v = np.clip(150 - emb*96 - fl*80 + mottle*5, 0, 255)
a = np.clip(np.abs(emb)*88 + fl*110 + 20, 0, 104)
Image.fromarray(np.dstack([v, v*0.990, v*0.968, a]).astype(np.uint8), 'RGBA')\
     .save(os.path.join(OUT, 'paper.png'))

# ── 찢긴 가장자리 ──────────────────────────────────────────────────────
# 테두리까지의 거리에 노이즈를 더해 '거리'를 울퉁불퉁하게 만든다.
# (마스크 자체에 노이즈를 더하면 안쪽에 구멍이 뚫린다 — 꼭 거리에 더할 것)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
dist = np.minimum.reduce([xx, yy, W-1-xx, H-1-yy])
wob  = n(26, 51)*DECKLE + n(9, 52)*(DECKLE*0.5) + n(3.0, 53)*(DECKLE*0.2)
m = np.clip((dist + wob - 9.0) / 3.2, 0, 1)
m = np.asarray(Image.fromarray((m*255).astype(np.uint8))
               .filter(ImageFilter.GaussianBlur(0.8))).astype(np.uint8)
z = np.zeros_like(m)
Image.fromarray(np.dstack([z, z, z, m]), 'RGBA').save(os.path.join(OUT, 'deckle.png'))

# ── index.html 에 마스크를 data URI 로 박아 넣는다 ─────────────────────
idx = os.path.join(SCENE, 'index.html')
uri = 'data:image/png;base64,' + base64.b64encode(
        open(os.path.join(OUT, 'deckle.png'), 'rb').read()).decode()
src = open(idx, encoding='utf-8').read()
new, cnt = re.subn(
    r"-webkit-mask-image:url\((?:data:image/png;base64,[^)]*|'assets/deckle\.png')\);"
    r"mask-image:url\((?:data:image/png;base64,[^)]*|'assets/deckle\.png')\);",
    "-webkit-mask-image:url(%s);mask-image:url(%s);" % (uri, uri), src, count=1)
if cnt != 1:
    raise SystemExit('index.html 안에서 마스크 자리를 찾지 못했습니다.')
open(idx, 'w', encoding='utf-8').write(new)
print('paper.png / deckle.png 를 만들고 index.html 에 적용했습니다.')
