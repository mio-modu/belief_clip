/* ============================================================
   생일 편지 영상 엔진 — 두 축
     왼쪽: 편지지에 글씨가 쓰인다
     오른쪽: 사진이 천천히 흘러간다

   모든 화면 상태는 시간 t(초)의 순수 함수입니다. CSS 트랜지션을 쓰지
   않으므로 몇 번을 렌더해도 똑같은 프레임이 나옵니다.

   멘토 영상 엔진과 가장 다른 점: 글씨 속도를 글자 수로 정하지 않고,
   아빠가 그 말을 하는 시각(config 의 at~end)에 맞춥니다.
   ============================================================ */

const CFG = window.LETTER;
const DUR = CFG.duration;
const W = 1920, H = 1080;

const LOOK = Object.assign({
  letterW: 1000,
  lineHeight: 86, fontSize: 54, titleSize: 64, signSize: 62, ink: '#231c11',
  sheetW: 900, sheetH: 952, sheetX: 50, sheetY: 64,
  padX: 52, padY: 48, paraGap: 54, signGap: 110, penScale: 0.80,
}, CFG.look || {});
const LH = LOOK.lineHeight;
const END = Object.assign({ lines: [], lineSize: 92, lineY: 846 }, CFG.ending || {});
const PACE = Object.assign({ intro: 1.8, ending: 30 }, CFG.pace || {});

const SHADOW = 'drop-shadow(0 3px 5px rgba(30,20,12,.26)) drop-shadow(0 28px 54px rgba(14,8,3,.50))';

const VOICE_END = CFG.voiceEnd || DUR - PACE.ending;
let T_LIFT, T_OPEN, T_MONT, T_HEART, T_SAND, T_BLACK;

/* ---------------- easing ---------------- */
const cl = (v,a,b) => v<a?a:v>b?b:v;
const inv = (t,a,b) => cl((t-a)/(b-a), 0, 1);
const easeOut = p => 1 - Math.pow(1-p, 3);
const easeIn  = p => p*p*p;
const easeIO  = p => p<.5 ? 4*p*p*p : 1 - Math.pow(-2*p+2, 3)/2;
const smooth  = p => p*p*(3-2*p);
const lerp = (a,b,p) => a + (b-a)*p;
function rnd(i){ const x = Math.sin(i*127.1 + i*i*0.013 + 11.7)*43758.5453; return x - Math.floor(x); }
const gid = i => document.getElementById(i);

/* ---------------- 설정값을 화면에 반영 ---------------- */
(function applyLook(){
  const r = document.documentElement.style;
  const pcL = LOOK.letterW, pcW = W - LOOK.letterW;
  r.setProperty('--lh', LH+'px');
  r.setProperty('--fs', LOOK.fontSize+'px');
  r.setProperty('--fsT', LOOK.titleSize+'px');
  r.setProperty('--fsS', LOOK.signSize+'px');
  r.setProperty('--ink', LOOK.ink);
  r.setProperty('--shW', LOOK.sheetW+'px');
  r.setProperty('--shH', LOOK.sheetH+'px');
  r.setProperty('--shX', LOOK.sheetX+'px');
  r.setProperty('--shY', LOOK.sheetY+'px');
  r.setProperty('--padX', LOOK.padX+'px');
  r.setProperty('--padY', LOOK.padY+'px');
  r.setProperty('--ruleX', (LOOK.padX-4)+'px');
  r.setProperty('--gapP', LOOK.paraGap+'px');
  r.setProperty('--gapS', LOOK.signGap+'px');
  r.setProperty('--pcL', pcL+'px');
  r.setProperty('--pcW', pcW+'px');
  r.setProperty('--bdW', (pcL+60)+'px');
  if (CFG.title) document.title = CFG.title;
})();

/* ---------------- 글 덩이 ----------------
   제목 → 아빠가 말한 문단들 → 서명.
   각 덩이는 at~end 사이에 쓰인다. 다음 덩이가 시작하기 전까지 여유가
   있으면 그만큼 늦게까지 써도 된다 (말의 쉼을 손이 따라잡는 시간). */
