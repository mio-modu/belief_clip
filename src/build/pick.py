#!/usr/bin/env python3
"""
사진 자동 선별기 — 한 사람(예: 둘째 아들)이 '잘 나온' 사진만 골라낸다.

    1) scan : 폴더의 모든 사진에서 얼굴을 찾아 특징을 뽑고, 같은 사람끼리 묶는다
              → clusters.jpg (사람 묶음 미리보기) 를 보고 대상 번호를 고른다
    2) pick : 고른 묶음에 속한 사진만 남기고, 흐림·노출·얼굴크기·정면도로 점수를 매겨
              비슷한 컷은 하나만 남긴 뒤, 촬영시기가 고르게 퍼지도록 N장을 뽑는다

사용법
    python3 src/build/pick.py scan  <사진폴더>
    python3 src/build/pick.py pick  <사진폴더> --clusters 0,3 --n 24

주의: 아이는 자라면서 얼굴이 크게 바뀌므로, 같은 아이라도 시기별로 다른 묶음이
      될 수 있다. clusters.jpg 를 보고 해당하는 번호를 모두 지정하면 된다.
"""
import argparse, json, os, sys, shutil
from datetime import datetime

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps
import cv2

try:
    import pillow_heif; pillow_heif.register_heif_opener()
except Exception:
    pass

EXT = {'.jpg', '.jpeg', '.png', '.heic', '.heif', '.webp', '.bmp', '.tif', '.tiff'}
WORK = 'faces.json'


# ----------------------------------------------------------------- 입출력
def listing(d):
    out = []
    for root, _, files in os.walk(d):
        for f in sorted(files):
            if os.path.splitext(f)[1].lower() in EXT and not f.startswith('.'):
                out.append(os.path.join(root, f))
    return out


def shot_time(path, im):
    """촬영 시각 — EXIF 가 있으면 그것을, 없으면 파일 시각을."""
    try:
        ex = im.getexif()
        for tag in (36867, 36868, 306):          # DateTimeOriginal, Digitized, DateTime
            v = ex.get(tag)
            if v:
                return datetime.strptime(str(v)[:19], '%Y:%m:%d %H:%M:%S').timestamp()
    except Exception:
        pass
    return os.path.getmtime(path)


def load_rgb(path, long_side=1600):
    """EXIF 회전까지 반영해 RGB ndarray 로 연다."""
    im = Image.open(path)
    ts = shot_time(path, im)
    im = ImageOps.exif_transpose(im).convert('RGB')
    full = im.size
    if max(im.size) > long_side:
        s = long_side / max(im.size)
        im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
    return np.asarray(im), ts, full


