// node src/birthday/shot.js <출력폴더> <초> [초...]
const { chromium } = require('playwright');
(async () => {
  const [out, ...ts] = process.argv.slice(2);
  const b = await chromium.launch({ args:['--no-sandbox'] });
  const p = await b.newPage({ viewport:{width:1920,height:1080}, deviceScaleFactor:1 });
  await p.goto('file://' + __dirname + '/index.html');
  await p.waitForFunction(() => window.__ready === true, { timeout: 30000 });
  for (const t of ts) {
    await p.evaluate(x => window.renderAt(x), Number(t));
    await p.waitForTimeout(90);
    await p.screenshot({ path: `${out}/t${t}.jpg`, type:'jpeg', quality:92 });
  }
  await b.close();
  console.log('찍음:', ts.join(', '));
})();
