#!/usr/bin/env python3
"""사진을 그림으로 — python3 -I src/build/illust.py <사진폴더> [옵션]

  python3 -I src/build/illust.py src/letter/assets --style 수채 --arc 1.0:0.0

왜 얼굴을 따로 다루는가
  고전 필터는 얼굴을 망친다. 입매가 뭉개지고 눈이 검은 덩어리가 된다.
  그래서 얼굴을 찾아 그 자리만 원본을 되살려 섞는다. 옷과 배경은 그림결로
  남고 얼굴은 알아볼 수 있게 된다. 외부 API 도 GPU 도 쓰지 않는다.

왜 세기를 기울이는가
  --arc 1.0:0.0 이면 첫 장은 온전한 그림, 마지막 장은 사진 그대로가 된다.
  오래된 사진일수록 흐리고 바래 있어 그림이 잘 먹고, 최근 사진은 선명해서
  사진 그대로가 낫다. 영상이 흐르는 동안 그림이 사진으로 바뀐다.

옵션
  --style  수채 | 애니 | 색연필 | 연필        (기본 수채)
  --arc    첫장세기:끝장세기                  (기본 1.0:0.0)
  --face   얼굴에 원본을 되살리는 몫 0~1      (기본 0.62)
  --only   p05,p09 처럼 고른 장만
  --out    결과를 둘 폴더 (기본: 제자리에 덮어쓰고 orig/ 에 원본 보관)
"""
import os, re, sys, shutil
import numpy as np, cv2
from PIL import Image, ImageEnhance

os.environ.setdefault('HF_HUB_DISABLE_XET', '1')

# ── 그림 만드는 법들 ─────────────────────────────────────────
def 수채(b):
    """물감이 번진 느낌 — 색을 뭉개고 가장자리를 눌러 준다"""
    s = cv2.stylization(b, sigma_s=62, sigma_r=0.45)
    return cv2.edgePreservingFilter(s, flags=1, sigma_s=48, sigma_r=0.38)

def 애니(b):
    """색을 몇 단계로 줄이고 윤곽선을 그려 넣는다"""
    q = b
    for _ in range(2):
        q = cv2.bilateralFilter(q, 9, 110, 110)
    Z = q.reshape((-1, 3)).astype(np.float32)
    _, lab, cen = cv2.kmeans(Z, 10, None,
        (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 12, 1.0), 3, cv2.KMEANS_PP_CENTERS)
    q = cen.astype(np.uint8)[lab.flatten()].reshape(b.shape)
    g = cv2.cvtColor(b, cv2.COLOR_BGR2GRAY)
    e = cv2.adaptiveThreshold(cv2.medianBlur(g, 7), 255,
        cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY, 9, 6)
    return cv2.bitwise_and(q, cv2.cvtColor(e, cv2.COLOR_GRAY2BGR))

def 색연필(b):
    _, c = cv2.pencilSketch(b, sigma_s=50, sigma_r=0.08, shade_factor=0.05)
    return c

def 연필(b):
    g, _ = cv2.pencilSketch(b, sigma_s=56, sigma_r=0.09, shade_factor=0.045)
    return cv2.cvtColor(g, cv2.COLOR_GRAY2BGR)

STYLES = {'수채': 수채, '애니': 애니, '색연필': 색연필, '연필': 연필}

# ── 얼굴 찾기 ────────────────────────────────────────────────
_app = None
def 얼굴자리(b, 여유=0.55, 번짐=0.18):
    """얼굴에 1.0, 바깥으로 갈수록 0.0 인 부드러운 마스크. 없으면 None"""
    global _app
    if _app is None:
        from insightface.app import FaceAnalysis
        _app = FaceAnalysis(name='buffalo_l', providers=['CPUExecutionProvider'])
        _app.prepare(ctx_id=-1, det_size=(640, 640))
    h, w = b.shape[:2]
    m = np.zeros((h, w), np.float32)
    n = 0
    for f in _app.get(b):
        x1, y1, x2, y2 = [float(v) for v in f.bbox]
        cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
        rx, ry = (x2 - x1) / 2 * (1 + 여유), (y2 - y1) / 2 * (1 + 여유)
        cv2.ellipse(m, (int(cx), int(cy)), (max(1, int(rx)), max(1, int(ry))), 0, 0, 360, 1.0, -1)
        n += 1
    if n == 0:
        return None, 0
    k = int(max(h, w) * 번짐) | 1
    return cv2.GaussianBlur(m, (k, k), 0)[..., None], n

# ── 한 장 처리 ───────────────────────────────────────────────
def 처리(path, fn, 세기, 얼굴몫):
    im = Image.open(path).convert('RGB')
    b = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
    if 세기 <= 0.004:
        return im, 0                      # 사진 그대로
    그림 = fn(b).astype(np.float32)
    mask, n = 얼굴자리(b)
    if mask is not None:                  # 얼굴 자리는 원본을 되살린다
        a = mask * 얼굴몫
        그림 = 그림 * (1 - a) + b.astype(np.float32) * a
    out = (b.astype(np.float32) * (1 - 세기) + 그림 * 세기).clip(0, 255).astype(np.uint8)
    p = Image.fromarray(cv2.cvtColor(out, cv2.COLOR_BGR2RGB))
    return ImageEnhance.Color(p).enhance(1 + 0.10 * 세기), n

def main(argv):
    if not argv:
        raise SystemExit(__doc__)
    d = argv[0]
    get = lambda k, v: (argv[argv.index(k) + 1] if k in argv else v)
    style = get('--style', '수채')
    a0, a1 = [float(x) for x in get('--arc', '1.0:0.0').split(':')]
    얼굴몫 = float(get('--face', '0.62'))
    only = set(get('--only', '').split(',')) - {''}
    out = get('--out', None)
    if style not in STYLES:
        raise SystemExit(f'--style 은 {" / ".join(STYLES)} 중 하나여야 합니다')
    fn = STYLES[style]

    files = sorted(f for f in os.listdir(d) if re.fullmatch(r'p\d+\.jpg', f))
    if not files:
        raise SystemExit(f'{d} 안에 p01.jpg 같은 파일이 없습니다')
    if out:
        os.makedirs(out, exist_ok=True)
    else:
        orig = os.path.join(d, 'orig')
        os.makedirs(orig, exist_ok=True)

    print(f'{style} · 세기 {a0:.2f} → {a1:.2f} · 얼굴 되살림 {얼굴몫:.2f} · {len(files)}장\n')
    for i, f in enumerate(files):
        stem = f[:-4]
        if only and stem not in only:
            continue
        q = i / max(len(files) - 1, 1)
        세기 = a0 + (a1 - a0) * q
        src = os.path.join(d, f)
        if not out:                                   # 제자리 처리 — 원본을 먼저 피신시킨다
            keep = os.path.join(d, 'orig', f)
            if not os.path.exists(keep):
                shutil.copy2(src, keep)
            src = keep
        img, n = 처리(src, fn, 세기, 얼굴몫)
        dst = os.path.join(out or d, f)
        img.save(dst, quality=94)
        print(f'  {f}  세기 {세기:4.2f}  얼굴 {n}명')
    print('\n끝. 되돌리려면 orig/ 안의 파일을 덮어쓰면 됩니다.')

if __name__ == '__main__':
    main(sys.argv[1:])
