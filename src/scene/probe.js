/* 점검 — node probe.js
   페이지가 몇 장으로 나뉘었는지, 글이 편지지를 넘치지 않는지,
   페이지마다 초당 몇 글자를 쓰는지 보여준다. 글을 고친 뒤 꼭 한 번 돌려본다. */
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.join(__dirname, 'index.html'));
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const info = await p.evaluate(() => window.__pageInfo);
  const dur  = await p.evaluate(() => window.LETTER.duration);
  console.log(`\n길이 ${dur}초 · 페이지 ${info.length}장\n`);
  console.log('페이지  줄   글자  높이/여유   넘침   쓰는구간(초)        초당글자');
  for (const i of info) {
    console.log(
      `  ${i.page + 1}    ${String(i.lines).padStart(2)}   ${String(i.glyphs).padStart(4)}` +
      `   ${String(i.h).padStart(4)}/${String(i.cap).padStart(4)}` +
      `   ${i.fits ? ' OK ' : '넘침!'}` +
      `   ${String(i.write[0]).padStart(6)} ~ ${String(i.write[1]).padStart(6)}` +
      `   ${String(i.rate).padStart(5)}`);
  }
  const bad = info.filter(i => !i.fits);
  const fast = info.filter(i => i.rate > 8);
  console.log('');
  if (bad.length)  console.log(`⚠ ${bad.map(i=>i.page+1).join(', ')}쪽이 편지지를 넘칩니다. 문장을 줄이거나 look.fontSize 를 낮추세요.`);
  if (fast.length) console.log(`⚠ ${fast.map(i=>i.page+1).join(', ')}쪽이 너무 빠릅니다(초당 8자 초과). 글을 줄이거나 음악을 길게 하세요.`);
  if (!bad.length && !fast.length) console.log('✓ 이상 없습니다. 바로 렌더해도 됩니다.');
  await b.close();
})();
