const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args:['--no-sandbox'] });
  const p = await b.newPage({ viewport:{width:1920,height:1080}, deviceScaleFactor:1 });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type()==='error') errs.push('console: '+m.text()); });
  await p.goto('file://' + __dirname + '/index.html');
  await p.waitForFunction(() => window.__ready === true, { timeout: 30000 }).catch(()=>{});
  const info = await p.evaluate(() => window.__pageInfo || null);
  console.log(errs.length ? '오류:\n  ' + errs.join('\n  ') : '오류 없음');
  if (!info) { console.log('준비 실패'); await b.close(); process.exit(1); }
  console.log('\n장   글자   높이/한도      넘침?   쓰이는 구간        장넘김 전 쉼');
  info.forEach(r => console.log(
    `${String(r.page+1).padStart(2)}  ${String(r.glyphs).padStart(5)}  ${String(r.h+'/'+r.cap).padStart(10)}  ${(r.fits?'  OK':'넘침').padStart(6)}   ${String(r.t[0]).padStart(6)} ~ ${String(r.t[1]).padStart(6)}   ${String(r.gapBefore).padStart(5)}초`));
  await b.close();
})();
