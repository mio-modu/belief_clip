/* ---------------- 엔딩: 단체사진 (ending: finale) ----------------
   전체샷을 한 번 보여주고, 맨 아랫줄로 들어가 위로 쭉 훑어 올린 뒤,
   우주로 솟아오르며 금색 하트로 넘긴다. (멘토 편지 영상의 마무리) */
const finale = gid('finale'), finalebg = gid('finalebg'), finscrim = gid('finscrim');
const FINPHOTO = (CFG.ending && CFG.ending.photo) || null;
const FINSET = Object.assign({ photoBg:null, photoAspect:0.5625, zoom:1.10,
                               sway:38, swaySecs:6.0 }, CFG.ending || {});
let FH = 1080, FFULL = 1, T_PHOTO = Infinity;

(function buildFinale(){
  if (!FINPHOTO || MODE.ending !== 'finale') return;
  FH = Math.round(1920 * FINSET.photoAspect);
  finale.style.backgroundImage = `url('${FINPHOTO}')`;
  finale.style.height = FH + 'px';
  finale.style.marginTop = (-FH / 2) + 'px';
  if (FINSET.photoBg) finalebg.style.backgroundImage = `url('${FINSET.photoBg}')`;
  FFULL = Math.min(1, 1080 / FH);
  T_PHOTO = T_LIFT + 0.8;
})();
const ftrav = s => Math.max(0, FH * s / 2 - 540);

function drawFinale(t) {
  if (!FINPHOTO) return;
  const A = T_PHOTO + FINSET.swaySecs;   // 전체를 보여주며 동그랗게 흔들린다
  const B = A + 3.0;                     // 맨 아랫줄로 들어간다
  const C = T_HEART - 11.2;              // 위로 쭉 훑어 올린다
  const D = C + 5.6;                     // 그대로 우주까지 솟아오른다
  const Z = FINSET.zoom, tz = ftrav(Z);

  const fadeIn = smooth(inv(t, T_PHOTO, T_PHOTO + 2.0));
  let o = fadeIn;
  if (t > C) o *= 1 - smooth(inv(t, C + 2.2, D));
  finale.style.opacity = o.toFixed(3);
  finalebg.style.opacity = (fadeIn * (1 - smooth(inv(t, C + 1.6, D - 0.8))) * 0.95).toFixed(3);
  if (o < 0.004) { finscrim.style.opacity = '0'; flEls.forEach(e => e.style.opacity = '0'); return; }

  let sc, tx = 0, ty = 0, rot = 0;
  if (t < A) {
    const ang = inv(t, T_PHOTO, A) * Math.PI * 2;
    const w = smooth(inv(t, T_PHOTO, T_PHOTO + 1.3)) * (1 - smooth(inv(t, A - 1.3, A)));
    const r = FINSET.sway;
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
    const p = easeIn(inv(t, C, D));
    sc  = lerp(Z * 1.05, Z * 0.62, p);
    ty  = tz * 1.05 + p * 3400;
    rot = lerp(0.8, 2.6, p);
  }
  finale.style.transform =
    `translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,0) scale(${sc.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`;

  const sIn = smooth(inv(t, A + 1.2, A + 2.8)) * (1 - smooth(inv(t, C, C + 1.2)));
  finscrim.style.opacity = (sIn * o).toFixed(3);

  const lines = (CFG.ending && CFG.ending.lines) || [];
  const win = [[A + 1.8, A + 3.4, C - 4.2, C - 3.0],
               [C - 2.6, C - 1.3, C + 1.4, C + 2.4]];
  flEls.forEach((el, i) => {
    if (!lines[i]) { el.style.opacity = '0'; return; }
    const w = win[i];
    const a = smooth(inv(t, w[0], w[1])) * (1 - smooth(inv(t, w[2], w[3])));
    el.style.opacity = (a * Math.min(1, o * 1.6)).toFixed(3);
    el.style.transform = `translateY(${((1 - smooth(inv(t, w[0], w[1]))) * 26).toFixed(1)}px)`;
  });
}
