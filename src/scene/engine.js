/* ============================================================
   「우리의 멘토님들께」 — deterministic letter-writing scene
   Everything is a pure function of t (seconds): no CSS
   transitions, so frame capture is exactly reproducible.
   ============================================================ */

/* ============================================================
   편지 영상 엔진
   모든 화면 상태는 시간 t(초)의 순수 함수입니다. CSS 트랜지션을
   쓰지 않으므로 몇 번을 렌더해도 똑같은 프레임이 나옵니다.
   ※ 내용·속도·배경은 config/letter.config.js 에서만 바꾸세요.
   ============================================================ */

const CFG  = window.LETTER;
const DUR  = CFG.duration;
const W = 1920, H = 1080;
const LOOK = Object.assign({
  lineHeight:78, fontSize:45, titleSize:58, signSize:64, ink:'#231c11',
  sheetW:1484, sheetH:980, sheetX:218, sheetY:50,   // 편지지 크기와 위치
  padX:96, padY:56,                                  // 편지지 안쪽 여백
  paraGap:null, signGap:null,                        // 문단 사이 / 서명 위 간격 (null = 줄간격 기준)
  penScale:0.70,                                     // 연필 크기
}, CFG.look||{});
const PACE = Object.assign({intro:6, turn:5, ending:14.4}, CFG.pace||{});
const LH   = LOOK.lineHeight;
const END  = Object.assign({kind:'heart', photo:null, photoBg:null, photoAspect:0.5625,
                            lines:[], zoom:1.10, lineSize:98, lineY:856,
                            sway:38, swaySecs:6.0}, CFG.ending||{});
const HEART_ON = END.kind !== 'fade';
const FIN = END.photo || null;              // 엔딩 단체사진 (없으면 건너뛴다)
// 찢긴 가장자리는 마스크이므로, 그림자는 그 실루엣을 따르도록 filter 로 준다
const SHADOW = 'drop-shadow(0 3px 4px rgba(62,44,30,.13)) drop-shadow(0 26px 46px rgba(48,33,22,.20))';

/* 글자 모양을 설정값에 맞춘다 */
(function applyLook(){
  const r = document.documentElement.style;
  r.setProperty('--lh',    LH + 'px');
  r.setProperty('--fs',    LOOK.fontSize + 'px');
  r.setProperty('--fsT',   LOOK.titleSize + 'px');
  r.setProperty('--fsS',   LOOK.signSize + 'px');
  r.setProperty('--ink',   LOOK.ink);
  r.setProperty('--shW',   LOOK.sheetW + 'px');
  r.setProperty('--shH',   LOOK.sheetH + 'px');
  r.setProperty('--shX',   LOOK.sheetX + 'px');
  r.setProperty('--shY',   LOOK.sheetY + 'px');
  r.setProperty('--padX',  LOOK.padX + 'px');
  r.setProperty('--padY',  LOOK.padY + 'px');
  r.setProperty('--ruleX', (LOOK.padX - 4) + 'px');
  r.setProperty('--gapP',  (LOOK.paraGap == null ? LH : LOOK.paraGap) + 'px');
  r.setProperty('--gapS',  (LOOK.signGap == null ? LH*2 : LOOK.signGap) + 'px');
  if (CFG.title) document.title = CFG.title;
})();

/* 본문 블록: 제목 → 문단들 → 맺음말 → 서명 */
const BLOCKS = [];
if (CFG.title) BLOCKS.push({ t:'title', s:[CFG.title] });
(CFG.paragraphs||[]).forEach(p => BLOCKS.push({ t:'p', s: Array.isArray(p) ? p : [p] }));
if (CFG.closing)   BLOCKS.push({ t:'p',    s:[CFG.closing] });
if (CFG.signature) BLOCKS.push({ t:'sign', s:[CFG.signature] });

/* 페이지 전환의 호흡 — 장을 넘길 때 배경이 혼자 보이는 시간을 만든다.
     turn 구간 = [대기][편지지 나감][배경만][편지지 스며듦]                */
const EXIT_WAIT  = 0.6;   // 마지막 글자를 쓰고 잠깐 머문다
const EXIT_LEN   = 2.8;   // 편지지가 넘어가며 사라진다
const ENTER_LEN  = 4.2;   // 다음 편지지가 천천히 스며든다
const SCENE_FADE = 2.0;   // 배경이 바뀌는 데 걸리는 시간 (그 사이엔 편지지가 없다)

let PAGES = [];    // 자동 분할 결과
let SCHED = [];    // 자동 타임라인
let INTRO_END = PACE.intro, T_LIFT, T_OUT, T_SHARP, T_PHOTO, T_HEART, T_SAND, T_BLACK;

/* ---------------- easing ---------------- */
const cl=(v,a,b)=>v<a?a:v>b?b:v;
const inv=(t,a,b)=>cl((t-a)/(b-a),0,1);
const easeOut=p=>1-Math.pow(1-p,3);
const easeIn =p=>p*p*p;
const easeIO =p=>p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;
const smooth =p=>p*p*(3-2*p);
const lerp=(a,b,p)=>a+(b-a)*p;
function rnd(i){ const x=Math.sin(i*127.1+i*i*0.013+11.7)*43758.5453; return x-Math.floor(x); }

