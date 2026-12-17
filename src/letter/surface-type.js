/* ---------------- 커서 타이핑 (surface: type) ----------------
   편지지도 연필도 없다. 나레이션이 흐르는 동안 글이 화면에 찍히고,
   그 뒤를 네모난 커서가 따라간다.

   손글씨와 다른 점 셋
     · 글자는 쓸리지 않는다 — 탁 하고 찍힌다
     · 커서는 글자를 찍는 동안 깜빡이지 않는다. 말이 쉬어야 깜빡인다
     · 장을 넘기지 않는다 — 지난 글이 위로 흘러 올라간다            */
const caretEl = gid('caret');
const TYPE_POP = 0.085;            // 글자 하나가 나타나는 데 걸리는 시간
const typeState = new Map();

/* 지난 장은 위로 흘려보낸다 */
function typeSheetState(pi, t) {
  const pg = PAGES[pi], prev = PAGES[pi-1], next = PAGES[pi+1];
  let o = 1, y = 0, blur = 0;
  if (pi === 0) {
    const p = easeOut(inv(t, 0.2, Math.max(0.9, PACE.intro)));
    o = smooth(p); y = lerp(16, 0, p);
  } else {
    const a = Math.max(prev.t1 + 0.05, pg.t0 - 0.55);
    const p = easeOut(inv(t, a, pg.t0));
    o = smooth(p); y = lerp(22, 0, p);
  }
  if (next) {
    const b = Math.max(pg.t1 + 0.05, next.t0 - 0.85);
    const p = easeIO(inv(t, b, b + 0.85));
    o *= 1 - smooth(p); y -= p * 74; blur = p * 3.2;
  }
  if (pi === PAGES.length - 1 && t > T_LIFT) {
    const p = easeIO(inv(t, T_LIFT, T_LIFT + 1.4));
    o *= 1 - p; y -= p * 46; blur = Math.max(blur, p * 5.5);
  }
  return { o, y, blur };
}

/* 글자는 찍힌다 — 쓸림 없이, 아주 짧게 */
function drawCharsType(t) {
  for (let i = 0; i < allChars.length; i++) {
    const c = allChars[i];
    if (c.t0 == null) continue;
    const prev = typeState.get(c.el) || 0;
    if (t < c.t0) { if (prev !== 0) { c.el.style.cssText = 'opacity:0'; typeState.set(c.el, 0); } continue; }
    const p = cl((t - c.t0) / TYPE_POP, 0, 1);
    if (p >= 1) {
      if (prev !== 2) { c.el.style.cssText = 'opacity:1;transform:none;filter:none'; typeState.set(c.el, 2); }
      continue;
    }
    c.el.style.cssText =
      `opacity:${p.toFixed(3)};transform:translateY(${((1-p)*2.6).toFixed(2)}px) scale(${(0.955+p*0.045).toFixed(3)})`;
    typeState.set(c.el, 1);
  }
}

/* 커서 — 마지막으로 찍힌 글자 뒤에 선다 */
function caretState(t) {
  let b = null;
  for (const k of BLOCKS) if (k._chars && k._chars.length && t >= k.at - 0.3 && t <= k.wEnd + 0.6) { b = k; break; }
  if (!b) return { show: 0 };
  const cs = b._chars;
  let idx = -1;
  for (let i = 0; i < cs.length; i++) { if (t >= cs[i].t0) idx = i; else break; }

  let x, base, typing = false;
  if (idx < 0) { x = cs[0].x; base = cs[0].base; }
  else {
    const c = cs[idx], nx = cs[idx + 1];
    const after = c.t0 + TYPE_POP;
    if (t < after) { x = c.x + c.w; base = c.base; typing = true; }
    else if (!nx) { x = c.x + c.w; base = c.base; }
    else if (nx.line === c.line) {
      x = c.x + c.w; base = c.base;
      typing = (nx.t0 - t) < 0.14;          // 다음 글자가 코앞이면 쉬는 게 아니다
    } else {
      /* 줄이 바뀐다 — 다 쓴 줄 끝에 잠깐 머물다 다음 줄 머리로 옮겨 간다 */
      const q = cl((t - after) / Math.max(nx.t0 - after, 1e-3), 0, 1);
      if (q > 0.42) { x = nx.x; base = nx.base; } else { x = c.x + c.w; base = c.base; }
    }
  }
  /* 찍는 동안은 켜 둔다. 말이 쉬는 동안에만 깜빡인다 */
  const blink = typing ? 1 : (Math.floor(t * 1.85) % 2 ? 0.07 : 1);
  let show = smooth(inv(t, b.at - 0.3, b.at - 0.02)) * (1 - smooth(inv(t, b.wEnd + 0.2, b.wEnd + 0.6)));
  if (t > T_LIFT) show *= 1 - smooth(inv(t, T_LIFT - 0.4, T_LIFT + 0.4));
  return { show: show * blink, x, base };
}

/* 타이핑 표면 한 프레임 */
function drawType(t) {
  for (let pi = 0; pi < pageEls.length; pi++) {
    const st = typeSheetState(pi, t), el = pageEls[pi];
    el.style.opacity = st.o.toFixed(3);
    el.style.transform = `translate3d(0,${st.y.toFixed(2)}px,0)`;
    el.style.filter = st.blur > 0.05 ? `blur(${st.blur.toFixed(2)}px)` : 'none';
    el.style.visibility = st.o < 0.004 ? 'hidden' : 'visible';
  }
  drawCharsType(t);

  const cs = caretState(t);
  if (!cs.show || cs.show < 0.004) caretEl.style.opacity = '0';
  else {
    caretEl.style.opacity = cs.show.toFixed(3);
    caretEl.style.transform = `translate3d(${cs.x.toFixed(2)}px,${cs.base.toFixed(2)}px,0)`;
  }
}
