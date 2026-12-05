/* ============================================================
   「우리의 멘토님들께」 — deterministic letter-writing scene
   Every visual is a pure function of t (seconds). No CSS
   transitions / animations, so frame capture is reproducible.
   ============================================================ */

const DUR = 181.76;
const W = 1920, H = 1080;

/* ---------------- letter content ---------------- */
const PAGES = [
  { blocks: [
    { t:'title', s:'우리의 멘토님들께' },
    { t:'p', s:'나무가 자라는 시기에는 비바람을 견디게 해 줄 단단한 지주목이 필요합니다. 그 어떤 나무보다 크고 화려하게 자라기 위해서가 아니라, 그 어떤 폭풍우에도 쓰러지지 않는 나무가 될 수 있게 땅속 깊이 뿌리를 내리기 위함입니다.' },
    { t:'p', s:'부모님의 신앙에서 한 걸음 나아가, 혹은 인생 처음 만난 빛을 따라. ‘나와 하나님’만의 신앙으로 접어드는 이 순간, 우리는 이곳에서 멘토님들을 만났습니다.' },
  ]},
  { blocks: [
    { t:'p', s:'함께한 모임의 시간 속에서 우리는 멘토님들이 바쁜 일상 중에서도 주님을 붙든 순간을 나누어 듣고, 수십 수백 번 부딪히는 문제에서 넘어지지 않게 할 새 뿌리를 내리는 법을 배우며 성장해 왔습니다. 어느덧 한 챕터를 지나 새 챕터를 향해 걸어갑니다.' },
    { t:'p', s:'그 시간 동안 멘토님들의 조언과 따뜻한 지지가 얼마나 큰 힘이 되었는지는, 굳이 말로 다 하지 않아도 다들 이미 알고 계실 거라 믿습니다.' },
  ]},
  { blocks: [
    { t:'p', s:'우리는 이제 받은 것에 대한 감사에 머무르지 않고 살아가길 원합니다. 5년, 10년 뒤에는 언젠가 이 자리에 있는 모두가 누군가의 지주목이자 안내자로 살아가기를 소망하며 기도합니다. 우리가 그렇게 성장할 수 있도록 앞으로도 늘 기도와 사랑으로 함께해 주실 멘토님들께 무엇보다 깊은 감사와 존경을 보냅니다.' },
    { t:'p', s:'각자의 사정으로 오늘 이후 자주 마주하지 못하더라도, 주님의 부르심 안에서 우리는 영원한 멘토와 멘티입니다. 언젠가 천국에 이르는 그날, 누구 하나 빠짐없이 다시 만나 기쁘게 인사할 수 있기를 소망하며 멘토님들의 평안과 행복을 늘 기도하겠습니다.' },
  ]},
  { blocks: [
    { t:'p', s:'주님의 사랑으로 마음을 전합니다.' },
    { t:'sign', s:'온 마음을 다해, 빌리프 올림' },
  ]},
];

/* ---------------- timeline (seconds), locked to the BGM ---------------- */
const INTRO_END = 8;
const SCHED = [
  { write:[  8,  54], turn:[ 54,  66] },   // page 0 — intro + rising verse
  { write:[ 66, 100], turn:[100, 107] },   // page 1 — turn lands in the 0:55 BREAKDOWN
  { write:[107, 155], turn:[155, 162] },   // page 2 — climax (1:20-2:40)
  { write:[162, 174], turn:null       },   // page 3 — closing + signature, over the descent
];
const T_LIFT   = 174;   // pencil lifts away
const T_SHARP  = 175;   // fog resolves into the photograph
const T_PHOTO2 = 176;   // the cinema photo blooms
const T_BLACK  = 178.2;  // fade to black, as the music dissolves

/* ---------------- easing ---------------- */
const cl=(v,a,b)=>v<a?a:v>b?b:v;
const inv=(t,a,b)=>cl((t-a)/(b-a),0,1);
const easeOut=p=>1-Math.pow(1-p,3);
const easeIn =p=>p*p*p;
const easeIO =p=>p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;
const smooth =p=>p*p*(3-2*p);
const lerp=(a,b,p)=>a+(b-a)*p;