/* ---------------- build DOM ---------------- */
const sheetWrap = document.getElementById('sheetwrap');
const pencil = document.getElementById('pencil');
const pageEls = [], allChars = [];

/* ---- 자동 페이지 분할 ---------------------------------------------------
   편지지에 실제로 렌더해 높이를 재고, 넘치기 직전에 장을 넘깁니다.
   그래서 글을 늘리거나 줄여도 페이지 수가 알아서 맞춰집니다.          */
function autoPaginate() {
  if (Array.isArray(CFG.pageBreaks) && CFG.pageBreaks.length) {
    const cut = CFG.pageBreaks.slice().sort((a,b)=>a-b);
    PAGES = []; let prev = 0;
    cut.concat([BLOCKS.length]).forEach(c => {
      if (c > prev) PAGES.push({ blocks: BLOCKS.slice(prev, c) });
      prev = c;
    });
    return;
  }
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
    b.s.forEach(t => { const l = document.createElement('div'); l.className='sent'; l.textContent=t; d.appendChild(l); });
    content.appendChild(d);
  });
  const cap = content.clientHeight;
  const hs = [...content.children].map(k => {
    const cs = getComputedStyle(k);
    return k.offsetHeight + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom);
  });
  sheetWrap.removeChild(probe);

  PAGES = []; let cur = [], acc = 0;
  for (let i = 0; i < BLOCKS.length; i++) {
    if (cur.length && acc + hs[i] > cap) { PAGES.push({ blocks: cur }); cur = []; acc = 0; }
    cur.push(BLOCKS[i]); acc += hs[i];
  }
  if (cur.length) PAGES.push({ blocks: cur });
}

