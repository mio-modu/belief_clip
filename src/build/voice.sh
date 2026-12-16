#!/usr/bin/env bash
# 내레이션 다듬기 — bash src/build/voice.sh <녹음파일> [출력]
#
#  1) 저역 잡음(에어컨·책상 울림)을 깎고
#  2) 남은 배경 잡음을 줄이고
#  3) 치찰음(ㅅ·ㅊ)을 눌러 귀를 편하게 하고
#  4) 들쭉날쭉한 크기를 모아 준 뒤
#  5) 방송 기준(-16 LUFS)으로 맞추고 피크를 -1.5 dBTP 아래로 잡는다
#
# 말의 속도나 사이(pause)는 건드리지 않는다. 그건 아빠의 호흡이다.
set -euo pipefail
SRC="${1:?녹음 파일을 지정하세요}"
OUT="${2:-$(cd "$(dirname "$0")" && pwd)/../birthday/assets/voice.m4a}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
mkdir -p "$(dirname "$OUT")"

CHAIN="highpass=f=85,\
afftdn=nr=11:nf=-32:tn=1,\
equalizer=f=220:t=q:w=1.1:g=-2.2,\
equalizer=f=2600:t=q:w=1.4:g=1.6,\
equalizer=f=7200:t=q:w=2.2:g=-3.4,\
acompressor=threshold=-20dB:ratio=2.6:attack=12:release=220:makeup=2,\
alimiter=limit=0.93"

echo "· 원본 음량을 재는 중…"
M=$(ffmpeg -hide_banner -nostats -i "$SRC" -af "$CHAIN,loudnorm=I=-16:TP=-1.5:LRA=9:print_format=json" \
      -f null - 2>&1 | sed -n '/^{/,/^}/p')
g(){ echo "$M" | grep "\"$1\"" | head -1 | sed 's/.*: *"//;s/".*//'; }
MI=$(g input_i); MT=$(g input_tp); ML=$(g input_lra); MH=$(g input_thresh)
echo "  다듬기 전: ${MI} LUFS / 피크 ${MT} dBTP"

ffmpeg -hide_banner -v error -y -i "$SRC" -af \
 "$CHAIN,loudnorm=I=-16:TP=-1.5:LRA=9:measured_I=$MI:measured_TP=$MT:measured_LRA=$ML:measured_thresh=$MH:linear=true,\
aresample=48000" -c:a aac -b:a 192k -ac 1 "$OUT"

R=$(ffmpeg -hide_banner -nostats -i "$OUT" -af "loudnorm=I=-16:TP=-1.5:print_format=json" -f null - 2>&1 | sed -n '/^{/,/^}/p')
h(){ echo "$R" | grep "\"$1\"" | head -1 | sed 's/.*: *"//;s/".*//'; }
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT")
echo "  다듬은 뒤: $(h input_i) LUFS / 피크 $(h input_tp) dBTP"
echo
echo "완료 → $OUT   (${D}초)"