/* deterministic pseudo-random */
function rnd(i){ const x=Math.sin(i*127.1+i*i*0.013+11.7)*43758.5453; return x-Math.floor(x); }

/* ---------------- build DOM ---------------- */
const stage = document.getElementById('stage');
const sheetWrap = document.getElementById('sheetwrap');
const pencil = document.getElementById('pencil');

const pageEls = [];
const allChars = [];   // flat list, each: {el,page,x,y,w,h,line,cost,t0,t1}

PAGES.forEach((pg, pi) => {
  const sheet = document.createElement('div');
  sheet.className = 'sheet';
  sheet.innerHTML = '<div class="tex"></div>';
  const content = document.createElement('div');
  content.className = 'content';
  sheet.appendChild(content);

  pg.blocks.forEach((b, bi) => {
    const blk = document.createElement('div');
    blk.className = 'blk ' + b.t;
    for (const ch of b.s) {
      if (ch === ' ') { blk.appendChild(document.createTextNode(' ')); continue; }
      const sp = document.createElement('span');
      sp.className = 'c';
      sp.textContent = ch;
      blk.appendChild(sp);
      allChars.push({ el: sp, page: pi, block: bi, ch });
    }
    content.appendChild(blk);
  });
  sheetWrap.appendChild(sheet);
  pageEls.push(sheet);
});

/* ---------------- measure + assign timings ---------------- */
function measure() {
  const sr = sheetWrap.getBoundingClientRect();
  allChars.forEach(c => {
    const r = c.el.getBoundingClientRect();
    c.x = r.left - sr.left; c.y = r.top - sr.top;
    c.w = r.width; c.h = r.height;
    c.cx = c.x + r.width / 2;
  });
  // group per page, detect line index by y
  for (let pi = 0; pi < PAGES.length; pi++) {
    const cs = allChars.filter(c => c.page === pi);
    let line = 0, lastY = cs.length ? cs[0].y : 0, lastBlock = 0;
    cs.forEach(c => {
      if (Math.abs(c.y - lastY) > 6 || c.block !== lastBlock) { line++; lastY = c.y; lastBlock = c.block; }
      c.line = line;
    });
    // cost model: punctuation and line/paragraph breaks buy pauses
    let total = 0;
    cs.forEach((c, i) => {
      let k = 1.0;
      if (c.ch === ',' || c.ch === '‘' || c.ch === '’') k = 2.0;
      else if (c.ch === '.') k = 3.2;
      if (i > 0) {
        if (cs[i-1].block !== c.block) k += 5.0;        // paragraph break
        else if (cs[i-1].line !== c.line) k += 2.0;     // line break
      }
      c.cost = k; total += k;
    });
    const [w0, w1] = SCHED[pi].write;
    const span = w1 - w0;
    let acc = 0;
    cs.forEach(c => {
      c.t0 = w0 + (acc / total) * span;
      acc += c.cost;
      c.t1 = w0 + (acc / total) * span;
      c.dur = Math.min(0.17, (c.t1 - c.t0) * 0.85);
    });
    PAGES[pi]._chars = cs;
    PAGES[pi]._lines = line + 1;
  }
}

/* ---------------- background layers ---------------- */
const bgs = {
  C:  document.getElementById('bgC'),
  A:  document.getElementById('bgA'),
  B:  document.getElementById('bgB'),
  Ac: document.getElementById('bgAc'),
  Bc: document.getElementById('bgBc'),
};

function kb(el, t, cfg) {
  const p = cl((t - cfg.t0) / cfg.len, 0, 1.4);
  const s = lerp(cfg.s0, cfg.s1, p);
  const x = lerp(cfg.x0, cfg.x1, p);
  const y = lerp(cfg.y0, cfg.y1, p);
  el.style.transform = `translate3d(${x}px,${y}px,0) scale(${s})`;
}