const BLOCKS = [];
if (CFG.title) BLOCKS.push({ t:'title', lines:[CFG.title], at:0, end:PACE.intro });
(CFG.blocks || []).forEach(b => BLOCKS.push({
  t: b.sign ? 'p' : 'p', lines: b.lines, at: b.at, end: b.end,
}));
if (CFG.signature) {
  const last = BLOCKS[BLOCKS.length-1];
  BLOCKS.push({ t:'sign', lines:[CFG.signature], at:last.end+0.2, end:last.end+2.2 });
}
/* 쓰는 끝시각: 다음 덩이가 시작하기 0.15초 전까지 늘린다 */
for (let i = 0; i < BLOCKS.length; i++) {
  const nx = BLOCKS[i+1];
  BLOCKS[i].wEnd = nx ? Math.max(BLOCKS[i].end, Math.min(BLOCKS[i].end + 2.2, nx.at - 0.15))
                      : BLOCKS[i].end;
}

/* 마지막 글자까지 쓰고 난 뒤에야 편지지가 물러난다 */
(function schedule(){
  const lastEnd = BLOCKS[BLOCKS.length-1].wEnd;
  T_LIFT  = Math.max(VOICE_END, lastEnd) + 0.9;
  T_OPEN  = T_LIFT + 1.0;
  T_MONT  = T_OPEN + 1.4;
  T_HEART = Math.max(T_MONT + 8.0, DUR - 13.0);
  T_SAND  = T_HEART + 4.0;
  T_BLACK = Math.min(DUR - 2.6, T_SAND + 4.6);
})();

const sheetWrap = gid('sheetwrap');
const pencil = gid('pencil');
let PAGES = [], pageEls = [], allChars = [];

/* ---- 페이지 나누기 --------------------------------------------------
   편지지에 실제로 그려 높이를 재고, 넘치기 직전에 장을 넘긴다.
   단 장은 말과 말 사이가 가장 넓은 자리에서만 넘긴다.          */
function autoPaginate() {
  const probe = document.createElement('div');
  probe.className = 'sheet';
  probe.style.cssText = 'visibility:hidden;opacity:0';
  probe.innerHTML = '<div class="rule"></div><div class="tex"></div>';
  const content = document.createElement('div');
  content.className = 'content';
  probe.appendChild(content);
  sheetWrap.appendChild(probe);
  BLOCKS.forEach(b => {
    const d = document.createElement('div');
    d.className = 'blk ' + b.t;
    b.lines.forEach(t => { const l = document.createElement('div'); l.className='sent'; l.textContent=t; d.appendChild(l); });
    content.appendChild(d);
  });
  const cap = content.clientHeight;
  const hs = [...content.children].map(k => {
    const cs = getComputedStyle(k);
    return k.offsetHeight + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom);
  });
  sheetWrap.removeChild(probe);

  // i 번째 덩이 '앞에서' 장을 넘길 때의 쉼 길이
  const gap = i => (i<=0 || i>=BLOCKS.length) ? -1 : BLOCKS[i].at - BLOCKS[i-1].end;

  PAGES = [];
  let start = 0, acc = 0, pendingGap = -1;
  for (let i = 0; i < BLOCKS.length; i++) {
    if (i > start && acc + hs[i] > cap) {
      /* 넘치는 지점 근처에서 끊을 자리를 고른다.
         말허리를 끊지 않도록 '쉼이 넓은 곳'을 우선하되, 종이가 너무
         비지 않도록 '얼마나 찼는지'도 함께 본다. */
      let best = -1, bs = -1e9, fill = 0;
      let run = 0;
      for (let k = start; k < i; k++) run += hs[k];
      let acc2 = 0;
      for (let j = i; j > start && j > i-6; j--) {
        acc2 = 0;
        for (let k = start; k < j; k++) acc2 += hs[k];
        // 쉼이 거의 없는 자리는 말허리를 끊으므로 크게 깎는다
        const g = gap(j);
        const sc = Math.min(g, 1.6) * 1.0 + (acc2/cap) * 1.3 - (g < 0.35 ? 1.5 : 0);
        if (sc > bs) { bs = sc; best = j; fill = acc2; }
      }
      if (best < 0) best = i;
      PAGES.push({ blocks: BLOCKS.slice(start, best), gapBefore: pendingGap });
      pendingGap = gap(best);
      start = best; acc = 0;
      for (let k = start; k < i; k++) acc += hs[k];
    }
    acc += hs[i];
  }
  if (start < BLOCKS.length) PAGES.push({ blocks: BLOCKS.slice(start), gapBefore: pendingGap });
}

