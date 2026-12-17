#!/usr/bin/env bash
# 영상 토막 만들기 — bash src/build/clip.sh <원본> <시작초> <길이초> <출력이름>
#
# 렌더러는 currentTime 을 직접 지정해 한 프레임씩 긁어 간다. 보통 영상은
# 키프레임 사이를 건너뛰면 정확히 그 자리로 못 가므로, 모든 프레임을
# 키프레임으로 다시 인코딩한다(-g 1). 소리는 뺀다 — 편지 낭독이 깔린다.
set -euo pipefail
SRC="${1:?원본 영상}"; AT="${2:?시작 초}"; DUR="${3:?길이 초}"; NAME="${4:?출력 이름}"
OUT="$(cd "$(dirname "$0")" && pwd)/../birthday/assets/${NAME}.mp4"
POS="$(cd "$(dirname "$0")" && pwd)/../birthday/assets/${NAME}.jpg"

ffmpeg -hide_banner -v error -y -ss "$AT" -t "$DUR" -i "$SRC" \
  -vf "scale='if(gt(a,0.852),-2,1100)':'if(gt(a,0.852),1292,-2)':flags=lanczos,setsar=1" \
  -an -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p \
  -g 1 -keyint_min 1 -sc_threshold 0 -x264-params "keyint=1:min-keyint=1:scenecut=0" \
  -movflags +faststart "$OUT"

# 뒤 배경(흐린 판)에 쓸 한 장
ffmpeg -hide_banner -v error -y -ss "$(python3 -c "print(max(0,$DUR/2))")" -i "$OUT" -frames:v 1 -q:v 2 "$POS"

D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT")
W=$(ffprobe -v error -select_streams v -show_entries stream=width,height -of csv=p=0 "$OUT")
echo "완료 → assets/${NAME}.mp4  (${D}초, ${W})   배경용 ${NAME}.jpg"