const KB = {
  C:  {t0:0,   len:34,  s0:1.08,s1:1.17, x0:0,  x1:-22, y0:0,  y1:-12},
  A:  {t0:4,   len:66,  s0:1.06,s1:1.19, x0:20, x1:-26, y0:10, y1:-16},
  B:  {t0:54,  len:118, s0:1.19,s1:1.05, x0:-26,x1:16,  y0:-14,y1:9},
  Ac: {t0:0,   len:1,   s0:1,   s1:1,    x0:0,  x1:0,   y0:0,  y1:0},
  Bc: {t0:173, len:16,  s0:1.10,s1:1.01, x0:0,  x1:0,   y0:0,  y1:0},
};

/* ---------------- dust motes ---------------- */
const DUSTN = 34, dustEls = [];
(function buildDust(){
  const d = document.getElementById('dust');
  for (let i = 0; i < DUSTN; i++) {
    const e = document.createElement('div');
    e.className = 'mote';
    const sz = 3 + rnd(i*3)*12;
    e.style.width = e.style.height = sz.toFixed(1) + 'px';
    e.style.filter = `blur(${(0.6+rnd(i*7)*2.6).toFixed(2)}px)`;
    d.appendChild(e); dustEls.push(e);
  }
})();

function drawDust(t, alpha) {
  for (let i = 0; i < DUSTN; i++) {
    const sp = 7 + rnd(i*5)*16;
    const x0 = rnd(i*11) * (W + 300) - 150;
    const y0 = rnd(i*13) * (H + 300) - 150;
    const y  = ((y0 - t * sp) % (H + 300) + (H + 300)) % (H + 300) - 150;
    const x  = x0 + Math.sin(t * (0.09 + rnd(i*17)*0.16) + i) * (14 + rnd(i*19)*30);
    const tw = 0.30 + 0.70 * (0.5 + 0.5 * Math.sin(t * (0.3 + rnd(i*23)*0.7) + i * 2.1));
    const e = dustEls[i];
    e.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    e.style.opacity = (tw * alpha * (0.18 + rnd(i*29)*0.30)).toFixed(3);
  }
}

/* ---------------- sheet placement ---------------- */
/* Each page: slides up from below + settles, holds while written,
   then lifts away (up/left, slight rotation) on its turn.          */
function sheetState(pi, t) {
  const sc = SCHED[pi];
  let inStart, inEnd;
  if (pi === 0) { inStart = 3; inEnd = INTRO_END; }
  else {
    const pt = SCHED[pi-1].turn, len = pt[1] - pt[0];
    inEnd = pt[1];
    inStart = pt[1] - (len > 14 ? 10.0 : 5.5);   // long breakdown turn = slow, graceful settle
  }
  let o = 0, y = 150, x = 0, rot = 4.2, s = 0.942, blur = 5;

  if (t < inStart) {
    o = 0; y = 150; s = 0.942; rot = 4.2; blur = 6;
  } else if (t < inEnd) {
    const p = easeOut(inv(t, inStart, inEnd));
    o = smooth(cl(p * 1.25, 0, 1));
    y = lerp(150, 0, p); x = lerp(54, 0, p);
    rot = lerp(4.2, 0, p); s = lerp(0.942, 1, p);
    blur = lerp(6, 0, cl(p * 1.5, 0, 1));
  } else if (!sc.turn || t < sc.turn[0] + 2.0) {
    o = 1; y = 0; x = 0; rot = 0; s = 1; blur = 0;
  } else {
    const p = easeIn(inv(t, sc.turn[0] + 2.0, sc.turn[0] + 6.5));   // 2s hold so the last line can be read
    o = 1 - smooth(cl(p * 1.15, 0, 1));
    y = lerp(0, -168, p); x = lerp(0, -96, p);
    rot = lerp(0, -5.4, p); s = lerp(1, 1.075, p);
    blur = p * 9;
  }
  // final page: drifts back and fades at the very end
  if (pi === PAGES.length - 1 && t > T_LIFT) {
    const p = easeIO(inv(t, T_SHARP - 0.5, T_PHOTO2 + 2.6));
    o *= 1 - p;
    s = lerp(s, 0.945, p); y = lerp(y, -26, p); blur = Math.max(blur, p * 9);
  }
  return { o, x, y, rot, s, blur };
}

