/* ---------------- 편지지 놓임 ----------------
   말과 말 사이가 1~2초뿐이라 편지지를 통째로 넘기지 않는다.
   종이는 그 자리에 있고, 쓴 글이 위로 흐려지며 다음 장이 배어 나온다. */
const TURN_OUT = 0.55, TURN_IN = 0.75;
function sheetState(pi, t) {
  const pg = PAGES[pi];
  const prev = PAGES[pi-1], next = PAGES[pi+1];
  let o = 1, y = 0, blur = 0;

  if (pi === 0) {
    const p = easeOut(inv(t, 0.2, Math.max(1.0, PACE.intro)));
    o = smooth(p); y = lerp(26, 0, p); blur = lerp(5, 0, cl(p*1.4,0,1));
  } else {
    const a = Math.max(prev.t1 + 0.1, pg.t0 - TURN_IN);
    const p = easeOut(inv(t, a, pg.t0));
    o = smooth(p); y = lerp(30, 0, p); blur = lerp(4.5, 0, cl(p*1.4,0,1));
  }
  if (next) {
    const b = Math.max(pg.t1 + 0.1, next.t0 - TURN_IN - TURN_OUT);
    const p = easeIn(inv(t, b, b + TURN_OUT));
    o *= 1 - smooth(p); y -= p*34; blur = Math.max(blur, p*7);
  }
  if (pi === PAGES.length-1 && t > T_LIFT) {
    const p = easeIO(inv(t, T_LIFT, T_LIFT + 1.6));
    o *= 1-p; y = lerp(y, -26, p); blur = Math.max(blur, p*9);
  }
  return { o, y, blur };
}

/* ---------------- 연필 ---------------- */
function pencilState(t) {
  let b = null;
  for (const k of BLOCKS) if (k._chars && t >= k.at - 0.45 && t <= k.wEnd + 0.7) { b = k; break; }
  if (!b) return { show:0 };
  const cs = b._chars;
  let idx = -1;
  for (let i=0;i<cs.length;i++){ if (t >= cs[i].t0) idx = i; else break; }

  let px, py, lift = 0, tilt = 0;
  if (idx < 0) {
    const c = cs[0], p = easeOut(inv(t, c.t0-0.45, c.t0));
    px = lerp(c.x-140, c.x, p); py = lerp(c.base-70, c.base, p); lift = 1-p;
  } else {
    const c = cs[idx], nx = cs[idx+1], ts = t - c.t0;
    if (ts <= c.dur) {
      const p = ts / c.dur;
      px = c.x + c.w * cl(p*1.18, 0, 1);
      py = c.base - Math.abs(Math.sin(p*Math.PI*c.sub)) * c.h * 0.21;
      px += Math.sin(p*Math.PI*c.sub*2 + idx) * 2.2;
      tilt = Math.sin(p*Math.PI*c.sub) * 4.5;
    } else {
      const q = smooth(cl((ts - c.dur)/Math.max(c.t1-c.t0-c.dur, 1e-4), 0, 1));
      const ex = c.x + c.w, ey = c.base;
      if (!nx) { px = ex + q*46; py = ey - q*54; lift = q; }
      else if (nx.line !== c.line) {
        px = lerp(ex, nx.x, q);
        py = lerp(ey, nx.base, q) - Math.sin(q*Math.PI)*44;
        lift = Math.sin(q*Math.PI)*0.95; tilt = -Math.sin(q*Math.PI)*10;
      } else {
        px = lerp(ex, nx.x, q);
        py = lerp(ey, nx.base, q) - Math.sin(q*Math.PI)*7;
        lift = Math.sin(q*Math.PI)*0.26;
      }
    }
  }
  const jit = (rnd(idx*31)-0.5)*1.7*(1-lift);
  const rot = 30 + tilt + Math.sin(idx*0.9)*2.4 + lift*7;
  let show = smooth(inv(t, b.at-0.45, b.at-0.05)) * (1 - smooth(inv(t, b.wEnd+0.25, b.wEnd+0.7)));
  if (t > T_LIFT) show *= 1 - smooth(inv(t, T_LIFT-0.4, T_LIFT+0.5));
  return { show, x:px+jit, y:py, rot, lift };
}

/* ---------------- 글자 드러내기 ---------------- */
const charState = new Map();
function drawChars(t) {
  for (let i = 0; i < allChars.length; i++) {
    const c = allChars[i];
    if (c.t0 == null) continue;
    const prev = charState.get(c.el) || 0;
    if (t < c.t0) { if (prev !== 0) { c.el.style.cssText = 'opacity:0'; charState.set(c.el,0); } continue; }
    const p = cl((t-c.t0)/c.dur, 0, 1);
    if (p >= 1) {
      if (prev !== 2) { c.el.style.cssText = 'opacity:1;clip-path:none;filter:none;transform:none'; charState.set(c.el,2); }
      continue;
    }
    const sweep = (1 - cl(p*1.18,0,1))*100;
    c.el.style.cssText =
      `opacity:${cl(p*1.8,0,1).toFixed(3)};` +
      `clip-path:inset(-18% ${sweep.toFixed(1)}% -18% -8%);` +
      `filter:blur(${((1-p)*1.0).toFixed(2)}px);` +
      `transform:translateY(${((1-p)*1.4).toFixed(2)}px)`;
    charState.set(c.el, 1);
  }
}

/* 손글씨 표면 한 프레임 — 편지지를 놓고, 글자를 드러내고, 연필을 얹는다 */
function drawPaper(t) {
  for (let pi = 0; pi < pageEls.length; pi++) {
    const st = sheetState(pi, t), el = pageEls[pi];
    el.style.opacity = st.o.toFixed(3);
    el.style.transform = `translate3d(0,${st.y.toFixed(2)}px,0)`;
    el.style.filter = SHADOW + (st.blur > 0.05 ? ` blur(${st.blur.toFixed(2)}px)` : '');
    el.style.visibility = st.o < 0.004 ? 'hidden' : 'visible';
  }
  drawChars(t);

  const ps = pencilState(t);
  if (!ps.show || ps.show < 0.004) pencil.style.opacity = '0';
  else {
    pencil.style.opacity = ps.show.toFixed(3);
    pencil.style.transform =
      `translate3d(${ps.x.toFixed(2)}px,${ps.y.toFixed(2)}px,0) rotate(${ps.rot.toFixed(2)}deg) scale(${(LOOK.penScale+ps.lift*0.05).toFixed(4)})`;
    pencil.style.setProperty('--lift', ps.lift.toFixed(3));
  }
}
