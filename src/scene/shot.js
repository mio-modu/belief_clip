const {chromium}=require('playwright');
(async()=>{
  const times=process.argv.slice(2).map(Number);
  const b=await chromium.launch({args:['--force-device-scale-factor=1','--hide-scrollbars','--disable-lcd-text']});
  const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
  p.on('pageerror',e=>console.log('[ERR]',e.message));
  await p.goto('file://'+__dirname+'/index.html');
  await p.waitForFunction('window.__ready===true',{timeout:20000});
  for(const t of times){
    await p.evaluate(tt=>window.renderAt(tt),t);
    await p.screenshot({path:`/tmp/claude-0/s/638982585425/scratchpad/shot_${String(t).replace('.','_')}.png`});
    console.log('shot',t);
  }
  await b.close();
})();