/* ---------------- pencil ---------------- */
/* Tip sits at the current character; between lines it arcs up and
   over; between pages it lifts off the paper entirely.             */
function pencilState(t) {
  // find the active page
  let pi = -1;
  for (let i = 0; i < SCHED.length; i++) {
    if (t >= SCHED[i].write[0] - 0.6 && t <= SCHED[i].write[1] + 0.9) { pi = i; break; }
  }
  if (pi < 0) return { show: 0 };
  const cs = PAGES[pi]._chars;
  if (!cs || !cs.length) return { show: 0 };

  // locate current char
  let idx = -1;
  for (let i = 0; i < cs.length; i++) { if (t >= cs[i].t0) idx = i; else break; }

  let px, py, lift = 0, prog = 0;
  if (idx < 0) {                                   // approaching the first char
    const c = cs[0];
    const p = easeOut(inv(t, c.t0 - 0.6, c.t0));
    px = lerp(c.x - 120, c.x, p); py = lerp(c.y - 60, c.y + c.h * 0.82, p);
    lift = 1 - p;
  } else {
    const c = cs[idx];
    const p = cl((t - c.t0) / Math.max(c.t1 - c.t0, 1e-4), 0, 1);
    prog = p;
    px = c.x + c.w * cl(p * 1.1, 0, 1);
    py = c.y + c.h * 0.82;
    const nx = cs[idx + 1];
    if (nx && nx.line !== c.line) {                 // arc to the next line
      const q = smooth(p);
      px = lerp(c.x + c.w, nx.x, q);
      py = lerp(c.y + c.h * 0.82, nx.y + nx.h * 0.82, q) - Math.sin(q * Math.PI) * 34;
      lift = Math.sin(q * Math.PI) * 0.85;
    } else if (!nx) {                               // end of page: lift away
      const q = easeIn(inv(t, c.t1, c.t1 + 0.9));
      px += q * 46; py -= q * 52; lift = q;
    }
  }
  // writing bob — the small vertical motion of a real hand
  const bob = Math.sin(prog * Math.PI * 2 + (idx||0) * 1.7) * 1.6 * (1 - lift);
  const jit = (rnd((idx||0) * 31) - 0.5) * 2.2 * (1 - lift);
  const rot = 31 + Math.sin((idx||0) * 0.9 + prog * 2.4) * 2.6 + lift * 8;

  let show = 1;
  show *= smooth(inv(t, SCHED[pi].write[0] - 0.55, SCHED[pi].write[0] - 0.05));
  show *= 1 - smooth(inv(t, SCHED[pi].write[1] + 0.35, SCHED[pi].write[1] + 0.9));
  if (t > T_LIFT) show *= 1 - smooth(inv(t, T_LIFT, T_LIFT + 1.1));

  return { show, x: px + jit, y: py + bob, rot, lift };
}

/* ---------------- character reveal ---------------- */
const charState = new Map();   // el -> 0 hidden | 1 animating | 2 done
function drawChars(t) {
  for (let pi = 0; pi < PAGES.length; pi++) {
    const cs = PAGES[pi]._chars;
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      const prev = charState.get(c.el) || 0;
      if (t < c.t0) {
        if (prev !== 0) { c.el.style.cssText = 'opacity:0'; charState.set(c.el, 0); }
        continue;
      }
      const p = cl((t - c.t0) / c.dur, 0, 1);
      if (p >= 1) {
        if (prev !== 2) {
          c.el.style.cssText = 'opacity:1;clip-path:none;filter:none;transform:none';
          charState.set(c.el, 2);
        }
        continue;
      }
      // forming: stroke sweeps left→right, ink settles out of a blur
      const sweep = (1 - cl(p * 1.18, 0, 1)) * 100;
      c.el.style.cssText =
        `opacity:${cl(p*1.7,0,1).toFixed(3)};` +
        `clip-path:inset(-18% ${sweep.toFixed(1)}% -18% -8%);` +
        `filter:blur(${((1-p)*1.15).toFixed(2)}px);` +
        `transform:translateY(${((1-p)*1.6).toFixed(2)}px)`;
      charState.set(c.el, 1);
    }
  }
}

