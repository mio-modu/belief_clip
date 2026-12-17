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

/* ── 이 영상이 어떤 영상인지 ───────────────────────────────
   설정에 mode 가 없으면, 넣어 둔 재료를 보고 알아서 고른다.
     stage   column = 오른쪽 사진 기둥 / plate = 배경 그림판
     surface paper  = 편지지에 손글씨  / type  = 커서 타이핑
     ending  montage= 사진 몽타주 / finale = 단체사진 / fade = 그냥 어두워짐
     timing  voice  = 녹음에 맞춤 / auto = 음악 길이에서 역산          */
const MODE = Object.assign({
  stage  : (CFG.photos && CFG.photos.length) ? 'column' : 'plate',
  surface: 'paper',
  ending : (CFG.photos && CFG.photos.length) ? 'montage'
         : (CFG.ending && CFG.ending.photo) ? 'finale' : 'fade',
  timing : (CFG.blocks && CFG.blocks.length && CFG.blocks[0].at != null) ? 'voice' : 'auto',
}, CFG.mode || {});
document.body.className = `stage-${MODE.stage} surface-${MODE.surface} ending-${MODE.ending}`;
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
  t: 'p', lines: b.lines, at: b.at, end: b.end,
}));

/* 녹음이 아직 없을 때 — 음악 길이에서 역산해 덩이마다 시간을 나눈다.
   글자 수로 나누지 않는다. 사람은 마침표에서 가장 오래 쉬고, 쉼표에서
   조금 쉬며, 줄이 바뀔 때 한 번 더 쉰다. 그 '쓰는 품'에 비례해 나눈다.
   초벌을 먼저 보여 주고 나서 녹음을 받기 위한 길이다.                 */
function writeCost(lines) {
  let c = 4.5;                                   // 덩이 하나가 시작할 때의 숨
  lines.forEach((ln, i) => {
    for (const ch of ln) {
      if (ch === '.' || ch === '!' || ch === '?' || ch === '…') c += 3.0;
      else if (ch === ',') c += 1.9;
      else if (ch === ' ') c += 0.5;
      else c += 1.0;
    }
    if (i < lines.length - 1) c += 1.8;          // 줄바꿈
  });
  return c;
}
if (MODE.timing === 'auto') {
  const body = BLOCKS.filter(b => b.t === 'p');
  const costs = body.map(b => writeCost(b.lines));
  const tot = costs.reduce((a, b) => a + b, 0) || 1;
  const t0 = PACE.intro + 0.6;
  const span = Math.max(8, (CFG.voiceEnd || DUR - PACE.ending) - t0);
  let at = t0;
  body.forEach((b, i) => {
    const w = span * (costs[i] / tot);
    b.at = at; b.end = at + w * 0.86;            // 덩이 사이에 숨을 남긴다
    at += w;
  });
}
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

/* 두 엔딩이 함께 쓰는 것 — 입자 캔버스와 마무리 글귀 자리 */
const fx = gid('fx'), fxc = fx.getContext('2d');
const flEls = [gid('fl1'), gid('fl2')];
