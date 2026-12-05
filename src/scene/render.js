const {chromium}=require('playwright');
const path=require('path');
const FPS=30, DUR=181.76, TOTAL=Math.round(DUR*FPS);
const OUT=process.env.OUTDIR||'/tmp/claude-0/s/638982585425/scratchpad/frames_out';
(async()=>{
  const wi=+process.argv[2], wn=+process.argv[3];
  const lo=Math.floor(TOTAL*wi/wn), hi=Math.floor(TOTAL*(wi+1)/wn);
  const b=await chromium.launch({args:['--force-device-scale-factor=1','--hide-scrollbars','--disable-lcd-text','--font-render-hinting=none','--disable-gpu']});
  const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
  p.on('pageerror',e=>console.log('[ERR]',e.message));
  await p.goto('file://'+path.join(__dirname,'index.html'));
  await p.waitForFunction('window.__ready===true',{timeout:30000});
  const t0=Date.now();
  for(let f=lo; f<hi; f++){
    await p.evaluate(t=>window.renderAt(t), f/FPS);
    await p.screenshot({path:`${OUT}/f${String(f).padStart(6,'0')}.jpg`,type:'jpeg',quality:93});
    if((f-lo)%250===0 && f>lo){
      const el=(Date.now()-t0)/1000, done=f-lo, rate=done/el;
      console.log(`w${wi} ${done}/${hi-lo}  ${rate.toFixed(1)} fps  eta ${((hi-lo-done)/rate/60).toFixed(1)}m`);
    }
  }
  await b.close();
  console.log(`w${wi} DONE ${hi-lo} frames in ${((Date.now()-t0)/1000/60).toFixed(1)}m`);
})();
