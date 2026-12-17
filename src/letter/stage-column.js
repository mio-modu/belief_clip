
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
