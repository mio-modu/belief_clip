const {chromium}=require('playwright');
(async()=>{
  const b=await chromium.launch({args:['--force-device-scale-factor=1','--hide-scrollbars']});
  const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
  p.on('console',m=>console.log('[page]',m.text()));
  p.on('pageerror',e=>console.log('[ERR]',e.message));
  await p.goto('file://'+__dirname+'/index.html');
  await p.waitForFunction('window.__ready===true',{timeout:20000});
  console.log(JSON.stringify(await p.evaluate(()=>window.__pageInfo),null,1));
  console.log('sheet content box height limit = 932 - (74+70) =', 932-144);
  await b.close();
})();
