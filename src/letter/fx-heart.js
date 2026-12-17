
/* ---------------- 금빛 하트 ---------------- */
const NP = 6200, PTS = [];
(function buildHeart(){
  let n = 0, i = 0;
  while (n < NP && i < NP*220) {
    const x = (rnd(i*2.1)*2.9 - 1.45), y = (rnd(i*3.7)*2.6 - 1.25); i++;
    const a = x*x + y*y - 1;
    if (a*a*a - x*x*y*y*y > 0) continue;
    const SC = 268;
    PTS.push({ hx: W/2 + x*SC, hy: H/2 - y*SC - 30,
      r: 0.8 + Math.pow(rnd(i*5.3),1.7)*2.9, hot: rnd(i*7.1),
      dly: Math.pow(rnd(i*11.3),0.75)*3.4,
      vx: (rnd(i*13.9)-0.5)*168, vy: -36 - rnd(i*17.3)*120,
      sw: (rnd(i*19.7)-0.5)*2.2, ph: rnd(i*23.1)*6.28, gi: rnd(i*29.3) });
    n++;
  }
})();
const SP = document.createElement('canvas'); SP.width = SP.height = 64;
(function(){ const c = SP.getContext('2d');
  const g = c.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,   'rgba(255,252,236,1)');
  g.addColorStop(0.18,'rgba(255,230,160,0.95)');
  g.addColorStop(0.45,'rgba(249,214,134,0.52)');
  g.addColorStop(0.75,'rgba(222,178,86,0.15)');
  g.addColorStop(1,   'rgba(190,130,30,0)');
  c.fillStyle = g; c.fillRect(0,0,64,64); })();

function drawHeart(t) {
  const gather = smooth(inv(t, T_HEART-2.6, T_HEART+0.9));
  const fade = 1 - smooth(inv(t, T_BLACK-0.6, T_BLACK+2.2));
  if (fade <= 0.001) return;
  const halo = gather * (1 - smooth(inv(t, T_SAND+1.2, T_SAND+4.5))) * fade;
  if (halo > 0.01) {
    const g = fxc.createRadialGradient(W/2, H/2-22, 20, W/2, H/2-22, 470);
    g.addColorStop(0, `rgba(255,214,128,${(0.26*halo).toFixed(3)})`);
    g.addColorStop(0.5, `rgba(226,166,66,${(0.10*halo).toFixed(3)})`);
    g.addColorStop(1, 'rgba(180,120,30,0)');
    fxc.fillStyle = g; fxc.fillRect(0,0,W,H);
  }
  fxc.globalCompositeOperation = 'lighter';
  for (let i = 0; i < PTS.length; i++) {
    const p = PTS[i];
    const gin = cl((gather - p.gi*0.55)/0.45, 0, 1);
    if (gin <= 0) continue;
    let x = p.hx, y = p.hy, a = gin*fade, sz = p.r;
    const age = t - (T_SAND + p.dly);
    if (age > 0) {
      const u = age;
      x += p.vx*u + Math.sin(u*1.5 + p.ph)*40*u*p.sw;
      y += p.vy*u + 15*u*u;
      sz = p.r*(1 + u*0.42);
      a *= Math.exp(-u*0.74);
    } else {
      const b = Math.sin(t*1.9 + p.ph);
      x += b*1.4; y += Math.cos(t*1.5 + p.ph)*1.4;
      a *= 0.70 + 0.30*(0.5+0.5*b);
    }
    if (a <= 0.004) continue;
    const d = sz*(2.5 + p.hot*2.0);
    fxc.globalAlpha = cl(a*(0.22 + p.hot*0.52), 0, 1);
    fxc.drawImage(SP, x-d, y-d, d*2, d*2);
  }
  fxc.globalAlpha = 1;
  fxc.globalCompositeOperation = 'source-over';
}
function drawFx(t) {
  const live = t >= T_HEART - 2.8 && t <= DUR;
  if (!live) { if (fx.dataset.on === '1') { fxc.clearRect(0,0,W,H); fx.dataset.on='0'; } return; }
  fx.dataset.on = '1';
  fxc.clearRect(0,0,W,H);
  drawHeart(t);
}
