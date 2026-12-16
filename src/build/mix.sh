#!/usr/bin/env bash
# 목소리와 음악 섞기 — bash src/build/mix.sh <음악원본>
#
#  아빠 목소리가 주인공이다. 음악은 말이 나오는 동안 스스로 물러나고
#  (사이드체인 더킹), 말이 끝난 뒤 엔딩에서 제 크기로 올라온다.
#
#  곡을 그냥 틀면 엔딩이 곡의 조용한 브릿지에 걸린다. 그래서 두 토막을
#  이어 붙인다. 이음새가 들리지 않도록 자르는 자리는 반드시 '마디'에
#  맞춘다. BPM 과 첫 박은 src/build/tempo.py 가 알려준다.
#
#    The Blessing (Kari Jobe & Cody Carnes, live) 기준
#      69.84 BPM · 4/4 한 마디 3.4366초 · 첫 박 0.279초
#      A = 7.152초부터 54마디  → 조용한 절, 내레이션이 깔리는 구간
#      B = 247.72초부터 8마디  → 터지는 경배 구간, 엔딩 몽타주용
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SRC="${1:?음악 파일}"
BAR="${BAR:-3.4366}"
A_AT="${A_AT:-7.152}";   A_BARS="${A_BARS:-54}"
B_AT="${B_AT:-247.72}";  B_BARS="${B_BARS:-8}"
XF="${XF:-1.2}"          # 이음새 겹침 (마디 안에서 짧게)

V="$HERE/../birthday/assets/voice.m4a"
OUT="$HERE/../birthday/assets/mix.m4a"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
[ -f "$V" ] || { echo "목소리가 없습니다 → bash src/build/voice.sh <녹음파일>"; exit 1; }

A_DUR=$(python3 -c "print(round($BAR*$A_BARS,4))")
B_DUR=$(python3 -c "print(round($BAR*$B_BARS,4))")
TOT=$(python3 -c "print(round($A_DUR+$B_DUR-$XF,3))")
echo "· A ${A_AT}초부터 ${A_DUR}초 / B ${B_AT}초부터 ${B_DUR}초 → 합계 ${TOT}초"

# 두 토막을 꺼내 마디 자리에서 짧게 겹쳐 잇는다
ffmpeg -hide_banner -v error -y -ss "$A_AT" -t "$A_DUR" -i "$SRC" \
  -map 0:a:0 -af "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo" -c:a pcm_f32le "$TMP/a.wav"
ffmpeg -hide_banner -v error -y -ss "$B_AT" -t "$B_DUR" -i "$SRC" \
  -map 0:a:0 -af "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo" -c:a pcm_f32le "$TMP/b.wav"
ffmpeg -hide_banner -v error -y -i "$TMP/a.wav" -i "$TMP/b.wav" \
  -filter_complex "[0:a][1:a]acrossfade=d=$XF:c1=tri:c2=tri[m]" -map "[m]" -c:a pcm_f32le "$TMP/bed.wav"

FO=$(python3 -c "print(max(0,$TOT-5.5))")
ffmpeg -hide_banner -v error -y -i "$TMP/bed.wav" -i "$V" -filter_complex "
  [0:a]volume=0.72,afade=t=in:st=0:d=3.0,afade=t=out:st=$FO:d=5.5[m];
  [1:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,apad[v];
  [v]asplit=2[v1][sc];
  [m][sc]sidechaincompress=threshold=0.055:ratio=11:attack=24:release=700:makeup=1[md];
  [md][v1]amix=inputs=2:duration=first:weights=1 1.3:normalize=0,
       alimiter=limit=0.94,
       loudnorm=I=-15:TP=-1.5:LRA=11[mx]
 " -map "[mx]" -t "$TOT" -c:a aac -b:a 256k "$OUT"

D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT")
echo
echo "완료 → src/birthday/assets/mix.m4a  (${D}초)"
echo "config/birthday.config.js 에 이렇게 적으세요:  duration: $(python3 -c "print(round($D,3))"),"
