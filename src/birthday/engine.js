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

/* ---------------- 오른쪽 사진 기둥 — 영화적 숏 시스템 ----------------
   한 장 한 장을 "숏(shot)"으로 본다. 숏마다
     · 카메라 무브(밀고/빼고/패닝/틸트/안착/흔들림)
     · 들어오는 방법(디졸브/와이프/슬라이드/러프포커스/플래시컷/드롭인)
     · 색감(편지 내용의 흐름에 따라 따뜻하게·차분하게·밝게)
     · 빛 스침(라이트 리크)
   을 각각 다르게 준다. 같은 무브가 연달아 오지 않게 고른다.
   값은 전부 t 의 순수 함수 — 몇 번을 렌더해도 같은 그림이 나온다.
   ------------------------------------------------------------------ */
const SRCS = CFG.photos && CFG.photos.length ? CFG.photos : [];
/* 중간에 끼워 넣는 영상 토막 — photos 의 몇 번째 자리를 영상으로 바꾼다.
   사진 대신 <video> 를 놓고, 렌더할 때 currentTime 을 그 시각으로 돌린다.
   뒤에 깔리는 흐린 배경판은 그 자리의 사진(포스터)을 그대로 쓴다. */
const CLIPS = {};
(CFG.clips || []).forEach(c => { CLIPS[c.at] = c; });
const vidEls = [];
const phEls = [], bdEls = [], SHOT = [];

/* 카메라 무브 표 — [이름, 시작배율, 끝배율, x0,x1, y0,y1, 회전0,회전1, 이징] */
const MOVES = [
  ['pushIn',     1.00, 1.15,   0,   0,   6,  -8,   0,    0,   'io' ],
  ['pushCreep',  1.03, 1.10,  -5,   5,   0,   0,   0,    0,   'lin'],
  ['pullOut',    1.20, 1.02,   0,   0,  -6,   6,   0,    0,   'out'],
  ['pullWide',   1.36, 1.04,   7,  -5,  10,  -8,   0.6,  0,   'out'],
  ['panRight',   1.13, 1.13, -32,  28,   0,   0,   0,    0,   'io' ],
  ['panLeft',    1.13, 1.13,  32, -28,   0,   0,   0,    0,   'io' ],
  ['tiltUp',     1.17, 1.17,   0,   0,  36, -32,   0,    0,   'io' ],
  ['tiltDown',   1.17, 1.17,   0,   0, -32,  36,   0,    0,   'io' ],
  ['driftNE',    1.06, 1.18, -20,  16,  18, -16,   0,    0,   'io' ],
  ['driftSW',    1.18, 1.06,  18, -16, -16,  18,   0,    0,   'io' ],
  ['settle',     1.24, 1.05,  10,   0, -12,   0,   1.7,  0,   'out'],
  ['sway',       1.05, 1.14,  12, -12,  -7,   7,  -1.0,  0.4, 'io' ],
];
/* 레터박스(가로 사진을 세로 칸에 통째로 보일 때) 전용 — 아주 얌전하게 */
const LB_MOVES = [
  ['lbIn',    1.000, 1.062,   0,   0,   0,   0,  0, 0, 'io'],
  ['lbOut',   1.062, 1.000,   0,   0,   0,   0,  0, 0, 'io'],
  ['lbSlide', 1.020, 1.052,  -7,   7,   0,   0,  0, 0, 'io'],
  ['lbRise',  1.030, 1.030,   0,   0,  10, -10,  0, 0, 'io'],
];
/* 들어오는 방법 — dur: 전환에 쓰는 시간, cover: 앞 장을 덮으며 들어오는가 */
const ENTRIES = {
  /* dur: 넘어가는 데 걸리는 시간, cover: 앞 숏을 덮으며 들어오는지,
     exit: 그때 물러나는 앞 숏이 지어야 할 표정 */
  dissolve : { dur: 1.30, cover: false, exit: 'drift'   },
  softMelt : { dur: 1.62, cover: false, exit: 'defocus' },  // 깊게 풀리는 디졸브
  wipeUp   : { dur: 0.95, cover: true,  exit: 'hold'    },
  wipeDown : { dur: 0.95, cover: true,  exit: 'hold'    },
  wipeLeft : { dur: 0.90, cover: true,  exit: 'hold'    },
  wipeDiag : { dur: 1.06, cover: true,  exit: 'hold'    },  // 사선으로 쓸어 들어온다
  slideUp  : { dur: 0.80, cover: true,  exit: 'recede'  },
  slideOver: { dur: 0.75, cover: true,  exit: 'hold'    },
  focusIn  : { dur: 1.15, cover: false, exit: 'defocus' },
  dropIn   : { dur: 0.70, cover: false, exit: 'recede'  },
  flashCut : { dur: 0.26, cover: false, exit: 'blowout' },
  bloom    : { dur: 1.08, cover: false, exit: 'blowout' },  // 빛이 번지며 넘어간다
  whip     : { dur: 0.44, cover: false, exit: 'smear'   },  // 휙 스치며 넘어간다
};
const E_SOFT = ['dissolve','focusIn','softMelt','dropIn','focusIn','dissolve','softMelt'];
const E_MOVE = ['wipeUp','slideUp','wipeDiag','wipeLeft','slideOver','wipeDown','wipeDiag'];
const E_SNAP = ['whip','bloom','dropIn','slideOver','flashCut','whip'];