/* ---- 페이지 DOM 만들기 ------------------------------------------------- */
function buildPages() {
  sheetWrap.innerHTML = '';
  pageEls.length = 0; allChars.length = 0;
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
    b.s.forEach((sent, si) => {
      const line = document.createElement('div');
      line.className = 'sent';
      const probe = document.createElement('span');
      probe.className = 'bl';
      line.appendChild(probe);
      // one span per word: lines may only break at the spaces between words,
      // so no syllable is ever split and no full stop is left alone
      sent.split(' ').forEach((word, wi) => {
        if (wi > 0) line.appendChild(document.createTextNode(' '));
        const wrap = document.createElement('span');
        wrap.className = 'w';
        for (const ch of word) {
          const sp = document.createElement('span');
          sp.className = 'c';
          sp.textContent = ch;
          wrap.appendChild(sp);
          allChars.push({ el: sp, page: pi, block: bi, sent: si, ch, probe });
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

/* ---- 타임라인 자동 편성 -------------------------------------------------
   음악 길이에서 도입·페이지넘김·엔딩을 뺀 나머지를, 페이지별 '쓰는 품'에
   비례해 나눕니다. pace.pageWeights 로 페이지마다 가감할 수 있습니다.  */
function buildSchedule(costs) {
  const n = PAGES.length;
  if (Array.isArray(CFG.schedule) && CFG.schedule.length === n) {
    SCHED = CFG.schedule.map(x => ({ write:x.write, turn:x.turn||null }));
  } else {
    const wts = CFG.pace && CFG.pace.pageWeights;
    const wcost = costs.map((c,i) => c * (wts && wts[i] != null ? wts[i] : 1));
    const tot = wcost.reduce((a,b)=>a+b,0) || 1;
    const writable = DUR - PACE.intro - PACE.ending - PACE.turn*(n-1);
    SCHED = []; let t = PACE.intro;
    for (let i = 0; i < n; i++) {
      const span = writable * (wcost[i]/tot);
      const w = [t, t+span]; t += span;
      let turn = null;
      if (i < n-1) { turn = [t, t+PACE.turn]; t += PACE.turn; }
      SCHED.push({ write:w, turn });
    }
  }
  INTRO_END = SCHED[0].write[0];
  T_LIFT  = DUR - PACE.ending;     // 연필이 떠나고 편지지가 물러난다
  T_OUT   = T_LIFT + 1.8;          // 편지지가 완전히 사라지는 시각
  T_SHARP = T_LIFT + 1.0;
  if (FIN) {                       // 사진 엔딩: 전체샷 → 아래에서 위로 → 하트
    T_PHOTO = T_LIFT + 0.8;
    T_HEART = DUR - 11.5;
    T_SAND  = DUR - 8.0;
  } else {
    T_PHOTO = Infinity;
    T_HEART = T_LIFT + 2.5;
    T_SAND  = T_LIFT + 7.5;
  }
  T_BLACK = DUR - 3.2;
}

/* ---------------- measure: positions, true baselines, timings ------------ */
function measure() {
  let sr = sheetWrap.getBoundingClientRect();
  const read = () => allChars.forEach(c => {
    const r = c.el.getBoundingClientRect();
    c.x = r.left - sr.left; c.y = r.top - sr.top;
    c.w = r.width; c.h = r.height;
  });
  read();

  /* Baseline per character. The probe collapses onto the baseline of the
     sentence's FIRST line, so turn that into a constant offset inside the
     glyph box — valid for every wrapped line of the same block too.      */
  const off = new Map();
  allChars.forEach(c => {
    const key = c.page + ':' + c.block + ':' + c.sent;
    if (!off.has(key)) off.set(key, (c.probe.getBoundingClientRect().top - sr.top) - c.y);
  });
  allChars.forEach(c => { c.base = c.y + off.get(c.page + ':' + c.block + ':' + c.sent); });

  /* Snap every line onto ONE uniform ruled grid shared by all four pages,
     so the spacing never changes between sheets. Measured, not assumed.  */
  let S = LH;
  { const g = [];
    for (let pi = 0; pi < PAGES.length; pi++) {
      const bs = [...new Set(allChars.filter(c=>c.page===pi).map(c=>Math.round(c.base*10)/10))].sort((a,b)=>a-b);
      for (let i=1;i<bs.length;i++) g.push(bs[i]-bs[i-1]);
    }
    g.sort((a,b)=>a-b);
    if (g.length) S = g[0];                       // the tightest real gap = one line
  }
  for (let pi = 0; pi < PAGES.length; pi++) {
    const cs = allChars.filter(c => c.page === pi);
    if (!cs.length) continue;
    const bases = [...new Set(cs.map(c => Math.round(c.base * 10) / 10))].sort((a,b)=>a-b);
    const origin = bases[0];
    pageEls[pi].style.setProperty('--ruleStep', S.toFixed(2) + 'px');
    // nudge each sentence block so its baselines land exactly on the grid
    pageEls[pi].querySelectorAll('.sent').forEach(el => {
      const b = el.querySelector('.bl');
      if (!b) return;
      const by = b.getBoundingClientRect().top - sr.top;
      const k = Math.round((by - origin) / S);
      const d = (origin + k * S) - by;
      if (Math.abs(d) > 0.05) el.style.transform = `translateY(${d.toFixed(2)}px)`;
    });
    pageEls[pi]._S = S; pageEls[pi]._origin = origin;
  }
  sr = sheetWrap.getBoundingClientRect();
  read();
  allChars.forEach(c => { c.base = c.y + off.get(c.page + ':' + c.block + ':' + c.sent); });

  /* 1차: 줄 번호와 '쓰는 품'(cost)을 계산한다 — 타임라인과 무관 */
  const costs = [];
  for (let pi = 0; pi < PAGES.length; pi++) {
    const cs = allChars.filter(c => c.page === pi);
    let line = 0, lastY = cs.length ? cs[0].y : 0, lastSent = -1, lastBlk = -1;
    cs.forEach(c => {
      if (Math.abs(c.y - lastY) > 6 || c.sent !== lastSent || c.block !== lastBlk) {
        line++; lastY = c.y; lastSent = c.sent; lastBlk = c.block;
      }
      c.line = line;
    });
    // 쉼표·마침표·줄바꿈은 손에 쉼을 준다
    let total = 0;
    cs.forEach((c, i) => {
      let k = 1.0;
      if (c.ch === ',' || c.ch === '‘' || c.ch === '’') k = 1.9;
      else if (c.ch === '.' || c.ch === '!' || c.ch === '?') k = 3.0;
      if (i > 0) {
        if (cs[i-1].block !== c.block) k += 4.5;
        else if (cs[i-1].sent !== c.sent) k += 3.0;
        else if (cs[i-1].line !== c.line) k += 1.8;
      }
      c.cost = k; total += k;
    });
    PAGES[pi]._chars = cs;
    PAGES[pi]._lines = line + 1;
    PAGES[pi]._cost  = total;
    costs.push(total);
  }

  /* 2차: 음악 길이에 맞춰 타임라인을 짜고 글자마다 시각을 박는다 */
  buildSchedule(costs);

  for (let pi = 0; pi < PAGES.length; pi++) {
    const cs = PAGES[pi]._chars, total = PAGES[pi]._cost;
    const [w0, w1] = SCHED[pi].write, span = w1 - w0;
    let acc = 0;
    cs.forEach(c => {
      c.t0 = w0 + (acc / total) * span; acc += c.cost;
      c.t1 = w0 + (acc / total) * span;
      c.dur = Math.min(0.15, (c.t1 - c.t0) * 0.80);
      c.sub = 2 + Math.floor(rnd(c.t0 * 97) * 2);       // 한 글자에 2~3획
    });

    // 인쇄된 줄을 이 페이지의 실제 베이스라인 격자에 맞춘다
    pageEls[pi].style.setProperty('--ruleTop', (pageEls[pi]._origin + 8).toFixed(1) + 'px');
    const content = pageEls[pi].querySelector('.content');
    const blks = content.querySelectorAll('.blk');
    const a = blks[0].getBoundingClientRect(), bb = blks[blks.length-1].getBoundingClientRect();
    PAGES[pi]._h = Math.round(bb.bottom - a.top);
    PAGES[pi]._cap = Math.round(content.clientHeight);
    PAGES[pi]._fits = PAGES[pi]._h <= PAGES[pi]._cap;
  }
}

/* ---------------- 배경 ---------------- */
function gid(i){ return document.getElementById(i); }
const bgEls = [], KB = [];
function buildScenes() {
  const stage = gid('scenes');
  stage.innerHTML = '';
  const srcs = CFG.scenes && CFG.scenes.length ? CFG.scenes : [];
  for (let i = 0; i < PAGES.length; i++) {
    const d = document.createElement('div');
    d.className = 'bg';
    const src = srcs.length ? srcs[Math.min(i, srcs.length-1)] : null;
    if (src) d.style.backgroundImage = `url('${src}')`;
    stage.appendChild(d); bgEls.push(d);
    // 장면마다 느린 카메라 이동 한 번 — 방향을 번갈아 준다
    const t0  = i === 0 ? 0 : SCHED[i-1].turn[0];
    const end = SCHED[i].turn ? SCHED[i].turn[1] : DUR;
    const dir = i % 2 === 0 ? 1 : -1, inward = i % 2 === 0;
    KB.push({ t0, len: Math.max(end - t0, 8),
      s0: inward ? 1.005 : 1.080, s1: inward ? 1.085 : 1.005,
      x0: dir*0, x1: -dir*15, y0: dir*6, y1: -dir*9 });
  }
}
function kb(el,t,c){ const p=cl((t-c.t0)/c.len,0,1.4);
  el.style.transform=`translate3d(${lerp(c.x0,c.x1,p)}px,${lerp(c.y0,c.y1,p)}px,0) scale(${lerp(c.s0,c.s1,p)})`; }
function drawScenes(t) {
  for (let i = 0; i < bgEls.length; i++) {
    // 배경은 편지지가 비켜난 뒤에 바뀌고, 다음 편지지가 오기 전에 다 드러난다
    const inT  = i === 0 ? null : SCHED[i-1].turn;
    const outT = SCHED[i].turn;
    let o = 1;
    if (inT)  { const a = inT[0]+EXIT_WAIT+EXIT_LEN-0.4; o *= smooth(inv(t, a, a+SCENE_FADE)); }
    if (outT) { const a = outT[0]+EXIT_WAIT+EXIT_LEN-0.4; o *= 1 - smooth(inv(t, a, a+SCENE_FADE)); }
    bgEls[i].style.opacity = o.toFixed(3);
    kb(bgEls[i], t, KB[i]);
  }
}

/* ---------------- dust ---------------- */
const DUSTN = 32, dustEls = [];
(function(){ const d=gid('dust');
  for(let i=0;i<DUSTN;i++){ const e=document.createElement('div'); e.className='mote';
    const sz=3+rnd(i*3)*12; e.style.width=e.style.height=sz.toFixed(1)+'px';
    e.style.filter=`blur(${(0.6+rnd(i*7)*2.6).toFixed(2)}px)`; d.appendChild(e); dustEls.push(e);} })();
function drawDust(t,a){
  for(let i=0;i<DUSTN;i++){
    const sp=7+rnd(i*5)*16, x0=rnd(i*11)*(W+300)-150, y0=rnd(i*13)*(H+300)-150;
    const y=((y0-t*sp)%(H+300)+(H+300))%(H+300)-150;
    const x=x0+Math.sin(t*(0.09+rnd(i*17)*0.16)+i)*(14+rnd(i*19)*30);
    const tw=0.30+0.70*(0.5+0.5*Math.sin(t*(0.3+rnd(i*23)*0.7)+i*2.1));
    dustEls[i].style.transform=`translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    dustEls[i].style.opacity=(tw*a*(0.18+rnd(i*29)*0.30)).toFixed(3);
  }
}

/* ---------------- sheet placement (quicker turns) ---------------- */
function sheetState(pi, t) {
  const sc = SCHED[pi];
  let inStart, inEnd;
  if (pi === 0) { inEnd = INTRO_END; inStart = Math.max(0.8, inEnd - ENTER_LEN); }
  else { const pt = SCHED[pi-1].turn; inEnd = pt[1]; inStart = pt[1] - ENTER_LEN; }
  const exit0 = sc.turn ? sc.turn[0] + EXIT_WAIT : Infinity;
  let o=0, y=96, x=0, rot=2.2, s=0.965, blur=7;

  if (t < inStart) { o=0; }
  else if (t < inEnd) {
    // 스르르 — 옅게 떠오르며 자리를 잡는다. 그동안 배경이 비쳐 보인다.
    const p = easeOut(inv(t, inStart, inEnd));
    o = smooth(p);
    y = lerp(96,0,p); x = lerp(30,0,p); rot = lerp(2.2,0,p); s = lerp(0.965,1,p);
    blur = lerp(7,0,cl(p*1.35,0,1));
  } else if (!sc.turn || t < exit0) { o=1; y=0; x=0; rot=0; s=1; blur=0; }
  else {
    const p = easeIn(inv(t, exit0, exit0 + EXIT_LEN));
    o = 1 - smooth(cl(p*1.15,0,1));
    y = lerp(0,-190,p); x = lerp(0,-108,p); rot = lerp(0,-6.0,p); s = lerp(1,1.08,p);
    blur = p*9;
  }
  if (pi === PAGES.length-1 && t > T_LIFT) {
    const p = easeIO(inv(t, T_LIFT+0.2, T_OUT));
    o *= 1-p; s = lerp(s,0.94,p); y = lerp(y,-28,p); blur = Math.max(blur, p*10);
  }
  return {o,x,y,rot,s,blur};
}

/* ---------------- pencil: the tip rides the forming stroke --------------- */
function pencilState(t) {
  let pi = -1;
  for (let i=0;i<SCHED.length;i++)
    if (t >= SCHED[i].write[0]-0.5 && t <= SCHED[i].write[1]+0.8) { pi=i; break; }
  if (pi < 0) return {show:0};
  const cs = PAGES[pi]._chars;
  if (!cs || !cs.length) return {show:0};

  let idx = -1;
  for (let i=0;i<cs.length;i++){ if (t >= cs[i].t0) idx = i; else break; }

  let px, py, lift = 0, press = 1, tilt = 0;
  if (idx < 0) {
    const c = cs[0], p = easeOut(inv(t, c.t0-0.5, c.t0));
    px = lerp(c.x-150, c.x, p); py = lerp(c.base-80, c.base, p); lift = 1-p;
  } else {
    const c = cs[idx], nx = cs[idx+1];
    const ts = t - c.t0;
    if (ts <= c.dur) {
      /* STROKE — tip sits exactly on the edge the glyph is revealing from */
      const p = ts / c.dur;
      px = c.x + c.w * cl(p*1.18, 0, 1);
      py = c.base;
      // jamo-like sub-strokes: the hand rises and falls 2-3 times per syllable
      py -= Math.abs(Math.sin(p*Math.PI*c.sub)) * c.h * 0.21;
      px += Math.sin(p*Math.PI*c.sub*2 + idx) * 2.2;
      press = 1 - Math.abs(Math.sin(p*Math.PI*c.sub)) * 0.35;
      tilt  = Math.sin(p*Math.PI*c.sub) * 4.5;
    } else {
      /* TRANSIT — lift, glide to where the next glyph begins */
      const q = smooth(cl((ts - c.dur) / Math.max(c.t1 - c.t0 - c.dur, 1e-4), 0, 1));
      const ex = c.x + c.w, ey = c.base;
      if (!nx) { px = ex + q*52; py = ey - q*60; lift = q; }
      else if (nx.line !== c.line) {               // carriage return, over the top
        px = lerp(ex, nx.x, q);
        py = lerp(ey, nx.base, q) - Math.sin(q*Math.PI) * 46;
        lift = Math.sin(q*Math.PI) * 0.95;
        tilt = -Math.sin(q*Math.PI) * 10;
      } else {                                      // short hop to the next glyph
        px = lerp(ex, nx.x, q);
        py = lerp(ey, nx.base, q) - Math.sin(q*Math.PI) * 7;
        lift = Math.sin(q*Math.PI) * 0.26;
      }
    }
  }
  const jit = (rnd(idx*31) - 0.5) * 1.8 * (1 - lift);
  const rot = 30 + tilt + Math.sin(idx*0.9) * 2.4 + lift * 7;

  let show = smooth(inv(t, SCHED[pi].write[0]-0.5, SCHED[pi].write[0]-0.05))
           * (1 - smooth(inv(t, SCHED[pi].write[1]+0.3, SCHED[pi].write[1]+0.8)));
  if (t > T_LIFT) show *= 1 - smooth(inv(t, T_LIFT, T_LIFT+0.9));
  return {show, x:px+jit, y:py, rot, lift, press};
}

/* ---------------- character reveal ---------------- */
const charState = new Map();
function drawChars(t) {
  for (let pi=0; pi<PAGES.length; pi++) {
    const cs = PAGES[pi]._chars;
    for (let i=0;i<cs.length;i++) {
      const c = cs[i], prev = charState.get(c.el) || 0;
      if (t < c.t0) { if (prev!==0){ c.el.style.cssText='opacity:0'; charState.set(c.el,0);} continue; }
      const p = cl((t-c.t0)/c.dur, 0, 1);
      if (p >= 1) {
        if (prev!==2){ c.el.style.cssText='opacity:1;clip-path:none;filter:none;transform:none'; charState.set(c.el,2); }
        continue;
      }
      const sweep = (1 - cl(p*1.18,0,1)) * 100;
      c.el.style.cssText =
        `opacity:${cl(p*1.8,0,1).toFixed(3)};` +
        `clip-path:inset(-18% ${sweep.toFixed(1)}% -18% -8%);` +
        `filter:blur(${((1-p)*1.0).toFixed(2)}px);` +
        `transform:translateY(${((1-p)*1.4).toFixed(2)}px)`;
      charState.set(c.el,1);
    }
  }
}


/* ---------------- 엔딩: 극장 단체사진 ----------------
   전체샷을 한 번 보여주고, 맨 아랫줄로 들어가 위로 쭉 훑어 올린 뒤,
   살짝 물러나며 금색 하트로 넘긴다.                                   */
const finale = gid('finale'), finalebg = gid('finalebg'), finscrim = gid('finscrim');
const flEls = [gid('fl1'), gid('fl2')];
let FH = 1080, FTRAV = 0, FFULL = 1;          // 사진 높이 / 위아래 여유 / 전체가 들어가는 배율
(function buildFinale(){
  if (!FIN) return;
  FH = Math.round(1920 * END.photoAspect);     // 폭을 화면에 맞췄을 때의 높이
  finale.style.backgroundImage = `url('${FIN}')`;
  finale.style.height = FH + 'px';
  finale.style.marginTop = (-FH / 2) + 'px';
  if (END.photoBg) finalebg.style.backgroundImage = `url('${END.photoBg}')`;
  FFULL = Math.min(1, 1080 / FH);              // 세로사진이면 1보다 작다
  flEls.forEach((el, i) => {
    el.textContent = END.lines[i] || '';
    el.style.fontSize = (END.lineSize * (i ? 1.12 : 1)).toFixed(0) + 'px';
    el.style.top = (END.lineY - (i ? 14 : 0)) + 'px';
  });
})();
const trav = s => Math.max(0, FH * s / 2 - 540);   // 그 배율에서 위아래로 갈 수 있는 거리

function drawFinale(t) {
  if (!FIN) return;
  const A = T_PHOTO + END.swaySecs;      // 전체를 보여주며 동그랗게 흔들린다
  const B = A + 3.0;                     // 맨 아랫줄로 들어간다
  const C = T_HEART - 11.2;              // 위로 쭉 훑어 올린다
  const D = C + 5.6;                     // 그대로 우주까지 솟아오른다
  const Z = END.zoom, tz = trav(Z);

  const fadeIn = smooth(inv(t, T_PHOTO, T_PHOTO + 2.0));
  let o = fadeIn;
  if (t > C) o *= 1 - smooth(inv(t, C + 2.2, D));          // 날아오르며 사라진다
  finale.style.opacity = o.toFixed(3);
  finalebg.style.opacity = (fadeIn * (1 - smooth(inv(t, C + 1.6, D - 0.8))) * 0.95).toFixed(3);
  if (o < 0.004) { finscrim.style.opacity = '0'; flEls.forEach(e => e.style.opacity = '0'); return; }

  let sc, tx = 0, ty = 0, rot = 0;
  if (t < A) {
    // 전체샷 — 아주 느리게 원을 그리며 떠 있다
    const ang = inv(t, T_PHOTO, A) * Math.PI * 2;
    const w = smooth(inv(t, T_PHOTO, T_PHOTO + 1.3)) * (1 - smooth(inv(t, A - 1.3, A)));
    const r = END.sway;
    sc  = FFULL * lerp(1.02, 1.12, inv(t, T_PHOTO, A));
    tx  = Math.sin(ang) * r * w;
    ty  = -(1 - Math.cos(ang)) * r * w;
    rot = Math.sin(ang) * 1.25 * w;
  } else if (t < B) {
    const p = easeIO(inv(t, A, B));
    sc = lerp(FFULL * 1.12, Z, p); ty = lerp(0, -tz, p); rot = lerp(0, -0.8, p);
  } else if (t < C) {
    const p = smooth(inv(t, B, C)), g = lerp(1, 1.05, p);
    sc = Z * g; ty = lerp(-tz, tz, p) * g; rot = lerp(-0.8, 0.8, easeIO(p));
  } else {
    // 우주로 — 점점 빨라지며 위로 빠져나간다 (화면에서는 사진이 아래로 흐른다)
    const p = easeIn(inv(t, C, D));
    sc  = lerp(Z * 1.05, Z * 0.62, p);
    ty  = tz * 1.05 + p * 3400;
    rot = lerp(0.8, 2.6, p);
  }
  finale.style.transform =
    `translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,0) scale(${sc.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`;

  const sIn = smooth(inv(t, A + 1.2, A + 2.8)) * (1 - smooth(inv(t, C, C + 1.2)));
  finscrim.style.opacity = (sIn * o).toFixed(3);

  const win = [
    [A + 1.8, A + 3.4, C - 4.2, C - 3.0],
    [C - 2.6, C - 1.3, C + 1.4, C + 2.4],
  ];
  flEls.forEach((el, i) => {
    if (!END.lines[i]) { el.style.opacity = '0'; return; }
    const w = win[i];
    const a = smooth(inv(t, w[0], w[1])) * (1 - smooth(inv(t, w[2], w[3])));
    el.style.opacity = (a * Math.min(1, o * 1.6)).toFixed(3);
    el.style.transform = `translateY(${((1 - smooth(inv(t, w[0], w[1]))) * 26).toFixed(1)}px)`;
  });
}

/* ---------------- gold heart -> golden sand ---------------- */
const fx = document.getElementById('fx'), fxc = fx.getContext('2d');
const endveil = document.getElementById('endveil');
const NP = 6200, PTS = [];
(function buildHeart(){
  // (x^2 + y^2 - 1)^3 - x^2 y^3 <= 0, sampled by rejection
  let n = 0, i = 0;
  while (n < NP && i < NP * 220) {
    const x = (rnd(i*2.1)*2.9 - 1.45), y = (rnd(i*3.7)*2.6 - 1.25); i++;
    const a = x*x + y*y - 1;
    if (a*a*a - x*x*y*y*y > 0) continue;
    const SC = 268;
    PTS.push({
      hx: W/2 + x*SC,
      hy: H/2 - y*SC + 18,
      r : 0.8 + Math.pow(rnd(i*5.3),1.7)*2.9,
      hot: rnd(i*7.1),                                   // white-hot core vs deep amber
      dly: Math.pow(rnd(i*11.3), 0.75) * 3.4,            // staggered release
      vx : (rnd(i*13.9)-0.5) * 168,
      vy : -36 - rnd(i*17.3)*120,
      sw : (rnd(i*19.7)-0.5) * 2.2,                      // swirl rate
      ph : rnd(i*23.1) * 6.28,
      gi : rnd(i*29.3),                                  // gather-in order
    });
    n++;
  }
})();
// pre-rendered glow sprite — far cheaper than a gradient per particle
const SP = document.createElement('canvas'); SP.width = SP.height = 64;
(function(){ const g = SP.getContext('2d').createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,   'rgba(255,252,236,1)');
  g.addColorStop(0.18,'rgba(255,230,160,0.95)');
  g.addColorStop(0.45,'rgba(249,214,134,0.52)');
  g.addColorStop(0.75,'rgba(222,178,86,0.15)');
  g.addColorStop(1,   'rgba(190,130,30,0)');
  const c = SP.getContext('2d'); c.fillStyle = g; c.fillRect(0,0,64,64); })();

/* ---------------- 우주로 오르는 동안 흐르는 별 ---------------- */
const NSTAR = 460, STARS = [];
(function buildStars(){
  for (let i = 0; i < NSTAR; i++) {
    const d = Math.pow(rnd(i*3.3), 1.6);          // 0=가까이(빠르고 큼) 1=멀리
    STARS.push({ x: rnd(i*5.1)*(W+120)-60, y0: rnd(i*7.7)*(H+400),
                 v: lerp(760, 110, d), r: lerp(4.2, 1.0, d),
                 a: lerp(1.00, 0.46, d), ph: rnd(i*11.1)*6.28 });
  }
})();
function drawStars(t) {
  if (!FIN) return;
  const C = T_HEART - 11.2;
  const a0 = smooth(inv(t, C + 1.4, C + 3.2)) * (1 - smooth(inv(t, T_HEART - 1.6, T_HEART + 0.4)));
  if (a0 <= 0.004) return;
  const u = t - C;
  fxc.globalCompositeOperation = 'lighter';
  for (let i = 0; i < NSTAR; i++) {
    const p = STARS[i];
    const y = ((p.y0 + u * p.v) % (H + 400)) - 200;      // 아래로 흐른다 = 위로 오른다
    const tw = 0.72 + 0.28 * Math.sin(t * 3.1 + p.ph);
    const d = p.r * 2.9;
    fxc.globalAlpha = cl(p.a * a0 * tw, 0, 1);
    fxc.drawImage(SP, p.x - d, y - d, d * 2, d * 2);
    // 빠른 별은 살짝 늘어진다
    if (p.v > 330) {
      fxc.globalAlpha = cl(p.a * a0 * tw * 0.52, 0, 1);
      fxc.drawImage(SP, p.x - d*0.52, y - d - p.r*13, d * 1.04, p.r * 16);
    }
  }
  fxc.globalAlpha = 1;
  fxc.globalCompositeOperation = 'source-over';
}

/* 별과 하트가 같은 캔버스를 쓰므로 지우기는 한 번만 */
function drawFx(t) {
  const starC = FIN ? T_HEART - 11.2 : Infinity;
  const live = (t >= starC + 1.0 && t <= T_HEART + 0.6) || (t >= T_HEART - 2.6 && t <= DUR);
  if (!live) { if (fx.dataset.on === '1'){ fxc.clearRect(0,0,W,H); fx.dataset.on='0'; } return; }
  fx.dataset.on = '1';
  fxc.clearRect(0, 0, W, H);
  drawStars(t);
  if (HEART_ON) drawHeart(t);
}

function drawHeart(t) {
  if (t < T_HEART - 2.6 || t > DUR) return;

  const gather = smooth(inv(t, T_HEART - 2.6, T_HEART + 0.9));   // heart draws itself in
  const fade   = 1 - smooth(inv(t, T_BLACK - 0.6, T_BLACK + 2.2));
  if (fade <= 0.001) return;

  // soft halo behind the heart
  const halo = gather * (1 - smooth(inv(t, T_SAND + 1.2, T_SAND + 4.5))) * fade;
  if (halo > 0.01) {
    const g = fxc.createRadialGradient(W/2, H/2+10, 20, W/2, H/2+10, 470);
    g.addColorStop(0, `rgba(255,214,128,${(0.26*halo).toFixed(3)})`);
    g.addColorStop(0.5, `rgba(226,166,66,${(0.10*halo).toFixed(3)})`);
    g.addColorStop(1, 'rgba(180,120,30,0)');
    fxc.fillStyle = g; fxc.fillRect(0,0,W,H);
  }

  fxc.globalCompositeOperation = 'lighter';
  for (let i = 0; i < PTS.length; i++) {
    const p = PTS[i];
    // appear: particles light up in a sweep, drifting in from just outside
    const gin = cl((gather - p.gi * 0.55) / 0.45, 0, 1);
    if (gin <= 0) continue;
    let x = p.hx, y = p.hy, a = gin * fade, sz = p.r;

    const age = t - (T_SAND + p.dly);
    if (age > 0) {
      // released: lift, drift, swirl, and thin out like blown sand
      const u = age;
      x += p.vx * u + Math.sin(u * 1.5 + p.ph) * 40 * u * p.sw;
      y += p.vy * u + 15 * u * u;
      sz = p.r * (1 + u * 0.42);
      a *= Math.exp(-u * 0.74);
    } else {
      // still forming the heart: a slow shimmer
      const b = Math.sin(t * 1.9 + p.ph);
      x += b * 1.4; y += Math.cos(t * 1.5 + p.ph) * 1.4;
      a *= 0.70 + 0.30 * (0.5 + 0.5 * b);
    }
    if (a <= 0.004) continue;
    const d = sz * (2.5 + p.hot * 2.0);
    fxc.globalAlpha = cl(a * (0.22 + p.hot * 0.52), 0, 1);
    fxc.drawImage(SP, x - d, y - d, d * 2, d * 2);
  }
  fxc.globalAlpha = 1;
  fxc.globalCompositeOperation = 'source-over';
}

/* ---------------- master render ---------------- */
const warm=gid('warm'), black=gid('black');
function renderAt(t) {
  /* 페이지마다 그림 한 장, 장을 넘길 때 교대한다 */
  drawScenes(t);
  warm.style.opacity = '1';
  // the room dims so the gold can carry the last half minute
  endveil.style.opacity = smooth(inv(t, T_LIFT+0.2, T_LIFT+2.2)).toFixed(3);
  drawFinale(t);
  drawFx(t);

  for (let pi=0; pi<pageEls.length; pi++) {
    const st = sheetState(pi,t), el = pageEls[pi];
    el.style.opacity = st.o.toFixed(3);
    el.style.transform = `translate3d(${st.x.toFixed(2)}px,${st.y.toFixed(2)}px,0) rotate(${st.rot.toFixed(3)}deg) scale(${st.s.toFixed(4)})`;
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
  drawDust(t, 1 - smooth(inv(t, T_BLACK-2, T_BLACK+1)));
  black.style.opacity = smooth(inv(t, T_BLACK, DUR-0.2)).toFixed(3);
}

async function boot() {
  /* 글꼴이 실제로 로드된 뒤에 재야 한다.
     글꼴을 쓰는 요소가 하나도 없으면 브라우저는 글꼴을 불러오지 않으므로,
     document.fonts.ready 만 믿으면 대체 글꼴 기준으로 재게 된다.        */
  await Promise.all([
    document.fonts.load(`${LOOK.fontSize}px Pen`, '가'),
    document.fonts.load(`${LOOK.titleSize}px Pen`, '가'),
    document.fonts.load(`${LOOK.signSize}px Brush`, '가'),
  ]);
  await document.fonts.ready;

  autoPaginate();     // 글 분량에 맞춰 페이지를 나누고
  buildPages();       // 편지지를 만들고
  measure();          // 베이스라인을 재서 타임라인을 짜고
  buildScenes();      // 그 타임라인에 배경을 맞춘다
  window.__pageInfo = PAGES.map((p,i)=>({
    page:i, lines:p._lines, glyphs:p._chars.length, h:p._h, cap:p._cap, fits:p._fits,
    write:[+SCHED[i].write[0].toFixed(2), +SCHED[i].write[1].toFixed(2)],
    rate:+(p._chars.length/(SCHED[i].write[1]-SCHED[i].write[0])).toFixed(2)}));
  window.__PAGES = PAGES; window.__ready = true;
  renderAt(0);
}
window.renderAt = renderAt;
setTimeout(boot, 30);
