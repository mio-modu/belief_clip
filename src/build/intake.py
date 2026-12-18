#!/usr/bin/env python3
"""사진 받아 넣기 — 생일 영상용.

  python3 src/build/intake.py <사진폴더> [--order date|name] [--long 1800] [--max 0]

하는 일
  1) jpg/jpeg/png/heic 를 모두 읽는다 (HEIC 포함)
  2) EXIF 방향대로 바로 세운다
  3) 찍은 날짜순으로 정렬한다 (--order name 이면 파일이름순)
  4) 긴 변 1800px 로 줄여 src/birthday/assets/p01.jpg … 로 저장한다
  5) config/birthday.config.js 의 photos 목록을 새로 쓴다
원본은 건드리지 않는다. 가족 사진이므로 결과물은 .gitignore 에 걸려 있다.
"""
import sys, os, re, io, glob, argparse, datetime

from PIL import Image, ImageOps
try:
    import pillow_heif; pillow_heif.register_heif_opener()
except Exception:
    pass

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DEST = os.path.join(ROOT, 'src', 'birthday', 'assets')
CFG  = os.path.join(ROOT, 'config', 'birthday.config.js')
EXT  = ('.jpg', '.jpeg', '.png', '.heic', '.heif', '.webp')


def exif_time(path):
    """사진에 박혀 있는 찍은 시각."""
    try:
        with Image.open(path) as im:
            ex = im.getexif()
            for tag in (36867, 36868, 306):          # DateTimeOriginal, Digitized, DateTime
                v = ex.get(tag)
                if v:
                    try:
                        return datetime.datetime.strptime(str(v)[:19], '%Y:%m:%d %H:%M:%S')
                    except ValueError:
                        pass
    except Exception:
        pass
    return None


def name_time(path):
    """파일 이름이 연도로 시작하면 그 연도를 쓴다.

    앨범에서 폰으로 찍어 온 옛날 사진은 EXIF 가 '오늘'로 찍혀서 그냥 두면
    최근 사진 사이에 섞여 버린다. 이름을 '1975-03 결혼.jpg' 처럼 지어 두면
    그 연도로 자리를 잡는다. 폰 사진의 '20240315_143022.jpg' 도 같은 규칙으로
    읽히므로 따로 손볼 것이 없다."""
    b = os.path.basename(path)
    m = re.match(r'(19\d{2}|20\d{2})[-_. ]?(\d{2})?[-_. ]?(\d{2})?', b)
    if not m:
        return None
    y = int(m.group(1))
    if y > datetime.date.today().year:
        return None
    mo = int(m.group(2) or 0) or 1
    dd = int(m.group(3) or 0) or 1
    if not 1 <= mo <= 12:
        mo = 1
    if not 1 <= dd <= 28:
        dd = 1
    return datetime.datetime(y, mo, dd)


def shot_time(path):
    """찍은 시각. 이름의 연도가 먼저, 그다음 EXIF, 마지막이 파일 수정시각."""
    nt, et = name_time(path), exif_time(path)
    if nt and et and nt.date() == et.date():
        return et                                    # 같은 날이면 시각까지 있는 쪽
    if nt:
        return nt
    if et:
        return et
    return datetime.datetime.fromtimestamp(os.path.getmtime(path))


def natural(s):
    return [int(x) if x.isdigit() else x.lower() for x in re.split(r'(\d+)', s)]


