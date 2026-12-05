import numpy as np
from PIL import Image, ImageFilter, ImageEnhance, ImageChops
import os

SRC = '/tmp/claude-0/-home-user-belief-clip/23158e98-b24b-58fe-a22a-3eda26c7c6ec/images'
OUT = '/tmp/claude-0/s/638982585425/scratchpad/assets'
os.makedirs(OUT, exist_ok=True)
W, H = 2688, 1512          # oversized 16:9 for ken-burns headroom
rng = np.random.default_rng(7)

def cover(im, w, h, anchor=0.5):
    """Scale-and-crop to exactly w x h. anchor = vertical focus 0..1"""
    sw, sh = im.size
    s = max(w / sw, h / sh)
    nw, nh = int(round(sw * s)) + 1, int(round(sh * s)) + 1
    im = im.resize((nw, nh), Image.LANCZOS)
    left = (nw - w) // 2
    top = int((nh - h) * anchor)
    top = max(0, min(nh - h, top))
    return im.crop((left, top, left + w, top + h))

def watercolor(im, flatten=3, quant=26):
    """Flatten photo into painterly colour washes (no cv2 needed)."""
    a = im
    for r in (5, 3, 3)[:flatten]:
        a = a.filter(ImageFilter.MedianFilter(size=r * 2 + 1))
    a = a.filter(ImageFilter.GaussianBlur(1.6))
    arr = np.asarray(a).astype(np.float32)
    # soft posterise -> watercolour washes
    arr = np.round(arr / quant) * quant
    # pigment granulation
    n = rng.normal(0, 4.0, arr.shape[:2])[:, :, None]
    arr = arr + n
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))

def warm_haze(im, haze=0.30, warm=1.06, sat=0.72, bright=1.10):
    """Lift blacks into mist, warm the whites, drain saturation."""
    im = ImageEnhance.Color(im).enhance(sat)
    im = ImageEnhance.Brightness(im).enhance(bright)
    arr = np.asarray(im).astype(np.float32) / 255.0
    # haze: compress toward a warm ivory
    ivory = np.array([1.00, 0.975, 0.935], dtype=np.float32)
    arr = arr * (1 - haze) + ivory * haze
    # warm the highlights, cool-neutral the shadows slightly
    lum = arr.mean(axis=2, keepdims=True)
    arr[:, :, 0] *= (1 + (warm - 1) * lum[:, :, 0])
    arr[:, :, 2] *= (1 - (warm - 1) * 0.6 * lum[:, :, 0])
    return Image.fromarray(np.clip(arr * 255, 0, 255).astype(np.uint8))

def vignette(im, strength=0.34, feather=1.5):
    w, h = im.size
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    cx, cy = w / 2, h / 2
    d = np.sqrt(((x - cx) / cx) ** 2 + ((y - cy) / cy) ** 2) / 1.414
    m = np.clip(1 - strength * (d ** feather) * 1.414, 0, 1)[:, :, None]
    arr = np.asarray(im).astype(np.float32) * m
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))

def make_plate(src, anchor, name, fog_px, clear_px, haze, sat, bright):
    im = Image.open(src).convert('RGB')
    im = cover(im, W, H, anchor)
    wc = watercolor(im)
    wc = warm_haze(wc, haze=haze, sat=sat, bright=bright)
    # FOG version: faces unidentifiable, pure colour field
    fog = wc.filter(ImageFilter.GaussianBlur(fog_px))
    fog = vignette(fog, 0.38)
    fog.save(f'{OUT}/{name}_fog.jpg', quality=92)
    # CLEAR version: recognisable painting, for the ending reveal
    clear = wc.filter(ImageFilter.GaussianBlur(clear_px))
    clear = vignette(clear, 0.30)
    clear.save(f'{OUT}/{name}_clear.jpg', quality=93)
    print(name, fog.size, '->', f'{name}_fog.jpg', f'{name}_clear.jpg')

# Plate A: watercolour group photo (already painterly) - gentle treatment
make_plate(f'{SRC}/2.jpg', 0.52, 'bgA', fog_px=44, clear_px=3.0, haze=0.30, sat=0.80, bright=1.10)
# Plate B: cinema photo (real photo, portrait) - stronger painterly conversion
make_plate(f'{SRC}/1.jpg', 0.42, 'bgB', fog_px=52, clear_px=4.0, haze=0.34, sat=0.70, bright=1.18)
