/* 구글 포토 '공유 앨범' 링크에서 사진을 통째로 내려받는다.
 *
 *   node src/build/gphotos.js <공유앨범 링크> <받을 폴더> [--max 600] [--size 2560]
 *
 * 앨범은 '링크가 있는 사람은 누구나 볼 수 있음' 으로 공유돼 있어야 한다.
 * 브라우저로 앨범을 열어 끝까지 스크롤한 뒤 사진 주소를 모아 원본에 가까운
 * 크기로 받는다. 받은 폴더를 그대로 pick.py 에 넣으면 된다.
 */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
const SIZE_RE = /=[swh]\d+[^/?#]*$/;

const argv = process.argv.slice(2);
const url = argv[0], outdir = argv[1];
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : Number(argv[i + 1]); };
const MAX = opt('max', 600), SIZE = opt('size', 2560);
if (!url || !outdir) { console.error('사용법: node src/build/gphotos.js <링크> <폴더> [--max N] [--size N]'); process.exit(1); }
if (!/photos\.(app\.goo\.gl|google\.com)/.test(url)) { console.error('구글 포토 공유 링크가 아닙니다.'); process.exit(1); }

(async () => {
  const t0 = Date.now();
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, userAgent: UA });
  console.log('앨범 여는 중 …');
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(4500);
  console.log('  제목:', (await page.title()).slice(0, 70));

  const found = new Map();
  const harvest = async () => {
    const urls = await page.$$eval('img', els => els.map(e => e.currentSrc || e.src || ''));
    for (const u of urls) {
      if (!u.includes('googleusercontent.com')) continue;
      if (u.includes('/a/') || u.includes('/a-/')) continue;      // 프로필 사진
      const key = u.replace(SIZE_RE, '');
      if (key.length < 60) continue;                               // 아이콘류
      if (!found.has(key)) found.set(key, u);
    }
  };
  await harvest();
  let stale = 0, last = -1;
  while (found.size < MAX && stale < 8) {
    await page.mouse.wheel(0, 2600);
    await page.waitForTimeout(950);
    await harvest();
    if (found.size === last) stale++; else { stale = 0; last = found.size; }
    process.stdout.write(`  모은 사진 ${found.size}장\r`);
  }
  console.log(`  모은 사진 ${found.size}장          `);
  await browser.close();

  const keys = [...found.keys()];
  if (!keys.length) {
    console.error('사진을 못 찾았습니다. 앨범이 "링크가 있는 사람은 누구나" 로 공유됐는지 확인해주세요.');
    process.exit(2);
  }

  fs.mkdirSync(outdir, { recursive: true });
  let ok = 0, fail = 0, done = 0;
  const grab = async (key, i) => {
    for (const suffix of [`=w${SIZE}-h${SIZE}-no`, '=d']) {
      try {
        const r = await fetch(key + suffix, { headers: { 'User-Agent': UA } });
        if (!r.ok) continue;
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length < 20000) continue;
        const ct = r.headers.get('content-type') || '';
        const ext = ct.includes('png') ? '.png' : (ct.includes('hei') ? '.heic' : '.jpg');
        fs.writeFileSync(path.join(outdir, String(i).padStart(4, '0') + ext), buf);
        return true;
      } catch (_) { /* 다음 방식으로 */ }
    }
    return false;
  };
  const queue = keys.map((k, i) => [k, i + 1]);
  const worker = async () => {
    while (queue.length) {
      const [k, i] = queue.shift();
      (await grab(k, i)) ? ok++ : fail++;
      done++;
      process.stdout.write(`  받는 중 ${ok}장 (실패 ${fail})\r`);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  console.log(`  받는 중 ${ok}장 (실패 ${fail})        `);
  console.log(`\n${ok}장 저장 → ${outdir}   (${((Date.now()-t0)/1000).toFixed(0)}초)`);
})();
