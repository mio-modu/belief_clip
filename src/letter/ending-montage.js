
/* ---------------- 엔딩: 몽타주 → 금빛 하트 ---------------- */
(function buildFinText(){
  flEls.forEach((el,i) => {
    el.textContent = END.lines[i] || '';
    el.style.fontSize = (END.lineSize*(i?0.78:1)).toFixed(0)+'px';
    el.style.top = (END.lineY + (i?96:0)) + 'px';
  });
})();

/* 몽타주: 사진이 빠르게 지나가다 마지막 한 장에서 멈춘다 */
const MONT_CUT = [];
function montage(t) {
  const n = phEls.length;
  if (!n || t < T_MONT) return null;
  const span = T_HEART - 1.0 - T_MONT;
  if (span <= 0) return null;
  if (!MONT_CUT.length) {            // 컷이 바뀌는 시각을 미리 적어 둔다
    for (let i = 0; i < n; i++) {
      const q = i / n;
      MONT_CUT.push(T_MONT + span * (1 - Math.pow(1 - q, 1/3)));
    }
  }
  const p = cl((t - T_MONT)/span, 0, 1);
  // 처음엔 빠르게, 끝으로 갈수록 느리게 (easeOut 누적)
  const prog = easeOut(p) * n;
  return Math.min(n-1, Math.floor(prog));
}
function drawEnding(t) {
  const veil = smooth(inv(t, T_LIFT+0.2, T_LIFT+2.0));
  gid('endveil').style.opacity = (veil * smooth(inv(t, T_HEART-3.4, T_HEART))).toFixed(3);

  const mi = montage(t);
  if (mi != null) {
    const fadeOut = 1 - smooth(inv(t, T_HEART-3.0, T_HEART-0.6));
    /* 몽타주 동안은 반쪽 칸·와이프를 모두 풀고 화면 전체를 쓴다 */
    for (let i = 0; i < phEls.length; i++) {
      const on = (i === mi) ? 1 : 0;
      const e = phEls[i];
      e.ph.style.opacity = (on*fadeOut).toFixed(3);
      e.ph.style.visibility = on*fadeOut > 0.004 ? 'visible' : 'hidden';
      bdEls[i].style.visibility = 'hidden';
      e.lk.style.opacity = '0';
      if (!on) continue;
      e.ph.style.top = '0'; e.ph.style.height = '100%';
      e.ph.style.webkitMaskImage = 'none'; e.ph.style.maskImage = 'none';
      e.ph.style.borderTop = 'none';
      /* 컷마다 들어오는 순간 살짝 튀었다가 가라앉는다 — 필름 몽타주의 호흡 */
      const cutIn = inv(t, MONT_CUT[i] || T_MONT, (MONT_CUT[i] || T_MONT) + 0.45);
      e.ph.style.transform = `scale(${(1 + (1-easeOut(cutIn))*0.045).toFixed(4)})`;
      const u = (t - (MONT_CUT[i] || T_MONT));
      const dir = i % 2 ? -1 : 1;
      e.im.style.transform =
        `translate3d(${(dir*u*2.4).toFixed(1)}px,${(-u*1.8).toFixed(1)}px,0) scale(${(1.05 + u*0.035).toFixed(4)})`;
      e.im.style.filter = `brightness(${(1.04 + (1-easeOut(cutIn))*0.22).toFixed(3)}) saturate(1.1) contrast(1.02)`;
    }
    gid('pcflash').style.opacity = (0.34 * (1 - inv(t, MONT_CUT[mi] || T_MONT, (MONT_CUT[mi] || T_MONT) + 0.30))).toFixed(3);
    gid('pcgrain').style.opacity = '0.04';
  }

  const win = [[T_HEART-1.2, T_HEART+0.6, DUR-4.4, DUR-3.0],
               [T_HEART+0.9, T_HEART+2.4, DUR-4.0, DUR-2.6]];
  flEls.forEach((el,i) => {
    if (!END.lines[i]) { el.style.opacity = '0'; return; }
    const w = win[i];
    const a = smooth(inv(t,w[0],w[1])) * (1 - smooth(inv(t,w[2],w[3])));
    el.style.opacity = a.toFixed(3);
    el.style.transform = `translateY(${((1-smooth(inv(t,w[0],w[1])))*24).toFixed(1)}px)`;
  });
}
