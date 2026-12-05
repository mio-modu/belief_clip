#!/usr/bin/env bash
# Beat-aligned 3-minute edit of the BGM.
#
# tempo.py measured 69.84 BPM -> 4/4 bar = 3.4364 s, first downbeat 0.313 s.
# We drop exactly 16 bars (54.98 s) from the middle of the repeating verse,
# cutting on downbeats at 55.296 s and 110.279 s so the seam is inaudible,
# and start 4 bars in (14.06 s) to trim the long intro.
# Net: 251.20 s -> 181.76 s, and the track still ends on its own natural decay.
set -euo pipefail
SRC="$1"; OUT="${2:-bgm_3min.m4a}"
ffmpeg -hide_banner -v error -y -i "$SRC" -i "$SRC" -filter_complex "\
 [0:a]atrim=start=14.06:end=55.30,asetpts=PTS-STARTPTS[a0];\
 [1:a]atrim=start=110.29:end=251.2,asetpts=PTS-STARTPTS[a1];\
 [a0][a1]acrossfade=d=0.40:c1=tri:c2=tri[sp];\
 [sp]loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=-7.2:measured_TP=2.2:measured_LRA=7.8:\
measured_thresh=-17.5:linear=true,afade=t=in:st=0:d=2.6,aresample=48000[o]" \
 -map "[o]" -c:a aac -b:a 256k _raw.m4a
ffmpeg -hide_banner -v error -y -i _raw.m4a -af "afade=t=out:st=176.56:d=5.0" -c:a aac -b:a 256k "$OUT"
rm -f _raw.m4a