/* 편지가 흘러가는 결에 맞춘 색감·속도 */
function moodAt(f) {
  if (f < 0.22) return { key:'warm',   sepia:0.15, sat:0.92, bri:1.05, con:0.97, spd:0.82, lk:0.60 };
  if (f < 0.50) return { key:'bright', sepia:0.05, sat:1.05, bri:1.02, con:1.00, spd:1.00, lk:0.34 };
  if (f < 0.68) return { key:'tender', sepia:0.02, sat:0.86, bri:0.95, con:1.03, spd:0.66, lk:0.16 };
  return               { key:'rise',   sepia:0.00, sat:1.12, bri:1.07, con:1.02, spd:1.18, lk:0.66 };
}
const EASE = { io: easeIO, out: easeOut, lin: p => p };

function buildPhotos() {
  const col = gid('photocol'), bd = gid('backdrop');
  const edge = gid('pcedge'), wash = bd.querySelector('.wash');
  const span = Math.max(1, VOICE_END);
  const n = SRCS.length;
  if (!n) return;

  /* 1) 숏 묶기 — 사진 방향을 보고 정한다.
     세로 칸에 가로 사진을 꽉 채우면 양옆이 잘려 나가므로
       · 가로 사진이 연달아 둘이면 위아래로 나란히 놓고 (각 칸이 거의 16:9 가 된다)
       · 혼자 남은 가로 사진은 통째로 보이고 뒤를 흐린 제 사진으로 채운다 */
  const AR = CFG.photoAR || [];
  const wide = i => (AR[i] || 0.75) > 1.22;
  const groups = [];
  for (let i = 0; i < n; ) {
    if (wide(i) && i + 1 < n && wide(i + 1)) { groups.push([i, i + 1]); i += 2; }
    else { groups.push([i]); i++; }
  }

  /* 2) 머무는 시간 — 똑같이 자르지 않고 숨을 다르게 준다 */
  const wts = groups.map((g, i) => (g.length > 1 ? 1.45 : 1) * (0.82 + rnd(i * 3.7 + 1) * 0.46)
                                   * moodAt((i + 0.5) / groups.length).spd);
  const sum = wts.reduce((a, b) => a + b, 0);
  const bound = [0];
  for (let i = 0, a = 0; i < wts.length; i++) { a += wts[i]; bound.push(a / sum * span); }

  /* 3) 숏마다 무브와 등장 방법을 고른다 — 바로 앞 숏과 겹치지 않게 */
  let lastMove = -1, lastEntry = '', roseYet = false;
  groups.forEach((g, gi) => {
    const f = (bound[gi] + bound[gi + 1]) / 2 / span;
    const mood = moodAt(f);
    /* 등장 방법: 앞부분은 부드럽게, 뒤로 갈수록 과감하게 */
    const pool = gi === 0 ? ['dissolve']
               : f < 0.30 ? E_SOFT
               : f < 0.62 ? E_SOFT.concat(E_MOVE)
               : f < 0.80 ? E_MOVE.concat(E_SOFT)
               :            E_MOVE.concat(E_SNAP);
    let entry = pool[Math.floor(rnd(gi * 9.13 + 4) * pool.length) % pool.length];
    if (entry === lastEntry) entry = pool[(Math.floor(rnd(gi * 9.13 + 4) * pool.length) + 1) % pool.length];
    /* 편지가 돌아서는 자리 — 여기선 빛이 한 번 번지며 넘어간다 */
    if (!roseYet && mood.key === 'rise' && gi > 0) { entry = 'bloom'; roseYet = true; }
    lastEntry = entry;

    g.forEach((pi, k) => {
      /* 무브 고르기 — 짝 숏은 반대 방향으로 흐르게 해서 대비를 만든다 */
      const lb = g.length === 1 && wide(pi);
      let mi, M;
      if (lb) {
        mi = Math.floor(rnd(pi * 4.41 + 8) * LB_MOVES.length) % LB_MOVES.length;
        M = LB_MOVES[mi]; mi = -1 - mi;
      } else if (g.length > 1) {
        mi = k === 0 ? 4 : 5; M = MOVES[mi];                   // panRight / panLeft
      } else {
        mi = Math.floor(rnd(pi * 5.31 + 2) * MOVES.length) % MOVES.length;
        if (mi === lastMove) mi = (mi + 1 + Math.floor(rnd(pi * 2.17) * 3)) % MOVES.length;
        if (f < 0.26 && (mi === 10 || mi === 11)) mi = 0;      // 아기 사진엔 흔들림을 쓰지 않는다
        M = MOVES[mi];
      }
      lastMove = mi;

      const ph = document.createElement('div');
      ph.className = lb ? 'ph lb' : 'ph';
      if (lb) {
        const bg = document.createElement('div');
        bg.className = 'bg';
        bg.style.backgroundImage = `url('${SRCS[pi]}')`;
        ph.appendChild(bg);
      }
      if (g.length > 1) {                                      // 위아래로 나눈 칸
        ph.style.top    = k === 0 ? '0' : '50%';
        ph.style.height = '50%';
        if (k === 1) ph.style.borderTop = '3px solid rgba(14,9,4,.85)';
      }
      const clip = CLIPS[pi];
      let im;
      if (clip) {
        im = document.createElement('video');
        im.className = 'im';
        im.muted = true; im.playsInline = true; im.preload = 'auto';
        im.src = clip.src;
        vidEls.push(im);
      } else {
        im = document.createElement('div');
        im.className = 'im';
        im.style.backgroundImage = `url('${SRCS[pi]}')`;
      }
      const lk = document.createElement('div');
      lk.className = 'lk';
      ph.appendChild(im); ph.appendChild(lk);
      col.insertBefore(ph, edge);
      phEls.push({ ph, im, lk });

      const bi = document.createElement('div');
      bi.className = 'bi';
      bi.style.backgroundImage = `url('${SRCS[pi]}')`;
      bd.insertBefore(bi, wash);
      bdEls.push(bi);

      const E = ENTRIES[entry];
      SHOT.push({
        gi, entry, E, mood, move: M, mname: M[0], lb, clip,
        tIn : bound[gi],
        tOut: bound[gi + 1],
        half: g.length > 1,
        /* 라이트 리크: 세 숏에 한 번꼴로만, 그리고 밝은 대목에서 더 세게 */
        sweep: (rnd(pi * 7.77 + 5) < (mood.key === 'tender' ? 0.12 : 0.40)) ? mood.lk : 0,
        sdir : rnd(pi * 1.93) < 0.5 ? 1 : -1,
      });
    });
  });

  /* 4) 앞뒤 숏이 서로 넘겨받는 구간 — 빈 화면이 생기지 않게 */
  for (let i = 0; i < SHOT.length; i++) {
    const s = SHOT[i];
    const nextSame = SHOT[i + 1] && SHOT[i + 1].gi === s.gi;
    const nx = SHOT.find((q, j) => j > i && q.gi > s.gi);
    /* 잔잔한 대목에선 더 길게, 차오르는 대목에선 더 빠르게 넘긴다 */
    const mk = s.mood.key;
    s.fin  = s.E.dur * (mk === 'tender' ? 1.24 : mk === 'warm' ? 1.12 : mk === 'rise' ? 0.88 : 1);
    s.t0   = s.gi === 0 ? 0 : s.tIn - (s.E.cover ? 0 : s.fin * 0.55);
    if (!nx) { s.t1 = DUR; s.fout = 1.4; s.exit = 'hold'; }
    else {
      const nfin = nx.E.dur * (nx.mood.key === 'tender' ? 1.24 : nx.mood.key === 'warm' ? 1.12
                             : nx.mood.key === 'rise' ? 0.88 : 1);
      s.exit = nx.E.exit;
      if (nx.E.cover) { s.t1 = nx.tIn + nfin + 0.06; s.fout = Math.max(0.10, nfin * 0.55); }
      else            { s.t1 = nx.tIn + nfin * 0.45; s.fout = nfin; }
    }
    s.last = !nx && !nextSame;
  }
}

