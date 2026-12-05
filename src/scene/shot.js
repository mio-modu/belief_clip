/* 미리보기 — node shot.js 12 48 75   (초 단위, 원하는 만큼)
   렌더 전에 몇 장만 뽑아 눈으로 확인할 때 쓴다. */
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const ts = process.argv.slice(2).map(Number);
  const OUT = path.join(__dirname, '../../preview');
  require('fs').mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.join(__dirname, 'index.html'));
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  for (const t of ts) {
    await p.evaluate(x => window.renderAt(x), t);
    await p.screenshot({ path: `${OUT}/t${String(t).replace('.', '_')}.png` });
    console.log('preview', t, 's');
  }
  await b.close();
})();