/* ---- 페이지 DOM ---- */
function buildPages() {
  sheetWrap.innerHTML = '';
  pageEls = []; allChars = [];
  PAGES.forEach((pg, pi) => {
    const sheet = document.createElement('div');
    sheet.className = 'sheet';
    sheet.innerHTML = '<div class="rule"></div><div class="tex"></div>';
    const content = document.createElement('div');
    content.className = 'content';
    sheet.appendChild(content);
    pg.blocks.forEach((b, bi) => {
      const blk = document.createElement('div');
      blk.className = 'blk ' + b.t;
      b.lines.forEach((sent, si) => {
        const line = document.createElement('div');
        line.className = 'sent';
        const probe = document.createElement('span');
        probe.className = 'bl';
        line.appendChild(probe);
        sent.split(' ').forEach((word, wi) => {
          if (wi > 0) line.appendChild(document.createTextNode(' '));
          const wrap = document.createElement('span');
          wrap.className = 'w';
          for (const ch of word) {
            const sp = document.createElement('span');
            sp.className = 'c';
            sp.textContent = ch;
            wrap.appendChild(sp);
            allChars.push({ el:sp, page:pi, block:bi, sent:si, ch, probe, b });
          }
          line.appendChild(wrap);
        });
        blk.appendChild(line);
      });
      content.appendChild(blk);
    });
    sheetWrap.appendChild(sheet);
    pageEls.push(sheet);
  });
}

/* ---- 자리 재기: 베이스라인 격자에 맞춘다 ---- */
function measure() {
  let sr = sheetWrap.getBoundingClientRect();
  const read = () => allChars.forEach(c => {
    const r = c.el.getBoundingClientRect();
    c.x = r.left - sr.left; c.y = r.top - sr.top; c.w = r.width; c.h = r.height;
  });
  read();

  const off = new Map();
  allChars.forEach(c => {
    const key = c.page+':'+c.block+':'+c.sent;
    if (!off.has(key)) off.set(key, (c.probe.getBoundingClientRect().top - sr.top) - c.y);
  });
  allChars.forEach(c => { c.base = c.y + off.get(c.page+':'+c.block+':'+c.sent); });

  let S = LH;
  { const g = [];
    for (let pi = 0; pi < PAGES.length; pi++) {
      const bs = [...new Set(allChars.filter(c=>c.page===pi).map(c=>Math.round(c.base*10)/10))].sort((a,b)=>a-b);
      for (let i=1;i<bs.length;i++) g.push(bs[i]-bs[i-1]);
    }
    g.sort((a,b)=>a-b);
    if (g.length) S = g[0];
  }
  for (let pi = 0; pi < PAGES.length; pi++) {
    const cs = allChars.filter(c => c.page === pi);
    if (!cs.length) continue;
    const bases = [...new Set(cs.map(c => Math.round(c.base*10)/10))].sort((a,b)=>a-b);
    const origin = bases[0];
    pageEls[pi].style.setProperty('--ruleStep', S.toFixed(2)+'px');
    pageEls[pi].querySelectorAll('.sent').forEach(el => {
      const b = el.querySelector('.bl'); if (!b) return;
      const by = b.getBoundingClientRect().top - sr.top;
      const k = Math.round((by - origin)/S);
      const d = (origin + k*S) - by;
      if (Math.abs(d) > 0.05) el.style.transform = `translateY(${d.toFixed(2)}px)`;
    });
    pageEls[pi]._origin = origin;
  }
  sr = sheetWrap.getBoundingClientRect();
  read();
  allChars.forEach(c => { c.base = c.y + off.get(c.page+':'+c.block+':'+c.sent); });

  /* 줄 번호 */
  for (let pi = 0; pi < PAGES.length; pi++) {
    const cs = allChars.filter(c => c.page === pi);
    let line = 0, lastY = cs.length?cs[0].y:0, lastSent = -1, lastBlk = -1;
    cs.forEach(c => {
      if (Math.abs(c.y-lastY) > 6 || c.sent !== lastSent || c.block !== lastBlk) {
        line++; lastY = c.y; lastSent = c.sent; lastBlk = c.block;
      }
      c.line = line;
    });
    PAGES[pi]._chars = cs;
    const content = pageEls[pi].querySelector('.content');
    const blks = content.querySelectorAll('.blk');
    const a = blks[0].getBoundingClientRect(), bb = blks[blks.length-1].getBoundingClientRect();
    PAGES[pi]._h = Math.round(bb.bottom - a.top);
    PAGES[pi]._cap = Math.round(content.clientHeight);
    PAGES[pi]._fits = PAGES[pi]._h <= PAGES[pi]._cap;
    pageEls[pi].style.setProperty('--ruleTop', (pageEls[pi]._origin + 8).toFixed(1)+'px');
  }

  /* 글자마다 시각을 박는다 — 아빠가 그 말을 하는 동안 쓰인다 */
  BLOCKS.forEach(b => {
    const cs = allChars.filter(c => c.b === b);
    if (!cs.length) return;
    // 쉼표·마침표에서 손이 잠깐 머문다
    let total = 0;
    cs.forEach((c,i) => {
      let k = 1.0;
      if (c.ch === ',' ) k = 1.8;
      else if (c.ch === '.' || c.ch === '!' || c.ch === '?') k = 2.6;
      if (i > 0 && cs[i-1].line !== c.line) k += 1.4;
      c.cost = k; total += k;
    });
    const t0 = b.at, t1 = Math.max(b.wEnd, b.at + 0.6), span = t1 - t0;
    let acc = 0;
    cs.forEach(c => {
      c.t0 = t0 + (acc/total)*span; acc += c.cost;
      c.t1 = t0 + (acc/total)*span;
      c.dur = Math.min(0.14, (c.t1-c.t0)*0.82);
      c.sub = 2 + Math.floor(rnd(c.t0*97)*2);
    });
    b._chars = cs;
    b._page = cs[0].page;
  });
  PAGES.forEach((p,pi) => {
    const bs = p.blocks.filter(b => b._chars && b._chars.length);
    p.t0 = bs.length ? bs[0].at : 0;
    p.t1 = bs.length ? bs[bs.length-1].wEnd : 0;
  });
}

