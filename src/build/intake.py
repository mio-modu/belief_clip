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


def shot_time(path):
    """찍은 시각. 없으면 파일 수정시각."""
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
    return datetime.datetime.fromtimestamp(os.path.getmtime(path))


def natural(s):
    return [int(x) if x.isdigit() else x.lower() for x in re.split(r'(\d+)', s)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src')
    ap.add_argument('--order', default='date', choices=('date', 'name'))
    ap.add_argument('--long', type=int, default=1800, help='긴 변 최대 픽셀')
    ap.add_argument('--max', type=int, default=0, help='최대 장수 (0=전부)')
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
