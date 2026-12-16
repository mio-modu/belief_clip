#!/usr/bin/env bash
# 생일 영상 만들기 — bash make-bd.sh [결과파일.mp4]
#
#   1) 편지가 편지지에 들어가는지, 장 넘김이 말허리를 끊지 않는지 점검하고
#   2) 한 장(1/30초)씩 그려서 모아
#   3) 섞어 둔 소리(목소리+음악)를 붙여 mp4 로 뽑습니다.
set -euo pipefail
cd "$(dirname "$0")"
OUT="${1:-out/birthday.mp4}"
FR="frames_bd"
SND="src/birthday/assets/mix.m4a"
JOBS="${JOBS:-$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 4)}"
[ "$JOBS" -gt 6 ] && JOBS=6

command -v ffmpeg >/dev/null || { echo "ffmpeg 가 없습니다."; exit 1; }
[ -f "$SND" ] || { echo "소리가 없습니다 → bash src/build/mix.sh <음악파일>"; exit 1; }

echo "── 1/3  편지 점검"
node src/birthday/probe.js
echo
echo "── 2/3  프레임 그리기 (일꾼 $JOBS 명)"
rm -rf "$FR"; mkdir -p "$FR" "$(dirname "$OUT")"
pids=()
for ((i=0; i<JOBS; i++)); do
  node src/birthday/render.js "$i" "$JOBS" "$PWD/$FR" >"$FR/w$i.log" 2>&1 &
  pids+=($!)
done
fail=0
for p in "${pids[@]}"; do wait "$p" || fail=1; done
[ "$fail" -eq 0 ] || { echo "렌더 중 오류. $FR/w*.log 를 확인하세요."; exit 1; }
echo "  프레임 $(ls "$FR"/*.jpg | wc -l)장"

echo
echo "── 3/3  소리 붙여 내보내기"
ffmpeg -hide_banner -v error -y \
  -framerate 30 -i "$FR/f%06d.jpg" -i "$SND" \
  -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p \
  -movflags +faststart -c:a aac -b:a 256k -shortest "$OUT"

echo
echo "완성 → $OUT  ($(du -h "$OUT" | cut -f1))"
