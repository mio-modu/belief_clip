/* ---------------- 배경 그림판 (stage: plate) ----------------
   사진 기둥 대신, 편지지 뒤에 큰 그림 한 장이 깔린다.
   장이 넘어갈 때 그림도 함께 바뀌고, 그 사이 느린 카메라가 한 번 흐른다.
   (멘토 편지 영상이 쓰던 방식)                                      */
const bgEls = [], KB = [];
const PLATE_FADE = 1.8;           // 그림이 바뀌는 데 걸리는 시간

function buildScenes() {
  const stage = gid('scenes');
  if (!stage) return;
  stage.innerHTML = '';
  const srcs = CFG.scenes && CFG.scenes.length ? CFG.scenes : [];
  for (let i = 0; i < PAGES.length; i++) {
    const d = document.createElement('div');
    d.className = 'bg';
    const src = srcs.length ? srcs[Math.min(i, srcs.length - 1)] : null;
    if (src) d.style.backgroundImage = `url('${src}')`;
    stage.appendChild(d); bgEls.push(d);
    /* 장면마다 느린 카메라 이동 한 번 — 방향을 번갈아 준다 */
    const t0  = i === 0 ? 0 : PAGES[i-1].t1;
    const end = PAGES[i].t1;
    const dir = i % 2 === 0 ? 1 : -1, inward = i % 2 === 0;
    KB.push({ t0, len: Math.max(end - t0, 8),
      s0: inward ? 1.005 : 1.080, s1: inward ? 1.085 : 1.005,
      x0: 0, x1: -dir * 15, y0: dir * 6, y1: -dir * 9 });
  }
}

function drawScenes(t) {
  for (let i = 0; i < bgEls.length; i++) {
    const pg = PAGES[i], prev = PAGES[i-1], next = PAGES[i+1];
    let o = 1;
    /* 앞 장의 글이 다 흐려진 뒤에 드러나고, 다음 장이 오기 전에 물러난다 */
    if (prev) { const a = prev.t1 + 0.1; o *= smooth(inv(t, a, a + PLATE_FADE)); }
    if (next) { const b = pg.t1 + 0.1;   o *= 1 - smooth(inv(t, b, b + PLATE_FADE)); }
    if (!next && t > T_LIFT) o *= 1 - smooth(inv(t, T_LIFT + 0.6, T_LIFT + 2.6));
    bgEls[i].style.opacity = o.toFixed(3);
    if (o < 0.004) { bgEls[i].style.visibility = 'hidden'; continue; }
    bgEls[i].style.visibility = 'visible';
    const c = KB[i], p = cl((t - c.t0) / c.len, 0, 1.4);
    bgEls[i].style.transform =
      `translate3d(${lerp(c.x0,c.x1,p).toFixed(1)}px,${lerp(c.y0,c.y1,p).toFixed(1)}px,0)` +
      ` scale(${lerp(c.s0,c.s1,p).toFixed(4)})`;
  }
}