/* ---------------- 오른쪽 사진 기둥 ---------------- */
const SRCS = CFG.photos && CFG.photos.length ? CFG.photos : [];
const phEls = [], bdEls = [], PKB = [];
function buildPhotos() {
  const col = gid('photocol'), bd = gid('backdrop');
  const edge = gid('pcedge'), wash = bd.querySelector('.wash');
  const hold = CFG.photoHold || 7.2, fade = CFG.photoFade || 1.5;
  const span = Math.max(1, VOICE_END);
  const n = SRCS.length;
  for (let i = 0; i < n; i++) {
    const ph = document.createElement('div');
    ph.className = 'ph';
    const im = document.createElement('div');
    im.className = 'im';
    im.style.backgroundImage = `url('${SRCS[i]}')`;
    ph.appendChild(im);
    col.insertBefore(ph, edge);
    phEls.push({ ph, im });

    const bi = document.createElement('div');
    bi.className = 'bi';
    bi.style.backgroundImage = `url('${SRCS[i]}')`;
    bd.insertBefore(bi, wash);
    bdEls.push(bi);

    // 한 장이 다음 장에 넘겨줄 때까지 머문다 — 빈 구간이 생기지 않게
    const step = span / n;
    const t0 = i === 0 ? 0 : i*step - fade*0.5;
    const t1 = (i === n-1) ? DUR : (i+1)*step + fade*0.5;
    const dir = i % 2 ? -1 : 1, inward = i % 2 === 0;
    PKB.push({ t0, t1,
      s0: inward ? 1.015 : 1.11, s1: inward ? 1.115 : 1.01,
      x0: dir*10, x1: -dir*12, y0: dir*8, y1: -dir*10 });
  }
}
function drawPhotos(t) {
  const fade = CFG.photoFade || 1.5;
  for (let i = 0; i < phEls.length; i++) {
    const k = PKB[i];
    let o = smooth(inv(t, k.t0, k.t0 + fade));
    if (i < phEls.length-1) o *= 1 - smooth(inv(t, k.t1 - fade, k.t1));
    const vis = o > 0.004;
    phEls[i].ph.style.opacity = o.toFixed(3);
    phEls[i].ph.style.visibility = vis ? 'visible' : 'hidden';
    bdEls[i].style.opacity = (o*0.95).toFixed(3);
    bdEls[i].style.visibility = vis ? 'visible' : 'hidden';
    if (!vis) continue;
    const p = cl((t - k.t0) / Math.max(k.t1 - k.t0, 6), 0, 1.25);
    phEls[i].im.style.transform =
      `translate3d(${lerp(k.x0,k.x1,p).toFixed(1)}px,${lerp(k.y0,k.y1,p).toFixed(1)}px,0) scale(${lerp(k.s0,k.s1,p).toFixed(4)})`;
  }
}

