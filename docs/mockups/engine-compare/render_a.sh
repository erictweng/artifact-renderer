#!/bin/bash
# 2a: inject storyboard -> Playwright steps setT per frame -> ffmpeg (same path as pipeline/showcase render())
set -e; cd "$(dirname "$0")"; ROOT=../../..
mkdir -p out; SB=$(cat storyboard.json | tr -d '\n')
python3 - "$SB" <<'PY'
import sys; t=open("a-html/f2.html").read().replace("/*SB*/null", sys.argv[1]); open("out/a-page.html","w").write(t)
PY
rm -rf out/frames-a
NODE_PATH=$ROOT/web/node_modules node $ROOT/scripts/render_showcase.cjs out/a-page.html out/frames-a 30
ffmpeg -loglevel error -y -framerate 30 -i out/frames-a/f%04d.png -vf scale=1440:-2:flags=lanczos -c:v libx264 -pix_fmt yuv420p -crf 27 -preset slow -movflags +faststart out/a-html.mp4
