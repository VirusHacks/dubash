#!/bin/bash
F=${1:-/Users/dakshjain/Desktop/Hackathons/scaler-wispr/video-output/DUBASH_FINAL_HACKATHON_DEMO.mp4}
echo "== streams"; ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,sample_rate,channels,display_aspect_ratio -show_entries format=duration,size -of compact "$F"
echo "== loudness (whole)"; ffmpeg -v info -i "$F" -af ebur128=peak=true -f null - 2>&1 | grep -A12 "Summary" | grep -E "I:|LRA:|Peak:"
echo "== real call window 64.5-112.5 volume"; ffmpeg -v info -ss 64.5 -t 48 -i "$F" -af volumedetect -vn -f null - 2>&1 | grep -E "mean_volume|max_volume"
echo "== silences > 2s"; ffmpeg -v info -i "$F" -af silencedetect=n=-45dB:d=2 -vn -f null - 2>&1 | grep -oE "silence_(start|end): [0-9.]+" | tr '\n' ' '; echo
echo "== black frames"; ffmpeg -v info -i "$F" -vf "blackdetect=d=0.3:pix_th=0.05" -an -f null - 2>&1 | grep -oE "black_start:[0-9.]+ black_end:[0-9.]+" | head