/* ---------------- master render ---------------- */
const warm = document.getElementById('warm');
const black = document.getElementById('black');
const grain = document.getElementById('grain');

function renderAt(t) {
  /* ---- backgrounds ---- */
  const oC  = (1 - smooth(inv(t, 3, 13)));                        // intro light field
  const oA  = smooth(inv(t, 3, 13)) * (1 - smooth(inv(t, 54, 67)));   // group photo, always fogged
  const oB  = smooth(inv(t, 54, 67)) * (1 - smooth(inv(t, T_SHARP, T_SHARP + 3.0)));
  const oAc = 0;                                                  // never resolved
  const oBc = smooth(inv(t, T_SHARP, T_SHARP + 3.4));             // cinema photo: the only reveal
  bgs.C.style.opacity = oC.toFixed(3);
  bgs.A.style.opacity = oA.toFixed(3);
  bgs.B.style.opacity = oB.toFixed(3);
  bgs.Ac.style.opacity = oAc.toFixed(3);
  bgs.Bc.style.opacity = oBc.toFixed(3);
  kb(bgs.C, t, KB.C); kb(bgs.A, t, KB.A); kb(bgs.B, t, KB.B);
  kb(bgs.Ac, t, KB.Ac); kb(bgs.Bc, t, KB.Bc);

  // warm veil over the fogged plates; lifts when the photo resolves
  warm.style.opacity = (0.50 * (1 - smooth(inv(t, T_SHARP, T_SHARP + 2.6)))).toFixed(3);

  /* ---- sheets ---- */
  for (let pi = 0; pi < pageEls.length; pi++) {
    const st = sheetState(pi, t);
    const el = pageEls[pi];
    el.style.opacity = st.o.toFixed(3);
    el.style.transform =
      `translate3d(${st.x.toFixed(2)}px,${st.y.toFixed(2)}px,0) rotate(${st.rot.toFixed(3)}deg) scale(${st.s.toFixed(4)})`;
    el.style.filter = st.blur > 0.05 ? `blur(${st.blur.toFixed(2)}px)` : 'none';
    el.style.visibility = st.o < 0.004 ? 'hidden' : 'visible';
  }

  /* ---- handwriting ---- */
  drawChars(t);

  /* ---- pencil ---- */
  const ps = pencilState(t);
  if (!ps.show || ps.show < 0.004) {
    pencil.style.opacity = '0';
  } else {
    const sr = sheetWrap.getBoundingClientRect();
    const st = sheetState(allChars.length ? 0 : 0, t);  // pencil rides the live sheet
    pencil.style.opacity = ps.show.toFixed(3);
    pencil.style.transform =
      `translate3d(${(ps.x).toFixed(2)}px,${(ps.y).toFixed(2)}px,0) ` +
      `rotate(${ps.rot.toFixed(2)}deg) scale(${(0.74 + ps.lift * 0.045).toFixed(4)})`;
    pencil.style.setProperty('--lift', ps.lift.toFixed(3));
  }

  /* ---- dust + grain + fade ---- */
  drawDust(t, 1 - smooth(inv(t, T_BLACK - 2, T_BLACK + 1)));
  grain.style.opacity = '0.055';
  black.style.opacity = smooth(inv(t, T_BLACK, DUR - 0.2)).toFixed(3);
}

/* ---------------- boot ---------------- */
function boot() {
  measure();
  window.__pageInfo = PAGES.map((p, i) => ({
    page: i, lines: p._lines, chars: p._chars.length,
    h: Math.round(pageEls[i].querySelector('.content').getBoundingClientRect().height),
    rate: +(p._chars.length / (SCHED[i].write[1] - SCHED[i].write[0])).toFixed(2),
  }));
  window.__ready = true;
  renderAt(0);
}
window.renderAt = renderAt;
document.fonts.ready.then(() => setTimeout(boot, 60));
