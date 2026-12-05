#!/usr/bin/env bash
# 영상 만들기 — bash make.sh [결과파일이름.mp4]
#
#   1) 편지가 편지지에 들어가는지 점검하고
#   2) 한 장(1/30초)씩 그려서 모아
#   3) 음악을 붙여 mp4 로 뽑습니다.
#
# 글을 고쳤다면 config/letter.config.js 만 저장하고 이 명령을 다시 돌리면 됩니다.
set -euo pipefail
cd "$(dirname "$0")"
OUT="${1:-out/letter.mp4}"
FR="frames_out"
BGM="src/scene/assets/bgm.m4a"
JOBS="${JOBS:-$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 4)}"
[ "$JOBS" -gt 6 ] && JOBS=6

command -v ffmpeg >/dev/null || { echo "ffmpeg 가 없습니다."; exit 1; }
node -e "require('playwright')" 2>/dev/null || { echo "playwright 가 없습니다:  npm i playwright"; exit 1; }
[ -f "$BGM" ] || { echo "배경음악이 없습니다 → bash src/build/audio.sh <음악파일>"; exit 1; }

echo "── 1/3  편지 점검"
node src/scene/probe.js
echo
echo "── 2/3  프레임 그리기 (일꾼 $JOBS 명)"
rm -rf "$FR"; mkdir -p "$FR" "$(dirname "$OUT")"
pids=()
for ((i=0; i<JOBS; i++)); do
  node src/scene/render.js "$i" "$JOBS" "$PWD/$FR" >"$FR/w$i.log" 2>&1 &
  pids+=($!)
done
fail=0
for p in "${pids[@]}"; do wait "$p" || fail=1; done
[ "$fail" -eq 0 ] || { echo "렌더 중 오류. $FR/w*.log 를 확인하세요."; exit 1; }
echo "  프레임 $(ls "$FR"/*.jpg | wc -l)장"

echo
echo "── 3/3  음악 붙여 내보내기"
ffmpeg -hide_banner -v error -y \
  -framerate 30 -i "$FR/f%06d.jpg" -i "$BGM" \
  -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p \
  -movflags +faststart -c:a aac -b:a 256k -shortest "$OUT"

echo
echo "완성 → $OUT  ($(du -h "$OUT" | cut -f1))"
