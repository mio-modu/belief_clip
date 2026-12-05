#!/usr/bin/env bash
# 배경음악 다듬기 — bash src/build/audio.sh <원본음악> [시작초] [끝초]
#
#  1) 필요하면 앞뒤를 자르고
#  2) 소리 크기를 방송 기준(-16 LUFS)으로 고르게 맞추고 (원본의 강약은 유지)
#  3) 앞 2.4초 페이드인 · 끝 4.8초 페이드아웃
#  → src/scene/assets/bgm.m4a 로 저장하고, 설정에 적을 길이(초)를 알려준다.
#
# ※ 음악을 중간에서 이어 붙이려면 박자가 맞아야 이음새가 안 들립니다.
#   src/build/tempo.py 가 BPM 과 첫 박의 위치를 알려주니, 마디 수의 배수로
#   잘라 이어 붙이세요. (자세한 방법은 GUIDE.md 의 '음악 바꾸기')
set -euo pipefail
SRC="${1:?원본 음악 파일을 지정하세요}"
A="${2:-0}"; B="${3:-}"
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/../scene/assets/bgm.m4a"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

TRIM="atrim=start=$A${B:+:end=$B},asetpts=PTS-STARTPTS"

echo "· 음량을 재는 중…"
M=$(ffmpeg -hide_banner -nostats -i "$SRC" -af "$TRIM,loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json" \
      -f null - 2>&1 | sed -n '/^{/,/^}/p')
g(){ echo "$M" | grep "\"$1\"" | head -1 | sed 's/.*: *"//;s/".*//'; }
MI=$(g input_i); MT=$(g input_tp); ML=$(g input_lra); MH=$(g input_thresh)
echo "  원본: ${MI} LUFS / 피크 ${MT} dBTP"

ffmpeg -hide_banner -v error -y -i "$SRC" -af \
 "$TRIM,loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=$MI:measured_TP=$MT:measured_LRA=$ML:measured_thresh=$MH:linear=true,aresample=48000" \
 -c:a aac -b:a 256k "$TMP/n.m4a"

D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$TMP/n.m4a")
FO=$(python3 -c "print(max(0,$D-5.0))")
ffmpeg -hide_banner -v error -y -i "$TMP/n.m4a" \
 -af "afade=t=in:st=0:d=2.4,afade=t=out:st=$FO:d=4.8" -c:a aac -b:a 256k "$OUT"

D2=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT")
echo
echo "완료 → src/scene/assets/bgm.m4a"
echo "config/letter.config.js 에 이렇게 적으세요:  duration: $(python3 -c "print(round($D2,3))"),"