/* 사진 칸은 평소엔 오른쪽에 있다가, 편지가 끝나면 화면 전체로 열린다 */
function drawColumn(t) {
  const open = smooth(inv(t, T_LIFT + 0.3, T_OPEN + 1.2));
  const L = Math.round(LOOK.letterW * (1 - open));
  const col = gid('photocol');
  col.style.left  = L + 'px';
  col.style.width = (W - L) + 'px';
  gid('pcedge').style.opacity = (1 - open).toFixed(3);
  gid('backdrop').style.opacity = (1 - open).toFixed(3);
}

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

/* ---------------- 엔딩: 몽타주 → 금빛 하트 ---------------- */
const fx = gid('fx'), fxc = fx.getContext('2d');
const flEls = [gid('fl1'), gid('fl2')];
(function buildFinText(){
  flEls.forEach((el,i) => {
    el.textContent = END.lines[i] || '';
    el.style.fontSize = (END.lineSize*(i?0.78:1)).toFixed(0)+'px';
    el.style.top = (END.lineY + (i?96:0)) + 'px';
  });
})();

/* 몽타주: 사진이 빠르게 지나가다 마지막 한 장에서 멈춘다 */
function montage(t) {
  const n = phEls.length;
  if (!n || t < T_MONT) return null;
  const span = T_HEART - 1.0 - T_MONT;
  if (span <= 0) return null;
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
    for (let i = 0; i < phEls.length; i++) {
      const on = (i === mi) ? 1 : 0;
      phEls[i].ph.style.opacity = (on*fadeOut).toFixed(3);
      phEls[i].ph.style.visibility = on*fadeOut > 0.004 ? 'visible' : 'hidden';
      if (on) {
        const u = (t - T_MONT) * 0.06;
        phEls[i].im.style.transform = `translate3d(0,0,0) scale(${(1.02 + u*0.05).toFixed(4)})`;
      }
    }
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

/* ---------------- 한 프레임 ---------------- */
const black = gid('black');
function renderAt(t) {
  drawColumn(t);
  if (t < T_MONT) drawPhotos(t);
  drawEnding(t);
  drawFx(t);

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
  drawDust(t, (1 - smooth(inv(t, T_LIFT, T_LIFT+2.4))) * 0.9);
  black.style.opacity = smooth(inv(t, T_BLACK, DUR-0.2)).toFixed(3);
}

async function boot() {
  await Promise.all([
    document.fonts.load(`${LOOK.fontSize}px Pen`, '가'),
    document.fonts.load(`${LOOK.titleSize}px Pen`, '가'),
    document.fonts.load(`${LOOK.signSize}px Brush`, '가'),
  ]);
  await document.fonts.ready;

  autoPaginate();
  buildPages();
  measure();
  buildPhotos();

  window.__pageInfo = PAGES.map((p,i) => ({
    page:i, glyphs:p._chars.length, h:p._h, cap:p._cap, fits:p._fits,
    t:[+p.t0.toFixed(2), +p.t1.toFixed(2)], gapBefore:+(p.gapBefore||0).toFixed(2),
  }));
  window.__PAGES = PAGES;
  window.__ready = true;
  renderAt(0);
}
window.renderAt = renderAt;
setTimeout(boot, 30);
