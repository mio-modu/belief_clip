/* 프레임 렌더러 — node render.js <worker번호> <전체worker수> [출력폴더]
   브라우저를 띄워 window.renderAt(t) 로 시간을 직접 지정하고 한 장씩 저장한다.
   worker 들은 서로 겹치지 않는 구간만 맡으므로 몇 개를 띄워도 결과가 같다. */
const { chromium } = require('playwright');
const path = require('path');
const FPS = 30;

(async () => {
  const wi = parseInt(process.argv[2] || '0', 10);
  const wn = parseInt(process.argv[3] || '1', 10);
  const OUT = process.argv[4] || path.join(__dirname, '../../frames_bd');
  const CFG = process.env.LETTER_CFG || 'birthday';

  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.join(__dirname, 'index.html') + '?c=' + CFG);
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });

  const DUR = await p.evaluate(() => window.LETTER.duration);
  const TOTAL = Math.round(DUR * FPS);
  const lo = Math.floor(TOTAL * wi / wn), hi = Math.floor(TOTAL * (wi + 1) / wn);

  for (let f = lo; f < hi; f++) {
    await p.evaluate(t => window.renderAt(t), f / FPS);
    await p.screenshot({ path: `${OUT}/f${String(f).padStart(6, '0')}.jpg`, type: 'jpeg', quality: 93 });
    if ((f - lo) % 200 === 0) console.log(`w${wi}  ${f - lo}/${hi - lo}`);
  }
  await b.close();
  console.log(`w${wi} done ${lo}..${hi - 1}`);
})();