def spread(items, k):
    """고르게 k 장을 뽑는다(앞뒤 끝을 포함)."""
    if k >= len(items):
        return list(items)
    if k <= 1:
        return [items[len(items)//2]]
    idx = [round(i*(len(items)-1)/(k-1)) for i in range(k)]
    out, seen = [], set()
    for i in idx:
        while i in seen and i+1 < len(items):
            i += 1
        seen.add(i); out.append(items[i])
    return out


def pick_arc(files, n, ratio):
    """찍은 날짜의 폭을 셋으로 나눠, 비율대로 뽑아 시간순으로 돌려준다.

    어린 시절은 몇 장만, 가운데서 몇 장, 그리고 대부분을 현재로 —
    편지가 '열두 해 전'에서 시작해 '앞으로 남은 날들'로 가는 흐름과 맞춘다.
    """
    ts = [shot_time(f) for f in files]
    t0, t1 = min(ts), max(ts)
    span = (t1 - t0).total_seconds() or 1.0
    eras = [[], [], []]
    for f, t in zip(files, ts):
        q = (t - t0).total_seconds() / span
        eras[0 if q < 1/3 else 1 if q < 2/3 else 2].append(f)
    for e in eras:
        e.sort(key=shot_time)

    tot = sum(ratio)
    want = [max(0, round(n * r / tot)) for r in ratio]
    # 사진이 모자란 시대의 몫은 가장 최근 쪽으로 넘긴다
    short = 0
    for i in (0, 1, 2):
        if want[i] > len(eras[i]):
            short += want[i] - len(eras[i]); want[i] = len(eras[i])
    want[2] = min(len(eras[2]), want[2] + short)

    out = []
    for e, k in zip(eras, want):
        out += spread(e, k)
    out.sort(key=shot_time)
    for i, (lbl, e, k) in enumerate(zip(('어린시절', '중간', '현재'), eras, want)):
        print('  %s  가진 것 %d장 → %d장' % (lbl, len(e), k))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src')
    ap.add_argument('--order', default='date', choices=('date', 'name'))
    ap.add_argument('--long', type=int, default=1800, help='긴 변 최대 픽셀')
    ap.add_argument('--max', type=int, default=0, help='최대 장수 (0=전부)')
    ap.add_argument('--n', type=int, default=0, help='최종 장수 (--arc 와 함께)')
    ap.add_argument('--arc', default='', help="시대별 비율, 예 '2:3:7' = 어린시절:중간:현재")
    ap.add_argument('--quality', type=int, default=92)
    a = ap.parse_args()

    files = [f for f in glob.glob(os.path.join(a.src, '**', '*'), recursive=True)
             if f.lower().endswith(EXT) and os.path.isfile(f)]
    if not files:
        sys.exit('사진을 못 찾았습니다: ' + a.src)

    files.sort(key=(lambda f: (shot_time(f), natural(os.path.basename(f))))
               if a.order == 'date' else (lambda f: natural(os.path.basename(f))))
    if a.max:
        files = files[:a.max]

    # 흐름 짜기 — 어린 시절 몇 장, 중간 몇 장, 그리고 현재로 돌아온다
    if a.arc and a.n:
        files = pick_arc(files, a.n, [int(x) for x in a.arc.split(':')])
        print('흐름: %s → %d장\n' % (a.arc, len(files)))

    for old in glob.glob(os.path.join(DEST, 'p[0-9][0-9].jpg')):
        os.remove(old)
    os.makedirs(DEST, exist_ok=True)

    names, ars, skipped = [], [], []
    for i, f in enumerate(files, 1):
        try:
            with Image.open(f) as im:
                im = ImageOps.exif_transpose(im).convert('RGB')
                w, h = im.size
                if max(w, h) > a.long:
                    k = a.long / max(w, h)
                    im = im.resize((max(1, round(w*k)), max(1, round(h*k))), Image.LANCZOS)
                name = 'p%02d.jpg' % i
                im.save(os.path.join(DEST, name), 'JPEG', quality=a.quality,
                        subsampling=1, optimize=True)
                names.append(name); ars.append(round(im.size[0]/im.size[1], 4))
                print('%3d  %-44s %dx%d  %s' % (i, os.path.basename(f)[:44], *im.size,
                                                shot_time(f).strftime('%Y-%m-%d')))
        except Exception as e:
            skipped.append((f, str(e)))

    s = io.open(CFG, encoding='utf-8').read()
    m = re.search(r'photos\s*:\s*\[.*?\]', s, re.S)
    if not m:
        sys.exit('config 에서 photos 목록을 못 찾았습니다')
    lst = 'photos: [\n' + ''.join("    'assets/%s',\n" % n for n in names) + '  ]'
    s = s[:m.start()] + lst + s[m.end():]
    # 가로/세로 비율 — 엔진이 가로 사진을 두 장씩 묶거나 레터박스로 다루는 데 쓴다
    ar = 'photoAR: [' + ', '.join('%.3f' % x for x in ars) + ']'
    m2 = re.search(r'photoAR\s*:\s*\[[^\]]*\]', s)
    if m2: s = s[:m2.start()] + ar + s[m2.end():]
    else:  s = s[:m.start()] + ar + ',\n  ' + s[m.start():]
    io.open(CFG, 'w', encoding='utf-8').write(s)

    print('\n넣음 %d 장 → src/birthday/assets/, config 갱신 완료' % len(names))
    if skipped:
        print('건너뜀 %d 장:' % len(skipped))
        for f, e in skipped[:10]:
            print('   ', os.path.basename(f), '—', e)


if __name__ == '__main__':
    main()
