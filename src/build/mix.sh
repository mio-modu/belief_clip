#!/usr/bin/env bash
# 음악 깔기 — bash src/build/mix.sh <음원> [출력]
#
# 곡을 마디 단위로 토막 내어 편지의 감정에 맞게 다시 잇는다.
#   · 조용해야 할 대목에는 절(verse)을, 차올라야 할 대목에는 후렴을
#   · 이음새는 반드시 마디 경계에서만 — 박자가 어긋나지 않게
#   · 낭독이 나오는 동안에는 음악이 저절로 뒤로 물러난다(사이드체인)
#
# SEGS 는 "시작초:마디수" 를 공백으로 나열한다.
set -euo pipefail
SRC="${1:?음원 파일을 지정하세요}"
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="${2:-$HERE/../birthday/assets/mix.m4a}"
VOX="${VOX:-$HERE/../birthday/assets/voice.m4a}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

BAR="${BAR:-3.5200}"
SEGS="${SEGS:-0.190:27 130.430:17 190.270:18}"
XF="${XF:-1.2}"                 # 이음새 겹침

i=0; TOT=0
for s in $SEGS; do
  AT="${s%%:*}"; NB="${s##*:}"
  D=$(python3 -c "print(round($BAR*$NB,4))")
  ffmpeg -hide_banner -v error -y -ss "$AT" -t "$D" -i "$SRC" \
    -af "afade=t=in:st=0:d=$( [ $i -eq 0 ] && echo 3.0 || echo 0.25 )" \
    -ac 2 -ar 48000 -c:a pcm_s16le "$TMP/s$i.wav"
  echo "· 토막 $((i+1)): ${AT}초부터 ${NB}마디 (${D}초)"
  TOT=$(python3 -c "print(round($TOT+$D,4))"); i=$((i+1))
done

# 마디 경계에서 짧게 겹쳐 잇는다
cp "$TMP/s0.wav" "$TMP/acc.wav"
for ((k=1;k<i;k++)); do
  ffmpeg -hide_banner -v error -y -i "$TMP/acc.wav" -i "$TMP/s$k.wav" \
    -filter_complex "[0][1]acrossfade=d=$XF:c1=tri:c2=tri[o]" -map "[o]" "$TMP/acc2.wav"
  mv "$TMP/acc2.wav" "$TMP/acc.wav"
done
MUS=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$TMP/acc.wav")
echo "· 이어 붙인 음악 ${MUS}초"

# 낭독을 받아 음악을 눌러 준다 → 섞는다
ffmpeg -hide_banner -v error -y -i "$TMP/acc.wav" -i "$VOX" -filter_complex "\
[0:a]volume=0.80,afade=t=out:st=$(python3 -c "print(round($MUS-6.0,3))"):d=6.0[m];\
[1:a]aformat=channel_layouts=stereo,apad[v];\
[v]asplit=2[v1][sc];\
[m][sc]sidechaincompress=threshold=0.050:ratio=13:attack=22:release=650:makeup=1[md];\
[md][v1]amix=inputs=2:duration=first:weights=1 1.35:normalize=0,\
alimiter=limit=0.94,loudnorm=I=-15:TP=-1.5:LRA=11[mx]" \
-map "[mx]" -ac 2 -ar 48000 -c:a aac -b:a 256k "$OUT"

D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT")
echo
echo "완료 → $OUT  (${D}초)"
echo "config/birthday.config.js 에 이렇게 적으세요:  duration: ${D%0000},"
