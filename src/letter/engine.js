
/* ---------------- 한 프레임 ---------------- */
const black = gid('black');
function renderAt(t) {
  SEEKS = [];

  /* 1) 화면 구성 */
  if (MODE.stage === 'column') {
    drawColumn(t);
    if (t < T_MONT) drawPhotos(t);
  } else {
    drawScenes(t);
  }

  /* 2) 마무리 */
  if (MODE.ending === 'montage') drawEnding(t);
  else if (MODE.ending === 'finale') drawFinale(t);
  drawFx(t);

  /* 3) 글이 나타나는 표면 */
  if (MODE.surface === 'type') drawType(t); else drawPaper(t);

  /* 4) 공기 */
  drawDust(t, (1 - smooth(inv(t, T_LIFT, T_LIFT + 2.4))) * 0.9);
  black.style.opacity = smooth(inv(t, T_BLACK, DUR - 0.2)).toFixed(3);
  if (SEEKS.length) return Promise.all(SEEKS).then(() => {});
}

async function boot() {
  /* 표면에 맞는 글꼴만 받는다 — 자리를 재기 전에 반드시 다 와 있어야 한다 */
  const fonts = MODE.surface === 'type'
    ? [`300 ${LOOK.fontSize}px Sans`, `600 ${LOOK.titleSize}px Sans`, `400 ${LOOK.signSize}px Sans`]
    : [`${LOOK.fontSize}px Pen`, `${LOOK.titleSize}px Pen`, `${LOOK.signSize}px Brush`];
  await Promise.all(fonts.map(f => document.fonts.load(f, '가힣')));
  await document.fonts.ready;

  autoPaginate();
  buildPages();
  measure();
  if (MODE.stage === 'column') buildPhotos(); else buildScenes();
  /* 영상은 다 읽고, 첫 프레임까지 그려 둔 뒤에 렌더를 시작한다 */
  await Promise.all(vidEls.map(v => new Promise(r => {
    if (v.readyState >= 2) return r();
    v.addEventListener('loadeddata', r, {once:true});
    v.addEventListener('error', r, {once:true});
    setTimeout(r, 15000);
  })));
  /* 디코더를 깨운다 — 앞·중간·뒤를 한 번씩 밟아 두면 첫 프레임이 검게 나오지 않는다 */
  const paint = (v, u) => new Promise(r => {
    let f = false; const fin = () => { if (!f) { f = true; r(); } };
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(fin);
    else v.addEventListener('seeked', fin, { once: true });
    v.currentTime = u;
    setTimeout(fin, 6000);
  });
  for (const u of [0.04, 1.2, 3.0, 0.04]) {
    await Promise.all(vidEls.map(v => paint(v, Math.min(u, (v.duration || 7) - 0.05))));
  }
  vidEls.forEach(v => { v._painted = true; v._at = 0.04; });

  window.__pageInfo = PAGES.map((p,i) => ({
    page:i, glyphs:p._chars.length, h:p._h, cap:p._cap, fits:p._fits,
    t:[+p.t0.toFixed(2), +p.t1.toFixed(2)], gapBefore:+(p.gapBefore||0).toFixed(2),
  }));
  window.__PAGES = PAGES;
  window.__shots = (MODE.stage === 'column' ? SHOT : []).map((s,i) => ({
    i, gi:s.gi, half:s.half, lb:s.lb, entry:s.entry, move:s.mname, mood:s.mood.key,
    t:[+s.t0.toFixed(2), +s.t1.toFixed(2)], hold:+(s.tOut-s.tIn).toFixed(2),
    sweep:+s.sweep.toFixed(2),
  }));
  window.__ready = true;
  renderAt(0);
}
window.renderAt = renderAt;
setTimeout(boot, 30);