# ----------------------------------------------------------------- 1) scan
def scan(args):
    from insightface.app import FaceAnalysis
    app = FaceAnalysis(name='buffalo_l', providers=['CPUExecutionProvider'])
    app.prepare(ctx_id=-1, det_size=(640, 640))

    files = listing(args.indir)
    if not files:
        sys.exit(f'사진이 없습니다: {args.indir}')
    print(f'사진 {len(files)}장 분석 시작')

    recs = []
    for i, p in enumerate(files):
        try:
            rgb, ts, full = load_rgb(p)
        except Exception as e:
            print(f'  건너뜀 {os.path.basename(p)} ({e})'); continue
        bgr = rgb[:, :, ::-1]
        H, W = rgb.shape[:2]
        faces = app.get(bgr)

        gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
        glob_sharp = float(cv2.Laplacian(gray, cv2.CV_64F).var())
        lum = float(gray.mean())
        clip = float(((gray > 250).mean() + (gray < 5).mean()) * 100)

        fl = []
        for f in faces:
            x1, y1, x2, y2 = [float(v) for v in f.bbox]
            fw, fh = max(1.0, x2 - x1), max(1.0, y2 - y1)
            cx0, cy0 = int(max(0, x1)), int(max(0, y1))
            cx1, cy1 = int(min(W, x2)), int(min(H, y2))
            crop = gray[cy0:cy1, cx0:cx1]
            fs = float(cv2.Laplacian(crop, cv2.CV_64F).var()) if crop.size > 64 else 0.0
            pose = getattr(f, 'pose', None)
            emb = f.normed_embedding.astype(np.float32)
            fl.append(dict(
                bbox=[x1, y1, x2, y2],
                area=float(fw * fh / (W * H)),
                det=float(f.det_score),
                sharp=fs,
                face_lum=float(crop.mean()) if crop.size else 0.0,
                yaw=float(pose[1]) if pose is not None else 0.0,
                pitch=float(pose[0]) if pose is not None else 0.0,
                cx=float((x1 + x2) / 2 / W), cy=float((y1 + y2) / 2 / H),
                emb=emb.tolist(),
            ))
        recs.append(dict(path=p, ts=ts, w=full[0], h=full[1],
                         sharp=glob_sharp, lum=lum, clip=clip, faces=fl))
        if (i + 1) % 20 == 0 or i + 1 == len(files):
            print(f'  {i+1}/{len(files)}  (얼굴 누적 {sum(len(r["faces"]) for r in recs)})')

    # ---- 같은 사람끼리 묶기 (코사인 거리 기반 응집 군집) ----
    embs, idx = [], []
    for ri, r in enumerate(recs):
        for fi, f in enumerate(r['faces']):
            embs.append(f['emb']); idx.append((ri, fi))
    labels = cluster(np.asarray(embs, np.float32), args.thresh) if embs else np.zeros(0, int)
    for (ri, fi), lb in zip(idx, labels):
        recs[ri]['faces'][fi]['cluster'] = int(lb)

    out = os.path.join(args.indir, WORK)
    json.dump(dict(recs=recs), open(out, 'w'))
    sheet = os.path.join(args.indir, 'clusters.jpg')
    cluster_sheet(recs, sheet, args.min_face)
    n = len(set(labels.tolist())) if len(labels) else 0
    print(f'\n얼굴 {len(embs)}개 → 사람 묶음 {n}개')
    print(f'  분석결과 : {out}')
    print(f'  미리보기 : {sheet}')