/* 한 장의 지금 상태 */
function shotStyle(s, t) {
  const inP  = inv(t, s.t0, s.t0 + s.fin);
  const outP = s.t1 >= DUR ? 0 : inv(t, s.t1 - s.fout, s.t1);
  let o = 1, mask = '', ty = 0, sc = 1, blur = 0;
  let zm = 1, sxo = 0, briM = 1, satM = 1;
  /* 와이프는 칼로 자르지 않는다 — 가장자리에 10% 폭의 번짐을 둔다 */
  const FEA = 10;
  const band = p => {
    const e = easeIO(p) * (100 + FEA * 2) - FEA;
    return `#000 ${e.toFixed(2)}%, rgba(0,0,0,0) ${(e + FEA).toFixed(2)}%`;
  };
  const wipe  = (dir, p) => `linear-gradient(to ${dir}, ${band(p)})`;
  const wipeD = (deg, p) => `linear-gradient(${deg}deg, ${band(p)})`;

  switch (s.entry) {
    case 'wipeUp':    o = inP > 0 ? 1 : 0; mask = wipe('top', inP); break;
    case 'wipeDown':  o = inP > 0 ? 1 : 0; mask = wipe('bottom', inP); break;
    case 'wipeLeft':  o = inP > 0 ? 1 : 0; mask = wipe('left', inP); break;
    case 'wipeDiag':  o = inP > 0 ? 1 : 0; mask = wipeD(s.sdir > 0 ? 116 : 64, inP); break;
    case 'slideUp':   o = inP > 0 ? 1 : 0; ty = (1 - easeOut(inP)) * 1080 * (s.half ? 0.5 : 1); break;
    case 'slideOver': o = inP > 0 ? 1 : 0; ty = (1 - easeIO(inP)) * -1080 * (s.half ? 0.5 : 1); break;
    case 'focusIn':   o = smooth(inP); blur = (1 - easeOut(inP)) * 17; break;
    case 'softMelt':  o = smooth(inP); blur = (1 - easeOut(inP)) * 7; zm = 1 + (1 - easeOut(inP)) * 0.022; break;
    case 'dropIn':    o = smooth(Math.min(1, inP * 1.7)); sc = 1 + (1 - easeOut(inP)) * 0.055; break;
    case 'flashCut':  o = inP > 0.22 ? 1 : inP / 0.22; break;
    case 'bloom': {   /* 빛이 한 번 번졌다 가라앉으며 사진이 드러난다 */
      const q = 1 - easeOut(inP);
      o = smooth(Math.min(1, inP * 1.35)); briM = 1 + q * 0.52; satM = 1 - q * 0.34; blur = q * 6;
      break;
    }
    case 'whip': {    /* 카메라를 휙 돌린 것처럼 흘러 들어온다 */
      const q = 1 - easeOut(inP);
      o = inP > 0.10 ? 1 : inP / 0.10; sxo = q * 155 * s.sdir; blur = q * 21;
      break;
    }
    default:          o = smooth(inP);
  }

  /* 물러나는 숏도 가만히 있지 않는다 — 들어오는 숏의 등장과 짝이 되게 */
  if (outP > 0) {
    const g = smooth(outP), eo = easeIO(outP);
    o *= 1 - g;
    switch (s.exit) {
      case 'defocus': blur += eo * 15; zm *= 1 + eo * 0.034; break;
      case 'drift':   zm *= 1 + eo * 0.020; briM *= 1 + eo * 0.03; break;
      case 'recede':  zm *= 1 - eo * 0.026; break;
      case 'smear':   blur += eo * 21; sxo -= eo * 140 * s.sdir; break;
      case 'blowout': briM *= 1 + eo * 0.46; satM *= 1 - eo * 0.30; blur += eo * 4; break;
      default: break;
    }
  }

  /* 카메라 무브 */
  const M = s.move, ez = EASE[M[9]] || easeIO;
  const p = ez(cl((t - s.tIn) / Math.max(s.tOut - s.tIn, 0.5), -0.25, 1.25));
  const x = lerp(M[3], M[4], p) + sxo, y = lerp(M[5], M[6], p);
  const z = lerp(M[1], M[2], p) * zm, r = lerp(M[7], M[8], p);

  /* 색감 — 숏 안에서도 아주 조금 흘러간다 */
  const md = s.mood, q = cl((t - s.tIn) / Math.max(s.tOut - s.tIn, 0.5), 0, 1);
  const bri = md.bri * lerp(0.975, 1.03, q) * briM;
  const sat = md.sat * lerp(0.97, 1.03, q) * satM;

  /* 빛 스침 */
  let lo = 0, lx = 0;
  if (s.sweep > 0) {
    const w = cl((t - s.tIn) / Math.max(s.tOut - s.tIn, 0.5), 0, 1);
    lo = s.sweep * Math.sin(Math.PI * w) * 0.9;
    lx = lerp(-62, 62, w) * s.sdir;
  }
  return { o, mask, ty, sc, blur, x, y, z, r, bri, sat, con: md.con, sepia: md.sepia, lo, lx };
}

