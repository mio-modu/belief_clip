
/* ---------------- 먼지 ---------------- */
const DUSTN = 26, dustEls = [];
(function(){ const d = gid('dust');
  for (let i=0;i<DUSTN;i++){ const e=document.createElement('div'); e.className='mote';
    const sz = 3 + rnd(i*3)*11; e.style.width = e.style.height = sz.toFixed(1)+'px';
    e.style.filter = `blur(${(0.6+rnd(i*7)*2.4).toFixed(2)}px)`; d.appendChild(e); dustEls.push(e); } })();
function drawDust(t, a) {
  for (let i=0;i<DUSTN;i++) {
    const sp = 7 + rnd(i*5)*15, x0 = rnd(i*11)*(W+300)-150, y0 = rnd(i*13)*(H+300)-150;
    const y = ((y0 - t*sp) % (H+300) + (H+300)) % (H+300) - 150;
    const x = x0 + Math.sin(t*(0.09+rnd(i*17)*0.16)+i)*(14+rnd(i*19)*28);
    const tw = 0.30 + 0.70*(0.5+0.5*Math.sin(t*(0.3+rnd(i*23)*0.7)+i*2.1));
    dustEls[i].style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    dustEls[i].style.opacity = (tw*a*(0.14+rnd(i*29)*0.26)).toFixed(3);
  }
}