def cluster(E, thresh):
    """평균연결 응집 군집 — 외부 의존 없이 직접."""
    n = len(E)
    if n == 0: return np.zeros(0, int)
    if n == 1: return np.zeros(1, int)
    D = 1.0 - (E @ E.T)                      # 코사인 거리
    np.fill_diagonal(D, np.inf)
    members = {i: [i] for i in range(n)}
    active = set(range(n))
    while len(active) > 1:
        act = sorted(active)
        sub = D[np.ix_(act, act)]
        k = int(np.argmin(sub)); a, b = act[k // len(act)], act[k % len(act)]
        if D[a, b] > thresh: break
        members[a] += members[b]; del members[b]; active.discard(b)
        for c in active:
            if c == a: continue
            ma, mc = members[a], members[c]
            D[a, c] = D[c, a] = float(np.mean(1.0 - E[ma] @ E[mc].T))
        D[a, a] = np.inf
    lab = np.zeros(n, int)
    for ci, (_, ms) in enumerate(sorted(members.items(), key=lambda kv: -len(kv[1]))):
        for m in ms: lab[m] = ci
    return lab


def face_thumb(rec, f, size=190):
    im = ImageOps.exif_transpose(Image.open(rec['path'])).convert('RGB')
    W, H = im.size
    # bbox 는 긴 변 1600 으로 줄인 그림 기준이므로 원본 비율로 환산한다
    x1, y1, x2, y2 = f['bbox']
    scale = max(W, H) / 1600.0 if max(W, H) > 1600 else 1.0
    x1, y1, x2, y2 = x1 * scale, y1 * scale, x2 * scale, y2 * scale
    m = 0.42 * max(x2 - x1, y2 - y1)
    box = (int(max(0, x1 - m)), int(max(0, y1 - m)), int(min(W, x2 + m)), int(min(H, y2 + m)))
    return im.crop(box).resize((size, size), Image.LANCZOS)


def cluster_sheet(recs, out, min_face, per=6, size=190):
    """사람 묶음마다 대표 얼굴 몇 개를 가로로 늘어놓는다."""
    def collect(mf):
        g = {}
        for r in recs:
            for f in r['faces']:
                if f['area'] < mf: continue
                g.setdefault(f['cluster'], []).append((r, f))
        return g
    groups = collect(min_face)
    if not groups: groups = collect(0.0)        # 얼굴이 작은 단체사진도 보여준다
    if not groups:
        Image.new('RGB', (600, 120), (20, 20, 20)).save(out, quality=90); return
    if len(groups) > 40:                         # 사람이 너무 많으면 큰 묶음만
        groups = dict(sorted(groups.items(), key=lambda kv: -len(kv[1]))[:40])
    rows = sorted(groups.items(), key=lambda kv: -len(kv[1]))
    PAD, LAB = 10, 54
    Wd = PAD + per * (size + PAD) + 220
    Ht = PAD + len(rows) * (size + PAD)
    sheet = Image.new('RGB', (Wd, Ht), (16, 16, 18))
    d = ImageDraw.Draw(sheet)
    try: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 30)
    except Exception: font = ImageFont.load_default()
    for ri, (cid, items) in enumerate(rows):
        items = sorted(items, key=lambda it: it[0]['ts'])
        step = max(1, len(items) // per)
        picks = items[::step][:per]
        y = PAD + ri * (size + PAD)
        for ci, (r, f) in enumerate(picks):
            try: th = face_thumb(r, f, size)
            except Exception: continue
            sheet.paste(th, (PAD + ci * (size + PAD), y))
        d.text((PAD + per * (size + PAD) + 14, y + size // 2 - 20),
               f'#{cid}  ({len(items)}장)', fill=(255, 226, 150), font=font)
    sheet.save(out, quality=92)


# ----------------------------------------------------------------- 2) pick
def score_one(rec, f):
    """0~100. 얼굴이 크고 또렷하고 정면이며 노출이 좋을수록 높다."""
    s = 0.0
    s += 26 * min(1.0, (f['area'] / 0.045) ** 0.55)               # 얼굴 크기
    s += 24 * min(1.0, (f['sharp'] / 190.0) ** 0.5)               # 얼굴 선명도
    s += 10 * min(1.0, (rec['sharp'] / 230.0) ** 0.5)             # 전체 선명도
    s += 14 * max(0.0, 1 - abs(f['yaw']) / 46.0)                  # 정면도
    s += 6 * max(0.0, 1 - abs(f['pitch']) / 34.0)
    s += 10 * max(0.0, 1 - abs(f['face_lum'] - 132) / 92.0)       # 얼굴 밝기
    s += 6 * max(0.0, 1 - abs(rec['lum'] - 124) / 104.0)          # 전체 밝기
    s += 6 * min(1.0, f['det'] / 0.78)                            # 검출 신뢰도
    s -= 12 * min(1.0, rec['clip'] / 7.0)                         # 날아감/뭉개짐
    if rec['w'] * rec['h'] < 900 * 900: s -= 9                    # 저해상도
    return max(0.0, s)


def phash(path, n=8):
    im = ImageOps.exif_transpose(Image.open(path)).convert('L').resize((n * 4, n * 4), Image.LANCZOS)
    a = np.asarray(im, np.float32)
    d = cv2.dct(a)[:n, :n]
    d[0, 0] = 0
    return (d > np.median(d)).flatten()


def load_refs(refdir):
    """기준사진 폴더에서 '가장 큰 얼굴'의 특징을 뽑는다 (사진당 한 명)."""
    from insightface.app import FaceAnalysis
    app = FaceAnalysis(name='buffalo_l', providers=['CPUExecutionProvider'])
    app.prepare(ctx_id=-1, det_size=(640, 640))
    embs, used = [], []
    for p in listing(refdir):
        try: rgb, _, _ = load_rgb(p)
        except Exception: continue
        fs = app.get(rgb[:, :, ::-1])
        if not fs: 
            print(f'  얼굴 없음: {os.path.basename(p)}'); continue
        f = max(fs, key=lambda q: (q.bbox[2]-q.bbox[0]) * (q.bbox[3]-q.bbox[1]))
        embs.append(f.normed_embedding.astype(np.float32))
        used.append((os.path.basename(p), float(f.det_score)))
    for n, d in used: print(f'  기준 {n}  (신뢰도 {d:.2f})')
    if not embs: sys.exit('기준사진에서 얼굴을 못 찾았습니다.')
    return np.asarray(embs, np.float32)


def match(args):
    """기준사진과 닮은 얼굴이 있는 사진만 골라 점수를 매긴다."""
    data = json.load(open(os.path.join(args.indir, WORK)))
    recs = data['recs']
    R = load_refs(args.ref)
    print(f'기준 얼굴 {len(R)}개')

    cands, sims = [], []
    for r in recs:
        best = None
        for f in r['faces']:
            if f['area'] < args.min_face: continue
            e = np.asarray(f['emb'], np.float32)
            sim = float((R @ e).max())          # 기준 중 가장 닮은 정도
            sims.append(sim)
            if sim < args.sim: continue
            sc = score_one(r, f) + 14 * min(1.0, (sim - args.sim) / 0.26)
            if best is None or sc > best[0]: best = (sc, f, sim)
        if best:
            cands.append(dict(path=r['path'], ts=r['ts'], score=best[0],
                              sim=best[2], area=best[1]['area'],
                              others=len(r['faces']) - 1))
    if sims:
        q = np.percentile(sims, [50, 90, 97, 99])
        print(f'닮음 분포  중앙 {q[0]:.2f}  상위10% {q[1]:.2f}  상위3% {q[2]:.2f}  상위1% {q[3]:.2f}')
    if not cands:
        sys.exit(f'--sim {args.sim} 이상으로 닮은 얼굴이 없습니다. 값을 낮추거나 '
                 f'마스크 없는 기준사진을 더 넣어주세요.')
    print(f'후보 {len(cands)}장')
    finish(args, cands)


def pick(args):
    data = json.load(open(os.path.join(args.indir, WORK)))
    recs = data['recs']
    want = set(int(x) for x in args.clusters.split(',') if x.strip() != '')

    cands = []
    for r in recs:
        best = None
        for f in r['faces']:
            if f.get('cluster') not in want: continue
            if f['area'] < args.min_face: continue
            sc = score_one(r, f)
            if best is None or sc > best[0]: best = (sc, f)
        if best:
            cands.append(dict(path=r['path'], ts=r['ts'], score=best[0],
                              area=best[1]['area'], others=len(r['faces']) - 1))
    if not cands:
        sys.exit('해당 묶음에서 쓸 만한 사진을 못 찾았습니다. --min-face 를 낮춰보세요.')
    print(f'후보 {len(cands)}장')
    finish(args, cands)


def finish(args, cands):
    # ---- 비슷한 컷(연사) 정리: 시간이 가깝고 그림이 닮았으면 점수 높은 쪽만 ----
    cands.sort(key=lambda c: c['ts'])
    for c in cands:
        try: c['ph'] = phash(c['path'])
        except Exception: c['ph'] = None
    keep = []
    for c in cands:
        dup = False
        for k in reversed(keep):
            if c['ts'] - k['ts'] > args.burst: break
            if c['ph'] is None or k['ph'] is None: continue
            if (c['ph'] != k['ph']).sum() <= args.hamming:
                dup = True
                if c['score'] > k['score']: k.update(c)
                break
        if not dup: keep.append(c)
    print(f'연사 정리 후 {len(keep)}장')

    # ---- 촬영시기가 고르게 퍼지도록 N장 ----
    keep.sort(key=lambda c: c['ts'])
    N = min(args.n, len(keep))
    buckets = [[] for _ in range(N)]
    t0, t1 = keep[0]['ts'], keep[-1]['ts']
    span = max(1.0, t1 - t0)
    for c in keep:
        b = min(N - 1, int((c['ts'] - t0) / span * N))
        buckets[b].append(c)
    chosen = []
    for b in buckets:
        if b: chosen.append(max(b, key=lambda c: c['score']))
    pool = sorted([c for c in keep if c not in chosen], key=lambda c: -c['score'])
    while len(chosen) < N and pool: chosen.append(pool.pop(0))
    chosen.sort(key=lambda c: c['ts'])

    outdir = args.out or os.path.join(args.indir, '_selected')
    os.makedirs(outdir, exist_ok=True)
    for f in os.listdir(outdir): os.remove(os.path.join(outdir, f))
    for i, c in enumerate(chosen, 1):
        ext = os.path.splitext(c['path'])[1].lower()
        dst = os.path.join(outdir, f'{i:02d}{ext}')
        shutil.copy2(c['path'], dst)
        c['out'] = dst

    contact(chosen, os.path.join(args.indir, 'selected.jpg'))
    print(f'\n{len(chosen)}장 선별 완료')
    print(f'  사진   : {outdir}')
    print(f'  미리보기: {os.path.join(args.indir, "selected.jpg")}')
    for i, c in enumerate(chosen, 1):
        print(f'  {i:02d}  {datetime.fromtimestamp(c["ts"]):%Y-%m-%d}  '
              f'{c["score"]:5.1f}점  {os.path.basename(c["path"])}')


def contact(chosen, out, cols=6, cell=330):
    rows = (len(chosen) + cols - 1) // cols
    PAD = 8
    sheet = Image.new('RGB', (cols * (cell + PAD) + PAD, rows * (cell + PAD + 26) + PAD), (14, 14, 16))
    d = ImageDraw.Draw(sheet)
    try: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 20)
    except Exception: font = ImageFont.load_default()
    for i, c in enumerate(chosen):
        im = ImageOps.exif_transpose(Image.open(c['path'])).convert('RGB')
        im = ImageOps.fit(im, (cell, cell), Image.LANCZOS, centering=(0.5, 0.42))
        x = PAD + (i % cols) * (cell + PAD)
        y = PAD + (i // cols) * (cell + PAD + 26)
        sheet.paste(im, (x, y))
        d.text((x + 4, y + cell + 3),
               f'{i+1:02d}  {datetime.fromtimestamp(c["ts"]):%y.%m}  {c["score"]:.0f}'
               + (f'  ~{c["sim"]:.2f}' if 'sim' in c else ''),
               fill=(240, 220, 170), font=font)
    sheet.save(out, quality=92)


# ----------------------------------------------------------------- main
if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)

    a = sub.add_parser('scan', help='얼굴을 찾아 사람별로 묶는다')
    a.add_argument('indir')
    a.add_argument('--thresh', type=float, default=0.62, help='같은 사람으로 볼 거리 (작을수록 엄격)')
    a.add_argument('--min-face', type=float, default=0.008, help='미리보기에 넣을 최소 얼굴 크기')
    a.set_defaults(func=scan)

    b = sub.add_parser('pick', help='고른 사람의 잘 나온 사진 N장')
    b.add_argument('indir')
    b.add_argument('--clusters', required=True, help='예: 0,3')
    b.add_argument('--n', type=int, default=24)
    b.add_argument('--min-face', type=float, default=0.012)
    b.add_argument('--burst', type=float, default=150.0, help='이 초 안에 찍힌 비슷한 컷은 하나만')
    b.add_argument('--hamming', type=int, default=8, help='닮음 판정 (작을수록 엄격)')
    b.add_argument('--out', default=None)
    b.set_defaults(func=pick)

    c = sub.add_parser('match', help='기준사진과 닮은 사람의 잘 나온 사진 N장')
    c.add_argument('indir')
    c.add_argument('--ref', required=True, help='기준사진이 들어있는 폴더')
    c.add_argument('--sim', type=float, default=0.34, help='닮음 기준 (높일수록 엄격)')
    c.add_argument('--n', type=int, default=24)
    c.add_argument('--min-face', type=float, default=0.010)
    c.add_argument('--burst', type=float, default=150.0)
    c.add_argument('--hamming', type=int, default=8)
    c.add_argument('--out', default=None)
    c.set_defaults(func=match)

    args = ap.parse_args()
    args.func(args)