/* 영상 되감기 — 프레임을 긁기 전에 그 시각으로 정확히 가 있어야 한다 */
let SEEKS = [];
function seekTo(v, u) {
  if (v._at === u && v._painted) return;
  SEEKS.push(new Promise(res => {
    let fired = false;
    const fin = () => { if (fired) return; fired = true; v._at = u; v._painted = true; res(); };
    /* 'seeked' 는 자리만 옮겨진 때라 아직 화면에 안 그려져 있을 수 있다.
       requestVideoFrameCallback 은 그 프레임이 실제로 표시된 뒤에 불린다. */
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(fin);
    else v.addEventListener('seeked', fin, { once: true });
    v.currentTime = u;
    setTimeout(fin, 3000);
  }));
}

function drawPhotos(t) {
  let flash = 0;
  for (let i = 0; i < phEls.length; i++) {
    const s = SHOT[i];
    if (t < s.t0 - 0.05 || t > s.t1 + 0.05) {
      if (phEls[i].ph.style.visibility !== 'hidden') {
        phEls[i].ph.style.visibility = 'hidden';
        bdEls[i].style.visibility = 'hidden';
      }
      continue;
    }
    const st = shotStyle(s, t);
    const vis = st.o > 0.004;
    const e = phEls[i];
    e.ph.style.visibility = vis ? 'visible' : 'hidden';
    bdEls[i].style.visibility = vis ? 'visible' : 'hidden';
    if (!vis) continue;

    e.ph.style.opacity = st.o.toFixed(3);
    if (st.mask) { e.ph.style.webkitMaskImage = st.mask; e.ph.style.maskImage = st.mask; }
    else if (e._hadMask) { e.ph.style.webkitMaskImage = 'none'; e.ph.style.maskImage = 'none'; }
    e._hadMask = !!st.mask;
    e.ph.style.transform = (st.ty || st.sc !== 1)
      ? `translate3d(0,${st.ty.toFixed(1)}px,0) scale(${st.sc.toFixed(4)})` : 'none';
    e.im.style.transform =
      `translate3d(${st.x.toFixed(1)}px,${st.y.toFixed(1)}px,0) scale(${st.z.toFixed(4)})` +
      (st.r ? ` rotate(${st.r.toFixed(2)}deg)` : '');
    if (s.clip) {
      /* 토막이 숏보다 짧으면 느린 화면으로 늘려 채운다 (최소 0.45배) */
      const span = Math.max(1, s.t1 - s.t0);
      const spd = Math.max(0.45, Math.min(1, s.clip.dur / span));
      seekTo(e.im, cl((t - s.t0) * spd, 0, s.clip.dur - 0.034));
    }
    e.im.style.filter =
      `brightness(${st.bri.toFixed(3)}) saturate(${st.sat.toFixed(3)}) contrast(${st.con.toFixed(3)})` +
      (st.sepia > 0.005 ? ` sepia(${st.sepia.toFixed(3)})` : '') +
      (st.blur > 0.06 ? ` blur(${st.blur.toFixed(2)}px)` : '');
    e.lk.style.opacity = st.lo > 0.004 ? st.lo.toFixed(3) : '0';
    if (st.lo > 0.004) e.lk.style.transform = `translate3d(${st.lx.toFixed(1)}%,0,0)`;
    bdEls[i].style.opacity = (st.o * 0.95).toFixed(3);

    if (s.entry === 'flashCut')
      flash = Math.max(flash, (1 - inv(t, s.t0, s.t0 + 0.34)) * 0.50 * inv(t, s.t0 - 0.06, s.t0));
    if (s.entry === 'bloom')
      flash = Math.max(flash, (1 - inv(t, s.t0, s.t0 + 0.95)) * 0.30 * inv(t, s.t0 - 0.12, s.t0));
  }
  gid('pcflash').style.opacity = flash.toFixed(3);
  /* 필름 그레인 — 프레임마다 자리를 조금씩 옮겨 입자가 살아 있게 */
  const fr = Math.floor(t * 30);
  gid('pcgrain').style.backgroundPosition =
    `${(rnd(fr * 1.7 + 1) * 180 | 0)}px ${(rnd(fr * 2.9 + 7) * 180 | 0)}px`;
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
  SEEKS = [];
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
  if (SEEKS.length) return Promise.all(SEEKS).then(() => {});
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
  window.__shots = SHOT.map((s,i) => ({
    i, gi:s.gi, half:s.half, lb:s.lb, entry:s.entry, move:s.mname, mood:s.mood.key,
    t:[+s.t0.toFixed(2), +s.t1.toFixed(2)], hold:+(s.tOut-s.tIn).toFixed(2),
    sweep:+s.sweep.toFixed(2),
  }));
  window.__ready = true;
  renderAt(0);
}
window.renderAt = renderAt;
setTimeout(boot, 30);
