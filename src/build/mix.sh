#!/usr/bin/env bash
# 음악 깔기 — bash src/build/mix.sh <음원A> [출력]
#
# 곡을 마디 단위로 토막 내어 편지의 감정에 맞게 다시 잇는다.
#   · 조용해야 할 대목에는 절(verse)을, 차올라야 할 대목에는 후렴을
#   · 같은 곡 안의 이음새는 마디 경계에서 짧게 겹친다(박자가 안 어긋나게)
#   · 다른 곡으로 넘어갈 때는 겹치지 않는다 —
#     앞곡을 페이드아웃 하고, 뒷곡을 페이드인 한다. (팀장님 규칙)
#   · 낭독이 나오는 동안에는 음악이 저절로 뒤로 물러난다(사이드체인)
#
#   SEGS  "시작초:마디수 …"   음원A 에서 쓸 토막들
#   SRC2 / SEGS2 / BAR2        뒤에 이어 붙일 다른 곡 (없으면 생략)
#   MUSEND                     음악 전체를 이 길이로 딱 맞춘다
set -euo pipefail
SRC="${1:?음원 파일을 지정하세요}"
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="${2:-$HERE/../birthday/assets/mix.m4a}"
VOX="${VOX:-$HERE/../birthday/assets/voice.m4a}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

BAR="${BAR:-3.5200}";   SEGS="${SEGS:-0.190:27 130.430:17 190.270:11}"
SRC2="${SRC2:-}";       SEGS2="${SEGS2:-}";   BAR2="${BAR2:-1.8400}"
XF="${XF:-1.2}"                 # 같은 곡 안 이음새 겹침
FO="${FO:-2.6}"                 # 곡이 바뀔 때 앞곡 페이드아웃
FI="${FI:-1.8}"                 # 곡이 바뀔 때 뒷곡 페이드인
JGAP="${JGAP:-0.5}"             # 두 곡 사이의 숨
MUSEND="${MUSEND:-}"
num(){ python3 -c "print(round($1,4))"; }

# ── 한 곡을 토막 내어 마디 경계에서 이어 붙인다
build(){                        # build <음원> <BAR> <SEGS> <출력>
  local F="$1" B="$2" S="$3" O="$4" i=0
  for s in $S; do
    local AT="${s%%:*}" NB="${s##*:}" D; D=$(num "$B*$NB")
    ffmpeg -hide_banner -v error -y -ss "$AT" -t "$D" -i "$F" \
      -ac 2 -ar 48000 -c:a pcm_s16le "$TMP/p${O}_$i.wav"
    echo "   토막 $((i+1)): ${AT}초부터 ${NB}마디 (${D}초)"; i=$((i+1))
  done
  cp "$TMP/p${O}_0.wav" "$TMP/$O.wav"
  for ((k=1;k<i;k++)); do
    ffmpeg -hide_banner -v error -y -i "$TMP/$O.wav" -i "$TMP/p${O}_$k.wav" \
      -filter_complex "[0][1]acrossfade=d=$XF:c1=tri:c2=tri[o]" -map "[o]" "$TMP/${O}b.wav"
    mv "$TMP/${O}b.wav" "$TMP/$O.wav"
  done
}

echo "· 앞곡"; build "$SRC" "$BAR" "$SEGS" A
A_LEN=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$TMP/A.wav")

if [ -n "$SRC2" ] && [ -n "$SEGS2" ]; then
  echo "· 뒷곡"; build "$SRC2" "$BAR2" "$SEGS2" B
  # 앞곡은 꺼지면서, 뒷곡은 켜지면서 — 겹치지 않고 바통을 넘긴다
  ffmpeg -hide_banner -v error -y -i "$TMP/A.wav" \
    -af "afade=t=out:st=$(num "$A_LEN-$FO"):d=$FO" "$TMP/Af.wav"
  ffmpeg -hide_banner -v error -y -i "$TMP/B.wav" \
    -af "adelay=$(python3 -c "print(int($JGAP*1000))")|$(python3 -c "print(int($JGAP*1000))"),afade=t=in:st=$JGAP:d=$FI" "$TMP/Bf.wav"
  ffmpeg -hide_banner -v error -y -i "$TMP/Af.wav" -i "$TMP/Bf.wav" \
    -filter_complex "[0][1]concat=n=2:v=0:a=1[o]" -map "[o]" "$TMP/acc.wav"
  echo "· 곡이 바뀌는 자리: ${A_LEN%.*}초 — 앞곡 ${FO}초 페이드아웃, ${JGAP}초 쉼, 뒷곡 ${FI}초 페이드인"
else
  cp "$TMP/A.wav" "$TMP/acc.wav"
fi

MUS=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$TMP/acc.wav")
if [ -n "$MUSEND" ]; then
  ffmpeg -hide_banner -v error -y -i "$TMP/acc.wav" -t "$MUSEND" \
    -af "afade=t=out:st=$(num "$MUSEND-5.5"):d=5.5" "$TMP/acc2.wav"
  mv "$TMP/acc2.wav" "$TMP/acc.wav"; MUS="$MUSEND"
else
  ffmpeg -hide_banner -v error -y -i "$TMP/acc.wav" \
    -af "afade=t=out:st=$(num "$MUS-6.0"):d=6.0" "$TMP/acc2.wav"
  mv "$TMP/acc2.wav" "$TMP/acc.wav"
fi
echo "· 이어 붙인 음악 ${MUS}초"

ffmpeg -hide_banner -v error -y -i "$TMP/acc.wav" -i "$VOX" -filter_complex "\
[0:a]volume=0.80,afade=t=in:st=0:d=3.0[m];\
[1:a]aformat=channel_layouts=stereo,apad[v];\
[v]asplit=2[v1][sc];\
[m][sc]sidechaincompress=threshold=0.050:ratio=13:attack=22:release=650:makeup=1[md];\
[md][v1]amix=inputs=2:duration=first:weights=1 1.35:normalize=0,\
alimiter=limit=0.94,loudnorm=I=-15:TP=-1.5:LRA=11[mx]" \
-map "[mx]" -ac 2 -ar 48000 -c:a aac -b:a 256k "$OUT"

D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT")
echo; echo "완료 → $OUT  (${D}초)"
